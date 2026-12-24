// 無頭模擬：跑完一局並收集報告。沒有 DOM，也沒有檔案存取。
// performance.now 只用來量測耗時，不影響模擬結果。
import {
  Game, HoldTimer, STEPS_PER_SECOND, hashState,
  type DamageInfo, type GameConfig, type GameResult, type ModuleDef, type ModifierLayer, type PlayerStat,
} from '../core';
import { createBot } from './bots';
import { findAnomaly, type EntityLimits } from './guard';
import { createPicker } from './pickers';

/** 測試用的額外數值加成。 */
export interface StatMod {
  readonly stat: PlayerStat;
  readonly layer: ModifierLayer;
  readonly value: number;
}

export interface SimOptions {
  readonly content: readonly ModuleDef[];
  readonly seed: number | string;
  readonly bot: string;
  readonly picker: string;
  readonly character?: string;
  readonly wave?: string;
  /** 最多模擬幾分鐘；省略時為整條時間軸。 */
  readonly minutes?: number;
  /** true 時把整條時間軸壓縮到 minutes 分鐘內。 */
  readonly compress?: boolean;
  /** 時間軸走完後最多再跑幾秒，讓最終怪物有機會分出勝負。 */
  readonly overtime?: number;
  readonly mods?: readonly StatMod[];
  readonly config?: Partial<GameConfig>;
  readonly limits?: Partial<EntityLimits>;
  /** 時間表每格幾秒。 */
  readonly sampleSeconds?: number;
  /** 每隔幾步記錄一次狀態雜湊；省略則只記錄結束時的。 */
  readonly hashEvery?: number;
}

/** 'timeout' 代表到達模擬時間上限時仍存活。 */
export type Outcome = GameResult | 'timeout' | 'error';

export interface SourceStats {
  readonly source: string;
  damage: number;
  hits: number;
  /** 對怪物為擊殺數；對玩家為致命次數。 */
  kills: number;
}

export interface WeaponReport extends SourceStats {
  /** 佔全部輸出的比例，0..1。 */
  share: number;
  /** 傷害除以整局時間。 */
  dps: number;
  /** 傷害除以實際持有的時間（進化或移除後不再累計）；不是武器時與 dps 相同。 */
  heldDps: number;
  /** 取得時間（秒）；不是武器時為 null。 */
  acquiredAt: number | null;
  /** 結束時的等級；已被進化取代或不是武器時為 0。 */
  level: number;
}

export interface Sample {
  /** 這一格的結束時間（秒）。 */
  time: number;
  level: number;
  hp: number;
  maxHp: number;
  kills: number;
  dps: number;
  damageTaken: number;
  peakEnemies: number;
  peakAttacks: number;
  peakPickups: number;
  meanMs: number;
  maxMs: number;
}

export interface SimReport {
  seed: number | string;
  bot: string;
  picker: string;
  character: string | null;
  wave: string | null;
  /** 本局時間軸長度（秒）。 */
  duration: number;
  outcome: Outcome;
  /** 時間軸是否走完。 */
  timelineDone: boolean;
  time: number;
  steps: number;
  level: number;
  kills: number;
  gold: number;
  revivals: number;
  weapons: { id: string; level: number }[];
  passives: { id: string; level: number }[];
  evolutions: { id: string; time: number }[];
  damage: WeaponReport[];
  damageTaken: SourceStats[];
  healed: number;
  peaks: { enemies: number; attacks: number; pickups: number };
  samples: Sample[];
  stepMs: { mean: number; p99: number; max: number; maxAt: number };
  warnings: string[];
  /** 例外、NaN、數量失控等。空陣列代表正常。 */
  problems: string[];
  hash: string;
  hashes: string[];
}

export const DEFAULT_SAMPLE_SECONDS = 60;
const DEFAULT_OVERTIME = 60;
const DEFAULT_LIMITS = { attacks: 6000, pickups: 6000 } as const;
/** 菁英、Boss 等可超過怪物上限的寬限。 */
const ENEMY_CAP_SLACK = 500;
/** 同一步內連續處理的升級選單上限；超過代表流程卡住。 */
const MAX_PICKS = 1000;
/** 排在所有 hook 之後，檢查最終傷害。 */
const LAST_ORDER = 1e9;

export function runSim(options: SimOptions): SimReport {
  const report = emptyReport(options);
  try {
    simulate(options, report);
  } catch (error) {
    report.outcome = 'error';
    report.problems.push(`例外（第 ${report.time.toFixed(2)} 秒）：${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  }
  return report;
}

function simulate(options: SimOptions, report: SimReport): void {
  const bot = createBot(options.bot);
  const picker = createPicker(options.picker, options.seed);
  const seconds = options.minutes === undefined ? undefined : options.minutes * 60;
  const game = new Game({
    content: options.content,
    seed: options.seed,
    ...(options.character !== undefined && { characterId: options.character }),
    ...(options.wave !== undefined && { waveId: options.wave }),
    ...(options.compress && seconds !== undefined && { duration: seconds }),
    ...(options.config !== undefined && { config: options.config }),
  });
  const { player, director } = game;
  report.warnings = game.warnings; // 同一個陣列，中途拋錯也保有警告
  report.character = game.character?.id ?? null;
  report.wave = (options.wave !== undefined ? game.registry.list('wave').find((w) => w.id === options.wave) : undefined)?.id
    ?? game.registry.list('wave')[0]?.id ?? null;
  report.duration = director.duration;
  for (const m of options.mods ?? []) player.stats.add({ ...m, sourceId: 'sim' });
  if (options.mods !== undefined) game.syncMaxHp();

  const limits: EntityLimits = {
    ...DEFAULT_LIMITS, enemies: game.config.maxEnemies + ENEMY_CAP_SLACK, ...options.limits,
  };
  const stats = collect(game, report);
  const overtime = Math.round((options.overtime ?? DEFAULT_OVERTIME) * STEPS_PER_SECOND);
  const timelineSteps = Math.ceil(director.duration * STEPS_PER_SECOND);
  const cap = Math.min(seconds === undefined ? Infinity : Math.round(seconds * STEPS_PER_SECOND), timelineSteps);
  const maxSteps = cap === timelineSteps ? cap + overtime : cap;
  const sampleSteps = Math.max(1, Math.round((options.sampleSeconds ?? DEFAULT_SAMPLE_SECONDS) * STEPS_PER_SECOND));
  const times: number[] = [];
  let sample = newSample();
  let sampleStart = 0;
  let damageBefore = 0;
  let takenBefore = 0;

  const closeSample = (): void => {
    const steps = times.length - sampleStart;
    if (steps === 0) return;
    const span = steps / STEPS_PER_SECOND;
    sample.time = game.time;
    sample.level = player.level;
    sample.hp = player.hp;
    sample.maxHp = player.maxHp;
    sample.kills = player.kills;
    sample.dps = (stats.dealt() - damageBefore) / span;
    sample.damageTaken = stats.taken() - takenBefore;
    sample.meanMs /= steps;
    report.samples.push(sample);
    sample = newSample();
    sampleStart = times.length;
    damageBefore = stats.dealt();
    takenBefore = stats.taken();
  };

  const problem = (text: string): void => {
    report.outcome = 'error';
    report.problems.push(`${text}（第 ${game.time.toFixed(2)} 秒，第 ${game.stepCount} 步）`);
  };

  try {
    while (game.state !== 'gameover' && game.stepCount < maxSteps) {
      bot.steer(game);
      const start = performance.now();
      const advanced = game.step();
      const ms = performance.now() - start;
      if (!advanced) {
        problem(`流程卡住：狀態為 ${game.state}，step() 沒有前進`);
        break;
      }
      times.push(ms);
      report.time = game.time;
      sample.meanMs += ms;
      sample.maxMs = Math.max(sample.maxMs, ms);
      if (ms > report.stepMs.max) {
        report.stepMs.max = ms;
        report.stepMs.maxAt = game.time;
      }
      sample.peakEnemies = Math.max(sample.peakEnemies, game.enemies.activeCount);
      sample.peakAttacks = Math.max(sample.peakAttacks, game.attacks.activeCount);
      sample.peakPickups = Math.max(sample.peakPickups, game.pickups.activeCount);

      const anomaly = stats.invalidDamage() ?? findAnomaly(game, limits);
      if (anomaly !== null) {
        problem(anomaly);
        break;
      }
      if (options.hashEvery !== undefined && game.stepCount % options.hashEvery === 0) report.hashes.push(hashState(game));

      let picks = 0;
      while (game.state === 'levelup' && picks < MAX_PICKS) {
        const action = picker.pick(game);
        if (!(action === 'reroll' ? game.reroll() : game.chooseUpgrade(action))) break;
        picks++;
      }
      if (game.state === 'levelup') {
        problem('升級選單無法結束');
        break;
      }
      if (times.length - sampleStart >= sampleSteps) closeSample();
    }
    if (report.outcome !== 'error') report.outcome = game.result ?? 'timeout';
  } finally {
    // 途中拋錯時，仍保留到出錯為止的統計
    closeSample();
    stats.finish();
    fillSummary(game, report, times);
  }
}

function fillSummary(game: Game, report: SimReport, times: number[]): void {
  const { player } = game;
  report.time = game.time;
  report.steps = game.stepCount;
  report.timelineDone = game.director.ended;
  report.level = player.level;
  report.kills = player.kills;
  report.gold = player.gold;
  report.revivals = player.revivalsUsed;
  report.weapons = player.weapons.map(({ id, level }) => ({ id, level }));
  report.passives = player.passives.map(({ id, level }) => ({ id, level }));
  for (const s of report.samples) {
    report.peaks.enemies = Math.max(report.peaks.enemies, s.peakEnemies);
    report.peaks.attacks = Math.max(report.peaks.attacks, s.peakAttacks);
    report.peaks.pickups = Math.max(report.peaks.pickups, s.peakPickups);
  }
  if (times.length > 0) {
    report.stepMs.mean = times.reduce((a, b) => a + b, 0) / times.length;
    report.stepMs.p99 = times.sort((a, b) => a - b)[Math.floor(times.length * 0.99)]!;
  }
  report.hash = hashState(game);
}

/** 訂閱事件，累計傷害。只讀取酬載，不改變遊戲。 */
function collect(game: Game, report: SimReport): {
  dealt(): number; taken(): number; invalidDamage(): string | null; finish(): void;
} {
  const dealt = new Map<string, SourceStats>();
  const taken = new Map<string, SourceStats>();
  const held = new HoldTimer(game);
  let totalDealt = 0;
  let totalTaken = 0;
  let invalid: string | null = null;
  let lastHit: SourceStats | null = null;
  const entry = (map: Map<string, SourceStats>, source: string): SourceStats => {
    let s = map.get(source);
    if (s === undefined) map.set(source, (s = { source, damage: 0, hits: 0, kills: 0 }));
    return s;
  };

  // 核心會把 NaN 傷害當成 0，不檢查就會無聲消失
  game.damage.add('final', (info: DamageInfo) => {
    if (Number.isNaN(info.amount) || Number.isNaN(info.base)) {
      invalid ??= `傷害為 NaN：${info.sourceId} → ${info.enemy === null ? '玩家' : info.enemy.def.id}`;
    }
  }, LAST_ORDER);
  game.events.on('hit', (info) => {
    const s = entry(dealt, info.sourceId);
    s.damage += info.dealt;
    s.hits++;
    totalDealt += info.dealt;
  });
  game.events.on('kill', (info) => void entry(dealt, info.sourceId).kills++);
  game.events.on('damageTaken', (info) => {
    const s = entry(taken, info.sourceId);
    s.damage += info.dealt;
    s.hits++;
    totalTaken += info.dealt;
    lastHit = s;
  });
  const markLethal = (): void => {
    if (lastHit !== null && game.player.hp <= 0) lastHit.kills++;
  };
  game.events.on('gameOver', markLethal);
  game.events.on('revived', () => {
    if (lastHit !== null) lastHit.kills++; // 此時生命已回復
  });
  game.events.on('healed', ({ amount }) => void (report.healed += amount));
  game.events.on('evolved', ({ evolution }) => void report.evolutions.push({ id: evolution, time: game.time }));

  return {
    dealt: () => totalDealt,
    taken: () => totalTaken,
    invalidDamage: () => invalid,
    finish() {
      // 沒有造成傷害的武器也要列出，才看得出問題
      for (const id of held.acquired.keys()) entry(dealt, `weapon:${id}`);
      report.damage = [...dealt.values()].map((s): WeaponReport => {
        const id = s.source.startsWith('weapon:') ? s.source.slice(7) : null;
        const acquiredAt = id === null ? null : (held.acquired.get(id) ?? null);
        return {
          ...s,
          share: totalDealt > 0 ? s.damage / totalDealt : 0,
          dps: rate(s.damage, game.time),
          heldDps: rate(s.damage, id === null || acquiredAt === null ? game.time : held.seconds(id)),
          acquiredAt,
          level: id === null ? 0 : game.progression.weaponLevel(id),
        };
      }).sort(byDamage);
      report.damageTaken = [...taken.values()].sort(byDamage);
    },
  };
}

function byDamage(a: SourceStats, b: SourceStats): number {
  return b.damage - a.damage || (a.source < b.source ? -1 : 1);
}

function rate(amount: number, seconds: number): number {
  return seconds > 0 ? amount / seconds : 0;
}

function newSample(): Sample {
  return {
    time: 0, level: 0, hp: 0, maxHp: 0, kills: 0, dps: 0, damageTaken: 0,
    peakEnemies: 0, peakAttacks: 0, peakPickups: 0, meanMs: 0, maxMs: 0,
  };
}

function emptyReport(o: SimOptions): SimReport {
  return {
    seed: o.seed, bot: o.bot, picker: o.picker, character: o.character ?? null, wave: o.wave ?? null,
    duration: 0, outcome: 'timeout', timelineDone: false, time: 0, steps: 0, level: 1, kills: 0, gold: 0, revivals: 0,
    weapons: [], passives: [], evolutions: [], damage: [], damageTaken: [], healed: 0,
    peaks: { enemies: 0, attacks: 0, pickups: 0 }, samples: [], stepMs: { mean: 0, p99: 0, max: 0, maxAt: 0 },
    warnings: [], problems: [], hash: '', hashes: [],
  };
}
