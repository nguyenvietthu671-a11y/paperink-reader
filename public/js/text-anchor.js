(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PaperInkTextAnchor = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ANCHOR_VERSION = 1;

  function round2(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100) / 100;
  }

  function round4(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 10000) / 10000;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // ==================== PURE MATHEMATICAL HELPERS (UNIT-TESTABLE IN NODE & BROWSER) ====================

  /**
   * Builds a compact snippet around `charOffset` inside `fullText` for drift-resistant re-locking.
   */
  function extractSnippetAround(fullText, charOffset, radius = 8) {
    const txt = String(fullText || '');
    if (!txt) return '';
    const idx = clamp(Math.floor(Number(charOffset) || 0), 0, Math.max(0, txt.length - 1));
    const start = Math.max(0, idx - radius);
    const end = Math.min(txt.length, idx + radius + 1);
    return txt.slice(start, end);
  }

  /**
   * Extracts the surrounding word at `charOffset` for human-readable note previews.
   */
  function extractWordAround(fullText, charOffset) {
    const txt = String(fullText || '');
    if (!txt) return '';
    let idx = clamp(Math.floor(Number(charOffset) || 0), 0, Math.max(0, txt.length - 1));
    if (/\s/.test(txt[idx])) {
      let fwd = idx;
      while (fwd < txt.length && /\s/.test(txt[fwd]) && fwd - idx < 16) fwd++;
      if (fwd < txt.length && !/\s/.test(txt[fwd])) idx = fwd;
    }
    let lo = idx;
    let hi = idx + 1;
    while (lo > 0 && !/\s/.test(txt[lo - 1]) && idx - lo < 24) lo--;
    while (hi < txt.length && !/\s/.test(txt[hi]) && hi - idx < 24) hi++;
    return txt.slice(lo, hi).trim();
  }

  /**
   * Resolves a saved `charOffset` + optional `snippet` inside `fullText`.
   * If `fullText` still matches at `charOffset`, returns `charOffset` immediately;
   * otherwise searches nearby (+/- 400 chars) for the snippet to recover from minor markup diffs.
   */
  function resolveCharOffsetInText(fullText, savedOffset, snippet = '') {
    const txt = String(fullText || '');
    if (!txt.length) return -1;
    const raw = Math.floor(Number(savedOffset));
    const clamped = Number.isFinite(raw) ? clamp(raw, 0, txt.length - 1) : 0;

    if (snippet && snippet.length >= 3) {
      const midInSnippet = Math.min(snippet.length - 1, Math.floor(snippet.length / 2));
      const directStart = clamped - midInSnippet;
      if (
        directStart >= 0 &&
        directStart + snippet.length <= txt.length &&
        txt.slice(directStart, directStart + snippet.length) === snippet
      ) {
        return clamped;
      }
      const winStart = Math.max(0, clamped - 400);
      const winEnd = Math.min(txt.length, clamped + 400);
      const found = txt.indexOf(snippet, winStart);
      if (found >= 0 && found < winEnd) {
        return clamp(found + midInSnippet, 0, txt.length - 1);
      }
      // Try shorter 6-char core around center of snippet
      const coreStart = Math.max(0, midInSnippet - 3);
      const core = snippet.slice(coreStart, coreStart + 6).trim();
      if (core.length >= 3) {
        const coreFound = txt.indexOf(core, winStart);
        if (coreFound >= 0 && coreFound < winEnd) {
          return clamp(coreFound + Math.min(core.length - 1, midInSnippet - coreStart), 0, txt.length - 1);
        }
      }
    }
    return clamped;
  }

  /**
   * Given a stroke's points in stage CSS px (`pointsPx = [[px, py, pressure], ...]`)
   * and an anchor character box in stage CSS px (`{ left, top, width, height, cx, cy }`),
   * computes relative offsets from the character center so the stroke stays locked to that
   * exact character across orientation, margin, spacing, font-size, and scroll/page changes.
   */
  function buildCharAnchorData({
    chapterIndex = 0,
    charOffset,
    snippet = '',
    wordText = '',
    anchorRect,
    pointsPx = [],
    refFontSize = 19,
  }) {
    if (!anchorRect || !Array.isArray(pointsPx) || !pointsPx.length) return null;
    const cx = Number.isFinite(anchorRect.cx)
      ? anchorRect.cx
      : anchorRect.left + (anchorRect.width || 0) * 0.5;
    const cy = Number.isFinite(anchorRect.cy)
      ? anchorRect.cy
      : anchorRect.top + (anchorRect.height || 0) * 0.5;
    const refCharH = Math.max(8, round2(anchorRect.height || refFontSize || 20));

    const relPoints = pointsPx.map((pt) => [
      round2(pt[0] - cx),
      round2(pt[1] - cy),
      round2(pt[2] ?? 0.52),
    ]);

    return {
      v: ANCHOR_VERSION,
      kind: 'textChar',
      chapterIndex: Math.max(0, Math.round(Number(chapterIndex) || 0)),
      charOffset: Math.max(0, Math.round(Number(charOffset) || 0)),
      snippet: String(snippet || '').slice(0, 24),
      wordText: String(wordText || '').slice(0, 32),
      refCharH,
      refFontSize: round2(refFontSize || 19),
      relPoints,
    };
  }

  /**
   * Projects a `textChar` anchor back onto stage normalized coordinates `[nx, ny, pressure]`
   * given the anchor character's live stage CSS rect (`curRect`) and stage dimensions (`W, H`).
   * Preserves exact relative offsets (and scales smoothly when font size changes).
   * Applies minimal horizontal clamping ONLY if the entire stroke would fall outside `[0, W]`.
   */
  function projectCharAnchorToNormPoints(anchor, curRect, W, H, opts = {}) {
    if (!anchor || !Array.isArray(anchor.relPoints) || !anchor.relPoints.length || !curRect) {
      return null;
    }
    const safeW = Math.max(1, Number(W) || 1);
    const safeH = Math.max(1, Number(H) || 1);
    const cx = Number.isFinite(curRect.cx) ? curRect.cx : curRect.left + (curRect.width || 0) * 0.5;
    const cy = Number.isFinite(curRect.cy) ? curRect.cy : curRect.top + (curRect.height || 0) * 0.5;
    const refH = Math.max(8, Number(anchor.refCharH) || 20);
    const curH = Math.max(8, Number(curRect.height) || refH);
    const scale = clamp(curH / refH, 0.7, 1.75);

    const rawPts = anchor.relPoints.map((rp) => [
      cx + rp[0] * scale,
      cy + rp[1] * scale,
      rp[2] ?? 0.52,
    ]);

    // Check bounding box — only gently clamp horizontally if a margin note went completely off-edge
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < rawPts.length; i++) {
      const x = rawPts[i][0];
      const y = rawPts[i][1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    let shiftX = 0;
    const clampEdge = opts.clampOffEdge !== false;
    if (clampEdge) {
      if (maxX < 8) {
        shiftX = 8 - minX;
      } else if (minX > safeW - 8) {
        shiftX = safeW - 8 - maxX;
      }
    }

    const normPoints = rawPts.map((p) => [
      round4((p[0] + shiftX) / safeW),
      round4(p[1] / safeH),
      p[2],
    ]);

    return {
      points: normPoints,
      scale,
      boundsPx: {
        minX: minX + shiftX,
        maxX: maxX + shiftX,
        minY,
        maxY,
      },
    };
  }

  /**
   * Builds a `textSpan` anchor for horizontal highlighters / underlines spanning from
   * `startCharOffset` to `endCharOffset`, so if the line wraps across 2+ lines or a page
   * boundary after rotating or changing margins/spacing, every highlighted word stays covered!
   */
  function buildSpanAnchorData({
    chapterIndex = 0,
    startCharOffset,
    endCharOffset,
    snippet = '',
    endSnippet = '',
    wordText = '',
    startRect,
    endRect,
    pointsPx = [],
    refFontSize = 19,
  }) {
    if (!startRect || !endRect || !pointsPx.length) return null;
    const lo = Math.max(0, Math.round(Math.min(startCharOffset, endCharOffset)));
    const hi = Math.max(lo, Math.round(Math.max(startCharOffset, endCharOffset)));
    const refCharH = Math.max(8, round2((startRect.height + endRect.height) * 0.5 || refFontSize || 20));
    const startCy = startRect.top + (startRect.height || refCharH) * 0.5;
    const avgY = pointsPx.reduce((acc, p) => acc + p[1], 0) / pointsPx.length;
    const dyRatio = clamp((avgY - startCy) / refCharH, -0.85, 0.85);

    const pFirst = pointsPx[0];
    const pLast = pointsPx[pointsPx.length - 1];
    const leftMostX = Math.min(pFirst[0], pLast[0]);
    const rightMostX = Math.max(pFirst[0], pLast[0]);
    const startLeft = Math.min(startRect.left, endRect.left);
    const endRight = Math.max(startRect.right ?? startRect.left + startRect.width, endRect.right ?? endRect.left + endRect.width);

    // Also include single-char fallback `relPoints` in case range resolution ever degenerates
    const fallback = buildCharAnchorData({
      chapterIndex,
      charOffset: lo,
      snippet,
      wordText,
      anchorRect: startRect,
      pointsPx,
      refFontSize,
    });

    return {
      v: ANCHOR_VERSION,
      kind: 'textSpan',
      chapterIndex: Math.max(0, Math.round(Number(chapterIndex) || 0)),
      charOffset: lo,
      endCharOffset: hi,
      snippet: String(snippet || '').slice(0, 24),
      endSnippet: String(endSnippet || '').slice(0, 24),
      wordText: String(wordText || '').slice(0, 48),
      refCharH,
      refFontSize: round2(refFontSize || 19),
      dyRatio: round4(dyRatio),
      startEdgeDx: round2(clamp(leftMostX - startLeft, -18, 18)),
      endEdgeDx: round2(clamp(rightMostX - endRight, -18, 18)),
      relPoints: fallback ? fallback.relPoints : [],
    };
  }

  /**
   * Projects a `textSpan` anchor's DOM line rectangles (already transformed into stage CSS px
   * for the target page/viewport) into one or more normalized horizontal sub-strokes!
   */
  function projectSpanLineRectsToSubStrokes(anchor, lineRectsPx, W, H) {
    if (!anchor || !Array.isArray(lineRectsPx) || !lineRectsPx.length) return [];
    const safeW = Math.max(1, Number(W) || 1);
    const safeH = Math.max(1, Number(H) || 1);
    const dyRatio = Number.isFinite(anchor.dyRatio) ? anchor.dyRatio : 0;
    const startDx = Number.isFinite(anchor.startEdgeDx) ? anchor.startEdgeDx : 0;
    const endDx = Number.isFinite(anchor.endEdgeDx) ? anchor.endEdgeDx : 0;

    // Merge adjacent/overlapping rects on the same visual line
    const merged = [];
    const sorted = lineRectsPx
      .filter((r) => r && r.width > 0.5 && r.height >= 4)
      .slice()
      .sort((a, b) => a.top - b.top || a.left - b.left);

    for (const r of sorted) {
      const rRight = r.right != null ? r.right : r.left + r.width;
      const rBottom = r.bottom != null ? r.bottom : r.top + r.height;
      const rCy = (r.top + rBottom) * 0.5;
      const prev = merged[merged.length - 1];
      if (prev && Math.abs(rCy - prev.cy) <= Math.max(prev.height, r.height) * 0.55 && r.left <= prev.right + 14) {
        prev.left = Math.min(prev.left, r.left);
        prev.right = Math.max(prev.right, rRight);
        prev.top = Math.min(prev.top, r.top);
        prev.bottom = Math.max(prev.bottom, rBottom);
        prev.height = prev.bottom - prev.top;
        prev.cy = (prev.top + prev.bottom) * 0.5;
      } else {
        merged.push({
          left: r.left,
          right: rRight,
          top: r.top,
          bottom: rBottom,
          height: rBottom - r.top,
          cy: rCy,
        });
      }
    }

    const total = merged.length;
    return merged.map((line, idx) => {
      const x1 = idx === 0 ? line.left + startDx : line.left;
      const x2 = idx === total - 1 ? line.right + endDx : line.right;
      const y = line.cy + dyRatio * line.height;
      const p1 = [round4(x1 / safeW), round4(y / safeH), 0.55];
      const p2 = [round4(Math.max(x1 + 2, x2) / safeW), round4(y / safeH), 0.55];
      return [p1, p2];
    });
  }

  /**
   * Builds and projects PDF page-box anchors so notes on PDF pages remain locked
   * to the exact coordinates inside `.pdf-page-wrap` across portrait/landscape rotation.
   */
  function buildPdfAnchorData({ chapterIndex = 0, pdfBoxRect, pointsPx = [] }) {
    if (!pdfBoxRect || pdfBoxRect.width < 10 || pdfBoxRect.height < 10 || !pointsPx.length) {
      return null;
    }
    const relBoxPoints = pointsPx.map((pt) => [
      round4((pt[0] - pdfBoxRect.left) / pdfBoxRect.width),
      round4((pt[1] - pdfBoxRect.top) / pdfBoxRect.height),
      round2(pt[2] ?? 0.52),
    ]);
    return {
      v: ANCHOR_VERSION,
      kind: 'pdfPage',
      chapterIndex: Math.max(0, Math.round(Number(chapterIndex) || 0)),
      refBoxW: round2(pdfBoxRect.width),
      refBoxH: round2(pdfBoxRect.height),
      relBoxPoints,
    };
  }

  function projectPdfAnchorToNormPoints(anchor, curPdfBoxRect, W, H) {
    if (!anchor || !Array.isArray(anchor.relBoxPoints) || !curPdfBoxRect) return null;
    const safeW = Math.max(1, Number(W) || 1);
    const safeH = Math.max(1, Number(H) || 1);
    const scale = clamp(
      curPdfBoxRect.width / Math.max(10, Number(anchor.refBoxW) || curPdfBoxRect.width),
      0.5,
      2.5
    );
    const points = anchor.relBoxPoints.map((rp) => [
      round4((curPdfBoxRect.left + rp[0] * curPdfBoxRect.width) / safeW),
      round4((curPdfBoxRect.top + rp[1] * curPdfBoxRect.height) / safeH),
      rp[2] ?? 0.52,
    ]);
    return { points, scale };
  }

  /**
   * Computes which paginated column index a character belongs to, and the horizontal
   * delta needed to map its live stage-space rect into its exact settled position inside
   * `targetPageIdx` (100% invariant to mid-transition CSS slide/curl transforms!).
   */
  function computePaginatedPageAndShift(
    charCxStage,
    contentLeftStage,
    stride,
    maskLeftStage = 0
  ) {
    const safeStride = Math.max(1, Number(stride) || 1);
    const relFromContent = charCxStage - contentLeftStage;
    const charPage = Math.max(0, Math.floor(relFromContent / safeStride));
    // Settled stage X for any point on `charPage` is: maskLeftStage + (x - contentLeftStage) - charPage * stride
    // => delta from live `x` is: maskLeftStage - contentLeftStage - charPage * stride
    const shiftX = maskLeftStage - contentLeftStage - charPage * safeStride;
    return { charPage, shiftX };
  }

  /**
   * Merges edited strokes for the current visible page/viewport back into a chapter's
   * unified `ch{N}_anchored` stroke array without disturbing strokes on other pages!
   */
  function mergeChapterAnchoredStrokes(existingChapterStrokes, visibleOriginalIds, currentVisibleAnchoredStrokes) {
    const removedOrEdited = visibleOriginalIds instanceof Set ? visibleOriginalIds : new Set(visibleOriginalIds || []);
    const survivingIds = new Set(
      (currentVisibleAnchoredStrokes || []).map((s) => s && s.id).filter(Boolean)
    );
    const out = [];
    for (const st of existingChapterStrokes || []) {
      if (!st || !st.id) continue;
      if (removedOrEdited.has(st.id) || survivingIds.has(st.id)) continue;
      out.push(st);
    }
    for (const st of currentVisibleAnchoredStrokes || []) {
      if (!st || !st.anchor) continue;
      // Strip transient render-only properties before persisting
      const { _liveSubStrokes, _renderScale, _isAnchoredVisible, ...clean } = st;
      out.push(clean);
    }
    return out;
  }

  // ==================== DOM TEXT INDEX & LIVE PROJECTION (BROWSER) ====================

  class ChapterTextIndex {
    constructor(rootEl) {
      this.rootEl = rootEl;
      this.nodes = [];
      this.nodeStartMap = new WeakMap();
      this.fullText = '';
      this.totalChars = 0;
      if (rootEl && typeof document !== 'undefined') {
        this.rebuild();
      }
    }

    rebuild() {
      this.nodes = [];
      this.nodeStartMap = new WeakMap();
      if (!this.rootEl || typeof document === 'undefined') {
        this.fullText = '';
        this.totalChars = 0;
        return;
      }
      const walker = document.createTreeWalker(this.rootEl, NodeFilter.SHOW_TEXT, null);
      const parts = [];
      let offset = 0;
      let node;
      while ((node = walker.nextNode())) {
        const val = node.nodeValue || '';
        if (!val.length) continue;
        this.nodeStartMap.set(node, offset);
        this.nodes.push({ node, start: offset, end: offset + val.length, len: val.length });
        parts.push(val);
        offset += val.length;
      }
      this.fullText = parts.join('');
      this.totalChars = offset;
    }

    getGlobalOffset(textNode, localOffset = 0) {
      if (!textNode) return -1;
      const base = this.nodeStartMap.get(textNode);
      if (base === undefined) return -1;
      const len = (textNode.nodeValue || '').length;
      return base + clamp(localOffset, 0, Math.max(0, len - 1));
    }

    locateOffset(globalOffset) {
      if (!this.nodes.length || this.totalChars <= 0) return null;
      const target = clamp(Math.floor(Number(globalOffset) || 0), 0, this.totalChars - 1);
      let lo = 0;
      let hi = this.nodes.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const entry = this.nodes[mid];
        if (target < entry.start) hi = mid - 1;
        else if (target >= entry.end) lo = mid + 1;
        else return { node: entry.node, localOffset: target - entry.start, globalOffset: target };
      }
      const last = this.nodes[this.nodes.length - 1];
      return { node: last.node, localOffset: Math.max(0, last.len - 1), globalOffset: this.totalChars - 1 };
    }

    getCharClientRect(globalOffset, snippet = '') {
      if (!this.nodes.length || typeof document === 'undefined') return null;
      const resolved = resolveCharOffsetInText(this.fullText, globalOffset, snippet);
      if (resolved < 0) return null;

      // Advance to nearest non-whitespace character if resolved offset landed on whitespace
      let pick = resolved;
      if (/\s/.test(this.fullText[pick] || '')) {
        for (let d = 1; d <= 12; d++) {
          if (pick + d < this.totalChars && /\S/.test(this.fullText[pick + d])) {
            pick = pick + d;
            break;
          }
          if (pick - d >= 0 && /\S/.test(this.fullText[pick - d])) {
            pick = pick - d;
            break;
          }
        }
      }

      const loc = this.locateOffset(pick);
      if (!loc || !loc.node || !loc.node.isConnected) return null;
      try {
        const range = document.createRange();
        const maxLocal = Math.max(0, (loc.node.nodeValue || '').length);
        const start = clamp(loc.localOffset, 0, Math.max(0, maxLocal - 1));
        const end = Math.min(maxLocal, start + 1);
        if (end <= start) return null;
        range.setStart(loc.node, start);
        range.setEnd(loc.node, end);
        const rects = range.getClientRects();
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (r.width > 0.2 || r.height > 2) return r;
        }
        const br = range.getBoundingClientRect();
        return br && (br.width > 0.2 || br.height > 2) ? br : null;
      } catch (_) {
        return null;
      }
    }

    getSpanClientRects(startOffset, endOffset, startSnippet = '', endSnippet = '') {
      if (!this.nodes.length || typeof document === 'undefined') return [];
      const rStart = resolveCharOffsetInText(this.fullText, startOffset, startSnippet);
      const rEnd = resolveCharOffsetInText(this.fullText, endOffset, endSnippet);
      if (rStart < 0 || rEnd < 0) return [];
      const lo = Math.min(rStart, rEnd);
      const hi = Math.max(rStart, rEnd);
      const locA = this.locateOffset(lo);
      const locB = this.locateOffset(hi);
      if (!locA || !locB || !locA.node.isConnected || !locB.node.isConnected) return [];
      try {
        const range = document.createRange();
        range.setStart(locA.node, locA.localOffset);
        const endLen = (locB.node.nodeValue || '').length;
        range.setEnd(locB.node, Math.min(endLen, locB.localOffset + 1));
        return Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height >= 4);
      } catch (_) {
        return [];
      }
    }
  }

  function clientRectToStageRect(r, metrics) {
    const left = (r.left - metrics.left) / metrics.scaleX;
    const top = (r.top - metrics.top) / metrics.scaleY;
    const width = r.width / metrics.scaleX;
    const height = r.height / metrics.scaleY;
    return {
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      cx: left + width * 0.5,
      cy: top + height * 0.5,
    };
  }

  function withInkPointerEventsDisabled(fn) {
    const cv = typeof document !== 'undefined' ? document.getElementById('ink-canvas') : null;
    const lcv = typeof document !== 'undefined' ? document.getElementById('ink-live-canvas') : null;
    const prevCv = cv ? [cv.style.getPropertyValue('pointer-events'), cv.style.getPropertyPriority('pointer-events')] : null;
    const prevLcv = lcv ? [lcv.style.getPropertyValue('pointer-events'), lcv.style.getPropertyPriority('pointer-events')] : null;
    if (cv) cv.style.setProperty('pointer-events', 'none', 'important');
    if (lcv) lcv.style.setProperty('pointer-events', 'none', 'important');
    try {
      return fn();
    } finally {
      if (cv && prevCv) {
        if (prevCv[0]) cv.style.setProperty('pointer-events', prevCv[0], prevCv[1]);
        else cv.style.removeProperty('pointer-events');
      }
      if (lcv && prevLcv) {
        if (prevLcv[0]) lcv.style.setProperty('pointer-events', prevLcv[0], prevLcv[1]);
        else lcv.style.removeProperty('pointer-events');
      }
    }
  }

  function caretHitCharAtClient(textIndex, contentEl, clientX, clientY, maskRect, metrics) {
    let range = null;
    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(clientX, clientY);
    } else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(clientX, clientY);
      if (pos) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
        range.collapse(true);
      }
    }
    if (!range) return null;
    const node = range.startContainer;
    if (!node || node.nodeType !== 3 || !contentEl.contains(node)) return null;
    const txt = node.nodeValue || '';
    if (!txt) return null;

    const candidates = [range.startOffset, range.startOffset - 1, range.startOffset + 1];
    for (const localIdx of candidates) {
      if (localIdx < 0 || localIdx >= txt.length) continue;
      if (!/\S/.test(txt[localIdx])) continue;
      const gOff = textIndex.getGlobalOffset(node, localIdx);
      if (gOff < 0) continue;
      const cr = document.createRange();
      cr.setStart(node, localIdx);
      cr.setEnd(node, localIdx + 1);
      const r = cr.getClientRects()[0] || cr.getBoundingClientRect();
      if (!r || (r.width <= 0.2 && r.height <= 2)) continue;
      // Ensure the hit character is actually visible inside the active page-mask!
      if (maskRect) {
        const rCx = (r.left + r.right) * 0.5;
        const rCy = (r.top + r.bottom) * 0.5;
        if (
          rCx < maskRect.left - 8 ||
          rCx > maskRect.right + 8 ||
          rCy < maskRect.top - 8 ||
          rCy > maskRect.bottom + 8
        ) {
          continue;
        }
      }
      return {
        charOffset: gOff,
        clientRect: r,
        stageRect: metrics ? clientRectToStageRect(r, metrics) : null,
      };
    }
    return null;
  }

  /**
   * Finds the nearest visible text character inside `contentEl` (within `maskEl` viewport)
   * to a given stage CSS pixel point `(targetPx, targetPy)`.
   * Handles direct hits on text, margin notes, and whitespace gaps between paragraphs.
   */
  function findNearestVisibleChar(textIndex, contentEl, maskEl, stageMetrics, targetPx, targetPy) {
    if (!textIndex || !textIndex.totalChars || !contentEl || !maskEl || !stageMetrics) return null;
    const maskRect = maskEl.getBoundingClientRect();
    const targetClientX = stageMetrics.left + targetPx * stageMetrics.scaleX;
    const targetClientY = stageMetrics.top + targetPy * stageMetrics.scaleY;

    return withInkPointerEventsDisabled(() => {
      const seenOffsets = new Set();
      let best = null;
      let bestDistSq = Infinity;

      const consider = (hit) => {
        if (!hit || seenOffsets.has(hit.charOffset) || !hit.stageRect) return;
        seenOffsets.add(hit.charOffset);
        const dx = hit.stageRect.cx - targetPx;
        const dy = hit.stageRect.cy - targetPy;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = hit;
        }
      };

      // 1. Direct caret probe right at pointer point
      const direct = caretHitCharAtClient(textIndex, contentEl, targetClientX, targetClientY, maskRect, stageMetrics);
      if (direct) {
        consider(direct);
        if (bestDistSq <= 16 * 16) return best;
      }

      // 2. Same-line horizontal probes & nearby vertical line probes (catches left/right margins & paragraph gaps!)
      const clampedY = clamp(targetClientY, maskRect.top + 8, maskRect.bottom - 8);
      const xProbes = [
        clamp(targetClientX, maskRect.left + 8, maskRect.right - 8),
        maskRect.left + 14,
        maskRect.left + maskRect.width * 0.25,
        maskRect.left + maskRect.width * 0.5,
        maskRect.left + maskRect.width * 0.75,
        maskRect.right - 14,
      ];
      const yOffsets = [0, -18, 18, -38, 38, -68, 68];

      for (let yi = 0; yi < yOffsets.length; yi++) {
        const py = clamp(clampedY + yOffsets[yi], maskRect.top + 6, maskRect.bottom - 6);
        for (let xi = 0; xi < xProbes.length; xi++) {
          const hit = caretHitCharAtClient(textIndex, contentEl, xProbes[xi], py, maskRect, stageMetrics);
          consider(hit);
        }
        if (best && bestDistSq <= 55 * 55 && yi >= 2) break;
      }

      if (best) return best;

      // 3. Guaranteed fallback: find any visible text node intersecting maskRect
      for (let i = 0; i < textIndex.nodes.length; i++) {
        const entry = textIndex.nodes[i];
        const m = entry.node.nodeValue.match(/\S/);
        if (!m) continue;
        const gOff = entry.start + m.index;
        const r = textIndex.getCharClientRect(gOff);
        if (!r) continue;
        const rCx = (r.left + r.right) * 0.5;
        const rCy = (r.top + r.bottom) * 0.5;
        if (
          rCx >= maskRect.left - 4 &&
          rCx <= maskRect.right + 4 &&
          rCy >= maskRect.top - 4 &&
          rCy <= maskRect.bottom + 4
        ) {
          consider({
            charOffset: gOff,
            clientRect: r,
            stageRect: clientRectToStageRect(r, stageMetrics),
          });
        }
      }

      return best;
    });
  }

  /**
   * Captures the top-left visible reading character inside `maskEl` so reading position
   * survives orientation change, horizontal <-> vertical scroll, margins, spacing & font changes!
   */
  function captureReadingAnchor(textIndex, contentEl, maskEl, chapterIndex = 0) {
    if (!textIndex || !textIndex.totalChars || !contentEl || !maskEl) return null;
    const maskRect = maskEl.getBoundingClientRect();
    if (maskRect.width < 10 || maskRect.height < 10) return null;

    return withInkPointerEventsDisabled(() => {
      const yOffsets = [10, 24, 42, 66, 96, 130];
      const xFracs = [0.04, 0.14, 0.28, 0.48, 0.72];

      for (let yi = 0; yi < yOffsets.length; yi++) {
        const py = maskRect.top + yOffsets[yi];
        if (py >= maskRect.bottom - 4) break;
        for (let xi = 0; xi < xFracs.length; xi++) {
          const px = maskRect.left + Math.max(8, maskRect.width * xFracs[xi]);
          const hit = caretHitCharAtClient(textIndex, contentEl, px, py, maskRect, null);
          if (hit) {
            return {
              chapterIndex,
              charOffset: hit.charOffset,
              snippet: extractSnippetAround(textIndex.fullText, hit.charOffset, 8),
              wordText: extractWordAround(textIndex.fullText, hit.charOffset),
            };
          }
        }
      }

      // Fallback: walk nodes to find first visible non-whitespace character in viewport
      for (let i = 0; i < textIndex.nodes.length; i++) {
        const entry = textIndex.nodes[i];
        const m = entry.node.nodeValue.match(/\S/);
        if (!m) continue;
        const gOff = entry.start + m.index;
        const r = textIndex.getCharClientRect(gOff);
        if (!r) continue;
        if (
          r.right >= maskRect.left + 2 &&
          r.left <= maskRect.right - 2 &&
          r.bottom >= maskRect.top + 2 &&
          r.top <= maskRect.bottom - 2
        ) {
          return {
            chapterIndex,
            charOffset: gOff,
            snippet: extractSnippetAround(textIndex.fullText, gOff, 8),
            wordText: extractWordAround(textIndex.fullText, gOff),
          };
        }
      }
      return null;
    });
  }

  /**
   * Captures a relative text (or PDF-box) anchor for a freshly drawn or Lasso-transformed stroke.
   */
  function captureStrokeAnchor({
    stroke,
    chapterIndex = 0,
    isPdf = false,
    textIndex = null,
    contentEl = null,
    maskEl = null,
    stageMetrics = null,
    fontSize = 19,
  }) {
    if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length || !stageMetrics) {
      return null;
    }
    const W = Math.max(1, stageMetrics.cssW || stageMetrics.rectW);
    const H = Math.max(1, stageMetrics.cssH || stageMetrics.rectH);
    const pointsPx = stroke.points.map((pt) => [pt[0] * W, pt[1] * H, pt[2] ?? 0.52]);

    // 1. PDF pages: anchor relative to `.pdf-page-wrap` image box
    if (isPdf && contentEl) {
      const wrap = contentEl.querySelector('.pdf-page-wrap');
      if (wrap) {
        const pdfBox = clientRectToStageRect(wrap.getBoundingClientRect(), stageMetrics);
        return buildPdfAnchorData({ chapterIndex, pdfBoxRect: pdfBox, pointsPx });
      }
      return null;
    }

    if (!textIndex || !textIndex.totalChars || !contentEl || !maskEl) return null;

    // 2. For highlighter (or horizontal straight strokes), try span anchoring [startChar .. endChar]
    const firstPx = pointsPx[0];
    const lastPx = pointsPx[pointsPx.length - 1];
    const dxSpan = Math.abs(lastPx[0] - firstPx[0]);
    const dySpan = Math.abs(lastPx[1] - firstPx[1]);
    const isHorizontalHighlight =
      stroke.tool === 'highlighter' && dxSpan >= 18 && dySpan <= Math.max(24, dxSpan * 0.35);

    if (isHorizontalHighlight) {
      const startHit = findNearestVisibleChar(textIndex, contentEl, maskEl, stageMetrics, firstPx[0], firstPx[1]);
      const endHit = findNearestVisibleChar(textIndex, contentEl, maskEl, stageMetrics, lastPx[0], lastPx[1]);
      if (startHit && endHit && startHit.stageRect && endHit.stageRect) {
        const startNear =
          Math.hypot(startHit.stageRect.cx - firstPx[0], startHit.stageRect.cy - firstPx[1]) <= 42;
        const endNear =
          Math.hypot(endHit.stageRect.cx - lastPx[0], endHit.stageRect.cy - lastPx[1]) <= 42;
        if (startNear && endNear && startHit.charOffset !== endHit.charOffset) {
          const lo = Math.min(startHit.charOffset, endHit.charOffset);
          const hi = Math.max(startHit.charOffset, endHit.charOffset);
          const loRect = startHit.charOffset <= endHit.charOffset ? startHit.stageRect : endHit.stageRect;
          const hiRect = startHit.charOffset <= endHit.charOffset ? endHit.stageRect : startHit.stageRect;
          return buildSpanAnchorData({
            chapterIndex,
            startCharOffset: lo,
            endCharOffset: hi,
            snippet: extractSnippetAround(textIndex.fullText, lo, 8),
            endSnippet: extractSnippetAround(textIndex.fullText, hi, 8),
            wordText: textIndex.fullText.slice(lo, Math.min(hi + 1, lo + 40)).replace(/\s+/g, ' ').trim(),
            startRect: loRect,
            endRect: hiRect,
            pointsPx,
            refFontSize: fontSize,
          });
        }
      }
    }

    // 3. Universal single-character relative anchor (handwriting, circles, margin notes, arrows, doodles)
    // Pick midpoint/centroid of stroke to find the closest word/character cleanly
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < pointsPx.length; i++) {
      sumX += pointsPx[i][0];
      sumY += pointsPx[i][1];
    }
    const midX = sumX / pointsPx.length;
    const midY = sumY / pointsPx.length;
    const hit =
      findNearestVisibleChar(textIndex, contentEl, maskEl, stageMetrics, midX, midY) ||
      findNearestVisibleChar(textIndex, contentEl, maskEl, stageMetrics, firstPx[0], firstPx[1]);

    if (!hit || !hit.stageRect) return null;

    return buildCharAnchorData({
      chapterIndex,
      charOffset: hit.charOffset,
      snippet: extractSnippetAround(textIndex.fullText, hit.charOffset, 8),
      wordText: extractWordAround(textIndex.fullText, hit.charOffset),
      anchorRect: hit.stageRect,
      pointsPx,
      refFontSize: fontSize,
    });
  }

  /**
   * Projects an anchored stroke into live stage coordinates for the requested page/viewport.
   * Returns `{ visible: true, stroke }` (with updated normalized `points` and optional `_liveSubStrokes`)
   * or `{ visible: false }` when the anchored text belongs to a different page / off-screen scroll region.
   */
  function projectStrokeForView(stroke, ctx) {
    if (!stroke || !stroke.anchor || !ctx || !ctx.stageMetrics) {
      return { visible: false };
    }
    const a = stroke.anchor;
    const m = ctx.stageMetrics;
    const W = Math.max(1, ctx.width || m.cssW || m.rectW);
    const H = Math.max(1, ctx.height || m.cssH || m.rectH);

    // 1. PDF Page Anchor
    if (a.kind === 'pdfPage') {
      if (a.chapterIndex !== ctx.chapterIndex) return { visible: false };
      const wrap = ctx.contentEl?.querySelector('.pdf-page-wrap');
      if (!wrap) return { visible: false };
      const curBox = clientRectToStageRect(wrap.getBoundingClientRect(), m);
      const proj = projectPdfAnchorToNormPoints(a, curBox, W, H);
      if (!proj) return { visible: false };
      return {
        visible: true,
        stroke: {
          ...stroke,
          points: proj.points,
          _renderScale: proj.scale,
          _liveSubStrokes: null,
        },
      };
    }

    const textIndex = ctx.textIndex;
    if (!textIndex || !textIndex.totalChars) return { visible: false };

    const isScroll = Boolean(ctx.isScrollMode);
    const currentPageIdx = Math.max(0, Number(ctx.currentPage) || 0);
    const targetPageIdx = ctx.targetPage != null ? Math.max(0, Number(ctx.targetPage) || 0) : currentPageIdx;
    const stride = Math.max(1, Number(ctx.stride) || W);
    const contentLeftStage =
      ctx.contentRect != null
        ? (ctx.contentRect.left - m.left) / m.scaleX
        : 0;
    const maskRectStage = ctx.maskRect ? clientRectToStageRect(ctx.maskRect, m) : { left: 0, top: 0, right: W, bottom: H };

    // 2. Multi-word Highlighter Span Anchor (handles line wrapping & page-break splitting!)
    if (a.kind === 'textSpan' && a.endCharOffset > a.charOffset) {
      const clientRects = textIndex.getSpanClientRects(a.charOffset, a.endCharOffset, a.snippet, a.endSnippet);
      if (clientRects.length) {
        const visibleLineRects = [];
        for (const cr of clientRects) {
          const sr = clientRectToStageRect(cr, m);
          if (isScroll) {
            if (sr.bottom >= maskRectStage.top - 40 && sr.top <= maskRectStage.bottom + 40) {
              visibleLineRects.push(sr);
            }
          } else {
            const { charPage, shiftX } = computePaginatedPageAndShift(
              sr.cx,
              contentLeftStage,
              stride,
              maskRectStage.left
            );
            if (charPage === targetPageIdx) {
              visibleLineRects.push({
                ...sr,
                left: sr.left + shiftX,
                right: sr.right + shiftX,
                cx: sr.cx + shiftX,
              });
            }
          }
        }
        if (visibleLineRects.length) {
          const subStrokes = projectSpanLineRectsToSubStrokes(a, visibleLineRects, W, H);
          if (subStrokes.length) {
            const avgH =
              visibleLineRects.reduce((acc, r) => acc + r.height, 0) / visibleLineRects.length;
            const scale = clamp(avgH / Math.max(8, Number(a.refCharH) || avgH), 0.72, 1.65);
            return {
              visible: true,
              stroke: {
                ...stroke,
                points: subStrokes[0],
                _liveSubStrokes: subStrokes.length > 1 ? subStrokes : null,
                _renderScale: scale,
              },
            };
          }
        }
        return { visible: false };
      }
    }

    // 3. Single-Character Relative Anchor (`textChar` or fallback for `textSpan`)
    const charClientRect = textIndex.getCharClientRect(a.charOffset, a.snippet);
    if (!charClientRect) return { visible: false };
    const sr = clientRectToStageRect(charClientRect, m);

    let projectedRect = sr;
    if (!isScroll) {
      const { charPage, shiftX } = computePaginatedPageAndShift(
        sr.cx,
        contentLeftStage,
        stride,
        maskRectStage.left
      );
      if (charPage !== targetPageIdx) {
        return { visible: false };
      }
      projectedRect = {
        ...sr,
        left: sr.left + shiftX,
        right: sr.right + shiftX,
        cx: sr.cx + shiftX,
      };
    }

    const proj = projectCharAnchorToNormPoints(a, projectedRect, W, H, { clampOffEdge: true });
    if (!proj) return { visible: false };

    if (isScroll) {
      // Visibility cull in vertical scroll mode (keep generous 48px buffer around viewport)
      if (proj.boundsPx.maxY < maskRectStage.top - 48 || proj.boundsPx.minY > maskRectStage.bottom + 48) {
        return { visible: false };
      }
    }

    return {
      visible: true,
      stroke: {
        ...stroke,
        points: proj.points,
        _renderScale: proj.scale,
        _liveSubStrokes: null,
      },
    };
  }

  return {
    ANCHOR_VERSION,
    extractSnippetAround,
    extractWordAround,
    resolveCharOffsetInText,
    buildCharAnchorData,
    projectCharAnchorToNormPoints,
    buildSpanAnchorData,
    projectSpanLineRectsToSubStrokes,
    buildPdfAnchorData,
    projectPdfAnchorToNormPoints,
    computePaginatedPageAndShift,
    mergeChapterAnchoredStrokes,
    ChapterTextIndex,
    clientRectToStageRect,
    findNearestVisibleChar,
    captureReadingAnchor,
    captureStrokeAnchor,
    projectStrokeForView,
  };
});
