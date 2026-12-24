import { expect, it } from 'vitest';
import { definePickup, type Game, type ModuleDef } from '../../core';
import { dummy, makeGame, put, run } from '../../core/testKit';
import { lootDrops } from './lootDrops';

/** 沒有波次時預設 15 分鐘就結束，不夠測機率。 */
const LONG = { duration: 1e6 };
const item = (id: string): ModuleDef => definePickup({ id, color: 0, radius: 1, collect() {} });

function farm(game: Game, kills: number, stepsBetween: number): string[] {
  const start = game.pickups.activeCount;
  for (let i = 0; i < kills; i++) {
    game.combat.damageEnemy(put(game, 'dummy', 500), 1e6, 't');
    run(game, stepsBetween);
  }
  const out: string[] = [];
  for (let i = start; i < game.pickups.activeCount; i++) out.push(game.pickups.at(i).def.id);
  return out;
}

it('隨機掉落：有機率掉出道具，兩次之間有冷卻；停用後不再掉落', () => {
  const all = ['gold-coin', 'potion', 'magnet', 'bomb', 'frost-clock'];
  const game = makeGame([lootDrops, dummy(), ...all.map(item)], LONG);
  game.player.stats.add({ stat: 'luck', layer: 'flat', value: 99, sourceId: 't' }); // 必定掉落
  expect(farm(game, 30, 6)).toHaveLength(1); // 180 步內只有一次
  run(game, 180);
  expect(new Set(farm(game, 300, 180))).toEqual(new Set(all));
  game.mechanics.disable('loot-drops');
  expect(farm(game, 50, 180)).toEqual([]);
});

it('掉落機率約 2%', () => {
  const game = makeGame([lootDrops, dummy(), item('potion')], LONG);
  const n = farm(game, 3000, 180).length;
  expect(n).toBeGreaterThan(35);
  expect(n).toBeLessThan(90);
});

it('缺少掉落物時警告並略過；全部缺少也不崩潰', () => {
  const partial = makeGame([lootDrops, dummy(), item('potion')], LONG);
  partial.player.stats.add({ stat: 'luck', layer: 'flat', value: 99, sourceId: 't' });
  expect(partial.warnings.some((w) => w.includes('pickup:bomb'))).toBe(true);
  expect(new Set(farm(partial, 20, 180))).toEqual(new Set(['potion']));
  const none = makeGame([lootDrops, dummy()], LONG);
  none.player.stats.add({ stat: 'luck', layer: 'flat', value: 99, sourceId: 't' });
  expect(farm(none, 20, 180)).toEqual([]);
});
