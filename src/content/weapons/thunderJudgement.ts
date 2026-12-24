// 雷霆審判（閃電戒指的進化）：每道落雷過後，原地再劈下範圍更大的第二道。
import { defineWeapon, randomEnemy, setCircle, spawnArea, toSteps, type Attack, type Game } from '../../core';

const RETRIES = 4;
const SECOND_DELAY = 0.25;
const SECOND_SCALE = 1.5;

function strikeAgain(game: Game, first: Attack): void {
  const w = first.weapon!;
  const a = spawnArea(game, w, first.x, first.y);
  a.delay = toSteps(SECOND_DELAY);
  setCircle(a.shape, a.x, a.y, w.stats.radius * SECOND_SCALE);
}

export const thunderJudgement = defineWeapon({
  id: 'thunder-judgement',
  color: 0xfff7b0,
  tags: ['area', 'lightning'],
  evolved: true,
  ignores: ['duration', 'projectileSpeed'],
  levels: [{ damage: 36, cooldown: 2.2, amount: 7, duration: 0.1, radius: 52 }],
  fire(game, weapon, index) {
    const struck = weapon.data; // 本輪已選目標的 uid
    if (index === 0) struck.length = 0;
    let target = randomEnemy(game, weapon.rng);
    for (let i = 0; i < RETRIES && target !== null && struck.includes(target.uid); i++) {
      target = randomEnemy(game, weapon.rng);
    }
    if (target === null) return false;
    struck.push(target.uid);
    spawnArea(game, weapon, target.x, target.y).onExpire = strikeAgain;
  },
});
