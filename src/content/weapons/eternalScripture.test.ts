import { expect, it } from 'vitest';
import { eternalScripture } from './eternalScripture';
import { bench } from './weaponTestKit';

it('永遠有 5 本，換新時位置連續', () => {
  const b = bench(eternalScripture, 1);
  b.run(1);
  let previous = b.live().map((a) => ({ x: a.x, y: a.y }));
  for (let i = 0; i < 600; i++) {
    b.run(1);
    const now = b.live().map((a) => ({ x: a.x, y: a.y }));
    expect(now).toHaveLength(5);
    // 每步移動約 130 × 4.8 / 60 = 10.4
    for (const p of now) expect(Math.min(...previous.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))).toBeLessThan(11);
    previous = now;
  }
});

it('路徑上的目標反覆受傷，同一本書間隔至少 0.4 秒', () => {
  const b = bench(eternalScripture, 1);
  const e = b.put(130, 0);
  const center = b.put(0, 0);
  b.run(239);
  // 每秒經過 4.8 / 2π × 5 ≈ 3.8 本
  expect(b.hitsOn(e).length).toBeGreaterThanOrEqual(14);
  expect(b.hitsOn(e).length).toBeLessThanOrEqual(17);
  expect(b.hitsOn(center)).toHaveLength(0);
  expect(b.hits.every((h) => h.amount === 32)).toBe(true);
});

it('數值加成：傷害、大小與半徑、轉速、數量有效；冷卻與持續時間刻意無效', () => {
  const b = bench(eternalScripture, 1, { might: 1, area: 1, projectileSpeed: 1, amount: 1, cooldown: -0.5, duration: 1 });
  b.run(1);
  const [a] = b.live();
  expect(b.live()).toHaveLength(6);
  expect([a!.damage, a!.shape.hh]).toEqual([64, 36]);
  expect(a!.angle).toBeCloseTo(9.6 / 60);
  expect(Math.hypot(a!.x, a!.y)).toBeCloseTo(260);
  b.run(500);
  expect(b.live()).toHaveLength(6);
});

it('角度逐步連續，不會在滿一圈時跳回：渲染直接內插 pangle 與 angle', () => {
  const b = bench(eternalScripture, 1);
  let max = 0;
  for (let i = 0; i < 600; i++) {
    b.run(1);
    for (const a of b.live()) max = Math.max(max, Math.abs(a.angle - a.pangle));
  }
  expect(max).toBeCloseTo(4.8 / 60, 6);
});

it('換新一批時沿用命中紀錄，正在接觸的目標不會提早再受傷', () => {
  const b = bench(eternalScripture, 1);
  for (let i = 0; i < 24; i++) b.put(Math.cos((i / 24) * Math.PI * 2) * 130, Math.sin((i / 24) * Math.PI * 2) * 130, 4);
  b.run(1200);
  const last = new Map<number, number>();
  const gaps: number[] = [];
  for (const h of b.hits) {
    const previous = last.get(h.uid);
    if (previous !== undefined) gaps.push(h.step - previous);
    last.set(h.uid, h.step);
  }
  expect(gaps.length).toBeGreaterThan(1000);
  // 5 本書輪流經過，相鄰兩本約隔 15.7 步
  expect(gaps.filter((g) => g < 10)).toEqual([]);
});
