// 巨魔苔蘚：每級每秒回復 +0.3 生命。
import { definePassive } from '../../core';

export const trollMoss = definePassive({
  id: 'troll-moss',
  color: 0x5fae5a,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'regen', layer: 'flat', value: 0.3 * level }],
});
