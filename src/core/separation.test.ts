import { describe, expect, it } from 'vitest';
import { moveToward } from './helpers';
import { Rng } from './rng';
import { Separation, type Pushable } from './separation';
import { dummy, makeGame, put, run } from './testKit';

const item = (x: number, y: number, radius: number, invMass = 1): Pushable => ({ x, y, radius, invMass, pushX: 0, pushY: 0 });

describe('互推', () => {
  it('與暴力法一致：大小混雜、負座標、跨越循環邊界、零重量倒數', () => {
    const r = new Rng('sep');
    const sep = new Separation();
    let moved = 0;
    for (let round = 0; round < 30; round++) {
      const spread = r.pick([100, 400, 2500])!;
      const items = Array.from({ length: 300 }, () =>
        item(r.range(-spread, spread), r.range(-spread, spread), r.chance(0.05) ? r.range(40, 120) : r.range(4, 16), r.pick([1, 0.25, 0])!));
      const want = items.map((a, i) => {
        let x = 0;
        let y = 0;
        items.forEach((b, j) => {
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          const over = a.radius + b.radius - d;
          if (i === j || over <= 0 || a.invMass + b.invMass === 0) return;
          const k = (over * 0.3 * a.invMass) / (a.invMass + b.invMass) / d;
          x -= (b.x - a.x) * k;
          y -= (b.y - a.y) * k;
        });
        return [x, y] as const;
      });
      sep.run(items, items.length, 0.3, Infinity);
      items.forEach((a, i) => {
        expect(a.pushX).toBeCloseTo(want[i]![0], 8);
        expect(a.pushY).toBeCloseTo(want[i]![1], 8);
        if (a.pushX !== 0) moved++;
      });
    }
    expect(moved).toBeGreaterThan(1000);
  });

  it('位移不超過上限', () => {
    const items = [item(0, 0, 50), item(1, 0, 50)];
    new Separation().run(items, 2, 1, 3);
    expect(items.map((i) => i.x)).toEqual([-3, 4]);
  });

  it('300 隻持續圍攻時不會塌縮成一團', () => {
    const game = makeGame([dummy({ id: 'c', speed: 60, radius: 11, step: (g, e) => moveToward(e, g.player) })]);
    const rng = new Rng('crowd');
    for (let i = 0; i < 300; i++) {
      const a = rng.angle();
      const d = rng.range(200, 600);
      put(game, 'c', Math.cos(a) * d, Math.sin(a) * d);
    }
    run(game, 1200);
    let sum = 0;
    for (let i = 0; i < 300; i++) {
      const a = game.enemies.at(i);
      let deepest = 0;
      for (let j = 0; j < 300; j++) {
        const b = game.enemies.at(j);
        if (i !== j) deepest = Math.max(deepest, 1 - Math.hypot(a.x - b.x, a.y - b.y) / 22);
      }
      sum += deepest;
    }
    expect(sum / 300).toBeLessThan(0.4);
  });
});
