// B8: bozuk localStorage -> recovery penceresi, ham veri yedek anahtarda, yakalanmamış istisna yok; "Temiz başla" sonrası uygulama kullanılır.
import { withBrowser, openApp, mustDispatch, state, check, KEY } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const bad = '{"schema":1,"boards":[{"id":"b_1"';
    const p = await openApp(b, { storage: { [KEY]: bad }, ready: '[data-role="dialog"][data-kind="recovery"]', timeout: 10000 });
    await sleep(300);
    const uncaught = p.errors.filter((e) => e.startsWith('yakalanmamış'));
    check(uncaught.length === 0, `yakalanmamış istisna: ${uncaught[0]}`);
    const keys = await p.eval(`Object.keys(localStorage).filter(k=>k.startsWith('akis-pano:bozuk:'))`);
    check(keys.length >= 1, `yedek anahtar (akis-pano:bozuk:<ts>) yok; anahtarlar: ${JSON.stringify(await p.eval('Object.keys(localStorage)'))}`);
    const vals = await p.eval(`Object.keys(localStorage).filter(k=>k.startsWith('akis-pano:bozuk:')).map(k=>localStorage.getItem(k))`);
    check(vals.includes(bad), `yedek anahtar ham veriyi aynen tutmuyor: ${JSON.stringify(vals).slice(0, 120)}`);
    check(await p.exists('[data-action="import-backup"]'), 'recovery penceresinde import-backup yok');
    await p.click('[data-role="dialog"][data-kind="recovery"] [data-action="start-fresh"]');
    await p.waitGone('[data-role="dialog"][data-kind="recovery"]', { timeout: 5000, what: 'recovery penceresi' });
    await p.waitSel('[data-role="sidebar"]', { timeout: 5000 });
    const r = await mustDispatch(p, { type: 'board/add', name: 'Temiz', template: 'bos', color: 'blue' });
    await p.waitSel(`[data-nav="board"][data-board-id="${r.id}"]`, { timeout: 4000, what: 'yeni panonun kenar çubuğu bağlantısı' });
    const ws = await state(p);
    check(ws.boards.some((x) => x.id === r.id), 'yeni pano durumda yok');
    await sleep(500);
    await p.reload();
    await p.waitSel('[data-role="sidebar"]', { timeout: 8000 });
    check(!(await p.exists('[data-role="dialog"][data-kind="recovery"]')), 'yenilemede recovery penceresi yine açıldı');
    check(p.errors.filter((e) => e.startsWith('yakalanmamış')).length === 0, 'yakalanmamış istisna');
    return `recovery açıldı; yedek ${keys.length} anahtar, ham veri aynen; temiz başla sonrası pano eklendi ve kalıcı`;
  });
}
