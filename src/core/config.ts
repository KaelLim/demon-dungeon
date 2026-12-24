// 固定步長、碰撞圖層、玩家數值定義與可調整的遊戲設定。

import type { StatDefs, StatSheet } from './stats';

export const STEPS_PER_SECOND = 60;
/** 每步秒數。 */
export const DT = 1 / STEPS_PER_SECOND;

/** 秒換算成步數，至少 1 步；Infinity 維持 Infinity。 */
export function toSteps(seconds: number): number {
  return Math.max(1, Math.round(seconds * STEPS_PER_SECOND));
}

/** 碰撞圖層（位元旗標）。 */
export const Layer = {
  /** 身體：怪物互推、接觸傷害。 */
  EnemyBody: 1 << 0,
  /** 受擊框：被攻擊命中的範圍。 */
  EnemyHurt: 1 << 1,
  PlayerHurt: 1 << 2,
  /** 保留給日後的牆壁，目前沒有任何物件使用。 */
  Obstacle: 1 << 3,
} as const;

/**
 * 玩家數值。might、area、projectileSpeed、duration、cooldown、luck、growth、greed、curse 是倍率，1 為 100%。
 * revival、reroll、skip、banish 是整局總次數，已使用的次數另外記錄。
 */
export const PLAYER_STATS = {
  maxHp: { base: 100, min: 1 },
  /** 每秒回復量。 */
  regen: { base: 0 },
  /** 每次受傷固定減免，可為負。 */
  armor: { base: 0 },
  /** 單位／秒。 */
  moveSpeed: { base: 150, min: 0 },
  might: { base: 1, min: 0 },
  area: { base: 1, min: 0.1 },
  projectileSpeed: { base: 1, min: 0.1 },
  duration: { base: 1, min: 0.1 },
  /** 冷卻時間倍率，越小攻擊越快。 */
  cooldown: { base: 1, min: 0.1 },
  /** 額外投射物數量。 */
  amount: { base: 0 },
  pickupRange: { base: 50, min: 0 },
  luck: { base: 1, min: 0 },
  growth: { base: 1, min: 0 },
  greed: { base: 1, min: 0 },
  critChance: { base: 0.05, min: 0, max: 1 },
  critMult: { base: 2, min: 1 },
  revival: { base: 0, min: 0 },
  curse: { base: 1, min: 0.1 },
  reroll: { base: 0, min: 0 },
  skip: { base: 0, min: 0 },
  banish: { base: 0, min: 0 },
} as const satisfies StatDefs<string>;

export type PlayerStat = keyof typeof PLAYER_STATS;
export type PlayerStats = StatSheet<PlayerStat>;

export interface GameConfig {
  maxWeapons: number;
  maxPassives: number;
  /** 場上怪物上限；定義了 ignoreCap 的怪物不受限。 */
  maxEnemies: number;
  /** 畫面半寬、半高（世界單位）。會影響生成位置，因此屬於模擬設定，不可隨視窗大小改變。 */
  viewHalfWidth: number;
  viewHalfHeight: number;
  /** 生成點在畫面外多遠。 */
  spawnMargin: number;
  /** 怪物離玩家超過此距離時重新定位。 */
  relocateDistance: number;
  /** 玩家受傷後的無敵步數。 */
  playerInvulnSteps: number;
  /** 同一隻怪物兩次接觸傷害的間隔步數。 */
  contactIntervalSteps: number;
  /** 升級選項數量。 */
  optionCount: number;
  /** 已擁有的武器與被動，抽選權重乘以此值。 */
  ownedWeightScale: number;
  /** 沒有任何可升級項目時的替代選項。 */
  fallbackGold: number;
  fallbackHeal: number;
  /** 復活時回復的最大生命比例與無敵步數。 */
  reviveHpRatio: number;
  reviveInvulnSteps: number;
  /** 從 level 升到 level + 1 所需經驗。 */
  xpForLevel: (level: number) => number;
}

export const DEFAULT_CONFIG: Readonly<GameConfig> = {
  maxWeapons: 6,
  maxPassives: 6,
  maxEnemies: 3000,
  viewHalfWidth: 640,
  viewHalfHeight: 360,
  spawnMargin: 60,
  relocateDistance: 1000,
  playerInvulnSteps: 24,
  contactIntervalSteps: 30,
  optionCount: 3,
  ownedWeightScale: 1.5,
  fallbackGold: 25,
  fallbackHeal: 30,
  reviveHpRatio: 0.5,
  reviveInvulnSteps: 120,
  xpForLevel: defaultXpForLevel,
};

/** 1→2 需 5；之後每級多 10，20 級起每級多 13，40 級起每級多 16。 */
export function defaultXpForLevel(level: number): number {
  const a = Math.min(level, 20) - 1;
  const b = Math.max(0, Math.min(level, 40) - 20);
  const c = Math.max(0, level - 40);
  return 5 + a * 10 + b * 13 + c * 16;
}
