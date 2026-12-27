// 設定檔：地區清單、各資料來源網址、抓取上限。
// 想增減地區，改 COUNTRIES 即可（cc 是任天堂價格介面用的國家代碼）。

// 任天堂的商品編號（nsuid）都長這樣：7001 0000 0xxxxx。為了省空間，程式裡只存後面的差值（offset）。
export const BASE = 70010000000000;

// fam（家族）＝共用同一組商品編號的地區：
//   eu = 歐洲／澳紐／南非   us = 美洲   jp = 日本   hk = 香港＋臺灣
export const COUNTRIES = [
  { cc: 'TW', name: '臺灣', cur: 'TWD', fam: 'hk', lang: 'zh' },
  { cc: 'HK', name: '香港', cur: 'HKD', fam: 'hk', lang: 'zh' },
  { cc: 'JP', name: '日本', cur: 'JPY', fam: 'jp', lang: 'ja' },
  { cc: 'US', name: '美國', cur: 'USD', fam: 'us', lang: 'en' },
  { cc: 'CA', name: '加拿大', cur: 'CAD', fam: 'us', lang: 'en' },
  { cc: 'MX', name: '墨西哥', cur: 'MXN', fam: 'us', lang: 'es' },
  { cc: 'BR', name: '巴西', cur: 'BRL', fam: 'us', lang: 'pt' },
  { cc: 'AR', name: '阿根廷', cur: 'ARS', fam: 'us', lang: 'es' },
  { cc: 'CL', name: '智利', cur: 'CLP', fam: 'us', lang: 'es' },
  { cc: 'CO', name: '哥倫比亞', cur: 'COP', fam: 'us', lang: 'es' },
  { cc: 'PE', name: '秘魯', cur: 'PEN', fam: 'us', lang: 'es' },
  { cc: 'GB', name: '英國', cur: 'GBP', fam: 'eu', lang: 'en' },
  { cc: 'DE', name: '歐元區', cur: 'EUR', fam: 'eu', lang: 'de' },
  { cc: 'PL', name: '波蘭', cur: 'PLN', fam: 'eu', lang: 'en' },
  { cc: 'CZ', name: '捷克', cur: 'CZK', fam: 'eu', lang: 'en' },
  { cc: 'SE', name: '瑞典', cur: 'SEK', fam: 'eu', lang: 'en' },
  { cc: 'NO', name: '挪威', cur: 'NOK', fam: 'eu', lang: 'en' },
  { cc: 'DK', name: '丹麥', cur: 'DKK', fam: 'eu', lang: 'en' },
  { cc: 'CH', name: '瑞士', cur: 'CHF', fam: 'eu', lang: 'de' },
  { cc: 'ZA', name: '南非', cur: 'ZAR', fam: 'eu', lang: 'en' },
  { cc: 'AU', name: '澳洲', cur: 'AUD', fam: 'eu', lang: 'en' },
  { cc: 'NZ', name: '紐西蘭', cur: 'NZD', fam: 'eu', lang: 'en' },
];

// 每個家族拿哪一國當「基準」來找出有效的商品編號
export const FAMILY_REF = { eu: 'GB', us: 'US', jp: 'JP', hk: 'HK' };
export const FAMILIES = ['eu', 'us', 'hk', 'jp'];

export const countriesOf = (fam) => COUNTRIES.filter((c) => c.fam === fam).map((c) => c.cc);

export const URLS = {
  price: 'https://api.ec.nintendo.com/v1/price',
  euSolr: 'https://searching.nintendo-europe.com/en/select',
  // 日本商店清單：sale=true 只列特價中的，false 列全部（一頁 18 款）
  jpList: (page, sale) => `https://store-jp.nintendo.com/list/software/?${sale ? 'isSale=true&' : ''}softType=TITLE&srule=most-popular&page=${page}`,
  jpItem: (id) => `https://store-jp.nintendo.com/item/software/D${id}`,
  // （目前沒在用：香港商店對 GitHub 的主機有防機器人檢查，程式不會去連。保留網址與解析程式，供日後在自己電腦上執行時參考。）
  // 香港商店清單：減價、新發售、排行榜（一頁 12 款），以及下載序號總表（一頁 48 款，用來多認一些沒特價的遊戲）
  hkLists: [
    (p) => `https://store.nintendo.com.hk/digital-games/current-offers?p=${p}`,
    (p) => `https://store.nintendo.com.hk/digital-games/recent-releases?p=${p}`,
    (p) => `https://store.nintendo.com.hk/digital-games/charts?p=${p}`,
    (p) => `https://store.nintendo.com.hk/download-code?product_list_limit=48&p=${p}`,
  ],
  hkItem: (id) => `https://store.nintendo.com.hk/${id}`,
  // 香港／臺灣共用編號的官方商品頁、官網軟體頁，以及官網舊版軟體清單（2017–2022 年）
  hkTitle: (id) => `https://ec.nintendo.com/HK/zh/titles/${id}`,
  hkSoftware: 'https://www.nintendo.com/hk/software/switch',
  hkLegacy: ['https://www.nintendo.com/tw/data/json/switch_software.json', 'https://www.nintendo.com/hk/data/json/switch_software.json'],
  usTitle: (id) => `https://ec.nintendo.com/US/en/titles/${id}`,
  usBest: 'https://www.nintendo.com/us/store/games/best-sellers/', // 美國商店的暢銷榜（照名次列 100 款）
  usProduct: (slug) => `https://www.nintendo.com/us/store/products/${slug}/`,
  rates: [
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json',
    'https://latest.currency-api.pages.dev/v1/currencies/twd.json',
    'https://open.er-api.com/v6/latest/TWD',
  ],
};

// 每個網站同時連幾條線、每次間隔多久（毫秒）。數字保守一點，避免造成對方負擔。
export const HOST_LIMITS = {
  'api.ec.nintendo.com': { concurrency: 2, gapMs: 350 }, // 實測：一秒十幾次會被拒絕，所以一秒不到三次
  'searching.nintendo-europe.com': { concurrency: 2, gapMs: 250 },
  'store-jp.nintendo.com': { concurrency: 2, gapMs: 500 },
  'store.nintendo.com.hk': { concurrency: 2, gapMs: 500 },
  'ec.nintendo.com': { concurrency: 3, gapMs: 330 },
  'www.nintendo.com': { concurrency: 2, gapMs: 300 },
};

// 各種上限（都可以用環境變數覆蓋，名稱同 key）
export const LIMITS = {
  SCAN_MAX_OFFSET: 150000,     // 商品編號掃到多大（尾端還有東西時會自動再往後掃）
  FRONTIER_BACK: 600,          // 每次往回重掃多少編號（補抓晚上架的）
  FRONTIER_AHEAD: 3000,        // 每次往前多掃多少編號（抓新遊戲）
  FULL_SCAN_DAYS: 14,          // 全部編號掃完一輪後，隔幾天再從頭掃一輪
  PRICE_MINUTES: 50,           // 每次更新最多花幾分鐘查價格，沒查完的下次接著查
  PRICE_REQUESTS: 12000,       // 每次更新最多送幾個價格查詢
  NAME_MINUTES: 28,            // 每次更新最多花幾分鐘逐一查名稱
  JP_LIST_MAX_PAGES: 420,      // 日本特價清單最多翻幾頁（一頁 18 款）
  JP_LIST_MIN_MISSING: 150,    // 缺名稱的特價遊戲超過這個數才去翻特價清單
  JP_CATALOG_PAGES: 60,        // 日本全部遊戲的清單，每次接著往下翻幾頁（慢慢把沒特價的也認起來）
  RANK_JP_PAGES: 25,           // 關注排行：日本商店的人氣順讀前幾頁（一頁 18 款）
  ITEM_LOOKUPS: 120,           // 日本每次最多逐一查幾個商品頁（補漏網之魚）
  HK_TITLE_LOOKUPS: 2500,      // 香港／臺灣每次最多逐一查幾個官方商品頁
  US_RESOLVE: 3000,            // 美區每次最多解析幾個商品網址
  US_PAGE_LOOKUPS: 1200,       // 美區每次最多讀幾個商品頁（補正式名稱與圖片；對不到歐版的遊戲只有這裡拿得到圖）
  HISTORY_MIN_DAYS: 14,        // 追蹤滿幾天後才顯示「史低」標籤
  CMP_SHARDS: 64,              // 跨區比價資料切成幾個檔
  MAKER_SHARDS: 32,           // 廠商對照（哪家廠商有哪些遊戲）分成幾個檔
  INFO_SHARDS: 256,           // 遊戲詳細資料（語言、資訊、畫面）分成幾個檔，點進遊戲時才讀其中一個
  JP_DETAIL_LOOKUPS: 1500,     // 日本每次最多讀幾個商品頁（規格表、截圖與跨區配對用的識別碼；特價中的、跟別區對不起來的先讀）
};

export function limit(name) {
  const v = process.env[name];
  return v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : LIMITS[name];
}

// 誠實表明身分的 User-Agent：被網站擋下時不偽裝成瀏覽器硬闖，該區就先不提供。
export const USER_AGENT =
  process.env.ESHOP_UA ||
  `Mozilla/5.0 (compatible; eshop-sale-viewer/1.0; personal price viewer${
    process.env.GITHUB_REPOSITORY ? '; +https://github.com/' + process.env.GITHUB_REPOSITORY : ''
  })`;
