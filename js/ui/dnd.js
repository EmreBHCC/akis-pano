/* Akış · sürükle-bırak (Akis.ui.dnd), Pointer Events
 *
 * dnd.attach(scrollEl, { onDrop(info), canStart(cardEl) }) → scrollEl üstündeki kartlar sürüklenebilir olur.
 *   info = { cardId, columnId, lane, beforeCardId }   (beforeCardId: bırakılan alandaki kart, önüne eklenir; null = alanın sonu)
 * dnd.isActive()          sürükleme sürüyor mu (pano çizimi bu sürede ertelenir)
 * dnd.onIdle(fn)          sürükleme bitince bir kez çağrılır
 *
 * Yerleşim kaymaz (B12): sürüklenen kartın kendisi yer tutucuya dönüşür (aynı boyut, akışta kalır),
 * hayalet kart position:fixed ve gövdeye eklenir, bırakma çizgisi mutlak konumludur.
 * Fare: 3 px eşik. Dokunmatik: 250 ms uzun basış (dikey kaydırma bozulmaz), sonra sürükleme.
 */
(function (root) {
  var A = root.Akis;
  var ui = A.ui;

  var THRESHOLD = 3;
  var HOLD_MS = 250;
  var HOLD_SLOP = 8;
  var EDGE = 56;
  var MAX_SPEED = 18;

  var S = null;              // etkin sürükleme durumu
  var pendingIdle = [];
  var suppressUntil = 0;

  function isActive() { return !!S && S.started; }
  function onIdle(fn) { if (!isActive()) fn(); else pendingIdle.push(fn); }

  function cleanup() {
    var s = S;
    if (!s) return;
    S = null;
    clearTimeout(s.holdTimer);
    cancelAnimationFrame(s.raf);
    if (s.started) {
      s.card.classList.remove('card--placeholder');
      if (s.ghost && s.ghost.parentNode) s.ghost.parentNode.removeChild(s.ghost);
      if (s.line && s.line.parentNode) s.line.parentNode.removeChild(s.line);
      if (s.overCol) s.overCol.removeAttribute('data-over');
      document.body.classList.remove('is-dragging');
      s.scrollEl.classList.remove('is-dragging');
      suppressUntil = Date.now() + 60;
    }
    try { s.card.releasePointerCapture(s.pointerId); } catch (e) { /* yakalama yoktu */ }
    s.card.removeEventListener('pointermove', onMove);
    s.card.removeEventListener('pointerup', onUp);
    s.card.removeEventListener('pointercancel', onCancel);
    s.card.removeEventListener('lostpointercapture', onCancel);
    document.removeEventListener('keydown', onKey, true);
    var q = pendingIdle; pendingIdle = [];
    q.forEach(function (fn) { try { fn(); } catch (e) { if (root.console) console.error(e); } });
  }

  function begin() {
    var s = S;
    if (!s || s.started) return;
    s.started = true;
    var r = s.card.getBoundingClientRect();
    s.offX = s.x - r.left; s.offY = s.y - r.top;
    var g = s.card.cloneNode(true);
    g.removeAttribute('data-card-id'); g.removeAttribute('data-column-id'); g.removeAttribute('tabindex');
    g.classList.add('card--ghost');
    g.setAttribute('aria-hidden', 'true');
    g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    g.style.left = '0px'; g.style.top = '0px';
    s.ghost = g;
    document.body.appendChild(g);
    s.card.classList.add('card--placeholder');
    document.body.classList.add('is-dragging');
    s.scrollEl.classList.add('is-dragging');
    s.line = document.createElement('div');
    s.line.className = 'drop-line';
    s.line.setAttribute('aria-hidden', 'true');
    if (s.touch && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* yok */ } }
    document.addEventListener('keydown', onKey, true);
    place();
  }

  function zoneAt(x, y) {
    var zones = S.scrollEl.querySelectorAll('[data-dropzone]');
    var std = null;
    var i, r, z;
    for (i = 0; i < zones.length; i++) {
      z = zones[i];
      if (z.getAttribute('data-lane') !== 'standard') continue;
      r = z.getBoundingClientRect();
      if (x >= r.left && x <= r.right) { std = z; break; }
    }
    if (!std) return null;
    var cid = std.getAttribute('data-column-id');
    for (i = 0; i < zones.length; i++) {
      z = zones[i];
      if (z.getAttribute('data-lane') !== 'expedite' || z.getAttribute('data-column-id') !== cid) continue;
      r = z.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) return z;
    }
    var sr = std.getBoundingClientRect();
    if (y < sr.top - 80 || y > sr.bottom + 80) return null;
    return std;
  }

  function place() {
    var s = S;
    if (!s || !s.started) return;
    s.ghost.style.transform = 'translate(' + Math.round(s.x - s.offX) + 'px,' + Math.round(s.y - s.offY) + 'px)';
    var zone = zoneAt(s.x, s.y);
    var colEl = zone ? zone.closest('.column') || zone.closest('[data-column-id]:not([data-dropzone])') : null;
    if (colEl !== s.overCol) {
      if (s.overCol) s.overCol.removeAttribute('data-over');
      s.overCol = colEl;
      if (colEl) colEl.setAttribute('data-over', 'true');
    }
    s.zone = zone;
    s.before = null;
    if (!zone) { if (s.line.parentNode) s.line.parentNode.removeChild(s.line); return; }
    var kids = zone.children;
    var before = null;
    var lineTop = null;
    var zr = zone.getBoundingClientRect();
    var last = null;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (!k.hasAttribute('data-card-id') || k === s.card || k.hidden) continue;
      var r = k.getBoundingClientRect();
      last = r;
      if (s.y < r.top + r.height / 2) { before = k; lineTop = r.top - zr.top + zone.scrollTop - 4; break; }
    }
    if (!before) lineTop = last ? last.bottom - zr.top + zone.scrollTop + 4 : 4;
    s.before = before ? before.getAttribute('data-card-id') : null;
    if (s.line.parentNode !== zone) zone.appendChild(s.line);
    s.line.style.top = Math.max(0, Math.round(lineTop) - 1) + 'px';
  }

  function autoScroll() {
    var s = S;
    if (!s || !s.started) return;
    var sr = s.scrollEl.getBoundingClientRect();
    var dx = 0;
    if (s.x < sr.left + EDGE) dx = -Math.ceil(MAX_SPEED * Math.min(1, (sr.left + EDGE - s.x) / EDGE));
    else if (s.x > sr.right - EDGE) dx = Math.ceil(MAX_SPEED * Math.min(1, (s.x - (sr.right - EDGE)) / EDGE));
    var dy = 0;
    if (s.zone) {
      var zr = s.zone.getBoundingClientRect();
      if (s.y < zr.top + EDGE) dy = -Math.ceil(MAX_SPEED * Math.min(1, (zr.top + EDGE - s.y) / EDGE));
      else if (s.y > zr.bottom - EDGE) dy = Math.ceil(MAX_SPEED * Math.min(1, (s.y - (zr.bottom - EDGE)) / EDGE));
    }
    if (dx) s.scrollEl.scrollLeft += dx;
    if (dy && s.zone) s.zone.scrollTop += dy;
    if (dx || dy) place();
    s.raf = requestAnimationFrame(autoScroll);
  }

  function onMove(e) {
    var s = S;
    if (!s || e.pointerId !== s.pointerId) return;
    s.x = e.clientX; s.y = e.clientY;
    if (!s.started) {
      var d = Math.max(Math.abs(s.x - s.sx), Math.abs(s.y - s.sy));
      if (s.touch) { if (d > HOLD_SLOP) cleanup(); return; }
      if (d >= THRESHOLD) { begin(); s.raf = requestAnimationFrame(autoScroll); }
      return;
    }
    e.preventDefault();
    place();
  }

  function onUp(e) {
    var s = S;
    if (!s || e.pointerId !== s.pointerId) return;
    if (!s.started) { cleanup(); return; }
    var info = null;
    if (s.zone) {
      info = {
        cardId: s.card.getAttribute('data-card-id'),
        columnId: s.zone.getAttribute('data-column-id'),
        lane: s.zone.getAttribute('data-lane'),
        beforeCardId: s.before
      };
    }
    var cb = s.opts.onDrop;
    cleanup();
    if (info && cb) cb(info);
  }

  function onCancel(e) {
    if (S && (!e || e.pointerId === S.pointerId)) cleanup();
  }

  function onKey(e) {
    if (e.key === 'Escape' && S) { e.preventDefault(); e.stopPropagation(); cleanup(); }
  }

  function attach(scrollEl, opts) {
    opts = opts || {};
    scrollEl.addEventListener('pointerdown', function (e) {
      if (S) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var card = e.target.closest ? e.target.closest('[data-card-id]') : null;
      if (!card || !scrollEl.contains(card)) return;
      if (e.target.closest('button, input, textarea, select, a')) return;
      if (opts.canStart && !opts.canStart(card)) return;
      var touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      S = {
        scrollEl: scrollEl, card: card, opts: opts, pointerId: e.pointerId, touch: touch,
        sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, started: false, raf: 0
      };
      try { card.setPointerCapture(e.pointerId); } catch (err) { /* yakalanamadı */ }
      card.addEventListener('pointermove', onMove);
      card.addEventListener('pointerup', onUp);
      card.addEventListener('pointercancel', onCancel);
      if (touch) {
        S.holdTimer = setTimeout(function () {
          if (!S) return;
          begin();
          S.raf = requestAnimationFrame(autoScroll);
        }, HOLD_MS);
      }
    });
    scrollEl.addEventListener('click', function (e) {
      if (Date.now() < suppressUntil) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    scrollEl.addEventListener('contextmenu', function (e) {
      if (S && S.touch) e.preventDefault();
    });
  }

  // Dokunmatikte sürükleme başladıysa sayfanın kaymasını engelle
  document.addEventListener('touchmove', function (e) {
    if (isActive() && e.cancelable) e.preventDefault();
  }, { passive: false });

  ui.dnd = { attach: attach, isActive: isActive, onIdle: onIdle };
})(typeof self !== 'undefined' ? self : this);
