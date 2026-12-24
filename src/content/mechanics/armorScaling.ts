// 護甲減傷。玩家與怪物都先扣固定減免；玩家再依護甲得到百分比減傷，讓護甲面對後期高傷害仍有價值。
// 5 點護甲約再減 17%，10 點約 29%。原本 1 以上的傷害至少剩 1。負護甲會增加傷害，但沒有百分比加成。
// 帶 'ignore-armor' 標籤的傷害不受護甲影響。停用後護甲數值完全無效。
import { defineMechanic } from '../../core';

const HALF_ARMOR = 25;

export const armorScaling = defineMechanic({
  id: 'armor-scaling',
  install(ctx) {
    const { stats } = ctx.game.player;
    ctx.onDamage('mitigation', (info) => {
      const armor = info.enemy === null ? stats.get('armor') : (info.enemy.def.armor ?? 0);
      if (armor === 0 || info.amount <= 0 || info.tags.includes('ignore-armor')) return;
      const least = Math.min(info.amount, 1);
      const scale = info.enemy === null && armor > 0 ? HALF_ARMOR / (HALF_ARMOR + armor) : 1;
      info.amount = Math.max(least, (info.amount - armor) * scale);
    });
  },
});
