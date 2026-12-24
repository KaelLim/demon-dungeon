// 武器實例：數值計算、冷卻、一輪多發。

import { STEPS_PER_SECOND, toSteps, type PlayerStat } from './config';
import type { WeaponInstance } from './entities';
import type { Game } from './game';
import { DEFAULT_WEAPON_STATS, type WeaponDef, type WeaponStats } from './modules';

export class WeaponSystem {
  private readonly game: Game;

  constructor(game: Game) {
    this.game = game;
  }

  create(def: WeaponDef): WeaponInstance {
    const base = statsAtLevel(def, 1);
    return {
      id: def.id,
      def,
      level: 1,
      base,
      stats: { ...base },
      rng: this.game.rng(`weapon:${def.id}`),
      timer: 0,
      shotsLeft: 0,
      shotCount: 0,
      shotTimer: 0,
      shotGap: 0,
      data: [0, 0, 0, 0],
      statVersion: -1,
    };
  }

  setLevel(w: WeaponInstance, level: number): void {
    w.level = level;
    w.base = statsAtLevel(w.def, level);
    w.statVersion = -1;
    this.refresh(w);
  }

  step(): void {
    const { weapons } = this.game.player;
    for (let i = 0; i < weapons.length; i++) {
      const w = weapons[i]!;
      this.refresh(w);
      w.def.step?.(this.game, w);
      if (w.timer > 0) w.timer--;
      if (w.shotsLeft > 0) {
        if (--w.shotTimer <= 0) this.shoot(w);
      }
      if (w.shotsLeft === 0 && w.timer <= 0) this.startVolley(w);
    }
  }

  /** 玩家數值或等級改變時重新計算。 */
  refresh(w: WeaponInstance): void {
    const sheet = this.game.player.stats;
    if (w.statVersion === sheet.version) return;
    w.statVersion = sheet.version;
    const { base, stats, def } = w;
    const get = (stat: PlayerStat, neutral: number): number =>
      def.ignores?.includes(stat) ? neutral : sheet.get(stat);
    const area = get('area', 1);
    stats.damage = base.damage * get('might', 1);
    stats.cooldown = base.cooldown * get('cooldown', 1);
    stats.amount = Math.max(1, Math.floor(base.amount + get('amount', 0)));
    stats.interval = base.interval;
    stats.speed = base.speed * get('projectileSpeed', 1);
    stats.duration = base.duration * get('duration', 1);
    stats.radius = base.radius * area;
    stats.range = base.range * area;
    stats.pierce = base.pierce;
    stats.knockback = base.knockback;
    stats.hitInterval = base.hitInterval;
    stats.critChance = base.critChance;
    stats.critMult = base.critMult;
  }

  private startVolley(w: WeaponInstance): void {
    const count = w.stats.amount;
    if (w.def.fire(this.game, w, 0, count) === false) return;
    // 保留小數，長期平均的攻速才準確
    const wait = w.stats.cooldown + (w.def.cooldownAfterDuration ? w.stats.duration : 0);
    w.timer = Math.max(w.timer + wait * STEPS_PER_SECOND, 1);
    w.shotCount = count;
    w.shotsLeft = count - 1;
    if (w.stats.interval > 0) {
      // 一輪放不進冷卻時間就壓縮間隔，否則縮短冷卻會沒有效果。最快每步一發，極端數值下才不會塞滿畫面
      w.shotGap = Math.max(1, Math.min(toSteps(w.stats.interval), w.timer / count));
      w.shotTimer = w.shotGap;
    } else while (w.shotsLeft > 0) this.shoot(w);
    this.game.events.emit('weaponFired', { weapon: w });
  }

  private shoot(w: WeaponInstance): void {
    const index = w.shotCount - w.shotsLeft;
    w.shotsLeft--;
    w.shotTimer += w.shotGap;
    w.def.fire(this.game, w, index, w.shotCount);
  }
}

/** 由第 1 級起逐級覆寫到指定等級。 */
export function statsAtLevel(def: WeaponDef, level: number): WeaponStats {
  return Object.assign({ ...DEFAULT_WEAPON_STATS }, ...def.levels.slice(0, level)) as WeaponStats;
}
