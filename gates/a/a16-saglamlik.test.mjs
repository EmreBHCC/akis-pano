// A16: dispatch 500 rastgele/çöp eylemde fırlatmaz; dayIndex/addDays/isoWeekKey yerel takvimde doğru (yaz saatli dilimde de).
import test from 'node:test';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { api, ROOT } from '../lib/core.mjs';
import { GateFail, ok, show, collector } from '../lib/assert.mjs';
import { rng, pick, int } from '../lib/fuzz.mjs';
import { invariantErrors } from '../lib/invariants.mjs';
import { t } from '../lib/time.mjs';

const TYPES = ['board/add', 'board/update', 'board/delete', 'column/add', 'column/update', 'column/move', 'column/delete', 'card/add', 'card/update', 'card/move',
  'card/block', 'card/unblock', 'card/archive', 'card/restore', 'card/delete', 'settings/update', 'review/set', 'sample/clear', 'workspace/import'];
const FIELDS = ['boardId', 'columnId', 'cardId', 'toColumnId', 'toIndex', 'moveCardsTo', 'name', 'title', 'template', 'color', 'columnType', 'index', 'wipLimit', 'policy', 'patch', 'reason', 'weekKey', 'text', 'workspace', 'mode', 'force', 'cls', 'due', 'tags', 'checklist'];

function junk(r, ids, depth = 0) {
  const circ = {}; circ.self = circ;
  const pool = [undefined, null, NaN, Infinity, -Infinity, 0, -1, 1.5, 1e21, '', ' ', 'x', 'yok', '__proto__', true, false, [], {}, [1, 2], () => 1, circ, ...ids];
  const v = pick(r, pool);
  if (depth < 2 && r() < 0.15) return { [pick(r, FIELDS)]: junk(r, ids, depth + 1), [pick(r, FIELDS)]: junk(r, ids, depth + 1) };
  return v;
}

test('A16: dispatch 500 rastgele/çöp eylemde fırlatmaz, durum geçerli kalır', () => {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  const store = Store.create(Model.createWorkspace(t(12, 1, 9)), { now: () => t(12, 14, 12), historyLimit: 100 });
  const r = rng(16);
  const b = store.dispatch({ type: 'board/add', name: 'S', template: 'kisisel', color: 'blue' });
  ok(b.ok, `board/add başarısız: ${show(b.error)}`);
  store.dispatch({ type: 'card/add', boardId: b.id, title: 'ilk' });
  const garbage = [undefined, null, 0, 1, 'x', '', [], {}, true, () => 1, { type: 5 }, { type: null }, { type: 'yok/eylem' }, { type: {} }, { type: '__proto__' }, { type: 'card/move' }, { type: 'board/add' }, { type: 'workspace/import' }];
  for (let i = 0; i < 500; i++) {
    const s = store.getState();
    const ids = [...s.boards.map((x) => x.id), ...s.cards.map((x) => x.id), ...s.boards.flatMap((x) => x.columns.map((c) => c.id))];
    let a;
    if (i < garbage.length) a = garbage[i];
    else if (r() < 0.15) a = pick(r, garbage);
    else {
      a = { type: r() < 0.9 ? pick(r, TYPES) : junk(r, ids) };
      for (let k = 0; k < 1 + int(r, 4); k++) a[pick(r, FIELDS)] = r() < 0.5 && ids.length ? pick(r, ids) : junk(r, ids);
    }
    let res;
    try { res = store.dispatch(a); } catch (e) { throw new GateFail(`eylem #${i} fırlattı: ${e && e.message} (eylem: ${show(a)})`); }
    ok(res && typeof res === 'object' && typeof res.ok === 'boolean', `eylem #${i}: {ok} biçiminde sonuç dönmedi: ${show(res)}`);
    if (res.ok === false) ok(res.error && typeof res.error.code === 'string' && typeof res.error.message === 'string', `eylem #${i}: hata {code, message} içermiyor: ${show(res.error)}`);
    if (res.ok === false) ok(store.getState() === s, `eylem #${i}: reddedilen eylem durum referansını değiştirdi`);
  }
  for (const [a, code] of [[{ type: 'yok/eylem' }, 'UNKNOWN_ACTION'], [{ type: 'card/move' }, null]]) {
    const res = store.dispatch(a);
    ok(!res.ok, `${show(a)} reddedilmeliydi`);
    if (code) ok(res.error.code === code, `${show(a)}: ${code} bekleniyordu, gelen ${res.error.code}`);
    else ok(['INVALID_PATCH', 'NOT_FOUND'].includes(res.error.code), `eksik alanlı eylem INVALID_PATCH (ya da NOT_FOUND) vermeli, gelen ${res.error.code}`);
  }
  const inv = invariantErrors(store.getState());
  ok(inv.length === 0, `çöp eylemlerden sonra değişmez ihlali: ${inv.slice(0, 3).join('; ')}`);
});

test('A16: dayIndex/addDays/startOfDay/endOfDay/isoWeekKey yerel takvimde (Europe/Istanbul)', () => {
  const D = api('dates', ['dayIndex', 'addDays', 'startOfDay', 'endOfDay', 'isoWeekKey', 'parseDay', 'toDayString']);
  const c = collector();
  const u = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000;
  c.eq(D.dayIndex(t(12, 14, 12)), u(2026, 12, 14), 'dayIndex(14 Ara 12:00)');
  c.eq(D.dayIndex(t(12, 14, 0, 0)), u(2026, 12, 14), 'dayIndex(14 Ara 00:00)');
  c.eq(D.dayIndex(t(12, 14, 23, 59, 59, 999)), u(2026, 12, 14), 'dayIndex(14 Ara 23:59:59.999)');
  c.eq(D.dayIndex(new Date(2027, 0, 1, 0, 0, 1).getTime()) - D.dayIndex(t(12, 31, 23, 59)), 1, 'dayIndex yıl sınırı');
  c.eq(D.dayIndex(new Date(2028, 2, 1, 1).getTime()) - D.dayIndex(new Date(2028, 1, 29, 23).getTime()), 1, 'dayIndex 29 Şubat 2028 (artık yıl)');
  c.eq(D.addDays(t(12, 14, 12), 20), new Date(2027, 0, 3, 12).getTime(), 'addDays(+20) yıl aşımı');
  c.eq(D.addDays(t(12, 14, 12), -14), t(11, 30, 12), 'addDays(-14)');
  c.eq(D.addDays(t(12, 14, 12, 30), 0), t(12, 14, 12, 30), 'addDays(0)');
  c.eq(D.startOfDay(t(12, 14, 15, 20)), t(12, 14), 'startOfDay');
  c.eq(D.endOfDay(t(12, 14, 3)), t(12, 14, 23, 59, 59, 999), 'endOfDay');
  c.eq(D.parseDay('2026-12-14'), t(12, 14), 'parseDay');
  c.eq(D.toDayString(t(12, 4, 22)), '2026-12-04', 'toDayString');
  c.eq(D.isoWeekKey(t(12, 31, 12)), '2026-W53', 'isoWeekKey(31 Ara 2026)');
  c.eq(D.isoWeekKey(new Date(2027, 0, 4, 12).getTime()), '2027-W01', 'isoWeekKey(4 Oca 2027)');
  c.done();
});

test('A16: yaz saatli dilimde (America/New_York) takvim hesabı doğru', () => {
  api('dates', ['dayIndex']); // dosya yoksa anlaşılır FAIL
  const child = path.join(ROOT, 'gates', 'lib', 'dst-child.cjs');
  const p = spawnSync(process.execPath, [child], { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8', timeout: 20000 });
  if (p.status !== 0) throw new GateFail(`yaz saati alt süreci çöktü: ${(p.stderr || '').split('\n')[0]}`);
  let r;
  try { r = JSON.parse(p.stdout); } catch { throw new GateFail(`yaz saati alt süreci çıktısı okunamadı: ${p.stdout.slice(0, 100)}`); }
  ok(r.errors.length === 0, `TZ=${r.tz}: ${r.errors.join(' | ')}`);
});
