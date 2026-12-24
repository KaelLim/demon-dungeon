import { expect, it } from 'vitest';
import type { Game } from '../../core';
import { makeGame, run } from '../../core/testKit';
import { levelUpGuard } from './levelUpGuard';

function levelUp(game: Game): void {
  game.progression.gainXp(game.progression.xpToNext);
  run(game, 1);
  expect(game.state).toBe('levelup');
  game.chooseUpgrade(0);
}

it('升級保護：選完後無敵 0.5 秒，不縮短既有的無敵', () => {
  const game = makeGame([levelUpGuard]);
  levelUp(game);
  expect(game.combat.damagePlayer(10, 't')).toBe(0);
  run(game, 30);
  expect(game.combat.damagePlayer(10, 't')).toBe(10);
  game.player.invuln = 100;
  levelUp(game);
  expect(game.player.invuln).toBe(99);
  game.pause();
  game.resume();
  expect(game.player.invuln).toBe(99); // 一般暫停不觸發
});

it('停用：收回給予的無敵，還原成原本剩餘的量，不動其他來源的', () => {
  const game = makeGame([levelUpGuard]);
  game.player.invuln = 13;
  levelUp(game);
  run(game, 5);
  game.mechanics.disable('level-up-guard');
  expect(game.player.invuln).toBe(7); // 升級那一步先扣 1，再過 5 步
  game.player.invuln = 0;
  levelUp(game);
  expect(game.player.invuln).toBe(0);

  game.mechanics.enable('level-up-guard');
  levelUp(game);
  game.player.invuln = 120;
  game.mechanics.disable('level-up-guard');
  expect(game.player.invuln).toBe(120);
});
