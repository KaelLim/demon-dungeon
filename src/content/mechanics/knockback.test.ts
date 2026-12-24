import { expect, it } from 'vitest';
import { setCircle } from '../../core';
import { dummy, makeGame, put, run } from '../../core/testKit';
import { knockback } from './knockback';

it('擊退：依重量推開，停用時立即停下且之後不再擊退', () => {
  const game = makeGame([knockback, dummy(), dummy({ id: 'heavy', mass: 4 }), dummy({ id: 'fixed', mass: Infinity })]);
  const light = put(game, 'dummy', 100, 0);
  const heavy = put(game, 'heavy', 100, 200);
  const fixed = put(game, 'fixed', 100, 400);
  const strike = (): void => {
    for (const e of [light, heavy, fixed]) {
      const a = game.spawnAttack(e.x - 5, e.y);
      setCircle(a.shape, a.x, a.y, 10);
      a.knockback = 400;
      a.damage = 1;
      a.pierce = Infinity;
    }
    run(game, 1);
  };
  strike();
  run(game, 60);
  const moved = light.x - 100;
  expect(moved).toBeGreaterThan(20);
  expect((heavy.x - 100) / moved).toBeCloseTo(0.25, 1);
  expect(fixed.x).toBe(100);

  strike();
  expect(light.kvx).toBeGreaterThan(0);
  game.mechanics.disable('knockback');
  const x = light.x;
  run(game, 10);
  strike();
  run(game, 10);
  expect(light.x).toBe(x);
});
