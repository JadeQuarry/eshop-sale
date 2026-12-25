#!/usr/bin/env node
// 主程式：抓各區遊戲清單與價格 → 換算新台幣 → 跨區配對 → 累積歷史低價 → 輸出 app 要讀的資料檔。
// 用法：node scripts/fetch.mjs      （GitHub Actions 每天會自動執行）
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BASE, COUNTRIES, FAMILY_REF, FAMILIES, countriesOf, URLS, HOST_LIMITS, LIMITS, USER_AGENT } from './lib/config.mjs';
import { createHttp, pool } from './lib/http.mjs';
import { priceMany, isSale, effPrice, range } from './lib/price.mjs';
import {
  fetchEuCatalog, parseJpListing, parseJpProduct, parseHkListing, parseHkProduct,
  resolveUsSlug, nameFromSlug, parseUsProduct, getRates,
} from './lib/sources.mjs';
import { buildGroups, makeAliasIndex, zhLevel, shardOf, hasHan, norm, splitEdition } from './lib/match.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}
async function writeJson(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data));
}
const dayOf = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);

// 圖片網址很長，存檔時把固定的開頭換成一個字母，app 讀取時再還原
const IMG_PREFIX = [
  ['e', 'https://www.nintendo.com/eu/media/images/'],
  ['j', 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/'],
  ['h', 'https://store.nintendo.com.hk/media/catalog/product/'],
];
export function packImg(url) {
  let u = String(url || '');
  if (!u) return '';
  u = u.replace('store-jp.nintendo.com/on/demandware.static', 'store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static');
  const us = u.match(/^https:\/\/assets\.nintendo\.com\/image\/upload\/(?:[^/]+\/)*?((?:store|ncom)\/.+)$/);
  if (us) return 'u:' + us[1];
  for (const [k, p] of IMG_PREFIX) if (u.startsWith(p)) return k + ':' + u.slice(p.length);
  return u;
}

// 依序翻頁抓清單：fetchPage(p) 回傳 { ok, items, totalPages }；沒有新東西就停
async function crawlPages(fetchPage, maxPages, onItems, startPage = 1) {
  const seen = new Set();
  let pages = 0;
  let last = startPage + maxPages - 1;
  for (let p = startPage; p <= last; p += 2) {
    const batch = [p, p + 1].filter((x) => x <= last);
    const results = await Promise.all(batch.map(fetchPage));
    let stop = false;
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (!r.ok) return { pages, blocked: pages === 0 && i === 0, status: r.status, ended: false };
      pages++;
      if (r.totalPages) last = Math.min(last, r.totalPages);
      const fresh = r.items.filter((it) => !seen.has(it.off));
      for (const it of fresh) seen.add(it.off);
      onItems(fresh);
      if (!fresh.length || (r.totalPages && batch[i] >= r.totalPages)) stop = true; // 空頁、最後一頁，或超過最後一頁後重複給同一頁
    }
    if (stop) return { pages, blocked: false, count: seen.size, ended: true };
  }
  return { pages, blocked: false, count: seen.size, ended: false };
}

export async function run({ http, stateDir, outDir, aliases = {}, now = new Date(), log = console.log, env = process.env } = {}) {
  const lim = (k) => (env[k] !== undefined && env[k] !== '' && !Number.isNaN(Number(env[k])) ? Number(env[k]) : LIMITS[k]);
  const nowSec = Math.floor(now.getTime() / 1000);
  const today = now.toISOString().slice(0, 10);
  const dayNum = Math.floor(now.getTime() / 86400000);
  const status = { sources: {}, warnings: [] };
  const warn = (m) => {
    status.warnings.push(m);
    log('⚠ ' + m);
  };
  const S = (f) => path.join(stateDir, f);

  // ── 讀取上次留下的狀態 ──
  const meta = await readJson(S('meta.json'), {});
  const idsState = await readJson(S('ids.json'), {});
  const names = {};
  for (const fam of ['us', 'hk', 'jp']) names[fam] = await readJson(S(`names-${fam}.json`), {});
  const usMiss = await readJson(S('us-miss.json'), {});
  if (!meta.since) meta.since = today;

  // ── 1. 匯率 ──
  const curs = [...new Set(COUNTRIES.map((c) => c.cur))];
  const rr = await getRates(http, curs);
  if (rr) {
    meta.rates = rr.rates;
    meta.ratesDate = rr.date || today;
    status.sources.rates = { ok: true, from: rr.source };
  } else if (meta.rates) {
    warn('匯率來源暫時連不上，沿用上次的匯率');
    status.sources.rates = { ok: false };
  } else throw new Error('拿不到匯率，而且沒有上次的匯率可用');
  const rates = meta.rates;

  // ── 2. 歐洲清單（名稱、編號、語言、圖片一次到位）──
  const eu = await fetchEuCatalog(http, log);
  if (!eu.ok) throw new Error(eu.error || '歐洲清單讀取失敗');
  status.sources.eu = { ok: true, n: eu.recs.size };

  // ── 3. 美洲／香港／日本：用價格介面掃出有效的商品編號 ──
  const famOffs = { eu: [...eu.recs.keys()] };
  const prices = {};
  for (const fam of ['us', 'hk', 'jp']) {
    const ref = FAMILY_REF[fam];
    const st = idsState[fam] || { ids: [], fullScan: '' };
    const known = new Set(st.ids);
    const maxKnown = st.ids.reduce((a, b) => (b > a ? b : a), 0);
    const full = !st.ids.length || !st.fullScan || dayOf(today) - dayOf(st.fullScan) >= lim('FULL_SCAN_DAYS') || env.FULL_SCAN === '1';
    let upto = full ? Math.max(lim('SCAN_MAX_OFFSET'), maxKnown + lim('FRONTIER_AHEAD')) : maxKnown + lim('FRONTIER_AHEAD');
    const offs = full ? range(0, upto) : [...new Set([...st.ids, ...range(maxKnown - lim('FRONTIER_BACK'), upto)])];
    log(`${ref}：${full ? '完整掃描' : '日常更新'}，查 ${offs.length} 個編號`);
    const res = await priceMany(http, ref, offs);
    const map = res.map;
    let { failed, total } = res;
    const failedOffs = res.failedOffs;
    for (let i = 0; i < 8; i++) {
      let tail = 0;
      for (const o of map.keys()) if (o >= upto - 500) tail++;
      if (!tail) break; // 最後 500 個編號都是空的，代表已經掃到頭
      const r2 = await priceMany(http, ref, range(upto, upto + lim('FRONTIER_AHEAD')));
      upto += lim('FRONTIER_AHEAD');
      for (const [k, v] of r2.map) map.set(k, v);
      failed += r2.failed;
      total += r2.total;
      failedOffs.push(...r2.failedOffs);
    }
    if (res.unsupported || (total && failed / total > 0.05)) {
      throw new Error(`${ref} 的價格有 ${failed}/${total} 批查詢失敗。為避免放上不完整的資料，這次不更新。`);
    }
    const valid = new Set(map.keys());
    for (const o of failedOffs) if (known.has(o)) valid.add(o);
    idsState[fam] = { ids: [...valid].sort((a, b) => a - b), fullScan: full ? today : st.fullScan };
    famOffs[fam] = idsState[fam].ids;
    prices[ref] = map;
    status.sources['ids-' + fam] = { ok: true, n: valid.size, full };
    log(`${ref}：有效商品 ${valid.size} 個`);
  }

  // ── 4. 其餘各國的價格 ──
  const tasks = [];
  for (const fam of FAMILIES) for (const cc of countriesOf(fam)) if (!prices[cc]) tasks.push({ fam, cc });
  let ccFailed = 0;
  await pool(tasks, 4, async ({ fam, cc }) => {
    const r = await priceMany(http, cc, famOffs[fam]);
    if (r.unsupported || (r.total && r.failed / r.total > 0.05)) {
      warn(`${cc} 的價格查詢失敗（${r.failed}/${r.total} 批），這次先不顯示這個地區`);
      prices[cc] = null;
      ccFailed++;
      return;
    }
    prices[cc] = r.map;
    log(`${cc}：${r.map.size} 筆價格`);
  });
  if (ccFailed > COUNTRIES.length / 3) throw new Error(`有 ${ccFailed} 個地區的價格查詢失敗，這次不更新。`);

  // ── 5. 名稱與圖片（美洲／香港／日本）──
  const saleOffs = {};
  for (const fam of ['us', 'hk', 'jp']) {
    const s = new Set();
    for (const cc of countriesOf(fam)) {
      const m = prices[cc];
      if (m) for (const [o, p] of m) if (isSale(p, nowSec)) s.add(o);
    }
    saleOffs[fam] = s;
  }
  const setName = (fam, it) => {
    const old = names[fam][it.off];
    names[fam][it.off] = [it.name, it.img || (old && old[1]) || '', it.plat || (old && old[2]) || 1, it.zh !== undefined ? it.zh : old ? old[3] : -1];
  };

  // 5a. 香港（台灣共用）：翻官方商店的清單頁
  {
    let pages = 0;
    let blocked = false;
    let st = 0;
    for (const listUrl of URLS.hkLists) {
      const r = await crawlPages(
        async (p) => {
          const res = await http.get(listUrl(p));
          return res.ok ? { ok: true, ...parseHkListing(res.text) } : { ok: false, status: res.status };
        },
        lim('HK_LIST_MAX_PAGES'),
        (items) => items.forEach((it) => setName('hk', it)),
      );
      pages += r.pages;
      if (r.blocked) {
        blocked = true;
        st = r.status;
        break;
      }
    }
    const missing = [...saleOffs.hk].filter((o) => !names.hk[o]);
    let looked = 0;
    if (!blocked) {
      await pool(missing.slice(0, lim('ITEM_LOOKUPS')), 2, async (o) => {
        const res = await http.get(URLS.hkItem(BASE + o));
        const it = res.ok ? parseHkProduct(res.text) : null;
        if (it) {
          setName('hk', { off: o, ...it });
          looked++;
        }
      });
    } else warn(`香港商店的清單頁讀不到（HTTP ${st}），香港與台灣這次只會顯示先前已認得的遊戲`);
    status.sources.hk = { ok: !blocked, pages, known: Object.keys(names.hk).length, missing: [...saleOffs.hk].filter((o) => !names.hk[o]).length, looked };
  }

  // 5b. 日本：缺得多時翻「セール中」清單，其餘逐一查商品頁
  {
    let missing = [...saleOffs.jp].filter((o) => !names.jp[o]);
    let pages = 0;
    let blocked = false;
    let st = 0;
    const jpPage = (sale) => async (p) => {
      const res = await http.get(URLS.jpList(p, sale));
      return res.ok ? { ok: true, ...parseJpListing(res.text) } : { ok: false, status: res.status };
    };
    const keep = (items) => items.forEach((it) => setName('jp', it));
    if (missing.length >= lim('JP_LIST_MIN_MISSING') || env.JP_LIST === '1') {
      const r = await crawlPages(jpPage(true), lim('JP_LIST_MAX_PAGES'), keep);
      pages = r.pages;
      blocked = r.blocked;
      st = r.status;
    }
    if (!blocked && lim('JP_CATALOG_PAGES') > 0) {
      // 全部遊戲的清單太長（上千頁），每次只接著翻一段，翻到底再從頭來
      const start = meta.jpCursor > 0 ? meta.jpCursor : 1;
      const r = await crawlPages(jpPage(false), lim('JP_CATALOG_PAGES'), keep, start);
      pages += r.pages;
      if (r.blocked) {
        blocked = true;
        st = r.status;
      } else meta.jpCursor = r.ended ? 1 : start + r.pages;
    }
    missing = [...saleOffs.jp].filter((o) => !names.jp[o]);
    let looked = 0;
    if (!blocked) {
      await pool(missing.slice(0, lim('ITEM_LOOKUPS')), 2, async (o) => {
        const res = await http.get(URLS.jpItem(BASE + o));
        const it = res.ok ? parseJpProduct(res.text) : null;
        if (it) {
          setName('jp', { off: o, ...it });
          looked++;
        }
      });
    } else warn(`日本商店的清單頁讀不到（HTTP ${st}），日本這次只會顯示先前已認得的遊戲`);
    status.sources.jp = { ok: !blocked, pages, known: Object.keys(names.jp).length, missing: [...saleOffs.jp].filter((o) => !names.jp[o]).length, looked };
  }

  // 5c. 美洲：順著官方轉址，從商品網址反推名稱；對不到歐版的再讀商品頁補正式名稱與圖片
  {
    const nm = names.us;
    // 特價中的優先查，其餘有效商品排後面，每次查到上限為止（幾次之後就會全部認得）
    const todo = (o) => !nm[o] && !(usMiss[o] && dayNum - usMiss[o] < 14);
    const cand = [...[...saleOffs.us].filter(todo), ...famOffs.us.filter((o) => !saleOffs.us.has(o) && todo(o))].slice(0, lim('US_RESOLVE'));
    let ok = 0;
    let fails = 0;
    let blocked = false;
    let lastStatus = 0;
    await pool(cand, 6, async (o) => {
      if (blocked) return;
      const r = await resolveUsSlug(http, BASE + o);
      if (r.slug) {
        const n = nameFromSlug(r.slug);
        nm[o] = [n.name, '', n.plat, -1, r.slug, 0];
        ok++;
      } else {
        fails++;
        lastStatus = r.status;
        if (r.status === 404 || r.status === 200 || (r.status >= 300 && r.status < 400)) usMiss[o] = dayNum;
        if (ok === 0 && fails >= 25) blocked = true;
      }
    });
    if (blocked) warn(`美區的商品網址查不到（HTTP ${lastStatus}），美洲各國這次只會顯示先前已認得的遊戲`);
    const aliasIdx = makeAliasIndex(aliases);
    const euKeys = new Set();
    for (const r of eu.recs.values()) {
      euKeys.add(norm(r.name));
      euKeys.add(norm(r.name, { and: false }));
    }
    const linked = (name) => euKeys.has(norm(name)) || euKeys.has(norm(name, { and: false })) || aliasIdx.has(norm(splitEdition(name).base));
    const needPage = [...saleOffs.us].filter((o) => nm[o] && nm[o][4] && !nm[o][5] && !linked(nm[o][0])).slice(0, blocked ? 0 : lim('US_PAGE_LOOKUPS'));
    let looked = 0;
    await pool(needPage, 2, async (o) => {
      const res = await http.get(URLS.usProduct(nm[o][4]));
      const it = res.ok ? parseUsProduct(res.text) : null;
      if (it) {
        nm[o] = [it.name, it.img, it.plat || nm[o][2], -1, nm[o][4], 1];
        looked++;
      } else nm[o][5] = 2; // 查過但沒結果，下次不重查
    });
    status.sources.us = { ok: !blocked, resolved: ok, known: Object.keys(nm).length, missing: [...saleOffs.us].filter((o) => !nm[o]).length, looked };
  }

  // ── 6. 跨區配對 ──
  const priced = (fam, off) => countriesOf(fam).some((cc) => prices[cc] && prices[cc].has(off));
  const recsByFam = { eu: [], us: [], hk: [], jp: [] };
  for (const r of eu.recs.values()) if (priced('eu', r.off)) recsByFam.eu.push({ fam: 'eu', ...r });
  for (const fam of ['us', 'hk', 'jp']) {
    for (const [k, v] of Object.entries(names[fam])) {
      const off = Number(k);
      if (!priced(fam, off)) continue;
      recsByFam[fam].push({ fam, off, name: v[0], img: v[1] || '', plat: v[2] || 1, zh: v[3] === undefined ? -1 : v[3], proper: fam !== 'us' || v[5] === 1 });
    }
  }
  const groups = buildGroups(recsByFam, aliases);

  // ── 7. 歷史低價（從第一次執行那天開始累積）──
  const hist = {};
  for (const c of COUNTRIES) {
    const h = (hist[c.cc] = await readJson(S(`hist-${c.cc}.json`), {}));
    const m = prices[c.cc];
    if (!m) continue;
    for (const [o, p] of m) {
      if (p.st !== 'onsale') continue;
      const cur = effPrice(p, nowSec);
      const e = h[o];
      if (!e || cur < e[0]) h[o] = [cur, dayNum];
    }
  }
  const histReady = dayNum - dayOf(meta.since) >= lim('HISTORY_MIN_DAYS');

  // ── 8. 輸出給 app 的資料 ──
  const N = lim('CMP_SHARDS');
  const cmp = Array.from({ length: N }, () => ({}));
  const saleLists = Object.fromEntries(COUNTRIES.map((c) => [c.cc, []]));
  const search = [];
  const curOf = Object.fromEntries(COUNTRIES.map((c) => [c.cc, c.cur]));
  let linkedGroups = 0;
  for (const g of groups) {
    const table = {};
    const starts = {};
    let best = null;
    for (const fam of FAMILIES) {
      const rec = g.recs[fam];
      if (!rec) continue;
      for (const cc of countriesOf(fam)) {
        const p = prices[cc] && prices[cc].get(rec.off);
        if (!p || p.st !== 'onsale') continue;
        const sale = isSale(p, nowSec);
        const eff = sale ? p.sale : p.reg;
        const h = hist[cc][rec.off] || [eff, dayNum];
        table[cc] = [rec.off, p.reg, sale ? p.sale : 0, sale ? p.end || 0 : 0, h[0], h[1]];
        starts[cc] = sale ? p.start || 0 : 0;
        const twd = eff * rates[curOf[cc]];
        if (eff > 0 && (!best || twd < best.twd)) best = { cc, twd };
      }
    }
    if (!Object.keys(table).length) continue;
    if (Object.keys(g.recs).length > 1) linkedGroups++;
    const R = g.recs;
    const zhName = R.hk && hasHan(R.hk.name) ? R.hk.name : '';
    const enName = (R.eu && R.eu.name) || (R.us && R.us.name) || (R.hk && !hasHan(R.hk.name) ? R.hk.name : '');
    const jaName = R.jp ? R.jp.name : '';
    const img = (R.eu && R.eu.img) || (R.jp && R.jp.img) || (R.hk && R.hk.img) || (R.us && R.us.img) || '';
    const plat = FAMILIES.some((f) => R[f] && R[f].plat === 2) ? 2 : 1;
    const zAny = Math.min(...FAMILIES.filter((f) => R[f]).map((f) => zhLevel(g, f) || 9));
    cmp[shardOf(g.key, N)][g.key] = { n: [zhName, enName, jaName], i: packImg(img), p: plat, z: zAny === 9 ? 0 : zAny, c: table };
    search.push([g.key, zhName || enName || jaName, zhName ? enName || jaName : enName ? jaName : '', plat]);
    // 同組裡其他家族的代碼也留一筆「轉址」，這樣日後配對有變動，舊的收藏還是找得到
    for (const [fam, letter] of [['us', 'u'], ['hk', 'h'], ['jp', 'j']]) {
      if (!R[fam]) continue;
      const alt = letter + R[fam].off.toString(36);
      if (alt !== g.key) cmp[shardOf(alt, N)][alt] = { r: g.key };
    }

    for (const fam of FAMILIES) {
      const rec = R[fam];
      if (!rec) continue;
      const title = fam === 'us' && !rec.proper && R.eu ? R.eu.name : rec.name;
      // 副標題：香港／台灣補英文名（商品名已含英文就不重複），其他地區補中文名
      const sub = fam === 'hk' ? (enName && !norm(rec.name).includes(norm(enName)) ? enName : '') : zhName || (fam === 'jp' ? enName : '');
      // 其餘語言的名稱只拿來搜尋，不顯示
      const more = [...new Set([zhName, enName, jaName].filter((n) => n && n !== title && n !== sub))].join(' ');
      for (const cc of countriesOf(fam)) {
        const row = table[cc];
        if (!row || !row[2] || row[1] <= 0) continue;
        const twd = row[2] * rates[curOf[cc]];
        const lw = histReady && row[2] <= row[4] ? 1 : 0;
        const b = best && best.cc !== cc && best.twd < twd * 0.99 ? [best.cc, Math.round(best.twd)] : ['', 0];
        saleLists[cc].push([rec.off, title, sub, packImg(rec.img || img), row[1], row[2], row[3], starts[cc], plat, zhLevel(g, fam), lw, g.key, b[0], b[1], more]);
      }
    }
  }

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(path.join(outDir, 'sale'), { recursive: true });
  await fs.mkdir(path.join(outDir, 'cmp'), { recursive: true });
  for (const c of COUNTRIES) {
    saleLists[c.cc].sort((a, b) => a[5] / a[4] - b[5] / b[4]); // 折扣最多的排前面
    await writeJson(path.join(outDir, 'sale', c.cc + '.json'), { cc: c.cc, items: saleLists[c.cc] });
  }
  for (let i = 0; i < N; i++) await writeJson(path.join(outDir, 'cmp', i + '.json'), cmp[i]);
  await writeJson(path.join(outDir, 'search.json'), search);
  const outMeta = {
    v: 1,
    updated: now.toISOString(),
    since: meta.since,
    histMinDays: lim('HISTORY_MIN_DAYS'),
    rates,
    ratesDate: meta.ratesDate,
    shards: N,
    countries: COUNTRIES.map((c) => ({ cc: c.cc, name: c.name, cur: c.cur, fam: c.fam, lang: c.lang, n: saleLists[c.cc].length, ok: !!prices[c.cc] })),
    games: search.length,
    linked: linkedGroups,
    status,
  };
  await writeJson(path.join(outDir, 'meta.json'), outMeta);

  // ── 9. 存回狀態，下次接著用 ──
  await writeJson(S('meta.json'), meta);
  await writeJson(S('ids.json'), idsState);
  for (const fam of ['us', 'hk', 'jp']) await writeJson(S(`names-${fam}.json`), names[fam]);
  await writeJson(S('us-miss.json'), usMiss);
  for (const c of COUNTRIES) if (prices[c.cc]) await writeJson(S(`hist-${c.cc}.json`), hist[c.cc]);

  return outMeta;
}

function summaryText(m, http) {
  const lines = [`更新時間：${m.updated}`, `可比價的遊戲：${m.games} 款（其中 ${m.linked} 款有跨區配對）`, '', '| 地區 | 特價中 | 狀態 |', '|---|---:|---|'];
  for (const c of m.countries) lines.push(`| ${c.name} ${c.cc} | ${c.n} | ${c.ok ? '正常' : '這次沒更新'} |`);
  lines.push('', '資料來源狀態：', '```', JSON.stringify(m.status.sources, null, 1), '```');
  if (m.status.warnings.length) lines.push('', '注意事項：', ...m.status.warnings.map((w) => '- ' + w));
  lines.push('', '各網站連線次數：', '```', JSON.stringify(http.stats, null, 1), '```');
  return lines.join('\n');
}

// 直接執行本檔時（不是被測試引用）才真的連網
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(HERE, '..');
  const http = createHttp({ userAgent: USER_AGENT, hosts: HOST_LIMITS, log: (m) => console.log(m) });
  const aliases = await readJson(path.join(HERE, 'aliases.json'), {});
  try {
    const m = await run({
      http,
      aliases,
      stateDir: path.resolve(root, process.env.STATE_DIR || 'state'),
      outDir: path.resolve(root, process.env.OUT_DIR || 'site/data'),
    });
    const text = summaryText(m, http);
    console.log('\n' + text);
    if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, '## 任天堂 eShop 特價資料更新\n\n' + text + '\n');
  } catch (e) {
    console.error('\n✖ 更新失敗：' + (e && e.message ? e.message : e));
    console.error('各網站連線次數：' + JSON.stringify(http.stats));
    if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, '## 更新失敗\n\n' + (e && e.message ? e.message : e) + '\n\n網站上會維持上一次的資料。\n');
    process.exit(1);
  }
}
