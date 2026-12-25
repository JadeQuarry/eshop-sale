// 調查用：有些香港官方商品頁讀回來沒有畫面、遊玩人數與遊玩模式，看看頁面原始碼裡這些東西是不是換了寫法。
// 只讀幾頁，結果印在執行紀錄裡。
import { USER_AGENT, BASE, URLS } from '../lib/config.mjs';
import { parseHkTitlePage } from '../lib/sources.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const one = (s) => String(s).replace(/\s+/g, ' ');
// 前六款：讀回來沒有畫面的；最後一款：讀得到畫面的（對照）
const ids = [65203, 96189, 23420, 129733, 109184, 124088, 95240];
for (const off of ids) {
  await sleep(800);
  try {
    const r = await fetch(URLS.hkTitle(BASE + off), { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
    const html = await r.text();
    const o = parseHkTitlePage(html) || {};
    const inf = o.info || {};
    console.log(`\n── ${BASE + off}「${o.name}」HTTP ${r.status}，${html.length} 字元 ──`);
    console.log(`解析：畫面 ${(inf.s || []).length} 張、影片 ${(inf.v || []).length} 支、人數 ${inf.pl || '無'}、模式 ${inf.pm || 0}、功能 ${inf.f || 0}`);
    // 圖片網址的各種寫法
    const forms = new Map();
    for (const m of html.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/[0-9a-f]{64}([^"'\\\s<)]{0,24})/g)) forms.set(m[1], (forms.get(m[1]) || 0) + 1);
    console.log('圖片網址結尾：' + [...forms].map(([k, n]) => `${k || '（無）'}×${n}`).join('、'));
    const hashes = new Set([...html.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/([0-9a-f]{64})/g)].map((m) => m[1]));
    console.log(`不同的圖片 ${hashes.size} 張`);
    const others = new Map();
    for (const m of html.matchAll(/https?:(?:\\?\/){2}([a-z0-9.-]+\.[a-z]{2,})(?:\\?\/)[^"'\\\s<)]{0,60}\.(?:jpg|jpeg|png|webp|mp4|m3u8)/g)) others.set(m[1], (others.get(m[1]) || 0) + 1);
    console.log('圖片／影片主機：' + [...others].map(([k, n]) => `${k}×${n}`).join('、'));
    // 資訊表的標籤：純 HTML 的寫法（>標籤<）與資料串流裡的寫法各出現幾次
    for (const label of ['遊玩人數', '遊玩模式', '需要空間', '對應語言', '出借給家庭成員', '保管儲存資料', 'screenshots', 'screenShots', 'movies', 'youtube']) {
      const plain = html.split(`>${label}<`).length - 1;
      const any = html.split(label).length - 1;
      if (any) console.log(`  「${label}」純 HTML ${plain} 次、總共 ${any} 次`);
    }
    for (const label of ['遊玩人數', '遊玩模式', 'screenshots', 'screenShots']) {
      const i = html.indexOf(label);
      if (i >= 0) console.log(`  「${label}」第一次出現的前後文：${one(html.slice(Math.max(0, i - 160), i + 420))}`);
    }
  } catch (e) {
    console.log(`\n── ${BASE + off} 失敗：${e.message}`);
  }
}
console.log('\n完成');
