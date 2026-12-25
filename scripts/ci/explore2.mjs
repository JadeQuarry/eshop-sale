// 調查用：看「遊玩模式」「保管儲存資料」在不支援時的寫法，以及免費／特殊軟體的頁面長相。之後不需要時可以刪掉。
import { USER_AGENT } from '../lib/config.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const one = (s) => String(s).replace(/\s+/g, ' ').trim();
const strip = (s) => one(String(s).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]*>/g, ' '));
async function hk(id, note) {
  await sleep(700);
  console.log(`\n════ ${id} ${note} ════`);
  let h = '';
  try {
    const r = await fetch(`https://ec.nintendo.com/HK/zh/titles/${id}`, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
    h = await r.text();
    console.log(`  HTTP ${r.status} 長度 ${h.length}`);
  } catch (e) {
    return console.log('  失敗 ' + e.message);
  }
  const i = h.indexOf('>遊玩模式<');
  if (i >= 0) {
    const seg = h.slice(i, i + 9000);
    const tags = [...seg.matchAll(/<svg[^>]*>/g)].map((m) => one(m[0]).slice(0, 260));
    console.log('  遊玩模式之後的 svg 標籤：');
    for (const t of tags.slice(0, 8)) console.log('    ' + t);
    const end = seg.indexOf('>遊玩人數<');
    console.log('  遊玩模式這一列去掉 path 之後：' + one(seg.slice(0, end > 0 ? end : 3000).replace(/<path[^>]*>(<\/path>)?/g, '')).slice(0, 900));
  } else console.log('  沒有「遊玩模式」');
  const a = h.indexOf('>需要空間<');
  const b = a >= 0 ? a : i;
  if (b >= 0) {
    let region = h.slice(b, b + 14000);
    const sc = region.indexOf('<script');
    if (sc >= 0) region = region.slice(0, sc);
    console.log('  資訊區文字：' + strip(region).slice(0, 900));
  }
  for (const label of ['保管儲存資料', '出借給家庭成員']) {
    const k = h.indexOf('>' + label + '<');
    console.log(`  [${label}] ` + (k >= 0 ? one(h.slice(k, k + 520).replace(/<path[^>]*>(<\/path>)?/g, '')) : '找不到'));
  }
  const ld = (h.match(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/) || [])[1] || '';
  console.log('  JSON-LD（去掉介紹）：' + one(ld.replace(/"description":"(?:[^"\\]|\\.)*",?/, '')).slice(0, 700));
  console.log('  demoItems：' + ((h.match(/demoItems\\?":\[[^\]]{0,60}/) || [''])[0]) + '　isInAppPurchase：' + ((h.match(/isInAppPurchase\\?":(true|false)/) || [''])[0]) + '　applications：' + ((h.match(/applications\\?":\[\{\\?"id\\?":\\?"[0-9a-f]{16}/) || [''])[0]));
  console.log('  大圖數：' + new Set([...h.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/([0-9a-f]{64})\.jpg\?w=1000/g)].map((m) => m[1])).size + '　影片數：' + new Set([...h.matchAll(/i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{11})\//g)].map((m) => m[1])).size);
}
await hk(70010000049934, 'Nintendo Switch 運動（不支援手提？）');
await hk(70010000009374, '1-2-Switch（只支援桌上？）');
await hk(70010000046398, '斯普拉遁 3（不支援雲端存檔）');
await hk(70010000028646, 'Pokémon HOME（免費軟體）');
await hk(70010000027622, '集合啦！動物森友會');
console.log('\n完成');
