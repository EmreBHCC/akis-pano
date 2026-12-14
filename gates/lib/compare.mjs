// C kapılarının ortak karşılaştırıcısı: ekrandan okunan sayılar ile bağımsız referansın (gates/ref) ham localStorage'dan bulduğu değerler.
// Her şey düz bir "anahtar -> değer" haritasına indirgenir; diff() tek yerde. Kanarya (C4) aynı haritaları +1 bozar.
import { raw, gotoHash, boardUrl, state } from './app.mjs';
import { sleep } from './chrome.mjs';

const num = (v) => (v === '' || v === null || v === undefined ? '' : Number(v));
const fmt = (v) => (v === null || v === undefined ? '' : v);

/** ---- beklenen değerler (referanstan) ---- */
export function expectedOverview(R, ws, now) {
  const m = new Map();
  m.set('overview/personal-wip.value', R.personalWip(ws));
  m.set('overview/personal-wip.limit', ws.settings.personalWipLimit);
  for (const b of ws.boards.filter((x) => !x.archived)) {
    const cards = ws.cards.filter((c) => c.boardId === b.id && !c.archivedAt);
    const wipCards = cards.filter((c) => R.isWip(c, b));
    const ages = wipCards.map((c) => R.ageDays(c, b, now)).filter((a) => a !== null);
    const wk = R.isoWeekKey(now);
    m.set(`overview/${b.id}/board-wip`, R.boardWip(ws, b.id));
    m.set(`overview/${b.id}/board-blocked`, cards.filter((c) => c.blocked).length);
    m.set(`overview/${b.id}/board-oldest`, ages.length ? Math.max(...ages) : '');
    const pr = R.boardProgress(ws, b.id);
    m.set(`overview/${b.id}/board-progress`, pr.pct === null ? '' : pr.pct);
    m.set(`overview/${b.id}/board-done-week`, ws.cards.filter((c) => c.boardId === b.id).filter((c) => { const d = R.doneAt(c, b); return d !== null && R.isoWeekKey(d) === wk; }).length);
  }
  const wsum = R.weekSummary(ws, now, R.isoWeekKey(now));
  m.set('overview/week-done', wsum.done.length);
  m.set('overview/week-started', wsum.started.length);
  return m;
}

export function expectedMetrics(R, ws, boardId, now) {
  const m = new Map();
  const st = R.cycleStats(ws, boardId, now, 90);
  m.set(`metrics/${boardId}/cycle-n`, st.n);
  m.set(`metrics/${boardId}/cycle-p50`, fmt(st.p50));
  m.set(`metrics/${boardId}/cycle-p85`, fmt(st.p85));
  m.set(`metrics/${boardId}/cycle-p95`, fmt(st.p95));
  R.throughputByWeek(ws, boardId, now, 12).forEach((w, i) => { m.set(`metrics/${boardId}/throughput[${i}].week`, w.weekKey); m.set(`metrics/${boardId}/throughput[${i}].value`, w.count); });
  const fe = R.flowEfficiency(ws, boardId, now, 90);
  m.set(`metrics/${boardId}/flow-efficiency`, fe.ratio === null ? '' : fe.ratio.toFixed(2));
  const f = R.whenDone(R.dailyThroughput(ws, boardId, now, 30), 10);
  m.set(`metrics/${boardId}/forecast-n`, 10);
  m.set(`metrics/${boardId}/forecast-p85`, f === null ? '' : f.p85);
  return m;
}

export function expectedBadges(R, ws, boardId, now) {
  const m = new Map();
  const b = ws.boards.find((x) => x.id === boardId);
  const stats = R.cycleStats(ws, boardId, now, 90);
  for (const c of ws.cards.filter((k) => k.boardId === boardId && !k.archivedAt)) {
    const age = R.isWip(c, b) ? R.ageDays(c, b, now) : null;
    m.set(`badge/${c.id}.age`, age === null ? '' : age);
    m.set(`badge/${c.id}.level`, age === null ? '' : R.ageLevel(age, stats));
    const risk = c.due ? R.dueRisk(c, b, now, stats) : null;
    m.set(`badge/${c.id}.risk`, risk === null ? '' : risk);
  }
  return m;
}

/** ---- ekrandan okuma ---- */
export async function readOverview(p) {
  const r = await p.eval(`(()=>{
    const g=(e,a)=>e?e.getAttribute(a):null; const o={};
    const pw=document.querySelector('[data-view="overview"] [data-metric="personal-wip"]');
    o.personal={value:g(pw,'data-value'), limit:g(pw,'data-limit')};
    o.rows={}; document.querySelectorAll('[data-view="overview"] [data-role="board-row"]').forEach(row=>{ const id=row.getAttribute('data-board-id'); const x={};
      ['board-wip','board-blocked','board-oldest','board-done-week','board-progress'].forEach(k=>{ x[k]=g(row.querySelector('[data-metric="'+k+'"]'),'data-value'); }); o.rows[id]=x; });
    o.weekDone=g(document.querySelector('[data-role="week-review"] [data-metric="week-done"]'),'data-value');
    o.weekStarted=g(document.querySelector('[data-role="week-review"] [data-metric="week-started"]'),'data-value');
    o.allMetrics=[...document.querySelectorAll('[data-view="overview"] [data-metric]')].map(e=>e.getAttribute('data-metric'));
    return o; })()`);
  const m = new Map();
  m.set('overview/personal-wip.value', r.personal.value === null ? 'YOK' : num(r.personal.value));
  m.set('overview/personal-wip.limit', r.personal.limit === null ? 'YOK' : num(r.personal.limit));
  for (const [id, x] of Object.entries(r.rows)) for (const [k, v] of Object.entries(x)) m.set(`overview/${id}/${k}`, v === null ? 'YOK' : num(v));
  m.set('overview/week-done', r.weekDone === null ? 'YOK' : num(r.weekDone));
  m.set('overview/week-started', r.weekStarted === null ? 'YOK' : num(r.weekStarted));
  return m;
}

export async function readMetrics(p, boardId) {
  const r = await p.eval(`(()=>{
    const root=document.querySelector('[data-view="metrics"][data-board-id=${JSON.stringify(boardId)}]'); if(!root) return null;
    const v=(k)=>{const e=root.querySelector('[data-metric="'+k+'"]'); return e? e.getAttribute('data-value') : null;};
    const o={}; ['cycle-n','cycle-p50','cycle-p85','cycle-p95','flow-efficiency','forecast-p85'].forEach(k=>o[k]=v(k));
    o.bars=[...root.querySelectorAll('[data-metric="throughput-week"]')].map(e=>({week:e.getAttribute('data-week'), value:e.getAttribute('data-value')}));
    const fn=root.querySelector('input[data-role="forecast-n"]'); o.forecastN=fn?fn.value:null; return o; })()`);
  if (!r) return null;
  const m = new Map();
  const b = `metrics/${boardId}/`;
  for (const k of ['cycle-n', 'cycle-p50', 'cycle-p85', 'cycle-p95', 'forecast-p85']) m.set(b + k, r[k] === null ? 'YOK' : num(r[k]));
  m.set(b + 'flow-efficiency', r['flow-efficiency'] === null ? 'YOK' : r['flow-efficiency']);
  m.set(b + 'forecast-n', r.forecastN === null ? 'YOK' : num(r.forecastN));
  r.bars.forEach((x, i) => { m.set(`${b}throughput[${i}].week`, (String(x.week).match(/\d{4}-W\d{2}/) || [x.week])[0]); m.set(`${b}throughput[${i}].value`, num(x.value)); });
  for (let i = r.bars.length; i < 12; i++) { m.set(`${b}throughput[${i}].week`, 'YOK'); m.set(`${b}throughput[${i}].value`, 'YOK'); }
  return m;
}

export async function readBadges(p, boardId) {
  const rows = await p.eval(`(()=>{ const o=[]; document.querySelectorAll('[data-view="board"] [data-card-id]').forEach(c=>{ const a=c.querySelector('[data-role="age"]'); const d=c.querySelector('[data-role="due"]');
    o.push({id:c.getAttribute('data-card-id'), age:a?a.getAttribute('data-value'):'', level:a?a.getAttribute('data-level'):'', risk:d?d.getAttribute('data-risk'):''}); }); return o; })()`);
  const m = new Map();
  for (const r of rows) { m.set(`badge/${r.id}.age`, num(r.age)); m.set(`badge/${r.id}.level`, r.level || ''); m.set(`badge/${r.id}.risk`, r.risk || ''); }
  return m;
}

/** ---- karşılaştırma ---- */
export function diff(expected, got, label = '') {
  const out = [];
  for (const [k, e] of expected) {
    const g = got.has(k) ? got.get(k) : 'YOK';
    if (String(e) !== String(g)) out.push({ key: k, expected: e, got: g });
  }
  return out;
}
export const fmtDiff = (d, max = 4) => d.slice(0, max).map((x) => `${x.key}: beklenen ${JSON.stringify(x.expected)} / gelen ${JSON.stringify(x.got)}`).join(' | ') + (d.length > max ? ` (+${d.length - max})` : '');

/** kanarya: haritanın bir değerini bozar */
export function perturb(v) { return typeof v === 'number' ? v + 1 : v === '' ? 1 : `${v}!`; }

/** ham localStorage'ı okuyup referansı kurar */
export async function rawWorkspace(p) { await sleep(300); const w = await raw(p); if (!w) throw new Error("localStorage['akis-pano:v1'] boş"); return w; }
export async function openBoard(p, id, tab = '') {
  await gotoHash(p, boardUrl(id, tab), tab === 'olcumler' ? `[data-view="metrics"][data-board-id="${id}"]` : `[data-view="board"][data-board-id="${id}"]`);
  await sleep(250);
}
export { state };
