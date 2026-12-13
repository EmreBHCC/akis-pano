// A3: percentile en yakın sıra yöntemi; boş dizi null. Ayrıca cycleStats (90 gün penceresi, arşivliler dahil).
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, eq } from '../lib/assert.mjs';
import { buildMain, A3_PERCENTILE, A3_STATS, A3_STATS_14, NOW } from '../fixtures/akis-fixtures.mjs';

test('A3: percentile tablosu ve girdiyi değiştirmeme', () => {
  const M = api('metrics', ['percentile']);
  const c = collector();
  for (const [vals, p, exp] of A3_PERCENTILE) {
    const copy = [...vals];
    c.eq(M.percentile(vals, p), exp, `percentile(${JSON.stringify(vals)}, ${p})`);
    c.eq(vals, copy, 'percentile girdi dizisini değiştirdi');
  }
  c.done();
});

test('A3: cycleStats fikstürü', () => {
  const M = api('metrics', ['cycleStats']);
  const ws = buildMain();
  const c = collector();
  for (const [key, e] of Object.entries(A3_STATS)) {
    const s = M.cycleStats(ws, key === 'null' ? null : key, NOW, 90);
    c.eq({ n: s.n, p50: s.p50, p85: s.p85, p95: s.p95 }, { n: e.n, p50: e.p50, p85: e.p85, p95: e.p95 }, `cycleStats(${key}) özet`);
    if (e.ids) {
      const got = [...s.items].sort((x, y) => x.cardId.localeCompare(y.cardId)).map((i) => [i.cardId, i.days]);
      const want = e.ids.map((id, i) => [id, e.days[i]]).sort((x, y) => x[0].localeCompare(y[0]));
      c.eq(got, want, `cycleStats(${key}) items`);
    }
  }
  const s14 = M.cycleStats(ws, null, NOW, 14);
  c.eq({ n: s14.n, p50: s14.p50, p85: s14.p85, p95: s14.p95 }, A3_STATS_14, 'cycleStats(null, days=14)');
  const s1 = M.cycleStats(ws, 'b_1', NOW, 1);
  c.eq({ n: s1.n, p50: s1.p50, p85: s1.p85, p95: s1.p95, items: s1.items }, { n: 0, p50: null, p85: null, p95: null, items: [] }, 'cycleStats(b_1, days=1) boş pencere');
  c.done();
});

test('A3: arşivli kart cycleStats içinde sayılır (K8)', () => {
  const M = api('metrics', ['cycleStats']);
  const ws = buildMain();
  const s = M.cycleStats(ws, 'b_1', NOW, 90);
  eq(s.items.some((i) => i.cardId === 'K8'), true, 'arşivli K8 cycleStats.items içinde');
});
