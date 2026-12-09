# FreeConnect Architecture (Deep Modules & Seams)

FreeConnect is organized around **4 deep modules** with narrow, testable interfaces so geometry invariants and state synchronization live in one place rather than leaking across call sites.

## Module Map

| Module | File(s) | Interface (Seam) | Invariants Owned |
| :--- | :--- | :--- | :--- |
| **`ConnectorGeometry`** | `src/03-routing.js` | `computeLayout(spec)`<br>`interpretManualEdit(prevData, liveEdit)`<br>`computeLeader(cardBox, anchorPt, threshold)`<br>`computeDiamondLeaderAnchor(cardBox, diaBox)` | Pure (zero Figma API). Guarantees 0px continuity between `startSeg[1] === mainVerts[0]` and `mainVerts[last] === endSeg[0]`, strict elbow orthogonality, corner-free label placement, and automatic fallback if a manual offset violates continuity. |
| **`ConnectorRepository`** | `src/02-store.js` | `recordOverlayProjection` / `matchesOverlayProjection`<br>`registerOverlay` / `unregisterOverlay` / `ownerOfOverlay`<br>`registerLeader` / `unregisterLeader`<br>`syncChildren` / `hasBoxDrifted` / `cleanupConnectorArtifacts`<br>`noteManualEdit` / `takeSettledManualEdits` | Single owner of node registries, async `nodechange` echo suppression, bounding-box drift detection, atomic connector artifact cleanup, and the manual-edit settle window (a direct edit is interpreted only after its geometry stays unchanged for 850ms, because plugins receive no mouse-up). |
| **`CanvasRenderer`** | `src/04-renderer.js` | `draw(v)`<br>`projectPlanToVector(v, plan, style, w)`<br>`syncOverlaySegment` / `syncCalloutLeader` / `placeLabel` | Thin Figma adapter that projects a validated `ConnectorPlan` onto Figma nodes without duplicating routing or clamping math. |
| **`InteractionController` & `CanvasWidgets`** | `src/05-canvas-widgets.js`<br>`src/06-label-session.js`<br>`src/07-controller.js` | `onNodeChange` / `onSelectionChange` / `handleMessage`<br>On-canvas Action Bar & Branch diamond helpers | Event orchestration, split-button Action Bar, mandatory Branch outgoing labels (`Yes → No → Else`), and inline label lifecycle. |

## Build & Verification
- Backend bundle: `node scripts/build.mjs && node --check code.js`
- Frontend bundle: `node scripts/build-ui.mjs` (compiles `ui/tokens.csv` + `ui/components/*` into `ui.html`)
- Automated seam tests: `node --test` (`tests/modules.test.mjs`)
