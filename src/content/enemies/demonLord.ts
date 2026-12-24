// 惡魔領主（Boss）：追擊中依序使用環形彈幕、衝刺、落點轟炸、召喚蝙蝠。
// 血量低於一半時狂暴：招式更密、彈幕更多。必掉寶箱。
import { TAU, angleTo, defineEnemy, enemyBlast, enemyShoot, moveToward, type Enemy, type Game } from '../../core';

const CHASE = 0;
const WINDUP = 1;
const DASH = 2;

const MINION = 'bat';
const MINION_COUNT = 8;
const SKILL_COUNT = 4;
const SKILL_INTERVAL = 170;
const RAGE_INTERVAL = 110;
const WINDUP_STEPS = 45;
const DASH_STEPS = 50;
const DASH_SPEED_SCALE = 6.5;
const BOMB_RADIUS = 70;
const BOMB_DISTANCE = 120;
const BOMB_DELAY = 0.9;

function useSkill(game: Game, enemy: Enemy, skill: number, enraged: boolean): void {
  const { player } = game;
  const aim = angleTo(enemy, player);
  switch (skill) {
    case 0: {
      const n = enraged ? 24 : 16;
      for (let i = 0; i < n; i++) enemyShoot(game, enemy, aim + (TAU * i) / n, 160, 8).damage *= 0.6;
      break;
    }
    case 1:
      enemy.state = WINDUP;
      enemy.timer = 0;
      enemy.data[1] = aim;
      break;
    case 2: {
      // 一發在腳下，其餘在周圍，逼玩家移動並選方向
      const n = enraged ? 6 : 4;
      const start = game.rng('enemy:demon-lord').angle();
      enemyBlast(game, enemy, player.x, player.y, BOMB_RADIUS, BOMB_DELAY);
      for (let i = 0; i < n; i++) {
        const a = start + (TAU * i) / n;
        const x = player.x + Math.cos(a) * BOMB_DISTANCE;
        const y = player.y + Math.sin(a) * BOMB_DISTANCE;
        enemyBlast(game, enemy, x, y, BOMB_RADIUS, BOMB_DELAY);
      }
      break;
    }
    default:
      for (let i = 0; i < MINION_COUNT; i++) {
        const a = (TAU * i) / MINION_COUNT;
        game.spawnEnemy(MINION, enemy.x + Math.cos(a) * 60, enemy.y + Math.sin(a) * 60);
      }
  }
}

export const demonLord = defineEnemy({
  id: 'demon-lord',
  color: 0xb3123a,
  tags: ['boss'],
  hp: 900,
  speed: 65,
  damage: 14,
  radius: 38,
  mass: 60,
  armor: 1,
  xp: 100,
  drops: [{ pickup: 'chest', chance: 'always' }],
  ignoreCap: true,
  // data[0]：下一個招式；data[1]：衝刺方向
  step(game, enemy) {
    const { player } = game;
    enemy.timer++;
    if (enemy.state === WINDUP) {
      enemy.vx = enemy.vy = 0;
      if (enemy.timer < WINDUP_STEPS) return;
      enemy.state = DASH;
      enemy.timer = 0;
      enemy.vx = Math.cos(enemy.data[1]!) * enemy.speed * DASH_SPEED_SCALE;
      enemy.vy = Math.sin(enemy.data[1]!) * enemy.speed * DASH_SPEED_SCALE;
      return;
    }
    if (enemy.state === DASH) {
      if (enemy.timer < DASH_STEPS) return;
      enemy.state = CHASE;
      enemy.timer = 0;
    }
    moveToward(enemy, player);
    const enraged = enemy.hp < enemy.maxHp / 2;
    if (enemy.timer < (enraged ? RAGE_INTERVAL : SKILL_INTERVAL)) return;
    enemy.timer = 0;
    const skill = enemy.data[0]!;
    enemy.data[0] = (skill + 1) % SKILL_COUNT;
    useSkill(game, enemy, skill, enraged);
  },
});
