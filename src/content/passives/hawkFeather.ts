// 鷹羽：每級投射物速度 +10%。
import { definePassive } from '../../core';

export const hawkFeather = definePassive({
  id: 'hawk-feather',
  color: 0xb8d4e8,
  maxLevel: 5,
  modifiers: (level) => [{ stat: 'projectileSpeed', layer: 'percent', value: 0.1 * level }],
});
