// 純量與 Vec2 運算。
// 所有回傳向量的函式都寫入呼叫端提供的 out（並回傳 out），不配置物件；out 可以和輸入是同一個物件。

export interface Vec2 {
  x: number;
  y: number;
}

export const TAU = Math.PI * 2;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 讓 v 朝 target 移動最多 maxDelta，不會超過。 */
export function approach(v: number, target: number, maxDelta: number): number {
  return v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target);
}

/** 正規化角度到 [-π, π)。 */
export function wrapAngle(a: number): number {
  const r = a - TAU * Math.floor((a + Math.PI) / TAU);
  return r >= Math.PI ? r - TAU : r;
}

/** 從 from 轉到 to 的最短有號角度，範圍 [-π, π)。 */
export function angleDelta(from: number, to: number): number {
  return wrapAngle(to - from);
}

/** 沿最短路徑內插角度。 */
export function lerpAngle(from: number, to: number, t: number): number {
  return wrapAngle(from + angleDelta(from, to) * t);
}

/** 建立向量。會配置物件，只在初始化時使用。 */
export function vec2(x = 0, y = 0): Vec2 {
  return { x, y };
}

export function vset(out: Vec2, x: number, y: number): Vec2 {
  out.x = x;
  out.y = y;
  return out;
}

export function vcopy(out: Vec2, a: Readonly<Vec2>): Vec2 {
  return vset(out, a.x, a.y);
}

export function vadd(out: Vec2, a: Readonly<Vec2>, b: Readonly<Vec2>): Vec2 {
  return vset(out, a.x + b.x, a.y + b.y);
}

export function vsub(out: Vec2, a: Readonly<Vec2>, b: Readonly<Vec2>): Vec2 {
  return vset(out, a.x - b.x, a.y - b.y);
}

export function vscale(out: Vec2, a: Readonly<Vec2>, s: number): Vec2 {
  return vset(out, a.x * s, a.y * s);
}

/** out = a + b * s */
export function vaddScaled(out: Vec2, a: Readonly<Vec2>, b: Readonly<Vec2>, s: number): Vec2 {
  return vset(out, a.x + b.x * s, a.y + b.y * s);
}

export function vlerp(out: Vec2, a: Readonly<Vec2>, b: Readonly<Vec2>, t: number): Vec2 {
  return vset(out, lerp(a.x, b.x, t), lerp(a.y, b.y, t));
}

export function vdot(a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  return a.x * b.x + a.y * b.y;
}

export function vcross(a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  return a.x * b.y - a.y * b.x;
}

export function vlengthSq(a: Readonly<Vec2>): number {
  return a.x * a.x + a.y * a.y;
}

export function vlength(a: Readonly<Vec2>): number {
  return Math.sqrt(a.x * a.x + a.y * a.y);
}

export function vdistanceSq(a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function vdistance(a: Readonly<Vec2>, b: Readonly<Vec2>): number {
  return Math.sqrt(vdistanceSq(a, b));
}

/** 單位化。零向量維持 (0, 0)，不會產生 NaN。 */
export function vnormalize(out: Vec2, a: Readonly<Vec2>): Vec2 {
  const len = vlength(a);
  return len > 0 ? vset(out, a.x / len, a.y / len) : vset(out, 0, 0);
}

/** 長度超過 max 時縮到 max，方向不變。 */
export function vlimit(out: Vec2, a: Readonly<Vec2>, max: number): Vec2 {
  const len = vlength(a);
  return len > max ? vscale(out, a, max / len) : vcopy(out, a);
}

export function vrotate(out: Vec2, a: Readonly<Vec2>, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return vset(out, a.x * c - a.y * s, a.x * s + a.y * c);
}

export function vfromAngle(out: Vec2, angle: number, length = 1): Vec2 {
  return vset(out, Math.cos(angle) * length, Math.sin(angle) * length);
}

export function vangle(a: Readonly<Vec2>): number {
  return Math.atan2(a.y, a.x);
}
