// 決定性檢查與模組移除檢查。
import { STEPS_PER_SECOND, type ModuleDef } from '../core';
import { moduleKey } from './content';
import { runSim, type SimOptions, type SimReport, type StatMod } from './runner';

export interface DeterminismResult {
  readonly same: boolean;
  /** 最後一次仍相同與第一次不同的時間（秒）；相同時為 null。 */
  readonly divergedBetween: readonly [number, number] | null;
  readonly first: SimReport;
  readonly second: SimReport;
}

/** 同一設定跑兩次，每秒比對一次狀態雜湊。同一行程內執行，因此也能抓到模組層級變數殘留。 */
export function checkDeterminism(options: SimOptions): DeterminismResult {
  const o: SimOptions = { ...options, hashEvery: STEPS_PER_SECOND };
  const first = runSim(o);
  const second = runSim(o);
  const count = Math.max(first.hashes.length, second.hashes.length);
  let at = 0;
  while (at < count && first.hashes[at] === second.hashes[at]) at++;
  const same = at === count && first.hash === second.hash && first.steps === second.steps;
  return { same, divergedBetween: same ? null : [at, Math.min(at + 1, Math.max(first.time, second.time))], first, second };
}

/** 移除檢查的一次執行。可序列化，方便分派到其他行程。 */
export interface RemovalCase {
  /** 要移除的模組，例如 'weapon:whip'；null 為完整清單的對照組。 */
  readonly omit: string | null;
  readonly character?: string;
  readonly wave?: string;
}

/** 壓縮時間軸、高生命、高經驗、大範圍撿取：60 秒內走過全部波次與大量升級，盡量碰到每個模組。 */
export const REMOVAL_PRESET = {
  minutes: 1,
  compress: true,
  overtime: 5,
  bot: 'kite',
  picker: 'evolve',
  mods: [
    { stat: 'maxHp', layer: 'flat', value: 1e9 },
    { stat: 'growth', layer: 'percent', value: 9 },
    { stat: 'pickupRange', layer: 'flat', value: 600 },
  ] satisfies readonly StatMod[],
} as const;

/** 對照組，加上每個模組各一次。會挑選引用到該模組的角色或波次，否則測不到降級處理。 */
export function removalCases(modules: readonly ModuleDef[]): RemovalCase[] {
  const cases: RemovalCase[] = [{ omit: null }];
  for (const m of modules) {
    const c: { omit: string; character?: string; wave?: string } = { omit: moduleKey(m) };
    if (m.kind === 'weapon') {
      const user = modules.find((x) => x.kind === 'character' && x.startingWeapon === m.id);
      if (user !== undefined) c.character = user.id;
    } else if (m.kind === 'enemy') {
      const user = modules.find((x) => x.kind === 'wave' && (
        x.segments.some((s) => s.enemies.some((e) => e.id === m.id)) ||
        x.events?.some((e) => e.enemy === m.id) || x.final?.enemy === m.id
      ));
      if (user !== undefined) c.wave = user.id;
    } else if (m.kind === 'character') {
      c.character = m.id; // 指定已被移除的角色，應改用其他角色
    } else if (m.kind === 'wave') {
      c.wave = m.id;
    }
    cases.push(c);
  }
  return cases;
}

export function without(modules: readonly ModuleDef[], omit: string | null): ModuleDef[] {
  return modules.filter((m) => moduleKey(m) !== omit);
}
