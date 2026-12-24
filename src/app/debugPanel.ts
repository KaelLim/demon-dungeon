// 除錯面板（Tweakpane）。每局重建一次，因為內容取決於該局的模組與數值。

import { Pane, type FolderApi } from 'tweakpane';
import { PLAYER_STATS, type Formation, type Game, type ModuleKind, type PlayerStat } from '../core';
import { moduleName, playerStatNames, t } from '../strings';
import { formatStat } from '../ui/format';
import type { App } from './app';

const UPDATE_MS = 250;
const STATS = Object.keys(PLAYER_STATS) as PlayerStat[];

export class DebugPanel {
  private readonly app: App;
  private readonly host = document.createElement('div');
  private pane: Pane | null = null;
  private lastUpdate = 0;
  private readonly monitor = { fps: 0, step: 0, stepMax: 0, render: 0, enemies: 0, attacks: 0, pickups: 0, time: 0, stats: '' };
  /** 選單目前的選項，重建面板後保留。 */
  private readonly pick = {
    weapon: '', passive: '', enemy: '', pickup: '', count: 20, hpScale: 1, formation: 'ring' as Formation,
  };
  private readonly open = new Map<string, boolean>();

  constructor(app: App) {
    this.app = app;
    this.host.className = 'debug-pane';
    document.body.append(this.host);
    this.rebuild();
  }

  toggle(): void {
    this.host.hidden = !this.host.hidden;
    this.host.style.display = this.host.hidden ? 'none' : '';
  }

  refresh(): void {
    this.pane?.refresh();
  }

  update(now: number): void {
    if (this.host.hidden || now - this.lastUpdate < UPDATE_MS) return;
    this.lastUpdate = now;
    const { perf, session } = this.app;
    const { monitor: m } = this;
    m.fps = perf.fps;
    m.step = perf.stepAverage;
    m.stepMax = perf.stepMax;
    m.render = perf.renderAverage;
    if (session !== null) {
      const { game } = session;
      m.enemies = game.enemies.activeCount;
      m.attacks = game.attacks.activeCount;
      m.pickups = game.pickups.activeCount;
      m.time = game.time;
      m.stats = STATS.map((s) => `${playerStatNames[s]}: ${formatStat(s, game.player.stats.get(s))}`).join('\n');
    }
  }

  rebuild(): void {
    this.pane?.dispose();
    const pane = new Pane({ title: t('debug.title'), container: this.host });
    this.pane = pane;
    this.buildPerf(this.folder(pane, t('debug.perf'), true));
    this.buildControl(this.folder(pane, t('debug.control'), true));
    this.buildHitbox(this.folder(pane, t('debug.hitbox'), false));
    const game = this.app.session?.game;
    if (game === undefined) return;
    this.buildPlayer(this.folder(pane, t('debug.player'), false), game);
    this.buildItems(this.folder(pane, t('debug.items'), true), game);
    this.buildSpawn(this.folder(pane, t('debug.spawn'), true), game);
    this.buildMechanics(this.folder(pane, t('debug.mechanics'), false), game);
    this.buildStats(this.folder(pane, t('debug.stats'), false), game);
  }

  private folder(parent: Pane | FolderApi, title: string, expanded: boolean): FolderApi {
    const f = parent.addFolder({ title, expanded: this.open.get(title) ?? expanded });
    f.on('fold', (e) => void this.open.set(title, e.expanded));
    return f;
  }

  private buildPerf(f: FolderApi): void {
    const { monitor: m } = this;
    const number = (key: 'fps' | 'step' | 'stepMax' | 'render' | 'enemies' | 'attacks' | 'pickups' | 'time', label: string, digits: number): void => {
      f.addBinding(m, key, { readonly: true, label, interval: UPDATE_MS, format: (v: number) => v.toFixed(digits) });
    };
    number('fps', t('debug.fps'), 0);
    number('step', t('debug.stepMs'), 2);
    number('stepMax', t('debug.stepMax'), 2);
    number('render', t('debug.renderMs'), 2);
    number('enemies', t('debug.enemies'), 0);
    number('attacks', t('debug.attacks'), 0);
    number('pickups', t('debug.pickups'), 0);
    number('time', t('debug.time'), 1);
  }

  private buildControl(f: FolderApi): void {
    const { debug } = this.app;
    f.addBinding(debug, 'timeScale', { label: t('debug.timeScale'), min: 0, max: 20, step: 0.1 });
    f.addBinding(debug, 'god', { label: t('debug.god') });
    f.addButton({ title: t('debug.step') }).on('click', () => this.app.stepOnce());
  }

  private buildHitbox(f: FolderApi): void {
    const { debug } = this.app;
    f.addBinding(debug, 'hitboxes', { label: t('debug.hitbox') });
    f.addBinding(debug.overlay, 'body', { label: t('debug.showBody') });
    f.addBinding(debug.overlay, 'hurt', { label: t('debug.showHurt') });
    f.addBinding(debug.overlay, 'attack', { label: t('debug.showAttack') });
    f.addBinding(debug.overlay, 'pickup', { label: t('debug.showPickup') });
    f.addBinding(debug, 'visuals', { label: t('debug.showVisuals') });
  }

  private buildPlayer(f: FolderApi, game: Game): void {
    const { progression, player } = game;
    const action = (title: string, run: () => void): void => void f.addButton({ title }).on('click', run);
    action(t('debug.levelUp'), () => {
      const growth = player.stats.get('growth');
      // 補一點點，避免除以 growth 後因浮點誤差差一點升級
      if (growth > 0) progression.gainXp((progression.xpToNext - player.xp) / growth + 1e-6);
    });
    action(t('debug.addGold'), () => progression.gainGold(100));
    action(t('debug.fullHeal'), () => void game.heal(player.maxHp));
    action(t('debug.hurt'), () => game.combat.damagePlayer(20, 'debug'));
    action(t('debug.chest'), () => void progression.openChest(1));
  }

  private buildItems(f: FolderApi, game: Game): void {
    const { progression } = game;
    const action = (title: string, run: () => void): void => void f.addButton({ title }).on('click', run);
    if (this.dropdown(f, game, 'weapon', t('debug.weapon'))) {
      action(t('debug.weaponAdd'), () => void progression.grantWeapon(this.pick.weapon));
      action(t('debug.weaponMax'), () => {
        while (progression.grantWeapon(this.pick.weapon));
      });
      action(t('debug.weaponRemove'), () => void progression.removeWeapon(this.pick.weapon));
    }
    if (this.dropdown(f, game, 'passive', t('debug.passive'))) {
      action(t('debug.passiveAdd'), () => void progression.grantPassive(this.pick.passive));
      action(t('debug.passiveRemove'), () => void progression.removePassive(this.pick.passive));
    }
  }

  private buildSpawn(f: FolderApi, game: Game): void {
    const { pick } = this;
    const action = (title: string, run: () => void): void => void f.addButton({ title }).on('click', run);
    if (this.dropdown(f, game, 'enemy', t('debug.enemy'))) {
      f.addBinding(pick, 'count', { label: t('debug.count'), min: 1, max: 1000, step: 1 });
      f.addBinding(pick, 'hpScale', { label: t('debug.hpScale'), min: 0.1, max: 100 });
      f.addBinding(pick, 'formation', {
        label: t('debug.formation'),
        options: {
          [t('debug.formation.ring')]: 'ring',
          [t('debug.formation.scatter')]: 'scatter',
          [t('debug.formation.cluster')]: 'cluster',
        },
      });
      action(t('debug.spawnEnemy'), () => {
        // 包圍陣縮到畫面內，方便立刻觀察
        game.director.spawnGroup(pick.enemy, pick.count, pick.formation, pick.formation === 'ring' ? 260 : undefined, pick.hpScale);
      });
      action(t('debug.killAll'), () => forEachEnemy(game, (e) => game.combat.damageEnemy(e, 1e12, 'debug')));
      action(t('debug.clearAll'), () => forEachEnemy(game, (e) => game.removeEnemy(e)));
    }
    if (this.dropdown(f, game, 'pickup', t('debug.pickup'))) {
      action(t('debug.spawnPickup'), () => void game.spawnPickup(pick.pickup, game.player.x + 90, game.player.y));
    }
  }

  private buildMechanics(f: FolderApi, game: Game): void {
    for (const { id } of game.registry.list('mechanic')) {
      const state = { on: game.mechanics.isEnabled(id) };
      f.addBinding(state, 'on', { label: moduleName('mechanic', id) }).on('change', (e) => {
        if (e.value) game.mechanics.enable(id);
        else game.mechanics.disable(id);
      });
    }
  }

  private buildStats(f: FolderApi, game: Game): void {
    const { stats } = game.player;
    const values = Object.fromEntries(STATS.map((s) => [s, stats.getBase(s)])) as Record<PlayerStat, number>;
    for (const stat of STATS) {
      const { base } = PLAYER_STATS[stat];
      const step = base >= 10 ? 1 : 0.05;
      f.addBinding(values, stat, { label: playerStatNames[stat], step }).on('change', (e) => {
        if (!Number.isFinite(e.value)) return;
        stats.setBase(stat, e.value);
        game.syncMaxHp();
      });
    }
    f.addButton({ title: t('debug.statsReset') }).on('click', () => {
      for (const stat of STATS) values[stat] = PLAYER_STATS[stat].base;
      f.refresh();
    });
    f.addBinding(this.monitor, 'stats', { readonly: true, multiline: true, rows: 12, label: t('debug.statsFinal'), interval: UPDATE_MS });
  }

  /** 列出某種類的全部模組；沒有任何模組時不建立並回傳 false。 */
  private dropdown(f: FolderApi, game: Game, kind: Extract<ModuleKind, 'weapon' | 'passive' | 'enemy' | 'pickup'>, label: string): boolean {
    const list = game.registry.list(kind);
    const first = list[0];
    if (first === undefined) return false;
    if (!list.some((m) => m.id === this.pick[kind])) this.pick[kind] = first.id;
    f.addBinding(this.pick, kind, { label, options: list.map((m) => ({ text: moduleName(kind, m.id), value: m.id })) });
    return true;
  }
}

function forEachEnemy(game: Game, fn: (enemy: ReturnType<Game['enemies']['at']>) => void): void {
  // 分裂怪死亡會再生成，只處理原本就在場上的
  const n = game.enemies.activeCount;
  for (let i = 0; i < n; i++) {
    const e = game.enemies.at(i);
    if (e.alive) fn(e);
  }
}
