// 測試用的「假任天堂」：模擬各個資料來源的回應格式，讓整套流程可以離線驗證。
// 這裡的價格與折扣都是編出來的範例，不是真實資料。
import { BASE, COUNTRIES } from '../lib/config.mjs';

// [英文名, 香港／臺灣商店名, 日本商店名, 主機(1=Switch 2=Switch 2), 美金定價, 有無中文(1/0), 旗標]
// 旗標：J=只在日本賣、X=臺灣沒上架、H=只在香港／臺灣賣（一定有特價）、G=官方商品頁已經下架（讀不到，只剩舊清單有名稱與圖）、
//       I=日本版的名稱和封面圖都跟別區不一樣，只能靠官方識別碼對起來
export const GAMES = [
  ['The Legend of Zelda: Breath of the Wild', '薩爾達傳說 曠野之息', 'ゼルダの伝説 ブレス オブ ザ ワイルド', 1, 59.99, 1, ''],
  ['The Legend of Zelda: Tears of the Kingdom', '薩爾達傳說 王國之淚', 'ゼルダの伝説 ティアーズ オブ ザ キングダム', 1, 69.99, 1, ''],
  ['The Legend of Zelda: Echoes of Wisdom', '薩爾達傳說 智慧的再現', 'ゼルダの伝説 知恵のかりもの', 1, 59.99, 1, ''],
  ['Super Mario Odyssey', '超級瑪利歐 奧德賽', 'スーパーマリオ オデッセイ', 1, 59.99, 1, ''],
  ['Mario Kart 8 Deluxe', '瑪利歐賽車8 豪華版', 'マリオカート８ デラックス', 1, 59.99, 1, ''],
  ['Super Mario Bros. Wonder', '超級瑪利歐兄弟 驚奇', 'スーパーマリオブラザーズ ワンダー', 1, 59.99, 1, ''],
  ['Animal Crossing: New Horizons', '集合啦！動物森友會', 'あつまれ どうぶつの森', 1, 59.99, 1, ''],
  ['Splatoon 3', '斯普拉遁3', 'スプラトゥーン３', 1, 59.99, 1, ''],
  ['Super Smash Bros. Ultimate', '任天堂明星大亂鬥 特別版', '大乱闘スマッシュブラザーズ SPECIAL', 1, 59.99, 1, ''],
  ['Kirby and the Forgotten Land', '星之卡比 探索發現', '星のカービィ ディスカバリー', 1, 59.99, 1, ''],
  ['Xenoblade Chronicles 3', '異度神劍3', 'ゼノブレイド3', 1, 59.99, 1, ''],
  ['Fire Emblem Engage', 'FIRE EMBLEM ENGAGE', 'ファイアーエムブレム エンゲージ', 1, 59.99, 1, ''],
  ['Metroid Dread', '密特羅德 生存恐懼', 'メトロイド ドレッド', 1, 59.99, 1, ''],
  ['Pikmin 4', '皮克敏4', 'ピクミン４', 1, 59.99, 1, ''],
  ["Luigi's Mansion 3", '路易吉洋樓3', 'ルイージマンション３', 1, 59.99, 1, ''],
  ['Ring Fit Adventure', '健身環大冒險', 'リングフィット アドベンチャー', 1, 79.99, 1, ''],
  ['Nintendo Switch Sports', 'Nintendo Switch 運動', 'Nintendo Switch Sports', 1, 39.99, 1, ''],
  ['Super Mario Party Jamboree', '超級瑪利歐派對 空前盛會', 'スーパー マリオパーティ ジャンボリー', 1, 59.99, 1, ''],
  ['Paper Mario: The Thousand-Year Door', '紙片瑪利歐RPG', 'ペーパーマリオRPG', 1, 59.99, 1, ''],
  ['Princess Peach: Showtime!', '碧姬公主 表演時刻！', 'プリンセスピーチ Showtime!', 1, 59.99, 1, ''],
  ['Donkey Kong Country Returns HD', '咚奇剛 歸來 HD', 'ドンキーコング リターンズ HD', 1, 59.99, 1, ''],
  ['Mario & Luigi: Brothership', '瑪利歐＆路易吉RPG 兄弟齊航！', 'マリオ＆ルイージRPG ブラザーシップ！', 1, 59.99, 1, ''],
  ['Pokémon Scarlet', '寶可夢 朱', 'ポケットモンスター スカーレット', 1, 59.99, 1, ''],
  ['Pokémon Legends: Arceus', '寶可夢傳說 阿爾宙斯', 'Pokémon LEGENDS アルセウス', 1, 59.99, 1, ''],
  ['Metroid Prime 4: Beyond', '密特羅德 究極4 穿越未知', 'メトロイドプライム4 ビヨンド', 1, 59.99, 1, ''],
  ['Pokémon Legends: Z-A', '寶可夢傳說 Z-A', 'Pokémon LEGENDS Z-A', 1, 59.99, 1, ''],
  ['Mario Kart World', '瑪利歐賽車世界', 'マリオカート ワールド', 2, 79.99, 1, ''],
  ['Donkey Kong Bananza', '咚奇剛蕉力全開', 'ドンキーコング バナンザ', 2, 69.99, 1, ''],
  ['The Legend of Zelda: Breath of the Wild – Nintendo Switch 2 Edition', '薩爾達傳說 曠野之息 Nintendo Switch 2 Edition', 'ゼルダの伝説 ブレス オブ ザ ワイルド Nintendo Switch 2 Edition', 2, 69.99, 1, ''],
  ['Monster Hunter Wilds', '魔物獵人 荒野', 'モンスターハンターワイルズ', 2, 59.99, 1, 'X'],
  ['Hollow Knight', 'Hollow Knight', 'Hollow Knight (ホロウナイト)', 1, 14.99, 1, ''],
  ['Hades', '黑帝斯 (Hades)', 'HADES', 1, 24.99, 1, ''],
  ['Stardew Valley', 'Stardew Valley', 'Stardew Valley', 1, 14.99, 1, ''],
  ['Celeste', 'Celeste', 'Celeste', 1, 19.99, 0, 'X'],
  ['Dead Cells', 'Dead Cells', 'Dead Cells', 1, 24.99, 1, ''],
  ['Overcooked! All You Can Eat', 'Overcooked! All You Can Eat', 'Overcooked! - オールユーキャンイート', 1, 39.99, 1, ''],
  ['It Takes Two', '雙人成行 (It Takes Two)', 'It Takes Two', 1, 39.99, 1, ''],
  ['DAVE THE DIVER', '潛水員戴夫 (DAVE THE DIVER)', 'デイヴ・ザ・ダイバー', 1, 19.99, 1, ''],
  ['Minecraft', 'Minecraft', 'Minecraft', 1, 29.99, 1, ''],
  ['Among Us', 'Among Us', 'Among Us', 1, 5.0, 1, ''],
  ['Hogwarts Legacy', '霍格華茲的傳承 (Hogwarts Legacy)', 'ホグワーツ・レガシー', 1, 59.99, 1, ''],
  ['The Witcher 3: Wild Hunt – Complete Edition', '巫師 3：狂獵 完全版', 'ウィッチャー３ ワイルドハント コンプリートエディション', 1, 59.99, 1, 'X'],
  ['Persona 5 Royal', '女神異聞錄5 皇家版', 'ペルソナ5 ザ・ロイヤル', 1, 59.99, 1, ''],
  ['Monster Hunter Rise', 'MONSTER HUNTER RISE', 'モンスターハンターライズ', 1, 39.99, 1, ''],
  ['OCTOPATH TRAVELER II', '歧路旅人II', 'オクトパストラベラーII', 1, 59.99, 1, ''],
  ['Unicorn Overlord', '聖獸之王', 'ユニコーンオーバーロード', 1, 59.99, 1, ''],
  ['Balatro', 'Balatro', 'Balatro', 1, 14.99, 1, ''],
  ['Vampire Survivors', 'Vampire Survivors', 'Vampire Survivors', 1, 4.99, 1, ''],
  ['Cult of the Lamb', '咩咩啟示錄 (Cult of the Lamb)', 'Cult of the Lamb', 1, 24.99, 1, ''],
  ['Sea of Stars', '星之海 (Sea of Stars)', 'Sea of Stars', 1, 34.99, 1, ''],
  ['Disco Elysium - The Final Cut', '極樂迪斯可 - 最終剪輯版', 'ディスコ エリジウム ザ ファイナル カット', 1, 39.99, 1, 'X'],
  ['Ori and the Will of the Wisps', '聖靈之光2 (Ori and the Will of the Wisps)', 'Ori and the Will of the Wisps', 1, 29.99, 1, ''],
  ['Cuphead', 'Cuphead', 'Cuphead', 1, 19.99, 1, ''],
  ['Hades II', '黑帝斯 II (Hades II)', 'HADES II', 1, 29.99, 1, ''],
  ['Hollow Knight: Silksong', 'Hollow Knight: Silksong', 'Hollow Knight: Silksong', 1, 19.99, 1, ''],
  ['Suika Game', '西瓜遊戲 (Suika Game)', 'スイカゲーム', 1, 2.99, 1, ''],
  ['Taiko no Tatsujin: Rhythm Festival', '太鼓之達人 咚咚雷音祭', '太鼓の達人 ドンダフルフェスティバル', 1, 49.99, 1, ''],
  ['STORY OF SEASONS: A Wonderful Life', '牧場物語 Welcome！美麗人生', '牧場物語 Welcome！ワンダフルライフ', 1, 49.99, 1, ''],
  ['Atelier Ryza: Ever Darkness & the Secret Hideout', '萊莎的鍊金工房 ～常闇女王與秘密藏身處～', 'ライザのアトリエ ～常闇の女王と秘密の隠れ家～', 1, 39.99, 1, ''],
  ['Little Nightmares II', 'Little Nightmares II', 'リトルナイトメア2', 1, 29.99, 1, ''],
  ['Unpacking', 'Unpacking', 'Unpacking', 1, 19.99, 1, 'X'],
  ['A Short Hike', 'A Short Hike', 'A Short Hike', 1, 7.99, 0, 'X'],
  ['Terraria', 'Terraria', 'テラリア', 1, 29.99, 1, ''],
  ['Slay the Spire', 'Slay the Spire', 'Slay the Spire', 1, 24.99, 1, ''],
  ['', '', '桃太郎電鉄２ ～あなたの町も きっとある～ 東日本編＋西日本編', 2, 69.99, 0, 'J'],
  ['', '', 'SUNSOFT is Back! レトロゲームセレクション2', 1, 34.99, 0, 'J'],
  ['', '只在港台上架的舊遊戲', '', 1, 19.99, 1, 'HG'],
  ['Such a Guy', '有這麼一個傢伙', 'とあるヤツがいた', 1, 3.99, 0, 'I'],
];

// 各國定價相對美金的倍率（概略）與尾數規則
const PRICE = {
  US: [1, 'c99'], CA: [1.33, 'c99'], MX: [20, 'int'], BR: [5, 'c90'], AR: [1150, 'r100'], CL: [850, 'r10'], CO: [3600, 'r100'], PE: [3.6, 'c90'],
  GB: [0.83, 'c99'], DE: [1, 'c99'], PL: [4.2, 'c99'], CZ: [25, 'int'], SE: [10.5, 'int'], NO: [10.5, 'int'], DK: [7.5, 'int'], CH: [1.05, 'c90'], ZA: [15, 'int'], AU: [1.5, 'c95'], NZ: [1.65, 'c99'],
  JP: [118, 'r10'], HK: [5.6, 'int'], TW: [22.5, 'int'],
};
function roundPrice(v, rule) {
  if (rule === 'c99') return Math.max(0.99, Math.floor(v) + 0.99 - (v % 1 < 0.5 && v > 5 ? 1 : 0));
  if (rule === 'c95') return Math.floor(v) + 0.95;
  if (rule === 'c90') return Math.floor(v) + 0.9;
  if (rule === 'r10') return Math.round(v / 10) * 10;
  if (rule === 'r100') return Math.round(v / 100) * 100;
  return Math.round(v);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DISCOUNTS = [20, 25, 30, 33, 40, 50, 50, 60, 67, 75, 80];
const slugify = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const fakeHash = (n) => {
  const r = rng(n * 7919 + 13);
  let s = '';
  for (let i = 0; i < 64; i++) s += Math.floor(r() * 16).toString(16);
  return s;
};

// 仿照實測到的香港／臺灣官方商品頁（ec.nintendo.com/HK/zh/titles/編號）：欄位位置與寫法照實際頁面，內容是編的。
// o：name、plat(1|2)、hero（主圖網址）、zh（有無中文）、shots（截圖檔名）、videos（YouTube 編號）、handheld、cloud、demo、iap、online、dlc、aid、publisher、tagline、desc
export function hkTitlePage(o) {
  const platName = o.plat === 2 ? 'Nintendo Switch 2' : 'Nintendo Switch';
  const langs = ['日文', '英文', '西班牙文', ...(o.zh ? ['中文 (簡體字)', '中文 (繁體字)'] : [])];
  const codes = ['ja', 'en', 'es', ...(o.zh ? ['zh', 'zh'] : [])];
  const size = o.plat === 2 ? 'Nintendo Switch 2 66.1GB' : 'Nintendo Switch 2 9.9GB / Nintendo Switch 9.8GB';
  const shots = o.shots || [];
  const big = (hsh) => `https://img-eshop.cdn.nintendo.net/i/${hsh}.jpg?w=1000`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'VideoGame', gamePlatform: platName, image: o.hero, name: o.name, author: o.publisher || 'Nintendo',
    description: o.desc || `${o.name}的官方介紹第一句。\n這裡是第二句，說明遊戲的玩法與特色，讓介紹文字夠長。\n\n■第三段：更多說明文字，用來確認程式只會留下開頭的一小段，其餘的要到官方頁面才看得到。\n第四段繼續補充各種模式、角色與收集要素的說明，把篇幅拉長到超過擷取的長度。這一句是多出來的部分，不應該出現在資料檔裡。`,
    genre: o.party ? '動作 / 派對' : '動作 / 冒險', inLanguage: codes, contentRating: 'HK NONE',
    offers: { '@type': 'Offer', price: '329', priceCurrency: 'HKD', availabilityStarts: '2024-03-01' }, fileSize: size, datePublished: '2024-03-01',
  };
  // 香港列為第 II 類（18 歲以上）的遊戲：伺服器給的頁面主體是空的（瀏覽器上會先問年齡），
  // 只有結構化資料與頁面資料；截圖網址在資料裡是不帶尺寸的寫法
  if (o.adult) {
    ld.contentRating = 'HK ClassⅡ';
    const data = {
      nsUid: 1, ratingInfo: { ratingSystem: { id: 214, __typename: 'RatingSystem', name: 'HK' }, rating: { id: 2, __typename: 'Rating', age: 18 } },
      screenshotUrls: shots.map((x) => `https://img-eshop.cdn.nintendo.net/i/${x}.jpg`),
      languages: langs.map((name, i) => ({ name, __typename: 'ApplicationItemLanguage', isoCode: codes[i] })),
      applications: [{ id: o.aid || '010071f0143ea000', __typename: 'Application' }],
    };
    return `<!DOCTYPE html><html lang="zh"><head><meta charSet="utf-8"/><link rel="preload" as="image" href="${o.hero}"/>` +
      `<title>${esc(o.name)}｜下載版軟體｜任天堂</title><meta name="description" content="${esc(o.tagline || o.name + '的一句話簡介')}"/><meta name="search.name" content="${esc(o.name)}"/><meta name="search.platform" content="${o.plat === 2 ? 'BEE' : 'HAC'}"/><meta name="search.publisher" content="${esc(o.publisher || 'Nintendo')}"/><meta name="search.thumbnail" content="${o.hero}"/><meta property="og:image" content="${o.hero}"/></head>` +
      `<body><main></main><script type="application/ld+json">${JSON.stringify(ld)}</script>` +
      `<script>self.__next_f.push([1,${JSON.stringify(JSON.stringify(data))}])</script></body></html>`;
  }
  const svg = (label) => (label ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 34" fill="#3c3c3c" class="w-14 h-[34px]" aria-label="${label}"><path d="M0 4h32"></path></svg>` : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 34" fill="rgba(60, 60, 60, 0.2)" class="w-14 h-[34px]" aria-hidden="true"><path d="M0 4h32"></path></svg>');
  const row = (k, v) => `<div class="flex px-2 text-sm border-b"><div class="box-border w-1/2 pr-4 text-left opacity-70">${k}</div><div class="w-1/2 flex-1 text-left">${v}</div></div>`;
  const people = (k, v) => `<div class="flex px-2 text-sm"><div class="box-border w-1/2 pr-4 text-left opacity-70">${k}</div><div class="w-1/2 flex-1 text-left"><div class="flex items-center gap-x-1"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M8 8"></path></svg><span class="text-xs">×</span><span>${v}</span></div></div></div>`;
  return `<!DOCTYPE html><html lang="zh"><head><meta charSet="utf-8"/>` +
    `<link rel="preload" as="image" href="${o.hero}"/>${shots.map((x) => `<link rel="preload" as="image" href="${big(x)}"/>`).join('')}<link rel="preload" as="image" href="${o.hero}?w=1000"/>` +
    (o.videos || []).map((v) => `<link rel="preload" as="image" href="https://i.ytimg.com/vi/${v}/maxresdefault.jpg"/>`).join('') +
    `<title>${esc(o.name)}｜下載版軟體｜任天堂</title><meta name="description" content="${esc(o.tagline || o.name + '的一句話簡介')}"/><meta name="search.name" content="${esc(o.name)}"/><meta name="search.platform" content="${o.plat === 2 ? 'BEE' : 'HAC'}"/><meta name="search.publisher" content="${esc(o.publisher || 'Nintendo')}"/><meta name="search.thumbnail" content="${o.hero}"/><meta property="og:image" content="${o.hero}"/></head>` +
    `<body><main><h1>${esc(o.name)}</h1><section><h2 class="mb-2 text-xl font-bold">${esc(o.tagline || o.name + '的一句話簡介')}</h2><div role="region" aria-label="Product description"><p class="whitespace-pre-wrap">${esc(ld.description)}</p></div><p class="text-sub">※說明文為廠商提供。</p></section>` +
    `<div class="flex flex-col gap-6"><div class="grid gap-4"><div class="flex bg-info p-2"><p>需要空間</p><div class="table"><div class="table-row"><div class="table-cell">Nintendo Switch 2</div><div class="table-cell">9.9<span class="ml-1">GB</span></div></div></div></div>` +
    `<dl class="w-full"><div class="flex"><div class="box-border pr-4 text-left opacity-70">遊玩模式</div><div class="flex flex-1 items-center">${svg('TV模式')}${svg('桌上模式')}${svg(o.handheld === false ? '' : '手提模式')}</div></div>` +
    `<div class="flex flex-col gap-y-2">${people('遊玩人數', '1 ～ 4')}${o.online ? people('鄰近主機通訊遊玩人數', '2') + people('網路通訊遊玩人數', '2 ～ 8') : ''}</div>` +
    row('出借給家庭成員', '對應') + row('保管儲存資料', `<div class="flex flex-col gap-y-2"><span>${o.cloud === false ? '未對應' : '對應'}</span></div>`) + row('平台', platName) + row('廠商', esc(o.publisher || 'Nintendo')) + row('類型', '動作 / 冒險') +
    row('對應語言', `<ul>${langs.map((x, i) => `<li class="inline">${x}${i < langs.length - 1 ? '<span aria-hidden="true">, </span>' : ''}</li>`).join('')}</ul>`) + `</dl></div>` +
    `<p>若要使用保管儲存資料服務，必須加入Nintendo Switch Online（付費）。</p><div role="region" aria-label="Attention"><div class="space-y-1"><div class="text-default">關於對應功能</div><p>此遊戲支援以下功能。 - amiibo - 觸控螢幕</p></div><div class="space-y-1"><div class="text-default">關於對應控制器</div><p>分享遊玩時，每1位玩家需要1個Joy-Con。</p></div></div>` +
    (o.dlc ? `<section><h2>新增內容</h2><p>共${o.dlc}件</p><a>查看一覽</a></section>` : '') + `</div></main>` +
    `<script type="application/ld+json">${JSON.stringify(ld)}</script>` +
    `<script>self.__next_f.push([1,"{\\"nsUid\\":1,\\"isInAppPurchase\\":${o.iap ? 'true' : 'false'},\\"demoItems\\":[${o.demo ? '{\\"nsUid\\":70030000016586,\\"formalName\\":\\"體驗版\\"}' : ''}],\\"applications\\":[{\\"id\\":\\"${o.aid || '010071f0143ea000'}\\",\\"__typename\\":\\"Application\\"}],\\"aocImage\\":\\"https://img-eshop.cdn.nintendo.net/i/${'d'.repeat(64)}.jpg\\"}"])</script></body></html>`;
}

// 仿照實測到的日本 My Nintendo Store 商品頁（store-jp.nintendo.com/item/software/D編號）：沒有結構化資料，名稱在 og:title，規格在表格裡。
// o：name、id（商品編號）、plat、zh、hero、shots（[[資料夾, 檔名], …]）、handheld、cloud、online、publisher、aid（識別碼）
export function jpItemPage(o) {
  // CERO Z（18 歲以上）：伺服器給的頁面沒有規格表也沒有畫面，只在資料裡標示要先確認年齡
  if (o.adult) {
    return `<!DOCTYPE html><html lang="ja"><head><meta data-react-helmet="true" property="og:title" content="${esc(o.name)}"/><meta data-react-helmet="true" property="og:image" content="${o.hero}"/><title>${esc(o.name)} | My Nintendo Store</title></head><body><div id="app"></div>` +
      `<script id="mobify-data" type="application/json">{"c_applicationId":"${o.aid || ''}","c_rating":"Z","c_ratingId":5,"c_ratingSystem":"CERO","c_original_needsAgeGate":true}</script></body></html>`;
  }
  const row = (k, v) => `<tr class="w-full border-store-lightgray text-md text-store-black border-b-2"><th class="w-[110px] py-[10px] text-left text-sm font-bold" scope="row">${k}</th><td class="py-[10px] pl-[28px] md:pl-24">${v}</td></tr>`;
  const mode = (label) => `<li class="flex items-center"><svg xmlns="http://www.w3.org/2000/svg" width="44" height="20" viewBox="0 0 44 20" fill="none" aria-label="${label}"><path d="M0 0h4"></path></svg></li>`;
  const langs = ['日本語', '英語', 'フランス語', ...(o.zh ? ['中国語 (簡体字)', '中国語 (繁体字)'] : [])].join(', ');
  const shot = ([dw, hsh], i) => `<li data-testid="ProductDetail_ScreenShotBlock_ScreenShot_${i}"><button type="button"><img src="https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/${dw}/products/D${o.id}/screenShot/${hsh}.jpg?sw=1368&amp;strip=false" alt=""/></button></li>`;
  return `<!DOCTYPE html><html lang="ja"><head><meta data-react-helmet="true" property="og:title" content="${esc(o.name)}"/><meta data-react-helmet="true" property="og:image" content="${o.hero}"/><title>${esc(o.name)} | My Nintendo Store</title></head><body>` +
    `<div class="mt-16"><div>${esc(o.name)}の紹介文。<br>二行目の説明。</div></div><div class="mt-16"><p class="text-store-gray1 text-md">※メーカーによる説明です。</p></div>` +
    `<div class="mt-36" data-testid="ProductDetail_ScreenShotListBlock"><ul class="flex flex-col">${(o.shots || []).map(shot).join('')}</ul></div>` +
    `<table class="w-full"><tbody>` +
    row('プレイモード', `<ul class="flex gap-8">${mode('TVモード対応')}${mode('テーブルモード対応')}${mode(o.handheld === false ? '携帯モード非対応' : '携帯モード対応')}</ul>`) +
    row('プレイ人数', '1〜4人') + (o.online ? row('ローカル通信', '2〜8人') + row('インターネット通信', '2〜24人') : '') +
    row('ファミリーへの貸し出し', '<svg aria-labelledby="x-aria" role="img"><title id="x-aria">Loading...</title></svg>') +
    row('セーブデータ<br class="md:hidden"/>お預かり', o.cloud === false ? '非対応<p class="text-sm">セーブデータはありません</p>' : '対応') +
    row('<span>対象本体</span>', o.plat === 2 ? 'Nintendo Switch 2' : 'Nintendo Switch') + row('メーカー', esc(o.publisher || '任天堂')) +
    row('対応言語', `<p class="flex flex-col gap-[4px]">${langs}</p><p class="text-sm text-store-gray1">Nintendo Switch 2（日本語・国内専用）では日本語でのみ遊べます。</p>`) +
    `</tbody></table><div class="mb-16"><p class="mb-8 font-bold">対応機能について</p><p class="whitespace-pre-line">本ソフトは以下の機能に対応しています。 - amiibo - サラウンド（リニアPCM）</p></div>` +
    `<script id="mobify-data" type="application/json">{"__CONFIG__":{"app":{}},"c_applicationId":"${o.aid || ''}","imgs":["https:\\u002F\\u002Fstore-jp.nintendo.com\\u002Fon\\u002Fdemandware.static\\u002F-\\u002Fx.jpg"]}</script></body></html>`;
}

const FAM_OF = Object.fromEntries(COUNTRIES.map((c) => [c.cc, c.fam]));
const START = { eu: 100, us: 5000, hk: 9000, jp: 12000 };
const STEP = { eu: 13, us: 11, hk: 7, jp: 9 };

// opts：now（模擬的現在時間）、saleSeed（換一個數字就換一批特價）、deeper（特價再打幾折，用來測史低）、
//       saleStart（每一筆特價都從這個時間開始；不給的話每款各自從幾天前開始）、
//       block（要模擬連不上的網站清單）、priceFailRate（價格介面失敗比例）、priceBlockAfter（價格介面查幾次之後開始回 403）、
//       ghosts（美國商店多幾款有價格、卻沒有商品頁的）、hold（最後幾款特價中的美區遊戲還沒上架）、
//       free（美國暢銷榜最前面幾款改成免費遊戲：各地區原價 0、沒有特價）
// sample：產生預覽用的範例資料時開。測試時會隨意挑一些遊戲標成 18 歲以上或派對，範例資料則不標 18 歲以上、派對只標真的像派對的
const PARTY_NAME = /派對|Party|Sports|Overcooked|WarioWare|1-2-Switch|Bomberman|桃太郎|Among Us|Fall Guys|Kart|Taiko|太鼓|Just Dance/i;
export function createWorld({ now = new Date(), saleSeed = 1, deeper = 0, saleStart = null, block = [], priceFailRate = 0, priceBlockAfter = 0, ghosts = 0, hold = 0, free = 0, sample = false } = {}) {
  const nowSec = Math.floor(now.getTime() / 1000);
  const isParty = (g, rest) => (sample ? PARTY_NAME.test(`${g.en} ${g.zh}`) : g.i % 5 === rest);
  const games = GAMES.map((g, i) => {
    const [en, zh, ja, plat, usd, zhOk, flags] = g;
    const jpOnly = flags.includes('J');
    const hkOnly = flags.includes('H');
    const ids = {};
    if (hkOnly) ids.hk = START.hk + i * STEP.hk;
    else {
      if (!jpOnly) for (const f of ['eu', 'us', 'hk']) ids[f] = START[f] + i * STEP[f];
      ids.jp = START.jp + i * STEP.jp;
    }
    const sale = {};
    for (const f of ['eu', 'us', 'hk', 'jp', 'tw']) {
      const r = rng(i * 101 + f.charCodeAt(0) * 17 + f.charCodeAt(1) + saleSeed * 1009);
      if (r() < 0.58) {
        const pct = Math.min(90, DISCOUNTS[Math.floor(r() * DISCOUNTS.length)] + deeper);
        const start = nowSec - Math.floor(1 + r() * 9) * 86400;
        sale[f] = { pct, start: saleStart ? Math.floor(saleStart.getTime() / 1000) : start, end: nowSec + Math.floor(1 + r() * 14) * 86400 + 3600 * 7 };
      }
    }
    if (hkOnly) {
      for (const f of ['eu', 'us', 'jp']) delete sale[f];
      sale.hk = sale.hk || { pct: Math.min(90, 50 + deeper), start: saleStart ? Math.floor(saleStart.getTime() / 1000) : nowSec - 2 * 86400, end: nowSec + 5 * 86400 + 3600 * 7 };
      sale.tw = sale.tw || sale.hk;
    }
    return { i, en, zh, ja, plat, usd, zhOk, tw: !jpOnly && !flags.includes('X'), jpOnly, hkOnly, gone: flags.includes('G'), byId: flags.includes('I'), ids, sale, hash: fakeHash(i + 1) };
  });
  for (const g of games.filter((x) => x.ids.us !== undefined).reverse().slice(0, free)) Object.assign(g, { free: true, sale: {} });
  const byFamOff = { eu: new Map(), us: new Map(), hk: new Map(), jp: new Map() };
  for (const g of games) for (const f of Object.keys(g.ids)) byFamOff[f].set(g.ids[f], g);
  if (hold) for (const [o] of [...byFamOff.us].filter(([, g]) => g.sale.us).slice(-hold)) byFamOff.us.delete(o);
  for (let k = 0; k < ghosts; k++) byFamOff.us.set(START.us + 5 + k * STEP.us, { ghost: true, usd: 9.99, sale: { us: { pct: 50, start: nowSec - 86400, end: nowSec + 5 * 86400 } } });

  function priceEntry(cc, off) {
    const fam = FAM_OF[cc];
    const g = byFamOff[fam].get(off);
    if (!g || (cc === 'TW' && !g.tw)) return { title_id: BASE + off, sales_status: 'not_found' };
    const [mul, rule] = PRICE[cc];
    const reg = g.free ? 0 : roundPrice(g.usd * mul, rule); // 免費遊戲：官方價格資料的原價就是 0
    const cur = COUNTRIES.find((c) => c.cc === cc).cur;
    const e = { title_id: BASE + off, sales_status: 'onsale', regular_price: { amount: `${cur} ${reg}`, currency: cur, raw_value: String(reg) } };
    const s = cc === 'TW' ? g.sale.tw : g.sale[fam];
    if (s) {
      const raw = reg * (1 - s.pct / 100);
      const v = rule.startsWith('c') ? Math.round(raw * 100) / 100 : roundPrice(raw, rule);
      e.discount_price = { amount: `${cur} ${v}`, currency: cur, raw_value: String(v), start_datetime: new Date(s.start * 1000).toISOString().replace('.000', ''), end_datetime: new Date(s.end * 1000).toISOString().replace('.000', '') };
    }
    return e;
  }

  const euDocs = games.filter((g) => g.ids.eu !== undefined).map((g) => ({
    fs_id: String(1000 + g.i),
    title: g.en,
    nsuid_txt: [String(BASE + g.ids.eu)],
    product_code_txt: [(g.plat === 2 ? 'BEEP' : 'HACP') + 'A' + (g.i + 100).toString(36).toUpperCase().padStart(3, '0') + 'A'],
    playable_on_txt: [g.plat === 2 ? 'BEE' : 'HAC'],
    language_availability: ['japanese, english, spanish, french, german, italian' + (g.zhOk ? ', korean, chinese' : '')],
    image_url_sq_s: `https://www.nintendo.com/eu/media/images/11_square_images/games_18/sample/SQ_${slugify(g.en)}_image500w.jpg`,
    url: `/en-gb/Games/Nintendo-Switch-games/${slugify(g.en)}-${1000 + g.i}.html`,
    dates_released_dts: ['2024-01-01T00:00:00Z'],
    publisher: 'Nintendo', developer: g.i % 2 ? 'Sample Studio' : 'Nintendo', pretty_game_categories_txt: isParty(g, 1) ? ['Action', 'Party'] : ['Action', 'Adventure'], players_to: 4,
    pretty_agerating_s: 'PEGI 12', datasize_readable_txt: ['13.5 GB'], play_mode_tv_mode_b: true, play_mode_tabletop_mode_b: true, play_mode_handheld_mode_b: true,
    cloud_saves_b: true, demo_availability: false, amiibo_b: g.i % 2 === 0, excerpt: `Official short description of ${g.en}. `, application_id_s: '0100' + (g.i + 1).toString(16).padStart(8, '0') + 'a000',
  }));

  const hkOnSale = games.filter((g) => g.ids.hk !== undefined && (g.sale.hk || g.sale.tw));
  const jpOnSale = games.filter((g) => g.sale.jp);
  const hkImg = (g) => `https://store.nintendo.com.hk/media/catalog/product/cache/55351146f864384e20b16a2043f3a323/${g.hash[0]}/${g.hash[1]}/${g.hash}_1791332897.jpg`;
  const jpImg = (g, kind) => `https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/dw0e010394/products/D${BASE + g.ids.jp}/${kind}/${g.jpOnly || g.byId ? fakeHash(900 + g.i) : g.hash}.jpg`;

  function hkListHtml(list, page, per = 12) {
    const maxPage = Math.max(1, Math.ceil(list.length / per));
    const p = Math.min(page, maxPage); // 超過最後一頁時，真的商店會再給一次最後一頁
    const items = list.slice((p - 1) * per, p * per).map((g) => `
<li class="item product product-item"><div class="product-item-info"><a href="https://ec.nintendo.com/HK/zh/titles/${BASE + g.ids.hk}" class="product photo product-item-photo"><img class="product-image-photo" src="${hkImg(g)}?width=300" alt="${esc(g.zh)}"/></a>
<div class="product details product-item-details"><div class="category-product-item-top"><div class="category-product-item-released"> 發售日期：26.12.24</div><span class="label_platform${g.plat === 2 ? ' label_platform--switch2' : ''}"></span></div>
<strong class="product-item-name"> <a title="${esc(g.zh)}" href="https://ec.nintendo.com/HK/zh/titles/${BASE + g.ids.hk}" target="_blank" class="product-item-link"> ${esc(g.zh)} </a> </strong>
<div class="price-box price-final_price" data-role="priceBox" data-product-id="${30000 + g.i}"><span class="special-price"><span class="price">HKD 77</span></span><span class="old-price"><span class="price">HKD 140</span></span></div></div></div></li>`).join('');
    return `<!DOCTYPE html><html><head><title>減價</title></head><body><ol class="products list items product-items">${items}</ol><p class="toolbar-amount">件數 ${list.length}</p></body></html>`;
  }
  function jpListHtml(page, saleOnly) {
    const per = 18;
    const list = saleOnly ? jpOnSale : games.filter((g) => g.ids.jp !== undefined);
    const totalPages = Math.max(1, Math.ceil(list.length / per));
    const slice = list.slice((page - 1) * per, page * per);
    const data = {
      __CONFIG__: {},
      __PRELOADED_STATE__: { __reactQuery: { mutations: [], queries: [
        { queryKey: ['searchTagList'], state: { data: { tagList: [] } } },
        { queryKey: ['productSearch', { isSale: 'true', page }], state: { data: {
          pagingInfo: { totalPages, currentPage: page }, isSoftware: true,
          resultProducts: slice.map((g) => ({ id: String(BASE + g.ids.jp), name: g.ja, imageUrl: { heroBanner: jpImg(g, 'heroBanner'), squareHeroBanner: jpImg(g, 'squareHeroBanner') }, productType: 'master', isSale: true, salePrice: 1000, saleLabel: '20%OFF', productClassCode: g.plat === 2 ? 'BEE' : 'HAC', manufacturerName: 'サンプル', softType: 'TITLE', variationMasterId: 'D' + (BASE + g.ids.jp) })),
        } } },
      ] } },
    };
    return `<!DOCTYPE html><html><head><title>セール中ソフト | Nintendo Store</title></head><body><div id="app"></div><script id="mobify-data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script></body></html>`;
  }

  // 香港／臺灣共用編號的官方商品頁與香港官網軟體頁（依實際頁面的結構）
  // 只在日本賣的特價遊戲裡，最後一款當作 CERO Z
  const jpOnlySale = games.filter((g) => g.jpOnly && g.sale.jp);
  const adultJp = !sample && jpOnlySale.length > 1 ? jpOnlySale[jpOnlySale.length - 1] : null;
  const hkGames = games.filter((g) => g.ids.hk !== undefined);
  const eshopImg = (g) => `https://img-eshop.cdn.nintendo.net/i/${g.hash}.jpg`;
  const appId = (g) => '0100' + (g.i + 1).toString(16).padStart(8, '0') + 'a000';
  const hkTitleHtml = (g) =>
    hkTitlePage({
      name: g.zh, plat: g.plat, hero: eshopImg(g), zh: !!g.zhOk, aid: appId(g),
      shots: [1, 2, 3].map((k) => fakeHash(5000 + g.i * 3 + k)), videos: g.i % 2 === 0 ? ['v' + String(g.i).padStart(10, '0')] : [],
      handheld: g.i % 4 !== 1, cloud: g.i % 3 !== 1, demo: g.i % 5 === 0, online: g.i % 2 === 1, dlc: g.i % 6 === 0 ? 3 : 0,
      party: isParty(g, 2),
      adult: !sample && g.i % 7 === 3, // 每七款有一款是香港列為 18 歲以上、要先確認年齡的頁面
    });
  const hkUnitHtml = (g) => `<div class="ncmn-grid__col"><div class="ncmn-softUnit ncmn-softUnit--list"><a href="https://ec.nintendo.com/HK/zh/titles/${BASE + g.ids.hk}" class="ncmn-u-linkbox"><div class="ncmn-softUnit__thumb"><div class="ncmn-thumb" style="background-image:url(https://images.ctfassets.net/o5v89n4kg6h4/${BASE + g.ids.hk}ff/f266/${g.hash}.jpg?w=400&amp;fm=webp)"></div></div><div class="ncmn-softUnit__main"><div class="ncmn-softUnit__name">${esc(g.zh)}</div></div><div class="ncmn-softUnit__status"><div class="ncmn-softUnit__sub"><div class="ncmn-softUnit__hardware">${g.plat === 2 ? 'Nintendo Switch 2' : 'Nintendo Switch'}</div><div class="ncmn-softUnit__release">2026.12.24</div></div>${g.zhOk ? '<div class="ncmn-softUnit__icon"><div class="ncmn-softUnit__language"><img src="/hk/assets/img/support_cn_tc.svg" alt="對應中文"/></div></div>' : ''}</div></a></div></div>`;

  const calls = {};
  const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
  const html = (s, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
  let priceCalls = 0;

  async function fetchImpl(url) {
    const u = new URL(url);
    calls[u.host] = (calls[u.host] || 0) + 1;
    if (block.includes(u.host)) return html('<html><body>Access Denied</body></html>', 403);

    if (u.host === 'api.ec.nintendo.com') {
      priceCalls++;
      if (priceFailRate && (priceCalls * 7919) % 100 < priceFailRate * 100) return json({ error: 'busy' }, 503);
      if (priceBlockAfter && priceCalls > priceBlockAfter) return html('<html><body>Access Denied</body></html>', 403);
      const cc = u.searchParams.get('country');
      if (!PRICE[cc]) return json({ error: { code: 'not_found' } }, 404);
      const ids = u.searchParams.get('ids').split(',').map(Number);
      return json({ personalized: false, country: cc, prices: ids.map((id) => priceEntry(cc, id - BASE)) });
    }
    if (u.host === 'searching.nintendo-europe.com') {
      const start = Number(u.searchParams.get('start') || 0);
      const rows = Number(u.searchParams.get('rows') || 10);
      return json({ responseHeader: { status: 0 }, response: { numFound: euDocs.length, start, docs: euDocs.slice(start, start + rows) } });
    }
    if (u.host === 'store.nintendo.com.hk') {
      const page = Number(u.searchParams.get('p') || 1);
      if (u.pathname === '/digital-games/current-offers') return html(hkListHtml(hkOnSale, page));
      if (u.pathname === '/digital-games/recent-releases') return html(hkListHtml(games.filter((g) => g.ids.hk !== undefined).slice(0, 20), page));
      if (u.pathname === '/digital-games/charts') return html(hkListHtml(games.filter((g) => g.ids.hk !== undefined).slice(10, 30), page));
      if (u.pathname === '/download-code') return html(hkListHtml(games.filter((g) => g.ids.hk !== undefined), page, 48));
      const m = u.pathname.match(/^\/(7001\d{10})$/);
      const g = m && byFamOff.hk.get(Number(m[1]) - BASE);
      if (g) return html(`<html><head><title>${esc(g.zh)} | My Nintendo Store</title><meta property="og:title" content="${esc(g.zh)}"/><meta property="og:image" content="${hkImg(g)}"/></head><body><dl><dt>對應語言</dt><dd>日文, 英文${g.zhOk ? ', 繁體中文, 簡體中文' : ''}</dd></dl></body></html>`);
      return html('not found', 404);
    }
    if (u.host === 'store-jp.nintendo.com') {
      if (u.pathname === '/list/software/') return html(jpListHtml(Number(u.searchParams.get('page') || 1), u.searchParams.get('isSale') === 'true'));
      const m = u.pathname.match(/^\/item\/software\/D(7001\d{10})$/);
      const g = m && byFamOff.jp.get(Number(m[1]) - BASE);
      if (g) {
        return html(jpItemPage({
          name: g.ja, id: BASE + g.ids.jp, plat: g.plat, zh: !!g.zhOk, hero: jpImg(g, 'heroBanner').replace('/dw/image/v2/BFGJ_PRD', ''),
          shots: [1, 2].map((k) => ['dw' + fakeHash(7000 + g.i * 2 + k).slice(0, 8), fakeHash(8000 + g.i * 2 + k)]), handheld: g.i % 4 !== 2, cloud: g.i % 3 !== 2, online: g.i % 2 === 0,
          adult: g === adultJp, aid: appId(g),
        }));
      }
      return html('not found', 404);
    }
    if (u.host === 'ec.nintendo.com') {
      const hk = u.pathname.match(/^\/HK\/zh\/titles\/(7001\d{10})$/);
      if (hk) {
        const g = byFamOff.hk.get(Number(hk[1]) - BASE);
        if (!g || g.gone) return html('<html><head><title>找不到指定的頁面。｜任天堂</title></head><body></body></html>', 404);
        return html(hkTitleHtml(g));
      }
      const m = u.pathname.match(/^\/US\/en\/titles\/(7001\d{10})$/);
      const g = m && byFamOff.us.get(Number(m[1]) - BASE);
      if (!g) return html('not found', 404);
      if (g.ghost) return new Response(null, { status: 302, headers: { location: `https://www.nintendo.com/us/titles/${m[1]}/` } });
      return new Response(null, { status: 302, headers: { location: `https://www.nintendo.com/us/store/products/${slugify(g.en)}-switch${g.plat === 2 ? '-2' : ''}/` } });
    }
    if (u.host === 'www.nintendo.com') {
      // 沒有商品頁的會轉好幾次，最後到「所有遊戲」的總頁面（照 2026-12-26 實際看到的）
      if (/^\/us\/titles\//.test(u.pathname)) return new Response(null, { status: 302, headers: { location: '/us/store/' + u.pathname.slice(4) } });
      if (/^\/us\/store\/titles\//.test(u.pathname)) return new Response(null, { status: 302, headers: { location: '/store/games/' } });
      if (u.pathname === '/store/games/') return new Response(null, { status: 302, headers: { location: '/us/store/games/' } });
      // 美國商店的暢銷榜（照 2026-12-27 實際看到的）：照名次排，夾著沒有編號的實體商品
      if (u.pathname === '/us/store/games/best-sellers/') {
        const list = games.filter((g) => g.ids.us !== undefined).reverse().slice(0, 30).map((g) => ({ __typename: 'Product', name: g.en, nsuid: String(BASE + g.ids.us), urlKey: slugify(g.en) }));
        list.splice(1, 0, { __typename: 'Product', name: '實體商品', nsuid: null, urlKey: 'x' });
        return html(`<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { content: { merchandisedGrid: list } } } } })}</script></body></html>`);
      }
      if (u.pathname === '/hk/software/switch') return html(`<html><body><div class="ncmn-grid">${hkGames.slice(0, 6).map(hkUnitHtml).join('')}</div></body></html>`);
      if (/^\/(tw|hk)\/data\/json\/switch_software\.json$/.test(u.pathname)) return json(hkGames.slice(4, 12).concat(hkGames.filter((g) => g.hkOnly)).map((g) => ({ release_date: '2022.6.24', title: g.zh, media: 'eshop', lang: g.zhOk ? 'CN' : 'JP', thumb_img: `${BASE + g.ids.hk}.jpeg`, link: `https://store.nintendo.com.hk/${BASE + g.ids.hk}`, platform: 'Nintendo Switch' })).concat([{ title: '只有盒裝版', media: 'package', lang: 'CN', link: '/switch/x/store/' }]));
      const m = u.pathname.match(/^\/us\/store\/products\/([a-z0-9-]+)\/$/);
      const g = m && games.find((x) => x.en && `${slugify(x.en)}-switch${x.plat === 2 ? '-2' : ''}` === m[1]);
      if (!g) return html('not found', 404);
      const ld = { '@context': 'https://schema.org/', '@graph': [{ '@type': ['VideoGame', 'Product'], name: g.en, image: `https://assets.nintendo.com/image/upload/q_auto/f_auto/store/software/switch/${BASE + g.ids.us}/${g.hash}` }] };
      return html(`<html><head><meta property="og:title" content="${esc(g.en)} for Nintendo Switch${g.plat === 2 ? ' 2' : ''} - Nintendo Official Site"/><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`);
    }
    if (/currency-api|jsdelivr|er-api/.test(u.host)) {
      // 1 新台幣 = 多少外幣（範例匯率）
      return json({ date: '2026-12-24', twd: { twd: 1, usd: 0.0307, cad: 0.0431, mxn: 0.566, brl: 0.172, ars: 38.4, clp: 28.6, cop: 121.5, pen: 0.1105, gbp: 0.0238, eur: 0.0276, pln: 0.1172, czk: 0.682, sek: 0.302, nok: 0.317, dkk: 0.206, chf: 0.0257, zar: 0.531, aud: 0.0464, nzd: 0.0528, jpy: 4.71, hkd: 0.2392 } });
    }
    return html('unexpected ' + url, 404);
  }

  return { fetchImpl, games, calls, byFamOff, adultJp };
}
