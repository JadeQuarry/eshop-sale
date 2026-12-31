// 跨區配對：判斷不同地區的商品是不是「同一款遊戲」。
// 各區的商品編號互不相通。最準的是官方的軟體識別碼（歐洲、港台、日本的官方資料裡有），一樣就是同一款；
// 沒有識別碼的，或各區分開發行、識別碼不同的，再看名稱、封面圖、官方截圖，以及編號近不近（同一款在各區通常是一起登記的，編號只差一點點）。
// 對不起來的就各自獨立顯示。寧可少對，也不要把不同的遊戲湊在一起：湊錯了，比價就是錯的。
import { kanaSound, soundsLike } from './sound.mjs';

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

const ED = /[\s\-–—:：]*nintendo\s*switch\s*[™®]?\s*2\s*[™®]?\s*edition\s*$/i;
export function splitEdition(name) {
  const s = String(name || '');
  return ED.test(s) ? { base: s.replace(ED, '').trim(), ed: true } : { base: s.trim(), ed: false };
}
// 哪一台主機的。日本的清單會把「Nintendo Switch 2 Edition」標成 Switch，所以也看名稱（後面可能還接著「＋ 附的內容」）
export const platOf = (rec) => (rec.plat === 2 || /nintendo\s*switch\s*[™®]?\s*2\s*[™®]?\s*edition/i.test(rec.name) ? 2 : 1);

// 取出中日文商品名裡的「英文原名」：整個名稱都是英文，或括號內附的英文名
export function latinTitle(name) {
  const s = String(name || '');
  if (!hasCJK(s)) return s;
  const m = s.match(/[（(]([^（）()]*[A-Za-z][^（）()]*)[）)]/);
  if (!m || hasCJK(m[1])) return '';
  const tail = s.slice(s.indexOf(m[0]) + m[0].length);
  return (m[1] + ' ' + (hasCJK(tail) ? '' : tail)).replace(/\s+/g, ' ').trim();
}

// 中日文和英文並排的名稱（「霍格華茲的傳承 Hogwarts Legacy」「Figment（フィグメント）」）。
// 回傳 [{ en: 英文部分, rest: 剩下的部分, boxed: 有沒有用括號隔開, apart: 有沒有用符號隔開, tail: 英文是不是在後面 }]
const CJK = '\u3040-\u30ff\u3400-\u9fff々〆ヶ';
const HEAD = new RegExp(`^([^${CJK}]*?)([\\s\\-–—:：|｜/／~～・（(「『【《\\[<＜]*)([${CJK}].*)$`);
const TAIL = new RegExp(`^(.*[${CJK}ー0-9０-９!！?？》」』】）)～~\\]](?:[IVX]+(?=\\s))?)([\\s\\-–—:：|｜/／~～「『【《\\[（(<＜]*?)([A-Za-z0-9#][^${CJK}]*)$`);
export function mixedTitle(name) {
  const s = String(name || '').replace(/\s+/g, ' ').trim();
  const out = [];
  const add = (en, sep, rest, tail) => {
    if (!/[A-Za-z]{2}/.test(en)) return;
    const boxed = /[（(「『【《[]/.test(sep) || (tail && /[》」』】\]]$/.test(rest));
    out.push({ en: en.replace(/[\s\-–—~～」』】》\])）]+$/, '').trim(), rest, boxed, apart: boxed || /[\-–—:：|｜/／~～]/.test(sep), tail });
  };
  const h = hasCJK(s) && s.match(HEAD);
  if (h) add(h[1], h[2], h[3], false);
  const t = hasCJK(s) && s.match(TAIL);
  if (t) add(t[3], t[2], t[1], true);
  return out;
}

// 版本：豪華版、體驗版、組合包……。兩邊寫的不一樣，就不是同一個商品
const FLAVORS = {
  deluxe: /deluxe|\bdx\b|デラックス|豪華|豪华/i, complete: /complete|コンプリート|完全版|完整版/i, definitive: /definitive|決定版|ディフィニティブ|終極版/i,
  ultimate: /ultimate|アルティメット|究極/i, gold: /\bgold\b|ゴールド|黃金版/i, premium: /premium|プレミアム/i, special: /special|スペシャル|特別版|特別編/i, limited: /limited|リミテッド|限定/i,
  bundle: /bundle|バンドル|\bpack\b|パック(?![マラ])|セット|\bset\b|同梱|同捆|組合包|套裝/i, demo: /\bdemo\b|体験版|體驗版|試玩/i,
  extra: /art ?book|アートブック|soundtrack|サウンドトラック|原聲|付き/i, dlc: /\bdlc\b|追加|season pass|シーズンパス|擴充|アップグレード|upgrade/i,
  collection: /collection|コレクション|合輯|合集|精選集/i, trilogy: /trilogy|トリロジー|三部作/i, remaster: /remaster|リマスター|重製|重制/i, remake: /remake|リメイク/i,
  online: /online|オンライン/i, anniversary: /anniversary|アニバーサリー|周年|週年/i, edition: /edition|エディション/i,
  // 好友通行證（Friend's Pass）：免費下載、跟本體用同一個識別碼，但是另一個商品
  pass: /friend[’']?s?\s*pass|フレンドパス|[好朋]友通行[證证]/i,
};
const flavorsOf = (s) => Object.keys(FLAVORS).filter((k) => FLAVORS[k].test(s));
// 換了語言，名稱裡的「合輯」「重製」常常有寫沒寫；這幾種則是價格不同的另一個商品
const APART = ['deluxe', 'complete', 'ultimate', 'gold', 'premium', 'limited', 'bundle', 'demo', 'extra', 'dlc', 'online', 'pass'];
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// 名稱裡的數字（第幾代、第幾集）。羅馬數字也算；單獨的 I、V、X 常常是別的意思，不算
const ROMAN = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13 };
const numbersOf = (s) => {
  const x = String(s || '').normalize('NFKC').toLowerCase();
  const all = [...x.matchAll(/\d+/g)].map((m) => Number(m[0])).concat([...x.matchAll(/(?<![a-z])(i{2,3}|iv|vi{1,3}|ix|xi{1,3})(?![a-z])/g)].map((m) => ROMAN[m[1]]));
  return [...new Set(all)].sort((a, b) => a - b).join();
};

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

const SUFFIX = 'nintendoswitch2edition';
export function keysOf(rec, aliasIdx) {
  const keys = [];
  const push = (k) => {
    if (k && k.length >= 3 && !keys.includes('t:' + k)) keys.push('t:' + k);
  };
  const { base, ed } = splitEdition(rec.name);
  // 1) 別名表（最準）：中文／日文／美版名稱 → 歐版英文名
  const alias = aliasIdx.get(norm(base));
  if (alias) push(alias + (ed ? SUFFIX : ''));
  // 2) 英文名直接比對
  const latin = rec.fam === 'eu' || rec.fam === 'us' ? rec.name : latinTitle(rec.name);
  if (latin) {
    push(norm(latin));
    if (!/\b[IVX]+\s*&\s*[IVX]+\b/.test(latin)) push(norm(latin, { and: false })); // 「I & II」拿掉 & 會變成「III」
    if (latin.includes('+')) push(norm(latin.replace(/\+/g, ' plus '))); // 美國的名稱是從網址來的，+ 會寫成 Plus
  }
  // 3) 封面圖指紋相同 → 同一款
  const h = imgHash(rec.img);
  if (h) keys.push('h:' + h);
  return keys;
}

const FAMS = ['eu', 'us', 'hk', 'jp'];
const NEAR = 20; // 編號差這麼少，多半是同一次登記的
const recsOf = (g) => FAMS.map((f) => g.recs[f]).filter(Boolean);
const gapOf = (a, b) => Math.min(...recsOf(a).flatMap((x) => recsOf(b).map((y) => Math.abs(x.off - y.off)))); // 兩組最近的編號差多少

// recsByFam: { eu: [...], us: [...], hk: [...], jp: [...] }，每筆 { fam, off, name, img, plat, zh, aid?: 識別碼, shots?: [截圖指紋] }
// 回傳 groups：[{ key, recs: { eu?, us?, hk?, jp? } }]，同一組最多每個家族一筆。
// report 有給的話，會填上每一步併了哪些：[步驟, 把握, 編號差, 併進去的那筆, 對到的那筆]
export function buildGroups(recsByFam, aliases, report = null) {
  const aliasIdx = makeAliasIndex(aliases);
  let groups = FAMS.flatMap((fam) => (recsByFam[fam] || []).map((rec) => ({ recs: { [fam]: rec }, plat: platOf(rec) }))); // 一開始每個商品自己一組
  const now = (g) => { // 併掉的組，現在是哪一組
    while (g.into) g = g.into;
    return g;
  };
  const rank = (g) => FAMS.findIndex((f) => g.recs[f]);
  const fits = (a, b) => a !== b && a.plat === b.plat && !FAMS.some((f) => a.recs[f] && b.recs[f]); // 主機一樣，而且沒有哪一區兩邊都有
  const join = (a, b) => {
    Object.assign(a.recs, b.recs);
    b.into = a;
    b.recs = {};
  };

  // 先找出所有可能的配對，再從最有把握的開始併；有一區已經被佔走的就跳過
  const settle = (step, pairs) => {
    for (const p of pairs.sort((x, y) => y.score - x.score || x.gap - y.gap)) {
      const [a, b] = [now(p.a), now(p.b)];
      if (!fits(a, b)) continue;
      if (report) report.push([step, p.score, p.gap, p.rec, p.by]);
      if (rank(a) <= rank(b)) join(a, b);
      else join(b, a);
    }
    groups = groups.filter((g) => !g.into);
  };

  // ── 第一步：官方的軟體識別碼一樣 ──
  {
    const byId = new Map();
    for (const g of groups) {
      const [rec] = recsOf(g);
      const id = rec.aid && `${rec.aid} ${g.plat}`;
      if (id) byId.set(id, [...(byId.get(id) || []), { g, rec }]);
    }
    const pairs = [];
    for (const list of byId.values()) {
      const single = new Set(list.map((x) => x.rec.fam)).size === list.length; // 每一區都只有一種商品
      const kind = (rec) => flavorsOf(rec.name).filter((k) => APART.includes(k));
      list.forEach((x, i) => {
        for (const y of list.slice(i + 1)) {
          const alike = sameSet(kind(x.rec), kind(y.rec));
          if (!single && !alike) continue; // 一般版和豪華版是同一個識別碼、不同的商品
          const pack = [x, y].map(({ rec }) => numbersOf(rec.name) + FLAVORS.trilogy.test(rec.name)); // 三款合輯用的是第一款的識別碼，單款要優先對到單款
          pairs.push({ a: x.g, b: y.g, score: (alike ? 2 : 1) + (pack[0] === pack[1] ? 0.5 : 0), gap: Math.abs(x.rec.off - y.rec.off), rec: y.rec, by: x.rec });
        }
      });
    }
    settle('識別碼', pairs);
  }

  // ── 第二步：名稱一樣，或封面圖一樣。好幾組都符合時，選編號最近的 ──
  const byKey = new Map(); // 比對用的字串 → 有它的組
  const withKey = (k) => [...new Set((byKey.get(k) || []).map(now))];
  for (const me of [...groups].sort((a, b) => rank(a) - rank(b))) {
    const keys = [...new Set(recsOf(me).flatMap((rec) => keysOf(rec, aliasIdx)))];
    const hits = keys.map((k) => withKey(k).filter((g) => fits(g, me))).find((c) => c.length);
    const home = hits ? hits.reduce((a, b) => (gapOf(b, me) < gapOf(a, me) ? b : a)) : me;
    if (hits) join(home, me);
    for (const k of keys) byKey.set(k, [...(byKey.get(k) || []), home]);
  }
  groups = groups.filter((g) => !g.into);

  // ── 第三步：中日文名稱旁邊並排的英文名，跟別區的英文名一模一樣 ──
  {
    const titles = [...byKey.keys()].filter((k) => k.startsWith('t:') && !k.endsWith(SUFFIX)).map((k) => k.slice(2)).sort();
    // 有沒有「同樣開頭、後面再接別的字」的英文名。只多了數字（續作）或以版本結尾的不算：那種的，中日文名稱也會寫出來
    const longer = (k) => {
      let lo = 0;
      for (let hi = titles.length; lo < hi; ) {
        const mid = (lo + hi) >> 1;
        if (titles[mid] <= k) lo = mid + 1;
        else hi = mid;
      }
      for (; lo < titles.length && titles[lo].startsWith(k); lo++) {
        const more = titles[lo].slice(k.length);
        if (/^(?!ii|iv|vi|ix|xi)[a-z]{3}/.test(more) && !/(bundle|edition|deluxe|pack|demo|dlc|collection|ultimate|complete|premium|remaster|remastered)$/.test(more)) return true;
      }
      return false;
    };
    const pairs = [];
    for (const g of groups) {
      for (const rec of [g.recs.hk, g.recs.jp]) {
        const { base, ed } = splitEdition(rec && rec.name);
        if (!rec || latinTitle(base)) continue;
        for (const { en, rest, boxed, apart, tail } of mixedTitle(base)) {
          const key = norm(en);
          if (key.length < 3) continue;
          const found = [...new Set([key, norm(en, { and: false })].flatMap((k) => withKey('t:' + k + (ed ? SUFFIX : ''))))].filter((c) => fits(c, g));
          if (!found.length) continue;
          // 剩下的部分多寫了版本、第幾代、別的英文字：那是另一個商品
          if (flavorsOf(rest).some((x) => !FLAVORS[x].test(en)) || (numbersOf(rest) && numbersOf(rest) !== numbersOf(en))) continue;
          if ((rest.normalize('NFKC').match(/[A-Za-z]{3,}/g) || []).some((w) => !key.includes(norm(w)))) continue;
          const read = soundsLike(en, rest) >= 0.7; // 剩下的部分就是英文名的唸法
          for (const c of found) {
            const gap = gapOf(c, g);
            const near = gap <= NEAR;
            if (!near && !read) {
              if (!boxed && longer(key)) continue; // 「Pine: 喪失の物語」不是「Pine」，是「Pine: A Story of Loss」
              if (tail && !apart && !/\S\s\S/.test(en)) continue; // 「上海 Refresh」：只有一個字又沒隔開的，常常是中日文名稱的一部分
            }
            pairs.push({ a: c, b: g, gap, score: (near ? 4 : 0) + (read ? 2 : 0) + (boxed ? 1 : 0), rec, by: recsOf(c)[0] });
          }
        }
      }
    }
    settle('並排的英文名', pairs);
  }

  // ── 第四步：日文名稱是英文名的唸法，而且編號緊鄰 ──
  {
    const byOff = new Map();
    for (const g of groups) if (!g.recs.jp) for (const r of recsOf(g)) if (latinTitle(r.name)) byOff.set(r.off, [...(byOff.get(r.off) || []), [g, r]]);
    const pairs = [];
    for (const g of groups) {
      const rec = g.recs.jp;
      if (!rec || (g.recs.eu && g.recs.us)) continue;
      const { base } = splitEdition(rec.name);
      const sound = kanaSound(base).length;
      if (sound < 3) continue;
      const kanji = (base.match(/[\u3400-\u9fff々]/g) || []).length > (base.match(/[\u3040-\u30ff]/g) || []).length; // 漢字比假名多：唸法只看得到一小部分
      for (let d = -10; d <= 10; d++) {
        const far = Math.abs(d) > 2; // 編號差遠一點的，要唸法幾乎一樣、而且夠長
        if (far && sound < 6) continue;
        for (const [c, r] of byOff.get(rec.off + d) || []) {
          const en = latinTitle(splitEdition(r.name).base);
          if (!fits(c, g) || numbersOf(en) !== numbersOf(base) || !sameSet(flavorsOf(en), flavorsOf(base))) continue;
          const score = soundsLike(en, base);
          if (score >= (far || kanji ? 0.95 : 0.8)) pairs.push({ a: c, b: g, gap: Math.abs(d), score, rec, by: r });
        }
      }
    }
    settle('日文唸法', pairs);
  }

  // ── 第五步：官方截圖一樣（港台和日本的商品頁常用同一套圖）──
  {
    const byShot = new Map();
    for (const g of groups) if (g.recs.jp && !g.recs.hk) for (const s of new Set(g.recs.jp.shots || [])) byShot.set(s, [...(byShot.get(s) || []), g]);
    const pairs = [];
    for (const g of groups) {
      const rec = g.recs.hk;
      if (!rec || g.recs.jp) continue;
      const same = new Map(); // 日本那一組 → 有幾張一樣
      for (const s of new Set(rec.shots || [])) for (const c of byShot.get(s) || []) same.set(c, (same.get(c) || 0) + 1);
      for (const [c, n] of same) {
        if (!fits(c, g)) continue;
        const by = c.recs.jp;
        const gap = Math.abs(by.off - rec.off);
        const [x, y] = [rec, by].map((r) => splitEdition(r.name).base);
        if (n < 2 && gap > NEAR) continue; // 只有一張一樣的，可能是同系列共用的圖
        if (!sameSet(...[x, y].map((s) => flavorsOf(s).filter((k) => APART.includes(k))))) continue;
        if (numbersOf(x) !== numbersOf(y) && (n < 2 || gap > 3)) continue;
        pairs.push({ a: c, b: g, gap, score: n + (gap <= NEAR ? 3 : 0), rec, by });
      }
    }
    settle('官方截圖', pairs);
  }

  const letter = { eu: 'e', us: 'u', hk: 'h', jp: 'j' };
  return groups.map(({ recs }) => {
    const fam = FAMS.find((f) => recs[f]);
    return { key: letter[fam] + recs[fam].off.toString(36), recs };
  });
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
