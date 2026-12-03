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
