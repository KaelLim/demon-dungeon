// 補血藥水：回復固定生命。
import { definePickup } from '../../core';

export const potion = definePickup({
  id: 'potion',
  color: 0xff5f7a,
  radius: 9,
  value: 30,
  collect(game, pickup) {
    game.heal(pickup.value);
  },
});
