# ADR: Mandatory Branch Outgoing Labels & Quick-Fill Presets

- **Date**: 2026-12-09
- **Status**: Accepted

## Context
Connectors originating from a `Branch ◆` diamond always represent a conditional outcome. Previously they started empty (or with a transient placeholder auto-deleted on blur), forcing repetitive typing (`Yes` / `No` / `Else`) and manual recoloring.

## Decisions
1. **English Standard Preset Set**: Default auto-fill sequence is `Yes → No → Else`, with Quick-Fill options `Yes`, `No`, `Else`, `Success`, `Failed`, `Empty`, `Timeout`.
2. **Semantic Color Coupling**: Auto-fill and Quick-Fill clicks apply matching semantic styles (`Yes`/`Success` → `#34C759` solid; `No`/`Failed`/`Timeout` → `#FF3B30` dashed; `Else`/`Empty` → `#FF9500` dashed), while keeping manual color overrides fully respected afterward.
3. **Zero Primary Bar Bloat**: Place Quick-Fill presets at the top of the existing `Label ▾` vertical menu (separated by a divider from type switching) and hide `Remove` for Branch outgoing edges.

## Consequences
- Every new Branch split (`A → ◆ → B`) and subsequent Branch edge (`◆ → C`, `◆ → D`) is immediately readable and color-coded on creation.
- Existing non-Branch connectors remain completely unaffected.
