// 石像：緩慢、厚血、有護甲，幾乎推不動，會替後方的怪物擋子彈。
import { defineEnemy, moveToward } from '../../core';

export const golem = defineEnemy({
  id: 'golem',
  color: 0x7d7f86,
  hp: 60,
  speed: 32,
  damage: 15,
  radius: 20,
  mass: 8,
  armor: 2,
  xp: 5,
  step(game, enemy) {
    moveToward(enemy, game.player);
  },
});
