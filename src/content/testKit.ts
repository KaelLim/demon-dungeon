// 共通測試取得清單上模組的入口，只供 *.test.ts 使用，不是模組。
import type { ModuleDef, ModuleKind, ModuleOf } from '../core';
import * as content from './index';

// 先放寬成 ModuleDef：直接用清單推導的型別，某個種類全部移除後 m.kind === '...' 會變成型別錯誤
const modules: readonly ModuleDef[] = Object.values(content);

/** 清單上某個種類的全部模組；可能是空的。 */
export function modulesOf<K extends ModuleKind>(kind: K): ModuleOf<K>[] {
  return modules.filter((m): m is ModuleOf<K> => m.kind === kind);
}
