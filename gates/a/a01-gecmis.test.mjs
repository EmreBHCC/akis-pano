// A1: rastgele 300 eylemden sonra her kart I3'ü sağlar; aynı sütunda sıra değişimi history'ye giriş eklemez.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { GateFail, ok } from '../lib/assert.mjs';
import { randomAction, makeStore } from '../lib/fuzz.mjs';
import { invariantErrors } from '../lib/invariants.mjs';

function i3Problems(s, boards) {
  const out = [];
  for (const c of s.cards) {
    const b = s.boards.find((x) => x.id === c.boardId);
    const known = new Set([...(b ? b.columns : []), ...(b ? b.removedColumns || [] : [])].map((x) => x.id));
    const h = c.history;
    if (!Array.isArray(h) || !h.length) { out.push(`${c.id}: history boş`); continue; }
    if (h[0].at !== c.createdAt) out.push(`${c.id}: history[0].at != createdAt`);
    for (let i = 1; i < h.length; i++) {
      if (h[i].at < h[i - 1].at) out.push(`${c.id}: at azalıyor (#${i})`);
      if (h[i].col === h[i - 1].col) out.push(`${c.id}: ardışık aynı sütun (#${i})`);
    }
    if (h[h.length - 1].col !== c.columnId) out.push(`${c.id}: son giriş columnId değil`);
    for (const e of h) if (!known.has(e.col)) out.push(`${c.id}: bilinmeyen sütun ${e.col}`);
  }
  return out;
}

for (const seed of [11, 202, 3003]) {
  test(`A1: 300 rastgele eylem, tohum ${seed}`, () => {
    const Store = api('store', ['create']);
    const Model = api('model', ['createWorkspace']);
    const S = makeStore(Store, Model, { seed });
    const { store, r } = S;
    let sameColumnMoves = 0, crossMoves = 0, okCount = 0;
    for (let i = 0; i < 300; i++) {
      S.tick();
      const before = store.getState();
      const a = randomAction(before, r);
      let res;
      try { res = store.dispatch(a); } catch (e) { throw new GateFail(`eylem #${i} fırlattı (${a.type}): ${e.message}`); }
      if (!res || typeof res.ok !== 'boolean') throw new GateFail(`eylem #${i} (${a.type}) geçersiz sonuç döndürdü`);
      if (!res.ok) continue;
      okCount++;
      if (a.type === 'card/move') {
        const prev = before.cards.find((c) => c.id === a.cardId);
        const now = store.getState().cards.find((c) => c.id === a.cardId);
        if (prev && now && prev.columnId === a.toColumnId) {
          sameColumnMoves++;
          ok(now.history.length === prev.history.length, `${a.cardId}: aynı sütunda sıra değişimi history'ye giriş ekledi (${prev.history.length} → ${now.history.length})`);
        } else if (prev && now && prev.columnId !== now.columnId) {
          crossMoves++;
          ok(now.history.length === prev.history.length + 1, `${a.cardId}: sütun değişimi tam bir giriş eklemeliydi (${prev.history.length} → ${now.history.length})`);
          const last = now.history[now.history.length - 1];
          ok(last.col === now.columnId && last.at === S.clock(), `${a.cardId}: son giriş {col: ${now.columnId}, at: ${S.clock()}} olmalıydı, gelen ${JSON.stringify(last)}`);
        }
      }
    }
    const s = store.getState();
    const bad = i3Problems(s);
    ok(bad.length === 0, `I3 ihlali: ${bad.slice(0, 4).join('; ')}${bad.length > 4 ? ` (+${bad.length - 4})` : ''}`);
    const inv = invariantErrors(s);
    ok(inv.length === 0, `değişmez ihlali: ${inv.slice(0, 3).join('; ')}`);
    ok(okCount >= 100, `rastgele eylemlerin yalnız ${okCount}/300'ü başarılı oldu; test anlamlı değil`);
    ok(sameColumnMoves >= 3 && crossMoves >= 10, `yeterli taşıma üretilemedi (aynı sütun ${sameColumnMoves}, sütun değiştiren ${crossMoves})`);
  });
}

test('A1: aynı sütunda sıra değiştirme history uzunluğunu değiştirmez (doğrudan)', () => {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  const { store, tick } = makeStore(Store, Model, { seed: 5 });
  const b = store.dispatch({ type: 'board/add', name: 'T', template: 'kisisel', color: 'blue' });
  ok(b.ok, `board/add başarısız: ${JSON.stringify(b.error)}`);
  const col = store.getState().boards[0].columns[0].id;
  const ids = ['a', 'b', 'c'].map((x) => { tick(); const r = store.dispatch({ type: 'card/add', boardId: b.id, columnId: col, title: x }); ok(r.ok, `card/add başarısız: ${JSON.stringify(r.error)}`); return r.id; });
  tick();
  const r = store.dispatch({ type: 'card/move', cardId: ids[0], toColumnId: col, toIndex: 2 });
  ok(r.ok, `aynı sütun card/move başarısız: ${JSON.stringify(r.error)}`);
  const s = store.getState();
  const order = s.cards.filter((c) => c.columnId === col).map((c) => c.id);
  ok(order.join() === [ids[1], ids[2], ids[0]].join(), `sıra beklenen ${[ids[1], ids[2], ids[0]]} / gelen ${order}`);
  ok(s.cards.find((c) => c.id === ids[0]).history.length === 1, 'sıra değişimi history girişi ekledi');
});
