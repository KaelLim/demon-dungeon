import { expect, it } from 'vitest';
import { Game, defineEnemy } from '../../core';
import { wraith } from './wraith';

it('怨靈：遠處以螺旋繞行，最後仍會命中玩家', () => {
  const game = new Game({ content: [wraith], seed: 1 });
  const e = game.spawnEnemy('wraith', 400, 0)!;
  let side = 0;
  for (let i = 0; i < 900; i++) {
    game.step();
    side = Math.max(side, Math.abs(e.y));
  }
  expect(side).toBeGreaterThan(80);
  expect(game.player.hp).toBeLessThan(game.player.maxHp);
});

it('怨靈：不會被其他怪物推開', () => {
  const block = defineEnemy({ id: 'block', color: 0, hp: 1, speed: 0, damage: 0, radius: 20, xp: 0, step() {} });
  const game = new Game({ content: [wraith, block], seed: 1 });
  const e = game.spawnEnemy('wraith', 300, 0)!;
  game.spawnEnemy('block', 300, 5);
  game.step();
  expect([e.pushX, e.pushY]).toEqual([0, 0]);
});
