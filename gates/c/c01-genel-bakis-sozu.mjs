// C1: genel bakıştaki her data-metric değeri, bağımsız referansın ham localStorage'dan bulduğu değere eşit.
import * as R from '../ref/metrics-ref.mjs';
import { withBrowser, openApp, check } from '../lib/app.mjs';
import { NOW } from '../lib/time.mjs';
import { expectedOverview, readOverview, rawWorkspace, diff, fmtDiff } from '../lib/compare.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b, { hash: '#/genel' });
    await p.waitSel('[data-view="overview"]', { timeout: 6000 });
    const ws = await rawWorkspace(p);
    const exp = expectedOverview(R, ws, NOW);
    const got = await readOverview(p);
    const d = diff(exp, got);
    check(d.length === 0, `${d.length}/${exp.size} metrik farklı: ${fmtDiff(d)}`);
    return `${exp.size} metrik referansa eşit (kişisel WIP ${exp.get('overview/personal-wip.value')})`;
  });
}
