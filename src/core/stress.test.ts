// 壓力測試：3000 怪 + 1000 投射物 + 2000 寶石，平均每步須低於 8ms。
import { expect, it } from 'vitest';
import type { Attack } from './entities';
import type { Game } from './game';
import { moveToward } from './helpers';
import { definePickup } from './modules';
import { TAU } from './math';
import { setCircle } from './shapes';
import { dummy, makeGame } from './testKit';

const ENEMIES = 3000;
const PROJECTILES = 1000;
const GEMS = 2000;
const WARMUP = 120;
const STEPS = 900;
const BUDGET_MS = 8;

const chaser = dummy({ id: 'chaser', hp: 1e9, speed: 60, damage: 1, radius: 11, step: (g, e) => moveToward(e, g.player) });
const gem = definePickup({ id: 'gem', color: 0, radius: 6, collect() {} });

function aim(game: Game, a: Attack): void {
  const angle = game.rng('stress').angle();
  a.x = game.player.x;
  a.y = game.player.y;
  a.vx = Math.cos(angle) * 500;
  a.vy = Math.sin(angle) * 500;
}

/** 每次都維持滿額：投射物到期就換新的，寶石被撿走就補上。 */
function refill(game: Game): void {
  const rng = game.rng('stress');
  while (game.attacks.activeCount < PROJECTILES) {
    const a = game.spawnAttack(game.player.x, game.player.y);
    setCircle(a.shape, a.x, a.y, 6);
    a.damage = 5;
    a.sweep = true;
    a.pierce = 3;
    a.hitInterval = 20;
    a.life = rng.int(30, 120);
    aim(game, a);
  }
  while (game.pickups.activeCount < GEMS) {
    const angle = rng.angle();
    const d = rng.range(100, 900);
    game.spawnPickup('gem', game.player.x + Math.cos(angle) * d, game.player.y + Math.sin(angle) * d);
  }
}

function measure(moving: boolean): { mean: number; p99: number; max: number } {
  const game = makeGame([chaser, gem]);
  game.player.stats.add({ stat: 'maxHp', layer: 'flat', value: 1e9, sourceId: 't' });
  const rng = game.rng('stress');
  for (let i = 0; i < ENEMIES; i++) {
    const angle = rng.angle();
    const d = moving ? rng.range(100, 900) : rng.range(20, 500);
    game.spawnEnemy('chaser', Math.cos(angle) * d, Math.sin(angle) * d);
  }
  const times: number[] = [];
  for (let i = 0; i < WARMUP + STEPS; i++) {
    refill(game);
    if (moving) {
      game.input.moveX = Math.cos((i / 240) * TAU);
      game.input.moveY = Math.sin((i / 240) * TAU);
    }
    const start = performance.now();
    game.step();
    if (i >= WARMUP) times.push(performance.now() - start);
  }
  expect([game.state, game.enemies.activeCount]).toEqual(['running', ENEMIES]);
  times.sort((a, b) => a - b);
  return {
    mean: times.reduce((s, t) => s + t, 0) / times.length,
    p99: times[Math.floor(times.length * 0.99)]!,
    max: times.at(-1)!,
  };
}

it.each([['玩家繞圈', true], ['玩家不動、怪物全擠在周圍', false]] as const)('%s', (name, moving) => {
  const { mean, p99, max } = measure(moving);
  console.log(`[壓力] ${name}：平均 ${mean.toFixed(2)} ms，p99 ${p99.toFixed(2)} ms，最大 ${max.toFixed(2)} ms`);
  expect(mean).toBeLessThan(BUDGET_MS);
}, 60_000);
