/**
 * Slyce PRO — 1:1 Desktop Worktable Simulator ported identically from SuperCut_Web:
 * - Native HTML5 <canvas> rendering with Cartesian CAD axes (0,0 at bottom-left of roll)
 * - Adaptive CM coordinate rulers (#12141a) with upper roller exclusion margin (1.9 cm)
 * - NFP multi-heuristic rasterized Auto-Nesting (Tint [0,180] / PPF [0,180,90,270])
 * - Miter normal polygon offsetting (offsetRingLocal), marquee box, Ctrl+Z / Ctrl+Y / Del
 * - Miniature piece canvas thumbnails & categorized accordion catalog (#piecesList)
 * - Live EN / ES localization + Slyce PRO sky-blue (#38BDF8) palette
 */

import { getWorkbenchModuleData } from '../data/demo_geom.js';
import {
  getWebLang,
  getWebCopy,
  translateDemoPieceName,
  translateDemoCategory,
  translateDemoMeta,
} from './i18n-web.js';

const STEPS_PER_CM = 400;
const SLYCE_CYAN = '#38BDF8';
const SLYCE_CYAN_BRIGHT = '#7dd3fc';

const RULER_LEFT = 54;
const RULER_TOP = 26;
const PAN_X_ORIGIN = 54;
const PAN_Y_ORIGIN = 38;
const MAX_UNDO_STEPS = 45;

function signedArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

function offsetRingLocal(points, deltaSteps) {
  if (!deltaSteps || Math.abs(deltaSteps) < 0.2 || points.length < 4) return points;
  const ring = points;
  if (ring.length < 3) return points;
  const sign = signedArea(ring) >= 0 ? 1 : -1;
  const d = deltaSteps * sign;
  const n = ring.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    let ux1 = curr[0] - prev[0], uy1 = curr[1] - prev[1];
    const l1 = Math.hypot(ux1, uy1) || 1;
    ux1 /= l1; uy1 /= l1;
    let ux2 = next[0] - curr[0], uy2 = next[1] - curr[1];
    const l2 = Math.hypot(ux2, uy2) || 1;
    ux2 /= l2; uy2 /= l2;
    const nx1 = uy1, ny1 = -ux1;
    const nx2 = uy2, ny2 = -ux2;
    let bx = nx1 + nx2, by = ny1 + ny2;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-5) {
      out.push([curr[0] + nx1 * d, curr[1] + ny1 * d]);
    } else {
      bx /= bl; by /= bl;
      const miter = Math.min(2.5, 1 / Math.max(0.25, Math.abs(bx * nx1 + by * ny1)));
      out.push([curr[0] + bx * d * miter, curr[1] + by * d * miter]);
    }
  }
  return out;
}

function computePieceWorldGeometry(piece) {
  const cx = (piece.widthSteps || 0) * 0.5;
  const cy = (piece.heightSteps || 0) * 0.5;
  const rad = ((piece.rotationDeg || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const mx = piece.mirrorH ? -1 : 1;
  const my = piece.mirrorV ? -1 : 1;
  const offSteps = (Number(piece.offsetCm) || 0) * STEPS_PER_CM;

  const xform = (pts, doOffset) => {
    const src = doOffset ? offsetRingLocal(pts, offSteps) : pts;
    return src.map(([px, py]) => {
      const lx = (px - cx) * mx;
      const ly = (py - cy) * my;
      return [lx * cos - ly * sin, lx * sin + ly * cos];
    });
  };

  const contours = (piece.contours || []).map((c) => xform(c, true));
  const cutouts = (piece.cutouts || [])
    .filter((co) => co.enabled !== false)
    .map((co) => xform(co.points || co, false));

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of [...contours, ...cutouts]) {
    for (const [x, y] of r) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 0; maxY = 0; }

  const tx = Number(piece.xSteps) || 0;
  const ty = Number(piece.ySteps) || 0;
  const shift = (r) => r.map(([x, y]) => [x - minX + tx, y - minY + ty]);

  return {
    contours: contours.map(shift),
    cutouts: cutouts.map(shift),
    bbox: {
      minX: tx,
      minY: ty,
      maxX: tx + (maxX - minX),
      maxY: ty + (maxY - minY),
      widthSteps: maxX - minX,
      heightSteps: maxY - minY,
    },
  };
}

function pointInPolygonLocal(pt, ring) {
  if (!ring || ring.length < 3) return false;
  const [px, py] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointToSegDistSqLocal(pt, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-9) {
    const ex = pt[0] - a[0], ey = pt[1] - a[1];
    return ex * ex + ey * ey;
  }
  let t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const cx = a[0] + t * dx - pt[0], cy = a[1] + t * dy - pt[1];
  return cx * cx + cy * cy;
}

function segmentsCrossOrTouchLocal(a1, a2, b1, b2, minDistSteps = 2.0) {
  if (
    Math.max(a1[0], a2[0]) + minDistSteps < Math.min(b1[0], b2[0]) ||
    Math.max(b1[0], b2[0]) + minDistSteps < Math.min(a1[0], a2[0]) ||
    Math.max(a1[1], a2[1]) + minDistSteps < Math.min(b1[1], b2[1]) ||
    Math.max(b1[1], b2[1]) + minDistSteps < Math.min(a1[1], a2[1])
  ) return false;
  const dxA = a2[0] - a1[0], dyA = a2[1] - a1[1];
  const dxB = b2[0] - b1[0], dyB = b2[1] - b1[1];
  const denom = dxA * dyB - dyA * dxB;
  if (Math.abs(denom) > 1e-8) {
    const rx = b1[0] - a1[0], ry = b1[1] - a1[1];
    const t = (rx * dyB - ry * dxB) / denom;
    const u = (rx * dyA - ry * dxA) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
  }
  const dSq = minDistSteps * minDistSteps;
  return (
    pointToSegDistSqLocal(a1, b1, b2) <= dSq ||
    pointToSegDistSqLocal(a2, b1, b2) <= dSq ||
    pointToSegDistSqLocal(b1, a1, a2) <= dSq ||
    pointToSegDistSqLocal(b2, a1, a2) <= dSq
  );
}

function ringBoundsLocal(ring) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x; if (y < minY) minY = y;
    if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function decimateRingFast(ring, maxPts = 64) {
  if (!ring || ring.length <= maxPts) return ring;
  const stride = Math.ceil(ring.length / maxPts);
  const out = [];
  for (let i = 0; i < ring.length; i += stride) out.push(ring[i]);
  return out;
}

function detectOverlapsFromGeoms(pieces, geoms, minClearanceSteps = 4.0) {
  const overlappingIds = new Set();
  const items = geoms.map((g, idx) => {
    const rings = g.contours.map((r) => decimateRingFast(r, 64));
    return {
      id: pieces[idx]?.instanceId || '',
      bbox: g.bbox,
      rings,
      rBoxes: rings.map(ringBoundsLocal),
    };
  });

  for (let i = 0; i < items.length; i++) {
    const A = items[i];
    for (let j = i + 1; j < items.length; j++) {
      const B = items[j];
      if (
        A.bbox.maxX + minClearanceSteps < B.bbox.minX ||
        B.bbox.maxX + minClearanceSteps < A.bbox.minX ||
        A.bbox.maxY + minClearanceSteps < B.bbox.minY ||
        B.bbox.maxY + minClearanceSteps < A.bbox.minY
      ) continue;

      let hit = false;
      for (let ra = 0; ra < A.rings.length && !hit; ra++) {
        const rA = A.rings[ra], bbA = A.rBoxes[ra];
        if (rA.length < 2) continue;
        for (let rb = 0; rb < B.rings.length && !hit; rb++) {
          const rB = B.rings[rb], bbB = B.rBoxes[rb];
          if (
            rB.length < 2 ||
            bbA.maxX + minClearanceSteps < bbB.minX ||
            bbB.maxX + minClearanceSteps < bbA.minX ||
            bbA.maxY + minClearanceSteps < bbB.minY ||
            bbB.maxY + minClearanceSteps < bbA.minY
          ) continue;

          for (let ia = 0; ia < rA.length && !hit; ia++) {
            const a1 = rA[ia], a2 = rA[(ia + 1) % rA.length];
            for (let ib = 0; ib < rB.length; ib++) {
              const b1 = rB[ib], b2 = rB[(ib + 1) % rB.length];
              if (segmentsCrossOrTouchLocal(a1, a2, b1, b2, minClearanceSteps)) {
                hit = true;
                break;
              }
            }
          }
          if (!hit && (pointInPolygonLocal(rA[0], rB) || pointInPolygonLocal(rB[0], rA))) hit = true;
        }
      }
      if (hit) {
        overlappingIds.add(A.id);
        overlappingIds.add(B.id);
      }
    }
  }
  return { overlappingIds };
}

function splitMultiContourPieceLocal(piece) {
  if (!piece || !Array.isArray(piece.contours) || piece.contours.length <= 1) return [piece];
  const cx = (piece.widthSteps || 0) * 0.5;
  const cy = (piece.heightSteps || 0) * 0.5;
  const rad = ((piece.rotationDeg || 0) * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const mx = piece.mirrorH ? -1 : 1, my = piece.mirrorV ? -1 : 1;

  const rotPt = ([px, py]) => {
    const lx = (px - cx) * mx;
    const ly = (py - cy) * my;
    return [lx * cos - ly * sin, lx * sin + ly * cos];
  };

  const rotContours = piece.contours.map((c) => c.map(rotPt));
  let gMinX = Infinity, gMinY = Infinity;
  for (const r of rotContours) {
    for (const [x, y] of r) { if (x < gMinX) gMinX = x; if (y < gMinY) gMinY = y; }
  }
  const baseTx = (Number(piece.xSteps) || 0) - gMinX;
  const baseTy = (Number(piece.ySteps) || 0) - gMinY;

  return rotContours.map((rc, idx) => {
    const worldRing = rc.map(([x, y]) => [x + baseTx, y + baseTy]);
    const bb = ringBoundsLocal(worldRing);
    return {
      ...piece,
      instanceId: `${piece.instanceId}_p${idx + 1}_${Math.random().toString(36).slice(2, 5)}`,
      partIndex: idx + 1,
      partTotal: rotContours.length,
      name: translateDemoPieceName({ ...piece, partIndex: idx + 1, partTotal: rotContours.length }, getWebLang()),
      widthSteps: Math.max(1, Math.round(bb.maxX - bb.minX)),
      heightSteps: Math.max(1, Math.round(bb.maxY - bb.minY)),
      xSteps: Math.max(0, Math.round(bb.minX)),
      ySteps: Math.max(0, Math.round(bb.minY)),
      rotationDeg: 0,
      mirrorH: false,
      mirrorV: false,
      contours: [worldRing.map(([x, y]) => [x - bb.minX, y - bb.minY])],
      cutouts: [],
    };
  });
}

function mergeIntervals1DLocal(intervals) {
  if (intervals.length <= 1) return intervals;
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [intervals[0].slice()];
  for (let i = 1; i < intervals.length; i++) {
    const cur = intervals[i], last = merged[merged.length - 1];
    if (cur[0] <= last[1] + 0.5) {
      if (cur[1] > last[1]) last[1] = cur[1];
    } else merged.push([cur[0], cur[1]]);
  }
  return merged;
}

function rasterizeContoursToBandsLocal(contours, bandSteps) {
  const bandMap = new Map();
  const addSpan = (b, x0, x1) => {
    if (!bandMap.has(b)) bandMap.set(b, []);
    bandMap.get(b).push([x0, x1]);
  };
  for (const rawRing of contours) {
    if (!rawRing || rawRing.length < 2) continue;
    const ring = decimateRingFast(rawRing, 36);
    const bb = ringBoundsLocal(ring);
    const minB = Math.floor(bb.minY / bandSteps);
    const maxB = Math.floor(bb.maxY / bandSteps);
    const n = ring.length;
    for (let b = minB; b <= maxB; b++) {
      const yMid = (b + 0.5) * bandSteps;
      const xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [x1, y1] = ring[j], [x2, y2] = ring[i];
        if (y1 > yMid !== y2 > yMid) xs.push(x1 + ((yMid - y1) * (x2 - x1)) / (y2 - y1));
      }
      xs.sort((a, c) => a - c);
      for (let k = 0; k + 1 < xs.length; k += 2) addSpan(b, xs[k], xs[k + 1]);
    }
    for (let i = 0; i < n; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % n];
      const eyMin = Math.min(y1, y2), eyMax = Math.max(y1, y2);
      const bStart = Math.floor(eyMin / bandSteps), bEnd = Math.floor(eyMax / bandSteps);
      const dy = y2 - y1;
      for (let b = bStart; b <= bEnd; b++) {
        const clipY0 = Math.max(eyMin, b * bandSteps);
        const clipY1 = Math.min(eyMax, (b + 1) * bandSteps);
        if (Math.abs(dy) < 1e-6) addSpan(b, Math.min(x1, x2), Math.max(x1, x2));
        else {
          const cx0 = x1 + ((clipY0 - y1) / dy) * (x2 - x1);
          const cx1 = x1 + ((clipY1 - y1) / dy) * (x2 - x1);
          addSpan(b, Math.min(cx0, cx1), Math.max(cx0, cx1));
        }
      }
    }
  }
  const entries = [];
  for (const [b, list] of bandMap.entries()) entries.push([b, mergeIntervals1DLocal(list)]);
  entries.sort((a, b) => a[0] - b[0]);
  return entries;
}

const NEST_BAND_STEPS = 320;

function smartPlacementNestSinglePassLocal(items, sortFn, options = {}) {
  const rollWidthSteps = (Number(options.rollWidthCm) || 101.6) * STEPS_PER_CM;
  const sideMarginSteps = Math.round((Number(options.sideMarginCm) || 1.9) * STEPS_PER_CM);
  const spacingSteps = Math.max(80, Math.round((Number(options.spacingCm) || 0.7) * STEPS_PER_CM));
  const marginSteps = Math.round(0.4 * STEPS_PER_CM);
  const padRadius = spacingSteps + 12;
  const maxDb = Math.ceil(padRadius / NEST_BAND_STEPS) + 1;
  const usableMinY = marginSteps;
  const usableMaxY = Math.max(usableMinY + 400, rollWidthSteps - sideMarginSteps);
  const minBaseBand = Math.ceil(usableMinY / NEST_BAND_STEPS);

  const ordered = items.slice().sort(sortFn);
  const boardBands = new Map();
  let currentRollMaxX = 0;
  const results = new Array(items.length);

  for (const item of ordered) {
    const basePiece = item.piece;
    let bestPose = null;

    for (const pose of item.poses) {
      const fitsRollWidth = usableMinY + pose.ph <= usableMaxY + 0.5;
      if (!fitsRollWidth && bestPose && bestPose.fitsRollWidth) continue;

      const maxValidY = Math.max(usableMinY, usableMaxY - pose.ph);
      const maxBaseBand = Math.max(minBaseBand, Math.floor(maxValidY / NEST_BAND_STEPS));

      for (let baseBand = minBaseBand; baseBand <= maxBaseBand; baseBand++) {
        const y0 = baseBand === minBaseBand ? usableMinY : baseBand * NEST_BAND_STEPS;
        if (y0 + pose.ph > usableMaxY + 0.5 && baseBand > minBaseBand) break;
        const forbidden = [];
        const bandShift = Math.floor(y0 / NEST_BAND_STEPS);
        for (const [relB, pSpans] of pose.localBands) {
          const bSpans = boardBands.get(bandShift + relB);
          if (!bSpans) continue;
          for (const [pL, pR] of pSpans) {
            for (const [bL, bR] of bSpans) {
              const fEnd = bR - pL;
              if (fEnd > marginSteps) forbidden.push([bL - pR, fEnd]);
            }
          }
        }
        let x0 = marginSteps;
        if (forbidden.length > 0) {
          forbidden.sort((a, b) => a[0] - b[0]);
          for (const [fL, fR] of forbidden) {
            if (x0 < fL - 0.1) break;
            if (fR > x0) x0 = fR;
          }
        }
        const maxX = x0 + pose.pw;
        const candidateRollMaxX = Math.max(currentRollMaxX, maxX);
        if (bestPose && bestPose.fitsRollWidth === fitsRollWidth && candidateRollMaxX > bestPose.rollMaxX + 0.5) continue;

        const cand = {
          angle: pose.angle,
          xSteps: x0,
          ySteps: y0,
          maxX,
          rollMaxX: candidateRollMaxX,
          fitsRollWidth,
          rotDelta: pose.rotDelta,
          localBands: pose.localBands,
        };
        if (
          !bestPose ||
          (cand.fitsRollWidth && !bestPose.fitsRollWidth) ||
          (cand.fitsRollWidth === bestPose.fitsRollWidth &&
            (cand.rollMaxX < bestPose.rollMaxX - 1.0 ||
              (Math.abs(cand.rollMaxX - bestPose.rollMaxX) <= 1.0 &&
                (cand.maxX < bestPose.maxX - 1.0 ||
                  (Math.abs(cand.maxX - bestPose.maxX) <= 1.0 && cand.rotDelta < bestPose.rotDelta - 1e-6)))))
        ) bestPose = cand;
      }
    }

    const bandShift = Math.floor(bestPose.ySteps / NEST_BAND_STEPS);
    for (const [relB, pSpans] of bestPose.localBands) {
      const centerBand = bandShift + relB;
      for (let db = -maxDb; db <= maxDb; db++) {
        const minDy = db === 0 ? 0 : (Math.abs(db) - 1) * NEST_BAND_STEPS;
        if (minDy >= padRadius) continue;
        const dx = Math.sqrt(padRadius * padRadius - minDy * minDy);
        const targetBand = centerBand + db;
        if (!boardBands.has(targetBand)) boardBands.set(targetBand, []);
        const list = boardBands.get(targetBand);
        for (const [pL, pR] of pSpans) list.push([bestPose.xSteps + pL - dx, bestPose.xSteps + pR + dx]);
      }
    }
    for (const [bKey, list] of boardBands.entries()) {
      if (list.length > 1) boardBands.set(bKey, mergeIntervals1DLocal(list));
    }
    if (bestPose.maxX > currentRollMaxX) currentRollMaxX = bestPose.maxX;
    results[item.idx] = {
      ...basePiece,
      rotationDeg: bestPose.angle,
      xSteps: Math.round(bestPose.xSteps),
      ySteps: Math.round(bestPose.ySteps),
    };
  }

  let minX = Infinity, minY = Infinity;
  for (const p of results) {
    const b = computePieceWorldGeometry(p).bbox;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
  }
  if (Number.isFinite(minX)) {
    const dx = marginSteps - minX, dy = marginSteps - minY;
    for (const p of results) {
      p.xSteps = Math.round(p.xSteps + dx);
      p.ySteps = Math.round(p.ySteps + dy);
    }
  }
  return results;
}

function smartPlacementNestLocal(pieces, options = {}) {
  if (!pieces || pieces.length === 0) return [];
  const isPpf = Boolean(options.isPpf);
  const candidateAngles = isPpf ? [0, 180, 90, 270] : [0, 180];

  const preparedItems = pieces.map((p, idx) => {
    const g0 = computePieceWorldGeometry({ ...p, xSteps: 0, ySteps: 0 });
    let polyArea = 0;
    for (const c of g0.contours) polyArea += Math.abs(signedArea(c));
    const w = g0.bbox.widthSteps, h = g0.bbox.heightSteps;
    const origAngle = ((Number(p.rotationDeg) || 0) % 360 + 360) % 360;
    const anglesToTry = isPpf ? Array.from(new Set([origAngle, ...candidateAngles])) : candidateAngles;
    const poses = anglesToTry.map((angle) => {
      const probe = computePieceWorldGeometry({ ...p, rotationDeg: angle, xSteps: 0, ySteps: 0 });
      const rawRotDiff = Math.abs(angle - origAngle) % 360;
      return {
        angle,
        pw: probe.bbox.widthSteps,
        ph: probe.bbox.heightSteps,
        rotDelta: Math.min(rawRotDiff, 360 - rawRotDiff),
        localBands: rasterizeContoursToBandsLocal(probe.contours, NEST_BAND_STEPS),
      };
    });
    return { idx, piece: p, sortKey: Math.max(polyArea, w * h * 0.65), polyArea, w, h, aspect: w / Math.max(1, h), poses };
  });

  const heuristics = [
    (a, b) => b.aspect - a.aspect,
    (a, b) => b.w - a.w,
    (a, b) => b.sortKey - a.sortKey,
    (a, b) => (b.w + b.h) - (a.w + a.h),
    (a, b) => b.h - a.h,
  ];
  let best = null, minLen = Infinity;
  for (const fn of heuristics) {
    const layout = smartPlacementNestSinglePassLocal(preparedItems, fn, options);
    let maxX = 0;
    for (const p of layout) {
      const b = computePieceWorldGeometry(p).bbox;
      if (b.maxX > maxX) maxX = b.maxX;
    }
    if (maxX < minLen) { minLen = maxX; best = layout; }
  }
  return best || pieces;
}

function chooseAdaptiveRulerSteps(zoom) {
  const cmCandidates = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
  let majorCm = cmCandidates[cmCandidates.length - 1];
  for (const c of cmCandidates) {
    if (c * STEPS_PER_CM * zoom >= 62) { majorCm = c; break; }
  }
  const majorSteps = majorCm * STEPS_PER_CM;
  return { majorSteps, minorSteps: majorSteps / 4 };
}

function formatRulerTickLabel(stepsVal, isHorizontal) {
  const cm = stepsVal / STEPS_PER_CM;
  const clean = Number.isInteger(cm) ? String(cm) : cm.toFixed(1);
  if (isHorizontal && cm > 0 && cm % 100 === 0) {
    return { main: clean, sub: `(${cm / 100}m)` };
  }
  return { main: clean, sub: '' };
}

function drawMiniPieceSilhouette(canvasEl, pieceMeta) {
  const w = canvasEl.width, h = canvasEl.height;
  const ctx = canvasEl.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const g = computePieceWorldGeometry({ ...pieceMeta, xSteps: 0, ySteps: 0, rotationDeg: 0, mirrorH: false, mirrorV: false });
  const pad = 7;
  const bw = Math.max(1, g.bbox.widthSteps);
  const bh = Math.max(1, g.bbox.heightSteps);
  const sc = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh);
  const ox = (w - bw * sc) * 0.5;
  const oy = (h - bh * sc) * 0.5;

  const sx = (x) => ox + (x - g.bbox.minX) * sc;
  const sy = (y) => h - (oy + (y - g.bbox.minY) * sc);

  ctx.fillStyle = 'rgba(28, 32, 43, 0.88)';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'round';
  for (const ring of g.contours) {
    if (ring.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(sx(ring[0][0]), sy(ring[0][1]));
    for (let i = 1; i < ring.length; i++) ctx.lineTo(sx(ring[i][0]), sy(ring[i][1]));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (g.cutouts.length) {
    ctx.fillStyle = '#13151c';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.1;
    for (const co of g.cutouts) {
      if (co.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(sx(co[0][0]), sy(co[0][1]));
      for (let i = 1; i < co.length; i++) ctx.lineTo(sx(co[i][0]), sy(co[i][1]));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function initSimulator(options = {}) {
  const canvas = document.getElementById('workCanvas');
  const container = document.getElementById('canvasContainer');
  const piecesListEl = document.getElementById('piecesList');
  if (!canvas || !container || !piecesListEl) return null;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const el = (id) => document.getElementById(id);

  const state = {
    selectedType: 'TINT',
    meta: null,
    rollWidthCm: 101.6,
    sideMarginCm: 1.9,
    templates: [],
    collapsedGroups: new Set(),
    tablePieces: [],
    selectedInstanceId: null,
    selectedInstanceIds: new Set(),
    isMarqueeSelecting: false,
    marqueeStart: [0, 0],
    marqueeCurrent: [0, 0],
    dragPieceOrigins: new Map(),
    dragPreSnapshot: null,
    showCamPreview: false,
    activeTool: 'select',
    isSpacePressed: false,
    panX: PAN_X_ORIGIN,
    panY: PAN_Y_ORIGIN,
    zoom: 0.0085,
    isPanning: false,
    isDraggingPiece: false,
    dragStartMouse: [0, 0],
    dragStartOrigin: [0, 0],
    cutSim: null,
  };

  let undoStack = [];
  let redoStack = [];
  let instSeq = 1;
  const thumbUrlCache = new Map();
  const moduleLayoutCache = new Map();

  const simCopy = () => getWebCopy(getWebLang()).simulator;
  const locPieceName = (p) => translateDemoPieceName(p, getWebLang());
  const locCategory = (rawCat) => translateDemoCategory(rawCat, getWebLang());

  const pushUndoSnapshot = (customPrev = null) => {
    undoStack.push({
      tablePieces: structuredClone(customPrev || state.tablePieces),
      selectedInstanceIds: Array.from(state.selectedInstanceIds),
      selectedInstanceId: state.selectedInstanceId,
    });
    if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
    redoStack = [];
    updateUndoRedoButtons();
  };

  const updateUndoRedoButtons = () => {
    const bUndo = el('btnUndo');
    const bRedo = el('btnRedo');
    if (bUndo) bUndo.disabled = undoStack.length === 0;
    if (bRedo) bRedo.disabled = redoStack.length === 0;
  };

  const getSelectedPieces = () => {
    if (state.selectedInstanceIds.size === 0 && state.selectedInstanceId) {
      state.selectedInstanceIds.add(state.selectedInstanceId);
    }
    return state.tablePieces.filter((p) => state.selectedInstanceIds.has(p.instanceId));
  };

  const getSelectedPiece = () => {
    const sel = state.tablePieces.find((p) => p.instanceId === state.selectedInstanceId);
    if (sel) return sel;
    const firstId = state.selectedInstanceIds.values().next().value;
    if (firstId) {
      state.selectedInstanceId = firstId;
      return state.tablePieces.find((p) => p.instanceId === firstId) || null;
    }
    return null;
  };

  const syncInspectorUI = () => {
    const sc = simCopy();
    const bar = el('pieceInspector');
    const p = getSelectedPiece();
    if (!bar) return;
    if (!p) {
      bar.classList.add('is-hidden');
      if (el('inspName')) el('inspName').textContent = sc.noPiece;
      return;
    }
    bar.classList.remove('is-hidden');
    const subPartsNote = (p.contours?.length || 0) > 1
      ? ` · [${sc.kitShort} ${p.contours.length} ${sc.pcsShort}]`
      : '';
    if (el('inspName')) el('inspName').textContent = `${locPieceName(p)}${subPartsNote}`;
    if (el('inspAngle')) el('inspAngle').value = String(Math.round(p.rotationDeg || 0));
    if (el('inspMarginCm')) el('inspMarginCm').value = String((Number(p.offsetCm) || 0).toFixed(1));
  };

  const buildCamPreviewPaths = (geoms) => {
    const sc = simCopy();
    const orderedIdxs = geoms.map((_, i) => i).sort((ia, ib) => {
      const ba = geoms[ia].bbox, bb = geoms[ib].bbox;
      return (ba.minX - bb.minX) || (ba.minY - bb.minY);
    });
    const list = [];
    let order = 1;
    for (const idx of orderedIdxs) {
      const g = geoms[idx];
      const pName = locPieceName(state.tablePieces[idx]);
      for (const co of g.cutouts) {
        if (co.length > 1) list.push({ order: order++, kind: 'cutout', points: co, label: `${pName} (${sc.cutoutWord})` });
      }
      for (const ring of g.contours) {
        if (ring.length > 1) list.push({ order: order++, kind: 'contour', points: ring, label: pName });
      }
    }
    return list;
  };

  const updateStatusBar = (worldGeoms, overlaps) => {
    const sc = simCopy();
    const rollSteps = state.rollWidthCm * STEPS_PER_CM;
    const sideMarginSteps = Math.round(state.sideMarginCm * STEPS_PER_CM);
    const usableSteps = Math.max(1, rollSteps - sideMarginSteps);
    const usableCm = Math.max(0, state.rollWidthCm - state.sideMarginCm).toFixed(1);

    let maxX = 0, maxY = 0, approxCutSteps = 0, netArea = 0, rollerViolations = 0;
    for (const g of worldGeoms) {
      if (g.bbox.maxX > maxX) maxX = g.bbox.maxX;
      if (g.bbox.maxY > maxY) maxY = g.bbox.maxY;
      if (g.bbox.maxY > usableSteps + 8) rollerViolations++;
      for (const r of g.contours) {
        netArea += Math.abs(signedArea(r));
        for (let i = 1; i < r.length; i++) approxCutSteps += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
      }
    }

    const cnt = state.tablePieces.length;
    if (el('statPieces')) el('statPieces').textContent = `${cnt} ${sc.onBedSuffix}`;
    if (el('statRollWidth')) el('statRollWidth').textContent = `${state.rollWidthCm.toFixed(1)} cm`;
    if (el('statUsableWidth')) el('statUsableWidth').textContent = `${usableCm} cm`;
    if (el('statUsedLength')) el('statUsedLength').textContent = `${(maxX / STEPS_PER_CM).toFixed(2)} cm`;
    if (el('statCutMeters')) el('statCutMeters').textContent = `${sc.linearCutWord} ${(approxCutSteps / STEPS_PER_CM / 100).toFixed(2)} m`;

    const effEl = el('statEfficiency');
    if (effEl) {
      if (cnt === 0 || maxX <= 0) effEl.textContent = '—';
      else effEl.textContent = `${Math.min(99.9, Math.max(1, (netArea / (usableSteps * maxX)) * 100)).toFixed(1)}%`;
    }

    const alertEl = el('statFitAlert');
    if (alertEl) {
      const ov = overlaps.overlappingIds.size;
      if (state.cutSim?.activeMsg) {
        alertEl.className = 'fit-sim';
        alertEl.textContent = state.cutSim.activeMsg;
      } else if (rollerViolations > 0 && ov > 0) {
        alertEl.className = 'fit-warn';
        alertEl.textContent = sc.alertBoth.replace('{ov}', ov).replace('{rv}', rollerViolations);
      } else if (rollerViolations > 0) {
        alertEl.className = 'fit-warn';
        alertEl.textContent = sc.alertRoller.replace('{rv}', rollerViolations).replace('{m}', state.sideMarginCm);
      } else if (ov > 0) {
        alertEl.className = 'fit-warn';
        alertEl.textContent = sc.alertOverlap.replace('{ov}', ov);
      } else if (maxY > rollSteps + 8) {
        alertEl.className = 'fit-warn';
        alertEl.textContent = sc.alertExceeds.replace('{y}', (maxY / STEPS_PER_CM).toFixed(1)).replace('{rw}', state.rollWidthCm);
      } else {
        alertEl.className = 'fit-ok';
        alertEl.textContent = sc.withinArea;
      }
    }
  };

  function drawWorktable() {
    const sc = simCopy();
    const dpr = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Neutral dark outer bed
    ctx.fillStyle = '#0c0e14';
    ctx.fillRect(0, 0, width, height);

    const rollSteps = state.rollWidthCm * STEPS_PER_CM;
    const sideMarginSteps = Math.round(state.sideMarginCm * STEPS_PER_CM);
    const usableSteps = Math.max(0, rollSteps - sideMarginSteps);

    const z = state.zoom;
    const ox = state.panX;
    const oy = state.panY;
    const { majorSteps: rulerMajor, minorSteps: rulerMinor } = chooseAdaptiveRulerSteps(z);

    const rollHeightPx = rollSteps * z;
    const rollBottomY = oy + rollHeightPx;
    const topRollerY = oy + sideMarginSteps * z;
    const toScreenX = (x) => ox + x * z;
    const toScreenY = (y) => rollBottomY - y * z;

    // Smooth dark film surface (identical to desktop app)
    const rollStartDrawX = Math.max(RULER_LEFT, ox);
    ctx.fillStyle = '#13151c';
    ctx.fillRect(rollStartDrawX, oy, Math.max(0, width - rollStartDrawX), rollHeightPx);

    // Coral upper roller margin strip
    ctx.fillStyle = 'rgba(244, 63, 94, 0.09)';
    ctx.fillRect(rollStartDrawX, oy, Math.max(0, width - rollStartDrawX), Math.max(0, sideMarginSteps * z));

    ctx.strokeStyle = 'rgba(244, 63, 94, 0.38)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(rollStartDrawX, oy);
    ctx.lineTo(width, oy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(rollStartDrawX, topRollerY);
    ctx.lineTo(width, topRollerY);
    ctx.stroke();

    ctx.strokeStyle = '#3b4256';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(rollStartDrawX, rollBottomY);
    ctx.lineTo(width, rollBottomY);
    ctx.stroke();

    const worldGeoms = state.tablePieces.map((p) => computePieceWorldGeometry(p));
    const overlaps = detectOverlapsFromGeoms(state.tablePieces, worldGeoms);

    for (let i = 0; i < state.tablePieces.length; i++) {
      const piece = state.tablePieces[i];
      const geom = worldGeoms[i];
      const isSel = piece.instanceId === state.selectedInstanceId || state.selectedInstanceIds.has(piece.instanceId);
      const isOver = overlaps.overlappingIds.has(piece.instanceId);
      const touchesRoller = geom.bbox.maxY > usableSteps + 8;
      const exceeds = geom.bbox.maxY > rollSteps + 8 || geom.bbox.minY < -8;

      ctx.fillStyle = exceeds || touchesRoller
        ? 'rgba(244, 63, 94, 0.22)'
        : isOver
          ? 'rgba(249, 115, 22, 0.24)'
          : isSel
            ? 'rgba(56, 189, 248, 0.12)'
            : 'rgba(28, 32, 43, 0.82)';

      ctx.strokeStyle = exceeds || touchesRoller
        ? '#fb7185'
        : isOver
          ? '#fb923c'
          : isSel
            ? SLYCE_CYAN
            : '#e2e8f0';

      ctx.lineWidth = isSel ? 2.3 : isOver || touchesRoller ? 2.1 : 1.85;
      ctx.lineJoin = 'round';

      for (const ring of geom.contours) {
        if (ring.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(toScreenX(ring[0][0]), toScreenY(ring[0][1]));
        for (let k = 1; k < ring.length; k++) ctx.lineTo(toScreenX(ring[k][0]), toScreenY(ring[k][1]));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (geom.cutouts.length) {
        ctx.fillStyle = '#101219';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        for (const hole of geom.cutouts) {
          if (hole.length < 2) continue;
          ctx.beginPath();
          ctx.moveTo(toScreenX(hole[0][0]), toScreenY(hole[0][1]));
          for (let k = 1; k < hole.length; k++) ctx.lineTo(toScreenX(hole[k][0]), toScreenY(hole[k][1]));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      if (isSel) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(
          toScreenX(geom.bbox.minX),
          toScreenY(geom.bbox.maxY),
          geom.bbox.widthSteps * z,
          geom.bbox.heightSteps * z
        );
        ctx.setLineDash([]);
      }

      if (geom.bbox.widthSteps * z > 42 && geom.bbox.heightSteps * z > 20) {
        const lx = toScreenX(geom.bbox.minX) + 7;
        const ly = toScreenY(geom.bbox.maxY) + 15;
        if (touchesRoller && geom.bbox.heightSteps * z > 26) {
          ctx.fillStyle = '#fb7185';
          ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(sc.canvasInvade, lx, ly);
        } else if (isOver && geom.bbox.heightSteps * z > 26) {
          ctx.fillStyle = '#fb923c';
          ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(sc.canvasOverlap, lx, ly);
        }
      }
    }

    // Blade Path G0 Preview (#btnCamPreview)
    if (state.showCamPreview && state.tablePieces.length > 0) {
      const preview = buildCamPreviewPaths(worldGeoms);
      let prevEnd = [0, 0];
      for (const pathItem of preview) {
        const pts = pathItem.points;
        if (!pts || pts.length < 2) continue;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(toScreenX(prevEnd[0]), toScreenY(prevEnd[1]));
        ctx.lineTo(toScreenX(pts[0][0]), toScreenY(pts[0][1]));
        ctx.stroke();
        ctx.setLineDash([]);

        const sx = toScreenX(pts[0][0]), sy = toScreenY(pts[0][1]);
        ctx.fillStyle = pathItem.kind === 'cutout' ? '#f59e0b' : SLYCE_CYAN;
        ctx.beginPath();
        ctx.arc(sx, sy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#051018';
        ctx.font = '800 8.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(String(pathItem.order), sx - (pathItem.order >= 10 ? 5 : 2.5), sy + 3);
        prevEnd = pts[0];
      }
    }

    // Animated Plotter Cut Simulation (G0 rapid + G1 cutting path)
    if (state.cutSim && state.cutSim.ops.length > 0) {
      const sim = state.cutSim;
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.3;
      ctx.lineJoin = 'round';
      for (let i = 0; i <= sim.opIdx && i < sim.ops.length; i++) {
        const op = sim.ops[i];
        if (op.kind !== 'G1') continue;
        const limitIdx = i < sim.opIdx ? op.points.length - 1 : sim.ptIdx;
        if (limitIdx >= 1 || (i === sim.opIdx && sim.headWorld)) {
          ctx.beginPath();
          ctx.moveTo(toScreenX(op.points[0][0]), toScreenY(op.points[0][1]));
          for (let k = 1; k <= Math.min(limitIdx, op.points.length - 1); k++) {
            ctx.lineTo(toScreenX(op.points[k][0]), toScreenY(op.points[k][1]));
          }
          if (i === sim.opIdx && sim.headWorld) {
            ctx.lineTo(toScreenX(sim.headWorld[0]), toScreenY(sim.headWorld[1]));
          } else if (i < sim.opIdx) {
            ctx.closePath();
          }
          ctx.stroke();
        }
      }

      const curOp = sim.ops[sim.opIdx];
      if (sim.headWorld) {
        const hx = toScreenX(sim.headWorld[0]);
        const hy = toScreenY(sim.headWorld[1]);
        const isRapid = curOp?.kind === 'G0';

        // Plotter bridge gantry rail
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(hx, Math.max(RULER_TOP, oy - 6));
        ctx.lineTo(hx, Math.min(height, rollBottomY + 6));
        ctx.stroke();

        const glowColor = isRapid ? 'rgba(56, 189, 248, 0.7)' : 'rgba(125, 211, 252, 0.9)';
        const halo = ctx.createRadialGradient(hx, hy, 1, hx, hy, isRapid ? 9 : 13);
        halo.addColorStop(0, glowColor);
        halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(hx, hy, isRapid ? 9 : 13, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isRapid ? SLYCE_CYAN : SLYCE_CYAN_BRIGHT;
        ctx.beginPath();
        ctx.arc(hx, hy, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // L-shaped CAD Coordinate Rulers (#12141a)
    ctx.fillStyle = '#12141a';
    ctx.fillRect(RULER_LEFT, 0, width - RULER_LEFT, RULER_TOP);
    ctx.fillRect(0, RULER_TOP, RULER_LEFT, height - RULER_TOP);
    ctx.strokeStyle = '#272b38';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_TOP + 0.5);
    ctx.lineTo(width, RULER_TOP + 0.5);
    ctx.moveTo(RULER_LEFT + 0.5, 0);
    ctx.lineTo(RULER_LEFT + 0.5, height);
    ctx.stroke();

    // Horizontal X Ruler
    ctx.save();
    ctx.beginPath();
    ctx.rect(RULER_LEFT + 1, 0, Math.max(0, width - RULER_LEFT - 1), RULER_TOP);
    ctx.clip();
    if (rulerMinor * z >= 7) {
      const startMinX = Math.max(0, Math.floor((RULER_LEFT - ox) / (rulerMinor * z)) * rulerMinor);
      let subIdx = Math.round(startMinX / rulerMinor);
      for (let gx = startMinX; ox + gx * z < width; gx += rulerMinor, subIdx++) {
        if (subIdx % 4 === 0) continue;
        const px = Math.round(toScreenX(gx)) + 0.5;
        ctx.strokeStyle = subIdx % 2 === 0 ? '#94a3b8' : 'rgba(100,116,139,0.7)';
        ctx.beginPath();
        ctx.moveTo(px, RULER_TOP - (subIdx % 2 === 0 ? 7 : 4));
        ctx.lineTo(px, RULER_TOP);
        ctx.stroke();
      }
    }
    const startMajX = Math.max(0, Math.floor((RULER_LEFT - ox - 60) / (rulerMajor * z)) * rulerMajor);
    for (let gx = startMajX; ox + gx * z < width; gx += rulerMajor) {
      const px = Math.round(toScreenX(gx)) + 0.5;
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(px, RULER_TOP - 8);
      ctx.lineTo(px, RULER_TOP);
      ctx.stroke();
      const lbl = formatRulerTickLabel(gx, true);
      ctx.font = `${gx === 0 || lbl.sub ? '700' : '500'} 10px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = gx === 0 || lbl.sub ? '#ffffff' : '#cbd5e1';
      ctx.fillText(lbl.main, px + 5, 13);
      if (lbl.sub) {
        const mw = ctx.measureText(lbl.main).width;
        ctx.font = '400 8.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#8f92a8';
        ctx.fillText(lbl.sub, px + 5 + mw + 3, 13);
      }
    }
    ctx.restore();

    // Vertical Y Ruler
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, RULER_TOP + 1, RULER_LEFT, Math.max(0, height - RULER_TOP - 1));
    ctx.clip();
    if (rulerMinor * z >= 7) {
      let subIdx = 0;
      for (let gy = 0; gy <= rollSteps + 1; gy += rulerMinor, subIdx++) {
        if (subIdx % 4 === 0) continue;
        const py = Math.round(toScreenY(gy)) + 0.5;
        if (py < RULER_TOP || py > height) continue;
        ctx.strokeStyle = subIdx % 2 === 0 ? '#94a3b8' : 'rgba(100,116,139,0.7)';
        ctx.beginPath();
        ctx.moveTo(RULER_LEFT - (subIdx % 2 === 0 ? 7 : 4), py);
        ctx.lineTo(RULER_LEFT, py);
        ctx.stroke();
      }
    }
    let lastPy = Infinity;
    for (let gy = 0; gy <= rollSteps + 1; gy += rulerMajor) {
      const py = Math.round(toScreenY(gy)) + 0.5;
      if (py < RULER_TOP + 2 || py > height) continue;
      ctx.strokeStyle = gy === 0 ? '#ffffff' : '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(RULER_LEFT - 8, py);
      ctx.lineTo(RULER_LEFT, py);
      ctx.stroke();
      if (Math.abs(lastPy - py) >= 15) {
        const lbl = formatRulerTickLabel(gy, false);
        ctx.font = `${gy === 0 ? '700' : '500'} 10px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = gy === 0 ? '#ffffff' : '#cbd5e1';
        ctx.fillText(lbl.main, 7, py + 3.5);
        lastPy = py;
      }
    }
    const topEdgePy = Math.round(oy) + 0.5;
    if (topEdgePy >= RULER_TOP + 4 && topEdgePy <= height) {
      ctx.strokeStyle = SLYCE_CYAN;
      ctx.beginPath();
      ctx.moveTo(RULER_LEFT - 10, topEdgePy);
      ctx.lineTo(RULER_LEFT, topEdgePy);
      ctx.stroke();
      if (Math.abs(lastPy - topEdgePy) >= 13) {
        ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = SLYCE_CYAN;
        ctx.fillText(String(Math.round(state.rollWidthCm)), 7, topEdgePy + 3.5);
      }
    }
    ctx.restore();

    // Top-left "CM" badge in Slyce Sky Blue (#38BDF8)
    ctx.fillStyle = '#161922';
    ctx.fillRect(0, 0, RULER_LEFT, RULER_TOP);
    ctx.strokeStyle = '#272b38';
    ctx.strokeRect(0.5, 0.5, RULER_LEFT, RULER_TOP);
    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = SLYCE_CYAN;
    const uw = ctx.measureText('CM').width;
    ctx.fillText('CM', (RULER_LEFT - uw) * 0.5, 16.5);

    // Marquee Selection Box
    if (state.isMarqueeSelecting) {
      const sx = Math.min(state.marqueeStart[0], state.marqueeCurrent[0]);
      const sy = Math.min(state.marqueeStart[1], state.marqueeCurrent[1]);
      const sw = Math.abs(state.marqueeCurrent[0] - state.marqueeStart[0]);
      const sh = Math.abs(state.marqueeCurrent[1] - state.marqueeStart[1]);
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.strokeStyle = SLYCE_CYAN;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.restore();
    }

    updateStatusBar(worldGeoms, overlaps);
  }

  function fitCanvasToRoll() {
    const rollSteps = state.rollWidthCm * STEPS_PER_CM;
    const availH = Math.max(120, container.clientHeight - PAN_Y_ORIGIN - 18);
    const availW = Math.max(240, container.clientWidth - PAN_X_ORIGIN - 24);
    let maxRightSteps = rollSteps * 1.3;
    for (const p of state.tablePieces) {
      const b = computePieceWorldGeometry(p).bbox;
      if (b.maxX > maxRightSteps) maxRightSteps = b.maxX;
    }
    const fitByH = availH / rollSteps;
    const fitByW = availW / (maxRightSteps + 12 * STEPS_PER_CM);
    state.zoom = Math.max(0.0028, Math.min(0.25, Math.min(fitByH, fitByW * 1.02)));
    state.panX = PAN_X_ORIGIN;
    state.panY = PAN_Y_ORIGIN;
    drawWorktable();
  }

  function setTool(tool) {
    state.activeTool = tool;
    el('btnToolSelect')?.classList.toggle('active', tool === 'select');
    el('btnToolPan')?.classList.toggle('active', tool === 'pan');
    container.style.cursor = tool === 'pan' ? 'grab' : 'default';
  }

  function stopCutSimulation() {
    const sc = simCopy();
    if (state.cutSim?.rafId) cancelAnimationFrame(state.cutSim.rafId);
    state.cutSim = null;
    const btnCut = el('btnCutNow');
    if (btnCut) btnCut.classList.remove('is-cutting');
    if (el('btnCutLabel')) el('btnCutLabel').textContent = sc.btnCutNow;
  }

  function runAutoNesting(pullOriginOnly = false, saveHistory = true) {
    stopCutSimulation();
    if (!state.tablePieces.length) return;
    if (saveHistory) pushUndoSnapshot();

    if (pullOriginOnly) {
      let curX = 200;
      for (const p of state.tablePieces) {
        const b = computePieceWorldGeometry({ ...p, xSteps: 0, ySteps: 0 }).bbox;
        p.xSteps = Math.round(curX);
        p.ySteps = 200;
        curX += b.widthSteps + 320;
      }
    } else {
      state.tablePieces = smartPlacementNestLocal(state.tablePieces, {
        rollWidthCm: state.rollWidthCm,
        sideMarginCm: state.sideMarginCm,
        spacingCm: 0.7,
        isPpf: state.selectedType === 'PPF',
      });
    }
    syncInspectorUI();
    drawWorktable();
  }

  function renderPiecesAside() {
    const sc = simCopy();
    piecesListEl.innerHTML = '';
    const grouped = new Map();
    for (const p of state.templates) {
      const cat = locCategory(p.rawCategory || p.category);
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(p);
    }

    let gIdx = 0;
    for (const [cat, items] of grouped.entries()) {
      const groupWrap = document.createElement('div');
      groupWrap.className = gIdx > 0 ? 'aside-cat-group has-border' : 'aside-cat-group';
      gIdx++;

      const isCollapsed = state.collapsedGroups.has(cat);
      const hdr = document.createElement('button');
      hdr.type = 'button';
      hdr.className = 'aside-cat-hdr';
      hdr.innerHTML = `
        <span class="cat-left">
          <svg class="cat-chev ${isCollapsed ? '' : 'is-open'}" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"></polyline></svg>
          <span>${cat} (${items.length})</span>
        </span>
        <span class="cat-count">${items.length} ${items.length === 1 ? sc.patternSingular : sc.patternPlural}</span>
      `;

      const listBox = document.createElement('div');
      listBox.className = `aside-cat-items ${isCollapsed ? 'is-collapsed' : ''}`;

      hdr.onclick = () => {
        if (state.collapsedGroups.has(cat)) state.collapsedGroups.delete(cat);
        else state.collapsedGroups.add(cat);
        renderPiecesAside();
      };

      for (const item of items) {
        const card = document.createElement('div');
        card.className = 'aside-piece-card';

        const left = document.createElement('div');
        left.className = 'aside-piece-left';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'aside-piece-thumb';
        if (thumbUrlCache.has(item.id)) {
          const thumbImg = document.createElement('img');
          thumbImg.src = thumbUrlCache.get(item.id);
          thumbImg.alt = '';
          thumbImg.width = 48;
          thumbImg.height = 42;
          thumbImg.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
          thumbWrap.appendChild(thumbImg);
        } else {
          const mini = document.createElement('canvas');
          mini.width = 96;
          mini.height = 84;
          drawMiniPieceSilhouette(mini, item);
          try {
            thumbUrlCache.set(item.id, mini.toDataURL('image/png'));
          } catch (_) {}
          thumbWrap.appendChild(mini);
        }

        const meta = document.createElement('div');
        meta.className = 'aside-piece-meta';
        meta.innerHTML = `<strong>${locPieceName(item)}</strong><span>${item.cmW} × ${item.cmH} cm</span>`;

        left.appendChild(thumbWrap);
        left.appendChild(meta);

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'aside-add-btn';
        addBtn.title = sc.tipAddPiece;
        addBtn.innerHTML = '+';

        const addThisPiece = () => {
          stopCutSimulation();
          pushUndoSnapshot();
          let nextX = 200;
          for (const tp of state.tablePieces) {
            const b = computePieceWorldGeometry(tp).bbox;
            if (b.maxX + 350 > nextX) nextX = Math.round(b.maxX + 350);
          }
          const instId = `inst_${instSeq++}`;
          state.tablePieces.push({
            ...item,
            name: locPieceName(item),
            instanceId: instId,
            xSteps: nextX,
            ySteps: 200,
            rotationDeg: 0,
            mirrorH: false,
            mirrorV: false,
            offsetCm: 0,
          });
          state.selectedInstanceId = instId;
          state.selectedInstanceIds = new Set([instId]);
          syncInspectorUI();
          drawWorktable();
        };

        addBtn.onclick = (e) => { e.stopPropagation(); addThisPiece(); };
        card.ondblclick = addThisPiece;
        card.appendChild(left);
        card.appendChild(addBtn);
        listBox.appendChild(card);
      }

      groupWrap.appendChild(hdr);
      groupWrap.appendChild(listBox);
      piecesListEl.appendChild(groupWrap);
    }

    const tMeta = translateDemoMeta(state.meta, getWebLang());
    if (el('piecesFooterSummary')) {
      el('piecesFooterSummary').innerHTML = `${sc.totalForPrefix} ${tMeta.model} ${tMeta.year}: <strong>${state.templates.length} ${sc.piecesNoun}</strong>`;
    }
  }

  function syncVehicleHeaderText() {
    const tMeta = translateDemoMeta(state.meta, getWebLang());
    if (el('simYearText')) el('simYearText').textContent = tMeta.year || '2026';
    if (el('simMakeText')) el('simMakeText').textContent = tMeta.make || 'Mazda';
    if (el('simModelText')) el('simModelText').textContent = tMeta.model || 'CX-30 4D SUV';
    if (el('simVersionText')) el('simVersionText').textContent = tMeta.version || 'Standard';
  }

  function syncToolbarTooltips() {
    const sc = simCopy();
    if (el('btnToolSelect')) el('btnToolSelect').title = sc.tipSelect;
    if (el('btnToolPan')) el('btnToolPan').title = sc.tipPan;
    if (el('btnUndo')) el('btnUndo').title = sc.tipUndo;
    if (el('btnRedo')) el('btnRedo').title = sc.tipRedo;
    if (el('btnPullOrigin')) el('btnPullOrigin').title = sc.tipOrigin;
    if (el('btnMirrorH')) el('btnMirrorH').title = sc.tipMirrorH;
    if (el('btnMirrorV')) el('btnMirrorV').title = sc.tipMirrorV;
    if (el('btnUngroupPiece')) el('btnUngroupPiece').title = sc.tipUngroup;
    if (el('btnDuplicate')) el('btnDuplicate').title = sc.tipDuplicate;
    if (el('btnDeletePiece')) el('btnDeletePiece').title = sc.tipDelete;
    if (el('btnClearTable')) el('btnClearTable').title = sc.tipClear;
  }

  function loadModule(mod, forceReload = false) {
    const normalized = mod === 'PPF' ? 'PPF' : 'TINT';
    if (!forceReload && state.selectedType === normalized && state.templates.length > 0) return;
    stopCutSimulation();
    state.selectedType = normalized;
    el('nav-item-ppf')?.classList.toggle('is-active', normalized === 'PPF');
    el('nav-item-tint')?.classList.toggle('is-active', normalized === 'TINT');

    const data = getWorkbenchModuleData(normalized, STEPS_PER_CM);
    state.meta = data;
    state.collapsedGroups.clear();
    syncVehicleHeaderText();

    state.templates = data.pieces.map((p) => ({
      ...p,
      rawCategory: p.category,
    }));
    state.rollWidthCm = normalized === 'PPF' ? 152.4 : 101.6;
    document.querySelectorAll('[data-roll-cm]').forEach((btn) => {
      btn.classList.toggle('is-active', Math.abs(parseFloat(btn.dataset.rollCm) - state.rollWidthCm) < 1);
    });

    const layoutKey = `${normalized}|${state.rollWidthCm}`;
    let initialPieces;
    if (moduleLayoutCache.has(layoutKey)) {
      initialPieces = moduleLayoutCache.get(layoutKey).map((p) => ({
        ...p,
        instanceId: `inst_${instSeq++}`,
      }));
    } else {
      const seeded = state.templates
        .filter((p) => p.inKit)
        .map((p) => ({
          ...p,
          instanceId: `inst_${instSeq++}`,
          xSteps: 200,
          ySteps: 200,
          rotationDeg: 0,
          mirrorH: false,
          mirrorV: false,
          offsetCm: 0,
        }));
      initialPieces = smartPlacementNestLocal(seeded, {
        rollWidthCm: state.rollWidthCm,
        sideMarginCm: state.sideMarginCm,
        spacingCm: 0.7,
        isPpf: normalized === 'PPF',
      });
      moduleLayoutCache.set(layoutKey, initialPieces.map((p) => ({ ...p })));
    }

    state.tablePieces = initialPieces;
    undoStack = [];
    redoStack = [];
    updateUndoRedoButtons();
    state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
    state.selectedInstanceIds = new Set(state.selectedInstanceId ? [state.selectedInstanceId] : []);

    syncToolbarTooltips();
    syncInspectorUI();
    fitCanvasToRoll();
    renderPiecesAside();
  }

  // Canvas Mouse & Wheel Interactions (identical to studio_corte & SuperCut_Web)
  canvas.addEventListener('mousedown', (ev) => {
    stopCutSimulation();
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const rollSteps = state.rollWidthCm * STEPS_PER_CM;
    const rollHeightPx = rollSteps * state.zoom;
    const wx = (mx - state.panX) / state.zoom;
    const wy = (state.panY + rollHeightPx - my) / state.zoom;

    if (ev.button === 1 || ev.button === 2 || ev.altKey || state.isSpacePressed || state.activeTool === 'pan') {
      state.isPanning = true;
      state.dragStartMouse = [mx, my];
      state.dragStartOrigin = [state.panX, state.panY];
      container.style.cursor = 'grabbing';
      return;
    }

    const edgeTolSq = Math.pow(8 / state.zoom, 2);
    let hit = null;
    for (let i = state.tablePieces.length - 1; i >= 0; i--) {
      const p = state.tablePieces[i];
      const g = computePieceWorldGeometry(p);
      const b = g.bbox;
      if (wx < b.minX - 8 / state.zoom || wx > b.maxX + 8 / state.zoom || wy < b.minY - 8 / state.zoom || wy > b.maxY + 8 / state.zoom) continue;
      let polyHit = false;
      for (const ring of g.contours) {
        if (pointInPolygonLocal([wx, wy], ring)) { polyHit = true; break; }
        for (let k = 0; k < ring.length; k++) {
          if (pointToSegDistSqLocal([wx, wy], ring[k], ring[(k + 1) % ring.length]) <= edgeTolSq) { polyHit = true; break; }
        }
        if (polyHit) break;
      }
      if (polyHit) { hit = p; break; }
    }

    if (hit) {
      if (ev.shiftKey || ev.ctrlKey) {
        if (state.selectedInstanceIds.has(hit.instanceId)) state.selectedInstanceIds.delete(hit.instanceId);
        else state.selectedInstanceIds.add(hit.instanceId);
      } else if (!state.selectedInstanceIds.has(hit.instanceId)) {
        state.selectedInstanceIds = new Set([hit.instanceId]);
      }
      state.selectedInstanceId = hit.instanceId;
      state.isDraggingPiece = true;
      state.isMarqueeSelecting = false;
      state.dragPreSnapshot = structuredClone(state.tablePieces);
      state.dragStartMouse = [wx, wy];
      state.dragPieceOrigins.clear();
      for (const instId of state.selectedInstanceIds) {
        const p = state.tablePieces.find((x) => x.instanceId === instId);
        if (p) state.dragPieceOrigins.set(instId, [p.xSteps, p.ySteps]);
      }
      syncInspectorUI();
    } else {
      if (!ev.shiftKey && !ev.ctrlKey) {
        state.selectedInstanceIds.clear();
        state.selectedInstanceId = null;
      }
      state.isPanning = false;
      state.isDraggingPiece = false;
      state.isMarqueeSelecting = true;
      state.marqueeStart = [mx, my];
      state.marqueeCurrent = [mx, my];
      syncInspectorUI();
    }
    drawWorktable();
  });

  window.addEventListener('mousemove', (ev) => {
    if (!state.isPanning && !state.isDraggingPiece && !state.isMarqueeSelecting) return;
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const rollSteps = state.rollWidthCm * STEPS_PER_CM;
    const rollHeightPx = rollSteps * state.zoom;

    if (state.isPanning) {
      state.panX = Math.min(PAN_X_ORIGIN, state.dragStartOrigin[0] + (mx - state.dragStartMouse[0]));
      const maxAvailH = container.clientHeight - PAN_Y_ORIGIN - 14;
      state.panY = rollHeightPx <= maxAvailH
        ? PAN_Y_ORIGIN
        : Math.max(container.clientHeight - rollHeightPx - 16, Math.min(PAN_Y_ORIGIN, state.dragStartOrigin[1] + (my - state.dragStartMouse[1])));
      drawWorktable();
    } else if (state.isMarqueeSelecting) {
      state.marqueeCurrent = [mx, my];
      const ox = state.panX, rollBottomY = state.panY + rollHeightPx;
      const wx1 = (state.marqueeStart[0] - ox) / state.zoom, wy1 = (rollBottomY - state.marqueeStart[1]) / state.zoom;
      const wx2 = (mx - ox) / state.zoom, wy2 = (rollBottomY - my) / state.zoom;
      const mMinX = Math.min(wx1, wx2), mMaxX = Math.max(wx1, wx2);
      const mMinY = Math.min(wy1, wy2), mMaxY = Math.max(wy1, wy2);
      const picked = new Set();
      for (const p of state.tablePieces) {
        const b = computePieceWorldGeometry(p).bbox;
        if (!(b.maxX < mMinX || b.minX > mMaxX || b.maxY < mMinY || b.minY > mMaxY)) picked.add(p.instanceId);
      }
      state.selectedInstanceIds = picked;
      state.selectedInstanceId = Array.from(picked)[0] || null;
      syncInspectorUI();
      drawWorktable();
    } else if (state.isDraggingPiece) {
      const cwx = (mx - state.panX) / state.zoom;
      const cwy = (state.panY + rollHeightPx - my) / state.zoom;
      const dx = cwx - state.dragStartMouse[0], dy = cwy - state.dragStartMouse[1];
      for (const [instId, origin] of state.dragPieceOrigins.entries()) {
        const p = state.tablePieces.find((x) => x.instanceId === instId);
        if (p) {
          p.xSteps = Math.max(0, Math.round(origin[0] + dx));
          p.ySteps = Math.max(0, Math.round(origin[1] + dy));
        }
      }
      drawWorktable();
    }
  });

  window.addEventListener('mouseup', () => {
    if (state.isDraggingPiece && state.dragPreSnapshot) {
      const moved = state.tablePieces.some((p, i) => {
        const o = state.dragPreSnapshot[i];
        return !o || o.xSteps !== p.xSteps || o.ySteps !== p.ySteps;
      });
      if (moved) pushUndoSnapshot(state.dragPreSnapshot);
      state.dragPreSnapshot = null;
    }
    const needDraw = state.isDraggingPiece || state.isMarqueeSelecting;
    state.isPanning = false;
    state.isDraggingPiece = false;
    state.isMarqueeSelecting = false;
    container.style.cursor = state.activeTool === 'pan' ? 'grab' : 'default';
    if (needDraw) drawWorktable();
  });

  canvas.addEventListener('dblclick', () => {
    const pieces = getSelectedPieces();
    if (!pieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    for (const p of pieces) p.rotationDeg = ((Number(p.rotationDeg) || 0) + 90) % 360;
    syncInspectorUI();
    drawWorktable();
  });

  // Left module rail + toolbar bindings
  el('nav-item-ppf')?.addEventListener('click', () => {
    loadModule('PPF');
    options.onModuleChange?.('PPF');
  });
  el('nav-item-tint')?.addEventListener('click', () => {
    loadModule('TINT');
    options.onModuleChange?.('TINT');
  });
  el('btnAutoNest')?.addEventListener('click', () => runAutoNesting(false, true));
  el('btnPullOrigin')?.addEventListener('click', () => runAutoNesting(true, true));
  el('btnToolSelect')?.addEventListener('click', () => setTool('select'));
  el('btnToolPan')?.addEventListener('click', () => setTool('pan'));
  el('btnFitView')?.addEventListener('click', fitCanvasToRoll);

  el('btnUndo')?.addEventListener('click', () => {
    stopCutSimulation();
    if (!undoStack.length) return;
    redoStack.push({ tablePieces: structuredClone(state.tablePieces), selectedInstanceIds: Array.from(state.selectedInstanceIds), selectedInstanceId: state.selectedInstanceId });
    const prev = undoStack.pop();
    state.tablePieces = structuredClone(prev.tablePieces);
    state.selectedInstanceIds = new Set(prev.selectedInstanceIds);
    state.selectedInstanceId = prev.selectedInstanceId;
    updateUndoRedoButtons();
    syncInspectorUI();
    drawWorktable();
  });

  el('btnRedo')?.addEventListener('click', () => {
    stopCutSimulation();
    if (!redoStack.length) return;
    undoStack.push({ tablePieces: structuredClone(state.tablePieces), selectedInstanceIds: Array.from(state.selectedInstanceIds), selectedInstanceId: state.selectedInstanceId });
    const next = redoStack.pop();
    state.tablePieces = structuredClone(next.tablePieces);
    state.selectedInstanceIds = new Set(next.selectedInstanceIds);
    state.selectedInstanceId = next.selectedInstanceId;
    updateUndoRedoButtons();
    syncInspectorUI();
    drawWorktable();
  });

  const rotateSelected = (delta) => {
    const pieces = getSelectedPieces();
    if (!pieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    for (const p of pieces) p.rotationDeg = ((Number(p.rotationDeg) || 0) + delta + 360) % 360;
    syncInspectorUI();
    drawWorktable();
  };
  el('btnRotLeft')?.addEventListener('click', () => rotateSelected(-90));
  el('btnRotRight')?.addEventListener('click', () => rotateSelected(90));
  el('btnRot180')?.addEventListener('click', () => rotateSelected(180));

  el('btnMirrorH')?.addEventListener('click', () => {
    const pieces = getSelectedPieces();
    if (!pieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    for (const p of pieces) p.mirrorH = !p.mirrorH;
    drawWorktable();
  });
  el('btnMirrorV')?.addEventListener('click', () => {
    const pieces = getSelectedPieces();
    if (!pieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    for (const p of pieces) p.mirrorV = !p.mirrorV;
    drawWorktable();
  });

  el('btnUngroupPiece')?.addEventListener('click', () => {
    stopCutSimulation();
    const sel = getSelectedPiece();
    if (sel && (sel.contours?.length || 0) > 1) {
      pushUndoSnapshot();
      const idx = state.tablePieces.findIndex((x) => x.instanceId === sel.instanceId);
      const parts = splitMultiContourPieceLocal(sel);
      state.tablePieces.splice(idx, 1, ...parts);
      state.selectedInstanceId = parts[0]?.instanceId || null;
      state.selectedInstanceIds = new Set(state.selectedInstanceId ? [state.selectedInstanceId] : []);
      syncInspectorUI();
      drawWorktable();
    } else if (state.tablePieces.some((p) => (p.contours?.length || 0) > 1)) {
      pushUndoSnapshot();
      state.tablePieces = state.tablePieces.flatMap((p) => (p.contours?.length || 0) > 1 ? splitMultiContourPieceLocal(p) : [p]);
      syncInspectorUI();
      drawWorktable();
    }
  });

  el('btnDuplicate')?.addEventListener('click', () => {
    const pieces = getSelectedPieces();
    if (!pieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    const newIds = new Set();
    for (const p of pieces) {
      const copy = structuredClone(p);
      copy.instanceId = `inst_${instSeq++}`;
      copy.xSteps += Math.round(2.5 * STEPS_PER_CM);
      copy.ySteps += Math.round(2.5 * STEPS_PER_CM);
      state.tablePieces.push(copy);
      newIds.add(copy.instanceId);
    }
    state.selectedInstanceIds = newIds;
    state.selectedInstanceId = Array.from(newIds)[0] || null;
    syncInspectorUI();
    drawWorktable();
  });

  el('btnDeletePiece')?.addEventListener('click', () => {
    const pieces = getSelectedPieces();
    if (!pieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    const kill = new Set(pieces.map((p) => p.instanceId));
    state.tablePieces = state.tablePieces.filter((p) => !kill.has(p.instanceId));
    state.selectedInstanceIds.clear();
    state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
    if (state.selectedInstanceId) state.selectedInstanceIds.add(state.selectedInstanceId);
    syncInspectorUI();
    drawWorktable();
  });

  el('btnClearTable')?.addEventListener('click', () => {
    stopCutSimulation();
    if (!state.tablePieces.length) return;
    pushUndoSnapshot();
    state.tablePieces = [];
    state.selectedInstanceIds.clear();
    state.selectedInstanceId = null;
    syncInspectorUI();
    drawWorktable();
  });

  el('btnAddStandardKit')?.addEventListener('click', () => {
    stopCutSimulation();
    pushUndoSnapshot();
    state.tablePieces = state.templates
      .filter((p) => p.inKit)
      .map((p) => ({
        ...p,
        contours: structuredClone(p.contours),
        cutouts: structuredClone(p.cutouts),
        instanceId: `inst_${instSeq++}`,
        xSteps: 200,
        ySteps: 200,
        rotationDeg: 0,
        mirrorH: false,
        mirrorV: false,
        offsetCm: 0,
      }));
    state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
    state.selectedInstanceIds = new Set(state.selectedInstanceId ? [state.selectedInstanceId] : []);
    runAutoNesting(false, false);
  });

  el('btnCamPreview')?.addEventListener('click', () => {
    state.showCamPreview = !state.showCamPreview;
    el('btnCamPreview')?.classList.toggle('is-active', state.showCamPreview);
    drawWorktable();
  });

  el('inspAngle')?.addEventListener('change', () => {
    const val = parseFloat(el('inspAngle').value);
    const p = getSelectedPiece();
    if (!p || !Number.isFinite(val)) return;
    stopCutSimulation();
    pushUndoSnapshot();
    p.rotationDeg = ((val % 360) + 360) % 360;
    syncInspectorUI();
    drawWorktable();
  });

  el('inspMarginCm')?.addEventListener('change', () => {
    const val = parseFloat(el('inspMarginCm').value);
    const p = getSelectedPiece();
    if (!p || !Number.isFinite(val)) return;
    stopCutSimulation();
    pushUndoSnapshot();
    p.offsetCm = Math.max(-2, Math.min(6, val));
    drawWorktable();
  });

  document.querySelectorAll('[data-roll-cm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopCutSimulation();
      document.querySelectorAll('[data-roll-cm]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.rollWidthCm = parseFloat(btn.dataset.rollCm) || 101.6;
      runAutoNesting(false, true);
      fitCanvasToRoll();
    });
  });

  // SEND TO CUT -> G0 + G1 Animated Cutter Head along exact Blade Path
  el('btnCutNow')?.addEventListener('click', () => {
    const sc = simCopy();
    if (state.cutSim) {
      stopCutSimulation();
      drawWorktable();
      return;
    }
    if (!state.tablePieces.length) return;
    state.showCamPreview = true;
    el('btnCamPreview')?.classList.add('is-active');

    const worldGeoms = state.tablePieces.map((p) => computePieceWorldGeometry(p));
    const ordered = buildCamPreviewPaths(worldGeoms);
    if (!ordered.length) return;

    const ops = [];
    let cursor = [0, 0];
    let contourNum = 0;
    const totalContours = ordered.length;

    for (const item of ordered) {
      const closedPts = [...item.points, item.points[0]];
      contourNum += 1;
      ops.push({
        kind: 'G0',
        points: [cursor, closedPts[0]],
        label: item.label,
        num: contourNum,
        total: totalContours,
      });
      ops.push({
        kind: 'G1',
        points: closedPts,
        label: item.label,
        num: contourNum,
        total: totalContours,
      });
      cursor = closedPts[0];
    }
    ops.push({
      kind: 'G0',
      points: [cursor, [0, 0]],
      label: sc.originReturn,
      num: totalContours,
      total: totalContours,
    });

    const btnCut = el('btnCutNow');
    btnCut?.classList.add('is-cutting');
    if (el('btnCutLabel')) el('btnCutLabel').textContent = sc.btnCutStop;

    state.cutSim = {
      ops,
      opIdx: 0,
      ptIdx: 0,
      segFrac: 0,
      headWorld: [0, 0],
      activeMsg: `${sc.simStarting} ${ordered[0].label}`,
      rafId: 0,
    };

    let lastT = performance.now();
    const stepCut = (now) => {
      if (!state.cutSim) return;
      const curSc = simCopy();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;

      const sim = state.cutSim;
      if (sim.opIdx >= sim.ops.length) {
        sim.headWorld = null;
        sim.activeMsg = curSc.simDone.replace('{n}', totalContours);
        drawWorktable();
        state.cutSim = null;
        if (el('btnCutLabel')) el('btnCutLabel').textContent = curSc.btnCutNow;
        btnCut?.classList.remove('is-cutting');
        return;
      }

      const curOp = sim.ops[sim.opIdx];
      let budget = dt * (curOp.kind === 'G0' ? 56000 : 25000);

      while (budget > 0 && sim.opIdx < sim.ops.length) {
        const op = sim.ops[sim.opIdx];
        const a = op.points[sim.ptIdx];
        const b = op.points[sim.ptIdx + 1];
        if (!a || !b) {
          sim.opIdx++;
          sim.ptIdx = 0;
          sim.segFrac = 0;
          continue;
        }
        const segLen = Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
        const remain = segLen * (1 - sim.segFrac);
        if (budget >= remain) {
          budget -= remain;
          sim.ptIdx++;
          sim.segFrac = 0;
          sim.headWorld = b;
        } else {
          sim.segFrac += budget / segLen;
          sim.headWorld = [a[0] + (b[0] - a[0]) * sim.segFrac, a[1] + (b[1] - a[1]) * sim.segFrac];
          budget = 0;
        }
      }

      if (sim.opIdx < sim.ops.length) {
        const op = sim.ops[sim.opIdx];
        if (op.kind === 'G0') {
          sim.activeMsg = op.label === curSc.originReturn
            ? curSc.simOrigin
            : curSc.simMoving.replace('{num}', op.num).replace('{label}', op.label);
        } else {
          const pct = Math.min(99, Math.round((sim.ptIdx / Math.max(1, op.points.length)) * 100));
          sim.activeMsg = curSc.simCutting.replace('{num}', op.num).replace('{total}', op.total).replace('{label}', op.label).replace('{pct}', pct);
        }
        drawWorktable();
        sim.rafId = requestAnimationFrame(stepCut);
      } else {
        sim.headWorld = null;
        sim.activeMsg = curSc.simDone.replace('{n}', totalContours);
        drawWorktable();
        state.cutSim = null;
        if (el('btnCutLabel')) el('btnCutLabel').textContent = curSc.btnCutNow;
        btnCut?.classList.remove('is-cutting');
      }
    };

    state.cutSim.rafId = requestAnimationFrame(stepCut);
  });

  window.addEventListener('resize', fitCanvasToRoll);
  window.addEventListener('keydown', (ev) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !ev.shiftKey && undoStack.length) {
      ev.preventDefault(); el('btnUndo')?.click();
    } else if ((ev.ctrlKey || ev.metaKey) && (ev.key.toLowerCase() === 'y' || (ev.key.toLowerCase() === 'z' && ev.shiftKey)) && redoStack.length) {
      ev.preventDefault(); el('btnRedo')?.click();
    } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && state.selectedInstanceIds.size > 0) {
      const r = container.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) {
        ev.preventDefault();
        el('btnDeletePiece')?.click();
      }
    }
  });

  loadModule('TINT', true);

  return {
    setModule(mod) {
      loadModule(mod, false);
    },
    refreshLanguage() {
      const sc = simCopy();
      syncVehicleHeaderText();
      syncToolbarTooltips();
      syncInspectorUI();
      renderPiecesAside();
      if (el('btnCutLabel')) {
        el('btnCutLabel').textContent = state.cutSim ? sc.btnCutStop : sc.btnCutNow;
      }
      drawWorktable();
    },
    destroy() {
      stopCutSimulation();
    },
  };
}
