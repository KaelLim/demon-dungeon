// 對清單上每把武器的共通檢查；不假設清單上有哪些武器。
import { describe, expect, it } from 'vitest';
import { DEFAULT_WEAPON_STATS, hashState, textKey, type WeaponDef } from '../../core';
import { modulesOf } from '../testKit';
import { hasText } from '../strings';
import { bench, type Bench } from './weaponTestKit';

const weapons = modulesOf('weapon');

const cases = weapons.map((w) => [w.id, w] as const);

function play(def: WeaponDef, level: number, stats: Parameters<typeof bench>[2], steps: number): Bench {
  const b = bench(def, level, stats);
  for (let i = 0; i < 40; i++) b.put(Math.cos(i * 2.4) * (30 + i * 8), Math.sin(i * 2.4) * (30 + i * 8));
  for (let i = 0; i < steps; i++) {
    b.game.input.moveX = Math.cos(i / 40);
    b.game.input.moveY = Math.sin(i / 40);
    b.run(1);
  }
  return b;
}

const total = (b: Bench): number => b.hits.reduce((sum, h) => sum + h.amount, 0);

// 清單上沒有任何武器時，這個檔案仍須有測試可跑
it('id 不重複', () => {
  expect(new Set(weapons.map((w) => w.id)).size).toBe(weapons.length);
});

describe.each(cases)('%s', (_id, def) => {
  it('等級表：一般武器 8 級、進化武器 1 級，每級都有實際變化', () => {
    expect(def.levels).toHaveLength(def.evolved ? 1 : 8);
    let previous: Record<string, number> = { ...DEFAULT_WEAPON_STATS };
    for (const level of def.levels) {
      const next = { ...previous, ...level };
      expect(next).not.toEqual(previous);
      previous = next;
    }
  });

  it('有名稱與說明', () => {
    expect(hasText(textKey('weapon', def.id, 'name'))).toBe(true);
    expect(hasText(textKey('weapon', def.id, 'desc'))).toBe(true);
  });

  it('同種子結果相同，且滿級的總傷害高於 1 級', () => {
    const max = def.levels.length;
    const a = play(def, max, {}, 900);
    expect(hashState(a.game)).toBe(hashState(play(def, max, {}, 900).game));
    expect(total(a)).toBeGreaterThan(0);
    if (max > 1) expect(total(a)).toBeGreaterThan(total(play(def, 1, {}, 900)));
  });

  it('極端數值下仍正常，攻擊數量不會無限增加', () => {
    for (const s of [
      { cooldown: -5, amount: 10, area: 4, projectileSpeed: 5, duration: 4, might: 5 },
      { cooldown: 3, amount: -10, area: -5, projectileSpeed: -5, duration: -5, might: -5 },
    ]) {
      const b = play(def, def.levels.length, s, 600);
      const { activeCount } = b.game.attacks;
      expect(activeCount).toBeLessThan(2500);
      for (let i = 0; i < activeCount; i++) {
        const a = b.game.attacks.at(i);
        expect(Number.isFinite(a.x + a.y + a.angle + a.damage)).toBe(true);
      }
    }
  });
});
