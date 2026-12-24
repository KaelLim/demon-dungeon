// 把外觀表用到的所有圖打包成一張圖集，讓整個場面只用一張貼圖，數千個物件也只需要幾次繪製呼叫。

import { Rectangle, Texture, TextureSource, CanvasSource } from 'pixi.js';
import type { ModuleDef } from '../core';
import { ART_EXTENT, orb, type Ctx } from './art';
import { resolveLook, systemLooks, type Look, type LookKind } from './looks';

/** 圖集邊長依內容選用最小的一種；常見顯示卡都支援 8192。 */
const WIDTHS = [2048, 4096, 8192] as const;
const MAX_SIDE = WIDTHS[WIDTHS.length - 1]!;
const PADDING = 4;
const CELL = 112;
/** 區域會放大到很大，需要較高的解析度。 */
const ZONE_CELL = 512;
/** 圖檔長邊預設保留的像素數。Boss 直徑 76 單位 × 4K 畫面每單位 3 像素 = 228。 */
const IMAGE_SIZE = 256;
/** 武器揮擊與區域在畫面上大得多。 */
const LARGE_IMAGE_SIZE = 512;
const MAX_IMAGE_SIZE = 2048;
const GLYPH_CELL = 48;
/** 介面最大的圖示為 80 CSS 像素，解析度 2 倍時剛好一比一。 */
const ICON_SIZE = 160;
export const GLYPHS = '0123456789+-';

/** 圖集中的一格。繪製大小 = 想要的半徑 / unit。 */
export interface Frame {
  readonly texture: Texture;
  /** 全白剪影，受擊閃白與死亡特效用。 */
  readonly flash: Texture;
  /** 碰撞半徑 1 對應的像素數。 */
  readonly unit: number;
  /** 是否為成功載入的圖檔；否則為幾何佔位圖。 */
  readonly image: boolean;
}

interface Cell {
  readonly size: number;
  readonly paint: (c: Ctx) => void;
  x: number;
  y: number;
}

interface Pending {
  readonly cell: Cell;
  readonly flash: Cell;
  readonly unit: number;
  readonly image: boolean;
}

const LOOK_KINDS: ReadonlySet<string> = new Set<LookKind>(['character', 'enemy', 'weapon', 'passive', 'pickup']);

export class Atlas {
  readonly pixel: Texture;
  readonly glyphs = new Map<string, Texture>();
  readonly source: TextureSource;
  private readonly frames = new Map<Look, Frame>();
  private readonly images: ReadonlyMap<string, HTMLImageElement>;
  private readonly icons = new Map<string, string>();

  /** large 為預設保留較高解析度的外觀。 */
  private constructor(looks: ReadonlySet<Look>, large: ReadonlySet<Look>, images: ReadonlyMap<string, HTMLImageElement>) {
    this.images = images;
    const cells: Cell[] = [];
    const cell = (size: number, paint: (c: Ctx) => void): Cell => {
      const made: Cell = { size, paint, x: 0, y: 0 };
      cells.push(made);
      return made;
    };

    const pending = new Map<Look, Pending>();
    const byArt = new Map<unknown, Pending>();
    for (const look of looks) {
      const image = this.imageOf(look);
      const key = image === undefined ? (look.draw ?? orb) : `${look.resolution ?? large.has(look)}:${look.image}`;
      let entry = byArt.get(key);
      if (entry === undefined) {
        const zone = look === systemLooks.zone;
        const { size, unit } = image === undefined
          ? artCell(zone ? ZONE_CELL : CELL)
          : imageCell(image, look.resolution, large.has(look) ? LARGE_IMAGE_SIZE : IMAGE_SIZE);
        const paint = (c: Ctx): void => this.paintLook(c, look, size, unit);
        entry = {
          unit,
          image: image !== undefined,
          cell: cell(size, paint),
          flash: cell(size, (c) => {
            paint(c);
            c.globalCompositeOperation = 'source-in';
            c.fillStyle = '#fff';
            c.fillRect(0, 0, size, size);
          }),
        };
        byArt.set(key, entry);
      }
      pending.set(look, entry);
    }
    const pixel = cell(8, (c) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 8, 8);
    });
    const glyphs = [...GLYPHS].map((g) => [g, cell(GLYPH_CELL, (c) => paintGlyph(c, g))] as const);

    const canvas = pack(cells);
    this.source = new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear' });
    const made = new Map<Cell, Texture>();
    const texture = (c: Cell): Texture => {
      let t = made.get(c);
      if (t === undefined) made.set(c, (t = this.slice(c.x, c.y, c.size, c.size)));
      return t;
    };
    for (const [look, p] of pending) {
      this.frames.set(look, { texture: texture(p.cell), flash: texture(p.flash), unit: p.unit, image: p.image });
    }
    // 只取中央，避免縮小時混到邊緣的透明像素
    this.pixel = this.slice(pixel.x + 3, pixel.y + 3, 2, 2);
    for (const [g, c] of glyphs) this.glyphs.set(g, texture(c));
  }

  /** 載入外觀表中的圖檔並打包。圖檔載入失敗時改用預設圖形。 */
  static async build(modules: Iterable<ModuleDef>): Promise<Atlas> {
    const used = new Set<Look>(Object.values(systemLooks));
    /** 被動只有介面圖示，不佔圖集。 */
    const iconOnly = new Set<Look>();
    const large = new Set<Look>([systemLooks.zone]);
    for (const m of modules) {
      if (!LOOK_KINDS.has(m.kind)) continue;
      const look = resolveLook(m.kind as LookKind, m.id, m.tags);
      (m.kind === 'passive' ? iconOnly : used).add(look);
      if (m.kind === 'weapon') large.add(look);
    }
    const images = new Map<string, HTMLImageElement>();
    const urls = new Set([...used, ...iconOnly].flatMap((l) => (l.image === undefined ? [] : [l.image])));
    await Promise.all(
      [...urls].map(async (url) => {
        const image = new Image();
        image.src = url;
        try {
          await image.decode();
          images.set(url, image);
        } catch {
          console.warn(`圖檔載入失敗，改用佔位圖：${url}`);
        }
      }),
    );
    return new Atlas(used, large, images);
  }

  frame(look: Look): Frame {
    return this.frames.get(look) ?? this.frames.get(systemLooks.orb)!;
  }

  /** 介面用的圖示（data URL），與場上同一套外觀。 */
  icon(look: Look, color: number): string {
    const tint = look.tint ?? color;
    const key = `${look.image ?? look.draw?.name}:${tint}`;
    let url = this.icons.get(key);
    if (url === undefined) {
      const shape = square(ICON_SIZE);
      this.paintLook(shape.getContext('2d')!, look, ICON_SIZE, ICON_SIZE / 2 / ART_EXTENT);
      const canvas = square(ICON_SIZE);
      const c = canvas.getContext('2d')!;
      c.drawImage(shape, 0, 0);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = `#${tint.toString(16).padStart(6, '0')}`;
      c.fillRect(0, 0, ICON_SIZE, ICON_SIZE);
      // 相乘會填滿透明處，用原圖裁回輪廓；必須整張一次貼上，逐筆重畫會互相裁切
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(shape, 0, 0);
      url = canvas.toDataURL();
      this.icons.set(key, url);
    }
    return url;
  }

  private paintLook(c: Ctx, look: Look, size: number, unit: number): void {
    const image = this.imageOf(look);
    if (image !== undefined) {
      c.imageSmoothingQuality = 'high';
      const k = (unit * 2) / Math.max(image.naturalWidth, image.naturalHeight);
      const w = image.naturalWidth * k;
      const h = image.naturalHeight * k;
      c.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
      return;
    }
    c.save();
    c.translate(size / 2, size / 2);
    c.scale(unit, unit);
    (look.draw ?? orb)(c);
    c.restore();
  }

  private imageOf(look: Look): HTMLImageElement | undefined {
    return look.image === undefined ? undefined : this.images.get(look.image);
  }

  private slice(x: number, y: number, w: number, h: number): Texture {
    return new Texture({ source: this.source, frame: new Rectangle(x, y, w, h) });
  }
}

function square(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

function artCell(size: number): { size: number; unit: number } {
  return { size, unit: size / 2 / ART_EXTENT };
}

/** 圖檔的格子：不放大原圖，並留透明邊，縮小顯示時才不會混到鄰格。 */
function imageCell(image: HTMLImageElement, resolution: number | undefined, fallback: number): { size: number; unit: number } {
  const natural = Math.max(image.naturalWidth, image.naturalHeight);
  const pixels = Math.max(1, Math.round(Math.min(resolution ?? Math.min(natural, fallback), MAX_IMAGE_SIZE)));
  return { size: pixels + 2 * Math.max(2, Math.ceil(pixels / 16)), unit: pixels / 2 };
}

/** 由高到低逐列排放，回傳需要的高度。 */
function layout(sorted: readonly Cell[], width: number): number {
  let x = PADDING;
  let y = PADDING;
  let row = 0;
  for (const cell of sorted) {
    if (x + cell.size + PADDING > width) {
      x = PADDING;
      y += row + PADDING;
      row = 0;
    }
    cell.x = x;
    cell.y = y;
    x += cell.size + PADDING;
    row = Math.max(row, cell.size);
  }
  return y + row + PADDING;
}

function pack(cells: readonly Cell[]): HTMLCanvasElement {
  const sorted = [...cells].sort((a, b) => b.size - a.size);
  const largest = sorted[0]!.size + PADDING * 2;
  let width = 0;
  let height = Infinity;
  for (width of WIDTHS) {
    if (width < largest) continue;
    height = layout(sorted, width);
    if (height <= width * 2 && height <= MAX_SIDE) break;
  }
  if (height > MAX_SIDE) console.warn(`圖集高度 ${height} 超過 ${MAX_SIDE}，部分顯示卡無法顯示；請調低外觀表的 resolution`);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 2 ** Math.ceil(Math.log2(height));
  const target = canvas.getContext('2d')!;
  // 每格先畫在獨立畫布，合成模式才不會影響鄰格
  for (const cell of sorted) {
    const scratch = square(cell.size);
    cell.paint(scratch.getContext('2d')!);
    target.drawImage(scratch, cell.x, cell.y);
  }
  return canvas;
}

function paintGlyph(c: Ctx, glyph: string): void {
  c.font = `800 ${GLYPH_CELL * 0.8}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 7;
  c.strokeStyle = '#1a1420';
  c.strokeText(glyph, GLYPH_CELL / 2, GLYPH_CELL / 2);
  c.fillStyle = '#fff';
  c.fillText(glyph, GLYPH_CELL / 2, GLYPH_CELL / 2);
}
