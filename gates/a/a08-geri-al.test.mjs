// A8: N eylem + N geri al = başlangıçla derin eşit; ileri al geri getirir; yeni eylem ileri alma yığınını siler; sınır 100.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { deepDiff, ok, show, GateFail } from '../lib/assert.mjs';
import { randomAction, makeStore } from '../lib/fuzz.mjs';

const snap = (s) => JSON.parse(JSON.stringify(s));
function firstDiff(a, b) { const d = deepDiff(a, b); return d ? `${d.path}: beklenen ${show(d.b)} / gelen ${show(d.a)}` : null; }

function stores(opts = {}) {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  return makeStore(Store, Model, { seed: 77, ...opts });
}

test('A8: N eylem + N geri al = başlangıç; N ileri al = son durum', () => {
  const S = stores();
  const { store, r } = S;
  const states = [snap(store.getState())];
  let n = 0;
  while (n < 40) {
    S.tick();
    const res = store.dispatch(randomAction(store.getState(), r));
    if (!res.ok) { ok(snap(store.getState()) && !firstDiff(snap(store.getState()), states[states.length - 1]), 'reddedilen eylem durumu değiştirdi'); continue; }
    n++;
    states.push(snap(store.getState()));
  }
  for (let k = 1; k <= n; k++) {
    ok(store.canUndo(), `${k}. geri al: canUndo false`);
    ok(store.undo() === true, `${k}. undo() true dönmeliydi`);
    const d = firstDiff(snap(store.getState()), states[n - k]);
    ok(!d, `${k}. geri al sonrası durum ${n - k}. adımla farklı, ilk fark ${d}`);
  }
  ok(!store.canUndo(), 'tüm geri almalardan sonra canUndo true');
  ok(store.undo() === false, 'boş yığında undo() false dönmeliydi');
  for (let k = 1; k <= n; k++) {
    ok(store.canRedo(), `${k}. ileri al: canRedo false`);
    ok(store.redo() === true, `${k}. redo() true dönmeliydi`);
    const d = firstDiff(snap(store.getState()), states[k]);
    ok(!d, `${k}. ileri al sonrası durum ${k}. adımla farklı, ilk fark ${d}`);
  }
  ok(!store.canRedo() && store.redo() === false, 'ileri alma yığını boşken redo() false olmalı');
});

test('A8: yeni eylem ileri alma yığınını siler', () => {
  const S = stores();
  const { store } = S;
  S.tick(); ok(store.dispatch({ type: 'board/add', name: 'A', template: 'bos', color: 'blue' }).ok, 'board/add');
  S.tick(); ok(store.dispatch({ type: 'review/set', weekKey: '2026-W50', text: 'bir' }).ok, 'review/set');
  ok(store.undo(), 'undo'); ok(store.canRedo(), 'undo sonrası canRedo true olmalı');
  S.tick(); ok(store.dispatch({ type: 'review/set', weekKey: '2026-W50', text: 'iki' }).ok, 'yeni eylem');
  ok(!store.canRedo(), 'yeni eylem ileri alma yığınını silmedi');
  ok(store.redo() === false, 'yeni eylemden sonra redo() false olmalı');
  // başarısız eylem ileri alma yığınını silmemeli
  ok(store.undo(), 'undo'); ok(store.canRedo(), 'canRedo');
  const bad = store.dispatch({ type: 'card/move', cardId: 'yok', toColumnId: 'yok' });
  ok(!bad.ok, 'olmayan karta taşıma reddedilmeli');
  ok(store.canRedo(), 'başarısız eylem ileri alma yığınını sildi');
});

test('A8: geri alma sınırı 100', () => {
  const S = stores({ historyLimit: 100 });
  const { store } = S;
  for (let i = 0; i < 130; i++) { S.tick(0.1); const r = store.dispatch({ type: 'review/set', weekKey: '2026-W50', text: 'not ' + i }); ok(r.ok, `review/set #${i} başarısız: ${show(r.error)}`); }
  let undone = 0;
  while (store.canUndo() && undone < 500) { if (!store.undo()) throw new GateFail('canUndo true iken undo() false döndü'); undone++; }
  ok(undone === 100, `130 eylem sonrası geri alınabilir adım beklenen 100 / gelen ${undone}`);
  // en eski 100 adım: durum "not 29" (130-100 = 30. eylemden önceki) olmalı
  ok(store.getState().reviews['2026-W50'] === 'not 29', `sınıra dayanan en eski durum "not 29" olmalıydı, gelen ${show(store.getState().reviews['2026-W50'])}`);
});
