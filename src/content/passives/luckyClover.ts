// 幸運草：每級幸運 +10%。
import { definePassive } from '../../core';

export const luckyClover = definePassive({
  id: 'lucky-clover',
  color: 0x58c96b,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'luck', layer: 'percent', value: 0.1 * level }],
});
