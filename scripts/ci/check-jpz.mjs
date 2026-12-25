// 調查用：日本商店有幾款讀不到規格與畫面（多半是 CERO Z），看頁面怎麼標示，好讓 app 照實說明原因。
// 只讀幾頁，不按任何按鈕。
import { USER_AGENT, BASE, URLS } from '../lib/config.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const one = (s) => String(s).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
for (const off of [3047, 16125, 19163, 5323, 26]) {
  await sleep(900);
  const r = await fetch(URLS.jpItem(BASE + off), { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
  const html = await r.text();
  console.log(`\n── ${off} HTTP ${r.status} ${r.url.replace(/^https:\/\/[^/]+/, '')} 長度 ${html.length}`);
  console.log('og:title：' + ((html.match(/property="og:title" content="([^"]*)"/) || [])[1] || '無') + '｜規格列 ' + (html.match(/scope="row"/g) || []).length + '｜screenShot ' + (html.match(/\/screenShot\//g) || []).length);
  for (const w of ['18歳', '年齢', 'CERO', 'cero', 'ageGate', 'AgeGate', 'ageVerif', 'isAdult', 'ZRating', '18才']) {
    const n = html.split(w).length - 1;
    if (n) { const i = html.indexOf(w); console.log(`  「${w}」×${n}：${html.slice(Math.max(0, i - 70), i + 110).replace(/\s+/g, ' ')}`); }
  }
  console.log('  內文：' + one(html.slice(html.indexOf('<body'))).slice(0, 420));
}
