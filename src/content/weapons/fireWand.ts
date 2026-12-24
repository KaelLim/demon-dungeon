// 火杖：朝隨機敵人射出一排扇形展開的大型火球，慢而重。
import { angleTo, defineWeapon, fireProjectile, randomEnemy } from '../../core';

const FAN = 0.2;

export const fireWand = defineWeapon({
  id: 'fire-wand',
  color: 0xff7a33,
  tags: ['projectile', 'fire'],
  levels: [
    { damage: 30, cooldown: 3, amount: 2, speed: 230, duration: 3.5, radius: 16, knockback: 150 },
    { damage: 42 },
    { amount: 3, speed: 260 },
    { damage: 56 },
    { radius: 20, pierce: 1 },
    { damage: 74, speed: 290 },
    { amount: 4 },
    { damage: 100, pierce: 2 },
  ],
  fire(game, weapon, index, count) {
    if (index === 0) {
      const target = randomEnemy(game, weapon.rng);
      if (target === null) return false;
      weapon.data[0] = angleTo(game.player, target); // 同一輪共用方向
    }
    fireProjectile(game, weapon, weapon.data[0]! + (index - (count - 1) / 2) * FAN);
  },
});
