// 抽查網站要顯示的縮圖連不連得到。
// 做法：把各地區特價清單裡的圖片依「來源主機」分組，每種來源抽一些（預設 80 張），
// 只問狀態（HEAD）、不下載圖片；同一張圖不會重複問。結果寫在更新紀錄裡，
// 方便知道哪些遊戲沒有縮圖、是哪個來源有問題。這支出錯不影響更新。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { USER_AGENT } from '../lib/config.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = path.join(path.resolve(root, process.env.OUT_DIR || 'site/data'), 'sale');
// 和 site/app.js 裡的 IMG 對照表一致（改那邊時這裡也要改）
const IMG = {
  e: (r) => 'https://www.nintendo.com/eu/media/images/' + r,
  a: (r) => 'https://assets.nintendo.eu/image/private/f_auto,q_auto,w_240/' + r,
  j: (r) => 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/' + r + '?sw=240',
  h: (r) => 'https://store.nintendo.com.hk/media/catalog/product/' + r,
  n: (r) => 'https://img-eshop.cdn.nintendo.net/i/' + r + '?w=640',
  c: (r) => 'https://images.ctfassets.net/o5v89n4kg6h4/' + r + '?w=240&fm=webp',
  u: (r) => 'https://assets.nintendo.com/image/upload/c_fill,w_240/q_auto/f_auto/' + r,
  l: (r) => 'https://www.nintendo.com/hk/software/img/bnr/' + r,
  t: (r) => 'https://www.nintendo.com/tw/software/img/bnr/' + r,
};
const NAME = { e: '歐洲官網', a: '歐洲圖片主機', j: '日本商店', h: '香港商店', n: 'eShop 圖片主機', c: '香港官網', u: '美國圖片主機', l: '香港舊清單', t: '臺灣舊清單', https: '完整網址' };
const first = (p) => String(p || '').split('|')[0];
const urlOf = (p) => (p && p[1] === ':' && IMG[p[0]] ? IMG[p[0]](p.slice(2)) : /^https:\/\//.test(p || '') ? p : '');
const PER = Number(process.env.IMG_SAMPLE || 80);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function head(url) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const r = await fetch(url, {
        method,
        headers: { 'user-agent': USER_AGENT, accept: 'image/avif,image/webp,image/*,*/*;q=0.8', ...(method === 'GET' ? { range: 'bytes=0-0' } : {}) },
        signal: AbortSignal.timeout(8000),
      });
      if (method === 'GET') await r.arrayBuffer().catch(() => {});
      if (method === 'HEAD' && (r.status === 405 || r.status === 501)) continue; // 不支援 HEAD 就改用 GET
      return { status: r.status, type: r.headers.get('content-type') || '', len: Number(r.headers.get('content-length')) || 0 };
    } catch (e) {
      if (method === 'GET') return { status: 0, type: String((e && e.cause && e.cause.code) || (e && e.message) || '') };
    }
  }
  return { status: 0, type: '' };
}

export async function checkImages({ log = console.log } = {}) {
  let files = [];
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  } catch {
    log('還沒有資料可以檢查');
    return { none: 0, bad: 0 };
  }
  const groups = new Map(); // 來源 → Map(網址 → 「地區 遊戲名稱」)
  let noneAll = 0;
  let rowsAll = 0;
  const noneLines = [];
  for (const f of files) {
    const d = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
    if (!d.items.length) continue;
    rowsAll += d.items.length;
    const none = d.items.filter((r) => !urlOf(first(r[3])));
    noneAll += none.length;
    if (none.length) noneLines.push(`${d.cc}：特價 ${d.items.length} 款，沒有圖的 ${none.length} 款（例：${none.slice(0, 3).map((r) => r[1]).join('、')}）`);
    for (const r of d.items) {
      const p = first(r[3]);
      const url = urlOf(p);
      if (!url) continue;
      const k = p[1] === ':' ? p[0] : 'https';
      if (!groups.has(k)) groups.set(k, new Map());
      if (!groups.get(k).has(url)) groups.get(k).set(url, `${d.cc} ${r[1]}`);
    }
  }
  log(`各地區特價共 ${rowsAll} 筆，其中沒有圖的 ${noneAll} 筆`);
  for (const l of noneLines) log('  ' + l);

  let badAll = 0;
  const deadline = Date.now() + Number(process.env.IMG_CHECK_SECONDS || 150) * 1000; // 整個抽查的時間上限
  for (const [k, urls] of groups) {
    const all = [...urls.keys()];
    const step = Math.max(1, Math.floor(all.length / PER));
    let sample = all.filter((_, i) => i % step === 0).slice(0, PER);
    let ok = 0;
    let bytes = 0;
    let sized = 0;
    const bad = [];
    for (let i = 0; i < sample.length; i += 4) {
      // 時間到了，或這個來源一開始就整批連不上（多半是這台機器連不到，不是圖片的問題）：不再問下去
      if (Date.now() > deadline || (i >= 8 && ok === 0)) {
        sample = sample.slice(0, i);
        break;
      }
      const res = await Promise.all(sample.slice(i, i + 4).map((u) => head(u)));
      res.forEach((x, j) => {
        if (x.status >= 200 && x.status < 300 && /^image\//.test(x.type)) {
          ok++;
          if (x.len) {
            bytes += x.len;
            sized++;
          }
        }
        else bad.push(`${urls.get(sample[i + j])}｜${sample[i + j]}｜HTTP ${x.status} ${x.type}`.slice(0, 300));
      });
      await sleep(150);
    }
    badAll += bad.length;
    log(`${NAME[k] || k}：${all.length} 張，抽 ${sample.length} 張，${ok} 張正常${bad.length ? `，${bad.length} 張載不到` : ''}${sized ? `，平均 ${Math.round(bytes / sized / 1024)} KB` : ''}`);
    for (const b of bad.slice(0, 5)) log('  載不到：' + b);
  }
  log(badAll ? `抽查到 ${badAll} 張縮圖載不到` : '抽查的縮圖都正常');
  return { none: noneAll, bad: badAll };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await checkImages();
}
