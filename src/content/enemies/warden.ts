// 獄卒：以環形陣在畫面外出現，先快速就位成圓環，再一起朝「生成當下的玩家位置」收攏成圍牆，一段時間後消散。
// 玩家必須打出缺口或趁空隙離開。需搭配波次表的 'ring' 陣型。
import { defineEnemy } from '../../core';

const HOLD_RADIUS = 110;
/** 就位的圓環半徑與時間；畫面外的生成點離玩家遠近不一，同時就位陣型才會完整。 */
const GATHER_RADIUS = 420;
const GATHER_STEPS = 60;
/** 就位時的最高速度，足以在時間內從畫面角落趕到。 */
const GATHER_SPEED = 420;
const LIFE_STEPS = 60 * 15;

export const warden = defineEnemy({
  id: 'warden',
  color: 0x3f6fa8,
  hp: 25,
  speed: 45,
  damage: 10,
  radius: 14,
  mass: 20,
  solid: false, // 不受場上其他怪物阻擋，陣型才會完整
  farAway: 'despawn',
  xp: 2,
  onSpawn(game, enemy) {
    enemy.data[0] = game.player.x;
    enemy.data[1] = game.player.y;
  },
  step(game, enemy) {
    const dx = enemy.data[0]! - enemy.x;
    const dy = enemy.data[1]! - enemy.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    let speed = d > HOLD_RADIUS ? enemy.speed : 0;
    const left = GATHER_STEPS - enemy.age;
    if (d > GATHER_RADIUS + 1) speed = Math.min(GATHER_SPEED, ((d - GATHER_RADIUS) * 60) / Math.max(1, left));
    else if (left > 0) speed = 0; // 已就位，等其他獄卒
    const scale = d > 0 ? speed / d : 0;
    enemy.vx = dx * scale;
    enemy.vy = dy * scale;
    if (enemy.age >= LIFE_STEPS) game.removeEnemy(enemy);
  },
});
