// 鐵甲片：每級護甲 +1。
import { definePassive } from '../../core';

export const ironPlate = definePassive({
  id: 'iron-plate',
  color: 0x9aa7b5,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'armor', layer: 'flat', value: level }],
});
