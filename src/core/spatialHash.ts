// 均勻格狀空間雜湊（寬階段）。
// 用法：每步 clear 後重新 insert 所有物件，再以形狀或包圍盒查詢。
//
// 每個物件只登記在「中心所在」的一格，查詢時把範圍往外擴張該層最大的半尺寸。
// 物件依大小分層，因此少數大型 Boss 不會拖慢小怪的查詢；更大的放入逐一檢查的串列。
// 插入後的第一次查詢會以計數排序把同一格的資料排在連續記憶體。
// 儲存全部使用可成長的 TypedArray；容量足夠後，插入與查詢都不配置記憶體。

import { CONTACT_SLOP, computeBounds, createBounds, overlaps, type Bounds, type Shape } from './shapes';

export const ALL_LAYERS = 0xffffffff;

/** 各尺寸層的格子邊長，為 cellSize 的倍數；該層收納半尺寸不超過格子邊長的物件。 */
const LEVEL_FACTORS = [1, 2, 4] as const;

/** 單一尺寸層。資料先依插入順序存放，build 後另有一份依桶排序的連續副本供查詢。 */
class Level {
  readonly cellSize: number;
  private readonly invCell: number;
  private readonly mask: number;
  /** 桶 b 的資料位於 [starts[b], starts[b + 1])。 */
  private readonly starts: Int32Array;
  count = 0;
  private halfX = 0;
  private halfY = 0;
  // 插入順序
  private items: Int32Array;
  private cellX: Int32Array;
  private cellY: Int32Array;
  // 依桶排序
  private sortedItems: Int32Array;
  private sortedX: Int32Array;
  private sortedY: Int32Array;

  constructor(cellSize: number, buckets: number, capacity: number) {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.mask = buckets - 1;
    this.starts = new Int32Array(buckets + 1);
    this.items = new Int32Array(capacity);
    this.cellX = new Int32Array(capacity);
    this.cellY = new Int32Array(capacity);
    this.sortedItems = new Int32Array(capacity);
    this.sortedX = new Int32Array(capacity);
    this.sortedY = new Int32Array(capacity);
  }

  clear(): void {
    this.count = 0;
    this.halfX = this.halfY = 0;
  }

  insert(item: number, minX: number, minY: number, maxX: number, maxY: number): void {
    if (this.count === this.items.length) this.grow();
    const i = this.count++;
    this.items[i] = item;
    this.cellX[i] = Math.floor((minX + maxX) * 0.5 * this.invCell);
    this.cellY[i] = Math.floor((minY + maxY) * 0.5 * this.invCell);
    // 多留一點，吸收中心與半尺寸的捨入誤差
    this.halfX = Math.max(this.halfX, (maxX - minX) * 0.5 + CONTACT_SLOP);
    this.halfY = Math.max(this.halfY, (maxY - minY) * 0.5 + CONTACT_SLOP);
  }

  build(): void {
    const { starts, count, cellX, cellY } = this;
    if (count === 0) return;
    starts.fill(0);
    for (let i = 0; i < count; i++) starts[this.bucketOf(cellX[i]!, cellY[i]!)]!++;
    let sum = 0;
    for (let b = 0; b < starts.length; b++) {
      sum += starts[b]!;
      starts[b] = sum;
    }
    // 由後往前填，同桶內維持插入順序；填完後 starts[b] 恰為桶的開頭
    for (let i = count - 1; i >= 0; i--) {
      const k = --starts[this.bucketOf(cellX[i]!, cellY[i]!)]!;
      this.sortedItems[k] = this.items[i]!;
      this.sortedX[k] = cellX[i]!;
      this.sortedY[k] = cellY[i]!;
    }
  }

  /** 收集候選物件，從 out[0] 起寫入並回傳數量；只看格子，不檢查包圍盒。 */
  collect(minX: number, minY: number, maxX: number, maxY: number, out: Int32Array): number {
    const { count, starts, sortedItems, sortedX, sortedY } = this;
    if (count === 0) return 0;
    const cx0 = Math.floor((minX - this.halfX) * this.invCell);
    const cy0 = Math.floor((minY - this.halfY) * this.invCell);
    const cx1 = Math.floor((maxX + this.halfX) * this.invCell);
    const cy1 = Math.floor((maxY + this.halfY) * this.invCell);
    let n = 0;
    // 查詢範圍的格數比物件還多時，直接全部列入較快，也避免超大範圍卡死。寫成否定式以涵蓋 NaN
    if (!((cx1 - cx0 + 1) * (cy1 - cy0 + 1) <= count)) {
      for (let i = 0; i < count; i++) out[n++] = this.items[i]!;
      return n;
    }
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.bucketOf(cx, cy);
        const x = cx | 0;
        const y = cy | 0;
        const end = starts[b + 1]!;
        for (let k = starts[b]!; k < end; k++) {
          // 不同格可能落在同一桶；比對格座標可同時避免誤收與重複
          if (sortedX[k] === x && sortedY[k] === y) out[n++] = sortedItems[k]!;
        }
      }
    }
    return n;
  }

  private bucketOf(cx: number, cy: number): number {
    const h = Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663);
    return (h ^ (h >>> 15)) & this.mask;
  }

  private grow(): void {
    this.items = growInt32(this.items);
    this.cellX = growInt32(this.cellX);
    this.cellY = growInt32(this.cellY);
    this.sortedItems = growInt32(this.sortedItems);
    this.sortedX = growInt32(this.sortedX);
    this.sortedY = growInt32(this.sortedY);
  }
}

export class SpatialHash {
  readonly cellSize: number;
  private readonly levels: readonly Level[];
  /** 超過最大一層的物件，每次查詢都逐一檢查。 */
  private readonly large: number[] = [];
  private largeCount = 0;
  private dirty = false;

  // 每個物件一筆
  private count = 0;
  private ids: Int32Array;
  private layers: Int32Array;
  private box: Float64Array; // minX, minY, maxX, maxY
  private readonly shapes: (Shape | null)[] = [];
  private candidates: Int32Array;

  private readonly tmp: Bounds = createBounds();

  /**
   * @param cellSize 格子邊長，建議接近一般怪物直徑的 1~2 倍
   * @param bucketCount 雜湊桶數，會向上取為 2 的次方
   */
  constructor(cellSize: number, bucketCount = 4096, initialItems = 1024) {
    if (!(cellSize > 0 && cellSize < Infinity)) throw new RangeError(`格子大小無效：${cellSize}`);
    this.cellSize = cellSize;
    let buckets = 1;
    while (buckets < bucketCount) buckets *= 2;
    const items = Math.max(1, initialItems);
    this.levels = LEVEL_FACTORS.map((f) => new Level(cellSize * f, buckets, items));
    this.ids = new Int32Array(items);
    this.layers = new Int32Array(items);
    this.box = new Float64Array(items * 4);
    this.candidates = new Int32Array(items);
  }

  /** 目前物件數。 */
  get size(): number {
    return this.count;
  }

  clear(): void {
    for (let i = 0; i < this.levels.length; i++) this.levels[i]!.clear();
    this.largeCount = 0;
    this.count = 0;
    this.dirty = false;
  }

  /**
   * 以形狀插入。id 為 32 位元整數，由呼叫端定義（例如實體索引），不檢查重複。
   * 會保留形狀的參考供 queryShape 精確判定：插入後到下次 clear 之前不可移動該形狀。
   */
  insertShape(id: number, shape: Shape, layer = 1): void {
    const b = computeBounds(shape, this.tmp);
    this.insertItem(id, b.minX, b.minY, b.maxX, b.maxY, layer, shape);
  }

  /** 只以包圍盒插入；queryShape 對它僅做包圍盒對包圍盒的判定。 */
  insertBounds(id: number, minX: number, minY: number, maxX: number, maxY: number, layer = 1): void {
    this.insertItem(id, minX, minY, maxX, maxY, layer, null);
  }

  /**
   * 查詢與形狀重疊的物件，從 out[0] 起寫入 id 並回傳數量。
   * out 由呼叫端重複使用，不會被截短，超出回傳數量的內容是舊資料。
   * 結果不重複；順序不具意義，但相同的操作序列必得到相同順序。
   */
  queryShape(shape: Readonly<Shape>, out: number[], layerMask = ALL_LAYERS): number {
    const b = computeBounds(shape, this.tmp);
    return this.query(b.minX, b.minY, b.maxX, b.maxY, out, layerMask, shape);
  }

  /** 查詢包圍盒與指定範圍重疊的物件；out 的規則同 queryShape。 */
  queryBounds(
    minX: number, minY: number, maxX: number, maxY: number,
    out: number[], layerMask = ALL_LAYERS,
  ): number {
    return this.query(minX, minY, maxX, maxY, out, layerMask, null);
  }

  private insertItem(
    id: number, minX: number, minY: number, maxX: number, maxY: number,
    layer: number, shape: Shape | null,
  ): void {
    assertBounds(minX, minY, maxX, maxY);
    if (this.count === this.ids.length) this.growItems();
    const item = this.count++;
    this.ids[item] = id;
    this.layers[item] = layer;
    this.shapes[item] = shape;
    const o = item * 4;
    this.box[o] = minX;
    this.box[o + 1] = minY;
    this.box[o + 2] = maxX;
    this.box[o + 3] = maxY;
    this.dirty = true;
    const half = Math.max(maxX - minX, maxY - minY) * 0.5;
    for (let i = 0; i < this.levels.length; i++) {
      const level = this.levels[i]!;
      if (half > level.cellSize) continue;
      level.insert(item, minX, minY, maxX, maxY);
      return;
    }
    this.large[this.largeCount++] = item; // 含無限大
  }

  private query(
    minX: number, minY: number, maxX: number, maxY: number,
    out: number[], layerMask: number, shape: Readonly<Shape> | null,
  ): number {
    assertBounds(minX, minY, maxX, maxY);
    if (this.dirty) {
      for (let i = 0; i < this.levels.length; i++) this.levels[i]!.build();
      this.dirty = false;
    }
    minX -= CONTACT_SLOP;
    minY -= CONTACT_SLOP;
    maxX += CONTACT_SLOP;
    maxY += CONTACT_SLOP;
    let n = 0;
    for (let i = 0; i < this.largeCount; i++) {
      const item = this.large[i]!;
      if (this.matches(item, minX, minY, maxX, maxY, layerMask, shape)) out[n++] = this.ids[item]!;
    }
    for (let i = 0; i < this.levels.length; i++) {
      n = this.queryLevel(this.levels[i]!, n, minX, minY, maxX, maxY, out, layerMask, shape);
    }
    return n;
  }

  private queryLevel(
    level: Level, n: number, minX: number, minY: number, maxX: number, maxY: number,
    out: number[], layerMask: number, shape: Readonly<Shape> | null,
  ): number {
    const { candidates } = this;
    const c = level.collect(minX, minY, maxX, maxY, candidates);
    for (let i = 0; i < c; i++) {
      const item = candidates[i]!;
      if (this.matches(item, minX, minY, maxX, maxY, layerMask, shape)) out[n++] = this.ids[item]!;
    }
    return n;
  }

  private matches(
    item: number, minX: number, minY: number, maxX: number, maxY: number,
    layerMask: number, shape: Readonly<Shape> | null,
  ): boolean {
    if ((this.layers[item]! & layerMask) === 0) return false;
    const o = item * 4;
    const box = this.box;
    if (box[o]! > maxX || box[o + 1]! > maxY || box[o + 2]! < minX || box[o + 3]! < minY) return false;
    if (shape === null) return true;
    const own = this.shapes[item]!;
    return own === null || overlaps(own, shape);
  }

  private growItems(): void {
    this.ids = growInt32(this.ids);
    this.layers = growInt32(this.layers);
    this.candidates = growInt32(this.candidates);
    const box = new Float64Array(this.box.length * 2);
    box.set(this.box);
    this.box = box;
  }
}

function growInt32(a: Int32Array): Int32Array {
  const next = new Int32Array(a.length * 2);
  next.set(a);
  return next;
}

/** NaN 或上下顛倒的範圍會讓物件無聲消失，因此直接拋錯。 */
function assertBounds(minX: number, minY: number, maxX: number, maxY: number): void {
  if (!(minX <= maxX && minY <= maxY)) {
    throw new RangeError(`包圍盒無效：${minX}, ${minY}, ${maxX}, ${maxY}`);
  }
}
