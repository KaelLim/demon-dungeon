// 報告的文字輸出。
import type { Outcome, SimReport, WeaponReport } from './runner';
import type { RemovalCase } from './checks';

const OUTCOME: Readonly<Record<Outcome, string>> = {
  victory: '勝利', defeat: '死亡', timeout: '到達模擬上限（仍存活）', error: '異常中止',
};
const OUTCOME_SHORT: Readonly<Record<Outcome, string>> = { victory: '勝利', defeat: '死亡', timeout: '存活', error: '異常' };

type Cell = string | number;

/** 對齊的純文字表格；第一欄靠左，其餘靠右。 */
export function table(head: readonly string[], rows: readonly (readonly Cell[])[]): string {
  const all = [head, ...rows].map((r) => r.map(String));
  const widths = head.map((_, i) => Math.max(...all.map((r) => width(r[i] ?? ''))));
  const line = (r: readonly string[]): string => widths.map((w, i) => {
    const text = r[i] ?? '';
    const pad = ' '.repeat(w - width(text));
    return i === 0 ? text + pad : pad + text;
  }).join('  ').trimEnd();
  return [line(all[0]!), widths.map((w) => '-'.repeat(w)).join('  '), ...all.slice(1).map(line)].join('\n');
}

/** 中文等全形字佔兩格。 */
function width(text: string): number {
  let n = 0;
  for (const ch of text) n += /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1;
  return n;
}

export function clock(seconds: number): string {
  const s = Math.floor(seconds + 1e-6);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const int = (v: number): string => (Math.abs(v) >= 1e7 ? v.toExponential(2) : String(Math.round(v)));
const fixed = (v: number, digits = 1): string => (Math.abs(v) >= 1e7 ? v.toExponential(2) : v.toFixed(digits));
const percent = (v: number): string => `${(v * 100).toFixed(1)}%`;
const items = (list: readonly { readonly id: string; readonly level: number }[]): string =>
  list.map((i) => `${i.id} Lv${i.level}`).join('、') || '無';

export function formatReport(r: SimReport): string {
  const out = [
    `種子 ${r.seed}｜角色 ${r.character ?? '無'}｜波次 ${r.wave ?? '無'}（${clock(r.duration)}）｜機器人 ${r.bot}｜升級 ${r.picker}`,
    `結果 ${OUTCOME[r.outcome]}｜存活 ${clock(r.time)}${r.timelineDone ? '（已撐完時間軸）' : ''}｜等級 ${r.level}｜擊殺 ${r.kills}｜金幣 ${int(r.gold)}｜治療 ${int(r.healed)}｜復活 ${r.revivals}`,
    `武器 ${items(r.weapons)}`,
    `被動 ${items(r.passives)}`,
    `進化 ${r.evolutions.map((e) => `${e.id}（${clock(e.time)}）`).join('、') || '無'}`,
    '', '輸出傷害',
    table(['來源', '等級', '取得', '傷害', '佔比', 'DPS', '持有DPS', '命中', '擊殺'], r.damage.map(damageRow)),
    '', '受到傷害',
    r.damageTaken.length === 0 ? '無' : table(['來源', '傷害', '次數', '致命'], r.damageTaken.map((s) => [s.source, int(s.damage), s.hits, s.kills])),
    '', '各時段（實體數為該時段峰值，最左為時段結束時間）',
    table(['時間', '等級', '生命', '累計擊殺', 'DPS', '受傷', '怪物', '攻擊', '掉落物', '平均ms', '最大ms'], r.samples.map((s) => [
      clock(s.time), s.level, `${int(s.hp)}/${int(s.maxHp)}`, s.kills, fixed(s.dps), int(s.damageTaken),
      s.peakEnemies, s.peakAttacks, s.peakPickups, s.meanMs.toFixed(3), s.maxMs.toFixed(2),
    ])),
    '',
    `峰值 怪物 ${r.peaks.enemies}｜攻擊 ${r.peaks.attacks}｜掉落物 ${r.peaks.pickups}`,
    `每步 平均 ${r.stepMs.mean.toFixed(3)} ms｜p99 ${r.stepMs.p99.toFixed(2)} ms｜最大 ${r.stepMs.max.toFixed(2)} ms（${clock(r.stepMs.maxAt)}）｜共 ${r.steps} 步`,
    `狀態雜湊 ${r.hash || '無'}`,
  ];
  if (r.warnings.length > 0) out.push('', '遊戲警告', ...r.warnings.map((w) => `- ${w}`));
  if (r.problems.length > 0) out.push('', '異常', ...r.problems.map((p) => `- ${p}`));
  return out.join('\n');
}

function damageRow(w: WeaponReport): Cell[] {
  return [
    w.source, w.level || '-', w.acquiredAt === null ? '-' : clock(w.acquiredAt), int(w.damage), percent(w.share),
    fixed(w.dps), fixed(w.heldDps), w.hits, w.kills,
  ];
}

// ---- 批次 ----

/** 逐局一列，再依角色 × 機器人 × 升級策略彙總，最後是各傷害來源的平均。 */
export function formatBatch(reports: readonly SimReport[]): string {
  const out = ['逐局', table(
    ['種子', '角色', '機器人', '升級', '結果', '存活', '等級', '擊殺', '金幣', 'DPS', '致命來源', '怪物峰值', '平均ms', '最大ms'],
    reports.map((r) => [
      r.seed, r.character ?? '-', r.bot, r.picker, OUTCOME_SHORT[r.outcome], clock(r.time), r.level, r.kills, int(r.gold),
      fixed(sum(r.damage.map((d) => d.dps))), r.damageTaken.find((d) => d.kills > 0)?.source ?? '-',
      r.peaks.enemies, r.stepMs.mean.toFixed(3), r.stepMs.max.toFixed(1),
    ]),
  )];
  const ok = reports.filter((r) => r.outcome !== 'error');
  if (ok.length === 0) return out.join('\n');
  const groups = groupBy(ok, (r) => `${r.character ?? '-'} × ${r.bot} × ${r.picker}`);
  out.push('', '彙總（不含異常中止的局）', table(
    ['組合', '局數', '撐完率', '存活中位', '最短', '最長', '等級均', '擊殺均', 'DPS均', '進化均'],
    [...groups].map(([key, rs]) => {
      const times = rs.map((r) => r.time);
      return [
        key, rs.length, percent(mean(rs.map((r) => (r.timelineDone ? 1 : 0)))), clock(median(times)),
        clock(Math.min(...times)), clock(Math.max(...times)), fixed(mean(rs.map((r) => r.level))), int(mean(rs.map((r) => r.kills))),
        fixed(mean(rs.map((r) => sum(r.damage.map((d) => d.dps))))), fixed(mean(rs.map((r) => r.evolutions.length)), 2),
      ];
    }),
  ));
  const dealt = groupBy(ok.flatMap((r) => r.damage), (d) => d.source);
  out.push('', '輸出來源（平均值只計有出現的局）', table(
    ['來源', '出現率', '佔比均', '持有DPS均', '最低', '最高', '傷害均'],
    [...dealt].map(([source, ds]) => ({ source, ds, held: ds.map((d) => d.heldDps) }))
      .sort((a, b) => mean(b.held) - mean(a.held))
      .map(({ source, ds, held }) => [
        source, percent(ds.length / ok.length), percent(mean(ds.map((d) => d.share))), fixed(mean(held)),
        fixed(Math.min(...held)), fixed(Math.max(...held)), int(mean(ds.map((d) => d.damage))),
      ]),
  ));
  const taken = groupBy(ok.flatMap((r) => r.damageTaken), (d) => d.source);
  const totalTaken = sum(ok.flatMap((r) => r.damageTaken.map((d) => d.damage)));
  if (taken.size > 0) {
    out.push('', '受傷來源（全部局合計）', table(['來源', '佔比', '傷害', '次數', '致命'],
      [...taken].map(([source, ds]) => ({ source, damage: sum(ds.map((d) => d.damage)), hits: sum(ds.map((d) => d.hits)), kills: sum(ds.map((d) => d.kills)) }))
        .sort((a, b) => b.damage - a.damage)
        .map((s) => [s.source, percent(totalTaken > 0 ? s.damage / totalTaken : 0), int(s.damage), s.hits, s.kills]),
    ));
  }
  return out.join('\n');
}

// ---- 移除檢查 ----

/** reports 與 cases 順序一致，第 0 筆是完整清單的對照組。 */
export function formatRemoval(cases: readonly RemovalCase[], reports: readonly SimReport[]): string {
  const known = new Set(reports[0]?.warnings);
  const broken: string[] = [];
  const rows = cases.map((c, i) => {
    const r = reports[i]!;
    const name = c.omit ?? '（完整清單）';
    if (r.problems.length > 0) broken.push(`${name}\n  ${r.problems.join('\n  ')}`);
    const fresh = i === 0 ? r.warnings.length : r.warnings.filter((w) => !known.has(w)).length;
    return [name, r.problems.length > 0 ? '壞' : '正常', clock(r.time), r.level, r.kills, r.evolutions.length, fresh];
  });
  const removed = cases.length - 1;
  const failed = reports.slice(1).filter((r) => r.problems.length > 0).length;
  const out = [table(['移除的模組', '結果', '時間', '等級', '擊殺', '進化', '新增警告'], rows), ''];
  if ((reports[0]?.problems.length ?? 0) > 0) out.push('注意：完整清單本身就有異常，下列結果不一定是移除造成的。');
  out.push(`共移除 ${removed} 個模組，${failed} 個會壞。`);
  if (broken.length > 0) out.push('', '異常內容', ...broken);
  return out.join('\n');
}

function groupBy<T>(list: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of list) {
    const key = keyOf(item);
    const group = out.get(key);
    if (group === undefined) out.set(key, [item]);
    else group.push(item);
  }
  return out;
}

function sum(v: readonly number[]): number {
  return v.reduce((a, b) => a + b, 0);
}
function mean(v: readonly number[]): number {
  return v.length === 0 ? 0 : sum(v) / v.length;
}
function median(v: readonly number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}
