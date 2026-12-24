// 血之契約：每級傷害 +15%，但最大生命 -8%。
import { definePassive } from '../../core';

export const bloodPact = definePassive({
  id: 'blood-pact',
  color: 0x8b1a2b,
  weight: 60,
  maxLevel: 5,
  modifiers: (level) => [
    { stat: 'might', layer: 'percent', value: 0.15 * level },
    { stat: 'maxHp', layer: 'percent', value: -0.08 * level },
  ],
});
