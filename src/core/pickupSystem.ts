// 掉落物：生成、合併、飛向玩家、撿取。

import { DT } from './config';
import { Pickup, resetPickup, type Enemy } from './entities';
import type { Game } from './game';
import type { PickupDef } from './modules';
import { Pool } from './pool';

const ATTRACT_START_SPEED = 150;
const ATTRACT_ACCELERATION = 1200;

export class PickupSystem {
  readonly pool = new Pool(() => new Pickup(), resetPickup);
  private readonly game: Game;

  constructor(game: Game) {
    this.game = game;
  }

  step(): void {
    const { pool, game } = this;
    const { player } = game;
    const n = pool.activeCount;
    for (let i = 0; i < n; i++) {
      const p = pool.at(i);
      if (!p.alive) continue;
      p.px = p.x;
      p.py = p.y;
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      let d = Math.sqrt(dx * dx + dy * dy);
      if (p.attracted) {
        p.speed = Math.max(ATTRACT_START_SPEED, p.speed + ATTRACT_ACCELERATION * DT);
        const move = Math.min(d, p.speed * DT);
        if (d > 0) {
          p.x += (dx / d) * move;
          p.y += (dy / d) * move;
        }
        d -= move;
      }
      if (d > player.radius + p.def.radius) continue;
      p.alive = false;
      p.def.collect(game, p);
      game.events.emit('pickupCollected', { pickup: p });
    }
  }

  /** 讓場上所有（或帶有指定標籤的）掉落物飛向玩家。 */
  attractAll(tag?: string): void {
    for (let i = 0; i < this.pool.activeCount; i++) {
      const p = this.pool.at(i);
      if (tag === undefined || p.def.tags?.includes(tag)) p.attracted = p.vacuumed = true;
    }
  }

  spawn(def: PickupDef, x: number, y: number, value: number): Pickup {
    const p = this.mergeTarget(def, x, y);
    if (p !== null) {
      const { viewHalfWidth } = this.game.config;
      // 只剩被拋在遠方的可以合併時，把它搬過來，否則經驗會累積在玩家回不去的地方
      if ((p.x - x) ** 2 + (p.y - y) ** 2 > viewHalfWidth * viewHalfWidth) {
        p.x = p.px = x;
        p.y = p.py = y;
      }
      p.value += value;
      p.tier = def.tier?.(p.value) ?? 0;
      return p;
    }
    const created = this.pool.acquire();
    created.uid = this.game.nextUid();
    created.def = def;
    created.x = created.px = x;
    created.y = created.py = y;
    created.value = value;
    created.tier = def.tier?.(value) ?? 0;
    return created;
  }

  dropLoot(enemy: Enemy): void {
    const { game } = this;
    const { def } = enemy;
    if (def.xp > 0) this.dropXp(enemy.x, enemy.y, def.xp * game.director.xpScale);
    if (def.drops === undefined) return;
    const rng = game.rng('drops');
    const luck = game.player.stats.get('luck');
    for (const drop of def.drops) {
      if (drop.chance !== 'always' && !rng.chance(drop.chance * luck)) continue;
      // 稍微散開，避免與經驗寶石重疊
      const x = enemy.x + rng.range(-12, 12);
      const y = enemy.y + rng.range(-12, 12);
      game.spawnPickup(drop.pickup, x, y, drop.value);
    }
  }

  /** 使用第一個帶 'xp' 標籤的掉落物；沒有安裝時直接給經驗。 */
  private dropXp(x: number, y: number, amount: number): void {
    const def = this.game.registry.list('pickup').find((p) => p.tags?.includes('xp'));
    if (def !== undefined) this.spawn(def, x, y, amount);
    else {
      this.game.registry.warn("沒有任何帶 'xp' 標籤的掉落物，改為直接獲得經驗");
      this.game.progression.gainXp(amount);
    }
  }

  private mergeTarget(def: PickupDef, x: number, y: number): Pickup | null {
    if (def.mergeAt === undefined || this.pool.activeCount < def.mergeAt) return null;
    let count = 0;
    let best: Pickup | null = null;
    let bestD = Infinity;
    let far: Pickup | null = null;
    let farD = -1;
    const { viewHalfWidth } = this.game.config;
    for (let i = 0; i < this.pool.activeCount; i++) {
      const p = this.pool.at(i);
      if (!p.alive || p.def !== def) continue;
      count++;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) {
        best = p;
        bestD = d;
      }
      if (d > farD) {
        far = p;
        farD = d;
      }
    }
    if (count < def.mergeAt) return null;
    return bestD > viewHalfWidth * viewHalfWidth ? far : best;
  }
}
