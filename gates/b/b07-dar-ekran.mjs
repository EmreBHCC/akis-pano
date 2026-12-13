// B7: 375x740: scrollWidth <= 375; pano kaydırma alanı yatay kayar; kenar çubuğu gizli, menü düğmesi görünür; detay paneli genişliğe sığar.
import { withBrowser, openApp, state, gotoHash, boardUrl, check } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

const VISIBLE = (sel) => `(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return {exists:false}; const cs=getComputedStyle(e); const r=e.getBoundingClientRect();
  const inView = r.width>0 && r.height>0 && r.right>0 && r.left<window.innerWidth && r.bottom>0 && r.top<window.innerHeight;
  return {exists:true, visible: cs.display!=='none' && cs.visibility!=='hidden' && inView, l:Math.round(r.left), r:Math.round(r.right), w:Math.round(r.width)};})()`;

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b, { width: 375, height: 740, mobile: true });
    await sleep(300);
    const ws = await state(p);
    const first = ws.boards.find((x) => !x.archived);
    const sw = async () => p.eval(`({sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: window.innerWidth})`);
    let m = await sw();
    check(m.iw === 375, `görünüm alanı ${m.iw} (375 bekleniyordu)`);
    check(m.sw <= 375, `genel bakış scrollWidth ${m.sw} > 375`);
    const sb = await p.eval(VISIBLE('[data-role="sidebar"]'));
    check(sb.exists && !sb.visible, `kenar çubuğu dar ekranda gizli olmalı: ${JSON.stringify(sb)}`);
    const menu = await p.eval(VISIBLE('[data-action="menu"]'));
    check(menu.exists && menu.visible, `menü düğmesi görünür olmalı: ${JSON.stringify(menu)}`);
    await gotoHash(p, boardUrl(first.id), '[data-view="board"] [data-role="board-scroll"]');
    await sleep(300);
    m = await sw();
    check(m.sw <= 375, `pano ekranı scrollWidth ${m.sw} > 375`);
    const sc = await p.eval(`(()=>{const e=document.querySelector('[data-role="board-scroll"]'); const before=e.scrollLeft; e.scrollLeft=120; return {sw:e.scrollWidth, cw:e.clientWidth, before, after:e.scrollLeft};})()`);
    check(sc.sw > sc.cw, `pano kaydırma alanı taşmıyor (scrollWidth ${sc.sw} <= clientWidth ${sc.cw})`);
    check(sc.after > sc.before, `pano kaydırma alanı yatay kaymadı (scrollLeft ${sc.before} → ${sc.after})`);
    m = await sw();
    check(m.sw <= 375, `kaydırma sonrası sayfa scrollWidth ${m.sw} > 375`);
    // detay paneli
    const cardId = ws.cards.find((c) => c.boardId === first.id && !c.archivedAt).id;
    await p.eval(`document.querySelector('[data-role="board-scroll"]').scrollLeft=0`);
    await p.focus(`[data-card-id="${cardId}"]`).catch(() => {});
    await p.key('Enter');
    await p.waitSel('[data-role="drawer"][data-open="true"]', { timeout: 4000, what: 'açık detay paneli' });
    await sleep(400);
    const dr = await p.eval(VISIBLE('[data-role="drawer"]'));
    check(dr.visible && dr.l >= -1 && dr.r <= 376 && dr.w <= 375, `detay paneli 375'e sığmıyor: sol ${dr.l}, sağ ${dr.r}, genişlik ${dr.w}`);
    m = await sw();
    check(m.sw <= 375, `panel açıkken scrollWidth ${m.sw} > 375`);
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return `scrollWidth ${m.sw}; board-scroll ${sc.sw}/${sc.cw} kaydı; kenar çubuğu gizli; menü görünür; panel ${dr.w} px`;
  });
}
