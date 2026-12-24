// 守住核心的邊界：引擎無關、可重現。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const FORBIDDEN: readonly (readonly [string, RegExp])[] = [
  ['Math.random', /\bMath\s*\.\s*random\b/],
  ['Date', /\bnew Date\b|\bDate\s*\.\s*now\b/],
  ['performance', /\bperformance\s*\./],
  ['pixi 或 tweakpane', /['"](pixi\.js|@pixi\/|tweakpane)/],
  ['核心以外的層', /['"][^'"]*\/(content|render|ui|app|sim)(\/[^'"]*)?['"]/],
  ['DOM', /\b(window|document|requestAnimationFrame)\s*[.(]/],
];

const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

it('有掃描到檔案', () => expect(files.length).toBeGreaterThan(5));

it.each(files)('%s 不使用禁止的相依或非決定性來源', (file) => {
  // 先去掉註解，避免說明文字誤判
  const code = readFileSync(join(import.meta.dirname, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|\s)\/\/.*$/gm, '');
  expect(FORBIDDEN.filter(([, re]) => re.test(code)).map(([name]) => name)).toEqual([]);
});
