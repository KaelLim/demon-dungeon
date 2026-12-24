import { describe, expect, it } from 'vitest';
import {
  TAU, angleDelta, approach, clamp, lerp, lerpAngle, vadd, vaddScaled, vangle, vcopy, vcross, vdistance,
  vdistanceSq, vdot, vec2, vfromAngle, vlength, vlengthSq, vlerp, vlimit, vnormalize, vrotate, vscale, vset,
  vsub, wrapAngle,
} from './math';

describe('純量', () => {
  it('clamp / lerp / approach', () => {
    expect([clamp(-1, 0, 5), clamp(9, 0, 5), clamp(3, 0, 5)]).toEqual([0, 5, 3]);
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect([approach(0, 10, 3), approach(9, 10, 3), approach(0, -10, 3), approach(5, 5, 3)]).toEqual([3, 10, -3, 5]);
  });

  it('wrapAngle 收斂到 [-π, π)，邊界也不越界', () => {
    expect(wrapAngle(Math.PI)).toBe(-Math.PI);
    expect(wrapAngle(-Math.PI)).toBe(-Math.PI);
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(TAU * 5 + 1)).toBeCloseTo(1, 10);
    for (const a of [-Math.PI - 1e-16, -Math.PI - 1e-15, Math.PI - 1e-16, -1e-17, 1000.123, -1000.123]) {
      expect(wrapAngle(a)).toBeGreaterThanOrEqual(-Math.PI);
      expect(wrapAngle(a)).toBeLessThan(Math.PI);
    }
  });

  it('角度差與內插走最短路徑，跨越 ±π', () => {
    expect(angleDelta(3, -3)).toBeCloseTo(TAU - 6, 10);
    expect(angleDelta(-3, 3)).toBeCloseTo(6 - TAU, 10);
    expect(Math.abs(lerpAngle(3, -3, 0.5))).toBeCloseTo(Math.PI, 10);
  });
});

describe('Vec2', () => {
  it('基本運算', () => {
    const a = vec2(3, 4);
    const b = vec2(1, -2);
    const o = vec2();
    expect({ ...vadd(o, a, b) }).toEqual({ x: 4, y: 2 });
    expect({ ...vsub(o, a, b) }).toEqual({ x: 2, y: 6 });
    expect({ ...vscale(o, a, 2) }).toEqual({ x: 6, y: 8 });
    expect({ ...vaddScaled(o, a, b, 2) }).toEqual({ x: 5, y: 0 });
    expect({ ...vlerp(o, a, b, 0.5) }).toEqual({ x: 2, y: 1 });
    expect({ ...vcopy(o, a) }).toEqual({ x: 3, y: 4 });
    expect([vdot(a, b), vcross(a, b), vlength(a), vlengthSq(a)]).toEqual([-5, -10, 5, 25]);
    expect([vdistanceSq(a, b), vdistance(vec2(0, 0), a)]).toEqual([40, 5]);
  });

  it('寫入並回傳同一個 out，且 out 可與輸入相同', () => {
    const a = vec2(1, 0);
    expect(vrotate(a, a, Math.PI / 2)).toBe(a);
    expect(a.x).toBeCloseTo(0, 12);
    expect(a.y).toBeCloseTo(1, 12);
    vset(a, 3, 4);
    vadd(a, a, a);
    expect(a).toEqual({ x: 6, y: 8 });
    vnormalize(a, a);
    expect(a.x).toBeCloseTo(0.6, 12);
    expect(a.y).toBeCloseTo(0.8, 12);
  });

  it('零向量單位化不產生 NaN', () => {
    expect(vnormalize(vec2(), vec2(0, 0))).toEqual({ x: 0, y: 0 });
    expect(vlimit(vec2(), vec2(0, 0), 0)).toEqual({ x: 0, y: 0 });
  });

  it('limit 只縮短超過的長度', () => {
    expect(vlimit(vec2(), vec2(3, 4), 10)).toEqual({ x: 3, y: 4 });
    expect(vlength(vlimit(vec2(), vec2(30, 40), 5))).toBeCloseTo(5, 12);
  });

  it('角度與向量互轉', () => {
    expect(vangle(vfromAngle(vec2(), 2.5, 7))).toBeCloseTo(2.5, 12);
    expect(vlength(vfromAngle(vec2(), 2.5, 7))).toBeCloseTo(7, 12);
  });
});
