// 外觀表換成圖檔後的行為。畫布與圖檔以替身代替，只驗證版面計算與送進繪製層的內容。
import type { Texture } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCapsule, setRing, setSector, spawnArea, type Attack, type Game } from '../core';
import { dummy, inertWeapon, makeGame, run } from '../core/testKit';
import { Atlas } from './atlas';
import { GameView } from './gameView';
import { looks, systemLooks, type Look } from './looks';

/** 圖檔網址 → 原始寬高。 */
const files: Record<string, readonly [number, number]> = { 'big.png': [1024, 1024], 'small.png': [40, 20], 'slash.png': [512, 512] };
const table = looks as Record<string, Look>;
const added: string[] = [];

function setLook(key: string, look: Look): void {
  table[key] = look;
  added.push(key);
}

beforeEach(() => {
  const context: object = new Proxy({}, { get: () => () => context, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context, toDataURL: () => 'data:' }) });
  vi.stubGlobal('Image', class {
    src = '';
    get naturalWidth(): number { return files[this.src]![0]; }
    get naturalHeight(): number { return files[this.src]![1]; }
    async decode(): Promise<void> {
      if (files[this.src] === undefined) throw new Error('404');
    }
  });
});

const original = { ...looks };
afterEach(() => {
  for (const key of added.splice(0)) {
    if (original[key] === undefined) delete table[key];
    else table[key] = original[key];
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('圖檔解析度', () => {
  const module = dummy({ id: 'boss' });

  async function pixels(look: Look): Promise<number> {
    setLook('enemy:boss', look);
    const atlas = await Atlas.build([module]);
    return atlas.frame(look).unit * 2;
  }

  it('大圖預設保留到 4K 畫面的 Boss 也清楚（碰撞直徑至少 228 像素）', async () => {
    expect(await pixels({ image: 'big.png' })).toBeGreaterThanOrEqual(228);
  });

  it('不放大小圖；resolution 可在外觀表個別指定', async () => {
    expect(await pixels({ image: 'small.png' })).toBe(40);
    expect(await pixels({ image: 'big.png', resolution: 600 })).toBe(600);
  });

  it('武器揮擊的範圍大，預設保留較多像素', async () => {
    const look: Look = { image: 'big.png' };
    setLook('weapon:starter', look);
    expect((await Atlas.build([inertWeapon('starter')])).frame(look).unit * 2).toBe(512);
  });

  it('全部模組都換成大圖時，圖集邊長仍在常見的貼圖上限內', async () => {
    const modules = Array.from({ length: 80 }, (_, i) => dummy({ id: `m${i}` }));
    modules.forEach((m, i) => {
      files[`m${i}.png`] = [1024, 1024];
      setLook(`enemy:${m.id}`, { image: `m${i}.png`, resolution: 512 });
    });
    const { source } = await Atlas.build(modules);
    expect(Math.max(source.pixelWidth, source.pixelHeight)).toBeLessThanOrEqual(8192);
  });

  it('圖檔載入失敗時改用預設圖形', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const look: Look = { image: 'missing.png' };
    setLook('enemy:boss', look);
    const frame = (await Atlas.build([module])).frame(look);
    expect(warn).toHaveBeenCalledOnce();
    expect([frame.image, frame.unit > 0]).toEqual([false, true]);
  });
});

describe('固定圖', () => {
  it('orb 可以換成圖檔（型別檢查也必須通過）', () => {
    const image: (typeof systemLooks)['orb'] = { image: 'orb.png', tint: 0xffffff };
    expect(image.draw).toBeUndefined();
  });
});

describe('扇形、環形、膠囊攻擊', () => {
  type Args = [Texture, number, number, number, number, number, number, number];

  async function setup(look: Look | null, shape: (a: Attack) => void): Promise<{ game: Game; view: GameView; shots: Args[]; unit: number; vectors: () => number }> {
    if (look !== null) setLook('weapon:starter', look);
    const game = makeGame();
    const atlas = await Atlas.build([inertWeapon('starter')]);
    const view = new GameView(game, atlas);
    const shots: Args[] = [];
    const { add } = view['shots'];
    view['shots'].add = (...args: Args) => {
      shots.push(args);
      add.apply(view['shots'], args);
    };
    const vector = vi.spyOn(view as unknown as { drawVector: () => void }, 'drawVector');
    const a = spawnArea(game, game.player.weapons[0]!, 0, 0);
    a.life = 3;
    shape(a);
    return { game, view, shots, unit: look === null ? 0 : atlas.frame(look).unit, vectors: () => vector.mock.calls.length };
  }

  const cases: [string, (a: Attack) => void, { x: number; y: number; half: number; angle: number }][] = [
    // 朝上、張角 60 度：範圍沿朝向 0～100、左右各 50，長邊為 100
    ['扇形', (a) => void setSector(a.shape, 0, 0, 100, (a.angle = a.pangle = -Math.PI / 2), Math.PI / 3), { x: 0, y: -50, half: 50, angle: -Math.PI / 2 }],
    ['環形', (a) => void setRing(a.shape, 0, 0, 40, 80), { x: 0, y: 0, half: 80, angle: 0 }],
    ['膠囊', (a) => void setCapsule(a.shape, 0, 0, 0, 60, 10), { x: 0, y: 30, half: 40, angle: Math.PI / 2 }],
  ];

  it.each(cases)('%s：外觀為圖檔時畫圖，長邊對齊判定範圍並轉向；殘影也是', async (_, shape, want) => {
    const look: Look = { image: 'slash.png', tint: 0xffffff };
    const { game, view, shots, unit, vectors } = await setup(look, shape);
    const check = (args: Args): void => {
      const [, x, y, sx, sy, rotation, tint] = args;
      expect(x).toBeCloseTo(want.x);
      expect(y).toBeCloseTo(want.y);
      expect([sx * unit, sy * unit]).toEqual([expect.closeTo(want.half), expect.closeTo(want.half)]);
      expect(rotation).toBeCloseTo(want.angle);
      expect(tint).toBe(0xffffff);
    };
    view.draw(1, 1280, 720);
    expect(shots).toHaveLength(1);
    check(shots[0]!);

    shots.length = 0;
    run(game, 5);
    expect(game.attacks.activeCount).toBe(0);
    view.draw(1, 1280, 720);
    expect(shots).toHaveLength(1);
    check(shots[0]!);
    expect(vectors()).toBe(0);
  });

  it('幾何佔位圖仍直接畫出判定範圍', async () => {
    const { view, shots, vectors } = await setup(null, cases[0]![1]);
    view.draw(1, 1280, 720);
    expect([shots.length, vectors()]).toEqual([0, 1]);
  });
});
