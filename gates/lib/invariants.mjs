// SOZLESME §1 I1-I8'in bağımsız denetimi (js/core/model.js'e bağlı değil). Her ihlal "I3: ..." biçiminde bir satırdır.
const CLS = ['expedite', 'fixed', 'standard', 'intangible'];
const THEMES = ['system', 'light', 'dark'];
const TYPES = ['backlog', 'queue', 'active', 'done'];
const int1 = (v) => Number.isInteger(v) && v >= 1;

function validDay(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function invariantErrors(ws) {
  const errs = [];
  const e = (code, msg) => errs.push(`${code}: ${msg}`);
  if (!ws || typeof ws !== 'object' || Array.isArray(ws)) return ['kök: Workspace nesne değil'];
  const st = ws.settings;
  if (!st || typeof st !== 'object') e('I7', 'settings yok');
  else {
    if (!int1(st.personalWipLimit)) e('I7', `personalWipLimit geçersiz: ${st.personalWipLimit}`);
    if (!int1(st.doneVisibleDays)) e('I7', `doneVisibleDays geçersiz: ${st.doneVisibleDays}`);
    if (!THEMES.includes(st.theme)) e('I7', `theme geçersiz: ${st.theme}`);
  }
  if (!Array.isArray(ws.boards) || !Array.isArray(ws.cards)) { e('I2', 'boards/cards dizi değil'); return errs; }

  const boardIds = new Set();
  const colIds = new Set();
  const boardsById = new Map();
  for (const b of ws.boards) {
    if (boardIds.has(b.id)) e('I1', `pano kimliği yinelenmiş: ${b.id}`);
    boardIds.add(b.id);
    boardsById.set(b.id, b);
    const cols = Array.isArray(b.columns) ? b.columns : [];
    const removed = Array.isArray(b.removedColumns) ? b.removedColumns : [];
    for (const c of [...cols, ...removed]) {
      if (colIds.has(c.id)) e('I1', `sütun kimliği yinelenmiş: ${c.id}`);
      colIds.add(c.id);
    }
    if (!cols.some((c) => c.type === 'done')) e('I4', `${b.id}: done sütunu yok`);
    let rank = 0;
    for (const c of cols) {
      const r = c.type === 'backlog' ? 0 : c.type === 'done' ? 2 : 1;
      if (!TYPES.includes(c.type)) e('I4', `${c.id}: bilinmeyen tür ${c.type}`);
      if (r < rank) e('I4', `${b.id}: sütun türü sırası bozuk (${c.id} ${c.type})`);
      rank = Math.max(rank, r);
      if (c.wipLimit !== null && c.wipLimit !== undefined) {
        if (!int1(c.wipLimit)) e('I5', `${c.id}: wipLimit geçersiz ${c.wipLimit}`);
        if (c.type === 'backlog' || c.type === 'done') e('I5', `${c.id}: ${c.type} sütununda wipLimit var`);
      }
    }
  }
  const cardIds = new Set();
  for (const c of ws.cards) {
    if (cardIds.has(c.id)) e('I1', `kart kimliği yinelenmiş: ${c.id}`);
    cardIds.add(c.id);
    const b = boardsById.get(c.boardId);
    if (!b) { e('I2', `${c.id}: boardId yok (${c.boardId})`); continue; }
    const cols = (b.columns || []).map((x) => x.id);
    const removed = (b.removedColumns || []).map((x) => x.id);
    if (!cols.includes(c.columnId)) e('I2', `${c.id}: columnId panonun sütunu değil (${c.columnId})`);
    const h = c.history;
    if (!Array.isArray(h) || h.length === 0) e('I3', `${c.id}: history boş`);
    else {
      if (h[0].at !== c.createdAt) e('I3', `${c.id}: history[0].at != createdAt`);
      for (let i = 0; i < h.length; i++) {
        if (i > 0 && h[i].at < h[i - 1].at) e('I3', `${c.id}: history[${i}].at azalıyor`);
        if (i > 0 && h[i].col === h[i - 1].col) e('I3', `${c.id}: history[${i}] ardışık aynı sütun`);
        if (!cols.includes(h[i].col) && !removed.includes(h[i].col)) e('I3', `${c.id}: history[${i}].col bilinmiyor (${h[i].col})`);
      }
      if (h[h.length - 1].col !== c.columnId) e('I3', `${c.id}: son history girişi columnId değil`);
    }
    if (!CLS.includes(c.cls)) e('I6', `${c.id}: cls geçersiz (${c.cls})`);
    if (c.due !== null && !validDay(c.due)) e('I6', `${c.id}: due geçersiz (${c.due})`);
    if (typeof c.title !== 'string' || c.title.length === 0 || c.title !== c.title.trim()) e('I6', `${c.id}: title geçersiz`);
    if (c.blocked !== null && c.blocked !== undefined) {
      if (typeof c.blocked !== 'object' || typeof c.blocked.reason !== 'string' || typeof c.blocked.since !== 'number') e('I8', `${c.id}: blocked biçimi geçersiz`);
    }
    for (const [i, bl] of (c.blocks || []).entries()) if (!(bl.from <= bl.to)) e('I8', `${c.id}: blocks[${i}].from > to`);
  }
  return errs;
}
