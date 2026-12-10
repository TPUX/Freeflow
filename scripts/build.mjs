#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');

const files = [
  '01-config.js',
  '02-store.js',
  '03-routing.js',
  '04-renderer.js',
  '05-canvas-widgets.js',
  '06-label-session.js',
  '07-controller.js',
  '08-api.js',
];

const header = `// FreeConnect (Freeflow Fork) — built from src/ via scripts/build.mjs.
// Do not edit code.js directly; edit modules in src/ and run: node scripts/build.mjs
function freeflowEngine(FREEFLOW_API) {
`;

const footer = `}

const ENGINE_VERSION = '44';
freeflowEngine(false);
// Publish the engine into this file (only when it changed) so AI agents can draw the same connectors.
try {
  const src = '(' + freeflowEngine.toString() + ')';
  const sig = ENGINE_VERSION + ':' + src.length;
  if (figma.root.getSharedPluginData('freeflow', 'engine.sig') !== sig) {
    const CH = 40000, n = Math.ceil(src.length / CH);
    for (let i = 0; i < n; i++) figma.root.setSharedPluginData('freeflow', 'engine.' + i, src.slice(i * CH, (i + 1) * CH));
    figma.root.setSharedPluginData('freeflow', 'engine.n', String(n));
    figma.root.setSharedPluginData('freeflow', 'engine.sig', sig);
  }
} catch (e) { console.error('Freeflow: could not publish engine', e); }
`;

const body = files
  .map(f => `// === MODULE: src/${f} ===\n` + fs.readFileSync(path.join(srcDir, f), 'utf8').trimEnd())
  .join('\n\n');

const out = header + body + '\n' + footer;
const outPath = path.join(root, 'code.js');
fs.writeFileSync(outPath, out, 'utf8');
console.log(`Built ${outPath} (${out.split('\n').length} lines from ${files.length} modules)`);
