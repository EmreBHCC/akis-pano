// Kapı doğrulama yardımcıları. Hata iletileri tek satırdır ("beklenen X / gelen Y"): koşucu bunu kanıt olarak okur.
export class GateFail extends Error {}

export function show(v) {
  let s;
  try { s = JSON.stringify(v); } catch { s = String(v); }
  if (s === undefined) s = String(v);
  return s.length > 300 ? s.slice(0, 300) + '…' : s;
}

/** İlk farkı {path, a, b} olarak döner; eşitse null. undefined ile eksik anahtar eşit sayılır; NaN === NaN. */
export function deepDiff(a, b, path = '') {
  if (Object.is(a, b)) return null;
  if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) return null;
  const ta = Array.isArray(a), tb = Array.isArray(b);
  if (ta !== tb) return { path: path || '(kök)', a, b };
  if (ta) {
    if (a.length !== b.length) return { path: `${path}.length`, a: a.length, b: b.length };
    for (let i = 0; i < a.length; i++) { const d = deepDiff(a[i], b[i], `${path}[${i}]`); if (d) return d; }
    return null;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of [...keys].sort()) {
      if (a[k] === undefined && b[k] === undefined) continue;
      const d = deepDiff(a[k], b[k], path ? `${path}.${k}` : k);
      if (d) return d;
    }
    return null;
  }
  return { path: path || '(kök)', a, b };
}

export function eq(actual, expected, label) {
  const d = deepDiff(actual, expected);
  if (d) {
    const where = d.path && d.path !== '(kök)' ? ` (ilk fark: ${d.path}: beklenen ${show(d.b)} / gelen ${show(d.a)})` : '';
    throw new GateFail(`${label}: beklenen ${show(expected)} / gelen ${show(actual)}${where}`);
  }
}

export function near(actual, expected, tol, label) {
  if (typeof actual !== 'number' || Number.isNaN(actual) || Math.abs(actual - expected) > tol) {
    throw new GateFail(`${label}: beklenen ${expected} (±${tol}) / gelen ${show(actual)}`);
  }
}

/** Birden çok farkı toplayıp tek iletiyle fırlatır (ilk 6'sı). */
export function collector() {
  const errs = [];
  return {
    eq(actual, expected, label) { if (deepDiff(actual, expected)) errs.push(`${label}: beklenen ${show(expected)} / gelen ${show(actual)}`); },
    add(msg) { errs.push(msg); },
    get count() { return errs.length; },
    done() { if (errs.length) throw new GateFail(errs.slice(0, 6).join(' | ') + (errs.length > 6 ? ` | (+${errs.length - 6} fark daha)` : '')); },
  };
}

export function ok(cond, msg) { if (!cond) throw new GateFail(msg); }
export function fail(msg) { throw new GateFail(msg); }
