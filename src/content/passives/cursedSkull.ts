// 詛咒頭骨：每級詛咒 +10%（怪物更多、血更厚），換取經驗 +5%。
import { definePassive } from '../../core';

export const cursedSkull = definePassive({
  id: 'cursed-skull',
  color: 0x9a4fc0,
  weight: 60,
  maxLevel: 5,
  modifiers: (level) => [
    { stat: 'curse', layer: 'percent', value: 0.1 * level },
    { stat: 'growth', layer: 'percent', value: 0.05 * level },
  ],
});
