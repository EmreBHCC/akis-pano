/* Akış · genel klavye kısayolları (Akis.ui.keys)
 *
 * Kabuğun sahip olduğu kısayollar (hepsi event.key ile; Türkçe Q klavyede de çalışır):
 *   Ctrl+Z geri al · Ctrl+Shift+Z ve Ctrl+Y ileri al · / aramaya odaklan · ? kısayol penceresi · Escape
 * Metin girişindeyken (input/textarea/select/contenteditable) yalnız Escape işlenir; Ctrl+Z orada tarayıcının
 * kendi geri almasına bırakılır. Pencere açıkken hiçbiri çalışmaz (pencere kendi Escape/Tab'ını yönetir).
 * defaultPrevented olan olay atlanır: bir ekran kendi tuşunu sahiplenmek isterse preventDefault çağırır.
 * Pano ekranının tuşları (n, ok tuşları, Enter, b, Delete, Shift+ok) pano ekranına aittir.
 */
(function (root) {
  var ui = root.Akis.ui;
  var h = ui.h;

  var SHORTCUTS = [
    { group: 'Genel', items: [
      [['Ctrl', 'Z'], 'Geri al'],
      [['Ctrl', 'Shift', 'Z'], 'İleri al (Ctrl+Y de olur)'],
      [['/'], 'Aramaya git'],
      [['?'], 'Bu pencereyi aç'],
      [['Esc'], 'Panel, pencere ya da menüyü kapat']
    ] },
    { group: 'Pano', items: [
      [['n'], 'İlk sütunda yeni kart yaz'],
      [['Shift', '→'], 'Odaktaki kartı sonraki sütuna taşı'],
      [['Shift', '←'], 'Odaktaki kartı önceki sütuna taşı'],
      [['↑'], 'Sütunda önceki karta geç'],
      [['↓'], 'Sütunda sonraki karta geç'],
      [['Enter'], 'Kart ayrıntısını aç'],
      [['b'], 'Kartı engelle ya da engeli kaldır'],
      [['Delete'], 'Kartı sil']
    ] }
  ];

  function shortcutsDialog() {
    var body = h('div.shortcuts', null, SHORTCUTS.map(function (g) {
      return h('section.shortcuts__group', null,
        h('h3', null, g.group),
        h('dl.shortcuts__list', null, g.items.map(function (it) {
          var keys = [];
          it[0].forEach(function (k, i) { if (i) keys.push(' + '); keys.push(h('kbd.kbd', null, k)); });
          return h('div.shortcuts__row', null, h('dt', null, keys), h('dd', null, it[1]));
        })));
    }));
    return ui.dialog({
      kind: 'shortcuts', title: 'Klavye kısayolları', body: body,
      actions: [{ action: 'close', label: 'Kapat', variant: 'primary' }]
    });
  }

  function init(hd) {
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.isComposing) return;
      if (ui.dialog.isOpen()) return;
      var key = e.key;
      var typing = ui.isTyping(e.target);

      if (key === 'Escape') {
        if (hd.menuOpen && hd.menuOpen()) { e.preventDefault(); hd.closeMenu(); return; }
        var drawer = document.querySelector('[data-role="drawer"][data-open="true"]');
        if (drawer) {
          var close = drawer.querySelector('[data-action="close"]');
          if (close) { e.preventDefault(); close.click(); }
        }
        return;
      }
      if (typing) return;

      var mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey) {
        var k = key.length === 1 ? key.toLowerCase() : key;
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); hd.undo(); return; }
        if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); hd.redo(); return; }
        return;
      }
      if (e.altKey || mod) return;

      if (key === '/') {
        var search = document.querySelector('[data-role="search"]');
        if (search) { e.preventDefault(); search.focus(); if (search.select) search.select(); }
        return;
      }
      if (key === '?') { e.preventDefault(); shortcutsDialog(); }
    });
  }

  ui.keys = { init: init, shortcuts: shortcutsDialog, list: SHORTCUTS };
})(typeof self !== 'undefined' ? self : this);
