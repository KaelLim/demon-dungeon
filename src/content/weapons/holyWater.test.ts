import { expect, it } from 'vitest';
import { holyWater } from './holyWater';
import { bench } from './weaponTestKit';

it('1 級：預警後落地，區域內全部每 0.4 秒受傷一次，持續 2 秒', () => {
  const b = bench(holyWater, 1);
  const target = b.put(200, 0);
  b.run(18);
  expect(b.live()[0]).toMatchObject({ x: 200, y: 0 });
  expect(b.hits).toHaveLength(0);
  b.run(200);
  expect(b.hitsOn(target).map((h) => h.step)).toEqual([19, 43, 67, 91, 115]);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
  expect(b.live()).toHaveLength(0);
});

it('區域留在原地，同時傷害範圍內的多個目標', () => {
  const b = bench(holyWater, 1);
  const pair = [b.put(200, 0), b.put(230, 0)]; // 不論選到哪隻，另一隻都在 50 內
  const far = b.put(200, 700); // 畫面外，不會被選為目標
  b.game.input.moveY = -1;
  b.run(60);
  expect(pair.map((e) => b.hitsOn(e).length)).toEqual([2, 2]);
  expect(b.hitsOn(far)).toHaveLength(0);
});

it('沒有目標時不進入冷卻', () => {
  const b = bench(holyWater, 1);
  b.run(100);
  b.put(50, 0);
  b.run(1);
  expect(b.live()).toHaveLength(1);
});

it('8 級：每輪 4 個區域，重疊時各自造成傷害', () => {
  const b = bench(holyWater, 8);
  const e = b.put(100, 0);
  b.run(239); // 冷卻 240 步
  // 每個區域持續 180 步、間隔 24 步：8 次
  expect(b.hitsOn(e)).toHaveLength(4 * 8);
  expect(b.hits.every((h) => h.amount === b.weapon.base.damage)).toBe(true);
});

it('數值加成：傷害、範圍、持續時間、冷卻、數量', () => {
  const b = bench(holyWater, 1, { might: 1, area: 1, duration: 1, cooldown: -0.5, amount: 1 });
  const e = b.put(200, 0);
  b.run(13);
  expect(b.live().map((a) => [a.shape.r, a.life])).toEqual([[100, 240], [100, 240]]);
  b.run(20);
  expect(b.hitsOn(e)[0]!.amount).toBe(b.weapon.base.damage * 2);
  b.run(88); // 第 121 步是下一輪
  expect(b.live()).toHaveLength(3);
});
