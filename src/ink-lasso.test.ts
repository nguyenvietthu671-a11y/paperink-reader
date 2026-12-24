import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const lasso = require('../public/js/ink-lasso.js');

const rootDir = process.cwd();

test('Lasso polygon hit testing detects enclosed strokes and ignores distant strokes', () => {
  const poly = [
    [100, 100],
    [300, 100],
    [300, 300],
    [100, 300],
  ];
  const W = 1000;
  const H = 1000;

  const insideStroke = {
    id: 's1',
    tool: 'fountain',
    width: 2.4,
    points: [
      [0.15, 0.15, 0.5],
      [0.2, 0.22, 0.6],
      [0.25, 0.25, 0.5],
    ],
  };

  const outsideStroke = {
    id: 's2',
    tool: 'ballpoint',
    width: 1.8,
    points: [
      [0.6, 0.6, 0.5],
      [0.7, 0.75, 0.5],
    ],
  };

  assert.equal(lasso.strokeIntersectsPolygon(insideStroke, poly, W, H), true);
  assert.equal(lasso.strokeIntersectsPolygon(outsideStroke, poly, W, H), false);
});

test('Lasso transformStrokePx moves, scales, and rotates strokes accurately in pixel space', () => {
  const W = 800;
  const H = 1200;
  const stroke = {
    id: 's1',
    tool: 'fountain',
    color: '#0B57D0',
    width: 2.4,
    opacity: 0.96,
    points: [
      [0.25, 0.25, 0.5], // px: (200, 300)
      [0.375, 0.25, 0.5], // px: (300, 300)
    ],
  };

  const box = lasso.getStrokesBoundingBoxPx([stroke], W, H, [0], 10);
  assert.ok(box);
  assert.equal(Math.round(box.cx), 250);
  assert.equal(Math.round(box.cy), 300);

  // Move right +80px (0.1 normalized X), down +120px (0.1 normalized Y)
  const moved = lasso.transformStrokePx(stroke, {
    cx: box.cx,
    cy: box.cy,
    dx: 80,
    dy: 120,
    W,
    H,
  });
  assert.equal(moved.points[0][0], 0.35);
  assert.equal(moved.points[0][1], 0.35);
  assert.equal(moved.points[1][0], 0.475);

  // Scale 2x around center
  const scaled = lasso.transformStrokePx(stroke, {
    cx: 250,
    cy: 300,
    scaleX: 2,
    scaleY: 2,
    W,
    H,
  });
  // Point (200, 300) moves to (150, 300) => 150 / 800 = 0.1875
  assert.equal(scaled.points[0][0], 0.1875);
  assert.equal(scaled.points[1][0], 0.4375);
  assert.equal(scaled.width, 4.8);

  // Rotate +90 deg around (250, 300): point (200, 300) -> (-50, 0) rotated -> (0, -50) => (250, 250)
  const rotated = lasso.transformStrokePx(stroke, {
    cx: 250,
    cy: 300,
    angleRad: Math.PI / 2,
    W,
    H,
  });
  assert.ok(Math.abs(rotated.points[0][0] * W - 250) < 1);
  assert.ok(Math.abs(rotated.points[0][1] * H - 250) < 1);
});

test('Lasso selection handles detect move, corner resize, and top rotation handle', () => {
  const box = { minX: 100, minY: 100, maxX: 200, maxY: 180, cx: 150, cy: 140, width: 100, height: 80 };
  const handles = lasso.computeSelectionHandlesPx(box, 0, 28);
  assert.equal(handles.nw.x, 100);
  assert.equal(handles.nw.y, 100);
  assert.equal(handles.rotate.x, 150);
  assert.equal(handles.rotate.y, 72);

  assert.equal(lasso.hitTestSelectionHandle(150, 72, box, 0, 18), 'rotate');
  assert.equal(lasso.hitTestSelectionHandle(200, 180, box, 0, 18), 'se');
  assert.equal(lasso.hitTestSelectionHandle(150, 140, box, 0, 18), 'move');
  assert.equal(lasso.hitTestSelectionHandle(400, 400, box, 0, 18), null);
});

test('S Pen barrel button momentary detection: pressed = eraser, released = instant auto pen (zero pointerup false-positive)', () => {
  // Active pressed states on pointerdown / pointermove / pointerrawupdate
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerdown', pointerType: 'pen', button: 5, buttons: 32 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerdown', pointerType: 'pen', button: 2, buttons: 2 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 32 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 33 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerrawupdate', pointerType: 'pen', button: -1, buttons: 2 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerrawupdate', pointerType: 'pen', button: -1, buttons: 3 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerdown', pointerType: 'pen', button: 1, buttons: 4 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ pointerType: 'pen', button: 5, buttons: 0 }), true);
  assert.equal(lasso.isSPenSideButtonPressed({ pointerType: 'mouse', button: 2, buttons: 2 }), false);

  // CRITICAL: On pointerup when releasing barrel button, browser sets e.button=2|5 while e.buttons=0|1 -> MUST be false immediately!
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerup', pointerType: 'pen', button: 2, buttons: 0 }), false);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerup', pointerType: 'pen', button: 5, buttons: 0 }), false);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerup', pointerType: 'pen', button: 2, buttons: 1 }), false);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 0 }), false);
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 1 }), false);
  // Lifting nib while STILL holding barrel button keeps eraser active
  assert.equal(lasso.isSPenSideButtonPressed({ type: 'pointerup', pointerType: 'pen', button: 0, buttons: 32 }), true);

  // Nib touching vs hover barrel-button chord separation (residual hover pressure with buttons=0 MUST stay false!)
  assert.equal(lasso.isPenNibTouching({ type: 'pointerdown', pointerType: 'pen', button: 2, buttons: 2, pressure: 0 }), false);
  assert.equal(lasso.isPenNibTouching({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 3, pressure: 0.4 }), true);
  assert.equal(lasso.isPenNibTouching({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 2, pressure: 0 }), false);
  assert.equal(lasso.isPenNibTouching({ type: 'pointermove', pointerType: 'pen', button: -1, buttons: 0, pressure: 0.01 }), false);
  assert.equal(lasso.isPenNibTouching({ type: 'pointerrawupdate', pointerType: 'pen', button: -1, buttons: 0, pressure: 0.05 }), false);

  // Pure momentary state machine: pressed -> enter-eraser, released (short OR long!) -> exit-eraser (auto pen!)
  let step = lasso.stepBarrelState(null, { pressed: true, now: 1000, drawingActive: false, erasedAny: false });
  assert.equal(step.action, 'enter-eraser');
  assert.equal(step.state.activeEraser, true);

  // Short release (50ms later) MUST exit eraser immediately back to pen (NEVER lock into eraser!)
  step = lasso.stepBarrelState(step.state, { pressed: false, now: 1050, drawingActive: false, erasedAny: false });
  assert.equal(step.action, 'exit-eraser');
  assert.equal(step.state.activeEraser, false);

  // Long hold while erasing -> release exits cleanly back to pen
  let holdStep = lasso.stepBarrelState(null, { pressed: true, now: 2000, drawingActive: true, erasedAny: false });
  assert.equal(holdStep.action, 'enter-eraser');
  holdStep = lasso.stepBarrelState(holdStep.state, { pressed: true, now: 2250, drawingActive: true, erasedAny: true });
  assert.equal(holdStep.action, 'none');
  holdStep = lasso.stepBarrelState(holdStep.state, { pressed: false, now: 2400, drawingActive: false, erasedAny: true });
  assert.equal(holdStep.action, 'exit-eraser');
  assert.equal(holdStep.state.activeEraser, false);

  // Android Chromium hover one-shot workaround (Chromium #40241490):
  // Quick click in mid-air without erasing arms 1-shot eraser; 2nd click cancels; hold-to-erase exits normally
  let andStep = lasso.stepBarrelState(null, { pressed: true, now: 3000, androidHoverOneShot: true });
  assert.equal(andStep.action, 'enter-eraser');
  andStep = lasso.stepBarrelState(andStep.state, { pressed: false, now: 3120, androidHoverOneShot: true });
  assert.equal(andStep.action, 'arm-oneshot-eraser');
  assert.equal(andStep.state.oneShotArmed, true);
  // Second click in hover cancels back to pen immediately
  andStep = lasso.stepBarrelState(andStep.state, { pressed: true, now: 3300, androidHoverOneShot: true });
  assert.equal(andStep.action, 'exit-eraser');
  assert.equal(andStep.state.oneShotArmed, false);
  // Real hold-to-erase on Android (e.g. Samsung Internet) still exits straight back to pen!
  let samStep = lasso.stepBarrelState(null, { pressed: true, now: 4000, drawingActive: true, androidHoverOneShot: true });
  samStep = lasso.stepBarrelState(samStep.state, { pressed: false, now: 4300, erasedAny: true, androidHoverOneShot: true });
  assert.equal(samStep.action, 'exit-eraser');
  assert.equal(samStep.state.oneShotArmed, false);
});

test('Per-book pen prefs & layout default extractor preserve fields cleanly', () => {
  const sanitized = lasso.sanitizeBookPenPrefs({
    tool: 'ballpoint',
    color: '#D93025',
    width: 5.4,
    opacity: 0.9,
    holdStraightenEnabled: true,
    holdStraightenSec: 0.7,
    toolPrefs: {
      ballpoint: { width: 5.4, opacity: 0.9, color: '#D93025' },
    },
  });
  assert.equal(sanitized.tool, 'ballpoint');
  assert.equal(sanitized.color, '#D93025');
  assert.equal(sanitized.width, 5.4);
  assert.equal(sanitized.holdStraightenEnabled, true);
  assert.equal(sanitized.holdStraightenSec, 0.7);
  assert.equal(sanitized.toolPrefs.ballpoint.color, '#D93025');

  const extracted = lasso.extractLayoutSettings(
    { fontSize: 23, lineHeight: 3.1, paraGap: 2.8, theme: 'amoled' },
    { fontSize: 19, lineHeight: 1.68, paraGap: 0.62 }
  );
  assert.equal(extracted.fontSize, 23);
  assert.equal(extracted.lineHeight, 3.1);
  assert.equal(extracted.paraGap, 2.8);
  assert.equal('theme' in extracted, false);
});

test('HTML & JS hooks exist for Lasso, S Pen button toggle, per-file pen prefs, spacing max values, and Aa defaults', () => {
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  assert.ok(html.includes('data-pentool="lasso"'));
  assert.ok(html.includes('id="ink-selection-bar"'));
  assert.ok(html.includes('id="aa-back-default-btn"'));
  assert.ok(html.includes('id="aa-make-default-btn"'));
  assert.match(html, /id="set-line-height"[^>]*max="3\.4"/);
  assert.match(html, /id="set-para-gap"[^>]*max="3\.5"/);
  assert.ok(html.includes('id="pen-hold-straight-toggle"'));
  assert.ok(html.includes('id="pen-hold-straight-sec"'));
  assert.ok(html.includes('class="sn-pen-svg"'));
  assert.ok(html.includes('id="pen-detail-tabs"'));
  assert.ok(html.includes('data-pen-tab="stroke"'));
  assert.ok(html.includes('data-pen-tab="color"'));
  assert.ok(html.includes('id="pen-eraser-clear-btn"'));

  const inkCanvasJs = fs.readFileSync(path.join(rootDir, 'public/js/ink-canvas.js'), 'utf8');
  assert.ok(inkCanvasJs.includes('snapCurrentStrokeStraight()'));
  assert.ok(inkCanvasJs.includes('this.holdStraightenEnabled && this.isDrawingPenTool(this.currentStroke.tool)'));
  assert.ok(inkCanvasJs.includes('this.getHoldStraightenMs()'));
  assert.ok(inkCanvasJs.includes('syncPenNibColors()'));
  assert.ok(inkCanvasJs.includes('setDetailTab('));
  assert.ok(inkCanvasJs.includes('pointerrawupdate'));
  assert.ok(inkCanvasJs.includes('syncBarrelVisualFast('));
  assert.ok(inkCanvasJs.includes('exitEraseGestureToPenCleanly('));
  assert.ok(inkCanvasJs.includes("'selectstart'"));
  assert.ok(inkCanvasJs.includes('spen-barrel-active'));
  assert.ok(inkCanvasJs.includes('isNativeAndroidBridge()'));
  assert.ok(inkCanvasJs.includes('__paperInkNativeBarrel'));
  assert.ok(!inkCanvasJs.includes('toggleBarrelEraserTool('), 'Barrel button must be momentary (never sticky toggle)');

  const mainKt = fs.readFileSync(
    path.join(rootDir, 'android/app/src/main/java/com/paperink/reader/MainActivity.kt'),
    'utf8'
  );
  assert.ok(mainKt.includes('BUTTON_STYLUS_PRIMARY'));
  assert.ok(mainKt.includes('isBarrelPressed()'));
  assert.ok(mainKt.includes('__paperInkNativeBarrel'));
  assert.ok(mainKt.includes('cloneWithoutBarrelFlags'));
});
