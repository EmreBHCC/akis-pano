// A11: whenDone aynı tohumla aynı sonuç; [1]*30, n=10 → p50=p85=p95=10; toplam < 3 → null.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { eq, ok, show } from '../lib/assert.mjs';

test('A11: sabit örnek [1]*30, n=10 → 10/10/10', () => {
  const F = api('forecast', ['whenDone']);
  const r = F.whenDone(Array(30).fill(1), 10);
  eq(r && { p50: r.p50, p85: r.p85, p95: r.p95 }, { p50: 10, p85: 10, p95: 10 }, 'whenDone([1]*30, 10)');
});

test('A11: kesin sonuçlu örnekler (rastgelelikten bağımsız)', () => {
  const F = api('forecast', ['whenDone']);
  const q = (r) => r && { p50: r.p50, p85: r.p85, p95: r.p95 };
  eq(q(F.whenDone([3], 9)), { p50: 3, p85: 3, p95: 3 }, 'whenDone([3], 9): her gün +3 → 3 gün');
  eq(q(F.whenDone([1, 1, 1], 3)), { p50: 3, p85: 3, p95: 3 }, 'whenDone([1,1,1], 3)');
  eq(q(F.whenDone([1, 1, 1], 100, { maxDays: 5 })), { p50: 5, p85: 5, p95: 5 }, 'maxDays sınırı (5 gün)');
  eq(q(F.whenDone([1, 1, 1], 4, { runs: 50 })), { p50: 4, p85: 4, p95: 4 }, 'runs seçeneği');
});

test('A11: toplam < 3 → null', () => {
  const F = api('forecast', ['whenDone']);
  for (const s of [[], [0], [0, 0, 0], [1, 1], [2], [0, 1, 1]]) eq(F.whenDone(s, 5), null, `whenDone(${JSON.stringify(s)}, 5)`);
});

test('A11: aynı tohum aynı sonuç; sıralı yüzdelikler; tohum seçeneği', () => {
  const F = api('forecast', ['whenDone']);
  const s = [0, 0, 1, 2, 0, 3, 1, 0, 0, 2, 1, 0, 4, 0, 1];
  const a = F.whenDone(s, 12), b = F.whenDone(s, 12);
  eq(a, b, 'aynı girdi iki çağrıda');
  const c = F.whenDone(s, 12, { seed: 42, runs: 10000 });
  eq(a, c, 'varsayılanlar seed=42, runs=10000');
  ok(a.p50 <= a.p85 && a.p85 <= a.p95 && a.p50 >= 3, `p50<=p85<=p95 ve >= 3 gün olmalı: ${show(a)}`); // en büyük örnek 4 → en az 12/4 = 3 gün
  const d = F.whenDone(s, 12, { seed: 7 });
  ok(d && d.p50 > 0, 'başka tohumla da sonuç döner');
  eq(F.whenDone(s, 12, { seed: 7 }), d, 'seed=7 iki çağrıda aynı');
});
