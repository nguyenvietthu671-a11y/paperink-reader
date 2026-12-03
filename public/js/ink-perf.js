(function (root, factory) {
  const exportsObj = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.PaperInkPerf = exportsObj;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const strokeNormBoundsCache = new WeakMap();

  function quantizeCoord(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    const clamped = num < 0 ? 0 : num > 1 ? 1 : num;
    return Math.round(clamped * 10000) / 10000;
  }

  function quantizePressure(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return 0.52;
    const clamped = num < 0 ? 0 : num > 1 ? 1 : num;
    return Math.round(clamped * 100) / 100;
  }

  function clampInkDpr(rawDpr, maxDpr = 2) {
    const dpr = Number(rawDpr);
    const cap = Math.max(1, Number(maxDpr) || 2);
    if (!Number.isFinite(dpr) || dpr <= 1) return 1;
    return Math.min(dpr, cap);
  }

  function shallowCloneStrokes(strokes) {
    return Array.isArray(strokes) ? strokes.slice() : [];
  }

  function getStrokeNormBounds(stroke) {
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) {
      return null;
    }
    const pts = stroke.points;
    const cached = strokeNormBoundsCache.get(stroke);
    if (cached && cached.len === pts.length && cached.first === pts[0] && cached.last === pts[pts.length - 1]) {
      return cached.bounds;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const x = p[0];
      const y = p[1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const bounds = { minX, minY, maxX, maxY };
    strokeNormBoundsCache.set(stroke, {
      len: pts.length,
      first: pts[0],
      last: pts[pts.length - 1],
      bounds,
    });
    return bounds;
  }

  function pointHitsStrokeBoundsPx(px, py, stroke, W, H, radiusPx = 18) {
    const b = getStrokeNormBounds(stroke);
    if (!b) return false;
    const pad = Math.max(4, Number(radiusPx) || 18);
    const minX = b.minX * W - pad;
    const maxX = b.maxX * W + pad;
    if (px < minX || px > maxX) return false;
    const minY = b.minY * H - pad;
    const maxY = b.maxY * H + pad;
    return py >= minY && py <= maxY;
  }

  function shouldAppendInkPoint(lastPt, nx, ny, W, H, minDistPx = 1.5) {
    if (!lastPt) return true;
    const dx = (nx - lastPt[0]) * W;
    const dy = (ny - lastPt[1]) * H;
    return dx * dx + dy * dy >= minDistPx * minDistPx;
  }

  function buildStageMetrics(rect, clientWidth, clientHeight) {
    const rW = Math.max(1, Number(rect?.width) || Number(clientWidth) || 1);
    const rH = Math.max(1, Number(rect?.height) || Number(clientHeight) || 1);
    const cW = Math.max(1, Math.floor(Number(clientWidth) || rW));
    const cH = Math.max(1, Math.floor(Number(clientHeight) || rH));
    return {
      left: Number(rect?.left) || 0,
      top: Number(rect?.top) || 0,
      rectW: rW,
      rectH: rH,
      cssW: cW,
      cssH: cH,
      scaleX: Math.max(0.2, rW / cW),
      scaleY: Math.max(0.2, rH / cH),
    };
  }

  function clientToStageCoords(metrics, clientX, clientY) {
    const m = metrics || { left: 0, top: 0, rectW: 1, rectH: 1, cssW: 1, cssH: 1, scaleX: 1, scaleY: 1 };
    const dx = clientX - m.left;
    const dy = clientY - m.top;
    const px = dx / m.scaleX;
    const py = dy / m.scaleY;
    const nx = dx <= 0 ? 0 : dx >= m.rectW ? 1 : dx / m.rectW;
    const ny = dy <= 0 ? 0 : dy >= m.rectH ? 1 : dy / m.rectH;
    return { px, py, nx, ny };
  }

  function computeStrokeDirtyRectPx(stroke, W, H, extraPad = 24) {
    const b = getStrokeNormBounds(stroke);
    if (!b) return null;
    const pad = Math.max(8, (Number(stroke.width) || 3) * 3 + extraPad);
    const x = Math.max(0, Math.floor(b.minX * W - pad));
    const y = Math.max(0, Math.floor(b.minY * H - pad));
    const maxX = Math.min(W, Math.ceil(b.maxX * W + pad));
    const maxY = Math.min(H, Math.ceil(b.maxY * H + pad));
    return {
      x,
      y,
      w: Math.max(1, maxX - x),
      h: Math.max(1, maxY - y),
    };
  }

  return {
    quantizeCoord,
    quantizePressure,
    clampInkDpr,
    shallowCloneStrokes,
    getStrokeNormBounds,
    pointHitsStrokeBoundsPx,
    shouldAppendInkPoint,
    buildStageMetrics,
    clientToStageCoords,
    computeStrokeDirtyRectPx,
  };
});
