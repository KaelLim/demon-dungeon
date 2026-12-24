// 飛刀：朝面向直射的細長方框，速度快，可穿透。多發時左右錯開。
import { defineWeapon, fireProjectile, setObb } from '../../core';

/** 刀身長寬比。 */
const LENGTH = 2.5;
/** 相鄰兩把的橫向間距。不隨 area 放大，否則範圍越大反而越容易打不中同一個目標。 */
const SPACING = 12;

export const throwingKnife = defineWeapon({
  id: 'throwing-knife',
  color: 0xd0d8e0,
  tags: ['projectile', 'physical'],
  levels: [
    { damage: 10, cooldown: 1, amount: 2, interval: 0.07, speed: 600, duration: 1.5, radius: 5, pierce: 2, knockback: 60 },
    { damage: 13 },
    { damage: 16, amount: 3 },
    { amount: 4 },
    { pierce: 3 },
    { amount: 5 },
    { damage: 22, amount: 6 },
    { damage: 28, pierce: 5 },
  ],
  fire(game, weapon, index) {
    const { player } = game;
    const { radius } = weapon.stats;
    // 0、+1、-1 輪替
    const side = (index % 3 === 2 ? -1 : index % 3) * SPACING;
    const x = player.x - Math.sin(player.facing) * side;
    const y = player.y + Math.cos(player.facing) * side;
    const a = fireProjectile(game, weapon, player.facing, x, y);
    setObb(a.shape, x, y, radius * LENGTH, radius, player.facing);
  },
});
