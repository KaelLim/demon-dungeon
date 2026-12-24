// 燃燒：帶 'fire' 標籤的傷害點燃怪物，每 0.5 秒造成該次傷害的 15%，持續 3 秒。
// 不疊加；再次點燃會重設時間，並保留較強的一次。角色帶 'imbue-fire' 標籤時，所有攻擊都會點燃。
import { EnemyStatus, defineMechanic, toSteps, type Enemy } from '../../core';

const DAMAGE_RATIO = 0.15;
const DURATION = toSteps(3);
const TICK = toSteps(0.5);
const SOURCE = 'mechanic:burn';
const TAGS: readonly string[] = ['burn', 'dot'];

interface Burn {
  readonly enemy: Enemy;
  damage: number;
  left: number;
  /** 距離下次傷害的步數；重新點燃時不重設，否則連續命中會讓傷害永遠輪不到。 */
  tick: number;
}

export const burn = defineMechanic({
  id: 'burn',
  install(ctx) {
    const { game } = ctx;
    const imbued = game.character?.tags?.includes('imbue-fire') ?? false;
    const active = new Map<number, Burn>();
    ctx.exposeState(() => [...active].flatMap(([uid, b]) => [uid, b.damage, b.left, b.tick]));

    ctx.onDamage('post', (info) => {
      const { enemy } = info;
      if (enemy === null || !enemy.alive || enemy.hp <= 0 || info.dealt <= 0) return;
      if (!info.tags.includes('fire') && !(imbued && info.attack !== null)) return;
      const damage = info.amount * DAMAGE_RATIO;
      enemy.status |= EnemyStatus.Burning;
      const b = active.get(enemy.uid);
      if (b === undefined) active.set(enemy.uid, { enemy, damage, left: DURATION, tick: TICK });
      else {
        b.damage = Math.max(b.damage, damage);
        b.left = DURATION;
      }
    });
    ctx.onStep(() => {
      for (const b of active.values()) {
        b.left--;
        if (--b.tick <= 0) {
          b.tick = TICK;
          game.combat.damageEnemy(b.enemy, b.damage, SOURCE, TAGS);
        }
        if (b.left > 0) continue;
        b.enemy.status &= ~EnemyStatus.Burning;
        active.delete(b.enemy.uid);
      }
    });
    ctx.on('enemyRemoved', ({ enemy }) => void active.delete(enemy.uid));
    ctx.onDispose(() => {
      for (const b of active.values()) b.enemy.status &= ~EnemyStatus.Burning;
    });
  },
});
