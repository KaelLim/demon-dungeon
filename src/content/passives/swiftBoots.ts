// 疾風靴：每級移動速度 +10%。
import { definePassive } from '../../core';

export const swiftBoots = definePassive({
  id: 'swift-boots',
  color: 0x7de0a0,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'moveSpeed', layer: 'percent', value: 0.1 * level }],
});
