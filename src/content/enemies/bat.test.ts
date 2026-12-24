import { expect, it } from 'vitest';
import { Game } from '../../core';
import { bat } from './bat';

it('蝙蝠：左右擺動前進，最終仍會碰到玩家', () => {
  const game = new Game({ content: [bat], seed: 1 });
  const e = game.spawnEnemy('bat', 400, 0)!;
  let minY = 0;
  let maxY = 0;
  for (let i = 0; i < 360; i++) {
    game.step();
    minY = Math.min(minY, e.y);
    maxY = Math.max(maxY, e.y);
  }
  expect(maxY - minY).toBeGreaterThan(8);
  expect(game.player.hp).toBeLessThan(game.player.maxHp);
});

it('蝙蝠：同一群的擺動相位不同', () => {
  const game = new Game({ content: [bat], seed: 1 });
  const a = game.spawnEnemy('bat', 400, 0)!;
  const b = game.spawnEnemy('bat', 400, 100)!;
  expect(a.data[0]).not.toBe(b.data[0]);
});
