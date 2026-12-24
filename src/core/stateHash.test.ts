import { describe, expect, it } from 'vitest';
import type { Game } from './game';
import { defineMechanic, defineWave } from './modules';
import { hashState } from './stateHash';
import { dummy, makeGame, run, testPassive } from './testKit';

/** 每個都可停用，且內部有計數。 */
const counter = defineMechanic({
  id: 'counter',
  install(ctx) {
    let n = 0;
    ctx.on('timelineEnd', () => void (n += 100));
    ctx.exposeState(() => [n]);
  },
});
const table = defineWave({
  id: 'w', duration: 60, segments: [{ from: 0, to: 60, enemies: [{ id: 'dummy' }], interval: 5 }], events: [{ at: 30, enemy: 'dummy' }],
});

function create(): Game {
  const game = makeGame([dummy(), table, counter, defineMechanic({ id: 'plain', install() {} }), testPassive('p-a'), testPassive('p-b')]);
  run(game, 100);
  return game;
}

/** 讀寫私有欄位，模擬「只有這一項不同」。 */
const inner = (o: object): Record<string, unknown> => o as Record<string, unknown>;

describe('hashState', () => {
  it('相同的兩局相同', () => {
    expect(hashState(create())).toBe(hashState(create()));
  });

  it.each<[string, (game: Game) => void]>([
    ['啟用中的機制', (g) => void g.mechanics.disable('plain')],
    ['機制的內部狀態', (g) => g.events.emit('timelineEnd', { time: 0 })],
    ['時段計時器', (g) => void ((inner(g.director)['segmentTimers'] as number[])[0]! += 0.5)],
    ['事件時間', (g) => void ((inner(g.director)['eventTimes'] as number[])[0]! -= 20)],
    ['時間軸是否走完', (g) => void (g.director.ended = true)],
    ['放逐清單', (g) => void (inner(g.progression)['banned'] as Set<string>).add('passive:p-a')],
    ['已進化的武器', (g) => void (inner(g.progression)['consumed'] as Set<string>).add('w')],
    ['已用的重抽次數', (g) => void (inner(g.progression)['used'] as { reroll: number }).reroll++],
    ['下一個 uid', (g) => void g.nextUid()],
    ['數值的基礎值', (g) => g.player.stats.setBase('luck', 2)],
    ['攻擊的標籤', (g) => void (g.spawnAttack(500, 0).tags = ['ice'])],
  ])('%s 不同時雜湊不同', (name, change) => {
    const a = create();
    const b = create();
    if (name === '攻擊的標籤') a.spawnAttack(500, 0);
    change(b);
    expect(hashState(b)).not.toBe(hashState(a));
  });
});
