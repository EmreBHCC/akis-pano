// B10: iki sekme: A'daki değişiklikten sonra B'de external-change görünür ve B'nin durumu A'ya eşitlenir.
import { withBrowser, openApp, state, raw, mustDispatch, check, INDEX, NOW_QUERY } from '../lib/app.mjs';
import { deepDiff, show } from '../lib/assert.mjs';
import { sleep } from '../lib/chrome.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const A = await openApp(b);
    await sleep(400);
    await raw(A);
    const B = await b.newPage();
    await B.open(INDEX, NOW_QUERY);
    await B.waitSel('[data-role="sidebar"]', { timeout: 8000 });
    await sleep(300);
    await A.bringToFront();
    const s0 = await state(A);
    const r = await mustDispatch(A, { type: 'board/add', name: 'İkinci sekme', template: 'bos', color: 'blue' });
    await raw(A);
    const sA = await state(A);
    check(sA.boards.length === s0.boards.length + 1, 'A sekmesinde değişiklik uygulanamadı');
    await B.waitSel('[data-role="external-change"]', { timeout: 8000, what: 'B sekmesinde [data-role="external-change"]' });
    await B.waitFor(`Akis.__test.store.getState().boards.some(b=>b.id===${JSON.stringify(r.id)})`, { timeout: 5000, what: 'B sekmesi durumunda yeni pano' });
    const sB = await state(B);
    const d = deepDiff(sB, sA);
    check(!d, `B'nin durumu A'ya eşit değil: ${d && d.path}: B ${show(d && d.a)} / A ${show(d && d.b)}`);
    const uncaught = [...A.errors, ...B.errors].filter((e) => e.startsWith('yakalanmamış'));
    check(uncaught.length === 0, `yakalanmamış istisna: ${uncaught[0]}`);
    return `A ${s0.boards.length}→${sA.boards.length} pano; B external-change gösterdi ve durumu eşitledi`;
  });
}
