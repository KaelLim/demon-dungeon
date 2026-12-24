// 血鞭（鞭的進化）：前後同時揮擊，命中時回復生命，每次揮擊有回復上限。
import { defineWeapon, setSector, spawnArea, type Attack, type Game } from '../../core';

const ARC = (130 * Math.PI) / 180;
const HEAL_PER_HIT = 0.5;
const MAX_HEAL_PER_SWING = 4;

/** data[0] 為這次揮擊已給的回復量。 */
function drain(game: Game, a: Attack): void {
  if (a.data[0]! >= MAX_HEAL_PER_SWING) return;
  a.data[0] = a.data[0]! + HEAL_PER_HIT;
  game.heal(HEAL_PER_HIT);
}

export const bloodWhip = defineWeapon({
  id: 'blood-whip',
  color: 0xd9304f,
  tags: ['melee'],
  evolved: true,
  ignores: ['duration', 'projectileSpeed'],
  levels: [{ damage: 60, cooldown: 1, amount: 2, duration: 0.1, range: 185, knockback: 220 }],
  fire(game, weapon, index) {
    const front = game.player.facingX > 0 ? 0 : Math.PI;
    const a = spawnArea(game, weapon);
    a.angle = a.pangle = front + (index % 2 === 1 ? Math.PI : 0);
    a.follow = true;
    a.onHit = drain;
    setSector(a.shape, a.x, a.y, weapon.stats.range, a.angle, ARC);
  },
});
