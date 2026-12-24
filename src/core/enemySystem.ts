// 怪物：行為、移動、擊退、互推、空間索引、遠離處理。

import { DT, Layer } from './config';
import { resetEnemy, Enemy } from './entities';
import type { Game } from './game';
import { Pool } from './pool';
import { Separation } from './separation';
import type { Shape } from './shapes';
import { SpatialHash } from './spatialHash';

const CELL_SIZE = 24;
/** 擊退速度每步保留的比例；總位移約為初速的 0.11 倍。 */
const KNOCKBACK_KEEP = 0.85;
/** 每步修正多少比例的重疊，越小越柔軟；太大時擁擠處會抖動。 */
const PUSH_STRENGTH = 0.3;
/**
 * 被推開時，最多抵銷「推開位移 × 此倍數」的反向移動。
 * 沒有這項的話，外圈持續往內擠，壓力逐層累加，內圈會嚴重重疊。
 */
const BLOCK_RATIO = 4;
/** 每步互推位移上限。 */
const MAX_PUSH = 3;

export class EnemySystem {
  readonly pool = new Pool(() => new Enemy(), resetEnemy);
  private readonly game: Game;
  private readonly hash = new SpatialHash(CELL_SIZE);
  /** 建立索引當下的怪物；雜湊的 id 是此陣列的索引。 */
  private readonly indexed: Enemy[] = [];
  private readonly ids: number[] = [];
  private readonly separation = new Separation();
  private readonly solids: Enemy[] = [];

  constructor(game: Game) {
    this.game = game;
  }

  /** 索引在本步怪物移動後建立，之後才生成的怪物下一步才查得到。 */
  query(shape: Readonly<Shape>, out: Enemy[], layer: number = Layer.EnemyHurt): number {
    const n = this.hash.queryShape(shape, this.ids, layer);
    let count = 0;
    for (let i = 0; i < n; i++) {
      const e = this.indexed[this.ids[i]!]!;
      if (e.alive) out[count++] = e;
    }
    return count;
  }

  step(): void {
    const { game, pool } = this;
    const n = pool.activeCount;
    for (let i = 0; i < n; i++) {
      const e = pool.at(i);
      if (!e.alive) continue;
      e.px = e.x;
      e.py = e.y;
      e.age++;
      if (e.contactTimer > 0) e.contactTimer--;
      if (e.moveScale > 0) e.def.step(game, e);
      if (!e.alive) continue;
      const scale = e.moveScale;
      let mx = e.vx * scale * DT;
      let my = e.vy * scale * DT;
      const against = mx * e.pushX + my * e.pushY;
      if (against < 0) {
        const k = Math.min(-against / (e.pushX * e.pushX + e.pushY * e.pushY), BLOCK_RATIO);
        mx += e.pushX * k;
        my += e.pushY * k;
      }
      e.x += mx + e.kvx * DT;
      e.y += my + e.kvy * DT;
      e.pushX = e.pushY = 0;
      e.held = scale <= 0;
      e.moveScale = 1;
      e.kvx *= KNOCKBACK_KEEP;
      e.kvy *= KNOCKBACK_KEEP;
      if (e.kvx * e.kvx + e.kvy * e.kvy < 1) e.kvx = e.kvy = 0;
      this.handleFarAway(e);
    }
    this.separate();
    this.rebuildIndex();
  }

  /** 沿方向擊退，初速除以重量。不累加，只取較強的一次，避免多段攻擊把怪物推到畫面外。 */
  knockback(e: Enemy, dirX: number, dirY: number, speed: number): void {
    const v = speed * e.invMass;
    if (v * v <= e.kvx * e.kvx + e.kvy * e.kvy) return;
    e.kvx = dirX * v;
    e.kvy = dirY * v;
  }

  private handleFarAway(e: Enemy): void {
    const { player, config, director } = this.game;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    if (dx * dx + dy * dy <= config.relocateDistance * config.relocateDistance) return;
    const mode = e.def.farAway ?? 'relocate';
    if (mode === 'despawn') this.game.removeEnemy(e);
    else if (mode === 'relocate') director.relocate(e);
  }

  private rebuildIndex(): void {
    const { hash, pool, indexed } = this;
    hash.clear();
    let id = 0;
    for (let i = 0; i < pool.activeCount; i++) {
      const e = pool.at(i);
      if (!e.alive) continue;
      e.body.x = e.hurt.x = e.x;
      e.body.y = e.hurt.y = e.y;
      indexed[id] = e;
      if (e.def.hurtbox === undefined) {
        hash.insertShape(id, e.body, Layer.EnemyBody | Layer.EnemyHurt);
      } else {
        hash.insertShape(id, e.body, Layer.EnemyBody);
        hash.insertShape(id, e.hurt, Layer.EnemyHurt);
      }
      id++;
    }
    indexed.length = id;
  }

  private separate(): void {
    const { pool, solids } = this;
    let n = 0;
    for (let i = 0; i < pool.activeCount; i++) {
      const e = pool.at(i);
      if (e.alive && e.def.solid !== false) solids[n++] = e;
    }
    this.separation.run(solids, n, PUSH_STRENGTH, MAX_PUSH);
  }
}
