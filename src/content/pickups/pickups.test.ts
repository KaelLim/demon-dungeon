// 掉落物：撿取效果、分級、合併。以 id 查詢，從 index.ts 移除的模組會略過對應測試。
import { describe, expect, it } from 'vitest';
import type { ChestReward, Game } from '../../core';
import { defineEvolution, defineWeapon } from '../../core';
import { dummy, inertWeapon, makeGame, put, run, testPassive } from '../../core/testKit';
import { modulesOf } from '../testKit';

const pickups = modulesOf('pickup');

const has = (id: string): boolean => pickups.some((p) => p.id === id);
const section = (id: string, fn: () => void): void => void describe.skipIf(!has(id))(id, fn);
/** 高經驗需求，避免升級選單中斷測試。 */
const create = (extra: Parameters<typeof makeGame>[0] = []): Game =>
  makeGame([...pickups, ...extra], { config: { xpForLevel: () => 1e9 } });
const collect = (game: Game, id: string, value?: number): void => {
  game.spawnPickup(id, game.player.x, game.player.y, value);
  run(game, 1);
};

it.each(pickups.map((p) => [p.id]))('%s：碰到即撿取並消失，未碰到則留在原地', (id) => {
  const game = create();
  const collected: string[] = [];
  game.events.on('pickupCollected', ({ pickup }) => void collected.push(pickup.def.id));
  game.spawnPickup(id, 300, 0);
  run(game, 5);
  expect(collected).toEqual([]);
  collect(game, id);
  expect(collected).toEqual([id]);
  expect(game.pickups.activeCount).toBe(1);
});

section('xp-gem', () => {
  it('給予等值經驗並套用 growth', () => {
    const game = create();
    collect(game, 'xp-gem', 7);
    expect(game.player.xp).toBe(7);
    game.player.stats.add({ stat: 'growth', layer: 'percent', value: 0.5, sourceId: 't' });
    collect(game, 'xp-gem', 10);
    expect(game.player.xp).toBe(22);
  });

  it('依經驗值分級', () => {
    const game = create();
    expect([1, 2, 3, 9, 10, 50].map((v) => game.spawnPickup('xp-gem', 200, v, v)!.tier)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('超過上限後合併：數量不增、總值不變、分級更新', () => {
    const game = create();
    for (let i = 0; i < 1000; i++) game.spawnPickup('xp-gem', 100 + (i % 50) * 8, Math.floor(i / 50) * 8, 1);
    expect(game.pickups.activeCount).toBe(400);
    let total = 0;
    let topTier = 0;
    for (let i = 0; i < 400; i++) {
      total += game.pickups.at(i).value;
      topTier = Math.max(topTier, game.pickups.at(i).tier);
    }
    expect(total).toBe(1000);
    expect(topTier).toBeGreaterThan(0);
  });

  it('怪物死亡時掉落等值寶石', () => {
    const game = create([dummy({ xp: 4 })]);
    game.combat.damageEnemy(put(game, 'dummy', 200), 1e6, 't');
    expect(game.pickups.at(0).def.id).toBe('xp-gem');
    expect(game.pickups.at(0).value).toBe(4);
  });
});

section('gold-coin', () => {
  it('給予金幣並套用 greed；大量時合併', () => {
    const game = create();
    collect(game, 'gold-coin');
    expect(game.player.gold).toBe(1);
    game.player.stats.add({ stat: 'greed', layer: 'percent', value: 1, sourceId: 't' });
    collect(game, 'gold-coin', 10);
    expect(game.player.gold).toBe(21);
    for (let i = 0; i < 150; i++) game.spawnPickup('gold-coin', 200, i);
    expect(game.pickups.activeCount).toBe(100);
  });
});

section('potion', () => {
  it('回復 30 生命，不超過上限', () => {
    const game = create();
    game.player.hp = 50;
    collect(game, 'potion');
    expect(game.player.hp).toBe(80);
    collect(game, 'potion');
    expect(game.player.hp).toBe(100);
  });
});

section('magnet', () => {
  it.skipIf(!has('xp-gem') || !has('gold-coin') || !has('potion'))('吸來全場的寶石與金幣，不吸其他道具', () => {
    const game = create();
    game.spawnPickup('xp-gem', 2000, 0, 5);
    game.spawnPickup('gold-coin', 0, -1500, 3);
    game.spawnPickup('potion', 400, 0);
    collect(game, 'magnet');
    run(game, 180);
    expect(game.player.xp).toBe(5);
    expect(game.player.gold).toBe(3);
    expect(game.pickups.activeCount).toBe(1);
    expect(game.pickups.at(0).x).toBe(400);
  });
});

section('bomb', () => {
  it('消滅畫面內一般怪物（含高護甲），菁英只扣 15%，畫面外不受影響', () => {
    const game = create([dummy({ armor: 50 }), dummy({ id: 'boss', hp: 1000, armor: 5, ignoreCap: true })]);
    const near = put(game, 'dummy', 100);
    const far = put(game, 'dummy', 700);
    const boss = put(game, 'boss', -100);
    collect(game, 'bomb');
    expect(near.alive).toBe(false);
    expect(game.player.kills).toBe(1);
    expect(far.hp).toBe(1000);
    expect(boss.hp).toBeCloseTo(850, 6);
  });

  it('死亡時分裂出的怪物不會被同一顆炸彈消滅', () => {
    const game = create([
      dummy({ id: 'child' }),
      dummy({ onDeath: (g, e) => void g.spawnEnemy('child', e.x, e.y) }),
    ]);
    put(game, 'dummy', 100);
    collect(game, 'bomb');
    expect(game.enemies.activeCount).toBe(1);
    expect(game.enemies.at(0).def.id).toBe('child');
  });
});

section('chest', () => {
  const rewards = (game: Game, value?: number): readonly ChestReward[] => {
    let out: readonly ChestReward[] = [];
    const off = game.events.on('chestOpened', (e) => void (out = e.rewards));
    collect(game, 'chest', value);
    off();
    return out;
  };

  it('指定數量時固定；沒有可升級項目時給金幣', () => {
    const game = create();
    game.progression.grantWeapon('starter');
    game.progression.grantWeapon('starter'); // 滿級
    expect(rewards(game, 3)).toEqual(Array(3).fill({ kind: 'gold', amount: 25 }));
    expect(game.player.gold).toBe(75);
  });

  it('升級已持有的物品', () => {
    const game = create([testPassive('p')]);
    expect(rewards(game, 1)).toEqual([{ kind: 'weapon', id: 'starter', level: 2 }]);
  });

  it('未指定時為 1、3 或 5 個，luck 越高越常開出多個', () => {
    const average = (luck: number): number => {
      const game = create();
      game.player.stats.add({ stat: 'luck', layer: 'flat', value: luck - 1, sourceId: 't' });
      let sum = 0;
      for (let i = 0; i < 1000; i++) {
        const n = rewards(game).length;
        expect([1, 3, 5]).toContain(n);
        sum += n;
      }
      return sum / 1000;
    };
    const base = average(1);
    expect(base).toBeGreaterThan(1.2);
    expect(base).toBeLessThan(1.55); // 期望值 1.36
    expect(average(3)).toBeGreaterThan(base + 0.3);
  });

  it('條件達成時進化武器', () => {
    const game = create([
      testPassive('p'),
      inertWeapon('basic', { levels: [{}] }),
      defineWeapon({ id: 'super', color: 0, evolved: true, levels: [{}], fire: () => false }),
      defineEvolution({ id: 'evo', weapon: 'basic', passive: 'p', result: 'super' }),
    ]);
    game.progression.grantWeapon('basic');
    game.progression.grantPassive('p');
    expect(rewards(game, 1)).toEqual([{ kind: 'evolution', id: 'evo', from: 'basic', to: 'super' }]);
    expect(game.progression.weaponLevel('super')).toBe(1);
  });
});
