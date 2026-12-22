import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const packageData = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

test('every locked plist copy uses the reviewed security fix', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)));
  const copies = Object.entries(lock.packages).filter(([name]) => name.endsWith('node_modules/plist'));
  assert.ok(copies.length > 0);
  for (const [name, data] of copies) assert.equal(data.version, '5.0.1', name);
  assert.equal(packageData.overrides.plist, '5.0.1');
});

test('patched plist retains the synchronous API used by packaging tools', async t => {
  const plist = require('plist');
  const value = { CFBundleName: 'Packaging compatibility', CFBundleVersion: '1.0.0', enabled: true, count: 4, values: ['one', { two: 2 }] };
  assert.deepEqual(plist.parse(plist.build(value)), value);
  if (packageData.devDependencies?.['electron-builder'] || packageData.dependencies?.['electron-builder']) {
    const builder = require('app-builder-lib/out/util/plist');
    const folder = mkdtempSync(join(tmpdir(), 'plist-compatibility-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const file = join(folder, 'Info.plist');
    await builder.savePlistFile(file, value);
    assert.deepEqual(await builder.parsePlistFile(file), value);
  }
});

test('patched HTML parser remains compatible with the document test environment', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url)));
  const version = lock.packages['node_modules/parse5'].version.split('.').map(Number);
  assert.ok(version[0] > 8 || (version[0] === 8 && (version[1] > 1 || (version[1] === 1 && version[2] >= 1))));
  const { JSDOM } = require('jsdom');
  const document = new JSDOM('<!doctype html><html><body><p>Text &amp; Unicode ☀</p></body></html>').window.document;
  assert.equal(document.querySelector('p').textContent, 'Text & Unicode ☀');
});
