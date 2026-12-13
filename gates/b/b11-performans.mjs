// B11: 400 kartlı panonun açılışı (rota değişiminden kartlar DOM'da olana dek) < 1000 ms.
import { withBrowser, openApp, bigWorkspace, KEY, check } from '../lib/app.mjs';
import { t } from '../lib/time.mjs';

const N = 400;
export async function run() {
  const ws = bigWorkspace(t(12, 14, 12, 0), N);
  const text = JSON.stringify(ws);
  const times = [];
  for (let k = 0; k < 3; k++) {
    await withBrowser(async (b) => {
      const p = await openApp(b, { storage: { [KEY]: text } });
      await p.waitSel('[data-view="overview"]', { timeout: 8000 });
      const r = await p.eval(`new Promise((resolve) => {
        const t0 = performance.now();
        const want = ${N};
        const tick = () => {
          const n = document.querySelectorAll('[data-view="board"] [data-card-id]').length;
          if (n >= want) return resolve({ ms: performance.now() - t0, n });
          if (performance.now() - t0 > 8000) return resolve({ ms: performance.now() - t0, n, timeout: true });
          requestAnimationFrame(tick);
        };
        location.hash = '#/pano/b_big';
        requestAnimationFrame(tick);
      })`);
      check(!r.timeout, `8 sn içinde ${N} kart DOM'da çıkmadı (görünen ${r.n})`);
      times.push(r.ms);
    });
  }
  const best = Math.min(...times);
  check(best < 1000, `en iyi ölçüm ${best.toFixed(0)} ms >= 1000 ms (üç ölçüm: ${times.map((x) => x.toFixed(0)).join(', ')})`);
  return `${N} kart; en iyi ${best.toFixed(0)} ms (ölçümler ${times.map((x) => x.toFixed(0)).join(', ')})`;
}
