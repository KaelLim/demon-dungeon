// 寒霜懷錶：凍結畫面內所有怪物。凍結由讀取 'freeze-all' 標籤的機制執行；沒有該機制時撿取無效果。
import { definePickup } from '../../core';

export const frostClock = definePickup({
  id: 'frost-clock',
  color: 0x9fe8ff,
  tags: ['freeze-all'],
  radius: 10,
  collect() {},
});
