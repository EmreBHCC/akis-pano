// B5: klavye: Shift+ArrowRight taşır, Ctrl+Z geri getirir, n kart girişine, / aramaya odaklar, Escape paneli kapatır.
import { withBrowser, openApp, state, mustDispatch, gotoHash, boardUrl, check, colIdByName, steps } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

const NAMES = ['Shift+ArrowRight taşır', 'Ctrl+Z geri getirir', 'n kart girişine odaklar', '/ aramaya odaklar', 'Enter paneli açar', 'Escape paneli kapatır'];
export async function run() {
  const S = steps(NAMES);
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const boardId = (await mustDispatch(p, { type: 'board/add', name: 'Klavye denemesi', template: 'kisisel', color: 'blue' })).id;
    const bd = (await state(p)).boards.find((x) => x.id === boardId);
    const back = bd.columns[0].id, ready = colIdByName(bd, 'Sıradaki');
    const id = (await mustDispatch(p, { type: 'card/add', boardId, columnId: back, title: 'Klavye kartı' })).id;
    await gotoHash(p, boardUrl(boardId), `[data-view="board"][data-board-id="${boardId}"] [data-card-id="${id}"]`);
    const colOf = async () => (await state(p)).cards.find((c) => c.id === id).columnId;
    const active = () => p.eval(`(()=>{const a=document.activeElement; return a? {tag:a.tagName, role:a.getAttribute('data-role'), col:a.getAttribute('data-column-id'), card:a.getAttribute('data-card-id')}:null;})()`);
    const blur = () => p.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
    await S.run(NAMES[0], async () => {
      await p.focus(`[data-card-id="${id}"]`);
      await p.key('ArrowRight', { shift: true });
      await sleep(200);
      const c = await colOf();
      check(c === ready, `kart ${c} sütununda (beklenen Sıradaki ${ready})`);
    });
    await S.run(NAMES[1], async () => {
      await blur();
      await p.key('z', { ctrl: true });
      await sleep(200);
      const c = await colOf();
      check(c === back, `Ctrl+Z sonrası kart ${c} sütununda (beklenen ${back})`);
    });
    await S.run(NAMES[2], async () => {
      await blur();
      await p.key('n');
      await sleep(150);
      const a = await active();
      check(a && a.role === 'new-card-input' && a.col === bd.columns[0].id, `n sonrası odak: ${JSON.stringify(a)} (ilk sütunun new-card-input'u bekleniyordu)`);
      await p.key('Escape');
      await sleep(100);
    });
    await S.run(NAMES[3], async () => {
      await blur();
      await p.key('/');
      await sleep(150);
      const a = await active();
      check(a && a.role === 'search', `/ sonrası odak: ${JSON.stringify(a)} (search bekleniyordu)`);
      await p.key('Escape');
      await sleep(100);
    });
    await S.run(NAMES[4], async () => {
      await blur();
      await p.focus(`[data-card-id="${id}"]`);
      await p.key('Enter');
      await p.waitSel('[data-role="drawer"][data-open="true"]', { timeout: 3000, what: 'açık detay paneli' });
    });
    await S.run(NAMES[5], async () => {
      await blur();
      await p.key('Escape');
      await p.waitSel('[data-role="drawer"][data-open="false"]', { timeout: 3000, what: 'kapalı detay paneli' }).catch(async () => { if (await p.exists('[data-role="drawer"][data-open="true"]')) throw new Error('Escape sonrası panel açık kaldı'); });
    });
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return '6/6 adım geçti';
  });
}
