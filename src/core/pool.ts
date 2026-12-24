// 物件池。使用中的物件集中在前段 [0, activeCount)，可直接用索引走訪；歸還為 O(1) 交換移除。

export interface Poolable {
  /** 由 Pool 維護，外部不可修改。 */
  poolIndex: number;
}

export class Pool<T extends Poolable> {
  private readonly items: T[] = [];
  private active = 0;
  private readonly create: () => T;
  private readonly reset: ((item: T) => void) | undefined;

  /** reset 在每次 acquire 時呼叫（含新建的物件），負責把欄位還原成初始值。 */
  constructor(create: () => T, reset?: (item: T) => void, prewarm = 0) {
    this.create = create;
    this.reset = reset;
    this.prewarm(prewarm);
  }

  get activeCount(): number {
    return this.active;
  }

  /** 已配置的總數（使用中 + 閒置）。 */
  get capacity(): number {
    return this.items.length;
  }

  /** 確保至少配置了 count 個物件。 */
  prewarm(count: number): void {
    while (this.items.length < count) this.grow();
  }

  acquire(): T {
    if (this.active === this.items.length) this.grow();
    const item = this.items[this.active++]!;
    this.reset?.(item);
    return item;
  }

  /** 第 i 個使用中的物件，i 必須在 [0, activeCount)。 */
  at(i: number): T {
    return this.items[i]!;
  }

  isActive(item: T): boolean {
    const i = item.poolIndex;
    return i < this.active && this.items[i] === item;
  }

  /**
   * 歸還。重複歸還或不屬於此池的物件會被忽略並回傳 false。
   * 會把最後一個使用中的物件搬到空位；走訪途中要歸還時，請改為標記後用 releaseWhere。
   */
  release(item: T): boolean {
    if (!this.isActive(item)) return false;
    const i = item.poolIndex;
    const last = this.items[--this.active]!;
    this.items[i] = last;
    last.poolIndex = i;
    this.items[this.active] = item;
    item.poolIndex = this.active;
    return true;
  }

  /** 歸還所有符合條件的物件，回傳數量。適合每步結尾統一清除已死亡的物件。 */
  releaseWhere(predicate: (item: T) => boolean): number {
    const before = this.active;
    for (let i = this.active - 1; i >= 0; i--) {
      const item = this.items[i]!;
      if (predicate(item)) this.release(item);
    }
    return before - this.active;
  }

  releaseAll(): void {
    this.active = 0;
  }

  private grow(): void {
    const item = this.create();
    item.poolIndex = this.items.length;
    this.items.push(item);
  }
}
