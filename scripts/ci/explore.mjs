// 調查用：看幾個官方商品頁的原始結構，確認「語言、資訊、畫面」的資料放在哪裡。
// 只讀幾頁（約十次連線），結果印在執行紀錄裡。之後不需要時可以刪掉。
import { USER_AGENT } from '../lib/config.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  await sleep(600);
  try {
    const r = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/json;q=0.9,*/*;q=0.8', 'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8,ja;q=0.7' }, redirect: 'follow', signal: AbortSignal.timeout(25000) });
    const text = await r.text();
    return { status: r.status, url: r.url, text, type: r.headers.get('content-type') || '' };
  } catch (e) {
    return { status: 0, url, text: '', type: String(e && e.message) };
  }
}
const one = (s) => String(s).replace(/\s+/g, ' ').trim();
const strip = (s) => one(String(s).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]*>/g, ' '));
const P = (...a) => console.log(...a);
function around(html, needle, before, after, label) {
  const i = html.indexOf(needle);
  if (i < 0) return P(`  [${label || needle}] 找不到`);
  P(`  [${label || needle}] @${i}: ${one(html.slice(Math.max(0, i - before), i + after))}`);
}
function inventory(html) {
  P(`  長度 ${html.length}`);
  const metas = [...html.matchAll(/<meta\s+[^>]*>/gi)].map((m) => one(m[0])).filter((m) => /name="(search|description|twitter|keywords)|property="og:/i.test(m));
  P(`  meta（${metas.length}）：`);
  for (const m of metas.slice(0, 40)) P('    ' + m.slice(0, 260));
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
  P(`  script（${scripts.length}）：`);
  for (const s of scripts) {
    const body = one(s[2]);
    if (!body && !/src=/.test(s[1])) continue;
    P(`    <script${one(s[1]).slice(0, 120)}> len=${s[2].length} ${body.slice(0, 140)}`);
  }
  const ld = scripts.filter((s) => /ld\+json/i.test(s[1]));
  for (const s of ld) P('  JSON-LD：' + one(s[2]).slice(0, 2500));
}
function images(html) {
  const all = [...html.matchAll(/https?:\\?\/\\?\/[^"'\s)<>\\]+?\.(?:jpe?g|png|webp)(?:\?[^"'\s)<>\\]*)?/gi)].map((m) => m[0]);
  const uniq = [...new Set(all)];
  P(`  圖片網址 ${all.length} 個（不重複 ${uniq.length}）：`);
  for (const u of uniq.slice(0, 24)) P('    ' + u.slice(0, 200));
  const yt = [...new Set([...html.matchAll(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=)|ytimg\.com\/vi\/|youtu\.be\/)([A-Za-z0-9_-]{11})/g)].map((m) => m[1]))];
  P(`  YouTube 影片編號：${yt.join(', ') || '（無）'}`);
}

async function hk(id) {
  P(`\n════ 香港官方商品頁 ${id} ════`);
  const r = await get(`https://ec.nintendo.com/HK/zh/titles/${id}`);
  P(`  HTTP ${r.status} ${r.type} ${r.url}`);
  if (!r.text) return;
  const h = r.text;
  inventory(h);
  images(h);
  const first = h.indexOf('img-eshop.cdn.nintendo.net/i/');
  if (first >= 0) P('  第一張圖前後的原始碼：' + one(h.slice(Math.max(0, first - 500), first + 400)));
  const imgs = [...h.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/[0-9a-f]{64}\.jpg/g)];
  if (imgs.length > 2) {
    const k = imgs[2].index;
    P('  第三張圖前後的原始碼：' + one(h.slice(Math.max(0, k - 500), k + 300)));
  }
  for (const label of ['需要空間', '遊玩模式', '遊玩人數', '廠商', '類型', '對應語言', '發售', '發布', '配信', '體驗版', '運作驗證', 'Product description', '說明文為廠商提供', '年齡', '分級', 'IARC', 'HKD', '購買', 'amiibo', '追加內容', '關於對應功能']) around(h, label, 260, 420, label);
  const i = h.indexOf('需要空間');
  if (i >= 0) P('  資訊區（去掉標籤）：' + strip(h.slice(i - 200, i + 9000)).slice(0, 1500));
  const d = h.indexOf('Product description');
  if (d >= 0) P('  介紹區（去掉標籤，前 400 字）：' + strip(h.slice(d - 1200, d + 6000)).slice(0, 400));
  const body = strip(h.slice(h.indexOf('<body')));
  P('  整頁文字（前 1200 字）：' + body.slice(0, 1200));
}

async function jp(id) {
  P(`\n════ 日本商店商品頁 D${id} ════`);
  const r = await get(`https://store-jp.nintendo.com/item/software/D${id}`);
  P(`  HTTP ${r.status} ${r.type} ${r.url}`);
  if (!r.text) return;
  const h = r.text;
  inventory(h);
  images(h);
  for (const label of ['対応言語', 'ジャンル', 'メーカー', '配信日', '発売日', '必要な容量', 'プレイ人数', 'プレイモード', 'セーブデータお預かり', 'スクリーンショット', 'screenshot', 'productDetail', '紹介', '体験版']) around(h, label, 200, 380, label);
  const i = h.indexOf('対応言語');
  if (i >= 0) P('  資訊區（去掉標籤）：' + strip(h.slice(Math.max(0, i - 3000), i + 3000)).slice(0, 1500));
}

function keysDeep(o, depth, prefix = '') {
  if (!o || typeof o !== 'object' || depth < 0) return;
  for (const [k, v] of Object.entries(o)) {
    const t = Array.isArray(v) ? `array(${v.length})` : v === null ? 'null' : typeof v;
    const show = t === 'string' ? JSON.stringify(v.slice(0, 110)) : t === 'number' || t === 'boolean' ? String(v) : t;
    P(`    ${prefix}${k}: ${show}`);
    if (Array.isArray(v) && v.length && typeof v[0] === 'object') keysDeep(v[0], depth - 1, prefix + k + '[0].');
    else if (t === 'object') keysDeep(v, depth - 1, prefix + k + '.');
  }
}

async function us(slug) {
  P(`\n════ 美國官網商品頁 ${slug} ════`);
  const r = await get(`https://www.nintendo.com/us/store/products/${slug}/`);
  P(`  HTTP ${r.status} ${r.type} ${r.url}`);
  if (!r.text) return;
  const h = r.text;
  inventory(h);
  images(h);
  const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return P('  沒有 __NEXT_DATA__');
  try {
    const data = JSON.parse(m[1]);
    const pp = (data.props && data.props.pageProps) || {};
    P('  pageProps 的欄位：' + Object.keys(pp).join(', '));
    const cand = pp.linkedData || pp.product || (pp.initialApolloState && Object.values(pp.initialApolloState).find((v) => v && v.__typename === 'SimpleProduct')) || null;
    const apollo = pp.initialApolloState || pp.apolloState || null;
    if (apollo) {
      const types = {};
      for (const [k, v] of Object.entries(apollo)) {
        const t = (v && v.__typename) || k.split(':')[0];
        (types[t] ||= []).push(k);
      }
      P('  Apollo 物件種類：' + Object.entries(types).map(([t, ks]) => `${t}×${ks.length}`).join(', '));
      const prod = Object.values(apollo).find((v) => v && /Product/.test(String(v.__typename)) && (v.name || v.title) && (v.description || v.productGallery || v.softwarePublisher));
      if (prod) {
        P('  商品物件的欄位：');
        keysDeep(prod, 2);
      }
    }
    if (cand && !apollo) keysDeep(cand, 2);
  } catch (e) {
    P('  __NEXT_DATA__ 解析失敗：' + e.message);
  }
}

async function eu() {
  P('\n════ 歐洲官方清單（一筆的全部欄位）════');
  const r = await get('https://searching.nintendo-europe.com/en/select?q=' + encodeURIComponent('Fire Emblem Warriors: Three Hopes') + '&wt=json&rows=1&fq=' + encodeURIComponent('type:GAME AND nsuid_txt:*'));
  P(`  HTTP ${r.status} ${r.type}`);
  try {
    const d = JSON.parse(r.text).response.docs[0];
    for (const [k, v] of Object.entries(d)) P(`    ${k}: ${one(JSON.stringify(v)).slice(0, 260)}`);
  } catch (e) {
    P('  解析失敗：' + e.message + ' ' + r.text.slice(0, 200));
  }
}

await hk(70010000050752); // Switch 遊戲，有體驗版與影片
await hk(70010000095206); // Switch 2 遊戲
await hk(70010000138105); // 低價小品
await hk(70010000009161); // 沒有中文
await jp(70010000000026);
await jp(70010000092842);
await us('the-legend-of-zelda-breath-of-the-wild-switch');
await eu();
P('\n完成');
