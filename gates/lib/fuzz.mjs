// Tohumlu rastgelelik ve rastgele eylem üretici (A1, A8, A16). Çekirdekten bağımsızdır.
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PALETTE = ['slate', 'red', 'amber', 'green', 'teal', 'blue', 'violet', 'pink'];
export const TYPES = ['backlog', 'queue', 'active', 'done'];
export const pick = (r, a) => a[Math.floor(r() * a.length)];
export const int = (r, n) => Math.floor(r() * n);

/** Duruma bakıp geçerli ya da sınırda (reddedilmesi beklenen) rastgele bir eylem üretir. */
export function randomAction(s, r) {
  const roll = r();
  if (!s.boards.length || roll < 0.025) {
    return { type: 'board/add', name: 'Pano ' + int(r, 100), template: pick(r, ['kisisel', 'yazilim', 'bos']), color: pick(r, PALETTE) };
  }
  const b = pick(r, s.boards);
  const col = pick(r, b.columns);
  const bc = s.cards.filter((c) => c.boardId === b.id);
  const card = bc.length ? pick(r, bc) : null;
  if (roll < 0.25 || !card) {
    return { type: 'card/add', boardId: b.id, columnId: col.id, title: 'Kart ' + int(r, 1000), cls: pick(r, ['expedite', 'fixed', 'standard', 'standard', 'intangible']), due: r() < 0.2 ? '2026-12-20' : undefined, force: r() < 0.6, index: r() < 0.3 ? int(r, 4) : undefined };
  }
  if (roll < 0.52) {
    const target = r() < 0.35 ? b.columns.find((c) => c.id === card.columnId) : pick(r, b.columns);
    return { type: 'card/move', cardId: card.id, toColumnId: target.id, toIndex: r() < 0.5 ? int(r, 4) : undefined, force: r() < 0.7 };
  }
  if (roll < 0.58) return { type: 'card/block', cardId: card.id, reason: 'neden ' + int(r, 9) };
  if (roll < 0.64) return { type: 'card/unblock', cardId: card.id };
  if (roll < 0.69) return { type: 'card/archive', cardId: card.id };
  if (roll < 0.74) return { type: 'card/restore', cardId: card.id };
  if (roll < 0.80) return { type: 'card/update', cardId: card.id, patch: pick(r, [{ title: 'Yeni ' + int(r, 99) }, { cls: pick(r, ['expedite', 'fixed', 'standard', 'intangible']) }, { due: '2026-12-31' }, { tags: ['x' + int(r, 5)] }, { due: null }]) };
  if (roll < 0.84) return { type: 'column/add', boardId: b.id, name: 'Sütun ' + int(r, 99), columnType: pick(r, TYPES), index: int(r, b.columns.length + 1), wipLimit: r() < 0.5 ? 1 + int(r, 3) : undefined };
  if (roll < 0.87) return { type: 'column/update', boardId: b.id, columnId: col.id, patch: pick(r, [{ name: 'Ad ' + int(r, 99) }, { type: pick(r, TYPES) }, { wipLimit: 1 + int(r, 4) }, { wipLimit: null }, { policy: 'p' }]) };
  if (roll < 0.90) return { type: 'column/move', boardId: b.id, columnId: col.id, toIndex: int(r, b.columns.length) };
  if (roll < 0.93) return { type: 'column/delete', boardId: b.id, columnId: col.id, moveCardsTo: r() < 0.8 ? pick(r, b.columns).id : undefined };
  if (roll < 0.945) return { type: 'card/delete', cardId: card.id };
  if (roll < 0.96) return { type: 'board/update', boardId: b.id, patch: { strictWip: r() < 0.5 } };
  if (roll < 0.975) return { type: 'settings/update', patch: { personalWipLimit: 1 + int(r, 6) } };
  if (roll < 0.985) return { type: 'review/set', weekKey: '2026-W' + (40 + int(r, 12)), text: 'not ' + int(r, 99) };
  return { type: 'card/block', cardId: card.id, reason: 'x' };
}

/** Saat ileri akan, kimlikleri belirgin üreten bir store kurar. */
export function makeStore(Store, Model, { seed = 1, historyLimit = 100, start } = {}) {
  const r = rng(seed);
  let clock = start ?? new Date(2026, 10, 1, 9, 0).getTime();
  let n = 0;
  const api = {
    clock: () => clock,
    tick: (h) => { clock += (h ?? (1 + Math.floor(r() * 40))) * 3600000; return clock; },
    r,
  };
  const store = Store.create(Model.createWorkspace(clock), { now: () => clock, idGen: (p) => p + (++n).toString(36) + 'z', historyLimit });
  return { store, ...api };
}
