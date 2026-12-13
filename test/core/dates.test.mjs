import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const dates = require('../../js/core/dates.js');

const L = (y, m, d, h = 0, mi = 0, s = 0, ms = 0) => new Date(y, m - 1, d, h, mi, s, ms).getTime();

test('dayIndex: yerel takvim gunu', () => {
  assert.equal(dates.dayIndex(L(1970, 1, 1, 12)), 0);
  assert.equal(dates.dayIndex(L(2026, 12, 14, 0, 0)), dates.dayIndex(L(2026, 12, 14, 23, 59)));
  assert.equal(dates.dayIndex(L(2026, 12, 15, 0, 0)) - dates.dayIndex(L(2026, 12, 14, 23, 59)), 1);
  assert.equal(dates.dayIndex(L(2026, 12, 14)), Date.UTC(2026, 11, 14) / 86400000);
});

test('startOfDay / endOfDay', () => {
  const ts = L(2026, 12, 14, 15, 30, 10, 5);
  assert.equal(dates.startOfDay(ts), L(2026, 12, 14));
  assert.equal(dates.endOfDay(ts), L(2026, 12, 14, 23, 59, 59, 999));
});

test('addDays: yerel takvim, ay ve yil asimi', () => {
  assert.equal(dates.addDays(L(2026, 12, 14, 10), 3), L(2026, 12, 17, 10));
  assert.equal(dates.addDays(L(2026, 12, 30, 10), 3), L(2027, 1, 2, 10));
  assert.equal(dates.addDays(L(2026, 3, 1, 10), -1), L(2026, 2, 28, 10));
  assert.equal(dates.addDays(L(2026, 12, 14), 0), L(2026, 12, 14));
});

test('parseDay / toDayString', () => {
  assert.equal(dates.parseDay('2026-12-14'), L(2026, 12, 14));
  assert.equal(dates.toDayString(L(2026, 1, 5, 23, 59)), '2026-01-05');
  assert.equal(dates.toDayString(dates.parseDay('2027-02-09')), '2027-02-09');
});

test('isoWeekKey: sinir haftalari', () => {
  assert.equal(dates.isoWeekKey(L(2026, 12, 14)), '2026-W51'); // pazartesi
  assert.equal(dates.isoWeekKey(L(2026, 12, 13, 23, 59)), '2026-W50'); // pazar
  assert.equal(dates.isoWeekKey(L(2026, 12, 31)), '2026-W53');
  assert.equal(dates.isoWeekKey(L(2027, 1, 3, 23, 59)), '2026-W53'); // pazar
  assert.equal(dates.isoWeekKey(L(2027, 1, 4)), '2027-W01');
  assert.equal(dates.isoWeekKey(L(2025, 12, 29)), '2026-W01'); // 2025 pazartesi, ISO 2026-W01
  assert.equal(dates.isoWeekKey(L(2026, 1, 1)), '2026-W01');
  assert.equal(dates.isoWeekKey(L(2024, 12, 30)), '2025-W01');
  assert.equal(dates.isoWeekKey(L(2021, 1, 1)), '2020-W53');
});

test('weekStart: pazartesi 00:00', () => {
  assert.equal(dates.weekStart(L(2026, 12, 14, 12)), L(2026, 12, 14));
  assert.equal(dates.weekStart(L(2026, 12, 13, 23, 59)), L(2026, 12, 7));
  assert.equal(dates.weekStart(L(2027, 1, 3, 10)), L(2026, 12, 28));
  assert.equal(dates.weekStart(L(2027, 1, 4, 0, 0)), L(2027, 1, 4));
});

test('fmtShort / fmtLong: Turkce ay adlari', () => {
  assert.equal(dates.fmtShort(L(2026, 12, 14)), '14 Ara');
  assert.equal(dates.fmtLong(L(2026, 12, 14)), '14 Aralık 2026');
  assert.equal(dates.fmtShort(L(2026, 1, 3)), '3 Oca');
  assert.equal(dates.fmtLong(L(2026, 8, 30)), '30 Ağustos 2026');
  assert.equal(dates.fmtShort(L(2026, 5, 1)), '1 May');
});
