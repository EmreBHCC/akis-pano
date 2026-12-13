/* Akış · pencereler (Akis.ui.dialog)
 *
 * var d = Akis.ui.dialog({
 *   kind: 'confirm-delete',          // data-kind (zorunlu kancalar için)
 *   title: 'Kartı sil',
 *   body: Node | string | function (d) → Node,
 *   actions: [ { action: 'cancel', label: 'Vazgeç' },
 *              { action: 'confirm', label: 'Sil', variant: 'danger' | 'primary' | '', onClick: function (d, ev) { return false; // false: pencere açık kalır
 *                       } } ],
 *   dismissible: true,               // Escape ve arka plana tıklama kapatır ('cancel' ile)
 *   initialFocus: '[data-role=x]' | Node
 * });
 * d.promise  → kapanışta eylem adıyla ('confirm', 'cancel', ...) çözülür; kapatma (Escape/arka plan) 'cancel'.
 * d.el (.dialog, [data-role="dialog"][data-kind]), d.body (içerik kabı), d.foot, d.close(sonuç), d.setBusy(bool).
 * Eylem düğmesi [data-action=<action>]. Tek satırlık girişte Enter, varsa 'primary' eylemi tetikler.
 * Yardımcılar: dialog.confirm, dialog.wipStrict, dialog.blockReason, dialog.isOpen(), dialog.closeAll().
 */
(function (root) {
  var ui = root.Akis.ui;
  var h = ui.h;
  var stack = [];
  var uid = 0;
  var hooked = false;

  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }

  function onKeydown(e) {
    var top = stack[stack.length - 1];
    if (!top) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (top.opts.dismissible !== false) top.close('cancel');
      return;
    }
    if (e.key === 'Tab') {
      var list = Array.prototype.filter.call(top.el.querySelectorAll(FOCUSABLE), visible);
      if (!list.length) { e.preventDefault(); top.el.focus(); return; }
      var first = list[0], last = list[list.length - 1];
      var a = document.activeElement;
      if (!top.el.contains(a)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (a === first || a === top.el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      var t = e.target;
      if (t && t.tagName === 'INPUT' && top.el.contains(t) && ['text', 'search', 'number', 'email', 'url', 'tel', 'password', 'date', ''].indexOf((t.getAttribute('type') || '').toLowerCase()) !== -1) {
        var primary = top.el.querySelector('[data-primary="true"]');
        if (primary && !primary.disabled) { e.preventDefault(); primary.click(); }
      }
    }
  }

  function hook() {
    if (hooked) return;
    hooked = true;
    document.addEventListener('keydown', onKeydown, true);
  }

  function dialog(opts) {
    opts = opts || {};
    hook();
    var id = 'dlg-' + (++uid);
    var previous = document.activeElement;
    var resolveFn;
    var promise = new Promise(function (res) { resolveFn = res; });
    var closed = false;
    var self = { opts: opts, promise: promise };

    var bodyBox = h('div.dialog__body');
    var foot = h('div.dialog__foot');
    var closeBtn = h('button.icon-btn', { type: 'button', 'data-action': 'close-dialog', 'aria-label': 'Kapat', onclick: function () { self.close('cancel'); } }, ui.icon('x'));
    var el = h('div.dialog', {
      'data-role': 'dialog', 'data-kind': opts.kind || '', role: opts.role || 'dialog', 'aria-modal': 'true',
      'aria-labelledby': id + '-t', tabindex: '-1'
    },
      h('div.dialog__head', null, h('h2', { id: id + '-t' }, opts.title || ''), opts.dismissible === false ? null : closeBtn),
      bodyBox);
    var backdrop = h('div.dialog-backdrop', { 'data-role': 'dialog-backdrop' }, el);

    var downOnBackdrop = false;
    backdrop.addEventListener('mousedown', function (e) { downOnBackdrop = e.target === backdrop; });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop && downOnBackdrop && opts.dismissible !== false) self.close('cancel');
    });

    function setBody(b) {
      ui.clear(bodyBox);
      var content = typeof b === 'function' ? b(self) : b;
      if (typeof content === 'string') bodyBox.appendChild(h('p', null, content));
      else if (content) bodyBox.appendChild(content);
    }

    var actions = opts.actions || [];
    actions.forEach(function (a) {
      var cls = 'btn' + (a.variant === 'primary' ? ' btn--primary' : a.variant === 'danger' ? ' btn--danger' : a.variant === 'ghost' ? ' btn--ghost' : '');
      var btn = h('button', {
        class: cls, type: 'button', 'data-action': a.action,
        'data-primary': (a.primary || a.variant === 'primary' || a.variant === 'danger') ? 'true' : null,
        onclick: function (ev) {
          if (a.onClick && a.onClick(self, ev) === false) return;
          self.close(a.action);
        }
      }, a.label);
      foot.appendChild(btn);
    });
    // Birden çok "primary" varsa Enter ilkini tetikler; danger tek başına primary sayılır.
    var prim = foot.querySelectorAll('[data-primary="true"]');
    for (var i = 1; i < prim.length; i++) prim[i].removeAttribute('data-primary');
    if (actions.length) el.appendChild(foot);

    self.el = el;
    self.backdrop = backdrop;
    self.body = bodyBox;
    self.foot = foot;
    self.setBody = setBody;
    self.setBusy = function (b) { Array.prototype.forEach.call(foot.querySelectorAll('button'), function (x) { x.disabled = !!b; }); };
    self.close = function (result) {
      if (closed) return;
      closed = true;
      var idx = stack.indexOf(self);
      if (idx >= 0) stack.splice(idx, 1);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (previous && previous.isConnected && previous.focus) { try { previous.focus({ preventScroll: true }); } catch (e) { /* odak verilemedi */ } }
      if (opts.onClose) opts.onClose(result);
      resolveFn(result === undefined ? 'cancel' : result);
    };

    setBody(opts.body);
    document.body.appendChild(backdrop);
    stack.push(self);

    var initial = opts.initialFocus;
    var target = typeof initial === 'string' ? el.querySelector(initial) : initial;
    if (!target) target = bodyBox.querySelector('input:not([type="hidden"]):not([type="file"]), textarea, select');
    if (!target) target = foot.querySelector('[data-primary="true"]') || foot.querySelector('button');
    (target || el).focus();
    return self;
  }

  dialog.isOpen = function () { return stack.length > 0; };
  dialog.top = function () { return stack[stack.length - 1] || null; };
  dialog.closeAll = function () { stack.slice().forEach(function (d) { d.close('cancel'); }); };

  // confirm({ title, text, confirmLabel, cancelLabel, danger, kind }) → Promise<boolean>
  dialog.confirm = function (o) {
    o = o || {};
    var d = dialog({
      kind: o.kind || 'confirm-delete',
      title: o.title || 'Emin misin?',
      body: o.body || h('p', null, o.text || ''),
      actions: [
        { action: 'cancel', label: o.cancelLabel || 'Vazgeç' },
        { action: 'confirm', label: o.confirmLabel || 'Sil', variant: o.danger === false ? 'primary' : 'danger' }
      ],
      initialFocus: '[data-action="cancel"]'
    });
    return d.promise.then(function (r) { return r === 'confirm'; });
  };

  // wipStrict({ columnName, count, limit }) → Promise<'force' | 'cancel'>
  dialog.wipStrict = function (o) {
    o = o || {};
    var d = dialog({
      kind: 'wip-strict',
      title: 'WIP sınırı aşılıyor',
      body: h('p', null, 'Bu pano katı WIP kullanıyor. "' + (o.columnName || 'Sütun') + '" sütunu ' + o.limit + ' kartla sınırlı' +
        (o.count !== undefined ? '; yine de taşırsan ' + o.count + '/' + o.limit + ' olur.' : '.')),
      actions: [
        { action: 'cancel', label: 'Vazgeç' },
        { action: 'force', label: 'Yine de taşı', variant: 'danger' }
      ],
      initialFocus: '[data-action="cancel"]'
    });
    return d.promise.then(function (r) { return r === 'force' ? 'force' : 'cancel'; });
  };

  // blockReason({ title, initial }) → Promise<string | null> (null: vazgeçildi)
  dialog.blockReason = function (o) {
    o = o || {};
    var input = h('input.input', { type: 'text', 'data-role': 'block-reason', placeholder: 'Örn. API anahtarı bekleniyor', value: o.initial || '', maxlength: 200, 'aria-label': 'Engel nedeni' });
    var hint = h('span.hint', null, 'Engel nedeni kayda geçer; engel kalkınca süre hesaplara yansır.');
    var d = dialog({
      kind: 'block-reason',
      title: o.title || 'Kartı engelle',
      body: h('div.field', null, h('label.label', null, 'Neden engelli?'), input, hint),
      actions: [
        { action: 'cancel', label: 'Vazgeç' },
        {
          action: 'confirm', label: 'Engelle', variant: 'primary',
          onClick: function () {
            if (!input.value.trim()) { input.setAttribute('aria-invalid', 'true'); hint.textContent = 'Bir neden yaz.'; input.focus(); return false; }
          }
        }
      ],
      initialFocus: input
    });
    return d.promise.then(function (r) { return r === 'confirm' ? input.value.trim() : null; });
  };

  ui.dialog = dialog;
})(typeof self !== 'undefined' ? self : this);
