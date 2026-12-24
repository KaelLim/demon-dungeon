// 磁鐵：讓全場帶 'vacuum' 標籤的掉落物（經驗寶石、金幣）飛向玩家，不論距離。
// 藥水、炸彈、寶箱等不吸，讓玩家自行決定使用時機。
import { definePickup } from '../../core';

export const magnet = definePickup({
  id: 'magnet',
  color: 0x6f7dff,
  radius: 10,
  collect(game) {
    game.pickupSystem.attractAll('vacuum');
  },
});
