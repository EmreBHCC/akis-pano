// A10: flowEfficiency fikstüre eşit (engel örtüşmesi dahil). Hesap gates/fixtures/akis-fixtures.mjs içinde elle gösterilir: 144/216 = 2/3, n=4.
import test from 'node:test';
import { api } from '../lib/core.mjs';
import { eq, near, ok } from '../lib/assert.mjs';
import { buildFlow, buildMain, A10, NOW } from '../fixtures/akis-fixtures.mjs';

test('A10: flowEfficiency (engel örtüşmesi, başlangıç öncesi kırpma, pencere dışı kart)', () => {
  const M = api('metrics', ['flowEfficiency']);
  const r = M.flowEfficiency(buildFlow(), 'f_1', NOW, 90);
  ok(r && typeof r === 'object', 'flowEfficiency nesne döndürmedi');
  eq(r.n, A10.n, 'n');
  near(r.ratio, A10.ratio, 1e-9, 'ratio');
});

test('A10: bitmiş kart yoksa ratio null, n 0', () => {
  const M = api('metrics', ['flowEfficiency']);
  const ws = buildFlow();
  const r = M.flowEfficiency(ws, 'f_1', NOW, 1); // yalnız bugün: kimse bitmedi
  eq({ ratio: r.ratio, n: r.n }, { ratio: null, n: 0 }, 'boş pencere');
  ok(M.flowEfficiency(buildMain(), 'b_2', NOW, 90).n === 1, 'b_2 90 günde tek bitmiş kart (M1) olmalı');
});
