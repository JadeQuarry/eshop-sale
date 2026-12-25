// 玩家標籤的實測：在 Firebase 模擬器裡用網頁同一份程式（site/tags.js）留標籤，並試著用各種方式繞過規則。
// 由 scripts/ci/check-rules.mjs 啟動模擬器後執行，不會碰到真正的資料庫。
import assert from 'node:assert/strict';
import '../../site/tags.js';

const { firebase, clean } = globalThis.SSTags;
const PID = 'demo-ssshop';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com';
const TOKEN = 'http://127.0.0.1:9099/securetoken.googleapis.com';
const DB = 'http://127.0.0.1:8080';
const ROOT = `projects/${PID}/databases/(default)/documents`;
const memory = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => m.set(k, v) }; };
const client = (store = memory()) => Object.assign(firebase({ apiKey: 'fake', projectId: PID, store, auth: AUTH, token: TOKEN, db: DB }), { store });
let n = 0;
const ok = async (name, fn) => { await fn(); n++; console.log(`  ✓ ${name}`); };

const g = ['e1', 'h2', 'j3'];
const [a, b, c] = [client(), client(), client()];

await ok('還沒有人留標籤時是空的，而且只看不留不會建立身分', async () => {
  assert.deepEqual(await a.list(g), []);
  assert.equal(a.store.get('tagUser', null), null);
});
await ok('留標籤、別人看得到、同一個標籤會累加', async () => {
  await a.add(g, '＃適合聚會');
  await a.add(g, '畫面可愛');
  await b.add(g, '適合聚會');
  assert.deepEqual(await client().list(g), [{ t: '適合聚會', n: 2, mine: false }, { t: '畫面可愛', n: 1, mine: false }]);
  b.forget();
  assert.deepEqual((await b.list(g)).map((x) => x.mine), [true, false]);
});
await ok('收回自己的，別人的還在；收到一個都不剩也可以', async () => {
  b.forget();
  assert.deepEqual(await b.remove(g, '適合聚會'), [{ t: '適合聚會', n: 1, mine: false }, { t: '畫面可愛', n: 1, mine: false }]);
  assert.deepEqual((await client().list(g)).map((x) => x.n), [1, 1]);
});
await ok('12 個中文字、表情符號都能存；13 個字與空白會被擋', async () => {
  await c.add(['e9'], '一二三四五六七八九十甲乙');
  await c.add(['e9'], '🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉');
  await assert.rejects(c.add(['e9'], '一二三四五六七八九十甲乙丙'), { kind: 'bad' });
  await assert.rejects(c.add(['e9'], '  # '), { kind: 'bad' });
  assert.equal(clean('<b>好玩</b>'), 'b好玩/b');
});
await ok('一款遊戲最多 5 個', async () => {
  for (const t of ['一', '二', '三']) await c.add(['e9'], t);
  await assert.rejects(c.add(['e9'], '第六個'), { kind: 'full' });
});
await ok('配對變動後，舊代碼底下的標籤會併到新代碼', async () => {
  const d = client();
  await d.add(['h7'], '舊標籤');
  d.forget();
  await d.add(['e7', 'h7'], '新標籤');
  assert.deepEqual((await client().list(['e7'])).map((x) => x.t), ['舊標籤', '新標籤']);
  assert.deepEqual(await client().list(['h7']), []);
});
await ok('登入憑證過期會自動更新，身分不變', async () => {
  const u = a.store.get('tagUser');
  const again = client(a.store);
  a.store.set('tagUser', { ...u, exp: 0 });
  const re = client(a.store);
  await re.add(g, '更新後');
  assert.equal(a.store.get('tagUser').uid, u.uid);
  assert.ok(again);
});

// ── 試著繞過 ──
const raw = async (path, body, who, method = 'POST') => {
  const r = await fetch(`${DB}/v1/${ROOT}${path}`, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: 'Bearer ' + who.store.get('tagUser').id } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r.status;
};
const uid = (x) => x.store.get('tagUser').uid;
const time = [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }];
const write = (id, code, tags, { transforms = time, extra = {} } = {}) => ({ writes: [{ update: { name: `${ROOT}/tags/${id}`, fields: { g: { stringValue: code }, t: { arrayValue: { values: tags.map((x) => (typeof x === 'string' ? { stringValue: x } : { integerValue: '1' })) } }, ...extra } }, ...(transforms ? { updateTransforms: transforms } : {}) }] });
const denied = async (name, p) => ok('擋下：' + name, async () => assert.equal(await p(), 403));
await ok('對照組：正常的寫入會過（確定下面被擋不是別的原因）', async () => assert.equal(await raw(':commit', write(`e5_${uid(b)}`, 'e5', ['正常']), b), 200));
await denied('沒有身分就寫入', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['x'])));
await denied('改別人的', () => raw(':commit', write(`e1_${uid(a)}`, 'e1', ['x']), b));
await denied('刪別人的', () => raw(':commit', { writes: [{ delete: `${ROOT}/tags/e1_${uid(a)}` }] }, b));
await denied('6 個標籤', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['1', '2', '3', '4', '5', '6']), b));
await denied('0 個標籤', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', []), b));
await denied('超長標籤', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['長'.repeat(25)]), b));
await denied('第 5 個超長', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['1', '2', '3', '4', '長'.repeat(25)]), b));
await denied('不是文字', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', [1]), b));
await denied('含角括號', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['a<script>']), b));
await denied('含換行', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['a\nb']), b));
await denied('多塞欄位', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['x'], { extra: { z: { stringValue: 'y' } } }), b));
await denied('自己填時間', () => raw(':commit', write(`e5_${uid(b)}`, 'e5', ['x'], { transforms: null, extra: { at: { timestampValue: '2099-01-01T00:00:00Z' } } }), b));
await denied('亂填遊戲代碼', () => raw(':commit', write(`zzz_${uid(b)}`, 'zzz', ['x']), b));
await denied('文件名稱與內容不符', () => raw(':commit', write(`e6_${uid(b)}`, 'e5', ['x']), b));
await denied('把自己加成管理者', () => raw(':commit', { writes: [{ update: { name: `${ROOT}/admins/${uid(b)}`, fields: {} } }] }, b));
await denied('看別人是不是管理者', () => raw(`/admins/${uid(a)}`, null, b, 'GET'));
await denied('寫到別的集合', () => raw(':commit', { writes: [{ update: { name: `${ROOT}/other/x`, fields: {} } }] }, b));
await denied('一次讀太多', () => raw(':runQuery', { structuredQuery: { from: [{ collectionId: 'tags' }], limit: 1000 } }));
await denied('不設上限整批讀', () => raw(':runQuery', { structuredQuery: { from: [{ collectionId: 'tags' }] } }));

// ── 管理者 ──
await ok('一般人不是管理者，刪不掉別人的', async () => {
  assert.equal((await b.checkAdmin()).admin, false);
  b.forget();
  await assert.rejects(b.purge(g, '適合聚會'), { kind: 'denied' });
});
await ok('加進 admins 後可以刪掉所有人留的某個標籤，其他標籤不受影響', async () => {
  const boss = client();
  const { uid: me } = await boss.checkAdmin();
  const r = await fetch(`${DB}/v1/${ROOT}/admins/${me}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: '{"fields":{}}' }); // 等於在主控台新增
  assert.equal(r.status, 200);
  assert.equal((await boss.checkAdmin()).admin, true);
  const people = Array.from({ length: 25 }, () => client());
  for (const p of people) await p.add(['e8'], '不當內容');
  await people[0].add(['e8'], '好玩');
  assert.ok((await boss.recent()).length > 0);
  assert.deepEqual(await boss.purge(['e8'], '不當內容'), [{ t: '好玩', n: 1, mine: false }]);
  assert.deepEqual(await client().list(['e8']), [{ t: '好玩', n: 1, mine: false }]);
});
await ok('最近留下的標籤不列 PC 版（Steam）的；PC 版比較新的有幾百筆時，自己的照樣列得出來', async () => {
  // 用主控台的權限一次放進去，時間都比現有的新；esta 是歐洲區 37342 號遊戲，不是 PC 版的
  const later = (n) => new Date(Date.now() + 60000 + n * 10).toISOString();
  const doc = (g, n) => ({ update: { name: `${ROOT}/tags/${g}_tester`, fields: { g: { stringValue: g }, t: { arrayValue: { values: [{ stringValue: '好玩' }] } }, at: { timestampValue: later(n) } } } });
  const owner = async (writes) => { const r = await fetch(`${DB}/v1/${ROOT}:commit`, { method: 'POST', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ writes }) }); assert.equal(r.status, 200); };
  const mine = (await client().recent()).map((d) => d.g);
  assert.ok(mine.length > 0 && mine.length < 60 && mine.every((x) => !/^est../.test(x)));
  const pc = Array.from({ length: 350 }, (_, n) => doc('est' + (n + 1000).toString(36), n));
  await owner([doc('esta', -1), ...pc]);
  assert.deepEqual((await client().recent()).map((d) => d.g), ['esta', ...mine]);
  await owner([doc('esta', -1), ...pc].map((w) => ({ delete: w.update.name })));
  assert.deepEqual((await client().recent()).map((d) => d.g), mine);
});
// ── 全站設定 ──
const setting = (off, { transforms = time, extra = {} } = {}) => ({ writes: [{ update: { name: `${ROOT}/config/site`, fields: { off: { arrayValue: { values: off.map((stringValue) => ({ stringValue })) } }, ...extra } }, ...(transforms ? { updateTransforms: transforms } : {}) }] });
const read = () => client().getSite();
await ok('還沒設定過時：是空的，而且不用登入就能讀', async () => {
  const guest = client();
  assert.deepEqual(await guest.getSite(), { site: {}, games: {} });
  assert.equal(guest.store.get('tagUser', null), null);
});
await denied('一般人建立全站設定', () => raw(':commit', setting(['adult']), b));
await denied('沒有身分就改全站設定', () => raw(':commit', setting(['adult'])));
const chief = client();
await ok('管理者可以改，所有人都讀得到；也可以全部打開', async () => {
  const { uid: me } = await chief.checkAdmin();
  await assert.rejects(chief.setSite({ off: ['adult'] }), { kind: 'denied' });
  await assert.rejects(chief.setGames({ e1: { h: 1 } }), { kind: 'denied' });
  await fetch(`${DB}/v1/${ROOT}/admins/${me}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: '{"fields":{}}' });
  await chief.setSite({ off: ['adult', 'party', 'zh', 'low', 'tags'] });
  assert.deepEqual((await read()).site.off, ['adult', 'party', 'zh', 'low', 'tags']);
  await chief.setSite({ off: [] });
  assert.deepEqual((await read()).site.off, []);
  await chief.setSite({ off: ['adult'] });
});
await denied('一般人修改全站設定', () => raw(':commit', setting([]), b));
await denied('一般人刪掉全站設定', () => raw(':commit', { writes: [{ delete: `${ROOT}/config/site` }] }, b));
await denied('設定裡放不認得的種類', () => raw(':commit', setting(['adult', 'xxx']), chief));
await denied('設定裡多塞欄位', () => raw(':commit', setting([], { extra: { z: { stringValue: 'y' } } }), chief));
await denied('設定自己填時間', () => raw(':commit', setting([], { transforms: null, extra: { at: { timestampValue: '2099-01-01T00:00:00Z' } } }), chief));
await denied('寫到 config 底下的別的文件', () => raw(':commit', { writes: [{ update: { name: `${ROOT}/config/other`, fields: {} } }] }, chief));
await ok('公告、擋字、分類、預設畫面各改各的，不會互相蓋掉', async () => {
  await chief.setSite({ notice: { text: '聖誕特價', until: '2027-01-06' } });
  await chief.setSite({ block: ['壞字', 'BAD'], cats: [{ id: 'c1', name: '雙人同樂' }] });
  await chief.setSite({ start: { cc: 'JP', sort: 'end' } });
  const { at, ...site } = (await read()).site;
  assert.deepEqual(site, { off: ['adult'], notice: { text: '聖誕特價', until: '2027-01-06' }, block: ['壞字', 'BAD'], cats: [{ id: 'c1', name: '雙人同樂' }], start: { cc: 'JP', sort: 'end' } });
  assert.ok(at);
});
await ok('單款遊戲的標記：加、改、拿掉一款，其他款不受影響', async () => {
  const x = { k: ['e1', 'h2'], n: '甲', a: 1 };
  const y = { k: ['j3'], n: '乙', h: 1, r: '好玩', c: ['c1'] };
  await chief.setGames({ e1: x });
  await chief.setGames({ j3: y });
  assert.deepEqual((await read()).games, { e1: x, j3: y });
  await chief.setGames({ e1: { ...x, a: 0 } });
  await chief.setGames({ j3: null });
  assert.deepEqual((await read()).games, { e1: { ...x, a: 0 } });
  await chief.setGames({ e1: null });
  assert.deepEqual((await read()).games, {});
});
await ok('一般人標不了遊戲、改不了公告', async () => {
  await assert.rejects(b.setGames({ e1: { h: 1 } }), { kind: 'denied' });
  await assert.rejects(b.setSite({ notice: { text: '假公告', until: '' } }), { kind: 'denied' });
});
await ok('擋下：公告太長、分類太多、擋字太多、預設畫面多塞東西', async () => {
  await assert.rejects(chief.setSite({ notice: { text: '長'.repeat(161), until: '' } }), { kind: 'denied' });
  await assert.rejects(chief.setSite({ cats: Array.from({ length: 13 }, (_, i) => ({ id: 'c' + i, name: 'x' })) }), { kind: 'denied' });
  await assert.rejects(chief.setSite({ block: Array.from({ length: 101 }, (_, i) => 'w' + i) }), { kind: 'denied' });
  await assert.rejects(chief.setSite({ start: { cc: 'TW', z: 1 } }), { kind: 'denied' });
});
await denied('一般人刪掉遊戲標記', () => raw(':commit', { writes: [{ delete: `${ROOT}/config/games` }] }, b));
await ok('擋下的都沒有改到設定', async () => assert.deepEqual((await read()).site.off, ['adult']));
console.log(`\n全部通過：${n} 項`);
