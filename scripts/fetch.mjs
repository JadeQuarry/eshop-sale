#!/usr/bin/env node
// 主程式：抓各區遊戲清單與價格 → 換算新台幣 → 跨區配對 → 累積歷史低價 → 輸出 app 要讀的資料檔。
// 用法：node scripts/fetch.mjs      （GitHub Actions 每天會自動執行三次）
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BASE, COUNTRIES, FAMILY_REF, FAMILIES, countriesOf, URLS, HOST_LIMITS, LIMITS, USER_AGENT } from './lib/config.mjs';
import { createHttp, pool } from './lib/http.mjs';
import { priceMany, isSale, range } from './lib/price.mjs';
import { NONE, track, lowFlag } from './lib/lows.mjs';
import {
  fetchEuCatalog, parseUsBest, parseJpListing, parseJpProduct, parseHkTitlePage, parseHkSoftwarePage, parseHkLegacy,
  resolveUsSlug, nameFromSlug, parseUsProduct, getRates, decodeEntities,
} from './lib/sources.mjs';
import { buildGroups, makeAliasIndex, zhLevel, shardOf, hasHan, norm, splitEdition, platOf, imgHash } from './lib/match.mjs';
import { mergeInfo, isParty } from './lib/info.mjs';
import { Makers } from './lib/makers.mjs';
import { record, boards, dayOf as rankDay } from './lib/rank.mjs';

// 香港官方商品頁讀法的版本：有改動（例如開始記分級）就加一，舊版讀回來不完整的會重讀一次
const HK_PARSER = 2;
const JP_PARSER = 3; // 日本商店的讀法版本，同上。3＝多讀官方識別碼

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
  ['n', 'https://img-eshop.cdn.nintendo.net/i/'],
  ['c', 'https://images.ctfassets.net/o5v89n4kg6h4/'],
  ['l', 'https://www.nintendo.com/hk/software/img/bnr/'],
  ['t', 'https://www.nintendo.com/tw/software/img/bnr/'],
];
export function packImg(url) {
  let u = String(url || '');
  if (!u) return '';
  u = u.replace('store-jp.nintendo.com/on/demandware.static', 'store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static');
  const us = u.match(/^https:\/\/assets\.nintendo\.com\/image\/upload\/(?:[^/]+\/)*?((?:store|ncom)\/.+)$/);
  if (us) return 'u:' + us[1];
  const eu = u.match(/^https:\/\/assets\.nintendo\.eu\/image\/private\/(?:[^/]+\/)?([A-Za-z0-9_-]+)$/);
  if (eu) return 'a:' + eu[1]; // 歐洲新的圖片主機：可以指定小尺寸
  for (const [k, p] of IMG_PREFIX) if (u.startsWith(p)) return k + ':' + u.slice(p.length);
  return u;
}

export function unpackImg(p) {
  const s = String(p || '');
  if (s[1] !== ':') return s;
  const hit = IMG_PREFIX.find(([k]) => k === s[0]);
  return hit ? hit[1] + s.slice(2) : '';
}

// 各國價格會存在狀態裡，這次沒查到的就沿用上次的。存檔格式：{ 編號: [原價, 特價(沒有就 -1), 特價開始, 特價結束, 查詢日] }
function loadPrices(raw) {
  const m = new Map();
  for (const [k, v] of Object.entries(raw || {})) {
    const off = Number(k);
    const p = { off, st: 'onsale', reg: v[0], day: v[4] || 0 };
    if (v[1] >= 0) {
      p.sale = v[1];
      p.start = v[2] || 0;
      p.end = v[3] || 0;
    }
    m.set(off, p);
  }
  return m;
}
function dumpPrices(m) {
  const o = {};
  for (const [off, p] of [...m].sort((a, b) => a[0] - b[0])) o[off] = [p.reg, p.sale === undefined ? -1 : p.sale, p.start || 0, p.end || 0, p.day || 0];
  return o;
}

// 同一款遊戲在各區都有圖時，挑檔案最小的那個來源當縮圖（日本與美區可以指定小尺寸；香港官方圖最小也有一兩百 KB）
const IMG_WEIGHT = { j: 1, u: 2, a: 2, c: 3, e: 4, n: 6, h: 7, l: 9, t: 9 };
function lightestImg(urls) {
  let best = '';
  let bw = 99;
  for (const u of urls) {
    if (!u) continue;
    const p = packImg(u);
    const w = p[1] === ':' ? IMG_WEIGHT[p[0]] || 5 : 5;
    if (w < bw) {
      bw = w;
      best = u;
    }
  }
  return best;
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
  const ids = {}; // 家族 → { set: 已知的有效編號, cursor: 這一輪掃到哪（null＝沒有進行中的一輪）, hi: 這一輪的終點, passDone: 上次掃完一輪的日期 }
  for (const fam of ['us', 'hk', 'jp']) {
    const st = idsState[fam] || {};
    ids[fam] = { set: new Set(st.ids || []), cursor: st.cursor === undefined ? null : st.cursor, hi: st.hi || 0, ext: st.ext || 0, passDone: st.passDone || '' };
  }
  const names = {};
  const plain = (s) => (/&#?\w+;/.test(s) ? decodeEntities(s).trim() : s); // 有些來源的名稱裡還留著網頁的符號代碼（「寶可夢&ensp;劍」）
  for (const fam of ['us', 'hk', 'jp']) {
    names[fam] = await readJson(S(`names-${fam}.json`), {});
    for (const v of Object.values(names[fam])) v[0] = plain(v[0]);
  }
  const usMiss = await readJson(S('us-miss.json'), {});
  const usNeed = new Set(await readJson(S('us-need.json'), [])); // 上次列出來卻沒有縮圖的美區遊戲：這次直接讀商品頁補圖
  const hkMiss = await readJson(S('hk-miss.json'), {});
  const hkLegacyImg = await readJson(S('hk-legacy-img.json'), {}); // 香港／臺灣舊清單附的宣傳圖：官方商品頁拿不到圖時的備用縮圖
  const hkDetail = await readJson(S('detail-hk.json'), {}); // 香港／臺灣官方商品頁讀到的詳細資料（語言、資訊、畫面），格式見 lib/info.mjs
  const jpDetail = await readJson(S('detail-jp.json'), {}); // 日本商店商品頁讀到的詳細資料（規格表與截圖）
  const prices = {};
  for (const c of COUNTRIES) prices[c.cc] = loadPrices(await readJson(S(`prices-${c.cc}.json`), {}));
  const setName = (fam, it) => {
    const old = names[fam][it.off];
    const zh = it.zh === 1 || it.zh === 0 ? it.zh : old && old[3] !== undefined ? old[3] : -1;
    names[fam][it.off] = [plain(it.name), it.img || (old && old[1]) || '', it.plat || (old && old[2]) || 1, zh];
  };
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

  // ── 3. 先從官方清單認出一批編號（不花價格查詢的額度）──
  const euOffs = [...eu.recs.keys()].sort((a, b) => a - b);
  const famIds = (fam) => (fam === 'eu' ? euOffs : [...ids[fam].set].sort((a, b) => a - b));

  // 3a. 香港／臺灣：官網舊版清單（一個月讀一次就夠）與官網軟體頁（最近與即將發售的遊戲）
  {
    let legacy = 0;
    if (!meta.hkLegacyDay || dayNum - meta.hkLegacyDay >= 30 || meta.hkLegacyV !== 2) {
      let ok = false;
      for (const u of URLS.hkLegacy) {
        const res = await http.get(u);
        if (!res.ok) continue;
        ok = true;
        for (const it of parseHkLegacy(res.text, u.replace(/data\/json\/[^/]+$/, 'software/img/bnr/'))) {
          ids.hk.set.add(it.off);
          if (it.thumb && !hkLegacyImg[it.off]) hkLegacyImg[it.off] = packImg(it.thumb);
          if (!names.hk[it.off]) {
            setName('hk', it);
            legacy++;
          }
        }
      }
      if (ok) {
        meta.hkLegacyDay = dayNum;
        meta.hkLegacyV = 2;
      }
    }
    const res = await http.get(URLS.hkSoftware);
    const list = res.ok ? parseHkSoftwarePage(res.text) : [];
    for (const it of list) {
      ids.hk.set.add(it.off);
      setName('hk', it);
    }
    status.sources.hkSite = { ok: list.length > 0, n: list.length, legacy };
  }

  // 3b. 日本：商品編號還沒掃完一輪之前，先翻官方商店的特價清單，把特價中的遊戲認出來（一天最多翻一次）
  const jpPage = (sale) => async (p) => {
    const res = await http.get(URLS.jpList(p, sale));
    return res.ok ? { ok: true, ...parseJpListing(res.text) } : { ok: false, status: res.status };
  };
  const keepJp = (items) =>
    items.forEach((it) => {
      setName('jp', it);
      ids.jp.set.add(it.off);
    });
  const jp = { pages: 0, blocked: false, status: 0, listed: false };
  if ((!ids.jp.passDone && meta.jpSaleDay !== dayNum) || env.JP_LIST === '1') {
    const r = await crawlPages(jpPage(true), lim('JP_LIST_MAX_PAGES'), keepJp);
    jp.pages += r.pages;
    jp.blocked = r.blocked;
    jp.status = r.status;
    jp.listed = !r.blocked;
    if (!r.blocked) meta.jpSaleDay = dayNum;
  }

  // 3c. 關注排行：記下日本商店的人氣順、美國商店的暢銷榜今天的名次
  const rankLog = await readJson(S('rank.json'), {});
  {
    const top = [];
    if (!jp.blocked && lim('RANK_JP_PAGES') > 0) {
      const r = await crawlPages(jpPage(false), lim('RANK_JP_PAGES'), (items) => {
        keepJp(items);
        top.push(...items.map((x) => x.off));
      });
      jp.pages += r.pages;
    }
    const res = await http.get(URLS.usBest);
    const us = res.ok ? parseUsBest(res.text) : [];
    if (!top.length) log('⚠ 日本商店的人氣順這次沒讀到，關注排行先沿用前幾天的');
    if (!us.length) log(`⚠ 美國商店的暢銷榜這次沒讀到（HTTP ${res.status}），關注排行先沿用前幾天的`);
    record(rankLog, rankDay(now), { jp: top, us });
    status.sources.rank = { ok: top.length > 0 && us.length > 0, jp: top.length, us: us.length, days: Object.keys(rankLog.days || {}).length };
  }

  // ── 4. 價格 ──
  // 價格介面查太快會被拒絕，所以慢慢查，而且每次更新有時間與次數上限。
  // 各國價格存在狀態裡：這次來不及查的沿用上次的，下次從沒查到的地方接著查。
  const priceHost = new URL(URLS.price).host;
  const priceDeadline = Date.now() + lim('PRICE_MINUTES') * 60000;
  let priceLeft = lim('PRICE_REQUESTS');
  const canGo = () => priceLeft > 0 && Date.now() < priceDeadline && !http.tripped(priceHost);
  const take = () => {
    if (!canGo()) return false;
    priceLeft--;
    return true;
  };
  async function refresh(cc, offs, found) {
    const m = prices[cc];
    return priceMany(http, cc, offs, {
      take,
      onBatch: (batch, recs) => {
        const got = new Map(recs.map((x) => [x.off, x]));
        for (const o of batch) {
          const p = got.get(o);
          if (p && found) found.add(o); // 有價格紀錄就是有效的編號
          if (p && p.st === 'onsale') m.set(o, { ...p, day: dayNum });
          else m.delete(o);
        }
      },
    });
  }
  // 不是因為時間到或被限速，而是真的有一堆查詢失敗
  const hardFail = (r) => r.unsupported || (!r.stopped && r.total > 0 && r.failed / r.total > 0.05);
  let ccFailed = 0;
  const priceStat = {};
  const note = (cc, r) => {
    const t = (priceStat[cc] ||= { asked: 0, done: 0 });
    t.asked += r.total;
    t.done += r.done;
  };
  // 參考國（英、港、日、美）：這個家族所有已知編號都重查一次
  async function refFull(fam) {
    const ref = FAMILY_REF[fam];
    const r = await refresh(ref, famIds(fam), fam === 'eu' ? null : ids[fam].set);
    note(ref, r);
    if (hardFail(r)) throw new Error(`${ref} 的價格有 ${r.failed}/${r.total} 批查詢失敗。為避免放上不完整的資料，這次不更新。`);
    return r;
  }
  // 其他國家：查指定的編號，失敗太多就留言並沿用上次的資料
  async function refreshOther(cc, offs) {
    const r = await refresh(cc, offs);
    note(cc, r);
    if (hardFail(r)) {
      warn(`${cc} 的價格查詢失敗（${r.failed}/${r.total} 批），這個地區先沿用上次的資料`);
      ccFailed++;
    }
    return r;
  }
  // 用價格介面掃出有效的商品編號。一輪掃不完就記住位置，下次接著掃；掃完一輪後平常只看最新編號附近。
  const scanInfo = {};
  async function discover(fam) {
    const ref = FAMILY_REF[fam];
    const st = ids[fam];
    const maxKnown = () => {
      let m = 0;
      for (const o of st.set) if (o > m) m = o;
      return m;
    };
    const tailHit = (to) => {
      for (const o of st.set) if (o >= to - 500) return true;
      return false;
    };
    const expired = st.passDone && dayNum - dayOf(st.passDone) >= lim('FULL_SCAN_DAYS');
    let started = false;
    if (st.cursor === null && (!st.passDone || expired || env.FULL_SCAN === '1')) {
      st.cursor = 0;
      st.hi = Math.max(lim('SCAN_MAX_OFFSET'), maxKnown() + lim('FRONTIER_AHEAD'));
      st.ext = 0;
      started = true;
    }
    const full = st.cursor !== null;
    // 別的家族已經認領的編號不會是這個家族的，跳過不查
    const others = new Set();
    for (const f of FAMILIES) if (f !== fam) for (const o of f === 'eu' ? euOffs : ids[f].set) others.add(o);
    if (full) {
      while (canGo()) {
        if (st.cursor >= st.hi) {
          if (tailHit(st.hi) && st.ext < 10) {
            st.hi += lim('FRONTIER_AHEAD'); // 終點附近還有東西，再往後掃一段
            st.ext++;
            continue;
          }
          st.cursor = null; // 這一輪掃完了
          st.passDone = today;
          break;
        }
        const end = Math.min(st.hi, st.cursor + 500); // 一小段一小段掃，額度快用完時也還能往前推進
        const r = await refresh(ref, range(st.cursor, end).filter((o) => !others.has(o)), st.set);
        note(ref, r);
        if (r.failed || r.stopped) break; // 這一段沒查完整，下次從這一段的開頭再來
        st.cursor = end;
      }
    } else {
      let from = Math.max(0, maxKnown() - lim('FRONTIER_BACK'));
      let to = maxKnown() + lim('FRONTIER_AHEAD');
      for (let i = 0; i < 4 && canGo(); i++) {
        const r = await refresh(ref, range(from, to).filter((o) => !others.has(o) && !st.set.has(o)), st.set);
        note(ref, r);
        if (r.failed || r.stopped || !tailHit(to)) break;
        from = to;
        to += lim('FRONTIER_AHEAD');
      }
    }
    scanInfo[fam] = { full, started, done: st.cursor === null, at: st.cursor, hi: st.hi };
    status.sources['ids-' + fam] = { ok: true, n: st.set.size, full, done: st.cursor === null };
    log(`${ref}：有效商品 ${st.set.size} 個${st.cursor === null ? '' : `（編號掃到 ${st.cursor}／${st.hi}，下次接著掃）`}`);
  }
  const onSaleIn = (cc) => {
    const out = [];
    for (const [o, p] of prices[cc]) if (isSale(p, nowSec)) out.push(o);
    return out.sort((a, b) => a - b);
  };

  // 4a. 歐洲參考國；香港（含掃編號）與臺灣；日本；美國（含掃編號）
  await refFull('eu');
  log(`GB：${prices.GB.size} 筆價格`);
  await refFull('hk');
  await discover('hk');
  await refreshOther('TW', famIds('hk'));
  await refFull('jp');
  await refFull('us');
  await discover('us');
  // 4b. 其餘國家：先查「同家族參考國正在特價」的那些（同一檔特價通常各國一起辦）
  const others = [];
  for (const fam of FAMILIES) for (const cc of countriesOf(fam)) if (cc !== FAMILY_REF[fam] && cc !== 'TW') others.push({ fam, cc });
  for (const { fam, cc } of others) {
    if (!canGo()) break;
    await refreshOther(cc, onSaleIn(FAMILY_REF[fam]));
  }
  // 4c. 各國輪流把還沒查過、或隔比較久的價格補上。第一輪盡量補完，之後每次各補四分之一（一天更新三次，一天多一點輪完）。
  meta.rot = meta.rot || {};
  meta.rotDone = meta.rotDone || {};
  for (const t of others) {
    t.offs = famIds(t.fam);
    t.quota = meta.rotDone[t.cc] ? Math.ceil(t.offs.length / 4) : t.offs.length;
    t.count = 0;
    t.stop = !t.offs.length;
  }
  async function rotate(rounds) {
    for (let n = 0, moved = true; n < rounds && moved && canGo(); n++) {
      moved = false;
      for (const t of others) {
        if (t.stop || !canGo()) continue;
        let i = meta.rot[t.cc] || 0;
        if (i >= t.offs.length) i = 0;
        const slice = t.offs.slice(i, i + Math.min(2000, t.quota - t.count));
        const r = await refreshOther(t.cc, slice);
        if (r.failed || r.stopped) {
          t.stop = true;
          continue;
        }
        t.count += slice.length;
        if (i + slice.length >= t.offs.length) {
          meta.rot[t.cc] = 0;
          meta.rotDone[t.cc] = true;
        } else meta.rot[t.cc] = i + slice.length;
        if (t.count >= t.quota) t.stop = true;
        moved = true;
      }
    }
  }
  await rotate(1);
  // 4d. 日本的編號掃描（日本特價中的遊戲已經從商店清單認得，所以排後面），掃完再把剩下的時間拿去補各國價格
  await discover('jp');
  await rotate(Infinity);
  if (ccFailed > COUNTRIES.length / 3) throw new Error(`有 ${ccFailed} 個地區的價格查詢失敗，這次不更新。`);
  if (!COUNTRIES.some((c) => prices[c.cc].size)) throw new Error('這次完全查不到價格，不更新。');
  for (const c of COUNTRIES) log(`${c.cc}：${prices[c.cc].size} 筆價格${priceStat[c.cc] ? `（這次查了 ${priceStat[c.cc].done}/${priceStat[c.cc].asked} 批）` : '（這次沒輪到）'}`);
  const filling = [];
  for (const fam of ['hk', 'us', 'jp']) if (scanInfo[fam] && !scanInfo[fam].done) filling.push(`${FAMILY_REF[fam]} 的商品編號掃到 ${Math.round((100 * scanInfo[fam].at) / scanInfo[fam].hi)}%`);
  const notYet = others.filter((t) => !meta.rotDone[t.cc]).map((t) => t.cc);
  if (notYet.length) filling.push(`${notYet.length} 個地區的定價還沒全部查過（${notYet.slice(0, 6).join('、')}${notYet.length > 6 ? '…' : ''}）`);
  if (http.tripped(priceHost)) warn('價格介面這次一直拒絕連線，只更新了一部分');
  status.notes = filling.length ? ['資料還在補齊中，之後幾次更新會陸續補上：' + filling.join('；')] : [];
  status.price = { left: priceLeft, timeUp: Date.now() >= priceDeadline, tripped: http.tripped(priceHost) };

  // ── 5. 名稱與圖片（美洲／香港／日本）──
  const nameDeadline = Date.now() + lim('NAME_MINUTES') * 60000;
  const nameTime = () => Date.now() < nameDeadline;
  const priced = (fam, off) => countriesOf(fam).some((cc) => prices[cc].has(off));
  const saleOffs = {};
  for (const fam of ['us', 'hk', 'jp']) {
    const sset = new Set();
    for (const cc of countriesOf(fam)) for (const [o, p] of prices[cc]) if (isSale(p, nowSec)) sset.add(o);
    saleOffs[fam] = sset;
  }

  // 5a. 香港（臺灣共用）：逐一讀官方商品頁。特價中的現在就查；沒特價的排到最後，用剩下的時間慢慢補。
  const hk = { looked: 0, fails: 0, blocked: false, status: 0, left: lim('HK_TITLE_LOOKUPS') };
  const hkTodo = (o) => !(hkMiss[o] && dayNum - hkMiss[o] < 14);
  // 臺灣也在特價的排前面：app 預設看臺灣，名稱、圖片與詳細資料先補這些
  const twOnSale = (o) => {
    const p = prices.TW && prices.TW.get(o);
    return p && isSale(p, nowSec) ? 1 : 0;
  };
  const hkSale = [...saleOffs.hk].sort((a, b) => twOnSale(b) - twOnSale(a) || a - b);
  async function hkLookups(cand) {
    const list = cand.slice(0, hk.left);
    hk.left -= list.length;
    await pool(list, 3, async (o) => {
      if (hk.blocked || !nameTime()) return;
      const res = await http.get(URLS.hkTitle(BASE + o));
      const it = res.ok ? parseHkTitlePage(res.text) : null;
      if (it) {
        setName('hk', { off: o, ...it });
        hkDetail[o] = { ...(it.info || {}), day: dayNum, pv: HK_PARSER };
        hk.looked++;
        return;
      }
      hk.fails++;
      hk.status = res.status;
      if (res.status === 404 || res.ok) hkMiss[o] = dayNum; // 沒有這個商品頁，兩週內不重查
      else if (res.blocked || (hk.looked === 0 && hk.fails >= 25)) hk.blocked = true;
    });
  }
  // 先查還沒認出名稱的，再查有名稱但沒有圖的，最後補還沒有詳細資料的（同一頁一次讀齊）
  // 舊版讀法沒記分級：當時沒讀到遊玩模式的（多半是要先確認年齡的頁面）重讀一次，把原因記清楚
  const hkStale = (o) => !!hkDetail[o] && !hkDetail[o].pm && hkDetail[o].pv !== HK_PARSER;
  const hkOrder = (list) => [
    ...list.filter((o) => !names.hk[o]),
    ...list.filter((o) => names.hk[o] && !names.hk[o][1]),
    ...list.filter((o) => names.hk[o] && names.hk[o][1] && !hkDetail[o]),
    ...list.filter((o) => names.hk[o] && names.hk[o][1] && hkStale(o)),
  ];
  await hkLookups(hkOrder(hkSale.filter(hkTodo)));

  // 5b. 日本：缺得多時翻「セール中」清單，其餘逐一查商品頁
  {
    let missing = [...saleOffs.jp].filter((o) => !names.jp[o]);
    if (!jp.blocked && !jp.listed && (missing.length >= lim('JP_LIST_MIN_MISSING') || env.JP_LIST === '1')) {
      const r = await crawlPages(jpPage(true), lim('JP_LIST_MAX_PAGES'), keepJp);
      jp.pages += r.pages;
      jp.blocked = r.blocked;
      jp.status = r.status;
      if (!r.blocked) meta.jpSaleDay = dayNum;
    }
    if (!jp.blocked && lim('JP_CATALOG_PAGES') > 0 && nameTime()) {
      // 全部遊戲的清單太長（上千頁），每次只接著翻一段，翻到底再從頭來
      const start = meta.jpCursor > 0 ? meta.jpCursor : 1;
      const r = await crawlPages(jpPage(false), lim('JP_CATALOG_PAGES'), keepJp, start);
      jp.pages += r.pages;
      if (r.blocked) {
        jp.blocked = true;
        jp.status = r.status;
      } else meta.jpCursor = r.ended ? 1 : start + r.pages;
    }
    missing = [...saleOffs.jp].filter((o) => !names.jp[o]);
    let looked = 0;
    if (!jp.blocked) {
      await pool(missing.slice(0, lim('ITEM_LOOKUPS')), 2, async (o) => {
        if (!nameTime()) return;
        const res = await http.get(URLS.jpItem(BASE + o));
        const it = res.ok ? parseJpProduct(res.text) : null;
        if (it) {
          setName('jp', { off: o, ...it });
          jpDetail[o] = { ...(it.info || {}), day: dayNum, pv: JP_PARSER };
          looked++;
        }
      });
    } else warn(`日本商店的清單頁讀不到（HTTP ${jp.status}），日本這次只會顯示先前已認得的遊戲`);
    status.sources.jp = { ok: !jp.blocked, pages: jp.pages, known: Object.keys(names.jp).length, missing: [...saleOffs.jp].filter((o) => !names.jp[o]).length, looked };
  }

  // 5c. 美洲：順著官方轉址，從商品網址反推名稱；對不到歐版的再讀商品頁補正式名稱與圖片
  {
    const nm = names.us;
    // 特價中的優先查，其餘有效商品排後面，每次查到上限為止（幾次之後就會全部認得）
    const todo = (o) => !nm[o] && !(usMiss[o] && dayNum - usMiss[o] < 14);
    let ok = 0;
    let fails = 0;
    let blocked = false;
    let lastStatus = 0;
    let left = lim('US_RESOLVE');
    // 有些商品有價格、卻沒有商品頁，官方會一直轉到「所有遊戲」。連續很多個都查不到時，拿幾款以前查得到的再試：
    // 它們也查不到，才是網站不給連
    let alive = null;
    const siteWorks = () => (alive ||= (async () => {
      for (const o of [...saleOffs.us].filter((x) => nm[x] && nm[x][4]).slice(0, 3)) if ((await resolveUsSlug(http, BASE + o)).slug) return true;
      return false;
    })());
    const resolveMany = async (list) => {
      const cand = list.slice(0, left);
      left -= cand.length;
      await pool(cand, 6, async (o) => {
        if (blocked || !nameTime()) return;
        const r = await resolveUsSlug(http, BASE + o);
        if (r.slug) {
          const n = nameFromSlug(r.slug);
          nm[o] = [n.name, '', n.plat, -1, r.slug, 0];
          ok++;
        } else {
          fails++;
          lastStatus = r.status;
          if (r.status === 404 || r.status === 200 || r.status === -1 || (r.status >= 300 && r.status < 400)) usMiss[o] = dayNum; // -1＝一直轉來轉去
          if (ok === 0 && fails >= 25 && !(await siteWorks())) blocked = true;
        }
      });
    };
    // 特價中的先查；沒特價的排到商品頁之後，用剩下的時間與額度慢慢補
    await resolveMany([...saleOffs.us].filter(todo));
    if (blocked) warn(`美區的商品網址查不到（HTTP ${lastStatus}），美洲各國這次只會顯示先前已認得的遊戲`);
    const aliasIdx = makeAliasIndex(aliases);
    const euKeys = new Set();
    for (const r of eu.recs.values()) {
      euKeys.add(norm(r.name));
      euKeys.add(norm(r.name, { and: false }));
    }
    const linked = (name) => euKeys.has(norm(name)) || euKeys.has(norm(name, { and: false })) || aliasIdx.has(norm(splitEdition(name).base));
    // 要讀商品頁的：對不到歐版的（名稱與圖片都只能從這裡來），以及上次列出來卻沒有縮圖的
    const needPage = [...saleOffs.us].filter((o) => nm[o] && nm[o][4] && !nm[o][5] && (usNeed.has(o) || !linked(nm[o][0]))).slice(0, blocked ? 0 : lim('US_PAGE_LOOKUPS'));
    let looked = 0;
    await pool(needPage, 2, async (o) => {
      if (!nameTime()) return;
      const res = await http.get(URLS.usProduct(nm[o][4]));
      const it = res.ok ? parseUsProduct(res.text) : null;
      if (it) {
        nm[o] = [it.name, it.img, it.plat || nm[o][2], -1, nm[o][4], 1];
        looked++;
      } else nm[o][5] = 2; // 查過但沒結果，下次不重查
    });
    await resolveMany(famIds('us').filter((o) => !saleOffs.us.has(o) && priced('us', o) && todo(o)));
    if (blocked && !status.warnings.some((w) => w.startsWith('美區的商品網址'))) warn(`美區的商品網址查不到（HTTP ${lastStatus}），美洲各國這次只會顯示先前已認得的遊戲`);
    status.sources.us = { ok: !blocked, resolved: ok, known: Object.keys(nm).length, missing: [...saleOffs.us].filter((o) => !nm[o]).length, looked };
  }

  // 跨區配對要用的資料：各區認得名稱、而且查得到價格的商品
  const detail = { hk: hkDetail, jp: jpDetail };
  const matchable = () => {
    const by = { eu: [], us: [], hk: [], jp: [] };
    for (const r of eu.recs.values()) if (priced('eu', r.off)) by.eu.push({ fam: 'eu', ...r, aid: r.info.aid || '' });
    for (const fam of ['us', 'hk', 'jp']) {
      for (const [k, v] of Object.entries(names[fam])) {
        const off = Number(k);
        if (!priced(fam, off)) continue;
        const img = v[1] || (fam === 'hk' ? unpackImg(hkLegacyImg[k]) : '') || '';
        const d = (detail[fam] && detail[fam][k]) || {};
        by[fam].push({ fam, off, name: v[0], img, plat: platOf({ name: v[0], plat: v[2] }), zh: v[3] === undefined ? -1 : v[3], proper: fam !== 'us' || v[5] === 1, aid: d.aid || '', shots: (d.s || []).map(imgHash).filter(Boolean) });
      }
    }
    return by;
  };

  // 5c-2. 日本：讀商品頁，補詳細資料（規格表的語言、人數、遊玩模式，以及截圖）和官方識別碼（跨區配對用）。順便用規格表的語言清單更正「有沒有中文」。
  {
    const max = jp.blocked ? 0 : lim('JP_DETAIL_LOOKUPS');
    let todo = famIds('jp').filter((o) => names.jp[o] && priced('jp', o) && (!jpDetail[o] || jpDetail[o].pv !== JP_PARSER));
    if (max && todo.length > max) {
      // 一次讀不完時的順序：關注排行裡跟別區對不起來的 → 特價中還沒有詳細資料的 → 其他對不起來的（特價中的先）→ 其餘
      const ranked = new Set(Object.values(rankLog.days || {}).flatMap((d) => d.jp || []));
      const alone = new Set(buildGroups(matchable(), aliases).filter((g) => g.recs.jp && Object.keys(g.recs).length === 1).map((g) => g.recs.jp.off));
      const turn = (o) => (alone.has(o) && ranked.has(o) ? 0 : saleOffs.jp.has(o) && !jpDetail[o] ? 1 : (alone.has(o) ? 2 : 4) + (saleOffs.jp.has(o) ? 0 : 1));
      todo = todo.map((o) => [turn(o), o]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    }
    const cand = todo.slice(0, max);
    let got = 0;
    let fails = 0;
    let stop = false;
    await pool(cand, 2, async (o) => {
      if (stop || !nameTime()) return;
      const res = await http.get(URLS.jpItem(BASE + o));
      const it = res.ok ? parseJpProduct(res.text) : null;
      if (it) {
        jpDetail[o] = { ...(it.info || {}), day: dayNum, pv: JP_PARSER };
        if (it.zh === 0 || it.zh === 1) names.jp[o][3] = it.zh;
        got++;
      } else if (res.status === 404 || res.ok) {
        jpDetail[o] = { ...jpDetail[o], day: dayNum, pv: JP_PARSER }; // 沒有這個商品頁：記下來，不要每次都重查；以前讀到的留著
      } else {
        fails++;
        if (res.blocked || (got === 0 && fails >= 20)) stop = true;
      }
    });
    const pending = [...saleOffs.jp].filter((o) => names.jp[o] && !jpDetail[o]).length;
    if (pending) status.notes.push(`日本還有 ${pending} 款特價中的遊戲沒讀到詳細資料（語言、畫面），之後幾次更新會補上`);
    const noId = Object.keys(names.jp).filter((o) => priced('jp', Number(o)) && (!jpDetail[o] || jpDetail[o].pv !== JP_PARSER)).length;
    if (noId) status.notes.push(`日本還有 ${noId} 款遊戲沒讀到官方識別碼（跨區配對用），之後幾次更新會補上`);
    status.sources.jpDetail = { known: Object.keys(jpDetail).length, looked: got, pending, noId };
  }

  // 5d. 香港／臺灣沒在特價的遊戲：用剩下的時間補名稱與圖片（比價時才看得到名稱）
  {
    const rest = famIds('hk').filter((o) => !saleOffs.hk.has(o) && priced('hk', o) && hkTodo(o));
    await hkLookups(hkOrder(rest));
    if (hk.blocked) warn(`香港／臺灣的官方商品頁讀不到（HTTP ${hk.status}），這兩區這次只會顯示先前已認得的遊戲`);
    const missing = hkSale.filter((o) => !names.hk[o]).length;
    if (missing) status.notes.push(`香港／臺灣還有 ${missing} 款特價中的遊戲沒認出名稱，暫時不會列出，之後幾次更新會補上`);
    const noDetail = hkSale.filter((o) => names.hk[o] && !hkDetail[o] && hkTodo(o)).length; // 官方已經沒有商品頁的不算
    if (noDetail) status.notes.push(`香港／臺灣還有 ${noDetail} 款特價中的遊戲沒讀到詳細資料（語言、資訊、畫面），之後幾次更新會補上`);
    const reread = hkSale.filter((o) => names.hk[o] && hkStale(o) && hkTodo(o)).length; // 用舊讀法讀的、還要重讀一次的
    status.sources.hk = { ok: !hk.blocked, known: Object.keys(names.hk).length, missing, looked: hk.looked, detail: Object.keys(hkDetail).length, noDetail, reread };
  }

  // ── 6. 跨區配對 ──
  const joined = []; // 靠識別碼、唸法、截圖這些線索合起來的，記進紀錄
  const groups = buildGroups(matchable(), aliases, joined);

  // ── 7. 歷史低價（從第一次執行那天開始累積；規則在 lib/lows.mjs）──
  const hist = {};
  for (const c of COUNTRIES) {
    const h = (hist[c.cc] = await readJson(S(`hist-${c.cc}.json`), {}));
    const m = prices[c.cc];
    if (!m) continue;
    for (const [o, p] of m) {
      if (p.st !== 'onsale') continue;
      const sale = isSale(p, nowSec);
      const cur = sale ? p.sale : p.reg;
      if (cur <= 0 && p.reg > 0) continue; // 限時免費不算進最低價，不然送過一次就永遠不會再標
      // 任天堂給的特價開始時間不同，就是新的一波
      h[o] = track(h[o], cur, dayNum, sale ? p.start || 1 : 0, sale && p.start ? Math.floor(p.start / 86400) : 0);
    }
  }

  // ── 8. 輸出給 app 的資料 ──
  const N = lim('CMP_SHARDS');
  const NI = lim('INFO_SHARDS');
  const infoOut = Array.from({ length: NI }, () => ({}));
  const makers = new Makers();
  let infoCount = 0;
  const cmp = Array.from({ length: N }, () => ({}));
  const saleLists = Object.fromEntries(COUNTRIES.map((c) => [c.cc, []]));
  const noImg = {}; // 地區 → 特價清單裡沒有縮圖的筆數
  const usNeedNext = new Set();
  const search = [];
  let partyGames = 0;
  const partySale = {};
  const curOf = Object.fromEntries(COUNTRIES.map((c) => [c.cc, c.cur]));
  let linkedGroups = 0;
  const rankKey = new Map(); // 關注排行：地區＋商品編號 → 遊戲代碼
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
        // 第 5～7 欄：這一波特價之前的最低價（不知道是 -1）、那一天、標籤（0 不標、1 平史低、2 新史低）
        const h = hist[cc][rec.off];
        const base = h && h.length >= 5 ? h[2] : NONE;
        table[cc] = [rec.off, p.reg, sale ? p.sale : 0, sale ? p.end || 0 : 0, base, base === NONE ? 0 : h[3], sale ? lowFlag(base, p.sale, p.reg) : 0];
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
    const img = lightestImg(FAMILIES.map((f) => R[f] && R[f].img));
    const plat = FAMILIES.some((f) => R[f] && R[f].plat === 2) ? 2 : 1;
    const zAny = Math.min(...FAMILIES.filter((f) => R[f]).map((f) => zhLevel(g, f) || 9));
    const entry = (cmp[shardOf(g.key, N)][g.key] = { n: [zhName, enName, jaName], i: packImg(img), p: plat, z: zAny === 9 ? 0 : zAny, c: table });
    // 關注排行不列免費遊戲（有賣的地區原價全部是 0），後面的往前遞補。每天記下來的名次照舊完整記，只在輸出時排除
    const freeGame = Object.values(table).every((p) => !(p[1] > 0));
    for (const fam of ['jp', 'us']) if (g.recs[fam] && !freeGame) rankKey.set(fam + g.recs[fam].off, g.key);
    let party = 0; // 官方類型有「派對」的遊戲
    // 詳細資料：港台官方頁面（中文）為主，歐洲官方清單補充
    {
      const stored = (d) => {
        if (!d) return null;
        const o = { ...d };
        delete o.day; // 內部用的查詢日期與讀法版本不輸出
        delete o.pv;
        return Object.keys(o).length ? o : null;
      };
      const inf = mergeInfo({ hk: stored(R.hk && hkDetail[R.hk.off]), eu: (R.eu && R.eu.info) || null, jp: stored(R.jp && jpDetail[R.jp.off]) });
      if (inf) {
        infoOut[shardOf(g.key, NI)][g.key] = inf;
        infoCount++;
      }
      // 各地區的廠商可能不同家，全部都算
      makers.add(g.key, zhName || enName || jaName, [R.hk && hkDetail[R.hk.off], R.eu && R.eu.info, R.jp && jpDetail[R.jp.off]].flatMap((d) => (d ? [d.pub, d.dev] : [])));
      if (isParty(inf)) {
        party = 1;
        entry.y = 1;
        partyGames++;
      }
    }
    search.push([g.key, zhName || enName || jaName, zhName ? enName || jaName : enName ? jaName : '', plat, ...(party ? [1] : [])]);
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
      // 副標題：香港／臺灣補英文名（商品名已含英文就不重複），其他地區補中文名
      const sub = fam === 'hk' ? (enName && !norm(rec.name).includes(norm(enName)) ? enName : '') : zhName || (fam === 'jp' ? enName : '');
      // 其餘語言的名稱只拿來搜尋，不顯示
      const more = [...new Set([zhName, enName, jaName].filter((n) => n && n !== title && n !== sub))].join(' ');
      for (const cc of countriesOf(fam)) {
        const row = table[cc];
        if (!row || !row[2] || row[1] <= 0) continue;
        const twd = row[2] * rates[curOf[cc]];
        const b = best && best.cc !== cc && best.twd < twd * 0.99 ? [best.cc, Math.round(best.twd)] : ['', 0];
        saleLists[cc].push([rec.off, title, sub, packImg(img), row[1], row[2], row[3], starts[cc], plat, zhLevel(g, fam), row[6], g.key, b[0], b[1], more, party]);
        if (party) partySale[cc] = (partySale[cc] || 0) + 1;
        if (!img) {
          noImg[cc] = (noImg[cc] || 0) + 1;
          if (fam === 'us') usNeedNext.add(rec.off);
        }
      }
    }
  }
  const steps = joined.reduce((m, [step]) => m.set(step, (m.get(step) || 0) + 1), new Map());
  log(`跨區配對：兩區以上的 ${linkedGroups} 款${[...steps].map(([step, n]) => `，靠${step} ${n} 款`).join('')}`);
  status.party = { games: partyGames, sale: partySale };
  log(`派對遊戲：${partyGames} 款；特價中 ${['TW', 'HK', 'US', 'GB'].map((cc) => `${cc} ${partySale[cc] || 0}`).join('、')}`);
  const noImgTotal = Object.values(noImg).reduce((a, b) => a + b, 0);
  status.images = { none: noImgTotal, cc: noImg };
  if (noImgTotal) {
    log(`還沒有縮圖的特價項目：${Object.entries(noImg).map(([cc, n]) => `${cc} ${n}`).join('、')}`);
    status.notes.push(`有 ${noImgTotal} 筆特價中的遊戲還沒拿到縮圖（先用色塊代替），之後幾次更新會補上`);
  }

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(path.join(outDir, 'sale'), { recursive: true });
  await fs.mkdir(path.join(outDir, 'cmp'), { recursive: true });
  // 關注排行：名次之外，附上要顯示的遊戲資料（特價中的，加上每種排行的前 120 名），網頁就不用再一款一款讀
  const rank = boards(rankLog, (src, off) => rankKey.get(src + off));
  if (rank) {
    const entryOf = (key) => cmp[shardOf(key, N)][key];
    const lists = ['d', 'w', 'm'].flatMap((k) => [rank[k].now, rank[k].prev || []]);
    const keep = new Set(lists.flatMap((l) => l.slice(0, 120)));
    for (const key of lists.flat()) if (Object.values(entryOf(key).c).some((p) => p[2] > 0)) keep.add(key);
    const G = {};
    for (const key of keep) G[key] = { ...entryOf(key), c: Object.fromEntries(Object.entries(entryOf(key).c).map(([cc, p]) => [cc, p[6] ? p : p.slice(0, 4)])) }; // 有史低標籤的才帶後面幾欄
    for (const k of ['d', 'w', 'm']) for (const f of ['now', 'prev']) if (rank[k][f]) rank[k][f] = rank[k][f].filter((key) => keep.has(key));
    await writeJson(path.join(outDir, 'rank.json'), { ...rank, G });
    log(`關注排行：${rank.day}，今日 ${rank.d.now.length} 款、累積 ${Object.keys(rankLog.days).length} 天`);
  }
  // 特價清單每一列最後一欄：本月關注排行的名次（跟排行檔同一份名單，從 1 起算；沒進排行是 0），「全部特價」照排行排時用
  const rankPos = new Map(rank ? rank.m.now.map((key, i) => [key, i + 1]) : []);
  for (const c of COUNTRIES) {
    for (const x of saleLists[c.cc]) x.push(rankPos.get(x[11]) || 0);
    saleLists[c.cc].sort((a, b) => a[5] / a[4] - b[5] / b[4]); // 折扣最多的排前面
    await writeJson(path.join(outDir, 'sale', c.cc + '.json'), { cc: c.cc, items: saleLists[c.cc] });
  }
  for (let i = 0; i < N; i++) await writeJson(path.join(outDir, 'cmp', i + '.json'), cmp[i]);
  await fs.mkdir(path.join(outDir, 'info'), { recursive: true });
  for (let i = 0; i < NI; i++) await writeJson(path.join(outDir, 'info', i + '.json'), infoOut[i]);
  status.info = { games: infoCount, hk: Object.keys(hkDetail).length, jp: Object.keys(jpDetail).length };
  log(`詳細資料：${infoCount} 款（港台官方頁面 ${Object.keys(hkDetail).length} 款、日本商店 ${Object.keys(jpDetail).length} 款）`);
  await writeJson(path.join(outDir, 'search.json'), search);
  const MK = lim('MAKER_SHARDS');
  log(`廠商：${await makers.write(outDir, MK)} 家`);
  const outMeta = {
    v: 1,
    updated: now.toISOString(),
    since: meta.since,
    rates,
    ratesDate: meta.ratesDate,
    shards: N,
    infoShards: NI,
    mk: MK,
    rank: rank ? rank.day : '',
    countries: COUNTRIES.map((c) => ({ cc: c.cc, name: c.name, cur: c.cur, fam: c.fam, lang: c.lang, n: saleLists[c.cc].length, ok: prices[c.cc].size > 0 })),
    games: search.length,
    linked: linkedGroups,
    status,
  };
  await writeJson(path.join(outDir, 'meta.json'), outMeta);

  // ── 9. 存回狀態，下次接著用 ──
  await writeJson(S('meta.json'), meta);
  const idsOut = {};
  for (const fam of ['us', 'hk', 'jp']) idsOut[fam] = { ids: famIds(fam), cursor: ids[fam].cursor, hi: ids[fam].hi, ext: ids[fam].ext, passDone: ids[fam].passDone };
  await writeJson(S('ids.json'), idsOut);
  for (const fam of ['us', 'hk', 'jp']) await writeJson(S(`names-${fam}.json`), names[fam]);
  await writeJson(S('us-miss.json'), usMiss);
  await writeJson(S('rank.json'), rankLog);
  await writeJson(S('us-need.json'), [...usNeedNext].sort((a, b) => a - b));
  await writeJson(S('hk-miss.json'), hkMiss);
  await writeJson(S('hk-legacy-img.json'), hkLegacyImg);
  await writeJson(S('detail-hk.json'), hkDetail);
  await writeJson(S('detail-jp.json'), jpDetail);
  for (const c of COUNTRIES) {
    await writeJson(S(`prices-${c.cc}.json`), dumpPrices(prices[c.cc]));
    await writeJson(S(`hist-${c.cc}.json`), hist[c.cc]);
  }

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
