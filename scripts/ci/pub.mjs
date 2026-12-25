const pool = async (n, f) => { const out = []; for (let i = 0; i < n; i += 32) out.push(...await Promise.all(Array.from({ length: Math.min(32, n - i) }, (_, k) => f(i + k)))); return out; };
const nq = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
{
  const U = 'https://jadequarry.github.io/eshop-sale/data/';
  const get = async (p) => { const r = await fetch(U + p); return r.ok ? r.json() : null; };
  const m = await get('meta.json'); const info = Object.assign({}, ...(await pool(m.infoShards, (i) => get(`info/${i}.json`))).filter(Boolean));
  const cmp = Object.assign({}, ...(await pool(m.shards, (i) => get(`cmp/${i}.json`))).filter(Boolean));
  const games = Object.entries(cmp).filter(([, e]) => !e.r); const withPub = games.filter(([k]) => info[k] && info[k].pub);
  console.log('SW 更新', m.updated, '遊戲', games.length, '有廠商', withPub.length, '只有開發商', games.filter(([k]) => info[k] && !info[k].pub && info[k].dev).length);
  const fam = {}; for (const [k, e] of games) if (!(info[k] && info[k].pub)) { const f = [...new Set(Object.keys(e.c).map((c) => m.countries.find((x) => x.cc === c).fam))].sort().join('+'); fam[f] = (fam[f] || 0) + 1; } console.log('沒有廠商的，販售地區', JSON.stringify(fam));
  const all = {}; for (const [k] of withPub) all[info[k].pub] = (all[info[k].pub] || 0) + 1;
  console.log('廠商數', Object.keys(all).length, '含 17 的：', JSON.stringify(Object.entries(all).filter(([p]) => /17/.test(p))));
  const devs = {}; for (const [k] of games) if (info[k] && info[k].dev && /17/.test(info[k].dev)) devs[info[k].dev] = (devs[info[k].dev] || 0) + 1; console.log('開發商含 17：', JSON.stringify(devs));
  const now = Date.now() / 1000; const hit = games.filter(([k]) => info[k] && [info[k].pub, info[k].dev].some((x) => x && nq(x).includes('17studio')));
  console.log('17studio 遊戲', hit.length, '特價中', hit.filter(([, e]) => Object.values(e.c).some((p) => p[2] > 0 && (!p[3] || p[3] > now))).length);
  for (const [k, e] of hit.slice(0, 60)) console.log('  ', k, JSON.stringify(e.n), 'pub', info[k].pub, 'dev', info[k].dev || '', Object.keys(e.c).length + ' 區');
  const names = hit.flatMap(([, e]) => e.n.filter(Boolean).map(nq)); console.log('同名但沒抓到廠商', games.filter(([k, e]) => !hit.some(([h]) => h === k) && e.n.some((n) => n && names.includes(nq(n)))).map(([k, e]) => `${k} ${e.n.filter(Boolean)[0]} pub=${(info[k] || {}).pub || '-'} ${Object.keys(e.c).join('/')}`).join('；'));
  const v = {}; for (const p of Object.keys(all)) (v[nq(p)] ||= []).push(p); console.log('同廠商不同寫法', Object.values(v).filter((a) => a.length > 1).length, JSON.stringify(Object.values(v).filter((a) => a.length > 1).slice(0, 8)));
  console.log('前 15 大', JSON.stringify(Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 15)));
}
{
  const U = 'https://jadequarry.github.io/steam-sale/data/'; const get = async (p) => { const r = await fetch(U + p); return r.ok ? r.json() : null; };
  const m = await get('meta.json'); const info = Object.assign({}, ...(await pool(m.shards, (i) => get(`info/${i}.json`))).filter(Boolean));
  const cmp = Object.assign({}, ...(await pool(m.shards, (i) => get(`cmp/${i}.json`))).filter(Boolean).map((x) => x.G));
  const ids = Object.keys(info); console.log('PC 遊戲', Object.keys(cmp).length, '有發行商', ids.filter((i) => info[i].p).length, '有開發商', ids.filter((i) => info[i].v).length);
  const hit = ids.filter((i) => [...(info[i].p || []), ...(info[i].v || [])].some((x) => nq(x).includes('17studio'))); console.log('17studio', hit.length);
  for (const i of hit) console.log('  ', i, (cmp[i] || {}).n, 'p', JSON.stringify(info[i].p), 'v', JSON.stringify(info[i].v));
}
