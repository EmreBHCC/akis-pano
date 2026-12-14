// B14: renk seçici. "Yeni pano" ve "Pano ayarları" pencerelerinde her renk düğmesi kendi pano rengiyle çizilir:
// 8 düğme, 8 ayrı renk, her biri --board-<renk> belirtecinin hesaplanmış değerine eşit; açık ve koyu temada.
import { withBrowser, openApp, state, gotoHash, boardUrl, check, steps } from '../lib/app.mjs';

// sayfada çalışır: pencere içindeki renk düğmeleri ve beklenen belirteç renkleri
const READ = (kind) => `(()=>{
  const dlg=document.querySelector('[data-role="dialog"][data-kind="${kind}"]'); if(!dlg) return null;
  const probe=document.createElement('span'); dlg.appendChild(probe);
  const want=(c)=>{ probe.style.background='var(--board-'+c+')'; return getComputedStyle(probe).backgroundColor; };
  const out=[...dlg.querySelectorAll('[data-color]')].map(s=>{ const r=s.getBoundingClientRect(); return { c:s.getAttribute('data-color'), got:getComputedStyle(s).backgroundColor, want:want(s.getAttribute('data-color')), w:Math.round(r.width), h:Math.round(r.height) }; });
  probe.remove(); return out; })()`;

function judge(list, where) {
  check(Array.isArray(list), `${where}: pencere yok`);
  check(list.length === 8, `${where}: ${list.length} renk düğmesi, beklenen 8`);
  const wrong = list.filter((s) => s.got !== s.want);
  check(!wrong.length, `${where}: ${wrong.length}/8 düğme kendi renginde değil: ${wrong.slice(0, 3).map((s) => `${s.c} gelen ${s.got} beklenen ${s.want}`).join(' | ')}`);
  const distinct = new Set(list.map((s) => s.got)).size;
  check(distinct === 8, `${where}: ${distinct} ayrı renk, beklenen 8`);
  const tiny = list.filter((s) => s.w < 20 || s.h < 20);
  check(!tiny.length, `${where}: ${tiny.length} düğme 20 px'ten küçük`);
}

const NAMES = ['yeni pano (açık)', 'yeni pano (koyu)', 'pano ayarları (açık)', 'pano ayarları (koyu)'];
export async function run() {
  const S = steps(NAMES);
  return withBrowser(async (b) => {
    for (const scheme of ['light', 'dark']) {
      await S.run(`yeni pano (${scheme === 'light' ? 'açık' : 'koyu'})`, async () => {
        const p = await openApp(b, { scheme });
        await p.click('[data-action="new-board"]');
        await p.waitSel('[data-role="dialog"][data-kind="new-board"]', { timeout: 5000 });
        judge(await p.eval(READ('new-board')), `yeni pano ${scheme}`);
        await p.close();
      });
    }
    for (const scheme of ['light', 'dark']) {
      await S.run(`pano ayarları (${scheme === 'light' ? 'açık' : 'koyu'})`, async () => {
        const p = await openApp(b, { scheme });
        const ws = await state(p);
        const bd = ws.boards.find((x) => !x.archived);
        await gotoHash(p, boardUrl(bd.id), `[data-view="board"][data-board-id="${bd.id}"] [data-action="board-settings"]`);
        await p.click('[data-action="board-settings"]');
        await p.waitSel('[data-role="dialog"][data-kind="board-settings"]', { timeout: 5000 });
        judge(await p.eval(READ('board-settings')), `pano ayarları ${scheme}`);
        await p.close();
      });
    }
    return '2 pencere × 2 tema: 8 düğme, 8 ayrı renk, her biri kendi belirtecinde';
  });
}
