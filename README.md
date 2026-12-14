# Akış

Yerel, tarayıcıda çalışan kanban panosu. Kurulum yok: `index.html` dosyasına çift tıkla. Veri yalnız bu tarayıcıda (localStorage) durur; düzenli olarak kenar çubuğundan **Dışa aktar** ile yedek al.

## Yapı

- `index.html`: iskelet, SVG simge sayfası, betik sırası (ES modülü yok, `file://` çalışır).
- `css/`: `tokens`, `base`, `components` (görsel sistem), `shell` (kabuk), `board`, `metrics` (ekranlar).
- `js/core/`: tarih, model, metrikler, tahmin, store (saf mantık).
- `js/persist/`: localStorage kaydı, dosyaya bağlama.
- `js/seed.js`: örnek veri.
- `js/ui/`: `dom` (h, fmt), `toast`, `dialog`, `theme`, `keys`, `sidebar`, `app` (açılış, yönlendirme, `ctx`), ardından ekranlar (`board`, `overview`, `metrics`, `archive` ...).
- `docs/`: sözleşme ve plan. `gates/`: kapılar.

## Rotalar

`#/genel`, `#/pano/<id>`, `#/pano/<id>/olcumler`, `#/pano/<id>/arsiv`. Geçersiz pano genel bakışa döner.

## Kısayollar

`Ctrl+Z` geri al, `Ctrl+Shift+Z` / `Ctrl+Y` yinele, `/` ara, `?` kısayol listesi, `Esc` kapat. Metin girişinde yalnız `Esc` kabuğa gider.

## Test

- Mantık: `TZ=Europe/Istanbul node --test gates/a/*.test.mjs`
- Tarayıcı (Chrome gerekir): `gates/b/*.mjs` dosyaları `run()` dışa aktarır.
- Saati dondurmak için: `index.html?now=2026-12-14T12:00` (aynı zamanda `window.Akis.__test` açar).

## Özel veri

`ozel/` public repoda yok (gitignore) ve Pages yayınına girmez; kendi private reposunda yedeklenir. Kişisel veri public koda hiç yazılmaz.
