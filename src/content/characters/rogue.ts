// 毒刃客：快、脆、暴擊高，所有武器命中都會附加中毒（標籤 'imbue-poison'，由中毒機制讀取）。
// 暴擊率每 10 級再 +2 個百分點（最多 +10）。
import { defineCharacter } from '../../core';

export const rogue = defineCharacter({
  id: 'rogue',
  color: 0x7bc47f,
  tags: ['imbue-poison'],
  startingWeapon: 'throwing-knife',
  modifiers: (level) => [
    { stat: 'maxHp', layer: 'flat', value: -10 },
    { stat: 'moveSpeed', layer: 'percent', value: 0.15 },
    { stat: 'critChance', layer: 'flat', value: 0.1 + 0.02 * Math.min(5, Math.floor(level / 10)) },
  ],
});
