// 永恆聖典（聖經的進化）：不間斷環繞的書本。speed 為弧度／秒。
import { DT, TAU, defineWeapon, setObb, spawnArea, type Attack, type Game } from '../../core';

/**
 * weapon.data[0] 為共用相位，換新一批時位置才會連續；weapon.data[1] 為目前批次。
 * attack.data 依序為：這本書的相位差、批次、第幾本。
 * 新一批出現的同一步，舊的在判定前消失，畫面不會閃爍。
 */
function orbit(_game: Game, a: Attack): void {
  const w = a.weapon!;
  if (a.data[1] !== w.data[1]) {
    a.alive = false;
    return;
  }
  a.angle = w.data[0]! + a.data[0]!;
  a.offsetX = Math.cos(a.angle) * w.stats.range;
  a.offsetY = Math.sin(a.angle) * w.stats.range;
}

/** 沿用上一批同一本書的命中紀錄，否則正在接觸的目標會提早再受一次傷害。 */
function inheritHits(game: Game, a: Attack): void {
  for (let i = 0; i < game.attacks.activeCount; i++) {
    const old = game.attacks.at(i);
    if (!old.alive || old.weapon !== a.weapon || old.data[1] !== a.data[1]! - 1 || old.data[2] !== a.data[2]) continue;
    for (const [uid, next] of old.hits) if (next > game.stepCount) a.hits.set(uid, next);
    return;
  }
}

export const eternalScripture = defineWeapon({
  id: 'eternal-scripture',
  color: 0xffe08a,
  tags: ['orbit', 'holy'],
  evolved: true,
  // 永遠在場；每個冷卻週期換新一批，以套用新的數量與大小
  ignores: ['cooldown', 'duration'],
  levels: [{ damage: 32, cooldown: 4, amount: 5, speed: 4.8, range: 130, radius: 18, hitInterval: 0.4, knockback: 160 }],
  step(_game, weapon) {
    // 不取 2π 的餘數：渲染會內插前後兩步的角度，跳回 0 的那一步會倒轉一圈
    weapon.data[0] = weapon.data[0]! + weapon.stats.speed * DT;
  },
  fire(game, weapon, index, count) {
    if (index === 0) weapon.data[1] = weapon.data[1]! + 1;
    const { radius } = weapon.stats;
    const a = spawnArea(game, weapon);
    a.follow = true;
    a.life = Infinity;
    a.data[1] = weapon.data[1]!;
    a.data[0] = (index / count) * TAU;
    a.data[2] = index;
    inheritHits(game, a);
    a.angle = a.pangle = weapon.data[0]! + a.data[0];
    a.onStep = orbit;
    setObb(a.shape, a.x, a.y, radius * 0.8, radius, a.angle);
  },
});
