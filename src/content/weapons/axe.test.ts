import { expect, it } from 'vitest';
import { ShapeKind, type Attack } from '../../core';
import { axe } from './axe';
import { bench } from './weaponTestKit';

/** 追蹤第一把斧的最高點。 */
function apex(stats: Parameters<typeof bench>[2]): { height: number; step: number } {
  const b = bench(axe, 1, stats);
  b.run(1);
  const a: Attack = b.live()[0]!;
  let best = { height: 0, step: 0 };
  for (let i = 0; i < 90; i++) {
    if (-a.y > best.height) best = { height: -a.y, step: b.game.stepCount };
    b.run(1);
  }
  return best;
}

it('拋物線：先升後落，並持續旋轉', () => {
  const b = bench(axe, 1);
  b.run(1);
  const a = b.live()[0]!;
  expect(a.shape.kind).toBe(ShapeKind.Obb);
  b.run(30);
  expect(a.y).toBeLessThan(-120);
  expect(a.shape.angle).toBe(a.angle);
  b.run(60);
  expect(a.y).toBeGreaterThan(0);
  expect(a.x).toBeGreaterThan(0); // 面向右
});

it('1 級：命中 3 個目標後消失，每個目標只命中一次', () => {
  const b = bench(axe, 1);
  const column = [-50, -80, -110, -140].map((y) => b.put(0, y));
  b.run(100);
  expect(column.map((e) => b.hitsOn(e).length)).toEqual([1, 1, 1, 0]);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
  expect(b.live()).toHaveLength(0);
});

it('8 級：4 把，各可命中 7 個目標', () => {
  const b = bench(axe, 8);
  const pile = Array.from({ length: 9 }, () => b.put(0, -30));
  b.run(60);
  expect(b.hits).toHaveLength(4 * 7);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
  expect(pile.every((e) => b.hitsOn(e).length <= 4)).toBe(true);
});

it('數值加成：傷害、大小、壽命、冷卻、數量', () => {
  const b = bench(axe, 1, { might: 1, area: 1, duration: 1, cooldown: -0.5, amount: 2 });
  const e = b.put(0, -60);
  b.run(1);
  const a = b.live()[0]!;
  expect([a.shape.hw, a.shape.hh, a.life]).toEqual([30, 21, 299]);
  b.run(30);
  expect(b.live()).toHaveLength(3);
  expect(b.hitsOn(e)[0]!.amount).toBe(b.weapon.base.damage * 2);
  b.run(60); // 第 91 步是下一輪
  expect(b.live()).toHaveLength(4);
});

it('飛行速度加倍時高度加倍，到達最高點的時間不變', () => {
  const normal = apex({});
  const fast = apex({ projectileSpeed: 1 });
  expect(fast.height / normal.height).toBeCloseTo(2, 5);
  expect(fast.step).toBe(normal.step);
});
