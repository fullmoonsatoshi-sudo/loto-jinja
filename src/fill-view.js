// 当せん金の補完（アプリが見ている回の当せん金を公式から取りにいく。src/sync.js の fillPast）の、画面側の決めごと。
// app.js から使う。DOM を使わない形にして tools/test.mjs で確かめる。Web 版でも読み込むが、Web 版では公式発表の案内を出すだけ
const noPrize = d => !!d && (!d.prizes || !d.winners);

// 見ている回のうち当せん金が無い回（補完で読む回）。新しい順
// ctx：{ game: 選んでいるくじ, tab: 'home'|'history'|'mine'|'oracle', groupOf, current: 選んでいるくじの全回, shown: 結果一覧で表示中の回,
//        tickets: マイ番号 [{ game, draw }], drawsOf: くじ → 全回（読み込んでいなければ null） }
// ・ホームの回（最新回。sync.js が一覧を読むときに確かめる）・結果一覧で表示中の回・マイ番号に登録した回
// ・キャリーオーバーだけが無い回は画面に出ないので入れない
export function pickVisible(group, ctx) {
  const out = new Set();
  if (ctx.groupOf(ctx.game) === group && ctx.current && ctx.current.length) {
    if (ctx.tab === 'history') { for (const d of ctx.shown || []) if (noPrize(d)) out.add(d.n); }
    else if (ctx.tab === 'home' && noPrize(ctx.current.at(-1))) out.add(ctx.current.at(-1).n);
  }
  for (const t of ctx.tickets || []) {
    if (ctx.groupOf(t.game) !== group) continue;
    const list = ctx.drawsOf(t.game);
    if (list && noPrize(list.find(d => d.n === t.draw))) out.add(t.draw);
  }
  return [...out].sort((a, b) => b - a);
}

// 当せん金が無い回の案内。status は sync.js の fillStatus（'none'|'bad'|'retry'|'pending'）。failed：公式・予備のどちらからも読めなかった
export function prizeWaitText(status, { app, failed = false, short = false }) {
  if (!app) return short ? '当せん金は公式発表でご確認ください' : '当せん金は公式発表でご確認ください。';
  if (status === 'none' || status === 'bad') return short ? '当せん金：公式サイトにデータがありません' : 'この回の当せん金は、公式サイトのデータにありませんでした。公式発表（宝くじ公式サイト）でご確認ください。';
  if (status === 'retry' || failed) return short ? '当せん金を取得中…（あとで自動で取り直します）' : '当せん金を取得中…（いまは公式サイトから読めなかったので、時間をおいて自動で取り直します）';
  return '当せん金を取得中…';
}
// マイ番号で当たっていて金額が無いとき
export function mineAmountText(status, app) {
  return app && status !== 'none' && status !== 'bad' ? '（当せん金を取得中…）' : '（金額は公式発表で確認）';
}

// 次に補完を試すまでの待ち時間（ms）。nextAts：組ごとの「次に読めるようになる時刻」（sync.js の fillNextAt）。どれも無ければ null（タイマーを使わない）
// 早すぎる・遅すぎる値は 1秒〜1日 に収める（取り直し待ちの間は、その時刻まで何もしない）
export function fillDelay(nextAts, now) {
  const v = nextAts.filter(Number.isFinite);
  if (!v.length) return null;
  return Math.min(Math.max(Math.min(...v) - now + 1000, 1000), 24 * 3600e3);
}
