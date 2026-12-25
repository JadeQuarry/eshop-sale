// 調查用：任天堂香港官方商品頁對 18 歲以上的遊戲會先問年齡；看原始碼裡用什麼欄位標示，好讓 app 如實說明「為什麼沒有畫面」。
// 只讀幾頁，不點任何按鈕，結果印在執行紀錄裡。
import { USER_AGENT, BASE, URLS } from '../lib/config.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const one = (s) => String(s).replace(/\s+/g, ' ');
// 前三款：會先問年齡的；後兩款：一般的（對照）
const ids = [65203, 23420, 129733, 95240, 50752];
const keysOf = (html) => {
  const m = new Map();
  for (const x of html.matchAll(/\\"([A-Za-z_][A-Za-z0-9_]{1,40})\\":/g)) m.set(x[1], (m.get(x[1]) || 0) + 1);
  return m;
};
const all = [];
for (const off of ids) {
  await sleep(800);
  const r = await fetch(URLS.hkTitle(BASE + off), { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
  const html = await r.text();
  const keys = keysOf(html);
  all.push({ off, keys, html });
  console.log(`\n── ${BASE + off} HTTP ${r.status}，${html.length} 字元，資料欄位 ${keys.size} 種 ──`);
  for (const x of html.matchAll(/\\"([A-Za-z_]*(?:[Aa]ge|[Rr]ating|[Rr]estrict|[Aa]dult|[Vv]erif|[Gg]ate|[Mm]ature|iarc|IARC|cero|CERO)[A-Za-z_]*)\\":(.{0,140})/g)) {
    console.log(`  ${x[1]} : ${one(x[2])}`);
  }
  const ld = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || '';
  console.log('  JSON-LD 的分級欄位：' + ((ld.match(/"contentRating":[^,}]*/) || ['無'])[0]) + '；' + ((ld.match(/"typicalAgeRange":[^,}]*/) || [''])[0]));
  for (const label of ['18歲', '年齡', 'screenshots', 'screenShots', 'screen_shots', 'ScreenShot']) {
    const n = html.split(label).length - 1;
    if (n) console.log(`  「${label}」出現 ${n} 次；第一次：${one(html.slice(Math.max(0, html.indexOf(label) - 120), html.indexOf(label) + 200))}`);
  }
  // 非主圖的圖片前後文（看截圖在資料裡叫什麼）
  const imgs = [...html.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/([0-9a-f]{64})\.jpg(?!\?)/g)];
  const seen = new Set();
  let shown = 0;
  for (const m of imgs) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    if (seen.size < 2 || shown >= 2) continue;
    shown++;
    console.log(`  第 ${seen.size} 張圖的前後文：${one(html.slice(Math.max(0, m.index - 260), m.index + 110))}`);
  }
}
// 只在「會先問年齡」的頁面出現、或只在一般頁面出現的欄位
const gated = all.slice(0, 3);
const normal = all.slice(3);
const onlyGated = [...gated[0].keys.keys()].filter((k) => gated.every((g) => g.keys.has(k)) && normal.every((n) => !n.keys.has(k)));
const onlyNormal = [...normal[0].keys.keys()].filter((k) => normal.every((n) => n.keys.has(k)) && gated.every((g) => !g.keys.has(k)));
console.log('\n只在問年齡的頁面出現的欄位：' + (onlyGated.join('、') || '無'));
console.log('只在一般頁面出現的欄位：' + (onlyNormal.slice(0, 60).join('、') || '無'));
console.log('\n完成');
