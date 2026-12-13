// A7: personalWip arşivli/birikim/bitti/arşivli pano dışlar; PERSONAL_WIP_EXCEEDED ve EXPEDITE_EXCEEDED uyarıları doğru anda.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { eq, ok, show } from '../lib/assert.mjs';
import { makeStore } from '../lib/fuzz.mjs';
import { buildMain } from '../fixtures/akis-fixtures.mjs';

test('A7: personalWip/boardWip fikstürde dışlamaları uygular', () => {
  const M = api('metrics', ['personalWip', 'boardWip']);
  const ws = buildMain();
  // b_1: K4, K11, K12 (K13 arşivli, K6 birikim, bitenler dışarıda) = 3; b_2: M2, M3, M4, M6 = 4 (M5 arşivli birikim, M1 bitti); b_3 arşivli pano: N1 sayılmaz.
  eq(M.boardWip(ws, 'b_1'), 3, 'boardWip(b_1)');
  eq(M.boardWip(ws, 'b_2'), 4, 'boardWip(b_2)');
  eq(M.boardWip(ws, 'b_3'), 1, 'boardWip(b_3) (panonun kendi sayımı)');
  eq(M.personalWip(ws), 7, 'personalWip (arşivli pano b_3 dışarıda)');
});

function setup(limit = 2) {
  const Store = api('store', ['create']);
  const Model = api('model', ['createWorkspace']);
  const S = makeStore(Store, Model, { seed: 3 });
  const d = (a) => { S.tick(1); return S.store.dispatch(a); };
  const b = d({ type: 'board/add', name: 'P', template: 'kisisel', color: 'blue' });
  ok(b.ok, `board/add başarısız: ${show(b.error)}`);
  const s = d({ type: 'settings/update', patch: { personalWipLimit: limit } });
  ok(s.ok, `settings/update başarısız: ${show(s.error)}`);
  const bd = S.store.getState().boards[0];
  const col = (type) => bd.columns.find((c) => c.type === type).id;
  return { ...S, d, boardId: b.id, back: col('backlog'), queue: col('queue'), act: col('active'), done: col('done') };
}
const find = (r, code) => (r.warnings || []).find((w) => w.code === code);

test('A7: PERSONAL_WIP_EXCEEDED yalnız WIP\'e girişte ve limit aşılınca', () => {
  const x = setup(2);
  const add = (columnId, title) => x.d({ type: 'card/add', boardId: x.boardId, columnId, title });
  const b1 = add(x.back, 'birikim'); ok(b1.ok && !find(b1, 'PERSONAL_WIP_EXCEEDED'), 'birikime ekleme uyarı vermemeli');
  const m1 = x.d({ type: 'card/move', cardId: b1.id, toColumnId: x.act });
  ok(m1.ok && !find(m1, 'PERSONAL_WIP_EXCEEDED'), `1. WIP kart (limit 2): uyarı yok, gelen ${show(m1.warnings)}`);
  const a2 = add(x.act, 'ikinci');
  ok(a2.ok && !find(a2, 'PERSONAL_WIP_EXCEEDED'), `2. WIP kart: uyarı yok (limit 2'ye eşit), gelen ${show(a2.warnings)}`);
  const a3 = add(x.queue, 'üçüncü');
  const w = find(a3, 'PERSONAL_WIP_EXCEEDED');
  ok(w, `3. WIP kart PERSONAL_WIP_EXCEEDED vermeliydi, gelen ${show(a3.warnings)}`);
  eq({ count: w.count, limit: w.limit }, { count: 3, limit: 2 }, 'PERSONAL_WIP_EXCEEDED içeriği');
  // WIP'ten WIP'e taşıma: önceden de WIP idi → kişisel uyarı yok
  const mv = x.d({ type: 'card/move', cardId: a3.id, toColumnId: x.act });
  ok(mv.ok && !find(mv, 'PERSONAL_WIP_EXCEEDED'), `WIP→WIP taşıma kişisel uyarı vermemeli, gelen ${show(mv.warnings)}`);
  // bitene taşıma uyarı vermez
  const dn = x.d({ type: 'card/move', cardId: a3.id, toColumnId: x.done });
  ok(dn.ok && !find(dn, 'PERSONAL_WIP_EXCEEDED'), 'bitene taşıma uyarı vermemeli');
  // arşivli WIP kartı geri getirmek: yeniden WIP olur → uyarı
  const ar = x.d({ type: 'card/archive', cardId: b1.id }); // WIP: yalnız a2 (1)
  ok(ar.ok, 'archive başarısız');
  const a4 = add(x.act, 'dördüncü'); // WIP 2 → limite eşit, uyarı yok (arşivli kart sayılmaz)
  ok(a4.ok && !find(a4, 'PERSONAL_WIP_EXCEEDED'), `arşivli kart WIP'e sayılmamalı; uyarı beklenmiyordu, gelen ${show(a4.warnings)}`);
  const a5 = add(x.queue, 'beşinci'); // WIP 3 > 2
  ok(a5.ok && find(a5, 'PERSONAL_WIP_EXCEEDED'), `3. WIP kartta uyarı beklenir, gelen ${show(a5.warnings)}`);
  const rs = x.d({ type: 'card/restore', cardId: b1.id });
  ok(rs.ok && find(rs, 'PERSONAL_WIP_EXCEEDED'), `restore ile WIP sayısı limiti aşınca uyarı beklenir, gelen ${show(rs)}`);
});

test('A7: EXPEDITE_EXCEEDED ikinci acil WIP kartta', () => {
  const x = setup(50);
  const add = (columnId, title, cls) => x.d({ type: 'card/add', boardId: x.boardId, columnId, title, cls });
  const e1 = add(x.act, 'acil 1', 'expedite');
  ok(e1.ok && !find(e1, 'EXPEDITE_EXCEEDED'), `ilk acil WIP kart uyarı vermemeli, gelen ${show(e1.warnings)}`);
  const eb = add(x.back, 'acil birikimde', 'expedite');
  ok(eb.ok && !find(eb, 'EXPEDITE_EXCEEDED'), 'birikimdeki acil kart WIP değil: uyarı yok');
  const e2 = add(x.queue, 'acil 2', 'expedite');
  const w = find(e2, 'EXPEDITE_EXCEEDED');
  ok(w, `ikinci acil WIP kart EXPEDITE_EXCEEDED vermeliydi, gelen ${show(e2.warnings)}`);
  eq({ count: w.count, limit: w.limit }, { count: 2, limit: 1 }, 'EXPEDITE_EXCEEDED içeriği');
  // standart WIP kartı acile çevirmek (card/update) denetlenir
  const s = add(x.act, 'standart', 'standard');
  ok(s.ok, `standart kart ekleme başarısız: ${show(s.error)}`); // (uyarının tekrarlanıp tekrarlanmadığı sözleşmede belirsiz: denetlenmez)
  const up = x.d({ type: 'card/update', cardId: s.id, patch: { cls: 'expedite' } });
  ok(up.ok && find(up, 'EXPEDITE_EXCEEDED'), `cls acile dönünce denetim bekleniyordu, gelen ${show(up)}`);
  eq(find(up, 'EXPEDITE_EXCEEDED').count, 3, 'acil WIP sayısı');
  // birikimdeki acil kartı WIP'e taşımak da denetlenir
  const mv = x.d({ type: 'card/move', cardId: eb.id, toColumnId: x.act });
  ok(mv.ok && find(mv, 'EXPEDITE_EXCEEDED'), `birikimdeki acil kart WIP'e girince uyarı beklenir, gelen ${show(mv.warnings)}`);
});
