// 鳳凰羽：第 1、5 級復活次數各 +1；每級最大生命 +3%。
import { definePassive } from '../../core';

export const phoenixFeather = definePassive({
  id: 'phoenix-feather',
  color: 0xff7a3c,
  weight: 40,
  maxLevel: 5,
  modifiers: (level) => [
    { stat: 'revival', layer: 'flat', value: level >= 5 ? 2 : 1 },
    { stat: 'maxHp', layer: 'percent', value: 0.03 * level },
  ],
});
