// A12: validateWorkspace 200 bozuk girdide fırlatmaz ve I1-I8'in her ihlalini yakalar; migrate bilinmeyen şemayı reddeder.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { ok, show, GateFail } from '../lib/assert.mjs';
import { rng, pick, int } from '../lib/fuzz.mjs';
import { buildMain } from '../fixtures/akis-fixtures.mjs';
import { MUTATIONS } from '../fixtures/mutations.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));

test('A12: geçerli fikstür geçerli sayılır', () => {
  const Model = api('model', ['validateWorkspace']);
  const r = Model.validateWorkspace(buildMain());
  ok(r && r.ok === true, `geçerli fikstür reddedildi: ${show(r && r.errors)}`);
});

test('A12: I1-I8 ihlallerinin her biri yakalanır', () => {
  const Model = api('model', ['validateWorkspace']);
  const missed = [];
  for (const [code, name, mutate] of MUTATIONS) {
    const ws = clone(buildMain());
    mutate(ws);
    let r;
    try { r = Model.validateWorkspace(ws); } catch (e) { throw new GateFail(`${code} "${name}" için validateWorkspace fırlattı: ${e.message}`); }
    if (!r || r.ok !== false || !Array.isArray(r.errors) || !r.errors.length) missed.push(`${code} ${name}`);
  }
  ok(missed.length === 0, `kaçan ihlal (${missed.length}/${MUTATIONS.length}): ${missed.join('; ')}`);
});

test('A12: 200 bozuk girdide fırlatmaz', () => {
  const Model = api('model', ['validateWorkspace', 'migrate']);
  const r = rng(2026);
  const junk = [undefined, null, 0, 1, -1, NaN, '', 'x', true, [], {}, [1, 2], { schema: 1 }, { boards: [], cards: [] }, () => 1,
    { schema: 1, settings: null, boards: null, cards: null }, { schema: 1, settings: {}, boards: [null], cards: [null] },
    { schema: 1, settings: {}, boards: [{}], cards: [{}] }, { schema: 1, settings: {}, boards: [{ columns: 5 }], cards: [{ history: 3 }] }];
  const inputs = [...junk];
  // geçerli çalışma alanından rastgele alan silme/değiştirme
  const replacements = [null, undefined, 0, -5, 'x', [], {}, 1.5, NaN, true, [null], { a: 1 }];
  while (inputs.length < 200) {
    const ws = clone(buildMain());
    const muts = 1 + int(r, 3);
    for (let m = 0; m < muts; m++) {
      let node = ws;
      for (let depth = 0; depth < 1 + int(r, 4); depth++) {
        if (node === null || typeof node !== 'object') break;
        const keys = Object.keys(node);
        if (!keys.length) break;
        const k = pick(r, keys);
        if (depth === 0 || r() < 0.4 || typeof node[k] !== 'object' || node[k] === null) {
          if (r() < 0.3) delete node[k]; else node[k] = pick(r, replacements);
          break;
        }
        node = node[k];
      }
    }
    inputs.push(ws);
  }
  inputs.forEach((inp, i) => {
    for (const fn of ['validateWorkspace', 'migrate']) {
      let res;
      try { res = Model[fn](inp); } catch (e) { throw new GateFail(`${fn}(girdi #${i}) fırlattı: ${e.message}`); }
      ok(res && typeof res === 'object', `${fn}(girdi #${i}) nesne döndürmedi`);
      if (fn === 'validateWorkspace') ok(typeof res.ok === 'boolean' && Array.isArray(res.errors), `validateWorkspace(girdi #${i}) {ok, errors[]} döndürmedi: ${show(res)}`);
    }
  });
  for (let i = 0; i < junk.length; i++) {
    if (junk[i] && typeof junk[i] === 'object' && junk[i].schema === undefined) continue;
  }
  for (const bad of [undefined, null, 0, 'x', [], {}]) {
    const v = Model.validateWorkspace(bad);
    ok(v.ok === false && v.errors.length > 0, `validateWorkspace(${show(bad)}) reddetmeliydi, gelen ${show(v)}`);
  }
});

test('A12: migrate bilinmeyen/eksik şemayı reddeder, geçerli şemayı kabul eder', () => {
  const Model = api('model', ['migrate', 'validateWorkspace']);
  const base = clone(buildMain());
  for (const schema of [2, 99, undefined]) {
    const w = clone(base);
    if (schema === undefined) delete w.schema; else w.schema = schema;
    const r = Model.migrate(w);
    ok(r && r.ok === false && Array.isArray(r.errors) && r.errors.length > 0, `migrate(schema=${schema}) reddetmeliydi, gelen ${show(r)}`);
  }
  for (const bad of [null, 'x', 5, []]) {
    const r = Model.migrate(bad);
    ok(r && r.ok === false, `migrate(${show(bad)}) reddetmeliydi`);
  }
  const good = Model.migrate(clone(base));
  ok(good && good.ok === true && good.workspace, `migrate(geçerli) {ok:true, workspace} dönmeliydi, gelen ${show(good)}`);
  ok(Model.validateWorkspace(good.workspace).ok, 'migrate çıktısı geçerli olmalı');
});
