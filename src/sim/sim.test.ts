// 模擬器本身的測試。使用自備的假內容，不依賴 src/content，因此不受模組增減影響。
import { describe, expect, it } from 'vitest';
import {
  Game, defineCharacter, defineEnemy, defineEvolution, defineMechanic, definePassive, definePickup, defineWave, defineWeapon,
  fireProjectile, hashState, moveToward, nearestEnemy, angleTo, type ModuleDef,
} from '../core';
import { BOT_IDS, checkDeterminism, collectModules, createBot, createPicker, formatBatch, formatRemoval, formatReport, removalCases, runSim, without, type SimOptions } from './index';

const hero = defineCharacter({ id: 'hero', color: 0, startingWeapon: 'gun' });
const gun = defineWeapon({
  id: 'gun', color: 0, levels: [{ damage: 10, cooldown: 0.5 }, { damage: 20 }],
  fire(game, w) {
    const target = nearestEnemy(game, game.player);
    if (target === null) return false;
    fireProjectile(game, w, angleTo(game.player, target));
  },
});
const superGun = defineWeapon({ ...gun, id: 'super-gun', evolved: true });
const charm = definePassive({ id: 'charm', color: 0, maxLevel: 2, modifiers: (l) => [{ stat: 'might', layer: 'percent', value: 0.1 * l }] });
const other = definePassive({ id: 'other', color: 0, maxLevel: 2, modifiers: () => [] });
const chaser = defineEnemy({
  id: 'chaser', color: 0, hp: 10, speed: 60, damage: 10, radius: 10, xp: 1, step: (g, e) => moveToward(e, g.player),
});
const gem = definePickup({ id: 'gem', color: 0, tags: ['xp'], radius: 6, collect: (g, p) => g.progression.gainXp(p.value) });
const evo = defineEvolution({ id: 'evo', weapon: 'gun', passive: 'charm', result: 'super-gun' });
const wave = defineWave({ id: 'wave', duration: 120, segments: [{ from: 0, to: 120, enemies: [{ id: 'chaser' }], interval: 0.5 }] });
const base: readonly ModuleDef[] = [hero, gun, superGun, charm, other, chaser, gem, evo, wave];

const options = (over: Partial<SimOptions> = {}): SimOptions => ({
  content: base, seed: 1, bot: 'kite', picker: 'random', minutes: 0.5, ...over,
});

describe('runSim', () => {
  it('統計與遊戲狀態一致', () => {
    const r = runSim(options({ sampleSeconds: 10 }));
    expect(r.problems).toEqual([]);
    expect([r.outcome, r.steps, r.samples.length]).toEqual(['timeout', 1800, 3]);
    expect(r.kills).toBeGreaterThan(5);
    expect(r.damage.reduce((s, d) => s + d.kills, 0)).toBe(r.kills);
    expect(r.damage.reduce((s, d) => s + d.share, 0)).toBeCloseTo(1);
    expect(r.samples.at(-1)!.kills).toBe(r.kills);
    expect(r.peaks.enemies).toBe(Math.max(...r.samples.map((s) => s.peakEnemies)));
    expect(r.stepMs.max).toBeGreaterThanOrEqual(r.stepMs.mean);
    const text = formatReport(r);
    for (const part of ['weapon:gun', '存活 0:30', r.hash]) expect(text).toContain(part);
  });

  it('站著不動會死，並記錄致命來源', () => {
    const r = runSim(options({ content: without(base, 'weapon:gun'), bot: 'idle', minutes: 2 }));
    expect(r.outcome).toBe('defeat');
    expect(r.damageTaken.map((d) => [d.source, d.kills])).toEqual([['enemy:chaser', 1]]);
    // 初始生命 100，死前沒有回復
    expect(r.damageTaken[0]!.damage).toBeCloseTo(100);
  });

  it('壓縮時間軸後走完整張波次表，並在超時上限內結束', () => {
    const boss = defineWave({ ...wave, id: 'boss', final: { enemy: 'chaser' } });
    const content = [...base.filter((m) => m !== wave && m !== gun && m !== superGun), boss];
    const r = runSim(options({ content, minutes: 0.2, compress: true, overtime: 3, mods: [{ stat: 'maxHp', layer: 'flat', value: 1e9 }] }));
    expect([r.outcome, r.timelineDone, r.duration, r.steps]).toEqual(['timeout', true, 12, 15 * 60]);
  });

  it('持有 DPS 只計入實際持有的時間：進化後基礎武器不再累計', () => {
    const evolveAt10 = defineMechanic({
      id: 'evolve-at-10',
      install(ctx) {
        ctx.onStep(() => {
          if (ctx.game.stepCount !== 600) return;
          while (ctx.game.progression.grantWeapon('gun'));
          ctx.game.progression.grantPassive('charm');
          ctx.game.progression.openChest(1);
        });
      },
    });
    const r = runSim(options({
      content: [...without(base, 'pickup:gem'), evolveAt10], bot: 'idle', minutes: 0.5,
      mods: [{ stat: 'maxHp', layer: 'flat', value: 1e9 }],
    }));
    expect(r.evolutions).toHaveLength(1);
    const [before, after] = ['weapon:gun', 'weapon:super-gun'].map((s) => r.damage.find((d) => d.source === s)!);
    expect(before!.damage).toBeGreaterThan(0);
    expect(before!.damage / before!.heldDps).toBeCloseTo(10, 1);
    expect(after!.damage / after!.heldDps).toBeCloseTo(20, 1);
  });

  it('收集統計與機器人不影響遊戲：與手動執行的雜湊相同', () => {
    const r = runSim(options({ bot: 'idle', minutes: 0.1 }));
    const game = new Game({ content: base, seed: 1 });
    const picker = createPicker('random', 1);
    while (game.stepCount < 360 && game.state !== 'gameover') {
      game.step();
      while (game.state === 'levelup') game.chooseUpgrade(picker.pick(game) as number);
    }
    expect(r.hash).toBe(hashState(game));
  });
});

describe('異常偵測', () => {
  const withEnemy = (over: Partial<typeof chaser>): readonly ModuleDef[] => [...without(base, 'enemy:chaser'), { ...chaser, ...over }];
  const cases: readonly (readonly [string, readonly ModuleDef[], RegExp])[] = [
    ['模組拋錯', withEnemy({ step() { throw new Error('壞掉了'); } }), /例外.*壞掉了/],
    ['座標 NaN', withEnemy({ step: (_g, e) => void (e.vx = NaN) }), /怪物 chaser.*NaN/],
    ['無限值', withEnemy({ step: (_g, e) => void (e.vy = Infinity) }), /怪物 chaser.*Infinity/],
    ['NaN 傷害（核心會當成 0）', [...base, defineMechanic({ id: 'bad', install: (c) => c.onDamage('pre', (i) => void (i.amount = NaN)) })], /傷害為 NaN/],
    ['數量失控', withEnemy({ step: (g, e) => void g.spawnPickup('gem', e.x + 900, e.y) }), /數量失控：pickups/],
    ['機制擅自暫停遊戲', [...base, defineMechanic({ id: 'pauser', install: (c) => c.onStep(() => void c.game.pause()) })], /流程卡住/],
  ];
  it.each(cases)('%s', (_name, content, expected) => {
    const r = runSim(options({ content, limits: { pickups: 200 } }));
    expect(r.outcome).toBe('error');
    expect(r.problems.join()).toMatch(expected);
    expect(r.hash).not.toBe('');
  });
});

describe('決定性檢查', () => {
  it('正常內容相同', () => {
    const r = checkDeterminism(options());
    expect([r.same, r.divergedBetween, r.first.hashes.length]).toEqual([true, null, 30]);
  });

  it('抓得到模組層級變數殘留，並指出時間', () => {
    let calls = 0;
    const leaky = { ...chaser, step: (g: Game, e: Parameters<typeof chaser.step>[1]) => moveToward(e, g.player, calls++ > 5000 ? 90 : 60) };
    const r = checkDeterminism(options({ content: [...without(base, 'enemy:chaser'), leaky], bot: 'idle' }));
    expect(r.same).toBe(false);
    expect(r.divergedBetween![0]).toBeLessThan(r.divergedBetween![1]);
  });
});

describe('移除檢查', () => {
  it('涵蓋每個模組，並選用引用它的角色與波次', () => {
    const cases = removalCases(base);
    expect(cases).toHaveLength(base.length + 1);
    expect(cases.find((c) => c.omit === 'weapon:gun')!.character).toBe('hero');
    expect(cases.find((c) => c.omit === 'enemy:chaser')!.wave).toBe('wave');
    const reports = cases.map((c) => runSim(options({ content: without(base, c.omit), minutes: 0.1, ...(c.wave && { wave: c.wave }) })));
    expect(reports.flatMap((r) => r.problems)).toEqual([]);
    expect(formatRemoval(cases, reports)).toContain(`共移除 ${base.length} 個模組，0 個會壞`);
  });
});

describe('升級策略', () => {
  /** 給足經驗並停在升級選單。 */
  const atMenu = (): Game => {
    const game = new Game({ content: base, seed: 3 });
    game.progression.gainXp(5);
    game.step();
    expect(game.state).toBe('levelup');
    return game;
  };
  const chosen = (spec: string): string => {
    const game = atMenu();
    return game.upgradeOptions[createPicker(spec, 1).pick(game) as number]!.id;
  };

  it('優先武器、湊進化、指定清單', () => {
    expect(chosen('weapons')).toBe('gun');
    expect(chosen('evolve')).toBe('charm');
    expect(chosen('list:missing,other')).toBe('other');
  });

  it('指定的都沒出現時重抽，沒有次數則改選武器', () => {
    const game = atMenu();
    const picker = createPicker('list:missing', 1);
    expect(game.upgradeOptions[picker.pick(game) as number]!.id).toBe('gun');
    game.player.stats.add({ stat: 'reroll', layer: 'flat', value: 1, sourceId: 't' });
    expect(picker.pick(game)).toBe('reroll');
  });

  it('名稱錯誤時拋錯', () => {
    for (const spec of ['nope', 'list:', 'toString']) expect(() => createPicker(spec, 1)).toThrow(RangeError);
    expect(() => createBot('toString')).toThrow(RangeError);
  });
});

describe('機器人', () => {
  it('風箏走位活得比站著不動久', () => {
    const content = without(base, 'weapon:gun').filter((m) => m !== superGun);
    const [idle, kite] = ['idle', 'kite'].map((bot) => runSim(options({ content, bot, minutes: 2 })));
    expect(kite!.time).toBeGreaterThan(idle!.time * 1.5);
  });

  it.each(BOT_IDS)('%s 在沒有任何內容時也能執行', (bot) => {
    const r = runSim(options({ content: [], bot, minutes: 0.05 }));
    expect(r.problems).toEqual([]);
    expect(formatBatch([r])).toContain('彙總');
  });
});

it('collectModules 攤平命名空間與陣列，並去除重複', () => {
  expect(collectModules({ gun, list: [gun, chaser], helper: () => 1, text: 'x' }, [chaser, hero])).toEqual([gun, chaser, hero]);
});
