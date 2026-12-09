// Freeflow — a free, unlimited flow-connector plugin for Figma (Autoflow-style).
// Select an object, Shift-click the next one, and an arrow is drawn between them.
// Connectors follow their endpoints while the plugin is open.

const KEY = 'freeflow';            // pluginData on connector vectors (JSON)
const LABEL_KEY = 'freeflowLabel'; // pluginData on label frames (connector id)
const OVERLAY_KEY = 'freeflowOverlay'; // pluginData on front-layer inner end segments (connector id)
const LABEL_FONT = { family: 'Inter', style: 'Medium' };
const LABEL_BOLD = { family: 'Inter', style: 'Semi Bold' };
const TIP_KEY = 'freeflowTip';      // pluginData on the canvas tooltip (label style picker)
const DIAMOND_KEY = 'freeflowDiamond';   // pluginData on a decision diamond (JSON: block id, last x/y)
const BLOCK_FOR_KEY = 'freeflowBlockFor'; // pluginData on a diamond's block statement (diamond id)
// Label styling — matches the IF decision chip / card in the Tapo Design Toolkit.
const CHIP_FILL = { r: 0x2E / 255, g: 0x43 / 255, b: 0x6B / 255 };
const CHIP_STROKE = { r: 0x46 / 255, g: 0x57 / 255, b: 0xA4 / 255 };
const BLOCK_FILL = { r: 0x1D / 255, g: 0x25 / 255, b: 0x29 / 255 };
const WHITE = { r: 1, g: 1, b: 1 };
// IF statements (block + diamond statements) match the Toolkit Decision Card · 判断卡片
// (.Annotation/Flow/Decision Card): dark card, white question, colored IF tag.
// Default tag = the card's Orange 橙色 variant (golden #ED9E00).
const IF_TAG = '#ED9E00';
const IF_STROKE = { r: 0xED / 255, g: 0x9E / 255, b: 0 };   // default diamond outline
// Tag colors per Toolkit variant; any other flow color uses the same 40% fill + solid outline rule.
function ifTagColors(tone) {
  const t = (!tone || tone.toUpperCase() === String(DEFAULTS.tone).toUpperCase()) ? IF_TAG : tone.toUpperCase();
  if (t === '#4657A4') return { fill: { color: CHIP_FILL, opacity: 1 }, stroke: { color: CHIP_STROKE, opacity: 1 } };   // Blue 蓝色
  if (t === '#9EA3AB') return { fill: { color: WHITE, opacity: 0.24 }, stroke: { color: WHITE, opacity: 0.5 } };       // Grey 灰色
  const c = hexToRgb(t === '#FF3B30' ? '#EB2F45' : t);                                                                    // Red 红色 → card red
  return { fill: { color: c, opacity: 0.4 }, stroke: { color: c, opacity: 1 } };
}
const BLOCK_WIDTH = 240;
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
// Chip colors for a tone: border = the tone, fill = the tone deepened toward the dark card.
function toneColors(tone) {
  if (!tone || tone.toUpperCase() === '#4657A4') return { fill: CHIP_FILL, stroke: CHIP_STROKE };
  const c = hexToRgb(tone);
  return { fill: mixRgb(c, { r: 0x1D / 255, g: 0x25 / 255, b: 0x29 / 255 }, 0.55), stroke: c };
}
function applyTone(lab, tone) {
  const tc = toneColors(tone);
  const inner = lab && lab.type === 'GROUP' ? lab.children[0] : lab;
  if (!inner) return;
  const isBlock = inner.name === 'Block' || inner.name === 'Label · Block';
  const chip = isBlock ? inner.findOne(n => n.name === 'Tag') : inner;
  if (!chip) return;
  if (isBlock) {
    const ic = ifTagColors(tone);   // Toolkit Decision Card tag variants
    setPaints(chip, 'fills', [{ type: 'SOLID', color: ic.fill.color, opacity: ic.fill.opacity }]);
    setPaints(chip, 'strokes', [{ type: 'SOLID', color: ic.stroke.color, opacity: ic.stroke.opacity }]);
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
const RENDER_VERSION = 26;   // 26: preserve manual channel bendOffset on resize/vector edit & self-heal split-Z overlays
const SAFE_CAPS = ['NONE', 'ROUND', 'SQUARE', 'ARROW_LINES', 'ARROW_EQUILATERAL'];

