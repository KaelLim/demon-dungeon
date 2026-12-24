// 自爆者：貼近後停下點燃引信，預警結束時爆炸並消失。
// 點燃前擊殺不會爆炸；點燃後才擊殺，爆炸仍會發生，但可拿到經驗。
import { defineEnemy, enemyBlast, moveToward } from '../../core';

const TRIGGER_RANGE = 65;
const FUSE_STEPS = 42;
const BLAST_RADIUS = 80;
/** 爆炸傷害相對於接觸傷害的倍率。 */
const BLAST_DAMAGE = 2.5;

export const bomber = defineEnemy({
  id: 'bomber',
  color: 0xe0403a,
  hp: 12,
  speed: 80,
  damage: 8,
  radius: 12,
  xp: 3,
  step(game, enemy) {
    const { player } = game;
    if (enemy.state === 0) {
      moveToward(enemy, player);
      if ((player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2 > TRIGGER_RANGE * TRIGGER_RANGE) return;
      enemy.vx = enemy.vy = 0;
      enemy.state = 1;
      enemyBlast(game, enemy, enemy.x, enemy.y, BLAST_RADIUS, FUSE_STEPS / 60).damage *= BLAST_DAMAGE;
      return;
    }
    // 與預警同時結束：本體消失的那一步，爆炸生效
    if (++enemy.timer >= FUSE_STEPS) game.removeEnemy(enemy);
  },
});
