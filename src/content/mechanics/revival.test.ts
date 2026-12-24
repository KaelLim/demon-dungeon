import { expect, it } from 'vitest';
import type { Game } from '../../core';
import { dummy, makeGame, put, run } from '../../core/testKit';
import { revival } from './revival';

function die(game: Game): void {
  game.player.invuln = 0;
  game.combat.damagePlayer(1e6, 't');
}

it('復活衝擊波：復活時傷害周圍怪物一次，範圍外不受影響', () => {
  const game = makeGame([revival, dummy()]);
  game.player.stats.add({ stat: 'revival', layer: 'flat', value: 1, sourceId: 't' });
  const near = put(game, 'dummy', 150);
  const far = put(game, 'dummy', 400);
  run(game, 1);
  die(game);
  expect(game.state).toBe('running');
  run(game, 30);
  expect(near.hp).toBe(950);
  expect(far.hp).toBe(1000);
  expect(game.attacks.activeCount).toBe(0);
  die(game);
  expect(game.result).toBe('defeat'); // 次數用完
});

it('停用：進行中的衝擊波消失，且不再復活', () => {
  const game = makeGame([revival, dummy()]);
  game.player.stats.add({ stat: 'revival', layer: 'flat', value: 2, sourceId: 't' });
  const e = put(game, 'dummy', 150);
  run(game, 1);
  die(game);
  game.mechanics.disable('revival');
  run(game, 1);
  expect(game.attacks.activeCount).toBe(0);
  expect(e.hp).toBe(1000);
  die(game);
  expect([game.result, game.player.revivalsUsed]).toEqual(['defeat', 1]);
});

it('死亡時先用復活再判敗：回復一半生命並短暫無敵', () => {
  const game = makeGame([revival, dummy({ damage: 1000, mass: Infinity })]);
  const remaining: number[] = [];
  game.events.on('revived', (e) => void remaining.push(e.remaining));
  game.player.stats.add({ stat: 'revival', layer: 'flat', value: 1, sourceId: 't' });
  put(game, 'dummy', 0);
  run(game, 1);
  expect([game.state, game.player.hp, remaining]).toEqual(['running', 50, [0]]);
  run(game, 200);
  expect([game.state, game.result]).toEqual(['gameover', 'defeat']);
  expect(game.step()).toBe(false);
});

it('停用：收回復活給的無敵，只留下受傷本來就有的部分', () => {
  const start = (): Game => {
    const game = makeGame([revival]);
    game.player.stats.add({ stat: 'revival', layer: 'flat', value: 1, sourceId: 't' });
    run(game, 1);
    die(game);
    expect(game.player.invuln).toBe(game.config.reviveInvulnSteps);
    return game;
  };
  const a = start();
  a.mechanics.disable('revival');
  expect(a.player.invuln).toBe(a.config.playerInvulnSteps);

  const b = start();
  run(b, 10);
  b.mechanics.disable('revival');
  expect(b.player.invuln).toBe(b.config.playerInvulnSteps - 10);

  const c = start();
  run(c, 60);
  c.mechanics.disable('revival');
  expect(c.player.invuln).toBe(0);

  // 之後被其他來源改寫的無敵不可動
  const d = start();
  run(d, 5);
  d.player.invuln = 500;
  d.mechanics.disable('revival');
  expect(d.player.invuln).toBe(500);
});
