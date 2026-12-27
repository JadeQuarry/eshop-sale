// 調查用：把歐洲官方清單印進紀錄（log 分支的 last-run.txt），要在自己電腦上試算配對規則時用得到。
// Actions →「更新特價資料」→ Run workflow，mode 選 probe，進階參數填 eu-list。
import { USER_AGENT, HOST_LIMITS, URLS } from '../lib/config.mjs';
import { createHttp } from '../lib/http.mjs';
import { fetchEuCatalog } from '../lib/sources.mjs';

const http = createHttp({ userAgent: USER_AGENT, hosts: HOST_LIMITS, log: console.log });

// 日本的商品頁有沒有軟體識別碼（霍格華茲的傳承：港台是哪一個，日本頁面裡找不找得到）
for (const url of [URLS.jpItem('70010000062278'), 'https://ec.nintendo.com/JP/ja/titles/70010000062278']) {
  const r = await http.get(url);
  const ids = [...new Set((r.text || '').match(/01[0-9a-f]{14}(?![0-9a-f])/gi) || [])];
  console.log(`${url}：HTTP ${r.status}，${(r.text || '').length} 字，像識別碼的 ${ids.length} 個 ${ids.slice(0, 5).join(' ')}`);
  for (const id of ids.slice(0, 3)) { const i = r.text.indexOf(id); console.log('  …' + r.text.slice(Math.max(0, i - 90), i + 40).replace(/\s+/g, ' ')); }
}

const eu = await fetchEuCatalog(http, console.log);
for (const r of eu.recs.values()) console.log('EU ' + JSON.stringify([r.off, r.name, r.plat, r.info.aid || '', r.info.pub || '', r.info.dev || '', r.code || '']));
