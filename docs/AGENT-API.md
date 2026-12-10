# Freeflow Agent API

Use this API to draw, read and change Freeflow flow lines from a script that runs through the Figma Plugin API, for example Claude through Figma's `use_figma`. API lines are the same as lines drawn in the panel. When Freeflow is open, they follow their objects and can be restyled in the panel.

API version: `2` (`FF.version`). For the full contract at runtime, call `FF.describe()`.

## 1. Load the engine

Requirement: someone opened Freeflow in this file at least once. Each time Freeflow opens, it saves its engine into the file. The saved engine is the version that was open last time, so reopen Freeflow after a plugin update.

```js
await figma.setCurrentPageAsync(page);   // the API works on the current page
const n = +figma.root.getSharedPluginData('freeflow', 'engine.n');
if (!n) throw new Error('Open Freeflow once in this file first');
let src = '';
for (let i = 0; i < n; i++) src += figma.root.getSharedPluginData('freeflow', 'engine.' + i);
const FF = eval(src)(true);              // true = API mode: no panel, no listeners
if (FF.version !== '2') throw new Error('Reopen Freeflow in this file to update its engine');
```

You can pass nodes or node ID strings wherever an object, line or ◆ is expected. Return IDs from your script, not nodes.

## 2. Panel words and API words

| Panel | What it is | API |
|---|---|---|
| Line | A connector between two objects | `connect(a, b)` |
| Path: elbow / curved / straight | Line shape | `path: 'elbow' \| 'curved' \| 'straight'` |
| Label | A short tag on a line | `labelStyle: 'chip'` (default) + `label` |
| Condition | An IF card on a line | `labelStyle: 'block'` + `label` |
| Branch (label type menu) | A ◆ with a question: one line in, up to 3 paths out | `diamond(line, question)` |
| Shift-click a ◆ and a line | Makes the line a path out of the ◆ | `branch(diamond, line)` |
| Yes / No / Else … | Path names out of a ◆, each with its own color | `label` on a path out of the ◆ |
| Presets: Primary · Branch · Subtle · Success · Error | Saved line styles | `preset: 'Primary'` |
| Remove (label) | Removes the label | `style(line, { label: '' })` |
| Reverse | Swaps start and end | `reverse(line)` |
| Start / End side | Side the line leaves or enters | `startSide` / `endSide` |
| Retarget an end | Moves an end to another object | `reconnect(line, { to })` |
| Delete | Removes the line and its label | `remove(line)` |

The panel's **Branch** (in the label type menu) is `diamond()` in the API. `branch()` attaches a line to a ◆. The **Branch** preset is only a line style (orange, dashed); it does not add a ◆.

## 3. Recipes

```js
// A simple flow, left to right
const lines = await FF.flow([s1, s2, s3], { label: 'Next' });

// One screen to several (the panel's fan mode)
await FF.fan(home, [settings, profile, help], { preset: 'Subtle' });

// Label vs Condition
await FF.connect(a, b, { label: 'Tap Save' });                                   // chip
await FF.connect(b, c, { labelStyle: 'block', label: 'If storage is on' });      // IF card

// A decision: turn a line into  a → ◆ → b, then add more paths out
const line = await FF.connect(s2, s5);
const { dia } = await FF.diamond(line, 'Has a subscription?', { color: 'blue' });
await FF.connect(dia, s6, { label: 'No' });            // No = red, dashed, automatically
await FF.branch(dia, otherLine);                       // an existing line becomes a path out
await FF.style(dia, { label: 'Signed in?' });          // change the question

// More than 3 outcomes: a ◆ has 3 paths out, so chain a second ◆ on one of them
const plan = await FF.diamond(line2, 'Plan type?');
await FF.connect(plan.dia, sFree, { label: 'Free' });
await FF.connect(plan.dia, sPro, { label: 'Pro' });
const rest = await FF.connect(plan.dia, sTeam, { label: 'Else' });
await FF.diamond(rest, 'Team or Enterprise?');         // rest keeps its "Else" name
// rest now runs into the second ◆, and ◆ → sTeam is drawn for you; add more paths with connect()

// Read before you change
const all = await FF.list();                          // every line and ◆ on the page
const mine = await FF.list({ node: s2 });             // only what touches s2
const info = await FF.get(line);

// Change
await FF.style(line, { path: 'curved', endSide: 'top', labelPos: 'right' });
await FF.reconnect(line, { to: s7 });
await FF.reverse(line);
await FF.remove([line, other]);
```

## 4. Methods

| Method | Returns | Notes |
|---|---|---|
| `connect(from, to, opts?)` | line | If the pair already has a line, it restyles that line and does not add one. |
| `flow(nodes, opts?)` | lines | a→b→c… with the same options. |
| `fan(from, targets, opts?)` | lines | from→each target. |
| `diamond(line, question, opts?)` | `{ dia, blk, text, lines }` | The panel's Branch. Turns the line into in-line + ◆ + out-line. `dia` = the ◆, `blk` = its question card, `lines` = all line IDs at the ◆. `opts`: `color` only. Other lines that leave the same object (or cross that point) also become paths out of the ◆. On a path out of another ◆ it chains: the path keeps its name, the first ◆ keeps its other paths. |
| `branch(diamond, line)` | line | Makes an existing line a path out of the ◆. A new path gets the next free name (Yes → No → Else) and its color. |
| `style(lineOrDiamond, opts)` | node | A line takes every line option. A ◆ takes `color` and `label` (the question). |
| `reconnect(line, { from?, to? })` | line | Moves one or both ends. A new start at a ◆ makes the line a path out of it. |
| `reverse(line)` | line | Swaps start and end. |
| `remove(lineOrLines)` | number | Removes lines with their labels. Checks every ID first, so a bad ID removes nothing. |
| `get(lineOrDiamond)` | info | See section 6. |
| `list({ node?, kind? }?)` | info[] | Lines and ◆ on the current page. `kind`: `'line'` or `'diamond'`. |
| `refresh()` | — | Redraws every line on the current page, for example after you move screens. |
| `describe()` | object | Methods, options with allowed values and defaults, presets, path names. |

## 5. Options

Line options apply to `connect`, `flow`, `fan` and `style`. Later options override earlier ones, so `{ preset: 'Subtle', color: 'red' }` gives a red Subtle line.

| Option | Values | Default |
|---|---|---|
| `preset` | `Primary` · `Branch` · `Subtle` · `Success` · `Error`, or a saved preset (name or id) | — |
| `color` | `orange` · `green` · `red` · `blue` · `grey`, or `#RRGGBB` | orange |
| `dashed` | `true` · `false` | `false` |
| `path` | `elbow` · `curved` · `straight` | `elbow` |
| `startSide` / `endSide` | `auto` · `top` · `right` · `bottom` · `left` | `auto` (shortest) |
| `startCap` / `endCap` | `NONE` · `ROUND` · `ARROW_LINES` · `ARROW_EQUILATERAL` · `CIRCLE_FILLED` · `DIAMOND_FILLED` | `CIRCLE_FILLED` / `ARROW_EQUILATERAL` |
| `width` | 0.5–20 px | 2 |
| `radius` | 0–200 px (elbow corners) | 8 |
| `routing` | `direct` (shortest) · `avoid` (detour around screens in between) | `direct` |
| `layerOrder` | `behind` · `front` (under or above the screens) | `behind` |
| `label` | text; `''` removes the label | none |
| `labelStyle` | `chip` (Label) · `block` (Condition) | `chip` |
| `labelPos` | `left` · `center` · `right` · `top` · `bottom` | `center` |

Other options:

| Option | Used by | Values |
|---|---|---|
| `from` / `to` | `reconnect` | node or id |
| `node` | `list` | node or id: only items attached to it |
| `kind` | `list` | `line` · `diamond` |

Rules that follow the panel:

- Changing `startSide`, `endSide` or `path` clears the designer's manual route adjustments on that line.
- A path out of a ◆ always has a name. `label: ''` puts back its Yes / No / Else name.
- On a path out of a ◆, the names `Yes` · `No` · `Else` · `Success` · `Failed` · `Empty` · `Timeout` also set the path's color and dash, unless you also pass `color`, `dashed` or `preset`.
- A ◆ has 3 ways out: right, bottom and top, one line per point so lines never overlap. A fourth path throws an error. For more outcomes, chain another ◆ on one of its paths with `diamond(path, question)` (see the recipe in section 3).
- `diamond()` on a line that goes into a ◆ throws; use a path out of it.

## 6. What `get` and `list` return

A line:

```js
{ kind: 'line', id, name, from, to, fromName, toName,
  fromDiamond, toDiamond,      // true when that end is a ◆
  label, labelStyle,           // 'chip' | 'block'
  style: { color, dashed, path, startSide, endSide, startCap, endCap, width, radius, routing, layerOrder, labelPos },
  adjusted,                    // the designer moved the route by hand
  hidden }                     // an end is missing; the line is hidden until it comes back
```

A ◆:

```js
{ kind: 'diamond', id, name, question, color, conditionId,
  incoming: [lineId], outgoing: [lineId], freeOutputs }
```

## 7. Errors

Every call checks its options before it changes anything. Errors start with `Freeflow.<method>:` and give the allowed values, for example:

```
Freeflow.connect: unknown option "startside". Allowed: preset, color, dashed, path, startSide, …
Freeflow.connect: "color" must be orange · green · red · blue · grey or #RRGGBB, got "purple"
Freeflow.connect: Branch is not a label style. Use FF.diamond(line, question) to add a ◆.
Freeflow.connect: this ◆ already uses all 3 paths out (right · bottom · top). For more outcomes, chain another ◆ on one of its paths: FF.diamond(path, question)
Freeflow.style: "Frame 12" is not a Freeflow line
```

## 8. Notes

- `figma.notify` throws in some script runners. Freeflow's messages go through a wrapper that ignores that error.
- Lines connect objects. A Freeflow line, label or condition card cannot be an end; a ◆ can.
- Old private plugin data moves to shared data the first time Freeflow reads it.
