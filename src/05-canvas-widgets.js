// ---------- label style tooltip (on canvas, next to a selected label) ----------
// Two option pills, each its own Group (so one click selects the option and no
// frame names show on the canvas).
async function removeTip() {
  const nodes = tipNodes; tipNodes = []; tipIds = new Set(); tipLabel = null; tipConnector = null; tipAt = null; tipDiamond = null; tipLayout = null; tipSig = '';
  nodes.forEach(n => { try { if (alive(n)) n.remove(); } catch (e) { /* ignore */ } });
  sweepTips();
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

let tipConnector = null;          // connector the pills belong to
let tipAt = null;                 // point on the line where the pills sit (absolute)
let diamondIds = new Set();       // decision diamonds on this page
const lastDiamondInfo = {};       // diamond id → its last pluginData (to clean up its block after delete)
let lastSelIds = [];              // previous selection (diamond → click a line links it)

// Show the Chip / Block statement pills for a connector: next to its label, or at the
// middle of the line when it has no label yet.
async function showTip(c) {
  if (tipBusy) return;
  tipBusy = true;
  try { await showTipInner(c); } finally { tipBusy = false; sweepTips(); }
}
// Selection options: row 1 = the type pills (Chip / Block statement / Diamond statement),
// row 2 = a black toolbar (like Figma's / the Freeflow panel's) with the flow colors + Dotted.
// Every option is its own Group (one click selects it, no frame names); the bar behind is inert.
const UI_BRAND = { r: 0x0D / 255, g: 0x99 / 255, b: 1 };
const TB_BG = { r: 0x1E / 255, g: 0x1E / 255, b: 0x1E / 255 };
const TB_DIV = { r: 0x44 / 255, g: 0x44 / 255, b: 0x44 / 255 };
let tipDiamond = null;            // diamond the toolbar belongs to (diamond toolbar)
let tipLayout = null, tipSig = '';

function tipData(g) { try { return JSON.parse(gpd(g, TIP_KEY)); } catch (e) { return {}; } }

// Row 1 pill — the original styling.
function tipPill(parent, name, on, data) {
  const o = figma.createFrame();
  o.name = name;
  o.layoutMode = 'HORIZONTAL'; o.primaryAxisSizingMode = 'AUTO'; o.counterAxisSizingMode = 'AUTO';
  o.paddingLeft = o.paddingRight = 10; o.paddingTop = o.paddingBottom = 5;
  o.cornerRadius = 8;
  o.fills = [{ type: 'SOLID', color: on ? CHIP_FILL : BLOCK_FILL }];
  o.strokes = [{ type: 'SOLID', color: on ? CHIP_STROKE : WHITE, opacity: on ? 1 : 0.12 }];
  o.strokeWeight = 1;
  o.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.2 }, offset: { x: 0, y: 2 }, radius: 8, spread: 0, visible: true, blendMode: 'NORMAL' }];
  const t = figma.createText();
  t.fontName = LABEL_FONT; t.fontSize = 11;
  t.characters = (on ? '✓ ' : '+ ') + name;
  t.fills = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.8 }];
  o.appendChild(t);
  parent.appendChild(o);
  const g = figma.group([o], parent);
  g.name = 'Freeflow · ' + name;
  spd(g, TIP_KEY, JSON.stringify(Object.assign({ row: 0 }, data)));
  return g;
}
// Toolbar segment (text) and swatch (dot) — styled for the black bar.
function tbSegment(parent, label, on, data) {
  const o = figma.createFrame();
  o.name = label;
  o.layoutMode = 'HORIZONTAL'; o.primaryAxisSizingMode = 'AUTO'; o.counterAxisSizingMode = 'FIXED';
  o.resize(10, 24);
  o.counterAxisAlignItems = 'CENTER';
  o.paddingLeft = o.paddingRight = 8;
  o.cornerRadius = 4;
  const t = figma.createText();
  t.fontName = LABEL_FONT; t.fontSize = 11; t.characters = label;
  o.appendChild(t);
  parent.appendChild(o);
  const g = figma.group([o], parent);
  g.name = 'Freeflow · ' + label;
  spd(g, TIP_KEY, JSON.stringify(Object.assign({ row: 1 }, data)));
  tbRestyle(g, on);
  return g;
}
function tbSwatch(parent, name, hex, on, data) {
  const cell = figma.createFrame();
  cell.name = name;
  cell.resize(24, 24);
  cell.cornerRadius = 4;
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
  o.resize(30, 24);
  o.cornerRadius = 4;
  const v = figma.createVector();
  v.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 18 0' }];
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
// Alignment segment — same icons as the panel's label position control.
// The line is drawn white, the chip as a small white block beside / on it.
const ALIGN_OPTS = [['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']];
function tbAlignSeg(parent, pos, name, on, data) {
  const o = figma.createFrame();
  o.name = name;
  o.resize(30, 24);
  o.cornerRadius = 4;
  const ln = figma.createVector();
  const rc = figma.createRectangle();
  rc.cornerRadius = 1.5;
  const vertLine = pos === 'left' || pos === 'center' || pos === 'right';
  if (vertLine) {
    ln.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 0 14' }];
    rc.resize(pos === 'center' ? 10 : 8, 6);
    const lx = pos === 'left' ? 19 : pos === 'right' ? 11 : 15;
    o.appendChild(ln); ln.x = lx; ln.y = 5;
    o.appendChild(rc); rc.y = 9; rc.x = pos === 'left' ? 9 : pos === 'right' ? 13 : 10;
  } else {
    ln.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 18 0' }];
    rc.resize(10, 5);
    o.appendChild(ln); ln.x = 6; ln.y = pos === 'top' ? 16 : 8;
    o.appendChild(rc); rc.x = 10; rc.y = pos === 'top' ? 8 : 11;
  }
  ln.strokeWeight = 1.5; ln.strokeCap = 'NONE';
  parent.appendChild(o);
  const g = figma.group([o], parent);
  g.name = 'Freeflow · Align ' + name;
  spd(g, TIP_KEY, JSON.stringify(Object.assign({ row: 2, icon: 1 }, data)));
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
      if (c.type === 'VECTOR') c.strokes = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.7 }];
      else if (c.type === 'RECTANGLE') c.fills = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.7 }];
    });
  } else if (k.type === 'TEXT') {
    inner.fills = on ? [{ type: 'SOLID', color: UI_BRAND }] : [];
    k.fills = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.85 }];
  } else {
    k.strokes = [{ type: 'SOLID', color: WHITE, opacity: on ? 1 : 0.2 }];
    k.strokeWeight = on ? 2 : 1;
  }
}
// The black bar behind the toolbar options (dividers between groups of options).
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
  bar.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.25 }, offset: { x: 0, y: 2 }, radius: 8, spread: 0, visible: true, blendMode: 'NORMAL' }];
  breaks.forEach(i => { const ln = figma.createRectangle(); ln.resize(1, 16); ln.x = xs[i] - DIV / 2 - 0.5; ln.y = 8; ln.fills = [{ type: 'SOLID', color: TB_DIV }]; bar.appendChild(ln); });
  parent.appendChild(bar);
  const bg = figma.group([bar], parent);
  bg.name = 'Freeflow · Toolbar';
  spd(bg, TIP_KEY, JSON.stringify({ row: 'bar' }));
  const idx = Math.min(...items.map(g => parent.children.indexOf(g)));
  parent.insertChild(idx, bg);   // under the options
  return { bg, xs, w, items };
}

async function showTipInner(c) {
  const d = alive(c) ? readData(c) : null;
  if (!d) return;
  const lab = d.labelId ? await figma.getNodeByIdAsync(d.labelId) : null;
  const hasLabel = alive(lab);
  const st = Object.assign({}, DEFAULTS, d.style);
  const current = hasLabel ? (st.labelStyle === 'block' ? 'block' : 'chip') : '';
  const sig = 'line|' + c.id + '|' + current + '|' + (st.tone || '') + '|' + !!st.dashed + '|' + (st.labelPos || 'center');
  if (tipNodes.length && tipNodes.every(alive) && tipSig === sig) { tipLabel = hasLabel ? lab : null; positionTip(); return; }
  await removeTip();
  await figma.loadFontAsync(LABEL_FONT);
  const parent = hasLabel ? lab.parent : c.parent;
  const pills = [['chip', 'Chip'], ['block', 'Block statement'], ['diamond', 'Diamond statement']]
    .map(([val, name]) => tipPill(parent, name, val === current, { c: c.id, style: val, cur: current }));
  const cur = (st.tone || '').toUpperCase();
  const items = FLOW_COLORS.map(([name, hex]) => tbSwatch(parent, name, hex, cur === hex, { c: c.id, color: hex }));
  items.push(tbLineSeg(parent, false, !st.dashed, { c: c.id, dashed: false }));
  items.push(tbLineSeg(parent, true, !!st.dashed, { c: c.id, dashed: true }));
  const bars = [tbLayout(parent, items, [FLOW_COLORS.length])];
  // Row 3 (only when the line has a chip): where the chip sits relative to the line.
  if (current === 'chip') {
    const pos = st.labelPos || 'center';
    const al = ALIGN_OPTS.map(([v, name]) => tbAlignSeg(parent, v, name, v === pos, { c: c.id, pos: v }));
    bars.push(tbLayout(parent, al, [3]));
  }
  tipNodes = pills.slice();
  bars.forEach(b => { tipNodes.push(b.bg); tipNodes.push(...b.items); });
  tipIds = new Set(tipNodes.map(g => g.id));
  tipLayout = { pills, bars }; tipSig = sig;
  tipConnector = c; tipDiamond = null;
  tipLabel = hasLabel ? lab : null;
  positionTip();
}

// Diamond (or its block) selected → black color bar above the block.
async function showDiamondTip(dia) {
  if (tipBusy) return;
  tipBusy = true;
  try {
    let info = {}; try { info = JSON.parse(gpd(dia, DIAMOND_KEY)); } catch (e) { /* none */ }
    const sig = 'dia|' + dia.id + '|' + (info.tone || '');
    if (tipNodes.length && tipNodes.every(alive) && tipSig === sig) { positionTip(); return; }
    await removeTip();
    await figma.loadFontAsync(LABEL_FONT);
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

// After a color / dotted change: update the open options so they stay open.
async function refreshToolbar() {
  if (!tipNodes.length || !tipNodes.every(alive) || !tipLayout) return false;
  await figma.loadFontAsync(LABEL_FONT);
  const items = [].concat(...tipLayout.bars.map(b => b.items));
  if (tipDiamond) {
    let info = {}; try { info = JSON.parse(gpd(tipDiamond, DIAMOND_KEY)); } catch (e) { /* none */ }
    const cur = (info.tone || '').toUpperCase();
    items.forEach(g => tbRestyle(g, tipData(g).color === cur));
    tipSig = 'dia|' + tipDiamond.id + '|' + (info.tone || '');
    return true;
  }
  if (!alive(tipConnector)) return false;
  const d = readData(tipConnector); if (!d) return false;
  const st = Object.assign({}, DEFAULTS, d.style);
  const cur = (st.tone || '').toUpperCase();
  items.forEach(g => {
    const td = tipData(g);
    if (td.color) tbRestyle(g, td.color === cur);
    else if (td.dashed !== undefined) tbRestyle(g, td.dashed === !!st.dashed);
    else if (td.pos) tbRestyle(g, td.pos === (st.labelPos || 'center'));
  });
  const current = tipLayout.pills.length ? (tipData(tipLayout.pills[0]).cur || '') : '';
  tipSig = 'line|' + tipConnector.id + '|' + current + '|' + (st.tone || '') + '|' + !!st.dashed + '|' + (st.labelPos || 'center');
  positionTip();
  return true;
}

// Pills on top, black toolbars stacked under them, all on one center line. Right of the
// label, or centered above the line; for a diamond, the bar sits above its block.
function positionTip() {
  if (!tipNodes.length || !tipNodes.every(alive) || !tipLayout) return;
  const GAP = 4;
  const pills = tipLayout.pills, bars = tipLayout.bars;
  const pw = pills.reduce((w, g) => w + g.width, 0) + GAP * Math.max(0, pills.length - 1);
  const ph = pills.reduce((h, g) => Math.max(h, g.height), 0);
  const totalH = (pills.length ? ph + GAP : 0) + bars.reduce((h, b) => h + b.bg.height, 0) + GAP * Math.max(0, bars.length - 1);
  let left, top, parent, centered;
  if (alive(tipLabel)) {
    parent = tipLabel.parent;
    if (tipDiamond) { centered = true; left = tipLabel.x + tipLabel.width / 2; top = tipLabel.y - totalH - 8; }
    else { centered = false; left = tipLabel.x + tipLabel.width + 8; top = tipLabel.y + tipLabel.height / 2 - totalH / 2; }
  } else if (alive(tipConnector)) {
    const d = readData(tipConnector);
    if (!d || !d.mid) return;
    parent = tipConnector.parent;
    const off = parentOffset(parent);
    const at = pointOnLineInView(d);
    tipAt = { x: at.x, y: at.y };
    centered = true; left = at.x - off.x; top = at.y - off.y - totalH - 10;   // above the line
  } else return;
  tipNodes.forEach(g => { if (g.parent !== parent) parent.appendChild(g); });
  const rowW = Math.max(pw, ...bars.map(b => b.w));
  const cx = centered ? left : left + rowW / 2;
  let y = Math.round(top);
  if (pills.length) {
    let x = Math.round(cx - pw / 2);
    pills.forEach(g => { g.x = x; g.y = Math.round(y + (ph - g.height) / 2); x += Math.round(g.width + GAP); });
    y += Math.round(ph + GAP);
  }
  bars.forEach(b => {
    const bx = Math.round(cx - b.w / 2);
    b.bg.x = bx; b.bg.y = y;
    b.items.forEach((g, i) => { g.x = bx + b.xs[i]; g.y = Math.round(y + (b.bg.height - g.height) / 2); });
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
async function makeDiamond(c, at) {
  const d = readData(c);
  if (!d) return null;
  const a = await figma.getNodeByIdAsync(d.from), b = await figma.getNodeByIdAsync(d.to);
  if (!alive(a) || !alive(b)) return null;
  const P = at || d.mid;
  const parent = c.parent, off = parentOffset(parent);
  await figma.loadFontAsync(LABEL_FONT);
  await figma.loadFontAsync(LABEL_BOLD);

  // Same shape as the Toolkit's flow decision diamond (91.5 Flow connectors): a 20×20
  // sharp-cornered diamond, dark fill, 2px border.
  const DS = 20, DH = DS / 2;
  const dia = figma.createVector();
  dia.name = 'Decision ◆';
  dia.vectorPaths = [{ windingRule: 'NONZERO', data: 'M 10 0 L 0 10 L 10 20 L 20 10 L 10 0 Z' }];
  dia.fills = [{ type: 'SOLID', color: BLOCK_FILL }];
  dia.strokes = [{ type: 'SOLID', color: IF_STROKE }];
  dia.strokeWeight = 2;
  dia.strokeJoin = 'MITER';
  parent.appendChild(dia);
  dia.x = Math.round(P.x - off.x - DH);
  dia.y = Math.round(P.y - off.y - DH);

  const inner = buildBlock();
  parent.appendChild(inner);
  inner.x = dia.x; inner.y = dia.y - 120;   // built near its final spot (no flash)
  const t = labelTextNode(inner);
  t.characters = String(d.label || '').trim() || PLACEHOLDER;
  const blk = figma.group([inner], parent);
  blk.name = 'Diamond statement';
  inner.name = 'Block';
  // Diamond points: left = in, top = block statement, right = main out, bottom = branches.
  blk.x = Math.round(dia.x + DH - blk.width / 2);
  blk.y = Math.round(dia.y - 12 - blk.height);
  spd(blk, BLOCK_FOR_KEY, dia.id);
  diamondBlockIds.add(blk.id);
  spd(dia, DIAMOND_KEY, JSON.stringify({ block: blk.id, x: dia.x, y: dia.y, blockPos: 'top', placed: true, text: String(d.label || '').trim() }));
  diamondIds.add(dia.id);
  lastDiamondInfo[dia.id] = gpd(dia, DIAMOND_KEY);

  // A → ◆ : this connector, its label text moves into the block.
  const style = Object.assign({}, DEFAULTS, d.style);
  d.to = dia.id;
  d.label = '';
  delete d.labelSynced;
  d.style = Object.assign({}, style, { path: 'elbow', endSide: 'left', endCap: 'NONE', labelStyle: 'chip' });   // elbow from the content into the left point, no cap
  c.name = a.name + ' → ' + dia.name;
  writeData(c, d);
  await draw(c);
  // ◆ → B : a new connector in the same style.
  const keep = settings;
  settings = Object.assign({}, settings, style, { path: 'elbow', startSide: 'right', startCap: 'NONE', labelStyle: 'chip' });   // elbow out of the right point to the content
  const savedPending = pendingLabel; pendingLabel = '';
  try { await connect(dia, b); } finally { settings = keep; pendingLabel = savedPending; }

  // Decision / Elbow: other lines that leave the same source, or run through this spot,
  // now branch from the diamond's bottom point and elbow over to their targets.
  const fromId = a.id;
  for (const id of Array.from(connectorIds)) {
    if (id === c.id) continue;
    const o = await figma.getNodeByIdAsync(id);
    const od = alive(o) ? readData(o) : null;
    if (!od || od.from === dia.id || od.to === dia.id) continue;
    const crosses = od.pts && od.pts.length > 1 && distToLine(od.pts, P) <= 6;
    if (od.from !== fromId && !crosses) continue;
    if ((await diamondOuts(dia)).length >= DIAMOND_OUTS.length) break;   // no free point left
    od.from = dia.id;
    od.style = Object.assign({}, DEFAULTS, od.style, { path: 'elbow', startSide: 'bottom', startCap: 'NONE' });
    const ob = await figma.getNodeByIdAsync(od.to);
    o.name = dia.name + ' → ' + (alive(ob) ? ob.name : '');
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
    const routes = outs.map((e, i) => route(D, e.tb, Object.assign({}, DEFAULTS, e.od.style, { path: 'elbow', startSide: perm[i], endSide: (e.od.style && e.od.style.endSide) || 'left' }), D, e.tb).verts);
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
    if (st.startSide === side && st.path === 'elbow' && st.startCap === 'NONE') continue;
    e.od.style = Object.assign(st, { startSide: side, path: 'elbow', startCap: 'NONE' });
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
  blk.name = 'Diamond statement';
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
  if (mode === 'left') { blk.x = Math.round(dia.x - 12 - blk.width); blk.y = Math.round(dia.y + h - blk.height - 16); }
  else { blk.x = Math.round(dia.x + h - blk.width / 2); blk.y = Math.round(dia.y - 12 - blk.height); }
  spd(blk, 'h', String(blk.height));   // placed for this height; later growth goes up
  info.blockPos = mode; info.placed = true;
  spd(dia, DIAMOND_KEY, JSON.stringify(info));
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
      const blkGone = await figma.getNodeByIdAsync((() => { try { return JSON.parse(lastDiamondInfo[id] || '{}').block || ''; } catch (e) { return ''; } })());
      if (alive(blkGone)) blkGone.remove();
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
}

// Make line `c` start from diamond `dia`.
async function linkToDiamond(dia, c) {
  const d = readData(c);
  if (!d || d.from === dia.id || d.to === dia.id) return false;
  if ((await diamondOuts(dia)).length >= DIAMOND_OUTS.length) { notifyFull(); return false; }
  d.from = dia.id;
  d.style = Object.assign({}, DEFAULTS, d.style, { path: 'elbow', startSide: 'bottom', startCap: 'NONE' });   // branches leave the bottom point as elbows
  const b = await figma.getNodeByIdAsync(d.to);
  c.name = dia.name + ' → ' + (alive(b) ? b.name : '');
  writeData(c, d);
  await draw(c);
  await assignDiamondSides(dia);
  ffNotify('Linked to the diamond', { timeout: 1500 });
  return true;
}

// If the clicked node is (inside) a tooltip option, return { c, style }.
function tipChoice(n) {
  let p = n;
  while (p && p.type !== 'PAGE') {
    if (isTip(p)) { try { const td = JSON.parse(gpd(p, TIP_KEY)); if (td.style || td.color || td.pos || td.dashed !== undefined) return td; /* the bar itself has no action */ } catch (e) { return null; } }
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

