// 暫時性的調查腳本：官方商品頁自己用哪些尺寸參數載圖。
import { USER_AGENT } from '../lib/config.mjs';
const H = { 'user-agent': USER_AGENT, accept: '*/*' };
const r = await fetch('https://ec.nintendo.com/HK/zh/titles/70010000104190', { headers: H });
const t = (await r.text()).replace(/\\u0026/g, '&').replace(/&amp;/g, '&');
const qs = {};
for (const m of t.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/[0-9a-f]{64}\.(?:jpg|png|jpeg|webp)(\?[^"'\\\s,)<>]*)?/g)) { const k = m[1] || '(不加)'; qs[k] = (qs[k] || 0) + 1; }
console.log('商品頁裡 img-eshop 圖片用到的參數：' + JSON.stringify(qs));
const hosts = {};
for (const m of t.matchAll(/https:\/\/([a-z0-9.-]+)\/[^"'\\\s<>]*\.(?:jpg|jpeg|png|webp)/g)) hosts[m[1]] = (hosts[m[1]] || 0) + 1;
console.log('頁面裡的圖片主機：' + JSON.stringify(hosts));
const i = t.indexOf('srcSet') >= 0 ? t.indexOf('srcSet') : t.indexOf('srcset');
console.log('srcset 範例：' + (i >= 0 ? t.slice(i, i + 500).replace(/\s+/g, ' ') : '沒有'));
const one = 'https://img-eshop.cdn.nintendo.net/i/a4b83fe878411b7bf7c156155ce84a709c5c64fd1626a5176ee1bdcbae0924aa.jpg';
async function size(u) { try { const x = await fetch(u, { headers: { ...H, accept: 'image/avif,image/webp,image/*' } }); const b = await x.arrayBuffer(); return `HTTP ${x.status} ${x.headers.get('content-type')} ${b.byteLength}`; } catch (e) { return 'ERR ' + e.message; } }
for (const q of ['?w=640&fm=webp', '?w=640&q=50', '?w=96', '?w=192', '?w=384', '?w=750', '?w=828', '?w=1080', '?w=1200', '?w=1920', '?h=240', '?width=240']) console.log(`${q} → ${await size(one + q)}`);
