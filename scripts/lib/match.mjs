// 跨區配對：判斷不同地區的商品是不是「同一款遊戲」。
// 各區的商品編號互不相通，只能靠名稱（英文名、別名表）與封面圖指紋來對。對不起來的就各自獨立顯示。

export const hasHan = (s) => /[\u3400-\u9fff]/.test(s || '');
export const hasKana = (s) => /[\u3040-\u30ff]/.test(s || '');
export const hasCJK = (s) => hasHan(s) || hasKana(s);

// 把名稱壓成只剩字母數字（含中日文字），用來比對：大小寫、空白、標點、全形半形、重音符號都不算差異
export function norm(s, { and = true } = {}) {
  return String(s || '')
    .replace(/[™®©℠]/g, '') // 先拿掉商標符號，不然會被展開成 TM 兩個字母
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, and ? 'and' : '')
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff]+/g, '');
}

const ED = /[\s\-–—:：]*nintendo\s*switch\s*2\s*edition\s*$/i;
export function splitEdition(name) {
  const s = String(name || '');
  return ED.test(s) ? { base: s.replace(ED, '').trim(), ed: true } : { base: s.trim(), ed: false };
}

// 取出中日文商品名裡的「英文原名」：整個名稱都是英文，或括號內附的英文名
export function latinTitle(name) {
  const s = String(name || '');
  if (!hasCJK(s)) return s;
  const m = s.match(/[（(]([^（）()]*[A-Za-z][^（）()]*)[）)]/);
  if (!m || hasCJK(m[1])) return '';
  const tail = s.slice(s.indexOf(m[0]) + m[0].length);
  return (m[1] + ' ' + (hasCJK(tail) ? '' : tail)).replace(/\s+/g, ' ').trim();
}

export function imgHash(url) {
  const m = String(url || '').match(/[0-9a-f]{64}/);
  return m ? m[0] : '';
}

export function makeAliasIndex(aliases) {
  const idx = new Map();
  for (const [k, v] of Object.entries(aliases || {})) {
    if (k.startsWith('//')) continue;
    idx.set(norm(k), norm(v));
  }
  return idx;
}

export function keysOf(rec, aliasIdx) {
  const keys = [];
  const push = (k) => {
    if (k && k.length >= 3 && !keys.includes('t:' + k)) keys.push('t:' + k);
  };
  const { base, ed } = splitEdition(rec.name);
  const suffix = ed ? 'nintendoswitch2edition' : '';
  // 1) 別名表（最準）：中文／日文／美版名稱 → 歐版英文名
  const alias = aliasIdx.get(norm(base));
  if (alias) push(alias + suffix);
  // 2) 英文名直接比對
  const latin = rec.fam === 'eu' || rec.fam === 'us' ? rec.name : latinTitle(rec.name);
  if (latin) {
    push(norm(latin));
    push(norm(latin, { and: false }));
  }
  // 3) 封面圖指紋相同 → 同一款
  const h = imgHash(rec.img);
  if (h) keys.push('h:' + h);
  return keys;
}

// recsByFam: { eu: [...], us: [...], hk: [...], jp: [...] }，每筆 { fam, off, name, img, plat, zh }
// 回傳 groups：[{ key, recs: { eu?, us?, hk?, jp? } }]，同一組最多每個家族一筆
export function buildGroups(recsByFam, aliases) {
  const aliasIdx = makeAliasIndex(aliases);
  const keyToGroup = new Map();
  const groups = [];
  for (const fam of ['eu', 'us', 'hk', 'jp']) {
    for (const rec of recsByFam[fam] || []) {
      const keys = keysOf(rec, aliasIdx);
      let g = null;
      for (const k of keys) {
        const cand = keyToGroup.get(k);
        if (cand && !cand.recs[fam]) {
          g = cand;
          break;
        }
      }
      if (!g) {
        g = { recs: {} };
        groups.push(g);
      }
      g.recs[fam] = rec;
      for (const k of keys) if (!keyToGroup.has(k)) keyToGroup.set(k, g);
    }
  }
  const letter = { eu: 'e', us: 'u', hk: 'h', jp: 'j' };
  for (const g of groups) {
    const fam = ['eu', 'us', 'hk', 'jp'].find((f) => g.recs[f]);
    g.key = letter[fam] + g.recs[fam].off.toString(36);
  }
  return groups;
}

// 中文支援：1 = 資料明確標示有中文；2 = 推定（其他地區版本有中文，或商店用中文名販售）；0 = 沒有或不確定
export function zhLevel(group, fam) {
  const own = group.recs[fam];
  if (own && own.zh === 1) return 1;
  const others = ['eu', 'jp', 'hk'].filter((f) => f !== fam && group.recs[f]).map((f) => group.recs[f]);
  const explicitElsewhere = others.some((r) => r.zh === 1);
  // 香港／臺灣的官方商品頁有列對應語言：明確寫了沒有中文，就以它為準
  if (fam === 'hk' && own && own.zh === 0) return 0;
  // 香港／臺灣賣的就是亞洲版：只要別區資料明確標示有中文，這裡就視為有中文
  if (fam === 'hk') return explicitElsewhere ? 1 : own && hasHan(own.name) ? 2 : 0;
  if (explicitElsewhere) return 2;
  return others.some((r) => r.fam === 'hk' && hasHan(r.name)) ? 2 : 0;
}

export function shardOf(key, n) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % n;
}
