import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const perf = require('../public/js/ink-perf.js');

test('quantizeCoord and quantizePressure clamp and round accurately without string allocation', () => {
  assert.equal(perf.quantizeCoord(-0.2), 0);
  assert.equal(perf.quantizeCoord(1.5), 1);
  assert.equal(perf.quantizeCoord(0.123456), 0.1235);
  assert.equal(perf.quantizePressure(0), 0.52);
  assert.equal(perf.quantizePressure(0.768), 0.77);
  assert.equal(perf.quantizePressure(1.4), 1);
});

test('clampInkDpr caps excessive devicePixelRatio to keep raster cost bounded', () => {
  assert.equal(perf.clampInkDpr(0.75, 2), 1);
  assert.equal(perf.clampInkDpr(1.5, 2), 1.5);
  assert.equal(perf.clampInkDpr(3.5, 2), 2);
});

test('shallowCloneStrokes returns distinct shallow array for O(1) undo/redo snapshots', () => {
  const s1 = { id: 'a', points: [[0.1, 0.1, 0.5]] };
  const s2 = { id: 'b', points: [[0.2, 0.2, 0.5]] };
  const orig = [s1, s2];
  const snap = perf.shallowCloneStrokes(orig);
  assert.notEqual(snap, orig);
  assert.equal(snap.length, 2);
  assert.equal(snap[0], s1);
  orig.push({ id: 'c', points: [] });
  assert.equal(snap.length, 2);
});

test('pointHitsStrokeBoundsPx quickly rejects distant points and hits nearby strokes', () => {
  const stroke = {
    id: 's1',
    width: 3,
    points: [
      [0.2, 0.2, 0.5],
      [0.3, 0.25, 0.6],
      [0.35, 0.3, 0.5],
    ],
  };
  assert.equal(perf.pointHitsStrokeBoundsPx(250, 240, stroke, 1000, 1000, 20), true);
  assert.equal(perf.pointHitsStrokeBoundsPx(800, 800, stroke, 1000, 1000, 20), false);
  // Boundary with tolerance padding
  assert.equal(perf.pointHitsStrokeBoundsPx(185, 200, stroke, 1000, 1000, 20), true);
});

test('shouldAppendInkPoint skips sub-threshold jitter points using squared distance', () => {
  const last = [0.5, 0.5, 0.5];
  assert.equal(perf.shouldAppendInkPoint(last, 0.5005, 0.5005, 1000, 1000, 1.5), false);
  assert.equal(perf.shouldAppendInkPoint(last, 0.503, 0.5, 1000, 1000, 1.5), true);
});

test('buildStageMetrics and clientToStageCoords transform coordinates under stage CSS scale', () => {
  const metrics = perf.buildStageMetrics(
    { left: 100, top: 50, width: 320, height: 480 },
    400,
    600
  );
  assert.equal(metrics.scaleX, 0.8);
  assert.equal(metrics.scaleY, 0.8);
  const pos = perf.clientToStageCoords(metrics, 260, 290);
  assert.equal(Math.round(pos.px), 200);
  assert.equal(Math.round(pos.py), 300);
  assert.equal(pos.nx, 0.5);
  assert.equal(pos.ny, 0.5);
});

test('clampHoldStraightenSec and computeStraightenedStroke work across all pen tools & angles', () => {
  assert.equal(perf.clampHoldStraightenSec(0.05), 0.2);
  assert.equal(perf.clampHoldStraightenSec(3.2), 1.5);
  assert.equal(perf.clampHoldStraightenSec(0.64), 0.6);
  assert.equal(perf.clampHoldStraightenSec(NaN), 0.4);

  // 1. Horizontal underline with fountain pen keeps exact underline Y (does NOT jump to textLineNy) & subdivides collinearly
  const fountainH = perf.computeStraightenedStroke({
    tool: 'fountain',
    startPt: [0.1, 0.42, 0.65],
    endNx: 0.6,
    endNy: 0.435,
    W: 1000,
    H: 1000,
    avgPressure: 0.72,
    textLineNy: 0.39,
  });
  assert.equal(fountainH.axis, 'horizontal');
  assert.ok(fountainH.points.length >= 10, 'Non-highlighter straight strokes should be collinearly subdivided');
  for (const pt of fountainH.points) {
    assert.equal(pt[1], 0.42);
    assert.equal(pt[2], 0.72);
  }

  // 2. Vertical margin bar with pencil snaps X cleanly & keeps dense points for graphite grain
  const pencilV = perf.computeStraightenedStroke({
    tool: 'pencil',
    startPt: [0.08, 0.2, 0.5],
    endNx: 0.095,
    endNy: 0.6,
    W: 1000,
    H: 1000,
    avgPressure: 0.6,
  });
  assert.equal(pencilV.axis, 'vertical');
  assert.ok(pencilV.points.length >= 10);
  for (const pt of pencilV.points) {
    assert.equal(pt[0], 0.08);
  }

  // 3. Arbitrary diagonal straight line with calligraphy/ballpoint stays collinear at any angle
  const diag = perf.computeStraightenedStroke({
    tool: 'calligraphy',
    startPt: [0.2, 0.2, 0.6],
    endNx: 0.5,
    endNy: 0.5,
    W: 1000,
    H: 1000,
    avgPressure: 0.68,
  });
  assert.equal(diag.axis, 'free');
  assert.equal(diag.points[0][0], 0.2);
  assert.equal(diag.points[0][1], 0.2);
  assert.equal(diag.points[diag.points.length - 1][0], 0.5);
  assert.equal(diag.points[diag.points.length - 1][1], 0.5);
  for (const pt of diag.points) {
    assert.ok(Math.abs(pt[0] - pt[1]) <= 0.0002, 'Diagonal points must be strictly collinear');
  }

  // 4. Highlighter snaps horizontal stroke onto close textLineNy (<= 7px) with 2 crisp endpoints
  const hl = perf.computeStraightenedStroke({
    tool: 'highlighter',
    startPt: [0.15, 0.31, 0.55],
    endNx: 0.75,
    endNy: 0.33,
    W: 1000,
    H: 1000,
    textLineNy: 0.305, // 5px from startPt[1]=0.31 -> accepted!
  });
  assert.equal(hl.axis, 'horizontal');
  assert.equal(hl.points.length, 2);
  assert.equal(hl.points[0][1], 0.305);
  assert.equal(hl.points[1][1], 0.305);

  // 5. Highlighter REJECTS distant textLineNy (> 7px) and anchors strictly to initial pen placement startPt[1]!
  const hlFar = perf.computeStraightenedStroke({
    tool: 'highlighter',
    startPt: [0.15, 0.31, 0.55],
    endNx: 0.75,
    endNy: 0.325,
    W: 1000,
    H: 1000,
    textLineNy: 0.29, // 20px away -> MUST NOT jump away from initial pen point!
  });
  assert.equal(hlFar.axis, 'horizontal');
  assert.equal(hlFar.points[0][1], 0.31);
  assert.equal(hlFar.points[1][1], 0.31);

  // 6. Highlighter without textLineNy anchors strictly to startPt[1] (never drifts to midpoint (sy0+ey0)/2)
  const hlNoText = perf.computeStraightenedStroke({
    tool: 'highlighter',
    startPt: [0.15, 0.31, 0.55],
    endNx: 0.75,
    endNy: 0.34, // 30px end droop over 600px (~2.9 deg)
    W: 1000,
    H: 1000,
    textLineNy: null,
  });
  assert.equal(hlNoText.axis, 'horizontal');
  assert.equal(hlNoText.points[0][1], 0.31);
  assert.equal(hlNoText.points[1][1], 0.31);

  // 7. Intentional angled highlighter stroke (~15 deg > 12 deg) stays angled instead of flattening away from pen
  const hlDiag = perf.computeStraightenedStroke({
    tool: 'highlighter',
    startPt: [0.2, 0.3, 0.55],
    endNx: 0.5,
    endNy: 0.38, // ~14.9 deg
    W: 1000,
    H: 1000,
    textLineNy: 0.3,
  });
  assert.equal(hlDiag.axis, 'free');
  assert.equal(hlDiag.points[0][1], 0.3);
  assert.equal(hlDiag.points[1][1], 0.38);
});
