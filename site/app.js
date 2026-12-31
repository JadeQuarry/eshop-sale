// SSShop by Justin：讀取 data/ 底下的資料檔，顯示各地區特價、跨區比價、遊戲詳細資料與收藏。
// 沒有用任何框架，改這個檔案後重新整理網頁就會生效。
(() => {
  'use strict';

  // ───────── 小工具 ─────────
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === false || v == null) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat(3)) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  }
  const svg = (paths, cls) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    s.innerHTML = paths;
    return s;
  };
  const STAR = '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>';
  const CLOSE = '<path d="M6 6l12 12M18 6 6 18"/>';
  const NOPE = '<circle cx="12" cy="12" r="8"/><path d="M6.6 6.6l10.8 10.8"/>';

  // 設定與收藏存在這台裝置的瀏覽器裡
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('esb.' + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('esb.' + k, JSON.stringify(v));
      } catch {
        /* 存不了就算了，功能照常 */
      }
    },
  };

  const S = {
    tab: 'sale', cc: store.get('cc', 'TW'), sort: store.get('sort', 'rank'), plat: store.get('plat', 0),
    zh: false, low: false, best: false, party: false, q: '', sq: '', hideAdult: store.get('hideAdult', true),
    nopes: store.get('nope', []), nopeCodes: new Set(), nopeNames: new Set(),
    rec: false, cat: new Set(), // 篩選：站長推薦、分類標籤
    board: true, // 「特價」頁正在看關注排行（true）還是全部特價（false）。不記住，每次打開都先看關注排行
    scope: store.get('scope', 'sale') === 'all' ? 'all' : 'sale', rankData: null, rankJob: null, // 關注排行：列哪些遊戲、讀到的資料
    favs: new Set(store.get('fav', [])), meta: null, sale: {}, shards: {}, infoShards: {}, search: null, searchNorm: null, limit: 40,
  };

  // ───────── 金額、日期、圖片 ─────────
  const CUR = {
    TWD: ['NT$', 0], HKD: ['HK$', 0], JPY: ['¥', 0], USD: ['US$', 2], CAD: ['CA$', 2], MXN: ['MX$', 2], BRL: ['R$', 2], ARS: ['AR$', 0], CLP: ['CL$', 0], COP: ['CO$', 0], PEN: ['S/', 2],
    GBP: ['£', 2], EUR: ['€', 2], PLN: ['zł ', 2], CZK: ['Kč ', 0], SEK: ['SEK ', 0], NOK: ['NOK ', 0], DKK: ['DKK ', 0], CHF: ['CHF ', 2], ZAR: ['R ', 0], AUD: ['A$', 2], NZD: ['NZ$', 2],
  };
  function money(v, cur) {
    const [sym, dec] = CUR[cur] || [cur + ' ', 2];
    const d = Number.isInteger(v) ? 0 : dec || 2;
    return sym + v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  const country = (cc) => S.meta.countries.find((c) => c.cc === cc);
  const toTwd = (v, cc) => v * S.meta.rates[country(cc).cur];
  const nt = (v) => Math.round(v).toLocaleString('en-US');
  const md = (ms) => {
    const d = new Date(ms);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };
  // 第幾天 → 日期；不是今年的寫出年份（最低價紀錄會跨年）
  const dayText = (day) => {
    const d = new Date(day * 86400000);
    return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/') + md(d);
  };
  function endText(end) {
    if (!end) return { text: '', soon: false };
    const ms = end * 1000 - Date.now();
    if (ms <= 0) return { text: '特價已結束', soon: false };
    const hours = ms / 3600000;
    if (hours < 48) return { text: `剩 ${Math.max(1, Math.floor(hours))} 小時（${md(end * 1000)} 止）`, soon: true };
    return { text: `剩 ${Math.floor(hours / 24)} 天（${md(end * 1000)} 止）`, soon: false };
  }
  const live = (end) => !end || end * 1000 > Date.now(); // 特價還沒結束
  const IMG = {
    e: (r) => 'https://www.nintendo.com/eu/media/images/' + r,
    j: (r) => 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/' + r + '?sw=240',
    h: (r) => 'https://store.nintendo.com.hk/media/catalog/product/' + r,
    n: (r) => 'https://img-eshop.cdn.nintendo.net/i/' + r + '?w=640', // 這個圖片主機只提供 640 以上的寬度
    c: (r) => 'https://images.ctfassets.net/o5v89n4kg6h4/' + r + '?w=240&fm=webp',
    u: (r) => 'https://assets.nintendo.com/image/upload/c_fill,w_240/q_auto/f_auto/' + r,
    a: (r) => 'https://assets.nintendo.eu/image/private/f_auto,q_auto,w_240/' + r,
    l: (r) => 'https://www.nintendo.com/hk/software/img/bnr/' + r, // 香港／臺灣舊清單的宣傳圖（官方商品頁沒有圖時的備用）
    t: (r) => 'https://www.nintendo.com/tw/software/img/bnr/' + r,
  };
  function imgUrl(p) {
    if (!p) return '';
    if (p[1] === ':' && IMG[p[0]]) return IMG[p[0]](p.slice(2));
    return /^https:\/\//.test(p) ? p : '';
  }
  // 同一張圖的備用網址：指定的縮圖尺寸剛好沒有時，改要同一個官方主機上的另一種尺寸
  const IMG_ALT = {
    n: (r) => ['https://img-eshop.cdn.nintendo.net/i/' + r + '?w=1000'],
    j: (r) => [IMG.j(r).replace('?sw=240', '')],
    u: (r) => ['https://assets.nintendo.com/image/upload/q_auto/f_auto/' + r],
    a: (r) => ['https://assets.nintendo.eu/image/private/f_auto,q_auto,w_500/' + r],
    c: (r) => ['https://images.ctfassets.net/o5v89n4kg6h4/' + r],
    l: (r) => [IMG.t(r)],
    t: (r) => [IMG.l(r)],
  };
  function imgUrls(p) {
    const first = imgUrl(p);
    if (!first) return [];
    const alt = p[1] === ':' && IMG_ALT[p[0]] ? IMG_ALT[p[0]](p.slice(2)) : [];
    return [first, ...alt];
  }
  // 縮圖：先放一塊帶首字的色塊，圖片載得到才蓋上去（第一個網址載不到就換備用的，都不行才維持色塊）
  function thumb(packed, title) {
    const t = String(title || '?').trim();
    let hue = 0;
    for (const ch of t) hue = (hue * 31 + ch.codePointAt(0)) % 360;
    const box = h('span', { class: 'thumb', 'aria-hidden': 'true' }, t.charAt(0).toUpperCase());
    box.style.background = `hsl(${hue} 38% 46%)`;
    const urls = S.meta && S.meta.sample ? [] : imgUrls(packed); // 範例資料的圖片網址是假的，不用去載
    if (urls.length) {
      const img = h('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
      let i = 0;
      img.addEventListener('load', () => img.classList.add('ok'));
      img.addEventListener('error', () => {
        i++;
        if (i < urls.length) img.src = urls[i];
        else img.remove();
      });
      img.src = urls[0];
      box.append(img);
    }
    return box;
  }
  const STORE_URL = (cc, lang, id) => {
    if (cc === 'TW') return ''; // 臺灣沒有網頁版商店
    if (cc === 'JP') return `https://store-jp.nintendo.com/item/software/D${id}`;
    return `https://ec.nintendo.com/${cc}/${lang}/titles/${id}`; // 任天堂官方的商品連結，會自動轉到該區的商店頁
  };
  const BASE = 70010000000000;
  // 比對名稱用：不分大小寫、全形半形、重音（é＝e），也不管空白、標點和 ™® 這類符號
  const normQ = (s) => String(s || '').replace(/[™®©℠]/g, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC').toLowerCase().replace(/[\s\-–—:：・·!！?？'’"“”()（）~～,，.。、&/_「」『』《》【】[\]]+/g, '');
  function shardOf(key, n) {
    let x = 0;
    for (let i = 0; i < key.length; i++) x = (x * 31 + key.charCodeAt(i)) >>> 0;
    return x % n;
  }

  // ───────── 讀資料 ─────────
  async function getJson(p) {
    const r = await fetch('data/' + p, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`讀不到 ${p}（${r.status}）`);
    return r.json();
  }
  function loadSale(cc) {
    if (!S.sale[cc]) S.sale[cc] = getJson(`sale/${cc}.json`).catch((e) => ((S.sale[cc] = null), Promise.reject(e)));
    return S.sale[cc];
  }
  async function getEntry(key, depth = 0) {
    const n = shardOf(key, S.meta.shards);
    if (!S.shards[n]) S.shards[n] = getJson(`cmp/${n}.json`).catch((e) => ((S.shards[n] = null), Promise.reject(e)));
    const e = (await S.shards[n])[key];
    if (e && e.r && depth < 2) return getEntry(e.r, depth + 1); // 配對有變動時，舊代碼會指到新的那一筆
    return e && e.c ? { key, ...e } : null;
  }
  // 把一款遊戲在各地區的價格整理成由便宜到貴的列表
  function priceRows(entry) {
    const rows = [];
    for (const c of S.meta.countries) {
      const p = entry.c[c.cc];
      if (!p) continue;
      // base＝這一波特價之前的最低價（-1＝不知道）、baseDay＝那一天、flag＝1 平史低／2 新史低（關注排行的資料沒標籤時只有前四欄）
      const [off, reg, cut, end, base = -1, baseDay = 0, flag = 0] = p;
      const sale = live(end) ? cut : 0; // 過了截止時間就當作恢復原價
      const eff = sale || reg;
      rows.push({ c, id: BASE + off, reg, sale, end, base, baseDay, hl: sale ? flag : 0, eff, twd: eff * S.meta.rates[c.cur] });
    }
    return rows.sort((a, b) => a.twd - b.twd);
  }
  // 史低標籤：現在的特價跟「這一波特價之前」的最低價比，一樣是平史低（1）、更便宜是新史低（2）。管理員關掉「史低」就都不顯示
  const sinceText = () => S.meta.since.replace(/-/g, '/');
  const LOW_NAME = { 1: '平史低', 2: '新史低' };
  const lowTag = (flag) => (!LOW_NAME[flag] || !siteOn('low') ? null
    : h('span', { class: 'tag low' + (flag === 2 ? ' new' : ''), title: `${sinceText()} 開始記錄以來，${flag === 2 ? '比這次特價之前的最低價還便宜' : '跟這次特價之前的最低價一樣'}`, text: LOW_NAME[flag] }));

  // ───────── 隱藏成人向、不喜歡的遊戲 ─────────
  // 成人向是看遊戲名稱裡有沒有這些字眼（不是依分級），所以會有漏網或誤判；開關在「特價」頁
  const ADULT_RE = /hentai|\bsexy?\b|waifu|bikini(?! bottom)|lewd|\bpant(y|ies)\b|uncensored|ecchi|oppai|erotic|naughty|seduc|strip (poker|tease)|\bboobs?\b|busty|\bnud(e|ity)\b|\bnaked\b|\bpin-?up|\bnsfw\b|kinky|\blust(ful)?\b|succub|\bharem\b|adults? only|\b18\+|\br-?18\b|(pretty|hot) girls|dirty little|成人|情色|色情|巨乳|爆乳|性感|脫衣|脱衣|裸體|裸体|全裸|工口|魅魔|エッチ|えっち|おっぱい|セクシー|お色気|サキュバス|アダルト|18禁/i;
  const isAdultName = (...names) => ADULT_RE.test(names.filter(Boolean).join(' '));

  // ───────── 全站設定（管理者決定每種標籤要不要顯示，所有人都一樣） ─────────
  const SITE_TAGS = [
    ['adult', '成人向遊戲', '關掉後，所有人都看不到成人向遊戲，「隱藏成人向」按鈕也會一起消失。', '是看遊戲名稱裡的字眼判斷；漏網或誤判的，可以到那款遊戲的頁面自己標。'],
    ['party', '派對', '關掉後，只拿掉「派對」標籤和篩選按鈕，遊戲照樣顯示。'],
    ['zh', '中文', '關掉後，只拿掉「中文」標籤和「有中文」按鈕，遊戲照樣顯示。'],
    ['low', '史低', '關掉後，只拿掉「新史低」「平史低」標籤和「史低」篩選按鈕，遊戲照樣顯示。'],
    ['tags', '玩家標籤', '關掉後，「評論」分頁不顯示玩家留的標籤，也不能新增。已經留下的不會刪除。'],
  ];
  const strs = (x, max) => (Array.isArray(x) ? x : []).filter((s) => typeof s === 'string' && s).slice(0, max);
  // 把讀到的設定整理成固定的樣子，缺的補空的、不合格的丟掉
  const tidySite = (x) => {
    const o = x && typeof x === 'object' ? x : {};
    const n = o.notice || {};
    const st = o.start || {};
    return {
      off: SITE_TAGS.map(([id]) => id).filter((id) => strs(o.off, 9).includes(id)),
      notice: { text: typeof n.text === 'string' ? n.text.slice(0, 120) : '', until: /^\d{4}-\d\d-\d\d$/.test(n.until) ? n.until : '' },
      block: strs(o.block, 100),
      cats: (Array.isArray(o.cats) ? o.cats : []).filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string' && c.name).slice(0, 12).map((c) => ({ id: c.id, name: c.name.slice(0, 12) })),
      start: { cc: typeof st.cc === 'string' ? st.cc : '', sort: typeof st.sort === 'string' ? st.sort : '' },
    };
  };
  const siteOn = (id) => !S.site.off.includes(id);
  const picked = (prop) => S[prop] && siteOn(prop); // 篩選有按下、而且這種標籤沒有被關掉

  // 管理者替單款遊戲做的標記。同一款遊戲在各地區的代碼都指到同一筆；以前分開標、後來配對成同一款的會合起來看
  const NO_MARK = Object.freeze({ c: [] });
  function indexMarks() {
    S.markIdx = new Map();
    for (const [id, m] of Object.entries(S.marks)) {
      if (!m || typeof m !== 'object' || MAKER.test(id)) continue;
      const codes = [...new Set([id, ...strs(m.k, 20)])];
      const old = codes.map((c) => S.markIdx.get(c)).find(Boolean);
      const x = old || { c: [], codes: [] };
      if (x.a === undefined && (m.a === 0 || m.a === 1)) x.a = m.a;
      if (m.h) x.h = 1;
      if (x.r === undefined && typeof m.r === 'string') x.r = m.r.slice(0, 60);
      x.c = [...new Set([...x.c, ...strs(m.c, 12)])];
      x.codes = [...new Set([...x.codes, ...codes])];
      for (const c of x.codes) S.markIdx.set(c, x);
    }
    const all = [...new Set(S.markIdx.values())].filter((x) => !x.h);
    S.hasRec = all.some((x) => x.r !== undefined);
    S.liveCats = S.site.cats.filter((c) => all.some((x) => x.c.includes(c.id))); // 有套到遊戲上的分類標籤
  }
  const markOf = (...codes) => {
    if (S.markIdx.size) for (const c of codes) if (S.markIdx.has(c)) return S.markIdx.get(c);
    return NO_MARK;
  };
  const markOfRow = (r, cc) => (S.markIdx.size ? markOf(r[11], codeOf(cc, r[0])) : NO_MARK);
  const markOfEntry = (e) => (S.markIdx.size ? markOf(...tagCodes(e)) : NO_MARK);
  // 成人向：管理者標過就照他的，沒標過才看名稱
  const isAdult = (names, m) => m.a === 1 || (m.a !== 0 && isAdultName(...names));
  // 對所有人都當作不存在：管理者隱藏的，或成人向被關掉時的成人向遊戲
  const banned = (names, m) => !!m.h || (!siteOn('adult') && isAdult(names, m));
  const bannedEntry = (e) => S.banIds.has(e.key) || banned(e.n, markOfEntry(e));
  const recTag = (m) => (m.r !== undefined ? h('span', { class: 'tag rec', title: m.r || '站長推薦', text: '推薦' }) : null);
  const catTags = (m) => (m.c.length ? S.site.cats.filter((c) => m.c.includes(c.id)).map((c) => h('span', { class: 'tag cat', text: c.name })) : []);
  // 玩家標籤有沒有碰到擋字清單（不分大小寫、空白與標點）
  const blocked = (text) => {
    const t = normQ(text);
    return S.site.block.some((w) => normQ(w) && t.includes(normQ(w)));
  };

  // 廠商黑名單（管理員設定的）：這家廠商的遊戲對所有人都當作不存在。
  // 所有人都讀得到的設定裡只放廠商代號，不放名稱；哪些遊戲是它的，要查資料檔 mk/（見 scripts/lib/makers.mjs）
  const MAKER = /^mk_([0-9a-z]{1,6})$/;
  const banCodes = () => Object.keys(S.marks).map((k) => S.marks[k] && (MAKER.exec(k) || [])[1]).filter(Boolean);
  const loadMaker = async (code) => {
    const n = parseInt(code, 36) % S.meta.mk;
    if (!S.makers[n]) S.makers[n] = getJson(`mk/${n}.json`).catch((e) => ((S.makers[n] = null), Promise.reject(e)));
    return (await S.makers[n])[code] || null;
  };
  const indexBans = () => { S.banIds = new Set(banCodes().flatMap((c) => S.bans[c] || [])); };
  // 查出黑名單上每一家有哪些遊戲；讀不到的沿用上次的。有變動就回傳 true
  async function loadBans() {
    if (!S.meta || !S.meta.mk) return false;
    const next = {};
    await Promise.all(banCodes().map(async (c) => {
      try {
        next[c] = ((await loadMaker(c)) || { k: [] }).k;
      } catch {
        if (S.bans[c]) next[c] = S.bans[c];
      }
    }));
    const changed = JSON.stringify(Object.entries(next).sort()) !== JSON.stringify(Object.entries(S.bans).sort());
    S.bans = next;
    store.set('bans', next);
    indexBans();
    return changed;
  }

  let siteAt = 0;
  function useSite(site, marks) {
    const next = tidySite(site);
    const m = marks && typeof marks === 'object' ? marks : {};
    const changed = JSON.stringify([next, m]) !== JSON.stringify([S.site, S.marks]);
    S.site = next;
    S.marks = m;
    indexMarks();
    indexBans();
    store.set('site', next);
    store.set('marks', m);
    return changed;
  }
  S.site = tidySite(store.get('site', null));
  S.marks = store.get('marks', null) || {};
  S.makers = {};
  S.bans = store.get('bans', null) || {};
  indexMarks();
  indexBans();
  // 讀最新的全站設定；讀不到（沒網路、額度用完）就沿用上次的
  async function loadSite() {
    const T = playerTags();
    if (!T || !T.getSite) return false;
    siteAt = Date.now();
    try {
      const { site, games } = await T.getSite();
      const changed = useSite(site, games);
      return (await loadBans()) || changed;
    } catch {
      return false;
    }
  }
  function redrawAll() {
    showNotice();
    RENDER[S.tab]();
    refreshFavDot();
    if (game && game.entry) showGame(game.key, game.title, game.img, game.tab);
  }
  // 公告：過了截止日就不顯示；看過按叉叉的人，同一則不再出現
  function showNotice() {
    const { text, until } = S.site.notice;
    const box = $('#notice');
    const over = until && Date.now() > new Date(until + 'T23:59:59').getTime();
    box.hidden = !text || over || store.get('noticeSeen', '') === text;
    if (box.hidden) return;
    box.replaceChildren(h('span', { text }), h('button', { type: 'button', 'aria-label': '關閉公告', onclick: () => { store.set('noticeSeen', text); box.hidden = true; } }, svg(CLOSE)));
  }
  // 不喜歡的遊戲：記下它在各地區的代碼，之後特價、搜尋、收藏都不再顯示。只存在這台裝置。
  const FAM_LETTER = { eu: 'e', us: 'u', hk: 'h', jp: 'j' };
  const codeOf = (cc, off) => {
    const c = S.meta && country(cc);
    return c ? FAM_LETTER[c.fam] + Number(off).toString(36) : '';
  };
  // 同一款的 Switch 版與 Switch 2 版在資料裡是兩筆，名稱一樣的也一起隱藏
  const indexNope = () => {
    S.nopeCodes = new Set(S.nopes.flatMap((x) => x.c));
    S.nopeNames = new Set(S.nopes.flatMap((x) => [x.t, ...strs(x.n, 5)]).map(normQ).filter((t) => t.length > 1));
  };
  const syncNope = () => {
    indexNope();
    store.set('nope', S.nopes);
  };
  S.nopes = (Array.isArray(S.nopes) ? S.nopes : []).filter((x) => x && Array.isArray(x.c));
  indexNope();
  // r 是清單或搜尋資料的一列：key 是遊戲代碼，r[1] 是名稱
  const isNope = (r, key, cc) => S.nopes.length > 0 && (S.nopeCodes.has(key) || (cc !== undefined && S.nopeCodes.has(codeOf(cc, r[0]))) || S.nopeNames.has((r.k ??= normQ(r[1]))));
  function addNope(key, title, cc, off) {
    const item = { t: title || '', c: [...new Set([key, cc ? codeOf(cc, off) : ''].filter(Boolean))] };
    const lost = []; // 原本有收藏的話一起拿掉；按「復原」時要放回來
    const unfav = (k) => {
      if (!S.favs.delete(k)) return;
      lost.push(k);
      store.set('fav', [...S.favs]);
      favChanged(k);
      refreshFavDot();
    };
    S.nopes.push(item);
    syncNope();
    unfav(key);
    // 把它在其他地區的代碼也補記下來，換地區看時一樣不會出現
    getEntry(key).then((e) => {
      if (!e || !S.nopes.includes(item)) return;
      const codes = new Set(item.c);
      if (e.key) codes.add(e.key);
      for (const [c2, p] of Object.entries(e.c || {})) codes.add(codeOf(c2, p[0]));
      codes.delete('');
      item.c = [...codes];
      item.n = e.n.filter(Boolean);
      unfav(e.key);
      syncNope();
    }).catch(() => {});
    return { item, lost };
  }
  function removeNope(item) {
    S.nopes = S.nopes.filter((x) => x !== item);
    syncNope();
  }
  let toastTimer = 0;
  function toast(text, label, onAction) {
    let el = $('#toast');
    if (!el) {
      el = h('div', { id: 'toast', class: 'toast', role: 'status' });
      document.body.append(el);
    }
    el.replaceChildren(h('span', { text }), label ? h('button', { type: 'button', onclick: () => { el.hidden = true; onAction(); } }, label) : null);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 7000);
  }
  // 標為不喜歡：馬上從畫面拿掉，並給一個「復原」的機會
  function dislike(key, title, cc, off) {
    const { item, lost } = addNope(key, title, cc, off);
    const redraw = () => (RENDER[S.tab] === renderSale && saleDom ? updateList(false) : RENDER[S.tab]());
    redraw();
    toast(`已隱藏「${title}」，之後不再顯示`, '復原', () => {
      removeNope(item);
      for (const k of lost) S.favs.add(k);
      if (lost.length) store.set('fav', [...S.favs]);
      lost.forEach(favChanged);
      refreshFavDot();
      redraw();
    });
  }
  const nopeBtn = (key, title, cc, off, cls) =>
    h('button', { type: 'button', class: cls, title: '不喜歡，不再顯示這款遊戲', 'aria-label': `不喜歡「${title}」，不再顯示`, onclick: (ev) => { ev.stopPropagation(); dislike(key, title, cc, off); } }, svg(NOPE));

  // ───────── 收藏 ─────────
  // 選擇國家（pick.js）：價格清單、「最便宜」、「更便宜」的提示、收藏頁、紅點和特價通知都只看選好的國家
  let PICK = null;
  let favStale = false; // 在遊戲頁改選了國家，回到收藏頁時要重畫
  function pickChanged() {
    if (game && game.paintBest) game.paintBest();
    if (S.tab === 'sale' && boardOn()) renderBoard();
    document.querySelectorAll('.hint[data-cc]').forEach((p) => { p.hidden = !PICK.has(p.dataset.cc); }); // 底下的特價清單
    favStale = true;
    refreshFavDot();
    if (PUSH) PUSH.sync();
  }
  const onSaleNow = (e) => Object.entries(e.c).some(([cc, p]) => PICK.has(cc) && p[2] > 0 && live(p[3])); // 有任何一個（選好的）國家在特價
  // 收藏特價通知（push.js）。收藏有變動，登記的清單也跟著更新；加收藏時就已經在特價的要記下來，免得又通知一次
  let PUSH = null;
  async function favChanged(key) {
    if (!PUSH || PUSH.state() !== 'on') return;
    const e = S.favs.has(key) ? await getEntry(key).catch(() => null) : null;
    if (e && onSaleNow(e)) PUSH.know(key);
    PUSH.sync();
  }
  function toggleFav(key, btn) {
    if (S.favs.has(key)) S.favs.delete(key);
    else S.favs.add(key);
    store.set('fav', [...S.favs]);
    favChanged(key);
    if (btn) {
      btn.setAttribute('aria-pressed', String(S.favs.has(key)));
      btn.setAttribute('aria-label', S.favs.has(key) ? '取消收藏' : '加入收藏');
    }
    document.querySelectorAll(`[data-fav="${CSS.escape(key)}"]`).forEach((b) => b.setAttribute('aria-pressed', String(S.favs.has(key))));
    refreshFavDot();
  }
  const starBtn = (key, cls) =>
    h('button', { type: 'button', class: cls, 'data-fav': key, 'aria-pressed': String(S.favs.has(key)), 'aria-label': S.favs.has(key) ? '取消收藏' : '加入收藏', onclick: (ev) => { ev.stopPropagation(); toggleFav(key, ev.currentTarget); } }, svg(STAR));
  // 跨區配對有變動時，遊戲的代碼會換成新的：收藏跟著換，星號才對得上
  function tidyFavs(keys, entries) {
    let moved = false;
    keys.forEach((k, i) => {
      const e = entries[i];
      if (!e || e.key === k || !S.favs.delete(k)) return;
      S.favs.add(e.key);
      moved = true;
    });
    if (moved) store.set('fav', [...S.favs]);
    return moved;
  }
  async function refreshFavDot() {
    const dot = $('#favDot');
    if (!S.favs.size) return (dot.hidden = true);
    try {
      const keys = [...S.favs];
      const entries = await Promise.all(keys.map((k) => getEntry(k).catch(() => null)));
      tidyFavs(keys, entries);
      dot.hidden = !entries.some((e) => e && !bannedEntry(e) && onSaleNow(e));
    } catch {
      dot.hidden = true;
    }
  }

  // ───────── 特價清單 ─────────
  // 「關注排行」：照本月關注排行的名次（特價清單每一列的最後一欄，沒進排行是 0），沒進排行的排在後面、照折扣最多。沒選過排序的人預設用它
  const SORTS = [['rank', '關注排行'], ['pct', '折扣最多'], ['price', '價格最低'], ['end', '即將結束'], ['new', '最新開始'], ['name', '依名稱']];
  let saleDom = null;
  let observer = null;

  // 「說明」分頁只有管理員看得到，所以這句也放在特價頁最下面
  const UNOFFICIAL = '這是個人使用的非官方工具，與任天堂無關，價格一律以商店實際顯示為準。';
  const footNote = () => h('p', { class: 'foot-note', text: UNOFFICIAL });

  function renderSale() {
    if (boardOn()) return renderBoard();
    const view = $('#view');
    const regions = h('div', { class: 'regions', role: 'group', 'aria-label': '選擇地區' },
      S.meta.countries.map((c) =>
        h('button', { type: 'button', class: 'region', 'data-cc': c.cc, 'aria-pressed': String(c.cc === S.cc), disabled: !c.ok, title: c.ok ? null : '這次更新沒有取得這個地區的資料', onclick: () => pickRegion(c.cc) },
          h('span', { class: 'cc', text: c.cc }), c.name, h('span', { class: 'n', text: c.ok ? c.n.toLocaleString('en-US') : '—' }))));
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': '主機' },
      [[0, '全部'], [1, 'Switch'], [2, 'Switch 2']].map(([v, label]) =>
        h('button', { type: 'button', 'aria-pressed': String(S.plat === v), onclick: () => { S.plat = v; store.set('plat', v); seg.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === v))); updateList(true); } }, label)));
    const sort = h('select', { class: 'select', id: 'sortBy', 'aria-label': '排序方式', onchange: (ev) => { S.sort = ev.target.value; store.set('sort', S.sort); updateList(true); } },
      SORTS.map(([v, label]) => h('option', { value: v, selected: S.sort === v }, label)));
    const toggle = (prop, label, title) =>
      h('button', { type: 'button', class: 'toggle', title, 'aria-pressed': String(S[prop]), onclick: (ev) => { S[prop] = !S[prop]; ev.currentTarget.setAttribute('aria-pressed', String(S[prop])); updateList(true); } }, label);
    const input = h('input', { type: 'search', id: 'saleFilter', placeholder: '在這個地區的特價裡找遊戲', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': '在這個地區的特價裡找遊戲', value: S.q,
      oninput: (ev) => { S.q = ev.target.value; updateList(true); } });
    const extra = h('span', { class: 'extra' }); // 站長推薦、分類標籤的篩選（由 drawExtra 填）
    const filters = h('div', { class: 'filters' }, seg, sort,
      siteOn('zh') ? toggle('zh', '有中文', '只看標示有中文或推定有中文的遊戲') : null,
      siteOn('party') ? toggle('party', '派對', '只看任天堂官方類型列為派對的遊戲') : null,
      siteOn('low') ? toggle('low', '史低', '只看新史低、平史低的遊戲') : null,
      toggle('best', '這區最便宜', '只看在這個地區買最划算的遊戲'), extra,
      !siteOn('adult') ? null : h('button', { type: 'button', class: 'toggle', title: '依遊戲名稱裡的字眼與站長的標記判斷，可能有漏網或誤判', 'aria-pressed': String(S.hideAdult), onclick: (ev) => { S.hideAdult = !S.hideAdult; store.set('hideAdult', S.hideAdult); ev.currentTarget.setAttribute('aria-pressed', String(S.hideAdult)); updateList(true); } }, '隱藏成人向'),
      h('div', { class: 'field' }, input));
    const count = h('p', { class: 'count', 'aria-live': 'polite' });
    const list = h('ul', { class: 'list' });
    const sentinel = h('div', { class: 'sentinel' });
    saleDom = { regions, count, list, sentinel, extra, sig: '' };
    view.replaceChildren(switcher(), regions, filters, count, list, sentinel, footNote());
    if (observer) observer.disconnect();
    observer = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) growList(); }, { rootMargin: '600px' }) : null;
    if (observer) observer.observe(sentinel);
    const cur = regions.querySelector('[aria-pressed="true"]');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
    updateList(true);
  }

  function pickRegion(cc) {
    S.cc = cc;
    store.set('cc', cc);
    saleDom.regions.querySelectorAll('.region').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cc === cc)));
    updateList(true);
  }

  // 有被推薦的遊戲、有套到遊戲上的分類標籤，才會出現對應的篩選按鈕
  function drawExtra() {
    const sig = JSON.stringify([S.hasRec, S.liveCats]);
    if (saleDom.sig === sig) return;
    saleDom.sig = sig;
    const btn = (label, title, on, flip) => h('button', { type: 'button', class: 'toggle', title, 'aria-pressed': String(on()), onclick: (ev) => { flip(); ev.currentTarget.setAttribute('aria-pressed', String(on())); updateList(true); } }, label);
    saleDom.extra.replaceChildren(
      ...(S.hasRec ? [btn('推薦', '只看站長推薦的遊戲', () => S.rec, () => { S.rec = !S.rec; })] : []),
      ...S.liveCats.map((c) => btn(c.name, `只看標了「${c.name}」的遊戲`, () => S.cat.has(c.id), () => (S.cat.has(c.id) ? S.cat.delete(c.id) : S.cat.add(c.id)))));
  }

  let viewRows = [];
  async function updateList(reset) {
    if (!saleDom) return;
    drawExtra();
    const cc = S.cc;
    const c = country(cc) || S.meta.countries.find((x) => x.ok);
    if (!c) return;
    if (c.cc !== cc) return pickRegion(c.cc);
    if (reset) S.limit = 40;
    let data;
    try {
      if (!(S.sale[cc] && S.sale[cc].items)) {
        saleDom.count.textContent = `正在讀取${c.name}的特價清單…`;
        saleDom.list.replaceChildren();
        viewRows = []; // 讀取期間清單是空的，會觸發「往下載入更多」；清掉才不會把上一個地區的遊戲接上來
      }
      data = await loadSale(cc);
      S.sale[cc] = data;
    } catch (e) {
      if (!saleDom) return;
      saleDom.list.replaceChildren(h('li', { class: 'state' }, h('b', null, '讀不到這個地區的資料'), '請檢查網路後再試一次。'));
      saleDom.count.textContent = '';
      return;
    }
    if (cc !== S.cc || S.tab !== 'sale' || !saleDom) return; // 讀取途中已經切到別處
    const q = normQ(S.q);
    const pct = (r) => 1 - r[5] / r[4];
    // 不喜歡的遊戲、管理者關掉的成人向遊戲當作不存在；其他的依篩選決定
    const shown = data.items.filter((r) => live(r[6]) && !S.banIds.has(r[11]) && !isNope(r, r[11], cc) && !banned([r[1], r[2], r[14]], markOfRow(r, cc)));
    const cats = S.liveCats.filter((x) => S.cat.has(x.id));
    const marked = (r) => {
      if (!(S.rec && S.hasRec) && !cats.length) return true;
      const m = markOfRow(r, cc);
      return (!(S.rec && S.hasRec) || m.r !== undefined) && cats.every((x) => m.c.includes(x.id));
    };
    const rows = shown.filter((r) => marked(r) && (!S.hideAdult || !isAdult([r[1], r[2], r[14]], markOfRow(r, cc))) && (!S.plat || r[8] === S.plat) && (!picked('zh') || r[9] > 0) && (!picked('low') || r[10]) && (!picked('party') || r[15] === 1) && (!S.best || !r[12]) && (!q || normQ(r[1] + r[2] + (r[14] || '')).includes(q)));
    const by = {
      rank: (a, b) => (a[16] || 1e9) - (b[16] || 1e9) || pct(b) - pct(a) || a[5] - b[5], // 舊資料沒有這一欄，當作沒名次
      pct: (a, b) => pct(b) - pct(a) || a[5] - b[5],
      price: (a, b) => a[5] - b[5],
      end: (a, b) => (a[6] || 9e12) - (b[6] || 9e12),
      new: (a, b) => b[7] - a[7],
      name: (a, b) => a[1].localeCompare(b[1], 'zh-Hant'),
    };
    viewRows = rows.sort(by[S.sort] || by.rank);
    saleDom.count.textContent = rows.length === shown.length
      ? `${c.name}特價中 ${rows.length.toLocaleString('en-US')} 款`
      : `${c.name}特價中 ${shown.length.toLocaleString('en-US')} 款，符合條件 ${rows.length.toLocaleString('en-US')} 款`;
    if (!rows.length) {
      const msg = !data.items.length
        ? [h('b', null, `${c.name}目前沒有可顯示的特價`), '可能是這個地區的遊戲名稱來源暫時讀不到，可以先看其他地區。']
        : [h('b', null, '沒有符合條件的遊戲'), '試著放寬篩選條件，或清空搜尋文字。'];
      saleDom.list.replaceChildren(h('li', { class: 'state' }, msg));
      return;
    }
    saleDom.list.replaceChildren(...viewRows.slice(0, S.limit).map((r) => card(r, c)));
  }
  function growList() {
    if (S.tab !== 'sale' || !saleDom || S.limit >= viewRows.length) return;
    const c = country(S.cc);
    const next = viewRows.slice(S.limit, S.limit + 40);
    S.limit += next.length;
    saleDom.list.append(...next.map((r) => card(r, c)));
  }

  // ───────── 關注排行 ─────────
  // 名次由 rank.json 提供（每天記下官方商店的人氣順序，見 scripts/lib/rank.mjs）；要不要顯示、排第幾，篩選完才在這裡算
  // 只列本月。檔案裡也有今日（d）、本週（w），想放回來可以照 SSShop PC 的寫法
  const BOARD_DAYS = 30, BOARD_SIZE = 50;
  let boardDom = null;
  const boardOn = () => S.board && !!S.meta.rank;
  function loadRank() {
    if (!S.rankJob) S.rankJob = getJson('rank.json').then((d) => (S.rankData = d)).catch((e) => ((S.rankJob = null), Promise.reject(e)));
    return S.rankJob;
  }
  const switcher = () => (!S.meta.rank ? '' : h('div', { class: 'modes', role: 'group', 'aria-label': '特價頁要看什麼' },
    [[true, '關注排行'], [false, '全部特價']].map(([v, label]) =>
      h('button', { type: 'button', 'aria-pressed': String(boardOn() === v), onclick: () => { if (boardOn() === v) return; S.board = v; renderSale(); window.scrollTo(0, 0); } }, label))));
  function renderBoard() {
    if (observer) observer.disconnect();
    saleDom = null;
    const seg = (label, prop, list) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, list.map(([v, text]) =>
      h('button', { type: 'button', 'aria-pressed': String(S[prop] === v), onclick: (ev) => { S[prop] = v; store.set(prop, v); [...ev.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget))); paintBoard(); } }, text)));
    boardDom = { count: h('p', { class: 'count', 'aria-live': 'polite' }), list: h('ul', { class: 'list' }), note: h('p', { class: 'board-note' }) };
    $('#view').replaceChildren(switcher(), h('div', { class: 'filters' },
      seg('列哪些遊戲', 'scope', [['sale', '特價中'], ['all', '全部遊戲']]),
      !siteOn('adult') ? null : h('button', { type: 'button', class: 'toggle', title: '依遊戲名稱裡的字眼與站長的標記判斷，可能有漏網或誤判', 'aria-pressed': String(S.hideAdult), onclick: (ev) => { S.hideAdult = !S.hideAdult; store.set('hideAdult', S.hideAdult); ev.currentTarget.setAttribute('aria-pressed', String(S.hideAdult)); paintBoard(); } }, '隱藏成人向')),
      boardDom.count, boardDom.list, boardDom.note, footNote());
    paintBoard();
  }
  async function paintBoard() {
    const dom = boardDom;
    if (!S.rankData) {
      dom.count.textContent = '正在讀取排行…';
      try {
        await loadRank();
      } catch {
        if (dom !== boardDom || S.tab !== 'sale' || !boardOn()) return;
        dom.count.textContent = '';
        return dom.list.replaceChildren(h('li', { class: 'state' }, h('b', null, '讀不到排行'), '請檢查網路後再試一次。'));
      }
      if (dom !== boardDom || S.tab !== 'sale' || !boardOn()) return; // 讀取途中已經切到別處
    }
    const { G, day, m: { now, prev, days } } = S.rankData;
    const sale = S.scope === 'sale';
    const ok = (id) => G[id] && boardShows(id, G[id], sale);
    const nameOf = (id) => normQ(G[id].n.find(Boolean)) || id;
    // 同名的（例如 Switch 版和 Switch 2 版）只列名次高的那個，後面的遞補
    const pick = (ids) => {
      const seen = new Set();
      return ids.filter((id) => ok(id) && !seen.has(nameOf(id)) && seen.add(nameOf(id))).slice(0, BOARD_SIZE);
    };
    const top = pick(now);
    const was = prev && new Map(pick(prev).map((id, i) => [nameOf(id), i]));
    dom.count.textContent = `本月排行（${md(Date.parse(day + 'T12:00'))}）・${sale ? '特價中' : '全部遊戲'}前 ${top.length} 名`;
    dom.list.replaceChildren(...(top.length ? top.map((id, i) => {
      const li = boardCard(id, G[id], sale, !was ? null : move(was.has(nameOf(id)) ? was.get(nameOf(id)) - i : null));
      li.prepend(h('span', { class: 'pos' + (i < 3 ? ' top3' : ''), 'aria-label': `第 ${i + 1} 名`, text: String(i + 1) }));
      return li;
    }) : [h('li', { class: 'state' }, h('b', null, '排行裡沒有符合的遊戲'), PICK.list() ? '目前只看你選的國家，可以到遊戲頁的「選擇國家」多選幾個。' : '等下一次更新就會有新的排行。')]));
    dom.note.replaceChildren(`本月是最近 ${BOARD_DAYS} 天的平均${days < BOARD_DAYS ? `，目前累積 ${days} 天` : ''}。`,
      was ? `升降是跟再前面 ${BOARD_DAYS} 天比。` : `滿 ${BOARD_DAYS} 天後開始標出升降。`,
      h('br'), '名次依日本、美國任天堂商店的人氣順序計算，不是銷售數字，也不是本站的收藏數。不列免費遊戲。');
  }
  // 升降：正的是上升幾名、負的是下降幾名、0 沒變、null 是上一期不在前 50 名
  const move = (n) => (n === null ? h('span', { class: 'move new', text: '新進榜' })
    : n === 0 ? h('span', { class: 'move', 'aria-label': '名次沒變', text: '—' })
      : h('span', { class: 'move ' + (n > 0 ? 'up' : 'down'), 'aria-label': `${n > 0 ? '上升' : '下降'} ${Math.abs(n)} 名`, text: `${n > 0 ? '▲' : '▼'}${Math.abs(n)}` }));
  const boardShows = (key, e, sale) => !isNope([key, ...e.n], key) && !e.n.some((n) => n && S.nopeNames.has(normQ(n))) && !bannedEntry({ key, ...e })
    && (!S.hideAdult || !isAdult(e.n, markOfEntry({ key, ...e }))) && (!sale || onSaleNow(e));
  // 特價中的：列出特價的國家裡最便宜的；全部遊戲：列出最便宜的國家，不管有沒有特價。都只看選好的國家
  function boardCard(key, e, sale, moved) {
    const title = e.n.find(Boolean) || '';
    const sub = e.n.find((n) => n && normQ(n) !== normQ(title));
    const mark = markOfEntry({ key, ...e });
    const rows = priceRows(e).filter((x) => x.eff > 0);
    const mine = rows.filter((x) => PICK.has(x.c.cc));
    const x = (sale ? mine.find((r) => r.sale) : mine[0]) || rows[0];
    const cheap = mine[0];
    const when = x && x.sale ? endText(x.end) : { text: '' };
    const li = h('li', { class: 'card' },
      h('button', { type: 'button', class: 'card-main', onclick: () => openGame(key, title, e.i) },
        thumb(e.i, title),
        h('span', { class: 'info' }, h('span', { class: 'title', text: title }), sub ? h('span', { class: 'sub', text: sub }) : null),
        !x ? h('span', { class: 'price' }) : h('span', { class: 'price' },
          h('span', { class: 'nt' }, h('small', null, x.c.cur === 'TWD' ? 'NT$' : '約 NT$'), nt(x.twd)),
          h('span', { class: 'local' }, x.c.cur === 'TWD' ? null : money(x.eff, x.c.cur) + ' ', x.sale ? h('s', null, money(x.reg, x.c.cur)) : null)),
        h('span', { class: 'foot' }, moved,
          x && x.sale ? h('span', { class: 'tag pct', text: `−${Math.round((1 - x.sale / x.reg) * 100)}%` }) : null,
          x ? lowTag(x.hl) : null,
          x ? h('span', { class: 'tag', title: sale ? '特價的國家裡最便宜的' : '各國裡最便宜的', text: `${x.c.name}最便宜` }) : null,
          e.y ? partyTag() : null, recTag(mark), catTags(mark), e.p === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : null,
          when.text ? h('span', { class: 'when' + (when.soon ? ' soon' : ''), text: when.text }) : null)),
      starBtn(key, 'star'), nopeBtn(key, title, undefined, undefined, 'nope'));
    if (mark.r) li.append(h('p', { class: 'hint say' }, h('b', null, '站長：'), mark.r));
    if (x && cheap && cheap.twd < x.twd * 0.99) li.append(h('p', { class: 'hint' }, h('span', { class: 'cc', text: cheap.c.cc }), `${cheap.c.name}沒特價也更便宜：約 NT$`, h('b', null, nt(cheap.twd))));
    return li;
  }

  const partyTag = () => (siteOn('party') ? h('span', { class: 'tag party', title: '任天堂官方類型列為派對遊戲', text: '派對' }) : null);

  function card(r, c) {
    const [, title, sub, img, reg, sale, end, , plat, z, lw, key, bestCC, bestTwd, , party] = r;
    const pct = Math.round((1 - sale / reg) * 100);
    const when = endText(end);
    const isTw = c.cur === 'TWD';
    const mark = markOfRow(r, c.cc);
    const main = h('button', { type: 'button', class: 'card-main', onclick: () => openGame(key, title, img) },
      thumb(img, title),
      h('span', { class: 'info' },
        h('span', { class: 'title', text: title }),
        sub ? h('span', { class: 'sub', text: sub }) : null),
      h('span', { class: 'price' },
        h('span', { class: 'nt' }, h('small', null, isTw ? 'NT$' : '約 NT$'), nt(toTwd(sale, c.cc))),
        h('span', { class: 'local' }, isTw ? null : money(sale, c.cur) + ' ', h('s', null, money(reg, c.cur)))),
      h('span', { class: 'foot' },
        h('span', { class: 'tag pct', text: `−${pct}%` }),
        lowTag(lw),
        !siteOn('zh') ? null : z === 1 ? h('span', { class: 'tag zh', title: '資料標示有中文', text: '中文' }) : z === 2 ? h('span', { class: 'tag zh maybe', title: '依其他地區版本或中文商品名推定，購買前請確認', text: '中文？' }) : null,
        party ? partyTag() : null, recTag(mark), catTags(mark),
        plat === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : null,
        when.text ? h('span', { class: 'when' + (when.soon ? ' soon' : ''), text: when.text }) : null));
    const li = h('li', { class: 'card' }, main, starBtn(key, 'star'), nopeBtn(key, title, c.cc, r[0], 'nope'));
    if (mark.r) li.append(h('p', { class: 'hint say' }, h('b', null, '站長：'), mark.r));
    if (bestCC) {
      const b = country(bestCC);
      li.append(h('p', { class: 'hint', 'data-cc': bestCC, hidden: !PICK.has(bestCC) }, h('span', { class: 'cc', text: bestCC }), `${b ? b.name : bestCC}更便宜：約 NT$`, h('b', null, nt(bestTwd))));
    }
    return li;
  }

  // ───────── 遊戲頁面（價格／語言／評論／資訊／畫面） ─────────
  // 點進一款遊戲後蓋在清單上面的一整頁。網址會變成 #g/代碼，所以手機的返回手勢會回到清單，也可以把網址存起來直接開。
  // 左上角的返回、看圖的叉叉都是自己把畫面收起來，不要改成叫瀏覽器「上一頁」（history.back）：
  // iPhone 把網頁從背景叫回來之後，瀏覽器有時不理「上一頁」，等它的話就會卡在遊戲頁出不去。
  const GTABS = [['price', '價格'], ['lang', '語言'], ['review', '評論'], ['info', '資訊'], ['shots', '畫面']];
  const BACK = '<path d="M15 5l-7 7 7 7"/>';
  const PLAYICON = '<path d="M9 7.5v9l7-4.5z"/>';
  let game = null; // 目前開著的遊戲：{ key, entry, info, title, img, tab, panel }
  let lastFocus = null;

  function getInfo(key) {
    const n = S.meta.infoShards;
    if (!n) return Promise.resolve(null); // 資料還是舊格式（沒有詳細資料）
    const i = shardOf(key, n);
    if (!S.infoShards[i]) S.infoShards[i] = getJson(`info/${i}.json`).catch((e) => ((S.infoShards[i] = null), Promise.reject(e)));
    return S.infoShards[i].then((d) => d[key] || null);
  }
  const routeOf = () => {
    const m = location.hash.match(/^#g\/([^/]+)(?:\/p(\d+))?$/);
    if (!m) return null;
    let key = m[1];
    try {
      key = decodeURIComponent(m[1]);
    } catch {
      /* 網址裡的代碼不合法就照原樣用 */
    }
    return { key, photo: m[2] === undefined ? -1 : Number(m[2]) };
  };
  // 瀏覽器的上一頁紀錄：打開遊戲頁疊一層、放大看圖再疊一層，手機的返回手勢才會一層一層退。
  // 自己收起畫面時只改網址，那一層留給下一次用，所以最多兩層。layer＝現在在第幾層
  const layerNow = () => (history.state && history.state.layer) || 0;
  let layer = layerNow();
  // 改網址。want＝至少要在第幾層，不到的話往上疊一層
  function setHash(hash, want = 0) {
    try {
      const at = layerNow();
      if (want > at) {
        if (!history.state) history.replaceState({ layer: 0 }, ''); // 底下那一頁也記上層數，退回來的時候才認得
        history.pushState({ layer: at + 1 }, '', hash);
      } else history.replaceState(history.state, '', hash);
    } catch {
      /* 有些環境不能改網址，功能照常 */
    }
    layer = layerNow();
  }
  const gameHash = () => '#g/' + encodeURIComponent(game.key);
  // 網址變了（手機的返回手勢、從通知點進來、手動改網址）之後，讓畫面跟上
  function syncRoute() {
    const back = history.state && layerNow() < layer; // 往回退了一層（通知或手動改的網址沒有記層數，不算）
    layer = layerNow();
    const r = routeOf();
    if (r && back) {
      // 退到的那一層可能是早就關掉的遊戲，所以不看網址：只收起最上面的，再把網址改成跟畫面一樣
      if (!$('#viewer').hidden) hideViewer();
      else if (game) hideGame();
      return setHash(game ? gameHash() : '#' + S.tab);
    }
    if (r) {
      if (!game || game.key !== r.key) showGame(r.key, '', '');
      if (r.photo >= 0) showViewer(r.photo);
      else hideViewer();
      return;
    }
    hideViewer();
    if (game) hideGame();
    const t = location.hash.slice(1);
    if (RENDER[t] && t !== S.tab) go(t, false);
  }
  function openGame(key, title, img) {
    lastFocus = document.activeElement;
    setHash('#g/' + encodeURIComponent(key), 1);
    showGame(key, title, img);
  }
  function closeGame() {
    hideGame();
    setHash('#' + S.tab);
  }
  function hideGame() {
    game = null;
    $('#game').hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
    if (favStale && S.tab === 'fav') {
      const y = window.scrollY;
      renderFav().then(() => window.scrollTo(0, y));
    }
    favStale = false;
  }

  const officialUrl = (entry, prefer) => {
    for (const cc of [...(prefer || []), 'HK', 'JP', 'US', 'GB', ...S.meta.countries.map((c) => c.cc)]) {
      const p = entry.c[cc];
      const c = country(cc);
      if (!p || !c) continue;
      const url = STORE_URL(cc, c.lang, BASE + p[0]);
      if (url) return { url, c };
    }
    return null;
  };
  const extLink = (href, cls, ...kids) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: cls }, ...kids);

  // 返回、關閉用的按鈕：手指一放開就動作，不等瀏覽器補上「點擊」。iPhone 主畫面的網頁有時會漏掉那一下，看起來就像按了沒反應
  function quickBtn(props, act, icon) {
    const btn = h('button', { type: 'button', ...props, onclick: act }, icon);
    btn.addEventListener('touchend', (ev) => {
      const { clientX: x, clientY: y } = ev.changedTouches[0];
      const r = btn.getBoundingClientRect();
      if (!ev.cancelable || ev.touches.length || x < r.left || x > r.right || y < r.top || y > r.bottom) return; // 正在捲動，或手指滑開了
      ev.preventDefault(); // 不要再補點擊，不然畫面收起來之後會點到底下的東西
      act();
    });
    return btn;
  }

  async function showGame(key, title, img, tab, keep) {
    const keepTop = keep ? $('#game').scrollTop : 0;
    const keepId = keep && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.set : '';
    const me = (game = { key, entry: null, info: undefined, title: title || '', img: img || '', tab: tab || 'price' });
    const body = $('#gameBody');
    const backBtn = quickBtn({ class: 'icon-btn', 'aria-label': '返回' }, closeGame, svg(BACK));
    const top = (t, k, name) =>
      h('header', { class: 'gtop' }, backBtn, h('p', { class: 'gtop-title', text: t }),
        h('div', { class: 'gtop-actions' }, k ? starBtn(k, 'icon-btn') : null,
          k ? h('button', { type: 'button', class: 'icon-btn nope-btn', title: '不喜歡，不再顯示這款遊戲', 'aria-label': `不喜歡「${name}」，不再顯示`, onclick: () => { closeGame(); dislike(k, name); } }, svg(NOPE)) : null));
    const headBox = (t, alt, image, chips, best) =>
      h('section', { class: 'ghead' }, thumb(image, t),
        h('div', { class: 'ghead-text' }, h('h2', { id: 'gameTitle', text: t }), alt ? h('p', { class: 'alt', text: alt }) : null, chips && chips.length ? h('p', { class: 'chips' }, chips) : null),
        best || null);
    if (!keep) {
      body.replaceChildren(top(me.title, null, ''), headBox(me.title, '', me.img, null, null), h('p', { class: 'state', text: '正在讀取這款遊戲的資料…' }));
      $('#game').hidden = false;
      $('#game').scrollTop = 0;
      document.body.style.overflow = 'hidden';
      backBtn.focus();
    }

    let entry;
    try {
      entry = await getEntry(key);
    } catch {
      entry = undefined;
    }
    if (game !== me) return; // 讀取途中已經關掉或換了一款
    if (!entry) {
      body.replaceChildren(top(me.title, null, ''), headBox(me.title, '', me.img, null, null),
        h('p', { class: 'state' }, h('b', null, entry === null ? '找不到這款遊戲的資料' : '讀不到這款遊戲的資料'), entry === null ? '可能已經下架，或資料更新後代碼有變動。' : '請檢查網路後再試一次。'));
      return;
    }
    const admin = canAdmin();
    if (bannedEntry(entry) && !admin) { // 直接開網址也一樣看不到（管理員還是能打開，才有辦法恢復）
      body.replaceChildren(top('', null, ''), h('p', { class: 'state' }, h('b', null, '這款遊戲沒有開放顯示'), '可以按左上角返回，看其他遊戲。'));
      return;
    }
    me.entry = entry;
    // 三種語言的名稱去掉重複的（例如英文名和日文名一樣，或中文商品名裡已經附了英文名）
    const names = [];
    for (const n of entry.n) if (n && !names.some((x) => normQ(x).includes(normQ(n)))) names.push(n);
    const main = names[0] || me.title || '';
    me.title = main;
    me.names = entry.n;
    const rows = priceRows(entry);
    me.rows = rows;
    const mark = markOfEntry(entry);
    const saleTag = h('span', { class: 'tag pct', text: '特價中' });
    const chips = [
      entry.p === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : h('span', { class: 'tag', text: 'Switch' }),
      !siteOn('zh') ? null : entry.z === 1 ? h('span', { class: 'tag zh', text: '有中文' }) : entry.z === 2 ? h('span', { class: 'tag zh maybe', text: '可能有中文' }) : null,
      entry.y ? partyTag() : null, recTag(mark), ...catTags(mark),
      saleTag,
    ];
    const best = h('p', { class: 'gbest' });
    me.paintBest = () => {
      const near = rows.filter((x) => PICK.has(x.c.cc)); // 有選國家的話，只看選好的
      const x = near.find((r) => r.eff > 0) || near[0];
      saleTag.hidden = !near.some((r) => r.sale);
      best.hidden = !x;
      if (x) {
        best.replaceChildren('最便宜：', h('span', { class: 'cc', text: x.c.cc }), ` ${x.c.name}　`, h('span', { class: 'nt' }, h('small', null, x.c.cur === 'TWD' ? 'NT$' : '約 NT$'), nt(x.twd)),
          x.sale ? h('span', { class: 'pct', text: ` −${Math.round((1 - x.sale / x.reg) * 100)}%` }) : '');
      }
    };
    me.paintBest();
    const panel = h('div', { class: 'gpanel', role: 'tabpanel', id: 'gpanel', tabindex: '0' });
    me.panel = panel;
    const tabs = h('div', { class: 'gtabs', role: 'tablist', 'aria-label': '遊戲資料' },
      GTABS.map(([id, label]) => h('button', { type: 'button', role: 'tab', id: 'gtab-' + id, 'data-gtab': id, 'aria-controls': 'gpanel', 'aria-selected': String(id === me.tab), tabindex: id === me.tab ? '0' : '-1', onclick: () => pickGameTab(id) }, label)));
    tabs.addEventListener('keydown', (ev) => {
      const i = GTABS.findIndex(([id]) => id === me.tab);
      const next = ev.key === 'ArrowRight' ? i + 1 : ev.key === 'ArrowLeft' ? i - 1 : -1;
      if (next < 0 || next >= GTABS.length) return;
      ev.preventDefault();
      pickGameTab(GTABS[next][0]);
      tabs.querySelector('[aria-selected="true"]').focus();
    });
    const note = h('div', { class: 'gmark' }, bannedEntry(entry) ? h('p', { class: 'gone' }, h('b', null, '其他人看不到這款遊戲'), mark.h ? '你把它隱藏了，在下面可以恢復。' : S.banIds.has(entry.key) ? '它的廠商在「廠商黑名單」上，到「管理員設定」可以拿掉。' : '它是成人向，而成人向目前是關掉的。') : null,
      mark.r ? h('p', { class: 'gsay' }, h('b', null, '站長推薦：'), mark.r) : null);
    // 管理員在這一頁改了標記之後，重畫上半部與底下的清單
    const redo = () => {
      if (game !== me) return;
      showGame(me.key, main, me.img, me.tab, true);
      if (S.tab === 'sale' && saleDom) updateList(false);
      else RENDER[S.tab]();
      refreshFavDot();
    };
    body.replaceChildren(top(main, entry.key, main), headBox(main, names.slice(1).join(' ／ '), entry.i || me.img, chips, best), note, admin ? gameAdmin(entry, redo, keep) : '', tabs, panel);
    if (keep) { // 剛在管理區按過東西：停在原來的位置，不要跳走
      $('#game').scrollTop = keepTop;
      const el = keepId && body.querySelector(`[data-set="${keepId}"]`);
      if (el) el.focus({ preventScroll: true });
    } else backBtn.focus();
    renderGameTab();
    // 語言、資訊、畫面要另外讀一個小檔；讀到之後，如果正停在那幾個分頁就重畫
    let info;
    try {
      info = (await getInfo(entry.key)) || (entry.key === key ? null : await getInfo(key));
    } catch {
      info = false; // 讀取失敗（null 則是「沒有這款的資料」）
    }
    if (game !== me) return;
    me.info = info;
    if (me.tab !== 'price' && me.tab !== 'review') renderGameTab();
    const r = routeOf();
    if (r && r.photo >= 0 && r.key === me.key) showViewer(r.photo); // 直接開「某一張截圖」的網址時，等資料到了再顯示
  }
  function pickGameTab(id) {
    if (!game || !game.panel) return;
    game.tab = id;
    document.querySelectorAll('.gtabs [role="tab"]').forEach((b) => {
      const on = b.dataset.gtab === id;
      b.setAttribute('aria-selected', String(on));
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    renderGameTab();
  }
  function renderGameTab() {
    const g = game;
    if (!g || !g.panel) return;
    g.panel.setAttribute('aria-labelledby', 'gtab-' + g.tab);
    const needInfo = g.tab === 'lang' || g.tab === 'info' || g.tab === 'shots';
    if (needInfo && g.info === undefined) return g.panel.replaceChildren(h('p', { class: 'state', text: '正在讀取…' }));
    const make = { price: pricePanel, lang: langPanel, review: reviewPanel, info: infoPanel, shots: shotsPanel }[g.tab] || pricePanel;
    g.panel.replaceChildren(...[].concat(make(g)).filter(Boolean));
  }
  // 沒有詳細資料時的說明（讀取失敗、這款還沒補到、整批資料還沒產生）
  function noInfo(g, what) {
    const off = officialUrl(g.entry);
    return h('div', { class: 'gnote' },
      h('p', null, h('b', null, g.info === false ? '讀不到這款遊戲的詳細資料' : `這款遊戲還沒有${what}資料`),
        g.info === false ? '請檢查網路後再試一次。' : '詳細資料是從任天堂官方商品頁一款一款讀的，特價中的遊戲會先補，其餘之後幾次更新會陸續補上。'),
      off ? extLink(off.url, 'btn-link', `到${off.c.name}的官方商品頁看 ↗`) : null);
  }

  // ── 價格：各地區由便宜排到貴（可以選要列哪些國家，pick.js）──
  function pricePanel(g) {
    const entry = g.entry;
    const rows = g.rows;
    const draw = (part) => h('ol', { class: 'rows' }, part.map((x, i) => {
      const pct = x.sale ? Math.round((1 - x.sale / x.reg) * 100) : 0;
      const url = STORE_URL(x.c.cc, x.c.lang, x.id);
      const mark = siteOn('low') ? LOW_NAME[x.hl] : '';
      // 特價中：這次特價之前的最低價（新史低也寫，看得出便宜多少）；沒特價：紀錄裡出現過的最低價
      const before = x.base >= 0 && (x.base < x.eff - 1e-6 || (mark && x.hl === 2));
      return h('li', { class: 'row' + (x === part.find((r) => r.eff > 0) ? ' best' : '') + (x.c.cc === S.cc ? ' here' : '') },
        h('span', { class: 'rank', text: String(i + 1) }),
        h('span', { class: 'where' }, h('span', { class: 'cc', text: x.c.cc }), x.c.name,
          url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `開啟${x.c.name}的商店頁面` }, '商店頁 ↗') : null),
        h('span', { class: 'nt' }, h('small', null, x.c.cur === 'TWD' ? 'NT$' : '約 NT$'), nt(x.twd)),
        h('span', { class: 'detail' },
          x.sale ? [h('span', null, money(x.sale, x.c.cur), ' ', h('s', null, money(x.reg, x.c.cur))), h('span', { class: 'pct', text: `−${pct}%` }), x.end ? h('span', null, `至 ${md(x.end * 1000)}`) : null] : h('span', null, x.reg > 0 ? money(x.reg, x.c.cur) : '免費', x.reg > 0 ? '（原價）' : ''),
          mark ? h('span', { class: 'lowmark', text: mark }) : null,
          before ? h('span', null, `${x.sale ? '之前最低' : '最低紀錄'} ${money(x.base, x.c.cur)}（${dayText(x.baseDay)}）`) : null));
    }));
    const [pickBtn, pickPanel, list] = PICK.view(rows, draw);
    const foot = h('div', { class: 'gfoot' },
      h('p', null, `共 ${rows.length} 個地區有販售。台幣金額依 ${S.meta.ratesDate || ''} 匯率換算，未含刷卡海外手續費，實際以商店結帳金額為準。`),
      entry.z === 2 ? h('p', null, '「可能有中文」是依其他地區版本或中文商品名推定，購買前請再確認。') : null,
      h('p', null, '各地區的帳號與付款限制不同，部分地區（例如日本）不接受海外發行的信用卡，購買前請先確認。'),
      !siteOn('low') ? null : h('p', null, `新史低、平史低是跟 ${sinceText()} 開始記錄以來、這次特價之前的最低價比；之前沒有特價紀錄可以比的不會標。`,
        entry.n[1] ? ['更早的價格可以到 ', extLink(`https://www.dekudeals.com/search?q=${encodeURIComponent(entry.n[1])}`, 'more-link', 'Deku Deals ↗'), ' 查（英文網站，有美國等地區更久以前的價格）。'] : null),
      rows.length < 4 ? h('p', null, '只列出已確認是同一款遊戲的地區。各區商品編號不同，名稱對不上的地區暫時不會出現在這裡。') : null);
    return [h('section', { class: 'gsec' }, h('div', { class: 'pickhead' }, h('h3', null, '各地區的價格'), pickBtn), pickPanel, list), foot];
  }

  // ── 語言：各地區版本對應的語言 ──
  const LANG_NAME = { 'zh-Hant': '繁體中文', 'zh-Hans': '簡體中文', zh: '中文', ja: '日文', en: '英文', ko: '韓文', fr: '法文', de: '德文', es: '西班牙文', it: '義大利文', pt: '葡萄牙文', ru: '俄文', nl: '荷蘭文' };
  let langNamer;
  function langName(code) {
    if (LANG_NAME[code]) return LANG_NAME[code];
    if (langNamer === undefined) {
      try {
        langNamer = new Intl.DisplayNames(['zh-Hant'], { type: 'language' });
      } catch {
        langNamer = null;
      }
    }
    if (langNamer && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(code)) {
      try {
        const n = langNamer.of(code);
        if (n && n !== code) return n;
      } catch {
        /* 不認得的代碼就照原樣顯示 */
      }
    }
    return code.charAt(0).toUpperCase() + code.slice(1);
  }
  const VERSIONS = [['h', 'hk', '港台版', '臺灣、香港'], ['e', 'eu', '歐洲版', '歐洲、澳洲、紐西蘭、南非'], ['u', 'us', '美洲版', '美國、加拿大與中南美洲'], ['j', 'jp', '日本版', '日本']];
  function langPanel(g) {
    const L = (g.info && g.info.L) || {};
    const fams = new Set(g.rows.map((x) => x.c.fam));
    const vers = VERSIONS.filter(([, fam]) => fams.has(fam));
    const known = vers.filter(([k]) => L[k] && L[k].length);
    const zhOf = (list) => (list.includes('zh-Hant') ? 3 : list.includes('zh-Hans') ? 2 : list.includes('zh') ? 1 : 0);
    const withZh = known.filter(([k]) => zhOf(L[k]) > 0);
    let verdict;
    if (withZh.length) {
      const bestKind = Math.max(...withZh.map(([k]) => zhOf(L[k])));
      verdict = h('div', { class: 'verdict yes' }, h('b', null, bestKind === 3 ? '有繁體中文' : bestKind === 2 ? '有簡體中文（沒有標示繁體）' : '有中文'),
        h('span', null, `有中文的版本：${withZh.map(([, , name]) => name).join('、')}`));
    } else if (known.length) {
      const missing = vers.filter(([k]) => !(L[k] && L[k].length));
      verdict = h('div', { class: 'verdict no' }, h('b', null, '沒有標示中文'),
        h('span', null, `依${known.map(([, , name]) => name).join('、')}的官方資料。${missing.length ? `${missing.map(([, , name]) => name).join('、')}還沒有語言資料。` : ''}`));
    } else {
      verdict = h('div', { class: 'verdict' }, h('b', null, g.entry.z === 1 ? '資料標示有中文' : g.entry.z === 2 ? '可能有中文' : '還沒有語言資料'),
        h('span', null, g.entry.z === 2 ? '依其他地區版本或中文商品名推定，購買前請再確認。' : g.info === false ? '讀不到詳細資料，請檢查網路後再試一次。' : '各版本的完整語言清單之後幾次更新會陸續補上。'));
    }
    const blocks = vers.map(([k, , name, where]) => {
      const list = L[k] || [];
      return h('section', { class: 'lang-ver' },
        h('h3', null, name, h('small', null, where)),
        list.length
          ? h('ul', { class: 'langs' }, list.map((c) => h('li', { class: /^zh/.test(c) ? 'zh' : null, text: langName(c) })))
          : h('p', { class: 'muted', text: '還沒有這個版本的語言資料' }));
    });
    return [verdict, ...blocks,
      h('div', { class: 'gfoot' }, h('p', null, '同一款遊戲在不同地區的版本，內建的語言可能不一樣；這裡列的是各區官方商品頁標示的內容，購買前請以商店頁面為準。'))];
  }

  // ── 評論上半部：玩家標籤（大家自己打字留下的，所有人都看得到；資料存取在 tags.js） ──
  let tagStore; // undefined＝還沒判斷；null＝沒有設定資料庫，不顯示這一區
  function playerTags() {
    if (tagStore === undefined) {
      const T = window.SSTags;
      const cfg = window.SSSHOP_CONFIG || {};
      tagStore = !T ? null : S.meta.sample ? T.demo() : cfg.apiKey && cfg.projectId ? T.firebase({ ...cfg, store }) : null;
    }
    return tagStore;
  }
  const TAG_ERR = {
    bad: () => `標籤要有字，而且最多 ${window.SSTags.MAX_CHARS} 個字。`,
    full: () => `這款遊戲你已經留了 ${window.SSTags.MAX_MINE} 個標籤，先按掉一個再加。`,
    quota: () => '今天的免費用量用完了，明天再試。',
    net: () => '連不上，請檢查網路後再試一次。',
  };
  const tagErr = (e) => (TAG_ERR[e && e.kind] || (() => '標籤沒有存成功，請稍後再試一次。'))();
  const tagCodes = (entry) => [...new Set([entry.key, ...Object.entries(entry.c).map(([cc, p]) => codeOf(cc, p[0]))].filter(Boolean))];
  function tagSection(g) {
    const T = playerTags();
    if (!T || !siteOn('tags')) return null;
    const { MAX_CHARS, MAX_MINE } = window.SSTags;
    const codes = tagCodes(g.entry);
    const chips = h('ul', { class: 'ptags' });
    const say = h('p', { class: 'ptag-say', role: 'status' });
    let busy = false;
    const act = async (job, done) => {
      if (busy) return false;
      busy = true;
      say.textContent = '';
      box.classList.add('busy');
      try {
        draw(await job());
        if (done) say.textContent = done;
        return true;
      } catch (e) {
        say.textContent = tagErr(e);
        return false;
      } finally {
        busy = false;
        box.classList.remove('busy');
      }
    };
    const draw = (all) => {
      const list = all.filter((x) => !blocked(x.t));
      chips.replaceChildren(...(list.length ? list.slice(0, 60).map((x) => h('li', null,
        h('button', { type: 'button', class: 'ptag', 'aria-pressed': String(x.mine), title: x.mine ? '你留的，再按一次收回' : '我也覺得，加一票', 'aria-label': `${x.t}，${x.n} 人${x.mine ? '，包含你，按一下收回' : '，按一下加一票'}`,
          onclick: () => act(() => (x.mine ? T.remove(codes, x.t) : T.add(codes, x.t))) }, x.t, h('b', { text: String(x.n) })),
        T.isAdmin() ? h('button', { type: 'button', class: 'ptag-del', 'aria-label': `刪除所有人留的「${x.t}」`, title: '管理者：刪除所有人留的這個標籤', onclick: () => act(() => T.purge(codes, x.t), `已刪除「${x.t}」`) }, svg(CLOSE)) : null))
        : [h('li', { class: 'muted', text: '還沒有人留下標籤，來當第一個。' })]));
    };
    const input = h('input', { type: 'text', id: 'ptagInput', maxlength: String(MAX_CHARS), placeholder: '例如：適合新手', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': `自訂標籤，最多 ${MAX_CHARS} 個字` });
    const form = h('form', { class: 'ptag-form', hidden: true, onsubmit: async (ev) => {
      ev.preventDefault();
      if (blocked(input.value)) {
        say.textContent = '這個標籤不能用，換個說法試試。';
        return input.focus();
      }
      if (await act(() => T.add(codes, input.value), '已留下標籤')) {
        input.value = '';
        open(false);
      } else input.focus();
    } }, input, h('button', { type: 'submit', class: 'ptag-ok' }, '留下'), h('button', { type: 'button', class: 'ptag-no', onclick: () => { say.textContent = ''; open(false); } }, '取消'));
    const addBtn = h('button', { type: 'button', class: 'ptag-add', 'aria-expanded': 'false', onclick: () => open(true) }, '＋ 新增標籤');
    const open = (on) => {
      form.hidden = !on;
      addBtn.hidden = on;
      addBtn.setAttribute('aria-expanded', String(on));
      (on ? input : addBtn).focus();
    };
    const box = h('section', { class: 'gsec ptag-box' }, h('h3', null, '玩家標籤'), chips, addBtn, form, say,
      h('p', { class: 'ptag-hint', text: T.demo ? `這是預覽，標籤是範例，不會存下來。正式版的標籤所有人都看得到。` : `所有人都看得到，不會顯示是誰留的，請不要寫姓名、電話。最多 ${MAX_CHARS} 個字、一款遊戲最多留 ${MAX_MINE} 個；點別人的標籤可以加一票，點自己的可以收回。` }));
    chips.replaceChildren(h('li', { class: 'muted', text: '正在讀取標籤…' }));
    T.list(codes).then(draw).catch((e) => {
      chips.replaceChildren(h('li', { class: 'muted', text: e && e.kind === 'quota' ? TAG_ERR.quota() : '讀不到標籤，請檢查網路後再試一次。' }));
    });
    return box;
  }

  // ── 評論：任天堂商店沒有玩家評論，改放常用的評價來源 ──
  function reviewPanel(g) {
    const [zh, en, ja] = g.names || [];
    const local = zh || en || ja || g.title;
    const latin = en || zh || ja || g.title;
    const q = encodeURIComponent;
    const link = (href, name, desc, term) =>
      extLink(href, 'rev', h('b', null, name, h('i', { 'aria-hidden': 'true' }, '↗')), h('span', null, desc), h('small', null, `搜尋：${term}`));
    const tags = tagSection(g);
    return [
      tags,
      tags ? h('h3', { class: 'rev-head', text: '外部評價' }) : null,
      h('p', { class: 'gintro' }, '任天堂商店沒有玩家評論。下面幾個是常用的評價來源，點了會開新分頁，直接搜尋這款遊戲。'),
      h('div', { class: 'revs' },
        link(`https://www.google.com/search?q=${q(local + ' site:gamer.com.tw')}`, '巴哈姆特', '中文玩家的討論、心得與攻略（用 Google 找巴哈姆特站內的文章）', local),
        link(`https://www.metacritic.com/search/${q(latin)}/?category=13`, 'Metacritic', '媒體評分與玩家評分（英文）', latin),
        link(`https://www.youtube.com/results?search_query=${q(local + ' Switch 評價')}`, 'YouTube', '實機畫面與評測影片', local + ' Switch 評價')),
      h('div', { class: 'gfoot' }, h('p', null, '這些是外部網站，內容與本工具無關。')),
    ];
  }

  // ── 資訊：官方商品頁的基本資料 ──
  const MODE_NAME = [[1, 'TV 模式'], [2, '桌上模式'], [4, '手提模式']];
  const FEAT_NAME = [[1, '雲端存檔（需加入 Nintendo Switch Online）'], [2, '有體驗版'], [4, 'amiibo'], [8, '可出借給家庭成員'], [16, '有遊戲內購買'], [32, '觸控螢幕']];
  function infoPanel(g) {
    const d = g.info;
    if (!d) return noInfo(g, '詳細');
    const src0 = (d.src || '')[0];
    const off = officialUrl(g.entry, src0 === 'h' ? ['HK'] : src0 === 'j' ? ['JP'] : ['GB', 'DE', 'AU']);
    const row = (k, v) => (v ? h('div', { class: 'kv' }, h('dt', null, k), h('dd', null, v)) : null);
    const modes = MODE_NAME.filter(([bit]) => d.pm & bit).map(([, n]) => n);
    const feats = FEAT_NAME.filter(([bit]) => d.f & bit).map(([, n]) => n);
    if (d.dlc) feats.push(`追加內容 ${d.dlc} 件`);
    const players = [d.pl ? `${d.pl} 人` : '', d.plw ? `鄰近主機通訊 ${d.plw} 人` : '', d.plo ? `網路通訊 ${d.plo} 人` : ''].filter(Boolean);
    const size = d.sz ? (d.sz2 ? `${d.sz}（在 Switch 2 上 ${d.sz2}）` : d.sz) : '';
    const SRC = { h: '任天堂香港官方商品頁', e: '任天堂歐洲官方資料', j: '日本 My Nintendo Store 商品頁' };
    const src = [...(d.src || 'h')].map((k) => SRC[k]).filter(Boolean).join('、');
    return [
      d.t || d.d
        ? h('section', { class: 'gdesc' }, d.t ? h('h3', { text: d.t }) : null, d.d ? h('p', { lang: d.dl === 'en' ? 'en' : null, text: d.d }) : null,
          off ? extLink(off.url, 'more-link', '看完整介紹（任天堂官方頁面）↗') : null)
        : off ? h('section', { class: 'gdesc' }, h('p', { class: 'muted', text: '這款遊戲沒有中文或英文的官方簡介。' }), extLink(off.url, 'more-link', `到${off.c.name}的官方商品頁看介紹 ↗`)) : null,
      h('dl', { class: 'kvs' },
        row('發售日', d.rd ? d.rd.replace(/-/g, '/') : ''),
        row('廠商', d.pub),
        row('開發商', d.dev),
        row('類型', d.g && d.g.length ? d.g.join('、') : ''),
        row('平台', g.entry.p === 2 ? 'Nintendo Switch 2' : 'Nintendo Switch'),
        row('需要空間', size),
        row('遊玩人數', players.join('　')),
        row('遊玩模式', modes.join('、')),
        row('功能', feats.length ? h('ul', { class: 'feats' }, feats.map((f) => h('li', { text: f }))) : ''),
        row('年齡分級', [d.ag ? `${d.ag} 歲以上（香港）` : '', d.agj ? `${d.agj} 歲以上（日本）` : '', d.ar ? `${d.ar}（歐洲）` : ''].filter(Boolean).join('、'))),
      h('div', { class: 'gfoot' }, h('p', null, `資料來源：${src}（排在前面的優先）。發售日、容量等可能因地區而不同，以各區商店頁面為準。`)),
    ];
  }

  // ── 畫面：官方截圖與預告片 ──
  // 截圖有兩種來源：港台官方頁面的（eShop 圖片主機上的檔名）與日本商店的（「j:路徑」）。big＝放大檢視用的尺寸
  const shotUrl = (s, big) =>
    s.startsWith('j:')
      ? `https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/${s.slice(2)}?sw=${big ? 1280 : 640}`
      : `https://img-eshop.cdn.nintendo.net/i/${s}.jpg?w=${big ? 1000 : 640}`;
  function shotsPanel(g) {
    const d = g.info;
    const shots = (d && d.s) || [];
    const videos = (d && d.v) || [];
    if (!shots.length && !videos.length) {
      // 沒有畫面的原因有好幾種，照實說明，不要一律寫「之後會補上」
      const note = (off, title, text) => h('div', { class: 'gnote' }, h('p', null, h('b', null, title), text),
        off ? extLink(off.url, 'btn-link', `到${off.c.name}的官方商品頁看 ↗`) : null);
      if (d && d.ag) {
        return note(officialUrl(g.entry, ['HK', 'TW']), '這款遊戲的畫面要到官方頁面看',
          `任天堂香港的官方頁面把它列為 ${d.ag} 歲以上，要先確認年齡才看得到內容，所以這裡不顯示畫面。`);
      }
      if (d && d.agj) {
        return note(officialUrl(g.entry, ['JP']), '這款遊戲的畫面要到官方頁面看',
          `日本任天堂商店把它列為 ${d.agj} 歲以上（CERO Z），要先確認年齡才看得到內容，所以這裡不顯示畫面。`);
      }
      const src = (d && d.src) || '';
      if (/[hj]/.test(src)) return note(officialUrl(g.entry, src.includes('h') ? ['HK'] : ['JP']), '官方商品頁沒有提供畫面', '這款遊戲的官方商品頁上沒有放遊戲畫面或預告片。');
      const fams = new Set(g.rows.map((x) => x.c.fam));
      if (d && !fams.has('hk') && !fams.has('jp')) {
        return note(officialUrl(g.entry), '這款遊戲沒有畫面資料', '遊戲畫面是從港台與日本的官方商品頁讀的；這款遊戲只在其他地區販售，那些地區的官方資料沒有附畫面。');
      }
      return noInfo(g, '畫面');
    }
    const pic = (hash, i) => {
      if (S.meta.sample) { // 範例資料的圖片網址是假的：放一塊色塊示意
        const box = h('div', { class: 'shot sample', text: `範例畫面 ${i + 1}` });
        let hue = 0;
        for (const ch of hash.slice(-12)) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
        box.style.background = `hsl(${hue} 38% 46%)`;
        return box;
      }
      const img = h('img', { alt: `遊戲畫面 ${i + 1}`, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
      const btn = h('button', { type: 'button', class: 'shot', 'aria-label': `放大第 ${i + 1} 張畫面`, onclick: () => openViewer(i) }, img);
      let tried = false;
      img.addEventListener('load', () => img.classList.add('ok'));
      img.addEventListener('error', () => {
        if (tried) return btn.remove();
        tried = true;
        img.src = shotUrl(hash, true); // 小尺寸載不到就改用大尺寸
      });
      img.src = shotUrl(hash, false);
      return btn;
    };
    return [
      videos.length
        ? h('section', { class: 'gsec' }, h('h3', null, '預告片'),
          h('div', { class: 'videos' }, videos.map((id, i) =>
            extLink(`https://www.youtube.com/watch?v=${id}`, 'video', S.meta.sample ? null : h('img', { src: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }), svg(PLAYICON, 'play'), h('span', { class: 'sr', text: `在 YouTube 播放預告片 ${i + 1}` })))))
        : null,
      shots.length ? h('section', { class: 'gsec' }, h('h3', null, `遊戲畫面（${shots.length} 張）`), h('div', { class: 'shots' }, shots.map(pic))) : null,
      shots.length ? h('div', { class: 'gfoot' }, h('p', null, '點圖片可以放大')) : null,
    ];
  }

  // 截圖放大：左右滑動或按兩側切換，用返回手勢或按叉叉回到遊戲頁
  let viewerStep = null; // 放大檢視開著時：換上一張（-1）或下一張（1），給方向鍵用
  function openViewer(i) {
    if (!game) return;
    setHash(`${gameHash()}/p${i}`, 2);
    showViewer(i);
  }
  function closeViewer() {
    if ($('#viewer').hidden) return;
    hideViewer();
    if (game) setHash(gameHash());
  }
  function hideViewer() {
    const v = $('#viewer');
    if (v.hidden) return;
    v.hidden = true;
    v.replaceChildren();
    viewerStep = null;
  }
  function showViewer(i) {
    const shots = (game && game.info && game.info.s) || [];
    const v = $('#viewer');
    if (!shots.length) return hideViewer(); // 資料還沒讀到（例如直接開這個網址）就先不顯示
    const n = shots.length;
    let cur = Math.min(Math.max(0, i), n - 1);
    const img = h('img', { alt: '', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => { // 大尺寸載不到就改用小尺寸
      const small = shotUrl(shots[cur], false);
      if (img.src !== small) img.src = small;
    });
    const count = h('p', { class: 'vcount', 'aria-live': 'polite' });
    const show = (k) => {
      cur = (k + n) % n;
      img.src = shotUrl(shots[cur], true);
      img.alt = `遊戲畫面 ${cur + 1}`;
      count.textContent = `${cur + 1} / ${n}`;
      if (game) setHash(`${gameHash()}/p${cur}`);
    };
    const prev = h('button', { type: 'button', class: 'vnav prev', 'aria-label': '上一張', onclick: () => show(cur - 1) }, svg(BACK));
    const next = h('button', { type: 'button', class: 'vnav next', 'aria-label': '下一張', onclick: () => show(cur + 1) }, svg(BACK));
    const close = quickBtn({ class: 'vclose', 'aria-label': '關閉' }, closeViewer, svg(CLOSE));
    let x0 = null;
    const stage = h('div', { class: 'vstage', onclick: (ev) => { if (ev.target === stage) closeViewer(); } }, img);
    stage.addEventListener('touchstart', (ev) => { x0 = ev.touches.length === 1 ? ev.touches[0].clientX : null; }, { passive: true });
    stage.addEventListener('touchend', (ev) => {
      if (x0 === null) return;
      const dx = ev.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 45) show(cur + (dx < 0 ? 1 : -1));
    }, { passive: true });
    v.replaceChildren(stage, n > 1 ? prev : '', n > 1 ? next : '', close, count);
    v.hidden = false;
    show(cur);
    close.focus();
    viewerStep = (d) => show(cur + d);
  }

  // ───────── 搜尋比價 ─────────
  async function renderSearch() {
    const view = $('#view');
    const out = h('div', { class: 'rowlist' });
    const count = h('p', { class: 'count', 'aria-live': 'polite' });
    const input = h('input', { type: 'search', id: 'searchAll', placeholder: '輸入遊戲名稱（中文、英文、日文都可以）', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': '搜尋所有遊戲', value: S.sq,
      oninput: (ev) => { S.sq = ev.target.value; run(); } });
    view.replaceChildren(h('div', { class: 'filters' }, h('div', { class: 'field' }, input)), count, out);
    function run() {
      const q = normQ(S.sq);
      if (!S.search) return;
      if (q.length < 2) {
        count.textContent = `可以搜尋 ${S.search.length.toLocaleString('en-US')} 款遊戲，不限於特價中的。`;
        out.replaceChildren(h('p', { class: 'state' }, '輸入兩個字以上開始搜尋，點遊戲就能看各地區的價格。'));
        return;
      }
      const hits = [];
      for (let i = 0; i < S.search.length && hits.length < 80; i++) {
        const r = S.search[i];
        if (S.searchNorm[i].includes(q) && !S.banIds.has(r[0]) && !isNope(r, r[0])) {
          const m = markOf(r[0]);
          if (!banned([r[1], r[2]], m) && !(S.hideAdult && isAdult([r[1], r[2]], m))) hits.push(r);
        }
      }
      count.textContent = hits.length >= 80 ? '符合的遊戲很多，先顯示前 80 款，可以再多打幾個字。' : `找到 ${hits.length} 款`;
      if (!hits.length) return out.replaceChildren(h('p', { class: 'state' }, h('b', null, '找不到符合的遊戲'), '換個寫法試試，例如改用英文原名。'));
      out.replaceChildren(...hits.map(([key, title, alt, plat, party]) =>
        h('div', { class: 'card' },
          h('button', { type: 'button', class: 'result', onclick: () => openGame(key, title, '') },
            h('span', { class: 'title', text: title }),
            h('span', { class: 'meta' }, alt ? h('span', { text: alt }) : null, party ? partyTag() : null, recTag(markOf(key)), catTags(markOf(key)), plat === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : null)),
          starBtn(key, 'star'))));
    }
    if (!S.search) {
      count.textContent = '正在讀取遊戲清單…';
      try {
        S.search = await getJson('search.json');
        S.searchNorm = S.search.map((r) => normQ(r[1] + r[2]));
      } catch {
        count.textContent = '';
        out.replaceChildren(h('p', { class: 'state' }, h('b', null, '讀不到遊戲清單'), '請檢查網路後再試一次。'));
        return;
      }
    }
    if (S.tab === 'search') run();
  }

  // ───────── 收藏 ─────────
  // 「不喜歡的遊戲」清單：放在收藏頁最下面，可以一款一款恢復顯示
  function nopeSection() {
    const list = S.nopes.filter((x) => !banned([x.t], markOf(...x.c)) && !x.c.some((c) => S.banIds.has(c)));
    if (!list.length) return null;
    return h('section', { class: 'nopes' },
      h('h2', null, `不喜歡的遊戲（${list.length} 款，已不再顯示）`),
      h('ul', null, list.reverse().map((item) =>
        h('li', null, h('span', { text: item.t || '（沒有名稱）' }),
          h('button', { type: 'button', class: 'toggle', onclick: () => { removeNope(item); renderFav(); } }, '恢復顯示')))));
  }
  async function renderFav() {
    const view = $('#view');
    const keys = [...S.favs].filter((k) => !S.nopeCodes.has(k));
    const empty = () => view.replaceChildren(PUSH ? PUSH.box() : '', h('p', { class: 'state' }, h('b', null, '還沒有收藏的遊戲'), '在清單或比價畫面按星號就會收進這裡，之後打開就能看到它們在各地區有沒有特價。'), nopeSection() || '');
    if (!keys.length) return empty();
    view.replaceChildren(h('p', { class: 'state', text: '正在整理收藏的遊戲…' }));
    const entries = await Promise.all(keys.map((k) => getEntry(k).catch(() => undefined)));
    if (S.tab !== 'fav') return;
    if (tidyFavs(keys, entries)) return renderFav();
    const found = keys.map((k, i) => ({ k, e: entries[i] })).filter(({ e }) => !e || !bannedEntry(e));
    if (!found.length) return empty();
    const items = found.map(({ k, e }) => {
      if (!e) return { k, e, onSale: 0, twd: Infinity };
      const rows = priceRows(e).filter((x) => PICK.has(x.c.cc));
      const best = rows.find((x) => x.eff > 0) || rows[0];
      return { k, e, rows, best, onSale: rows.filter((x) => x.sale).length, twd: best ? best.twd : Infinity };
    }).sort((a, b) => (b.onSale > 0) - (a.onSale > 0) || a.twd - b.twd);
    const total = items.filter((x) => x.onSale).length;
    view.replaceChildren(
      h('p', { class: 'count', text: `收藏 ${items.length} 款，其中 ${total} 款現在有地區在特價${PICK.list() ? `（只看你選的 ${PICK.list().length} 個國家）` : ''}` }),
      PUSH ? PUSH.box() : '',
      h('div', { class: 'rowlist' }, items.map(({ k, e, best, onSale }) => {
        if (!e) {
          return h('div', { class: 'card' },
            h('div', { class: 'result' }, h('span', { class: 'title', text: '這款遊戲目前沒有資料' }), h('span', { class: 'meta', text: '可能已下架，或暫時讀不到。按右邊星號可以移除。' })),
            starBtn(k, 'star'));
        }
        const name = e.n.find(Boolean) || '';
        return h('div', { class: 'card' },
          h('button', { type: 'button', class: 'result', onclick: () => openGame(e.key, name, e.i) },
            h('span', { class: 'title', text: name }),
            h('span', { class: 'meta' },
              best ? h('span', null, '最便宜：', h('span', { class: 'cc' }, best.c.cc), ` ${best.c.name} ${best.c.cur === 'TWD' ? '' : '約 '}NT$`, h('b', null, nt(best.twd))) : null,
              best ? lowTag(best.hl) : null, // 最便宜那一區是新史低／平史低
              e.y ? partyTag() : null, recTag(markOfEntry(e)), catTags(markOfEntry(e)),
              onSale ? h('span', { class: 'onsale', text: `${onSale} 個地區特價中` }) : h('span', { text: best ? '目前沒有特價' : '你選的國家沒有販售' }))),
          starBtn(k, 'star'));
      })),
      nopeSection() || '');
  }

  // 玩家標籤的說明（放在說明頁）
  function tagAbout() {
    return h('section', null, h('h2', null, '玩家標籤'),
      h('ul', null,
        h('li', null, '在遊戲頁面的「評論」分頁可以自己打字留標籤，所有打開這個網頁的人都看得到，但不會顯示是誰留的。'),
        h('li', null, '不用註冊。第一次留標籤時會自動產生一個匿名代碼存在這台裝置裡，用來讓你收回自己的標籤；清除瀏覽器資料後就收不回了。'),
        h('li', null, '請不要留下姓名、電話等個人資料。不當的標籤會由管理者刪除。')));
  }

  // ───────── 管理員設定 ─────────
  // 只有資料庫 admins 裡有這台裝置代碼的人看得到內容，也只有他們改得動（由資料庫的安全規則把關，不是靠畫面藏起來）。
  // 還沒設定過的裝置：網址後面加 #admin，或連點左上角的 SSShop 五下，會看到這台裝置的代碼。
  const canAdmin = () => {
    const T = playerTags();
    return !!(T && T.getSite && T.isAdmin());
  };
  // 「說明」和「管理員設定」兩個分頁只給管理員看
  const showAdminTabs = () => {
    for (const id of ['#aboutTab', '#adminTab']) $(id).hidden = !canAdmin();
  };
  async function renderAdmin() {
    const view = $('#view');
    const T = playerTags();
    if (!T || !T.getSite) return view.replaceChildren(h('p', { class: 'state' }, h('b', null, '這裡沒有管理功能'), '預覽版不會連到資料庫。'));
    view.replaceChildren(h('p', { class: 'state', text: '正在確認這台裝置…' }));
    let me;
    try {
      me = await T.checkAdmin();
      if (me.admin) await loadSite();
    } catch (e) {
      if (S.tab !== 'admin') return;
      return view.replaceChildren(h('p', { class: 'state' }, h('b', null, '現在沒辦法確認'), tagErr(e)), h('p', { class: 'center' }, h('button', { type: 'button', class: 'toggle', onclick: renderAdmin }, '再試一次')));
    }
    showAdminTabs();
    if (S.tab !== 'admin') return;
    if (!me.admin) {
      return view.replaceChildren(h('div', { class: 'prose' }, h('section', null, h('h2', null, '管理員設定'),
        h('p', null, '這台裝置還不是管理員。網站主人把下面的代碼加進資料庫之後，再按「重新確認」就能使用。'),
        h('p', { class: 'dev-code' }, h('code', { text: me.uid }), h('button', { type: 'button', class: 'toggle', onclick: async (ev) => {
          const b = ev.currentTarget;
          try {
            await navigator.clipboard.writeText(me.uid);
            b.textContent = '已複製';
          } catch {
            b.textContent = '請長按代碼複製';
          }
        } }, '複製代碼')),
        h('p', { class: 'muted' }, '這個代碼只用來認這台裝置的這個瀏覽器，不是密碼。清除瀏覽資料後會換一個。'),
        h('p', null, h('button', { type: 'button', class: 'toggle', onclick: renderAdmin }, '重新確認')))));
    }
    drawAdmin(view, T);
  }
  const saveErr = (e) => (e && e.kind === 'denied' ? '這台裝置沒有管理員權限，沒有改到。' : e && (e.kind === 'quota' || e.kind === 'net') ? `沒有改到。${tagErr(e)}` : '沒有存成功，請稍後再試一次。');
  const switchRow = (id, name, desc, on, onclick) =>
    h('li', null, h('button', { type: 'button', class: 'set', role: 'switch', 'data-set': id, 'aria-checked': String(on), onclick },
      h('span', { class: 'set-text' }, h('b', { text: name }), [].concat(desc).filter(Boolean).map((t) => h('span', { text: t }))), h('i', { class: 'sw', 'aria-hidden': 'true' })));
  // 一個可收合的設定區塊，自己有一行儲存結果；save(要改的內容, 成功時的話) 成功會回傳 true
  function adminGroup(T, title, open, build) {
    const say = h('p', { class: 'set-say', role: 'status' });
    let busy = false;
    const run = async (job, done) => {
      if (busy) return false;
      busy = true;
      say.textContent = '儲存中…';
      try {
        await job();
        say.textContent = done;
        return true;
      } catch (e) {
        say.textContent = saveErr(e);
        return false;
      } finally {
        busy = false;
      }
    };
    const save = (patch, done) => run(async () => {
      await T.setSite(patch);
      useSite({ ...S.site, ...patch }, S.marks);
      showNotice();
    }, done);
    const body = h('div', { class: 'set-body' });
    build(body, { save, run, say });
    return h('details', { class: 'set-group', open }, h('summary', null, title), body, say);
  }
  function drawAdmin(view, T) {
    const LATER = '其他人下次打開網站就會生效。';
    const switches = adminGroup(T, '標籤開關', true, (body, { save }) => {
      body.append(h('ul', { class: 'sets' }, SITE_TAGS.map(([id, name, desc, more]) => switchRow(id, name, [desc, more], siteOn(id), async (ev) => {
        const btn = ev.currentTarget;
        const off = siteOn(id) ? [...S.site.off, id] : S.site.off.filter((x) => x !== id);
        btn.setAttribute('aria-checked', String(!off.includes(id)));
        if (await save({ off }, `已儲存：「${name}」${off.includes(id) ? '已關掉' : '已打開'}。${LATER}`)) refreshFavDot();
        else btn.setAttribute('aria-checked', String(siteOn(id)));
      }))));
    });

    const notice = adminGroup(T, '網站公告', false, (body, { save, say }) => {
      const text = h('input', { type: 'text', id: 'noticeText', maxlength: '80', placeholder: '例如：聖誕特價到 1/6', autocomplete: 'off', value: S.site.notice.text });
      const until = h('input', { type: 'date', id: 'noticeUntil', value: S.site.notice.until });
      body.append(h('p', { class: 'muted', text: '顯示在網站最上面，最多 80 個字。看過的人可以按叉叉關掉。' }),
        h('label', { class: 'fld' }, h('span', null, '公告內容'), text), h('label', { class: 'fld' }, h('span', null, '顯示到哪一天（可以不填）'), until),
        h('p', { class: 'btns' },
          h('button', { type: 'button', class: 'ptag-ok', onclick: () => {
            const t = text.value.trim();
            if (!t) return (say.textContent = '先打公告的內容。');
            store.set('noticeSeen', '');
            save({ notice: { text: t, until: until.value } }, `公告已放上去${until.value ? `，顯示到 ${until.value.slice(5).split('-').map(Number).join('/')}` : ''}。${LATER}`);
          } }, '放上公告'),
          h('button', { type: 'button', class: 'toggle', onclick: async () => {
            if (await save({ notice: { text: '', until: '' } }, '公告已拿掉。')) text.value = until.value = '';
          } }, '拿掉公告')));
    });

    // 可以一個一個加、一個一個刪的清單（擋字、分類標籤共用）
    const listEditor = (body, { id, hint, placeholder, max, items, add, remove }) => {
      const ul = h('ul', { class: 'words' });
      const input = h('input', { type: 'text', id, maxlength: String(max), placeholder, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': placeholder });
      const draw = () => ul.replaceChildren(...(items().length ? items().map((x) => h('li', null, h('span', { text: x.label }), h('button', { type: 'button', class: 'ptag-del', 'aria-label': `刪除「${x.label}」`, onclick: async () => { if (await remove(x)) draw(); } }, svg(CLOSE))))
        : [h('li', { class: 'muted', text: '還沒有。' })]));
      draw();
      body.append(h('p', { class: 'muted', text: hint }), ul,
        h('form', { class: 'ptag-form', onsubmit: async (ev) => { ev.preventDefault(); if (await add(input.value.trim())) { input.value = ''; draw(); } input.focus(); } }, input, h('button', { type: 'submit', class: 'ptag-ok' }, '新增')));
    };
    const cats = adminGroup(T, '分類標籤', false, (body, { save, run, say }) => listEditor(body, {
      id: 'catName', placeholder: '例如：雙人同樂', max: 8,
      hint: '自己新增標籤（最多 12 種、每個 8 個字），再到遊戲頁的「管理這款遊戲」套上去。套到遊戲上之後，「特價」頁就會多一個篩選按鈕。',
      items: () => S.site.cats.map((c) => ({ ...c, label: c.name })),
      add: (name) => {
        if (!name) return (say.textContent = '先打標籤的名稱。', false);
        if (S.site.cats.some((c) => c.name === name)) return (say.textContent = '已經有這個標籤了。', false);
        if (S.site.cats.length >= 12) return (say.textContent = '最多 12 種，先刪掉一個再加。', false);
        return save({ cats: [...S.site.cats, { id: 'c' + Date.now().toString(36), name }] }, `已新增「${name}」。到遊戲頁就能套用。`);
      },
      remove: (x) => save({ cats: S.site.cats.filter((c) => c.id !== x.id) }, `已刪除「${x.name}」，原本套用的遊戲也不再顯示它。`),
    }));
    const words = adminGroup(T, '玩家標籤擋字清單', false, (body, { save, say }) => listEditor(body, {
      id: 'blockWord', placeholder: '不想看到的字', max: 12,
      hint: '玩家標籤只要含有這些字，就不會顯示，也留不上去。不分大小寫。清單本身懂程式的人查得到，請不要放個人資料。',
      items: () => S.site.block.map((w) => ({ w, label: w })),
      add: (w) => {
        if (!normQ(w)) return (say.textContent = '先打要擋的字。', false);
        if (S.site.block.includes(w)) return (say.textContent = '已經在清單裡了。', false);
        if (S.site.block.length >= 100) return (say.textContent = '最多 100 個，先刪掉一些再加。', false);
        return save({ block: [...S.site.block, w] }, `已加入「${w}」。${LATER}`);
      },
      remove: (x) => save({ block: S.site.block.filter((y) => y !== x.w) }, `已拿掉「${x.w}」。`),
    }));

    const first = adminGroup(T, '「全部特價」的預設地區和排序', false, (body, { save }) => {
      const cc = h('select', { class: 'select', id: 'startCc' }, S.meta.countries.map((c) => h('option', { value: c.cc, selected: c.cc === (S.site.start.cc || 'TW') }, c.name)));
      const sort = h('select', { class: 'select', id: 'startSort' }, SORTS.map(([v, label]) => h('option', { value: v, selected: v === (S.site.start.sort || 'rank') }, label)));
      const go2 = () => save({ start: { cc: cc.value, sort: sort.value } }, `已儲存：第一次來的人打開「全部特價」，會先看到${country(cc.value).name}，依「${SORTS.find(([v]) => v === sort.value)[1]}」排序。`);
      cc.addEventListener('change', go2);
      sort.addEventListener('change', go2);
      body.append(h('p', { class: 'muted', text: '只影響還沒有自己選過地區或排序的人；選過的人照他自己的。排序選「關注排行」是照本月關注排行的名次排，沒進排行的排在後面。打開網站先看到的「關注排行」那一頁不受這裡影響。' }),
        h('label', { class: 'fld' }, h('span', null, '先看哪個地區'), cc), h('label', { class: 'fld' }, h('span', null, '怎麼排序'), sort));
    });

    const marks = adminGroup(T, '標記過的遊戲', false, (body, { run }) => {
      const draw = () => {
        const list = Object.entries(S.marks).filter(([id, m]) => m && typeof m === 'object' && !MAKER.test(id)).sort(([, a], [, b]) => (b.h ? 1 : 0) - (a.h ? 1 : 0) || String(a.n).localeCompare(String(b.n), 'zh-Hant'));
        body.replaceChildren(h('p', { class: 'muted', text: '按名稱會打開那款遊戲，按叉叉會把它的標記全部拿掉。要標新的遊戲，打開遊戲頁就會看到「管理這款遊戲」。' }),
          h('ul', { class: 'tag-recent' }, list.length ? list.map(([id, m]) => {
            const c = strs(m.c, 12);
            const what = [m.h ? '已隱藏' : '', m.a === 1 ? '成人向' : m.a === 0 ? '不是成人向' : '', typeof m.r === 'string' ? '推薦' : '', ...S.site.cats.filter((x) => c.includes(x.id)).map((x) => x.name)].filter(Boolean).join('、');
            return h('li', null, h('button', { type: 'button', class: 'mark-open', onclick: () => openGame(id, m.n || '', '') }, h('b', { text: m.n || id }), h('span', { text: what })),
              h('button', { type: 'button', class: 'ptag-del', 'aria-label': `拿掉「${m.n || id}」的標記`, onclick: async () => {
                if (await run(async () => { await T.setGames({ [id]: null }); const next = { ...S.marks }; delete next[id]; useSite(S.site, next); }, `已拿掉「${m.n || id}」的標記。`)) draw();
              } }, svg(CLOSE)));
          }) : h('li', { class: 'muted', text: '還沒有。' })));
      };
      draw();
    });

    // 廠商黑名單：按名稱展開看有哪些遊戲，按叉叉拿掉；打名稱找廠商，按「加入」
    const makers = adminGroup(T, '廠商黑名單', false, (body, { run, say }) => {
      const ul = h('ul', { class: 'tag-recent makers' });
      const hits = h('ul', { class: 'tag-recent maker-hits' });
      const input = h('input', { type: 'search', id: 'makerName', placeholder: '例如：17Studio', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search' });
      let names = null; // [名稱, 代號, 幾款]，由多到少
      const set = async (code, on, done) => {
        const ok = await run(async () => {
          await T.setGames({ ['mk_' + code]: on ? { v: 1 } : null });
          const next = { ...S.marks };
          if (on) next['mk_' + code] = { v: 1 };
          else delete next['mk_' + code];
          useSite(S.site, next);
          await loadBans();
        }, done);
        if (!ok) return;
        refreshFavDot();
        draw();
        find();
      };
      const draw = async () => {
        const codes = banCodes();
        if (!codes.length) return ul.replaceChildren(h('li', { class: 'muted', text: '還沒有。' }));
        const got = await Promise.all(codes.map((c) => loadMaker(c).catch(() => undefined)));
        ul.replaceChildren(...codes.map((c, i) => {
          const x = got[i];
          const name = x ? x.m : `代號 ${c}`;
          const games = h('ul', { hidden: true });
          const open = h('button', { type: 'button', class: 'mark-open', 'aria-expanded': 'false', onclick: () => {
            if (!x) return;
            if (!games.firstChild) games.append(...x.k.map((id, j) => [id, x.n[j]]).sort((a, b) => a[1].localeCompare(b[1], 'zh-Hant', { numeric: true })).map(([id, t]) => h('li', null, h('button', { type: 'button', text: t, onclick: () => openGame(id, t, '') }))));
            games.hidden = !games.hidden;
            open.setAttribute('aria-expanded', String(!games.hidden));
          } }, h('b', { text: name }), h('span', { text: x ? `${nt(x.k.length)} 款，按這裡看有哪些` : x === null ? '目前沒有它的遊戲' : '現在讀不到它的遊戲' }));
          return h('li', null, open, h('button', { type: 'button', class: 'ptag-del', 'aria-label': `拿掉「${name}」`, onclick: () => set(c, false, `已拿掉「${name}」，它的遊戲會恢復顯示。`) }, svg(CLOSE)), games);
        }));
      };
      const find = async () => {
        const q = normQ(input.value);
        if (!q) return hits.replaceChildren();
        if (!names) {
          hits.replaceChildren(h('li', { class: 'muted', text: '正在讀取廠商名單…' }));
          try {
            names = (await getJson('makers.json')).map((x) => [...x, normQ(x[0])]);
          } catch {
            return hits.replaceChildren(h('li', { class: 'muted', text: '讀不到廠商名單，請檢查網路後再試一次。' }));
          }
          return find();
        }
        const on = banCodes();
        const found = names.filter((x) => x[3].includes(q)).sort((a, b) => (b[3] === q) - (a[3] === q)).slice(0, 8);
        hits.replaceChildren(...(found.length ? found.map(([name, code, n]) => h('li', null, h('b', { text: name }), h('span', { text: `${nt(n)} 款` }),
          on.includes(code) ? h('span', { class: 'muted', text: '已在名單上' })
            : h('button', { type: 'button', class: 'toggle', 'aria-label': `把「${name}」加入黑名單`, onclick: () => (on.length >= 100 ? (say.textContent = '最多 100 家，先拿掉一些再加。') : set(code, true, `已加入「${name}」，它的 ${nt(n)} 款遊戲都不再顯示。${LATER}`)) }, '加入')))
          : [h('li', { class: 'muted', text: '找不到這家廠商。名稱要跟遊戲頁「資訊」分頁寫的一樣。' })]));
      };
      input.addEventListener('input', find);
      body.append(h('p', { class: 'muted', text: '名單上的廠商，所有遊戲都不顯示：清單、搜尋、收藏、通知都沒有，之後出的新遊戲也會自動隱藏。' }), ul,
        h('label', { class: 'fld' }, h('span', null, '找廠商'), input), hits,
        h('p', { class: 'muted', text: '這份名單只有管理員看得到。網站的資料是公開的，懂程式的人仍可能推算出來。' }));
      if (S.meta.mk) draw();
      else body.replaceChildren(h('p', { class: 'muted', text: '廠商資料還沒準備好，等下一次資料更新就能用。' }));
    });

    const recent = adminGroup(T, '最近留下的玩家標籤', false, (body, { run }) => {
      body.replaceChildren(h('p', { class: 'muted', text: '正在讀取…' }));
      (async () => {
        try {
          const docs = await T.recent();
          const names = await Promise.all(docs.map((d) => getEntry(d.g).catch(() => null)));
          body.replaceChildren(...(docs.length ? [h('p', { class: 'muted', text: '按右邊的叉叉，會把這款遊戲上所有人留的這個標籤刪掉。' }),
            h('ul', { class: 'tag-recent' }, docs.flatMap((d, i) => d.t.map((t) => {
              const e = names[i];
              const li = h('li', null, h('b', { text: t }), h('span', { text: (blocked(t) ? '（已被擋字清單擋下）' : '') + (e ? e.n.find(Boolean) || d.g : d.g) }),
                h('button', { type: 'button', class: 'ptag-del', 'aria-label': `刪除「${t}」`, onclick: async () => { if (await run(() => T.purge(e ? tagCodes(e) : [d.g], t), `已刪除「${t}」。`)) li.remove(); } }, svg(CLOSE)));
              return li;
            })))] : [h('p', { class: 'muted', text: '還沒有人留下標籤。' })]));
        } catch (e) {
          body.replaceChildren(h('p', { class: 'muted', text: tagErr(e) }));
        }
      })();
    });
    view.replaceChildren(h('div', { class: 'prose admin' }, h('section', null, h('h2', null, '管理員設定'), h('p', { class: 'muted' }, '這裡改的是所有人看到的內容，按了就會儲存。')),
      switches, notice, marks, makers, cats, first, words, recent));
  }

  // ── 遊戲頁的「管理這款遊戲」：只有管理員看得到 ──
  // 把這款遊戲的標記改成新的內容；同一款以前分開標過的會併成一筆，全部清空就整筆拿掉
  async function saveMark(T, entry, change) {
    const codes = tagCodes(entry);
    const ids = Object.keys(S.marks).filter((id) => [id, ...strs((S.marks[id] || {}).k, 20)].some((c) => codes.includes(c)));
    const m = { ...markOfEntry(entry) };
    m.c = S.site.cats.map((c) => c.id).filter((id) => m.c.includes(id)); // 已經刪掉的分類順便清掉
    change(m);
    const rec = { k: [...new Set([...codes, ...(m.codes || [])])].slice(0, 20), n: (entry.n.find(Boolean) || '').slice(0, 80) };
    if (m.a === 0 || m.a === 1) rec.a = m.a;
    if (m.h) rec.h = 1;
    if (typeof m.r === 'string') rec.r = m.r;
    if (m.c.length) rec.c = m.c;
    const changes = Object.fromEntries(ids.map((id) => [id, null]));
    if (Object.keys(rec).length > 2) changes[ids.includes(entry.key) ? entry.key : ids[0] || entry.key] = rec;
    if (!Object.keys(changes).length) return;
    await T.setGames(changes);
    const next = { ...S.marks };
    for (const [id, v] of Object.entries(changes)) {
      if (v) next[id] = v;
      else delete next[id];
    }
    useSite(S.site, next);
  }
  let gameSay = ''; // 儲存後整頁重畫，結果的那行字留到重畫之後顯示
  function gameAdmin(entry, redo, open) {
    const T = playerTags();
    const m = markOfEntry(entry);
    const byName = isAdultName(...entry.n);
    const say = h('p', { class: 'set-say', role: 'status', text: open ? gameSay : '' });
    let busy = false;
    const save = async (change, done) => {
      if (busy) return;
      busy = true;
      say.textContent = '儲存中…';
      try {
        await saveMark(T, entry, change);
        gameSay = done;
        redo();
      } catch (e) {
        say.textContent = saveErr(e);
      } finally {
        busy = false;
      }
    };
    const adult = isAdult(entry.n, m);
    const rec = m.r !== undefined;
    const note = h('input', { type: 'text', id: 'recNote', 'data-set': 'note', maxlength: '40', placeholder: '一句短評（可以不寫）', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': '推薦的短評，最多 40 個字', value: m.r || '' });
    return h('details', { class: 'gadmin', open: !!open || store.get('gadminOpen', false), ontoggle: (ev) => store.set('gadminOpen', ev.currentTarget.open) }, h('summary', null, '管理這款遊戲', h('small', null, '只有你看得到')),
      h('ul', { class: 'sets' },
        switchRow('adult', '成人向', m.a === undefined ? (byName ? '依名稱自動判斷：是。誤判的話可以關掉。' : '依名稱自動判斷：不是。漏掉的話可以打開。') : '這是你手動標的。', adult, () =>
          save((x) => { x.a = !adult === byName ? undefined : adult ? 0 : 1; }, adult ? '已改成「不是成人向」。' : '已標成「成人向」。')),
        switchRow('hide', '對所有人隱藏', '清單、搜尋、收藏都不出現，直接開網址也看不到。', !!m.h, () => save((x) => { x.h = m.h ? undefined : 1; }, m.h ? '已恢復顯示。' : '已對所有人隱藏。')),
        switchRow('rec', '站長推薦', '遊戲會標「推薦」，「特價」頁可以只看推薦的。', rec, () => save((x) => { x.r = rec ? undefined : note.value.trim(); }, rec ? '已取消推薦。' : '已標成推薦。'))),
      rec ? h('form', { class: 'ptag-form', onsubmit: (ev) => { ev.preventDefault(); save((x) => { x.r = note.value.trim(); }, note.value.trim() ? '短評已儲存。' : '短評已拿掉。'); } }, note, h('button', { type: 'submit', class: 'ptag-ok' }, '儲存短評')) : null,
      h('p', { class: 'set-cap' }, '分類標籤'),
      S.site.cats.length
        ? h('div', { class: 'cat-pick' }, S.site.cats.map((c) => {
          const on = m.c.includes(c.id);
          return h('button', { type: 'button', class: 'toggle', 'data-set': 'cat-' + c.id, 'aria-pressed': String(on), onclick: () => save((x) => { x.c = on ? x.c.filter((id) => id !== c.id) : [...x.c, c.id]; }, on ? `已拿掉「${c.name}」。` : `已套上「${c.name}」。`) }, c.name);
        }))
        : h('p', { class: 'muted', text: '還沒有分類標籤。到「管理員設定」的「分類標籤」新增，就能在這裡套用。' }),
      say);
  }

  // ───────── 說明 ─────────
  function renderAbout() {
    const m = S.meta;
    const warn = [...((m.status && m.status.notes) || []), ...((m.status && m.status.warnings) || [])];
    $('#view').replaceChildren(h('div', { class: 'prose' },
      h('section', null, h('h2', null, '這是什麼'),
        h('p', null, '查看任天堂 eShop 各地區的特價，並把同一款遊戲在不同地區的價格換算成新台幣比一比。' + UNOFFICIAL)),
      h('section', null, h('h2', null, '怎麼用'),
        h('ul', null,
          !m.rank ? null : h('li', null, '「關注排行」：打開網站就會先看到，列出最近 30 天人氣最高的前 50 名，並標出名次升降。名次依日本、美國任天堂商店的人氣順序計算，每天更新；只要有任何一個地區在特價就會列出來，也可以改看全部遊戲。免費遊戲不列進排行。'),
          h('li', null, (m.rank ? '「全部特價」：在「特價」頁最上面切換，' : '「特價」：') + '選地區看現在打折的遊戲。' + (m.rank ? '一開始照關注排行的名次排，沒進排行的排在後面；也' : '') + '可依折扣、價格、截止時間排序。'),
          h('li', null, '點任何一款遊戲：打開遊戲頁面，上方有五個分頁——「價格」是各地區由便宜排到貴；「語言」是各區版本對應的語言；「評論」是' + (siteOn('tags') ? '玩家標籤，以及' : '') + '巴哈姆特、Metacritic、YouTube 的評價連結；「資訊」是發售日、廠商、類型、容量、人數等；「畫面」是官方截圖與預告片。'),
          h('li', null, '遊戲頁的價格清單上方有「選擇國家」，可以只列出你想看的國家。「收藏」頁的最便宜、紅點和特價通知也會照著看。選好的只存在這台裝置。'),
          h('li', null, '語言、資訊、畫面取自任天堂官方商品頁：港台有賣的遊戲是中文資料，其餘先用歐洲官方的英文資料。遊戲介紹只放開頭一小段，完整內容請點連結到官方頁面看。這些資料是一款一款讀的，特價中的會先補齊。'),
          h('li', null, '任天堂香港或日本官方頁面列為 18 歲以上、要先確認年齡才能看的遊戲，這裡不放畫面，只說明原因並附上官方頁面的連結。'),
          h('li', null, '「搜尋比價」：沒在特價的遊戲也查得到各地區的定價。'),
          h('li', null, '星號：收藏想買的遊戲，之後在「收藏」看它們有沒有特價。收藏只存在這台裝置的瀏覽器裡' + (PUSH ? '，開啟通知的話例外' : '') + '。'),
          h('li', null, '圓圈加斜線：不喜歡這款遊戲。按了之後，它在所有地區的特價、搜尋與收藏裡都不再出現；到「收藏」頁最下面可以恢復。同樣只存在這台裝置。'),
          !siteOn('adult') ? null : h('li', null, '「隱藏成人向」：預設開啟。是看遊戲名稱裡的字眼與站長的標記判斷，不是依分級，所以可能有漏網或誤判；在「特價」頁的篩選列可以關掉。'),
          h('li', null, '想像 app 一樣開啟：iPhone 用 Safari 開這個網頁，按「分享」再選「加入主畫面」。'))),
      !PUSH ? null : h('section', null, h('h2', null, '特價通知'),
        h('ul', null,
          h('li', null, '在「收藏」頁最上面按「開啟通知」。收藏的遊戲開始特價時，會跳出遊戲名稱、折扣、最便宜的地區、價格和截止時間，點了就打開那款遊戲。'),
          h('li', null, '任何地區開始特價都會通知；用「選擇國家」選過的話，只看選好的國家。已經有地區在特價的遊戲，要有別的地區變成最便宜的才會再通知一次。'),
          h('li', null, 'iPhone、iPad 要先把這個網頁加入主畫面，再從那個圖示打開來按。每台裝置要各自開啟，SSShop PC 也要另外開啟。'),
          h('li', null, '網站更新完就會檢查，晚上 10 點到早上 8 點半不發，等早上再通知。同時超過三款就合成一則。是新史低、平史低的，通知標題會寫出來。'),
          h('li', null, '開啟後，這台裝置的收藏清單、選好的國家和通知位址會加密存到資料庫，只有發通知的程式解得開。按「關閉」就會刪掉。'))),
      h('section', null, h('h2', null, '標籤的意思'),
        h('ul', null,
          !siteOn('zh') ? null : h('li', null, h('span', { class: 'tag zh', text: '中文' }), ' 資料明確標示有中文。'),
          !siteOn('zh') ? null : h('li', null, h('span', { class: 'tag zh maybe', text: '中文？' }), ' 推定有中文（其他地區的版本有中文，或商店用中文名稱販售）。不同地區的版本內容可能不同，購買前請再確認。'),
          !siteOn('party') ? null : h('li', null, partyTag(), ' 任天堂官方把它歸在「派對」類型。按「特價」頁的「派對」可以只看這些；只在日本或美洲販售的遊戲沒有類型資料，不會標。'),
          !siteOn('low') ? null : h('li', null, lowTag(2), ' ', lowTag(1), ` 跟 ${sinceText()} 開始記錄以來、這次特價之前的最低價比：更便宜是新史低，一樣是平史低。之前沒有特價紀錄可以比的不會標，所以剛開始記錄的這段時間會比較少。各地區各比各的。`),
          S.hasRec ? h('li', null, h('span', { class: 'tag rec', text: '推薦' }), ' 站長推薦的遊戲，有些會附一句短評。') : null,
          S.liveCats.length ? h('li', null, S.liveCats.flatMap((c) => [h('span', { class: 'tag cat', text: c.name }), ' ']), '這是站長自己分的類。') : null,
          h('li', null, '綠色的「更便宜」提示：同一款遊戲在別的地區換算後比較便宜。用「選擇國家」選過的話，只提示選好的國家。'))),
      playerTags() && !playerTags().demo && siteOn('tags') ? tagAbout() : null,
      h('section', null, h('h2', null, '資料狀態'),
        h('p', { class: 'muted' }, `更新時間 ${new Date(m.updated).toLocaleString('zh-TW', { hour12: false })}，匯率日期 ${m.ratesDate || '—'}，可比價遊戲 ${m.games.toLocaleString('en-US')} 款。`),
        h('table', { class: 'status' },
          h('thead', null, h('tr', null, h('th', null, '地區'), h('th', null, '特價中'), h('th', null, '幣別'))),
          h('tbody', null, m.countries.map((c) => h('tr', null, h('td', null, `${c.name} ${c.cc}`), h('td', { class: c.ok ? null : 'bad' }, c.ok ? c.n.toLocaleString('en-US') : '沒更新'), h('td', null, c.cur))))),
        warn.length ? h('ul', { class: 'muted' }, warn.map((w) => h('li', null, w))) : null),
      h('section', null, h('h2', null, '要留意的地方'),
        h('ul', null,
          h('li', null, '台幣金額是用匯率換算的參考值，沒有算刷卡的海外交易手續費。'),
          h('li', null, '各地區的帳號、付款方式與內容都可能不同。部分地區（例如日本）不接受海外發行的信用卡，追加內容也要跟遊戲本體同一區才能用。'),
          h('li', null, '各地區的商品編號互不相通，跨區比價先看任天堂的軟體識別碼，沒有的再靠名稱、官方圖片和登記的編號推斷是不是同一款。有些遊戲還是配不起來，會各自獨立顯示。'),
          h('li', null, '資料一天更新三次，大約在凌晨 2 點、早上 10 點、傍晚 6 點過後，真正更新的時間寫在最上面。剛開始的特價，要等下一次更新才看得到。')))));
  }

  // ───────── 分頁切換與啟動 ─────────
  const RENDER = { sale: renderSale, search: renderSearch, fav: renderFav, about: renderAbout, admin: renderAdmin };
  function go(tab, push) {
    if (!RENDER[tab] || (tab === 'about' && !canAdmin())) tab = 'sale'; // 「說明」只給管理員看，其他人直接開網址也會回到特價
    S.tab = tab;
    document.querySelectorAll('.tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    if (push && location.hash.slice(1) !== tab) setHash('#' + tab);
    window.scrollTo(0, 0);
    saleDom = tab === 'sale' ? saleDom : null;
    RENDER[tab]();
  }

  function showUpdated() {
    const t = Date.parse(S.meta.updated);
    const hrs = (Date.now() - t) / 3600000;
    const ago = hrs < 1 ? '不到 1 小時前' : hrs < 48 ? `${Math.floor(hrs)} 小時前` : `${Math.floor(hrs / 24)} 天前`;
    $('#updated').textContent = `${md(t)} ${new Date(t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })} 更新（${ago}）`;
    const banner = $('#banner');
    if (S.meta.sample) {
      banner.textContent = '預覽版：畫面上是範例資料，遊戲價格、折扣與遊戲介紹都不是真的，圖片也不會顯示。';
      banner.hidden = false;
    } else if (hrs > 60) {
      banner.textContent = '資料已經超過兩天沒有更新，價格可能不是最新的。';
      banner.hidden = false;
    }
  }

  // 網頁一直開著沒關（例如加到主畫面的）：切回來時更新「幾小時前」；超過十分鐘就看有沒有新一批資料，有的話整頁重新載入
  let dataAt = Date.now();
  async function checkFresh() {
    showUpdated();
    if (Date.now() - dataAt < 600000) return;
    dataAt = Date.now();
    const busy = () => S.tab === 'admin' || !$('#viewer').hidden || /^(INPUT|SELECT)$/.test((document.activeElement || {}).tagName); // 正在打字、看圖或改設定就先不打擾
    try {
      const m = await getJson('meta.json');
      if (m.updated !== S.meta.updated && !busy()) location.reload();
    } catch {
      /* 沒網路就沿用手上的資料 */
    }
  }

  async function start(saved) {
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab, true)));
    document.addEventListener('keydown', (ev) => {
      if (viewerStep && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) return viewerStep(ev.key === 'ArrowLeft' ? -1 : 1);
      if (ev.key !== 'Escape') return;
      if (!$('#viewer').hidden) closeViewer();
      else if (game) closeGame();
    });
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    try {
      S.meta = await getJson('meta.json');
    } catch (e) {
      $('#updated').textContent = '';
      $('#view').replaceChildren(h('p', { class: 'state' }, h('b', null, '還沒有資料'), '第一次資料更新完成後就會出現。如果一直看到這個訊息，請到 GitHub 的 Actions 頁面看更新有沒有成功。'));
      return;
    }
    if (!country(S.cc) || !country(S.cc).ok) S.cc = (S.meta.countries.find((c) => c.ok) || S.meta.countries[0]).cc;
    showUpdated();
    showAdminTabs();
    showNotice();
    PICK = SSPick.create({ store, h, countries: S.meta.countries, changed: pickChanged });
    const T = playerTags();
    if (T && T.putPush && SSSHOP_CONFIG.push) PUSH = SSPush.create({ site: 'sw', name: 'SSShop', keys: SSSHOP_CONFIG.push, store, db: T, h, area: PICK.list, favs: () => [...S.favs].filter((k) => !S.nopeCodes.has(k)) });
    // 全站設定：第一次來的人先等一下設定（最多 2 秒）再顯示；來過的人先照上次的顯示，讀到新設定有變再重畫
    const site = loadSite();
    if (store.get('site', null) === null) {
      await Promise.race([site, new Promise((r) => setTimeout(r, 2000))]);
      showNotice();
    }
    // 沒有自己選過地區或排序的人，「全部特價」先照管理員設定的
    const first = S.site.start;
    if (store.get('cc', null) === null && first.cc && country(first.cc) && country(first.cc).ok) S.cc = first.cc;
    if (store.get('sort', null) === null && SORTS.some(([v]) => v === first.sort)) S.sort = first.sort;
    let ready = false;
    site.then((changed) => { if (changed && ready) redrawAll(); });
    if (saved.cc && country(saved.cc)) S.cc = saved.cc;
    if (typeof saved.q === 'string') S.q = saved.q;
    if (typeof saved.sq === 'string') S.sq = saved.sq;
    go(RENDER[saved.tab] ? saved.tab : location.hash.slice(1) || 'sale', false);
    if (routeOf()) syncRoute(); // 直接開某一款遊戲的網址
    refreshFavDot();
    ready = true;
    if (PUSH) PUSH.start();
    // 網頁一直開著沒關（例如加到主畫面的）：切回來時，超過三分鐘就重讀一次設定
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      checkFresh();
      if (Date.now() - siteAt > 180000) loadSite().then((changed) => { if (changed) redrawAll(); });
    });
    // 連點左上角的 SSShop 五下：打開管理員設定（加到主畫面後沒有網址列可以打 #admin）
    let taps = [];
    $('.brand').addEventListener('click', () => {
      taps = [...taps.filter((t) => Date.now() - t < 3000), Date.now()];
      if (taps.length >= 5) {
        taps = [];
        go('admin', true);
      }
    });
    // 在 Claude 裡預覽時，頁面被更新後保留目前看到哪裡
    if (hot && hot.snapshot) hot.snapshot(() => ({ tab: S.tab, cc: S.cc, q: S.q, sq: S.sq }));
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready((d) => start(d || {}));
  else start((hot && hot.data) || {});
})();
