// A5: cfd sayım matrisi fikstüre eşit (silinmiş sütundaki kartlar sayılmaz, arşivliler dahil).
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, ok } from '../lib/assert.mjs';
import { buildMain, NOW, t, A5_B2, A5_B1 } from '../fixtures/akis-fixtures.mjs';

function cmp(r, spec, ids, c, label) {
  ok(r && Array.isArray(r.days) && r.counts && Array.isArray(r.columns), `${label}: {days, columns, counts} biçimi yok`);
  c.eq(r.days, spec.days, `${label} days`);
  c.eq(r.columns.map((x) => x.id), ids, `${label} sütun sırası`);
  ids.forEach((id) => c.eq(r.counts[id], spec.counts[id], `${label} counts[${id}]`));
}

test('A5: b_2, 4 gün (11-14 Ara)', () => {
  const M = api('metrics', ['cfd']);
  const r = M.cfd(buildMain(), 'b_2', NOW, 4);
  const c = collector();
  const days = [0, 1, 2, 3].map((i) => t(12, 11 + i));
  cmp(r, { days, counts: { c2_back: A5_B2.back, c2_act: A5_B2.act, c2_done: A5_B2.done } }, ['c2_back', 'c2_act', 'c2_done'], c, 'cfd(b_2)');
  c.done();
});

test('A5: b_1, now=5 Ara, 3 gün (silinmiş sütun, birikime dönüş, bitmişten geri açma)', () => {
  const M = api('metrics', ['cfd']);
  const r = M.cfd(buildMain(), 'b_1', A5_B1.now, 3);
  const c = collector();
  const days = [3, 4, 5].map((d) => t(12, d));
  cmp(r, { days, counts: { c1_back: A5_B1.back, c1_ready: A5_B1.ready, c1_act: A5_B1.act, c1_rev: A5_B1.rev, c1_done: A5_B1.done } },
    ['c1_back', 'c1_ready', 'c1_act', 'c1_rev', 'c1_done'], c, 'cfd(b_1)');
  c.done();
});
