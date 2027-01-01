import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, '..');
const anchorMod = require('../public/js/text-anchor.js');

test('resolveCharOffsetInText, extractSnippetAround & extractWordAround preserve exact character locks even after minor drift', () => {
  const chapter = 'Chương 1: Thám tử Hercule Poirot bước qua toa tàu phủ đầy tuyết trắng giữa đêm đông.';
  const idx = chapter.indexOf('Poirot');
  assert.ok(idx > 0);

  const snippet = anchorMod.extractSnippetAround(chapter, idx, 6);
  const word = anchorMod.extractWordAround(chapter, idx + 2);
  assert.equal(word, 'Poirot');

  // Exact match
  assert.equal(anchorMod.resolveCharOffsetInText(chapter, idx, snippet), idx);

  // Shifted text (e.g. an extra 22-char header inserted before paragraph) recovers exact character!
  const shifted = 'PHẦN MỞ ĐẦU ĐẶC BIỆT — ' + chapter;
  const recovered = anchorMod.resolveCharOffsetInText(shifted, idx, snippet);
  assert.equal(shifted.slice(recovered, recovered + 6), 'Poirot');
});

test('Character-anchored stroke keeps exact relative position to its anchored word across Portrait <-> Landscape, margin, spacing & font-size changes', () => {
  // Portrait phone (360x640): word "Poirot" char box at (120, 310), height 20px
  const portraitRect = { left: 114, top: 300, width: 12, height: 20, cx: 120, cy: 310 };
  // User draws a small checkmark / note starting (-10, -8) to (+32, +6) relative to "Poirot"
  const drawnPx = [
    [110, 302, 0.55],
    [130, 314, 0.6],
    [152, 316, 0.58],
  ];

  const anchor = anchorMod.buildCharAnchorData({
    chapterIndex: 2,
    charOffset: 412,
    snippet: 'Hercule Poirot bước',
    wordText: 'Poirot',
    anchorRect: portraitRect,
    pointsPx: drawnPx,
    refFontSize: 19,
  });

  assert.equal(anchor.kind, 'textChar');
  assert.equal(anchor.charOffset, 412);
  assert.equal(anchor.wordText, 'Poirot');
  assert.deepEqual(anchor.relPoints[0], [-10, -8, 0.55]);
  assert.deepEqual(anchor.relPoints[2], [32, 6, 0.58]);

  // Rotate to Landscape (840x390), wider margins & larger line-height: "Poirot" moves to (420, 145), same font size (height 20px)
  const landscapeRect = { left: 414, top: 135, width: 12, height: 20, cx: 420, cy: 145 };
  const projLand = anchorMod.projectCharAnchorToNormPoints(anchor, landscapeRect, 840, 390);
  assert.ok(projLand);
  assert.equal(projLand.scale, 1);
  // Check exact pixel position relative to (420, 145): point 0 -> (410, 137), point 2 -> (452, 151)
  assert.ok(Math.abs(projLand.points[0][0] * 840 - 410) < 0.2);
  assert.ok(Math.abs(projLand.points[0][1] * 390 - 137) < 0.2);
  assert.ok(Math.abs(projLand.points[2][0] * 840 - 452) < 0.2);
  assert.ok(Math.abs(projLand.points[2][1] * 390 - 151) < 0.2);

  // Increase font size 1.5x (char height 20 -> 30): relative offsets scale smoothly 1.5x around "Poirot"!
  const bigFontRect = { left: 200, top: 200, width: 18, height: 30, cx: 209, cy: 215 };
  const projBig = anchorMod.projectCharAnchorToNormPoints(anchor, bigFontRect, 400, 700);
  assert.ok(projBig);
  assert.equal(projBig.scale, 1.5);
  // point 0: (-10 * 1.5, -8 * 1.5) = (-15, -12) from (209, 215) -> (194, 203)
  assert.ok(Math.abs(projBig.points[0][0] * 400 - 194) < 0.2);
  assert.ok(Math.abs(projBig.points[0][1] * 700 - 203) < 0.2);

  // Wide margin doodle when margin collapses to 4px: clamps horizontally so note stays visible while preserving exact Y!
  const marginAnchor = anchorMod.buildCharAnchorData({
    chapterIndex: 2,
    charOffset: 100,
    anchorRect: { left: 80, top: 200, width: 10, height: 20, cx: 85, cy: 210 },
    pointsPx: [
      [12, 206, 0.5],
      [36, 214, 0.5],
    ],
  });
  const narrowRect = { left: 8, top: 240, width: 10, height: 20, cx: 13, cy: 250 };
  const projNarrow = anchorMod.projectCharAnchorToNormPoints(marginAnchor, narrowRect, 360, 640);
  assert.ok(projNarrow.boundsPx.minX >= 7.5, 'Off-edge margin note should clamp minimally into viewport');
  assert.ok(Math.abs(projNarrow.points[0][1] * 640 - 246) < 0.2, 'Vertical alignment to anchored line must stay exact');
});

test('Multi-word highlighter textSpan splits cleanly across 2 wrapped lines after narrowing margins or rotating', () => {
  const spanAnchor = anchorMod.buildSpanAnchorData({
    chapterIndex: 1,
    startCharOffset: 50,
    endCharOffset: 88,
    snippet: 'The secret',
    endSnippet: 'the library',
    wordText: 'The secret passage led to the library',
    startRect: { left: 40, top: 100, right: 50, width: 10, height: 20 },
    endRect: { left: 310, top: 100, right: 320, width: 10, height: 20 },
    pointsPx: [
      [40, 110, 0.55],
      [320, 110, 0.55],
    ],
    refFontSize: 19,
  });

  assert.equal(spanAnchor.kind, 'textSpan');
  assert.equal(spanAnchor.charOffset, 50);
  assert.equal(spanAnchor.endCharOffset, 88);

  // After rotating to narrow Portrait, the highlighted phrase wraps across TWO lines:
  const wrappedRects = [
    { left: 24, top: 180, width: 140, height: 20 },
    { left: 164, top: 180, width: 110, height: 20 }, // same line fragment -> merges!
    { left: 24, top: 212, width: 130, height: 20 }, // wrapped second line!
  ];
  const subStrokes = anchorMod.projectSpanLineRectsToSubStrokes(spanAnchor, wrappedRects, 360, 640);
  assert.equal(subStrokes.length, 2, 'Should merge same-line fragments and emit 2 clean line highlight strokes');
  // Line 1 spans ~24..274 at y=190
  assert.ok(Math.abs(subStrokes[0][0][0] * 360 - 24) < 0.5);
  assert.ok(Math.abs(subStrokes[0][1][0] * 360 - 274) < 0.5);
  assert.ok(Math.abs(subStrokes[0][0][1] * 640 - 190) < 0.5);
  // Line 2 spans ~24..154 at y=222
  assert.ok(Math.abs(subStrokes[1][0][0] * 360 - 24) < 0.5);
  assert.ok(Math.abs(subStrokes[1][1][0] * 360 - 154) < 0.5);
  assert.ok(Math.abs(subStrokes[1][0][1] * 640 - 222) < 0.5);
});

test('computePaginatedPageAndShift is 100% invariant across mid-slide transition states', () => {
  const stride = 400;
  const maskLeft = 20;
  // Character belongs to Page 2 at local offset x=55 inside Page 2 (settled stage X = 20 + 55 = 75)
  for (const liveSlidePage of [1.0, 1.35, 1.75, 2.0]) {
    const contentLeft = maskLeft - liveSlidePage * stride;
    const charLiveX = contentLeft + 2 * stride + 55;
    const res = anchorMod.computePaginatedPageAndShift(charLiveX, contentLeft, stride, maskLeft);
    assert.equal(res.charPage, 2);
    assert.ok(Math.abs(charLiveX + res.shiftX - 75) < 0.001);
  }
});

test('PDF box anchor locks ink strokes proportionally inside .pdf-page-wrap across rotation', () => {
  const portraitPdfBox = { left: 10, top: 60, width: 340, height: 480 };
  const pdfAnchor = anchorMod.buildPdfAnchorData({
    chapterIndex: 4,
    pdfBoxRect: portraitPdfBox,
    pointsPx: [
      [180, 300, 0.52], // exact center of PDF page: (0.5, 0.5)
    ],
  });
  assert.equal(pdfAnchor.kind, 'pdfPage');
  assert.deepEqual(pdfAnchor.relBoxPoints[0], [0.5, 0.5, 0.52]);

  // Landscape tablet: PDF page shrinks vertically and centers horizontally at left=290, top=15, 260x368
  const landscapePdfBox = { left: 290, top: 15, width: 260, height: 368 };
  const proj = anchorMod.projectPdfAnchorToNormPoints(pdfAnchor, landscapePdfBox, 840, 398);
  assert.ok(proj);
  // Center of landscapePdfBox = (420, 199)
  assert.ok(Math.abs(proj.points[0][0] * 840 - 420) < 0.3);
  assert.ok(Math.abs(proj.points[0][1] * 398 - 199) < 0.3);
});

test('mergeChapterAnchoredStrokes updates only visible page strokes while preserving strokes on other pages', () => {
  const p1a = { id: 's1', anchor: { kind: 'textChar', charOffset: 20 } };
  const p1b = { id: 's2', anchor: { kind: 'textChar', charOffset: 45 } };
  const p4a = { id: 's3', anchor: { kind: 'textChar', charOffset: 900 } };
  const p4b = { id: 's4', anchor: { kind: 'textChar', charOffset: 950 } };
  const p4New = { id: 's5', anchor: { kind: 'textChar', charOffset: 980 }, _liveSubStrokes: [[0, 0]], _renderScale: 1.2 };

  // User was viewing Page 4 (saw s3, s4), erased s3, kept s4, and drew s5
  const merged = anchorMod.mergeChapterAnchoredStrokes([p1a, p1b, p4a, p4b], new Set(['s3', 's4']), [p4b, p4New]);
  const ids = merged.map((s: any) => s.id);
  assert.deepEqual(ids, ['s1', 's2', 's4', 's5']);
  const savedNew = merged.find((s: any) => s.id === 's5');
  assert.equal('_liveSubStrokes' in savedNew, false, 'Transient render fields must be stripped before persistence');
  assert.equal('_renderScale' in savedNew, false);
});

test('HTML, Service Worker v61, reader.js, ink-canvas.js & app.js are wired for text-anchored reading & ink', () => {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  const swJs = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');
  const readerJs = fs.readFileSync(path.join(rootDir, 'public/js/reader.js'), 'utf8');
  const inkJs = fs.readFileSync(path.join(rootDir, 'public/js/ink-canvas.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(rootDir, 'public/js/app.js'), 'utf8');

  assert.ok(indexHtml.indexOf('./js/text-anchor.js') > 0);
  assert.ok(indexHtml.indexOf('./js/text-anchor.js') < indexHtml.indexOf('./js/ink-canvas.js'));
  assert.ok(indexHtml.indexOf('./js/text-anchor.js') < indexHtml.indexOf('./js/reader.js'));

  assert.ok(swJs.includes('./js/text-anchor.js'));
  const swVer = swJs.match(/paperink-shell-v(\d+)/);
  assert.ok(swVer && Number(swVer[1]) >= 61, 'Expected Service Worker cache >= paperink-shell-v61');

  assert.match(readerJs, /pinReadingAnchorForReflow\(/);
  assert.match(readerJs, /anchorCharOffset/);
  assert.match(readerJs, /getInkViewContext\(/);
  assert.match(readerJs, /onScrollRepositionInk/);

  assert.match(inkJs, /captureAnchorForStroke\(/);
  assert.match(inkJs, /reprojectAnchoredStrokes\(/);
  assert.match(inkJs, /projectStrokesForTargetPage\(/);

  assert.match(appJs, /pinReadingAnchorForReflow/);
  assert.match(appJs, /_anchored/);
  assert.match(appJs, /scheduleScrollReproject/);
});
