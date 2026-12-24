import { expect, it } from 'vitest';
import { bloodWhip } from './bloodWhip';
import { bench } from './weaponTestKit';

it('前後同時命中，每個目標一次；命中時回血', () => {
  const b = bench(bloodWhip, 1);
  const sides = [b.put(190, 0), b.put(-190, 0)];
  b.game.player.hp = 50;
  b.run(30);
  expect(sides.map((e) => b.hitsOn(e))).toEqual(sides.map((e) => [{ step: 1, uid: e.uid, amount: 60 }]));
  expect(b.game.player.hp).toBe(51);
});

it('每次揮擊的回復量有上限', () => {
  const b = bench(bloodWhip, 1);
  for (let i = 0; i < 40; i++) b.put(50 + i, 0);
  b.game.player.hp = 50;
  b.run(30);
  expect(b.hits).toHaveLength(40);
  expect(b.game.player.hp).toBe(54);
});

it('數值加成：傷害、範圍、冷卻、數量', () => {
  const b = bench(bloodWhip, 1, { might: 1, area: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(370, 0);
  b.run(31);
  expect(b.hitsOn(e).map((h) => [h.step, h.amount])).toEqual([[1, 120], [1, 120], [31, 120], [31, 120]]);
});
