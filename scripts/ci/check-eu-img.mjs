// 調查用：歐洲清單裡少數載不到／沒有圖的遊戲，官方資料到底給了哪些圖片欄位、哪個網址才載得到。
// 只讀歐洲官方搜尋介面（跟平常更新一樣的 21 次請求）加上幾十次圖片檢查，結果印在執行紀錄裡。
import { USER_AGENT, URLS } from '../lib/config.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const H = { 'user-agent': USER_AGENT, accept: 'application/json' };

async function solr(params) {
  const r = await fetch(`${URLS.euSolr}?${params}`, { headers: H, signal: AbortSignal.timeout(30000) });
  const j = await r.json();
  return (j.response && j.response.docs) || [];
}
async function head(url) {
  try {
    let r = await fetch(url, { method: 'HEAD', headers: { 'user-agent': USER_AGENT, accept: 'image/*' }, signal: AbortSignal.timeout(10000) });
    if (r.status === 405 || r.status === 403) {
      r = await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'image/*', range: 'bytes=0-0' }, signal: AbortSignal.timeout(10000) });
    }
    return `${r.status} ${r.headers.get('content-type') || ''} ${r.headers.get('content-length') || ''}`;
  } catch (e) {
    return `失敗 ${e.message}`;
  }
}
const abs = (u) => (String(u).startsWith('//') ? 'https:' + u : String(u));

// 1) 整份清單：圖片欄位的網址長什麼樣子
const shapes = new Map();
const noSq = [];
const euHost = [];
let total = 0;
for (let start = 0; ; start += 1000) {
  const docs = await solr(
    `q=*&wt=json&rows=1000&start=${start}&sort=${encodeURIComponent('fs_id asc')}&fq=${encodeURIComponent('type:GAME AND nsuid_txt:*')}` +
      `&fl=${encodeURIComponent('title,fs_id,image_url_sq_s,image_url_h2x1_s,image_url,image_url_tm_s')}`,
  );
  if (!docs.length) break;
  total += docs.length;
  for (const d of docs) {
    const sq = abs(d.image_url_sq_s || '');
    const shape = sq
      ? sq.replace(/^https:\/\/assets\.nintendo\.eu\/image\/([a-z]+)\/(.*)\/[^/]+$/, (m, kind, mid) => `assets.nintendo.eu/image/${kind}/${mid.replace(/[A-Za-z0-9]{16,}/g, '{id}')}/{id}`)
          .replace(/^https:\/\/assets\.nintendo\.eu\/image\/([a-z]+)\/[^/]+$/, 'assets.nintendo.eu/image/$1/{id}')
          .replace(/^https:\/\/www\.nintendo\.com\/eu\/media\/images\/.*$/, 'www.nintendo.com/eu/media/images/…')
          .replace(/^https:\/\/fs-prod-cdn\.nintendo-europe\.com\/media\/images\/.*$/, 'fs-prod-cdn.nintendo-europe.com/media/images/…')
      : '（沒有方形圖）';
    shapes.set(shape, (shapes.get(shape) || 0) + 1);
    if (!sq) noSq.push(d);
    else if (sq.includes('assets.nintendo.eu')) euHost.push(d);
  }
  await sleep(300);
}
console.log(`清單共 ${total} 款。方形圖網址的樣式：`);
for (const [k, n] of [...shapes].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${n}　${k}`);
console.log(`\n沒有方形圖的 ${noSq.length} 款（列前 12 款的其他圖片欄位）：`);
for (const d of noSq.slice(0, 12)) console.log('  ' + JSON.stringify(d));

// 2) 指定的幾款：所有跟圖片有關的欄位，逐一檢查載不載得到
for (const q of ['myPOPGOES', 'The Merlies', 'Psychiatric Prison Romance']) {
  await sleep(500);
  const docs = await solr(`q=${encodeURIComponent(q)}&wt=json&rows=2&fq=${encodeURIComponent('type:GAME')}&fl=*`);
  for (const d of docs.slice(0, 1)) {
    console.log(`\n── ${d.title}（fs_id ${d.fs_id}）──`);
    const urls = new Map();
    for (const [k, v] of Object.entries(d)) {
      const s = Array.isArray(v) ? v.join(' ') : String(v);
      if (/image|img|banner|packshot/i.test(k) || /assets\.nintendo|\.(jpg|jpeg|png|webp)/i.test(s)) {
        console.log(`  ${k} = ${s.slice(0, 260)}`);
        for (const u of s.match(/(?:https?:)?\/\/[^\s"']+/g) || []) urls.set(abs(u), k);
      }
    }
    for (const [u] of urls) {
      await sleep(200);
      console.log(`  檢查 ${u.slice(0, 150)} → ${await head(u)}`);
      const m = u.match(/^https:\/\/assets\.nintendo\.eu\/image\/([a-z]+)\/(?:(.*)\/)?([^/]+)$/);
      if (m) {
        for (const v of [`https://assets.nintendo.eu/image/${m[1]}/f_auto,q_auto,w_240/${m[3]}`, `https://assets.nintendo.eu/image/${m[1]}/f_auto,q_auto,w_500/${m[3]}`, `https://assets.nintendo.eu/image/${m[1]}/${m[3]}`, `https://assets.nintendo.eu/image/upload/f_auto,q_auto,w_240/${m[3]}`]) {
          if (v === u) continue;
          await sleep(200);
          console.log(`    變化 ${v.slice(0, 150)} → ${await head(v)}`);
        }
      }
    }
  }
}

// 3) 用新主機圖片的遊戲：抽 60 款，比較「原網址」「w_240」兩種載不載得到
let bad = 0;
const step = Math.max(1, Math.floor(euHost.length / 60));
const sample = euHost.filter((_, i) => i % step === 0).slice(0, 60);
console.log(`\n方形圖在新主機的共 ${euHost.length} 款，抽 ${sample.length} 款：`);
for (const d of sample) {
  const u = abs(d.image_url_sq_s);
  const id = u.split('/').pop();
  const kind = (u.match(/\/image\/([a-z]+)\//) || [])[1] || 'private';
  await sleep(150);
  const a = await head(u);
  await sleep(150);
  const b = await head(`https://assets.nintendo.eu/image/${kind}/f_auto,q_auto,w_240/${id}`);
  if (!a.startsWith('200') || !b.startsWith('200')) {
    bad++;
    const h2 = d.image_url_h2x1_s ? abs(d.image_url_h2x1_s) : '';
    console.log(`  ${d.title}｜原網址 ${u.slice(0, 120)} → ${a}｜w_240 → ${b}｜橫幅圖 ${h2.slice(0, 120)} → ${h2 ? await head(h2) : '無'}`);
  }
}
console.log(`抽查結果：${sample.length - bad} 款兩種都正常，${bad} 款有問題`);
console.log('\n完成');
