// 升級保護：關閉升級選單後短暫無敵，讓玩家重新進入狀況。
import { defineMechanic, toSteps } from '../../core';

const GUARD_STEPS = toSteps(0.5);

export const levelUpGuard = defineMechanic({
  id: 'level-up-guard',
  install(ctx) {
    const { game } = ctx;
    const { player } = game;
    /** 本次保護給予的時間點，與給予前原有的無敵步數。 */
    let grantedAt = -Infinity;
    let before = 0;
    ctx.exposeState(() => [grantedAt, before]);

    ctx.on('stateChanged', ({ from, to }) => {
      if (from !== 'levelup' || to !== 'running' || player.invuln >= GUARD_STEPS) return;
      grantedAt = game.stepCount;
      before = player.invuln;
      player.invuln = GUARD_STEPS;
    });
    ctx.onDispose(() => {
      const elapsed = game.stepCount - grantedAt;
      // 剩餘量不符代表已被其他來源（例如復活）覆寫，不可動它
      if (elapsed >= GUARD_STEPS || player.invuln !== GUARD_STEPS - elapsed) return;
      player.invuln = Math.max(0, before - elapsed);
    });
  },
});
