// 聖騎士：耐打但緩慢。護甲每 10 級再 +1（最多 +3）。
import { defineCharacter } from '../../core';

export const knight = defineCharacter({
  id: 'knight',
  color: 0x9fb8d8,
  startingWeapon: 'whip',
  modifiers: (level) => [
    { stat: 'maxHp', layer: 'flat', value: 50 },
    { stat: 'armor', layer: 'flat', value: 1 + Math.min(3, Math.floor(level / 10)) },
    { stat: 'moveSpeed', layer: 'percent', value: -0.1 },
  ],
});
