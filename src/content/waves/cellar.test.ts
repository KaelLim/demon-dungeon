import { describe, expect, it } from 'vitest';
import { Game, defineEnemy, type EnemyDef, type GameOptions } from '../../core';
import { cellar } from './cellar';

const segments = cellar.segments;
const events = cellar.events ?? [];
const ids = [...new Set([
  ...segments.flatMap((s) => s.enemies.map((e) => e.id)), ...events.map((e) => e.enemy), cellar.final!.enemy,
])];
/** 以不會動的替身代表表中每種怪物，只驗證波次表本身。 */
const stubs: readonly EnemyDef[] = ids.map((id) =>
  defineEnemy({ id, color: 0, hp: 10, speed: 0, damage: 0, radius: 10, solid: false, farAway: 'keep', xp: 0, step() {} }),
);

interface Log { readonly id: string; readonly t: number; readonly maxHp: number }

function play(options: Partial<GameOptions> = {}, seconds = Infinity, clear = false): { game: Game; log: Log[] } {
  const game = new Game({ content: [cellar, ...stubs], seed: 1, ...options });
  const log: Log[] = [];
  game.events.on('enemySpawned', ({ enemy }) => void log.push({ id: enemy.def.id, t: game.time, maxHp: enemy.maxHp }));
  const steps = Math.min(seconds, game.director.duration) * 60;
  for (let i = 0; i < steps; i++) {
    game.step();
    if (clear && i % 60 === 0) {
      for (let k = 0; k < game.enemies.activeCount; k++) game.removeEnemy(game.enemies.at(k));
    }
  }
  return { game, log };
}

describe('時間軸資料', () => {
  it('從 0 到結束首尾相接，數量與血量不倒退', () => {
    expect(segments[0]!.from).toBe(0);
    expect(segments.at(-1)!.to).toBe(cellar.duration);
    expect(cellar.duration).toBe(900);
    for (let i = 1; i < segments.length; i++) {
      const [a, b] = [segments[i - 1]!, segments[i]!];
      expect(b.from).toBe(a.to);
      expect(b.min!).toBeGreaterThan(a.min!);
      expect(b.max!).toBeGreaterThan(a.max!);
      expect(b.hpScale!).toBeGreaterThanOrEqual(a.hpScale!);
      expect(b.interval).toBeLessThanOrEqual(a.interval);
    }
    for (const s of segments) expect(s.max!).toBeGreaterThan(s.min!);
  });
});

describe('各時間點的生成', () => {
  it('每個時段只出現表列與事件的種類，且表列種類都有出現；場上數量不低於 min', () => {
    const { game, log } = play({}, 900, true);
    expect(game.warnings.filter((w) => w.includes('enemy:'))).toEqual([]);
    for (const s of segments) {
      const spawned = new Set(log.filter((l) => l.t > s.from + 0.1 && l.t < s.to - 0.1).map((l) => l.id));
      const listed = s.enemies.map((e) => e.id);
      for (const id of listed) expect(spawned, `${s.from} 秒`).toContain(id);
      const allowed = new Set([...listed, ...events.map((e) => e.enemy)]);
      for (const id of spawned) expect(allowed, `${s.from} 秒`).toContain(id);
    }
  });

  it.each([30, 150, 330, 630, 890])('第 %i 秒：無人清怪時場上數量介於 min 與 max（事件除外）', (t) => {
    const { game } = play({}, t);
    const s = segments.find((x) => t >= x.from && t < x.to)!;
    const regular = new Set(s.enemies.map((e) => e.id));
    expect(regular.size).toBeGreaterThan(0);
    expect(game.enemies.activeCount).toBeGreaterThanOrEqual(s.min!);
    const byEvents = events.reduce((n, e) => {
      const last = Math.min(t, e.until ?? t);
      return last < e.at ? n : n + (e.count ?? 1) * (e.every === undefined ? 1 : Math.floor((last - e.at) / e.every) + 1);
    }, 0);
    expect(game.enemies.activeCount).toBeLessThanOrEqual(s.max! + byEvents);
  });

  it('菁英、Boss、包圍陣在指定時間登場', () => {
    const { log } = play({}, 900, true);
    const at = (id: string): number[] => [...new Set(log.filter((l) => l.id === id).map((l) => Math.round(l.t)))];
    expect(at('demon-lord')).toEqual([300, 600, 840]);
    expect(at('ogre').slice(0, 3)).toEqual([120, 240, 390]);
    expect(at('necromancer')).toEqual([360, 540, 720]);
    expect(at('warden')).toEqual([210, 390, 570, 690, 780, 870]);
    expect(log.filter((l) => l.id === 'warden' && l.t < 215)).toHaveLength(36);
    expect(at('reaper')).toEqual([900]);
  });

  it('血量隨時間成長，後期成長更快', () => {
    const { log } = play({}, 900, true);
    const hp = (t: number): number => log.find((l) => l.t > t && l.id === 'zombie')!.maxHp;
    expect(hp(0)).toBeCloseTo(10, 0);
    expect(hp(490) / hp(0)).toBeGreaterThan(3);
    expect(hp(730) - hp(490)).toBeGreaterThan(hp(490) - hp(190));
  });

  it('curse 提高數量與血量', () => {
    const cursed = new Game({ content: [cellar, ...stubs], seed: 1 });
    cursed.player.stats.add({ stat: 'curse', layer: 'percent', value: 1, sourceId: 't' });
    cursed.step();
    expect(cursed.enemies.activeCount).toBe(segments[0]!.min! * 2);
    expect(cursed.enemies.at(0).maxHp).toBeCloseTo(20, 1);
  });
});

describe('生成位置', () => {
  it('整局由波次表生成的怪物（含包圍陣）都在畫面外', () => {
    const game = new Game({ content: [cellar, ...stubs], seed: 1, duration: 300 });
    const { viewHalfWidth, viewHalfHeight } = game.config;
    const seen: Record<string, number> = {};
    game.events.on('enemySpawned', ({ enemy: e }) => {
      const visible = Math.abs(e.x - game.player.x) < viewHalfWidth && Math.abs(e.y - game.player.y) < viewHalfHeight;
      seen[e.def.id] = (seen[e.def.id] ?? 0) + (visible ? 1 : 0);
    });
    for (let i = 0; i <= 300 * 60; i++) {
      game.step();
      if (i % 60 === 0) for (let k = 0; k < game.enemies.activeCount; k++) game.removeEnemy(game.enemies.at(k));
    }
    expect(seen).toEqual(Object.fromEntries(ids.map((id) => [id, 0])));
  });
});

describe('長度縮放', () => {
  it.each([300, 600, 1800])('%i 秒的一局：同一表定時刻，每秒湧入的數量與 15 分鐘版相同，越短的局每隻的經驗越多', (duration) => {
    // 只比對時段湧入：清空事件與補足下限的影響
    const table = { ...cellar, events: [], segments: segments.map((s) => ({ ...s, min: 0 })) };
    const rate = (seconds: number): number => {
      const game = new Game({ content: [table, ...stubs], seed: 1, duration: seconds });
      const from = Math.round(seconds * 0.4) * 60;
      let n = 0;
      game.events.on('enemySpawned', () => void (n += game.stepCount > from ? 1 : 0));
      for (let i = 0; i < from + 600; i++) {
        game.step();
        for (let k = 0; k < game.enemies.activeCount; k++) game.removeEnemy(game.enemies.at(k));
      }
      return n;
    };
    expect(Math.abs(rate(duration) - rate(900))).toBeLessThanOrEqual(1);

    const game = new Game({ content: [cellar, defineEnemy({ id: 'e', color: 0, hp: 1, speed: 0, damage: 0, radius: 5, xp: 4, step() {} })], seed: 1, duration, config: { xpForLevel: () => 1e9 } });
    game.combat.damageEnemy(game.spawnEnemy('e', 100, 0)!, 10, 't');
    expect(game.player.xp).toBeCloseTo(4 * (900 / duration) ** cellar.rescale!.xpExponent, 10);
    expect(Math.sign(game.player.xp - 4)).toBe(Math.sign(900 - duration));
  });

  it('重複事件的間隔維持實際秒數，首次登場時間則等比例提前', () => {
    const { log } = play({ duration: 450 }, Infinity, true);
    const warden = [...new Set(log.filter((l) => l.id === 'warden').map((l) => Math.round(l.t)))];
    // 表定 210 起每 180 秒、到 600 為止；690 起每 90 秒
    expect(warden).toEqual([105, 285, 345, 435]);
  });

  it('3 分鐘的一局：同樣走完整張表，事件時間等比例提前', () => {
    const { game, log } = play({ duration: 180 }, Infinity, true);
    expect(game.time).toBeCloseTo(180, 6);
    const boss = [...new Set(log.filter((l) => l.id === 'demon-lord').map((l) => Math.round(l.t)))];
    expect(boss).toEqual([60, 120, 168]);
    expect(log.at(-1)!.id).toBe('reaper');
    expect(new Set(log.map((l) => l.id))).toEqual(new Set(ids));
  });
});

describe('缺少怪物時降級', () => {
  it.each(ids)('缺少 %s：走完全程、不生成它、只警告', (missing) => {
    const content = [cellar, ...stubs.filter((e) => e.id !== missing)];
    const { game, log } = play({ content, duration: 60 }, Infinity, true);
    expect(log.some((l) => l.id === missing)).toBe(false);
    expect(log.length).toBeGreaterThan(100);
    expect(game.warnings.some((w) => w.includes(`enemy:${missing}`))).toBe(true);
    expect(game.result).toBe(missing === cellar.final!.enemy ? 'victory' : null);
  });

  it('全部怪物都缺少也能走完', () => {
    const { game } = play({ content: [cellar], duration: 60 });
    expect(game.result).toBe('victory');
  });
});
