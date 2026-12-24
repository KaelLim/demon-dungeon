// 每幀重新填寫的一批圖。底層是 ParticleContainer：同一張圖集、一次繪製呼叫、不走場景圖。
// 用法：begin() → 多次 add() → end()。先加入的在下層。

import { ParticleContainer, type IParticle, type Texture } from 'pixi.js';

class Quad implements IParticle {
  x = 0;
  y = 0;
  scaleX = 1;
  scaleY = 1;
  anchorX = 0.5;
  anchorY = 0.5;
  rotation = 0;
  color = -1;
  texture: Texture;

  constructor(texture: Texture) {
    this.texture = texture;
  }
}

/** 0xRRGGBB 與透明度轉成粒子著色器用的 ABGR。結果是有號 32 位元整數，寫入緩衝區時會還原。 */
export function packColor(rgb: number, alpha: number): number {
  const a = alpha <= 0 ? 0 : alpha >= 1 ? 255 : (alpha * 255) | 0;
  return (a << 24) | ((rgb & 0xff) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 0xff);
}

export class SpriteBatch {
  readonly container: ParticleContainer;
  private readonly quads: Quad[] = [];
  private readonly shown: IParticle[];
  private count = 0;

  constructor(texture: Texture) {
    this.container = new ParticleContainer({
      texture,
      dynamicProperties: { vertex: true, position: true, rotation: true, uvs: true, color: true },
    });
    this.shown = this.container.particleChildren;
  }

  get size(): number {
    return this.count;
  }

  begin(): void {
    this.count = 0;
  }

  /** scale 是貼圖的縮放倍率；中心對齊 (x, y)。 */
  add(
    texture: Texture, x: number, y: number, scaleX: number, scaleY: number, rotation: number, rgb: number, alpha: number,
  ): void {
    const i = this.count++;
    let q = this.quads[i];
    if (q === undefined) this.quads.push((q = new Quad(texture)));
    q.texture = texture;
    q.x = x;
    q.y = y;
    q.scaleX = scaleX;
    q.scaleY = scaleY;
    q.rotation = rotation;
    q.color = packColor(rgb, alpha);
  }

  end(): void {
    const { shown, count, quads } = this;
    for (let i = shown.length; i < count; i++) shown.push(quads[i]!);
    shown.length = count;
  }
}
