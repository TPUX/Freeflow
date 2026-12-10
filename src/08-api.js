// ============================================================================
// Agent API: FreeflowAPI — the same lines, labels and branches as the panel, for scripts and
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
  label: { type: 'string', doc: 'Label text. "" removes the label (a branch path falls back to its Yes/No/Else name).' },
  labelStyle: { enum: ['chip', 'block'], doc: 'chip = Label (short tag); block = Condition (IF card).' },
  labelPos: { enum: ['left', 'center', 'right', 'top', 'bottom'], doc: 'Label position relative to its point on the line.' },
  from: { type: 'node', doc: 'New start object (node or id).' },
  to: { type: 'node', doc: 'New end object (node or id).' },
  node: { type: 'node', doc: 'Only items attached to this object (node or id).' },
  kind: { enum: ['line', 'branch'], doc: 'Only lines or only branches.' },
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
    if (k === 'labelStyle' && v === 'branch') throw new Error('Freeflow.' + method + ': a branch is not a label style. Use FF.branch(line, question) to add a ◆ branch.');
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
  if (!d || !connectorIds.has(c.id)) throw new Error('Freeflow.' + method + ': "' + c.name + '" is not a Freeflow line' + (isDiamond(c) ? ' (it is a ◆ branch)' : ''));
  return { c, d };
}
async function ffBranchNode(method, x) {
  const dia = await ffNode(method, x, 'branch');
  if (!isDiamond(dia)) throw new Error('Freeflow.' + method + ': "' + dia.name + '" is not a ◆ branch');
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
    fromBranch: isDiamond(a), toBranch: isDiamond(b),
    label, labelStyle: st.labelStyle === 'block' ? 'block' : 'chip',
    style: { color: st.color, dashed: !!st.dashed, path: st.path, startSide: st.startSide, endSide: st.endSide, startCap: st.startCap, endCap: st.endCap, width: st.width, radius: st.radius, routing: st.routing, layerOrder: st.layerOrder, labelPos: st.labelPos },
    adjusted: !!(d.bendOffset || d.startOffset || d.endOffset || d.shift || d.verticalOffset),
    hidden: !!d.orphanSince,
  };
}
async function ffBranchInfo(dia) {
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
  return { kind: 'branch', id: dia.id, name: dia.name, question: q === PLACEHOLDER ? '' : q, color: info.tone || null, conditionId: alive(blk) ? blk.id : null, incoming, outgoing, freeOutputs: DIAMOND_OUTS.length - outgoing.length };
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
      concepts: { line: 'A connector between two objects.', chip: 'Label: a short tag on a line (labelStyle "chip").', block: 'Condition: an IF card on a line (labelStyle "block").', branch: '◆ Branch: a diamond with a question; one line in, up to 3 paths out (right · bottom · top).' },
      methods: {
        connect: 'connect(from, to, opts?) → line. Same pair again restyles the existing line.',
        flow: 'flow([a, b, c, …], opts?) → lines a→b→c…',
        fan: 'fan(from, [b, c, …], opts?) → lines from→b, from→c …',
        branch: 'branch(line, question, { color }?) → { branch, condition, text, lines }. Turns a line into in-line + ◆ + out-line.',
        attachToBranch: 'attachToBranch(branch, line) → line. Makes an existing line a path out of the ◆.',
        style: 'style(lineOrBranch, opts) → node. Lines take every line option; a branch takes { color, label } (label = the question).',
        reconnect: 'reconnect(line, { from?, to? }) → line. Moves an end to another object.',
        reverse: 'reverse(line) → line. Swaps start and end.',
        remove: 'remove(lineOrLines) → number of lines removed.',
        get: 'get(lineOrBranch) → info object.',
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
    if (isDiamond(a) && (await diamondOuts(a)).length >= DIAMOND_OUTS.length) throw new Error('Freeflow.connect: this ◆ branch already uses all 3 paths out (right · bottom · top)');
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

  // branch(line, question, opts) adds a ◆. The older form branch(diamond, line) still attaches a line.
  async branch(first, second, opts) {
    scanPage();
    const n = await ffNode('branch', first, 'line');
    if (isDiamond(n)) return this.attachToBranch(n, second);
    const o = ffCheck('branch', opts, ['color']);
    if (second !== undefined && second !== null && typeof second !== 'string') throw new Error('Freeflow.branch: question must be a string');
    const { c, d } = await ffLine('branch', n);
    if (isDiamond(await figma.getNodeByIdAsync(d.from)) || isDiamond(await figma.getNodeByIdAsync(d.to))) throw new Error('Freeflow.branch: this line already starts or ends at a ◆ branch');
    const question = String(second || '').trim();
    if (question) { d.label = question; writeData(c, d); }
    const r = await makeDiamond(c, null);
    if (!r) throw new Error('Freeflow.branch: both ends of the line must exist');
    if (question) await ffSetQuestion(r.dia, question);
    if (o.color) await setDiamondTone(r.dia, ffHex(o.color));
    const info = await ffBranchInfo(r.dia);
    return { branch: r.dia, condition: r.blk, text: r.text, lines: info.incoming.concat(info.outgoing), dia: r.dia, blk: r.blk };
  },
  // Older name for branch(line, question, opts).
  async diamond(line, question, opts) { return this.branch(line, question, opts); },

  async attachToBranch(branch, line) {
    scanPage();
    const dia = await ffBranchNode('attachToBranch', branch);
    const { c, d } = await ffLine('attachToBranch', line);
    if (d.from === dia.id) return c;
    if (d.to === dia.id) throw new Error('Freeflow.attachToBranch: this line is the way into the ◆; attach a line that leaves it');
    if ((await diamondOuts(dia)).length >= DIAMOND_OUTS.length) throw new Error('Freeflow.attachToBranch: this ◆ branch already uses all 3 paths out');
    await linkToDiamond(dia, c);
    return c;
  },

  async style(target, opts) {
    scanPage();
    const n = await ffNode('style', target, 'line or branch');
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
    if (o.from && isDiamond(a)) {   // a new start at a ◆ = a path out of the branch
      if (o.to) { d.to = b.id; delete d.fb; writeData(c, d); }
      return this.attachToBranch(a, c);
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
    const n = await ffNode('get', target, 'line or branch');
    if (isDiamond(n)) return ffBranchInfo(n);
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
      if (o.kind !== 'branch') lines.push(await ffLineInfo(c));
    }
    const out = lines;
    if (o.kind !== 'line') {
      for (const id of diamondIds) {
        const dia = await figma.getNodeByIdAsync(id);
        if (!alive(dia)) continue;
        const info = await ffBranchInfo(dia);
        if (!only || only === dia.id || info.incoming.concat(info.outgoing).some(lid => touching.has(lid))) out.push(info);
      }
    }
    return out;
  },

  async refresh() { scanPage(); return refreshAll(true); },
};

if (!FREEFLOW_API) init().catch(err => { console.error(err); figma.closePlugin('Freeflow failed to start: ' + err.message); });
return FreeflowAPI;
