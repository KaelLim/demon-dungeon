// 聖水：落在隨機敵人腳下的圓形區域，持續傷害。落地前有短暫預警。
import { defineWeapon, randomEnemy, spawnArea, toSteps } from '../../core';

const FALL_SECONDS = 0.3;

export const holyWater = defineWeapon({
  id: 'holy-water',
  color: 0x66aaff,
  tags: ['area', 'holy'],
  ignores: ['projectileSpeed'],
  levels: [
    { damage: 5, cooldown: 4, duration: 2, amount: 1, interval: 0.2, radius: 50, hitInterval: 0.4 },
    { amount: 2 },
    { duration: 2.5, damage: 6 },
    { radius: 60 },
    { amount: 3 },
    { duration: 3, damage: 8 },
    { radius: 72 },
    { amount: 4, damage: 9 },
  ],
  fire(game, weapon) {
    const target = randomEnemy(game, weapon.rng);
    if (target === null) return false;
    spawnArea(game, weapon, target.x, target.y).delay = toSteps(FALL_SECONDS);
  },
});
