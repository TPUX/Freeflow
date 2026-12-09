#!/usr/bin/env node
// Compiles ui/tokens.csv + ui/styles/* + ui/components/* + ui/app.js into single-file ui.html.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const uiDir = path.join(root, 'ui');

export function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function compileTokensCsv(csvText) {
  const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) throw new Error('tokens.csv is empty');
  const headers = parseCsvLine(lines[0]).map(h => h.trim());
  const idxToken = headers.indexOf('token');
  const idxVal = headers.indexOf('value');
  const idxFigma = headers.indexOf('figma_var');
  if (idxToken === -1 || idxVal === -1) throw new Error('tokens.csv missing required columns');

  const decls = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length !== headers.length) {
      throw new Error(`tokens.csv line ${i + 1}: expected ${headers.length} columns, got ${cols.length} (wrap values containing commas in quotes)`);
    }
    const name = (cols[idxToken] || '').trim();
    const val = (cols[idxVal] || '').trim();
    const figmaVar = idxFigma !== -1 ? (cols[idxFigma] || '').trim() : '';
    if (!name || !val) continue;
    if (figmaVar && !figmaVar.startsWith('--')) {
      throw new Error(`tokens.csv line ${i + 1}: invalid figma_var "${figmaVar}"`);
    }
    const cssVal = figmaVar ? `var(${figmaVar}, ${val})` : val;
    decls.push(`  ${name}: ${cssVal};`);
  }
  return `:root {\n${decls.join('\n')}\n}`;
}

export function buildUI() {
  const tokensCsv = fs.readFileSync(path.join(uiDir, 'tokens.csv'), 'utf8');
  const tokensCss = compileTokensCsv(tokensCsv);
  const baseCss = fs.readFileSync(path.join(uiDir, 'styles/base.css'), 'utf8').trim();
  const componentsCss = fs.readFileSync(path.join(uiDir, 'styles/components.css'), 'utf8').trim();

  const jsModules = [
    'components/state-model.js',
    'components/topbar.js',
    'components/presets.js',
    'components/line-section.js',
    'components/endpoints-section.js',
    'components/label-section.js',
    'app.js'
  ];
  const appJs = jsModules
    .map(rel => `// --- ui/${rel} ---\n` + fs.readFileSync(path.join(uiDir, rel), 'utf8').trim())
    .join('\n\n');

  const tpl = fs.readFileSync(path.join(uiDir, 'template.html'), 'utf8');
  const out = tpl
    .replace('/*__TOKENS_CSS__*/', () => tokensCss)
    .replace('/*__BASE_CSS__*/', () => baseCss)
    .replace('/*__COMPONENTS_CSS__*/', () => componentsCss)
    .replace('/*__APP_JS__*/', () => appJs);

  const outPath = path.join(root, 'ui.html');
  fs.writeFileSync(outPath, out, 'utf8');
  return { outPath, bytes: Buffer.byteLength(out, 'utf8'), tokenCount: tokensCss.split('\n').length - 2 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = buildUI();
  console.log(`Built ${res.outPath} (${res.bytes} bytes, ${res.tokenCount} tokens from ui/tokens.csv)`);
}
