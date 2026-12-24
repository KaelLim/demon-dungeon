import { describe, expect, it } from 'vitest';
import { Pool } from './pool';

interface Item { poolIndex: number; serial: number; hp: number }

function make(prewarm = 0) {
  let created = 0;
  const pool = new Pool<Item>(() => ({ poolIndex: -1, serial: created++, hp: 0 }), (i) => { i.hp = 10; }, prewarm);
  return { pool, created: () => created };
}
const actives = (p: Pool<Item>) => Array.from({ length: p.activeCount }, (_, i) => p.at(i));

describe('Pool', () => {
  it('歸還後重複使用同一物件，並在 acquire 時重置', () => {
    const { pool, created } = make();
    const a = pool.acquire();
    a.hp = 1;
    expect(pool.release(a)).toBe(true);
    const b = pool.acquire();
    expect(b).toBe(a);
    expect(b.hp).toBe(10);
    expect(created()).toBe(1);
  });

  it('prewarm 之後不再建立物件', () => {
    const { pool, created } = make(5);
    expect([pool.capacity, pool.activeCount]).toEqual([5, 0]);
    for (let i = 0; i < 5; i++) pool.acquire();
    expect(created()).toBe(5);
    pool.acquire();
    expect(created()).toBe(6);
  });

  it('忽略重複歸還與外來物件', () => {
    const { pool } = make();
    const a = pool.acquire();
    const b = pool.acquire();
    expect(pool.release(a)).toBe(true);
    expect(pool.release(a)).toBe(false);
    expect(pool.release({ poolIndex: 0, serial: 99, hp: 0 })).toBe(false);
    expect(actives(pool)).toEqual([b]);
  });

  it('大量隨機取還後，索引一致且使用中的物件不重複', () => {
    const { pool } = make();
    const live = new Set<Item>();
    let s = 1;
    for (let i = 0; i < 5000; i++) {
      s = (s * 48271) % 2147483647;
      if (s % 3 !== 0 || live.size === 0) live.add(pool.acquire());
      else {
        const victim = [...live][s % live.size]!;
        live.delete(victim);
        pool.release(victim);
      }
    }
    expect(new Set(actives(pool))).toEqual(live);
    expect(pool.activeCount).toBe(live.size);
    actives(pool).forEach((it, i) => expect(it.poolIndex).toBe(i));
  });

  it('releaseWhere 檢查每個物件恰好一次', () => {
    const { pool } = make();
    for (let i = 0; i < 10; i++) pool.acquire();
    const seen: number[] = [];
    expect(pool.releaseWhere((it) => { seen.push(it.serial); return it.serial % 2 === 0; })).toBe(5);
    expect(seen.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(actives(pool).every((it) => it.serial % 2 === 1)).toBe(true);
  });

  it('releaseAll 後全部可再用', () => {
    const { pool, created } = make();
    const a = pool.acquire();
    pool.acquire();
    pool.releaseAll();
    expect([pool.activeCount, pool.isActive(a)]).toEqual([0, false]);
    pool.acquire();
    expect(created()).toBe(2);
  });
});
