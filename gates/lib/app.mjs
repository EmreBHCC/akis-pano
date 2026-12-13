// Tarayıcı kapıları için ortak yardımcılar: uygulamayı açma, durum okuma/yazma, adım izleme.
import path from 'node:path';
import { launch, sleep } from './chrome.mjs';
import { ROOT } from './core.mjs';
import { GateFail, deepDiff, show } from './assert.mjs';

export const INDEX = path.join(ROOT, 'index.html');
export const NOW_QUERY = '?now=2026-12-14T12:00';
export const KEY = 'akis-pano:v1';

let appFailures = 0; // art arda açılamayan uygulama: sonraki kapılar kısa bekler

/** Tarayıcıyı açar, fn(browser) çalıştırır, her durumda kapatır. */
export async function withBrowser(fn) {
  const b = await launch();
  try { return await fn(b); } finally { await b.close(); }
}

/**
 * Uygulamayı açar ve kenar çubuğu çıkana dek bekler.
 * opts: {storage: {anahtar: metin}, hash, width, height, mobile, scheme, query, ready: seçici, timeout}
 */
export async function openApp(b, opts = {}) {
  const page = await b.newPage({ width: opts.width, height: opts.height, mobile: opts.mobile, scheme: opts.scheme });
  if (opts.storage) await page.seedStorage(opts.storage);
  const hash = opts.hash || '';
  try { await page.open(INDEX, (opts.query ?? NOW_QUERY) + hash); } catch (e) { throw new GateFail(`index.html açılamadı: ${e.message}`); }
  const ready = opts.ready || '[data-role="sidebar"]';
  const timeout = opts.timeout || (appFailures ? 3000 : 10000);
  try {
    await page.waitSel(ready, { timeout });
    appFailures = 0;
  } catch (e) {
    appFailures++;
    const why = page.errors.length ? ` (sayfa hatası: ${page.errors[0]})` : '';
    throw new GateFail(`${e.message}${why}`);
  }
  return page;
}

export const jq = (s) => JSON.stringify(s);

/** Uygulamanın store durumu (JSON kopya). */
export async function state(p) {
  return p.eval(`JSON.stringify(Akis.__test.store.getState())`).then((s) => JSON.parse(s));
}
/** Kalıcı depoyu hemen yazdırır ve ham localStorage değerini JSON olarak döner (yoksa null). */
export async function raw(p) {
  await p.eval(`(()=>{ const P = Akis.__test.persist; if (P && typeof P.flush === 'function') P.flush(); })()`).catch(() => {});
  await sleep(60);
  const t = await p.eval(`localStorage.getItem(${jq(KEY)})`);
  if (t === null) return null;
  try { return JSON.parse(t); } catch { throw new GateFail(`localStorage['${KEY}'] JSON değil`); }
}
export async function rawText(p) { return p.eval(`localStorage.getItem(${jq(KEY)})`); }

/** store.dispatch'i sayfada çalıştırır; sonuç {ok, ...} */
export async function dispatch(p, action) {
  const r = await p.eval(`JSON.stringify(Akis.__test.store.dispatch(${jq(action)}))`);
  return JSON.parse(r);
}
export async function mustDispatch(p, action) {
  const r = await dispatch(p, action);
  if (!r.ok) throw new GateFail(`dispatch ${action.type} başarısız: ${show(r.error)}`);
  return r;
}

export async function gotoHash(p, hash, readySel, timeout = 8000) {
  await p.eval(`location.hash = ${jq(hash)}`);
  await p.waitSel(readySel, { timeout, what: readySel });
}
export const boardUrl = (id, tab = '') => `#/pano/${id}${tab ? '/' + tab : ''}`;

/** Kart başına sütun/pano yardımcıları (durum nesnesi üzerinden) */
export function colIdByName(board, name) { const c = board.columns.find((x) => x.name === name); if (!c) throw new GateFail(`"${name}" sütunu yok (${board.columns.map((x) => x.name).join(', ')})`); return c.id; }
export const liveCards = (ws, boardId) => ws.cards.filter((c) => c.boardId === boardId && !c.archivedAt);

/** Adım izleyici: hata iletisi hangi adımda ve kaç adımın kaldığını söyler. */
export function steps(names) {
  let i = 0;
  return {
    async run(name, fn) {
      i++;
      try { return await fn(); } catch (e) {
        const left = names.slice(i);
        throw new GateFail(`adım ${i}/${names.length} "${name}" başarısız: ${String(e.message).split('\n')[0]}; kalan adım: ${left.length}${left.length ? ' (' + left.join(' → ') + ')' : ''}`);
      }
    },
    get done() { return i; },
  };
}

export function expectEq(actual, expected, label) {
  const d = deepDiff(actual, expected);
  if (d) throw new GateFail(`${label}: beklenen ${show(expected)} / gelen ${show(actual)}`);
}
export function check(cond, msg) { if (!cond) throw new GateFail(msg); }

/** Sayfada toast kodlarını okur */
export async function toastCodes(p) { return p.eval(`[...document.querySelectorAll('[data-role="toast"]')].map(e=>e.getAttribute('data-code'))`); }

/** sütun başlığındaki ya da yakınındaki WIP rozeti {text,count,limit,over} */
export async function wipBadge(p, columnId) {
  return p.eval(`(()=>{
    const h=document.querySelector('[data-role="column-head"][data-column-id=${jq(columnId)}]'); if(!h) return null;
    const b=h.querySelector('[data-role="wip"]')||(h.parentElement&&h.parentElement.querySelector('[data-role="wip"]'));
    if(!b) return null;
    return {text:b.textContent.trim(), count:b.getAttribute('data-count'), limit:b.getAttribute('data-limit'), over:b.getAttribute('data-over')};
  })()`);
}

/** Geçerli bir 400 kartlı (vb.) çalışma alanı kurar (B11). Tüm kartlar arşivsiz, bitenler son 10 gün içinde. */
export function bigWorkspace(nowTs, nCards = 400) {
  const D = (d, h = 9) => { const x = new Date(nowTs); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); return x.getTime(); };
  const cols = [
    { id: 'c_big_back', name: 'Birikim', type: 'backlog', wipLimit: null, policy: '' }, { id: 'c_big_ready', name: 'Sıradaki', type: 'queue', wipLimit: 3, policy: '' },
    { id: 'c_big_act', name: 'Yapılıyor', type: 'active', wipLimit: 2, policy: '' }, { id: 'c_big_done', name: 'Bitti', type: 'done', wipLimit: null, policy: '' },
  ];
  const cards = [];
  for (let i = 0; i < nCards; i++) {
    const r = i % 8; // 0-2 birikim, 3 hazır, 4 aktif, 5-7 bitti
    const created = D(30 - (i % 20));
    const hist = [{ col: 'c_big_back', at: created }];
    let col = 'c_big_back';
    if (r === 3) { col = 'c_big_ready'; hist.push({ col, at: created + 3600000 }); }
    if (r === 4) { col = 'c_big_act'; hist.push({ col, at: D(9 - (i % 5)) }); }
    if (r >= 5) { hist.push({ col: 'c_big_act', at: D(9 - (i % 4)) }); col = 'c_big_done'; hist.push({ col, at: D(5 - (i % 4), 15) }); }
    cards.push({ id: `k_big_${i}`, boardId: 'b_big', columnId: col, title: `Kart ${i}`, description: '', tags: i % 5 === 0 ? ['etiket'] : [], checklist: [], cls: 'standard', due: null, blocked: null, blocks: [], history: hist, createdAt: created, archivedAt: null });
  }
  return {
    schema: 1, createdAt: D(40), settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 }, reviews: {},
    boards: [{ id: 'b_big', name: 'Büyük pano', color: 'blue', strictWip: false, sample: false, archived: false, createdAt: D(40), columns: cols, removedColumns: [] }], cards,
  };
}
