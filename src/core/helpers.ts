// 給內容模組用的輔助函式。
// 建立攻擊的函式回傳已填好數值的 Attack，呼叫端可在同一步內繼續修改任何欄位。
// 尋找目標是走訪全部怪物，適合每次發射時呼叫；不要讓大量投射物每步都呼叫。

import { Layer, toSteps } from './config';
import type { Attack, Enemy, WeaponInstance } from './entities';
import type { Game } from './game';
import type { Rng } from './rng';
import { setCircle } from './shapes';

interface Point {
  readonly x: number;
  readonly y: number;
}

const ENEMY_ATTACK_COLOR = 0xff5555;

export function angleTo(from: Point, to: Point): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 是否在畫面範圍內。 */
export function isOnScreen(game: Game, p: Point): boolean {
  const { player, config } = game;
  return Math.abs(p.x - player.x) <= config.viewHalfWidth && Math.abs(p.y - player.y) <= config.viewHalfHeight;
}

/** 畫面內離 from 最近的怪物。 */
export function nearestEnemy(game: Game, from: Point): Enemy | null {
  const { enemies } = game;
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (let i = 0; i < enemies.activeCount; i++) {
    const e = enemies.at(i);
    if (!e.alive) continue;
    const d = (e.x - from.x) ** 2 + (e.y - from.y) ** 2;
    if (d >= bestD || !isOnScreen(game, e)) continue;
    best = e;
    bestD = d;
  }
  return best;
}

/** 畫面內均勻隨機的一隻怪物。 */
export function randomEnemy(game: Game, rng: Rng): Enemy | null {
  const { enemies } = game;
  let count = 0;
  for (let i = 0; i < enemies.activeCount; i++) {
    const e = enemies.at(i);
    if (e.alive && isOnScreen(game, e)) count++;
  }
  if (count === 0) return null;
  let skip = rng.int(0, count - 1);
  for (let i = 0; i < enemies.activeCount; i++) {
    const e = enemies.at(i);
    if (e.alive && isOnScreen(game, e) && skip-- === 0) return e;
  }
  return null;
}

/** 由武器建立圓形攻擊，數值取自 weapon.stats，位置預設為玩家。 */
function weaponAttack(game: Game, w: WeaponInstance, x: number, y: number): Attack {
  const { stats } = w;
  const a = game.spawnAttack(x, y);
  a.sourceId = `weapon:${w.id}`;
  a.weapon = w;
  a.tags = w.def.tags ?? a.tags;
  a.color = w.def.color;
  a.damage = stats.damage;
  a.knockback = stats.knockback;
  a.critChance = stats.critChance;
  a.critMult = stats.critMult;
  a.hitInterval = stats.hitInterval > 0 ? toSteps(stats.hitInterval) : 0;
  a.life = toSteps(stats.duration);
  setCircle(a.shape, x, y, stats.radius);
  return a;
}

/** 朝 angle 直線飛行的圓形投射物，以掃掠判定，命中 stats.pierce + 1 個目標後消失。 */
export function fireProjectile(
  game: Game, w: WeaponInstance, angle: number, x = game.player.x, y = game.player.y,
): Attack {
  const a = weaponAttack(game, w, x, y);
  a.angle = a.pangle = angle;
  a.vx = Math.cos(angle) * w.stats.speed;
  a.vy = Math.sin(angle) * w.stats.speed;
  a.pierce = w.stats.pierce;
  a.sweep = true;
  return a;
}

/** 停在原地的圓形區域，存在 stats.duration 秒，命中數不限。要改形狀就對 attack.shape 呼叫 setSector 等。 */
export function spawnArea(game: Game, w: WeaponInstance, x = game.player.x, y = game.player.y): Attack {
  const a = weaponAttack(game, w, x, y);
  a.pierce = Infinity;
  return a;
}

/** 怪物朝 angle 發射投射物，傷害預設等同接觸傷害。 */
export function enemyShoot(game: Game, enemy: Enemy, angle: number, speed: number, radius = 6, seconds = 5): Attack {
  const a = enemyAttack(game, enemy, enemy.x, enemy.y, radius);
  a.angle = a.pangle = angle;
  a.vx = Math.cos(angle) * speed;
  a.vy = Math.sin(angle) * speed;
  a.life = toSteps(seconds);
  a.sweep = true;
  return a;
}

/** 怪物造成的瞬間範圍攻擊，delaySeconds 為預警時間。 */
export function enemyBlast(
  game: Game, enemy: Enemy, x: number, y: number, radius: number, delaySeconds = 0,
): Attack {
  const a = enemyAttack(game, enemy, x, y, radius);
  a.delay = delaySeconds > 0 ? toSteps(delaySeconds) : 0;
  a.pierce = Infinity;
  return a;
}

function enemyAttack(game: Game, enemy: Enemy, x: number, y: number, radius: number): Attack {
  const a = game.spawnAttack(x, y);
  a.sourceId = `enemy:${enemy.def.id}`;
  a.owner = enemy;
  a.ownerUid = enemy.uid;
  a.color = ENEMY_ATTACK_COLOR;
  a.mask = Layer.PlayerHurt;
  a.damage = enemy.damage;
  setCircle(a.shape, x, y, radius);
  return a;
}

/** 設定怪物朝目標點移動；已在目標上則停下，避免來回抖動。 */
export function moveToward(enemy: Enemy, target: Point, speed = enemy.speed): void {
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const v = d > 1 ? speed / d : 0;
  enemy.vx = dx * v;
  enemy.vy = dy * v;
}
