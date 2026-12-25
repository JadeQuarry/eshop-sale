// 產生「範例資料」給預覽用：用假任天堂跑兩次（相隔 30 天），讓史低、截止日等畫面都有東西可看。
// 用法：node scripts/make-sample.mjs [輸出資料夾]
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHttp } from './lib/http.mjs';
import { run } from './fetch.mjs';
import { createWorld } from './test/mockworld.mjs';

const outDir = path.resolve(process.argv[2] || 'preview/data');
const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eshop-sample-'));
const aliases = JSON.parse(await fs.readFile(new URL('./aliases.json', import.meta.url), 'utf8'));
const http = (w) => createHttp({ fetchImpl: w.fetchImpl, defaults: { concurrency: 8, gapMs: 0 }, sleep: async () => {} });
const env = { SCAN_MAX_OFFSET: '16000', FRONTIER_AHEAD: '1000', JP_LIST_MIN_MISSING: '5', CMP_SHARDS: process.env.CMP_SHARDS || '', INFO_SHARDS: process.env.INFO_SHARDS || '' };
const now = new Date();
const before = new Date(now.getTime() - 30 * 86400000);
await run({ http: http(createWorld({ now: before, saleSeed: 11, adultPages: false })), stateDir, outDir, aliases, now: before, log: () => {}, env });
const meta = await run({ http: http(createWorld({ now, saleSeed: 7, adultPages: false })), stateDir, outDir, aliases, now, log: () => {}, env });
meta.sample = true;
await fs.writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta));
console.log(`範例資料已寫到 ${outDir}：${meta.games} 款遊戲、${meta.countries.map((c) => c.cc + ' ' + c.n).join('，')}`);
