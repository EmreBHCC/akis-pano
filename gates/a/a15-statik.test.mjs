// A15: statik denetim: meta etiketleri, 0.01ms kalıbı yok, reduced-motion transition: none, http(s) kaynak yok, alert/confirm/prompt yok.
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/core.mjs';
import { GateFail, ok } from '../lib/assert.mjs';

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out); else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const read = (p) => fs.readFileSync(p, 'utf8');
function need(p) { const f = path.join(ROOT, p); if (!fs.existsSync(f)) throw new GateFail(`${p} yok`); return f; }
const lines = (text) => text.split(/\r?\n/);
const isComment = (l) => /^\s*(\/\/|\*|\/\*|<!--)/.test(l);

test('A15: <meta darkreader-lock> ve <meta color-scheme="light dark">', () => {
  const html = read(need('index.html'));
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const attr = (tag, name) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i')); return m ? (m[2] ?? m[3]) : null; };
  ok(metas.some((m) => attr(m, 'name') === 'darkreader-lock'), 'index.html: <meta name="darkreader-lock"> yok');
  ok(metas.some((m) => attr(m, 'name') === 'color-scheme' && /^\s*light\s+dark\s*$/.test(attr(m, 'content') || '')), 'index.html: <meta name="color-scheme" content="light dark"> yok');
});

test('A15: 0.01ms kalıbı yok; reduced-motion bloğu transition ve animation kapatır', () => {
  const files = [...walk(path.join(ROOT, 'css'), ['.css']), ...walk(path.join(ROOT, 'js'), ['.js']), path.join(ROOT, 'index.html')].filter((f) => fs.existsSync(f));
  ok(files.length > 0, 'css/js/index.html yok');
  const hits = [];
  for (const f of files) lines(read(f)).forEach((l, i) => { if (/0?\.01\s*ms/i.test(l)) hits.push(`${rel(f)}:${i + 1}: ${l.trim().slice(0, 80)}`); });
  ok(hits.length === 0, `0.01ms kalıbı: ${hits.join(' | ')}`);
  const cssAndHtml = [...walk(path.join(ROOT, 'css'), ['.css']), path.join(ROOT, 'index.html')].filter((f) => fs.existsSync(f));
  const all = cssAndHtml.map(read).join('\n');
  const m = all.match(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{([\s\S]*?\})\s*\}/);
  ok(m, 'css: @media (prefers-reduced-motion: reduce) bloğu yok');
  ok(/transition\s*:\s*none/.test(m[1]), `reduced-motion bloğunda "transition: none" yok: ${m[1].trim().slice(0, 100)}`);
  ok(/animation\s*:\s*none/.test(m[1]), `reduced-motion bloğunda "animation: none" yok: ${m[1].trim().slice(0, 100)}`);
});

test('A15: dış (http/https) kaynak yok', () => {
  const files = [path.join(ROOT, 'index.html'), ...walk(path.join(ROOT, 'css'), ['.css']), ...walk(path.join(ROOT, 'js'), ['.js'])];
  need('index.html');
  const hits = [];
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    lines(read(f)).forEach((l, i) => {
      if (isComment(l)) return;
      const clean = l.replace(/https?:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|2000\/xmlns\/?|1998\/Math\/MathML)/g, '');
      if (/https?:\/\//i.test(clean)) hits.push(`${rel(f)}:${i + 1}: ${l.trim().slice(0, 90)}`);
    });
  }
  ok(hits.length === 0, `dış URL: ${hits.slice(0, 5).join(' | ')}${hits.length > 5 ? ` (+${hits.length - 5})` : ''}`);
});

test('A15: js/ içinde alert(/confirm(/prompt( yok', () => {
  if (!fs.existsSync(path.join(ROOT, 'js'))) throw new GateFail('js/ yok');
  const hits = [];
  for (const f of walk(path.join(ROOT, 'js'), ['.js'])) {
    lines(read(f)).forEach((l, i) => {
      if (isComment(l)) return;
      if (/(?<![\w$.])(?:window\.)?(alert|confirm|prompt)\s*\(/.test(l)) hits.push(`${rel(f)}:${i + 1}: ${l.trim().slice(0, 90)}`);
    });
  }
  ok(hits.length === 0, `yasak çağrı: ${hits.slice(0, 5).join(' | ')}`);
});
