// 用一般訪客的身分，確認廠商黑名單在線上有效；同時用「連不到資料庫」的訪客當對照（應該看得到）
import { open, check, info, sleep, count, settle, finish } from './site-lib.mjs';
const WHO = '17Studio'; const nq = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
for (const [name, dir, only] of [['SSShop PC', 'steam-sale', ['Draw Rider', 'Super Lumberjack', 'Hidden Legends']], ['SSShop', 'eshop-sale', ['Repit', 'Toilet Hero', 'Medieval Fantasy: Jigsaw Puzzle', '911: Prey', 'Idol Symphony', 'Very Scary Game', 'Soviet Project', 'Doku Girls 3']]]) {
  console.log('\n══ ' + name); const U = `https://jadequarry.github.io/${dir}/`; const j = async (p) => (await fetch(U + 'data/' + p, { cache: 'no-store' })).json();
  const meta = await j('meta.json'); info('更新', meta.updated, 'mk', meta.mk); if (!meta.mk) { info('還沒發布，跳過'); continue; }
  const makers = await j('makers.json'); const m = makers.find((x) => nq(x[0]) === nq(WHO)); info('廠商', makers.length, '家', JSON.stringify(m)); const mk = (await j(`mk/${parseInt(m[1], 36) % meta.mk}.json`))[m[1]]; const set = new Set(mk.n);
  const find = async (p, q) => { await p.evaluate((x) => { const i = document.querySelector('#searchAll'); i.value = x; i.dispatchEvent(new Event('input')); }, q); await sleep(250); return p.$$eval('.result .title', (x) => x.map((y) => y.textContent)); };
  const seen = async (p) => { await settle(p); return p.evaluate(async () => { let n = -1; for (let i = 0; i < 400; i++) { scrollTo(0, 1e7); await new Promise((r) => setTimeout(r, 60)); const k = document.querySelectorAll('.list > .card').length; if (k === n && i % 5 === 4) break; if (i % 5 === 0) n = k; } return [...document.querySelectorAll('.list > .card .title')].map((x) => x.textContent); }); };
  const ready = async (p) => { for (let i = 0; i < 160 && !/可以搜尋/.test(await count(p)); i++) await sleep(125); };
  const free = await open(U + '#search', { db: false }); await ready(free); const p = await open(U + '#search'); await ready(p); await sleep(1500);
  if (dir === 'steam-sale') for (const x of [free, p]) { await find(x, 'draw'); await x.evaluate(() => [...document.querySelectorAll('#view button')].find((b) => /也一起找/.test(b.textContent)).click()); for (let i = 0; i < 80 && (await x.evaluate(() => [...document.querySelectorAll('#view button')].some((b) => /也一起找/.test(b.textContent)))); i++) await sleep(250); await sleep(1500); info('搜尋範圍', await count(x)); }
  for (const q of only) { const a = (await find(free, q)).filter((t) => set.has(t)).length, b = (await find(p, q)).filter((t) => set.has(t)).length; check(`搜尋「${q}」看不到`, a > 0 && b === 0, `沒有黑名單時 ${a} 款 → 現在 ${b} 款`); }
  for (const k of [mk.k[0], mk.k[Math.floor(mk.k.length / 2)], mk.k.at(-1)]) { const g = await open(U + '#g/' + k); await sleep(2500); const t = await g.$eval('#gameBody', (x) => x.innerText.trim().replace(/\s+/g, ' ').slice(0, 60)); check('直接開網址看不到　' + mk.n[mk.k.indexOf(k)], /沒有開放顯示/.test(t), t); await g.close(); }
  const s = await open(U); await sleep(1500); const list = await seen(s); check('特價清單看不到', list.length > 100 && !list.some((t) => set.has(t)), `${await count(s)}，看了 ${list.length} 款`);
  const f = await open(U, { db: false }); const l2 = await seen(f); info('對照（沒有黑名單）', await count(f), '其中這家', l2.filter((t) => set.has(t)).length, '款');
  check('訪客的畫面與存檔都沒有廠商名稱', !(await s.evaluate(() => document.documentElement.innerHTML + JSON.stringify(localStorage))).includes(WHO)); check('沒有程式錯誤', !p.errs.length && !s.errs.length, [...p.errs, ...s.errs].join());
}
await finish();
