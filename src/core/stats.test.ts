import { describe, expect, it } from 'vitest';
import { StatSheet, type StatDefs } from './stats';

type K = 'hp' | 'speed' | 'cooldown';
const defs: StatDefs<K> = {
  hp: { base: 100, min: 1 },
  speed: { base: 10 },
  cooldown: { base: 1, min: 0.1, max: 2 },
};
const make = () => new StatSheet<K>(defs);

describe('StatSheet', () => {
  it('三層依序套用：flat → 百分比相加 → 逐一相乘', () => {
    const s = make();
    s.add({ stat: 'hp', layer: 'multiply', value: 2, sourceId: 'c' });
    s.add({ stat: 'hp', layer: 'percent', value: 0.5, sourceId: 'b' });
    s.add({ stat: 'hp', layer: 'flat', value: 20, sourceId: 'a' });
    s.add({ stat: 'hp', layer: 'percent', value: 0.25, sourceId: 'b' });
    s.add({ stat: 'hp', layer: 'multiply', value: 1.5, sourceId: 'c' });
    expect(s.get('hp')).toBe(120 * 1.75 * 3);
    expect(s.get('speed')).toBe(10);
  });

  it('負值加成，百分比層最低歸零而不會負負得正', () => {
    const s = make();
    s.add({ stat: 'speed', layer: 'flat', value: -4, sourceId: 'a' });
    expect(s.get('speed')).toBe(6);
    s.add({ stat: 'speed', layer: 'percent', value: -0.5, sourceId: 'a' });
    expect(s.get('speed')).toBe(3);
    s.add({ stat: 'speed', layer: 'flat', value: -20, sourceId: 'b' });
    s.add({ stat: 'speed', layer: 'percent', value: -5, sourceId: 'b' });
    expect(s.get('speed')).toBeCloseTo(0, 12);
  });

  it('上下限只限制最終值，不會吃掉加成', () => {
    const s = make();
    const h = s.add({ stat: 'cooldown', layer: 'percent', value: -0.99, sourceId: 'a' });
    expect(s.get('cooldown')).toBe(0.1);
    s.add({ stat: 'cooldown', layer: 'percent', value: 0.49, sourceId: 'b' });
    expect(s.get('cooldown')).toBeCloseTo(0.5, 12);
    s.remove(h);
    s.add({ stat: 'cooldown', layer: 'flat', value: 50, sourceId: 'c' });
    expect(s.get('cooldown')).toBe(2);
  });

  it('移除後逐位元還原（含難以精確表示的小數）', () => {
    const s = make();
    s.add({ stat: 'speed', layer: 'percent', value: 0.1, sourceId: 'keep' });
    s.add({ stat: 'speed', layer: 'flat', value: 0.3, sourceId: 'keep' });
    const before = s.get('speed');
    for (let i = 0; i < 1000; i++) {
      s.add({ stat: 'speed', layer: 'flat', value: 0.1 * i, sourceId: 'temp' });
      s.add({ stat: 'speed', layer: 'percent', value: 0.07, sourceId: 'temp' });
      s.add({ stat: 'speed', layer: 'multiply', value: 1.1, sourceId: 'temp' });
      s.get('speed');
      expect(s.removeSource('temp')).toBe(3);
    }
    expect(s.get('speed')).toBe(before);
    s.removeSource('keep');
    expect(s.get('speed')).toBe(10);
  });

  it('可移除單筆，或某來源的某個數值', () => {
    const s = make();
    const h1 = s.add({ stat: 'hp', layer: 'flat', value: 1, sourceId: 'x' });
    s.add({ stat: 'hp', layer: 'flat', value: 2, sourceId: 'x' });
    s.add({ stat: 'speed', layer: 'flat', value: 5, sourceId: 'x' });
    expect(s.remove(h1)).toBe(true);
    expect(s.remove(h1)).toBe(false);
    expect(s.get('hp')).toBe(102);
    expect(s.removeSource('x', 'hp')).toBe(1);
    expect([s.get('hp'), s.get('speed'), s.hasSource('x')]).toEqual([100, 15, true]);
  });

  it('持續時間到期恰好在第 N 步移除', () => {
    const s = make();
    s.add({ stat: 'speed', layer: 'flat', value: 5, sourceId: 'buff', duration: 60 });
    s.add({ stat: 'speed', layer: 'flat', value: 1, sourceId: 'perm' });
    for (let i = 0; i < 59; i++) expect(s.tick()).toBe(0);
    expect(s.get('speed')).toBe(16);
    expect(s.tick()).toBe(1);
    expect(s.get('speed')).toBe(11);
    expect(s.tick(100000)).toBe(0);
    expect(s.hasSource('perm')).toBe(true);
  });

  it('手動移除限時加成後，其餘限時加成仍會到期', () => {
    const s = make();
    const h = s.add({ stat: 'speed', layer: 'flat', value: 5, sourceId: 'a', duration: 10 });
    s.add({ stat: 'speed', layer: 'flat', value: 7, sourceId: 'b', duration: 10 });
    s.remove(h);
    expect(s.tick(10)).toBe(1);
    expect(s.get('speed')).toBe(10);
  });

  it('setSource 取代同來源的舊加成並刷新時間', () => {
    const s = make();
    s.setSource('p', [{ stat: 'hp', layer: 'flat', value: 10, duration: 5 }]);
    s.tick(4);
    s.setSource('p', [{ stat: 'hp', layer: 'flat', value: 20, duration: 5 }]);
    s.tick(4);
    expect(s.get('hp')).toBe(120);
    s.tick(1);
    expect(s.get('hp')).toBe(100);
  });

  it('setSource 有任一筆無效時不改動現況', () => {
    const s = make();
    s.setSource('p', [{ stat: 'hp', layer: 'flat', value: 10 }]);
    expect(() => s.setSource('p', [
      { stat: 'hp', layer: 'flat', value: 20 },
      { stat: 'hp', layer: 'flat', value: NaN },
    ])).toThrow(RangeError);
    expect(s.get('hp')).toBe(110);
  });

  it('setBase 只影響自己這張表，reset 完全還原', () => {
    const a = make();
    const b = make();
    a.get('hp');
    a.setBase('hp', 50);
    a.add({ stat: 'hp', layer: 'percent', value: 1, sourceId: 'x', duration: 3 });
    expect([a.get('hp'), b.get('hp')]).toEqual([100, 100]);
    expect([a.getBase('hp'), b.getBase('hp')]).toEqual([50, 100]);
    a.reset();
    expect([a.getBase('hp'), a.get('hp'), a.modifiers.length, a.tick(5)]).toEqual([100, 100, 0, 0]);
  });

  it('version 只在有變動時遞增', () => {
    const s = make();
    const v = s.version;
    s.get('hp');
    s.tick();
    s.removeSource('nope');
    expect(s.version).toBe(v);
    s.add({ stat: 'hp', layer: 'flat', value: 1, sourceId: 'x' });
    expect(s.version).toBeGreaterThan(v);
  });

  it('拒絕無效輸入', () => {
    const s = make();
    const add = (o: object) => () => s.add({ stat: 'hp', layer: 'flat', value: 1, sourceId: 'x', ...o } as never);
    expect(add({ value: NaN })).toThrow(RangeError);
    expect(add({ value: Infinity })).toThrow(RangeError);
    expect(add({ layer: 'multiply', value: -1 })).toThrow(RangeError);
    expect(add({ duration: 0 })).toThrow(RangeError);
    expect(add({ duration: 1.5 })).toThrow(RangeError);
    expect(add({ stat: 'nope' })).toThrow(RangeError);
    expect(add({ stat: 'toString' })).toThrow(RangeError);
    expect(() => s.setBase('hp', NaN)).toThrow(RangeError);
    expect(s.modifiers.length).toBe(0);
  });
});
