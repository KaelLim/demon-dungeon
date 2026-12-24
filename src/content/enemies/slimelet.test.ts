import { expect, it } from 'vitest';
import { Game } from '../../core';
import { slimelet } from './slimelet';

it('小史萊姆：先彈離玩家，再追擊', () => {
  const game = new Game({ content: [slimelet], seed: 1 });
  const e = game.spawnEnemy('slimelet', 200, 0)!;
  game.step();
  expect(e.vx).toBeGreaterThan(0);
  for (let i = 0; i < 20; i++) game.step();
  expect(e.vx).toBeLessThan(0);
});
