/* Akış · uygulama kabuğu (Akis.app)
 *
 * Açılış (?now=, yükleme / örnek veri / bozuk veri kurtarma / sweepDone), yönlendirme (#/genel, #/pano/<id>[/olcumler|/arsiv]),
 * her değişiklikte kayıt + yeniden çizim, geri al/ileri al, uyarı bildirimleri, başka sekme algılama,
 * dışa/içe aktarma, dosyaya bağlama, tema, yeni pano ve kurtarma pencereleri.
 *
 * Ekranlar Akis.views.{overview|board|metrics|archive} = { render(root, ctx) } olarak kayıtlıdır.
 * Kabuk rota ya da durum değişince geçerli ekranın render'ını çağırır. Sözleşme:
 *  - root (ekran kökü) yalnız ekran/pano değişince kabuk tarafından boşaltılır; aynı ekranın yeniden çizimlerinde
 *    içeriği ekran kendisi değiştirir (Akis.ui.clear(root) + yeniden kur ya da yerinde güncelle).
 *  - Her render'a yeni bir ctx verilir; ctx.boardId o çizimin panosudur.
 *  - Odak: [data-card-id] ya da [data-focus-key] taşıyan odaktaki öğe, yeniden çizimden sonra aynı özniteliğe
 *    sahip öğeye geri verilir. Kaydırma (root, [data-role="board-scroll"], [data-keep-scroll]) korunur.
 */
(function (root) {
  var A = root.Akis;
  var ui = A.ui;
  var h = ui.h;
  var model = A.model, metrics = A.metrics, persist = A.persist, filelink = A.filelink, seed = A.seed;

  var PREV_KEY = 'akis-pano:ice-aktarma-oncesi';
  var PAGE_NAMES = { overview: 'Genel bakış', board: 'Pano', metrics: 'Ölçümler', archive: 'Arşiv' };

  var S = {
    store: null, now: null, fixedNow: null,
    viewKey: null, themeSetting: null,
    fileStatus: 'none', saveEnabled: true,
    prevCodes: {}, lastDay: null,
    rootEl: null, sidebar: null, menuBtn: null, scrim: null, titleEl: null,
    route: { name: 'overview', boardId: null }
  };

  // ---------- saat ----------
  function parseNow(search) {
    var m = /[?&]now=(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?:&|$)/.exec(search || '');
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  function now() { return S.fixedNow !== null ? S.fixedNow : Date.now(); }

  // ---------- yönlendirme ----------
  function parseHash(hash) {
    var p = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!p.length || p[0] === 'genel') return { name: 'overview', boardId: null };
    if (p[0] === 'pano' && p[1]) {
      var id = decodeURIComponent(p[1]);
      if (!p[2]) return { name: 'board', boardId: id };
      if (p[2] === 'olcumler') return { name: 'metrics', boardId: id };
      if (p[2] === 'arsiv') return { name: 'archive', boardId: id };
    }
    return null;
  }
  function hashFor(route) {
    if (route.name === 'overview') return '#/genel';
    var base = '#/pano/' + encodeURIComponent(route.boardId);
    return route.name === 'metrics' ? base + '/olcumler' : route.name === 'archive' ? base + '/arsiv' : base;
  }
  function replaceHash(hash) {
    try { root.history.replaceState(null, '', hash); } catch (e) { root.location.hash = hash; }
  }
  // Geçerli rotayı çöz; geçersizse genel bakışa düşür (adres çubuğunu da düzeltir)
  function resolveRoute(ws) {
    var r = parseHash(root.location.hash);
    var bad = false;
    if (!r) bad = true;
    else if (r.boardId && !ws.boards.some(function (b) { return b.id === r.boardId; })) bad = true;
    if (bad) {
      var hadBoard = !!(r && r.boardId);
      r = { name: 'overview', boardId: null };
      replaceHash('#/genel');
      if (hadBoard) ui.toast({ text: 'Bu pano bulunamadı; genel bakışa dönüldü.', kind: 'info', code: 'BOARD_NOT_FOUND' });
    } else if (!root.location.hash) {
      replaceHash(hashFor(r));
    }
    return r;
  }
  function navigate(hash) {
    hash = String(hash || '#/genel');
    if (hash.charAt(0) !== '#') hash = '#' + hash;
    if (root.location.hash === hash) renderAll(); else root.location.hash = hash;
  }

  // ---------- bildirim metinleri ----------
  function columnName(ws, colId) {
    for (var i = 0; i < ws.boards.length; i++) {
      var cols = ws.boards[i].columns;
      for (var j = 0; j < cols.length; j++) if (cols[j].id === colId) return cols[j].name;
    }
    return 'Sütun';
  }
  function warningText(w, ws) {
    if (w.code === 'WIP_EXCEEDED') return '"' + columnName(ws, w.columnId) + '" sütunu WIP limitinin üstünde (' + w.count + '/' + w.limit + ').';
    if (w.code === 'PERSONAL_WIP_EXCEEDED') return 'Kişisel WIP limiti aşıldı (' + w.count + '/' + w.limit + ').';
    if (w.code === 'EXPEDITE_EXCEEDED') return 'Birden fazla acil iş sürüyor (' + w.count + '). Acil kulvarında tek iş olmalı.';
    return w.message || w.code;
  }

  // ---------- dispatch yardımcıları (ctx) ----------
  // Sonucu işler: hata → hata bildirimi (WIP_STRICT çağırana kalır), başarı + opts.success → geri al'lı bildirim.
  function handleResult(r, opts) {
    opts = opts || {};
    if (!r.ok) {
      if (!opts.quiet && r.error.code !== 'WIP_STRICT') {
        ui.toast({ text: r.error.message || 'İşlem yapılamadı.', kind: 'error', code: r.error.code });
      }
      return r;
    }
    if (opts.success && !(r.warnings && r.warnings.length)) {
      ui.toast({ text: opts.success, kind: 'ok', code: opts.code || '', undo: opts.undo !== false });
    }
    return r;
  }
  function dispatch(action, opts) { return handleResult(S.store.dispatch(action), opts); }

  // Katı WIP'te reddedilirse "wip-strict" penceresini açar; "Yine de taşı" ile force:true ile yeniden dener.
  // Promise<sonuç> döner; vazgeçilirse sonuç { ok:false, cancelled:true, error } olur.
  function dispatchStrict(action, opts) {
    var r = S.store.dispatch(action);
    if (r.ok || r.error.code !== 'WIP_STRICT') return Promise.resolve(handleResult(r, opts));
    var ws = S.store.getState();
    return ui.dialog.wipStrict({ columnName: columnName(ws, r.error.columnId), count: r.error.count, limit: r.error.limit }).then(function (ans) {
      if (ans !== 'force') { r.cancelled = true; return r; }
      var forced = {};
      Object.keys(action).forEach(function (k) { forced[k] = action[k]; });
      forced.force = true;
      return handleResult(S.store.dispatch(forced), opts);
    });
  }

  function makeCtx(route) {
    return {
      store: S.store,
      boardId: route.boardId,
      route: { name: route.name, boardId: route.boardId },
      now: now,
      navigate: navigate,
      toast: ui.toast,
      dialog: ui.dialog,
      persist: persist,
      filelink: filelink,
      dispatch: dispatch,
      dispatchStrict: dispatchStrict
    };
  }

  // ---------- geri al / ileri al ----------
  function undo() {
    if (S.store.undo()) ui.toast({ text: 'Geri alındı.', kind: 'info', code: 'UNDO', duration: 2500 });
    else ui.toast({ text: 'Geri alınacak işlem yok.', kind: 'info', code: 'NOTHING_TO_UNDO', duration: 2500 });
  }
  function redo() {
    if (S.store.redo()) ui.toast({ text: 'İleri alındı.', kind: 'info', code: 'REDO', duration: 2500 });
    else ui.toast({ text: 'İleri alınacak işlem yok.', kind: 'info', code: 'NOTHING_TO_REDO', duration: 2500 });
  }

  // ---------- odak ve kaydırma ----------
  function captureFocus() {
    var a = document.activeElement;
    if (!a || a === document.body || !S.rootEl.contains(a)) return null;
    var el = a.closest('[data-card-id], [data-focus-key]');
    if (!el || !S.rootEl.contains(el)) return null;
    var sel = el.hasAttribute('data-card-id')
      ? '[data-card-id="' + cssEsc(el.getAttribute('data-card-id')) + '"]'
      : '[data-focus-key="' + cssEsc(el.getAttribute('data-focus-key')) + '"]';
    var out = { sel: sel, inner: null };
    if (el !== a && a.getAttribute('data-role')) out.inner = '[data-role="' + cssEsc(a.getAttribute('data-role')) + '"]';
    if (typeof a.selectionStart === 'number') { out.start = a.selectionStart; out.end = a.selectionEnd; }
    return out;
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }
  function restoreFocus(f) {
    if (!f) return;
    var a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    var el = S.rootEl.querySelector(f.sel);
    if (!el) return;
    var target = (f.inner && el.querySelector(f.inner)) || el;
    try { target.focus({ preventScroll: true }); } catch (e) { return; }
    if (typeof f.start === 'number' && typeof target.setSelectionRange === 'function') {
      try { target.setSelectionRange(f.start, f.end); } catch (e) { /* seçim desteklenmiyor */ }
    }
  }
  function scrollables() {
    var list = [{ key: '@root', el: S.rootEl }];
    Array.prototype.forEach.call(S.rootEl.querySelectorAll('[data-role="board-scroll"], [data-keep-scroll]'), function (el, i) {
      list.push({ key: el.getAttribute('data-keep-scroll') || ('board-scroll:' + i), el: el });
    });
    return list;
  }
  function captureScroll() {
    var out = {};
    scrollables().forEach(function (s) { out[s.key] = [s.el.scrollLeft, s.el.scrollTop]; });
    return out;
  }
  function restoreScroll(pos) {
    scrollables().forEach(function (s) {
      var p = pos[s.key];
      if (p) { s.el.scrollLeft = p[0]; s.el.scrollTop = p[1]; }
    });
  }

  // ---------- çizim ----------
  function placeholder(name) {
    return h('div.view-placeholder', { 'data-role': 'placeholder', 'data-view-name': name },
      h('div.empty', null,
        ui.icon('inbox', 'empty__icon'),
        h('div.empty__title', null, PAGE_NAMES[name] || 'Ekran'),
        h('p.empty__text', null, 'Bu ekran hazırlanıyor.')));
  }

  function renderView(route) {
    var key = route.name + ':' + (route.boardId || '');
    var changed = key !== S.viewKey;
    if (changed) {
      ui.clear(S.rootEl);
      S.rootEl.scrollTop = 0; S.rootEl.scrollLeft = 0;
      S.viewKey = key;
    }
    var view = A.views[route.name];
    var focus = changed ? null : captureFocus();
    var scroll = changed ? null : captureScroll();
    if (!view || typeof view.render !== 'function') {
      if (changed || !S.rootEl.firstChild) { ui.clear(S.rootEl); S.rootEl.appendChild(placeholder(route.name)); }
      return;
    }
    try {
      view.render(S.rootEl, makeCtx(route));
    } catch (e) {
      if (root.console && console.error) console.error(e);
      ui.clear(S.rootEl);
      S.rootEl.appendChild(h('div.view-placeholder', { 'data-role': 'view-error' },
        h('div.empty', null,
          ui.icon('alert', 'empty__icon'),
          h('div.empty__title', null, 'Bu ekran çizilemedi'),
          h('p.empty__text', null, 'Verin yerinde duruyor. Sayfayı yenilemeyi dene; sürerse dışa aktarıp bildir.'),
          h('button.btn', { type: 'button', onclick: function () { root.location.reload(); } }, 'Sayfayı yenile'))));
      S.viewKey = null;
      return;
    }
    if (focus) restoreFocus(focus);
    if (scroll) restoreScroll(scroll);
  }

  function updateSidebar() {
    if (!S.sidebar) return;
    S.sidebar.update({
      state: S.store.getState(), route: S.route,
      fileStatus: S.fileStatus, fileSupported: filelink.isSupported(),
      canUndo: S.store.canUndo(), canRedo: S.store.canRedo(),
      theme: ui.theme.current()
    });
  }

  function renderAll() {
    if (!S.store) return;
    var ws = S.store.getState();
    if (ws.settings.theme !== S.themeSetting || ui.theme.current() !== ui.theme.resolve(ws.settings.theme)) {
      S.themeSetting = ws.settings.theme;
      ui.theme.apply(ws.settings.theme);
    }
    var route = resolveRoute(ws);
    S.route = route;
    S.lastDay = A.dates.dayIndex(now());
    var focus = captureShellFocus();
    updateSidebar();
    restoreShellFocus(focus);
    var board = route.boardId ? ws.boards.filter(function (b) { return b.id === route.boardId; })[0] : null;
    var pageName = route.name === 'overview' ? PAGE_NAMES.overview : (board ? board.name : '') + (route.name === 'board' ? '' : ' · ' + PAGE_NAMES[route.name]);
    S.titleEl.textContent = pageName;
    document.title = pageName + ' · Akış';
    renderView(route);
  }

  function captureShellFocus() {
    var a = document.activeElement;
    if (!a || !S.sidebar || !S.sidebar.el.contains(a)) return null;
    var act = a.getAttribute('data-action'), nav = a.getAttribute('data-nav'), bid = a.getAttribute('data-board-id');
    return { act: act, nav: nav, bid: bid };
  }
  function restoreShellFocus(f) {
    if (!f) return;
    var a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    var sel = f.bid ? '[data-nav="board"][data-board-id="' + cssEsc(f.bid) + '"]' : f.nav ? '[data-nav="' + cssEsc(f.nav) + '"]' : f.act ? '[data-action="' + cssEsc(f.act) + '"]' : null;
    var el = sel && S.sidebar.el.querySelector(sel);
    if (el && !el.hidden && !el.disabled) { try { el.focus({ preventScroll: true }); } catch (e) { /* odak verilemedi */ } }
  }

  // ---------- menü (dar ekran) ----------
  function menuOpen() { return S.sidebar && S.sidebar.el.getAttribute('data-open') === 'true'; }
  function openMenu() {
    S.sidebar.el.setAttribute('data-open', 'true');
    S.scrim.hidden = false;
    S.menuBtn.setAttribute('aria-expanded', 'true');
    var first = S.sidebar.el.querySelector('[data-nav]');
    if (first) first.focus();
  }
  function closeMenu() {
    if (!menuOpen()) return;
    S.sidebar.el.setAttribute('data-open', 'false');
    S.scrim.hidden = true;
    S.menuBtn.setAttribute('aria-expanded', 'false');
    if (S.menuBtn.offsetParent !== null) S.menuBtn.focus({ preventScroll: true });
  }

  // ---------- pencereler ----------
  function openNewBoard() {
    var ws = S.store.getState();
    var palette = model.PALETTE;
    var pick = palette[1 + (ws.boards.length % (palette.length - 1))];
    var template = 'kisisel';
    var color = pick;
    var TITLES = { kisisel: 'Kişisel', yazilim: 'Yazılım', bos: 'Boş' };

    var nameInput = h('input.input', { type: 'text', 'data-role': 'board-name', placeholder: 'Örn. Kişisel site', maxlength: 60, autocomplete: 'off', 'aria-label': 'Pano adı' });
    var hint = h('span.hint', null, 'Pano adı sonradan değiştirilebilir.');
    var nameField = h('div.field', null, h('label.label', null, 'Pano adı'), nameInput, hint);

    var tplButtons = ['kisisel', 'yazilim', 'bos'].map(function (id) {
      var cols = model.TEMPLATES[id].map(function (c) { return c.name; }).join(' → ');
      return h('button.choice', {
        type: 'button', role: 'radio', 'data-template': id, 'aria-checked': id === template ? 'true' : 'false',
        onclick: function () { template = id; sync(); }
      }, h('span.choice__title', null, TITLES[id]), h('span.choice__text', null, cols));
    });
    var colorButtons = palette.map(function (c) {
      return h('button.swatch', {
        type: 'button', role: 'radio', 'data-color': c, 'aria-label': c, title: c, 'aria-checked': c === color ? 'true' : 'false',
        style: { '--swatch': 'var(--board-' + c + ')' },
        onclick: function () { color = c; sync(); }
      });
    });
    function sync() {
      tplButtons.forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-template') === template ? 'true' : 'false'); });
      colorButtons.forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-color') === color ? 'true' : 'false'); });
    }
    var body = h('div.newboard', null,
      nameField,
      h('div.field', null, h('span.label', null, 'Şablon'), h('div.choices', { role: 'radiogroup', 'aria-label': 'Şablon' }, tplButtons)),
      h('div.field', null, h('span.label', null, 'Renk'), h('div.swatches', { role: 'radiogroup', 'aria-label': 'Renk' }, colorButtons)));

    ui.dialog({
      kind: 'new-board', title: 'Yeni pano', body: body, initialFocus: nameInput,
      actions: [
        { action: 'cancel', label: 'Vazgeç' },
        {
          action: 'confirm', label: 'Oluştur', variant: 'primary',
          onClick: function () {
            var name = nameInput.value.trim();
            if (!name) {
              nameInput.setAttribute('aria-invalid', 'true');
              hint.textContent = 'Pano için bir ad yaz.';
              nameField.classList.add('field--error');
              nameInput.focus();
              return false;
            }
            var r = dispatch({ type: 'board/add', name: name, template: template, color: color });
            if (!r.ok) return false;
            navigate('#/pano/' + r.id);
          }
        }
      ]
    });
  }

  function openShortcuts() { ui.keys.shortcuts(); }

  function clearSample() {
    ui.dialog.confirm({
      kind: 'confirm-delete', title: 'Örnek veriyi temizle',
      text: 'Örnek panolar ve içindeki kartlar silinir. Kendi panolarına dokunulmaz. Geri al ile döndürebilirsin.',
      confirmLabel: 'Örneği temizle'
    }).then(function (yes) {
      if (yes) dispatch({ type: 'sample/clear' }, { success: 'Örnek veri temizlendi.', code: 'SAMPLE_CLEARED' });
    });
  }

  // ---------- dışa / içe aktarma ----------
  function exportData() {
    var name = persist.download(S.store.getState());
    ui.toast({ text: 'Yedek indirildi: ' + name, kind: 'ok', code: 'EXPORTED' });
  }

  function countOf(ws) { return ws.boards.length + ' pano, ' + ws.cards.length + ' kart'; }

  function importFile(file) {
    persist.readFile(file).then(function (res) {
      if (!res.ok) {
        ui.toast({ text: 'Dosya içe aktarılamadı: ' + ((res.errors && res.errors[0]) || 'bilinmeyen hata'), kind: 'error', code: 'INVALID_IMPORT', duration: 10000 });
        return;
      }
      openImportMode(res.workspace, file && file.name);
    });
  }

  function openImportMode(incoming, fileName) {
    var cur = S.store.getState();
    var body = h('div.import-mode', null,
      h('p', null, (fileName ? '"' + fileName + '"' : 'Dosya') + ' içinde ' + countOf(incoming) + ' var. Şu an burada ' + countOf(cur) + ' var.'),
      h('p', { class: 'muted' }, 'Değiştir: buradaki her şey dosyadakiyle yer değiştirir. Birleştir: dosyadaki panolar ve kartlar mevcutlara eklenir.'),
      h('p', { class: 'muted' }, 'İkisi de Geri al ile döndürülebilir; yine de değiştirmeden önce önceki veri ayrıca saklanır.'));
    ui.dialog({
      kind: 'import-mode', title: 'Yedeği içe aktar', body: body,
      actions: [
        { action: 'cancel', label: 'Vazgeç' },
        { action: 'merge', label: 'Birleştir' },
        { action: 'replace', label: 'Değiştir', variant: 'danger' }
      ],
      initialFocus: '[data-action="cancel"]'
    }).promise.then(function (ans) {
      if (ans !== 'replace' && ans !== 'merge') return;
      if (ans === 'replace') {
        try { root.localStorage.setItem(PREV_KEY, persist.exportText(S.store.getState())); } catch (e) { /* depolama dolu: Geri al yine var */ }
      }
      var r = S.store.dispatch({ type: 'workspace/import', workspace: incoming, mode: ans });
      if (!r.ok) {
        var extra = r.error.errors && r.error.errors[0] ? ' ' + r.error.errors[0] : '';
        ui.toast({ text: (r.error.message || 'İçe aktarılamadı.') + extra, kind: 'error', code: r.error.code, duration: 10000 });
        return;
      }
      ui.toast({ text: ans === 'replace' ? 'Yedek içe aktarıldı; veri değiştirildi.' : 'Yedek mevcut verine eklendi.', kind: 'ok', code: 'IMPORTED', undo: true });
    });
  }

  // ---------- dosyaya bağlama ----------
  function refreshFileStatus() {
    if (!filelink.isSupported()) { S.fileStatus = 'none'; updateSidebar(); return Promise.resolve('none'); }
    return filelink.status().then(function (st) { S.fileStatus = st; updateSidebar(); return st; });
  }

  function fileLinkClick() {
    var st = S.fileStatus;
    if (st === 'none') {
      filelink.link().then(function (ok) {
        if (!ok) return null;
        return refreshFileStatus().then(function () {
          filelink.write(S.store.getState());
          ui.toast({ text: 'Yedek dosyası bağlandı. Her değişiklik o dosyaya da yazılacak.', kind: 'ok', code: 'FILE_LINKED' });
        });
      });
      return;
    }
    if (st === 'prompt') {
      filelink.requestPermission().then(function (p) {
        S.fileStatus = p; updateSidebar();
        if (p === 'granted') {
          filelink.write(S.store.getState());
          ui.toast({ text: 'Dosya izni verildi; yazma sürüyor.', kind: 'ok', code: 'FILE_LINKED' });
        }
      });
      return;
    }
    // granted | error
    var okState = st === 'granted';
    var actions = [{ action: 'close', label: 'Kapat' }];
    if (okState) actions.push({
      action: 'write-now', label: 'Şimdi yaz',
      onClick: function () {
        filelink.write(S.store.getState()).then(function (ok) {
          ui.toast({ text: ok ? 'Dosyaya yazıldı.' : 'Dosyaya yazılamadı.', kind: ok ? 'ok' : 'error', code: 'FILE_WRITE' });
          refreshFileStatus();
        });
      }
    });
    else actions.push({
      action: 'relink', label: 'Yeniden bağla',
      onClick: function () { filelink.unlink().then(function () { return filelink.link(); }).then(refreshFileStatus); }
    });
    actions.push({
      action: 'unlink', label: 'Bağlantıyı kaldır', variant: 'danger',
      onClick: function () {
        filelink.unlink().then(function () { return refreshFileStatus(); }).then(function () {
          ui.toast({ text: 'Dosya bağlantısı kaldırıldı. Dosyanın kendisi silinmedi.', kind: 'info', code: 'FILE_UNLINKED' });
        });
      }
    });
    ui.dialog({
      kind: 'file-link', title: okState ? 'Yedek dosyası bağlı' : 'Yedek dosyasına erişilemiyor',
      body: h('p', null, okState
        ? 'Her değişiklik, seçtiğin dosyaya da yazılıyor. Bu tarayıcıdaki kayıt yine ana kayıttır.'
        : 'Dosya taşınmış, silinmiş ya da izin kaldırılmış olabilir. Yeniden bağlayabilir ya da bağlantıyı kaldırabilirsin.'),
      actions: actions
    });
  }

  // ---------- bozuk veri kurtarma ----------
  function backupKeyOf() {
    var best = null;
    try {
      for (var i = 0; i < root.localStorage.length; i++) {
        var k = root.localStorage.key(i);
        if (k && k.indexOf('akis-pano:bozuk:') === 0 && (!best || k > best)) best = k;
      }
    } catch (e) { /* depolama okunamadı */ }
    return best;
  }

  function showRecovery(loaded) {
    var key = backupKeyOf();
    var errList = (loaded.errors || []).slice(0, 4).map(function (e) { return h('li', null, String(e)); });
    var msg = h('p.recovery__msg', { 'data-role': 'recovery-message' });
    var fileInput = h('input', {
      type: 'file', accept: '.json,application/json', hidden: true, 'data-role': 'recovery-input', tabindex: '-1',
      onchange: function () {
        var f = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!f) return;
        persist.readFile(f).then(function (res) {
          if (!res.ok) { msg.textContent = 'Bu dosya okunamadı: ' + ((res.errors && res.errors[0]) || 'geçersiz yedek') + ' Başka bir yedek dene.'; return; }
          resolveRecovery(res.workspace);
          dlg.close('import-backup');
          ui.toast({ text: 'Yedek yüklendi.', kind: 'ok', code: 'IMPORTED' });
        });
      }
    });
    var body = h('div.recovery', null,
      h('p', null, 'Bu tarayıcıdaki Akış verisi okunamadı. Ham veri silinmedi' + (key ? ': "' + key + '" anahtarında aynen duruyor.' : '.')),
      errList.length ? h('ul.recovery__errors', null, errList) : null,
      h('p', { class: 'muted' }, 'Elinde bir yedek dosyası varsa içe aktar. Yoksa temiz başla; ham veri yine de saklı kalır.'),
      msg, fileInput);
    var dlg = ui.dialog({
      kind: 'recovery', title: 'Kayıtlı veri okunamadı', body: body, dismissible: false,
      actions: [
        {
          action: 'download-raw', label: 'Ham veriyi indir',
          onClick: function () {
            try {
              var blob = new Blob([loaded.raw || ''], { type: 'text/plain' });
              var url = URL.createObjectURL(blob);
              var a = h('a', { href: url, download: 'akis-bozuk-veri.txt' });
              document.body.appendChild(a); a.click(); a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 0);
            } catch (e) { msg.textContent = 'Ham veri indirilemedi.'; }
            return false;
          }
        },
        { action: 'import-backup', label: 'Yedeği içe aktar', onClick: function () { fileInput.click(); return false; } },
        {
          action: 'start-fresh', label: 'Temiz başla', variant: 'primary',
          onClick: function () { resolveRecovery(model.createWorkspace(now())); }
        }
      ],
      initialFocus: '[data-action="import-backup"]'
    });
  }

  function resolveRecovery(ws) {
    S.saveEnabled = true;
    S.store.replaceState(ws);
    persist.save(S.store.getState());
    persist.flush();
    navigate('#/genel');
  }

  // ---------- başka sekme ----------
  function showExternalChange() {
    var host = document.querySelector('[data-role="toasts"]');
    if (!host) return;
    var old = host.querySelector('[data-role="external-change"]');
    if (old && old._timer) clearTimeout(old._timer);
    if (old) old.remove();
    var el = h('div.toast.toast--warn', { 'data-role': 'external-change', role: 'status' },
      ui.icon('info', 'toast__icon'),
      h('span.toast__text', null, 'Başka bir sekmede değişiklik yapıldı. Bu sekme güncellendi.'),
      h('button.icon-btn.toast__close', { type: 'button', 'aria-label': 'Bildirimi kapat', 'data-action': 'dismiss', onclick: function () { clearTimeout(el._timer); el.remove(); } }, ui.icon('x')));
    el._timer = setTimeout(function () { el.remove(); }, 12000);
    host.appendChild(el);
  }

  function onExternal(ws) {
    if (!S.saveEnabled) return;               // kurtarma sürerken ana kayda dokunma
    if (ws) {
      ui.dialog.closeAll();
      S.store.replaceState(ws);
      showExternalChange();
    } else {
      ui.toast({
        text: 'Başka bir sekmede kayıt silindi ya da okunamaz oldu. Bu sekmedeki veri korunuyor; sonraki değişiklikte yeniden yazılır.',
        kind: 'warn', code: 'EXTERNAL_CLEARED', duration: 10000
      });
    }
  }

  // ---------- kabuk kurulumu ----------
  function buildShell() {
    var app = document.querySelector('[data-role="app"]');
    S.rootEl = document.querySelector('[data-role="view"]');
    S.menuBtn = document.querySelector('[data-action="menu"]');
    S.titleEl = document.querySelector('[data-role="page-title"]');
    ui.clear(S.rootEl);

    S.sidebar = ui.sidebar.create({
      newBoard: openNewBoard, clearSample: clearSample, exportData: exportData, importFile: importFile,
      fileLink: fileLinkClick, shortcuts: openShortcuts, undo: undo, redo: redo, closeMenu: closeMenu,
      navigated: closeMenu,
      toggleTheme: function () { dispatch({ type: 'settings/update', patch: { theme: ui.theme.nextSetting() } }); }
    });
    S.scrim = h('div.app__scrim', { 'data-role': 'sidebar-scrim', hidden: true, onclick: closeMenu });
    app.insertBefore(S.scrim, app.firstChild);
    app.insertBefore(S.sidebar.el, app.firstChild);
    S.menuBtn.addEventListener('click', function () { if (menuOpen()) closeMenu(); else openMenu(); });
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    S.fixedNow = parseNow(root.location.search);
    ui.theme.apply('system');
    buildShell();
    ui.toast.setUndo(function () { undo(); });

    // Ozel veri (ozel/index.html yukler; public surumde root.AkisOzel yok, bu blok islemez). Yalniz ilk acilista.
    if (root.AkisOzel && root.localStorage && !root.localStorage.getItem('akis-pano:ozel-yuklendi')) {
      try {
        var prevRaw = root.localStorage.getItem('akis-pano:v1');
        if (prevRaw) root.localStorage.setItem('akis-pano:ice-aktarma-oncesi', prevRaw);
        var mig = model.migrate(root.AkisOzel);
        if (mig.ok) {
          root.localStorage.setItem('akis-pano:v1', JSON.stringify(mig.workspace));
          root.localStorage.setItem('akis-pano:ozel-yuklendi', '1');
        }
      } catch (e) { /* yukleme basarisizsa mevcut veri kalir */ }
    }
    var loaded = persist.load();
    var ws, needSave = false, recovery = null;
    if (loaded.status === 'ok') ws = loaded.workspace;
    else if (loaded.status === 'empty') { ws = seed.build(now(), 7); needSave = true; }
    else { ws = model.createWorkspace(now()); recovery = loaded; S.saveEnabled = false; }

    if (!recovery) {
      var archivedBefore = ws.cards.filter(function (c) { return c.archivedAt !== null; }).length;
      ws = model.sweepDone(ws, now());
      if (ws.cards.filter(function (c) { return c.archivedAt !== null; }).length !== archivedBefore) needSave = true;
    }

    S.store = A.store.create(ws, { now: now });
    A.__test = { store: S.store, persist: persist };

    if (needSave) { persist.save(S.store.getState()); persist.flush(); }

    S.store.subscribe(function (st, meta) {
      if (meta.source === 'dispatch') {
        var codes = {};
        (meta.warnings || []).forEach(function (w) {
          codes[w.code] = true;
          if (w.code === 'EXPEDITE_EXCEEDED' && S.prevCodes.EXPEDITE_EXCEEDED) return;
          ui.toast({ text: warningText(w, st), kind: 'warn', code: w.code, undo: true });
        });
        S.prevCodes = codes;
      }
      if (meta.source !== 'replace' && S.saveEnabled) {
        persist.save(st);
        if (S.fileStatus !== 'none') {
          filelink.write(st).then(function (ok) { if (!ok) refreshFileStatus(); });
        }
      }
      renderAll();
    });

    persist.onError(function (code) {
      ui.toast({
        text: code === 'quota' ? 'Kayıt yapılamadı: tarayıcı depolaması dolu. Şimdi dışa aktarıp yedek al.' : 'Kayıt yapılamadı. Dışa aktarıp yedek al.',
        kind: 'error', code: 'SAVE_' + String(code).toUpperCase(), duration: 0,
        actions: [{ label: 'Dışa aktar', action: 'export', onClick: exportData }]
      });
    });
    persist.onExternalChange(onExternal);

    ui.keys.init({ undo: undo, redo: redo, menuOpen: menuOpen, closeMenu: closeMenu });

    root.addEventListener('hashchange', renderAll);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') persist.flush();
      else if (A.dates.dayIndex(now()) !== S.lastDay) renderAll();
    });
    if (S.fixedNow === null) setInterval(function () { if (A.dates.dayIndex(now()) !== S.lastDay) renderAll(); }, 60000);
    ui.theme.onChange(function () { updateSidebar(); });

    refreshFileStatus();
    renderAll();
    if (recovery) showRecovery(recovery);
  }

  A.app = { start: start, now: now, navigate: navigate, parseNow: parseNow, parseHash: parseHash, hashFor: hashFor };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof self !== 'undefined' ? self : this);
