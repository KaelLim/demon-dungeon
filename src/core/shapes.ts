// 碰撞形狀與重疊判定。
//
// 約定：
// - 形狀都是封閉區域，相切算重疊；距離容差為 CONTACT_SLOP。
// - 尺寸為 0 合法（退化成點、線段或圓周），負尺寸以 0 計。
// - (x, y) 是錨點：圓、方框、環形的中心，扇形的頂點，膠囊的起點。
//   平移時直接改 x、y 即可；其他欄位一律透過 set 系列函式修改，因為有相依的快取值。
// - 所有判定都不配置記憶體。

import { TAU, clamp } from './math';

export const ShapeKind = {
  Circle: 0,
  Aabb: 1,
  Obb: 2,
  Capsule: 3,
  Sector: 4,
  Ring: 5,
} as const;
export type ShapeKind = (typeof ShapeKind)[keyof typeof ShapeKind];

/** 視為接觸的距離容差（世界單位），吸收旋轉等運算的浮點誤差。 */
export const CONTACT_SLOP = 1e-6;

/** 軸對齊包圍盒，用於寬階段。 */
export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 所有形狀共用同一個類別，讓熱路徑維持單型呼叫，也能在物件池內就地切換種類。 */
export class Shape {
  kind: ShapeKind = ShapeKind.Circle;
  x = 0;
  y = 0;
  /** 圓、膠囊、扇形的半徑；環形的外半徑。 */
  r = 0;
  /** 環形的內半徑。 */
  inner = 0;
  /** 方框的半寬、半高。 */
  hw = 0;
  hh = 0;
  /** 膠囊終點相對於起點的位移。 */
  dx = 0;
  dy = 0;
  /** OBB 的旋轉角；扇形的中心方向。 */
  angle = 0;
  cos = 1;
  sin = 0;
  /** 扇形張角的一半，[0, π]。 */
  halfAngle = 0;
  cosHalf = 1;
  sinHalf = 0;
}

export function createShape(): Shape {
  return new Shape();
}

function size(v: number): number {
  return v > 0 ? v : 0;
}

export function setCircle(s: Shape, x: number, y: number, r: number): Shape {
  s.kind = ShapeKind.Circle;
  s.x = x;
  s.y = y;
  s.r = size(r);
  return s;
}

/** 以中心與半寬、半高設定軸對齊方框。 */
export function setAabb(s: Shape, x: number, y: number, hw: number, hh: number): Shape {
  s.kind = ShapeKind.Aabb;
  s.x = x;
  s.y = y;
  s.hw = size(hw);
  s.hh = size(hh);
  s.angle = 0;
  s.cos = 1;
  s.sin = 0;
  return s;
}

export function setObb(s: Shape, x: number, y: number, hw: number, hh: number, angle: number): Shape {
  setAabb(s, x, y, hw, hh);
  s.kind = ShapeKind.Obb;
  return setShapeAngle(s, angle);
}

/** 膠囊。快速投射物的掃掠：以上一步與這一步的位置作為兩端點。 */
export function setCapsule(s: Shape, x1: number, y1: number, x2: number, y2: number, r: number): Shape {
  s.kind = ShapeKind.Capsule;
  s.x = x1;
  s.y = y1;
  s.dx = x2 - x1;
  s.dy = y2 - y1;
  s.r = size(r);
  return s;
}

/** 扇形。angle 為中心方向，arc 為總張角（弧度）；arc >= 2π 為整個圓盤。 */
export function setSector(s: Shape, x: number, y: number, r: number, angle: number, arc: number): Shape {
  s.kind = ShapeKind.Sector;
  s.x = x;
  s.y = y;
  s.r = size(r);
  s.halfAngle = clamp(arc, 0, TAU) / 2;
  s.cosHalf = Math.cos(s.halfAngle);
  s.sinHalf = Math.sin(s.halfAngle);
  return setShapeAngle(s, angle);
}

/** 環形。內外半徑給反時會自動對調。 */
export function setRing(s: Shape, x: number, y: number, inner: number, outer: number): Shape {
  s.kind = ShapeKind.Ring;
  s.x = x;
  s.y = y;
  s.inner = size(Math.min(inner, outer));
  s.r = size(Math.max(inner, outer));
  return s;
}

/** 改變 OBB 或扇形的方向；其他形狀不可使用。 */
export function setShapeAngle(s: Shape, angle: number): Shape {
  if (s.kind !== ShapeKind.Obb && s.kind !== ShapeKind.Sector) {
    throw new TypeError('只有 OBB 與扇形可以設定角度');
  }
  s.angle = angle;
  s.cos = Math.cos(angle);
  s.sin = Math.sin(angle);
  return s;
}

export function copyShape(out: Shape, s: Readonly<Shape>): Shape {
  out.kind = s.kind;
  out.x = s.x;
  out.y = s.y;
  out.r = s.r;
  out.inner = s.inner;
  out.hw = s.hw;
  out.hh = s.hh;
  out.dx = s.dx;
  out.dy = s.dy;
  out.angle = s.angle;
  out.cos = s.cos;
  out.sin = s.sin;
  out.halfAngle = s.halfAngle;
  out.cosHalf = s.cosHalf;
  out.sinHalf = s.sinHalf;
  return out;
}

// ---- 包圍盒 ----

export function createBounds(): Bounds {
  return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
}

export function computeBounds(s: Readonly<Shape>, out: Bounds): Bounds {
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  switch (s.kind) {
    case ShapeKind.Circle:
    case ShapeKind.Ring:
      maxX = maxY = s.r;
      minX = minY = -s.r;
      break;
    case ShapeKind.Aabb:
    case ShapeKind.Obb:
      maxX = Math.abs(s.cos) * s.hw + Math.abs(s.sin) * s.hh;
      maxY = Math.abs(s.sin) * s.hw + Math.abs(s.cos) * s.hh;
      minX = -maxX;
      minY = -maxY;
      break;
    case ShapeKind.Capsule:
      minX = Math.min(0, s.dx) - s.r;
      minY = Math.min(0, s.dy) - s.r;
      maxX = Math.max(0, s.dx) + s.r;
      maxY = Math.max(0, s.dy) + s.r;
      break;
    case ShapeKind.Sector: {
      const x1 = radialX(s, 1);
      const y1 = radialY(s, 1);
      const x2 = radialX(s, -1);
      const y2 = radialY(s, -1);
      // 弧若跨過座標軸方向，該方向的極值就是半徑
      minX = inWedge(s, -1, 0) ? -s.r : Math.min(0, x1, x2);
      minY = inWedge(s, 0, -1) ? -s.r : Math.min(0, y1, y2);
      maxX = inWedge(s, 1, 0) ? s.r : Math.max(0, x1, x2);
      maxY = inWedge(s, 0, 1) ? s.r : Math.max(0, y1, y2);
      break;
    }
  }
  out.minX = s.x + minX;
  out.minY = s.y + minY;
  out.maxX = s.x + maxX;
  out.maxY = s.y + maxY;
  return out;
}

export function boundsOverlap(a: Readonly<Bounds>, b: Readonly<Bounds>): boolean {
  return (
    a.minX <= b.maxX + CONTACT_SLOP &&
    b.minX <= a.maxX + CONTACT_SLOP &&
    a.minY <= b.maxY + CONTACT_SLOP &&
    b.minY <= a.maxY + CONTACT_SLOP
  );
}

// ---- 點與形狀的距離 ----

/** 點到形狀的最短距離；點在形狀內為 0。 */
export function distanceToPoint(s: Readonly<Shape>, px: number, py: number): number {
  const x = px - s.x;
  const y = py - s.y;
  switch (s.kind) {
    case ShapeKind.Circle:
      return Math.max(0, len(x, y) - s.r);
    case ShapeKind.Aabb:
    case ShapeKind.Obb:
      return pointBoxDistance(x * s.cos + y * s.sin, y * s.cos - x * s.sin, s.hw, s.hh);
    case ShapeKind.Capsule:
      return Math.max(0, pointSegmentDistance(x, y, 0, 0, s.dx, s.dy) - s.r);
    case ShapeKind.Sector:
      if (inWedge(s, x, y)) return Math.max(0, len(x, y) - s.r);
      return Math.min(
        pointSegmentDistance(x, y, 0, 0, radialX(s, 1), radialY(s, 1)),
        pointSegmentDistance(x, y, 0, 0, radialX(s, -1), radialY(s, -1)),
      );
    case ShapeKind.Ring: {
      const d = len(x, y);
      return Math.max(0, s.inner - d, d - s.r);
    }
  }
}

/** 點到形狀內最遠一點的距離。 */
export function maxDistanceToPoint(s: Readonly<Shape>, px: number, py: number): number {
  const x = px - s.x;
  const y = py - s.y;
  switch (s.kind) {
    case ShapeKind.Circle:
    case ShapeKind.Ring:
      return len(x, y) + s.r;
    case ShapeKind.Aabb:
    case ShapeKind.Obb:
      return len(Math.abs(x * s.cos + y * s.sin) + s.hw, Math.abs(y * s.cos - x * s.sin) + s.hh);
    case ShapeKind.Capsule:
      return Math.max(len(x, y), len(x - s.dx, y - s.dy)) + s.r;
    case ShapeKind.Sector: {
      const d = len(x, y);
      // 正對面的弧點在扇形內時最遠；否則最遠點是頂點或弧的兩端
      if (inWedge(s, -x, -y)) return d + s.r;
      return Math.max(
        d,
        len(x - radialX(s, 1), y - radialY(s, 1)),
        len(x - radialX(s, -1), y - radialY(s, -1)),
      );
    }
  }
}

export function containsPoint(s: Readonly<Shape>, px: number, py: number): boolean {
  return distanceToPoint(s, px, py) <= CONTACT_SLOP;
}

/**
 * 圓心由 (x, y) 移動 (dx, dy) 途中，首次碰到 target 的比例 [0, 1]；起點已接觸為 0。
 * target 限圓與方框，且呼叫端已確認途中會碰到；只差容差的擦邊取最接近的位置。
 */
export function circleSweepEntry(x: number, y: number, dx: number, dy: number, r: number, target: Readonly<Shape>): number {
  const { cos, sin } = target;
  const box = target.kind === ShapeKind.Aabb || target.kind === ShapeKind.Obb;
  const wx = x - target.x;
  const wy = y - target.y;
  // 方框轉到區域座標；圓視為尺寸 0 的方框。兩者外擴後都是圓角方框
  const ox = box ? wx * cos + wy * sin : wx;
  const oy = box ? wy * cos - wx * sin : wy;
  const vx = box ? dx * cos + dy * sin : dx;
  const vy = box ? dy * cos - dx * sin : dy;
  const hw = box ? target.hw : 0;
  const hh = box ? target.hh : 0;
  const reach = r + (box ? 0 : target.r) + CONTACT_SLOP;
  if (pointBoxDistance(ox, oy, hw, hh) <= reach) return 0;
  // 圓角方框 = 兩個方框與四個角落圓的聯集，取最早進入者
  let t = Math.min(
    rayDiscEntry(ox - hw, oy - hh, vx, vy, reach),
    rayDiscEntry(ox + hw, oy - hh, vx, vy, reach),
    rayDiscEntry(ox - hw, oy + hh, vx, vy, reach),
    rayDiscEntry(ox + hw, oy + hh, vx, vy, reach),
  );
  if (box) t = Math.min(t, rayBoxEntry(ox, oy, vx, vy, hw + reach, hh), rayBoxEntry(ox, oy, vx, vy, hw, hh + reach));
  return t <= 1 ? t : closestSegmentParam(0, 0, ox, oy, ox + vx, oy + vy);
}

// ---- 兩兩重疊 ----

/** 兩個形狀是否重疊（含相切、完全包含）。與參數順序無關。 */
export function overlaps(a: Readonly<Shape>, b: Readonly<Shape>): boolean {
  // 依種類排序後，每種組合只需要處理一個方向
  if (a.kind > b.kind) {
    const t = a;
    a = b;
    b = t;
  }
  if (a.kind === ShapeKind.Circle) {
    if (b.kind === ShapeKind.Circle) {
      const x = a.x - b.x;
      const y = a.y - b.y;
      const reach = a.r + b.r + CONTACT_SLOP;
      return x * x + y * y <= reach * reach;
    }
    return distanceToPoint(b, a.x, a.y) <= a.r + CONTACT_SLOP;
  }
  switch (b.kind) {
    case ShapeKind.Ring:
      // 連通區域到圓心的距離會取遍 [最近, 最遠]，與 [內徑, 外徑] 有交集即重疊
      return (
        distanceToPoint(a, b.x, b.y) <= b.r + CONTACT_SLOP &&
        maxDistanceToPoint(a, b.x, b.y) >= b.inner - CONTACT_SLOP
      );
    case ShapeKind.Sector:
      if (a.kind === ShapeKind.Sector) return sectorSector(a, b);
      return a.kind === ShapeKind.Capsule ? capsuleSector(a, b) : boxSector(a, b);
    case ShapeKind.Capsule:
      if (a.kind === ShapeKind.Capsule) {
        const ox = b.x - a.x;
        const oy = b.y - a.y;
        const d = segmentDistance(0, 0, a.dx, a.dy, ox, oy, ox + b.dx, oy + b.dy);
        return d <= a.r + b.r + CONTACT_SLOP;
      }
      return segmentTouchesBox(a, b.x, b.y, b.x + b.dx, b.y + b.dy, b.r + CONTACT_SLOP);
    default:
      return boxBox(a, b);
  }
}

function boxBox(a: Readonly<Shape>, b: Readonly<Shape>): boolean {
  const x = b.x - a.x;
  const y = b.y - a.y;
  // 分離軸：兩個方框各自的兩個軸向
  const c = Math.abs(a.cos * b.cos + a.sin * b.sin);
  const s = Math.abs(a.cos * b.sin - a.sin * b.cos);
  return (
    Math.abs(x * a.cos + y * a.sin) <= a.hw + b.hw * c + b.hh * s + CONTACT_SLOP &&
    Math.abs(y * a.cos - x * a.sin) <= a.hh + b.hw * s + b.hh * c + CONTACT_SLOP &&
    Math.abs(x * b.cos + y * b.sin) <= b.hw + a.hw * c + a.hh * s + CONTACT_SLOP &&
    Math.abs(y * b.cos - x * b.sin) <= b.hh + a.hw * s + a.hh * c + CONTACT_SLOP
  );
}

// 扇形與凸形狀 K：若 K 沒碰到扇形的兩條直邊，則「K ∩ 圓盤」是不跨越直邊的連通區域，
// 必定整塊在張角內或整塊在張角外，因此只要檢查 K 離頂點最近的那一點即可。

function boxSector(box: Readonly<Shape>, s: Readonly<Shape>): boolean {
  if (segmentTouchesBox(box, s.x, s.y, s.x + radialX(s, 1), s.y + radialY(s, 1), CONTACT_SLOP)) return true;
  if (segmentTouchesBox(box, s.x, s.y, s.x + radialX(s, -1), s.y + radialY(s, -1), CONTACT_SLOP)) return true;
  const x = s.x - box.x;
  const y = s.y - box.y;
  const lx = x * box.cos + y * box.sin;
  const ly = y * box.cos - x * box.sin;
  const nx = clamp(lx, -box.hw, box.hw) - lx;
  const ny = clamp(ly, -box.hh, box.hh) - ly;
  return len(nx, ny) <= s.r + CONTACT_SLOP && inWedge(s, nx * box.cos - ny * box.sin, nx * box.sin + ny * box.cos);
}

function capsuleSector(c: Readonly<Shape>, s: Readonly<Shape>): boolean {
  const x1 = c.x - s.x;
  const y1 = c.y - s.y;
  const x2 = x1 + c.dx;
  const y2 = y1 + c.dy;
  const reach = c.r + CONTACT_SLOP;
  if (segmentDistance(0, 0, radialX(s, 1), radialY(s, 1), x1, y1, x2, y2) <= reach) return true;
  if (segmentDistance(0, 0, radialX(s, -1), radialY(s, -1), x1, y1, x2, y2) <= reach) return true;
  const t = closestSegmentParam(0, 0, x1, y1, x2, y2);
  const nx = x1 + c.dx * t;
  const ny = y1 + c.dy * t;
  return len(nx, ny) <= s.r + reach && inWedge(s, nx, ny);
}

function sectorSector(a: Readonly<Shape>, b: Readonly<Shape>): boolean {
  // 任一方的直邊碰到另一方（也涵蓋完全包含）
  if (radialSector(a, 1, b) || radialSector(a, -1, b) || radialSector(b, 1, a) || radialSector(b, -1, a)) return true;
  // 剩下只可能是弧與弧相交：求兩圓交點，檢查是否同時落在兩個張角內
  const x = b.x - a.x;
  const y = b.y - a.y;
  const d = len(x, y);
  if (d === 0 || d > a.r + b.r + CONTACT_SLOP || d < Math.abs(a.r - b.r) - CONTACT_SLOP) return false;
  const along = (a.r * a.r - b.r * b.r + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a.r * a.r - along * along));
  const ux = x / d;
  const uy = y / d;
  for (let side = -1; side <= 1; side += 2) {
    const px = ux * along - uy * h * side;
    const py = uy * along + ux * h * side;
    if (inWedge(a, px, py) && inWedge(b, px - x, py - y)) return true;
  }
  return false;
}

/** 扇形 a 的一條直邊是否碰到扇形 b。 */
function radialSector(a: Readonly<Shape>, side: 1 | -1, b: Readonly<Shape>): boolean {
  const x1 = a.x - b.x;
  const y1 = a.y - b.y;
  const x2 = x1 + radialX(a, side);
  const y2 = y1 + radialY(a, side);
  if (segmentDistance(0, 0, radialX(b, 1), radialY(b, 1), x1, y1, x2, y2) <= CONTACT_SLOP) return true;
  if (segmentDistance(0, 0, radialX(b, -1), radialY(b, -1), x1, y1, x2, y2) <= CONTACT_SLOP) return true;
  const t = closestSegmentParam(0, 0, x1, y1, x2, y2);
  const nx = x1 + (x2 - x1) * t;
  const ny = y1 + (y2 - y1) * t;
  return len(nx, ny) <= b.r + CONTACT_SLOP && inWedge(b, nx, ny);
}

// ---- 內部幾何工具 ----

function len(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

/** 相對於頂點的方向是否在扇形張角內。用內積比較，沒有 ±π 的接縫問題。 */
function inWedge(s: Readonly<Shape>, x: number, y: number): boolean {
  return s.halfAngle >= Math.PI || x * s.cos + y * s.sin >= len(x, y) * s.cosHalf;
}

/** 扇形直邊的端點（相對於頂點）。side 為 1 或 -1。 */
function radialX(s: Readonly<Shape>, side: 1 | -1): number {
  return s.r * (s.cos * s.cosHalf - side * s.sin * s.sinHalf);
}

function radialY(s: Readonly<Shape>, side: 1 | -1): number {
  return s.r * (s.sin * s.cosHalf + side * s.cos * s.sinHalf);
}

/** 由圓外的 (x, y) 沿 (vx, vy) 前進，進入原點為心之圓的時間；不會進入則為 Infinity。 */
function rayDiscEntry(x: number, y: number, vx: number, vy: number, r: number): number {
  const a = vx * vx + vy * vy;
  const b = x * vx + y * vy;
  if (a === 0 || b >= 0) return Infinity;
  const disc = b * b - a * (x * x + y * y - r * r);
  return disc < 0 ? Infinity : Math.max(0, (-b - Math.sqrt(disc)) / a);
}

/** 同上，目標為原點為心、半寬 hw、半高 hh 的方框。 */
function rayBoxEntry(x: number, y: number, vx: number, vy: number, hw: number, hh: number): number {
  if ((vx === 0 && Math.abs(x) > hw) || (vy === 0 && Math.abs(y) > hh)) return Infinity;
  const enterX = vx === 0 ? -Infinity : (-Math.sign(vx) * hw - x) / vx;
  const leaveX = vx === 0 ? Infinity : (Math.sign(vx) * hw - x) / vx;
  const enterY = vy === 0 ? -Infinity : (-Math.sign(vy) * hh - y) / vy;
  const leaveY = vy === 0 ? Infinity : (Math.sign(vy) * hh - y) / vy;
  const enter = Math.max(enterX, enterY);
  return enter <= Math.min(leaveX, leaveY) && enter >= 0 ? enter : Infinity;
}

/** 線段上離點最近位置的參數，[0, 1]；零長度線段為 0。 */
function closestSegmentParam(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  return l2 > 0 ? clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1) : 0;
}

function pointSegmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const t = closestSegmentParam(px, py, x1, y1, x2, y2);
  return len(x1 + (x2 - x1) * t - px, y1 + (y2 - y1) * t - py);
}

/** 點在方框的區域座標中，到方框的距離。 */
function pointBoxDistance(lx: number, ly: number, hw: number, hh: number): number {
  return len(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(ly) - hh));
}

/** 線段 AB 與 CD 的距離。相交為 0，否則最短距離必發生在某個端點。 */
function segmentDistance(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): number {
  const c1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const c2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const c3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const c4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  if (((c1 < 0 && c2 > 0) || (c1 > 0 && c2 < 0)) && ((c3 < 0 && c4 > 0) || (c3 > 0 && c4 < 0))) return 0;
  return Math.min(
    pointSegmentDistance(ax, ay, cx, cy, dx, dy),
    pointSegmentDistance(bx, by, cx, cy, dx, dy),
    pointSegmentDistance(cx, cy, ax, ay, bx, by),
    pointSegmentDistance(dx, dy, ax, ay, bx, by),
  );
}

/** 世界座標線段與方框（AABB 或 OBB）的距離是否在 reach 以內。先用便宜的檢查定案，少數情況才算完整距離。 */
function segmentTouchesBox(
  box: Readonly<Shape>, wx1: number, wy1: number, wx2: number, wy2: number, reach: number,
): boolean {
  const { hw, hh } = box;
  const ax = wx1 - box.x;
  const ay = wy1 - box.y;
  const bx = wx2 - box.x;
  const by = wy2 - box.y;
  const x1 = ax * box.cos + ay * box.sin;
  const y1 = ay * box.cos - ax * box.sin;
  const x2 = bx * box.cos + by * box.sin;
  const y2 = by * box.cos - bx * box.sin;
  // 整條線段都在外擴後方框的同一側：不可能碰到
  if (Math.min(x1, x2) > hw + reach || Math.max(x1, x2) < -hw - reach) return false;
  if (Math.min(y1, y2) > hh + reach || Math.max(y1, y2) < -hh - reach) return false;
  if (pointBoxDistance(x1, y1, hw, hh) <= reach || pointBoxDistance(x2, y2, hw, hh) <= reach) return true;
  // 兩端都在外側時，線段穿過方框必定與某條對角線相交；沒穿過則最短距離在角落或端點
  return (
    segmentDistance(x1, y1, x2, y2, -hw, -hh, hw, hh) <= reach ||
    segmentDistance(x1, y1, x2, y2, -hw, hh, hw, -hh) <= reach
  );
}
