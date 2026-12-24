import { expect, it } from 'vitest';
import { Game } from '../../core';
import { hound } from './hound';

it('獵犬：玩家移動時攔截前方，靜止時直追', () => {
  const game = new Game({ content: [hound], seed: 1 });
  const e = game.spawnEnemy('hound', 300, 0)!;
  game.step();
  expect(e.vy).toBe(0);
  expect(e.vx).toBeCloseTo(-hound.speed, 6);
  game.input.moveY = 1;
  game.step();
  // 玩家才剛移動，直追的話 vy 幾乎為 0
  expect(e.vy).toBeGreaterThan(hound.speed * 0.3);
  expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(hound.speed, 6);
});
