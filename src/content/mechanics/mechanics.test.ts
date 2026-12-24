// 對所有機制的共通檢查：停用後 hook、訂閱、加成全部還原，且「開局停用」等同「從未安裝」。
import { describe, expect, it, vi } from 'vitest';
import {
  Game, defineCharacter, defineEnemy, definePickup, defineWeapon, hashState, moveToward, nearestEnemy, angleTo, fireProjectile,
  type DamageStage, type GameEvents, type ModuleDef,
} from '../../core';
import { modulesOf } from '../testKit';

const mechanics = modulesOf('mechanic');

const STAGES: readonly DamageStage[] = ['pre', 'crit', 'mitigation', 'final', 'apply', 'post'];
const EVENTS: readonly (keyof GameEvents)[] = [
  'stateChanged', 'hit', 'kill', 'damageTaken', 'healed', 'revived', 'enemySpawned', 'enemyRemoved', 'weaponFired',
  'pickupCollected', 'xpGained', 'goldGained', 'levelUp', 'upgradeOffered', 'upgradeChosen', 'itemChanged', 'chestOpened',
];

/** 會觸發所有機制的小型戰場：三種元素武器、會接觸傷害的怪物、掉落物、復活、升級。 */
const arena: readonly ModuleDef[] = [
  defineCharacter({
    id: 'c', color: 0, startingWeapon: 'fire',
    modifiers: () => [{ stat: 'revival', layer: 'flat', value: 1e6 }, { stat: 'armor', layer: 'flat', value: 2 }],
  }),
  ...['fire', 'ice', 'poison'].map((tag) =>
    defineWeapon({
      id: tag, color: 0, tags: [tag], levels: [{ damage: 4, cooldown: 0.3, knockback: 80, radius: 10 }],
      fire(game, w) {
        const target = nearestEnemy(game, game.player);
        if (target === null) return false;
        fireProjectile(game, w, angleTo(game.player, target));
      },
    }),
  ),
  defineEnemy({ id: 'e', color: 0, hp: 15, speed: 70, damage: 12, radius: 10, xp: 1, step: (g, e) => moveToward(e, g.player) }),
  definePickup({ id: 'g', color: 0, tags: ['xp', 'freeze-all'], radius: 5, mergeAt: 60, collect: (g, p) => g.progression.gainXp(p.value) }),
];

function create(modules: readonly ModuleDef[]): Game {
  const game = new Game({ seed: 9, content: [...arena, ...modules] });
  game.progression.grantWeapon('ice');
  game.progression.grantWeapon('poison');
  return game;
}

function play(game: Game, steps: number): void {
  for (let i = 0; i < steps; i++) {
    if (i % 12 === 0) {
      const a = i * 0.7;
      game.spawnEnemy('e', game.player.x + Math.cos(a) * 200, game.player.y + Math.sin(a) * 200);
    }
    game.input.moveX = Math.cos(i / 90);
    game.input.moveY = Math.sin(i / 90);
    game.step();
    while (game.state === 'levelup') game.chooseUpgrade(0);
  }
}

describe.each(mechanics.map((m) => [m.id, m] as const))('%s', (id, def) => {
  it('開局停用與從未安裝完全相同', () => {
    const disabled = create(mechanics);
    // 建立時的裝備不經過機制，因此在第一步之前停用即可
    disabled.mechanics.disable(id);
    const without = create(mechanics.filter((m) => m !== def));
    play(disabled, 900);
    play(without, 900);
    expect(hashState(disabled)).toBe(hashState(without));
  });

  it('執行中停用後 hook、訂閱與加成都還原，且可重新啟用', () => {
    const game = create(mechanics);
    const snapshot = (): unknown => [
      STAGES.map((s) => game.damage.count(s)),
      EVENTS.map((e) => game.events.listenerCount(e)),
      game.deathHookCount,
      game.player.stats.modifiers.filter((m) => m.sourceId === `mechanic:${id}`).length,
    ];
    game.mechanics.disable(id);
    const before = snapshot();
    expect(game.mechanics.enable(id)).toBe(true);
    expect(snapshot()).not.toEqual(before);
    play(game, 900);
    expect(game.mechanics.disable(id)).toBe(true);
    expect(snapshot()).toEqual(before);
    play(game, 300);
    expect(game.stepCount).toBe(1200);
  });
});

it('全部機制同時運作時，同種子結果相同', () => {
  const [a, b] = [create(mechanics), create([...mechanics].reverse())];
  play(a, 1500);
  play(b, 1500);
  expect(hashState(a)).toBe(hashState(b));
});

// 有內部狀態的機制必須以 ctx.exposeState 公開，決定性檢查才看得到。清單上沒有的會略過。
const STATEFUL = ['burn', 'poison', 'freeze', 'recovery', 'level-up-guard', 'loot-drops', 'magnetism', 'revival'];
it.each(mechanics.filter((m) => STATEFUL.includes(m.id)).map((m) => [m.id]))('%s 的內部狀態納入狀態雜湊', (id) => {
  const coin = definePickup({ id: 'gold-coin', color: 0, radius: 5, collect() {} }); // loot-drops 的掉落表用得到
  const game = create([...mechanics, coin]);
  game.player.stats.add({ stat: 'luck', layer: 'flat', value: 100, sourceId: 'test' }); // 隨機掉落必定發生
  const seen = new Set<string>();
  for (let i = 0; i < 90; i++) {
    seen.add(game.mechanics.stateOf(id).join());
    play(game, 10);
  }
  expect(seen.size).toBeGreaterThan(1);
});

// 以 [key, value] 走訪 Map 會為每一筆配置一個陣列；大量怪物中毒時佔了大半的每步配置。請改走訪 values()。
it('每步不以 [key, value] 走訪 Map', () => {
  const game = create(mechanics);
  play(game, 300);
  const iterate = vi.spyOn(Map.prototype, Symbol.iterator);
  const entries = vi.spyOn(Map.prototype, 'entries');
  try {
    for (let i = 0; i < 60; i++) game.mechanics.step();
    expect([iterate.mock.calls.length, entries.mock.calls.length]).toEqual([0, 0]);
  } finally {
    iterate.mockRestore();
    entries.mockRestore();
  }
});
