(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.model = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep) {
  var dates = dep('dates', './dates.js');
  // metrics model'den sonra yuklenir (sweepDone icin); calisma aninda okunur.
  function metrics() { return dep('metrics', './metrics.js'); }

  var SCHEMA = 1;
  var PALETTE = ['slate', 'red', 'amber', 'green', 'teal', 'blue', 'violet', 'pink'];
  var COLUMN_TYPES = ['backlog', 'queue', 'active', 'done'];
  var CLASSES = ['expedite', 'fixed', 'standard', 'intangible'];
  var THEMES = ['system', 'light', 'dark'];

  function col(name, type, wipLimit, policy) { return { name: name, type: type, wipLimit: wipLimit, policy: policy }; }
  var TEMPLATES = {
    kisisel: [
      col('Birikim', 'backlog', null, 'Fikirler ve istekler. Üstteki önce.'),
      col('Sıradaki', 'queue', 3, 'Giriş: ne yapılacağı belli, hemen başlanabilir.'),
      col('Yapılıyor', 'active', 2, "Giriş: Sıradaki'nin en üstünden çekilir. Çıkış: bitti tanımı sağlandı."),
      col('Bitti', 'done', null, 'Teslim edildi ya da kullanıldı.')
    ],
    yazilim: [
      col('Birikim', 'backlog', null, ''),
      col('Hazır', 'queue', 3, ''),
      col('Geliştirme', 'active', 2, ''),
      col('Gözden geçirme', 'active', 2, ''),
      col('Bitti', 'done', null, '')
    ],
    bos: [
      col('Yapılacak', 'backlog', null, ''),
      col('Yapılıyor', 'active', 3, ''),
      col('Bitti', 'done', null, '')
    ]
  };

  // ---- kimlik uretimi (Math.random yok) ----
  var counter = 0;
  function defaultIdGen(prefix) {
    var s = '';
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
    if (c && typeof c.getRandomValues === 'function') {
      var a = new Uint32Array(2);
      c.getRandomValues(a);
      s = (a[0].toString(36) + a[1].toString(36)).slice(0, 8);
    } else {
      counter++;
      s = (Date.now().toString(36) + counter.toString(36)).slice(-8);
    }
    return prefix + s;
  }

  // ---- yardimcilar ----
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function isInt(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function isStr(x) { return typeof x === 'string'; }
  function isDayString(s) { return isStr(s) && !isNaN(dates.parseDay(s)); }
  function typeRank(t) { return t === 'backlog' ? 0 : t === 'done' ? 2 : 1; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function columnType(board, colId) {
    if (!board) return null;
    var cols = board.columns || [];
    for (var i = 0; i < cols.length; i++) if (cols[i].id === colId) return cols[i].type;
    var rem = board.removedColumns || [];
    for (var j = 0; j < rem.length; j++) if (rem[j].id === colId) return rem[j].type;
    return null;
  }

  // Sutun turu sirasi (I4 ikinci kismi): backlog'lar solda, done'lar sagda.
  function columnOrderOk(columns) {
    var last = 0;
    for (var i = 0; i < columns.length; i++) {
      var r = typeRank(columns[i].type);
      if (r < last) return false;
      last = r;
    }
    return true;
  }

  // ---- olusturucular ----
  function createWorkspace(now) {
    return {
      schema: SCHEMA,
      createdAt: now,
      settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 },
      reviews: {},
      boards: [],
      cards: []
    };
  }

  function createBoard(opts, now, idGen) {
    idGen = idGen || defaultIdGen;
    var tpl = TEMPLATES[opts.template];
    if (!tpl) throw new Error('Bilinmeyen şablon: ' + opts.template);
    var board = {
      id: idGen('b_'),
      name: String(opts.name == null ? '' : opts.name).trim(),
      color: opts.color,
      strictWip: false,
      sample: false,
      archived: false,
      createdAt: now,
      columns: [],
      removedColumns: []
    };
    for (var i = 0; i < tpl.length; i++) {
      board.columns.push({ id: idGen('c_'), name: tpl[i].name, type: tpl[i].type, wipLimit: tpl[i].wipLimit, policy: tpl[i].policy });
    }
    return board;
  }

  function createCard(fields, board, columnId, now, idGen) {
    idGen = idGen || defaultIdGen;
    fields = fields || {};
    return {
      id: idGen('k_'),
      boardId: board.id,
      columnId: columnId,
      title: String(fields.title == null ? '' : fields.title).trim(),
      description: fields.description == null ? '' : fields.description,
      tags: fields.tags ? fields.tags.slice() : [],
      checklist: fields.checklist ? fields.checklist.slice() : [],
      cls: fields.cls || 'standard',
      due: fields.due == null ? null : fields.due,
      blocked: null,
      blocks: [],
      history: [{ col: columnId, at: now }],
      createdAt: now,
      archivedAt: null
    };
  }

  // ---- dogrulama (I1-I8) ----
  function validateWorkspace(obj) {
    var errors = [];
    try {
      check(obj, errors);
    } catch (e) {
      errors.push('Doğrulama sırasında beklenmeyen hata: ' + (e && e.message));
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function check(ws, errors) {
    function err(m) { errors.push(m); }
    if (!isObj(ws)) { err('Çalışma alanı bir nesne olmalı.'); return; }
    if (ws.schema !== SCHEMA) err('schema ' + SCHEMA + ' olmalı.');
    if (!isNum(ws.createdAt)) err('createdAt sayı olmalı.');
    // I7
    var st = ws.settings;
    if (!isObj(st)) err('I7: settings nesne olmalı.');
    else {
      if (!isInt(st.personalWipLimit) || st.personalWipLimit < 1) err('I7: personalWipLimit >= 1 tamsayı olmalı.');
      if (!isInt(st.doneVisibleDays) || st.doneVisibleDays < 1) err('I7: doneVisibleDays >= 1 tamsayı olmalı.');
      if (THEMES.indexOf(st.theme) === -1) err('I7: theme system, light ya da dark olmalı.');
    }
    if (ws.reviews !== undefined && !isObj(ws.reviews)) err('reviews nesne olmalı.');
    if (!Array.isArray(ws.boards)) { err('boards dizi olmalı.'); return; }
    if (!Array.isArray(ws.cards)) { err('cards dizi olmalı.'); return; }

    var boardIds = {}, colIds = {}, cardIds = {};
    var boardMap = {};
    var i, j;
    for (i = 0; i < ws.boards.length; i++) {
      var b = ws.boards[i];
      var bl = 'Pano #' + (i + 1);
      if (!isObj(b)) { err(bl + ' nesne olmalı.'); continue; }
      if (!isStr(b.id) || !b.id) err(bl + ': id metin olmalı.');
      else {
        if (has(boardIds, b.id)) err('I1: pano kimliği yinelendi: ' + b.id);
        boardIds[b.id] = true;
        boardMap[b.id] = b;
      }
      if (!isStr(b.name)) err(bl + ': name metin olmalı.');
      if (!isStr(b.color)) err(bl + ': color metin olmalı.');
      if (b.strictWip !== undefined && typeof b.strictWip !== 'boolean') err(bl + ': strictWip mantıksal olmalı.');
      if (b.archived !== undefined && typeof b.archived !== 'boolean') err(bl + ': archived mantıksal olmalı.');
      if (b.sample !== undefined && typeof b.sample !== 'boolean') err(bl + ': sample mantıksal olmalı.');
      if (b.removedColumns !== undefined && !Array.isArray(b.removedColumns)) err(bl + ': removedColumns dizi olmalı.');
      if (!Array.isArray(b.columns)) { err(bl + ': columns dizi olmalı.'); continue; }
      var hasDone = false, ordered = true, lastRank = 0;
      for (j = 0; j < b.columns.length; j++) {
        var c = b.columns[j];
        var cl = bl + ' sütun #' + (j + 1);
        if (!isObj(c)) { err(cl + ' nesne olmalı.'); ordered = false; continue; }
        if (!isStr(c.id) || !c.id) err(cl + ': id metin olmalı.');
        else {
          if (has(colIds, c.id)) err('I1: sütun kimliği yinelendi: ' + c.id);
          colIds[c.id] = true;
        }
        if (!isStr(c.name)) err(cl + ': name metin olmalı.');
        if (c.policy !== undefined && !isStr(c.policy)) err(cl + ': policy metin olmalı.');
        if (COLUMN_TYPES.indexOf(c.type) === -1) { err(cl + ': geçersiz tür.'); ordered = false; continue; }
        if (c.type === 'done') hasDone = true;
        var r = typeRank(c.type);
        if (r < lastRank) ordered = false;
        lastRank = r;
        // I5
        if (c.wipLimit !== undefined && c.wipLimit !== null) {
          if (!isInt(c.wipLimit) || c.wipLimit < 1) err('I5: wipLimit null ya da >= 1 tamsayı olmalı (' + cl + ').');
          else if (c.type === 'backlog' || c.type === 'done') err('I5: ' + c.type + ' sütununda wipLimit null olmalı (' + cl + ').');
        }
      }
      if (!hasDone) err('I4: ' + bl + ' en az bir done sütunu içermeli.');
      if (!ordered) err('I4: ' + bl + ' sütun türü sırası bozuk (backlog solda, done sağda).');
      var rem = Array.isArray(b.removedColumns) ? b.removedColumns : [];
      for (j = 0; j < rem.length; j++) {
        var rc = rem[j];
        if (!isObj(rc) || !isStr(rc.id) || COLUMN_TYPES.indexOf(rc.type) === -1) { err(bl + ': removedColumns girişi geçersiz.'); continue; }
        if (has(colIds, rc.id)) err('I1: sütun kimliği yinelendi: ' + rc.id);
        colIds[rc.id] = true;
      }
    }

    for (i = 0; i < ws.cards.length; i++) {
      var k = ws.cards[i];
      var kl = 'Kart #' + (i + 1);
      if (!isObj(k)) { err(kl + ' nesne olmalı.'); continue; }
      if (!isStr(k.id) || !k.id) err(kl + ': id metin olmalı.');
      else {
        kl = 'Kart ' + k.id;
        if (has(cardIds, k.id)) err('I1: kart kimliği yinelendi: ' + k.id);
        cardIds[k.id] = true;
      }
      // I6
      if (!isStr(k.title) || k.title.length === 0 || k.title !== k.title.trim()) err('I6: ' + kl + ' başlığı boş olmayan, kırpılmış metin olmalı.');
      if (CLASSES.indexOf(k.cls) === -1) err('I6: ' + kl + ' cls geçersiz.');
      if (k.due !== null && k.due !== undefined && !isDayString(k.due)) err('I6: ' + kl + ' due null ya da YYYY-MM-DD olmalı.');
      if (k.description !== undefined && !isStr(k.description)) err(kl + ': description metin olmalı.');
      if (k.tags !== undefined && (!Array.isArray(k.tags) || k.tags.some(function (t) { return !isStr(t); }))) err(kl + ': tags metin dizisi olmalı.');
      if (k.checklist !== undefined) {
        if (!Array.isArray(k.checklist) || k.checklist.some(function (t) { return !isObj(t) || !isStr(t.id) || !isStr(t.text) || typeof t.done !== 'boolean'; })) err(kl + ': checklist geçersiz.');
      }
      if (!isNum(k.createdAt)) err(kl + ': createdAt sayı olmalı.');
      if (k.archivedAt !== undefined && k.archivedAt !== null && !isNum(k.archivedAt)) err(kl + ': archivedAt null ya da sayı olmalı.');
      // I8
      if (k.blocked !== undefined && k.blocked !== null) {
        if (!isObj(k.blocked) || !isStr(k.blocked.reason) || !isNum(k.blocked.since)) err('I8: ' + kl + ' blocked null ya da {reason, since} olmalı.');
      }
      if (k.blocks !== undefined) {
        if (!Array.isArray(k.blocks)) err('I8: ' + kl + ' blocks dizi olmalı.');
        else for (j = 0; j < k.blocks.length; j++) {
          var bk = k.blocks[j];
          if (!isObj(bk) || !isStr(bk.reason) || !isNum(bk.from) || !isNum(bk.to)) err('I8: ' + kl + ' blocks[' + j + '] geçersiz.');
          else if (bk.from > bk.to) err('I8: ' + kl + ' blocks[' + j + '] from <= to olmalı.');
        }
      }
      // I2
      var board = isStr(k.boardId) && has(boardMap, k.boardId) ? boardMap[k.boardId] : null;
      if (!board) { err('I2: ' + kl + ' var olmayan bir panoya işaret ediyor.'); continue; }
      var live = Array.isArray(board.columns) ? board.columns : [];
      var inBoard = live.some(function (c2) { return isObj(c2) && c2.id === k.columnId; });
      if (!inBoard) err('I2: ' + kl + ' panonun sütunlarında olmayan bir sütuna işaret ediyor.');
      // I3
      var h = k.history;
      if (!Array.isArray(h) || h.length === 0) { err('I3: ' + kl + ' geçmişi boş olmamalı.'); continue; }
      var known = {};
      live.forEach(function (c2) { if (isObj(c2)) known[c2.id] = true; });
      (Array.isArray(board.removedColumns) ? board.removedColumns : []).forEach(function (c2) { if (isObj(c2)) known[c2.id] = true; });
      for (j = 0; j < h.length; j++) {
        var e = h[j];
        if (!isObj(e) || !isStr(e.col) || !isNum(e.at)) { err('I3: ' + kl + ' geçmiş[' + j + '] geçersiz.'); continue; }
        if (!has(known, e.col)) err('I3: ' + kl + ' geçmişinde bilinmeyen sütun: ' + e.col);
        if (j > 0 && isObj(h[j - 1]) && isNum(h[j - 1].at)) {
          if (e.at < h[j - 1].at) err('I3: ' + kl + ' geçmiş zamanları azalıyor.');
          if (e.col === h[j - 1].col) err('I3: ' + kl + ' geçmişinde ardışık aynı sütun.');
        }
      }
      if (isObj(h[0]) && h[0].at !== k.createdAt) err('I3: ' + kl + ' history[0].at createdAt\'a eşit olmalı.');
      var lastE = h[h.length - 1];
      if (isObj(lastE) && lastE.col !== k.columnId) err('I3: ' + kl + ' son geçmiş girişi kartın sütunu olmalı.');
    }
  }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // Eksik istege bagli alanlari tamamlar (yerinde). Bozuk yapilara dokunmaz; dogrulama yakalar.
  function arr(x) { return Array.isArray(x) ? x : []; }
  function normalize(ws) {
    if (!isObj(ws.reviews)) ws.reviews = {};
    arr(ws.boards).forEach(function (b) {
      if (!isObj(b)) return;
      if (b.removedColumns === undefined) b.removedColumns = [];
      if (b.strictWip === undefined) b.strictWip = false;
      if (b.archived === undefined) b.archived = false;
      if (b.sample === undefined) b.sample = false;
      arr(b.columns).forEach(function (c) {
        if (!isObj(c)) return;
        if (c.wipLimit === undefined) c.wipLimit = null;
        if (c.policy === undefined) c.policy = '';
      });
    });
    arr(ws.cards).forEach(function (k) {
      if (!isObj(k)) return;
      if (k.description === undefined) k.description = '';
      if (k.tags === undefined) k.tags = [];
      if (k.checklist === undefined) k.checklist = [];
      if (k.due === undefined) k.due = null;
      if (k.blocked === undefined) k.blocked = null;
      if (k.blocks === undefined) k.blocks = [];
      if (k.archivedAt === undefined) k.archivedAt = null;
    });
  }

  function migrate(obj) {
    var copy;
    try { copy = clone(obj); } catch (e) { return { ok: false, errors: ['Veri JSON olarak okunamadı.'] }; }
    if (!isObj(copy)) return { ok: false, errors: ['Çalışma alanı bir nesne olmalı.'] };
    if (typeof copy.schema !== 'number') return { ok: false, errors: ['schema alanı yok.'] };
    if (copy.schema > SCHEMA) return { ok: false, errors: ['Bu yedek daha yeni bir sürümden (schema ' + copy.schema + '); bu sürüm schema ' + SCHEMA + ' okur.'] };
    if (copy.schema !== SCHEMA) return { ok: false, errors: ['Desteklenmeyen schema: ' + copy.schema + '.'] };
    try { normalize(copy); } catch (e) { return { ok: false, errors: ['Veri yapısı bozuk.'] }; }
    var v = validateWorkspace(copy);
    if (!v.ok) return { ok: false, errors: v.errors };
    return { ok: true, workspace: copy };
  }

  // doneAt < startOfDay(addDays(now, -(doneVisibleDays-1))) olan arsivlenmemis kartlari arsivler.
  function sweepDone(ws, now) {
    var M = metrics();
    var days = ws.settings && ws.settings.doneVisibleDays;
    var limit = dates.startOfDay(dates.addDays(now, -((days || 14) - 1)));
    var boards = {};
    ws.boards.forEach(function (b) { boards[b.id] = b; });
    var changed = false;
    var cards = ws.cards.map(function (c) {
      if (c.archivedAt != null) return c;
      var b = boards[c.boardId];
      if (!b) return c;
      var d = M.doneAt(c, b);
      if (d != null && d < limit) {
        changed = true;
        var n = Object.assign({}, c);
        n.archivedAt = now;
        return n;
      }
      return c;
    });
    return Object.assign({}, ws, { cards: changed ? cards : ws.cards.slice() });
  }

  return {
    SCHEMA: SCHEMA, PALETTE: PALETTE, TEMPLATES: TEMPLATES,
    COLUMN_TYPES: COLUMN_TYPES, CLASSES: CLASSES, THEMES: THEMES,
    createWorkspace: createWorkspace, createBoard: createBoard, createCard: createCard,
    validateWorkspace: validateWorkspace, migrate: migrate, sweepDone: sweepDone,
    columnType: columnType, columnOrderOk: columnOrderOk, isDayString: isDayString, defaultIdGen: defaultIdGen
  };
});
