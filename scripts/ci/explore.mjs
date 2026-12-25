// 暫時性的調查腳本：網站上要顯示的縮圖網址，實際連不連得到（不帶 Referer，和 app 的做法一樣）。
import { USER_AGENT } from '../lib/config.mjs';
const H = { 'user-agent': USER_AGENT, accept: 'image/avif,image/webp,image/*,*/*;q=0.8' };
async function head(url) {
  try {
    const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(30000) });
    const buf = await r.arrayBuffer();
    return `HTTP ${r.status} ${r.headers.get('content-type') || ''} ${buf.byteLength} bytes`;
  } catch (e) {
    return 'ERR ' + (e && e.message);
  }
}
const IMG = {
  e: (r) => 'https://www.nintendo.com/eu/media/images/' + r,
  j: (r) => 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/' + r + '?sw=240',
  n: (r) => 'https://img-eshop.cdn.nintendo.net/i/' + r,
  c: (r) => 'https://images.ctfassets.net/o5v89n4kg6h4/' + r + '?w=240&fm=webp',
  u: (r) => 'https://assets.nintendo.com/image/upload/c_fill,w_240/q_auto/f_auto/' + r,
};
const site = 'https://jadequarry.github.io/eshop-sale/data/sale/';
const seen = {};
for (const cc of ['TW', 'HK', 'JP', 'GB']) {
  const r = await fetch(site + cc + '.json', { headers: { 'user-agent': USER_AGENT } });
  const d = await r.json();
  const count = {};
  for (const it of d.items) { const k = it[3] ? it[3].slice(0, 2) : '(無)'; count[k] = (count[k] || 0) + 1; }
  console.log(`\n=== ${cc}：${d.items.length} 款；圖片種類 ${JSON.stringify(count)}`);
  for (const it of d.items) {
    const p = it[3];
    if (!p || p[1] !== ':' || !IMG[p[0]] || (seen[p[0]] || 0) >= 2) continue;
    seen[p[0]] = (seen[p[0]] || 0) + 1;
    console.log(`${p[0]}: ${p.slice(2, 70)} → ${await head(IMG[p[0]](p.slice(2)))}`);
    if (p[0] === 'j') console.log(`   不加參數 → ${await head(IMG.j(p.slice(2)).split('?')[0])}`);
  }
}
// img-eshop：看哪些寬度參數可以用
const one = 'https://img-eshop.cdn.nintendo.net/i/a4b83fe878411b7bf7c156155ce84a709c5c64fd1626a5176ee1bdcbae0924aa.jpg';
console.log('\n=== img-eshop 的寬度參數');
for (const w of ['', '?w=1000', '?w=720', '?w=640', '?w=560', '?w=512', '?w=480', '?w=400', '?w=360', '?w=320', '?w=300', '?w=256', '?w=240', '?w=200', '?w=160', '?w=128']) console.log(`${w || '(不加)'} → ${await head(one + w)}`);
