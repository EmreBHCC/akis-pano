# Akış: Teknik sözleşme

Bu dosya uygulayıcıların ve kapı yazarının ortak dayanağıdır. Tasarımın "neden"i vault'ta:
`C:/Users/emre_/Documents/EmreOS/🏰 300-Projects/Akis-Pano/Design.md`. Burada yazanla kod
çelişirse kod yanlıştır; sözleşme yanlışsa önce bu dosya düzeltilir (Sky), sonra kod.

Ürün: tek kullanıcılı, yerel çalışan, kanban **yöntemini** uygulayan proje takip panosu.
`index.html` çift tıkla (`file://`) açılır. Paket kurulumu yok, internet yok, derleme yok.
Arayüz dili Türkçe.

---

## 0. Yükleme düzeni ve modül biçimi

- ES modülü **yok** (`file://` modül yüklemez). Her dosya klasik `<script>` ile yüklenir.
- Ortak ad alanı `window.Akis`. Alt ad alanları: `Akis.dates`, `Akis.model`, `Akis.metrics`,
  `Akis.forecast`, `Akis.store` (fabrika), `Akis.persist`, `Akis.filelink`, `Akis.seed`,
  `Akis.ui` (ortak arayüz yardımcıları), `Akis.views` (ekranlar), `Akis.app` (açılış).
- `js/core/*.js` ve `js/seed.js` DOM'a dokunmaz ve Node'da `require` ile de çalışır. Kalıp:

```js
(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.metrics = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep) {
  var dates = dep('dates', './dates.js');
  // ...
  return { /* genel API */ };
});
```

- `index.html` yükleme sırası: `js/core/dates.js`, `js/core/model.js`, `js/core/metrics.js`,
  `js/core/forecast.js`, `js/core/store.js`, `js/persist/storage.js`, `js/persist/filelink.js`,
  `js/seed.js`, `js/ui/dom.js`, `js/ui/*.js` (ekranlar), en son `js/ui/app.js`.
- Dış URL (http/https) hiçbir dosyada kaynak olarak geçmez. Yazı tipi sistem yazı tipidir.

## 1. Veri modeli (şema 1)

Tüm zaman damgaları milisaniye (epoch, `number`). Gün hesapları **yerel saatle** yapılır.

```jsonc
// Workspace
{
  "schema": 1,
  "createdAt": 1765700000000,
  "settings": {
    "theme": "system",          // "system" | "light" | "dark"
    "personalWipLimit": 5,      // tamsayı >= 1
    "doneVisibleDays": 14       // tamsayı >= 1
  },
  "reviews": { "2026-W50": "haftalık not metni" },
  "boards": [ /* Board */ ],
  "cards":  [ /* Card  */ ]
}

// Board
{
  "id": "b_k3j2h1",
  "name": "Kişisel site",
  "color": "blue",              // PALETTE anahtarı
  "strictWip": false,           // true: limit aşan taşıma reddedilir (force ile geçilir)
  "sample": false,              // örnek veri; "Örneği temizle" bunları siler
  "archived": false,
  "createdAt": 1765700000000,
  "columns": [ /* Column, soldan sağa */ ],
  "removedColumns": [ { "id": "c_x", "name": "Eski", "type": "active" } ]  // silinen sütunların izi
}

// Column
{ "id": "c_a1", "name": "Yapılıyor", "type": "active", "wipLimit": 2, "policy": "Giriş: ... Çıkış: ..." }
// type: "backlog" | "queue" | "active" | "done"; wipLimit: null ya da tamsayı >= 1

// Card
{
  "id": "k_9f8e7d",
  "boardId": "b_k3j2h1",
  "columnId": "c_a1",
  "title": "Giriş sayfası",
  "description": "",
  "tags": ["tasarım"],
  "checklist": [ { "id": "t_1", "text": "Taslak", "done": true } ],
  "cls": "standard",            // "expedite" | "fixed" | "standard" | "intangible"
  "due": null,                  // "YYYY-MM-DD" ya da null
  "blocked": null,              // ya da { "reason": "API anahtarı bekleniyor", "since": 1765... }
  "blocks": [ { "reason": "...", "from": 1765..., "to": 1765... } ],   // kapanmış engeller
  "history": [ { "col": "c_b0", "at": 1765... }, { "col": "c_a1", "at": 1765... } ],
  "createdAt": 1765...,
  "archivedAt": null
}
```

Kart sırası: `cards` dizisindeki sıra, aynı sütundaki kartların yukarıdan aşağı sırasıdır.
Sütundaki sıra önceliktir; ayrı öncelik alanı yoktur.

`PALETTE = ["slate","red","amber","green","teal","blue","violet","pink"]`.

### Değişmezler (validateWorkspace bunları denetler)

- **I1** Kimlikler eşsiz: pano kimlikleri, tüm panolardaki sütun kimlikleri (silinmişler dahil), kart kimlikleri.
- **I2** `card.boardId` var olan bir panoya, `card.columnId` o panonun (silinmemiş) bir sütununa işaret eder.
- **I3** `card.history` boş değil; `history[0].at === card.createdAt`; `at` değerleri azalmaz;
  ardışık iki girişin `col`'u farklı; son girişin `col`'u `card.columnId`; her `col` o panonun
  sütunlarında ya da `removedColumns`'ta var.
- **I4** Her panoda en az bir `done` sütunu var. Sütun türü sırası: tüm `backlog`'lar en solda,
  tüm `done`'lar en sağda, `queue`/`active` aradadır (birbirleriyle serbest karışır).
- **I5** `wipLimit` null ya da tamsayı >= 1; `backlog` ve `done` sütunlarında null.
- **I6** `cls` dört değerden biri; `due` null ya da `YYYY-MM-DD`; `title` kırpılmış ve boş değil.
- **I7** `settings.personalWipLimit` ve `doneVisibleDays` tamsayı >= 1; `theme` üç değerden biri.
- **I8** `blocked` null ya da `{reason: string, since: number}`; `blocks[i].from <= blocks[i].to`.

## 2. `Akis.dates` (js/core/dates.js)

- `dayIndex(ts)`: yerel takvim günü sayısı. `Date.UTC(y, m, d) / 86400000`, y/m/d yerel getter'lardan.
- `startOfDay(ts)`, `endOfDay(ts)` (yerel 23:59:59.999).
- `addDays(ts, n)`: yerel takvimle (`setDate`), yaz saatinde de doğru.
- `parseDay("YYYY-MM-DD")` → o günün yerel 00:00'ı; `toDayString(ts)` → `"YYYY-MM-DD"`.
- `isoWeekKey(ts)` → `"2026-W50"` (ISO 8601, pazartesi başlar, yerel tarih). 2026-12-31 → `"2026-W53"`, 2027-01-04 → `"2027-W01"`.
- `weekStart(ts)` → o haftanın pazartesi yerel 00:00'ı.
- `fmtShort(ts)` → `"14 Ara"`, `fmtLong(ts)` → `"14 Aralık 2026"` (Türkçe ay adları).

## 3. `Akis.metrics` (js/core/metrics.js): tanımlar

Yardımcı: `columnType(board, colId)` → sütunlarda ya da `removedColumns`'ta arar; bulamazsa `null`.

- **startedAt(card, board)**: `L` = `history`'de türü `backlog` olan **son** girişin indeksi.
  `L === -1` ise `history[0].at`. `L` son indeksse (kart şu an birikimde) `null`. Değilse `history[L+1].at`.
- **doneAt(card, board)**: kartın şu anki sütunu `done` değilse `null`. Değilse türü `done` olan,
  öncesindeki giriş `done` olmayan (ya da kendisi ilk giriş olan) **son** girişin `at`'ı.
- **cycleDays(card, board)**: ikisi de varsa `dayIndex(doneAt) - dayIndex(startedAt) + 1`, yoksa `null`.
- **isWip(card, board)**: `archivedAt === null` ve şu anki sütun türü `queue` ya da `active`.
- **ageDays(card, board, now)**: `isWip` ise `dayIndex(now) - dayIndex(startedAt) + 1`, değilse `null`.
- **columnDays(card, now)**: `dayIndex(now) - dayIndex(son history girişinin at'ı) + 1`.
- **boardWip(ws, boardId)**: panodaki `isWip` kart sayısı.
- **boardProgress(ws, boardId)** (12-14 eki): sayılan kartlar = panonun `archivedAt === null` kartları + şu anki sütun
  türü `done` olan arşivli kartlar (vazgeçilip arşivlenen sayılmaz). `done` = sayılanlardan sütun türü `done` olanlar,
  `total` = sayılanların sayısı, `pct = total ? Math.round(done * 100 / total) : null`. Döner `{ done, total, pct }`.
- **personalWip(ws)**: `archived === false` panoların `boardWip` toplamı.
- **percentile(values, p)**: boşsa `null`. Değilse artan sıralı kopyada
  `idx = Math.ceil(p / 100 * n) - 1`, `[0, n-1]` aralığına kırpılır, `sorted[idx]` döner.
- **cycleStats(ws, boardId, now, days = 90)**: `doneAt`'ı `[startOfDay(addDays(now, -(days-1))), endOfDay(now)]`
  aralığında olan kartlar (arşivliler dahil). `boardId === null` ise arşivlenmemiş tüm panolar.
  Döner: `{ n, p50, p85, p95, items: [{cardId, boardId, doneAt, days}] }` (yüzdelikler `cycleDays` üzerinden; n=0 ise null).
- **throughputByWeek(ws, boardId, now, weeks = 12)**: uzunluğu `weeks`, eskiden yeniye, her eleman
  `{ weekKey, start, count }`; `count` = `doneAt`'ı o ISO haftasında olan kart sayısı (arşivliler dahil).
  Son eleman `now`'ın haftası. `boardId === null` ise arşivlenmemiş tüm panolar.
- **dailyThroughput(ws, boardId, now, days = 30)**: uzunluğu `days`, eskiden yeniye, gün başına `doneAt` sayısı; son eleman bugün.
- **cfd(ws, boardId, now, days = 30)**: `{ days: [gün başı ts], columns: [{id, name, type}], counts: { [colId]: number[] } }`.
  `columns` panonun şu anki sütunları (sırayla). Her gün `d` için: `createdAt <= endOfDay(d)` olan
  her kartın (arşivliler dahil) o anki sütunu, `at <= endOfDay(d)` olan son `history` girişinin `col`'udur;
  o sütun şu anki sütunlar arasındaysa ilgili sayaca eklenir (silinmiş sütundakiler sayılmaz).
- **flowEfficiency(ws, boardId, now, days = 90)**: `cycleStats` penceresinde biten kartlar için,
  her kartta `[startedAt, doneAt]` aralığı. `history[k]` bölütü `[history[k].at, history[k+1].at]`
  (son bölüt `doneAt`'a kadar), aralığa kırpılır. Aktif süre = türü `active` olan bölütlerin süresi,
  eksi bu bölütlerle örtüşen engel sürelerinin (`blocks` ve kapanmamış `blocked` için `to = doneAt`).
  Toplam = `doneAt - startedAt`. Döner `{ ratio, n }`; `ratio = Σaktif / Σtoplam`, toplam 0 ise `null`.
- **ageLevel(ageDays, stats)**: `stats.n >= 5` ise `ageDays >= stats.p85` → `"late"`, `>= stats.p50` → `"warn"`,
  değilse `"ok"`. `stats.n < 5` ise eşikler 14 ve 7.
- **dueRisk(card, board, now, stats)**: `due` yoksa ya da kart bitmişse `null`.
  `daysLeft = dayIndex(parseDay(due)) - dayIndex(now)`. `daysLeft < 0` → `"overdue"`.
  `expected = stats.n >= 5 ? stats.p85 : 7`. `remaining = startedAt ? Math.max(1, expected - ageDays) : expected`.
  `daysLeft < remaining` → `"risk"`, değilse `"ok"`.
- **attention(ws, now)**: arşivlenmemiş panolar ve kartlar için şu sırayla liste:
  `personal-wip` (`personalWip > limit`; `{kind, value, limit}`), `wip-exceeded` (sütun kartları > `wipLimit`;
  `{kind, boardId, columnId, value, limit}`), `blocked` (`{kind, boardId, cardId}`), `overdue`, `risk`
  (`dueRisk`), `aging` (`ageLevel === "late"`). İstatistik kartın panosunun 90 günlük `cycleStats`'ı.
- **weekSummary(ws, now, weekKey)**: `{ weekKey, done: [cardId], started: [cardId], avgCycle, prevAvg, blockedNow }`.
  `done`: `doneAt` o haftada; `started`: `startedAt` o haftada; `avgCycle`: o hafta bitenlerin `cycleDays`
  ortalaması (yoksa null); `prevAvg`: önceki 4 haftada bitenlerin ortalaması (yoksa null);
  `blockedNow`: şu an engelli arşivlenmemiş kart sayısı. Arşivlenmemiş tüm panolar.

**Netleştirmeler (kapı dondurulmadan önce, 2026-12-14):**
- `avgCycle`/`prevAvg` yuvarlanmaz (ham ondalık); yuvarlama yalnız görünen metinde.
- `attention` tür içi sıra: panolar `ws.boards` sırasıyla, sütunlar pano sırasıyla, kartlar `ws.cards` sırasıyla.
  Kapılar tür içi sırayı denetlemez, yalnız türlerin sırasını ve öğe kümesini.
- `sweepDone` arşivli panolardaki kartlara da uygulanır.
- `EXPEDITE_EXCEEDED`: işlemden sonra panodaki acil WIP > 1 ise `card/add`, `card/move`, `card/restore` ve `cls`'yi
  acile çeviren `card/update` her seferinde döner; arayüz aynı kodu art arda iki kez göstermez.

## 4. `Akis.forecast` (js/core/forecast.js)

```js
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
```

- **whenDone(samples, n, opts)**: `opts = { runs: 10000, seed: 42, maxDays: 3650 }`.
  `samples` toplamı 3'ten küçükse `null`. Değilse tek bir `rng = mulberry32(seed)` ile her koşuda:
  `days = 0, done = 0; while (done < n && days < maxDays) { done += samples[Math.floor(rng() * samples.length)]; days++; }`.
  Koşuların `days` değerlerinden `{ p50, p85, p95 }` (`metrics.percentile`).
- Arayüzde tarih: `addDays(startOfDay(now), p - 1)` ("1 gün" = bugün biter).
- Örnek kaynağı: `metrics.dailyThroughput(ws, boardId, now, 30)`.

## 5. `Akis.store` (js/core/store.js)

```js
var store = Akis.store.create(workspace, { now: () => Date.now(), idGen: (prefix) => prefix + rastgele, historyLimit: 100 });
store.getState();                 // değiştirme; store her değişiklikte yeni nesne üretir
store.dispatch(action);           // { ok: true, warnings: [], id? } | { ok: false, error: { code, message } }
store.subscribe(fn);              // fn(state, meta) ; meta = { action, warnings, source: "dispatch"|"undo"|"redo"|"replace" } ; döner: unsubscribe
store.undo(); store.redo();       // boolean
store.canUndo(); store.canRedo();
store.replaceState(ws);           // geri alınamaz; geçmişi sıfırlar (yükleme, başka sekme)
```

- `dispatch` hiçbir girdide **fırlatmaz**; bilinmeyen tür `UNKNOWN_ACTION`, eksik/yanlış alan `INVALID_PATCH`.
- Başarısız dispatch durumu değiştirmez (`getState()` aynı referans), geri alma yığınına girmez.
- Başarılı her değiştirici dispatch önceki durumu geri alma yığınına iter (en çok `historyLimit`),
  ileri alma yığınını boşaltır. Geri al/ileri al tam durum anlık görüntüsüyle çalışır.
- Kimlik önekleri: pano `b_`, sütun `c_`, kart `k_`, alt görev `t_`.
- `message` alanları Türkçe ve kullanıcıya gösterilebilir.

### Eylemler

Eylem düz nesnedir: `{ type: "<eylem>", ...yük alanları }` (örn. `{type: "card/move", cardId, toColumnId}`).
Bu yüzden yükte `type` adlı alan olamaz; sütun türü `columnType` alanıyla gelir.

| type | yük | etki / hata |
| --- | --- | --- |
| `board/add` | `{name, template, color}` | şablondan pano; `id` döner. `template`: `kisisel`, `yazilim`, `bos` |
| `board/update` | `{boardId, patch: {name?, color?, strictWip?, archived?}}` | |
| `board/delete` | `{boardId}` | pano ve kartları silinir |
| `column/add` | `{boardId, name, columnType, index?, wipLimit?, policy?}` | `COLUMN_ORDER` |
| `column/update` | `{boardId, columnId, patch: {name?, type?, wipLimit?, policy?}}` | `COLUMN_ORDER`, `LAST_DONE` |
| `column/move` | `{boardId, columnId, toIndex}` | `COLUMN_ORDER` |
| `column/delete` | `{boardId, columnId, moveCardsTo?}` | kart varsa (arşivli dahil) ve `moveCardsTo` yoksa `COLUMN_NOT_EMPTY`; taşınan kartlara `history` girişi; sütun `removedColumns`'a; son `done` ise `LAST_DONE` |
| `card/add` | `{boardId, columnId?, title, description?, tags?, cls?, due?, index?, force?}` | `columnId` yoksa ilk sütun; `EMPTY_TITLE`; WIP denetimi; `id` döner |
| `card/update` | `{cardId, patch: {title?, description?, tags?, checklist?, cls?, due?}}` | sütun ve geçmişe dokunmaz; `cls` acile dönerse acil denetimi |
| `card/move` | `{cardId, toColumnId, toIndex?, force?}` | aynı sütun: yalnız sıra (geçmiş yok). Farklı sütun: `history`'ye `{col, at: now}`. Başka pano `CROSS_BOARD`. Engelli kart `done`'a giderse engel kapanır. WIP denetimi |
| `card/block` | `{cardId, reason}` | `ALREADY_BLOCKED` |
| `card/unblock` | `{cardId}` | `NOT_BLOCKED`; `blocks`'a `{reason, from: since, to: now}` |
| `card/archive` / `card/restore` | `{cardId}` | `archivedAt` = now / null |
| `card/delete` | `{cardId}` | |
| `settings/update` | `{patch}` | I7 dışı değer `INVALID_PATCH` |
| `review/set` | `{weekKey, text}` | |
| `sample/clear` | `{}` | `sample: true` panolar ve kartları silinir |
| `workspace/import` | `{workspace, mode: "replace" \| "merge"}` | önce `model.migrate`; geçersizse `INVALID_IMPORT` (`error.errors` listesi). `merge`: pano ve kartlar eklenir, çakışan her kimlik yenilenir ve tüm atıflar (`boardId`, `columnId`, `history.col`) eşlenir; ayarlar korunur |

`toIndex`: hedef sütundaki (arşivlenmemiş) kartlar arasındaki konum; yoksa sona.

### WIP denetimi (`card/add`, sütun değiştiren `card/move`, `card/restore`)

1. Hedef sütun `queue`/`active` ve `wipLimit = L` ise, işlemden sonraki arşivlenmemiş kart sayısı `> L` olduğunda:
   `board.strictWip && !force` → hata `WIP_STRICT` (`error.columnId`, `error.count`, `error.limit`), durum değişmez.
   Aksi halde uyarı `{ code: "WIP_EXCEEDED", columnId, count, limit }`. (`card/restore` hiçbir zaman reddedilmez.)
2. Kart işlemden önce WIP değil, sonra WIP ise ve `personalWip > settings.personalWipLimit`:
   uyarı `{ code: "PERSONAL_WIP_EXCEEDED", count, limit }`. Asla reddetmez.
3. İşlemden sonra panoda `cls === "expedite"` olan WIP kart sayısı > 1 ise uyarı `{ code: "EXPEDITE_EXCEEDED", count, limit: 1 }`.

Hata kodları: `NOT_FOUND`, `EMPTY_TITLE`, `WIP_STRICT`, `COLUMN_ORDER`, `LAST_DONE`, `COLUMN_NOT_EMPTY`,
`CROSS_BOARD`, `ALREADY_BLOCKED`, `NOT_BLOCKED`, `INVALID_IMPORT`, `INVALID_PATCH`, `UNKNOWN_ACTION`.

## 6. `Akis.model` (js/core/model.js)

- `SCHEMA = 1`, `PALETTE`, `TEMPLATES`:
  - `kisisel`: Birikim (`backlog`, "Fikirler ve istekler. Üstteki önce."), Sıradaki (`queue`, 3,
    "Giriş: ne yapılacağı belli, hemen başlanabilir."), Yapılıyor (`active`, 2, "Giriş: Sıradaki'nin
    en üstünden çekilir. Çıkış: bitti tanımı sağlandı."), Bitti (`done`, "Teslim edildi ya da kullanıldı.").
  - `yazilim`: Birikim (`backlog`), Hazır (`queue`, 3), Geliştirme (`active`, 2), Gözden geçirme (`active`, 2), Bitti (`done`).
  - `bos`: Yapılacak (`backlog`), Yapılıyor (`active`, 3), Bitti (`done`).
- `createWorkspace(now)`, `createBoard({name, template, color}, now, idGen)`,
  `createCard(fields, board, columnId, now, idGen)`.
- `validateWorkspace(obj)` → `{ ok, errors: string[] }`; hiçbir girdide fırlatmaz; I1-I8.
- `migrate(obj)` → `{ ok: true, workspace } | { ok: false, errors }`; `schema` yoksa ya da `> SCHEMA` ise hata.
- `sweepDone(ws, now)` → `doneAt < startOfDay(addDays(now, -(doneVisibleDays - 1)))` olan arşivlenmemiş
  kartları arşivler (`archivedAt = now`); yeni ws döner. Açılışta bir kez, geri alma geçmişi dışında.
- `columnType(board, colId)` (metrics ile aynı kural).

## 7. Kalıcılık

**`Akis.persist` (js/persist/storage.js)**
- Anahtar `akis-pano:v1`; değeri sarmalayıcısız `JSON.stringify(workspace)`. Bozuk ham veri `akis-pano:bozuk:<ts>` anahtarına aynen kopyalanır.
- `load()` → `{ status: "ok", workspace } | { status: "empty" } | { status: "corrupt", raw, errors }`.
- `save(ws)` 300 ms toplu yazar; `flush()` hemen yazar; kota dolarsa `onError("quota")` dinleyicilerini çağırır, fırlatmaz.
- `exportText(ws)` → girintili JSON metni; `download(ws)` → `akis-yedek-YYYY-MM-DD.json` indirir.
- `readFile(file)` → `Promise<{ ok, workspace } | { ok: false, errors }>` (`model.migrate` ile).
- `onExternalChange(cb)`: `storage` olayıyla başka sekmedeki yazımı bildirir: `cb(workspaceYaDaNull)`.

**`Akis.filelink` (js/persist/filelink.js)**
- `isSupported()` (`showSaveFilePicker` var mı). Desteklenmiyorsa arayüz seçeneği gizler.
- `link()` (kullanıcı hareketiyle) → dosya seçer, tutamacı IndexedDB'ye (`akis-pano` / `handles`) yazar.
- `status()` → `Promise<"none"|"granted"|"prompt"|"error">`; `requestPermission()`; `write(ws)` (1 sn toplu, yalnız `granted`); `unlink()`.

## 8. Örnek veri (`Akis.seed`, js/seed.js)

`Akis.seed.build(now, seed = 7)` → geçerli Workspace; aynı girdiyle her seferinde birebir aynı (deterministik,
`Math.random` yok). Üç pano, hepsi `sample: true`:
"Örnek · Kişisel site" (`kisisel`, blue), "Örnek · Mobil uygulama" (`yazilim`, violet),
"Örnek · Ev ve iş" (`kisisel`, amber). Son 10 haftaya yayılmış gerçekçi geçmişler; toplamda en az
40 biten, en az 7 WIP kart (kişisel WIP varsayılan limit 5'i aşar), en az 2 engelli (biri kapanmış engel
dönemleriyle), en az 1 acil WIP kart, en az 2 tarihli kart (biri riskte, biri gecikmiş), alt görevli ve
etiketli kartlar. Tüm zaman damgaları `now`'dan önce. `settings.personalWipLimit = 5`.

## 9. Arayüz sözleşmesi

### Açılış ve yönlendirme
- `Akis.app.start()` `DOMContentLoaded`'da çalışır.
- `?now=YYYY-MM-DDTHH:mm` (yerel) varsa saat o ana **sabitlenir** (store `now` ve tüm görünümler). Ekran görüntüsü ve kapılar için.
- Yükleme: `empty` → `seed.build(now)` kaydedilir; `corrupt` → kurtarma penceresi; sonra `model.sweepDone`.
- `window.Akis.__test = { store, persist }` her zaman açıktır.
- Yönlendirme `location.hash`: `#/genel` (varsayılan), `#/pano/<boardId>`, `#/pano/<boardId>/olcumler`, `#/pano/<boardId>/arsiv`.
- Ekranlar `Akis.views.overview | board | metrics | archive` altında `{ render(root, ctx) }` olarak kayıtlıdır.
  `ctx = { store, boardId, now(), navigate(hash), toast(opts), dialog(opts), persist, filelink }`.
  Kabuk, rota ya da store değişince geçerli ekranın `render`'ını çağırır; `render` idempotenttir.
  Yeniden çizimden sonra odak `data-card-id` ile geri yüklenir.
- `window.alert/confirm/prompt` **yasak**; tüm onay ve girişler sayfa içi pencerelerle.

### Zorunlu DOM kancaları (sınıf adları serbest, bu öznitelikler sabit)
- Kenar çubuğu `[data-role="sidebar"]`; `[data-nav="overview"]`; her pano `[data-nav="board"][data-board-id]`;
  `[data-action="new-board"]`, `[data-action="theme"]`, `[data-action="export"]`, `[data-action="import"]`
  (+ gizli `input[type=file][data-role="import-input"]`), `[data-action="file-link"][data-status]`,
  `[data-action="clear-sample"]` (örnek pano varken), dar ekranda `[data-action="menu"]`.
  Her pano bağlantısında `[data-metric="board-progress"][data-value]` (`boardProgress.pct`; boş panoda `""`), metni `"%N"`.
- Yeni pano penceresi `[data-role="dialog"][data-kind="new-board"]`: `[data-role="board-name"]`,
  `[data-template="kisisel"|"yazilim"|"bos"]`, `[data-action="confirm"]`. Bu pencerede ve `board-settings`'te
  renk düğmeleri `[data-color]`; her biri kendi `--board-<renk>` rengiyle çizilir (B14).
- Pano ekranı `[data-view="board"][data-board-id]`; sekmeler `[data-tab="board"|"metrics"|"archive"]`;
  arama `[data-role="search"]`; ayarlar `[data-action="board-settings"]`.
- Sütun başlığı `[data-role="column-head"][data-column-id][data-type]`; WIP rozeti `[data-role="wip"]`
  metni `"N/L"` (limit yoksa `"N"`), `data-count`, `data-limit`, `data-over="true|false"`;
  politika `[data-role="policy"]`; kart ekleme `[data-action="add-card"][data-column-id]`,
  giriş `[data-role="new-card-input"][data-column-id]` (Enter ekler, açık kalır; Escape kapatır).
- Sütunları taşıyan yatay kaydırma alanı `[data-role="board-scroll"]` (dar ekranda yalnız bu kayar).
- Bırakma alanı `[data-dropzone][data-column-id][data-lane="expedite"|"standard"]`.
- Taahhüt çizgisi `[data-role="commitment"]` son `backlog` sütunu ile ilk diğer sütun arasında.
- Acil kulvarı `[data-lane="expedite"]` yalnız panoda arşivlenmemiş acil kart varken görünür.
- Kart `[data-card-id]` + `data-column-id`, `data-cls`, `data-blocked="true|false"`, `tabindex="0"`;
  başlık `[data-role="card-title"]`; yaş rozeti (yalnız WIP) `[data-role="age"]` metni `"N g"`,
  `data-value="N"`, `data-level="ok|warn|late"`; tarih rozeti `[data-role="due"][data-risk="ok|risk|overdue"]`.
- Detay paneli `[data-role="drawer"][data-open="true|false"]`; içinde `[data-role="drawer-title"]` (düzenlenebilir),
  `[data-role="checklist-input"]`, `[data-role="cls-select"]`, `[data-role="history"] > li` (her `history` girişi bir `li`),
  `[data-action="block"]`, `[data-action="archive"]`, `[data-action="delete"]`, `[data-action="close"]`.
  Panel alanları `change` olayında kaydeder (metin girişi: Enter ya da odak kaybı); `checklist-input` Enter ile
  yeni alt görev ekler ve boşalır; `cls-select` bir `<select>`'tir (`expedite|fixed|standard|intangible`).
- Bildirimler `[data-role="toasts"]`, her biri `[data-role="toast"][data-code]`, geri alınabilir olanda `[data-action="undo"]`.
- Pencereler `[data-role="dialog"][data-kind]`: `wip-strict` (`[data-action="force"]` "Yine de taşı",
  `[data-action="cancel"]`), `recovery` (`[data-action="import-backup"]`, `[data-action="start-fresh"]`),
  `block-reason`, `confirm-delete`, `shortcuts`, `board-settings`, `import-mode` (içe aktarma dosyası seçilince açılır:
  `[data-action="replace"]`, `[data-action="merge"]`, `[data-action="cancel"]`).
- Başka sekmede yazım olunca bu sekme durumu kendiliğinden `store.replaceState` ile yeniler ve bildirimi gösterir.
- Başka sekme bildirimi `[data-role="external-change"]`.
- Genel bakış `[data-view="overview"]`: `[data-metric="personal-wip"][data-value][data-limit]`;
  pano satırı `[data-role="board-row"][data-board-id]` içinde `[data-metric="board-wip"]`,
  `[data-metric="board-blocked"]` (şu an engelli, yani `blocked !== null`, arşivlenmemiş kart sayısı; sütun türünden bağımsız),
  `[data-metric="board-oldest"]` (en yaşlı WIP kartın `ageDays`'i; yoksa `data-value=""`),
  `[data-metric="board-done-week"]` (`doneAt`'ı `now`'ın ISO haftasında olan kartlar, arşivliler dahil),
  `[data-metric="board-progress"]` (`boardProgress.pct`; boş panoda `""`), her biri `data-value`;
  pano satırları yalnız arşivlenmemiş panolar içindir; sparkline `[data-chart="spark"]`;
  dikkat listesi `[data-role="attention"] [data-kind]`; haftalık gözden geçirme `[data-role="week-review"]`
  içinde `[data-metric="week-done"]`, `[data-metric="week-started"]` (`data-value`), `textarea[data-role="week-note"]`.
- Ölçümler `[data-view="metrics"][data-board-id]`: `[data-metric="cycle-n"|"cycle-p50"|"cycle-p85"|"cycle-p95"][data-value]`
  (null ise `""`), 12 çubuk `[data-metric="throughput-week"][data-week][data-value]` (DOM'da eskiden yeniye;
  `data-week` ISO hafta anahtarı, örn. `2026-W51`),
  `[data-metric="flow-efficiency"][data-value]` (oran, 2 ondalık, nokta ile: `"0.42"`; null ise `""`),
  `input[data-role="forecast-n"]` (varsayılan 10), `[data-metric="forecast-p85"][data-value]` (gün; null ise `""`),
  grafikler `svg[data-chart="cycle-scatter"|"throughput"|"cfd"|"aging"]`.
- `data-value` her zaman ham sayıdır (yüzdelik ve gün tamsayı); görünen metin Türkçe biçimlidir.

### Klavye (`event.key` ile; Türkçe Q klavyede çalışır; input/textarea içindeyken yalnız Escape)
`n` ilk sütunun kart girişine odaklanır · `/` aramaya odaklanır · kart odaktayken `Shift+ArrowRight/Left`
sonraki/önceki sütunun sonuna taşır, `ArrowUp/Down` sütunda gezinir, `Enter` detay panelini açar,
`b` engel aç/kapa (`block-reason` penceresi), `Delete` silme onayı · `Ctrl+Z` geri al, `Ctrl+Shift+Z` ve `Ctrl+Y` ileri al ·
`Escape` panel/pencere kapatır · `?` kısayol penceresi.

### Görsel sistem
- `<meta name="darkreader-lock">` ve `<meta name="color-scheme" content="light dark">` `index.html`'de.
- Tema `html[data-theme="light"|"dark"]`; `system` `matchMedia` ile çözülür. Koyu zemin simsiyah değildir:
  `--bg` CIE L* 8 ile 14 arasında.
- `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }`;
  `transition-duration: 0.01ms` kalıbı **yasak**.
- Tüm metin zeminiyle en az 4,5:1 kontrastlı (soluk metin dahil).
- Sürükleme sırasında pano ve sütunlar yerinden oynamaz: sürüklenen kartın yerinde aynı yükseklikte
  yer tutucu kalır, sütun başlıkları ve kaydırma alanı akışta kayma yaratmaz.
- Hizmet sınıfı rengi kartın sol kenarında: acil kırmızı, sabit tarihli kehribar, standart nötr, ertelenebilir kesikli gri.

## 10. Kapılar (dondurulmuş)

Tek komut: `node tools/kapi.mjs` → `reports/gates.json` + `reports/gates.md`; yalnız hepsi PASS ise çıkış kodu 0.
`--only A|B|C` alt kümeyi koşar. Node testleri `TZ=Europe/Istanbul` ile koşar. Tarayıcı kapıları headless
Chrome'u `--remote-debugging-pipe` ile sürer (npm yok); profil dizini **mutlak yol**, Chrome'dan önce
oluşturulur, sonunda silinir; tarayıcı kapıları `index.html?now=2026-12-14T12:00` ile açılır.

**Ölçen ≠ üreten:** `gates/**` ve `tools/kapi.mjs` uygulayıcı ajanlarca değiştirilmez. Kapı hatalıysa
uygulayıcı bunu raporlar; düzeltmeyi Sky yapar ve `IMPLEMENTATION.md` "Kapı değişiklikleri"ne yazar.

| Kod | Kural | İhlalde gözlenen | Dosya |
| --- | --- | --- | --- |
| K0 | `kapilar-donduruldu` etiketinden beri değişen her kapı dosyası `IMPLEMENTATION.md` "Kapı değişiklikleri"nde adıyla geçer | FAIL + değişen dosya listesi | `tools/kapi.mjs` |
| A1 | Rastgele 300 eylem dizisinden sonra her kart I3'ü sağlar; aynı sütunda sıra değişimi `history`'ye giriş eklemez | ihlal eden kart kimliği | `gates/a/a01-gecmis.test.mjs` |
| A2 | `startedAt`/`doneAt`/`cycleDays` fikstürde elle hesaplanan değerlere eşit (birikime geri dönme, bitmişten geri açma, doğrudan aktifte oluşturma dahil) | beklenen/gelen | `gates/a/a02-sureler.test.mjs` |
| A3 | `percentile` en yakın sıra yöntemi; boş dizi `null` | beklenen/gelen | `gates/a/a03-yuzdelik.test.mjs` |
| A4 | ISO hafta (2026-W53 / 2027-W01 sınırı dahil), `throughputByWeek`, `dailyThroughput` fikstüre eşit | beklenen/gelen | `gates/a/a04-verim.test.mjs` |
| A5 | `cfd` sayım matrisi fikstüre eşit | fark eden gün/sütun | `gates/a/a05-cfd.test.mjs` |
| A6 | WIP: yumuşakta uyarı; katıda `WIP_STRICT`, durum aynı referans ve geri alma yığını değişmez; `force` ile geçer + uyarı | gelen sonuç | `gates/a/a06-wip.test.mjs` |
| A7 | `personalWip` arşivli/birikim/bitti/arşivli pano dışlar; `PERSONAL_WIP_EXCEEDED`, `EXPEDITE_EXCEEDED` uyarıları doğru anda | gelen sonuç | `gates/a/a07-kisisel-wip.test.mjs` |
| A8 | N eylem + N geri al = başlangıçla derin eşit; ileri al geri getirir; yeni eylem ileri alma yığınını siler; sınır 100 | ilk fark | `gates/a/a08-geri-al.test.mjs` |
| A9 | Engel dönemleri doğru kaydedilir; `ALREADY_BLOCKED`/`NOT_BLOCKED`; `done`'a taşınan engelli kartın engeli kapanır | gelen sonuç | `gates/a/a09-engel.test.mjs` |
| A10 | `flowEfficiency` fikstüre eşit (engel örtüşmesi dahil) | beklenen/gelen | `gates/a/a10-akis-verimi.test.mjs` |
| A11 | `whenDone` aynı tohumla aynı sonuç; sabit örnek `[1]*30`, n=10 → p50=p85=p95=10; toplam < 3 → `null` | gelen sonuç | `gates/a/a11-tahmin.test.mjs` |
| A12 | `validateWorkspace` 200 bozuk girdide fırlatmaz ve I1-I8'in her ihlalini yakalar; `migrate` bilinmeyen şemayı reddeder | kaçan ihlal | `gates/a/a12-dogrulama.test.mjs` |
| A13 | İçe aktarma: `merge` kimlik çakışmasında kayıpsız ve sarkan atıfsız; `replace`; geçersiz dosya `INVALID_IMPORT`, durum aynı | sayım farkı | `gates/a/a13-ice-aktar.test.mjs` |
| A14 | `seed.build` deterministik, `validateWorkspace` geçer, §8'deki alt sınırları sağlar | eksik koşul | `gates/a/a14-ornek-veri.test.mjs` |
| A15 | Statik: `darkreader-lock` ve `color-scheme` meta var; `0.01ms` kalıbı yok; reduced-motion `transition: none`; `index.html`/`css`/`js`'te http(s) kaynak yok; `js/`'te `alert(`/`confirm(`/`prompt(` yok | eşleşen satır | `gates/a/a15-statik.test.mjs` |
| A16 | `dispatch` 500 rastgele/çöp eylemde fırlatmaz; `dayIndex`/`addDays`/`isoWeekKey` yerel takvimde doğru | fırlatan eylem | `gates/a/a16-saglamlik.test.mjs` |
| A17 | `ageLevel`, `dueRisk`, `attention`, `weekSummary` fikstüre eşit | beklenen/gelen | `gates/a/a17-dikkat.test.mjs` |
| A18 | Sütun işlemleri: `COLUMN_ORDER`, `LAST_DONE`, `COLUMN_NOT_EMPTY`; `moveCardsTo` ile silmede geçmiş girişi + iz; silinmiş sütun geçmişli kartın metrikleri hesaplanır | gelen sonuç | `gates/a/a18-sutun.test.mjs` |
| A19 | `sweepDone` yalnız `doneVisibleDays`'ten eski bitmişleri arşivler; arşivliler metriklerde sayılır | gelen sonuç | `gates/a/a19-arsiv.test.mjs` |
| B1 | `file://` açılış: konsol hatası/istisna 0; ≥3 pano bağlantısı; her panoda görünen kart sayısı = durumdaki arşivlenmemiş kart sayısı | hata metni / sayılar | `gates/b/b01-acilis.mjs` |
| B2 | Kullanıcı cümlesi: "Yeni pano aç (Kişisel), 'Kapı kartı' ekle, Yapılıyor'a sürükle; genel bakışta kişisel WIP bir artsın; Bitti'ye sürükle; ölçümlerde bu haftanın verimi bir artsın" (gerçek fare olaylarıyla) | kalan adım | `gates/b/b02-kullanici-cumlesi.mjs` |
| B3 | Yenilemeden sonra `localStorage` derin eşit ve kart aynı sütunda | fark | `gates/b/b03-kalicilik.mjs` |
| B4 | Dolu sütuna sürükleme: `data-over="true"` + `WIP_EXCEEDED` bildirimi; katı modda kart yerinde kalır, `wip-strict` penceresinde "Yine de taşı" taşır | gelen durum | `gates/b/b04-wip-limit.mjs` |
| B5 | Klavye: `Shift+ArrowRight` taşır, `Ctrl+Z` geri getirir, `n` kart girişine, `/` aramaya odaklar, `Escape` paneli kapatır | kalan adım | `gates/b/b05-klavye.mjs` |
| B6 | Açık ve koyu temada örneklenen metinlerin (kart başlığı, sütun adı, soluk bilgi, kenar çubuğu, metrik etiketi) kontrastı ≥ 4,5; koyu `--bg` L* 8-14; tema düğmesi `data-theme`'i değiştirir | en düşük oran | `gates/b/b06-tema-kontrast.mjs` |
| B7 | 375×740: `scrollWidth <= 375`; pano kaydırma alanı yatay kayar; kenar çubuğu gizli, menü düğmesi görünür; detay paneli genişliğe sığar | ölçüler | `gates/b/b07-dar-ekran.mjs` |
| B8 | Bozuk `localStorage` → `recovery` penceresi, ham veri yedek anahtarda, yakalanmamış istisna yok; "Temiz başla" sonrası uygulama kullanılır | gelen durum | `gates/b/b08-bozuk-veri.mjs` |
| B9 | Dışa aktar → dosya girdisiyle içe aktar (`replace`) → durum derin eşit | fark | `gates/b/b09-yedek.mjs` |
| B10 | İki sekme: A'daki değişiklikten sonra B'de `external-change` görünür ve B'nin durumu A'ya eşitlenir | gelen durum | `gates/b/b10-iki-sekme.mjs` |
| B11 | 400 kartlı panonun açılışı (rota değişiminden kartlar DOM'da olana dek) < 1000 ms | ölçülen ms | `gates/b/b11-performans.mjs` |
| B12 | Sürükleme sırasında (basılı + hareket) kaynak sütunun ve kaydırma alanının kutusu 1 px'ten fazla oynamaz | en büyük kayma | `gates/b/b12-surukleme-cercevesi.mjs` |
| B13 | Detay paneli: başlık düzenleme, alt görev ekleme, sınıfı acil yapma → acil kulvarı belirir; geçmiş listesi `li` sayısı = `history` uzunluğu | gelen durum | `gates/b/b13-detay-paneli.mjs` |
| B14 | (12-14 eki) Yeni pano ve pano ayarları pencerelerinde, açık ve koyu temada 8 renk düğmesi, 8 ayrı renk; her biri `--board-<renk>`'in hesaplanmış değerine eşit, ≥ 20 px | yanlış renkteki düğme | `gates/b/b14-renk-secici.mjs` |
| B15 | (12-14 eki) Kenar çubuğu ve genel bakışta her panonun `board-progress` değeri bağımsız referansa eşit, metni `%N`, görünür; Bitti'ye taşıma ve arşivden sonra sayfa değişmeden güncellenir; 375 px'te taşma yok | fark eden pano | `gates/b/b15-pano-ilerlemesi.mjs` |
| C1 | Genel bakıştaki her `data-metric` değeri, `gates/ref/`'teki **bağımsız** referans hesabın ham `localStorage`'dan bulduğu değere eşit | fark eden metrik | `gates/c/c01-genel-bakis-sozu.mjs` |
| C2 | Her örnek panonun ölçüm ekranındaki her `data-metric` değeri (yüzdelikler, 12 hafta verim, akış verimi, tahmin p85 n=10) referansa eşit | fark eden metrik | `gates/c/c02-olcum-sozu.mjs` |
| C3 | Her WIP kartın yaş rozeti (`data-value`, `data-level`) ve tarih riski referansa eşit | fark eden kart | `gates/c/c03-kart-rozet-sozu.mjs` |
| C4 | Karşılaştırıcı kendini sınar: referansa bilerek +1 eklenince C1-C3 karşılaştırıcısı farkı yakalar | yakalamadıysa FAIL | `gates/c/c04-kanarya.mjs` |

`gates/ref/` referans hesabı `js/core`'u **içe aktarmaz**; §2-§4 tanımlarından bağımsız yazılır.

**Kullanım kapıları (makineyle geçilmez, Emre söyleyene dek açık):**
- **U1** Emre kendi gerçek bir projesini en az 7 gün panoda yürüttü.
- **U2** Emre panonun iş gördüğünü ya da neyin eksik kaldığını söyledi.
