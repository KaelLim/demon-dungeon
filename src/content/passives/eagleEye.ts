// 鷹眼：每級暴擊率 +5 個百分點。
import { definePassive } from '../../core';

export const eagleEye = definePassive({
  id: 'eagle-eye',
  color: 0xf5f5dc,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'critChance', layer: 'flat', value: 0.05 * level }],
});
