// 生命之器：每級最大生命 +10%。
import { definePassive } from '../../core';

export const heartVessel = definePassive({
  id: 'heart-vessel',
  color: 0xe0506a,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'maxHp', layer: 'percent', value: 0.1 * level }],
});
