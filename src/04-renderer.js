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

// ---------- drawing ----------
async function draw(v) {
  const d = readData(v);
  if (!d) return false;
  await prefetchNodes([d.from, d.to]);
  const a = await getNodeCached(d.from);
  const b = await getNodeCached(d.to);
  if (!alive(a) || !alive(b) || !box(a) || !box(b)) { await handleMissing(v, d, a, b); return false; }
  d.fa = fingerprint(a); d.fb = fingerprint(b);   // what each end is attached to, for reattaching later
  if (d.orphanSince) { delete d.orphanSince; orphanIds.delete(v.id); await setConnectorHidden(v, d, false); }

  const A = box(a), B = box(b);
  const s = Object.assign({}, DEFAULTS, d.style);
  const sides0 = resolveSides(A, B, s, 0);
  const cA = { x: A.x + A.w / 2, y: A.y + A.h / 2 }, cB = { x: B.x + B.w / 2, y: B.y + B.h / 2 };
  const [slotA, slotB] = await Promise.all([
    slotOffset(v.id, a, sides0[0], 'from', cB),
    slotOffset(v.id, b, sides0[1], 'to', cA)
  ]);
  s._o0 = slotA.off;
  // Apply optional manual landing-edge offset (from dragging a 3-point L-shape), clamped safely inside target edge
  let extraEndOff = Number(d.endOffset) || 0;
  if (extraEndOff) {
    const vertEnd = sides0[1] === 'left' || sides0[1] === 'right';
    const maxSpan = Math.max(0, (vertEnd ? B.h : B.w) / 2 - 16);
    const total = Math.max(-maxSpan, Math.min(maxSpan, slotB.off + extraEndOff));
    s._o3 = total;
  } else {
    s._o3 = slotB.off;
  }
  const others = [];
  const useAvoid = s.routing === 'avoid';
  if (s.path === 'elbow') linePts.forEach((pts, id) => { if (id !== v.id && connectorIds.has(id)) others.push(pts); });
  const EA = escapeBox(a, b), EB = escapeBox(b, a);
  const frameObstacles = routeFrames(a, b, A, B, v.id);
  s._directFrames = frameObstacles;
  // One-time heal if a v26 connector had a collapsed bendOffset from single-corner drag
  if (Number(d.ver) === 26 && d.bendOffset && Array.isArray(d.pts) && d.pts.length < 4) {
    delete d.bendOffset;
  }
  s._bendOffset = (s.path === 'elbow' && d.bendOffset) ? d.bendOffset : null;
  const g = route(A, B, s, EA, EB, (s.path === 'elbow' && useAvoid) ? frameObstacles : null, others);

  // Pick a visible inter-frame gap midpoint for labels when the line tunnels behind frames.
  // Keep soft label obstacles separate: never treat them as screen walls, only prefer unoccupied runs.
  const solidFrames = frameObstacles.filter(R => !R.cost).concat([EA, EB]);
  const otherLabelBoxes = frameObstacles.filter(R => R.cost === LABEL_COST);
  const labelAnchor = (s.path === 'elbow' || s.path === 'straight')
    ? pickVisibleLabelPoint(g.verts, solidFrames, s.radius, otherLabelBoxes)
    : null;
  const labelMid = labelAnchor ? { x: labelAnchor.x, y: labelAnchor.y } : g.mid;
  const labelDir = labelAnchor ? labelAnchor.dir : g.midDir;

  // Option B ("Subway Tunnel") split-Z rendering:
  // Inner-frame entry/exit stubs sit on Front layer so nested elements & arrowheads are always visible,
  // while the inter-frame main span sits Behind frames so cross-screen lines stay clean underneath.
  const nestedEnd = topOf(a).id !== a.id || topOf(b).id !== b.id;
  const tunnel = splitTunnelSegments(g.verts, g.sides, EA, EB, s.path);
  const putMainInFront = s.layerOrder === 'front' || tunnel.forceFront || (s.path !== 'elbow' && nestedEnd);

  const par = v.parent;
  if (par && 'children' in par && par.type !== 'INSTANCE') {
    if (!putMainInFront) {
      if (par.children[0] !== v) { try { par.insertChild(0, v); } catch (e) { /* ignore */ } }
    } else {
      if (par.children[par.children.length - 1] !== v) { try { par.appendChild(v); } catch (e) { /* ignore */ } }
    }
  }

  const w = Math.max(0.5, Number(s.width) || 1);
  const mainVerts = putMainInFront ? g.verts : tunnel.main;
  const mainSegs = (putMainInFront || s.path !== 'elbow')
    ? g.segs
    : mainVerts.slice(0, -1).map((_, i) => ({ start: i, end: i + 1 }));

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  mainVerts.forEach(p => {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  });
  const off = parentOffset(v.parent);
  lastSelfDraw.set(v.id, Date.now());
  setNum(v, 'x', minX - off.x);
  setNum(v, 'y', minY - off.y);

  const hasStartOv = !putMainInFront && !!tunnel.startSeg;
  const hasEndOv = !putMainInFront && !!tunnel.endSeg;
  let vertices, segments;
  if (s.path === 'elbow') {
    const gapHalf = Math.max(4, Math.round(w * 2));
    const net = buildElbowNetworkWithGaps(mainVerts, others, gapHalf, s.radius);
    vertices = net.vertices.map(p => ({
      x: p.x - minX,
      y: p.y - minY,
      strokeCap: p.isStart ? (hasStartOv ? 'NONE' : s.startCap) : p.isEnd ? (hasEndOv ? 'NONE' : s.endCap) : 'NONE',
      strokeJoin: 'ROUND',
      cornerRadius: p.cornerRadius
    }));
    segments = net.segments.map(sg => ({
      start: sg.start, end: sg.end,
      tangentStart: { x: 0, y: 0 },
      tangentEnd: { x: 0, y: 0 }
    }));
  } else {
    const last = mainVerts.length - 1;
    vertices = mainVerts.map((p, i) => ({
      x: p.x - minX,
      y: p.y - minY,
      strokeCap: i === 0 ? (hasStartOv ? 'NONE' : s.startCap) : i === last ? (hasEndOv ? 'NONE' : s.endCap) : 'NONE',
      strokeJoin: 'ROUND',
      cornerRadius: 0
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
  lastSelfDraw.set(v.id, Date.now());

  if (v.fills.length) v.fills = [];
  setPaints(v, 'strokes', [{ type: 'SOLID', color: hexToRgb(s.color) }]);
  setNum(v, 'strokeWeight', w);
  setDash(v, s.dashed ? DASH.slice() : []);

  setName(v, formatConnectorName(a, b));
  // Sync front-layer inner end segments (overlay stubs)
  await syncOverlaySegment(v, d, 'startOverlayId', hasStartOv ? tunnel.startSeg : null, s.startCap, 'NONE', s, w);
  await syncOverlaySegment(v, d, 'endOverlayId', hasEndOv ? tunnel.endSeg : null, 'NONE', s.endCap, s, w);

  const prevVer = Number(d.ver) || 0;
  const prevPts = Array.isArray(d.pts) ? d.pts : null;
  const newPts = s.path === 'curved' ? [g.verts[0], g.mid, g.verts[g.verts.length - 1]] : g.verts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const ptsChanged = !ptsEqual(prevPts, newPts);
  // Migrate pre-v23 connectors that may have had labelT / labelPos polluted by frame-drag misdetection
  if (prevVer > 0 && prevVer < 23 && !d.userMovedLabel) {
    delete d.labelT;
    if (d.style && d.style.labelPos && d.style.labelPos !== 'center') {
      d.style = Object.assign({}, d.style, { labelPos: 'center' });
      s.labelPos = 'center';
    }
  }
  d.sig = sigOf(A, B);
  d.sa = g.sides[0]; d.sb = g.sides[1]; d.o0 = s._o0 || 0; d.o3 = s._o3 || 0;
  d.ver = RENDER_VERSION;
  d.mid = { x: labelMid.x, y: labelMid.y };   // visible gap midpoint, used to place the Chip / Block pills
  d.pts = newPts;
  d.mainPts = mainVerts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  d.mainBox = [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)];
  connChildren.set(v.id, { labelId: d.labelId || null, leaderId: d.leaderId || null, startOverlayId: d.startOverlayId || null, endOverlayId: d.endOverlayId || null });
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
    if (ov) { lastSelfDraw.set(ov.id, Date.now()); overlayIds.delete(ov.id); overlayToConn.delete(ov.id); ov.remove(); }
    delete d[key];
    return;
  }
  const par = v.parent;
  if (!ov) {
    ov = figma.createVector();
    ov.name = v.name + (key === 'startOverlayId' ? ' (start)' : ' (end)');
    par.appendChild(ov);
    spd(ov, OVERLAY_KEY, v.id);
    overlayIds.add(ov.id);
    overlayToConn.set(ov.id, v.id);
    d[key] = ov.id;
  } else {
    setName(ov, v.name + (key === 'startOverlayId' ? ' (start)' : ' (end)'));
    overlayIds.add(ov.id);
    overlayToConn.set(ov.id, v.id);
    if (ov.parent !== par) {
      par.appendChild(ov);
    } else if (par.children[par.children.length - 1] !== ov) {
      try { par.appendChild(ov); } catch (e) { /* ignore */ }
    }
  }

  let minX = Infinity, minY = Infinity;
  segPts.forEach(p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); });
  const off = parentOffset(par);
  lastSelfDraw.set(ov.id, Date.now());
  setNum(ov, 'x', minX - off.x);
  setNum(ov, 'y', minY - off.y);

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
  lastSelfDraw.set(ov.id, Date.now());
  if (ov.fills.length) ov.fills = [];
  setPaints(ov, 'strokes', [{ type: 'SOLID', color: hexToRgb(s.color) }]);
  setNum(ov, 'strokeWeight', w);
  setDash(ov, s.dashed ? DASH.slice() : []);
}

// Callout Leader for detached Condition / Branch cards (> 20px from line/diamond):
// 1px 50%-opacity dashed straight line + 5px solid circle anchor dot on the line/diamond.
async function syncCalloutLeader(ownerId, parent, cardNode, anchorPt, toneHex, existingLeaderId, threshold) {
  let ld = existingLeaderId ? await figma.getNodeByIdAsync(existingLeaderId) : null;
  if (!alive(ld)) ld = null;
  const cardBox = alive(cardNode) ? box(cardNode) : null;
  const geom = (cardBox && anchorPt) ? computeCalloutLeader(cardBox, anchorPt, threshold != null ? threshold : 36) : null;
  if (!geom) {
    if (ld) { leaderIds.delete(ld.id); ld.remove(); }
    return null;
  }
  if (!ld) {
    ld = figma.createVector();
    ld.name = 'Leader';
    parent.appendChild(ld);
    spd(ld, LEADER_KEY, ownerId);
    leaderIds.add(ld.id);
  } else {
    leaderIds.add(ld.id);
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

async function syncBlockLeaderLive(lab) {
  if (!alive(lab) || gpd(lab, 'style') !== 'block') return;
  const cid = gpd(lab, LABEL_KEY);
  if (!cid) return;
  const v = await figma.getNodeByIdAsync(cid);
  const d = alive(v) ? readData(v) : null;
  if (!d || !d.mid) return;
  const tone = (d.style && (d.style.tone || d.style.color)) || IF_TAG;
  const nextId = await syncCalloutLeader(v.id, lab.parent, lab, d.mid, tone, d.leaderId);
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
    if (lab.parent !== parent) parent.appendChild(lab);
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

