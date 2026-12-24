// 核心測試共用的最小內容與建立函式。只供 *.test.ts 使用，不由 index.ts 匯出。

import type { Enemy } from './entities';
import { Game, type GameOptions } from './game';
import {
  defineCharacter, defineEnemy, definePassive, definePickup, defineWeapon,
  type EnemyDef, type ModuleDef, type WeaponDef,
} from './modules';

/** 靜止不動的木樁。 */
export function dummy(over: Partial<Omit<EnemyDef, 'kind'>> = {}): EnemyDef {
  return defineEnemy({
    id: 'dummy', color: 0, hp: 1000, speed: 0, damage: 0, radius: 10, xp: 0, step() {}, ...over,
  });
}

/** 不會自動攻擊的武器，由測試自行建立攻擊。 */
export function inertWeapon(id: string, over: Partial<Omit<WeaponDef, 'kind'>> = {}): WeaponDef {
  return defineWeapon({ id, color: 0, levels: [{}, {}, {}], fire: () => false, ...over });
}

export const testPassive = (id: string, maxLevel = 2): ModuleDef =>
  definePassive({ id, color: 0, maxLevel, modifiers: (l) => [{ stat: 'might', layer: 'percent', value: 0.1 * l }] });

export const testGem = definePickup({
  id: 'gem', color: 0, tags: ['xp'], radius: 5, mergeAt: 5, collect: (g, p) => g.progression.gainXp(p.value),
});

const hero = defineCharacter({ id: 'hero', color: 0, startingWeapon: 'starter' });

/** 沒有波次的遊戲：場上只有測試放進去的東西。 */
export function makeGame(extra: readonly ModuleDef[] = [], options: Partial<GameOptions> = {}): Game {
  return new Game({ seed: 1, content: [hero, inertWeapon('starter'), ...extra], ...options });
}

export function put(game: Game, id: string, x: number, y = 0): Enemy {
  const e = game.spawnEnemy(id, x, y);
  if (e === null) throw new Error(`測試怪物生成失敗：${id}`);
  return e;
}

export function run(game: Game, steps: number): void {
  for (let i = 0; i < steps; i++) game.step();
}
