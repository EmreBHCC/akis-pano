// A13: içe aktarma: merge kimlik çakışmasında kayıpsız ve sarkan atıfsız; replace; geçersiz dosya INVALID_IMPORT, durum aynı.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, eq, ok, show, deepDiff } from '../lib/assert.mjs';
import { invariantErrors } from '../lib/invariants.mjs';
import { buildMain, NOW } from '../fixtures/akis-fixtures.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
function newStore(ws) {
  const Store = api('store', ['create']);
  return Store.create(clone(ws), { now: () => NOW, idGen: (p) => p + Math.random().toString(36).slice(2, 8), historyLimit: 100 });
}
const sig = (ws, b) => JSON.stringify([b.name, b.columns.map((c) => [c.name, c.type, c.wipLimit]), ws.cards.filter((c) => c.boardId === b.id).map((c) => c.title).sort()]);

test('A13: merge, tüm kimlikler çakışırken kayıpsız ve atıflar tutarlı', () => {
  const A = buildMain();
  const B = clone(A);
  B.settings.personalWipLimit = 9; // merge ayarları korumalı (A'nın 5'i)
  const store = newStore(A);
  const res = store.dispatch({ type: 'workspace/import', workspace: B, mode: 'merge' });
  ok(res.ok, `merge başarısız: ${show(res.error)}`);
  const s = store.getState();
  const c = collector();
  c.eq(s.boards.length, A.boards.length * 2, 'pano sayısı');
  c.eq(s.cards.length, A.cards.length * 2, 'kart sayısı');
  c.eq(s.settings.personalWipLimit, 5, 'ayarlar korunmalı');
  const inv = invariantErrors(s);
  c.eq(inv, [], 'merge sonrası değişmez ihlalleri (kimlik çakışması / sarkan atıf)');
  // orijinal kısım aynen duruyor
  const d = deepDiff(s.boards.slice(0, A.boards.length), A.boards);
  c.eq(d, null, 'mevcut panolar değişti');
  c.eq(deepDiff(s.cards.slice(0, A.cards.length), A.cards), null, 'mevcut kartlar değişti');
  // içe alınan her pano ve kart sayısı kayıpsız: imza çoklu kümesi
  const want = A.boards.map((b) => sig(A, b)).sort();
  const got = s.boards.slice(A.boards.length).map((b) => sig(s, b)).sort();
  c.eq(got, want, 'içe alınan panoların (ad, sütunlar, kart başlıkları) imzası');
  // içe alınan kartların geçmişi yeni sütun kimliklerine eşlenmiş olmalı
  const origCols = new Set(A.boards.flatMap((b) => [...b.columns, ...b.removedColumns].map((x) => x.id)));
  const imported = s.boards.slice(A.boards.length);
  ok(imported.every((b) => b.columns.every((x) => !origCols.has(x.id))), 'içe alınan panoların sütun kimlikleri yenilenmedi');
  c.done();
});

test('A13: merge, çakışma yokken kimlikleri korur', () => {
  const A = buildMain();
  const B = clone(A);
  const pre = (s) => 'x' + s;
  B.boards.forEach((b) => { b.id = pre(b.id); b.columns.forEach((x) => { x.id = pre(x.id); }); b.removedColumns.forEach((x) => { x.id = pre(x.id); }); });
  B.cards.forEach((k) => { k.id = pre(k.id); k.boardId = pre(k.boardId); k.columnId = pre(k.columnId); k.history.forEach((h) => { h.col = pre(h.col); }); });
  const store = newStore(A);
  const res = store.dispatch({ type: 'workspace/import', workspace: B, mode: 'merge' });
  ok(res.ok, `merge başarısız: ${show(res.error)}`);
  const s = store.getState();
  eq(s.boards.map((b) => b.id), [...A.boards.map((b) => b.id), ...B.boards.map((b) => b.id)], 'çakışmayan pano kimlikleri korunmalı');
  eq(s.cards.length, A.cards.length * 2, 'kart sayısı');
  eq(invariantErrors(s), [], 'değişmez ihlalleri');
});

test('A13: replace durumu içe alınan çalışma alanıyla değiştirir', () => {
  const A = buildMain();
  const B = clone(A);
  B.boards = B.boards.slice(0, 2); B.cards = B.cards.filter((k) => k.boardId !== 'b_3');
  B.settings.personalWipLimit = 9;
  const store = newStore(A);
  const res = store.dispatch({ type: 'workspace/import', workspace: B, mode: 'replace' });
  ok(res.ok, `replace başarısız: ${show(res.error)}`);
  const s = store.getState();
  eq(s.boards.length, 2, 'pano sayısı'); eq(s.cards.length, B.cards.length, 'kart sayısı'); eq(s.settings.personalWipLimit, 9, 'ayarlar içe alınandan gelmeli');
  eq(deepDiff(clone(s.boards), B.boards), null, 'panolar içe alınanla aynı olmalı');
});

test('A13: geçersiz dosya INVALID_IMPORT verir ve durum aynı kalır', () => {
  const A = buildMain();
  const store = newStore(A);
  const before = store.getState();
  const cases = {
    'şema yok': (() => { const w = clone(A); delete w.schema; return w; })(),
    'şema 99': Object.assign(clone(A), { schema: 99 }),
    'boards dizi değil': Object.assign(clone(A), { boards: 'x' }),
    'kart olmayan panoya bağlı': (() => { const w = clone(A); w.cards[0].boardId = 'yok'; return w; })(),
    'metin': 'merhaba',
  };
  for (const mode of ['replace', 'merge']) {
    for (const [name, w] of Object.entries(cases)) {
      const r = store.dispatch({ type: 'workspace/import', workspace: w, mode });
      ok(!r.ok && r.error && r.error.code === 'INVALID_IMPORT', `${mode}/${name}: INVALID_IMPORT bekleniyordu, gelen ${show(r)}`);
      ok(Array.isArray(r.error.errors) && r.error.errors.length > 0, `${mode}/${name}: error.errors listesi boş`);
      ok(store.getState() === before, `${mode}/${name}: durum referansı değişti`);
    }
  }
  ok(!store.canUndo(), 'reddedilen içe aktarma geri alma yığınına girdi');
});
