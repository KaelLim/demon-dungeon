// 模組專屬測試放在模組旁邊，只引用自己與核心；刪除模組檔時一併刪除。
import { expect, it } from 'vitest';
import { Game, defineCharacter, defineEnemy, defineWeapon, setCircle } from '../../core';
import { crit } from './crit';

it('暴擊：啟用時依暴擊率加倍，停用後恢復原傷害', () => {
  const game = new Game({ seed: 5, content: [
    crit,
    defineCharacter({ id: 'c', color: 0, startingWeapon: 'w' }),
    defineEnemy({ id: 'e', color: 0, hp: 1e6, speed: 0, damage: 0, radius: 10, xp: 0, step() {} }),
    defineWeapon({
      id: 'w', color: 0, levels: [{ cooldown: 0.1 }],
      fire: (g) => {
        const a = g.spawnAttack(100, 0);
        setCircle(a.shape, 100, 0, 5);
        a.damage = 10;
      },
    }),
  ] });
  const enemy = game.spawnEnemy('e', 100, 0)!;
  const ratios = (chance: number): number[] => {
    const out: number[] = [];
    const handle = game.player.stats.add({ stat: 'critChance', layer: 'flat', value: chance, sourceId: 't' });
    const off = game.events.on('hit', (i) => void out.push(i.crit ? i.amount / i.base : -i.amount / i.base));
    for (let i = 0; i < 600; i++) game.step();
    off();
    game.player.stats.remove(handle);
    return out;
  };
  expect(new Set(ratios(1))).toEqual(new Set([2])); // 正數代表標記為暴擊
  expect(new Set(ratios(0.4))).toEqual(new Set([2, -1]));
  expect(new Set(ratios(-1))).toEqual(new Set([-1]));
  game.mechanics.disable('crit');
  expect(new Set(ratios(1))).toEqual(new Set([-1]));
  expect(enemy.alive).toBe(true);
});
