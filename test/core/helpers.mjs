// Test yardimcilari (test degil). Yerel saatle gun/saat kurar; TZ=Europe/Istanbul ile kosulur.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const req = (p) => { try { return require(p); } catch (e) { if (e.code === 'MODULE_NOT_FOUND') return null; throw e; } };
export const dates = req('../../js/core/dates.js');
export const model = req('../../js/core/model.js');
export const metrics = req('../../js/core/metrics.js');
export const forecast = req('../../js/core/forecast.js');
export const storeMod = req('../../js/core/store.js');

// Aralik 2026 icinde bir gun, saat (varsayilan 12:00)
export const T = (day, h = 12, mi = 0) => new Date(2026, 11, day, h, mi, 0, 0).getTime();
export const TT = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi, 0, 0).getTime();

export function clone(x) { return JSON.parse(JSON.stringify(x)); }

// Standart pano: bk(backlog) qu(queue, 3) ac(active, 2) rv(active) dn(done)
export function mkBoard(over) {
  return Object.assign({
    id: 'b1', name: 'Pano', color: 'blue', strictWip: false, sample: false, archived: false,
    createdAt: T(1),
    columns: [
      { id: 'bk', name: 'Birikim', type: 'backlog', wipLimit: null, policy: '' },
      { id: 'qu', name: 'Sirada', type: 'queue', wipLimit: 3, policy: '' },
      { id: 'ac', name: 'Yapiliyor', type: 'active', wipLimit: 2, policy: '' },
      { id: 'dn', name: 'Bitti', type: 'done', wipLimit: null, policy: '' }
    ],
    removedColumns: []
  }, over || {});
}

// hist: [[colId, ts], ...]; sonuncu sutun kartin sutunu olur.
export function mkCard(id, hist, over) {
  const h = hist.map(([col, at]) => ({ col, at }));
  return Object.assign({
    id, boardId: 'b1', columnId: h[h.length - 1].col, title: 'Kart ' + id, description: '',
    tags: [], checklist: [], cls: 'standard', due: null, blocked: null, blocks: [],
    history: h, createdAt: h[0].at, archivedAt: null
  }, over || {});
}

export function mkWs(boards, cards, over) {
  return Object.assign({
    schema: 1, createdAt: T(1),
    settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 },
    reviews: {}, boards, cards
  }, over || {});
}
