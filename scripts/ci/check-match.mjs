// 調查用：跨區配對配了哪些。改 lib/match.mjs 之後跑一次，看有沒有把不同的遊戲湊在一起。
// Actions →「更新特價資料」→ Run workflow，mode 選 probe，進階參數填 check-match。
// 只讀歐洲官方清單（跟平常更新一樣的 21 次請求）和 state 分支，不會更新資料、不會發布。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { USER_AGENT, HOST_LIMITS } from '../lib/config.mjs';
import { createHttp } from '../lib/http.mjs';
import { fetchEuCatalog } from '../lib/sources.mjs';
import { buildGroups, imgHash } from '../lib/match.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
git('fetch', '-q', '--depth=1', 'origin', 'state');
const state = (f) => JSON.parse(git('show', `FETCH_HEAD:${f}.json`));
const aliases = JSON.parse(await fs.readFile(new URL('../aliases.json', import.meta.url), 'utf8'));

const eu = await fetchEuCatalog(createHttp({ userAgent: USER_AGENT, hosts: HOST_LIMITS, log: console.log }), console.log);
if (!eu.ok) throw new Error(eu.error || '歐洲清單讀取失敗');
const recs = { eu: [...eu.recs.values()].map((r) => ({ fam: 'eu', ...r })) };
for (const fam of ['us', 'hk', 'jp']) {
  const detail = fam === 'us' ? {} : state(`detail-${fam}`);
  recs[fam] = Object.entries(state(`names-${fam}`)).map(([k, v]) => ({ fam, off: Number(k), name: v[0], img: v[1] || '', plat: v[2] || 1, shots: ((detail[k] && detail[k].s) || []).map(imgHash).filter(Boolean) }));
}

const report = [];
const groups = buildGroups(recs, aliases, report);
const label = { eu: '歐', us: '美', hk: '港台', jp: '日' };
const kinds = {};
for (const g of groups) {
  const k = Object.keys(label).filter((f) => g.recs[f]).map((f) => label[f]).join('＋');
  kinds[k] = (kinds[k] || 0) + 1;
}
console.log('分組：' + Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join('、'));
for (const f of ['us', 'hk', 'jp']) console.log(`${label[f]}：${recs[f].length} 款，跟別區對起來的 ${groups.filter((g) => g.recs[f] && Object.keys(g.recs).length > 1).length} 款`);

// 每一步配了哪些，越沒把握的排越前面
const show = (r) => `${label[r.fam]} ${r.name.replace(/\s+/g, ' ')}`;
for (const step of new Set(report.map((r) => r[0]))) {
  const list = report.filter((r) => r[0] === step).sort((a, b) => a[1] - b[1] || b[2] - a[2]);
  console.log(`\n── ${step}：${list.length} 款（把握｜編號差｜兩邊的名稱）──`);
  for (const [, score, gap, rec, by] of list) console.log(`${Number(score.toFixed(2))}｜${gap}｜${show(rec)}｜${show(by)}`);
}
