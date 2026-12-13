// js/ altındaki modülleri createRequire ile yükler. Dosya yoksa ya da yüklenemezse GateFail (anlaşılır kanıt) fırlatır.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GateFail } from './assert.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const req = createRequire(import.meta.url);

export function load(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) throw new GateFail(`${rel} yok`);
  try {
    return req(abs);
  } catch (e) {
    throw new GateFail(`${rel} yüklenemedi: ${String(e && e.message).split('\n')[0]}`);
  }
}

/** Modülü yükler ve beklenen işlevlerin hepsinin var olduğunu denetler. */
export function api(name, fns = []) {
  if (process.env.AKIS_TARGET === 'ref') { // öz-sınama: aynı A kapıları js/core yerine bağımsız referansa karşı koşar
    if (!['metrics', 'dates', 'forecast'].includes(name)) throw new GateFail(`ref hedefinde ${name} yok`);
    const m = req(path.join(ROOT, 'gates', 'ref', 'metrics-ref.mjs'));
    const missing = fns.filter((f) => typeof m[f] !== 'function');
    if (missing.length) throw new GateFail(`ref içinde eksik işlev: ${missing.join(', ')}`);
    return m;
  }
  const rel = name === 'seed' ? 'js/seed.js' : `js/core/${name}.js`;
  const m = load(rel);
  if (!m || (typeof m !== 'object' && typeof m !== 'function')) throw new GateFail(`${rel} bir nesne dışa aktarmıyor`);
  const missing = fns.filter((f) => typeof m[f] !== 'function');
  if (missing.length) throw new GateFail(`${rel} içinde eksik işlev: ${missing.join(', ')}`);
  return m;
}
