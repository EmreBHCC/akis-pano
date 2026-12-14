import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dates, metrics, mkBoard, mkCard, mkWs, T, TT } from './helpers.mjs';

// bk qu(3) ac(2) rv(active) dn dn2(done) + silinmis oq(queue) oa(active) ob(backlog)
function mb(over) {
  return mkBoard(Object.assign({
    columns: [
      { id: 'bk', name: 'Birikim', type: 'backlog', wipLimit: null, policy: '' },
      { id: 'qu', name: 'Sirada', type: 'queue', wipLimit: 3, policy: '' },
      { id: 'ac', name: 'Yapiliyor', type: 'active', wipLimit: 2, policy: '' },
      { id: 'rv', name: 'Gozden', type: 'active', wipLimit: null, policy: '' },
      { id: 'dn', name: 'Bitti', type: 'done', wipLimit: null, policy: '' },
      { id: 'dn2', name: 'Yayinda', type: 'done', wipLimit: null, policy: '' }
    ],
    removedColumns: [
      { id: 'oq', name: 'Eski kuyruk', type: 'queue' },
      { id: 'oa', name: 'Eski aktif', type: 'active' },
      { id: 'ob', name: 'Eski birikim', type: 'backlog' }
    ]
  }, over || {}));
}
const board = mb();

// ---------- startedAt / doneAt / cycleDays ----------
test('normal yol: baslangic birikimden cikis, bitis done girisi', () => {
  // bk 1 Ara, qu 3 Ara 10:00, ac 4 Ara, dn 9 Ara 15:00 -> 9-3+1 = 7 gun
  const c = mkCard('a', [['bk', T(1)], ['qu', T(3, 10)], ['ac', T(4)], ['dn', T(9, 15)]]);
  assert.equal(metrics.startedAt(c, board), T(3, 10));
  assert.equal(metrics.doneAt(c, board), T(9, 15));
  assert.equal(metrics.cycleDays(c, board), 7);
});

test('birikime geri donen kart: baslangic son birikim cikisi', () => {
  // bk 1, ac 2, bk 5, ac 8, dn 10 -> baslangic 8 Ara, 10-8+1 = 3
  const c = mkCard('a', [['bk', T(1)], ['ac', T(2)], ['bk', T(5)], ['ac', T(8)], ['dn', T(10)]]);
  assert.equal(metrics.startedAt(c, board), T(8));
  assert.equal(metrics.cycleDays(c, board), 3);
});

test('su an birikimdeki kart: startedAt null (daha once aktif olsa bile)', () => {
  const c = mkCard('a', [['ac', T(2)], ['bk', T(5)]]);
  assert.equal(metrics.startedAt(c, board), null);
  assert.equal(metrics.doneAt(c, board), null);
  assert.equal(metrics.cycleDays(c, board), null);
});

test('bitmisten geri acilan kart: doneAt null, baslangic korunur, yas hesaplanir', () => {
  const c = mkCard('a', [['bk', T(1)], ['ac', T(2)], ['dn', T(6)], ['ac', T(9)]]);
  assert.equal(metrics.startedAt(c, board), T(2));
  assert.equal(metrics.doneAt(c, board), null);
  assert.equal(metrics.cycleDays(c, board), null);
  assert.equal(metrics.isWip(c, board), true);
  assert.equal(metrics.ageDays(c, board, T(14)), 13); // 14-2+1
});

test('iki kez biten kart: doneAt son bitis', () => {
  const c = mkCard('a', [['bk', T(1)], ['ac', T(2)], ['dn', T(6)], ['ac', T(9)], ['dn', T(11)]]);
  assert.equal(metrics.doneAt(c, board), T(11));
  assert.equal(metrics.cycleDays(c, board), 10); // 11-2+1
});

test('dogrudan aktifte olusturulan kart: baslangic = ilk giris', () => {
  const c = mkCard('a', [['ac', T(3)], ['dn', T(5)]]);
  assert.equal(metrics.startedAt(c, board), T(3));
  assert.equal(metrics.cycleDays(c, board), 3);
});

test('dogrudan done olusturulan kart: 1 gun', () => {
  const c = mkCard('a', [['dn', T(5)]]);
  assert.equal(metrics.startedAt(c, board), T(5));
  assert.equal(metrics.doneAt(c, board), T(5));
  assert.equal(metrics.cycleDays(c, board), 1);
});

test('iki ardisik done sutunu: doneAt ilk done girisi', () => {
  const c = mkCard('a', [['ac', T(2)], ['dn', T(6)], ['dn2', T(8)]]);
  assert.equal(metrics.doneAt(c, board), T(6));
  assert.equal(metrics.cycleDays(c, board), 5);
});

test('gun sinirinda: 23:30 ve ertesi 00:10 -> 2 gun', () => {
  const c = mkCard('a', [['bk', T(1)], ['ac', T(3, 23, 30)], ['dn', T(4, 0, 10)]]);
  assert.equal(metrics.cycleDays(c, board), 2);
});

test('silinmis sutun gecmisi: tur iz kaydindan okunur', () => {
  // oq (silinmis queue) 2 Ara, dn 4 Ara
  const c1 = mkCard('a', [['bk', T(1)], ['oq', T(2)], ['dn', T(4)]]);
  assert.equal(metrics.startedAt(c1, board), T(2));
  assert.equal(metrics.cycleDays(c1, board), 3);
  // silinmis backlog (ob) de birikim sayilir
  const c2 = mkCard('b', [['ob', T(1)], ['ac', T(3)], ['dn', T(4)]]);
  assert.equal(metrics.startedAt(c2, board), T(3));
  // bilinmeyen sutun birikim degildir
  const c3 = mkCard('c', [['hayalet', T(1)], ['dn', T(4)]]);
  assert.equal(metrics.startedAt(c3, board), T(1));
});

test('columnType', () => {
  assert.equal(metrics.columnType(board, 'rv'), 'active');
  assert.equal(metrics.columnType(board, 'oa'), 'active');
  assert.equal(metrics.columnType(board, 'yok'), null);
});

// ---------- isWip / ageDays / columnDays / boardWip / personalWip ----------
test('isWip: queue/active ve arsivsiz', () => {
  const mk = (col, over) => mkCard('x', [['bk', T(1)], [col, T(2)]], over);
  assert.equal(metrics.isWip(mk('qu'), board), true);
  assert.equal(metrics.isWip(mk('ac'), board), true);
  assert.equal(metrics.isWip(mk('dn'), board), false);
  assert.equal(metrics.isWip(mkCard('x', [['bk', T(1)]]), board), false);
  assert.equal(metrics.isWip(mk('ac', { archivedAt: T(5) }), board), false);
});

test('ageDays ve columnDays', () => {
  const c = mkCard('a', [['bk', T(1)], ['qu', T(10, 9)], ['ac', T(12, 23, 59)]]);
  assert.equal(metrics.ageDays(c, board, T(14)), 5); // 14-10+1
  assert.equal(metrics.columnDays(c, T(14)), 3); // 14-12+1
  assert.equal(metrics.ageDays(mkCard('b', [['bk', T(1)]]), board, T(14)), null);
  assert.equal(metrics.columnDays(mkCard('b', [['bk', T(14, 1)]]), T(14, 23)), 1);
});

test('boardWip ve personalWip: arsivli/birikim/bitti/arsivli pano disi', () => {
  const b1 = mb({ id: 'b1' });
  const b2 = mb({ id: 'b2', archived: true });
  const cards = [
    mkCard('1', [['bk', T(1)], ['qu', T(2)]]),
    mkCard('2', [['bk', T(1)], ['ac', T(2)]]),
    mkCard('3', [['bk', T(1)]]),
    mkCard('4', [['bk', T(1)], ['dn', T(3)]]),
    mkCard('5', [['bk', T(1)], ['ac', T(3)]], { archivedAt: T(9) }),
    mkCard('6', [['bk', T(1)], ['ac', T(2)]], { boardId: 'b2' })
  ];
  const ws = mkWs([b1, b2], cards);
  assert.equal(metrics.boardWip(ws, 'b1'), 2);
  assert.equal(metrics.boardWip(ws, 'b2'), 1);
  assert.equal(metrics.personalWip(ws), 2);
  assert.equal(metrics.boardWip(ws, 'yok'), 0);
});

test('boardProgress: Bitti / sayilan; arsivli bitmis sayilir, vazgecilen sayilmaz', () => {
  const b1 = mb({ id: 'b1' });
  const cards = [
    mkCard('1', [['bk', T(1)]]),
    mkCard('2', [['bk', T(1)], ['ac', T(2)]]),
    mkCard('3', [['bk', T(1)], ['dn', T(3)]]),
    mkCard('4', [['bk', T(1)], ['dn', T(3)]], { archivedAt: T(9) }),
    mkCard('5', [['bk', T(1)], ['ac', T(3)]], { archivedAt: T(9) }),
    mkCard('6', [['bk', T(1)], ['dn', T(2)]], { boardId: 'b2' })
  ];
  const ws = mkWs([b1, mb({ id: 'b2' }), mb({ id: 'b3' })], cards);
  assert.deepEqual(metrics.boardProgress(ws, 'b1'), { done: 2, total: 4, pct: 50 });
  assert.deepEqual(metrics.boardProgress(ws, 'b2'), { done: 1, total: 1, pct: 100 });
  assert.deepEqual(metrics.boardProgress(ws, 'b3'), { done: 0, total: 0, pct: null });
  assert.deepEqual(metrics.boardProgress(ws, 'yok'), { done: 0, total: 0, pct: null });
  // yuvarlama: 1/3 -> 33, 2/3 -> 67
  const ws3 = mkWs([b1], [mkCard('a', [['bk', T(1)], ['dn', T(2)]]), mkCard('b', [['bk', T(1)]]), mkCard('c', [['bk', T(1)]])]);
  assert.equal(metrics.boardProgress(ws3, 'b1').pct, 33);
});

// ---------- percentile ----------
test('percentile: en yakin sira', () => {
  assert.equal(metrics.percentile([], 50), null);
  assert.equal(metrics.percentile([15, 20, 35, 40, 50], 50), 35);
  assert.equal(metrics.percentile([15, 20, 35, 40, 50], 85), 50);
  assert.equal(metrics.percentile([15, 20, 35, 40, 50], 95), 50);
  assert.equal(metrics.percentile([15, 20, 35, 40, 50], 0), 15);
  assert.equal(metrics.percentile([15, 20, 35, 40, 50], 100), 50);
  assert.equal(metrics.percentile([1, 2, 3, 4], 50), 2);
  assert.equal(metrics.percentile([3, 1, 2], 50), 2); // sirasiz girdi
  assert.equal(metrics.percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 85), 9);
  assert.equal(metrics.percentile([7], 95), 7);
  const orig = [3, 1, 2];
  metrics.percentile(orig, 50);
  assert.deepEqual(orig, [3, 1, 2], 'girdi siralanmaz');
});

// ---------- cycleStats ----------
function statsWs() {
  const b2 = mb({ id: 'b2', archived: true });
  const cards = [
    mkCard('a', [['bk', T(1)], ['ac', T(2)], ['dn', T(6)]]),                       // 5
    mkCard('b', [['ac', T(3, 9)], ['dn', T(3, 18)]]),                               // 1
    mkCard('c', [['bk', T(1)], ['ac', T(4)], ['dn', T(13)]]),                       // 10
    mkCard('d', [['bk', T(1)], ['ac', T(8)], ['dn', T(12)]], { archivedAt: T(13) }), // 5 (arsivli, sayilir)
    mkCard('e', [['bk', TT(2026, 7, 20)], ['ac', TT(2026, 7, 22)], ['dn', TT(2026, 8, 1)]]), // 11, pencere disi
    mkCard('f', [['bk', T(1)], ['ac', T(2)]]),                                      // bitmedi
    mkCard('g', [['bk', T(1)], ['ac', T(2)], ['dn', T(7)]], { boardId: 'b2' })      // arsivli pano
  ];
  return mkWs([mb(), b2], cards);
}

test('cycleStats: pano, pencere, yuzdelikler, kalemler', () => {
  const ws = statsWs();
  const s = metrics.cycleStats(ws, 'b1', T(14), 90);
  assert.equal(s.n, 4);
  assert.deepEqual(s.items, [
    { cardId: 'a', boardId: 'b1', doneAt: T(6), days: 5 },
    { cardId: 'b', boardId: 'b1', doneAt: T(3, 18), days: 1 },
    { cardId: 'c', boardId: 'b1', doneAt: T(13), days: 10 },
    { cardId: 'd', boardId: 'b1', doneAt: T(12), days: 5 }
  ]);
  // sirali [1,5,5,10]: p50 idx1=5, p85 idx3=10, p95 idx3=10
  assert.equal(s.p50, 5);
  assert.equal(s.p85, 10);
  assert.equal(s.p95, 10);
  assert.equal(metrics.cycleStats(ws, 'b1', T(14)).n, 4, 'varsayilan 90 gun');
});

test('cycleStats: daha genis pencere eski karti da alir; boardId null arsivli panoyu atlar', () => {
  const ws = statsWs();
  assert.equal(metrics.cycleStats(ws, 'b1', T(14), 200).n, 5);
  assert.equal(metrics.cycleStats(ws, null, T(14), 90).n, 4);
  assert.equal(metrics.cycleStats(ws, 'b2', T(14), 90).n, 1, 'arsivli panoyu acikca sorunca hesaplanir');
});

test('cycleStats: bos kume', () => {
  const s = metrics.cycleStats(mkWs([mb()], []), 'b1', T(14));
  assert.deepEqual(s, { n: 0, p50: null, p85: null, p95: null, items: [] });
});

test('cycleStats: pencere siniri gun baslangicindan (days=3)', () => {
  // now 14 Ara 12:00, days=3 -> [12 Ara 00:00, 14 Ara 23:59:59.999]
  const cards = [
    mkCard('once', [['ac', T(1)], ['dn', T(11, 23, 59)]]),
    mkCard('tam', [['ac', T(1)], ['dn', T(12, 0, 0)]]),
    mkCard('son', [['ac', T(1)], ['dn', T(14, 23, 59)]])
  ];
  const s = metrics.cycleStats(mkWs([mb()], cards), 'b1', T(14), 3);
  assert.deepEqual(s.items.map((i) => i.cardId), ['tam', 'son']);
});

// ---------- throughput ----------
test('throughputByWeek: ISO haftalari, arsivliler dahil', () => {
  const cards = [
    mkCard('1', [['ac', T(1)], ['dn', T(6, 23, 59)]]),  // Pazar 6 Ara -> W49
    mkCard('2', [['ac', T(1)], ['dn', T(7, 0, 0)]]),    // Pzt 7 Ara -> W50
    mkCard('3', [['ac', T(1)], ['dn', T(10)]]),         // W50
    mkCard('4', [['ac', T(1)], ['dn', T(13, 23, 59)]], { archivedAt: T(14) }), // W50 arsivli
    mkCard('5', [['ac', T(1)], ['dn', T(14, 8)]]),      // W51
    mkCard('6', [['ac', T(1)], ['dn', T(1)]])           // pencere disi (W49 ama 3 hafta -> Kas 30 baslar: icinde) -> W49
  ];
  const r = metrics.throughputByWeek(mkWs([mb()], cards), 'b1', T(14), 3);
  assert.deepEqual(r, [
    { weekKey: '2026-W49', start: TT(2026, 11, 30, 0), count: 2 },
    { weekKey: '2026-W50', start: T(7, 0), count: 3 },
    { weekKey: '2026-W51', start: T(14, 0), count: 1 }
  ]);
  assert.equal(metrics.throughputByWeek(mkWs([mb()], cards), 'b1', T(14)).length, 12);
});

test('throughputByWeek: 2026-W53 / 2027-W01 siniri', () => {
  const cards = [
    mkCard('1', [['ac', T(1)], ['dn', T(27, 12)]]),             // Pazar 27 Ara -> W52
    mkCard('2', [['ac', T(1)], ['dn', T(31)]]),                  // W53
    mkCard('3', [['ac', T(1)], ['dn', TT(2027, 1, 3, 23, 59)]]), // Pazar 3 Oca -> W53
    mkCard('4', [['ac', T(1)], ['dn', TT(2027, 1, 4, 0, 0)]])    // Pzt 4 Oca -> 2027-W01
  ];
  const r = metrics.throughputByWeek(mkWs([mb()], cards), 'b1', TT(2027, 1, 5), 3);
  assert.deepEqual(r.map((x) => [x.weekKey, x.count]), [['2026-W52', 1], ['2026-W53', 2], ['2027-W01', 1]]);
  assert.equal(r[2].start, TT(2027, 1, 4, 0, 0));
});

test('throughputByWeek: boardId null arsivli panoyu atlar', () => {
  const b2 = mb({ id: 'b2', archived: true });
  const cards = [
    mkCard('1', [['ac', T(1)], ['dn', T(14)]]),
    mkCard('2', [['ac', T(1)], ['dn', T(14)]], { boardId: 'b2' })
  ];
  const ws = mkWs([mb(), b2], cards);
  assert.equal(metrics.throughputByWeek(ws, null, T(14), 1)[0].count, 1);
  assert.equal(metrics.throughputByWeek(ws, 'b2', T(14), 1)[0].count, 1);
});

test('dailyThroughput: gun basina, son eleman bugun', () => {
  const cards = [
    mkCard('1', [['ac', T(1)], ['dn', T(10, 8)]]),
    mkCard('2', [['ac', T(1)], ['dn', T(10, 23, 59)]]),
    mkCard('3', [['ac', T(1)], ['dn', T(12)]]),
    mkCard('4', [['ac', T(1)], ['dn', T(14, 1)]]),
    mkCard('5', [['ac', T(1)], ['dn', T(9, 23, 59)]])       // pencere disi
  ];
  const r = metrics.dailyThroughput(mkWs([mb()], cards), 'b1', T(14), 5);
  assert.deepEqual(r, [2, 0, 1, 0, 1]);
  assert.equal(metrics.dailyThroughput(mkWs([mb()], cards), 'b1', T(14)).length, 30);
});

// ---------- cfd ----------
test('cfd: gun sonu anlik goruntusu, silinmis sutun sayilmaz', () => {
  const cards = [
    mkCard('k1', [['bk', T(10, 9)], ['ac', T(13, 10)], ['dn', T(14, 8)]]),
    mkCard('k2', [['bk', T(13, 20)]]),
    mkCard('k3', [['bk', T(11, 12)], ['oq', T(12, 12)], ['ac', T(14, 9)]]),
    mkCard('k4', [['qu', T(14, 10)]]),
    mkCard('k5', [['bk', T(9)], ['ac', T(10)], ['dn', T(11)]], { archivedAt: T(13) })
  ];
  const r = metrics.cfd(mkWs([mb()], cards), 'b1', T(14), 3);
  assert.deepEqual(r.days, [T(12, 0), T(13, 0), T(14, 0)]);
  assert.deepEqual(r.columns.map((c) => c.id), ['bk', 'qu', 'ac', 'rv', 'dn', 'dn2']);
  assert.deepEqual(r.columns[0], { id: 'bk', name: 'Birikim', type: 'backlog' });
  assert.deepEqual(r.counts, {
    bk: [1, 1, 1],
    qu: [0, 0, 1],
    ac: [0, 1, 1],
    rv: [0, 0, 0],
    dn: [1, 1, 2],
    dn2: [0, 0, 0]
  });
});

test('cfd: gun sonu sinirinda (23:59:59.999) olusturulan kart o gune dahil', () => {
  const edge = new Date(2026, 11, 13, 23, 59, 59, 999).getTime();
  const cards = [mkCard('k', [['bk', edge]]), mkCard('l', [['bk', edge + 1]])];
  const r = metrics.cfd(mkWs([mb()], cards), 'b1', T(14), 2);
  assert.deepEqual(r.counts.bk, [1, 2]);
});

// ---------- flowEfficiency ----------
const H = 3600000;
test('flowEfficiency: aktif sure, engel orutusu, acik engel', () => {
  const A = mkCard('A', [['bk', T(1, 9)], ['qu', T(2, 9)], ['ac', T(3, 9)], ['rv', T(4, 9)], ['dn', T(5, 9)]]);
  // baslangic 2 Ara 09:00; toplam 72 sa; aktif ac 24 + rv 24 = 48 sa
  const B = mkCard('B', [['ac', T(6, 9)], ['qu', T(7, 9)], ['ac', T(8, 9)], ['dn', T(9, 9)]], {
    blocks: [
      { reason: 'x', from: T(6, 15), to: T(6, 21) },   // aktif icinde 6 sa
      { reason: 'y', from: T(7, 12), to: T(8, 12) }    // kuyrukta 21 sa (etkisiz) + aktifte 3 sa
    ]
  });
  // toplam 72 sa; aktif 48 - 6 - 3 = 39 sa
  const C = mkCard('C', [['ac', T(10, 9)], ['dn', T(11, 9)]], { blocked: { reason: 'z', since: T(10, 12) } });
  // toplam 24 sa; acik engel doneAt'a kadar 21 sa -> aktif 3 sa
  const ws = mkWs([mb()], [A, B, C]);
  const r = metrics.flowEfficiency(ws, 'b1', T(14), 90);
  assert.equal(r.n, 3);
  assert.equal(r.ratio, 90 / 168);
});

test('flowEfficiency: birikime donus kirpar; silinmis aktif sutun sayilir', () => {
  const D = mkCard('D', [['ac', T(1, 9)], ['bk', T(2, 9)], ['ac', T(4, 9)], ['dn', T(5, 9)]]);
  // baslangic 4 Ara 09:00; ilk ac bolutu pencere disi; toplam 24 sa, aktif 24 sa
  const r = metrics.flowEfficiency(mkWs([mb()], [D]), 'b1', T(14));
  assert.deepEqual(r, { ratio: 1, n: 1 });
  const E = mkCard('E', [['oa', T(1, 9)], ['qu', T(2, 9)], ['dn', T(3, 9)]]);
  // toplam 48 sa, aktif (silinmis oa) 24 sa
  assert.deepEqual(metrics.flowEfficiency(mkWs([mb()], [E]), 'b1', T(14)), { ratio: 0.5, n: 1 });
});

test('flowEfficiency: toplam 0 ya da kart yok -> ratio null', () => {
  const Z = mkCard('Z', [['dn', T(5, 9)]]);
  assert.deepEqual(metrics.flowEfficiency(mkWs([mb()], [Z]), 'b1', T(14)), { ratio: null, n: 1 });
  assert.deepEqual(metrics.flowEfficiency(mkWs([mb()], []), 'b1', T(14)), { ratio: null, n: 0 });
});

test('flowEfficiency: pencere disi kart sayilmaz', () => {
  const A = mkCard('A', [['ac', T(1, 9)], ['dn', T(2, 9)]]);
  const old = mkCard('old', [['ac', TT(2026, 3, 1, 9)], ['dn', TT(2026, 3, 2, 9)]]);
  assert.deepEqual(metrics.flowEfficiency(mkWs([mb()], [A, old]), 'b1', T(14), 90), { ratio: 1, n: 1 });
});

// ---------- ageLevel / dueRisk ----------
test('ageLevel: istatistikli ve istatistiksiz esikler', () => {
  const s5 = { n: 5, p50: 4, p85: 9 };
  assert.equal(metrics.ageLevel(9, s5), 'late');
  assert.equal(metrics.ageLevel(8, s5), 'warn');
  assert.equal(metrics.ageLevel(4, s5), 'warn');
  assert.equal(metrics.ageLevel(3, s5), 'ok');
  const s4 = { n: 4, p50: 1, p85: 2 };
  assert.equal(metrics.ageLevel(14, s4), 'late');
  assert.equal(metrics.ageLevel(13, s4), 'warn');
  assert.equal(metrics.ageLevel(7, s4), 'warn');
  assert.equal(metrics.ageLevel(6, s4), 'ok');
  assert.equal(metrics.ageLevel(14, { n: 0, p50: null, p85: null }), 'late');
  assert.equal(metrics.ageLevel(5, null), 'ok');
});

test('dueRisk', () => {
  const now = T(14);
  const s0 = { n: 0, p50: null, p85: null };
  const wip = (due, start = 12) => mkCard('x', [['bk', T(1)], ['ac', T(start)]], { due });
  // yas 3 (12 Ara baslangic), beklenen 7, kalan 4
  assert.equal(metrics.dueRisk(wip('2026-12-13'), board, now, s0), 'overdue');
  assert.equal(metrics.dueRisk(wip('2026-12-14'), board, now, s0), 'risk');
  assert.equal(metrics.dueRisk(wip('2026-12-17'), board, now, s0), 'risk');
  assert.equal(metrics.dueRisk(wip('2026-12-18'), board, now, s0), 'ok');
  assert.equal(metrics.dueRisk(wip('2026-12-20'), board, now, s0), 'ok');
  // birikim: baslangic yok, kalan = beklenen (7)
  const bl = mkCard('y', [['bk', T(1)]], { due: '2026-12-20' }); // kalan gun 6 < 7
  assert.equal(metrics.dueRisk(bl, board, now, s0), 'risk');
  assert.equal(metrics.dueRisk(mkCard('y', [['bk', T(1)]], { due: '2026-12-21' }), board, now, s0), 'ok');
  // istatistikli: p85 = 3, yas 3 -> kalan max(1, 0) = 1
  const s5 = { n: 5, p50: 2, p85: 3 };
  assert.equal(metrics.dueRisk(wip('2026-12-15'), board, now, s5), 'ok');
  assert.equal(metrics.dueRisk(wip('2026-12-14'), board, now, s5), 'risk');
  // due yok / bitmis
  assert.equal(metrics.dueRisk(wip(null), board, now, s0), null);
  const done = mkCard('d', [['ac', T(1)], ['dn', T(5)]], { due: '2026-12-01' });
  assert.equal(metrics.dueRisk(done, board, now, s0), null);
});

// ---------- attention ----------
test('attention: sira ve icerik', () => {
  const b1 = mb({
    id: 'b1',
    columns: [
      { id: 'bk', name: 'B', type: 'backlog', wipLimit: null, policy: '' },
      { id: 'qu', name: 'Q', type: 'queue', wipLimit: 3, policy: '' },
      { id: 'ac', name: 'A', type: 'active', wipLimit: 1, policy: '' },
      { id: 'dn', name: 'D', type: 'done', wipLimit: null, policy: '' }
    ]
  });
  const b2 = mb({ id: 'b2', archived: true });
  const cards = [
    mkCard('c1', [['ac', T(1, 10)]]),                                                        // yas 14 -> aging
    mkCard('c2', [['ac', T(12)]], { blocked: { reason: 'r', since: T(13) }, due: '2026-12-13' }), // blocked + overdue
    mkCard('c3', [['qu', T(13)]], { due: '2026-12-14' }),                                    // risk
    mkCard('c4', [['qu', T(13)]]),
    mkCard('c5', [['ac', T(2)]], { archivedAt: T(9), blocked: { reason: 'r', since: T(3) }, due: '2026-12-01' }), // arsivli: yok sayilir
    mkCard('c6', [['ac', T(1)]], { boardId: 'b2', due: '2026-12-01' })                       // arsivli pano
  ];
  const ws = mkWs([b1, b2], cards, { settings: { theme: 'system', personalWipLimit: 2, doneVisibleDays: 14 } });
  assert.deepEqual(metrics.attention(ws, T(14)), [
    { kind: 'personal-wip', value: 4, limit: 2 },
    { kind: 'wip-exceeded', boardId: 'b1', columnId: 'ac', value: 2, limit: 1 },
    { kind: 'blocked', boardId: 'b1', cardId: 'c2' },
    { kind: 'overdue', boardId: 'b1', cardId: 'c2' },
    { kind: 'risk', boardId: 'b1', cardId: 'c3' },
    { kind: 'aging', boardId: 'b1', cardId: 'c1' }
  ]);
});

test('attention: sorun yoksa bos liste', () => {
  const ws = mkWs([mb()], [mkCard('a', [['bk', T(1)]])]);
  assert.deepEqual(metrics.attention(ws, T(14)), []);
});

// ---------- weekSummary ----------
function weekWs() {
  const b2 = mb({ id: 'b2', archived: true });
  const cards = [
    mkCard('d1', [['bk', T(1)], ['ac', T(7, 9)], ['dn', T(9)]]),                         // basla W50, bitti W50, 3
    mkCard('d2', [['bk', T(1)], ['ac', T(2)], ['dn', T(11)]]),                           // basla W49, bitti W50, 10
    mkCard('d3', [['bk', T(1)], ['qu', T(10)], ['dn', T(13, 23)]]),                      // basla W50, bitti W50 (Pazar), 4
    mkCard('d4', [['ac', T(1)], ['dn', T(4)]]),                                          // W49, 4 (onceki 4 hafta)
    mkCard('d5', [['ac', TT(2026, 11, 18)], ['dn', TT(2026, 11, 20)]]),                  // W47, 3 (onceki 4 hafta)
    mkCard('d6', [['ac', TT(2026, 10, 1)], ['dn', TT(2026, 11, 2)]]),                    // W45 -> onceki 4 haftanin disinda
    mkCard('d7', [['ac', T(14, 8)], ['dn', T(14, 9)]]),                                  // W51
    mkCard('e1', [['ac', T(8)], ['dn', T(8, 18)]], { archivedAt: T(9) }),               // arsivli, W50, 1
    mkCard('e2', [['bk', T(1)], ['qu', T(12)]], { blocked: { reason: 'r', since: T(13) } }), // basla W50, engelli
    mkCard('e3', [['bk', T(1)], ['qu', T(3)]], { archivedAt: T(5), blocked: { reason: 'r', since: T(4) } }), // arsivli engelli
    mkCard('g1', [['ac', T(8)], ['dn', T(9)]], { boardId: 'b2' })                        // arsivli pano
  ];
  return mkWs([mb(), b2], cards);
}

test('weekSummary: 2026-W50', () => {
  const r = metrics.weekSummary(weekWs(), T(14), '2026-W50');
  assert.deepEqual(r, {
    weekKey: '2026-W50',
    done: ['d1', 'd2', 'd3', 'e1'],
    started: ['d1', 'd3', 'e1', 'e2'],
    avgCycle: (3 + 10 + 4 + 1) / 4,
    prevAvg: (4 + 3) / 2,
    blockedNow: 1
  });
});

test('weekSummary: kimse bitmediyse ortalamalar null', () => {
  const r = metrics.weekSummary(mkWs([mb()], []), T(14), '2026-W51');
  assert.deepEqual(r, { weekKey: '2026-W51', done: [], started: [], avgCycle: null, prevAvg: null, blockedNow: 0 });
});

test('weekSummary: 2026-W53 oncesi 4 hafta (30 Kas - 27 Ara)', () => {
  const cards = [
    mkCard('s', [['ac', T(28)], ['dn', T(31)]]),                                // W53, 4 gun
    mkCard('p1', [['ac', TT(2026, 11, 25)], ['dn', TT(2026, 11, 30, 0, 0)]]),   // sinir (dahil): 30-25+1 = 6
    mkCard('p2', [['ac', T(20)], ['dn', T(27, 23, 59)]]),                       // dahil: 27-20+1 = 8
    mkCard('x', [['ac', TT(2026, 11, 20)], ['dn', TT(2026, 11, 29, 23, 59)]])   // disinda
  ];
  const r = metrics.weekSummary(mkWs([mb()], cards), TT(2027, 1, 2), '2026-W53');
  assert.deepEqual(r.done, ['s']);
  assert.equal(r.avgCycle, 4);
  assert.equal(r.prevAvg, (6 + 8) / 2);
  assert.deepEqual(r.started, ['s']);
});
