import { expect, it } from 'vitest';
import { fireWand } from './fireWand';
import { bench } from './weaponTestKit';

it('1 級：朝敵人射出 2 顆大型火球，各命中一個就消失', () => {
  const b = bench(fireWand, 1);
  const front = b.put(100, 0);
  const behind = b.put(160, 0);
  b.run(1);
  expect(b.live().map((a) => a.shape.r)).toEqual([16, 16]);
  b.run(100);
  expect(b.hitsOn(front).map((h) => h.amount)).toEqual([b.weapon.base.damage, b.weapon.base.damage]);
  expect(b.hitsOn(behind)).toHaveLength(0);
  expect(b.live()).toHaveLength(0);
});

it('目標是隨機的：多輪之後兩側的敵人都會被攻擊；沒有敵人時不發射', () => {
  const b = bench(fireWand, 1);
  b.run(10);
  expect(b.live()).toHaveLength(0);
  const sides = [b.put(100, 0), b.put(-100, 0)];
  b.run(180 * 12);
  for (const e of sides) expect(b.hitsOn(e).length).toBeGreaterThan(0);
});

it('8 級：4 顆扇形展開，各穿透 2 個目標', () => {
  const b = bench(fireWand, 8);
  const pile = [60, 61, 62, 63].map((x) => b.put(x, 0));
  b.run(1);
  const angles = b.live().map((a) => a.angle).sort((x, y) => x - y);
  expect(angles.slice(1).map((v, i) => v - angles[i]!)).toEqual([0.2, 0.2, 0.2].map((v) => expect.closeTo(v)));
  b.run(100);
  expect(b.hits).toHaveLength(4 * 3);
  expect(pile.every((e) => b.hitsOn(e).length <= 4)).toBe(true);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('數值加成：傷害、大小、速度、壽命、冷卻、數量', () => {
  const b = bench(fireWand, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(500, 0);
  b.run(1);
  const [a] = b.live();
  expect(b.live()).toHaveLength(3);
  expect([a!.shape.r, a!.life]).toEqual([32, 419]);
  expect(Math.hypot(a!.vx, a!.vy)).toBeCloseTo(460);
  b.run(89);
  expect(b.hitsOn(e)[0]!.amount).toBe(b.weapon.base.damage * 2);
  const before = b.live().length;
  b.run(1); // 第 91 步是下一輪
  expect(b.live()).toHaveLength(before + 3);
});
