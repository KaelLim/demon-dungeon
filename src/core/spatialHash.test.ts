import { describe, expect, it } from 'vitest';
import { Rng } from './rng';
import { createShape, overlaps, setAabb, setCapsule, setCircle, setObb, setRing, setSector, type Shape } from './shapes';
import { SpatialHash } from './spatialHash';

const circle = (x: number, y: number, r: number) => setCircle(createShape(), x, y, r);
const sorted = (out: number[], n: number) => out.slice(0, n).sort((a, b) => a - b);

function randomShape(r: Rng, spread: number): Shape {
  const s = createShape();
  const x = r.range(-spread, spread);
  const y = r.range(-spread, spread);
  switch (r.int(0, 5)) {
    case 0: return setCircle(s, x, y, r.range(0, 40));
    case 1: return setAabb(s, x, y, r.range(0, 40), r.range(0, 40));
    case 2: return setObb(s, x, y, r.range(0, 40), r.range(0, 40), r.angle());
    case 3: return setCapsule(s, x, y, x + r.range(-200, 200), y + r.range(-200, 200), r.range(0, 10));
    case 4: return setSector(s, x, y, r.range(0, 100), r.angle(), r.angle());
    default: return setRing(s, x, y, r.range(0, 60), r.range(0, 120));
  }
}

describe('SpatialHash', () => {
  it('隨機情境與暴力法完全一致，且不重複（含跨格、負座標、雜湊碰撞、重複使用）', () => {
    const r = new Rng('hash');
    const hash = new SpatialHash(32, 16, 4); // 刻意用極少的桶與容量，逼出碰撞與成長
    const out: number[] = [];
    let total = 0;
    for (let round = 0; round < 20; round++) {
      hash.clear();
      const shapes = Array.from({ length: 200 }, () => randomShape(r, 400));
      shapes.forEach((s, i) => hash.insertShape(i, s, 1 << (i % 3)));
      expect(hash.size).toBe(200);
      for (let q = 0; q < 50; q++) {
        const query = randomShape(r, 400);
        const mask = r.int(1, 7);
        const expected = shapes.flatMap((s, i) => ((1 << (i % 3)) & mask && overlaps(s, query) ? [i] : []));
        const n = hash.queryShape(query, out, mask);
        expect(sorted(out, n)).toEqual(expected);
        total += n;
      }
    }
    expect(total).toBeGreaterThan(1000);
  });

  it('在格線上相切也查得到', () => {
    const hash = new SpatialHash(10);
    const out: number[] = [];
    hash.insertShape(1, circle(5, 5, 5));
    expect(hash.queryShape(circle(15, 5, 5), out)).toBe(1);
    expect(hash.queryShape(circle(-5, 5, 5), out)).toBe(1);
    expect(hash.queryShape(circle(15.001, 5, 5), out)).toBe(0);
    // 容差以內的縫隙剛好隔著格線
    hash.clear();
    for (let i = 0; i < 9; i++) hash.insertShape(i + 10, circle(500 + i * 50, 500, 1));
    hash.insertShape(1, circle(5, 5, 5 - 5e-7));
    for (const [x, y] of [[15, 5], [-5, 5], [5, 15], [5, -5]] as const) {
      expect(hash.queryShape(circle(x, y, 5), out), `${x},${y}`).toBe(1);
    }
  });

  it('零尺寸物件與零尺寸查詢', () => {
    const hash = new SpatialHash(10);
    const out: number[] = [];
    hash.insertShape(7, circle(-20, 30, 0));
    expect(hash.queryShape(circle(-20, 30, 0), out)).toBe(1);
    expect(out[0]).toBe(7);
    expect(hash.queryBounds(-20, 30, -20, 30, out)).toBe(1);
  });

  it('queryShape 是精確判定，queryBounds 只看包圍盒', () => {
    const hash = new SpatialHash(10);
    const out: number[] = [];
    hash.insertShape(1, circle(0, 0, 10));
    hash.insertBounds(2, -10, -10, 10, 10);
    const corner = circle(9.5, 9.5, 1);
    expect(sorted(out, hash.queryShape(corner, out))).toEqual([2]);
    expect(sorted(out, hash.queryBounds(8.5, 8.5, 10.5, 10.5, out))).toEqual([1, 2]);
  });

  it('超大物件與無限大查詢不會卡死，也不漏掉', () => {
    const hash = new SpatialHash(1);
    const out: number[] = [];
    hash.insertShape(1, circle(0, 0, 1e6));
    hash.insertBounds(2, -Infinity, -Infinity, Infinity, Infinity);
    for (let i = 3; i < 100; i++) hash.insertShape(i, circle(1e7 + i * 10, 0, 1));
    expect(sorted(out, hash.queryShape(circle(5000, 5000, 1), out))).toEqual([1, 2]);
    expect(hash.queryBounds(-Infinity, -Infinity, Infinity, Infinity, out)).toBe(99);
  });

  it('clear 後查不到舊資料；out 不會被截短', () => {
    const hash = new SpatialHash(10);
    const out: number[] = [];
    for (let i = 0; i < 5; i++) hash.insertShape(i, circle(0, 0, 1));
    expect(hash.queryShape(circle(0, 0, 1), out)).toBe(5);
    hash.clear();
    expect(hash.queryShape(circle(0, 0, 1), out)).toBe(0);
    expect([hash.size, out.length]).toEqual([0, 5]);
  });

  it('NaN 範圍與無效格子大小會拋錯', () => {
    const hash = new SpatialHash(10);
    expect(() => hash.insertShape(1, circle(NaN, 0, 1))).toThrow(RangeError);
    expect(() => hash.queryShape(circle(0, NaN, 1), [])).toThrow(RangeError);
    expect(hash.size).toBe(0);
    expect(() => new SpatialHash(0)).toThrow(RangeError);
    expect(() => new SpatialHash(NaN)).toThrow(RangeError);
  });
});
