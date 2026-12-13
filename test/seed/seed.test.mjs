import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const seed = require('../../js/seed.js');

const NOW = new Date(2026, 11, 14, 12, 0, 0).getTime();
const DAY = 86400000;

// ---- Bagimsiz kucuk yardimcilar (js/core'a baglanmaz) ----
function dayIndex(ts) {
  const d = new Date(ts);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
}
function dayStr(ts) {
  const d = new Date(ts);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function parseDay(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
function colType(board, id) {
  const c = board.columns.find((x) => x.id === id) || (board.removedColumns || []).find((x) => x.id === id);
  return c ? c.type : null;
}
function startedAt(card, board) {
  let L = -1;
  card.history.forEach((h, i) => { if (colType(board, h.col) === 'backlog') L = i; });
  if (L === -1) return card.history[0].at;
  if (L === card.history.length - 1) return null;
  return card.history[L + 1].at;
}
function doneAt(card, board) {
  if (colType(board, card.columnId) !== 'done') return null;
  let at = null;
  card.history.forEach((h, i) => {
    if (colType(board, h.col) === 'done' && (i === 0 || colType(board, card.history[i - 1].col) !== 'done')) at = h.at;
  });
  return at;
}
function isWip(card, board) {
  const t = colType(board, card.columnId);
  return card.archivedAt === null && (t === 'queue' || t === 'active');
}
function percentile(vals, p) {
  if (!vals.length) return null;
  const s = vals.slice().sort((a, b) => a - b);
  let idx = Math.ceil((p / 100) * s.length) - 1;
  idx = Math.max(0, Math.min(s.length - 1, idx));
  return s[idx];
}
function boardOf(ws, card) { return ws.boards.find((b) => b.id === card.boardId); }
function stats(ws, board, now) {
  const lo = new Date(now); lo.setHours(0, 0, 0, 0); lo.setDate(lo.getDate() - 89);
  const cyc = [];
  ws.cards.filter((c) => c.boardId === board.id).forEach((c) => {
    const d = doneAt(c, board);
    if (d !== null && d >= lo.getTime() && d <= now) cyc.push(dayIndex(d) - dayIndex(startedAt(c, board)) + 1);
  });
  return { n: cyc.length, p50: percentile(cyc, 50), p85: percentile(cyc, 85), cyc };
}

const ws = seed.build(NOW);

test('deterministik: ayni (now, seed) -> birebir ayni JSON; varsayilan seed 7', () => {
  assert.equal(JSON.stringify(seed.build(NOW)), JSON.stringify(seed.build(NOW, 7)));
  assert.equal(JSON.stringify(seed.build(NOW, 3)), JSON.stringify(seed.build(NOW, 3)));
  assert.notEqual(JSON.stringify(seed.build(NOW, 3)), JSON.stringify(seed.build(NOW, 4)));
});

test('now degisince de gecerli ve deterministik', () => {
  const n2 = new Date(2027, 2, 3, 9, 30).getTime();
  const a = seed.build(n2);
  assert.equal(JSON.stringify(a), JSON.stringify(seed.build(n2)));
  assert.ok(a.cards.length > 40);
});

test('uc pano, hepsi sample, adlar/sablonlar/renkler', () => {
  assert.deepEqual(ws.boards.map((b) => [b.name, b.color, b.sample, b.archived, b.strictWip]), [
    ['Örnek · Kişisel site', 'blue', true, false, false],
    ['Örnek · Mobil uygulama', 'violet', true, false, false],
    ['Örnek · Ev ve iş', 'amber', true, false, false],
  ]);
  assert.deepEqual(ws.boards[0].columns.map((c) => c.name), ['Birikim', 'Sıradaki', 'Yapılıyor', 'Bitti']);
  assert.deepEqual(ws.boards[1].columns.map((c) => c.name), ['Birikim', 'Hazır', 'Geliştirme', 'Gözden geçirme', 'Bitti']);
  assert.deepEqual(ws.boards[2].columns.map((c) => c.name), ['Birikim', 'Sıradaki', 'Yapılıyor', 'Bitti']);
  assert.deepEqual(ws.boards[0].columns.map((c) => c.wipLimit), [null, 3, 2, null]);
  assert.deepEqual(ws.boards[1].columns.map((c) => c.wipLimit), [null, 3, 2, 2, null]);
  assert.equal(ws.schema, 1);
  assert.deepEqual(ws.settings, { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 });
});

test('bagimsiz degismez denetimi I1-I8', () => {
  const ids = new Set();
  const uniq = (id, what) => { assert.ok(!ids.has(id), what + ' tekrar: ' + id); ids.add(id); };
  const types = ['backlog', 'queue', 'active', 'done'];
  const classes = ['expedite', 'fixed', 'standard', 'intangible'];
  ws.boards.forEach((b) => {
    uniq(b.id, 'pano');
    b.columns.forEach((c) => {
      uniq(c.id, 'sutun');
      assert.ok(types.includes(c.type));
      assert.ok(c.wipLimit === null || (Number.isInteger(c.wipLimit) && c.wipLimit >= 1));
      if (c.type === 'backlog' || c.type === 'done') assert.equal(c.wipLimit, null);
    });
    (b.removedColumns || []).forEach((c) => uniq(c.id, 'silinmis sutun'));
    assert.ok(b.columns.some((c) => c.type === 'done'));
    const order = b.columns.map((c) => c.type);
    const rank = { backlog: 0, queue: 1, active: 1, done: 2 };
    for (let i = 1; i < order.length; i++) assert.ok(rank[order[i]] >= rank[order[i - 1]], 'I4 sutun sirasi');
  });
  ws.cards.forEach((c) => {
    uniq(c.id, 'kart');
    const b = ws.boards.find((x) => x.id === c.boardId);
    assert.ok(b, 'I2 pano');
    assert.ok(b.columns.some((x) => x.id === c.columnId), 'I2 sutun');
    assert.ok(c.history.length > 0);
    assert.equal(c.history[0].at, c.createdAt, 'I3 ilk giris');
    for (let i = 1; i < c.history.length; i++) {
      assert.ok(c.history[i].at >= c.history[i - 1].at, 'I3 azalmaz ' + c.id);
      assert.notEqual(c.history[i].col, c.history[i - 1].col, 'I3 ardisik ayni sutun ' + c.id);
    }
    assert.equal(c.history[c.history.length - 1].col, c.columnId, 'I3 son giris');
    c.history.forEach((h) => assert.ok(colType(b, h.col), 'I3 bilinmeyen sutun'));
    assert.ok(classes.includes(c.cls));
    assert.ok(c.due === null || /^\d{4}-\d{2}-\d{2}$/.test(c.due));
    assert.equal(c.title, c.title.trim());
    assert.ok(c.title.length > 0);
    assert.ok(c.blocked === null || (typeof c.blocked.reason === 'string' && typeof c.blocked.since === 'number'));
    c.blocks.forEach((k) => assert.ok(k.from <= k.to, 'I8'));
    c.checklist.forEach((t) => { uniq(t.id, 'alt gorev'); assert.equal(typeof t.done, 'boolean'); });
  });
  assert.ok(Number.isInteger(ws.settings.personalWipLimit) && ws.settings.personalWipLimit >= 1);
  assert.ok(Number.isInteger(ws.settings.doneVisibleDays) && ws.settings.doneVisibleDays >= 1);
});

test('tum zaman damgalari now den once', () => {
  assert.ok(ws.createdAt < NOW);
  ws.boards.forEach((b) => assert.ok(b.createdAt < NOW));
  ws.cards.forEach((c) => {
    assert.ok(c.createdAt < NOW, 'createdAt ' + c.id);
    c.history.forEach((h) => assert.ok(h.at < NOW, 'history ' + c.id));
    if (c.blocked) assert.ok(c.blocked.since < NOW);
    c.blocks.forEach((k) => assert.ok(k.to < NOW && k.from < NOW));
    if (c.archivedAt !== null) assert.ok(c.archivedAt < NOW && c.archivedAt >= c.createdAt);
  });
  // en eski zaman damgasi makul: yaklasik 10 haftadan eski degil (+ birikim bekleyisi)
  const oldest = Math.min(...ws.cards.map((c) => c.createdAt));
  assert.ok(NOW - oldest < 130 * DAY, 'cok eski kart');
});

test('alt sinirlar: >=40 biten, >=7 WIP, kisisel WIP limiti asar', () => {
  let done = 0, wip = 0;
  ws.cards.forEach((c) => {
    const b = boardOf(ws, c);
    if (doneAt(c, b) !== null) done++;
    if (isWip(c, b)) wip++;
  });
  assert.ok(done >= 40, 'biten ' + done);
  assert.ok(wip >= 7, 'wip ' + wip);
  assert.ok(wip > ws.settings.personalWipLimit);
});

test('engelli kartlar: >=2 su an engelli, en az biri kapanmis donemli', () => {
  const blocked = ws.cards.filter((c) => c.blocked !== null);
  assert.ok(blocked.length >= 2);
  assert.ok(blocked.every((c) => isWip(c, boardOf(ws, c))), 'engelli kartlar WIP');
  assert.ok(blocked.some((c) => c.blocks.length >= 1), 'kapanmis donemli engelli');
  assert.ok(ws.cards.filter((c) => c.blocks.length > 0).length >= 4, 'gecmis engelli biten kartlar');
});

test('en az 1 acil WIP; acil WIP kart sayisi pano basina <= 1', () => {
  const exp = ws.cards.filter((c) => c.cls === 'expedite' && isWip(c, boardOf(ws, c)));
  assert.ok(exp.length >= 1);
  ws.boards.forEach((b) => {
    assert.ok(exp.filter((c) => c.boardId === b.id).length <= 1);
  });
});

test('tarihli kartlar: biri riskte biri gecikmis (bagimsiz hesap)', () => {
  let overdue = 0, risk = 0;
  ws.cards.forEach((c) => {
    const b = boardOf(ws, c);
    if (!c.due || doneAt(c, b) !== null) return;
    const st = stats(ws, b, NOW);
    const daysLeft = dayIndex(parseDay(c.due)) - dayIndex(NOW);
    if (daysLeft < 0) { overdue++; return; }
    const S = startedAt(c, b);
    const age = S === null ? null : dayIndex(NOW) - dayIndex(S) + 1;
    const expected = st.n >= 5 ? st.p85 : 7;
    const remaining = S ? Math.max(1, expected - age) : expected;
    if (daysLeft < remaining) risk++;
  });
  assert.ok(overdue >= 1, 'gecikmis ' + overdue);
  assert.ok(risk >= 1, 'riskte ' + risk);
});

test('her panoda >=5 biten (istatistik esigi) ve en az bir WIP kart gec seviyede', () => {
  let late = 0;
  ws.boards.forEach((b) => {
    const st = stats(ws, b, NOW);
    assert.ok(st.n >= 5, b.name + ' n=' + st.n);
    ws.cards.filter((c) => c.boardId === b.id && isWip(c, b)).forEach((c) => {
      const age = dayIndex(NOW) - dayIndex(startedAt(c, b)) + 1;
      if (age >= st.p85) late++;
    });
  });
  assert.ok(late >= 1);
});

test('haftalik verim gercekci: son 10 haftanin her haftasinda en az bir biten', () => {
  const ws0 = new Date(NOW); ws0.setHours(0, 0, 0, 0);
  const dow = (ws0.getDay() + 6) % 7;
  ws0.setDate(ws0.getDate() - dow);
  const counts = [];
  for (let w = 9; w >= 1; w--) {
    const s = new Date(ws0); s.setDate(s.getDate() - 7 * w);
    const e = new Date(s); e.setDate(e.getDate() + 7);
    let n = 0;
    ws.cards.forEach((c) => {
      const d = doneAt(c, boardOf(ws, c));
      if (d !== null && d >= s.getTime() && d < e.getTime()) n++;
    });
    counts.push(n);
  }
  assert.ok(counts.every((n) => n >= 2), 'haftalik: ' + counts.join(','));
});

test('alt gorevli ve etiketli kartlar var; bitenlerin alt gorevleri tamam', () => {
  assert.ok(ws.cards.filter((c) => c.checklist.length > 0).length >= 15);
  assert.ok(ws.cards.filter((c) => c.tags.length > 0).length >= 30);
  ws.cards.forEach((c) => {
    if (doneAt(c, boardOf(ws, c)) !== null) assert.ok(c.checklist.every((t) => t.done), 'biten kart alt gorevleri ' + c.id);
  });
  assert.ok(ws.cards.some((c) => c.checklist.some((t) => !t.done)));
});

test('eski biten kartlar arsivlenmis (sweepDone ile uyumlu), yenileri degil', () => {
  const lo = new Date(NOW); lo.setHours(0, 0, 0, 0); lo.setDate(lo.getDate() - 13);
  ws.cards.forEach((c) => {
    const b = boardOf(ws, c);
    const d = doneAt(c, b);
    if (d === null) { assert.equal(c.archivedAt, null, 'biten olmayan arsivde'); return; }
    if (d < lo.getTime()) assert.notEqual(c.archivedAt, null, 'eski biten arsivde olmali ' + c.id);
    else assert.equal(c.archivedAt, null, 'yeni biten arsivde olmamali ' + c.id);
  });
});

test('pano basi kart sirasi: WIP sutunlarinda arsivsiz kart sayisi sinirda', () => {
  ws.boards.forEach((b) => {
    b.columns.forEach((col) => {
      if (col.wipLimit === null) return;
      const n = ws.cards.filter((c) => c.columnId === col.id && c.archivedAt === null).length;
      assert.ok(n <= col.wipLimit, b.name + ' / ' + col.name + ': ' + n + '>' + col.wipLimit);
    });
  });
});

test('kisisel WIP (now=2026-12-14T12:00) sabit sayi', () => {
  const n = ws.cards.filter((c) => isWip(c, boardOf(ws, c))).length;
  assert.equal(n, 9);
});

test('Turkce karakterli basliklar ve tekrar yok', () => {
  const titles = ws.cards.map((c) => c.boardId + '|' + c.title);
  assert.equal(new Set(titles).size, titles.length);
  assert.ok(ws.cards.some((c) => c.title === 'Giriş sayfası tasarımı'));
  assert.ok(ws.cards.some((c) => c.title === 'Bildirim izni akışı'));
  assert.ok(ws.cards.some((c) => c.title === 'Fatura klasörünü düzenle'));
});

test('Math.random ve Date.now kullanilmaz (kaynak taramasi)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../../js/seed.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\.now/.test(src));
  assert.ok(!/https?:\/\//.test(src));
});

test('gercek model.validateWorkspace gecer (model yoksa anlasilir FAIL)', () => {
  let model;
  try {
    model = require('../../js/core/model.js');
  } catch (e) {
    assert.fail('js/core/model.js yuklenemedi (Gorev 1 bitince yeniden kosun): ' + e.message);
  }
  const r = model.validateWorkspace(ws);
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  const n2 = new Date(2027, 2, 3, 9, 30).getTime();
  assert.equal(model.validateWorkspace(seed.build(n2)).ok, true);
  assert.equal(model.migrate(JSON.parse(JSON.stringify(ws))).ok, true);
});
