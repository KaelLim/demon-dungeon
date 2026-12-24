// 閃電戒指 + 鏡影戒（數量）→ 雷霆審判
import { defineEvolution } from '../../core';

export const evolveThunderJudgement = defineEvolution({
  id: 'thunder-judgement',
  weapon: 'lightning-ring',
  passive: 'mirror-ring',
  result: 'thunder-judgement',
});
