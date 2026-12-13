// B1: file:// açılış: konsol hatası/istisna 0; >=3 pano bağlantısı; her panoda görünen kart sayısı = durumdaki arşivlenmemiş kart sayısı.
import { withBrowser, openApp, state, gotoHash, boardUrl, liveCards, check } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';
import { GateFail } from '../lib/assert.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    await sleep(600);
    check(p.errors.length === 0, `konsol hatası/istisna ${p.errors.length}: ${p.errors[0]}`);
    const links = await p.count('[data-nav="board"][data-board-id]');
    check(links >= 3, `pano bağlantısı ${links} (>=3 bekleniyordu)`);
    const ws = await state(p);
    const ids = await p.eval(`[...document.querySelectorAll('[data-nav="board"][data-board-id]')].map(e=>e.getAttribute('data-board-id'))`);
    const sums = [];
    for (const id of ids) {
      const board = ws.boards.find((x) => x.id === id);
      if (!board) throw new GateFail(`kenar çubuğunda durumda olmayan pano kimliği: ${id}`);
      await gotoHash(p, boardUrl(id), `[data-view="board"][data-board-id="${id}"]`);
      await sleep(150);
      const dom = await p.eval(`document.querySelectorAll('[data-view="board"] [data-card-id]').length`);
      const want = liveCards(ws, id).length;
      check(dom === want, `"${board.name}" panosunda DOM'da ${dom} kart / durumda ${want} arşivlenmemiş kart`);
      sums.push(`${board.name}:${dom}`);
    }
    check(p.errors.length === 0, `gezinmede konsol hatası/istisna: ${p.errors[0]}`);
    return `hata 0; ${links} pano bağlantısı; kartlar ${sums.join(', ')}`;
  });
}
