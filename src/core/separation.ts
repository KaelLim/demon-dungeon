// 怪物軟性互推：算出每個圓的推開位移並當步套用。
//
// 每個圓只登記在中心所在的一格。每對由較大的一方負責搜尋（同大小時由排序在後者），
// 因此搜尋範圍只取決於自己的大小，少數大型怪物不會拖慢小怪。
// 所有位移都依同一時刻的位置計算、最後一起套用；逐一立即套用在擁擠時會劇烈抖動。

/** 格子邊長，接近一般怪物的直徑。 */
const CELL = 24;
/** 格數為 2 的次方並循環使用；相距整圈的格子會共用位置，但會被距離判定排除。 */
const SIZE = 128;
const WRAP = SIZE - 1;

/** 需要互推的物件。 */
export interface Pushable {
  x: number;
  y: number;
  readonly radius: number;
  /** 1 / 重量；0 為不可推動。 */
  readonly invMass: number;
  /** 輸出：本步被推開的位移。 */
  pushX: number;
  pushY: number;
}

export class Separation {
  private readonly starts = new Int32Array(SIZE * SIZE + 1);
  private cell = new Int32Array(0);
  private order = new Int32Array(0);
  // 依格子排序的連續資料
  private x = new Float64Array(0);
  private y = new Float64Array(0);
  private r = new Float64Array(0);
  private inv = new Float64Array(0);
  private pushX = new Float64Array(0);
  private pushY = new Float64Array(0);

  /**
   * 推開 items 前 n 個之間的重疊。
   * strength 為每次修正的重疊比例；maxPush 為每個物件的位移上限。
   */
  run(items: readonly Pushable[], n: number, strength: number, maxPush: number): void {
    this.sort(items, n);
    const { starts, x, y, r, inv, order, pushX, pushY } = this;
    for (let i = 0; i < n; i++) {
      const ri = r[i]!;
      const wi = inv[i]!;
      const range = ri * 2;
      const cx0 = Math.floor((x[i]! - range) / CELL);
      const cy0 = Math.floor((y[i]! - range) / CELL);
      const spanX = Math.min(Math.floor((x[i]! + range) / CELL) - cx0, WRAP);
      const spanY = Math.min(Math.floor((y[i]! + range) / CELL) - cy0, WRAP);
      for (let v = 0; v <= spanY; v++) {
        const row = ((cy0 + v) & WRAP) * SIZE;
        for (let u = 0; u <= spanX; u++) {
          const c = row + ((cx0 + u) & WRAP);
          const end = starts[c + 1]!;
          for (let j = starts[c]!; j < end; j++) {
            const rj = r[j]!;
            if (rj > ri || (rj === ri && j >= i)) continue;
            let dx = x[j]! - x[i]!;
            let dy = y[j]! - y[i]!;
            const reach = ri + rj;
            const d2 = dx * dx + dy * dy;
            if (d2 >= reach * reach) continue;
            const mass = wi + inv[j]!;
            if (mass === 0) continue;
            let d = Math.sqrt(d2);
            const push = ((reach - d) * strength) / mass;
            if (d < 1e-6) {
              // 完全重合時沒有方向可用，以序號決定
              dx = Math.cos(i);
              dy = Math.sin(i);
              d = 1;
            }
            const px = (dx / d) * push;
            const py = (dy / d) * push;
            pushX[i]! -= px * wi;
            pushY[i]! -= py * wi;
            pushX[j]! += px * inv[j]!;
            pushY[j]! += py * inv[j]!;
          }
        }
      }
    }
    for (let k = 0; k < n; k++) {
      const item = items[order[k]!]!;
      const dx = pushX[k]!;
      const dy = pushY[k]!;
      const len = Math.sqrt(dx * dx + dy * dy);
      const scale = len > maxPush ? maxPush / len : 1;
      item.x += item.pushX = dx * scale;
      item.y += item.pushY = dy * scale;
    }
  }

  /** 計數排序：同一格的資料排在一起。 */
  private sort(items: readonly Pushable[], n: number): void {
    if (this.x.length < n) this.grow(n);
    const { starts, cell, order, x, y, r, inv } = this;
    starts.fill(0);
    for (let i = 0; i < n; i++) {
      const p = items[i]!;
      const c = (Math.floor(p.y / CELL) & WRAP) * SIZE + (Math.floor(p.x / CELL) & WRAP);
      cell[i] = c;
      starts[c]!++;
    }
    let sum = 0;
    for (let c = 0; c < starts.length; c++) {
      sum += starts[c]!;
      starts[c] = sum;
    }
    for (let i = n - 1; i >= 0; i--) {
      const k = --starts[cell[i]!]!;
      const p = items[i]!;
      order[k] = i;
      x[k] = p.x;
      y[k] = p.y;
      r[k] = p.radius;
      inv[k] = p.invMass;
      this.pushX[k] = this.pushY[k] = 0;
    }
  }

  private grow(n: number): void {
    const size = Math.max(256, n, this.x.length * 2);
    this.cell = new Int32Array(size);
    this.order = new Int32Array(size);
    this.x = new Float64Array(size);
    this.y = new Float64Array(size);
    this.r = new Float64Array(size);
    this.inv = new Float64Array(size);
    this.pushX = new Float64Array(size);
    this.pushY = new Float64Array(size);
  }
}
