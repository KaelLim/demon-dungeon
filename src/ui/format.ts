// 顯示用的格式化，以及由模組資料自動產生升級說明。

import {
  DEFAULT_WEAPON_STATS, PLAYER_STATS, type PassiveDef, type PlayerModifier, type PlayerStat, type WeaponDef, type WeaponStats,
} from '../core';
import { playerStatNames, weaponStatNames } from '../strings';

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** 最多兩位小數，去掉尾端的 0。 */
export function formatNumber(value: number): string {
  if (value === Infinity) return '∞';
  return String(Math.round(value * 100) / 100);
}

/** 以百分比表示的玩家數值：基礎值為 1 的倍率，以及暴擊率。 */
const PERCENT_STATS: ReadonlySet<PlayerStat> = new Set(
  (Object.keys(PLAYER_STATS) as PlayerStat[]).filter((k) => k === 'critChance' || PLAYER_STATS[k].base === 1),
);

export function formatStat(stat: PlayerStat, value: number): string {
  return PERCENT_STATS.has(stat) ? `${formatNumber(value * 100)}%` : formatNumber(value);
}

function signed(text: string, value: number): string {
  return value >= 0 ? `+${text}` : text;
}

function describeModifier(m: PlayerModifier): string {
  const name = playerStatNames[m.stat];
  if (m.layer === 'multiply') return `${name} ×${formatNumber(m.value)}`;
  const value = m.layer === 'percent' ? `${formatNumber(m.value * 100)}%` : formatStat(m.stat, m.value);
  return `${name} ${signed(value, m.value)}`;
}

export function describeModifiers(mods: readonly PlayerModifier[]): string[] {
  return mods.filter((m) => m.value !== (m.layer === 'multiply' ? 1 : 0)).map(describeModifier);
}

/** 被動升到 level 後的總效果。 */
export function describePassive(def: PassiveDef, level: number): string[] {
  return describeModifiers(def.modifiers(level));
}

/** 武器升到 level 時改變的數值；第 1 級沒有可比較的，回傳空陣列。 */
export function describeWeaponLevel(def: WeaponDef, level: number): string[] {
  const change = def.levels[level - 1];
  if (level <= 1 || change === undefined) return [];
  const before = Object.assign({ ...DEFAULT_WEAPON_STATS }, ...def.levels.slice(0, level - 1)) as WeaponStats;
  return (Object.keys(change) as (keyof WeaponStats)[])
    .filter((k) => change[k] !== undefined && change[k] !== before[k])
    .map((k) => {
      const show = (v: number): string => (k === 'critChance' ? `${formatNumber(v * 100)}%` : formatNumber(v));
      return `${weaponStatNames[k]} ${show(before[k])} → ${show(change[k]!)}`;
    });
}
