// A18: sütun işlemleri: COLUMN_ORDER, LAST_DONE, COLUMN_NOT_EMPTY; moveCardsTo ile silmede geçmiş girişi + iz; silinmiş sütun geçmişli kartın metrikleri.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { eq, ok, show } from '../lib/assert.mjs';
import { makeStore } from '../lib/fuzz.mjs';
import { invariantErrors } from '../lib/invariants.mjs';
import { t } from '../lib/time.mjs';

function setup() {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  const S = makeStore(Store, Model, { seed: 4, start: t(12, 1, 9) });
  const b = S.store.dispatch({ type: 'board/add', name: 'S', template: 'kisisel', color: 'blue' });
  ok(b.ok, `board/add başarısız: ${show(b.error)}`);
  const board = () => S.store.getState().boards.find((x) => x.id === b.id);
  const col = (name) => board().columns.find((c) => c.name === name).id;
  const at = (ts) => { S.tick((ts - S.clock()) / 3600000); };
  const d = (a) => S.store.dispatch({ boardId: b.id, ...a });
  return { ...S, boardId: b.id, board, col, at, d };
}
const code = (r) => (r && r.error && r.error.code) || `ok:${r && r.ok}`;

test('A18: COLUMN_ORDER (add, update, move)', () => {
  const x = setup(); // Birikim, Sıradaki, Yapılıyor, Bitti
  let r;
  r = x.d({ type: 'column/add', name: 'Geç birikim', columnType: 'backlog', index: 2 }); eq(code(r), 'COLUMN_ORDER', "backlog ortaya eklenemez");
  r = x.d({ type: 'column/add', name: 'Erken bitti', columnType: 'done', index: 0 }); eq(code(r), 'COLUMN_ORDER', 'done en sola eklenemez');
  r = x.d({ type: 'column/add', name: 'Sonda aktif', columnType: 'active', index: 4 }); eq(code(r), 'COLUMN_ORDER', "bitti'nin sağına aktif eklenemez");
  r = x.d({ type: 'column/add', name: 'Ortada aktif', columnType: 'active', index: 2 }); ok(r.ok, `ortaya aktif eklenmeli: ${show(r.error)}`);
  r = x.d({ type: 'column/update', columnId: x.col('Ortada aktif'), patch: { type: 'done' } }); eq(code(r), 'COLUMN_ORDER', 'ortadaki sütun done yapılamaz');
  r = x.d({ type: 'column/update', columnId: x.col('Ortada aktif'), patch: { type: 'backlog' } }); eq(code(r), 'COLUMN_ORDER', 'ortadaki sütun backlog yapılamaz');
  r = x.d({ type: 'column/move', columnId: x.col('Bitti'), toIndex: 0 }); eq(code(r), 'COLUMN_ORDER', 'done en sola taşınamaz');
  r = x.d({ type: 'column/move', columnId: x.col('Birikim'), toIndex: 4 }); eq(code(r), 'COLUMN_ORDER', 'backlog en sağa taşınamaz');
  r = x.d({ type: 'column/move', columnId: x.col('Ortada aktif'), toIndex: 1 }); ok(r.ok, `aktif sütun ortada serbestçe taşınmalı: ${show(r.error)}`);
  eq(invariantErrors(x.store.getState()), [], 'işlemlerden sonra değişmezler');
});

test('A18: LAST_DONE (update ve delete)', () => {
  const x = setup();
  let r = x.d({ type: 'column/update', columnId: x.col('Bitti'), patch: { type: 'active' } }); eq(code(r), 'LAST_DONE', 'tek done sütununun türü değiştirilemez');
  r = x.d({ type: 'column/delete', columnId: x.col('Bitti') }); eq(code(r), 'LAST_DONE', 'tek done sütunu silinemez');
});

test('A18: COLUMN_NOT_EMPTY (arşivli kart dahil), moveCardsTo ile silme, iz ve metrikler', () => {
  const x = setup();
  const M = api('metrics', ['startedAt', 'doneAt', 'cycleDays']);
  const r0 = x.d({ type: 'column/add', name: 'Test', columnType: 'active', index: 3 });
  ok(r0.ok, `column/add başarısız: ${show(r0.error)}`);
  const test_ = x.col('Test'), back = x.col('Birikim'), act = x.col('Yapılıyor'), done = x.col('Bitti');
  x.at(t(12, 2, 9));
  const X = x.d({ type: 'card/add', columnId: back, title: 'X' });
  x.at(t(12, 3, 10));
  ok(x.d({ type: 'card/move', cardId: X.id, toColumnId: test_ }).ok, "X Test'e taşınamadı");
  x.at(t(12, 3, 11));
  const Y = x.d({ type: 'card/add', columnId: test_, title: 'Y' });
  ok(Y.ok, `Y eklenemedi: ${show(Y.error)}`);
  ok(x.d({ type: 'card/archive', cardId: Y.id }).ok, 'Y arşivlenemedi');
  let r = x.d({ type: 'column/delete', columnId: test_ });
  eq(code(r), 'COLUMN_NOT_EMPTY', 'kartlı sütun moveCardsTo olmadan silinemez');
  ok(x.board().columns.some((c) => c.id === test_), 'reddedilen silme sütunu kaldırdı');
  // yalnız arşivli kart kalsa da dolu sayılır
  x.at(t(12, 4, 9));
  ok(x.d({ type: 'card/move', cardId: X.id, toColumnId: act }).ok, 'X Yapılıyor\'a taşınamadı');
  r = x.d({ type: 'column/delete', columnId: test_ });
  eq(code(r), 'COLUMN_NOT_EMPTY', 'yalnız arşivli kart kalan sütun da dolu sayılır');
  // X'i geri al: Test'e geri taşı; sonra moveCardsTo ile sil
  x.at(t(12, 5, 9));
  ok(x.d({ type: 'card/move', cardId: X.id, toColumnId: test_ }).ok, 'X Test\'e geri taşınamadı');
  x.at(t(12, 6, 15));
  r = x.d({ type: 'column/delete', columnId: test_, moveCardsTo: act });
  ok(r.ok, `moveCardsTo ile silme başarısız: ${show(r.error)}`);
  const s = x.store.getState();
  const b = s.boards.find((q) => q.id === x.boardId);
  ok(!b.columns.some((c) => c.id === test_), 'sütun columns içinde kaldı');
  eq(b.removedColumns.some((c) => c.id === test_ && c.name === 'Test' && c.type === 'active'), true, 'removedColumns içinde {id, name:"Test", type:"active"} yok');
  const kx = s.cards.find((c) => c.id === X.id), ky = s.cards.find((c) => c.id === Y.id);
  eq(kx.columnId, act, 'X yeni sütunda'); eq(ky.columnId, act, 'arşivli Y de taşınmalı');
  eq(kx.history[kx.history.length - 1], { col: act, at: t(12, 6, 15) }, 'X son history girişi');
  eq(ky.history[ky.history.length - 1], { col: act, at: t(12, 6, 15) }, 'Y son history girişi');
  eq(invariantErrors(s), [], 'silme sonrası değişmezler');
  // silinmiş sütun geçmişte: metrikler hesaplanır
  x.at(t(12, 8, 12));
  ok(x.d({ type: 'card/move', cardId: X.id, toColumnId: done }).ok, 'X bitirilemedi');
  const s2 = x.store.getState();
  const b2 = s2.boards.find((q) => q.id === x.boardId);
  const k2 = s2.cards.find((c) => c.id === X.id);
  eq(M.startedAt(k2, b2), t(12, 3, 10), 'startedAt (silinmiş sütuna girişten itibaren)');
  eq(M.doneAt(k2, b2), t(12, 8, 12), 'doneAt');
  eq(M.cycleDays(k2, b2), 6, 'cycleDays: 8-3+1');
});

test('A18: boş sütun moveCardsTo olmadan silinir ve iz bırakır', () => {
  const x = setup();
  ok(x.d({ type: 'column/add', name: 'Boş', columnType: 'queue', index: 2 }).ok, 'column/add');
  const id = x.col('Boş');
  const r = x.d({ type: 'column/delete', columnId: id });
  ok(r.ok, `boş sütun silinmeli: ${show(r.error)}`);
  ok(x.board().removedColumns.some((c) => c.id === id), 'removedColumns izi yok');
});
