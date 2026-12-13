// A14: seed.build deterministik, validateWorkspace geçer, §8'deki alt sınırları sağlar.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, eq, ok, show } from '../lib/assert.mjs';
import { invariantErrors } from '../lib/invariants.mjs';
import * as R from '../ref/metrics-ref.mjs';
import { NOW } from '../fixtures/akis-fixtures.mjs';

const KISISEL = ['Birikim', 'Sıradaki', 'Yapılıyor', 'Bitti'];
const YAZILIM = ['Birikim', 'Hazır', 'Geliştirme', 'Gözden geçirme', 'Bitti'];

test('A14: deterministik (aynı girdi → birebir aynı) ve Math.random kullanmaz', () => {
  const S = api('seed', ['build']);
  const orig = Math.random;
  let used = 0;
  Math.random = () => { used++; return orig(); };
  let a, b, c;
  try { a = JSON.stringify(S.build(NOW)); b = JSON.stringify(S.build(NOW)); c = JSON.stringify(S.build(NOW, 7)); } finally { Math.random = orig; }
  ok(a === b, 'seed.build(now) iki çağrıda farklı çıktı');
  ok(a === c, 'seed.build(now) ile seed.build(now, 7) farklı (varsayılan tohum 7)');
  ok(used === 0, `seed.build Math.random çağırdı (${used} kez)`);
});

test('A14: geçerli çalışma alanı', () => {
  const S = api('seed', ['build']);
  const Model = api('model', ['validateWorkspace']);
  const ws = S.build(NOW);
  const v = Model.validateWorkspace(ws);
  ok(v.ok, `validateWorkspace reddetti: ${show(v.errors)}`);
  eq(invariantErrors(ws), [], 'bağımsız değişmez denetimi');
});

test('A14: §8 alt sınırları', () => {
  const S = api('seed', ['build']);
  const ws = S.build(NOW);
  const c = collector();
  c.eq(ws.boards.map((b) => [b.name, b.color, b.sample, b.archived]), [['Örnek · Kişisel site', 'blue', true, false], ['Örnek · Mobil uygulama', 'violet', true, false], ['Örnek · Ev ve iş', 'amber', true, false]], 'panolar (ad, renk, sample, archived)');
  const names = ws.boards.map((b) => b.columns.map((x) => x.name));
  if (ws.boards.length === 3) c.eq(names, [KISISEL, YAZILIM, KISISEL], 'sütun adları (şablonlar kisisel/yazilim/kisisel)');
  c.eq(ws.settings && ws.settings.personalWipLimit, 5, 'personalWipLimit');
  const type = (card) => { const b = ws.boards.find((x) => x.id === card.boardId); return R.columnType(b, card.columnId); };
  const done = ws.cards.filter((k) => type(k) === 'done').length;
  const wip = ws.cards.filter((k) => R.isWip(k, ws.boards.find((b) => b.id === k.boardId))).length;
  if (done < 40) c.add(`biten kart sayısı >= 40 olmalı, gelen ${done}`);
  if (wip < 7) c.add(`WIP kart sayısı >= 7 olmalı, gelen ${wip}`);
  if (R.personalWip(ws) <= 5) c.add(`kişisel WIP 5'i aşmalı, gelen ${R.personalWip(ws)}`);
  const blocked = ws.cards.filter((k) => k.blocked).length;
  if (blocked < 2) c.add(`şu an engelli kart >= 2 olmalı, gelen ${blocked}`);
  if (!ws.cards.some((k) => (k.blocks || []).length > 0)) c.add('kapanmış engel dönemi olan kart yok');
  const expedite = ws.cards.filter((k) => k.cls === 'expedite' && R.isWip(k, ws.boards.find((b) => b.id === k.boardId))).length;
  if (expedite < 1) c.add('acil WIP kart yok');
  const stats = new Map(ws.boards.map((b) => [b.id, R.cycleStats(ws, b.id, NOW, 90)]));
  const risks = ws.cards.map((k) => { const b = ws.boards.find((x) => x.id === k.boardId); return k.due ? R.dueRisk(k, b, NOW, stats.get(b.id)) : null; });
  const dated = ws.cards.filter((k) => k.due).length;
  if (dated < 2) c.add(`tarihli kart >= 2 olmalı, gelen ${dated}`);
  if (!risks.includes('risk')) c.add('riskte tarihli kart yok');
  if (!risks.includes('overdue')) c.add('gecikmiş tarihli kart yok');
  if (!ws.cards.some((k) => k.checklist && k.checklist.length > 0)) c.add('alt görevli kart yok');
  if (!ws.cards.some((k) => k.tags && k.tags.length > 0)) c.add('etiketli kart yok');
  const stamps = [];
  for (const k of ws.cards) { stamps.push(k.createdAt, ...k.history.map((h) => h.at)); if (k.archivedAt) stamps.push(k.archivedAt); if (k.blocked) stamps.push(k.blocked.since); for (const bl of k.blocks || []) stamps.push(bl.from, bl.to); }
  const late = stamps.filter((x) => !(x < NOW)).length;
  if (late) c.add(`${late} zaman damgası now'dan önce değil`);
  const weeks = new Set(ws.cards.map((k) => { const b = ws.boards.find((x) => x.id === k.boardId); const d = R.doneAt(k, b); return d === null ? null : R.isoWeekKey(d); }).filter(Boolean));
  if (weeks.size < 6) c.add(`biten kartlar en az 6 farklı haftaya yayılmalı (son 10 hafta), gelen ${weeks.size}`);
  c.done();
});
