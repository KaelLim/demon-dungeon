import { expect, it } from 'vitest';
import { angleDelta } from '../../core';
import { reaperScythe } from './reaperScythe';
import { bench } from './weaponTestKit';

it('9 把向四周飛出，不限穿透，每把對同一目標只命中一次', () => {
  const b = bench(reaperScythe, 1);
  const pile = Array.from({ length: 12 }, (_, i) => b.put(60 + i, 0));
  const around = [b.put(0, 80), b.put(-80, 0), b.put(0, -80)];
  b.run(1);
  const blades = b.live();
  expect(blades).toHaveLength(9);
  b.run(120);
  expect(b.live()).toHaveLength(9);
  for (const e of [...pile, ...around]) {
    expect(b.hitsOn(e).length).toBeGreaterThan(0);
    expect(b.hitsOn(e).length).toBeLessThanOrEqual(9);
  }
  for (const a of blades) expect([...a.hits.values()].every((next) => next === Infinity)).toBe(true);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('螺旋：方向逐漸旋轉，速度大小不變', () => {
  const b = bench(reaperScythe, 1);
  b.run(1);
  const a = b.live()[0]!;
  const start = Math.atan2(a.vy, a.vx);
  b.run(60);
  expect(angleDelta(start, Math.atan2(a.vy, a.vx))).toBeCloseTo(0.9);
  expect(Math.hypot(a.vx, a.vy)).toBeCloseTo(270);
});

it('數值加成：傷害、大小、速度、壽命、冷卻、數量', () => {
  const b = bench(reaperScythe, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.5, amount: 1 });
  b.run(1);
  const [a] = b.live();
  expect(b.live()).toHaveLength(10);
  expect([a!.damage, a!.shape.hw, a!.life]).toEqual([b.weapon.base.damage * 2, 48, 359]);
  expect(Math.hypot(a!.vx, a!.vy)).toBeCloseTo(540);
  b.run(90);
  expect(b.live()).toHaveLength(20);
});
