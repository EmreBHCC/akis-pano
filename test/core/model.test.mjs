import { test } from 'node:test';
import assert from 'node:assert/strict';
import { model, mkBoard, mkCard, mkWs, T, TT, clone } from './helpers.mjs';

function counterGen() { let n = 0; return (p) => p + (++n); }

test('sabitler: SCHEMA, PALETTE, TEMPLATES', () => {
  assert.equal(model.SCHEMA, 1);
  assert.deepEqual(model.PALETTE, ['slate', 'red', 'amber', 'green', 'teal', 'blue', 'violet', 'pink']);
  const k = model.TEMPLATES.kisisel;
  assert.deepEqual(k.map((c) => c.type), ['backlog', 'queue', 'active', 'done']);
  assert.deepEqual(k.map((c) => c.name), ['Birikim', 'Sıradaki', 'Yapılıyor', 'Bitti']);
  assert.deepEqual(k.map((c) => c.wipLimit), [null, 3, 2, null]);
  assert.equal(k[0].policy, 'Fikirler ve istekler. Üstteki önce.');
  assert.equal(k[1].policy, 'Giriş: ne yapılacağı belli, hemen başlanabilir.');
  assert.equal(k[2].policy, "Giriş: Sıradaki'nin en üstünden çekilir. Çıkış: bitti tanımı sağlandı.");
  assert.equal(k[3].policy, 'Teslim edildi ya da kullanıldı.');
  const y = model.TEMPLATES.yazilim;
  assert.deepEqual(y.map((c) => c.name), ['Birikim', 'Hazır', 'Geliştirme', 'Gözden geçirme', 'Bitti']);
  assert.deepEqual(y.map((c) => c.type), ['backlog', 'queue', 'active', 'active', 'done']);
  assert.deepEqual(y.map((c) => c.wipLimit), [null, 3, 2, 2, null]);
  const b = model.TEMPLATES.bos;
  assert.deepEqual(b.map((c) => c.name), ['Yapılacak', 'Yapılıyor', 'Bitti']);
  assert.deepEqual(b.map((c) => c.type), ['backlog', 'active', 'done']);
  assert.deepEqual(b.map((c) => c.wipLimit), [null, 3, null]);
});

test('createWorkspace', () => {
  const ws = model.createWorkspace(T(14));
  assert.equal(ws.schema, 1);
  assert.equal(ws.createdAt, T(14));
  assert.deepEqual(ws.settings, { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 });
  assert.deepEqual(ws.reviews, {});
  assert.deepEqual(ws.boards, []);
  assert.deepEqual(ws.cards, []);
  assert.equal(model.validateWorkspace(ws).ok, true);
});

test('createBoard: sablon, kimlikler, alanlar', () => {
  const b = model.createBoard({ name: ' Site ', template: 'yazilim', color: 'violet' }, T(14), counterGen());
  assert.equal(b.id, 'b_1');
  assert.equal(b.name, 'Site');
  assert.equal(b.color, 'violet');
  assert.equal(b.strictWip, false);
  assert.equal(b.sample, false);
  assert.equal(b.archived, false);
  assert.equal(b.createdAt, T(14));
  assert.deepEqual(b.removedColumns, []);
  assert.deepEqual(b.columns.map((c) => c.id), ['c_2', 'c_3', 'c_4', 'c_5', 'c_6']);
  assert.equal(b.columns[3].name, 'Gözden geçirme');
  // sablon degistirilirse sonradan pano etkilenmez
  b.columns[0].name = 'X';
  assert.equal(model.TEMPLATES.yazilim[0].name, 'Birikim');
});

test('createCard: gecmis ilk giris, bicim', () => {
  const board = mkBoard();
  const c = model.createCard({ title: '  Ilk  ', tags: ['a'], cls: 'fixed', due: '2026-12-20' }, board, 'ac', T(14), counterGen());
  assert.equal(c.id, 'k_1');
  assert.equal(c.boardId, 'b1');
  assert.equal(c.columnId, 'ac');
  assert.equal(c.title, 'Ilk');
  assert.equal(c.cls, 'fixed');
  assert.equal(c.due, '2026-12-20');
  assert.deepEqual(c.history, [{ col: 'ac', at: T(14) }]);
  assert.equal(c.createdAt, T(14));
  assert.equal(c.archivedAt, null);
  assert.equal(c.blocked, null);
  assert.deepEqual(c.blocks, []);
  const d = model.createCard({ title: 'x' }, board, 'bk', T(14), counterGen());
  assert.equal(d.cls, 'standard');
  assert.equal(d.due, null);
  assert.deepEqual(d.tags, []);
  assert.equal(d.description, '');
});

function valid() {
  return mkWs([mkBoard()], [
    mkCard('k1', [['bk', T(1)], ['ac', T(3)]]),
    mkCard('k2', [['bk', T(2)]])
  ]);
}

test('validateWorkspace: gecerli calisma alani', () => {
  const r = model.validateWorkspace(valid());
  assert.deepEqual(r, { ok: true, errors: [] });
});

// Her ihlal icin hata beklenir
const violations = {
  'I1 pano kimligi': (w) => { w.boards.push(mkBoard({ id: 'b1' })); },
  'I1 sutun kimligi (silinmis dahil)': (w) => { w.boards[0].removedColumns.push({ id: 'ac', name: 'E', type: 'active' }); },
  'I1 sutun kimligi iki pano': (w) => { w.boards.push(mkBoard({ id: 'b2' })); },
  'I1 kart kimligi': (w) => { w.cards[1].id = 'k1'; },
  'I2 pano yok': (w) => { w.cards[0].boardId = 'yok'; },
  'I2 sutun yok': (w) => { w.cards[0].columnId = 'yok'; w.cards[0].history[1].col = 'yok'; },
  'I2 silinmis sutun kartin sutunu': (w) => {
    w.boards[0].removedColumns.push({ id: 'eski', name: 'E', type: 'active' });
    w.cards[0].columnId = 'eski'; w.cards[0].history[1].col = 'eski';
  },
  'I3 bos gecmis': (w) => { w.cards[0].history = []; },
  'I3 ilk at createdAt degil': (w) => { w.cards[0].history[0].at = T(1) + 5; },
  'I3 at azalan': (w) => { w.cards[0].history[1].at = T(1) - 5; },
  'I3 ardisik ayni sutun': (w) => { w.cards[0].history.push({ col: 'ac', at: T(4) }); },
  'I3 son giris sutunla uyumsuz': (w) => { w.cards[0].columnId = 'qu'; },
  'I3 gecmiste bilinmeyen sutun': (w) => { w.cards[0].history.splice(1, 0, { col: 'hayalet', at: T(2) }); },
  'I4 done yok': (w) => { w.boards[0].columns.pop(); w.cards[0].columnId = 'ac'; w.cards[0].history = [{ col: 'ac', at: T(1) }]; },
  'I4 backlog en solda degil': (w) => { const c = w.boards[0].columns; [c[0], c[1]] = [c[1], c[0]]; },
  'I4 done en sagda degil': (w) => { const c = w.boards[0].columns; [c[2], c[3]] = [c[3], c[2]]; },
  'I5 wipLimit 0': (w) => { w.boards[0].columns[2].wipLimit = 0; },
  'I5 wipLimit kesirli': (w) => { w.boards[0].columns[2].wipLimit = 1.5; },
  'I5 wipLimit metin': (w) => { w.boards[0].columns[2].wipLimit = '2'; },
  'I5 backlogda limit': (w) => { w.boards[0].columns[0].wipLimit = 3; },
  'I5 done da limit': (w) => { w.boards[0].columns[3].wipLimit = 3; },
  'I6 cls gecersiz': (w) => { w.cards[0].cls = 'acil'; },
  'I6 due bicim': (w) => { w.cards[0].due = '14/12/2026'; },
  'I6 due olmayan gun': (w) => { w.cards[0].due = '2026-02-31'; },
  'I6 baslik bos': (w) => { w.cards[0].title = ''; },
  'I6 baslik bosluklu': (w) => { w.cards[0].title = '   '; },
  'I6 baslik kirpilmamis': (w) => { w.cards[0].title = ' a '; },
  'I7 limit 0': (w) => { w.settings.personalWipLimit = 0; },
  'I7 limit kesir': (w) => { w.settings.doneVisibleDays = 2.5; },
  'I7 tema': (w) => { w.settings.theme = 'mor'; },
  'I8 blocked bicim': (w) => { w.cards[0].blocked = 'engel'; },
  'I8 blocked since': (w) => { w.cards[0].blocked = { reason: 'x' }; },
  'I8 blocks from>to': (w) => { w.cards[0].blocks = [{ reason: 'x', from: T(5), to: T(4) }]; },
  'sutun turu gecersiz': (w) => { w.boards[0].columns[1].type = 'x'; },
  'cards dizi degil': (w) => { w.cards = {}; },
  'boards dizi degil': (w) => { w.boards = null; },
  'schema yanlis': (w) => { w.schema = 2; }
};
for (const [name, mut] of Object.entries(violations)) {
  test('validateWorkspace yakalar: ' + name, () => {
    const w = clone(valid());
    if (name === 'I1 sutun kimligi iki pano') w.boards.push(mkBoard({ id: 'b2' }));
    else mut(w);
    const r = model.validateWorkspace(w);
    assert.equal(r.ok, false, name);
    assert.ok(r.errors.length >= 1);
    assert.ok(r.errors.every((e) => typeof e === 'string'));
  });
}

test('validateWorkspace: cop girdide firlatmaz', () => {
  const junk = [undefined, null, 0, 1, 'x', [], {}, true, () => 1, { boards: 5 }, { schema: 1, boards: [null], cards: [1] },
    { schema: 1, boards: [{ columns: 5 }], cards: [{ history: 'x' }] }, { schema: 1, settings: null, boards: [], cards: [] },
    { schema: 1, settings: {}, boards: [{ id: 'b', columns: [null] }], cards: [{ id: 'k', history: [null] }] }];
  for (const j of junk) {
    const r = model.validateWorkspace(j);
    assert.equal(r.ok, false);
  }
});

test('validateWorkspace: eksik istege bagli alanlar tolere edilir', () => {
  const w = valid();
  delete w.boards[0].removedColumns;
  delete w.cards[0].blocks;
  delete w.cards[0].blocked;
  delete w.cards[0].archivedAt;
  assert.equal(model.validateWorkspace(w).ok, true);
});

test('migrate: gecerli, eksikleri tamamlar, kopya doner', () => {
  const w = valid();
  delete w.boards[0].removedColumns;
  delete w.cards[0].blocks;
  const r = model.migrate(w);
  assert.equal(r.ok, true);
  assert.notEqual(r.workspace, w);
  assert.deepEqual(r.workspace.boards[0].removedColumns, []);
  assert.deepEqual(r.workspace.cards[0].blocks, []);
  assert.equal(r.workspace.cards[0].blocked, null);
  assert.equal(r.workspace.cards[0].archivedAt, null);
  assert.equal(model.validateWorkspace(r.workspace).ok, true);
});

test('migrate: schema yok / buyuk / gecersiz yapi reddedilir', () => {
  const w = valid();
  delete w.schema;
  assert.equal(model.migrate(w).ok, false);
  const w2 = valid(); w2.schema = 2;
  const r2 = model.migrate(w2);
  assert.equal(r2.ok, false);
  assert.ok(r2.errors.length > 0);
  assert.equal(model.migrate(null).ok, false);
  assert.equal(model.migrate('x').ok, false);
  const w3 = valid(); w3.cards[0].cls = 'x';
  assert.equal(model.migrate(w3).ok, false);
  const cyc = valid(); cyc.self = cyc;
  assert.doesNotThrow(() => model.migrate(cyc));
});

test('sweepDone: yalniz eski bitmisleri arsivler (doneVisibleDays=14)', () => {
  // now = 14 Ara 12:00; esik = startOfDay(14 Ara - 13 gun) = 1 Ara 00:00
  const now = T(14);
  const cards = [
    mkCard('eski', [['bk', T(1, 8)], ['dn', TT(2026, 11, 30, 23, 59)]]),    // 30 Kas: arsivlenir
    mkCard('sinirda', [['bk', T(1, 8)], ['dn', T(1, 0, 0)]]),                 // 1 Ara 00:00: kalir
    mkCard('yeni', [['bk', T(1, 8)], ['dn', T(13)]]),
    mkCard('aktif', [['bk', T(1, 8)], ['ac', T(2)]]),
    mkCard('zatenArsiv', [['bk', T(1, 8)], ['dn', TT(2026, 11, 20)]], { archivedAt: T(5) })
  ];
  const ws = mkWs([mkBoard()], cards);
  const out = model.sweepDone(ws, now);
  const by = Object.fromEntries(out.cards.map((c) => [c.id, c]));
  assert.equal(by.eski.archivedAt, now);
  assert.equal(by.sinirda.archivedAt, null);
  assert.equal(by.yeni.archivedAt, null);
  assert.equal(by.aktif.archivedAt, null);
  assert.equal(by.zatenArsiv.archivedAt, T(5));
  assert.equal(ws.cards[0].archivedAt, null, 'girdi degismez');
});

test('sweepDone: bitmisten geri acilan kart (sutunu done degil) arsivlenmez', () => {
  const c = mkCard('geri', [['bk', T(1, 8)], ['dn', TT(2026, 11, 20)], ['ac', T(10)]]);
  const out = model.sweepDone(mkWs([mkBoard()], [c]), T(14));
  assert.equal(out.cards[0].archivedAt, null);
});

test('columnType: silinmis sutun izinden de bulur', () => {
  const b = mkBoard({ removedColumns: [{ id: 'eski', name: 'E', type: 'queue' }] });
  assert.equal(model.columnType(b, 'ac'), 'active');
  assert.equal(model.columnType(b, 'eski'), 'queue');
  assert.equal(model.columnType(b, 'yok'), null);
});

test('migrate ve validateWorkspace: bozuk yapilarda firlatmaz', () => {
  const base = () => ({ schema: 1, createdAt: 1, settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 }, reviews: {}, boards: [], cards: [] });
  const junk = [];
  for (const key of ['boards', 'cards', 'settings', 'reviews']) {
    for (const v of ['x', 5, null, {}, [null], [1], true]) { const w = base(); w[key] = v; junk.push(w); }
  }
  for (const v of ['x', null, 5, [], {}, [null], [{}]]) {
    for (const f of ['columns', 'removedColumns']) { const w = base(); w.boards = [{ id: 'b', name: 'n', color: 'blue', [f]: v }]; junk.push(w); }
  }
  for (const f of ['history', 'checklist', 'blocks', 'tags', 'blocked']) {
    for (const v of ['x', 5, null, {}, [null], [1], [[]]]) {
      const w = valid(); w.cards[0][f] = v; junk.push(w);
    }
  }
  for (const w of junk) {
    assert.doesNotThrow(() => model.validateWorkspace(w));
    assert.doesNotThrow(() => model.migrate(w));
    assert.equal(typeof model.migrate(w).ok, 'boolean');
  }
  assert.equal(model.migrate({ schema: 1, boards: 'x' }).ok, false);
  assert.equal(model.migrate({ schema: 1, boards: [null], cards: [null] }).ok, false);
});
