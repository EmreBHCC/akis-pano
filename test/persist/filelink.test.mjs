import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const filelink = require('../../js/persist/filelink.js');

// Node'da showSaveFilePicker yok: yalniz desteklenmeyen dal sinanir.
test('Node: isSupported() false', () => {
  assert.equal(filelink.isSupported(), false);
});

test('desteklenmeyen dal: status none, link false, write false, unlink cozulur, requestPermission none', async () => {
  assert.equal(await filelink.status(), 'none');
  assert.equal(await filelink.link(), false);
  assert.equal(await filelink.write({ schema: 1 }), false);
  assert.equal(await filelink.requestPermission(), 'none');
  await filelink.unlink();
});

test('create(env): showSaveFilePicker varsa isSupported true', () => {
  const f = filelink.create({ window: { showSaveFilePicker() {} } });
  assert.equal(f.isSupported(), true);
  const g = filelink.create({ window: {} });
  assert.equal(g.isSupported(), false);
});
