import { expect, it } from 'vitest';
import { makeGame, run } from '../../core/testKit';
import { recovery } from './recovery';

it('回血：8 秒未受傷後每秒回復 0.5%，受傷即中斷，停用即還原', () => {
  const game = makeGame([recovery]);
  const { player } = game;
  player.hp = 50;
  run(game, 480);
  expect(player.hp).toBe(50);
  run(game, 601);
  expect(player.stats.get('regen')).toBe(0.5);
  expect(player.hp).toBeCloseTo(55, 1);

  // 最大生命改變時跟著調整
  const handle = player.stats.add({ stat: 'maxHp', layer: 'flat', value: 100, sourceId: 't' });
  run(game, 2);
  expect(player.stats.get('regen')).toBe(1);
  player.stats.remove(handle);

  game.combat.damagePlayer(5, 't');
  expect(player.stats.get('regen')).toBe(0);
  run(game, 479);
  expect(player.stats.get('regen')).toBe(0);
  run(game, 2);
  expect(player.stats.get('regen')).toBe(0.5);

  game.mechanics.disable('recovery');
  expect(player.stats.get('regen')).toBe(0);
  expect(player.stats.modifiers).toHaveLength(0);
});

it('依 regen 數值回復；停用後 regen 無效', () => {
  const game = makeGame([recovery]);
  const { player } = game;
  player.hp = 50;
  player.stats.add({ stat: 'regen', layer: 'flat', value: 3, sourceId: 't' });
  run(game, 60);
  expect(player.hp).toBeCloseTo(53);
  game.mechanics.disable('recovery');
  run(game, 60);
  expect(player.hp).toBeCloseTo(53);
});

it('負的回復會流失生命但不致死', () => {
  const game = makeGame([recovery]);
  game.player.stats.add({ stat: 'regen', layer: 'flat', value: -60, sourceId: 't' });
  run(game, 60);
  expect(game.player.hp).toBeCloseTo(40);
  run(game, 600);
  expect([game.player.hp, game.state]).toEqual([1, 'running']);
});
