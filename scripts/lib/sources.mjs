// 各地區「遊戲名稱與圖片」的來源。價格一律來自 price.mjs，這裡只負責認出每個商品編號是哪款遊戲。
import { URLS, BASE } from './config.mjs';
import { euInfo, hkInfo, jpInfo, jpSpecRows, jpSpecText } from './info.mjs';

const ID_RE = /^7001\d{10}$/;

export function decodeEntities(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&(?:nbsp|ensp|emsp|thinsp);/g, ' ')
    .replace(/&amp;/g, '&');
}
const stripTags = (s) => decodeEntities(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

function metaContent(html, prop) {
  const re1 = new RegExp(`<meta[^>]*(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decodeEntities(m[1]).trim() : '';
}

function jsonLdObjects(html) {
  const out = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    try {
      const j = JSON.parse(m[1]);
      const list = Array.isArray(j) ? j : j['@graph'] ? j['@graph'] : [j];
      for (const o of list) if (o && typeof o === 'object') out.push(o);
    } catch {
      /* 壞掉的區塊就跳過 */
    }
  }
  return out;
}
const isProduct = (o) => [].concat(o['@type'] || []).some((t) => /Product|VideoGame/i.test(String(t)));

// ───────────────────────── 歐洲：官方搜尋介面（一次給齊名稱、編號、語言、圖片） ─────────────────────────

const EU_FL =
  'title,nsuid_txt,product_code_txt,playable_on_txt,language_availability,image_url_sq_s,image_url_h2x1_s,url,dates_released_dts,' +
  // 以下是「資訊」「語言」分頁用的欄位
  'publisher,developer,pretty_game_categories_txt,players_from,players_to,pretty_agerating_s,datasize_readable_txt,' +
  'play_mode_tv_mode_b,play_mode_tabletop_mode_b,play_mode_handheld_mode_b,cloud_saves_b,demo_availability,amiibo_b,excerpt,application_id_s';

export function parseEuDoc(d) {
  const ns = (d.nsuid_txt || []).map(String).filter((x) => ID_RE.test(x));
  if (!ns.length || !d.title) return null;
  const plats = (d.playable_on_txt || []).map((x) => String(x).toUpperCase());
  const langs = String((d.language_availability || [''])[0] || '').toLowerCase();
  let img = String(d.image_url_sq_s || d.image_url_h2x1_s || '');
  if (img.startsWith('//')) img = 'https:' + img;
  return {
    off: Number(ns[0]) - BASE,
    name: String(d.title).trim(),
    img,
    plat: plats.includes('BEE') && !plats.includes('HAC') ? 2 : 1,
    zh: langs ? (/chinese/.test(langs) ? 1 : 0) : -1, // 1 有中文、0 沒有、-1 沒資料
    code: String((d.product_code_txt || [''])[0] || ''),
    info: euInfo(d),
  };
}

export async function fetchEuCatalog(http, log = () => {}) {
  const recs = new Map();
  const rows = 1000;
  let start = 0;
  let total = Infinity;
  while (start < total) {
    const url =
      `${URLS.euSolr}?q=*&wt=json&rows=${rows}&start=${start}` +
      `&sort=${encodeURIComponent('fs_id asc')}` +
      `&fq=${encodeURIComponent('type:GAME AND nsuid_txt:*')}` +
      `&fl=${encodeURIComponent(EU_FL)}`;
    const r = await http.getJson(url);
    const resp = r.json && r.json.response;
    if (!r.ok || !resp || !Array.isArray(resp.docs)) {
      return { recs, ok: false, error: `歐洲清單第 ${start} 筆起讀取失敗（HTTP ${r.status}）` };
    }
    total = Number(resp.numFound) || 0;
    for (const d of resp.docs) {
      const rec = parseEuDoc(d);
      if (rec && !recs.has(rec.off)) recs.set(rec.off, rec);
    }
    if (!resp.docs.length) break;
    start += rows;
  }
  log(`歐洲清單：${recs.size} 款`);
  return { recs, ok: recs.size > 0 };
}

// ───────────────────────── 日本：My Nintendo Store 的「セール中」清單頁 ─────────────────────────

function jpProduct(p) {
  const id = String(p.id || p.variationMasterId || '').replace(/^D/, '');
  if (!ID_RE.test(id) || !p.name) return null;
  const iu = p.imageUrl;
  let img = '';
  if (typeof iu === 'string') img = iu;
  else if (iu && typeof iu === 'object') img = iu.squareHeroBanner || iu.heroBanner || Object.values(iu).find((v) => typeof v === 'string') || '';
  return { off: Number(id) - BASE, name: String(p.name).trim(), img: String(img).split('?')[0], plat: p.productClassCode === 'BEE' ? 2 : 1 };
}

// 美國商店的暢銷榜：頁面裡附的資料照名次排，回傳商品編號（沒有編號的是實體商品，跳過）
export function parseUsBest(html) {
  const m = html.match(/<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/);
  try {
    const list = JSON.parse(m[1]).props.pageProps.page.content.merchandisedGrid;
    return [...new Set(list.map((x) => String((x && x.nsuid) || '')).filter((x) => /^7001\d{10}$/.test(x)).map((x) => Number(x) - BASE))];
  } catch {
    return [];
  }
}

export function parseJpListing(html) {
  const items = [];
  let totalPages = 0;
  const m = html.match(/<script[^>]*id=["']mobify-data["'][^>]*>([\s\S]*?)<\/script>/);
  if (m) {
    try {
      const j = JSON.parse(m[1]);
      const qs = (j.__PRELOADED_STATE__ && j.__PRELOADED_STATE__.__reactQuery && j.__PRELOADED_STATE__.__reactQuery.queries) || [];
      for (const q of qs) {
        const d = q && q.state && q.state.data;
        if (!d || !Array.isArray(d.resultProducts)) continue;
        for (const p of d.resultProducts) {
          const it = jpProduct(p);
          if (it) items.push(it);
        }
        const pi = d.pagingInfo || {};
        totalPages = Number(pi.totalPages || pi.pageCount || pi.lastPage || pi.maxPage || 0) || 0;
      }
    } catch {
      /* 解析失敗就改用下面的備援方式 */
    }
  }
  if (!items.length) {
    // 備援：直接從畫面上的商品卡片抓（連結含編號、圖片 alt 是名稱）
    const re = /<a[^>]*href=["']\/item\/software\/D(7001\d{10})["'][^>]*>([\s\S]*?)<\/a>/g;
    let a;
    while ((a = re.exec(html))) {
      const alt = a[2].match(/<img[^>]*alt=["']([^"']+)["']/);
      const src = a[2].match(/<img[^>]*src=["']([^"'?]+\/products\/D\d+\/[A-Za-z]+\/[0-9a-f]+\.[a-z]+)/);
      if (alt) items.push({ off: Number(a[1]) - BASE, name: decodeEntities(alt[1]).trim(), img: src ? src[1] : '', plat: /Switch\s*2/i.test(alt[1]) ? 2 : 1 });
    }
  }
  const seen = new Set();
  return { items: items.filter((it) => !seen.has(it.off) && seen.add(it.off)), totalPages };
}

export function parseJpProduct(html) {
  const o = jsonLdObjects(html).find(isProduct);
  const name = (o && o.name) || metaContent(html, 'og:title');
  if (!name) return null;
  const image = o && o.image ? [].concat(o.image)[0] : metaContent(html, 'og:image');
  const gp = o && o.gamePlatform ? [].concat(o.gamePlatform).join(' ') : '';
  const i = html.indexOf('対応言語');
  const langs = i >= 0 ? stripTags(html.slice(i, i + 1500)).slice(0, 220) : '';
  const rows = jpSpecRows(html);
  const info = jpInfo(html, rows);
  // 主機：結構化資料沒有時，看規格表的「対象本体」
  const target = gp || jpSpecText(rows, '対象本体');
  return {
    name: String(name).trim(),
    img: String(image || '').split('?')[0],
    plat: /Switch\s*2/i.test(target) && !/Switch(?!\s*2)/i.test(target.replace(/Switch\s*2/gi, '')) ? 2 : 1,
    // 規格表的語言清單讀得到時以它為準
    zh: info.L && info.L.length ? (info.L.some((c) => /^zh/.test(c)) ? 1 : 0) : langs ? (/中国語|繁体字|簡体字/.test(langs) ? 1 : 0) : -1,
    info,
  };
}

// ───────────────────────── 香港：官方網路商店的清單頁（臺灣與香港共用商品編號） ─────────────────────────

export function parseHkListing(html) {
  const items = [];
  const parts = html.split(/<li[^>]*class=["'][^"']*\bproduct-item\b[^"']*["']/).slice(1);
  for (const part of parts) {
    const block = part.split(/<\/li>/)[0];
    const idm = block.match(/(?:ec\.nintendo\.com\/HK\/zh\/titles\/|store\.nintendo\.com\.hk\/)(7001\d{10})/);
    if (!idm) continue;
    let name = '';
    const linkTag = block.match(/<a[^>]*\bproduct-item-link\b[^>]*>/);
    const t = linkTag && linkTag[0].match(/title=["']([^"']*)["']/);
    if (t) name = decodeEntities(t[1]).trim();
    if (!name) {
      const a = block.match(/<a[^>]*\bproduct-item-link\b[^>]*>([\s\S]*?)<\/a>/);
      if (a) name = stripTags(a[1]);
    }
    if (!name) continue;
    const im = block.match(/<img[^>]*?(?:data-src|src)=["']([^"']+\/media\/catalog\/product[^"']+)["']/) || block.match(/<img[^>]*?src=["'](https:[^"']+)["']/);
    const plat = /Nintendo Switch\s*2/i.test(name) || /label_platform[^>]*(switch-?2|ns2|bee)/i.test(block) ? 2 : 1;
    items.push({ off: Number(idm[1]) - BASE, name, img: im ? decodeEntities(im[1]).split('?')[0] : '', plat });
  }
  const seen = new Set();
  return { items: items.filter((it) => !seen.has(it.off) && seen.add(it.off)) };
}

export function parseHkProduct(html) {
  const o = jsonLdObjects(html).find(isProduct);
  let name = (o && o.name) || metaContent(html, 'og:title');
  if (!name) {
    const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    name = t ? stripTags(t[1]).split('|')[0] : '';
  }
  if (!name) return null;
  const image = o && o.image ? [].concat(o.image)[0] : metaContent(html, 'og:image');
  const i = html.search(/對應語言|支援語言/);
  const langs = i >= 0 ? stripTags(html.slice(i, i + 1500)).slice(0, 220) : '';
  return {
    name: String(name).trim(),
    img: String(image || '').split('?')[0],
    plat: /Nintendo Switch\s*2/i.test(name) ? 2 : 1,
    zh: langs ? (/中文|繁體|簡體/.test(langs.replace(/^(對應語言|支援語言)/, '')) ? 1 : 0) : -1,
  };
}

// ───────────────────────── 美洲：沒有免金鑰的清單，改從「商品編號 → 商品網址」反查名稱 ─────────────────────────

// 香港／臺灣共用編號的官方商品頁（ec.nintendo.com/HK/zh/titles/編號）：名稱、圖片、平台、對應語言都在頁面裡
export function parseHkTitlePage(html) {
  const ld = jsonLdObjects(html).find(isProduct);
  // 只認頁面裡明確標示的商品名稱；「找不到頁面」之類的頁面沒有這個欄位
  const name = String(metaContent(html, 'search.name') || (ld && ld.name) || '').replace(/\s+/g, ' ').trim();
  if (!name) return null;
  const image = metaContent(html, 'search.thumbnail') || (ld && ld.image ? [].concat(ld.image)[0] : '') || metaContent(html, 'og:image');
  const code = metaContent(html, 'search.platform').toUpperCase();
  const i = html.indexOf('對應語言');
  const langs = i >= 0 ? stripTags(html.slice(i + 4, i + 3000)).slice(0, 240) : '';
  const img = String(image || '').split('?')[0];
  const plat = code === 'BEE' || /Nintendo Switch\s*2/i.test(String((ld && ld.gamePlatform) || '')) ? 2 : 1;
  // 一句話簡介放在 <meta name="description">，內容可能含單引號，所以只認雙引號包起來的寫法
  const tag = html.match(/<meta[^>]*name="description"[^>]*content="([^"]*)"/i);
  const info = hkInfo(html, { ld, hero: img, plat, tagline: tag ? decodeEntities(tag[1]) : '', publisher: metaContent(html, 'search.publisher') });
  // 語言清單讀得到時，以清單為準判斷有沒有中文
  const zh = info.L && info.L.length ? (info.L.some((c) => /^zh/.test(c)) ? 1 : 0) : langs ? (/中文/.test(langs) ? 1 : 0) : -1;
  return { name, img, plat, zh, info };
}

// 香港官網的軟體頁：最近與即將發售的遊戲（每格有編號、名稱、圖片、主機、是否對應中文）
export function parseHkSoftwarePage(html) {
  const out = new Map();
  const re = /<a href="https:\/\/ec\.nintendo\.com\/HK\/zh\/titles\/(7001\d{10})"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const body = m[2];
    const nm = body.match(/softUnit__name[^>]*>([^<]*)</);
    const name = nm ? decodeEntities(nm[1]).replace(/\s+/g, ' ').trim() : '';
    if (!name) continue;
    const im = body.match(/background-image:\s*url\(([^)]+)\)/);
    const hw = body.match(/softUnit__hardware[^>]*>([^<]*)</);
    out.set(Number(m[1]) - BASE, {
      off: Number(m[1]) - BASE,
      name,
      img: im ? decodeEntities(im[1]).replace(/^['"]|['"]$/g, '').split('?')[0] : '',
      plat: hw && /Switch\s*2/i.test(hw[1]) ? 2 : 1,
      zh: /support_cn|對應中文/.test(body) ? 1 : -1,
    });
  }
  return [...out.values()];
}

// 香港／臺灣官網的舊版軟體清單（JSON，只收到 2022 年）：拿來認較早期的中文遊戲
// imgBase：這份清單的圖片放在哪個資料夾（清單裡只寫檔名）
export function parseHkLegacy(text, imgBase = '') {
  let arr;
  try {
    arr = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const e of arr) {
    if (!e) continue;
    const m = String(e.link || '').match(/(?:store\.nintendo\.com\.hk|ec\.nintendo\.com\/(?:HK|TW)\/zh\/titles)\/(7001\d{10})(?!\d)/);
    const name = String(e.title || '').replace(/\s+/g, ' ').trim();
    if (!m || !name) continue;
    const lang = String(e.lang || '').toUpperCase();
    // 舊清單附的宣傳圖（檔名）。尺寸很大，只在官方商品頁拿不到圖時才當備用縮圖。
    const file = String(e.thumb_img_tw || e.thumb_img || '').trim();
    const thumb = /^https:\/\/[^\s"'<>]+\.(?:jpe?g|png|webp)$/i.test(file) ? file : imgBase && /^[\w.\-]+\.(?:jpe?g|png|webp)$/i.test(file) ? imgBase + file : '';
    out.push({ off: Number(m[1]) - BASE, name, img: '', thumb, plat: 1, zh: lang ? (lang.includes('CN') ? 1 : 0) : -1 });
  }
  return out;
}

export function slugFromText(s) {
  const m = String(s || '').match(/\/us\/store\/products\/([a-z0-9-]+)/i);
  return m ? m[1].toLowerCase() : '';
}

const SMALL = new Set(['of', 'the', 'and', 'a', 'an', 'in', 'on', 'to', 'for', 'vs', 'at', 'by']);
export function nameFromSlug(slug) {
  let s = String(slug || '');
  let plat = 1;
  if (/-switch-2$/.test(s)) {
    plat = 2;
    s = s.replace(/-switch-2$/, '');
  } else s = s.replace(/-switch$/, '');
  const words = s.split('-').filter(Boolean);
  const name = words.map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  return { name, plat };
}

// 順著官方的轉址找到商品頁網址，回傳網址代稱（slug）；找不到回傳 ''
export async function resolveUsSlug(http, id) {
  let url = URLS.usTitle(id);
  for (let hop = 0; hop < 4; hop++) {
    const r = await http.get(url, { redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) {
      const loc = r.headers.get('location') || '';
      const slug = slugFromText(loc);
      if (slug) return { slug, status: r.status };
      let next;
      try {
        next = new URL(loc, url);
      } catch {
        return { slug: '', status: r.status };
      }
      if (!/(^|\.)nintendo\.com$/.test(next.hostname)) return { slug: '', status: r.status };
      url = next.href;
      continue;
    }
    if (r.status === 200) {
      const canon = r.text.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i);
      const slug = slugFromText(canon ? canon[1] : metaContent(r.text, 'og:url'));
      return { slug, status: 200 };
    }
    return { slug: '', status: r.status };
  }
  return { slug: '', status: -1 };
}

export function parseUsProduct(html) {
  const o = jsonLdObjects(html).find(isProduct);
  const ogt = metaContent(html, 'og:title');
  // 頁面上的結構化資料最準；沒有的話退而用分享用的標題與圖片（標題要去掉後面的「for Nintendo Switch - Nintendo Official Site」）
  const m = ogt.match(/^(.+?)\s+for\s+Nintendo Switch(?:\s*2)?\b/i);
  const name = String((o && o.name) || (m && m[1]) || '').trim();
  if (!name) return null;
  const image = (o && o.image ? [].concat(o.image)[0] : '') || metaContent(html, 'og:image');
  return { name, img: String(image || '').split('?')[0], plat: /for Nintendo Switch\s*2/i.test(ogt) ? 2 : /for Nintendo Switch/i.test(ogt) ? 1 : 0 };
}

// ───────────────────────── 匯率（換算成新台幣） ─────────────────────────

export async function getRates(http, wanted) {
  for (const url of URLS.rates) {
    const r = await http.getJson(url);
    if (!r.ok || !r.json) continue;
    const src = r.json.twd || r.json.rates; // 兩種來源格式都是「1 新台幣 = 多少外幣」
    if (!src) continue;
    const out = { TWD: 1 };
    for (const [k, v] of Object.entries(src)) if (Number(v) > 0) out[k.toUpperCase()] = 1 / Number(v);
    if (wanted.every((c) => out[c] > 0)) {
      const rates = {};
      for (const c of wanted) rates[c] = Number(out[c].toPrecision(6));
      return { rates, date: String(r.json.date || r.json.time_last_update_utc || '').slice(0, 16), source: new URL(url).host };
    }
  }
  return null;
}
