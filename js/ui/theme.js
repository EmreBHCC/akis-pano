/* Akış · tema (Akis.ui.theme)
 *
 * settings.theme: 'system' | 'light' | 'dark'. 'system' prefers-color-scheme ile çözülür ve
 * sistem teması değişince canlı izlenir. Çözülen değer html[data-theme] olarak yazılır
 * (css/tokens.css bunu okur). Tercih ayrıca kayıtlı çalışma alanında (settings) durur.
 */
(function (root) {
  var ui = root.Akis.ui;
  var mq = null;
  var setting = 'system';
  var listeners = [];

  function media() {
    if (mq === null) {
      try { mq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : false; } catch (e) { mq = false; }
    }
    return mq;
  }
  function systemTheme() { var m = media(); return m && m.matches ? 'dark' : 'light'; }
  function resolve(s) { return s === 'light' || s === 'dark' ? s : systemTheme(); }

  function apply(s) {
    setting = (s === 'light' || s === 'dark') ? s : 'system';
    var resolved = resolve(setting);
    var el = document.documentElement;
    if (el.getAttribute('data-theme') !== resolved) el.setAttribute('data-theme', resolved);
    el.style.colorScheme = resolved;
    listeners.forEach(function (fn) { fn(resolved, setting); });
    return resolved;
  }

  var m = media();
  if (m) {
    var onChange = function () { if (setting === 'system') apply('system'); };
    if (m.addEventListener) m.addEventListener('change', onChange); else if (m.addListener) m.addListener(onChange);
  }

  ui.theme = {
    apply: apply,
    resolve: resolve,
    systemTheme: systemTheme,
    setting: function () { return setting; },
    current: function () { return document.documentElement.getAttribute('data-theme') || 'light'; },
    // Düğme: çözülen temanın tersine geç. Sonuç sistem temasına eşitse 'system' yazılır (düğmeyle sisteme dönülür).
    nextSetting: function () {
      var next = ui.theme.current() === 'dark' ? 'light' : 'dark';
      return next === systemTheme() ? 'system' : next;
    },
    onChange: function (fn) { listeners.push(fn); }
  };
})(typeof self !== 'undefined' ? self : this);
