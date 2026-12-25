// 調查用：拿幾個真實的香港官方商品頁，看「語言、資訊、畫面」解析出來的結果對不對。只讀幾頁，結果印在執行紀錄裡。
import { USER_AGENT, BASE, URLS } from '../lib/config.mjs';
import { parseHkTitlePage, parseEuDoc } from '../lib/sources.mjs';
import { mergeInfo } from '../lib/info.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = [50752, 95206, 138105, 9161, 49934, 9374, 46398, 28646];
for (const off of ids) {
  await sleep(700);
  try {
    const r = await fetch(URLS.hkTitle(BASE + off), { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(25000) });
    const html = await r.text();
    const o = parseHkTitlePage(html);
    console.log(`\n── ${BASE + off} HTTP ${r.status} ──`);
    console.log(JSON.stringify(o));
  } catch (e) {
    console.log(`\n── ${BASE + off} 失敗：${e.message}`);
  }
}
// 歐洲清單的同一款遊戲，看合併後的樣子
try {
  const url = `${URLS.euSolr}?q=${encodeURIComponent('"Fire Emblem Warriors: Three Hopes"')}&wt=json&rows=1&fq=${encodeURIComponent('type:GAME AND nsuid_txt:*')}`;
  const r = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(25000) });
  const doc = (await r.json()).response.docs[0];
  const eu = parseEuDoc(doc);
  console.log('\n── 歐洲清單 ──');
  console.log(JSON.stringify(eu));
  const hk = parseHkTitlePage(await (await fetch(URLS.hkTitle(BASE + 50752), { headers: { 'user-agent': USER_AGENT, accept: 'text/html' } })).text());
  console.log('\n── 合併 ──');
  console.log(JSON.stringify(mergeInfo({ hk: hk.info, eu: eu.info })));
} catch (e) {
  console.log('歐洲清單失敗：' + e.message);
}
console.log('\n完成');
