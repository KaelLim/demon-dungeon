// 力量護符：每級傷害 +10%。
import { definePassive } from '../../core';

export const mightCharm = definePassive({
  id: 'might-charm',
  color: 0xff8a5c,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'might', layer: 'percent', value: 0.1 * level }],
});
