import { describe, expect, it } from 'vitest';
import type { Game } from './game';
import { defineEvolution, definePickup, type ModuleDef } from './modules';
import { fireProjectile } from './helpers';
import { dummy, inertWeapon, makeGame, put, run, testGem, testPassive } from './testKit';

const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const pool: ModuleDef[] = [...names.map((n) => inertWeapon(`w-${n}`)), ...names.map((n) => testPassive(`p-${n}`))];

function levelUp(game: Game): void {
  game.progression.gainXp(game.progression.xpToNext - game.player.xp);
  game.step();
}

function setStat(game: Game, stat: 'luck' | 'reroll' | 'skip' | 'banish' | 'growth' | 'amount' | 'might' | 'maxHp', value: number): void {
  game.player.stats.add({ stat, layer: 'flat', value, sourceId: 'test' });
}

const ids = (game: Game): string[] => game.upgradeOptions.map((o) => o.kind + o.id);

describe('經驗與狀態', () => {
  it('升級時暫停模擬，選擇後繼續', () => {
    const game = makeGame(pool);
    levelUp(game);
    expect([game.state, game.player.level, game.upgradeOptions.length]).toEqual(['levelup', 2, 3]);
    expect(game.step()).toBe(false);
    expect(game.chooseUpgrade(9)).toBe(false);
    const option = game.upgradeOptions[0]!;
    expect(game.chooseUpgrade(0)).toBe(true);
    expect(game.state).toBe('running');
    const p = game.progression;
    expect(option.kind === 'weapon' ? p.weaponLevel(option.id) : p.passiveLevel(option.id)).toBe(option.level);
  });

  it('一次升多級會連續選擇', () => {
    const game = makeGame(pool);
    game.progression.gainXp(5 + 15 + 25);
    game.step();
    expect(game.player.level).toBe(4);
    for (let i = 0; i < 3; i++) {
      expect(game.state).toBe('levelup');
      game.chooseUpgrade(0);
    }
    expect(game.state).toBe('running');
  });

  it('暫停只在 running 時有效', () => {
    const game = makeGame(pool);
    expect(game.pause()).toBe(true);
    expect(game.step()).toBe(false);
    expect(game.chooseUpgrade(0)).toBe(false);
    expect(game.resume()).toBe(true);
    levelUp(game);
    expect(game.pause()).toBe(false);
  });
});

describe('升級抽選', () => {
  it('選項不重複，格數滿後只出現已擁有的', () => {
    const game = makeGame(pool, { config: { maxWeapons: 2, maxPassives: 1 } });
    game.progression.grantWeapon('w-a');
    game.progression.grantPassive('p-a');
    expect(game.progression.grantWeapon('w-b')).toBe(false);
    const seen = new Set<string>();
    setStat(game, 'reroll', 50);
    levelUp(game);
    for (let i = 0; i < 50; i++) {
      expect(new Set(ids(game)).size).toBe(game.upgradeOptions.length);
      ids(game).forEach((id) => seen.add(id));
      game.reroll();
    }
    expect([...seen].sort()).toEqual(['passivep-a', 'weaponstarter', 'weaponw-a']);
  });

  it('權重影響機率；權重 0 與 evolved 不出現', () => {
    const game = makeGame(
      [inertWeapon('common', { weight: 300 }), inertWeapon('rare', { weight: 100 }), inertWeapon('never', { weight: 0 }), inertWeapon('evo', { evolved: true })],
      { config: { optionCount: 1, ownedWeightScale: 0 } },
    );
    setStat(game, 'reroll', 4000);
    levelUp(game);
    const count: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const { id } = game.upgradeOptions[0]!;
      count[id] = (count[id] ?? 0) + 1;
      game.reroll();
    }
    expect(Object.keys(count).sort()).toEqual(['common', 'rare']);
    expect(count['common']! / 4000).toBeCloseTo(0.75, 1);
  });

  it('luck 1 沒有第 4 個選項，luck 2 約一半機率有', () => {
    const rate = (extra: number): number => {
      const game = makeGame(pool);
      setStat(game, 'luck', extra);
      setStat(game, 'reroll', 2000);
      levelUp(game);
      let four = 0;
      for (let i = 0; i < 2000; i++) {
        if (game.upgradeOptions.length === 4) four++;
        game.reroll();
      }
      return four / 2000;
    };
    expect(rate(0)).toBe(0);
    expect(rate(1)).toBeCloseTo(0.5, 1);
    expect(rate(-1)).toBe(0); // luck 0 不應除出異常
  });

  it('reroll、skip、banish 有次數限制', () => {
    const game = makeGame(pool);
    levelUp(game);
    expect([game.reroll(), game.skipUpgrade(), game.banishUpgrade(0)]).toEqual([false, false, false]);
    for (const s of ['reroll', 'skip', 'banish'] as const) setStat(game, s, 1);
    expect([game.reroll(), game.reroll()]).toEqual([true, false]);
    const before = ids(game);
    expect(game.banishUpgrade(1)).toBe(true);
    const after = ids(game);
    expect([after[0], after[2]]).toEqual([before[0], before[2]]);
    expect(before).not.toContain(after[1]);
    expect(game.skipUpgrade()).toBe(true);
    expect(game.state).toBe('running');
    expect(game.progression.remaining('skip')).toBe(0);
  });

  it('banish 的項目整局不再出現', () => {
    const game = makeGame([testPassive('p-a')], { config: { ownedWeightScale: 0 } });
    setStat(game, 'banish', 1);
    levelUp(game);
    expect(ids(game)).toEqual(['passivep-a']);
    game.banishUpgrade(0);
    expect(ids(game)).toEqual(['gold', 'heal']);
    game.chooseUpgrade(0);
    expect(game.player.gold).toBe(25);
    levelUp(game);
    expect(ids(game)).toEqual(['gold', 'heal']);
  });
});

describe('武器與被動', () => {
  it('武器數值套用等級、玩家數值與 ignores', () => {
    const w = inertWeapon('w', { levels: [{ damage: 10, amount: 1 }, { damage: 20 }], ignores: ['amount'] });
    const game = makeGame([w]);
    game.progression.grantWeapon('w');
    game.progression.grantWeapon('w');
    setStat(game, 'might', 0.5);
    setStat(game, 'amount', 2);
    game.step();
    expect(game.progression.weapon('w')!.stats).toMatchObject({ damage: 30, amount: 1 });
    expect(game.progression.grantWeapon('w')).toBe(false);
  });

  it('冷卻、連發間隔與沒有目標時不進冷卻', () => {
    const shots: number[] = [];
    let ready = false;
    const w = inertWeapon('w', {
      levels: [{ cooldown: 1, amount: 3, interval: 0.1 }],
      fire(game, _w, index) {
        if (!ready) return false;
        shots.push(game.stepCount * 10 + index);
      },
    });
    const game = makeGame([w]);
    game.progression.grantWeapon('w');
    run(game, 10);
    ready = true;
    run(game, 61);
    expect(shots).toEqual([110, 171, 232, 710]); // 第 11、17、23 步，下一輪在第 71 步
  });

  it('移除武器會清掉它的攻擊', () => {
    const game = makeGame([inertWeapon('w')]);
    game.progression.grantWeapon('w');
    fireProjectile(game, game.progression.weapon('w')!, 0).life = Infinity;
    game.progression.removeWeapon('w');
    game.step();
    expect(game.attacks.activeCount).toBe(0);
  });

  it('被動升級取代舊等級，移除後完全還原', () => {
    const game = makeGame(pool);
    game.progression.grantPassive('p-a');
    game.progression.grantPassive('p-a');
    expect(game.player.stats.get('might')).toBeCloseTo(1.2);
    expect(game.progression.grantPassive('p-a')).toBe(false);
    game.progression.removePassive('p-a');
    expect(game.player.stats.get('might')).toBe(1);
  });

  it('最大生命改變時維持比例，還原後血量不變', () => {
    const game = makeGame();
    game.player.hp = 50;
    setStat(game, 'maxHp', 100);
    game.syncMaxHp();
    expect(game.player.hp).toBe(100);
    game.player.stats.removeSource('test');
    game.syncMaxHp();
    expect(game.player.hp).toBe(50);
  });
});

describe('進化與寶箱', () => {
  const evo = defineEvolution({ id: 'evo', weapon: 'w-a', passive: 'p-a', result: 'w-a2' });
  const evolved = inertWeapon('w-a2', { evolved: true });

  it('滿級武器加被動，開寶箱後在原格進化，原武器不再出現', () => {
    const game = makeGame([...pool, evo, evolved]);
    game.progression.grantWeapon('w-a');
    game.progression.grantWeapon('w-b');
    game.progression.grantPassive('p-a');
    expect(game.progression.openChest()[0]!.kind).not.toBe('evolution');
    while (game.progression.grantWeapon('w-a'));
    expect(game.progression.openChest()).toEqual([{ kind: 'evolution', id: 'evo', from: 'w-a', to: 'w-a2' }]);
    expect(game.player.weapons.map((w) => w.id)).toEqual(['starter', 'w-a2', 'w-b']);
    setStat(game, 'reroll', 200);
    levelUp(game);
    for (let i = 0; i < 200; i++) {
      expect(ids(game)).not.toContain('weaponw-a');
      game.reroll();
    }
  });

  it('缺少被動或結果武器時不進化也不崩潰', () => {
    const game = makeGame([...pool, evo]);
    expect(game.warnings.some((w) => w.includes('w-a2'))).toBe(true);
    game.progression.grantPassive('p-a');
    while (game.progression.grantWeapon('w-a') || game.progression.weaponLevel('w-a') < 1);
    expect(game.progression.openChest(3)).toHaveLength(3);
    expect(game.progression.weaponLevel('w-a')).toBe(3);
  });

  it('沒有可升級的物品時給金幣', () => {
    const game = makeGame([], { content: [] });
    expect(game.progression.openChest(2).map((r) => r.kind)).toEqual(['gold', 'gold']);
    expect(game.player.gold).toBe(50);
  });
});

describe('掉落物', () => {
  it('擊殺掉經驗，碰到才撿起，並套用 growth', () => {
    const game = makeGame([dummy({ xp: 2 }), testGem, ...pool]);
    setStat(game, 'growth', 0.5);
    game.combat.damageEnemy(put(game, 'dummy', 200), 1e6, 't');
    run(game, 10);
    expect([game.pickups.activeCount, game.player.xp]).toEqual([1, 0]);
    game.pickupSystem.attractAll('xp');
    run(game, 60);
    expect([game.pickups.activeCount, game.player.xp]).toEqual([0, 3]);
  });

  it('數量過多時合併，總值不變', () => {
    const game = makeGame([testGem]);
    for (let i = 0; i < 20; i++) game.spawnPickup('gem', 200 + i * 20, 0, 1);
    expect(game.pickups.activeCount).toBe(5);
    let total = 0;
    for (let i = 0; i < 5; i++) total += game.pickups.at(i).value;
    expect(total).toBe(20);
  });

  it('沒有經驗掉落物時直接給經驗；掉落機率 1 必掉', () => {
    const coin = definePickup({ id: 'coin', color: 0, radius: 5, value: 7, collect: (g, p) => g.progression.gainGold(p.value) });
    const game = makeGame([dummy({ xp: 2, drops: [{ pickup: 'coin', chance: 1 }, { pickup: 'none', chance: 1 }] }), coin]);
    game.combat.damageEnemy(put(game, 'dummy', 200), 1e6, 't');
    expect(game.player.xp).toBe(2);
    expect(game.pickups.activeCount).toBe(1);
    for (const word of ['pickup:none', "'xp'"]) expect(game.warnings.some((w) => w.includes(word))).toBe(true);
  });
});

describe('審查補強', () => {
  it('達到合併上限且舊寶石都在遠方時，把最遠的搬到新位置，數量與總值不變', () => {
    const game = makeGame([testGem]);
    for (let i = 0; i < 5; i++) game.spawnPickup('gem', 100 + i * 100, 0, 1);
    game.spawnPickup('gem', 5000, 0, 1);
    const values: number[] = [];
    let near = 0;
    for (let i = 0; i < game.pickups.activeCount; i++) {
      const p = game.pickups.at(i);
      values.push(p.value);
      if (p.x === 5000 && p.px === 5000) near = p.value;
    }
    expect(values).toHaveLength(5);
    expect([near, values.reduce((a, b) => a + b, 0)]).toEqual([2, 6]);
  });

  it('cooldownAfterDuration 讓冷卻從持續時間結束後起算', () => {
    const count = (cooldownAfterDuration: boolean): number => {
      let shots = 0;
      const w = inertWeapon('starter2', { levels: [{ cooldown: 1, duration: 2 }], cooldownAfterDuration, fire: () => void shots++ });
      const game = makeGame([w]);
      game.progression.grantWeapon('starter2');
      run(game, 600);
      return shots;
    };
    expect([count(false), count(true)]).toEqual([10, 4]);
  });
});

describe('連發時間超過冷卻', () => {
  /** 3600 步內的發射時間點。 */
  const fired = (amount: number, cooldown: number, interval = 0.03): number[] => {
    const at: number[] = [];
    const w = inertWeapon('w', { levels: [{ cooldown, amount, interval }], fire: (g) => void at.push(g.stepCount) });
    const game = makeGame([w]);
    game.progression.grantWeapon('w');
    run(game, 3600);
    return at;
  };

  it('壓縮間隔，平均射速仍等於 數量 ÷ 冷卻', () => {
    for (const [amount, cooldown] of [[4, 0.1], [4, 0.065], [3, 0.065]] as const) {
      const perStep = amount / (cooldown * 60);
      expect(fired(amount, cooldown).length / 3600, `${amount}/${cooldown}`).toBeCloseTo(perStep, 1);
    }
    expect(fired(4, 0.065).length).toBeGreaterThan(fired(4, 0.1).length * 1.5);
    expect(fired(4, 0.065).length).toBeGreaterThan(fired(3, 0.065).length);
  });

  it('壓縮有下限：數量極多時約每步一發，不會無限增加', () => {
    expect(fired(20, 0.01).length / 3600).toBeLessThan(1.1);
  });

  it('壓縮後仍平均分散，不會集中在同一步', () => {
    const count = new Map<number, number>();
    for (const s of fired(4, 0.1)) count.set(s, (count.get(s) ?? 0) + 1);
    expect(Math.max(...count.values())).toBe(1);
  });

  it('放得下時間隔不變', () => {
    expect(fired(3, 1, 0.1).slice(0, 4)).toEqual([1, 7, 13, 61]);
  });
});

describe('金幣數量', () => {
  it('替代選項與寶箱回報的數量已含 greed，與實得相同', () => {
    const game = makeGame([], { content: [] });
    game.player.stats.add({ stat: 'greed', layer: 'percent', value: 0.75, sourceId: 'test' });
    levelUp(game);
    const option = game.upgradeOptions[0]!;
    expect([option.kind, option.amount]).toEqual(['gold', 43.75]);
    game.chooseUpgrade(0);
    expect(game.player.gold).toBe(43.75);
    expect(game.progression.openChest(1)).toEqual([{ kind: 'gold', amount: 43.75 }]);
    expect(game.player.gold).toBe(87.5);
  });
});
