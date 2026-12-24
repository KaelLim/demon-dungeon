// 蝙蝠：快而脆，左右擺動著飛近；由波次表成群放出。
import { angleTo, defineEnemy } from '../../core';

/** 擺動的最大偏角（弧度）與每步相位。 */
const SWAY = 0.8;
const SWAY_RATE = 0.1;

export const bat = defineEnemy({
  id: 'bat',
  color: 0x8a5cc4,
  hp: 3,
  speed: 120,
  damage: 5,
  radius: 8,
  mass: 0.5,
  xp: 1,
  onSpawn(game, enemy) {
    enemy.data[0] = game.rng('enemy:bat').angle(); // 相位錯開，群體才不會整齊劃一
  },
  step(game, enemy) {
    const angle = angleTo(enemy, game.player) + Math.sin(enemy.data[0]! + enemy.age * SWAY_RATE) * SWAY;
    enemy.vx = Math.cos(angle) * enemy.speed;
    enemy.vy = Math.sin(angle) * enemy.speed;
  },
});
