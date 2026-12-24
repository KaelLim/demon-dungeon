import { expect, it } from 'vitest';
import { Game, defineWave } from '../../core';
import { reaper } from './reaper';

const wave = defineWave({ id: 'w', duration: 1, segments: [], final: { enemy: 'reaper' } });

it('死神：時間到登場，追上全力逃跑的玩家；此時死亡算獲勝', () => {
  const game = new Game({ content: [reaper, wave], seed: 1 });
  game.input.moveX = 1;
  for (let i = 0; i < 60; i++) game.step();
  expect(game.enemies.at(0).def.id).toBe('reaper');
  expect(game.state).toBe('running');
  let steps = 0;
  while (game.step() && steps < 3600) steps++;
  expect(steps).toBeLessThan(1800);
  expect(game.result).toBe('victory');
});

it('死神：無法擊退，但可以被擊敗', () => {
  const game = new Game({ content: [reaper, wave], seed: 1 });
  for (let i = 0; i < 60; i++) game.step();
  const e = game.enemies.at(0);
  game.enemySystem.knockback(e, 1, 0, 1e6);
  expect(e.kvx).toBe(0);
  game.combat.damageEnemy(e, 1e9, 'test');
  game.step();
  expect(game.result).toBe('victory');
});
