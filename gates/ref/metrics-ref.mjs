// BAĞIMSIZ REFERANS HESAP. SOZLESME §2-§4 tanımlarından yazıldı; js/core'u ASLA içe aktarmaz.
// "Ekranda gösterilen her sayı doğru" sözünün karşılaştırma tarafıdır (C kapıları). Girdi ham Workspace JSON'udur.
// Gün hesapları yerel saatledir (Date yerel getter/setter'ları).
const DAY = 86400000;

// ---- §2 tarihler ----
export function dayIndex(ts) { const d = new Date(ts); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY; }
export function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function endOfDay(ts) { const d = new Date(ts); d.setHours(23, 59, 59, 999); return d.getTime(); }
export function addDays(ts, n) { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); }
export function parseDay(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); }
export function toDayString(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function weekStart(ts) { const d = new Date(startOfDay(ts)); return addDays(d.getTime(), -((d.getDay() + 6) % 7)); }
export function isoWeekKey(ts) {
  // ISO 8601: haftanın perşembesinin bulunduğu yıl hafta yılıdır.
  const mon = weekStart(ts);
  const thu = new Date(addDays(mon, 3));
  const year = thu.getFullYear();
  const jan1 = new Date(year, 0, 1).getTime();
  const week = Math.floor((dayIndex(thu.getTime()) - dayIndex(jan1)) / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}
/** "2026-W50" → o haftanın pazartesi yerel 00:00'ı (4 Ocak her zaman 1. haftadadır). */
export function weekKeyStart(key) {
  const [y, w] = key.split('-W').map(Number);
  return addDays(weekStart(new Date(y, 0, 4).getTime()), 7 * (w - 1));
}

// ---- §3 ölçümler ----
const boardOf = (ws, id) => ws.boards.find((b) => b.id === id);
export function columnType(board, colId) {
  const c = board.columns.find((x) => x.id === colId) || (board.removedColumns || []).find((x) => x.id === colId);
  return c ? c.type : null;
}
const liveBoards = (ws) => ws.boards.filter((b) => !b.archived);
const cardsOf = (ws, board) => ws.cards.filter((c) => c.boardId === board.id);
const boardsFor = (ws, boardId) => (boardId === null ? liveBoards(ws) : [boardOf(ws, boardId)].filter(Boolean));

export function startedAt(card, board) {
  const h = card.history;
  let L = -1;
  h.forEach((e, i) => { if (columnType(board, e.col) === 'backlog') L = i; });
  if (L === -1) return h[0].at;
  if (L === h.length - 1) return null;
  return h[L + 1].at;
}
export function doneAt(card, board) {
  if (columnType(board, card.columnId) !== 'done') return null;
  const h = card.history;
  for (let i = h.length - 1; i >= 0; i--) {
    if (columnType(board, h[i].col) === 'done' && (i === 0 || columnType(board, h[i - 1].col) !== 'done')) return h[i].at;
  }
  return null;
}
export function cycleDays(card, board) {
  const s = startedAt(card, board), d = doneAt(card, board);
  return s === null || d === null ? null : dayIndex(d) - dayIndex(s) + 1;
}
export function isWip(card, board) {
  const t = columnType(board, card.columnId);
  return card.archivedAt == null && (t === 'queue' || t === 'active');
}
export function ageDays(card, board, now) {
  if (!isWip(card, board)) return null;
  const s = startedAt(card, board);
  return s === null ? null : dayIndex(now) - dayIndex(s) + 1;
}
export function columnDays(card, now) { return dayIndex(now) - dayIndex(card.history[card.history.length - 1].at) + 1; }
export function boardWip(ws, boardId) {
  const b = boardOf(ws, boardId);
  return b ? cardsOf(ws, b).filter((c) => isWip(c, b)).length : 0;
}
export function personalWip(ws) { return liveBoards(ws).reduce((n, b) => n + boardWip(ws, b.id), 0); }
// İlerleme: sayılan = arşivlenmemiş kartlar + şu an Bitti'de olan arşivli kartlar (vazgeçilip arşivlenen sayılmaz).
export function boardProgress(ws, boardId) {
  const b = boardOf(ws, boardId);
  if (!b) return { done: 0, total: 0, pct: null };
  const isDone = (c) => columnType(b, c.columnId) === 'done';
  const counted = cardsOf(ws, b).filter((c) => !c.archivedAt || isDone(c));
  const done = counted.filter(isDone).length;
  return { done, total: counted.length, pct: counted.length ? Math.round((done * 100) / counted.length) : null };
}
export function percentile(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  let idx = Math.ceil((p / 100) * s.length) - 1;
  idx = Math.min(s.length - 1, Math.max(0, idx));
  return s[idx];
}
export function cycleStats(ws, boardId, now, days = 90) {
  const lo = startOfDay(addDays(now, -(days - 1))), hi = endOfDay(now);
  const items = [];
  for (const b of boardsFor(ws, boardId)) {
    for (const c of cardsOf(ws, b)) {
      const d = doneAt(c, b);
      if (d !== null && d >= lo && d <= hi) items.push({ cardId: c.id, boardId: b.id, doneAt: d, days: cycleDays(c, b) });
    }
  }
  const vals = items.map((i) => i.days);
  return { n: items.length, p50: percentile(vals, 50), p85: percentile(vals, 85), p95: percentile(vals, 95), items };
}
function doneCards(ws, boardId) {
  const out = [];
  for (const b of boardsFor(ws, boardId)) for (const c of cardsOf(ws, b)) { const d = doneAt(c, b); if (d !== null) out.push({ c, b, d }); }
  return out;
}
export function throughputByWeek(ws, boardId, now, weeks = 12) {
  const done = doneCards(ws, boardId);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(weekStart(now), -7 * i);
    const key = isoWeekKey(start);
    out.push({ weekKey: key, start, count: done.filter((x) => isoWeekKey(x.d) === key).length });
  }
  return out;
}
export function dailyThroughput(ws, boardId, now, days = 30) {
  const done = doneCards(ws, boardId);
  const out = [];
  for (let k = 0; k < days; k++) {
    const di = dayIndex(addDays(now, -(days - 1 - k)));
    out.push(done.filter((x) => dayIndex(x.d) === di).length);
  }
  return out;
}
export function cfd(ws, boardId, now, days = 30) {
  const b = boardOf(ws, boardId);
  const dayStarts = [];
  for (let k = 0; k < days; k++) dayStarts.push(startOfDay(addDays(now, -(days - 1 - k))));
  const columns = b.columns.map((c) => ({ id: c.id, name: c.name, type: c.type }));
  const counts = {};
  for (const c of columns) counts[c.id] = dayStarts.map(() => 0);
  dayStarts.forEach((d, k) => {
    const end = endOfDay(d);
    for (const c of cardsOf(ws, b)) {
      if (c.createdAt > end) continue;
      let col = null;
      for (const e of c.history) if (e.at <= end) col = e.col;
      if (col !== null && counts[col]) counts[col][k]++;
    }
  });
  return { days: dayStarts, columns, counts };
}
export function flowEfficiency(ws, boardId, now, days = 90) {
  const lo = startOfDay(addDays(now, -(days - 1))), hi = endOfDay(now);
  let active = 0, total = 0, n = 0;
  for (const b of boardsFor(ws, boardId)) {
    for (const c of cardsOf(ws, b)) {
      const e = doneAt(c, b);
      if (e === null || e < lo || e > hi) continue;
      const s = startedAt(c, b);
      n++;
      total += e - s;
      const blocks = [...(c.blocks || []).map((x) => [x.from, x.to])];
      if (c.blocked) blocks.push([c.blocked.since, e]);
      c.history.forEach((h, k) => {
        if (columnType(b, h.col) !== 'active') return;
        const a = Math.max(h.at, s);
        const z = Math.min(k + 1 < c.history.length ? c.history[k + 1].at : e, e);
        if (z <= a) return;
        let dur = z - a;
        for (const [f, t] of blocks) dur -= Math.max(0, Math.min(z, t) - Math.max(a, f));
        active += dur;
      });
    }
  }
  return { ratio: total === 0 ? null : active / total, n };
}
export function ageLevel(age, stats) {
  const late = stats.n >= 5 ? stats.p85 : 14;
  const warn = stats.n >= 5 ? stats.p50 : 7;
  return age >= late ? 'late' : age >= warn ? 'warn' : 'ok';
}
export function dueRisk(card, board, now, stats) {
  if (!card.due || columnType(board, card.columnId) === 'done') return null;
  const daysLeft = dayIndex(parseDay(card.due)) - dayIndex(now);
  if (daysLeft < 0) return 'overdue';
  const expected = stats.n >= 5 ? stats.p85 : 7;
  const s = startedAt(card, board);
  const age = ageDays(card, board, now) ?? 0; // WIP değilse ageDays null; aritmetikte 0 sayılır
  const remaining = s ? Math.max(1, expected - age) : expected;
  return daysLeft < remaining ? 'risk' : 'ok';
}
export function attention(ws, now) {
  const out = [];
  const pw = personalWip(ws);
  if (pw > ws.settings.personalWipLimit) out.push({ kind: 'personal-wip', value: pw, limit: ws.settings.personalWipLimit });
  const bs = liveBoards(ws);
  for (const b of bs) {
    for (const col of b.columns) {
      if (col.wipLimit == null) continue;
      const cnt = cardsOf(ws, b).filter((c) => c.columnId === col.id && c.archivedAt == null).length;
      if (cnt > col.wipLimit) out.push({ kind: 'wip-exceeded', boardId: b.id, columnId: col.id, value: cnt, limit: col.wipLimit });
    }
  }
  const live = (b) => cardsOf(ws, b).filter((c) => c.archivedAt == null);
  for (const b of bs) for (const c of live(b)) if (c.blocked) out.push({ kind: 'blocked', boardId: b.id, cardId: c.id });
  const stats = new Map(bs.map((b) => [b.id, cycleStats(ws, b.id, now, 90)]));
  for (const k of ['overdue', 'risk']) {
    for (const b of bs) for (const c of live(b)) if (dueRisk(c, b, now, stats.get(b.id)) === k) out.push({ kind: k, boardId: b.id, cardId: c.id });
  }
  for (const b of bs) {
    for (const c of live(b)) {
      const a = ageDays(c, b, now);
      if (a !== null && ageLevel(a, stats.get(b.id)) === 'late') out.push({ kind: 'aging', boardId: b.id, cardId: c.id });
    }
  }
  return out;
}
export function weekSummary(ws, now, weekKey) {
  const start = weekKeyStart(weekKey);
  const done = [], started = [];
  const cyc = [];
  const prev = [];
  const prevLo = addDays(start, -28);
  for (const b of liveBoards(ws)) {
    for (const c of cardsOf(ws, b)) {
      const d = doneAt(c, b), s = startedAt(c, b);
      if (d !== null && isoWeekKey(d) === weekKey) { done.push(c.id); cyc.push(cycleDays(c, b)); }
      if (d !== null && d >= prevLo && d < start) prev.push(cycleDays(c, b));
      if (s !== null && isoWeekKey(s) === weekKey) started.push(c.id);
    }
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const blockedNow = liveBoards(ws).reduce((n, b) => n + live2(ws, b).filter((c) => c.blocked).length, 0);
  return { weekKey, done, started, avgCycle: avg(cyc), prevAvg: avg(prev), blockedNow };
}
const live2 = (ws, b) => cardsOf(ws, b).filter((c) => c.archivedAt == null);

// ---- §4 tahmin ----
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function whenDone(samples, n, opts = {}) {
  const { runs = 10000, seed = 42, maxDays = 3650 } = opts;
  if (samples.reduce((x, y) => x + y, 0) < 3) return null;
  const rng = mulberry32(seed);
  const res = [];
  for (let r = 0; r < runs; r++) {
    let days = 0, done = 0;
    while (done < n && days < maxDays) { done += samples[Math.floor(rng() * samples.length)]; days++; }
    res.push(days);
  }
  return { p50: percentile(res, 50), p85: percentile(res, 85), p95: percentile(res, 95) };
}
