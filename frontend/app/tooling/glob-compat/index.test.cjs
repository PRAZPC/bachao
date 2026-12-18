const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { promisify } = require('node:util');
const glob = require('./index.cjs');

test('Expo and Jest callers can use the legacy sync and callback entry points', async (context) => {
  const cwd = mkdtempSync(join(tmpdir(), 'bachao-glob-'));
  context.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'fixtures'));
  writeFileSync(join(cwd, 'fixtures', 'b.js'), '');
  writeFileSync(join(cwd, 'fixtures', 'a.js'), '');
  writeFileSync(join(cwd, 'fixtures', 'notes.txt'), '');

  const pattern = 'fixtures/*.js';
  const expected = ['fixtures/a.js', 'fixtures/b.js'];
  assert.deepEqual(glob.sync(pattern, { cwd }), expected);
  assert.deepEqual(await promisify(glob)(pattern, { cwd }), expected);
  assert.equal(glob.glob, glob);
  assert.equal(glob.hasMagic(pattern), true);
  assert.deepEqual(glob.sync('fixtures/*.json', { cwd, nonull: true }), ['fixtures/*.json']);
});
