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

  function clampHoldStraightenSec(val, fallback = 0.4) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    const clamped = Math.max(0.2, Math.min(1.5, n));
    return Math.round(clamped * 10) / 10;
  }

  /**
   * Computes a snapped straight line (horizontal / vertical / arbitrary angle)
   * with collinear subdivision so every pen tool (fountain, ballpoint, calligraphy,
   * pencil, highlighter) renders rich nib/grain texture and supports Area Eraser.
   *
   * For horizontal highlighter strokes, anchors tightly to the user's initial pen
   * placement (`startPt[1]`) and only allows gentle text-line centering within
   * `maxTextSnapPx` (default 9px) so highlights NEVER jump off the text or away
   * from where the pen touched down.
   */
  function computeStraightenedStroke({
    tool = 'fountain',
    startPt,
    endNx,
    endNy,
    W = 1,
    H = 1,
    avgPressure = 0.55,
    textLineNy = null,
    lockedNy = null,
    maxTextSnapPx = 7,
  } = {}) {
    if (!startPt || startPt.length < 2) return null;
    const safeW = Math.max(1, Number(W) || 1);
    const safeH = Math.max(1, Number(H) || 1);
    const sx0 = quantizeCoord(startPt[0]);
    const sy0 = quantizeCoord(startPt[1]);
    const ex0 = quantizeCoord(endNx);
    const ey0 = quantizeCoord(endNy);

    const dxPx = (ex0 - sx0) * safeW;
    const dyPx = (ey0 - sy0) * safeH;
    const lengthPx = Math.hypot(dxPx, dyPx);
    if (lengthPx < 1) return null;

    const isHl = tool === 'highlighter';
    const horizDeg = Math.abs((Math.atan2(dyPx, Math.abs(dxPx)) * 180) / Math.PI);
    const vertDeg = 90 - horizDeg;
    const horizThresh = 12;
    const vertThresh = 10;

    let sx = sx0;
    let sy = sy0;
    let ex = ex0;
    let ey = ey0;
    let axis = 'free';
    let outLockedNy = null;

    if (horizDeg <= horizThresh) {
      axis = 'horizontal';
      let snapY = sy0;
      if (isHl) {
        if (lockedNy != null) {
          snapY = lockedNy;
        } else if (textLineNy != null) {
          const maxDrift = Math.max(2, Number(maxTextSnapPx) || 9);
          const driftPx = Math.abs(textLineNy - sy0) * safeH;
          snapY = driftPx <= maxDrift ? textLineNy : sy0;
        } else {
          snapY = sy0;
        }
      }
      const qy = quantizeCoord(snapY);
      sy = qy;
      ey = qy;
      outLockedNy = qy;
    } else if (vertDeg <= vertThresh) {
      axis = 'vertical';
      ex = sx;
    }

    const p = isHl ? 0.55 : quantizePressure(avgPressure ?? startPt[2] ?? 0.55);
    const points = [];
    if (isHl) {
      points.push([sx, sy, 0.55], [ex, ey, 0.55]);
    } else {
      const steps = Math.max(2, Math.min(48, Math.ceil(lengthPx / 12)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = quantizeCoord(sx + (ex - sx) * t);
        const py = quantizeCoord(sy + (ey - sy) * t);
        points.push([px, py, p]);
      }
    }

    return { points, axis, lockedNy: outLockedNy, lengthPx };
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
    clampHoldStraightenSec,
    computeStraightenedStroke,
  };
});
