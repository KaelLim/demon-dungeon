// 全螢幕選單：角色選擇、升級、暫停、結算。每個函式回傳一個可直接掛上的節點。

import type { CharacterDef, Game, UpgradeOption, WaveDef } from '../core';
import { moduleDesc, moduleName, t } from '../strings';
import { button, el, icon } from './dom';
import { describeModifiers, describePassive, describeWeaponLevel, formatNumber, formatTime } from './format';
import type { IconSource } from './icons';

// ---- 角色選擇 ----

export interface TitleOptions {
  readonly characters: readonly CharacterDef[];
  /** 超過一張時才顯示選擇列。 */
  readonly waves: readonly WaveDef[];
  readonly waveId: string | undefined;
  readonly durations: readonly number[];
  readonly duration: number;
  readonly icons: IconSource;
  readonly onStart: (characterId: string | undefined) => void;
  readonly onWave: (waveId: string) => void;
  readonly onDuration: (seconds: number) => void;
}

export function titleScreen(o: TitleOptions): HTMLElement {
  const cards = el('div', 'cards');
  for (const c of o.characters) {
    cards.append(
      button(
        icon(o.icons('character', c.id), 'icon large'), () => o.onStart(c.id), 'card',
        el('strong', '', moduleName('character', c.id)),
        el('span', 'desc', moduleDesc('character', c.id)),
        lines(describeModifiers(c.modifiers?.(1) ?? [])),
        el('span', 'note', t('title.weapon', { name: moduleName('weapon', c.startingWeapon) })),
      ),
    );
  }
  if (o.characters.length === 0) cards.append(button(t('title.noCharacter'), () => o.onStart(undefined), 'card'));

  const waves = o.waves.length > 1
    ? choiceRow(t('title.wave'), o.waves.map((w) => ({ text: moduleName('wave', w.id), value: w.id })), o.waveId, o.onWave)
    : null;
  const minutes = o.durations.map((s) => ({ text: t('title.minutes', { n: formatNumber(s / 60) }), value: s }));
  const durations = choiceRow(t('title.duration'), minutes, o.duration, o.onDuration);

  return el('section', 'screen title', el('h1', '', t('app.title')), el('h2', '', t('title.subtitle')), cards, waves, durations, el('p', 'note', t('title.help')));
}

/** 一列單選按鈕。 */
function choiceRow<T>(
  label: string, items: readonly { readonly text: string; readonly value: T }[], initial: T | undefined, onChange: (value: T) => void,
): HTMLElement {
  const row = el('div', 'actions', el('span', 'note', label));
  const select = (value: T | undefined): void => {
    for (const { b, item } of buttons) b.setAttribute('aria-pressed', String(item.value === value));
  };
  const buttons = items.map((item) => {
    const b = button(item.text, () => {
      select(item.value);
      onChange(item.value);
    });
    row.append(b);
    return { b, item };
  });
  select(initial);
  return row;
}

// ---- 升級 ----

/** 依 game.upgradeOptions 建立；選項改變（重抽、放逐、連續升級）時重新呼叫。 */
export function upgradeScreen(game: Game, icons: IconSource): HTMLElement {
  const { progression } = game;
  let banishing = false;
  const hint = el('p', 'note');
  const cards = el('div', 'cards');
  const items = game.upgradeOptions.map((option, i) => {
    const b = button(
      el('span', 'key', String(i + 1)),
      () => void (banishing ? game.banishUpgrade(i) : game.chooseUpgrade(i)),
      'card upgrade', ...describeOption(game, option, icons),
    );
    cards.append(b);
    return { b, banishable: option.kind === 'weapon' || option.kind === 'passive' };
  });

  const left = (action: 'reroll' | 'skip' | 'banish'): number => progression.remaining(action);
  const reroll = button(t('upgrade.reroll', { n: left('reroll') }), () => void game.reroll());
  const skip = button(t('upgrade.skip', { n: left('skip') }), () => void game.skipUpgrade());
  const banish = button('', () => {
    banishing = !banishing;
    refresh();
  });
  reroll.disabled = left('reroll') === 0;
  skip.disabled = left('skip') === 0;
  banish.disabled = left('banish') === 0 || !items.some((x) => x.banishable);
  const refresh = (): void => {
    screen.classList.toggle('banishing', banishing);
    banish.textContent = banishing ? t('upgrade.banishCancel') : t('upgrade.banish', { n: left('banish') });
    hint.textContent = banishing ? t('upgrade.banishHint') : t('upgrade.hint');
    for (const { b, banishable } of items) b.disabled = banishing && !banishable;
  };
  const more = progression.pending - 1;
  const screen = el(
    'section', 'screen', el('h1', '', t('upgrade.title')),
    more > 0 ? el('p', 'note', t('upgrade.pending', { n: more })) : null,
    cards, el('div', 'actions', reroll, skip, banish), hint,
  );
  refresh();
  return screen;
}

function describeOption(game: Game, o: UpgradeOption, icons: IconSource): HTMLElement[] {
  if (o.kind === 'gold' || o.kind === 'heal') {
    const key = o.kind === 'gold' ? 'upgrade.gold' : 'upgrade.heal';
    return [
      icon(icons(o.kind, ''), 'icon large'),
      el('strong', '', t(key)),
      el('span', 'desc', t(`${key}Desc`, { n: formatNumber(o.amount) })),
    ];
  }
  const { registry } = game;
  const weapon = o.kind === 'weapon' ? registry.find('weapon', o.id, '升級選單') : undefined;
  const passive = o.kind === 'passive' ? registry.find('passive', o.id, '升級選單') : undefined;
  const details =
    weapon !== undefined ? describeWeaponLevel(weapon, o.level) : passive !== undefined ? describePassive(passive, o.level) : [];
  const desc = moduleDesc(o.kind, o.id);
  return [
    icon(icons(o.kind, o.id), 'icon large'),
    el('strong', '', moduleName(o.kind, o.id)),
    o.level === 1
      ? el('span', 'badge', t('upgrade.new'))
      : el('span', 'note', t('upgrade.level', { from: o.level - 1, to: o.level })),
    ...(desc !== '' && (o.level === 1 || details.length === 0) ? [el('span', 'desc', desc)] : []),
    lines(details),
  ];
}

// ---- 暫停 ----

export function pauseScreen(onResume: () => void, onQuit: () => void): HTMLElement {
  return el(
    'section', 'screen', el('h1', '', t('pause.title')),
    el('div', 'actions column', button(t('pause.resume'), onResume), button(t('pause.quit'), onQuit)),
  );
}

// ---- 結算 ----

export interface WeaponDamage {
  readonly name: string;
  readonly icon: string | null;
  readonly damage: number;
  /** 持有秒數，用來計算每秒傷害。 */
  readonly seconds: number;
}

export function resultScreen(
  game: Game, damageTaken: number, weapons: readonly WeaponDamage[], onRetry: () => void, onTitle: () => void,
): HTMLElement {
  const { player, result } = game;
  const rows: readonly (readonly [string, string])[] = [
    [t('result.time'), formatTime(game.time)],
    [t('result.level'), String(player.level)],
    [t('result.kills'), String(player.kills)],
    [t('result.gold'), String(Math.floor(player.gold))],
    [t('result.damageTaken'), String(Math.round(damageTaken))],
    [t('result.seed'), String(game.seed)],
  ];
  const summary = el('dl', 'summary');
  for (const [name, value] of rows) summary.append(el('dt', '', name), el('dd', '', value));

  const body = el('tbody');
  for (const w of weapons) {
    body.append(
      el(
        'tr', '', el('td', '', w.icon === null ? null : icon(w.icon), w.name),
        el('td', '', String(Math.round(w.damage))),
        el('td', '', w.seconds > 0 ? formatNumber(Math.round((w.damage / w.seconds) * 10) / 10) : '-'),
      ),
    );
  }
  const head = el('thead', '', el('tr', '', el('th', '', t('result.weapon')), el('th', '', t('result.damage')), el('th', '', t('result.dps'))));
  return el(
    'section', `screen result ${result ?? ''}`,
    el('h1', '', t(result === 'victory' ? 'result.victory' : 'result.defeat')),
    el('div', 'columns', summary, el('table', '', head, body)),
    el('div', 'actions', button(t('result.retry'), onRetry), button(t('result.title'), onTitle)),
  );
}

function lines(items: readonly string[]): HTMLElement {
  const list = el('ul', 'details');
  for (const text of items) list.append(el('li', '', text));
  return list;
}
