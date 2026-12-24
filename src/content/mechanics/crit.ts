// 暴擊：依暴擊率擲骰，成功時傷害乘上暴擊倍率。
import { defineMechanic } from '../../core';

export const crit = defineMechanic({
  id: 'crit',
  install(ctx) {
    ctx.onDamage('crit', (info) => {
      if (info.critChance <= 0 || !ctx.rng.chance(info.critChance)) return;
      info.crit = true;
      info.amount *= info.critMult;
    });
  },
});
