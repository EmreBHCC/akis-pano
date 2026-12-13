// B9: dışa aktar -> dosya girdisiyle içe aktar (replace) -> durum derin eşit.
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, openApp, state, raw, mustDispatch, check } from '../lib/app.mjs';
import { deepDiff, show } from '../lib/assert.mjs';
import { sleep } from '../lib/chrome.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    await sleep(400);
    await raw(p);
    const s0 = await state(p);
    await p.click('[data-action="export"]');
    let file = null;
    for (let i = 0; i < 80 && !file; i++) {
      await sleep(100);
      file = fs.readdirSync(b.downloadDir).find((f) => /^akis-yedek-\d{4}-\d{2}-\d{2}\.json$/.test(f));
    }
    check(file, `10 sn içinde indirilen yedek dosyası (akis-yedek-YYYY-MM-DD.json) çıkmadı; indirilenler: ${JSON.stringify(fs.readdirSync(b.downloadDir))}`);
    await sleep(200);
    const full = path.join(b.downloadDir, file);
    let parsed;
    try { parsed = JSON.parse(fs.readFileSync(full, 'utf8')); } catch (e) { throw new Error(`yedek dosyası JSON değil: ${e.message}`); }
    const dd = deepDiff(parsed, s0);
    check(!dd, `yedek dosyası ile durum farklı: ${dd && dd.path}: dosya ${show(dd && dd.a)} / durum ${show(dd && dd.b)}`);
    // durumu bozalım ki içe aktarma gerçekten bir şey geri getirsin
    await mustDispatch(p, { type: 'board/add', name: 'Silinecek', template: 'bos', color: 'blue' });
    const mid = await state(p);
    check(mid.boards.length === s0.boards.length + 1, 'değişiklik uygulanamadı');
    await p.setFile('input[data-role="import-input"]', full);
    await p.waitSel('[data-role="dialog"][data-kind="import-mode"]', { timeout: 5000, what: 'import-mode penceresi' });
    await p.click('[data-role="dialog"][data-kind="import-mode"] [data-action="replace"]');
    await sleep(500);
    const s1 = await state(p);
    const d = deepDiff(s1, s0);
    check(!d, `içe aktarma sonrası durum farklı: ${d && d.path}: gelen ${show(d && d.a)} / beklenen ${show(d && d.b)}`);
    const r = await raw(p);
    const d2 = deepDiff(r, s0);
    check(!d2, `içe aktarma sonrası localStorage farklı: ${d2 && d2.path}`);
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return `${file}: ${s0.boards.length} pano, ${s0.cards.length} kart; replace sonrası derin eşit`;
  });
}
