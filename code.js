// FreeConnect (Freeflow Fork) — built from src/ via scripts/build.mjs.
// Do not edit code.js directly; edit modules in src/ and run: node scripts/build.mjs
function freeflowEngine(FREEFLOW_API) {
// === MODULE: src/01-config.js ===
// Freeflow — a free, unlimited flow-connector plugin for Figma (Autoflow-style).
// Select an object, Shift-click the next one, and an arrow is drawn between them.
// Connectors follow their endpoints while the plugin is open.

const KEY = 'freeflow';            // pluginData on connector vectors (JSON)
const LABEL_KEY = 'freeflowLabel'; // pluginData on label frames (connector id)
const OVERLAY_KEY = 'freeflowOverlay'; // pluginData on front-layer inner end segments (connector id)
const LEADER_KEY = 'freeflowLeader';   // pluginData on detached Condition/Branch callout leader lines (owner id)
const LABEL_FONT = { family: 'Inter', style: 'Medium' };
const LABEL_BOLD = { family: 'Inter', style: 'Semi Bold' };
const TIP_KEY = 'freeflowTip';      // pluginData on the canvas tooltip (label style picker)
const DIAMOND_KEY = 'freeflowDiamond';   // pluginData on a decision diamond (JSON: block id, last x/y)
const BLOCK_FOR_KEY = 'freeflowBlockFor'; // pluginData on a diamond's block statement (diamond id)
// Label styling — matches the IF decision chip / card in the Tapo Design Toolkit.
const CHIP_FILL = { r: 0x2E / 255, g: 0x43 / 255, b: 0x6B / 255 };
const CHIP_STROKE = { r: 0x46 / 255, g: 0x57 / 255, b: 0xA4 / 255 };
const BLOCK_FILL = { r: 0x26 / 255, g: 0x27 / 255, b: 0x2B / 255 };   // lifted neutral dark (#26272B) with clean separation from #1E1E1E canvas
const WHITE = { r: 1, g: 1, b: 1 };
// Condition / Branch cards share the exact 5 semantic flow colors (no off-hue #ED9E00 / #EB2F45 drift).
const IF_TAG = '#FF9500';
const IF_STROKE = { r: 0xFF / 255, g: 0x95 / 255, b: 0 };
// Crisp borderless semantic badge on #26272B: 15% clean tint fill + luminous high-contrast text (zero muddy brown / double border).
function ifTagColors(tone) {
  const t = (!tone ? IF_TAG : String(tone)).toUpperCase();
  const c = hexToRgb(t);
  let text = c;
  if (t === '#FF9500') text = { r: 1, g: 0xAA / 255, b: 0x33 / 255 };
  else if (t === '#34C759') text = { r: 0x4C / 255, g: 0xE0 / 255, b: 0x70 / 255 };
  else if (t === '#FF3B30') text = { r: 1, g: 0x5E / 255, b: 0x57 / 255 };
  else if (t === '#4657A4') text = { r: 0x8F / 255, g: 0xA2 / 255, b: 0xF0 / 255 };
  else if (t === '#9EA3AB') text = { r: 0xC8 / 255, g: 0xCC / 255, b: 0xD2 / 255 };
  return {
    fill: { color: c, opacity: 0.15 },
    stroke: null,
    text
  };
}
const BLOCK_WIDTH = 210;
const BLOCK_MIN_WIDTH = 120;
// Colors from the Tapo Design Toolkit flow annotations (91.5 Flow connectors) + the IF-chip blue
// and Freeflow's default grey. A swatch recolors the whole element: line, chip / block tag, diamond.
const FLOW_COLORS = [
  ['Orange', '#FF9500'],   // transition
  ['Green', '#34C759'],    // yes
  ['Red', '#FF3B30'],      // no
  ['Blue', '#4657A4'],     // IF chip
  ['Grey', '#9EA3AB']      // default line
];
const DASH = [4, 4];      // Toolkit dotted line
function mixRgb(a, b, t) { return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t }; }
// Chip colors for a tone: border = the tone, fill = the tone deepened toward the neutral dark card (#1F2124).
function toneColors(tone) {
  if (!tone || tone.toUpperCase() === '#4657A4') return { fill: CHIP_FILL, stroke: CHIP_STROKE };
  const c = hexToRgb(tone);
  return { fill: mixRgb(c, BLOCK_FILL, 0.62), stroke: c };
}
function applyTone(lab, tone) {
  const tc = toneColors(tone);
  const inner = lab && lab.type === 'GROUP' ? lab.children[0] : lab;
  if (!inner) return;
  const isBlock = inner.name === 'Block' || inner.name === 'Label · Block';
  const chip = isBlock ? inner.findOne(n => n.name === 'Tag') : inner;
  if (!chip) return;
  if (isBlock) {
    const ic = ifTagColors(tone);
    setPaints(chip, 'fills', [{ type: 'SOLID', color: ic.fill.color, opacity: ic.fill.opacity }]);
    if (ic.stroke) setPaints(chip, 'strokes', [{ type: 'SOLID', color: ic.stroke.color, opacity: ic.stroke.opacity }]);
    else if (chip.strokes && chip.strokes.length) chip.strokes = [];
    const tagTxt = chip.findOne ? chip.findOne(n => n.type === 'TEXT') : null;
    if (tagTxt) setPaints(tagTxt, 'fills', [{ type: 'SOLID', color: ic.text }]);
    return;
  }
  setPaints(chip, 'fills', [{ type: 'SOLID', color: tc.fill }]); setPaints(chip, 'strokes', [{ type: 'SOLID', color: tc.stroke }]);
}

const DEFAULTS = {
  path: 'elbow',        // elbow | curved | straight
  startCap: 'CIRCLE_FILLED',
  endCap: 'ARROW_EQUILATERAL',
  color: '#FF9500',     // default line: Toolkit orange (transition)
  width: 2,
  dashed: false,
  radius: 8,
  gap: 0,              // connectors always touch the frame edges
  startSide: 'auto',   // auto (shortest path) | top | right | bottom | left
  endSide: 'auto',     // auto (shortest path) | top | right | bottom | left
  routing: 'direct',   // direct (no obstacle detour) | avoid (route around frames)
  layerOrder: 'behind', // behind (z-index under frames) | front (above frames)
  labelPos: 'center',   // left | center | right | top | bottom (relative to the point on the line)
  labelStyle: 'chip',   // chip | block (IF decision card)
  tone: '#FF9500',      // '' = blue chip / grey line, or a FLOW_COLORS hex
  mode: 'chain',        // chain | fan
  auto: true,
  collapsed: false
};
const STYLE_KEYS = ['path', 'startCap', 'endCap', 'color', 'width', 'dashed', 'radius', 'gap', 'startSide', 'endSide', 'routing', 'layerOrder', 'labelPos', 'labelStyle', 'tone'];
const DEFAULT_PRESETS = [
  { id: 'primary', name: 'Primary', color: '#FF9500', dashed: false, path: 'elbow', startCap: 'CIRCLE_FILLED', endCap: 'ARROW_EQUILATERAL', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind', builtIn: true },
  { id: 'branch', name: 'Branch', color: '#FF9500', dashed: true, path: 'elbow', startCap: 'CIRCLE_FILLED', endCap: 'ARROW_EQUILATERAL', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind', builtIn: true },
  { id: 'subtle', name: 'Subtle', color: '#9EA3AB', dashed: true, path: 'elbow', startCap: 'CIRCLE_FILLED', endCap: 'ARROW_EQUILATERAL', width: 1.5, radius: 8, routing: 'direct', layerOrder: 'behind', builtIn: true },
  { id: 'yes', name: 'Success', color: '#34C759', dashed: false, path: 'elbow', startCap: 'CIRCLE_FILLED', endCap: 'ARROW_EQUILATERAL', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind', builtIn: true },
  { id: 'error', name: 'Error', color: '#FF3B30', dashed: true, path: 'elbow', startCap: 'CIRCLE_FILLED', endCap: 'ARROW_EQUILATERAL', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind', builtIn: true }
];
let presets = DEFAULT_PRESETS.slice();
// Mandatory quick-fill presets for connectors originating from a Branch ◆ diamond
const BRANCH_LABEL_PRESETS = [
  { text: 'Yes', color: '#34C759', dashed: false },
  { text: 'No', color: '#FF3B30', dashed: true },
  { text: 'Else', color: '#FF9500', dashed: true },
  { text: 'Success', color: '#34C759', dashed: false },
  { text: 'Failed', color: '#FF3B30', dashed: true },
  { text: 'Empty', color: '#FF9500', dashed: true },
  { text: 'Timeout', color: '#FF3B30', dashed: true }
];
function findBranchLabelPreset(text) {
  const key = String(text || '').trim().toLowerCase();
  if (!key) return null;
  for (let i = 0; i < BRANCH_LABEL_PRESETS.length; i++) {
    if (BRANCH_LABEL_PRESETS[i].text.toLowerCase() === key) return BRANCH_LABEL_PRESETS[i];
  }
  return null;
}
function pickNextBranchLabel(existingLabels) {
  const used = new Set((existingLabels || []).map(s => String(s || '').trim().toLowerCase()).filter(Boolean));
  const defaults = BRANCH_LABEL_PRESETS.slice(0, 3); // Yes -> No -> Else
  for (let i = 0; i < defaults.length; i++) {
    if (!used.has(defaults[i].text.toLowerCase())) return defaults[i];
  }
  return { text: 'Case ' + (used.size + 1), color: '#FF9500', dashed: true };
}
const RENDER_VERSION = 39;   // 39: visible edit channels and normalized manual offsets
const SAFE_CAPS = ['NONE', 'ROUND', 'SQUARE', 'ARROW_LINES', 'ARROW_EQUILATERAL'];

// === MODULE: src/02-store.js ===
// ---------- storage ----------
// Everything Freeflow knows lives in *shared* plugin data under the 'freeflow' namespace, so
// connectors drawn by Claude (through the Figma API, using this same engine) and by the
// plugin are the same objects. Old private plugin data is migrated on first read.
const NS = 'freeflow';
function gpd(n, k) {
  const v = n.getSharedPluginData(NS, k);
  if (v) return v;
  let old = '';
  try { old = n.getPluginData(k); } catch (e) { /* not available outside the plugin */ }
  if (old) { try { n.setSharedPluginData(NS, k, old); n.setPluginData(k, ''); } catch (e) { /* ignore */ } }
  return old;
}
function spd(n, k, v) {
  let cur = null;
  try { cur = n.getSharedPluginData(NS, k); } catch (e) { /* ignore */ }
  if (cur === v) return;   // unchanged — don't write (each write counts as a page change)
  n.setSharedPluginData(NS, k, v);
}
// Set paints / numbers / effects only when they differ, for the same reason.
function paintsEqual(cur, want) {
  if (!Array.isArray(cur) || cur.length !== want.length) return false;
  for (let i = 0; i < want.length; i++) {
    const a = cur[i], b = want[i];
    if (!a || a.type !== b.type || b.type !== 'SOLID' || a.visible === false) return false;
    if (Math.abs(a.color.r - b.color.r) > 1e-3 || Math.abs(a.color.g - b.color.g) > 1e-3 || Math.abs(a.color.b - b.color.b) > 1e-3) return false;
    if (Math.abs((a.opacity == null ? 1 : a.opacity) - (b.opacity == null ? 1 : b.opacity)) > 1e-3) return false;
  }
  return true;
}
function setPaints(n, prop, want) { try { if (paintsEqual(n[prop], want)) return; } catch (e) { /* mixed — just set */ } n[prop] = want; }
function setNum(n, prop, v) { try { if (n[prop] === v) return; } catch (e) { /* ignore */ } n[prop] = v; }
function setEffects(n, want) {
  try {
    const cur = n.effects, key = e => [e.type, e.visible !== false, e.radius, e.spread || 0, e.offset ? e.offset.x + ',' + e.offset.y : '', e.color ? [e.color.r, e.color.g, e.color.b, e.color.a].map(x => Math.round(x * 1000)).join(',') : ''].join('|');
    if (cur.length === want.length && cur.every((e, i) => key(e) === key(want[i]))) return;
  } catch (e) { /* ignore */ }
  n.effects = want;
}
function setDash(n, want) { try { const c = n.dashPattern || []; if (c.length === want.length && c.every((x, i) => Math.abs(x - want[i]) < 1e-6)) return; } catch (e) { /* ignore */ } n.dashPattern = want; }
function tagged(root, key) {
  const out = new Map();
  try { root.findAllWithCriteria({ sharedPluginData: { namespace: NS, keys: [key] } }).forEach(n => out.set(n.id, n)); } catch (e) { /* ignore */ }
  try { root.findAllWithCriteria({ pluginData: { keys: [key] } }).forEach(n => out.set(n.id, n)); } catch (e) { /* ignore */ }
  return Array.from(out.values());
}
function ffNotify(msg, opts) { try { figma.notify(msg, opts); } catch (e) { /* no toasts outside the plugin */ } }

let settings = Object.assign({}, DEFAULTS);
let order = [];                 // selection in click order
let lastPicked = null;          // id of the most recently clicked object
let selQueue = Promise.resolve();
let pendingLabel = '';          // label typed with no connector selected → used by the next connector
let lastConnectorId = null;     // most recently drawn connector — stays editable while its two objects are selected
let armedFrom = null;           // "Link from selection": the next object clicked becomes the target
let autoConnect = true;         // Shift-click connecting on/off (remembered between sessions)
let connectorIds = new Set();
let labelIds = new Set();
let overlayIds = new Set();
let leaderIds = new Set();
let overlayToConn = new Map();    // overlayId → connectorId (survives overlay deletion for self-heal)
let connChildren = new Map();     // connectorId → { labelId, startOverlayId, endOverlayId }
let diamondBlockIds = new Set();
const loadedFonts = new Set(); // "family|style" already loaded in this session
let batchDepth = 0;
let batchNodes = null;         // Map<id, node|null> valid for one refresh pass
let batchBoxes = null;         // Map<id, box|null> valid for one refresh pass
let batchFrames = null;        // Map<lcaId, Array<cachedFrame>> valid for one refresh pass
let batchData = null;          // Map<connectorId, parsedData> valid for one refresh pass (zero stale reads after Undo)
let endIndex = new Map();     // object id (an end, or a frame/section around an end) → connector ids
let byEnd = new Map();        // end object id → connector ids (direct ends only)
let indexedEnds = {};         // connector id → 'from|to' when it was indexed
let indexBuilt = false, indexDirty = true;
let pendingIds = new Set();   // connectors to re-check on the next refresh
let pendingManualEditIds = new Set(); // connectors manually resized / vector-edited by user
let pendingRehomeIds = new Set();     // connectors Figma dropped into another frame during a drag
let pendingHealIds = new Set();       // connectors whose overlay was moved/deleted and needs instant self-heal
let pendingRenameIds = new Set(); // connectors whose endpoint was renamed (lightweight name-only sync, no redraw)
let pendingAll = false;       // something structural happened (pasted line, undo) → rescan
let pendingDiamonds = new Set();
let orphanIds = new Set();    // lines waiting (hidden) for a lost end to come back
let deletedEndpointConnectors = new Set();
const overlayProjections = new Map(); // overlay ID → last projected geometry
const translationLags = new Map();    // connector ID → how far Figma's drag position is ahead of our last render
const GEOM_PROPS = new Set(['x', 'y', 'width', 'height', 'relativeTransform', 'rotation', 'parent', 'visible']);
const VECTOR_EDIT_PROPS = new Set(['x', 'y', 'width', 'height', 'size', 'relativeTransform', 'rotation', 'vectorNetwork']);
const restyledPages = new Set();
const linePts = new Map();    // connector id → its points (absolute), so new routes can keep clear of them
let tipIds = new Set();           // tooltip option groups on canvas (label style picker)
let tipNodes = [];
let tipLabel = null;              // the label the tooltip sits next to (it follows when moved)
let placeholderFor = null;        // connector whose label is a temporary "Label" placeholder
const PLACEHOLDER = 'Label';
let watchedPage = null;
let refreshTimer = null;
let refreshing = false;
let refreshAgain = false;

figma.skipInvisibleInstanceChildren = true;

// ---------- helpers ----------
function hexToRgb(hex) {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (isNaN(n) || h.length < 6) return { r: 0x9E / 255, g: 0xA3 / 255, b: 0xAB / 255 };
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}
function styleOf(s) { const o = {}; STYLE_KEYS.forEach(k => { o[k] = s[k]; }); return o; }
function alive(n) { return !!n && !n.removed; }
function readData(n) {
  if (!n) return null;
  if (batchData && batchData.has(n.id)) return batchData.get(n.id);
  try {
    const raw = gpd(n, KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (batchData) batchData.set(n.id, parsed);
    return parsed;
  } catch (e) { return null; }
}
function writeData(n, d) {
  if (batchData) batchData.set(n.id, d);
  spd(n, KEY, JSON.stringify(d));
  if (d && d.pts) linePts.set(n.id, d.pts);
  const k = d.from + '|' + d.to;
  if (indexedEnds[n.id] !== k) {   // new line, or an end changed → index the ends right away, frames around them on the next refresh
    indexedEnds[n.id] = k; indexDirty = true;
    [d.from, d.to].forEach(e => { [endIndex, byEnd].forEach(m => { let st = m.get(e); if (!st) m.set(e, st = new Set()); st.add(n.id); }); });
  }
}
// Explicit route changes (side, path type, direction) discard every manual adjustment.
function clearRouteAdjustments(d) {
  delete d.bendOffset;
  delete d.startOffset;
  delete d.endOffset;
  delete d.shift;
  delete d.verticalOffset;
  delete d.applied;
}
function beginBatch() {
  if (batchDepth === 0) {
    batchNodes = new Map();
    batchBoxes = new Map();
    batchFrames = new Map();
    batchData = new Map();
  }
  batchDepth++;
}
function endBatch() {
  if (batchDepth <= 0) return;
  batchDepth--;
  if (batchDepth === 0) {
    batchNodes = null;
    batchBoxes = null;
    batchFrames = null;
    batchData = null;
  }
}
async function getNodeCached(id) {
  if (!id) return null;
  if (batchNodes && batchNodes.has(id)) return batchNodes.get(id);
  const n = await figma.getNodeByIdAsync(id);
  if (batchNodes) batchNodes.set(id, n || null);
  return n;
}
async function prefetchNodes(ids) {
  const uniq = [];
  const seen = new Set();
  for (const id of ids) {
    if (!id || seen.has(id) || (batchNodes && batchNodes.has(id))) continue;
    seen.add(id);
    uniq.push(id);
  }
  if (!uniq.length) return;
  const nodes = await Promise.all(uniq.map(id => figma.getNodeByIdAsync(id)));
  if (batchNodes) {
    for (let i = 0; i < uniq.length; i++) batchNodes.set(uniq[i], nodes[i] || null);
  }
}
async function ensureFontLoaded(font) {
  if (!font || !font.family) return;
  const key = font.family + '|' + font.style;
  if (loadedFonts.has(key)) return;
  await figma.loadFontAsync(font);
  loadedFonts.add(key);
}
function setName(n, name) {
  if (alive(n) && n.name !== name) n.name = name;
}
function endpointLabel(n) {
  if (!alive(n)) return '';
  if (typeof topOf === 'function') {
    const top = topOf(n);
    if (top && top.id !== n.id && top.name) return top.name + '/' + n.name;
  }
  return n.name || '';
}
function formatConnectorName(fromName, toName) {
  const a = (fromName && typeof fromName === 'object') ? endpointLabel(fromName) : (fromName || 'Start');
  const b = (toName && typeof toName === 'object') ? endpointLabel(toName) : (toName || 'End');
  return '→ ' + (a || 'Start') + ' → ' + (b || 'End');
}
function formatLabelLayerName(kind, text) {
  const prefix = kind === 'block' ? 'Condition' : kind === 'diamond' ? 'Branch' : 'Label';
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean === PLACEHOLDER || clean === INLINE_PLACEHOLDER) return prefix;
  return prefix + ' · ' + (clean.length > 16 ? clean.slice(0, 16) + '…' : clean);
}
function ptsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].x !== b[i].x || a[i].y !== b[i].y) return false;
  }
  return true;
}
function connectorsAt(id) { return indexBuilt ? Array.from(byEnd.get(id) || []) : Array.from(connectorIds); }
async function rebuildIndex() {
  indexDirty = false;
  const ei = new Map(), be = new Map(), ie = {};
  const add = (m, k, cid) => { let st = m.get(k); if (!st) m.set(k, st = new Set()); st.add(cid); };
  const cids = Array.from(connectorIds);
  await prefetchNodes(cids);
  const items = [];
  const endIds = [];
  for (const cid of cids) {
    const v = await getNodeCached(cid);
    const d = alive(v) ? readData(v) : null;
    if (!d) continue;
    items.push({ cid, d });
    endIds.push(d.from, d.to);
  }
  await prefetchNodes(endIds);
  for (const { cid, d } of items) {
    ie[cid] = d.from + '|' + d.to;
    for (const e of [d.from, d.to]) {
      add(be, e, cid); add(ei, e, cid);
      const n = await getNodeCached(e);
      if (alive(n)) for (const p of ancestors(n)) add(ei, p.id, cid);
    }
  }
  endIndex = ei; byEnd = be; indexedEnds = ie; indexBuilt = true;
}
function isConnector(n) {
  if (!alive(n)) return false;
  if (connectorIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, KEY) !== ''; } catch (e) { return false; }
}
function isLabel(n) {
  if (!alive(n)) return false;
  if (labelIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, LABEL_KEY) !== ''; } catch (e) { return false; }
}
function isOverlay(n) {
  if (!alive(n)) return false;
  if (overlayIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, OVERLAY_KEY) !== ''; } catch (e) { return false; }
}
function isLeader(n) {
  if (!alive(n)) return false;
  if (leaderIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, LEADER_KEY) !== ''; } catch (e) { return false; }
}
function isTip(n) {
  if (!alive(n)) return false;
  if (tipIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, TIP_KEY) !== ''; } catch (e) { return false; }
}
function isDiamond(n) {
  if (!alive(n)) return false;
  if (diamondIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, DIAMOND_KEY) !== ''; } catch (e) { return false; }
}
function isDiamondBlock(n) {
  if (!alive(n)) return false;
  if (diamondBlockIds.has(n.id)) return true;
  if (indexBuilt) return false;
  try { return gpd(n, BLOCK_FOR_KEY) !== ''; } catch (e) { return false; }
}
// Diamonds are normal connectable objects; their block statements are not.
function isOurs(n) {
  if (!alive(n)) return false;
  if (connectorIds.has(n.id) || labelIds.has(n.id) || overlayIds.has(n.id) || leaderIds.has(n.id) || tipIds.has(n.id) || diamondBlockIds.has(n.id)) return true;
  if (indexBuilt) return isLabelPart(n);
  return isConnector(n) || isLabel(n) || isOverlay(n) || isLeader(n) || isTip(n) || isDiamondBlock(n) || isLabelPart(n);
}
function isLabelPart(n) {
  let p = n && n.parent;
  while (p && p.type !== 'PAGE') {
    if (labelIds.has(p.id) || tipIds.has(p.id) || diamondBlockIds.has(p.id)) return true;
    if (!indexBuilt && (isLabel(p) || isTip(p) || isDiamondBlock(p))) return true;
    p = p.parent;
  }
  return false;
}
// The editable text in a label (chip: its only text; block: the question, not the IF tag).
function labelTextNode(lab) {
  if (!lab || !lab.findOne) return lab && lab.type === 'TEXT' ? lab : null;
  return lab.findOne(n => n.type === 'TEXT' && n.name === 'Label text') || lab.findOne(n => n.type === 'TEXT');
}
function box(n) {
  if (!n) return null;
  if (batchBoxes && batchBoxes.has(n.id)) return batchBoxes.get(n.id);
  const b = n.absoluteBoundingBox;
  const r = b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
  if (batchBoxes) batchBoxes.set(n.id, r);
  return r;
}
function sigOf(A, B) {
  const r = v => Math.round(v * 10) / 10;
  return [A.x, A.y, A.w, A.h, B.x, B.y, B.w, B.h].map(r).join(',');
}
function parentOffset(p) {
  if (!p || p.type === 'PAGE') return { x: 0, y: 0 };
  const t = p.absoluteTransform;
  return { x: t[0][2], y: t[1][2] };
}

// ============================================================================
// Deep Module: ConnectorRepository (Single Seam for node registries, echo guard & cleanup)
// ============================================================================
function hasVectorTransformDistortion(node) {
  const t = node.relativeTransform;
  if (!t) return false;
  const eps = 1e-4;
  return Math.abs(t[0][0] - 1) > eps || Math.abs(t[1][1] - 1) > eps ||
    Math.abs(t[0][1]) > eps || Math.abs(t[1][0]) > eps;
}

function overlayProjection(node) {
  const network = node.vectorNetwork;
  return JSON.stringify([
    node.parent.id, node.x, node.y, node.relativeTransform, node.visible,
    network.vertices.map(p => [p.x, p.y]),
    (network.segments || []).map(s => [s.start, s.end, s.tangentStart, s.tangentEnd])
  ]);
}

const ConnectorRepository = {
  translationLag(id) {
    return translationLags.get(id) || null;
  },
  setTranslationLag(id, lag) {
    if (lag && (Math.abs(lag.x) > 0.5 || Math.abs(lag.y) > 0.5)) translationLags.set(id, lag);
    else translationLags.delete(id);
  },
  recordOverlayProjection(node) {
    overlayProjections.set(node.id, overlayProjection(node));
  },
  matchesOverlayProjection(node) {
    const last = overlayProjections.get(node.id);
    return last !== undefined && last === overlayProjection(node);
  },
  registerOverlay(overlayId, connectorId) {
    if (!overlayId) return;
    overlayIds.add(overlayId);
    if (connectorId) overlayToConn.set(overlayId, connectorId);
  },
  unregisterOverlay(overlayId) {
    if (!overlayId) return;
    overlayProjections.delete(overlayId);
    overlayIds.delete(overlayId);
    overlayToConn.delete(overlayId);
  },
  ownerOfOverlay(overlayId) {
    return overlayId ? (overlayToConn.get(overlayId) || null) : null;
  },
  registerLeader(leaderId) {
    if (leaderId) leaderIds.add(leaderId);
  },
  unregisterLeader(leaderId) {
    if (!leaderId) return;
    leaderIds.delete(leaderId);
  },
  syncChildren(connectorId, d) {
    if (!connectorId || !d) return;
    connChildren.set(connectorId, {
      labelId: d.labelId || null,
      leaderId: d.leaderId || null,
      startOverlayId: d.startOverlayId || null,
      endOverlayId: d.endOverlayId || null
    });
  },
  noteEndpointDeletion(ids) {
    ids.forEach(id => deletedEndpointConnectors.add(id));
  },
  takeEndpointDeletions() {
    const ids = deletedEndpointConnectors;
    deletedEndpointConnectors = new Set();
    return ids;
  },
  hasMissingArtifacts(id, d) {
    return (d.startOverlayId && this.ownerOfOverlay(d.startOverlayId) !== id) ||
      (d.endOverlayId && this.ownerOfOverlay(d.endOverlayId) !== id) ||
      !!(d.labelId && !labelIds.has(d.labelId)) ||
      !!(d.leaderId && !leaderIds.has(d.leaderId));
  },
  hasBoxDrifted(v, d, tol) {
    if (!alive(v) || !d || !Array.isArray(d.mainBox)) return false;
    const t = tol != null ? tol : 2;
    const off = parentOffset(v.parent);
    return hasVectorTransformDistortion(v) || Math.abs((off.x + v.x) - d.mainBox[0]) > t ||
      Math.abs((off.y + v.y) - d.mainBox[1]) > t ||
      Math.abs(v.width - d.mainBox[2]) > t ||
      Math.abs(v.height - d.mainBox[3]) > t;
  },
  cleanupConnectorArtifacts(connectorId, d) {
    const ch = connChildren.get(connectorId) || (d ? {
      labelId: d.labelId || null,
      leaderId: d.leaderId || null,
      startOverlayId: d.startOverlayId || null,
      endOverlayId: d.endOverlayId || null
    } : null);
    connChildren.delete(connectorId);
    connectorIds.delete(connectorId);
    translationLags.delete(connectorId);
    orphanIds.delete(connectorId);
    deletedEndpointConnectors.delete(connectorId);
    linePts.delete(connectorId);
    if (batchData) batchData.delete(connectorId);
    if (!ch) return;
    if (ch.labelId) {
      const lid = ch.labelId;
      labelIds.delete(lid);
      figma.getNodeByIdAsync(lid).then(l => { if (alive(l)) l.remove(); }).catch(() => {});
    }
    if (ch.leaderId) {
      const ldid = ch.leaderId;
      this.unregisterLeader(ldid);
      figma.getNodeByIdAsync(ldid).then(ld => { if (alive(ld)) ld.remove(); }).catch(() => {});
    }
    for (const oid of [ch.startOverlayId, ch.endOverlayId]) {
      if (!oid) continue;
      this.unregisterOverlay(oid);
      figma.getNodeByIdAsync(oid).then(ov => { if (alive(ov)) ov.remove(); }).catch(() => {});
    }
  }
};

// === MODULE: src/03-routing.js ===
// ---------- routing ----------
// Connectors always attach at the midpoint of a side: left, top, right or bottom center.
const SIDES = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
const SIDE_NAMES = ['top', 'right', 'bottom', 'left'];
const STUB = 16;

function sidePoint(R, side, gap) {
  const d = SIDES[side];
  const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
  const x = side === 'left' ? R.x : side === 'right' ? R.x + R.w : cx;
  const y = side === 'top' ? R.y : side === 'bottom' ? R.y + R.h : cy;
  return { x: x + d.x * gap, y: y + d.y * gap };
}

function autoSides(A, B) {
  const acx = A.x + A.w / 2, acy = A.y + A.h / 2;
  const bcx = B.x + B.w / 2, bcy = B.y + B.h / 2;
  const gapX = Math.max(B.x - (A.x + A.w), A.x - (B.x + B.w));
  const gapY = Math.max(B.y - (A.y + A.h), A.y - (B.y + B.h));
  let horiz;
  if (gapX > 0 && gapY > 0) horiz = gapX >= gapY;
  else if (gapX > 0) horiz = true;
  else if (gapY > 0) horiz = false;
  else horiz = Math.abs(bcx - acx) >= Math.abs(bcy - acy);
  if (horiz) return bcx >= acx ? ['right', 'left'] : ['left', 'right'];
  return bcy >= acy ? ['bottom', 'top'] : ['top', 'bottom'];
}

// Pick the side of R that best faces point P (used when only one side is fixed).
function facingSide(R, P, gap) {
  let best = 'top', bestScore = Infinity;
  SIDE_NAMES.forEach(side => {
    const q = sidePoint(R, side, gap), d = SIDES[side];
    const dist = Math.hypot(P.x - q.x, P.y - q.y);
    const facing = (P.x - q.x) * d.x + (P.y - q.y) * d.y;   // >0 means P is in front of this side
    const score = dist - (facing > 0 ? facing * 0.5 : 0) + (facing < 0 ? 10000 : 0);
    if (score < bestScore) { bestScore = score; best = side; }
  });
  return best;
}

function resolveSides(A, B, s, gap) {
  const fs = SIDES[s.startSide] ? s.startSide : null;
  const fe = SIDES[s.endSide] ? s.endSide : null;
  if (fs && fe) return [fs, fe];
  if (!fs && !fe) return autoSides(A, B);
  if (fs) return [fs, facingSide(B, sidePoint(A, fs, gap + STUB), gap)];
  return [facingSide(A, sidePoint(B, fe, gap + STUB), gap), fe];
}

function swapXY(p) { return { x: p.y, y: p.x }; }
function swapBox(R) { return { x: R.y, y: R.x, w: R.h, h: R.w }; }

// Dynamic spacing tiers: roomy when few lines share a corridor, compact smoothly as density grows.
function computeHorizontalPitch(conflictCount, strokeWidth) {
  const w = Math.max(1, Number(strokeWidth) || 2);
  const tier = conflictCount <= 1 ? 24 : conflictCount <= 3 ? 18 : 14;
  return Math.max(tier, Math.round(w * 5));
}

function computeVerticalStemPitch(gapWidth, conflictCount, strokeWidth) {
  const w = Math.max(1, Number(strokeWidth) || 2);
  const minPitch = Math.max(16, Math.round(w * 5));
  const ideal = Math.floor(Math.max(0, gapWidth) / (Math.max(1, conflictCount) + 2));
  return Math.max(minPitch, Math.min(28, ideal));
}

// Check if vertical line at x over [y1, y2] collides with any vertical segment in `others`.
function hasVertOverlap(x, y1, y2, others, minGap) {
  if (!others || !others.length) return false;
  const tol = minGap || 12;
  const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 1) continue;
      if (Math.abs(a.x - x) < tol && Math.max(lo, Math.min(a.y, b.y)) < Math.min(hi, Math.max(a.y, b.y)) - 2) return true;
    }
  }
  return false;
}

// Count existing vertical stems inside [lo, hi] that overlap [y1, y2].
function countVertInGap(lo, hi, y1, y2, others) {
  if (!others || !others.length) return 0;
  const yLo = Math.min(y1, y2), yHi = Math.max(y1, y2);
  let count = 0;
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 1) continue;
      if (a.x >= lo && a.x <= hi && Math.max(yLo, Math.min(a.y, b.y)) < Math.min(yHi, Math.max(a.y, b.y)) - 2) {
        count++; break;
      }
    }
  }
  return count;
}

// Check if horizontal line at y over [x1, x2] collides with any horizontal segment in `others`.
// `minOverlapLen` prevents adding extra bends for tiny short overlaps near a frame entrance.
function hasHorizOverlap(y, x1, x2, others, minGap, minOverlapLen) {
  if (!others || !others.length) return false;
  const tol = minGap || 6;
  const needLen = minOverlapLen != null ? minOverlapLen : 8;
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.y - b.y) > 1) continue;
      const ov = Math.min(hi, Math.max(a.x, b.x)) - Math.max(lo, Math.min(a.x, b.x));
      if (Math.abs(a.y - y) < tol && ov > needLen) return true;
    }
  }
  return false;
}

// Count existing horizontal segments sharing the same corridor (±72px around targetY) over [x1, x2].
function countHorizInCorridor(targetY, x1, x2, others) {
  if (!others || !others.length) return 0;
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  let count = 0;
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.y - b.y) > 1) continue;
      if (Math.abs(a.y - targetY) <= 72 && Math.max(lo, Math.min(a.x, b.x)) < Math.min(hi, Math.max(a.x, b.x)) - 8) {
        count++; break;
      }
    }
  }
  return count;
}

// Cached AABB for a polyline array (computed once per polyline, reused across all peer checks)
function getPtsBox(pts) {
  if (!pts || !pts.length) return null;
  if (pts._bb) return pts._bb;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const bb = { minX, maxX, minY, maxY };
  pts._bb = bb;
  return bb;
}

// Pick a visible X for the vertical bend (never hidden under a middle frame) with gap-aware dynamic pitch.
function pickVisibleStemX(p0, p3, da, midFrames, others, strokeWidth) {
  let lo = Math.min(p0.x, p3.x) + 16, hi = Math.max(p0.x, p3.x) - 16;
  let mx = (p0.x + p3.x) / 2;
  const xMin = Math.min(p0.x, p3.x), xMax = Math.max(p0.x, p3.x);
  const yLo = Math.min(p0.y, p3.y), yHi = Math.max(p0.y, p3.y);
  let firstBlocker = null;
  let insideBlocker = false;
  if (midFrames && midFrames.length) {
    for (let i = 0; i < midFrames.length; i++) {
      const F = midFrames[i];
      if (!F || F.w <= 0 || F.h <= 0) continue;
      if (F.x + F.w <= xMin + 4 || F.x >= xMax - 4 || F.y >= yHi + 8 || F.y + F.h <= yLo - 8) continue;
      if (mx >= F.x - 8 && mx <= F.x + F.w + 8) insideBlocker = true;
      if (!firstBlocker || (da.x > 0 ? F.x < firstBlocker.x : (F.x + F.w) > (firstBlocker.x + firstBlocker.w))) {
        firstBlocker = F;
      }
    }
    if (insideBlocker && firstBlocker) {
      if (da.x > 0) {
        if (firstBlocker.x > p0.x + 20) { lo = p0.x + 16; hi = firstBlocker.x - 16; mx = (p0.x + firstBlocker.x) / 2; }
      } else {
        if (firstBlocker.x + firstBlocker.w < p0.x - 20) { lo = firstBlocker.x + firstBlocker.w + 16; hi = p0.x - 16; mx = (firstBlocker.x + firstBlocker.w + p0.x) / 2; }
      }
    }
  }
  if (!others || !others.length) return mx;

  // Single-pass extraction of local vertical segments inside [lo - 32, hi + 32] overlapping [yLo, yHi]
  const scanLo = lo - 32, scanHi = hi + 32;
  const gapLo = lo - 16, gapHi = hi + 16;
  const localV = [];
  let vCount = 0;
  for (let o = 0; o < others.length; o++) {
    const pts = others[o];
    if (!pts || pts.length < 2) continue;
    const bb = getPtsBox(pts);
    if (bb.maxX < scanLo || bb.minX > scanHi || bb.maxY <= yLo + 2 || bb.minY >= yHi - 2) continue;
    let countedLine = false;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 1) continue;
      const vx = a.x;
      if (vx < scanLo || vx > scanHi) continue;
      const sy1 = a.y < b.y ? a.y : b.y;
      const sy2 = a.y < b.y ? b.y : a.y;
      if ((yLo > sy1 ? yLo : sy1) < (yHi < sy2 ? yHi : sy2) - 2) {
        localV.push(vx);
        if (!countedLine && vx >= gapLo && vx <= gapHi) { vCount++; countedLine = true; }
      }
    }
  }
  if (!localV.length) return mx;

  const gapW = Math.max(0, hi - lo);
  const pitch = computeVerticalStemPitch(gapW, vCount, strokeWidth);
  const strictTol = Math.max(6, Math.round((strokeWidth || 2) * 3));
  const candTol = Math.max(8, Math.floor(pitch * 0.75));
  const hitsLocal = (x, tol) => {
    for (let i = 0; i < localV.length; i++) if (Math.abs(localV[i] - x) < tol) return true;
    return false;
  };
  if (hitsLocal(mx, strictTol)) {
    for (let k = 1; k <= 6; k++) {
      const c1 = mx + k * pitch;
      if (c1 >= lo && c1 <= hi && !hitsLocal(c1, candTol)) return c1;
      const c2 = mx - k * pitch;
      if (c2 >= lo && c2 <= hi && !hitsLocal(c2, candTol)) return c2;
    }
  }
  return mx;
}

// Pick a non-overlapping horizontal lane Y with dynamic tiered pitch (24 / 18 / 14px).
// Only offsets when truly stacked (< 6px) over a long corridor (> 60px) to avoid unnecessary zigzags.
function pickFreeLaneY(targetY, x1, x2, others, strokeWidth) {
  if (!others || !others.length) return targetY;
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  if (hi - lo <= 60) return targetY;
  const strictTol = Math.max(6, Math.round((strokeWidth || 2) * 3));
  const maxRange = 180; // covers 6 * maxPitch(28) + tol

  // Single-pass extraction of nearby horizontal segments overlapping [lo, hi]
  const localH = [];
  let hasStrict = false;
  let hCount = 0;
  for (let o = 0; o < others.length; o++) {
    const pts = others[o];
    if (!pts || pts.length < 2) continue;
    const bb = getPtsBox(pts);
    if (bb.maxX <= lo + 8 || bb.minX >= hi - 8 || bb.maxY < targetY - maxRange || bb.minY > targetY + maxRange) continue;
    let countedLine = false;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.y - b.y) > 1) continue;
      const dy = Math.abs(a.y - targetY);
      if (dy > maxRange) continue;
      const sx1 = a.x < b.x ? a.x : b.x;
      const sx2 = a.x < b.x ? b.x : a.x;
      const ov = (hi < sx2 ? hi : sx2) - (lo > sx1 ? lo : sx1);
      if (ov <= 8) continue;
      localH.push({ y: a.y, ov });
      if (dy < strictTol && ov > 60) hasStrict = true;
      if (!countedLine && dy <= 72) { hCount++; countedLine = true; }
    }
  }
  if (!hasStrict) return targetY;

  const pitch = computeHorizontalPitch(hCount, strokeWidth);
  const candTol = Math.max(8, Math.floor(pitch * 0.75));
  const hitsLocal = cand => {
    for (let i = 0; i < localH.length; i++) {
      if (localH[i].ov > 12 && Math.abs(localH[i].y - cand) < candTol) return true;
    }
    return false;
  };
  for (let k = 1; k <= 6; k++) {
    const c1 = targetY + k * pitch;
    if (!hitsLocal(c1)) return c1;
    const c2 = targetY - k * pitch;
    if (!hitsLocal(c2)) return c2;
  }
  return targetY;
}

// Both ends horizontal (exit dir da.x, entry-side normal db.x).
function routeHH(p0, p3, da, db, A, B, gap, midFrames, others, strokeWidth) {
  const off = gap + STUB;
  if (da.x === -db.x && (p3.x - p0.x) * da.x > 0) {            // facing each other
    const mx = pickVisibleStemX(p0, p3, da, midFrames, others, strokeWidth);
    const laneY = pickFreeLaneY(p3.y, mx, p3.x, others, strokeWidth);
    if (Math.abs(p0.y - p3.y) < 0.5 && Math.abs(laneY - p3.y) < 0.5) return [p0, p3];
    if (Math.abs(laneY - p3.y) < 0.5) {
      return [p0, { x: mx, y: p0.y }, { x: mx, y: p3.y }, p3];
    }
    const endGapX = da.x > 0 ? Math.max(mx + 16, p3.x - 24) : Math.min(mx - 16, p3.x + 24);
    return [p0, { x: mx, y: p0.y }, { x: mx, y: laneY }, { x: endGapX, y: laneY }, { x: endGapX, y: p3.y }, p3];
  }
  if (da.x === db.x) {                                           // same direction → U shape
    const X = da.x > 0 ? Math.max(p0.x, p3.x) + STUB : Math.min(p0.x, p3.x) - STUB;
    // Would a horizontal run cross the other box? Then detour above/below both.
    const blocks = (R, y, x1, x2) => y > R.y - gap && y < R.y + R.h + gap &&
      Math.max(R.x, Math.min(x1, x2)) < Math.min(R.x + R.w, Math.max(x1, x2));
    if (blocks(B, p0.y, p0.x, X) || blocks(A, p3.y, p3.x, X)) {
      const below = Math.max(A.y + A.h, B.y + B.h) + off;
      const above = Math.min(A.y, B.y) - off;
      const my = Math.abs(below - p0.y) <= Math.abs(p0.y - above) ? below : above;
      const s0x = p0.x + da.x * STUB;
      return [p0, { x: s0x, y: p0.y }, { x: s0x, y: my }, { x: X, y: my }, { x: X, y: p3.y }, p3];
    }
    return [p0, { x: X, y: p0.y }, { x: X, y: p3.y }, p3];
  }
  // Facing but behind each other → go around
  const s0x = p0.x + da.x * STUB, s3x = p3.x + db.x * STUB;
  let my = (p0.y + p3.y) / 2;
  const inside = R => my > R.y - off && my < R.y + R.h + off;
  if (inside(A) || inside(B)) {
    const below = Math.max(A.y + A.h, B.y + B.h) + off;
    const above = Math.min(A.y, B.y) - off;
    my = Math.abs(below - my) <= Math.abs(my - above) ? below : above;
  }
  return [p0, { x: s0x, y: p0.y }, { x: s0x, y: my }, { x: s3x, y: my }, { x: s3x, y: p3.y }, p3];
}

// Horizontal exit, vertical entry.
function routeHV(p0, p3, da, db) {
  const c = { x: p3.x, y: p0.y };
  if ((c.x - p0.x) * da.x > 0 && (c.y - p3.y) * db.y > 0) return [p0, c, p3];   // clean L
  const s0 = { x: p0.x + da.x * STUB, y: p0.y };
  const s3 = { x: p3.x, y: p3.y + db.y * STUB };
  return [p0, s0, { x: s0.x, y: s3.y }, s3, p3];
}

function simplify(pts) {
  const out = [];
  pts.forEach(p => {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) return;
    out.push(p);
  });
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01)) out.splice(i, 1);
  }
  return out;
}

// Move point P straight out along direction d until it reaches the edge of box R.
function pushToEdge(P, d, R) {
  if (d.x > 0) return { x: Math.max(P.x, R.x + R.w), y: P.y };
  if (d.x < 0) return { x: Math.min(P.x, R.x), y: P.y };
  if (d.y > 0) return { x: P.x, y: Math.max(P.y, R.y + R.h) };
  return { x: P.x, y: Math.min(P.y, R.y) };
}

// ---------- frame-aware elbow routing ----------
// Rule: a line gets out of the frame it starts in the fastest way, and stays out of other
// frames unless that frame holds the thing it's going to. Done as a cheapest-path search on a
// grid built from the frame edges: distance inside the start frame costs 6×, inside the target's
// frame 1.5×, inside any other frame 60× (so it goes around), and each bend ~24px.
const ROUTE_CLEAR = 24;   // keep lines this far off other frames' edges
const BEND_COST = 24;
const ZONE_ESCAPE = 6, ZONE_ENTER = 1.5, ZONE_FOREIGN = 60, ZONE_BLOCK = 1000;
const DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
function dirIndex(d) { return d.x > 0 ? 0 : d.y > 0 ? 1 : d.x < 0 ? 2 : 3; }
function strictlyIn(P, R) { return P.x > R.x + 0.5 && P.x < R.x + R.w - 0.5 && P.y > R.y + 0.5 && P.y < R.y + R.h - 0.5; }

// Other lines are lanes: running on top of one (or closer than LANE) costs extra, and the grid
// gets lanes LANE px either side of every nearby line, so a new line runs alongside instead.
const LANE = 8, OVERLAP_W = 8, CROSS_COST = 40;   // crossing a line is fine but not free: prefer the inside turn
function gridRoute(p0, p3, da, db, A, B, frames, others) {
  const s0 = { x: p0.x + da.x * STUB, y: p0.y + da.y * STUB };
  const s3 = { x: p3.x + db.x * STUB, y: p3.y + db.y * STUB };
  const zones = [];
  const add = (R, endpointBox) => {
    if (!R || !(R.w > 0) || !(R.h > 0)) return;
    const c0 = strictlyIn(p0, R), c3 = strictlyIn(p3, R);
    const soft = !endpointBox && !c0 && !c3 && R.cost != null;   // e.g. another line's label: go around, but no big detour
    const w = c0 && c3 ? 1 : c0 ? ZONE_ESCAPE : c3 ? ZONE_ENTER : endpointBox ? ZONE_BLOCK : soft ? R.cost : ZONE_FOREIGN;
    if (w === 1) return;
    const pad = soft ? (R.clear || 0) : w === ZONE_BLOCK ? STUB : ROUTE_CLEAR;   // runs along an edge count as inside it
    zones.push({ x: R.x - pad + 1, y: R.y - pad + 1, x2: R.x + R.w + pad - 1, y2: R.y + R.h + pad - 1, w, R, pad, soft });
  };
  add(A, true); add(B, true);
  (frames || []).forEach(R => add(R, false));

  const xs = [s0.x, s3.x], ys = [s0.y, s3.y];
  zones.forEach(z => {
    const R = z.R, p = z.pad;
    xs.push(R.x, R.x + R.w, R.x - p, R.x + R.w + p, R.x - ROUTE_CLEAR, R.x + R.w + ROUTE_CLEAR);
    ys.push(R.y, R.y + R.h, R.y - p, R.y + R.h + p, R.y - ROUTE_CLEAR, R.y + R.h + ROUTE_CLEAR);
  });
  const hseg = [], vseg = [];   // nearby segments of other lines
  if (others && others.length) {
    const M = 600, rx = Math.min(p0.x, p3.x) - M, rx2 = Math.max(p0.x, p3.x) + M, ry = Math.min(p0.y, p3.y) - M, ry2 = Math.max(p0.y, p3.y) + M;
    others.forEach(pts => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.max(a.x, b.x) < rx || Math.min(a.x, b.x) > rx2 || Math.max(a.y, b.y) < ry || Math.min(a.y, b.y) > ry2) continue;
        if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 0.5) { hseg.push({ c: a.y, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) }); ys.push(a.y - LANE, a.y + LANE); }
        else if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 0.5) { vseg.push({ c: a.x, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) }); xs.push(a.x - LANE, a.x + LANE); }
      }
    });
  }
  // crossing: this step runs across a segment of another line (perpendicular)
  const crossCost = (perp, c, lo, hi) => {
    let n = 0;
    for (const g of perp) if (g.c > lo + 0.01 && g.c < hi - 0.01 && c > g.lo + 0.01 && c < g.hi - 0.01) n++;
    return n * CROSS_COST;
  };
  const overlapCost = (segs, c, lo, hi) => {
    let o = 0;
    for (const g of segs) if (Math.abs(g.c - c) < LANE - 0.5) { const ov = Math.min(hi, g.hi) - Math.max(lo, g.lo); if (ov > 0.5) o += ov; }
    return o * OVERLAP_W;
  };
  const uniq = a => { a.sort((m, n) => m - n); const o = []; a.forEach(v => { if (!o.length || v - o[o.length - 1] > 0.01) o.push(v); }); return o; };
  const mids = a => { const o = []; for (let i = 0; i < a.length; i++) { o.push(a[i]); if (i < a.length - 1 && a[i + 1] - a[i] > 3 * ROUTE_CLEAR) o.push((a[i] + a[i + 1]) / 2); } return o; };
  const X = mids(uniq(xs)), Y = mids(uniq(ys));
  const nx = X.length, ny = Y.length;
  if (nx * ny > 20000) return null;   // too big to search quickly — fall back to the simple route
  const ix0 = X.indexOf(s0.x), iy0 = Y.indexOf(s0.y), ix3 = X.indexOf(s3.x), iy3 = Y.indexOf(s3.y);
  if (ix0 < 0 || iy0 < 0 || ix3 < 0 || iy3 < 0) return null;

  // Outside every frame, cost rises gently the closer the line runs to a frame, so it takes
  // the middle of a gap rather than hugging one side.
  const NEAR = 160;
  const weightAt = (x, y) => {
    let w = 1, dmin = Infinity;
    for (const z of zones) {
      if (x > z.x && x < z.x2 && y > z.y && y < z.y2) { if (z.w > w) w = z.w; continue; }
      if (z.w === ZONE_BLOCK || z.soft) continue;
      const dx = Math.max(z.R.x - x, 0, x - (z.R.x + z.R.w)), dy = Math.max(z.R.y - y, 0, y - (z.R.y + z.R.h));
      const dd = Math.max(dx, dy); if (dd < dmin) dmin = dd;
    }
    if (w === 1 && dmin < NEAR) w = 1 + 0.1 * (1 - dmin / NEAR);
    return w;
  };
  const hW = new Float64Array((nx - 1) * ny).fill(-1), vW = new Float64Array(nx * (ny - 1)).fill(-1);
  const edgeCost = (i, j, d) => {   // cost of one step from grid node (i,j) in direction d
    if (d === 0 || d === 2) { const a = d === 0 ? i : i - 1; const k = a * ny + j; if (hW[k] < 0) hW[k] = (X[a + 1] - X[a]) * weightAt((X[a] + X[a + 1]) / 2, Y[j]) + overlapCost(hseg, Y[j], X[a], X[a + 1]) + crossCost(vseg, Y[j], X[a], X[a + 1]); return hW[k]; }
    const b = d === 1 ? j : j - 1; const k = i * (ny - 1) + b; if (vW[k] < 0) vW[k] = (Y[b + 1] - Y[b]) * weightAt(X[i], (Y[b] + Y[b + 1]) / 2) + overlapCost(vseg, X[i], Y[b], Y[b + 1]) + crossCost(hseg, X[i], Y[b], Y[b + 1]); return vW[k];
  };

  // Dijkstra over (node, heading)
  const N = nx * ny * 4, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];   // [cost, state]
  const push = (c, st) => { heap.push([c, st]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const sid = (i, j, d) => ((i * ny + j) << 2) | d;
  const start = sid(ix0, iy0, dirIndex(da)); dist[start] = 0; push(0, start);
  const arriveDir = dirIndex({ x: -db.x, y: -db.y });
  let best = -1, bestCost = Infinity;
  while (heap.length) {
    const [c, st] = pop();
    if (c > dist[st] || c >= bestCost) continue;
    const d = st & 3, node = st >> 2, i = Math.floor(node / ny), j = node % ny;
    if (i === ix3 && j === iy3) {
      const fin = c + (d === arriveDir ? 0 : (d === (arriveDir + 2) % 4 ? 3 * BEND_COST : BEND_COST));
      if (fin < bestCost) { bestCost = fin; best = st; }
      continue;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d + 2) % 4) continue;   // no U-turns in place
      const ni = i + DIRS[nd].x, nj = j + DIRS[nd].y;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const nc = c + edgeCost(i, j, nd) + (nd === d ? 0 : BEND_COST);
      const ns = sid(ni, nj, nd);
      if (nc < dist[ns]) { dist[ns] = nc; prev[ns] = st; push(nc, ns); }
    }
  }
  if (best < 0) return null;
  const path = [];
  for (let st = best; st >= 0; st = prev[st]) { const node = st >> 2; path.push({ x: X[Math.floor(node / ny)], y: Y[node % ny] }); }
  path.reverse();
  return simplify([p0].concat(path, [p3]));
}

// EA / EB: the outermost frames around each end that don't also contain the other end.
// The line leaves EA (and enters EB) straight before it bends, so a button inside a
// phone screen runs out of the screen first instead of bending inside it.
function route(A, B, s, EA, EB, frames, others) {
  const gap = 0;   // always run fully to the edge of the frames
  EA = EA || A; EB = EB || B;
  const sides = resolveSides(A, B, s, gap);
  const sa = sides[0], sb = sides[1];
  let p0 = sidePoint(A, sa, gap), p3 = sidePoint(B, sb, gap);
  // several lines on the same side of one object are spread along it (see slotOffset)
  const along = (P, side, o) => !o ? P : (side === 'left' || side === 'right') ? { x: P.x, y: P.y + o } : { x: P.x + o, y: P.y };
  p0 = along(p0, sa, s._o0); p3 = along(p3, sb, s._o3);
  const da = SIDES[sa], db = SIDES[sb];

  if (s.path === 'straight') {
    return { verts: [p0, p3], segs: [{ start: 0, end: 1 }], mid: { x: (p0.x + p3.x) / 2, y: (p0.y + p3.y) / 2 }, midDir: { x: p3.x - p0.x, y: p3.y - p0.y }, sides };
  }

  if (s.path === 'curved') {
    const dist = Math.hypot(p3.x - p0.x, p3.y - p0.y);
    const k = Math.max(24, Math.min(dist * 0.5, 240));
    const t0 = { x: da.x * k, y: da.y * k };
    const t1 = { x: db.x * k, y: db.y * k };
    const c1 = { x: p0.x + t0.x, y: p0.y + t0.y }, c2 = { x: p3.x + t1.x, y: p3.y + t1.y };
    const mid = { x: (p0.x + 3 * c1.x + 3 * c2.x + p3.x) / 8, y: (p0.y + 3 * c1.y + 3 * c2.y + p3.y) / 8 };
    const midDir = { x: p3.x + c2.x - c1.x - p0.x, y: p3.y + c2.y - c1.y - p0.y };
    return { verts: [p0, p3], segs: [{ start: 0, end: 1, tangentStart: t0, tangentEnd: t1 }], mid, midDir, sides };
  }

  // elbow — frame-aware route when we know the frames around the line
  if (frames) {
    const fr = frames.concat([EA, EB]);
    const smart = gridRoute(p0, p3, da, db, A, B, fr, others) || (others && others.length ? gridRoute(p0, p3, da, db, A, B, fr, null) : null);
    if (smart) {
      const { verts: adjusted, bendOffset } = applyBendOffset(smart, s._bendOffset, sides, EA, EB, frames);
      const segs = [];
      for (let i = 0; i < adjusted.length - 1; i++) segs.push({ start: i, end: i + 1 });
      const pm = polyMid(adjusted);
      return { verts: adjusted, segs, mid: { x: pm.x, y: pm.y }, midDir: pm.dir, sides, bendOffset };
    }
  }
  // fallback — direct elbow: route between escape points, keeping vertical bends in visible
  // inter-frame gaps (never hidden inside a middle frame) and spreading overlapping same-height lanes.
  const q0 = pushToEdge(p0, da, EA), q3 = pushToEdge(p3, db, EB);
  const hA = da.x !== 0, hB = db.x !== 0;
  let pts;
  if (hA && hB) pts = routeHH(q0, q3, da, db, EA, EB, gap, s._directFrames, others, s.width);
  else if (!hA && !hB) pts = routeHH(swapXY(q0), swapXY(q3), swapXY(da), swapXY(db), swapBox(EA), swapBox(EB), gap, null, null).map(swapXY);
  else if (hA) pts = routeHV(q0, q3, da, db);
  else pts = routeHV(swapXY(q0), swapXY(q3), swapXY(da), swapXY(db)).map(swapXY);
  pts = simplify([p0].concat(pts, [p3]));
  const { verts, bendOffset } = applyBendOffset(pts, s._bendOffset, sides, EA, EB, s._directFrames);
  pts = verts;

  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push({ start: i, end: i + 1 });
  const pm = polyMid(pts);
  return { verts: pts, segs, mid: { x: pm.x, y: pm.y }, midDir: pm.dir, sides, bendOffset };
}

function polyMid(pts) {
  const lens = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lens.push(l); total += l;
  }
  let half = total / 2;
  for (let i = 0; i < lens.length; i++) {
    if (half <= lens[i] || i === lens.length - 1) {
      const t = lens[i] ? half / lens[i] : 0;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t, dir: { x: pts[i + 1].x - pts[i].x, y: pts[i + 1].y - pts[i].y } };
    }
    half -= lens[i];
  }
  return { x: pts[0].x, y: pts[0].y, dir: { x: 1, y: 0 } };
}

// Position along a polyline as a 0..1 fraction of its length, and back.
function lineLen(pts) { let L = 0; for (let i = 0; i < pts.length - 1; i++) L += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); return L; }
function tOfPoint(pts, P) {
  const L = lineLen(pts) || 1; let acc = 0, bestT = 0.5, bestD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const u = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
    const q = { x: a.x + dx * u, y: a.y + dy * u }, dd = Math.hypot(P.x - q.x, P.y - q.y);
    if (dd < bestD) { bestD = dd; bestT = (acc + l * u) / L; }
    acc += l;
  }
  return bestT;
}
function pointAtT(pts, t) {
  const L = lineLen(pts); let rem = Math.max(0, Math.min(1, t)) * L;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
    if (rem <= l || i === pts.length - 2) { const u = l ? rem / l : 0; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, dir: { x: b.x - a.x, y: b.y - a.y } }; }
    rem -= l;
  }
  return { x: pts[0].x, y: pts[0].y, dir: { x: 1, y: 0 } };
}
function centerOf(n) { const b = n && n.absoluteBoundingBox; return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }

// Pure helper for Option B ("Subway Tunnel" split-Z rendering):
// Given an elbow polyline `verts` (p0..p3) and the outermost non-shared frame boxes EA / EB,
// splits off any inner-frame entry/exit segments so they render on the Front layer (visible
// over their own opaque screen), while the inter-frame middle span renders Behind all screens.
function splitTunnelSegments(verts, sides, EA, EB, pathType) {
  if (pathType !== 'elbow' || !verts || verts.length < 2) {
    return { main: verts, startSeg: null, endSeg: null };
  }
  const p0 = verts[0], p3 = verts[verts.length - 1];
  const da = SIDES[sides[0]], db = SIDES[sides[1]];
  const eA = EA && da ? pushToEdge(p0, da, EA) : p0;
  const eB = EB && db ? pushToEdge(p3, db, EB) : p3;
  const hasStart = Math.hypot(eA.x - p0.x, eA.y - p0.y) > 1.5;
  const hasEnd = Math.hypot(eB.x - p3.x, eB.y - p3.y) > 1.5;
  if (!hasStart && !hasEnd) {
    return { main: verts, startSeg: null, endSeg: null };
  }

  // Trim start/end along the first/last straight run to eA / eB
  let main = verts.map(p => ({ x: p.x, y: p.y }));
  let startSeg = null;
  let endSeg = null;

  if (hasStart) {
    startSeg = [{ x: p0.x, y: p0.y }, { x: eA.x, y: eA.y }];
    // Advance main[0] to eA (and collapse if coincident with main[1])
    main[0] = { x: eA.x, y: eA.y };
    if (main.length > 2 && Math.hypot(main[0].x - main[1].x, main[0].y - main[1].y) < 1) {
      main.shift();
    }
  }

  if (hasEnd) {
    endSeg = [{ x: eB.x, y: eB.y }, { x: p3.x, y: p3.y }];
    const lastIdx = main.length - 1;
    main[lastIdx] = { x: eB.x, y: eB.y };
    if (main.length > 2 && Math.hypot(main[lastIdx].x - main[lastIdx - 1].x, main[lastIdx].y - main[lastIdx - 1].y) < 1) {
      main.pop();
    }
  }

  // If the two ends are inside the same frame or overlap so main collapses, keep single front line
  if (main.length < 2 || (main.length === 2 && Math.hypot(main[0].x - main[1].x, main[0].y - main[1].y) < 1)) {
    return { main: verts, startSeg: null, endSeg: null, forceFront: true };
  }

  return { main, startSeg, endSeg, forceFront: false };
}

// Pure helper: clip segment a->b against axis-aligned box R, returning [u0, u1] in [0,1] or null.
function segBoxClip(ax, ay, bx, by, R) {
  const dx = bx - ax, dy = by - ay;
  let t0 = 0, t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - R.x, (R.x + R.w) - ax, ay - R.y, (R.y + R.h) - ay];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < 0) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
      else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
  }
  return t1 > t0 ? [t0, t1] : null;
}

// Pure helper: pick the midpoint of the best visible (unoccluded) inter-frame gap along `pts`.
// Computes both the full inter-frame gap [gapLeft, gapRight] AND the exact corner-free straight
// segment [segLeft, segRight] so Chip labels wrap to the actual available straight-line width
// instead of overflowing a bend corner or getting kicked off the line.
function pickVisibleLabelPoint(pts, frameBoxes, cornerRadius, otherLabelBoxes) {
  if (!pts || pts.length < 2) return null;
  if (!frameBoxes || !frameBoxes.length) {
    const pm = polyMid(pts);
    return { x: pm.x, y: pm.y, dir: pm.dir, gapWidth: 0, gapLeft: null, gapRight: null, segWidth: 0, segLeft: null, segRight: null };
  }
  const framePad = 8;
  const cornerPad = Math.max(8, (Number(cornerRadius) || 8) + 2);
  const visible = [];
  let accLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1) continue;
    const isHoriz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    const aIsCorner = i > 0;
    const bIsCorner = i + 1 < pts.length - 1;
    const segMinX = a.x < b.x ? a.x : b.x, segMaxX = a.x < b.x ? b.x : a.x;
    const segMinY = a.y < b.y ? a.y : b.y, segMaxY = a.y < b.y ? b.y : a.y;
    const occ = [];
    for (let j = 0; j < frameBoxes.length; j++) {
      const R = frameBoxes[j];
      if (!R || R.w <= 0 || R.h <= 0) continue;
      if (segMaxX < R.x || segMinX > R.x + R.w || segMaxY < R.y || segMinY > R.y + R.h) continue;
      const hit = segBoxClip(a.x, a.y, b.x, b.y, R);
      if (hit) occ.push(hit);
    }
    occ.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const iv of occ) {
      if (!merged.length || iv[0] > merged[merged.length - 1][1]) merged.push([iv[0], iv[1]]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
    let cur = 0;
    const pushGap = (u0, u1) => {
      const len = (u1 - u0) * L;
      if (len >= 8) {
        const um = (u0 + u1) / 2;
        const x0 = a.x + (b.x - a.x) * u0;
        const x1 = a.x + (b.x - a.x) * u1;
        let segLeft = null, segRight = null, segWidth = 0;
        let px = a.x + (b.x - a.x) * um;
        const py = a.y + (b.y - a.y) * um;
        if (isHoriz) {
          const pad0 = (u0 < 1e-4 && aIsCorner) ? cornerPad : framePad;
          const pad1 = (u1 > 1 - 1e-4 && bIsCorner) ? cornerPad : framePad;
          const leftPad = x0 <= x1 ? pad0 : pad1;
          const rightPad = x0 <= x1 ? pad1 : pad0;
          segLeft = Math.min(x0, x1) + leftPad;
          segRight = Math.max(x0, x1) - rightPad;
          segWidth = Math.max(0, segRight - segLeft);
          if (segWidth > 0) px = (segLeft + segRight) / 2;
        }
        // Check if this candidate anchor collides with another connector's existing Chip label
        let hitsOtherLabel = false;
        if (otherLabelBoxes && otherLabelBoxes.length) {
          for (let k = 0; k < otherLabelBoxes.length; k++) {
            const Lbox = otherLabelBoxes[k];
            if (!Lbox) continue;
            if (px >= Lbox.x - 24 && px <= Lbox.x + Lbox.w + 24 && py >= Lbox.y - 16 && py <= Lbox.y + Lbox.h + 16) {
              hitsOtherLabel = true;
              break;
            }
          }
        }
        visible.push({
          len,
          isHoriz,
          segLeft,
          segRight,
          segWidth,
          hitsOtherLabel,
          dist: accLen + um * L,
          x: px,
          y: py,
          dir: { x: b.x - a.x, y: b.y - a.y }
        });
      }
    };
    for (const iv of merged) {
      if (iv[0] > cur) pushGap(cur, iv[0]);
      cur = Math.max(cur, iv[1]);
    }
    if (cur < 1) pushGap(cur, 1);
    accLen += L;
  }
  if (!visible.length) {
    const pm = polyMid(pts);
    return { x: pm.x, y: pm.y, dir: pm.dir, gapWidth: 0, gapLeft: null, gapRight: null, segWidth: 0, segLeft: null, segRight: null };
  }
  const horizVisible = visible.filter(g => g.isHoriz);
  let pool = horizVisible.length ? horizVisible : visible;
  // Prefer a usable segment (>= 48px) that does NOT collide with another connector's label
  const metric = g => (g.isHoriz ? g.segWidth : g.len);
  const clearPool = pool.filter(g => !g.hitsOtherLabel && metric(g) >= 48);
  if (clearPool.length) pool = clearPool;
  let maxScore = 0;
  for (const g of pool) if (metric(g) > maxScore) maxScore = metric(g);
  // Among segments within 12px of the widest usable straight run, pick the one closest to start (left-to-right reading).
  const best = pool
    .filter(g => metric(g) >= maxScore - 12)
    .sort((x, y) => x.dist - y.dist)[0];
  // Compute full horizontal corridor bounds between nearest left/right frames at best.y
  let gapLeft = null, gapRight = null;
  let gapWidth = (best.dir && Math.abs(best.dir.x) >= Math.abs(best.dir.y)) ? best.len : 0;
  if (frameBoxes && frameBoxes.length) {
    let leftEdge = -Infinity, rightEdge = Infinity;
    for (const R of frameBoxes) {
      if (!R || R.w <= 0 || R.h <= 0) continue;
      if (best.y < R.y - 4 || best.y > R.y + R.h + 4) continue;
      if (R.x + R.w <= best.x + 2 && R.x + R.w > leftEdge) leftEdge = R.x + R.w;
      if (R.x >= best.x - 2 && R.x < rightEdge) rightEdge = R.x;
    }
    if (isFinite(leftEdge) && isFinite(rightEdge) && rightEdge > leftEdge) {
      gapLeft = leftEdge;
      gapRight = rightEdge;
      gapWidth = rightEdge - leftEdge;
    }
  }
  return {
    x: best.x,
    y: best.y,
    dir: best.dir,
    gapWidth,
    gapLeft,
    gapRight,
    segWidth: best.segWidth || 0,
    segLeft: best.segLeft,
    segRight: best.segRight
  };
}

// Pure helper: adaptive max width for Chip labels based on the actual available straight-line run
// (between frame edge and bend corner), falling back to inter-frame gap width only when a segment
// is too narrow (< 64px) to wrap cleanly on-line.
function computeChipMaxWidth(segWidth, gapWidth) {
  if (segWidth && isFinite(segWidth) && segWidth >= 64) {
    return Math.floor(Math.min(200, segWidth));
  }
  const gw = (gapWidth != null && isFinite(gapWidth) && gapWidth > 0) ? gapWidth : segWidth;
  if (!gw || !isFinite(gw) || gw <= 0) return 180;
  return Math.round(Math.max(64, Math.min(200, gw - 16)));
}

// Pure helper: clamp an auto-placed Chip's center X so it never invades adjacent frames.
function clampLabelXToGap(cx, labelWidth, gapLeft, gapRight, pad) {
  if (gapLeft == null || gapRight == null || gapRight <= gapLeft) return cx;
  const p = pad != null ? pad : 8;
  const minCx = gapLeft + p + labelWidth / 2;
  const maxCx = gapRight - p - labelWidth / 2;
  if (minCx > maxCx) return (gapLeft + gapRight) / 2;
  return Math.max(minCx, Math.min(maxCx, cx));
}

// Pure helper: ensure an auto-placed Chip neither invades adjacent frames nor straddles an elbow bend corner.
// 1) If the Chip's horizontal span covers an elbow corner near `cy`, try sliding it onto the longer clear
//    straight sub-span inside [gapLeft + pad, gapRight - pad] without touching the corner.
// 2) If neither half-gap is wide enough to hold the Chip away from the corner, lift the Chip 6px to the
//    outer side of the bend (above a downward bend, below an upward bend) so the corner stays 100% visible.
function placeChipAvoidingCorners(cx, cy, bw, bh, pts, gapLeft, gapRight, radius, pos, strokeWidth) {
  const pad = 8;
  const clampedX = clampLabelXToGap(cx, bw, gapLeft, gapRight, pad);
  if (pos !== 'center' || !pts || pts.length < 3) {
    return { cx: clampedX, cy, lifted: false };
  }
  const cPad = Math.max(8, (Number(radius) || 8) + 2);
  const wHalf = Math.max(1, Number(strokeWidth) || 2) / 2;

  // Find any interior elbow corner that lies inside the Chip's bounding box (with corner clearance)
  let hitCorner = null;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const inX = p.x > clampedX - bw / 2 - cPad + 1 && p.x < clampedX + bw / 2 + cPad - 1;
    const inY = p.y > cy - bh / 2 - 4 && p.y < cy + bh / 2 + 4;
    if (inX && inY) {
      const prev = pts[i - 1], next = pts[i + 1];
      // Determine which way the vertical leg turns away from this corner AND which side the horizontal leg lies on
      const nextIsVert = Math.abs(next.x - p.x) < 0.5;
      const vertDy = nextIsVert ? (next.y - p.y) : (prev.y - p.y);
      const horizDx = nextIsVert ? (prev.x - p.x) : (next.x - p.x);
      hitCorner = { x: p.x, y: p.y, vertDy, horizDx };
      break;
    }
  }
  if (!hitCorner) return { cx: clampedX, cy, lifted: false };

  // Only slide along the side where the horizontal segment actually exists (never cross the corner into empty air)
  const leftMin = (gapLeft != null ? gapLeft + pad : -Infinity) + bw / 2;
  const leftMax = hitCorner.x - cPad - bw / 2;
  const rightMin = hitCorner.x + cPad + bw / 2;
  const rightMax = (gapRight != null ? gapRight - pad : Infinity) - bw / 2;
  const canLeft = hitCorner.horizDx < -0.5 && leftMax >= leftMin && isFinite(leftMax);
  const canRight = hitCorner.horizDx > 0.5 && rightMax >= rightMin && isFinite(rightMin);
  if (canLeft || canRight) {
    const candL = canLeft ? Math.max(leftMin, Math.min(leftMax, clampedX)) : Infinity;
    const candR = canRight ? Math.max(rightMin, Math.min(rightMax, clampedX)) : Infinity;
    const bestX = Math.abs(candL - clampedX) <= Math.abs(candR - clampedX) ? candL : candR;
    return { cx: bestX, cy, lifted: false };
  }

  // Neither side of the corner inside the gap can fit the Chip → lift to the outside of the bend
  // so both the 90° corner and the vertical stem stay completely visible.
  const gapY = 6 + wHalf;
  const outY = hitCorner.vertDy >= 0
    ? hitCorner.y - bh / 2 - gapY   // bend turns down → place Chip cleanly above
    : hitCorner.y + bh / 2 + gapY;  // bend turns up → place Chip cleanly below
  return { cx: clampedX, cy: outY, lifted: true };
}

// Pure CAD-style crossing break helper:
// Horizontal segments stay continuous; vertical segments break cleanly around perpendicular
// horizontal crossings in `others`, leaving a clear gap inside the same single VectorNetwork.
function buildElbowNetworkWithGaps(verts, others, gapHalf, radius) {
  const r = Math.max(0, Number(radius) || 0);
  const gh = Math.max(4, Number(gapHalf) || 4);
  const lastIdx = verts.length - 1;
  if (!verts || verts.length < 2) return { vertices: [], segments: [] };

  // Compute bounding box of vertical segments in `verts` to fast-reject non-overlapping peers
  let hasAnyVert = false;
  let vMinX = Infinity, vMaxX = -Infinity, vMinY = Infinity, vMaxY = -Infinity;
  for (let i = 0; i < lastIdx; i++) {
    const a = verts[i], b = verts[i + 1];
    if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1) {
      hasAnyVert = true;
      if (a.x < vMinX) vMinX = a.x;
      if (a.x > vMaxX) vMaxX = a.x;
      const yLo = a.y < b.y ? a.y : b.y, yHi = a.y < b.y ? b.y : a.y;
      if (yLo < vMinY) vMinY = yLo;
      if (yHi > vMaxY) vMaxY = yHi;
    }
  }

  const hSegs = [];
  if (hasAnyVert && others && others.length) {
    for (let o = 0; o < others.length; o++) {
      const pts = others[o];
      if (!pts || pts.length < 2) continue;
      const bb = getPtsBox(pts);
      if (bb.maxX <= vMinX + 1 || bb.minX >= vMaxX - 1 || bb.maxY <= vMinY + 2 || bb.minY >= vMaxY - 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.abs(a.y - b.y) >= 0.5) continue;
        if (a.y <= vMinY + 2 || a.y >= vMaxY - 2) continue;
        const x1 = a.x < b.x ? a.x : b.x, x2 = a.x < b.x ? b.x : a.x;
        if (x2 <= vMinX + 1 || x1 >= vMaxX - 1) continue;
        hSegs.push({ y: a.y, x1, x2 });
      }
    }
  }

  const chains = [];
  let cur = [{ x: verts[0].x, y: verts[0].y, isStart: true, isEnd: lastIdx === 0, corner: false }];

  for (let i = 0; i < lastIdx; i++) {
    const a = verts[i], b = verts[i + 1];
    const bIsEnd = i + 1 === lastIdx;
    const bCorner = !bIsEnd;
    const isVert = Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1;

    if (!isVert || !hSegs.length) {
      cur.push({ x: b.x, y: b.y, isStart: false, isEnd: bIsEnd, corner: bCorner });
      continue;
    }

    const yMin = Math.min(a.y, b.y), yMax = Math.max(a.y, b.y);
    const cuts = [];
    for (const h of hSegs) {
      if (a.x > h.x1 + 1 && a.x < h.x2 - 1 && h.y > yMin + 2 && h.y < yMax - 2) {
        cuts.push([Math.max(yMin + 1, h.y - gh), Math.min(yMax - 1, h.y + gh)]);
      }
    }
    if (!cuts.length) {
      cur.push({ x: b.x, y: b.y, isStart: false, isEnd: bIsEnd, corner: bCorner });
      continue;
    }

    cuts.sort((u, v) => u[0] - v[0]);
    const merged = [];
    for (const c of cuts) {
      if (!merged.length || c[0] > merged[merged.length - 1][1] + 1) merged.push([c[0], c[1]]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], c[1]);
    }

    const down = b.y > a.y;
    const ordered = down ? merged : merged.slice().reverse().map(c => [c[1], c[0]]);
    for (const [cutStart, cutEnd] of ordered) {
      if (Math.abs(cutStart - cur[cur.length - 1].y) > 0.5) {
        cur.push({ x: a.x, y: cutStart, isStart: false, isEnd: false, corner: false });
      }
      if (cur.length >= 2) chains.push(cur);
      cur = [{ x: a.x, y: cutEnd, isStart: false, isEnd: false, corner: false }];
    }
    if (Math.abs(b.y - cur[cur.length - 1].y) > 0.5 || bIsEnd || bCorner) {
      cur.push({ x: b.x, y: b.y, isStart: false, isEnd: bIsEnd, corner: bCorner });
    }
  }
  if (cur.length >= 2) chains.push(cur);

  const outVerts = [];
  const outSegs = [];
  for (const chain of chains) {
    const base = outVerts.length;
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i];
      outVerts.push({
        x: p.x,
        y: p.y,
        isStart: p.isStart,
        isEnd: p.isEnd,
        cornerRadius: (p.corner && i > 0 && i < chain.length - 1) ? r : 0
      });
      if (i > 0) outSegs.push({ start: base + i - 1, end: base + i });
    }
  }
  return { vertices: outVerts, segments: outSegs };
}

// Helper: does polyline `ptsA`'s horizontal segments cross `ptsB`'s vertical segments?
function hasHorizCrossingVert(ptsA, ptsB) {
  if (!ptsA || ptsA.length < 2 || !ptsB || ptsB.length < 2) return false;
  const bbA = getPtsBox(ptsA), bbB = getPtsBox(ptsB);
  if (bbA.maxX <= bbB.minX + 1 || bbB.maxX <= bbA.minX + 1 || bbA.maxY <= bbB.minY + 2 || bbB.maxY <= bbA.minY + 2) return false;
  const bMinY = bbB.minY, bMaxY = bbB.maxY;

  for (let i = 0; i < ptsA.length - 1; i++) {
    const a1 = ptsA[i], a2 = ptsA[i + 1];
    if (Math.abs(a1.y - a2.y) >= 0.5 || Math.abs(a1.x - a2.x) <= 1) continue;
    const hy = a1.y;
    if (hy <= bMinY + 2 || hy >= bMaxY - 2) continue;
    const xLo = a1.x < a2.x ? a1.x : a2.x, xHi = a1.x < a2.x ? a2.x : a1.x;
    for (let j = 0; j < ptsB.length - 1; j++) {
      const b1 = ptsB[j], b2 = ptsB[j + 1];
      if (Math.abs(b1.x - b2.x) >= 0.5 || Math.abs(b1.y - b2.y) <= 1) continue;
      const vx = b1.x;
      if (vx <= xLo + 1 || vx >= xHi - 1) continue;
      const yLo = b1.y < b2.y ? b1.y : b2.y, yHi = b1.y < b2.y ? b2.y : b1.y;
      if (hy > yLo + 2 && hy < yHi - 2) return true;
    }
  }
  return false;
}

// Pure helper: find longest interior horizontal & vertical segments of a polyline (excluding first/last anchored endpoints).
function findInteriorChannels(pts) {
  let bestH = null, bestV = null;
  if (!pts || pts.length < 4) return { horiz: null, vert: null };
  for (let i = 1; i < pts.length - 2; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    if (dy < 0.5 && dx > 1) {
      if (!bestH || dx > bestH.len) bestH = { i, len: dx, y: a.y, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x) };
    } else if (dx < 0.5 && dy > 1) {
      if (!bestV || dy > bestV.len) bestV = { i, len: dy, x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) };
    }
  }
  return { horiz: bestH, vert: bestV };
}

function nearestVisibleStemX(x, lo, hi, stem, frames) {
  const blockers = frames.filter(f => !f.cost && f.y < stem.y2 && f.y + f.h > stem.y1)
    .map(f => [f.x - 4, f.x + f.w + 4]);
  const candidates = [x, ...blockers.flat()];
  let best = null;
  for (const candidate of candidates) {
    if (candidate < lo || candidate > hi || blockers.some(([a, b]) => candidate > a && candidate < b)) continue;
    if (best === null || Math.abs(candidate - x) < Math.abs(best - x)) best = candidate;
  }
  return best ?? stem.x;
}

// Shift the editable channels while preserving anchor approaches and keeping the vertical leg visible.
function applyBendOffset(pts, bendOffset, sides, EA, EB, frames = []) {
  if (!pts || pts.length < 4 || (!bendOffset && !frames.length)) return { verts: pts, bendOffset: null };
  const dx = Number(bendOffset && bendOffset.dx) || 0;
  const dy = Number(bendOffset && bendOffset.dy) || 0;

  const out = pts.map(p => ({ x: p.x, y: p.y }));
  const { horiz, vert } = findInteriorChannels(out);
  const p0 = out[0], pLast = out[out.length - 1];
  const da = sides && SIDES[sides[0]];
  const db = sides && SIDES[sides[1]];
  const eA = EA && da ? pushToEdge(p0, da, EA) : p0;
  const eB = EB && db ? pushToEdge(pLast, db, EB) : pLast;
  const MIN_STUB = 4;

  if (horiz && Math.abs(dy) >= 0.5) {
    // Never shift a horizontal leg if either endpoint is pinned horizontally to p0 or p3
    const pinnedStart = horiz.i === 1 && da && da.x !== 0;
    const pinnedEnd = horiz.i + 1 === out.length - 2 && db && db.x !== 0;
    if (!pinnedStart && !pinnedEnd) {
      let nextY = horiz.y + dy;
      if (horiz.i === 1 && da && da.y !== 0) {
        nextY = da.y > 0 ? Math.max(eA.y + MIN_STUB, nextY) : Math.min(eA.y - MIN_STUB, nextY);
      }
      if (horiz.i + 1 === out.length - 2 && db && db.y !== 0) {
        nextY = db.y > 0 ? Math.max(eB.y + MIN_STUB, nextY) : Math.min(eB.y - MIN_STUB, nextY);
      }
      const prevY = out[horiz.i - 1].y, afterY = out[horiz.i + 2].y;
      if (Math.abs(prevY - horiz.y) > 1 && horiz.i !== 1) {
        nextY = horiz.y > prevY ? Math.max(prevY + 16, nextY) : Math.min(prevY - 16, nextY);
      }
      if (Math.abs(afterY - horiz.y) > 1 && horiz.i + 1 !== out.length - 2) {
        nextY = horiz.y > afterY ? Math.max(afterY + 16, nextY) : Math.min(afterY - 16, nextY);
      }
      out[horiz.i].y = nextY;
      out[horiz.i + 1].y = nextY;
    }
  }

  let appliedDx = 0;
  if (vert) {
    const startsChannel = vert.i === 1;
    const endsChannel = vert.i + 1 === out.length - 2;
    const pinnedStart = startsChannel && da && da.y !== 0;
    const pinnedEnd = endsChannel && db && db.y !== 0;
    if (!pinnedStart && !pinnedEnd) {
      let lo = -Infinity, hi = Infinity;
      const prevX = out[vert.i - 1].x, afterX = out[vert.i + 2].x;
      if (startsChannel && da) {
        if (da.x > 0) lo = eA.x + MIN_STUB;
        else hi = eA.x - MIN_STUB;
      }
      if (endsChannel && db) {
        if (db.x > 0) lo = Math.max(lo, eB.x + MIN_STUB);
        else hi = Math.min(hi, eB.x - MIN_STUB);
      }
      if (vert.x > prevX + 1) lo = Math.max(lo, prevX + 16);
      if (vert.x < prevX - 1) hi = Math.min(hi, prevX - 16);
      if (!endsChannel && vert.x > afterX + 1) lo = Math.max(lo, afterX + 16);
      if (!endsChannel && vert.x < afterX - 1) hi = Math.min(hi, afterX - 16);

      if (lo <= hi) {
        const canMove = out.length <= 5 && frames.length > 0;
        const stem = {
          x: vert.x,
          y1: Math.min(out[vert.i].y, out[vert.i + 1].y),
          y2: Math.max(out[vert.i].y, out[vert.i + 1].y)
        };
        const baseX = canMove
          ? nearestVisibleStemX(vert.x, Math.min(lo, vert.x), Math.max(hi, vert.x), stem, frames)
          : vert.x;
        let nextX = baseX;
        if (Math.abs(dx) >= 0.5) {
          const requestedX = Math.max(lo, Math.min(hi, baseX + dx));
          nextX = canMove ? nearestVisibleStemX(requestedX, lo, hi, { ...stem, x: baseX }, frames) : requestedX;
        }
        out[vert.i].x = nextX;
        out[vert.i + 1].x = nextX;
        appliedDx = nextX - baseX;
      }
    }
  }

  return {
    verts: simplify(out),
    bendOffset: {
      dx: appliedDx,
      dy: horiz ? out[horiz.i].y - horiz.y : 0
    }
  };
}

// Pure helper: extract the designer's intended channel offset { dx, dy } after a manual resize,
// segment drag, CAD-split sub-segment drag, or single corner-vertex drag.
// Uses `refVerts` (the exact last rendered vertices, including CAD gap vertices) for 1:1 diffing.
function extractBendOffsetFromEdit(curSegs, expectedMainPts, prevBendOffset, curBox, expBox, curVerts, refVerts) {
  if (!Array.isArray(expectedMainPts) || expectedMainPts.length < 4) {
    return null;
  }
  const hasRef = Array.isArray(refVerts) && Array.isArray(curVerts) && curVerts.length === refVerts.length && refVerts.length >= 2;
  // Rigid translation check: same width & height within 1px while every vertex shifted identically -> accidental Move
  if (curBox && expBox) {
    const dw = Math.abs(curBox.w - expBox.w), dh = Math.abs(curBox.h - expBox.h);
    const tx = curBox.x - expBox.x, ty = curBox.y - expBox.y;
    if (dw <= 1 && dh <= 1 && (Math.abs(tx) > 1 || Math.abs(ty) > 1)) {
      if (hasRef) {
        const allRigid = curVerts.every((p, i) =>
          Math.abs((p.x - tx) - refVerts[i].x) <= 1.5 && Math.abs((p.y - ty) - refVerts[i].y) <= 1.5
        );
        if (allRigid) return null;
      } else if (Array.isArray(curSegs) && curSegs.length) {
        const expSegs = [];
        for (let i = 0; i < expectedMainPts.length - 1; i++) {
          expSegs.push([expectedMainPts[i], expectedMainPts[i + 1]]);
        }
        const allRigid = curSegs.every(([a, b]) =>
          expSegs.some(([ea, eb]) =>
            (Math.abs((a.x - tx) - ea.x) <= 1.5 && Math.abs((a.y - ty) - ea.y) <= 1.5 &&
             Math.abs((b.x - tx) - eb.x) <= 1.5 && Math.abs((b.y - ty) - eb.y) <= 1.5) ||
            (Math.abs((a.x - tx) - eb.x) <= 1.5 && Math.abs((a.y - ty) - eb.y) <= 1.5 &&
             Math.abs((b.x - tx) - ea.x) <= 1.5 && Math.abs((b.y - ty) - ea.y) <= 1.5)
          )
        );
        if (allRigid) return null;
      }
    }
  }

  const { horiz, vert } = findInteriorChannels(expectedMainPts);
  let deltaX = 0, deltaY = 0;

  // Unified 1:1 vertex diff path (works identically for 4-pt, 5-pt, AND 6/8-pt CAD-gap-split vectors):
  // inspect every interior vertex that originally belonged to the logical horiz/vert channel and pick
  // the largest actual movement — so dragging either the 120px OR 49px CAD-split half moves the whole channel.
  const baseRef = hasRef ? refVerts : (Array.isArray(curVerts) && curVerts.length === expectedMainPts.length ? expectedMainPts : null);
  if (baseRef) {
    for (let k = 1; k < baseRef.length - 1; k++) {
      const rp = baseRef[k], cp = curVerts[k];
      if (horiz && Math.abs(rp.y - horiz.y) <= 1.5 && rp.x >= horiz.x1 - 1.5 && rp.x <= horiz.x2 + 1.5) {
        const dy = cp.y - rp.y;
        if (Math.abs(dy) > Math.abs(deltaY)) deltaY = dy;
      }
      if (vert && Math.abs(rp.x - vert.x) <= 1.5 && rp.y >= vert.y1 - 1.5 && rp.y <= vert.y2 + 1.5) {
        const dx = cp.x - rp.x;
        if (Math.abs(dx) > Math.abs(deltaX)) deltaX = dx;
      }
    }
  } else if (Array.isArray(curSegs) && curSegs.length) {
    // Fallback when vertex count changed (e.g. user inserted/deleted a vertex):
    // among all non-endpoint overlapping sub-segments, pick the one with the largest actual movement.
    const startV = curVerts && curVerts.length ? curVerts[0] : null;
    const endV = curVerts && curVerts.length ? curVerts[curVerts.length - 1] : null;
    const isEndPt = p => (startV && Math.hypot(p.x - startV.x, p.y - startV.y) < 1) ||
                         (endV && Math.hypot(p.x - endV.x, p.y - endV.y) < 1);
    if (horiz) {
      for (let i = 0; i < curSegs.length; i++) {
        const a = curSegs[i][0], b = curSegs[i][1];
        if (isEndPt(a) || isEndPt(b)) continue;
        if (Math.abs(a.y - b.y) > 1 || Math.abs(a.x - b.x) < 2) continue;
        const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
        if (Math.min(x2, horiz.x2) - Math.max(x1, horiz.x1) <= 2) continue;
        const dy = (a.y + b.y) / 2 - horiz.y;
        if (Math.abs(dy) > Math.abs(deltaY)) deltaY = dy;
      }
    }
    if (vert) {
      for (let i = 0; i < curSegs.length; i++) {
        const a = curSegs[i][0], b = curSegs[i][1];
        if (isEndPt(a) || isEndPt(b)) continue;
        if (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) < 2) continue;
        const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
        if (Math.min(y2, vert.y2) - Math.max(y1, vert.y1) <= 2) continue;
        const dx = (a.x + b.x) / 2 - vert.x;
        if (Math.abs(dx) > Math.abs(deltaX)) deltaX = dx;
      }
    }
  }

  if (Math.abs(deltaX) < 2 && Math.abs(deltaY) < 2) return null;
  const prevDx = (prevBendOffset && Number(prevBendOffset.dx)) || 0;
  const prevDy = (prevBendOffset && Number(prevBendOffset.dy)) || 0;
  return {
    dx: Math.round(prevDx + (Math.abs(deltaX) >= 2 ? deltaX : 0)),
    dy: Math.round(prevDy + (Math.abs(deltaY) >= 2 ? deltaY : 0))
  };
}

// Pure helper: closest point on a polyline `pts` to point `P`.
function nearestPointOnPolyline(pts, P) {
  if (!Array.isArray(pts) || pts.length < 2 || !P) return null;
  let best = { x: pts[0].x, y: pts[0].y, dist: Infinity };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
    const qx = a.x + dx * u, qy = a.y + dy * u;
    const d = Math.hypot(P.x - qx, P.y - qy);
    if (d < best.dist) best = { x: qx, y: qy, dist: d };
  }
  return best;
}

// Pure helper: pick the nearest outer vertex (top/bottom/left/right tip) of a Branch diamond box
// facing a card, and measure edge-to-edge proximity so cards docked 10px beside the diamond never
// trigger a spurious leader line or put a dot inside the diamond.
function computeDiamondLeaderAnchor(cardBox, diamondBox) {
  if (!cardBox || !diamondBox) return null;
  const cx = cardBox.x + cardBox.w / 2, cy = cardBox.y + cardBox.h / 2;
  const dcx = diamondBox.x + diamondBox.w / 2, dcy = diamondBox.y + diamondBox.h / 2;
  const dx = cx - dcx, dy = cy - dcy;
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy < 0
      ? { x: dcx, y: diamondBox.y }
      : { x: dcx, y: diamondBox.y + diamondBox.h };
  }
  return dx < 0
    ? { x: diamondBox.x, y: dcy }
    : { x: diamondBox.x + diamondBox.w, y: dcy };
}

// Pure helper: compute a graceful cubic-Bezier Callout Leader from a detached Condition/Branch card
// to its fixed anchor point (d.mid on the connector's visible straight segment, or Branch diamond center).
// Returns null when the card is within Gestalt proximity (<= threshold).
function computeCalloutLeader(cardBox, anchorPt, threshold) {
  if (!cardBox || !anchorPt || !(cardBox.w > 0) || !(cardBox.h > 0)) return null;
  const th = threshold != null ? threshold : 36;
  const clampedX = Math.max(cardBox.x, Math.min(cardBox.x + cardBox.w, anchorPt.x));
  const clampedY = Math.max(cardBox.y, Math.min(cardBox.y + cardBox.h, anchorPt.y));
  const dist = Math.hypot(anchorPt.x - clampedX, anchorPt.y - clampedY);
  if (dist <= th) return null;

  // Exit from the center of the card's facing edge so the curve arcs naturally to the fixed anchor point
  const cx = cardBox.x + cardBox.w / 2, cy = cardBox.y + cardBox.h / 2;
  const dx = anchorPt.x - cx, dy = anchorPt.y - cy;
  const outsideX = anchorPt.x < cardBox.x || anchorPt.x > cardBox.x + cardBox.w;
  const outsideY = anchorPt.y < cardBox.y || anchorPt.y > cardBox.y + cardBox.h;
  let fx, fy, nx = 0, ny = 0;
  if (outsideY && (!outsideX || Math.abs(dy) / cardBox.h >= Math.abs(dx) / cardBox.w)) {
    ny = dy < 0 ? -1 : 1;
    fy = ny < 0 ? cardBox.y : cardBox.y + cardBox.h;
    fx = cx;
  } else {
    nx = dx < 0 ? -1 : 1;
    fx = nx < 0 ? cardBox.x : cardBox.x + cardBox.w;
    fy = cy;
  }
  const spanX = anchorPt.x - fx, spanY = anchorPt.y - fy;
  const along = nx !== 0 ? Math.abs(spanX) : Math.abs(spanY);
  const k = Math.min(along * 0.55, Math.max(18, Math.min(Math.hypot(spanX, spanY) * 0.45, 80)));
  // Smooth S-curve tangents aligned with the facing edge normal
  const tangentStart = { x: Math.round(nx * k * 10) / 10, y: Math.round(ny * k * 10) / 10 };
  const tangentEnd = { x: Math.round(-nx * k * 10) / 10, y: Math.round(-ny * k * 10) / 10 };
  return {
    from: { x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10 },
    to: { x: Math.round(anchorPt.x * 10) / 10, y: Math.round(anchorPt.y * 10) / 10 },
    tangentStart,
    tangentEnd,
    dist: Math.round(dist * 10) / 10
  };
}

// ============================================================================
// Deep Module: ConnectorGeometry (Single Seam for all connector layout math)
// ============================================================================
// Guarantees hard topological invariants before returning a ConnectorPlan:
//   1. Every elbow segment in `mainVerts` is strictly orthogonal (zero slanted stubs).
//   2. `startSeg[1] === mainVerts[0]` (0px gap) whenever split-Z start overlay exists.
//   3. `mainVerts[last] === endSeg[0]` (0px gap) whenever split-Z end overlay exists.
// If any manual offset violates an invariant, the module falls back cleanly to auto-route.
function verifyElbowContinuity(mainVerts, startSeg, endSeg) {
  if (!Array.isArray(mainVerts) || mainVerts.length < 2) return false;
  for (let i = 0; i < mainVerts.length - 1; i++) {
    const a = mainVerts[i], b = mainVerts[i + 1];
    if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) return false;
  }
  if (startSeg && Math.hypot(startSeg[1].x - mainVerts[0].x, startSeg[1].y - mainVerts[0].y) > 0.5) return false;
  const last = mainVerts[mainVerts.length - 1];
  if (endSeg && Math.hypot(endSeg[0].x - last.x, endSeg[0].y - last.y) > 0.5) return false;
  return true;
}

const MIN_SHIFT_STUB = 4;

// Whole-route move (the designer drags or nudges the line): every interior point follows
// (dx, dy); each end only slides along its own edge, and the stub next to it stretches instead.
// Each axis is limited to what both ends allow; whatever fits is kept.
function applyRouteShift(g, shift, A, B, EA, EB, frames) {
  const verts = g.verts;
  const want = { x: Number(shift && shift.dx) || 0, y: Number(shift && shift.dy) || 0 };
  if ((!want.x && !want.y) || !Array.isArray(verts) || verts.length < 2 || !g.sides) return { ...g, shift: null };
  const n = verts.length - 1;
  const range = { x: [-Infinity, Infinity], y: [-Infinity, Infinity] };
  const limit = (axis, lo, hi) => {
    range[axis][0] = Math.max(range[axis][0], lo);
    range[axis][1] = Math.min(range[axis][1], hi);
  };
  const moves = { x: false, y: false };
  const ends = [[0, 1, g.sides[0], A, EA], [n, n - 1, g.sides[1], B, EB]];
  for (const [i, next, side, R, E] of ends) {
    const d = SIDES[side];
    if (!d || !R) return { ...g, shift: null };
    const P = verts[i];
    const along = d.x !== 0 ? 'y' : 'x', across = d.x !== 0 ? 'x' : 'y';
    const lo = along === 'y' ? R.y - P.y : R.x - P.x;
    limit(along, lo, lo + (along === 'y' ? R.h : R.w));
    moves[along] = true;
    if (n > 1) {
      // The interior neighbour moves across while this end stays: keep the stub leaving its frame.
      const exit = E ? pushToEdge(P, d, E) : P;
      const bound = exit[across] + d[across] * MIN_SHIFT_STUB - verts[next][across];
      if (d[across] > 0) limit(across, bound, Infinity);
      else limit(across, -Infinity, bound);
      moves[across] = true;
    }
  }
  const fit = axis => {
    const [lo, hi] = range[axis];
    return moves[axis] && lo <= hi ? Math.max(lo, Math.min(hi, want[axis])) : 0;
  };
  let dx = fit('x');
  const dy = fit('y');
  // A single cross-screen stem never hides behind an intermediate screen.
  if (n === 3 && verts[1].x === verts[2].x && dx) {
    const stem = { x: verts[1].x + dx, y1: Math.min(verts[1].y, verts[2].y) + dy, y2: Math.max(verts[1].y, verts[2].y) + dy };
    const x = nearestVisibleStemX(stem.x, verts[1].x + range.x[0], verts[1].x + range.x[1], stem, frames || []);
    dx = x - verts[1].x;
  }
  if (!dx && !dy) return { ...g, shift: null };
  const out = verts.map((p, k) => {
    if (k > 0 && k < n) return { x: p.x + dx, y: p.y + dy };
    const d = SIDES[g.sides[k === 0 ? 0 : 1]];
    return d.x !== 0 ? { x: p.x, y: p.y + dy } : { x: p.x + dx, y: p.y };
  });
  const mid = polyMid(out);
  return { ...g, verts: out, mid: { x: mid.x, y: mid.y }, midDir: mid.dir, shift: { dx, dy } };
}

const ConnectorGeometry = {
  computeLayout(spec) {
    const { A, B, style, EA, EB, frameObstacles, others, nestedEnd, bendOffset, startOffset, endOffset, slotAOff, slotBOff, labelCost } = spec;
    // `verticalOffset` is the earlier, vertical-only form of a route shift.
    const shift = spec.shift || (spec.verticalOffset ? { dx: 0, dy: spec.verticalOffset } : null);
    const w = Math.max(0.5, Number(style.width) || 1);
    const buildWith = (useBend, useEnd, useShift, useStart) => {
      const s = Object.assign({}, style);
      const sides0 = resolveSides(A, B, s, 0);
      // A manual end slide moves the anchor along its side, kept 16px inside the side's ends.
      const slide = (slot, extra, side, R) => {
        if (!extra) return Number(slot) || 0;
        const vert = side === 'left' || side === 'right';
        const maxSpan = Math.max(0, (vert ? R.h : R.w) / 2 - 16);
        return Math.max(-maxSpan, Math.min(maxSpan, (Number(slot) || 0) + extra));
      };
      s._o0 = slide(slotAOff, Number(useStart) || 0, sides0[0], A);
      s._o3 = slide(slotBOff, Number(useEnd) || 0, sides0[1], B);
      const useAvoid = s.routing === 'avoid';
      s._directFrames = frameObstacles || [];
      s._bendOffset = (s.path === 'elbow' && useBend) ? useBend : null;
      const baseRoute = route(A, B, s, EA, EB, (s.path === 'elbow' && useAvoid) ? frameObstacles : null, others);
      const g = s.path === 'elbow'
        ? applyRouteShift(baseRoute, useShift, A, B, EA, EB, s._directFrames) : baseRoute;
      const tunnel = splitTunnelSegments(g.verts, g.sides, EA, EB, s.path);
      const putMainInFront = s.layerOrder === 'front' || tunnel.forceFront || (s.path !== 'elbow' && nestedEnd);
      const mainVerts = putMainInFront ? g.verts : tunnel.main;
      const startSeg = !putMainInFront ? tunnel.startSeg : null;
      const endSeg = !putMainInFront ? tunnel.endSeg : null;
      return { g, s, putMainInFront, mainVerts, startSeg, endSeg };
    };

    let res = buildWith(bendOffset, endOffset, shift, startOffset);
    let fellBack = false;
    if (res.s.path === 'elbow' && !verifyElbowContinuity(res.mainVerts, res.startSeg, res.endSeg)) {
      res = buildWith(null, null);
      fellBack = true;
    }

    const { g, s, putMainInFront, mainVerts, startSeg, endSeg } = res;
    const solidFrames = (frameObstacles || []).filter(R => !R.cost).concat([EA, EB]);
    const otherLabelBoxes = (frameObstacles || []).filter(R => labelCost != null && R.cost === labelCost);
    const labelAnchor = (s.path === 'elbow' || s.path === 'straight')
      ? pickVisibleLabelPoint(g.verts, solidFrames, s.radius, otherLabelBoxes)
      : null;
    const labelMid = labelAnchor ? { x: labelAnchor.x, y: labelAnchor.y } : g.mid;
    const labelDir = labelAnchor ? labelAnchor.dir : g.midDir;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    mainVerts.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    });
    const mainBox = [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)];
    const gapHalf = Math.max(4, Math.round(w * 2));
    const network = s.path === 'elbow'
      ? buildElbowNetworkWithGaps(mainVerts, others, gapHalf, s.radius)
      : null;

    return {
      verts: g.verts,
      segs: g.segs,
      sides: g.sides,
      // Slot offsets only: a manual endOffset is stored separately, so peers never re-slot against it.
      o0: Number(slotAOff) || 0,
      o3: Number(slotBOff) || 0,
      putMainInFront,
      mainVerts,
      mainBox,
      startSeg,
      endSeg,
      minX,
      minY,
      network,
      labelAnchor,
      labelMid,
      labelDir,
      mid: g.mid,
      midDir: g.midDir,
      bendOffset: g.bendOffset || null,
      shift: g.shift || null,
      startOffset: !fellBack && startOffset ? s._o0 - (Number(slotAOff) || 0) : 0,
      endOffset: !fellBack && endOffset ? s._o3 - (Number(slotBOff) || 0) : 0,
      fellBack
    };
  },

  interpretManualEdit(prevData, liveEdit) {
    const { mainPts, renderedVerts, mainBox, sa, sb } = prevData || {};
    // Edits build on what the designer saw last (`applied`), not on a stored intent that did not fit.
    const applied = (prevData && prevData.applied) || prevData || {};
    const { bendOffset } = applied;
    const half = v => Math.round(v * 2) / 2;
    const baseShift = applied.shift || { dx: 0, dy: Number(applied.verticalOffset) || 0 };
    const { curBox, curVerts, curSegs, transformDistorted, lag } = liveEdit || {};
    if (transformDistorted || !Array.isArray(mainPts) || mainPts.length < 2 || !Array.isArray(mainBox) || !curBox) {
      return { kind: 'snap-back' };
    }
    const expBox = { x: mainBox[0], y: mainBox[1], w: mainBox[2], h: mainBox[3] };
    const sizeUnchanged = Math.abs(curBox.w - expBox.w) <= 1 && Math.abs(curBox.h - expBox.h) <= 1;
    const refVerts = (Array.isArray(renderedVerts) && renderedVerts.length >= 2) ? renderedVerts : mainPts;
    const sameCount = Array.isArray(curVerts) && curVerts.length === refVerts.length;

    // Exact geometric echo of our own last render
    if (sizeUnchanged && sameCount && curVerts.every((p, i) =>
      Math.abs(p.x - refVerts[i].x) <= 0.5 && Math.abs(p.y - refVerts[i].y) <= 0.5)) {
      return { kind: 'none' };
    }

    // Whole-route move (drag in any direction, arrow keys): every point moved by the same amount.
    if (sizeUnchanged && sameCount) {
      let dx = curVerts[0].x - refVerts[0].x, dy = curVerts[0].y - refVerts[0].y;
      if (curVerts.every((p, i) => Math.abs(p.x - refVerts[i].x - dx) <= 1 && Math.abs(p.y - refVerts[i].y - dy) <= 1)) {
        // Figma places a dragged layer at "gesture start + pointer delta". When our last redraw did not
        // move the layer's origin as far (`lag`), Figma re-applies that part; a move nearer to Figma's
        // own position continues that gesture, one nearer to our render starts a new one.
        if (lag && Math.abs(dx - lag.x) < Math.abs(dx)) dx -= lag.x;
        if (lag && Math.abs(dy - lag.y) < Math.abs(dy)) dy -= lag.y;
        return { kind: 'shift', shift: { dx: half((baseShift.dx || 0) + dx), dy: half((baseShift.dy || 0) + dy) } };
      }
    }

    // Dragging an edge of the selection box (or one run in vector edit) moves the run on that edge:
    // an end that moved along its own side slides there, and the neighbouring segment stretches.
    if (sameCount) {
      const along = (side, a, b) => !SIDES[side] ? 0 : (side === 'left' || side === 'right') ? b.y - a.y : b.x - a.x;
      const ds = along(sa, refVerts[0], curVerts[0]);
      const de = along(sb, refVerts[refVerts.length - 1], curVerts[curVerts.length - 1]);
      if (Math.abs(ds) >= 0.5 || Math.abs(de) >= 0.5) {
        return {
          kind: 'ends',
          startOffset: half((Number(applied.startOffset) || 0) + ds),
          endOffset: half((Number(applied.endOffset) || 0) + de)
        };
      }
    }

    if (mainPts.length > 3) {
      const nextBend = extractBendOffsetFromEdit(curSegs, mainPts, bendOffset, curBox, expBox, curVerts, refVerts);
      if (nextBend) return { kind: 'bend', bendOffset: nextBend };
    }

    return { kind: 'snap-back' };
  },

  computeLeader: computeCalloutLeader,
  computeDiamondLeaderAnchor
};

// === MODULE: src/04-renderer.js ===
// ---------- placement ----------
function ancestors(n) {
  const out = []; let p = n.parent;
  while (p && p.type !== 'PAGE' && p.type !== 'DOCUMENT') { out.push(p); p = p.parent; }
  return out;
}
// Outermost container of n that does not also contain `other` (or n itself).
function escapeBox(n, other) {
  let R = box(n);
  const shared = new Set(ancestors(other).map(p => p.id));
  for (const p of ancestors(n)) {
    if (shared.has(p.id) || p.id === other.id) break;
    const pb = box(p);
    if (pb) R = pb;
  }
  return R;
}
// Frames the line should know about: everything frame-like at the level where the two ends'
// containers sit (Sections are looked into), near the two ends. Connectors and labels are skipped.
const FRAME_TYPES = ['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'GROUP'];
const LABEL_COST = 12, LABEL_CLEAR = 6;
function collectLcaItems(lca) {
  if (batchFrames && batchFrames.has(lca.id)) return batchFrames.get(lca.id);
  const items = [];
  const visit = (n, depth) => {
    const kids = n.children || [];
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i];
      if (c.visible === false) continue;
      const card = isDiamondBlock(c) || isDiamond(c);
      const lab = !card && isLabel(c);
      if (!card && !lab && isOurs(c)) continue;
      if (c.type === 'SECTION') { if (depth < 2) visit(c, depth + 1); continue; }
      if (!card && !lab && FRAME_TYPES.indexOf(c.type) === -1) continue;
      const R = lab ? null : box(c);
      if (!lab && !R) continue;
      items.push({ id: c.id, node: lab ? c : null, R, isCard: card, isLabel: lab, labelOwner: lab ? gpd(c, LABEL_KEY) : '' });
    }
  };
  try { visit(lca, 0); } catch (e) { /* best effort */ }
  if (batchFrames) batchFrames.set(lca.id, items);
  return items;
}
function routeFrames(a, b, A, B, selfId) {
  const setB = new Set([b].concat(ancestors(b)).map(n => n.id));
  let lca = figma.currentPage;
  if (setB.has(a.id)) lca = a;
  else for (const p of ancestors(a)) { if (setB.has(p.id)) { lca = p; break; } }
  const M = 500;
  const rx = Math.min(A.x, B.x) - M, ry = Math.min(A.y, B.y) - M;
  const rx2 = Math.max(A.x + A.w, B.x + B.w) + M, ry2 = Math.max(A.y + A.h, B.y + B.h) + M;
  const items = collectLcaItems(lca);
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.id === a.id || it.id === b.id) continue;
    if (it.isLabel && it.labelOwner === selfId) continue;
    let R = it.R;
    if (it.isLabel) {
      // Read live bounding box for sibling labels so connectors drawn later in the same batch see updated label spots
      const lb = alive(it.node) ? it.node.absoluteBoundingBox : null;
      if (!lb) continue;
      R = { x: lb.x, y: lb.y, w: lb.width, h: lb.height };
    }
    if (R.x > rx2 || R.y > ry2 || R.x + R.w < rx || R.y + R.h < ry) continue;
    if (it.isLabel) {
      out.push({ x: R.x, y: R.y, w: R.w, h: R.h, cost: LABEL_COST, clear: LABEL_CLEAR });
    } else {
      out.push(R);
    }
    if (out.length > 120) break;
  }
  return out;
}
function insideInstance(n) {
  let p = n;
  while (p && p.type !== 'PAGE') { if (p.type === 'INSTANCE') return true; p = p.parent; }
  return false;
}
// Put the connector in the closest shared Section / plain Frame so it moves with it.
function chooseParent(a, b) {
  const bAnc = new Set(ancestors(b).map(n => n.id));
  for (const p of ancestors(a)) {
    if (!bAnc.has(p.id) || insideInstance(p)) continue;
    if (p.type === 'SECTION') return p;
    if ((p.type === 'FRAME' || p.type === 'COMPONENT') && p.layoutMode === 'NONE') return p;
  }
  return figma.currentPage;
}

// Several lines leaving (or arriving at) the same side of the same object get their own points,
// LANE px apart around the side's center, ordered by where each line goes so they never cross
// at the start. One line stays exactly on the center; diamonds' points are never spread.
async function slotOffset(selfId, endNode, side, role, selfFar) {
  const E = box(endNode);
  if (!SIDES[side] || !E || isDiamond(endNode)) return { off: 0, list: [] };
  const vert = side === 'left' || side === 'right';   // points spread along y for left/right sides
  const list = [{ id: selfId, key: vert ? selfFar.y : selfFar.x, self: true }];
  const peerIds = connectorsAt(endNode.id).filter(id => id !== selfId && connectorIds.has(id));
  if (peerIds.length) {
    await prefetchNodes(peerIds);
    const matched = [];
    const farIds = [];
    for (const id of peerIds) {
      const c = await getNodeCached(id);
      const pd = alive(c) ? readData(c) : null;
      if (!pd) continue;
      const mine = role === 'from' ? (pd.from === endNode.id && pd.sa === side) : (pd.to === endNode.id && pd.sb === side);
      if (!mine) continue;
      const farId = role === 'from' ? pd.to : pd.from;
      matched.push({ id, c, pd, farId });
      farIds.push(farId);
    }
    if (farIds.length) await prefetchNodes(farIds);
    for (const m of matched) {
      const far = await getNodeCached(m.farId);
      const fb = alive(far) ? box(far) : null;
      if (!fb) continue;
      list.push({ id: m.id, key: vert ? fb.y + fb.h / 2 : fb.x + fb.w / 2, c: m.c, pd: m.pd });
    }
  }
  list.sort((p, q) => (p.key - q.key) || (p.id < q.id ? -1 : 1));
  const n = list.length, len = vert ? E.h : E.w;
  const gap = Math.min(LANE, (len - 4) / Math.max(1, n));
  list.forEach((e, i) => { e.off = n > 1 ? Math.round((i - (n - 1) / 2) * gap * 2) / 2 : 0; });
  return { off: list.find(e => e.self).off, list };
}
// Peers whose point should move because a line joined or left their side → redraw them too.
function reslot(list, role, selfId) {
  list.forEach(e => {
    if (e.self || !e.pd) return;
    const cur = role === 'from' ? (e.pd.o0 || 0) : (e.pd.o3 || 0);
    if (Math.abs(cur - e.off) < 0.01) return;
    e.pd.ver = -1; writeData(e.c, e.pd);   // forces a redraw on the next pass
    pendingIds.add(e.id);
  });
}

function placeVectorAt(v, x, y) {
  if (hasVectorTransformDistortion(v)) {
    v.relativeTransform = [[1, 0, x], [0, 1, y]];
    return;
  }
  setNum(v, 'x', x);
  setNum(v, 'y', y);
}

// Pure Figma Adapter: projects a validated ConnectorPlan onto VectorNode `v` (z-order, position, network, stroke).
async function projectPlanToVector(v, plan, s, w) {
  const { putMainInFront, mainVerts, minX, minY } = plan;
  const par = v.parent;
  if (par && 'children' in par && par.type !== 'INSTANCE') {
    if (!putMainInFront) {
      if (par.children[0] !== v) { try { par.insertChild(0, v); } catch (e) { /* ignore */ } }
    } else if (par.children[par.children.length - 1] !== v) {
      try { par.appendChild(v); } catch (e) { /* ignore */ }
    }
  }
  const off = parentOffset(par);
  placeVectorAt(v, minX - off.x, minY - off.y);

  const hasStartOv = !!plan.startSeg;
  const hasEndOv = !!plan.endSeg;
  let vertices, segments;
  if (s.path === 'elbow' && plan.network) {
    vertices = plan.network.vertices.map(p => ({
      x: p.x - minX, y: p.y - minY,
      strokeCap: p.isStart ? (hasStartOv ? 'NONE' : s.startCap) : p.isEnd ? (hasEndOv ? 'NONE' : s.endCap) : 'NONE',
      strokeJoin: 'ROUND', cornerRadius: p.cornerRadius
    }));
    segments = plan.network.segments.map(sg => ({
      start: sg.start, end: sg.end, tangentStart: { x: 0, y: 0 }, tangentEnd: { x: 0, y: 0 }
    }));
  } else {
    const mainSegs = (putMainInFront || s.path !== 'elbow')
      ? plan.segs
      : mainVerts.slice(0, -1).map((_, i) => ({ start: i, end: i + 1 }));
    const last = mainVerts.length - 1;
    vertices = mainVerts.map((p, i) => ({
      x: p.x - minX, y: p.y - minY,
      strokeCap: i === 0 ? (hasStartOv ? 'NONE' : s.startCap) : i === last ? (hasEndOv ? 'NONE' : s.endCap) : 'NONE',
      strokeJoin: 'ROUND', cornerRadius: 0
    }));
    segments = mainSegs.map(sg => ({
      start: sg.start, end: sg.end,
      tangentStart: sg.tangentStart || { x: 0, y: 0 },
      tangentEnd: sg.tangentEnd || { x: 0, y: 0 }
    }));
  }
  try {
    await v.setVectorNetworkAsync({ vertices, segments, regions: [] });
  } catch (e) {
    vertices.forEach(vt => { if (SAFE_CAPS.indexOf(vt.strokeCap) === -1) vt.strokeCap = 'ARROW_EQUILATERAL'; });
    await v.setVectorNetworkAsync({ vertices, segments, regions: [] });
  }
  if (v.fills.length) v.fills = [];
  setPaints(v, 'strokes', [{ type: 'SOLID', color: hexToRgb(s.color) }]);
  setNum(v, 'strokeWeight', w);
  setDash(v, s.dashed ? DASH.slice() : []);
  return vertices.map(vt => ({ x: Math.round((minX + vt.x) * 100) / 100, y: Math.round((minY + vt.y) * 100) / 100 }));
}

// ---------- drawing ----------
async function draw(v) {
  const d = readData(v);
  if (!d) return false;
  await prefetchNodes([d.from, d.to]);
  const a = await getNodeCached(d.from);
  const b = await getNodeCached(d.to);
  if (!alive(a) || !alive(b) || !box(a) || !box(b)) { await handleMissing(v, d, a, b); return false; }
  d.fa = fingerprint(a); d.fb = fingerprint(b);
  if (d.orphanSince) { delete d.orphanSince; orphanIds.delete(v.id); await setConnectorHidden(v, d, false); }

  const A = box(a), B = box(b);
  const s = Object.assign({}, DEFAULTS, d.style);
  const sides0 = resolveSides(A, B, s, 0);
  const cA = { x: A.x + A.w / 2, y: A.y + A.h / 2 }, cB = { x: B.x + B.w / 2, y: B.y + B.h / 2 };
  const [slotA, slotB] = await Promise.all([
    slotOffset(v.id, a, sides0[0], 'from', cB),
    slotOffset(v.id, b, sides0[1], 'to', cA)
  ]);
  const others = [];
  if (s.path === 'elbow') linePts.forEach((pts, id) => { if (id !== v.id && connectorIds.has(id)) others.push(pts); });
  const EA = escapeBox(a, b), EB = escapeBox(b, a);
  const frameObstacles = routeFrames(a, b, A, B, v.id);
  const nestedEnd = topOf(a).id !== a.id || topOf(b).id !== b.id;

  // 1. Compute validated layout through ConnectorGeometry Seam (0px continuity guaranteed)
  const plan = ConnectorGeometry.computeLayout({
    A, B, style: s, EA, EB, frameObstacles, others, nestedEnd,
    bendOffset: d.bendOffset || null,
    startOffset: d.startOffset || 0,
    endOffset: d.endOffset || 0,
    shift: d.shift || null,
    verticalOffset: d.verticalOffset || 0,
    slotAOff: slotA.off,
    slotBOff: slotB.off,
    labelCost: LABEL_COST
  });
  // The designer's adjustments stay as they set them; `applied` records what fits right now.
  d.applied = {
    bendOffset: plan.bendOffset && (plan.bendOffset.dx || plan.bendOffset.dy) ? plan.bendOffset : null,
    startOffset: plan.startOffset || 0,
    endOffset: plan.endOffset || 0,
    shift: plan.shift
  };

  // 2. Project plan onto main VectorNode + front-layer split-Z overlays
  const w = Math.max(0.5, Number(s.width) || 1);
  const renderedVerts = await projectPlanToVector(v, plan, s, w);
  setName(v, formatConnectorName(a, b));
  await syncOverlaySegment(v, d, 'startOverlayId', plan.startSeg, s.startCap, 'NONE', s, w);
  await syncOverlaySegment(v, d, 'endOverlayId', plan.endSeg, 'NONE', s.endCap, s, w);

  // 3. Persist state & notify peers affected by slot or CAD-crossing changes
  const { labelAnchor, labelMid, labelDir, mainVerts } = plan;
  const prevVer = Number(d.ver) || 0;
  const prevPts = Array.isArray(d.pts) ? d.pts : null;
  const newPts = s.path === 'curved' ? [plan.verts[0], plan.mid, plan.verts[plan.verts.length - 1]] : plan.verts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const ptsChanged = !ptsEqual(prevPts, newPts);
  if (prevVer > 0 && prevVer < 23 && !d.userMovedLabel) {
    delete d.labelT;
    if (d.style && d.style.labelPos && d.style.labelPos !== 'center') {
      d.style = Object.assign({}, d.style, { labelPos: 'center' });
      s.labelPos = 'center';
    }
  }
  d.sig = sigOf(A, B);
  d.sa = plan.sides[0]; d.sb = plan.sides[1]; d.o0 = plan.o0; d.o3 = plan.o3;
  d.ver = RENDER_VERSION;
  d.mid = { x: labelMid.x, y: labelMid.y };
  d.pts = newPts;
  d.mainPts = mainVerts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  d.renderedVerts = renderedVerts;
  d.mainBox = plan.mainBox;
  ConnectorRepository.syncChildren(v.id, d);
  linePts.set(v.id, newPts);
  if (batchData) batchData.set(v.id, d);
  // A line joined or left this side → neighbours move to their new points; then route this line
  // once more so it runs cleanly beside them.
  const before = pendingIds.size;
  reslot(slotA.list, 'from', v.id); reslot(slotB.list, 'to', v.id);
  const didReslot = pendingIds.size > before;
  if (ptsChanged && s.path === 'elbow') {
    // Notify any peer whose vertical segment crosses (or used to cross) this line's horizontal segment
    // so its CAD crossing gap updates (or heals) in one single pass without looping.
    const peersToUpdate = [];
    linePts.forEach((opts, oid) => {
      if (oid === v.id || !connectorIds.has(oid)) return;
      if (hasHorizCrossingVert(newPts, opts) || hasHorizCrossingVert(prevPts, opts)) {
        peersToUpdate.push(oid);
      }
    });
    if (peersToUpdate.length) {
      await prefetchNodes(peersToUpdate);
      for (const oid of peersToUpdate) {
        const peer = await getNodeCached(oid);
        const pd = alive(peer) ? readData(peer) : null;
        if (pd) {
          pd.ver = -1;
          writeData(peer, pd);
          pendingIds.add(oid);
        }
      }
    }
  }
  if (didReslot) {
    d.ver = -1; pendingIds.add(v.id);
  }
  if (pendingIds.size > before) {
    try { schedule(); } catch (e) { /* ignore */ }
  }
  // Single consolidated writeData happens at the end of placeLabel (zero duplicate JSON.stringify / IPC)
  await placeLabel(v, d, labelMid, labelDir, s, labelAnchor, prevPts);
  if (isDiamond(b)) { let di = {}; try { di = JSON.parse(gpd(b, DIAMOND_KEY)); } catch (e) { /* none */ } if (!di.tone) { setPaints(b, 'strokes', [{ type: 'SOLID', color: IF_STROKE }]); setPaints(b, 'fills', [{ type: 'SOLID', color: BLOCK_FILL }]); } }   // diamonds stay yellow unless given their own color
  if (tipConnector && tipConnector.id === v.id) positionTip();
  return true;
}

async function syncOverlaySegment(v, d, key, segPts, startCap, endCap, s, w) {
  let ov = d[key] ? await getNodeCached(d[key]) : null;
  if (!alive(ov)) ov = null;
  if (!segPts || segPts.length < 2) {
    if (ov) { ConnectorRepository.unregisterOverlay(ov.id); ov.remove(); }
    delete d[key];
    return;
  }
  const par = v.parent;
  if (!ov) {
    ov = figma.createVector();
    ov.name = v.name + (key === 'startOverlayId' ? ' (start)' : ' (end)');
    par.appendChild(ov);
    spd(ov, OVERLAY_KEY, v.id);
    ConnectorRepository.registerOverlay(ov.id, v.id);
    d[key] = ov.id;
  } else {
    setName(ov, v.name + (key === 'startOverlayId' ? ' (start)' : ' (end)'));
    ConnectorRepository.registerOverlay(ov.id, v.id);
    if (ov.parent !== par) {
      par.appendChild(ov);
    } else if (par.children[par.children.length - 1] !== ov) {
      try { par.appendChild(ov); } catch (e) { /* ignore */ }
    }
  }

  let minX = Infinity, minY = Infinity;
  segPts.forEach(p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); });
  const off = parentOffset(par);
  placeVectorAt(ov, minX - off.x, minY - off.y);

  const verts = segPts.map((p, i) => ({
    x: p.x - minX,
    y: p.y - minY,
    strokeCap: i === 0 ? startCap : endCap,
    strokeJoin: 'ROUND',
    cornerRadius: 0
  }));
  try {
    await ov.setVectorNetworkAsync({ vertices: verts, segments: [{ start: 0, end: 1 }], regions: [] });
  } catch (e) {
    verts.forEach(vt => { if (SAFE_CAPS.indexOf(vt.strokeCap) === -1) vt.strokeCap = 'ARROW_EQUILATERAL'; });
    await ov.setVectorNetworkAsync({ vertices: verts, segments: [{ start: 0, end: 1 }], regions: [] });
  }
  if (ov.fills.length) ov.fills = [];
  setPaints(ov, 'strokes', [{ type: 'SOLID', color: hexToRgb(s.color) }]);
  setNum(ov, 'strokeWeight', w);
  setDash(ov, s.dashed ? DASH.slice() : []);
  if (ov.visible !== v.visible) ov.visible = v.visible;
  ConnectorRepository.recordOverlayProjection(ov);
}

// Callout Leader for detached Condition / Branch cards (> 20px from line/diamond):
// 1px 50%-opacity dashed straight line + 5px solid circle anchor dot on the line/diamond.
async function syncCalloutLeader(ownerId, parent, cardNode, anchorPt, toneHex, existingLeaderId, threshold) {
  let ld = existingLeaderId ? await figma.getNodeByIdAsync(existingLeaderId) : null;
  if (!alive(ld)) ld = null;
  const cardBox = alive(cardNode) ? box(cardNode) : null;
  const geom = (cardBox && anchorPt) ? computeCalloutLeader(cardBox, anchorPt, threshold != null ? threshold : 36) : null;
  if (!geom) {
    if (ld) { ConnectorRepository.unregisterLeader(ld.id); ld.remove(); }
    return null;
  }
  if (!ld) {
    ld = figma.createVector();
    ld.name = 'Leader';
    parent.appendChild(ld);
    spd(ld, LEADER_KEY, ownerId);
    ConnectorRepository.registerLeader(ld.id);
  } else {
    ConnectorRepository.registerLeader(ld.id);
    if (ld.parent !== parent) parent.appendChild(ld);
  }
  // Keep leader tucked cleanly right underneath the card
  if (alive(cardNode) && cardNode.parent === parent) {
    const cIdx = parent.children.indexOf(cardNode);
    const lIdx = parent.children.indexOf(ld);
    if (cIdx >= 0 && lIdx > cIdx) {
      try { parent.insertChild(cIdx, ld); } catch (e) { /* ignore */ }
    }
  }
  const minX = Math.min(geom.from.x, geom.to.x), minY = Math.min(geom.from.y, geom.to.y);
  const off = parentOffset(parent);
  setNum(ld, 'x', minX - off.x);
  setNum(ld, 'y', minY - off.y);
  const verts = [
    { x: geom.from.x - minX, y: geom.from.y - minY, strokeCap: 'NONE', strokeJoin: 'ROUND', cornerRadius: 0 },
    { x: geom.to.x - minX, y: geom.to.y - minY, strokeCap: 'CIRCLE_FILLED', strokeJoin: 'ROUND', cornerRadius: 0 }
  ];
  const seg = {
    start: 0,
    end: 1,
    tangentStart: geom.tangentStart || { x: 0, y: 0 },
    tangentEnd: geom.tangentEnd || { x: 0, y: 0 }
  };
  try {
    await ld.setVectorNetworkAsync({ vertices: verts, segments: [seg], regions: [] });
  } catch (e) {
    verts[1].strokeCap = 'ROUND';
    await ld.setVectorNetworkAsync({ vertices: verts, segments: [seg], regions: [] });
  }
  if (ld.fills.length) ld.fills = [];
  const rgb = hexToRgb(toneHex || IF_TAG);
  setPaints(ld, 'strokes', [{ type: 'SOLID', color: rgb, opacity: 0.65 }]);
  setNum(ld, 'strokeWeight', 1.25);
  setDash(ld, [3, 3]);
  return ld.id;
}

// Moves a node onto `parent` without moving it on the canvas. Returns whether it moved.
function keepOnLayer(node, parent) {
  if (node.parent === parent) return false;
  const transform = node.absoluteTransform;
  const off = parentOffset(parent);
  parent.appendChild(node);
  node.x = transform[0][2] - off.x;
  node.y = transform[1][2] - off.y;
  return true;
}
function keepCalloutWithOwner(card, owner) { keepOnLayer(card, owner.parent); }
// A line lives on the layer its two ends share. Dragging it over a screen makes Figma drop it into
// that frame, where it gets clipped; this puts it back. Its label, stubs and leader follow on draw.
function keepConnectorHome(v, a, b) { return keepOnLayer(v, chooseParent(a, b)); }

async function syncBlockLeaderLive(lab) {
  if (!alive(lab) || gpd(lab, 'style') !== 'block') return;
  const cid = gpd(lab, LABEL_KEY);
  if (!cid) return;
  const v = await figma.getNodeByIdAsync(cid);
  const d = alive(v) ? readData(v) : null;
  if (!d || !d.mid) return;
  const tone = (d.style && (d.style.tone || d.style.color)) || IF_TAG;
  keepCalloutWithOwner(lab, v);
  const nextId = await syncCalloutLeader(v.id, v.parent, lab, d.mid, tone, d.leaderId);
  if (nextId !== (d.leaderId || null)) {
    if (nextId) d.leaderId = nextId; else delete d.leaderId;
    writeData(v, d);
    const ch = connChildren.get(v.id);
    if (ch) ch.leaderId = nextId;
  }
}

// Labels are hug-content auto-layout frames, so you can edit the text right on the canvas.
async function placeLabel(v, d, mid, dir, s, labelAnchor, prevPts) {
  const labelGapW = labelAnchor ? labelAnchor.gapWidth : 0;
  const labelGapLeft = labelAnchor ? labelAnchor.gapLeft : null;
  const labelGapRight = labelAnchor ? labelAnchor.gapRight : null;
  const labelSegW = labelAnchor ? labelAnchor.segWidth : 0;
  let lab = d.labelId ? await getNodeCached(d.labelId) : null;
  if (!alive(lab)) lab = null;

  // Text edited directly on the canvas wins over the stored label.
  if (lab) {
    const tNode = labelTextNode(lab);
    if (tNode && typeof d.labelSynced === 'string' && tNode.characters !== d.labelSynced) {
      d.label = tNode.characters;
      if (tNode.characters.trim() && tNode.characters.trim() !== INLINE_PLACEHOLDER && tNode.characters.trim() !== PLACEHOLDER) {
        delete d.isPlaceholder;
      }
    }
  }
  // Labels are a Group wrapping an auto-layout frame (groups show no name on the canvas).
  // Rebuild anything older: plain groups, or bare frames from the previous version.
  const isCurrent = lab && lab.type === 'GROUP' && lab.children.length === 1 && lab.children[0].type === 'FRAME' && lab.children[0].layoutMode !== 'NONE';
  if (lab && !isCurrent) { labelIds.delete(lab.id); lab.remove(); lab = null; delete d.labelColor; }
  // Rebuild when the label style changed (chip ↔ block) or the label predates styles.
  const want = s.labelStyle === 'block' ? 'block' : 'chip';
  const pts = d.pts && d.pts.length > 1 ? d.pts : null;
  // A chip the user dragged: project onto the PREVIOUS path (`prevPts`) so dragging a label and then
  // moving a frame still preserves the manual drag position without misprojecting onto the new path.
  const refPts = (prevPts && prevPts.length > 1) ? prevPts : pts;
  if (lab && want === 'chip' && gpd(lab, 'style') === 'chip' && refPts && d.labelLast) {
    const c0 = centerOf(lab);
    if (c0 && Math.hypot(c0.x - d.labelLast.x, c0.y - d.labelLast.y) > 3) {
      d.labelT = tOfPoint(refPts, c0);
      // Which side of the line it was dropped on: left / center / right
      // (above / center / below on horizontal lines). It stays on that side from now on.
      const q = pointAtT(refPts, d.labelT);
      const vert = q.dir && Math.abs(q.dir.y) > Math.abs(q.dir.x);
      const offN = vert ? c0.x - q.x : c0.y - q.y;
      const half = (vert ? lab.width : lab.height) / 2;
      const side = Math.abs(offN) < Math.max(6, half * 0.5) ? 'center' : vert ? (offN < 0 ? 'left' : 'right') : (offN < 0 ? 'top' : 'bottom');
      d.style = Object.assign({}, d.style, { labelPos: side });
      d.keepLabel = true;       // moved by hand → it's a real label now
      d.userMovedLabel = true;  // lock to user's manual position
      s.labelPos = side;
    }
  }
  // Switching chip ↔ block: the new one goes exactly where the old one was.
  let placeAt = d.placeAt || null;   // one-shot spot (e.g. where the pills were)
  delete d.placeAt;
  if (lab && gpd(lab, 'style') !== want) {
    placeAt = centerOf(lab) || placeAt;
    labelIds.delete(lab.id); lab.remove(); lab = null;
  }
  if (placeAt && want === 'chip' && pts) d.labelT = tOfPoint(pts, placeAt);

  let text = String(d.label || '').trim();
  if (!text && diamondIds.has(d.from)) {
    text = d.branchDefaultLabel || 'Yes';
    d.label = text;
    delete d.labelSynced;
  }
  if (!text) {
    if (lab) { labelIds.delete(lab.id); lab.remove(); }
    if (d.leaderId) { const ld = await figma.getNodeByIdAsync(d.leaderId); if (alive(ld)) { leaderIds.delete(ld.id); ld.remove(); } delete d.leaderId; }
    delete d.labelId; delete d.labelSynced; delete d.labelColor;
    writeData(v, d);
    return;
  }

  await ensureFontLoaded(LABEL_FONT);
  await ensureFontLoaded(LABEL_BOLD);
  const parent = v.parent;
  let t;
  const created = !lab;
  if (!lab) {
    const inner = want === 'block' ? buildBlock() : buildChip();
    parent.appendChild(inner);
    const near = placeAt || (pts && d.labelT != null ? pointAtT(pts, d.labelT) : mid);
    const off0 = parentOffset(parent);
    inner.x = Math.round(near.x - off0.x); inner.y = Math.round(near.y - off0.y);   // build in place, no flash at the corner
    lab = figma.group([inner], parent);
    lab.name = inner.name;
    inner.name = want === 'block' ? 'Block' : 'Chip';
    t = labelTextNode(lab);
    spd(lab, LABEL_KEY, v.id);
    spd(lab, 'style', want);
    d.labelId = lab.id;
    labelIds.add(lab.id);
  } else {
    keepCalloutWithOwner(lab, v);
    t = labelTextNode(lab);
    if (!t) { t = figma.createText(); t.name = 'Label text'; t.fontName = LABEL_BOLD; t.fontSize = 12; t.fills = [{ type: 'SOLID', color: WHITE }]; lab.children[0].appendChild(t); }
  }

  if (t.characters !== text) {
    try { await ensureFontLoaded(t.fontName); } catch (e) { /* mixed fonts — fall back */ t.fontName = LABEL_BOLD; }
    t.characters = text;
  }
  setName(lab, formatLabelLayerName(want, text));
  delete d.labelColor;
  if (want === 'block') styleIfBlock(lab);   // tag color applied just below
  applyTone(lab, s.tone);   // chip / block tag follow the element's color
  if (want === 'chip') {
    const innerChip = lab.type === 'GROUP' ? lab.children[0] : lab;
    const isPh = !!(d.isPlaceholder && (text === INLINE_PLACEHOLDER || text === PLACEHOLDER));
    const maxW = computeChipMaxWidth(labelSegW, labelGapW);
    const maxTextW = Math.max(44, maxW - 20);
    if (innerChip) {
      setNum(innerChip, 'cornerRadius', 12);
      setNum(innerChip, 'opacity', isPh ? 0.82 : 1);
      setDash(innerChip, isPh ? [3, 3] : []);
    }
    try {
      await ensureFontLoaded(t.fontName);
      t.lineHeight = { unit: 'PIXELS', value: 16 };
      t.textTruncation = 'DISABLED';
    } catch (e) { /* mixed fonts */ }
    // Adaptive wrap: short text hugs cleanly as a pill; long text wraps within gap-aware maxW without truncating.
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
    if (t.width > maxTextW) {
      t.textAutoResize = 'HEIGHT';
      t.resize(maxTextW, Math.max(16, t.height));
    }
    spd(lab, 'maxW', String(maxW));
    setNum(t, 'opacity', isPh ? 0.72 : 1);
  }
  d.labelSynced = t.characters;

  // Block statements stay where they are: they're placed (centered on the line) only
  // when first created or switched to Block; after that, moving the block or its
  // objects never snaps it back.
  const realign = !!d.realign; delete d.realign;   // alignment picked in the toolbar → move the block once
  if (want === 'block' && !created && !realign) {
    anchorLabelGrowth(lab);
    d.labelLast = centerOf(lab);
    if (mid) {
      const nextLd = await syncCalloutLeader(v.id, parent, lab, mid, s.tone || s.color, d.leaderId);
      if (nextLd) d.leaderId = nextLd; else delete d.leaderId;
    }
    writeData(v, d);
    return;
  }

  const bw = lab.width, bh = lab.height;
  const off = parentOffset(parent);
  // Position: centered on the line, or beside it (left/right; above/below on horizontal lines).
  const LABEL_OFFSET = 6;
  let base = mid;
  if (want === 'block' && realign && pts) { const c1 = centerOf(lab); base = c1 ? pointAtT(pts, tOfPoint(pts, c1)) : mid; dir = base.dir || dir; }
  else if (want === 'block' && placeAt) base = placeAt;
  else if (pts && d.userMovedLabel && d.labelT != null) { const q = pointAtT(pts, d.labelT); base = q; dir = q.dir; }
  let cx = base.x, cy = base.y;
  const pos = want === 'block' && !realign ? 'center' : (s.labelPos || 'center');
  if (pos !== 'center') {
    // The edge nearest the anchor point stays put: left / right beside it, top / bottom above / below.
    const gap = LABEL_OFFSET + Math.max(1, Number(s.width) || 1) / 2;
    if (pos === 'left') cx -= bw / 2 + gap;
    else if (pos === 'right') cx += bw / 2 + gap;
    else if (pos === 'top') cy -= bh / 2 + gap;
    else if (pos === 'bottom') cy += bh / 2 + gap;
  }
  // Keep auto-placed Chip labels strictly inside the inter-frame dark gap AND never straddling
  // an elbow bend corner, while still honoring manual drags (d.userMovedLabel).
  let liftedForCorner = false;
  if (want === 'chip' && !d.userMovedLabel) {
    const adj = placeChipAvoidingCorners(cx, cy, bw, bh, pts, labelGapLeft, labelGapRight, s.radius, pos, s.width);
    cx = adj.cx;
    cy = adj.cy;
    liftedForCorner = !!adj.lifted;
  }
  // Align the chip's text to the line: right of the line → left-aligned, centered → centered,
  // left of the line → right-aligned (the edge near the line stays put as the text changes).
  if (want === 'chip') {
    const align = pos === 'right' ? 'LEFT' : pos === 'left' ? 'RIGHT' : 'CENTER';
    if (t.textAlignHorizontal !== align) t.textAlignHorizontal = align;
    const inner = lab.children[0];
    const pa = align === 'LEFT' ? 'MIN' : align === 'RIGHT' ? 'MAX' : 'CENTER';
    if (inner && inner.layoutMode !== 'NONE' && inner.primaryAxisAlignItems !== pa) inner.primaryAxisAlignItems = pa;
  }
  setNum(lab, 'x', Math.round(cx - off.x - bw / 2));
  if (want === 'chip') {
    // Chips always stay vertically centered on their anchor (multi-line wraps symmetrically around the line).
    setNum(lab, 'y', Math.round(cy - off.y - bh / 2));
  } else {
    const h0 = Math.min(bh, parseFloat(gpd(lab, 'h0')) || bh);
    setNum(lab, 'y', Math.round(cy - off.y + h0 / 2 - bh));
  }
  spd(lab, 'h', String(bh));
  spd(lab, 'w', String(bw));
  spd(lab, 'ax', want !== 'chip' ? 'left' : pos === 'left' ? 'right' : pos === 'right' ? 'left' : 'center');
  { const h0 = parseFloat(gpd(lab, 'h0')); if (!h0 || bh < h0) spd(lab, 'h0', String(bh)); }
  d.labelLast = centerOf(lab);   // so a later drag can be told apart from our own placement
  if (want === 'block' && mid) {
    const nextLd = await syncCalloutLeader(v.id, parent, lab, mid, s.tone || s.color, d.leaderId);
    if (nextLd) d.leaderId = nextLd; else delete d.leaderId;
  } else if (d.leaderId) {
    const ld = await figma.getNodeByIdAsync(d.leaderId);
    if (alive(ld)) { leaderIds.delete(ld.id); ld.remove(); }
    delete d.leaderId;
  }
  if ((tipLabel && tipLabel.id === lab.id) || (tipConnector && tipConnector.id === v.id)) positionTip();
  writeData(v, d);
}

// Labels grow upward: when the text wraps to more lines, keep the bottom edge where it was
// so the card never spills down over the line below it.
function anchorLabelGrowth(lab) {
  if (!alive(lab)) return false;
  // Live-wrap chip labels while typing on the canvas so they stay inside the segment maxW
  const isChip = gpd(lab, 'style') === 'chip';
  const tLive = labelTextNode(lab);
  if (tLive) {
    const kind = isDiamondBlock(lab) ? 'diamond' : (isChip ? 'chip' : 'block');
    setName(lab, formatLabelLayerName(kind, tLive.characters));
  }
  if (isChip) {
    const maxW = parseFloat(gpd(lab, 'maxW')) || 180;
    const maxTextW = Math.max(44, maxW - 20);
    const t = labelTextNode(lab);
    if (t) {
      try {
        if (t.textAutoResize === 'WIDTH_AND_HEIGHT' && t.width > maxTextW) {
          t.textAutoResize = 'HEIGHT';
          t.resize(maxTextW, Math.max(16, t.height));
        }
      } catch (e) { /* ignore live resize errors */ }
    }
  }
  const h = lab.height, w = lab.width;
  const prev = parseFloat(gpd(lab, 'h'));
  let moved = false;
  if (prev && Math.abs(h - prev) > 0.5) {
    lab.y = Math.round(lab.y - (h - prev) * (isChip ? 0.5 : 1));
    moved = true;
  }
  spd(lab, 'h', String(h));
  // Width: keep the edge (or center) that faces the line — centered chips stay centered,
  // chips left of the line keep their right edge, chips right of it keep their left edge.
  const prevW = parseFloat(gpd(lab, 'w'));
  const ax = gpd(lab, 'ax') || 'left';
  if (prevW && Math.abs(w - prevW) > 0.5 && ax !== 'left') {
    lab.x = Math.round(lab.x - (w - prevW) * (ax === 'center' ? 0.5 : 1));
    moved = true;
  }
  spd(lab, 'w', String(w));
  const h0 = parseFloat(gpd(lab, 'h0'));
  if (!h0 || h < h0) spd(lab, 'h0', String(h));
  if (moved) {
    // Sync in-memory labelLast immediately (avoids async race with next draw), then persist
    try {
      const cid = gpd(lab, LABEL_KEY);
      if (cid) {
        const nextCenter = centerOf(lab);
        const cached = batchData ? batchData.get(cid) : null;
        if (cached) cached.labelLast = nextCenter;
        figma.getNodeByIdAsync(cid).then(v => { const d = alive(v) ? readData(v) : null; if (d) { d.labelLast = nextCenter; writeData(v, d); } });
      }
    } catch (e) { /* ignore */ }
    if (tipLabel && tipLabel.id === lab.id) positionTip();
  }
  return moved;
}

// Chip: blue pill with white text (same as the IF tag on the decision card).
function buildChip() {
  const lab = figma.createFrame();
  lab.name = 'Label';
  lab.layoutMode = 'HORIZONTAL';
  lab.primaryAxisSizingMode = 'AUTO';
  lab.counterAxisSizingMode = 'AUTO';
  lab.primaryAxisAlignItems = 'CENTER';
  lab.counterAxisAlignItems = 'CENTER';
  lab.paddingLeft = lab.paddingRight = 10;
  lab.paddingTop = lab.paddingBottom = 4;
  lab.cornerRadius = 12;
  lab.cornerSmoothing = 0.6;
  lab.clipsContent = false;
  lab.fills = [{ type: 'SOLID', color: CHIP_FILL }];
  lab.strokes = [{ type: 'SOLID', color: CHIP_STROKE }];
  lab.strokeWeight = 1;
  const t = figma.createText();
  t.name = 'Label text';
  t.fontName = LABEL_BOLD;
  t.fontSize = 12;
  t.lineHeight = { unit: 'PIXELS', value: 16 };
  t.textTruncation = 'DISABLED';
  t.fills = [{ type: 'SOLID', color: WHITE }];
  t.textAutoResize = 'WIDTH_AND_HEIGHT';
  lab.appendChild(t);
  return lab;
}

// Block: concentric dark decision card (R_outer 16 = R_inner 6 + uniform 10px padding),
// borderless tinted IF badge + 13px/19px Medium body, hug width [120..210px] so short text never feels hollow.
function sizeBlockText(inner, t) {
  if (!inner || !t) return;
  const maxTextW = BLOCK_WIDTH - 20;
  try {
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
    if (t.width > maxTextW) {
      t.textAutoResize = 'HEIGHT';
      t.resize(maxTextW, Math.max(19, t.height));
      inner.counterAxisSizingMode = 'FIXED';
      inner.resize(BLOCK_WIDTH, Math.max(40, inner.height));
      inner.primaryAxisSizingMode = 'AUTO';
      t.layoutSizingHorizontal = 'FILL';
    } else {
      inner.counterAxisSizingMode = 'AUTO';
      inner.primaryAxisSizingMode = 'AUTO';
      inner.minWidth = BLOCK_MIN_WIDTH;
      inner.maxWidth = BLOCK_WIDTH;
    }
  } catch (e) { /* ignore sizing errors */ }
}

function buildBlock() {
  const lab = figma.createFrame();
  lab.name = 'Label · Block';
  lab.layoutMode = 'VERTICAL';
  lab.counterAxisSizingMode = 'AUTO';
  lab.primaryAxisSizingMode = 'AUTO';
  lab.minWidth = BLOCK_MIN_WIDTH;
  lab.maxWidth = BLOCK_WIDTH;
  lab.counterAxisAlignItems = 'MIN';
  lab.paddingLeft = lab.paddingRight = 10;
  lab.paddingTop = lab.paddingBottom = 10;
  lab.itemSpacing = 8;
  lab.cornerRadius = 16;
  lab.cornerSmoothing = 0.6;
  lab.clipsContent = false;
  lab.fills = [{ type: 'SOLID', color: BLOCK_FILL }];
  lab.strokes = [{ type: 'SOLID', color: WHITE, opacity: 0.08 }];
  lab.strokeWeight = 1;
  lab.strokeAlign = 'INSIDE';
  lab.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.32 }, offset: { x: 0, y: 6 }, radius: 20, spread: 0, visible: true, blendMode: 'NORMAL' }];
  const tag = buildChip();
  tag.name = 'Tag';
  tag.counterAxisSizingMode = 'FIXED';
  tag.resize(28, 20);
  tag.primaryAxisSizingMode = 'AUTO';
  tag.paddingLeft = tag.paddingRight = 7;
  tag.paddingTop = tag.paddingBottom = 0;
  tag.cornerRadius = 6;   // mathematically concentric: 6px + 10px padding = 16px outer radius
  tag.cornerSmoothing = 0.6;
  tag.strokes = [];
  const tagText = tag.findOne(n => n.type === 'TEXT');
  tagText.name = 'Tag text';
  tagText.fontName = LABEL_BOLD;
  tagText.fontSize = 10;
  tagText.lineHeight = { unit: 'PIXELS', value: 14 };
  tagText.letterSpacing = { unit: 'PERCENT', value: 6 };
  tagText.characters = 'IF';
  lab.appendChild(tag);
  const t = figma.createText();
  t.name = 'Label text';
  t.fontName = LABEL_FONT;
  t.fontSize = 13;
  t.lineHeight = { unit: 'PIXELS', value: 19 };
  t.fills = [{ type: 'SOLID', color: WHITE, opacity: 0.92 }];
  t.textAutoResize = 'WIDTH_AND_HEIGHT';
  lab.appendChild(t);
  applyTone(lab, '');   // default IF tag
  return lab;
}
// Bring any earlier IF block up to the concentric #26272B Condition Card spec.
function styleIfBlock(lab, tone) {
  const inner = lab && lab.type === 'GROUP' ? lab.children[0] : lab;
  if (!inner || inner.type !== 'FRAME') return;
  setNum(inner, 'paddingLeft', 10);
  setNum(inner, 'paddingRight', 10);
  setNum(inner, 'paddingTop', 10);
  setNum(inner, 'paddingBottom', 10);
  setNum(inner, 'itemSpacing', 8);
  setPaints(inner, 'fills', [{ type: 'SOLID', color: BLOCK_FILL }]);
  setPaints(inner, 'strokes', [{ type: 'SOLID', color: WHITE, opacity: 0.08 }]);
  setNum(inner, 'strokeWeight', 1);
  try { inner.strokeAlign = 'INSIDE'; } catch (e) { /* ignore */ }
  setNum(inner, 'cornerRadius', 16);
  setNum(inner, 'cornerSmoothing', 0.6);
  setEffects(inner, [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.32 }, offset: { x: 0, y: 6 }, radius: 20, spread: 0, visible: true, blendMode: 'NORMAL' }]);
  const t = inner.findOne(n => n.name === 'Label text' && n.parent === inner);
  if (t) {
    try {
      setPaints(t, 'fills', [{ type: 'SOLID', color: WHITE, opacity: 0.92 }]);
      t.fontName = LABEL_FONT;
      if (t.fontSize !== 13) t.fontSize = 13;
      t.lineHeight = { unit: 'PIXELS', value: 19 };
      sizeBlockText(inner, t);
    } catch (e) { /* font not loaded */ }
  }
  const tag = inner.findOne(n => n.name === 'Tag');
  if (tag) {
    setNum(tag, 'cornerRadius', 6);
    setNum(tag, 'cornerSmoothing', 0.6);
    setNum(tag, 'paddingLeft', 7);
    setNum(tag, 'paddingRight', 7);
    if (tag.strokes && tag.strokes.length) tag.strokes = [];
    if (tag.height !== 20) { tag.paddingTop = tag.paddingBottom = 0; tag.counterAxisSizingMode = 'FIXED'; tag.resize(tag.width, 20); tag.primaryAxisSizingMode = 'AUTO'; }
    const tagTxt = tag.findOne(n => n.type === 'TEXT');
    if (tagTxt) {
      try {
        tagTxt.fontName = LABEL_BOLD;
        if (tagTxt.fontSize !== 10) tagTxt.fontSize = 10;
        tagTxt.lineHeight = { unit: 'PIXELS', value: 14 };
        tagTxt.letterSpacing = { unit: 'PERCENT', value: 6 };
      } catch (e) { /* font not loaded */ }
    }
  }
  if (tone !== undefined) applyTone(lab, tone);
}

// === MODULE: src/05-canvas-widgets.js ===
// ---------- on-canvas Action Bar (Figma-style single-row bar + mutually exclusive popover) ----------
const LABEL_TYPE_NAMES = { chip: 'Label', block: 'Condition', diamond: 'Branch' };

function matchConnectorPreset(style, list) {
  if (!style || !Array.isArray(list)) return null;
  const sColor = String(style.color || '').toUpperCase();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p) continue;
    const same = String(p.color || '').toUpperCase() === sColor
      && !!p.dashed === !!style.dashed
      && p.path === style.path
      && p.startCap === style.startCap
      && p.endCap === style.endCap
      && Number(p.width) === Number(style.width)
      && (p.path !== 'elbow' || p.radius == null || Number(p.radius) === Number(style.radius));
    if (same) return p;
  }
  return null;
}

let tipOpenMenu = null; // 'preset' | 'color' | 'type' | null
let tipSubNodes = [];   // secondary popover nodes only (for instant in-place menu toggle)

async function removeTip(doSweep) {
  const nodes = tipNodes; tipNodes = []; tipSubNodes = []; tipIds = new Set(); tipLabel = null; tipConnector = null; tipAt = null; tipDiamond = null; tipLayout = null; tipSig = ''; tipOpenMenu = null;
  nodes.forEach(n => { try { if (alive(n)) n.remove(); } catch (e) { /* ignore */ } });
  if (doSweep) sweepTips();
}

// Remove any pills on the page that aren't the ones currently shown (left over from an
// interrupted run, a crash, or a reload) so nothing floats around that can't be closed.
function sweepTips() {
  try {
    tagged(figma.currentPage, TIP_KEY)
      .forEach(n => { if (!tipIds.has(n.id) && alive(n)) n.remove(); });
  } catch (e) { /* ignore */ }
}
let tipBusy = false;   // showTip is async — never build two sets at once

let tipConnector = null;          // connector the bar belongs to
let tipAt = null;                 // point on the line where the bar sits (absolute)
let diamondIds = new Set();       // decision diamonds on this page
const lastDiamondInfo = {};       // diamond id → its last pluginData (to clean up its block after delete)
let lastSelIds = [];              // previous selection (diamond → click a line links it)

async function showTip(c, keepMenu) {
  if (tipBusy) return;
  tipBusy = true;
  try { await showTipInner(c, keepMenu); } finally { tipBusy = false; }
}

const UI_BRAND = { r: 0x0D / 255, g: 0x99 / 255, b: 1 };
const TB_BG = { r: 0x1E / 255, g: 0x1E / 255, b: 0x1E / 255 };
const TB_DIV = { r: 0x3A / 255, g: 0x3A / 255, b: 0x3A / 255 };
const TB_ACTIVE = { r: 0x32 / 255, g: 0x32 / 255, b: 0x32 / 255 };
let tipDiamond = null;            // diamond the toolbar belongs to (diamond toolbar)
let tipLayout = null, tipSig = '';

function tipData(g) { try { return JSON.parse(gpd(g, TIP_KEY)); } catch (e) { return {}; } }

function makeCaretSvg() {
  const v = figma.createVector();
  v.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 3 3 L 6 0' }];
  v.strokeWeight = 1.2;
  v.strokeCap = 'ROUND';
  v.strokeJoin = 'ROUND';
  v.strokes = [{ type: 'SOLID', color: WHITE, opacity: 0.65 }];
  return v;
}

// Primary action button inside the single-row Action Bar (optional color line/dot + label + caret).
function tbActionBtn(parent, opts, data) {
  const o = figma.createFrame();
  o.name = opts.label || opts.name || 'Action';
  o.resize(10, 24);
  o.layoutMode = 'HORIZONTAL';
  o.primaryAxisSizingMode = 'AUTO';
  o.counterAxisSizingMode = 'FIXED';
  o.counterAxisAlignItems = 'CENTER';
  o.clipsContent = false;
  o.itemSpacing = 6;
  o.paddingLeft = opts.padL != null ? opts.padL : 8;
  o.paddingRight = opts.padR != null ? opts.padR : 8;
  o.cornerRadius = 5;
  o.fills = opts.open ? [{ type: 'SOLID', color: TB_ACTIVE }] : opts.active ? [{ type: 'SOLID', color: UI_BRAND }] : [];

  if (opts.lineHex) {
    const ln = figma.createVector();
    ln.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 12 0' }];
    ln.strokeWeight = 2;
    ln.strokeCap = 'ROUND';
    if (opts.dashed) ln.dashPattern = [3, 2.5];
    ln.strokes = [{ type: 'SOLID', color: hexToRgb(opts.lineHex) }];
    o.appendChild(ln);
  }
  if (opts.dotHex) {
    const dot = figma.createEllipse();
    dot.resize(12, 12);
    dot.fills = [{ type: 'SOLID', color: hexToRgb(opts.dotHex) }];
    dot.strokes = [{ type: 'SOLID', color: WHITE, opacity: 0.28 }];
    dot.strokeWeight = 1;
    o.appendChild(dot);
  }
  if (opts.label) {
    const t = figma.createText();
    t.fontName = LABEL_FONT;
    t.fontSize = 11;
    t.characters = opts.label;
    t.fills = [{ type: 'SOLID', color: opts.danger ? { r: 1, g: 0.45, b: 0.42 } : WHITE, opacity: (opts.open || opts.active) ? 1 : 0.9 }];
    o.appendChild(t);
  }
  if (opts.caret) {
    o.appendChild(makeCaretSvg());
  }
  parent.appendChild(o);
  const g = figma.group([o], parent);
  g.name = 'Freeflow · ' + (opts.name || opts.label || 'Action');
  spd(g, TIP_KEY, JSON.stringify(data));
  return g;
}

function tbSwatch(parent, name, hex, on, data) {
  const cell = figma.createFrame();
  cell.name = name;
  cell.resize(24, 24);
  cell.cornerRadius = 5;
  cell.fills = [];
  const dot = figma.createEllipse();
  dot.resize(14, 14); dot.x = 5; dot.y = 5;
  dot.fills = [{ type: 'SOLID', color: hexToRgb(hex) }];
  dot.strokeAlign = 'OUTSIDE';
  cell.appendChild(dot);
  parent.appendChild(cell);
  const g = figma.group([cell], parent);
  g.name = 'Freeflow · ' + name;
  spd(g, TIP_KEY, JSON.stringify(Object.assign({ row: 1 }, data)));
  tbRestyle(g, on);
  return g;
}

// Solid / dashed line segment — same icons as the panel's line style control.
function tbLineSeg(parent, dashed, on, data) {
  const o = figma.createFrame();
  o.name = dashed ? 'Dashed line' : 'Solid line';
  o.resize(28, 24);
  o.cornerRadius = 5;
  const v = figma.createVector();
  v.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 16 0' }];
  v.strokeWeight = 1.5;
  v.strokeCap = 'NONE';
  if (dashed) v.dashPattern = [3, 2.5];
  o.appendChild(v);
  v.x = 6; v.y = 12;
  parent.appendChild(o);
  const g = figma.group([o], parent);
  g.name = 'Freeflow · ' + o.name;
  spd(g, TIP_KEY, JSON.stringify(Object.assign({ row: 1, icon: 1 }, data)));
  tbRestyle(g, on);
  return g;
}

// Restyle one toolbar option in place (no rebuild).
function tbRestyle(g, on) {
  const inner = alive(g) && g.children[0];
  if (!inner || !inner.children || !inner.children[0]) return;
  const k = inner.children[0];
  if (k.type === 'VECTOR' || k.type === 'RECTANGLE') {
    inner.fills = on ? [{ type: 'SOLID', color: UI_BRAND }] : [];
    inner.children.forEach(c => {
      if (c.type === 'VECTOR') c.strokes = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.72 }];
      else if (c.type === 'RECTANGLE') c.fills = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.72 }];
    });
  } else if (k.type === 'TEXT') {
    inner.fills = on ? [{ type: 'SOLID', color: UI_BRAND }] : [];
    k.fills = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.88 }];
  } else {
    k.strokes = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.22 }];
    k.strokeWeight = on ? 2 : 1;
  }
}

// Single-row dark floating bar matching Figma's native On-canvas Action Bar.
function tbLayout(parent, items, breaks) {
  const PAD = 4, GAP = 2, DIV = 9;
  let w = PAD;
  const xs = items.map((g, i) => { if (breaks.indexOf(i) !== -1) w += DIV; const x = w; w += g.width + GAP; return x; });
  w = w - GAP + PAD;
  const bar = figma.createFrame();
  bar.name = 'Toolbar';
  bar.resize(w, 32);
  bar.cornerRadius = 8;
  bar.fills = [{ type: 'SOLID', color: TB_BG }];
  bar.strokes = [{ type: 'SOLID', color: WHITE, opacity: 0.12 }];
  bar.strokeWeight = 1;
  bar.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.36 }, offset: { x: 0, y: 4 }, radius: 14, spread: 0, visible: true, blendMode: 'NORMAL' }];
  breaks.forEach(i => { const ln = figma.createRectangle(); ln.resize(1, 16); ln.x = xs[i] - DIV / 2 - 0.5; ln.y = 8; ln.fills = [{ type: 'SOLID', color: TB_DIV }]; bar.appendChild(ln); });
  parent.appendChild(bar);
  const bg = figma.group([bar], parent);
  bg.name = 'Freeflow · Action Bar';
  spd(bg, TIP_KEY, JSON.stringify({ row: 'bar' }));
  const idx = Math.min(...items.map(g => parent.children.indexOf(g)));
  parent.insertChild(idx, bg);   // under the options
  return { bg, xs, w, items };
}

// Vertical dropdown menu matching Figma's native Popover menu (used for Add/Type selector).
function tbVerticalMenu(parent, items, breaks) {
  const PAD = 4, GAP = 2, DIV = 9;
  let innerW = 108;
  items.forEach(g => { if (g.width > innerW) innerW = Math.ceil(g.width); });
  items.forEach(g => {
    const f = g.children && g.children[0];
    if (f && f.type === 'FRAME') {
      f.primaryAxisSizingMode = 'FIXED';
      f.primaryAxisAlignItems = 'MIN';
      f.resize(innerW, f.height);
    }
  });
  let y = PAD;
  const ys = items.map((g, i) => {
    if (breaks.indexOf(i) !== -1) y += DIV;
    const iy = y;
    y += g.height + GAP;
    return iy;
  });
  const totalH = y - GAP + PAD;
  const totalW = innerW + PAD * 2;
  const xs = items.map(() => PAD);
  const boxF = figma.createFrame();
  boxF.name = 'Menu';
  boxF.resize(totalW, totalH);
  boxF.cornerRadius = 8;
  boxF.fills = [{ type: 'SOLID', color: TB_BG }];
  boxF.strokes = [{ type: 'SOLID', color: WHITE, opacity: 0.12 }];
  boxF.strokeWeight = 1;
  boxF.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.36 }, offset: { x: 0, y: 4 }, radius: 14, spread: 0, visible: true, blendMode: 'NORMAL' }];
  breaks.forEach(i => {
    const ln = figma.createRectangle();
    ln.resize(innerW, 1);
    ln.x = PAD;
    ln.y = ys[i] - Math.floor(DIV / 2);
    ln.fills = [{ type: 'SOLID', color: TB_DIV }];
    boxF.appendChild(ln);
  });
  parent.appendChild(boxF);
  const bg = figma.group([boxF], parent);
  bg.name = 'Freeflow · Menu';
  spd(bg, TIP_KEY, JSON.stringify({ row: 'bar' }));
  const idx = Math.min(...items.map(g => parent.children.indexOf(g)));
  parent.insertChild(idx, bg);
  return { bg, xs, ys, w: totalW, h: totalH, items, vertical: true, alignRight: true };
}

function buildSecondaryPopover(parent, c, st, current, hasLabel, activePreset, menu, isBranchOut, curLabel) {
  if (menu === 'preset') {
    const pItems = (presets || []).map(p => tbActionBtn(parent, {
      name: p.name,
      label: p.name,
      lineHex: p.color,
      dashed: !!p.dashed,
      active: activePreset && activePreset.id === p.id
    }, { c: c.id, presetId: p.id }));
    return pItems.length ? tbLayout(parent, pItems, []) : null;
  }
  if (menu === 'color') {
    const curHex = String(st.color || st.tone || '').toUpperCase();
    const cItems = FLOW_COLORS.map(([name, hex]) => tbSwatch(parent, name, hex, curHex === hex, { c: c.id, color: hex }));
    cItems.push(tbLineSeg(parent, false, !st.dashed, { c: c.id, dashed: false }));
    cItems.push(tbLineSeg(parent, true, !!st.dashed, { c: c.id, dashed: true }));
    return tbLayout(parent, cItems, [FLOW_COLORS.length]);
  }
  if (menu === 'type') {
    const tItems = [];
    const breaks = [];
    if (isBranchOut) {
      const curLow = String(curLabel || '').trim().toLowerCase();
      BRANCH_LABEL_PRESETS.forEach(bp => {
        tItems.push(tbActionBtn(parent, {
          name: bp.text,
          label: bp.text,
          lineHex: bp.color,
          dashed: !!bp.dashed,
          active: curLow === bp.text.toLowerCase()
        }, { c: c.id, branchLabel: bp.text }));
      });
      breaks.push(tItems.length);
    }
    tItems.push(
      tbActionBtn(parent, { name: 'Label', label: LABEL_TYPE_NAMES.chip, active: current === 'chip' }, { c: c.id, style: 'chip' }),
      tbActionBtn(parent, { name: 'Condition', label: LABEL_TYPE_NAMES.block, active: current === 'block' }, { c: c.id, style: 'block' }),
      tbActionBtn(parent, { name: 'Branch', label: LABEL_TYPE_NAMES.diamond, active: false }, { c: c.id, style: 'diamond' })
    );
    if (hasLabel && !isBranchOut) {
      breaks.push(tItems.length);
      tItems.push(tbActionBtn(parent, { name: 'Remove', label: 'Remove', danger: true }, { c: c.id, removeLabel: true }));
    }
    return tbVerticalMenu(parent, tItems, breaks);
  }
  return null;
}

// Fast-path menu toggle: updates primary button fill IN PLACE and only creates/removes the secondary popover
// (zero full-page sweepTips, zero primary bar rebuild, zero redundant getNodeByIdAsync).
async function toggleTipMenuFast(c, nextMenu) {
  if (tipBusy) return;
  tipBusy = true;
  try {
    const primary = tipLayout && tipLayout.primary;
    const canFast = alive(c) && alive(tipConnector) && tipConnector.id === c.id && primary && alive(primary.bg) && primary.items.every(alive);
    if (!canFast) {
      tipOpenMenu = nextMenu;
      await showTipInner(c, true);
      return;
    }
    // 1. Remove old secondary popover only
    tipSubNodes.forEach(n => { tipIds.delete(n.id); try { if (alive(n)) n.remove(); } catch (e) { /* ignore */ } });
    tipSubNodes = [];
    tipOpenMenu = nextMenu;

    // 2. Restyle primary action buttons in place (0 node rebuilds)
    primary.items.forEach(g => {
      const td = tipData(g);
      const inner = g.children[0];
      if (!inner || !td.toggleMenu) return;
      const isOpen = td.toggleMenu === nextMenu;
      inner.fills = isOpen ? [{ type: 'SOLID', color: TB_ACTIVE }] : [];
    });

    // 3. Build only the new secondary popover directly above primary.bg
    const bars = [];
    if (nextMenu) {
      await ensureFontLoaded(LABEL_FONT);
      const d = readData(c);
      if (d) {
        const hasLabel = alive(tipLabel);
        const st = Object.assign({}, DEFAULTS, d.style);
        const current = hasLabel ? (st.labelStyle === 'block' ? 'block' : 'chip') : '';
        const activePreset = matchConnectorPreset(st, presets);
        const parent = primary.bg.parent;
        const sub = buildSecondaryPopover(parent, c, st, current, hasLabel, activePreset, nextMenu, diamondIds.has(d.from), d.label || '');
        if (sub) {
          bars.push(sub);
          tipSubNodes = [sub.bg].concat(sub.items);
          const cx = primary.bg.x + primary.bg.width / 2;
          const bx = sub.alignRight
            ? Math.round(primary.bg.x + primary.bg.width - sub.w)
            : Math.round(cx - sub.w / 2);
          const by = Math.round(primary.bg.y - sub.bg.height - 6);
          sub.bg.x = bx;
          sub.bg.y = by;
          sub.items.forEach((g, i) => {
            g.x = bx + sub.xs[i];
            g.y = sub.vertical ? Math.round(by + sub.ys[i]) : Math.round(by + (sub.bg.height - g.height) / 2);
          });
        }
      }
    }
    bars.push(primary);
    tipLayout = { pills: [], bars, primary };
    tipNodes = tipSubNodes.concat([primary.bg], primary.items);
    tipIds = new Set(tipNodes.map(g => g.id));
    const d0 = readData(c);
    if (d0) {
      const st0 = Object.assign({}, DEFAULTS, d0.style);
      const hasLab = alive(tipLabel);
      const cur0 = hasLab ? (st0.labelStyle === 'block' ? 'block' : 'chip') : '';
      const ap0 = matchConnectorPreset(st0, presets);
      tipSig = 'bar|' + c.id + '|' + cur0 + '|' + (st0.color || '') + '|' + !!st0.dashed + '|' + (ap0 ? ap0.id : '') + '|' + (nextMenu || '');
    }
  } finally {
    tipBusy = false;
  }
}

async function showTipInner(c, keepMenu) {
  const d = alive(c) ? readData(c) : null;
  if (!d) return;
  const sameConnector = alive(tipConnector) && tipConnector.id === c.id;
  const menu = keepMenu === false ? null : (keepMenu === true || sameConnector ? tipOpenMenu : null);
  const lab = (d.labelId && alive(tipLabel) && tipLabel.id === d.labelId)
    ? tipLabel
    : (d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null);
  const hasLabel = alive(lab);
  const st = Object.assign({}, DEFAULTS, d.style);
  const current = hasLabel ? (st.labelStyle === 'block' ? 'block' : 'chip') : '';
  const activePreset = matchConnectorPreset(st, presets);
  const sig = 'bar|' + c.id + '|' + current + '|' + (st.color || '') + '|' + !!st.dashed + '|' + (activePreset ? activePreset.id : '') + '|' + (menu || '') + '|' + (diamondIds.has(d.from) ? (d.label || '') : '');
  if (tipNodes.length && tipNodes.every(alive) && tipSig === sig) { tipLabel = hasLabel ? lab : null; positionTip(); return; }
  await removeTip(false);
  tipOpenMenu = menu;
  await ensureFontLoaded(LABEL_FONT);
  const parent = hasLabel ? lab.parent : c.parent;
  const bars = [];

  // Optional secondary Popover bar rendered cleanly ABOVE the primary single-row Action Bar
  const sub = menu ? buildSecondaryPopover(parent, c, st, current, hasLabel, activePreset, menu, diamondIds.has(d.from), d.label || '') : null;
  if (sub) {
    bars.push(sub);
    tipSubNodes = [sub.bg].concat(sub.items);
  } else {
    tipSubNodes = [];
  }

  // Primary single-row Action Bar: [ Preset ▾ ] | [ ● ▾ ] | [ + Label / Label ▾ ]
  const primaryItems = [
    tbActionBtn(parent, {
      name: 'Preset',
      label: activePreset ? activePreset.name : 'Preset',
      lineHex: st.color || '#FF9500',
      dashed: !!st.dashed,
      caret: true,
      open: menu === 'preset'
    }, { c: c.id, toggleMenu: 'preset' }),
    tbActionBtn(parent, {
      name: 'Color',
      dotHex: st.color || '#FF9500',
      caret: true,
      padL: 7,
      padR: 7,
      open: menu === 'color'
    }, { c: c.id, toggleMenu: 'color' }),
    ...(hasLabel
      ? [tbActionBtn(parent, {
          name: 'Type',
          label: LABEL_TYPE_NAMES[current] || 'Label',
          caret: true,
          open: menu === 'type'
        }, { c: c.id, toggleMenu: 'type' })]
      : [
          tbActionBtn(parent, {
            name: 'Add',
            label: '+ Add',
            padL: 8,
            padR: 6
          }, { c: c.id, style: 'chip' }),
          tbActionBtn(parent, {
            name: 'Add menu',
            caret: true,
            padL: 5,
            padR: 5,
            open: menu === 'type'
          }, { c: c.id, toggleMenu: 'type' })
        ])
  ];
  const primary = tbLayout(parent, primaryItems, [1, 2]);
  bars.push(primary);

  tipNodes = [];
  bars.forEach(b => { tipNodes.push(b.bg); tipNodes.push(...b.items); });
  tipIds = new Set(tipNodes.map(g => g.id));
  tipLayout = { pills: [], bars, primary }; tipSig = sig;
  tipConnector = c; tipDiamond = null;
  tipLabel = hasLabel ? lab : null;
  positionTip();
}

// Diamond (or its block) selected → compact single-row color bar above the card.
async function showDiamondTip(dia) {
  if (tipBusy) return;
  tipBusy = true;
  try {
    let info = {}; try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { /* none */ }
    const sig = 'dia|' + dia.id + '|' + (info.tone || '');
    if (tipNodes.length && tipNodes.every(alive) && tipSig === sig) { positionTip(); return; }
    await removeTip();
    await ensureFontLoaded(LABEL_FONT);
    const parent = dia.parent;
    const cur = (info.tone || '').toUpperCase();
    const items = FLOW_COLORS.map(([name, hex]) => tbSwatch(parent, name, hex, cur === hex, { dia: dia.id, color: hex }));
    const lay = tbLayout(parent, items, []);
    tipNodes = [lay.bg].concat(items); tipIds = new Set(tipNodes.map(g => g.id));
    tipLayout = { pills: [], bars: [lay] }; tipSig = sig;
    tipDiamond = dia; tipConnector = null;
    const blk = info.block ? await figma.getNodeByIdAsync(info.block) : null;
    tipLabel = alive(blk) ? blk : dia;
    positionTip();
  } finally { tipBusy = false; sweepTips(); }
}

// After a diamond color change, update swatches in place; for connectors, rebuild cleanly.
async function refreshToolbar() {
  if (!tipNodes.length || !tipNodes.every(alive) || !tipLayout) return false;
  await ensureFontLoaded(LABEL_FONT);
  if (tipDiamond) {
    const items = [].concat(...tipLayout.bars.map(b => b.items));
    let info = {}; try { info = JSON.parse(gpd(tipDiamond, DIAMOND_KEY)); } catch (e) { /* none */ }
    const cur = (info.tone || '').toUpperCase();
    items.forEach(g => tbRestyle(g, tipData(g).color === cur));
    tipSig = 'dia|' + tipDiamond.id + '|' + (info.tone || '');
    return true;
  }
  if (!alive(tipConnector)) return false;
  await showTip(tipConnector, false);
  return true;
}

// Centered cleanly ABOVE the label (or above the visible line point) so neighboring screens stay unobstructed.
function positionTip() {
  if (!tipNodes.length || !tipNodes.every(alive) || !tipLayout) return;
  const GAP = 6;
  const bars = tipLayout.bars;
  const totalH = bars.reduce((h, b) => h + b.bg.height, 0) + GAP * Math.max(0, bars.length - 1);
  let cx, top, parent;
  if (alive(tipLabel)) {
    parent = tipLabel.parent;
    cx = tipLabel.x + tipLabel.width / 2;
    top = tipLabel.y - totalH - 10;
  } else if (alive(tipConnector)) {
    const d = readData(tipConnector);
    if (!d || !d.mid) return;
    parent = tipConnector.parent;
    const off = parentOffset(parent);
    const at = pointOnLineInView(d);
    tipAt = { x: at.x, y: at.y };
    cx = at.x - off.x;
    top = at.y - off.y - totalH - 10;
  } else return;
  tipNodes.forEach(g => { if (g.parent !== parent) parent.appendChild(g); });
  let y = Math.round(top);
  const primaryBar = tipLayout.primary;
  const primaryRight = primaryBar ? Math.round(cx + primaryBar.w / 2) : null;
  bars.forEach(b => {
    const bx = (b.alignRight && primaryRight != null)
      ? Math.round(primaryRight - b.w)
      : Math.round(cx - b.w / 2);
    b.bg.x = bx; b.bg.y = y;
    b.items.forEach((g, i) => {
      g.x = bx + b.xs[i];
      g.y = b.vertical ? Math.round(y + b.ys[i]) : Math.round(y + (b.bg.height - g.height) / 2);
    });
    y += Math.round(b.bg.height + GAP);
  });
}

// Figma can clear the selection for a moment on mouse-down before it selects what you
// clicked, so the options are removed a beat later — only if nothing of ours is selected then.
let tipRemovalTimer = null;
function cancelTipRemoval() { if (tipRemovalTimer) { clearTimeout(tipRemovalTimer); tipRemovalTimer = null; } }
function scheduleTipRemoval() {
  cancelTipRemoval();
  tipRemovalTimer = setTimeout(() => {
    tipRemovalTimer = null;
    const now = figma.currentPage.selection;
    if (now.some(n => tipChoice(n) || isTip(n) || isConnector(n) || isLabel(n) || isLabelPart(n))) return;
    removeTip();
  }, 600);
}

// Figma doesn't give plugins the click position, so put the pills on the part of the line
// you're looking at: the point on the line closest to the center of the visible canvas.
function pointOnLineInView(d) {
  const pts = d.pts && d.pts.length > 1 ? d.pts : null;
  if (!pts) return d.mid;
  const vc = figma.viewport.center, vb = figma.viewport.bounds;
  const clampX = x => Math.max(vb.x + 40, Math.min(vb.x + vb.width - 40, x));
  const clampY = y => Math.max(vb.y + 40, Math.min(vb.y + vb.height - 40, y));
  const target = { x: clampX(vc.x), y: clampY(vc.y) };
  let best = d.mid, bestD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((target.x - a.x) * dx + (target.y - a.y) * dy) / len2)) : 0;
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const dist = Math.hypot(q.x - target.x, q.y - target.y);
    if (dist < bestD) { bestD = dist; best = q; }
  }
  return best;
}

// ---------- diamond statement ----------
// Splits line A → B at a point: a small decision diamond goes on the line (A → ◆ → B) and the
// block statement sits above it as the question. The diamond is a real object, so other lines
// can start from it (select the diamond, then click a line — or Shift-click an object).
// question: the ◆'s question; omitted = the line's label. On a path out of another ◆ the label is the
// path's name (Yes / No / Else …), so it stays on the path and the new ◆ starts with an empty question.
async function makeDiamond(c, at, question) {
  const d = readData(c);
  if (!d) return null;
  const a = await figma.getNodeByIdAsync(d.from), b = await figma.getNodeByIdAsync(d.to);
  if (!alive(a) || !alive(b)) return null;
  const fromDia = isDiamond(a);   // chaining: this line is a path out of another ◆
  const q = question !== undefined ? String(question || '').trim() : (fromDia ? '' : String(d.label || '').trim());
  const P = at || d.mid;
  const parent = c.parent, off = parentOffset(parent);
  await figma.loadFontAsync(LABEL_FONT);
  await figma.loadFontAsync(LABEL_BOLD);

  // Unified 24×24 branch diamond with subtle 2px corner radius, inheriting the connector's semantic color.
  const DS = 24, DH = DS / 2;
  const inheritTone = (d.style && (d.style.tone || d.style.color)) || IF_TAG;
  const dia = figma.createVector();
  dia.name = 'Branch ◆';
  dia.vectorPaths = [{ windingRule: 'NONZERO', data: 'M 12 0 L 0 12 L 12 24 L 24 12 L 12 0 Z' }];
  dia.cornerRadius = 2;
  dia.cornerSmoothing = 0.6;
  dia.fills = [{ type: 'SOLID', color: BLOCK_FILL }];
  dia.strokes = [{ type: 'SOLID', color: hexToRgb(inheritTone) }];
  dia.strokeWeight = 2;
  dia.strokeJoin = 'ROUND';
  parent.appendChild(dia);
  dia.x = Math.round(P.x - off.x - DH);
  dia.y = Math.round(P.y - off.y - DH);

  const inner = buildBlock();
  parent.appendChild(inner);
  inner.x = dia.x; inner.y = dia.y - 120;   // built near its final spot (no flash)
  const t = labelTextNode(inner);
  t.characters = q || PLACEHOLDER;
  sizeBlockText(inner, t);
  const blk = figma.group([inner], parent);
  blk.name = formatLabelLayerName('diamond', t.characters);
  inner.name = 'Block';
  applyTone(blk, inheritTone);
  // Diamond points: left = in, top = block statement, right = main out, bottom = branches.
  blk.x = Math.round(dia.x + DH - blk.width / 2);
  blk.y = Math.round(dia.y - 10 - blk.height);
  spd(blk, BLOCK_FOR_KEY, dia.id);
  diamondBlockIds.add(blk.id);
  spd(dia, DIAMOND_KEY, JSON.stringify({ block: blk.id, x: dia.x, y: dia.y, blockPos: 'top', placed: true, text: q, tone: inheritTone }));
  diamondIds.add(dia.id);
  lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);

  // A → ◆ : this connector, its label text moves into the block (a path name stays on the path).
  const style = Object.assign({}, DEFAULTS, d.style);
  d.to = dia.id;
  if (!fromDia) d.label = '';
  delete d.labelSynced;
  d.style = Object.assign({}, style, { path: 'elbow', endSide: 'left', endCap: 'NONE', labelStyle: 'chip' });   // elbow from the content into the left point, no cap
  c.name = formatConnectorName(a, dia);
  writeData(c, d);
  await draw(c);
  // ◆ → B : a new connector in the same style.
  const keep = settings;
  settings = Object.assign({}, settings, style, { path: 'elbow', startSide: 'right', startCap: 'NONE', labelStyle: 'chip' });   // elbow out of the right point to the content
  const savedPending = pendingLabel; pendingLabel = '';
  try { await connect(dia, b); } finally { settings = keep; pendingLabel = savedPending; }

  // Decision / Elbow: other lines that leave the same source, or run through this spot,
  // now branch from the diamond's bottom point and elbow over to their targets.
  // Not when chaining: the first ◆'s other paths stay with it.
  const fromId = a.id;
  for (const id of fromDia ? [] : Array.from(connectorIds)) {
    if (id === c.id) continue;
    const o = await figma.getNodeByIdAsync(id);
    const od = alive(o) ? readData(o) : null;
    if (!od || od.from === dia.id || od.to === dia.id) continue;
    const crosses = od.pts && od.pts.length > 1 && distToLine(od.pts, P) <= 6;
    if (od.from !== fromId && !crosses) continue;
    if ((await diamondOuts(dia)).length >= DIAMOND_OUTS.length) break;   // no free point left
    const curOuts = await diamondOuts(dia);
    const existingLabels = curOuts.map(x => { const xd = readData(x); return xd ? xd.label : ''; });
    od.from = dia.id;
    const stylePatch = { path: 'elbow', startSide: 'bottom', startCap: 'NONE' };
    if (!String(od.label || '').trim()) {
      const bp = pickNextBranchLabel(existingLabels);
      od.label = bp.text;
      od.branchDefaultLabel = bp.text;
      delete od.labelSynced;
      stylePatch.color = bp.color;
      stylePatch.tone = bp.color;
      stylePatch.dashed = bp.dashed;
    }
    od.style = Object.assign({}, DEFAULTS, od.style, stylePatch);
    const ob = await figma.getNodeByIdAsync(od.to);
    o.name = formatConnectorName(dia, alive(ob) ? ob : '');
    writeData(o, od);
    await draw(o);
  }
  await assignDiamondSides(dia);
  return { dia, blk, text: labelTextNode(blk) };
}

function distToLine(pts, P) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(P.x - (a.x + dx * u), P.y - (a.y + dy * u)));
  }
  return best;
}

const DIAMOND_OUTS = ['right', 'bottom', 'top'];   // left is always the way in
async function diamondOuts(dia) {
  const out = [];
  for (const id of connectorsAt(dia.id)) {
    const o = await figma.getNodeByIdAsync(id);
    const od = alive(o) ? readData(o) : null;
    if (od && od.from === dia.id) out.push(o);
  }
  return out;
}
function notifyFull() { ffNotify('All connections full — this diamond already uses its top, right and bottom points', { timeout: 2500 }); }

// Pick which outgoing line uses the right point and which use the bottom, so they don't
// overlap: the highest target that sits to the right of the diamond takes the right point
// (it can run level or step up); everything lower, or to the left, branches from the bottom.
// Route every way the outgoing lines could use the diamond's points and keep the one with the
// fewest crossings / overlaps (between the outgoing lines and with the incoming line), then the
// shortest total length. 1–2 lines choose from right / bottom (block stays on top); 3 lines use
// top / right / bottom (block moves left).
async function assignDiamondSides(dia) {
  const D = box(dia);
  if (!D) return;
  const outs = [], ins = [];
  for (const id of connectorsAt(dia.id)) {
    const o = await figma.getNodeByIdAsync(id);
    const od = alive(o) ? readData(o) : null;
    if (!od) continue;
    if (od.from === dia.id) {
      const t = await figma.getNodeByIdAsync(od.to); const tb = alive(t) ? box(t) : null;
      if (tb) outs.push({ o, od, tb });
    } else if (od.to === dia.id && od.pts) ins.push(od.pts);
  }
  if (!outs.length) { await placeDiamondBlock(dia, 'top'); return; }
  const pool = outs.length >= 3 ? ['top', 'right', 'bottom'] : ['right', 'bottom'];
  let best = null;
  for (const perm of permutations(pool, outs.length)) {
    const routes = outs.map((e, i) => { const es = (e.od.style && e.od.style.endSide) || 'auto'; return route(D, e.tb, Object.assign({}, DEFAULTS, e.od.style, { path: 'elbow', startSide: perm[i], endSide: es === 'auto' && e.tb.x >= D.x + D.w ? 'left' : es }), D, e.tb).verts; });
    let cost = 0, len = 0;
    for (let i = 0; i < routes.length; i++) {
      len += lineLen(routes[i]);
      for (let j = i + 1; j < routes.length; j++) cost += crossings(routes[i], routes[j], D);
      ins.forEach(inp => { cost += crossings(routes[i], inp, D); });
    }
    const score = cost * 100000 + len;
    if (!best || score < best.score) best = { score, perm };
  }
  for (let i = 0; i < outs.length; i++) {
    const e = outs[i], side = best.perm[i];
    const st = Object.assign({}, DEFAULTS, e.od.style);
    // Draw what was scored: a target to the right is entered from its left side. With 'auto' the
    // shortest side may be a top/bottom edge behind the other targets, so the line crossed them.
    const endSide = st.endSide === 'auto' && e.tb.x >= D.x + D.w ? 'left' : st.endSide;
    if (st.startSide === side && st.endSide === endSide && st.path === 'elbow' && st.startCap === 'NONE') continue;
    e.od.style = Object.assign(st, { startSide: side, endSide, path: 'elbow', startCap: 'NONE' });
    e.od.diaSide = side;
    writeData(e.o, e.od);
    await draw(e.o);
  }
  await placeDiamondBlock(dia, best.perm.indexOf('top') !== -1 ? 'left' : 'top');
}

function permutations(pool, k) {
  const out = [];
  const go = (cur, rest) => { if (cur.length === k) { out.push(cur); return; } rest.forEach((x, i) => go(cur.concat([x]), rest.slice(0, i).concat(rest.slice(i + 1)))); };
  go([], pool);
  return out;
}

// How many times two polylines cross or run on top of each other (ignoring contact at the diamond).
function crossings(p, q, D) {
  const nearD = pt => pt.x >= D.x - 2 && pt.x <= D.x + D.w + 2 && pt.y >= D.y - 2 && pt.y <= D.y + D.h + 2;
  let n = 0;
  for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < q.length - 1; j++) {
    const a = p[i], b = p[i + 1], c = q[j], d = q[j + 1];
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-9) {
      // Parallel: count it if they're on the same line and overlap by more than a few px.
      const colinear = Math.abs((c.x - a.x) * r.y - (c.y - a.y) * r.x) < 1e-6;
      if (!colinear) continue;
      const horiz = Math.abs(r.x) >= Math.abs(r.y);
      const [a0, a1] = horiz ? [Math.min(a.x, b.x), Math.max(a.x, b.x)] : [Math.min(a.y, b.y), Math.max(a.y, b.y)];
      const [c0, c1] = horiz ? [Math.min(c.x, d.x), Math.max(c.x, d.x)] : [Math.min(c.y, d.y), Math.max(c.y, d.y)];
      if (Math.min(a1, c1) - Math.max(a0, c0) > 4) n++;
      continue;
    }
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    if (t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999) {
      const hit = { x: a.x + r.x * t, y: a.y + r.y * t };
      if (!nearD(hit)) n++;
    }
  }
  return n;
}

// Keep the diamond's question in its data, so a deleted IF card can come back with its text.
function rememberBlockText(blk) {
  try {
    const t = labelTextNode(blk.type === 'GROUP' ? blk.children[0] : blk);
    const txt = t ? String(t.characters || '').trim() : '';
    if (!txt || txt === PLACEHOLDER) return;
    figma.getNodeByIdAsync(gpd(blk, BLOCK_FOR_KEY)).then(dia => {
      if (!alive(dia)) return;
      let info; try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { return; }
      if (info.text === txt) return;
      info.text = txt; spd(dia, DIAMOND_KEY, JSON.stringify(info)); lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);
    }).catch(() => {});
  } catch (e) { /* ignore */ }
}

// Clicked a diamond whose IF card (block statement) was deleted → build it again: same Toolkit
// card, the diamond's color, its last question (or the placeholder), placed on top of the diamond
// (or to its left when a line uses the top point). Returns the card's text node, or null.
async function restoreDiamondBlock(dia) {
  let info; try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { return null; }
  const old = info.block ? await figma.getNodeByIdAsync(info.block) : null;
  if (alive(old)) return null;
  await figma.loadFontAsync(LABEL_FONT);
  await figma.loadFontAsync(LABEL_BOLD);
  const parent = dia.parent;
  const inner = buildBlock();
  parent.appendChild(inner);
  inner.x = dia.x; inner.y = dia.y - 120;   // built near its final spot (no flash)
  const t = labelTextNode(inner);
  t.characters = String(info.text || '').trim() || PLACEHOLDER;
  const blk = figma.group([inner], parent);
  blk.name = formatLabelLayerName('diamond', t.characters);
  inner.name = 'Block';
  spd(blk, BLOCK_FOR_KEY, dia.id);
  diamondBlockIds.add(blk.id);
  styleIfBlock(blk, info.tone || '');
  info.block = blk.id; info.placed = false; info.x = dia.x; info.y = dia.y;
  spd(dia, DIAMOND_KEY, JSON.stringify(info));
  lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);
  await assignDiamondSides(dia);   // places the card on top, or left if a line uses the top point
  ffNotify('Freeflow: IF card restored', { timeout: 1500 });
  return t;
}

// The block statement sits on top of the diamond — or to its left when a line uses the top point.
async function placeDiamondBlock(dia, mode) {
  let info;
  try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { return; }
  const blk = info && info.block ? await figma.getNodeByIdAsync(info.block) : null;
  if (!alive(blk)) return;
  if (info.blockPos === mode && info.placed) return;   // leave a block the user has nudged alone
  const h = dia.width / 2;
  if (blk.parent !== dia.parent) dia.parent.appendChild(blk);
  if (mode === 'left') { blk.x = Math.round(dia.x - 10 - blk.width); blk.y = Math.round(dia.y + h - blk.height - 16); }
  else { blk.x = Math.round(dia.x + h - blk.width / 2); blk.y = Math.round(dia.y - 10 - blk.height); }
  spd(blk, 'h', String(blk.height));   // placed for this height; later growth goes up
  info.blockPos = mode; info.placed = true;
  spd(dia, DIAMOND_KEY, JSON.stringify(info));
  await syncDiamondLeader(dia, blk, info);
}

// Keep a subtle callout leader between a Branch diamond and its card when dragged > 20px away.
async function syncDiamondLeader(dia, blk, info) {
  if (!alive(dia)) return;
  if (!info) { try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { return; } }
  if (!alive(blk)) blk = info.block ? await figma.getNodeByIdAsync(info.block) : null;
  if (alive(blk)) keepCalloutWithOwner(blk, dia);
  const db = box(dia);
  const cb = alive(blk) ? box(blk) : null;
  const anchor = (db && cb) ? computeDiamondLeaderAnchor(cb, db) : null;
  const nextId = alive(blk)
    ? await syncCalloutLeader(dia.id, dia.parent, blk, anchor, info.tone || IF_TAG, info.leaderId, 48)
    : await syncCalloutLeader(dia.id, dia.parent, null, null, info.tone || IF_TAG, info.leaderId, 48);
  if (nextId !== (info.leaderId || null)) {
    if (nextId) info.leaderId = nextId; else delete info.leaderId;
    spd(dia, DIAMOND_KEY, JSON.stringify(info));
    lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);
  }
}

async function syncDiamondLeaderForBlock(blk) {
  if (!alive(blk)) return;
  const diaId = gpd(blk, BLOCK_FOR_KEY);
  if (!diaId) return;
  const dia = await figma.getNodeByIdAsync(diaId);
  if (alive(dia)) await syncDiamondLeader(dia, blk, null);
}

// Diamond moved → its block statement moves with it. Diamond deleted → block goes too.
async function followDiamonds(ids) {
  for (const id of Array.from(ids || diamondIds)) {
    const dia = await figma.getNodeByIdAsync(id);
    let info = null;
    try { info = alive(dia) ? JSON.parse(gpd(dia, DIAMOND_KEY)) : null; } catch (e) { info = null; }
    const blk = info && info.block ? await figma.getNodeByIdAsync(info.block) : null;
    if (!alive(dia)) {
      diamondIds.delete(id);
      // Block statement and every line in or out of the diamond go with it.
      for (const cid of connectorsAt(id)) {
        const cn = await figma.getNodeByIdAsync(cid);
        const cd = alive(cn) ? readData(cn) : null;
        if (cd && (cd.from === id || cd.to === id)) removeConnector(cn, cd);
      }
      const lastObj = (() => { try { return JSON.parse(lastDiamondInfo[id] || '{}'); } catch (e) { return {}; } })();
      const blkGone = lastObj.block ? await figma.getNodeByIdAsync(lastObj.block) : null;
      if (alive(blkGone)) blkGone.remove();
      const ldGone = lastObj.leaderId ? await figma.getNodeByIdAsync(lastObj.leaderId) : null;
      if (alive(ldGone)) { leaderIds.delete(ldGone.id); ldGone.remove(); }
      delete lastDiamondInfo[id];
      continue;
    }
    lastDiamondInfo[id] = gpd(dia, DIAMOND_KEY);
    if (!info) continue;
    const dx = dia.x - info.x, dy = dia.y - info.y;
    if ((dx || dy) && alive(blk)) {
      if (blk.parent !== dia.parent) dia.parent.appendChild(blk);
      blk.x += dx; blk.y += dy;
    }
    if (dx || dy) { info.x = dia.x; info.y = dia.y; spd(dia, DIAMOND_KEY, JSON.stringify(info)); }
    await assignDiamondSides(dia);
    await syncDiamondLeader(dia, blk, info);
  }
}

async function setDiamondTone(dia, tone) {
  let info = {}; try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { /* none */ }
  info.tone = tone;
  spd(dia, DIAMOND_KEY, JSON.stringify(info));
  lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);
  const tc = toneColors(tone);
  dia.strokes = [{ type: 'SOLID', color: tc.stroke }];
  const blk = info.block ? await figma.getNodeByIdAsync(info.block) : null;
  if (alive(blk)) applyTone(blk, tone);
  await syncDiamondLeader(dia, blk, info);
}

// Make line `c` start from diamond `dia`.
async function linkToDiamond(dia, c) {
  const d = readData(c);
  if (!d || d.from === dia.id || d.to === dia.id) return false;
  if ((await diamondOuts(dia)).length >= DIAMOND_OUTS.length) { notifyFull(); return false; }
  const curOuts = await diamondOuts(dia);
  const existingLabels = curOuts.map(x => { const xd = readData(x); return xd ? xd.label : ''; });
  d.from = dia.id;
  const stylePatch = { path: 'elbow', startSide: 'bottom', startCap: 'NONE' };
  if (!String(d.label || '').trim()) {
    const bp = pickNextBranchLabel(existingLabels);
    d.label = bp.text;
    d.branchDefaultLabel = bp.text;
    delete d.labelSynced;
    stylePatch.color = bp.color;
    stylePatch.tone = bp.color;
    stylePatch.dashed = bp.dashed;
  }
  d.style = Object.assign({}, DEFAULTS, d.style, stylePatch);   // branches leave the bottom point as elbows
  const b = await figma.getNodeByIdAsync(d.to);
  c.name = formatConnectorName(dia, alive(b) ? b : '');
  writeData(c, d);
  await draw(c);
  await assignDiamondSides(dia);
  ffNotify('Linked to the diamond', { timeout: 1500 });
  return true;
}

// If the clicked node is (inside) a tooltip option, return its action payload.
function tipChoice(n) {
  let p = n;
  while (p && p.type !== 'PAGE') {
    if (isTip(p)) {
      try {
        const td = JSON.parse(gpd(p, TIP_KEY));
        if (td.toggleMenu || td.presetId || td.branchLabel || td.removeLabel || td.style || td.color || td.pos || td.dashed !== undefined) return td;
      } catch (e) { return null; }
    }
    p = p.parent;
  }
  return null;
}

async function setLabelStyle(connectorId, style, at) {
  const c = await figma.getNodeByIdAsync(connectorId);
  const d = alive(c) ? readData(c) : null;
  if (!d) return null;
  d.style = Object.assign({}, DEFAULTS, d.style, { labelStyle: style });
  if (!String(d.label || '').trim()) {
    d.label = PLACEHOLDER; delete d.labelSynced; placeholderFor = c.id;
    if (at) d.placeAt = at;   // new label appears where the pills were on the line
  }
  writeData(c, d);
  await draw(c);
  const nd = readData(c);
  return nd && nd.labelId ? await figma.getNodeByIdAsync(nd.labelId) : null;
}

// === MODULE: src/06-label-session.js ===
// ---------- InlineLabelSessionModule (Deep Module + Adapter Seam) ----------
// Manages the post-connect inline label lifecycle with one strict invariant:
// whenever editing ends (selection leaves, Esc, blur, or commit), if the text is
// empty or still the untouched placeholder hint, the ephemeral label is removed.

const INLINE_PLACEHOLDER = 'Press Enter to label…';

function createInlineLabelSession(adapter) {
  let activeId = null;

  return {
    get placeholder() { return INLINE_PLACEHOLDER; },
    get activeConnectorId() { return activeId; },
    isActive(id) { return !!activeId && activeId === id; },

    async begin(connectorId, opts) {
      if (!connectorId) return null;
      // Settle any previous unfinished session before opening a new one.
      if (activeId && activeId !== connectorId) {
        await this.settle([]);
      }
      activeId = connectorId;
      placeholderFor = connectorId;
      return adapter.open(connectorId, INLINE_PLACEHOLDER, opts || {});
    },

    async commit(text) {
      if (!activeId) return;
      const cid = activeId;
      activeId = null;
      placeholderFor = null;
      const cleaned = String(text || '').trim();
      const isEmpty = !cleaned || cleaned === INLINE_PLACEHOLDER || cleaned === PLACEHOLDER;
      if (isEmpty) await adapter.remove(cid);
      else await adapter.commit(cid, cleaned);
    },

    async cancel() {
      if (!activeId) return;
      const cid = activeId;
      activeId = null;
      placeholderFor = null;
      await adapter.remove(cid);
    },

    async onSelectionChange(sel) {
      if (!activeId) return;
      const stillEditing = await adapter.isStillFocused(activeId, sel || []);
      if (stillEditing) return;
      await this.settle(sel || []);
    },

    async settle(sel) {
      if (!activeId) return;
      const cid = activeId;
      activeId = null;
      placeholderFor = null;
      const state = await adapter.readDraft(cid);
      if (!state) return;
      const typed = String(state.text || '').trim();
      const untouched = !typed || typed === INLINE_PLACEHOLDER || typed === PLACEHOLDER;
      if (untouched && !state.keepLabel) {
        await adapter.remove(cid);
      } else {
        await adapter.commit(cid, typed);
      }
    }
  };
}

// Adapter B (default): Canvas-native TextNode at connector midpoint.
// Places an unmistakable dashed placeholder Chip right on the connector midpoint,
// selects its TextNode so pressing Enter starts native Figma typing immediately,
// and cleans itself up automatically if the designer moves on without typing.
const canvasNativeTextAdapter = {
  async open(connectorId, hintText, opts) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return null;
    // Never overwrite an already-labeled connector.
    if (String(d.label || '').trim() && !d.isPlaceholder) return null;
    d.label = hintText;
    d.isPlaceholder = true;
    delete d.labelSynced;
    if (opts && opts.at) d.placeAt = opts.at;
    writeData(c, d);
    await draw(c);
    const nd = readData(c);
    const lab = nd && nd.labelId ? await figma.getNodeByIdAsync(nd.labelId) : null;
    const t = alive(lab) ? labelTextNode(lab) : null;
    if (t && alive(t)) {
      figma.currentPage.selection = [t];
    }
    return lab;
  },

  async isStillFocused(connectorId, sel) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return false;
    const lab = d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null;
    if (alive(lab) && sel.some(n => n.id === lab.id || (lab.findOne && lab.findOne(x => x.id === n.id)))) return true;
    if (sel.some(n => n.id === c.id || tipChoice(n) || isTip(n))) return true;
    return false;
  },

  async readDraft(connectorId) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return null;
    const lab = d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null;
    const t = alive(lab) ? labelTextNode(lab) : null;
    return { text: t ? t.characters : (d.label || ''), keepLabel: !!d.keepLabel };
  },

  async commit(connectorId, text) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return;
    d.label = text;
    delete d.isPlaceholder;
    delete d.labelSynced;
    writeData(c, d);
    await draw(c);
  },

  async remove(connectorId) {
    const c = await figma.getNodeByIdAsync(connectorId);
    const d = alive(c) ? readData(c) : null;
    if (!d) return;
    d.label = '';
    delete d.isPlaceholder;
    delete d.labelSynced;
    writeData(c, d);
    await draw(c);
  }
};

const labelSession = createInlineLabelSession(canvasNativeTextAdapter);
async function settlePlaceholder(sel) {
  return labelSession.onSelectionChange(sel);
}

// === MODULE: src/07-controller.js ===
// ---------- reattach after a frame is replaced ----------
// Each end of a line remembers what it was attached to (name, layer path inside its screen,
// position). If that object disappears — the screen was replaced, pasted over, or an instance
// was swapped — the line reattaches to the matching object in the new frame.
const ORPHAN_MS = 60000;   // a line whose end can't be found yet waits (hidden) this long
function topOf(n) { let p = n; while (p.parent && p.parent.type !== 'PAGE' && p.parent.type !== 'SECTION') p = p.parent; return p; }
function namePath(n, top) { const a = []; let p = n; while (p && p !== top && p.type !== 'PAGE') { a.unshift(p.name); p = p.parent; } return a.join('/'); }
function fingerprint(n) {
  const b = box(n); if (!b) return null;
  const top = topOf(n), tb = box(top) || b;
  return { name: n.name, type: n.type, path: namePath(n, top), topName: top.name, isTop: top === n, topId: top.id, ours: isDiamond(n),
    abs: b, top: tb, rel: { x: b.x - tb.x, y: b.y - tb.y } };
}
function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i ? i / (a.w * a.h + b.w * b.h - i) : 0;
}
function relocate(fp, avoid) {
  if (!fp || fp.ours) return null;
  const page = figma.currentPage;
  let best = null, bestScore = Infinity;
  const consider = n => {
    if (!alive(n) || avoid.has(n.id) || isOurs(n) || isDiamond(n)) return;
    const b = box(n); if (!b) return;
    const top = topOf(n), tb = box(top) || b;
    const sameName = n.name === fp.name;
    let score;
    if (sameName && !fp.isTop && namePath(n, top) === fp.path && (top.id === fp.topId || iou(tb, fp.top) > 0.3)) {
      // same object inside a replacement screen: closest to its old spot within the screen
      score = Math.hypot(b.x - tb.x - fp.rel.x, b.y - tb.y - fp.rel.y) + Math.hypot(tb.x - fp.top.x, tb.y - fp.top.y) * 0.1 + (top.name === fp.topName ? 0 : 50);
    } else if ((sameName || fp.isTop) && iou(b, fp.abs) > 0.6) {
      score = 300 + (1 - iou(b, fp.abs)) * 100 + (sameName ? 0 : 50);   // something new in the same spot
    } else if (sameName && n.type === fp.type && Math.hypot(b.x - fp.abs.x, b.y - fp.abs.y) < 120) {
      score = 500 + Math.hypot(b.x - fp.abs.x, b.y - fp.abs.y);
    } else return;
    if (score < bestScore) { bestScore = score; best = n; }
  };
  const types = Array.from(new Set(['FRAME', 'INSTANCE', 'COMPONENT', 'COMPONENT_SET', 'GROUP', 'SECTION', 'TEXT', 'RECTANGLE', 'ELLIPSE', 'VECTOR', 'POLYGON', 'STAR', 'LINE', 'BOOLEAN_OPERATION', fp.type]));
  try { page.findAllWithCriteria({ types }).forEach(n => { if (n.name === fp.name) consider(n); }); } catch (e) { /* ignore */ }
  if (fp.isTop) {
    // a replacement screen may have a new name: look at top-level frames in the same spot
    const tops = [];
    page.children.forEach(n => { if (n.type === 'SECTION') tops.push(...n.children); else tops.push(n); });
    tops.forEach(consider);
  }
  return best;
}
async function setConnectorHidden(v, d, hidden) {
  if (v.visible === !hidden) return;
  v.visible = !hidden;
  const lab = d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null;
  if (alive(lab)) lab.visible = !hidden;
  const leader = d.leaderId ? await figma.getNodeByIdAsync(d.leaderId) : null;
  if (alive(leader)) leader.visible = !hidden;
  for (const k of ['startOverlayId', 'endOverlayId']) {
    const ov = d[k] ? await figma.getNodeByIdAsync(d[k]) : null;
    if (alive(ov)) {
      ov.visible = !hidden;
      ConnectorRepository.recordOverlayProjection(ov);
    }
  }
}
// An end of line `v` is gone: reattach it, or wait hidden for a replacement, then give up.
async function handleMissing(v, d, a, b, endpointDeleted = false) {
  const aOk = alive(a) && box(a), bOk = alive(b) && box(b);
  const avoid = new Set([d.from, d.to]);
  const na = aOk ? a : relocate(d.fa, avoid);
  const nb = bOk ? b : relocate(d.fb, avoid);
  if (na && nb && na.id !== nb.id) {
    d.from = na.id; d.to = nb.id;
    delete d.orphanSince; orphanIds.delete(v.id);
    v.name = formatConnectorName(na, nb);
    writeData(v, d);
    await setConnectorHidden(v, d, false);
    await draw(v);
    return true;
  }
  if (endpointDeleted) {
    removeConnector(v, d);
    return false;
  }
  if (!d.orphanSince) {
    d.orphanSince = Date.now();
    writeData(v, d);
    await setConnectorHidden(v, d, true);
    orphanIds.add(v.id);
    setTimeout(() => { pendingIds.add(v.id); schedule(); }, ORPHAN_MS + 500);   // check again once the wait is over
  } else if (Date.now() - d.orphanSince > ORPHAN_MS) {
    removeConnector(v, d);
  }
  return false;
}

function removeConnector(v, d) {
  d = d || readData(v);
  ConnectorRepository.cleanupConnectorArtifacts(v.id, d);
  if (alive(v)) v.remove();
}

// ---------- connector ops ----------
async function findExisting(fromId, toId) {
  for (const id of connectorIds) {
    const n = await figma.getNodeByIdAsync(id);
    const d = alive(n) ? readData(n) : null;
    if (d && d.from === fromId && d.to === toId) return n;
  }
  return null;
}

async function connect(a, b) {
  if (!a || !b || a.id === b.id) return null;
  const existing = await findExisting(a.id, b.id);
  // A diamond has three ways out (right, bottom, top). A new one takes the free point; none left → stop.
  if (!existing && isDiamond(a) && (await diamondOuts(a)).length >= DIAMOND_OUTS.length) { notifyFull(); return null; }
  if (existing) {
    const d = readData(existing);
    d.style = Object.assign(styleOf(settings), { labelStyle: (d.style && d.style.labelStyle) || 'chip', tone: (d.style && d.style.tone) || '' });
    writeData(existing, d);
    await draw(existing);
    lastConnectorId = existing.id;
    return existing;
  }
  const v = figma.createVector();
  v.name = formatConnectorName(a, b);
  const par = chooseParent(a, b);
  if (settings.layerOrder === 'behind') {
    try { par.insertChild(0, v); } catch (e) { par.appendChild(v); }
  } else {
    par.appendChild(v);
  }
  const data = { from: a.id, to: b.id, style: styleOf(settings) };
  if (pendingLabel.trim()) { data.label = pendingLabel.trim(); pendingLabel = ''; }
  const fromDiamond = isDiamond(a);
  if (fromDiamond && !data.label) {
    const existingOuts = await diamondOuts(a);
    const existingLabels = existingOuts.map(x => { const xd = readData(x); return xd ? xd.label : ''; });
    const bp = pickNextBranchLabel(existingLabels);
    data.label = bp.text;
    data.branchDefaultLabel = bp.text;
    data.style = Object.assign({}, data.style, {
      color: bp.color,
      tone: bp.color,
      dashed: bp.dashed,
      startCap: 'NONE'
    });
  }
  writeData(v, data);
  try { v.setRelaunchData({ open: 'Restyle or relabel this connector' }); } catch (e) { /* ignore */ }
  connectorIds.add(v.id);
  await draw(v);
  lastConnectorId = v.id;
  if (fromDiamond) await assignDiamondSides(a);   // routes it out of the right free point
  if (!FREEFLOW_API && !data.label && !fromDiamond) {
    await labelSession.begin(v.id);
  }
  return v;
}

async function selectedConnectors() {
  const out = []; const seen = new Set();
  for (const n of figma.currentPage.selection) {
    let c = null;
    if (isConnector(n)) c = n;
    else if (isOverlay(n)) c = await figma.getNodeByIdAsync(gpd(n, OVERLAY_KEY));
    else {
      let p = n;
      while (p && p.type !== 'PAGE' && !isLabel(p)) p = p.parent;
      if (p && p.type !== 'PAGE') c = await figma.getNodeByIdAsync(gpd(p, LABEL_KEY));
    }
    if (alive(c) && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  if (!out.length) { const c = await lastDrawnTarget(); if (c) out.push(c); }
  return out;
}

// Right after a Shift-click draw, the two objects are still selected (not the connector).
// Treat that just-drawn connector as the one being edited, so changing Start / End,
// path, caps etc. in the panel redraws it.
let justConnectedId = null;
async function lastDrawnTarget() {
  if (!lastConnectorId) return null;
  const c = await figma.getNodeByIdAsync(lastConnectorId);
  const d = alive(c) ? readData(c) : null;
  if (!d) { lastConnectorId = null; return null; }
  const ids = figma.currentPage.selection.map(n => n.id);
  const bothSelected = ids.indexOf(d.from) !== -1 && ids.indexOf(d.to) !== -1;
  const targetOnly = ids.length === 1 && ids[0] === d.to;
  return (bothSelected || targetOnly) ? c : null;
}

// Connectors the arrow keys act on (via Hammerspoon): connectors selected on the canvas
// itself, or the one just drawn. A selected label or its text doesn't count, so typing in
// a label never gets hijacked.
async function arrowTargets() {
  const out = [];
  for (const n of figma.currentPage.selection) if (isConnector(n)) out.push(n);
  if (!out.length) { const c = await lastDrawnTarget(); if (c) out.push(c); }
  return out;
}

// Hold ⌥ (via Hammerspoon) with a connector selected, then click another frame or layer:
// the connector's end moves there. Keeps working for more clicks while ⌥ is held.
let retargetIds = null;
async function setRetarget(on) {
  retargetIds = on ? (await arrowTargets()).map(c => c.id) : null;
  if (retargetIds && !retargetIds.length) retargetIds = null;
}
async function retargetTo(target) {
  const cons = [];
  for (const id of retargetIds || []) { const c = await figma.getNodeByIdAsync(id); if (alive(c)) cons.push(c); }
  let moved = 0;
  for (const c of cons) {
    const d = readData(c);
    if (!d || d.from === target.id || d.to === target.id) continue;
    const from = await figma.getNodeByIdAsync(d.from);
    d.to = target.id;
    delete d.fb;
    if (isDiamond(target)) d.style = Object.assign({}, DEFAULTS, d.style, { path: 'elbow', endSide: 'left', endCap: 'NONE' });   // into the diamond's left point
    if (alive(from)) {
      c.name = formatConnectorName(from, target);
      const par = chooseParent(from, target);
      if (c.parent !== par) par.appendChild(c);
    }
    writeData(c, d);
    await draw(c);
    moved++;
  }
  if (cons.length) figma.currentPage.selection = cons;   // keep the line selected for more edits
  if (moved) ffNotify('Freeflow: end moved to ' + target.name, { timeout: 1500 });
}

// Arrow key → Start side, Shift+arrow → End side.
async function nudgeSide(which, side) {
  if ((which !== 'start' && which !== 'end') || !SIDES[side]) return;
  const key = which === 'start' ? 'startSide' : 'endSide';
  for (const c of await arrowTargets()) {
    const d = readData(c); if (!d) continue;
    d.style = Object.assign({}, d.style);
    d.style[key] = side;
    clearRouteAdjustments(d);
    writeData(c, d);
    await draw(c);
  }
}

async function orderedNodes() {
  const out = [];
  for (const id of order) { const n = await figma.getNodeByIdAsync(id); if (alive(n) && box(n)) out.push(n); }
  return out;
}

async function connectSelected() {
  const nodes = await orderedNodes();
  if (nodes.length < 2) { ffNotify('Select at least two objects (in the order you want them connected).'); return; }
  let count = 0;
  for (let i = 1; i < nodes.length; i++) {
    const from = settings.mode === 'fan' ? nodes[0] : nodes[i - 1];
    if (await connect(from, nodes[i])) count++;
  }
  ffNotify('Freeflow: drew ' + count + ' connector' + (count === 1 ? '' : 's'));
}

async function restyleSelected(applyColor = false) {
  const cons = await selectedConnectors();
  for (const c of cons) {
    const d = readData(c); if (!d) continue;
    const prevS = d.style || {};
    const keep = prevS.labelStyle;
    const keepTone = prevS.tone || '';
    const keepColor = prevS.color;
    const nextS = Object.assign(styleOf(settings), { labelStyle: keep || 'chip' });
    if (prevS.startSide !== nextS.startSide || prevS.endSide !== nextS.endSide || prevS.path !== nextS.path) {
      clearRouteAdjustments(d);
    }
    d.style = nextS;
    if (!applyColor) {
      // Non-color edits (width, caps, path, radius) preserve each selected connector's own color/tone
      if (keepTone) d.style.tone = keepTone;
      if (keepColor) d.style.color = keepColor;
    }
    writeData(c, d);
    await draw(c);
  }
  if (cons.length) await refreshToolbar();
  return cons.length;
}

async function setLabel(text) {
  const cons = await selectedConnectors();
  for (const c of cons) {
    const d = readData(c); if (!d) continue;
    const cleaned = String(text || '').trim();
    d.label = (!cleaned && diamondIds.has(d.from)) ? (d.branchDefaultLabel || 'Yes') : text;
    delete d.labelSynced;   // the panel wins over any canvas edit
    writeData(c, d);
    await draw(c);
  }
}

async function reverseSelected() {
  const cons = await selectedConnectors();
  if (!cons.length) { ffNotify('Select one or more connectors to reverse.'); return; }
  for (const c of cons) {
    const d = readData(c); if (!d) continue;
    const t = d.from; d.from = d.to; d.to = t;
    clearRouteAdjustments(d);
    const a = await figma.getNodeByIdAsync(d.from), b = await figma.getNodeByIdAsync(d.to);
    if (alive(a) && alive(b)) c.name = formatConnectorName(a, b);
    writeData(c, d);
    await draw(c);
  }
}

async function deleteSelected() {
  const cons = await selectedConnectors();
  const targets = new Set(cons.map(c => c.id));
  // Also remove connectors attached to selected (non-connector) objects.
  const picked = new Set(figma.currentPage.selection.filter(n => !isOurs(n)).map(n => n.id));
  if (picked.size) {
    for (const id of connectorIds) {
      const n = await figma.getNodeByIdAsync(id); const d = alive(n) ? readData(n) : null;
      if (d && (picked.has(d.from) || picked.has(d.to))) targets.add(id);
    }
  }
  let count = 0;
  for (const id of targets) {
    const n = await figma.getNodeByIdAsync(id);
    if (alive(n)) { removeConnector(n); count++; }
  }
  ffNotify(count ? 'Removed ' + count + ' connector' + (count === 1 ? '' : 's') : 'Nothing to remove — select connectors or connected objects.');
}

async function selectAllConnectors() {
  const nodes = [];
  for (const id of connectorIds) { const n = await figma.getNodeByIdAsync(id); if (alive(n)) nodes.push(n); }
  figma.currentPage.selection = nodes;
}

// ---------- page scanning & live updates ----------
function scanPage() {
  const page = figma.currentPage;
  let cons, labs;
  try {
    cons = tagged(page, KEY);
    labs = tagged(page, LABEL_KEY);
  } catch (e) {
    cons = page.findAll(n => gpd(n, KEY) !== '');
    labs = page.findAll(n => gpd(n, LABEL_KEY) !== '');
  }
  connectorIds = new Set(cons.map(n => n.id));
  if (batchData) batchData.clear();
  linePts.clear();
  connChildren.clear();
  cons.forEach(n => {
    const d = readData(n);
    if (d && d.pts) linePts.set(n.id, d.pts);
    if (d) ConnectorRepository.syncChildren(n.id, d);
  });
  overlayToConn.clear();
  overlayIds = new Set();
  try {
    tagged(page, OVERLAY_KEY).forEach(n => {
      const owner = gpd(n, OVERLAY_KEY);
      ConnectorRepository.registerOverlay(n.id, owner);
      if (owner && hasVectorTransformDistortion(n)) pendingHealIds.add(owner);
    });
  } catch (e) { /* ignore */ }
  try { leaderIds = new Set(tagged(page, LEADER_KEY).map(n => n.id)); } catch (e) { leaderIds = new Set(); }
  try { const ds = tagged(page, DIAMOND_KEY); diamondIds = new Set(ds.map(n => n.id)); ds.forEach(n => { lastDiamondInfo[n.id] = gpd(n, DIAMOND_KEY); }); } catch (e) { diamondIds = new Set(); }
  try { tagged(page, TIP_KEY).forEach(n => { if (!tipIds.has(n.id) && alive(n)) n.remove(); }); } catch (e) { /* ignore */ }
  labelIds = new Set(labs.map(n => n.id));
  let blocks = [];
  try { blocks = tagged(page, BLOCK_FOR_KEY); diamondBlockIds = new Set(blocks.map(n => n.id)); blocks.forEach(rememberBlockText); } catch (e) { diamondBlockIds = new Set(); }   // so a deleted IF card can come back with its question
  // Bring older IF statements up to the Toolkit card — once per page per session.
  if (!restyledPages.has(page.id)) try {
    restyledPages.add(page.id);
    labs.forEach(n => { if (gpd(n, 'style') === 'block') styleIfBlock(n); });
    const toneOfBlock = {};
    Object.values(lastDiamondInfo).forEach(raw => { try { const i = JSON.parse(raw); if (i.block) toneOfBlock[i.block] = i.tone || ''; } catch (e) { /* ignore */ } });
    blocks.forEach(n => styleIfBlock(n, toneOfBlock[n.id] || ''));
  } catch (e) { /* ignore */ }
}

async function refreshAll(force) {
  scanPage();
  let drawn = 0;
  beginBatch();
  try {
    const cids = Array.from(connectorIds);
    await prefetchNodes(cids);
    for (const id of cids) {
      const v = await getNodeCached(id);
      if (!alive(v)) { connectorIds.delete(id); if (batchData) batchData.delete(id); continue; }
      if (force) { if (await draw(v)) drawn++; }
    }
    // Clean up orphaned labels
    const lids = Array.from(labelIds);
    await prefetchNodes(lids);
    for (const id of lids) {
      const l = await getNodeCached(id);
      if (!alive(l)) { labelIds.delete(id); continue; }
      const owner = await getNodeCached(gpd(l, LABEL_KEY));
      if (!alive(owner)) { labelIds.delete(id); l.remove(); }
    }
    // Upgrade all existing Branch cards with loaded fonts so they match Condition cards 1:1
    if (diamondBlockIds.size) {
      await ensureFontLoaded(LABEL_FONT);
      await ensureFontLoaded(LABEL_BOLD);
      const toneOfBlock = {};
      Object.values(lastDiamondInfo).forEach(raw => { try { const i = JSON.parse(raw); if (i.block) toneOfBlock[i.block] = i.tone || ''; } catch (e) { /* ignore */ } });
      const bids = Array.from(diamondBlockIds);
      await prefetchNodes(bids);
      for (const bid of bids) {
        const blk = await getNodeCached(bid);
        if (alive(blk)) styleIfBlock(blk, toneOfBlock[bid] || '');
      }
    }
    if (!force) await refreshChanged();
  } finally {
    endBatch();
  }
  return drawn;
}

// full = check every line (open, page switch). Otherwise only the lines whose ends (or the
// frames around their ends) moved, resized, were hidden or were deleted since the last pass.
async function refreshChanged(full = true) {
  if (refreshing) { refreshAgain = true; if (full) pendingAll = true; return; }
  refreshing = true;
  beginBatch();
  try {
    const checkAll = full || pendingAll;
    if (pendingAll && !full) scanPage();   // a line was pasted / restored → pick it up
    pendingAll = false;
    if (checkAll || indexDirty || !indexBuilt) await rebuildIndex();
    const ids = checkAll ? Array.from(connectorIds) : Array.from(pendingIds);
    pendingIds = new Set();
    const manualIds = Array.from(pendingManualEditIds);
    pendingManualEditIds = new Set();
    const rehomeIds = pendingRehomeIds;
    pendingRehomeIds = new Set();
    const healIds = Array.from(pendingHealIds);
    pendingHealIds = new Set();
    const endpointDeletions = ConnectorRepository.takeEndpointDeletions();
    const dias = pendingDiamonds; pendingDiamonds = new Set();
    const moved = [];

    // Handle designer manual edits on connector vectors (resize / vector edit / accidental move)
    // and overlay self-heal before the normal endpoint pass.
    const directIds = Array.from(new Set(manualIds.concat(healIds))).filter(id => connectorIds.has(id));
    if (directIds.length) {
      await prefetchNodes(directIds);
      for (const id of directIds) {
        const v = await getNodeCached(id);
        const d = alive(v) ? readData(v) : null;
        if (!d) continue;
        const isManual = manualIds.indexOf(id) !== -1;
        let rehomed = false;
        if (rehomeIds.has(id)) {
          const a = await getNodeCached(d.from), b = await getNodeCached(d.to);
          rehomed = alive(a) && alive(b) && keepConnectorHome(v, a, b);
        }
        let editKeys = [];
        let movedTo = null;
        if (isManual && v.type === 'VECTOR') {
          const [[xx, xy, x], [yx, yy, y]] = v.absoluteTransform;
          const curBox = { x, y, w: v.width, h: v.height };
          const network = v.vectorNetwork;
          const curVerts = network.vertices.map(p => ({
            x: xx * p.x + xy * p.y + x,
            y: yx * p.x + yy * p.y + y
          }));
          const curSegs = network.segments.map(s => [curVerts[s.start], curVerts[s.end]]);
          const transformDistorted = hasVectorTransformDistortion(v);
          const lag = ConnectorRepository.translationLag(id);
          const verdict = ConnectorGeometry.interpretManualEdit(d, { curBox, curVerts, curSegs, transformDistorted, lag });
          movedTo = verdict.kind === 'shift' ? curBox : null;
          if (verdict.kind === 'none' && healIds.indexOf(id) === -1 && !rehomed) continue;   // re-homed → redraw restores z-order
          editKeys = { bend: ['bendOffset'], ends: ['startOffset', 'endOffset'], shift: ['shift'] }[verdict.kind] || [];
          if (verdict.kind === 'bend') { d.bendOffset = verdict.bendOffset; writeData(v, d); }
          else if (verdict.kind === 'ends') { d.startOffset = verdict.startOffset; d.endOffset = verdict.endOffset; writeData(v, d); }
          else if (verdict.kind === 'shift') { d.shift = verdict.shift; delete d.verticalOffset; writeData(v, d); }
        }
        // Always redraw through ConnectorGeometry so continuity invariants hold 100%
        await draw(v);
        // A direct edit keeps what the designer saw: the part that did not fit is not remembered.
        const nd = editKeys.length ? readData(v) : null;
        if (isManual) {
          const box = nd && nd.mainBox;
          ConnectorRepository.setTranslationLag(id, movedTo && box ? { x: movedTo.x - box[0], y: movedTo.y - box[1] } : null);
        }
        if (nd) {
          editKeys.forEach(k => { const shown = nd.applied ? nd.applied[k] : null; if (shown) nd[k] = shown; else delete nd[k]; });
          writeData(v, nd);
        }
      }
    }

    // Prefetch all candidate connectors and their endpoints in 2 parallel waves instead of 3N serial awaits
    const activeIds = ids.filter(id => connectorIds.has(id));
    await prefetchNodes(activeIds);
    const entries = [];
    const endIds = [];
    for (const id of activeIds) {
      const v = await getNodeCached(id);
      if (!alive(v)) { connectorIds.delete(id); if (batchData) batchData.delete(id); continue; }
      const d = readData(v);
      if (!d) { connectorIds.delete(id); continue; }
      entries.push({ v, d });
      endIds.push(d.from, d.to);
    }
    await prefetchNodes(endIds);

    for (const { v, d } of entries) {
      const a = await getNodeCached(d.from), b = await getNodeCached(d.to);
      if (!alive(a) || !alive(b) || !box(a) || !box(b)) {
        if (diamondIds.has(d.from) && !alive(a)) dias.add(d.from);
        if (diamondIds.has(d.to) && !alive(b)) dias.add(d.to);
        if (!dias.has(d.from) && !dias.has(d.to)) await handleMissing(v, d, a, b, endpointDeletions.has(v.id));
        continue;
      }
      if (d.orphanSince || (checkAll && ConnectorRepository.hasMissingArtifacts(v.id, d))) {
        await draw(v);
        continue;
      }   // its end came back (e.g. undo)
      if (!d.fa || !d.fb) { d.fa = fingerprint(a); d.fb = fingerprint(b); writeData(v, d); }
      if (sigOf(box(a), box(b)) !== d.sig || d.ver !== RENDER_VERSION || ConnectorRepository.hasBoxDrifted(v, d)) {
        moved.push(v);
        if (diamondIds.has(d.from)) dias.add(d.from);
        if (diamondIds.has(d.to)) dias.add(d.to);
      }
    }
    if (checkAll) diamondIds.forEach(id => dias.add(id));
    if (dias.size) { await followDiamonds(dias); if (batchBoxes) batchBoxes.clear(); }   // invalidate cached boxes after diamonds move
    for (const v of moved) {
      if (!alive(v)) continue;
      const d = readData(v); if (!d) continue;
      const a = await getNodeCached(d.from), b = await getNodeCached(d.to);
      if (!alive(a) || !alive(b) || !box(a) || !box(b)) continue;
      if (sigOf(box(a), box(b)) !== d.sig || d.ver !== RENDER_VERSION || ConnectorRepository.hasBoxDrifted(v, d)) await draw(v);   // the diamond pass may have drawn it already
    }
  } catch (e) {
    console.error('Freeflow refresh error', e);
  } finally {
    endBatch();
    refreshing = false;
    if (refreshAgain) { refreshAgain = false; schedule(); }
  }
}

const REFRESH_MS = 150;
let renameTimer = null;
function schedule() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => { refreshTimer = null; refreshChanged(false).then(postState).catch(err => ffNotify('Freeflow error: ' + (err && err.message ? err.message : err), { error: true, timeout: 6000 })); }, REFRESH_MS);
}
// Lightweight name-only sync when an endpoint layer is renamed (200ms debounce, zero routing / zero redraw / zero pluginData write).
function scheduleRename() {
  if (renameTimer) return;
  renameTimer = setTimeout(async () => {
    renameTimer = null;
    if (!pendingRenameIds.size) return;
    const ids = Array.from(pendingRenameIds);
    pendingRenameIds = new Set();
    beginBatch();
    try {
      await prefetchNodes(ids);
      const toFetch = [];
      const rows = [];
      for (const id of ids) {
        const v = await getNodeCached(id);
        const d = alive(v) ? readData(v) : null;
        if (!d) continue;
        rows.push({ v, d });
        toFetch.push(d.from, d.to);
        if (d.startOverlayId) toFetch.push(d.startOverlayId);
        if (d.endOverlayId) toFetch.push(d.endOverlayId);
      }
      await prefetchNodes(toFetch);
      for (const { v, d } of rows) {
        const a = await getNodeCached(d.from), b = await getNodeCached(d.to);
        if (!alive(a) || !alive(b)) continue;
        const nextName = formatConnectorName(a, b);
        setName(v, nextName);
        if (d.startOverlayId) setName(await getNodeCached(d.startOverlayId), nextName + ' (start)');
        if (d.endOverlayId) setName(await getNodeCached(d.endOverlayId), nextName + ' (end)');
      }
    } catch (e) { /* ignore rename sync errors */ }
    finally { endBatch(); }
  }, 200);
}

function onNodeChange(e) {
  // The label the tooltip belongs to moved (dragged, or redrawn) → pills follow it.
  try {
    if (alive(tipLabel) && e.nodeChanges.some(c => c.id === tipLabel.id || (c.type !== 'DELETE' && tipLabel.findOne && tipLabel.findOne(n => n.id === c.id)))) positionTip();
  } catch (err) { /* node gone mid-change — ignore */ }
  if (labelIds.size || diamondBlockIds.size) {
    try {
      const seen = new Set();
      for (const c of e.nodeChanges) {
        if (c.type === 'DELETE' || !c.node) continue;
        let p = c.node;
        try { while (p && p.type !== 'PAGE' && !labelIds.has(p.id) && !diamondBlockIds.has(p.id)) p = p.parent; } catch (err) { p = null; }
        if (p && (labelIds.has(p.id) || diamondBlockIds.has(p.id)) && !seen.has(p.id)) {
          seen.add(p.id);
          anchorLabelGrowth(p);
          if (diamondBlockIds.has(p.id)) {
            rememberBlockText(p);
            if (c.type === 'PROPERTY_CHANGE' && (c.properties || []).some(pr => GEOM_PROPS.has(pr))) {
              syncDiamondLeaderForBlock(p).catch(() => {});
            }
          } else if (labelIds.has(p.id) && gpd(p, 'style') === 'block' && c.type === 'PROPERTY_CHANGE' && (c.properties || []).some(pr => GEOM_PROPS.has(pr))) {
            syncBlockLeaderLive(p).catch(() => {});
          }
        }
      }
    } catch (err) { /* ignore */ }
  }
  // Only moves / resizes / hide / delete of objects a line is attached to (or the frames and
  // sections around them) matter. Fills, text, plugin data, images, library updates, and
  // Freeflow's own labels, pills and diamond styling are ignored.
  let hit = false;
  for (const c of e.nodeChanges) {
    if (labelIds.has(c.id) || tipIds.has(c.id) || leaderIds.has(c.id)) continue;
    // Detect designer manual edits / deletes on connector vectors
    // Never drop PROPERTY_CHANGE by a blind 250ms timer: ConnectorGeometry.interpretManualEdit
    // compares against d.renderedVerts (exact committed geometry) to ignore our own echoes cleanly.
    if (connectorIds.has(c.id)) {
      if (c.type === 'DELETE') {
        ConnectorRepository.cleanupConnectorArtifacts(c.id, null);
        continue;
      }
      if (c.type === 'PROPERTY_CHANGE') {
        const props = c.properties || [];
        const nonGeomOnly = props.length > 0 && props.every(p =>
          p === 'pluginData' || p === 'sharedPluginData' || p === 'name' ||
          p === 'strokes' || p === 'strokeWeight' || p === 'dashPattern' || p === 'fills' || p === 'opacity'
        );
        if (!nonGeomOnly) {
          pendingManualEditIds.add(c.id);
          if (props.indexOf('parent') !== -1) pendingRehomeIds.add(c.id);
          hit = true;
        }
      }
      continue;
    }
    // Detect accidental move/resize/delete of front-layer inner end overlays → self-heal immediately
    if (overlayIds.has(c.id)) {
      const ownerId = ConnectorRepository.ownerOfOverlay(c.id);
      if (c.type === 'DELETE') {
        ConnectorRepository.unregisterOverlay(c.id);
        if (ownerId && connectorIds.has(ownerId)) { pendingHealIds.add(ownerId); hit = true; }
      } else if (c.type === 'PROPERTY_CHANGE') {
        const props = c.properties || [];
        const nonGeomOnly = props.length > 0 && props.every(p =>
          p === 'pluginData' || p === 'sharedPluginData' || p === 'name' ||
          p === 'strokes' || p === 'strokeWeight' || p === 'dashPattern' || p === 'fills' || p === 'opacity'
        );
        if (!nonGeomOnly && alive(c.node) && !ConnectorRepository.matchesOverlayProjection(c.node) &&
            ownerId && connectorIds.has(ownerId)) { pendingHealIds.add(ownerId); hit = true; }
      }
      continue;
    }
    if (c.type === 'PROPERTY_CHANGE') {
      const props = c.properties || [];
      if (props.indexOf('name') !== -1) {
        // O(1) lookup: react when either a direct endpoint OR its enclosing frame/screen was renamed
        const affected = endIndex.get(c.id);
        if (affected && affected.size) {
          affected.forEach(id => pendingRenameIds.add(id));
          scheduleRename();
        }
      }
      if (!props.some(p => GEOM_PROPS.has(p))) continue;
      const cs = endIndex.get(c.id);
      if (cs) { cs.forEach(id => pendingIds.add(id)); if (props.indexOf('parent') !== -1) indexDirty = true; hit = true; continue; }
      // auto layout: a sibling changed size inside a frame that holds an end → the end may have shifted
      try { const par = c.node && c.node.parent, ps = par && endIndex.get(par.id); if (ps && par.layoutMode && par.layoutMode !== 'NONE') { ps.forEach(id => pendingIds.add(id)); hit = true; } } catch (err) { /* ignore */ }
    } else if (c.type === 'DELETE') {
      const cs = endIndex.get(c.id);
      if (cs) {
        ConnectorRepository.noteEndpointDeletion(cs);
        cs.forEach(id => pendingIds.add(id));
        hit = true;
      }
      if (diamondIds.has(c.id)) { pendingDiamonds.add(c.id); hit = true; }
    } else if (c.type === 'CREATE') {
      const cs = endIndex.get(c.id);   // undo brought an end back
      if (cs) { cs.forEach(id => pendingIds.add(id)); hit = true; continue; }
      let isLine = false; try { isLine = !!c.node && gpd(c.node, KEY) !== ''; } catch (err) { /* ignore */ }
      if (isLine) { pendingAll = true; hit = true; }                                        // a line was pasted / restored
      else if (orphanIds.size) { orphanIds.forEach(id => pendingIds.add(id)); hit = true; }   // maybe the replacement for a lost end
    }
  }
  if (hit) schedule();
}

function watch(page) {
  if (watchedPage) { try { watchedPage.off('nodechange', onNodeChange); } catch (e) { /* ignore */ } }
  watchedPage = page;
  page.on('nodechange', onNodeChange);
}

// ---------- selection tracking ----------
async function onSelectionChange(snapshot) {
  const sel = (snapshot || figma.currentPage.selection).filter(n => alive(n));
  // Safety net: if a previously selected connector drifted (e.g. missed nodechange during drag), reconcile it now
  if (lastSelIds && lastSelIds.length) {
    let drifted = false;
    for (const prevId of lastSelIds) {
      if (!connectorIds.has(prevId)) continue;
      const pv = await figma.getNodeByIdAsync(prevId);
      const pd = alive(pv) ? readData(pv) : null;
      if (pd && ConnectorRepository.hasBoxDrifted(pv, pd)) {
        pendingManualEditIds.add(prevId);
        drifted = true;
      }
    }
    if (drifted) schedule();
  }
  if (retargetIds && sel.length === 1 && !isOurs(sel[0]) && box(sel[0]) && retargetIds.indexOf(sel[0].id) === -1) {
    await retargetTo(sel[0]);
    await postState();
    return;
  }
  // Clicked an option in the label-style tooltip → switch chip / block, keep the label selected.
  if (sel.length === 1) {
    // A pill that isn't one of the pills we're showing (stale) → just remove it, no action.
    {
      let p = sel[0], pill = null;
      while (p && p.type !== 'PAGE') { if (isTip(p)) { pill = p; break; } p = p.parent; }
      if (pill && !tipIds.has(pill.id)) {
        figma.currentPage.selection = [];
        sweepTips();
        if (alive(pill)) pill.remove();
        return;
      }
    }
    const choice = tipChoice(sel[0]);
    if (choice && choice.dia && choice.color) {
      cancelTipRemoval();
      const dia = await figma.getNodeByIdAsync(choice.dia);
      if (isDiamond(dia)) await setDiamondTone(dia, choice.color);
      if (alive(dia)) figma.currentPage.selection = [dia];
      if (!(await refreshToolbar())) await removeTip();   // keep the color bar open
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice && choice.toggleMenu) {
      cancelTipRemoval();
      const conn = (alive(tipConnector) && tipConnector.id === choice.c)
        ? tipConnector
        : await figma.getNodeByIdAsync(choice.c);
      if (alive(conn)) {
        const nextMenu = (tipOpenMenu === choice.toggleMenu) ? null : choice.toggleMenu;
        await toggleTipMenuFast(conn, nextMenu);
        figma.currentPage.selection = [conn];
      }
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice && choice.presetId) {
      cancelTipRemoval();
      const conn = await figma.getNodeByIdAsync(choice.c);
      const p = presets.find(x => x.id === choice.presetId);
      const cd = alive(conn) ? readData(conn) : null;
      if (cd && p) {
        const hex = String(p.color || '').toUpperCase();
        const patch = {
          color: p.color,
          tone: FLOW_COLORS.some(([, h]) => h === hex) ? hex : '',
          dashed: !!p.dashed,
          path: p.path,
          startCap: p.startCap,
          endCap: p.endCap,
          width: p.width,
          radius: p.radius,
          routing: p.routing || 'direct',
          layerOrder: p.layerOrder || 'behind'
        };
        cd.style = Object.assign({}, DEFAULTS, cd.style, patch);
        writeData(conn, cd);
        settings = Object.assign({}, DEFAULTS, settings, patch, { auto: autoConnect, mode: 'chain' });
        figma.clientStorage.setAsync('settings', settings).catch(() => {});
        try { figma.ui.postMessage({ type: 'init', settings, presets }); } catch (e) { /* ignore */ }
        await draw(conn);
        tipOpenMenu = null;
        await showTip(conn, false);
        figma.currentPage.selection = [conn];
        postState();
      }
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice && choice.branchLabel) {
      cancelTipRemoval();
      const conn = await figma.getNodeByIdAsync(choice.c);
      const cd = alive(conn) ? readData(conn) : null;
      if (cd) {
        const bp = findBranchLabelPreset(choice.branchLabel);
        cd.label = bp ? bp.text : String(choice.branchLabel);
        cd.branchDefaultLabel = cd.label;
        delete cd.labelSynced;
        delete cd.isPlaceholder;
        if (bp) {
          cd.style = Object.assign({}, DEFAULTS, cd.style, {
            color: bp.color,
            tone: bp.color,
            dashed: bp.dashed
          });
        }
        writeData(conn, cd);
        await draw(conn);
        tipOpenMenu = null;
        await showTip(conn, false);
        figma.currentPage.selection = [conn];
        postState();
      }
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice && choice.removeLabel) {
      cancelTipRemoval();
      const conn = await figma.getNodeByIdAsync(choice.c);
      const cd = alive(conn) ? readData(conn) : null;
      if (cd) {
        cd.label = '';
        delete cd.labelSynced;
        delete cd.userMovedLabel;
        delete cd.labelT;
        writeData(conn, cd);
        await draw(conn);
        tipOpenMenu = null;
        await showTip(conn, false);
        figma.currentPage.selection = [conn];
        postState();
      }
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice && (choice.color || choice.pos || choice.dashed !== undefined)) {
      cancelTipRemoval();
      const conn = await figma.getNodeByIdAsync(choice.c);
      const cd = alive(conn) ? readData(conn) : null;
      if (cd) {
        const patch = {};
        if (choice.color) { patch.tone = choice.color; patch.color = choice.color; }
        if (choice.dashed !== undefined) patch.dashed = choice.dashed;
        if (choice.pos) { patch.labelPos = choice.pos; cd.realign = true; cd.keepLabel = true; }
        cd.style = Object.assign({}, DEFAULTS, cd.style, patch);
        writeData(conn, cd);
        // The next lines you draw keep this color / line style.
        if (choice.color || choice.dashed !== undefined) {
          if (choice.color) { settings.tone = choice.color; settings.color = choice.color; }
          if (choice.dashed !== undefined) settings.dashed = choice.dashed;
          figma.clientStorage.setAsync('settings', settings).catch(() => {});
          try { figma.ui.postMessage({ type: 'init', settings, presets }); } catch (e) { /* ignore */ }
        }
        await draw(conn);
        tipOpenMenu = null;
        await showTip(conn, false);
        figma.currentPage.selection = [conn];   // keep the line selected
        postState();
      }
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice && choice.style === 'diamond') {
      cancelTipRemoval();
      const conn = await figma.getNodeByIdAsync(choice.c);
      const at = alive(tipLabel) ? (() => { const b0 = tipLabel.absoluteBoundingBox; return { x: b0.x + b0.width / 2, y: b0.y + b0.height / 2 }; })() : tipAt;
      // A label on this line becomes the diamond's question.
      if (alive(tipLabel)) { const cd = readData(conn); const tn = labelTextNode(tipLabel); if (cd && tn) { cd.label = tn.characters; writeData(conn, cd); } }
      const r = alive(conn) ? await makeDiamond(conn, at) : null;
      if (r && r.text) { figma.currentPage.selection = [r.text]; ffNotify('Press Enter to type the question · select the ◆ then click a line to link it', { timeout: 3000 }); }
      await removeTip();
      lastSelIds = figma.currentPage.selection.map(n => n.id);
      return;
    }
    if (choice) {
      cancelTipRemoval();
      let at = null;
      if (!alive(tipLabel) && tipAt) at = tipAt;   // unlabeled line: create the label where the pills were
      const lab = await setLabelStyle(choice.c, choice.style, at);
      if (alive(lab)) {
        // New label: select its text so Enter starts typing. Existing label: keep it selected.
        const t = placeholderFor === choice.c ? labelTextNode(lab) : null;
        figma.currentPage.selection = [t || lab];
        if (t) ffNotify('Press Enter to type the label', { timeout: 1500 });
      }
      // Remove the pills only after the selection moved off them — deleting a selected
      // node makes Figma fire an empty selection, which used to wipe the new label.
      await removeTip();
      return;   // the selection change above shows the pills again
    }
  }
  // Queued events can be stale (e.g. the empty selection Figma fires when a selected node
  // is deleted). Decide placeholder / pills from what's selected right now.
  const live = figma.currentPage.selection.filter(n => alive(n));
  const prevIds = lastSelIds;
  lastSelIds = live.map(n => n.id);
  // Diamond selected, then a line clicked (or Shift-clicked) → that line now starts at the diamond.
  {
    // Only Shift-click links (diamond + line selected together). A plain click on a line just
    // selects it, so lines out of a diamond stay separate and can get their own chip.
    const lineNow = live.length === 2 && live.some(isDiamond) && live.some(isConnector) ? live.find(isConnector) : null;
    const diaId = lineNow ? live.find(isDiamond).id : null;
    if (lineNow && diaId) {
      const dia = await figma.getNodeByIdAsync(diaId);
      if (isDiamond(dia)) await linkToDiamond(dia, lineNow);
    }
  }
  await settlePlaceholder(live);
  // Never pop floating canvas toolbars while a TEXT node is selected (distraction-free typing).
  const isEditingText = live.length === 1 && live[0].type === 'TEXT';
  let tipFor = null;
  if (!isEditingText && live.length === 1) {
    if (isConnector(live[0])) tipFor = live[0];
    else if (isOverlay(live[0])) tipFor = await figma.getNodeByIdAsync(gpd(live[0], OVERLAY_KEY));
    else if (isLabel(live[0])) tipFor = await figma.getNodeByIdAsync(gpd(live[0], LABEL_KEY));
  }
  let diaFor = null;
  if (!isEditingText && !tipFor && live.length === 1) {
    if (isDiamond(live[0])) diaFor = live[0];
    else if (isDiamondBlock(live[0])) diaFor = await figma.getNodeByIdAsync(gpd(live[0], BLOCK_FOR_KEY));
  }
  if (alive(diaFor) && isDiamond(live[0])) {
    const t = await restoreDiamondBlock(diaFor);
    if (t && alive(t) && t.characters === PLACEHOLDER) { figma.currentPage.selection = [t]; ffNotify('IF card restored — press Enter to type the question', { timeout: 2500 }); }
  }
  if (isEditingText) { await removeTip(); }
  else if (alive(diaFor)) { cancelTipRemoval(); await showDiamondTip(diaFor); }
  else if (alive(tipFor)) { cancelTipRemoval(); await showTip(tipFor); }
  else if (!live.some(n => tipChoice(n) || isTip(n))) scheduleTipRemoval();
  const nodes = sel.filter(n => !isOurs(n) && box(n));
  const ids = nodes.map(n => n.id);
  const prevLen = order.length;
  const prevLast = lastPicked;
  const kept = order.filter(id => ids.indexOf(id) !== -1);
  const added = ids.filter(id => kept.indexOf(id) === -1);
  order = kept.concat(added);

  if (added.length === 1) lastPicked = added[0];
  else if (lastPicked && ids.indexOf(lastPicked) === -1) lastPicked = order.length ? order[order.length - 1] : null;

  // "Link from selection" is armed → the next object clicked (any depth, Shift not needed) is the target.
  if (armedFrom) {
    const src = await figma.getNodeByIdAsync(armedFrom);
    const related = (x, y) => { let q = y; while (q) { if (q.id === x.id) return true; q = q.parent; } return false; };
    const target = alive(src) ? nodes.slice().reverse().find(n => n.id !== src.id && !related(n, src) && !related(src, n)) : null;
    if (!alive(src)) armedFrom = null;
    if (target) {
      armedFrom = null;
      await connect(src, target);
      ffNotify('Freeflow: linked ' + src.name + ' → ' + target.name);
      order = [src.id, target.id]; lastPicked = target.id;
      await postState();
      return;
    }
  }

  // Shift-click one more object onto an existing selection → draw a connector
  // from the previously clicked object (chain) or the first one (fan).
  // (Not requiring kept === prevLen: when a sub-part inside a component or screen is involved,
  // Figma can silently drop a related layer from the selection on the same click.)
  if (settings.auto && added.length === 1 && kept.length >= 1) {
    let fromId;
    if (settings.mode === 'fan') fromId = order[0];
    else fromId = (prevLast && kept.indexOf(prevLast) !== -1) ? prevLast : kept[kept.length - 1];
    const a = await figma.getNodeByIdAsync(fromId);
    const b = nodes.find(n => n.id === added[0]);
    if (alive(a) && b) await connect(a, b);
  }
  await postState();
}

function queueSelection() {
  const snapshot = figma.currentPage.selection.slice();   // capture at click time
  selQueue = selQueue.then(() => onSelectionChange(snapshot)).catch(err => { console.error('Freeflow selection error', err); ffNotify('Freeflow error: ' + (err && err.message ? err.message : err), { error: true, timeout: 6000 }); });
}

async function postState() {
  const cons = await selectedConnectors();
  let current = null;
  if (cons.length === 1) {
    const d = readData(cons[0]);
    if (d) {
      let label = d.isPlaceholder ? '' : (d.label || '');
      if (!d.isPlaceholder && d.labelId) {
        const lab = await figma.getNodeByIdAsync(d.labelId);
        const tn = alive(lab) ? labelTextNode(lab) : null;
        if (tn) label = tn.characters;
      }
      current = { style: styleOf(Object.assign({}, DEFAULTS, d.style)), label };
    }
  }
  let nextFrom = null;
  if (order.length) {
    const id = settings.mode === 'fan' ? order[0] : (lastPicked && order.indexOf(lastPicked) !== -1 ? lastPicked : order[order.length - 1]);
    const n = await figma.getNodeByIdAsync(id);
    if (alive(n)) nextFrom = n.name;
  }
  let armedName = null; if (armedFrom) { const an = await figma.getNodeByIdAsync(armedFrom); if (alive(an)) armedName = an.name; else armedFrom = null; }
  const selSingle = figma.currentPage.selection.filter(n => alive(n) && !isOurs(n) && box(n));
  const isNestedSingle = selSingle.length === 1 && topOf(selSingle[0]).id !== selSingle[0].id;
  const arrowTarget = (await arrowTargets()).length;
  figma.ui.postMessage({ type: 'state', arrowTarget, armed: armedName, auto: autoConnect, nodes: order.length, connectors: cons.length, total: connectorIds.size, current, nextFrom, isNestedSingle, presets });
}

// ---------- UI messages ----------
async function handleMessage(msg) {
  switch (msg.type) {
    case 'settings': {
      const prevColor = settings.color;
      const colorChanged = !!(msg.settings && msg.settings.color && String(msg.settings.color).toUpperCase() !== String(prevColor).toUpperCase());
      settings = Object.assign({}, DEFAULTS, settings, msg.settings, { auto: autoConnect, mode: 'chain', labelStyle: 'chip' });
      if (colorChanged) {
        const hex = String(msg.settings.color).toUpperCase();
        settings.tone = FLOW_COLORS.some(([, h]) => h === hex) ? hex : hex;
      }
      figma.clientStorage.setAsync('settings', settings).catch(() => {});
      if (msg.applyToSelection) await restyleSelected(colorChanged);
      break;
    }
    case 'toggle-auto': await setAutoConnect(!autoConnect); break;
    case 'set-auto': await setAutoConnect(!!msg.on); break;
    case 'cancel-arm': armedFrom = null; break;
    case 'apply-preset': {
      const p = presets.find(x => x.id === msg.id);
      if (p) {
        const hex = String(p.color || '').toUpperCase();
        const patch = { color: p.color, tone: hex, dashed: !!p.dashed, path: p.path, startCap: p.startCap, endCap: p.endCap, width: p.width, radius: p.radius, routing: p.routing || 'direct', layerOrder: p.layerOrder || 'behind' };
        settings = Object.assign({}, DEFAULTS, settings, patch, { auto: autoConnect, mode: 'chain' });
        figma.clientStorage.setAsync('settings', settings).catch(() => {});
        try { figma.ui.postMessage({ type: 'init', settings, presets }); } catch (e) { /* ignore */ }
        await restyleSelected(true);
      }
      break;
    }
    case 'save-preset': {
      const name = String(msg.name || '').trim().slice(0, 24);
      if (name) {
        const item = {
          id: 'custom-' + Date.now(),
          name,
          color: settings.color,
          dashed: !!settings.dashed,
          path: settings.path,
          startCap: settings.startCap,
          endCap: settings.endCap,
          width: settings.width,
          radius: settings.radius,
          routing: settings.routing || 'direct',
          layerOrder: settings.layerOrder || 'behind',
          builtIn: false
        };
        presets = presets.concat([item]);
        figma.clientStorage.setAsync('presets_v2', presets).catch(() => {});
      }
      break;
    }
    case 'delete-preset': {
      presets = presets.filter(x => x.id !== msg.id || x.builtIn);
      figma.clientStorage.setAsync('presets_v2', presets).catch(() => {});
      break;
    }
    case 'nudge-side': await nudgeSide(msg.which, msg.side); break;
    case 'retarget': await setRetarget(!!msg.on); break;
    case 'arm': armFromSelection(); break;
    case 'connect': await connectSelected(); break;
    case 'label': {
      const cons = await selectedConnectors();
      if (cons.length === 1 && labelSession.isActive(cons[0].id)) {
        await labelSession.commit(msg.text || '');
      } else if (cons.length) {
        await setLabel(msg.text || '');
      }
      break;
    }
    case 'reverse': await reverseSelected(); break;
    case 'close': await removeTip(); break;
    case 'delete': await deleteSelected(); break;
    case 'select-all': await selectAllConnectors(); break;
    case 'refresh': {
      const n = await refreshAll(true);
      ffNotify('Freeflow: refreshed ' + n + ' connector' + (n === 1 ? '' : 's'));
      break;
    }
    case 'resize': figma.ui.resize(msg.width || 288, Math.max(40, Math.min(800, msg.height | 0))); return;
  }
  postState();
}

// ---------- Link from selection ----------
// Reliable way to connect a sub-part (a button inside a component or screen) to another frame:
// select the part, press Link (or run the menu command), then click the target. Shift isn't needed,
// so Figma's selection-depth rules for Shift-click can't get in the way.
function armFromSelection() {
  const sel = figma.currentPage.selection.filter(n => alive(n) && !isOurs(n) && box(n));
  if (sel.length !== 1) { armedFrom = null; ffNotify('Freeflow: select the one part to link from first'); return; }
  armedFrom = sel[0].id;
  ffNotify('Freeflow: now click the target for ' + sel[0].name);
}

// ---------- Shift-click on/off ----------
async function setAutoConnect(on) {
  autoConnect = !!on;
  settings.auto = autoConnect;
  try { await figma.clientStorage.setAsync('autoConnect', autoConnect); } catch (e) { /* ignore */ }
  ffNotify(autoConnect ? 'Freeflow: Shift-click connect ON' : 'Freeflow: Shift-click connect OFF — Shift-click selects normally');
}

// ---------- boot ----------
async function init() {
  if (figma.command === 'refresh') {
    const n = await refreshAll(true);
    figma.closePlugin('Freeflow: refreshed ' + n + ' connector' + (n === 1 ? '' : 's'));
    return;
  }

  figma.showUI(__html__, { width: 288, height: 480, themeColors: true });
  try {
    const saved = await figma.clientStorage.getAsync('settings');
    if (saved) settings = Object.assign({}, DEFAULTS, saved);
  } catch (e) { /* ignore */ }
  try {
    const savedV2 = await figma.clientStorage.getAsync('presets_v2');
    if (Array.isArray(savedV2) && savedV2.length) {
      // Always keep latest built-in definitions while preserving user custom presets
      const custom = savedV2.filter(p => p && !p.builtIn);
      presets = DEFAULT_PRESETS.concat(custom);
    } else {
      const legacy = await figma.clientStorage.getAsync('presets_v1');
      const custom = Array.isArray(legacy) ? legacy.filter(p => p && !p.builtIn) : [];
      presets = DEFAULT_PRESETS.concat(custom);
      figma.clientStorage.setAsync('presets_v2', presets).catch(() => {});
    }
  } catch (e) { /* ignore */ }
  // Preserve user's last style & presets instead of resetting every session
  settings.labelStyle = settings.labelStyle || 'chip';
  try { const a = await figma.clientStorage.getAsync('autoConnect'); if (typeof a === 'boolean') autoConnect = a; } catch (e) { /* ignore */ }
  // The "Toggle Shift-click connect" menu command flips it (bind a key to it in macOS
  // System Settings → Keyboard → App Shortcuts, e.g. ⌥`). The panel then opens as usual.
  if (figma.command === 'toggle') await setAutoConnect(!autoConnect);
  if (figma.command === 'link') armFromSelection();
  settings.auto = autoConnect;
  settings.mode = 'chain';

  // Adds an "Open Freeflow" button to the Tools section of the right panel for this file.
  try { figma.root.setRelaunchData({ open: 'Draw flow connectors by Shift-clicking objects' }); } catch (e) { /* ignore */ }

  scanPage();
  watch(figma.currentPage);
  order = figma.currentPage.selection.filter(n => !isOurs(n) && box(n)).map(n => n.id);
  lastPicked = order.length ? order[order.length - 1] : null;

  figma.ui.onmessage = msg => { handleMessage(msg).catch(err => { console.error(err); ffNotify('Freeflow error: ' + err.message, { error: true }); }); };
  figma.on('selectionchange', queueSelection);
  figma.on('close', () => { tipNodes.forEach(n => { try { if (!n.removed) n.remove(); } catch (e) { /* ignore */ } }); tipIds = new Set(); sweepTips(); });
  figma.on('currentpagechange', () => {
    order = [];
    lastPicked = null;
    scanPage();
    watch(figma.currentPage);
    refreshChanged().then(postState);
  });

  figma.ui.postMessage({ type: 'init', settings, presets });
  await refreshAll(false);   // catch up on anything moved while the plugin was closed
  postState();
}

// === MODULE: src/08-api.js ===
// ============================================================================
// Agent API: FreeflowAPI — the same lines, labels and ◆ diamonds as the panel, for scripts and
// AI agents running through the Figma Plugin API (e.g. Claude via `use_figma`).
// const FF = <engine source>(true);  await FF.connect(a, b, { color: 'green', label: 'Yes' })
// Every call checks its options and throws a message that names the allowed values.
// ============================================================================
const FF_API_VERSION = '2';
const FF_TONES = { orange: '#FF9500', green: '#34C759', red: '#FF3B30', blue: '#4657A4', grey: '#9EA3AB', gray: '#9EA3AB' };
const FF_SIDE_VALUES = ['auto', 'top', 'right', 'bottom', 'left'];
const FF_CAP_VALUES = ['NONE', 'ROUND', 'ARROW_LINES', 'ARROW_EQUILATERAL', 'CIRCLE_FILLED', 'DIAMOND_FILLED'];

// One table drives validation, describe() and the docs.
const FF_OPTIONS = {
  preset: { type: 'preset', doc: 'Panel preset by name or id: Primary · Branch · Subtle · Success · Error (or a saved one). Other options override it.' },
  color: { type: 'color', doc: 'orange · green · red · blue · grey, or #RRGGBB. Sets the line and its label tint.' },
  dashed: { type: 'boolean', doc: 'Dashed line.' },
  path: { enum: ['elbow', 'curved', 'straight'], doc: 'Line shape.' },
  startSide: { enum: FF_SIDE_VALUES, doc: 'Side of the start object the line leaves from. auto = shortest.' },
  endSide: { enum: FF_SIDE_VALUES, doc: 'Side of the end object the line arrives at. auto = shortest.' },
  startCap: { enum: FF_CAP_VALUES, doc: 'Start point shape.' },
  endCap: { enum: FF_CAP_VALUES, doc: 'End point shape.' },
  width: { type: 'number', min: 0.5, max: 20, doc: 'Stroke width in px.' },
  radius: { type: 'number', min: 0, max: 200, doc: 'Elbow corner radius in px.' },
  routing: { enum: ['direct', 'avoid'], doc: 'direct = shortest; avoid = detour around screens in between.' },
  layerOrder: { enum: ['behind', 'front'], doc: 'Layer the line under or above the screens.' },
  label: { type: 'string', doc: 'Label text. "" removes the label (a path out of a ◆ falls back to its Yes/No/Else name).' },
  labelStyle: { enum: ['chip', 'block'], doc: 'chip = Label (short tag); block = Condition (IF card).' },
  labelPos: { enum: ['left', 'center', 'right', 'top', 'bottom'], doc: 'Label position relative to its point on the line.' },
  from: { type: 'node', doc: 'New start object (node or id).' },
  to: { type: 'node', doc: 'New end object (node or id).' },
  node: { type: 'node', doc: 'Only items attached to this object (node or id).' },
  kind: { enum: ['line', 'diamond'], doc: 'Only lines or only ◆ diamonds.' },
};
const FF_LINE_OPTS = ['preset', 'color', 'dashed', 'path', 'startSide', 'endSide', 'startCap', 'endCap', 'width', 'radius', 'routing', 'layerOrder', 'label', 'labelStyle', 'labelPos'];
const FF_STYLE_FIELDS = ['dashed', 'path', 'startSide', 'endSide', 'startCap', 'endCap', 'width', 'radius', 'routing', 'layerOrder', 'labelStyle', 'labelPos'];

function ffPreset(v) {
  const key = String(v).trim().toLowerCase();
  return presets.find(p => String(p.id).toLowerCase() === key || String(p.name).toLowerCase() === key) || null;
}
function ffHex(color) { return FF_TONES[String(color).toLowerCase()] || String(color).toUpperCase(); }
function ffIsNodeRef(v) { return typeof v === 'string' ? v.length > 0 : !!v && typeof v === 'object' && typeof v.id === 'string'; }

// Throws on an unknown option or a bad value; returns the options as a plain object.
function ffCheck(method, opts, allowed) {
  if (opts === undefined || opts === null) return {};
  if (typeof opts !== 'object' || Array.isArray(opts)) throw new Error('Freeflow.' + method + ': options must be an object, e.g. { color: "green" }');
  for (const k of Object.keys(opts)) {
    const v = opts[k];
    if (allowed.indexOf(k) === -1) throw new Error('Freeflow.' + method + ': unknown option "' + k + '". Allowed: ' + allowed.join(', '));
    if (v === undefined) continue;
    const spec = FF_OPTIONS[k], bad = why => new Error('Freeflow.' + method + ': "' + k + '" ' + why + ', got ' + JSON.stringify(v));
    if (k === 'labelStyle' && (v === 'branch' || v === 'diamond')) throw new Error('Freeflow.' + method + ': Branch is not a label style. Use FF.diamond(line, question) to add a ◆.');
    if (spec.enum && spec.enum.indexOf(v) === -1) throw bad('must be one of ' + spec.enum.join(' · '));
    if (spec.type === 'boolean' && typeof v !== 'boolean') throw bad('must be true or false');
    if (spec.type === 'string' && typeof v !== 'string') throw bad('must be a string');
    if (spec.type === 'number' && (typeof v !== 'number' || !isFinite(v) || v < spec.min || v > spec.max)) throw bad('must be a number from ' + spec.min + ' to ' + spec.max);
    if (spec.type === 'color' && !(typeof v === 'string' && (FF_TONES[v.toLowerCase()] || /^#[0-9a-f]{6}$/i.test(v)))) throw bad('must be orange · green · red · blue · grey or #RRGGBB');
    if (spec.type === 'preset' && !(typeof v === 'string' && ffPreset(v))) throw bad('must be one of ' + presets.map(p => p.name).join(' · '));
    if (spec.type === 'node' && !ffIsNodeRef(v)) throw bad('must be a node or a node id');
  }
  return opts;
}

// Panel style for a line: base style, then the preset, then explicit options.
function ffStyle(base, o) {
  const st = Object.assign({}, DEFAULTS, base);
  if (o.preset) {
    const p = ffPreset(o.preset), hex = String(p.color || '').toUpperCase();
    Object.assign(st, { color: p.color, tone: hex, dashed: !!p.dashed, path: p.path, startCap: p.startCap, endCap: p.endCap, width: p.width, radius: p.radius, routing: p.routing || 'direct', layerOrder: p.layerOrder || 'behind' });
  }
  FF_STYLE_FIELDS.forEach(k => { if (o[k] !== undefined) st[k] = o[k]; });
  if (o.color) { const hex = ffHex(o.color); st.tone = hex; st.color = hex; }
  return st;
}

async function ffNode(method, x, what) {
  const n = typeof x === 'string' ? await figma.getNodeByIdAsync(x) : x;
  if (!alive(n)) throw new Error('Freeflow.' + method + ': ' + what + ' not found (' + (typeof x === 'string' ? x : 'node') + ')');
  return n;
}
async function ffLine(method, x) {
  const c = await ffNode(method, x, 'line');
  const d = readData(c);
  if (!d || !connectorIds.has(c.id)) throw new Error('Freeflow.' + method + ': "' + c.name + '" is not a Freeflow line' + (isDiamond(c) ? ' (it is a ◆ diamond)' : ''));
  return { c, d };
}
async function ffDiamondNode(method, x) {
  const dia = await ffNode(method, x, 'diamond');
  if (!isDiamond(dia)) throw new Error('Freeflow.' + method + ': "' + dia.name + '" is not a ◆ diamond' + (connectorIds.has(dia.id) ? '. To add a ◆ on this line, use FF.diamond(line, question).' : ''));
  return dia;
}
function ffDiamondInfo(dia) { try { return JSON.parse(gpd(dia, DIAMOND_KEY)) || {}; } catch (e) { return {}; } }

async function ffLineInfo(c) {
  const d = readData(c);
  const a = await figma.getNodeByIdAsync(d.from), b = await figma.getNodeByIdAsync(d.to);
  const st = Object.assign({}, DEFAULTS, d.style);
  let label = String(d.label || '');
  if (d.labelId) { const lab = await figma.getNodeByIdAsync(d.labelId); const t = alive(lab) ? labelTextNode(lab) : null; if (t) label = t.characters; }
  if (label === PLACEHOLDER) label = '';
  return {
    kind: 'line', id: c.id, name: c.name,
    from: d.from, to: d.to, fromName: alive(a) ? a.name : null, toName: alive(b) ? b.name : null,
    fromDiamond: isDiamond(a), toDiamond: isDiamond(b),
    label, labelStyle: st.labelStyle === 'block' ? 'block' : 'chip',
    style: { color: st.color, dashed: !!st.dashed, path: st.path, startSide: st.startSide, endSide: st.endSide, startCap: st.startCap, endCap: st.endCap, width: st.width, radius: st.radius, routing: st.routing, layerOrder: st.layerOrder, labelPos: st.labelPos },
    adjusted: !!(d.bendOffset || d.startOffset || d.endOffset || d.shift || d.verticalOffset),
    hidden: !!d.orphanSince,
  };
}
async function ffDiamondInfoOut(dia) {
  const info = ffDiamondInfo(dia);
  const blk = info.block ? await figma.getNodeByIdAsync(info.block) : null;
  const t = alive(blk) ? labelTextNode(blk.type === 'GROUP' ? blk.children[0] : blk) : null;
  const incoming = [], outgoing = [];
  for (const id of connectorsAt(dia.id)) {
    const o = await figma.getNodeByIdAsync(id); const od = alive(o) ? readData(o) : null;
    if (od && od.to === dia.id) incoming.push(id);
    if (od && od.from === dia.id) outgoing.push(id);
  }
  const q = t ? t.characters : String(info.text || '');
  return { kind: 'diamond', id: dia.id, name: dia.name, question: q === PLACEHOLDER ? '' : q, color: info.tone || null, conditionId: alive(blk) ? blk.id : null, incoming, outgoing, freeOutputs: DIAMOND_OUTS.length - outgoing.length };
}

async function ffSetQuestion(dia, question) {
  const info = ffDiamondInfo(dia);
  const blk = info.block ? await figma.getNodeByIdAsync(info.block) : null;
  if (!alive(blk)) return;
  const inner = blk.type === 'GROUP' ? blk.children[0] : blk;
  const t = labelTextNode(inner);
  if (!t) return;
  await figma.loadFontAsync(t.fontName);
  t.characters = question || PLACEHOLDER;
  sizeBlockText(inner, t);
  blk.name = formatLabelLayerName('diamond', t.characters);
  info.text = question; spd(dia, DIAMOND_KEY, JSON.stringify(info)); lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);
}

// Applies checked line options to `c` (label rules match the canvas toolbar) and redraws it.
async function ffRestyle(c, d, o) {
  const prev = Object.assign({}, DEFAULTS, d.style);
  const next = ffStyle(d.style, o);
  if (prev.startSide !== next.startSide || prev.endSide !== next.endSide || prev.path !== next.path) clearRouteAdjustments(d);
  if (o.labelPos !== undefined && o.labelPos !== prev.labelPos) { d.realign = true; d.keepLabel = true; }
  const fromBranch = diamondIds.has(d.from);
  if (o.label !== undefined) {
    const text = o.label.trim();
    if (!text && fromBranch) d.label = d.branchDefaultLabel || 'Yes';
    else d.label = text;
    delete d.labelSynced; delete d.isPlaceholder;
    if (!text) { delete d.userMovedLabel; delete d.labelT; }
    // Yes / No / Else … on a branch path carry their own color, like the toolbar quick-fill.
    const bp = fromBranch ? findBranchLabelPreset(d.label) : null;
    if (bp) {
      d.branchDefaultLabel = bp.text;
      if (o.color === undefined && o.preset === undefined) { next.color = bp.color; next.tone = bp.color; }
      if (o.dashed === undefined && o.preset === undefined) next.dashed = bp.dashed;
    }
  }
  d.style = styleOf(next);
  writeData(c, d);
  await draw(c);
  return c;
}

const FreeflowAPI = {
  version: FF_API_VERSION,
  colors: FF_TONES,

  // The full contract: methods, options with allowed values, presets, branch label colors.
  describe() {
    const options = {};
    Object.keys(FF_OPTIONS).forEach(k => { const s = FF_OPTIONS[k]; options[k] = Object.assign({ default: DEFAULTS[k] }, s); });
    return {
      version: FF_API_VERSION,
      concepts: { line: 'A connector between two objects.', chip: 'Label: a short tag on a line (labelStyle "chip").', block: 'Condition: an IF card on a line (labelStyle "block").', diamond: 'Branch in the panel: a ◆ with a question; one line in, up to 3 paths out (right · bottom · top).' },
      methods: {
        connect: 'connect(from, to, opts?) → line. Same pair again restyles the existing line.',
        flow: 'flow([a, b, c, …], opts?) → lines a→b→c…',
        fan: 'fan(from, [b, c, …], opts?) → lines from→b, from→c …',
        diamond: 'diamond(line, question, { color }?) → { dia, blk, text, lines }. The panel\'s Branch: turns a line into in-line + ◆ + out-line. On a path out of a ◆ it chains a second ◆ (for more than 3 outcomes).',
        branch: 'branch(diamond, line) → line. Makes an existing line a path out of the ◆.',
        style: 'style(lineOrDiamond, opts) → node. Lines take every line option; a ◆ takes { color, label } (label = the question).',
        reconnect: 'reconnect(line, { from?, to? }) → line. Moves an end to another object.',
        reverse: 'reverse(line) → line. Swaps start and end.',
        remove: 'remove(lineOrLines) → number of lines removed.',
        get: 'get(lineOrDiamond) → info object.',
        list: 'list({ node?, kind? }?) → info objects on the current page.',
        refresh: 'refresh() → redraws every line on the current page.',
        describe: 'describe() → this contract.',
      },
      lineOptions: FF_LINE_OPTS,
      options,
      presets: presets.map(p => ({ id: p.id, name: p.name, color: p.color, dashed: !!p.dashed })),
      branchLabels: BRANCH_LABEL_PRESETS.map(p => Object.assign({}, p)),
    };
  },

  async connect(from, to, opts) {
    const o = ffCheck('connect', opts, FF_LINE_OPTS);
    scanPage();
    const a = await ffNode('connect', from, 'start object'), b = await ffNode('connect', to, 'end object');
    if (a.id === b.id) throw new Error('Freeflow.connect: start and end are the same object');
    if (isOurs(a) && !isDiamond(a) || isOurs(b) && !isDiamond(b)) throw new Error('Freeflow.connect: lines connect objects, not Freeflow lines or labels');
    const existing = await findExisting(a.id, b.id);
    if (existing) return ffRestyle(existing, readData(existing), o);
    if (isDiamond(a) && (await diamondOuts(a)).length >= DIAMOND_OUTS.length) throw new Error('Freeflow.connect: this ◆ already uses all 3 paths out (right · bottom · top). For more outcomes, chain another ◆ on one of its paths: FF.diamond(path, question)');
    const keep = settings;
    settings = ffStyle(Object.assign({ labelStyle: 'chip', tone: DEFAULTS.tone }), o);
    pendingLabel = o.label ? o.label : '';
    let c;
    try { c = await connect(a, b); } finally { settings = keep; pendingLabel = ''; }
    // A named path out of a ◆ takes that name's color (No = red, dashed …), like the toolbar.
    if (c && isDiamond(a) && o.label !== undefined) await ffRestyle(c, readData(c), o);
    return c;
  },

  async flow(nodes, opts) {
    if (!Array.isArray(nodes) || nodes.length < 2) throw new Error('Freeflow.flow: pass an array of at least 2 objects');
    ffCheck('flow', opts, FF_LINE_OPTS);
    const out = [];
    for (let i = 0; i < nodes.length - 1; i++) out.push(await this.connect(nodes[i], nodes[i + 1], opts));
    return out;
  },

  async fan(from, targets, opts) {
    if (!Array.isArray(targets) || !targets.length) throw new Error('Freeflow.fan: pass an array of target objects');
    ffCheck('fan', opts, FF_LINE_OPTS);
    const out = [];
    for (const t of targets) out.push(await this.connect(from, t, opts));
    return out;
  },

  // The panel's Branch: a ◆ with a question on this line.
  async diamond(line, question, opts) {
    const o = ffCheck('diamond', opts, ['color']);
    if (question !== undefined && question !== null && typeof question !== 'string') throw new Error('Freeflow.diamond: question must be a string');
    scanPage();
    const { c, d } = await ffLine('diamond', line);
    if (isDiamond(await figma.getNodeByIdAsync(d.to))) throw new Error('Freeflow.diamond: this line goes into a ◆; add the new ◆ on a path out of it instead');
    const r = await makeDiamond(c, null, question === undefined || question === null ? undefined : question);
    if (!r) throw new Error('Freeflow.diamond: both ends of the line must exist');
    if (o.color) await setDiamondTone(r.dia, ffHex(o.color));
    const info = await ffDiamondInfoOut(r.dia);
    return { dia: r.dia, blk: r.blk, text: r.text, lines: info.incoming.concat(info.outgoing) };
  },

  // Makes an existing line a path out of the ◆.
  async branch(diamond, line) {
    scanPage();
    const dia = await ffDiamondNode('branch', diamond);
    const { c, d } = await ffLine('branch', line);
    if (d.from === dia.id) return c;
    if (d.to === dia.id) throw new Error('Freeflow.branch: this line is the way into the ◆; pass a line that should leave it');
    if ((await diamondOuts(dia)).length >= DIAMOND_OUTS.length) throw new Error('Freeflow.branch: this ◆ already uses all 3 paths out. For more outcomes, chain another ◆ on one of its paths: FF.diamond(path, question)');
    await linkToDiamond(dia, c);
    return c;
  },

  async style(target, opts) {
    scanPage();
    const n = await ffNode('style', target, 'line or diamond');
    if (isDiamond(n)) {
      const o = ffCheck('style', opts, ['color', 'label']);
      if (o.color) await setDiamondTone(n, ffHex(o.color));
      if (o.label !== undefined) await ffSetQuestion(n, o.label.trim());
      return n;
    }
    const o = ffCheck('style', opts, FF_LINE_OPTS);
    const { c, d } = await ffLine('style', n);
    return ffRestyle(c, d, o);
  },

  async reconnect(line, ends) {
    const o = ffCheck('reconnect', ends, ['from', 'to']);
    if (!o.from && !o.to) throw new Error('Freeflow.reconnect: pass { from } and/or { to }');
    scanPage();
    const { c, d } = await ffLine('reconnect', line);
    const a = o.from ? await ffNode('reconnect', o.from, 'start object') : await figma.getNodeByIdAsync(d.from);
    const b = o.to ? await ffNode('reconnect', o.to, 'end object') : await figma.getNodeByIdAsync(d.to);
    if (alive(a) && alive(b) && a.id === b.id) throw new Error('Freeflow.reconnect: start and end would be the same object');
    if (o.from && isDiamond(a)) {   // a new start at a ◆ = a path out of it
      if (o.to) { d.to = b.id; delete d.fb; writeData(c, d); }
      return this.branch(a, c);
    }
    if (o.from) { d.from = a.id; delete d.fa; }
    if (o.to) {
      d.to = b.id; delete d.fb;
      if (isDiamond(b)) d.style = Object.assign({}, DEFAULTS, d.style, { path: 'elbow', endSide: 'left', endCap: 'NONE' });   // into the ◆'s left point
    }
    clearRouteAdjustments(d);
    if (alive(a) && alive(b)) {
      c.name = formatConnectorName(a, b);
      keepConnectorHome(c, a, b);
    }
    writeData(c, d);
    await draw(c);
    return c;
  },

  async reverse(line) {
    scanPage();
    const { c, d } = await ffLine('reverse', line);
    const t = d.from; d.from = d.to; d.to = t;
    const fa = d.fa; d.fa = d.fb; d.fb = fa;
    clearRouteAdjustments(d);
    const a = await figma.getNodeByIdAsync(d.from), b = await figma.getNodeByIdAsync(d.to);
    if (alive(a) && alive(b)) c.name = formatConnectorName(a, b);
    writeData(c, d);
    await draw(c);
    return c;
  },

  async remove(lines) {
    scanPage();
    const list = Array.isArray(lines) ? lines : [lines];
    const found = [];
    for (const x of list) found.push((await ffLine('remove', x)).c);   // check all first: nothing is removed on a bad id
    found.forEach(c => removeConnector(c));
    return found.length;
  },

  async get(target) {
    scanPage();
    const n = await ffNode('get', target, 'line or diamond');
    if (isDiamond(n)) return ffDiamondInfoOut(n);
    return ffLineInfo((await ffLine('get', n)).c);
  },

  async list(filter) {
    const o = ffCheck('list', filter, ['node', 'kind']);
    scanPage();
    const only = o.node ? (await ffNode('list', o.node, 'object')).id : null;
    const lines = [], touching = new Set();
    for (const id of connectorIds) {
      const c = await figma.getNodeByIdAsync(id); const d = alive(c) ? readData(c) : null;
      if (!d || (only && d.from !== only && d.to !== only)) continue;
      touching.add(id);
      if (o.kind !== 'diamond') lines.push(await ffLineInfo(c));
    }
    const out = lines;
    if (o.kind !== 'line') {
      for (const id of diamondIds) {
        const dia = await figma.getNodeByIdAsync(id);
        if (!alive(dia)) continue;
        const info = await ffDiamondInfoOut(dia);
        if (!only || only === dia.id || info.incoming.concat(info.outgoing).some(lid => touching.has(lid))) out.push(info);
      }
    }
    return out;
  },

  async refresh() { scanPage(); return refreshAll(true); },
};

if (!FREEFLOW_API) init().catch(err => { console.error(err); figma.closePlugin('Freeflow failed to start: ' + err.message); });
return FreeflowAPI;
}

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
