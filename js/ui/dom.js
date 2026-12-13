/* Akış · ortak arayüz yardımcıları (Akis.ui) ve ekran kaydı (Akis.views).
 *
 * Bu dosya ilk yüklenen arayüz dosyasıdır; ekran dosyaları Akis.views.<ad> = { render(root, ctx) } olarak kaydolur.
 * Diğer ui dosyaları (toast, dialog, theme, ...) Akis.ui'ye kendi parçalarını ekler.
 */
(function (root) {
  var A = root.Akis = root.Akis || {};
  A.views = A.views || {};
  var ui = A.ui = A.ui || {};

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var XLINK_NS = 'http://www.w3.org/1999/xlink';

  // ---------- öğe kurucu ----------
  // h('div.kutu.ikinci#kimlik', { 'data-x': 1, class: 'ek', onclick: fn, hidden: true }, 'metin', child, [child, ...])
  //  - tag: 'etiket' ya da 'etiket.sinif#kimlik'
  //  - attrs: class | className, style (metin ya da nesne), dataset (nesne), on<olay> (işlev),
  //           value/checked/disabled/selected/textContent/innerText gibi DOM özellikleri, geri kalanı öznitelik
  //  - false/null/undefined öznitelik ve çocuklar atlanır; true boş öznitelik olur
  //  - çocuk: metin/sayı (metin düğümü), Node, dizi (düzleştirilir)
  var PROPS = { value: 1, checked: 1, selected: 1, disabled: 1, indeterminate: 1, textContent: 1, innerText: 1, scrollTop: 1, scrollLeft: 1, tabIndex: 1 };
  var TAG_RE = /^([a-zA-Z][a-zA-Z0-9-]*)((?:[.#][^.#\s]+)*)$/;

  function applyAttrs(el, attrs) {
    if (!attrs) return;
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'class' || k === 'className') { el.className = el.className ? el.className + ' ' + v : String(v); return; }
      if (k === 'style') {
        if (typeof v === 'string') el.setAttribute('style', v);
        else Object.keys(v).forEach(function (p) {
          if (p.indexOf('--') === 0) el.style.setProperty(p, v[p]); else el.style[p] = v[p];
        });
        return;
      }
      if (k === 'dataset') { Object.keys(v).forEach(function (d) { if (v[d] !== null && v[d] !== undefined && v[d] !== false) el.dataset[d] = v[d]; }); return; }
      if (k.length > 2 && k.charAt(0) === 'o' && k.charAt(1) === 'n' && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v);
        return;
      }
      if (PROPS[k]) { el[k] = v; return; }
      el.setAttribute(k, v === true ? '' : String(v));
    });
  }

  function appendChildren(el, kids) {
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c === null || c === undefined || c === false || c === true) continue;
      if (Array.isArray(c)) { appendChildren(el, c); continue; }
      if (c && c.nodeType) { el.appendChild(c); continue; }
      el.appendChild(document.createTextNode(String(c)));
    }
  }

  function h(tag, attrs) {
    var m = TAG_RE.exec(tag);
    var name = m ? m[1] : tag;
    var el = document.createElement(name);
    if (m && m[2]) {
      m[2].replace(/([.#])([^.#]+)/g, function (_, kind, val) {
        if (kind === '#') el.id = val; else el.classList.add(val);
        return '';
      });
    }
    var rest = 2;
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { rest = 1; attrs = null; }
    applyAttrs(el, attrs);
    appendChildren(el, Array.prototype.slice.call(arguments, rest));
    return el;
  }

  // SVG öğesi kurucu (grafikler için): svg('svg', {viewBox: '0 0 10 10'}, svg('path', {d: '...'}))
  function svg(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'class' || k === 'className') { el.setAttribute('class', v); return; }
      if (k === 'style' && typeof v === 'object') { Object.keys(v).forEach(function (p) { el.style[p] = v[p]; }); return; }
      if (k.length > 2 && k.charAt(0) === 'o' && k.charAt(1) === 'n' && typeof v === 'function') { el.addEventListener(k.slice(2).toLowerCase(), v); return; }
      if (k === 'href') { el.setAttribute('href', v); el.setAttributeNS(XLINK_NS, 'xlink:href', v); return; }
      el.setAttribute(k, v === true ? '' : String(v));
    });
    var kids = Array.prototype.slice.call(arguments, 2);
    (function add(list) {
      list.forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        if (Array.isArray(c)) { add(c); return; }
        el.appendChild(c && c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return el;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  // Sprite'tan simge: icon('plus') → <svg class="icon"><use href="#i-plus"/></svg>
  function icon(name, cls) {
    var el = svg('svg', { class: 'icon' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', focusable: 'false' });
    var use = svg('use', { href: '#i-' + name });
    el.appendChild(use);
    return el;
  }

  // Etiketli form alanı: field('Başlık', input, 'ipucu')
  function field(label, control, hint, forId) {
    if (control && control.id === '' && forId !== false) control.id = 'f' + (field.n = (field.n || 0) + 1);
    return h('div.field', null,
      label ? h('label.label', { for: control && control.id }, label) : null,
      control,
      hint ? h('span.hint', null, hint) : null);
  }

  // Metin girişinde mi? (kısayollar yalnız Escape dışında girişteyken susar)
  function isTyping(target) {
    if (!target || !target.tagName) return false;
    var t = target.tagName;
    if (t === 'TEXTAREA' || t === 'SELECT') return true;
    if (t === 'INPUT') {
      var type = (target.getAttribute('type') || 'text').toLowerCase();
      return ['button', 'checkbox', 'radio', 'submit', 'reset', 'file', 'range', 'color', 'image'].indexOf(type) === -1;
    }
    return !!target.isContentEditable;
  }

  // ---------- biçimleme (Türkçe) ----------
  function dates() { return A.dates; }
  var fmt = {
    // 1234 → "1.234" (tr)
    num: function (n) { return n === null || n === undefined || isNaN(n) ? '–' : Number(n).toLocaleString('tr-TR'); },
    // Ondalık: dec basamakla, virgüllü ("0,42")
    dec: function (n, dec) {
      if (n === null || n === undefined || isNaN(n)) return '–';
      return Number(n).toLocaleString('tr-TR', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
    },
    // 0.4234 → "%42"
    pct: function (ratio, dec) {
      if (ratio === null || ratio === undefined || isNaN(ratio)) return '–';
      return '%' + fmt.dec(ratio * 100, dec || 0);
    },
    // 5 → "5 g" (kart rozeti, kısa); 5 → "5 gün" (cümle)
    days: function (n) { return n === null || n === undefined ? '–' : n + ' g'; },
    daysLong: function (n) { return n === null || n === undefined ? '–' : n + ' gün'; },
    // ts → "14 Ara"; "14 Aralık 2026"
    date: function (ts) { return dates().fmtShort(ts); },
    dateLong: function (ts) { return dates().fmtLong(ts); },
    // "2026-12-18" → "18 Ara"
    day: function (s) { return s ? dates().fmtShort(dates().parseDay(s)) : ''; },
    dayLong: function (s) { return s ? dates().fmtLong(dates().parseDay(s)) : ''; },
    // ts → "14 Ara 12:00"
    dateTime: function (ts) {
      var d = new Date(ts);
      var p = function (n) { return n < 10 ? '0' + n : String(n); };
      return dates().fmtShort(ts) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    },
    // "2026-W50" → "50. hafta"
    week: function (key) { var m = /W(\d+)$/.exec(key || ''); return m ? parseInt(m[1], 10) + '. hafta' : key || ''; },
    // haftanın pazartesi ts'i → "7–13 Ara" (ay farklıysa "30 Kas – 6 Ara")
    weekRange: function (startTs) {
      var a = startTs, b = dates().addDays(startTs, 6);
      var da = new Date(a), db = new Date(b);
      if (da.getMonth() === db.getMonth()) return da.getDate() + '–' + dates().fmtShort(b);
      return dates().fmtShort(a) + ' – ' + dates().fmtShort(b);
    },
    // "2 pano", "5 kart" gibi: sayı + birim
    count: function (n, unit) { return fmt.num(n) + ' ' + unit; }
  };

  ui.h = h;
  ui.svg = svg;
  ui.clear = clear;
  ui.icon = icon;
  ui.field = field;
  ui.isTyping = isTyping;
  ui.fmt = fmt;
})(typeof self !== 'undefined' ? self : this);
