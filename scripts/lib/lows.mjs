// 歷史低價：每款商品在每個地區記一筆
//   [紀錄以來最低價, 那天, 這一波特價之前的最低價, 那天, 這一波的代號]
// 「之前最低」在新的一波特價開始時凍結，這一波期間不再動；沒在特價時就等於紀錄以來最低價。
// 標籤拿現在的特價跟「之前最低」比：更低是新史低，一樣是平史低。
export const NONE = -1; // 之前最低不知道（開始記錄時就已經在特價）

const EPS = 1e-6; // 有小數的幣別，算出來可能差一點點
const lt = (a, b) => a < b - EPS;
const eq = (a, b) => Math.abs(a - b) <= EPS;

// 記下這次看到的價格，回傳新的紀錄。
// e：原本的紀錄（沒有就不給；舊的紀錄只有前兩欄）。cur：現在要付的價格。day：今天是 1970 年起第幾天。
// wave：特價中＝這一波的代號（特價開始時間；官方沒給時間就用 1），沒特價＝0。
// waveDay：這一波開始那天（不知道＝0），只有轉換舊紀錄時用到。
export function track(e, cur, day, wave, waveDay = 0) {
  if (!e) return wave ? [cur, day, NONE, 0, wave] : [cur, day, cur, day, 0];
  let [low, lowDay, base, baseDay, at] = e;
  if (e.length < 5) {
    // 舊紀錄：最低價跟現價一樣時，要確定它是這一波開始之前就有的，才算「之前」
    const before = !wave || !eq(low, cur) || (waveDay > 0 && lowDay < waveDay);
    [base, baseDay, at] = before ? [low, lowDay, wave] : [NONE, 0, wave];
  } else if (wave && wave !== at) {
    [base, baseDay, at] = [low, lowDay, wave]; // 新的一波：到上一次為止的最低價
  }
  if (lt(cur, low)) [low, lowDay] = [cur, day];
  if (!wave) [base, baseDay, at] = [low, lowDay, 0];
  return [low, lowDay, base, baseDay, at];
}

// 0＝不標、1＝平史低、2＝新史低。
// base：這一波之前的最低價；sale：現在的特價（0＝沒在特價）；reg：現在的原價。
// 之前要看過比原價便宜的價格才有得比，不然每款遊戲第一次特價都會被標。
export function lowFlag(base, sale, reg) {
  if (!(sale > 0) || !(base >= 0) || !lt(base, reg)) return 0;
  return lt(sale, base) ? 2 : eq(sale, base) ? 1 : 0;
}
