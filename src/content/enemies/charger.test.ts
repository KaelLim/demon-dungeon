import { expect, it } from 'vitest';
import { Game } from '../../core';
import { charger } from './charger';

it('衝鋒者：蓄力時靜止，沿鎖定方向衝刺，之後喘息再重新接近', () => {
  const game = new Game({ content: [charger], seed: 1 });
  const e = game.spawnEnemy('charger', 200, 0)!;
  game.step();
  expect([e.state, e.vx]).toEqual([1, 0]);
  const start = e.x;

  game.input.moveY = 1; // 蓄力期間側移，方向不再修正
  while (e.state === 1) game.step();
  expect(e.state).toBe(2);
  expect(Math.abs(e.vx)).toBeGreaterThan(game.player.stats.get('moveSpeed') * 2);
  while (e.state === 2) game.step();
  expect(e.y).toBeCloseTo(0, 6);
  expect(e.x).toBeLessThan(start - 250);
  expect(game.player.hp).toBe(game.player.maxHp);

  expect([e.state, e.vx]).toEqual([3, 0]);
  while (e.state === 3) game.step();
  expect(e.state).toBe(0);
});

it('衝鋒者：站著不動會被撞到', () => {
  const game = new Game({ content: [charger], seed: 1 });
  game.spawnEnemy('charger', 200, 0);
  for (let i = 0; i < 90; i++) game.step();
  expect(game.player.hp).toBe(game.player.maxHp - charger.damage);
});
