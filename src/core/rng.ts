// 可指定種子的亂數（sfc32，128 位元狀態，種子以 cyrb128 展開）。

/** 可序列化的亂數狀態。 */
export type RngState = readonly [number, number, number, number];

const KEY_SEPARATOR = '\u001f';

export class Rng {
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;
  private readonly key: string;

  /** 數字與其字串形式視為同一個種子（42 等同 '42'），方便從網址或輸入框帶入。 */
  constructor(seed: number | string) {
    this.key = String(seed);
    this.seedFrom(this.key);
  }

  /**
   * 分出獨立的子亂數流。
   * 只由「種子 + label」決定，不消耗也不受父流目前進度影響：
   * 增減某個模組的抽數，不會改變其他模組的結果。同一個 label 分兩次會得到相同的流。
   */
  fork(label: number | string): Rng {
    return new Rng(this.key + KEY_SEPARATOR + label);
  }

  /** 32 位元無號整數。 */
  nextU32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** [0, 1) */
  next(): number {
    return this.nextU32() / 4294967296;
  }

  /** [min, max) */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** 整數，兩端皆包含。 */
  int(min: number, max: number): number {
    if (!(max >= min)) throw new RangeError(`Rng.int 範圍錯誤：${min}..${max}`);
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** 機率 p 為真；p <= 0 必為假，p >= 1 必為真。固定消耗一次抽數。 */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** -1 或 1 */
  sign(): -1 | 1 {
    return this.nextU32() & 1 ? 1 : -1;
  }

  /** [0, 2π) */
  angle(): number {
    return this.next() * Math.PI * 2;
  }

  /** 均勻抽一個；空陣列回傳 undefined。 */
  pick<T>(items: readonly T[]): T | undefined {
    return items.length === 0 ? undefined : items[this.int(0, items.length - 1)];
  }

  /** 依權重抽索引。負數與 NaN 權重視為 0；沒有任何正權重時回傳 -1。 */
  weightedIndex(weights: ArrayLike<number>): number {
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i]!;
      if (w > 0) total += w;
    }
    if (total <= 0) return -1;
    let roll = this.next() * total;
    let last = -1;
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i]!;
      if (!(w > 0)) continue;
      last = i;
      roll -= w;
      if (roll < 0) return i;
    }
    return last; // 浮點誤差落到尾端時，取最後一個有效項目
  }

  /** 原地洗牌。 */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = items[i]!;
      items[i] = items[j]!;
      items[j] = tmp;
    }
    return items;
  }

  getState(): RngState {
    return [this.a, this.b, this.c, this.d];
  }

  setState(state: RngState): void {
    [this.a, this.b, this.c, this.d] = state;
  }

  private seedFrom(text: string): void {
    let h1 = 1779033703;
    let h2 = 3144134277;
    let h3 = 1013904242;
    let h4 = 2773480762;
    for (let i = 0; i < text.length; i++) {
      const k = text.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    this.a = (h1 ^ h2 ^ h3 ^ h4) | 0;
    this.b = (h2 ^ h1) | 0;
    this.c = (h3 ^ h1) | 0;
    this.d = (h4 ^ h1) | 0;
    for (let i = 0; i < 15; i++) this.nextU32(); // 讓相近種子充分擴散
  }
}
