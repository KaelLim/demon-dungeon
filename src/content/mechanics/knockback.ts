// 擊退：攻擊命中後把怪物推開，初速除以怪物重量。
import { defineMechanic } from '../../core';

export const knockback = defineMechanic({
  id: 'knockback',
  install(ctx) {
    ctx.onDamage('post', (info) => {
      if (info.enemy === null || info.knockback <= 0) return;
      ctx.game.enemySystem.knockback(info.enemy, info.dirX, info.dirY, info.knockback);
    });
    // 停用時讓滑行中的怪物立即停下
    ctx.onDispose(() => {
      const { enemies } = ctx.game;
      for (let i = 0; i < enemies.activeCount; i++) {
        const e = enemies.at(i);
        e.kvx = e.kvy = 0;
      }
    });
  },
});
