// 回血：每步依 regen 數值回復生命。8 秒未受傷後另有自癒，每秒回復最大生命的 0.5%，受傷即中斷。
// 負的 regen 會流失生命，但最多流失到 1，不會直接致死。停用後 regen 數值完全無效。
import { DT, defineMechanic, toSteps } from '../../core';

const DELAY = toSteps(8);
const RATIO_PER_SECOND = 0.005;

export const recovery = defineMechanic({
  id: 'recovery',
  install(ctx) {
    const { player } = ctx.game;
    let calm = 0;
    /** 目前掛上的每秒回復量，0 代表沒有。 */
    let current = 0;
    let handle = 0;
    ctx.exposeState(() => [calm, current]);

    const setRate = (rate: number): void => {
      if (rate === current) return;
      if (current > 0) player.stats.remove(handle);
      if (rate > 0) handle = ctx.addModifier({ stat: 'regen', layer: 'flat', value: rate });
      current = rate;
    };
    ctx.onStep(() => {
      if (calm < DELAY) calm++;
      else setRate(player.maxHp * RATIO_PER_SECOND);
      const regen = player.stats.get('regen') * DT;
      if (regen >= 0) player.hp = Math.min(player.maxHp, player.hp + regen);
      else player.hp = Math.max(Math.min(player.hp, 1), player.hp + regen);
    });
    ctx.on('damageTaken', (info) => {
      if (info.dealt <= 0) return;
      calm = 0;
      setRate(0);
    });
  },
});
