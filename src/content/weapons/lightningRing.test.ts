import { expect, it } from 'vitest';
import { bench } from './weaponTestKit';
import { lightningRing } from './lightningRing';

it('1 級：同時劈中 2 個不同的敵人，各受傷一次', () => {
  const b = bench(lightningRing, 1);
  const far = [b.put(-300, 0), b.put(300, 0)];
  b.run(179); // 冷卻 180 步
  expect(far.map((e) => b.hitsOn(e))).toEqual(far.map((e) => [{ step: 1, uid: e.uid, amount: b.weapon.base.damage }]));
  b.run(2);
  expect(b.hits).toHaveLength(4);
});

it('落點附近的敵人一起受傷，範圍外與畫面外不受影響', () => {
  const b = bench(lightningRing, 1);
  const cluster = [b.put(200, 0), b.put(215, 0), b.put(200, 20)];
  const offscreen = b.put(900, 0);
  b.run(30);
  expect(cluster.map((e) => b.hitsOn(e).length)).toEqual([2, 2, 2]); // 兩道都落在這一群
  expect(b.hitsOn(offscreen)).toHaveLength(0);
});

it('敵人比落雷少時會重複劈；沒有敵人時不進入冷卻', () => {
  const b = bench(lightningRing, 1);
  b.run(50);
  const only = b.put(100, 0);
  b.run(1);
  expect(b.hitsOn(only)).toHaveLength(2);
});

it('8 級：6 道落雷', () => {
  const b = bench(lightningRing, 8);
  const e = b.put(200, 0);
  b.run(100);
  expect(b.hitsOn(e).map((h) => h.amount)).toEqual(Array(6).fill(b.weapon.base.damage));
});

it('數值加成：傷害、範圍、冷卻、數量有效；持續時間刻意無效', () => {
  const b = bench(lightningRing, 1, { might: 1, area: 1, cooldown: -0.5, amount: 2, duration: 5 });
  const e = b.put(100, 0);
  b.run(1);
  expect(b.live().map((a) => [a.shape.r, a.life])).toEqual([[60, 5], [60, 5], [60, 5], [60, 5]]);
  expect(b.hits.map((h) => h.amount)).toEqual(Array(4).fill(b.weapon.base.damage * 2));
  b.run(90); // 第 91 步是下一輪
  expect(b.hitsOn(e)).toHaveLength(8);
});
