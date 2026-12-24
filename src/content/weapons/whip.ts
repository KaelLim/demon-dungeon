// 鞭：面前的扇形揮擊，命中數不限。多發時前後交替，第三發起角度略偏。
import { defineWeapon, setSector, spawnArea } from '../../core';

const ARC = (100 * Math.PI) / 180;
const TILT = 0.45;

export const whip = defineWeapon({
  id: 'whip',
  color: 0xe8c39a,
  tags: ['melee'],
  // 瞬間揮擊：不飛行，也不因持續時間而停留
  ignores: ['duration', 'projectileSpeed'],
  levels: [
    { damage: 12, cooldown: 1.35, amount: 1, interval: 0.12, duration: 0.1, range: 120, knockback: 180 },
    { amount: 2 },
    { damage: 17 },
    { damage: 22, range: 132 },
    { damage: 27 },
    { damage: 32, range: 145 },
    { damage: 37, cooldown: 1.2 },
    { damage: 45, range: 160 },
  ],
  fire(game, weapon, index) {
    const front = game.player.facingX > 0 ? 0 : Math.PI;
    const pair = index >> 1;
    const tilt = pair === 0 ? 0 : TILT * (pair % 2 === 1 ? -1 : 1);
    const a = spawnArea(game, weapon);
    a.angle = a.pangle = front + (index % 2 === 1 ? Math.PI : 0) + tilt;
    a.follow = true;
    setSector(a.shape, a.x, a.y, weapon.stats.range, a.angle, ARC);
  },
});
