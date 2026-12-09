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
  for (const k of ['startOverlayId', 'endOverlayId']) {
    const ov = d[k] ? await figma.getNodeByIdAsync(d[k]) : null;
    if (alive(ov)) ov.visible = !hidden;
  }
}
// An end of line `v` is gone: reattach it, or wait hidden for a replacement, then give up.
async function handleMissing(v, d, a, b) {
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
  linePts.delete(v.id);
  d = d || readData(v);
  if (batchData) batchData.delete(v.id);
  connChildren.delete(v.id);
  lastSelfDraw.set(v.id, Date.now());
  if (d && d.labelId) {
    figma.getNodeByIdAsync(d.labelId).then(l => { if (alive(l)) l.remove(); labelIds.delete(d.labelId); });
  }
  if (d && d.leaderId) {
    leaderIds.delete(d.leaderId);
    figma.getNodeByIdAsync(d.leaderId).then(ld => { if (alive(ld)) ld.remove(); });
  }
  if (d) {
    for (const k of ['startOverlayId', 'endOverlayId']) {
      if (d[k]) {
        lastSelfDraw.set(d[k], Date.now());
        overlayIds.delete(d[k]);
        overlayToConn.delete(d[k]);
        figma.getNodeByIdAsync(d[k]).then(ov => { if (alive(ov)) ov.remove(); });
      }
    }
  }
  connectorIds.delete(v.id); orphanIds.delete(v.id);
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
    delete d.bendOffset;
    delete d.endOffset;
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
      delete d.bendOffset;
      delete d.endOffset;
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
    delete d.bendOffset;
    delete d.endOffset;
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
    if (d) connChildren.set(n.id, { labelId: d.labelId || null, leaderId: d.leaderId || null, startOverlayId: d.startOverlayId || null, endOverlayId: d.endOverlayId || null });
  });
  overlayToConn.clear();
  try {
    const ovs = tagged(page, OVERLAY_KEY);
    overlayIds = new Set(ovs.map(n => n.id));
    ovs.forEach(n => { const owner = gpd(n, OVERLAY_KEY); if (owner) overlayToConn.set(n.id, owner); });
  } catch (e) { overlayIds = new Set(); }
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
    const healIds = Array.from(pendingHealIds);
    pendingHealIds = new Set();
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
        if (isManual && v.type === 'VECTOR' && Array.isArray(d.mainPts) && d.mainPts.length >= 3 && Array.isArray(d.mainBox)) {
          const off = parentOffset(v.parent);
          const curBox = { x: off.x + v.x, y: off.y + v.y, w: v.width, h: v.height };
          const expBox = { x: d.mainBox[0], y: d.mainBox[1], w: d.mainBox[2], h: d.mainBox[3] };
          const boxUnchanged = Math.abs(curBox.x - expBox.x) <= 1 && Math.abs(curBox.y - expBox.y) <= 1 &&
            Math.abs(curBox.w - expBox.w) <= 1 && Math.abs(curBox.h - expBox.h) <= 1;
          const vn = v.vectorNetwork;
          const curVerts = (vn && Array.isArray(vn.vertices))
            ? vn.vertices.map(vt => ({ x: curBox.x + vt.x, y: curBox.y + vt.y }))
            : [];
          if (d.mainPts.length === 3) {
            const nextEndOff = extractLShapeEndOffset(curVerts, d.mainPts, d.sb, d.endOffset, curBox, expBox);
            if (nextEndOff !== null) {
              d.endOffset = nextEndOff;
              writeData(v, d);
              await draw(v);
              continue;
            }
          } else {
            const curSegs = (vn && Array.isArray(vn.segments) && Array.isArray(vn.vertices))
              ? vn.segments.map(sg => {
                  const va = vn.vertices[sg.start], vb = vn.vertices[sg.end];
                  return [
                    { x: curBox.x + va.x, y: curBox.y + va.y },
                    { x: curBox.x + vb.x, y: curBox.y + vb.y }
                  ];
                })
              : [];
            const nextOff = extractBendOffsetFromEdit(curSegs, d.mainPts, d.bendOffset, curBox, expBox, curVerts);
            if (nextOff) {
              d.bendOffset = nextOff;
              writeData(v, d);
              await draw(v);
              continue;
            }
          }
          // Skip redundant redraw if bounding box didn't drift
          if (boxUnchanged && healIds.indexOf(id) === -1) {
            const vertsDrifted = curVerts.some(p =>
              !d.mainPts.some(q => Math.abs(q.x - p.x) <= 1.5 && Math.abs(q.y - p.y) <= 1.5)
            );
            if (!vertsDrifted) continue;
          }
        }
        // Snap back accidental move / heal moved or deleted overlay so line never disconnects
        await draw(v);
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
        if (!dias.has(d.from) && !dias.has(d.to)) await handleMissing(v, d, a, b);
        continue;
      }
      if (d.orphanSince) { await draw(v); continue; }   // its end came back (e.g. undo)
      if (!d.fa || !d.fb) { d.fa = fingerprint(a); d.fb = fingerprint(b); writeData(v, d); }
      const offV = parentOffset(v.parent);
      const boxDrifted = Array.isArray(d.mainBox) && (
        Math.abs((offV.x + v.x) - d.mainBox[0]) > 2 ||
        Math.abs((offV.y + v.y) - d.mainBox[1]) > 2 ||
        Math.abs(v.width - d.mainBox[2]) > 2 ||
        Math.abs(v.height - d.mainBox[3]) > 2
      );
      if (sigOf(box(a), box(b)) !== d.sig || d.ver !== RENDER_VERSION || boxDrifted) {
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
      const offV = parentOffset(v.parent);
      const boxDrifted = Array.isArray(d.mainBox) && (
        Math.abs((offV.x + v.x) - d.mainBox[0]) > 2 ||
        Math.abs((offV.y + v.y) - d.mainBox[1]) > 2 ||
        Math.abs(v.width - d.mainBox[2]) > 2 ||
        Math.abs(v.height - d.mainBox[3]) > 2
      );
      if (sigOf(box(a), box(b)) !== d.sig || d.ver !== RENDER_VERSION || boxDrifted) await draw(v);   // the diamond pass may have drawn it already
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
  const now = Date.now();
  for (const c of e.nodeChanges) {
    if (labelIds.has(c.id) || tipIds.has(c.id) || leaderIds.has(c.id)) continue;
    // Detect designer manual edits / deletes on connector vectors
    if (connectorIds.has(c.id)) {
      if (now - (lastSelfDraw.get(c.id) || 0) < 250) continue;
      if (c.type === 'DELETE') {
        const ch = connChildren.get(c.id);
        connChildren.delete(c.id);
        connectorIds.delete(c.id);
        linePts.delete(c.id);
        if (ch) {
          if (ch.labelId) figma.getNodeByIdAsync(ch.labelId).then(l => { if (alive(l)) l.remove(); labelIds.delete(ch.labelId); }).catch(() => {});
          if (ch.leaderId) { leaderIds.delete(ch.leaderId); figma.getNodeByIdAsync(ch.leaderId).then(ld => { if (alive(ld)) ld.remove(); }).catch(() => {}); }
          for (const oid of [ch.startOverlayId, ch.endOverlayId]) {
            if (!oid) continue;
            lastSelfDraw.set(oid, now);
            overlayIds.delete(oid);
            overlayToConn.delete(oid);
            figma.getNodeByIdAsync(oid).then(ov => { if (alive(ov)) ov.remove(); }).catch(() => {});
          }
        }
        continue;
      }
      if (c.type === 'PROPERTY_CHANGE' && (c.properties || []).some(p => VECTOR_EDIT_PROPS.has(p))) {
        pendingManualEditIds.add(c.id);
        hit = true;
      }
      continue;
    }
    // Detect accidental move/resize/delete of front-layer inner end overlays → self-heal immediately
    if (overlayIds.has(c.id)) {
      if (now - (lastSelfDraw.get(c.id) || 0) < 250) continue;
      const ownerId = overlayToConn.get(c.id);
      if (c.type === 'DELETE') {
        overlayIds.delete(c.id);
        overlayToConn.delete(c.id);
        if (ownerId && connectorIds.has(ownerId)) { pendingHealIds.add(ownerId); hit = true; }
      } else if (c.type === 'PROPERTY_CHANGE' && (c.properties || []).some(p => VECTOR_EDIT_PROPS.has(p))) {
        if (ownerId && connectorIds.has(ownerId)) { pendingHealIds.add(ownerId); hit = true; }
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
      if (cs) { cs.forEach(id => pendingIds.add(id)); hit = true; }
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

// ---------- API (used by Claude through the Figma API) ----------
// const FF = <engine source>(true);  await FF.connect(a, b, { color: 'orange', label: 'Yes' })
const FF_TONES = { orange: '#FF9500', green: '#34C759', red: '#FF3B30', blue: '#4657A4', grey: '#9EA3AB', gray: '#9EA3AB' };
async function apiNode(x) { return typeof x === 'string' ? await figma.getNodeByIdAsync(x) : x; }
function apiSettings(o) {
  o = o || {};
  const st = Object.assign({}, DEFAULTS, { labelStyle: 'chip', tone: DEFAULTS.tone });   // default: yellow/orange chip on the orange line, same as the panel
  ['path', 'startCap', 'endCap', 'width', 'dashed', 'radius', 'gap', 'startSide', 'endSide', 'routing', 'layerOrder', 'labelPos'].forEach(k => { if (o[k] !== undefined) st[k] = o[k]; });
  if (o.labelStyle === 'block') st.labelStyle = 'block';
  if (o.color) { const hex = FF_TONES[String(o.color).toLowerCase()] || String(o.color).toUpperCase(); st.tone = hex; st.color = hex; }
  return st;
}
const FreeflowAPI = {
  colors: FF_TONES,
  defaults: DEFAULTS,
  // Draw (or restyle) a connector from → to. opts: color (orange|green|red|blue|grey|#hex), dashed,
  // path (elbow|curved|straight), startSide/endSide (auto|top|right|bottom|left), label,
  // labelStyle (chip|block), labelPos (left|center|right|top|bottom), startCap/endCap, width, radius.
  async connect(from, to, opts) {
    scanPage();
    const a = await apiNode(from), b = await apiNode(to);
    if (!alive(a) || !alive(b)) throw new Error('Freeflow.connect: node not found');
    const keep = settings; settings = apiSettings(opts);
    pendingLabel = opts && opts.label ? String(opts.label) : '';
    try { return await connect(a, b); } finally { settings = keep; pendingLabel = ''; }
  },
  // Connect a list of nodes in order (A → B → C …) with the same options.
  async flow(nodes, opts) { const out = []; for (let i = 0; i < nodes.length - 1; i++) out.push(await this.connect(nodes[i], nodes[i + 1], opts)); return out; },
  // Turn a connector into a diamond statement with an IF question. Returns { dia, blk, text }.
  async diamond(conn, question, opts) {
    scanPage();
    const c = await apiNode(conn);
    const d = alive(c) ? readData(c) : null;
    if (!d) throw new Error('Freeflow.diamond: not a Freeflow connector');
    if (question) { d.label = String(question); writeData(c, d); }
    const r = await makeDiamond(c, null);
    if (r && r.text && question) { await figma.loadFontAsync(r.text.fontName); r.text.characters = String(question); }
    if (r && r.dia && opts && opts.color) await setDiamondTone(r.dia, FF_TONES[String(opts.color).toLowerCase()] || opts.color);
    return r;
  },
  // Make an existing connector a branch out of a diamond (right → bottom → top).
  async branch(dia, conn) { scanPage(); return linkToDiamond(await apiNode(dia), await apiNode(conn)); },
  // Restyle / relabel an existing connector (same options as connect).
  async style(conn, opts) {
    scanPage();
    const c = await apiNode(conn); const d = alive(c) ? readData(c) : null;
    if (!d) throw new Error('Freeflow.style: not a Freeflow connector');
    const st = apiSettings(Object.assign({}, d.style, opts));
    if (!(opts && opts.color) && d.style) { st.tone = d.style.tone || ''; st.color = d.style.color || st.color; }
    if (!(opts && opts.labelStyle) && d.style) st.labelStyle = d.style.labelStyle || 'chip';
    d.style = styleOf(st);
    if (opts && opts.label !== undefined) { d.label = String(opts.label); delete d.labelSynced; }
    writeData(c, d); await draw(c); return c;
  },
  // Redraw every connector on the current page (e.g. after moving screens).
  async refresh() { scanPage(); return refreshAll(true); },
};

if (!FREEFLOW_API) init().catch(err => { console.error(err); figma.closePlugin('Freeflow failed to start: ' + err.message); });
return FreeflowAPI;
