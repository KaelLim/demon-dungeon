// 實體。全部由物件池重複使用；reset 函式必須還原每一個欄位。
// 單位：位置為世界單位，速度為單位／秒，計時為步數。px、py 是前一步的位置，供渲染內插。

import { Layer, PLAYER_STATS, type PlayerStat } from './config';
import type { Poolable } from './pool';
import type { Rng } from './rng';
import { createShape, setAabb, setCircle, type Shape } from './shapes';
import { StatSheet } from './stats';
import type { Game } from './game';
import type { EnemyDef, PassiveDef, PickupDef, WeaponDef, WeaponStats } from './modules';

// ---- 玩家 ----

export interface WeaponInstance {
  readonly id: string;
  readonly def: WeaponDef;
  /** 1 起算。 */
  level: number;
  /** 只含等級、不含玩家數值。 */
  base: WeaponStats;
  /** 已套用玩家數值，武器模組讀這個。時間單位為秒。 */
  readonly stats: WeaponStats;
  /** 此武器專屬的亂數流。 */
  readonly rng: Rng;
  /** 距離下一輪攻擊的步數。 */
  timer: number;
  shotsLeft: number;
  shotCount: number;
  /** 距離下一發的步數。 */
  shotTimer: number;
  /** 本輪每發的間隔步數，可為小數。 */
  shotGap: number;
  /** 供模組自由使用的數值。 */
  readonly data: number[];
  /** stats 對應的數值表版本，-1 代表需要重算。 */
  statVersion: number;
}

export interface PassiveInstance {
  readonly id: string;
  readonly def: PassiveDef;
  level: number;
}

export class Player {
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  /** 最後一次移動的方向（弧度）。 */
  facing = 0;
  /** 最後一次左右移動的方向，-1 或 1。 */
  facingX = 1;
  readonly hurt: Shape = setCircle(createShape(), 0, 0, 9);
  /** 撿取接觸半徑。 */
  readonly radius = 12;
  hp = 0;
  /** 上次套用的最大生命，用來偵測變動。 */
  maxHp = 0;
  /** 剩餘無敵步數。 */
  invuln = 0;
  readonly stats = new StatSheet<PlayerStat>(PLAYER_STATS);
  readonly weapons: WeaponInstance[] = [];
  readonly passives: PassiveInstance[] = [];
  level = 1;
  xp = 0;
  gold = 0;
  kills = 0;
  revivalsUsed = 0;
}

// ---- 怪物 ----

/** 怪物身上的狀態（位元旗標）。由狀態類機制設定與清除，供渲染與其他模組讀取，核心本身不使用。 */
export const EnemyStatus = {
  Burning: 1 << 0,
  Poisoned: 1 << 1,
  Slowed: 1 << 2,
  Frozen: 1 << 3,
} as const;

export class Enemy implements Poolable {
  poolIndex = 0;
  /** 每次生成都不同；要跨步記住某隻怪物時，必須同時比對 uid。 */
  uid = 0;
  def!: EnemyDef;
  alive = false;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  /** 由行為函式設定的移動速度。 */
  vx = 0;
  vy = 0;
  /** 擊退速度，自動衰減。 */
  kvx = 0;
  kvy = 0;
  /** 上一步被其他怪物推開的位移；朝這個方向的反向移動會被抵銷。 */
  pushX = 0;
  pushY = 0;
  hp = 0;
  maxHp = 0;
  /** 生成時指定的額外血量倍率（不含時間成長與 curse）；分裂時可傳給下一代。 */
  hpScale = 1;
  speed = 0;
  damage = 0;
  radius = 0;
  /** 1 / 重量；0 代表無法被推動或擊退。 */
  invMass = 1;
  /**
   * 本步移動倍率，每步移動後還原為 1。緩速類機制需每步重設，因此停用後自然還原。
   * 為 0 時連行為函式也不執行（定身、冰凍）。
   */
  moveScale = 1;
  /** 本步是否被定住（moveScale 為 0），由核心每步更新。 */
  held = false;
  /** EnemyStatus 的組合。 */
  status = 0;
  /** 身體碰撞體：互推與接觸傷害。 */
  readonly body: Shape = createShape();
  /** 受擊框。 */
  readonly hurt: Shape = createShape();
  contactTimer = 0;
  age = 0;
  /** 以下供行為函式自由使用，生成時為 0。 */
  state = 0;
  timer = 0;
  readonly data: number[] = [0, 0, 0, 0];
}

export function resetEnemy(e: Enemy): void {
  e.alive = true;
  e.vx = e.vy = e.kvx = e.kvy = e.pushX = e.pushY = 0;
  e.moveScale = 1;
  e.held = false;
  e.status = 0;
  e.contactTimer = 0;
  e.age = 0;
  e.state = 0;
  e.timer = 0;
  e.data.fill(0);
}

export function initEnemy(e: Enemy, def: EnemyDef, uid: number, x: number, y: number): void {
  e.uid = uid;
  e.def = def;
  e.x = e.px = x;
  e.y = e.py = y;
  e.hp = e.maxHp = def.hp;
  e.speed = def.speed;
  e.damage = def.damage;
  e.radius = def.radius;
  e.invMass = 1 / (def.mass ?? 1);
  setCircle(e.body, x, y, def.radius);
  const h = def.hurtbox;
  if (h === undefined) setCircle(e.hurt, x, y, def.radius);
  else if ('radius' in h) setCircle(e.hurt, x, y, h.radius);
  else setAabb(e.hurt, x, y, h.halfWidth, h.halfHeight);
}

// ---- 攻擊（投射物與攻擊區域共用） ----

const NO_TAGS: readonly string[] = [];

export type AttackCallback = (game: Game, attack: Attack) => void;
/** enemy 為 null 代表命中玩家。 */
export type AttackHitCallback = (game: Game, attack: Attack, enemy: Enemy | null) => void;

export class Attack implements Poolable {
  poolIndex = 0;
  uid = 0;
  alive = false;
  /** 'weapon:<id>' 或 'enemy:<id>'。 */
  sourceId = '';
  weapon: WeaponInstance | null = null;
  /** 施放的怪物；物件會重複使用，需連同 ownerUid 比對。 */
  owner: Enemy | null = null;
  ownerUid = 0;
  tags: readonly string[] = NO_TAGS;
  color = 0xffffff;
  /** 可命中的圖層：Layer.EnemyHurt、Layer.PlayerHurt，可同時設定。 */
  mask = 0;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  ax = 0;
  ay = 0;
  angle = 0;
  pangle = 0;
  /** 弧度／秒。 */
  spin = 0;
  /** 命中形狀。錨點與角度每步由 x、y、angle 覆寫，其餘用 setCircle、setSector 等設定。 */
  readonly shape: Shape = createShape();
  /** 掃過前後兩步之間的路徑，避免高速穿透。圓形為精確判定，其他形狀沿路徑分段判定。 */
  sweep = false;
  /** 跟隨玩家，位置為玩家座標加上 offset。 */
  follow = false;
  offsetX = 0;
  offsetY = 0;
  /** 生效前的預警步數，期間不命中、不移動、不消耗壽命。owner 被定住時暫停倒數。 */
  delay = 0;
  /** 剩餘步數，可為 Infinity。 */
  life = 1;
  age = 0;
  damage = 0;
  knockback = 0;
  critChance = 0;
  critMult = 0;
  /** 還能額外穿透幾個目標；0 為命中一次就消失。 */
  pierce = 0;
  /** 對同一目標再次命中的間隔步數；0 為每個目標只命中一次。 */
  hitInterval = 0;
  /** 目標 uid → 可再次命中的步數。 */
  readonly hits = new Map<number, number>();
  /** 每步移動前呼叫。 */
  onStep: AttackCallback | null = null;
  onHit: AttackHitCallback | null = null;
  /** 壽命到期或穿透耗盡時呼叫。 */
  onExpire: AttackCallback | null = null;
  /** 供模組自由使用，生成時為 0。 */
  readonly data: number[] = [0, 0, 0, 0];
}

export function resetAttack(a: Attack): void {
  a.alive = true;
  a.sourceId = '';
  a.weapon = null;
  a.owner = null;
  a.ownerUid = 0;
  a.tags = NO_TAGS;
  a.color = 0xffffff;
  a.mask = Layer.EnemyHurt;
  a.vx = a.vy = a.ax = a.ay = 0;
  a.angle = a.pangle = a.spin = 0;
  a.sweep = a.follow = false;
  a.offsetX = a.offsetY = 0;
  a.delay = 0;
  a.life = 1;
  a.age = 0;
  a.damage = a.knockback = a.critChance = a.critMult = 0;
  a.pierce = 0;
  a.hitInterval = 0;
  if (a.hits.size > 0) a.hits.clear(); // 空的 Map 呼叫 clear 仍會配置新表
  setCircle(a.shape, 0, 0, 0);
  a.onStep = a.onHit = a.onExpire = null;
  a.data.fill(0);
}

// ---- 掉落物 ----

export class Pickup implements Poolable {
  poolIndex = 0;
  uid = 0;
  def!: PickupDef;
  alive = false;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  value = 0;
  /** 分級，由 def.tier(value) 決定，供渲染選色。 */
  tier = 0;
  /** 正在飛向玩家。 */
  attracted = false;
  /** 已被 attractAll（磁鐵道具）吸引；之後停用磁吸機制也不會放開。 */
  vacuumed = false;
  /** 飛行速度，自動加速。 */
  speed = 0;
}

export function resetPickup(p: Pickup): void {
  p.alive = true;
  p.attracted = p.vacuumed = false;
  p.speed = 0;
  p.tier = 0;
}
