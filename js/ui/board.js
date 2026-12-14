/* Akış · pano ekranı (Akis.views.board)
 *
 * Akis.ui.boardHeader(ctx, board, activeTab)  → Node   (Görev 6'nın ölçümler ekranı da kullanır)
 *   [data-tab="board"|"metrics"|"archive"], aria-current="page", [data-action="board-settings"]
 * Akis.ui.boardSettings(ctx, board)           → pano ayarları penceresi (kind "board-settings")
 *
 * Çizim: kabuk her mağaza değişiminde render(rootEl, ctx) çağırır; içerik baştan kurulur,
 * odak ve kaydırma kabukta geri verilir. Filtre, kart ekleme durumu ve açık panel modül düzeyinde tutulur.
 * Sayılar (WIP, yaş, risk) yalnız Akis.metrics'ten gelir.
 */
(function (root) {
  var A = root.Akis;
  var ui = A.ui;
  var h = ui.h;
  var fmt = ui.fmt;
  var metrics = A.metrics;

  var TYPE_LABELS = { backlog: 'Birikim', queue: 'Kuyruk', active: 'Aktif', done: 'Bitti' };
  var TYPE_HINTS = {
    backlog: 'Henüz söz verilmemiş işler. Taahhüt çizgisinin solunda kalır.',
    queue: 'Taahhüt edilmiş, başlamayı bekleyen işler. WIP sınırı konabilir.',
    active: 'Üzerinde çalışılan işler. WIP sınırı konabilir.',
    done: 'Biten işler. Belirli gün sonra kendiliğinden arşivlenir.'
  };
  var COLOR_LABELS = { slate: 'Gri', red: 'Kırmızı', amber: 'Kehribar', green: 'Yeşil', teal: 'Camgöbeği', blue: 'Mavi', violet: 'Mor', pink: 'Pembe' };
  var PALETTE = ['slate', 'red', 'amber', 'green', 'teal', 'blue', 'violet', 'pink'];

  var st = {
    boardId: null, q: '', tag: '', cls: '', blocked: false,
    add: null,            // { colId, text }
    root: null, ctx: null, index: {}, deferred: false
  };

  function lc(s) { return String(s || '').toLocaleLowerCase('tr'); }
  function tabHash(boardId, tab) {
    var base = '#/pano/' + encodeURIComponent(boardId);
    return tab === 'metrics' ? base + '/olcumler' : tab === 'archive' ? base + '/arsiv' : base;
  }
  function getBoard(ws, id) {
    for (var i = 0; i < ws.boards.length; i++) if (ws.boards[i].id === id) return ws.boards[i];
    return null;
  }
  function esc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  // ---------- ortak başlık ----------
  function boardHeader(ctx, board, active) {
    var tabs = [['board', 'Pano'], ['metrics', 'Ölçümler'], ['archive', 'Arşiv']];
    return h('header.board-head', { 'data-role': 'board-header' },
      h('div.board-head__title', null,
        h('span.board-head__dot', { style: { background: 'var(--board-' + (board.color || 'slate') + ')' }, 'aria-hidden': 'true' }),
        h('h1', { title: board.name }, board.name),
        board.archived ? h('span.badge', null, 'Arşivde') : null),
      h('button.btn.btn--sm', {
        type: 'button', 'data-action': 'board-settings', onclick: function () { boardSettings(ctx, board); }
      }, ui.icon('menu'), 'Pano ayarları'),
      h('nav.tabs', { 'aria-label': 'Pano bölümleri' }, tabs.map(function (t) {
        return h('a.tab', {
          href: tabHash(board.id, t[0]), 'data-tab': t[0], 'aria-current': t[0] === active ? 'page' : null
        }, t[1]);
      })));
  }

  // ---------- pano ayarları ----------
  function boardSettings(ctx, board) {
    var live = getBoard(ctx.store.getState(), board.id) || board;
    var color = live.color || 'slate';
    var name = h('input.input', { type: 'text', value: live.name, 'data-role': 'settings-name', maxlength: '80' });
    var swatches = h('div.swatches', { role: 'radiogroup', 'aria-label': 'Pano rengi' }, PALETTE.map(function (c) {
      var b = h('button.swatch', {
        type: 'button', role: 'radio', 'aria-checked': c === color ? 'true' : 'false', 'aria-label': COLOR_LABELS[c], title: COLOR_LABELS[c],
        'data-color': c, style: { '--swatch': 'var(--board-' + c + ')' }
      });
      b.addEventListener('click', function () {
        color = c;
        Array.prototype.forEach.call(swatches.children, function (x) { x.setAttribute('aria-checked', x.getAttribute('data-color') === c ? 'true' : 'false'); });
      });
      return b;
    }));
    var strict = h('input', { type: 'checkbox', checked: !!live.strictWip, id: 'bs-strict' });
    var strictRow = h('div.check-row', null, strict,
      h('label', { for: 'bs-strict' }, h('strong', null, 'Katı WIP'), h('br'),
        h('span.hint', null, 'Açıkken sınırı aşan taşıma onay ister ("Yine de taşı"). Kapalıyken yalnız uyarır.')));
    var archBtn = h('button.btn', { type: 'button', 'data-action': 'archive-board' }, ui.icon('archive'), live.archived ? 'Arşivden çıkar' : 'Panoyu arşivle');
    var delBtn = h('button.btn.btn--danger', { type: 'button', 'data-action': 'delete-board' }, ui.icon('trash'), 'Panoyu sil');
    var dlg = ui.dialog({
      kind: 'board-settings', title: 'Pano ayarları',
      body: h('div', { style: 'display:flex;flex-direction:column;gap:var(--space-4)' },
        ui.field('Pano adı', name), h('div.field', null, h('span.label', null, 'Renk'), swatches), strictRow,
        h('div.row.row--wrap', null, archBtn, delBtn)),
      actions: [
        { action: 'cancel', label: 'Vazgeç' },
        {
          action: 'save', label: 'Kaydet', variant: 'primary',
          onClick: function () {
            var nm = name.value.trim();
            if (!nm) { ui.toast({ text: 'Pano adı boş olamaz.', kind: 'error', code: 'EMPTY_TITLE' }); return false; }
            var patch = {};
            if (nm !== live.name) patch.name = nm;
            if (color !== (live.color || 'slate')) patch.color = color;
            if (strict.checked !== !!live.strictWip) patch.strictWip = strict.checked;
            if (!Object.keys(patch).length) return true;
            var r = ctx.dispatch({ type: 'board/update', boardId: live.id, patch: patch }, { success: 'Pano ayarları kaydedildi.' });
            return r.ok ? true : false;
          }
        }
      ],
      initialFocus: name
    });
    archBtn.addEventListener('click', function () {
      var to = !live.archived;
      var r = ctx.dispatch({ type: 'board/update', boardId: live.id, patch: { archived: to } }, { success: to ? 'Pano arşivlendi.' : 'Pano arşivden çıkarıldı.' });
      if (r.ok) dlg.close('archive');
    });
    delBtn.addEventListener('click', function () {
      var count = ctx.store.getState().cards.filter(function (c) { return c.boardId === live.id; }).length;
      ui.dialog.confirm({
        kind: 'confirm-delete', title: 'Panoyu sil',
        text: '"' + live.name + '" panosu ve ' + count + ' kartı silinir. Geri al ile döndürebilirsin.', confirmLabel: 'Panoyu sil', danger: true
      }).then(function (yes) {
        if (!yes) return;
        var r = ctx.dispatch({ type: 'board/delete', boardId: live.id }, { success: 'Pano silindi.' });
        if (r.ok) { dlg.close('deleted'); ctx.navigate('#/genel'); }
      });
    });
    return dlg;
  }

  // ---------- sütun penceresi ----------
  function columnDialog(ctx, board, col) {
    var editing = !!col;
    var type = col ? col.type : 'active';
    var name = h('input.input', { type: 'text', value: col ? col.name : '', 'data-role': 'column-name', maxlength: '60' });
    var typeSel = h('select.select', { 'data-role': 'column-type' }, ['backlog', 'queue', 'active', 'done'].map(function (t) {
      return h('option', { value: t, selected: t === type }, TYPE_LABELS[t]);
    }));
    var hint = h('span.hint', null, TYPE_HINTS[type]);
    var limit = h('input.input', {
      type: 'number', min: '1', step: '1', 'data-role': 'column-limit',
      value: col && col.wipLimit != null ? String(col.wipLimit) : '', placeholder: 'Sınır yok'
    });
    var policy = h('textarea.textarea', { rows: '3', 'data-role': 'column-policy', value: col ? col.policy || '' : '', placeholder: 'Bu sütuna girmenin / çıkmanın ölçütü' });
    function syncType() {
      var t = typeSel.value;
      hint.textContent = TYPE_HINTS[t];
      var ok = t === 'queue' || t === 'active';
      limit.disabled = !ok;
      if (!ok) limit.value = '';
    }
    typeSel.addEventListener('change', syncType);
    syncType();

    var extra = null;
    if (editing) {
      var idx = board.columns.indexOf(col);
      var left = h('button.btn', { type: 'button', 'data-action': 'move-left', disabled: idx === 0 }, 'Sola taşı');
      var right = h('button.btn', { type: 'button', 'data-action': 'move-right', disabled: idx === board.columns.length - 1 }, 'Sağa taşı');
      var del = h('button.btn.btn--danger', { type: 'button', 'data-action': 'delete-column' }, ui.icon('trash'), 'Sütunu sil');
      extra = h('div.row.row--wrap', null, left, right, del);
      left.addEventListener('click', function () { moveCol(-1); });
      right.addEventListener('click', function () { moveCol(1); });
      del.addEventListener('click', function () { deleteColumn(); });
    }
    function moveCol(d) {
      var r = ctx.dispatch({ type: 'column/move', boardId: board.id, columnId: col.id, toIndex: board.columns.indexOf(col) + d });
      if (r.ok) dlg.close('moved');
    }
    function deleteColumn() {
      var ws = ctx.store.getState();
      var n = ws.cards.filter(function (c) { return c.boardId === board.id && c.columnId === col.id; }).length;
      var others = board.columns.filter(function (c) { return c.id !== col.id; });
      if (!n) {
        ui.dialog.confirm({ kind: 'confirm-delete', title: 'Sütunu sil', text: '"' + col.name + '" sütunu silinir.', confirmLabel: 'Sütunu sil', danger: true }).then(function (yes) {
          if (!yes) return;
          var r = ctx.dispatch({ type: 'column/delete', boardId: board.id, columnId: col.id }, { success: 'Sütun silindi.' });
          if (r.ok) dlg.close('deleted');
        });
        return;
      }
      if (!others.length) { ui.toast({ text: 'Kartların taşınacağı başka sütun yok.', kind: 'error', code: 'COLUMN_NOT_EMPTY' }); return; }
      var pos = board.columns.indexOf(col);
      var def = others[Math.max(0, Math.min(pos - 1, others.length - 1))];
      var sel = h('select.select', { 'data-role': 'move-cards-to' }, others.map(function (c) { return h('option', { value: c.id, selected: c.id === def.id }, c.name); }));
      ui.dialog({
        kind: 'confirm-delete', title: 'Sütunu sil',
        body: h('div', { style: 'display:flex;flex-direction:column;gap:var(--space-3)' },
          h('p', null, '"' + col.name + '" sütununda ' + n + ' kart var (arşivdekiler dahil). Silmeden önce kartların gideceği sütunu seç.'),
          ui.field('Kartlar şuraya taşınsın', sel)),
        actions: [
          { action: 'cancel', label: 'Vazgeç' },
          {
            action: 'confirm', label: 'Taşı ve sil', variant: 'danger',
            onClick: function () {
              var r = ctx.dispatch({ type: 'column/delete', boardId: board.id, columnId: col.id, moveCardsTo: sel.value }, { success: 'Sütun silindi, kartlar taşındı.' });
              if (r.ok) { dlg.close('deleted'); return true; }
              return false;
            }
          }
        ]
      });
    }
    var dlg = ui.dialog({
      kind: editing ? 'column-settings' : 'column-add', title: editing ? 'Sütun ayarları' : 'Sütun ekle',
      body: h('div', { style: 'display:flex;flex-direction:column;gap:var(--space-3)' },
        ui.field('Ad', name), ui.field('Tür', typeSel, null), hint,
        ui.field('WIP sınırı', limit, 'Boş bırakırsan sınır yok. Yalnız kuyruk ve aktif sütunlarda.'),
        ui.field('Politika', policy, 'Sütunun başlığında görünür.'), extra),
      actions: [
        { action: 'cancel', label: 'Vazgeç' },
        {
          action: 'save', label: editing ? 'Kaydet' : 'Ekle', variant: 'primary',
          onClick: function () {
            var nm = name.value.trim();
            if (!nm) { ui.toast({ text: 'Sütun adı boş olamaz.', kind: 'error', code: 'EMPTY_TITLE' }); return false; }
            var t = typeSel.value;
            var lim = limit.value.trim() === '' ? null : Number(limit.value);
            if (lim !== null && (!isFinite(lim) || lim < 1 || Math.floor(lim) !== lim)) {
              ui.toast({ text: 'WIP sınırı 1 ya da daha büyük bir tamsayı olmalı.', kind: 'error', code: 'INVALID_PATCH' }); return false;
            }
            var r;
            if (editing) {
              var patch = { name: nm, type: t, policy: policy.value };
              if (t === 'queue' || t === 'active') patch.wipLimit = lim;
              r = ctx.dispatch({ type: 'column/update', boardId: board.id, columnId: col.id, patch: patch }, { success: 'Sütun güncellendi.' });
            } else {
              var a = { type: 'column/add', boardId: board.id, name: nm, columnType: t, policy: policy.value };
              if ((t === 'queue' || t === 'active') && lim !== null) a.wipLimit = lim;
              r = ctx.dispatch(a, { success: 'Sütun eklendi.' });
            }
            return r.ok ? true : false;
          }
        }
      ],
      initialFocus: name
    });
    return dlg;
  }

  // ---------- kart ekleme ----------
  function fillAdd(wrap, ctx, board, col) {
    ui.clear(wrap);
    if (!st.add || st.add.colId !== col.id) {
      wrap.appendChild(h('button.btn.btn--ghost.btn--sm', {
        type: 'button', 'data-action': 'add-card', 'data-column-id': col.id,
        onclick: function () { openAdd(col.id); }
      }, ui.icon('plus'), 'Kart ekle'));
      return;
    }
    var input = h('input.input', {
      type: 'text', value: st.add.text || '', placeholder: 'Kartın başlığı, Enter', maxlength: '200',
      'data-role': 'new-card-input', 'data-column-id': col.id, 'data-focus-key': 'newcard:' + col.id, 'aria-label': col.name + ' sütununa yeni kart'
    });
    function submit() {
      var t = input.value.trim();
      if (!t) return;
      input.value = ''; st.add.text = '';
      ctx.dispatchStrict({ type: 'card/add', boardId: board.id, columnId: col.id, title: t }).then(function (r) {
        if (r && r.ok && r.id && st.root) {
          var el = st.root.querySelector('[data-card-id="' + esc(r.id) + '"]');
          if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } else if (r && !r.ok) { input.value = t; if (st.add) st.add.text = t; }
      });
    }
    input.addEventListener('input', function () { if (st.add) st.add.text = input.value; });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); st.add = null; fillAdd(wrap, ctx, board, col); var b = wrap.querySelector('[data-action="add-card"]'); if (b) b.focus(); }
    });
    wrap.appendChild(input);
    wrap.appendChild(h('div.column__add-row', null,
      h('button.btn.btn--primary.btn--sm', { type: 'button', onclick: function () { submit(); input.focus(); } }, 'Ekle'),
      h('button.btn.btn--ghost.btn--sm', {
        type: 'button', onclick: function () { st.add = null; fillAdd(wrap, ctx, board, col); }
      }, 'Kapat')));
  }

  function openAdd(colId) {
    if (!st.root || !st.ctx) return;
    var ws = st.ctx.store.getState();
    var board = getBoard(ws, st.boardId);
    if (!board) return;
    var prev = st.add && st.add.colId;
    st.add = { colId: colId, text: (st.add && st.add.colId === colId) ? st.add.text : '' };
    [prev, colId].forEach(function (id) {
      if (!id) return;
      var col = board.columns.filter(function (c) { return c.id === id; })[0];
      var wrap = st.root.querySelector('[data-add-footer="' + esc(id) + '"]');
      if (col && wrap) fillAdd(wrap, st.ctx, board, col);
    });
    var inp = st.root.querySelector('[data-role="new-card-input"][data-column-id="' + esc(colId) + '"]');
    if (inp) {
      inp.focus();
      if (inp.scrollIntoView) inp.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  // ---------- filtre ----------
  function applyFilter() {
    if (!st.root) return;
    var q = lc(st.q).trim();
    var active = !!(q || st.tag || st.cls || st.blocked);
    var shown = 0, total = 0;
    var els = st.root.querySelectorAll('.board__inner [data-card-id]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var c = st.index[el.getAttribute('data-card-id')];
      var ok = true;
      if (c) {
        if (q && c.text.indexOf(q) === -1) ok = false;
        if (ok && st.tag && c.tags.indexOf(st.tag) === -1) ok = false;
        if (ok && st.cls && c.cls !== st.cls) ok = false;
        if (ok && st.blocked && !c.blocked) ok = false;
      }
      if (ok) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
      total++; if (ok) shown++;
    }
    var out = st.root.querySelector('[data-role="filter-count"]');
    if (out) out.textContent = active ? shown + ' / ' + total + ' kart gösteriliyor' : '';
  }

  // ---------- sürükle-bırak: bırakma yeri → toIndex ----------
  function columnCards(ws, boardId, colId) {
    return ws.cards.filter(function (c) { return c.boardId === boardId && c.columnId === colId && c.archivedAt == null; });
  }
  function onDrop(info) {
    var ctx = st.ctx;
    if (!ctx) return;
    var ws = ctx.store.getState();
    var board = getBoard(ws, st.boardId);
    if (!board) return;
    var card = ws.cards.filter(function (c) { return c.id === info.cardId; })[0];
    if (!card) return;
    var full = columnCards(ws, board.id, info.columnId);
    var origIdx = full.indexOf(card);
    var list = full.filter(function (c) { return c.id !== card.id; });
    var toIndex;
    if (info.beforeCardId) {
      toIndex = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === info.beforeCardId) { toIndex = i; break; }
      if (toIndex < 0) toIndex = undefined;
    } else {
      var isExp = info.lane === 'expedite';
      var last = -1;
      for (var j = 0; j < list.length; j++) if ((list[j].cls === 'expedite') === isExp) last = j;
      toIndex = last >= 0 ? last + 1 : (isExp ? 0 : undefined);
    }
    if (origIdx >= 0) {
      var eff = toIndex === undefined ? list.length : toIndex;
      if (eff === origIdx) return;
    }
    var a = { type: 'card/move', cardId: card.id, toColumnId: info.columnId };
    if (toIndex !== undefined) a.toIndex = toIndex;
    ctx.dispatchStrict(a, { success: 'Kart taşındı.' });
  }

  // ---------- çizim ----------
  function emptyBoard(ctx) {
    return h('div.view-placeholder', { 'data-view': 'board', 'data-role': 'board-missing' },
      h('div.empty', null, ui.icon('inbox', 'empty__icon'), h('div.empty__title', null, 'Pano bulunamadı'),
        h('p.empty__text', null, 'Bu pano silinmiş ya da hiç var olmamış olabilir.'),
        h('a.btn', { href: '#/genel' }, 'Genel bakışa dön')));
  }

  function buildColumns(ctx, ws, board, env) {
    var cols = board.columns;
    var n = cols.length;
    var byCol = {};
    cols.forEach(function (c) { byCol[c.id] = []; });
    var hasLane = false;
    for (var i = 0; i < ws.cards.length; i++) {
      var c = ws.cards[i];
      if (c.boardId !== board.id || c.archivedAt != null) continue;
      if (byCol[c.columnId]) byCol[c.columnId].push(c);
      if (c.cls === 'expedite') hasLane = true;
    }
    var k = 0;
    cols.forEach(function (c, idx) { if (c.type === 'backlog') k = idx + 1; });

    var inner = h('div.board__inner' + (hasLane ? '.has-lane' : ''), { style: { '--n': n } });
    var heads = [], lanes = [], bodies = [];
    st.index = {};

    cols.forEach(function (col, idx) {
      var list = byCol[col.id];
      var count = list.length;
      var limit = col.wipLimit == null ? null : col.wipLimit;
      var over = limit !== null && count > limit;
      var wip = h('span', {
        class: 'wip' + (over ? ' wip--over' : ''), 'data-role': 'wip', 'data-count': count, 'data-limit': limit === null ? null : limit,
        'data-over': over ? 'true' : 'false',
        title: limit === null ? count + ' kart' : (over ? count + ' kart var; sınır ' + limit + ' aşıldı.' : count + ' kart, sınır ' + limit + '.')
      }, limit === null ? String(count) : count + '/' + limit);
      heads.push(h('div.column-head-cell', {
        'data-role': 'column-head', 'data-column-id': col.id, 'data-type': col.type, style: { gridColumn: idx + 1 }
      },
        h('div.column-head', null,
          h('button.column-head__name', {
            type: 'button', title: TYPE_LABELS[col.type] + ' sütunu: ayarlar için tıkla', onclick: function () { columnDialog(ctx, board, col); }
          }, col.name),
          wip,
          h('button.icon-btn', {
            type: 'button', 'data-action': 'column-menu', 'data-column-id': col.id, 'aria-label': col.name + ' sütun ayarları', title: 'Sütun ayarları',
            onclick: function () { columnDialog(ctx, board, col); }
          }, ui.svg('svg', { viewBox: '0 0 16 16', width: '16', height: '16', fill: 'currentColor', 'aria-hidden': 'true' },
            ui.svg('circle', { cx: '3', cy: '8', r: '1.4' }), ui.svg('circle', { cx: '8', cy: '8', r: '1.4' }), ui.svg('circle', { cx: '13', cy: '8', r: '1.4' })))),
        h('div.column-policy', { 'data-role': 'policy' }, col.policy || '')));

      var std = [], exp = [];
      list.forEach(function (card) {
        var el = ui.card.build(card, env);
        (card.cls === 'expedite' ? exp : std).push(el);
        st.index[card.id] = {
          text: lc(card.title + ' ' + (card.description || '') + ' ' + (card.tags || []).join(' ') + ' ' + (card.checklist || []).map(function (t) { return t.text; }).join(' ')),
          tags: card.tags || [], cls: card.cls, blocked: !!card.blocked
        };
      });
      if (hasLane) {
        lanes.push(h('div.lane-cell', {
          'data-dropzone': '', 'data-column-id': col.id, 'data-lane': 'expedite', 'data-label': 'Acil kulvarı', style: { gridColumn: idx + 1 }
        }, exp));
      }
      var addWrap = h('div.column__add', { 'data-add-footer': col.id });
      fillAdd(addWrap, ctx, board, col);
      bodies.push(h('section.column', {
        'data-column-id': col.id, 'data-type': col.type, style: { gridColumn: idx + 1 }, 'aria-label': col.name
      },
        h('div.column-body.zone', { 'data-dropzone': '', 'data-column-id': col.id, 'data-lane': 'standard', 'data-keep-scroll': 'zone:' + col.id }, std),
        addWrap));
    });

    heads.forEach(function (x) { inner.appendChild(x); });
    lanes.forEach(function (x) { inner.appendChild(x); });
    bodies.forEach(function (x) { inner.appendChild(x); });
    if (k > 0 && k < n) {
      inner.style.setProperty('--k', k);
      inner.appendChild(h('div.commitment', { 'data-role': 'commitment', title: 'Taahhüt çizgisi: solundakiler henüz söz verilmemiş işler, sağına geçen iş taahhüt edilmiş sayılır.' },
        h('span.commitment__label', null, 'Taahhüt')));
    }
    return inner;
  }

  function render(rootEl, ctx) {
    st.root = rootEl; st.ctx = ctx;
    if (ui.dnd.isActive()) {
      if (!st.deferred) {
        st.deferred = true;
        ui.dnd.onIdle(function () {
          st.deferred = false;
          if (st.root && st.root.isConnected && st.ctx) render(st.root, st.ctx);
        });
      }
      return;
    }
    var ws = ctx.store.getState();
    var board = getBoard(ws, ctx.boardId);
    ui.clear(rootEl);
    if (!board) { rootEl.appendChild(emptyBoard(ctx)); return; }
    if (st.boardId !== board.id) {
      st.boardId = board.id; st.q = ''; st.tag = ''; st.cls = ''; st.blocked = false; st.add = null;
      ui.drawer.reset();
    }
    var now = ctx.now();
    var env = { board: board, now: now, stats: metrics.cycleStats(ws, board.id, now, 90) };

    var tags = {};
    ws.cards.forEach(function (c) { if (c.boardId === board.id && c.archivedAt == null) (c.tags || []).forEach(function (t) { tags[t] = true; }); });
    var tagList = Object.keys(tags).sort(function (a, b) { return a.localeCompare(b, 'tr'); });
    if (st.tag && !tags[st.tag]) st.tag = '';

    var search = h('input.input.board__search', {
      type: 'search', 'data-role': 'search', 'data-focus-key': 'search', value: st.q, placeholder: 'Ara ( / )', 'aria-label': 'Kartlarda ara'
    });
    search.addEventListener('input', function () { st.q = search.value; applyFilter(); });
    search.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && search.value) { e.preventDefault(); e.stopPropagation(); search.value = ''; st.q = ''; applyFilter(); }
    });
    var clsSel = h('select.select', { 'data-role': 'filter-cls', 'aria-label': 'Hizmet sınıfına göre süz' },
      h('option', { value: '', selected: !st.cls }, 'Tüm sınıflar'),
      ['expedite', 'fixed', 'standard', 'intangible'].map(function (c) { return h('option', { value: c, selected: st.cls === c }, ui.card.CLASS_LABELS[c]); }));
    clsSel.addEventListener('change', function () { st.cls = clsSel.value; applyFilter(); });
    var tagSel = tagList.length ? h('select.select', { 'data-role': 'filter-tag', 'aria-label': 'Etikete göre süz' },
      h('option', { value: '', selected: !st.tag }, 'Tüm etiketler'),
      tagList.map(function (t) { return h('option', { value: t, selected: st.tag === t }, t); })) : null;
    if (tagSel) tagSel.addEventListener('change', function () { st.tag = tagSel.value; applyFilter(); });
    var blockedChip = h('button.chip', { type: 'button', 'data-role': 'filter-blocked', 'aria-pressed': st.blocked ? 'true' : 'false' }, ui.icon('lock'), 'Yalnız engelli');
    blockedChip.addEventListener('click', function () {
      st.blocked = !st.blocked;
      blockedChip.setAttribute('aria-pressed', st.blocked ? 'true' : 'false');
      applyFilter();
    });

    var empty = !ws.cards.some(function (c) { return c.boardId === board.id && c.archivedAt == null; });
    var scroll = h('div.board__scroll', { 'data-role': 'board-scroll' }, buildColumns(ctx, ws, board, env));
    ui.dnd.attach(scroll, { onDrop: onDrop });

    var view = h('div.board', { 'data-view': 'board', 'data-board-id': board.id },
      boardHeader(ctx, board, 'board'),
      h('div.board__tools', { 'data-role': 'board-tools' },
        search, clsSel, tagSel, blockedChip,
        h('span.board__count', { 'data-role': 'filter-count', 'aria-live': 'polite' }),
        h('span', { style: 'flex:1' }),
        h('button.btn.btn--sm', { type: 'button', 'data-action': 'add-column', onclick: function () { columnDialog(ctx, board, null); } }, ui.icon('plus'), 'Sütun ekle')),
      empty ? h('div.board__empty', { 'data-role': 'board-empty' }, h('div.empty', null,
        ui.icon('board', 'empty__icon'), h('div.empty__title', null, 'Bu pano boş'),
        h('p.empty__text', null, 'Bir sütunun altındaki "Kart ekle"ye bas ya da n tuşuna bas. İş bir sütundan ötekine sürüklenir; Shift + ok tuşlarıyla da taşınır.'))) : null,
      scroll,
      ui.drawer.build(ctx, ws, board));
    rootEl.appendChild(view);
    markSelected();
    applyFilter();
  }

  function markSelected() {
    if (!st.root) return;
    var id = ui.drawer.currentId();
    Array.prototype.forEach.call(st.root.querySelectorAll('.board__inner [data-card-id]'), function (el) {
      if (id && el.getAttribute('data-card-id') === id) el.setAttribute('aria-selected', 'true'); else el.removeAttribute('aria-selected');
    });
  }

  // Panel açılıp kapanınca yalnız panel öğesini yenile (pano kaymasın)
  ui.drawer.setRefresh(function () {
    if (!st.root || !st.ctx || !st.root.isConnected) return;
    var old = st.root.querySelector('[data-role="drawer"]');
    if (!old) return;
    var ws = st.ctx.store.getState();
    var board = getBoard(ws, st.boardId);
    if (!board) return;
    old.parentNode.replaceChild(ui.drawer.build(st.ctx, ws, board), old);
    markSelected();
  });

  // ---------- olay: kart tıklama ----------
  document.addEventListener('click', function (e) {
    if (!st.root || !st.root.isConnected) return;
    var card = e.target.closest ? e.target.closest('[data-card-id]') : null;
    if (!card || !card.closest('.board__inner') || !st.root.contains(card)) return;
    if (e.defaultPrevented) return;
    ui.drawer.open(card.getAttribute('data-card-id'));
  });

  // ---------- klavye ----------
  function focusCard(el) { if (el) { try { el.focus(); } catch (e) { /* odaklanamadı */ } if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
  function zoneCards(zone) {
    return Array.prototype.filter.call(zone.children, function (x) { return x.hasAttribute('data-card-id') && !x.hidden; });
  }
  function onKey(e) {
    if (!st.root || !st.root.isConnected || !st.ctx) return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (ui.dialog.isOpen() || ui.dnd.isActive()) return;
    if (!st.root.querySelector('[data-view="board"]')) return;
    var t = e.target;
    if (ui.isTyping(t)) return;
    var ctx = st.ctx;
    var ws = ctx.store.getState();
    var board = getBoard(ws, st.boardId);
    if (!board) return;
    var key = e.key;
    if ((key === 'n' || key === 'N') && !e.shiftKey) {
      if (!board.columns.length) return;
      e.preventDefault();
      openAdd(board.columns[0].id);
      return;
    }
    var cardEl = t && t.closest ? t.closest('.board__inner [data-card-id]') : null;
    if (!cardEl) return;
    var id = cardEl.getAttribute('data-card-id');
    var card = ws.cards.filter(function (c) { return c.id === id; })[0];
    if (!card) return;
    var ci = -1;
    board.columns.forEach(function (c, i) { if (c.id === card.columnId) ci = i; });
    var zone = cardEl.parentElement;
    var list, pos;

    if (key === 'Enter') { e.preventDefault(); ui.drawer.open(id); return; }
    if (key === 'b' || key === 'B') { e.preventDefault(); ui.card.actions.toggleBlock(ctx, card); return; }
    if (key === 'Delete') { e.preventDefault(); ui.card.actions.askDelete(ctx, card); return; }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault();
      var dir = key === 'ArrowDown' ? 1 : -1;
      if (e.shiftKey) {
        var full = columnCards(ws, board.id, card.columnId);
        var from = full.indexOf(card), to = from + dir;
        if (to < 0 || to >= full.length) return;
        ctx.dispatch({ type: 'card/move', cardId: id, toColumnId: card.columnId, toIndex: to }, { quiet: false });
        return;
      }
      list = zoneCards(zone); pos = list.indexOf(cardEl);
      focusCard(list[pos + dir]);
      return;
    }
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      e.preventDefault();
      var d = key === 'ArrowRight' ? 1 : -1;
      var target = board.columns[ci + d];
      if (!target) return;
      if (e.shiftKey) {
        ctx.dispatchStrict({ type: 'card/move', cardId: id, toColumnId: target.id }, { success: 'Kart taşındı.' });
        return;
      }
      list = zoneCards(zone); pos = list.indexOf(cardEl);
      var tz = st.root.querySelector('[data-dropzone][data-lane="standard"][data-column-id="' + esc(target.id) + '"]');
      var tl = tz ? zoneCards(tz) : [];
      if (tl.length) focusCard(tl[Math.min(pos < 0 ? 0 : pos, tl.length - 1)]);
      else {
        var btn = st.root.querySelector('[data-action="add-card"][data-column-id="' + esc(target.id) + '"]');
        if (btn) btn.focus();
      }
    }
  }
  document.addEventListener('keydown', onKey);

  ui.boardHeader = boardHeader;
  ui.boardSettings = boardSettings;
  A.views.board = { render: render };
})(typeof self !== 'undefined' ? self : this);
