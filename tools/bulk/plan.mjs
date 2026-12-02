// 公式から当せん金をまとめて1回だけ取るときの「読む回の一覧」を作る（official-bulk.yml から呼ぶ）。
// 対象：同梱データ（src/data）で欠けている回。ミニロト・ビンゴ5・ナンバーズは当せん金、ロト6・ロト7はキャリーオーバー（当せん金が無ければそれも）。
// すでに読んだ回（前の実行の結果 bulk-results-*.jsonl[.gz]。200 と 404 の回）は除く（続きから再開できる）。404 は読み直さない。
// 使い方：node tools/bulk/plan.mjs <full|trial> <前の結果のフォルダ（無ければ空でよい）> > plan.json
// 出力：[{ group, n }]（新しい回から古い回へ。くじの組ごとに交互に並べ、どの組も少しずつ進むようにする）
import fs from 'fs';
import path from 'path';
import { readResults } from './results.mjs';

const [, , mode = 'full', prevDir = ''] = process.argv;
const load = k => JSON.parse(fs.readFileSync(new URL(`../../src/data/${k}.json`, import.meta.url))).draws;
const lacks = (k, d) => !d.winners || !d.prizes || ((k === 'loto6' || k === 'loto7') && d.carryover == null);
export function missingByGroup() {
  const out = {};
  for (const k of ['loto6', 'loto7', 'miniloto', 'bingo5']) out[k] = load(k).filter(d => lacks(k, d)).map(d => d.n);
  const n3 = load('numbers3'), n4 = new Map(load('numbers4').map(d => [d.n, d]));
  out.numbers = n3.filter(d => lacks('numbers3', d) || (n4.has(d.n) && lacks('numbers4', n4.get(d.n)))).map(d => d.n);
  for (const g of Object.keys(out)) out[g].sort((a, b) => b - a);
  return out;
}
// 試し読み：各くじの第1回付近・中ほど・最近の回を数件ずつ（欠けている回でなくても、形を見るために読む）
export function trialPlan() {
  const last = { loto6: load('loto6').at(-1).n, loto7: load('loto7').at(-1).n, miniloto: load('miniloto').at(-1).n, bingo5: load('bingo5').at(-1).n, numbers: load('numbers3').at(-1).n };
  const out = [];
  for (const [g, L] of Object.entries(last)) {
    const mid = Math.round(L / 2);
    for (const n of [1, 2, 3, mid - 1, mid, mid + 1, L - 25, L - 24, L - 23]) out.push({ group: g, n });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (mode === 'trial') { process.stdout.write(JSON.stringify(trialPlan())); process.exit(0); }
  const done = new Set();
  if (prevDir && fs.existsSync(prevDir)) {
    for (const f of fs.readdirSync(prevDir).filter(f => /^bulk-results-.*\.jsonl(\.gz)?$/.test(f))) {
      for (const r of readResults(path.join(prevDir, f))) if (r.status === 200 || r.status === 404) done.add(`${r.group}:${r.n}`);
    }
  }
  const miss = missingByGroup();
  const lists = Object.entries(miss).map(([g, ns]) => ns.filter(n => !done.has(`${g}:${n}`)).map(n => ({ group: g, n })));
  const plan = [];
  for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length) plan.push(l[i]);
  console.error(`読む回：${plan.length}件（${lists.map(l => `${l[0]?.group ?? '-'} ${l.length}`).join('・')}）／読み済み ${done.size}件`);
  process.stdout.write(JSON.stringify(plan));
}
