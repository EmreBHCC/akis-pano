(function (root, factory) {
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.filelink = mod; }
})(typeof self !== 'undefined' ? self : this, function (root) {
  var DB_NAME = 'akis-pano';
  var STORE = 'handles';
  var HANDLE_KEY = 'yedek';
  var WRITE_DELAY = 1000;

  // env: { window, indexedDB, setTimeout, clearTimeout } (testler icin enjekte edilebilir).
  function create(env) {
    env = env || {};
    var timer = null;
    var pending = null;
    var waiters = [];

    function win() { return env.window || root; }
    function idb() { return env.indexedDB || (win() && win().indexedDB) || null; }
    function setT(fn, ms) { return (env.setTimeout || root.setTimeout.bind(root))(fn, ms); }
    function clearT(id) { return (env.clearTimeout || root.clearTimeout.bind(root))(id); }

    function isSupported() {
      var w = win();
      return !!(w && typeof w.showSaveFilePicker === 'function');
    }

    // ---- IndexedDB: tek kayitlik tutamac deposu ----
    function openDb() {
      return new Promise(function (resolve, reject) {
        var factory = idb();
        if (!factory) { reject(new Error('IndexedDB yok')); return; }
        var req = factory.open(DB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }
    function idbRun(mode, fn) {
      return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE, mode);
          var out = fn(tx.objectStore(STORE));
          tx.oncomplete = function () { db.close(); resolve(out && out.result); };
          tx.onerror = function () { db.close(); reject(tx.error); };
          tx.onabort = function () { db.close(); reject(tx.error); };
        });
      });
    }
    function getHandle() { return idbRun('readonly', function (s) { return s.get(HANDLE_KEY); }); }
    function putHandle(h) { return idbRun('readwrite', function (s) { return s.put(h, HANDLE_KEY); }); }
    function delHandle() { return idbRun('readwrite', function (s) { return s.delete(HANDLE_KEY); }); }

    // Kullanici hareketiyle cagrilmali. true: baglandi, false: iptal ya da desteklenmiyor.
    function link() {
      if (!isSupported()) return Promise.resolve(false);
      return win().showSaveFilePicker({
        suggestedName: 'akis-pano.json',
        types: [{ description: 'Akış yedeği', accept: { 'application/json': ['.json'] } }]
      }).then(function (handle) {
        return putHandle(handle).then(function () { return true; });
      }).catch(function (e) {
        if (e && e.name === 'AbortError') return false;
        return false;
      });
    }

    function permissionOf(handle, request) {
      var opts = { mode: 'readwrite' };
      var fn = request ? handle.requestPermission : handle.queryPermission;
      if (typeof fn !== 'function') return Promise.resolve('prompt');
      return fn.call(handle, opts).then(function (p) { return p === 'granted' ? 'granted' : 'prompt'; });
    }

    // "none" | "granted" | "prompt" | "error"
    function status() {
      if (!isSupported()) return Promise.resolve('none');
      return getHandle().then(function (h) {
        if (!h) return 'none';
        return permissionOf(h, false);
      }).catch(function () { return 'error'; });
    }

    // Kullanici hareketiyle cagrilmali; sonuc durumu doner.
    function requestPermission() {
      if (!isSupported()) return Promise.resolve('none');
      return getHandle().then(function (h) {
        if (!h) return 'none';
        return permissionOf(h, true);
      }).catch(function () { return 'error'; });
    }

    function flushWrite() {
      timer = null;
      var ws = pending;
      var ws_waiters = waiters;
      pending = null;
      waiters = [];
      function finish(v) { ws_waiters.forEach(function (r) { r(v); }); }
      getHandle().then(function (h) {
        if (!h) return false;
        return permissionOf(h, false).then(function (p) {
          if (p !== 'granted') return false;
          return h.createWritable().then(function (w) {
            return w.write(JSON.stringify(ws, null, 2)).then(function () { return w.close(); });
          }).then(function () { return true; });
        });
      }).then(finish, function () { finish(false); });
    }

    // 1 sn toplu yazar; yalniz izin "granted" iken dosyaya gider. Cozulen deger: yazildi mi.
    function write(ws) {
      if (!isSupported()) return Promise.resolve(false);
      pending = ws;
      var p = new Promise(function (resolve) { waiters.push(resolve); });
      if (timer === null) timer = setT(flushWrite, WRITE_DELAY);
      return p;
    }

    function unlink() {
      if (timer !== null) { clearT(timer); timer = null; }
      var w = waiters;
      pending = null;
      waiters = [];
      w.forEach(function (r) { r(false); });
      if (!idb()) return Promise.resolve();
      return delHandle().then(function () {}, function () {});
    }

    return {
      isSupported: isSupported,
      link: link,
      status: status,
      requestPermission: requestPermission,
      write: write,
      unlink: unlink
    };
  }

  var api = create();
  api.create = create;
  return api;
});
