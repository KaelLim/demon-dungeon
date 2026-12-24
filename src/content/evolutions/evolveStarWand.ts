// 魔杖 + 急促沙漏（冷卻）→ 星辰法杖
import { defineEvolution } from '../../core';

export const evolveStarWand = defineEvolution({
  id: 'star-wand',
  weapon: 'magic-wand',
  passive: 'hourglass',
  result: 'star-wand',
});
