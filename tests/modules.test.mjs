import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadRoutingModule() {
  const src = fs.readFileSync(path.join(root, 'src/03-routing.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.__exports = { route, resolveSides, splitTunnelSegments, pickVisibleLabelPoint, computeHorizontalPitch, computeVerticalStemPitch, buildElbowNetworkWithGaps, computeChipMaxWidth, clampLabelXToGap, placeChipAvoidingCorners, applyBendOffset, extractBendOffsetFromEdit, nearestPointOnPolyline, computeCalloutLeader, computeDiamondLeaderAnchor, ConnectorGeometry };', ctx);
  return ctx.__exports;
}

function loadLabelSessionFactory() {
  const src = fs.readFileSync(path.join(root, 'src/06-label-session.js'), 'utf8');
  const ctx = {
    placeholderFor: null,
    PLACEHOLDER: 'Label',
    figma: {},
    alive: () => false,
    readData: () => null,
    writeData: () => {},
    draw: async () => {},
    labelTextNode: () => null,
    tipChoice: () => null,
    isTip: () => false,
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.__exports = { createInlineLabelSession, INLINE_PLACEHOLDER };', ctx);
  return ctx.__exports;
}

test('RoutingModule: auto shortest-path selects right->left for horizontal pair and bottom->top for vertical pair', () => {
  const { resolveSides } = loadRoutingModule();
  const A = { x: 0, y: 0, w: 400, h: 800 };
  const B_right = { x: 660, y: 0, w: 400, h: 800 };
  const B_below = { x: 0, y: 1100, w: 400, h: 800 };

  assert.deepEqual(Array.from(resolveSides(A, B_right, { startSide: 'auto', endSide: 'auto' }, 0)), ['right', 'left']);
  assert.deepEqual(Array.from(resolveSides(A, B_below, { startSide: 'auto', endSide: 'auto' }, 0)), ['bottom', 'top']);
});

test('RoutingModule: direct routing produces clean straight/2-bend path while avoid detours around middle obstacle', () => {
  const { route } = loadRoutingModule();
  const A = { x: 0, y: 100, w: 200, h: 200 };
  const Mid = { x: 350, y: 50, w: 200, h: 300 };
  const B = { x: 700, y: 100, w: 200, h: 200 };
  const style = { path: 'elbow', startSide: 'right', endSide: 'left' };

  const direct = route(A, B, style, A, B, null, null);
  const avoid = route(A, B, style, A, B, [Mid], null);

  // Direct stays at y=200 (2 vertices straight across)
  assert.equal(direct.verts.every(p => p.y === 200), true);
  // Avoid detours above or below Mid (y < 50 or y > 350)
  assert.equal(avoid.verts.some(p => p.y < 50 || p.y > 350), true);
});

test('RoutingModule: splitTunnelSegments splits inner-frame stubs cleanly while leaving frame-to-frame unsplit', () => {
  const { splitTunnelSegments } = loadRoutingModule();
  const EA = { x: 0, y: 0, w: 400, h: 800 };
  const EB = { x: 700, y: 0, w: 400, h: 800 };

  // 1. Frame-to-frame -> zero split
  const f2f = splitTunnelSegments([{ x: 400, y: 400 }, { x: 700, y: 400 }], ['right', 'left'], EA, EB, 'elbow');
  assert.equal(f2f.startSeg, null);
  assert.equal(f2f.endSeg, null);

  // 2. Inner rect (right edge x=320) -> outer Frame B (left edge x=700)
  const r2f = splitTunnelSegments([{ x: 320, y: 300 }, { x: 550, y: 300 }, { x: 550, y: 400 }, { x: 700, y: 400 }], ['right', 'left'], EA, EB, 'elbow');
  assert.deepEqual(Array.from(r2f.startSeg, p => [p.x, p.y]), [[320, 300], [400, 300]]);
  assert.equal(r2f.endSeg, null);
  assert.deepEqual([r2f.main[0].x, r2f.main[0].y], [400, 300]);

  // 3. Inner rect (x=320) -> inner circle (x=820 inside EB)
  const r2c = splitTunnelSegments([{ x: 320, y: 300 }, { x: 550, y: 300 }, { x: 550, y: 450 }, { x: 820, y: 450 }], ['right', 'left'], EA, EB, 'elbow');
  assert.deepEqual(Array.from(r2c.startSeg, p => [p.x, p.y]), [[320, 300], [400, 300]]);
  assert.deepEqual(Array.from(r2c.endSeg, p => [p.x, p.y]), [[700, 450], [820, 450]]);
  assert.deepEqual([r2c.main[0].x, r2c.main[0].y], [400, 300]);
  assert.deepEqual([r2c.main[r2c.main.length - 1].x, r2c.main[r2c.main.length - 1].y], [700, 450]);
});

test('RoutingModule: pickVisibleLabelPoint places label in visible inter-frame gap instead of over middle frame', () => {
  const { pickVisibleLabelPoint } = loadRoutingModule();
  const F1 = { x: 0, y: 0, w: 300, h: 600 };
  const F2 = { x: 400, y: 0, w: 300, h: 600 };   // middle frame covering x=400..700
  const F3 = { x: 800, y: 0, w: 300, h: 600 };
  // Line from inside F1 (x=220) straight across F2 to inside F3 (x=880)
  const pts = [{ x: 220, y: 300 }, { x: 880, y: 300 }];
  const pt = pickVisibleLabelPoint(pts, [F1, F2, F3]);
  // Visible gaps are [300..400] (mid 350) and [700..800] (mid 750); must NOT land inside F2 (400..700)
  assert.equal(pt.x >= 300 && pt.x <= 400, true, `Expected x in first visible gap [300..400], got ${pt.x}`);
  assert.equal(pt.y, 300);
});

test('RoutingModule: visible-gap bend keeps vertical bend outside middle frame and offsets parallel same-height lanes', () => {
  const { route } = loadRoutingModule();
  const F1 = { x: 0, y: 0, w: 300, h: 600 };
  const F2 = { x: 400, y: 0, w: 300, h: 600 }; // middle frame at x=400..700
  const F3 = { x: 800, y: 0, w: 300, h: 600 };
  const A = { x: 100, y: 200, w: 120, h: 80 }; // center y=240
  const B = { x: 850, y: 360, w: 40, h: 120 }; // center y=420

  // 1. No underground bend: vertical stem must fall in visible gap [300..400], NOT inside F2 [400..700]
  const s1 = { path: 'elbow', startSide: 'right', endSide: 'left', _directFrames: [F2] };
  const r1 = route(A, B, s1, F1, F3, null, []);
  const bendVerts = r1.verts.filter((p, i) => i > 0 && i < r1.verts.length - 1);
  assert.equal(bendVerts.length >= 2, true);
  assert.equal(bendVerts[0].x > 300 && bendVerts[0].x < 400, true, `Expected bend in [300..400], got ${bendVerts[0].x}`);
  // Entering and exiting F2 at exact same collinear Y (420)
  assert.equal(bendVerts[1].y, 420);

  // 2. Dynamic tiered parallel lane offset: 1 conflicting line -> 24px pitch
  const existing = [[{ x: 350, y: 420 }, { x: 800, y: 420 }]];
  const r2 = route(A, B, s1, F1, F3, null, existing);
  assert.equal(r2.verts.some(p => p.y === 444 || p.y === 396), true, 'Expected 24px dynamic lane offset for 2-line corridor');
});

test('RoutingModule: dynamic pitch tiers adapt to line count, gap width, and stroke weight', () => {
  const { computeHorizontalPitch, computeVerticalStemPitch } = loadRoutingModule();
  assert.equal(computeHorizontalPitch(1, 2), 24);
  assert.equal(computeHorizontalPitch(3, 2), 18);
  assert.equal(computeHorizontalPitch(5, 2), 14);
  assert.equal(computeHorizontalPitch(5, 4), 20); // scales with 4px stroke

  assert.equal(computeVerticalStemPitch(220, 1, 2), 28); // roomy gap caps at 28px
  assert.equal(computeVerticalStemPitch(80, 3, 2), 16);  // tight gap floors at 16px
});

test('InlineLabelSessionModule: enforces empty/untouched placeholder auto-delete invariant across all exit paths', async () => {
  const { createInlineLabelSession, INLINE_PLACEHOLDER } = loadLabelSessionFactory();

  function makeFakeAdapter(draftText = INLINE_PLACEHOLDER, stillFocused = false) {
    const calls = [];
    const adapter = {
      draft: { text: draftText, keepLabel: false },
      focused: stillFocused,
      async open(id, hint) { calls.push(['open', id, hint]); return { id: 'lab-1' }; },
      async isStillFocused() { return adapter.focused; },
      async readDraft() { return adapter.draft; },
      async commit(id, text) { calls.push(['commit', id, text]); },
      async remove(id) { calls.push(['remove', id]); },
    };
    return { adapter, calls };
  }

  // Case 1: Untouched placeholder -> auto-removed when selection leaves
  {
    const { adapter, calls } = makeFakeAdapter(INLINE_PLACEHOLDER, false);
    const session = createInlineLabelSession(adapter);
    await session.begin('c1');
    assert.equal(session.isActive('c1'), true);
    await session.onSelectionChange([{ id: 'other-frame' }]);
    assert.equal(session.isActive('c1'), false);
    assert.deepEqual(calls, [
      ['open', 'c1', INLINE_PLACEHOLDER],
      ['remove', 'c1'],
    ]);
  }

  // Case 2: Cleared to whitespace -> auto-removed
  {
    const { adapter, calls } = makeFakeAdapter('   ', false);
    const session = createInlineLabelSession(adapter);
    await session.begin('c2');
    await session.onSelectionChange([]);
    assert.deepEqual(calls[1], ['remove', 'c2']);
  }

  // Case 3: User typed real label -> committed cleanly
  {
    const { adapter, calls } = makeFakeAdapter('Tap Save', false);
    const session = createInlineLabelSession(adapter);
    await session.begin('c3');
    await session.onSelectionChange([{ id: 'next-frame' }]);
    assert.deepEqual(calls[1], ['commit', 'c3', 'Tap Save']);
  }

  // Case 4: Still focused on label -> stays open
  {
    const { adapter, calls } = makeFakeAdapter(INLINE_PLACEHOLDER, true);
    const session = createInlineLabelSession(adapter);
    await session.begin('c4');
    await session.onSelectionChange([{ id: 'lab-1' }]);
    assert.equal(session.isActive('c4'), true);
    assert.equal(calls.length, 1);
  }
});

test('RoutingModule: avoids unnecessary 4-bend zigzags when lines are already separated or short', () => {
  const { route } = loadRoutingModule();
  const F1 = { x: 0, y: 0, w: 300, h: 800 };
  const F2 = { x: 500, y: 0, w: 300, h: 800 };
  const rect1 = { x: 60, y: 120, w: 180, h: 80 };
  // Another line crosses horizontally at y = 410 (10px away from F2 center y = 400)
  const existing = [[{ x: 240, y: 260 }, { x: 400, y: 260 }, { x: 400, y: 410 }, { x: 1000, y: 410 }]];
  const res = route(
    rect1, F2,
    { path: 'elbow', startSide: 'right', endSide: 'left', routing: 'direct', width: 2, _directFrames: [] },
    F1, F2, null, existing
  );
  const pts = Array.from(res.verts);
  // Should stay a clean 2-bend Z shape (4 vertices), NOT a 4-bend staircase (6 vertices)
  assert.equal(pts.length, 4, `expected 4-vertex Z shape, got ${pts.length} vertices`);
});

test('RoutingModule: buildElbowNetworkWithGaps breaks vertical segments at horizontal crossings cleanly', () => {
  const { buildElbowNetworkWithGaps } = loadRoutingModule();
  // Vertical stem at x=400 from y=160 down to y=400
  const verts = [
    { x: 300, y: 160 },
    { x: 400, y: 160 },
    { x: 400, y: 400 },
    { x: 500, y: 400 }
  ];
  // Another line crosses horizontally at y=300 from x=240 to x=600
  const others = [[{ x: 240, y: 300 }, { x: 600, y: 300 }]];
  const net = buildElbowNetworkWithGaps(verts, others, 4, 8);
  // 4 original vertices + 2 cut vertices = 6 vertices; 2 chains => 4 segments (broken between y=296 and y=304)
  assert.equal(net.vertices.length, 6);
  assert.equal(net.segments.length, 4);
  assert.equal(net.vertices[0].isStart, true);
  assert.equal(net.vertices[5].isEnd, true);
  // Original corners keep radius 8; cut endpoints have radius 0
  assert.equal(net.vertices[1].cornerRadius, 8);
  assert.equal(net.vertices[2].cornerRadius, 0);
  assert.equal(net.vertices[2].y, 296);
  assert.equal(net.vertices[3].y, 304);
  assert.equal(net.vertices[3].cornerRadius, 0);
  assert.equal(net.vertices[4].cornerRadius, 8);
});

test('RoutingModule: computeChipMaxWidth and clampLabelXToGap size labels to available straight-segment width', () => {
  const { computeChipMaxWidth, clampLabelXToGap, pickVisibleLabelPoint, placeChipAvoidingCorners } = loadRoutingModule();
  assert.equal(computeChipMaxWidth(0, 0), 180);      // fallback when no surrounding frames
  assert.equal(computeChipMaxWidth(82, 180), 82);    // corner-free straight segment width wins over full gap
  assert.equal(computeChipMaxWidth(260, 280), 200);  // capped at 200px ceiling
  assert.equal(computeChipMaxWidth(40, 164), 148);   // sub-64px segment falls back to full gap (164 - 16)
  assert.equal(computeChipMaxWidth(40, 72), 64);     // narrow fallback clamped at 64px floor

  // Real elbow between two frames: gap [300, 500], bend at x=410 -> left straight run [308, 400] = 92px
  const F1 = { x: 0, y: 0, w: 300, h: 600 };
  const F2 = { x: 500, y: 0, w: 300, h: 600 };
  const pts = [{ x: 220, y: 200 }, { x: 410, y: 200 }, { x: 410, y: 280 }, { x: 580, y: 280 }];
  const anchor = pickVisibleLabelPoint(pts, [F1, F2], 8);
  assert.equal(anchor.segWidth, 92);
  assert.equal(computeChipMaxWidth(anchor.segWidth, anchor.gapWidth), 92);
  // Chip wrapped to 92px stays ON the horizontal line (lifted = false) and clears both frame & corner
  const placed = placeChipAvoidingCorners(anchor.x, anchor.y, 92, 48, pts, anchor.gapLeft, anchor.gapRight, 8, 'center', 2);
  assert.equal(placed.lifted, false);
  assert.equal(placed.cy, 200);
  assert.ok(placed.cx - 46 >= 308 && placed.cx + 46 <= 400);

  // Gap [300, 465] (width 165), label width 148, pad 8 -> minCx = 300+8+74=382, maxCx = 465-8-74=383
  assert.equal(clampLabelXToGap(320, 148, 300, 465, 8), 382); // pushed right out of left frame
  assert.equal(clampLabelXToGap(450, 148, 300, 465, 8), 383); // pushed left out of right frame
  // Label wider than gap -> centered in gap
  assert.equal(clampLabelXToGap(320, 160, 300, 465, 8), 382.5);
});

test('RoutingModule: placeChipAvoidingCorners lifts or slides chip so elbow corners stay unobstructed', () => {
  const { placeChipAvoidingCorners } = loadRoutingModule();
  // Elbow turns DOWN at x = 400 inside gap [320, 480] (width 160)
  const pts = [{ x: 260, y: 200 }, { x: 400, y: 200 }, { x: 400, y: 340 }, { x: 540, y: 340 }];
  // Case 1: Long chip (144x56) cannot fit on either 80px half-gap -> lifts cleanly ABOVE downward bend
  const lifted = placeChipAvoidingCorners(400, 200, 144, 56, pts, 320, 480, 8, 'center', 2);
  assert.equal(lifted.lifted, true);
  assert.equal(lifted.cx, 400);
  assert.ok(lifted.cy + 28 < 200 - 5, `expected lifted chip bottom (${lifted.cy + 28}) strictly above bend y=200`);

  // Case 2: Short chip (40x24) fits cleanly to the left of the bend inside [328, 388] -> stays centered on line
  const slid = placeChipAvoidingCorners(385, 200, 40, 24, pts, 320, 480, 8, 'center', 2);
  assert.equal(slid.lifted, false);
  assert.equal(slid.cy, 200);
  assert.ok(slid.cx + 20 <= 400 - 10, `expected slid chip right (${slid.cx + 20}) clear of bend x=400`);
});

test('RoutingModule: pickVisibleLabelPoint prefers unoccupied straight segment over one covered by another label', () => {
  const { pickVisibleLabelPoint } = loadRoutingModule();
  const F1 = { x: 0, y: 0, w: 300, h: 600 };
  const F2 = { x: 600, y: 0, w: 300, h: 600 };
  const pts = [{ x: 220, y: 200 }, { x: 450, y: 200 }, { x: 450, y: 340 }, { x: 680, y: 340 }];
  // Another connector's label sits on the upper-left segment around (375, 195)
  const otherLabels = [{ x: 310, y: 170, w: 130, h: 52 }];
  const anchor = pickVisibleLabelPoint(pts, [F1, F2], 8, otherLabels);
  // Should automatically jump to the clean lower-right segment at y=340
  assert.equal(anchor.y, 340);
  assert.ok(anchor.x > 450 && anchor.x < 600);
});

test('UI StateModel: matchActivePreset detects exact match and custom deviation', () => {
  const src = fs.readFileSync(path.join(root, 'ui/components/state-model.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.__exports = { matchActivePreset, deriveTopbarState };', ctx);
  const { matchActivePreset } = ctx.__exports;

  const presets = [
    { id: 'primary', color: '#FF9500', dashed: false, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8 },
    { id: 'yes', color: '#34C759', dashed: false, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8 }
  ];
  assert.equal(matchActivePreset({ color: '#ff9500', dashed: false, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8, startSide: 'right' }, presets), 'primary');
  assert.equal(matchActivePreset({ color: '#34C759', dashed: true, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8 }, presets), null);
});

test('UI StateModel: deriveTopbarState offers Link to... whenever one layer is selected', () => {
  const src = fs.readFileSync(path.join(root, 'ui/components/state-model.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.__exports = { deriveTopbarState };', ctx);
  const { deriveTopbarState } = ctx.__exports;

  // Nothing selected -> Shift-click hint, no button
  const idle = deriveTopbarState({ auto: true });
  assert.equal(idle.tone, 'ready');
  assert.equal(idle.actionLabel, '');

  // One layer selected (screen or nested part) -> Link to..., even with Auto-connect off
  for (const auto of [true, false]) {
    const one = deriveTopbarState({ auto, nodes: 1, nextFrom: 'Button', single: 'Button' });
    assert.equal(one.tone, 'single');
    assert.equal(one.text, 'From "Button"');
    assert.equal(one.actionLabel, 'Link to…');
    assert.equal(one.actionType, 'arm');
  }

  // Two layers selected -> chain hint, no button
  const two = deriveTopbarState({ auto: true, nodes: 2, nextFrom: 'B' });
  assert.equal(two.actionLabel, '');

  // Armed -> brand waiting state with Cancel
  const armed = deriveTopbarState({ auto: true, armed: 'Button', single: 'Button' });
  assert.equal(armed.tone, 'armed');
  assert.equal(armed.actionLabel, 'Cancel');
  assert.equal(armed.actionType, 'cancel-arm');

  // Paused with nothing selected -> paused state, no button
  const paused = deriveTopbarState({ auto: false });
  assert.equal(paused.tone, 'paused');
  assert.equal(paused.actionLabel, '');
});

test('UI Build: compileTokensCsv emits valid CSS variables from ui/tokens.csv', async () => {
  const { compileTokensCsv } = await import(path.join(root, 'scripts/build-ui.mjs'));
  const csv = fs.readFileSync(path.join(root, 'ui/tokens.csv'), 'utf8');
  const css = compileTokensCsv(csv);
  assert.ok(css.startsWith(':root {'));
  assert.ok(css.includes('--fc-bg-panel: var(--figma-color-bg, #2c2c2c);'));
  assert.ok(css.includes('--fc-text-secondary: var(--figma-color-text-secondary, rgba(255,255,255,0.7));'));
  assert.ok(css.includes('--fc-motion-fast: 120ms cubic-bezier(0.2, 0, 0, 1);'));
  // Every declaration line must have balanced parentheses
  for (const line of css.split('\n')) {
    const opens = (line.match(/\(/g) || []).length;
    const closes = (line.match(/\)/g) || []).length;
    assert.equal(opens, closes, `unbalanced parens in: ${line}`);
  }
});

test('CanvasActionBar: matchConnectorPreset and LABEL_TYPE_NAMES align with UI v4 spec', () => {
  const src = fs.readFileSync(path.join(root, 'src/05-canvas-widgets.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.__exports = { matchConnectorPreset, LABEL_TYPE_NAMES };', ctx);
  const { matchConnectorPreset, LABEL_TYPE_NAMES } = ctx.__exports;

  assert.equal(LABEL_TYPE_NAMES.chip, 'Label');
  assert.equal(LABEL_TYPE_NAMES.block, 'Condition');
  assert.equal(LABEL_TYPE_NAMES.diamond, 'Branch');

  const list = [
    { id: 'primary', name: 'Primary', color: '#FF9500', dashed: false, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8 }
  ];
  assert.equal(matchConnectorPreset({ color: '#ff9500', dashed: false, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8 }, list)?.id, 'primary');
  assert.equal(matchConnectorPreset({ color: '#34C759', dashed: false, path: 'elbow', startCap: 'NONE', endCap: 'ARROW_LINES', width: 2, radius: 8 }, list), null);
});

test('Config & Naming: built-in presets order and layer naming formatters', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/01-config.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'src/02-store.js'), 'utf8');
  const ctx = { figma: {} };
  vm.createContext(ctx);
  vm.runInContext(
    'const INLINE_PLACEHOLDER = "Press Enter to label…";\n' +
    cfg + '\n' + store +
    '\n;this.__exports = { DEFAULT_PRESETS, formatConnectorName, formatLabelLayerName };',
    ctx
  );
  const { DEFAULT_PRESETS, formatConnectorName, formatLabelLayerName } = ctx.__exports;
  assert.deepEqual(Array.from(DEFAULT_PRESETS, p => p.name), ['Primary', 'Branch', 'Subtle', 'Success', 'Error']);
  for (const p of DEFAULT_PRESETS) {
    assert.equal(p.startCap, 'CIRCLE_FILLED');
    assert.equal(p.endCap, 'ARROW_EQUILATERAL');
  }
  assert.equal(formatConnectorName('Login Btn', 'Home Screen'), '→ Login Btn → Home Screen');
  // Nested endpoint includes its top-level frame name so renaming the screen updates the connector name
  const screen1 = { id: 'f1', name: '1', parent: { type: 'PAGE' } };
  const rect1 = { id: 'r1', name: 'CTA', parent: screen1 };
  const screen2 = { id: 'f2', name: '2', parent: { type: 'PAGE' } };
  ctx.topOf = n => { let p = n; while (p.parent && p.parent.type !== 'PAGE' && p.parent.type !== 'SECTION') p = p.parent; return p; };
  assert.equal(formatConnectorName(rect1, screen2), '→ 1/CTA → 2');
  assert.equal(formatLabelLayerName('chip', '叫我昂'), 'Label · 叫我昂');
  assert.equal(formatLabelLayerName('block', '用户未绑定手机时进入引导流程页面并提示'), 'Condition · 用户未绑定手机时进入引导流程页面…');
  assert.equal(formatLabelLayerName('diamond', 'Label'), 'Branch');
});

test('Canvas Annotation Tokens: concentric #26272B Condition card, borderless tinted IF badge, and exact 5 semantic colors', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/01-config.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'src/02-store.js'), 'utf8');
  const ctx = { figma: {} };
  vm.createContext(ctx);
  vm.runInContext(
    'const INLINE_PLACEHOLDER = "Press Enter to label…";\n' +
    cfg + '\n' + store +
    '\n;this.__exports = { BLOCK_FILL, BLOCK_WIDTH, BLOCK_MIN_WIDTH, IF_TAG, ifTagColors, toneColors };',
    ctx
  );
  const { BLOCK_FILL, BLOCK_WIDTH, BLOCK_MIN_WIDTH, IF_TAG, ifTagColors, toneColors } = ctx.__exports;
  assert.equal(BLOCK_WIDTH, 210);
  assert.equal(BLOCK_MIN_WIDTH, 120);
  assert.equal(IF_TAG, '#FF9500');
  assert.equal(Math.round(BLOCK_FILL.r * 255), 0x26);
  assert.equal(Math.round(BLOCK_FILL.g * 255), 0x27);
  assert.equal(Math.round(BLOCK_FILL.b * 255), 0x2B);

  // Borderless 15% semantic tint with luminous readable text (zero muddy brown / double border)
  const red = ifTagColors('#FF3B30');
  assert.equal(red.fill.opacity, 0.15);
  assert.equal(red.stroke, null);
  assert.equal(Math.round(red.text.r * 255), 0xFF);
  assert.ok(red.text.g > 0.3);

  // Label chip fill mixes against neutral #26272B
  const greenChip = toneColors('#34C759');
  assert.equal(Math.round(greenChip.stroke.g * 255), 0xC7);
  assert.ok(greenChip.fill.g > BLOCK_FILL.g && greenChip.fill.g < greenChip.stroke.g);
});

test('RoutingModule: extractBendOffsetFromEdit & applyBendOffset preserve manual channel resize without disconnecting split-Z overlays', () => {
  const { applyBendOffset, extractBendOffsetFromEdit, splitTunnelSegments } = loadRoutingModule();
  // Exact geometry from Start -> Frame 2119902225 regression
  const EA = { x: 1108, y: -1847, w: 307, h: 634 }; // bottom = -1213
  const EB = { x: 2219, y: -1859, w: 307, h: 634 };
  const basePts = [
    { x: 1255, y: -1569 },
    { x: 1255, y: -1197 },
    { x: 2203, y: -1197 },
    { x: 2203, y: -1530 },
    { x: 2289, y: -1530 }
  ];
  const baseSplit = splitTunnelSegments(basePts, ['bottom', 'left'], EA, EB, 'elbow');
  const expBox = { x: 1255, y: -1530, w: 964, h: 333 };

  // 1. User stretches bottom resize handle from h=333 to h=411 (+78px)
  const resizedSegs = [
    [{ x: 1255, y: -1139 }, { x: 1255, y: -1119 }],
    [{ x: 1255, y: -1119 }, { x: 2203, y: -1119 }],
    [{ x: 2203, y: -1119 }, { x: 2203, y: -1530 }],
    [{ x: 2203, y: -1530 }, { x: 2219, y: -1530 }]
  ];
  const off = extractBendOffsetFromEdit(resizedSegs, baseSplit.main, null, { x: 1255, y: -1530, w: 964, h: 411 }, expBox);
  assert.deepEqual({ dx: off.dx, dy: off.dy }, { dx: 0, dy: 78 });

  // Applying offset keeps startOverlay and main seamlessly joined at y=-1213 (0px gap) while bottom sits at y=-1119
  const { verts: shifted } = applyBendOffset(basePts, off, ['bottom', 'left'], EA, EB);
  const shiftedSplit = splitTunnelSegments(shifted, ['bottom', 'left'], EA, EB, 'elbow');
  assert.equal(shiftedSplit.startSeg[1].y, -1213);
  assert.equal(shiftedSplit.main[0].y, -1213);
  assert.equal(shiftedSplit.main[1].y, -1119);
  assert.equal(shiftedSplit.main[2].y, -1119);

  // 2. Accidental rigid move (translation only) -> returns null so connector snaps back
  const movedSegs = baseSplit.main.slice(0, -1).map((p, i) => [
    { x: p.x + 50, y: p.y + 30 },
    { x: baseSplit.main[i + 1].x + 50, y: baseSplit.main[i + 1].y + 30 }
  ]);
  const moveOff = extractBendOffsetFromEdit(movedSegs, baseSplit.main, null, { x: 1305, y: -1500, w: 964, h: 333 }, expBox);
  assert.equal(moveOff, null);

  // 3. Clamping prevents folding upward into Start frame (must stay >= EA.bottom + 4 = -1209)
  const { verts: clamped } = applyBendOffset(basePts, { dx: 0, dy: -200 }, ['bottom', 'left'], EA, EB);
  assert.equal(clamped[1].y, -1209);

  // 4. Dragging a single corner vertex (bottom-right corner moved by (-50, +80), making both legs diagonal)
  const cornerVerts = [
    { x: 1255, y: -1213 },
    { x: 1255, y: -1197 },
    { x: 2153, y: -1117 },
    { x: 2203, y: -1530 },
    { x: 2219, y: -1530 }
  ];
  const cornerSegs = cornerVerts.slice(0, -1).map((p, i) => [p, cornerVerts[i + 1]]);
  const cornerOff = extractBendOffsetFromEdit(cornerSegs, baseSplit.main, null, { x: 1255, y: -1530, w: 964, h: 413 }, expBox, cornerVerts);
  assert.deepEqual({ dx: cornerOff.dx, dy: cornerOff.dy }, { dx: -50, dy: 80 });

  // 5. Monotonicity clamp prevents extreme negative dx (-948) from collapsing the 5-point elbow into a 3-point backward L
  const { verts: clampedX } = applyBendOffset(basePts, { dx: -948, dy: 366 }, ['bottom', 'left'], EA, EB);
  assert.equal(clampedX.length, 5);
  assert.equal(clampedX[2].x, 1271); // >= p0.x (1255) + 16

  // 6. 3-point L-shape (Branch ◆ bottom -> Frame left) resized upward -> extracts manual endOffset along target edge
  const { ConnectorGeometry } = loadRoutingModule();
  const lExp = [{ x: 1285, y: -2370 }, { x: 1285, y: -1546 }, { x: 1639, y: -1546 }];
  const lCur = [{ x: 1285, y: -2370 }, { x: 1285, y: -1831 }, { x: 1639, y: -1831 }];
  const lEdit = ConnectorGeometry.interpretManualEdit({ mainPts: lExp, mainBox: [1285, -2370, 354, 824], sa: 'bottom', sb: 'left' },
    { curBox: { x: 1285, y: -2370, w: 354, h: 539 }, curVerts: lCur });
  assert.deepEqual({ kind: lEdit.kind, startOffset: lEdit.startOffset, endOffset: lEdit.endOffset }, { kind: 'ends', startOffset: 0, endOffset: -285 });
});

test('RoutingModule: computeCalloutLeader spawns only beyond 20px Gestalt proximity threshold', () => {
  const { nearestPointOnPolyline, computeCalloutLeader } = loadRoutingModule();
  const pts = [{ x: 0, y: 200 }, { x: 400, y: 200 }];
  // 1. Proximate card (12px above line) -> null (no leader line needed)
  const nearCard = { x: 100, y: 118, w: 200, h: 70 }; // bottom = 188, dist = 12
  const pNear = nearestPointOnPolyline(pts, { x: 200, y: 153 });
  assert.equal(computeCalloutLeader(nearCard, pNear, 20), null);

  // 2. Detached card dragged 60px below & offset horizontally from fixed label center -> smooth cubic Bezier leader
  const farCard = { x: 140, y: 260, w: 200, h: 70 }; // top edge = 260, center x = 240
  const labelMid = { x: 200, y: 200 };
  const ld = computeCalloutLeader(farCard, labelMid, 20);
  assert.ok(ld !== null);
  assert.deepEqual({ x: ld.from.x, y: ld.from.y }, { x: 240, y: 260 });
  assert.deepEqual({ x: ld.to.x, y: ld.to.y }, { x: 200, y: 200 });
  assert.ok(ld.tangentStart.y < 0 && ld.tangentEnd.y > 0, 'expected smooth vertical S-curve tangents');

  // 3. Branch diamond card clearing a top outgoing wire (~30px above diamond) stays within 48px proximity -> no stubby leader
  const { computeDiamondLeaderAnchor } = loadRoutingModule();
  const diaBox = { x: 188, y: 188, w: 24, h: 24 };
  const dockedCard = { x: 100, y: 88, w: 200, h: 70 }; // bottom=158, 30px above diaBox.y=188
  const tip = computeDiamondLeaderAnchor(dockedCard, diaBox);
  assert.deepEqual({ x: tip.x, y: tip.y }, { x: 200, y: 188 });
  assert.equal(computeCalloutLeader(dockedCard, tip, 48), null);
});

test('Branch Labels: pickNextBranchLabel sequences Yes -> No -> Else with semantic color coupling', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/01-config.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'src/02-store.js'), 'utf8');
  const ctx = { figma: {} };
  vm.createContext(ctx);
  vm.runInContext(
    'const INLINE_PLACEHOLDER = "Press Enter to label…";\n' +
    cfg + '\n' + store +
    '\n;this.__exports = { BRANCH_LABEL_PRESETS, pickNextBranchLabel, findBranchLabelPreset };',
    ctx
  );
  const { BRANCH_LABEL_PRESETS, pickNextBranchLabel, findBranchLabelPreset } = ctx.__exports;
  assert.equal(BRANCH_LABEL_PRESETS.length, 7);

  // Auto-fill sequence: Yes (green solid) -> No (red dashed) -> Else (orange dashed) -> Case 4
  const b1 = pickNextBranchLabel([]);
  assert.deepEqual({ text: b1.text, color: b1.color, dashed: b1.dashed }, { text: 'Yes', color: '#34C759', dashed: false });
  const b2 = pickNextBranchLabel(['Yes']);
  assert.deepEqual({ text: b2.text, color: b2.color, dashed: b2.dashed }, { text: 'No', color: '#FF3B30', dashed: true });
  const b3 = pickNextBranchLabel(['yes', 'NO']);
  assert.deepEqual({ text: b3.text, color: b3.color, dashed: b3.dashed }, { text: 'Else', color: '#FF9500', dashed: true });
  const b4 = pickNextBranchLabel(['Yes', 'No', 'Else']);
  assert.equal(b4.text, 'Case 4');

  // Case-insensitive lookup for Quick Fill semantic colors
  const failed = findBranchLabelPreset('failed');
  assert.deepEqual({ text: failed.text, color: failed.color, dashed: failed.dashed }, { text: 'Failed', color: '#FF3B30', dashed: true });
  assert.equal(findBranchLabelPreset('Custom path'), null);
});

test('ConnectorGeometry Seam: enforces 0px split-Z continuity invariant across normal, bendOffset, and L-shape scenarios', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const EA = { x: 0, y: 0, w: 300, h: 600 };
  const Mid = { x: 500, y: 0, w: 300, h: 600 };
  const EB = { x: 1000, y: 0, w: 300, h: 600 };
  const A = { x: 80, y: 200, w: 140, h: 80 };
  const B = { x: 1080, y: 120, w: 40, h: 360 };

  const assertInvariant = (plan, label) => {
    for (let i = 0; i < plan.mainVerts.length - 1; i++) {
      const p = plan.mainVerts[i], q = plan.mainVerts[i + 1];
      assert.ok(Math.abs(p.x - q.x) <= 0.5 || Math.abs(p.y - q.y) <= 0.5, `${label}: non-orthogonal segment ${i}`);
    }
    if (plan.startSeg) {
      assert.ok(Math.hypot(plan.startSeg[1].x - plan.mainVerts[0].x, plan.startSeg[1].y - plan.mainVerts[0].y) <= 0.5, `${label}: startOverlay gap`);
    }
    if (plan.endSeg) {
      const last = plan.mainVerts[plan.mainVerts.length - 1];
      assert.ok(Math.hypot(plan.endSeg[0].x - last.x, plan.endSeg[0].y - last.y) <= 0.5, `${label}: endOverlay gap`);
    }
  };

  // 1. Nested-to-nested across middle frame with aggressive dy offset must NEVER detach endOverlay
  const p1 = ConnectorGeometry.computeLayout({
    A, B, style: { path: 'elbow', startSide: 'right', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' },
    EA, EB, frameObstacles: [Mid], others: [], nestedEnd: true, bendOffset: { dx: 20, dy: 240 }
  });
  assertInvariant(p1, 'nested-to-nested');
  assert.equal(p1.endSeg[0].y, p1.mainVerts[p1.mainVerts.length - 1].y);

  // 2. 5-point bottom-to-left detour with manual dy=+78 preserves offset AND 0px start/end continuity
  const p2 = ConnectorGeometry.computeLayout({
    A, B, style: { path: 'elbow', startSide: 'bottom', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' },
    EA, EB, frameObstacles: [Mid], others: [], nestedEnd: true, bendOffset: { dx: 0, dy: 78 }
  });
  assertInvariant(p2, 'bottom-to-left-detour');
  assert.equal(p2.mainVerts[1].y, EA.y + EA.h + 16 + 78);

  // 3. interpretManualEdit routes 3-point L-shape resize to endOffset and rigid move to snap-back
  const lData = { mainPts: [{ x: 100, y: 0 }, { x: 100, y: 500 }, { x: 400, y: 500 }], mainBox: [100, 0, 300, 500], sb: 'left' };
  const vEnd = ConnectorGeometry.interpretManualEdit(lData, {
    curBox: { x: 100, y: 0, w: 300, h: 300 },
    curVerts: [{ x: 100, y: 0 }, { x: 100, y: 300 }, { x: 400, y: 300 }],
    curSegs: []
  });
  assert.deepEqual({ kind: vEnd.kind, endOffset: vEnd.endOffset }, { kind: 'ends', endOffset: -200 });

  // 4. CAD-gap split orange line (6 rendered vertices, 4 logical mainPts):
  //    (a) exact echo -> 'none', (b) rigid move -> 'shift', (c) dragging 49px lower half -> 'bend'
  const orangeRendered = [
    { x: 1205, y: -1715 }, { x: 1422, y: -1715 }, { x: 1422, y: -1595 },
    { x: 1422, y: -1587 }, { x: 1422, y: -1538 }, { x: 1639, y: -1538 }
  ];
  const orangeData = {
    mainPts: [{ x: 1205, y: -1715 }, { x: 1422, y: -1715 }, { x: 1422, y: -1538 }, { x: 1639, y: -1538 }],
    renderedVerts: orangeRendered,
    mainBox: [1205, -1715, 434, 178],
    sb: 'left'
  };
  const orangeBox = { x: 1205, y: -1715, w: 434, h: 178 };
  // (a) exact echo -> none
  assert.equal(ConnectorGeometry.interpretManualEdit(orangeData, { curBox: orangeBox, curVerts: orangeRendered, curSegs: [] }).kind, 'none');
  // (b) rigid translation -> whole-route shift (never mistaken for bend)
  const movedOrange = orangeRendered.map(p => ({ x: p.x + 40, y: p.y + 20 }));
  const vMoved = ConnectorGeometry.interpretManualEdit(orangeData, {
    curBox: { x: 1245, y: -1695, w: 434, h: 178 }, curVerts: movedOrange, curSegs: []
  });
  assert.deepEqual({ kind: vMoved.kind, ...vMoved.shift }, { kind: 'shift', dx: 40, dy: 20 });
  // (c) dragging only the 49px lower sub-segment (indices 3 & 4) right by +28px -> extracts dx=+28!
  const draggedLower = orangeRendered.map((p, i) => (i === 3 || i === 4) ? { x: p.x + 28, y: p.y } : p);
  const vOrange = ConnectorGeometry.interpretManualEdit(orangeData, {
    curBox: orangeBox, curVerts: draggedLower, curSegs: []
  });
  assert.deepEqual({ kind: vOrange.kind, dx: vOrange.bendOffset.dx, dy: vOrange.bendOffset.dy }, { kind: 'bend', dx: 28, dy: 0 });
});

test('ConnectorRepository Seam: keeps overlay/leader/echo registries and cleanup strictly synchronized', async () => {
  const cfg = fs.readFileSync(path.join(root, 'src/01-config.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'src/02-store.js'), 'utf8');
  const removed = [];
  const fakeNodes = new Map([
    ['lab-1', { id: 'lab-1', removed: false, remove() { this.removed = true; removed.push(this.id); } }],
    ['ld-1', { id: 'ld-1', removed: false, remove() { this.removed = true; removed.push(this.id); } }],
    ['ov-s', { id: 'ov-s', removed: false, remove() { this.removed = true; removed.push(this.id); } }],
    ['ov-e', { id: 'ov-e', removed: false, remove() { this.removed = true; removed.push(this.id); } }]
  ]);
  const ctx = { figma: { getNodeByIdAsync: async id => fakeNodes.get(id) || null } };
  vm.createContext(ctx);
  vm.runInContext(
    'const INLINE_PLACEHOLDER = "Press Enter to label…";\n' +
    cfg + '\n' + store +
    '\n;this.__exports = { ConnectorRepository, connectorIds, overlayIds, leaderIds, labelIds };',
    ctx
  );
  const { ConnectorRepository, connectorIds, overlayIds, leaderIds, labelIds } = ctx.__exports;
  connectorIds.add('c-1');
  labelIds.add('lab-1');
  ConnectorRepository.registerOverlay('ov-s', 'c-1');
  ConnectorRepository.registerOverlay('ov-e', 'c-1');
  ConnectorRepository.registerLeader('ld-1');
  ConnectorRepository.syncChildren('c-1', { labelId: 'lab-1', leaderId: 'ld-1', startOverlayId: 'ov-s', endOverlayId: 'ov-e' });

  assert.equal(ConnectorRepository.ownerOfOverlay('ov-s'), 'c-1');
  const overlay = {
    id: 'ov-s', parent: { id: 'page' }, visible: true,
    x: 10, y: 20, rotation: 0,
    vectorNetwork: { vertices: [{ x: 0, y: 0 }, { x: 100, y: 0 }] }
  };
  ConnectorRepository.recordOverlayProjection(overlay);
  assert.equal(ConnectorRepository.matchesOverlayProjection(overlay), true);
  const movedOverlay = { ...overlay, y: 35 };
  assert.equal(ConnectorRepository.matchesOverlayProjection(movedOverlay), false);

  // Box drift detection
  assert.equal(ConnectorRepository.hasBoxDrifted({ id: 'c-1', removed: false, x: 100, y: 200, width: 300, height: 500, parent: { type: 'PAGE' } }, { mainBox: [100, 200, 300, 824] }), true);
  assert.equal(ConnectorRepository.hasBoxDrifted({ id: 'c-1', removed: false, x: 100, y: 200, width: 300, height: 824, parent: { type: 'PAGE' } }, { mainBox: [100, 200, 300, 824] }), false);

  ConnectorRepository.noteEndpointDeletion(new Set(['c-1']));
  assert.equal(ConnectorRepository.takeEndpointDeletions().has('c-1'), true);
  assert.equal(ConnectorRepository.takeEndpointDeletions().size, 0);

  const restored = { labelId: 'lab-1', startOverlayId: 'ov-s', endOverlayId: 'ov-e', leaderId: 'ld-1' };
  assert.equal(ConnectorRepository.hasMissingArtifacts('c-1', restored), false);
  assert.equal(ConnectorRepository.hasMissingArtifacts('restored-id', restored), true);

  // Atomic cleanup removes connector + label + leader + both overlays and clears all registries
  ConnectorRepository.cleanupConnectorArtifacts('c-1', null);
  await new Promise(r => setTimeout(r, 10));
  assert.equal(connectorIds.has('c-1'), false);
  assert.equal(ConnectorRepository.hasMissingArtifacts('c-1', restored), true);
  assert.equal(overlayIds.has('ov-s'), false);
  assert.equal(ConnectorRepository.ownerOfOverlay('ov-s'), null);
  assert.equal(leaderIds.has('ld-1'), false);
  assert.deepEqual(removed.sort(), ['lab-1', 'ld-1', 'ov-e', 'ov-s']);
});

test('ConnectorGeometry Seam: a two-point render echo leaves the vector untouched, a real move becomes a shift', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const verts = [{ x: 335, y: 413 }, { x: 655, y: 413 }];
  const data = { mainPts: verts, renderedVerts: verts, mainBox: [335, 413, 320, 0] };
  const live = { curBox: { x: 335, y: 413, w: 320, h: 0 }, curVerts: verts };
  assert.equal(ConnectorGeometry.interpretManualEdit(data, live).kind, 'none');
  assert.equal(ConnectorGeometry.interpretManualEdit(data, {
    ...live, curBox: { ...live.curBox, x: 345 }, curVerts: verts.map(p => ({ ...p, x: p.x + 10 }))
  }).kind, 'shift');
});

test('ConnectorGeometry Seam: a cross-screen channel stays visible and reports its applied offset', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const spec = {
    A: { x: 36, y: 90, w: 70, h: 36 },
    B: { x: 848, y: 460, w: 70, h: 36 },
    EA: { x: 0, y: 0, w: 200, h: 200 },
    EB: { x: 800, y: 300, w: 200, h: 220 },
    frameObstacles: [{ x: 365, y: 195, w: 200, h: 100 }],
    style: { path: 'elbow', startSide: 'right', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' }
  };
  const auto = ConnectorGeometry.computeLayout(spec);
  const baseX = auto.mainVerts[1].x;
  const blocked = ConnectorGeometry.computeLayout({ ...spec, bendOffset: { dx: 431.5 - baseX, dy: 0 } });
  assert.ok(blocked.mainVerts[1].x < 365 || blocked.mainVerts[1].x > 565);
  const limited = ConnectorGeometry.computeLayout({ ...spec, bendOffset: { dx: 186.5 - baseX, dy: 0 } });
  assert.deepEqual({ ...limited.bendOffset }, { dx: limited.mainVerts[1].x - baseX, dy: 0 });
  const moved = ConnectorGeometry.computeLayout({ ...spec, bendOffset: { dx: limited.bendOffset.dx + 10, dy: 0 } });
  assert.equal(moved.mainVerts[1].x, limited.mainVerts[1].x + 10);
  assert.deepEqual(moved.startSeg[1], moved.mainVerts[0]);
  assert.deepEqual(moved.endSeg[0], moved.mainVerts.at(-1));
});

test('ConnectorGeometry Seam: a five-point detour routes its vertical leg outside an intermediate screen', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const A = { x: 670, y: 120, w: 115, h: 90 };
  const B = { x: 400, y: 620, w: 120, h: 90 };
  const spec = {
    A, B, EA: A, EB: B,
    frameObstacles: [{ x: 365, y: 195, w: 200, h: 100 }],
    style: { path: 'elbow', startSide: 'top', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' }
  };
  const auto = ConnectorGeometry.computeLayout(spec);
  assert.equal(auto.mainVerts.length, 5);
  assert.ok(auto.mainVerts[2].x < 365);
  assert.equal(auto.mainVerts[2].x, auto.mainVerts[3].x);
  const edited = ConnectorGeometry.computeLayout({ ...spec, bendOffset: { dx: 22, dy: -30 } });
  assert.ok(edited.mainVerts[2].x < 365);
  assert.equal(edited.mainVerts[2].y, auto.mainVerts[2].y - 30);
});

test('CanvasRenderer Seam: dragging a callout into another frame preserves its canvas position on the owner layer', () => {
  const ownerParent = { id: 'owner-parent', offset: { x: 200, y: 300 }, appendChild(node) {
    node.parent = this;
    node.x = 0;
    node.y = 0;
  } };
  const card = { parent: { id: 'unrelated-frame' }, absoluteTransform: [[1, 0, 471], [0, 1, 622]] };
  const ctx = { parentOffset: parent => parent.offset };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/04-renderer.js'), 'utf8'), ctx);
  ctx.keepCalloutWithOwner(card, { parent: ownerParent });
  assert.equal(card.parent, ownerParent);
  assert.equal(card.x, 271);
  assert.equal(card.y, 322);
});

test('CanvasRenderer Seam: a line dragged over a screen goes back to the layer its ends share, in place', () => {
  const layer = (id, type, parent, offset) => ({ id, type, parent, offset, layoutMode: 'NONE', children: [], appendChild(node) {
    node.parent = this; node.x = 0; node.y = 0;
  } });
  const page = { id: 'page', type: 'PAGE' };
  const board = layer('board', 'FRAME', page, { x: 100, y: 50 });
  const screenA = layer('screenA', 'FRAME', board, { x: 120, y: 60 });
  const screenB = layer('screenB', 'FRAME', board, { x: 900, y: 60 });
  const middle = layer('middle', 'FRAME', board, { x: 500, y: 60 });
  const a = { id: 'a', parent: screenA }, b = { id: 'b', parent: screenB };
  const line = { parent: middle, absoluteTransform: [[1, 0, 480], [0, 1, 300]] };
  const ctx = { parentOffset: p => p.offset || { x: 0, y: 0 }, figma: { currentPage: page } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/04-renderer.js'), 'utf8'), ctx);
  assert.equal(ctx.keepConnectorHome(line, a, b), true);
  assert.equal(line.parent, board);
  assert.deepEqual([line.x, line.y], [380, 250]);
  assert.equal(ctx.keepConnectorHome(line, a, b), false);   // already home → untouched
});

test('endpoint lifecycle seam: deleting a known endpoint removes its connector when no replacement exists', async () => {
  const line = { id: 'connector' };
  const endpoint = { id: 'live-end' };
  const data = { from: 'missing-end', to: endpoint.id };
  const removed = [];
  const ctx = { alive: Boolean, box: () => ({}), orphanIds: new Set(),
    writeData: () => {}, setTimeout: () => {}
  };
  vm.createContext(ctx);
  const controller = fs.readFileSync(path.join(root, 'src/07-controller.js'), 'utf8');
  vm.runInContext(controller.slice(0, controller.indexOf('// ---------- connector ops ----------')), ctx);
  ctx.relocate = () => null;
  ctx.removeConnector = (node, saved) => removed.push([node, saved]);
  ctx.setConnectorHidden = async () => {};
  await ctx.handleMissing(line, data, null, endpoint, true);
  assert.deepEqual(removed, [[line, data]]);
  assert.equal(data.orphanSince, undefined);
});

test('ConnectorGeometry Seam: whole-object vertical drags preserve both split-Z routes and slide along their endpoint edges', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const startScreen = { x: 898, y: -1831, w: 307, h: 634 };
  const middle = { x: 1639, y: -1859, w: 307, h: 634 };
  const endScreen = { x: 2219, y: -1859, w: 307, h: 634 };
  const style = { path: 'elbow', startSide: 'right', endSide: 'left', routing: 'direct', layerOrder: 'behind', radius: 8, width: 2 };
  const cases = [
    { A: { x: 969, y: -1754, w: 152, h: 77 }, B: middle, EB: middle, frameObstacles: [], slotBOff: 4, direction: 20 },
    { A: { x: 969, y: -1630, w: 152, h: 77 }, B: { x: 2289, y: -1781, w: 35, h: 502 }, EB: endScreen, frameObstacles: [middle], direction: -20 }
  ];
  for (const { direction, ...fixture } of cases) {
    const spec = { ...fixture, style, EA: startScreen };
    const initial = ConnectorGeometry.computeLayout(spec);
    assert.equal(initial.mainVerts.length, 4);
    const [start, , , end] = initial.mainVerts;
    const crosses = [{ x: start.x + 8, y: start.y + 26 }, { x: end.x - 8, y: start.y + 26 }];
    const withCrossing = { ...spec, others: [crosses] };
    const base = ConnectorGeometry.computeLayout(withCrossing);
    assert.equal(base.network.vertices.length, 6);
    const move = (plan, shift) => ConnectorGeometry.interpretManualEdit({
      mainPts: plan.mainVerts, renderedVerts: plan.network.vertices, mainBox: plan.mainBox,
      applied: { shift: plan.shift }
    }, {
      curBox: { x: plan.minX, y: plan.minY + shift, w: plan.mainBox[2], h: plan.mainBox[3] },
      curVerts: plan.network.vertices.map(p => ({ x: p.x, y: p.y + shift }))
    });

    const edit = move(base, direction);
    assert.equal(edit.kind, 'shift');
    const adjusted = ConnectorGeometry.computeLayout({ ...withCrossing, shift: edit.shift });
    assert.deepEqual({ ...adjusted.shift }, { dx: 0, dy: direction });
    assert.equal(adjusted.mainVerts.length, 4);
    assert.deepEqual(Array.from(adjusted.mainVerts, p => [p.x, p.y]),
      Array.from(base.mainVerts, p => [p.x, p.y + direction]));
    assert.deepEqual(adjusted.startSeg[1], adjusted.mainVerts[0]);
    if (base.endSeg) assert.deepEqual(adjusted.endSeg[0], adjusted.mainVerts.at(-1));
    assert.equal(adjusted.network.vertices.length, 6);
    assert.deepEqual({ ...move(adjusted, -direction).shift }, { dx: 0, dy: 0 });

    const clamped = ConnectorGeometry.computeLayout({ ...withCrossing, shift: move(base, 500).shift });
    assert.equal(clamped.mainVerts[0].y, fixture.A.y + fixture.A.h);
    assert.equal(clamped.mainVerts.length, 4);
    // Reversing from the limit responds at once: edits build on what was applied, not the overshoot.
    const back = ConnectorGeometry.computeLayout({ ...withCrossing, shift: move(clamped, -8).shift });
    assert.equal(back.mainVerts[0].y, fixture.A.y + fixture.A.h - 8);
  }
});

test('ConnectorGeometry Seam: diagonal drags keep both components and reflected vectors must rebuild', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const mainPts = [{ x: 1205, y: -1715 }, { x: 1317, y: -1715 }, { x: 1317, y: -1538 }, { x: 1639, y: -1538 }];
  const previous = { mainPts, renderedVerts: mainPts, mainBox: [1205, -1715, 434, 178] };
  const curBox = { x: 1219, y: -1673, w: 434, h: 177.5 };
  const curVerts = mainPts.map(p => ({ x: p.x + 14, y: p.y + 42 }));
  const edit = ConnectorGeometry.interpretManualEdit(previous, { curBox, curVerts });
  assert.deepEqual({ kind: edit.kind, ...edit.shift }, { kind: 'shift', dx: 14, dy: 42 });
  const shortMove = ConnectorGeometry.interpretManualEdit(previous, {
    curBox: { ...curBox, x: 1218, y: -1691 },
    curVerts: mainPts.map(p => ({ x: p.x + 13, y: p.y + 24 }))
  });
  assert.deepEqual({ kind: shortMove.kind, ...shortMove.shift }, { kind: 'shift', dx: 13, dy: 24 });
  const unchanged = { x: 1205, y: -1715, w: 434, h: 178 };
  assert.equal(ConnectorGeometry.interpretManualEdit(previous, {
    curBox: unchanged, curVerts: mainPts, transformDistorted: true
  }).kind, 'snap-back');
});

test('CanvasRenderer Seam: projecting a flipped vector restores its positive axis and absolute endpoint', () => {
  const cfg = fs.readFileSync(path.join(root, 'src/01-config.js'), 'utf8');
  const store = fs.readFileSync(path.join(root, 'src/02-store.js'), 'utf8');
  const renderer = fs.readFileSync(path.join(root, 'src/04-renderer.js'), 'utf8');
  const ctx = vm.createContext({ figma: {} });
  vm.runInContext('const INLINE_PLACEHOLDER = "";\n' + cfg + '\n' + store + '\n' + renderer, ctx);
  const vector = { x: 1205, y: -1591.5, parent: { type: 'PAGE' }, relativeTransform: [[1, 0, 1205], [0, -1, -1591.5]] };
  assert.equal(vm.runInContext('ConnectorRepository', ctx).hasBoxDrifted(
    { ...vector, width: 1014, height: 61.5 }, { mainBox: [1205, -1591.5, 1014, 61.5] }
  ), true);
  ctx.placeVectorAt(vector, 1205, -1591.5);
  const [, [s, sy, y]] = vector.relativeTransform;
  assert.equal(s, 0);
  assert.equal(sy, 1);
  assert.equal(y + sy * 61.5, -1530);
});

test('ConnectorGeometry Seam: a manual landing slide does not change the slot offset peers compare against', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const spec = {
    A: { x: 0, y: 0, w: 100, h: 100 }, B: { x: 400, y: 200, w: 100, h: 600 },
    style: { path: 'elbow', startSide: 'right', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' },
    frameObstacles: [], others: [], slotAOff: 0, slotBOff: -4
  };
  const slid = ConnectorGeometry.computeLayout({ ...spec, endOffset: -271 });
  // The landing point really moved, but the shared slot stays where the side's slot order put it.
  assert.equal(slid.endOffset, -271);
  assert.equal(slid.o3, -4);
  assert.equal(slid.o0, 0);
});

test('ConnectorGeometry Seam: a whole-route move keeps whatever fits for every route shape', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const style = (startSide, endSide) => ({ path: 'elbow', startSide, endSide, width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' });
  const A = { x: 0, y: 0, w: 100, h: 100 };
  const pts = (spec, shift) => {
    const plan = ConnectorGeometry.computeLayout({ ...spec, frameObstacles: [], others: [], shift });
    return { verts: Array.from(plan.mainVerts, p => [p.x, p.y]), shift: plan.shift && { ...plan.shift } };
  };
  const diagonal = { dx: 15, dy: -25 };
  const cases = [
    // Horizontal Z: the stem takes dx, the run height takes dy, both ends slide along their sides.
    { name: 'horizontal Z', spec: { A, B: { x: 400, y: 150, w: 100, h: 100 }, style: style('right', 'left') },
      moved: [[100, 25], [265, 25], [265, 175], [400, 175]], applied: diagonal },
    // Vertical Z (stacked screens) mirrors it.
    { name: 'vertical Z', spec: { A, B: { x: 150, y: 400, w: 100, h: 100 }, style: style('bottom', 'top') },
      moved: [[65, 100], [65, 225], [215, 225], [215, 400]], applied: diagonal },
    // L: the start slides along its right side, the landing point along the top side.
    { name: 'L', spec: { A, B: { x: 300, y: 250, w: 100, h: 100 }, style: style('right', 'top') },
      moved: [[100, 25], [365, 25], [365, 250]], applied: diagonal },
    // Straight: only the part across the line fits.
    { name: 'straight', spec: { A, B: { x: 400, y: 0, w: 100, h: 100 }, style: style('right', 'left') },
      moved: [[100, 25], [400, 25]], applied: { dx: 0, dy: -25 } },
    // U detour: the channel can only rise until its stubs reach their 4px minimum.
    { name: 'U detour', spec: { A, B: { x: 400, y: 0, w: 100, h: 100 }, style: style('bottom', 'bottom') },
      moved: [[65, 100], [65, 104], [465, 104], [465, 100]], applied: { dx: 15, dy: -12 } }
  ];
  for (const { name, spec, moved, applied } of cases) {
    const got = pts(spec, diagonal);
    assert.deepEqual(got.verts, moved, name);
    assert.deepEqual(got.shift, applied, name);
  }
  // Each end stops at the end of its side; the rest of the route keeps its shape.
  const hZ = cases[0].spec;
  assert.deepEqual(pts(hZ, { dx: 0, dy: 500 }), { verts: [[100, 100], [250, 100], [250, 250], [400, 250]], shift: { dx: 0, dy: 50 } });
  // The earlier vertical-only adjustment still reads as a shift.
  assert.deepEqual(Array.from(ConnectorGeometry.computeLayout({ ...hZ, frameObstacles: [], others: [], verticalOffset: 20 }).mainVerts, p => [p.x, p.y]),
    [[100, 70], [250, 70], [250, 220], [400, 220]]);
});

test('ConnectorGeometry Seam: only rotation or mirroring snaps back; a 1px nudge is a move', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const mainPts = [{ x: 100, y: 50 }, { x: 250, y: 50 }, { x: 250, y: 200 }, { x: 400, y: 200 }];
  const data = { mainPts, renderedVerts: mainPts, mainBox: [100, 50, 300, 150], applied: { shift: { dx: 5, dy: 0 } } };
  const nudged = ConnectorGeometry.interpretManualEdit(data, {
    curBox: { x: 100, y: 51, w: 300, h: 150 }, curVerts: mainPts.map(p => ({ x: p.x, y: p.y + 1 }))
  });
  // Builds on the applied shift, so repeated nudges accumulate.
  assert.deepEqual({ kind: nudged.kind, ...nudged.shift }, { kind: 'shift', dx: 5, dy: 1 });
  assert.equal(ConnectorGeometry.interpretManualEdit(data, {
    curBox: { x: 100, y: 50, w: 300, h: 150 }, curVerts: mainPts, transformDistorted: true
  }).kind, 'snap-back');
});

test('ConnectorGeometry Seam: dragging the top or bottom edge of a Z moves only the run on that edge', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const spec = {
    A: { x: 0, y: 0, w: 100, h: 100 }, B: { x: 400, y: 150, w: 100, h: 100 },
    style: { path: 'elbow', startSide: 'right', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' },
    frameObstacles: [], others: []
  };
  const base = ConnectorGeometry.computeLayout(spec);
  const verts = Array.from(base.mainVerts, p => ({ x: p.x, y: p.y }));
  const data = { mainPts: verts, renderedVerts: verts, mainBox: base.mainBox, sa: 'right', sb: 'left' };
  // Figma's edge resize: points on the dragged top edge move, points on the bottom edge stay.
  const topDown = ConnectorGeometry.interpretManualEdit(data, {
    curBox: { x: 100, y: 70, w: 300, h: 130 }, curVerts: verts.map(p => ({ x: p.x, y: p.y === 50 ? 70 : p.y }))
  });
  assert.deepEqual({ kind: topDown.kind, s: topDown.startOffset, e: topDown.endOffset }, { kind: 'ends', s: 20, e: 0 });
  const moved = ConnectorGeometry.computeLayout({ ...spec, startOffset: topDown.startOffset, endOffset: topDown.endOffset });
  assert.deepEqual(Array.from(moved.mainVerts, p => [p.x, p.y]), [[100, 70], [250, 70], [250, 200], [400, 200]]);
  const bottomUp = ConnectorGeometry.interpretManualEdit(data, {
    curBox: { x: 100, y: 50, w: 300, h: 120 }, curVerts: verts.map(p => ({ x: p.x, y: p.y === 200 ? 170 : p.y }))
  });
  assert.deepEqual({ kind: bottomUp.kind, s: bottomUp.startOffset, e: bottomUp.endOffset }, { kind: 'ends', s: 0, e: -30 });
  // The anchor stays 16px inside its side.
  const far = ConnectorGeometry.computeLayout({ ...spec, startOffset: 500 });
  assert.deepEqual([far.mainVerts[0].x, far.mainVerts[0].y, far.startOffset], [100, 84, 34]);
});

test('ConnectorGeometry Seam: a live whole-route drag follows the pointer although Figma re-applies its drag offset', () => {
  const { ConnectorGeometry } = loadRoutingModule();
  const spec = {
    A: { x: 0, y: 0, w: 100, h: 100 }, B: { x: 400, y: 150, w: 100, h: 100 },
    style: { path: 'elbow', startSide: 'right', endSide: 'left', width: 2, radius: 8, routing: 'direct', layerOrder: 'behind' },
    frameObstacles: [], others: []
  };
  const layout = shift => ConnectorGeometry.computeLayout({ ...spec, shift });
  const pts = plan => Array.from(plan.mainVerts, p => ({ x: p.x, y: p.y }));
  // Figma moves the layer to "origin at gesture start + pointer delta", carrying whatever we drew.
  let plan = layout(null), applied = null, lag = null;
  const gestureStart = { x: plan.mainBox[0], y: plan.mainBox[1] };
  const figmaDrag = (pointer, from = gestureStart) => {
    const box = { x: from.x + pointer, y: from.y, w: plan.mainBox[2], h: plan.mainBox[3] };
    const offset = box.x - plan.mainBox[0];
    const edit = ConnectorGeometry.interpretManualEdit(
      { mainPts: pts(plan), renderedVerts: pts(plan), mainBox: plan.mainBox, sa: 'right', sb: 'left', applied: { shift: applied } },
      { curBox: box, curVerts: pts(plan).map(p => ({ x: p.x + offset, y: p.y })), lag });
    assert.equal(edit.kind, 'shift');
    plan = layout(edit.shift);
    applied = plan.shift;
    lag = { x: box.x - plan.mainBox[0], y: box.y - plan.mainBox[1] };
  };
  // Dragging right only moves the stem, so the layer's origin stays put after each redraw.
  figmaDrag(20);
  figmaDrag(30);
  assert.deepEqual({ ...applied }, { dx: 30, dy: 0 });   // not 50: the 20 already applied is not counted twice
  // A new gesture starts from what we drew last.
  figmaDrag(5, { x: plan.mainBox[0], y: plan.mainBox[1] });
  assert.deepEqual({ ...applied }, { dx: 35, dy: 0 });
});

function loadAgentApi() {
  const cfg = fs.readFileSync(path.join(root, 'src/01-config.js'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'src/08-api.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(cfg + '\n' + api.slice(0, api.indexOf('const FreeflowAPI')) +
    '\n;this.__exports = { ffCheck, ffStyle, FF_OPTIONS, FF_LINE_OPTS };', ctx);
  return ctx.__exports;
}

test('Agent API Seam: options are checked and errors name the allowed values', () => {
  const { ffCheck, FF_LINE_OPTS } = loadAgentApi();
  const ok = { color: 'green', dashed: true, path: 'curved', startSide: 'top', endCap: 'NONE', width: 2, label: 'Yes', labelStyle: 'block', labelPos: 'right', preset: 'branch' };
  assert.equal(ffCheck('connect', ok, FF_LINE_OPTS), ok);
  assert.deepEqual({ ...ffCheck('connect', undefined, FF_LINE_OPTS) }, {});
  assert.throws(() => ffCheck('connect', { startside: 'top' }, FF_LINE_OPTS), /unknown option "startside"\. Allowed: .*startSide/);
  assert.throws(() => ffCheck('connect', { color: 'purple' }, FF_LINE_OPTS), /"color" must be orange · green · red · blue · grey or #RRGGBB/);
  assert.throws(() => ffCheck('connect', { path: 'zigzag' }, FF_LINE_OPTS), /must be one of elbow · curved · straight/);
  assert.throws(() => ffCheck('connect', { labelStyle: 'branch' }, FF_LINE_OPTS), /Use FF\.diamond\(line, question\)/);
  assert.throws(() => ffCheck('connect', { dashed: 'yes' }, FF_LINE_OPTS), /must be true or false/);
  assert.throws(() => ffCheck('connect', { width: 0 }, FF_LINE_OPTS), /from 0\.5 to 20/);
  assert.throws(() => ffCheck('connect', { preset: 'Fancy' }, FF_LINE_OPTS), /Primary · Branch · Subtle · Success · Error/);
  assert.throws(() => ffCheck('branch', { dashed: true }, ['color']), /Allowed: color/);
  assert.throws(() => ffCheck('connect', 'green', FF_LINE_OPTS), /options must be an object/);
});

test('Agent API Seam: a preset sets the line, explicit options win over it', () => {
  const { ffStyle } = loadAgentApi();
  const st = ffStyle({ labelStyle: 'block' }, { preset: 'Subtle', dashed: false, color: 'red' });
  assert.equal(st.width, 1.5);
  assert.equal(st.dashed, false);
  assert.equal(st.color, '#FF3B30');
  assert.equal(st.tone, '#FF3B30');
  assert.equal(st.labelStyle, 'block');
});

test('Agent API docs: every method and option is documented', () => {
  const { FF_OPTIONS } = loadAgentApi();
  const doc = fs.readFileSync(path.join(root, 'skill/figma-freeconnect/references/agent-api.md'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'src/08-api.js'), 'utf8');
  const body = api.slice(api.indexOf('const FreeflowAPI'));
  const methods = [...body.matchAll(/^  (?:async )?(\w+)\(/gm)].map(m => m[1]);
  assert.ok(methods.length >= 12);
  for (const m of methods) assert.ok(doc.includes('`' + m + '('), 'missing method in docs: ' + m);
  for (const k of Object.keys(FF_OPTIONS)) assert.ok(doc.includes('`' + k + '`'), 'missing option in docs: ' + k);
});
