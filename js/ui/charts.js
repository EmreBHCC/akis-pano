/* Akış · grafikler (Akis.charts): kütüphanesiz SVG üreticiler.
 *
 * Her işlev bir <svg> öğesi döndürür; genişliği çağıran ölçüp verir (o.width), böylece yazı boyu ekranda sabit kalır.
 * Renkler CSS sınıflarından gelir (css/metrics.css, --chart-1…8); renk tek başına anlam taşımaz:
 * çizgi desenleri, işaret şekilleri, doğrudan etiketler ve her noktada <title> ipucu var.
 *
 *   scatter({ items, stats, now, days, width, height, label })       çevrim süresi saçılımı
 *   bars({ items, width, height, chart, metric, label })             çubuklar (haftalık verim)
 *   cfd({ data, width, height, label })                              kümülatif akış
 *   aging({ columns, cards, th, width, height, onPick, label })      yaşlanan iş
 *   spark(values, { width, height, label, titles })                  küçük çizgi
 *   legend(items)                                                    <ul> gösterge
 */
(function (root) {
  var A = root.Akis = root.Akis || {};
  var ui = A.ui;
  var svg = ui.svg, h = ui.h, fmt = ui.fmt;
  var charts = A.charts = A.charts || {};

  function r1(n) { return Math.round(n * 10) / 10; }

  function niceScale(max, target) {
    if (!(max > 0)) max = 1;
    var raw = max / (target || 4);
    var pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var f = raw / pow;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
    if (step < 1) step = 1;
    var top = Math.ceil(max / step - 1e-9) * step;
    var ticks = [];
    for (var v = 0; v <= top + 1e-9; v += step) ticks.push(v);
    return { max: top, ticks: ticks };
  }

  function frame(name, label, w, hgt) {
    return svg('svg', {
      class: 'chart', 'data-chart': name, viewBox: '0 0 ' + w + ' ' + hgt, width: w, height: hgt,
      role: 'img', 'aria-label': label
    });
  }
  function txt(x, y, text, cls, anchor) {
    var a = { x: r1(x), y: r1(y), class: 'ch-t' + (cls ? ' ' + cls : '') };
    if (anchor) a['text-anchor'] = anchor;
    return svg('text', a, text);
  }
  function line(x1, y1, x2, y2, cls, extra) {
    var a = { x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), class: cls };
    if (extra) Object.keys(extra).forEach(function (k) { a[k] = extra[k]; });
    return svg('line', a);
  }
  function anchorFor(x, l, w) { return x > w - 22 ? 'end' : x < l + 14 ? 'start' : 'middle'; }

  // Etiketleri en az gap aralıkla yerleştir: items [{y}] -> y alanını günceller
  function spread(items, gap, lo, hi) {
    items.sort(function (a, b) { return a.y - b.y; });
    var i;
    for (i = 0; i < items.length; i++) {
      if (items[i].y < lo) items[i].y = lo;
      if (i && items[i].y < items[i - 1].y + gap) items[i].y = items[i - 1].y + gap;
    }
    if (items.length && items[items.length - 1].y > hi) {
      items[items.length - 1].y = hi;
      for (i = items.length - 2; i >= 0; i--) if (items[i].y > items[i + 1].y - gap) items[i].y = items[i + 1].y - gap;
    }
    return items;
  }

  // Bugünden geriye eşit aralıklı gün işaretleri
  function dateTicks(now, days, plotW) {
    var maxN = Math.max(2, Math.floor(plotW / 62));
    var steps = [1, 2, 3, 7, 14, 21, 30, 45, 60, 90];
    var step = 90;
    for (var i = 0; i < steps.length; i++) if (days / steps[i] <= maxN) { step = steps[i]; break; }
    var today = A.dates.startOfDay(now), out = [];
    for (var k = 0; k * step <= days - 1; k++) out.push({ k: k * step, ts: A.dates.addDays(today, -k * step) });
    return out;
  }

  function yGrid(el, sc, m, w, ph) {
    sc.ticks.forEach(function (v) {
      var y = m.t + ph - v / sc.max * ph;
      el.appendChild(line(m.l, y, w - m.r, y, v === 0 ? 'ch-axis' : 'ch-grid'));
      el.appendChild(txt(m.l - 6, y + 4, fmt.num(v), '', 'end'));
    });
  }

  function trunc(s, n) { s = String(s); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }

  // ---------- saçılım ----------
  charts.scatter = function (o) {
    var w = o.width || 520, hgt = o.height || 250, narrow = w < 440;
    var m = { l: 34, r: narrow ? 60 : 76, t: 24, b: 26 };
    var pw = w - m.l - m.r, ph = hgt - m.t - m.b;
    var dates = A.dates, now = o.now, days = o.days || 90, st = o.stats || {};
    var items = o.items || [];
    var lo = dates.startOfDay(dates.addDays(now, -(days - 1))), hi = dates.endOfDay(now);
    var maxV = 1;
    items.forEach(function (it) { if (it.days > maxV) maxV = it.days; });
    ['p50', 'p85', 'p95'].forEach(function (k) { if (st[k] != null && st[k] > maxV) maxV = st[k]; });
    var sc = niceScale(maxV * 1.05, 4);
    function X(t) { return m.l + (t - lo) / (hi - lo) * pw; }
    function Y(v) { return m.t + ph - v / sc.max * ph; }

    var el = frame('cycle-scatter', o.label || 'Çevrim süresi saçılımı', w, hgt);
    el.appendChild(txt(0, 12, 'Çevrim süresi (gün)', 'ch-t--strong'));
    yGrid(el, sc, m, w, ph);
    dateTicks(now, days, pw).forEach(function (t) {
      var x = X(dates.startOfDay(t.ts));
      el.appendChild(line(x, m.t + ph, x, m.t + ph + 4, 'ch-axis'));
      el.appendChild(txt(x, hgt - 6, fmt.date(t.ts), '', anchorFor(x, m.l, w - m.r + 20)));
    });

    var defs = [
      { key: 'p50', name: '%50', dash: null },
      { key: 'p85', name: '%85', dash: '7 4' },
      { key: 'p95', name: '%95', dash: '2 3' }
    ];
    var labels = [];
    defs.forEach(function (d) {
      var v = st[d.key];
      if (v == null) return;
      el.appendChild(line(m.l, Y(v), w - m.r, Y(v), 'ch-pline', d.dash ? { 'stroke-dasharray': d.dash } : null));
      labels.push({ y: Y(v) + 4, text: d.name + ' · ' + fmt.days(v) });
    });
    items.forEach(function (it) {
      el.appendChild(svg('circle', { cx: r1(X(it.doneAt)), cy: r1(Y(it.days)), r: 4.5, class: 'ch-dot' },
        svg('title', null, (it.title ? it.title + ': ' : '') + it.days + ' gün · ' + fmt.date(it.doneAt) + ' günü bitti')));
    });
    spread(labels, 13, m.t + 6, m.t + ph + 4).forEach(function (l) {
      el.appendChild(txt(w - m.r + 6, l.y, l.text, 'ch-t--strong', 'start'));
    });
    return el;
  };

  // ---------- çubuklar ----------
  charts.bars = function (o) {
    var w = o.width || 520, hgt = o.height || 220;
    var m = { l: 30, r: 8, t: 24, b: 28 };
    var pw = w - m.l - m.r, ph = hgt - m.t - m.b;
    var items = o.items || [], n = items.length || 1;
    var maxV = 1;
    items.forEach(function (it) { if (it.value > maxV) maxV = it.value; });
    var sc = niceScale(maxV, 4);
    var band = pw / n, bw = Math.min(30, band * 0.62);

    var el = frame(o.chart || 'throughput', o.label || 'Haftalık verim', w, hgt);
    el.appendChild(txt(0, 12, o.yTitle || 'Biten kart', 'ch-t--strong'));
    yGrid(el, sc, m, w, ph);
    var base = m.t + ph;
    var every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 56))));
    var labelMax = -1;
    items.forEach(function (it, i) { if (it.value === maxV && it.value > 0) labelMax = i; });

    items.forEach(function (it, i) {
      var x0 = m.l + i * band, cx = x0 + band / 2, x = cx - bw / 2;
      var g = svg('g', { 'data-metric': o.metric || 'throughput-week', 'data-week': it.key, 'data-value': it.value, class: 'ch-barg' },
        svg('title', null, it.title));
      g.appendChild(svg('rect', { x: r1(x0), y: m.t, width: r1(band), height: ph, class: 'ch-hit' }));
      var hh = it.value / sc.max * ph;
      if (it.value > 0) {
        var r = Math.min(4, bw / 2, hh), top = base - hh;
        var d = hh <= r + 0.5
          ? 'M' + r1(x) + ',' + r1(base) + 'H' + r1(x + bw) + 'V' + r1(top) + 'H' + r1(x) + 'Z'
          : 'M' + r1(x) + ',' + r1(base) + 'V' + r1(top + r) + 'Q' + r1(x) + ',' + r1(top) + ' ' + r1(x + r) + ',' + r1(top) +
            'H' + r1(x + bw - r) + 'Q' + r1(x + bw) + ',' + r1(top) + ' ' + r1(x + bw) + ',' + r1(top + r) + 'V' + r1(base) + 'Z';
        g.appendChild(svg('path', { d: d, class: 'ch-bar' + (it.current ? ' ch-bar--now' : '') }));
        if (i === n - 1 || i === labelMax) g.appendChild(txt(cx, top - 5, fmt.num(it.value), 'ch-t--strong', 'middle'));
      } else {
        g.appendChild(line(x, base - 0.5, x + bw, base - 0.5, 'ch-zero'));
      }
      el.appendChild(g);
      if ((n - 1 - i) % every === 0) {
        el.appendChild(line(cx, base, cx, base + 4, 'ch-axis'));
        el.appendChild(txt(cx, hgt - 6, it.label, '', anchorFor(cx, m.l, w - m.r + 14)));
      }
    });
    return el;
  };

  // ---------- kümülatif akış ----------
  charts.cfd = function (o) {
    var d = o.data, w = o.width || 520, hgt = o.height || 260, wide = w >= 560;
    var m = { l: 34, r: wide ? 120 : 10, t: 24, b: 26 };
    var pw = w - m.l - m.r, ph = hgt - m.t - m.b;
    var n = d.days.length, cols = d.columns;
    var tot = [], maxV = 1, k, ci;
    for (k = 0; k < n; k++) {
      var s = 0;
      for (ci = 0; ci < cols.length; ci++) s += d.counts[cols[ci].id][k];
      tot.push(s);
      if (s > maxV) maxV = s;
    }
    var sc = niceScale(maxV, 4);
    function X(i) { return n > 1 ? m.l + i / (n - 1) * pw : m.l; }
    function Y(v) { return m.t + ph - v / sc.max * ph; }

    var el = frame('cfd', o.label || 'Kümülatif akış diyagramı', w, hgt);
    el.appendChild(txt(0, 12, 'Kart sayısı', 'ch-t--strong'));
    yGrid(el, sc, m, w, ph);
    dateTicks(d.days[n - 1], n, pw).forEach(function (t) {
      var x = X(n - 1 - t.k);
      el.appendChild(line(x, m.t + ph, x, m.t + ph + 4, 'ch-axis'));
      el.appendChild(txt(x, hgt - 6, fmt.date(t.ts), '', anchorFor(x, m.l, w - m.r + 20)));
    });

    var base = [];
    for (k = 0; k < n; k++) base.push(0);
    var labels = [];
    for (ci = cols.length - 1; ci >= 0; ci--) {
      (function (ci) {
        var c = cols[ci], lo = base.slice(), hi = [], q;
        for (q = 0; q < n; q++) hi.push(lo[q] + d.counts[c.id][q]);
        var p = '';
        for (q = 0; q < n; q++) p += (q ? 'L' : 'M') + r1(X(q)) + ',' + r1(Y(hi[q]));
        for (q = n - 1; q >= 0; q--) p += 'L' + r1(X(q)) + ',' + r1(Y(lo[q]));
        el.appendChild(svg('path', { d: p + 'Z', class: 'ch-a ch-sw' + (ci % 8 + 1) }, svg('title', null, c.name)));
        if (hi[n - 1] - lo[n - 1] > 0) labels.push({ y: Y((hi[n - 1] + lo[n - 1]) / 2) + 4, name: c.name, ci: ci, n: d.counts[c.id][n - 1] });
        base = hi;
      })(ci);
    }
    if (wide) {
      spread(labels, 14, m.t + 8, m.t + ph).forEach(function (l) {
        el.appendChild(svg('rect', { x: w - m.r + 6, y: r1(l.y - 9), width: 9, height: 9, rx: 2, class: 'ch-swr ch-sw' + (l.ci % 8 + 1) }));
        el.appendChild(txt(w - m.r + 20, l.y, trunc(l.name, 13) + ' ' + l.n, 'ch-t--strong', 'start'));
      });
    }
    var bw = n > 1 ? pw / (n - 1) : pw;
    for (k = 0; k < n; k++) {
      var parts = [];
      for (ci = 0; ci < cols.length; ci++) parts.push(cols[ci].name + ' ' + d.counts[cols[ci].id][k]);
      el.appendChild(svg('rect', { x: r1(X(k) - bw / 2), y: m.t, width: r1(bw), height: ph, class: 'ch-hit' },
        svg('title', null, fmt.date(d.days[k]) + ' · ' + parts.join(' · '))));
    }
    return el;
  };

  // ---------- yaşlanan iş ----------
  charts.aging = function (o) {
    var w = o.width || 520, hgt = o.height || 270, narrow = w < 440;
    var m = { l: 34, r: narrow ? 62 : 80, t: 24, b: 34 };
    var pw = w - m.l - m.r, ph = hgt - m.t - m.b;
    var cols = o.columns || [], cards = o.cards || [], th = o.th;
    var maxV = th.late * 1.2;
    cards.forEach(function (c) { if (c.age > maxV) maxV = c.age; });
    var sc = niceScale(maxV, 4);
    var band = pw / Math.max(1, cols.length);
    function Y(v) { return m.t + ph - v / sc.max * ph; }

    var el = frame('aging', o.label || 'Yaşlanan iş', w, hgt);
    el.appendChild(txt(0, 12, 'Yaş (gün)', 'ch-t--strong'));
    el.appendChild(svg('rect', { x: m.l, y: r1(m.t), width: pw, height: r1(Y(th.late) - m.t), class: 'ch-zone ch-zone--late' }));
    el.appendChild(svg('rect', { x: m.l, y: r1(Y(th.late)), width: pw, height: r1(Y(th.warn) - Y(th.late)), class: 'ch-zone ch-zone--warn' }));
    yGrid(el, sc, m, w, ph);
    el.appendChild(line(m.l, Y(th.warn), w - m.r, Y(th.warn), 'ch-pline', { 'stroke-dasharray': '2 3' }));
    el.appendChild(line(m.l, Y(th.late), w - m.r, Y(th.late), 'ch-pline', { 'stroke-dasharray': '7 4' }));
    spread([{ y: Y(th.warn) + 4, text: th.warnLabel }, { y: Y(th.late) + 4, text: th.lateLabel }], 13, m.t + 6, m.t + ph + 4)
      .forEach(function (l) { el.appendChild(txt(w - m.r + 6, l.y, l.text, 'ch-t--strong', 'start')); });

    cols.forEach(function (c, i) {
      var cx = m.l + band * (i + 0.5);
      if (i) el.appendChild(line(m.l + band * i, m.t, m.l + band * i, m.t + ph, 'ch-grid'));
      var t = txt(cx, hgt - 14, trunc(c.name, Math.max(4, Math.floor(band / 6.6))), '', 'middle');
      t.appendChild(svg('title', null, c.name));
      el.appendChild(t);

      var mine = cards.filter(function (k) { return k.columnId === c.id; }).sort(function (a, b) { return a.age - b.age; });
      var placed = [];
      var maxOff = Math.max(0, Math.floor((band / 2 - 10) / 12));
      mine.forEach(function (k) {
        var y = Y(k.age), off = 0, tries = [0], j, q;
        for (j = 1; j <= maxOff; j++) tries.push(j, -j);
        for (j = 0; j < tries.length; j++) {
          var cand = tries[j] * 12, ok = true;
          for (q = 0; q < placed.length; q++) if (Math.abs(placed[q].x - cand) < 11 && Math.abs(placed[q].y - y) < 11) { ok = false; break; }
          if (ok) { off = cand; break; }
        }
        placed.push({ x: off, y: y });
        var x = cx + off, cls = 'ch-mk ch-mk--' + k.level;
        var tip = k.title + ': ' + k.age + ' gün · ' + c.name + (k.blocked ? ' · engelli' : '');
        var shape;
        if (k.level === 'late') shape = svg('path', { d: 'M' + r1(x) + ',' + r1(y - 6.5) + 'L' + r1(x + 6.5) + ',' + r1(y) + 'L' + r1(x) + ',' + r1(y + 6.5) + 'L' + r1(x - 6.5) + ',' + r1(y) + 'Z', class: cls });
        else if (k.level === 'warn') shape = svg('path', { d: 'M' + r1(x) + ',' + r1(y - 6) + 'L' + r1(x + 6.5) + ',' + r1(y + 5) + 'L' + r1(x - 6.5) + ',' + r1(y + 5) + 'Z', class: cls });
        else shape = svg('circle', { cx: r1(x), cy: r1(y), r: 5, class: cls });
        var g = svg('g', { class: 'ch-pt', tabindex: 0, role: 'button', 'aria-label': tip, 'data-pt': k.cardId }, svg('title', null, tip), shape);
        if (o.onPick) {
          g.addEventListener('click', function () { o.onPick(k); });
          g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.onPick(k); } });
        }
        el.appendChild(g);
      });
    });
    return el;
  };

  // ---------- küçük çizgi ----------
  charts.spark = function (values, o) {
    o = o || {};
    var w = o.width || 88, hgt = o.height || 26, pad = 4;
    var max = 1;
    values.forEach(function (v) { if (v > max) max = v; });
    var n = values.length;
    function X(i) { return n > 1 ? pad + i / (n - 1) * (w - 2 * pad) : w / 2; }
    function Y(v) { return hgt - pad - v / max * (hgt - 2 * pad); }
    var label = o.label || ('Son ' + n + ' hafta: ' + values.join(', '));
    var el = svg('svg', { class: 'chart chart--spark', 'data-chart': 'spark', viewBox: '0 0 ' + w + ' ' + hgt, width: w, height: hgt, role: 'img', 'aria-label': label },
      svg('title', null, label));
    var p = '';
    values.forEach(function (v, i) { p += (i ? 'L' : 'M') + r1(X(i)) + ',' + r1(Y(v)); });
    el.appendChild(line(pad, hgt - pad, w - pad, hgt - pad, 'ch-grid'));
    el.appendChild(svg('path', { d: p, class: 'ch-spark' }));
    values.forEach(function (v, i) {
      var last = i === n - 1;
      el.appendChild(svg('circle', { cx: r1(X(i)), cy: r1(Y(v)), r: last ? 3 : 5, class: last ? 'ch-spark-end' : 'ch-hit-dot' },
        svg('title', null, (o.titles && o.titles[i]) || String(v))));
    });
    return el;
  };

  // Ekranların ortak yardımcıları: karta git, pencere boyu değişince yeniden çiz
  charts.goToCard = function (ctx, boardId, cardId) {
    ctx.navigate('#/pano/' + encodeURIComponent(boardId));
    if (!cardId) return;
    root.setTimeout(function () {
      var el = document.querySelector('[data-card-id="' + String(cardId).replace(/["\\]/g, '\\$&') + '"]');
      if (el) { try { el.scrollIntoView({ block: 'center', inline: 'center' }); el.focus({ preventScroll: true }); } catch (e) { /* odak verilemedi */ } }
    }, 60);
  };
  var resizeCtx = null, resizeTimer = null, lastW = 0;
  charts.watchResize = function (ctx) {
    resizeCtx = ctx;
    if (charts.watchResize.on) return;
    charts.watchResize.on = true;
    lastW = root.innerWidth;
    root.addEventListener('resize', function () {
      if (root.innerWidth === lastW) return;
      lastW = root.innerWidth;
      root.clearTimeout(resizeTimer);
      resizeTimer = root.setTimeout(function () {
        if (resizeCtx && document.querySelector('[data-view="overview"], [data-view="metrics"]')) resizeCtx.navigate(root.location.hash);
      }, 150);
    });
  };

  charts.legend = function (items) {
    return h('ul.ch-legend', null, items.map(function (it) {
      return h('li', null, h('span.ch-legend__sw.ch-sw' + it.n, { 'aria-hidden': 'true' }), h('span', null, it.text));
    }));
  };
})(typeof self !== 'undefined' ? self : this);
