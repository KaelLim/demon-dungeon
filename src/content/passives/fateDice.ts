// 命運骰：每級重抽 +1；第 1、3、5 級略過各 +1；第 2、4 級放逐各 +1。
import { definePassive } from '../../core';

export const fateDice = definePassive({
  id: 'fate-dice',
  color: 0xe8e8f0,
  weight: 60,
  maxLevel: 5,
  modifiers: (level) => [
    { stat: 'reroll', layer: 'flat', value: level },
    { stat: 'skip', layer: 'flat', value: Math.ceil(level / 2) },
    { stat: 'banish', layer: 'flat', value: Math.floor(level / 2) },
  ],
});
