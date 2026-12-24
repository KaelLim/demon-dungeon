// 數值與加成。
// 最終值 = clamp((base + Σflat) × max(0, 1 + Σpercent) × Πmultiply, min, max)
// 每次都從 base 與現存加成重新計算（有快取），不做增量加減，因此移除加成後會完全還原，沒有浮點殘差。

export interface StatDef {
  readonly base: number;
  readonly min?: number;
  readonly max?: number;
}

export type StatDefs<K extends string> = Readonly<Record<K, StatDef>>;

/**
 * - flat：直接相加，+10 或 -10。
 * - percent：同層相加後再乘，0.1 為 +10%，-0.1 為 -10%。總和低於 -100% 時以 -100% 計。
 * - multiply：各自相乘，1.2 為 ×1.2，0.5 為減半。不可為負。
 */
export type ModifierLayer = 'flat' | 'percent' | 'multiply';

export interface Modifier<K extends string = string> {
  readonly stat: K;
  readonly layer: ModifierLayer;
  readonly value: number;
  /** 來源，例如 'passive:spinach'。同一來源可有多筆加成，彼此疊加。 */
  readonly sourceId: string;
  /** 持續步數（正整數，60 = 1 秒）；省略為永久。用步數而非秒，避免浮點累積誤差。 */
  readonly duration?: number;
}

/** 加成的唯一代號，供精準移除單筆。 */
export type ModifierHandle = number;

interface ActiveModifier<K extends string> {
  readonly handle: ModifierHandle;
  readonly stat: K;
  readonly layer: ModifierLayer;
  readonly value: number;
  readonly sourceId: string;
  /** 剩餘步數，永久為 Infinity。 */
  remaining: number;
}

export type ActiveModifierView<K extends string> = Readonly<ActiveModifier<K>>;

export class StatSheet<K extends string> {
  private readonly defs: StatDefs<K>;
  private readonly bases = new Map<K, number>();
  private readonly cache = new Map<K, number>();
  private readonly mods: ActiveModifier<K>[] = [];
  private timedCount = 0;
  private nextHandle = 1;
  private _version = 0;

  constructor(defs: StatDefs<K>) {
    this.defs = defs;
  }

  /** 每當任何數值可能改變就遞增，供外部判斷是否需要重新讀取。 */
  get version(): number {
    return this._version;
  }

  get(stat: K): number {
    const cached = this.cache.get(stat);
    if (cached !== undefined) return cached;
    const value = this.compute(stat);
    this.cache.set(stat, value);
    return value;
  }

  getBase(stat: K): number {
    return this.bases.get(stat) ?? this.def(stat).base;
  }

  /** 覆寫這張表的基礎值，不影響共用的定義。 */
  setBase(stat: K, value: number): void {
    this.def(stat);
    if (!Number.isFinite(value)) throw new RangeError(`數值 ${stat} 的基礎值無效：${value}`);
    this.bases.set(stat, value);
    this.invalidate(stat);
  }

  add(mod: Modifier<K>): ModifierHandle {
    this.validate(mod);
    return this.insert(mod);
  }

  /**
   * 以一組新加成取代某來源的全部加成；適合被動升級或刷新增益時間。
   * 忽略各筆自帶的 sourceId，一律以參數為準。任何一筆無效就拋錯，且不改動現況。
   */
  setSource(sourceId: string, mods: readonly Omit<Modifier<K>, 'sourceId'>[]): void {
    const next = mods.map((m) => ({ ...m, sourceId }));
    for (const m of next) this.validate(m);
    this.removeSource(sourceId);
    for (const m of next) this.insert(m);
  }

  /** 移除單筆；已移除或到期時回傳 false。 */
  remove(handle: ModifierHandle): boolean {
    const i = this.mods.findIndex((m) => m.handle === handle);
    if (i < 0) return false;
    this.removeAt(i);
    return true;
  }

  /** 移除某來源的全部加成（可限定數值），回傳移除筆數。 */
  removeSource(sourceId: string, stat?: K): number {
    let removed = 0;
    for (let i = this.mods.length - 1; i >= 0; i--) {
      const m = this.mods[i]!;
      if (m.sourceId !== sourceId || (stat !== undefined && m.stat !== stat)) continue;
      this.removeAt(i);
      removed++;
    }
    return removed;
  }

  hasSource(sourceId: string): boolean {
    return this.mods.some((m) => m.sourceId === sourceId);
  }

  /** 推進時間，回傳到期而移除的筆數。沒有限時加成時幾乎零成本。 */
  tick(steps = 1): number {
    if (this.timedCount === 0) return 0;
    let expired = 0;
    for (let i = this.mods.length - 1; i >= 0; i--) {
      const m = this.mods[i]!;
      m.remaining -= steps;
      if (m.remaining > 0) continue;
      this.removeAt(i);
      expired++;
    }
    return expired;
  }

  /** 目前生效的加成，供除錯面板與介面讀取。 */
  get modifiers(): readonly ActiveModifierView<K>[] {
    return this.mods;
  }

  /** 清除所有加成與基礎值覆寫，供物件池重複使用。 */
  reset(): void {
    this.mods.length = 0;
    this.timedCount = 0;
    this.bases.clear();
    this.cache.clear();
    this._version++;
  }

  private compute(stat: K): number {
    const def = this.def(stat);
    let flat = 0;
    let percent = 0;
    let multiply = 1;
    for (let i = 0; i < this.mods.length; i++) {
      const m = this.mods[i]!;
      if (m.stat !== stat) continue;
      if (m.layer === 'flat') flat += m.value;
      else if (m.layer === 'percent') percent += m.value;
      else multiply *= m.value;
    }
    // 百分比層下限為 0，避免負負得正
    const value = (this.getBase(stat) + flat) * Math.max(0, 1 + percent) * multiply;
    return Math.min(Math.max(value, def.min ?? -Infinity), def.max ?? Infinity);
  }

  private def(stat: K): StatDef {
    if (!Object.hasOwn(this.defs, stat)) throw new RangeError(`未定義的數值：${stat}`);
    return this.defs[stat];
  }

  private validate(mod: Modifier<K>): void {
    this.def(mod.stat);
    if (!Number.isFinite(mod.value) || (mod.layer === 'multiply' && mod.value < 0)) {
      throw new RangeError(`加成值無效：${mod.sourceId} ${mod.stat} ${mod.layer} ${mod.value}`);
    }
    if (mod.duration !== undefined && !(Number.isInteger(mod.duration) && mod.duration > 0)) {
      throw new RangeError(`加成持續步數必須是正整數：${mod.sourceId} ${mod.duration}`);
    }
  }

  private insert(mod: Modifier<K>): ModifierHandle {
    const handle = this.nextHandle++;
    this.mods.push({
      handle,
      stat: mod.stat,
      layer: mod.layer,
      value: mod.value,
      sourceId: mod.sourceId,
      remaining: mod.duration ?? Infinity,
    });
    if (mod.duration !== undefined) this.timedCount++;
    this.invalidate(mod.stat);
    return handle;
  }

  private removeAt(i: number): void {
    const m = this.mods[i]!;
    this.mods.splice(i, 1); // 保留其餘順序，浮點加總結果才會與加入前逐位元相同
    if (m.remaining !== Infinity) this.timedCount--;
    this.invalidate(m.stat);
  }

  private invalidate(stat: K): void {
    this.cache.delete(stat);
    this._version++;
  }
}
