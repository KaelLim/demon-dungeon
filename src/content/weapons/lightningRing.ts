// 閃電戒指：同時對數個隨機敵人落雷，每道在落點造成小範圍傷害。同一輪盡量不選同一隻。
import { defineWeapon, randomEnemy, spawnArea } from '../../core';

/** 選到同一輪已劈過的目標時，最多重選幾次。 */
const RETRIES = 4;

export const lightningRing = defineWeapon({
  id: 'lightning-ring',
  color: 0xffee66,
  tags: ['area', 'lightning'],
  // 瞬間命中
  ignores: ['duration', 'projectileSpeed'],
  levels: [
    { damage: 14, cooldown: 3, amount: 2, duration: 0.1, radius: 30 },
    { amount: 3 },
    { damage: 20, radius: 36 },
    { amount: 4 },
    { damage: 27, radius: 42 },
    { amount: 5 },
    { damage: 34, cooldown: 2.6 },
    { amount: 6, radius: 50 },
  ],
  fire(game, weapon, index) {
    const struck = weapon.data; // 本輪已選目標的 uid
    if (index === 0) struck.length = 0;
    let target = randomEnemy(game, weapon.rng);
    for (let i = 0; i < RETRIES && target !== null && struck.includes(target.uid); i++) {
      target = randomEnemy(game, weapon.rng);
    }
    if (target === null) return false;
    struck.push(target.uid);
    spawnArea(game, weapon, target.x, target.y);
  },
});
