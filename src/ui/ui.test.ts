import { describe, expect, it } from 'vitest';
import { definePassive, defineWeapon } from '../core';
import { moduleDesc, moduleName, t } from '../strings';
import { describeModifiers, describePassive, describeWeaponLevel, formatTime } from './format';
import { pickInDirection } from './navigation';

describe('字串表', () => {
  it('代入參數，缺少的原樣保留', () => {
    expect(t('upgrade.level', { from: 1, to: 2 })).toBe('等級 1 → 2');
    expect(t('hud.kills', {})).toContain('{n}');
  });

  it('沒有登記文字的模組顯示 id', () => {
    expect(moduleName('weapon', 'not-registered')).toBe('not-registered');
    expect(moduleDesc('weapon', 'not-registered')).toBe('');
  });
});

describe('格式化', () => {
  it('時間', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(754.9)).toBe('12:34');
  });

  it('武器升級只列出改變的數值', () => {
    const def = defineWeapon({ id: 'w', color: 0, levels: [{ damage: 10 }, { damage: 15, amount: 1, pierce: 2 }], fire() {} });
    expect(describeWeaponLevel(def, 2)).toEqual(['傷害 10 → 15', '穿透 0 → 2']);
    expect(describeWeaponLevel(def, 1)).toEqual([]);
    expect(describeWeaponLevel(def, 9)).toEqual([]);
  });

  it('加成的正負與三種層', () => {
    expect(
      describeModifiers([
        { stat: 'might', layer: 'percent', value: 0.1 },
        { stat: 'armor', layer: 'flat', value: -2 },
        { stat: 'maxHp', layer: 'multiply', value: 0.5 },
        { stat: 'critChance', layer: 'flat', value: 0.05 },
        { stat: 'luck', layer: 'percent', value: 0 },
      ]),
    ).toEqual(['傷害 +10%', '護甲 -2', '最大生命 ×0.5', '暴擊率 +5%']);
  });

  it('被動顯示該等級的總量', () => {
    const def = definePassive({
      id: 'p', color: 0, maxLevel: 5, modifiers: (level) => [{ stat: 'cooldown', layer: 'percent', value: -0.08 * level }],
    });
    expect(describePassive(def, 3)).toEqual(['冷卻時間 -24%']);
  });
});

describe('選單導覽', () => {
  const row = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }, { x: 90, y: 100 }];
  it('選該方向最近的，沒有則為 -1', () => {
    expect(pickInDirection({ x: 0, y: 0 }, row, 'right')).toBe(1);
    expect(pickInDirection({ x: 200, y: 0 }, row, 'left')).toBe(1);
    expect(pickInDirection({ x: 100, y: 0 }, row, 'down')).toBe(3);
    expect(pickInDirection({ x: 0, y: 0 }, row, 'up')).toBe(-1);
  });
});
