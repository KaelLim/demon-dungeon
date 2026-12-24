// 戰鬥：攻擊的移動與命中、接觸傷害、傷害結算。

import { DT, Layer } from './config';
import { DamageInfo } from './damage';
import type { Attack, Enemy } from './entities';
import type { Game } from './game';
import { ShapeKind, circleSweepEntry, createShape, overlaps, setCapsule, setShapeAngle, type Shape } from './shapes';

/** 傷害互相觸發的層數上限，避免 hook 互相呼叫造成無窮遞迴。 */
const MAX_DEPTH = 32;
/** 命中紀錄超過此數時，定期清掉已過期的，避免長壽的區域無限累積。 */
const HITS_PRUNE_SIZE = 256;
const HITS_PRUNE_EVERY = 64;
/** 非圓形掃掠每步最多分成幾段。 */
const MAX_SWEEP_SEGMENTS = 64;
/** 非圓形攻擊以二分法找接觸點的次數；誤差為該段路徑的 1/1024。 */
const ENTRY_ITERATIONS = 10;

export class Combat {
  private readonly game: Game;
  // 傷害可能在 hook 內再觸發傷害，因此每一層各用一個 DamageInfo
  private readonly infos: DamageInfo[] = [];
  private depth = 0;
  private readonly swept: Shape = createShape();
  private readonly targets: Enemy[] = [];
  private readonly order: number[] = [];

  constructor(game: Game) {
    this.game = game;
    game.damage.add('apply', applyHp);
  }

  // ---- 每步 ----

  stepAttacks(): void {
    const { attacks } = this.game;
    // 途中新生成的攻擊從下一步開始處理
    const n = attacks.activeCount;
    // 本局途中結束就停下，結算後不再有命中與擊殺
    for (let i = 0; i < n && this.game.state !== 'gameover'; i++) {
      const a = attacks.at(i);
      if (a.alive) this.stepAttack(a);
    }
  }

  stepContact(): void {
    const { game } = this;
    const { player } = game;
    if (player.invuln > 0 || game.state === 'gameover') return;
    const { targets } = this;
    let n = game.enemySystem.query(player.hurt, targets, Layer.EnemyBody);
    // 同時碰到多隻時由最痛的那隻造成傷害，結果與走訪順序無關
    while (n > 0) {
      let worst = -1;
      for (let i = 0; i < n; i++) {
        const e = targets[i]!;
        if (e.contactTimer > 0 || e.damage <= 0) continue;
        const w = targets[worst];
        if (w === undefined || e.damage > w.damage || (e.damage === w.damage && e.uid < w.uid)) worst = i;
      }
      if (worst < 0) return;
      const e = targets[worst]!;
      e.contactTimer = game.config.contactIntervalSteps;
      const info = this.beginPlayerHit(e.damage, `enemy:${e.def.id}`, e);
      this.resolve(info);
      if (!info.attackerDisabled) return;
      // 牠此刻無法造成傷害（例如冰凍）：當作沒碰到，換下一隻
      e.contactTimer = 0;
      targets[worst] = targets[--n]!;
    }
  }

  private stepAttack(a: Attack): void {
    const { game } = this;
    a.px = a.x;
    a.py = a.y;
    a.pangle = a.angle;
    if (a.delay > 0) {
      // 施放者被定住時，預警一併暫停；施放者死亡則照常生效
      if (a.owner !== null && a.owner.held && a.owner.alive && a.owner.uid === a.ownerUid) return;
      a.delay--;
      if (a.follow) this.followPlayer(a);
      this.placeShape(a);
      return;
    }
    a.age++;
    a.onStep?.(game, a);
    if (!a.alive) return;
    a.vx += a.ax * DT;
    a.vy += a.ay * DT;
    a.x += a.vx * DT;
    a.y += a.vy * DT;
    a.angle += a.spin * DT;
    if (a.follow) {
      this.followPlayer(a);
      // 第一步沒有「前一步的偏移」，避免內插與掃掠從玩家中心拉出一條線
      if (a.age === 1) {
        a.px = a.x;
        a.py = a.y;
      }
    }
    this.placeShape(a);

    const { shape } = a;
    if (!a.sweep || (a.x === a.px && a.y === a.py)) this.hitTargets(a, shape, 0, 1);
    else if (shape.kind === ShapeKind.Circle) {
      this.hitTargets(a, setCapsule(this.swept, a.px, a.py, a.x, a.y, shape.r), 0, 1);
    } else this.sweepSegments(a);
    if (a.alive && --a.life <= 0) this.expire(a);
    if (a.hits.size > HITS_PRUNE_SIZE && a.hitInterval > 0 && a.age % HITS_PRUNE_EVERY === 0) this.pruneHits(a);
  }

  /** 非圓形的掃掠：沿路徑分段放置形狀，每段不超過形狀的厚度。 */
  private sweepSegments(a: Attack): void {
    const { shape } = a;
    const dx = a.x - a.px;
    const dy = a.y - a.py;
    const step = Math.max(1, coreRadius(shape));
    const n = Math.min(MAX_SWEEP_SEGMENTS, Math.ceil(Math.sqrt(dx * dx + dy * dy) / step));
    for (let i = 1; i <= n && a.alive; i++) {
      const t = i / n;
      shape.x = a.px + dx * t;
      shape.y = a.py + dy * t;
      this.hitTargets(a, shape, (i - 1) / n, t);
    }
  }

  /** from、to 為這次判定涵蓋的路徑區段，以本步位移的比例表示。 */
  private hitTargets(a: Attack, shape: Shape, from: number, to: number): void {
    if ((a.mask & Layer.EnemyHurt) !== 0) this.hitEnemies(a, shape, from, to);
    if (a.alive && (a.mask & Layer.PlayerHurt) !== 0) this.hitPlayer(a, shape);
  }

  private hitPlayer(a: Attack, shape: Shape): void {
    const { player, state } = this.game;
    if (player.invuln > 0 || state === 'gameover' || !this.canHit(a, 0) || !overlaps(shape, player.hurt)) return;
    const info = this.begin();
    info.attack = a;
    info.sourceId = a.sourceId;
    info.tags = a.tags;
    info.base = a.damage;
    info.knockback = a.knockback;
    if (a.vx !== 0 || a.vy !== 0) setDirection(info, a.vx, a.vy);
    else setDirection(info, player.x - a.x, player.y - a.y);
    this.resolve(info);
    this.registerHit(a, 0, null);
  }

  private pruneHits(a: Attack): void {
    const now = this.game.stepCount;
    for (const [uid, next] of a.hits) if (next <= now) a.hits.delete(uid);
  }

  private followPlayer(a: Attack): void {
    a.x = this.game.player.x + a.offsetX;
    a.y = this.game.player.y + a.offsetY;
  }

  private placeShape(a: Attack): void {
    const s = a.shape;
    s.x = a.x;
    s.y = a.y;
    if ((s.kind === ShapeKind.Obb || s.kind === ShapeKind.Sector) && s.angle !== a.angle) setShapeAngle(s, a.angle);
  }

  private hitEnemies(a: Attack, shape: Shape, from: number, to: number): void {
    const { targets } = this;
    const found = this.game.enemySystem.query(shape, targets, Layer.EnemyHurt);
    // 先濾掉還不能再次命中的，剩下的才需要排序
    let n = 0;
    for (let i = 0; i < found; i++) {
      const e = targets[i]!;
      if (this.canHit(a, e.uid)) targets[n++] = e;
    }
    // 穿透次數有限時，先碰到的先命中
    if (n > 1 && a.pierce < n) this.sortByReach(a, n, from, to);
    for (let i = 0; i < n && a.alive; i++) {
      const e = targets[i]!;
      if (!e.alive) continue; // 可能已被前一個目標的連鎖效果殺死
      const info = this.begin();
      info.enemy = e;
      info.attack = a;
      info.sourceId = a.sourceId;
      info.tags = a.tags;
      info.base = a.damage;
      info.knockback = a.knockback;
      this.setPlayerCrit(info, a.critChance, a.critMult);
      // 會移動的攻擊沿行進方向擊退，其餘由中心向外
      if (a.vx !== 0 || a.vy !== 0) setDirection(info, a.vx, a.vy);
      else setDirection(info, e.x - a.x, e.y - a.y);
      this.resolve(info);
      this.registerHit(a, e.uid, e);
    }
  }

  /** 依沿途先後（靜止時依距離）排序 targets 的前 n 個。數量通常很少，用插入排序避免配置。 */
  private sortByReach(a: Attack, n: number, from: number, to: number): void {
    const { targets, order } = this;
    const dx = a.x - a.px;
    const dy = a.y - a.py;
    for (let i = 0; i < n; i++) {
      const e = targets[i]!;
      let key: number;
      if (dx === 0 && dy === 0) key = (e.x - a.x) ** 2 + (e.y - a.y) ** 2;
      else if (a.shape.kind === ShapeKind.Circle) key = circleSweepEntry(a.px, a.py, dx, dy, a.shape.r, e.hurt);
      else key = this.entryBySearch(a, e.hurt, from, to);
      let j = i - 1;
      while (j >= 0 && (order[j]! > key || (order[j] === key && targets[j]!.uid > e.uid))) {
        order[j + 1] = order[j]!;
        targets[j + 1] = targets[j]!;
        j--;
      }
      order[j + 1] = key;
      targets[j + 1] = e;
    }
  }

  /** 非圓形攻擊首次碰到 target 的路徑比例；已知在 to 時重疊。 */
  private entryBySearch(a: Attack, target: Readonly<Shape>, from: number, to: number): number {
    const { shape } = a;
    const { x, y } = shape;
    const touches = (t: number): boolean => {
      shape.x = a.px + (a.x - a.px) * t;
      shape.y = a.py + (a.y - a.py) * t;
      return overlaps(shape, target);
    };
    let lo = from;
    let hi = to;
    if (touches(lo)) hi = lo;
    else {
      for (let i = 0; i < ENTRY_ITERATIONS; i++) {
        const mid = (lo + hi) / 2;
        if (touches(mid)) hi = mid;
        else lo = mid;
      }
    }
    shape.x = x;
    shape.y = y;
    return hi;
  }

  // uid 0 保留給玩家
  private canHit(a: Attack, uid: number): boolean {
    const next = a.hits.get(uid);
    return next === undefined || this.game.stepCount >= next;
  }

  private registerHit(a: Attack, uid: number, enemy: Enemy | null): void {
    const now = this.game.stepCount;
    a.hits.set(uid, a.hitInterval > 0 ? now + a.hitInterval : Infinity);
    a.onHit?.(this.game, a, enemy);
    if (a.alive && --a.pierce < 0) this.expire(a);
  }

  private expire(a: Attack): void {
    a.alive = false;
    a.onExpire?.(this.game, a);
  }

  // ---- 直接傷害 ----

  /** 不經由攻擊實體，直接傷害怪物（落雷、炸彈、持續傷害）。回傳實際扣血量。 */
  damageEnemy(enemy: Enemy, amount: number, sourceId: string, tags?: readonly string[]): number {
    if (!enemy.alive) return 0;
    const info = this.begin();
    info.enemy = enemy;
    info.sourceId = sourceId;
    if (tags !== undefined) info.tags = tags;
    info.base = amount;
    setDirection(info, enemy.x - this.game.player.x, enemy.y - this.game.player.y);
    return this.resolve(info);
  }

  /** 直接傷害玩家；無敵時無效。回傳實際扣血量。 */
  damagePlayer(amount: number, sourceId: string, attacker: Enemy | null = null): number {
    const { player, state } = this.game;
    if (player.invuln > 0 || state === 'gameover') return 0;
    return this.resolve(this.beginPlayerHit(amount, sourceId, attacker));
  }

  private beginPlayerHit(amount: number, sourceId: string, attacker: Enemy | null): DamageInfo {
    const { player } = this.game;
    const info = this.begin();
    info.sourceId = sourceId;
    info.attacker = attacker;
    info.base = amount;
    if (attacker !== null) setDirection(info, player.x - attacker.x, player.y - attacker.y);
    return info;
  }

  /** 填入暴擊率；直接傷害預設為 0，不會暴擊。 */
  private setPlayerCrit(info: DamageInfo, chance: number, mult: number): void {
    const { stats } = this.game.player;
    info.critChance = stats.get('critChance') + chance;
    info.critMult = stats.get('critMult') + mult;
  }

  // ---- 結算 ----

  private begin(): DamageInfo {
    let info = this.infos[this.depth];
    if (info === undefined) this.infos.push((info = new DamageInfo()));
    info.reset();
    return info;
  }

  private resolve(info: DamageInfo): number {
    const { game } = this;
    if (this.depth >= MAX_DEPTH) {
      game.registry.warn(`傷害連鎖超過 ${MAX_DEPTH} 層，已中止：${info.sourceId}`);
      return 0;
    }
    const { damage, events } = game;
    const { enemy } = info;
    this.depth++;
    try {
      info.amount = info.base;
      damage.run('pre', info, game);
      damage.run('crit', info, game);
      damage.run('mitigation', info, game);
      damage.run('final', info, game);
      if (info.cancelled || (enemy !== null && !enemy.alive)) return 0;
      if (!(info.amount > 0)) info.amount = 0;
      damage.run('apply', info, game);
      if (info.cancelled) return 0;
      damage.run('post', info, game);
      if (enemy === null) {
        events.emit('damageTaken', info);
        if (game.player.hp <= 0) game.handlePlayerDeath();
      } else {
        events.emit('hit', info);
        if (enemy.alive && enemy.hp <= 0) this.kill(enemy, info);
      }
      return info.dealt;
    } finally {
      this.depth--;
    }
  }

  private kill(enemy: Enemy, info: DamageInfo): void {
    const { game } = this;
    enemy.alive = false;
    game.player.kills++;
    enemy.def.onDeath?.(game, enemy, info);
    game.pickupSystem.dropLoot(enemy);
    game.events.emit('kill', info);
    game.events.emit('enemyRemoved', { enemy });
  }
}

function applyHp(info: DamageInfo, game: Game): void {
  const target = info.enemy ?? game.player;
  info.dealt = Math.min(info.amount, Math.max(0, target.hp));
  target.hp -= info.amount;
  if (info.enemy === null && info.amount > 0) {
    game.player.hp = Math.max(0, game.player.hp);
    game.player.invuln = Math.max(game.player.invuln, game.config.playerInvulnSteps);
  }
}

/** 以錨點為中心、必定落在形狀內的半徑（概略）；扇形與環形的錨點附近不一定有面積，取 0。 */
function coreRadius(s: Readonly<Shape>): number {
  if (s.kind === ShapeKind.Circle || s.kind === ShapeKind.Capsule) return s.r;
  return s.kind === ShapeKind.Aabb || s.kind === ShapeKind.Obb ? Math.min(s.hw, s.hh) : 0;
}

function setDirection(info: DamageInfo, x: number, y: number): void {
  const len = Math.sqrt(x * x + y * y);
  info.dirX = len > 0 ? x / len : 1;
  info.dirY = len > 0 ? y / len : 0;
}
