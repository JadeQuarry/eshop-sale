// 調查用：把歐洲官方清單印進紀錄（log 分支的 last-run.txt），要在自己電腦上試算配對規則時用得到。
// Actions →「更新特價資料」→ Run workflow，mode 選 probe，進階參數填 eu-list。
import { USER_AGENT, HOST_LIMITS, URLS } from '../lib/config.mjs';
import { createHttp } from '../lib/http.mjs';
import { fetchEuCatalog } from '../lib/sources.mjs';

const http = createHttp({ userAgent: USER_AGENT, hosts: HOST_LIMITS, log: console.log });

// 日本的清單頁有沒有軟體識別碼
{
  const r = await http.get(URLS.jpList(1, false));
  const m = r.text.match(/<script[^>]*id=["']mobify-data["'][^>]*>([\s\S]*?)<\/script>/);
  const qs = m ? JSON.parse(m[1]).__PRELOADED_STATE__.__reactQuery.queries : [];
  const list = qs.map((q) => q.state && q.state.data && q.state.data.resultProducts).find(Array.isArray) || [];
  console.log(`日本清單頁：HTTP ${r.status}，${r.text.length} 字，${list.length} 款，像識別碼的 ${new Set(r.text.match(/01[0-9a-f]{14}(?![0-9a-f])/gi) || []).size} 個`);
  if (list[0]) console.log('一款的欄位：' + JSON.stringify(list[0]).slice(0, 1800));
}

const eu = await fetchEuCatalog(http, console.log);
for (const r of eu.recs.values()) console.log('EU ' + JSON.stringify([r.off, r.name, r.plat, r.info.aid || '', r.info.pub || '', r.info.dev || '', r.code || '']));
