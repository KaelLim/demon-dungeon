// 幾何佔位圖。以 Canvas 2D 繪製，座標已正規化：原點為中心，半徑 1 等於碰撞半徑，可畫到 ART_EXTENT。
// 一律用灰階作畫，顏色由模組的 color 疊上去（相乘）。正式美術到位後，這個檔案可以整個刪除。

export type Ctx = CanvasRenderingContext2D;
export type DrawArt = (c: Ctx) => void;

/** 圖格涵蓋的範圍為 ±ART_EXTENT，讓圖形可以稍微超出碰撞半徑。 */
export const ART_EXTENT = 1.5;

const DARK = '#2a2433';
const SHADE = '#a9a5b5';

function path(c: Ctx, points: readonly number[]): void {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
}

function fill(c: Ctx, style = '#fff', outline = true): void {
  c.fillStyle = style;
  c.fill();
  if (!outline) return;
  c.lineWidth = 0.12;
  c.lineJoin = 'round';
  c.strokeStyle = DARK;
  c.stroke();
}

function disc(c: Ctx, x: number, y: number, r: number, style = '#fff', outline = true): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  fill(c, style, outline);
}

function eyes(c: Ctx, y = -0.15, gap = 0.32, r = 0.14): void {
  disc(c, -gap, y, r, DARK, false);
  disc(c, gap, y, r, DARK, false);
}

function regular(c: Ctx, n: number, r: number, start = -Math.PI / 2, inner = r): void {
  const points: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = start + (i * Math.PI) / n;
    const d = i % 2 === 0 ? r : inner === r ? r * Math.cos(Math.PI / n) : inner;
    points.push(Math.cos(a) * d, Math.sin(a) * d);
  }
  path(c, points);
}

// ---- 角色與怪物 ----

/** 圓形身體加兩隻眼睛。 */
export const blob: DrawArt = (c) => {
  disc(c, 0, 0, 1);
  eyes(c);
};

/** 斗篷：玩家。 */
export const hero: DrawArt = (c) => {
  path(c, [0, -1.35, 0.75, -0.35, 1, 1, -1, 1, -0.75, -0.35]);
  fill(c);
  disc(c, 0, -0.35, 0.52, DARK, false);
  disc(c, -0.2, -0.38, 0.12, '#fff', false);
  disc(c, 0.24, -0.38, 0.12, '#fff', false);
};

export const bat: DrawArt = (c) => {
  path(c, [0, -0.3, 0.7, -0.95, 1.45, -0.35, 1.1, 0.35, 0.65, 0.1, 0.35, 0.7, 0, 0.45, -0.35, 0.7, -0.65, 0.1, -1.1, 0.35, -1.45, -0.35, -0.7, -0.95]);
  fill(c);
  eyes(c, 0, 0.2, 0.11);
};

/** 厚重的方塊：坦克。 */
export const brute: DrawArt = (c) => {
  path(c, [-0.6, -1, 0.6, -1, 1, -0.6, 1, 0.6, 0.6, 1, -0.6, 1, -1, 0.6, -1, -0.6]);
  fill(c);
  path(c, [-0.6, 0.35, 0.6, 0.35, 0.45, 0.65, -0.45, 0.65]);
  fill(c, SHADE);
  eyes(c, -0.2, 0.4, 0.16);
};

/** 菱形加獨眼：遠程。 */
export const caster: DrawArt = (c) => {
  path(c, [0, -1.3, 0.95, 0, 0, 1.3, -0.95, 0]);
  fill(c);
  disc(c, 0, 0, 0.4, SHADE);
  disc(c, 0, 0, 0.18, DARK, false);
};

/** 箭頭形，尖端朝右：衝鋒。 */
export const charger: DrawArt = (c) => {
  path(c, [1.35, 0, 0.1, -0.95, -1, -0.8, -0.55, 0, -1, 0.8, 0.1, 0.95]);
  fill(c);
  disc(c, 0.45, -0.25, 0.13, DARK, false);
  disc(c, 0.45, 0.25, 0.13, DARK, false);
};

/** 圓球加引信：自爆。 */
export const bomber: DrawArt = (c) => {
  c.beginPath();
  c.moveTo(0.3, -0.8);
  c.quadraticCurveTo(0.6, -1.4, 1, -1.2);
  c.lineWidth = 0.2;
  c.strokeStyle = SHADE;
  c.stroke();
  disc(c, 0, 0.05, 0.95);
  regular(c, 8, 0.55, 0, 0.28);
  fill(c, DARK, false);
};

/** 相連的三個圓：分裂。 */
export const cluster: DrawArt = (c) => {
  disc(c, -0.45, 0.35, 0.6);
  disc(c, 0.45, 0.35, 0.6);
  disc(c, 0, -0.35, 0.65);
  eyes(c, -0.4, 0.22, 0.11);
};

/** 六角形：陣型群。 */
export const hexling: DrawArt = (c) => {
  regular(c, 6, 1.1);
  fill(c);
  eyes(c, 0, 0.3, 0.13);
};

/** 帶刺星形與皇冠：菁英。 */
export const spiked: DrawArt = (c) => {
  regular(c, 10, 1.3, -Math.PI / 2, 0.95);
  fill(c);
  disc(c, 0, 0, 0.7, SHADE);
  eyes(c, -0.1, 0.28, 0.14);
};

/** 帶角的頭顱：Boss。 */
export const demon: DrawArt = (c) => {
  path(c, [-0.85, -0.45, -1.3, -1.35, -0.35, -0.9]);
  fill(c, SHADE);
  path(c, [0.85, -0.45, 1.3, -1.35, 0.35, -0.9]);
  fill(c, SHADE);
  disc(c, 0, 0, 1);
  path(c, [-0.7, -0.35, -0.15, -0.05, -0.65, 0.1]);
  fill(c, DARK, false);
  path(c, [0.7, -0.35, 0.15, -0.05, 0.65, 0.1]);
  fill(c, DARK, false);
  path(c, [-0.55, 0.4, 0.55, 0.4, 0.35, 0.6, 0.2, 0.45, 0, 0.7, -0.2, 0.45, -0.35, 0.6]);
  fill(c, DARK, false);
};

/** 兜帽與鐮刀：死神。 */
export const reaper: DrawArt = (c) => {
  c.beginPath();
  c.moveTo(1.1, 1.3);
  c.lineTo(1.1, -1.1);
  c.quadraticCurveTo(0.5, -1.5, -0.1, -1.05);
  c.lineWidth = 0.16;
  c.strokeStyle = '#fff';
  c.stroke();
  path(c, [0, -1.2, 0.8, -0.3, 0.75, 1.2, 0.4, 0.95, 0, 1.25, -0.4, 0.95, -0.75, 1.2, -0.8, -0.3]);
  fill(c, SHADE);
  disc(c, 0, -0.25, 0.48, DARK, false);
  disc(c, -0.18, -0.25, 0.1, '#fff', false);
  disc(c, 0.18, -0.25, 0.1, '#fff', false);
};

// ---- 攻擊（尖端或前方朝右） ----

/** 發光圓球：一般投射物。 */
export const orb: DrawArt = (c) => {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.55, '#fff');
  g.addColorStop(1, '#8d8d9a');
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
};

/** 敵方投射物：深色外框，與我方明顯不同。 */
export const hostileOrb: DrawArt = (c) => {
  disc(c, 0, 0, 0.93, '#fff');
  disc(c, 0, 0, 0.42, DARK, false);
};

export const knife: DrawArt = (c) => {
  path(c, [1.05, 0, 0.35, -0.34, -0.4, -0.3, -0.4, 0.3, 0.35, 0.34]);
  fill(c);
  path(c, [-0.4, -0.16, -1, -0.16, -1, 0.16, -0.4, 0.16]);
  fill(c, SHADE);
};

export const axe: DrawArt = (c) => {
  path(c, [-1.3, -0.12, 1, -0.12, 1, 0.12, -1.3, 0.12]);
  fill(c, SHADE);
  path(c, [0.2, -0.15, 0.1, -1.1, 1, -0.95, 1.1, 0, 1, 0.95, 0.1, 1.1, 0.2, 0.15]);
  fill(c);
};

export const cross: DrawArt = (c) => {
  path(c, [-0.3, -1.1, 0.3, -1.1, 0.3, -0.3, 1.1, -0.3, 1.1, 0.3, 0.3, 0.3, 0.3, 1.1, -0.3, 1.1, -0.3, 0.3, -1.1, 0.3, -1.1, -0.3, -0.3, -0.3]);
  fill(c);
};

export const book: DrawArt = (c) => {
  path(c, [-0.85, -1, 0.85, -1, 0.85, 1, -0.85, 1]);
  fill(c);
  path(c, [-0.6, -1, -0.4, -1, -0.4, 1, -0.6, 1]);
  fill(c, SHADE, false);
  c.save();
  c.translate(0.2, 0);
  c.scale(0.4, 0.4);
  cross(c);
  c.restore();
};

/** 火球，拖尾朝左。 */
export const flame: DrawArt = (c) => {
  path(c, [0.2, -1, -0.5, -0.8, -1.5, -0.55, -0.95, -0.2, -1.45, 0.15, -0.9, 0.35, -1.2, 0.8, 0.2, 1]);
  fill(c, SHADE, false);
  orb(c);
};

export const bolt: DrawArt = (c) => {
  path(c, [0.35, -1.4, -0.6, 0.15, -0.05, 0.15, -0.35, 1.4, 0.65, -0.3, 0.05, -0.3]);
  fill(c);
};

/** 弧線：鞭的介面圖示（用佔位圖時，場上直接畫扇形判定範圍）。 */
export const whipArt: DrawArt = (c) => {
  c.beginPath();
  c.moveTo(-1.2, 0.9);
  c.quadraticCurveTo(-0.6, -1.1, 0.2, -0.1);
  c.quadraticCurveTo(0.7, 0.6, 1.2, -0.8);
  c.lineWidth = 0.3;
  c.lineCap = 'round';
  c.strokeStyle = '#fff';
  c.stroke();
};

/** 水滴：聖水的介面圖示。 */
export const drop: DrawArt = (c) => {
  c.beginPath();
  c.moveTo(0, -1.3);
  c.bezierCurveTo(0.4, -0.5, 0.95, 0, 0.95, 0.45);
  c.arc(0, 0.35, 0.95, 0.1, Math.PI - 0.1);
  c.bezierCurveTo(-0.95, 0, -0.4, -0.5, 0, -1.3);
  fill(c);
};

/** 半透明圓盤加外框：地面區域、光環、爆炸。外緣就是判定半徑。 */
export const zone: DrawArt = (c) => {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0.7)');
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.beginPath();
  c.arc(0, 0, 0.985, 0, Math.PI * 2);
  c.lineWidth = 0.03;
  c.strokeStyle = '#fff';
  c.stroke();
};

/** 方形投射物，填滿 ±1，依方框的半寬半高拉伸。 */
export const slab: DrawArt = (c) => {
  c.fillStyle = '#fff';
  c.fillRect(-1, -1, 2, 2);
};

// ---- 掉落物與圖示 ----

export const gem: DrawArt = (c) => {
  path(c, [0, -1.2, 0.8, 0, 0, 1.2, -0.8, 0]);
  fill(c);
  path(c, [0, -0.8, 0.35, 0, 0, 0.2, -0.35, 0]);
  fill(c, '#fff', false);
};

export const coin: DrawArt = (c) => {
  disc(c, 0, 0, 1);
  disc(c, 0, 0, 0.62, SHADE);
};

export const heart: DrawArt = (c) => {
  c.beginPath();
  c.moveTo(0, 1.1);
  c.bezierCurveTo(-1.7, 0, -1.1, -1.25, 0, -0.45);
  c.bezierCurveTo(1.1, -1.25, 1.7, 0, 0, 1.1);
  fill(c);
};

export const magnetArt: DrawArt = (c) => {
  c.beginPath();
  c.arc(0, -0.1, 0.75, 0, Math.PI);
  c.moveTo(-0.75, -0.1);
  c.lineTo(-0.75, -0.9);
  c.moveTo(0.75, -0.1);
  c.lineTo(0.75, -0.9);
  c.lineWidth = 0.5;
  c.strokeStyle = '#fff';
  c.stroke();
  c.fillStyle = SHADE;
  c.fillRect(-1, -1.1, 0.5, 0.35);
  c.fillRect(0.5, -1.1, 0.5, 0.35);
};

export const chestArt: DrawArt = (c) => {
  path(c, [-1.2, -0.3, -1, -0.95, 1, -0.95, 1.2, -0.3]);
  fill(c);
  path(c, [-1.2, -0.3, 1.2, -0.3, 1.2, 0.95, -1.2, 0.95]);
  fill(c, SHADE);
  path(c, [-0.22, -0.5, 0.22, -0.5, 0.22, 0.15, -0.22, 0.15]);
  fill(c);
};

export const clock: DrawArt = (c) => {
  disc(c, 0, 0, 1);
  c.beginPath();
  c.moveTo(0, -0.65);
  c.lineTo(0, 0);
  c.lineTo(0.45, 0.25);
  c.lineWidth = 0.16;
  c.strokeStyle = DARK;
  c.stroke();
};

export const star: DrawArt = (c) => {
  regular(c, 5, 1.2, -Math.PI / 2, 0.52);
  fill(c);
};

export const triangle: DrawArt = (c) => {
  regular(c, 3, 1.25);
  fill(c);
};

export const shield: DrawArt = (c) => {
  path(c, [-0.95, -0.95, 0.95, -0.95, 0.9, 0.2, 0, 1.2, -0.9, 0.2]);
  fill(c);
  path(c, [0, -0.7, 0.65, -0.7, 0.62, 0.1, 0, 0.8]);
  fill(c, SHADE, false);
};

export const ringArt: DrawArt = (c) => {
  c.beginPath();
  c.arc(0, 0.2, 0.75, 0, Math.PI * 2);
  c.lineWidth = 0.32;
  c.strokeStyle = '#fff';
  c.stroke();
  path(c, [0, -1.3, 0.4, -0.85, 0, -0.4, -0.4, -0.85]);
  fill(c);
};

export const feather: DrawArt = (c) => {
  c.beginPath();
  c.moveTo(-1, 1.1);
  c.quadraticCurveTo(-0.9, -0.7, 1.1, -1.1);
  c.quadraticCurveTo(0.9, 0.6, -1, 1.1);
  fill(c);
  c.beginPath();
  c.moveTo(-1.1, 1.2);
  c.lineTo(0.7, -0.7);
  c.lineWidth = 0.1;
  c.strokeStyle = DARK;
  c.stroke();
};

export const boot: DrawArt = (c) => {
  path(c, [-0.7, -1, 0.15, -1, 0.15, 0.1, 1.1, 0.45, 1.1, 0.95, -0.7, 0.95]);
  fill(c);
};
