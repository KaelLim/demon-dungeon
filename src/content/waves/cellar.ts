// 地窖：15 分鐘的主要時間軸。時間單位為秒；本局長度不同時，核心會等比例縮放整張表，
// 但湧入的速度不變，改為調整擊殺經驗（rescale），短的局才不會怪物太密、等級卻跟不上。
//
// 血量成長 = growth.hp 的線性成長 × 各時段的 hpScale，合起來是越後期越陡的曲線。
// 數量由 min（低於就補足）、interval × batch（持續湧入）、max（到達就暫停）控制，三者都受 curse 影響。
// 引用的怪物不存在時，核心會略過該項並警告，同時段的其他怪物遞補其數量。
import { defineWave, type WaveSegment } from '../../core';

type Row = readonly [
  from: number, to: number, interval: number, batch: number, min: number, max: number, hpScale: number,
  enemies: Readonly<Record<string, number>>,
];

// enemies 為 id → 權重
const TIMELINE: readonly Row[] = [
  // from  to  interval batch min max  hpScale
  [0, 60, 1, 1, 8, 50, 1, { zombie: 1 }],
  [60, 120, 0.8, 1, 18, 80, 1, { zombie: 4, bat: 2 }],
  [120, 180, 0.7, 1, 28, 110, 1, { zombie: 4, bat: 2, hound: 2 }],
  [180, 240, 0.6, 1, 40, 140, 1.1, { zombie: 4, hound: 3, spitter: 1 }],
  [240, 300, 0.5, 1, 50, 170, 1.2, { zombie: 3, slime: 3, spitter: 1 }],
  [300, 360, 0.5, 1, 60, 190, 1.3, { bat: 5, golem: 1, slime: 2 }],
  [360, 420, 0.4, 1, 75, 220, 1.4, { zombie: 5, hound: 3, charger: 1 }],
  [420, 480, 0.4, 1, 90, 250, 1.5, { hound: 4, bomber: 2, spitter: 1, golem: 1 }],
  [480, 540, 0.35, 1, 105, 280, 1.7, { zombie: 4, wraith: 3, charger: 1 }],
  [540, 600, 0.3, 1, 120, 310, 2, { slime: 4, bomber: 2, bat: 4 }],
  [600, 660, 0.3, 1, 135, 340, 2.3, { golem: 2, hound: 4, spitter: 2 }],
  [660, 720, 0.25, 1, 155, 380, 2.9, { wraith: 4, charger: 1, slime: 4 }],
  [720, 780, 0.25, 2, 175, 420, 5, { zombie: 4, bomber: 3, golem: 2, hound: 3 }],
  [780, 840, 0.2, 2, 200, 460, 10, { wraith: 3, slime: 3, charger: 2, spitter: 2 }],
  [840, 900, 0.2, 2, 230, 500, 14, { hound: 4, wraith: 3, golem: 2, bomber: 2, charger: 2, bat: 4 }],
];

const segments: readonly WaveSegment[] = TIMELINE.map(([from, to, interval, batch, min, max, hpScale, enemies]) => ({
  from, to, interval, batch, min, max, hpScale,
  enemies: Object.entries(enemies).map(([id, weight]) => ({ id, weight })),
}));

export const cellar = defineWave({
  id: 'cellar',
  duration: 900,
  rescale: { xpExponent: 1.3 }, // 以模擬器調整，使 5～30 分鐘的撐完率相近
  growth: { hp: 0.15, damage: 0.025, speed: 0.012 },
  segments,
  events: [
    // 蝙蝠群：從同一側湧入
    { at: 80, every: 60, until: 440, enemy: 'bat', count: 14, formation: 'cluster' },
    { at: 500, every: 45, enemy: 'bat', count: 28, formation: 'cluster', hpScale: 2 },
    // 包圍陣：在畫面外圍生成，由獄卒自己快速就位
    { at: 210, every: 180, until: 600, enemy: 'warden', count: 36, formation: 'ring' },
    { at: 690, every: 90, enemy: 'warden', count: 44, formation: 'ring', hpScale: 2.5 },
    // 菁英：寶箱來源
    { at: 120, enemy: 'ogre' },
    { at: 240, every: 150, enemy: 'ogre', hpScale: 1.6 },
    { at: 360, every: 180, until: 840, enemy: 'necromancer', hpScale: 1.6 },
    // Boss
    { at: 300, enemy: 'demon-lord', hpScale: 0.5 },
    { at: 600, enemy: 'demon-lord', hpScale: 2.5 },
    { at: 840, enemy: 'demon-lord', count: 2, hpScale: 12 },
  ],
  final: { enemy: 'reaper' },
});
