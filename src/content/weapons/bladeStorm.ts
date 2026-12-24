// 千刃風暴（飛刀的進化）：朝面向連續射出飛刀，橫向位置隨機。
import { defineWeapon, fireProjectile, setObb } from '../../core';

const LENGTH = 2.5;
const HALF_WIDTH = 24;

export const bladeStorm = defineWeapon({
  id: 'blade-storm',
  color: 0xf4f8ff,
  tags: ['projectile', 'physical'],
  evolved: true,
  levels: [{ damage: 34, cooldown: 0.1, amount: 1, interval: 0.03, speed: 720, duration: 1.3, radius: 6, pierce: 5, knockback: 60 }],
  fire(game, weapon) {
    const { player } = game;
    const { radius } = weapon.stats;
    const side = weapon.rng.range(-HALF_WIDTH, HALF_WIDTH);
    const x = player.x - Math.sin(player.facing) * side;
    const y = player.y + Math.cos(player.facing) * side;
    const a = fireProjectile(game, weapon, player.facing, x, y);
    setObb(a.shape, x, y, radius * LENGTH, radius, player.facing);
  },
});
