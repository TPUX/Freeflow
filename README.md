<h1 align="center">
  <img src="./assets/readme/hero.gif" width="100%" alt="Freeflow, flow arrows for Figma: a Sign in button connects to a “Signed in?” decision, with a green Yes path to Home and a red dashed No path to Error">
</h1>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

Shift-click two screens and Freeflow draws a clean arrow between them. Label it, turn it into a ◆ decision, and keep moving screens: the lines follow and stay out of the way.

Free, unlimited, no account or network. Every line, label and ◆ is an ordinary Figma layer, so it stays editable after the plugin closes.

<p align="center">
  <img src="./assets/readme/showcase.png" width="100%" alt="A sign-in flow drawn with Freeflow in Figma: Get started leads to Sign in, a Signed in? diamond splits into Yes to Home and No to Error, Home's avatar leads to Profile, and a grey dashed Retry path returns from Error to Sign in">
</p>

## Contents

- [Install](#install)
- [Draw a flow](#draw-a-flow)
- [Add labels and decisions](#add-labels-and-decisions)
- [Change how a line looks](#change-how-a-line-looks)
- [Adjust a line by hand](#adjust-a-line-by-hand)
- [Use with AI agents](#use-with-ai-agents)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)
- [Optional: keyboard shortcuts with Hammerspoon](#optional-keyboard-shortcuts-with-hammerspoon)

## Install

You need the Figma desktop app. You import Freeflow once, and then it works in every file.

1. Download this repo to a folder you'll keep, e.g. `~/Figma Plugins/freeflow`.
2. In Figma, open any design file and choose **Plugins → Development → Import plugin from manifest…**
3. Pick `manifest.json` from that folder.
4. Run **Plugins → Development → Freeflow**, or search "Freeflow" in quick actions (⌘ /).

## Draw a flow

| To | Do this |
|---|---|
| Connect two objects | Select one, then **Shift-click** the next. Keep Shift-clicking to continue the chain. |
| Connect without Shift | Select one object, press **Link to…** in the panel's status bar, then click the target. |
| Start from a button inside a screen | Select the button (⌘-click), then press **Link to…**, or **⌘⇧-click** the target. |
| Select normally again | Turn off **Auto-connect** at the top of the panel. Lines still follow their objects. |

Lines follow their objects while Freeflow is open. If you moved things while it was closed, open it again and it catches up.

## Add labels and decisions

Select a line. A small bar appears next to it: **Preset ▾ · ● ▾ · + Add ▾**.

| Type | Looks like | Use it for |
|---|---|---|
| **Label** | A small pill on the line | Short actions or outcomes: `Tap Save`, `Auto` |
| **Condition** | A dark card with an `IF` tag | A rule the step depends on: `If storage is on` |
| **Branch** | A ◆ on the line, with the question on top | A decision with several outcomes |

**+ Add** adds a Label in one click. The **▾** next to it switches between the three types. Type right on the canvas; the text is selected for you.

**Working with a ◆**

- Lines out of a ◆ are labeled for you, in order: **Yes** (green), **No** (red, dashed), **Else** (orange, dashed). Pick another outcome like `Timeout` from the label menu.
- To add an outcome, select the ◆ and **Shift-click** a screen. To attach an existing line, select the ◆ and Shift-click that line.
- A ◆ has three ways out. Need more outcomes? Add a second ◆ on one of the paths, e.g. on **Else**.
- Deleting a ◆ deletes its question and its lines. Deleted only the question? Click the ◆ to bring it back.

## Change how a line looks

Select one or more lines, then use the bar on the canvas or the panel. Changes apply right away.

**Presets** are the fastest way. New lines use **Primary**.

| Preset | Looks like | Use it for |
|---|---|---|
| Primary | Orange, solid | The main flow (default) |
| Branch | Orange, dashed | Alternative paths |
| Subtle | Grey, dashed, thinner | Secondary or back paths |
| Success | Green, solid | Success outcomes |
| Error | Red, dashed | Error outcomes |

To save your own style, adjust a line and press **+ Save**. When a line matches no preset, the panel shows **Custom**.

The panel also sets the shape (Elbow · Curved · Straight), solid or dashed, color, corner radius, start and end caps, and which side a line leaves or enters (**Auto** picks the shortest way).

## Adjust a line by hand

Drag a line on the canvas to give it more room. Freeflow treats your move as intent:

- **Move the whole line** and its middle follows; each end slides along its screen's edge.
- **Drag one edge** of the selection box to move just that stretch.
- **Your adjustment is kept.** If moved screens leave no room for it, the line falls back to the automatic route and returns to yours once it fits again.
- **Dropped it over a screen?** It goes back to its own layer, so it never gets clipped.

To reset a line, change its start or end side, or its shape.

## Use with AI agents

AI agents (for example Claude with Figma's `use_figma`) can draw, read and edit the same lines from a script. Open Freeflow once in the file first.

- Agent skill: [`skill/figma-freeconnect/`](skill/figma-freeconnect/SKILL.md). Install with `sh skill/install.sh`, then invoke `$figma-freeconnect`.
- API reference: [`agent-api.md`](skill/figma-freeconnect/references/agent-api.md)

## Troubleshooting

| Problem | Fix |
|---|---|
| Shift-click selects instead of drawing | Turn on **Auto-connect** at the top of the panel. |
| Shift-clicking a button selects its screen | Select the button (⌘-click), press **Link to…**, click the target. Or ⌘⇧-click the target. |
| "All connections full" | The ◆ already has three ways out. Add a second ◆ on one of its paths. |
| Lines are out of place after moving things | Open Freeflow, or run **Plugins → Freeflow → Refresh all connectors**. |
| A line cuts across a screen | Set its **Start** / **End** side, or leave a wider gap between screens. |
| A script says "Open Freeflow once in this file first" | Open Freeflow in that file once, then run the script again. |

## For developers

| Path | What it is |
|---|---|
| `src/` | Plugin source. `node scripts/build.mjs` builds `code.js` (don't edit `code.js` by hand). |
| `ui/` | Panel source. `node scripts/build-ui.mjs` builds `ui.html`. |
| `tests/` | `node --test` |
| [`DESIGN.md`](DESIGN.md) | Panel design system and tokens |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Modules and their interfaces |
| [`docs/PRODUCT-QA-PLAN.md`](docs/PRODUCT-QA-PLAN.md) | Product intent, user stories and QA checklist |
| `docs/ADR-*`, `docs/SPEC-*` | Design decisions and specs, by version |

## Optional: keyboard shortcuts with Hammerspoon

A Figma plugin can't add global shortcuts, so two optional [Hammerspoon](https://www.hammerspoon.org/) scripts (macOS) add them.

| Keys | Does |
|---|---|
| ⌥ ` | Turns Auto-connect on or off |
| ← → ↑ ↓ | Sets the selected line's start side |
| Shift + ← → ↑ ↓ | Sets its end side |
| Hold ⌥ and click a layer | Moves the line's end to that layer |

Arrow keys only take over while Freeflow is open and a line is selected; otherwise they work as usual.

**Setup**

1. Install Hammerspoon and allow it under **System Settings → Privacy & Security → Accessibility**.
2. Copy `hammerspoon/freeflow-toggle.lua` and `hammerspoon/freeflow-arrows.lua` into `~/.hammerspoon/`.
3. Add to `~/.hammerspoon/init.lua`, then choose **Reload Config** from Hammerspoon's menu bar icon:

   ```lua
   require("freeflow-toggle")
   require("freeflow-arrows")
   ```

The arrow keys talk to the panel through a local connection on `localhost:8765`; nothing outside your Mac can reach it.
