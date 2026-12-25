// 任天堂價格介面：一次最多查 50 個商品編號，回傳原價、特價與特價起訖時間。
import { URLS, BASE } from './config.mjs';
import { chunk, pool } from './http.mjs';

export function parsePrices(json) {
  const out = [];
  for (const p of (json && json.prices) || []) {
    if (!p || !p.regular_price) continue;
    const reg = Number(p.regular_price.raw_value);
    if (!Number.isFinite(reg)) continue;
    const rec = { off: Number(p.title_id) - BASE, st: String(p.sales_status || ''), reg };
    const d = p.discount_price;
    if (d && Number.isFinite(Number(d.raw_value))) {
      rec.sale = Number(d.raw_value);
      rec.start = Math.floor(Date.parse(d.start_datetime) / 1000) || 0;
      rec.end = Math.floor(Date.parse(d.end_datetime) / 1000) || 0;
    }
    out.push(rec);
  }
  return out;
}

// 現在是否真的在特價期間內
export function isSale(p, nowSec) {
  return !!(p && p.st === 'onsale' && p.sale !== undefined && p.sale < p.reg && (!p.start || p.start <= nowSec + 3600) && (!p.end || p.end > nowSec));
}
// 現在實際要付的價格
export const effPrice = (p, nowSec) => (isSale(p, nowSec) ? p.sale : p.reg);

// 查一批商品在某國的價格。
// take()：每送一個請求前先問一次，回傳 false 表示額度或時間用完了，就此停手。
// onBatch(批次裡的編號, 這批查到的價格)：每成功一批就呼叫一次。
// 回傳 { map, failed, total, done, failedOffs, unsupported, stopped }
export async function priceMany(http, cc, offs, { take = () => true, onBatch } = {}) {
  const map = new Map();
  const failedOffs = [];
  const batches = chunk(offs, 50);
  let failed = 0;
  let done = 0;
  let unsupported = false;
  let stopped = false;
  await pool(batches, 4, async (batch) => {
    if (unsupported || stopped) return;
    if (!take()) {
      stopped = true;
      return;
    }
    const url = `${URLS.price}?country=${cc}&lang=en&ids=${batch.map((o) => BASE + o).join(',')}`;
    const r = await http.getJson(url);
    if (!r.ok || !r.json) {
      failed++;
      failedOffs.push(...batch);
      if (r.status === 404) unsupported = true; // 這個國家代碼不支援
      if (r.blocked) stopped = true; // 被限速或被擋，不再送
      return;
    }
    done++;
    const recs = parsePrices(r.json);
    for (const rec of recs) map.set(rec.off, rec);
    if (onBatch) onBatch(batch, recs);
  });
  return { map, failed, total: batches.length, done, failedOffs, unsupported, stopped };
}

export const range = (from, to) => {
  const out = [];
  for (let i = Math.max(0, from); i < to; i++) out.push(i);
  return out;
};
