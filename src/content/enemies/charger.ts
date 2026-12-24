// 衝鋒者：接近 → 蓄力（鎖定方向） → 直線衝刺 → 喘息。側移即可閃避。
import { angleTo, defineEnemy, moveToward } from '../../core';

const APPROACH = 0;
const WINDUP = 1;
const DASH = 2;
const REST = 3;

const TRIGGER_RANGE = 260;
const WINDUP_STEPS = 48;
const DASH_STEPS = 45;
const REST_STEPS = 60;
const DASH_SPEED_SCALE = 6;

export const charger = defineEnemy({
  id: 'charger',
  color: 0xd9772b,
  hp: 30,
  speed: 60,
  damage: 10,
  radius: 15,
  mass: 5, // 衝刺時不會被怪群擋下
  xp: 4,
  step(game, enemy) {
    const { player } = game;
    enemy.timer++;
    switch (enemy.state) {
      case APPROACH:
        moveToward(enemy, player);
        if ((player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2 > TRIGGER_RANGE * TRIGGER_RANGE) return;
        enemy.vx = enemy.vy = 0;
        enemy.data[0] = angleTo(enemy, player);
        break;
      case WINDUP:
        enemy.vx = enemy.vy = 0;
        if (enemy.timer < WINDUP_STEPS) return;
        enemy.vx = Math.cos(enemy.data[0]!) * enemy.speed * DASH_SPEED_SCALE;
        enemy.vy = Math.sin(enemy.data[0]!) * enemy.speed * DASH_SPEED_SCALE;
        break;
      case DASH:
        if (enemy.timer < DASH_STEPS) return;
        enemy.vx = enemy.vy = 0;
        break;
      default:
        if (enemy.timer < REST_STEPS) return;
        break;
    }
    enemy.state = enemy.state === REST ? APPROACH : enemy.state + 1;
    enemy.timer = 0;
  },
});
