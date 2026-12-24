import { describe, expect, it } from 'vitest';
import { Game } from './game';
import { Layer } from './config';
import { defineMechanic, definePickup, defineWave, type ModuleDef, type WaveDef } from './modules';
import { dummy, inertWeapon, makeGame, put, run } from './testKit';

const wave = (over: Partial<Omit<WaveDef, 'kind'>>): WaveDef => defineWave({ id: 'wave', duration: 60, segments: [], ...over });

function outside(game: Game, x: number, y: number): boolean {
  return Math.abs(x) >= game.config.viewHalfWidth || Math.abs(y) >= game.config.viewHalfHeight;
}

describe('登錄與降級', () => {
  it('完全沒有內容也能跑', () => {
    const game = new Game({ content: [], seed: 1 });
    run(game, 100);
    expect(game.stepCount).toBe(100);
    expect(game.warnings.length).toBeGreaterThan(0);
  });

  it('重複 id 只保留前者並警告；相同警告只出現一次', () => {
    const seen: string[] = [];
    const game = makeGame([dummy({ hp: 1 }), dummy({ hp: 2 })], { onWarn: (m) => void seen.push(m) });
    expect(put(game, 'dummy', 100).hp).toBe(1);
    game.spawnEnemy('nope', 0, 0);
    game.spawnEnemy('nope', 0, 0);
    expect(seen.filter((m) => m.includes('nope'))).toHaveLength(1);
    expect(seen.filter((m) => m.includes('重複'))).toHaveLength(1);
  });

  it('初始武器不存在時改用其他武器', () => {
    const game = new Game({
      seed: 1,
      content: [{ kind: 'character', id: 'c', color: 0, startingWeapon: 'gone' }, inertWeapon('z', { evolved: true }), inertWeapon('b')],
    });
    expect(game.player.weapons.map((w) => w.id)).toEqual(['b']);
  });

  it('執行中卸載怪物後，既有的不受影響，不再生成新的', () => {
    const game = makeGame([dummy(), wave({ segments: [{ from: 0, to: 60, enemies: [{ id: 'dummy' }], interval: 0.1 }] })]);
    run(game, 60);
    const before = game.enemies.activeCount;
    expect(before).toBeGreaterThan(5);
    game.registry.uninstall('enemy', 'dummy');
    run(game, 60);
    expect(game.enemies.activeCount).toBe(before);
  });

  it('模組清單順序不影響結果', () => {
    const mods: ModuleDef[] = [dummy({ id: 'a' }), dummy({ id: 'b' }), inertWeapon('w')];
    const ids = (list: ModuleDef[]): string[] => makeGame(list).registry.list('enemy').map((e) => e.id);
    expect(ids(mods)).toEqual(ids([...mods].reverse()));
  });
});

describe('玩家移動', () => {
  it('斜向不會比較快，類比輸入保留幅度', () => {
    const speed = (x: number, y: number): number => {
      const game = makeGame();
      game.input.moveX = x;
      game.input.moveY = y;
      run(game, 60);
      return Math.hypot(game.player.x, game.player.y);
    };
    expect(speed(1, 0)).toBeCloseTo(150);
    expect(speed(1, 1)).toBeCloseTo(150);
    expect(speed(0.5, 0)).toBeCloseTo(75);
    expect(speed(NaN, 0)).toBe(0);
  });

  it('停下後保留朝向，前一步位置供內插', () => {
    const game = makeGame();
    game.input.moveX = -1;
    run(game, 2);
    expect(game.player.px - game.player.x).toBeCloseTo(2.5);
    game.input.moveX = 0;
    run(game, 1);
    expect([game.player.facingX, game.player.facing]).toEqual([-1, Math.PI]);
    expect(game.player.px).toBe(game.player.x);
  });
});

describe('波次導演', () => {
  const seg = { from: 0, to: 60, enemies: [{ id: 'dummy' }, { id: 'missing' }], interval: 1 };

  it('在畫面外生成，補足 min、不超過 max', () => {
    const game = makeGame([dummy(), wave({ segments: [{ ...seg, interval: 0.1, min: 10, max: 15 }] })]);
    run(game, 1);
    expect(game.enemies.activeCount).toBe(10);
    for (let i = 0; i < 10; i++) expect(outside(game, game.enemies.at(i).x, game.enemies.at(i).y)).toBe(true);
    run(game, 200);
    expect(game.enemies.activeCount).toBe(15);
  });

  it('血量隨時間與 curse 成長，curse 也增加數量', () => {
    const game = makeGame([dummy(), wave({ segments: [{ ...seg, min: 10 }], growth: { hp: 1 } })]);
    game.player.stats.add({ stat: 'curse', layer: 'flat', value: 1, sourceId: 't' });
    run(game, 1);
    expect(game.enemies.activeCount).toBe(20);
    run(game, 1799);
    expect(put(game, 'dummy', 0).maxHp).toBeCloseTo(1000 * 1.5 * 2, 0);
  });

  it('事件依時間觸發與重複；ring 平均包圍', () => {
    const game = makeGame([dummy(), wave({ events: [{ at: 1, every: 2, until: 5, enemy: 'dummy', count: 8, formation: 'ring', radius: 200 }] })]);
    run(game, 59);
    expect(game.enemies.activeCount).toBe(0);
    run(game, 1);
    expect(game.enemies.activeCount).toBe(8);
    for (let i = 0; i < 8; i++) expect(Math.hypot(game.enemies.at(i).x, game.enemies.at(i).y)).toBeCloseTo(200);
    run(game, 600);
    expect(game.enemies.activeCount).toBe(24); // 第 1、3、5 秒
  });

  it('太遠的怪物：重新定位到前方、消失、保留', () => {
    const game = makeGame([dummy(), dummy({ id: 'bat', farAway: 'despawn' }), dummy({ id: 'boss', farAway: 'keep' })]);
    const e = put(game, 'dummy', -5000);
    const bat = put(game, 'bat', -5000, 500);
    const boss = put(game, 'boss', -5000, 900);
    game.input.moveX = 1;
    run(game, 1);
    expect(e.x).toBeGreaterThan(0);
    expect(outside(game, e.x - game.player.x, e.y)).toBe(true);
    expect(e.px).toBe(e.x);
    expect(bat.alive).toBe(false);
    expect(boss.x).toBe(-5000);
  });

  it('沒有最終怪物時，時間到即獲勝；自訂長度會壓縮時間軸', () => {
    const game = makeGame([dummy(), wave({ events: [{ at: 30, enemy: 'dummy' }] })], { duration: 6 });
    run(game, 179);
    expect(game.enemies.activeCount).toBe(0);
    run(game, 2);
    expect(game.enemies.activeCount).toBe(1);
    run(game, 1000);
    expect([game.result, game.stepCount]).toEqual(['victory', 360]);
  });

  it('最終怪物出現後，擊敗它獲勝；被它殺死也算撐過', () => {
    const start = (): Game => {
      const game = makeGame([dummy({ id: 'reaper', damage: 1e6, farAway: 'keep' }), wave({ duration: 1, final: { enemy: 'reaper' } })]);
      run(game, 70);
      expect([game.state, game.enemies.activeCount]).toEqual(['running', 1]);
      return game;
    };
    const a = start();
    a.combat.damageEnemy(a.enemies.at(0), 1e9, 't');
    run(a, 2);
    expect(a.result).toBe('victory');
    const b = start();
    b.combat.damagePlayer(1e6, 't');
    expect(b.result).toBe('victory');
  });

  it('數量上限只限制一般怪物', () => {
    const game = makeGame([dummy(), dummy({ id: 'boss', ignoreCap: true })], { config: { maxEnemies: 2 } });
    put(game, 'dummy', 100);
    put(game, 'dummy', 200);
    expect(game.spawnEnemy('dummy', 300, 0)).toBeNull();
    expect(game.spawnEnemy('boss', 300, 0)).not.toBeNull();
  });
});

describe('機制模組', () => {
  it('停用後撤銷 hook、事件、每步函式、加成與自訂狀態', () => {
    const log: string[] = [];
    const mech = defineMechanic({
      id: 'm',
      install(ctx) {
        ctx.addModifier({ stat: 'maxHp', layer: 'percent', value: 0.37 });
        ctx.addModifier({ stat: 'might', layer: 'multiply', value: 3 });
        ctx.onDamage('pre', (i) => void (i.amount += 100));
        ctx.on('hit', () => void log.push('hit'));
        ctx.onStep(() => void log.push('step'));
        ctx.onDispose(() => void log.push('dispose1'));
        ctx.onDispose(() => void log.push('dispose2'));
      },
    });
    const game = makeGame([mech, dummy()]);
    game.player.hp = 100;
    game.step();
    const e = put(game, 'dummy', 100);
    expect(game.combat.damageEnemy(e, 1, 't')).toBe(101);
    expect(log).toEqual(['step', 'hit']);
    log.length = 0;

    expect(game.mechanics.disable('m')).toBe(true);
    expect(log).toEqual(['dispose2', 'dispose1']);
    game.step();
    expect(game.combat.damageEnemy(e, 1, 't')).toBe(1);
    expect(log).toHaveLength(2);
    expect([game.damage.count('pre'), game.events.listenerCount('hit')]).toEqual([0, 0]);
    expect(game.player.stats.modifiers).toEqual([]);
    expect(game.player.maxHp).toBe(100);
    expect(game.player.hp).toBeCloseTo(100 / 1.37);

    expect(game.mechanics.disable('m')).toBe(false);
    expect(game.mechanics.enable('m')).toBe(true);
    expect(game.combat.damageEnemy(e, 1, 't')).toBe(101);
  });

  it('enabledByDefault 為 false 時不自動啟用', () => {
    const game = makeGame([defineMechanic({ id: 'm', enabledByDefault: false, install() {} })]);
    expect(game.mechanics.isEnabled('m')).toBe(false);
  });
});

describe('審查補強', () => {
  it('場上怪物已達上限時，最終怪物仍會登場，不會直接判定獲勝', () => {
    const game = makeGame([dummy(), dummy({ id: 'reaper' }), wave({ duration: 1, final: { enemy: 'reaper' } })], { config: { maxEnemies: 1 } });
    put(game, 'dummy', 300);
    run(game, 70);
    expect([game.state, game.enemies.activeCount]).toEqual(['running', 2]);
  });

  it('壓縮時間軸後，整局的生成總數不變', () => {
    const total = (duration: number): number => {
      const segments = [{ from: 0, to: 60, enemies: [{ id: 'dummy' }], interval: 0.25 }];
      const game = makeGame([dummy(), wave({ segments })], { duration });
      run(game, duration * 60);
      return game.enemies.activeCount;
    };
    expect(Math.abs(total(2) - total(60))).toBeLessThanOrEqual(8); // 每步最多補 8.3 隻，差異在一步之內
  });

  it('波次表設定 rescale 時：湧入速度與重複間隔不隨長度改變，改為調整擊殺經驗', () => {
    const start = (duration: number): Game => makeGame([
      dummy({ xp: 1 }),
      wave({
        rescale: { xpExponent: 2 },
        segments: [{ from: 0, to: 60, enemies: [{ id: 'dummy' }], interval: 0.5 }],
        events: [{ at: 12, every: 2, enemy: 'dummy', count: 100 }],
      }),
    ], { duration, config: { xpForLevel: () => 1e9 } });
    const count = (duration: number, seconds: number): number => {
      const game = start(duration);
      run(game, seconds * 60);
      return game.enemies.activeCount;
    };
    expect(count(20, 3)).toBe(count(60, 3));
    // 表定第 12 秒 = 實際第 4 秒，之後每 2 秒一次
    expect([count(20, 3.9), count(20, 5.9), count(20, 6.1)].map((n) => Math.floor(n / 100))).toEqual([0, 1, 2]);
    for (const [duration, xp] of [[20, 9], [60, 1], [120, 0.25]] as const) {
      const game = start(duration);
      game.combat.damageEnemy(put(game, 'dummy', 100), 1e6, 't');
      expect(game.player.xp).toBeCloseTo(xp, 10);
    }
  });

  it('無效的怪物定義會被忽略並警告', () => {
    const game = makeGame([dummy({ id: 'a', mass: 0 }), dummy({ id: 'b', hp: 0 }), dummy({ id: 'c', speed: NaN })]);
    expect(game.registry.list('enemy')).toEqual([]);
    expect(game.warnings.filter((w) => w.includes('無效'))).toHaveLength(3);
  });

  it('機制可提前移除自己的單筆加成', () => {
    let toggle = (): void => {};
    const mech = defineMechanic({
      id: 'm',
      install(ctx) {
        const handle = ctx.addModifier({ stat: 'might', layer: 'flat', value: 1 });
        toggle = () => void ctx.game.player.stats.remove(handle);
      },
    });
    const game = makeGame([mech]);
    expect(game.player.stats.get('might')).toBe(2);
    toggle();
    expect(game.player.stats.get('might')).toBe(1);
  });
});

describe('結束後不再推進', () => {
  const loot = [
    definePickup({ id: 'heal', color: 0, radius: 5, collect: (g) => void g.heal(30) }),
    definePickup({ id: 'xp', color: 0, radius: 5, value: 50, collect: (g, p) => g.progression.gainXp(p.value) }),
    definePickup({ id: 'box', color: 0, radius: 5, collect: (g) => void g.progression.openChest(3) }),
  ];

  it.each(['接觸', '攻擊'])('死於%s的同一步不撿取掉落物、不擊殺，gameOver 是最後一個事件', (cause) => {
    const game = makeGame([dummy({ damage: 1000, solid: false }), dummy({ id: 'prey', hp: 1 }), ...loot]);
    for (const p of loot) game.spawnPickup(p.id, 0, 0);
    if (cause === '接觸') put(game, 'dummy', 0);
    else {
      const a = game.spawnAttack(0, 0);
      a.mask = Layer.PlayerHurt;
      a.damage = 1000;
      put(game, 'prey', 300);
      const b = game.spawnAttack(300, 0);
      b.damage = 10;
    }
    const log: string[] = [];
    for (const e of ['gameOver', 'healed', 'pickupCollected', 'chestOpened', 'levelUp', 'xpGained', 'hit', 'kill'] as const) {
      game.events.on(e, () => void log.push(e));
    }
    game.step();
    expect(log).toEqual(['gameOver']);
    expect([game.result, game.player.hp, game.player.level]).toEqual(['defeat', 0, 1]);
  });

  it('時間到獲勝的同一步，之後的階段也不再執行', () => {
    const game = makeGame([dummy({ damage: 10, solid: false }), wave({ duration: 1 }), ...loot]);
    run(game, 59);
    put(game, 'dummy', 0);
    game.spawnPickup('xp', 0, 0);
    game.step();
    expect([game.result, game.player.hp, game.player.level]).toEqual(['victory', 100, 1]);
  });
});

describe('多張波次表', () => {
  const tables = [wave({ id: 'cellar', duration: 900 }), wave({ id: 'attic', duration: 60 })];

  it('未指定 waveId 而有多張時警告並列出選中的；指定後不警告', () => {
    const implicit = makeGame(tables);
    expect(implicit.director.duration).toBe(60);
    expect(implicit.warnings.some((w) => w.includes('attic') && w.includes('waveId'))).toBe(true);
    const explicit = makeGame(tables, { waveId: 'cellar' });
    expect(explicit.director.duration).toBe(900);
    expect(explicit.warnings).toEqual([]);
    expect(makeGame([tables[0]!]).warnings).toEqual([]);
  });
});
