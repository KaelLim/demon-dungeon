// 被動：每一級的數值效果與移除後的還原。以 id 查表，從 index.ts 移除任何模組都不影響測試。
import { describe, expect, it } from 'vitest';
import { PLAYER_STATS, type PlayerStat } from '../../core';
import { makeGame } from '../../core/testKit';
import { modulesOf } from '../testKit';

const passives = modulesOf('passive');

type Expected = Partial<Record<PlayerStat, readonly [number, number, number, number, number]>>;

/** 第 1～5 級時，玩家數值的最終值。未列出的數值必須維持基礎值。 */
const EXPECTED: Readonly<Record<string, Expected>> = {
  'might-charm': { might: [1.1, 1.2, 1.3, 1.4, 1.5] },
  'swift-boots': { moveSpeed: [165, 180, 195, 210, 225] },
  'iron-plate': { armor: [1, 2, 3, 4, 5] },
  'heart-vessel': { maxHp: [110, 120, 130, 140, 150] },
  'troll-moss': { regen: [0.3, 0.6, 0.9, 1.2, 1.5] },
  hourglass: { cooldown: [0.93, 0.86, 0.79, 0.72, 0.65] },
  'wide-candle': { area: [1.1, 1.2, 1.3, 1.4, 1.5] },
  'hawk-feather': { projectileSpeed: [1.1, 1.2, 1.3, 1.4, 1.5] },
  'binding-thread': { duration: [1.1, 1.2, 1.3, 1.4, 1.5] },
  'mirror-ring': { amount: [1, 1, 2, 2, 3], might: [1, 1.05, 1.05, 1.1, 1.1] },
  lodestone: { pickupRange: [65, 80, 95, 110, 125] },
  'lucky-clover': { luck: [1.1, 1.2, 1.3, 1.4, 1.5] },
  'sage-crown': { growth: [1.08, 1.16, 1.24, 1.32, 1.4] },
  'golden-mask': { greed: [1.15, 1.3, 1.45, 1.6, 1.75] },
  'eagle-eye': { critChance: [0.1, 0.15, 0.2, 0.25, 0.3] },
  'cruel-fang': { critMult: [2.2, 2.4, 2.6, 2.8, 3] },
  'phoenix-feather': { revival: [1, 1, 1, 1, 2], maxHp: [103, 106, 109, 112, 115] },
  'cursed-skull': { curse: [1.1, 1.2, 1.3, 1.4, 1.5], growth: [1.05, 1.1, 1.15, 1.2, 1.25] },
  'blood-pact': { might: [1.15, 1.3, 1.45, 1.6, 1.75], maxHp: [92, 84, 76, 68, 60] },
  'fate-dice': { reroll: [1, 2, 3, 4, 5], skip: [1, 1, 2, 2, 3], banish: [0, 1, 1, 2, 2] },
};

const STATS = Object.keys(PLAYER_STATS) as PlayerStat[];

describe.each(passives.map((p) => [p.id, p] as const))('%s', (id, def) => {
  it('每級數值符合預期，不影響其他數值', () => {
    const expected = EXPECTED[id];
    expect(expected, '請在 EXPECTED 加上這個被動').toBeDefined();
    const game = makeGame([def]);
    for (let level = 1; level <= 5; level++) {
      expect(game.progression.grantPassive(id)).toBe(true);
      for (const stat of STATS) {
        const value = expected![stat]?.[level - 1] ?? PLAYER_STATS[stat].base;
        expect(game.player.stats.get(stat), `${stat} 第 ${level} 級`).toBeCloseTo(value, 10);
      }
    }
    expect(game.progression.grantPassive(id)).toBe(false); // 最高 5 級
  });

  it('移除後數值與生命完全還原', () => {
    const game = makeGame([def]);
    game.player.hp = 64;
    const before = STATS.map((s) => game.player.stats.get(s));
    for (let i = 0; i < 5; i++) game.progression.grantPassive(id);
    expect(game.progression.removePassive(id)).toBe(true);
    expect(STATS.map((s) => game.player.stats.get(s))).toEqual(before);
    expect(game.player.stats.modifiers).toHaveLength(0);
    expect(game.player.maxHp).toBe(100);
    expect(game.player.hp).toBeCloseTo(64, 10);
  });
});

it('多個被動可疊加，移除其中一個不影響其他', () => {
  const ids = passives.slice(0, 6).map((p) => p.id);
  const game = makeGame(passives);
  const alone = makeGame(passives);
  for (const id of ids) game.progression.grantPassive(id);
  for (const id of ids.slice(1)) alone.progression.grantPassive(id);
  if (ids[0] !== undefined) game.progression.removePassive(ids[0]);
  for (const s of STATS) expect(game.player.stats.get(s)).toBe(alone.player.stats.get(s));
});
