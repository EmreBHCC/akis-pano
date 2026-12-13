// B6: açık ve koyu temada metin kontrastı >= 4,5; koyu --bg L* 8-14; tema düğmesi data-theme'i değiştirir.
import { withBrowser, openApp, mustDispatch, gotoHash, check, state, boardUrl } from '../lib/app.mjs';
import { sleep } from '../lib/chrome.mjs';

// sayfada çalışır: görünür metin yapraklarının kontrastı; en düşük 5 örneği döner
const MEASURE = `(()=>{
  const cv=document.createElement('canvas'); cv.width=cv.height=1; const cx=cv.getContext('2d',{willReadFrequently:true});
  const rgba=(s)=>{ cx.clearRect(0,0,1,1); cx.fillStyle='#000'; cx.fillStyle=s; cx.fillRect(0,0,1,1); const d=cx.getImageData(0,0,1,1).data; return [d[0],d[1],d[2],d[3]/255]; };
  const lin=(v)=>{v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4);};
  const lum=(c)=>0.2126*lin(c[0])+0.7152*lin(c[1])+0.0722*lin(c[2]);
  const over=(top,bot)=>{const a=top[3]; return [top[0]*a+bot[0]*(1-a), top[1]*a+bot[1]*(1-a), top[2]*a+bot[2]*(1-a), 1];};
  const bgOf=(el)=>{ const chain=[]; for(let e=el;e;e=e.parentElement){ const cs=getComputedStyle(e); if(cs.backgroundImage&&cs.backgroundImage!=='none') return null; const c=rgba(cs.backgroundColor); if(c[3]>0){chain.push(c); if(c[3]>=1) break;} }
    let base=[255,255,255,1]; if(!chain.length || chain[chain.length-1][3]<1){ const rb=rgba(getComputedStyle(document.documentElement).backgroundColor); base = rb[3]>0? [rb[0],rb[1],rb[2],1] : [255,255,255,1]; }
    for(let i=chain.length-1;i>=0;i--) base=over(chain[i],base); return base; };
  const out=[]; let n=0;
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const seen=new Set();
  while(walker.nextNode()){
    const tn=walker.currentNode; if(!tn.nodeValue.trim()) continue; const el=tn.parentElement; if(!el||seen.has(el)) continue; seen.add(el);
    if(el.closest('svg,script,style,[hidden],option')) continue;
    const cs=getComputedStyle(el); if(cs.visibility==='hidden'||cs.display==='none') continue;
    const r=el.getBoundingClientRect(); if(r.width<2||r.height<2) continue;
    let op=1; for(let e=el;e;e=e.parentElement){ op*=parseFloat(getComputedStyle(e).opacity); }
    const bg=bgOf(el); if(!bg) continue;
    let fg=rgba(cs.color); fg=[fg[0],fg[1],fg[2],fg[3]*op]; const f=over(fg,bg);
    const L1=lum(f), L2=lum(bg); const ratio=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
    n++; out.push({ratio, text:tn.nodeValue.trim().slice(0,24), tag:el.tagName.toLowerCase(), role:el.getAttribute('data-role')||el.closest('[data-role]')&&el.closest('[data-role]').getAttribute('data-role')||''});
  }
  out.sort((a,b)=>a.ratio-b.ratio);
  return {n, worst:out.slice(0,4)};
})()`;
const BG_L = `(()=>{ const v=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); if(!v) return null;
  const cv=document.createElement('canvas'); cv.width=cv.height=1; const cx=cv.getContext('2d',{willReadFrequently:true}); cx.fillStyle='#f0f'; cx.fillStyle=v; cx.fillRect(0,0,1,1); const d=cx.getImageData(0,0,1,1).data;
  const lin=(c)=>{c/=255; return c<=0.04045? c/12.92 : Math.pow((c+0.055)/1.055,2.4);}; const Y=0.2126*lin(d[0])+0.7152*lin(d[1])+0.0722*lin(d[2]);
  const L = Y<=216/24389? Y*24389/27 : 116*Math.cbrt(Y)-16; return {v, L}; })()`;

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const ws = await state(p);
    const first = ws.boards.find((x) => !x.archived);
    const views = [['#/genel', '[data-view="overview"]'], [boardUrl(first.id), '[data-view="board"]'], [boardUrl(first.id, 'olcumler'), '[data-view="metrics"]']];
    let lowest = Infinity, lowestDesc = '';
    let bgL = null;
    for (const theme of ['light', 'dark']) {
      await mustDispatch(p, { type: 'settings/update', patch: { theme } });
      await sleep(250);
      const dt = await p.eval(`document.documentElement.getAttribute('data-theme')`);
      check(dt === theme, `settings theme=${theme} iken html[data-theme]="${dt}"`);
      if (theme === 'dark') {
        bgL = await p.eval(BG_L);
        check(bgL, 'koyu temada --bg tanımsız');
        check(bgL.L >= 8 && bgL.L <= 14, `koyu --bg (${bgL.v}) L* = ${bgL.L.toFixed(1)} (8-14 bekleniyordu)`);
      }
      for (const [hash, sel] of views) {
        await gotoHash(p, hash, sel);
        await sleep(200);
        const m = await p.eval(MEASURE);
        check(m.n > 5, `${theme} ${hash}: ölçülen metin sayısı ${m.n}`);
        const w = m.worst[0];
        if (w.ratio < lowest) { lowest = w.ratio; lowestDesc = `${theme} ${hash} "${w.text}" <${w.tag}${w.role ? ' ' + w.role : ''}>`; }
        check(w.ratio >= 4.5, `kontrast ${w.ratio.toFixed(2)} < 4,5: ${theme} ${hash}: ${m.worst.map((x) => `"${x.text}" ${x.ratio.toFixed(2)}`).join('; ')}`);
      }
    }
    // tema düğmesi
    await mustDispatch(p, { type: 'settings/update', patch: { theme: 'light' } });
    await sleep(200);
    const a = await p.eval(`document.documentElement.getAttribute('data-theme')`);
    await p.click('[data-action="theme"]');
    await sleep(250);
    const c = await p.eval(`document.documentElement.getAttribute('data-theme')`);
    check(c && c !== a, `tema düğmesi data-theme'i değiştirmedi ("${a}" → "${c}")`);
    check(p.errors.length === 0, `konsol hatası/istisna: ${p.errors[0]}`);
    return `en düşük kontrast ${lowest.toFixed(2)} (${lowestDesc}); koyu --bg L*=${bgL.L.toFixed(1)}; düğme ${a} → ${c}`;
  });
}
