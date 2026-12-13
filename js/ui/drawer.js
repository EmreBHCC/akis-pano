/* Akış · kart detay paneli (Akis.ui.drawer)
 *
 * drawer.build(ctx, ws, board) → <aside data-role="drawer" data-open="true|false"> (her çizimde yeniden kurulur)
 * drawer.open(cardId) / drawer.close() / drawer.currentId() / drawer.setRefresh(fn)
 * Durum modül düzeyindedir (açık kart kimliği), bu yüzden pano yeniden çizilince panel açık kalır.
 */
(function (root) {
  var A = root.Akis;
  var ui = A.ui;
  var h = ui.h;
  var fmt = ui.fmt;
  var metrics = A.metrics;

  var openId = null;
  var refresh = function () {};
  var justOpened = false;

  function setRefresh(fn) { refresh = fn; }
  function currentId() { return openId; }
  function open(cardId) {
    if (openId === cardId) return;
    openId = cardId; justOpened = true;
    refresh();
  }
  function close(opts) {
    var id = openId;
    openId = null;
    refresh();
    if (id && !(opts && opts.noFocus)) {
      var el = document.querySelector('[data-view="board"] [data-card-id="' + id.replace(/["\\]/g, '\\$&') + '"]');
      if (el) { try { el.focus({ preventScroll: true }); } catch (e) { /* odaklanamadı */ } }
    }
  }

  function reset() { openId = null; justOpened = false; }

  function colName(board, id) {
    var cols = board.columns || [];
    for (var i = 0; i < cols.length; i++) if (cols[i].id === id) return cols[i].name;
    var rem = board.removedColumns || [];
    for (var j = 0; j < rem.length; j++) if (rem[j].id === id) return rem[j].name + ' (silinmiş sütun)';
    return 'Bilinmeyen sütun';
  }

  function sameList(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function build(ctx, ws, board) {
    var card = null;
    if (openId) {
      for (var i = 0; i < ws.cards.length; i++) if (ws.cards[i].id === openId) { card = ws.cards[i]; break; }
      if (!card || card.boardId !== board.id) { openId = null; card = null; }
    }
    if (!card) {
      return h('aside.drawer', { 'data-role': 'drawer', 'data-open': 'false', 'data-focus-key': 'drawer', 'aria-hidden': 'true' });
    }
    var now = ctx.now();
    var list = card.checklist || [];

    function update(patch, okText) {
      return ctx.dispatch({ type: 'card/update', cardId: card.id, patch: patch }, okText ? { success: okText } : {});
    }

    // ---- başlık ----
    var titleInput = h('input.drawer__title-input', {
      type: 'text', value: card.title, 'data-role': 'drawer-title', 'aria-label': 'Kart başlığı', maxlength: '200'
    });
    var saved = false;
    function saveTitle() {
      if (saved) return;
      var v = titleInput.value.trim();
      if (v === card.title) return;
      saved = true;
      if (!v) { titleInput.value = card.title; return; }
      update({ title: v });
    }
    titleInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); saveTitle(); }
      else if (e.key === 'Escape') { titleInput.value = card.title; }
    });
    titleInput.addEventListener('blur', saveTitle);

    // ---- alanlar ----
    var desc = h('textarea.textarea', { 'data-role': 'drawer-desc', rows: '4', value: card.description || '', placeholder: 'Ne yapılacak, neden önemli, bitti ne demek?' });
    desc.addEventListener('change', function () { if (desc.value !== (card.description || '')) update({ description: desc.value }); });

    var tagInput = h('input.input', { type: 'text', 'data-role': 'drawer-tags', value: (card.tags || []).join(', '), placeholder: 'virgülle ayır: hata, tasarım' });
    tagInput.addEventListener('change', function () {
      var next = tagInput.value.split(',').map(function (t) { return t.trim(); }).filter(function (t, i, a) { return t && a.indexOf(t) === i; });
      if (!sameList(next, card.tags || [])) update({ tags: next });
    });

    var clsSel = h('select.select', { 'data-role': 'cls-select' },
      ['expedite', 'fixed', 'standard', 'intangible'].map(function (c) {
        return h('option', { value: c, selected: c === card.cls }, ui.card.CLASS_LABELS[c]);
      }));
    clsSel.addEventListener('change', function () {
      if (clsSel.value !== card.cls) update({ cls: clsSel.value });
    });

    var dueInput = h('input.input', { type: 'date', 'data-role': 'drawer-due', value: card.due || '' });
    dueInput.addEventListener('change', function () {
      var v = dueInput.value || null;
      if (v !== (card.due || null)) update({ due: v });
    });

    // ---- alt görevler ----
    function saveList(next) { return update({ checklist: next }); }
    var items = h('ul.drawer__list', { 'data-role': 'checklist' }, list.map(function (it, idx) {
      var cb = h('input', { type: 'checkbox', checked: !!it.done, 'aria-label': it.text });
      cb.addEventListener('change', function () {
        saveList(list.map(function (x) { return x.id === it.id ? { id: x.id, text: x.text, done: cb.checked } : x; }));
      });
      var rm = h('button.icon-btn', { type: 'button', 'aria-label': 'Alt görevi sil: ' + it.text, title: 'Sil' }, ui.icon('x'));
      rm.addEventListener('click', function () { saveList(list.filter(function (x) { return x.id !== it.id; })); });
      return h('li', { class: it.done ? 'is-done' : null }, cb, h('span', null, it.text), rm);
    }));
    var addItem = h('input.input', { type: 'text', 'data-role': 'checklist-input', placeholder: 'Alt görev ekle, Enter', 'aria-label': 'Yeni alt görev' });
    addItem.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      var t = addItem.value.trim();
      if (!t) return;
      addItem.value = '';
      saveList(list.concat([{ text: t, done: false }]));
    });
    var doneCount = list.filter(function (x) { return x.done; }).length;

    // ---- süreler ve zaman çizelgesi ----
    var inCol = metrics.columnDays(card, now);
    var age = metrics.ageDays(card, board, now);
    var stats = h('div.drawer__stats', { 'data-role': 'drawer-stats' },
      h('span', null, 'Bu sütunda ', h('strong', null, fmt.days(inCol))),
      age !== null && age !== undefined ? h('span', null, 'Başlayalı ', h('strong', null, fmt.days(age))) : null,
      h('span', null, 'Oluşturulma ', h('strong', null, fmt.date(card.createdAt))));

    var history = h('ol.timeline', { 'data-role': 'history' }, (card.history || []).map(function (e) {
      return h('li', null, h('span', null, colName(board, e.col)), h('span.muted', null, fmt.dateTime(e.at)));
    }));
    var blockRows = (card.blocks || []).map(function (b) {
      return h('li', null, h('span', null, b.reason), h('span.muted', null, fmt.date(b.from) + ' – ' + fmt.date(b.to)));
    });
    if (card.blocked) blockRows.push(h('li', null, h('span', null, card.blocked.reason), h('span.muted', null, fmt.date(card.blocked.since) + ' – sürüyor')));

    var closeBtn = h('button.icon-btn', { type: 'button', 'data-action': 'close', 'aria-label': 'Paneli kapat', title: 'Kapat (Esc)' }, ui.icon('x'));
    closeBtn.addEventListener('click', function () { close(); });

    var el = h('aside.drawer', {
      'data-role': 'drawer', 'data-open': 'true', 'data-focus-key': 'drawer', 'data-card-id-open': card.id,
      role: 'dialog', 'aria-label': 'Kart ayrıntıları', tabindex: '-1'
    },
      h('div.drawer__head', null, titleInput, closeBtn),
      h('div.drawer__body', { 'data-keep-scroll': 'drawer-body' },
        stats,
        card.blocked ? h('div.drawer__block-note', { 'data-role': 'block-note' }, ui.icon('lock'), 'Engelli: ' + card.blocked.reason) : null,
        ui.field('Açıklama', desc),
        h('div.drawer__grid', null, ui.field('Hizmet sınıfı', clsSel), ui.field('Son tarih', dueInput)),
        ui.field('Etiketler', tagInput),
        h('div', { class: 'field' },
          h('h3.drawer__section-title', null, 'Alt görevler' + (list.length ? ' (' + doneCount + '/' + list.length + ')' : '')),
          items, addItem),
        h('div', { class: 'field' }, h('h3.drawer__section-title', null, 'Zaman çizelgesi'), history),
        blockRows.length ? h('div', { class: 'field' }, h('h3.drawer__section-title', null, 'Engel geçmişi'),
          h('ul.timeline', { 'data-role': 'blocks' }, blockRows)) : null),
      h('div.drawer__foot', null,
        h('button.btn', { type: 'button', 'data-action': 'block', onclick: function () { ui.card.actions.toggleBlock(ctx, card); } },
          ui.icon('lock'), card.blocked ? 'Engeli kaldır' : 'Engelle'),
        h('button.btn', { type: 'button', 'data-action': 'archive', onclick: function () { close({ noFocus: true }); ui.card.actions.archive(ctx, card); } },
          ui.icon('archive'), 'Arşivle'),
        h('button.btn.btn--danger', { type: 'button', 'data-action': 'delete', onclick: function () {
          ui.card.actions.askDelete(ctx, card).then(function () {
            var still = ctx.store.getState().cards.some(function (c) { return c.id === card.id; });
            if (!still && openId === card.id) close({ noFocus: true });
          });
        } }, ui.icon('trash'), 'Sil')));

    if (justOpened) {
      justOpened = false;
      setTimeout(function () {
        var live = document.querySelector('[data-role="drawer"][data-open="true"]');
        if (live && (!document.activeElement || document.activeElement === document.body || !live.contains(document.activeElement))) {
          try { live.focus({ preventScroll: true }); } catch (e) { /* odaklanamadı */ }
        }
      }, 0);
    }
    return el;
  }

  ui.drawer = { build: build, open: open, close: close, currentId: currentId, reset: reset, setRefresh: setRefresh };
})(typeof self !== 'undefined' ? self : this);
