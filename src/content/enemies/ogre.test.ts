import { expect, it } from 'vitest';
import { Game, definePickup } from '../../core';
import { ogre } from './ogre';

const chest = definePickup({ id: 'chest', color: 0, radius: 5, collect() {} });

it('巨魔：蓄力重擊有預警，範圍內受傷，離開則否', () => {
  for (const flee of [false, true]) {
    const game = new Game({ content: [ogre, chest], seed: 1 });
    const e = game.spawnEnemy('ogre', 115, 0)!;
    e.timer = 1000; // 略過開場冷卻
    game.step();
    expect([e.state, e.vx, game.attacks.activeCount]).toEqual([1, 0, 1]);
    if (flee) game.input.moveX = -1;
    for (let i = 0; i < 47; i++) game.step();
    expect(game.player.hp).toBe(game.player.maxHp);
    game.step();
    expect(game.player.hp).toBe(flee ? game.player.maxHp : game.player.maxHp - ogre.damage * 1.5);
    expect(e.state).toBe(0);
  }
});

it('巨魔：死亡必掉寶箱，且不受數量上限阻擋', () => {
  const game = new Game({ content: [ogre, chest], seed: 1, config: { maxEnemies: 0 } });
  game.player.stats.add({ stat: 'luck', layer: 'multiply', value: 0, sourceId: 't' }); // 必掉不受 luck 影響
  const e = game.spawnEnemy('ogre', 300, 0)!;
  game.combat.damageEnemy(e, 1e6, 'test');
  const ids = Array.from({ length: game.pickups.activeCount }, (_, i) => game.pickups.at(i).def.id);
  expect(ids).toEqual(['chest']);
});
