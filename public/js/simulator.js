import { getWorkbenchModuleData } from '../data/demo_geom.js';
import {
  getWebLang,
  getWebCopy,
  translateDemoPieceName,
  translateDemoCategory,
  translateDemoMeta,
} from './i18n-web.js';

const STEPS_PER_CM = 400;
const EDGE_MARGIN_CM = 1.0;
const DEFAULT_GAP_CM = 1.6;
const SLYCE_CYAN = '#38BDF8';
const SLYCE_CYAN_BRIGHT = '#7dd3fc';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pointInPoly(pt, poly) {
  let inside = false;
  const x = pt[0];
  const y = pt[1];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

function polygonsOverlap(polyA, polyB) {
  if (!polyA?.length || !polyB?.length) return false;
  let ax0 = Infinity, ay0 = Infinity, ax1 = -Infinity, ay1 = -Infinity;
  for (const [x, y] of polyA) {
    if (x < ax0) ax0 = x;
    if (y < ay0) ay0 = y;
    if (x > ax1) ax1 = x;
    if (y > ay1) ay1 = y;
  }
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const [x, y] of polyB) {
    if (x < bx0) bx0 = x;
    if (y < by0) by0 = y;
    if (x > bx1) bx1 = x;
    if (y > by1) by1 = y;
  }
  if (ax1 <= bx0 || bx1 <= ax0 || ay1 <= by0 || by1 <= ay0) return false;

  const stepA = Math.max(1, Math.floor(polyA.length / 18));
  const stepB = Math.max(1, Math.floor(polyB.length / 18));
  for (let i = 0; i < polyA.length; i += stepA) {
    if (pointInPoly(polyA[i], polyB)) return true;
  }
  for (let i = 0; i < polyB.length; i += stepB) {
    if (pointInPoly(polyB[i], polyA)) return true;
  }
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % polyA.length];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % polyB.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

function ringAreaSteps2(pts) {
  if (!pts || pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    sum += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  }
  return Math.abs(sum) * 0.5;
}

export function initCutSimulator(container, _options = {}) {
  if (!container) return null;

  const el = (id) => document.getElementById(id);
  const canvas = el('workbenchCanvas');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');

  let instSeq = 1;
  const undoStack = [];
  const redoStack = [];

  const state = {
    module: 'TINT',
    meta: null,
    templates: [],
    tablePieces: [],
    rollWidthCm: 101.6,
    zoom: 1,
    panX: 30,
    panY: 30,
    selectedInstanceId: null,
    selectedInstanceIds: new Set(),
    hoveredInstanceId: null,
    showCamPreview: false,
    cutSim: null,
    camPathsCache: [],
    overlappingIds: new Set(),
    outOfBoundsIds: new Set(),
  };

  const dragState = {
    mode: null, // 'move' | 'pan' | 'marquee'
    startClientX: 0,
    startClientY: 0,
    lastClientX: 0,
    lastClientY: 0,
    startPanX: 0,
    startPanY: 0,
    snapshotTaken: false,
    marqueeWorldStart: null,
    marqueeWorldEnd: null,
  };

  function localizedPieceName(p) {
    return translateDemoPieceName(p, getWebLang());
  }

  function clonePieceFromTemplate(tpl, overrides = {}) {
    return {
      ...structuredClone(tpl),
      instanceId: `inst_${instSeq++}`,
      name: localizedPieceName(tpl),
      xSteps: Math.round(EDGE_MARGIN_CM * STEPS_PER_CM),
      ySteps: Math.round(EDGE_MARGIN_CM * STEPS_PER_CM),
      rotationDeg: 0,
      mirrorH: false,
      mirrorV: false,
      offsetCm: 0,
      ...overrides,
    };
  }

  function pushUndoSnapshot() {
    undoStack.push({
      module: state.module,
      rollWidthCm: state.rollWidthCm,
      pieces: structuredClone(state.tablePieces),
      selectedInstanceId: state.selectedInstanceId,
      selectedInstanceIds: [...state.selectedInstanceIds],
    });
    if (undoStack.length > 35) undoStack.shift();
    redoStack.length = 0;
    syncHistoryButtons();
  }

  function syncHistoryButtons() {
    if (el('btnUndo')) el('btnUndo').disabled = undoStack.length === 0;
    if (el('btnRedo')) el('btnRedo').disabled = redoStack.length === 0;
  }

  function computePieceWorldGeometry(piece) {
    const rad = ((piece.rotationDeg || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const halfW = piece.widthSteps * 0.5;
    const halfH = piece.heightSteps * 0.5;
    const scaleBoost = piece.offsetCm
      ? 1 + (piece.offsetCm * STEPS_PER_CM * 2) / Math.max(100, Math.min(piece.widthSteps, piece.heightSteps))
      : 1;

    const xformPt = ([lx, ly]) => {
      let dx = lx - halfW;
      let dy = ly - halfH;
      if (piece.mirrorH) dx = -dx;
      if (piece.mirrorV) dy = -dy;
      dx *= scaleBoost;
      dy *= scaleBoost;
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      return [rx, ry];
    };

    const rawContours = (piece.contours || []).map((c) => c.map(xformPt));
    const rawCutouts = (piece.cutouts || []).map((hole) => ({
      ...hole,
      points: (hole.points || []).map(xformPt),
    }));

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of rawContours) {
      for (const [x, y] of c) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (!Number.isFinite(minX)) {
      minX = 0; minY = 0; maxX = 100; maxY = 100;
    }

    const shiftX = (piece.xSteps || 0) - minX;
    const shiftY = (piece.ySteps || 0) - minY;
    const contours = rawContours.map((c) => c.map(([x, y]) => [x + shiftX, y + shiftY]));
    const cutouts = rawCutouts.map((h) => ({
      ...h,
      points: h.points.map(([x, y]) => [x + shiftX, y + shiftY]),
    }));

    const worldW = maxX - minX;
    const worldH = maxY - minY;

    return {
      instanceId: piece.instanceId,
      piece,
      contours,
      cutouts,
      minX: piece.xSteps,
      minY: piece.ySteps,
      maxX: piece.xSteps + worldW,
      maxY: piece.ySteps + worldH,
      widthSteps: worldW,
      heightSteps: worldH,
      cmW: worldW / STEPS_PER_CM,
      cmH: worldH / STEPS_PER_CM,
    };
  }

  function buildCamPreviewPaths(worldGeoms) {
    const copy = getWebCopy();
    const candidates = [];
    for (const g of worldGeoms) {
      const pieceName = localizedPieceName(g.piece);
      (g.cutouts || []).forEach((h, hIdx) => {
        if (h.enabled !== false && h.points?.length >= 3) {
          candidates.push({
            points: h.points,
            label: `${pieceName} · ${copy.simulator.cutoutWord} #${hIdx + 1}`,
            isHole: true,
          });
        }
      });
      (g.contours || []).forEach((c, cIdx) => {
        if (c.length >= 3) {
          candidates.push({
            points: c,
            label: g.contours.length > 1 ? `${pieceName} (#${cIdx + 1})` : pieceName,
            isHole: false,
          });
        }
      });
    }

    const inner = candidates.filter((c) => c.isHole);
    const outer = candidates.filter((c) => !c.isHole);
    const ordered = [];
    let cursor = [0, 0];

    const greedySort = (list) => {
      const pool = [...list];
      while (pool.length) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < pool.length; i++) {
          const p0 = pool[i].points[0];
          const d = Math.hypot(p0[0] - cursor[0], p0[1] - cursor[1]);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        const chosen = pool.splice(bestIdx, 1)[0];
        ordered.push(chosen);
        cursor = chosen.points[0];
      }
    };

    greedySort(inner);
    greedySort(outer);
    return ordered;
  }

  function evaluateTableHealth(worldGeoms) {
    state.overlappingIds.clear();
    state.outOfBoundsIds.clear();
    const rollSteps = state.rollWidthCm * STEPS_PER_CM;

    for (let i = 0; i < worldGeoms.length; i++) {
      const a = worldGeoms[i];
      if (a.minY < EDGE_MARGIN_CM * STEPS_PER_CM - 20 || a.maxY > rollSteps - EDGE_MARGIN_CM * STEPS_PER_CM + 20 || a.minX < 0) {
        state.outOfBoundsIds.add(a.instanceId);
      }
      for (let j = i + 1; j < worldGeoms.length; j++) {
        const b = worldGeoms[j];
        if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY) continue;
        let hit = false;
        for (const pa of a.contours) {
          for (const pb of b.contours) {
            if (polygonsOverlap(pa, pb)) {
              hit = true;
              break;
            }
          }
          if (hit) break;
        }
        if (hit) {
          state.overlappingIds.add(a.instanceId);
          state.overlappingIds.add(b.instanceId);
        }
      }
    }
  }

  function runAutoNesting(recordUndo = true, preserveSelection = true) {
    if (recordUndo && state.tablePieces.length) pushUndoSnapshot();
    const usableMinY = EDGE_MARGIN_CM * STEPS_PER_CM;
    const usableMaxY = (state.rollWidthCm - EDGE_MARGIN_CM) * STEPS_PER_CM;
    const usableSpanY = Math.max(4000, usableMaxY - usableMinY);
    const gapSteps = DEFAULT_GAP_CM * STEPS_PER_CM;

    const measured = state.tablePieces.map((p) => {
      const g0 = computePieceWorldGeometry(p);
      return { p, w: g0.widthSteps, h: g0.heightSteps };
    });

    // Fit tall pieces first; rotate +90 if width/height fits roll height better
    for (const m of measured) {
      if (m.h > usableSpanY && m.w <= usableSpanY) {
        m.p.rotationDeg = ((m.p.rotationDeg || 0) + 90) % 360;
        const g1 = computePieceWorldGeometry(m.p);
        m.w = g1.widthSteps;
        m.h = g1.heightSteps;
      }
    }
    measured.sort((a, b) => b.h - a.h || b.w - a.w);

    let cursorX = usableMinY;
    let cursorY = usableMinY;
    let colWidth = 0;

    for (const item of measured) {
      if (cursorY + item.h > usableMaxY && cursorY > usableMinY) {
        cursorX += colWidth + gapSteps;
        cursorY = usableMinY;
        colWidth = 0;
      }
      item.p.xSteps = Math.round(cursorX);
      item.p.ySteps = Math.round(cursorY);
      cursorY += item.h + gapSteps;
      colWidth = Math.max(colWidth, item.w);
    }

    if (!preserveSelection) {
      state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
      state.selectedInstanceIds = new Set(state.selectedInstanceId ? [state.selectedInstanceId] : []);
    }
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  }

  function fitCanvasToRoll(worldGeomsOpt = null) {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(320, rect.width || canvas.clientWidth || 720);
    const ch = Math.max(320, rect.height || canvas.clientHeight || 520);

    const worldGeoms = worldGeomsOpt || state.tablePieces.map((p) => computePieceWorldGeometry(p));
    let maxX = state.rollWidthCm * 1.45 * STEPS_PER_CM;
    for (const g of worldGeoms) maxX = Math.max(maxX, g.maxX + 4000);
    const totalY = state.rollWidthCm * STEPS_PER_CM;

    const padX = 48;
    const padTop = 36;
    const padBottom = 78;
    const scaleX = (cw - padX * 2) / maxX;
    const scaleY = (ch - padTop - padBottom) / totalY;
    const zoomPxPerStep = Math.max(0.002, Math.min(scaleX, scaleY));

    state.zoom = zoomPxPerStep;
    state.panX = Math.round((cw - maxX * zoomPxPerStep) * 0.5);
    state.panY = Math.round(padTop);
    drawWorktable();
  }

  function worldToScreen(wx, wy) {
    return [state.panX + wx * state.zoom, state.panY + wy * state.zoom];
  }

  function screenToWorld(sx, sy) {
    return [(sx - state.panX) / state.zoom, (sy - state.panY) / state.zoom];
  }

  function getSelectedPiece() {
    if (!state.selectedInstanceId) return null;
    return state.tablePieces.find((p) => p.instanceId === state.selectedInstanceId) || null;
  }

  function updateStats(worldGeoms) {
    const copy = getWebCopy();
    let maxUsedX = 0;
    let totalPieceAreaCm2 = 0;
    for (const g of worldGeoms) {
      if (g.maxX > maxUsedX) maxUsedX = g.maxX;
      let areaS2 = 0;
      for (const c of g.contours) areaS2 += ringAreaSteps2(c);
      for (const h of g.cutouts) {
        if (h.enabled !== false) areaS2 -= ringAreaSteps2(h.points);
      }
      totalPieceAreaCm2 += Math.max(0, areaS2) / (STEPS_PER_CM * STEPS_PER_CM);
    }

    const usedLenCm = maxUsedX / STEPS_PER_CM;
    const rollAreaCm2 = usedLenCm * state.rollWidthCm;
    const effPct = rollAreaCm2 > 1 ? clamp((totalPieceAreaCm2 / rollAreaCm2) * 100, 0, 99.4) : 0;

    if (el('simStatPieces')) el('simStatPieces').textContent = String(worldGeoms.length);
    if (el('simStatLength')) el('simStatLength').textContent = `${usedLenCm.toFixed(1)} cm`;
    if (el('simStatEff')) el('simStatEff').textContent = `${effPct.toFixed(1)}%`;
    if (el('simStatArea')) el('simStatArea').textContent = `${(totalPieceAreaCm2 / 10000).toFixed(2)} m²`;

    const statusMsgEl = el('simStatusMsg');
    if (statusMsgEl) {
      if (state.cutSim?.activeMsg) {
        statusMsgEl.textContent = state.cutSim.activeMsg;
      } else if (state.overlappingIds.size > 0) {
        statusMsgEl.textContent = `${copy.simulator.warnOverlap} (${state.overlappingIds.size})`;
      } else if (state.outOfBoundsIds.size > 0) {
        statusMsgEl.textContent = `${copy.simulator.warnMargin} (${state.outOfBoundsIds.size})`;
      } else {
        statusMsgEl.textContent = copy.simulator.readyStatus;
      }
    }
  }

  function syncInspectorUI() {
    const copy = getWebCopy();
    const p = getSelectedPiece();
    const emptyEl = el('simInspectorEmpty');
    const fieldsEl = el('simInspectorFields');
    const cutoutsEl = el('simCutoutsStrip');

    if (!p) {
      emptyEl?.classList.remove('hidden');
      if (emptyEl) emptyEl.textContent = copy.simulator.selectedPieceEmpty;
      fieldsEl?.classList.add('hidden');
      if (cutoutsEl) cutoutsEl.innerHTML = '';
      return;
    }

    emptyEl?.classList.add('hidden');
    fieldsEl?.classList.remove('hidden');

    if (el('inspPieceName')) el('inspPieceName').textContent = localizedPieceName(p);
    if (el('inspAngle')) el('inspAngle').value = String(Math.round(p.rotationDeg || 0));
    if (el('inspMarginCm')) el('inspMarginCm').value = String((p.offsetCm || 0).toFixed(1));

    if (cutoutsEl) {
      const holes = p.cutouts || [];
      if (!holes.length) {
        cutoutsEl.innerHTML = '';
      } else {
        cutoutsEl.innerHTML = holes
          .map((h, i) => `
            <button type="button" class="sim-cutout-chip ${h.enabled === false ? 'is-off' : ''}" data-cutout-idx="${i}">
              ${copy.simulator.cutoutWord} #${i + 1}
            </button>
          `)
          .join('');
        cutoutsEl.querySelectorAll('[data-cutout-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.cutoutIdx);
            if (!p.cutouts?.[idx]) return;
            pushUndoSnapshot();
            p.cutouts[idx].enabled = p.cutouts[idx].enabled === false;
            syncInspectorUI();
            drawWorktable();
          });
        });
      }
    }
  }

  function renderPiecesSidebar() {
    const copy = getWebCopy();
    const lang = getWebLang();
    const listEl = el('piecesList');
    if (!listEl) return;

    const groups = new Map();
    for (const tpl of state.templates) {
      const cat = translateDemoCategory(tpl.rawCategory || tpl.category, lang);
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat).push(tpl);
    }

    const onBedIds = new Set(state.tablePieces.map((p) => p.id));
    let html = '';

    for (const [catName, items] of groups.entries()) {
      html += `<div class="sim-cat-title">${catName}</div>`;
      for (const tpl of items) {
        const displayName = localizedPieceName(tpl);
        const onBed = onBedIds.has(tpl.id);
        const selected = state.tablePieces.some((tp) => tp.id === tpl.id && state.selectedInstanceIds.has(tp.instanceId));
        html += `
          <button type="button" class="sim-piece-item ${selected ? 'is-selected' : ''}" data-add-piece="${tpl.id}">
            <div>
              <div class="sim-piece-name">${displayName}</div>
              <div class="sim-piece-dims">${tpl.cmW.toFixed(1)} × ${tpl.cmH.toFixed(1)} cm</div>
            </div>
            <span class="sim-piece-badge">${onBed ? copy.simulator.onBedBadge : copy.simulator.addPieceBtn}</span>
          </button>
        `;
      }
    }

    listEl.innerHTML = html;
    listEl.querySelectorAll('[data-add-piece]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopCutSimulation();
        const tpl = state.templates.find((t) => t.id === btn.dataset.addPiece);
        if (!tpl) return;
        pushUndoSnapshot();
        const worldGeoms = state.tablePieces.map((p) => computePieceWorldGeometry(p));
        let placeX = EDGE_MARGIN_CM * STEPS_PER_CM;
        for (const g of worldGeoms) placeX = Math.max(placeX, g.maxX + DEFAULT_GAP_CM * STEPS_PER_CM);
        const np = clonePieceFromTemplate(tpl, {
          xSteps: Math.round(placeX),
          ySteps: Math.round(EDGE_MARGIN_CM * STEPS_PER_CM),
        });
        state.tablePieces.push(np);
        state.selectedInstanceId = np.instanceId;
        state.selectedInstanceIds = new Set([np.instanceId]);
        runAutoNesting(false, true);
        fitCanvasToRoll();
      });
    });
  }

  function drawWorktable() {
    const copy = getWebCopy();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(300, rect.width || canvas.clientWidth || 720);
    const cssH = Math.max(300, rect.height || canvas.clientHeight || 520);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);

    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const worldGeoms = state.tablePieces.map((p) => computePieceWorldGeometry(p));
    evaluateTableHealth(worldGeoms);
    updateStats(worldGeoms);

    let maxPieceX = 0;
    for (const g of worldGeoms) if (g.maxX > maxPieceX) maxPieceX = g.maxX;
    const rollHeightSteps = state.rollWidthCm * STEPS_PER_CM;
    const rollWidthDisplaySteps = Math.max(state.rollWidthCm * 1.6 * STEPS_PER_CM, maxPieceX + 5000);

    const [bedX0, bedY0] = worldToScreen(0, 0);
    const [bedX1, bedY1] = worldToScreen(rollWidthDisplaySteps, rollHeightSteps);
    const bedW = Math.max(20, bedX1 - bedX0);
    const bedH = Math.max(20, bedY1 - bedY0);

    // Roll background & subtle film surface
    ctx.fillStyle = '#0a0e17';
    ctx.fillRect(bedX0, bedY0, bedW, bedH);

    // 10 cm precision grid
    const gridStep = 10 * STEPS_PER_CM;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= rollWidthDisplaySteps; x += gridStep) {
      const [sx] = worldToScreen(x, 0);
      ctx.moveTo(sx, bedY0);
      ctx.lineTo(sx, bedY1);
    }
    for (let y = 0; y <= rollHeightSteps; y += gridStep) {
      const [, sy] = worldToScreen(0, y);
      ctx.moveTo(bedX0, sy);
      ctx.lineTo(bedX1, sy);
    }
    ctx.stroke();

    // Margin safe bounds
    const marginSteps = EDGE_MARGIN_CM * STEPS_PER_CM;
    const [, safeTopY] = worldToScreen(0, marginSteps);
    const [, safeBotY] = worldToScreen(0, rollHeightSteps - marginSteps);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(bedX0, safeTopY);
    ctx.lineTo(bedX1, safeTopY);
    ctx.moveTo(bedX0, safeBotY);
    ctx.lineTo(bedX1, safeBotY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Outer roll border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bedX0, bedY0, bedW, bedH);

    // Ruler labels along top
    ctx.fillStyle = '#7b879e';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    for (let cm = 0; cm <= rollWidthDisplaySteps / STEPS_PER_CM; cm += 20) {
      const [sx] = worldToScreen(cm * STEPS_PER_CM, 0);
      if (sx > 18 && sx < cssW - 24) {
        ctx.fillText(`${cm}`, sx + 3, Math.max(14, bedY0 - 7));
      }
    }

    // CM corner badge in Slyce Cyan
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fillRect(Math.max(10, bedX0 - 30), Math.max(6, bedY0 - 20), 26, 15);
    ctx.fillStyle = SLYCE_CYAN;
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillText('CM', Math.max(15, bedX0 - 25), Math.max(17, bedY0 - 9));

    // Origin (0,0) crosshair
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(bedX0, bedY0, 4, 0, Math.PI * 2);
    ctx.fill();

    // Draw each piece
    for (const g of worldGeoms) {
      const isSelected = state.selectedInstanceIds.has(g.instanceId);
      const isHovered = state.hoveredInstanceId === g.instanceId;
      const isOverlap = state.overlappingIds.has(g.instanceId);
      const isOob = state.outOfBoundsIds.has(g.instanceId);

      let stroke = '#d9e7ff';
      let fill = 'rgba(255, 255, 255, 0.04)';
      if (isOverlap || isOob) {
        stroke = '#fb7185';
        fill = 'rgba(251, 113, 133, 0.12)';
      } else if (isSelected) {
        stroke = SLYCE_CYAN;
        fill = 'rgba(56, 189, 248, 0.12)';
      } else if (isHovered) {
        stroke = SLYCE_CYAN_BRIGHT;
        fill = 'rgba(56, 189, 248, 0.07)';
      }

      ctx.beginPath();
      for (const ring of g.contours) {
        if (!ring.length) continue;
        const [x0, y0] = worldToScreen(ring[0][0], ring[0][1]);
        ctx.moveTo(x0, y0);
        for (let k = 1; k < ring.length; k++) {
          const [xk, yk] = worldToScreen(ring[k][0], ring[k][1]);
          ctx.lineTo(xk, yk);
        }
        ctx.closePath();
      }
      for (const hole of g.cutouts) {
        if (hole.enabled === false || !hole.points?.length) continue;
        const pts = hole.points;
        const [x0, y0] = worldToScreen(pts[0][0], pts[0][1]);
        ctx.moveTo(x0, y0);
        for (let k = 1; k < pts.length; k++) {
          const [xk, yk] = worldToScreen(pts[k][0], pts[k][1]);
          ctx.lineTo(xk, yk);
        }
        ctx.closePath();
      }

      ctx.fillStyle = fill;
      ctx.fill('evenodd');
      ctx.strokeStyle = stroke;
      ctx.lineWidth = isSelected ? 2.0 : 1.25;
      ctx.stroke();

      // Label center
      const [cx, cy] = worldToScreen((g.minX + g.maxX) * 0.5, (g.minY + g.maxY) * 0.5);
      if (isSelected || g.widthSteps * state.zoom > 54) {
        ctx.fillStyle = isSelected ? SLYCE_CYAN : '#cbd5e1';
        ctx.font = '600 10.5px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(localizedPieceName(g.piece), cx, cy + 4);
        ctx.textAlign = 'left';
      }
    }

    // Blade Path preview (G0 dashed jumps + numbered entry dots)
    if (state.showCamPreview && worldGeoms.length) {
      const ordered = buildCamPreviewPaths(worldGeoms);
      state.camPathsCache = ordered;
      let prevPt = [0, 0];

      ordered.forEach((item, idx) => {
        const startPt = item.points[0];
        const [sx0, sy0] = worldToScreen(prevPt[0], prevPt[1]);
        const [sx1, sy1] = worldToScreen(startPt[0], startPt[1]);

        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.stroke();
        ctx.restore();

        // Numbered node badge
        ctx.fillStyle = SLYCE_CYAN;
        ctx.beginPath();
        ctx.arc(sx1, sy1, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#051018';
        ctx.font = '800 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(idx + 1), sx1, sy1 + 3.2);
        ctx.textAlign = 'left';

        prevPt = startPt;
      });
    }

    // Live animated cutter head
    if (state.cutSim?.headWorld) {
      const [hx, hy] = worldToScreen(state.cutSim.headWorld[0], state.cutSim.headWorld[1]);
      const rad = ctx.createRadialGradient(hx, hy, 2, hx, hy, 20);
      rad.addColorStop(0, 'rgba(125, 211, 252, 0.95)');
      rad.addColorStop(0.5, 'rgba(56, 189, 248, 0.38)');
      rad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(hx, hy, 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(hx - 8, hy);
      ctx.lineTo(hx + 8, hy);
      ctx.moveTo(hx, hy - 8);
      ctx.lineTo(hx, hy + 8);
      ctx.stroke();
    }

    // Marquee selection box
    if (dragState.mode === 'marquee' && dragState.marqueeWorldStart && dragState.marqueeWorldEnd) {
      const [mx0, my0] = worldToScreen(dragState.marqueeWorldStart[0], dragState.marqueeWorldStart[1]);
      const [mx1, my1] = worldToScreen(dragState.marqueeWorldEnd[0], dragState.marqueeWorldEnd[1]);
      const rx = Math.min(mx0, mx1);
      const ry = Math.min(my0, my1);
      const rw = Math.abs(mx1 - mx0);
      const rh = Math.abs(my1 - my0);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = SLYCE_CYAN;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(rx, ry, rw, rh);
    }

    // Conflict warning pill on top of canvas if overlapping/OOB
    if (state.overlappingIds.size > 0 || state.outOfBoundsIds.size > 0) {
      const label = state.overlappingIds.size > 0 ? copy.simulator.warnOverlap : copy.simulator.warnMargin;
      ctx.fillStyle = 'rgba(251, 113, 133, 0.92)';
      ctx.beginPath();
      ctx.roundRect(14, 14, 210, 26, 999);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillText(`! ${label}`, 26, 31);
    }
  }

  function stopCutSimulation() {
    const copy = getWebCopy();
    if (state.cutSim?.rafId) cancelAnimationFrame(state.cutSim.rafId);
    state.cutSim = null;
    el('btnCutNow')?.classList.remove('is-cutting');
    if (el('btnCutLabel')) el('btnCutLabel').textContent = copy.simulator.btnCutNow;
  }

  function loadModule(mod, autoLoadKit = true) {
    stopCutSimulation();
    const lang = getWebLang();
    state.module = mod === 'PPF' ? 'PPF' : 'TINT';
    const data = getWorkbenchModuleData(state.module, STEPS_PER_CM);
    state.meta = translateDemoMeta(data, lang);
    state.templates = data.pieces.map((p) => ({
      ...p,
      rawCategory: p.category,
      name: translateDemoPieceName(p, lang),
      category: translateDemoCategory(p.category, lang),
    }));

    const vehicleLabelEl = el('simVehicleLabel');
    if (vehicleLabelEl) {
      vehicleLabelEl.innerHTML = `<span class="mono-yr">${state.meta.year}</span> ${state.meta.make} ${state.meta.model} · ${state.meta.version}`;
    }

    // Adjust suggested default roll for module cleanly
    const targetRoll = state.module === 'PPF' ? 152.4 : 101.6;
    state.rollWidthCm = targetRoll;
    document.querySelectorAll('[data-roll-cm]').forEach((btn) => {
      btn.classList.toggle('is-active', Math.abs(parseFloat(btn.dataset.rollCm) - targetRoll) < 0.2);
    });
    el('btnModTint')?.classList.toggle('is-active', state.module === 'TINT');
    el('btnModPpf')?.classList.toggle('is-active', state.module === 'PPF');

    if (autoLoadKit) {
      state.tablePieces = state.templates.filter((t) => t.inKit).map((t) => clonePieceFromTemplate(t));
      state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
      state.selectedInstanceIds = new Set(state.selectedInstanceId ? [state.selectedInstanceId] : []);
      runAutoNesting(false, true);
      fitCanvasToRoll();
    } else {
      renderPiecesSidebar();
      syncInspectorUI();
      drawWorktable();
    }
  }

  // Hit testing in world coords
  function hitTestPiece(wx, wy) {
    const worldGeoms = state.tablePieces.map((p) => computePieceWorldGeometry(p));
    for (let i = worldGeoms.length - 1; i >= 0; i--) {
      const g = worldGeoms[i];
      if (wx < g.minX || wx > g.maxX || wy < g.minY || wy > g.maxY) continue;
      for (const poly of g.contours) {
        if (pointInPoly([wx, wy], poly)) return g;
      }
    }
    return null;
  }

  // Pointer & wheel interaction
  canvas.addEventListener('mousedown', (ev) => {
    stopCutSimulation();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const [wx, wy] = screenToWorld(sx, sy);

    dragState.startClientX = ev.clientX;
    dragState.startClientY = ev.clientY;
    dragState.lastClientX = ev.clientX;
    dragState.lastClientY = ev.clientY;
    dragState.startPanX = state.panX;
    dragState.startPanY = state.panY;
    dragState.snapshotTaken = false;

    if (ev.button === 1 || ev.button === 2 || ev.altKey) {
      dragState.mode = 'pan';
      return;
    }

    const hit = hitTestPiece(wx, wy);
    if (hit) {
      if (ev.shiftKey) {
        if (state.selectedInstanceIds.has(hit.instanceId)) {
          state.selectedInstanceIds.delete(hit.instanceId);
        } else {
          state.selectedInstanceIds.add(hit.instanceId);
          state.selectedInstanceId = hit.instanceId;
        }
      } else if (!state.selectedInstanceIds.has(hit.instanceId)) {
        state.selectedInstanceIds = new Set([hit.instanceId]);
        state.selectedInstanceId = hit.instanceId;
      } else {
        state.selectedInstanceId = hit.instanceId;
      }
      dragState.mode = 'move';
      syncInspectorUI();
      renderPiecesSidebar();
      drawWorktable();
    } else {
      if (!ev.shiftKey) {
        state.selectedInstanceIds.clear();
        state.selectedInstanceId = null;
      }
      dragState.mode = 'marquee';
      dragState.marqueeWorldStart = [wx, wy];
      dragState.marqueeWorldEnd = [wx, wy];
      syncInspectorUI();
      renderPiecesSidebar();
      drawWorktable();
    }
  });

  window.addEventListener('mousemove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;

    if (!dragState.mode) {
      if (sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height) {
        const [wx, wy] = screenToWorld(sx, sy);
        const hit = hitTestPiece(wx, wy);
        const nextHover = hit?.instanceId || null;
        if (nextHover !== state.hoveredInstanceId) {
          state.hoveredInstanceId = nextHover;
          drawWorktable();
        }
      }
      return;
    }

    const dxPx = ev.clientX - dragState.lastClientX;
    const dyPx = ev.clientY - dragState.lastClientY;
    dragState.lastClientX = ev.clientX;
    dragState.lastClientY = ev.clientY;

    if (dragState.mode === 'pan') {
      state.panX += dxPx;
      state.panY += dyPx;
      drawWorktable();
    } else if (dragState.mode === 'move') {
      if (!dragState.snapshotTaken) {
        pushUndoSnapshot();
        dragState.snapshotTaken = true;
      }
      const dxSteps = dxPx / state.zoom;
      const dySteps = dyPx / state.zoom;
      for (const p of state.tablePieces) {
        if (state.selectedInstanceIds.has(p.instanceId)) {
          p.xSteps += dxSteps;
          p.ySteps += dySteps;
        }
      }
      drawWorktable();
    } else if (dragState.mode === 'marquee') {
      const [wx, wy] = screenToWorld(sx, sy);
      dragState.marqueeWorldEnd = [wx, wy];
      drawWorktable();
    }
  });

  window.addEventListener('mouseup', () => {
    if (dragState.mode === 'marquee' && dragState.marqueeWorldStart && dragState.marqueeWorldEnd) {
      const x0 = Math.min(dragState.marqueeWorldStart[0], dragState.marqueeWorldEnd[0]);
      const y0 = Math.min(dragState.marqueeWorldStart[1], dragState.marqueeWorldEnd[1]);
      const x1 = Math.max(dragState.marqueeWorldStart[0], dragState.marqueeWorldEnd[0]);
      const y1 = Math.max(dragState.marqueeWorldStart[1], dragState.marqueeWorldEnd[1]);
      if (x1 - x0 > 200 || y1 - y0 > 200) {
        const geoms = state.tablePieces.map((p) => computePieceWorldGeometry(p));
        for (const g of geoms) {
          if (g.maxX >= x0 && g.minX <= x1 && g.maxY >= y0 && g.minY <= y1) {
            state.selectedInstanceIds.add(g.instanceId);
            state.selectedInstanceId = g.instanceId;
          }
        }
        syncInspectorUI();
        renderPiecesSidebar();
      }
    }
    dragState.mode = null;
    dragState.marqueeWorldStart = null;
    dragState.marqueeWorldEnd = null;
    drawWorktable();
  });

  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const [wx, wy] = screenToWorld(sx, sy);
    const factor = ev.deltaY < 0 ? 1.12 : 0.89;
    state.zoom = clamp(state.zoom * factor, 0.001, 0.08);
    state.panX = sx - wx * state.zoom;
    state.panY = sy - wy * state.zoom;
    drawWorktable();
  }, { passive: false });

  // Toolbar controls
  el('btnModTint')?.addEventListener('click', () => loadModule('TINT', true));
  el('btnModPpf')?.addEventListener('click', () => loadModule('PPF', true));
  el('btnFitView')?.addEventListener('click', () => fitCanvasToRoll());
  el('btnAutoNest')?.addEventListener('click', () => {
    stopCutSimulation();
    runAutoNesting(true, true);
    fitCanvasToRoll();
  });

  el('btnUndo')?.addEventListener('click', () => {
    if (!undoStack.length) return;
    stopCutSimulation();
    redoStack.push({
      module: state.module,
      rollWidthCm: state.rollWidthCm,
      pieces: structuredClone(state.tablePieces),
      selectedInstanceId: state.selectedInstanceId,
      selectedInstanceIds: [...state.selectedInstanceIds],
    });
    const prev = undoStack.pop();
    state.tablePieces = prev.pieces;
    state.selectedInstanceId = prev.selectedInstanceId;
    state.selectedInstanceIds = new Set(prev.selectedInstanceIds);
    syncHistoryButtons();
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  });

  el('btnRedo')?.addEventListener('click', () => {
    if (!redoStack.length) return;
    stopCutSimulation();
    undoStack.push({
      module: state.module,
      rollWidthCm: state.rollWidthCm,
      pieces: structuredClone(state.tablePieces),
      selectedInstanceId: state.selectedInstanceId,
      selectedInstanceIds: [...state.selectedInstanceIds],
    });
    const next = redoStack.pop();
    state.tablePieces = next.pieces;
    state.selectedInstanceId = next.selectedInstanceId;
    state.selectedInstanceIds = new Set(next.selectedInstanceIds);
    syncHistoryButtons();
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  });

  const applyTransform = (fn) => {
    const selected = state.tablePieces.filter((p) => state.selectedInstanceIds.has(p.instanceId));
    if (!selected.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    selected.forEach(fn);
    syncInspectorUI();
    drawWorktable();
  };

  el('btnRotLeft')?.addEventListener('click', () => applyTransform((p) => { p.rotationDeg = ((p.rotationDeg || 0) + 270) % 360; }));
  el('btnRotRight')?.addEventListener('click', () => applyTransform((p) => { p.rotationDeg = ((p.rotationDeg || 0) + 90) % 360; }));
  el('btnMirrorH')?.addEventListener('click', () => applyTransform((p) => { p.mirrorH = !p.mirrorH; }));
  el('btnMirrorV')?.addEventListener('click', () => applyTransform((p) => { p.mirrorV = !p.mirrorV; }));

  el('btnDuplicate')?.addEventListener('click', () => {
    const p = getSelectedPiece();
    if (!p) return;
    stopCutSimulation();
    pushUndoSnapshot();
    const copyPiece = {
      ...structuredClone(p),
      instanceId: `inst_${instSeq++}`,
      xSteps: p.xSteps + 1200,
      ySteps: p.ySteps + 1200,
    };
    state.tablePieces.push(copyPiece);
    state.selectedInstanceId = copyPiece.instanceId;
    state.selectedInstanceIds = new Set([copyPiece.instanceId]);
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  });

  el('btnUngroupPiece')?.addEventListener('click', () => {
    const p = getSelectedPiece();
    if (!p || !p.contours || p.contours.length <= 1) return;
    stopCutSimulation();
    pushUndoSnapshot();
    const idx = state.tablePieces.indexOf(p);
    const total = p.contours.length;
    const spawned = p.contours.map((c, cIdx) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of c) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      const normalized = c.map(([x, y]) => [x - minX, y - minY]);
      return {
        ...structuredClone(p),
        instanceId: `inst_${instSeq++}`,
        partIndex: cIdx + 1,
        partTotal: total,
        name: translateDemoPieceName({ ...p, partIndex: cIdx + 1, partTotal: total }, getWebLang()),
        xSteps: Math.round(p.xSteps + minX),
        ySteps: Math.round(p.ySteps + minY),
        widthSteps: Math.max(100, maxX - minX),
        heightSteps: Math.max(100, maxY - minY),
        contours: [normalized],
        cutouts: cIdx === 0 ? structuredClone(p.cutouts || []) : [],
      };
    });
    state.tablePieces.splice(idx, 1, ...spawned);
    state.selectedInstanceId = spawned[0].instanceId;
    state.selectedInstanceIds = new Set(spawned.map((s) => s.instanceId));
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  });

  el('btnDeletePiece')?.addEventListener('click', () => {
    if (!state.selectedInstanceIds.size) return;
    stopCutSimulation();
    pushUndoSnapshot();
    state.tablePieces = state.tablePieces.filter((p) => !state.selectedInstanceIds.has(p.instanceId));
    state.selectedInstanceIds.clear();
    state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
    if (state.selectedInstanceId) state.selectedInstanceIds.add(state.selectedInstanceId);
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  });

  el('btnClearTable')?.addEventListener('click', () => {
    if (!state.tablePieces.length) return;
    stopCutSimulation();
    pushUndoSnapshot();
    state.tablePieces = [];
    state.selectedInstanceIds.clear();
    state.selectedInstanceId = null;
    syncInspectorUI();
    renderPiecesSidebar();
    drawWorktable();
  });

  el('btnAddStandardKit')?.addEventListener('click', () => {
    stopCutSimulation();
    pushUndoSnapshot();
    state.tablePieces = state.templates.filter((t) => t.inKit).map((t) => clonePieceFromTemplate(t));
    state.selectedInstanceId = state.tablePieces[0]?.instanceId || null;
    state.selectedInstanceIds = new Set(state.selectedInstanceId ? [state.selectedInstanceId] : []);
    runAutoNesting(false, true);
    fitCanvasToRoll();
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
    p.offsetCm = clamp(val, -2, 6);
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

  el('btnCutNow')?.addEventListener('click', () => {
    const copy = getWebCopy();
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
      ops.push({ kind: 'G0', points: [cursor, closedPts[0]], label: item.label, num: contourNum, total: totalContours });
      ops.push({ kind: 'G1', points: closedPts, label: item.label, num: contourNum, total: totalContours });
      cursor = closedPts[0];
    }
    ops.push({ kind: 'G0', points: [cursor, [0, 0]], label: copy.simulator.originReturn, num: totalContours, total: totalContours });

    const btnCut = el('btnCutNow');
    btnCut?.classList.add('is-cutting');
    if (el('btnCutLabel')) el('btnCutLabel').textContent = copy.simulator.btnCutStop;

    state.cutSim = {
      ops,
      opIdx: 0,
      ptIdx: 0,
      segFrac: 0,
      headWorld: [0, 0],
      activeMsg: `${copy.simulator.simStarting} ${ordered[0].label}`,
      rafId: 0,
    };

    let lastT = performance.now();
    const stepCut = (now) => {
      if (!state.cutSim) return;
      const curCopy = getWebCopy();
      const dt = clamp((now - lastT) / 1000, 0.001, 0.05);
      lastT = now;

      const sim = state.cutSim;
      if (sim.opIdx >= sim.ops.length) {
        sim.headWorld = null;
        sim.activeMsg = `${curCopy.simulator.simDone} (${totalContours})`;
        drawWorktable();
        state.cutSim = null;
        if (el('btnCutLabel')) el('btnCutLabel').textContent = curCopy.simulator.btnCutNow;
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
          sim.activeMsg = op.label === curCopy.simulator.originReturn
            ? curCopy.simulator.simOrigin
            : `${curCopy.simulator.simMoving} #${op.num}: ${op.label}`;
        } else {
          const pct = Math.min(99, Math.round((sim.ptIdx / Math.max(1, op.points.length)) * 100));
          sim.activeMsg = `${curCopy.simulator.simCutting} (${op.num}/${op.total}): ${op.label} · ${pct}%`;
        }
        drawWorktable();
        sim.rafId = requestAnimationFrame(stepCut);
      } else {
        sim.headWorld = null;
        sim.activeMsg = `${curCopy.simulator.simDone} (${totalContours})`;
        drawWorktable();
        state.cutSim = null;
        if (el('btnCutLabel')) el('btnCutLabel').textContent = curCopy.simulator.btnCutNow;
        btnCut?.classList.remove('is-cutting');
      }
    };

    state.cutSim.rafId = requestAnimationFrame(stepCut);
  });

  window.addEventListener('resize', () => fitCanvasToRoll());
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
      loadModule(mod, true);
    },
    refreshLanguage() {
      const lang = getWebLang();
      const copy = getWebCopy(lang);
      const data = getWorkbenchModuleData(state.module, STEPS_PER_CM);
      state.meta = translateDemoMeta(data, lang);
      state.templates = state.templates.map((t) => ({
        ...t,
        name: translateDemoPieceName(t, lang),
        category: translateDemoCategory(t.rawCategory || t.category, lang),
      }));
      state.tablePieces = state.tablePieces.map((p) => ({
        ...p,
        name: translateDemoPieceName(p, lang),
      }));
      const vehicleLabelEl = el('simVehicleLabel');
      if (vehicleLabelEl) {
        vehicleLabelEl.innerHTML = `<span class="mono-yr">${state.meta.year}</span> ${state.meta.make} ${state.meta.model} · ${state.meta.version}`;
      }
      if (el('btnCutLabel')) {
        el('btnCutLabel').textContent = state.cutSim ? copy.simulator.btnCutStop : copy.simulator.btnCutNow;
      }
      syncInspectorUI();
      renderPiecesSidebar();
      drawWorktable();
    },
    destroy() {
      stopCutSimulation();
    },
  };
}
