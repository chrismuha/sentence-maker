import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import { checkedHandoff, electronPreviewMiddleware, installedElectron } from './electron-preview-plugin.mjs';

const state = { url: 'https://example.com', preset: '420x912', width: 912, height: 420, rotated: true, cutout: 'island' };
test('Electron handoff validates addresses and preserves rotated device settings', () => {
  assert.deepEqual(checkedHandoff(state), { ...state, url: 'https://example.com/' });
  for (const invalid of [{ url: 'file:///tmp/test' }, { width: 0 }, { height: 9000 }, { preset: '../file' }, { cutout: 'invalid' }]) {
    assert.throws(() => checkedHandoff({ ...state, ...invalid }));
  }
});

test('only an explicit same-origin loopback POST can launch the local simulator', async () => {
  let launches = 0, invocation, child;
  const middleware = electronPreviewMiddleware({ root: process.cwd(), executable: process.execPath, launch(...args) {
    launches++; invocation = args; child = new EventEmitter(); queueMicrotask(() => child.emit('spawn')); return child;
  } });
  const server = http.createServer((req, res) => middleware(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = (headers = {}, body = state, method = 'POST') => fetch(origin + '/__dev/open-electron-preview', {
    method, headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
  try {
    assert.equal((await request({ Origin: 'https://example.com' })).status, 403);
    assert.equal((await request({ Origin: '' })).status, 403);
    assert.equal((await request({ 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await request({}, state, 'GET')).status, 405);
    assert.equal((await request({ 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await request({}, { ...state, url: 'javascript:alert(1)' })).status, 400);
    assert.equal(launches, 0);
    assert.equal((await request()).status, 200);
    assert.equal(launches, 1);
    const preview = new URL(invocation[1][1].slice('--preview-url='.length));
    assert.equal(preview.origin, origin);
    const route=path.relative(process.cwd(),path.dirname(fileURLToPath(import.meta.url))).split(path.sep).filter(Boolean).join('/');
    assert.equal(preview.pathname, new URL(`/${route ? route+'/' : ''}dev-preview.html`, origin).pathname);
    assert.deepEqual(JSON.parse(new URLSearchParams(preview.hash.slice(1)).get('electron-preview')), checkedHandoff(state));
    assert.equal(invocation[2].env.ELECTRON_RUN_AS_NODE, undefined);
    assert.equal((await request()).status, 409);
    child.emit('exit', 0);
    assert.equal((await request()).status, 200);
    assert.equal(launches, 2);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('runtime discovery reads installed metadata without executing a package installer', () => {
  const temporary = path.join(process.cwd(), 'tmp');
  fs.mkdirSync(temporary, { recursive: true });
  const fixture = fs.mkdtempSync(path.join(temporary, 'electron-preview-runtime-'));
  try {
    const packageFolder = path.join(fixture, 'node_modules', 'electron');
    fs.mkdirSync(path.join(packageFolder, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(fixture, 'package.json'), '{}');
    fs.writeFileSync(path.join(packageFolder, 'package.json'), JSON.stringify({ name: 'electron', main: 'index.js' }));
    fs.writeFileSync(path.join(packageFolder, 'index.js'), "throw new Error('Package entry must not execute');");
    fs.writeFileSync(path.join(packageFolder, 'path.txt'), 'electron');
    const binary = path.join(packageFolder, 'dist', 'electron');
    fs.writeFileSync(binary, 'fixture');
    assert.equal(installedElectron(fixture), binary);
  } finally { fs.rmSync(fixture, { recursive: true, force: true }); }
});
