// 暫時性的調查腳本：看香港／台灣官方網站有哪些能用的遊戲清單。只發出十來個請求。
import { USER_AGENT } from '../lib/config.mjs';

const H = { 'user-agent': USER_AGENT, accept: '*/*', 'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8' };
const cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
async function get(url, redirect = 'follow') {
  try {
    const r = await fetch(url, { headers: H, redirect, signal: AbortSignal.timeout(40000) });
    const text = redirect === 'manual' && r.status >= 300 && r.status < 400 ? '' : await r.text();
    return { status: r.status, text, loc: r.headers.get('location') || '', ct: r.headers.get('content-type') || '', server: r.headers.get('server') || '' };
  } catch (e) {
    return { status: 0, text: '', loc: '', ct: '', server: '', err: String(e && e.message) };
  }
}
const uniq = (a) => [...new Set(a)];

async function legacyJson(url) {
  console.log(`\n=== ${url}`);
  const r = await get(url);
  console.log(`HTTP ${r.status} ${r.ct} ${r.text.length} 字元 ${r.err || ''}`);
  let arr;
  try { arr = JSON.parse(r.text.replace(/^\uFEFF/, '')); } catch (e) { console.log('不是 JSON：' + cut(r.text, 300)); return; }
  if (!Array.isArray(arr)) { console.log('頂層不是陣列：' + cut(JSON.stringify(arr), 300)); return; }
  const ns = (s) => (String(s || '').match(/7001\d{10}/) || [])[0];
  const withId = arr.filter((e) => ns(e.link) || ns(e.link_tw) || ns(e.thumb_img));
  console.log(`共 ${arr.length} 筆；link 含編號 ${arr.filter((e) => ns(e.link)).length}；link_tw 含編號 ${arr.filter((e) => ns(e.link_tw)).length}；thumb 含編號 ${arr.filter((e) => ns(e.thumb_img)).length}；任一含編號 ${withId.length}`);
  const dates = arr.map((e) => String(e.release_date || '')).filter(Boolean).sort();
  console.log(`release_date 最早 ${dates[0]} 最晚 ${dates[dates.length - 1]}；陣列第一筆 ${arr[0] && arr[0].release_date}，最後一筆 ${arr[arr.length - 1] && arr[arr.length - 1].release_date}`);
  const hosts = {};
  for (const e of arr) { const m = String(e.link || '').match(/^https?:\/\/([^/]+)/); const h = m ? m[1] : '(無)'; hosts[h] = (hosts[h] || 0) + 1; }
  console.log('link 主機：' + JSON.stringify(Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 8)));
  for (const f of ['lang', 'platform', 'media', 'only_for']) console.log(`${f}：` + JSON.stringify(uniq(arr.map((e) => e[f])).slice(0, 14)));
  const pick = [arr.find((e) => /store\.nintendo\.com\.hk\/7001/.test(e.link || '')), arr.find((e) => /ec\.nintendo\.com/.test(e.link || '')), arr[arr.length - 1]].filter(Boolean);
  for (const e of pick) console.log('範例：' + cut(JSON.stringify(e), 1100));
}

async function page(url) {
  console.log(`\n=== ${url}`);
  const r = await get(url);
  console.log(`HTTP ${r.status} ${r.ct} ${r.text.length} 字元 server=${r.server} ${r.err || ''}`);
  const t = r.text;
  const ids = uniq(t.match(/7001\d{10}/g) || []);
  console.log(`不重複的商品編號 ${ids.length} 個；ec.nintendo.com 連結 ${(t.match(/ec\.nintendo\.com\/[A-Z]{2}\/[a-z]{2}\/titles\/7001/g) || []).length}；store.nintendo.com.hk 連結 ${(t.match(/store\.nintendo\.com\.hk\/7001/g) || []).length}`);
  console.log('script：' + JSON.stringify(uniq([...t.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map((m) => m[1])).slice(0, 25)));
  console.log('json／data 字串：' + JSON.stringify(uniq([...t.matchAll(/["'(]([^"'()\s]*(?:\.json|\/data\/)[^"'()\s]*)["')]/g)].map((m) => m[1])).slice(0, 25)));
  const i = t.search(/ec\.nintendo\.com\/[A-Z]{2}\/[a-z]{2}\/titles\/7001/);
  if (i >= 0) console.log('第一個連結前後：' + t.slice(Math.max(0, i - 900), i + 500).replace(/\s+/g, ' '));
  const all = [...t.matchAll(/ec\.nintendo\.com\/[A-Z]{2}\/[a-z]{2}\/titles\/7001/g)];
  if (all.length > 40) { const j = all[40].index; console.log('第 41 個連結前後：' + t.slice(Math.max(0, j - 700), j + 300).replace(/\s+/g, ' ')); }
  return t;
}

async function hops(url) {
  console.log(`\n=== 轉址 ${url}`);
  let u = url;
  for (let k = 0; k < 4; k++) {
    const r = await get(u, 'manual');
    console.log(`  ${k + 1}. HTTP ${r.status} → ${r.loc || '(沒有 Location)'} ${r.err || ''}`);
    if (!r.loc) break;
    u = new URL(r.loc, u).href;
    if (/store\.nintendo\.com\.hk/.test(u)) break; // 香港商店有防機器人檢查，不再往下連
  }
}

await legacyJson('https://www.nintendo.com/tw/data/json/switch_software.json');
await legacyJson('https://www.nintendo.com/hk/data/json/switch_software.json');
const hk = await page('https://www.nintendo.com/hk/software/switch/index.html');
await page('https://www.nintendo.com/tw/software/switch/index.html');
await hops('https://ec.nintendo.com/HK/zh/titles/70010000104190');
await hops('https://ec.nintendo.com/TW/zh/titles/70010000104190');
// 軟體頁如果是用另一支 JSON 畫出來的，順便看一下那支 JSON
const more = uniq([...hk.matchAll(/["'(]([^"'()\s]*\.json[^"'()\s]*)["')]/g)].map((m) => m[1])).filter((u) => /soft|title|lineup|schedule/i.test(u)).slice(0, 3);
for (const u of more) await legacyJson(new URL(u, 'https://www.nintendo.com/hk/software/switch/index.html').href);
