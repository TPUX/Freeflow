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

