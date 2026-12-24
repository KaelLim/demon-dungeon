// 聖經：環繞玩家的書本（隨環繞方向旋轉的方框），持續時間結束後才開始冷卻。speed 為弧度／秒。
import { DT, TAU, defineWeapon, setObb, spawnArea, type Attack, type Game } from '../../core';

/** 累加角度而不用 age × speed，途中轉速改變才不會瞬移。 */
function orbit(_game: Game, a: Attack): void {
  const { speed, range } = a.weapon!.stats;
  a.data[0] = a.data[0]! + speed * DT;
  a.angle = a.data[0];
  a.offsetX = Math.cos(a.angle) * range;
  a.offsetY = Math.sin(a.angle) * range;
}

export const holyBible = defineWeapon({
  id: 'holy-bible',
  color: 0xf0e6c0,
  tags: ['orbit', 'holy'],
  cooldownAfterDuration: true,
  levels: [
    { damage: 12, cooldown: 3, duration: 3, amount: 1, speed: 3.2, range: 85, radius: 15, hitInterval: 0.5, knockback: 140 },
    { amount: 2 },
    { range: 100, speed: 3.8 },
    { damage: 19, duration: 3.5 },
    { amount: 3 },
    { range: 115, speed: 4.4 },
    { damage: 30, duration: 4 },
    { amount: 4 },
  ],
  fire(game, weapon, index, count) {
    const { radius } = weapon.stats;
    const a = spawnArea(game, weapon);
    a.follow = true;
    a.data[0] = (index / count) * TAU;
    a.angle = a.pangle = a.data[0];
    a.onStep = orbit;
    setObb(a.shape, a.x, a.y, radius * 0.8, radius, a.angle);
  },
});
