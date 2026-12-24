// 波次導演：讀取波次表，在畫面外生成怪物，處理成長、curse、重新定位與時間軸結束。

import { DT, STEPS_PER_SECOND } from './config';
import type { Enemy } from './entities';
import type { Game } from './game';
import { TAU, vec2, type Vec2 } from './math';
import type { Formation, WaveDef, WaveEvent, WaveSegment } from './modules';
import type { Rng } from './rng';
import type { StateValue } from './stateHash';

const DEFAULT_DURATION = 900;
/** 'cluster' 陣型的散布半徑。 */
const CLUSTER_SPREAD = 60;
/** 同一時段一步內最多補算幾次生成。 */
const MAX_DUE = 60;
/** 重新定位時，偏離玩家行進方向的最大角度。 */
const RELOCATE_SPREAD = Math.PI / 3;

export class Director {
  /** 本局長度（秒）。 */
  readonly duration: number;
  /** 時間軸是否已走完。 */
  ended = false;
  private readonly game: Game;
  private readonly wave: WaveDef | undefined;
  private readonly rng: Rng;
  /** 遊戲秒數換算成波次表秒數的倍率。 */
  private readonly timeScale: number;
  /** 時段湧入與重複事件的頻率倍率；WaveDef.rescale 有設定時固定為 1。 */
  private readonly spawnRate: number;
  /** 擊殺經驗的倍率；見 WaveDef.rescale。 */
  readonly xpScale: number;
  private readonly segmentTimers: number[];
  private readonly segmentWeights: readonly (readonly number[])[];
  /** 各事件下一次觸發的時間（波次表秒數）。 */
  private readonly eventTimes: number[];
  private readonly finals: { readonly enemy: Enemy; readonly uid: number }[] = [];
  private readonly point: Vec2 = vec2();

  constructor(game: Game, wave: WaveDef | undefined, duration?: number) {
    this.game = game;
    this.wave = wave;
    this.rng = game.rng('director');
    const tableDuration = wave?.duration ?? DEFAULT_DURATION;
    this.duration = duration ?? tableDuration;
    this.timeScale = tableDuration / this.duration;
    const rescale = wave?.rescale;
    this.spawnRate = rescale === undefined ? this.timeScale : 1;
    this.xpScale = rescale === undefined ? 1 : this.timeScale ** rescale.xpExponent;
    const segments = wave?.segments ?? [];
    this.segmentTimers = segments.map(() => 0);
    // 缺少的怪物權重為 0，其餘照常生成
    this.segmentWeights = segments.map((s) =>
      s.enemies.map((e) => (game.registry.has('enemy', e.id) ? (e.weight ?? 1) : 0)),
    );
    this.eventTimes = (wave?.events ?? []).map((e) => e.at);
  }

  /** 波次表時間（秒），到結束為止。 */
  get tableTime(): number {
    return Math.min(this.game.time, this.duration) * this.timeScale;
  }

  get hpScale(): number {
    return this.growth('hp') * this.game.player.stats.get('curse');
  }

  get damageScale(): number {
    return this.growth('damage');
  }

  get speedScale(): number {
    return this.growth('speed');
  }

  step(): void {
    if (this.ended) {
      this.checkFinals();
      return;
    }
    if (this.wave !== undefined) {
      const t = this.tableTime;
      this.wave.segments.forEach((s, i) => {
        if (t >= s.from && t < s.to) this.stepSegment(s, i);
      });
      this.wave.events?.forEach((e, i) => this.stepEvent(e, i, t));
    }
    if (this.game.stepCount >= this.duration * STEPS_PER_SECOND) this.end();
  }

  /** 供狀態雜湊。 */
  snapshot(): StateValue[] {
    return [
      this.duration, this.ended ? 1 : 0, ...this.segmentTimers, ...this.eventTimes,
      this.finals.length, ...this.finals.map((f) => f.uid),
    ];
  }

  /** 把太遠的怪物移到玩家行進方向前方的畫面外。 */
  relocate(e: Enemy): void {
    const { player } = this.game;
    const moving = player.vx !== 0 || player.vy !== 0;
    const angle = moving
      ? player.facing + this.rng.range(-RELOCATE_SPREAD, RELOCATE_SPREAD)
      : this.rng.angle();
    const p = this.offscreenPoint(angle);
    e.x = e.px = p.x; // 連同前一步位置，渲染才不會拉出長線
    e.y = e.py = p.y;
  }

  /** 以陣型生成一群怪物。 */
  spawnGroup(id: string, count: number, formation: Formation, radius?: number, hpScale = 1): void {
    const { player } = this.game;
    const start = this.rng.angle();
    for (let i = 0; i < count; i++) {
      const angle = formation === 'ring' ? start + (TAU * i) / count : formation === 'scatter' ? this.rng.angle() : start;
      let { x, y } = this.offscreenPoint(angle);
      if (formation === 'ring' && radius !== undefined) {
        x = player.x + Math.cos(angle) * radius;
        y = player.y + Math.sin(angle) * radius;
      } else if (formation === 'cluster') {
        x += this.rng.range(-CLUSTER_SPREAD, CLUSTER_SPREAD);
        y += this.rng.range(-CLUSTER_SPREAD, CLUSTER_SPREAD);
      }
      this.game.spawnEnemy(id, x, y, hpScale);
    }
  }

  /** 從玩家往指定方向，剛好在畫面外的點。回傳值會重複使用。 */
  offscreenPoint(angle: number): Vec2 {
    const { player, config } = this.game;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const d = Math.min(
      (config.viewHalfWidth + config.spawnMargin) / Math.abs(c),
      (config.viewHalfHeight + config.spawnMargin) / Math.abs(s),
    );
    this.point.x = player.x + c * d;
    this.point.y = player.y + s * d;
    return this.point;
  }

  private stepSegment(s: WaveSegment, index: number): void {
    const { game } = this;
    const curse = game.player.stats.get('curse');
    const alive = game.enemies.activeCount;
    let count = Math.ceil((s.min ?? 0) * curse) - alive;
    this.segmentTimers[index]! -= DT * this.spawnRate;
    // 時間軸壓縮時，一步內可能到期多次
    let due = 0;
    while (this.segmentTimers[index]! <= 0 && due < MAX_DUE) {
      this.segmentTimers[index]! += Math.max(DT, s.interval / curse);
      due++;
    }
    count = Math.max(count, due * (s.batch ?? 1));
    count = Math.min(count, Math.floor((s.max ?? Infinity) * curse) - alive, game.config.maxEnemies - alive);
    for (let i = 0; i < count; i++) {
      const pick = this.rng.weightedIndex(this.segmentWeights[index]!);
      if (pick < 0) return;
      this.spawnGroup(s.enemies[pick]!.id, 1, 'scatter', undefined, s.hpScale);
    }
  }

  private stepEvent(e: WaveEvent, index: number, t: number): void {
    const at = this.eventTimes[index]!;
    if (t < at) return;
    this.spawnGroup(e.enemy, e.count ?? 1, e.formation ?? 'scatter', e.radius, e.hpScale);
    // at 為波次表秒數；重複間隔需換算
    const next = e.every !== undefined && e.every > 0 ? at + (e.every * this.timeScale) / this.spawnRate : Infinity;
    this.eventTimes[index] = next <= (e.until ?? Infinity) ? next : Infinity;
  }

  private end(): void {
    const { game } = this;
    this.ended = true;
    game.events.emit('timelineEnd', { time: game.time });
    const final = this.wave?.final;
    for (let i = 0; final !== undefined && i < (final.count ?? 1); i++) {
      const p = this.offscreenPoint(this.rng.angle());
      const enemy = game.spawnEnemy(final.enemy, p.x, p.y, 1, true); // 被數量上限擋下會直接判定獲勝
      if (enemy !== null) this.finals.push({ enemy, uid: enemy.uid });
    }
    this.checkFinals();
  }

  /** 沒有最終怪物，或全數被擊敗，即為獲勝。 */
  private checkFinals(): void {
    if (this.finals.every((f) => !f.enemy.alive || f.enemy.uid !== f.uid)) this.game.finish('victory');
  }

  private growth(stat: 'hp' | 'damage' | 'speed'): number {
    return 1 + (this.wave?.growth?.[stat] ?? 0) * (this.tableTime / 60);
  }
}
