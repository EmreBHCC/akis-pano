// Referansın ve kapı altyapısının öz-sınaması (js/core'a dokunmaz):
//  1) bağımsız referans, elle hesaplanmış fikstür sabitlerini tutuyor (A2-A5, A10, A11, A17 kapıları AKIS_TARGET=ref ile ref'e karşı koşar)
//  2) bağımsız değişmez denetçisi ana fikstürü kabul ediyor, her mutasyonu reddediyor
//  3) C karşılaştırıcısı her bozulmayı yakalıyor (sentetik kanarya)
// Çıkış kodu 0 = sağlam.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as R from './metrics-ref.mjs';
import { buildMain, buildFlow, NOW } from '../fixtures/akis-fixtures.mjs';
import { MUTATIONS } from '../fixtures/mutations.mjs';
import { invariantErrors } from '../lib/invariants.mjs';
import { expectedOverview, expectedMetrics, expectedBadges, diff, perturb } from '../lib/compare.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const problems = [];
const clone = (x) => JSON.parse(JSON.stringify(x));

// 1) ref ~ fikstür
const files = ['a02-sureler', 'a03-yuzdelik', 'a04-verim', 'a05-cfd', 'a10-akis-verimi', 'a11-tahmin', 'a17-dikkat'].map((n) => path.join(HERE, '..', 'a', `${n}.test.mjs`));
const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { env: { ...process.env, TZ: 'Europe/Istanbul', AKIS_TARGET: 'ref' }, encoding: 'utf8', timeout: 60000 });
const fails = (r.stdout || '').split('\n').filter((l) => /^not ok/.test(l));
if (r.status !== 0 || fails.length) problems.push(`ref fikstürü tutmuyor: ${fails.slice(0, 3).join(' | ') || (r.stderr || '').split('\n')[0]}`);

// 2) değişmez denetçisi
const inv = invariantErrors(buildMain());
if (inv.length) problems.push(`invariantErrors(buildMain) hata veriyor: ${inv[0]}`);
const invF = invariantErrors(buildFlow());
if (invF.length) problems.push(`invariantErrors(buildFlow) hata veriyor: ${invF[0]}`);
const survived = MUTATIONS.filter(([, , mut]) => { const w = clone(buildMain()); mut(w); return invariantErrors(w).length === 0; }).map(([c, n]) => `${c} ${n}`);
if (survived.length) problems.push(`mutasyon denetçiden kaçtı: ${survived.slice(0, 3).join('; ')}`);

// 3) sentetik kanarya
const ws = buildMain();
const maps = [expectedOverview(R, ws, NOW), expectedMetrics(R, ws, 'b_1', NOW), expectedBadges(R, ws, 'b_1', NOW)];
for (const exp of maps) {
  if (diff(exp, new Map(exp)).length) problems.push('karşılaştırıcı eşit haritalarda fark buldu');
  for (const k of exp.keys()) {
    const bad = new Map(exp); bad.set(k, perturb(exp.get(k)));
    if (!diff(bad, exp).some((x) => x.key === k)) { problems.push(`karşılaştırıcı bozulmayı yakalamadı: ${k}`); break; }
  }
}
if (maps[0].get('overview/personal-wip.value') !== 7) problems.push(`ref kişisel WIP ${maps[0].get('overview/personal-wip.value')} (7 bekleniyordu)`);

if (problems.length) { console.error('ÖZ-SINAMA BAŞARISIZ:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log(`öz-sınama tamam: ref ${files.length} kapı dosyasındaki fikstürleri tutuyor; ${MUTATIONS.length} mutasyon reddediliyor; karşılaştırıcı ${maps.reduce((n, m) => n + m.size, 0)} bozulmayı yakalıyor`);
