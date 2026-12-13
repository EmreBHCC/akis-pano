// B2: kullanıcı cümlesi, gerçek fare olaylarıyla: yeni pano (Kişisel), "Kapı kartı", Yapılıyor'a sürükle, genel bakışta kişisel WIP +1,
// Bitti'ye sürükle, ölçümlerde bu haftanın verimi +1.
import { withBrowser, openApp, state, steps, check, jq, gotoHash } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

const NAMES = ['pano aç', 'kart ekle', 'Yapılıyor\'a sürükle', 'genel bakış WIP +1', 'ölçüm sayacı oku', 'Bitti\'ye sürükle', 'ölçüm verimi +1'];

export async function run() {
  const S = steps(NAMES);
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const personal = async () => {
      await p.click('[data-nav="overview"]');
      await p.waitSel('[data-view="overview"] [data-metric="personal-wip"]', { timeout: 6000 });
      return Number(await p.eval(`document.querySelector('[data-metric="personal-wip"]').getAttribute('data-value')`));
    };
    const w0 = await personal();
    let boardId, cols;
    await S.run(NAMES[0], async () => {
      await p.click('[data-action="new-board"]');
      await p.waitSel('[data-role="dialog"][data-kind="new-board"]', { timeout: 5000 });
      await p.focus('[data-role="board-name"]');
      await p.eval(`document.querySelector('[data-role="board-name"]').select && document.querySelector('[data-role="board-name"]').select()`);
      await p.type('Kapı panosu');
      await p.click('[data-template="kisisel"]');
      await p.click('[data-action="confirm"]');
      await p.waitSel('[data-view="board"][data-board-id]', { timeout: 6000 });
      boardId = await p.eval(`document.querySelector('[data-view="board"]').getAttribute('data-board-id')`);
      const ws = await state(p);
      const bd = ws.boards.find((x) => x.id === boardId);
      check(bd && bd.name === 'Kapı panosu', `yeni pano durumda yok ya da adı yanlış (${bd && bd.name})`);
      cols = { back: bd.columns.find((c) => c.type === 'backlog').id, act: bd.columns.find((c) => c.name === 'Yapılıyor').id, done: bd.columns.find((c) => c.type === 'done').id };
    });
    let cardId;
    await S.run(NAMES[1], async () => {
      if (!(await p.exists(`[data-role="new-card-input"][data-column-id="${cols.back}"]`))) await p.click(`[data-action="add-card"][data-column-id="${cols.back}"]`);
      await p.waitSel(`[data-role="new-card-input"][data-column-id="${cols.back}"]`, { timeout: 4000 });
      await p.focus(`[data-role="new-card-input"][data-column-id="${cols.back}"]`);
      await p.type('Kapı kartı');
      await p.key('Enter');
      await p.waitFor(`[...document.querySelectorAll('[data-card-id]')].some(e=>e.textContent.includes('Kapı kartı'))`, { timeout: 4000, what: '"Kapı kartı" kartı' });
      const ws = await state(p);
      const c = ws.cards.find((x) => x.boardId === boardId && x.title === 'Kapı kartı');
      check(c && c.columnId === cols.back, `kart durumda yok ya da birikimde değil (${c && c.columnId})`);
      cardId = c.id;
    });
    await S.run(NAMES[2], async () => {
      await p.drag(`[data-card-id="${cardId}"]`, `[data-dropzone][data-column-id="${cols.act}"][data-lane="standard"]`);
      await p.waitFor(`document.querySelector('[data-card-id="${cardId}"]').getAttribute('data-column-id')==='${cols.act}'`, { timeout: 4000, what: 'kartın data-column-id\'sinin Yapılıyor olması' });
      const c = (await state(p)).cards.find((x) => x.id === cardId);
      check(c.columnId === cols.act && c.history.length === 2, `durumda kart Yapılıyor'da değil (sütun ${c.columnId}, geçmiş ${c.history.length})`);
    });
    await S.run(NAMES[3], async () => {
      const w1 = await personal();
      check(w1 === w0 + 1, `kişisel WIP ${w0} → ${w1} (+1 bekleniyordu)`);
    });
    let before;
    await S.run(NAMES[4], async () => {
      await gotoHash(p, `#/pano/${boardId}/olcumler`, `[data-view="metrics"][data-board-id="${boardId}"] [data-metric="throughput-week"]`);
      before = await p.eval(`(()=>{const a=[...document.querySelectorAll('[data-metric="throughput-week"]')]; return a.length? Number(a[a.length-1].getAttribute('data-value')) : null;})()`);
      check(before === 0, `Bitti'den önce bu haftanın verimi ${before} (0 bekleniyordu)`);
    });
    await S.run(NAMES[5], async () => {
      await gotoHash(p, `#/pano/${boardId}`, `[data-view="board"][data-board-id="${boardId}"] [data-card-id="${cardId}"]`);
      await p.drag(`[data-card-id="${cardId}"]`, `[data-dropzone][data-column-id="${cols.done}"][data-lane="standard"]`);
      await sleep(150);
      const c = (await state(p)).cards.find((x) => x.id === cardId);
      check(c.columnId === cols.done, `kart Bitti'ye gitmedi (sütun ${c.columnId})`);
    });
    await S.run(NAMES[6], async () => {
      await gotoHash(p, `#/pano/${boardId}/olcumler`, `[data-view="metrics"][data-board-id="${boardId}"] [data-metric="throughput-week"]`);
      const after = await p.eval(`(()=>{const a=[...document.querySelectorAll('[data-metric="throughput-week"]')]; return Number(a[a.length-1].getAttribute('data-value'));})()`);
      check(after === before + 1, `bu haftanın verimi ${before} → ${after} (+1 bekleniyordu)`);
    });
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return `7/7 adım geçti; kişisel WIP ${w0} → ${w0 + 1}; verim 0 → 1`;
  });
}
