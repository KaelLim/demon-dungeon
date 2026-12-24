import { expect, it } from 'vitest';
import { thunderJudgement } from './thunderJudgement';
import { bench } from './weaponTestKit';

it('每道落雷原地劈兩次，第二次範圍較大', () => {
  const b = bench(thunderJudgement, 1);
  const target = b.put(200, 0);
  b.run(1);
  const outer = b.put(270, 0); // 52 + 10 之外、78 + 10 之內；於第一擊之後才出現，不會被選為目標
  b.run(100);
  const steps = b.hitsOn(target).map((h) => h.step);
  expect(steps).toHaveLength(14);
  expect(steps.slice(0, 7)).toEqual(Array(7).fill(1));
  expect(new Set(steps.slice(7)).size).toBe(1);
  expect(b.hitsOn(outer).map((h) => h.step)).toEqual(steps.slice(7));
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
  expect(b.live()).toHaveLength(0); // 不會無限連鎖
});

it('數值加成：傷害、範圍、冷卻、數量', () => {
  const b = bench(thunderJudgement, 1, { might: 1, area: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(100, 0);
  b.run(1);
  expect(b.live().map((a) => a.shape.r)).toEqual(Array(8).fill(104));
  b.run(60);
  expect(b.hitsOn(e).map((h) => h.amount)).toEqual(Array(16).fill(b.weapon.base.damage * 2));
  b.run(7); // 冷卻 66 步
  expect(b.hitsOn(e)).toHaveLength(24);
});
