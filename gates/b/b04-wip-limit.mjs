// B4: dolu sütuna sürükleme: data-over="true" + WIP_EXCEEDED bildirimi; katı modda kart yerinde kalır, wip-strict penceresinde "Yine de taşı" taşır.
import { withBrowser, openApp, state, mustDispatch, gotoHash, boardUrl, check, colIdByName, wipBadge, toastCodes } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const r = await mustDispatch(p, { type: 'board/add', name: 'Limit denemesi', template: 'kisisel', color: 'blue' });
    const boardId = r.id;
    const bd = (await state(p)).boards.find((x) => x.id === boardId);
    const ready = colIdByName(bd, 'Sıradaki'), act = colIdByName(bd, 'Yapılıyor');
    const add = async (title, columnId) => (await mustDispatch(p, { type: 'card/add', boardId, columnId, title })).id;
    await add('A', act); await add('B', act);
    const C = await add('C', ready);
    await gotoHash(p, boardUrl(boardId), `[data-view="board"][data-board-id="${boardId}"] [data-card-id="${C}"]`);
    let w = await wipBadge(p, act);
    check(w && w.count === '2' && w.limit === '2' && w.over === 'false', `sürüklemeden önce Yapılıyor rozeti 2/2 ve over=false olmalı: ${JSON.stringify(w)}`);
    // yumuşak mod: sürükle -> taşınır + uyarı
    await p.drag(`[data-card-id="${C}"]`, `[data-dropzone][data-column-id="${act}"][data-lane="standard"]`);
    await sleep(250);
    let ws = await state(p);
    check(ws.cards.find((c) => c.id === C).columnId === act, 'yumuşak modda dolu sütuna bırakılan kart taşınmadı');
    w = await wipBadge(p, act);
    check(w && w.count === '3' && w.over === 'true', `bırakmadan sonra rozet count=3 ve data-over="true" olmalı: ${JSON.stringify(w)}`);
    await p.waitFor(`[...document.querySelectorAll('[data-role="toast"]')].some(e=>e.getAttribute('data-code')==='WIP_EXCEEDED')`, { timeout: 3000, what: 'WIP_EXCEEDED bildirimi' }).catch(async (e) => { throw new Error(`${e.message}; görünen bildirimler: ${JSON.stringify(await toastCodes(p))}`); });
    // katı mod
    await mustDispatch(p, { type: 'board/update', boardId, patch: { strictWip: true } });
    const D = await add('D', ready);
    await p.waitSel(`[data-card-id="${D}"]`, { timeout: 3000 });
    await p.drag(`[data-card-id="${D}"]`, `[data-dropzone][data-column-id="${act}"][data-lane="standard"]`);
    await p.waitSel('[data-role="dialog"][data-kind="wip-strict"]', { timeout: 4000, what: 'wip-strict penceresi' });
    ws = await state(p);
    check(ws.cards.find((c) => c.id === D).columnId === ready, `katı modda kart yerinde kalmalıydı, sütun: ${ws.cards.find((c) => c.id === D).columnId}`);
    await p.click('[data-role="dialog"][data-kind="wip-strict"] [data-action="force"]');
    await sleep(250);
    ws = await state(p);
    check(ws.cards.find((c) => c.id === D).columnId === act, `"Yine de taşı" sonrası kart Yapılıyor'da değil: ${ws.cards.find((c) => c.id === D).columnId}`);
    check(!(await p.exists('[data-role="dialog"][data-kind="wip-strict"]')), 'wip-strict penceresi kapanmadı');
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return 'yumuşak: taşındı, data-over=true, WIP_EXCEEDED; katı: yerinde kaldı, wip-strict açıldı, force taşıdı';
  });
}
