// 外觀表：實體種類 → 畫法。換上正式美術時只需要改這個檔案。
//
// 把 `draw: 函式` 換成 `image: 圖檔網址` 即可，例如：
//   import zombieUrl from './assets/zombie.png';
//   'enemy:zombie': { image: zombieUrl, tint: 0xffffff },
// 圖檔的寬或高（取較大者）對應碰撞直徑，用 scale 放大。圖集打包、受擊閃白、介面圖示都會自動跟上。
// 圖檔預設最多保留 256 像素（足夠 4K 畫面上的 Boss），武器為 512；需要更清晰時用 resolution 調高。
//
// 武器圖檔在場上的大小與方向：
//   圓形投射物            長邊等於直徑，方向依 orient
//   方框、扇形、環形、膠囊  長邊對齊判定範圍外框的長邊，並轉向攻擊方向；圖以朝右繪製
//   大範圍的靜止圓形        畫成素色區域，設 emblem 才在中心加畫圖
//
// 表中沒有的模組會依種類與標籤套用預設圖形，因此加減模組不必動這裡。

import { EnemyStatus, type ModuleKind } from '../core';
import * as art from './art';
import type { DrawArt } from './art';

/** 顯示在場上的模組種類，加上介面圖示用的被動。 */
export type LookKind = Extract<ModuleKind, 'character' | 'enemy' | 'weapon' | 'passive' | 'pickup'>;

export interface Look {
  /** 幾何佔位圖，與 image 擇一。 */
  readonly draw?: DrawArt;
  readonly image?: string;
  /** 圖檔長邊在圖集中保留的像素數，上限 2048。預設為原始大小，但不超過 256（武器 512）。只對 image 有效。 */
  readonly resolution?: number;
  /** 相對於碰撞大小的倍率，預設 1。只影響畫面，不影響判定。 */
  readonly scale?: number;
  /** 疊色；省略則用模組的 color。正式美術通常設 0xffffff。 */
  readonly tint?: number;
  /**
   * 方向的表現方式，圖一律以朝右繪製。
   * none：不變。flip：依左右翻面。angle：轉向移動方向或 attack.angle。預設 none。
   */
  readonly orient?: 'none' | 'flip' | 'angle';
  /** 自轉，弧度／秒，純視覺。 */
  readonly spin?: number;
  /** 攻擊畫成區域時（落雷、爆炸），在中心加畫這張圖。 */
  readonly emblem?: boolean;
  /** 血條：hurt 為受傷後顯示。怪物預設依標籤與體型決定。 */
  readonly hpBar?: 'hurt' | 'never';
}

export const looks: Readonly<Record<string, Look>> = {
  // 怪物（其餘由下方關鍵字比對）
  'enemy:hound': { draw: art.charger, orient: 'angle', scale: 0.95 },
  'enemy:warden': { draw: art.hexling },
  'enemy:wraith': { draw: art.reaper, orient: 'flip' },
  'enemy:slimelet': { draw: art.blob },
  'enemy:ogre': { draw: art.spiked },
  'enemy:necromancer': { draw: art.caster },

  // 武器
  'weapon:star-wand': { draw: art.star, spin: 6, scale: 1.3 },
  'weapon:whip': { draw: art.whipArt },
  'weapon:blood-whip': { draw: art.whipArt },
  'weapon:holy-water': { draw: art.drop },
  'weapon:garlic': { draw: art.cluster },

  // 掉落物
  'pickup:xp-gem': { draw: art.gem },
  'pickup:gold-coin': { draw: art.coin },
  'pickup:potion': { draw: art.heart, scale: 1.1 },
  'pickup:magnet': { draw: art.magnetArt, scale: 1.2 },
  'pickup:bomb': { draw: art.bomber, scale: 1.2 },
  'pickup:chest': { draw: art.chestArt, scale: 1.1 },
  'pickup:frost-clock': { draw: art.clock, scale: 1.1 },

  // 被動（只用於介面圖示）
  'passive:iron-plate': { draw: art.shield },
  'passive:heart-vessel': { draw: art.heart },
  'passive:lodestone': { draw: art.magnetArt },
  'passive:hourglass': { draw: art.clock },
  'passive:golden-mask': { draw: art.coin },
  'passive:mirror-ring': { draw: art.ringArt },
  'passive:hawk-feather': { draw: art.feather },
  'passive:phoenix-feather': { draw: art.feather },
  'passive:swift-boots': { draw: art.boot },
  'passive:wide-candle': { draw: art.flame },
  'passive:cruel-fang': { draw: art.knife },
  'passive:blood-pact': { draw: art.gem },
  'passive:sage-crown': { draw: art.spiked },
  'passive:cursed-skull': { draw: art.reaper },
  'passive:eagle-eye': { draw: art.caster },
};

/** 與模組無關的固定圖。 */
export const systemLooks: Readonly<Record<'zone' | 'slab' | 'hostileOrb' | 'orb' | 'gold' | 'heal', Look>> = {
  zone: { draw: art.zone },
  slab: { draw: art.slab },
  hostileOrb: { draw: art.hostileOrb },
  orb: { draw: art.orb },
  gold: { draw: art.coin, tint: 0xffd34d },
  heal: { draw: art.heart, tint: 0xff5f7a },
};

/** 狀態異常的染色，由上而下取第一個符合的。 */
const STATUS_COLORS: readonly (readonly [flag: number, color: number])[] = [
  [EnemyStatus.Frozen, 0xa8ecff],
  [EnemyStatus.Burning, 0xff7a1f],
  [EnemyStatus.Poisoned, 0x7dff3c],
  [EnemyStatus.Slowed, 0x6f9bff],
];
/** 染色比例；保留部分原色，才認得出是哪種怪物。 */
const STATUS_MIX = 0.6;

export function statusTint(color: number, status: number): number {
  if (status === 0) return color;
  const tint = STATUS_COLORS.find(([flag]) => (status & flag) !== 0)?.[1];
  if (tint === undefined) return color;
  const mix = (shift: number): number => {
    const from = (color >> shift) & 0xff;
    return Math.round(from + (((tint >> shift) & 0xff) - from) * STATUS_MIX) << shift;
  };
  return mix(16) | mix(8) | mix(0);
}

/**
 * id 或標籤含有關鍵字時套用的預設外觀，由上而下比對。
 * 新模組取個達意的 id 就有合理的樣子，不必登記。
 */
const byKeyword: Readonly<Record<LookKind, readonly (readonly [RegExp, Look])[]>> = {
  character: [],
  enemy: [
    [/reaper|death/, { draw: art.reaper, orient: 'flip' }],
    [/boss|demon|lord|king/, { draw: art.demon }],
    [/elite|champion/, { draw: art.spiked }],
    [/bat|fly|wisp|crow/, { draw: art.bat }],
    [/charg|boar|lancer|bull|rush/, { draw: art.charger, orient: 'angle' }],
    [/bomb|explo|kamikaze|burst/, { draw: art.bomber }],
    [/split|slime|ooze|jelly/, { draw: art.cluster }],
    [/spit|shoot|archer|mage|caster|ranged|eye|witch/, { draw: art.caster }],
    [/tank|golem|ogre|brute|knight|armor/, { draw: art.brute }],
    [/ring|swarm|circle|formation|ghost|flower/, { draw: art.hexling }],
  ],
  weapon: [
    [/knife|dagger|blade|sword|spear|arrow/, { draw: art.knife, orient: 'angle' }],
    [/axe|scythe/, { draw: art.axe, orient: 'angle' }],
    [/cross|boomerang/, { draw: art.cross, spin: 12 }],
    [/bible|book|tome|psalm/, { draw: art.book }],
    [/fire|flame|hell|inferno/, { draw: art.flame, orient: 'angle' }],
    [/light|thunder|bolt|storm/, { draw: art.bolt, emblem: true }],
  ],
  passive: [],
  pickup: [
    [/chest/, { draw: art.chestArt }],
    [/coin|gold/, { draw: art.coin }],
  ],
};

/** 依 id 固定分配，讓沒登記的模組彼此仍看得出差別。 */
const fallbacks: Readonly<Record<LookKind, readonly Look[]>> = {
  character: [{ draw: art.hero, orient: 'flip', scale: 1.5 }],
  enemy: [{ draw: art.blob }],
  weapon: [{ draw: art.orb }],
  passive: [{ draw: art.star }, { draw: art.triangle }, { draw: art.hexling }, { draw: art.cross }],
  pickup: [{ draw: art.gem }, { draw: art.star }],
};

/** 查詢順序：外觀表 → 關鍵字 → 預設。 */
export function resolveLook(kind: LookKind, id: string, tags: readonly string[] = []): Look {
  const exact = looks[`${kind}:${id}`];
  if (exact !== undefined) return exact;
  for (const text of [id, ...tags]) {
    for (const [pattern, look] of byKeyword[kind]) if (pattern.test(text)) return look;
  }
  const list = fallbacks[kind];
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return list[hash % list.length]!;
}
