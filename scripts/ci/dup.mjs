const U = 'https://jadequarry.github.io/eshop-sale/data/'; const j = async (p) => (await fetch(U + p)).json();
const n = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\-–—:：・·!！?？'’"“”()（）~～™®©]+/g, '');
const meta = await j('meta.json'); const cmp = {}; for (let i = 0; i < meta.shards; i++) Object.assign(cmp, await j(`cmp/${i}.json`));
const s = await j('search.json'); const g = new Map(); for (const r of s) { const k = n(r[1]); (g.get(k) || g.set(k, []).get(k)).push(r); }
const d = [...g.values()].filter((x) => x.length > 1); console.log('總數', s.length, '同名組數', d.length, '牽涉', d.reduce((a, x) => a + x.length, 0));
const fam = (e) => [...new Set(Object.keys(e.c).map((cc) => meta.countries.find((c) => c.cc === cc).fam))].sort().join('+');
const kinds = {}; const ex = {};
for (const x of d) { const es = x.map((r) => ({ r, e: cmp[r[0]], f: fam(cmp[r[0]]), p: cmp[r[0]].p })); const fs = es.map((y) => y.f); const over = es.some((a, i) => es.some((b, k) => k > i && a.f.split('+').some((q) => b.f.split('+').includes(q)))); const plat = new Set(es.map((y) => y.p)).size > 1; const kind = plat ? '一個 Switch、一個 Switch 2' : over ? '同一區就有兩筆' : '不同區、沒配起來'; kinds[kind] = (kinds[kind] || 0) + 1; (ex[kind] ||= []).push(`${x[0][1]} → ${es.map((y) => `${y.r[0]}[${y.f}] p${y.p} ${y.e.n.join('|')}`).join(' ／ ')}`); }
console.log(kinds); for (const [k, v] of Object.entries(ex)) { console.log('\n' + k); for (let i = 0; i < Math.min(14, v.length); i++) console.log('  ' + v[Math.floor(i * v.length / Math.min(14, v.length))].slice(0, 330)); }
for (const w of ['figment2creedvalley', 'runformoneyhuntervsrunner']) for (const r of s.filter((x) => n(x[1] + x[2]).includes(w))) console.log(w, r[0], r[1], r[2], fam(cmp[r[0]]), 'p' + cmp[r[0]].p, JSON.stringify(cmp[r[0]].c).slice(0, 300));
