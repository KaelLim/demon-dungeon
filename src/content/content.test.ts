// 對清單上的所有模組自動檢查；新增或移除模組不需要修改這個檔案。
// 這裡的測試不可假設清單上有哪些模組：從 index.ts 拿掉任何一行，測試都必須通過。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Game, hashState, textKey, type ContentSource, type DamageStage, type GameEvents, type ModuleDef } from '../core';
import * as content from './index';
import { hasText } from './strings';

const modules: readonly ModuleDef[] = Object.values(content);
const STAGES: readonly DamageStage[] = ['pre', 'crit', 'mitigation', 'final', 'apply', 'post'];
const EVENTS: readonly (keyof GameEvents)[] = [
  'stateChanged', 'gameOver', 'timelineEnd', 'hit', 'kill', 'damageTaken', 'healed', 'revived', 'enemySpawned', 'enemyRemoved',
  'attackRemoved', 'weaponFired', 'pickupCollected', 'xpGained', 'goldGained', 'levelUp', 'upgradeOffered', 'upgradeChosen', 'itemChanged',
  'evolved', 'chestOpened',
];
const label = (m: ModuleDef): string => `${m.kind}:${m.id}`;

/** 生命極高，避免內容平衡影響測試能否跑完指定步數。 */
function create(source: ContentSource, seed: number): Game {
  const game = new Game({ content: source, seed });
  game.player.stats.add({ stat: 'maxHp', layer: 'flat', value: 1e9, sourceId: 'test' });
  game.syncMaxHp();
  return game;
}

/** 固定的假輸入：繞圈走，升級選單輪流選。 */
function play(game: Game, steps: number): void {
  for (let i = 0; i < steps && game.state !== 'gameover'; i++) {
    game.input.moveX = Math.cos(i / 90);
    game.input.moveY = Math.sin(i / 90);
    game.step();
    while (game.state === 'levelup') game.chooseUpgrade(i % game.upgradeOptions.length);
  }
}

describe('決定性', () => {
  const finalHash = (seed: number): string => {
    const game = create(content, seed);
    play(game, 2000);
    expect(game.stepCount).toBe(2000);
    return hashState(game);
  };

  it('同種子同輸入跑 2000 步，狀態雜湊相同；不同種子不同', () => {
    expect(finalHash(42)).toBe(finalHash(42));
    expect(finalHash(42)).not.toBe(finalHash(43));
  });

  it('清單順序顛倒，結果仍相同', () => {
    const a = create(modules, 7);
    const b = create([...modules].reverse(), 7);
    play(a, 600);
    play(b, 600);
    expect(hashState(a)).toBe(hashState(b));
  });
});

describe('可加可減', () => {
  it('完整清單可以跑 600 步；引用缺漏只印出提醒', () => {
    const game = create(content, 1);
    play(game, 600);
    expect(game.stepCount).toBe(600);
    for (const w of game.warnings) console.warn(w);
  });

  it.each(modules.map((m) => [label(m), m] as const))('移除 %s 後仍可建立並跑 600 步', (_name, removed) => {
    const game = create(modules.filter((m) => m !== removed), 1);
    play(game, 600);
    expect(game.stepCount).toBe(600);
  });

  it.each([...new Set(modules.map((m) => m.kind))])('移除全部 %s 後仍可建立並跑 600 步', (kind) => {
    const game = create(modules.filter((m) => m.kind !== kind), 1);
    play(game, 600);
    expect(game.stepCount).toBe(600);
  });
});

describe('機制停用後還原', () => {
  const mechanics = modules.filter((m) => m.kind === 'mechanic');

  it('開局即停用全部機制，與一個都沒有安裝的結果完全相同', () => {
    const disabled = create(content, 5);
    for (const m of mechanics) disabled.mechanics.disable(m.id);
    const without = create(modules.filter((m) => m.kind !== 'mechanic'), 5);
    play(disabled, 600);
    play(without, 600);
    expect(hashState(disabled)).toBe(hashState(without));
  });

  it.each(mechanics.map((m) => [m.id, m] as const))('%s：開局即停用，與從未安裝的結果完全相同', (id, def) => {
    const disabled = create(content, 5);
    disabled.mechanics.disable(id);
    const without = create(modules.filter((m) => m !== def), 5);
    play(disabled, 600);
    play(without, 600);
    expect(hashState(disabled)).toBe(hashState(without));
  });

  it.each(mechanics.map((m) => [m.id] as const))('%s：執行中停用後，hook、事件訂閱與加成都還原', (id) => {
    const game = create(content, 5);
    const snapshot = (): unknown => [
      STAGES.map((stage) => game.damage.count(stage)),
      EVENTS.map((event) => game.events.listenerCount(event)),
      game.deathHookCount,
      game.player.stats.modifiers.filter((m) => m.sourceId === `mechanic:${id}`).length,
    ];
    game.mechanics.disable(id);
    const before = snapshot();
    game.mechanics.enable(id);
    play(game, 600);
    game.mechanics.disable(id);
    expect(snapshot()).toEqual(before);
    play(game, 300);
    expect(game.stepCount).toBe(900);
  });
});

describe('模組規範', () => {
  it.each(modules.map((m) => [label(m), m] as const))('%s 的 id 格式正確且有顯示名稱', (_name, m) => {
    expect(m.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    if (m.kind !== 'evolution') expect(hasText(textKey(m.kind, m.id, 'name'))).toBe(true);
  });

  const all = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' });
  const files = all.filter((f) => /[\\/].*(?<!\.test)\.ts$/.test(f));

  // 直接過濾 Object.values(content)，會在某個種類被整個移除時型別檢查失敗（TS2367）
  it.each(all.filter((f) => /[\\/].*\.test\.ts$/.test(f)))('%s 以 modulesOf 取得清單上的模組', (file) => {
    expect(readFileSync(join(import.meta.dirname, file), 'utf8')).not.toMatch(/Object\s*\.\s*values\s*\(\s*content\s*\)/);
  });

  it.each(files)('%s 只引用核心，且不使用非決定性來源', (file) => {
    const code = readFileSync(join(import.meta.dirname, file), 'utf8');
    const sources = [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    expect(sources.filter((s) => s !== '../../core')).toEqual([]);
    // 會破壞「同種子同結果」的來源
    const plain = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    expect(plain).not.toMatch(/\bMath\s*\.\s*random\b|\bDate\s*\.\s*now\b|\bnew Date\b|\bperformance\s*\./);
  });
});
