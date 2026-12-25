// eJustin：讀取 data/ 底下的資料檔，顯示各地區特價、跨區比價與收藏。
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
    tab: 'sale', cc: store.get('cc', 'TW'), sort: store.get('sort', 'pct'), plat: store.get('plat', 0),
    zh: false, low: false, best: false, q: '', sq: '', hideAdult: store.get('hideAdult', true),
    nopes: store.get('nope', []), nopeCodes: new Set(),
    favs: new Set(store.get('fav', [])), meta: null, sale: {}, shards: {}, search: null, searchNorm: null, limit: 40,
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
  function endText(end) {
    if (!end) return { text: '', soon: false };
    const ms = end * 1000 - Date.now();
    if (ms <= 0) return { text: '特價已結束', soon: false };
    const hours = ms / 3600000;
    if (hours < 48) return { text: `剩 ${Math.max(1, Math.floor(hours))} 小時（${md(end * 1000)} 止）`, soon: true };
    return { text: `剩 ${Math.floor(hours / 24)} 天（${md(end * 1000)} 止）`, soon: false };
  }
  const IMG = {
    e: (r) => 'https://www.nintendo.com/eu/media/images/' + r,
    j: (r) => 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/' + r + '?sw=240',
    h: (r) => 'https://store.nintendo.com.hk/media/catalog/product/' + r,
    n: (r) => 'https://img-eshop.cdn.nintendo.net/i/' + r + '?w=640', // 這個圖片主機只提供 640 以上的寬度
    c: (r) => 'https://images.ctfassets.net/o5v89n4kg6h4/' + r + '?w=240&fm=webp',
    u: (r) => 'https://assets.nintendo.com/image/upload/c_fill,w_240/q_auto/f_auto/' + r,
    a: (r) => 'https://assets.nintendo.eu/image/private/f_auto,q_auto,w_240/' + r,
    l: (r) => 'https://www.nintendo.com/hk/software/img/bnr/' + r, // 香港／台灣舊清單的宣傳圖（官方商品頁沒有圖時的備用）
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
    if (cc === 'TW') return ''; // 台灣沒有網頁版商店
    if (cc === 'JP') return `https://store-jp.nintendo.com/item/software/D${id}`;
    return `https://ec.nintendo.com/${cc}/${lang}/titles/${id}`; // 任天堂官方的商品連結，會自動轉到該區的商店頁
  };
  const BASE = 70010000000000;
  const normQ = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\-–—:：・·!！?？'’"“”()（）~～]+/g, '');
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
      const [off, reg, sale, end, low, lowDay] = p;
      const eff = sale || reg;
      rows.push({ c, id: BASE + off, reg, sale, end, low, lowDay, eff, twd: eff * S.meta.rates[c.cur] });
    }
    return rows.sort((a, b) => a.twd - b.twd);
  }
  const histReady = () => (Date.parse(S.meta.updated) - Date.parse(S.meta.since + 'T00:00:00Z')) / 86400000 >= S.meta.histMinDays;

  // ───────── 隱藏成人向、不喜歡的遊戲 ─────────
  // 成人向是看遊戲名稱裡有沒有這些字眼（不是依分級），所以會有漏網或誤判；開關在「特價」頁
  const ADULT_RE = /hentai|\bsexy?\b|waifu|bikini(?! bottom)|lewd|\bpant(y|ies)\b|uncensored|ecchi|oppai|erotic|naughty|seduc|strip (poker|tease)|\bboobs?\b|busty|\bnud(e|ity)\b|\bnaked\b|\bpin-?up|\bnsfw\b|kinky|\blust(ful)?\b|succub|\bharem\b|adults? only|\b18\+|\br-?18\b|(pretty|hot) girls|dirty little|成人|情色|色情|巨乳|爆乳|性感|脫衣|脱衣|裸體|裸体|全裸|工口|魅魔|エッチ|えっち|おっぱい|セクシー|お色気|サキュバス|アダルト|18禁/i;
  const isAdultName = (...names) => ADULT_RE.test(names.filter(Boolean).join(' '));
  // 不喜歡的遊戲：記下它在各地區的代碼，之後特價、搜尋、收藏都不再顯示。只存在這台裝置。
  const FAM_LETTER = { eu: 'e', us: 'u', hk: 'h', jp: 'j' };
  const codeOf = (cc, off) => {
    const c = S.meta && country(cc);
    return c ? FAM_LETTER[c.fam] + Number(off).toString(36) : '';
  };
  const syncNope = () => {
    S.nopeCodes = new Set(S.nopes.flatMap((x) => x.c));
    store.set('nope', S.nopes);
  };
  S.nopes = (Array.isArray(S.nopes) ? S.nopes : []).filter((x) => x && Array.isArray(x.c));
  S.nopeCodes = new Set(S.nopes.flatMap((x) => x.c));
  const isNope = (key, cc, off) => S.nopeCodes.has(key) || (cc !== undefined && S.nopeCodes.has(codeOf(cc, off)));
  function addNope(key, title, cc, off) {
    const item = { t: title || '', c: [...new Set([key, cc ? codeOf(cc, off) : ''].filter(Boolean))] };
    S.nopes.push(item);
    syncNope();
    if (S.favs.delete(key)) {
      store.set('fav', [...S.favs]);
      refreshFavDot();
    }
    // 把它在其他地區的代碼也補記下來，換地區看時一樣不會出現
    getEntry(key).then((e) => {
      if (!e || !S.nopes.includes(item)) return;
      const codes = new Set(item.c);
      if (e.key) codes.add(e.key);
      for (const [c2, p] of Object.entries(e.c || {})) codes.add(codeOf(c2, p[0]));
      codes.delete('');
      item.c = [...codes];
      if (S.favs.delete(e.key)) store.set('fav', [...S.favs]);
      syncNope();
    }).catch(() => {});
    return item;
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
    const item = addNope(key, title, cc, off);
    const redraw = () => (RENDER[S.tab] === renderSale && saleDom ? updateList(false) : RENDER[S.tab]());
    redraw();
    toast(`已隱藏「${title}」，之後不再顯示`, '復原', () => { removeNope(item); redraw(); });
  }
  const nopeBtn = (key, title, cc, off, cls) =>
    h('button', { type: 'button', class: cls, title: '不喜歡，不再顯示這款遊戲', 'aria-label': `不喜歡「${title}」，不再顯示`, onclick: (ev) => { ev.stopPropagation(); dislike(key, title, cc, off); } }, svg(NOPE));

  // ───────── 收藏 ─────────
  function toggleFav(key, btn) {
    if (S.favs.has(key)) S.favs.delete(key);
    else S.favs.add(key);
    store.set('fav', [...S.favs]);
    if (btn) {
      btn.setAttribute('aria-pressed', String(S.favs.has(key)));
      btn.setAttribute('aria-label', S.favs.has(key) ? '取消收藏' : '加入收藏');
    }
    document.querySelectorAll(`[data-fav="${CSS.escape(key)}"]`).forEach((b) => b.setAttribute('aria-pressed', String(S.favs.has(key))));
    refreshFavDot();
  }
  const starBtn = (key, cls) =>
    h('button', { type: 'button', class: cls, 'data-fav': key, 'aria-pressed': String(S.favs.has(key)), 'aria-label': S.favs.has(key) ? '取消收藏' : '加入收藏', onclick: (ev) => { ev.stopPropagation(); toggleFav(key, ev.currentTarget); } }, svg(STAR));
  async function refreshFavDot() {
    const dot = $('#favDot');
    if (!S.favs.size) return (dot.hidden = true);
    try {
      const entries = await Promise.all([...S.favs].map((k) => getEntry(k).catch(() => null)));
      dot.hidden = !entries.some((e) => e && Object.values(e.c).some((p) => p[2] > 0));
    } catch {
      dot.hidden = true;
    }
  }

  // ───────── 特價清單 ─────────
  const SORTS = [['pct', '折扣最多'], ['price', '價格最低'], ['end', '即將結束'], ['new', '最新開始'], ['name', '依名稱']];
  let saleDom = null;
  let observer = null;

  function renderSale() {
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
    const filters = h('div', { class: 'filters' }, seg, sort,
      toggle('zh', '有中文', '只看標示有中文或推定有中文的遊戲'), toggle('low', '史低', '只看目前是追蹤以來最低價的遊戲'), toggle('best', '這區最便宜', '只看在這個地區買最划算的遊戲'),
      h('button', { type: 'button', class: 'toggle', title: '依遊戲名稱裡的字眼判斷，可能有漏網或誤判', 'aria-pressed': String(S.hideAdult), onclick: (ev) => { S.hideAdult = !S.hideAdult; store.set('hideAdult', S.hideAdult); ev.currentTarget.setAttribute('aria-pressed', String(S.hideAdult)); updateList(true); } }, '隱藏成人向'),
      h('div', { class: 'field' }, input));
    const count = h('p', { class: 'count', 'aria-live': 'polite' });
    const list = h('ul', { class: 'list' });
    const sentinel = h('div', { class: 'sentinel' });
    saleDom = { regions, count, list, sentinel };
    view.replaceChildren(regions, filters, count, list, sentinel);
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

  let viewRows = [];
  async function updateList(reset) {
    if (!saleDom) return;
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
      }
      data = await loadSale(cc);
      S.sale[cc] = data;
    } catch (e) {
      saleDom.list.replaceChildren(h('li', { class: 'state' }, h('b', null, '讀不到這個地區的資料'), '請檢查網路後再試一次。'));
      saleDom.count.textContent = '';
      return;
    }
    if (cc !== S.cc || S.tab !== 'sale') return; // 讀取途中已經切到別處
    const q = normQ(S.q);
    const pct = (r) => 1 - r[5] / r[4];
    // 不喜歡的遊戲當作不存在；成人向的依開關決定
    const shown = data.items.filter((r) => !isNope(r[11], cc, r[0]));
    const rows = shown.filter((r) => (!S.hideAdult || !isAdultName(r[1], r[2], r[14])) && (!S.plat || r[8] === S.plat) && (!S.zh || r[9] > 0) && (!S.low || r[10]) && (!S.best || !r[12]) && (!q || normQ(r[1] + r[2] + (r[14] || '')).includes(q)));
    const by = {
      pct: (a, b) => pct(b) - pct(a) || a[5] - b[5],
      price: (a, b) => a[5] - b[5],
      end: (a, b) => (a[6] || 9e12) - (b[6] || 9e12),
      new: (a, b) => b[7] - a[7],
      name: (a, b) => a[1].localeCompare(b[1], 'zh-Hant'),
    };
    viewRows = rows.sort(by[S.sort] || by.pct);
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

  function card(r, c) {
    const [, title, sub, img, reg, sale, end, , plat, z, lw, key, bestCC, bestTwd] = r;
    const pct = Math.round((1 - sale / reg) * 100);
    const when = endText(end);
    const isTw = c.cur === 'TWD';
    const main = h('button', { type: 'button', class: 'card-main', onclick: () => openDetail(key, title, img) },
      thumb(img, title),
      h('span', { class: 'info' },
        h('span', { class: 'title', text: title }),
        sub ? h('span', { class: 'sub', text: sub }) : null),
      h('span', { class: 'price' },
        h('span', { class: 'nt' }, h('small', null, isTw ? 'NT$' : '約 NT$'), nt(toTwd(sale, c.cc))),
        h('span', { class: 'local' }, isTw ? null : money(sale, c.cur) + ' ', h('s', null, money(reg, c.cur)))),
      h('span', { class: 'foot' },
        h('span', { class: 'tag pct', text: `−${pct}%` }),
        lw ? h('span', { class: 'tag low', title: '目前是開始追蹤以來的最低價', text: '史低' }) : null,
        z === 1 ? h('span', { class: 'tag zh', title: '資料標示有中文', text: '中文' }) : z === 2 ? h('span', { class: 'tag zh maybe', title: '依其他地區版本或中文商品名推定，購買前請確認', text: '中文？' }) : null,
        plat === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : null,
        when.text ? h('span', { class: 'when' + (when.soon ? ' soon' : ''), text: when.text }) : null));
    const li = h('li', { class: 'card' }, main, starBtn(key, 'star'), nopeBtn(key, title, c.cc, r[0], 'nope'));
    if (bestCC) {
      const b = country(bestCC);
      li.append(h('p', { class: 'hint' }, h('span', { class: 'cc', text: bestCC }), `${b ? b.name : bestCC}更便宜：約 NT$`, h('b', null, nt(bestTwd))));
    }
    return li;
  }

  // ───────── 跨區比價（詳細） ─────────
  let lastFocus = null;
  function closeSheet() {
    $('#sheet').hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  async function openDetail(key, title, img) {
    lastFocus = document.activeElement;
    const body = $('#sheetBody');
    const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': '關閉', onclick: closeSheet }, svg(CLOSE));
    const head = (t, alt, image, k) =>
      h('div', { class: 'sheet-head' }, thumb(image, t),
        h('div', null, h('h2', { id: 'sheetTitle', text: t }), alt ? h('p', { class: 'alt', text: alt }) : null),
        h('div', { class: 'sheet-actions' }, k ? starBtn(k, 'icon-btn') : null, closeBtn));
    body.replaceChildren(head(title || '', '', img, null), h('p', { class: 'state', text: '正在讀取各地區價格…' }));
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    closeBtn.focus();
    let entry;
    try {
      entry = await getEntry(key);
    } catch {
      entry = undefined;
    }
    if ($('#sheet').hidden) return;
    if (!entry) {
      body.replaceChildren(head(title || '', '', img, null), h('p', { class: 'state' }, h('b', null, entry === null ? '找不到這款遊戲的資料' : '讀不到比價資料'), entry === null ? '可能已經下架，或資料更新後代碼有變動。' : '請檢查網路後再試一次。'));
      return;
    }
    // 三種語言的名稱去掉重複的（例如英文名和日文名一樣，或中文商品名裡已經附了英文名）
    const names = [];
    for (const n of entry.n) if (n && !names.some((x) => normQ(x).includes(normQ(n)))) names.push(n);
    const main = names[0] || title || '';
    const rows = priceRows(entry);
    const ready = histReady();
    const cheapest = rows.find((x) => x.eff > 0);
    const notes = h('p', { class: 'sheet-note' },
      entry.p === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : null,
      entry.z === 1 ? h('span', { class: 'tag zh', text: '有中文' }) : entry.z === 2 ? h('span', { class: 'tag zh maybe', text: '可能有中文' }) : null,
      entry.z === 2 ? '依其他地區版本或中文商品名推定，購買前請再確認。' : null,
      `共 ${rows.length} 個地區有販售`);
    const list = h('ol', { class: 'rows' }, rows.map((x, i) => {
      const pct = x.sale ? Math.round((1 - x.sale / x.reg) * 100) : 0;
      const url = STORE_URL(x.c.cc, x.c.lang, x.id);
      const isLow = ready && x.sale && x.eff <= x.low;
      return h('li', { class: 'row' + (x === cheapest ? ' best' : '') + (x.c.cc === S.cc ? ' here' : '') },
        h('span', { class: 'rank', text: String(i + 1) }),
        h('span', { class: 'where' }, h('span', { class: 'cc', text: x.c.cc }), x.c.name,
          url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `開啟${x.c.name}的商店頁面` }, '商店頁 ↗') : null),
        h('span', { class: 'nt' }, h('small', null, x.c.cur === 'TWD' ? 'NT$' : '約 NT$'), nt(x.twd)),
        h('span', { class: 'detail' },
          x.sale ? [h('span', null, money(x.sale, x.c.cur), ' ', h('s', null, money(x.reg, x.c.cur))), h('span', { class: 'pct', text: `−${pct}%` }), x.end ? h('span', null, `至 ${md(x.end * 1000)}`) : null] : h('span', null, x.reg > 0 ? money(x.reg, x.c.cur) : '免費', x.reg > 0 ? '（原價）' : ''),
          isLow ? h('span', { class: 'lowmark', text: '史低' }) : ready && x.low < x.eff ? h('span', null, `最低紀錄 ${money(x.low, x.c.cur)}（${md(x.lowDay * 86400000)}）`) : null));
    }));
    const foot = h('div', { class: 'sheet-foot' },
      h('p', null, `台幣金額依 ${S.meta.ratesDate || ''} 匯率換算，未含刷卡海外手續費，實際以商店結帳金額為準。`),
      h('p', null, '各地區的帳號與付款限制不同，部分地區（例如日本）不接受海外發行的信用卡，購買前請先確認。'),
      h('p', null, ready ? `史低是指 ${S.meta.since} 開始追蹤以來的最低價。` : `歷史低價從 ${S.meta.since} 開始累積，滿 ${S.meta.histMinDays} 天後才會標示史低。`),
      rows.length < 4 ? h('p', null, '只列出已確認是同一款遊戲的地區。各區商品編號不同，名稱對不上的地區暫時不會出現在這裡。') : null);
    const nope = h('button', { type: 'button', class: 'btn-nope', onclick: () => { closeSheet(); dislike(entry.key, main); } }, svg(NOPE), '不喜歡這款遊戲，不再顯示');
    body.replaceChildren(head(main, names.slice(1).join(' ／ '), entry.i || img, entry.key), notes, list, foot, nope);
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
        if (S.searchNorm[i].includes(q) && !S.nopeCodes.has(r[0]) && !(S.hideAdult && isAdultName(r[1], r[2]))) hits.push(r);
      }
      count.textContent = hits.length >= 80 ? '符合的遊戲很多，先顯示前 80 款，可以再多打幾個字。' : `找到 ${hits.length} 款`;
      if (!hits.length) return out.replaceChildren(h('p', { class: 'state' }, h('b', null, '找不到符合的遊戲'), '換個寫法試試，例如改用英文原名。'));
      out.replaceChildren(...hits.map(([key, title, alt, plat]) =>
        h('div', { class: 'card' },
          h('button', { type: 'button', class: 'result', onclick: () => openDetail(key, title, '') },
            h('span', { class: 'title', text: title }),
            h('span', { class: 'meta' }, alt ? h('span', { text: alt }) : null, plat === 2 ? h('span', { class: 'tag s2', text: 'Switch 2' }) : null)),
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
    if (!S.nopes.length) return null;
    return h('section', { class: 'nopes' },
      h('h2', null, `不喜歡的遊戲（${S.nopes.length} 款，已不再顯示）`),
      h('ul', null, S.nopes.slice().reverse().map((item) =>
        h('li', null, h('span', { text: item.t || '（沒有名稱）' }),
          h('button', { type: 'button', class: 'toggle', onclick: () => { removeNope(item); renderFav(); } }, '恢復顯示')))));
  }
  async function renderFav() {
    const view = $('#view');
    const keys = [...S.favs].filter((k) => !S.nopeCodes.has(k));
    if (!keys.length) {
      view.replaceChildren(h('p', { class: 'state' }, h('b', null, '還沒有收藏的遊戲'), '在清單或比價畫面按星號就會收進這裡，之後打開就能看到它們在各地區有沒有特價。'), nopeSection() || '');
      return;
    }
    view.replaceChildren(h('p', { class: 'state', text: '正在整理收藏的遊戲…' }));
    const entries = await Promise.all(keys.map((k) => getEntry(k).catch(() => undefined)));
    if (S.tab !== 'fav') return;
    const items = keys.map((k, i) => ({ k, e: entries[i] })).map(({ k, e }) => {
      if (!e) return { k, e, onSale: 0, twd: Infinity };
      const rows = priceRows(e);
      const best = rows.find((x) => x.eff > 0) || rows[0];
      return { k, e, rows, best, onSale: rows.filter((x) => x.sale).length, twd: best ? best.twd : Infinity };
    }).sort((a, b) => (b.onSale > 0) - (a.onSale > 0) || a.twd - b.twd);
    const total = items.filter((x) => x.onSale).length;
    view.replaceChildren(
      h('p', { class: 'count', text: `收藏 ${items.length} 款，其中 ${total} 款現在有地區在特價` }),
      h('div', { class: 'rowlist' }, items.map(({ k, e, best, onSale }) => {
        if (!e) {
          return h('div', { class: 'card' },
            h('div', { class: 'result' }, h('span', { class: 'title', text: '這款遊戲目前沒有資料' }), h('span', { class: 'meta', text: '可能已下架，或暫時讀不到。按右邊星號可以移除。' })),
            starBtn(k, 'star'));
        }
        const name = e.n.find(Boolean) || '';
        return h('div', { class: 'card' },
          h('button', { type: 'button', class: 'result', onclick: () => openDetail(e.key, name, e.i) },
            h('span', { class: 'title', text: name }),
            h('span', { class: 'meta' },
              best ? h('span', null, '最便宜：', h('span', { class: 'cc' }, best.c.cc), ` ${best.c.name} ${best.c.cur === 'TWD' ? '' : '約 '}NT$`, h('b', null, nt(best.twd))) : null,
              onSale ? h('span', { class: 'onsale', text: `${onSale} 個地區特價中` }) : h('span', { text: '目前沒有特價' }))),
          starBtn(k, 'star'));
      })),
      nopeSection() || '');
  }

  // ───────── 說明 ─────────
  function renderAbout() {
    const m = S.meta;
    const warn = [...((m.status && m.status.notes) || []), ...((m.status && m.status.warnings) || [])];
    $('#view').replaceChildren(h('div', { class: 'prose' },
      h('section', null, h('h2', null, '這是什麼'),
        h('p', null, '查看任天堂 eShop 各地區的特價，並把同一款遊戲在不同地區的價格換算成新台幣比一比。這是個人使用的非官方工具，與任天堂無關，價格一律以商店實際顯示為準。')),
      h('section', null, h('h2', null, '怎麼用'),
        h('ul', null,
          h('li', null, '「特價」：選地區看現在打折的遊戲，可依折扣、價格、截止時間排序。'),
          h('li', null, '點任何一款遊戲：列出它在各地區的價格，由便宜排到貴。'),
          h('li', null, '「搜尋比價」：沒在特價的遊戲也查得到各地區的定價。'),
          h('li', null, '星號：收藏想買的遊戲，之後在「收藏」看它們有沒有特價。收藏只存在這台裝置的瀏覽器裡。'),
          h('li', null, '圓圈加斜線：不喜歡這款遊戲。按了之後，它在所有地區的特價、搜尋與收藏裡都不再出現；到「收藏」頁最下面可以恢復。同樣只存在這台裝置。'),
          h('li', null, '「隱藏成人向」：預設開啟。是看遊戲名稱裡的字眼判斷，不是依分級，所以可能有漏網或誤判；在「特價」頁的篩選列可以關掉。'),
          h('li', null, '想像 app 一樣開啟：iPhone 用 Safari 開這個網頁，按「分享」再選「加入主畫面」。'))),
      h('section', null, h('h2', null, '標籤的意思'),
        h('ul', null,
          h('li', null, h('span', { class: 'tag zh', text: '中文' }), ' 資料明確標示有中文。'),
          h('li', null, h('span', { class: 'tag zh maybe', text: '中文？' }), ' 推定有中文（其他地區的版本有中文，或商店用中文名稱販售）。不同地區的版本內容可能不同，購買前請再確認。'),
          h('li', null, h('span', { class: 'tag low', text: '史低' }), ` 目前是 ${m.since} 開始追蹤以來的最低價。追蹤滿 ${m.histMinDays} 天後才會出現。`),
          h('li', null, '綠色的「更便宜」提示：同一款遊戲在別的地區換算後比較便宜。'))),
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
          h('li', null, '各地區的商品編號互不相通，跨區比價是靠遊戲名稱配對。名稱差太多的遊戲可能配不起來，會各自獨立顯示。'),
          h('li', null, '資料每天自動更新一次，特價開始與結束的當下可能有幾個小時的落差。')))));
  }

  // ───────── 分頁切換與啟動 ─────────
  const RENDER = { sale: renderSale, search: renderSearch, fav: renderFav, about: renderAbout };
  function go(tab, push) {
    if (!RENDER[tab]) tab = 'sale';
    S.tab = tab;
    document.querySelectorAll('.tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    if (push && location.hash.slice(1) !== tab) {
      try {
        history.replaceState(null, '', '#' + tab);
      } catch {
        /* 有些環境不能改網址，略過 */
      }
    }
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
      banner.textContent = '預覽版：畫面上是範例資料，遊戲價格與折扣不是真的，圖片也不會顯示。';
      banner.hidden = false;
    } else if (hrs > 60) {
      banner.textContent = '資料已經超過兩天沒有更新，價格可能不是最新的。';
      banner.hidden = false;
    }
  }

  async function start(saved) {
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab, true)));
    $('#sheet').addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) closeSheet(); });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
    window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (RENDER[t] && t !== S.tab) go(t, false); });
    try {
      S.meta = await getJson('meta.json');
    } catch (e) {
      $('#updated').textContent = '';
      $('#view').replaceChildren(h('p', { class: 'state' }, h('b', null, '還沒有資料'), '第一次資料更新完成後就會出現。如果一直看到這個訊息，請到 GitHub 的 Actions 頁面看更新有沒有成功。'));
      return;
    }
    if (!country(S.cc) || !country(S.cc).ok) S.cc = (S.meta.countries.find((c) => c.ok) || S.meta.countries[0]).cc;
    showUpdated();
    if (saved.cc && country(saved.cc)) S.cc = saved.cc;
    if (typeof saved.q === 'string') S.q = saved.q;
    if (typeof saved.sq === 'string') S.sq = saved.sq;
    go(RENDER[saved.tab] ? saved.tab : location.hash.slice(1) || 'sale', false);
    refreshFavDot();
    // 在 Claude 裡預覽時，頁面被更新後保留目前看到哪裡
    if (hot && hot.snapshot) hot.snapshot(() => ({ tab: S.tab, cc: S.cc, q: S.q, sq: S.sq }));
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready((d) => start(d || {}));
  else start((hot && hot.data) || {});
})();
