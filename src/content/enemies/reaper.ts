// 死神：時間到時登場。穿過一切、無法擊退，速度持續增加直到追上玩家。
// 血量高到一般情況下無法擊敗，但不是無敵。
import { defineEnemy, moveToward } from '../../core';

/** 每步增加的速度與上限。 */
const ACCELERATION = 0.25;
const MAX_SPEED = 480;

export const reaper = defineEnemy({
  id: 'reaper',
  color: 0xd8d8e8,
  tags: ['boss'],
  hp: 60000,
  speed: 110,
  damage: 5000,
  radius: 24,
  mass: Infinity,
  solid: false,
  ignoreCap: true,
  xp: 0,
  step(game, enemy) {
    moveToward(enemy, game.player, Math.min(MAX_SPEED, enemy.speed + enemy.age * ACCELERATION));
  },
});
