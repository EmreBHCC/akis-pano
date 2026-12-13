(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep, root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.persist = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep, root) {
  var KEY = 'akis-pano:v1';
  var BACKUP_PREFIX = 'akis-pano:bozuk:';
  var SAVE_DELAY = 300;

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function isQuota(e) {
    if (!e) return false;
    var n = e.name || '';
    return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      e.code === 22 || e.code === 1014;
  }

  // env: { storage, window, model, now, setTimeout, clearTimeout, document, Blob, URL }
  // Her alan istenirse enjekte edilir (testler); verilmezse tarayici global'i lazily okunur.
  function create(env) {
    env = env || {};
    var timer = null;
    var pending = null;
    var errorListeners = [];
    var unloadHooked = false;

    function storage() {
      if (env.storage) return env.storage;
      try { return root.localStorage || null; } catch (e) { return null; }
    }
    function win() {
      if (env.window) return env.window;
      return (root && typeof root.addEventListener === 'function') ? root : null;
    }
    function model() {
      if (env.model) return env.model;
      return dep('model', '../core/model.js');
    }
    function now() { return env.now ? env.now() : Date.now(); }
    function setT(fn, ms) { return (env.setTimeout || root.setTimeout.bind(root))(fn, ms); }
    function clearT(id) { return (env.clearTimeout || root.clearTimeout.bind(root))(id); }

    function emitError(code) {
      errorListeners.slice().forEach(function (fn) {
        try { fn(code); } catch (e) { /* dinleyici hatasi yazimi bozmaz */ }
      });
    }

    // Ham metni calisma alanina cevirir: { ok, workspace } | { ok:false, errors }
    function parse(raw) {
      var obj;
      try { obj = JSON.parse(raw); }
      catch (e) { return { ok: false, errors: ['JSON okunamadı: ' + (e && e.message ? e.message : e)] }; }
      var m = model();
      var r;
      try { r = m.migrate(obj); }
      catch (e) { return { ok: false, errors: ['Veri biçimi geçersiz: ' + (e && e.message ? e.message : e)] }; }
      if (!r || !r.ok) return { ok: false, errors: (r && r.errors && r.errors.length) ? r.errors : ['Veri okunamadı'] };
      if (typeof m.validateWorkspace === 'function') {
        var v;
        try { v = m.validateWorkspace(r.workspace); }
        catch (e) { return { ok: false, errors: ['Veri doğrulanamadı: ' + (e && e.message ? e.message : e)] }; }
        if (v && !v.ok) return { ok: false, errors: v.errors };
      }
      return { ok: true, workspace: r.workspace };
    }

    function load() {
      var st = storage();
      if (!st) return { status: 'empty' };
      var raw;
      try { raw = st.getItem(KEY); } catch (e) { return { status: 'empty' }; }
      if (raw === null || raw === undefined) return { status: 'empty' };
      var r = parse(raw);
      if (r.ok) return { status: 'ok', workspace: r.workspace };
      // Bozuk ham veri aynen yedeklenir; asil anahtara dokunulmaz.
      try { st.setItem(BACKUP_PREFIX + now(), raw); } catch (e) { /* yedek yazilamadiysa ham veri yine de doner */ }
      return { status: 'corrupt', raw: raw, errors: r.errors };
    }

    function writeNow() {
      if (pending === null) return;
      var st = storage();
      if (!st) return;
      var text;
      try { text = JSON.stringify(pending); }
      catch (e) { pending = null; emitError('write'); return; }
      try {
        st.setItem(KEY, text);
        pending = null;
      } catch (e) {
        // Bekleyen durum korunur: sonraki flush yeniden dener.
        emitError(isQuota(e) ? 'quota' : 'write');
      }
    }

    function hookUnload() {
      if (unloadHooked) return;
      var w = win();
      if (!w) return;
      unloadHooked = true;
      w.addEventListener('pagehide', flush);
      w.addEventListener('beforeunload', flush);
    }

    function save(ws) {
      pending = ws;
      hookUnload();
      if (timer !== null) return;
      timer = setT(function () { timer = null; writeNow(); }, SAVE_DELAY);
    }

    function flush() {
      if (timer !== null) { clearT(timer); timer = null; }
      writeNow();
    }

    function onError(cb) {
      errorListeners.push(cb);
      return function () { errorListeners = errorListeners.filter(function (f) { return f !== cb; }); };
    }

    function exportText(ws) { return JSON.stringify(ws, null, 2); }

    function download(ws) {
      var doc = env.document || (typeof document !== 'undefined' ? document : null);
      var BlobC = env.Blob || (typeof Blob !== 'undefined' ? Blob : null);
      var URLC = env.URL || (typeof URL !== 'undefined' ? URL : null);
      var d = new Date(now());
      var name = 'akis-yedek-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
      if (!doc || !BlobC || !URLC) return name;
      var blob = new BlobC([exportText(ws)], { type: 'application/json' });
      var url = URLC.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url;
      a.download = name;
      if (doc.body) doc.body.appendChild(a);
      a.click();
      if (a.remove) a.remove(); else if (doc.body) doc.body.removeChild(a);
      setT(function () { URLC.revokeObjectURL(url); }, 0);
      return name;
    }

    function readFile(file) {
      return new Promise(function (resolve) {
        function done(text) {
          try {
            var r = parse(text);
            resolve(r.ok ? { ok: true, workspace: r.workspace } : { ok: false, errors: r.errors });
          } catch (e) {
            resolve({ ok: false, errors: [String(e && e.message ? e.message : e)] });
          }
        }
        function fail(e) { resolve({ ok: false, errors: ['Dosya okunamadı: ' + (e && e.message ? e.message : e)] }); }
        if (!file) { resolve({ ok: false, errors: ['Dosya seçilmedi'] }); return; }
        try {
          if (typeof file.text === 'function') {
            Promise.resolve(file.text()).then(done, fail);
          } else if (typeof FileReader !== 'undefined') {
            var fr = new FileReader();
            fr.onload = function () { done(String(fr.result)); };
            fr.onerror = function () { fail(fr.error); };
            fr.readAsText(file);
          } else {
            fail(new Error('okuma desteklenmiyor'));
          }
        } catch (e) { fail(e); }
      });
    }

    function onExternalChange(cb) {
      var w = win();
      if (!w) return function () {};
      function handler(e) {
        if (!e || e.key !== KEY) return;
        if (e.storageArea && storage() && e.storageArea !== storage()) return;
        var ws = null;
        if (typeof e.newValue === 'string') {
          try {
            var r = parse(e.newValue);
            ws = r.ok ? r.workspace : null;
          } catch (err) { ws = null; }
        }
        cb(ws);
      }
      w.addEventListener('storage', handler);
      return function () { w.removeEventListener('storage', handler); };
    }

    return {
      KEY: KEY,
      load: load,
      save: save,
      flush: flush,
      exportText: exportText,
      download: download,
      readFile: readFile,
      onExternalChange: onExternalChange,
      onError: onError
    };
  }

  var api = create();
  api.create = create;
  return api;
});
