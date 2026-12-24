import { expect, it } from 'vitest';
import { Game } from '../../core';
import { warden } from './warden';

it('獄卒：朝生成時的玩家位置收攏後停住，形成沒有空隙的圍牆，時間到消散', () => {
  const game = new Game({ content: [warden], seed: 1 });
  game.director.spawnGroup('warden', 36, 'ring', 420);
  expect(game.enemies.activeCount).toBe(36);
  game.input.moveX = 0.1; // 玩家移動不會改變收攏中心
  for (let i = 0; i < 600; i++) game.step();
  const list = Array.from({ length: 36 }, (_, i) => game.enemies.at(i));
  for (const e of list) expect(Math.hypot(e.x, e.y)).toBeCloseTo(110, -1);
  // 相鄰兩隻的空隙小於玩家直徑
  const gap = (2 * Math.PI * 110) / 36 - warden.radius * 2;
  expect(gap).toBeLessThan(game.player.hurt.r * 2);
  for (let i = 0; i < 301; i++) game.step();
  expect(game.enemies.activeCount).toBe(0);
  expect(game.player.kills).toBe(0);
});

it('獄卒：在畫面外生成，先快速就位，再以正常速度一起收攏', () => {
  const game = new Game({ content: [warden], seed: 1 });
  const { viewHalfWidth, viewHalfHeight } = game.config;
  game.director.spawnGroup('warden', 36, 'ring');
  const list = Array.from({ length: 36 }, (_, i) => game.enemies.at(i));
  for (const e of list) expect(Math.abs(e.x) >= viewHalfWidth || Math.abs(e.y) >= viewHalfHeight).toBe(true);
  const distances = (): number[] => list.map((e) => Math.hypot(e.x, e.y));
  for (let i = 0; i < 60; i++) game.step();
  for (const d of distances()) expect(Math.abs(d - 420)).toBeLessThan(5);
  for (let i = 0; i < 120; i++) game.step();
  for (const d of distances()) expect(Math.abs(d - (420 - 2 * warden.speed))).toBeLessThan(5);
  for (let i = 0; i < 360; i++) game.step();
  for (const d of distances()) expect(d).toBeCloseTo(110, -1);
});
