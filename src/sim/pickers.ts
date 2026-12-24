// 升級選擇策略。只看選項與 registry，不寫死任何 id。
import { Rng, type Game, type UpgradeOption } from '../core';

/** 選項索引，或重抽。 */
export type PickAction = number | 'reroll';

export interface Picker {
  pick(game: Game): PickAction;
}

export const PICKER_HELP = 'random（隨機）、weapons（優先武器）、evolve（湊進化）、list:<id>,<id>…（依指定順序，其餘優先武器）';

/** 亂數由種子另外分出，不影響遊戲本身的亂數流。 */
export function createPicker(spec: string, seed: number | string): Picker {
  const rng = new Rng(seed).fork('sim:picker');
  const random = (game: Game): number => rng.int(0, game.upgradeOptions.length - 1);
  if (spec === 'random') return { pick: random };
  if (spec === 'weapons') return { pick: (game) => pickBest(game, weaponScore) };
  if (spec === 'evolve') return { pick: (game) => pickBest(game, (o) => evolveScore(game, o)) };
  if (spec.startsWith('list:')) {
    const ids = listIds(spec);
    if (ids.length > 0) return { pick: (game) => pickListed(game, ids) };
  }
  throw new RangeError(`沒有這種升級策略：${spec}（可用：${PICKER_HELP}）`);
}

/** 'list:a,b' 內的 id；其他策略為空陣列。 */
export function listIds(spec: string): string[] {
  return spec.startsWith('list:') ? spec.slice(5).split(',').map((s) => s.trim()).filter((s) => s !== '') : [];
}

/** 分數最高者；同分取前面的（選項順序本來就是隨機抽出）。 */
function pickBest(game: Game, score: (o: UpgradeOption) => number): number {
  let best = 0;
  let bestScore = -Infinity;
  game.upgradeOptions.forEach((o, i) => {
    const s = score(o);
    if (s <= bestScore) return;
    best = i;
    bestScore = s;
  });
  return best;
}

/** 武器優先，其中已持有且等級高的優先，盡快升滿。 */
function weaponScore(o: UpgradeOption): number {
  return (o.kind === 'weapon' ? 1000 : o.kind === 'passive' ? 500 : 0) + o.level;
}

function evolveScore(game: Game, o: UpgradeOption): number {
  const { progression, registry } = game;
  let bonus = 0;
  for (const e of registry.list('evolution')) {
    if (!registry.has('weapon', e.result)) continue;
    // 另一半已持有時最優先
    if (o.kind === 'weapon' && o.id === e.weapon) bonus = Math.max(bonus, progression.passiveLevel(e.passive) > 0 ? 3000 : 2000);
    // 被動只需要持有，不必升級
    if (o.kind === 'passive' && o.id === e.passive && o.level === 1) {
      bonus = Math.max(bonus, progression.weaponLevel(e.weapon) > 0 ? 4000 : 1000);
    }
  }
  return bonus + weaponScore(o);
}

function pickListed(game: Game, ids: readonly string[]): PickAction {
  for (const id of ids) {
    const i = game.upgradeOptions.findIndex((o) => o.id === id);
    if (i >= 0) return i;
  }
  return game.progression.remaining('reroll') > 0 ? 'reroll' : pickBest(game, weaponScore);
}
