(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.store = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep) {
  var dates = dep('dates', './dates.js');
  var model = dep('model', './model.js');
  var metrics = dep('metrics', './metrics.js');

  // ---------- hata ----------
  function Fail(code, message, extra) { this.code = code; this.message = message; this.extra = extra || null; }
  function fail(code, message, extra) { throw new Fail(code, message, extra); }
  function bad(message) { fail('INVALID_PATCH', message); }

  // ---------- genel yardimcilar ----------
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function isInt(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function newestAt(card, now) { return Math.max(now, card.history[card.history.length - 1].at); }

  function reqId(v, what) {
    if (typeof v !== 'string' || v === '') bad(what + ' eksik ya da geçersiz.');
    return v;
  }
  function reqText(v, what) {
    if (typeof v !== 'string' || v.trim() === '') bad(what + ' boş olamaz.');
    return v.trim();
  }
  function reqPatch(p) {
    if (!isObj(p)) bad('Değişiklik (patch) bir nesne olmalı.');
    return p;
  }
  function onlyKeys(p, allowed) {
    Object.keys(p).forEach(function (k) {
      if (allowed.indexOf(k) === -1) bad('Bilinmeyen alan: ' + k);
    });
  }
  function optIndex(v) {
    if (v === undefined || v === null) return null;
    if (!isInt(v)) bad('Sıra tamsayı olmalı.');
    return v;
  }
  function parseLimit(v) {
    if (v === undefined || v === null) return null;
    if (!isInt(v) || v < 1) bad('Sınır en az 1 olan bir tamsayı ya da boş olmalı.');
    return v;
  }
  function parseDue(v) {
    if (v === undefined || v === null) return null;
    if (!model.isDayString(v)) bad('Tarih YYYY-MM-DD biçiminde olmalı.');
    return v;
  }
  function parseCls(v) {
    if (model.CLASSES.indexOf(v) === -1) bad('Hizmet sınıfı geçersiz.');
    return v;
  }
  function parseTags(v) {
    if (!Array.isArray(v)) bad('Etiketler dizi olmalı.');
    var out = [];
    v.forEach(function (t) {
      if (typeof t !== 'string') bad('Etiket metin olmalı.');
      t = t.trim();
      if (t && out.indexOf(t) === -1) out.push(t);
    });
    return out;
  }
  function parseTitle(v) {
    if (v === undefined || v === null) fail('EMPTY_TITLE', 'Başlık boş olamaz.');
    if (typeof v !== 'string') bad('Başlık metin olmalı.');
    if (v.trim() === '') fail('EMPTY_TITLE', 'Başlık boş olamaz.');
    return v.trim();
  }

  function firstDefined() {
    for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined) return arguments[i];
    return undefined;
  }

  function findBoard(ws, id) {
    reqId(id, 'Pano');
    for (var i = 0; i < ws.boards.length; i++) if (ws.boards[i].id === id) return ws.boards[i];
    return fail('NOT_FOUND', 'Pano bulunamadı.');
  }
  function findCard(ws, id) {
    reqId(id, 'Kart');
    for (var i = 0; i < ws.cards.length; i++) if (ws.cards[i].id === id) return ws.cards[i];
    return fail('NOT_FOUND', 'Kart bulunamadı.');
  }
  function colIndex(board, id) {
    for (var i = 0; i < board.columns.length; i++) if (board.columns[i].id === id) return i;
    return -1;
  }
  function findColumn(board, id) {
    reqId(id, 'Sütun');
    var i = colIndex(board, id);
    if (i < 0) fail('NOT_FOUND', 'Sütun bulunamadı.');
    return board.columns[i];
  }
  function boardOf(ws, card) {
    for (var i = 0; i < ws.boards.length; i++) if (ws.boards[i].id === card.boardId) return ws.boards[i];
    return fail('NOT_FOUND', 'Kartın panosu bulunamadı.');
  }

  // ---------- kimlik ----------
  function takenIds(ws, kind) {
    var t = {};
    if (kind === 'b_') ws.boards.forEach(function (b) { t[b.id] = true; });
    else if (kind === 'c_') ws.boards.forEach(function (b) {
      b.columns.forEach(function (c) { t[c.id] = true; });
      (b.removedColumns || []).forEach(function (c) { t[c.id] = true; });
    });
    else if (kind === 'k_') ws.cards.forEach(function (c) { t[c.id] = true; });
    return t;
  }
  function freshId(ctx, prefix, taken) {
    for (var i = 0; i < 50; i++) {
      var id = ctx.idGen(prefix);
      if (typeof id === 'string' && id.length > 0 && !has(taken, id)) { taken[id] = true; return id; }
    }
    var n = 1;
    while (has(taken, prefix + 'x' + n)) n++;
    taken[prefix + 'x' + n] = true;
    return prefix + 'x' + n;
  }

  // ---------- kart yerlesimi ----------
  // Karti hedef sutundaki (arsivlenmemis) kartlar arasinda toIndex konumuna koyar; yoksa sona.
  function placeCard(ws, card, columnId, toIndex) {
    var at = ws.cards.indexOf(card);
    if (at >= 0) ws.cards.splice(at, 1);
    var peers = ws.cards.filter(function (c) { return c.boardId === card.boardId && c.columnId === columnId && c.archivedAt == null; });
    var idx = toIndex == null ? peers.length : Math.max(0, Math.min(toIndex, peers.length));
    if (idx < peers.length) ws.cards.splice(ws.cards.indexOf(peers[idx]), 0, card);
    else if (peers.length) ws.cards.splice(ws.cards.indexOf(peers[peers.length - 1]) + 1, 0, card);
    else ws.cards.push(card);
  }

  // Kartin sutununu degistirir: gecmise giris, done'a girince acik engel kapanir.
  function enterColumn(card, board, colId, now) {
    var at = newestAt(card, now);
    card.history.push({ col: colId, at: at });
    card.columnId = colId;
    if (model.columnType(board, colId) === 'done' && card.blocked) {
      card.blocks = card.blocks || [];
      card.blocks.push({ reason: card.blocked.reason, from: card.blocked.since, to: Math.max(at, card.blocked.since) });
      card.blocked = null;
    }
  }

  // ---------- WIP denetimi ----------
  function expediteCount(ws, board) {
    var n = 0;
    ws.cards.forEach(function (c) { if (c.boardId === board.id && c.cls === 'expedite' && metrics.isWip(c, board)) n++; });
    return n;
  }
  // opts: { checkColumn, wasWip, force, noReject, checkPersonal }
  function wipCheck(ws, board, card, ctx, o) {
    if (o.checkColumn) {
      var col = board.columns[colIndex(board, card.columnId)];
      if (col && (col.type === 'queue' || col.type === 'active') && col.wipLimit != null && card.archivedAt == null) {
        var count = 0;
        ws.cards.forEach(function (c) { if (c.boardId === board.id && c.columnId === col.id && c.archivedAt == null) count++; });
        if (count > col.wipLimit) {
          if (board.strictWip && !o.force && !o.noReject) {
            fail('WIP_STRICT', '"' + col.name + '" sütununun sınırı (' + col.wipLimit + ') aşılıyor.', { columnId: col.id, count: count, limit: col.wipLimit });
          }
          ctx.warnings.push({ code: 'WIP_EXCEEDED', columnId: col.id, count: count, limit: col.wipLimit });
        }
      }
    }
    if (o.checkPersonal && !o.wasWip && metrics.isWip(card, board)) {
      var pw = metrics.personalWip(ws);
      if (pw > ws.settings.personalWipLimit) ctx.warnings.push({ code: 'PERSONAL_WIP_EXCEEDED', count: pw, limit: ws.settings.personalWipLimit });
    }
    var ex = expediteCount(ws, board);
    if (ex > 1) ctx.warnings.push({ code: 'EXPEDITE_EXCEEDED', count: ex, limit: 1 });
  }

  // ---------- yardimcilar: sutun sirasi ----------
  function checkOrder(columns) {
    if (!model.columnOrderOk(columns)) fail('COLUMN_ORDER', 'Sütun sırası bozuluyor: birikim sütunları en solda, bitti sütunları en sağda olmalı.');
  }
  function doneCount(board) {
    return board.columns.filter(function (c) { return c.type === 'done'; }).length;
  }
  function parseChecklist(list, ctx) {
    if (!Array.isArray(list)) bad('Alt görevler dizi olmalı.');
    var used = {};
    list.forEach(function (it) { if (isObj(it) && typeof it.id === 'string') used[it.id] = true; });
    var seen = {};
    return list.map(function (it) {
      if (!isObj(it)) bad('Alt görev bir nesne olmalı.');
      var text = reqText(it.text, 'Alt görev metni');
      if (it.done !== undefined && typeof it.done !== 'boolean') bad('Alt görev durumu mantıksal olmalı.');
      var id = it.id;
      if (id === undefined || id === null) id = freshId(ctx, 't_', used);
      else if (typeof id !== 'string' || id === '' || has(seen, id)) bad('Alt görev kimliği geçersiz.');
      seen[id] = true;
      return { id: id, text: text, done: it.done === true };
    });
  }

  // ---------- eylemler ----------
  var H = {};

  H['board/add'] = function (ws, a, ctx) {
    var name = reqText(a.name, 'Pano adı');
    if (typeof a.template !== 'string' || !has(model.TEMPLATES, a.template)) bad('Şablon geçersiz.');
    var color = a.color;
    if (color === undefined || color === null) color = model.PALETTE[ws.boards.length % model.PALETTE.length];
    else if (model.PALETTE.indexOf(color) === -1) bad('Renk geçersiz.');
    var tb = takenIds(ws, 'b_'), tc = takenIds(ws, 'c_');
    var board = model.createBoard({ name: name, template: a.template, color: color }, ctx.now, function (p) {
      return freshId(ctx, p, p === 'b_' ? tb : tc);
    });
    ws.boards.push(board);
    return { id: board.id };
  };

  H['board/update'] = function (ws, a) {
    var board = findBoard(ws, a.boardId);
    var p = reqPatch(a.patch);
    onlyKeys(p, ['name', 'color', 'strictWip', 'archived']);
    var up = {};
    if (has(p, 'name')) up.name = reqText(p.name, 'Pano adı');
    if (has(p, 'color')) { if (model.PALETTE.indexOf(p.color) === -1) bad('Renk geçersiz.'); up.color = p.color; }
    if (has(p, 'strictWip')) { if (typeof p.strictWip !== 'boolean') bad('strictWip mantıksal olmalı.'); up.strictWip = p.strictWip; }
    if (has(p, 'archived')) { if (typeof p.archived !== 'boolean') bad('archived mantıksal olmalı.'); up.archived = p.archived; }
    Object.assign(board, up);
    return {};
  };

  H['board/delete'] = function (ws, a) {
    var board = findBoard(ws, a.boardId);
    ws.boards.splice(ws.boards.indexOf(board), 1);
    ws.cards = ws.cards.filter(function (c) { return c.boardId !== board.id; });
    return {};
  };

  H['column/add'] = function (ws, a, ctx) {
    var board = findBoard(ws, a.boardId);
    var name = reqText(a.name, 'Sütun adı');
    // SOZLESME celiskisi: yuktaki "type" eylem turuyle cakisir. Sutun turu columnType (tercih), colType ya da kind ile verilir.
    var ctype = firstDefined(a.columnType, a.colType, a.kind);
    if (model.COLUMN_TYPES.indexOf(ctype) === -1) bad('Sütun türü (columnType) geçersiz.');
    var limit = parseLimit(a.wipLimit);
    if (limit != null && ctype !== 'queue' && ctype !== 'active') bad('Yalnız kuyruk ve aktif sütunlarda sınır olabilir.');
    if (a.policy !== undefined && typeof a.policy !== 'string') bad('Politika metin olmalı.');
    var idx = optIndex(a.index);
    var cols = board.columns;
    if (idx == null) {
      // Belirtilmediyse dogal konum: birikim son birikimden sonra, bitti en sonda, digerleri ilk bitti'den once.
      if (ctype === 'backlog') { idx = 0; cols.forEach(function (c, i) { if (c.type === 'backlog') idx = i + 1; }); }
      else if (ctype === 'done') idx = cols.length;
      else { idx = cols.length; for (var i = 0; i < cols.length; i++) if (cols[i].type === 'done') { idx = i; break; } }
    }
    idx = Math.max(0, Math.min(idx, cols.length));
    var col = { id: freshId(ctx, 'c_', takenIds(ws, 'c_')), name: name, type: ctype, wipLimit: limit, policy: a.policy || '' };
    var next = cols.slice();
    next.splice(idx, 0, col);
    checkOrder(next);
    board.columns = next;
    return { id: col.id };
  };

  H['column/update'] = function (ws, a) {
    var board = findBoard(ws, a.boardId);
    var col = findColumn(board, a.columnId);
    var p = reqPatch(a.patch);
    onlyKeys(p, ['name', 'type', 'wipLimit', 'policy']);
    var up = {};
    if (has(p, 'name')) up.name = reqText(p.name, 'Sütun adı');
    if (has(p, 'policy')) { if (typeof p.policy !== 'string') bad('Politika metin olmalı.'); up.policy = p.policy; }
    var type = col.type;
    if (has(p, 'type')) {
      if (model.COLUMN_TYPES.indexOf(p.type) === -1) bad('Sütun türü geçersiz.');
      type = p.type;
    }
    if (col.type === 'done' && type !== 'done' && doneCount(board) === 1) fail('LAST_DONE', 'Panoda en az bir "Bitti" sütunu kalmalı.');
    var limit = col.wipLimit == null ? null : col.wipLimit;
    if (has(p, 'wipLimit')) {
      limit = parseLimit(p.wipLimit);
      if (limit != null && type !== 'queue' && type !== 'active') bad('Yalnız kuyruk ve aktif sütunlarda sınır olabilir.');
    } else if (type !== 'queue' && type !== 'active') limit = null;
    up.type = type;
    up.wipLimit = limit;
    var next = board.columns.map(function (c) { return c === col ? Object.assign({}, c, up) : c; });
    checkOrder(next);
    board.columns = next;
    return {};
  };

  H['column/move'] = function (ws, a) {
    var board = findBoard(ws, a.boardId);
    var col = findColumn(board, a.columnId);
    if (!isInt(a.toIndex)) bad('Hedef sıra tamsayı olmalı.');
    var next = board.columns.filter(function (c) { return c !== col; });
    next.splice(Math.max(0, Math.min(a.toIndex, next.length)), 0, col);
    checkOrder(next);
    board.columns = next;
    return {};
  };

  H['column/delete'] = function (ws, a, ctx) {
    var board = findBoard(ws, a.boardId);
    var col = findColumn(board, a.columnId);
    if (col.type === 'done' && doneCount(board) === 1) fail('LAST_DONE', 'Panoda en az bir "Bitti" sütunu kalmalı.');
    var inCol = ws.cards.filter(function (c) { return c.boardId === board.id && c.columnId === col.id; });
    var target = null;
    if (a.moveCardsTo !== undefined && a.moveCardsTo !== null) {
      target = findColumn(board, a.moveCardsTo);
      if (target.id === col.id) bad('Kartlar silinen sütunun kendisine taşınamaz.');
    }
    if (inCol.length > 0 && !target) fail('COLUMN_NOT_EMPTY', 'Sütunda kart var; kartların taşınacağı bir sütun seçin.');
    inCol.forEach(function (card) {
      enterColumn(card, board, target.id, ctx.now);
      placeCard(ws, card, target.id, null);
    });
    board.removedColumns = (board.removedColumns || []).concat([{ id: col.id, name: col.name, type: col.type }]);
    board.columns = board.columns.filter(function (c) { return c !== col; });
    return {};
  };

  H['card/add'] = function (ws, a, ctx) {
    var board = findBoard(ws, a.boardId);
    var colId = a.columnId;
    var col = (colId === undefined || colId === null) ? board.columns[0] : findColumn(board, colId);
    var title = parseTitle(a.title);
    var fields = { title: title };
    fields.description = a.description === undefined || a.description === null ? '' : a.description;
    if (typeof fields.description !== 'string') bad('Açıklama metin olmalı.');
    fields.tags = a.tags === undefined || a.tags === null ? [] : parseTags(a.tags);
    fields.cls = a.cls === undefined || a.cls === null ? 'standard' : parseCls(a.cls);
    fields.due = parseDue(a.due);
    var idx = optIndex(a.index);
    var id = freshId(ctx, 'k_', takenIds(ws, 'k_'));
    var card = model.createCard(fields, board, col.id, ctx.now, function () { return id; });
    placeCard(ws, card, col.id, idx);
    wipCheck(ws, board, card, ctx, { checkColumn: true, checkPersonal: true, wasWip: false, force: !!a.force });
    return { id: id };
  };

  H['card/update'] = function (ws, a, ctx) {
    var card = findCard(ws, a.cardId);
    var board = boardOf(ws, card);
    var p = reqPatch(a.patch);
    onlyKeys(p, ['title', 'description', 'tags', 'checklist', 'cls', 'due']);
    var up = {};
    if (has(p, 'title')) up.title = parseTitle(p.title);
    if (has(p, 'description')) { if (typeof p.description !== 'string') bad('Açıklama metin olmalı.'); up.description = p.description; }
    if (has(p, 'tags')) up.tags = parseTags(p.tags);
    if (has(p, 'checklist')) up.checklist = parseChecklist(p.checklist, ctx);
    if (has(p, 'cls')) up.cls = parseCls(p.cls);
    if (has(p, 'due')) up.due = parseDue(p.due);
    var becameExpedite = up.cls === 'expedite' && card.cls !== 'expedite';
    Object.assign(card, up);
    if (becameExpedite) {
      var ex = expediteCount(ws, board);
      if (ex > 1) ctx.warnings.push({ code: 'EXPEDITE_EXCEEDED', count: ex, limit: 1 });
    }
    return {};
  };

  H['card/move'] = function (ws, a, ctx) {
    var card = findCard(ws, a.cardId);
    var board = boardOf(ws, card);
    reqId(a.toColumnId, 'Hedef sütun');
    var idx = optIndex(a.toIndex);
    if (colIndex(board, a.toColumnId) < 0) {
      for (var i = 0; i < ws.boards.length; i++) {
        if (ws.boards[i] !== board && colIndex(ws.boards[i], a.toColumnId) >= 0) fail('CROSS_BOARD', 'Kart başka bir panoya taşınamaz.');
      }
      fail('NOT_FOUND', 'Hedef sütun bulunamadı.');
    }
    if (a.toColumnId === card.columnId) {
      placeCard(ws, card, card.columnId, idx);
      return {};
    }
    var wasWip = metrics.isWip(card, board);
    enterColumn(card, board, a.toColumnId, ctx.now);
    placeCard(ws, card, a.toColumnId, idx);
    wipCheck(ws, board, card, ctx, { checkColumn: true, checkPersonal: true, wasWip: wasWip, force: !!a.force });
    return {};
  };

  H['card/block'] = function (ws, a, ctx) {
    var card = findCard(ws, a.cardId);
    var reason = reqText(a.reason, 'Engel nedeni');
    if (card.blocked) fail('ALREADY_BLOCKED', 'Kart zaten engelli.');
    card.blocked = { reason: reason, since: ctx.now };
    return {};
  };

  H['card/unblock'] = function (ws, a, ctx) {
    var card = findCard(ws, a.cardId);
    if (!card.blocked) fail('NOT_BLOCKED', 'Kart engelli değil.');
    card.blocks = (card.blocks || []).concat([{ reason: card.blocked.reason, from: card.blocked.since, to: Math.max(ctx.now, card.blocked.since) }]);
    card.blocked = null;
    return {};
  };

  H['card/archive'] = function (ws, a, ctx) {
    var card = findCard(ws, a.cardId);
    if (card.archivedAt == null) card.archivedAt = ctx.now;
    return {};
  };

  H['card/restore'] = function (ws, a, ctx) {
    var card = findCard(ws, a.cardId);
    var board = boardOf(ws, card);
    var wasWip = metrics.isWip(card, board);
    card.archivedAt = null;
    wipCheck(ws, board, card, ctx, { checkColumn: true, checkPersonal: true, wasWip: wasWip, noReject: true });
    return {};
  };

  H['card/delete'] = function (ws, a) {
    var card = findCard(ws, a.cardId);
    ws.cards.splice(ws.cards.indexOf(card), 1);
    return {};
  };

  H['settings/update'] = function (ws, a) {
    var p = reqPatch(a.patch);
    onlyKeys(p, ['theme', 'personalWipLimit', 'doneVisibleDays']);
    var up = {};
    if (has(p, 'theme')) { if (model.THEMES.indexOf(p.theme) === -1) bad('Tema geçersiz.'); up.theme = p.theme; }
    ['personalWipLimit', 'doneVisibleDays'].forEach(function (k) {
      if (has(p, k)) { if (!isInt(p[k]) || p[k] < 1) bad(k + ' en az 1 olan bir tamsayı olmalı.'); up[k] = p[k]; }
    });
    Object.assign(ws.settings, up);
    return {};
  };

  H['review/set'] = function (ws, a) {
    if (typeof a.weekKey !== 'string' || !/^\d{4}-W\d{2}$/.test(a.weekKey)) bad('Hafta anahtarı YYYY-Www biçiminde olmalı.');
    if (typeof a.text !== 'string') bad('Not metin olmalı.');
    ws.reviews[a.weekKey] = a.text;
    return {};
  };

  H['sample/clear'] = function (ws) {
    var gone = {};
    ws.boards.forEach(function (b) { if (b.sample === true) gone[b.id] = true; });
    ws.boards = ws.boards.filter(function (b) { return !gone[b.id]; });
    ws.cards = ws.cards.filter(function (c) { return !gone[c.boardId]; });
    return {};
  };

  H['workspace/import'] = function (ws, a, ctx) {
    if (a.mode !== 'replace' && a.mode !== 'merge') bad('İçe aktarma kipi "replace" ya da "merge" olmalı.');
    var m = model.migrate(a.workspace);
    if (!m.ok) fail('INVALID_IMPORT', 'Yedek dosyası geçersiz.', { errors: m.errors });
    var inc = m.workspace;
    if (a.mode === 'replace') return { state: inc };

    var tb = takenIds(ws, 'b_'), tc = takenIds(ws, 'c_'), tk = takenIds(ws, 'k_');
    var incB = takenIds(inc, 'b_'), incC = takenIds(inc, 'c_'), incK = takenIds(inc, 'k_');
    var bMap = {}, cMap = {};
    function remap(oldId, prefix, taken, incSet, map) {
      if (!has(taken, oldId)) { taken[oldId] = true; return oldId; }
      var probe = {};
      Object.keys(taken).forEach(function (k) { probe[k] = true; });
      Object.keys(incSet).forEach(function (k) { probe[k] = true; });
      var id = freshId(ctx, prefix, probe);
      taken[id] = true;
      map[oldId] = id;
      return id;
    }
    inc.boards.forEach(function (b) {
      b.id = remap(b.id, 'b_', tb, incB, bMap) ;
    });
    // kimlikler eski degerleriyle atifli oldugu icin once harita kurulur
    inc.boards.forEach(function (b) {
      b.columns.forEach(function (c) { c.id = remap(c.id, 'c_', tc, incC, cMap); });
      (b.removedColumns || []).forEach(function (c) { c.id = remap(c.id, 'c_', tc, incC, cMap); });
    });
    inc.cards.forEach(function (c) {
      if (has(bMap, c.boardId)) c.boardId = bMap[c.boardId];
      if (has(cMap, c.columnId)) c.columnId = cMap[c.columnId];
      c.history.forEach(function (h) { if (has(cMap, h.col)) h.col = cMap[h.col]; });
      c.id = remap(c.id, 'k_', tk, incK, {});
    });
    inc.boards.forEach(function (b) { ws.boards.push(b); });
    inc.cards.forEach(function (c) { ws.cards.push(c); });
    Object.keys(inc.reviews || {}).forEach(function (k) { if (!has(ws.reviews, k)) ws.reviews[k] = inc.reviews[k]; });
    return {};
  };

  // ---------- store ----------
  function create(workspace, opts) {
    opts = opts || {};
    var nowFn = typeof opts.now === 'function' ? opts.now : function () { return Date.now(); };
    var idGen = typeof opts.idGen === 'function' ? opts.idGen : model.defaultIdGen;
    var limit = isInt(opts.historyLimit) && opts.historyLimit >= 0 ? opts.historyLimit : 100;

    var state;
    try { state = isObj(workspace) ? clone(workspace) : model.createWorkspace(nowFn()); }
    catch (e) { state = model.createWorkspace(Date.now()); }
    var valid = model.validateWorkspace(state).ok;
    var past = [], future = [];
    var listeners = [];

    function notify(meta) {
      listeners.slice().forEach(function (fn) {
        try { fn(state, meta); } catch (e) { /* dinleyici hatasi store'u bozmaz */ }
      });
    }

    function currentNow() {
      var n;
      try { n = nowFn(); } catch (e) { n = NaN; }
      return typeof n === 'number' && isFinite(n) ? n : Date.now();
    }

    function toError(e) {
      if (e instanceof Fail) return Object.assign({ code: e.code, message: e.message }, e.extra || {});
      return { code: 'INVALID_PATCH', message: 'Eylem işlenemedi: geçersiz alanlar.' };
    }

    function dispatch(action) {
      try {
        if (!isObj(action) || typeof action.type !== 'string' || !has(H, action.type)) {
          return { ok: false, error: { code: 'UNKNOWN_ACTION', message: 'Bilinmeyen eylem.' } };
        }
        // { type, payload: {...} } biçimi de kabul edilir (payload alanları eylemin üstüne biner).
        if (isObj(action.payload)) action = Object.assign({}, action.payload, { type: action.type, payload: undefined, columnType: action.payload.columnType !== undefined ? action.payload.columnType : action.payload.type });
        var draft = clone(state);
        var ctx = { now: currentNow(), idGen: idGen, warnings: [] };
        var res = H[action.type](draft, action, ctx) || {};
        var next = res.state || draft;
        if (valid) {
          var v = model.validateWorkspace(next);
          if (!v.ok) return { ok: false, error: { code: 'INVALID_PATCH', message: 'Eylem geçersiz bir duruma yol açacaktı.', errors: v.errors } };
        }
        past.push(state);
        if (past.length > limit) past.splice(0, past.length - limit);
        future = [];
        state = next;
        var out = { ok: true, warnings: ctx.warnings };
        if (res.id !== undefined) out.id = res.id;
        notify({ action: action, warnings: ctx.warnings, source: 'dispatch' });
        return out;
      } catch (e) {
        return { ok: false, error: toError(e) };
      }
    }

    function undo() {
      if (!past.length) return false;
      future.push(state);
      state = past.pop();
      notify({ action: null, warnings: [], source: 'undo' });
      return true;
    }
    function redo() {
      if (!future.length) return false;
      past.push(state);
      state = future.pop();
      notify({ action: null, warnings: [], source: 'redo' });
      return true;
    }
    function replaceState(ws) {
      var copy;
      try { copy = clone(ws); } catch (e) { return false; }
      state = copy;
      valid = model.validateWorkspace(state).ok;
      past = []; future = [];
      notify({ action: null, warnings: [], source: 'replace' });
      return true;
    }

    return {
      getState: function () { return state; },
      dispatch: dispatch,
      subscribe: function (fn) {
        listeners.push(fn);
        return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
      },
      undo: undo,
      redo: redo,
      canUndo: function () { return past.length > 0; },
      canRedo: function () { return future.length > 0; },
      replaceState: replaceState
    };
  }

  return { create: create };
});
