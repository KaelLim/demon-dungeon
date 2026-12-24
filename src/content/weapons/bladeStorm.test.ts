import { expect, it } from 'vitest';
import { bladeStorm } from './bladeStorm';
import { bench } from './weaponTestKit';

it('朝面向連續發射，各穿透 5 個目標，每個目標一次', () => {
  const b = bench(bladeStorm, 1);
  const pile = Array.from({ length: 8 }, (_, i) => b.put(200 + i, 0));
  b.run(1);
  const a = b.live()[0]!;
  b.run(40);
  expect([...a.hits.keys()].length).toBeLessThanOrEqual(6);
  b.run(80);
  expect(b.hits.length).toBeGreaterThan(20);
  expect(b.hits.length % 6).toBe(0); // 每把命中的刀都剛好用完 6 次
  expect(pile.some((e) => b.hitsOn(e).length > 0)).toBe(true);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('數值加成：傷害、大小、速度、壽命、冷卻、數量', () => {
  const plain = bench(bladeStorm, 1);
  const b = bench(bladeStorm, 1, { might: 1, area: 1, projectileSpeed: 1, duration: 1, cooldown: -0.5, amount: 1 });
  b.run(1);
  const [a] = b.live();
  expect([a!.damage, a!.shape.hw, a!.shape.hh, a!.life]).toEqual([b.weapon.base.damage * 2, 30, 12, 155]);
  expect(a!.vx).toBeCloseTo(1440);
  b.run(59);
  plain.run(60);
  expect(plain.live()).toHaveLength(10);
  expect(b.live().length).toBeGreaterThanOrEqual(20);
});

it('數量增加後，縮短冷卻仍會提高射速，且加數量不會反而變慢', () => {
  const shots = (cooldown: number, amount: number): number => {
    let n = 0;
    const b = bench({ ...bladeStorm, fire: () => void n++ }, 1, { cooldown, amount });
    b.run(3600);
    return n;
  };
  expect(shots(-0.35, 3) / shots(0, 3)).toBeGreaterThan(1.5);
  expect(shots(-0.35, 3)).toBeGreaterThan(shots(-0.35, 2));
});
