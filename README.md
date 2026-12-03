# Freeflow

Free Autoflow-style flow connectors for Figma, with chips, decision diamonds and frame-aware routing.

Select an object, Shift-click the next one, and Freeflow draws an arrow between them. You can draw as many as you like, and it needs no account or network access. Connectors, labels and decision diamonds are ordinary Figma layers: they stay editable after the plugin closes and follow their objects whenever Freeflow is open.

The styling matches the flow annotations in the Tapo Design Toolkit: the orange transition line, the IF chip, and the Decision Card · 判断卡片.

---

## Contents

- [Install](#install)
- [Drawing connectors](#drawing-connectors)
- [Styling a line](#styling-a-line)
- [Labels](#labels)
- [Decision diamonds](#decision-diamonds)
- [Panel and menu commands](#panel-and-menu-commands)
- [Keyboard control with Hammerspoon](#keyboard-control-with-hammerspoon)
- [How lines are routed](#how-lines-are-routed)
- [Scripting Freeflow (API mode)](#scripting-freeflow-api-mode)
- [Conventions for flow diagrams](#conventions-for-flow-diagrams)
- [Troubleshooting](#troubleshooting)
- [Files](#files)

---

## Install

You need the Figma desktop app. Installing is a one-time step.

1. Clone or download this repo somewhere permanent, e.g. `~/Figma Plugins/freeflow`.
2. In Figma desktop, open any design file.
3. Open the main menu and choose **Plugins → Development → Import plugin from manifest…**
4. Pick `manifest.json` from this folder.
5. Run it from **Plugins → Development → Freeflow**, or search "Freeflow" in quick actions (⌘/Ctrl + /).

Your settings are remembered between sessions.

---

## Drawing connectors

| To | Do this |
|---|---|
| Connect two objects | Click an object, then **Shift-click** the next one. The arrow is drawn right away. Keep Shift-clicking to chain more. |
| Connect a part inside a screen | Select the button or row (⌘-click to reach it), press **Link** in the panel header (or run **Plugins → Freeflow → Link from selection**), then click the target. Shift isn't needed, so Figma's selection-depth rules can't swallow the click. |
| Connect several at once | Select them in order and click **Connect selected**. Choose chain (`A → B → C`, in the order you clicked) or fan (`A → B, A → C`, out from the first object). |
| Turn Shift-click off | Use the **On/Off** pill in the header. Shift-click then selects normally, and connectors still follow their objects. |

- Lines start from the **right** side of the first object and end on the **left** side of the second. Use the **Start / End** pickers to change a side, or pick **A** (Auto).
- Right after you draw a line, it stays editable while its two objects are still selected. Change Start / End or any style and it redraws.
- If both objects sit in the same Section or plain (non-auto-layout) Frame, the connector goes inside it so it moves with the group. Otherwise it goes on the page.
- Deleting an object removes its connectors too.

---

## Styling a line

Select one or more connectors, or their labels. Any change in the panel applies to them right away.

| Option | Values | Default |
|---|---|---|
| Path | Elbow (with corner radius) · Curved · Straight | Elbow |
| Color | see the table below | Orange |
| Line | Solid · Dotted (Toolkit 4/4 dash) | Dotted |
| Width | px | `2` |
| End caps | None · Arrow · Triangle · Circle · Diamond · Round | None → Arrow |
| Start / End side | Auto · Top · Right · Bottom · Left | Right → Left |

**Colors** (from the Toolkit's flow annotations):

| Name | Hex | Typical use |
|---|---|---|
| Orange | `#FF9500` | Transitions (the default) |
| Green | `#34C759` | Yes |
| Red | `#FF3B30` | No |
| Blue | `#4657A4` | The IF chip color |
| Grey | `#9EA3AB` | Secondary paths |

When you select a line, a toolbar also appears on the canvas, under the label pills. It has the color swatches and a **Dotted** toggle. A swatch recolors the whole element: the line, its chip or card tag, and any diamond it runs into.

---

## Labels

Click a line and three pills appear on it:

- **Chip:** a small pill on the line, like `Yes`, `Tap Save` or `Auto`.
- **Block statement:** a dark IF decision card, with an `IF` tag and the label as its question.
- **Diamond statement:** splits the line with a decision diamond. See [Decision diamonds](#decision-diamonds).

Click a pill to add a label in that style. Its text is selected, so press **Enter** and type. On a line that already has a label, the pills switch its style. You can also type in the panel's **Label** field, or edit the text right on the canvas, which is kept.

- **Position:** chips start centered on the line. Move them left or right with the position control, or drag them, and Freeflow remembers which side of the line you dropped them on.
- **Blocks stay put:** a block statement is centered on the line when it's created or switched to Block. After that, moving the block or the connected objects never snaps it back. Switch it to Chip and back to re-center it.
- Labels grow upward as the text wraps, so they never spill over the line below.
- Labels and the on-canvas pills are Groups wrapping an auto-layout frame, so no frame names show above them.

---

## Decision diamonds

The **Diamond statement** pill splits a line at that spot. A small decision diamond goes on the line (A → ◆ → B), and a block statement sits on top of it as the question. Its text is selected, so press **Enter** and type.

**Diamond points:**

| Point | Used for |
|---|---|
| Left | The way in |
| Right | The main way out |
| Bottom | Branches |
| Top | The question card, or a third way out |

- **Branching:** select the ◆, then **Shift-click** another line, and that line now starts at the diamond. Or select the ◆ and Shift-click an object to draw a new branch. A plain click on a line just selects it.
- **Lines are folded in:** other lines that leave the same source, or run through that spot, are rerouted to branch from the diamond's bottom point.
- **Best path:** the diamond tries every way its outgoing lines could use its points, and keeps the one with no crossings or overlaps, then the shortest. It uses right and bottom for one or two lines, and top, right and bottom for three. When a line uses the top point, the question card moves to the left of the diamond. It checks again when you link lines or move things.
- **Capacity:** a diamond has three ways out. With all three in use, Freeflow won't draw another and shows **"All connections full"**.
- **Every line is its own connector.** Click any line in or out of a diamond to give it a chip, e.g. Yes / No.
- **Moving and deleting:** the card moves with the diamond. Deleting the diamond deletes its card and every attached line, chips included.
- **Deleted the card by accident?** Click its diamond. The card comes back on top with its last question and the diamond's color.

---

## Panel and menu commands

**Panel**

| Control | What it does |
|---|---|
| **On/Off** | Turns Shift-click connecting on or off |
| **Link** | Connects the selected sub-part to the next thing you click |
| **Connect selected** | Connects the selection as a chain or a fan |
| **Reverse** | Flips the direction of the selected connectors |
| **Delete** | Deletes the selected connectors, and any connectors attached to selected objects |
| **Select all** | Selects every connector |
| **Refresh** | Redraws every connector |
| Chevron | Collapses the panel to a small bar that keeps a quick Connect button. Hover the bar to see the status. |

**Plugins → Freeflow menu**

| Command | What it does |
|---|---|
| Open Freeflow | Opens the panel |
| Link from selection | Same as the **Link** button |
| Toggle Shift-click connect | Same as the **On/Off** pill |
| Refresh all connectors | Redraws every connector on the page |

When a connector is selected, an **Edit with Freeflow** button shows in Figma's right sidebar.

---

## Keyboard control with Hammerspoon

A Figma plugin can't register global shortcuts, so this repo includes two optional [Hammerspoon](https://www.hammerspoon.org/) scripts (macOS only) that add them.

| Keys | Does | Script |
|---|---|---|
| ⌥` | Turns Shift-click connecting on or off while Figma is in front | `freeflow-toggle.lua` |
| ← → ↑ ↓ | Sets the selected line's start side | `freeflow-arrows.lua` |
| Shift + ← → ↑ ↓ | Sets the selected line's end side | `freeflow-arrows.lua` |
| Hold ⌥ and click another layer | Moves the line's end there. Keep holding to try others. | `freeflow-arrows.lua` |

The arrow keys only take over while Freeflow is open and a line is selected (or you just drew one). When nothing is selected, Freeflow is closed, or you're typing in a field, they nudge and type as usual.

### Setup

1. Install [Hammerspoon](https://www.hammerspoon.org/) and give it **Accessibility** permission (System Settings → Privacy & Security → Accessibility).
2. Copy `freeflow-toggle.lua` and `freeflow-arrows.lua` from this repo's `hammerspoon/` folder into `~/.hammerspoon/`.
3. Add these lines to `~/.hammerspoon/init.lua`:

   ```lua
   require("freeflow-toggle")
   require("freeflow-arrows")
   ```

4. Reload Hammerspoon's config (menu bar icon → **Reload Config**).
5. If you earlier added an ⌥` shortcut under System Settings → Keyboard → Keyboard Shortcuts → App Shortcuts, remove it so the two don't both fire.

You can install either script on its own. Just leave out the other `require` line.

### How it works

- **⌥`** runs Freeflow's **Toggle Shift-click connect** command from Figma's menu bar, falling back to Quick actions (⌘/) if the menu item isn't reachable.
- **Arrow keys:** Freeflow's panel connects to a small websocket that Hammerspoon runs on `localhost:8765` and reports whether a line is selected. Only then are arrow presses caught and sent to Freeflow. The server listens on loopback only, so nothing outside your Mac can reach it. If the panel closes, its heartbeat stops and the arrows go back to normal within a few seconds.

---|---|
| ← → ↑ ↓ | Set the start side |
| Shift + ← → ↑ ↓ | Set the end side |
| Hold ⌥ and click another layer | Moves the line's end there. Keep holding to try others. |

To set it up, copy the file to `~/.hammerspoon/` and add `require("freeflow-arrows")` to `init.lua`. Freeflow's panel talks to it over a local-only websocket (`ws://localhost:8765`). When nothing is selected, Freeflow is closed, or you're typing in a field, the arrow keys work normally.

---

## How lines are routed

- Lines attach at the **center of a side**: top, right, bottom or left.
- An elbow line **leaves the frame it starts in by the shortest way**, so a button inside a phone screen runs out of the screen before it bends. It enters the end object's frames the same way.
- It **stays out of other frames**, going around them through the middle of the gaps (24px clear of frame edges). It only goes inside a frame when that frame holds what it's connecting to.
- Lines **don't run on top of each other.** Where two would share a stretch, the newer one runs alongside, 8px over (16px for a third, and so on). Crossing at a right angle is fine.
- **IF cards and diamonds** are obstacles like screens. Other lines' labels are soft obstacles, so lines go around them instead of running over or behind them.
- **Several lines on the same side** of one object get their own points, 8px apart around the side's center, ordered so they don't cross on the way out. A single line stays exactly centered, and diamond points are never spread.
- Curved and straight lines aren't rerouted.
- Connectors follow their objects while the plugin is open. If you move things with it closed, reopen it (it catches up on launch) or run **Refresh all connectors**.

---

## Scripting Freeflow (API mode)

Scripts can draw the same connectors through the Figma Plugin API, from an AI agent (such as Claude through Figma's `use_figma`) or from any plugin code.

Freeflow keeps everything in **shared plugin data** under the `freeflow` namespace, and the whole plugin is one function, `freeflowEngine(FREEFLOW_API)`. Each time Freeflow opens in a file, it saves its own source into that file (`figma.root` shared data `engine.0 … engine.{n-1}`, `engine.n`, `engine.sig`). A script loads that engine and runs it with no UI. Lines it draws are real Freeflow connectors, with the same colors, chips, blocks, diamonds and routing, and they move and restyle like any other once Freeflow is open.

**Requirement:** open Freeflow once in the file (any page) so the engine is saved there.

```js
await figma.setCurrentPageAsync(page);   // the API works on the current page

const n = +figma.root.getSharedPluginData('freeflow', 'engine.n');
if (!n) throw new Error('Open Freeflow once in this file first');
let src = '';
for (let i = 0; i < n; i++) src += figma.root.getSharedPluginData('freeflow', 'engine.' + i);
const FF = eval(src)(true);              // true = API mode: no UI, no listeners

await FF.connect(a, b, { color: 'orange', label: 'Tap Set up' });                          // chip label
await FF.connect(b, c, { color: 'green', dashed: true, labelStyle: 'block', label: 'If storage is on' });
await FF.flow([s1, s2, s3, s4], { color: 'orange' });                                      // chain

const line = await FF.connect(s2, s5);
const { dia } = await FF.diamond(line, 'Has a subscription?', { color: 'blue' });
await FF.branch(dia, await FF.connect(dia, s6, { color: 'green', label: 'Yes' }));

await FF.style(line, { labelPos: 'right' });
await FF.refresh();
```

You can pass nodes or node ID strings.

| Method | Returns |
|---|---|
| `connect(from, to, opts)` | The connector, or `null` if `from` is a diamond with all its points in use |
| `flow(nodes, opts)` | An array of connectors |
| `diamond(line, question, opts)` | `{ dia, blk, text }` |
| `branch(dia, line)` | Makes an existing line start from the diamond |
| `style(line, opts)` | The connector, redrawn |
| `refresh()` | Redraws every connector on the current page |

**Options:** `color` (orange · green · red · blue · grey, or a #hex), `dashed`, `path` (elbow · curved · straight), `startSide` / `endSide` (auto · top · right · bottom · left), `label`, `labelStyle` (chip · block), `labelPos` (left · center · right · top · bottom), `startCap` / `endCap`, `width`, `radius`.

**Notes for scripts:**

- API-drawn connectors default to the orange line with an orange chip, matching the panel default.
- `figma.notify` throws inside some script runners. Freeflow's toasts go through a wrapper that ignores the error.
- Old private plugin data is moved to shared data the first time Freeflow reads it.
- `refresh()` and `branch()` reassign a diamond's points automatically. If you force a branch's start side (for example `top`), skip `refresh()` and redraw that line with `style()`.

---

## Conventions for flow diagrams

The house rules we use for Tapo flows:

- **Orange, dotted, by default.** Use another color only when the diagram calls for it.
- **Chips are labels.** Keep them to short verbs or outcomes (`Tap Save`, `Yes`, `Upload fails`). Use `Auto` for steps that happen without a tap.
- **Start on the tap target.** Connect from the button, row or toggle itself instead of writing "Tap X" on the line.
- **Read left to right.** Lay screens out in one row in flow order, branch screens included, instead of stacking them under the screen they branch from.
- **Dotted lines mark optional paths**, alternatives and edge cases.
- **Decisions are diamonds.** Phrase the question as a short yes/no, like `Region restricted?` or `Success?`.
- **Keep a 402px grid.** Screens, cards and annotations are each 402 wide, with generous spacing so labels have room.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "All connections full" | A diamond has three ways out at most. Add a second diamond on one of the branches, or start the line from a screen instead. |
| Shift-click selects instead of drawing | Shift-click connect is off. Turn it on with the **On/Off** pill, or press ⌥` with the Hammerspoon script. |
| ⌥` or the arrow keys do nothing | Check Hammerspoon has Accessibility permission, the `require` lines are in `init.lua`, and you reloaded its config. For arrows, Freeflow must be open with a line selected. |
| Shift-click on a button inside a screen selects the screen | Use **Link**: select the button (⌘-click), press **Link**, then click the target. |
| Lines are in the wrong place after moving things | Reopen Freeflow, or run **Refresh all connectors**. |
| A branch you routed by hand moved to another point | The diamond reassigned its points after a link or refresh. Set the side again. |
| A line cuts across a screen | Set **Start** and **End** sides by hand, or leave a wider gap between screens. |
| A diamond's question card is gone | Click the diamond to bring it back. |
| A script fails with "Open Freeflow once in this file first" | The engine isn't saved in that file yet. Open Freeflow there once, then run the script again. |

---

## Files

| File | What it is |
|---|---|
| `manifest.json` | Plugin definition |
| `code.js` | Plugin logic (plain JS, no build step) |
| `ui.html` | Panel UI |
| `hammerspoon/freeflow-toggle.lua` | Optional ⌥` toggle for Shift-click connect |
| `hammerspoon/freeflow-arrows.lua` | Optional arrow-key side control |
