// 磁吸：撿取範圍內的掉落物飛向玩家。帶 'no-magnet' 標籤的（寶箱）除外。
import { defineMechanic } from '../../core';

export const magnetism = defineMechanic({
  id: 'magnetism',
  install(ctx) {
    const { player, pickups } = ctx.game;
    /** 由此機制吸起的掉落物 uid；停用時只放開這些，且不含已被磁鐵道具接手的（vacuumed）。 */
    const pulled = new Set<number>();
    ctx.exposeState(() => [...pulled]);

    ctx.onStep(() => {
      const range = player.stats.get('pickupRange');
      for (let i = 0; i < pickups.activeCount; i++) {
        const p = pickups.at(i);
        if (p.attracted) continue;
        const dx = p.x - player.x;
        const dy = p.y - player.y;
        if (dx * dx + dy * dy > range * range || p.def.tags?.includes('no-magnet')) continue;
        p.attracted = true;
        pulled.add(p.uid);
      }
    });
    ctx.on('pickupCollected', ({ pickup }) => void pulled.delete(pickup.uid));
    ctx.onDispose(() => {
      for (let i = 0; i < pickups.activeCount; i++) {
        const p = pickups.at(i);
        if (!pulled.has(p.uid) || p.vacuumed) continue;
        p.attracted = false;
        p.speed = 0;
      }
    });
  },
});
