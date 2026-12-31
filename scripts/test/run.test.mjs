// 自動測試：node --test scripts/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { makerId, makerShard } from '../lib/makers.mjs';
import { createHttp } from '../lib/http.mjs';
import { run, packImg, unpackImg } from '../fetch.mjs';
import { createWorld, GAMES, hkTitlePage, jpItemPage } from './mockworld.mjs';
import '../../site/tags.js';
import { snippet, langsFromEnglish, langsFromHk, mergeInfo, FEAT, PLAY } from '../lib/info.mjs';
import { BASE } from '../lib/config.mjs';
import { norm, latinTitle, splitEdition, imgHash, buildGroups, shardOf } from '../lib/match.mjs';
import { parseHkListing, parseJpListing, parseJpProduct, parseHkProduct, parseUsProduct, nameFromSlug, slugFromText, parseEuDoc, decodeEntities, parseHkTitlePage, parseHkSoftwarePage, parseHkLegacy } from '../lib/sources.mjs';
import { parsePrices, isSale } from '../lib/price.mjs';

const aliases = JSON.parse(await fs.readFile(new URL('../aliases.json', import.meta.url), 'utf8'));
const fastHttp = (world) => createHttp({ fetchImpl: world.fetchImpl, defaults: { concurrency: 8, gapMs: 0 }, sleep: async () => {}, retries: 2 });
const ENV = { SCAN_MAX_OFFSET: '16000', FRONTIER_AHEAD: '1000', JP_LIST_MIN_MISSING: '5' };
const readJson = async (f) => JSON.parse(await fs.readFile(f, 'utf8'));
async function tmpDirs() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'eshop-'));
  return { root, stateDir: path.join(root, 'state'), outDir: path.join(root, 'data') };
}

test('名稱正規化與拆解', () => {
  assert.equal(norm('The Legend of Zelda™: Breath of the Wild'), 'thelegendofzeldabreathofthewild');
  assert.equal(norm('Pokémon Scarlet'), 'pokemonscarlet');
  assert.equal(norm('マリオカート８ デラックス'), norm('マリオカート8 デラックス'));
  assert.equal(norm('Mario & Luigi'), 'marioandluigi');
  assert.equal(norm('Mario & Luigi', { and: false }), 'marioluigi');
  assert.equal(latinTitle('雙人成行 (It Takes Two)'), 'It Takes Two');
  assert.equal(latinTitle('潛水員戴夫 (DAVE THE DIVER) Nintendo Switch 2 Edition'), 'DAVE THE DIVER Nintendo Switch 2 Edition');
  assert.equal(latinTitle('薩爾達傳說 智慧的再現'), '');
  assert.equal(latinTitle('FIRE EMBLEM 無雙 風花雪月'), '');
  assert.equal(latinTitle('Overcooked! All You Can Eat'), 'Overcooked! All You Can Eat');
  assert.deepEqual(splitEdition('薩爾達傳說 曠野之息 Nintendo Switch 2 Edition'), { base: '薩爾達傳說 曠野之息', ed: true });
  assert.deepEqual(splitEdition('X – Nintendo Switch 2 Edition'), { base: 'X', ed: true });
  assert.equal(imgHash('https://x/y/e9f85d4cd497fb6a93f9ae2a27e239299fa1e751e53a3357bf35c13fa8d0812c_1791332897.jpg'), 'e9f85d4cd497fb6a93f9ae2a27e239299fa1e751e53a3357bf35c13fa8d0812c');
});

test('美區網址反推名稱', () => {
  assert.equal(slugFromText('https://www.nintendo.com/us/store/products/minecraft-switch/'), 'minecraft-switch');
  assert.deepEqual(nameFromSlug('minecraft-switch'), { name: 'Minecraft', plat: 1 });
  assert.deepEqual(nameFromSlug('the-legend-of-zelda-breath-of-the-wild-switch'), { name: 'The Legend of Zelda Breath of the Wild', plat: 1 });
  assert.deepEqual(nameFromSlug('mario-kart-world-switch-2'), { name: 'Mario Kart World', plat: 2 });
});

test('價格介面回應解析（依實測到的格式）', () => {
  const j = { personalized: false, country: 'MX', prices: [
    { title_id: 70010000000964, sales_status: 'onsale', regular_price: { amount: '$601.99', currency: 'MXN', raw_value: '601.99' }, discount_price: { amount: '$451.49', currency: 'MXN', raw_value: '451.49', start_datetime: '2026-12-21T17:00:00Z', end_datetime: '2027-01-04T07:59:59Z' } },
    { title_id: 70010000063709, sales_status: 'not_found' },
    { title_id: 70010000050752, sales_status: 'onsale', regular_price: { amount: 'TWD 1,339', currency: 'TWD', raw_value: '1339' }, gold_point: {} },
  ] };
  const r = parsePrices(j);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { off: 964, st: 'onsale', reg: 601.99, sale: 451.49, start: Date.parse('2026-12-21T17:00:00Z') / 1000, end: Date.parse('2027-01-04T07:59:59Z') / 1000 });
  const now = Date.parse('2026-12-24T12:00:00Z') / 1000;
  assert.equal(isSale(r[0], now), true);
  assert.equal(isSale(r[0], Date.parse('2027-01-05T00:00:00Z') / 1000), false, '過期的特價不算');
  assert.equal(isSale(r[1], now), false);
});

test('歐洲清單欄位解析（依實測到的格式）', () => {
  const d = { title: 'RIVE: Ultimate Edition', nsuid_txt: ['70010000000691'], product_code_txt: ['HACPAD87A'], playable_on_txt: ['HAC'], language_availability: ['japanese, english, spanish, french, german, italian, dutch, portuguese, russian, korean, chinese'], image_url_sq_s: 'https://www.nintendo.com/eu/media/images/11_square_images/games_18/x/SQ_x.jpg' };
  assert.deepEqual(parseEuDoc(d), { off: 691, name: 'RIVE: Ultimate Edition', img: d.image_url_sq_s, plat: 1, zh: 1, code: 'HACPAD87A', info: { L: ['ja', 'en', 'es', 'fr', 'de', 'it', 'nl', 'pt', 'ru', 'ko', 'zh'] } });
  // 「資訊」分頁用的欄位（依實測到的格式）
  const full = parseEuDoc({
    title: 'Fire Emblem Warriors: Three Hopes', nsuid_txt: ['70010000050786'], playable_on_txt: ['HAC'], language_availability: ['japanese, english, spanish, french, german, italian, korean, chinese'],
    publisher: 'Nintendo', developer: 'KOEI TECMO GAMES', pretty_game_categories_txt: ['Action'], players_to: 2, pretty_agerating_s: 'PEGI 12', datasize_readable_txt: ['13.5 GB'],
    play_mode_tv_mode_b: true, play_mode_tabletop_mode_b: true, play_mode_handheld_mode_b: true, cloud_saves_b: true, demo_availability: true, amiibo_b: true,
    excerpt: 'Uncover the fates of three great powers in Fire Emblem Warriors: Three Hopes – a different story from the same universe as Fire Emblem: Three Houses. ',
    application_id_s: '010071f0143ea000', dates_released_dts: ['2022-06-24T00:00:00Z'],
  }).info;
  assert.deepEqual(full, {
    d: 'Uncover the fates of three great powers in Fire Emblem Warriors: Three Hopes – a different story from the same universe as Fire Emblem: Three Houses.', dl: 'en',
    L: ['ja', 'en', 'es', 'fr', 'de', 'it', 'ko', 'zh'], pub: 'Nintendo', dev: 'KOEI TECMO GAMES', g: ['動作'], rd: '2022-06-24', ar: 'PEGI 12', sz: '13.5 GB', pl: '1～2',
    pm: PLAY.tv | PLAY.table | PLAY.hand, f: FEAT.cloud | FEAT.demo | FEAT.amiibo, aid: '010071f0143ea000',
  });
  assert.equal(parseEuDoc({ title: 'A', nsuid_txt: ['70010000100000'], playable_on_txt: ['BEE'], language_availability: ['english'] }).plat, 2);
  assert.equal(parseEuDoc({ title: 'A', nsuid_txt: ['70010000100000'], playable_on_txt: ['BEE'], language_availability: ['english'] }).zh, 0);
  assert.equal(parseEuDoc({ title: 'A' }), null);
});

test('香港商店清單頁解析（依實測到的結構）', () => {
  const html = `<ol><li class="item product product-item"> <div class="product-item-info"> <img class="product-image-photo" src="https://store.nintendo.com.hk/media/catalog/product/cache/55351146f864384e20b16a2043f3a323/e/9/e9f85d4cd497fb6a93f9ae2a27e239299fa1e751e53a3357bf35c13fa8d0812c_1791332897.jpg"/>
  <div class="category-product-item-released"> 發售日期：26.12.24</div> <strong class="product-item-name"> <a title="潛水員戴夫 (DAVE THE DIVER) Nintendo Switch 2 Edition" href="https://ec.nintendo.com/HK/zh/titles/70010000111456" target="_blank" class="product-item-link"> 潛水員戴夫 (DAVE THE DIVER) Nintendo Switch 2 Edition </a> </strong>
  <div class="price-box price-final_price" data-product-id="38082"><span class="special-price"><span class="price">HKD 77</span></span><span class="old-price"><span class="price">HKD 140</span></span></div></div></li>
  <li class="item product product-item"><strong class="product name product-item-name"> <a class="product-item-link" href="https://store.nintendo.com.hk/70010000121109"> 雙人成行 (It Takes Two) &amp; More </a> </strong></li></ol>`;
  const { items } = parseHkListing(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].off, 111456);
  assert.equal(items[0].name, '潛水員戴夫 (DAVE THE DIVER) Nintendo Switch 2 Edition');
  assert.equal(items[0].plat, 2);
  assert.match(items[0].img, /e9f85d4c.*\.jpg$/);
  assert.equal(items[1].off, 121109);
  assert.equal(items[1].name, '雙人成行 (It Takes Two) & More');
  assert.equal(decodeEntities('A &amp; B &#x4e2d;&#25991;'), 'A & B 中文');
  assert.equal(decodeEntities('寶可夢&ensp;劍'), '寶可夢 劍');
});

test('日本商店清單頁解析：資料區塊與備援', () => {
  const data = { __PRELOADED_STATE__: { __reactQuery: { queries: [{ state: { data: { pagingInfo: { totalPages: 350 }, resultProducts: [
    { id: '70010000102604', name: 'モンスターハンターワイルズ', imageUrl: { heroBanner: 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/dw069fc050/products/D70010000102604/heroBanner/aa.jpg?sw=550' }, productClassCode: 'BEE', variationMasterId: 'D70010000102604' },
  ] } } }] } } };
  const a = parseJpListing(`<html><script id="mobify-data" type="application/json">${JSON.stringify(data)}</script></html>`);
  assert.equal(a.totalPages, 350);
  assert.deepEqual(a.items[0], { off: 102604, name: 'モンスターハンターワイルズ', img: 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/dw069fc050/products/D70010000102604/heroBanner/aa.jpg', plat: 2 });
  const b = parseJpListing(`<a class="x" href="/item/software/D70010000136581"><div><img class="h-full" alt="SUNSOFT is Back! レトロゲームセレクション2" src="https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/-/Sites-all-master-catalog/ja_JP/dw1/products/D70010000136581/squareHeroBanner/a18e9449b171a0730318467e851f302a2eb6cdaa82c3758f3ceecb9a7bb78cf0.jpg?sw=550"></div><p>ソフト</p></a>`);
  assert.equal(b.items.length, 1);
  assert.equal(b.items[0].name, 'SUNSOFT is Back! レトロゲームセレクション2');
  assert.match(b.items[0].img, /squareHeroBanner\/a18e.*\.jpg$/);
});

test('商品頁解析（日本、香港、美國）', () => {
  const jp = parseJpProduct(`<script type="application/ld+json">{"@context":"https://schema.org","@type":["Product","VideoGame"],"name":"レイトン教授と蒸気の新世界","gamePlatform":["Nintendo Switch 2"],"image":["https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/x/heroBanner/690b.jpg"]}</script><p>対応言語</p><p>日本語, 英語, 中国語 (簡体字), 中国語 (繁体字)</p>`);
  assert.deepEqual(jp, { name: 'レイトン教授と蒸気の新世界', img: 'https://store-jp.nintendo.com/dw/image/v2/BFGJ_PRD/on/demandware.static/x/heroBanner/690b.jpg', plat: 2, zh: 1, info: {} });
  // 實際的日本商品頁沒有結構化資料：名稱在 og:title，主機、語言、人數、截圖在規格表與圖片區
  const jpHero = 'https://store-jp.nintendo.com/on/demandware.static/-/Sites-all-master-catalog/ja_JP/dw37bf995f/products/D70010000092842/heroBanner/' + 'a'.repeat(64) + '.jpg';
  const jp2 = parseJpProduct(jpItemPage({ name: 'マリオカート ワールド', id: 70010000092842, plat: 2, zh: true, hero: jpHero, shots: [['dw8dcac88b', 'b'.repeat(64)], ['dw59f78df8', 'c'.repeat(64)]], handheld: false, cloud: false, online: true, aid: '0100F7E00C70E000' }));
  assert.deepEqual(jp2, {
    name: 'マリオカート ワールド', img: jpHero, plat: 2, zh: 1,
    info: { s: ['j:dw8dcac88b/products/D70010000092842/screenShot/' + 'b'.repeat(64) + '.jpg', 'j:dw59f78df8/products/D70010000092842/screenShot/' + 'c'.repeat(64) + '.jpg'], L: ['ja', 'en', 'fr', 'zh-Hans', 'zh-Hant'], pub: '任天堂', pl: '1～4', plw: '2～8', plo: '2～24', pm: PLAY.tv | PLAY.table, f: FEAT.amiibo, aid: '0100f7e00c70e000' },
  });
  const jp3 = parseJpProduct(jpItemPage({ name: '日本語だけ', id: 70010000098399, plat: 1, zh: false, hero: jpHero }));
  assert.equal(jp3.plat, 1);
  assert.equal(jp3.zh, 0);
  assert.equal(jp3.info.f, FEAT.cloud | FEAT.amiibo);
  assert.equal(jp3.info.pm, PLAY.tv | PLAY.table | PLAY.hand);
  assert.equal(jp3.info.s, undefined);
  const hk = parseHkProduct(`<head><meta property="og:title" content="雙人成行 (It Takes Two)"><meta property="og:image" content="https://store.nintendo.com.hk/media/catalog/product/a.jpg?x=1"></head>`);
  assert.deepEqual(hk, { name: '雙人成行 (It Takes Two)', img: 'https://store.nintendo.com.hk/media/catalog/product/a.jpg', plat: 1, zh: -1 });
  const us = parseUsProduct(`<meta property="og:title" content="Minecraft for Nintendo Switch - Nintendo Official Site"><script type="application/ld+json">{"@context":"https://schema.org/","@graph":[{"@type":["VideoGame","Product"],"name":"Minecraft","image":"https://assets.nintendo.com/image/upload/q_auto/f_auto/store/software/switch/70010000000964/a28a"}]}</script>`);
  assert.deepEqual(us, { name: 'Minecraft', img: 'https://assets.nintendo.com/image/upload/q_auto/f_auto/store/software/switch/70010000000964/a28a', plat: 1 });
  // 頁面沒有結構化資料時，退而用分享用的標題與圖片
  const us2 = parseUsProduct(`<meta property="og:title" content="Hades II for Nintendo Switch 2 - Nintendo Official Site"><meta property="og:image" content="https://assets.nintendo.com/image/upload/c_fill,w_1200/q_auto:best/f_auto/dpr_2.0/store/software/switch2/70010000096914/b1c2?x=1">`);
  assert.deepEqual(us2, { name: 'Hades II', img: 'https://assets.nintendo.com/image/upload/c_fill,w_1200/q_auto:best/f_auto/dpr_2.0/store/software/switch2/70010000096914/b1c2', plat: 2 });
  assert.equal(packImg(us2.img), 'u:store/software/switch2/70010000096914/b1c2');
  assert.equal(parseUsProduct('<html><head><title>Page not found - Nintendo Official Site</title></head></html>'), null);
});

test('跨區配對：別名、英文名、括號內英文名、Switch 2 Edition', () => {
  const groups = buildGroups({
    eu: [
      { fam: 'eu', off: 1, name: 'The Legend of Zelda: Breath of the Wild', img: '', plat: 1, zh: 1 },
      { fam: 'eu', off: 2, name: 'The Legend of Zelda: Breath of the Wild – Nintendo Switch 2 Edition', img: '', plat: 2, zh: 1 },
      { fam: 'eu', off: 3, name: 'It Takes Two', img: '', plat: 1, zh: 1 },
      { fam: 'eu', off: 4, name: 'Mario & Luigi: Brothership', img: '', plat: 1, zh: 1 },
    ],
    us: [{ fam: 'us', off: 11, name: 'The Legend of Zelda Breath of the Wild', img: '', plat: 1 }, { fam: 'us', off: 14, name: 'Mario and Luigi Brothership', img: '', plat: 1 }],
    hk: [
      { fam: 'hk', off: 21, name: '薩爾達傳說 曠野之息', img: '', plat: 1 },
      { fam: 'hk', off: 22, name: '薩爾達傳說 曠野之息 Nintendo Switch 2 Edition', img: '', plat: 2 },
      { fam: 'hk', off: 23, name: '雙人成行 (It Takes Two)', img: 'https://h/' + 'a'.repeat(64) + '_1.jpg', plat: 1 },
      { fam: 'hk', off: 29, name: '只有香港賣的遊戲', img: '', plat: 1 },
    ],
    jp: [
      { fam: 'jp', off: 31, name: 'ゼルダの伝説 ブレス オブ ザ ワイルド', img: '', plat: 1 },
      { fam: 'jp', off: 33, name: 'イット・テイクス・トゥー', img: 'https://j/' + 'a'.repeat(64) + '.jpg', plat: 1 },
    ],
  }, aliases);
  const by = (fam, off) => groups.find((g) => g.recs[fam] && g.recs[fam].off === off);
  assert.deepEqual(Object.keys(by('eu', 1).recs).sort(), ['eu', 'hk', 'jp', 'us']);
  assert.equal(by('eu', 1).recs.hk.off, 21);
  assert.equal(by('eu', 2).recs.hk.off, 22, 'Switch 2 Edition 要對到 Switch 2 Edition');
  assert.equal(by('eu', 3).recs.hk.off, 23);
  assert.equal(by('eu', 3).recs.jp.off, 33, '日文名對不上時，靠相同的封面圖指紋配對');
  assert.equal(by('eu', 4).recs.us.off, 14, '& 與 and 視為相同');
  assert.deepEqual(Object.keys(by('hk', 29).recs), ['hk']);
  assert.equal(by('eu', 1).key, 'e1');
});

test('完整流程：第一次執行', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now });
  const dirs = await tmpDirs();
  const meta = await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });

  assert.equal(meta.countries.length, 22);
  assert.ok(meta.countries.every((c) => c.ok), '所有地區都應該成功');
  assert.equal(meta.countries.find((c) => c.cc === 'TW').name, '臺灣', '地區名稱用正體寫法（畫面、價格清單、通知都用這個名稱）');
  for (const cc of ['TW', 'HK', 'JP', 'US', 'MX', 'GB', 'ZA']) assert.ok(meta.countries.find((c) => c.cc === cc).n > 10, cc + ' 應該有特價清單');
  assert.equal(meta.status.warnings.length, 0);
  assert.equal(meta.games >= GAMES.length - 2, true);

  // 詳細資料（語言、資訊、畫面）：港台官方頁面的中文資料為主，歐洲清單補充
  {
    assert.equal(meta.infoShards, 256);
    const twList = await readJson(path.join(dirs.outDir, 'sale', 'TW.json'));
    const g = world.games.find((x) => x.tw && x.sale.tw && x.ids.eu !== undefined && x.zhOk);
    const row = twList.items.find((r) => r[0] === g.ids.hk);
    const sh = (key) => { let x = 0; for (let i = 0; i < key.length; i++) x = (x * 31 + key.charCodeAt(i)) >>> 0; return x % 256; };
    const info = (await readJson(path.join(dirs.outDir, 'info', sh(row[11]) + '.json')))[row[11]];
    assert.ok(info, '特價中的遊戲要有詳細資料');
    assert.equal(info.src, 'hej');
    assert.deepEqual(info.L, { h: ['ja', 'en', 'es', 'zh-Hans', 'zh-Hant'], e: ['ja', 'en', 'es', 'fr', 'de', 'it', 'ko', 'zh'], j: ['ja', 'en', 'fr', 'zh-Hans', 'zh-Hant'] });
    assert.equal(info.s.length, 3);
    assert.ok(info.d.startsWith(g.zh) && info.d.length <= 121 && !info.d.includes('不應該出現'));
    // 類型以港台頁面為主；歐洲官方有列派對而港台沒列時補在後面
    assert.deepEqual(info.g, g.i % 5 === 2 ? ['動作', '派對'] : g.i % 5 === 1 ? ['動作', '冒險', '派對'] : ['動作', '冒險']);
    assert.equal(info.rd, '2024-03-01');
    assert.equal(info.ar, 'PEGI 12');
    assert.equal(info.day, undefined, '內部用的日期不輸出');
    const detail = await readJson(path.join(dirs.stateDir, 'detail-hk.json'));
    assert.equal(Object.keys(detail).length, world.games.filter((x) => x.ids.hk !== undefined && !x.gone).length, '讀過的商品頁都要把詳細資料存進狀態');
    assert.equal(meta.status.sources.hk.noDetail, 0);
    // 只在日本賣的遊戲：詳細資料來自日本商店的商品頁
    const jpOnly = world.games.find((x) => x.jpOnly && x.sale.jp);
    if (jpOnly) {
      const jpList = await readJson(path.join(dirs.outDir, 'sale', 'JP.json'));
      const jr = jpList.items.find((r) => r[0] === jpOnly.ids.jp);
      const ji = (await readJson(path.join(dirs.outDir, 'info', sh(jr[11]) + '.json')))[jr[11]];
      assert.equal(ji.src, 'j');
      assert.deepEqual(ji.L, { j: ['ja', 'en', 'fr'] });
      assert.equal(ji.s.length, 2);
      assert.ok(ji.s.every((x) => x.startsWith(`j:dw`) && x.includes(`/products/D${BASE + jpOnly.ids.jp}/screenShot/`)));
    }
    assert.ok(g.sale.jp === undefined || info.L.j, '同一款遊戲在日本也特價時，日本版的語言要另外列出');
    const jpState = await readJson(path.join(dirs.stateDir, 'detail-jp.json'));
    assert.equal(Object.keys(jpState).length, world.games.filter((x) => x.ids.jp !== undefined).length, '日本的遊戲都要讀過商品頁，才有識別碼');
    assert.ok(Object.values(jpState).every((d) => d.aid));
    const guy = world.games.find((x) => x.byId);
    const found = (await readJson(path.join(dirs.outDir, 'search.json'))).filter((r) => JSON.stringify(r).includes(guy.ja) || JSON.stringify(r).includes(guy.en));
    assert.equal(found.length, 1, '名稱和圖片都不一樣的，靠識別碼合成同一款');
    assert.equal(meta.status.sources.jpDetail.pending, 0);
  }
  assert.deepEqual(meta.status.images, { none: 0, cc: {} }, '沒有縮圖的筆數要記在狀態裡');
  assert.deepEqual(await readJson(path.join(dirs.stateDir, 'us-need.json')), []);
  // 縮圖：每個地區的每一筆都要有圖；官方商品頁已經下架的舊遊戲，用舊清單附的圖當備用
  for (const c of meta.countries) {
    const list = await readJson(path.join(dirs.outDir, 'sale', c.cc + '.json'));
    const none = list.items.filter((r) => !r[3]);
    assert.equal(none.length, 0, `${c.cc} 有 ${none.length} 筆沒有縮圖：${none.slice(0, 3).map((r) => r[1]).join('、')}`);
  }
  {
    const old = world.games.find((g) => g.hkOnly && g.gone);
    for (const cc of ['TW', 'HK']) {
      const list = await readJson(path.join(dirs.outDir, 'sale', cc + '.json'));
      const row = list.items.find((r) => r[0] === old.ids.hk);
      assert.ok(row, cc + ' 應該列出只剩舊清單有名稱的遊戲');
      assert.equal(row[1], old.zh);
      assert.equal(row[3], `t:${BASE + old.ids.hk}.jpeg`, '商品頁讀不到時改用舊清單的圖');
    }
  }

  // 特價清單內容：金額、折扣、截止時間都要對得上假資料
  const tw = await readJson(path.join(dirs.outDir, 'sale', 'TW.json'));
  const g0 = world.games[0];
  for (const it of tw.items) {
    const [off, title, , img, reg, sale, end, start, plat, z, lw, key] = it;
    const g = world.byFamOff.hk.get(off);
    assert.ok(g && g.tw, '臺灣清單只會有臺灣有上架的遊戲');
    assert.equal(title, g.zh);
    assert.ok(sale < reg && sale > 0);
    assert.equal(end, g.sale.tw.end);
    assert.equal(start, g.sale.tw.start);
    assert.equal(plat, g.plat);
    assert.equal(lw, 0, '剛開始追蹤時不該標史低');
    assert.ok(/^[a-z]:/.test(img), '圖片網址應壓縮成短代碼');
    assert.ok(/^[euhj][0-9a-z]+$/.test(key));
    // 香港／臺灣的官方商品頁有列對應語言，直接以它為準
    assert.equal(z, g.zhOk ? 1 : 0, g.en);
  }
  assert.equal(tw.items.length, world.games.filter((g) => g.tw && g.sale.tw).length);

  // 跨區比價：曠野之息應該四個家族全部串起來
  const key = 'e' + g0.ids.eu.toString(36);
  let entry = null;
  for (let i = 0; i < meta.shards; i++) {
    const shard = await readJson(path.join(dirs.outDir, 'cmp', i + '.json'));
    if (shard[key]) entry = shard[key];
  }
  assert.ok(entry, '找不到曠野之息的比價資料');
  assert.deepEqual(entry.n, ['薩爾達傳說 曠野之息', 'The Legend of Zelda: Breath of the Wild', 'ゼルダの伝説 ブレス オブ ザ ワイルド']);
  assert.equal(Object.keys(entry.c).length, 22, '22 個地區都要有價格');
  assert.equal(entry.c.US[0], g0.ids.us);
  assert.equal(entry.c.JP[0], g0.ids.jp);
  assert.equal(entry.c.US[1], 59.99);
  assert.equal(entry.z, 1);

  // 美區：名稱來自轉址，顯示時改用歐版正式名稱
  const us = await readJson(path.join(dirs.outDir, 'sale', 'US.json'));
  const zel = us.items.find((x) => x[0] === world.games[1].ids.us);
  if (zel) assert.equal(zel[1], 'The Legend of Zelda: Tears of the Kingdom');
  for (const it of us.items) assert.equal(it[2] === '' || /[\u3400-\u9fff]/.test(it[2]), true, '美區副標題是中文名或留空');

  // 日本獨賣的遊戲：有列在日本清單，但不會亂配到別區
  const jp = await readJson(path.join(dirs.outDir, 'sale', 'JP.json'));
  const momo = world.games.find((g) => g.jpOnly && g.sale.jp);
  if (momo) {
    const row = jp.items.find((x) => x[0] === momo.ids.jp);
    assert.ok(row);
    assert.ok(row[11].startsWith('j'));
    assert.equal(row[12], '', '沒有別區可比時不該顯示「他區更便宜」');
  }

  // 「他區更便宜」：金額必須真的比較低
  const gb = await readJson(path.join(dirs.outDir, 'sale', 'GB.json'));
  let hints = 0;
  for (const it of gb.items) {
    if (!it[12]) continue;
    hints++;
    assert.ok(it[13] < it[5] * meta.rates.GBP, '提示的他區價格要比本區便宜');
    assert.notEqual(it[12], 'GB');
  }
  assert.ok(hints > 0);

  // 狀態有存下來
  const ids = await readJson(path.join(dirs.stateDir, 'ids.json'));
  assert.equal(ids.us.passDone, '2026-12-24');
  assert.equal(ids.us.cursor, null, '編號掃完一輪後不該留下進行中的位置');
  assert.deepEqual(meta.status.notes, [], '一次就查完時不該出現「補齊中」的說明');
  const twState = await readJson(path.join(dirs.stateDir, 'prices-TW.json'));
  assert.equal(Object.keys(twState).length, world.games.filter((g) => g.tw).length, '各國價格要存進狀態，下次才能接著用');
  assert.equal(ids.jp.ids.length, world.games.filter((g) => g.ids.jp !== undefined).length);
  const search = await readJson(path.join(dirs.outDir, 'search.json'));
  // 「派對」：港台或歐洲的官方類型有列就要標，清單、比價、搜尋三處要一致；其他遊戲不能標到
  {
    const sh = (k) => shardOf(k, meta.shards);
    const hk = await readJson(path.join(dirs.outDir, 'sale', 'HK.json'));
    let yes = 0, no = 0;
    for (const row of hk.items) {
      const g = world.games.find((x) => x.ids.hk === row[0]);
      if (!g || g.gone) continue;
      const want = g.i % 5 === 2 || (g.i % 5 === 1 && g.ids.eu !== undefined && !g.hkOnly) ? 1 : 0;
      const entry = (await readJson(path.join(dirs.outDir, 'cmp', sh(row[11]) + '.json')))[row[11]];
      assert.equal(row[15], entry.y || 0, `${g.zh} 清單與比價的派對標記要一致`);
      const s = search.find((x) => x[0] === row[11]);
      assert.equal((s && s[4]) || 0, entry.y || 0, `${g.zh} 搜尋的派對標記要一致`);
      if (want && row[11][0] === 'e') { assert.equal(row[15], 1, `${g.zh} 應該標派對`); yes++; }
      if (!want) { assert.equal(row[15], 0, `${g.zh} 不應該標派對`); no++; }
    }
    assert.ok(yes >= 2 && no >= 5, `派對 ${yes} 款、非派對 ${no} 款`);
    assert.ok(meta.status.party.games > 0 && meta.status.party.sale.HK > 0);
  }
  // 關注排行：日本人氣順＋美國暢銷榜，附上要顯示的遊戲資料；名次存進狀態，之後才算得出本週、本月
  {
    assert.deepEqual([meta.status.sources.rank.ok, meta.status.sources.rank.days], [true, 1]);
    const rank = await readJson(path.join(dirs.outDir, 'rank.json'));
    assert.equal(rank.day, meta.rank);
    assert.equal(rank.d.prev, null);
    assert.deepEqual(rank.w.now, rank.d.now);
    assert.equal(new Set(rank.d.now).size, rank.d.now.length);
    const log = await readJson(path.join(dirs.stateDir, 'rank.json'));
    const usTop = world.games.filter((x) => x.ids.us !== undefined).reverse()[0];
    assert.equal(log.days[rank.day].us[0], usTop.ids.us);
    assert.ok(log.days[rank.day].jp.length > 10);
    for (const key of rank.d.now) {
      const full = (await readJson(path.join(dirs.outDir, 'cmp', shardOf(key, meta.shards) + '.json')))[key];
      assert.deepEqual(rank.G[key].n, full.n);
      for (const [cc, p] of Object.entries(rank.G[key].c)) assert.deepEqual(p, full.c[cc].slice(0, 4));
    }
  }
  // 廠商對照（管理員的廠商黑名單用）：每一地區的廠商、開發商都查得到，而且代碼跟清單的一樣
  {
    const maker = async (name) => (await readJson(path.join(dirs.outDir, 'mk', makerShard(makerId(name), meta.mk) + '.json')))[makerId(name)];
    const g = world.games.find((x) => x.i % 2 && x.ids.eu !== undefined && !x.hkOnly && !x.gone && search.some((r) => r[0] === 'e' + x.ids.eu.toString(36)));
    const x = await maker('Sample Studio');
    assert.equal(x.m, 'Sample Studio');
    assert.ok(x.k.includes('e' + g.ids.eu.toString(36)));
    assert.equal(x.k.length, x.n.length);
    const all = new Set(search.map((r) => r[0]));
    for (const name of ['Nintendo', '任天堂', 'Sample Studio']) assert.ok((await maker(name)).k.every((k) => all.has(k)), `${name} 的遊戲都要在搜尋清單裡`);
    const list = await readJson(path.join(dirs.outDir, 'makers.json'));
    assert.deepEqual(list.find((r) => r[0] === 'Sample Studio'), ['Sample Studio', makerId('Sample Studio'), x.k.length]);
  }
  assert.ok(search.some((r) => r[1] === '薩爾達傳說 王國之淚' && r[2] === 'The Legend of Zelda: Tears of the Kingdom'));
});

test('完整流程：隔天只做日常更新；同一波特價不標史低，之後每一波跟之前的最低價比', async () => {
  const dirs = await tmpDirs();
  const DAYN = (iso) => Math.floor(Date.parse(iso) / 86400000);
  const go = async (day, opt, since) => {
    const now = new Date(day + 'T12:00:00Z');
    const world = createWorld({ now, saleSeed: 3, ...opt, saleStart: new Date(since + 'T00:00:00Z') });
    const meta = await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
    const hk = (await readJson(path.join(dirs.outDir, 'sale', 'HK.json'))).items;
    assert.ok(hk.length > 5);
    // 遊戲頁用的資料：每一列特價對回它在各地區價格表裡的那一筆
    const row = async (x) => (await readJson(path.join(dirs.outDir, 'cmp', shardOf(x[11], meta.shards) + '.json')))[x[11]].c.HK;
    return { world, meta, hk, row };
  };

  const a = await go('2026-12-01', {}, '2026-11-28');
  const fullCalls = a.world.calls['api.ec.nintendo.com'];
  assert.ok(a.hk.every((x) => x[10] === 0), '開始記錄時就在特價的：沒有之前的價格可以比');
  assert.deepEqual((await a.row(a.hk[0])).slice(4), [-1, 0, 0], '之前最低不知道');
  assert.equal(a.meta.histMinDays, undefined, '不再有「滿幾天才標」');
  const first = new Map(a.hk.map((x) => [x[0], x[5]])); // 商品編號 → 第一波的特價

  const b = await go('2026-12-02', {}, '2026-11-28');
  assert.ok(b.world.calls['api.ec.nintendo.com'] < fullCalls / 3, `日常更新的查詢次數應該少很多（${b.world.calls['api.ec.nintendo.com']} vs ${fullCalls}）`);
  assert.equal(b.meta.status.sources['ids-us'].full, false);
  assert.equal(b.world.calls['ec.nintendo.com'] || 0, 0, '已經認得的美區遊戲不用再查一次');
  assert.equal(b.meta.since, '2026-12-01');
  assert.ok(b.hk.every((x) => x[10] === 0), '同一波特價隔天再更新：不會因為「昨天也是這個價錢」就變成平史低');

  const c = await go('2026-12-21', { deeper: 5 }, '2026-12-20');
  assert.equal(c.meta.status.sources['ids-us'].full, true, '超過 7 天要重新完整掃描');
  assert.deepEqual(c.hk.map((x) => x[10]), c.hk.map(() => 2), '新的一波比之前更低：新史低');
  for (const x of c.hk.slice(0, 5)) assert.deepEqual((await c.row(x)).slice(4), [first.get(x[0]), DAYN('2026-12-01'), 2], '之前最低是第一波的價格');
  const second = new Map(c.hk.map((x) => [x[0], x[5]]));
  {
    const rank = await readJson(path.join(dirs.outDir, 'rank.json'));
    const rows = Object.values(rank.G).flatMap((g) => Object.values(g.c));
    assert.ok(rows.some((p) => p.length === 7 && p[6] === 2), '關注排行的卡片也拿得到標籤');
    assert.ok(rows.every((p) => (p.length === 7 && p[6] > 0) || p.length === 4), '沒有標籤的維持四欄');
  }

  const d = await go('2026-12-22', {}, '2026-12-22');
  assert.ok(d.hk.every((x) => x[10] === 0), '比之前的最低價貴：不標');
  for (const x of d.hk.slice(0, 5)) assert.deepEqual((await d.row(x)).slice(4), [second.get(x[0]), DAYN('2026-12-21'), 0], '遊戲頁寫得出之前最低是多少、哪一天');

  const e = await go('2026-12-23', { deeper: 5 }, '2026-12-23');
  assert.deepEqual(e.hk.map((x) => x[10]), e.hk.map(() => 1), '回到之前的最低價：平史低');
});

test('關注排行不列免費遊戲，名次紀錄照舊；特價清單每一列帶本月排行的名次', async () => {
  const dirs = await tmpDirs();
  const now = new Date('2026-12-01T12:00:00Z');
  const world = createWorld({ now, saleSeed: 3, free: 2 });
  const meta = await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
  const rank = await readJson(path.join(dirs.outDir, 'rank.json'));
  const isFree = (e) => Object.values(e.c).length > 0 && Object.values(e.c).every((p) => !(p[1] > 0)); // 有價格資料，而且每個地區原價都是 0
  // 那兩款真的被收進來、也真的是免費的，這個測試才有意義
  const all = {};
  for (let i = 0; i < meta.shards; i++) Object.assign(all, await readJson(path.join(dirs.outDir, 'cmp', i + '.json')));
  const freeKeys = Object.keys(all).filter((k) => all[k].c && isFree(all[k]));
  assert.equal(freeKeys.length, 2);
  const top = world.games.filter((g) => g.ids.us !== undefined).reverse();
  const log = await readJson(path.join(dirs.stateDir, 'rank.json'));
  assert.deepEqual(log.days[rank.day].us.slice(0, 2), [top[0].ids.us, top[1].ids.us], '每天記下來的名次照舊完整記');

  const lists = ['d', 'w', 'm'].flatMap((k) => [rank[k].now, rank[k].prev || []]);
  assert.ok(rank.m.now.length > 10);
  for (const l of lists) assert.deepEqual(l.filter((k) => freeKeys.includes(k)), [], '排行不該有免費遊戲');
  assert.deepEqual(Object.keys(rank.G).filter((k) => isFree(rank.G[k])), [], '附的遊戲資料裡也沒有');

  let ranked = 0;
  for (const c of meta.countries) {
    const { items } = await readJson(path.join(dirs.outDir, 'sale', c.cc + '.json'));
    for (const x of items) {
      assert.equal(x.length, 17);
      assert.equal(x[16], rank.m.now.indexOf(x[11]) + 1, `${c.cc} ${x[1]} 的名次要跟排行檔一致（沒進排行是 0）`);
      if (x[16]) ranked++;
    }
  }
  assert.ok(ranked > 5, `有名次的特價列 ${ranked} 筆`);
});

test('舊的最低價紀錄（只有價格與日期）：接著用，年末特賣這種記錄中途就在跑的特價不會被標', async () => {
  const dirs = await tmpDirs();
  const go = async (day) => {
    const now = new Date(day + 'T12:00:00Z');
    const world = createWorld({ now, saleSeed: 3, saleStart: new Date('2026-11-28T00:00:00Z') });
    await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
    return (await readJson(path.join(dirs.outDir, 'sale', 'HK.json'))).items;
  };
  await go('2026-12-01');
  const f = path.join(dirs.stateDir, 'hist-HK.json');
  const old = await readJson(f);
  assert.ok(Object.values(old).length > 5 && Object.values(old).every((e) => e.length === 5));
  await fs.writeFile(f, JSON.stringify(Object.fromEntries(Object.entries(old).map(([o, e]) => [o, e.slice(0, 2)]))));
  const hk = await go('2026-12-02');
  assert.ok(hk.length > 5 && hk.every((x) => x[10] === 0));
  assert.ok(Object.values(await readJson(f)).every((e) => e.length === 5), '這次有價格的都轉成新格式');
});

test('美國商店有價格、卻沒有商品頁的：不會誤以為網站不給連，新遊戲照樣認得；查不到的記下來，不用每次重查', async () => {
  const dirs = await tmpDirs();
  const go = async (day, opt) => {
    const now = new Date(day + 'T12:00:00Z');
    const world = createWorld({ now, saleSeed: 3, ...opt });
    const meta = await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
    return { world, warnings: meta.status.warnings, known: Object.keys(await readJson(path.join(dirs.stateDir, 'names-us.json'))).length };
  };
  const a = await go('2026-12-01', { hold: 3 });
  const b = await go('2026-12-09', { ghosts: 40 });
  assert.deepEqual(b.warnings, []);
  assert.equal(b.known, a.known + 3, '新上架的三款都認得');
  const c = await go('2026-12-10', { ghosts: 40 });
  assert.equal(c.world.calls['ec.nintendo.com'] || 0, 0, '沒有商品頁的，隔天不用再查');
});

test('上次列出來卻沒有縮圖的美區遊戲：這次會直接讀官方商品頁補圖', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now });
  const dirs = await tmpDirs();
  const onSale = world.games.filter((g) => g.ids.us !== undefined && g.sale.us);
  const [need, other] = onSale;
  await fs.mkdir(dirs.stateDir, { recursive: true });
  await fs.writeFile(path.join(dirs.stateDir, 'us-need.json'), JSON.stringify([need.ids.us]));
  await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
  const names = await readJson(path.join(dirs.stateDir, 'names-us.json'));
  assert.equal(names[need.ids.us][5], 1, '被記下來的那一款要讀過商品頁');
  assert.match(names[need.ids.us][1], /^https:\/\/assets\.nintendo\.com\//, '並且拿到官方圖片');
  assert.equal(names[other.ids.us][5], 0, '對得到歐版、也沒缺圖的不用多讀一次商品頁');
});

test('舊讀法留下的不完整詳細資料：下一次會重讀官方頁面，並記下要先確認年齡的遊戲', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now });
  const dirs = await tmpDirs();
  await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
  const file = path.join(dirs.stateDir, 'detail-hk.json');
  const first = await readJson(file);
  const sale = world.games.filter((g) => g.ids.hk !== undefined && g.sale.hk && !g.gone);
  const adult = sale.find((g) => g.i % 7 === 3);
  const normal = sale.find((g) => g.i % 7 !== 3);
  assert.ok(adult && normal, '測試資料裡要有一般的與要先確認年齡的遊戲');
  assert.equal(first[adult.ids.hk].ag, 18);
  assert.equal(first[adult.ids.hk].s, undefined, '要先確認年齡的遊戲不存畫面');
  assert.ok(first[normal.ids.hk].pm > 0 && first[normal.ids.hk].s.length > 0);
  // 輸出給 app 的資料也一樣：有分級記號、沒有畫面
  {
    const list = await readJson(path.join(dirs.outDir, 'sale', 'HK.json'));
    const row = list.items.find((r) => r[0] === adult.ids.hk);
    const meta = await readJson(path.join(dirs.outDir, 'meta.json'));
    const info = (await readJson(path.join(dirs.outDir, 'info', shardOf(row[11], meta.infoShards) + '.json')))[row[11]];
    assert.equal(info.ag, 18);
    assert.equal(info.s, undefined, '要先確認年齡的遊戲，輸出裡不能有任何一區的畫面');
    assert.equal(info.v, undefined);
    assert.equal(info.pv, undefined, '內部用的讀法版本不輸出');
  }
  // 模擬舊讀法留下的資料：沒有遊玩模式、沒有分級、沒有版本記號
  const old = { ...first };
  for (const g of [adult, normal]) {
    const o = { ...old[g.ids.hk] };
    delete o.pv;
    delete o.pm;
    delete o.ag;
    old[g.ids.hk] = o;
  }
  await fs.writeFile(file, JSON.stringify(old));
  const next = new Date(now.getTime() + 86400000);
  const meta2 = await run({ http: fastHttp(world), ...dirs, aliases, now: next, log: () => {}, env: ENV }).then(() => readJson(path.join(dirs.outDir, 'meta.json')));
  const second = await readJson(file);
  assert.equal(second[adult.ids.hk].ag, 18, '重讀後要記下分級');
  assert.ok(second[normal.ids.hk].pm > 0, '重讀後一般遊戲的遊玩模式要補回來');
  assert.ok(second[adult.ids.hk].pv && second[normal.ids.hk].pv, '重讀後要有版本記號，之後不會一直重讀');
  assert.equal(meta2.status.sources.hk.reread, 0, '都重讀完了');
  // 第三次：不應該再讀這兩頁
  const before = world.calls['ec.nintendo.com'] || 0;
  await run({ http: fastHttp(world), ...dirs, aliases, now: new Date(next.getTime() + 86400000), log: () => {}, env: ENV });
  assert.equal((world.calls['ec.nintendo.com'] || 0) - before, 0, '已經用新讀法讀過的不用再讀');
});

test('玩家標籤：整理文字與統計', () => {
  const { clean, tally } = globalThis.SSTags;
  assert.equal(clean('  ＃適合　聚會 '), '適合 聚會');
  assert.equal(clean('a\u200bb'), 'a b');
  assert.equal(clean('一二三四五六七八九十甲乙丙'), '', '超過 12 個字不收');
  assert.equal(clean('#'), '');
  const docs = [{ uid: 'b', t: ['COOP', '好玩'], at: '2' }, { uid: 'a', t: ['Coop'], at: '1' }, { uid: 'a', t: ['coop'], at: '3' }];
  assert.deepEqual(tally(docs, 'a'), [{ t: 'Coop', n: 2, mine: true }, { t: '好玩', n: 1, mine: false }], '大小寫視為同一個，同一個人只算一次');
});

// 假的資料庫，只會「依時間由新到舊讀標籤」這一種查詢；真的資料庫在 tags-live.mjs 測
const tagDb = (docs) => async (url, { body }) => {
  assert.match(url, /:runQuery/);
  const q = JSON.parse(body).structuredQuery;
  assert.ok(q.limit <= 300, '安全規則一次最多讀 300 筆');
  assert.deepEqual(q.orderBy, [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }]);
  const from = q.startAt ? q.startAt.values[0].timestampValue : '9';
  const rows = docs.filter((d) => d.at < from).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, q.limit);
  return new Response(JSON.stringify(rows.length ? rows.map((d) => ({ document: { name: `x/tags/${d.g}_${d.uid}`, fields: { g: { stringValue: d.g }, t: { arrayValue: { values: [{ stringValue: d.t }] } }, at: { timestampValue: d.at } } } })) : [{}]));
};
const recentOf = async (docs) => (await globalThis.SSTags.firebase({ apiKey: 'k', projectId: 'p', store: { get: (k, d) => d, set() {} }, fetch: tagDb(docs) }).recent()).map((d) => d.g);
const at = (n) => new Date(Date.UTC(2026, 11, 25) + n * 1000).toISOString();

test('管理員看最近的玩家標籤：PC 版（Steam）的不列，自己的由新到舊', async () => {
  const docs = [['e1', 1], ['est0a', 2], ['h2', 3], ['est1xmzw', 4], ['u3', 5], ['esta', 6], ['j4', 7]].map(([g, n]) => ({ g, uid: 'x', t: '好玩', at: at(n) }));
  // esta 是歐洲區 37342 號遊戲的代碼，不是 PC 版的（PC 版 est 後面至少兩碼）
  assert.deepEqual(await recentOf(docs), ['j4', 'esta', 'u3', 'h2', 'e1']);
});

test('管理員看最近的玩家標籤：PC 版比較新的有幾百筆時，自己的照樣列得出來，最多 60 筆', async () => {
  const pc = Array.from({ length: 700 }, (_, n) => ({ g: 'est' + (n + 1000).toString(36), uid: 'x', t: '好玩', at: at(1000 + n) }));
  const own = Array.from({ length: 80 }, (_, n) => ({ g: 'u' + (n + 100).toString(36), uid: 'x', t: '好玩', at: at(n) }));
  assert.deepEqual(await recentOf([...pc, ...own]), own.slice(20).reverse().map((d) => d.g));
  assert.deepEqual(await recentOf(pc), []);
  assert.deepEqual(await recentOf([]), []);
});

test('日本列為 18 歲以上（CERO Z）的遊戲：記下原因、不存畫面，舊資料會重讀一次', async () => {
  const one = parseJpProduct(jpItemPage({ name: 'Dead by Daylight', id: 70010000016125, plat: 1, hero: 'https://store-jp.nintendo.com/x.jpg', adult: true, shots: [['dw8dcac88b', 'b'.repeat(64)]] }));
  assert.equal(one.name, 'Dead by Daylight');
  assert.deepEqual(one.info, { ag: 18 });
  const m = mergeInfo({ hk: { s: ['a'.repeat(64)], L: ['ja'] }, jp: one.info });
  assert.equal(m.s.length, 1, '香港沒有列 18 歲以上時，香港頁面公開的畫面照常顯示');
  assert.equal(m.agj, 18);
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now });
  const dirs = await tmpDirs();
  assert.ok(world.adultJp, '測試資料裡要有一款');
  await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
  const file = path.join(dirs.stateDir, 'detail-jp.json');
  const off = world.adultJp.ids.jp;
  const first = await readJson(file);
  assert.equal(first[off].ag, 18);
  const row = (await readJson(path.join(dirs.outDir, 'sale', 'JP.json'))).items.find((r) => r[0] === off);
  const meta = await readJson(path.join(dirs.outDir, 'meta.json'));
  const info = (await readJson(path.join(dirs.outDir, 'info', shardOf(row[11], meta.infoShards) + '.json')))[row[11]];
  assert.equal(info.agj, 18);
  assert.equal(info.s, undefined);
  await fs.writeFile(file, JSON.stringify({ ...first, [off]: { day: first[off].day } })); // 舊讀法留下的樣子
  const next = new Date(now.getTime() + 86400000);
  await run({ http: fastHttp(world), ...dirs, aliases, now: next, log: () => {}, env: ENV });
  assert.equal((await readJson(file))[off].ag, 18, '重讀後要記下原因');
  const before = world.calls['store-jp.nintendo.com'] || 0;
  const third = await run({ http: fastHttp(world), ...dirs, aliases, now: new Date(next.getTime() + 86400000), log: () => {}, env: ENV }).then(() => readJson(path.join(dirs.outDir, 'meta.json')));
  assert.equal(third.status.sources.jpDetail.looked, 0, '已經記清楚的不用再讀');
  assert.ok((world.calls['store-jp.nintendo.com'] || 0) - before < 10);
});

test('日本的商品頁一次讀不完時：先讀特價中的，再讀跟別區對不起來的；舊讀法讀的會重讀，補上識別碼', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  let world;
  let guy;
  for (let saleSeed = 1; !world || guy.sale.jp; saleSeed++) { // 找一批「只能靠識別碼對的那款」沒在特價的
    world = createWorld({ now, saleSeed });
    guy = world.games.find((g) => g.byId);
  }
  const dirs = await tmpDirs();
  const file = path.join(dirs.stateDir, 'detail-jp.json');
  const jpGames = world.games.filter((g) => g.ids.jp !== undefined);
  const onSale = jpGames.filter((g) => g.sale.jp);
  const alone = jpGames.filter((g) => !g.sale.jp && (g.jpOnly || g.byId));
  const go = (day, max) => run({ http: fastHttp(world), ...dirs, aliases, now: new Date(now.getTime() + day * 86400000), log: () => {}, env: { ...ENV, JP_DETAIL_LOOKUPS: String(max) } });
  await go(0, 0); // 先把各區的名稱認齊
  assert.equal(Object.keys(await readJson(file)).length, 0);
  // 關注排行裡還對不起來的最先讀：網站一打開看到的就是排行
  await fs.writeFile(path.join(dirs.stateDir, 'rank.json'), JSON.stringify({ days: { '2026-12-25': { jp: [guy.ids.jp] } } }));
  await run({ http: fastHttp(world), ...dirs, aliases, now: new Date(now.getTime() + 86400000), log: () => {}, env: { ...ENV, JP_DETAIL_LOOKUPS: '1', RANK_JP_PAGES: '0' } });
  assert.deepEqual(Object.keys(await readJson(file)).map(Number), [guy.ids.jp]);
  const m1 = await go(1, onSale.length + alone.length - 1);
  const first = await readJson(file);
  assert.deepEqual(Object.keys(first).map(Number).sort((a, b) => a - b), [...onSale, ...alone].map((g) => g.ids.jp).sort((a, b) => a - b), '特價中的，和跟別區對不起來的');
  const left = jpGames.length - onSale.length - alone.length;
  assert.equal(m1.status.sources.jpDetail.noId, left);
  assert.ok(m1.status.notes.some((n) => n.includes(`日本還有 ${left} 款遊戲沒讀到官方識別碼`)));
  // 換成舊讀法留下的樣子：沒有識別碼
  await fs.writeFile(file, JSON.stringify(Object.fromEntries(Object.entries(first).map(([k, { aid, ...d }]) => [k, { ...d, pv: 2 }]))));
  const m2 = await go(2, 1);
  const second = await readJson(file);
  assert.deepEqual(Object.keys(second).filter((k) => second[k].aid).map(Number).length, 1, '一次只讀一頁');
  assert.ok(alone.concat(onSale.filter((g) => g.jpOnly)).some((g) => second[g.ids.jp] && second[g.ids.jp].aid), '對不起來的先重讀');
  assert.equal(m2.status.sources.jpDetail.noId, jpGames.length - 1);
  const m3 = await go(3, 500);
  assert.equal(m3.status.sources.jpDetail.noId, 0);
  assert.ok(!m3.status.notes.some((n) => n.includes('官方識別碼')));
  const m4 = await go(4, 500);
  assert.equal(m4.status.sources.jpDetail.looked, 0, '讀過的不用再讀');
  // 商品頁後來下架了：以前讀到的語言、截圖留著，也不會一直重讀
  const [gone] = onSale;
  const kept = await readJson(file);
  await fs.writeFile(file, JSON.stringify({ ...kept, [gone.ids.jp]: { ...kept[gone.ids.jp], pv: 2 } }));
  const http = fastHttp(world);
  const page = `${BASE + gone.ids.jp}`;
  const m5 = await run({ http: { ...http, get: (url, o) => (url.endsWith('/D' + page) ? { ok: false, status: 404, text: '' } : http.get(url, o)) }, ...dirs, aliases, now: new Date(now.getTime() + 5 * 86400000), log: () => {}, env: ENV });
  assert.equal(m5.status.sources.jpDetail.noId, 0);
  assert.deepEqual((await readJson(file))[gone.ids.jp].L, kept[gone.ids.jp].L);
});

test('名稱裡留著網頁的符號代碼（「寶可夢&ensp;劍」）時會還原，才顯示得對、也對得到別區', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now });
  const dirs = await tmpDirs();
  await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
  const file = path.join(dirs.stateDir, 'names-hk.json');
  const names = await readJson(file);
  for (const v of Object.values(names)) v[0] = v[0].replace(' ', '&ensp;');
  assert.ok(Object.values(names).some((v) => v[0].includes('&ensp;')));
  await fs.writeFile(file, JSON.stringify(names));
  await run({ http: fastHttp(world), ...dirs, aliases, now: new Date(now.getTime() + 3600000), log: () => {}, env: ENV });
  assert.deepEqual(Object.values(await readJson(file)).filter((v) => /&\w+;/.test(v[0])), []);
});

test('容錯：商店網站擋連線時照樣完成，並留下說明', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now, block: ['store-jp.nintendo.com', 'ec.nintendo.com', 'www.nintendo.com'] });
  const dirs = await tmpDirs();
  const meta = await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV });
  assert.equal(meta.status.warnings.length, 3);
  assert.equal(meta.countries.find((c) => c.cc === 'GB').n > 10, true, '歐洲不受影響');
  assert.equal(meta.countries.find((c) => c.cc === 'HK').n, 0);
  assert.equal(meta.countries.find((c) => c.cc === 'JP').n, 0);
  assert.ok(world.calls['ec.nintendo.com'] <= 40, '被擋時要盡早停手，不要一直重試');
  assert.ok(world.calls['www.nintendo.com'] <= 8, '官網被擋時也要盡早停手');
  assert.equal(world.calls['store.nintendo.com.hk'] || 0, 0, '香港商店有防機器人檢查，不該去連');
});

test('容錯：價格介面大量失敗時整次放棄，不輸出不完整資料', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const world = createWorld({ now, priceFailRate: 0.6 });
  const dirs = await tmpDirs();
  await assert.rejects(() => run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env: ENV }), /查詢失敗/);
  await assert.rejects(() => fs.access(path.join(dirs.outDir, 'meta.json')), '失敗時不應寫出資料');
});

test('香港／臺灣官方來源的解析（依實測到的結構）', () => {
  const page = '<html><head><title>超級瑪利歐銀河｜下載版軟體｜任天堂</title><meta name="search.name" content="超級瑪利歐銀河"/><meta name="search.platform" content="HAC"/><meta name="search.thumbnail" content="https://img-eshop.cdn.nintendo.net/i/a4b83fe878411b7bf7c156155ce84a709c5c64fd1626a5176ee1bdcbae0924aa.jpg"/></head><body><div>平台</div><div>Nintendo Switch</div><div>對應語言</div><div><span>日文</span>, <span>英文</span>, <span>中文 (繁體字)</span></div><p>若要使用保管儲存資料服務</p></body></html>';
  assert.deepEqual(parseHkTitlePage(page), { name: '超級瑪利歐銀河', img: 'https://img-eshop.cdn.nintendo.net/i/a4b83fe878411b7bf7c156155ce84a709c5c64fd1626a5176ee1bdcbae0924aa.jpg', plat: 1, zh: 1, info: {} });

  // 完整的商品頁：語言、資訊、畫面都要讀得出來
  const hero = 'https://img-eshop.cdn.nintendo.net/i/' + 'a'.repeat(64) + '.jpg';
  const rich = parseHkTitlePage(hkTitlePage({ name: 'FIRE EMBLEM 無雙 風花雪月', plat: 1, hero, zh: true, shots: ['b'.repeat(64), 'c'.repeat(64)], videos: ['WOFUCQ2aHhY'], handheld: false, cloud: false, demo: true, online: true, dlc: 4, iap: true, tagline: "It's a 'test' game", aid: '010071f0143ea000' }));
  assert.equal(rich.name, 'FIRE EMBLEM 無雙 風花雪月');
  assert.equal(rich.zh, 1);
  assert.equal(rich.info.t, "It's a 'test' game", '一句話簡介含單引號也要完整');
  assert.ok(rich.info.d.length <= 121 && rich.info.d.startsWith('FIRE EMBLEM 無雙 風花雪月的官方介紹第一句。'), '介紹只留開頭一小段');
  assert.ok(!rich.info.d.includes('不應該出現'), '介紹的後半段不能存下來');
  assert.deepEqual({ ...rich.info, d: undefined }, {
    t: "It's a 'test' game", d: undefined, dl: 'zh', s: ['b'.repeat(64), 'c'.repeat(64)], v: ['WOFUCQ2aHhY'], L: ['ja', 'en', 'es', 'zh-Hans', 'zh-Hant'], pub: 'Nintendo', g: ['動作', '冒險'], rd: '2024-03-01',
    sz: '9.8 GB', sz2: '9.9 GB', pl: '1～4', plw: '2', plo: '2～8', pm: PLAY.tv | PLAY.table, f: FEAT.demo | FEAT.amiibo | FEAT.lend | FEAT.iap | FEAT.touch, dlc: 4, aid: '010071f0143ea000',
  });
  const plain = parseHkTitlePage(hkTitlePage({ name: 'Aqua Kitty UDX', plat: 2, hero, zh: false })).info;
  assert.deepEqual(plain.L, ['ja', 'en', 'es']);
  assert.equal(plain.pm, PLAY.tv | PLAY.table | PLAY.hand);
  assert.equal(plain.f, FEAT.cloud | FEAT.amiibo | FEAT.lend | FEAT.touch);
  assert.equal(plain.sz, '66.1 GB');
  assert.equal(plain.s, undefined, '沒有截圖時不留空陣列；主圖與追加內容的小圖不算截圖');
  assert.equal(parseHkTitlePage(hkTitlePage({ name: 'Aqua Kitty UDX', plat: 1, hero, zh: false })).zh, 0);

  // 香港列為 18 歲以上的遊戲：官方頁面要先確認年齡。要記下分級、語言照樣讀得出繁體與簡體，但畫面一張都不能存
  const gated = parseHkTitlePage(hkTitlePage({ name: 'RAIDOU Remastered: 超力兵團奇譚', plat: 1, hero, zh: true, adult: true, shots: ['b'.repeat(64), 'c'.repeat(64)], videos: ['WOFUCQ2aHhY'], aid: '01001e001ad98000' }));
  assert.equal(gated.name, 'RAIDOU Remastered: 超力兵團奇譚');
  assert.equal(gated.zh, 1);
  assert.equal(gated.info.ag, 18, '要記下 18 歲以上');
  assert.equal(gated.info.s, undefined, '要先確認年齡的遊戲不存畫面');
  assert.equal(gated.info.v, undefined, '要先確認年齡的遊戲不存預告片');
  assert.deepEqual(gated.info.L, ['ja', 'en', 'es', 'zh-Hans', 'zh-Hant'], '沒有資訊表時從頁面資料讀語言');
  assert.equal(gated.info.pub, 'Nintendo');
  assert.equal(gated.info.aid, '01001e001ad98000');
  assert.equal(rich.info.ag, undefined, '一般的遊戲不會有分級記號');
  assert.equal(mergeInfo({ hk: gated.info, eu: null }).ag, 18, '合併後分級記號要留著');
  assert.equal(mergeInfo({ hk: gated.info, jp: { s: ['j:dw1/products/D1/screenShot/a.jpg'], L: ['ja'] } }).s, undefined, '就算日本商店有畫面，列為 18 歲以上的遊戲也不放');

  // 小工具
  assert.equal(snippet('短短一句。', 120), '短短一句。');
  assert.equal(snippet('第一句。' + '很長'.repeat(100), 20), '第一句。很長很長很長很長很長很長很長很長…'.slice(0, 21).replace(/…?$/, '…'));
  assert.equal(snippet('一二三四五六七八九十。' + '甲'.repeat(100), 20), '一二三四五六七八九十。');
  assert.deepEqual(langsFromEnglish('Japanese, English, Chinese, Klingon'), ['ja', 'en', 'zh', 'klingon']);
  assert.deepEqual(langsFromHk(['ja', 'zh', 'zh'], ['日文,', '中文 (繁體字),', '中文 (簡體字)']), ['ja', 'zh-Hant', 'zh-Hans']);
  assert.deepEqual(langsFromHk(null, ['日文', '意大利文', '中文 (繁體字)', '火星文']), ['ja', 'it', 'zh-Hant', '火星文']);
  assert.deepEqual(mergeInfo({ hk: { t: '標語', d: '中文介紹', dl: 'zh', L: ['ja', 'zh-Hant'], pub: 'A', f: FEAT.demo }, eu: { d: 'English', dl: 'en', L: ['en', 'zh'], pub: 'B', dev: 'C', ar: 'PEGI 12', f: FEAT.cloud } }),
    { t: '標語', d: '中文介紹', dl: 'zh', L: { h: ['ja', 'zh-Hant'], e: ['en', 'zh'] }, pub: 'A', dev: 'C', ar: 'PEGI 12', f: FEAT.demo | FEAT.cloud, src: 'he' });
  assert.deepEqual(mergeInfo({ eu: { d: 'English', dl: 'en', L: ['en'] } }), { d: 'English', dl: 'en', L: { e: ['en'] }, src: 'e' });
  // 只在日本賣的遊戲：用日本商店的規格與截圖；港台也有時，畫面以港台為主、日本的語言另外列
  assert.deepEqual(mergeInfo({ jp: { s: ['j:dw1/products/D1/screenShot/x.jpg'], L: ['ja'], pub: '任天堂', pl: '1', pm: 7, f: FEAT.cloud } }), { s: ['j:dw1/products/D1/screenShot/x.jpg'], L: { j: ['ja'] }, pub: '任天堂', pl: '1', pm: 7, f: FEAT.cloud, src: 'j' });
  assert.deepEqual(mergeInfo({ hk: { t: '標語', s: ['a'], L: ['zh-Hant'], pl: '1～2' }, jp: { s: ['j:x'], L: ['ja'], pl: '1～4', plo: '2～8', pub: '任天堂' } }), { t: '標語', s: ['a'], L: { h: ['zh-Hant'], j: ['ja'] }, pub: '任天堂', pl: '1～2', src: 'hj' });
  assert.equal(mergeInfo({}), null);
  assert.equal(mergeInfo({ hk: {} }), null, '什麼都沒讀到時不輸出');
  assert.equal(parseHkTitlePage(page.replace(', <span>中文 (繁體字)</span>', '').replace('"HAC"', '"BEE"')).zh, 0);
  assert.equal(parseHkTitlePage(page.replace('"HAC"', '"BEE"')).plat, 2);
  assert.equal(parseHkTitlePage('<html><head><title>找不到指定的頁面。｜任天堂</title></head><body></body></html>'), null, '找不到頁面時不能把頁面標題當成遊戲名稱');
  assert.equal(parseHkTitlePage('<html><head><title>任天堂</title></head><body></body></html>'), null);

  const unit = (id, hw, zh) => `<div class="ncmn-softUnit ncmn-softUnit--list"><a href="https://ec.nintendo.com/HK/zh/titles/${id}" class="ncmn-u-linkbox"><div class="ncmn-softUnit__thumb ncmn-softUnit__thumb"><div class="ncmn-thumb" style="background-image:url(https://images.ctfassets.net/o5v89n4kg6h4/${id}ff/f2/a4b8.jpg?w=400&amp;fm=webp)"></div></div><div class="ncmn-softUnit__main"><div class="ncmn-softUnit__name">遊戲 ${id}</div></div><div class="ncmn-softUnit__status"><div class="ncmn-softUnit__sub"><div class="ncmn-softUnit__hardware">${hw}</div><div class="ncmn-softUnit__release">2025.10.2</div></div>${zh ? '<div class="ncmn-softUnit__language"><img src="/hk/assets/img/support_cn_tc.svg" alt="對應中文"/></div>' : ''}</div></a></div>`;
  const list = parseHkSoftwarePage(unit(70010000104190, 'Nintendo Switch', true) + unit(70010000082221, 'Nintendo Switch 2', false) + '<a href="https://www.pokemon.co.jp/ex/">別的連結</a>');
  assert.deepEqual(list, [
    { off: 104190, name: '遊戲 70010000104190', img: 'https://images.ctfassets.net/o5v89n4kg6h4/70010000104190ff/f2/a4b8.jpg', plat: 1, zh: 1 },
    { off: 82221, name: '遊戲 70010000082221', img: 'https://images.ctfassets.net/o5v89n4kg6h4/70010000082221ff/f2/a4b8.jpg', plat: 2, zh: -1 },
  ]);

  const legacy = parseHkLegacy(JSON.stringify([
    { title: '哆啦A夢 牧場物語', lang: 'CN', thumb_img: 'HAC-P-A2PDD.jpg', link: 'https://store.nintendo.com.hk/70010000049989' },
    { title: '日文版遊戲', lang: 'JP', thumb_img: '../../etc/passwd', link: 'https://ec.nintendo.com/HK/zh/titles/70010000057568' },
    { title: '連到日本商店的', lang: 'CN', link: 'https://ec.nintendo.com/JP/ja/titles/70010000000039' },
    { title: '盒裝版', lang: 'CN', link: '/switch/x/store/' },
  ]), 'https://www.nintendo.com/tw/software/img/bnr/');
  assert.deepEqual(legacy, [
    { off: 49989, name: '哆啦A夢 牧場物語', img: '', thumb: 'https://www.nintendo.com/tw/software/img/bnr/HAC-P-A2PDD.jpg', plat: 1, zh: 1 },
    { off: 57568, name: '日文版遊戲', img: '', thumb: '', plat: 1, zh: 0 },
  ]);
  assert.equal(parseHkLegacy(JSON.stringify([{ title: 'x', thumb_img: 'a.jpg', link: 'https://store.nintendo.com.hk/70010000049989' }]))[0].thumb, '', '沒給圖片資料夾時不猜網址');
  assert.equal(packImg('https://www.nintendo.com/tw/software/img/bnr/HAC-P-A2PDD.jpg'), 't:HAC-P-A2PDD.jpg');
  assert.equal(unpackImg('t:HAC-P-A2PDD.jpg'), 'https://www.nintendo.com/tw/software/img/bnr/HAC-P-A2PDD.jpg');
  assert.equal(packImg('https://assets.nintendo.eu/image/private/f_auto,q_auto,w_500/otetrsuyeezkzywpsg4h'), 'a:otetrsuyeezkzywpsg4h');
  assert.deepEqual(parseHkLegacy('<html>不是 JSON</html>'), []);
});

test('每次查詢有上限：一次查不完會記住進度，下次接著查，最後結果一樣完整', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const dirs = await tmpDirs();
  const env = { ...ENV, PRICE_REQUESTS: '300' };
  let meta = null;
  let runs = 0;
  let firstNotes = null;
  let total = 0;
  for (; runs < 30; runs++) {
    const world = createWorld({ now });
    meta = await run({ http: fastHttp(world), ...dirs, aliases, now, log: () => {}, env });
    assert.ok(world.calls['api.ec.nintendo.com'] <= 300, '不能超過每次的查詢上限');
    total += world.calls['api.ec.nintendo.com'];
    if (runs === 0) {
      firstNotes = meta.status.notes;
      const ids = await readJson(path.join(dirs.stateDir, 'ids.json'));
      assert.ok(ids.hk.cursor > 0, '第一次沒掃完，要記住掃到哪');
      assert.ok(meta.countries.find((c) => c.cc === 'GB').n > 10, '已經查到的地區先放上去');
    }
    if (!meta.status.notes.length) break;
  }
  assert.ok(firstNotes.length > 0 && /補齊中/.test(firstNotes[0]), '沒查完時要留下說明');
  assert.ok(runs >= 2 && runs < 30, `應該分好幾次才查完（實際 ${runs + 1} 次）`);
  assert.ok(meta.countries.every((c) => c.ok));
  const world = createWorld({ now });
  const tw = await readJson(path.join(dirs.outDir, 'sale', 'TW.json'));
  assert.equal(tw.items.length, world.games.filter((g) => g.tw && g.sale.tw).length, '補齊後臺灣的特價清單要完整');
  const key = 'e' + world.games[0].ids.eu.toString(36);
  let entry = null;
  for (let i = 0; i < meta.shards; i++) {
    const shard = await readJson(path.join(dirs.outDir, 'cmp', i + '.json'));
    if (shard[key]) entry = shard[key];
  }
  assert.equal(Object.keys(entry.c).length, 22, '補齊後 22 個地區都要有價格');
  assert.ok(total > 800);
});

test('價格介面開始拒絕連線時：馬上停手、放上已經查到的部分，下次接著查', async () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const dirs = await tmpDirs();
  const logs = [];
  const w1 = createWorld({ now, priceBlockAfter: 40 });
  const h1 = createHttp({ fetchImpl: w1.fetchImpl, defaults: { concurrency: 8, gapMs: 0 }, sleep: async () => {}, retries: 2, log: (x) => logs.push(x) });
  const m1 = await run({ http: h1, ...dirs, aliases, now, log: () => {}, env: ENV });
  assert.ok(w1.calls['api.ec.nintendo.com'] <= 40 + 12, `被拒絕後不能一直送（實際送了 ${w1.calls['api.ec.nintendo.com']} 次）`);
  assert.ok(m1.status.warnings.some((w) => /拒絕連線/.test(w)));
  assert.ok(m1.status.notes.length > 0);
  assert.ok(m1.countries.find((c) => c.cc === 'GB').n > 10);
  assert.ok(logs.some((x) => /HTTP 403/.test(x)), '第一次被拒絕時要把對方的回應記下來');

  const w2 = createWorld({ now });
  const m2 = await run({ http: fastHttp(w2), ...dirs, aliases, now, log: () => {}, env: ENV });
  assert.deepEqual(m2.status.notes, []);
  assert.ok(m2.countries.every((c) => c.ok && c.n > 0));
});
