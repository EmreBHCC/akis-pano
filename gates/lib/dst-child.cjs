// A16 alt süreci: yaz saatli bir saat diliminde (TZ ortamdan gelir) tarih işlevlerini sınar. Sonuç JSON olarak stdout'a yazılır.
const path = require('path');
const dates = require(path.join(__dirname, '..', '..', 'js', 'core', 'dates.js'));
const out = [];
const chk = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`${name}: beklenen ${JSON.stringify(want)} / gelen ${JSON.stringify(got)}`); };
const L = (y, m, d, h = 0, mi = 0, s = 0, ms = 0) => new Date(y, m - 1, d, h, mi, s, ms).getTime();
// New York 2026: 8 Mart 02:00 ileri (23 saatlik gün), 1 Kasım 02:00 geri (25 saatlik gün)
chk('addDays +1 (ileri saat)', dates.addDays(L(2026, 3, 7, 12), 1), L(2026, 3, 8, 12));
chk('addDays +1 (geri saat)', dates.addDays(L(2026, 10, 31, 12), 1), L(2026, 11, 1, 12));
chk('addDays +2 (ileri saat öncesi → sonrası)', dates.addDays(L(2026, 3, 7, 12), 2), L(2026, 3, 9, 12));
chk('addDays -1', dates.addDays(L(2026, 3, 9, 12), -1), L(2026, 3, 8, 12));
chk('dayIndex farkı (23 saatlik gün)', dates.dayIndex(L(2026, 3, 9, 0, 30)) - dates.dayIndex(L(2026, 3, 8, 0, 30)), 1);
chk('dayIndex farkı (25 saatlik gün)', dates.dayIndex(L(2026, 11, 2, 0, 30)) - dates.dayIndex(L(2026, 11, 1, 0, 30)), 1);
chk('dayIndex aynı gün', dates.dayIndex(L(2026, 3, 8, 0, 0)), dates.dayIndex(L(2026, 3, 8, 23, 59, 59, 999)));
chk('startOfDay 8 Mart', dates.startOfDay(L(2026, 3, 8, 15)), L(2026, 3, 8, 0));
chk('endOfDay 1 Kasım', dates.endOfDay(L(2026, 11, 1, 3)), L(2026, 11, 1, 23, 59, 59, 999));
chk('isoWeekKey 2026-12-31', dates.isoWeekKey(L(2026, 12, 31, 12)), '2026-W53');
chk('isoWeekKey 2027-01-04', dates.isoWeekKey(L(2027, 1, 4, 0, 30)), '2027-W01');
chk('weekStart (ileri saat haftası)', dates.weekStart(L(2026, 3, 8, 12)), L(2026, 3, 2, 0));
process.stdout.write(JSON.stringify({ tz: process.env.TZ, errors: out }));
