// A17: ageLevel, dueRisk, attention, weekSummary fikstüre eşit.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector, eq, ok } from '../lib/assert.mjs';
import { buildMain, NOW, t, A17_ATTENTION, A17_WEEKS, A17_STATS, A17_AGELEVEL, A17_DUE } from '../fixtures/akis-fixtures.mjs';

test('A17: ageLevel eşikleri', () => {
  const M = api('metrics', ['ageLevel']);
  const c = collector();
  for (const [age, stats, want] of A17_AGELEVEL) c.eq(M.ageLevel(age, stats), want, `ageLevel(${age}, n=${stats.n} p50=${stats.p50} p85=${stats.p85})`);
  c.done();
});

test('A17: dueRisk', () => {
  const M = api('metrics', ['dueRisk', 'cycleStats']);
  const ws = buildMain();
  const b = ws.boards.find((x) => x.id === 'b_1');
  const c = collector();
  for (const [name, spec, stats, want] of A17_DUE) {
    const hist = spec.kind === 'wip' ? [['c1_act', spec.s]] : spec.kind === 'back' ? [['c1_back', t(12, 1, 9)]] : [['c1_act', t(12, 1, 9)], ['c1_done', t(12, 2, 9)]];
    const history = hist.map(([col, at]) => ({ col, at }));
    const card = { id: 'Z', boardId: 'b_1', columnId: history[history.length - 1].col, title: 'Z', description: '', tags: [], checklist: [], cls: 'standard', due: spec.due, blocked: null, blocks: [], history, createdAt: history[0].at, archivedAt: null };
    const st = stats || A17_STATS;
    c.eq(M.dueRisk(card, b, NOW, st), want, `dueRisk "${name}"`);
  }
  c.done();
});

test('A17: attention listesi', () => {
  const M = api('metrics', ['attention']);
  const got = M.attention(buildMain(), NOW);
  ok(Array.isArray(got), 'attention dizi döndürmedi');
  const kindOrder = ['personal-wip', 'wip-exceeded', 'blocked', 'overdue', 'risk', 'aging'];
  const gk = got.map((x) => kindOrder.indexOf(x.kind));
  ok(gk.every((v, i) => v >= 0 && (i === 0 || gk[i - 1] <= v)), `tür sırası bozuk: ${got.map((x) => x.kind).join(',')}`);
  const key = (x) => JSON.stringify([x.kind, x.boardId, x.columnId, x.cardId, x.value, x.limit]);
  const norm = (x) => ({ kind: x.kind, boardId: x.boardId, columnId: x.columnId, cardId: x.cardId, value: x.value, limit: x.limit });
  eq(got.map(norm).map(key).sort(), A17_ATTENTION.map(norm).map(key).sort(), 'attention (sıra dışı karşılaştırma)');
});

test('A17: weekSummary', () => {
  const M = api('metrics', ['weekSummary']);
  const c = collector();
  for (const [wk, w] of Object.entries(A17_WEEKS)) {
    const r = M.weekSummary(buildMain(), NOW, wk);
    ok(r && typeof r === 'object', `weekSummary(${wk}) nesne döndürmedi`);
    c.eq(r.weekKey, wk, `${wk} weekKey`);
    c.eq([...r.done].sort(), w.done, `${wk} done`);
    c.eq([...r.started].sort(), w.started, `${wk} started`);
    const num = (a, b, l) => (a === null || b === null ? c.eq(a, b, l) : c.eq(Math.abs(a - b) < 1e-9, true, `${l}: beklenen ${b} / gelen ${a}`));
    num(r.avgCycle, w.avgCycle, `${wk} avgCycle`);
    num(r.prevAvg, w.prevAvg, `${wk} prevAvg`);
    c.eq(r.blockedNow, w.blockedNow, `${wk} blockedNow`);
  }
  c.done();
});
