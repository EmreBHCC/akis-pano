import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const persistMod = require('../../js/persist/storage.js');

const KEY = 'akis-pano:v1';
const NOW = new Date(2026, 11, 14, 12, 0, 0).getTime();

function fakeStorage() {
  const m = new Map();
  const s = {
    failWith: null,
    writes: 0,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      if (s.failWith) throw s.failWith;
      s.writes++;
      m.set(k, String(v));
    },
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
    _m: m,
  };
  return s;
}

function fakeTimers() {
  const t = { queue: [], nextId: 1 };
  t.setTimeout = (fn, ms) => { const id = t.nextId++; t.queue.push({ id, fn, ms }); return id; };
  t.clearTimeout = (id) => { t.queue = t.queue.filter((x) => x.id !== id); };
  t.runAll = () => { const q = t.queue; t.queue = []; q.forEach((x) => x.fn()); };
  return t;
}

function fakeWindow() {
  const l = {};
  return {
    addEventListener(type, fn) { (l[type] = l[type] || []).push(fn); },
    removeEventListener(type, fn) { l[type] = (l[type] || []).filter((f) => f !== fn); },
    dispatch(type, ev) { (l[type] || []).slice().forEach((f) => f(ev)); },
    count: (type) => (l[type] || []).length,
  };
}

// Gorev 1'den bagimsiz sahte model: yalniz schema:1 kabul eder.
const fakeModel = {
  migrate(obj) {
    if (obj && typeof obj === 'object' && obj.schema === 1) return { ok: true, workspace: obj };
    return { ok: false, errors: ['schema desteklenmiyor'] };
  },
  validateWorkspace: () => ({ ok: true, errors: [] }),
};

function ws(extra) {
  return Object.assign({ schema: 1, createdAt: 1, settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 }, reviews: {}, boards: [], cards: [] }, extra);
}

function setup(extraEnv) {
  const storage = fakeStorage();
  const timers = fakeTimers();
  const win = fakeWindow();
  const p = persistMod.create(Object.assign({
    storage, window: win, model: fakeModel, now: () => NOW,
    setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
  }, extraEnv));
  return { storage, timers, win, p };
}

test('load: bos depo -> empty', () => {
  const { p } = setup();
  assert.deepEqual(p.load(), { status: 'empty' });
});

test('load: gecerli veri -> ok ve workspace', () => {
  const { p, storage } = setup();
  storage.setItem(KEY, JSON.stringify(ws({ createdAt: 99 })));
  const r = p.load();
  assert.equal(r.status, 'ok');
  assert.equal(r.workspace.createdAt, 99);
});

test('load: bozuk JSON -> corrupt, ham veri aynen yedeklenir, firlatmaz', () => {
  const { p, storage } = setup();
  const raw = '{"schema":1, bozuk';
  storage.setItem(KEY, raw);
  const r = p.load();
  assert.equal(r.status, 'corrupt');
  assert.equal(r.raw, raw);
  assert.ok(Array.isArray(r.errors) && r.errors.length > 0);
  assert.equal(storage.getItem('akis-pano:bozuk:' + NOW), raw);
  assert.equal(storage.getItem(KEY), raw, 'asil anahtar silinmez');
});

test('load: gecerli JSON ama migrate reddeder -> corrupt + yedek', () => {
  const { p, storage } = setup();
  const raw = JSON.stringify({ schema: 99, x: 'ğüşiöç' });
  storage.setItem(KEY, raw);
  const r = p.load();
  assert.equal(r.status, 'corrupt');
  assert.equal(r.raw, raw);
  assert.deepEqual(r.errors, ['schema desteklenmiyor']);
  assert.equal(storage.getItem('akis-pano:bozuk:' + NOW), raw);
});

test('load: depo okuma hatasi firlatmaz', () => {
  const { p, storage } = setup();
  storage.getItem = () => { throw new Error('erisim yok'); };
  const r = p.load();
  assert.ok(r.status === 'empty' || r.status === 'corrupt');
});

test('load: yedek yazimi kotada basarisiz olsa da firlatmaz', () => {
  const { p, storage } = setup();
  storage.setItem(KEY, 'çöp');
  storage.failWith = Object.assign(new Error('dolu'), { name: 'QuotaExceededError' });
  const r = p.load();
  assert.equal(r.status, 'corrupt');
  assert.equal(r.raw, 'çöp');
});

test('save: 300 ms toplu yazar, son durum yazilir', () => {
  const { p, storage, timers } = setup();
  p.save(ws({ createdAt: 1 }));
  p.save(ws({ createdAt: 2 }));
  p.save(ws({ createdAt: 3 }));
  assert.equal(storage.writes, 0, 'hemen yazmaz');
  assert.equal(timers.queue.length, 1, 'tek zamanlayici');
  assert.equal(timers.queue[0].ms, 300);
  timers.runAll();
  assert.equal(storage.writes, 1);
  assert.equal(JSON.parse(storage.getItem(KEY)).createdAt, 3);
});

test('flush: hemen yazar, zamanlayiciyi iptal eder, bekleyen yoksa yazmaz', () => {
  const { p, storage, timers } = setup();
  p.flush();
  assert.equal(storage.writes, 0);
  p.save(ws({ createdAt: 7 }));
  p.flush();
  assert.equal(storage.writes, 1);
  assert.equal(timers.queue.length, 0);
  assert.equal(JSON.parse(storage.getItem(KEY)).createdAt, 7);
  p.flush();
  assert.equal(storage.writes, 1, 'ikinci flush bos');
});

test('kota hatasi: firlatmaz, onError("quota") cagrilir, sonraki flush yeniden dener', () => {
  const { p, storage, timers } = setup();
  const errs = [];
  const off = p.onError((c) => errs.push(c));
  storage.failWith = Object.assign(new Error('dolu'), { name: 'QuotaExceededError', code: 22 });
  p.save(ws({ createdAt: 5 }));
  assert.doesNotThrow(() => timers.runAll());
  assert.doesNotThrow(() => p.flush());
  assert.ok(errs.length >= 1);
  assert.ok(errs.every((c) => c === 'quota'));
  storage.failWith = null;
  p.flush();
  assert.equal(JSON.parse(storage.getItem(KEY)).createdAt, 5, 'degisiklik kaybolmadi');
  off();
  storage.failWith = Object.assign(new Error('dolu'), { name: 'QuotaExceededError' });
  p.save(ws());
  const n = errs.length;
  p.flush();
  assert.equal(errs.length, n, 'abonelik iptal edildi');
});

test('onError: bir dinleyici firlatsa digerleri calisir', () => {
  const { p, storage } = setup();
  let got = 0;
  p.onError(() => { throw new Error('kotu dinleyici'); });
  p.onError(() => { got++; });
  storage.failWith = Object.assign(new Error('dolu'), { name: 'QuotaExceededError' });
  p.save(ws());
  assert.doesNotThrow(() => p.flush());
  assert.equal(got, 1);
});

test('sayfa kapanirken (pagehide) bekleyen yazim flush edilir', () => {
  const { p, storage, win } = setup();
  p.save(ws({ createdAt: 11 }));
  win.dispatch('pagehide', {});
  assert.equal(JSON.parse(storage.getItem(KEY)).createdAt, 11);
});

test('exportText: girintili JSON, gidis-donus esit', () => {
  const { p } = setup();
  const w = ws({ createdAt: 42 });
  const t = p.exportText(w);
  assert.match(t, /\n  "schema": 1/);
  assert.deepEqual(JSON.parse(t), w);
});

test('download: akis-yedek-YYYY-MM-DD.json adiyla indirir', () => {
  const clicks = [];
  const doc = {
    body: { appendChild() {}, removeChild() {} },
    createElement: () => ({ click() { clicks.push(this); }, remove() {} }),
  };
  const urls = { created: [], revoked: [] };
  const { p } = setup({
    document: doc,
    Blob: class { constructor(parts, o) { this.parts = parts; this.type = o && o.type; } },
    URL: { createObjectURL: (b) => { urls.created.push(b); return 'blob:x'; }, revokeObjectURL: (u) => urls.revoked.push(u) },
  });
  const name = p.download(ws());
  assert.equal(name, 'akis-yedek-2026-12-14.json');
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0].download, 'akis-yedek-2026-12-14.json');
  assert.equal(urls.created.length, 1);
  assert.equal(urls.created[0].type, 'application/json');
});

test('readFile: gecerli dosya -> {ok, workspace}', async () => {
  const { p } = setup();
  const r = await p.readFile({ text: async () => JSON.stringify(ws({ createdAt: 8 })) });
  assert.equal(r.ok, true);
  assert.equal(r.workspace.createdAt, 8);
});

test('readFile: bozuk JSON, bilinmeyen sema, okuma hatasi -> {ok:false, errors}, reddetmez', async () => {
  const { p } = setup();
  const a = await p.readFile({ text: async () => '{bozuk' });
  assert.equal(a.ok, false);
  assert.ok(a.errors.length > 0);
  const b = await p.readFile({ text: async () => JSON.stringify({ schema: 5 }) });
  assert.equal(b.ok, false);
  assert.deepEqual(b.errors, ['schema desteklenmiyor']);
  const c = await p.readFile({ text: async () => { throw new Error('okunamadi'); } });
  assert.equal(c.ok, false);
  const d = await p.readFile(null);
  assert.equal(d.ok, false);
});

test('onExternalChange: baska sekme yazimi workspace olarak bildirilir', () => {
  const { p, win, storage } = setup();
  const got = [];
  const off = p.onExternalChange((w) => got.push(w));
  win.dispatch('storage', { key: KEY, newValue: JSON.stringify(ws({ createdAt: 21 })), storageArea: storage });
  assert.equal(got.length, 1);
  assert.equal(got[0].createdAt, 21);
  win.dispatch('storage', { key: 'baska-anahtar', newValue: 'x', storageArea: storage });
  assert.equal(got.length, 1, 'baska anahtar yok sayilir');
  win.dispatch('storage', { key: KEY, newValue: null, storageArea: storage });
  assert.equal(got[1], null, 'silinme null');
  win.dispatch('storage', { key: KEY, newValue: '{bozuk', storageArea: storage });
  assert.equal(got[2], null, 'okunamayan null');
  off();
  win.dispatch('storage', { key: KEY, newValue: JSON.stringify(ws()), storageArea: storage });
  assert.equal(got.length, 3, 'abonelik iptal');
});

test('varsayilan ornek: window/localStorage yokken load firlatmaz', () => {
  assert.equal(typeof persistMod.load, 'function');
  for (const f of ['save', 'flush', 'exportText', 'download', 'readFile', 'onExternalChange', 'onError']) {
    assert.equal(typeof persistMod[f], 'function', f);
  }
  assert.doesNotThrow(() => persistMod.load());
});

test('gercek model.js ile: bos depo ve bozuk veri (model yoksa anlasilir FAIL)', () => {
  let model;
  try {
    model = require('../../js/core/model.js');
  } catch (e) {
    assert.fail('js/core/model.js yuklenemedi (Gorev 1 bitince yeniden kosun): ' + e.message);
  }
  const storage = fakeStorage();
  const p = persistMod.create({ storage, window: fakeWindow(), model, now: () => NOW });
  assert.equal(p.load().status, 'empty');
  const w = model.createWorkspace(NOW);
  storage.setItem(KEY, JSON.stringify(w));
  assert.equal(p.load().status, 'ok');
  storage.setItem(KEY, JSON.stringify({ schema: 1, boards: 'x' }));
  assert.equal(p.load().status, 'corrupt');
});
