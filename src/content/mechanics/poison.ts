// 中毒：帶 'poison' 標籤的傷害疊加一層毒（最多 5 層），每 0.5 秒每層造成該次傷害的 5%，持續 4 秒。
// 與燃燒的差別是可疊層。角色帶 'imbue-poison' 標籤時，所有攻擊都會附加中毒。
import { EnemyStatus, defineMechanic, toSteps, type Enemy } from '../../core';

const DAMAGE_RATIO = 0.05;
const MAX_STACKS = 5;
const DURATION = toSteps(4);
const TICK = toSteps(0.5);
const SOURCE = 'mechanic:poison';
const TAGS: readonly string[] = ['toxic', 'dot'];

interface Poison {
  readonly enemy: Enemy;
  /** 每層傷害，取最強的一次命中。 */
  damage: number;
  stacks: number;
  left: number;
  /** 距離下次傷害的步數；疊層時不重設。 */
  tick: number;
}

export const poison = defineMechanic({
  id: 'poison',
  install(ctx) {
    const { game } = ctx;
    const imbued = game.character?.tags?.includes('imbue-poison') ?? false;
    const active = new Map<number, Poison>();
    ctx.exposeState(() => [...active].flatMap(([uid, p]) => [uid, p.damage, p.stacks, p.left, p.tick]));

    ctx.onDamage('post', (info) => {
      const { enemy } = info;
      if (enemy === null || !enemy.alive || enemy.hp <= 0 || info.dealt <= 0) return;
      if (!info.tags.includes('poison') && !(imbued && info.attack !== null)) return;
      const damage = info.amount * DAMAGE_RATIO;
      enemy.status |= EnemyStatus.Poisoned;
      const p = active.get(enemy.uid);
      if (p === undefined) active.set(enemy.uid, { enemy, damage, stacks: 1, left: DURATION, tick: TICK });
      else {
        p.damage = Math.max(p.damage, damage);
        p.stacks = Math.min(MAX_STACKS, p.stacks + 1);
        p.left = DURATION;
      }
    });
    ctx.onStep(() => {
      for (const p of active.values()) {
        p.left--;
        if (--p.tick <= 0) {
          p.tick = TICK;
          game.combat.damageEnemy(p.enemy, p.damage * p.stacks, SOURCE, TAGS);
        }
        if (p.left > 0) continue;
        p.enemy.status &= ~EnemyStatus.Poisoned;
        active.delete(p.enemy.uid);
      }
    });
    ctx.on('enemyRemoved', ({ enemy }) => void active.delete(enemy.uid));
    ctx.onDispose(() => {
      for (const p of active.values()) p.enemy.status &= ~EnemyStatus.Poisoned;
    });
  },
});
