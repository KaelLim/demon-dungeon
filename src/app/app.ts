// 應用程式流程：角色選擇 → 遊戲 → 結算，以及主迴圈。
// 畫面上該顯示哪個選單，每幀由 game.state 推導，不另外維護一份狀態。

import type { Application } from 'pixi.js';
import { Game, type ModuleDef, type WaveDef } from '../core';
import { Atlas, GameView, resolveLook, systemLooks } from '../render';
import { moduleName, t } from '../strings';
import {
  Hud, activateFocus, moveFocus, pauseScreen, resultScreen, titleScreen, upgradeScreen, type IconKind, type WeaponDamage,
} from '../ui';
import type { DebugPanel } from './debugPanel';
import { Input, type Action } from './input';
import { FixedStepper } from './loop';
import { Perf } from './perf';
import { RunStats } from './runStats';

const DURATIONS = [300, 600, 900, 1200, 1800] as const;
const DEFAULT_DURATION = 900;
/** 每幀最多花在模擬上的毫秒數；快轉或跑不動時放慢遊戲而不是卡死。 */
const STEP_BUDGET_MS = 30;

export interface Session {
  readonly game: Game;
  readonly view: GameView;
  readonly hud: Hud;
  readonly stats: RunStats;
}

export interface DebugSettings {
  timeScale: number;
  god: boolean;
  hitboxes: boolean;
  visuals: boolean;
  readonly overlay: { body: boolean; hurt: boolean; attack: boolean; pickup: boolean };
}

export class App {
  session: Session | null = null;
  readonly perf = new Perf();
  readonly debug: DebugSettings = {
    timeScale: 1, god: false, hitboxes: false, visuals: true,
    overlay: { body: true, hurt: true, attack: true, pickup: true },
  };
  readonly content: Readonly<Record<string, ModuleDef>>;

  private readonly pixi: Application;
  private readonly atlas: Atlas;
  private readonly ui: HTMLElement;
  private readonly input = new Input((a) => this.act(a));
  private readonly stepper = new FixedStepper();
  private readonly modules: ReadonlyMap<string, ModuleDef>;
  private screen: HTMLElement | null = null;
  /** 目前選單對應的內容；改變時才重建。 */
  private screenKey: unknown = null;
  private duration: number;
  private characterId: string | undefined;
  private waveId: string | undefined;
  private readonly fixedSeed: string | null;
  private panel: DebugPanel | null = null;
  private panelLoading = false;
  private lastFrame = 0;
  /** 正在逐格檢查；暫停畫面讓出場景，繼續遊戲後結束。 */
  private inspecting = false;

  constructor(pixi: Application, atlas: Atlas, content: Readonly<Record<string, ModuleDef>>, ui: HTMLElement, params: URLSearchParams) {
    this.pixi = pixi;
    this.atlas = atlas;
    this.content = content;
    this.ui = ui;
    this.modules = new Map(Object.values(content).map((m) => [`${m.kind}:${m.id}`, m]));
    this.fixedSeed = params.get('seed');
    this.waveId = this.waves.find((w) => w.id === params.get('wave'))?.id ?? this.waves[0]?.id;
    const duration = Number(params.get('duration'));
    this.duration = duration > 0 ? duration : DEFAULT_DURATION;
  }

  /** 全部波次表，依 id 排序（與核心的預設順序相同）。 */
  private get waves(): readonly WaveDef[] {
    return Object.values(this.content).filter((m) => m.kind === 'wave').sort((a, b) => (a.id < b.id ? -1 : 1));
  }

  start(): void {
    this.input.attach(window);
    // 切走視窗時自動暫停
    window.addEventListener('blur', () => this.session?.game.pause());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.session?.game.pause();
    });
    this.showTitle();
    const frame = (now: number): void => {
      requestAnimationFrame(frame);
      this.frame(now);
    };
    requestAnimationFrame(frame);
  }

  // ---- 流程 ----

  startGame(characterId: string | undefined): void {
    this.endSession();
    this.characterId = characterId;
    const game = new Game({
      content: this.content,
      seed: this.fixedSeed ?? Math.floor(Math.random() * 2 ** 32),
      characterId,
      waveId: this.waveId,
      duration: this.duration,
      onWarn: (message) => console.warn(message),
    });
    // 除錯用的無敵：掛在管線最前面，關閉時完全不介入
    game.damage.add('pre', (info) => {
      if (this.debug.god && info.enemy === null) info.cancelled = true;
    }, -1000);
    const view = new GameView(game, this.atlas);
    const hud = new Hud(game, this.icon);
    this.pixi.stage.addChild(view.root);
    this.ui.prepend(hud.root);
    this.session = { game, view, hud, stats: new RunStats(game) };
    this.stepper.reset();
    this.setScreen(null, 'running');
    this.panel?.rebuild();
  }

  showTitle(): void {
    this.endSession();
    const characters = Object.values(this.content).filter((m) => m.kind === 'character');
    this.setScreen(
      titleScreen({
        characters,
        waves: this.waves,
        waveId: this.waveId,
        durations: DURATIONS,
        duration: this.duration,
        icons: this.icon,
        onStart: (id) => this.startGame(id),
        onWave: (id) => void (this.waveId = id),
        onDuration: (seconds) => void (this.duration = seconds),
      }),
      'title',
    );
    this.panel?.rebuild();
  }

  private endSession(): void {
    const ended = this.session;
    this.session = null;
    ended?.hud.destroy();
    ended?.view.destroy();
  }

  // ---- 主迴圈 ----

  private frame(now: number): void {
    const seconds = this.lastFrame === 0 ? 0 : (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    this.input.poll(navigator.getGamepads());
    const { session, debug, pixi } = this;
    let renderMs = 0;
    if (session !== null) {
      const { game, view, hud } = session;
      const started = performance.now();
      const alpha = this.stepper.advance(seconds, debug.timeScale, this.step, () => performance.now() - started < STEP_BUDGET_MS);
      view.showHitboxes = debug.hitboxes;
      view.showVisuals = debug.visuals;
      Object.assign(view.overlay.options, debug.overlay);
      const renderStart = performance.now();
      // 停住時畫出目前這一步，圖與 hitbox 才是剛算完的位置
      view.draw(game.state === 'running' && debug.timeScale > 0 ? alpha : 1, pixi.screen.width, pixi.screen.height);
      pixi.render();
      renderMs = performance.now() - renderStart;
      hud.update();
      this.syncScreen(session);
    }
    this.perf.frame(now, renderMs);
    this.panel?.update(now);
  }

  /** 前進一步並量測時間。 */
  private readonly step = (): boolean => {
    const { session, input } = this;
    if (session === null) return false;
    const { game } = session;
    game.input.moveX = input.moveX;
    game.input.moveY = input.moveY;
    const started = performance.now();
    if (!game.step()) return false;
    this.perf.step(performance.now() - started);
    return true;
  };

  /** 前進一步並停住，供逐格檢查 hitbox。時間倍率為 0 時本來就停住，不必暫停。 */
  stepOnce(): void {
    const game = this.session?.game;
    if (game === undefined || (game.state !== 'running' && !game.resume())) return;
    this.step();
    if (this.debug.timeScale > 0) this.inspecting = game.pause();
  }

  // ---- 選單 ----

  /** 依 game.state 顯示對應的選單。 */
  private syncScreen({ game, stats }: Session): void {
    const key = game.state === 'levelup' ? game.upgradeOptions : game.state;
    if (game.state === 'running') this.inspecting = false;
    if (key !== this.screenKey) this.openScreen(game, stats, key);
    // 看 hitbox 時暫停畫面不可蓋住場景
    if (game.state === 'paused') this.screen?.classList.toggle('inspect', this.inspecting || this.debug.hitboxes);
  }

  private openScreen(game: Game, stats: RunStats, key: unknown): void {
    switch (game.state) {
      case 'running':
        this.setScreen(null, key);
        break;
      case 'levelup':
        this.setScreen(upgradeScreen(game, this.icon), key);
        break;
      case 'paused':
        this.setScreen(pauseScreen(() => void game.resume(), () => this.showTitle()), key);
        break;
      case 'gameover':
        this.setScreen(
          resultScreen(
            game, stats.damageTaken, this.weaponDamage(game, stats),
            () => this.startGame(this.characterId), () => this.showTitle(),
          ),
          key,
        );
        break;
    }
  }

  private setScreen(node: HTMLElement | null, key: unknown): void {
    this.screen?.remove();
    this.screen = node;
    this.screenKey = key;
    if (node === null) {
      // 焦點留在已移除的按鈕上會讓空白鍵失去作用對象
      if (document.activeElement instanceof HTMLElement && this.ui.contains(document.activeElement)) document.activeElement.blur();
      return;
    }
    this.ui.append(node);
    node.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }

  private act(action: Action): void {
    const game = this.session?.game;
    switch (action.type) {
      case 'togglePanel':
        void this.togglePanel();
        return;
      case 'toggleHitboxes':
        this.debug.hitboxes = !this.debug.hitboxes;
        this.panel?.refresh();
        return;
      case 'pause':
        if (game !== undefined && !game.pause()) game.resume();
        return;
      case 'back':
        game?.resume();
        return;
      case 'move':
        if (this.screen !== null) moveFocus(this.screen, action.direction);
        return;
      case 'confirm':
        if (this.screen !== null) activateFocus(this.screen);
        return;
      case 'digit':
        // 走按鈕點擊，放逐模式下的行為才會一致
        if (game?.state === 'levelup') this.screen?.querySelectorAll<HTMLButtonElement>('.card')[action.index]?.click();
        return;
    }
  }

  private weaponDamage(game: Game, stats: RunStats): WeaponDamage[] {
    const rows: WeaponDamage[] = [];
    let other = 0;
    for (const [source, damage] of stats.damage) {
      const id = source.startsWith('weapon:') ? source.slice('weapon:'.length) : null;
      if (id === null) other += damage;
      else {
        rows.push({
          name: moduleName('weapon', id), icon: this.icon('weapon', id), damage,
          seconds: stats.held.seconds(id),
        });
      }
    }
    rows.sort((a, b) => b.damage - a.damage);
    if (other > 0) rows.push({ name: t('result.other'), icon: null, damage: other, seconds: game.time });
    return rows;
  }

  private readonly icon = (kind: IconKind, id: string): string => {
    if (kind === 'gold' || kind === 'heal') return this.atlas.icon(systemLooks[kind], 0xffffff);
    const def = this.modules.get(`${kind}:${id}`);
    const color = def !== undefined && 'color' in def ? def.color : 0xffffff;
    return this.atlas.icon(resolveLook(kind, id, def?.tags), color);
  };

  // ---- 除錯面板 ----

  /** 第一次開啟才載入，正式遊玩不會下載 Tweakpane。 */
  async togglePanel(): Promise<void> {
    if (this.panel !== null) {
      this.panel.toggle();
      return;
    }
    if (this.panelLoading) return;
    this.panelLoading = true;
    const { DebugPanel } = await import('./debugPanel');
    this.panel = new DebugPanel(this);
  }
}
