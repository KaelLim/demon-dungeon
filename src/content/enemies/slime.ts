// 史萊姆：死亡時分裂成數隻小史萊姆。
import { TAU, defineEnemy, moveToward } from '../../core';

const CHILD = 'slimelet';
const CHILD_COUNT = 3;
const SPREAD = 12;

export const slime = defineEnemy({
  id: 'slime',
  color: 0x4fbf6a,
  hp: 22,
  speed: 48,
  damage: 9,
  radius: 16,
  mass: 2,
  xp: 2,
  step(game, enemy) {
    moveToward(enemy, game.player);
  },
  onDeath(game, enemy) {
    const start = game.rng('enemy:slime').angle();
    for (let i = 0; i < CHILD_COUNT; i++) {
      const angle = start + (TAU * i) / CHILD_COUNT;
      const x = enemy.x + Math.cos(angle) * SPREAD;
      const y = enemy.y + Math.sin(angle) * SPREAD;
      // 沒有安裝小史萊姆，或場上已滿：不分裂
      if (game.spawnEnemy(CHILD, x, y, enemy.hpScale) === null) return;
    }
  },
});
