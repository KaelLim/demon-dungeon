// 機器人：每步依遊戲狀態設定 game.input。只讀狀態，不使用 game.rng，才不會改變遊戲本身的抽數。
import { Layer, ShapeKind, TAU, type Attack, type Enemy, type Game, type Pickup } from '../core';

export interface Bot {
  /** 在 game.step() 之前呼叫。 */
  steer(game: Game): void;
}

const factories: Readonly<Record<string, () => Bot>> = {
  idle: () => ({ steer: stop }),
  kite: () => new KiteBot(),
};

export const BOT_IDS: readonly string[] = Object.keys(factories);

export function createBot(id: string): Bot {
  const create = Object.hasOwn(factories, id) ? factories[id] : undefined;
  if (create === undefined) throw new RangeError(`沒有這種機器人：${id}（可用：${BOT_IDS.join('、')}）`);
  return create();
}

function stop(game: Game): void {
  game.input.moveX = game.input.moveY = 0;
}

/** 每幾步重新決定一次方向，約等於真人的反應速度。 */
const DECIDE_EVERY = 6;
const DIRECTIONS = 16;
/** 預測未來幾秒的位置，以及各時間點的權重。 */
const LOOKAHEAD = [0.15, 0.4, 0.8] as const;
const LOOKAHEAD_WEIGHT = [1.5, 1, 0.6] as const;
const THREAT_RANGE = 300;
/** 與威脅表面的距離超過此值就不在意。 */
const COMFORT = 50;
const PICKUP_RANGE = 600;
/** 經驗以外的掉落物較稀有，繞路去撿的意願較高。 */
const RARE_PICKUP_WEIGHT = 3;
const PICKUP_PULL = 0.6;
/** 偏好維持原方向，避免來回抖動。 */
const HEADING_BONUS = 0.1;

/** 風箏走位：評估 16 個方向與原地不動，避開怪物與敵方攻擊，安全時去撿掉落物。 */
class KiteBot implements Bot {
  private countdown = 0;
  private heading = -1;
  private readonly enemies: Enemy[] = [];
  private readonly shots: Attack[] = [];

  steer(game: Game): void {
    if (this.countdown-- > 0) return;
    this.countdown = DECIDE_EVERY - 1;
    this.collectThreats(game);
    const target = this.findPickup(game);
    const { player } = game;
    const speed = player.stats.get('moveSpeed');
    let tx = 0;
    let ty = 0;
    if (target !== null) {
      const d = Math.hypot(target.x - player.x, target.y - player.y) || 1;
      tx = (target.x - player.x) / d;
      ty = (target.y - player.y) / d;
    }
    let best = -1;
    let bestScore = -this.danger(game, 0, 0);
    for (let i = 0; i < DIRECTIONS; i++) {
      const dx = Math.cos((i / DIRECTIONS) * TAU);
      const dy = Math.sin((i / DIRECTIONS) * TAU);
      let score = -this.danger(game, dx * speed, dy * speed) + (dx * tx + dy * ty) * PICKUP_PULL;
      if (i === this.heading) score += HEADING_BONUS;
      if (score <= bestScore) continue;
      best = i;
      bestScore = score;
    }
    this.heading = best;
    if (best < 0) return stop(game);
    game.input.moveX = Math.cos((best / DIRECTIONS) * TAU);
    game.input.moveY = Math.sin((best / DIRECTIONS) * TAU);
  }

  private collectThreats(game: Game): void {
    const { player, enemies, attacks } = game;
    this.enemies.length = this.shots.length = 0;
    for (let i = 0; i < enemies.activeCount; i++) {
      const e = enemies.at(i);
      const reach = THREAT_RANGE + e.radius;
      if (e.alive && (e.x - player.x) ** 2 + (e.y - player.y) ** 2 < reach * reach) this.enemies.push(e);
    }
    for (let i = 0; i < attacks.activeCount; i++) {
      const a = attacks.at(i);
      if (!a.alive || (a.mask & Layer.PlayerHurt) === 0) continue;
      const reach = THREAT_RANGE + attackRadius(a);
      if ((a.x - player.x) ** 2 + (a.y - player.y) ** 2 < reach * reach) this.shots.push(a);
    }
  }

  private findPickup(game: Game): Pickup | null {
    const { player, pickups } = game;
    let best: Pickup | null = null;
    let bestScore = 0;
    for (let i = 0; i < pickups.activeCount; i++) {
      const p = pickups.at(i);
      if (!p.alive || p.attracted) continue;
      const d = Math.sqrt((p.x - player.x) ** 2 + (p.y - player.y) ** 2);
      if (d > PICKUP_RANGE) continue;
      const score = (p.def.tags?.includes('xp') ? 1 : RARE_PICKUP_WEIGHT) / (d + 30);
      if (score <= bestScore) continue;
      best = p;
      bestScore = score;
    }
    return best;
  }

  /** 以 (vx, vy) 移動時，未來數個時間點與所有威脅的接近程度總和。 */
  private danger(game: Game, vx: number, vy: number): number {
    const { player } = game;
    let sum = 0;
    for (let k = 0; k < LOOKAHEAD.length; k++) {
      const t = LOOKAHEAD[k]!;
      const x = player.x + vx * t;
      const y = player.y + vy * t;
      let near = 0;
      for (const e of this.enemies) {
        near += closeness(e.x + e.vx * t - x, e.y + e.vy * t - y, e.radius + player.hurt.r);
      }
      for (const a of this.shots) {
        const fly = Math.max(0, t - a.delay / 60);
        near += closeness(a.x + a.vx * fly - x, a.y + a.vy * fly - y, attackRadius(a) + player.hurt.r);
      }
      sum += near * LOOKAHEAD_WEIGHT[k]!;
    }
    return sum;
  }
}

/** 重疊時很大，離開表面後遞減，到 COMFORT 為 0；遠處的怪群不該讓機器人放棄撿經驗。 */
function closeness(dx: number, dy: number, reach: number): number {
  const gap = Math.sqrt(dx * dx + dy * dy) - reach;
  if (gap <= 0) return 4 - gap / reach;
  if (gap >= COMFORT) return 0;
  const k = 1 - gap / COMFORT;
  return k * k;
}

/** 概略的外接半徑，寧可高估。形狀物件會重複使用，只能讀該種類用到的欄位。 */
function attackRadius(a: Attack): number {
  const s = a.shape;
  if (s.kind === ShapeKind.Aabb || s.kind === ShapeKind.Obb) return Math.hypot(s.hw, s.hh);
  return s.kind === ShapeKind.Capsule ? s.r + Math.hypot(s.dx, s.dy) : s.r;
}
