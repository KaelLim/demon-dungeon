// 對清單上的每個配方，用替身武器與被動驗證開箱進化；不假設清單上有哪些配方。
import { describe, expect, it } from 'vitest';
import { Game, defineCharacter, definePassive, defineWeapon, type ModuleDef } from '../../core';
import { modulesOf } from '../testKit';

const evolutions = modulesOf('evolution');

describe('進化配方', () => {
  it.each(evolutions.map((e) => [e.id, e] as const))('%s：滿級 + 被動 + 開寶箱才會進化', (_id, evo) => {
    const weapon = (id: string, levels: number, evolved = false): ModuleDef =>
      defineWeapon({ id, color: 0, evolved, levels: Array.from({ length: levels }, () => ({})), fire: () => false });
    const base: ModuleDef[] = [
      evo,
      defineCharacter({ id: 'c', color: 0, startingWeapon: evo.weapon }),
      definePassive({ id: evo.passive, color: 0, maxLevel: 1, modifiers: () => [] }),
      weapon(evo.weapon, 2),
    ];
    const game = new Game({ seed: 1, content: [...base, weapon(evo.result, 1, true)] });
    const { progression } = game;
    expect(progression.canEvolve(evo)).toBe(false);
    progression.grantPassive(evo.passive);
    expect(progression.canEvolve(evo)).toBe(false); // 尚未滿級
    progression.grantWeapon(evo.weapon);
    expect(progression.openChest()).toEqual([{ kind: 'evolution', id: evo.id, from: evo.weapon, to: evo.result }]);
    expect(game.player.weapons.map((w) => w.id)).toEqual([evo.result]);

    // 進化結果被移除：只警告，不進化
    const missing = new Game({ seed: 1, content: base });
    missing.progression.grantPassive(evo.passive);
    missing.progression.grantWeapon(evo.weapon);
    expect(missing.progression.openChest()[0]?.kind).not.toBe('evolution');
    expect(missing.warnings.length).toBeGreaterThan(0);
  });

  it('同一把武器與同一個結果只出現在一個配方', () => {
    expect(new Set(evolutions.map((e) => e.weapon)).size).toBe(evolutions.length);
    expect(new Set(evolutions.map((e) => e.result)).size).toBe(evolutions.length);
  });
});
