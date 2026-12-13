// A9: engel dönemleri doğru kaydedilir; ALREADY_BLOCKED/NOT_BLOCKED; done'a taşınan engelli kartın engeli kapanır.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { eq, ok, show } from '../lib/assert.mjs';
import { makeStore } from '../lib/fuzz.mjs';
import { t } from '../lib/time.mjs';

function setup() {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  const S = makeStore(Store, Model, { seed: 1, start: t(12, 1, 9) });
  const b = S.store.dispatch({ type: 'board/add', name: 'B', template: 'kisisel', color: 'blue' });
  ok(b.ok, `board/add başarısız: ${show(b.error)}`);
  const cols = S.store.getState().boards[0].columns;
  const id = (ty) => cols.find((c) => c.type === ty).id;
  const c = S.store.dispatch({ type: 'card/add', boardId: b.id, columnId: id('active'), title: 'k' });
  ok(c.ok, `card/add başarısız: ${show(c.error)}`);
  const card = () => S.store.getState().cards.find((x) => x.id === c.id);
  return { ...S, cardId: c.id, card, done: id('done'), ready: id('queue') };
}
const at = (x, ts) => { x.tick((ts - x.clock()) / 3600000); };

test('A9: block/unblock dönemleri ve hata kodları', () => {
  const x = setup();
  at(x, t(12, 2, 10));
  const b1 = x.store.dispatch({ type: 'card/block', cardId: x.cardId, reason: 'API anahtarı' });
  ok(b1.ok, `card/block başarısız: ${show(b1.error)}`);
  eq(x.card().blocked, { reason: 'API anahtarı', since: t(12, 2, 10) }, 'blocked');
  at(x, t(12, 2, 11));
  const dup = x.store.dispatch({ type: 'card/block', cardId: x.cardId, reason: 'başka' });
  ok(!dup.ok && dup.error && dup.error.code === 'ALREADY_BLOCKED', `ALREADY_BLOCKED bekleniyordu, gelen ${show(dup)}`);
  eq(x.card().blocked, { reason: 'API anahtarı', since: t(12, 2, 10) }, 'reddedilen block durumu değiştirdi');
  at(x, t(12, 4, 16));
  const u1 = x.store.dispatch({ type: 'card/unblock', cardId: x.cardId });
  ok(u1.ok, `card/unblock başarısız: ${show(u1.error)}`);
  eq(x.card().blocked, null, 'unblock sonrası blocked');
  eq(x.card().blocks, [{ reason: 'API anahtarı', from: t(12, 2, 10), to: t(12, 4, 16) }], 'blocks');
  const u2 = x.store.dispatch({ type: 'card/unblock', cardId: x.cardId });
  ok(!u2.ok && u2.error && u2.error.code === 'NOT_BLOCKED', `NOT_BLOCKED bekleniyordu, gelen ${show(u2)}`);
  at(x, t(12, 5, 9));
  ok(x.store.dispatch({ type: 'card/block', cardId: x.cardId, reason: 'ikinci' }).ok, 'ikinci block');
  at(x, t(12, 5, 12));
  ok(x.store.dispatch({ type: 'card/unblock', cardId: x.cardId }).ok, 'ikinci unblock');
  eq(x.card().blocks.map((q) => [q.reason, q.from, q.to]), [['API anahtarı', t(12, 2, 10), t(12, 4, 16)], ['ikinci', t(12, 5, 9), t(12, 5, 12)]], 'iki dönem sırayla');
  const nf = x.store.dispatch({ type: 'card/block', cardId: 'yok', reason: 'x' });
  ok(!nf.ok && nf.error.code === 'NOT_FOUND', `olmayan kart NOT_FOUND vermeli, gelen ${show(nf)}`);
});

test('A9: engelli kart WIP içinde taşınınca engelli kalır; done\'a taşınınca engel kapanır', () => {
  const x = setup();
  at(x, t(12, 2, 10));
  ok(x.store.dispatch({ type: 'card/block', cardId: x.cardId, reason: 'bekliyor' }).ok, 'block');
  at(x, t(12, 3, 10));
  ok(x.store.dispatch({ type: 'card/move', cardId: x.cardId, toColumnId: x.ready }).ok, 'WIP→WIP taşıma');
  eq(x.card().blocked, { reason: 'bekliyor', since: t(12, 2, 10) }, 'WIP içinde taşımada engel korunmalı');
  at(x, t(12, 6, 15));
  const mv = x.store.dispatch({ type: 'card/move', cardId: x.cardId, toColumnId: x.done });
  ok(mv.ok, `done'a taşıma başarısız: ${show(mv.error)}`);
  eq(x.card().blocked, null, 'done\'a taşınınca blocked null olmalı');
  eq(x.card().blocks, [{ reason: 'bekliyor', from: t(12, 2, 10), to: t(12, 6, 15) }], 'kapanan engel dönemi');
});
