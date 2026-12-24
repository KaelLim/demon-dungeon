import { expect, it } from 'vitest';
import { ShapeKind } from '../../core';
import { holyBible } from './holyBible';
import { bench } from './weaponTestKit';

it('1 級：沿固定半徑環繞並跟隨玩家，方框朝向隨之旋轉', () => {
  const b = bench(holyBible, 1);
  b.game.input.moveX = 1;
  b.run(60);
  const a = b.live()[0]!;
  const { player } = b.game;
  expect(a.shape.kind).toBe(ShapeKind.Obb);
  expect(Math.hypot(a.x - player.x, a.y - player.y)).toBeCloseTo(85);
  expect(a.shape.angle).toBeCloseTo(3.2); // 1 秒轉 3.2 弧度
});

it('1 級：經過時命中，間隔內不重複，下一圈再次命中；中心與外側不受影響', () => {
  const b = bench(holyBible, 1);
  const onPath = b.put(0, 85);
  const center = b.put(0, 0);
  const far = b.put(0, 130);
  b.run(180); // 3 秒約 1.5 圈
  const steps = b.hitsOn(onPath).map((h) => h.step);
  expect(steps).toHaveLength(2);
  expect(steps[1]! - steps[0]!).toBeGreaterThan(100);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
  expect(b.hitsOn(center).length + b.hitsOn(far).length).toBe(0);
});

it('停在目標上時，依 0.5 秒間隔再次命中', () => {
  const b = bench(holyBible, 1, { projectileSpeed: -0.9 }); // 每秒 0.32 弧度，幾乎不動
  const e = b.put(84, 14);
  b.run(70);
  expect(b.hitsOn(e).map((h) => h.step)).toEqual([1, 31, 61]);
});

it('持續 3 秒後消失，再冷卻 3 秒才出現', () => {
  const b = bench(holyBible, 1);
  b.run(179);
  expect(b.live()).toHaveLength(1);
  b.run(1);
  expect(b.live()).toHaveLength(0);
  b.run(180);
  expect(b.live()).toHaveLength(0);
  b.run(1);
  expect(b.live()).toHaveLength(1);
});

it('8 級：4 本平均分布，四個方向同時命中', () => {
  const b = bench(holyBible, 8);
  const around = [[115, 0], [0, 115], [-115, 0], [0, -115]].map(([x, y]) => b.put(x!, y!));
  b.run(1);
  expect(b.live()).toHaveLength(4);
  expect(around.map((e) => b.hitsOn(e).map((h) => h.amount))).toEqual(Array(4).fill([b.weapon.base.damage]));
});

it('數值加成：傷害、大小與環繞半徑、轉速、持續時間、冷卻、數量', () => {
  const b = bench(holyBible, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(170, 0);
  b.run(1);
  const a = b.live()[0]!;
  expect(b.live()).toHaveLength(2);
  expect([a.shape.hw, a.shape.hh, a.life]).toEqual([24, 30, 359]);
  expect(a.angle).toBeCloseTo(6.4 / 60);
  expect(b.hitsOn(e)[0]!.amount).toBe(b.weapon.base.damage * 2);
  b.run(359 + 89); // 持續 6 秒 + 冷卻 1.5 秒
  expect(b.live()).toHaveLength(0);
  b.run(3);
  expect(b.live()).toHaveLength(2);
});
