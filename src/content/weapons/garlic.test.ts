import { expect, it } from 'vitest';
import { garlic } from './garlic';
import { bench } from './weaponTestKit';

it('1 級：範圍內全部受傷，每 0.7 秒一次；範圍外不受影響', () => {
  const b = bench(garlic, 1);
  const inside = [b.put(0, 0), b.put(65, 0), b.put(0, -70)];
  const outside = b.put(80, 0);
  b.run(100);
  for (const e of inside) expect(b.hitsOn(e)).toEqual([1, 43, 85].map((step) => ({ step, uid: e.uid, amount: 4 })));
  expect(b.hitsOn(outside)).toHaveLength(0);
});

it('光環跟著玩家走，走進範圍的目標立即受傷', () => {
  const b = bench(garlic, 1);
  const e = b.put(100, 0);
  b.game.input.moveX = 1;
  b.run(30); // 走 75，途中進入範圍
  expect(b.hitsOn(e)).toHaveLength(1);
  expect(b.live()[0]!.x).toBe(b.game.player.x);
});

it('8 級：範圍與頻率提高', () => {
  const b = bench(garlic, 8);
  const e = b.put(110, 0);
  b.run(100);
  expect(b.hitsOn(e).map((h) => [h.step, h.amount])).toEqual([[1, 15], [34, 15], [67, 15], [100, 15]]);
});

it('冷卻不是整數步時，場上始終恰好一個光環', () => {
  const b = bench(garlic, 1, { cooldown: -0.13 }); // 36.54 步
  for (let i = 0; i < 600; i++) {
    b.run(1);
    expect(b.live()).toHaveLength(1);
  }
});

it('換新的那一步才走進範圍的目標不會被打兩次', () => {
  const b = bench(garlic, 1);
  b.run(42);
  const e = b.put(50, 0); // 第 43 步換新
  b.run(1);
  expect(b.hitsOn(e)).toHaveLength(1);
});

it('數值加成：傷害、範圍、冷卻有效；數量與持續時間刻意無效', () => {
  const b = bench(garlic, 1, { might: 1, area: 0.5, cooldown: -0.5, amount: 3, duration: 3 });
  const e = b.put(95, 0);
  b.run(43);
  expect(b.hitsOn(e).map((h) => [h.step, h.amount])).toEqual([[1, 8], [22, 8], [43, 8]]);
  expect(b.live()).toHaveLength(1);
});
