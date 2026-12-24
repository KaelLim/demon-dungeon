// 殭屍：緩慢地直線追向玩家。
import { defineEnemy, moveToward } from '../../core';

export const zombie = defineEnemy({
  id: 'zombie',
  color: 0x6b8f5a,
  hp: 6,
  speed: 55,
  damage: 8,
  radius: 12,
  xp: 1,
  step(game, enemy) {
    moveToward(enemy, game.player);
  },
});
