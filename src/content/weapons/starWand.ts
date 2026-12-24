// 星辰法杖（魔杖的進化）：幾乎不間斷地朝最近的敵人發射。
import { angleTo, defineWeapon, fireProjectile, nearestEnemy } from '../../core';

export const starWand = defineWeapon({
  id: 'star-wand',
  color: 0xc8f0ff,
  tags: ['projectile', 'magic'],
  evolved: true,
  levels: [{ damage: 48, cooldown: 0.15, amount: 1, interval: 0.04, speed: 460, duration: 2.5, radius: 8, pierce: 2, knockback: 100 }],
  fire(game, weapon) {
    const target = nearestEnemy(game, game.player);
    if (target === null) return false;
    fireProjectile(game, weapon, angleTo(game.player, target));
  },
});
