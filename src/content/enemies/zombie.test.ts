import { expect, it } from 'vitest';
import { Game } from '../../core';
import { zombie } from './zombie';

it('殭屍：直線追向玩家，並造成接觸傷害', () => {
  const game = new Game({ content: [zombie], seed: 1 });
  const e = game.spawnEnemy('zombie', 100, 0)!;
  for (let i = 0; i < 30; i++) game.step();
  expect(e.x).toBeCloseTo(100 - zombie.speed / 2, 6);
  expect(e.y).toBe(0);
  for (let i = 0; i < 120; i++) game.step();
  expect(game.player.hp).toBeLessThan(game.player.maxHp);
});
