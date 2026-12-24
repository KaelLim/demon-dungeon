// 內容清單的整理。這裡只認模組的形狀，不認任何 id。
import type { ModuleDef, ModuleKind } from '../core';

/** 'weapon:whip' 形式的唯一名稱，用於指令列與報告。 */
export function moduleKey(m: ModuleDef): string {
  return `${m.kind}:${m.id}`;
}

/** 把模組、模組陣列或 `import * as` 的命名空間攤平成一份清單；同一個定義只留一次。 */
export function collectModules(...sources: readonly unknown[]): ModuleDef[] {
  const out = new Set<ModuleDef>();
  const visit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null) return;
    if (isModule(value)) out.add(value);
    else for (const child of Object.values(value)) if (isModule(child) || Array.isArray(child)) visit(child);
  };
  for (const s of sources) visit(s);
  return [...out];
}

export function idsOf(modules: readonly ModuleDef[], kind: ModuleKind): string[] {
  return modules.filter((m) => m.kind === kind).map((m) => m.id).sort();
}

function isModule(value: unknown): value is ModuleDef {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Partial<ModuleDef>;
  return typeof m.kind === 'string' && typeof m.id === 'string';
}
