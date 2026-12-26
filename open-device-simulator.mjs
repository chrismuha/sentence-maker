// Launch the desktop simulator with the project's existing Electron installation.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const folder=path.dirname(fileURLToPath(import.meta.url));
let project=folder;
while(!fs.existsSync(path.join(project,'package.json')) && path.dirname(project)!==project) project=path.dirname(project);
const require=createRequire(path.join(project,'package.json'));
const {localPreviewURL}=require(path.join(folder,'device-simulator-model.cjs'));
const manifest=fs.existsSync(path.join(project,'package.json')) ? JSON.parse(fs.readFileSync(path.join(project,'package.json'),'utf8')):{};
const port=Object.values(manifest.scripts || {}).join(' ').match(/--port\s+(\d+)/)?.[1];
const route=path.relative(project,folder).split(path.sep).filter(Boolean).join('/');
const value=process.argv[2] || (port ? `http://127.0.0.1:${port}/${route ? route+'/':''}dev-preview.html` : '');
if(!value) throw new Error('Pass the local responsive-preview URL after this command.');
let previewURL=localPreviewURL(value);
let electron;
try { electron=require('electron'); } catch { throw new Error('This project needs an existing Electron installation to use the desktop simulator.'); }
const candidates=process.argv[2] ? [previewURL] : [...new Set([previewURL,new URL('/dev-preview.html',previewURL).href])];
let found;
for (const candidate of candidates) {
  const response=await fetch(candidate).catch(()=>null);
  if (response?.ok && /id=["']preset["']/.test(await response.text())) {found=candidate;break;}
}
if (!found) throw new Error(`Start the project dev server first. The responsive preview is not available at ${previewURL}`);
previewURL=found;
const env={...process.env}; delete env.ELECTRON_RUN_AS_NODE;
const child=spawn(electron,[path.join(folder,'device-simulator-main.cjs'),`--preview-url=${previewURL}`],{stdio:'inherit',env});
child.on('error',error=>{process.stderr.write(error.message+'\n');process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code ?? 1;});
