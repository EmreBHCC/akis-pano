// A4: ISO hafta (2026-W53 / 2027-W01 sınırı dahil), throughputByWeek, dailyThroughput fikstüre eşit.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, ok } from '../lib/assert.mjs';
import { buildMain, NOW, A4_ISO, A4_WEEKSTART, A4_WEEK_KEYS, A4_WEEK_COUNTS, A4_WEEK_START_FIRST, A4_NEWYEAR, A4_DAILY_SPARSE } from '../fixtures/akis-fixtures.mjs';

test('A4: isoWeekKey ve weekStart', () => {
  const D = api('dates', ['isoWeekKey', 'weekStart']);
  const c = collector();
  for (const [ts, key] of A4_ISO) c.eq(D.isoWeekKey(ts), key, `isoWeekKey(${new Date(ts).toString().slice(0, 24)})`);
  for (const [ts, start] of A4_WEEKSTART) c.eq(D.weekStart(ts), start, `weekStart(${new Date(ts).toString().slice(0, 24)})`);
  c.done();
});

test('A4: throughputByWeek (12 hafta, eskiden yeniye)', () => {
  const M = api('metrics', ['throughputByWeek']);
  const ws = buildMain();
  const c = collector();
  for (const [key, counts] of Object.entries(A4_WEEK_COUNTS)) {
    const r = M.throughputByWeek(ws, key === 'null' ? null : key, NOW, 12);
    ok(Array.isArray(r) && r.length === 12, `throughputByWeek(${key}) uzunluğu 12 olmalı, gelen ${r && r.length}`);
    c.eq(r.map((x) => x.weekKey), A4_WEEK_KEYS, `throughputByWeek(${key}) hafta anahtarları`);
    c.eq(r.map((x) => x.count), counts, `throughputByWeek(${key}) sayılar`);
    c.eq(r[0].start, A4_WEEK_START_FIRST, `throughputByWeek(${key}) ilk start`);
  }
  c.done();
});

test('A4: throughputByWeek yıl sonu sınırı (2026-W52, W53, 2027-W01)', () => {
  const M = api('metrics', ['throughputByWeek']);
  const r = M.throughputByWeek(buildMain(), null, A4_NEWYEAR.now, 3);
  const c = collector();
  c.eq(r.map((x) => x.weekKey), A4_NEWYEAR.keys, 'hafta anahtarları');
  c.eq(r.map((x) => x.start), A4_NEWYEAR.starts, 'hafta başlangıçları');
  c.eq(r.map((x) => x.count), [0, 0, 0], 'sayılar');
  c.done();
});

test('A4: dailyThroughput (30 gün, son eleman bugün)', () => {
  const M = api('metrics', ['dailyThroughput']);
  const ws = buildMain();
  const want = Array.from({ length: 30 }, (_, i) => A4_DAILY_SPARSE[i] || 0);
  const c = collector();
  c.eq(M.dailyThroughput(ws, null, NOW, 30), want, 'dailyThroughput(null)');
  const w1 = [...want]; w1[27] = 0; // M1 (b_2) olmadan
  c.eq(M.dailyThroughput(ws, 'b_1', NOW, 30), w1, 'dailyThroughput(b_1)');
  c.eq(M.dailyThroughput(ws, null, NOW, 3), [1, 0, 0], 'dailyThroughput(null, 3 gün)'); // 12 Ara: M1; 13 ve 14 Ara: yok
  c.done();
});
