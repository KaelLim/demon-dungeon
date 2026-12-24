// 黃金面具：每級獲得金幣 +15%。
import { definePassive } from '../../core';

export const goldenMask = definePassive({
  id: 'golden-mask',
  color: 0xffd700,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'greed', layer: 'percent', value: 0.15 * level }],
});
