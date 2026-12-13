/* Akış · arşiv sekmesi (Akis.views.archive): arşivlenmiş kartlar ve geri alma */
(function (root) {
  var A = root.Akis;
  var ui = A.ui;
  var h = ui.h;

  function render(rootEl, ctx) {
    var ws = ctx.store.getState();
    var board = ws.boards.filter(function (b) { return b.id === ctx.boardId; })[0];
    ui.clear(rootEl);
    if (!board) { rootEl.appendChild(h('div.view-placeholder', null, h('div.empty', null, h('div.empty__title', null, 'Pano bulunamadı')))); return; }
    var cards = ws.cards.filter(function (c) { return c.boardId === board.id && c.archivedAt != null; })
      .sort(function (a, b) { return b.archivedAt - a.archivedAt; });
    var body = cards.length
      ? h('ul.archive__list', { 'data-role': 'archive-list' }, cards.map(function (c) {
        return h('li.archive__row', { 'data-archived-card-id': c.id },
          h('div.archive__main', null, h('span.archive__title', null, c.title),
            h('span.archive__meta', null, 'Arşivlendi ' + ui.fmt.date(c.archivedAt))),
          h('button.btn.btn--sm', {
            type: 'button', 'data-action': 'restore',
            onclick: function () { ctx.dispatch({ type: 'card/restore', cardId: c.id }, { success: 'Kart geri alındı.' }); }
          }, ui.icon('undo'), 'Geri getir'));
      }))
      : h('div.empty', null, ui.icon('archive', 'empty__icon'), h('div.empty__title', null, 'Arşiv boş'),
        h('p.empty__text', null, 'Bitti sütununda bekleyen kartlar belirli gün sonra buraya taşınır.'));
    rootEl.appendChild(h('div.archive', { 'data-view': 'archive', 'data-board-id': board.id },
      ui.boardHeader(ctx, board, 'archive'), h('div.archive__body', null, body)));
  }

  A.views.archive = { render: render };
})(typeof self !== 'undefined' ? self : this);
