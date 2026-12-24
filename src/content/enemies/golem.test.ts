import { expect, it } from 'vitest';
import { Game, defineMechanic } from '../../core';
import { golem } from './golem';

// 護甲由機制模組處理；這裡用最簡單的替身
const armor = defineMechanic({
  id: 'armor',
  install: (ctx) => ctx.onDamage('mitigation', (i) => void (i.amount -= i.enemy?.def.armor ?? 0)),
});

it('石像：護甲減傷，且幾乎不受擊退', () => {
  const game = new Game({ content: [golem, armor], seed: 1 });
  const e = game.spawnEnemy('golem', 300, 0)!;
  expect(game.combat.damageEnemy(e, 10, 'test')).toBe(10 - golem.armor!);
  game.enemySystem.knockback(e, 1, 0, 400);
  expect(e.kvx).toBe(400 / golem.mass!);
  game.step();
  expect(e.vx).toBeCloseTo(-golem.speed, 6);
});
