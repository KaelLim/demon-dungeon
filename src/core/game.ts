// 遊戲主體：狀態機、每步順序、實體生成。詳見 docs/ARCHITECTURE.md。

import { Combat } from './combat';
import { DEFAULT_CONFIG, DT, type GameConfig } from './config';
import { DamagePipeline } from './damage';
import { Director } from './director';
import { EnemySystem } from './enemySystem';
import { Attack, Player, initEnemy, resetAttack, type Enemy, type Pickup } from './entities';
import { EventBus, type Unsubscribe } from './events';
import type { GameEvents } from './gameEvents';
import { Mechanics } from './mechanics';
import type { CharacterDef, ModuleKind, ModuleOf } from './modules';
import { PickupSystem } from './pickupSystem';
import { Pool } from './pool';
import { Progression } from './progression';
import { Registry, type ContentSource } from './registry';
import { Rng } from './rng';
import { WeaponSystem } from './weaponSystem';

/** running：模擬中。levelup：等待升級選擇。paused：玩家暫停。gameover：已結束。 */
export type GameState = 'running' | 'levelup' | 'paused' | 'gameover';
export type GameResult = 'victory' | 'defeat';

export interface GameOptions {
  readonly content: ContentSource;
  readonly seed: number | string;
  /** 省略時使用 id 排序最前的角色。 */
  readonly characterId?: string;
  /** 省略時使用 id 排序最前的波次表；有多張可選時會警告。 */
  readonly waveId?: string;
  /** 本局長度（秒）；省略時依波次表。 */
  readonly duration?: number;
  readonly config?: Partial<GameConfig>;
  /** 模組缺漏等警告的輸出處；警告也會存入 game.warnings。 */
  readonly onWarn?: (message: string) => void;
}

export class Game {
  readonly seed: number | string;
  readonly config: Readonly<GameConfig>;
  readonly warnings: string[] = [];
  readonly registry: Registry;
  readonly events = new EventBus<GameEvents>();
  readonly damage = new DamagePipeline();
  readonly player = new Player();
  readonly attacks = new Pool(() => new Attack(), resetAttack);
  readonly enemySystem: EnemySystem;
  readonly pickupSystem: PickupSystem;
  readonly weaponSystem: WeaponSystem;
  readonly combat: Combat;
  readonly progression: Progression;
  readonly mechanics: Mechanics;
  readonly director: Director;
  readonly character: CharacterDef | undefined;

  /** 移動輸入，長度超過 1 會被縮短。在呼叫 step 之前設定。 */
  readonly input = { moveX: 0, moveY: 0 };

  private _state: GameState = 'running';
  private _result: GameResult | null = null;
  private _stepCount = 0;
  private uidCounter = 0;
  private readonly rngs = new Map<string, Rng>();
  private readonly rootRng: Rng;
  private deathHooks: readonly (() => boolean)[] = [];
  private readonly removedAttack: { attack: Attack } = { attack: new Attack() };

  constructor(options: GameOptions) {
    this.seed = options.seed;
    this.rootRng = new Rng(options.seed);
    this.config = { ...DEFAULT_CONFIG, ...options.config };
    if (options.duration !== undefined && !(options.duration > 0)) {
      throw new RangeError(`本局長度必須大於 0：${options.duration}`);
    }
    this.registry = new Registry(options.content, (message) => {
      this.warnings.push(message);
      options.onWarn?.(message);
    });
    this.registry.checkReferences();

    this.enemySystem = new EnemySystem(this);
    this.pickupSystem = new PickupSystem(this);
    this.weaponSystem = new WeaponSystem(this);
    this.combat = new Combat(this);
    this.progression = new Progression(this);
    this.mechanics = new Mechanics(this);
    const wave = this.pick('wave', options.waveId);
    if (options.waveId === undefined && wave !== undefined && this.registry.list('wave').length > 1) {
      this.registry.warn(`有多張波次表但未指定 waveId，使用 id 排序最前的 ${wave.id}`);
    }
    this.director = new Director(this, wave, options.duration);
    this.character = this.pick('character', options.characterId);

    for (const m of this.registry.list('mechanic')) {
      if (m.enabledByDefault !== false) this.mechanics.enable(m.id);
    }
    this.applyCharacterModifiers();
    this.syncMaxHp();
    this.equipStartingWeapon();
  }

  // ---- 狀態 ----

  get state(): GameState {
    return this._state;
  }

  /** 結束前為 null。 */
  get result(): GameResult | null {
    return this._result;
  }

  get stepCount(): number {
    return this._stepCount;
  }

  /** 已模擬的秒數，不含暫停與升級選單。 */
  get time(): number {
    return this._stepCount * DT;
  }

  get enemies(): Pool<Enemy> {
    return this.enemySystem.pool;
  }

  get pickups(): Pool<Pickup> {
    return this.pickupSystem.pool;
  }

  /** 供核心系統切換狀態；外部請用 pause、resume、chooseUpgrade 等。 */
  setState(to: GameState): void {
    const from = this._state;
    if (from === to || from === 'gameover') return;
    this._state = to;
    this.events.emit('stateChanged', { from, to });
  }

  pause(): boolean {
    if (this._state !== 'running') return false;
    this.setState('paused');
    return true;
  }

  resume(): boolean {
    if (this._state !== 'paused') return false;
    this.setState('running');
    return true;
  }

  finish(result: GameResult): void {
    if (this._state === 'gameover') return;
    this._result = result;
    this.setState('gameover');
    this.events.emit('gameOver', { result });
  }

  // ---- 每步 ----

  /** 前進一步（1/60 秒）。不在 running 狀態時不做任何事並回傳 false。 */
  step(): boolean {
    if (this._state !== 'running') return false;
    this._stepCount++;
    this.stepPlayer();
    this.director.step();
    if (!this.over) this.stepWorld();
    this.removeDead();
    this.progression.offerIfPending();
    return true;
  }

  /** 導演之後的各階段。本局一旦結束就不再往下執行，否則結算後還會補血、升級。 */
  private stepWorld(): void {
    this.mechanics.step();
    this.enemySystem.step();
    this.weaponSystem.step();
    if (!this.over) this.combat.stepAttacks();
    if (!this.over) this.combat.stepContact();
    if (!this.over) this.pickupSystem.step();
  }

  private get over(): boolean {
    return this._state === 'gameover';
  }

  private stepPlayer(): void {
    const { player, input } = this;
    player.stats.tick();
    this.syncMaxHp();
    if (player.invuln > 0) player.invuln--;

    const mx = Number.isFinite(input.moveX) ? input.moveX : 0;
    const my = Number.isFinite(input.moveY) ? input.moveY : 0;
    const len = Math.sqrt(mx * mx + my * my);
    const speed = player.stats.get('moveSpeed') / Math.max(1, len);
    player.vx = mx * speed;
    player.vy = my * speed;
    if (len > 0) player.facing = Math.atan2(my, mx);
    if (mx !== 0) player.facingX = mx < 0 ? -1 : 1;
    player.px = player.x;
    player.py = player.y;
    player.x += player.vx * DT;
    player.y += player.vy * DT;
    player.hurt.x = player.x;
    player.hurt.y = player.y;
  }

  private removeDead(): void {
    this.enemies.releaseWhere(isDead);
    // 由後往前：交換移除時，搬過來的一定是已檢查過的
    for (let i = this.attacks.activeCount - 1; i >= 0; i--) {
      const a = this.attacks.at(i);
      if (a.alive) continue;
      this.removedAttack.attack = a;
      this.events.emit('attackRemoved', this.removedAttack);
      this.attacks.release(a);
    }
    this.pickups.releaseWhere(isDead);
  }

  // ---- 升級選單 ----

  get upgradeOptions(): Progression['options'] {
    return this.progression.options;
  }

  /** 選擇第 index 個升級。不在 levelup 狀態或索引無效時回傳 false。 */
  chooseUpgrade(index: number): boolean {
    return this.progression.choose(index);
  }

  reroll(): boolean {
    return this.progression.reroll();
  }

  skipUpgrade(): boolean {
    return this.progression.skip();
  }

  banishUpgrade(index: number): boolean {
    return this.progression.banish(index);
  }

  // ---- 實體 ----

  /**
   * 生成怪物，血量、傷害、速度套用目前的時間成長與 curse。達上限或 id 不存在時回傳 null。
   * ignoreCap 為 true 時無視數量上限，效果同定義上的 ignoreCap。
   */
  spawnEnemy(id: string, x: number, y: number, hpScale = 1, ignoreCap = false): Enemy | null {
    const def = this.registry.find('enemy', id, '生成怪物');
    if (def === undefined) return null;
    if (!ignoreCap && !def.ignoreCap && this.enemies.activeCount >= this.config.maxEnemies) return null;
    const e = this.enemies.acquire();
    initEnemy(e, def, this.nextUid(), x, y);
    e.hpScale = hpScale;
    e.hp = e.maxHp = def.hp * this.director.hpScale * hpScale;
    e.damage *= this.director.damageScale;
    e.speed *= this.director.speedScale;
    def.onSpawn?.(this, e);
    this.events.emit('enemySpawned', { enemy: e });
    return e;
  }

  /** 讓怪物直接消失：不算擊殺、不掉落。 */
  removeEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;
    enemy.alive = false;
    this.events.emit('enemyRemoved', { enemy });
  }

  /** 建立空白攻擊。一般請改用 helpers 的 fireProjectile、spawnArea、enemyShoot、enemyBlast。 */
  spawnAttack(x: number, y: number): Attack {
    const a = this.attacks.acquire();
    a.uid = this.nextUid();
    a.x = a.px = x;
    a.y = a.py = y;
    return a;
  }

  /** 生成掉落物；可能併入既有的一個並回傳它。id 不存在時回傳 null。 */
  spawnPickup(id: string, x: number, y: number, value?: number): Pickup | null {
    const def = this.registry.find('pickup', id, '生成掉落物');
    return def === undefined ? null : this.pickupSystem.spawn(def, x, y, value ?? def.value ?? 1);
  }

  // ---- 玩家 ----

  /** 回復生命，回傳實際回復量。 */
  heal(amount: number): number {
    const { player } = this;
    const healed = Math.max(0, Math.min(amount, player.maxHp - player.hp));
    if (healed === 0) return 0;
    player.hp += healed;
    this.events.emit('healed', { amount: healed });
    return healed;
  }

  /** 最大生命改變時按比例調整目前生命，因此加成移除後能還原，也不會被用來回血。 */
  syncMaxHp(): void {
    const { player } = this;
    const max = player.stats.get('maxHp');
    if (max === player.maxHp) return;
    player.hp = player.maxHp > 0 ? (player.hp * max) / player.maxHp : max;
    player.maxHp = max;
  }

  applyCharacterModifiers(): void {
    const c = this.character;
    if (c?.modifiers === undefined) return;
    this.player.stats.setSource(`character:${c.id}`, c.modifiers(this.player.level));
  }

  /** 掛上玩家死亡的攔截，規則見 MechanicContext.onPlayerDeath。回傳移除函式。 */
  onPlayerDeath(fn: () => boolean): Unsubscribe {
    const hook = (): boolean => fn(); // 同一函式重複掛上時也能各自移除
    this.deathHooks = [...this.deathHooks, hook];
    return () => {
      this.deathHooks = this.deathHooks.filter((h) => h !== hook);
    };
  }

  get deathHookCount(): number {
    return this.deathHooks.length;
  }

  /** 由傷害結算呼叫：沒有任何攔截救回時結束本局。撐過整條時間軸後才死亡算獲勝。 */
  handlePlayerDeath(): void {
    for (const hook of this.deathHooks) if (hook()) return;
    this.finish(this.director.ended ? 'victory' : 'defeat');
  }

  // ---- 其他 ----

  /** 具名亂數流。同一名稱固定回傳同一個流，各系統互不影響。 */
  rng(label: string): Rng {
    let rng = this.rngs.get(label);
    if (rng === undefined) this.rngs.set(label, (rng = this.rootRng.fork(label)));
    return rng;
  }

  /** 所有已使用的亂數流，供狀態雜湊。 */
  get rngStreams(): ReadonlyMap<string, Rng> {
    return this.rngs;
  }

  /** 實體唯一編號，由 1 起算；0 保留給玩家。 */
  nextUid(): number {
    return ++this.uidCounter;
  }

  /** 最近一次發出的 uid，供狀態雜湊。 */
  get lastUid(): number {
    return this.uidCounter;
  }

  /** 找指定模組；缺漏時警告並改用第一個可用的。 */
  private pick<K extends ModuleKind>(kind: K, id: string | undefined): ModuleOf<K> | undefined {
    const first = this.registry.list(kind)[0];
    if (first === undefined) this.registry.warn(`沒有任何 ${kind} 模組`);
    return id === undefined ? first : (this.registry.find(kind, id, '開局設定') ?? first);
  }

  private equipStartingWeapon(): void {
    const id = this.character?.startingWeapon;
    if (id !== undefined && this.progression.grantWeapon(id)) return;
    const fallback = this.registry.list('weapon').find((w) => !w.evolved);
    if (fallback === undefined) {
      this.registry.warn('沒有任何武器可作為初始武器');
      return;
    }
    this.registry.warn(`改以 ${fallback.id} 作為初始武器`);
    this.progression.grantWeapon(fallback.id);
  }
}

function isDead(entity: { readonly alive: boolean }): boolean {
  return !entity.alive;
}
