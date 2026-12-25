#!/usr/bin/env node
// 檢查每個資料來源：連不連得上、回來的格式程式看不看得懂。只各抓一兩筆，不會產生資料檔。
// 用法：node scripts/probe.mjs
import { BASE, URLS, HOST_LIMITS, USER_AGENT } from './lib/config.mjs';
import { createHttp } from './lib/http.mjs';
import { parsePrices } from './lib/price.mjs';
import { parseEuDoc, parseJpListing, parseJpProduct, parseHkTitlePage, parseHkSoftwarePage, parseHkLegacy, resolveUsSlug, parseUsProduct, getRates } from './lib/sources.mjs';

const http = createHttp({ userAgent: USER_AGENT, hosts: HOST_LIMITS, retries: 1 });
const results = [];
const clip = (s, n = 500) => String(s || '').replace(/\s+/g, ' ').slice(0, n);
async function check(name, fn) {
  try {
    const r = await fn();
    results.push([r.ok ? 'OK ' : 'NG ', name, r.note]);
    console.log(`\n[${r.ok ? 'OK' : 'NG'}] ${name}\n     ${r.note}`);
    if (!r.ok && r.body) console.log('     回應開頭：' + clip(r.body));
  } catch (e) {
    results.push(['ERR', name, e.message]);
    console.log(`\n[ERR] ${name}\n     ${e.message}`);
  }
}
const page = async (url, parse, describe) => {
  const r = await http.get(url);
  if (!r.ok) return { ok: false, note: `HTTP ${r.status} ${r.error || ''}（${url}）`, body: r.text };
  const out = parse(r.text);
  const d = describe(out);
  return { ok: d.ok, note: `HTTP ${r.status}，${r.text.length.toLocaleString()} 字元，${d.note}`, body: d.ok ? '' : r.text, out };
};

console.log('User-Agent：' + USER_AGENT);

await check('匯率', async () => {
  const r = await getRates(http, ['USD', 'JPY', 'HKD', 'EUR', 'ZAR']);
  return { ok: !!r, note: r ? `${r.source} ${r.date} ${JSON.stringify(r.rates)}` : '三個來源都拿不到' };
});

for (const [cc, off, what] of [['TW', 50752, '香港／臺灣共用編號'], ['HK', 50752, ''], ['JP', 26, ''], ['US', 964, ''], ['MX', 964, '美洲共用編號'], ['GB', 691, ''], ['ZA', 691, '歐洲共用編號']]) {
  await check(`價格介面 ${cc} ${what}`, async () => {
    const r = await http.getJson(`${URLS.price}?country=${cc}&lang=en&ids=${BASE + off},${BASE + off + 1},${BASE + 3207}`);
    if (!r.ok) return { ok: false, note: `HTTP ${r.status}`, body: r.text };
    const p = parsePrices(r.json);
    return { ok: p.length > 0, note: `認得 ${p.length} 筆：${JSON.stringify(p.slice(0, 2))}`, body: r.text };
  });
}

await check('歐洲清單', async () => {
  const url = `${URLS.euSolr}?q=*&wt=json&rows=3&start=0&sort=${encodeURIComponent('fs_id asc')}&fq=${encodeURIComponent('type:GAME AND nsuid_txt:*')}&fl=${encodeURIComponent('title,nsuid_txt,product_code_txt,playable_on_txt,language_availability,image_url_sq_s')}`;
  const r = await http.getJson(url);
  if (!r.ok || !r.json.response) return { ok: false, note: `HTTP ${r.status}`, body: r.text };
  const recs = r.json.response.docs.map(parseEuDoc).filter(Boolean);
  return { ok: recs.length > 0, note: `共 ${r.json.response.numFound} 款；範例 ${JSON.stringify(recs[0])}`, body: r.text };
});

let jpFirst = null;
await check('日本商店：特價清單第 1 頁', async () => {
  const r = await page(URLS.jpList(1, true), parseJpListing, (o) => ({ ok: o.items.length > 0, note: `${o.items.length} 款，總頁數 ${o.totalPages || '未知'}；第一款 ${JSON.stringify(o.items[0] || null)}` }));
  if (r.out && r.out.items[0]) jpFirst = r.out.items[0];
  return r;
});
await check('日本商店：全部清單第 2 頁', () => page(URLS.jpList(2, false), parseJpListing, (o) => ({ ok: o.items.length > 0, note: `${o.items.length} 款；第一款 ${JSON.stringify(o.items[0] || null)}` })));
await check('日本商店：商品頁', () => page(URLS.jpItem(BASE + (jpFirst ? jpFirst.off : 102604)), parseJpProduct, (o) => ({ ok: !!o, note: JSON.stringify(o) })));

// 香港／臺灣：官方商品頁、官網軟體頁、官網舊版清單。（store.nintendo.com.hk 對 GitHub 的主機有防機器人檢查，不使用。）
await check('香港／臺灣：官方商品頁', () => page(URLS.hkTitle(BASE + 50752), parseHkTitlePage, (o) => ({ ok: !!o, note: JSON.stringify(o) })));
await check('香港／臺灣：商品頁的詳細資料（語言、資訊、畫面）', () =>
  page(URLS.hkTitle(BASE + 50752), parseHkTitlePage, (o) => {
    const i = (o && o.info) || {};
    return {
      ok: !!(i.L && i.L.length && i.s && i.s.length && i.g && i.rd && i.pl),
      note: `語言 ${(i.L || []).length} 種、截圖 ${(i.s || []).length} 張、影片 ${(i.v || []).length} 部、類型 ${(i.g || []).join('/') || '?'}、發售日 ${i.rd || '?'}、人數 ${i.pl || '?'}、容量 ${i.sz || '?'}`,
    };
  }));
await check('香港官網：軟體頁', () => page(URLS.hkSoftware, parseHkSoftwarePage, (o) => ({ ok: o.length > 0, note: `${o.length} 款；第一款 ${JSON.stringify(o[0] || null)}` })));
for (const u of URLS.hkLegacy) {
  await check('香港／臺灣官網：舊版清單 ' + u.split('/')[3], () => page(u, parseHkLegacy, (o) => ({ ok: o.length > 0, note: `${o.length} 款；第一款 ${JSON.stringify(o[0] || null)}` })));
}

let slug = '';
await check('美區：商品編號 → 商品網址', async () => {
  const first = await http.get(URLS.usTitle(BASE + 964), { redirect: 'manual' });
  const r = await resolveUsSlug(http, BASE + 964);
  slug = r.slug;
  return { ok: !!r.slug, note: `第一步 HTTP ${first.status}，Location=${first.headers.get('location') || '（無）'}；解析結果 slug=${r.slug || '（無）'}`, body: first.text };
});
await check('美區：商品頁', () => page(URLS.usProduct(slug || 'minecraft-switch'), parseUsProduct, (o) => ({ ok: !!o, note: JSON.stringify(o) })));

console.log('\n──── 總結 ────');
for (const [s, n, note] of results) console.log(`${s} ${n}${s === 'OK ' ? '' : '  →  ' + clip(note, 120)}`);
console.log('\n連線統計：' + JSON.stringify(http.stats));
