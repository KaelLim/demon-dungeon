// 冰凍：帶 'ice' 標籤的傷害使怪物緩速 1.5 秒；緩速期間累積 4 次命中則凍結 1.2 秒，之後 3 秒內不會再被凍結。
// 撿到帶 'freeze-all' 標籤的掉落物時，凍結畫面內所有怪物 5 秒（無視免疫）。
// 凍結中的怪物不移動、不行動、沒有接觸傷害。不受數量上限限制的怪物（菁英、Boss）只會緩速。
// 角色帶 'imbue-ice' 標籤時，所有攻擊都會緩速。
import { EnemyStatus, defineMechanic, isOnScreen, toSteps, type Enemy } from '../../core';

const SLOW_SCALE = 0.6;
const SLOW_STEPS = toSteps(1.5);
const HITS_TO_FREEZE = 4;
const FREEZE_STEPS = toSteps(1.2);
const IMMUNE_STEPS = toSteps(3);
const FREEZE_ALL_STEPS = toSteps(5);
const FLAGS = EnemyStatus.Slowed | EnemyStatus.Frozen;

interface Chill {
  readonly enemy: Enemy;
  slow: number;
  hits: number;
  frozen: number;
  immune: number;
}

export const freeze = defineMechanic({
  id: 'freeze',
  install(ctx) {
    const { game } = ctx;
    const imbued = game.character?.tags?.includes('imbue-ice') ?? false;
    const active = new Map<number, Chill>();

    ctx.exposeState(() => [...active].flatMap(([uid, c]) => [uid, c.slow, c.hits, c.frozen, c.immune]));
    const chill = (enemy: Enemy): Chill => {
      let c = active.get(enemy.uid);
      if (c === undefined) active.set(enemy.uid, (c = { enemy, slow: 0, hits: 0, frozen: 0, immune: 0 }));
      return c;
    };

    ctx.onDamage('pre', (info) => {
      if (info.enemy !== null || info.attacker === null) return;
      if ((active.get(info.attacker.uid)?.frozen ?? 0) > 0) info.cancelled = info.attackerDisabled = true;
    });
    ctx.onDamage('post', (info) => {
      const { enemy } = info;
      if (enemy === null || !enemy.alive || enemy.hp <= 0 || info.dealt <= 0) return;
      if (!info.tags.includes('ice') && !(imbued && info.attack !== null)) return;
      const c = chill(enemy);
      c.slow = Math.max(c.slow, SLOW_STEPS);
      if (enemy.def.ignoreCap || c.frozen > 0 || c.immune > 0) return;
      if (++c.hits < HITS_TO_FREEZE) return;
      c.hits = 0;
      c.frozen = FREEZE_STEPS;
      c.immune = FREEZE_STEPS + IMMUNE_STEPS;
    });
    ctx.on('pickupCollected', ({ pickup }) => {
      if (!pickup.def.tags?.includes('freeze-all')) return;
      for (let i = 0; i < game.enemies.activeCount; i++) {
        const e = game.enemies.at(i);
        if (!e.alive || !isOnScreen(game, e)) continue;
        const c = chill(e);
        if (e.def.ignoreCap) c.slow = Math.max(c.slow, FREEZE_ALL_STEPS);
        else c.frozen = Math.max(c.frozen, FREEZE_ALL_STEPS);
      }
    });
    // moveScale 每步由核心還原為 1，因此停用後不留痕跡；狀態旗標則需自行清除
    ctx.onStep(() => {
      for (const c of active.values()) {
        c.enemy.status &= ~FLAGS;
        if (c.frozen > 0) {
          c.enemy.moveScale = 0;
          c.enemy.status |= EnemyStatus.Frozen;
        } else if (c.slow > 0) {
          c.enemy.moveScale *= SLOW_SCALE;
          c.enemy.status |= EnemyStatus.Slowed;
        }
        if (c.frozen > 0) c.frozen--;
        if (c.immune > 0) c.immune--;
        if (c.slow > 0 && --c.slow === 0) c.hits = 0;
        if (c.frozen === 0 && c.immune === 0 && c.slow === 0) active.delete(c.enemy.uid);
      }
    });
    ctx.on('enemyRemoved', ({ enemy }) => void active.delete(enemy.uid));
    ctx.onDispose(() => {
      for (const c of active.values()) c.enemy.status &= ~FLAGS;
    });
  },
});
