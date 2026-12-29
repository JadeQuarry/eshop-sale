// 新史低／平史低的規則。 執行：node --test scripts/test/lows.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { NONE, track, lowFlag } from '../lib/lows.mjs';

test('新商品：沒特價的，之前最低就是現在的價格；特價中的，沒有之前的價格可以比', () => {
  assert.deepEqual(track(undefined, 100, 5, 0), [100, 5, 100, 5, 0]);
  assert.deepEqual(track(undefined, 60, 5, 900), [60, 5, NONE, 0, 900]);
});

test('同一波特價再更新一次：紀錄不變，不會因為「上次也是這個價錢」就有之前最低', () => {
  assert.deepEqual(track([60, 5, NONE, 0, 900], 60, 6, 900), [60, 5, NONE, 0, 900]);
  assert.deepEqual(track([60, 5, 80, 2, 900], 60, 6, 900), [60, 5, 80, 2, 900]);
});

test('同一波裡又降價：最低價跟著降，之前最低不動', () => {
  assert.deepEqual(track([60, 5, 80, 2, 900], 50, 7, 900), [50, 7, 80, 2, 900]);
});

test('特價結束：這一波的價格變成之後要比的「之前最低」', () => {
  assert.deepEqual(track([60, 5, NONE, 0, 900], 100, 9, 0), [60, 5, 60, 5, 0]);
});

test('新的一波：凍結到上一次為止的最低價', () => {
  assert.deepEqual(track([60, 5, 60, 5, 0], 60, 20, 2000), [60, 5, 60, 5, 2000], '同價');
  assert.deepEqual(track([60, 5, 60, 5, 0], 50, 20, 2000), [50, 20, 60, 5, 2000], '更低');
  assert.deepEqual(track([60, 5, 60, 5, 0], 70, 20, 2000), [60, 5, 60, 5, 2000], '比較貴');
});

test('背靠背的兩波（沒看到中間恢復原價）：上一波的價格算之前最低', () => {
  assert.deepEqual(track([60, 5, NONE, 0, 900], 55, 12, 1500), [55, 12, 60, 5, 1500]);
  assert.deepEqual(track([60, 5, NONE, 0, 900], 60, 12, 1500), [60, 5, 60, 5, 1500]);
});

test('舊紀錄只有最低價與日期：照當時能確定的轉換', () => {
  assert.deepEqual(track([60, 5], 100, 9, 0), [60, 5, 60, 5, 0], '現在沒特價');
  assert.deepEqual(track([50, 3], 60, 9, 900, 8), [50, 3, 50, 3, 900], '特價中，以前更便宜過');
  assert.deepEqual(track([60, 3], 60, 9, 900, 8), [60, 3, 60, 3, 900], '同價，而且最低價是這一波開始之前就有的');
  assert.deepEqual(track([60, 8], 60, 9, 900, 8), [60, 8, NONE, 0, 900], '同價，但分不出是不是這一波才出現的');
  assert.deepEqual(track([60, 3], 60, 9, 1, 0), [60, 3, NONE, 0, 1], '不知道這一波哪天開始');
  assert.deepEqual(track([80, 3], 60, 9, 900, 8), [60, 9, 80, 3, 900], '這次才看到的新低價：在它之前的最低就是舊的最低價');
});

test('標籤：要有之前的特價紀錄可以比才標', () => {
  assert.equal(lowFlag(NONE, 60, 100), 0, '沒有之前最低');
  assert.equal(lowFlag(100, 60, 100), 0, '之前只看過原價');
  assert.equal(lowFlag(120, 60, 100), 0, '之前最低比現在的原價還高（原價調降過）');
  assert.equal(lowFlag(60, 60, 100), 1, '平史低');
  assert.equal(lowFlag(60, 50, 100), 2, '新史低');
  assert.equal(lowFlag(60, 70, 100), 0, '之前更便宜');
  assert.equal(lowFlag(60, 0, 100), 0, '沒在特價');
  assert.equal(lowFlag(undefined, 60, 100), 0);
});

test('標籤：有小數的幣別，差一點點誤差也算相等', () => {
  assert.equal(lowFlag(14.99, 0.1 + 14.89, 29.99), 1);
  assert.equal(lowFlag(14.99, 14.99 + 1e-9, 29.99), 1);
  assert.equal(lowFlag(14.99, 14.98, 29.99), 2);
  assert.equal(lowFlag(29.99 - 1e-9, 14.99, 29.99), 0, '之前最低其實就是原價');
});
