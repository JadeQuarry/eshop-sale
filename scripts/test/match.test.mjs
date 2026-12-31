// 跨區配對：同一款遊戲要合在一起，不同的不能湊在一起。名稱和編號都取自真實的清單。 執行：npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGroups, mixedTitle } from '../lib/match.mjs';
import { soundsLike } from '../lib/sound.mjs';

// ['us', 編號, 名稱, 主機（預設 1）, 截圖, 官方識別碼]
const make = (rows, report) => {
  const by = { eu: [], us: [], hk: [], jp: [] };
  for (const [fam, off, name, plat = 1, shots = [], aid = ''] of rows) by[fam].push({ fam, off, name, img: '', plat, zh: -1, shots: shots.map((c) => c.repeat(64)), aid });
  const groups = buildGroups(by, {}, report);
  return (...ids) => { // 這幾筆是不是都在同一組，而且那一組沒有別的
    const g = groups.find((x) => x.recs[ids[0].slice(0, 2)]?.off === Number(ids[0].slice(2)));
    return Object.values(g.recs).map((r) => r.fam + r.off).sort().join() === [...ids].sort().join();
  };
};

test('官方識別碼一樣的就是同一款，名稱完全不像也一樣；識別碼比名稱優先', () => {
  const same = make([
    ['eu', 40542, 'Arcade Archives KURIKINTON', 1, [], 'a1'], ['us', 40541, 'Arcade Archives Kurikinton'], ['jp', 40540, 'アーケードアーカイブス 功里金団', 1, [], 'a1'],
    ['eu', 32912, 'City Bus Driving Simulator', 1, [], 'b1'], ['eu', 75030, 'City Bus Driver Simulator', 1, [], 'b2'], ['hk', 75037, 'City Bus Driving Simulator', 1, [], 'b2'],
    ['eu', 54731, 'Slave Zero X', 1, [], 'c1'], ['hk', 75364, 'Slave Zero X《零號奴隸X》', 1, [], 'c2'],
  ]);
  assert.ok(same('eu40542', 'us40541', 'jp40540'), '美國沒有識別碼，靠名稱接上');
  assert.ok(same('eu75030', 'hk75037') && same('eu32912'), '名稱一樣、識別碼不一樣的，跟著識別碼走');
  assert.ok(same('eu54731', 'hk75364'), '各區分開發行、識別碼不同的，還是靠名稱');
});

test('同一個識別碼有好幾種商品（一般版、豪華版、另一台主機）時，各配各的', () => {
  const same = make([
    ['eu', 62316, 'THE KING OF FIGHTERS XIII GLOBAL MATCH Standard Edition', 1, [], 'a1'], ['hk', 62313, 'THE KING OF FIGHTERS XIII GLOBAL MATCH', 1, [], 'a1'], ['hk', 74451, 'THE KING OF FIGHTERS XIII GLOBAL MATCH 豪華版', 1, [], 'a1'],
    ['eu', 30780, 'A-Train: All Aboard! Tourism', 1, [], 'b1'], ['hk', 30778, 'A列車：開始吧 觀光開發計畫', 1, [], 'b1'], ['hk', 104150, 'A列車：開始吧 觀光開發計畫 Nintendo Switch 2 Edition', 2, [], 'b1'],
    ['eu', 97435, 'SPLIT FICTION', 2, [], 'c1'], ['hk', 97012, '《雙影奇境》- 好友通行證', 2, [], 'c1'], ['hk', 97437, '雙影奇境', 2, [], 'c1'],
    ['eu', 47209, 'Circa Infinity Ultimate Edition', 1, [], 'd1'], ['hk', 47206, '環無窮大 終極版', 1, [], 'd1'],
    // 「with 威力加強版」這種從版本字看不出來的：同一批登記的編號會緊鄰
    ['hk', 52955, '信長之野望･新生', 1, [], 'h1'], ['jp', 32612, '信長の野望･新生', 1, [], 'h1'], ['hk', 62690, '信長之野望･新生 with 威力加強版', 1, [], 'h1'], ['jp', 62660, '信長の野望･新生 with パワーアップキット', 1, [], 'h1'],
    // 三款合在一起賣的，用的是第一款的識別碼
    ['hk', 15950, '蘿樂娜的鍊金工房 ～亞蘭德之鍊金術士～ DX', 1, [], 'f1'], ['jp', 12026, 'ロロナのアトリエ ～アーランドの錬金術士～ DX', 1, [], 'f1'], ['jp', 12905, 'アトリエ ～アーランドの錬金術士１・２・３～ DX', 1, [], 'f1'],
    ['hk', 26353, '愛夏的鍊金工房 ～黃昏大地之鍊金術士～ DX', 1, [], 'g1'], ['jp', 21543, 'アーシャのアトリエ ～黄昏の大地の錬金術士～ DX', 1, [], 'g1'], ['jp', 25791, 'アトリエ ～黄昏の錬金術士 トリロジー～ DX', 1, [], 'g1'],
    // 日本的清單把 Switch 2 Edition 標成 Switch，而且後面還接著附的內容
    ['eu', 68689, 'Super Mario Bros. Wonder', 1, [], 'e1'], ['eu', 115568, 'Super Mario Bros. Wonder – Nintendo Switch 2 Edition + Meetup in Bellabel Park', 2, [], 'e1'],
    ['jp', 115566, 'スーパーマリオブラザーズ ワンダー Nintendo Switch 2 Edition + みんなでリンリンパーク', 1, [], 'e1'],
  ]);
  assert.ok(same('eu115568', 'jp115566') && same('eu68689'), 'Switch 2 Edition 後面接著別的字也認得出來');
  const rdr = make([['eu', 112775, 'Red Dead Redemption: Nintendo Switch 2™ Edition', 2], ['us', 112715, 'Red Dead Redemption Nintendo Switch 2 Edition', 2]]);
  assert.ok(rdr('eu112775', 'us112715'), '™ 寫在 2 後面也是同一種寫法');
  assert.ok(same('eu62316', 'hk62313') && same('hk74451'), '一般版對一般版');
  assert.ok(same('eu30780', 'hk30778') && same('hk104150'), 'Switch 2 版自己一組');
  assert.ok(same('eu97435', 'hk97437') && same('hk97012'), '好友通行證是另一個商品，不跟本體配');
  assert.ok(same('hk62690', 'jp62660') && same('hk52955', 'jp32612'), '版本字看不出來的，選編號最近的');
  assert.ok(same('eu47209', 'hk47206'), '兩邊都只有一種時，版本的寫法不一樣沒關係');
  assert.ok(same('hk15950', 'jp12026') && same('jp12905') && same('hk26353', 'jp21543') && same('jp25791'), '單款對單款，不對三款合輯');
});

test('好友通行證跟本體用同一個識別碼：通行證配通行證、本體配本體，編號交錯也不會配反', () => {
  // 《雙影奇境》：日本的通行證（95421）比本體（96944）早登記很多，港臺的通行證（97012）離日本的本體反而最近
  const same = make([
    ['eu', 97435, 'SPLIT FICTION', 2, [], 'c1'], ['us', 97434, 'Split Fiction', 2], ['us', 95422, 'Split Fiction Friends Pass', 2],
    ['hk', 97012, "《雙影奇境》- 好友通行證（ Split Fiction - Friend's Pass )", 2, [], 'c1'], ['hk', 97437, '雙影奇境', 2, [], 'c1'],
    ['jp', 95421, '「スプリット・フィクション」 - フレンドパス', 2, [], 'c1'], ['jp', 96944, 'スプリット・フィクション', 2, [], 'c1'],
    // 這兩款本來就配對了（編號剛好沒有交錯），不能改壞
    ['hk', 121109, '雙人成行 (It Takes Two)', 2, [], 'd1'], ['jp', 121108, 'It Takes Two', 2, [], 'd1'],
    ['hk', 136132, "《雙人成行》── 好友通行證 (It Takes Two - Friend's Pass)", 2, [], 'd1'], ['jp', 136130, '「It Takes Two」 - フレンドパス', 2, [], 'd1'],
    ['hk', 82986, 'LEGO® Voyagers', 1, [], 'e1'], ['jp', 82984, 'LEGO® Voyagers', 1, [], 'e1'],
    ['hk', 105198, 'LEGO® Voyagers Friend’s Pass Edition', 1, [], 'e1'], ['jp', 105196, 'LEGO® Voyagers Friend’s Pass Edition', 1, [], 'e1'],
  ]);
  assert.ok(same('eu97435', 'us97434', 'hk97437', 'jp96944'), '本體：歐洲、美國、港臺、日本同一組');
  assert.ok(same('us95422', 'hk97012', 'jp95421'), '好友通行證：美國、港臺、日本同一組，不混進本體');
  assert.ok(same('hk121109', 'jp121108') && same('hk136132', 'jp136130'), '《雙人成行》照舊');
  assert.ok(same('hk82986', 'jp82984') && same('hk105198', 'jp105196'), 'LEGO Voyagers 照舊');
  // 只有港臺和日本（歐洲沒有這一款）也一樣
  const two = make([
    ['hk', 97012, "《雙影奇境》- 好友通行證（ Split Fiction - Friend's Pass )", 2, [], 'c1'], ['hk', 97437, '雙影奇境', 2, [], 'c1'],
    ['jp', 95421, '「スプリット・フィクション」 - フレンドパス', 2, [], 'c1'], ['jp', 96944, 'スプリット・フィクション', 2, [], 'c1'],
  ]);
  assert.ok(two('hk97437', 'jp96944') && two('hk97012', 'jp95421'));
  // 港臺也有寫成「朋友通行證」的。這一款實際上本體和通行證的識別碼不同；這裡故意給同一個，確認各種寫法都認得
  const orb = make([
    ['hk', 98977, '軌道雙子星', 2, [], 'o1'], ['jp', 98975, 'オービタルズ Orbitals', 2, [], 'o1'],
    ['hk', 119635, '軌道雙子星：全球朋友通行證', 2, [], 'o1'], ['jp', 119633, 'オービタルズ Orbitals：グローバルフレンドパス', 2, [], 'o1'],
  ]);
  assert.ok(orb('hk98977', 'jp98975') && orb('hk119635', 'jp119633'), '「朋友通行證」也是通行證');
});

test('「I & II」拿掉 & 之後不能當成「III」', () => {
  const same = make([['eu', 101279, 'Alphadia III'], ['hk', 70074, 'Alphadia I & II'], ['eu', 500, 'Rock & Roll'], ['hk', 503, 'Rock Roll'], ['eu', 14375, 'Jamestown+'], ['us', 14376, 'Jamestown Plus']]);
  assert.ok(same('eu101279') && same('hk70074'));
  assert.ok(same('eu500', 'hk503'), '一般的 & 有寫沒寫都算一樣');
  assert.ok(same('eu14375', 'us14376'), '美國的名稱是從網址來的，+ 會寫成 Plus');
});

test('中日文旁邊並排英文名的，跟別區合成同一款；兩種主機的版本各自一組', () => {
  const same = make([
    ['us', 14724, 'Hogwarts Legacy'], ['us', 95417, 'Hogwarts Legacy', 2],
    ['hk', 62280, '霍格華茲的傳承 Hogwarts Legacy'], ['hk', 95420, '霍格華茲的傳承Hogwarts Legacy', 2],
    ['jp', 62278, 'ホグワーツ・レガシー Hogwarts Legacy'], ['jp', 95416, 'ホグワーツ・レガシー Hogwarts Legacy', 2],
    ['us', 7275, 'Figment'], ['hk', 39725, 'Figment'], ['jp', 16618, 'Figment（フィグメント）'], ['jp', 138606, 'Figment', 2],
    ['us', 1618, 'Octopath Traveler'], ['us', 58124, 'Octopath Traveler II'], ['us', 99999, 'OCTOPATH TRAVELER + OCTOPATH TRAVELER II Bundle'],
    ['hk', 21223, 'OCTOPATH TRAVELER 歧路旅人'], ['hk', 58126, '歧路旅人II OCTOPATH TRAVELER II'],
  ]);
  assert.ok(same('us14724', 'hk62280', 'jp62278'), 'Switch 版');
  assert.ok(same('us95417', 'hk95420', 'jp95416'), 'Switch 2 版');
  assert.ok(same('us7275', 'hk39725', 'jp16618'), '日本的 Switch 版要對到 Switch 版');
  assert.ok(same('jp138606'), '別區沒有的 Switch 2 版自己一組');
  assert.ok(same('us1618', 'hk21223'), '有組合包不影響');
  assert.ok(same('us58124', 'hk58126'), '中文名後面帶著第幾代');
});

test('並排的中日文是副標題、版本或別的遊戲時，不湊在一起', () => {
  const same = make([
    ['us', 60000, 'Pine'], ['us', 120000, 'Pine: A Story of Loss'], ['jp', 120436, 'Pine: 喪失の物語'],
    ['us', 73000, 'Re:Fresh'], ['jp', 1501, '上海 Refresh'], ['hk', 25524, '上海 Refresh'],
    ['us', 66000, 'Golf'], ['jp', 132257, '机でGOLF'],
    ['us', 4000, 'BLAZBLUE CROSS TAG BATTLE'], ['jp', 10703, 'BLAZBLUE CROSS TAG BATTLE 特別体験版'],
    ['us', 34000, 'NINJA GAIDEN: Master Collection'], ['hk', 34647, 'NINJA GAIDEN: Master Collection 數位豪華版'],
    ['us', 9000, 'Yooka-Laylee'], ['us', 28000, 'Yooka-Laylee and the Impossible Lair'], ['jp', 28338, 'Yooka-Layleeとインポッシブル迷宮'],
    ['eu', 94559, 'God Wars'], ['hk', 12582, 'GOD WARS THE COMPLETE LEGEND'], ['jp', 7551, 'GOD WARS 日本神話大戦'], // 同名的另一款；副標題裡的 COMPLETE 不是「完全版」
  ]);
  for (const id of ['jp120436', 'jp1501', 'hk25524', 'jp132257', 'jp10703', 'hk34647', 'jp28338', 'jp7551']) assert.ok(same(id), id + ' 要自己一組');
});

test('同一個英文名有好幾個候選時，選最有把握的', () => {
  const same = make([
    ['us', 20000, 'CRYSTAR'], ['jp', 16569, 'CRYSTAR -クライスタ-　（デジタルアートブック付き版）'], ['jp', 16532, 'CRYSTAR -クライスタ-'],
    ['us', 45000, 'even if TEMPEST'], ['jp', 45001, 'even if TEMPEST 宵闇にかく語りき魔女'], ['jp', 74659, 'even if TEMPEST 連なるときの暁'],
    ['us', 878, 'Picross S'], ['us', 65386, 'PICROSS S+'], ['hk', 65384, 'PICROSS S+'], ['hk', 30033, 'PICROSS S'],
  ]);
  assert.ok(same('us20000', 'jp16532') && same('jp16569'), '附美術集的是另一個商品');
  assert.ok(same('us45000', 'jp45001') && same('jp74659'), '續篇不能佔走本篇的位子');
  assert.ok(same('us878', 'hk30033') && same('us65386', 'hk65384'), '名稱一樣的，選編號最近的');
});

test('整個都是日文的名稱：唸法像、編號又緊鄰才合', () => {
  const same = make([
    ['us', 102602, 'Monster Hunter Wilds', 2], ['hk', 102605, 'Monster Hunter Wilds', 2], ['jp', 102604, 'モンスターハンターワイルズ', 2],
    ['us', 20726, 'Superhot'], ['eu', 20724, 'SUPERHOT'], ['jp', 20723, '忍スピリッツS 真田獣勇士伝'],
    ['us', 500, 'Dunk Trickster'], ['jp', 509, 'ダンクトリックスターツー'],
    ['us', 700, 'Fruit Ninja'], ['jp', 90000, 'フルーツニンジャ'],
    ['us', 800, 'Dragon Hills 2'], ['jp', 801, 'ドラゴンヒルズ'],
    ['us', 900, 'Bounty Battle Deluxe Edition'], ['jp', 901, 'バウンティバトル'],
  ]);
  assert.ok(same('us102602', 'hk102605', 'jp102604'));
  assert.ok(same('jp20723'), '唸法只有一點像');
  assert.ok(same('jp90000'), '唸法一樣，但編號差很遠');
  assert.ok(same('jp801'), '第幾代不一樣');
  assert.ok(same('jp901'), '版本不一樣');
});

test('港台和日本的官方截圖一樣', () => {
  const same = make([
    ['hk', 39410, '戰國無雙５', 1, ['a', 'b']], ['jp', 29085, '戦国無双５', 1, ['a', 'b', 'c']],
    ['hk', 1, 'THE KING OF FIGHTERS XIII GLOBAL MATCH 豪華版', 1, ['d', 'e']], ['jp', 2, 'ザ・キング・オブ・ファイターズ XIII', 1, ['d', 'e']],
    ['hk', 40000, '夏莉的鍊金工房 DX', 1, ['f']], ['jp', 60000, '黄昏の錬金術士 トリロジー DX', 1, ['f']],
    ['hk', 300, '飛禽律師之事件簿', 1, ['0']], ['jp', 301, '鳥類弁護士の事件簿', 1, ['0']],
  ]);
  assert.ok(same('hk39410', 'jp29085'), '兩張以上一樣');
  assert.ok(same('hk1') && same('jp2'), '一般版和豪華版的截圖一樣，但不是同一個商品');
  assert.ok(same('hk40000') && same('jp60000'), '只有一張一樣、編號又差很遠的，可能是系列共用的圖');
  assert.ok(same('hk300', 'jp301'), '只有一張一樣，但編號緊鄰');
});

test('靠日本版搭橋：港台跟日本的截圖一樣、日本跟美國的唸法一樣，三個合成一組；每一步都有紀錄', () => {
  const report = [];
  const same = make([['us', 5000, 'Rusty Spout Rescue Adventure'], ['jp', 5001, 'ラスティ・スパウトレスキューアドベンチャー', 1, ['a', 'b']], ['hk', 11180, '生鏽水管救援大冒險', 1, ['a', 'b']]], report);
  assert.ok(same('us5000', 'jp5001', 'hk11180'));
  assert.deepEqual(report.map((r) => r[0]), ['日文唸法', '官方截圖']);
  const ids = [];
  make([['eu', 1, 'Such a Guy', 1, [], 'a1'], ['jp', 2, 'とあるヤツがいた', 1, [], 'a1']], ids);
  assert.deepEqual(ids.map((r) => [r[0], r[2]]), [['識別碼', 1]]);
});

test('名稱拆成英文和中日文兩部分', () => {
  const [a] = mixedTitle('MAGLAM LORD／魔劍物語');
  assert.deepEqual([a.en, a.rest, a.tail, a.apart, a.boxed], ['MAGLAM LORD', '魔劍物語', false, true, false]);
  assert.equal(mixedTitle('没落陰陽絵巻 - Tale of the fallen Onmyoji -').at(-1).en, 'Tale of the fallen Onmyoji');
  assert.equal(mixedTitle('《飛輪冠軍》 - Roller Champions').at(-1).boxed, true);
  assert.deepEqual(mixedTitle('Stardew Valley'), []);
  assert.deepEqual(mixedTitle('雙截龍4'), []);
});

test('唸法像不像', () => {
  for (const [en, ja] of [['Hogwarts Legacy', 'ホグワーツ・レガシー'], ['AI: THE SOMNIUM FILES', 'AI: ソムニウム ファイル'], ['Darksiders Genesis', 'ダークサイダーズ ジェネシス'], ['Through the Darkest of Times', 'スルー ザ ダーケスト オブ タイムズ']]) assert.ok(soundsLike(en, ja) >= 0.8, `${en} ${soundsLike(en, ja)}`);
  for (const [en, ja] of [['Pine', '喪失の物語'], ['Fairy Tail', 'ダンジョンズ'], ['Super Bomberman R', 'オンライン'], ['Severed', 'ショベルナイト']]) assert.ok(soundsLike(en, ja) < 0.7, `${en} ${soundsLike(en, ja)}`);
});
