// 鞭 + 生命之器（最大生命）→ 血鞭
import { defineEvolution } from '../../core';

export const evolveBloodWhip = defineEvolution({
  id: 'blood-whip',
  weapon: 'whip',
  passive: 'heart-vessel',
  result: 'blood-whip',
});
