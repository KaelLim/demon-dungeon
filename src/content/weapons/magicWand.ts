// 魔杖：朝最近的敵人發射，命中一個就消失，高等級可穿透。
import { angleTo, defineWeapon, fireProjectile, nearestEnemy } from '../../core';

export const magicWand = defineWeapon({
  id: 'magic-wand',
  color: 0x7fd7ff,
  tags: ['projectile', 'magic'],
  levels: [
    { damage: 12, cooldown: 1.2, amount: 1, interval: 0.1, speed: 340, duration: 2.5, radius: 6, knockback: 120 },
    { amount: 2 },
    { cooldown: 1 },
    { amount: 3 },
    { damage: 24 },
    { amount: 4 },
    { pierce: 2 },
    { damage: 42 },
  ],
  fire(game, weapon) {
    const target = nearestEnemy(game, game.player);
    if (target === null) return false;
    fireProjectile(game, weapon, angleTo(game.player, target));
  },
});
