import { expect, it } from 'vitest';
import { magicWand } from './magicWand';
import { bench } from './weaponTestKit';

it('1 級：只命中最近的敵人一次就消失；沒有目標時不進入冷卻', () => {
  const b = bench(magicWand, 1);
  b.run(30);
  expect(b.live()).toHaveLength(0);
  const near = b.put(100, 0);
  const behind = b.put(140, 0);
  b.put(0, 300);
  b.run(1);
  expect(b.live()).toHaveLength(1);
  b.run(60); // 冷卻 72 步，只發射一輪
  expect(b.hits).toEqual([{ step: expect.any(Number), uid: near.uid, amount: b.weapon.base.damage }]);
  expect(b.hitsOn(behind)).toHaveLength(0);
  expect(b.live()).toHaveLength(0);
});

it('8 級：每輪 4 發，各穿透 2 個目標', () => {
  const b = bench(magicWand, 8);
  const targets = [100, 140, 180, 220].map((x) => b.put(x, 0));
  b.run(59); // 冷卻 60 步
  expect(targets.map((t) => b.hitsOn(t).length)).toEqual([4, 4, 4, 0]);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('數值加成：傷害、大小、速度、壽命、冷卻、數量', () => {
  const b = bench(magicWand, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.5, amount: 2 });
  const e = b.put(400, 0);
  b.run(1);
  const [a] = b.live();
  expect(a!.shape.r).toBe(12);
  expect(Math.hypot(a!.vx, a!.vy)).toBeCloseTo(680);
  expect(a!.life).toBe(299);
  b.run(12);
  expect(b.live()).toHaveLength(3);
  b.run(24); // 第 37 步是下一輪
  expect(b.hitsOn(e).every((h) => h.amount === b.weapon.base.damage * 2)).toBe(true);
  expect(b.game.stepCount).toBe(37);
  expect(b.live().some((x) => x.age === 1)).toBe(true);
});
