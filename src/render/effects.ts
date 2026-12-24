// 純視覺的短暫效果：傷害數字、死亡剪影、瞬間攻擊的殘影。以環狀緩衝重複使用，超量時覆蓋最舊的。
// 時間用模擬時間，因此暫停時會停住、快轉時一起加速。

import type { Texture } from 'pixi.js';
import { copyShape, createShape, type Attack, type Shape, type WeaponDef } from '../core';
import type { Atlas } from './atlas';
import type { SpriteBatch } from './spriteBatch';

const NUMBER_LIFE = 0.6;
const PUFF_LIFE = 0.2;
export const GHOST_LIFE = 0.2;

class Ring<T extends { born: number }> {
  readonly items: T[];
  private next = 0;

  constructor(size: number, create: () => T) {
    this.items = Array.from({ length: size }, create);
  }

  take(now: number): T {
    const item = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    item.born = now;
    return item;
  }
}

interface FloatingNumber {
  born: number;
  x: number;
  y: number;
  text: string;
  color: number;
  size: number;
}

interface Puff {
  born: number;
  x: number;
  y: number;
  scale: number;
  color: number;
  texture: Texture | null;
}

export interface Ghost {
  born: number;
  shape: Shape;
  color: number;
  weapon: WeaponDef | null;
}

export class Effects {
  readonly ghosts = new Ring<Ghost>(96, () => ({ born: -1e9, shape: createShape(), color: 0, weapon: null }));
  private readonly numbers = new Ring<FloatingNumber>(240, () => ({ born: -1e9, x: 0, y: 0, text: '', color: 0, size: 0 }));
  private readonly puffs = new Ring<Puff>(300, () => ({ born: -1e9, x: 0, y: 0, scale: 1, color: 0, texture: null }));

  number(now: number, x: number, y: number, value: number, color: number, size: number, prefix = ''): void {
    const n = this.numbers.take(now);
    n.x = x;
    n.y = y;
    n.text = prefix + String(Math.max(1, Math.round(value)));
    n.color = color;
    n.size = size;
  }

  puff(now: number, x: number, y: number, texture: Texture, scale: number, color: number): void {
    const p = this.puffs.take(now);
    p.x = x;
    p.y = y;
    p.texture = texture;
    p.scale = scale;
    p.color = color;
  }

  ghost(now: number, a: Attack): void {
    const g = this.ghosts.take(now);
    copyShape(g.shape, a.shape);
    g.color = a.color;
    g.weapon = a.weapon?.def ?? null;
  }

  drawPuffs(batch: SpriteBatch, now: number): void {
    for (const p of this.puffs.items) {
      const t = (now - p.born) / PUFF_LIFE;
      if (t < 0 || t >= 1 || p.texture === null) continue;
      const s = p.scale * (1 + t * 0.5);
      batch.add(p.texture, p.x, p.y, s, s, 0, p.color, 0.7 * (1 - t));
    }
  }

  drawNumbers(batch: SpriteBatch, atlas: Atlas, now: number): void {
    for (const n of this.numbers.items) {
      const t = (now - n.born) / NUMBER_LIFE;
      if (t < 0 || t >= 1) continue;
      const pop = t < 0.15 ? 1 + (0.15 - t) * 3 : 1;
      const scale = (n.size / 48) * pop;
      const step = 25 * scale;
      const y = n.y - 26 * (1 - (1 - t) ** 2);
      const alpha = t > 0.6 ? (1 - t) / 0.4 : 1;
      let x = n.x - ((n.text.length - 1) * step) / 2;
      for (let i = 0; i < n.text.length; i++) {
        const glyph = atlas.glyphs.get(n.text[i]!);
        if (glyph !== undefined) batch.add(glyph, x, y, scale, scale, 0, n.color, alpha);
        x += step;
      }
    }
  }
}
