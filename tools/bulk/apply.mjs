// まとめて取った公式の回別CSV（bulk-results-*.jsonl.gz）から、同梱データ（src/data）の欠けている当せん金・キャリーオーバーを入れる。
// ・回・日付・数字（ロトはボーナスも）が同梱データと完全に一致した回だけ、欠けている項目だけを入れる（数字は書きかえない）
// ・すでに入っている値と公式が違うときは上書きしない（数えて報告する）
// 使い方：node tools/bulk/apply.mjs <結果のフォルダ> [--dry]
import fs from 'fs';
import path from 'path';
import { readResults, csvText } from './results.mjs';
import { parseCsv, parseBingo5Csv, parseNumbersCsv } from '../../src/csv.js';

const KINDS = { loto6: ['loto6'], loto7: ['loto7'], miniloto: ['miniloto'], bingo5: ['bingo5'], numbers: ['numbers3', 'numbers4'] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ident = x => [x.n, x.date, x.main, x.bonus ?? null];
const isCount = x => Number.isInteger(x) && x >= 0;
const lacks = (k, d) => !d.winners || !d.prizes || ((k === 'loto6' || k === 'loto7') && d.carryover == null);

// 1件の結果を、くじごとの1回分に読む（読めなければ null）
export function parseRecord(r) {
  if (r.status !== 200 || !r.b64) return null;
  const text = csvText(r);
  if (r.group === 'numbers') {
    const p = parseNumbersCsv(text);
    return { numbers3: { n: p.n, date: p.date, ...p.numbers3 }, numbers4: { n: p.n, date: p.date, ...p.numbers4 } };
  }
  return { [r.group]: r.group === 'bingo5' ? parseBingo5Csv(text) : parseCsv(r.group, text) };
}
// data：くじ → draws（書きかえる）。records：結果。戻り値：数のまとめ
export function applyRecords(data, records, parse = parseRecord) {
  const st = { filled: {}, carry: {}, agree: 0, conflict: [], mismatch: [], parseError: [], notFound: {}, other: {} };
  const idx = Object.fromEntries(Object.entries(data).map(([k, l]) => [k, new Map(l.map((d, i) => [d.n, i]))]));
  for (const r of records) {
    if (r.status === 404) { st.notFound[r.group] = (st.notFound[r.group] || 0) + 1; continue; }
    if (r.status !== 200) { st.other[r.group] = (st.other[r.group] || 0) + 1; continue; }
    let got;
    try { got = parse(r); } catch (e) { st.parseError.push(`${r.group} 第${r.n}回：${e.message}`); continue; }
    if (!got) continue;
    for (const k of KINDS[r.group]) {
      const off = got[k], i = idx[k]?.get(r.n);
      if (!off || i == null) continue;
      const d = data[k][i];
      if (off.n !== r.n || !same(ident(d), ident(off))) { st.mismatch.push(`${k} 第${r.n}回`); continue; }
      const change = {};
      for (const f of ['winners', 'prizes']) {
        if (d[f] == null) change[f] = off[f];
        else if (same(d[f], off[f])) st.agree++;
        else st.conflict.push(`${k} 第${r.n}回の${f}`);
      }
      if ((k === 'loto6' || k === 'loto7') && isCount(off.carryover)) {
        if (d.carryover == null) change.carryover = off.carryover;
        else if (d.carryover !== off.carryover) st.conflict.push(`${k} 第${r.n}回のキャリーオーバー`);
      }
      if (change.winners) st.filled[k] = (st.filled[k] || 0) + 1;
      if (change.carryover != null) st.carry[k] = (st.carry[k] || 0) + 1;
      if (Object.keys(change).length) data[k][i] = { ...d, ...change };
    }
  }
  return st;
}
export const remaining = data => Object.fromEntries(Object.entries(data).map(([k, l]) => [k, {
  total: l.length, noPrize: l.filter(d => !d.winners || !d.prizes).length,
  ...(k === 'loto6' || k === 'loto7' ? { noCarryover: l.filter(d => d.carryover == null).length } : {}),
}]));

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , dir, flag] = process.argv;
  const files = fs.readdirSync(dir).filter(f => /^bulk-results-.*\.jsonl(\.gz)?$/.test(f)).sort();
  const records = files.flatMap(f => readResults(path.join(dir, f)));
  const file = k => new URL(`../../src/data/${k}.json`, import.meta.url);
  const json = Object.fromEntries(Object.values(KINDS).flat().map(k => [k, JSON.parse(fs.readFileSync(file(k)))]));
  const data = Object.fromEntries(Object.entries(json).map(([k, j]) => [k, j.draws]));
  console.log('入れる前：', JSON.stringify(remaining(data)));
  const st = applyRecords(data, records);
  console.log(`結果 ${records.length}件（${files.join('、')}）`);
  console.log('当せん金を入れた回：', JSON.stringify(st.filled), '／キャリーオーバーを入れた回：', JSON.stringify(st.carry));
  console.log(`もとからある当せん金と公式が一致：${st.agree}項目／食い違い（上書きしない）：${st.conflict.length}件 ${st.conflict.slice(0, 10).join('、')}`);
  console.log(`数字・日付が同梱データと違う（入れない）：${st.mismatch.length}件 ${st.mismatch.slice(0, 10).join('、')}`);
  console.log(`読めないCSV：${st.parseError.length}件 ${st.parseError.slice(0, 5).join('、')}`);
  console.log('公式に無い（404）：', JSON.stringify(st.notFound), '／そのほかの失敗：', JSON.stringify(st.other));
  console.log('入れたあと：', JSON.stringify(remaining(data)));
  if (flag !== '--dry') {
    for (const [k, j] of Object.entries(json)) {
      if (st.filled[k] || st.carry[k]) { j.draws = data[k]; j.updated = new Date().toISOString(); fs.writeFileSync(file(k), JSON.stringify(j)); console.log(`書きました：src/data/${k}.json`); }
    }
  }
}
