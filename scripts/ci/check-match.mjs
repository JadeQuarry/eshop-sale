// 調查用：跨區配對配了哪些、配得對不對。改 lib/match.mjs 之後跑一次。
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
const recs = { eu: [...eu.recs.values()].map((r) => ({ fam: 'eu', ...r, aid: r.info.aid || '' })) };
for (const fam of ['us', 'hk', 'jp']) {
  const detail = fam === 'us' ? {} : state(`detail-${fam}`);
  recs[fam] = Object.entries(state(`names-${fam}`)).map(([k, v]) => {
    const d = detail[k] || {};
    return { fam, off: Number(k), name: v[0], img: v[1] || '', plat: v[2] || 1, aid: d.aid || '', shots: (d.s || []).map(imgHash).filter(Boolean) };
  });
}

const label = { eu: '歐', us: '美', hk: '港台', jp: '日' };
const show = (r) => `${label[r.fam]} ${r.name.replace(/\s+/g, ' ')}#${r.off}${r.plat === 2 ? '（Switch 2）' : ''}`;
const count = (list, key) => list.reduce((m, x) => m.set(key(x), (m.get(key(x)) || 0) + 1), new Map());
const text = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join('、');

const report = [];
const groups = buildGroups(recs, aliases, report);
console.log('分組：' + text(count(groups, (g) => Object.keys(label).filter((f) => g.recs[f]).map((f) => label[f]).join('＋'))));
for (const f of ['us', 'hk', 'jp']) {
  const own = groups.filter((g) => g.recs[f]);
  console.log(`${label[f]}：${recs[f].length} 款，跟別區對起來的 ${own.filter((g) => Object.keys(g.recs).length > 1).length} 款${f === 'us' ? '' : `，有官方識別碼的 ${recs[f].filter((r) => r.aid).length} 款`}`);
}
console.log('每一步各合了幾款：' + text(count(report, (r) => r[0])));

// 用官方識別碼核對：同一組裡兩邊的識別碼不同，而且別區另外有一款跟它同碼的，多半是配錯了
const byId = new Map();
for (const r of Object.values(recs).flat()) if (r.aid) byId.set(r.aid, [...(byId.get(r.aid) || []), r]);
let same = 0;
let local = 0;
const odd = [];
for (const g of groups) {
  const [first, ...rest] = Object.values(g.recs).filter((r) => r.aid);
  for (const r of rest) {
    const others = byId.get(r.aid).filter((x) => x.fam === first.fam);
    if (r.aid === first.aid) same++;
    else if (!others.length) local++;
    else odd.push(`${show(first)} ↔ ${show(r)}｜同碼的是 ${others.map(show).join('、')}`);
  }
}
console.log(`\n── 用官方識別碼核對：同碼 ${same}、各區分開發行（識別碼不同，別區也沒有同碼的）${local}、可能配錯 ${odd.length} ──`);
for (const x of odd) console.log(x);

// 每一步配了哪些，越沒把握的排越前面。識別碼那一步只列版本寫法不同的，其餘不用看
for (const step of new Set(report.map((r) => r[0]))) {
  const list = report.filter((r) => r[0] === step && (step !== '識別碼' || r[1] < 2)).sort((a, b) => a[1] - b[1] || b[2] - a[2]);
  console.log(`\n── ${step}：${list.length} 款（把握｜編號差｜兩邊的名稱）──`);
  for (const [, score, gap, rec, by] of list) console.log(`${Number(score.toFixed(2))}｜${gap}｜${show(rec)}｜${show(by)}`);
}
