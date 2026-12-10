# SPEC: Branch Outgoing Mandatory Labels & Quick-Fill Presets

> Scope: FreeConnect (`Vontean/Freeflow`) — Branch (`◆`) outgoing connectors  
> Status: Implemented · 2026-12-09

## 1. Problem & User Task

In flowcharts, a `Branch ◆` diamond represents a decision node. Incoming edges (`A → ◆`) enter the decision and need no label, whereas **every outgoing edge (`◆ → B/C/D`) represents a decision outcome**. An unlabeled branch edge is semantically incomplete and forces designers to repeatedly type `Yes` / `No` / `Else` and re-apply semantic colors.

## 2. Functional Specification

### 2.1 Mandatory Label Invariant (Branch Outgoing Edges Only)
- Applies strictly when `isDiamond(fromNode)` is true (i.e., `d.from` is a `Branch ◆`).
- **Auto-assignment sequence** on creation (`makeDiamond`, `connect(diamond, target)`, `linkToDiamond`):
  - Inspect existing outgoing connectors from the same diamond (`diamondOuts(dia)`).
  - Pick the first unused default from `['Yes', 'No', 'Else']`:
    - 1st outgoing edge → `Yes`
    - 2nd outgoing edge (when `Yes` exists) → `No`
    - 3rd outgoing edge (when `Yes` & `No` exist) → `Else`
    - Fallback if all 3 exist → `Case N`
- **No silent deletion**:
  - Branch outgoing connectors bypass the untouched-placeholder auto-delete session (`labelSession.begin`), because they already carry a meaningful semantic label (`Yes` / `No` / `Else`).
  - If a designer clears the text on canvas or via the panel to empty/whitespace, restore the fallback label (`Yes` / `No` / `Else`) instead of deleting the label node.
  - In the On-canvas Action Bar's `Label ▾` vertical menu, **hide `Remove`** for Branch outgoing connectors.

### 2.2 Quick-Fill Preset Texts & Semantic Color Coupling

| Preset Text | Linked Semantic Preset | Line Color | Dashed |
| :--- | :--- | :--- | :--- |
| `Yes` | Success | `#34C759` | `false` |
| `No` | Error | `#FF3B30` | `true` |
| `Else` | Branch | `#FF9500` | `true` |
| `Success` | Success | `#34C759` | `false` |
| `Failed` | Error | `#FF3B30` | `true` |
| `Empty` | Branch | `#FF9500` | `true` |
| `Timeout` | Error | `#FF3B30` | `true` |

- Selecting a quick-fill preset updates both `d.label` and the connector's semantic style (`color`, `tone`, `dashed`), while preserving `startCap: 'NONE'` (clean exit from diamond vertex) and `endCap`.
- Designers can still override color manually afterwards via the `● ▾` Color popover or Settings Panel, or double-click the label to type any custom text.

### 2.3 On-canvas Action Bar Entry (Zero Primary Bar Bloat)
- Primary bar remains unchanged: `[ Preset ▾ | ● ▾ | Label ▾ ]`.
- When `d.from` is a `Branch ◆`, clicking `Label ▾` opens the vertical menu with:
  1. **Top section (Quick Fill)**: `Yes`, `No`, `Else`, `Success`, `Failed`, `Empty`, `Timeout` (each with a small semantic color dot; active text highlighted).
  2. **Divider**
  3. **Bottom section (Type switch)**: `Label`, `Condition`, `Branch` (no `Remove`).

## 3. Testing Seam (Pure Functions)
- `BRANCH_LABEL_PRESETS` (ordered constant list with `text`, `color`, `dashed`).
- `pickNextBranchLabel(existingLabels)` → returns next unused preset from `['Yes', 'No', 'Else']` (case-insensitive), falling back to `'Case ' + (n + 1)`.
- `findBranchLabelPreset(text)` → returns matching preset object or `null`.
