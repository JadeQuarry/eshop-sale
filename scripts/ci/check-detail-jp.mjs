// 調查用：拿幾個真實的日本商店商品頁，看規格表有哪些欄位、解析結果對不對。只讀幾頁，結果印在執行紀錄裡。
import { USER_AGENT, BASE, URLS } from '../lib/config.mjs';
import { parseJpProduct } from '../lib/sources.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const one = (s) => String(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
for (const off of [26, 92842, 313, 42736, 98399]) {
  await sleep(900);
  try {
    const r = await fetch(URLS.jpItem(BASE + off), { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
    const html = await r.text();
    console.log(`\n── D${BASE + off} HTTP ${r.status} 長度 ${html.length} ──`);
    const rows = [...html.matchAll(/<tr[^>]*>\s*<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g)].map((m) => `${one(m[1])}＝${one(m[2].replace(/<svg[^>]*aria-label="([^"]*)"[\s\S]*?<\/svg>/g, ' [$1] ').replace(/<svg[\s\S]*?<\/svg>/g, ' [圖示] ')).slice(0, 160)}`);
    console.log('規格表：' + rows.join(' ｜ '));
    console.log('解析：' + JSON.stringify(parseJpProduct(html)));
    const i = html.indexOf('※メーカーによる説明です');
    if (i >= 0) console.log('介紹區塊開頭的原始碼：' + html.slice(Math.max(0, i - 2600), i - 2000).replace(/\s+/g, ' '));
  } catch (e) {
    console.log(`\n── D${BASE + off} 失敗：${e.message}`);
  }
}
console.log('\n完成');
