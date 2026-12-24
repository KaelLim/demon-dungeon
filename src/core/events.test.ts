import { describe, expect, it } from 'vitest';
import { EventBus } from './events';

interface Events {
  hit: { damage: number };
  kill: { id: number };
}

describe('EventBus', () => {
  it('依訂閱順序派送，只送給對應事件', () => {
    const bus = new EventBus<Events>();
    const log: string[] = [];
    bus.on('hit', (e) => log.push(`a${e.damage}`));
    bus.on('hit', (e) => log.push(`b${e.damage}`));
    bus.on('kill', () => log.push('kill'));
    bus.emit('hit', { damage: 3 });
    expect(log).toEqual(['a3', 'b3']);
  });

  it('取消函式只影響自己，可重複呼叫；同一函式可訂閱兩次', () => {
    const bus = new EventBus<Events>();
    let n = 0;
    const fn = () => { n++; };
    const off1 = bus.on('hit', fn);
    const off2 = bus.on('hit', fn);
    off1();
    off1();
    bus.emit('hit', { damage: 1 });
    expect(n).toBe(1);
    off2();
    bus.emit('hit', { damage: 1 });
    expect(n).toBe(1);
    expect(bus.listenerCount('hit')).toBe(0);
  });

  it('派送途中取消尚未輪到的訂閱，立即生效且不漏掉其他人', () => {
    const bus = new EventBus<Events>();
    const log: string[] = [];
    const offA = bus.on('hit', () => { log.push('a'); offA(); offB(); });
    const offB = bus.on('hit', () => log.push('b'));
    bus.on('hit', () => log.push('c'));
    bus.emit('hit', { damage: 1 });
    bus.emit('hit', { damage: 1 });
    expect(log).toEqual(['a', 'c', 'c']);
  });

  it('派送途中新增的訂閱從下一次起生效', () => {
    const bus = new EventBus<Events>();
    let late = 0;
    bus.once('hit', () => { bus.on('hit', () => { late++; }); });
    bus.emit('hit', { damage: 1 });
    expect(late).toBe(0);
    bus.emit('hit', { damage: 1 });
    expect(late).toBe(1);
  });

  it('once 即使在處理函式內再次 emit 也只觸發一次，且可提前取消', () => {
    const bus = new EventBus<Events>();
    let n = 0;
    bus.once('hit', () => { n++; bus.emit('hit', { damage: 1 }); });
    bus.once('hit', () => { n += 100; })();
    bus.emit('hit', { damage: 1 });
    expect(n).toBe(1);
  });

  it('處理函式拋錯會傳出，匯流排仍可繼續使用', () => {
    const bus = new EventBus<Events>();
    let n = 0;
    const off = bus.on('hit', () => { throw new Error('壞模組'); });
    bus.on('hit', () => { n++; });
    expect(() => bus.emit('hit', { damage: 1 })).toThrow('壞模組');
    off();
    bus.emit('hit', { damage: 1 });
    expect(n).toBe(1);
  });

  it('clear 在派送途中也立即生效，舊的取消函式不影響新訂閱', () => {
    const bus = new EventBus<Events>();
    let n = 0;
    const off = bus.on('hit', () => bus.clear());
    bus.on('hit', () => { n++; });
    bus.emit('hit', { damage: 1 });
    expect(n).toBe(0);
    bus.on('hit', () => { n++; });
    off();
    bus.emit('hit', { damage: 1 });
    expect(n).toBe(1);
  });
});
