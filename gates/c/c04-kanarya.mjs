// C4: karşılaştırıcı kendini sınar: referans değerlerinden her biri tek tek bozulunca (+1) C1-C3 karşılaştırıcısı o farkı yakalamalı.
import * as R from '../ref/metrics-ref.mjs';
import { withBrowser, openApp, check } from '../lib/app.mjs';
import { NOW } from '../lib/time.mjs';
import { expectedOverview, expectedMetrics, expectedBadges, readOverview, readMetrics, readBadges, rawWorkspace, openBoard, diff, perturb } from '../lib/compare.mjs';

export function canary(exp, got, label) {
  let caught = 0; const missed = [];
  for (const k of exp.keys()) {
    const bad = new Map(exp); bad.set(k, perturb(exp.get(k)));
    const d = diff(bad, got);
    if (d.some((x) => x.key === k)) caught++; else missed.push(k);
  }
  check(missed.length === 0, `${label}: karşılaştırıcı ${missed.length}/${exp.size} bozulmayı yakalamadı: ${missed.slice(0, 3).join(', ')}`);
  return caught;
}

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b, { hash: '#/genel' });
    await p.waitSel('[data-view="overview"]', { timeout: 6000 });
    const ws = await rawWorkspace(p);
    let n = 0;
    n += canary(expectedOverview(R, ws, NOW), await readOverview(p), 'genel bakış');
    const bd = ws.boards.find((x) => !x.archived);
    await openBoard(p, bd.id, 'olcumler');
    n += canary(expectedMetrics(R, ws, bd.id, NOW), await readMetrics(p, bd.id), 'ölçümler');
    await openBoard(p, bd.id);
    n += canary(expectedBadges(R, ws, bd.id, NOW), await readBadges(p, bd.id), 'rozetler');
    return `${n} bilinçli bozulmanın tümü yakalandı`;
  });
}
