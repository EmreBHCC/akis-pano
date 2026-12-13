// B12: sürükleme sırasında (basılı + hareket) kaynak sütunun ve kaydırma alanının kutusu 1 px'ten fazla oynamaz.
import { withBrowser, openApp, state, gotoHash, boardUrl, check } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

const BOXES = (colId) => `(()=>{
  const r=(e)=>{ if(!e) return null; const b=e.getBoundingClientRect(); return [b.x,b.y,b.width,b.height]; };
  const o={ scroll: r(document.querySelector('[data-role="board-scroll"]')) };
  document.querySelectorAll('[data-role="column-head"]').forEach(h=>{ o['head:'+h.getAttribute('data-column-id')]=r(h); });
  document.querySelectorAll('[data-dropzone]').forEach(z=>{ o['zone:'+z.getAttribute('data-column-id')+':'+z.getAttribute('data-lane')]=r(z); });
  const src=document.querySelector('[data-dropzone][data-column-id="${colId}"][data-lane="standard"]'); const col=src&&src.closest('[data-column-id]:not([data-dropzone])'); if(col) o['col:${colId}']=r(col);
  return o; })()`;

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const ws = await state(p);
    let pick = null;
    for (const bd of ws.boards.filter((x) => !x.archived)) {
      for (const c of ws.cards.filter((k) => k.boardId === bd.id && !k.archivedAt)) {
        const i = bd.columns.findIndex((x) => x.id === c.columnId);
        if (i >= 0 && i < bd.columns.length - 1 && bd.columns[i + 1].type !== 'done') { pick = { bd, c, from: c.columnId, to: bd.columns[i + 1].id }; break; }
      }
      if (pick) break;
    }
    check(pick, 'sürüklenecek kart bulunamadı');
    await gotoHash(p, boardUrl(pick.bd.id), `[data-view="board"][data-board-id="${pick.bd.id}"] [data-card-id="${pick.c.id}"]`);
    await sleep(300);
    const base = await p.eval(BOXES(pick.from));
    const start = await p.rect(`[data-card-id="${pick.c.id}"]`);
    const target = await p.rect(`[data-dropzone][data-column-id="${pick.to}"][data-lane="standard"]`);
    const keys = Object.keys(base);
    let worst = 0, worstKey = '';
    const sample = async () => {
      const now = await p.eval(BOXES(pick.from));
      for (const k of keys) {
        if (!base[k] || !now[k]) continue;
        for (let i = 0; i < 4; i++) { const d = Math.abs(base[k][i] - now[k][i]); if (d > worst) { worst = d; worstKey = `${k}[${'xywh'[i]}]`; } }
      }
    };
    await p.dragStart(start.cx, start.cy);
    await p.dragMove(start.cx + 6, start.cy + 6, 3);
    await sample();
    const midX = (start.cx + target.cx) / 2, midY = (start.cy + target.cy) / 2;
    await p.dragMove(midX, midY, 8); await sample();
    await sleep(120); await sample();
    await p.dragMove(target.cx, target.cy, 8); await sample();
    await sleep(250); await sample();
    await p.dragEnd();
    await sleep(300);
    const after = (await state(p)).cards.find((c) => c.id === pick.c.id);
    if (await p.exists('[data-role="dialog"][data-kind="wip-strict"]')) { await p.click('[data-action="force"]'); await sleep(200); }
    const moved = (await state(p)).cards.find((c) => c.id === pick.c.id).columnId === pick.to || after.columnId === pick.to;
    check(moved, `ölçüm geçerli değil: kart sürüklenip ${pick.to} sütununa bırakılamadı (sütun ${after.columnId})`);
    check(worst <= 1, `sürükleme sırasında en büyük kayma ${worst.toFixed(1)} px (${worstKey}); sınır 1 px`);
    return `${keys.length} kutu izlendi; en büyük kayma ${worst.toFixed(2)} px; kart ${pick.from} → ${pick.to} taşındı`;
  });
}
