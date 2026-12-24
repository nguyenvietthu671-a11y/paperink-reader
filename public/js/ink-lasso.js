(function (root, factory) {
  const exportsObj = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.PaperInkLasso = exportsObj;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_TOOL_PREFS = {
    fountain: { width: 2.4, opacity: 0.96, color: 'auto' },
    ballpoint: { width: 1.8, opacity: 0.98, color: '#0B57D0' },
    calligraphy: { width: 3.8, opacity: 0.95, color: 'auto' },
    pencil: { width: 2.8, opacity: 0.68, color: 'auto' },
    highlighter: { width: 4.4, opacity: 0.36, color: '#FDD835' },
    eraser: { width: 4.0, opacity: 1.0, color: 'auto' },
    lasso: { width: 2.4, opacity: 0.96, color: 'auto' },
  };

  const VALID_TOOLS = new Set(['fountain', 'ballpoint', 'calligraphy', 'pencil', 'highlighter', 'eraser', 'lasso']);

  const LAYOUT_SETTING_KEYS = [
    'fontFamily',
    'headingFont',
    'fontSize',
    'headingSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'wordSpacing',
    'paraGap',
    'textAlign',
    'margin',
    'marginTop',
    'marginBottom',
    'marginLeft',
    'marginRight',
  ];

  /**
   * Standard even-odd ray-casting point-in-polygon check.
   * poly: array of [x, y] or { x, y } points.
   */
  function isPointInPolygon(px, py, poly) {
    if (!Array.isArray(poly) || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = Array.isArray(poly[i]) ? poly[i][0] : poly[i].x;
      const yi = Array.isArray(poly[i]) ? poly[i][1] : poly[i].y;
      const xj = Array.isArray(poly[j]) ? poly[j][0] : poly[j].x;
      const yj = Array.isArray(poly[j]) ? poly[j][1] : poly[j].y;

      const intersect =
        yi > py !== yj > py &&
        px < ((xj - xi) * (py - yi)) / (yj - yi === 0 ? 1e-9 : yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
      (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  }

  /**
   * Determines whether a normalized stroke falls inside or crosses into a closed pixel lasso polygon.
   */
  function strokeIntersectsPolygon(stroke, polyPx, W, H) {
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) return false;
    if (!Array.isArray(polyPx) || polyPx.length < 3) return false;

    const width = Math.max(1, W || 1);
    const height = Math.max(1, H || 1);

    let polyMinX = Infinity, polyMinY = Infinity, polyMaxX = -Infinity, polyMaxY = -Infinity;
    for (const pt of polyPx) {
      const x = Array.isArray(pt) ? pt[0] : pt.x;
      const y = Array.isArray(pt) ? pt[1] : pt.y;
      if (x < polyMinX) polyMinX = x;
      if (y < polyMinY) polyMinY = y;
      if (x > polyMaxX) polyMaxX = x;
      if (y > polyMaxY) polyMaxY = y;
    }

    const ptsPx = stroke.points.map((p) => [p[0] * width, p[1] * height]);
    let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
    for (const [x, y] of ptsPx) {
      if (x < sMinX) sMinX = x;
      if (y < sMinY) sMinY = y;
      if (x > sMaxX) sMaxX = x;
      if (y > sMaxY) sMaxY = y;
    }

    // Fast AABB reject
    if (sMaxX < polyMinX || sMinX > polyMaxX || sMaxY < polyMinY || sMinY > polyMaxY) {
      return false;
    }

    // Point-in-polygon hit
    for (const [x, y] of ptsPx) {
      if (isPointInPolygon(x, y, polyPx)) return true;
    }

    // Midpoint of stroke bounds inside polygon
    if (isPointInPolygon((sMinX + sMaxX) * 0.5, (sMinY + sMaxY) * 0.5, polyPx)) {
      return true;
    }

    // Edge crossing check (if stroke passes cleanly across loop)
    for (let i = 1; i < ptsPx.length; i++) {
      const [ax, ay] = ptsPx[i - 1];
      const [bx, by] = ptsPx[i];
      for (let j = 0, k = polyPx.length - 1; j < polyPx.length; k = j++) {
        const cx = Array.isArray(polyPx[k]) ? polyPx[k][0] : polyPx[k].x;
        const cy = Array.isArray(polyPx[k]) ? polyPx[k][1] : polyPx[k].y;
        const dx = Array.isArray(polyPx[j]) ? polyPx[j][0] : polyPx[j].x;
        const dy = Array.isArray(polyPx[j]) ? polyPx[j][1] : polyPx[j].y;
        if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return true;
      }
    }

    return false;
  }

  /**
   * Computes pixel-space axis-aligned bounding box for selected strokes.
   */
  function getStrokesBoundingBoxPx(strokes, W, H, indices = null, pad = 10) {
    if (!Array.isArray(strokes) || strokes.length === 0) return null;
    const width = Math.max(1, W || 1);
    const height = Math.max(1, H || 1);
    const targetIndices = Array.isArray(indices)
      ? indices
      : strokes.map((_, i) => i);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let count = 0;

    for (const idx of targetIndices) {
      const stroke = strokes[idx];
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) continue;
      const strokePad = Math.max(2, (Number(stroke.width) || 2.4) * (stroke.tool === 'highlighter' ? 2.2 : 0.6));
      for (const p of stroke.points) {
        const px = p[0] * width;
        const py = p[1] * height;
        if (px - strokePad < minX) minX = px - strokePad;
        if (py - strokePad < minY) minY = py - strokePad;
        if (px + strokePad > maxX) maxX = px + strokePad;
        if (py + strokePad > maxY) maxY = py + strokePad;
        count++;
      }
    }

    if (count === 0) return null;

    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;

    // Enforce minimum comfortable target dimensions (at least 36x36)
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const boxW = Math.max(36, maxX - minX);
    const boxH = Math.max(36, maxY - minY);

    return {
      minX: cx - boxW * 0.5,
      minY: cy - boxH * 0.5,
      maxX: cx + boxW * 0.5,
      maxY: cy + boxH * 0.5,
      cx,
      cy,
      width: boxW,
      height: boxH,
    };
  }

  /**
   * Computes corner resize handles and top rotation handle in pixel coordinates
   * around the box center given an orientation angle in radians.
   */
  function computeSelectionHandlesPx(box, angleRad = 0, rotateStemOffset = 28) {
    if (!box) return null;
    const hw = box.width * 0.5;
    const hh = box.height * 0.5;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    const rotPt = (lx, ly) => ({
      x: box.cx + lx * cos - ly * sin,
      y: box.cy + lx * sin + ly * cos,
    });

    return {
      nw: rotPt(-hw, -hh),
      ne: rotPt(hw, -hh),
      se: rotPt(hw, hh),
      sw: rotPt(-hw, hh),
      topCenter: rotPt(0, -hh),
      rotate: rotPt(0, -hh - rotateStemOffset),
    };
  }

  /**
   * Hit-tests a pixel point against rotation handle, corner handles, or box interior.
   */
  function hitTestSelectionHandle(px, py, box, angleRad = 0, handleHitRadius = 18) {
    if (!box) return null;
    const handles = computeSelectionHandlesPx(box, angleRad);
    if (!handles) return null;

    if (Math.hypot(px - handles.rotate.x, py - handles.rotate.y) <= handleHitRadius) {
      return 'rotate';
    }
    for (const corner of ['nw', 'ne', 'se', 'sw']) {
      if (Math.hypot(px - handles[corner].x, py - handles[corner].y) <= handleHitRadius) {
        return corner;
      }
    }

    // Transform pointer into box-local coordinates
    const dx = px - box.cx;
    const dy = py - box.cy;
    const cos = Math.cos(-angleRad);
    const sin = Math.sin(-angleRad);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    if (Math.abs(lx) <= box.width * 0.5 + 8 && Math.abs(ly) <= box.height * 0.5 + 8) {
      return 'move';
    }
    return null;
  }

  /**
   * Applies pixel-space scale, rotation, and translation around pivot (cx, cy),
   * converting cleanly back to normalized [0..1] coordinates without aspect-ratio skew!
   */
  function transformStrokePx(stroke, { cx, cy, dx = 0, dy = 0, scaleX = 1, scaleY = 1, angleRad = 0, W, H }) {
    if (!stroke || !Array.isArray(stroke.points)) return stroke;
    const width = Math.max(1, W || 1);
    const height = Math.max(1, H || 1);
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    const points = stroke.points.map((pt) => {
      const px = pt[0] * width;
      const py = pt[1] * height;

      const sx = (px - cx) * scaleX;
      const sy = (py - cy) * scaleY;

      const rx = sx * cos - sy * sin;
      const ry = sx * sin + sy * cos;

      const fx = rx + cx + dx;
      const fy = ry + cy + dy;

      const nx = Math.max(0.001, Math.min(0.999, fx / width));
      const ny = Math.max(0.001, Math.min(0.999, fy / height));
      return [Number(nx.toFixed(4)), Number(ny.toFixed(4)), pt[2] ?? 0.52];
    });

    const avgScale = Math.sqrt(Math.max(0.04, Math.abs(scaleX * scaleY)));
    const nextWidth = Number(
      Math.max(0.7, Math.min(22, (Number(stroke.width) || 2.4) * avgScale)).toFixed(2)
    );

    return {
      ...stroke,
      width: nextWidth,
      points,
    };
  }

  /**
   * Checks whether the S Pen side barrel button / Wacom hardware eraser is CURRENTLY pressed.
   * Crucially distinguishes `pointerup`/`pointercancel` (where `e.button` reports the button
   * that was JUST RELEASED) from `pointerdown`/`pointermove`/`pointerrawupdate`, using the
   * live `e.buttons` bitmask (bit 32 = eraser/stylus primary, bit 2 = secondary/barrel) for
   * zero-latency release detection!
   */
  function isSPenSideButtonPressed(e) {
    if (!e || e.pointerType !== 'pen') return false;
    const type = typeof e.type === 'string' ? e.type : '';
    const hasButtons = typeof e.buttons === 'number';
    // Bit 32 = W3C Eraser / Android BUTTON_STYLUS_PRIMARY
    // Bit 2  = Windows Ink PEN_FLAG_BARREL / Secondary
    // Bit 4  = Aux / Stylus Secondary
    const bitPressed =
      hasButtons && ((e.buttons & 32) !== 0 || (e.buttons & 2) !== 0 || (e.buttons & 4) !== 0);
    if (type === 'pointerup' || type === 'pointercancel') {
      return bitPressed;
    }
    if (bitPressed) return true;
    if (type === 'pointerdown' || (!type && (!hasButtons || e.buttons === 0))) {
      if (e.button === 5 || e.button === 2 || e.button === 1) return true;
    }
    return false;
  }

  /**
   * Checks whether the S Pen nib is physically touching the screen surface (primary contact).
   * Strictly requires bit 1 (`buttons & 1`) on `pointermove`/`pointerrawupdate` so residual
   * hover pressure after lifting the nib (`buttons === 0`) can NEVER trigger a phantom stroke!
   */
  function isPenNibTouching(e) {
    if (!e || e.pointerType !== 'pen') return false;
    const type = typeof e.type === 'string' ? e.type : '';
    const hasButtons = typeof e.buttons === 'number';
    if (type === 'pointerup' || type === 'pointercancel') {
      return hasButtons && (e.buttons & 1) !== 0;
    }
    if (type === 'pointermove' || type === 'pointerrawupdate') {
      if (hasButtons) return (e.buttons & 1) !== 0;
      return typeof e.pressure === 'number' && e.pressure > 0.02;
    }
    if (hasButtons && (e.buttons & 1) !== 0) return true;
    if (typeof e.pressure === 'number' && e.pressure > 0) return true;
    if (type === 'pointerdown' && e.button === 0 && (typeof e.pressure !== 'number' || e.pressure > 0)) {
      return true;
    }
    return false;
  }

  /**
   * Pure zero-latency state machine for S Pen side barrel button:
   * - Desktop / non-Android (androidHoverOneShot = false):
   *     Pressed  -> immediately enters Eraser (`enter-eraser`)
   *     Released -> immediately returns to Pen (`exit-eraser`)
   * - Android Chromium (androidHoverOneShot = true, workaround for Chromium #40241490
   *   where StylusTextSelector swallows button-held-on-glass):
   *     - Hold while erasing (e.g. Samsung Internet) -> `exit-eraser` immediately on release!
   *     - Quick hover click in mid-air (no stroke erased while held) -> arms 1-shot eraser
   *       (`arm-oneshot-eraser`) so user can touch & erase WITHOUT Chrome hijacking into
   *       text selection, then auto-returns to Pen on nib lift (`pointerup`)!
   *     - Second hover click while armed -> cancels immediately back to Pen (`exit-eraser`).
   */
  function stepBarrelState(
    state,
    {
      pressed,
      now = Date.now(),
      drawingActive = false,
      erasedAny = false,
      androidHoverOneShot = false,
    }
  ) {
    const prev = state || {
      wasPressed: false,
      pressStartAt: 0,
      erasedWhileHeld: false,
      activeEraser: false,
      oneShotArmed: false,
      armCancelledOnRelease: false,
    };

    if (pressed) {
      const entering = !prev.wasPressed;
      // Clicking the barrel button a second time while one-shot is already armed cancels it cleanly
      const cancellingArmed = entering && Boolean(prev.oneShotArmed);
      return {
        state: {
          wasPressed: true,
          pressStartAt: entering ? now : prev.pressStartAt || now,
          erasedWhileHeld: Boolean(prev.erasedWhileHeld || erasedAny || drawingActive),
          activeEraser: !cancellingArmed,
          oneShotArmed: cancellingArmed ? false : Boolean(prev.oneShotArmed),
          armCancelledOnRelease: cancellingArmed || Boolean(prev.armCancelledOnRelease),
        },
        action: cancellingArmed ? 'exit-eraser' : entering ? 'enter-eraser' : 'none',
      };
    }

    if (prev.wasPressed) {
      const usedAsHoldErase = Boolean(prev.erasedWhileHeld || erasedAny || drawingActive);
      const heldMs = Math.max(0, now - (prev.pressStartAt || now));
      if (prev.armCancelledOnRelease) {
        return {
          state: {
            wasPressed: false,
            pressStartAt: 0,
            erasedWhileHeld: false,
            activeEraser: false,
            oneShotArmed: false,
            armCancelledOnRelease: false,
          },
          action: 'none',
        };
      }
      if (androidHoverOneShot && !usedAsHoldErase && heldMs <= 650) {
        return {
          state: {
            wasPressed: false,
            pressStartAt: 0,
            erasedWhileHeld: false,
            activeEraser: true,
            oneShotArmed: true,
            armCancelledOnRelease: false,
          },
          action: 'arm-oneshot-eraser',
        };
      }
      return {
        state: {
          wasPressed: false,
          pressStartAt: 0,
          erasedWhileHeld: false,
          activeEraser: false,
          oneShotArmed: false,
          armCancelledOnRelease: false,
        },
        action: 'exit-eraser',
      };
    }

    return {
      state: {
        wasPressed: false,
        pressStartAt: 0,
        erasedWhileHeld: false,
        activeEraser: Boolean(prev.oneShotArmed),
        oneShotArmed: Boolean(prev.oneShotArmed),
        armCancelledOnRelease: false,
      },
      action: 'none',
    };
  }

  /**
   * Sanitizes and clones a per-book S Pen preference record.
   */
  function sanitizeBookPenPrefs(raw) {
    const basePrefs = JSON.parse(JSON.stringify(DEFAULT_TOOL_PREFS));
    if (!raw || typeof raw !== 'object') {
      return {
        tool: 'fountain',
        lastNonEraserTool: 'fountain',
        color: 'auto',
        width: 2.4,
        opacity: 0.96,
        activePaletteId: 'essential',
        straightHighlighter: false,
        holdStraightenEnabled: true,
        holdStraightenSec: 0.4,
        eraserMode: 'stroke',
        eraserSize: 18,
        toolPrefs: basePrefs,
        updatedAt: 0,
      };
    }

    const tool = VALID_TOOLS.has(raw.tool) ? raw.tool : 'fountain';
    const lastNonEraserTool =
      VALID_TOOLS.has(raw.lastNonEraserTool) && raw.lastNonEraserTool !== 'eraser' && raw.lastNonEraserTool !== 'lasso'
        ? raw.lastNonEraserTool
        : 'fountain';

    if (raw.toolPrefs && typeof raw.toolPrefs === 'object') {
      for (const k of Object.keys(basePrefs)) {
        const tp = raw.toolPrefs[k];
        if (tp && typeof tp === 'object') {
          basePrefs[k] = {
            width: typeof tp.width === 'number' && !Number.isNaN(tp.width) ? tp.width : basePrefs[k].width,
            opacity: typeof tp.opacity === 'number' && !Number.isNaN(tp.opacity) ? tp.opacity : basePrefs[k].opacity,
            color: typeof tp.color === 'string' && tp.color ? tp.color : basePrefs[k].color,
          };
        }
      }
    }

    const activeToolDefault = basePrefs[tool] || basePrefs.fountain;
    return {
      tool,
      lastNonEraserTool,
      color: typeof raw.color === 'string' && raw.color ? raw.color : activeToolDefault.color,
      width: typeof raw.width === 'number' && !Number.isNaN(raw.width) ? raw.width : activeToolDefault.width,
      opacity: typeof raw.opacity === 'number' && !Number.isNaN(raw.opacity) ? raw.opacity : activeToolDefault.opacity,
      activePaletteId: typeof raw.activePaletteId === 'string' && raw.activePaletteId ? raw.activePaletteId : 'essential',
      straightHighlighter: Boolean(raw.straightHighlighter),
      holdStraightenEnabled: raw.holdStraightenEnabled !== false,
      holdStraightenSec:
        typeof raw.holdStraightenSec === 'number' && Number.isFinite(raw.holdStraightenSec)
          ? Math.round(Math.max(0.2, Math.min(1.5, raw.holdStraightenSec)) * 10) / 10
          : 0.4,
      eraserMode: raw.eraserMode === 'area' ? 'area' : 'stroke',
      eraserSize: typeof raw.eraserSize === 'number' && raw.eraserSize >= 8 ? raw.eraserSize : 18,
      toolPrefs: basePrefs,
      updatedAt: Number(raw.updatedAt || 0),
    };
  }

  /**
   * Extracts only layout & typography keys for "Make default" / "Back to default".
   */
  function extractLayoutSettings(settings, fallbackDefaults) {
    const src = settings && typeof settings === 'object' ? settings : {};
    const base = fallbackDefaults && typeof fallbackDefaults === 'object' ? fallbackDefaults : {};
    const out = {};
    for (const key of LAYOUT_SETTING_KEYS) {
      if (src[key] !== undefined) out[key] = src[key];
      else if (base[key] !== undefined) out[key] = base[key];
    }
    return out;
  }

  return {
    DEFAULT_TOOL_PREFS,
    LAYOUT_SETTING_KEYS,
    isPointInPolygon,
    segmentsIntersect,
    strokeIntersectsPolygon,
    getStrokesBoundingBoxPx,
    computeSelectionHandlesPx,
    hitTestSelectionHandle,
    transformStrokePx,
    isSPenSideButtonPressed,
    isPenNibTouching,
    stepBarrelState,
    sanitizeBookPenPrefs,
    extractLayoutSettings,
  };
});
