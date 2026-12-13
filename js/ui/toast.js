/* Akış · bildirimler (Akis.ui.toast)
 *
 * toast({ text, kind, code, undo, actions, duration })
 *   text      Türkçe ileti.
 *   kind      'info' (varsayılan) | 'ok' | 'warn' | 'error'
 *   code      data-code (WIP_EXCEEDED, EMPTY_TITLE, ...). Aynı code + aynı metinle açık bildirim varsa yenisi
 *             eklenmez, eskisi tazelenir (art arda aynı bildirim yığılmaz).
 *   undo      true → "Geri al" düğmesi store.undo() çağırır; işlev → o çağrılır. Düğme [data-action="undo"].
 *   actions   [{ label, action, onClick }] ek düğmeler (data-action=action).
 *   duration  ms; varsayılan 5000 (geri al'lı ya da hata 8000); 0 = kapatılana dek kalır.
 * Döner { el, dismiss }.
 */
(function (root) {
  var ui = root.Akis.ui;
  var h = ui.h;
  var MAX = 4;
  var host = null;
  var undoImpl = null;      // app.js store.undo'yu buraya bağlar
  var ICONS = { info: 'info', ok: 'check', warn: 'alert', error: 'alert' };

  function getHost() {
    if (!host || !host.isConnected) host = document.querySelector('[data-role="toasts"]');
    if (!host) {
      host = h('div.toast-stack', { 'data-role': 'toasts', 'aria-live': 'polite', 'aria-atomic': 'false' });
      document.body.appendChild(host);
    }
    return host;
  }

  function toast(opts) {
    opts = opts || {};
    var kind = opts.kind || 'info';
    var code = opts.code || '';
    var container = getHost();

    // Aynı bildirim açıksa tazele
    if (code) {
      var same = Array.prototype.filter.call(container.querySelectorAll('[data-role="toast"]'), function (t) {
        return t.getAttribute('data-code') === code && t.querySelector('.toast__text').textContent === opts.text;
      })[0];
      if (same && same._toast) { same._toast.dismiss(true); }
    }

    var timer = null;
    var closed = false;
    var el = h('div.toast.toast--' + kind, { 'data-role': 'toast', 'data-code': code, 'data-kind': kind, role: kind === 'error' ? 'alert' : 'status' },
      ui.icon(ICONS[kind] || 'info', 'toast__icon'),
      h('span.toast__text', null, opts.text || ''));

    function dismiss(silent) {
      if (closed) return;
      closed = true;
      if (timer) clearTimeout(timer);
      if (el.parentNode) el.parentNode.removeChild(el);
    }

    if (opts.undo) {
      el.appendChild(h('button.btn.btn--ghost.btn--sm', {
        type: 'button', 'data-action': 'undo',
        onclick: function () {
          dismiss();
          if (typeof opts.undo === 'function') opts.undo();
          else if (undoImpl) undoImpl();
        }
      }, 'Geri al'));
    }
    (opts.actions || []).forEach(function (a) {
      el.appendChild(h('button.btn.btn--ghost.btn--sm', {
        type: 'button', 'data-action': a.action || '',
        onclick: function () { if (a.onClick) a.onClick(); dismiss(); }
      }, a.label));
    });
    el.appendChild(h('button.icon-btn.toast__close', { type: 'button', 'data-action': 'dismiss', 'aria-label': 'Bildirimi kapat', onclick: dismiss }, ui.icon('x')));

    var duration = opts.duration !== undefined ? opts.duration : ((opts.undo || kind === 'error' || kind === 'warn') ? 8000 : 5000);
    function arm() { if (duration > 0) { clearTimeout(timer); timer = setTimeout(dismiss, duration); } }
    el.addEventListener('mouseenter', function () { clearTimeout(timer); });
    el.addEventListener('mouseleave', arm);
    el.addEventListener('focusin', function () { clearTimeout(timer); });
    el.addEventListener('focusout', arm);

    container.appendChild(el);
    var all = container.querySelectorAll('[data-role="toast"]');
    for (var i = 0; i < all.length - MAX; i++) { if (all[i]._toast) all[i]._toast.dismiss(); }
    arm();

    var api = { el: el, dismiss: dismiss };
    el._toast = api;
    return api;
  }

  toast.setUndo = function (fn) { undoImpl = fn; };
  toast.clear = function () {
    Array.prototype.forEach.call(getHost().querySelectorAll('[data-role="toast"]'), function (t) { if (t._toast) t._toast.dismiss(); });
  };

  ui.toast = toast;
})(typeof self !== 'undefined' ? self : this);
