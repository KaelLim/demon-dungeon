// 攻擊形狀 → 圖檔的擺放方式。圖以朝右繪製，等比縮放，長邊對齊判定範圍外框的長邊。

import { ShapeKind, type Shape } from '../core';

export interface Placement {
  /** 圖的中心，相對於形狀的錨點。 */
  x: number;
  y: number;
  /** 圖的長邊的一半。 */
  half: number;
  angle: number;
}

/** 結果寫入 out 並回傳，每幀使用不配置記憶體。 */
export function placeOnShape(out: Placement, s: Readonly<Shape>): Placement {
  let forward = 0;
  out.angle = 0;
  switch (s.kind) {
    case ShapeKind.Sector: {
      // 沿朝向的範圍為 back～r，兩側各 side
      const back = s.halfAngle > Math.PI / 2 ? s.r * Math.cos(s.halfAngle) : 0;
      const side = s.halfAngle > Math.PI / 2 ? s.r : s.r * Math.sin(s.halfAngle);
      out.half = Math.max((s.r - back) / 2, side);
      out.angle = s.angle;
      forward = (s.r + back) / 2;
      break;
    }
    case ShapeKind.Capsule: {
      const length = Math.hypot(s.dx, s.dy);
      out.half = length / 2 + s.r;
      out.angle = Math.atan2(s.dy, s.dx);
      forward = length / 2;
      break;
    }
    case ShapeKind.Obb:
    case ShapeKind.Aabb:
      out.half = Math.max(s.hw, s.hh);
      out.angle = s.angle;
      break;
    default:
      out.half = s.r;
  }
  out.x = Math.cos(out.angle) * forward;
  out.y = Math.sin(out.angle) * forward;
  return out;
}
