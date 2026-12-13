// C2: her örnek panonun ölçüm ekranındaki her data-metric değeri (yüzdelikler, 12 hafta verim, akış verimi, tahmin p85 n=10) referansa eşit.
import * as R from '../ref/metrics-ref.mjs';
import { withBrowser, openApp, check } from '../lib/app.mjs';
import { NOW } from '../lib/time.mjs';
import { expectedMetrics, readMetrics, rawWorkspace, openBoard, diff, fmtDiff } from '../lib/compare.mjs';

export async function run() {
  return withBrowser(async (b) => {
    const p = await openApp(b);
    const ws = await rawWorkspace(p);
    const boards = ws.boards.filter((x) => !x.archived);
    check(boards.length > 0, 'arşivsiz pano yok');
    let total = 0;
    for (const bd of boards) {
      await openBoard(p, bd.id, 'olcumler');
      const exp = expectedMetrics(R, ws, bd.id, NOW);
      const got = await readMetrics(p, bd.id);
      check(got, `"${bd.name}" ölçüm ekranı okunamadı`);
      const d = diff(exp, got);
      check(d.length === 0, `"${bd.name}": ${d.length}/${exp.size} metrik farklı: ${fmtDiff(d)}`);
      total += exp.size;
    }
    return `${boards.length} pano, ${total} değer referansa eşit`;
  });
}
