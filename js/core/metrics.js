(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.metrics = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep) {
  var dates = dep('dates', './dates.js');

  // ---- sutun turu ----
  function columnType(board, colId) {
    if (!board) return null;
    var cols = board.columns || [], i;
    for (i = 0; i < cols.length; i++) if (cols[i].id === colId) return cols[i].type;
    var rem = board.removedColumns || [];
    for (i = 0; i < rem.length; i++) if (rem[i].id === colId) return rem[i].type;
    return null;
  }

  // ---- kart sureleri ----
  function startedAt(card, board) {
    var h = card.history, L = -1, i;
    for (i = h.length - 1; i >= 0; i--) {
      if (columnType(board, h[i].col) === 'backlog') { L = i; break; }
    }
    if (L === -1) return h[0].at;
    if (L === h.length - 1) return null;
    return h[L + 1].at;
  }

  function doneAt(card, board) {
    if (columnType(board, card.columnId) !== 'done') return null;
    var h = card.history, i;
    for (i = h.length - 1; i >= 0; i--) {
      if (columnType(board, h[i].col) !== 'done') continue;
      if (i === 0 || columnType(board, h[i - 1].col) !== 'done') return h[i].at;
    }
    return null;
  }

  function cycleDays(card, board) {
    var s = startedAt(card, board), d = doneAt(card, board);
    if (s == null || d == null) return null;
    return dates.dayIndex(d) - dates.dayIndex(s) + 1;
  }

  function isWip(card, board) {
    if (card.archivedAt != null) return false;
    var t = columnType(board, card.columnId);
    return t === 'queue' || t === 'active';
  }

  function ageDays(card, board, now) {
    if (!isWip(card, board)) return null;
    var s = startedAt(card, board);
    if (s == null) return null;
    return dates.dayIndex(now) - dates.dayIndex(s) + 1;
  }

  function columnDays(card, now) {
    var h = card.history;
    return dates.dayIndex(now) - dates.dayIndex(h[h.length - 1].at) + 1;
  }

  // ---- pano yardimcilari ----
  function boardById(ws, id) {
    for (var i = 0; i < ws.boards.length; i++) if (ws.boards[i].id === id) return ws.boards[i];
    return null;
  }

  // boardId null ise arsivlenmemis tum panolar; degilse yalniz o pano (arsivli olsa da).
  function scope(ws, boardId) {
    if (boardId == null) return ws.boards.filter(function (b) { return !b.archived; });
    var b = boardById(ws, boardId);
    return b ? [b] : [];
  }

  // [{card, board}] kartlar dizisi sirasinda (arsivli kartlar dahil)
  function scopedCards(ws, boardId) {
    var map = {};
    scope(ws, boardId).forEach(function (b) { map[b.id] = b; });
    var out = [];
    for (var i = 0; i < ws.cards.length; i++) {
      var c = ws.cards[i];
      if (map[c.boardId]) out.push({ card: c, board: map[c.boardId] });
    }
    return out;
  }

  function boardWip(ws, boardId) {
    var b = boardById(ws, boardId);
    if (!b) return 0;
    var n = 0;
    for (var i = 0; i < ws.cards.length; i++) {
      if (ws.cards[i].boardId === boardId && isWip(ws.cards[i], b)) n++;
    }
    return n;
  }

  // Ilerleme: sayilan = arsivlenmemis kartlar + su an Bitti'de olan arsivli kartlar (vazgecilip arsivlenen sayilmaz).
  // pct = round(done / total * 100); pano bossa null.
  function boardProgress(ws, boardId) {
    var b = boardById(ws, boardId);
    var done = 0, total = 0;
    if (!b) return { done: 0, total: 0, pct: null };
    for (var i = 0; i < ws.cards.length; i++) {
      var c = ws.cards[i];
      if (c.boardId !== boardId) continue;
      var isDone = columnType(b, c.columnId) === 'done';
      if (c.archivedAt != null && !isDone) continue;
      total++;
      if (isDone) done++;
    }
    return { done: done, total: total, pct: total ? Math.round(done * 100 / total) : null };
  }

  function personalWip(ws) {
    var n = 0;
    for (var i = 0; i < ws.boards.length; i++) {
      if (!ws.boards[i].archived) n += boardWip(ws, ws.boards[i].id);
    }
    return n;
  }

  // ---- yuzdelik ----
  function percentile(values, p) {
    var n = values ? values.length : 0;
    if (!n) return null;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var idx = Math.ceil(p / 100 * n) - 1;
    if (idx < 0) idx = 0;
    if (idx > n - 1) idx = n - 1;
    return sorted[idx];
  }

  // ---- dongu istatistikleri ----
  function cycleStats(ws, boardId, now, days) {
    if (days == null) days = 90;
    var from = dates.startOfDay(dates.addDays(now, -(days - 1)));
    var to = dates.endOfDay(now);
    var items = [], vals = [];
    scopedCards(ws, boardId).forEach(function (e) {
      var d = doneAt(e.card, e.board);
      if (d == null || d < from || d > to) return;
      var cd = cycleDays(e.card, e.board);
      items.push({ cardId: e.card.id, boardId: e.card.boardId, doneAt: d, days: cd });
      vals.push(cd);
    });
    return {
      n: items.length,
      p50: percentile(vals, 50),
      p85: percentile(vals, 85),
      p95: percentile(vals, 95),
      items: items
    };
  }

  function throughputByWeek(ws, boardId, now, weeks) {
    if (weeks == null) weeks = 12;
    var out = [], idx = {}, i;
    var last = dates.weekStart(now);
    for (i = weeks - 1; i >= 0; i--) {
      var start = dates.addDays(last, -7 * i);
      var key = dates.isoWeekKey(start);
      idx[key] = out.length;
      out.push({ weekKey: key, start: start, count: 0 });
    }
    scopedCards(ws, boardId).forEach(function (e) {
      var d = doneAt(e.card, e.board);
      if (d == null) return;
      var k = dates.isoWeekKey(d);
      if (Object.prototype.hasOwnProperty.call(idx, k)) out[idx[k]].count++;
    });
    return out;
  }

  function dailyThroughput(ws, boardId, now, days) {
    if (days == null) days = 30;
    var out = [], idx = {}, i;
    for (i = 0; i < days; i++) {
      var d = dates.addDays(now, -(days - 1 - i));
      idx[dates.dayIndex(d)] = i;
      out.push(0);
    }
    scopedCards(ws, boardId).forEach(function (e) {
      var d = doneAt(e.card, e.board);
      if (d == null) return;
      var k = dates.dayIndex(d);
      if (Object.prototype.hasOwnProperty.call(idx, k)) out[idx[k]]++;
    });
    return out;
  }

  function cfd(ws, boardId, now, days) {
    if (days == null) days = 30;
    var board = boardById(ws, boardId);
    if (!board) return { days: [], columns: [], counts: {} };
    var cols = board.columns.map(function (c) { return { id: c.id, name: c.name, type: c.type }; });
    var counts = {};
    cols.forEach(function (c) { counts[c.id] = []; });
    var cards = ws.cards.filter(function (c) { return c.boardId === boardId; });
    var dayList = [];
    for (var i = 0; i < days; i++) {
      var start = dates.startOfDay(dates.addDays(now, -(days - 1 - i)));
      dayList.push(start);
      var end = dates.endOfDay(start);
      var tally = {};
      cols.forEach(function (c) { tally[c.id] = 0; });
      for (var j = 0; j < cards.length; j++) {
        var card = cards[j];
        if (card.createdAt > end) continue;
        var col = null;
        for (var k = 0; k < card.history.length; k++) {
          if (card.history[k].at <= end) col = card.history[k].col;
        }
        if (col != null && Object.prototype.hasOwnProperty.call(tally, col)) tally[col]++;
      }
      cols.forEach(function (c) { counts[c.id].push(tally[c.id]); });
    }
    return { days: dayList, columns: cols, counts: counts };
  }

  function overlap(a0, a1, b0, b1) {
    var lo = Math.max(a0, b0), hi = Math.min(a1, b1);
    return hi > lo ? hi - lo : 0;
  }

  function flowEfficiency(ws, boardId, now, days) {
    if (days == null) days = 90;
    var stats = cycleStats(ws, boardId, now, days);
    var byId = {};
    ws.cards.forEach(function (c) { byId[c.id] = c; });
    var active = 0, total = 0;
    stats.items.forEach(function (it) {
      var card = byId[it.cardId];
      var board = boardById(ws, card.boardId);
      var s = startedAt(card, board), e = doneAt(card, board);
      total += e - s;
      var blocks = (card.blocks || []).map(function (b) { return [b.from, b.to]; });
      if (card.blocked) blocks.push([card.blocked.since, e]);
      var h = card.history;
      for (var k = 0; k < h.length; k++) {
        if (columnType(board, h[k].col) !== 'active') continue;
        var segEnd = k + 1 < h.length ? h[k + 1].at : e;
        var lo = Math.max(h[k].at, s), hi = Math.min(segEnd, e);
        if (hi <= lo) continue;
        var len = hi - lo;
        for (var m = 0; m < blocks.length; m++) len -= overlap(lo, hi, blocks[m][0], blocks[m][1]);
        active += len;
      }
    });
    return { ratio: total === 0 ? null : active / total, n: stats.items.length };
  }

  // ---- yas rozeti ve tarih riski ----
  function ageLevel(age, stats) {
    if (age == null) return 'ok';
    var late, warn;
    if (stats && stats.n >= 5) { late = stats.p85; warn = stats.p50; }
    else { late = 14; warn = 7; }
    if (age >= late) return 'late';
    if (age >= warn) return 'warn';
    return 'ok';
  }

  function dueRisk(card, board, now, stats) {
    if (!card.due) return null;
    if (columnType(board, card.columnId) === 'done') return null;
    var daysLeft = dates.dayIndex(dates.parseDay(card.due)) - dates.dayIndex(now);
    if (daysLeft < 0) return 'overdue';
    var expected = stats && stats.n >= 5 ? stats.p85 : 7;
    var s = startedAt(card, board);
    // Yas, arsivlenmis kart icin de ham gun farkindan hesaplanir (isWip'ten bagimsiz).
    var remaining = s != null ? Math.max(1, expected - (dates.dayIndex(now) - dates.dayIndex(s) + 1)) : expected;
    return daysLeft < remaining ? 'risk' : 'ok';
  }

  function attention(ws, now) {
    var out = [];
    var boards = ws.boards.filter(function (b) { return !b.archived; });
    var limit = ws.settings.personalWipLimit;
    var pw = personalWip(ws);
    if (pw > limit) out.push({ kind: 'personal-wip', value: pw, limit: limit });

    var live = {};
    boards.forEach(function (b) { live[b.id] = b; });
    var cards = ws.cards.filter(function (c) { return c.archivedAt == null && live[c.boardId]; });

    boards.forEach(function (b) {
      b.columns.forEach(function (c) {
        if (c.wipLimit == null) return;
        var n = 0;
        for (var i = 0; i < cards.length; i++) if (cards[i].boardId === b.id && cards[i].columnId === c.id) n++;
        if (n > c.wipLimit) out.push({ kind: 'wip-exceeded', boardId: b.id, columnId: c.id, value: n, limit: c.wipLimit });
      });
    });
    cards.forEach(function (c) {
      if (c.blocked) out.push({ kind: 'blocked', boardId: c.boardId, cardId: c.id });
    });
    var statsByBoard = {};
    boards.forEach(function (b) { statsByBoard[b.id] = cycleStats(ws, b.id, now, 90); });
    var risks = cards.map(function (c) { return dueRisk(c, live[c.boardId], now, statsByBoard[c.boardId]); });
    cards.forEach(function (c, i) { if (risks[i] === 'overdue') out.push({ kind: 'overdue', boardId: c.boardId, cardId: c.id }); });
    cards.forEach(function (c, i) { if (risks[i] === 'risk') out.push({ kind: 'risk', boardId: c.boardId, cardId: c.id }); });
    cards.forEach(function (c) {
      var b = live[c.boardId];
      if (!isWip(c, b)) return;
      if (ageLevel(ageDays(c, b, now), statsByBoard[c.boardId]) === 'late') out.push({ kind: 'aging', boardId: c.boardId, cardId: c.id });
    });
    return out;
  }

  // "2026-W53" -> o haftanin pazartesi 00:00'i (ISO: 4 Ocak her zaman 1. haftadadir)
  function weekKeyStart(key) {
    var m = /^(\d{4})-W(\d{2})$/.exec(key);
    if (!m) return NaN;
    var jan4 = new Date(+m[1], 0, 4).getTime();
    return dates.addDays(dates.weekStart(jan4), 7 * (+m[2] - 1));
  }

  function avg(arr) {
    if (!arr.length) return null;
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += arr[i];
    return s / arr.length;
  }

  function weekSummary(ws, now, weekKey) {
    var entries = scopedCards(ws, null);
    var start = weekKeyStart(weekKey);
    var prevStart = dates.addDays(start, -28);
    var done = [], started = [], cur = [], prev = [], blockedNow = 0;
    entries.forEach(function (e) {
      var c = e.card, b = e.board;
      var d = doneAt(c, b);
      if (d != null) {
        if (dates.isoWeekKey(d) === weekKey) { done.push(c.id); cur.push(cycleDays(c, b)); }
        else if (d >= prevStart && d < start) prev.push(cycleDays(c, b));
      }
      var s = startedAt(c, b);
      if (s != null && dates.isoWeekKey(s) === weekKey) started.push(c.id);
      if (c.archivedAt == null && c.blocked) blockedNow++;
    });
    return { weekKey: weekKey, done: done, started: started, avgCycle: avg(cur), prevAvg: avg(prev), blockedNow: blockedNow };
  }

  return {
    columnType: columnType, startedAt: startedAt, doneAt: doneAt, cycleDays: cycleDays,
    isWip: isWip, ageDays: ageDays, columnDays: columnDays, boardWip: boardWip, boardProgress: boardProgress, personalWip: personalWip,
    percentile: percentile, cycleStats: cycleStats, throughputByWeek: throughputByWeek,
    dailyThroughput: dailyThroughput, cfd: cfd, flowEfficiency: flowEfficiency,
    ageLevel: ageLevel, dueRisk: dueRisk, attention: attention, weekSummary: weekSummary,
    weekKeyStart: weekKeyStart
  };
});
