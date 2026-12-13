// B13: detay paneli: başlık düzenleme, alt görev ekleme, sınıfı acil yapma -> acil kulvarı belirir; geçmiş li sayısı = history uzunluğu.
import { withBrowser, openApp, state, mustDispatch, gotoHash, boardUrl, check, steps } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

const NAMES = ['paneli aç', 'başlığı düzenle', 'alt görev ekle', 'sınıfı acil yap', 'geçmiş li sayısı', 'taşıma sonrası geçmiş'];
export async function run() {
  const S = steps(NAMES);
  return withBrowser(async (b) => {
    const p = await openApp(b);
    // acil kartı olmayan bir pano seç (yoksa acil kartları standarda çevir)
    let ws = await state(p);
    let bd = ws.boards.find((x) => !x.archived && !ws.cards.some((c) => c.boardId === x.id && !c.archivedAt && c.cls === 'expedite'));
    if (!bd) {
      bd = ws.boards.find((x) => !x.archived);
      for (const c of ws.cards.filter((k) => k.boardId === bd.id && !k.archivedAt && k.cls === 'expedite')) await mustDispatch(p, { type: 'card/update', cardId: c.id, patch: { cls: 'standard' } });
      ws = await state(p);
    }
    const card = ws.cards.find((c) => c.boardId === bd.id && !c.archivedAt && bd.columns.find((x) => x.id === c.columnId).type !== 'done');
    await gotoHash(p, boardUrl(bd.id), `[data-view="board"][data-board-id="${bd.id}"] [data-card-id="${card.id}"]`);
    check(!(await p.exists('[data-lane="expedite"]')), 'acil kart yokken acil kulvarı görünüyor (kapı kurulumu)');
    const cur = async () => (await state(p)).cards.find((c) => c.id === card.id);
    await S.run(NAMES[0], async () => {
      await p.click(`[data-card-id="${card.id}"] [data-role="card-title"]`);
      await p.waitSel('[data-role="drawer"][data-open="true"]', { timeout: 4000, what: 'açık detay paneli' });
    });
    await S.run(NAMES[1], async () => {
      await p.focus('[data-role="drawer-title"]');
      await p.eval(`(()=>{const e=document.querySelector('[data-role="drawer-title"]'); if(e.select) e.select(); else document.execCommand('selectAll');})()`);
      await p.type('Yeni başlık');
      await p.key('Enter');
      await sleep(250);
      const c = await cur();
      check(c.title === 'Yeni başlık', `durumdaki başlık "${c.title}" ("Yeni başlık" bekleniyordu)`);
    });
    await S.run(NAMES[2], async () => {
      const n0 = (await cur()).checklist.length;
      await p.focus('[data-role="checklist-input"]');
      await p.type('Alt görev A');
      await p.key('Enter');
      await sleep(250);
      const c = await cur();
      check(c.checklist.length === n0 + 1 && c.checklist[c.checklist.length - 1].text === 'Alt görev A', `alt görevler: ${JSON.stringify(c.checklist.map((x) => x.text))}`);
      const v = await p.eval(`document.querySelector('[data-role="checklist-input"]').value`);
      check(v === '', `alt görev girişi boşalmadı ("${v}")`);
    });
    await S.run(NAMES[3], async () => {
      await p.eval(`(()=>{const s=document.querySelector('[data-role="cls-select"]'); s.value='expedite'; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      await sleep(250);
      const c = await cur();
      check(c.cls === 'expedite', `durumdaki sınıf "${c.cls}"`);
      await p.waitSel('[data-lane="expedite"]', { timeout: 3000, what: '[data-lane="expedite"] acil kulvarı' });
    });
    await S.run(NAMES[4], async () => {
      const c = await cur();
      const li = await p.count('[data-role="drawer"] [data-role="history"] > li');
      check(li === c.history.length, `geçmiş li sayısı ${li} / history uzunluğu ${c.history.length}`);
    });
    await S.run(NAMES[5], async () => {
      const c = await cur();
      const i = bd.columns.findIndex((x) => x.id === c.columnId);
      const to = bd.columns[i + 1] ? bd.columns[i + 1].id : bd.columns[i - 1].id;
      await mustDispatch(p, { type: 'card/move', cardId: card.id, toColumnId: to, force: true });
      await sleep(300);
      const c2 = await cur();
      const li = await p.count('[data-role="drawer"] [data-role="history"] > li');
      check(c2.history.length === c.history.length + 1 && li === c2.history.length, `taşıma sonrası li ${li} / history ${c2.history.length}`);
    });
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return `6/6 adım geçti; kart ${card.id}`;
  });
}
