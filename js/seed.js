(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.seed = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  var DAY = 86400000;
  var MIN = 60000;

  // SOZLESME §4 ile ayni PRNG (kopya).
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function p2(n) { return n < 10 ? '0' + n : '' + n; }
  function p3(n) { return n < 10 ? '00' + n : n < 100 ? '0' + n : '' + n; }

  // ---- Yerel takvim yardimcilari (js/core'a bagimli degil) ----
  function dayTs(now, off, h, m) {
    var d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - off);
    d.setHours(h, m || 0, 0, 0);
    return d.getTime();
  }
  function weekdayOf(now, off) {
    var d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - off);
    return d.getDay();
  }
  // Hafta sonuna dusen gunu onceki cumaya kaydirir (offset buyur).
  function weekdayAdj(now, off) {
    var wd = weekdayOf(now, off);
    if (wd === 0) return off + 2;
    if (wd === 6) return off + 1;
    return off;
  }
  function dayStrAt(now, plusDays) {
    var d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + plusDays);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function dayStrTs(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function isoWeekKey(ts) {
    var d = new Date(ts);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 3); // haftanin persembesi
    var y = d.getFullYear();
    var doy = Math.round((Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / DAY);
    return y + '-W' + p2(Math.floor(doy / 7) + 1);
  }

  // ---- Pano sablonlari (SOZLESME §6 ile ayni adlar ve sinirlar) ----
  var COLS = {
    kisisel: [
      { n: 'Birikim', type: 'backlog', wip: null, policy: 'Fikirler ve istekler. Üstteki önce.' },
      { n: 'Sıradaki', type: 'queue', wip: 3, policy: 'Giriş: ne yapılacağı belli, hemen başlanabilir.' },
      { n: 'Yapılıyor', type: 'active', wip: 2, policy: 'Giriş: Sıradaki\'nin en üstünden çekilir. Çıkış: bitti tanımı sağlandı.' },
      { n: 'Bitti', type: 'done', wip: null, policy: 'Teslim edildi ya da kullanıldı.' }
    ],
    yazilim: [
      { n: 'Birikim', type: 'backlog', wip: null, policy: '' },
      { n: 'Hazır', type: 'queue', wip: 3, policy: '' },
      { n: 'Geliştirme', type: 'active', wip: 2, policy: '' },
      { n: 'Gözden geçirme', type: 'active', wip: 2, policy: '' },
      { n: 'Bitti', type: 'done', wip: null, policy: '' }
    ]
  };

  // Sutun anahtarlari: bk birikim, q kuyruk, a/dev aktif, rev gozden gecirme, d bitti.
  var COLKEY = {
    kisisel: { bk: 0, q: 1, a: 2, d: 3 },
    yazilim: { bk: 0, q: 1, dev: 2, rev: 3, d: 4 }
  };

  var GENERIC_CHECKLISTS = [
    ['Taslağı çıkar', 'Gözden geçir', 'Teslim et'],
    ['Gerekenleri topla', 'Uygula', 'Kontrol et'],
    ['Hazırlık', 'Asıl iş', 'Son kontrol', 'Not al']
  ];

  // ---- Pano verileri ----
  // Biten kart: [baslik, 'etiket,etiket', secenekler]
  //   doneOff: kac gun once bitti (0 = bugun); minCycle; block: engel nedeni; bounce; fixed; cls
  // WIP kart: { t, tags, col, startOff, actOff, revOff, direct, cls, due (+gun), desc, chk, blocked, blocks }
  var BOARDS = [
    {
      key: 's', id: 'b_site', name: 'Örnek · Kişisel site', color: 'blue', kind: 'kisisel', profile: 'mid',
      done: [
        ['Giriş sayfası tasarımı', 'tasarım', { doneOff: 0, minCycle: 3 }],
        ['Portföy için proje görselleri', 'tasarım,içerik'],
        ['Hakkımda metnini yeniden yaz', 'içerik'],
        ['Koyu tema renk paleti', 'tasarım', { fixed: true }],
        ['İletişim formu doğrulaması', 'teknik', { block: 'Form servisinden yanıt bekleniyor', minCycle: 4 }],
        ['Site haritası ve robots.txt', 'seo,teknik'],
        ['Görsel boyutlarını sıkıştır', 'teknik'],
        ['Blog yazısı: Kanban ile kişisel planlama', 'içerik'],
        ['Mobil menü hatası düzeltmesi', 'teknik', { cls: 'expedite' }],
        ['Yazı tipini sistem yazı tipine geçir', 'tasarım,teknik'],
        ['Sayfa yükleme süresini ölç', 'teknik,seo'],
        ['404 sayfası', 'tasarım'],
        ['Alan adı yenilemesi', 'teknik', { fixed: true }],
        ['Erişilebilirlik denetimi', 'erişilebilirlik', { block: 'Ekran okuyucu test cihazı ödünç bekleniyor', minCycle: 5 }],
        ['Paylaşım önizleme görselleri', 'seo,tasarım'],
        ['Özgeçmişi indirilebilir PDF yap', 'içerik']
      ],
      backlog: [
        ['RSS beslemesi ekle', 'teknik', 'Blog yazıları için basit bir besleme.'],
        ['Proje sayfalarına ekran görüntüsü galerisi', 'tasarım', ''],
        ['Koyu temaya geçiş animasyonu', 'tasarım', ''],
        ['Gizlilik dostu ziyaretçi istatistiği', 'seo,teknik', 'Çerezsiz, yalnız sayfa görüntüleme sayısı.']
      ],
      wip: [
        { t: 'SSL sertifikası yenileme', tags: 'teknik', col: 'a', direct: true, startOff: 1, cls: 'expedite',
          desc: 'Sertifika bu hafta doluyor; otomatik yenileme kurulu değil.',
          chk: [['Yenileme isteğini oluştur', true], ['Sunucuya yükle', false], ['Otomatik yenilemeyi aç', false]] },
        { t: 'Yeni portföy projesi: Akış panosu sayfası', tags: 'içerik,tasarım', col: 'a', startOff: 17, actOff: 14,
          desc: 'Akış panosunu anlatan proje sayfası; ekran görüntüleri ve kısa bir hikaye.',
          chk: [['Sayfa iskeleti', true], ['Metni yaz', true], ['Ekran görüntülerini ekle', false]],
          blocked: { reason: 'Ekran görüntüleri için panonun son sürümü bekleniyor', sinceOff: 4 },
          blocks: [{ reason: 'Metin için arkadaş yorumu bekleniyor', fromOff: 11, toOff: 9 }] },
        { t: 'Blog yazısı: Yerel öncelikli uygulamalar', tags: 'içerik', col: 'q', startOff: 3, cls: 'fixed', due: 22,
          desc: 'Verinin kullanıcıda kalması üzerine kısa bir yazı.' }
      ]
    },
    {
      key: 'm', id: 'b_mobil', name: 'Örnek · Mobil uygulama', color: 'violet', kind: 'yazilim', profile: 'long',
      done: [
        ['Bildirim izni akışı', 'arayüz'],
        ['Giriş ekranı klavye uyumu', 'arayüz,hata'],
        ['Oturum süresi dolunca yenileme', 'api', { block: 'Sunucu tarafı yenileme uç noktası bekleniyor', minCycle: 4, bounce: true }],
        ['Profil fotoğrafı yükleme', 'arayüz,api'],
        ['Çevrimdışı mod için yerel önbellek', 'performans'],
        ['Uygulama simgesi ve açılış ekranı', 'arayüz'],
        ['Ayarlar ekranı', 'arayüz'],
        ['Koyu tema', 'arayüz', { fixed: true }],
        ['Çökme raporlarını topla', 'test'],
        ['Parola sıfırlama e-postası', 'api'],
        ['Liste kaydırma performansı', 'performans', { block: 'Test cihazı başka projede kullanılıyor', minCycle: 4 }],
        ['Ödeme ekranı yerleşim hatası', 'hata', { cls: 'expedite' }],
        ['Tanıtım turu', 'arayüz', { bounce: true, minCycle: 5 }],
        ['Biyometrik giriş', 'api,test'],
        ['Sürüm numarası ve güncelleme uyarısı', 'api'],
        ['Erişilebilirlik etiketleri', 'arayüz,test']
      ],
      backlog: [
        ['Ana ekran bileşeni (widget) desteği', 'arayüz', ''],
        ['Tablet yerleşimi', 'arayüz', ''],
        ['Uygulama içi geri bildirim formu', 'arayüz,api', 'Kullanıcı notu ve ekran görüntüsüyle birlikte.'],
        ['İngilizce dil desteği', 'arayüz', ''],
        ['Paylaş menüsü', 'arayüz', '']
      ],
      wip: [
        { t: 'Push bildirim kanalları', tags: 'api', col: 'q', startOff: 2,
          desc: 'Bildirimleri türüne göre kapatılabilir kanallara böl.' },
        { t: 'Arama ekranı', tags: 'arayüz', col: 'dev', startOff: 2, actOff: 1, cls: 'fixed', due: 2,
          desc: 'Son aramalar ve öneriler; sonuç yokken boş durum.',
          chk: [['Arama kutusu', true], ['Sonuç listesi', false], ['Boş durum', false]] },
        { t: 'Favoriler listesi senkronu', tags: 'api', col: 'dev', startOff: 6, actOff: 5,
          desc: 'Favoriler cihazlar arasında eşitlensin.',
          chk: [['Yerel depo', true], ['Sunucu senkronu', false]],
          blocked: { reason: 'API uç noktası henüz yayında değil', sinceOff: 2 } },
        { t: 'Profil ekranı yenilemesi', tags: 'arayüz,test', col: 'rev', startOff: 8, actOff: 7, revOff: 1,
          chk: [['Yeni yerleşim', true], ['Erişilebilirlik kontrolü', true], ['Gözden geçirme notlarını işle', false]] }
      ]
    },
    {
      key: 'e', id: 'b_evis', name: 'Örnek · Ev ve iş', color: 'amber', kind: 'kisisel', profile: 'short',
      done: [
        ['Fatura klasörünü düzenle', 'ev,finans', { doneOff: 0, minCycle: 2 }],
        ['Araç bakımı randevusu', 'ev'],
        ['Dolap düzenleme', 'ev'],
        ['Yıllık izin planı', 'iş'],
        ['Doğalgaz faturası itirazı', 'finans', { block: 'Şirketten yanıt bekleniyor', minCycle: 5 }],
        ['Balkon bitkilerini değiştir', 'ev'],
        ['Kütüphane kartını yenile', 'ev'],
        ['Diş kontrolü randevusu', 'sağlık', { fixed: true }],
        ['Ev sigortası teklifleri', 'finans', { block: 'Üçüncü teklif bekleniyor', minCycle: 4 }],
        ['Garanti belgelerini tara', 'ev'],
        ['Mutfak musluğunu değiştir', 'ev'],
        ['Sunum slaytlarını hazırla', 'iş', { fixed: true, minCycle: 3 }],
        ['Çeyrek hedef değerlendirmesi', 'iş'],
        ['Eski telefonu sıfırla ve sat', 'ev,alışveriş'],
        ['Yedekleme diskini kur', 'ev'],
        ['Yılbaşı hediyelerini al', 'alışveriş', { fixed: true }]
      ],
      backlog: [
        ['Yeni çalışma masası araştır', 'alışveriş', 'Ayarlanabilir yükseklik; bütçe belirle.'],
        ['Bisiklet bakımı', 'ev,sağlık', ''],
        ['Yaz tatili rotası', 'ev', ''],
        ['Eski kitapları bağışla', 'ev', '']
      ],
      wip: [
        { t: 'Kış lastiği değişimi', tags: 'ev', col: 'q', startOff: 4, desc: 'Randevu bulunamazsa lastikçiye uğra.' },
        { t: 'Vergi evraklarını hazırla', tags: 'finans', col: 'a', startOff: 12, actOff: 10, cls: 'fixed', due: -3,
          desc: 'Belgeler: kira makbuzları, bağış belgesi, yıllık gelir özeti.',
          chk: [['Makbuzları topla', true], ['Bağış belgesini bul', true], ['Formu doldur', false], ['Gönder', false]] }
      ]
    }
  ];

  function pickCycle(rng, profile) {
    var u = rng();
    var a = profile === 'short' ? [0.35, 0.75, 0.95] : profile === 'long' ? [0.1, 0.45, 0.8] : [0.2, 0.6, 0.88];
    var lo, hi;
    if (u < a[0]) { lo = 1; hi = 2; }
    else if (u < a[1]) { lo = 3; hi = 5; }
    else if (u < a[2]) { lo = 6; hi = 8; }
    else { lo = 9; hi = 10; }
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  function build(now, seed) {
    if (typeof now !== 'number' || !isFinite(now)) now = new Date(2026, 11, 14, 12, 0, 0).getTime();
    if (seed === undefined || seed === null) seed = 7;
    var rng = mulberry32(seed);
    var cardN = 0, taskN = 0;
    var sod = dayTs(now, 0, 0, 0);
    var loArchive = dayTs(now, 13, 0, 0); // bundan eski biten kartlar arsivli
    var minCreated = Infinity;

    function rint(lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
    function workTime(off, hLo, hHi) {
      if (off <= 0) return sod + Math.floor((0.35 + 0.4 * rng()) * (now - sod));
      return dayTs(now, off, rint(hLo, hHi), rint(0, 59));
    }
    function nextCardId() { cardN++; return 'k_' + p3(cardN); }
    function mkChecklist(items) {
      return items.map(function (it) { taskN++; return { id: 't_' + p3(taskN), text: it[0], done: it[1] }; });
    }
    function tagList(s) { return s ? s.split(',') : []; }

    function newCard(board, colId, title, tags, createdAt, steps) {
      var c = {
        id: nextCardId(), boardId: board.id, columnId: colId, title: title, description: '',
        tags: tagList(tags), checklist: [], cls: 'standard', due: null, blocked: null, blocks: [],
        history: steps, createdAt: createdAt, archivedAt: null
      };
      if (createdAt < minCreated) minCreated = createdAt;
      return c;
    }

    // [S ... D] arasina m ic nokta koyar; ilki "bekleme" payi kadar sonra (kuyruk -> aktif).
    function chain(S, D, m) {
      var t = [S];
      if (m >= 1) {
        var t1 = S + (D - S) * (0.15 + 0.4 * rng());
        t.push(t1);
        for (var k = 2; k <= m; k++) t.push(t1 + (D - t1) * ((k - 1) + 0.2 + 0.6 * rng()) / m);
      }
      t.push(D);
      return t.map(function (x) { return Math.round(x); });
    }

    var boards = [];
    var cards = [];

    BOARDS.forEach(function (bd, bi) {
      var colDefs = COLS[bd.kind];
      var K = COLKEY[bd.kind];
      var board = {
        id: bd.id, name: bd.name, color: bd.color, strictWip: false, sample: true, archived: false,
        createdAt: 0, columns: [], removedColumns: []
      };
      colDefs.forEach(function (c, i) {
        board.columns.push({ id: 'c_' + bd.key + (i + 1), name: c.n, type: c.type, wipLimit: c.wip, policy: c.policy });
      });
      function cid(key) { return board.columns[K[key]].id; }
      var activeKey = bd.kind === 'kisisel' ? 'a' : 'dev';
      var bCards = [];

      // ---- Biten kartlar ----
      var nDone = bd.done.length;
      bd.done.forEach(function (spec, i) {
        var opts = spec[2] || {};
        var dOff;
        if (opts.doneOff !== undefined) dOff = opts.doneOff;
        else dOff = weekdayAdj(now, 1 + Math.floor(i * 62 / nDone) + rint(0, 3));
        var cycle = Math.max(opts.minCycle || 1, pickCycle(rng, bd.profile));
        var sOff = cycle === 1 ? dOff : weekdayAdj(now, dOff + cycle - 1);
        if (sOff === dOff && cycle > 1) sOff = dOff + 1;
        var S, D;
        if (sOff === dOff) {
          S = dayTs(now, sOff, rint(9, 11), rint(0, 59));
          D = S + rint(90, 300) * MIN;
        } else {
          S = workTime(sOff, 9, 16);
          D = dOff === 0
            ? (function () {
              var cand = dayTs(now, 0, 9, rint(5, 55));
              return cand >= now - 10 * MIN ? sod + Math.floor(0.5 * (now - sod)) : cand;
            })()
            : workTime(dOff, 10, 17);
        }
        var mode = rng();
        var seq;
        if (bd.kind === 'kisisel') {
          seq = mode < 0.78 ? ['bk', 'q', 'a', 'd'] : mode < 0.93 ? ['q', 'a', 'd'] : ['a', 'd'];
        } else if (opts.bounce) {
          seq = ['bk', 'q', 'dev', 'rev', 'dev', 'rev', 'd'];
        } else {
          seq = mode < 0.78 ? ['bk', 'q', 'dev', 'rev', 'd'] : mode < 0.93 ? ['q', 'dev', 'rev', 'd'] : ['dev', 'rev', 'd'];
        }
        var hasBk = seq[0] === 'bk';
        var core = hasBk ? seq.slice(1) : seq;
        var times = chain(S, D, core.length - 2);
        var steps = [];
        var createdAt;
        if (hasBk) {
          createdAt = S - rint(1, 20) * DAY - rint(0, 180) * MIN;
          steps.push({ col: cid('bk'), at: createdAt });
        } else {
          createdAt = S;
        }
        core.forEach(function (k, j) { steps.push({ col: cid(k), at: times[j] }); });

        var c = newCard(board, cid('d'), spec[0], spec[1], createdAt, steps);
        c._d = D;
        if (opts.cls) c.cls = opts.cls;
        if (opts.fixed) { c.cls = 'fixed'; c.due = dayStrTs(D + rint(0, 2) * DAY); }
        if (opts.block) {
          var aIdx = core.indexOf(activeKey);
          var A = times[aIdx];
          var from = Math.round(A + (D - A) * (0.1 + 0.2 * rng()));
          var to = Math.round(from + (D - A) * (0.2 + 0.3 * rng()));
          c.blocks.push({ reason: opts.block, from: from, to: to });
        }
        var chosen = rng();
        var items = GENERIC_CHECKLISTS[rint(0, GENERIC_CHECKLISTS.length - 1)];
        if (chosen < 0.5) c.checklist = mkChecklist(items.map(function (t) { return [t, true]; }));
        if (D < loArchive) {
          var ar = dayTs(now, 0, 0, 0);
          var d = new Date(D); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 14); d.setHours(2, 0, 0, 0);
          ar = d.getTime();
          if (ar >= now) ar = now - MIN;
          c.archivedAt = ar;
        }
        bCards.push(c);
      });

      // ---- Birikim ----
      var backlogCards = bd.backlog.map(function (spec) {
        var at = workTime(rint(4, 60), 9, 18);
        var c = newCard(board, cid('bk'), spec[0], spec[1], at, [{ col: cid('bk'), at: at }]);
        c.description = spec[2] || '';
        return c;
      });

      // ---- WIP ----
      function pathTo(col) {
        if (bd.kind === 'kisisel') return col === 'q' ? ['bk', 'q'] : ['bk', 'q', 'a'];
        return col === 'q' ? ['bk', 'q'] : col === 'dev' ? ['bk', 'q', 'dev'] : ['bk', 'q', 'dev', 'rev'];
      }
      var wipCards = bd.wip.map(function (w) {
        var path = w.direct ? [w.col] : pathTo(w.col);
        var offs = [];
        var hasBk = path[0] === 'bk';
        // gun ofsetleri: backlog (varsa) olusturma, sonra baslangic, aktif, gozden gecirme
        var stepOffs = {};
        stepOffs[w.direct ? w.col : 'q'] = w.startOff;
        if (w.actOff !== undefined) stepOffs[activeKey] = w.actOff;
        if (w.revOff !== undefined) stepOffs.rev = w.revOff;
        var prev = 0;
        var steps = [];
        var createdAt;
        if (hasBk) {
          createdAt = dayTs(now, w.startOff + rint(2, 14), rint(9, 17), rint(0, 59));
          steps.push({ col: cid('bk'), at: createdAt });
          prev = createdAt;
        }
        path.forEach(function (k) {
          if (k === 'bk') return;
          var off = stepOffs[k];
          var t = dayTs(now, off, rint(9, 16), rint(0, 59));
          if (t < prev + 30 * MIN) t = prev + 30 * MIN;
          steps.push({ col: cid(k), at: t });
          prev = t;
          offs.push(t);
        });
        if (!hasBk) createdAt = steps[0].at;
        var c = newCard(board, cid(w.col), w.t, w.tags, createdAt, steps);
        c.description = w.desc || '';
        if (w.cls) c.cls = w.cls;
        if (w.due !== undefined) c.due = dayStrAt(now, w.due);
        if (w.chk) c.checklist = mkChecklist(w.chk);
        var activeAt = null;
        steps.forEach(function (s) { if (activeAt === null && s.col === cid(activeKey)) activeAt = s.at; });
        if (w.blocks) {
          w.blocks.forEach(function (b) {
            var from = dayTs(now, b.fromOff, rint(9, 15), rint(0, 59));
            if (activeAt !== null && from < activeAt + 20 * MIN) from = activeAt + 20 * MIN;
            var to = dayTs(now, b.toOff, rint(9, 17), rint(0, 59));
            if (to < from + 20 * MIN) to = from + 20 * MIN;
            c.blocks.push({ reason: b.reason, from: from, to: to });
          });
        }
        if (w.blocked) {
          var since = dayTs(now, w.blocked.sinceOff, rint(9, 17), rint(0, 59));
          if (since < prev + 30 * MIN) since = prev + 30 * MIN;
          c.blocked = { reason: w.blocked.reason, since: since };
        }
        return c;
      });

      // ---- Sutun sirasiyla kart dizilimi ----
      board.columns.forEach(function (col) {
        if (col.type === 'backlog') {
          backlogCards.forEach(function (c) { cards.push(c); });
        } else if (col.type === 'done') {
          bCards.slice().sort(function (a, b) { return b._d - a._d; }).forEach(function (c) { cards.push(c); });
        } else {
          wipCards.forEach(function (c) { if (c.columnId === col.id) cards.push(c); });
        }
      });
      boards.push(board);
    });

    cards.forEach(function (c) { delete c._d; });
    var createdAt = minCreated - 2 * 60 * MIN;
    boards.forEach(function (b) { b.createdAt = createdAt; });

    var reviews = {};
    reviews[isoWeekKey(dayTs(now, 7, 12, 0))] =
      'Bu hafta üç iş bitti; en çok bekleyen iş API tarafıydı. Gelecek hafta aynı anda en fazla iki işe başla.';

    return {
      schema: 1,
      createdAt: createdAt,
      settings: { theme: 'system', personalWipLimit: 5, doneVisibleDays: 14 },
      reviews: reviews,
      boards: boards,
      cards: cards
    };
  }

  return { build: build, mulberry32: mulberry32 };
});
