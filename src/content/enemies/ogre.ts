// 巨魔（菁英）：追擊玩家，靠近時停下蓄力重擊地面。必掉寶箱。
import { defineEnemy, enemyBlast, moveToward } from '../../core';

const SLAM_RANGE = 120;
const SLAM_RADIUS = 125;
const SLAM_DAMAGE = 1.5;
const WINDUP_STEPS = 48;
/** 兩次重擊之間至少間隔。 */
const COOLDOWN_STEPS = 150;

export const ogre = defineEnemy({
  id: 'ogre',
  color: 0xc9a227,
  tags: ['elite'],
  hp: 220,
  speed: 70,
  damage: 18,
  radius: 26,
  mass: 15,
  armor: 1,
  xp: 25,
  drops: [{ pickup: 'chest', chance: 'always' }],
  ignoreCap: true,
  step(game, enemy) {
    const { player } = game;
    enemy.timer++;
    if (enemy.state === 1) {
      if (enemy.timer < WINDUP_STEPS) return;
      enemy.state = 0;
      enemy.timer = 0;
    }
    moveToward(enemy, player);
    if (enemy.timer < COOLDOWN_STEPS) return;
    if ((player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2 > SLAM_RANGE * SLAM_RANGE) return;
    enemy.vx = enemy.vy = 0;
    enemy.state = 1;
    enemy.timer = 0;
    enemyBlast(game, enemy, enemy.x, enemy.y, SLAM_RADIUS, WINDUP_STEPS / 60).damage *= SLAM_DAMAGE;
  },
});
