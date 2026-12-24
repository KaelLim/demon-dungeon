// 模組定義的型別。內容作者以 defineXxx 建立定義並由 src/content/index.ts 匯出。
// 定義內不放文字；顯示名稱以 textKey 查字串表。

import type { DamageHook, DamageInfo, DamageStage } from './damage';
import type { Enemy, Pickup, WeaponInstance } from './entities';
import type { EventHandler } from './events';
import type { PlayerStat } from './config';
import type { Game } from './game';
import type { GameEvents } from './gameEvents';
import type { Rng } from './rng';
import type { StateValue } from './stateHash';
import type { Modifier, ModifierHandle } from './stats';

interface ModuleBase {
  /** 同一種類內唯一，使用 kebab-case。 */
  readonly id: string;
  readonly tags?: readonly string[];
}

/** 對玩家數值的一筆加成；sourceId 由核心填入。 */
export type PlayerModifier = Omit<Modifier<PlayerStat>, 'sourceId'>;

// ---- 武器 ----

/** 武器數值。時間以秒計，距離為世界單位。 */
export interface WeaponStats {
  damage: number;
  /** 兩輪攻擊的間隔。 */
  cooldown: number;
  /** 每輪發射數。 */
  amount: number;
  /** 同一輪內每發的間隔；0 為同時。一輪超過冷卻時間時自動縮短，最快每步一發。 */
  interval: number;
  speed: number;
  duration: number;
  /** 命中半徑，受 area 影響。 */
  radius: number;
  /** 其他距離（鞭長、環繞半徑等），受 area 影響。 */
  range: number;
  /** 額外穿透數；0 為命中一次就消失。 */
  pierce: number;
  /** 擊退初速，單位／秒。 */
  knockback: number;
  /** 對同一目標再次命中的間隔；0 為每個目標只命中一次。 */
  hitInterval: number;
  /** 加到玩家 critChance、critMult 上。 */
  critChance: number;
  critMult: number;
}

export const DEFAULT_WEAPON_STATS: Readonly<WeaponStats> = {
  damage: 10,
  cooldown: 1,
  amount: 1,
  interval: 0,
  speed: 300,
  duration: 1,
  radius: 8,
  range: 0,
  pierce: 0,
  knockback: 0,
  hitInterval: 0,
  critChance: 0,
  critMult: 0,
};

export interface WeaponDef extends ModuleBase {
  readonly kind: 'weapon';
  readonly color: number;
  /** 抽選權重，預設 100。 */
  readonly weight?: number;
  /** 進化後的武器，不會出現在升級選項。 */
  readonly evolved?: boolean;
  /** 計算 weapon.stats 時忽略的玩家數值，例如光環類忽略 'amount'。暴擊率與暴擊倍率不經過這裡，忽略無效。 */
  readonly ignores?: readonly PlayerStat[];
  /** 冷卻從攻擊持續時間（duration）結束後才起算，用於環繞類武器。 */
  readonly cooldownAfterDuration?: boolean;
  /** 每級一筆，只寫與前一級不同的欄位（填新值，不是增量）。長度即最高等級。 */
  readonly levels: readonly Partial<WeaponStats>[];
  /**
   * 發射一發。每輪呼叫 count 次，index 由 0 起算。
   * 第 0 發回傳 false 代表沒有目標：取消這一輪、不進入冷卻，下一步再試。
   */
  fire(game: Game, weapon: WeaponInstance, index: number, count: number): boolean | void;
  /** 每步呼叫，用於持續型武器。 */
  step?(game: Game, weapon: WeaponInstance): void;
  onEquip?(game: Game, weapon: WeaponInstance): void;
  onRemove?(game: Game, weapon: WeaponInstance): void;
}

// ---- 被動 ----

export interface PassiveDef extends ModuleBase {
  readonly kind: 'passive';
  readonly color: number;
  readonly weight?: number;
  readonly maxLevel: number;
  /** 指定等級的全部加成（總量，不是增量）。 */
  modifiers(level: number): readonly PlayerModifier[];
}

// ---- 怪物 ----

export interface DropDef {
  readonly pickup: string;
  /** 掉落機率，會乘上 luck；'always' 為必掉，不受 luck 影響。 */
  readonly chance: number | 'always';
  readonly value?: number;
}

export interface EnemyDef extends ModuleBase {
  readonly kind: 'enemy';
  readonly color: number;
  readonly hp: number;
  readonly speed: number;
  /** 接觸傷害；0 為無接觸傷害。 */
  readonly damage: number;
  /** 身體半徑。 */
  readonly radius: number;
  /** 受擊框，省略則與身體相同。 */
  readonly hurtbox?: { readonly radius: number } | { readonly halfWidth: number; readonly halfHeight: number };
  /** 重量，預設 1。越重越不易被擊退與推開；Infinity 為完全不動。 */
  readonly mass?: number;
  readonly armor?: number;
  /** 死亡時掉落的經驗值。 */
  readonly xp: number;
  readonly drops?: readonly DropDef[];
  /** 預設 true；false 時可與其他怪物重疊。 */
  readonly solid?: boolean;
  /** 離玩家太遠時的處理，預設 'relocate'。 */
  readonly farAway?: 'relocate' | 'despawn' | 'keep';
  /** 不受場上數量上限限制（菁英、Boss）。 */
  readonly ignoreCap?: boolean;
  /** 每步決定移動與攻擊：設定 enemy.vx、enemy.vy。 */
  step(game: Game, enemy: Enemy): void;
  onSpawn?(game: Game, enemy: Enemy): void;
  onDeath?(game: Game, enemy: Enemy, info: DamageInfo): void;
}

// ---- 掉落物 ----

export interface PickupDef extends ModuleBase {
  readonly kind: 'pickup';
  readonly color: number;
  readonly radius: number;
  /** 生成時未指定數量的預設值。 */
  readonly value?: number;
  /** 同種數量達到此值後不再增加：併入畫面範圍內最近的一個；附近沒有時，把最遠的一個連同數量移過來。 */
  readonly mergeAt?: number;
  /** 依數量決定分級。 */
  tier?(value: number): number;
  collect(game: Game, pickup: Pickup): void;
}

// ---- 角色 ----

export interface CharacterDef extends ModuleBase {
  readonly kind: 'character';
  readonly color: number;
  /** 武器 id。 */
  readonly startingWeapon: string;
  /** 指定玩家等級的全部加成；升級時會重新套用。 */
  modifiers?(level: number): readonly PlayerModifier[];
}

// ---- 波次 ----

/** 'scatter' 各自隨機、'cluster' 集中一處、'ring' 平均包圍。 */
export type Formation = 'scatter' | 'cluster' | 'ring';

/** 一段時間內的常態生成。時間為時間軸上的秒數。 */
export interface WaveSegment {
  readonly from: number;
  readonly to: number;
  readonly enemies: readonly { readonly id: string; readonly weight?: number }[];
  /** 每次生成的間隔秒數，除以 curse。 */
  readonly interval: number;
  /** 每次生成數量，預設 1。 */
  readonly batch?: number;
  /** 場上少於此數時立即補足，乘以 curse。 */
  readonly min?: number;
  /** 場上達到此數時暫停，乘以 curse。 */
  readonly max?: number;
  /** 額外血量倍率。 */
  readonly hpScale?: number;
}

/** 定時事件：菁英、Boss、包圍陣。 */
export interface WaveEvent {
  readonly at: number;
  /** 重複間隔秒數；省略則只發生一次。 */
  readonly every?: number;
  /** 重複到何時為止，預設到時間軸結束。 */
  readonly until?: number;
  readonly enemy: string;
  readonly count?: number;
  /** 預設 'scatter'。 */
  readonly formation?: Formation;
  /** 'ring' 的半徑；省略則在畫面外圍一圈。 */
  readonly radius?: number;
  readonly hpScale?: number;
}

export interface WaveDef extends ModuleBase {
  readonly kind: 'wave';
  /** 時間軸長度（秒）。遊戲設定了不同長度時，整張表等比例縮放，方式見 rescale。 */
  readonly duration: number;
  /**
   * 本局長度與表定不同時，如何避免難度跟著長度改變。
   * 省略：整局的生成總數不變，因此越短的局怪物越密集，玩家等級也越跟不上。
   * 填入：時段的湧入與重複事件的間隔維持實際秒數，擊殺經驗乘以「(表定長度 ÷ 本局長度) 的 xpExponent 次方」。
   * 指數 1 為等比例；撿取與首領重疊都不利於短局，因此通常要略大於 1。長度等於表定時沒有任何影響。
   */
  readonly rescale?: { readonly xpExponent: number };
  readonly segments: readonly WaveSegment[];
  readonly events?: readonly WaveEvent[];
  /** 每分鐘的線性成長率，0.2 為每分鐘 +20%。 */
  readonly growth?: { readonly hp?: number; readonly damage?: number; readonly speed?: number };
  /** 時間到時出現的怪物；省略則時間到直接獲勝。 */
  readonly final?: { readonly enemy: string; readonly count?: number };
}

// ---- 機制 ----

/** 機制安裝時取得的介面。經由它做的所有事，停用時都會自動撤銷。 */
export interface MechanicContext {
  readonly game: Game;
  /** 此機制專屬的亂數流。 */
  readonly rng: Rng;
  on<K extends keyof GameEvents>(event: K, fn: EventHandler<GameEvents[K]>): void;
  /** 掛上傷害管線。同一階段內 order 小的先執行，核心的處理為 0。 */
  onDamage(stage: DamageStage, fn: DamageHook, order?: number): void;
  /** 每步在怪物行動之前呼叫。 */
  onStep(fn: () => void): void;
  /**
   * 玩家生命歸零時依註冊順序呼叫。回傳 true 代表已救回（必須先把 player.hp 設為大於 0），後面的不再執行；
   * 全部回傳 false 則結束本局。
   */
  onPlayerDeath(fn: () => boolean): void;
  /** 回傳代號；要提前移除單筆時用 game.player.stats.remove(代號)。停用時一律自動移除。 */
  addModifier(mod: PlayerModifier): ModifierHandle;
  /**
   * 公開內部狀態（計時、疊層等），納入 hashState 供決定性檢查。
   * 會影響後續模擬的區域變數都要列出；只在計算雜湊時呼叫，不可有副作用。
   */
  exposeState(fn: () => readonly StateValue[]): void;
  /** 停用時要還原的其他狀態；依註冊的相反順序執行。 */
  onDispose(fn: () => void): void;
}

export interface MechanicDef extends ModuleBase {
  readonly kind: 'mechanic';
  /** 預設 true。 */
  readonly enabledByDefault?: boolean;
  install(ctx: MechanicContext): void;
}

// ---- 進化 ----

export interface EvolutionDef extends ModuleBase {
  readonly kind: 'evolution';
  /** 需滿級的武器 id。 */
  readonly weapon: string;
  /** 需持有的被動 id。 */
  readonly passive: string;
  /** 進化後的武器 id，該武器應標記 evolved。 */
  readonly result: string;
}

// ---- 共用 ----

export type ModuleDef =
  | WeaponDef
  | PassiveDef
  | EnemyDef
  | PickupDef
  | CharacterDef
  | WaveDef
  | MechanicDef
  | EvolutionDef;
export type ModuleKind = ModuleDef['kind'];
export type ModuleOf<K extends ModuleKind> = Extract<ModuleDef, { kind: K }>;

export const defineWeapon = (def: Omit<WeaponDef, 'kind'>): WeaponDef => ({ ...def, kind: 'weapon' });
export const definePassive = (def: Omit<PassiveDef, 'kind'>): PassiveDef => ({ ...def, kind: 'passive' });
export const defineEnemy = (def: Omit<EnemyDef, 'kind'>): EnemyDef => ({ ...def, kind: 'enemy' });
export const definePickup = (def: Omit<PickupDef, 'kind'>): PickupDef => ({ ...def, kind: 'pickup' });
export const defineCharacter = (def: Omit<CharacterDef, 'kind'>): CharacterDef => ({ ...def, kind: 'character' });
export const defineWave = (def: Omit<WaveDef, 'kind'>): WaveDef => ({ ...def, kind: 'wave' });
export const defineMechanic = (def: Omit<MechanicDef, 'kind'>): MechanicDef => ({ ...def, kind: 'mechanic' });
export const defineEvolution = (def: Omit<EvolutionDef, 'kind'>): EvolutionDef => ({ ...def, kind: 'evolution' });

/** 字串表的鍵，例如 'weapon.magic-wand.name'。 */
export function textKey(kind: ModuleKind, id: string, field: 'name' | 'desc'): string {
  return `${kind}.${id}.${field}`;
}
