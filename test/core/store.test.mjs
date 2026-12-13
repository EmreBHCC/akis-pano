import { test } from 'node:test';
import assert from 'node:assert/strict';
import { model, metrics, storeMod, T, clone } from './helpers.mjs';

function setup(opts) {
  const clock = { t: T(14, 9) };
  let n = 0;
  const store = storeMod.create(model.createWorkspace(T(1)), Object.assign({ now: () => clock.t, idGen: (p) => p + (++n) }, opts || {}));
  return { store, clock, d: (a) => store.dispatch(a) };
}
// kisisel pano: b_1, sutunlar Birikim c_2, Siradaki c_3 (3), Yapiliyor c_4 (2), Bitti c_5
function withBoard(opts) {
  const s = setup(opts);
  const r = s.d({ type: 'board/add', name: 'Site', template: 'kisisel', color: 'blue' });
  assert.equal(r.ok, true);
  assert.equal(r.id, 'b_1');
  s.B = 'b_1'; s.bk = 'c_2'; s.qu = 'c_3'; s.ac = 'c_4'; s.dn = 'c_5';
  s.add = (title, col, extra) => {
    const r2 = s.d(Object.assign({ type: 'card/add', boardId: s.B, columnId: col, title }, extra || {}));
    assert.equal(r2.ok, true, JSON.stringify(r2));
    return r2.id;
  };
  s.card = (id) => s.store.getState().cards.find((c) => c.id === id);
  s.board = () => s.store.getState().boards.find((b) => b.id === s.B);
  return s;
}
const code = (r) => (r.ok ? 'OK' : r.error.code);
const sameOrder = (s) => s.store.getState().cards.map((c) => c.id);

test('bilinmeyen / bozuk eylem', () => {
  const s = setup();
  const st = s.store.getState();
  for (const a of [undefined, null, 5, 'x', [], {}, { type: 5 }, { type: 'yok' }, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }]) {
    const r = s.d(a);
    assert.equal(r.ok, false);
    assert.equal(r.error.code, 'UNKNOWN_ACTION');
    assert.equal(typeof r.error.message, 'string');
  }
  assert.equal(s.store.getState(), st);
  assert.equal(s.store.canUndo(), false);
});

test('board/add: sablonlar, kimlik, hatalar', () => {
  const s = setup();
  assert.equal(code(s.d({ type: 'board/add', name: '', template: 'kisisel', color: 'blue' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'board/add', name: 'x', template: 'yok', color: 'blue' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'board/add', name: 'x', template: 'bos', color: 'turuncu' })), 'INVALID_PATCH');
  const r = s.d({ type: 'board/add', name: ' Yazilim ', template: 'yazilim', color: 'violet' });
  assert.deepEqual(r, { ok: true, warnings: [], id: 'b_1' });
  const b = s.store.getState().boards[0];
  assert.equal(b.name, 'Yazilim');
  assert.equal(b.columns.length, 5);
  assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
});

test('board/update ve board/delete', () => {
  const s = withBoard();
  const k = s.add('a', s.bk);
  assert.equal(code(s.d({ type: 'board/update', boardId: 'yok', patch: { name: 'x' } })), 'NOT_FOUND');
  assert.equal(code(s.d({ type: 'board/update', boardId: s.B, patch: { name: ' ' } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'board/update', boardId: s.B, patch: { strictWip: 'evet' } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'board/update', boardId: s.B, patch: { renk: 'x' } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'board/update', boardId: s.B, patch: { name: 'Yeni', color: 'red', strictWip: true, archived: true } })), 'OK');
  assert.deepEqual([s.board().name, s.board().color, s.board().strictWip, s.board().archived], ['Yeni', 'red', true, true]);
  assert.equal(code(s.d({ type: 'board/delete', boardId: 'yok' })), 'NOT_FOUND');
  assert.equal(code(s.d({ type: 'board/delete', boardId: s.B })), 'OK');
  assert.equal(s.store.getState().boards.length, 0);
  assert.equal(s.store.getState().cards.length, 0);
  assert.equal(s.card(k), undefined);
});

test('column/add: konum ve COLUMN_ORDER', () => {
  const s = withBoard();
  // varsayilan konum: queue/active done'dan once
  let r = s.d({ type: 'column/add', boardId: s.B, name: 'Gozden', columnType: 'active', wipLimit: 2 });
  assert.equal(r.ok, true);
  assert.deepEqual(s.board().columns.map((c) => c.name), ['Birikim', 'Sıradaki', 'Yapılıyor', 'Gozden', 'Bitti']);
  // backlog ekle: son backlog'dan sonra
  r = s.d({ type: 'column/add', boardId: s.B, name: 'Fikir', columnType: 'backlog' });
  assert.deepEqual(s.board().columns.map((c) => c.name).slice(0, 2), ['Birikim', 'Fikir']);
  // done ekle: sona
  s.d({ type: 'column/add', boardId: s.B, name: 'Yayin', columnType: 'done' });
  assert.equal(s.board().columns.at(-1).name, 'Yayin');
  // siraya aykiri
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'x', columnType: 'done', index: 0 })), 'COLUMN_ORDER');
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'x', columnType: 'backlog', index: 3 })), 'COLUMN_ORDER');
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: '', columnType: 'active' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'x', columnType: 'foo' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'x', columnType: 'done', wipLimit: 2 })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'x', columnType: 'active', wipLimit: 0 })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/add', boardId: 'yok', name: 'x', columnType: 'active' })), 'NOT_FOUND');
  assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
});

test('column/update: tur degisimi, LAST_DONE, COLUMN_ORDER', () => {
  const s = withBoard();
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.dn, patch: { type: 'active' } })), 'LAST_DONE');
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.ac, patch: { type: 'backlog' } })), 'COLUMN_ORDER');
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.ac, patch: { name: 'Calisiyor', wipLimit: 4, policy: 'p' } })), 'OK');
  const c = s.board().columns.find((x) => x.id === s.ac);
  assert.deepEqual([c.name, c.wipLimit, c.policy], ['Calisiyor', 4, 'p']);
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.ac, patch: { wipLimit: null } })), 'OK');
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.ac, patch: { wipLimit: 0 } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.bk, patch: { wipLimit: 2 } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: 'yok', patch: { name: 'x' } })), 'NOT_FOUND');
  // queue -> active serbest
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.qu, patch: { type: 'active' } })), 'OK');
  // limitli sutun backlog'a cevrilirse limit temizlenir
  s.d({ type: 'column/add', boardId: s.B, name: 'Fikir', columnType: 'queue', index: 1, wipLimit: 2 });
  const fid = s.board().columns[1].id;
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: fid, patch: { type: 'backlog' } })), 'OK');
  assert.equal(s.board().columns[1].wipLimit, null);
  // ikinci done eklenirse ilk done'in turu degisebilir
  s.d({ type: 'column/add', boardId: s.B, name: 'Yayin', columnType: 'done' });
  assert.equal(code(s.d({ type: 'column/update', boardId: s.B, columnId: s.dn, patch: { type: 'active' } })), 'OK');
  assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
});

test('column/move', () => {
  const s = withBoard();
  assert.equal(code(s.d({ type: 'column/move', boardId: s.B, columnId: s.qu, toIndex: 2 })), 'OK');
  assert.deepEqual(s.board().columns.map((c) => c.id), [s.bk, s.ac, s.qu, s.dn]);
  assert.equal(code(s.d({ type: 'column/move', boardId: s.B, columnId: s.qu, toIndex: 0 })), 'COLUMN_ORDER');
  assert.equal(code(s.d({ type: 'column/move', boardId: s.B, columnId: s.dn, toIndex: 1 })), 'COLUMN_ORDER');
  assert.equal(code(s.d({ type: 'column/move', boardId: s.B, columnId: s.qu, toIndex: 'a' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/move', boardId: s.B, columnId: 'yok', toIndex: 1 })), 'NOT_FOUND');
});

test('column/delete: bos, dolu, moveCardsTo, iz ve metrikler', () => {
  const s = withBoard();
  s.d({ type: 'column/add', boardId: s.B, name: 'Gozden', columnType: 'active' });
  const rv = s.board().columns[3].id;
  const k = s.add('a', s.bk);
  s.clock.t = T(15); s.d({ type: 'card/move', cardId: k, toColumnId: rv });
  const arch = s.add('arsiv', rv);
  s.d({ type: 'card/archive', cardId: arch });
  assert.equal(code(s.d({ type: 'column/delete', boardId: s.B, columnId: rv })), 'COLUMN_NOT_EMPTY', 'arsivli kart da sayilir');
  assert.equal(code(s.d({ type: 'column/delete', boardId: s.B, columnId: s.dn })), 'LAST_DONE');
  assert.equal(code(s.d({ type: 'column/delete', boardId: s.B, columnId: rv, moveCardsTo: rv })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'column/delete', boardId: s.B, columnId: rv, moveCardsTo: 'yok' })), 'NOT_FOUND');
  s.clock.t = T(16);
  assert.equal(code(s.d({ type: 'column/delete', boardId: s.B, columnId: rv, moveCardsTo: s.dn })), 'OK');
  assert.equal(s.board().columns.some((c) => c.id === rv), false);
  assert.deepEqual(s.board().removedColumns, [{ id: rv, name: 'Gozden', type: 'active' }]);
  const c = s.card(k);
  assert.equal(c.columnId, s.dn);
  assert.deepEqual(c.history.map((h) => h.col), [s.bk, rv, s.dn]);
  assert.equal(c.history.at(-1).at, T(16));
  // metrikler: silinmis sutun gecmisi hesaplanir. baslangic 15 Ara (bk'den cikis), bitis 16 Ara
  assert.equal(metrics.cycleDays(c, s.board()), 2);
  assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
  // bos sutun dogrudan silinir
  s.d({ type: 'column/add', boardId: s.B, name: 'Bos', columnType: 'queue' });
  const bos = s.board().columns.find((x) => x.name === 'Bos').id;
  assert.equal(code(s.d({ type: 'column/delete', boardId: s.B, columnId: bos })), 'OK');
  assert.equal(s.board().removedColumns.length, 2);
});

test('column/delete: engelli kart done sutunuyla tasininca engel kapanir', () => {
  const s = withBoard();
  s.d({ type: 'column/add', boardId: s.B, name: 'Gozden', columnType: 'active' });
  const rv = s.board().columns[3].id;
  const k = s.add('a', rv);
  s.d({ type: 'card/block', cardId: k, reason: 'bekle' });
  s.clock.t = T(15);
  s.d({ type: 'column/delete', boardId: s.B, columnId: rv, moveCardsTo: s.dn });
  assert.equal(s.card(k).blocked, null);
  assert.deepEqual(s.card(k).blocks, [{ reason: 'bekle', from: T(14, 9), to: T(15) }]);
});

test('card/add: varsayilan sutun, dogrudan aktif, EMPTY_TITLE, gecmis', () => {
  const s = withBoard();
  const a = s.add('  Ilk  ', undefined);
  assert.equal(s.card(a).columnId, s.bk);
  assert.equal(s.card(a).title, 'Ilk');
  const b = s.add('b', s.ac, { tags: [' x ', 'x', '', 'y'], cls: 'fixed', due: '2026-12-20', description: 'd' });
  assert.deepEqual(s.card(b).tags, ['x', 'y']);
  assert.deepEqual(s.card(b).history, [{ col: s.ac, at: T(14, 9) }]);
  assert.equal(s.card(b).createdAt, T(14, 9));
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B, title: '   ' })), 'EMPTY_TITLE');
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B })), 'EMPTY_TITLE');
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B, title: 5 })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B, title: 'x', cls: 'acil' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B, title: 'x', due: '2026-13-01' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B, title: 'x', tags: 'a' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/add', boardId: 'yok', title: 'x' })), 'NOT_FOUND');
  assert.equal(code(s.d({ type: 'card/add', boardId: s.B, columnId: 'yok', title: 'x' })), 'NOT_FOUND');
});

test('card/add: index sutundaki sirayi belirler', () => {
  const s = withBoard();
  const a = s.add('a', s.bk), b = s.add('b', s.bk);
  const c = s.add('c', s.bk, { index: 0 });
  const e = s.add('e', s.bk, { index: 1 });
  const order = s.store.getState().cards.filter((x) => x.columnId === s.bk).map((x) => x.id);
  assert.deepEqual(order, [c, e, a, b]);
  const f = s.add('f', s.bk, { index: 99 });
  assert.equal(s.store.getState().cards.filter((x) => x.columnId === s.bk).at(-1).id, f);
});

test('WIP yumusak: uyari doner, kart eklenir', () => {
  const s = withBoard();
  s.add('1', s.ac); s.add('2', s.ac);
  const r = s.d({ type: 'card/add', boardId: s.B, columnId: s.ac, title: '3' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings.filter((w) => w.code === 'WIP_EXCEEDED'), [{ code: 'WIP_EXCEEDED', columnId: s.ac, count: 3, limit: 2 }]);
});

test('WIP katı: WIP_STRICT, durum ayni referans, geri alma yigini degismez; force gecer + uyari', () => {
  const s = withBoard();
  s.d({ type: 'board/update', boardId: s.B, patch: { strictWip: true } });
  s.add('1', s.ac); s.add('2', s.ac);
  const k = s.add('3', s.bk);
  const before = s.store.getState();
  const r = s.d({ type: 'card/move', cardId: k, toColumnId: s.ac });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'WIP_STRICT');
  assert.equal(r.error.columnId, s.ac);
  assert.equal(r.error.count, 3);
  assert.equal(r.error.limit, 2);
  assert.equal(s.store.getState(), before);
  const r2 = s.d({ type: 'card/add', boardId: s.B, columnId: s.ac, title: 'x' });
  assert.equal(r2.error.code, 'WIP_STRICT');
  assert.equal(s.store.getState(), before);
  s.store.undo(); // son basarili eylem: 3. kart eklemesi geri alinir (yigin bozulmamis)
  assert.equal(s.store.getState().cards.length, 2);
  s.store.redo();
  const f = s.d({ type: 'card/move', cardId: k, toColumnId: s.ac, force: true });
  assert.equal(f.ok, true);
  assert.ok(f.warnings.some((w) => w.code === 'WIP_EXCEEDED' && w.count === 3 && w.limit === 2));
  assert.equal(s.card(k).columnId, s.ac);
});

test('WIP katı: sutun siniri backlog/done ve limitsiz sutunda uygulanmaz; ayni sutunda yeniden siralama reddedilmez', () => {
  const s = withBoard();
  s.d({ type: 'board/update', boardId: s.B, patch: { strictWip: true } });
  s.add('1', s.ac); s.add('2', s.ac);
  const a = s.add('3', s.bk);
  assert.equal(code(s.d({ type: 'card/move', cardId: a, toColumnId: s.dn })), 'OK');
  const first = s.store.getState().cards.find((c) => c.columnId === s.ac).id;
  assert.equal(code(s.d({ type: 'card/move', cardId: first, toColumnId: s.ac, toIndex: 1 })), 'OK');
});

test('card/restore: WIP asilsa da reddedilmez, uyari verir', () => {
  const s = withBoard();
  s.d({ type: 'board/update', boardId: s.B, patch: { strictWip: true } });
  const x = s.add('x', s.ac);
  s.d({ type: 'card/archive', cardId: x });
  s.add('1', s.ac); s.add('2', s.ac);
  const r = s.d({ type: 'card/restore', cardId: x });
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => w.code === 'WIP_EXCEEDED' && w.count === 3));
  assert.equal(s.card(x).archivedAt, null);
});

test('PERSONAL_WIP_EXCEEDED: yalniz WIP degilken WIP olurken ve limit asilirsa', () => {
  const s = withBoard();
  s.d({ type: 'settings/update', patch: { personalWipLimit: 2 } });
  s.d({ type: 'column/update', boardId: s.B, columnId: s.qu, patch: { wipLimit: null } });
  s.d({ type: 'column/update', boardId: s.B, columnId: s.ac, patch: { wipLimit: null } });
  let r = s.d({ type: 'card/add', boardId: s.B, columnId: s.qu, title: '1' });
  assert.deepEqual(r.warnings, []);
  r = s.d({ type: 'card/add', boardId: s.B, columnId: s.qu, title: '2' });
  assert.deepEqual(r.warnings, []);
  r = s.d({ type: 'card/add', boardId: s.B, columnId: s.ac, title: '3' });
  assert.deepEqual(r.warnings, [{ code: 'PERSONAL_WIP_EXCEEDED', count: 3, limit: 2 }]);
  const id3 = r.id;
  // WIP icinde kuyruktan aktife tasima: WIP degilden WIP'e degil -> uyari yok
  const q = s.store.getState().cards.find((c) => c.columnId === s.qu).id;
  r = s.d({ type: 'card/move', cardId: q, toColumnId: s.ac });
  assert.deepEqual(r.warnings, []);
  // birikim kartini WIP yap: uyari
  const bk = s.add('bk', s.bk);
  r = s.d({ type: 'card/move', cardId: bk, toColumnId: s.qu });
  assert.deepEqual(r.warnings, [{ code: 'PERSONAL_WIP_EXCEEDED', count: 4, limit: 2 }]);
  assert.ok(id3);
});

test('EXPEDITE_EXCEEDED', () => {
  const s = withBoard();
  s.d({ type: 'column/update', boardId: s.B, columnId: s.ac, patch: { wipLimit: null } });
  let r = s.d({ type: 'card/add', boardId: s.B, columnId: s.ac, title: 'a1', cls: 'expedite' });
  assert.equal(r.warnings.some((w) => w.code === 'EXPEDITE_EXCEEDED'), false);
  r = s.d({ type: 'card/add', boardId: s.B, columnId: s.ac, title: 'a2', cls: 'expedite' });
  assert.deepEqual(r.warnings.filter((w) => w.code === 'EXPEDITE_EXCEEDED'), [{ code: 'EXPEDITE_EXCEEDED', count: 2, limit: 1 }]);
  // birikimdeki acil kart WIP degil
  r = s.d({ type: 'card/add', boardId: s.B, columnId: s.bk, title: 'a3', cls: 'expedite' });
  assert.equal(r.warnings.some((w) => w.code === 'EXPEDITE_EXCEEDED'), true, 'diger ikisi hala WIP: islemden sonraki sayim');
  // sinifi acile cevirme
  const std = s.add('std', s.ac);
  r = s.d({ type: 'card/update', cardId: std, patch: { cls: 'expedite' } });
  assert.deepEqual(r.warnings.filter((w) => w.code === 'EXPEDITE_EXCEEDED'), [{ code: 'EXPEDITE_EXCEEDED', count: 3, limit: 1 }]);
});

test('card/update', () => {
  const s = withBoard();
  const k = s.add('a', s.ac);
  const hist = clone(s.card(k).history);
  const r = s.d({ type: 'card/update', cardId: k, patch: { title: ' Yeni ', description: 'd', tags: ['a', 'a', ' b '], cls: 'intangible', due: '2026-12-31', checklist: [{ text: ' t1 ', done: true }, { id: 'x', text: 't2', done: false }] } });
  assert.equal(r.ok, true);
  const c = s.card(k);
  assert.equal(c.title, 'Yeni');
  assert.deepEqual(c.tags, ['a', 'b']);
  assert.equal(c.cls, 'intangible');
  assert.equal(c.due, '2026-12-31');
  assert.equal(c.checklist.length, 2);
  assert.equal(c.checklist[0].text, 't1');
  assert.match(c.checklist[0].id, /^t_/);
  assert.equal(c.checklist[1].id, 'x');
  assert.deepEqual(c.history, hist);
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: { due: null } })), 'OK');
  assert.equal(s.card(k).due, null);
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: { title: ' ' } })), 'EMPTY_TITLE');
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: { columnId: 'x' } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: { history: [] } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: { checklist: [{ text: 5 }] } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: { checklist: 'x' } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/update', cardId: k, patch: 'x' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'card/update', cardId: 'yok', patch: {} })), 'NOT_FOUND');
});

test('card/move: ayni sutunda yalniz sira (gecmis yok); farkli sutunda gecmis; CROSS_BOARD', () => {
  const s = withBoard();
  const a = s.add('a', s.bk), b = s.add('b', s.bk), c = s.add('c', s.bk);
  const h = clone(s.card(a).history);
  assert.equal(code(s.d({ type: 'card/move', cardId: a, toColumnId: s.bk, toIndex: 2 })), 'OK');
  assert.deepEqual(s.store.getState().cards.filter((x) => x.columnId === s.bk).map((x) => x.id), [b, c, a]);
  assert.deepEqual(s.card(a).history, h);
  s.d({ type: 'card/move', cardId: a, toColumnId: s.bk, toIndex: 0 });
  assert.deepEqual(s.store.getState().cards.filter((x) => x.columnId === s.bk).map((x) => x.id), [a, b, c]);
  s.clock.t = T(15, 10);
  s.d({ type: 'card/move', cardId: b, toColumnId: s.qu });
  assert.deepEqual(s.card(b).history, [{ col: s.bk, at: T(14, 9) }, { col: s.qu, at: T(15, 10) }]);
  // hedef sutuna toIndex ile
  s.d({ type: 'card/move', cardId: c, toColumnId: s.qu, toIndex: 0 });
  assert.deepEqual(s.store.getState().cards.filter((x) => x.columnId === s.qu).map((x) => x.id), [c, b]);
  // diger pano
  s.d({ type: 'board/add', name: 'Diger', template: 'bos', color: 'red' });
  const other = s.store.getState().boards[1].columns[1].id;
  assert.equal(code(s.d({ type: 'card/move', cardId: a, toColumnId: other })), 'CROSS_BOARD');
  assert.equal(code(s.d({ type: 'card/move', cardId: a, toColumnId: 'yok' })), 'NOT_FOUND');
  assert.equal(code(s.d({ type: 'card/move', cardId: 'yok', toColumnId: s.qu })), 'NOT_FOUND');
});

test('card/move: birikime geri donus ve bitmisten geri acma metrikleri', () => {
  const s = withBoard();
  s.clock.t = T(1, 9); const k = s.add('a', s.bk);
  s.clock.t = T(2, 9); s.d({ type: 'card/move', cardId: k, toColumnId: s.ac });
  s.clock.t = T(5, 9); s.d({ type: 'card/move', cardId: k, toColumnId: s.bk });
  s.clock.t = T(8, 9); s.d({ type: 'card/move', cardId: k, toColumnId: s.ac });
  s.clock.t = T(10, 9); s.d({ type: 'card/move', cardId: k, toColumnId: s.dn });
  assert.equal(metrics.cycleDays(s.card(k), s.board()), 3);
  s.clock.t = T(12, 9); s.d({ type: 'card/move', cardId: k, toColumnId: s.ac });
  assert.equal(metrics.doneAt(s.card(k), s.board()), null);
  s.clock.t = T(13, 9); s.d({ type: 'card/move', cardId: k, toColumnId: s.dn });
  assert.equal(metrics.cycleDays(s.card(k), s.board()), 6); // 13-8+1
});

test('engel: block/unblock, hatalar, done kapatir', () => {
  const s = withBoard();
  const k = s.add('a', s.ac);
  assert.equal(code(s.d({ type: 'card/unblock', cardId: k })), 'NOT_BLOCKED');
  assert.equal(code(s.d({ type: 'card/block', cardId: k, reason: '  ' })), 'INVALID_PATCH');
  s.clock.t = T(14, 10);
  assert.equal(code(s.d({ type: 'card/block', cardId: k, reason: ' API ' })), 'OK');
  assert.deepEqual(s.card(k).blocked, { reason: 'API', since: T(14, 10) });
  assert.equal(code(s.d({ type: 'card/block', cardId: k, reason: 'x' })), 'ALREADY_BLOCKED');
  s.clock.t = T(14, 16);
  assert.equal(code(s.d({ type: 'card/unblock', cardId: k })), 'OK');
  assert.equal(s.card(k).blocked, null);
  assert.deepEqual(s.card(k).blocks, [{ reason: 'API', from: T(14, 10), to: T(14, 16) }]);
  s.d({ type: 'card/block', cardId: k, reason: 'ikinci' });
  s.clock.t = T(15, 9);
  s.d({ type: 'card/move', cardId: k, toColumnId: s.dn });
  assert.equal(s.card(k).blocked, null);
  assert.deepEqual(s.card(k).blocks[1], { reason: 'ikinci', from: T(14, 16), to: T(15, 9) });
  assert.equal(code(s.d({ type: 'card/block', cardId: 'yok', reason: 'x' })), 'NOT_FOUND');
});

test('card/archive, restore, delete', () => {
  const s = withBoard();
  const k = s.add('a', s.bk);
  s.clock.t = T(15);
  assert.equal(code(s.d({ type: 'card/archive', cardId: k })), 'OK');
  assert.equal(s.card(k).archivedAt, T(15));
  assert.equal(code(s.d({ type: 'card/restore', cardId: k })), 'OK');
  assert.equal(s.card(k).archivedAt, null);
  assert.equal(code(s.d({ type: 'card/delete', cardId: k })), 'OK');
  assert.equal(s.card(k), undefined);
  assert.equal(code(s.d({ type: 'card/delete', cardId: k })), 'NOT_FOUND');
  assert.equal(code(s.d({ type: 'card/archive', cardId: 'yok' })), 'NOT_FOUND');
});

test('settings/update, review/set, sample/clear', () => {
  const s = withBoard();
  assert.equal(code(s.d({ type: 'settings/update', patch: { personalWipLimit: 0 } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'settings/update', patch: { doneVisibleDays: 1.5 } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'settings/update', patch: { theme: 'mor' } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'settings/update', patch: { baska: 1 } })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'settings/update', patch: { theme: 'dark', personalWipLimit: 7, doneVisibleDays: 30 } })), 'OK');
  assert.deepEqual(s.store.getState().settings, { theme: 'dark', personalWipLimit: 7, doneVisibleDays: 30 });
  assert.equal(code(s.d({ type: 'review/set', weekKey: 'hafta', text: 'x' })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'review/set', weekKey: '2026-W50', text: 5 })), 'INVALID_PATCH');
  assert.equal(code(s.d({ type: 'review/set', weekKey: '2026-W50', text: 'iyi hafta' })), 'OK');
  assert.deepEqual(s.store.getState().reviews, { '2026-W50': 'iyi hafta' });
  // ornek temizleme
  const smp = model.createBoard({ name: 'Ornek', template: 'bos', color: 'red' }, T(1), (p) => p + 'smp');
  smp.sample = true;
  const ws = clone(s.store.getState());
  ws.boards.push(smp);
  ws.cards.push(model.createCard({ title: 'o' }, smp, smp.columns[0].id, T(1), (p) => p + 'smp'));
  s.store.replaceState(ws);
  assert.equal(s.store.canUndo(), false);
  assert.equal(code(s.d({ type: 'sample/clear' })), 'OK');
  assert.equal(s.store.getState().boards.length, 1);
  assert.equal(s.store.getState().cards.every((c) => c.boardId === s.B), true);
});

// ---------- ice aktarma ----------
test('workspace/import: gecersiz dosya INVALID_IMPORT, durum ayni', () => {
  const s = withBoard();
  s.add('a', s.bk);
  const before = s.store.getState();
  for (const w of [null, 'x', {}, { schema: 9, boards: [], cards: [] }, { schema: 1, boards: 'x' }]) {
    const r = s.d({ type: 'workspace/import', workspace: w, mode: 'replace' });
    assert.equal(r.ok, false);
    assert.equal(r.error.code, 'INVALID_IMPORT');
    assert.ok(Array.isArray(r.error.errors) && r.error.errors.length > 0);
    assert.equal(s.store.getState(), before);
  }
  assert.equal(code(s.d({ type: 'workspace/import', workspace: clone(before), mode: 'ucuncu' })), 'INVALID_PATCH');
});

test('workspace/import replace', () => {
  const s = withBoard();
  s.add('a', s.bk);
  const other = withBoard();
  other.add('z', other.bk);
  const incoming = clone(other.store.getState());
  const r = s.d({ type: 'workspace/import', workspace: incoming, mode: 'replace' });
  assert.equal(r.ok, true);
  assert.deepEqual(s.store.getState(), incoming);
  s.store.undo();
  assert.equal(s.store.getState().cards[0].title, 'a');
});

test('workspace/import merge: kimlik cakismasi kayipsiz, sarkan atifsiz, ayarlar korunur', () => {
  const s = withBoard();
  const a = s.add('a', s.ac);
  s.d({ type: 'column/add', boardId: s.B, name: 'Gozden', columnType: 'active' });
  s.d({ type: 'settings/update', patch: { personalWipLimit: 9 } });
  // ayni kimliklerle ikinci calisma alani (ayni idGen sirasi)
  const t = withBoard();
  const k2 = t.add('z', t.ac);
  t.d({ type: 'column/add', boardId: t.B, name: 'Eski', columnType: 'queue' });
  const eski = t.board().columns.find((c) => c.name === 'Eski').id;
  const k3 = t.add('y', eski);
  t.d({ type: 'column/delete', boardId: t.B, columnId: eski, moveCardsTo: t.dn });
  t.d({ type: 'settings/update', patch: { personalWipLimit: 2 } });
  t.d({ type: 'review/set', weekKey: '2026-W50', text: 'ice' });
  const incoming = clone(t.store.getState());
  const beforeBoards = s.store.getState().boards.length;
  const r = s.d({ type: 'workspace/import', workspace: incoming, mode: 'merge' });
  assert.equal(r.ok, true, JSON.stringify(r));
  const st = s.store.getState();
  assert.equal(st.boards.length, beforeBoards + 1);
  assert.equal(st.cards.length, 3);
  assert.equal(st.settings.personalWipLimit, 9);
  assert.equal(st.reviews['2026-W50'], 'ice');
  assert.deepEqual(model.validateWorkspace(st), { ok: true, errors: [] });
  const nb = st.boards[1];
  assert.notEqual(nb.id, s.B);
  const moved = st.cards.filter((c) => c.boardId === nb.id);
  assert.equal(moved.length, 2);
  assert.deepEqual(moved.map((c) => c.title).sort(), ['y', 'z']);
  assert.equal(new Set(st.cards.map((c) => c.id)).size, 3);
  // eski pano ve kart degismedi
  assert.equal(st.cards.find((c) => c.id === a).title, 'a');
  // silinmis sutun izi yeni kimlikle eslendi
  const y = moved.find((c) => c.title === 'y');
  assert.equal(nb.removedColumns.length, 1);
  assert.equal(y.history.some((h) => h.col === nb.removedColumns[0].id), true);
  assert.ok(k2 && k3);
});

// ---------- geri al / ileri al ----------
test('undo/redo: N eylem + N geri al = baslangic; yeni eylem ileri almayi siler', () => {
  const s = withBoard();
  const start = clone(s.store.getState());
  const ids = [];
  for (let i = 0; i < 6; i++) ids.push(s.add('k' + i, s.bk));
  s.d({ type: 'card/move', cardId: ids[0], toColumnId: s.qu });
  s.d({ type: 'card/block', cardId: ids[0], reason: 'x' });
  s.d({ type: 'column/add', boardId: s.B, name: 'G', columnType: 'active' });
  const end = clone(s.store.getState());
  for (let i = 0; i < 9; i++) assert.equal(s.store.undo(), true);
  assert.deepEqual(s.store.getState().cards, []);
  assert.equal(s.store.canUndo(), true, 'pano eklemesi hala geri alinabilir');
  assert.equal(s.store.undo(), true);
  assert.equal(s.store.canUndo(), false);
  assert.equal(s.store.undo(), false);
  assert.deepEqual(s.store.getState(), model.createWorkspace(T(1)));
  for (let i = 0; i < 10; i++) assert.equal(s.store.redo(), true);
  assert.equal(s.store.redo(), false);
  assert.deepEqual(s.store.getState(), end);
  s.store.undo();
  assert.equal(s.store.canRedo(), true);
  s.d({ type: 'card/add', boardId: s.B, title: 'yeni' });
  assert.equal(s.store.canRedo(), false);
  assert.ok(start);
});

test('undo: basarisiz eylem yigina girmez', () => {
  const s = withBoard();
  s.d({ type: 'card/add', boardId: s.B, title: '' });
  s.store.undo(); // board/add geri alinir
  assert.equal(s.store.getState().boards.length, 0);
});

test('geri alma siniri 100', () => {
  const s = withBoard();
  for (let i = 0; i < 130; i++) s.add('k' + i, s.bk);
  let n = 0;
  while (s.store.undo()) n++;
  assert.equal(n, 100);
  assert.equal(s.store.getState().cards.length, 30);
  const s2 = withBoard({ historyLimit: 3 });
  for (let i = 0; i < 10; i++) s2.add('k' + i, s2.bk);
  let m = 0;
  while (s2.store.undo()) m++;
  assert.equal(m, 3);
});

test('subscribe: dispatch/undo/redo/replace, meta, unsubscribe, dinleyici hatasi', () => {
  const s = withBoard();
  const seen = [];
  const un = s.store.subscribe((st, meta) => seen.push([meta.source, meta.action && meta.action.type, meta.warnings.length, st === s.store.getState()]));
  s.store.subscribe(() => { throw new Error('dinleyici hatasi'); });
  const act = { type: 'card/add', boardId: s.B, title: 'a' };
  s.d(act);
  s.d({ type: 'card/add', boardId: s.B, title: '' }); // basarisiz: bildirim yok
  s.store.undo();
  s.store.redo();
  s.store.replaceState(model.createWorkspace(T(2)));
  assert.deepEqual(seen.map((x) => x[0]), ['dispatch', 'undo', 'redo', 'replace']);
  assert.equal(seen[0][1], 'card/add');
  assert.ok(seen.every((x) => x[3]));
  un();
  s.d(act);
  assert.equal(seen.length, 4);
});

test('replaceState gecmisi sifirlar; store girdiyi kopyalar', () => {
  const s = withBoard();
  s.add('a', s.bk);
  const ws = model.createWorkspace(T(3));
  s.store.replaceState(ws);
  assert.equal(s.store.canUndo(), false);
  assert.equal(s.store.canRedo(), false);
  ws.boards.push({ bozuk: true });
  assert.equal(s.store.getState().boards.length, 0);
});

test('varsayilan idGen ve saat: kimlikler eslesiz ve oneklidir', () => {
  const store = storeMod.create(model.createWorkspace(Date.now()));
  const r = store.dispatch({ type: 'board/add', name: 'x', template: 'bos', color: 'blue' });
  assert.match(r.id, /^b_/);
  const ids = new Set();
  for (let i = 0; i < 200; i++) {
    const c = store.dispatch({ type: 'card/add', boardId: r.id, title: 't' + i });
    assert.match(c.id, /^k_/);
    ids.add(c.id);
  }
  assert.equal(ids.size, 200);
  assert.equal(model.validateWorkspace(store.getState()).ok, true);
});

test('kimlik cakismasi: idGen ayni deger uretse bile eslesiz kimlik', () => {
  const store = storeMod.create(model.createWorkspace(T(1)), { now: () => T(2), idGen: (p) => p + 'sabit' });
  const r = store.dispatch({ type: 'board/add', name: 'x', template: 'kisisel', color: 'blue' });
  assert.equal(r.ok, true);
  for (let i = 0; i < 3; i++) assert.equal(store.dispatch({ type: 'card/add', boardId: r.id, title: 'a' }).ok, true);
  assert.equal(model.validateWorkspace(store.getState()).ok, true);
});

// ---------- fuzz ----------
function lcg(seed) { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }

const JUNK = [undefined, null, 0, -1, 1.5, NaN, Infinity, '', ' ', 'x', 'c_2', true, false, [], {}, [1], { a: 1 }, () => 1, Symbol('s'), '2026-12-31', 'expedite', 'done', 1e21];

test('fuzz: 1000 cop/rastgele eylem firlatmaz, basarisizlik durumu degistirmez, degismezler korunur', () => {
  const rnd = lcg(12345);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const s = withBoard();
  const TYPES = ['board/add', 'board/update', 'board/delete', 'column/add', 'column/update', 'column/move', 'column/delete',
    'card/add', 'card/update', 'card/move', 'card/block', 'card/unblock', 'card/archive', 'card/restore', 'card/delete',
    'settings/update', 'review/set', 'sample/clear', 'workspace/import', 'yok'];
  const KEYS = ['boardId', 'columnId', 'cardId', 'toColumnId', 'toIndex', 'index', 'moveCardsTo', 'name', 'title', 'type', 'template', 'color',
    'cls', 'due', 'reason', 'force', 'wipLimit', 'policy', 'patch', 'weekKey', 'text', 'workspace', 'mode', 'tags', 'checklist', 'description'];
  const PATCH_KEYS = ['name', 'color', 'strictWip', 'archived', 'type', 'wipLimit', 'policy', 'title', 'description', 'tags', 'checklist', 'cls', 'due',
    'theme', 'personalWipLimit', 'doneVisibleDays', 'columnId', 'history'];
  let accepted = 0, rejected = 0;
  for (let i = 0; i < 1000; i++) {
    const st = s.store.getState();
    const boards = st.boards, cards = st.cards;
    const b = boards.length ? pick(boards) : null;
    const ids = {
      boardId: () => (b && rnd() < 0.85 ? b.id : pick(JUNK)),
      columnId: () => (b && rnd() < 0.85 ? pick(b.columns).id : pick(JUNK)),
      cardId: () => (cards.length && rnd() < 0.85 ? pick(cards).id : pick(JUNK)),
      toColumnId: () => (b && rnd() < 0.85 ? pick(b.columns).id : pick(JUNK)),
      moveCardsTo: () => (b && rnd() < 0.7 ? pick(b.columns).id : pick(JUNK)),
      toIndex: () => (rnd() < 0.7 ? Math.floor(rnd() * 6) - 1 : pick(JUNK)),
      index: () => (rnd() < 0.7 ? Math.floor(rnd() * 6) - 1 : pick(JUNK)),
      type: () => (rnd() < 0.7 ? pick(['backlog', 'queue', 'active', 'done']) : pick(JUNK)),
      template: () => (rnd() < 0.7 ? pick(['kisisel', 'yazilim', 'bos']) : pick(JUNK)),
      color: () => (rnd() < 0.7 ? pick(model.PALETTE) : pick(JUNK)),
      cls: () => (rnd() < 0.7 ? pick(model.CLASSES) : pick(JUNK)),
      title: () => (rnd() < 0.7 ? 'Kart ' + i : pick(JUNK)),
      name: () => (rnd() < 0.7 ? 'Ad ' + i : pick(JUNK)),
      weekKey: () => (rnd() < 0.7 ? '2026-W50' : pick(JUNK)),
      wipLimit: () => (rnd() < 0.6 ? 1 + Math.floor(rnd() * 3) : pick(JUNK)),
      due: () => (rnd() < 0.6 ? '2026-12-' + String(10 + Math.floor(rnd() * 20)) : pick(JUNK)),
      reason: () => (rnd() < 0.7 ? 'neden' : pick(JUNK)),
      force: () => rnd() < 0.5,
      workspace: () => (rnd() < 0.3 ? clone(st) : pick(JUNK)),
      mode: () => pick(['replace', 'merge', 'x']),
      patch: () => {
        const p = {};
        const n = Math.floor(rnd() * 3);
        for (let j = 0; j < n; j++) {
          const k = pick(PATCH_KEYS);
          p[k] = k === 'type' ? ids.type() : k === 'cls' ? ids.cls() : k === 'color' ? ids.color() : k === 'due' ? ids.due() : k === 'wipLimit' ? ids.wipLimit()
            : k === 'theme' ? pick(['dark', 'light', 'x']) : k === 'title' || k === 'name' ? ids.title() : pick(JUNK);
        }
        return p;
      }
    };
    const a = { type: pick(TYPES) };
    const n = Math.floor(rnd() * 6) + 1;
    for (let j = 0; j < n; j++) {
      const k = pick(KEYS);
      a[k] = ids[k] ? ids[k]() : pick(JUNK);
    }
    // gercekci eylem sansi
    if (rnd() < 0.5) {
      if (b) {
        const real = pick([
          { type: 'card/add', boardId: b.id, columnId: pick(b.columns).id, title: 'K' + i, cls: pick(model.CLASSES), force: rnd() < 0.3 },
          { type: 'card/move', cardId: cards.length ? pick(cards).id : 'x', toColumnId: pick(b.columns).id, toIndex: Math.floor(rnd() * 4), force: rnd() < 0.5 },
          { type: 'card/block', cardId: cards.length ? pick(cards).id : 'x', reason: 'r' },
          { type: 'card/unblock', cardId: cards.length ? pick(cards).id : 'x' },
          { type: 'card/archive', cardId: cards.length ? pick(cards).id : 'x' },
          { type: 'card/restore', cardId: cards.length ? pick(cards).id : 'x' },
          { type: 'column/add', boardId: b.id, name: 'S' + i, columnType: pick(['queue', 'active', 'done', 'backlog']), wipLimit: rnd() < 0.5 ? 2 : null },
          { type: 'column/delete', boardId: b.id, columnId: pick(b.columns).id, moveCardsTo: pick(b.columns).id },
          { type: 'column/move', boardId: b.id, columnId: pick(b.columns).id, toIndex: Math.floor(rnd() * b.columns.length) },
          { type: 'board/update', boardId: b.id, patch: { strictWip: rnd() < 0.5 } },
          { type: 'card/delete', cardId: cards.length ? pick(cards).id : 'x' }
        ]);
        Object.assign(a, real);
        Object.keys(a).forEach((k) => { if (k !== 'type' && !(k in real)) delete a[k]; });
      } else {
        Object.assign(a, { type: 'board/add', name: 'N', template: pick(['kisisel', 'yazilim', 'bos']), color: 'red' });
      }
    }
    s.clock.t += Math.floor(rnd() * 3600000 * 6);
    let r;
    assert.doesNotThrow(() => { r = s.d(a); }, JSON.stringify(a));
    assert.equal(typeof r.ok, 'boolean');
    if (!r.ok) {
      rejected++;
      assert.equal(s.store.getState(), st, 'basarisiz eylem durumu degistirmemeli: ' + JSON.stringify(a));
      assert.equal(typeof r.error.code, 'string');
      assert.equal(typeof r.error.message, 'string');
    } else {
      accepted++;
      const v = model.validateWorkspace(s.store.getState());
      assert.deepEqual(v.errors, [], JSON.stringify(a));
      assert.ok(Array.isArray(r.warnings));
    }
    if (rnd() < 0.08) { s.store.undo(); }
    if (rnd() < 0.04) { s.store.redo(); }
    assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
  }
  assert.ok(accepted > 100 && rejected > 100, accepted + '/' + rejected);
});

test('A1: gecmis degismezi; ayni sutunda yeniden siralama gecmise giris eklemez', () => {
  const rnd = lcg(99);
  const s = withBoard();
  for (let i = 0; i < 8; i++) s.add('k' + i, s.bk);
  for (let i = 0; i < 300; i++) {
    const st = s.store.getState();
    const c = st.cards[Math.floor(rnd() * st.cards.length)];
    const cols = st.boards[0].columns;
    const target = cols[Math.floor(rnd() * cols.length)].id;
    s.clock.t += 1000 * 60 * Math.floor(rnd() * 600);
    const hLen = c.history.length;
    s.d({ type: 'card/move', cardId: c.id, toColumnId: target, toIndex: Math.floor(rnd() * 3), force: true });
    const after = s.card(c.id);
    assert.equal(after.history.length, target === c.columnId ? hLen : hLen + 1);
  }
  assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
});

test('saat geriye giderse gecmis zamanlari azalmaz (I3)', () => {
  const s = withBoard();
  s.clock.t = T(20);
  const k = s.add('a', s.bk);
  s.clock.t = T(10); // saat geri
  assert.equal(code(s.d({ type: 'card/move', cardId: k, toColumnId: s.ac })), 'OK');
  assert.equal(model.validateWorkspace(s.store.getState()).ok, true);
  assert.equal(s.card(k).history[1].at, T(20));
});

test('column/add: sutun turu columnType / colType / payload.type ile verilebilir (type eylem turuyle cakisir)', () => {
  const s = withBoard();
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'a', colType: 'active' })), 'OK');
  assert.equal(code(s.d({ type: 'column/add', payload: { boardId: s.B, name: 'b', type: 'queue' } })), 'OK');
  assert.equal(code(s.d({ type: 'column/add', boardId: s.B, name: 'c' })), 'INVALID_PATCH');
  assert.deepEqual(s.board().columns.map((c) => c.name).slice(1, 4), ['Sıradaki', 'Yapılıyor', 'a']);
});
