// Development-only, same-origin bridge for the explicit Open in Electron action.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const helperFolder = path.dirname(fileURLToPath(import.meta.url));

export function installedElectron(root) {
  const candidates = [root];
  let project = root;
  while (!fs.existsSync(path.join(project, '.git')) && path.dirname(project) !== project) project = path.dirname(project);
  if (fs.existsSync(path.join(project, '.git'))) {
    // Web-only projects can reuse an already-installed local runtime; never install one here.
    const suite = path.dirname(project), suites = path.dirname(suite);
    for (const parent of [suite, ...fs.readdirSync(suites, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => path.join(suites, e.name))]) {
      try {
        for (const item of fs.readdirSync(parent, { withFileTypes: true })) {
          if (item.isDirectory() && !item.name.startsWith('.') && fs.existsSync(path.join(parent, item.name, 'package.json'))) candidates.push(path.join(parent, item.name));
        }
      } catch { /* An unavailable sibling does not block the current preview. */ }
    }
  }
  for (const candidate of [...new Set(candidates)]) {
    try {
      const require = createRequire(path.join(candidate, 'package.json'));
      // Read metadata directly: importing Electron can download a missing binary.
      const packageFolder = path.dirname(require.resolve('electron/package.json'));
      const relative = fs.readFileSync(path.join(packageFolder, 'path.txt'), 'utf8').trim();
      const distribution = path.join(packageFolder, 'dist');
      const electron = path.resolve(distribution, relative);
      if (relative && electron.startsWith(distribution + path.sep) && fs.statSync(electron).isFile()) return electron;
    } catch { /* Continue to another installed local runtime. */ }
  }
  throw new Error('No installed Electron runtime is available on this computer.');
}

export function checkedHandoff(value) {
  const url = new URL(String(value?.url));
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use an http or https website address.');
  const preset = String(value.preset || 'current');
  if (!/^(current|custom|\d{3,4}x\d{3,4})$/.test(preset)) throw new Error('Invalid device preset.');
  const dimensions = ['width', 'height'].map(key => Number(value[key]));
  if (dimensions.some(n => !Number.isInteger(n) || n < 240 || n > 4096)) throw new Error('Invalid device dimensions.');
  const cutout = String(value.cutout || 'none');
  if (!['none', 'notch', 'island', 'punch'].includes(cutout)) throw new Error('Invalid display cutout.');
  const checked = { url: url.href, preset, width: dimensions[0], height: dimensions[1], rotated: value.rotated === true, cutout };
  for (const key of ['cutoutWidth', 'cutoutHeight']) {
    const n = Number(value[key]);
    if (Number.isFinite(n) && n > 0 && n <= 400) checked[key] = n;
  }
  return checked;
}

export function electronPreviewMiddleware({ root, launch = spawn, executable } = {}) {
  let running;
  return async (req, res, next) => {
    if (req.url?.split('?')[0] !== '/__dev/open-electron-preview') return next();
    const reply = (status, message) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ message }));
    };
    // Do not allow remote pages, LAN clients, or forged non-loopback hosts to launch apps.
    const remote = req.socket.remoteAddress;
    let origin;
    try { origin = new URL(`http://${req.headers.host}`); } catch { return reply(403, 'Use the local development preview.'); }
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote) ||
        req.headers.origin !== origin.origin ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return reply(403, 'Open Electron from the local development preview.');
    if (req.method !== 'POST') return reply(405, 'Use the Open in Electron button.');
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415, 'Send a preview request as JSON.');
    if (running) return reply(409, 'An Electron preview is already open from this server. Use that window or close it before opening another.');
    try {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 8192) return reply(413, 'The preview address is too long.');
      }
      const state = checkedHandoff(JSON.parse(body));
      const electron = executable || installedElectron(root);
      if (!fs.existsSync(electron)) throw new Error('Electron is not installed. Install the project dependencies, then try again.');
      const route = path.relative(root, helperFolder).split(path.sep).filter(Boolean).join('/');
      const preview = new URL(`/${route ? route + '/' : ''}dev-preview.html`, origin);
      preview.hash = new URLSearchParams({ 'electron-preview': JSON.stringify(state) }).toString();
      const env = { ...process.env };
      delete env.ELECTRON_RUN_AS_NODE;
      const child = launch(electron, [path.join(helperFolder, 'device-simulator-main.cjs'), `--preview-url=${preview.href}`], { cwd: root, env, stdio: 'ignore' });
      running = child;
      child.once('exit', () => { if (running === child) running = undefined; });
      child.once('error', error => {
        if (running === child) running = undefined;
        if (!res.writableEnded) reply(503, `Could not open Electron: ${error.message}`);
      });
      child.once('spawn', () => reply(200, 'Opened in Electron with the selected website and device.'));
    } catch (error) {
      reply(400, error.message || 'Could not open Electron.');
    }
  };
}

export default function electronPreviewPlugin() {
  return {
    name: 'local-electron-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(electronPreviewMiddleware({ root: server.config.root }));
    },
  };
}
