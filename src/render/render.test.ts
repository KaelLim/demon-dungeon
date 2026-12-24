// 只測不需要畫布的部分；實際畫面以瀏覽器驗證。
import { describe, expect, it } from 'vitest';
import { EnemyStatus } from '../core';
import { Camera } from './camera';
import { looks, resolveLook, statusTint } from './looks';
import { packColor } from './spriteBatch';

describe('外觀表', () => {
  it('查詢順序：表 → 關鍵字 → 預設', () => {
    expect(resolveLook('pickup', 'xp-gem')).toBe(looks['pickup:xp-gem']);
    expect(resolveLook('weapon', 'throwing-knife').orient).toBe('angle');
    expect(resolveLook('enemy', 'whatever', ['boss'])).toBe(resolveLook('enemy', 'pit-lord'));
  });

  it('任何未知 id 都有外觀，且結果固定', () => {
    for (const kind of ['character', 'enemy', 'weapon', 'passive', 'pickup'] as const) {
      const look = resolveLook(kind, 'zzz');
      expect(look.draw ?? look.image).toBeDefined();
      expect(resolveLook(kind, 'zzz')).toBe(look);
    }
  });
});

describe('狀態染色', () => {
  it('沒有狀態時維持原色；凍結優先於其他狀態', () => {
    expect(statusTint(0x123456, 0)).toBe(0x123456);
    const frozen = statusTint(0x123456, EnemyStatus.Frozen);
    expect(frozen).not.toBe(0x123456);
    expect(statusTint(0x123456, EnemyStatus.Frozen | EnemyStatus.Burning)).toBe(frozen);
  });
});

describe('Camera', () => {
  it('任何視窗比例都不會看到模擬畫面以外', () => {
    const camera = new Camera();
    for (const [w, h] of [[1280, 720], [2560, 1080], [800, 1200]] as const) {
      camera.resize(w, h, 640, 360);
      expect(camera.halfWidth).toBeLessThanOrEqual(640 + 1e-9);
      expect(camera.halfHeight).toBeLessThanOrEqual(360 + 1e-9);
    }
  });
});

describe('packColor', () => {
  it('RGB 轉 ABGR', () => {
    expect(packColor(0x112233, 1) >>> 0).toBe(0xff332211);
    expect(packColor(0xffffff, 0) >>> 0).toBe(0x00ffffff);
  });
});
