// 效能量測：以約半秒為一個區間統計。

export class Perf {
  fps = 0;
  stepAverage = 0;
  stepMax = 0;
  renderAverage = 0;
  private windowStart = 0;
  private frames = 0;
  private steps = 0;
  private stepTotal = 0;
  private stepPeak = 0;
  private renderTotal = 0;

  step(ms: number): void {
    this.steps++;
    this.stepTotal += ms;
    this.stepPeak = Math.max(this.stepPeak, ms);
  }

  frame(now: number, renderMs: number): void {
    this.frames++;
    this.renderTotal += renderMs;
    const elapsed = now - this.windowStart;
    if (elapsed < 500) return;
    this.fps = (this.frames * 1000) / elapsed;
    this.stepAverage = this.steps > 0 ? this.stepTotal / this.steps : 0;
    this.stepMax = this.stepPeak;
    this.renderAverage = this.renderTotal / this.frames;
    this.windowStart = now;
    this.frames = this.steps = this.stepTotal = this.stepPeak = this.renderTotal = 0;
  }
}
