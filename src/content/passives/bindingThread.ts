// 束縛之線：每級效果持續時間 +10%。
import { definePassive } from '../../core';

export const bindingThread = definePassive({
  id: 'binding-thread',
  color: 0xa58be0,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'duration', layer: 'percent', value: 0.1 * level }],
});
