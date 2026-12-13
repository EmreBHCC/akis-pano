// A2: startedAt/doneAt/cycleDays fikstürde elle hesaplanan değerlere eşit (birikime dönme, bitmişten geri açma, doğrudan aktifte oluşturma dahil).
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { collector } from '../lib/assert.mjs';
import { buildMain, buildEdge, A2, A2_EDGE, NOW } from '../fixtures/akis-fixtures.mjs';

const FNS = ['startedAt', 'doneAt', 'cycleDays', 'isWip', 'ageDays', 'columnDays'];

test('A2: ana fikstür (19 kart + arşivli pano kartları)', () => {
  const M = api('metrics', FNS);
  const ws = buildMain();
  const c = collector();
  for (const card of ws.cards) {
    const e = A2[card.id];
    const b = ws.boards.find((x) => x.id === card.boardId);
    c.eq(M.startedAt(card, b), e.s, `${card.id} startedAt`);
    c.eq(M.doneAt(card, b), e.d, `${card.id} doneAt`);
    c.eq(M.cycleDays(card, b), e.cy, `${card.id} cycleDays`);
    c.eq(M.isWip(card, b), e.wip, `${card.id} isWip`);
    c.eq(M.ageDays(card, b, NOW), e.age, `${card.id} ageDays`);
    if (e.wip) c.eq(M.columnDays(card, NOW), e.colDays, `${card.id} columnDays`);
  }
  c.done();
});

test('A2: uç durumlar (birikimden doğrudan bitiş, son girişi birikim, gün sınırı)', () => {
  const M = api('metrics', FNS);
  const ws = buildEdge();
  const b = ws.boards[0];
  const c = collector();
  for (const card of ws.cards) {
    const e = A2_EDGE[card.id];
    c.eq(M.startedAt(card, b), e.s, `${card.id} startedAt`);
    c.eq(M.doneAt(card, b), e.d, `${card.id} doneAt`);
    c.eq(M.cycleDays(card, b), e.cy, `${card.id} cycleDays`);
  }
  c.done();
});
