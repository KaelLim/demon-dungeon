// 對抗性驗證：退化座標（整數格點、45 度倍數、共用錨點）與極薄形狀。
// 對照組不重用 overlaps：以最佳化尋找「同時離兩個形狀最近的點」，兩種誤判方向都抓得到。
import { expect, it } from 'vitest';
import { Rng } from './rng';
import { createShape, distanceToPoint, overlaps, setAabb, setCapsule, setCircle, setObb, setRing, setSector, type Shape } from './shapes';

function degenerate(r: Rng): Shape {
  const s = createShape();
  const x = r.int(-3, 3);
  const y = r.int(-3, 3);
  const size = (): number => r.pick([0, 0.05, 1, 2, 3])!;
  const angle = (r.int(-8, 8) * Math.PI) / 4 + (r.chance(0.3) ? r.range(-1, 1) : 0);
  switch (r.int(0, 5)) {
    case 0: return setCircle(s, x, y, size());
    case 1: return setAabb(s, x, y, size(), size());
    case 2: return setObb(s, x, y, size(), size(), angle);
    case 3: return setCapsule(s, x, y, r.int(-3, 3), r.int(-3, 3), size());
    case 4: return setSector(s, x, y, size(), angle, r.pick([0, 0.05, 0.5, 1, 1.5, 1.95, 2])! * Math.PI);
    default: return setRing(s, x, y, size(), size());
  }
}

/** 兩形狀的近似間隙：最小化 max(到 a 的距離, 到 b 的距離)。加上小比例的總和，避免卡在稜線。 */
function gap(a: Shape, b: Shape): number {
  const f = (x: number, y: number): number => {
    const da = distanceToPoint(a, x, y);
    const db = distanceToPoint(b, x, y);
    return Math.max(da, db) + 1e-3 * (da + db);
  };
  const seeds: [number, number, number][] = [];
  for (let x = -7; x <= 7; x += 0.5) for (let y = -7; y <= 7; y += 0.5) seeds.push([f(x, y), x, y]);
  seeds.sort((p, q) => p[0] - q[0]);
  let best = Infinity;
  for (const seed of seeds.slice(0, 40)) {
    let [v, x, y] = seed;
    for (let h = 0.5, round = 0; h > 1e-7 && v > 0 && round < 400; round++) {
      let improved = false;
      for (let d = 0; d < 16 && !improved; d++) {
        const nx = x + Math.cos((d * Math.PI) / 8) * h;
        const ny = y + Math.sin((d * Math.PI) / 8) * h;
        const nv = f(nx, ny);
        if (nv >= v) continue;
        [v, x, y] = [nv, nx, ny];
        improved = true;
      }
      if (!improved) h /= 2;
    }
    best = Math.min(best, v);
    if (best < 1e-6) break;
  }
  return best;
}

it('重疊判定與最佳化求得的間隙一致', () => {
  const r = new Rng('adversarial');
  const seen = [0, 0];
  for (let i = 0; i < 1500; i++) {
    const a = degenerate(r);
    const b = degenerate(r);
    const g = gap(a, b);
    const hit = overlaps(a, b);
    seen[hit ? 1 : 0]!++;
    if (hit) expect(g, JSON.stringify([a, b])).toBeLessThan(1e-3);
    else expect(g, JSON.stringify([a, b])).toBeGreaterThan(1e-6);
  }
  expect(Math.min(...seen)).toBeGreaterThan(200); // 兩種結果都要有足夠樣本
}, 30_000);
