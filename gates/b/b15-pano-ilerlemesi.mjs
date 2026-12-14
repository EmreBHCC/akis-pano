// B15: pano ilerlemesi panoya girmeden görünür. Kenar çubuğundaki her pano bağlantısında ve genel bakışın pano
// satırında [data-metric="board-progress"] var, data-value bağımsız referansa eşit, metni "%N" ve görünür;
// kart Bitti'ye taşınınca ya da arşivlenince sayfa değiştirmeden güncellenir; 375 px'te taşma yok.
import * as R from '../ref/metrics-ref.mjs';
import { withBrowser, openApp, state, mustDispatch, check, steps, jq } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

const exp = (ws, id) => { const r = R.boardProgress(ws, id); return r.pct === null ? '' : String(r.pct); };

// sayfada: kenar çubuğu ve genel bakıştaki ilerleme öğeleri
const READ = `(()=>{
  const vis=(e)=>{ if(!e) return false; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width>0 && r.height>0 && cs.visibility!=='hidden' && cs.display!=='none'; };
  const one=(e)=>e?{ v:e.getAttribute('data-value'), t:e.textContent.trim(), vis:vis(e) }:null;
  const side={}; document.querySelectorAll('[data-role="sidebar"] [data-nav="board"][data-board-id]').forEach(a=>{ side[a.getAttribute('data-board-id')]=one(a.querySelector('[data-metric="board-progress"]')); });
  const over={}; document.querySelectorAll('[data-view="overview"] [data-role="board-row"][data-board-id]').forEach(r=>{ over[r.getAttribute('data-board-id')]=one(r.querySelector('[data-metric="board-progress"]')); });
  return { side, over, sw: document.documentElement.scrollWidth, vw: innerWidth }; })()`;

function compare(ws, got, { sideVisible = true } = {}) {
  const live = ws.boards.filter((x) => !x.archived);
  const bad = [];
  for (const b of ws.boards) {
    const e = exp(ws, b.id), s = got.side[b.id];
    if (!s) { bad.push(`kenar ${b.id}: öğe yok`); continue; }
    if (s.v !== e) bad.push(`kenar ${b.id}: gelen ${jq(s.v)} beklenen ${jq(e)}`);
    if (e !== '' && s.t !== '%' + e) bad.push(`kenar ${b.id}: metin ${jq(s.t)} beklenen "%${e}"`);
    if (sideVisible && e !== '' && !s.vis) bad.push(`kenar ${b.id}: görünmüyor`);
  }
  for (const b of live) {
    const e = exp(ws, b.id), o = got.over[b.id];
    if (!o) { bad.push(`genel ${b.id}: öğe yok`); continue; }
    if (o.v !== e) bad.push(`genel ${b.id}: gelen ${jq(o.v)} beklenen ${jq(e)}`);
    if (e !== '' && !o.t.includes('%' + e)) bad.push(`genel ${b.id}: metin ${jq(o.t)} "%${e}" içermiyor`);
    if (!o.vis) bad.push(`genel ${b.id}: görünmüyor`);
  }
  check(!bad.length, `${bad.length} fark: ${bad.slice(0, 4).join(' | ')}`);
}

const NAMES = ['açılışta referansa eşit', 'Bitti\'ye taşıyınca güncellenir', 'bitmiş kart arşivlenince değişmez', 'bitmemiş kart arşivlenince düşer', '375 px'];
export async function run() {
  const S = steps(NAMES);
  return withBrowser(async (b) => {
    const p = await openApp(b, { hash: '#/genel' });
    await p.waitSel('[data-view="overview"] [data-role="board-row"]', { timeout: 6000 });
    let ws = await state(p);
    await S.run(NAMES[0], async () => {
      check(ws.boards.some((x) => R.boardProgress(ws, x.id).pct !== null), 'örnek veride ilerlemesi olan pano yok (kapı kurulumu)');
      compare(ws, await p.eval(READ));
    });
    const bd = ws.boards.find((x) => !x.archived && ws.cards.some((c) => c.boardId === x.id && !c.archivedAt && R.columnType(x, c.columnId) !== 'done'));
    const doneCol = bd.columns.find((c) => c.type === 'done').id;
    const before = R.boardProgress(ws, bd.id);
    await S.run(NAMES[1], async () => {
      const card = ws.cards.find((c) => c.boardId === bd.id && !c.archivedAt && R.columnType(bd, c.columnId) !== 'done');
      await mustDispatch(p, { type: 'card/move', cardId: card.id, toColumnId: doneCol, force: true });
      await sleep(150);
      ws = await state(p);
      const after = R.boardProgress(ws, bd.id);
      check(after.done === before.done + 1, `referans bitmiş sayısı ${before.done} → ${after.done}, beklenen +1 (kapı kurulumu)`);
      compare(ws, await p.eval(READ));
    });
    await S.run(NAMES[2], async () => {
      const card = ws.cards.find((c) => c.boardId === bd.id && !c.archivedAt && R.columnType(bd, c.columnId) === 'done');
      const v0 = exp(ws, bd.id);
      await mustDispatch(p, { type: 'card/archive', cardId: card.id });
      await sleep(150);
      ws = await state(p);
      check(exp(ws, bd.id) === v0, `referans değişti (${v0} → ${exp(ws, bd.id)}): bitmiş kartın arşivi ilerlemeyi düşürmemeli`);
      compare(ws, await p.eval(READ));
    });
    await S.run(NAMES[3], async () => {
      const card = ws.cards.find((c) => c.boardId === bd.id && !c.archivedAt && R.columnType(bd, c.columnId) !== 'done');
      const t0 = R.boardProgress(ws, bd.id).total;
      await mustDispatch(p, { type: 'card/archive', cardId: card.id });
      await sleep(150);
      ws = await state(p);
      check(R.boardProgress(ws, bd.id).total === t0 - 1, 'referans toplamı 1 düşmedi (kapı kurulumu)');
      compare(ws, await p.eval(READ));
    });
    await S.run(NAMES[4], async () => {
      const q = await openApp(b, { hash: '#/genel', width: 375, height: 740, mobile: true });
      await q.waitSel('[data-view="overview"] [data-role="board-row"]', { timeout: 6000 });
      const g = await q.eval(READ);
      check(g.sw <= 375, `yatay taşma: scrollWidth ${g.sw}`);
      compare(await state(q), g, { sideVisible: false });
      await q.close();
    });
    return `kenar + genel bakış referansa eşit; ${bd.id}: %${before.pct} → taşıma/arşiv sonrası güncel`;
  });
}
