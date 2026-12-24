// 經驗寶石：怪物死亡時掉落。帶 'xp' 標籤的掉落物會被核心用來承載經驗值。
// 場上滿 400 顆後不再增加，新的經驗併入既有寶石；分級隨總值升高。
import { definePickup } from '../../core';

export const xpGem = definePickup({
  id: 'xp-gem',
  color: 0x5cc8ff,
  tags: ['xp', 'vacuum'],
  radius: 6,
  mergeAt: 400,
  tier: (value) => (value >= 10 ? 2 : value >= 3 ? 1 : 0),
  collect(game, pickup) {
    game.progression.gainXp(pickup.value);
  },
});
