import { expect, it } from 'vitest';
import { Game, defineEnemy, type Enemy } from '../../core';
import { demonLord } from './demonLord';

const minion = defineEnemy({ id: 'bat', color: 0, hp: 5, speed: 0, damage: 0, radius: 5, xp: 0, step() {} });

function create(): { game: Game; boss: Enemy } {
  const game = new Game({ content: [demonLord, minion], seed: 1 });
  return { game, boss: game.spawnEnemy('demon-lord', 400, 0)! };
}

/** 直接指定下一個招式並觸發。 */
function cast(game: Game, boss: Enemy, skill: number): void {
  boss.state = 0;
  boss.data[0] = skill;
  boss.timer = 1000;
  game.step();
}

it('惡魔領主：環形彈幕，狂暴後更多', () => {
  const { game, boss } = create();
  cast(game, boss, 0);
  expect(game.attacks.activeCount).toBe(16);
  boss.hp = boss.maxHp * 0.4;
  cast(game, boss, 0);
  expect(game.attacks.activeCount).toBe(16 + 24);
});

it('惡魔領主：蓄力後衝刺，能撞到站著不動的玩家', () => {
  const { game, boss } = create();
  cast(game, boss, 1);
  expect(boss.state).toBe(1);
  while (boss.state === 1) game.step();
  expect(Math.abs(boss.vx)).toBeGreaterThan(300);
  while (boss.state === 2) game.step();
  expect(game.player.hp).toBeLessThan(game.player.maxHp);
});

it('惡魔領主：落點轟炸有預警', () => {
  const { game, boss } = create();
  cast(game, boss, 2);
  expect(game.attacks.activeCount).toBe(5);
  for (let i = 0; i < 53; i++) game.step();
  expect(game.player.hp).toBe(game.player.maxHp);
  game.step();
  expect(game.player.hp).toBe(game.player.maxHp - demonLord.damage);
});

it('惡魔領主：召喚小怪，並依序輪替四種招式', () => {
  const { game, boss } = create();
  cast(game, boss, 3);
  expect(game.enemies.activeCount).toBe(9);
  expect(boss.data[0]).toBe(0);
});
