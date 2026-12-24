// 隨機掉落：任何怪物死亡時有小機率掉出金幣或道具，機率乘上 luck。
// 每次掉落後有冷卻，後期大量擊殺時才不會滿地道具。缺少的掉落物會警告並略過。
import { defineMechanic, toSteps } from '../../core';

const CHANCE = 0.02;
const COOLDOWN = toSteps(3);
const TABLE = [
  { id: 'gold-coin', weight: 60, value: 5 },
  { id: 'potion', weight: 24, value: undefined },
  { id: 'magnet', weight: 5, value: undefined },
  { id: 'bomb', weight: 5, value: undefined },
  { id: 'frost-clock', weight: 4, value: undefined },
] as const;

export const lootDrops = defineMechanic({
  id: 'loot-drops',
  install(ctx) {
    const { game } = ctx;
    const weights = TABLE.map((t) => (game.registry.find('pickup', t.id, '機制 loot-drops') === undefined ? 0 : t.weight));
    let readyAt = 0;
    ctx.exposeState(() => [readyAt]);

    ctx.on('kill', ({ enemy }) => {
      if (enemy === null || game.stepCount < readyAt) return;
      if (!ctx.rng.chance(CHANCE * game.player.stats.get('luck'))) return;
      const drop = TABLE[ctx.rng.weightedIndex(weights)];
      if (drop === undefined) return;
      readyAt = game.stepCount + COOLDOWN;
      game.spawnPickup(drop.id, enemy.x, enemy.y, drop.value);
    });
  },
});
