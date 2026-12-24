// 飛刀 + 鷹羽（投射物速度）→ 千刃風暴
import { defineEvolution } from '../../core';

export const evolveBladeStorm = defineEvolution({
  id: 'blade-storm',
  weapon: 'throwing-knife',
  passive: 'hawk-feather',
  result: 'blade-storm',
});
