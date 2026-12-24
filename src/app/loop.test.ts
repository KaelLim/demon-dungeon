import { describe, expect, it } from 'vitest';
import { DT } from '../core';
import { FixedStepper } from './loop';

function run(frames: readonly number[], timeScale = 1): { steps: number; alpha: number } {
  const stepper = new FixedStepper();
  let steps = 0;
  let alpha = 0;
  for (const f of frames) alpha = stepper.advance(f, timeScale, () => (steps++, true));
  return { steps, alpha };
}

describe('FixedStepper', () => {
  it('不同更新率跑一秒，步數相同', () => {
    expect(run(Array(60).fill(1 / 60)).steps).toBe(60);
    expect(run(Array(144).fill(1 / 144)).steps).toBe(60);
    expect(run(Array(30).fill(1 / 30)).steps).toBe(60);
  });

  it('60Hz 每幀剛好一步，不會忽 0 忽 2', () => {
    const stepper = new FixedStepper();
    for (let i = 0; i < 600; i++) {
      let steps = 0;
      stepper.advance(1 / 60, 1, () => (steps++, true));
      expect(steps).toBe(1);
    }
  });

  it('時間倍率：2 倍跑兩倍步數，0 則不動', () => {
    expect(run(Array(60).fill(1 / 60), 2).steps).toBe(120);
    expect(run(Array(60).fill(1 / 60), 0).steps).toBe(0);
  });

  it('回傳內插比例', () => {
    expect(run([DT * 1.5]).alpha).toBeCloseTo(0.5);
  });

  it('卡頓很久後最多補 0.25 秒', () => {
    expect(run([10]).steps).toBe(15);
  });

  it('模擬停止時清空累加，alpha 為 1', () => {
    const stepper = new FixedStepper();
    expect(stepper.advance(0.1, 1, () => false)).toBe(1);
    let steps = 0;
    stepper.advance(DT / 2, 1, () => (steps++, true));
    expect(steps).toBe(0);
  });

  it('超過時間預算就停手，不累積欠債', () => {
    const stepper = new FixedStepper();
    let steps = 0;
    stepper.advance(0.25, 1, () => (steps++, true), () => false);
    expect(steps).toBe(1);
    stepper.advance(0, 1, () => (steps++, true), () => true);
    expect(steps).toBe(2);
  });
});
