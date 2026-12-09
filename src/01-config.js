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
const RENDER_VERSION = 35;   // 35: raise Callout Leader proximity thresholds (36px Condition / 48px Branch) to prevent stubby leaders
const SAFE_CAPS = ['NONE', 'ROUND', 'SQUARE', 'ARROW_LINES', 'ARROW_EQUILATERAL'];

