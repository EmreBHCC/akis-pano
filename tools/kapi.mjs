// Tek komutluk kapı koşucusu: node tools/kapi.mjs [--only A|B|C]
// reports/gates.json + reports/gates.md yazar; çıkış kodu yalnız seçilen her kapı PASS ise 0.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORTS = path.join(ROOT, 'reports');
const t0 = Date.now();

process.on('unhandledRejection', (e) => { console.error(`[kapi] yakalanmamış söz reddi: ${e && e.message}`); });

// ---- bağımsız kapı kaydı (sözleşme §10 tablosundaki dosya adları) ----
const A = {
  A1: 'a01-gecmis', A2: 'a02-sureler', A3: 'a03-yuzdelik', A4: 'a04-verim', A5: 'a05-cfd', A6: 'a06-wip', A7: 'a07-kisisel-wip', A8: 'a08-geri-al',
  A9: 'a09-engel', A10: 'a10-akis-verimi', A11: 'a11-tahmin', A12: 'a12-dogrulama', A13: 'a13-ice-aktar', A14: 'a14-ornek-veri', A15: 'a15-statik',
  A16: 'a16-saglamlik', A17: 'a17-dikkat', A18: 'a18-sutun', A19: 'a19-arsiv',
};
const B = {
  B1: 'b01-acilis', B2: 'b02-kullanici-cumlesi', B3: 'b03-kalicilik', B4: 'b04-wip-limit', B5: 'b05-klavye', B6: 'b06-tema-kontrast', B7: 'b07-dar-ekran',
  B8: 'b08-bozuk-veri', B9: 'b09-yedek', B10: 'b10-iki-sekme', B11: 'b11-performans', B12: 'b12-surukleme-cercevesi', B13: 'b13-detay-paneli',
  B14: 'b14-renk-secici', B15: 'b15-pano-ilerlemesi',
};
const C = { C1: 'c01-genel-bakis-sozu', C2: 'c02-olcum-sozu', C3: 'c03-kart-rozet-sozu', C4: 'c04-kanarya' };
const ORDER = ['K0', ...Object.keys(A), ...Object.keys(B), ...Object.keys(C)];

// ---- argümanlar ----
const argv = process.argv.slice(2);
let only = null;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--only') only = (argv[++i] || '').toUpperCase();
  else if (argv[i].startsWith('--only=')) only = argv[i].slice(7).toUpperCase();
  else { console.error(`bilinmeyen argüman: ${argv[i]}\nkullanım: node tools/kapi.mjs [--only A|B|C]`); process.exit(2); }
}
if (only !== null && !['A', 'B', 'C'].includes(only)) { console.error('--only A, B ya da C olmalı'); process.exit(2); }
const selected = (code) => only === null || (code !== 'K0' && code[0] === only);

const results = new Map();
const oneLine = (s, n = 400) => String(s).replace(/\s+/g, ' ').trim().slice(0, n);
const set = (code, status, evidence) => results.set(code, { code, status, evidence: oneLine(evidence) });
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

// ---- ön denetim: referans öz-sınaması ----
let warning = '';
{
  const f = path.join(ROOT, 'gates', 'ref', 'self-test.mjs');
  if (!fs.existsSync(f)) warning = 'gates/ref/self-test.mjs yok: referansın sağlam olduğu doğrulanamadı.';
  else {
    const r = spawnSync(process.execPath, [f], { cwd: ROOT, encoding: 'utf8', timeout: 90000, env: { ...process.env, TZ: 'Europe/Istanbul' } });
    if (r.status !== 0) warning = `UYARI: referans öz-sınaması BAŞARISIZ (kapıların kendisi güvenilmez olabilir): ${oneLine(r.stderr || r.stdout, 500)}`;
  }
}

// ---- K0 ----
function git(...args) { return spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }); }
function gateK0() {
  const tag = git('rev-parse', '-q', '--verify', 'refs/tags/kapilar-donduruldu');
  if (tag.status !== 0) return ['PASS', 'henüz dondurulmadı (kapilar-donduruldu etiketi yok)'];
  const changed = new Set();
  const d = git('diff', '--name-only', 'kapilar-donduruldu', '--', 'gates', 'tools/kapi.mjs');
  const u = git('ls-files', '--others', '--exclude-standard', '--', 'gates', 'tools/kapi.mjs');
  for (const line of `${d.stdout}\n${u.stdout}`.split('\n').map((x) => x.trim()).filter(Boolean)) changed.add(line);
  if (!changed.size) return ['PASS', 'etiketten beri değişen kapı dosyası yok'];
  const f = path.join(ROOT, 'IMPLEMENTATION.md');
  let section = '';
  if (fs.existsSync(f)) {
    const text = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    const i = text.findIndex((l) => /^#{1,6}\s.*Kapı değişiklikleri/i.test(l));
    if (i >= 0) { const lv = text[i].match(/^#+/)[0].length; let j = i + 1; while (j < text.length && !(/^#{1,6}\s/.test(text[j]) && text[j].match(/^#+/)[0].length <= lv)) j++; section = text.slice(i + 1, j).join('\n'); }
  }
  const missing = [...changed].filter((x) => !section.includes(x) && !section.includes(path.basename(x)));
  if (missing.length) return ['FAIL', `IMPLEMENTATION.md "Kapı değişiklikleri"nde adı geçmeyen ${missing.length} dosya: ${missing.slice(0, 8).join(', ')}`];
  return ['PASS', `${changed.size} değişen kapı dosyasının hepsi "Kapı değişiklikleri"nde`];
}

// ---- A kapıları: dosya başına node --test alt süreci ----
function parseTap(out, errOut) {
  const lines = out.split(/\r?\n/);
  const tests = [];
  let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m = l.match(/^(not ok|ok) (\d+) - (.*?)(?: # (SKIP|TODO).*)?$/);
    if (m) { cur = { ok: m[1] === 'ok', name: m[3], skip: !!m[4], error: '' }; tests.push(cur); continue; }
    if (!cur || cur.ok) continue;
    m = l.match(/^\s+error:\s*(.*)$/);
    if (m && !cur.error) {
      let v = m[1];
      if (/^[|>][-+]?$/.test(v)) { const buf = []; for (let j = i + 1; j < lines.length && /^\s{4,}/.test(lines[j]); j++) buf.push(lines[j].trim()); v = buf.join(' '); }
      else if (v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1).replace(/''/g, "'");
      else if (v.startsWith('"') && v.endsWith('"')) { try { v = JSON.parse(v); } catch { /* */ } }
      cur.error = v;
    }
  }
  return tests;
}
function runAFile(code) {
  const file = path.join(ROOT, 'gates', 'a', `${A[code]}.test.mjs`);
  return new Promise((resolve) => {
    if (!fs.existsSync(file)) return resolve(['FAIL', `${rel(file)} yok`]);
    const p = spawn(process.execPath, ['--test', '--test-reporter=tap', file], { cwd: ROOT, env: { ...process.env, TZ: 'Europe/Istanbul' }, windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => { try { p.kill(); } catch { /* */ } }, 120000);
    p.on('close', (status) => {
      clearTimeout(timer);
      const tests = parseTap(out, err);
      const real = tests.filter((t) => !t.skip);
      const bad = real.filter((t) => !t.ok);
      if (!real.length) return resolve(['FAIL', `test çıktısı yok (çıkış ${status}): ${oneLine(err || out, 250)}`]);
      if (bad.length) return resolve(['FAIL', bad.slice(0, 3).map((t) => `${t.name}: ${t.error || 'başarısız'}`).join(' || ') + (bad.length > 3 ? ` (+${bad.length - 3} test)` : '')]);
      if (status !== 0) return resolve(['FAIL', `testler geçti ama süreç ${status} ile çıktı: ${oneLine(err, 250)}`]);
      resolve(['PASS', `${real.length} test geçti`]);
    });
  });
}

// ---- B/C kapıları: süreç içinde, sıralı, 60 sn sınırlı ----
async function runBrowserGate(code, dir, name) {
  const file = path.join(ROOT, 'gates', dir, `${name}.mjs`);
  if (!fs.existsSync(file)) return ['FAIL', `${rel(file)} yok`];
  const t1 = Date.now();
  let timer;
  try {
    const mod = await import(pathToFileURL(file).href);
    if (typeof mod.run !== 'function') return ['FAIL', `${rel(file)} run() dışa aktarmıyor`];
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('60 sn sınırı aşıldı')), 60000); });
    const ev = await Promise.race([mod.run(), timeout]);
    return ['PASS', `${typeof ev === 'string' ? ev : JSON.stringify(ev)} (${((Date.now() - t1) / 1000).toFixed(1)} sn)`];
  } catch (e) {
    return ['FAIL', String((e && e.message) || e).split('\n')[0]];
  } finally {
    clearTimeout(timer);
    try { const ch = await import(pathToFileURL(path.join(ROOT, 'gates', 'lib', 'chrome.mjs')).href); await ch.closeAll(); } catch { /* */ }
  }
}

// ---- koşu ----
if (selected('K0')) { const [s, e] = gateK0(); set('K0', s, e); }
const aCodes = Object.keys(A).filter(selected);
await Promise.all(aCodes.map(async (code) => { const [s, e] = await runAFile(code); set(code, s, e); }));
for (const [codes, map, dir] of [[Object.keys(B), B, 'b'], [Object.keys(C), C, 'c']]) {
  for (const code of codes.filter(selected)) { const [s, e] = await runBrowserGate(code, dir, map[code]); set(code, s, e); }
}
for (const code of ORDER) if (!results.has(code)) set(code, 'SKIP', `seçilmedi (--only ${only})`);

// ---- rapor ----
const list = ORDER.map((c) => results.get(c));
fs.mkdirSync(REPORTS, { recursive: true });
fs.writeFileSync(path.join(REPORTS, 'gates.json'), JSON.stringify(list, null, 2) + '\n');
const count = (s) => list.filter((x) => x.status === s).length;
const secs = ((Date.now() - t0) / 1000).toFixed(1);
const md = [
  '# Kapı raporu',
  '',
  ...(warning ? [`> ${warning}`, ''] : []),
  `PASS ${count('PASS')} · FAIL ${count('FAIL')} · SKIP ${count('SKIP')} · süre ${secs} sn${only ? ` · --only ${only}` : ''}`,
  '',
  '| Kod | Durum | Kanıt |',
  '| --- | --- | --- |',
  ...list.map((x) => `| ${x.code} | ${x.status} | ${x.evidence.replace(/\|/g, '\\|')} |`),
  '',
].join('\n');
fs.writeFileSync(path.join(REPORTS, 'gates.md'), md);

if (warning) console.error(warning);
for (const x of list) if (x.status !== 'SKIP') console.log(`${x.status.padEnd(4)} ${x.code.padEnd(3)} ${x.evidence.slice(0, 160)}`);
console.log(`\nPASS ${count('PASS')} · FAIL ${count('FAIL')} · SKIP ${count('SKIP')} · ${secs} sn → reports/gates.md`);
const bad = list.filter((x) => selected(x.code) && x.status !== 'PASS').length;
process.exit(bad ? 1 : 0);
