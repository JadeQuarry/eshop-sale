// 對真正的資料庫做一次最小測試：留一個標籤、換一個人看得到、收回；全站設定讀得到、一般人改不了。用不存在的遊戲代碼 ezzzzzzz，測完不留資料。
import assert from 'node:assert/strict';
import '../../site/config.js';
import '../../site/tags.js';
const cfg = globalThis.SSSHOP_CONFIG;
const memory = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => m.set(k, v) }; };
const make = () => { const store = memory(); return Object.assign(globalThis.SSTags.firebase({ ...cfg, store }), { store }); };
const g = ['ezzzzzzz'];
const [a, b] = [make(), make()];
const step = async (name, fn) => { try { await fn(); console.log('✓ ' + name); } catch (e) { console.log(`✗ ${name}：${e.kind || ''} ${e.message}`); throw e; } };
await step('讀取', async () => assert.deepEqual(await a.list(g), []));
await step('甲留標籤', async () => assert.deepEqual(await a.add(g, '測試'), [{ t: '測試', n: 1, mine: true }]));
await step('乙看得到', async () => assert.deepEqual(await b.list(g), [{ t: '測試', n: 1, mine: false }]));
await step('乙加一票', async () => assert.equal((await b.add(g, '測試'))[0].n, 2));
await step('改別人的會被擋', async () => {
  const root = `projects/${cfg.projectId}/databases/(default)/documents`;
  const r = await fetch(`https://firestore.googleapis.com/v1/${root}:commit?key=${cfg.apiKey}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + b.store.get('tagUser').id }, body: JSON.stringify({ writes: [{ delete: `${root}/tags/ezzzzzzz_${a.store.get('tagUser').uid}` }] }) });
  assert.equal(r.status, 403);
});
await step('兩人都收回', async () => { await a.remove(g, '測試'); await b.remove(g, '測試'); });
await step('資料庫已清空測試資料', async () => { const c = make(); assert.deepEqual(await c.list(g), []); });
await step('全站設定：不用登入就讀得到', async () => { const { site, games } = await make().getSite(); console.log('  目前關掉的標籤：' + ((site.off || []).join('、') || '（無）') + `；標記過的遊戲 ${Object.keys(games).length} 款`); });
await step('全站設定：一般人改不了', async () => assert.rejects(b.setSite({ off: ['adult'] }), { kind: 'denied' }));
await step('遊戲標記：一般人改不了', async () => assert.rejects(b.setGames({ ezzzzzzz: { h: 1 } }), { kind: 'denied' }));
console.log('全部通過');
