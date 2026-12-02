// エミュレーターで動いている「デバッグ版」のアプリの中から、アプリ自身の通信（CapacitorHttp。アプリがふだん公式を読むのと同じ通信）で
// 公式（みずほ銀行）の回別CSVを1件ずつ読む（official-bulk.sh から呼ぶ）。
// ・アプリには何も足さない。デバッグ版だけで開いている WebView の開発者ツールの窓口から、アプリの通信の部品を呼ぶ（ストア版はこの窓口が閉じている）
// ・1件ごとに1.2秒以上あける。404 は記録して終わり（読み直さない）。403・通信エラーは記録し、続けて5件起きたら止める（次の実行でまた読む）
// ・制限時間（分）が来たら、そこまでの結果を残して終わる（続きは次の実行で）
// 使い方：node tools/bulk/fetch-in-app.mjs <plan.json> <結果ファイル（.jsonl。追記）> <パッケージ名> <制限時間（分）>
import { execFileSync } from 'child_process';
import fs from 'fs';
import { officialCsvUrl } from '../../src/csv.js';

const [planFile, outFile, PKG, minutes = '200'] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const deadline = Date.now() + Number(minutes) * 60e3;
const GAP_MS = 1200;
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 60000 });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws, id = 0; const pending = new Map();
async function connect() {
  for (let i = 0; i < 120; i++) {
    try {
      let sock = (adb('shell', 'cat', '/proc/net/unix').match(/@(webview_devtools_remote_\d+)/) || [])[1];
      if (!sock) { const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0]; if (pid) sock = `webview_devtools_remote_${pid}`; }
      if (sock) {
        adb('forward', 'tcp:9223', `localabstract:${sock}`);
        const list = await (await fetch('http://127.0.0.1:9223/json', { signal: AbortSignal.timeout(5000) })).json();
        const page = list.find(p => p.type === 'page' && /localhost/.test(p.url));
        if (page) {
          ws = new WebSocket(page.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; setTimeout(() => rej(new Error('WebSocket が開きません')), 10000); });
          ws.onclose = () => { for (const [, f] of pending) f({ closed: true }); pending.clear(); };
          ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
          return page.url;
        }
      }
    } catch { /* まだ用意できていない */ }
    await sleep(1000);
  }
  throw new Error('WebView に接続できませんでした');
}
const evaluate = expr => new Promise((res, rej) => {
  if (!ws || ws.readyState !== 1) return rej(new Error('WebView との接続が切れました'));
  const i = ++id;
  const t = setTimeout(() => { pending.delete(i); rej(new Error('応答がありません')); }, 60000);
  pending.set(i, m => { clearTimeout(t); m.closed ? rej(new Error('WebView との接続が切れました')) : res(m); });
  ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
});
// アプリの通信の部品（native.js の nativeGet と同じ呼び方）
const getExpr = url => `(async () => {
  const C = window.Capacitor, H = (window.capacitorExports && window.capacitorExports.CapacitorHttp) || C.Plugins.CapacitorHttp || C.registerPlugin('CapacitorHttp');
  try {
    const r = await H.request({ method: 'GET', url: ${JSON.stringify(url)}, responseType: 'arraybuffer', connectTimeout: 15000, readTimeout: 15000 });
    return { status: Number(r.status) || 0, data: typeof r.data === 'string' ? r.data : null, type: String(Object.entries(r.headers || {}).find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '') };
  } catch (e) { return { status: 0, error: String(e && e.message || e) }; }
})()`;

const url0 = await connect();
console.log(`WebView：${url0}／読む回 ${plan.length}件／制限 ${minutes}分`);
let done = 0, fails = 0, last = 0;
const count = {};
for (const { group, n } of plan) {
  if (Date.now() > deadline) { console.log('制限時間になったので止めます（続きは次の実行で）'); break; }
  const wait = last + GAP_MS - Date.now(); if (wait > 0) await sleep(wait);
  last = Date.now();
  const url = officialCsvUrl(group === 'numbers' ? 'numbers3' : group, n);
  let r;
  try { r = (await evaluate(getExpr(url))).result?.result?.value || { status: 0, error: '値がありません' }; }
  catch (e) { r = { status: 0, error: e.message }; if (/接続が切れました/.test(e.message)) { try { await connect(); } catch { break; } } }
  const rec = { group, n, status: r.status, at: new Date().toISOString() };
  if (r.status === 200 && r.data) { rec.b64 = r.data.replace(/\s+/g, ''); rec.type = r.type; }
  if (r.error) rec.error = r.error;
  fs.appendFileSync(outFile, JSON.stringify(rec) + '\n');
  done++; count[r.status] = (count[r.status] || 0) + 1;
  fails = r.status === 200 || r.status === 404 ? 0 : fails + 1;
  if (fails >= 5) { console.log(`403・通信エラーなどが5件続いたので止めます（最後：${group} 第${n}回 ${r.status} ${r.error || ''}）`); break; }
  if (done % 200 === 0) console.log(`${done}件（${JSON.stringify(count)}）`);
}
console.log(`終わり：${done}件（${JSON.stringify(count)}）`);
try { ws.close(); } catch { /* 閉じている */ }
process.exit(0);
