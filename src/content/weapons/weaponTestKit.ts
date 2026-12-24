// 武器測試共用的工具，只供 *.test.ts 使用，不是模組。
import {
  Game, defineCharacter, defineEnemy,
  type Attack, type Enemy, type ModuleDef, type PlayerStat, type WeaponDef, type WeaponInstance,
} from '../../core';

export interface Hit {
  readonly step: number;
  readonly uid: number;
  readonly amount: number;
}

export interface Bench {
  readonly game: Game;
  readonly weapon: WeaponInstance;
  /** 依發生順序記錄的所有命中。 */
  readonly hits: Hit[];
  /** 放一隻靜止、打不死、無接觸傷害的木樁。 */
  put(x: number, y: number, radius?: number): Enemy;
  run(steps: number): void;
  hitsOn(enemy: Enemy): Hit[];
  /** 目前場上由受測武器產生的攻擊。 */
  live(): Attack[];
}

/** 只有受測武器、沒有波次的遊戲。沒有機制模組，因此不會暴擊也不會擊退。 */
export function bench(
  def: WeaponDef, level: number, stats: Partial<Record<PlayerStat, number>> = {}, extra: readonly ModuleDef[] = [],
): Bench {
  const stump = (radius: number): ModuleDef =>
    defineEnemy({ id: `stump-${radius}`, color: 0, hp: 1e9, speed: 0, damage: 0, radius, xp: 0, solid: false, step() {} });
  const game = new Game({
    seed: 11,
    content: [def, defineCharacter({ id: 'tester', color: 0, startingWeapon: def.id }), stump(4), stump(10), ...extra],
  });
  for (let i = 1; i < level; i++) if (!game.progression.grantWeapon(def.id)) throw new Error(`無法升到 ${level} 級`);
  for (const [stat, value] of Object.entries(stats)) {
    game.player.stats.add({ stat: stat as PlayerStat, layer: 'flat', value, sourceId: 'test' });
  }
  const weapon = game.player.weapons[0]!;
  const hits: Hit[] = [];
  game.events.on('hit', (i) => void hits.push({ step: game.stepCount, uid: i.enemy!.uid, amount: i.amount }));
  return {
    game,
    weapon,
    hits,
    put(x, y, radius = 10) {
      const e = game.spawnEnemy(`stump-${radius}`, x, y);
      if (e === null) throw new Error('木樁生成失敗');
      return e;
    },
    run(steps) {
      for (let i = 0; i < steps; i++) game.step();
    },
    hitsOn: (enemy) => hits.filter((h) => h.uid === enemy.uid),
    live() {
      const out: Attack[] = [];
      for (let i = 0; i < game.attacks.activeCount; i++) {
        const a = game.attacks.at(i);
        if (a.alive && a.weapon === weapon) out.push(a);
      }
      return out;
    },
  };
}
