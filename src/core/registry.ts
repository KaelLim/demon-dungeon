// 模組登錄。查不到 id 時回傳 undefined 並警告，不拋錯；呼叫端負責降級。

import type { ModuleDef, ModuleKind, ModuleOf } from './modules';

/** 模組清單：陣列，或 `import * as content` 得到的命名空間物件。 */
export type ContentSource = readonly ModuleDef[] | Readonly<Record<string, ModuleDef>>;

export class Registry {
  private readonly maps = new Map<ModuleKind, Map<string, ModuleDef>>();
  private readonly lists = new Map<ModuleKind, readonly ModuleDef[]>();
  private readonly warned = new Set<string>();
  private readonly onWarn: (message: string) => void;

  constructor(content: ContentSource, onWarn: (message: string) => void) {
    this.onWarn = onWarn;
    for (const def of Object.values(content)) this.install(def);
  }

  /** 加入一個模組。id 重複或定義無效時警告並忽略，回傳 false。 */
  install(def: ModuleDef): boolean {
    let map = this.maps.get(def.kind);
    if (map === undefined) this.maps.set(def.kind, (map = new Map()));
    if (map.has(def.id)) {
      this.warn(`模組重複，已忽略後者：${def.kind}:${def.id}`);
      return false;
    }
    const problem = findProblem(def);
    if (problem !== null) {
      this.warn(`模組定義無效，已忽略：${def.kind}:${def.id}（${problem}）`);
      return false;
    }
    map.set(def.id, def);
    this.lists.delete(def.kind);
    return true;
  }

  /** 移除一個模組。場上既有的實體與已裝備的物品不受影響，只是不會再出現新的。 */
  uninstall(kind: ModuleKind, id: string): boolean {
    this.lists.delete(kind);
    return this.maps.get(kind)?.delete(id) ?? false;
  }

  has(kind: ModuleKind, id: string): boolean {
    return this.maps.get(kind)?.has(id) ?? false;
  }

  /** 查詢；不存在時以 usedBy 說明引用者並警告（相同訊息只警告一次）。 */
  find<K extends ModuleKind>(kind: K, id: string, usedBy: string): ModuleOf<K> | undefined {
    const def = this.maps.get(kind)?.get(id);
    if (def === undefined) this.warn(`${usedBy} 引用了不存在的模組 ${kind}:${id}，已略過`);
    return def as ModuleOf<K> | undefined;
  }

  /** 某種類的全部模組，依 id 排序。與清單的書寫順序無關，因此調整順序不會改變同種子的結果。 */
  list<K extends ModuleKind>(kind: K): readonly ModuleOf<K>[] {
    let list = this.lists.get(kind);
    if (list === undefined) {
      list = [...(this.maps.get(kind)?.values() ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1));
      this.lists.set(kind, list);
    }
    return list as readonly ModuleOf<K>[];
  }

  /** 開局時先檢查所有以資料形式寫下的引用，讓缺漏一次列出。 */
  checkReferences(): void {
    for (const c of this.list('character')) this.find('weapon', c.startingWeapon, `角色 ${c.id}`);
    for (const e of this.list('evolution')) {
      this.find('weapon', e.weapon, `進化 ${e.id}`);
      this.find('passive', e.passive, `進化 ${e.id}`);
      this.find('weapon', e.result, `進化 ${e.id}`);
    }
    for (const e of this.list('enemy')) {
      for (const d of e.drops ?? []) this.find('pickup', d.pickup, `怪物 ${e.id}`);
    }
    for (const w of this.list('wave')) {
      for (const s of w.segments) for (const e of s.enemies) this.find('enemy', e.id, `波次 ${w.id}`);
      for (const e of w.events ?? []) this.find('enemy', e.enemy, `波次 ${w.id}`);
      if (w.final !== undefined) this.find('enemy', w.final.enemy, `波次 ${w.id}`);
    }
  }

  warn(message: string): void {
    if (this.warned.has(message)) return;
    this.warned.add(message);
    this.onWarn(message);
  }
}

/** 會讓模擬出現 NaN 或永遠無法運作的定義。 */
function findProblem(def: ModuleDef): string | null {
  switch (def.kind) {
    case 'weapon':
      return def.levels.length > 0 ? null : '沒有任何等級';
    case 'passive':
      return def.maxLevel >= 1 ? null : 'maxLevel 必須至少為 1';
    case 'enemy':
      if (!(def.hp > 0 && def.radius > 0)) return 'hp 與 radius 必須大於 0';
      if (!((def.mass ?? 1) > 0)) return 'mass 必須大於 0，不可推動請用 Infinity';
      return Number.isFinite(def.speed) && Number.isFinite(def.damage) ? null : 'speed 與 damage 必須是有限數值';
    default:
      return null;
  }
}
