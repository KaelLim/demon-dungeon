// 應用程式流程中不需要真實畫面的部分；選單與畫布以替身代替。
import type { Application } from 'pixi.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineEvolution, type Game } from '../core';
import { inertWeapon, makeGame, put, run, dummy, testPassive } from '../core/testKit';
import type { Atlas } from '../render';
import { App, type Session } from './app';
import { RunStats } from './runStats';

function create(game: Game): { app: App; stats: RunStats } {
  const atlas = { icon: () => '' } as unknown as Atlas;
  const app = new App({} as Application, atlas, {}, {} as HTMLElement, new URLSearchParams());
  const stats = new RunStats(game);
  app.session = { game, stats } as unknown as Session;
  return { app, stats };
}

describe('結算的每秒傷害', () => {
  const evo = defineEvolution({ id: 'evo', weapon: 'starter', passive: 'p', result: 'super' });
  const content = [dummy({ hp: 1e9 }), testPassive('p'), inertWeapon('super', { evolved: true }), evo];

  it('武器進化後不再累計持有秒數', () => {
    const game = makeGame(content);
    const { app, stats } = create(game);
    const target = put(game, 'dummy', 500);
    while (game.progression.grantWeapon('starter'));
    game.progression.grantPassive('p');
    run(game, 600);
    game.combat.damageEnemy(target, 100, 'weapon:starter');
    game.progression.openChest(1);
    run(game, 1200);
    game.combat.damageEnemy(target, 50, 'weapon:super');

    const rows = app['weaponDamage'](game, stats);
    expect(rows.map((r) => r.name)).toEqual(['starter', 'super']);
    expect(rows[0]!.seconds).toBeCloseTo(10);
    expect(rows[1]!.seconds).toBeCloseTo(20);
  });

  it('移除後重新取得，只累計實際持有的時間', () => {
    const game = makeGame(content);
    const { app, stats } = create(game);
    game.combat.damageEnemy(put(game, 'dummy', 500), 100, 'weapon:starter');
    run(game, 60);
    game.progression.removeWeapon('starter');
    run(game, 300);
    game.progression.grantWeapon('starter');
    run(game, 120);
    expect(app['weaponDamage'](game, stats)[0]!.seconds).toBeCloseTo(3);
  });
});

describe('逐格檢查', () => {
  it('時間倍率為 0 時前進一步，不必先暫停', () => {
    const game = makeGame();
    const { app } = create(game);
    app.debug.timeScale = 0;
    app.stepOnce();
    expect([game.stepCount, game.state]).toEqual([1, 'running']);
  });

  it('進行中按下時前進一步並暫停；暫停中維持暫停', () => {
    const game = makeGame();
    const { app } = create(game);
    app.stepOnce();
    expect([game.stepCount, game.state]).toEqual([1, 'paused']);
    app.stepOnce();
    expect([game.stepCount, game.state]).toEqual([2, 'paused']);
  });

  it('暫停畫面在逐格或顯示 hitbox 時讓出場景，繼續後復原', () => {
    const game = makeGame();
    const { app } = create(game);
    const classes = new Map<string, boolean>();
    const show = (): void => {
      app['screen'] = { classList: { toggle: (name: string, on: boolean) => classes.set(name, on) }, remove() {} } as unknown as HTMLElement;
      app['screenKey'] = 'paused';
      app['syncScreen'](app.session!);
    };
    game.pause();
    show();
    expect(classes.get('inspect')).toBe(false);
    app.debug.hitboxes = true;
    show();
    expect(classes.get('inspect')).toBe(true);
    app.debug.hitboxes = false;
    app.stepOnce();
    show();
    expect(classes.get('inspect')).toBe(true);
    vi.stubGlobal('document', { activeElement: null });
    vi.stubGlobal('HTMLElement', class {});
    game.resume();
    app['syncScreen'](app.session!);
    game.pause();
    show();
    expect(classes.get('inspect')).toBe(false);
  });
});

afterEach(() => vi.unstubAllGlobals());
