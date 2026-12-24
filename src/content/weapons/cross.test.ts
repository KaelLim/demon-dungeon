import { expect, it } from 'vitest';
import { cross } from './cross';
import { bench } from './weaponTestKit';

it('1 級：去程與回程各命中一次，不限穿透，回程飛過玩家身後', () => {
  const b = bench(cross, 1);
  const line = [60, 100, 140].map((x) => b.put(x, 0));
  const behind = b.put(-120, 0);
  b.run(1);
  const a = b.live()[0]!;
  let far = 0;
  for (let i = 0; i < 110; i++) {
    far = Math.max(far, a.x);
    b.run(1);
  }
  expect(line.map((e) => b.hitsOn(e).length)).toEqual([2, 2, 2]);
  expect(b.hitsOn(behind)).toHaveLength(1);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
  // 折返距離 480 × 0.8 / 2 = 192
  expect(far).toBeGreaterThan(180);
  expect(far).toBeLessThan(200);
});

it('回程速度不超過去程初速', () => {
  const b = bench(cross, 1);
  b.put(100, 0);
  b.run(1);
  const a = b.live()[0]!;
  b.run(118);
  expect(a.vx).toBeLessThan(-470);
  expect(a.vx).toBeGreaterThan(-495);
});

it('沒有目標時不發射；8 級每輪 3 發', () => {
  const b = bench(cross, 8);
  b.run(10);
  expect(b.live()).toHaveLength(0);
  const e = b.put(60, 0);
  b.run(119); // 第 3 發較晚回來；冷卻 120 步
  // 正中的一發來回各一次；另外兩發偏 0.3 弧度，60 處偏離約 18，仍在 18 + 10 內
  expect(b.hitsOn(e).map((h) => h.amount)).toEqual(Array(6).fill(b.weapon.base.damage));
});

it('數值加成：傷害、大小、速度、壽命、冷卻、數量', () => {
  const b = bench(cross, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(300, 0); // 一般折返距離 192 到不了
  b.run(1);
  const a = b.live()[0]!;
  expect([a.shape.r, a.life]).toEqual([26, 287]);
  b.run(59);
  expect(b.live()).toHaveLength(2);
  expect(b.hitsOn(e)[0]!.amount).toBe(b.weapon.base.damage * 2);
  b.run(1); // 第 61 步是下一輪
  expect(b.live()).toHaveLength(3);
});
