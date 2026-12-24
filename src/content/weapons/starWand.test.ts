import { expect, it } from 'vitest';
import { starWand } from './starWand';
import { bench } from './weaponTestKit';

it('每 0.15 秒一發，朝最近的敵人，穿透 2 個目標', () => {
  const b = bench(starWand, 1);
  const line = [100, 140, 180, 220].map((x) => b.put(x, 0));
  b.run(91); // 發射於第 1、10、19……91 步
  const [first, second, third, fourth] = line.map((e) => b.hitsOn(e).length);
  expect(first).toBeGreaterThanOrEqual(8);
  expect(second).toBeGreaterThanOrEqual(8);
  expect(third).toBeGreaterThanOrEqual(8);
  expect(fourth).toBe(0);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('數值加成：傷害、大小、速度、冷卻、數量', () => {
  const b = bench(starWand, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.4, amount: 1 });
  b.put(600, 0);
  b.run(1);
  const [a] = b.live();
  expect([a!.damage, a!.shape.r, a!.life]).toEqual([b.weapon.base.damage * 2, 16, 299]);
  expect(a!.vx).toBeCloseTo(920);
  b.run(29);
  expect(b.live().length).toBeGreaterThanOrEqual(8); // 無加成時 30 步只有 4 發
});
