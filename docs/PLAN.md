# Akış Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kanban yöntemini uygulayan, `file://` ile açılan, tek kullanıcılı proje takip panosu (Akış).

**Architecture:** Klasik `<script>` ile yüklenen vanilla JS. `js/core` saf mantık (Node'da da çalışır),
`js/persist` kalıcılık, `js/ui` ekranlar; tek yönlü akış (ekran → `store.dispatch` → durum → kaydet + yeniden çiz).
Tüm arayüz ve API ayrıntısı `docs/SOZLESME.md`'de; bu plan **kim neyi, hangi sırayla, hangi kapıya karşı** yapar.

**Tech Stack:** HTML/CSS/vanilla JS (ES2020, modülsüz), Node 22 `node:test`, headless Chrome (CDP pipe). npm bağımlılığı yok.

**Plan sapması (bilinçli):** Kurallar.md "Büyük işte ana oturum şeftir" gereği bu planda kod bloğu yok;
kodu alt ajanlar yazar. "Başarısız test" adımı = görevin kendi birim testleri + dondurulmuş kapılar (`gates/`).

## Global Constraints

- Sözleşme: `E:/Github/akis-pano/docs/SOZLESME.md`. Çelişkide sözleşme kazanır; sözleşme hatalıysa raporla, kendin değiştirme.
- Tasarımın nedeni: `C:/Users/emre_/Documents/EmreOS/🏰 300-Projects/Akis-Pano/Design.md` (salt okunur).
- ES modülü yok, npm yok, dış URL yok, `alert/confirm/prompt` yok, `Math.random` core ve seed'de yok (seed deterministik).
- Arayüz metinleri Türkçe ve doğru imlalı (ç, ğ, ı, İ, ö, ş, ü).
- Node testleri `TZ=Europe/Istanbul` ile koşar (`node --test` öncesi ortam değişkeni; PowerShell'de `$env:TZ='Europe/Istanbul'`).
  Node 22'de dizin argümanı çalışmaz: `node --test test/core/*.test.mjs` biçiminde glob ver.
- Headless Chrome: `C:/Program Files/Google/Chrome/Application/chrome.exe`, `--remote-debugging-pipe`; profil dizini **mutlak yol**,
  Chrome'dan önce oluşturulur, iş bitince silinir; açtığın Chrome süreçlerini kapat. Başkasının Chrome'una dokunma.
- Git: yalnız kendi yollarını ekle ve commit'le: `git add <yolların>` sonra `git commit -m "<mesaj>" -- <yolların>`.
  `index.lock` hatasında 5 sn bekle, tekrar dene; kilit dosyasını silme. Commit mesajı Türkçe, `akis: ` önekli.
  Commit mesajına `Co-Authored-By` ya da "Generated with" satırı **ekleme**. Push yok.
- `gates/**` ve `tools/kapi.mjs` yalnız Görev 0'ın; diğer görevler okur, değiştirmez. Kapı hatalı görünürse son raporunda yaz.
- `IMPLEMENTATION.md`'yi yalnız Sky yazar; sapmalarını son raporunda bildir.

## Dosya haritası ve sahiplik

| Yol | Sahip görev |
| --- | --- |
| `gates/**`, `tools/kapi.mjs`, `.gitignore`, `reports/` | Görev 0 |
| `js/core/{dates,model,metrics,forecast,store}.js`, `test/core/**` | Görev 1 |
| `js/persist/{storage,filelink}.js`, `js/seed.js`, `test/persist/**`, `test/seed/**` | Görev 2 |
| `css/{tokens,base,components}.css`, `docs/stil.html` | Görev 3 |
| `index.html`, `js/ui/{dom,app,sidebar,toast,dialog,keys,theme}.js`, `css/shell.css`, `README.md` | Görev 4 |
| `js/ui/{board,card,dnd,drawer,archive}.js`, `css/board.css` | Görev 5 |
| `js/ui/{overview,metrics,charts}.js`, `css/metrics.css` | Görev 6 |
| Entegrasyon düzeltmeleri (her yol, kapılar hariç) | Görev 7 |

Görev 4, `css/board.css` ve `css/metrics.css`'i yalnız başlık yorumlu boş dosya olarak oluşturur (index.html bağlantısı
404 vermesin); içerikleri Görev 5 ve 6'nındır.

## Dalga düzeni

- **Dalga 1 (paralel):** Görev 0, 1, 2, 3. Sahiplikler ayrık.
- **Sky:** Görev 0 çıktısını inceler, `kapilar-donduruldu` etiketini koyar; `node tools/kapi.mjs --only A` koşar.
- **Dalga 2:** Görev 4 (kabuk).
- **Dalga 3 (paralel):** Görev 5, 6.
- **Dalga 4:** Görev 7 (tam kapı koşusu, düzeltme), ardından bağımsız inceleme ajanı, sonra düzeltme turu.
- **Sky:** `IMPLEMENTATION.md` "Denetim", ekran görüntüleri, Emre'ye teslim. U1/U2 açık kalır.

---

### Task 0: Kapı koşucusu ve dondurulmuş kapılar

**Files:**
- Create: `tools/kapi.mjs`, `gates/lib/chrome.mjs`, `gates/lib/report.mjs`, `gates/ref/metrics-ref.mjs`,
  `gates/a/a01-…a19-*.test.mjs`, `gates/b/b01-…b13-*.mjs`, `gates/c/c01-…c04-*.mjs`, `gates/fixtures/*.json|mjs`, `.gitignore`

**Interfaces:**
- Consumes: SOZLESME §1-§10 (yalnız metin; `js/` henüz yok ya da yarım).
- Produces: `node tools/kapi.mjs [--only A|B|C]` → `reports/gates.json` (`[{code, status: "PASS"|"FAIL"|"SKIP", evidence}]`),
  `reports/gates.md` (tablo); çıkış kodu yalnız hepsi PASS ise 0. Tarayıcı kapısı modülü: `export async function run(ctx) → {pass, evidence}`.

- [ ] Step 1: SOZLESME §10'daki her kapı için adıyla eşleşen bir dosya yaz. A kapıları `node:test`; `js/core/*.js`'i
  `createRequire` ile yükler; dosya yoksa test anlaşılır bir mesajla FAIL olur (çökmez).
- [ ] Step 2: Fikstürleri elle hesapla ve beklenen değerleri test içine **sabit** yaz (A2, A4, A5, A10, A11, A17). Her fikstürün
  yanına hesabı kısa yorumla göster (örn. "başladı 3 Ara, bitti 9 Ara → 9-3+1 = 7 gün").
- [ ] Step 3: `gates/ref/metrics-ref.mjs`: §2-§4'ün bağımsız uygulaması; `js/core`'u içe aktarmaz.
- [ ] Step 4: `gates/lib/chrome.mjs`: Chrome'u pipe ile başlat, `open(url,{width,height,theme})`, `eval(expr)`,
  `drag(fromSelector, toSelector, {steps})` (Input.dispatchMouseEvent: pressed → ara moveler → released),
  `key({key, code, shift, ctrl})` (Input.dispatchKeyEvent; `key` değeriyle), `reload()`, `setFile(selector, path)`
  (DOM.setFileInputFiles), `newTab()`, konsol hata/istisna toplayıcı, `screenshot(path)`, `close()`.
  Örnek kod: `E:/Github/oyun-yolculugu/lib/chrome.mjs` (oku, uyarla; kopyalayıp düzenleyebilirsin).
- [ ] Step 5: B ve C kapıları `file:///E:/Github/akis-pano/index.html?now=2026-12-14T12:00` açar (yol `path.resolve` ile kurulur);
  her kapı temiz profil/temiz `localStorage` ile başlar (örnek veri yüklenir). C kapıları değerleri ham `localStorage`
  JSON'undan `metrics-ref` ile hesaplar ve DOM'daki `data-value`'larla karşılaştırır.
- [ ] Step 6: K0: `git tag -l kapilar-donduruldu` yoksa PASS ("henüz dondurulmadı"); varsa `git diff --name-only kapilar-donduruldu -- gates tools/kapi.mjs`
  listesindeki her dosya `IMPLEMENTATION.md`'nin "Kapı değişiklikleri" bölümünde geçmeli.
- [ ] Step 7: Koş: `node tools/kapi.mjs`. Beklenen: `js/` olmadığı için A/B/C kapılarının çoğu FAIL, K0 PASS, koşucu çökmez,
  rapor iki dosyaya yazılır. Tarayıcı kapıları sayfa yokken zaman aşımıyla değil anlaşılır kanıtla FAIL olur (her kapı en çok 60 sn).
- [ ] Step 8: Commit (`akis: kapilar yazildi (K0, A1-A19, B1-B13, C1-C4)`). Son raporda: kapı sayısı, her fikstürün kısa özeti,
  sözleşmede belirsiz bulduğun yerler.

### Task 1: Çekirdek (dates, model, metrics, forecast, store)

**Files:**
- Create: `js/core/dates.js`, `js/core/model.js`, `js/core/metrics.js`, `js/core/forecast.js`, `js/core/store.js`,
  `test/core/*.test.mjs`

**Interfaces:**
- Consumes: SOZLESME §0-§6.
- Produces: `Akis.dates`, `Akis.model`, `Akis.metrics`, `Akis.forecast`, `Akis.store.create` tam §2-§6 imzalarıyla;
  Node'da `require('./js/core/<ad>.js')`.

- [ ] Step 1: `test/core/` altında §2-§6'nın her fonksiyonu için önce başarısız testleri yaz (elle hesaplanmış küçük fikstürler).
- [ ] Step 2: `$env:TZ='Europe/Istanbul'; node --test test/core/*.test.mjs` → FAIL gör.
- [ ] Step 3: Dosyaları §0 kalıbıyla yaz; testler geçene dek uygula. `dispatch` hiçbir girdide fırlatmaz (try/catch + doğrulama).
- [ ] Step 4: Her modül bitince commit (`akis: core <modul>`).
- [ ] Step 5: `gates/a` varsa `node tools/kapi.mjs --only A` koş; A14/A15 dışındaki A kapılarının PASS olması hedef.
  Bir kapının sözleşmeyle çeliştiğini düşünüyorsan kapıyı değiştirme, raporla.

### Task 2: Kalıcılık ve örnek veri

**Files:**
- Create: `js/persist/storage.js`, `js/persist/filelink.js`, `js/seed.js`, `test/persist/*.test.mjs`, `test/seed/*.test.mjs`

**Interfaces:**
- Consumes: SOZLESME §1, §7, §8; `Akis.model.validateWorkspace/migrate` (Görev 1 paralel yazıyor; imzası §6'da).
  `seed.js` ham JSON'u doğrudan kurar (model fonksiyonlarına bağımlı olmadan), testte `model.validateWorkspace` ile denetler
  (`js/core/model.js` henüz yoksa o test atlanmaz, FAIL kalır; Görev 1 bitince geçmeli).
- Produces: `Akis.persist.{load,save,flush,exportText,download,readFile,onExternalChange,onError}`,
  `Akis.filelink.{isSupported,link,status,requestPermission,write,unlink}`, `Akis.seed.build(now, seed)`.

- [ ] Step 1: `storage.js` için sahte `localStorage`/`window` ile Node testleri yaz (load ok/empty/corrupt, bozuk ham verinin yedeği, kota hatası).
- [ ] Step 2: Seed testleri: aynı `(now, seed)` → `JSON.stringify` birebir aynı; §8 alt sınırları (sayımlar `js/core/metrics.js`
  yoksa kendi küçük sayımınla); tüm `at` < `now`; I3 ve I4 elle denetim.
- [ ] Step 3: Uygula. Seed: tohumlu PRNG (sözleşmedeki `mulberry32` aynısı), 10 hafta geriye, kart başına gerçekçi yol
  (birikim → kuyruk → aktif → [gözden geçirme] → bitti), bazılarında engel dönemi; isimler Türkçe ve gerçekçi
  (örn. "Giriş sayfası tasarımı", "Bildirim izni akışı", "Fatura klasörünü düzenle").
- [ ] Step 4: `filelink.js` tarayıcıya özgü; Node testinde yalnız `isSupported()` false dalı. Gerçek denemeyi Görev 4 yapar.
- [ ] Step 5: Commit'ler (`akis: persist`, `akis: seed`). Görev 1 commit'lendikten sonra `node tools/kapi.mjs --only A` ile A14'ü dene.

### Task 3: Görsel sistem

**Files:**
- Create: `css/tokens.css`, `css/base.css`, `css/components.css`, `docs/stil.html`

**Interfaces:**
- Consumes: SOZLESME §9 "Görsel sistem"; renk/kontrast rehberi `C:/Users/emre_/Documents/EmreOS/🧠 500-Knowledge/Arayuz-ve-Grafik-Renk-Sistemi-Rehberi.md`.
- Produces: CSS değişkenleri (aşağıdaki adlar sabit, diğer görevler bunları kullanır) ve bileşen sınıfları.
  Zorunlu değişkenler: `--bg`, `--surface`, `--surface-2`, `--column`, `--card`, `--card-hover`, `--text`, `--text-muted`,
  `--text-faint`, `--border`, `--border-strong`, `--accent`, `--on-accent`, `--focus`, `--danger`, `--warn`, `--ok`,
  `--cls-expedite`, `--cls-fixed`, `--cls-intangible`, `--board-<palet>` (8 renk), `--chart-1`…`--chart-8`,
  `--radius-sm|md|lg`, `--space-1`…`--space-6`, `--shadow-1`, `--shadow-2`, `--font`, `--font-mono`.
  Bileşen sınıfları: `.btn`, `.btn--primary`, `.btn--ghost`, `.btn--danger`, `.icon-btn`, `.input`, `.textarea`, `.select`,
  `.badge`, `.badge--warn`, `.badge--late`, `.chip`, `.kbd`, `.toast`, `.dialog`, `.drawer`, `.card`, `.card--expedite`,
  `.card--fixed`, `.card--intangible`, `.card--blocked`, `.column`, `.column-head`, `.wip`, `.wip--over`, `.tabs`, `.tab`,
  `.sidebar`, `.nav-item`, `.empty`.

- [ ] Step 1: Önce `impeccable` skill'ini çağır (Skill aracı, `impeccable`) ve yönünü uygula: sakin, yoğun, araç hissi
  (Linear/Things sadeliği); tek vurgu rengi; sistem yazı tipi (`"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`);
  sayılar `tabular-nums`. Süs gradyanı, cam efekti, emoji ikon yok; ikonlar satır içi SVG.
- [ ] Step 2: Açık ve koyu tema `html[data-theme]`; koyu `--bg` L* 8-14 (simsiyah değil). Tüm metin ≥ 4,5:1.
- [ ] Step 3: `docs/stil.html`: tüm bileşenler iki temada yan yana (iki `<section data-theme>` ya da tema düğmesi),
  örnek bir kart ve sütun dahil; `../css/*.css` bağlar.
- [ ] Step 4: Doğrula: headless Chrome ile `docs/stil.html`'in iki temada ekran görüntüsünü al (`reports/tmp/` altına, commit'leme)
  ve `getComputedStyle` ile metin/zemin çiftlerinin kontrastını ölç; en düşük oranı raporla (≥ 4,5 olmalı).
- [ ] Step 5: Commit (`akis: gorsel sistem`). Son raporda: değişken listesi, en düşük kontrast, ekran görüntüsü yolları.

### Task 4: Uygulama kabuğu

**Files:**
- Create: `index.html`, `js/ui/dom.js`, `js/ui/app.js`, `js/ui/sidebar.js`, `js/ui/toast.js`, `js/ui/dialog.js`,
  `js/ui/keys.js`, `js/ui/theme.js`, `css/shell.css`, `css/board.css` (boş başlık), `css/metrics.css` (boş başlık), `README.md`

**Interfaces:**
- Consumes: Görev 1-3'ün ürettikleri (commit'li). SOZLESME §0, §7, §9.
- Produces: `Akis.app.start()`, `Akis.ui.{h, clear, toast, dialog, fmt}` (dom.js; `h(tag, attrs, ...children)` öğe kurucu),
  `Akis.views` kaydı ve `ctx` (§9). Ekran yoksa kabuk o rotada sade bir "hazırlanıyor" metni gösterir.

- [ ] Step 1: `index.html` (meta'lar, css bağlantıları, §0 yükleme sırası). Yeni ekran dosyaları için `<script>` etiketleri
  şimdiden eklenir: `js/ui/board.js`, `card.js`, `dnd.js`, `drawer.js`, `archive.js`, `overview.js`, `metrics.js`, `charts.js`.
  Bu dosyalar yoksa konsol hatası olur; bu yüzden Görev 4 her birini yalnız `/* Görev 5|6 doldurur */` içeren boş dosya olarak oluşturur
  ve sahipliği Görev 5/6'ya bırakır.
- [ ] Step 2: Açılış (`?now=`, load/seed/corrupt, `sweepDone`), yönlendirme, `render` döngüsü, odak geri yükleme,
  kayıt (`persist.save` her değişiklikte), başka sekme bildirimi, kurtarma penceresi, dışa/içe aktarma, dosyaya bağla düğmesi
  (desteklenmiyorsa gizli), tema düğmesi, yeni pano penceresi, "Örneği temizle", bildirimler (geri al'lı), klavye genel kısayolları
  (`Ctrl+Z`, `Ctrl+Shift+Z`, `Ctrl+Y`, `/`, `?`, `Escape`), dar ekranda menü düğmesi.
- [ ] Step 3: Doğrula: `node tools/kapi.mjs --only B` ve `--only A`; hedef A15, B3, B6 (kabuk öğeleri), B8, B9, B10 PASS.
  Ekran görüntüsü al, kendin bak.
- [ ] Step 4: Commit'ler (`akis: kabuk ...`).

### Task 5: Pano ekranı

**Files:**
- Modify (boş dosyaları doldurur): `js/ui/board.js`, `js/ui/card.js`, `js/ui/dnd.js`, `js/ui/drawer.js`, `js/ui/archive.js`, `css/board.css`

**Interfaces:**
- Consumes: `Akis.views` kaydı, `ctx`, `Akis.ui.h/toast/dialog`, `Akis.metrics` (`ageDays`, `ageLevel`, `dueRisk`, `cycleStats`, `boardWip`).
- Produces: `Akis.views.board`, `Akis.views.archive`; §9'daki pano, kart, bırakma alanı, detay paneli ve klavye kancaları.

- [ ] Step 1: Pano düzeni: CSS grid; başlık satırı, acil kulvarı (varsa), standart kulvar; taahhüt çizgisi; sütun başına WIP rozeti
  ve politika; kart ekleme girişi; arama/filtre (metin, etiket, sınıf, yalnız engelli).
  Sütun menüsü: ad, tür, WIP limiti, politika, sola/sağa taşı, sil (kart varsa hedef sütun seçtirir), sütun ekle.
  Pano ayarları penceresi (`[data-action="board-settings"]` → `board-settings`): ad, renk, katı WIP, arşivle, sil (`confirm-delete`).
  Hata kodlarının (`COLUMN_ORDER`, `LAST_DONE` …) `message`'ı bildirimde gösterilir.
- [ ] Step 2: Sürükle-bırak Pointer Events ile (fare + dokunmatik, `setPointerCapture`); kaynakta aynı yükseklikte yer tutucu;
  hayalet kart `position: fixed`; bırakma çizgisi; sürükleme boyunca kutular yerinden oynamaz (B12). Yatay kenarda otomatik kaydırma.
  WIP uyarı/ret sonuçlarını bildirim ve `wip-strict` penceresiyle göster.
- [ ] Step 3: Detay paneli (sağdan): başlık, açıklama, etiketler, alt görevler, sınıf, tarih, engel, zaman çizelgesi
  (`history` + engel dönemleri), "bu sütunda N gün", "başlayalı N gün", arşivle/sil.
- [ ] Step 4: Kart klavyesi (§9). Arşiv sekmesi: arşivli kartlar, geri yükle.
- [ ] Step 5: Doğrula: `node tools/kapi.mjs --only B` → B1, B4, B5, B7, B11, B12, B13 PASS; `--only C` → C3 PASS. Ekran görüntülerine bak.
- [ ] Step 6: Sık commit (`akis: pano ...`).

### Task 6: Genel bakış ve ölçümler

**Files:**
- Modify (boş dosyaları doldurur): `js/ui/overview.js`, `js/ui/metrics.js`, `js/ui/charts.js`, `css/metrics.css`

**Interfaces:**
- Consumes: `Akis.views` kaydı, `ctx`, `Akis.ui.h`, `Akis.metrics.*`, `Akis.forecast.whenDone`.
- Produces: `Akis.views.overview`, `Akis.views.metrics`; `Akis.charts.{scatter, bars, cfd, aging, spark}` (SVG üretir, kütüphanesiz).

- [ ] Step 1: Önce `dataviz` skill'ini çağır (Skill aracı, `dataviz`); grafik renkleri `--chart-*` değişkenlerinden.
- [ ] Step 2: Genel bakış (§9 kancaları): kişisel WIP göstergesi, Dikkat listesi (tıklayınca ilgili panoya/karta gider),
  pano satırları + 8 haftalık sparkline, haftalık gözden geçirme (biten/başlanan listeleri, süre kıyası, `review/set` not alanı).
  Kişisel WIP limiti göstergenin yanından düzenlenir (`settings/update`). Haftalar arası geçiş (önceki/sonraki hafta).
- [ ] Step 3: Ölçümler: çevrim saçılımı + %50/%85/%95 çizgileri, 12 hafta verim çubukları, CFD (30/90 gün seçimi), yaşlanan iş
  (sütun başına noktalar, yüzdelik bantları), akış verimliliği, tahmin (N girişi → tarih + p50/p85/p95). Veri yetersizse açık bir boş durum metni.
  Grafiklerde eksen etiketleri Türkçe, ipucu (`<title>`) her noktada.
- [ ] Step 4: Doğrula: `node tools/kapi.mjs --only C` → C1, C2, C4 PASS; `--only B` → B2 PASS (Görev 5 bitmişse). Ekran görüntülerine bak.
- [ ] Step 5: Sık commit (`akis: genel bakis ...`, `akis: olcumler ...`).

### Task 7: Entegrasyon, inceleme, teslim

- [ ] Step 1: `node tools/kapi.mjs` tam koşu; FAIL olan her kapı için kök neden → düzeltme (kapı dosyasına dokunmadan) → yeniden koşu.
- [ ] Step 2: Bağımsız inceleme ajanı (kodu yazmamış): "ne patlatır" — veri kaybı, metrik yanlışlığı, sürüklemede kayıp kart, odak/klavye tuzakları,
  büyük veride yavaşlık. Bulgular düzeltilir; kapılar yeniden koşar.
- [ ] Step 3: Sky: `IMPLEMENTATION.md` "Denetim" (komut, commit, tarih, kapı tablosu), ekran görüntüleri (açık/koyu, 375 px), Emre'ye teslim.
