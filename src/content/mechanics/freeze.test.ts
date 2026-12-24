import { expect, it } from 'vitest';
import { EnemyStatus, definePickup, enemyBlast } from '../../core';
import { dummy, makeGame, put, run } from '../../core/testKit';
import { freeze } from './freeze';

const ICE = ['ice'];
const walker = dummy({ id: 'walker', damage: 10, step: (_g, e) => void (e.vx = 60) }); // 每步 1 單位
const boss = dummy({ id: 'boss', ignoreCap: true, step: (_g, e) => void (e.vx = 60) });
const clock = definePickup({ id: 'clock', color: 0, radius: 5, tags: ['freeze-all'], collect() {} });

it('緩速 1.5 秒後恢復；無 ice 標籤不受影響', () => {
  const game = makeGame([freeze, walker]);
  const e = put(game, 'walker', 100);
  game.combat.damageEnemy(e, 1, 't');
  run(game, 10);
  expect(e.x).toBeCloseTo(110, 6);
  game.combat.damageEnemy(e, 1, 't', ICE);
  run(game, 90);
  expect(e.x).toBeCloseTo(110 + 54, 6);
  run(game, 10);
  expect(e.x).toBeCloseTo(174, 6);
});

it('累積 4 次命中凍結，解凍後有免疫期；Boss 只會緩速', () => {
  const game = makeGame([freeze, walker, boss]);
  const e = put(game, 'walker', 100);
  const b = put(game, 'boss', 100, 200);
  const hit = (): void => {
    for (let i = 0; i < 4; i++) for (const t of [e, b]) game.combat.damageEnemy(t, 1, 't', ICE);
  };
  hit();
  run(game, 72);
  expect(e.x).toBe(100);
  expect(b.x).toBeCloseTo(100 + 72 * 0.6, 6);
  hit();
  run(game, 10);
  expect(e.x).toBeCloseTo(106, 6); // 免疫期只緩速
});

it('freeze-all 掉落物凍結全場 5 秒，凍結的怪物沒有接觸傷害', () => {
  const game = makeGame([freeze, walker, clock]);
  const touching = put(game, 'walker', 0);
  const outside = put(game, 'walker', 700);
  game.spawnPickup('clock', 0, 0);
  game.player.invuln = 2;
  run(game, 1);
  const { x } = touching;
  run(game, 299);
  expect(touching.x).toBe(x);
  expect(outside.x).toBeCloseTo(1000, 6);
  expect(game.player.hp).toBe(100);
  run(game, 40);
  expect(touching.x).toBeGreaterThan(x);
  expect(game.player.hp).toBeLessThan(100);
});

it('停用後立即恢復行動與接觸傷害', () => {
  const game = makeGame([freeze, walker]);
  const e = put(game, 'walker', -15);
  for (let i = 0; i < 4; i++) game.combat.damageEnemy(e, 1, 't', ICE);
  run(game, 5);
  expect(e.x).toBe(-15);
  expect(game.player.hp).toBe(100);
  game.mechanics.disable('freeze');
  run(game, 40);
  expect(e.x).toBeCloseTo(25, 6);
  expect(game.player.hp).toBeLessThan(100);
});

it('狀態旗標：緩速、凍結，結束或停用後清除', () => {
  const game = makeGame([freeze, walker]);
  const e = put(game, 'walker', 200);
  game.combat.damageEnemy(e, 1, 't', ICE);
  run(game, 1);
  expect(e.status).toBe(EnemyStatus.Slowed);
  for (let i = 0; i < 3; i++) game.combat.damageEnemy(e, 1, 't', ICE);
  run(game, 1);
  expect(e.status).toBe(EnemyStatus.Frozen);
  run(game, 300);
  expect(e.status).toBe(0);
  for (let i = 0; i < 4; i++) game.combat.damageEnemy(e, 1, 't', ICE);
  run(game, 1);
  expect(e.status).toBe(EnemyStatus.Frozen);
  game.mechanics.disable('freeze');
  expect(e.status).toBe(0);
});

it('凍結施法者時，它的範圍攻擊預警也暫停', () => {
  const game = makeGame([freeze, walker]);
  const e = put(game, 'walker', 200);
  enemyBlast(game, e, 0, 0, 50, 0.5);
  for (let i = 0; i < 4; i++) game.combat.damageEnemy(e, 1, 't', ICE);
  run(game, 72);
  expect(game.player.hp).toBe(100);
  run(game, 30);
  expect(game.player.hp).toBe(100);
  run(game, 1);
  expect(game.player.hp).toBe(90);
});

it('凍結的怪物不會替未凍結的怪物擋下接觸傷害', () => {
  const weak = dummy({ id: 'weak', damage: 5, solid: false });
  const strong = dummy({ id: 'strong', damage: 20, solid: false });
  for (const n of [0, 1, 10, 40]) {
    const game = makeGame([freeze, weak, strong, clock]);
    game.player.invuln = 2;
    for (let i = 0; i < n; i++) put(game, 'strong', 0);
    game.spawnPickup('clock', 0, 0);
    run(game, 1);
    put(game, 'weak', 0);
    game.player.invuln = 0;
    run(game, 1);
    expect(game.player.hp, `${n} 隻凍結`).toBe(95);
  }
});
