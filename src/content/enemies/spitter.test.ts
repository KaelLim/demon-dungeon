import { expect, it } from 'vitest';
import { Game, Layer } from '../../core';
import { spitter } from './spitter';

const create = (): Game => new Game({ content: [spitter], seed: 1 });

it('噴吐者：太遠靠近、太近後退', () => {
  const game = create();
  const far = game.spawnEnemy('spitter', 500, 0)!;
  const near = game.spawnEnemy('spitter', -100, 0)!;
  game.step();
  expect(far.vx).toBeLessThan(0);
  expect(near.vx).toBeLessThan(0);
  for (let i = 0; i < 900; i++) game.step();
  for (const e of [far, near]) {
    const d = Math.hypot(e.x, e.y);
    expect(d).toBeGreaterThan(160);
    expect(d).toBeLessThan(300);
  }
});

it('噴吐者：子彈經由核心判定傷到玩家', () => {
  const game = create();
  game.spawnEnemy('spitter', 220, 0);
  const sources: string[] = [];
  game.events.on('damageTaken', (i) => void sources.push(`${i.sourceId}/${i.attack?.mask === Layer.PlayerHurt}`));
  for (let i = 0; i < 400; i++) game.step();
  expect(sources.length).toBeGreaterThan(0);
  expect(new Set(sources)).toEqual(new Set(['enemy:spitter/true']));
  expect(game.player.hp).toBe(game.player.maxHp - sources.length * spitter.damage);
});

it('噴吐者：不從畫面外開火', () => {
  const game = create();
  const e = game.spawnEnemy('spitter', 1200, 0)!;
  e.timer = 1000;
  game.step();
  expect(game.attacks.activeCount).toBe(0);
});
