// 死神鐮（斧的進化）：向四面八方螺旋飛出的巨鐮，不限穿透。
import { DT, TAU, defineWeapon, fireProjectile, setObb, type Attack, type Game } from '../../core';

/** 飛行方向每秒旋轉的弧度。 */
const CURVE = 0.9;
const CURVE_COS = Math.cos(CURVE * DT);
const CURVE_SIN = Math.sin(CURVE * DT);

function spiral(_game: Game, a: Attack): void {
  const { vx, vy } = a;
  a.vx = vx * CURVE_COS - vy * CURVE_SIN;
  a.vy = vx * CURVE_SIN + vy * CURVE_COS;
}

export const reaperScythe = defineWeapon({
  id: 'reaper-scythe',
  color: 0x9a7bd6,
  tags: ['projectile', 'physical'],
  evolved: true,
  levels: [{ damage: 42, cooldown: 3, amount: 9, speed: 270, duration: 3, radius: 24, pierce: Infinity, knockback: 120 }],
  fire(game, weapon, index, count) {
    const { radius } = weapon.stats;
    const a = fireProjectile(game, weapon, (index / count) * TAU);
    a.spin = 9;
    a.onStep = spiral;
    setObb(a.shape, a.x, a.y, radius, radius * 0.6, a.angle);
  },
});
