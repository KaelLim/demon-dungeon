// 怨靈：穿過其他怪物，以螺旋路徑繞到玩家側面與背後。
import { angleTo, clamp, defineEnemy } from '../../core';

/** 距離在 NEAR 以內直撲，到 FAR 時偏角達到最大。 */
const NEAR = 70;
const FAR = 260;
const MAX_OFFSET = 1.25;

export const wraith = defineEnemy({
  id: 'wraith',
  color: 0xaee6e6,
  hp: 18,
  speed: 95,
  damage: 8,
  radius: 11,
  solid: false,
  xp: 3,
  onSpawn(game, enemy) {
    enemy.state = game.rng('enemy:wraith').sign(); // 順時針或逆時針
  },
  step(game, enemy) {
    const { player } = game;
    const d = Math.sqrt((player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2);
    const offset = enemy.state * MAX_OFFSET * clamp((d - NEAR) / (FAR - NEAR), 0, 1);
    const angle = angleTo(enemy, player) + offset;
    enemy.vx = Math.cos(angle) * enemy.speed;
    enemy.vy = Math.sin(angle) * enemy.speed;
  },
});
