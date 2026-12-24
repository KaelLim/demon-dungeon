// docs/MODULES.md 的範例必須能照抄：標了檔名的程式碼區塊，實檔存在時內容要相同，否則要符合共通測試的規則。
import { existsSync, readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as core from '../core';
import { Game, type ModuleDef } from '../core';
import { modulesOf } from './testKit';

const root = join(import.meta.dirname, '../..');
const markdown = readFileSync(join(root, 'docs/MODULES.md'), 'utf8');
const examples = [...markdown.matchAll(/```ts\n\/\/ (src\/content\/\S+\.ts)\n([\s\S]*?)```/g)].map((m) => ({ file: m[1]!, code: m[2]! }));

/** 執行範例並取出它匯出的模組。 */
function load(code: string): ModuleDef {
  expect([...code.matchAll(/from '([^']+)'/g)].map((m) => m[1])).toEqual(['../../core']);
  const body = stripTypeScriptTypes(code).replace(/^import .*$/m, '').replace(/^export const \w+ = /m, 'return ');
  return new Function(...Object.keys(core), body)(...Object.values(core)) as ModuleDef;
}

const existing = examples.filter((e) => existsSync(join(root, e.file)));
const made = examples.filter((e) => !existing.includes(e)).map((e) => ({ ...e, def: load(e.code) }));

describe('MODULES.md 的範例', () => {
  it('找得到範例', () => {
    expect(examples.length).toBeGreaterThanOrEqual(5);
  });

  it.each(existing.map((e) => [e.file, e.code] as const))('%s 與實檔相同（檔頭註解除外）', (file, code) => {
    const source = readFileSync(join(root, file), 'utf8').replace(/^(\/\/.*\n)+/, '');
    expect(code).toBe(source);
  });

  it('虛構的模組一起裝上後可以跑，且沒有缺漏的引用', () => {
    const defs = made.map((e) => e.def);
    const game = new Game({ content: defs, seed: 1, duration: 60 });
    expect(game.warnings.filter((w) => /weapon:|passive:/.test(w))).toEqual([]);
    for (const d of defs) {
      if (d.kind === 'weapon') while (game.progression.grantWeapon(d.id)) { /* 升到滿級 */ }
      if (d.kind === 'enemy') game.spawnEnemy(d.id, 150, 0);
    }
    for (let i = 0; i < 600; i++) game.step();
    expect(game.stepCount).toBe(600);
  });

  it('武器：一般 8 級、進化後 1 級，每級都有變化', () => {
    for (const { def } of made) {
      if (def.kind !== 'weapon') continue;
      expect(def.levels, def.id).toHaveLength(def.evolved ? 1 : 8);
      for (const level of def.levels) expect(Object.keys(level).length, def.id).toBeGreaterThan(0);
    }
  });

  it('進化：武器與結果不與清單上的配方重複', () => {
    const listed = modulesOf('evolution');
    for (const { def } of made) {
      if (def.kind !== 'evolution') continue;
      expect(listed.map((e) => e.weapon)).not.toContain(def.weapon);
      expect(listed.map((e) => e.result)).not.toContain(def.result);
    }
  });
});
