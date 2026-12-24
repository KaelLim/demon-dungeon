// Hitbox 除錯顯示：依核心的 Shape 畫出真實輪廓，不經過外觀表。

import type { Texture } from 'pixi.js';
import { Layer, ShapeKind, type Game, type Shape } from '../core';
import type { Camera } from './camera';
import type { SpriteBatch } from './spriteBatch';

export interface HitboxOptions {
  body: boolean;
  hurt: boolean;
  attack: boolean;
  pickup: boolean;
}

const BODY = 0xff9f45;
const HURT = 0x4dff88;
const FRIENDLY = 0xffee44;
const HOSTILE = 0xff4466;
const PICKUP = 0x55bbff;

export class HitboxOverlay {
  readonly options: HitboxOptions = { body: true, hurt: true, attack: true, pickup: true };
  private readonly batch: SpriteBatch;
  private readonly pixel: Texture;
  /** 線寬，換算成世界單位。 */
  private width = 1;
  private color = 0;
  private alpha = 1;
  private ox = 0;
  private oy = 0;

  constructor(batch: SpriteBatch, pixel: Texture) {
    this.batch = batch;
    this.pixel = pixel;
  }

  /** lag 為 1 - alpha：輪廓跟著內插位移，才會與畫面上的圖對齊。 */
  draw(game: Game, camera: Camera, lag: number): void {
    const { options } = this;
    this.width = 1.5 / camera.scale;
    const { enemies, attacks, pickups, player } = game;
    if (options.body || options.hurt) {
      for (let i = 0; i < enemies.activeCount; i++) {
        const e = enemies.at(i);
        if (!camera.sees(e.x, e.y, e.radius * 2)) continue;
        this.offset((e.px - e.x) * lag, (e.py - e.y) * lag);
        // 形狀在互推前後更新，錨點以怪物目前座標為準
        if (options.body) this.shapeAt(e.body, e.x, e.y, BODY, 0.6);
        if (options.hurt) this.shapeAt(e.hurt, e.x, e.y, HURT, 0.9);
      }
      this.offset((player.px - player.x) * lag, (player.py - player.y) * lag);
      if (options.hurt) this.shapeAt(player.hurt, player.x, player.y, HURT, 1);
    }
    if (options.pickup) {
      this.offset((player.px - player.x) * lag, (player.py - player.y) * lag);
      this.setStyle(PICKUP, 0.8);
      this.circle(player.x, player.y, player.radius);
      this.setStyle(PICKUP, 0.35);
      this.circle(player.x, player.y, player.stats.get('pickupRange'));
      for (let i = 0; i < pickups.activeCount; i++) {
        const p = pickups.at(i);
        if (!camera.sees(p.x, p.y, p.def.radius)) continue;
        this.offset((p.px - p.x) * lag, (p.py - p.y) * lag);
        this.setStyle(PICKUP, 0.7);
        this.circle(p.x, p.y, p.def.radius);
      }
    }
    if (options.attack) {
      for (let i = 0; i < attacks.activeCount; i++) {
        const a = attacks.at(i);
        this.offset((a.px - a.x) * lag, (a.py - a.y) * lag);
        const color = (a.mask & Layer.PlayerHurt) !== 0 ? HOSTILE : FRIENDLY;
        this.shapeAt(a.shape, a.x, a.y, color, a.delay > 0 ? 0.35 : 1);
        // 掃掠：這一步實際檢查過的路徑
        if (a.sweep && a.delay <= 0) {
          this.offset(0, 0);
          this.setStyle(color, 0.4);
          this.line(a.px, a.py, a.x, a.y);
        }
      }
    }
  }

  private offset(x: number, y: number): void {
    this.ox = x;
    this.oy = y;
  }

  private setStyle(color: number, alpha: number): void {
    this.color = color;
    this.alpha = alpha;
  }

  private shapeAt(s: Readonly<Shape>, x: number, y: number, color: number, alpha: number): void {
    this.setStyle(color, alpha);
    switch (s.kind) {
      case ShapeKind.Circle:
        this.circle(x, y, s.r);
        break;
      case ShapeKind.Ring:
        this.circle(x, y, s.r);
        this.circle(x, y, s.inner);
        break;
      case ShapeKind.Aabb:
      case ShapeKind.Obb: {
        const ux = s.cos * s.hw;
        const uy = s.sin * s.hw;
        const vx = -s.sin * s.hh;
        const vy = s.cos * s.hh;
        this.line(x - ux - vx, y - uy - vy, x + ux - vx, y + uy - vy);
        this.line(x + ux - vx, y + uy - vy, x + ux + vx, y + uy + vy);
        this.line(x + ux + vx, y + uy + vy, x - ux + vx, y - uy + vy);
        this.line(x - ux + vx, y - uy + vy, x - ux - vx, y - uy - vy);
        break;
      }
      case ShapeKind.Capsule: {
        const angle = Math.atan2(s.dy, s.dx);
        const nx = -Math.sin(angle) * s.r;
        const ny = Math.cos(angle) * s.r;
        this.line(x + nx, y + ny, x + s.dx + nx, y + s.dy + ny);
        this.line(x - nx, y - ny, x + s.dx - nx, y + s.dy - ny);
        this.arc(x + s.dx, y + s.dy, s.r, angle - Math.PI / 2, Math.PI);
        this.arc(x, y, s.r, angle + Math.PI / 2, Math.PI);
        break;
      }
      case ShapeKind.Sector: {
        const from = s.angle - s.halfAngle;
        const to = s.angle + s.halfAngle;
        this.arc(x, y, s.r, from, s.halfAngle * 2);
        if (s.halfAngle < Math.PI) {
          this.line(x, y, x + Math.cos(from) * s.r, y + Math.sin(from) * s.r);
          this.line(x, y, x + Math.cos(to) * s.r, y + Math.sin(to) * s.r);
        }
        break;
      }
    }
  }

  private circle(x: number, y: number, r: number): void {
    this.arc(x, y, r, 0, Math.PI * 2);
  }

  private arc(x: number, y: number, r: number, from: number, sweep: number): void {
    // 折線與真實圓弧的誤差固定在約 0.3 單位以內
    const n = Math.max(3, Math.ceil((sweep / 2) * Math.sqrt(Math.max(1, r) / 0.6)));
    let x0 = x + Math.cos(from) * r;
    let y0 = y + Math.sin(from) * r;
    for (let i = 1; i <= n; i++) {
      const angle = from + (sweep * i) / n;
      const x1 = x + Math.cos(angle) * r;
      const y1 = y + Math.sin(angle) * r;
      this.line(x0, y0, x1, y1);
      x0 = x1;
      y0 = y1;
    }
  }

  private line(x0: number, y0: number, x1: number, y1: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.sqrt(dx * dx + dy * dy);
    const { width: w } = this.pixel;
    this.batch.add(
      this.pixel, (x0 + x1) / 2 + this.ox, (y0 + y1) / 2 + this.oy,
      length / w, this.width / w, Math.atan2(dy, dx), this.color, this.alpha,
    );
  }
}
