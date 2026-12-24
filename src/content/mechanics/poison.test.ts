import { expect, it } from 'vitest';
import { EnemyStatus } from '../../core';
import { Game, defineCharacter, setCircle } from '../../core';
import { dummy, inertWeapon, makeGame, put, run } from '../../core/testKit';
import { poison } from './poison';

const POISON = ['poison'];

it('中毒：每層每次 5%，最多 5 層，4 秒 8 次後結束', () => {
  const lost = (hits: number): number => {
    const game = makeGame([poison, dummy({ hp: 1e5 })]);
    const e = put(game, 'dummy', 100);
    for (let i = 0; i < hits; i++) game.combat.damageEnemy(e, 100, 't', POISON);
    const { hp } = e;
    run(game, 600);
    return hp - e.hp;
  };
  expect(lost(1)).toBeCloseTo(8 * 5, 6);
  expect(lost(3)).toBeCloseTo(8 * 15, 6);
  expect(lost(9)).toBeCloseTo(8 * 25, 6);
});

it('角色帶 imbue-poison 時，任何攻擊命中都附加；直接傷害不會', () => {
  const game = new Game({ seed: 1, content: [
    poison, dummy(), inertWeapon('w'), defineCharacter({ id: 'c', color: 0, tags: ['imbue-poison'], startingWeapon: 'w' }),
  ] });
  const struck = put(game, 'dummy', 100);
  const direct = put(game, 'dummy', 300);
  const a = game.spawnAttack(100, 0);
  setCircle(a.shape, 100, 0, 5);
  a.damage = 100;
  run(game, 1);
  game.combat.damageEnemy(direct, 100, 't');
  run(game, 600);
  expect(struck.hp).toBeCloseTo(1000 - 100 - 40, 6);
  expect(direct.hp).toBe(900);
});

it('停用後立即解毒，之後的命中也不再附加', () => {
  const game = makeGame([poison, dummy()]);
  const e = put(game, 'dummy', 100);
  game.combat.damageEnemy(e, 100, 't', POISON);
  run(game, 40);
  expect(e.hp).toBeCloseTo(895, 6);
  game.mechanics.disable('poison');
  game.combat.damageEnemy(e, 100, 't', POISON);
  run(game, 300);
  expect(e.hp).toBeCloseTo(795, 6);
});

it('狀態旗標：中毒期間設定，結束或停用後清除', () => {
  const game = makeGame([poison, dummy()]);
  const e = put(game, 'dummy', 100);
  game.combat.damageEnemy(e, 100, 't', ['poison']);
  expect(e.status).toBe(EnemyStatus.Poisoned);
  run(game, 240);
  expect(e.status).toBe(0);
  game.combat.damageEnemy(e, 100, 't', ['poison']);
  game.mechanics.disable('poison');
  expect(e.status).toBe(0);
});
