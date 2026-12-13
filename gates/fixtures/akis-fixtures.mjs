// Kapı fikstürleri ve ELLE HESAPLANMIŞ beklenen değerler. Beklenenler hiçbir yerde js/core'dan ya da ref'ten üretilmez;
// gates/ref/self-test.mjs ref'in bu sabitleri tuttuğunu ayrıca doğrular.
//
// Ana fikstür "bugün" = NOW = 14 Aralık 2026 Pazartesi 12:00 (ISO 2026-W51). Takvim: 7 Ara Pzt (W50), 14 Ara Pzt (W51),
// 30 Kas Pzt (W49), 23 Kas Pzt (W48). Zaman dilimi Europe/Istanbul (yaz saati yok).
import { t, NOW } from '../lib/time.mjs';

export { NOW, t };

function card(id, boardId, hist, extra = {}) {
  const history = hist.map(([col, at]) => ({ col, at }));
  return {
    id, boardId, columnId: history[history.length - 1].col, title: id, description: '', tags: [], checklist: [],
    cls: 'standard', due: null, blocked: null, blocks: [], history, createdAt: history[0].at, archivedAt: null, ...extra,
  };
}
const col = (id, name, type, wipLimit = null) => ({ id, name, type, wipLimit, policy: '' });
function board(id, name, columns, removedColumns = [], extra = {}) {
  return { id, name, color: 'blue', strictWip: false, sample: false, archived: false, createdAt: t(11, 1), columns, removedColumns, ...extra };
}
const workspace = (boards, cards, settings = {}) => ({
  schema: 1, createdAt: t(11, 1), settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14, ...settings }, reviews: {}, boards, cards,
});

/** Ana fikstür: 3 pano (üçüncüsü arşivli), 21 kart. */
export function buildMain() {
  const b1 = board('b_1', 'Kişisel', [
    col('c1_back', 'Birikim', 'backlog'), col('c1_ready', 'Sıradaki', 'queue', 3), col('c1_act', 'Yapılıyor', 'active', 2),
    col('c1_rev', 'Gözden geçirme', 'active', 2), col('c1_done', 'Bitti', 'done'),
  ], [{ id: 'c1_old', name: 'Eski', type: 'active' }]);
  const b2 = board('b_2', 'Mobil', [
    col('c2_back', 'Birikim', 'backlog'), col('c2_act', 'Yapılıyor', 'active', 2), col('c2_done', 'Bitti', 'done'),
  ], [{ id: 'c2_old', name: 'Eski', type: 'active' }]);
  const b3 = board('b_3', 'Eski pano', [
    col('c3_back', 'Birikim', 'backlog'), col('c3_act', 'Yapılıyor', 'active'), col('c3_done', 'Bitti', 'done'),
  ], [], { archived: true });
  const cards = [
    card('K1', 'b_1', [['c1_back', t(12, 1, 9)], ['c1_ready', t(12, 3, 10)], ['c1_act', t(12, 5, 10)], ['c1_done', t(12, 9, 15)]]),
    card('K2', 'b_1', [['c1_back', t(12, 2, 9)], ['c1_act', t(12, 4, 10)], ['c1_back', t(12, 6, 10)], ['c1_ready', t(12, 8, 10)], ['c1_act', t(12, 10, 10)], ['c1_done', t(12, 11, 14)]]),
    card('K3', 'b_1', [['c1_act', t(12, 5, 8)], ['c1_done', t(12, 5, 20)]]),
    card('K4', 'b_1', [['c1_back', t(12, 1, 9)], ['c1_act', t(12, 2, 9)], ['c1_done', t(12, 4, 9)], ['c1_act', t(12, 6, 9)]]),
    card('K5', 'b_1', [['c1_act', t(12, 1, 8)], ['c1_done', t(12, 3, 8)], ['c1_act', t(12, 5, 8)], ['c1_done', t(12, 8, 8)]]),
    card('K6', 'b_1', [['c1_back', t(12, 10, 9)]], { due: '2026-12-13' }),
    card('K7', 'b_1', [['c1_back', t(12, 1, 9)], ['c1_old', t(12, 2, 9)], ['c1_done', t(12, 5, 9)]]),
    card('K8', 'b_1', [['c1_back', t(11, 20, 9)], ['c1_act', t(11, 22, 9)], ['c1_done', t(11, 25, 9)]], { archivedAt: t(12, 10, 9) }),
    card('K9', 'b_1', [['c1_act', t(9, 10, 9)], ['c1_done', t(9, 16, 0, 30)]]),
    card('K10', 'b_1', [['c1_act', t(9, 10, 9)], ['c1_done', t(9, 15, 23, 30)]]),
    card('K11', 'b_1', [['c1_back', t(12, 12, 9)], ['c1_ready', t(12, 13, 9)]], { due: '2026-12-17' }),
    card('K12', 'b_1', [['c1_back', t(12, 6, 9)], ['c1_act', t(12, 7, 9)], ['c1_rev', t(12, 13, 9)]], { due: '2026-12-15', blocked: { reason: 'Geri dönüş bekleniyor', since: t(12, 13, 10) } }),
    card('K13', 'b_1', [['c1_act', t(12, 1, 9)]], { archivedAt: t(12, 12, 9) }),
    card('M1', 'b_2', [['c2_back', t(12, 8, 9)], ['c2_act', t(12, 9, 9)], ['c2_done', t(12, 12, 16)]]),
    card('M2', 'b_2', [['c2_act', t(12, 11, 8)]], { cls: 'expedite' }),
    card('M3', 'b_2', [['c2_act', t(12, 10, 9)]], { blocked: { reason: 'API anahtarı', since: t(12, 12, 10) } }),
    card('M4', 'b_2', [['c2_old', t(12, 9, 10)], ['c2_act', t(12, 12, 10)]], { due: '2026-12-16' }),
    card('M5', 'b_2', [['c2_back', t(12, 10, 9)]], { archivedAt: t(12, 13, 9) }),
    card('M6', 'b_2', [['c2_back', t(12, 12, 20)], ['c2_act', t(12, 14, 9)]]),
    card('N1', 'b_3', [['c3_act', t(12, 1, 9)]], { due: '2026-12-10' }),
    card('N2', 'b_3', [['c3_act', t(12, 8, 9)], ['c3_done', t(12, 9, 9)]]),
  ];
  return workspace([b1, b2, b3], cards);
}

// ---- A2: süreler (kart → [startedAt, doneAt, cycleDays, isWip, ageDays(NOW), columnDays(NOW)]) ----
// Gün sayımı: dayIndex farkı + 1. K4: 2 Ara'da başladı, bitiş yok (bitmiş ama 6 Ara'da geri açıldı) → yaş 14-2+1 = 13.
const D = (m, d, h = 0, mi = 0) => t(m, d, h, mi);
export const A2 = {
  K1: { s: D(12, 3, 10), d: D(12, 9, 15), cy: 7, wip: false, age: null },            // 9-3+1 = 7
  K2: { s: D(12, 8, 10), d: D(12, 11, 14), cy: 4, wip: false, age: null },           // birikime dönüş: son birikim girişinden sonraki 8 Ara; 11-8+1 = 4
  K3: { s: D(12, 5, 8), d: D(12, 5, 20), cy: 1, wip: false, age: null },             // doğrudan aktifte oluştu: 5-5+1 = 1
  K4: { s: D(12, 2, 9), d: null, cy: null, wip: true, age: 13, colDays: 9 },         // bitmişten geri açıldı: doneAt null; yaş 14-2+1; sütunda 14-6+1 = 9
  K5: { s: D(12, 1, 8), d: D(12, 8, 8), cy: 8, wip: false, age: null },              // iki kez bitti: son bitiş 8 Ara; 8-1+1 = 8
  K6: { s: null, d: null, cy: null, wip: false, age: null },                         // şu an birikimde
  K7: { s: D(12, 2, 9), d: D(12, 5, 9), cy: 4, wip: false, age: null },              // silinmiş sütundan geçti; 5-2+1 = 4
  K8: { s: D(11, 22, 9), d: D(11, 25, 9), cy: 4, wip: false, age: null },            // 25-22+1 = 4
  K9: { s: D(9, 10, 9), d: D(9, 16, 0, 30), cy: 7, wip: false, age: null },          // 16-10+1 = 7
  K10: { s: D(9, 10, 9), d: D(9, 15, 23, 30), cy: 6, wip: false, age: null },        // 15-10+1 = 6
  K11: { s: D(12, 13, 9), d: null, cy: null, wip: true, age: 2, colDays: 2 },        // 14-13+1 = 2
  K12: { s: D(12, 7, 9), d: null, cy: null, wip: true, age: 8, colDays: 2 },         // 14-7+1 = 8; gözden geçirmede 14-13+1 = 2
  K13: { s: D(12, 1, 9), d: null, cy: null, wip: false, age: null },                 // arşivli: WIP değil
  M1: { s: D(12, 9, 9), d: D(12, 12, 16), cy: 4, wip: false, age: null },            // 12-9+1 = 4
  M2: { s: D(12, 11, 8), d: null, cy: null, wip: true, age: 4, colDays: 4 },         // 14-11+1 = 4
  M3: { s: D(12, 10, 9), d: null, cy: null, wip: true, age: 5, colDays: 5 },         // 14-10+1 = 5
  M4: { s: D(12, 9, 10), d: null, cy: null, wip: true, age: 6, colDays: 3 },         // silinmiş sütunda başladı: 14-9+1 = 6; aktifte 14-12+1 = 3
  M5: { s: null, d: null, cy: null, wip: false, age: null },
  M6: { s: D(12, 14, 9), d: null, cy: null, wip: true, age: 1, colDays: 1 },         // 14-14+1 = 1
  N1: { s: D(12, 1, 9), d: null, cy: null, wip: true, age: 14, colDays: 14 },        // pano arşivli olsa da kartın kendisi WIP: 14-1+1 = 14
  N2: { s: D(12, 8, 9), d: D(12, 9, 9), cy: 2, wip: false, age: null },              // 9-8+1 = 2
};

/** A2 uç durumları (tek panolu küçük çalışma alanı). */
export function buildEdge() {
  const b = board('e_1', 'Uç', [col('e_back', 'Birikim', 'backlog'), col('e_act', 'Aktif', 'active'), col('e_done', 'Bitti', 'done')]);
  const cards = [
    card('E1', 'e_1', [['e_back', t(12, 9, 9)], ['e_done', t(12, 9, 18)]]),
    card('E2', 'e_1', [['e_back', t(12, 1, 9)], ['e_act', t(12, 2, 9)], ['e_back', t(12, 3, 9)]]),
    card('E3', 'e_1', [['e_act', t(12, 1, 9)], ['e_back', t(12, 2, 9)], ['e_act', t(12, 3, 9)], ['e_done', t(12, 4, 9)], ['e_back', t(12, 5, 9)], ['e_act', t(12, 6, 9)], ['e_done', t(12, 10, 9)]]),
    card('E4', 'e_1', [['e_done', t(12, 8, 9)]]),
    card('E5', 'e_1', [['e_act', t(12, 5, 23, 30)], ['e_done', t(12, 6, 0, 30)]]),
    card('E6', 'e_1', [['e_act', t(12, 5, 8)], ['e_done', t(12, 5, 8, 0, 1)]]),
  ];
  return workspace([b], cards);
}
export const A2_EDGE = {
  E1: { s: D(12, 9, 18), d: D(12, 9, 18), cy: 1 },   // birikimden doğrudan bitti: başlangıç = bitiş girişi; 9-9+1 = 1
  E2: { s: null, d: null, cy: null },                // son giriş birikim → henüz başlamadı
  E3: { s: D(12, 6, 9), d: D(12, 10, 9), cy: 5 },    // son birikim girişi 5 Ara; başlangıç 6 Ara; 10-6+1 = 5
  E4: { s: D(12, 8, 9), d: D(12, 8, 9), cy: 1 },     // doğrudan bitmiş oluşturuldu: ilk giriş hem başlangıç hem bitiş
  E5: { s: D(12, 5, 23, 30), d: D(12, 6, 0, 30), cy: 2 }, // 1 saat ama iki takvim günü: 6-5+1 = 2
  E6: { s: D(12, 5, 8), d: D(12, 5, 8, 0), cy: 1 },  // aynı gün: 1 (bitiş 1 sn sonra; saat farkı gün sayısını değiştirmez)
};
// E6 bitiş damgası t(12,5,8,0,1): yukarıdaki D() saniye almadığından d için ayrıca:
A2_EDGE.E6.d = t(12, 5, 8, 0, 1);

// ---- A3: yüzdelik ve cycleStats (90 gün penceresi: 16 Eylül 00:00 - 14 Ara 23:59) ----
// b_1 biten kartlar: K1 7, K2 4, K3 1, K5 8, K7 4, K8 4 (arşivli, sayılır), K9 7 (16 Eyl 00:30, pencerede), K10 dışarıda (15 Eyl 23:30).
// Sıralı b_1: [1,4,4,4,7,7,8] n=7. p50: ceil(.5*7)-1 = 3 → 4; p85: ceil(5.95)-1 = 5 → 7; p95: ceil(6.65)-1 = 6 → 8.
// b_2: yalnız M1 = 4 → n=1, hepsi 4. b_3 (açıkça istenirse): N2 = 2.
// null (arşivsiz tüm panolar b_1+b_2): [1,4,4,4,4,7,7,8] n=8. p50: ceil(4)-1 = 3 → 4; p85: ceil(6.8)-1 = 6 → 7; p95: ceil(7.6)-1 = 7 → 8.
export const A3_STATS = {
  b_1: { n: 7, p50: 4, p85: 7, p95: 8, ids: ['K1', 'K2', 'K3', 'K5', 'K7', 'K8', 'K9'], days: [7, 4, 1, 8, 4, 4, 7] },
  b_2: { n: 1, p50: 4, p85: 4, p95: 4, ids: ['M1'], days: [4] },
  b_3: { n: 1, p50: 2, p85: 2, p95: 2, ids: ['N2'], days: [2] },
  null: { n: 8, p50: 4, p85: 7, p95: 8 },
};
// days=14 (1 Ara 00:00'dan): null → K1 7, K2 4, K3 1, K5 8, K7 4, M1 4 = [1,4,4,4,7,8] n=6; p50: ceil(3)-1 = 2 → 4; p85: ceil(5.1)-1 = 5 → 8; p95: ceil(5.7)-1 = 5 → 8.
export const A3_STATS_14 = { n: 6, p50: 4, p85: 8, p95: 8 };
// days=1 (yalnız bugün): kimse bitmedi → n=0, hepsi null.
export const A3_PERCENTILE = [
  // [değerler, p, beklenen]
  [[], 50, null],
  [[5], 50, 5], [[5], 95, 5],
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50, 5],    // ceil(5)-1 = 4 → 5
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 85, 9],    // ceil(8.5)-1 = 8 → 9
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95, 10],   // ceil(9.5)-1 = 9 → 10
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 100, 10],  // ceil(10)-1 = 9
  [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0, 1],     // ceil(0)-1 = -1 → 0'a kırpılır
  [[9, 1, 5], 50, 5],                          // sıralı [1,5,9]; ceil(1.5)-1 = 1 → 5 (girdi sıralı olmak zorunda değil)
  [[2, 2, 2, 10], 85, 10],                     // ceil(3.4)-1 = 3 → 10
  [[3, 1], 50, 1],                             // ceil(1)-1 = 0 → 1
];

// ---- A4: ISO hafta ve verim ----
export const A4_ISO = [
  [new Date(2026, 11, 31, 12).getTime(), '2026-W53'],
  [new Date(2027, 0, 4, 9).getTime(), '2027-W01'],
  [new Date(2026, 11, 28, 0, 0).getTime(), '2026-W53'],
  [new Date(2026, 11, 27, 23, 59, 59).getTime(), '2026-W52'],
  [new Date(2027, 0, 3, 18).getTime(), '2026-W53'],
  [new Date(2027, 0, 1, 12).getTime(), '2026-W53'],
  [new Date(2026, 0, 1, 12).getTime(), '2026-W01'],
  [new Date(2025, 11, 29, 8).getTime(), '2026-W01'],
  [new Date(2025, 11, 28, 8).getTime(), '2025-W52'],
  [new Date(2024, 11, 30, 8).getTime(), '2025-W01'],
  [new Date(2020, 11, 31, 8).getTime(), '2020-W53'],
  [new Date(2021, 0, 3, 8).getTime(), '2020-W53'],
  [new Date(2021, 0, 4, 8).getTime(), '2021-W01'],
  [new Date(2026, 11, 14, 12).getTime(), '2026-W51'],
];
export const A4_WEEKSTART = [
  [D(12, 9, 15), D(12, 7)],        // Çarşamba → o haftanın Pazartesi 00:00
  [D(12, 13, 23, 59), D(12, 7)],   // Pazar → aynı hafta Pazartesi
  [D(12, 14, 0, 0), D(12, 14)],    // Pazartesi 00:00 kendisi
];
// throughputByWeek(null, NOW, 12): W40..W51. Biten kartlar: K8 25 Kas (Çar, W48), K3 + K7 5 Ara (Cmt, W49),
// K1 9 Ara + K5 8 Ara + K2 11 Ara + M1 12 Ara (W50). K9/K10 Eylül'de (W38) pencere dışı. b_3 arşivli pano: null'da sayılmaz.
export const A4_WEEK_KEYS = ['2026-W40', '2026-W41', '2026-W42', '2026-W43', '2026-W44', '2026-W45', '2026-W46', '2026-W47', '2026-W48', '2026-W49', '2026-W50', '2026-W51'];
export const A4_WEEK_COUNTS = {
  null: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 0],
  b_1: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 0],   // M1 yok
  b_2: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  b_3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],   // N2 9 Ara
};
export const A4_WEEK_START_FIRST = D(9, 28); // W40 pazartesisi: 14 Ara - 77 gün
// now = 5 Oca 2027 Salı 12:00, 3 hafta → 2026-W52 (21 Ara), 2026-W53 (28 Ara), 2027-W01 (4 Oca)
export const A4_NEWYEAR = { now: new Date(2027, 0, 5, 12).getTime(), keys: ['2026-W52', '2026-W53', '2027-W01'], starts: [new Date(2026, 11, 21).getTime(), new Date(2026, 11, 28).getTime(), new Date(2027, 0, 4).getTime()] };
// dailyThroughput(null, NOW, 30): 15 Kas..14 Ara. Gün indeksi = 29 - (14 Ara'dan geri gün): 25 Kas 19 geri → 10, 5 Ara 9 → 20, 8 Ara 6 → 23, 9 Ara 5 → 24, 11 Ara 3 → 26, 12 Ara 2 → 27.
export const A4_DAILY_SPARSE = { 10: 1, 20: 2, 23: 1, 24: 1, 26: 1, 27: 1 };
export const A4_DAILY_FIRST_DAY = D(11, 15);

// ---- A5: CFD ----
// b_2, 4 gün (11-14 Ara), sütunlar [birikim, aktif, bitti]:
//  11 Ara sonu: M5 birikim; M1,M2,M3 aktif (M4 silinmiş sütunda → sayılmaz; M6 henüz yok)   → [1,3,0]
//  12 Ara sonu: M5,M6 birikim; M2,M3,M4 aktif (M4 12 Ara 10:00'da aktife geçti); M1 bitti    → [2,3,1]
//  13 Ara sonu: aynı                                                                          → [2,3,1]
//  14 Ara sonu: M5 birikim; M2,M3,M4,M6 aktif (M6 14 Ara 09:00); M1 bitti                    → [1,4,1]
export const A5_B2 = { back: [1, 2, 2, 1], act: [3, 3, 3, 4], done: [0, 1, 1, 1], firstDay: D(12, 11) };
// b_1, now = 5 Ara 12:00, 3 gün (3,4,5 Ara):
//  3 Ara: K2 birikim(1); K1 hazır(1); K4,K13 aktif(2); K5,K8,K9,K10 bitti(4); K7 silinmiş sütunda → yok
//  4 Ara: K1 hazır(1); K2,K13 aktif(2); K4,K5,K8,K9,K10 bitti(5)
//  5 Ara: K1,K2,K5,K13 aktif(4); K3,K4,K7,K8,K9,K10 bitti(6)
export const A5_B1 = { now: D(12, 5, 12), back: [1, 0, 0], ready: [1, 1, 0], act: [2, 2, 4], rev: [0, 0, 0], done: [4, 5, 6] };

// ---- A10: akış verimi (tek panolu özel fikstür) ----
export function buildFlow() {
  const b = board('f_1', 'Akış', [col('f_back', 'Birikim', 'backlog'), col('f_ready', 'Hazır', 'queue'), col('f_act', 'Aktif', 'active'), col('f_rev', 'İnceleme', 'active'), col('f_done', 'Bitti', 'done')]);
  const cards = [
    card('P1', 'f_1', [['f_back', t(12, 1, 9)], ['f_ready', t(12, 2, 9)], ['f_act', t(12, 3, 9)], ['f_done', t(12, 5, 9)]], {
      blocks: [{ reason: 'kuyrukta', from: t(12, 2, 12), to: t(12, 2, 18) }, { reason: 'aktifte', from: t(12, 4, 9), to: t(12, 4, 21) }],
    }),
    card('P2', 'f_1', [['f_act', t(12, 6, 9)], ['f_done', t(12, 8, 9)]], { blocks: [{ reason: 'x', from: t(12, 7, 9), to: t(12, 7, 21) }] }),
    card('P3', 'f_1', [['f_back', t(12, 9, 9)], ['f_ready', t(12, 9, 21)], ['f_act', t(12, 10, 9)], ['f_rev', t(12, 11, 9)], ['f_done', t(12, 12, 21)]], { blocked: { reason: 'açık engel', since: t(12, 12, 9) } }),
    card('P4', 'f_1', [['f_act', t(8, 30, 9)], ['f_done', t(9, 2, 9)]]),
    card('P5', 'f_1', [['f_act', t(12, 1, 9)], ['f_back', t(12, 2, 9)], ['f_act', t(12, 3, 9)], ['f_done', t(12, 4, 9)]]),
    card('P6', 'f_1', [['f_act', t(12, 10, 9)]]),
  ];
  return workspace([b], cards);
}
// P1: başladı 2 Ara 09:00, bitti 5 Ara 09:00 → toplam 72 sa. Aktif bölüt 3 Ara 09:00 - 5 Ara 09:00 = 48 sa; aktifteki engel 12 sa düşer → 36.
//     Kuyruktaki engel (hazır bölütü) aktif süreden düşmez.
// P2: toplam 48 sa, aktif 48, engel 12 → 36.
// P3: başladı 9 Ara 21:00 (hazır girişi), bitti 12 Ara 21:00 → toplam 72. Aktif: 10 Ara 09 - 11 Ara 09 = 24, inceleme 11 Ara 09 - 12 Ara 21 = 36 → 60;
//     kapanmamış engel 12 Ara 09:00'dan bitişe (12 sa, inceleme bölütüyle örtüşür) → 48.
// P4: 2 Eyl'de bitti, 90 gün penceresinin (16 Eyl) dışında → sayılmaz. P6: bitmedi → sayılmaz.
// P5: ilk aktif bölüt (1 Ara 09 - 2 Ara 09) başlangıçtan önce → kırpılır (0). Başladı 3 Ara 09:00, bitti 4 Ara 09:00 → toplam 24, aktif 24.
// Σaktif = 36+36+48+24 = 144; Σtoplam = 72+48+72+24 = 216; oran = 2/3; n = 4.
export const A10 = { ratio: 2 / 3, n: 4 };

// ---- A17: dikkat listesi ve hafta özeti (ana fikstür, NOW) ----
// personalWip = b_1: K4, K11, K12 (3; K13 arşivli, K6 birikim) + b_2: M2, M3, M4, M6 (4) = 7 > 5. b_3 arşivli pano sayılmaz.
// wip-exceeded: b_2 Yapılıyor 4 > 2. b_1: Yapılıyor 1, Sıradaki 1, Gözden geçirme 1 (hepsi limit altında).
// blocked: K12, M3. overdue: K6 (13 Ara < 14 Ara). risk: K11 (başladı 13 Ara, yaş 2; b_1 n=7 p85=7 → kalan 5; 17 Ara - 14 Ara = 3 < 5).
//   K12: yaş 8 → kalan max(1,7-8) = 1; 15 Ara - 14 Ara = 1 < 1 değil → ok. M4: b_2 n=1 → beklenen 7, yaş 6 → kalan 1; 16-14 = 2 → ok.
// aging (ageLevel late): K4 yaş 13 >= 7; K12 yaş 8 >= 7. M kartları b_2'de n<5 → eşik 14; yaşlar ≤ 6 → ok. K11 yaş 2 → ok.
export const A17_ATTENTION = [
  { kind: 'personal-wip', value: 7, limit: 5 },
  { kind: 'wip-exceeded', boardId: 'b_2', columnId: 'c2_act', value: 4, limit: 2 },
  { kind: 'blocked', boardId: 'b_1', cardId: 'K12' },
  { kind: 'blocked', boardId: 'b_2', cardId: 'M3' },
  { kind: 'overdue', boardId: 'b_1', cardId: 'K6' },
  { kind: 'risk', boardId: 'b_1', cardId: 'K11' },
  { kind: 'aging', boardId: 'b_1', cardId: 'K4' },
  { kind: 'aging', boardId: 'b_1', cardId: 'K12' },
];
export const A17_WEEKS = {
  // W50 (7-13 Ara): biten K1 (9 Ara), K2 (11 Ara), K5 (8 Ara), M1 (12 Ara); N2 arşivli panoda → yok. Ortalama (7+4+8+4)/4 = 5.75.
  // Başlayan: K2 (8 Ara), K11 (13 Ara), K12 (7 Ara), M1 (9), M2 (11), M3 (10), M4 (9 Ara).
  // Önceki 4 hafta (9 Kas - 6 Ara): K3 1 + K7 4 + K8 4 → 9/3 = 3. Şu an engelli: K12, M3 = 2.
  '2026-W50': { done: ['K1', 'K2', 'K5', 'M1'], started: ['K11', 'K12', 'K2', 'M1', 'M2', 'M3', 'M4'], avgCycle: 5.75, prevAvg: 3, blockedNow: 2 },
  // W51 (14 Ara-): biten yok; başlayan M6 (14 Ara 09:00). Önceki 4 hafta (16 Kas - 13 Ara): 7+4+1+8+4+4+4 = 32 / 7.
  '2026-W51': { done: [], started: ['M6'], avgCycle: null, prevAvg: 32 / 7, blockedNow: 2 },
};
export const A17_STATS = { n: 7, p50: 4, p85: 7, p95: 8 };
export const A17_AGELEVEL = [
  [3, A17_STATS, 'ok'], [4, A17_STATS, 'warn'], [6, A17_STATS, 'warn'], [7, A17_STATS, 'late'], [12, A17_STATS, 'late'],
  [6, { n: 4, p50: 1, p85: 2, p95: 3 }, 'ok'], [7, { n: 4, p50: 1, p85: 2, p95: 3 }, 'warn'], [13, { n: 4, p50: 1, p85: 2, p95: 3 }, 'warn'], [14, { n: 4, p50: 1, p85: 2, p95: 3 }, 'late'],
  [2, { n: 5, p50: 3, p85: 3, p95: 3 }, 'ok'], [3, { n: 5, p50: 3, p85: 3, p95: 3 }, 'late'],
];
// dueRisk (NOW = 14 Ara 12:00, b_1 panosu). Her satır: [ad, kart ayrıntısı, stats, beklenen]
// kind: 'wip' (aktifte, başlangıç tarihi s) | 'back' (birikimde) | 'done'
export const A17_DUE = [
  ['vade yok', { kind: 'wip', s: D(12, 12, 9), due: null }, null, null],
  ['bitmiş kart', { kind: 'done', due: '2026-12-10' }, null, null],
  ['gecikmiş', { kind: 'wip', s: D(12, 12, 9), due: '2026-12-13' }, null, 'overdue'],                   // daysLeft -1
  ['kalan 4, yeterli', { kind: 'wip', s: D(12, 12, 9), due: '2026-12-18' }, null, 'ok'],                // yaş 3, beklenen 7 → kalan 4; daysLeft 4; 4<4 değil
  ['kalan 4, riskte', { kind: 'wip', s: D(12, 12, 9), due: '2026-12-17' }, null, 'risk'],               // daysLeft 3 < 4
  ['birikim riskte', { kind: 'back', due: '2026-12-20' }, null, 'risk'],                                // daysLeft 6 < 7
  ['birikim ok', { kind: 'back', due: '2026-12-21' }, null, 'ok'],                                      // 7 < 7 değil
  ['çok yaşlı, bugün', { kind: 'wip', s: D(11, 25, 9), due: '2026-12-14' }, null, 'risk'],              // kalan max(1, 7-20) = 1; daysLeft 0 < 1
  ['çok yaşlı, yarın', { kind: 'wip', s: D(11, 25, 9), due: '2026-12-15' }, null, 'ok'],                // 1 < 1 değil
  ['n<5 p85 yok sayılır, risk', { kind: 'back', due: '2026-12-20' }, { n: 3, p50: 50, p85: 100, p95: 100 }, 'risk'],
  ['n<5 p85 yok sayılır, ok', { kind: 'back', due: '2026-12-21' }, { n: 3, p50: 50, p85: 100, p95: 100 }, 'ok'],
  ['n=5 p85=10, risk', { kind: 'back', due: '2026-12-23' }, { n: 5, p50: 4, p85: 10, p95: 12 }, 'risk'],  // daysLeft 9 < 10
  ['n=5 p85=10, ok', { kind: 'back', due: '2026-12-24' }, { n: 5, p50: 4, p85: 10, p95: 12 }, 'ok'],
];
