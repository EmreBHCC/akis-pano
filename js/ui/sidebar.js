/* Akış · kenar çubuğu (Akis.ui.sidebar)
 *
 * var sb = Akis.ui.sidebar.create(handlers);   // DOM'u bir kez kurar
 * sb.el                                         // <aside data-role="sidebar">
 * sb.update({ state, route, fileStatus, fileSupported, canUndo, canRedo, theme })
 *
 * handlers: { newBoard, clearSample, exportData, importFile(file), fileLink, toggleTheme, shortcuts,
 *             undo, redo, closeMenu, navigated }
 */
(function (root) {
  var ui = root.Akis.ui;
  var h = ui.h;

  var FILE_LABELS = {
    none: 'Dosyaya bağla',
    granted: 'Dosya bağlı',
    prompt: 'Dosya izni ver',
    error: 'Dosya hatası'
  };
  var FILE_TITLES = {
    none: 'Verini her değişiklikte seçtiğin bir yedek dosyasına da yaz',
    granted: 'Yedek dosyasına yazılıyor. Ayrıntı için tıkla',
    prompt: 'Dosyaya yazmak için tarayıcı izni gerekiyor',
    error: 'Bağlı dosyaya erişilemiyor. Ayrıntı için tıkla'
  };

  function create(hd) {
    hd = hd || {};
    var boardList = h('div.sidebar__boards', { 'data-role': 'board-list' });
    var overviewLink = h('a.nav-item', { href: '#/genel', 'data-nav': 'overview', onclick: function () { if (hd.navigated) hd.navigated(); } },
      ui.icon('home'), h('span.nav-item__label', null, 'Genel bakış'));

    var undoBtn = h('button.icon-btn', { type: 'button', 'data-action': 'history-undo', title: 'Geri al (Ctrl+Z)', 'aria-label': 'Geri al', onclick: function () { if (hd.undo) hd.undo(); } }, ui.icon('undo'));
    var redoBtn = h('button.icon-btn', { type: 'button', 'data-action': 'history-redo', title: 'İleri al (Ctrl+Shift+Z)', 'aria-label': 'İleri al', onclick: function () { if (hd.redo) hd.redo(); } }, ui.icon('redo'));
    var closeBtn = h('button.icon-btn.sidebar__close', { type: 'button', 'data-action': 'menu-close', 'aria-label': 'Menüyü kapat', onclick: function () { if (hd.closeMenu) hd.closeMenu(); } }, ui.icon('x'));

    var newBoardBtn = h('button.nav-item', { type: 'button', 'data-action': 'new-board', onclick: function () { if (hd.newBoard) hd.newBoard(); } },
      ui.icon('plus'), h('span.nav-item__label', null, 'Yeni pano'));

    var exportBtn = h('button.nav-item', { type: 'button', 'data-action': 'export', onclick: function () { if (hd.exportData) hd.exportData(); } },
      ui.icon('download'), h('span.nav-item__label', null, 'Dışa aktar'));
    var importInput = h('input', {
      type: 'file', accept: '.json,application/json', hidden: true, 'data-role': 'import-input', tabindex: '-1', 'aria-hidden': 'true',
      onchange: function () {
        var f = importInput.files && importInput.files[0];
        if (f && hd.importFile) hd.importFile(f);
        importInput.value = '';
      }
    });
    var importBtn = h('button.nav-item', { type: 'button', 'data-action': 'import', onclick: function () { importInput.click(); } },
      ui.icon('upload'), h('span.nav-item__label', null, 'İçe aktar'));
    var fileLabel = h('span.nav-item__label', null, FILE_LABELS.none);
    var fileBtn = h('button.nav-item', { type: 'button', 'data-action': 'file-link', 'data-status': 'none', hidden: true, onclick: function () { if (hd.fileLink) hd.fileLink(); } },
      ui.icon('link'), fileLabel);
    var clearBtn = h('button.nav-item', { type: 'button', 'data-action': 'clear-sample', hidden: true, onclick: function () { if (hd.clearSample) hd.clearSample(); } },
      ui.icon('trash'), h('span.nav-item__label', null, 'Örneği temizle'));
    var themeIcon = h('span.nav-item__icon', null, ui.icon('moon'));
    var themeLabel = h('span.nav-item__label', null, 'Koyu tema');
    var themeBtn = h('button.nav-item', { type: 'button', 'data-action': 'theme', onclick: function () { if (hd.toggleTheme) hd.toggleTheme(); } }, themeIcon, themeLabel);
    var keysBtn = h('button.nav-item', { type: 'button', 'data-action': 'shortcuts', onclick: function () { if (hd.shortcuts) hd.shortcuts(); } },
      ui.icon('keyboard'), h('span.nav-item__label', null, 'Kısayollar'), h('kbd.kbd', null, '?'));

    var el = h('aside.sidebar', { 'data-role': 'sidebar', id: 'sidebar', 'aria-label': 'Gezinme' },
      h('div.sidebar__brand', null,
        h('span.sidebar__logo', { 'aria-hidden': 'true' }, ui.icon('board')),
        h('span.sidebar__name', null, 'Akış'),
        h('span.sidebar__spacer'),
        undoBtn, redoBtn, closeBtn),
      h('nav.sidebar__nav', { 'aria-label': 'Ekranlar' },
        overviewLink,
        h('div.sidebar__title', null, 'Panolar'),
        boardList,
        newBoardBtn),
      h('div.sidebar__footer', null,
        h('div.sidebar__title', null, 'Veri'),
        exportBtn, importBtn, importInput, fileBtn, clearBtn,
        h('div.sidebar__title', null, 'Görünüm'),
        themeBtn, keysBtn,
        h('p.sidebar__note', null, 'Veri yalnız bu tarayıcıda tutulur. Düzenli olarak dışa aktar.')));

    var lastSig = null;

    function boardLink(b, ws, route) {
      var wip = root.Akis.metrics.boardWip(ws, b.id);
      var pr = root.Akis.metrics.boardProgress(ws, b.id);
      var prTitle = pr.pct === null ? 'Henüz kart yok' : 'İlerleme: ' + pr.done + '/' + pr.total + ' kart bitti';
      var current = route && route.boardId === b.id;
      return h('a.nav-item', {
        href: '#/pano/' + b.id, 'data-nav': 'board', 'data-board-id': b.id, 'data-archived': b.archived ? 'true' : null,
        'aria-current': current ? 'page' : null,
        onclick: function () { if (hd.navigated) hd.navigated(); }
      },
        h('span.nav-item__dot', { style: { '--dot': 'var(--board-' + b.color + ', var(--board-slate))' } }),
        h('span.nav-item__label', null, b.name),
        h('span.nav-item__pct', { 'data-metric': 'board-progress', 'data-value': pr.pct === null ? '' : String(pr.pct), title: prTitle, 'aria-label': prTitle },
          pr.pct === null ? '' : '%' + pr.pct),
        h('span.nav-item__count', { title: wip + ' iş yapılıyor', 'aria-label': wip + ' iş yapılıyor' }, wip));
    }

    function update(s) {
      var ws = s.state, route = s.route || { name: 'overview' };
      var boards = ws.boards;

      // Pano listesi: imza değişince yeniden kur (odak kaybını azaltır)
      var sig = JSON.stringify(boards.map(function (b) { return [b.id, b.name, b.color, b.archived, root.Akis.metrics.boardWip(ws, b.id), root.Akis.metrics.boardProgress(ws, b.id)]; }));
      if (sig !== lastSig) {
        lastSig = sig;
        ui.clear(boardList);
        var active = boards.filter(function (b) { return !b.archived; });
        var archived = boards.filter(function (b) { return b.archived; });
        if (!boards.length) boardList.appendChild(h('p.sidebar__empty', null, 'Henüz pano yok.'));
        active.forEach(function (b) { boardList.appendChild(boardLink(b, ws, route)); });
        if (archived.length) {
          boardList.appendChild(h('div.sidebar__subtitle', null, 'Arşivlenen panolar'));
          archived.forEach(function (b) { boardList.appendChild(boardLink(b, ws, route)); });
        }
      }
      // Geçerli sayfa işareti her güncellemede
      Array.prototype.forEach.call(boardList.querySelectorAll('[data-nav="board"]'), function (a) {
        if (route.boardId && a.getAttribute('data-board-id') === route.boardId) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      if (route.name === 'overview') overviewLink.setAttribute('aria-current', 'page'); else overviewLink.removeAttribute('aria-current');

      clearBtn.hidden = !boards.some(function (b) { return b.sample; });

      var fs = s.fileStatus || 'none';
      fileBtn.hidden = !s.fileSupported;
      fileBtn.setAttribute('data-status', fs);
      fileBtn.title = FILE_TITLES[fs] || '';
      fileLabel.textContent = FILE_LABELS[fs] || FILE_LABELS.none;

      var dark = s.theme === 'dark';
      themeLabel.textContent = dark ? 'Açık tema' : 'Koyu tema';
      ui.clear(themeIcon);
      themeIcon.appendChild(ui.icon(dark ? 'sun' : 'moon'));
      themeBtn.setAttribute('aria-label', dark ? 'Açık temaya geç' : 'Koyu temaya geç');

      undoBtn.disabled = !s.canUndo;
      redoBtn.disabled = !s.canRedo;
    }

    return { el: el, update: update, importInput: importInput };
  }

  ui.sidebar = { create: create };
})(typeof self !== 'undefined' ? self : this);
