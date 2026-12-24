// 狀態雜湊：用來比對兩次模擬是否完全相同。會影響後續模擬的欄位都要納入。

import { PLAYER_STATS, type PlayerStat } from './config';
import type { Game } from './game';

/** 各系統以 snapshot() 提供的私有狀態。 */
export type StateValue = number | string;

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);

class Hasher {
  private h1 = 0x811c9dc5;
  private h2 = 0x1b873593;

  num(v: number): this {
    f64[0] = v;
    return this.word(u32[0]!).word(u32[1]!);
  }

  nums(...values: number[]): this {
    for (const v of values) this.num(v);
    return this;
  }

  text(s: string): this {
    this.word(s.length);
    for (let i = 0; i < s.length; i++) this.word(s.charCodeAt(i));
    return this;
  }

  values(list: readonly StateValue[]): this {
    this.num(list.length);
    for (const v of list) {
      if (typeof v === 'string') this.text(v);
      else this.num(v);
    }
    return this;
  }

  digest(): string {
    return hex(this.h1) + hex(this.h2);
  }

  private word(w: number): this {
    this.h1 = Math.imul(this.h1 ^ w, 0x01000193);
    this.h1 ^= this.h1 >>> 15;
    this.h2 = Math.imul(this.h2 ^ w, 0x85ebca6b);
    this.h2 ^= this.h2 >>> 13;
    return this;
  }
}

function hex(v: number): string {
  return (v >>> 0).toString(16).padStart(8, '0');
}

const STATS = Object.keys(PLAYER_STATS) as PlayerStat[];

/**
 * 模組定義與攻擊的回呼函式無法比對，不在雜湊內；機制的內部狀態由 ctx.exposeState 提供。
 */
export function hashState(game: Game): string {
  const h = new Hasher();
  const p = game.player;
  h.text(game.state).text(game.result ?? '').num(game.stepCount);
  h.nums(p.x, p.y, p.vx, p.vy, p.facing, p.facingX, p.hp, p.maxHp, p.invuln);
  h.nums(p.level, p.xp, p.gold, p.kills, p.revivalsUsed, game.lastUid);
  h.values(game.director.snapshot()).values(game.progression.snapshot()).values(game.mechanics.snapshot());
  for (const stat of STATS) h.num(p.stats.getBase(stat));
  for (const m of p.stats.modifiers) h.text(m.sourceId).text(m.stat).text(m.layer).nums(m.value, m.remaining);
  for (const w of p.weapons) {
    h.text(w.id).nums(w.level, w.timer, w.shotsLeft, w.shotCount, w.shotTimer, w.shotGap, ...w.data);
  }
  for (const i of p.passives) h.text(i.id).num(i.level);
  for (const o of game.progression.options) h.text(o.kind).text(o.id).nums(o.level, o.amount);
  h.num(game.enemies.activeCount);
  for (let i = 0; i < game.enemies.activeCount; i++) {
    const e = game.enemies.at(i);
    h.text(e.def.id).nums(
      e.uid, e.x, e.y, e.vx, e.vy, e.kvx, e.kvy, e.pushX, e.pushY,
      e.hp, e.maxHp, e.hpScale, e.radius, e.invMass, e.speed, e.damage, e.moveScale, e.held ? 1 : 0, e.status, e.contactTimer, e.age, e.state, e.timer, ...e.data,
    );
  }
  h.num(game.attacks.activeCount);
  for (let i = 0; i < game.attacks.activeCount; i++) {
    const a = game.attacks.at(i);
    h.text(a.sourceId).values(a.tags).nums(
      a.sweep ? 1 : 0, a.follow ? 1 : 0,
      a.uid, a.ownerUid, a.x, a.y, a.vx, a.vy, a.ax, a.ay, a.angle, a.spin, a.offsetX, a.offsetY, a.delay, a.life, a.age,
      a.damage, a.knockback, a.pierce, a.hitInterval, a.critChance, a.critMult, a.mask, a.pangle,
      a.shape.kind, a.shape.r, a.shape.inner, a.shape.hw, a.shape.hh, a.shape.dx, a.shape.dy, a.shape.halfAngle, ...a.data,
    );
    for (const [uid, next] of a.hits) h.nums(uid, next);
  }
  h.num(game.pickups.activeCount);
  for (let i = 0; i < game.pickups.activeCount; i++) {
    const k = game.pickups.at(i);
    h.text(k.def.id).nums(k.uid, k.x, k.y, k.value, k.speed, k.attracted ? 1 : 0, k.vacuumed ? 1 : 0);
  }
  for (const [label, rng] of game.rngStreams) h.text(label).nums(...rng.getState());
  return h.digest();
}
