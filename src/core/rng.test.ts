import { describe, expect, it } from 'vitest';
import { Rng } from './rng';

const take = (r: Rng, n: number) => Array.from({ length: n }, () => r.nextU32());

describe('Rng', () => {
  it('同種子得到相同序列，不同種子不同', () => {
    expect(take(new Rng(42), 100)).toEqual(take(new Rng(42), 100));
    expect(take(new Rng(42), 10)).toEqual(take(new Rng('42'), 10));
    expect(take(new Rng(42), 10)).not.toEqual(take(new Rng(43), 10));
  });

  it('鎖定輸出，演算法意外改動時會失敗', () => {
    expect(take(new Rng(12345), 4)).toMatchInlineSnapshot(`
      [
        3405009475,
        775900089,
        1136387997,
        717308514,
      ]
    `);
  });

  it('next 在 [0,1) 且大致均勻', () => {
    const r = new Rng('uniform');
    const buckets = new Array<number>(10).fill(0);
    for (let i = 0; i < 100_000; i++) {
      const v = r.next();
      expect(v >= 0 && v < 1).toBe(true);
      buckets[Math.floor(v * 10)]!++;
    }
    for (const n of buckets) expect(Math.abs(n - 10_000)).toBeLessThan(500);
  });

  it('int 兩端皆包含，範圍顛倒時拋錯', () => {
    const r = new Rng(1);
    const seen = new Set(Array.from({ length: 500 }, () => r.int(-1, 2)));
    expect([...seen].sort((a, b) => a - b)).toEqual([-1, 0, 1, 2]);
    expect(r.int(5, 5)).toBe(5);
    expect(() => r.int(2, 1)).toThrow(RangeError);
  });

  it('range / angle / sign / chance', () => {
    const r = new Rng(2);
    const signs = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = r.range(-5, 5);
      expect(v >= -5 && v < 5).toBe(true);
      const a = r.angle();
      expect(a >= 0 && a < Math.PI * 2).toBe(true);
      signs.add(r.sign());
      expect(r.chance(0)).toBe(false);
      expect(r.chance(1)).toBe(true);
    }
    expect(signs).toEqual(new Set([1, -1]));
  });

  it('子流不受父流進度影響，也不影響父流', () => {
    const a = new Rng(7);
    const b = new Rng(7);
    take(b, 50);
    expect(take(a.fork('enemy'), 10)).toEqual(take(b.fork('enemy'), 10));
    const c = new Rng(7);
    c.fork('x');
    expect(take(c, 5)).toEqual(take(new Rng(7), 5));
  });

  it('不同標籤、父流、巢狀子流互不相同', () => {
    const r = new Rng(7);
    const streams = [r, r.fork('a'), r.fork('b'), r.fork('a').fork('b'), r.fork('ab')].map((s) => take(s, 4).join());
    expect(new Set(streams).size).toBe(streams.length);
  });

  it('weightedIndex 依權重分布，略過無效權重', () => {
    const r = new Rng(3);
    const n = [0, 0, 0, 0, 0];
    for (let i = 0; i < 40_000; i++) n[r.weightedIndex([1, 0, 3, -5, NaN])]!++;
    expect([n[1], n[3], n[4]]).toEqual([0, 0, 0]);
    expect(n[2]! / n[0]!).toBeGreaterThan(2.8);
    expect(n[2]! / n[0]!).toBeLessThan(3.2);
    expect(r.weightedIndex([])).toBe(-1);
    expect(r.weightedIndex([0, -1])).toBe(-1);
  });

  it('pick 與 shuffle', () => {
    const r = new Rng(4);
    expect(r.pick([])).toBeUndefined();
    expect(['a', 'b']).toContain(r.pick(['a', 'b']));
    const src = Array.from({ length: 50 }, (_, i) => i);
    const out = r.shuffle([...src]);
    expect(out).not.toEqual(src);
    expect([...out].sort((x, y) => x - y)).toEqual(src);
  });

  it('狀態可存取還原', () => {
    const r = new Rng(5);
    take(r, 3);
    const s = r.getState();
    const next = take(r, 5);
    r.setState(s);
    expect(take(r, 5)).toEqual(next);
  });
});
