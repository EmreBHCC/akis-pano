# Akış: yapılan (as-built)

Ne yapmak istediğimiz vault'taki `🏰 300-Projects/Akis-Pano/Design.md`'de; bu dosya ne yaptığımızı,
plandan nerede ayrıldığımızı ve kapı denetiminin sonucunu tutar. Teknik sözleşme `docs/SOZLESME.md`,
dağıtım planı `docs/PLAN.md`.

## Yapı

- Yapısız düz JS (klasik `<script>`, UMD, `window.Akis`), `index.html` çift tıkla açılır (`file://`).
- Çekirdek `js/core/` (tarih, model, metrikler, tahmin, store) Node'da da koşar; kalıcılık `js/persist/`;
  arayüz `js/ui/`; görsel sistem `css/`.
- Kapılar `gates/` (A: `node:test`, B: headless Chrome CDP, C: ekrandaki sayılar ↔ bağımsız referans),
  koşucu `node tools/kapi.mjs` → `reports/gates.json` + `reports/gates.md`.

## İş dağılımı

Ana oturum (Sky) kod yazmadı: sözleşme, plan, dağıtım, kapı çıktısı. Kodu alt ajanlar (Sonnet) yazdı.

| Görev | Ne | Commit |
| --- | --- | --- |
| 0 | Kapılar ve koşucu | `86974ed`, `5bf16d1`; dondurma etiketi `kapilar-donduruldu` (`9807cbf`) |
| 1 | Çekirdek | `a8231aa`, `0cdd9fc`, `e60bd27`, `c13b01f`, `2df100e` |
| 2 | Kalıcılık + örnek veri | `11e5d73`, `946ab75`, `38441f4` |
| 3 | Görsel sistem | `d0a4fe4` |
| 4 | Kabuk | `fe4a406`, `2ad915a` |
| 5 | Pano ekranı | `802d2e1`, `2f2bc80`, `8fab715` |
| 6 | Genel bakış + ölçümler | `193af87` |
| 7 | Bütünleştirme | yapılmadı (Emre'nin bütçe kararıyla kapanış; kapılar zaten 37/37) |

## Sapmalar

- **Hizmet sınıfı işareti:** SOZLESME §9 kartın sol kenarını istiyordu; görsel sistem yan şerit kenarlığı
  yerine kart içinde kısa bir çubuk ve renge bağlı olmayan yedek ipucu (etiket, kesikli kenar) kullandı.
  Neden: yan şerit kenarlık tasarım yönergesinde (impeccable) yasaklı kalıp; anlam renk dışında da taşınıyor.
- **Kabuğun eklediği kancalar** (sözleşmede yoktu, kapılar kullanmıyor): `[data-kind="block-reason"]` penceresi,
  `[data-role="recovery-input"]`, `[data-role="sidebar-scrim"]`, `[data-action="download-raw"]`,
  `[data-action="history-undo"|"history-redo"]`, `file-link` penceresi; içe aktarmadan önce
  `akis-pano:ice-aktarma-oncesi` anahtarına yedek.
- **`ctx` ekleri:** `route`, `dispatch(action, opts)`, `dispatchStrict(action, opts)` (katı WIP penceresini açıp
  "Yine de taşı"da `force: true` ile yeniden dener).
- **Çekirdek kararları:** bilinmeyen yama alanı `INVALID_PATCH`; `EXPEDITE_EXCEEDED` her ilgili işlemde döner
  (sonradan sözleşmeye yazıldı); `history` girişinde `at = max(now, son.at)` (saat geri gidince sıra bozulmasın).
- **Örnek veri** eski biten kartları arşivli kurar (48 bitenin 37'si); ölçümler arşivlileri saydığı için
  grafikler dolu, pano sade kalır.
- **Sözleşme düzeltmeleri dalga içinde:** `column/add` yükünde `type` → `columnType` (`d270b9e`); kapı yazarının
  10 sorusundan çıkan netleştirmeler (`9807cbf`). İkisi de kapılar dondurulmadan önce.

## Kapı değişiklikleri

Dondurmadan (`kapilar-donduruldu`) sonra iki kapı düzeltildi. İkisi de ölçüm hatasıydı, eşik değişmedi.
Düzeltmeyi kodu yazan ajan değil Sky yaptı (ölçen ≠ üreten).

- `gates/b/b12-surukleme-cercevesi.mjs`: tarayıcıda koşan şablon metinde `o['col:'+colId]` yazıyordu;
  `colId` sayfada tanımsız olduğu için kapı `ReferenceError` ile düşüyordu, hiç ölçmüyordu. `${colId}` enterpolasyonu yapıldı.
- `gates/b/b03-kalicilik.mjs`: yenilemeden sonra uygulama genel bakışta açılıyordu, kart orada çizilmediği için
  "DOM'da yok" diye düşüyordu. Sözleşmenin niyeti (B3: kart yenilemeden sonra aynı sütunda) pano ekranında ölçmek:
  yenilemeden önce kartın panosuna gidiliyor, yenileme hash'i koruyor, `[data-view="board"]` bekleniyor.

**12-14 eki (Emre'nin iki bulgusu):** kapılar koddan önce yazıldı ve kırmızı görüldü (B14 7/8 düğme gri, B15 öğe yok,
C1 3 metrik "YOK"), sonra kod düzeltildi. **Sapma:** kodu da kapıyı da Sky yazdı (ölçen ≠ üreten tam sağlanmadı);
dengesi referans hesabın `js/core`'dan bağımsız yazılması.
- `gates/b/b14-renk-secici.mjs` (yeni): renk düğmeleri kendi renginde mi.
- `gates/b/b15-pano-ilerlemesi.mjs` (yeni): ilerleme yüzdesi panoya girmeden görünür mü.
- `gates/ref/metrics-ref.mjs`: bağımsız `boardProgress` eklendi.
- `gates/lib/compare.mjs`: C1 genel bakış karşılaştırmasına `board-progress` eklendi (C1'in "her `data-metric`" sözü gereği).
- `tools/kapi.mjs`: B14, B15 kaydı.

## Denetim

Komut `node tools/kapi.mjs`, commit `37a5544`, 2026-12-14 ~01:50: **PASS 37 · FAIL 0 · SKIP 0** (42,1 sn).
Ayrıntılı tablo `reports/gates.md` (commit'lenmez; aynı komutla yeniden üretilir). Öne çıkanlar:

- **12-14 eki (renk seçici + pano ilerlemesi):** `node tools/kapi.mjs` **PASS 39 · FAIL 0 · SKIP 0** (37,8 sn).
  B14 2 pencere × 2 tema 8 ayrı renk; B15 kenar çubuğu + genel bakış referansa eşit, taşıma/arşiv sonrası güncel;
  C1 19 metrik. Kök neden: `css/board.css`'teki ikinci `.swatch` kuralı `shell.css`'teki `background: var(--swatch)`'ı
  eziyor, yeni pano penceresindeki 8 düğmenin hepsi `--board-slate` çiziliyordu (pano ayarları satır içi stille kurtuluyordu).

- A1-A19 çekirdek değişmezleri; K0 dondurma denetimi (2 kapı düzeltmesi kayıtlı).
- B2 kullanıcı cümlesi: yeni pano → kart → Yapılıyor → kişisel WIP 9 → 10 → Bitti → bu haftanın verimi 0 → 1.
- B11 400 kart en iyi 15 ms (eşik 1000); B12 sürüklemede en büyük kayma 0,00 px; B6 en düşük kontrast 4,85.
- C1 16 metrik, C2 3 pano × 93 değer, C3 33 kart × 9 yaş rozeti bağımsız referansa eşit; C4 80 bilinçli bozulmanın hepsi yakalandı.

**Yapılmayanlar (bütçe nedeniyle, açık):** bağımsız "ne patlatır" incelemesi; sütun menüsü, pano ayarları ve
arşiv sekmesi yazıldı ama kapısız ve elle denenmedi; dokunmatik uzun basış sürüklemesi denenmedi; koyu tema ve
375 px pano ekranı yalnız B6/B7 ile ölçüldü, göz ile bakılmadı; acil kulvarı acil kartı olmayan sütunlarda da boş
yer kaplıyor; ikon setinde chevron/kebab yok (metin ve satır içi SVG ile geçildi).

## Açık kalan

- **U1:** Emre Akış'ı gerçek bir projede ≥ 7 gün kullanır.
- **U2:** Emre "işe yarıyor / yaramıyor, şurada takıldım" der.
