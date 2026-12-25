// 暫時性的調查腳本：看香港官方商品頁（ec.nintendo.com）裡有哪些欄位可用。只發出不到十個請求。
import { USER_AGENT } from '../lib/config.mjs';

const H = { 'user-agent': USER_AGENT, accept: '*/*', 'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8' };
const cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
const sq = (s) => s.replace(/\s+/g, ' ');
async function get(url, redirect = 'manual') {
  try {
    const r = await fetch(url, { headers: H, redirect, signal: AbortSignal.timeout(40000) });
    const text = r.status >= 300 && r.status < 400 ? '' : await r.text();
    return { status: r.status, text, loc: r.headers.get('location') || '' };
  } catch (e) {
    return { status: 0, text: '', loc: '', err: String(e && e.message) };
  }
}
const around = (t, re, n, before = 150, after = 350) => {
  const out = [];
  const g = new RegExp(re.source, 'g');
  let m;
  while ((m = g.exec(t)) && out.length < n) out.push(cut(sq(t.slice(Math.max(0, m.index - before), m.index + after)), before + after + 5));
  return out;
};

async function titlePage(u) {
  const r = await get(u);
  const t = r.text;
  console.log(`\n=== ${u}\nHTTP ${r.status} ${t.length} 字元 loc=${r.loc} ${r.err || ''}`);
  console.log('title：' + ((t.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '').trim());
  console.log('meta search.*：' + JSON.stringify([...t.matchAll(/<meta name="(search\.[a-z_.]+)" content="([^"]*)"/g)].map((m) => m[1] + '=' + cut(m[2], 90))));
  const ld = (t.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/) || [])[1];
  console.log('ld+json：' + (ld ? cut(sq(ld), 700) : '沒有'));
  return t;
}

const t1 = await titlePage('https://ec.nintendo.com/HK/zh/titles/70010000104190');
// 去掉 script 之後的可見文字裡，語言、平台、發售日長什麼樣
const vis = sq(t1.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, '|').replace(/\|[\s|]*\|/g, '|'));
for (const re of [/語言/, /發售日|發布日|配信/, /Nintendo Switch 2|Switch 2/, /人數|類型/]) console.log(`可見文字「${re.source}」：` + JSON.stringify(around(vis, re, 2, 120, 260)));
console.log('原始碼裡的語言欄：' + JSON.stringify(around(t1, /languages?\\?"|supported_?[Ll]anguages?|"lang[A-Za-z_]*\\?":/, 3, 60, 320)));

await titlePage('https://ec.nintendo.com/HK/zh/titles/70010000000001'); // 不存在的編號
await titlePage('https://ec.nintendo.com/JP/ja/titles/70010000102604'); // 日本會不會也直接給頁面

// 從香港官網軟體頁挑一款 Switch 2 的，看它的 search.platform 是什麼
const sw = await get('https://www.nintendo.com/hk/software/switch', 'follow');
const units = [...sw.text.matchAll(/<a href="https:\/\/ec\.nintendo\.com\/HK\/zh\/titles\/(7001\d{10})"[\s\S]*?ncmn-softUnit__name">([^<]*)<[\s\S]*?ncmn-softUnit__hardware">([^<]*)<[\s\S]*?ncmn-softUnit__release">([^<]*)<[\s\S]*?<\/a>/g)];
console.log(`\n軟體頁解析出 ${units.length} 格；硬體種類：` + JSON.stringify([...new Set(units.map((m) => m[3]))]));
console.log('前 3 格：' + JSON.stringify(units.slice(0, 3).map((m) => [m[1], m[2], m[3], m[4], /support_cn/.test(m[0])])));
const s2 = units.find((m) => /Switch 2/.test(m[3]));
if (s2) await titlePage('https://ec.nintendo.com/HK/zh/titles/' + s2[1]);
