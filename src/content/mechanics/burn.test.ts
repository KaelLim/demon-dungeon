import { expect, it } from 'vitest';
import { EnemyStatus } from '../../core';
import { dummy, makeGame, put, run } from '../../core/testKit';
import { burn } from './burn';

const FIRE = ['fire'];

it('燃燒：3 秒內 6 次、每次 15%；只由 fire 標籤觸發', () => {
  const game = makeGame([burn, dummy()]);
  const e = put(game, 'dummy', 100);
  const plain = put(game, 'dummy', 200);
  game.combat.damageEnemy(e, 100, 't', FIRE);
  game.combat.damageEnemy(plain, 100, 't');
  run(game, 600);
  expect(e.hp).toBeCloseTo(1000 - 100 - 6 * 15, 6);
  expect(plain.hp).toBe(900);
});

it('不疊加，保留較強的一次；連續命中不會讓傷害中斷', () => {
  const game = makeGame([burn, dummy()]);
  const e = put(game, 'dummy', 100);
  let burned = 0;
  game.events.on('hit', (i) => void (i.sourceId === 'mechanic:burn' && (burned += i.dealt)));
  game.combat.damageEnemy(e, 100, 't', FIRE);
  for (let i = 0; i < 12; i++) {
    run(game, 10);
    game.combat.damageEnemy(e, 1, 't', FIRE);
  }
  expect(burned).toBeCloseTo(4 * 15, 6);
});

it('可致死並計入擊殺；停用後火焰立即熄滅，重新啟用也不會復燃', () => {
  const game = makeGame([burn, dummy({ hp: 110 }), dummy({ id: 'tough' })]);
  const weak = put(game, 'dummy', 100);
  const tough = put(game, 'tough', 200);
  game.combat.damageEnemy(weak, 100, 't', FIRE);
  game.combat.damageEnemy(tough, 100, 't', FIRE);
  run(game, 31);
  expect(weak.alive).toBe(false);
  expect(game.player.kills).toBe(1);
  game.mechanics.disable('burn');
  const { hp } = tough;
  run(game, 60);
  game.mechanics.enable('burn');
  run(game, 60);
  expect(tough.hp).toBe(hp);
});

it('狀態旗標：燃燒期間設定，結束或停用後清除', () => {
  const game = makeGame([burn, dummy()]);
  const e = put(game, 'dummy', 100);
  game.combat.damageEnemy(e, 100, 't', FIRE);
  expect(e.status).toBe(EnemyStatus.Burning);
  run(game, 180);
  expect(e.status).toBe(0);
  game.combat.damageEnemy(e, 100, 't', FIRE);
  game.mechanics.disable('burn');
  expect(e.status).toBe(0);
});
