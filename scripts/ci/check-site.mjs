import { open, check, info, sleep, cards, count, settle, nums, textBad, overflow, finish } from './site-lib.mjs';
const URL0 = 'https://jadequarry.github.io/eshop-sale/';
const j = async (p) => (await fetch(URL0 + 'data/' + p, { cache: 'no-store' })).json();
const step = async (name, f) => { console.log('\n── ' + name); try { await f(); } catch (e) { check(name + '（檢查程式中斷）', false, String(e.stack || e).slice(0, 400)); } };
const meta = await j('meta.json');
const now = Date.now() / 1000;
const BASE = { eu: 'e', us: 'u', hk: 'h', jp: 'j' };
const sale = {}; const cmp = {};

await step('資料檔', async () => {
  info(`更新 ${meta.updated}　地區 ${meta.countries.length}　比價遊戲 ${meta.games}　分檔 ${meta.shards}/${meta.infoShards}`);
  check('每個地區都有匯率', meta.countries.every((c) => meta.rates[c.cur] > 0));
  check('每個地區都有更新到', meta.countries.every((c) => c.ok), meta.countries.filter((c) => !c.ok).map((c) => c.cc).join());
  for (let i = 0; i < meta.shards; i++) Object.assign(cmp, await j(`cmp/${i}.json`));
  let tot = 0; const bad = { 重複: 0, 價格不合理: 0, 沒名稱: 0, 沒配到比價: 0, 價格不一致: 0, 更便宜有誤: 0, 開始時間缺: 0 }; const ex = {};
  let ended = 0; const endedBy = {};
  const hit = (k, s) => { bad[k]++; (ex[k] ||= []).length < 4 && ex[k].push(s); };
  for (const c of meta.countries) {
    const d = (sale[c.cc] = await j(`sale/${c.cc}.json`)); const seen = new Set(); tot += d.items.length;
    if (d.items.length !== c.n) info(`${c.cc} 筆數不同：按鈕 ${c.n}、清單 ${d.items.length}`);
    for (const r of d.items) {
      const [off, t, , , reg, sl, end, start, , , , key, bcc, btwd] = r;
      if (seen.has(off)) hit('重複', `${c.cc} ${t}`); seen.add(off);
      if (!(sl > 0) || !(reg > sl)) hit('價格不合理', `${c.cc} ${t} ${reg}→${sl}`);
      if (!t || !String(t).trim()) hit('沒名稱', `${c.cc} ${off}`);
      if (!start) hit('開始時間缺', `${c.cc} ${t}`);
      if (end && end <= now) { ended++; endedBy[c.cc] = (endedBy[c.cc] || 0) + 1; }
      let e = cmp[key]; if (e && e.r) e = cmp[e.r];
      if (!e || !e.c || !e.c[c.cc]) hit('沒配到比價', `${c.cc} ${t} ${key}`);
      else {
        const q = e.c[c.cc]; if (q[0] === off && (q[2] !== sl || q[1] !== reg)) hit('價格不一致', `${c.cc} ${t} 清單 ${reg}/${sl} 比價 ${q[1]}/${q[2]}`);
        if (bcc) { const b = e.c[bcc]; const cc = meta.countries.find((x) => x.cc === bcc); const tw = b && (b[2] || b[1]) * meta.rates[cc.cur]; const mine = sl * meta.rates[c.cur]; if (!b || Math.abs(tw - btwd) > 1.5 || tw >= mine) hit('更便宜有誤', `${c.cc} ${t} → ${bcc} ${btwd}（實際 ${tw && tw.toFixed(1)}，本區 ${mine.toFixed(1)}）`); }
      }
    }
  }
  info(`特價共 ${tot} 筆；已過期 ${ended} 筆 ${JSON.stringify(endedBy)}`);
  for (const [k, n] of Object.entries(bad)) check('資料：' + k, n === 0, n ? `${n} 筆，例如 ${ex[k].join('；')}` : '');
});

await step('首頁與切換地區', async () => {
  const p = await open(URL0); await settle(p);
  const c0 = await cards(p); check('首頁有列出遊戲', c0.length === 40, `${c0.length} 張卡片，${await count(p)}`);
  check('首頁文字沒有怪字', !(await textBad(p, 'body')), await textBad(p, 'body'));
  check('每張卡片都有縮圖區與價格', c0.every((x) => x.t && x.nt && x.pct > 0));
  for (const c of meta.countries) {
    const t0 = Date.now();
    await p.evaluate((cc) => document.querySelector(`.region[data-cc="${cc}"]`).click(), c.cc);
    const t = await settle(p, new RegExp('^' + c.name)); const l = await cards(p);
    const top = Math.max(...sale[c.cc].items.filter((r) => !(r[6] && r[6] <= now)).map((r) => Math.round((1 - r[5] / r[4]) * 100)));
    const okSort = l.every((x, i) => !i || l[i - 1].pct >= x.pct);
    if (!(t.startsWith(c.name) && l.length === Math.min(40, nums(t).at(-1)) && okSort)) check(`地區 ${c.name}`, false, `${t}／${l.length} 張／排序 ${okSort}`);
    else info(`${c.cc} ${t}　最高折扣 ${l[0].pct}%（資料 ${top}%）　${Date.now() - t0}ms`);
  }
  check('22 個地區都能切換', true);
  check('沒有程式錯誤', !p.errs.length, p.errs.join(' | ')); check('沒有讀不到的檔案', !p.fail.length, p.fail.join(' | '));
  await p.reload(); await settle(p); check('重新整理後記得上次的地區', (await count(p)).startsWith(meta.countries.at(-1).name), await count(p));
  await p.ctx.close();
});

await step('排序、篩選、清單內搜尋', async () => {
  const p = await open(URL0); await settle(p);
  const it = sale.TW.items;
  const price = (l) => l.map((x) => Number(x.nt.replace(/[^\d]/g, '')));
  for (const v of ['price', 'end', 'new', 'name', 'pct']) {
    await p.select('#sortBy', v); await settle(p); const l = await cards(p);
    if (v === 'price') { const a = price(l); check('排序：價格最低', a.every((x, i) => !i || a[i - 1] <= x), a.slice(0, 6).join()); }
    if (v === 'end') check('排序：即將結束，最前面不是已經結束的', !/已結束/.test(l[0].when), l.slice(0, 3).map((x) => x.when).join('、'));
    if (v === 'new') { const st = new Map(it.map((r) => [r[1], r[7]])); const a = l.map((x) => st.get(x.t)); check('排序：最新開始', a.every((x, i) => !i || a[i - 1] >= x)); }
    if (v === 'name') { const a = l.map((x) => x.t); check('排序：依名稱', a.every((x, i) => !i || a[i - 1].localeCompare(x, 'zh-Hant') <= 0), a.slice(0, 3).join('、')); }
  }
  const total = nums(await count(p))[0];
  const press = async (label) => { await p.evaluate((x) => [...document.querySelectorAll('.filters button')].find((b) => b.textContent === x).click(), label); return nums(await settle(p)); };
  const names = await p.evaluate(() => [...document.querySelectorAll('.filters button')].map((b) => b.textContent)); info('篩選按鈕：' + names.join('、'));
  const s1 = (await press('Switch')).at(-1); const s2 = (await press('Switch 2')).at(-1); await press('全部'); check('主機：Switch＋Switch 2＝全部', s1 + s2 === total, `${s1}＋${s2}＝${total}`);
  for (const [label, tag] of [['有中文', /中文/], ['派對', /派對/], ['史低', /史低/], ['這區最便宜', null]]) {
    if (!names.includes(label)) { info('沒有按鈕 ' + label); continue; }
    const n = (await press(label)).at(-1); const l = await cards(p);
    const ok = tag ? l.every((x) => x.tags.some((t) => tag.test(t))) : l.every((x) => !x.hint);
    check(`篩選：${label}`, ok && (n > 0 || !l.length), `${n} 款`); await press(label);
  }
  check('關掉篩選後回到原本的數量', nums(await count(p))[0] === total);
  const word = it[200][1].replace(/[^\p{L}\p{N}]/gu, '').slice(0, 4);
  await p.type('#saleFilter', word); await settle(p); const l = await cards(p); check('清單內搜尋', l.length > 0, `「${word}」→ ${await count(p)}`);
  await p.evaluate(() => { const i = document.querySelector('#saleFilter'); i.value = 'zzzqqqxxx'; i.dispatchEvent(new Event('input')); }); await sleep(200);
  check('搜不到時有說明', /沒有符合條件/.test(await p.evaluate(() => document.querySelector('.list').textContent)), await count(p));
  await p.evaluate(() => { const i = document.querySelector('#saleFilter'); i.value = ''; i.dispatchEvent(new Event('input')); }); await settle(p);
  for (let k = 0; k < 6; k++) { await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await sleep(350); }
  const all = await cards(p); const uniq = new Set(await p.evaluate(() => [...document.querySelectorAll('.list [data-fav]')].map((b) => b.dataset.fav)));
  check('往下捲會繼續載入，而且不重複', all.length >= 200 && uniq.size === all.length, `${all.length} 張、不重複 ${uniq.size}`);
  // 大地區的反應速度
  await p.evaluate(() => document.querySelector('.region[data-cc="GB"]').click()); await settle(p, /^英國/);
  const ms = await p.evaluate(async () => { const s = document.querySelector('#sortBy'); s.value = 'name'; const t = performance.now(); s.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r)); const a = performance.now() - t; const i = document.querySelector('#saleFilter'); const t2 = performance.now(); i.value = 'a'; i.dispatchEvent(new Event('input')); await new Promise((r) => setTimeout(r)); return [Math.round(a), Math.round(performance.now() - t2)]; });
  check('英國 7,000 多款：依名稱排序不卡', ms[0] < 400, `排序 ${ms[0]}ms、打字 ${ms[1]}ms`);
  check('沒有程式錯誤', !p.errs.length, p.errs.join(' | ')); await p.ctx.close();
});

await step('網路慢時切換地區', async () => {
  const p = await open(URL0); await settle(p); p.slow = { re: /sale\/JP\.json/, ms: 3000 };
  await p.evaluate(() => document.querySelector('.region[data-cc="JP"]').click()); await sleep(1500);
  const n = await p.evaluate(() => document.querySelectorAll('.list > .card').length); check('還沒讀完時，不會混進上一個地區的遊戲', n === 0, `讀取中卻出現 ${n} 張卡片`);
  await settle(p, /^日本/); check('讀完後顯示正確', (await cards(p)).length === 40); await p.ctx.close();
});

await step('遊戲頁：各種遊戲都開開看', async () => {
  const p = await open(URL0, { db: false }); await settle(p);
  const keys = Object.keys(cmp).filter((k) => cmp[k].c); const pick = [];
  for (let i = 0; i < 90; i++) pick.push(keys[(i * 7919 + 13) % keys.length]);
  for (const cc of ['TW', 'HK', 'JP', 'US', 'GB', 'BR']) for (let i = 0; i < 12; i++) pick.push(sale[cc].items[(i * 97) % sale[cc].items.length][11]);
  let hidden = 0; const odd = []; const stat = { 語言: 0, 資訊: 0, 畫面: 0 };
  for (const k of pick) {
    await p.evaluate((x) => { location.hash = '#g/' + encodeURIComponent(x); }, k);
    let st = ''; for (let i = 0; i < 80; i++) { st = await p.evaluate(() => (document.querySelector('.gtabs') ? 'ok' : (document.querySelector('#gameBody') || {}).innerText || '')); if (st === 'ok' || /沒有開放|找不到|讀不到/.test(st)) break; await sleep(50); }
    if (/沒有開放/.test(st)) { hidden++; continue; }
    if (st !== 'ok') { odd.push(`${k}：${st.replace(/\s+/g, ' ').slice(0, 60)}`); continue; }
    for (const t of ['price', 'lang', 'review', 'info', 'shots']) {
      await p.evaluate((x) => document.querySelector(`[data-gtab="${x}"]`).click(), t);
      for (let i = 0; i < 60; i++) { if (!(await p.evaluate(() => /正在讀取…/.test(document.querySelector('.gpanel').innerText)))) break; await sleep(50); }
      const b = await textBad(p, '.gpanel'); if (b) odd.push(`${k}/${t}：${b}`);
      if (t === 'lang' && await p.evaluate(() => !!document.querySelector('.langs'))) stat.語言++;
      if (t === 'info' && await p.evaluate(() => !!document.querySelector('.kvs'))) stat.資訊++;
      if (t === 'shots' && await p.evaluate(() => !!document.querySelector('.shot'))) stat.畫面++;
    }
    const b = await textBad(p, '#gameBody'); if (b) odd.push(`${k}：${b}`);
    const o = await overflow(p); if (o) odd.push(`${k} 超出寬度：${o}`);
  }
  check(`開了 ${pick.length} 款，五個分頁都正常`, !odd.length, odd.slice(0, 8).join('；')); info(`其中沒開放顯示 ${hidden} 款；有資料：${JSON.stringify(stat)}`);
  check('沒有程式錯誤', !p.errs.length, [...new Set(p.errs)].slice(0, 4).join(' | ')); await p.ctx.close();
});

await step('遊戲頁：返回、直接開網址、壞網址', async () => {
  const p = await open(URL0); await settle(p);
  await p.evaluate(() => scrollTo(0, 1200)); await sleep(200); const y = await p.evaluate(() => scrollY);
  await p.evaluate(() => document.querySelectorAll('.list .card-main')[8].click()); await p.waitForSelector('.gtabs'); await sleep(400);
  const h1 = await p.evaluate(() => location.hash); await p.goBack(); await sleep(400);
  check('按返回回到清單，停在原位', await p.evaluate((v) => document.querySelector('#game').hidden && Math.abs(scrollY - v) < 5, y));
  await p.goForward(); await p.waitForSelector('.gtabs'); check('按下一頁會再打開', await p.evaluate(() => !document.querySelector('#game').hidden));
  await p.reload(); await p.waitForSelector('.gtabs'); check('在遊戲頁重新整理，還是同一款', (await p.evaluate(() => location.hash)) === h1);
  await p.evaluate(() => document.querySelector('.gtop .icon-btn').click()); await sleep(500); check('重新整理後按返回也能回清單', await p.evaluate(() => document.querySelector('#game').hidden));
  await p.goto(URL0 + '#g/zzzz999'); await sleep(1500); check('不存在的遊戲有說明', /找不到/.test(await p.evaluate(() => document.querySelector('#gameBody').innerText)));
  await p.keyboard.press('Escape'); await sleep(400); check('按 Esc 可以離開', await p.evaluate(() => document.querySelector('#game').hidden));
  check('沒有程式錯誤', !p.errs.length, p.errs.join(' | ')); await p.ctx.close();
});

await step('圖片放大', async () => {
  const k = 'h2e4p';
  for (const [w, h] of [[1966, 699], [1366, 650], [820, 1180], [390, 844], [844, 390]]) {
    const p = await open(`${URL0}#g/${k}/p0`, { w, h, images: true, db: false });
    await p.waitForFunction(() => { const i = document.querySelector('.vstage img'); return i && i.complete && i.naturalWidth; }, { timeout: 20000 }).catch(() => {}); await sleep(200);
    const m = await p.evaluate(() => { const i = document.querySelector('.vstage img'); if (!i) return null; const r = i.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, i.naturalWidth / i.naturalHeight, r.width / r.height]; });
    check(`放大 ${w}×${h}：整張在畫面裡、比例不變`, !!m && m[0] >= -1 && m[1] >= -1 && m[2] <= w + 1 && m[3] <= h + 1 && Math.abs(m[4] / m[5] - 1) < 0.02, m ? `${Math.round(m[2] - m[0])}×${Math.round(m[3] - m[1])}` : '沒打開');
    if (w === 1966) {
      await p.keyboard.press('ArrowRight'); await sleep(200); check('方向鍵換下一張', /^2 \//.test(await p.evaluate(() => document.querySelector('.vcount').textContent)));
      await p.mouse.click(w / 2, h / 2); await sleep(150); await p.keyboard.press('ArrowRight'); await sleep(200);
      check('點過圖片之後，方向鍵還能用', /^3 \//.test(await p.evaluate(() => document.querySelector('.vcount').textContent)), await p.evaluate(() => document.querySelector('.vcount').textContent));
      await p.evaluate(() => document.querySelector('.vnav.prev').click()); await sleep(150); await p.keyboard.press('Escape'); await sleep(300);
      check('按 Esc 只關掉圖片，留在遊戲頁', await p.evaluate(() => document.querySelector('#viewer').hidden && !document.querySelector('#game').hidden));
    }
    await p.ctx.close();
  }
});

await step('收藏與不喜歡', async () => {
  const p = await open(URL0, { db: false }); await settle(p);
  const L = () => cards(p); const a = await L(); const n0 = nums(await count(p))[0];
  await p.evaluate(() => { const b = document.querySelectorAll('.list .star'); b[0].click(); b[1].click(); b[2].click(); }); await sleep(600);
  check('收藏後紅點出現', await p.evaluate(() => !document.querySelector('#favDot').hidden));
  await p.evaluate(() => document.querySelector('[data-tab="fav"]').click()); await settle(p, /收藏 3 款/); check('收藏頁列出 3 款', /收藏 3 款/.test(await count(p)), await count(p)); check('收藏頁文字正常', !(await textBad(p, '#view')), await textBad(p, '#view'));
  await p.reload(); await settle(p, /收藏/); check('重新整理後收藏還在', /收藏 3 款/.test(await count(p)));
  await p.evaluate(() => document.querySelector('[data-tab="sale"]').click()); await settle(p);
  await p.evaluate(() => document.querySelectorAll('.list .nope')[0].click()); await sleep(500);
  const b = await L(); check('不喜歡後從清單消失、數量少 1', b[0].t !== a[0].t && nums(await count(p))[0] === n0 - 1, `${a[0].t} → ${b[0].t}`);
  await p.evaluate(() => document.querySelector('#toast button').click()); await sleep(500);
  const c = await L(); check('按復原會回來', c[0].t === a[0].t && nums(await count(p))[0] === n0);
  check('復原後，原本的收藏也要回來', await p.evaluate(() => document.querySelectorAll('.list .star')[0].getAttribute('aria-pressed') === 'true'));
  await p.evaluate(() => document.querySelectorAll('.list .nope')[4].click()); await sleep(900); const gone = a[4].t;
  await p.evaluate(() => document.querySelector('[data-tab="search"]').click()); await settle(p, /可以搜尋/);
  await p.evaluate((q) => { const i = document.querySelector('#searchAll'); i.value = q; i.dispatchEvent(new Event('input')); }, gone); await sleep(300);
  check('不喜歡的遊戲在搜尋裡也找不到', !(await p.evaluate((q) => [...document.querySelectorAll('.result .title')].some((x) => x.textContent === q), gone)), gone);
  await p.evaluate(() => document.querySelector('[data-tab="fav"]').click()); await sleep(1200);
  check('收藏頁有「不喜歡的遊戲」清單', await p.evaluate((q) => (document.querySelector('.nopes') || {}).innerText?.includes(q), gone));
  await p.evaluate(() => document.querySelector('.nopes button').click()); await sleep(900); check('恢復顯示', await p.evaluate(() => !document.querySelector('.nopes')));
  // 從遊戲頁按不喜歡
  await p.evaluate(() => document.querySelector('[data-tab="sale"]').click()); await settle(p); const d = await L();
  await p.evaluate(() => document.querySelectorAll('.list .card-main')[6].click()); await p.waitForSelector('.gtop .nope-btn'); await p.evaluate(() => document.querySelector('.gtop .nope-btn').click()); await sleep(900);
  const e = await L(); check('在遊戲頁按不喜歡：回到清單而且消失', (await p.evaluate(() => document.querySelector('#game').hidden)) && !e.some((x) => x.t === d[6].t), d[6].t);
  check('沒有程式錯誤', !p.errs.length, p.errs.join(' | ')); await p.ctx.close();
});

await step('切回來自動換新資料', async () => {
  const p = await open(URL0, { db: false }); await settle(p); const vis = (add) => p.evaluate((x) => { window.__old = 1; const t = Date.now; Date.now = () => t() + x; document.dispatchEvent(new Event('visibilitychange')); }, add);
  await vis(700000); await sleep(1500); check('資料沒變就不重新載入', await p.evaluate(() => window.__old === 1)); await p.ctx.close();
});

await step('搜尋比價', async () => {
  const p = await open(URL0 + '#search', { db: false }); info(await settle(p, /可以搜尋/));
  const q = async (w) => { await p.evaluate((x) => { const i = document.querySelector('#searchAll'); i.value = x; i.dispatchEvent(new Event('input')); }, w); await sleep(250); return p.evaluate(() => [document.querySelector('.count').textContent, [...document.querySelectorAll('.result .title')].slice(0, 3).map((x) => x.textContent)]); };
  for (const w of ['薩爾達', 'zelda', 'ゼルダ', '瑪利歐', 'mario kart', '寶可夢', 'Pokémon', 'pokemon', 'hades', '集合啦', 'lego star wars', 'dr mario', 'motogp26']) { const [t, l] = await q(w); check(`搜尋「${w}」`, l.length > 0, `${t}　${l.join('、')}`); }
  const [t] = await q('鬼'); info('一個字：' + t); const [t2] = await q('qqzzxx'); check('搜不到有說明', /找到 0 款/.test(t2), t2);
  await q('zelda'); await p.evaluate(() => document.querySelector('.result').click()); await p.waitForSelector('.gtabs', { timeout: 8000 }); await sleep(300); await p.goBack(); await sleep(400);
  check('從搜尋開遊戲再返回，搜尋字還在', await p.evaluate(() => document.querySelector('#searchAll').value === 'zelda' && document.querySelectorAll('.result').length > 0));
  check('沒有程式錯誤', !p.errs.length, p.errs.join(' | ')); await p.ctx.close();
});

await step('說明頁、管理員頁、公告', async () => {
  const p = await open(URL0 + '#about'); await sleep(2500); check('說明頁文字正常', !(await textBad(p, '#view')), await textBad(p, '#view'));
  const nt = await p.evaluate(() => [document.querySelector('#notice').hidden, document.querySelector('#notice').innerText]); info('公告：' + JSON.stringify(nt));
  if (!nt[0]) { await p.evaluate(() => document.querySelector('#notice button').click()); await p.reload(); await sleep(2500); check('公告按叉叉後不再出現', await p.evaluate(() => document.querySelector('#notice').hidden)); }
  await p.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector('.brand').click(); }); await sleep(3000);
  const a = await p.evaluate(() => document.querySelector('#view').innerText); check('連點五下：一般人只看到代碼頁', /還不是管理員/.test(a), a.replace(/\s+/g, ' ').slice(0, 60)); check('一般人看不到管理員分頁', await p.evaluate(() => document.querySelector('#adminTab').hidden));
  check('沒有程式錯誤', !p.errs.length, p.errs.join(' | ')); await p.ctx.close();
});

await step('玩家標籤（只讀）', async () => {
  const p = await open(URL0); await settle(p); await p.evaluate(() => document.querySelector('.list .card-main').click()); await p.waitForSelector('.gtabs'); await p.evaluate(() => document.querySelector('[data-gtab="review"]').click()); await sleep(2500);
  const t = await p.evaluate(() => (document.querySelector('.ptag-box') || {}).innerText || '（沒有這一區）'); check('評論分頁讀得到玩家標籤', !/讀不到|正在讀取|沒有這一區/.test(t), t.replace(/\s+/g, ' ').slice(0, 80));
  await p.evaluate(() => document.querySelector('.ptag-add').click()); check('按新增標籤會出現輸入框', await p.evaluate(() => !document.querySelector('.ptag-form').hidden && document.activeElement.id === 'ptagInput'));
  await p.evaluate(() => document.querySelector('.ptag-no').click()); check('按取消會收起來', await p.evaluate(() => document.querySelector('.ptag-form').hidden));
  const links = await p.evaluate(() => [...document.querySelectorAll('.rev')].map((a) => a.href)); check('三個外部評價連結', links.length === 3 && links.every((x) => x.startsWith('https://')), links.map((x) => x.slice(0, 70)).join('　')); await p.ctx.close();
});

await step('各種螢幕寬度', async () => {
  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [1366, 700], [1966, 700]]) {
    const p = await open(URL0, { w, h, db: false }); await settle(p); const bad = [];
    for (const t of ['sale', 'search', 'fav', 'about']) { await p.evaluate((x) => document.querySelector(`[data-tab="${x}"]`).click(), t); await sleep(700); const o = await overflow(p); if (o) bad.push(`${t}:${o}`); }
    check(`寬 ${w}：四個分頁都沒有超出畫面`, !bad.length, bad.join('；'));
    if (w === 1366) { await p.evaluate(() => document.querySelector('[data-tab="sale"]').click()); await settle(p); const r = await p.evaluate(() => { const e = document.querySelector('.regions'); return [e.clientWidth, e.scrollWidth, e.offsetHeight - e.clientHeight, getComputedStyle(e).scrollbarWidth]; }); check('電腦用滑鼠也能選到後面的地區', r[1] <= r[0] + 1 || r[2] > 0, `看得到 ${r[0]}px、全部 ${r[1]}px、捲軸 ${r[3]}`); }
    await p.ctx.close();
  }
});

await step('縮圖載得到嗎', async () => {
  for (const cc of ['TW', 'HK', 'JP', 'US', 'GB']) {
    const p = await open(URL0, { images: true, db: false, h: 1400 }); await settle(p); await p.evaluate((x) => document.querySelector(`.region[data-cc="${x}"]`).click(), cc); await settle(p, new RegExp('^' + meta.countries.find((c) => c.cc === cc).name));
    for (let y = 0; y < 4000; y += 700) { await p.evaluate((v) => scrollTo(0, v), y); await sleep(500); } await sleep(2500);
    const r = await p.evaluate(() => { const c = [...document.querySelectorAll('.list > .card')].slice(0, 36); return [c.length, c.filter((x) => x.querySelector('.thumb img.ok')).length, c.filter((x) => !x.querySelector('.thumb img.ok')).map((x) => x.querySelector('.title').textContent).slice(0, 4)]; });
    check(`${cc} 前 36 款縮圖`, r[1] >= r[0] - 1, `${r[1]}/${r[0]} ${r[2].join('、')}`); await p.ctx.close();
  }
});
await finish();
