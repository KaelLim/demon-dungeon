// 角色：初始武器、開局數值、隨等級變化的加成。
import { describe, expect, it } from 'vitest';
import { Game, PLAYER_STATS, type PlayerStat } from '../../core';
import { inertWeapon } from '../../core/testKit';
import { modulesOf } from '../testKit';

const characters = modulesOf('character');

const EXPECTED: Readonly<Record<string, { start: Partial<Record<PlayerStat, number>>; late: Partial<Record<PlayerStat, number>> }>> = {
  hunter: { start: { maxHp: 120 }, late: { maxHp: 120, might: 1.5 } },
  knight: { start: { maxHp: 150, armor: 1, moveSpeed: 135 }, late: { maxHp: 150, armor: 4, moveSpeed: 135 } },
  rogue: { start: { maxHp: 90, moveSpeed: 172.5, critChance: 0.15 }, late: { maxHp: 90, moveSpeed: 172.5, critChance: 0.25 } },
};
const STATS = Object.keys(PLAYER_STATS) as PlayerStat[];

// 清單上沒有任何角色時，這個檔案仍須有測試可跑
it('id 不重複', () => {
  expect(new Set(characters.map((c) => c.id)).size).toBe(characters.length);
});

describe.each(characters.map((c) => [c.id, c] as const))('%s', (id, def) => {
  const check = (game: Game, expected: Partial<Record<PlayerStat, number>>): void => {
    for (const s of STATS) expect(game.player.stats.get(s), s).toBeCloseTo(expected[s] ?? PLAYER_STATS[s].base, 10);
  };

  it('開局與高等級的數值', () => {
    const game = new Game({ seed: 1, characterId: id, content: [def, inertWeapon(def.startingWeapon)] });
    expect(game.warnings.filter((w) => !w.includes('wave'))).toEqual([]);
    expect(game.player.weapons.map((w) => w.id)).toEqual([def.startingWeapon]);
    expect(game.player.hp).toBe(game.player.maxHp);
    check(game, EXPECTED[id]!.start);
    game.player.level = 200;
    game.applyCharacterModifiers();
    check(game, EXPECTED[id]!.late);
  });

  it('初始武器不存在時改用其他武器並警告', () => {
    const game = new Game({ seed: 1, characterId: id, content: [def, inertWeapon('other')] });
    expect(game.player.weapons.map((w) => w.id)).toEqual(['other']);
    expect(game.warnings.some((w) => w.includes(def.startingWeapon))).toBe(true);
  });
});
