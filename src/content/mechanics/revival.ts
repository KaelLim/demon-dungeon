// 復活：死亡時若還有復活次數（revival 數值），回復部分生命並短暫無敵，
// 同時對周圍怪物造成傷害並強力擊退，避免原地再次死亡。停用後不會復活。
import { defineMechanic, setCircle } from '../../core';

const RADIUS = 260;
const DAMAGE = 50;
const KNOCKBACK = 1400;
const LIFE_STEPS = 12;
const SOURCE = 'mechanic:revival';
const TAGS: readonly string[] = ['revival'];

export const revival = defineMechanic({
  id: 'revival',
  install(ctx) {
    const { game } = ctx;
    const { player, config } = game;
    /** 最近一次復活的時間點，與復活前原有的無敵步數。 */
    let grantedAt = -Infinity;
    let before = 0;
    ctx.exposeState(() => [grantedAt, before]);
    const shockwave = (): void => {
      const a = game.spawnAttack(player.x, player.y);
      a.sourceId = SOURCE;
      a.tags = TAGS;
      a.color = 0xffd27a;
      a.damage = DAMAGE;
      a.knockback = KNOCKBACK;
      a.pierce = Infinity;
      a.life = LIFE_STEPS;
      a.follow = true;
      setCircle(a.shape, a.x, a.y, RADIUS);
    };
    ctx.onPlayerDeath(() => {
      const left = Math.floor(player.stats.get('revival')) - player.revivalsUsed;
      if (left <= 0) return false;
      player.revivalsUsed++;
      player.hp = player.maxHp * config.reviveHpRatio;
      grantedAt = game.stepCount;
      before = player.invuln;
      player.invuln = config.reviveInvulnSteps;
      shockwave();
      game.events.emit('revived', { remaining: left - 1 });
      return true;
    });
    // 停用時收回還沒用完的無敵，並讓進行中的衝擊波立即消失
    ctx.onDispose(() => {
      const elapsed = game.stepCount - grantedAt;
      // 剩餘量不符代表已被其他來源覆寫，不可動它
      if (elapsed < config.reviveInvulnSteps && player.invuln === config.reviveInvulnSteps - elapsed) {
        player.invuln = Math.max(0, before - elapsed);
      }
      for (let i = 0; i < game.attacks.activeCount; i++) {
        const a = game.attacks.at(i);
        if (a.sourceId === SOURCE) a.alive = false;
      }
    });
  },
});
