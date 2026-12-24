// 鏡影戒：第 1、3、5 級投射物數量各 +1；第 2、4 級傷害各 +5%。
import { definePassive } from '../../core';

export const mirrorRing = definePassive({
  id: 'mirror-ring',
  color: 0x8ce0e6,
  weight: 40, // 額外投射物影響極大，降低出現率
  maxLevel: 5,
  modifiers: (level) => [
    { stat: 'amount', layer: 'flat', value: Math.ceil(level / 2) },
    { stat: 'might', layer: 'percent', value: 0.05 * Math.floor(level / 2) },
  ],
});
