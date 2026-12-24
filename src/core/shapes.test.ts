import { describe, expect, it } from 'vitest';
import { TAU, wrapAngle } from './math';
import { Rng } from './rng';
import {
  ShapeKind, boundsOverlap, computeBounds, containsPoint, copyShape, createBounds, createShape, distanceToPoint,
  maxDistanceToPoint, overlaps, setAabb, setCapsule, setCircle, setObb, setRing, setSector, setShapeAngle,
  type Shape,
} from './shapes';

const PI = Math.PI;
const circle = (x: number, y: number, r: number) => setCircle(createShape(), x, y, r);
const aabb = (x: number, y: number, hw: number, hh: number) => setAabb(createShape(), x, y, hw, hh);
const obb = (x: number, y: number, hw: number, hh: number, a: number) => setObb(createShape(), x, y, hw, hh, a);
const capsule = (x1: number, y1: number, x2: number, y2: number, r: number) =>
  setCapsule(createShape(), x1, y1, x2, y2, r);
const sector = (x: number, y: number, r: number, a: number, arc: number) => setSector(createShape(), x, y, r, a, arc);
const ring = (x: number, y: number, i: number, o: number) => setRing(createShape(), x, y, i, o);

const GAP = 0.001;
const S2 = Math.SQRT2;

/** 每列：名稱、固定形狀、依間隙 g 產生的另一個形狀。g = 0 恰好相切，g > 0 分離，g < 0 重疊。 */
const tangent: [string, Shape, (g: number) => Shape][] = [
  ['圓-圓', circle(0, 0, 2), (g) => circle(5 + g, 0, 3)],
  ['圓-AABB 邊', circle(0, 0, 2), (g) => aabb(5 + g, 1, 3, 4)],
  ['圓-AABB 角', circle(0, 0, 5), (g) => aabb(3 + 1 + g * 0.6, 4 + 1 + g * 0.8, 1, 1)],
  ['圓-OBB 尖角', circle(0, 0, 2), (g) => obb(2 + S2 + g, 0, 1, 1, PI / 4)],
  ['圓-膠囊側面', circle(0, 0, 2), (g) => capsule(-5, 3 + g, 5, 3 + g, 1)],
  ['圓-膠囊端點', circle(0, 0, 2), (g) => capsule(3 + g, 0, 9, 0, 1)],
  ['圓-扇形弧', circle(0, 0, 2), (g) => sector(7 + g, 0, 5, PI, PI / 2)],
  ['圓-扇形直邊', circle(0, 0, 2), (g) => sector(-3, 2 + g, 9, PI / 4, PI / 2)],
  ['圓-扇形頂點（背面）', circle(0, 0, 2), (g) => sector(2 + g, 0, 5, 0, PI / 2)],
  ['圓-環外側', circle(0, 0, 2), (g) => ring(7 + g, 0, 3, 5)],
  ['圓-環內側', circle(0, 0, 2), (g) => ring(0, 0, 2 + g, 5)],
  ['AABB-AABB 邊', aabb(0, 0, 1, 2), (g) => aabb(4 + g, 1, 3, 1)],
  ['AABB-AABB 角', aabb(0, 0, 1, 2), (g) => aabb(4 + g, 3 + g, 3, 1)],
  ['AABB-OBB 尖角', aabb(0, 0, 1, 2), (g) => obb(1 + S2 + g, 0, 1, 1, PI / 4)],
  ['AABB-膠囊端點', aabb(0, 0, 1, 2), (g) => capsule(2 + g, 0, 9, 3, 1)],
  ['AABB 角-膠囊側面', aabb(0, 0, 1, 1), (g) => capsule(-1 + S2 / 2 + g, 3 + S2 / 2 + g, 3 + S2 / 2 + g, -1 + S2 / 2 + g, 1)],
  ['AABB-扇形弧', aabb(0, 0, 1, 2), (g) => sector(6 + g, 0, 5, PI, PI / 2)],
  ['AABB-扇形直邊', aabb(0, 0, 1, 2), (g) => sector(-3, 2 + g, 9, PI / 4, PI / 2)],
  ['AABB-環外側', aabb(0, 0, 1, 2), (g) => ring(6 + g, 0, 3, 5)],
  ['AABB-環內側', aabb(0, 0, 3, 4), (g) => ring(0, 0, 5 + g, 9)],
  ['OBB-OBB 平行', obb(0, 0, 1, 2, 0.7), (g) => obb((3 + g) * Math.cos(0.7), (3 + g) * Math.sin(0.7), 2, 1, 0.7)],
  ['OBB-膠囊', obb(0, 0, 1, 1, PI / 4), (g) => capsule(S2 + 1 + g, -4, S2 + 1 + g, 4, 1)],
  ['OBB-扇形弧', obb(0, 0, 1, 1, PI / 4), (g) => sector(S2 + 5 + g, 0, 5, PI, 1)],
  ['OBB-環外側', obb(0, 0, 1, 1, PI / 4), (g) => ring(S2 + 5 + g, 0, 4, 5)],
  ['膠囊-膠囊 平行', capsule(0, 0, 5, 0, 1), (g) => capsule(2, 3 + g, 9, 3 + g, 2)],
  ['膠囊-膠囊 端對端', capsule(0, 0, 5, 0, 1), (g) => capsule(8 + g, 0, 12, 0, 2)],
  ['膠囊-扇形弧', capsule(0, -5, 0, 5, 1), (g) => sector(6 + g, 0, 5, PI, 1)],
  ['膠囊-扇形直邊', capsule(0, 0, 5, 0, 1), (g) => sector(0, 1 + g, 5, PI / 4, PI / 2)],
  ['膠囊-環外側', capsule(0, -5, 0, 5, 1), (g) => ring(6 + g, 0, 4, 5)],
  ['膠囊-環內側', capsule(-2, 0, 2, 0, 1), (g) => ring(0, 0, 3 + g, 5)],
  ['扇形-扇形 弧對弧', sector(0, 0, 3, 0, 1), (g) => sector(5 + g, 0, 2, PI, 1)],
  ['扇形-扇形 直邊', sector(0, 0, 3, PI / 4, PI / 2), (g) => sector(0, -g, 3, -PI / 4, PI / 2)],
  ['扇形-環外側', sector(0, 0, 3, 0, 1), (g) => ring(8 + g, 0, 4, 5)],
  ['扇形-環內側', sector(0, 0, 3, 0, 1), (g) => ring(0, 0, 3 + g, 5)],
  ['環-環 外側', ring(0, 0, 1, 2), (g) => ring(5 + g, 0, 1, 3)],
  ['環-環 內側', ring(0, 0, 1, 2), (g) => ring(1, 0, 3 + g, 5)],
];

describe('相切與間隙', () => {
  it.each(tangent)('%s', (_name, a, make) => {
    for (const [g, want] of [[0, true], [-GAP, true], [GAP, false]] as const) {
      expect(overlaps(a, make(g)), `間隙 ${g}`).toBe(want);
      expect(overlaps(make(g), a), `對調，間隙 ${g}`).toBe(want);
    }
  });

  it('上表涵蓋全部 21 種組合', () => {
    const pairs = new Set(tangent.map(([, a, m]) => [a.kind, m(0).kind].sort((x, y) => x - y).join()));
    expect(pairs.size).toBe(21);
  });
});

describe('完全包含', () => {
  const big = [
    circle(0, 0, 50), aabb(0, 0, 50, 50), obb(0, 0, 50, 50, 0.6), capsule(-20, 0, 20, 0, 40),
    sector(-20, 0, 90, 0, 2), ring(0, -50, 20, 90),
  ];
  const small = [
    circle(0, 0, 1), aabb(0, 0, 1, 1), obb(0, 0, 1, 1, 0.3), capsule(-1, 0, 1, 1, 0.5),
    sector(0, 0, 1, 2, 1), ring(0, 0, 0.5, 1),
  ];
  it('小形狀在大形狀內部（不碰邊界）一律重疊', () => {
    for (const b of big) for (const s of small) {
      expect(overlaps(b, s), `${b.kind}-${s.kind}`).toBe(true);
      expect(overlaps(s, b), `${s.kind}-${b.kind}`).toBe(true);
    }
  });

  it('任何形狀落在環的空洞內都不重疊', () => {
    for (const s of small) expect(overlaps(ring(0, 0, 10, 20), s), `${s.kind}`).toBe(false);
  });

  it('任何形狀落在扇形的缺口內都不重疊', () => {
    // 缺口朝 +x，寬 90 度
    for (const s of small) expect(overlaps(sector(-10, 0, 50, PI, TAU - PI / 2), s), `${s.kind}`).toBe(false);
  });
});

describe('零尺寸', () => {
  const points = [
    circle(3, 4, 0), aabb(3, 4, 0, 0), obb(3, 4, 0, 0, 1), capsule(3, 4, 3, 4, 0), sector(3, 4, 0, 1, 1), ring(3, 4, 0, 0),
  ];
  it('退化成點時，彼此重合即重疊，錯開即不重疊', () => {
    for (const a of points) for (const b of points) {
      expect(overlaps(a, b), `${a.kind}-${b.kind}`).toBe(true);
      const moved = copyShape(createShape(), b);
      moved.x += GAP;
      expect(overlaps(a, moved), `${a.kind}-${b.kind} 錯開`).toBe(false);
    }
  });

  it('點與有面積的形狀', () => {
    for (const p of points) {
      expect(overlaps(p, circle(3, 5, 1)), `${p.kind}`).toBe(true);
      expect(overlaps(p, circle(3, 6, 1)), `${p.kind}`).toBe(false);
      expect(overlaps(p, sector(0, 0, 5, Math.atan2(4, 3), 0.1)), `${p.kind}`).toBe(true);
      expect(overlaps(p, sector(0, 0, 5, 0, 0.1)), `${p.kind}`).toBe(false);
    }
  });

  it('張角 0 的扇形是線段，內外徑相同的環是圓周，負尺寸以 0 計', () => {
    expect(overlaps(sector(0, 0, 10, 0, 0), circle(5, 1, 1))).toBe(true);
    expect(overlaps(sector(0, 0, 10, 0, 0), circle(5, 1 + GAP, 1))).toBe(false);
    expect(overlaps(ring(0, 0, 5, 5), circle(5, 0, 0))).toBe(true);
    expect(overlaps(ring(0, 0, 5, 5), circle(4.99, 0, 0))).toBe(false);
    expect(circle(0, 0, -5).r).toBe(0);
    expect([ring(0, 0, 9, 4).inner, ring(0, 0, 9, 4).r]).toEqual([4, 9]);
  });
});

describe('扇形', () => {
  it('朝左的扇形跨越 ±π', () => {
    for (const a of [PI, -PI, 3 * PI, PI - 0.1, -PI + 0.1]) {
      const s = sector(0, 0, 10, a, PI / 2);
      expect(overlaps(s, circle(-5, 1, 0.5)), `${a} 上`).toBe(true);
      expect(overlaps(s, circle(-5, -1, 0.5)), `${a} 下`).toBe(true);
      expect(overlaps(s, circle(5, 0, 0.5)), `${a} 右`).toBe(false);
      expect(overlaps(s, circle(0, 6, 0.5)), `${a} 正上`).toBe(false);
    }
  });

  it('大於半圓的扇形只留缺口', () => {
    const s = sector(0, 0, 10, 0, 1.5 * PI); // 缺口朝左 90 度
    expect(containsPoint(s, 0, 9)).toBe(true);
    expect(containsPoint(s, -5, 5.1)).toBe(true);
    expect(containsPoint(s, -5, 4.9)).toBe(false);
    expect(overlaps(s, circle(-5, 0, 3.5))).toBe(false);
    expect(overlaps(s, circle(-5, 0, 3.6))).toBe(true);
  });

  it('張角 2π 以上等同圓盤', () => {
    const s = sector(0, 0, 10, 0.3, 99);
    for (let i = 0; i < 16; i++) expect(containsPoint(s, 9.9 * Math.cos(i), 9.9 * Math.sin(i))).toBe(true);
    expect(overlaps(s, aabb(-12, 0, 2, 1))).toBe(true);
    expect(overlaps(s, aabb(-12 - GAP, 0, 2, 1))).toBe(false);
  });

  it('兩個大扇形只有弧相交時也判定得到', () => {
    const a = sector(0, 0, 5, PI / 2, 0.8);
    const b = sector(6, 0, 5, PI / 2 + 0.3, 0.8);
    // 兩圓交於 (3, 4)：a 的張角不含該點，因此不重疊；加大張角後才重疊
    expect(overlaps(a, b)).toBe(false);
    expect(overlaps(sector(0, 0, 5, Math.atan2(4, 3), 0.02), sector(6, 0, 5, Math.atan2(4, -3), 0.02))).toBe(true);
  });
});

describe('旋轉與掃掠', () => {
  it('OBB 轉 90 度等同寬高對調', () => {
    expect(overlaps(obb(0, 0, 5, 1, 0), circle(0, 4, 0.5))).toBe(false);
    expect(overlaps(obb(0, 0, 5, 1, PI / 2), circle(0, 4, 0.5))).toBe(true);
  });

  it('包圍盒重疊但分離軸分開的 OBB', () => {
    const a = obb(0, 0, 10, 0.5, PI / 4);
    const b = obb(3, -3, 10, 0.5, PI / 4);
    expect(boundsOverlap(computeBounds(a, createBounds()), computeBounds(b, createBounds()))).toBe(true);
    expect(overlaps(a, b)).toBe(false);
  });

  it('掃掠膠囊不會穿過薄目標', () => {
    for (const t of [circle(500, 0, 1), aabb(500, 0, 0.1, 5), obb(500, 0, 0.1, 5, 0.4), ring(500, 0, 3, 3.1)]) {
      expect(overlaps(capsule(0, 0, 1000, 0, 0.5), t), `${t.kind}`).toBe(true);
    }
  });

  it('setShapeAngle 更新方向，對沒有角度的形狀拋錯', () => {
    const s = sector(0, 0, 10, 0, 1);
    setShapeAngle(s, PI / 2);
    expect([containsPoint(s, 0, 5), containsPoint(s, 5, 0)]).toEqual([true, false]);
    expect(() => setShapeAngle(aabb(0, 0, 1, 1), 1)).toThrow(TypeError);
    expect(() => setShapeAngle(circle(0, 0, 1), 1)).toThrow(TypeError);
  });

  it('同一個物件切換種類後不殘留前一種形狀的影響', () => {
    const s = obb(0, 0, 5, 1, 0.7);
    setAabb(s, 0, 0, 5, 1);
    expect([containsPoint(s, 4.9, 0.9), containsPoint(s, 3, 3)]).toEqual([true, false]);
    setCapsule(s, 0, 0, 0, 0, 1);
    expect(containsPoint(s, 4, 0)).toBe(false);
  });
});

// ---- 隨機驗證：以獨立寫法（atan2 等）的包含判定當作對照 ----

function inside(s: Shape, px: number, py: number): boolean {
  const x = px - s.x;
  const y = py - s.y;
  const d = Math.hypot(x, y);
  switch (s.kind) {
    case ShapeKind.Circle: return d <= s.r;
    case ShapeKind.Ring: return d >= s.inner && d <= s.r;
    case ShapeKind.Sector: return d <= s.r && Math.abs(wrapAngle(Math.atan2(y, x) - s.angle)) <= s.halfAngle;
    case ShapeKind.Capsule: {
      const l = Math.hypot(s.dx, s.dy);
      const t = l > 0 ? (x * s.dx + y * s.dy) / l : 0;
      if (t <= 0) return d <= s.r;
      if (t >= l) return Math.hypot(x - s.dx, y - s.dy) <= s.r;
      return Math.sqrt(Math.max(0, d * d - t * t)) <= s.r;
    }
    default: {
      const a = Math.atan2(y, x) - s.angle;
      return Math.abs(d * Math.cos(a)) <= s.hw && Math.abs(d * Math.sin(a)) <= s.hh;
    }
  }
}

function randomShape(r: Rng, kind: number): Shape {
  const x = r.range(-4, 4);
  const y = r.range(-4, 4);
  switch (kind) {
    case 0: return circle(x, y, r.range(0.2, 3));
    case 1: return aabb(x, y, r.range(0.2, 3), r.range(0.2, 3));
    case 2: return obb(x, y, r.range(0.2, 3), r.range(0.2, 3), r.range(-7, 7));
    case 3: return capsule(x, y, r.range(-4, 4), r.range(-4, 4), r.range(0.2, 1));
    case 4: return sector(x, y, r.range(0.5, 5), r.range(-7, 7), r.range(0.2, TAU));
    default: {
      const inner = r.range(0.2, 4);
      return ring(x, y, inner, inner + r.range(0.2, 2));
    }
  }
}

/** 在兩者包圍盒的交集內撒 n×n 個點，找同時在兩個形狀內的點。 */
function commonPoint(a: Shape, b: Shape, n: number): boolean {
  const p = computeBounds(a, createBounds());
  const q = computeBounds(b, createBounds());
  const x0 = Math.max(p.minX, q.minX);
  const y0 = Math.max(p.minY, q.minY);
  const w = Math.min(p.maxX, q.maxX) - x0;
  const h = Math.min(p.maxY, q.maxY) - y0;
  if (w < 0 || h < 0) return false;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = x0 + (w * (i + 0.5)) / n;
    const y = y0 + (h * (j + 0.5)) / n;
    if (inside(a, x, y) && inside(b, x, y)) return true;
  }
  return false;
}

describe('隨機驗證', () => {
  const pairs: [number, number][] = [];
  for (let i = 0; i < 6; i++) for (let j = i; j < 6; j++) pairs.push([i, j]);

  it.each(pairs)('種類 %i-%i 與撒點法一致', (ka, kb) => {
    const r = new Rng(`pair-${ka}-${kb}`);
    let hit = 0;
    let miss = 0;
    let thin = 0;
    for (let i = 0; i < 400; i++) {
      const a = randomShape(r, ka);
      const b = randomShape(r, kb);
      const got = overlaps(a, b);
      expect(overlaps(b, a)).toBe(got);
      const found = commonPoint(a, b, 24) || (got && commonPoint(a, b, 300));
      if (found) expect(got, JSON.stringify([a, b])).toBe(true);
      if (got && !found) thin++; // 交集比取樣間距還薄，只容許極少數
      if (got) hit++;
      else miss++;
    }
    expect(thin).toBeLessThanOrEqual(3);
    expect(hit).toBeGreaterThan(20);
    expect(miss).toBeGreaterThan(20);
  });

  it('點距離：包含判定、最近與最遠距離、包圍盒都與取樣結果相符', () => {
    const r = new Rng('dist');
    for (let i = 0; i < 600; i++) {
      const s = randomShape(r, i % 6);
      const px = r.range(-8, 8);
      const py = r.range(-8, 8);
      expect(containsPoint(s, px, py)).toBe(inside(s, px, py));
      const b = computeBounds(s, createBounds());
      const n = 150;
      let min = Infinity;
      let max = 0;
      const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      // 刻意取比包圍盒大的範圍，包圍盒算太小時才抓得到
      const x0 = b.minX - 0.5;
      const y0 = b.minY - 0.5;
      const w = b.maxX - b.minX + 1;
      const h = b.maxY - b.minY + 1;
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n; v++) {
        const x = x0 + (w * u) / n;
        const y = y0 + (h * v) / n;
        if (!inside(s, x, y)) continue;
        const d = Math.hypot(x - px, y - py);
        min = Math.min(min, d);
        max = Math.max(max, d);
        box.minX = Math.min(box.minX, x);
        box.minY = Math.min(box.minY, y);
        box.maxX = Math.max(box.maxX, x);
        box.maxY = Math.max(box.maxY, y);
      }
      const tol = 0.6; // 細長尖角的取樣誤差
      const label = JSON.stringify([s, px, py]);
      expect(distanceToPoint(s, px, py), label).toBeLessThanOrEqual(min + 1e-9);
      expect(distanceToPoint(s, px, py), label).toBeGreaterThan(min - tol);
      expect(maxDistanceToPoint(s, px, py), label).toBeGreaterThanOrEqual(max - 1e-9);
      expect(maxDistanceToPoint(s, px, py), label).toBeLessThan(max + tol);
      for (const k of ['minX', 'minY'] as const) {
        expect(b[k], label).toBeLessThanOrEqual(box[k] + 1e-9);
        expect(b[k], label).toBeGreaterThan(box[k] - tol);
      }
      for (const k of ['maxX', 'maxY'] as const) {
        expect(b[k], label).toBeGreaterThanOrEqual(box[k] - 1e-9);
        expect(b[k], label).toBeLessThan(box[k] + tol);
      }
    }
  });

  it('整體平移（遠離原點）與旋轉後結果不變', () => {
    const r = new Rng('invariance');
    const spin = (s: Shape, a: number): Shape => {
      const c = Math.cos(a);
      const n = Math.sin(a);
      const o = copyShape(createShape(), s);
      o.x = s.x * c - s.y * n;
      o.y = s.x * n + s.y * c;
      if (s.kind === ShapeKind.Aabb || s.kind === ShapeKind.Obb) return setObb(o, o.x, o.y, s.hw, s.hh, s.angle + a);
      if (s.kind === ShapeKind.Sector) return setShapeAngle(o, s.angle + a);
      o.dx = s.dx * c - s.dy * n;
      o.dy = s.dx * n + s.dy * c;
      return o;
    };
    for (let i = 0; i < 5000; i++) {
      const a = randomShape(r, r.int(0, 5));
      const b = randomShape(r, r.int(0, 5));
      const want = overlaps(a, b);
      const angle = r.range(-10, 10);
      expect(overlaps(spin(a, angle), spin(b, angle))).toBe(want);
      a.x += 1e5; b.x += 1e5; a.y -= 1e5; b.y -= 1e5;
      expect(overlaps(a, b)).toBe(want);
    }
  });
});

describe('包圍盒', () => {
  it('扇形只在弧跨過座標軸時延伸到半徑', () => {
    const b = computeBounds(sector(10, 20, 10, PI, PI / 2), createBounds());
    expect(b.minX).toBeCloseTo(0, 9);
    expect(b.maxX).toBeCloseTo(10, 9);
    expect(b.minY).toBeCloseTo(20 - 10 / S2, 9);
    expect(b.maxY).toBeCloseTo(20 + 10 / S2, 9);
  });

  it('旋轉的 OBB 與反向膠囊', () => {
    const b = computeBounds(obb(0, 0, 1, 1, PI / 4), createBounds());
    expect(b.maxX).toBeCloseTo(S2, 12);
    expect(computeBounds(capsule(5, 5, -1, 2, 1), createBounds())).toEqual({ minX: -2, minY: 1, maxX: 6, maxY: 6 });
  });
});
