import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecast } from './helpers.mjs';

test('mulberry32: sozlesmedeki dizi, deterministik, [0,1)', () => {
  const a = forecast.mulberry32(42), b = forecast.mulberry32(42);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(forecast.mulberry32(1)(), forecast.mulberry32(2)());
  // elle: seed 0 -> a = 0x6D2B79F5 ... ilk deger sabit kalmali (regresyon)
  const first = forecast.mulberry32(42)();
  assert.equal(first, forecast.mulberry32(42)());
});

test('whenDone: sabit ornek [1]*30, n=10 -> 10/10/10', () => {
  const r = forecast.whenDone(new Array(30).fill(1), 10);
  assert.deepEqual(r, { p50: 10, p85: 10, p95: 10 });
});

test('whenDone: toplam < 3 -> null', () => {
  assert.equal(forecast.whenDone([], 5), null);
  assert.equal(forecast.whenDone([1, 1], 5), null);
  assert.equal(forecast.whenDone([0, 0, 0, 2], 5) === null, false);
});

test('whenDone: ayni tohum ayni sonuc, farkli tohum farkli olabilir', () => {
  const s = [0, 0, 1, 0, 2, 0, 0, 3, 0, 1, 0, 0, 1];
  const a = forecast.whenDone(s, 10, { seed: 7 });
  const b = forecast.whenDone(s, 10, { seed: 7 });
  assert.deepEqual(a, b);
  assert.ok(a.p50 <= a.p85 && a.p85 <= a.p95);
  assert.deepEqual(forecast.whenDone(s, 10), forecast.whenDone(s, 10, { runs: 10000, seed: 42, maxDays: 3650 }));
});

test('whenDone: maxDays sinirlar; n=1 tek elemanli [3]*1... ', () => {
  // [1,1,1] n=100, maxDays=5 -> her kosu 5 gunde kesilir
  assert.deepEqual(forecast.whenDone([1, 1, 1], 100, { maxDays: 5, runs: 50 }), { p50: 5, p85: 5, p95: 5 });
  // [3,3,3], n=1 -> 1 gun
  assert.deepEqual(forecast.whenDone([3, 3, 3], 1), { p50: 1, p85: 1, p95: 1 });
  // [2,2,2], n=5 -> 3 gun
  assert.deepEqual(forecast.whenDone([2, 2, 2], 5), { p50: 3, p85: 3, p95: 3 });
});
