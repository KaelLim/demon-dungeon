// 金幣：數量會乘上 greed。
import { definePickup } from '../../core';

export const goldCoin = definePickup({
  id: 'gold-coin',
  color: 0xffd34d,
  tags: ['vacuum'],
  radius: 6,
  value: 1,
  mergeAt: 100,
  tier: (value) => (value >= 100 ? 2 : value >= 10 ? 1 : 0),
  collect(game, pickup) {
    game.progression.gainGold(pickup.value);
  },
});
