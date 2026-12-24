import { expect, it } from 'vitest';
import { definePickup } from '../../core';
import { makeGame, run } from '../../core/testKit';
import { magnetism } from './magnetism';

const thing = definePickup({ id: 'thing', color: 0, radius: 5, collect() {} });
const heavy = definePickup({ id: 'heavy', color: 0, radius: 5, tags: ['no-magnet'], collect() {} });

it('磁吸：只吸範圍內的掉落物，範圍受 pickupRange 影響，no-magnet 除外', () => {
  const game = makeGame([magnetism, thing, heavy]);
  const far = game.spawnPickup('thing', 80, 0)!;
  const chest = game.spawnPickup('heavy', 40, 0)!;
  game.spawnPickup('thing', 45, 0);
  run(game, 60);
  expect(game.pickups.activeCount).toBe(2);
  expect(far.x).toBe(80);
  game.player.stats.add({ stat: 'pickupRange', layer: 'percent', value: 1, sourceId: 't' });
  run(game, 60);
  expect(game.pickups.activeCount).toBe(1);
  expect(chest.x).toBe(40);
});

it('停用：放開由它吸起的，不影響被其他來源吸引的，之後不再吸', () => {
  const game = makeGame([magnetism, thing]);
  const near = game.spawnPickup('thing', 48, 0)!;
  const vacuumed = game.spawnPickup('thing', 900, 0)!;
  vacuumed.attracted = true;
  run(game, 3);
  expect(near.x).toBeLessThan(48);
  game.mechanics.disable('magnetism');
  expect(near.attracted).toBe(false);
  expect(vacuumed.attracted).toBe(true);
  const x = near.x;
  run(game, 5);
  expect(near.x).toBe(x);
});

it('停用：先被磁吸吸起、之後又被磁鐵道具吸引的，仍會飛向玩家', () => {
  const magnet = definePickup({ id: 'magnet', color: 0, radius: 5, collect: (g) => g.pickupSystem.attractAll('vacuum') });
  const gem = definePickup({ id: 'gem', color: 0, radius: 5, tags: ['vacuum'], collect() {} });
  const game = makeGame([magnetism, magnet, gem, thing]);
  game.player.stats.add({ stat: 'pickupRange', layer: 'flat', value: 300, sourceId: 't' });
  const g = game.spawnPickup('gem', 300, 0)!;
  const other = game.spawnPickup('thing', -300, 0)!;
  run(game, 1);
  expect([g.attracted, other.attracted]).toEqual([true, true]);
  game.spawnPickup('magnet', 0, 0);
  run(game, 1);
  game.mechanics.disable('magnetism');
  expect([g.attracted, other.attracted]).toEqual([true, false]);
  run(game, 120);
  expect(g.alive).toBe(false);
});
