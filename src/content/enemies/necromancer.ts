// 死靈法師（菁英）：保持距離，輪流召喚殭屍與發射扇形彈幕。必掉寶箱。
import { TAU, angleTo, defineEnemy, enemyShoot, isOnScreen, moveToward } from '../../core';

const MINION = 'zombie';
const MINION_COUNT = 5;
const MINION_DISTANCE = 45;
const KEEP_DISTANCE = 240;
const CAST_INTERVAL = 150;
const SHOTS = 5;
const SHOT_SPREAD = 0.22;
const SHOT_SPEED = 180;

export const necromancer = defineEnemy({
  id: 'necromancer',
  color: 0x5b2a86,
  tags: ['elite'],
  hp: 180,
  speed: 55,
  damage: 12,
  radius: 20,
  mass: 10,
  xp: 25,
  drops: [{ pickup: 'chest', chance: 'always' }],
  ignoreCap: true,
  step(game, enemy) {
    const { player } = game;
    moveToward(enemy, player);
    if ((player.x - enemy.x) ** 2 + (player.y - enemy.y) ** 2 < KEEP_DISTANCE * KEEP_DISTANCE) {
      enemy.vx *= -0.7;
      enemy.vy *= -0.7;
    }
    if (++enemy.timer < CAST_INTERVAL || !isOnScreen(game, enemy)) return;
    enemy.timer = 0;
    enemy.state = 1 - enemy.state;
    if (enemy.state === 1) {
      for (let i = 0; i < MINION_COUNT; i++) {
        const a = (TAU * i) / MINION_COUNT;
        game.spawnEnemy(MINION, enemy.x + Math.cos(a) * MINION_DISTANCE, enemy.y + Math.sin(a) * MINION_DISTANCE);
      }
      return;
    }
    const aim = angleTo(enemy, player);
    for (let i = 0; i < SHOTS; i++) enemyShoot(game, enemy, aim + (i - (SHOTS - 1) / 2) * SHOT_SPREAD, SHOT_SPEED, 7);
  },
});
