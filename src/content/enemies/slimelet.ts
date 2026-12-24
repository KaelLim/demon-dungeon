// 小史萊姆：史萊姆分裂後的產物，也可以單獨出現。剛出現時會先彈開一小段。
import { angleTo, defineEnemy, moveToward } from '../../core';

const HOP_STEPS = 18;

export const slimelet = defineEnemy({
  id: 'slimelet',
  color: 0x8fe39f,
  hp: 6,
  speed: 78,
  damage: 5,
  radius: 9,
  mass: 0.7,
  xp: 1,
  step(game, enemy) {
    if (enemy.age > HOP_STEPS) return moveToward(enemy, game.player);
    const away = angleTo(game.player, enemy);
    enemy.vx = Math.cos(away) * enemy.speed;
    enemy.vy = Math.sin(away) * enemy.speed;
  },
});
