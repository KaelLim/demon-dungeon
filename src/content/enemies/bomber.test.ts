import { expect, it } from 'vitest';
import { Game } from '../../core';
import { bomber } from './bomber';

function lit(): { game: Game; e: ReturnType<Game['spawnEnemy']> & object } {
  const game = new Game({ content: [bomber], seed: 1 });
  const e = game.spawnEnemy('bomber', 60, 0)!;
  game.step();
  expect(e.state).toBe(1);
  expect(game.attacks.activeCount).toBe(1);
  return { game, e };
}

it('自爆者：引信結束時爆炸傷到玩家，本體同步消失且不算擊殺', () => {
  const { game, e } = lit();
  let steps = 0;
  while (e.alive) {
    expect(game.player.hp).toBe(game.player.maxHp);
    game.step();
    steps++;
  }
  expect(steps).toBe(42);
  expect(game.player.hp).toBe(game.player.maxHp - bomber.damage * 2.5);
  expect(game.player.kills).toBe(0);
  expect(game.enemies.activeCount).toBe(0);
});

it('自爆者：預警期間離開範圍就不會受傷', () => {
  const { game } = lit();
  game.input.moveX = -1;
  for (let i = 0; i < 90; i++) game.step();
  expect(game.player.hp).toBe(game.player.maxHp);
});

it('自爆者：點燃前擊殺不會爆炸', () => {
  const game = new Game({ content: [bomber], seed: 1 });
  const e = game.spawnEnemy('bomber', 200, 0)!;
  game.combat.damageEnemy(e, 1e6, 'test');
  expect(game.attacks.activeCount).toBe(0);
  expect(game.player.kills).toBe(1);
});
