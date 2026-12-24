import { expect, it } from 'vitest';
import { ShapeKind } from '../../core';
import { throwingKnife } from './throwingKnife';
import { bench } from './weaponTestKit';

it('1 級：每輪 2 把沿面向直射，各穿透 2 個目標後在第 3 個消失；不需要目標也會發射', () => {
  const b = bench(throwingKnife, 1);
  const line = [150, 200, 250, 300].map((x) => b.put(x, 0));
  const aside = b.put(100, 60);
  b.run(1);
  const [a] = b.live();
  expect(a!.shape.kind).toBe(ShapeKind.Obb);
  expect([a!.shape.hw, a!.shape.hh]).toEqual([12.5, 5]);
  b.run(58);
  expect(line.map((e) => b.hitsOn(e).length)).toEqual([2, 2, 2, 0]);
  expect(b.hitsOn(line[0]!)[0]!.amount).toBe(b.weapon.base.damage);
  expect(b.hitsOn(aside)).toHaveLength(0);
});

it('朝最後的移動方向發射，方框跟著轉', () => {
  const b = bench(throwingKnife, 1);
  const down = b.put(0, 200);
  b.game.input.moveY = 1;
  b.run(40);
  expect(b.hitsOn(down)).toHaveLength(2);
});

it('8 級：每輪 6 把，各穿透 5 個目標', () => {
  const b = bench(throwingKnife, 8);
  const line = [150, 200, 250, 300, 350, 400, 450].map((x) => b.put(x, 0));
  b.run(59);
  // 橫向錯開 12，刀身半寬 5、目標半徑 10：6 把都會擦到
  expect(line.map((e) => b.hitsOn(e).length)).toEqual([6, 6, 6, 6, 6, 6, 0]);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('飛行速度極高時不會穿過小目標', () => {
  const b = bench(throwingKnife, 1, { projectileSpeed: 9 }); // 每步 100 單位
  const e = b.put(333, 0, 4);
  b.run(10);
  expect(b.hitsOn(e)).toHaveLength(1); // 第 2 把橫向錯開 12，碰不到這個小目標
});

it('數值加成：傷害、大小、速度、壽命、冷卻、數量', () => {
  const b = bench(throwingKnife, 1, { might: 1, area: 1, projectileSpeed: 0.5, duration: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(300, 0);
  b.run(1);
  const [a] = b.live();
  expect([a!.shape.hw, a!.shape.hh, a!.life]).toEqual([25, 10, 179]);
  expect(a!.vx).toBeCloseTo(900);
  b.run(29);
  expect(b.live()).toHaveLength(3);
  expect(b.hitsOn(e).map((h) => h.amount)).toEqual(Array(3).fill(b.weapon.base.damage * 2));
  b.run(1); // 第 31 步是下一輪
  expect(b.live()).toHaveLength(4);
});
