/* Akış · ölçümler ekranı (Akis.views.metrics, rota #/pano/<id>/olcumler)
 *
 * Çevrim süresi saçılımı + yüzdelik çizgileri, 12 hafta verim, CFD (30/90 gün), yaşlanan iş, akış verimliliği ve
 * Monte Carlo tahmini. Sayılar Akis.metrics / Akis.forecast'ten gelir; data-value ham sayıdır (SOZLESME §9),
 * görünen metin ayrıca biçimlenir. Veri yetersizse açık bir boş durum metni gösterilir.
 */
(function (root) {
  var A = root.Akis, ui = A.ui, h = ui.h, fmt = ui.fmt, metrics = A.metrics, dates = A.dates, charts = A.charts;
  var S = { cfdDays: 30, forecastN: {} };

  function rerender(ctx) { ctx.navigate(root.location.hash); }
  function raw(v) { return v === null || v === undefined ? '' : v; }

  function panel(title, desc, extra, body, cls) {
    return h('section.panel' + (cls ? '.' + cls : ''), null,
      h('div.panel__head', null, h('h2', null, title), extra || null),
      desc ? h('p.panel__desc', null, desc) : null, body);
  }
  function holder() { return h('div.chart-holder'); }
  function hold(el, fn) { el.appendChild(fn(Math.max(240, Math.floor(el.clientWidth) || 320))); }

  function tile(label, metric, value, text, sub) {
    return h('div.tile', null,
      h('div.tile__label', null, label),
      h('div.tile__value', { 'data-metric': metric, 'data-value': raw(value) }, text),
      sub ? h('div.tile__sub', null, sub) : null);
  }

  // Görev 5'in pano başlığı varsa onu kullan; yoksa sade yedek
  function header(ctx, board) {
    if (typeof ui.boardHeader === 'function') {
      var el = ui.boardHeader(ctx, board, 'metrics');
      if (el && el.nodeType) return el;
    }
    var base = '#/pano/' + encodeURIComponent(board.id);
    function tab(id, label, href) {
      return h('a.tab', { href: href, 'data-tab': id, 'aria-selected': id === 'metrics' ? 'true' : 'false', 'aria-current': id === 'metrics' ? 'page' : null }, label);
    }
    return h('header.page__head', { 'data-role': 'board-header' },
      h('h1.page__title', null, h('span.nav-item__dot', { style: { '--dot': 'var(--board-' + board.color + ')' } }), board.name),
      h('nav.tabs', { 'aria-label': 'Pano bölümleri' },
        tab('board', 'Pano', base), tab('metrics', 'Ölçümler', base + '/olcumler'), tab('archive', 'Arşiv', base + '/arsiv')));
  }

  function pickCard(ctx, boardId) { return function (k) { charts.goToCard(ctx, boardId, k.cardId); }; }

  function render(rootEl, ctx) {
    var ws = ctx.store.getState(), now = ctx.now();
    var board = ws.boards.filter(function (b) { return b.id === ctx.boardId; })[0];
    ui.clear(rootEl);
    if (!board) {
      rootEl.appendChild(h('div.page', { 'data-view': 'metrics', 'data-board-id': ctx.boardId || '' },
        h('div.empty', null, ui.icon('alert', 'empty__icon'), h('div.empty__title', null, 'Pano bulunamadı'))));
      return;
    }
    var id = board.id;
    var cardsById = {};
    ws.cards.forEach(function (c) { cardsById[c.id] = c; });
    var stats = metrics.cycleStats(ws, id, now, 90);
    var tput = metrics.throughputByWeek(ws, id, now, 12);
    var fe = metrics.flowEfficiency(ws, id, now, 90);
    var daily = metrics.dailyThroughput(ws, id, now, 30);
    var sampleSum = daily.reduce(function (a, b) { return a + b; }, 0);

    var page = h('div.page', { 'data-view': 'metrics', 'data-board-id': id }, header(ctx, board));
    var after = [];   // yerleştirildikten sonra ölçüp çizilecekler

    // ---- çevrim süresi kutucukları ----
    function d(v) { return v === null ? '–' : fmt.days(v); }
    page.appendChild(h('section.panel', { 'data-role': 'cycle-summary' },
      h('div.panel__head', null, h('h2', null, 'Çevrim süresi · son 90 gün')),
      h('p.panel__desc', null, 'Bir kartın başlandığı günden bittiği güne geçen gün sayısı. Yüzdelikler: kartların o oranı bu sürede ya da daha kısada bitti.'),
      h('div.tiles', null,
        tile('Biten kart', 'cycle-n', stats.n, fmt.num(stats.n)),
        tile('%50 (medyan)', 'cycle-p50', stats.p50, d(stats.p50), 'yarısı bu sürede ya da daha kısada'),
        tile('%85', 'cycle-p85', stats.p85, d(stats.p85), 'plan için güvenli süre'),
        tile('%95', 'cycle-p95', stats.p95, d(stats.p95), 'neredeyse hepsi'))));

    var grid = h('div.mx-grid');
    page.appendChild(grid);

    // ---- saçılım ----
    var sc = holder();
    var scBody = h('div.chart-body', null);
    if (stats.n === 0) {
      scBody.appendChild(h('p.chart-empty', { 'data-role': 'empty' }, 'Son 90 günde biten kart yok. Kartlar Bitti sütununa geçtikçe burada görünür.'));
    } else {
      scBody.appendChild(sc);
      if (stats.n < 5) scBody.appendChild(h('p.hint', null, 'Yalnız ' + stats.n + ' kart var; yüzdelikler 5 karttan sonra güvenilir olur.'));
      after.push(function () {
        var items = stats.items.map(function (it) { var c = cardsById[it.cardId]; return { cardId: it.cardId, doneAt: it.doneAt, days: it.days, title: c ? c.title : '' }; });
        hold(sc, function (w) { return charts.scatter({ items: items, stats: stats, now: now, days: 90, width: w, height: w < 440 ? 230 : 260 }); });
      });
    }
    grid.appendChild(panel('Çevrim süresi saçılımı',
      'Her nokta bitmiş bir kart: yatayda bittiği gün, dikeyde çevrim süresi. Çizgiler %50, %85 ve %95 değerleri.', null, scBody, 'panel--wide'));

    // ---- haftalık verim ----
    var tp = holder();
    var tpTotal = tput.reduce(function (a, b) { return a + b.count; }, 0);
    var tpBody = h('div.chart-body', null, tp, tpTotal === 0 ? h('p.chart-empty', { 'data-role': 'empty' }, 'Son 12 haftada biten kart yok.') : null);
    after.push(function () {
      var items = tput.map(function (wk, i) {
        return { key: wk.weekKey, value: wk.count, label: fmt.date(wk.start), current: i === tput.length - 1,
          title: fmt.week(wk.weekKey) + ' (' + fmt.weekRange(wk.start) + '): ' + wk.count + ' kart' + (i === tput.length - 1 ? ' · hafta sürüyor' : '') };
      });
      hold(tp, function (w) { return charts.bars({ items: items, width: w, height: 230, chart: 'throughput', metric: 'throughput-week', label: 'Son 12 haftada haftalık biten kart sayısı' }); });
    });
    grid.appendChild(panel('Haftalık verim', 'Her hafta biten kart sayısı (son 12 hafta). Kesikli çerçeveli son çubuk bu hafta, henüz bitmedi.', null, tpBody));

    // ---- CFD ----
    var cf = holder(), cfLegend = h('div.cfd-legend');
    var cols = board.columns;
    function chip(n) {
      return h('button.chip', { type: 'button', 'aria-pressed': S.cfdDays === n ? 'true' : 'false', 'data-focus-key': 'cfd-' + n, 'data-cfd-days': n,
        onclick: function () { S.cfdDays = n; rerender(ctx); } }, n + ' gün');
    }
    var cfBody = h('div.chart-body', null, cf, cfLegend);
    var anyCards = ws.cards.some(function (c) { return c.boardId === id; });
    if (!anyCards) { ui.clear(cfBody); cfBody.appendChild(h('p.chart-empty', { 'data-role': 'empty' }, 'Panoda henüz kart yok; akış diyagramı kart eklendikçe oluşur.')); }
    else {
      cfLegend.appendChild(charts.legend(cols.slice().reverse().map(function (c) { return { n: cols.indexOf(c) % 8 + 1, text: c.name }; })));
      after.push(function () {
        var data = metrics.cfd(ws, id, now, S.cfdDays);
        hold(cf, function (w) { return charts.cfd({ data: data, width: w, height: w < 440 ? 240 : 270, label: 'Son ' + S.cfdDays + ' günün kümülatif akış diyagramı' }); });
      });
    }
    grid.appendChild(panel('Kümülatif akış (CFD)',
      'Bantların kalınlığı o sütundaki kart sayısı. Bir bandın giderek kalınlaşması orada iş biriktiğini gösterir.',
      h('div.chips', { role: 'group', 'aria-label': 'Gün aralığı' }, chip(30), chip(90)), cfBody));

    // ---- yaşlanan iş ----
    var ag = holder();
    var wipCols = cols.filter(function (c) { return c.type === 'queue' || c.type === 'active'; });
    var wipCards = [];
    ws.cards.forEach(function (c) {
      if (c.boardId !== id || !metrics.isWip(c, board)) return;
      var age = metrics.ageDays(c, board, now);
      if (age == null) return;
      wipCards.push({ cardId: c.id, columnId: c.columnId, title: c.title, age: age, level: metrics.ageLevel(age, stats), blocked: !!c.blocked });
    });
    var agBody = h('div.chart-body', null);
    if (!wipCards.length) agBody.appendChild(h('p.chart-empty', { 'data-role': 'empty' }, 'Şu an sırada ya da yapılırken olan kart yok.'));
    else {
      var scroll = h('div.chart-scroll', { 'data-keep-scroll': 'aging-' + id }, ag);
      agBody.appendChild(scroll);
      agBody.appendChild(h('ul.mk-legend', null,
        h('li', null, h('span.mk.mk--ok', { 'aria-hidden': 'true' }, '●'), ' sorunsuz'),
        h('li', null, h('span.mk.mk--warn', { 'aria-hidden': 'true' }, '▲'), ' dikkat'),
        h('li', null, h('span.mk.mk--late', { 'aria-hidden': 'true' }, '◆'), ' geç')));
      after.push(function () {
        var th = stats.n >= 5
          ? { warn: stats.p50, late: stats.p85, warnLabel: '%50 · ' + fmt.days(stats.p50), lateLabel: '%85 · ' + fmt.days(stats.p85) }
          : { warn: 7, late: 14, warnLabel: '7 g (varsayılan)', lateLabel: '14 g (varsayılan)' };
        if (th.warn >= th.late) th.warn = Math.max(0, th.late - 1);
        var avail = Math.max(240, Math.floor(scroll.clientWidth) || 320);
        var need = wipCols.length * 74 + 120;
        ag.appendChild(charts.aging({ columns: wipCols, cards: wipCards, th: th, width: Math.max(avail, need), height: 270, onPick: pickCard(ctx, id),
          label: 'Sütunlara göre yapılmakta olan işlerin yaşı' }));
      });
    }
    grid.appendChild(panel('Yaşlanan iş',
      'Şu an sürmekte olan her kart, bulunduğu sütunda yaşıyla. Çizgiler bu panonun biten kartlarının %50 ve %85 çevrim süresi; yeterli kart yoksa 7 ve 14 gün.',
      null, agBody));

    // ---- akış verimliliği ----
    var feText = fe.ratio === null ? '–' : fmt.pct(fe.ratio, 0);
    var feBody = h('div.fe', null,
      tile('Akış verimliliği', 'flow-efficiency', fe.ratio === null ? '' : fe.ratio.toFixed(2), feText,
        fe.ratio === null ? 'Son 90 günde biten kart yok; hesaplanamaz.' : fmt.num(fe.n) + ' bitmiş kartın toplam süresine oranla'),
      fe.ratio === null ? null : h('div.meter', { role: 'img', 'aria-label': 'Akış verimliliği ' + feText },
        h('span.meter__fill', { style: { width: Math.round(fe.ratio * 100) + '%' } })),
      h('p.hint', null, 'Başlandığı andan bittiği ana kadar işin yalnız yapılırken, engelsiz geçen zamanının oranı. Düşükse iş çoğunlukla bekliyor demektir.'));
    grid.appendChild(panel('Akış verimliliği', null, null, feBody));

    // ---- tahmin ----
    var resultBox = h('div.fc__result', { 'data-role': 'forecast-result', 'aria-live': 'polite' });
    var stored = S.forecastN[id];
    var nInput = h('input.input.fc__n', {
      type: 'number', min: 1, max: 500, step: 1, id: 'forecast-n', value: String(stored === undefined ? 10 : stored),
      'data-role': 'forecast-n', 'data-focus-key': 'forecast-n',
      oninput: function () { S.forecastN[id] = this.value; fill(); }
    });
    function fill() {
      ui.clear(resultBox);
      var v = Number(nInput.value), valid = nInput.value.trim() !== '' && isFinite(v) && v >= 1 && v <= 500 && Math.floor(v) === v;
      var f = valid ? A.forecast.whenDone(daily, v) : null;
      function row(label, key, p) {
        var date = p === null ? '–' : fmt.dateLong(dates.addDays(dates.startOfDay(now), p - 1));
        return h('div.fc__row', null, h('span.fc__k', null, label),
          h('span.fc__v', { 'data-metric': 'forecast-' + key, 'data-value': raw(p) }, p === null ? '–' : fmt.daysLong(p)),
          h('span.fc__d', null, date));
      }
      resultBox.appendChild(h('div.fc__rows', null, row('%50', 'p50', f ? f.p50 : null), row('%85', 'p85', f ? f.p85 : null), row('%95', 'p95', f ? f.p95 : null)));
      resultBox.appendChild(h('p.hint', null,
        !valid ? '1 ile 500 arasında bir tam sayı gir.'
        : !f ? 'Tahmin için son 30 günde en az 3 kart bitmiş olmalı; şimdilik ' + fmt.num(sampleSum) + '.'
        : 'Son 30 günün günlük veriminden (' + fmt.num(sampleSum) + ' kart) 10.000 deneme. %85 satırı: ' + fmt.num(v) + ' kartın o güne kadar bitmiş olma olasılığı %85.'));
    }
    fill();
    grid.appendChild(panel('Ne zaman biter?', 'Bitirmek istediğin kart sayısı için, son 30 günün gerçek verimiyle yapılan benzetim.', null,
      h('div.fc', null, h('div.field', null, h('label.label', { for: 'forecast-n' }, 'Kart sayısı'), nInput), resultBox)));

    rootEl.appendChild(page);
    after.forEach(function (fn) { fn(); });
    charts.watchResize(ctx);
  }

  A.views.metrics = { render: render };
})(typeof self !== 'undefined' ? self : this);
