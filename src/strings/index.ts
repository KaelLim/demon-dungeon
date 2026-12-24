// 字串表的統一入口：介面文字（ui.ts）與模組文字（content/strings.ts）。
// 換語系時只需要替換這兩張表。

import { hasText, t as contentText } from '../content/strings';
import { textKey, type ModuleKind } from '../core';
import { uiStrings, type UiKey } from './ui';

export { playerStatNames, weaponStatNames, type UiKey } from './ui';

/** 介面文字，{name} 以 params 代入；缺少的參數原樣保留。 */
export function t(key: UiKey, params?: Readonly<Record<string, string | number>>): string {
  const text: string = uiStrings[key];
  if (params === undefined) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

/** 模組名稱；字串表沒有時顯示 id，新模組還沒補文字也能玩。 */
export function moduleName(kind: ModuleKind, id: string): string {
  const key = textKey(kind, id, 'name');
  return hasText(key) ? contentText(key) : id;
}

/** 模組說明；沒有則為空字串。 */
export function moduleDesc(kind: ModuleKind, id: string): string {
  const key = textKey(kind, id, 'desc');
  return hasText(key) ? contentText(key) : '';
}
