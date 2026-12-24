import { expect, it } from 'vitest';
import { ShapeKind } from '../../core';
import { bench } from './weaponTestKit';
import { whip } from './whip';

it('1 級：扇形內全部各命中一次，背後、側面與範圍外不受影響', () => {
  const b = bench(whip, 1);
  const inside = [b.put(50, 0), b.put(100, 40), b.put(125, 0)];
  const outside = [b.put(-60, 0), b.put(0, 90), b.put(140, 0)];
  b.run(1);
  expect(b.live()[0]!.shape.kind).toBe(ShapeKind.Sector);
  b.run(60);
  expect(inside.map((e) => b.hitsOn(e).length)).toEqual([1, 1, 1]);
  expect(outside.flatMap((e) => b.hitsOn(e))).toEqual([]);
  expect(b.hits.every((h) => h.amount === 12)).toBe(true);
  b.run(30); // 冷卻 81 步後第二次揮擊
  expect(b.hitsOn(inside[0]!)).toHaveLength(2);
});

it('面向左邊時改打左側，扇形跟著玩家移動', () => {
  const b = bench(whip, 1);
  const left = b.put(-60, 0);
  const right = b.put(80, 0);
  b.game.input.moveX = -1;
  b.run(5);
  expect(b.hitsOn(left)).toHaveLength(1);
  expect(b.hitsOn(right)).toHaveLength(0);
  expect(b.live()[0]!.x).toBe(b.game.player.x);
});

it('8 級：前後各一下，距離更遠', () => {
  const b = bench(whip, 8);
  const front = b.put(160, 0);
  const back = b.put(-160, 0);
  b.run(30);
  expect(b.hitsOn(front).map((h) => h.amount)).toEqual([45]);
  expect(b.hitsOn(back).map((h) => h.amount)).toEqual([45]);
  expect(b.hitsOn(back)[0]!.step - b.hitsOn(front)[0]!.step).toBe(7);
});

it('數值加成：傷害、範圍、冷卻、數量有效；持續時間刻意無效', () => {
  const b = bench(whip, 1, { might: 0.5, area: 1, cooldown: -0.5, amount: 1, duration: 5 });
  const front = b.put(230, 0);
  const back = b.put(-230, 0);
  b.run(1);
  expect(b.live()[0]!.life).toBe(5);
  b.run(39);
  expect(b.hitsOn(front).map((h) => h.amount)).toEqual([18]);
  expect(b.hitsOn(back)).toHaveLength(1);
  b.run(10); // 冷卻縮短為 40.5 步
  expect(b.hitsOn(front)).toHaveLength(2);
});
