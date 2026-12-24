import { expect, it } from 'vitest';
import { Game, defineEnemy } from '../../core';
import { necromancer } from './necromancer';

const minion = defineEnemy({ id: 'zombie', color: 0, hp: 5, speed: 0, damage: 0, radius: 5, xp: 0, step() {} });

it('死靈法師：輪流召喚與發射扇形彈幕', () => {
  const game = new Game({ content: [necromancer, minion], seed: 1 });
  game.spawnEnemy('necromancer', 300, 0);
  for (let i = 0; i < 150; i++) game.step();
  expect([game.enemies.activeCount, game.attacks.activeCount]).toEqual([6, 0]);
  for (let i = 0; i < 150; i++) game.step();
  expect([game.enemies.activeCount, game.attacks.activeCount]).toEqual([6, 5]);
  for (let i = 0; i < 120; i++) game.step();
  expect(game.player.hp).toBeLessThan(game.player.maxHp);
});

it('死靈法師：召喚對象不存在時仍可運作', () => {
  const game = new Game({ content: [necromancer], seed: 1 });
  game.spawnEnemy('necromancer', 300, 0);
  for (let i = 0; i < 300; i++) game.step();
  expect([game.enemies.activeCount, game.attacks.activeCount]).toEqual([1, 5]);
});
