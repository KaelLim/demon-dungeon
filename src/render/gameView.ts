// 場景：每幀讀取 game 的狀態重新填寫各層。只讀不寫，拿掉整個渲染層不影響模擬。

import { CanvasSource, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { DT, Layer, ShapeKind, type Attack, type Enemy, type Game, type ModuleDef, type Shape, type WeaponDef } from '../core';
import type { Atlas, Frame } from './atlas';
import { placeOnShape, type Placement } from './attackSprite';
import { Camera } from './camera';
import { Effects, GHOST_LIFE } from './effects';
import { HitboxOverlay } from './hitboxOverlay';
import { resolveLook, statusTint, systemLooks, type Look, type LookKind } from './looks';
import { SpriteBatch } from './spriteBatch';

/** 靜止的圓形攻擊達到此半徑時畫成區域，否則畫成物件。 */
const ZONE_MIN_RADIUS = 30;
/** 壽命短於此步數的攻擊，消失後留下殘影，否則肉眼看不到。 */
const GHOST_MAX_AGE = 20;
const FLASH_SECONDS = 0.07;
/** 兩次閃白的最短間隔；連續受擊時才不會一直全白、看不出是誰。 */
const FLASH_INTERVAL = 0.25;
/** 沒有標籤的怪物，體型達到此半徑才顯示血條，避免怪群滿畫面都是血條。 */
const HP_BAR_MIN_RADIUS = 18;
const TIER_COLORS = [undefined, 0x62e07a, 0xff5c8a, 0xffd34d] as const;
const CRIT_COLOR = 0xffd34d;
const NO_ID = '';

interface Visual {
  readonly look: Look;
  readonly frame: Frame;
  readonly hpBar: boolean;
}

export class GameView {
  readonly root = new Container();
  readonly camera = new Camera();
  readonly overlay: HitboxOverlay;
  showHitboxes = false;
  showVisuals = true;

  private readonly game: Game;
  private readonly atlas: Atlas;
  private readonly effects = new Effects();
  private readonly groundTexture = groundTexture();
  private readonly ground: TilingSprite;
  private readonly world = new Container();
  private readonly visuals = new Container();
  /** 沒有圖檔的扇形、環形、膠囊形攻擊；數量少，用向量繪製。 */
  private readonly vectors = new Graphics();
  private vectorsDrawn = false;
  private readonly zones: SpriteBatch;
  private readonly pickups: SpriteBatch;
  private readonly actors: SpriteBatch;
  private readonly shots: SpriteBatch;
  private readonly overlays: SpriteBatch;
  private readonly hitboxes: SpriteBatch;
  private readonly cache = new Map<ModuleDef, Visual>();
  /** 怪物 uid → 上次閃白開始的時間。 */
  private readonly flashes = new Map<number, number>();
  private readonly unsubscribe: (() => void)[] = [];
  private readonly placement: Placement = { x: 0, y: 0, half: 0, angle: 0 };
  private now = 0;
  private screenWidth = 0;
  private screenHeight = 0;

  constructor(game: Game, atlas: Atlas) {
    this.game = game;
    this.atlas = atlas;
    this.ground = new TilingSprite({ texture: this.groundTexture, width: 1, height: 1 });
    const batch = (): SpriteBatch => new SpriteBatch(atlas.pixel);
    this.zones = batch();
    this.pickups = batch();
    this.actors = batch();
    this.shots = batch();
    this.overlays = batch();
    this.hitboxes = batch();
    this.overlay = new HitboxOverlay(this.hitboxes, atlas.pixel);
    this.visuals.addChild(
      this.zones.container, this.pickups.container, this.vectors,
      this.actors.container, this.shots.container, this.overlays.container,
    );
    this.world.addChild(this.visuals, this.hitboxes.container);
    this.root.addChild(this.ground, this.world);
    this.listen();
  }

  destroy(): void {
    for (const off of this.unsubscribe) off();
    this.root.destroy({ children: true });
    this.groundTexture.destroy(true);
  }

  /** alpha 為兩步之間的內插比例。 */
  draw(alpha: number, screenWidth: number, screenHeight: number): void {
    const { game, camera } = this;
    const { player, config } = game;
    this.now = game.time + (alpha - 1) * DT;
    if (screenWidth !== this.screenWidth || screenHeight !== this.screenHeight) {
      this.screenWidth = screenWidth;
      this.screenHeight = screenHeight;
      camera.resize(screenWidth, screenHeight, config.viewHalfWidth, config.viewHalfHeight);
      this.ground.width = screenWidth;
      this.ground.height = screenHeight;
      this.ground.tileScale.set(camera.scale);
      this.world.scale.set(camera.scale);
    }
    camera.x = lerp(player.px, player.x, alpha);
    camera.y = lerp(player.py, player.y, alpha);
    const tx = screenWidth / 2 - camera.x * camera.scale;
    const ty = screenHeight / 2 - camera.y * camera.scale;
    this.world.position.set(tx, ty);
    this.ground.tilePosition.set(tx, ty);

    this.visuals.visible = this.showVisuals;
    if (this.showVisuals) this.drawVisuals(alpha);
    this.hitboxes.container.visible = this.showHitboxes;
    if (this.showHitboxes) {
      this.hitboxes.begin();
      this.overlay.draw(game, camera, 1 - alpha);
      this.hitboxes.end();
    }
  }

  private drawVisuals(alpha: number): void {
    const { zones, pickups, actors, shots, overlays } = this;
    zones.begin();
    pickups.begin();
    actors.begin();
    shots.begin();
    overlays.begin();
    if (this.vectorsDrawn) this.vectors.clear();
    this.vectorsDrawn = false;

    this.drawPickups(alpha);
    this.effects.drawPuffs(actors, this.now);
    this.drawEnemies(alpha);
    this.drawPlayer();
    this.drawAttacks(alpha);
    this.drawGhosts();
    this.effects.drawNumbers(overlays, this.atlas, this.now);

    zones.end();
    pickups.end();
    actors.end();
    shots.end();
    overlays.end();
  }

  // ---- 各類實體 ----

  private drawPickups(alpha: number): void {
    const { pickups } = this.game;
    for (let i = 0; i < pickups.activeCount; i++) {
      const p = pickups.at(i);
      const x = lerp(p.px, p.x, alpha);
      const y = lerp(p.py, p.y, alpha);
      if (!this.camera.sees(x, y, p.def.radius * 2)) continue;
      const { look, frame } = this.visual('pickup', p.def);
      const s = (p.def.radius * (look.scale ?? 1) * (1 + p.tier * 0.15)) / frame.unit;
      const color = look.tint ?? TIER_COLORS[Math.min(p.tier, TIER_COLORS.length - 1)] ?? p.def.color;
      this.pickups.add(frame.texture, x, y, s, s, 0, color, 1);
    }
  }

  private drawEnemies(alpha: number): void {
    const { enemies, player } = this.game;
    for (let i = 0; i < enemies.activeCount; i++) {
      const e = enemies.at(i);
      if (!e.alive) continue;
      const x = lerp(e.px, e.x, alpha);
      const y = lerp(e.py, e.y, alpha);
      if (!this.camera.sees(x, y, e.radius * 2)) continue;
      const { look, frame, hpBar } = this.visual('enemy', e.def);
      const s = (e.radius * (look.scale ?? 1)) / frame.unit;
      const flashed = this.flashes.get(e.uid);
      const flash = flashed !== undefined && this.now - flashed < FLASH_SECONDS;
      let sx = s;
      let rotation = 0;
      if (look.orient === 'flip') {
        if (player.x < e.x) sx = -s;
      } else if (look.orient === 'angle') {
        rotation = e.vx !== 0 || e.vy !== 0 ? Math.atan2(e.vy, e.vx) : Math.atan2(player.y - e.y, player.x - e.x);
      }
      if (look.spin !== undefined) rotation += look.spin * this.now;
      this.actors.add(flash ? frame.flash : frame.texture, x, y, sx, s, rotation, flash ? 0xffffff : statusTint(look.tint ?? e.def.color, e.status), 1);
      if (hpBar && e.hp < e.maxHp) this.drawBar(x, y - e.radius * 1.5 - 6, Math.max(32, e.radius * 2), e.hp / e.maxHp, 0xe2504c);
    }
  }

  private drawPlayer(): void {
    const { player, character, state, result } = this.game;
    const { x, y } = this.camera;
    const look = resolveLook('character', character?.id ?? NO_ID, character?.tags);
    const frame = this.atlas.frame(look);
    const s = (player.radius * (look.scale ?? 1)) / frame.unit;
    const dead = state === 'gameover' && result === 'defeat';
    // 無敵期間閃爍
    const alpha = dead ? 0.35 : player.invuln > 0 && Math.floor(player.invuln / 4) % 2 === 0 ? 0.45 : 1;
    const sx = look.orient === 'flip' && player.facingX < 0 ? -s : s;
    const rotation = look.orient === 'angle' ? player.facing : 0;
    this.actors.add(frame.texture, x, y, sx, s, rotation, look.tint ?? character?.color ?? 0xffffff, alpha);
    this.drawBar(x, y + player.radius * 2.1, 40, player.hp / player.maxHp, 0x5fd86a);
  }

  private drawAttacks(alpha: number): void {
    const { attacks } = this.game;
    for (let i = 0; i < attacks.activeCount; i++) {
      const a = attacks.at(i);
      const x = lerp(a.px, a.x, alpha);
      const y = lerp(a.py, a.y, alpha);
      const { shape } = a;
      const warning = a.delay > 0;
      const fade = warning ? 0.25 + 0.15 * Math.sin(a.delay * 0.35) : 1;
      if (shape.kind === ShapeKind.Circle) {
        const still = a.vx === 0 && a.vy === 0 && a.offsetX === 0 && a.offsetY === 0;
        if (warning || (still && shape.r >= ZONE_MIN_RADIUS)) {
          this.drawZone(x, y, shape.r, a.color, 0.45 * fade);
          if (!warning && a.weapon !== null) this.drawEmblem(a.weapon.def, x, y, shape.r, a.color, 1);
        }
        else this.drawShot(a, x, y, shape.r, alpha);
      } else if (shape.kind === ShapeKind.Obb || shape.kind === ShapeKind.Aabb) {
        const rotation = shape.kind === ShapeKind.Obb ? lerp(a.pangle, a.angle, alpha) : 0;
        if (a.weapon !== null && !warning) {
          // 等比縮放，長邊對齊判定框，圖才不會被壓扁
          const { look, frame } = this.visual('weapon', a.weapon.def);
          const s = (Math.max(shape.hw, shape.hh) * (look.scale ?? 1)) / frame.unit;
          this.shots.add(frame.texture, x, y, s, s, rotation, look.tint ?? a.color, 1);
        } else {
          const frame = this.atlas.frame(systemLooks.slab);
          this.shots.add(frame.texture, x, y, shape.hw / frame.unit, shape.hh / frame.unit, rotation, a.color, fade);
        }
      } else if (warning || a.weapon === null || !this.drawImage(a.weapon.def, shape, x, y, a.color, 1)) {
        this.drawVector(shape, x, y, a.color, 0.5 * fade);
      }
    }
  }

  private drawShot(a: Attack, x: number, y: number, r: number, alpha: number): void {
    if (!this.camera.sees(x, y, r * 2)) return;
    const hostile = (a.mask & Layer.EnemyHurt) === 0;
    let look: Look = hostile ? systemLooks.hostileOrb : systemLooks.orb;
    let frame = this.atlas.frame(look);
    if (!hostile && a.weapon !== null) ({ look, frame } = this.visual('weapon', a.weapon.def));
    const s = (r * (look.scale ?? 1)) / frame.unit;
    let rotation = look.spin !== undefined ? look.spin * (a.age / 60) : 0;
    if (look.orient === 'angle') {
      // 有自轉的以自轉為準，否則朝向飛行方向（拋物線會跟著轉）
      rotation = a.spin !== 0 || (a.vx === 0 && a.vy === 0) ? lerp(a.pangle, a.angle, alpha) : Math.atan2(a.vy, a.vx);
    }
    this.shots.add(frame.texture, x, y, s, s, rotation, look.tint ?? a.color, 1);
  }

  private drawZone(x: number, y: number, r: number, color: number, alpha: number): void {
    const frame = this.atlas.frame(systemLooks.zone);
    this.zones.add(frame.texture, x, y, r / frame.unit, r / frame.unit, 0, color, alpha);
  }

  private drawEmblem(def: WeaponDef, x: number, y: number, r: number, color: number, alpha: number): void {
    const { look, frame } = this.visual('weapon', def);
    if (look.emblem !== true) return;
    const s = (r * 0.9 * (look.scale ?? 1)) / frame.unit;
    this.shots.add(frame.texture, x, y, s, s, 0, look.tint ?? color, alpha);
  }

  /** 武器外觀為圖檔時，把圖對齊判定範圍畫出並回傳 true。佔位圖只是圖示，不畫在場上。 */
  private drawImage(def: WeaponDef, shape: Readonly<Shape>, x: number, y: number, color: number, alpha: number): boolean {
    const { look, frame } = this.visual('weapon', def);
    if (!frame.image) return false;
    const p = placeOnShape(this.placement, shape);
    const s = (p.half * (look.scale ?? 1)) / frame.unit;
    this.shots.add(frame.texture, x + p.x, y + p.y, s, s, p.angle, look.tint ?? color, alpha);
    return true;
  }

  private drawVector(s: Readonly<Shape>, x: number, y: number, color: number, alpha: number): void {
    const g = this.vectors;
    this.vectorsDrawn = true;
    switch (s.kind) {
      case ShapeKind.Sector:
        if (s.halfAngle >= Math.PI) g.circle(x, y, s.r);
        else g.moveTo(x, y).arc(x, y, s.r, s.angle - s.halfAngle, s.angle + s.halfAngle).closePath();
        g.fill({ color, alpha });
        break;
      case ShapeKind.Ring:
        // 以粗線畫環，內外緣剛好落在判定範圍
        g.circle(x, y, (s.inner + s.r) / 2).stroke({ color, alpha, width: s.r - s.inner });
        break;
      case ShapeKind.Capsule:
        // 圓頭粗線就是膠囊；長度為 0 時退化成圓
        if (s.dx === 0 && s.dy === 0) g.circle(x, y, s.r).fill({ color, alpha });
        else g.moveTo(x, y).lineTo(x + s.dx, y + s.dy).stroke({ color, alpha, width: s.r * 2, cap: 'round' });
        break;
    }
  }

  private drawGhosts(): void {
    for (const g of this.effects.ghosts.items) {
      const t = (this.now - g.born) / GHOST_LIFE;
      if (t >= 1) continue;
      const alpha = 0.6 * (1 - Math.max(0, t));
      const s = g.shape;
      if (s.kind === ShapeKind.Circle) {
        this.drawZone(s.x, s.y, s.r, g.color, alpha);
        if (g.weapon !== null) this.drawEmblem(g.weapon, s.x, s.y, s.r, g.color, alpha * 1.6);
      } else if (g.weapon !== null && this.drawImage(g.weapon, s, s.x, s.y, g.color, alpha * 1.6)) {
        continue;
      } else if (s.kind === ShapeKind.Obb || s.kind === ShapeKind.Aabb) {
        const frame = this.atlas.frame(systemLooks.slab);
        this.zones.add(frame.texture, s.x, s.y, s.hw / frame.unit, s.hh / frame.unit, s.angle, g.color, alpha);
      } else this.drawVector(s, s.x, s.y, g.color, alpha);
    }
  }

  private drawBar(x: number, y: number, width: number, ratio: number, color: number): void {
    const { pixel } = this.atlas;
    const w = pixel.width;
    const filled = width * Math.min(1, Math.max(0, ratio));
    this.overlays.add(pixel, x, y, (width + 2) / w, 6 / w, 0, 0x140f1a, 0.85);
    this.overlays.add(pixel, x - (width - filled) / 2, y, filled / w, 4 / w, 0, color, 1);
  }

  // ---- 其他 ----

  private visual(kind: LookKind, def: ModuleDef): Visual {
    let v = this.cache.get(def);
    if (v === undefined) {
      const look = resolveLook(kind, def.id, def.tags);
      v = { look, frame: this.atlas.frame(look), hpBar: def.kind === 'enemy' && showsHpBar(look, def.radius, def.tags) };
      this.cache.set(def, v);
    }
    return v;
  }

  private listen(): void {
    const { events } = this.game;
    this.unsubscribe.push(
      events.on('hit', (info) => {
        const e = info.enemy!;
        if (!this.camera.sees(e.x, e.y, e.radius)) return;
        const { time } = this.game;
        const last = this.flashes.get(e.uid);
        if (last === undefined || time - last >= FLASH_INTERVAL) this.flashes.set(e.uid, time);
        this.effects.number(time, e.x + jitter(e), e.y - e.radius, info.dealt, info.crit ? CRIT_COLOR : 0xffffff, info.crit ? 24 : 16);
      }),
      events.on('kill', (info) => {
        const e = info.enemy!;
        if (!this.camera.sees(e.x, e.y, e.radius)) return;
        const { look, frame } = this.visual('enemy', e.def);
        this.effects.puff(this.game.time, e.x, e.y, frame.flash, (e.radius * (look.scale ?? 1)) / frame.unit, look.tint ?? e.def.color);
      }),
      events.on('attackRemoved', ({ attack: a }) => {
        // 存活極短的靜止攻擊（爆炸、落雷）在兩幀之間就消失，留下殘影才看得到
        if (a.vx !== 0 || a.vy !== 0 || a.delay > 0 || a.age > GHOST_MAX_AGE) return;
        this.effects.ghost(this.game.time, a);
      }),
      events.on('enemyRemoved', ({ enemy }) => void this.flashes.delete(enemy.uid)),
      events.on('damageTaken', (info) => {
        const { player, time } = this.game;
        this.effects.number(time, player.x, player.y - 24, info.dealt, 0xff5a5a, 22, '-');
      }),
      events.on('healed', ({ amount }) => {
        const { player, time } = this.game;
        if (amount >= 1) this.effects.number(time, player.x, player.y - 24, amount, 0x6be07a, 20, '+');
      }),
    );
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 連續命中的數字稍微錯開。 */
function jitter(e: Enemy): number {
  return ((e.age * 7) % 13) - 6;
}

function showsHpBar(look: Look, radius: number, tags: readonly string[] = []): boolean {
  if (look.hpBar !== undefined) return look.hpBar === 'hurt';
  return radius >= HP_BAR_MIN_RADIUS || tags.includes('boss') || tags.includes('elite');
}

/** 背景格線：細格 64、粗格 256 單位，並有明暗棋盤，移動時看得出速度與方向。 */
function groundTexture(): Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#1b1625';
  c.fillRect(0, 0, size, size);
  c.fillStyle = '#1f1a2b';
  c.fillRect(0, 0, 256, 256);
  c.fillRect(256, 256, 256, 256);
  for (let i = 0; i < size; i += 64) {
    c.fillStyle = i % 256 === 0 ? '#3a3150' : '#272036';
    const w = i % 256 === 0 ? 2 : 1;
    c.fillRect(i, 0, w, size);
    c.fillRect(0, i, size, w);
  }
  return new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'linear', addressMode: 'repeat' }) });
}
