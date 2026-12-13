// B3: yenilemeden sonra localStorage derin eşit ve kart aynı sütunda.
import { withBrowser, openApp, gotoHash, state, raw, mustDispatch, check } from '../lib/app.mjs';
import { deepDiff, show } from '../lib/assert.mjs';
import { sleep } from '../lib/chrome.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const ws = await state(p);
    // sütun değiştirmeye uygun bir kart: arşivsiz, WIP sütunu olmayan sonraki sütun için limit sorunu çıkarmayan ilk kart
    let pick = null;
    for (const bd of ws.boards.filter((x) => !x.archived && !x.strictWip)) {
      for (const c of ws.cards.filter((k) => k.boardId === bd.id && !k.archivedAt)) {
        const i = bd.columns.findIndex((x) => x.id === c.columnId);
        if (i >= 0 && i < bd.columns.length - 1) { pick = { card: c, to: bd.columns[i + 1].id, from: c.columnId }; break; }
      }
      if (pick) break;
    }
    check(pick, 'taşınabilir kart bulunamadı');
    await mustDispatch(p, { type: 'card/move', cardId: pick.card.id, toColumnId: pick.to });
    await mustDispatch(p, { type: 'card/update', cardId: pick.card.id, patch: { title: 'Kalıcılık denemesi' } });
    await sleep(500);
    const before = await raw(p);
    check(before, "localStorage['akis-pano:v1'] boş");
    await gotoHash(p, '#/pano/' + pick.card.boardId, '[data-view="board"]');
    await p.reload();
    await p.waitSel('[data-view="board"]', { timeout: 8000 });
    await p.waitSel('[data-role="sidebar"]', { timeout: 8000 });
    await sleep(400);
    const after = await raw(p);
    check(after, 'yenilemeden sonra localStorage boş');
    const d = deepDiff(before, after);
    check(!d, `yenilemeden sonra localStorage değişti: ${d && d.path}: önce ${show(d && d.b)} / sonra ${show(d && d.a)}`);
    const dom = await p.eval(`(document.querySelector('[data-card-id="${pick.card.id}"]')||{getAttribute:()=>null}).getAttribute('data-column-id')`);
    check(dom !== null, `yenilemeden sonra [data-card-id="${pick.card.id}"] DOM'da yok`);
    check(dom === pick.to, `kart yenilemeden sonra ${dom} sütununda (beklenen ${pick.to}, eski ${pick.from})`);
    const st = (await state(p)).cards.find((c) => c.id === pick.card.id);
    check(st && st.columnId === pick.to && st.title === 'Kalıcılık denemesi', `yenilenmiş durumda kart: ${show(st && { col: st.columnId, title: st.title })}`);
    return `localStorage derin eşit (${Object.keys(after).length} üst anahtar); kart ${pick.card.id} ${pick.to} sütununda`;
  });
}
