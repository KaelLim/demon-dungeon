// 磁石：每級撿取範圍 +30%。
import { definePassive } from '../../core';

export const lodestone = definePassive({
  id: 'lodestone',
  color: 0x7088ff,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'pickupRange', layer: 'percent', value: 0.3 * level }],
});
