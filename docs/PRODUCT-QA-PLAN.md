# FreeConnect — Product Intent & End-to-End QA Review Plan

> **Product Philosophy**: *Front-end minimal and natural as breathing (native Figma UI3 feel); back-end silent, deterministic, and self-healing.*  
> Designers express flow intent directly on the canvas. Routing, layering, crossing breaks, label placement, and anchor continuity happen automatically without exposing low-level switches.

## Context Pointers (Read On Demand)

- Visual tokens, panel layout, and canvas annotation specs → [`DESIGN.md`](../DESIGN.md)
- Deep-module seams (`ConnectorGeometry`, `ConnectorRepository`, `CanvasRenderer`, `FreeflowAPI`) → [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md)
- Agent / script API contract → [`skill/figma-freeconnect/references/agent-api.md`](../skill/figma-freeconnect/references/agent-api.md)
- Branch mandatory labels & Quick Fill rules → [`docs/SPEC-freeconnect-branch-labels.md`](./SPEC-freeconnect-branch-labels.md)
- On-canvas Action Bar interaction model → [`docs/SPEC-freeconnect-canvas-bar-v4.md`](./SPEC-freeconnect-canvas-bar-v4.md)
- Settings Panel UI3 spec → [`docs/SPEC-freeconnect-ui-v3.md`](./SPEC-freeconnect-ui-v3.md)

---

## Core Product Invariants (Must Hold Across Every Story)

1. **Continuity**: Split-Z connectors (`startOverlay` + `main` + `endOverlay`) join at `0px` seam error (`≤ 0.5px`) and keep every elbow segment strictly orthogonal.
2. **Traceability**: When a connector is routed or edited, cross-screen vertical bends stay in visible inter-frame gaps so entry and exit heights remain collinear. Moving an unrelated screen over a connector does not trigger a reroute.
3. **Legibility**: Labels wrap to available corner-free straight space inside inter-frame gaps without invading frames or covering bend corners; CAD crossing breaks (`4px` each side) appear only at true perpendicular crossings.
4. **Responsiveness**: Direct edits on canvas (dragging frames, editing connectors, toggling Action Bar menus, renaming screens) feel immediate, deterministic, and free of echo loops or flicker.

---

## User Stories & Expected Experience

### Story 1 · Effortless Flow Drawing & Smart Routing
- **As a designer**, I Shift-click two screens (or select one layer and press `Link to…`, the shortcut-free way that also works for a layer nested inside a screen) to draw a flow connector, and move screens freely while flows stay cleanly routed.
- **Expected**:
  - Nested endpoints render their inner-frame entry/exit stubs on the front layer (clear start dot & end arrow) while the inter-frame span tunnels cleanly behind intermediate frames.
  - Parallel same-height corridors separate by dynamic tiered pitch (`24 / 18 / 14px`) only when genuinely overlapping; already-separated lines stay clean 2-bend Z shapes.
  - Vertical segments crossing horizontal segments break cleanly (`8px` total gap) inside a single `VectorNode` and heal automatically when the crossing clears.

### Story 2 · Direct Manipulation with Automatic Self-Healing
- **As a designer**, I manually adjust a connector's channel or landing height on the canvas when I want extra breathing room, trusting the plugin to preserve valid adjustments and repair accidental distortions.
- **Expected**:
  - **Whole-object move (drag in any direction or arrow keys)**: In normal selection mode, every interior point of the route follows the move; each end only slides along its own endpoint edge, and the stub next to it stretches instead. This one rule covers horizontal and vertical Z, L, U detours, and straight lines, and both components of a diagonal drag are kept. Each axis stops where an end reaches the end of its edge or a stub reaches its frame exit; whatever fits is kept, and reversing responds at once. Edits apply while dragging (no wait for release), overlays follow, CAD gaps update, and a single cross-screen stem never hides behind an intermediate screen.
  - **Edge resize (drag a selection-box edge, e.g. grabbing a Z's horizontal run)**: Only the run on that edge moves; its end slides along its endpoint edge and stops `16px` inside it. The rest of the route stays put. Height/width follow the pointer live and land exactly where released.
  - **Live tracking**: During a long whole-object drag the line stays under the pointer; it never runs ahead because Figma re-applies its own offset on each frame. One `Cmd+Z` undoes one gesture.
  - **4-point Z-shape (with or without CAD crossing gaps)**: Dragging the vertical stem (or either sub-segment split by a CAD gap) moves the entire logical vertical stem to the new X and recalculates CAD breaks cleanly.
  - **5-point detour / U-shape**: Dragging the outer horizontal/vertical channel or a single corner vertex preserves the new channel offset while keeping start/end overlays joined at `0px`.
  - **3-point L-shape (including Branch outgoing edges)**: Dragging vertically/horizontally slides the target landing point along the target edge (clamped `16px` inside the edge), moving the label and recalculating crossings together.
  - **Dragging over a screen**: Figma drops a dragged line into whatever frame is under the pointer, where it gets clipped. The line goes straight back to the layer its two ends share (with its label, stubs and leader), without moving on the canvas.
  - **Accidental distortions**: Only changes that cannot be read as a move snap back: mirroring or rotating a connector, scaling it so the route no longer reads as a move, or moving/deleting an overlay stub heal back to a `0px`-continuous anchored state.
  - **Keeping adjustments**: An adjustment is the designer's intent. When moved screens leave no room for it, the line falls back to the auto route or the nearest fit, but the stored adjustment is kept and returns once it fits again. A direct edit stores exactly what the designer saw, never an overshoot.
  - **Reset**: Only explicit route changes (`Start/End` side, path type, reversing direction) clear manual adjustments.

### Story 3 · Expressive Canvas Annotations (Label, Condition, Branch)
- **As a designer**, I annotate flow transitions with inline `Label` pills, `Condition` (`IF`) cards, or `Branch ◆` decision diamonds so reviewers immediately grasp every rule and outcome.
- **Expected**:
  - **Label (`Chip`)**: Hugs short text as a single-line pill, wraps long text to the available straight-segment width (`64–200px`, `12px` squircle radius) centered on the line, and stays clear of frames and bend corners.
  - **Condition (`IF` card) & Branch card**: Identical concentric dark card (`#26272B`, `R_outer 16 = R_inner 6 + 10px padding`, `cornerSmoothing 0.6`), borderless tinted `IF` badge, hug width `120–210px`.
  - **Detached Callout Leader**: Dragging a `Condition` card `> 36px` from `d.mid` (or a `Branch` card `> 48px` from the diamond's facing outer vertex) spawns a smooth cubic-Bezier dashed leader (`1.25px`, `65%` semantic color) with a solid anchor dot; dragging back within threshold removes it.
  - **Branch (`◆`) Mandatory Outgoing Labels**: Every connector leaving a `Branch ◆` starts with an automatic semantic label (`Yes` green solid → `No` red dashed → `Else` orange dashed), bypasses placeholder auto-delete, hides `Remove`, and offers 7 semantic Quick-Fill presets at the top of `Label ▾`.

### Story 4 · Context-Aware On-Canvas Action Bar
- **As a designer**, I adjust a selected connector's preset, color/dash, or annotation type right next to the line without hunting through the side panel.
- **Expected**:
  - Single-row floating bar `[ Preset ▾ | ● ▾ | + Add ▾ ]` (or `[ Label ▾ ]` / `[ Condition ▾ ]` when annotated) sits `10px` above the label/line without overlapping screens.
  - Clicking `+ Add` adds a `Label` in 1 click; clicking the adjacent `▾` opens a right-aligned vertical menu (`Label` / `Condition` / `Branch`, plus Quick-Fill presets for Branch edges and `Remove` for non-Branch edges).
  - Toggling secondary popovers updates primary button active state in place without rebuilding the bar or scanning the whole page.

### Story 5 · Native Figma UI3 Settings Panel
- **As a designer**, I inspect and batch-edit defaults or selected connectors from a panel that feels indistinguishable from Figma's own Inspector.
- **Expected**:
  - `Auto-connect` toggle switch + context status bar that surfaces `Link to…` whenever exactly one layer is selected (screen or nested), with Auto-connect on or off.
  - 5 built-in presets in order (`Primary`, `Branch`, `Subtle`, `Success`, `Error`, all `Circle → Triangle`) highlight the exact active match or show `Custom`; clicking a preset immediately restyles selected connectors.
  - Section order `Presets → Endpoints → Line → Label`; `Endpoints` provides directional SVG cap dropdowns and a `⇄` Swap button.

### Story 6 · Layer Hygiene, Lifecycle & Resilience
- **As a designer**, I expect my Layers panel to stay readable and my file to stay clean across renames, undos, deletes, and dense flows.
- **Expected**:
  - Connectors auto-name as `→ From → To` (nested layers as `Screen/Layer`), overlays as `(start)`/`(end)`, annotations as `Label · …` / `Condition · …` / `Branch ◆`.
  - Renaming a screen or endpoint syncs connector and overlay names with debounced zero-redraw updates.
  - Deleting a connector, diamond, or endpoint cleans up all associated overlays, labels, and leaders with zero orphans; Undo restores cleanly.

---

## QA Review Protocol & Completion Criteria

1. **Build an isolated test fixture** (fresh frames, nested elements, multi-screen crossing flows, 3/4/5-point elbows, CAD crossings, Condition cards, and a 3-branch Diamond) rather than relying on ad-hoc canvas state.
2. **Exercise every User Story (1–6)** end-to-end against both automated tests (`node --test`) and live Figma Desktop interaction.
3. **Log and fix every discrepancy** between actual behavior and the Expected criteria above, keeping geometry invariants inside `ConnectorGeometry` and state/echo logic inside `ConnectorRepository`.
4. **Exhaustive completion bar**: Every Story (1–6) verified live with zero invariant violations, every bug covered by a seam regression test, all unit tests green, clean atomic commits pushed to `origin/main`.
