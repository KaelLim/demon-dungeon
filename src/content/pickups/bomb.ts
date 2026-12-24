// 炸彈：消滅畫面內所有怪物，無視護甲。不受數量上限限制的怪物（菁英、Boss）只損失部分最大生命。
import { definePickup, isOnScreen } from '../../core';

const BOSS_HP_RATIO = 0.15;
const TAGS: readonly string[] = ['bomb', 'ignore-armor'];

export const bomb = definePickup({
  id: 'bomb',
  color: 0xff8c2e,
  radius: 10,
  collect(game) {
    const { enemies, combat } = game;
    // 只處理引爆當下的怪物；死亡時分裂出來的不受影響
    const n = enemies.activeCount;
    for (let i = 0; i < n; i++) {
      const e = enemies.at(i);
      if (!e.alive || !isOnScreen(game, e)) continue;
      const amount = e.def.ignoreCap ? e.maxHp * BOSS_HP_RATIO : e.hp;
      combat.damageEnemy(e, amount, 'pickup:bomb', TAGS);
    }
  },
});
