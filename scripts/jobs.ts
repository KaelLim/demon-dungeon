// 把多局模擬分派到子行程平行執行。工作內容必須可序列化，因此以模組路徑與名稱描述清單，由子行程自行載入。
import { fork } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { collectModules, runSim, without, type SimOptions, type SimReport } from '../src/sim';
import type { ModuleDef } from '../src/core';

export interface Job {
  readonly contentPaths: readonly string[];
  /** 要從清單移除的模組，例如 'weapon:whip'。 */
  readonly omit: string | null;
  readonly options: Omit<SimOptions, 'content'>;
}

/** 單局逾時。無窮迴圈只能由外部終止。 */
const DEFAULT_TIMEOUT_MS = 20 * 60_000;

export async function loadContent(paths: readonly string[]): Promise<ModuleDef[]> {
  const loaded: unknown[] = [];
  for (const path of paths) loaded.push(await import(pathToFileURL(path).href));
  return collectModules(...loaded);
}

/** 依序回傳結果；子行程異常結束或逾時會變成帶有 problems 的報告，不會拋錯。 */
export async function runJobs(
  jobs: readonly Job[], parallel: number, onDone?: (done: number, total: number) => void, timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<SimReport[]> {
  const results: SimReport[] = new Array(jobs.length);
  let next = 0;
  let done = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await runInChild(jobs[i]!, timeoutMs);
      onDone?.(++done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));
  return results;
}

/** 每局一個新行程，局與局之間才不會因共用記憶體或 JIT 狀態互相影響。 */
function runInChild(job: Job, timeoutMs: number): Promise<SimReport> {
  return new Promise((resolve) => {
    // fork 會沿用 execArgv，因此子行程同樣經由 tsx 執行
    const child = fork(import.meta.filename, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const finish = (report: SimReport): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(report);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stderr?.on('data', (chunk: Buffer) => void (stderr = (stderr + chunk.toString()).slice(-4000)));
    child.on('message', (report) => finish(report as SimReport));
    child.on('error', (error) => finish(failed(job, `無法啟動子行程：${error.message}`)));
    child.on('close', (code) => {
      finish(failed(job, timedOut ? `超過 ${timeoutMs / 1000} 秒未完成，可能是無窮迴圈` : `子行程異常結束（代碼 ${code}）：${stderr.trim()}`));
    });
    child.send(job);
  });
}

/** 以空清單跑出一份空白報告，再填入失敗原因。 */
function failed(job: Job, reason: string): SimReport {
  const blank = runSim({ ...job.options, content: [], minutes: 1 / 3600, compress: true, overtime: 0 });
  return {
    ...blank, character: job.options.character ?? null, wave: job.options.wave ?? null,
    outcome: 'error', warnings: [], problems: [reason], hash: '',
  };
}

// 由 fork 啟動時才會有 IPC 通道，且主模組是這個檔案
const send = process.send?.bind(process);
if (send !== undefined && process.argv[1] === import.meta.filename) {
  process.once('message', (job: Job) => {
    void loadContent(job.contentPaths).then((modules) => {
      const report = runSim({ ...job.options, content: without(modules, job.omit) });
      send(report, undefined, undefined, () => process.disconnect?.());
    });
  });
}
