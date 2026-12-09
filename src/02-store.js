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
  let cur = null, legacy = '';
  try { cur = n.getSharedPluginData(NS, k); } catch (e) { /* ignore */ }
  try { legacy = n.getPluginData(k); } catch (e) { /* ignore */ }
  if (cur === v && !legacy) return;   // unchanged — don't write (each write counts as a page change)
  n.setSharedPluginData(NS, k, v);
  if (legacy) { try { n.setPluginData(k, ''); } catch (e) { /* ignore */ } }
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
let endIndex = new Map();     // object id (an end, or a frame/section around an end) → connector ids
let byEnd = new Map();        // end object id → connector ids (direct ends only)
let indexedEnds = {};         // connector id → 'from|to' when it was indexed
let indexBuilt = false, indexDirty = true;
let pendingIds = new Set();   // connectors to re-check on the next refresh
let pendingAll = false;       // something structural happened (pasted line, undo) → rescan
let pendingDiamonds = new Set();
let orphanIds = new Set();    // lines waiting (hidden) for a lost end to come back
const GEOM_PROPS = new Set(['x', 'y', 'width', 'height', 'relativeTransform', 'rotation', 'parent', 'visible']);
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
  try { const raw = gpd(n, KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
function writeData(n, d) {
  spd(n, KEY, JSON.stringify(d));
  if (d && d.pts) linePts.set(n.id, d.pts);
  const k = d.from + '|' + d.to;
  if (indexedEnds[n.id] !== k) {   // new line, or an end changed → index the ends right away, frames around them on the next refresh
    indexedEnds[n.id] = k; indexDirty = true;
    [d.from, d.to].forEach(e => { [endIndex, byEnd].forEach(m => { let st = m.get(e); if (!st) m.set(e, st = new Set()); st.add(n.id); }); });
  }
}
function connectorsAt(id) { return indexBuilt ? Array.from(byEnd.get(id) || []) : Array.from(connectorIds); }
async function rebuildIndex() {
  indexDirty = false;
  const ei = new Map(), be = new Map(), ie = {};
  const add = (m, k, cid) => { let st = m.get(k); if (!st) m.set(k, st = new Set()); st.add(cid); };
  for (const cid of Array.from(connectorIds)) {
    const v = await figma.getNodeByIdAsync(cid); const d = alive(v) ? readData(v) : null;
    if (!d) continue;
    ie[cid] = d.from + '|' + d.to;
    for (const e of [d.from, d.to]) {
      add(be, e, cid); add(ei, e, cid);
      const n = await figma.getNodeByIdAsync(e);
      if (alive(n)) for (const p of ancestors(n)) add(ei, p.id, cid);
    }
  }
  endIndex = ei; byEnd = be; indexedEnds = ie; indexBuilt = true;
}
function isConnector(n) { try { return alive(n) && gpd(n, KEY) !== ''; } catch (e) { return false; } }
function isLabel(n) { try { return alive(n) && gpd(n, LABEL_KEY) !== ''; } catch (e) { return false; } }
function isOverlay(n) { try { return alive(n) && gpd(n, OVERLAY_KEY) !== ''; } catch (e) { return false; } }
function isTip(n) { try { return alive(n) && gpd(n, TIP_KEY) !== ''; } catch (e) { return false; } }
function isDiamond(n) { try { return alive(n) && gpd(n, DIAMOND_KEY) !== ''; } catch (e) { return false; } }
function isDiamondBlock(n) { try { return alive(n) && gpd(n, BLOCK_FOR_KEY) !== ''; } catch (e) { return false; } }
// Diamonds are normal connectable objects; their block statements are not.
function isOurs(n) { return isConnector(n) || isLabel(n) || isOverlay(n) || isTip(n) || isDiamondBlock(n) || isLabelPart(n); }
function isLabelPart(n) { let p = n && n.parent; while (p && p.type !== 'PAGE') { if (isLabel(p) || isTip(p) || isDiamondBlock(p)) return true; p = p.parent; } return false; }
// The editable text in a label (chip: its only text; block: the question, not the IF tag).
function labelTextNode(lab) {
  if (!lab || !lab.findOne) return lab && lab.type === 'TEXT' ? lab : null;
  return lab.findOne(n => n.type === 'TEXT' && n.name === 'Label text') || lab.findOne(n => n.type === 'TEXT');
}
function box(n) {
  const b = n && n.absoluteBoundingBox;
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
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

