// 斧：向上拋出後落下的旋轉方框，傷害高、可穿透多個目標。
import { defineWeapon, fireProjectile, setObb } from '../../core';

const GRAVITY = 900;
const FAN = 0.16;
const SPIN = 11;

export const axe = defineWeapon({
  id: 'axe',
  color: 0xb8c4cc,
  tags: ['projectile', 'physical'],
  levels: [
    { damage: 24, cooldown: 3, amount: 1, interval: 0.15, speed: 560, duration: 2.5, radius: 15, pierce: 2, knockback: 100 },
    { amount: 2 },
    { damage: 38 },
    { pierce: 4 },
    { amount: 3 },
    { damage: 55 },
    { pierce: 6 },
    { damage: 75, amount: 4 },
  ],
  fire(game, weapon, index) {
    const { facingX } = game.player;
    const { speed, radius } = weapon.stats;
    // 第一把略朝面向，之後左右交替散開
    const spread = index === 0 ? 0 : ((index + 1) >> 1) * (index % 2 === 1 ? -1 : 1);
    const tilt = (0.6 + spread) * FAN * facingX + weapon.rng.range(-0.04, 0.04);
    const a = fireProjectile(game, weapon, -Math.PI / 2 + tilt);
    // 重力隨飛行速度同比增加：飛得更快更高，滯空時間不變
    a.ay = GRAVITY * (speed / weapon.base.speed);
    a.spin = SPIN * facingX;
    setObb(a.shape, a.x, a.y, radius, radius * 0.7, a.angle);
  },
});
