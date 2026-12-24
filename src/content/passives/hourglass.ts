// 急促沙漏：每級冷卻時間 -7%。
import { definePassive } from '../../core';

export const hourglass = definePassive({
  id: 'hourglass',
  color: 0xd9c48a,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'cooldown', layer: 'percent', value: -0.07 * level }],
});
