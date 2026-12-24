// 噴吐者：保持距離並射擊；玩家靠近時後退。
import { angleTo, defineEnemy, enemyShoot, isOnScreen } from '../../core';

const FAR = 280;
const NEAR = 180;
const SHOT_INTERVAL = 150;
const SHOT_SPEED = 170;
const SHOT_RADIUS = 6;

export const spitter = defineEnemy({
  id: 'spitter',
  color: 0xa05cff,
  hp: 14,
  speed: 50,
  damage: 7,
  radius: 11,
  xp: 3,
  onSpawn(game, enemy) {
    const rng = game.rng('enemy:spitter');
    enemy.timer = rng.int(0, SHOT_INTERVAL / 2); // 錯開射擊時機
    enemy.data[0] = rng.sign(); // 橫移方向
  },
  step(game, enemy) {
    const { player } = game;
    const angle = angleTo(enemy, player);
    const d2 = (player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2;
    let move = angle;
    let speed = enemy.speed;
    if (d2 < NEAR * NEAR) move += Math.PI;
    else if (d2 < FAR * FAR) {
      move += (enemy.data[0]! * Math.PI) / 2;
      speed *= 0.5;
    }
    enemy.vx = Math.cos(move) * speed;
    enemy.vy = Math.sin(move) * speed;

    if (++enemy.timer < SHOT_INTERVAL || !isOnScreen(game, enemy)) return; // 不從畫面外開火
    enemy.timer = 0;
    enemyShoot(game, enemy, angle, SHOT_SPEED, SHOT_RADIUS);
  },
});
