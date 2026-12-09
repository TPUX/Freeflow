// ---------- routing ----------
// Connectors always attach at the midpoint of a side: left, top, right or bottom center.
const SIDES = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
const SIDE_NAMES = ['top', 'right', 'bottom', 'left'];
const STUB = 16;

function sidePoint(R, side, gap) {
  const d = SIDES[side];
  const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
  const x = side === 'left' ? R.x : side === 'right' ? R.x + R.w : cx;
  const y = side === 'top' ? R.y : side === 'bottom' ? R.y + R.h : cy;
  return { x: x + d.x * gap, y: y + d.y * gap };
}

function autoSides(A, B) {
  const acx = A.x + A.w / 2, acy = A.y + A.h / 2;
  const bcx = B.x + B.w / 2, bcy = B.y + B.h / 2;
  const gapX = Math.max(B.x - (A.x + A.w), A.x - (B.x + B.w));
  const gapY = Math.max(B.y - (A.y + A.h), A.y - (B.y + B.h));
  let horiz;
  if (gapX > 0 && gapY > 0) horiz = gapX >= gapY;
  else if (gapX > 0) horiz = true;
  else if (gapY > 0) horiz = false;
  else horiz = Math.abs(bcx - acx) >= Math.abs(bcy - acy);
  if (horiz) return bcx >= acx ? ['right', 'left'] : ['left', 'right'];
  return bcy >= acy ? ['bottom', 'top'] : ['top', 'bottom'];
}

// Pick the side of R that best faces point P (used when only one side is fixed).
function facingSide(R, P, gap) {
  let best = 'top', bestScore = Infinity;
  SIDE_NAMES.forEach(side => {
    const q = sidePoint(R, side, gap), d = SIDES[side];
    const dist = Math.hypot(P.x - q.x, P.y - q.y);
    const facing = (P.x - q.x) * d.x + (P.y - q.y) * d.y;   // >0 means P is in front of this side
    const score = dist - (facing > 0 ? facing * 0.5 : 0) + (facing < 0 ? 10000 : 0);
    if (score < bestScore) { bestScore = score; best = side; }
  });
  return best;
}

function resolveSides(A, B, s, gap) {
  const fs = SIDES[s.startSide] ? s.startSide : null;
  const fe = SIDES[s.endSide] ? s.endSide : null;
  if (fs && fe) return [fs, fe];
  if (!fs && !fe) return autoSides(A, B);
  if (fs) return [fs, facingSide(B, sidePoint(A, fs, gap + STUB), gap)];
  return [facingSide(A, sidePoint(B, fe, gap + STUB), gap), fe];
}

function swapXY(p) { return { x: p.y, y: p.x }; }
function swapBox(R) { return { x: R.y, y: R.x, w: R.h, h: R.w }; }

// Dynamic spacing tiers: roomy when few lines share a corridor, compact smoothly as density grows.
function computeHorizontalPitch(conflictCount, strokeWidth) {
  const w = Math.max(1, Number(strokeWidth) || 2);
  const tier = conflictCount <= 1 ? 24 : conflictCount <= 3 ? 18 : 14;
  return Math.max(tier, Math.round(w * 5));
}

function computeVerticalStemPitch(gapWidth, conflictCount, strokeWidth) {
  const w = Math.max(1, Number(strokeWidth) || 2);
  const minPitch = Math.max(16, Math.round(w * 5));
  const ideal = Math.floor(Math.max(0, gapWidth) / (Math.max(1, conflictCount) + 2));
  return Math.max(minPitch, Math.min(28, ideal));
}

// Check if vertical line at x over [y1, y2] collides with any vertical segment in `others`.
function hasVertOverlap(x, y1, y2, others, minGap) {
  if (!others || !others.length) return false;
  const tol = minGap || 12;
  const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 1) continue;
      if (Math.abs(a.x - x) < tol && Math.max(lo, Math.min(a.y, b.y)) < Math.min(hi, Math.max(a.y, b.y)) - 2) return true;
    }
  }
  return false;
}

// Count existing vertical stems inside [lo, hi] that overlap [y1, y2].
function countVertInGap(lo, hi, y1, y2, others) {
  if (!others || !others.length) return 0;
  const yLo = Math.min(y1, y2), yHi = Math.max(y1, y2);
  let count = 0;
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 1) continue;
      if (a.x >= lo && a.x <= hi && Math.max(yLo, Math.min(a.y, b.y)) < Math.min(yHi, Math.max(a.y, b.y)) - 2) {
        count++; break;
      }
    }
  }
  return count;
}

// Check if horizontal line at y over [x1, x2] collides with any horizontal segment in `others`.
// `minOverlapLen` prevents adding extra bends for tiny short overlaps near a frame entrance.
function hasHorizOverlap(y, x1, x2, others, minGap, minOverlapLen) {
  if (!others || !others.length) return false;
  const tol = minGap || 6;
  const needLen = minOverlapLen != null ? minOverlapLen : 8;
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.y - b.y) > 1) continue;
      const ov = Math.min(hi, Math.max(a.x, b.x)) - Math.max(lo, Math.min(a.x, b.x));
      if (Math.abs(a.y - y) < tol && ov > needLen) return true;
    }
  }
  return false;
}

// Count existing horizontal segments sharing the same corridor (±72px around targetY) over [x1, x2].
function countHorizInCorridor(targetY, x1, x2, others) {
  if (!others || !others.length) return 0;
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  let count = 0;
  for (const pts of others) {
    if (!pts || pts.length < 2) continue;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.y - b.y) > 1) continue;
      if (Math.abs(a.y - targetY) <= 72 && Math.max(lo, Math.min(a.x, b.x)) < Math.min(hi, Math.max(a.x, b.x)) - 8) {
        count++; break;
      }
    }
  }
  return count;
}

// Cached AABB for a polyline array (computed once per polyline, reused across all peer checks)
function getPtsBox(pts) {
  if (!pts || !pts.length) return null;
  if (pts._bb) return pts._bb;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const bb = { minX, maxX, minY, maxY };
  pts._bb = bb;
  return bb;
}

// Pick a visible X for the vertical bend (never hidden under a middle frame) with gap-aware dynamic pitch.
function pickVisibleStemX(p0, p3, da, midFrames, others, strokeWidth) {
  let lo = Math.min(p0.x, p3.x) + 16, hi = Math.max(p0.x, p3.x) - 16;
  let mx = (p0.x + p3.x) / 2;
  const xMin = Math.min(p0.x, p3.x), xMax = Math.max(p0.x, p3.x);
  const yLo = Math.min(p0.y, p3.y), yHi = Math.max(p0.y, p3.y);
  let firstBlocker = null;
  let insideBlocker = false;
  if (midFrames && midFrames.length) {
    for (let i = 0; i < midFrames.length; i++) {
      const F = midFrames[i];
      if (!F || F.w <= 0 || F.h <= 0) continue;
      if (F.x + F.w <= xMin + 4 || F.x >= xMax - 4 || F.y >= yHi + 8 || F.y + F.h <= yLo - 8) continue;
      if (mx >= F.x - 8 && mx <= F.x + F.w + 8) insideBlocker = true;
      if (!firstBlocker || (da.x > 0 ? F.x < firstBlocker.x : (F.x + F.w) > (firstBlocker.x + firstBlocker.w))) {
        firstBlocker = F;
      }
    }
    if (insideBlocker && firstBlocker) {
      if (da.x > 0) {
        if (firstBlocker.x > p0.x + 20) { lo = p0.x + 16; hi = firstBlocker.x - 16; mx = (p0.x + firstBlocker.x) / 2; }
      } else {
        if (firstBlocker.x + firstBlocker.w < p0.x - 20) { lo = firstBlocker.x + firstBlocker.w + 16; hi = p0.x - 16; mx = (firstBlocker.x + firstBlocker.w + p0.x) / 2; }
      }
    }
  }
  if (!others || !others.length) return mx;

  // Single-pass extraction of local vertical segments inside [lo - 32, hi + 32] overlapping [yLo, yHi]
  const scanLo = lo - 32, scanHi = hi + 32;
  const gapLo = lo - 16, gapHi = hi + 16;
  const localV = [];
  let vCount = 0;
  for (let o = 0; o < others.length; o++) {
    const pts = others[o];
    if (!pts || pts.length < 2) continue;
    const bb = getPtsBox(pts);
    if (bb.maxX < scanLo || bb.minX > scanHi || bb.maxY <= yLo + 2 || bb.minY >= yHi - 2) continue;
    let countedLine = false;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.x - b.x) > 1) continue;
      const vx = a.x;
      if (vx < scanLo || vx > scanHi) continue;
      const sy1 = a.y < b.y ? a.y : b.y;
      const sy2 = a.y < b.y ? b.y : a.y;
      if ((yLo > sy1 ? yLo : sy1) < (yHi < sy2 ? yHi : sy2) - 2) {
        localV.push(vx);
        if (!countedLine && vx >= gapLo && vx <= gapHi) { vCount++; countedLine = true; }
      }
    }
  }
  if (!localV.length) return mx;

  const gapW = Math.max(0, hi - lo);
  const pitch = computeVerticalStemPitch(gapW, vCount, strokeWidth);
  const strictTol = Math.max(6, Math.round((strokeWidth || 2) * 3));
  const candTol = Math.max(8, Math.floor(pitch * 0.75));
  const hitsLocal = (x, tol) => {
    for (let i = 0; i < localV.length; i++) if (Math.abs(localV[i] - x) < tol) return true;
    return false;
  };
  if (hitsLocal(mx, strictTol)) {
    for (let k = 1; k <= 6; k++) {
      const c1 = mx + k * pitch;
      if (c1 >= lo && c1 <= hi && !hitsLocal(c1, candTol)) return c1;
      const c2 = mx - k * pitch;
      if (c2 >= lo && c2 <= hi && !hitsLocal(c2, candTol)) return c2;
    }
  }
  return mx;
}

// Pick a non-overlapping horizontal lane Y with dynamic tiered pitch (24 / 18 / 14px).
// Only offsets when truly stacked (< 6px) over a long corridor (> 60px) to avoid unnecessary zigzags.
function pickFreeLaneY(targetY, x1, x2, others, strokeWidth) {
  if (!others || !others.length) return targetY;
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2);
  if (hi - lo <= 60) return targetY;
  const strictTol = Math.max(6, Math.round((strokeWidth || 2) * 3));
  const maxRange = 180; // covers 6 * maxPitch(28) + tol

  // Single-pass extraction of nearby horizontal segments overlapping [lo, hi]
  const localH = [];
  let hasStrict = false;
  let hCount = 0;
  for (let o = 0; o < others.length; o++) {
    const pts = others[o];
    if (!pts || pts.length < 2) continue;
    const bb = getPtsBox(pts);
    if (bb.maxX <= lo + 8 || bb.minX >= hi - 8 || bb.maxY < targetY - maxRange || bb.minY > targetY + maxRange) continue;
    let countedLine = false;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.abs(a.y - b.y) > 1) continue;
      const dy = Math.abs(a.y - targetY);
      if (dy > maxRange) continue;
      const sx1 = a.x < b.x ? a.x : b.x;
      const sx2 = a.x < b.x ? b.x : a.x;
      const ov = (hi < sx2 ? hi : sx2) - (lo > sx1 ? lo : sx1);
      if (ov <= 8) continue;
      localH.push({ y: a.y, ov });
      if (dy < strictTol && ov > 60) hasStrict = true;
      if (!countedLine && dy <= 72) { hCount++; countedLine = true; }
    }
  }
  if (!hasStrict) return targetY;

  const pitch = computeHorizontalPitch(hCount, strokeWidth);
  const candTol = Math.max(8, Math.floor(pitch * 0.75));
  const hitsLocal = cand => {
    for (let i = 0; i < localH.length; i++) {
      if (localH[i].ov > 12 && Math.abs(localH[i].y - cand) < candTol) return true;
    }
    return false;
  };
  for (let k = 1; k <= 6; k++) {
    const c1 = targetY + k * pitch;
    if (!hitsLocal(c1)) return c1;
    const c2 = targetY - k * pitch;
    if (!hitsLocal(c2)) return c2;
  }
  return targetY;
}

// Both ends horizontal (exit dir da.x, entry-side normal db.x).
function routeHH(p0, p3, da, db, A, B, gap, midFrames, others, strokeWidth) {
  const off = gap + STUB;
  if (da.x === -db.x && (p3.x - p0.x) * da.x > 0) {            // facing each other
    const mx = pickVisibleStemX(p0, p3, da, midFrames, others, strokeWidth);
    const laneY = pickFreeLaneY(p3.y, mx, p3.x, others, strokeWidth);
    if (Math.abs(p0.y - p3.y) < 0.5 && Math.abs(laneY - p3.y) < 0.5) return [p0, p3];
    if (Math.abs(laneY - p3.y) < 0.5) {
      return [p0, { x: mx, y: p0.y }, { x: mx, y: p3.y }, p3];
    }
    const endGapX = da.x > 0 ? Math.max(mx + 16, p3.x - 24) : Math.min(mx - 16, p3.x + 24);
    return [p0, { x: mx, y: p0.y }, { x: mx, y: laneY }, { x: endGapX, y: laneY }, { x: endGapX, y: p3.y }, p3];
  }
  if (da.x === db.x) {                                           // same direction → U shape
    const X = da.x > 0 ? Math.max(p0.x, p3.x) + STUB : Math.min(p0.x, p3.x) - STUB;
    // Would a horizontal run cross the other box? Then detour above/below both.
    const blocks = (R, y, x1, x2) => y > R.y - gap && y < R.y + R.h + gap &&
      Math.max(R.x, Math.min(x1, x2)) < Math.min(R.x + R.w, Math.max(x1, x2));
    if (blocks(B, p0.y, p0.x, X) || blocks(A, p3.y, p3.x, X)) {
      const below = Math.max(A.y + A.h, B.y + B.h) + off;
      const above = Math.min(A.y, B.y) - off;
      const my = Math.abs(below - p0.y) <= Math.abs(p0.y - above) ? below : above;
      const s0x = p0.x + da.x * STUB;
      return [p0, { x: s0x, y: p0.y }, { x: s0x, y: my }, { x: X, y: my }, { x: X, y: p3.y }, p3];
    }
    return [p0, { x: X, y: p0.y }, { x: X, y: p3.y }, p3];
  }
  // Facing but behind each other → go around
  const s0x = p0.x + da.x * STUB, s3x = p3.x + db.x * STUB;
  let my = (p0.y + p3.y) / 2;
  const inside = R => my > R.y - off && my < R.y + R.h + off;
  if (inside(A) || inside(B)) {
    const below = Math.max(A.y + A.h, B.y + B.h) + off;
    const above = Math.min(A.y, B.y) - off;
    my = Math.abs(below - my) <= Math.abs(my - above) ? below : above;
  }
  return [p0, { x: s0x, y: p0.y }, { x: s0x, y: my }, { x: s3x, y: my }, { x: s3x, y: p3.y }, p3];
}

// Horizontal exit, vertical entry.
function routeHV(p0, p3, da, db) {
  const c = { x: p3.x, y: p0.y };
  if ((c.x - p0.x) * da.x > 0 && (c.y - p3.y) * db.y > 0) return [p0, c, p3];   // clean L
  const s0 = { x: p0.x + da.x * STUB, y: p0.y };
  const s3 = { x: p3.x, y: p3.y + db.y * STUB };
  return [p0, s0, { x: s0.x, y: s3.y }, s3, p3];
}

function simplify(pts) {
  const out = [];
  pts.forEach(p => {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) return;
    out.push(p);
  });
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01)) out.splice(i, 1);
  }
  return out;
}

// Move point P straight out along direction d until it reaches the edge of box R.
function pushToEdge(P, d, R) {
  if (d.x > 0) return { x: Math.max(P.x, R.x + R.w), y: P.y };
  if (d.x < 0) return { x: Math.min(P.x, R.x), y: P.y };
  if (d.y > 0) return { x: P.x, y: Math.max(P.y, R.y + R.h) };
  return { x: P.x, y: Math.min(P.y, R.y) };
}

// ---------- frame-aware elbow routing ----------
// Rule: a line gets out of the frame it starts in the fastest way, and stays out of other
// frames unless that frame holds the thing it's going to. Done as a cheapest-path search on a
// grid built from the frame edges: distance inside the start frame costs 6×, inside the target's
// frame 1.5×, inside any other frame 60× (so it goes around), and each bend ~24px.
const ROUTE_CLEAR = 24;   // keep lines this far off other frames' edges
const BEND_COST = 24;
const ZONE_ESCAPE = 6, ZONE_ENTER = 1.5, ZONE_FOREIGN = 60, ZONE_BLOCK = 1000;
const DIRS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
function dirIndex(d) { return d.x > 0 ? 0 : d.y > 0 ? 1 : d.x < 0 ? 2 : 3; }
function strictlyIn(P, R) { return P.x > R.x + 0.5 && P.x < R.x + R.w - 0.5 && P.y > R.y + 0.5 && P.y < R.y + R.h - 0.5; }

// Other lines are lanes: running on top of one (or closer than LANE) costs extra, and the grid
// gets lanes LANE px either side of every nearby line, so a new line runs alongside instead.
const LANE = 8, OVERLAP_W = 8, CROSS_COST = 40;   // crossing a line is fine but not free: prefer the inside turn
function gridRoute(p0, p3, da, db, A, B, frames, others) {
  const s0 = { x: p0.x + da.x * STUB, y: p0.y + da.y * STUB };
  const s3 = { x: p3.x + db.x * STUB, y: p3.y + db.y * STUB };
  const zones = [];
  const add = (R, endpointBox) => {
    if (!R || !(R.w > 0) || !(R.h > 0)) return;
    const c0 = strictlyIn(p0, R), c3 = strictlyIn(p3, R);
    const soft = !endpointBox && !c0 && !c3 && R.cost != null;   // e.g. another line's label: go around, but no big detour
    const w = c0 && c3 ? 1 : c0 ? ZONE_ESCAPE : c3 ? ZONE_ENTER : endpointBox ? ZONE_BLOCK : soft ? R.cost : ZONE_FOREIGN;
    if (w === 1) return;
    const pad = soft ? (R.clear || 0) : w === ZONE_BLOCK ? STUB : ROUTE_CLEAR;   // runs along an edge count as inside it
    zones.push({ x: R.x - pad + 1, y: R.y - pad + 1, x2: R.x + R.w + pad - 1, y2: R.y + R.h + pad - 1, w, R, pad, soft });
  };
  add(A, true); add(B, true);
  (frames || []).forEach(R => add(R, false));

  const xs = [s0.x, s3.x], ys = [s0.y, s3.y];
  zones.forEach(z => {
    const R = z.R, p = z.pad;
    xs.push(R.x, R.x + R.w, R.x - p, R.x + R.w + p, R.x - ROUTE_CLEAR, R.x + R.w + ROUTE_CLEAR);
    ys.push(R.y, R.y + R.h, R.y - p, R.y + R.h + p, R.y - ROUTE_CLEAR, R.y + R.h + ROUTE_CLEAR);
  });
  const hseg = [], vseg = [];   // nearby segments of other lines
  if (others && others.length) {
    const M = 600, rx = Math.min(p0.x, p3.x) - M, rx2 = Math.max(p0.x, p3.x) + M, ry = Math.min(p0.y, p3.y) - M, ry2 = Math.max(p0.y, p3.y) + M;
    others.forEach(pts => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.max(a.x, b.x) < rx || Math.min(a.x, b.x) > rx2 || Math.max(a.y, b.y) < ry || Math.min(a.y, b.y) > ry2) continue;
        if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 0.5) { hseg.push({ c: a.y, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) }); ys.push(a.y - LANE, a.y + LANE); }
        else if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 0.5) { vseg.push({ c: a.x, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) }); xs.push(a.x - LANE, a.x + LANE); }
      }
    });
  }
  // crossing: this step runs across a segment of another line (perpendicular)
  const crossCost = (perp, c, lo, hi) => {
    let n = 0;
    for (const g of perp) if (g.c > lo + 0.01 && g.c < hi - 0.01 && c > g.lo + 0.01 && c < g.hi - 0.01) n++;
    return n * CROSS_COST;
  };
  const overlapCost = (segs, c, lo, hi) => {
    let o = 0;
    for (const g of segs) if (Math.abs(g.c - c) < LANE - 0.5) { const ov = Math.min(hi, g.hi) - Math.max(lo, g.lo); if (ov > 0.5) o += ov; }
    return o * OVERLAP_W;
  };
  const uniq = a => { a.sort((m, n) => m - n); const o = []; a.forEach(v => { if (!o.length || v - o[o.length - 1] > 0.01) o.push(v); }); return o; };
  const mids = a => { const o = []; for (let i = 0; i < a.length; i++) { o.push(a[i]); if (i < a.length - 1 && a[i + 1] - a[i] > 3 * ROUTE_CLEAR) o.push((a[i] + a[i + 1]) / 2); } return o; };
  const X = mids(uniq(xs)), Y = mids(uniq(ys));
  const nx = X.length, ny = Y.length;
  if (nx * ny > 20000) return null;   // too big to search quickly — fall back to the simple route
  const ix0 = X.indexOf(s0.x), iy0 = Y.indexOf(s0.y), ix3 = X.indexOf(s3.x), iy3 = Y.indexOf(s3.y);
  if (ix0 < 0 || iy0 < 0 || ix3 < 0 || iy3 < 0) return null;

  // Outside every frame, cost rises gently the closer the line runs to a frame, so it takes
  // the middle of a gap rather than hugging one side.
  const NEAR = 160;
  const weightAt = (x, y) => {
    let w = 1, dmin = Infinity;
    for (const z of zones) {
      if (x > z.x && x < z.x2 && y > z.y && y < z.y2) { if (z.w > w) w = z.w; continue; }
      if (z.w === ZONE_BLOCK || z.soft) continue;
      const dx = Math.max(z.R.x - x, 0, x - (z.R.x + z.R.w)), dy = Math.max(z.R.y - y, 0, y - (z.R.y + z.R.h));
      const dd = Math.max(dx, dy); if (dd < dmin) dmin = dd;
    }
    if (w === 1 && dmin < NEAR) w = 1 + 0.1 * (1 - dmin / NEAR);
    return w;
  };
  const hW = new Float64Array((nx - 1) * ny).fill(-1), vW = new Float64Array(nx * (ny - 1)).fill(-1);
  const edgeCost = (i, j, d) => {   // cost of one step from grid node (i,j) in direction d
    if (d === 0 || d === 2) { const a = d === 0 ? i : i - 1; const k = a * ny + j; if (hW[k] < 0) hW[k] = (X[a + 1] - X[a]) * weightAt((X[a] + X[a + 1]) / 2, Y[j]) + overlapCost(hseg, Y[j], X[a], X[a + 1]) + crossCost(vseg, Y[j], X[a], X[a + 1]); return hW[k]; }
    const b = d === 1 ? j : j - 1; const k = i * (ny - 1) + b; if (vW[k] < 0) vW[k] = (Y[b + 1] - Y[b]) * weightAt(X[i], (Y[b] + Y[b + 1]) / 2) + overlapCost(vseg, X[i], Y[b], Y[b + 1]) + crossCost(hseg, X[i], Y[b], Y[b + 1]); return vW[k];
  };

  // Dijkstra over (node, heading)
  const N = nx * ny * 4, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];   // [cost, state]
  const push = (c, st) => { heap.push([c, st]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const sid = (i, j, d) => ((i * ny + j) << 2) | d;
  const start = sid(ix0, iy0, dirIndex(da)); dist[start] = 0; push(0, start);
  const arriveDir = dirIndex({ x: -db.x, y: -db.y });
  let best = -1, bestCost = Infinity;
  while (heap.length) {
    const [c, st] = pop();
    if (c > dist[st] || c >= bestCost) continue;
    const d = st & 3, node = st >> 2, i = Math.floor(node / ny), j = node % ny;
    if (i === ix3 && j === iy3) {
      const fin = c + (d === arriveDir ? 0 : (d === (arriveDir + 2) % 4 ? 3 * BEND_COST : BEND_COST));
      if (fin < bestCost) { bestCost = fin; best = st; }
      continue;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d + 2) % 4) continue;   // no U-turns in place
      const ni = i + DIRS[nd].x, nj = j + DIRS[nd].y;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const nc = c + edgeCost(i, j, nd) + (nd === d ? 0 : BEND_COST);
      const ns = sid(ni, nj, nd);
      if (nc < dist[ns]) { dist[ns] = nc; prev[ns] = st; push(nc, ns); }
    }
  }
  if (best < 0) return null;
  const path = [];
  for (let st = best; st >= 0; st = prev[st]) { const node = st >> 2; path.push({ x: X[Math.floor(node / ny)], y: Y[node % ny] }); }
  path.reverse();
  return simplify([p0].concat(path, [p3]));
}

// EA / EB: the outermost frames around each end that don't also contain the other end.
// The line leaves EA (and enters EB) straight before it bends, so a button inside a
// phone screen runs out of the screen first instead of bending inside it.
function route(A, B, s, EA, EB, frames, others) {
  const gap = 0;   // always run fully to the edge of the frames
  EA = EA || A; EB = EB || B;
  const sides = resolveSides(A, B, s, gap);
  const sa = sides[0], sb = sides[1];
  let p0 = sidePoint(A, sa, gap), p3 = sidePoint(B, sb, gap);
  // several lines on the same side of one object are spread along it (see slotOffset)
  const along = (P, side, o) => !o ? P : (side === 'left' || side === 'right') ? { x: P.x, y: P.y + o } : { x: P.x + o, y: P.y };
  p0 = along(p0, sa, s._o0); p3 = along(p3, sb, s._o3);
  const da = SIDES[sa], db = SIDES[sb];

  if (s.path === 'straight') {
    return { verts: [p0, p3], segs: [{ start: 0, end: 1 }], mid: { x: (p0.x + p3.x) / 2, y: (p0.y + p3.y) / 2 }, midDir: { x: p3.x - p0.x, y: p3.y - p0.y }, sides };
  }

  if (s.path === 'curved') {
    const dist = Math.hypot(p3.x - p0.x, p3.y - p0.y);
    const k = Math.max(24, Math.min(dist * 0.5, 240));
    const t0 = { x: da.x * k, y: da.y * k };
    const t1 = { x: db.x * k, y: db.y * k };
    const c1 = { x: p0.x + t0.x, y: p0.y + t0.y }, c2 = { x: p3.x + t1.x, y: p3.y + t1.y };
    const mid = { x: (p0.x + 3 * c1.x + 3 * c2.x + p3.x) / 8, y: (p0.y + 3 * c1.y + 3 * c2.y + p3.y) / 8 };
    const midDir = { x: p3.x + c2.x - c1.x - p0.x, y: p3.y + c2.y - c1.y - p0.y };
    return { verts: [p0, p3], segs: [{ start: 0, end: 1, tangentStart: t0, tangentEnd: t1 }], mid, midDir, sides };
  }

  // elbow — frame-aware route when we know the frames around the line
  if (frames) {
    const fr = frames.concat([EA, EB]);
    const smart = gridRoute(p0, p3, da, db, A, B, fr, others) || (others && others.length ? gridRoute(p0, p3, da, db, A, B, fr, null) : null);
    if (smart) {
      const { verts: adjusted, bendOffset } = applyBendOffset(smart, s._bendOffset, sides, EA, EB, frames);
      const segs = [];
      for (let i = 0; i < adjusted.length - 1; i++) segs.push({ start: i, end: i + 1 });
      const pm = polyMid(adjusted);
      return { verts: adjusted, segs, mid: { x: pm.x, y: pm.y }, midDir: pm.dir, sides, bendOffset };
    }
  }
  // fallback — direct elbow: route between escape points, keeping vertical bends in visible
  // inter-frame gaps (never hidden inside a middle frame) and spreading overlapping same-height lanes.
  const q0 = pushToEdge(p0, da, EA), q3 = pushToEdge(p3, db, EB);
  const hA = da.x !== 0, hB = db.x !== 0;
  let pts;
  if (hA && hB) pts = routeHH(q0, q3, da, db, EA, EB, gap, s._directFrames, others, s.width);
  else if (!hA && !hB) pts = routeHH(swapXY(q0), swapXY(q3), swapXY(da), swapXY(db), swapBox(EA), swapBox(EB), gap, null, null).map(swapXY);
  else if (hA) pts = routeHV(q0, q3, da, db);
  else pts = routeHV(swapXY(q0), swapXY(q3), swapXY(da), swapXY(db)).map(swapXY);
  pts = simplify([p0].concat(pts, [p3]));
  const { verts, bendOffset } = applyBendOffset(pts, s._bendOffset, sides, EA, EB, s._directFrames);
  pts = verts;

  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push({ start: i, end: i + 1 });
  const pm = polyMid(pts);
  return { verts: pts, segs, mid: { x: pm.x, y: pm.y }, midDir: pm.dir, sides, bendOffset };
}

function polyMid(pts) {
  const lens = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lens.push(l); total += l;
  }
  let half = total / 2;
  for (let i = 0; i < lens.length; i++) {
    if (half <= lens[i] || i === lens.length - 1) {
      const t = lens[i] ? half / lens[i] : 0;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t, dir: { x: pts[i + 1].x - pts[i].x, y: pts[i + 1].y - pts[i].y } };
    }
    half -= lens[i];
  }
  return { x: pts[0].x, y: pts[0].y, dir: { x: 1, y: 0 } };
}

// Position along a polyline as a 0..1 fraction of its length, and back.
function lineLen(pts) { let L = 0; for (let i = 0; i < pts.length - 1; i++) L += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); return L; }
function tOfPoint(pts, P) {
  const L = lineLen(pts) || 1; let acc = 0, bestT = 0.5, bestD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const u = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
    const q = { x: a.x + dx * u, y: a.y + dy * u }, dd = Math.hypot(P.x - q.x, P.y - q.y);
    if (dd < bestD) { bestD = dd; bestT = (acc + l * u) / L; }
    acc += l;
  }
  return bestT;
}
function pointAtT(pts, t) {
  const L = lineLen(pts); let rem = Math.max(0, Math.min(1, t)) * L;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
    if (rem <= l || i === pts.length - 2) { const u = l ? rem / l : 0; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, dir: { x: b.x - a.x, y: b.y - a.y } }; }
    rem -= l;
  }
  return { x: pts[0].x, y: pts[0].y, dir: { x: 1, y: 0 } };
}
function centerOf(n) { const b = n && n.absoluteBoundingBox; return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }

// Pure helper for Option B ("Subway Tunnel" split-Z rendering):
// Given an elbow polyline `verts` (p0..p3) and the outermost non-shared frame boxes EA / EB,
// splits off any inner-frame entry/exit segments so they render on the Front layer (visible
// over their own opaque screen), while the inter-frame middle span renders Behind all screens.
function splitTunnelSegments(verts, sides, EA, EB, pathType) {
  if (pathType !== 'elbow' || !verts || verts.length < 2) {
    return { main: verts, startSeg: null, endSeg: null };
  }
  const p0 = verts[0], p3 = verts[verts.length - 1];
  const da = SIDES[sides[0]], db = SIDES[sides[1]];
  const eA = EA && da ? pushToEdge(p0, da, EA) : p0;
  const eB = EB && db ? pushToEdge(p3, db, EB) : p3;
  const hasStart = Math.hypot(eA.x - p0.x, eA.y - p0.y) > 1.5;
  const hasEnd = Math.hypot(eB.x - p3.x, eB.y - p3.y) > 1.5;
  if (!hasStart && !hasEnd) {
    return { main: verts, startSeg: null, endSeg: null };
  }

  // Trim start/end along the first/last straight run to eA / eB
  let main = verts.map(p => ({ x: p.x, y: p.y }));
  let startSeg = null;
  let endSeg = null;

  if (hasStart) {
    startSeg = [{ x: p0.x, y: p0.y }, { x: eA.x, y: eA.y }];
    // Advance main[0] to eA (and collapse if coincident with main[1])
    main[0] = { x: eA.x, y: eA.y };
    if (main.length > 2 && Math.hypot(main[0].x - main[1].x, main[0].y - main[1].y) < 1) {
      main.shift();
    }
  }

  if (hasEnd) {
    endSeg = [{ x: eB.x, y: eB.y }, { x: p3.x, y: p3.y }];
    const lastIdx = main.length - 1;
    main[lastIdx] = { x: eB.x, y: eB.y };
    if (main.length > 2 && Math.hypot(main[lastIdx].x - main[lastIdx - 1].x, main[lastIdx].y - main[lastIdx - 1].y) < 1) {
      main.pop();
    }
  }

  // If the two ends are inside the same frame or overlap so main collapses, keep single front line
  if (main.length < 2 || (main.length === 2 && Math.hypot(main[0].x - main[1].x, main[0].y - main[1].y) < 1)) {
    return { main: verts, startSeg: null, endSeg: null, forceFront: true };
  }

  return { main, startSeg, endSeg, forceFront: false };
}

// Pure helper: clip segment a->b against axis-aligned box R, returning [u0, u1] in [0,1] or null.
function segBoxClip(ax, ay, bx, by, R) {
  const dx = bx - ax, dy = by - ay;
  let t0 = 0, t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - R.x, (R.x + R.w) - ax, ay - R.y, (R.y + R.h) - ay];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < 0) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
      else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
  }
  return t1 > t0 ? [t0, t1] : null;
}

// Pure helper: pick the midpoint of the best visible (unoccluded) inter-frame gap along `pts`.
// Computes both the full inter-frame gap [gapLeft, gapRight] AND the exact corner-free straight
// segment [segLeft, segRight] so Chip labels wrap to the actual available straight-line width
// instead of overflowing a bend corner or getting kicked off the line.
function pickVisibleLabelPoint(pts, frameBoxes, cornerRadius, otherLabelBoxes) {
  if (!pts || pts.length < 2) return null;
  if (!frameBoxes || !frameBoxes.length) {
    const pm = polyMid(pts);
    return { x: pm.x, y: pm.y, dir: pm.dir, gapWidth: 0, gapLeft: null, gapRight: null, segWidth: 0, segLeft: null, segRight: null };
  }
  const framePad = 8;
  const cornerPad = Math.max(8, (Number(cornerRadius) || 8) + 2);
  const visible = [];
  let accLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1) continue;
    const isHoriz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    const aIsCorner = i > 0;
    const bIsCorner = i + 1 < pts.length - 1;
    const segMinX = a.x < b.x ? a.x : b.x, segMaxX = a.x < b.x ? b.x : a.x;
    const segMinY = a.y < b.y ? a.y : b.y, segMaxY = a.y < b.y ? b.y : a.y;
    const occ = [];
    for (let j = 0; j < frameBoxes.length; j++) {
      const R = frameBoxes[j];
      if (!R || R.w <= 0 || R.h <= 0) continue;
      if (segMaxX < R.x || segMinX > R.x + R.w || segMaxY < R.y || segMinY > R.y + R.h) continue;
      const hit = segBoxClip(a.x, a.y, b.x, b.y, R);
      if (hit) occ.push(hit);
    }
    occ.sort((x, y) => x[0] - y[0]);
    const merged = [];
    for (const iv of occ) {
      if (!merged.length || iv[0] > merged[merged.length - 1][1]) merged.push([iv[0], iv[1]]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
    let cur = 0;
    const pushGap = (u0, u1) => {
      const len = (u1 - u0) * L;
      if (len >= 8) {
        const um = (u0 + u1) / 2;
        const x0 = a.x + (b.x - a.x) * u0;
        const x1 = a.x + (b.x - a.x) * u1;
        let segLeft = null, segRight = null, segWidth = 0;
        let px = a.x + (b.x - a.x) * um;
        const py = a.y + (b.y - a.y) * um;
        if (isHoriz) {
          const pad0 = (u0 < 1e-4 && aIsCorner) ? cornerPad : framePad;
          const pad1 = (u1 > 1 - 1e-4 && bIsCorner) ? cornerPad : framePad;
          const leftPad = x0 <= x1 ? pad0 : pad1;
          const rightPad = x0 <= x1 ? pad1 : pad0;
          segLeft = Math.min(x0, x1) + leftPad;
          segRight = Math.max(x0, x1) - rightPad;
          segWidth = Math.max(0, segRight - segLeft);
          if (segWidth > 0) px = (segLeft + segRight) / 2;
        }
        // Check if this candidate anchor collides with another connector's existing Chip label
        let hitsOtherLabel = false;
        if (otherLabelBoxes && otherLabelBoxes.length) {
          for (let k = 0; k < otherLabelBoxes.length; k++) {
            const Lbox = otherLabelBoxes[k];
            if (!Lbox) continue;
            if (px >= Lbox.x - 24 && px <= Lbox.x + Lbox.w + 24 && py >= Lbox.y - 16 && py <= Lbox.y + Lbox.h + 16) {
              hitsOtherLabel = true;
              break;
            }
          }
        }
        visible.push({
          len,
          isHoriz,
          segLeft,
          segRight,
          segWidth,
          hitsOtherLabel,
          dist: accLen + um * L,
          x: px,
          y: py,
          dir: { x: b.x - a.x, y: b.y - a.y }
        });
      }
    };
    for (const iv of merged) {
      if (iv[0] > cur) pushGap(cur, iv[0]);
      cur = Math.max(cur, iv[1]);
    }
    if (cur < 1) pushGap(cur, 1);
    accLen += L;
  }
  if (!visible.length) {
    const pm = polyMid(pts);
    return { x: pm.x, y: pm.y, dir: pm.dir, gapWidth: 0, gapLeft: null, gapRight: null, segWidth: 0, segLeft: null, segRight: null };
  }
  const horizVisible = visible.filter(g => g.isHoriz);
  let pool = horizVisible.length ? horizVisible : visible;
  // Prefer a usable segment (>= 48px) that does NOT collide with another connector's label
  const metric = g => (g.isHoriz ? g.segWidth : g.len);
  const clearPool = pool.filter(g => !g.hitsOtherLabel && metric(g) >= 48);
  if (clearPool.length) pool = clearPool;
  let maxScore = 0;
  for (const g of pool) if (metric(g) > maxScore) maxScore = metric(g);
  // Among segments within 12px of the widest usable straight run, pick the one closest to start (left-to-right reading).
  const best = pool
    .filter(g => metric(g) >= maxScore - 12)
    .sort((x, y) => x.dist - y.dist)[0];
  // Compute full horizontal corridor bounds between nearest left/right frames at best.y
  let gapLeft = null, gapRight = null;
  let gapWidth = (best.dir && Math.abs(best.dir.x) >= Math.abs(best.dir.y)) ? best.len : 0;
  if (frameBoxes && frameBoxes.length) {
    let leftEdge = -Infinity, rightEdge = Infinity;
    for (const R of frameBoxes) {
      if (!R || R.w <= 0 || R.h <= 0) continue;
      if (best.y < R.y - 4 || best.y > R.y + R.h + 4) continue;
      if (R.x + R.w <= best.x + 2 && R.x + R.w > leftEdge) leftEdge = R.x + R.w;
      if (R.x >= best.x - 2 && R.x < rightEdge) rightEdge = R.x;
    }
    if (isFinite(leftEdge) && isFinite(rightEdge) && rightEdge > leftEdge) {
      gapLeft = leftEdge;
      gapRight = rightEdge;
      gapWidth = rightEdge - leftEdge;
    }
  }
  return {
    x: best.x,
    y: best.y,
    dir: best.dir,
    gapWidth,
    gapLeft,
    gapRight,
    segWidth: best.segWidth || 0,
    segLeft: best.segLeft,
    segRight: best.segRight
  };
}

// Pure helper: adaptive max width for Chip labels based on the actual available straight-line run
// (between frame edge and bend corner), falling back to inter-frame gap width only when a segment
// is too narrow (< 64px) to wrap cleanly on-line.
function computeChipMaxWidth(segWidth, gapWidth) {
  if (segWidth && isFinite(segWidth) && segWidth >= 64) {
    return Math.floor(Math.min(200, segWidth));
  }
  const gw = (gapWidth != null && isFinite(gapWidth) && gapWidth > 0) ? gapWidth : segWidth;
  if (!gw || !isFinite(gw) || gw <= 0) return 180;
  return Math.round(Math.max(64, Math.min(200, gw - 16)));
}

// Pure helper: clamp an auto-placed Chip's center X so it never invades adjacent frames.
function clampLabelXToGap(cx, labelWidth, gapLeft, gapRight, pad) {
  if (gapLeft == null || gapRight == null || gapRight <= gapLeft) return cx;
  const p = pad != null ? pad : 8;
  const minCx = gapLeft + p + labelWidth / 2;
  const maxCx = gapRight - p - labelWidth / 2;
  if (minCx > maxCx) return (gapLeft + gapRight) / 2;
  return Math.max(minCx, Math.min(maxCx, cx));
}

// Pure helper: ensure an auto-placed Chip neither invades adjacent frames nor straddles an elbow bend corner.
// 1) If the Chip's horizontal span covers an elbow corner near `cy`, try sliding it onto the longer clear
//    straight sub-span inside [gapLeft + pad, gapRight - pad] without touching the corner.
// 2) If neither half-gap is wide enough to hold the Chip away from the corner, lift the Chip 6px to the
//    outer side of the bend (above a downward bend, below an upward bend) so the corner stays 100% visible.
function placeChipAvoidingCorners(cx, cy, bw, bh, pts, gapLeft, gapRight, radius, pos, strokeWidth) {
  const pad = 8;
  const clampedX = clampLabelXToGap(cx, bw, gapLeft, gapRight, pad);
  if (pos !== 'center' || !pts || pts.length < 3) {
    return { cx: clampedX, cy, lifted: false };
  }
  const cPad = Math.max(8, (Number(radius) || 8) + 2);
  const wHalf = Math.max(1, Number(strokeWidth) || 2) / 2;

  // Find any interior elbow corner that lies inside the Chip's bounding box (with corner clearance)
  let hitCorner = null;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const inX = p.x > clampedX - bw / 2 - cPad + 1 && p.x < clampedX + bw / 2 + cPad - 1;
    const inY = p.y > cy - bh / 2 - 4 && p.y < cy + bh / 2 + 4;
    if (inX && inY) {
      const prev = pts[i - 1], next = pts[i + 1];
      // Determine which way the vertical leg turns away from this corner AND which side the horizontal leg lies on
      const nextIsVert = Math.abs(next.x - p.x) < 0.5;
      const vertDy = nextIsVert ? (next.y - p.y) : (prev.y - p.y);
      const horizDx = nextIsVert ? (prev.x - p.x) : (next.x - p.x);
      hitCorner = { x: p.x, y: p.y, vertDy, horizDx };
      break;
    }
  }
  if (!hitCorner) return { cx: clampedX, cy, lifted: false };

  // Only slide along the side where the horizontal segment actually exists (never cross the corner into empty air)
  const leftMin = (gapLeft != null ? gapLeft + pad : -Infinity) + bw / 2;
  const leftMax = hitCorner.x - cPad - bw / 2;
  const rightMin = hitCorner.x + cPad + bw / 2;
  const rightMax = (gapRight != null ? gapRight - pad : Infinity) - bw / 2;
  const canLeft = hitCorner.horizDx < -0.5 && leftMax >= leftMin && isFinite(leftMax);
  const canRight = hitCorner.horizDx > 0.5 && rightMax >= rightMin && isFinite(rightMin);
  if (canLeft || canRight) {
    const candL = canLeft ? Math.max(leftMin, Math.min(leftMax, clampedX)) : Infinity;
    const candR = canRight ? Math.max(rightMin, Math.min(rightMax, clampedX)) : Infinity;
    const bestX = Math.abs(candL - clampedX) <= Math.abs(candR - clampedX) ? candL : candR;
    return { cx: bestX, cy, lifted: false };
  }

  // Neither side of the corner inside the gap can fit the Chip → lift to the outside of the bend
  // so both the 90° corner and the vertical stem stay completely visible.
  const gapY = 6 + wHalf;
  const outY = hitCorner.vertDy >= 0
    ? hitCorner.y - bh / 2 - gapY   // bend turns down → place Chip cleanly above
    : hitCorner.y + bh / 2 + gapY;  // bend turns up → place Chip cleanly below
  return { cx: clampedX, cy: outY, lifted: true };
}

// Pure CAD-style crossing break helper:
// Horizontal segments stay continuous; vertical segments break cleanly around perpendicular
// horizontal crossings in `others`, leaving a clear gap inside the same single VectorNetwork.
function buildElbowNetworkWithGaps(verts, others, gapHalf, radius) {
  const r = Math.max(0, Number(radius) || 0);
  const gh = Math.max(4, Number(gapHalf) || 4);
  const lastIdx = verts.length - 1;
  if (!verts || verts.length < 2) return { vertices: [], segments: [] };

  // Compute bounding box of vertical segments in `verts` to fast-reject non-overlapping peers
  let hasAnyVert = false;
  let vMinX = Infinity, vMaxX = -Infinity, vMinY = Infinity, vMaxY = -Infinity;
  for (let i = 0; i < lastIdx; i++) {
    const a = verts[i], b = verts[i + 1];
    if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1) {
      hasAnyVert = true;
      if (a.x < vMinX) vMinX = a.x;
      if (a.x > vMaxX) vMaxX = a.x;
      const yLo = a.y < b.y ? a.y : b.y, yHi = a.y < b.y ? b.y : a.y;
      if (yLo < vMinY) vMinY = yLo;
      if (yHi > vMaxY) vMaxY = yHi;
    }
  }

  const hSegs = [];
  if (hasAnyVert && others && others.length) {
    for (let o = 0; o < others.length; o++) {
      const pts = others[o];
      if (!pts || pts.length < 2) continue;
      const bb = getPtsBox(pts);
      if (bb.maxX <= vMinX + 1 || bb.minX >= vMaxX - 1 || bb.maxY <= vMinY + 2 || bb.minY >= vMaxY - 2) continue;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.abs(a.y - b.y) >= 0.5) continue;
        if (a.y <= vMinY + 2 || a.y >= vMaxY - 2) continue;
        const x1 = a.x < b.x ? a.x : b.x, x2 = a.x < b.x ? b.x : a.x;
        if (x2 <= vMinX + 1 || x1 >= vMaxX - 1) continue;
        hSegs.push({ y: a.y, x1, x2 });
      }
    }
  }

  const chains = [];
  let cur = [{ x: verts[0].x, y: verts[0].y, isStart: true, isEnd: lastIdx === 0, corner: false }];

  for (let i = 0; i < lastIdx; i++) {
    const a = verts[i], b = verts[i + 1];
    const bIsEnd = i + 1 === lastIdx;
    const bCorner = !bIsEnd;
    const isVert = Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 1;

    if (!isVert || !hSegs.length) {
      cur.push({ x: b.x, y: b.y, isStart: false, isEnd: bIsEnd, corner: bCorner });
      continue;
    }

    const yMin = Math.min(a.y, b.y), yMax = Math.max(a.y, b.y);
    const cuts = [];
    for (const h of hSegs) {
      if (a.x > h.x1 + 1 && a.x < h.x2 - 1 && h.y > yMin + 2 && h.y < yMax - 2) {
        cuts.push([Math.max(yMin + 1, h.y - gh), Math.min(yMax - 1, h.y + gh)]);
      }
    }
    if (!cuts.length) {
      cur.push({ x: b.x, y: b.y, isStart: false, isEnd: bIsEnd, corner: bCorner });
      continue;
    }

    cuts.sort((u, v) => u[0] - v[0]);
    const merged = [];
    for (const c of cuts) {
      if (!merged.length || c[0] > merged[merged.length - 1][1] + 1) merged.push([c[0], c[1]]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], c[1]);
    }

    const down = b.y > a.y;
    const ordered = down ? merged : merged.slice().reverse().map(c => [c[1], c[0]]);
    for (const [cutStart, cutEnd] of ordered) {
      if (Math.abs(cutStart - cur[cur.length - 1].y) > 0.5) {
        cur.push({ x: a.x, y: cutStart, isStart: false, isEnd: false, corner: false });
      }
      if (cur.length >= 2) chains.push(cur);
      cur = [{ x: a.x, y: cutEnd, isStart: false, isEnd: false, corner: false }];
    }
    if (Math.abs(b.y - cur[cur.length - 1].y) > 0.5 || bIsEnd || bCorner) {
      cur.push({ x: b.x, y: b.y, isStart: false, isEnd: bIsEnd, corner: bCorner });
    }
  }
  if (cur.length >= 2) chains.push(cur);

  const outVerts = [];
  const outSegs = [];
  for (const chain of chains) {
    const base = outVerts.length;
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i];
      outVerts.push({
        x: p.x,
        y: p.y,
        isStart: p.isStart,
        isEnd: p.isEnd,
        cornerRadius: (p.corner && i > 0 && i < chain.length - 1) ? r : 0
      });
      if (i > 0) outSegs.push({ start: base + i - 1, end: base + i });
    }
  }
  return { vertices: outVerts, segments: outSegs };
}

// Helper: does polyline `ptsA`'s horizontal segments cross `ptsB`'s vertical segments?
function hasHorizCrossingVert(ptsA, ptsB) {
  if (!ptsA || ptsA.length < 2 || !ptsB || ptsB.length < 2) return false;
  const bbA = getPtsBox(ptsA), bbB = getPtsBox(ptsB);
  if (bbA.maxX <= bbB.minX + 1 || bbB.maxX <= bbA.minX + 1 || bbA.maxY <= bbB.minY + 2 || bbB.maxY <= bbA.minY + 2) return false;
  const bMinY = bbB.minY, bMaxY = bbB.maxY;

  for (let i = 0; i < ptsA.length - 1; i++) {
    const a1 = ptsA[i], a2 = ptsA[i + 1];
    if (Math.abs(a1.y - a2.y) >= 0.5 || Math.abs(a1.x - a2.x) <= 1) continue;
    const hy = a1.y;
    if (hy <= bMinY + 2 || hy >= bMaxY - 2) continue;
    const xLo = a1.x < a2.x ? a1.x : a2.x, xHi = a1.x < a2.x ? a2.x : a1.x;
    for (let j = 0; j < ptsB.length - 1; j++) {
      const b1 = ptsB[j], b2 = ptsB[j + 1];
      if (Math.abs(b1.x - b2.x) >= 0.5 || Math.abs(b1.y - b2.y) <= 1) continue;
      const vx = b1.x;
      if (vx <= xLo + 1 || vx >= xHi - 1) continue;
      const yLo = b1.y < b2.y ? b1.y : b2.y, yHi = b1.y < b2.y ? b2.y : b1.y;
      if (hy > yLo + 2 && hy < yHi - 2) return true;
    }
  }
  return false;
}

// Pure helper: find longest interior horizontal & vertical segments of a polyline (excluding first/last anchored endpoints).
function findInteriorChannels(pts) {
  let bestH = null, bestV = null;
  if (!pts || pts.length < 4) return { horiz: null, vert: null };
  for (let i = 1; i < pts.length - 2; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    if (dy < 0.5 && dx > 1) {
      if (!bestH || dx > bestH.len) bestH = { i, len: dx, y: a.y, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x) };
    } else if (dx < 0.5 && dy > 1) {
      if (!bestV || dy > bestV.len) bestV = { i, len: dy, x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) };
    }
  }
  return { horiz: bestH, vert: bestV };
}

function nearestVisibleStemX(x, lo, hi, stem, frames) {
  const blockers = frames.filter(f => !f.cost && f.y < stem.y2 && f.y + f.h > stem.y1)
    .map(f => [f.x - 4, f.x + f.w + 4]);
  const candidates = [x, ...blockers.flat()];
  let best = null;
  for (const candidate of candidates) {
    if (candidate < lo || candidate > hi || blockers.some(([a, b]) => candidate > a && candidate < b)) continue;
    if (best === null || Math.abs(candidate - x) < Math.abs(best - x)) best = candidate;
  }
  return best ?? stem.x;
}

// Shift the editable channels while preserving anchor approaches and keeping the vertical leg visible.
function applyBendOffset(pts, bendOffset, sides, EA, EB, frames = []) {
  if (!pts || pts.length < 4 || (!bendOffset && !frames.length)) return { verts: pts, bendOffset: null };
  const dx = Number(bendOffset && bendOffset.dx) || 0;
  const dy = Number(bendOffset && bendOffset.dy) || 0;

  const out = pts.map(p => ({ x: p.x, y: p.y }));
  const { horiz, vert } = findInteriorChannels(out);
  const p0 = out[0], pLast = out[out.length - 1];
  const da = sides && SIDES[sides[0]];
  const db = sides && SIDES[sides[1]];
  const eA = EA && da ? pushToEdge(p0, da, EA) : p0;
  const eB = EB && db ? pushToEdge(pLast, db, EB) : pLast;
  const MIN_STUB = 4;

  if (horiz && Math.abs(dy) >= 0.5) {
    // Never shift a horizontal leg if either endpoint is pinned horizontally to p0 or p3
    const pinnedStart = horiz.i === 1 && da && da.x !== 0;
    const pinnedEnd = horiz.i + 1 === out.length - 2 && db && db.x !== 0;
    if (!pinnedStart && !pinnedEnd) {
      let nextY = horiz.y + dy;
      if (horiz.i === 1 && da && da.y !== 0) {
        nextY = da.y > 0 ? Math.max(eA.y + MIN_STUB, nextY) : Math.min(eA.y - MIN_STUB, nextY);
      }
      if (horiz.i + 1 === out.length - 2 && db && db.y !== 0) {
        nextY = db.y > 0 ? Math.max(eB.y + MIN_STUB, nextY) : Math.min(eB.y - MIN_STUB, nextY);
      }
      const prevY = out[horiz.i - 1].y, afterY = out[horiz.i + 2].y;
      if (Math.abs(prevY - horiz.y) > 1 && horiz.i !== 1) {
        nextY = horiz.y > prevY ? Math.max(prevY + 16, nextY) : Math.min(prevY - 16, nextY);
      }
      if (Math.abs(afterY - horiz.y) > 1 && horiz.i + 1 !== out.length - 2) {
        nextY = horiz.y > afterY ? Math.max(afterY + 16, nextY) : Math.min(afterY - 16, nextY);
      }
      out[horiz.i].y = nextY;
      out[horiz.i + 1].y = nextY;
    }
  }

  let appliedDx = 0;
  if (vert) {
    const startsChannel = vert.i === 1;
    const endsChannel = vert.i + 1 === out.length - 2;
    const pinnedStart = startsChannel && da && da.y !== 0;
    const pinnedEnd = endsChannel && db && db.y !== 0;
    if (!pinnedStart && !pinnedEnd) {
      let lo = -Infinity, hi = Infinity;
      const prevX = out[vert.i - 1].x, afterX = out[vert.i + 2].x;
      if (startsChannel && da) {
        if (da.x > 0) lo = eA.x + MIN_STUB;
        else hi = eA.x - MIN_STUB;
      }
      if (endsChannel && db) {
        if (db.x > 0) lo = Math.max(lo, eB.x + MIN_STUB);
        else hi = Math.min(hi, eB.x - MIN_STUB);
      }
      if (vert.x > prevX + 1) lo = Math.max(lo, prevX + 16);
      if (vert.x < prevX - 1) hi = Math.min(hi, prevX - 16);
      if (!endsChannel && vert.x > afterX + 1) lo = Math.max(lo, afterX + 16);
      if (!endsChannel && vert.x < afterX - 1) hi = Math.min(hi, afterX - 16);

      if (lo <= hi) {
        const canMove = out.length <= 5 && frames.length > 0;
        const stem = {
          x: vert.x,
          y1: Math.min(out[vert.i].y, out[vert.i + 1].y),
          y2: Math.max(out[vert.i].y, out[vert.i + 1].y)
        };
        const baseX = canMove
          ? nearestVisibleStemX(vert.x, Math.min(lo, vert.x), Math.max(hi, vert.x), stem, frames)
          : vert.x;
        let nextX = baseX;
        if (Math.abs(dx) >= 0.5) {
          const requestedX = Math.max(lo, Math.min(hi, baseX + dx));
          nextX = canMove ? nearestVisibleStemX(requestedX, lo, hi, { ...stem, x: baseX }, frames) : requestedX;
        }
        out[vert.i].x = nextX;
        out[vert.i + 1].x = nextX;
        appliedDx = nextX - baseX;
      }
    }
  }

  return {
    verts: simplify(out),
    bendOffset: {
      dx: appliedDx,
      dy: horiz ? out[horiz.i].y - horiz.y : 0
    }
  };
}

// Pure helper: extract the designer's intended channel offset { dx, dy } after a manual resize,
// segment drag, CAD-split sub-segment drag, or single corner-vertex drag.
// Uses `refVerts` (the exact last rendered vertices, including CAD gap vertices) for 1:1 diffing.
function extractBendOffsetFromEdit(curSegs, expectedMainPts, prevBendOffset, curBox, expBox, curVerts, refVerts) {
  if (!Array.isArray(expectedMainPts) || expectedMainPts.length < 4) {
    return null;
  }
  const hasRef = Array.isArray(refVerts) && Array.isArray(curVerts) && curVerts.length === refVerts.length && refVerts.length >= 2;
  // Rigid translation check: same width & height within 1px while every vertex shifted identically -> accidental Move
  if (curBox && expBox) {
    const dw = Math.abs(curBox.w - expBox.w), dh = Math.abs(curBox.h - expBox.h);
    const tx = curBox.x - expBox.x, ty = curBox.y - expBox.y;
    if (dw <= 1 && dh <= 1 && (Math.abs(tx) > 1 || Math.abs(ty) > 1)) {
      if (hasRef) {
        const allRigid = curVerts.every((p, i) =>
          Math.abs((p.x - tx) - refVerts[i].x) <= 1.5 && Math.abs((p.y - ty) - refVerts[i].y) <= 1.5
        );
        if (allRigid) return null;
      } else if (Array.isArray(curSegs) && curSegs.length) {
        const expSegs = [];
        for (let i = 0; i < expectedMainPts.length - 1; i++) {
          expSegs.push([expectedMainPts[i], expectedMainPts[i + 1]]);
        }
        const allRigid = curSegs.every(([a, b]) =>
          expSegs.some(([ea, eb]) =>
            (Math.abs((a.x - tx) - ea.x) <= 1.5 && Math.abs((a.y - ty) - ea.y) <= 1.5 &&
             Math.abs((b.x - tx) - eb.x) <= 1.5 && Math.abs((b.y - ty) - eb.y) <= 1.5) ||
            (Math.abs((a.x - tx) - eb.x) <= 1.5 && Math.abs((a.y - ty) - eb.y) <= 1.5 &&
             Math.abs((b.x - tx) - ea.x) <= 1.5 && Math.abs((b.y - ty) - ea.y) <= 1.5)
          )
        );
        if (allRigid) return null;
      }
    }
  }

  const { horiz, vert } = findInteriorChannels(expectedMainPts);
  let deltaX = 0, deltaY = 0;

  // Unified 1:1 vertex diff path (works identically for 4-pt, 5-pt, AND 6/8-pt CAD-gap-split vectors):
  // inspect every interior vertex that originally belonged to the logical horiz/vert channel and pick
  // the largest actual movement — so dragging either the 120px OR 49px CAD-split half moves the whole channel.
  const baseRef = hasRef ? refVerts : (Array.isArray(curVerts) && curVerts.length === expectedMainPts.length ? expectedMainPts : null);
  if (baseRef) {
    for (let k = 1; k < baseRef.length - 1; k++) {
      const rp = baseRef[k], cp = curVerts[k];
      if (horiz && Math.abs(rp.y - horiz.y) <= 1.5 && rp.x >= horiz.x1 - 1.5 && rp.x <= horiz.x2 + 1.5) {
        const dy = cp.y - rp.y;
        if (Math.abs(dy) > Math.abs(deltaY)) deltaY = dy;
      }
      if (vert && Math.abs(rp.x - vert.x) <= 1.5 && rp.y >= vert.y1 - 1.5 && rp.y <= vert.y2 + 1.5) {
        const dx = cp.x - rp.x;
        if (Math.abs(dx) > Math.abs(deltaX)) deltaX = dx;
      }
    }
  } else if (Array.isArray(curSegs) && curSegs.length) {
    // Fallback when vertex count changed (e.g. user inserted/deleted a vertex):
    // among all non-endpoint overlapping sub-segments, pick the one with the largest actual movement.
    const startV = curVerts && curVerts.length ? curVerts[0] : null;
    const endV = curVerts && curVerts.length ? curVerts[curVerts.length - 1] : null;
    const isEndPt = p => (startV && Math.hypot(p.x - startV.x, p.y - startV.y) < 1) ||
                         (endV && Math.hypot(p.x - endV.x, p.y - endV.y) < 1);
    if (horiz) {
      for (let i = 0; i < curSegs.length; i++) {
        const a = curSegs[i][0], b = curSegs[i][1];
        if (isEndPt(a) || isEndPt(b)) continue;
        if (Math.abs(a.y - b.y) > 1 || Math.abs(a.x - b.x) < 2) continue;
        const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
        if (Math.min(x2, horiz.x2) - Math.max(x1, horiz.x1) <= 2) continue;
        const dy = (a.y + b.y) / 2 - horiz.y;
        if (Math.abs(dy) > Math.abs(deltaY)) deltaY = dy;
      }
    }
    if (vert) {
      for (let i = 0; i < curSegs.length; i++) {
        const a = curSegs[i][0], b = curSegs[i][1];
        if (isEndPt(a) || isEndPt(b)) continue;
        if (Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) < 2) continue;
        const y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
        if (Math.min(y2, vert.y2) - Math.max(y1, vert.y1) <= 2) continue;
        const dx = (a.x + b.x) / 2 - vert.x;
        if (Math.abs(dx) > Math.abs(deltaX)) deltaX = dx;
      }
    }
  }

  if (Math.abs(deltaX) < 2 && Math.abs(deltaY) < 2) return null;
  const prevDx = (prevBendOffset && Number(prevBendOffset.dx)) || 0;
  const prevDy = (prevBendOffset && Number(prevBendOffset.dy)) || 0;
  return {
    dx: Math.round(prevDx + (Math.abs(deltaX) >= 2 ? deltaX : 0)),
    dy: Math.round(prevDy + (Math.abs(deltaY) >= 2 ? deltaY : 0))
  };
}

// Pure helper: closest point on a polyline `pts` to point `P`.
function nearestPointOnPolyline(pts, P) {
  if (!Array.isArray(pts) || pts.length < 2 || !P) return null;
  let best = { x: pts[0].x, y: pts[0].y, dist: Infinity };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0;
    const qx = a.x + dx * u, qy = a.y + dy * u;
    const d = Math.hypot(P.x - qx, P.y - qy);
    if (d < best.dist) best = { x: qx, y: qy, dist: d };
  }
  return best;
}

// Pure helper: pick the nearest outer vertex (top/bottom/left/right tip) of a Branch diamond box
// facing a card, and measure edge-to-edge proximity so cards docked 10px beside the diamond never
// trigger a spurious leader line or put a dot inside the diamond.
function computeDiamondLeaderAnchor(cardBox, diamondBox) {
  if (!cardBox || !diamondBox) return null;
  const cx = cardBox.x + cardBox.w / 2, cy = cardBox.y + cardBox.h / 2;
  const dcx = diamondBox.x + diamondBox.w / 2, dcy = diamondBox.y + diamondBox.h / 2;
  const dx = cx - dcx, dy = cy - dcy;
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy < 0
      ? { x: dcx, y: diamondBox.y }
      : { x: dcx, y: diamondBox.y + diamondBox.h };
  }
  return dx < 0
    ? { x: diamondBox.x, y: dcy }
    : { x: diamondBox.x + diamondBox.w, y: dcy };
}

// Pure helper: compute a graceful cubic-Bezier Callout Leader from a detached Condition/Branch card
// to its fixed anchor point (d.mid on the connector's visible straight segment, or Branch diamond center).
// Returns null when the card is within Gestalt proximity (<= threshold).
function computeCalloutLeader(cardBox, anchorPt, threshold) {
  if (!cardBox || !anchorPt || !(cardBox.w > 0) || !(cardBox.h > 0)) return null;
  const th = threshold != null ? threshold : 36;
  const clampedX = Math.max(cardBox.x, Math.min(cardBox.x + cardBox.w, anchorPt.x));
  const clampedY = Math.max(cardBox.y, Math.min(cardBox.y + cardBox.h, anchorPt.y));
  const dist = Math.hypot(anchorPt.x - clampedX, anchorPt.y - clampedY);
  if (dist <= th) return null;

  // Exit from the center of the card's facing edge so the curve arcs naturally to the fixed anchor point
  const cx = cardBox.x + cardBox.w / 2, cy = cardBox.y + cardBox.h / 2;
  const dx = anchorPt.x - cx, dy = anchorPt.y - cy;
  const outsideX = anchorPt.x < cardBox.x || anchorPt.x > cardBox.x + cardBox.w;
  const outsideY = anchorPt.y < cardBox.y || anchorPt.y > cardBox.y + cardBox.h;
  let fx, fy, nx = 0, ny = 0;
  if (outsideY && (!outsideX || Math.abs(dy) / cardBox.h >= Math.abs(dx) / cardBox.w)) {
    ny = dy < 0 ? -1 : 1;
    fy = ny < 0 ? cardBox.y : cardBox.y + cardBox.h;
    fx = cx;
  } else {
    nx = dx < 0 ? -1 : 1;
    fx = nx < 0 ? cardBox.x : cardBox.x + cardBox.w;
    fy = cy;
  }
  const spanX = anchorPt.x - fx, spanY = anchorPt.y - fy;
  const along = nx !== 0 ? Math.abs(spanX) : Math.abs(spanY);
  const k = Math.min(along * 0.55, Math.max(18, Math.min(Math.hypot(spanX, spanY) * 0.45, 80)));
  // Smooth S-curve tangents aligned with the facing edge normal
  const tangentStart = { x: Math.round(nx * k * 10) / 10, y: Math.round(ny * k * 10) / 10 };
  const tangentEnd = { x: Math.round(-nx * k * 10) / 10, y: Math.round(-ny * k * 10) / 10 };
  return {
    from: { x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10 },
    to: { x: Math.round(anchorPt.x * 10) / 10, y: Math.round(anchorPt.y * 10) / 10 },
    tangentStart,
    tangentEnd,
    dist: Math.round(dist * 10) / 10
  };
}

// ============================================================================
// Deep Module: ConnectorGeometry (Single Seam for all connector layout math)
// ============================================================================
// Guarantees hard topological invariants before returning a ConnectorPlan:
//   1. Every elbow segment in `mainVerts` is strictly orthogonal (zero slanted stubs).
//   2. `startSeg[1] === mainVerts[0]` (0px gap) whenever split-Z start overlay exists.
//   3. `mainVerts[last] === endSeg[0]` (0px gap) whenever split-Z end overlay exists.
// If any manual offset violates an invariant, the module falls back cleanly to auto-route.
function verifyElbowContinuity(mainVerts, startSeg, endSeg) {
  if (!Array.isArray(mainVerts) || mainVerts.length < 2) return false;
  for (let i = 0; i < mainVerts.length - 1; i++) {
    const a = mainVerts[i], b = mainVerts[i + 1];
    if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) return false;
  }
  if (startSeg && Math.hypot(startSeg[1].x - mainVerts[0].x, startSeg[1].y - mainVerts[0].y) > 0.5) return false;
  const last = mainVerts[mainVerts.length - 1];
  if (endSeg && Math.hypot(endSeg[0].x - last.x, endSeg[0].y - last.y) > 0.5) return false;
  return true;
}

const MIN_SHIFT_STUB = 4;

// Whole-route move (the designer drags or nudges the line): every interior point follows
// (dx, dy); each end only slides along its own edge, and the stub next to it stretches instead.
// Each axis is limited to what both ends allow; whatever fits is kept.
function applyRouteShift(g, shift, A, B, EA, EB, frames) {
  const verts = g.verts;
  const want = { x: Number(shift && shift.dx) || 0, y: Number(shift && shift.dy) || 0 };
  if ((!want.x && !want.y) || !Array.isArray(verts) || verts.length < 2 || !g.sides) return { ...g, shift: null };
  const n = verts.length - 1;
  const range = { x: [-Infinity, Infinity], y: [-Infinity, Infinity] };
  const limit = (axis, lo, hi) => {
    range[axis][0] = Math.max(range[axis][0], lo);
    range[axis][1] = Math.min(range[axis][1], hi);
  };
  const moves = { x: false, y: false };
  const ends = [[0, 1, g.sides[0], A, EA], [n, n - 1, g.sides[1], B, EB]];
  for (const [i, next, side, R, E] of ends) {
    const d = SIDES[side];
    if (!d || !R) return { ...g, shift: null };
    const P = verts[i];
    const along = d.x !== 0 ? 'y' : 'x', across = d.x !== 0 ? 'x' : 'y';
    const lo = along === 'y' ? R.y - P.y : R.x - P.x;
    limit(along, lo, lo + (along === 'y' ? R.h : R.w));
    moves[along] = true;
    if (n > 1) {
      // The interior neighbour moves across while this end stays: keep the stub leaving its frame.
      const exit = E ? pushToEdge(P, d, E) : P;
      const bound = exit[across] + d[across] * MIN_SHIFT_STUB - verts[next][across];
      if (d[across] > 0) limit(across, bound, Infinity);
      else limit(across, -Infinity, bound);
      moves[across] = true;
    }
  }
  const fit = axis => {
    const [lo, hi] = range[axis];
    return moves[axis] && lo <= hi ? Math.max(lo, Math.min(hi, want[axis])) : 0;
  };
  let dx = fit('x');
  const dy = fit('y');
  // A single cross-screen stem never hides behind an intermediate screen.
  if (n === 3 && verts[1].x === verts[2].x && dx) {
    const stem = { x: verts[1].x + dx, y1: Math.min(verts[1].y, verts[2].y) + dy, y2: Math.max(verts[1].y, verts[2].y) + dy };
    const x = nearestVisibleStemX(stem.x, verts[1].x + range.x[0], verts[1].x + range.x[1], stem, frames || []);
    dx = x - verts[1].x;
  }
  if (!dx && !dy) return { ...g, shift: null };
  const out = verts.map((p, k) => {
    if (k > 0 && k < n) return { x: p.x + dx, y: p.y + dy };
    const d = SIDES[g.sides[k === 0 ? 0 : 1]];
    return d.x !== 0 ? { x: p.x, y: p.y + dy } : { x: p.x + dx, y: p.y };
  });
  const mid = polyMid(out);
  return { ...g, verts: out, mid: { x: mid.x, y: mid.y }, midDir: mid.dir, shift: { dx, dy } };
}

const ConnectorGeometry = {
  computeLayout(spec) {
    const { A, B, style, EA, EB, frameObstacles, others, nestedEnd, bendOffset, startOffset, endOffset, slotAOff, slotBOff, labelCost } = spec;
    // `verticalOffset` is the earlier, vertical-only form of a route shift.
    const shift = spec.shift || (spec.verticalOffset ? { dx: 0, dy: spec.verticalOffset } : null);
    const w = Math.max(0.5, Number(style.width) || 1);
    const buildWith = (useBend, useEnd, useShift, useStart) => {
      const s = Object.assign({}, style);
      const sides0 = resolveSides(A, B, s, 0);
      // A manual end slide moves the anchor along its side, kept 16px inside the side's ends.
      const slide = (slot, extra, side, R) => {
        if (!extra) return Number(slot) || 0;
        const vert = side === 'left' || side === 'right';
        const maxSpan = Math.max(0, (vert ? R.h : R.w) / 2 - 16);
        return Math.max(-maxSpan, Math.min(maxSpan, (Number(slot) || 0) + extra));
      };
      s._o0 = slide(slotAOff, Number(useStart) || 0, sides0[0], A);
      s._o3 = slide(slotBOff, Number(useEnd) || 0, sides0[1], B);
      const useAvoid = s.routing === 'avoid';
      s._directFrames = frameObstacles || [];
      s._bendOffset = (s.path === 'elbow' && useBend) ? useBend : null;
      const baseRoute = route(A, B, s, EA, EB, (s.path === 'elbow' && useAvoid) ? frameObstacles : null, others);
      const g = s.path === 'elbow'
        ? applyRouteShift(baseRoute, useShift, A, B, EA, EB, s._directFrames) : baseRoute;
      const tunnel = splitTunnelSegments(g.verts, g.sides, EA, EB, s.path);
      const putMainInFront = s.layerOrder === 'front' || tunnel.forceFront || (s.path !== 'elbow' && nestedEnd);
      const mainVerts = putMainInFront ? g.verts : tunnel.main;
      const startSeg = !putMainInFront ? tunnel.startSeg : null;
      const endSeg = !putMainInFront ? tunnel.endSeg : null;
      return { g, s, putMainInFront, mainVerts, startSeg, endSeg };
    };

    let res = buildWith(bendOffset, endOffset, shift, startOffset);
    let fellBack = false;
    if (res.s.path === 'elbow' && !verifyElbowContinuity(res.mainVerts, res.startSeg, res.endSeg)) {
      res = buildWith(null, null);
      fellBack = true;
    }

    const { g, s, putMainInFront, mainVerts, startSeg, endSeg } = res;
    const solidFrames = (frameObstacles || []).filter(R => !R.cost).concat([EA, EB]);
    const otherLabelBoxes = (frameObstacles || []).filter(R => labelCost != null && R.cost === labelCost);
    const labelAnchor = (s.path === 'elbow' || s.path === 'straight')
      ? pickVisibleLabelPoint(g.verts, solidFrames, s.radius, otherLabelBoxes)
      : null;
    const labelMid = labelAnchor ? { x: labelAnchor.x, y: labelAnchor.y } : g.mid;
    const labelDir = labelAnchor ? labelAnchor.dir : g.midDir;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    mainVerts.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    });
    const mainBox = [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)];
    const gapHalf = Math.max(4, Math.round(w * 2));
    const network = s.path === 'elbow'
      ? buildElbowNetworkWithGaps(mainVerts, others, gapHalf, s.radius)
      : null;

    return {
      verts: g.verts,
      segs: g.segs,
      sides: g.sides,
      // Slot offsets only: a manual endOffset is stored separately, so peers never re-slot against it.
      o0: Number(slotAOff) || 0,
      o3: Number(slotBOff) || 0,
      putMainInFront,
      mainVerts,
      mainBox,
      startSeg,
      endSeg,
      minX,
      minY,
      network,
      labelAnchor,
      labelMid,
      labelDir,
      mid: g.mid,
      midDir: g.midDir,
      bendOffset: g.bendOffset || null,
      shift: g.shift || null,
      startOffset: !fellBack && startOffset ? s._o0 - (Number(slotAOff) || 0) : 0,
      endOffset: !fellBack && endOffset ? s._o3 - (Number(slotBOff) || 0) : 0,
      fellBack
    };
  },

  interpretManualEdit(prevData, liveEdit) {
    const { mainPts, renderedVerts, mainBox, sa, sb } = prevData || {};
    // Edits build on what the designer saw last (`applied`), not on a stored intent that did not fit.
    const applied = (prevData && prevData.applied) || prevData || {};
    const { bendOffset } = applied;
    const half = v => Math.round(v * 2) / 2;
    const baseShift = applied.shift || { dx: 0, dy: Number(applied.verticalOffset) || 0 };
    const { curBox, curVerts, curSegs, transformDistorted, lag } = liveEdit || {};
    if (transformDistorted || !Array.isArray(mainPts) || mainPts.length < 2 || !Array.isArray(mainBox) || !curBox) {
      return { kind: 'snap-back' };
    }
    const expBox = { x: mainBox[0], y: mainBox[1], w: mainBox[2], h: mainBox[3] };
    const sizeUnchanged = Math.abs(curBox.w - expBox.w) <= 1 && Math.abs(curBox.h - expBox.h) <= 1;
    const refVerts = (Array.isArray(renderedVerts) && renderedVerts.length >= 2) ? renderedVerts : mainPts;
    const sameCount = Array.isArray(curVerts) && curVerts.length === refVerts.length;

    // Exact geometric echo of our own last render
    if (sizeUnchanged && sameCount && curVerts.every((p, i) =>
      Math.abs(p.x - refVerts[i].x) <= 0.5 && Math.abs(p.y - refVerts[i].y) <= 0.5)) {
      return { kind: 'none' };
    }

    // Whole-route move (drag in any direction, arrow keys): every point moved by the same amount.
    if (sizeUnchanged && sameCount) {
      let dx = curVerts[0].x - refVerts[0].x, dy = curVerts[0].y - refVerts[0].y;
      if (curVerts.every((p, i) => Math.abs(p.x - refVerts[i].x - dx) <= 1 && Math.abs(p.y - refVerts[i].y - dy) <= 1)) {
        // Figma places a dragged layer at "gesture start + pointer delta". When our last redraw did not
        // move the layer's origin as far (`lag`), Figma re-applies that part; a move nearer to Figma's
        // own position continues that gesture, one nearer to our render starts a new one.
        if (lag && Math.abs(dx - lag.x) < Math.abs(dx)) dx -= lag.x;
        if (lag && Math.abs(dy - lag.y) < Math.abs(dy)) dy -= lag.y;
        return { kind: 'shift', shift: { dx: half((baseShift.dx || 0) + dx), dy: half((baseShift.dy || 0) + dy) } };
      }
    }

    // Dragging an edge of the selection box (or one run in vector edit) moves the run on that edge:
    // an end that moved along its own side slides there, and the neighbouring segment stretches.
    if (sameCount) {
      const along = (side, a, b) => !SIDES[side] ? 0 : (side === 'left' || side === 'right') ? b.y - a.y : b.x - a.x;
      const ds = along(sa, refVerts[0], curVerts[0]);
      const de = along(sb, refVerts[refVerts.length - 1], curVerts[curVerts.length - 1]);
      if (Math.abs(ds) >= 0.5 || Math.abs(de) >= 0.5) {
        return {
          kind: 'ends',
          startOffset: half((Number(applied.startOffset) || 0) + ds),
          endOffset: half((Number(applied.endOffset) || 0) + de)
        };
      }
    }

    if (mainPts.length > 3) {
      const nextBend = extractBendOffsetFromEdit(curSegs, mainPts, bendOffset, curBox, expBox, curVerts, refVerts);
      if (nextBend) return { kind: 'bend', bendOffset: nextBend };
    }

    return { kind: 'snap-back' };
  },

  computeLeader: computeCalloutLeader,
  computeDiamondLeaderAnchor
};

