// 遊戲中的抬頭顯示。每幀呼叫 update，只有內容改變才更新 DOM。

import type { ChestReward, Enemy, Game } from '../core';
import { moduleName, t } from '../strings';
import { Bar, TextCell, el, icon } from './dom';
import { formatNumber, formatTime } from './format';
import type { IconSource } from './icons';

const TOAST_MS = 4000;

export class Hud {
  readonly root = el('div', 'hud');
  private readonly game: Game;
  private readonly icons: IconSource;
  private readonly xp: Bar;
  private readonly hp: Bar;
  private readonly hpText: TextCell;
  private readonly level: TextCell;
  private readonly time: TextCell;
  private readonly kills: TextCell;
  private readonly gold: TextCell;
  private readonly slots = el('div', 'slots');
  private readonly toasts = el('div', 'toasts');
  private readonly bossBox = el('div', 'boss');
  private readonly bossName: TextCell;
  private readonly bossHp: Bar;
  private slotsDirty = true;
  /** 目前場上的 Boss；物件會重複使用，因此連同 uid 記錄。 */
  private readonly bosses: { enemy: Enemy; uid: number }[] = [];
  private readonly unsubscribe: (() => void)[] = [];

  constructor(game: Game, icons: IconSource) {
    this.game = game;
    this.icons = icons;
    const cell = (className: string): [HTMLElement, TextCell] => {
      const node = el('div', className);
      return [node, new TextCell(node)];
    };
    const [levelNode, level] = cell('level');
    const [timeNode, time] = cell('time');
    const [killsNode, kills] = cell('kills');
    const [goldNode, gold] = cell('gold');
    const [hpNode, hpText] = cell('hp-text');
    const [bossNode, bossName] = cell('boss-name');
    this.level = level;
    this.time = time;
    this.kills = kills;
    this.gold = gold;
    this.hpText = hpText;
    this.bossName = bossName;
    const xpFill = el('div', 'fill');
    const hpFill = el('div', 'fill');
    const bossFill = el('div', 'fill');
    this.xp = new Bar(xpFill);
    this.hp = new Bar(hpFill);
    this.bossHp = new Bar(bossFill);
    this.bossBox.append(bossNode, el('div', 'bar boss-bar', bossFill));
    this.bossBox.hidden = true;
    this.root.append(
      el('div', 'bar xp-bar', xpFill),
      levelNode,
      el('div', 'top-left', el('div', 'bar hp-bar', hpFill, hpNode), this.slots),
      el('div', 'top-center', timeNode, this.bossBox),
      el('div', 'top-right', killsNode, goldNode),
      this.toasts,
    );
    this.listen();
  }

  destroy(): void {
    for (const off of this.unsubscribe) off();
    this.root.remove();
  }

  update(): void {
    const { game } = this;
    const { player } = game;
    this.xp.set(player.xp / game.progression.xpToNext);
    this.hp.set(player.hp / player.maxHp);
    this.hpText.set(t('hud.hp', { hp: Math.ceil(player.hp), max: Math.ceil(player.maxHp) }));
    this.level.set(t('hud.level', { n: player.level }));
    this.time.set(formatTime(game.time));
    this.kills.set(t('hud.kills', { n: player.kills }));
    this.gold.set(t('hud.gold', { n: Math.floor(player.gold) }));
    if (this.slotsDirty) this.renderSlots();
    this.updateBoss();
  }

  toast(text: string, iconUrl: string | null = null, className = ''): void {
    const node = el('div', `toast ${className}`, iconUrl === null ? null : icon(iconUrl), text);
    this.toasts.append(node);
    while (this.toasts.childElementCount > 6) this.toasts.firstElementChild!.remove();
    setTimeout(() => node.remove(), TOAST_MS);
  }

  private renderSlots(): void {
    this.slotsDirty = false;
    const { player, config } = this.game;
    const row = (kind: 'weapon' | 'passive', items: readonly { id: string; level: number }[], max: number): HTMLElement => {
      const node = el('div', 'slot-row');
      for (let i = 0; i < Math.max(max, items.length); i++) {
        const item = items[i];
        if (item === undefined) {
          node.append(el('div', 'slot empty'));
          continue;
        }
        const slot = el('div', 'slot', icon(this.icons(kind, item.id)), el('span', 'slot-level', String(item.level)));
        slot.title = moduleName(kind, item.id);
        node.append(slot);
      }
      return node;
    };
    this.slots.replaceChildren(
      row('weapon', player.weapons, config.maxWeapons),
      row('passive', player.passives, config.maxPassives),
    );
  }

  private updateBoss(): void {
    const { bosses } = this;
    for (let i = bosses.length - 1; i >= 0; i--) {
      const b = bosses[i]!;
      if (!b.enemy.alive || b.enemy.uid !== b.uid) bosses.splice(i, 1);
    }
    const boss = bosses[0]?.enemy;
    this.bossBox.hidden = boss === undefined;
    if (boss === undefined) return;
    this.bossName.set(moduleName('enemy', boss.def.id));
    this.bossHp.set(boss.hp / boss.maxHp);
  }

  private showReward(r: ChestReward): void {
    switch (r.kind) {
      case 'evolution':
        this.toast(
          t('chest.evolution', { from: moduleName('weapon', r.from), to: moduleName('weapon', r.to) }),
          this.icons('weapon', r.to), 'evolution',
        );
        break;
      case 'gold':
        this.toast(t('chest.gold', { n: formatNumber(r.amount) }), this.icons('gold', ''));
        break;
      default:
        this.toast(t('chest.item', { name: moduleName(r.kind, r.id), n: r.level }), this.icons(r.kind, r.id));
    }
  }

  private listen(): void {
    const { events } = this.game;
    this.unsubscribe.push(
      events.on('itemChanged', () => void (this.slotsDirty = true)),
      events.on('evolved', () => void (this.slotsDirty = true)),
      events.on('chestOpened', ({ rewards }) => {
        for (const r of rewards) this.showReward(r);
      }),
      events.on('revived', ({ remaining }) => this.toast(t('hud.revived', { n: remaining }))),
      events.on('timelineEnd', () => this.toast(t('hud.timelineEnd'), null, 'evolution')),
      events.on('enemySpawned', ({ enemy }) => {
        if (enemy.def.tags?.includes('boss')) this.bosses.push({ enemy, uid: enemy.uid });
      }),
    );
  }
}
