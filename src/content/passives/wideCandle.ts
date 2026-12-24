// 擴散燭台：每級攻擊範圍 +10%。
import { definePassive } from '../../core';

export const wideCandle = definePassive({
  id: 'wide-candle',
  color: 0xffc266,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'area', layer: 'percent', value: 0.1 * level }],
});
