// 遊戲詳細資料（語言、資訊、畫面）的整理：把官方商品頁與歐洲官方清單裡的欄位，整理成精簡、各來源一致的格式。
//
// 存下來的欄位（都可以省略）：
//   t  標語（官方頁面的一句話簡介）      d  介紹的開頭一小段（完整介紹請看官方頁面）   dl 介紹用的語言（zh／en）
//   s  截圖（eShop 圖片主機上的檔名，不含 .jpg）  v  預告片（YouTube 影片編號）
//   L  對應語言（語言代碼，中文分 zh-Hant 繁體／zh-Hans 簡體／zh 未註明）
//   pub 廠商  dev 開發商  g 類型  rd 發售日  ar 年齡分級
//   sz 需要空間  sz2 在 Switch 2 上需要的空間（和 sz 不同時才有）
//   pl 遊玩人數  plw 鄰近主機通訊人數  plo 網路通訊人數
//   pm 遊玩模式（位元：1 TV、2 桌上、4 手提）
//   f  功能（位元：見 FEAT）   dlc 追加內容件數   aid 軟體識別碼（各區同一款遊戲通常相同）

export const FEAT = { cloud: 1, demo: 2, amiibo: 4, lend: 8, iap: 16, touch: 32 };
export const PLAY = { tv: 1, table: 2, hand: 4 };

const LANG_EN = {
  japanese: 'ja', english: 'en', spanish: 'es', french: 'fr', german: 'de', italian: 'it', dutch: 'nl', portuguese: 'pt', russian: 'ru', korean: 'ko', chinese: 'zh',
  polish: 'pl', turkish: 'tr', arabic: 'ar', thai: 'th', czech: 'cs', swedish: 'sv', danish: 'da', norwegian: 'no', finnish: 'fi', hungarian: 'hu', greek: 'el',
  ukrainian: 'uk', indonesian: 'id', vietnamese: 'vi', romanian: 'ro', bulgarian: 'bg', croatian: 'hr', slovak: 'sk', hebrew: 'he', hindi: 'hi', malay: 'ms', catalan: 'ca',
};
const LANG_ZH = {
  日文: 'ja', 英文: 'en', 西班牙文: 'es', 法文: 'fr', 德文: 'de', 意大利文: 'it', 義大利文: 'it', 荷蘭文: 'nl', 葡萄牙文: 'pt', 俄文: 'ru', 韓文: 'ko', 中文: 'zh',
  波蘭文: 'pl', 土耳其文: 'tr', 阿拉伯文: 'ar', 泰文: 'th', 捷克文: 'cs', 瑞典文: 'sv', 丹麥文: 'da', 挪威文: 'no', 芬蘭文: 'fi', 匈牙利文: 'hu', 希臘文: 'el',
  烏克蘭文: 'uk', 印尼文: 'id', 越南文: 'vi', 羅馬尼亞文: 'ro', 保加利亞文: 'bg', 克羅地亞文: 'hr', 斯洛伐克文: 'sk', 希伯來文: 'he', 印地文: 'hi', 馬來文: 'ms', 加泰隆尼亞文: 'ca',
};
const LANG_JA = {
  日本語: 'ja', 英語: 'en', フランス語: 'fr', イタリア語: 'it', ドイツ語: 'de', スペイン語: 'es', オランダ語: 'nl', ポルトガル語: 'pt', ロシア語: 'ru', 韓国語: 'ko', 中国語: 'zh',
  タイ語: 'th', ポーランド語: 'pl', トルコ語: 'tr', アラビア語: 'ar', チェコ語: 'cs', スウェーデン語: 'sv', デンマーク語: 'da', ノルウェー語: 'no', フィンランド語: 'fi', ハンガリー語: 'hu',
  ギリシャ語: 'el', ウクライナ語: 'uk', インドネシア語: 'id', ベトナム語: 'vi', ルーマニア語: 'ro', ブルガリア語: 'bg', クロアチア語: 'hr', スロバキア語: 'sk', ヘブライ語: 'he', ヒンディー語: 'hi', マレー語: 'ms',
};
const uniq = (a) => [...new Set(a.filter(Boolean))];

// 歐洲清單的寫法：「japanese, english, spanish, …」
export function langsFromEnglish(str) {
  return uniq(String(str || '').toLowerCase().split(/[,;/]+/).map((x) => x.trim()).filter(Boolean).map((x) => LANG_EN[x] || LANG_EN[x.replace(/\s*\(.*\)$/, '')] || x));
}
// 香港官方頁面：語言代碼來自結構化資料（最準），中文是繁體還是簡體要看畫面上列的文字
export function langsFromHk(codes, names) {
  const list = (names || []).map((x) => String(x).replace(/[,，、\s]+$/g, '').trim()).filter(Boolean);
  const zhKind = (s) => (/簡體|简体/.test(s) ? 'zh-Hans' : /繁體|繁体/.test(s) ? 'zh-Hant' : 'zh');
  if (Array.isArray(codes) && codes.length) {
    const zhNames = list.filter((x) => /中文/.test(x));
    let zi = 0;
    return uniq(codes.map((c) => {
      const code = String(c || '').toLowerCase();
      if (code === 'zh' || code.startsWith('zh-')) return zhNames.length ? zhKind(zhNames[Math.min(zi++, zhNames.length - 1)]) : code === 'zh' ? 'zh' : /hans|cn|sg/.test(code) ? 'zh-Hans' : 'zh-Hant';
      return code;
    }));
  }
  return uniq(list.map((x) => (/中文/.test(x) ? zhKind(x) : LANG_ZH[x] || LANG_ZH[x.replace(/\s*[（(].*[)）]$/, '')] || x)));
}

// 日本商店的寫法：「日本語, 英語, 中国語 (簡体字), …」
export function langsFromJa(names) {
  return uniq((names || []).map((x) => String(x).trim()).filter(Boolean).map((x) => {
    if (/中国語/.test(x)) return /簡体/.test(x) ? 'zh-Hans' : /繁体/.test(x) ? 'zh-Hant' : 'zh';
    return LANG_JA[x] || LANG_JA[x.replace(/\s*[（(].*[)）]$/, '')] || x;
  }));
}

// 介紹文字只留開頭一小段：盡量停在句子結尾，否則加上刪節號
export function snippet(text, max = 120) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (end >= max * 0.45) return cut.slice(0, end + 1).trim();
  return cut.replace(/[\s,，、;；:：(（「『《〈\-–—]+$/, '') + '…';
}

const GENRE_ZH = {
  action: '動作', adventure: '冒險', arcade: '街機', 'board game': '桌上遊戲', education: '教育', fighting: '格鬥', 'first-person shooter': '第一人稱射擊', 'first-person-shooter': '第一人稱射擊',
  lifestyle: '生活', music: '音樂', other: '其他', party: '派對', platformer: '平台動作', puzzle: '益智', racing: '競速', rpg: '角色扮演', 'role-playing': '角色扮演', shooter: '射擊',
  simulation: '模擬', sports: '運動', strategy: '策略', training: '訓練', utility: '工具', communication: '交流', 'health & fitness': '健康與健身', fitness: '健身', study: '學習', practical: '實用',
};
export const genreZh = (name) => GENRE_ZH[String(name || '').trim().toLowerCase()] || String(name || '').trim();

const clean = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null || v === '' || v === 0 || v === false) continue;
    if (Array.isArray(v) && !v.length) continue;
    out[k] = v;
  }
  return out;
};
const players = (s) => String(s || '').replace(/\s+/g, '').replace(/[~\-–—]/g, '～');
const dateOnly = (s) => {
  const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
};
const stripText = (s) =>
  String(s || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// 歐洲官方清單的一筆資料 → 詳細資料（英文介紹、類型翻成中文）
export function euInfo(d) {
  const from = Number(d.players_from) || 1;
  const to = Number(d.players_to) || 0;
  const pub = String(d.publisher || '').trim();
  const dev = String(d.developer || '').trim();
  return clean({
    d: snippet(d.excerpt, 160),
    dl: d.excerpt ? 'en' : '',
    L: langsFromEnglish((d.language_availability || [''])[0]),
    pub,
    dev: dev && dev.toLowerCase() !== pub.toLowerCase() ? dev : '',
    g: uniq((d.pretty_game_categories_txt || []).map(genreZh)),
    rd: dateOnly((d.dates_released_dts || [''])[0]),
    ar: String(d.pretty_agerating_s || '').trim(),
    sz: String((d.datasize_readable_txt || [''])[0] || '').trim(),
    pl: to ? (to > from ? `${from}～${to}` : String(to)) : '',
    pm: (d.play_mode_tv_mode_b ? PLAY.tv : 0) | (d.play_mode_tabletop_mode_b ? PLAY.table : 0) | (d.play_mode_handheld_mode_b ? PLAY.hand : 0),
    f: (d.cloud_saves_b ? FEAT.cloud : 0) | (d.demo_availability ? FEAT.demo : 0) | (d.amiibo_b ? FEAT.amiibo : 0),
    aid: /^[0-9a-f]{16}$/i.test(String(d.application_id_s || '')) ? String(d.application_id_s).toLowerCase() : '',
  });
}

// 香港／臺灣官方商品頁 → 詳細資料（中文）
//   ld：頁面裡的結構化資料（VideoGame）　hero：主圖網址　plat：1＝Switch、2＝Switch 2　tagline：頁面的一句話簡介
export function hkInfo(html, { ld = null, hero = '', plat = 1, tagline = '', publisher = '' } = {}) {
  const page = String(html || '');
  const heroHash = (String(hero).match(/\/i\/([0-9a-f]{64})\./) || [])[1] || '';
  // 截圖：頁面上以大圖（?w=1000）載入的那幾張；主圖與追加內容的小圖不算
  const shots = uniq([...page.matchAll(/img-eshop\.cdn\.nintendo\.net\/i\/([0-9a-f]{64})\.jpg\?w=1000/g)].map((m) => m[1])).filter((x) => x !== heroHash).slice(0, 10);
  const videos = uniq([...page.matchAll(/i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{11})\//g)].map((m) => m[1])).slice(0, 4);

  // 資訊表：從「需要空間」或「遊玩模式」開始的那一段
  const at = [page.indexOf('>需要空間<'), page.indexOf('>遊玩模式<'), page.indexOf('>遊玩人數<'), page.indexOf('>對應語言<')].filter((i) => i >= 0);
  const start = at.length ? Math.min(...at) : -1;
  let region = start >= 0 ? page.slice(start, start + 14000) : '';
  const sc = region.indexOf('<script');
  if (sc >= 0) region = region.slice(0, sc);
  const text = stripText(region);
  const num = (re) => {
    const m = text.match(re);
    return m ? players(m[1]) : '';
  };
  const N = '(\\d+(?:\\s*[～~\\-–—]\\s*\\d+)?)';
  const langBlock = (region.match(/>對應語言<\/div>([\s\S]*?)<\/ul>/) || [])[1] || '';
  const tableLangs = [...langBlock.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => stripText(m[1]));
  // 沒有資訊表的頁面（見下面的分級說明）改讀頁面資料裡的語言清單，才分得出繁體、簡體
  const dataLangs = [...((page.match(/\\?"languages\\?":\[([^\[\]]*)\]/) || [])[1] || '').matchAll(/\\?"name\\?":\\?"([^"\\]+)\\?"/g)].map((m) => m[1]);
  const langNames = tableLangs.length ? tableLangs : dataLangs;
  // 香港的分級：列為第 II 類（18 歲以上）的遊戲，官方頁面要先確認年齡，伺服器給的頁面沒有資訊表也沒有畫面。
  // 這裡照實記下來，app 就不顯示這些遊戲的畫面，只說明原因並連到官方頁面。
  const rating = String((ld && ld.contentRating) || '');
  const adult = /Class\s*(?:Ⅱ|II)(?![ⅠI])/i.test(rating) || (!at.length && !!ld && /\\?"age\\?":18\b/.test(page));
  const modes = (region.match(/>遊玩模式<([\s\S]*?)(?:>遊玩人數<|>出借給家庭成員<|>平台<|$)/) || [])[1] || '';
  const feat = (text.match(/關於對應功能\s*(.*?)(?=\s*關於|\s*新增內容|\s*使用前請|$)/) || [])[1] || '';

  // 需要空間：「Nintendo Switch 2 13.4GB / Nintendo Switch 13.4GB」
  const sizes = {};
  for (const part of String((ld && ld.fileSize) || '').split('/')) {
    const m = part.trim().match(/^Nintendo Switch(\s*2)?\s+(.+)$/i);
    if (m) sizes[m[1] ? 2 : 1] = m[2].replace(/\s+/g, '').replace(/([0-9.])([KMGT]B)$/i, '$1 $2');
  }
  const own = sizes[plat] || sizes[1] || sizes[2] || '';
  const other = plat === 1 && sizes[2] && sizes[2] !== own ? sizes[2] : '';
  const dlc = Number((text.match(/新增內容\s*共\s*(\d+)\s*件/) || [])[1]) || 0;

  return clean({
    t: String(tagline || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    d: snippet(ld && ld.description, 120),
    dl: ld && ld.description ? 'zh' : '',
    s: adult ? [] : shots,
    v: adult ? [] : videos,
    ag: adult ? 18 : 0,
    L: langsFromHk(ld && ld.inLanguage, langNames),
    pub: String(publisher || (ld && ld.author) || '').trim(),
    g: uniq(String((ld && ld.genre) || '').split(/\s*[/／]\s*/).map((x) => x.trim())),
    rd: dateOnly(ld && ld.datePublished),
    sz: own,
    sz2: other,
    pl: num(new RegExp('(?:^|[^訊])遊玩人數\\s*×\\s*' + N)),
    plw: num(new RegExp('鄰近主機通訊遊玩人數\\s*×\\s*' + N)),
    plo: num(new RegExp('網路通訊遊玩人數\\s*×\\s*' + N)),
    pm: (/aria-label="TV模式"/.test(modes) ? PLAY.tv : 0) | (/aria-label="桌上模式"/.test(modes) ? PLAY.table : 0) | (/aria-label="手提模式"/.test(modes) ? PLAY.hand : 0),
    f:
      (/保管儲存資料\s*對應/.test(text) ? FEAT.cloud : 0) |
      (/demoItems\\?":\[\{/.test(page) ? FEAT.demo : 0) |
      (/amiibo/i.test(feat) ? FEAT.amiibo : 0) |
      (/出借給家庭成員\s*對應/.test(text) ? FEAT.lend : 0) |
      (/isInAppPurchase\\?":true/.test(page) ? FEAT.iap : 0) |
      (/觸控螢幕/.test(feat) ? FEAT.touch : 0),
    dlc,
    aid: ((page.match(/applications\\?":\[\{\\?"id\\?":\\?"([0-9a-f]{16})\\?"/i) || [])[1] || '').toLowerCase(),
  });
}

// 日本 My Nintendo Store 的商品頁 → 詳細資料（規格表與截圖；截圖存成「j:路徑」，和縮圖用同一個圖片主機）
// 規格表的每一列：欄位名稱（去掉空白）→ 內容的原始碼
export function jpSpecRows(html) {
  const rows = {};
  for (const m of String(html || '').matchAll(/<tr[^>]*>\s*<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g)) {
    const k = stripText(m[1]).replace(/\s+/g, '');
    if (k && !(k in rows)) rows[k] = m[2];
  }
  return rows;
}
export const jpSpecText = (rows, k) => stripText((rows && rows[k]) || '');

export function jpInfo(html, rows = jpSpecRows(html)) {
  const page = String(html || '');
  const val = (k) => jpSpecText(rows, k);
  const people = (k) => {
    const m = val(k).match(/(\d+)(?:\s*[〜～~\-–—]\s*(\d+))?\s*人/);
    return m ? (m[2] ? `${m[1]}～${m[2]}` : m[1]) : '';
  };
  const langP = (rows['対応言語'] || '').match(/<p[^>]*>([\s\S]*?)<\/p>/);
  const langNames = stripText(langP ? langP[1] : rows['対応言語'] || '').split(/\s*[,、，]\s*/);
  const modes = rows['プレイモード'] || '';
  const seen = new Set();
  const shots = [];
  for (const m of page.matchAll(/ja_JP\/(dw[0-9a-f]{6,10}\/products\/D7001\d{10}\/screenShot\/([0-9a-f]{64})\.jpg)/g)) {
    if (seen.has(m[2])) continue;
    seen.add(m[2]);
    shots.push('j:' + m[1]);
  }
  // CERO Z（18 歲以上）的遊戲，日本商店也要先確認年齡：照實記下來，畫面一律不存
  const adult = /"c_(?:original_)?needsAgeGate":true/.test(page) || /"c_rating":"Z"/.test(page);
  const fi = page.indexOf('対応機能について');
  const feat = fi >= 0 ? stripText(page.slice(fi, fi + 700)) : '';
  return clean({
    s: adult ? [] : shots.slice(0, 10),
    ag: adult ? 18 : 0,
    L: langsFromJa(langNames),
    pub: val('メーカー'),
    pl: people('プレイ人数'),
    plw: people('ローカル通信'),
    plo: people('インターネット通信'),
    pm: (/aria-label="TVモード対応"/.test(modes) ? PLAY.tv : 0) | (/aria-label="テーブルモード対応"/.test(modes) ? PLAY.table : 0) | (/aria-label="携帯モード対応"/.test(modes) ? PLAY.hand : 0),
    f: (/^対応/.test(val('セーブデータお預かり')) ? FEAT.cloud : 0) | (/amiibo/i.test(feat) ? FEAT.amiibo : 0),
    aid: ((page.match(/"c_applicationId":"([0-9a-f]{16})"/i) || [])[1] || '').toLowerCase(),
  });
}

// 把同一款遊戲在各來源的詳細資料併成一筆：
//   文字以港台（中文）為主，沒有就用歐洲的英文；畫面用港台的，沒有就用日本的；事實資料依港台→歐洲→日本的順序補齊；語言則各版本分開列。
export const PARTY = '派對';
export const isParty = (info) => !!(info && info.g && info.g.includes(PARTY));
export function mergeInfo({ hk = null, eu = null, jp = null } = {}) {
  if (!hk && !eu && !jp) return null;
  const a = hk || {};
  const b = eu || {};
  const c = jp || {};
  const L = {};
  if (a.L && a.L.length) L.h = a.L;
  if (b.L && b.L.length) L.e = b.L;
  if (c.L && c.L.length) L.j = c.L;
  const text = a.d || a.t ? { t: a.t, d: a.d, dl: a.dl } : { d: b.d, dl: b.dl };
  const out = clean({
    ...text,
    // 官方列為 18 歲以上、要先確認年齡的遊戲：不論哪一區的畫面都不放，app 會說明原因並連到官方頁面
    s: a.ag ? null : a.s && a.s.length ? a.s : c.s,
    v: a.ag ? null : a.v,
    ag: a.ag, // 香港官方列為 18 歲以上
    agj: c.ag, // 日本官方列為 18 歲以上（CERO Z）
    L: Object.keys(L).length ? L : null,
    pub: a.pub || b.pub || c.pub,
    dev: b.dev,
    // 類型以港台頁面為主；歐洲官方有列「派對」的也補上（app 的「派對」標籤就是看這一欄）
    g: a.g && a.g.length ? (b.g && b.g.includes(PARTY) && !a.g.includes(PARTY) ? [...a.g, PARTY] : a.g) : b.g,
    rd: a.rd || b.rd,
    ar: b.ar,
    sz: a.sz || b.sz,
    sz2: a.sz2,
    pl: a.pl || b.pl || c.pl,
    plw: a.plw || (a.pl ? '' : c.plw),
    plo: a.plo || (a.pl ? '' : c.plo),
    pm: a.pm || b.pm || c.pm,
    f: (a.f || 0) | (b.f || 0) | (c.f || 0),
    dlc: a.dlc,
    src: (hk ? 'h' : '') + (eu ? 'e' : '') + (jp ? 'j' : ''),
  });
  return Object.keys(out).length > 1 ? out : null;
}
