// 寶箱：開出 1、3 或 5 個獎勵，條件達成時包含進化。掉落時指定 value 則固定為該數量。
// 帶 'no-magnet' 標籤，必須走過去開。
import { definePickup } from '../../core';

const TRIPLE_CHANCE = 0.12;
const QUINTUPLE_CHANCE = 0.03;

export const chest = definePickup({
  id: 'chest',
  color: 0xc98a3a,
  tags: ['no-magnet'],
  radius: 14,
  value: 0, // 0 代表開啟時依 luck 擲骰
  collect(game, pickup) {
    let count = Math.floor(pickup.value);
    if (count <= 0) {
      const roll = game.rng('pickup:chest').next() / Math.max(0.01, game.player.stats.get('luck'));
      count = roll < QUINTUPLE_CHANCE ? 5 : roll < QUINTUPLE_CHANCE + TRIPLE_CHANCE ? 3 : 1;
    }
    game.progression.openChest(count);
  },
});
