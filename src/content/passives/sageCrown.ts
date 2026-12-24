// 賢者之冠：每級獲得經驗 +8%。
import { definePassive } from '../../core';

export const sageCrown = definePassive({
  id: 'sage-crown',
  color: 0xf0d060,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'growth', layer: 'percent', value: 0.08 * level }],
});
