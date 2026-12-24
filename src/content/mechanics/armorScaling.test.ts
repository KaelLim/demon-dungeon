import { expect, it } from 'vitest';
import { dummy, makeGame, put } from '../../core/testKit';
import { armorScaling } from './armorScaling';

it('護甲減傷：在固定減免後再依護甲減百分比，停用後護甲完全無效', () => {
  const game = makeGame([armorScaling, dummy({ armor: 5 })]);
  const { player } = game;
  const take = (amount: number): number => {
    player.hp = 100;
    player.invuln = 0;
    return game.combat.damagePlayer(amount, 't');
  };
  expect(take(50)).toBe(50); // 無護甲時不變
  const handle = player.stats.add({ stat: 'armor', layer: 'flat', value: 5, sourceId: 't' });
  expect(take(65)).toBeCloseTo(60 * (25 / 30), 10);
  expect(take(6)).toBe(1); // 至少 1
  expect(game.combat.damageEnemy(put(game, 'dummy', 100), 50, 't')).toBe(45); // 怪物不受影響
  game.mechanics.disable('armor-scaling');
  expect(take(65)).toBe(65);
  expect(game.combat.damageEnemy(put(game, 'dummy', 100), 50, 't')).toBe(50);
  player.stats.remove(handle);
  player.stats.add({ stat: 'armor', layer: 'flat', value: -5, sourceId: 't' });
  game.mechanics.enable('armor-scaling');
  expect(take(50)).toBe(55); // 負護甲只有固定增傷
});

it('護甲在乘算之後扣減，且至少造成 1 點', () => {
  const game = makeGame([armorScaling, dummy({ armor: 3 })]);
  const e = put(game, 'dummy', 100);
  game.damage.add('pre', (i) => void (i.amount *= 2));
  expect(game.combat.damageEnemy(e, 10, 't')).toBe(17);
  expect(game.combat.damageEnemy(e, 1, 't')).toBe(1);
  expect(e.hp).toBe(1000 - 18);
});

it("帶 'ignore-armor' 標籤的傷害不受護甲影響", () => {
  const game = makeGame([armorScaling, dummy({ armor: 50 })]);
  expect(game.combat.damageEnemy(put(game, 'dummy', 100), 1000, 't', ['ignore-armor'])).toBe(1000);
});
