// 固定步長累加器：把不固定的畫面時間換成整數次模擬，並算出內插比例。

import { DT } from '../core';

/** 單幀最多補算的真實秒數；分頁切回來時不會一次補跑一大段。 */
const MAX_FRAME_SECONDS = 0.25;

export class FixedStepper {
  private accumulator = 0;

  /**
   * 前進一幀。step 回傳 false 代表模擬已停止（選單、暫停、結束）。
   * hasBudget 回傳 false 時放棄剩餘的步數，避免機器跑不動時越欠越多。回傳內插比例。
   */
  advance(frameSeconds: number, timeScale: number, step: () => boolean, hasBudget: () => boolean = always): number {
    this.accumulator += Math.min(Math.max(0, frameSeconds), MAX_FRAME_SECONDS) * timeScale;
    // 容許極小誤差，60Hz 螢幕才不會因浮點誤差時而 0 步、時而 2 步
    while (this.accumulator >= DT - 1e-9) {
      if (!step()) {
        this.accumulator = 0;
        return 1;
      }
      this.accumulator -= DT;
      if (!hasBudget()) {
        this.accumulator = Math.min(this.accumulator, DT);
        break;
      }
    }
    return Math.min(1, Math.max(0, this.accumulator / DT));
  }

  reset(): void {
    this.accumulator = 0;
  }
}

function always(): boolean {
  return true;
}
