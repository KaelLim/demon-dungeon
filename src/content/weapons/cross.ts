// 十字架：朝最近敵人飛出後折返，去程與回程各可命中同一目標一次，不限穿透。
import { angleTo, defineWeapon, fireProjectile, nearestEnemy, type Attack, type Game } from '../../core';

/** 由發射到折返的秒數；折返距離為 speed × TURN_TIME / 2。 */
const TURN_TIME = 0.8;
const FAN = 0.3;

/** 等減速到反向；data[0] 為折返旗標，data[1]、data[2] 為去程方向。 */
function boomerang(_game: Game, a: Attack): void {
  const along = a.vx * a.data[1]! + a.vy * a.data[2]!;
  if (a.data[0] === 0) {
    if (along > 0) return;
    a.data[0] = 1;
    a.hits.clear();
  } else if (-along >= a.data[3]!) {
    a.ax = a.ay = 0; // 回程加速到去程的初速為止
  }
}

export const cross = defineWeapon({
  id: 'cross',
  color: 0xfff2a8,
  tags: ['projectile', 'holy'],
  levels: [
    { damage: 8, cooldown: 2, amount: 1, interval: 0.12, speed: 480, duration: 2.4, radius: 13, pierce: Infinity, knockback: 90 },
    { damage: 12 },
    { radius: 15, speed: 540 },
    { amount: 2 },
    { damage: 19 },
    { radius: 18, speed: 600 },
    { amount: 3 },
    { damage: 27 },
  ],
  fire(game, weapon, index) {
    const target = nearestEnemy(game, game.player);
    if (target === null) return false;
    const spread = ((index + 1) >> 1) * (index % 2 === 1 ? 1 : -1) * FAN;
    const angle = angleTo(game.player, target) + spread;
    const a = fireProjectile(game, weapon, angle);
    a.ax = -a.vx / TURN_TIME;
    a.ay = -a.vy / TURN_TIME;
    a.spin = 14;
    a.data[1] = Math.cos(angle);
    a.data[2] = Math.sin(angle);
    a.data[3] = weapon.stats.speed;
    a.onStep = boomerang;
  },
});
