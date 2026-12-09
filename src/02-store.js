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
const pendingManualEdits = new Map();
// Figma batches canvas changes and does not expose a mouse-up event to the plugin.
const MANUAL_EDIT_SETTLE_MS = 850;
let pendingHealIds = new Set();       // connectors whose overlay was moved/deleted and needs instant self-heal
let pendingRenameIds = new Set(); // connectors whose endpoint was renamed (lightweight name-only sync, no redraw)
let pendingAll = false;       // something structural happened (pasted line, undo) → rescan
let pendingDiamonds = new Set();
let orphanIds = new Set();    // lines waiting (hidden) for a lost end to come back
let deletedEndpointConnectors = new Set();
const overlayProjections = new Map(); // overlay ID → last projected geometry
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

function manualEditSnapshot(node) {
  return JSON.stringify([node.absoluteTransform, node.width, node.height, node.vectorNetwork]);
}

const ConnectorRepository = {
  noteManualEdit(node, now = Date.now()) {
    const snapshot = manualEditSnapshot(node);
    if (pendingManualEdits.get(node.id)?.snapshot === snapshot) return;
    pendingManualEdits.set(node.id, { node, snapshot, readyAt: now + MANUAL_EDIT_SETTLE_MS });
  },
  isManualEditPending(id) {
    return pendingManualEdits.has(id);
  },
  takeSettledManualEdits(now = Date.now()) {
    const ids = [];
    for (const [id, edit] of pendingManualEdits) {
      if (!alive(edit.node)) { pendingManualEdits.delete(id); continue; }
      if (now < edit.readyAt) continue;
      const snapshot = manualEditSnapshot(edit.node);
      if (snapshot !== edit.snapshot) {
        edit.snapshot = snapshot;
        edit.readyAt = now + MANUAL_EDIT_SETTLE_MS;
        continue;
      }
      pendingManualEdits.delete(id);
      ids.push(id);
    }
    return ids;
  },
  nextManualEditDelay(now = Date.now()) {
    let next = Infinity;
    for (const { readyAt } of pendingManualEdits.values()) next = Math.min(next, readyAt - now);
    return Math.max(0, next);
  },
  clearPendingManualEdits() {
    pendingManualEdits.clear();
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
    pendingManualEdits.delete(connectorId);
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

