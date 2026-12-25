// 暫時性的調查腳本：看香港／台灣官方網站有哪些能用的遊戲清單。只發出十來個請求。
import { USER_AGENT } from '../lib/config.mjs';

const H = { 'user-agent': USER_AGENT, accept: '*/*', 'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8' };
const cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
const uniq = (a) => [...new Set(a)];
async function get(url) {
  try {
    const r = await fetch(url, { headers: H, redirect: 'manual', signal: AbortSignal.timeout(40000) });
    const text = r.status >= 300 && r.status < 400 ? '' : await r.text();
    return { status: r.status, text, loc: r.headers.get('location') || '', ct: r.headers.get('content-type') || '' };
  } catch (e) {
    return { status: 0, text: '', loc: '', ct: '', err: String(e && e.message) };
  }
}
const sq = (s) => s.replace(/\s+/g, ' ');

// 1. ec.nintendo.com 的商品頁實際回了什麼
for (const u of ['https://ec.nintendo.com/HK/zh/titles/70010000104190', 'https://ec.nintendo.com/TW/zh/titles/70010000104190', 'https://ec.nintendo.com/HK/zh/titles/70010000050752']) {
  const r = await get(u);
  const t = r.text;
  console.log(`\n=== ${u}\nHTTP ${r.status} ${r.ct} ${t.length} 字元 loc=${r.loc} ${r.err || ''}`);
  console.log('title：' + ((t.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '').trim());
  console.log('含 formal_name：' + /formal_name/.test(t) + '；含 瑪利歐／風花雪月：' + /瑪利歐|風花雪月/.test(t) + '；含 store.nintendo.com.hk：' + /store\.nintendo\.com\.hk/.test(t) + '；含 9001：' + /9001-/.test(t));
  const i = t.search(/formal_name|瑪利歐|風花雪月|og:title|location\.(href|replace)|http-equiv/);
  console.log('片段：' + cut(sq(i >= 0 ? t.slice(Math.max(0, i - 300), i + 900) : t.slice(0, 900)), 1300));
}

// 2. 香港官網的軟體頁還連到哪些清單頁
for (const u of ['https://www.nintendo.com/hk/software/switch/index.html', 'https://www.nintendo.com/hk/software/index.html', 'https://www.nintendo.com/hk/software/switch2/index.html', 'https://www.nintendo.com/hk/schedule/index.html']) {
  const r = await get(u);
  const t = r.text;
  const units = (t.match(/ncmn-softUnit__name/g) || []).length;
  const ids = uniq(t.match(/7001\d{10}/g) || []).length;
  console.log(`\n=== ${u}\nHTTP ${r.status} ${t.length} 字元 loc=${r.loc} ${r.err || ''}；遊戲格 ${units}；不重複編號 ${ids}`);
  const hrefs = uniq([...t.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).filter((h) => /^\/hk\//.test(h) && !/_next|assets|\.(css|js|png|svg|ico)/.test(h));
  console.log('站內連結：' + JSON.stringify(hrefs.filter((h) => /soft|sched|search|lineup|sale|list|titles|games/i.test(h)).slice(0, 60)));
  const heads = uniq([...t.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/g)].map((m) => sq(m[1].replace(/<[^>]+>/g, '')).trim())).filter(Boolean);
  console.log('標題：' + JSON.stringify(heads.slice(0, 20)));
  const btn = uniq([...t.matchAll(/>([^<>]{0,12}(?:更多|全部|一覽|搜尋|檢索)[^<>]{0,12})</g)].map((m) => m[1].trim()));
  console.log('按鈕文字：' + JSON.stringify(btn.slice(0, 15)));
}
