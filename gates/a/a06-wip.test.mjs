// A6: WIP: yumuşakta uyarı; katıda WIP_STRICT, durum aynı referans ve geri alma yığını değişmez; force ile geçer + uyarı.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { eq, ok, show } from '../lib/assert.mjs';
import { makeStore } from '../lib/fuzz.mjs';

function setup() {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  const S = makeStore(Store, Model, { seed: 9 });
  const states = [S.store.getState()]; // her başarılı eylemden sonraki durum (geri alma denetimi için)
  const d = (a) => { S.tick(2); const r = S.store.dispatch(a); if (r.ok) states.push(S.store.getState()); return r; };
  const b = d({ type: 'board/add', name: 'W', template: 'kisisel', color: 'blue' });
  ok(b.ok, `board/add başarısız: ${show(b.error)}`);
  const board = S.store.getState().boards[0];
  const col = (type) => board.columns.find((c) => c.type === type).id;
  return { ...S, d, states, boardId: b.id, back: col('backlog'), queue: col('queue'), act: col('active'), done: col('done') };
}
const add = (x, columnId, title, extra = {}) => x.d({ type: 'card/add', boardId: x.boardId, columnId, title, ...extra });
const codes = (r) => (r.warnings || []).map((w) => w.code);

test('A6: yumuşak limit uyarı verir ama izin verir', () => {
  const x = setup();
  const r1 = add(x, x.act, 'a'); const r2 = add(x, x.act, 'b');
  ok(r1.ok && r2.ok, 'limit altındaki iki ekleme başarılı olmalı');
  ok(!codes(r1).includes('WIP_EXCEEDED') && !codes(r2).includes('WIP_EXCEEDED'), `limit içinde WIP_EXCEEDED uyarısı gelmemeli: ${show([r1.warnings, r2.warnings])}`);
  const r3 = add(x, x.act, 'c');
  ok(r3.ok, `yumuşak limitte ekleme reddedilmemeli: ${show(r3.error)}`);
  const w = (r3.warnings || []).find((q) => q.code === 'WIP_EXCEEDED');
  ok(w, `3. kartta WIP_EXCEEDED uyarısı bekleniyordu, gelen ${show(r3.warnings)}`);
  eq({ columnId: w.columnId, count: w.count, limit: w.limit }, { columnId: x.act, count: 3, limit: 2 }, 'WIP_EXCEEDED içeriği');
  // taşıma ile de aynı
  const m = add(x, x.back, 'd');
  const mv = x.d({ type: 'card/move', cardId: m.id, toColumnId: x.act });
  ok(mv.ok && codes(mv).includes('WIP_EXCEEDED'), `yumuşak limitte taşıma: ok + WIP_EXCEEDED beklenir, gelen ${show(mv)}`);
  eq((mv.warnings.find((q) => q.code === 'WIP_EXCEEDED') || {}).count, 4, 'taşıma sonrası sayı');
});

test('A6: katı limit WIP_STRICT ile reddeder; durum aynı referans, geri alma yığını değişmez', () => {
  const x = setup();
  add(x, x.act, 'a'); add(x, x.act, 'b');
  const up = x.d({ type: 'board/update', boardId: x.boardId, patch: { strictWip: true } });
  ok(up.ok, `board/update strictWip başarısız: ${show(up.error)}`);
  const m = add(x, x.back, 'm');
  ok(m.ok, 'birikime ekleme katı modda serbest');
  const before = x.store.getState();
  const undoable = x.store.canUndo();
  const addRes = x.store.dispatch({ type: 'card/add', boardId: x.boardId, columnId: x.act, title: 'fazla' });
  ok(!addRes.ok && addRes.error && addRes.error.code === 'WIP_STRICT', `card/add katı limit: WIP_STRICT bekleniyordu, gelen ${show(addRes)}`);
  eq({ columnId: addRes.error.columnId, count: addRes.error.count, limit: addRes.error.limit }, { columnId: x.act, count: 3, limit: 2 }, 'WIP_STRICT hata alanları (card/add)');
  const mvRes = x.store.dispatch({ type: 'card/move', cardId: m.id, toColumnId: x.act });
  ok(!mvRes.ok && mvRes.error && mvRes.error.code === 'WIP_STRICT', `card/move katı limit: WIP_STRICT bekleniyordu, gelen ${show(mvRes)}`);
  ok(x.store.getState() === before, 'reddedilen dispatch getState() referansını değiştirdi');
  eq(x.store.canUndo(), undoable, 'canUndo değişti');
  // geri alma yığınına girmedi: bir geri al, SON BAŞARILI eylemden önceki duruma döner
  ok(x.store.undo() === true, 'undo() true dönmeliydi');
  eq(JSON.parse(JSON.stringify(x.store.getState())), JSON.parse(JSON.stringify(x.states[x.states.length - 2])), 'geri alma sonrası durum (reddedilen eylem yığına girmiş olabilir)');
});

test('A6: force ile geçer ve uyarı verir; aynı sütunda yeniden sıralama ve restore reddedilmez', () => {
  const x = setup();
  add(x, x.act, 'a'); add(x, x.act, 'b');
  x.d({ type: 'board/update', boardId: x.boardId, patch: { strictWip: true } });
  const f = add(x, x.act, 'zorla', { force: true });
  ok(f.ok, `force ile ekleme geçmeliydi: ${show(f.error)}`);
  const w = (f.warnings || []).find((q) => q.code === 'WIP_EXCEEDED');
  ok(w && w.count === 3 && w.limit === 2, `force sonrası WIP_EXCEEDED {count:3, limit:2} bekleniyordu, gelen ${show(f.warnings)}`);
  const m = add(x, x.back, 'm');
  const mv = x.d({ type: 'card/move', cardId: m.id, toColumnId: x.act, force: true });
  ok(mv.ok && codes(mv).includes('WIP_EXCEEDED'), `force ile taşıma: ok + uyarı bekleniyordu, gelen ${show(mv)}`);
  // limit aşılmışken aynı sütunda sıra değiştirmek reddedilmez (sütun değişmiyor)
  const re = x.d({ type: 'card/move', cardId: f.id, toColumnId: x.act, toIndex: 0 });
  ok(re.ok, `aynı sütunda sıra değişimi katı modda reddedilmemeli: ${show(re.error)}`);
  // restore asla reddedilmez
  const ar = x.d({ type: 'card/archive', cardId: f.id });
  ok(ar.ok, 'archive başarısız');
  const ar2 = x.d({ type: 'card/archive', cardId: m.id });
  ok(ar2.ok, 'archive başarısız');
  const r1 = x.d({ type: 'card/restore', cardId: f.id });
  const r2 = x.d({ type: 'card/restore', cardId: m.id });
  ok(r1.ok && r2.ok, `card/restore katı modda da reddedilmemeli: ${show([r1.error, r2.error])}`);
  ok(codes(r2).includes('WIP_EXCEEDED'), `restore ile limit aşılınca WIP_EXCEEDED uyarısı bekleniyordu, gelen ${show(r2.warnings)}`);
});
