// 獵魔人：均衡型，生命略高，每 10 級傷害 +10%（最多 +50%）。
import { defineCharacter } from '../../core';

export const hunter = defineCharacter({
  id: 'hunter',
  color: 0xf2d16b,
  startingWeapon: 'magic-wand',
  modifiers: (level) => [
    { stat: 'maxHp', layer: 'flat', value: 20 },
    { stat: 'might', layer: 'percent', value: 0.1 * Math.min(5, Math.floor(level / 10)) },
  ],
});
