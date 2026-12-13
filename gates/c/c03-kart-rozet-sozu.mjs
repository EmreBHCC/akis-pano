// C3: her kartın yaş rozeti (data-value, data-level) ve tarih riski referansa eşit (WIP olmayan kartta yaş rozeti yok).
import * as R from '../ref/metrics-ref.mjs';
import { withBrowser, openApp, check } from '../lib/app.mjs';
import { NOW } from '../lib/time.mjs';
import { expectedBadges, readBadges, rawWorkspace, openBoard, diff, fmtDiff } from '../lib/compare.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const ws = await rawWorkspace(p);
    let cards = 0, wip = 0;
    for (const bd of ws.boards.filter((x) => !x.archived)) {
      await openBoard(p, bd.id);
      const exp = expectedBadges(R, ws, bd.id, NOW);
      const got = await readBadges(p, bd.id);
      const d = diff(exp, got);
      check(d.length === 0, `"${bd.name}": ${d.length} rozet farklı: ${fmtDiff(d)}`);
      cards += exp.size / 3;
      wip += [...exp].filter(([k, v]) => k.endsWith('.age') && v !== '').length;
    }
    check(wip > 0, 'hiç WIP kart rozeti karşılaştırılamadı');
    return `${cards} kart, ${wip} yaş rozeti ve tarih riskleri referansa eşit`;
  });
}
