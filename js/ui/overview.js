/* Akış · genel bakış ekranı (Akis.views.overview, rota #/genel)
 *
 * Tüm panolar üstünde: kişisel WIP göstergesi (limit yanından düzenlenir), Dikkat listesi, pano satırları (8 haftalık
 * sparkline dahil), haftalık gözden geçirme. Ekrandaki her sayı Akis.metrics'ten gelir; data-value ham sayıdır,
 * görünen metin ayrıca biçimlenir (SOZLESME §9).
 */
(function (root) {
  var A = root.Akis, ui = A.ui, h = ui.h, fmt = ui.fmt, metrics = A.metrics, dates = A.dates;
  var S = { weekKey: null, showAll: false };
  var ATT_LIMIT = 6;
  var noteTimer = null;

  function byId(list) { var o = {}; list.forEach(function (x) { o[x.id] = x; }); return o; }
  function dayDiff(now, ts) { return dates.dayIndex(now) - dates.dayIndex(ts); }
  function rerender(ctx) { ctx.navigate(root.location.hash); }

  function panel(title, extra, body, attrs) {
    return h('section.panel', attrs || null,
      h('div.panel__head', null, h('h2', null, title), extra || null), body);
  }

  // ---------- kişisel WIP ----------
  function wipPanel(ctx, ws) {
    var wip = metrics.personalWip(ws), limit = ws.settings.personalWipLimit, over = wip > limit;
    var scale = Math.max(wip, limit, 1);
    var within = Math.min(wip, limit) / scale * 100, extra = over ? (wip - limit) / scale * 100 : 0;
    var meter = h('div.meter', { role: 'img', 'aria-label': 'Kişisel WIP ' + wip + ', limit ' + limit },
      h('span.meter__fill', { style: { width: within + '%' } }),
      over ? h('span.meter__over', { style: { left: within + '%', width: extra + '%' } }) : null,
      over ? h('span.meter__limit', { style: { left: within + '%' }, title: 'Limit: ' + limit }) : null);

    var input = h('input.input.wipgauge__input', {
      type: 'number', min: 1, step: 1, value: String(limit), id: 'personal-limit',
      'data-role': 'personal-limit', 'data-focus-key': 'personal-limit', 'aria-label': 'Kişisel WIP limiti',
      onchange: function () {
        var v = this.value.trim(), n = Number(v);
        if (v === '' || !isFinite(n) || n < 1 || Math.floor(n) !== n) {
          ctx.toast({ text: 'Limit en az 1 olan bir tam sayı olmalı.', kind: 'error', code: 'INVALID_PATCH' });
          this.value = String(limit);
          return;
        }
        if (n !== limit) ctx.dispatch({ type: 'settings/update', patch: { personalWipLimit: n } });
      }
    });

    var status = over
      ? h('p.wipgauge__status.wipgauge__status--over', { role: 'status' }, ui.icon('alert'),
          'Limit aşıldı: ' + fmt.num(wip - limit) + ' iş fazla. Yeni iş çekmeden önce birini bitir.')
      : h('p.wipgauge__status', null, ui.icon('check'),
          wip === limit ? 'Limit dolu: yeni iş çekmeden önce birini bitir.' : 'Limit içinde: ' + fmt.num(limit - wip) + ' iş daha çekebilirsin.');

    return panel('Kişisel WIP', null, h('div.wipgauge', { 'data-over': over ? 'true' : 'false' },
      h('div.wipgauge__main', null,
        h('div.wipgauge__num', { 'data-metric': 'personal-wip', 'data-value': wip, 'data-limit': limit },
          h('span.wipgauge__big', null, fmt.num(wip)), h('span.wipgauge__of', null, ' / ' + fmt.num(limit))),
        h('div.wipgauge__lim', null, h('label.label', { for: 'personal-limit' }, 'Limit'), input)),
      meter, status,
      h('p.hint', null, 'Tüm panolarda sırada ya da yapılırken olan işlerin toplamı. Panoların kendi limitleri ayrıca geçerli.')),
      { 'data-role': 'personal-wip-panel' });
  }

  // ---------- dikkat ----------
  function describe(it, now, bd, cd, statsFor) {
    var b = bd[it.boardId], c = it.cardId ? cd[it.cardId] : null, out = { label: '', tone: 'late', title: '', sub: '' };
    var bname = b ? b.name : '';
    if (it.kind === 'personal-wip') {
      out.label = 'Kişisel WIP'; out.title = fmt.num(it.value) + ' iş sürüyor, limit ' + fmt.num(it.limit); out.sub = 'Tüm panoların toplamı';
    } else if (it.kind === 'wip-exceeded') {
      var col = b && b.columns.filter(function (x) { return x.id === it.columnId; })[0];
      out.label = 'WIP aşıldı'; out.title = '"' + (col ? col.name : 'Sütun') + '" sütunu: ' + it.value + '/' + it.limit; out.sub = bname;
    } else if (it.kind === 'blocked') {
      out.label = 'Engelli'; out.title = c ? c.title : 'Kart';
      out.sub = bname + ' · ' + (c && c.blocked ? c.blocked.reason + ' · ' + (dayDiff(now, c.blocked.since) + 1) + ' gündür' : '');
    } else if (it.kind === 'overdue') {
      out.label = 'Gecikti'; out.title = c ? c.title : 'Kart';
      out.sub = bname + ' · son tarih ' + (c && c.due ? fmt.day(c.due) : '');
    } else if (it.kind === 'risk') {
      out.label = 'Tarih risk altında'; out.tone = 'warn'; out.title = c ? c.title : 'Kart';
      out.sub = bname + ' · son tarih ' + (c && c.due ? fmt.day(c.due) : '');
    } else if (it.kind === 'aging') {
      out.label = 'Yaşlandı'; out.tone = 'warn'; out.title = c ? c.title : 'Kart';
      var age = b && c ? metrics.ageDays(c, b, now) : null, st = statsFor(it.boardId);
      out.sub = bname + ' · ' + fmt.days(age) + (st.n >= 5 ? ' (bu panonun %85 değeri ' + fmt.days(st.p85) + ')' : '');
    } else { out.label = it.kind; out.title = it.kind; }
    return out;
  }

  function attentionPanel(ctx, ws, now) {
    var list = metrics.attention(ws, now);
    var bd = byId(ws.boards), cd = byId(ws.cards), cache = {};
    function statsFor(id) { return cache[id] || (cache[id] = metrics.cycleStats(ws, id, now, 90)); }
    var shown = S.showAll ? list : list.slice(0, ATT_LIMIT);
    var body;
    if (!list.length) {
      body = h('p.attention__none', { 'data-role': 'attention-empty' }, ui.icon('check'), 'Dikkat gerektiren bir şey yok.');
    } else {
      body = h('ul.attention__list', null, shown.map(function (it) {
        var d = describe(it, now, bd, cd, statsFor);
        var go = function () {
          if (it.kind === 'personal-wip') { var inp = document.querySelector('[data-role="personal-limit"]'); if (inp) { inp.focus(); inp.select(); } return; }
          if (it.cardId) A.charts.goToCard(ctx, it.boardId, it.cardId); else ctx.navigate('#/pano/' + encodeURIComponent(it.boardId));
        };
        return h('li', { 'data-kind': it.kind, 'data-board-id': it.boardId || null },
          h('button.att', { type: 'button', onclick: go, title: it.kind === 'personal-wip' ? 'Limiti düzenle' : 'Panoya git' },
            h('span.badge.badge--' + d.tone, null, d.label),
            h('span.att__text', null, h('span.att__title', null, d.title), d.sub ? h('span.att__sub', null, d.sub) : null)));
      }));
    }
    var more = list.length > ATT_LIMIT
      ? h('button.btn.btn--ghost.btn--sm', { type: 'button', 'data-focus-key': 'att-more', onclick: function () { S.showAll = !S.showAll; rerender(ctx); } },
          S.showAll ? 'Daha az göster' : 'Tümünü göster (' + list.length + ')')
      : null;
    return panel('Dikkat', h('span.chip', null, fmt.num(list.length)), h('div.attention__body', null, body, more), { 'data-role': 'attention' });
  }

  // ---------- pano satırları ----------
  function boardRows(ctx, ws, boards, now) {
    function cell(label, el) { return h('div.brow__cell', null, h('span.brow__label', null, label), el); }
    var head = h('div.brow.brow--head', { 'aria-hidden': 'true' },
      h('span', null, 'Pano'), h('span', null, 'İlerleme'), h('span', null, 'WIP'), h('span', null, 'Engelli'), h('span', null, 'En yaşlı'), h('span', null, 'Bu hafta biten'), h('span', null, 'Son 8 hafta'));
    var rows = boards.map(function (b) {
      var wip = metrics.boardWip(ws, b.id);
      var pr = metrics.boardProgress(ws, b.id);
      var prTitle = pr.pct === null ? 'Henüz kart yok' : pr.done + '/' + pr.total + ' kart bitti';
      var blocked = ws.cards.filter(function (c) { return c.boardId === b.id && c.archivedAt == null && c.blocked != null; }).length;
      var ages = [];
      ws.cards.forEach(function (c) {
        if (c.boardId !== b.id || !metrics.isWip(c, b)) return;
        var a = metrics.ageDays(c, b, now);
        if (a != null) ages.push(a);
      });
      var oldest = ages.length ? Math.max.apply(null, ages) : null;
      var weeks = metrics.throughputByWeek(ws, b.id, now, 8);
      var doneWeek = weeks[weeks.length - 1].count;
      var vals = weeks.map(function (w) { return w.count; });
      var titles = weeks.map(function (w) { return fmt.weekRange(w.start) + ': ' + w.count + ' kart'; });
      return h('div.brow', { 'data-role': 'board-row', 'data-board-id': b.id },
        h('a.brow__name', { href: '#/pano/' + encodeURIComponent(b.id), title: b.name + ' panosunu aç' },
          h('span.nav-item__dot', { style: { '--dot': 'var(--board-' + b.color + ')' } }), h('span', null, b.name)),
        cell('İlerleme', h('span.brow__prog', { title: prTitle },
          h('span.brow__val', { 'data-metric': 'board-progress', 'data-value': pr.pct === null ? '' : String(pr.pct) }, pr.pct === null ? '–' : '%' + pr.pct),
          h('span.brow__bar', { 'aria-hidden': 'true' },
            h('span.brow__bar-fill', { style: { width: (pr.pct || 0) + '%', '--fill': 'var(--board-' + b.color + ', var(--board-slate))' } })))),
        cell('WIP', h('span.brow__val', { 'data-metric': 'board-wip', 'data-value': wip }, fmt.num(wip))),
        cell('Engelli', h('span.brow__val', { 'data-metric': 'board-blocked', 'data-value': blocked }, fmt.num(blocked))),
        cell('En yaşlı', h('span.brow__val', { 'data-metric': 'board-oldest', 'data-value': oldest === null ? '' : oldest }, oldest === null ? '–' : fmt.days(oldest))),
        cell('Bu hafta biten', h('span.brow__val', { 'data-metric': 'board-done-week', 'data-value': doneWeek }, fmt.num(doneWeek))),
        cell('Son 8 hafta', A.charts.spark(vals, { titles: titles, label: b.name + ': son 8 haftada biten kart sayıları ' + vals.join(', ') })));
    });
    return panel('Panolar', h('span.chip', null, fmt.count(boards.length, 'pano')), h('div.brows', null, head, rows), { 'data-role': 'board-rows' });
  }

  // ---------- haftalık gözden geçirme ----------
  function weekReview(ctx, ws, now) {
    var cur = dates.isoWeekKey(now), wk = S.weekKey || cur;
    if (metrics.weekKeyStart(wk) > metrics.weekKeyStart(cur)) wk = cur;
    var start = metrics.weekKeyStart(wk);
    var sum = metrics.weekSummary(ws, now, wk);
    var cd = byId(ws.cards), bd = byId(ws.boards);
    var earliest = ws.createdAt;
    ws.cards.forEach(function (c) { if (c.createdAt < earliest) earliest = c.createdAt; });
    var canPrev = start > dates.weekStart(earliest), canNext = wk !== cur;
    function go(key) { S.weekKey = key === cur ? null : key; rerender(ctx); }

    var nav = h('div.wk__nav', null,
      h('button.icon-btn', { type: 'button', 'data-focus-key': 'week-prev', 'aria-label': 'Önceki hafta', title: 'Önceki hafta', disabled: !canPrev,
        onclick: function () { go(dates.isoWeekKey(dates.addDays(start, -7))); } }, '‹'),
      h('span.wk__label', { 'aria-live': 'polite' }, fmt.week(wk) + ' · ' + fmt.weekRange(start), wk === cur ? h('span.chip', null, 'Bu hafta') : null),
      h('button.icon-btn', { type: 'button', 'data-focus-key': 'week-next', 'aria-label': 'Sonraki hafta', title: 'Sonraki hafta', disabled: !canNext,
        onclick: function () { go(dates.isoWeekKey(dates.addDays(start, 7))); } }, '›'));

    function tile(label, value, metric) {
      return h('div.tile', null, h('div.tile__label', null, label),
        h('div.tile__value', metric ? { 'data-metric': metric, 'data-value': value } : null, fmt.num(value)));
    }
    var a1 = sum.avgCycle === null ? null : Math.round(sum.avgCycle * 10) / 10;
    var p1 = sum.prevAvg === null ? null : Math.round(sum.prevAvg * 10) / 10;
    var cmp;
    if (a1 === null) cmp = 'Bu hafta biten kart yok; süre kıyası yok.';
    else if (p1 === null) cmp = 'Ortalama çevrim süresi ' + fmt.dec(a1, 1) + ' g. Kıyas için önceki 4 haftada biten kart yok.';
    else {
      var dd = Math.round((a1 - p1) * 10) / 10;
      cmp = 'Ortalama çevrim süresi ' + fmt.dec(a1, 1) + ' g; önceki 4 hafta ' + fmt.dec(p1, 1) + ' g. ' +
        (dd === 0 ? 'Aynı.' : fmt.dec(Math.abs(dd), 1) + ' g ' + (dd < 0 ? 'daha kısa.' : 'daha uzun.'));
    }

    function list(ids, empty) {
      if (!ids.length) return h('p.hint', null, empty);
      return h('ul.wk__list', null, ids.map(function (id) {
        var c = cd[id], b = c && bd[c.boardId];
        return h('li', null, h('button.att.att--flat', { type: 'button', onclick: function () { if (c) A.charts.goToCard(ctx, c.boardId, c.id); } },
          b ? h('span.nav-item__dot', { style: { '--dot': 'var(--board-' + b.color + ')' } }) : null,
          h('span.att__text', null, h('span.att__title', null, c ? c.title : id), b ? h('span.att__sub', null, b.name) : null)));
      }));
    }

    function save(text) { if (((ctx.store.getState().reviews || {})[wk] || '') !== text) ctx.dispatch({ type: 'review/set', weekKey: wk, text: text }); }
    var note = h('textarea.textarea.wk__note', {
      'data-role': 'week-note', 'data-focus-key': 'week-note', id: 'week-note', rows: 4, maxlength: 4000,
      placeholder: 'Bu hafta ne işe yaradı, neyi bırakır ya da başlatırsın?',
      oninput: function () { var t = this.value; root.clearTimeout(noteTimer); noteTimer = root.setTimeout(function () { save(t); }, 800); },
      onchange: function () { root.clearTimeout(noteTimer); save(this.value); }
    });
    note.value = (ws.reviews || {})[wk] || '';

    return panel('Haftalık gözden geçirme', nav, h('div.wk', null,
      h('div.tiles', null,
        tile('Biten', sum.done.length, 'week-done'),
        tile('Başlanan', sum.started.length, 'week-started'),
        tile('Şu an engelli', sum.blockedNow, null)),
      h('p.wk__cmp', null, cmp),
      h('div.wk__lists', null,
        h('div', null, h('h3.wk__h', null, 'Biten'), list(sum.done, 'Bu hafta biten kart yok.')),
        h('div', null, h('h3.wk__h', null, 'Başlanan'), list(sum.started, 'Bu hafta başlanan kart yok.'))),
      h('div.field', null, h('label.label', { for: 'week-note' }, 'Haftanın notu'), note, h('span.hint', null, 'Yazdıkça kaydedilir; her haftanın notu ayrı durur.'))),
      { 'data-role': 'week-review', 'data-week': wk });
  }

  function emptyState() {
    return h('div.empty', { 'data-role': 'overview-empty' },
      ui.icon('inbox', 'empty__icon'),
      h('div.empty__title', null, 'Henüz pano yok'),
      h('p.empty__text', null, 'Bir pano aç, işlerini sütunlara koy. Ölçümler iş bittikçe kendiliğinden birikir.'),
      h('button.btn.btn--primary', { type: 'button', 'data-action': 'empty-new-board', onclick: function () {
        var b = document.querySelector('[data-action="new-board"]');
        if (b) b.click();
      } }, ui.icon('plus'), 'Yeni pano'));
  }

  function render(rootEl, ctx) {
    var ws = ctx.store.getState(), now = ctx.now();
    var boards = ws.boards.filter(function (b) { return !b.archived; });
    var page = h('div.page', { 'data-view': 'overview' },
      h('header.page__head', null, h('h1', null, 'Genel bakış'), h('p.muted', null, fmt.dateLong(now))));
    if (!boards.length) {
      page.appendChild(emptyState());
    } else {
      page.appendChild(h('div.ov-top', null, wipPanel(ctx, ws), attentionPanel(ctx, ws, now)));
      page.appendChild(boardRows(ctx, ws, boards, now));
      page.appendChild(weekReview(ctx, ws, now));
    }
    ui.clear(rootEl);
    rootEl.appendChild(page);
    A.charts.watchResize(ctx);
  }

  A.views.overview = { render: render };
})(typeof self !== 'undefined' ? self : this);
