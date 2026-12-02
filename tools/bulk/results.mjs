// まとめて取った結果（1行に1件の JSON：{ group, n, status, b64?, error?, at }。b64 は公式CSVの Shift_JIS のバイト列）を読む
import fs from 'fs';
import zlib from 'zlib';
export function readResults(file) {
  let buf = fs.readFileSync(file);
  if (file.endsWith('.gz')) buf = zlib.gunzipSync(buf);
  return buf.toString('utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
// Shift_JIS のバイト列を文字に
export const csvText = r => new TextDecoder('shift_jis').decode(Buffer.from(r.b64, 'base64'));
