// 設定檔：地區清單、各資料來源網址、抓取上限。
// 想增減地區，改 COUNTRIES 即可（cc 是任天堂價格介面用的國家代碼）。

// 任天堂的商品編號（nsuid）都長這樣：7001 0000 0xxxxx。為了省空間，程式裡只存後面的差值（offset）。
export const BASE = 70010000000000;

// fam（家族）＝共用同一組商品編號的地區：
//   eu = 歐洲／澳紐／南非   us = 美洲   jp = 日本   hk = 香港＋台灣
export const COUNTRIES = [
  { cc: 'TW', name: '台灣', cur: 'TWD', fam: 'hk', lang: 'zh' },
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
  // 香港商店清單：減價、新發售、排行榜（一頁 12 款），以及下載序號總表（一頁 48 款，用來多認一些沒特價的遊戲）
  hkLists: [
    (p) => `https://store.nintendo.com.hk/digital-games/current-offers?p=${p}`,
    (p) => `https://store.nintendo.com.hk/digital-games/recent-releases?p=${p}`,
    (p) => `https://store.nintendo.com.hk/digital-games/charts?p=${p}`,
    (p) => `https://store.nintendo.com.hk/download-code?product_list_limit=48&p=${p}`,
  ],
  hkItem: (id) => `https://store.nintendo.com.hk/${id}`,
  usTitle: (id) => `https://ec.nintendo.com/US/en/titles/${id}`,
  usProduct: (slug) => `https://www.nintendo.com/us/store/products/${slug}/`,
  rates: [
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json',
    'https://latest.currency-api.pages.dev/v1/currencies/twd.json',
    'https://open.er-api.com/v6/latest/TWD',
  ],
};

// 每個網站同時連幾條線、每次間隔多久（毫秒）。數字保守一點，避免造成對方負擔。
export const HOST_LIMITS = {
  'api.ec.nintendo.com': { concurrency: 6, gapMs: 60 },
  'searching.nintendo-europe.com': { concurrency: 2, gapMs: 250 },
  'store-jp.nintendo.com': { concurrency: 2, gapMs: 500 },
  'store.nintendo.com.hk': { concurrency: 2, gapMs: 500 },
  'ec.nintendo.com': { concurrency: 4, gapMs: 150 },
  'www.nintendo.com': { concurrency: 2, gapMs: 500 },
};

// 各種上限（都可以用環境變數覆蓋，名稱同 key）
export const LIMITS = {
  SCAN_MAX_OFFSET: 150000,     // 第一次全掃時，商品編號掃到多大
  FRONTIER_BACK: 600,          // 每天往回重掃多少編號（補抓晚上架的）
  FRONTIER_AHEAD: 3000,        // 每天往前多掃多少編號（抓新遊戲）
  FULL_SCAN_DAYS: 7,           // 幾天做一次全掃
  JP_LIST_MAX_PAGES: 420,      // 日本特價清單最多翻幾頁（一頁 18 款）
  JP_LIST_MIN_MISSING: 150,    // 缺名稱的特價遊戲超過這個數才去翻特價清單
  JP_CATALOG_PAGES: 100,       // 日本全部遊戲的清單，每次接著往下翻幾頁（慢慢把沒特價的也認起來）
  HK_LIST_MAX_PAGES: 95,       // 香港清單每個分類最多翻幾頁（一頁 12 款）
  ITEM_LOOKUPS: 120,           // 每區每次最多逐一查幾個商品頁（補漏網之魚）
  US_RESOLVE: 4000,            // 美區每次最多解析幾個商品網址
  US_PAGE_LOOKUPS: 150,        // 美區每次最多讀幾個商品頁（補名稱與圖片）
  HISTORY_MIN_DAYS: 14,        // 追蹤滿幾天後才顯示「史低」標籤
  CMP_SHARDS: 64,              // 跨區比價資料切成幾個檔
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
