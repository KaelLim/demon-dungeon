// 大蒜：跟隨玩家的圓形光環。每個冷卻週期換一個新光環，對範圍內每個目標傷害一次。
import { defineWeapon, spawnArea, type Attack, type Game } from '../../core';

/** 新光環出現的同一步，舊的在判定前消失：不重複傷害，畫面也不會閃爍。 */
function expireWhenReplaced(_game: Game, a: Attack): void {
  if (a.uid !== a.weapon!.data[0]) a.alive = false;
}

export const garlic = defineWeapon({
  id: 'garlic',
  color: 0xd9f2c4,
  tags: ['aura'],
  // 永久存在的單一光環；cooldown 就是傷害間隔
  ignores: ['amount', 'duration', 'projectileSpeed'],
  levels: [
    { damage: 4, cooldown: 0.7, radius: 62, knockback: 40 },
    { damage: 5, radius: 72 },
    { damage: 7 },
    { radius: 82, cooldown: 0.65 },
    { damage: 9 },
    { radius: 92, cooldown: 0.6 },
    { damage: 12 },
    { damage: 15, radius: 105, cooldown: 0.55 },
  ],
  fire(game, weapon) {
    const a = spawnArea(game, weapon);
    a.follow = true;
    a.life = Infinity;
    a.onStep = expireWhenReplaced;
    weapon.data[0] = a.uid; // 目前的光環
  },
});
