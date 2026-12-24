// 異常偵測：NaN、無限值、實體數量失控。每步檢查，才能指出最早出錯的時間。
import { PLAYER_STATS, type Game, type PlayerStat } from '../core';

export interface EntityLimits {
  readonly enemies: number;
  readonly attacks: number;
  readonly pickups: number;
}

const STATS = Object.keys(PLAYER_STATS) as PlayerStat[];

/** 回傳第一個問題的說明；沒有問題為 null。 */
export function findAnomaly(game: Game, limits: EntityLimits): string | null {
  return checkCounts(game, limits) ?? checkPlayer(game) ?? checkEnemies(game) ?? checkAttacks(game) ?? checkPickups(game);
}

function checkCounts(game: Game, limits: EntityLimits): string | null {
  for (const kind of ['enemies', 'attacks', 'pickups'] as const) {
    const n = game[kind].activeCount;
    if (n > limits[kind]) return `實體數量失控：${kind} 有 ${n} 個，上限 ${limits[kind]}`;
  }
  return null;
}

function checkPlayer(game: Game): string | null {
  const p = game.player;
  // 相加後再判斷：任何一個是 NaN 或無限值，總和就不會是有限值
  if (!Number.isFinite(p.x + p.y + p.vx + p.vy + p.hp + p.maxHp + p.xp + p.gold + p.level)) {
    return describe('玩家', { x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp, xp: p.xp, gold: p.gold, level: p.level });
  }
  for (const stat of STATS) {
    const v = p.stats.get(stat);
    if (!Number.isFinite(v)) return describe('玩家數值', { [stat]: v });
  }
  for (const w of p.weapons) {
    const s = w.stats;
    // duration、pierce 允許 Infinity
    if (!Number.isFinite(s.damage + s.cooldown + s.amount + s.speed + s.radius + s.range + s.knockback + s.hitInterval) || Number.isNaN(s.duration + s.pierce)) {
      return describe(`武器 ${w.id}`, { ...s });
    }
  }
  return null;
}

function checkEnemies(game: Game): string | null {
  for (let i = 0; i < game.enemies.activeCount; i++) {
    const e = game.enemies.at(i);
    if (Number.isFinite(e.x + e.y + e.vx + e.vy + e.kvx + e.kvy + e.hp + e.maxHp + e.speed + e.damage)) continue;
    const { x, y, vx, vy, kvx, kvy, hp, maxHp, speed, damage } = e;
    return describe(`怪物 ${e.def.id}`, { x, y, vx, vy, kvx, kvy, hp, maxHp, speed, damage });
  }
  return null;
}

function checkAttacks(game: Game): string | null {
  for (let i = 0; i < game.attacks.activeCount; i++) {
    const a = game.attacks.at(i);
    const s = a.shape;
    const finite = Number.isFinite(a.x + a.y + a.vx + a.vy + a.angle + a.knockback + s.r + s.inner + s.hw + s.hh + s.dx + s.dy);
    // 傷害、壽命、穿透允許 Infinity（一擊必殺、永久、不限），但不可為 NaN
    if (finite && !Number.isNaN(a.damage) && !Number.isNaN(a.life) && !Number.isNaN(a.pierce)) continue;
    const { x, y, vx, vy, angle, knockback, damage, life, pierce } = a;
    return describe(`攻擊 ${a.sourceId}`, { x, y, vx, vy, angle, knockback, damage, life, pierce, r: s.r, inner: s.inner, hw: s.hw, hh: s.hh, dx: s.dx, dy: s.dy }, ['life', 'pierce', 'damage']);
  }
  return null;
}

function checkPickups(game: Game): string | null {
  for (let i = 0; i < game.pickups.activeCount; i++) {
    const p = game.pickups.at(i);
    if (!Number.isFinite(p.x + p.y + p.value + p.speed)) {
      return describe(`掉落物 ${p.def.id}`, { x: p.x, y: p.y, value: p.value, speed: p.speed });
    }
  }
  return null;
}

function describe(who: string, values: Readonly<Record<string, number>>, mayBeInfinite: readonly string[] = []): string {
  const bad = Object.entries(values).filter(([k, v]) => (mayBeInfinite.includes(k) ? Number.isNaN(v) : !Number.isFinite(v)));
  return `${who} 出現無效數值：${bad.map(([k, v]) => `${k}=${v}`).join('、') || '數值過大'}`;
}
