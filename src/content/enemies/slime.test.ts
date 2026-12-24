import { expect, it } from 'vitest';
import { Game, defineEnemy, type ModuleDef } from '../../core';
import { slime } from './slime';

// 不引用真正的小史萊姆：模組測試只依賴自己
const child = defineEnemy({ id: 'slimelet', color: 0, hp: 5, speed: 0, damage: 0, radius: 5, xp: 0, step() {} });

function killOne(content: ModuleDef[], maxEnemies = 100): Game {
  const game = new Game({ content, seed: 1, config: { maxEnemies } });
  const e = game.spawnEnemy('slime', 300, 0, 2)!;
  game.combat.damageEnemy(e, 1e6, 'test');
  game.step();
  return game;
}

it('史萊姆：死亡時分裂成 3 隻，並傳遞血量倍率', () => {
  const game = killOne([slime, child]);
  expect(game.enemies.activeCount).toBe(3);
  for (let i = 0; i < 3; i++) {
    const e = game.enemies.at(i);
    expect([e.def.id, e.maxHp, e.hpScale]).toEqual(['slimelet', 10, 2]);
    expect(Math.hypot(e.x - 300, e.y)).toBeLessThan(30);
  }
});

it('史萊姆：未安裝小史萊姆時不分裂、只警告；場上已滿時不超過上限', () => {
  const missing = killOne([slime]);
  expect(missing.enemies.activeCount).toBe(0);
  expect(missing.warnings.some((w) => w.includes('slimelet'))).toBe(true);
  // 死亡當下母體尚佔一格
  expect(killOne([slime, child], 2).enemies.activeCount).toBe(1);
});
