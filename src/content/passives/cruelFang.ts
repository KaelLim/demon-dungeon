// 殘虐之牙：每級暴擊倍率 +0.2。
import { definePassive } from '../../core';

export const cruelFang = definePassive({
  id: 'cruel-fang',
  color: 0xc84a4a,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'critMult', layer: 'flat', value: 0.2 * level }],
});
