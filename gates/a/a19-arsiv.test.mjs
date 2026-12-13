// A19: sweepDone yalnız doneVisibleDays'ten eski bitmişleri arşivler; arşivliler metriklerde sayılır.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, eq, ok } from '../lib/assert.mjs';
import { buildMain, NOW, t } from '../fixtures/akis-fixtures.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
const archivedIds = (ws) => ws.cards.filter((c) => c.archivedAt !== null && c.archivedAt !== undefined).map((c) => c.id).sort();

test('A19: sweepDone 14 gün: 1 Ara 00:00 öncesi bitenler arşivlenir', () => {
  const Model = api('model', ['sweepDone']);
  const ws = buildMain();
  // sınır kartları: tam 1 Ara 00:00:00.000 (kalır) ve 30 Kas 23:59:59.999 (arşivlenir)
  const edge = (id, doneTs) => ({ ...clone(ws.cards.find((c) => c.id === 'K3')), id, title: id, createdAt: doneTs - 3600000, history: [{ col: 'c1_act', at: doneTs - 3600000 }, { col: 'c1_done', at: doneTs }] });
  ws.cards.push(edge('S1', t(12, 1, 0, 0, 0, 0)), edge('S2', t(11, 30, 23, 59, 59, 999)));
  const before = clone(ws);
  const out = Model.sweepDone(ws, NOW);
  const c = collector();
  c.eq(clone(ws), before, 'sweepDone girdiyi değiştirdi');
  // K9 (16 Eyl), K10 (15 Eyl), S2 yeni arşivlenir; K8 zaten arşivli (arşiv tarihi korunur); N2 (arşivli pano, 9 Ara) kalır
  c.eq(archivedIds(out), ['K10', 'K13', 'K8', 'K9', 'M5', 'S2'], 'arşivlenen kartlar');
  const get = (id) => out.cards.find((k) => k.id === id);
  c.eq(get('K9').archivedAt, NOW, 'K9.archivedAt = now');
  c.eq(get('S2').archivedAt, NOW, 'S2.archivedAt = now');
  c.eq(get('K8').archivedAt, t(12, 10, 9), 'zaten arşivli K8 tarihi korunmalı');
  c.eq(get('S1').archivedAt, null, 'tam sınırdaki S1 kalmalı');
  c.eq(get('K4').archivedAt, null, 'bitmemiş (geri açılmış) K4 dokunulmamalı');
  c.eq(get('K1').archivedAt, null, 'K1 (9 Ara) kalmalı');
  c.done();
});

test('A19: doneVisibleDays değişince sınır değişir', () => {
  const Model = api('model', ['sweepDone']);
  const ws = buildMain();
  ws.settings.doneVisibleDays = 3; // 12 Ara 00:00 öncesi: K1 (9), K2 (11), K3, K5, K7 (5-8) arşivlenir; M1 (12 Ara 16:00) kalır
  const out = Model.sweepDone(ws, NOW);
  // N2 arşivli panoda: sözleşme arşivli panoya sweep uygulanıp uygulanmayacağını söylemiyor, yoksayılır
  eq(archivedIds(out).filter((i) => i !== 'N2'), ['K1', 'K10', 'K13', 'K2', 'K3', 'K5', 'K7', 'K8', 'K9', 'M5'], 'doneVisibleDays=3');
  ws.settings.doneVisibleDays = 1; // yalnız bugün kalır
  eq(archivedIds(Model.sweepDone(ws, NOW)).includes('M1'), true, 'doneVisibleDays=1: 12 Ara\'da biten M1 arşivlenmeli');
});

test('A19: arşivliler metriklerde sayılır (sweep sonrası aynı sonuç)', () => {
  const Model = api('model', ['sweepDone']);
  const M = api('metrics', ['cycleStats', 'throughputByWeek', 'cfd', 'dailyThroughput']);
  const ws = buildMain();
  ws.settings.doneVisibleDays = 3;
  const out = Model.sweepDone(ws, NOW);
  ok(archivedIds(out).length > archivedIds(ws).length, 'sweep arşivlemeliydi');
  const c = collector();
  const pick = (s) => ({ n: s.n, p50: s.p50, p85: s.p85, p95: s.p95 });
  c.eq(pick(M.cycleStats(out, 'b_1', NOW, 90)), pick(M.cycleStats(ws, 'b_1', NOW, 90)), 'cycleStats sweep öncesi/sonrası');
  c.eq(M.cycleStats(out, 'b_1', NOW, 90).n, 7, 'b_1 n=7 (arşivliler dahil)');
  c.eq(M.throughputByWeek(out, null, NOW, 12).map((x) => x.count), M.throughputByWeek(ws, null, NOW, 12).map((x) => x.count), 'throughputByWeek');
  c.eq(M.dailyThroughput(out, null, NOW, 30), M.dailyThroughput(ws, null, NOW, 30), 'dailyThroughput');
  c.eq(M.cfd(out, 'b_1', NOW, 5).counts, M.cfd(ws, 'b_1', NOW, 5).counts, 'cfd');
  c.done();
});
