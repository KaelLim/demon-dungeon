// 獵犬：不追玩家現在的位置，而是攔截他的去路。直線逃跑無法甩開。
import { defineEnemy, moveToward } from '../../core';

/** 最多預判幾秒後的位置。 */
const MAX_LEAD = 1.2;

export const hound = defineEnemy({
  id: 'hound',
  color: 0xb5651d,
  hp: 10,
  speed: 95,
  damage: 8,
  radius: 10,
  xp: 2,
  step(game, enemy) {
    const { player } = game;
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const lead = enemy.speed > 0 ? Math.min(MAX_LEAD, Math.sqrt(dx * dx + dy * dy) / enemy.speed) : 0;
    const tx = dx + player.vx * lead;
    const ty = dy + player.vy * lead;
    const d = Math.sqrt(tx * tx + ty * ty);
    if (d <= 1) return moveToward(enemy, player);
    enemy.vx = (tx / d) * enemy.speed;
    enemy.vy = (ty / d) * enemy.speed;
  },
});
