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
| 5 | Pano ekranı | (sürüyor) |
| 6 | Genel bakış + ölçümler | (sürüyor) |
| 7 | Bütünleştirme | (bekliyor) |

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

## Denetim

(Görev 7 sonunda doldurulacak: komut, commit, tarih, kapı tablosu, C kapılarının kanıtı.)

## Açık kalan

- **U1:** Emre Akış'ı gerçek bir projede ≥ 7 gün kullanır.
- **U2:** Emre "işe yarıyor / yaramıyor, şurada takıldım" der.
