// 無頭模擬器指令列。用法見 HELP，或執行 pnpm sim --help。
// 結束碼：0 正常、1 模擬出現異常或檢查未通過、2 參數錯誤。
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { PLAYER_STATS, type ModuleDef, type PlayerStat } from '../src/core';
import {
  BOT_IDS, PICKER_HELP, REMOVAL_PRESET, checkDeterminism, clock, createBot, createPicker, formatBatch, formatRemoval,
  formatReport, idsOf, listIds, removalCases, runSim, type SimOptions, type StatMod,
} from '../src/sim';
import { loadContent, runJobs, type Job } from './jobs';

const HELP = `無頭模擬器

  pnpm sim --seed 1 --minutes 15 --bot kite --character <id>     跑一局並輸出報告
  pnpm sim --seeds 1-20 --character all --bot idle,kite          多種子批次，輸出彙總表
  pnpm sim --check determinism --seed 1 --minutes 5              同種子跑兩次，比對狀態雜湊
  pnpm sim --check removal                                       逐一移除每個模組，各跑 60 秒
  pnpm sim --list                                                列出可用的模組

選項
  --seed <種子>          預設 1
  --seeds <範圍>         例如 1-20 或 1,5,9；指定後為批次模式
  --minutes <分鐘>       模擬多久，預設為整條時間軸
  --compress             把整條時間軸壓縮到 --minutes 內
  --overtime <秒>        時間軸走完後最多再跑幾秒，預設 60
  --bot <名稱>           ${BOT_IDS.join('、')}；批次模式可用逗號列出多個。預設 kite
  --picks <策略>         ${PICKER_HELP}。預設 random
  --character <id>       批次模式可用逗號列出多個，或用 all。預設為 id 排序最前者
  --wave <id>            預設為 id 排序最前者
  --mod <數值:層:值>     額外加成，可重複。例如 might:percent:0.5、maxHp:flat:1000
  --god                  等同 --mod maxHp:flat:1e9
  --sample <秒>          時間表每格幾秒，預設 60
  --max-enemies、--max-attacks、--max-pickups <數量>   超過即視為失控
  --jobs <數量>          批次與移除檢查的平行行程數。平行時的毫秒數會偏高
  --content <路徑>       內容清單檔案，可重複，預設 src/content/index.ts
  --out <檔案>           另存 JSON 報告`;

/** 60 秒的模擬超過此時間即視為卡死。 */
const REMOVAL_TIMEOUT_MS = 3 * 60_000;

class UsageError extends Error {}

async function main(): Promise<number> {
  // pnpm 會把 `--` 原樣傳進來
  const argv = process.argv.slice(2);
  if (argv[0] === '--') argv.shift();
  const { values: v } = parse(argv);
  if (v.help) {
    console.log(HELP);
    return 0;
  }
  const contentPaths = (v.content ?? [resolve(import.meta.dirname, '../src/content/index.ts')]).map((p) => resolve(p));
  const content = await loadContent(contentPaths);
  if (v.list) {
    for (const kind of [...new Set(content.map((m) => m.kind))].sort()) console.log(`${kind}：${idsOf(content, kind).join('、')}`);
    return 0;
  }

  const jobs = number('jobs', v.jobs, { min: 1, integer: true }) ?? Math.max(1, Math.min(8, availableParallelism() - 2));
  if (v.check !== undefined && v.check !== 'determinism' && v.check !== 'removal') {
    throw new UsageError(`--check 只能是 determinism 或 removal：${v.check}`);
  }
  if (v.check !== undefined && v.seeds !== undefined) throw new UsageError('--check 與 --seeds 不能同時使用');
  const save = (data: unknown): void => {
    if (v.out === undefined) return;
    writeFileSync(v.out, JSON.stringify(data, null, 2));
    console.log(`\n已寫入 ${resolve(v.out)}`);
  };

  const minutes = number('minutes', v.minutes, { min: 0, exclusive: true });
  if (v.compress && minutes === undefined) throw new UsageError('--compress 需要搭配 --minutes');
  const mods = [...(v.mod ?? []).map(parseMod), ...(v.god ? [parseMod('maxHp:flat:1e9')] : [])];
  const limits = {
    ...optional('enemies', number('max-enemies', v['max-enemies'], { min: 0 })),
    ...optional('attacks', number('max-attacks', v['max-attacks'], { min: 0 })),
    ...optional('pickups', number('max-pickups', v['max-pickups'], { min: 0 })),
  };
  const base: Omit<SimOptions, 'content' | 'bot' | 'character'> = {
    seed: v.seed ?? '1',
    picker: v.picks ?? 'random',
    limits,
    ...optional('minutes', minutes),
    ...optional('compress', v.compress),
    ...optional('overtime', number('overtime', v.overtime, { min: 0 })),
    ...optional('sampleSeconds', number('sample', v.sample, { min: 0, exclusive: true })),
    ...optional('wave', v.wave === undefined ? undefined : known(content, 'wave', v.wave)),
    ...(mods.length > 0 && { mods }),
  };
  checkPicker(base.picker, content);

  if (v.check === 'removal') {
    const ignored = ['minutes', 'compress', 'overtime', 'bot', 'picks', 'character', 'wave', 'mod', 'god'] as const;
    const used = ignored.filter((k) => v[k] !== undefined);
    if (used.length > 0) throw new UsageError(`移除檢查使用固定設定，不接受：${used.map((k) => `--${k}`).join('、')}`);
    const cases = removalCases(content);
    const reports = await runJobs(
      cases.map(({ omit, ...pick }): Job => ({ contentPaths, omit, options: { ...REMOVAL_PRESET, seed: base.seed, limits, ...pick } })),
      jobs, progress, REMOVAL_TIMEOUT_MS,
    );
    console.log(formatRemoval(cases, reports));
    save(cases.map((c, i) => ({ ...c, report: reports[i] })));
    return reports.some((r) => r.problems.length > 0) ? 1 : 0;
  }

  const bots = (v.bot ?? 'kite').split(',');
  for (const b of bots) asUsage(() => createBot(b));
  const characters: (string | undefined)[] = v.character === undefined
    ? [undefined]
    : v.character === 'all' ? idsOf(content, 'character') : v.character.split(',').map((id) => known(content, 'character', id));

  if (v.seeds !== undefined) {
    if (characters.length === 0) characters.push(undefined);
    const list: Job[] = [];
    for (const character of characters) {
      for (const bot of bots) {
        for (const seed of parseSeeds(v.seeds)) {
          list.push({ contentPaths, omit: null, options: { ...base, seed, bot, ...optional('character', character) } });
        }
      }
    }
    const reports = await runJobs(list, jobs, progress);
    console.log(formatBatch(reports));
    const warnings = new Set(reports.flatMap((r) => r.warnings));
    if (warnings.size > 0) console.log(`\n遊戲警告\n${[...warnings].map((w) => `- ${w}`).join('\n')}`);
    const bad = reports.filter((r) => r.problems.length > 0);
    for (const r of bad) console.error(`\n異常：種子 ${r.seed}、角色 ${r.character}、機器人 ${r.bot}\n${r.problems.join('\n')}`);
    save(reports);
    return bad.length > 0 ? 1 : 0;
  }

  if (bots.length > 1 || characters.length !== 1) throw new UsageError('多個角色或機器人需搭配 --seeds');
  const options: SimOptions = { ...base, content, bot: bots[0]!, ...optional('character', characters[0]) };
  if (v.check === 'determinism') {
    const { same, divergedBetween, first, second } = checkDeterminism(options);
    console.log(`第一次：${clock(first.time)}、等級 ${first.level}、擊殺 ${first.kills}、雜湊 ${first.hash}`);
    console.log(`第二次：${clock(second.time)}、等級 ${second.level}、擊殺 ${second.kills}、雜湊 ${second.hash}`);
    console.log(divergedBetween === null
      ? `結果相同（比對 ${first.hashes.length + 1} 個時間點）`
      : `結果不同：第 ${divergedBetween[0]} 秒到第 ${divergedBetween[1].toFixed(2)} 秒之間開始分歧`);
    const problems = [...new Set([...first.problems, ...second.problems])];
    if (problems.length > 0) console.error(`\n異常\n${problems.join('\n')}`);
    save({ same, divergedBetween, first, second });
    return same && problems.length === 0 ? 0 : 1;
  }

  const report = runSim(options);
  console.log(formatReport(report));
  save(report);
  return report.problems.length > 0 ? 1 : 0;
}

function parse(argv: string[]) {
  const text = { type: 'string' } as const;
  const flag = { type: 'boolean' } as const;
  const many = { type: 'string', multiple: true } as const;
  return asUsage(() => parseArgs({
    args: argv,
    options: {
      help: flag, list: flag, check: text, seed: text, seeds: text, minutes: text, compress: flag, overtime: text,
      bot: text, picks: text, character: text, wave: text, mod: many, god: flag, sample: text,
      'max-enemies': text, 'max-attacks': text, 'max-pickups': text, jobs: text, content: many, out: text,
    },
  }));
}

function asUsage<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
}

function optional<K extends string, T>(key: K, value: T | undefined): Partial<Record<K, T>> {
  return value === undefined ? {} : ({ [key]: value } as Record<K, T>);
}

function number(
  name: string, text: string | undefined, rule: { min: number; exclusive?: boolean; integer?: boolean },
): number | undefined {
  if (text === undefined) return undefined;
  const n = text.trim() === '' ? NaN : Number(text);
  if (!Number.isFinite(n) || n < rule.min || (rule.exclusive && n === rule.min) || (rule.integer && !Number.isInteger(n))) {
    throw new UsageError(`--${name} 的值無效：${text}`);
  }
  return n;
}

function parseSeeds(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(',').map((s) => s.trim())) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range === null) {
      if (part === '') throw new UsageError(`--seeds 的值無效：${text}`);
      out.push(part);
      continue;
    }
    const [from, to] = [Number(range[1]), Number(range[2])];
    if (to < from || to - from >= 10_000) throw new UsageError(`--seeds 的範圍無效：${part}`);
    for (let s = from; s <= to; s++) out.push(String(s));
  }
  return out;
}

function parseMod(text: string): StatMod {
  const [stat = '', layer = '', raw = '', ...rest] = text.split(':');
  const value = raw.trim() === '' ? NaN : Number(raw);
  if (rest.length > 0 || !Object.hasOwn(PLAYER_STATS, stat) || !Number.isFinite(value) ||
    (layer !== 'flat' && layer !== 'percent' && layer !== 'multiply') || (layer === 'multiply' && value < 0)) {
    throw new UsageError(`--mod 的格式為 數值:flat|percent|multiply:值，收到：${text}`);
  }
  return { stat: stat as PlayerStat, layer, value };
}

function known(content: readonly ModuleDef[], kind: 'character' | 'wave', id: string): string {
  const ids = idsOf(content, kind);
  if (!ids.includes(id)) throw new UsageError(`沒有這個 ${kind}：${id}（可用：${ids.join('、') || '無'}）`);
  return id;
}

function checkPicker(spec: string, content: readonly ModuleDef[]): void {
  asUsage(() => createPicker(spec, 0));
  const ids = [...idsOf(content, 'weapon'), ...idsOf(content, 'passive')];
  const missing = listIds(spec).filter((id) => !ids.includes(id));
  if (missing.length > 0) throw new UsageError(`--picks 指定了不存在的武器或被動：${missing.join('、')}（可用：${ids.join('、')}）`);
}

function progress(done: number, total: number): void {
  if (process.stderr.isTTY) process.stderr.write(done === total ? '\r\x1b[K' : `\r已完成 ${done}/${total}`);
}

try {
  process.exitCode = await main();
} catch (error) {
  if (error instanceof UsageError) console.error(`${error.message}\n執行 pnpm sim --help 查看用法`);
  else console.error(error);
  process.exitCode = error instanceof UsageError ? 2 : 1;
}
