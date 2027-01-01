(function () {
  function uid(prefix = 'stk') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function resolveStrokeColor(colorToken) {
    if (colorToken === 'auto') {
      const theme = document.documentElement.getAttribute('data-theme');
      return theme === 'amoled' || theme === 'dark' ? '#E4DFD5' : '#1D1D1F';
    }
    return colorToken || '#1D1D1F';
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // Deterministic tiny hash for non-flickering graphite pencil grain
  function grainRand(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  const TOOL_META = {
    fountain: { label: 'Bút máy', defaultWidth: 2.4, defaultOpacity: 0.96, minW: 0.8, maxW: 12 },
    ballpoint: { label: 'Bút bi', defaultWidth: 1.8, defaultOpacity: 0.98, minW: 0.8, maxW: 10 },
    calligraphy: { label: 'Thư pháp', defaultWidth: 3.8, defaultOpacity: 0.95, minW: 1.2, maxW: 16 },
    pencil: { label: 'Bút chì', defaultWidth: 2.8, defaultOpacity: 0.68, minW: 1.0, maxW: 14 },
    highlighter: { label: 'Dạ quang', defaultWidth: 4.4, defaultOpacity: 0.36, minW: 1.6, maxW: 12 },
    eraser: { label: 'Tẩy', defaultWidth: 4.0, defaultOpacity: 1.0, minW: 1.5, maxW: 16 },
    lasso: { label: 'Khoanh vùng (Lasso)', defaultWidth: 2.4, defaultOpacity: 0.96, minW: 0.8, maxW: 12 },
  };

  const COLOR_PALETTES = [
    {
      id: 'essential',
      name: 'Cơ bản',
      colors: [
        { hex: 'auto', name: 'Mực tự động sáng/tối' },
        { hex: '#1D1D1F', name: 'Đen mực' },
        { hex: '#0B57D0', name: 'Xanh bút bi' },
        { hex: '#D93025', name: 'Đỏ chấm bài' },
        { hex: '#188038', name: 'Xanh lá' },
        { hex: '#7627BB', name: 'Tím mực' },
        { hex: '#E37400', name: 'Cam đất' },
        { hex: '#6D4C41', name: 'Nâu cà phê' },
      ],
    },
    {
      id: 'pastel',
      name: 'Pastel',
      colors: [
        { hex: '#F48FB1', name: 'Hồng phấn' },
        { hex: '#FFAB91', name: 'Cam đào' },
        { hex: '#FFE082', name: 'Vàng bơ' },
        { hex: '#80CBC4', name: 'Xanh bạc hà' },
        { hex: '#90CAF9', name: 'Xanh trời nhạt' },
        { hex: '#CE93D8', name: 'Tím oải hương' },
        { hex: '#BCAAA4', name: 'Kem cát' },
        { hex: '#A5D6A7', name: 'Xanh bơ' },
      ],
    },
    {
      id: 'neon',
      name: 'Dạ quang',
      colors: [
        { hex: '#FDD835', name: 'Vàng chanh' },
        { hex: '#FF4081', name: 'Hồng neon' },
        { hex: '#76FF03', name: 'Xanh lá sáng' },
        { hex: '#18FFFF', name: 'Xanh băng' },
        { hex: '#FF9100', name: 'Cam neon' },
        { hex: '#E040FB', name: 'Tím sáng' },
        { hex: '#FFD740', name: 'Vàng hổ phách' },
        { hex: '#64FFDA', name: 'Ngọc lam' },
      ],
    },
    {
      id: 'classic',
      name: 'Cổ điển',
      colors: [
        { hex: '#1A237E', name: 'Xanh mực đêm' },
        { hex: '#880E4F', name: 'Đỏ rượu vang' },
        { hex: '#1B5E20', name: 'Rêu rừng' },
        { hex: '#4E342E', name: 'Nâu Sepia' },
        { hex: '#9E7B1C', name: 'Vàng đồng' },
        { hex: '#006064', name: 'Xanh cổ vịt' },
        { hex: '#455A64', name: 'Xám đá' },
        { hex: '#BF360C', name: 'Đỏ gạch' },
      ],
    },
    {
      id: 'night',
      name: 'Nền tối',
      colors: [
        { hex: '#F2ECE1', name: 'Kem sáng' },
        { hex: '#E8EAED', name: 'Trắng dịu' },
        { hex: '#8AB4F8', name: 'Xanh bầu trời' },
        { hex: '#81C995', name: 'Bạc hà sáng' },
        { hex: '#FDD663', name: 'Vàng dịu' },
        { hex: '#F28B82', name: 'Hồng san hô' },
        { hex: '#C58AF9', name: 'Tím mây' },
        { hex: '#FCAD70', name: 'Cam đào sáng' },
      ],
    },
  ];

  const DEFAULT_FAVORITES = [
    { id: 'fav_1', tool: 'fountain', color: 'auto', width: 2.4, opacity: 0.96 },
    { id: 'fav_2', tool: 'ballpoint', color: '#0B57D0', width: 1.8, opacity: 0.98 },
    { id: 'fav_3', tool: 'highlighter', color: '#FDD835', width: 4.4, opacity: 0.36 },
  ];

  const QUICK_SIZES = [1.2, 2.2, 3.4, 5.2, 8.0];

  function hsvToRgb(h, s, v) {
    const c = v * s;
    const hp = ((h % 360) + 360) % 360 / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0, g = 0, b = 0;
    if (hp < 1) [r, g, b] = [c, x, 0];
    else if (hp < 2) [r, g, b] = [x, c, 0];
    else if (hp < 3) [r, g, b] = [0, c, x];
    else if (hp < 4) [r, g, b] = [0, x, c];
    else if (hp < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const m = v - c;
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function rgbToHex(r, g, b) {
    return (
      '#' +
      [r, g, b]
        .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    );
  }

  function hexToHsv(hex) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(String(hex || '').trim());
    if (!m) return { h: 215, s: 0.9, v: 0.85 };
    const int = parseInt(m[1], 16);
    const r = ((int >> 16) & 255) / 255;
    const g = ((int >> 8) & 255) / 255;
    const b = (int & 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d > 1e-5) {
      if (max === r) h = 60 * (((g - b) / d) % 6);
      else if (max === g) h = 60 * ((b - r) / d + 2);
      else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  class SpectrumColorWheel {
    constructor({ canvas, thumb, valSlider, valLabel, previewSwatch, hexInput, onChange, onCommit }) {
      this.canvas = canvas;
      this.thumb = thumb;
      this.valSlider = valSlider;
      this.valLabel = valLabel;
      this.previewSwatch = previewSwatch;
      this.hexInput = hexInput;
      this.onChange = onChange;
      this.onCommit = onCommit;
      this.h = 215;
      this.s = 0.88;
      this.v = 0.85;
      this._wheelRendered = false;
      this._dragging = false;
      this.bind();
    }

    ensureRendered() {
      if (!this.canvas || this._wheelRendered) return;
      const size = 168;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxSize = Math.round(size * dpr);
      this.canvas.width = pxSize;
      this.canvas.height = pxSize;
      const ctx = this.canvas.getContext('2d');
      if (!ctx) return;

      const img = ctx.createImageData(pxSize, pxSize);
      const data = img.data;
      const cx = pxSize / 2;
      const cy = pxSize / 2;
      const radius = pxSize / 2 - 1.5;

      for (let y = 0; y < pxSize; y++) {
        for (let x = 0; x < pxSize; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          const idx = (y * pxSize + x) * 4;
          if (dist > radius + 1.2) {
            data[idx + 3] = 0;
            continue;
          }
          const sat = Math.min(1, dist / radius);
          let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (deg < 0) deg += 360;
          const [r, g, b] = hsvToRgb(deg, sat, 1);
          const aa = dist > radius - 0.8 ? Math.max(0, Math.min(1, radius + 1.2 - dist) / 2) : 1;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = Math.round(aa * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      this._wheelRendered = true;
    }

    setHex(hex, silent = true) {
      if (!/^#[0-9a-fA-F]{6}$/.test(String(hex || ''))) return;
      const hsv = hexToHsv(hex);
      this.h = hsv.h;
      this.s = hsv.s;
      this.v = Math.max(0.1, hsv.v);
      this.syncUI();
      if (!silent) this.onChange?.(this.getHex());
    }

    getHex() {
      const [r, g, b] = hsvToRgb(this.h, this.s, this.v);
      return rgbToHex(r, g, b);
    }

    syncUI() {
      this.ensureRendered();
      const hex = this.getHex();
      const [pr, pg, pb] = hsvToRgb(this.h, this.s, 1);
      const pureHex = rgbToHex(pr, pg, pb);

      if (this.thumb && this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        const w = rect.width || 168;
        const r = w / 2 - 4;
        const rad = (this.h * Math.PI) / 180;
        const tx = w / 2 + Math.cos(rad) * (this.s * r);
        const ty = w / 2 + Math.sin(rad) * (this.s * r);
        this.thumb.style.left = `${tx.toFixed(1)}px`;
        this.thumb.style.top = `${ty.toFixed(1)}px`;
        this.thumb.style.background = hex;
      }
      if (this.previewSwatch) {
        this.previewSwatch.style.background = hex;
      }
      if (this.hexInput && document.activeElement !== this.hexInput) {
        this.hexInput.value = hex;
      }
      if (this.valSlider) {
        const pct = Math.round(this.v * 100);
        this.valSlider.value = String(pct);
        this.valSlider.style.background = `linear-gradient(90deg, #171717 0%, ${pureHex} 100%)`;
        if (this.valLabel) this.valLabel.textContent = `${pct}%`;
      }
    }

    pickFromClientPoint(clientX, clientY) {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = Math.max(1, rect.width / 2 - 3);
      const dx = clientX - cx;
      const dy = clientY - cy;
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      this.h = deg;
      this.s = Math.max(0, Math.min(1, Math.hypot(dx, dy) / radius));
      this.syncUI();
      this.onChange?.(this.getHex());
    }

    bind() {
      if (!this.canvas) return;
      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._dragging = true;
        try {
          this.canvas.setPointerCapture?.(e.pointerId);
        } catch (_) {}
        this.pickFromClientPoint(e.clientX, e.clientY);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this._dragging) return;
        e.preventDefault();
        e.stopPropagation();
        this.pickFromClientPoint(e.clientX, e.clientY);
      });
      const finish = (e) => {
        if (!this._dragging) return;
        this._dragging = false;
        try {
          this.canvas.releasePointerCapture?.(e.pointerId);
        } catch (_) {}
        this.onCommit?.(this.getHex());
      };
      this.canvas.addEventListener('pointerup', finish);
      this.canvas.addEventListener('pointercancel', finish);

      this.valSlider?.addEventListener('input', () => {
        this.v = Math.max(0.1, Math.min(1, parseInt(this.valSlider.value, 10) / 100));
        this.syncUI();
        this.onChange?.(this.getHex());
      });
      this.valSlider?.addEventListener('change', () => {
        this.onCommit?.(this.getHex());
      });
      this.hexInput?.addEventListener('input', () => {
        let raw = this.hexInput.value.trim();
        if (/^[0-9a-fA-F]{6}$/.test(raw)) raw = `#${raw}`;
        if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
          const hsv = hexToHsv(raw);
          this.h = hsv.h;
          this.s = hsv.s;
          this.v = Math.max(0.1, hsv.v);
          this.syncUI();
          this.onChange?.(raw.toUpperCase());
          this.onCommit?.(raw.toUpperCase());
        }
      });
    }
  }

  window.PaperInkSpectrumWheel = SpectrumColorWheel;

  class SPenInkCanvas {
    constructor({ onSavePage, onActiveChange, onPenDetected, getBookPenPrefs, onSaveBookPenPrefs, getInkViewContext, toast }) {
      this.onSavePage = onSavePage;
      this.onActiveChange = onActiveChange;
      this.onPenDetected = onPenDetected;
      this.getBookPenPrefs = getBookPenPrefs;
      this.onSaveBookPenPrefs = onSaveBookPenPrefs;
      this.getInkViewContext = getInkViewContext;
      this.toast = toast;

      this.canvas = document.getElementById('ink-canvas');
      this.stage = document.getElementById('reader-stage');
      this.zoomViewport = document.getElementById('reader-zoom-viewport');
      this.readerView = document.getElementById('reader-view');
      this.toolbar = document.getElementById('pen-toolbar');
      this.quickPill = document.getElementById('spen-quick-pill');
      this.detailPanel = document.getElementById('pen-detail-panel');
      this.previewCanvas = document.getElementById('pen-preview-canvas');
      this.eraserCursor = document.getElementById('spen-eraser-cursor');
      this.selectionBar = document.getElementById('ink-selection-bar');

      this.liveCanvas = document.getElementById('ink-live-canvas');
      if (!this.liveCanvas && this.canvas && this.canvas.parentElement) {
        this.liveCanvas = document.createElement('canvas');
        this.liveCanvas.id = 'ink-live-canvas';
        this.liveCanvas.className = 'ink-live-canvas';
        this.liveCanvas.setAttribute('aria-hidden', 'true');
        this.canvas.insertAdjacentElement('afterend', this.liveCanvas);
      }

      this.ctx = this.canvas ? this.canvas.getContext('2d', { alpha: true }) : null;
      this.liveCtx = this.liveCanvas
        ? this.liveCanvas.getContext('2d', { desynchronized: true, alpha: true }) ||
          this.liveCanvas.getContext('2d')
        : null;

      this._stageMetrics = null;
      this._stageMetricsAt = 0;
      this._toolBtnMap = new Map();
      this._pillEraserEl = null;
      this._pillNameEl = null;
      this._pillDotEl = null;
      this._detailTitleEl = null;
      this._liveRafId = 0;
      this._liveNeedsFullClear = false;
      this._committedRafId = 0;
      this._liveDrawnCount = 0;
      this._liveStrokeId = null;
      this._committedExcludeSet = null;
      this._eraserCursorRaf = 0;
      this._eraserCursorPending = null;
      this._lastEraserDiam = 0;
      this._selBarRaf = 0;
      this._saveBookPrefsTimer = null;
      this._bookPenPrefsCache = null;

      this.active = false;
      this.detailOpen = false;
      this.detailTab = 'stroke'; // 'stroke' | 'color'
      // S-Pen 2 Modes: 'ink' (Dùng bút viết/highlight) vs 'text' (Nhập chữ & Bôi đen tra từ) — never forces quitting S-Pen!
      this.spenMode = localStorage.getItem('paperink_spen_mode') === 'text' ? 'text' : 'ink';
      this.sPenOnly = localStorage.getItem('paperink_spen_smart_mode') !== '0';
      this.autoSPenDetect = true;
      this.multiTouchPinching = false;

      this.penHovering = false;
      this.penDown = false;
      this.lastPenEventAt = 0;
      this.lastPenStrokeEndAt = 0;
      this.lastAnyStrokeEndAt = 0;
      this.spenDetectedInSession = false;
      this._shownSeamlessHint = false;
      this._rangeDecayTimer = null;
      this._pillIdleTimer = null;
      this._loadedPrefBookId = null;
      this.isAndroid = /Android/i.test(navigator.userAgent || '');
      this._barrelState = {
        wasPressed: false,
        pressStartAt: 0,
        erasedWhileHeld: false,
        activeEraser: false,
        oneShotArmed: false,
        armCancelledOnRelease: false,
      };
      this._oneShotHoverEraser = false;
      this._thumbHoldEraser = false;
      this._thumbHoldPtrId = null;
      this._thumbHoldStartAt = 0;
      this._thumbHoldErased = false;
      this._suppressNextEraserClick = false;
      this._lastBarrelToggleAt = 0;

      this.tool = 'fountain'; // fountain | ballpoint | calligraphy | pencil | highlighter | eraser | lasso
      this.lastNonEraserTool = 'fountain';
      this.color = 'auto';
      this.width = 2.4;
      this.opacity = 0.96;
      this.activePaletteId = 'essential';
      this.straightHighlighter = false;
      const savedHoldPref = this.loadHoldStraightenPref();
      this.holdStraightenEnabled = savedHoldPref.enabled;
      this.holdStraightenSec = savedHoldPref.sec;
      this.eraserMode = 'stroke'; // stroke | area
      this.eraserSize = 18;
      this.recentCustomColors = this.loadRecentColors();

      // Remember per-tool width/opacity/color preferences per open book like Samsung Notes
      this.toolPrefs = {
        fountain: { width: 2.4, opacity: 0.96, color: 'auto' },
        ballpoint: { width: 1.8, opacity: 0.98, color: '#0B57D0' },
        calligraphy: { width: 3.8, opacity: 0.95, color: '#7627BB' },
        pencil: { width: 2.8, opacity: 0.68, color: '#546E7A' },
        highlighter: { width: 4.4, opacity: 0.36, color: '#FDD835' },
        eraser: { width: 4.0, opacity: 1.0, color: 'auto' },
        lasso: { width: 2.4, opacity: 0.96, color: 'auto' },
      };

      this.favorites = this.loadFavorites();

      this.bookId = null;
      this.pageKey = null;
      this.pageMeta = null;
      this.strokes = [];
      this._legacyPageStrokes = [];
      this._chapterAnchoredSource = [];
      this._visibleAnchoredIds = new Set();
      this._scrollReprojectRaf = 0;
      this.undoStack = [];
      this.redoStack = [];

      // Lasso freehand path & selection transform state
      this.lassoPath = null;
      this.selectedStrokeIndices = [];
      this.lassoSelectionBox = null;
      this.lassoSelectionAngle = 0;
      this.lassoInteraction = null;

      this.drawing = false;
      this.barrelEraserActive = false;
      this.activePointerId = null;
      this.activePointerType = '';
      this.currentStroke = null;
      this.erasedDuringGesture = false;
      this._preEraseSnapshot = null;
      this._straightenHoldTimer = null;
      this._strokeSnappedStraight = false;
      this._snappedLockedNy = null;
      this._snappedStartPt = null;
      this._snappedAvgPressure = 0.55;
      this._holdAnchor = null;
      this._hlStartClient = null;
      this._lastMoveClient = null;

      this.spectrumWheel = new SpectrumColorWheel({
        canvas: document.getElementById('pen-spectrum-canvas'),
        thumb: document.getElementById('pen-spectrum-thumb'),
        valSlider: document.getElementById('pen-spectrum-val'),
        valLabel: document.getElementById('pen-spectrum-val-lbl'),
        previewSwatch: document.getElementById('pen-spectrum-preview-swatch'),
        hexInput: document.getElementById('pen-spectrum-hex-input'),
        onChange: (hex) => {
          this.color = hex;
          if (this.tool === 'eraser' || this.tool === 'lasso') {
            this.selectTool(this.lastNonEraserTool || 'fountain', false);
          }
          this.toolPrefs[this.tool] = { width: this.width, opacity: this.opacity, color: this.color };
          this.saveCurrentBookPenPrefs();
          this.syncToolbarUI();
        },
        onCommit: (hex) => {
          this.pushRecentColor(hex);
          this.saveCurrentBookPenPrefs();
        },
      });

      this.cacheToolbarRefs();
      this.bindEvents();
      this.renderPaletteTabs();
      this.syncSPenModeClasses();
      this.syncToolbarUI();
    }

    cacheToolbarRefs() {
      this._toolBtnMap = new Map();
      document.querySelectorAll('.pen-tool-btn[data-pentool]').forEach((btn) => {
        this._toolBtnMap.set(this.normalizeTool(btn.dataset.pentool), btn);
      });
      this._pillEraserEl = document.getElementById('spen-pill-eraser-btn');
      this._pillNameEl = document.getElementById('spen-pill-tool-name');
      this._pillDotEl = document.getElementById('spen-pill-color-dot');
      this._detailTitleEl = document.getElementById('pen-detail-title');
      this.eraserCursor = document.getElementById('spen-eraser-cursor');
    }

    loadRecentColors() {
      try {
        const raw = localStorage.getItem('paperink_recent_spectrum_colors');
        const arr = raw ? JSON.parse(raw) : null;
        if (Array.isArray(arr) && arr.length) return arr.slice(0, 6);
      } catch (_) {}
      return ['#0B57D0', '#D93025', '#188038', '#7627BB', '#E37400', '#FDD835'];
    }

    pushRecentColor(hex) {
      if (!/^#[0-9a-fA-F]{6}$/.test(String(hex || ''))) return;
      const up = hex.toUpperCase();
      this.recentCustomColors = [up, ...this.recentCustomColors.filter((c) => c.toUpperCase() !== up)].slice(0, 6);
      try {
        localStorage.setItem('paperink_recent_spectrum_colors', JSON.stringify(this.recentCustomColors));
      } catch (_) {}
      this.renderRecentColors();
      this.renderColorSwatches();
    }

    renderRecentColors() {
      const wrap = document.getElementById('pen-recent-colors');
      if (!wrap) return;
      const curUpper = String(this.color || '').toUpperCase();
      wrap.innerHTML = this.recentCustomColors
        .map(
          (hex) =>
            `<button class="pen-color-dot ${curUpper === hex.toUpperCase() ? 'active' : ''}" data-pencolor="${hex}" style="background:${hex}" title="${hex}" aria-label="Màu ${hex}" type="button"></button>`
        )
        .join('');
    }

    syncSPenModeClasses() {
      const isText = this.spenMode === 'text';
      this.stage?.classList.toggle('spen-text-mode', isText);
      this.readerView?.classList.toggle('spen-text-mode', isText);
      if (isText) {
        this.stage?.classList.remove('spen-in-range');
        this.stage?.classList.remove('spen-barrel-active');
      }
      document.querySelectorAll('[data-spen-mode]').forEach((btn) => {
        const act = btn.dataset.spenMode === this.spenMode;
        btn.classList.toggle('active', act);
        btn.setAttribute('aria-checked', String(act));
      });
    }

    setSPenMode(mode, { announce = true } = {}) {
      const next = mode === 'text' ? 'text' : 'ink';
      this.spenMode = next;
      try {
        localStorage.setItem('paperink_spen_mode', next);
      } catch (_) {}

      if (next === 'text') {
        this.setPenInRange(false);
        this.updateEraserCursor(null, true);
        if (this.active) {
          this.setActive(false);
        }
      }
      this.syncSPenModeClasses();
      this.syncCanvasPointerClasses();
      this.syncToolbarUI();
      this.wakeQuickPill();
      if (announce) {
        this.toast?.(
          next === 'text'
            ? 'S Pen → Nhập chữ: Bôi đen 1 từ để tra cứu ngay & viết vào ô nhập liệu'
            : 'S Pen → Dùng bút: Viết ghi chú & highlight trực tiếp trên trang'
        );
      }
    }

    loadFavorites() {
      try {
        const raw = localStorage.getItem('paperink_pen_favorites_v2');
        const parsed = raw ? JSON.parse(raw) : null;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 6);
      } catch (_) {}
      return structuredClone(DEFAULT_FAVORITES);
    }

    saveFavorites() {
      try {
        localStorage.setItem('paperink_pen_favorites_v2', JSON.stringify(this.favorites));
      } catch (_) {}
    }

    normalizeTool(t) {
      if (!t || t === 'pen') return 'fountain';
      return TOOL_META[t] ? t : 'fountain';
    }

    isPenHoverFresh() {
      return Boolean(this.penHovering && Date.now() - this.lastPenEventAt < 600);
    }

    shouldRejectTouchAsPalm() {
      if (this.spenMode === 'text') return false;
      return Boolean(
        this.drawing ||
          this.penDown ||
          this.isPenHoverFresh() ||
          Date.now() - this.lastPenStrokeEndAt < 450
      );
    }

    shouldSuppressSyntheticTap() {
      if (this.spenMode === 'text') return false;
      return Boolean(
        this.drawing ||
          this.penDown ||
          (this.active && this.spenMode === 'ink') ||
          Date.now() - this.lastPenStrokeEndAt < 560 ||
          Date.now() - (this.lastAnyStrokeEndAt || 0) < 560
      );
    }

    setPenInRange(inRange) {
      clearTimeout(this._rangeDecayTimer);
      if (this.spenMode === 'text') {
        this.stage?.classList.remove('spen-in-range');
        return;
      }
      const on = Boolean(inRange);
      this.stage?.classList.toggle('spen-in-range', on);
      if (on && !this.drawing && !this.penDown) {
        this._rangeDecayTimer = setTimeout(() => {
          if (!this.drawing && !this.penDown && !this.isPenHoverFresh()) {
            this.penHovering = false;
            this.stage?.classList.remove('spen-in-range');
          }
        }, 640);
      }
    }

    getStageMetrics(forceRefresh = false) {
      if (!this.stage) return null;
      const now = performance.now();
      if (!forceRefresh && this._stageMetrics && now - this._stageMetricsAt < 450) {
        return this._stageMetrics;
      }
      const rect = this.stage.getBoundingClientRect();
      const perf = window.PaperInkPerf;
      this._stageMetrics = perf
        ? perf.buildStageMetrics(rect, this.stage.clientWidth, this.stage.clientHeight)
        : {
            left: rect.left,
            top: rect.top,
            rectW: Math.max(1, rect.width),
            rectH: Math.max(1, rect.height),
            cssW: Math.max(1, Math.floor(this.stage.clientWidth || rect.width || 1)),
            cssH: Math.max(1, Math.floor(this.stage.clientHeight || rect.height || 1)),
            scaleX: Math.max(0.2, rect.width / Math.max(1, this.stage.clientWidth || rect.width)),
            scaleY: Math.max(0.2, rect.height / Math.max(1, this.stage.clientHeight || rect.height)),
          };
      this._stageMetricsAt = now;
      return this._stageMetrics;
    }

    invalidateStageMetrics() {
      this._stageMetrics = null;
      this._stageMetricsAt = 0;
    }

    isPointInActiveSelection(clientX, clientY) {
      if (!this.selectedStrokeIndices?.length || !this.lassoSelectionBox || !this.stage) return false;
      const m = this.getStageMetrics(false);
      const px = (clientX - m.left) / m.scaleX;
      const py = (clientY - m.top) / m.scaleY;
      const hit = window.PaperInkLasso?.hitTestSelectionHandle(
        px,
        py,
        this.lassoSelectionBox,
        this.lassoSelectionAngle,
        22
      );
      return Boolean(hit);
    }

    isDrawingEnabledForPointer(e) {
      if (!this.bookId || !this.pageKey || this.multiTouchPinching) return false;
      if (e.target?.closest?.('#ink-selection-bar, input, textarea, select, [contenteditable="true"], button, a[href], a[data-epub-spine]')) {
        return false;
      }
      if (e.pointerType === 'pen') {
        if (this.spenMode === 'text') return false;
        return Boolean(this.active || this.autoSPenDetect);
      }
      // Allow dragging/resizing/rotating an active Lasso selection box directly by handle/interior
      if (this.selectedStrokeIndices?.length > 0 && this.isPointInActiveSelection(e.clientX, e.clientY)) {
        return true;
      }
      if (!this.active || this.spenMode === 'text') return false;
      // Finger touch stays free for page turning when sPenOnly is enabled (except interactive lasso box above);
      // Mouse pointer draws & lassos seamlessly whenever the pen toolbar is explicitly open!
      if (this.sPenOnly && e.pointerType === 'touch') return false;
      return true;
    }

    syncCanvasPointerClasses() {
      const inkOn = Boolean(this.active && this.spenMode === 'ink');
      this.canvas?.classList.toggle('pen-active', inkOn);
      this.canvas?.classList.toggle('draw-with-all', Boolean(inkOn && !this.sPenOnly));
      this.canvas?.classList.toggle('has-lasso-selection', Boolean(this.selectedStrokeIndices?.length > 0));
    }

    wakeQuickPill() {
      if (!this.quickPill) return;
      this.quickPill.classList.remove('idle-dim');
      clearTimeout(this._pillIdleTimer);
      this._pillIdleTimer = setTimeout(() => {
        if (!this.drawing && !this.isPenHoverFresh()) {
          this.quickPill?.classList.add('idle-dim');
        }
      }, 4200);
    }

    isNativeAndroidBridge() {
      return Boolean(
        window.PaperInkAndroid && typeof window.PaperInkAndroid.isBarrelPressed === 'function'
      );
    }

    isSPenSideButtonPressed(e) {
      if (e && e.pointerType === 'pen' && this.isNativeAndroidBridge()) {
        try {
          return Boolean(window.PaperInkAndroid.isBarrelPressed());
        } catch (_) {}
      }
      if (window.PaperInkLasso?.isSPenSideButtonPressed) {
        return window.PaperInkLasso.isSPenSideButtonPressed(e);
      }
      if (!e || e.pointerType !== 'pen') return false;
      const type = typeof e.type === 'string' ? e.type : '';
      const hasButtons = typeof e.buttons === 'number';
      const bitPressed = hasButtons && ((e.buttons & 32) !== 0 || (e.buttons & 2) !== 0);
      if (type === 'pointerup' || type === 'pointercancel') return bitPressed;
      if (bitPressed) return true;
      if (type === 'pointerdown' && (e.button === 5 || e.button === 2)) return true;
      return false;
    }

    isPenNibTouching(e) {
      if (window.PaperInkLasso?.isPenNibTouching) {
        return window.PaperInkLasso.isPenNibTouching(e);
      }
      if (!e || e.pointerType !== 'pen') return true;
      if (e.type === 'pointerup' || e.type === 'pointercancel') {
        return typeof e.buttons === 'number' && (e.buttons & 1) !== 0;
      }
      if (typeof e.buttons === 'number' && (e.buttons & 1) !== 0) return true;
      if (typeof e.pressure === 'number' && e.pressure > 0) return true;
      return false;
    }

    /**
     * Ultra-low-latency visual sync for momentary Pen <-> Eraser flips (< 0.05ms):
     * uses cached DOM references without querySelectorAll or heavy palette/nib re-renders.
     */
    syncBarrelVisualFast(isBarrelEraser) {
      this.stage?.classList.toggle('spen-barrel-active', Boolean(isBarrelEraser && this.spenMode === 'ink'));
      const effectiveTool = isBarrelEraser ? 'eraser' : this.tool;
      if (this._toolBtnMap && this._toolBtnMap.size > 0) {
        this._toolBtnMap.forEach((btn, toolKey) => {
          const shouldBeActive = toolKey === effectiveTool;
          if (btn.classList.contains('active') !== shouldBeActive) {
            btn.classList.toggle('active', shouldBeActive);
          }
        });
      }
      if (this.detailOpen && this._detailTitleEl) {
        this._detailTitleEl.textContent = isBarrelEraser
          ? 'Tẩy (Giữ nút S Pen)'
          : TOOL_META[this.tool]?.label || 'Bút S Pen';
      }
      if (this.quickPill && !this.quickPill.classList.contains('hidden')) {
        const isEraser = effectiveTool === 'eraser';
        this._pillEraserEl?.classList.toggle('active', isEraser);
        if (this._pillNameEl) {
          const shortNames = {
            fountain: 'Máy',
            ballpoint: 'Bi',
            calligraphy: 'Cọ',
            pencil: 'Chì',
            highlighter: 'Dạ quang',
            eraser: 'Tẩy',
            lasso: 'Lasso',
          };
          this._pillNameEl.textContent = isBarrelEraser ? 'Tẩy' : shortNames[this.tool] || 'Bút';
        }
        if (this._pillDotEl) {
          this._pillDotEl.style.background = isEraser
            ? 'repeating-linear-gradient(45deg,#888 0 3px,#eee 3px 6px)'
            : this.tool === 'lasso'
            ? 'conic-gradient(from 45deg, var(--accent) 0 50%, var(--md-primary-container) 50%)'
            : this.color === 'auto'
            ? 'linear-gradient(135deg,#1d1d1f 50%,#e4dfd5 50%)'
            : this.color;
        }
      }
    }

    isMomentaryEraserActive() {
      return Boolean(this.barrelEraserActive || this._oneShotHoverEraser || this._thumbHoldEraser);
    }

    /**
     * Momentary S Pen side-button controller:
     * - Desktop / Samsung Internet: Hold button = INSTANT Eraser, Release = INSTANT Auto Pen.
     * - Chrome for Android (Chromium #40241490 StylusTextSelector workaround):
     *   Hover + quick-click S Pen side button arms 1-shot Eraser -> touch & erase freely ->
     *   auto-returns to Pen on nib lift (`0ms`).
     */
    processBarrelButtonTransition(e, erasedAny = false) {
      if (!e || e.pointerType !== 'pen' || this.spenMode !== 'ink') return false;
      const pressed = this.isSPenSideButtonPressed(e);
      const res = window.PaperInkLasso?.stepBarrelState?.(this._barrelState, {
        pressed,
        now: performance.now(),
        drawingActive: Boolean(this.drawing && this._gestureIsEraser),
        erasedAny: Boolean(erasedAny || this.erasedDuringGesture),
        androidHoverOneShot: Boolean(this.isAndroid && !this.isNativeAndroidBridge()),
      });
      if (res) {
        this._barrelState = res.state;
        if (res.action === 'enter-eraser') {
          this.barrelEraserActive = true;
          this.syncBarrelVisualFast(true);
        } else if (res.action === 'arm-oneshot-eraser') {
          this.barrelEraserActive = false;
          this._oneShotHoverEraser = true;
          this.syncBarrelVisualFast(true);
        } else if (res.action === 'exit-eraser') {
          const wasActive = this.isMomentaryEraserActive();
          this.barrelEraserActive = false;
          this._oneShotHoverEraser = false;
          if (this.tool === 'eraser') {
            this.selectTool(this.lastNonEraserTool || 'fountain', false);
          } else if (wasActive) {
            this.syncBarrelVisualFast(this._thumbHoldEraser);
          }
        }
      } else if (pressed !== this.barrelEraserActive) {
        this.barrelEraserActive = pressed;
        this.syncBarrelVisualFast(this.isMomentaryEraserActive());
      }
      return pressed;
    }

    /**
     * Synchronous zero-frame-lag eraser cursor updater (no rAF wait when switching modes!).
     */
    updateEraserCursor(e, forceHide = false) {
      const el = this.eraserCursor || document.getElementById('spen-eraser-cursor');
      if (!el || !this.stage) return;
      this.eraserCursor = el;

      if (forceHide || !e) {
        this._eraserCursorPending = null;
        if (this._eraserCursorRaf) {
          cancelAnimationFrame(this._eraserCursorRaf);
          this._eraserCursorRaf = 0;
        }
        if (!el.classList.contains('hidden')) el.classList.add('hidden');
        if (this.barrelEraserActive) {
          this.barrelEraserActive = false;
          this.syncBarrelVisualFast(this.isMomentaryEraserActive());
        }
        return;
      }

      const sidePressed = this.isSPenSideButtonPressed(e);
      if (sidePressed !== this.barrelEraserActive) {
        this.barrelEraserActive = sidePressed;
        this.syncBarrelVisualFast(this.isMomentaryEraserActive());
      }

      const momentaryActive = sidePressed || this._oneShotHoverEraser || this._thumbHoldEraser;
      const showCursor =
        momentaryActive || (e.pointerType === 'pen' && (this.tool === 'eraser' || this._gestureIsEraser));
      if (!showCursor) {
        this._eraserCursorPending = null;
        if (this._eraserCursorRaf) {
          cancelAnimationFrame(this._eraserCursorRaf);
          this._eraserCursorRaf = 0;
        }
        if (!el.classList.contains('hidden')) el.classList.add('hidden');
        return;
      }

      const m = this.getStageMetrics(false);
      if (!m || m.rectW <= 0 || m.rectH <= 0) return;
      const localX = (e.clientX - m.left) / m.scaleX;
      const localY = (e.clientY - m.top) / m.scaleY;
      const diam = Math.max(20, (this.eraserSize || 18) * 2);
      if (this._lastEraserDiam !== diam) {
        this._lastEraserDiam = diam;
        el.style.width = `${diam}px`;
        el.style.height = `${diam}px`;
      }
      el.style.transform = `translate3d(${Math.round(localX - diam / 2)}px, ${Math.round(localY - diam / 2)}px, 0)`;
      if (el.classList.contains('barrel-active') !== momentaryActive) {
        el.classList.toggle('barrel-active', momentaryActive);
      }
      if (el.classList.contains('hidden')) {
        el.classList.remove('hidden');
      }
    }

    updateStageClearance() {
      const rv = this.readerView || document.getElementById('reader-view');
      const zv = this.zoomViewport || document.getElementById('reader-zoom-viewport') || this.stage;
      if (!rv || !zv || !this.toolbar) return;
      this.readerView = rv;
      this.zoomViewport = zv;

      rv.classList.toggle('pen-bar-open', this.active);
      if (!this.active) {
        rv.style.removeProperty('--pen-stage-scale');
        this.invalidateStageMetrics();
        return;
      }

      requestAnimationFrame(() => {
        if (!this.active || !zv || !this.toolbar) return;
        const isScroll = this.stage?.classList.contains('mode-scroll');
        if (isScroll) {
          rv.style.removeProperty('--pen-stage-scale');
          this.invalidateStageMetrics();
          return;
        }
        const tbRect = this.toolbar.getBoundingClientRect();
        const rvRect = rv.getBoundingClientRect();
        const stageTop = rvRect.top + zv.offsetTop;
        const naturalH = Math.max(1, zv.offsetHeight);
        // Reserve 14px breathing room above pen-toolbar so nib buttons NEVER touch book content!
        const safeBottomY = tbRect.height > 0 ? tbRect.top - 14 : rvRect.bottom - 122;
        const availH = Math.max(180, safeBottomY - stageTop);
        const ratio = Math.min(1, Math.max(0.72, availH / naturalH));
        rv.style.setProperty('--pen-stage-scale', ratio.toFixed(4));
        if (tbRect.height > 0 && this.detailPanel) {
          const panelBottom = Math.max(96, Math.round(window.innerHeight - tbRect.top + 10));
          this.detailPanel.style.setProperty('--pen-detail-bottom', `${panelBottom}px`);
        }
        this.invalidateStageMetrics();
      });
    }

    syncQuickPillUI() {
      if (!this.quickPill) return;
      const shouldShow = Boolean(
        this.bookId && !this.active && (this.spenDetectedInSession || this.strokes.length > 0 || this.spenMode === 'text')
      );
      this.quickPill.classList.toggle('hidden', !shouldShow);
      this.readerView?.classList.toggle('spen-pill-visible', shouldShow);
      this.syncSPenModeClasses();
      if (!shouldShow) return;

      const isInkMode = this.spenMode === 'ink';
      document.getElementById('spen-pill-ink-tools')?.classList.toggle('hidden', !isInkMode);

      const isEraser = this.tool === 'eraser' || this.barrelEraserActive;
      const dotEl = document.getElementById('spen-pill-color-dot');
      const nameEl = document.getElementById('spen-pill-tool-name');
      const erBtn = document.getElementById('spen-pill-eraser-btn');
      const undoBtn = document.getElementById('spen-pill-undo-btn');

      const shortNames = {
        fountain: 'Máy',
        ballpoint: 'Bi',
        calligraphy: 'Cọ',
        pencil: 'Chì',
        highlighter: 'Dạ quang',
        eraser: 'Tẩy',
        lasso: 'Lasso',
      };

      if (dotEl) {
        dotEl.style.background = isEraser
          ? 'repeating-linear-gradient(45deg,#888 0 3px,#eee 3px 6px)'
          : this.tool === 'lasso'
          ? 'conic-gradient(from 45deg, var(--accent) 0 50%, var(--md-primary-container) 50%)'
          : this.color === 'auto'
          ? 'linear-gradient(135deg,#1d1d1f 50%,#e4dfd5 50%)'
          : this.color;
      }
      if (nameEl) {
        nameEl.textContent = this.barrelEraserActive
          ? 'Tẩy'
          : shortNames[this.tool] || 'Bút';
      }
      if (erBtn) {
        erBtn.classList.toggle('active', isEraser);
      }
      if (undoBtn) {
        undoBtn.disabled = this.undoStack.length === 0 && this.strokes.length === 0;
      }
    }

    loadHoldStraightenPref() {
      const fallback = { enabled: true, sec: 0.4 };
      try {
        const raw = localStorage.getItem('paperink_hold_straighten_v1');
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        const sec = window.PaperInkPerf?.clampHoldStraightenSec
          ? window.PaperInkPerf.clampHoldStraightenSec(parsed?.sec, 0.4)
          : Math.round(Math.max(0.2, Math.min(1.5, Number(parsed?.sec) || 0.4)) * 10) / 10;
        return {
          enabled: parsed?.enabled !== false,
          sec,
        };
      } catch (_) {
        return fallback;
      }
    }

    saveHoldStraightenPref() {
      const sec = window.PaperInkPerf?.clampHoldStraightenSec
        ? window.PaperInkPerf.clampHoldStraightenSec(this.holdStraightenSec, 0.4)
        : Math.round(Math.max(0.2, Math.min(1.5, Number(this.holdStraightenSec) || 0.4)) * 10) / 10;
      this.holdStraightenSec = sec;
      try {
        localStorage.setItem(
          'paperink_hold_straighten_v1',
          JSON.stringify({ enabled: Boolean(this.holdStraightenEnabled), sec })
        );
      } catch (_) {}
    }

    getHoldStraightenMs() {
      const sec = window.PaperInkPerf?.clampHoldStraightenSec
        ? window.PaperInkPerf.clampHoldStraightenSec(this.holdStraightenSec, 0.4)
        : Math.max(0.2, Math.min(1.5, Number(this.holdStraightenSec) || 0.4));
      return Math.round(sec * 1000);
    }

    isDrawingPenTool(tool) {
      const t = this.normalizeTool(tool);
      return t !== 'eraser' && t !== 'lasso';
    }

    saveCurrentBookPenPrefs() {
      if (!this.bookId) return;
      this.toolPrefs[this.tool] = {
        width: this.width,
        opacity: this.opacity,
        color: this.color,
      };
      const rawSnapshot = {
        tool: this.tool,
        lastNonEraserTool: this.lastNonEraserTool,
        color: this.color,
        width: this.width,
        opacity: this.opacity,
        activePaletteId: this.activePaletteId,
        straightHighlighter: this.straightHighlighter,
        holdStraightenEnabled: this.holdStraightenEnabled,
        holdStraightenSec: this.holdStraightenSec,
        eraserMode: this.eraserMode,
        eraserSize: this.eraserSize,
        toolPrefs: { ...this.toolPrefs },
        updatedAt: Date.now(),
      };
      const snapshot = window.PaperInkLasso?.sanitizeBookPenPrefs
        ? window.PaperInkLasso.sanitizeBookPenPrefs(rawSnapshot)
        : rawSnapshot;
      if (!this._bookPenPrefsCache) {
        try {
          const cacheRaw = localStorage.getItem('paperink_book_pen_prefs_v1');
          this._bookPenPrefsCache = cacheRaw ? JSON.parse(cacheRaw) : {};
        } catch (_) {
          this._bookPenPrefsCache = {};
        }
      }
      this._bookPenPrefsCache[this.bookId] = snapshot;
      const targetBookId = this.bookId;
      clearTimeout(this._saveBookPrefsTimer);
      this._saveBookPrefsTimer = setTimeout(() => {
        try {
          localStorage.setItem('paperink_book_pen_prefs_v1', JSON.stringify(this._bookPenPrefsCache || {}));
        } catch (_) {}
        this.onSaveBookPenPrefs?.(targetBookId, snapshot);
      }, 120);
    }

    applyBookPenPrefs(bookId) {
      if (!bookId) return;
      let raw = this.getBookPenPrefs?.(bookId) || null;
      if (!raw) {
        try {
          const cacheRaw = localStorage.getItem('paperink_book_pen_prefs_v1');
          const cache = cacheRaw ? JSON.parse(cacheRaw) : null;
          if (cache && cache[bookId]) raw = cache[bookId];
        } catch (_) {}
      }
      const prefs = window.PaperInkLasso?.sanitizeBookPenPrefs
        ? window.PaperInkLasso.sanitizeBookPenPrefs(raw)
        : raw;
      if (!prefs) return;

      this.tool =
        prefs.tool === 'lasso' || prefs.tool === 'eraser'
          ? prefs.lastNonEraserTool || 'fountain'
          : this.normalizeTool(prefs.tool);
      this.lastNonEraserTool = prefs.lastNonEraserTool || 'fountain';
      this.color = prefs.color || 'auto';
      this.width = prefs.width ?? 2.4;
      this.opacity = prefs.opacity ?? 0.96;
      this.activePaletteId = prefs.activePaletteId || 'essential';
      this.straightHighlighter = Boolean(prefs.straightHighlighter);
      if (typeof prefs.holdStraightenEnabled === 'boolean') {
        this.holdStraightenEnabled = prefs.holdStraightenEnabled;
      }
      if (typeof prefs.holdStraightenSec === 'number' && Number.isFinite(prefs.holdStraightenSec)) {
        this.holdStraightenSec = window.PaperInkPerf?.clampHoldStraightenSec
          ? window.PaperInkPerf.clampHoldStraightenSec(prefs.holdStraightenSec, 0.4)
          : Math.round(Math.max(0.2, Math.min(1.5, prefs.holdStraightenSec)) * 10) / 10;
      }
      this.eraserMode = prefs.eraserMode === 'area' ? 'area' : 'stroke';
      this.eraserSize = prefs.eraserSize || 18;
      if (prefs.toolPrefs && typeof prefs.toolPrefs === 'object') {
        this.toolPrefs = structuredClone(prefs.toolPrefs);
      }
      this._loadedPrefBookId = bookId;
    }

    setActive(flag) {
      this.active = Boolean(flag);
      if (this.active && this.spenMode === 'text') {
        this.spenMode = 'ink';
        try {
          localStorage.setItem('paperink_spen_mode', 'ink');
        } catch (_) {}
      }
      if (!this.active) {
        this.setDetailOpen(false);
        this.clearLassoSelection(false);
      }
      this.syncSPenModeClasses();
      this.syncCanvasPointerClasses();
      this.toolbar?.classList.toggle('open', this.active);
      document.getElementById('hud-pen-btn')?.classList.toggle('active', this.active);
      document.getElementById('hud-pen-btn')?.setAttribute('aria-pressed', String(this.active));
      this.updateStageClearance();
      this.onActiveChange?.(this.active);
      this.syncToolbarUI();
    }

    setDetailOpen(flag) {
      this.detailOpen = Boolean(flag && this.active);
      this.detailPanel?.classList.toggle('open', this.detailOpen);
      document.getElementById('pen-expand-btn')?.classList.toggle('active', this.detailOpen);
      if (this.detailOpen) {
        if (this.toolbar && this.detailPanel) {
          const tbRect = this.toolbar.getBoundingClientRect();
          if (tbRect.height > 0) {
            const panelBottom = Math.max(96, Math.round(window.innerHeight - tbRect.top + 10));
            this.detailPanel.style.setProperty('--pen-detail-bottom', `${panelBottom}px`);
          }
        }
        this.renderPreviewWave();
        if (this.detailTab === 'color' && this.activePaletteId === 'spectrum' && this.spectrumWheel) {
          requestAnimationFrame(() => {
            this.spectrumWheel.setHex(resolveStrokeColor(this.color), true);
            this.renderRecentColors();
          });
        }
      }
      document.getElementById('pen-spectrum-btn')?.classList.toggle(
        'active',
        Boolean(this.detailOpen && this.detailTab === 'color' && this.activePaletteId === 'spectrum')
      );
    }

    setDetailTab(tab) {
      this.detailTab = tab === 'color' ? 'color' : 'stroke';
      this.syncToolbarUI();
    }

    syncPenNibColors() {
      const drawingTools = new Set(['fountain', 'ballpoint', 'calligraphy', 'pencil', 'highlighter']);
      document.querySelectorAll('.pen-tool-btn[data-pentool]').forEach((btn) => {
        const t = this.normalizeTool(btn.dataset.pentool);
        if (!drawingTools.has(t)) return;
        const rawColor =
          t === this.tool
            ? this.color
            : this.toolPrefs?.[t]?.color || (t === 'highlighter' ? '#FDD835' : t === 'ballpoint' ? '#0B57D0' : 'auto');
        btn.style.setProperty('--nib-ink', resolveStrokeColor(rawColor));
      });
    }

    setSPenOnly(flag) {
      this.sPenOnly = Boolean(flag);
      try {
        localStorage.setItem('paperink_spen_smart_mode', this.sPenOnly ? '1' : '0');
      } catch (_) {}
      this.syncCanvasPointerClasses();
      this.syncToolbarUI();
    }

    selectTool(nextTool, allowTogglePanel = false) {
      const norm = this.normalizeTool(nextTool);
      this.barrelEraserActive = false;
      if (allowTogglePanel && this.tool === norm) {
        this.setDetailOpen(!this.detailOpen);
        return;
      }
      if (norm !== 'lasso' && this.selectedStrokeIndices?.length) {
        this.clearLassoSelection(true);
      }
      if (this.tool !== 'eraser' && this.tool !== 'lasso') {
        this.lastNonEraserTool = this.tool;
      }
      // Save current tool state
      this.toolPrefs[this.tool] = {
        width: this.width,
        opacity: this.opacity,
        color: this.color,
      };
      this.tool = norm;
      if (norm !== 'eraser' && norm !== 'lasso') {
        this.lastNonEraserTool = norm;
      }
      const pref = this.toolPrefs[norm] || TOOL_META[norm];
      this.width = pref.width ?? TOOL_META[norm].defaultWidth;
      this.opacity = pref.opacity ?? TOOL_META[norm].defaultOpacity;
      if (norm === 'highlighter') {
        this.color = pref.color && pref.color !== 'auto' ? pref.color : '#FDD835';
      } else if (norm !== 'eraser' && norm !== 'lasso' && pref.color) {
        this.color = pref.color;
      }
      this.saveCurrentBookPenPrefs();
      this.syncToolbarUI();
    }

    loadPage({ bookId, pageKey, strokes, chapterAnchoredStrokes, meta }) {
      const perf = window.PaperInkPerf;
      const switchedBook = bookId && bookId !== this._loadedPrefBookId;
      this.bookId = bookId;
      this.pageKey = pageKey;
      this.pageMeta = meta || null;
      const rawLegacy = Array.isArray(strokes) ? strokes.filter((s) => s && !s.anchor) : [];
      this._legacyPageStrokes = perf ? perf.shallowCloneStrokes(rawLegacy) : rawLegacy.slice();
      this._chapterAnchoredSource = Array.isArray(chapterAnchoredStrokes)
        ? chapterAnchoredStrokes.slice()
        : [];
      this._visibleAnchoredIds = new Set();
      this.undoStack = [];
      this.redoStack = [];
      this._committedExcludeSet = null;
      this.clearLassoSelection(false);
      this.clearLiveCanvas();
      if (switchedBook) {
        this.applyBookPenPrefs(bookId);
      }
      this.resizeCanvas();
      this.updateStageClearance();
      this.reprojectAnchoredStrokes(false);
      this.redraw();
      this.syncToolbarUI();
    }

    buildProjectionContext(targetPageOverride = null, widthOverride = null, heightOverride = null) {
      const base = this.getInkViewContext?.(targetPageOverride);
      if (!base) return null;
      const metrics = this.getStageMetrics(false);
      if (!metrics) return null;
      return {
        ...base,
        stageMetrics: metrics,
        width: widthOverride || this.cssW || metrics.cssW,
        height: heightOverride || this.cssH || metrics.cssH,
      };
    }

    captureAnchorForStroke(stroke) {
      const mod = window.PaperInkTextAnchor;
      if (!mod?.captureStrokeAnchor || !stroke) return null;
      const ctx = this.buildProjectionContext(null);
      if (!ctx) return null;
      return mod.captureStrokeAnchor({
        stroke,
        chapterIndex: ctx.chapterIndex,
        isPdf: ctx.isPdf,
        textIndex: ctx.textIndex,
        contentEl: ctx.contentEl,
        maskEl: ctx.maskEl,
        stageMetrics: ctx.stageMetrics,
        fontSize: ctx.fontSize,
      });
    }

    projectStrokesForTargetPage(chapterAnchoredList, legacyList, targetPageIdx, width, height) {
      const mod = window.PaperInkTextAnchor;
      const out = Array.isArray(legacyList) ? legacyList.filter((s) => s && !s.anchor) : [];
      if (!Array.isArray(chapterAnchoredList) || !chapterAnchoredList.length || !mod?.projectStrokeForView) {
        return out;
      }
      const ctx = this.buildProjectionContext(targetPageIdx, width, height);
      if (!ctx) return out;
      for (const s of chapterAnchoredList) {
        if (!s || !s.anchor) continue;
        const proj = mod.projectStrokeForView(s, ctx);
        if (proj && proj.visible && proj.stroke) {
          out.push(proj.stroke);
        }
      }
      return out;
    }

    reprojectAnchoredStrokes(shouldRedraw = true) {
      if (this.drawing || this.lassoInteraction) return;
      const mod = window.PaperInkTextAnchor;
      const visibleAnchored = [];
      const visIds = new Set();

      if (this._chapterAnchoredSource.length && mod?.projectStrokeForView) {
        const ctx = this.buildProjectionContext(null);
        if (ctx) {
          for (const s of this._chapterAnchoredSource) {
            if (!s || !s.anchor) continue;
            const proj = mod.projectStrokeForView(s, ctx);
            if (proj && proj.visible && proj.stroke) {
              visibleAnchored.push(proj.stroke);
              if (s.id) visIds.add(s.id);
            }
          }
        }
      }

      this._visibleAnchoredIds = visIds;
      this.strokes = [...this._legacyPageStrokes, ...visibleAnchored];
      if (shouldRedraw) {
        this.redraw();
        this.syncToolbarDynamicState();
      }
    }

    scheduleScrollReproject() {
      if (!this.bookId || !this._chapterAnchoredSource.length || this.drawing) return;
      if (this._scrollReprojectRaf) return;
      this._scrollReprojectRaf = requestAnimationFrame(() => {
        this._scrollReprojectRaf = 0;
        if (!this.bookId || this.drawing) return;
        this.invalidateStageMetrics();
        this.reprojectAnchoredStrokes(true);
      });
    }

    clearContext() {
      this.setActive(false);
      this.setPenInRange(false);
      this.updateEraserCursor(null, true);
      this.clearLassoSelection(false);
      this.clearLiveCanvas();
      if (this._scrollReprojectRaf) {
        cancelAnimationFrame(this._scrollReprojectRaf);
        this._scrollReprojectRaf = 0;
      }
      this._committedExcludeSet = null;
      this.invalidateStageMetrics();
      this.penHovering = false;
      this.penDown = false;
      this.bookId = null;
      this.pageKey = null;
      this._loadedPrefBookId = null;
      this.strokes = [];
      this._legacyPageStrokes = [];
      this._chapterAnchoredSource = [];
      this._visibleAnchoredIds = new Set();
      this.undoStack = [];
      this.redoStack = [];
      this.quickPill?.classList.add('hidden');
      this.readerView?.classList.remove('spen-pill-visible', 'pen-bar-open');
      if (this.ctx && this.canvas) {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    resizeCanvas() {
      if (!this.canvas || !this.stage) return;
      const metrics = this.getStageMetrics(true);
      const perf = window.PaperInkPerf;
      const dpr = perf ? perf.clampInkDpr(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 2);
      // Use unscaled layout box (clientWidth/clientHeight) so CSS transform:scale() keeps crisp native ink coordinates!
      const w = metrics ? metrics.cssW : Math.max(1, Math.floor(this.stage.clientWidth || 1));
      const h = metrics ? metrics.cssH : Math.max(1, Math.floor(this.stage.clientHeight || 1));
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      if (this.liveCanvas && (this.liveCanvas.width !== targetW || this.liveCanvas.height !== targetH)) {
        this.liveCanvas.width = targetW;
        this.liveCanvas.height = targetH;
      }
      this.cssW = w;
      this.cssH = h;
      this.dpr = dpr;
    }

    clearLassoSelection(shouldRedraw = true) {
      this.lassoPath = null;
      this.selectedStrokeIndices = [];
      this.lassoSelectionBox = null;
      this.lassoSelectionAngle = 0;
      this.lassoInteraction = null;
      this._committedExcludeSet = null;
      this.selectionBar?.classList.add('hidden');
      this.syncCanvasPointerClasses();
      if (shouldRedraw) this.redraw();
    }

    selectAllStrokes() {
      if (!this.strokes.length) {
        this.toast?.('Trang này chưa có nét viết nào để chọn');
        return;
      }
      if (this.tool !== 'lasso') this.selectTool('lasso', false);
      this.selectedStrokeIndices = this.strokes.map((_, idx) => idx);
      this.lassoSelectionAngle = 0;
      this.updateLassoSelectionBox();
      this.redraw();
    }

    updateLassoSelectionBox() {
      if (!this.selectedStrokeIndices?.length || !window.PaperInkLasso) {
        this.lassoSelectionBox = null;
        this.selectionBar?.classList.add('hidden');
        this.syncCanvasPointerClasses();
        return;
      }
      const W = this.cssW || this.stage?.clientWidth || 1;
      const H = this.cssH || this.stage?.clientHeight || 1;
      this.lassoSelectionBox = window.PaperInkLasso.getStrokesBoundingBoxPx(
        this.strokes,
        W,
        H,
        this.selectedStrokeIndices,
        10
      );
      this.syncCanvasPointerClasses();
      this.positionSelectionBar();
    }

    positionSelectionBar() {
      const bar = this.selectionBar || document.getElementById('ink-selection-bar');
      if (!bar) return;
      this.selectionBar = bar;
      if (!this.lassoSelectionBox || !this.selectedStrokeIndices?.length) {
        bar.classList.add('hidden');
        return;
      }
      const countEl = document.getElementById('lasso-sel-count');
      if (countEl) {
        const deg = Math.round(((this.lassoSelectionAngle || 0) * 180) / Math.PI);
        countEl.textContent = Math.abs(deg) >= 1
          ? `${this.selectedStrokeIndices.length} nét · ${deg}°`
          : `${this.selectedStrokeIndices.length} nét`;
      }
      bar.classList.remove('hidden');
      const W = this.cssW || this.stage?.clientWidth || 360;
      const H = this.cssH || this.stage?.clientHeight || 640;
      const barW = Math.min(W - 16, bar.offsetWidth || 230);
      const barH = bar.offsetHeight || 36;
      const box = this.lassoSelectionBox;
      let left = Math.round(box.cx - barW * 0.5);
      left = Math.max(8, Math.min(W - barW - 8, left));
      const handles = window.PaperInkLasso?.computeSelectionHandlesPx?.(box, this.lassoSelectionAngle || 0);
      const allYs = handles
        ? [handles.nw.y, handles.ne.y, handles.se.y, handles.sw.y, handles.rotate.y]
        : [box.minY - 28, box.maxY];
      const visualMinY = Math.min(...allYs);
      const visualMaxY = Math.max(...allYs);
      // Prefer placing bar cleanly below all rotated handles, or above highest handle if near bottom
      let top = Math.round(visualMaxY + 20);
      if (top + barH > H - 10) {
        top = Math.max(8, Math.round(visualMinY - 20 - barH));
      }
      bar.style.left = `${left}px`;
      bar.style.top = `${top}px`;
    }

    deleteSelectedStrokes() {
      if (!this.selectedStrokeIndices?.length) return;
      this.pushUndoSnapshot();
      const selSet = new Set(this.selectedStrokeIndices);
      this.strokes = this.strokes.filter((_, idx) => !selSet.has(idx));
      this.clearLassoSelection(false);
      this.redraw();
      this.persist();
      this.toast?.('Đã xóa các nét bút đã chọn');
    }

    duplicateSelectedStrokes() {
      if (!this.selectedStrokeIndices?.length || !window.PaperInkLasso) return;
      this.pushUndoSnapshot();
      const W = this.cssW || 360;
      const H = this.cssH || 640;
      const box = this.lassoSelectionBox || window.PaperInkLasso.getStrokesBoundingBoxPx(this.strokes, W, H, this.selectedStrokeIndices);
      const newIndices = [];
      for (const idx of this.selectedStrokeIndices) {
        const orig = this.strokes[idx];
        if (!orig) continue;
        const copy = window.PaperInkLasso.transformStrokePx(
          { ...structuredClone(orig), id: uid('s'), anchor: null, _liveSubStrokes: null },
          { cx: box.cx, cy: box.cy, dx: 20, dy: 20, scaleX: 1, scaleY: 1, angleRad: 0, W, H }
        );
        const newAnchor = this.captureAnchorForStroke(copy);
        if (newAnchor) copy.anchor = newAnchor;
        newIndices.push(this.strokes.length);
        this.strokes.push(copy);
      }
      this.selectedStrokeIndices = newIndices;
      this.lassoSelectionAngle = 0;
      this.updateLassoSelectionBox();
      this.redraw();
      this.persist();
      this.toast?.('Đã nhân đôi các nét đã chọn');
    }

    drawLassoOverlay(ctx) {
      const W = this.cssW || 1;
      const H = this.cssH || 1;
      // 1. Freehand Lasso loop being drawn
      if (this.lassoPath && this.lassoPath.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#6750A4';
        ctx.fillStyle = 'rgba(103, 80, 164, 0.10)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(this.lassoPath[0][0], this.lassoPath[0][1]);
        for (let i = 1; i < this.lassoPath.length; i++) {
          ctx.lineTo(this.lassoPath[i][0], this.lassoPath[i][1]);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2. Bounding box + resize corner handles + top rotation knob
      if (this.selectedStrokeIndices?.length > 0 && this.lassoSelectionBox && window.PaperInkLasso) {
        const box = this.lassoSelectionBox;
        const angle = this.lassoSelectionAngle || 0;
        const handles = window.PaperInkLasso.computeSelectionHandlesPx(box, angle, 28);

        ctx.save();
        ctx.translate(box.cx, box.cy);
        ctx.rotate(angle);
        const hw = box.width * 0.5;
        const hh = box.height * 0.5;

        // Soft tint over selected region
        ctx.fillStyle = 'rgba(103, 80, 164, 0.06)';
        ctx.fillRect(-hw, -hh, box.width, box.height);

        // Dashed M3 Primary bounding outline
        ctx.strokeStyle = '#6750A4';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(-hw, -hh, box.width, box.height);

        // Stem line up to rotation knob
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(0, -hh);
        ctx.lineTo(0, -hh - 28);
        ctx.stroke();
        ctx.restore();

        // Draw corner resize handles & rotation handle
        const drawKnob = (pt, r, isRotate) => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fillStyle = isRotate ? '#6750A4' : '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = isRotate ? '#FFFFFF' : '#6750A4';
          ctx.stroke();
          if (isRotate) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
          }
          ctx.restore();
        };

        for (const k of ['nw', 'ne', 'se', 'sw']) {
          drawKnob(handles[k], 6.5, false);
        }
        drawKnob(handles.rotate, 8.5, true);

        // Live degree readout pill during active rotate gesture
        if (this.lassoInteraction?.mode === 'rotate') {
          const deg = Math.round((angle * 180) / Math.PI);
          ctx.save();
          const label = `${deg}°`;
          const rx = Math.max(24, Math.min(W - 44, handles.rotate.x + 18));
          const ry = Math.max(16, Math.min(H - 16, handles.rotate.y - 4));
          ctx.fillStyle = 'rgba(29, 27, 32, 0.88)';
          ctx.beginPath();
          ctx.roundRect?.(rx, ry - 11, 38, 22, 11);
          if (!ctx.roundRect) ctx.rect(rx, ry - 11, 38, 22);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, rx + 19, ry);
          ctx.restore();
        }
      }
    }

    clearLiveCanvas() {
      this._liveDrawnCount = 0;
      this._liveStrokeId = null;
      this._liveNeedsFullClear = false;
      if (this._liveRafId) {
        cancelAnimationFrame(this._liveRafId);
        this._liveRafId = 0;
      }
      if (this.liveCtx && this.liveCanvas) {
        this.liveCtx.setTransform(1, 0, 0, 1, 0, 0);
        this.liveCtx.clearRect(0, 0, this.liveCanvas.width, this.liveCanvas.height);
      }
    }

    redrawCommitted() {
      if (!this.ctx || !this.canvas) return;
      const ctx = this.ctx;
      const W = this.cssW || 1;
      const H = this.cssH || 1;
      const dpr = this.dpr || 1;
      const exclude = this._committedExcludeSet;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < this.strokes.length; i++) {
        if (exclude && exclude.has(i)) continue;
        this.drawStroke(ctx, this.strokes[i], W, H);
      }
      ctx.restore();
    }

    commitSingleStrokeToCanvas(stroke) {
      if (!this.ctx || !this.canvas || !stroke) return;
      const ctx = this.ctx;
      const W = this.cssW || 1;
      const H = this.cssH || 1;
      const dpr = this.dpr || 1;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.drawStroke(ctx, stroke, W, H);
      ctx.restore();
    }

    scheduleCommittedRedraw() {
      if (this._committedRafId) return;
      this._committedRafId = requestAnimationFrame(() => {
        this._committedRafId = 0;
        this.redrawCommitted();
      });
    }

    renderLiveOverlayOnly() {
      if (!this.liveCtx || !this.liveCanvas) return;
      const lctx = this.liveCtx;
      const W = this.cssW || 1;
      const H = this.cssH || 1;
      const dpr = this.dpr || 1;
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, this.liveCanvas.width, this.liveCanvas.height);
      if (
        (this.lassoPath && this.lassoPath.length >= 2) ||
        (this.selectedStrokeIndices?.length > 0 && this.lassoSelectionBox)
      ) {
        lctx.save();
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawLassoOverlay(lctx);
        lctx.restore();
      }
      this._liveStrokeId = null;
      this._liveDrawnCount = 0;
    }

    drawStrokeIncrementalRange(ctx, stroke, startIdx, endIdx, W, H) {
      const pts = stroke?.points;
      if (!pts || endIdx <= startIdx) return;
      const tool = this.normalizeTool(stroke.tool);
      const color = resolveStrokeColor(stroke.color);
      const baseW = Number(stroke.width) || TOOL_META[tool]?.defaultWidth || 2.4;
      const baseAlpha =
        typeof stroke.opacity === 'number'
          ? Math.max(0.08, Math.min(1, stroke.opacity))
          : TOOL_META[tool]?.defaultOpacity ?? 0.96;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (startIdx === 0 && endIdx === 1) {
        if (tool === 'pencil') {
          ctx.globalAlpha = baseAlpha * 0.72;
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, Math.max(0.9, baseW * 0.5), 0, Math.PI * 2);
          ctx.fill();
        } else if (tool === 'ballpoint') {
          ctx.globalAlpha = baseAlpha;
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, Math.max(0.7, baseW * 0.5), 0, Math.PI * 2);
          ctx.fill();
        } else if (tool === 'calligraphy') {
          ctx.globalAlpha = baseAlpha;
          const r = Math.max(1.0, (baseW * (0.4 + (pts[0][2] ?? 0.5))) / 2);
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = baseAlpha;
          const p = pts[0][2] ?? 0.5;
          const r = Math.max(0.8, (baseW * (0.48 + 0.85 * p)) / 2);
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        return;
      }

      const iFrom = Math.max(1, startIdx);
      if (tool === 'pencil') {
        for (let i = iFrom; i < endIdx; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const x0 = p0[0] * W;
          const y0 = p0[1] * H;
          const x1 = p1[0] * W;
          const y1 = p1[1] * H;
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          const segW = Math.max(1.0, baseW * (0.68 + 0.65 * pMid));
          ctx.globalAlpha = baseAlpha * (0.42 + 0.34 * pMid);
          ctx.lineWidth = segW;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          const dist = Math.hypot(x1 - x0, y1 - y0);
          const steps = Math.max(1, Math.min(4, Math.ceil(dist / 3.2)));
          ctx.globalAlpha = baseAlpha * (0.38 + 0.35 * pMid);
          const seedBase = stroke.id ? stroke.id.charCodeAt(stroke.id.length - 1) : 3;
          for (let k = 0; k < steps; k++) {
            const frac = k / steps;
            const seed = i * 31 + k * 7 + seedBase;
            const jx = (grainRand(seed) - 0.5) * segW * 0.95;
            const jy = (grainRand(seed + 19) - 0.5) * segW * 0.95;
            const gx = x0 + (x1 - x0) * frac + jx;
            const gy = y0 + (y1 - y0) * frac + jy;
            const r = Math.max(0.45, segW * (0.14 + grainRand(seed + 41) * 0.16));
            ctx.fillRect(gx, gy, r * 1.4, r * 1.4);
          }
        }
        ctx.restore();
        return;
      }

      ctx.globalAlpha = baseAlpha;
      if (tool === 'ballpoint') {
        for (let i = iFrom; i < endIdx; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          ctx.lineWidth = Math.max(0.8, baseW * (0.84 + 0.3 * pMid));
          this.strokeSmoothSeg(ctx, pts, i, W, H);
        }
      } else if (tool === 'calligraphy') {
        for (let i = iFrom; i < endIdx; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          const speed = Math.hypot((p1[0] - p0[0]) * W, (p1[1] - p0[1]) * H);
          const velThin = Math.max(0.55, Math.min(1.18, 1.16 - speed * 0.018));
          const edgeTaper = i < 3 ? 0.55 + (i / 3) * 0.45 : 1;
          ctx.lineWidth = Math.max(0.8, baseW * (0.22 + 1.58 * pMid) * velThin * edgeTaper);
          this.strokeSmoothSeg(ctx, pts, i, W, H);
        }
      } else {
        const nibAngle = -Math.PI * 0.24;
        for (let i = iFrom; i < endIdx; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          const dx = (p1[0] - p0[0]) * W;
          const dy = (p1[1] - p0[1]) * H;
          const nibFactor = 0.54 + 0.56 * Math.abs(Math.sin(Math.atan2(dy, dx) - nibAngle));
          ctx.lineWidth = Math.max(0.8, baseW * (0.42 + 0.92 * pMid) * nibFactor);
          this.strokeSmoothSeg(ctx, pts, i, W, H);
        }
      }
      ctx.restore();
    }

    renderLiveFrame(forceFullClear = false) {
      if (!this.liveCtx || !this.liveCanvas) {
        this.redraw();
        return;
      }
      const lctx = this.liveCtx;
      const W = this.cssW || 1;
      const H = this.cssH || 1;
      const dpr = this.dpr || 1;

      if (this.lassoInteraction) {
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, this.liveCanvas.width, this.liveCanvas.height);
        lctx.save();
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const idx of this.selectedStrokeIndices || []) {
          if (this.strokes[idx]) {
            this.drawStroke(lctx, this.strokes[idx], W, H);
          }
        }
        this.drawLassoOverlay(lctx);
        lctx.restore();
        return;
      }

      if (this.lassoPath && this.lassoPath.length >= 2) {
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, this.liveCanvas.width, this.liveCanvas.height);
        lctx.save();
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawLassoOverlay(lctx);
        lctx.restore();
        return;
      }

      const stroke = this.currentStroke;
      if (!stroke) {
        this.renderLiveOverlayOnly();
        return;
      }

      const tool = this.normalizeTool(stroke.tool);
      const pts = stroke.points;

      // Highlighter requires full single-stroke clear to avoid alpha stacking
      if (tool === 'highlighter' || forceFullClear || this._liveNeedsFullClear) {
        this._liveNeedsFullClear = false;
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, this.liveCanvas.width, this.liveCanvas.height);
        lctx.save();
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawStroke(lctx, stroke, W, H);
        lctx.restore();
        this._liveStrokeId = stroke.id;
        this._liveDrawnCount = pts.length;
        return;
      }

      if (this._liveStrokeId !== stroke.id) {
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, this.liveCanvas.width, this.liveCanvas.height);
        this._liveStrokeId = stroke.id;
        this._liveDrawnCount = 0;
      }

      if (pts.length > this._liveDrawnCount) {
        lctx.save();
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawStrokeIncrementalRange(lctx, stroke, this._liveDrawnCount, pts.length, W, H);
        lctx.restore();
        this._liveDrawnCount = pts.length;
      }
    }

    scheduleLiveRender(fullClear = false) {
      if (fullClear) this._liveNeedsFullClear = true;
      if (this._liveRafId) return;
      this._liveRafId = requestAnimationFrame(() => {
        this._liveRafId = 0;
        this.renderLiveFrame(false);
      });
    }

    redraw() {
      this.redrawCommitted();
      if (this.currentStroke || this.lassoInteraction || this.lassoPath) {
        this.renderLiveFrame(true);
      } else {
        this.renderLiveOverlayOnly();
      }
    }

    renderDetachedInkCanvas(strokes, width, height) {
      if (!Array.isArray(strokes) || strokes.length === 0) return null;
      const w = Math.max(1, Math.floor(width || this.cssW || 360));
      const h = Math.max(1, Math.floor(height || this.cssH || 640));
      const perf = window.PaperInkPerf;
      const dpr = perf ? perf.clampInkDpr(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 2);
      const cv = document.createElement('canvas');
      cv.className = 'turn-page-ink-layer';
      cv.width = Math.floor(w * dpr);
      cv.height = Math.floor(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      const ctx = cv.getContext('2d');
      if (!ctx) return null;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const stroke of strokes) {
        this.drawStroke(ctx, stroke, w, h);
      }
      ctx.restore();
      return cv;
    }

    drawStroke(ctx, stroke, W, H) {
      if (Array.isArray(stroke._liveSubStrokes) && stroke._liveSubStrokes.length > 1) {
        for (const subPts of stroke._liveSubStrokes) {
          this.drawStroke(ctx, { ...stroke, points: subPts, _liveSubStrokes: null }, W, H);
        }
        return;
      }
      const pts = stroke.points;
      if (!pts || pts.length === 0) return;

      const tool = this.normalizeTool(stroke.tool);
      const color = resolveStrokeColor(stroke.color);
      const scaleFactor =
        typeof stroke._renderScale === 'number' && Number.isFinite(stroke._renderScale)
          ? Math.max(0.7, Math.min(1.75, stroke._renderScale))
          : 1;
      const baseW = (Number(stroke.width) || TOOL_META[tool]?.defaultWidth || 2.4) * scaleFactor;
      const baseAlpha =
        typeof stroke.opacity === 'number'
          ? Math.max(0.08, Math.min(1, stroke.opacity))
          : TOOL_META[tool]?.defaultOpacity ?? 0.96;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineJoin = 'round';

      // ---- 1. CHISEL-TIP HIGHLIGHTER ----
      if (tool === 'highlighter') {
        ctx.globalAlpha = baseAlpha;
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'bevel';
        ctx.lineWidth = Math.max(10, baseW * 4.4);
        ctx.beginPath();
        ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
        if (pts.length === 1) {
          ctx.lineTo(pts[0][0] * W + 1, pts[0][1] * H);
        } else {
          for (let i = 1; i < pts.length; i++) {
            const prev = pts[i - 1];
            const cur = pts[i];
            const midX = (prev[0] + cur[0]) * 0.5 * W;
            const midY = (prev[1] + cur[1]) * 0.5 * H;
            ctx.quadraticCurveTo(prev[0] * W, prev[1] * H, midX, midY);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last[0] * W, last[1] * H);
        }
        ctx.stroke();
        ctx.restore();
        return;
      }

      // ---- 2. TEXTURED GRAPHITE PENCIL ----
      if (tool === 'pencil') {
        ctx.lineCap = 'round';
        if (pts.length === 1) {
          ctx.globalAlpha = baseAlpha * 0.72;
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, Math.max(0.9, baseW * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }
        const seedBase = stroke.id ? stroke.id.charCodeAt(stroke.id.length - 1) : 3;
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const x0 = p0[0] * W;
          const y0 = p0[1] * H;
          const x1 = p1[0] * W;
          const y1 = p1[1] * H;
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          const segW = Math.max(1.0, baseW * (0.68 + 0.65 * pMid));

          // Soft graphite core
          ctx.globalAlpha = baseAlpha * (0.42 + 0.34 * pMid);
          ctx.lineWidth = segW;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          // Fine deterministic paper-tooth stipple grain (balanced cap for high FPS)
          const dist = Math.hypot(x1 - x0, y1 - y0);
          const steps = Math.max(1, Math.min(4, Math.ceil(dist / 3.2)));
          ctx.globalAlpha = baseAlpha * (0.38 + 0.35 * pMid);
          for (let k = 0; k < steps; k++) {
            const frac = k / steps;
            const seed = i * 31 + k * 7 + seedBase;
            const jx = (grainRand(seed) - 0.5) * segW * 0.95;
            const jy = (grainRand(seed + 19) - 0.5) * segW * 0.95;
            const gx = x0 + (x1 - x0) * frac + jx;
            const gy = y0 + (y1 - y0) * frac + jy;
            const r = Math.max(0.45, segW * (0.14 + grainRand(seed + 41) * 0.16));
            ctx.fillRect(gx, gy, r * 1.4, r * 1.4);
          }
        }
        ctx.restore();
        return;
      }

      // ---- 3. PRECISION BALLPOINT PEN ----
      if (tool === 'ballpoint') {
        ctx.globalAlpha = baseAlpha;
        ctx.lineCap = 'round';
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, Math.max(0.7, baseW * 0.5), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          ctx.lineWidth = Math.max(0.8, baseW * (0.84 + 0.3 * pMid));
          this.strokeSmoothSeg(ctx, pts, i, W, H);
        }
        ctx.restore();
        return;
      }

      // ---- 4. CALLIGRAPHY BRUSH PEN ----
      if (tool === 'calligraphy') {
        ctx.globalAlpha = baseAlpha;
        ctx.lineCap = 'round';
        if (pts.length === 1) {
          const r = Math.max(1.0, (baseW * (0.4 + (pts[0][2] ?? 0.5))) / 2);
          ctx.beginPath();
          ctx.arc(pts[0][0] * W, pts[0][1] * H, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }
        const total = pts.length;
        for (let i = 1; i < total; i++) {
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
          const dx = (p1[0] - p0[0]) * W;
          const dy = (p1[1] - p0[1]) * H;
          const speed = Math.hypot(dx, dy);
          const velThin = Math.max(0.55, Math.min(1.18, 1.16 - speed * 0.018));
          const edgeTaper =
            i < 3 ? 0.55 + (i / 3) * 0.45 : i > total - 4 ? 0.42 + ((total - i) / 4) * 0.58 : 1;
          ctx.lineWidth = Math.max(0.8, baseW * (0.22 + 1.58 * pMid) * velThin * edgeTaper);
          this.strokeSmoothSeg(ctx, pts, i, W, H);
        }
        ctx.restore();
        return;
      }

      // ---- 5. FOUNTAIN PEN (Calligraphic nib angle + S Pen pressure) ----
      ctx.globalAlpha = baseAlpha;
      ctx.lineCap = 'round';
      if (pts.length === 1) {
        const p = pts[0][2] ?? 0.5;
        const r = Math.max(0.8, (baseW * (0.48 + 0.85 * p)) / 2);
        ctx.beginPath();
        ctx.arc(pts[0][0] * W, pts[0][1] * H, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }
      const nibAngle = -Math.PI * 0.24; // Classic ~43 deg fountain nib slant
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const pMid = ((p0[2] ?? 0.5) + (p1[2] ?? 0.5)) * 0.5;
        const dx = (p1[0] - p0[0]) * W;
        const dy = (p1[1] - p0[1]) * H;
        const theta = Math.atan2(dy, dx);
        const nibFactor = 0.54 + 0.56 * Math.abs(Math.sin(theta - nibAngle));
        const taperEnd = i === pts.length - 1 ? 0.72 : 1;
        ctx.lineWidth = Math.max(0.8, baseW * (0.42 + 0.92 * pMid) * nibFactor * taperEnd);
        this.strokeSmoothSeg(ctx, pts, i, W, H);
      }
      ctx.restore();
    }

    strokeSmoothSeg(ctx, pts, i, W, H) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      ctx.beginPath();
      if (i === 1) {
        ctx.moveTo(p0[0] * W, p0[1] * H);
        ctx.lineTo(p1[0] * W, p1[1] * H);
      } else {
        const prevMidX = (pts[i - 2][0] + p0[0]) * 0.5 * W;
        const prevMidY = (pts[i - 2][1] + p0[1]) * 0.5 * H;
        const curMidX = (p0[0] + p1[0]) * 0.5 * W;
        const curMidY = (p0[1] + p1[1]) * 0.5 * H;
        ctx.moveTo(prevMidX, prevMidY);
        ctx.quadraticCurveTo(p0[0] * W, p0[1] * H, curMidX, curMidY);
      }
      ctx.stroke();
    }

    eraseAtNormalized(nx, ny, { redraw = true } = {}) {
      const W = this.cssW || 1;
      const H = this.cssH || 1;
      const px = nx * W;
      const py = ny * H;
      const hitRadius = Math.max(10, this.eraserSize || 18);
      const perf = window.PaperInkPerf;

      let modified = false;
      const next = [];

      for (const stroke of this.strokes) {
        const pts = stroke.points || [];
        const allPointSets =
          Array.isArray(stroke._liveSubStrokes) && stroke._liveSubStrokes.length > 1
            ? stroke._liveSubStrokes
            : [pts];
        const extra = this.normalizeTool(stroke.tool) === 'highlighter' ? 12 : 0;
        const r = hitRadius + extra;

        if (allPointSets.length === 1 && perf && !perf.pointHitsStrokeBoundsPx(px, py, stroke, W, H, r + 4)) {
          next.push(stroke);
          continue;
        }

        if (this.eraserMode === 'area' && allPointSets.length === 1 && pts.length > 2) {
          // Area Eraser: split stroke precisely around erased radius!
          let hitAny = false;
          let segment = [];
          const pieces = [];
          const rSq = r * r;
          for (let i = 0; i < pts.length; i++) {
            const dx = px - pts[i][0] * W;
            const dy = py - pts[i][1] * H;
            if (dx * dx + dy * dy <= rSq) {
              hitAny = true;
              if (segment.length >= 2) pieces.push(segment);
              segment = [];
            } else {
              segment.push(pts[i]);
            }
          }
          if (segment.length >= 2) pieces.push(segment);

          if (hitAny) {
            modified = true;
            for (const piece of pieces) {
              const pieceStroke = { ...stroke, id: uid('s'), points: piece, anchor: null, _liveSubStrokes: null };
              if (stroke.anchor) {
                const reAnchor = this.captureAnchorForStroke(pieceStroke);
                if (reAnchor) pieceStroke.anchor = reAnchor;
              }
              next.push(pieceStroke);
            }
          } else {
            next.push(stroke);
          }
          continue;
        }

        // Stroke Eraser: touch any part (including any wrapped multi-line highlighter segment) to remove cleanly
        let hit = false;
        const rSq = r * r;
        for (let sIdx = 0; sIdx < allPointSets.length && !hit; sIdx++) {
          const segPts = allPointSets[sIdx] || [];
          for (let i = 0; i < segPts.length; i++) {
            const x1 = segPts[i][0] * W;
            const y1 = segPts[i][1] * H;
            if (i === 0) {
              const dx = px - x1;
              const dy = py - y1;
              if (dx * dx + dy * dy <= rSq) {
                hit = true;
                break;
              }
            } else {
              const x0 = segPts[i - 1][0] * W;
              const y0 = segPts[i - 1][1] * H;
              if (pointToSegmentDist(px, py, x0, y0, x1, y1) <= r) {
                hit = true;
                break;
              }
            }
          }
        }
        if (hit) modified = true;
        else next.push(stroke);
      }

      if (modified) {
        if (!this.erasedDuringGesture && this._preEraseSnapshot) {
          this.pushUndoSnapshot(this._preEraseSnapshot);
          this._preEraseSnapshot = null;
        }
        this.strokes = next;
        this.erasedDuringGesture = true;
        if (redraw) this.scheduleCommittedRedraw();
      }
      return modified;
    }

    pushUndoSnapshot(snapshot) {
      const perf = window.PaperInkPerf;
      const src = snapshot || this.strokes;
      this.undoStack.push(perf ? perf.shallowCloneStrokes(src) : src.slice());
      if (this.undoStack.length > 35) this.undoStack.shift();
      this.redoStack = [];
    }

    persist() {
      if (!this.bookId || !this.pageKey) return;
      const mod = window.PaperInkTextAnchor;
      const legacyStrokes = [];
      const visibleAnchored = [];
      for (const s of this.strokes) {
        if (!s) continue;
        if (s.anchor) visibleAnchored.push(s);
        else legacyStrokes.push(s);
      }
      this._legacyPageStrokes = legacyStrokes.slice();
      if (mod?.mergeChapterAnchoredStrokes) {
        this._chapterAnchoredSource = mod.mergeChapterAnchoredStrokes(
          this._chapterAnchoredSource,
          this._visibleAnchoredIds,
          visibleAnchored
        );
      } else {
        this._chapterAnchoredSource = visibleAnchored.slice();
      }
      this._visibleAnchoredIds = new Set(visibleAnchored.map((s) => s.id).filter(Boolean));
      this.onSavePage?.(
        this.bookId,
        this.pageKey,
        legacyStrokes,
        this.pageMeta,
        this._chapterAnchoredSource
      );
      this.syncToolbarDynamicState();
    }

    undo() {
      this.clearLassoSelection(false);
      const perf = window.PaperInkPerf;
      if (this.undoStack.length > 0) {
        this.redoStack.push(perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice());
        this.strokes = this.undoStack.pop();
        this.redraw();
        this.persist();
        return;
      }
      if (!this.strokes.length) return;
      this.redoStack.push(perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice());
      this.strokes.pop();
      this.redraw();
      this.persist();
    }

    redo() {
      this.clearLassoSelection(false);
      if (!this.redoStack.length) return;
      const perf = window.PaperInkPerf;
      this.undoStack.push(perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice());
      this.strokes = this.redoStack.pop();
      this.redraw();
      this.persist();
    }

    clearPage() {
      if (!this.strokes.length) return;
      this.clearLassoSelection(false);
      this.pushUndoSnapshot();
      this.strokes = [];
      this.redraw();
      this.persist();
      this.toast?.('Đã xóa nét viết trên trang này');
    }

    findBookLineCenterNy(startPt, endNx, endNy, metrics, maxDriftBookPx = 7) {
      const contentEl = document.getElementById('chapter-content');
      if (!contentEl || !metrics || metrics.rectH <= 0 || metrics.rectW <= 0) return null;

      const startClientX = metrics.left + startPt[0] * metrics.rectW;
      const startClientY = metrics.top + startPt[1] * metrics.rectH;
      const endClientX = metrics.left + endNx * metrics.rectW;
      const endClientY = metrics.top + endNy * metrics.rectH;
      const maxDriftVp = maxDriftBookPx * (metrics.scaleY || 1);

      // Temporarily allow hit-testing through ink canvases (needed in draw-with-all / spen-in-range mode)
      const prevCanvasPe = this.canvas ? this.canvas.style.getPropertyValue('pointer-events') : '';
      const prevCanvasPrio = this.canvas ? this.canvas.style.getPropertyPriority('pointer-events') : '';
      const prevLivePe = this.liveCanvas ? this.liveCanvas.style.getPropertyValue('pointer-events') : '';
      const prevLivePrio = this.liveCanvas ? this.liveCanvas.style.getPropertyPriority('pointer-events') : '';
      if (this.canvas) this.canvas.style.setProperty('pointer-events', 'none', 'important');
      if (this.liveCanvas) this.liveCanvas.style.setProperty('pointer-events', 'none', 'important');

      const hits = [];
      try {
        const probeCharRectAt = (px, py) => {
          let range = null;
          if (document.caretRangeFromPoint) {
            range = document.caretRangeFromPoint(px, py);
          } else if (document.caretPositionFromPoint) {
            const pos = document.caretPositionFromPoint(px, py);
            if (pos) {
              range = document.createRange();
              range.setStart(pos.offsetNode, pos.offset);
              range.collapse(true);
            }
          }
          if (!range) return null;
          const node = range.startContainer;
          if (!node || node.nodeType !== Node.TEXT_NODE || !contentEl.contains(node)) return null;
          const txt = node.nodeValue || '';
          if (!txt) return null;

          // Pick a real non-whitespace character at or immediately before the caret offset
          const candidates = [range.startOffset, range.startOffset - 1];
          for (const idx of candidates) {
            if (idx < 0 || idx >= txt.length) continue;
            if (!/\S/.test(txt[idx])) continue;
            const charRange = document.createRange();
            charRange.setStart(node, idx);
            charRange.setEnd(node, idx + 1);
            const rects = charRange.getClientRects();
            for (let ri = 0; ri < rects.length; ri++) {
              const r = rects[ri];
              if (r.width <= 0.5 || r.height < 6 || r.height > 64) continue;
              // Require pointer sample to lie strictly on this character's line & nearby horizontally
              if (px < r.left - 14 || px > r.right + 14) continue;
              if (py < r.top - 3 || py > r.bottom + 3) continue;
              const centerY = (r.top + r.bottom) * 0.5;
              const charDriftCap = Math.min(maxDriftVp, Math.max(4, r.height * 0.34));
              if (Math.abs(centerY - startClientY) > charDriftCap) continue;
              return Math.max(0, Math.min(1, (centerY - metrics.top) / metrics.rectH));
            }
          }
          return null;
        };

        // Sample 5 points across the actual highlighted span to achieve rock-solid line consensus
        const fractions = [0.12, 0.3, 0.5, 0.7, 0.88];
        for (let i = 0; i < fractions.length; i++) {
          const t = fractions[i];
          const px = startClientX + (endClientX - startClientX) * t;
          const pyAnchored = startClientY;
          let hit = probeCharRectAt(px, pyAnchored);
          if (hit == null) {
            const pyStroke = startClientY + (endClientY - startClientY) * t;
            if (Math.abs(pyStroke - pyAnchored) >= 1.5) {
              hit = probeCharRectAt(px, pyStroke);
            }
          }
          if (hit != null) hits.push(hit);
        }
      } catch (_) {
        return null;
      } finally {
        if (this.canvas) {
          if (prevCanvasPe) this.canvas.style.setProperty('pointer-events', prevCanvasPe, prevCanvasPrio);
          else this.canvas.style.removeProperty('pointer-events');
        }
        if (this.liveCanvas) {
          if (prevLivePe) this.liveCanvas.style.setProperty('pointer-events', prevLivePe, prevLivePrio);
          else this.liveCanvas.style.removeProperty('pointer-events');
        }
      }

      if (!hits.length) return null;
      hits.sort((a, b) => a - b);
      const medianNy = hits[Math.floor(hits.length / 2)];
      const bookH = Math.max(1, metrics.cssH || metrics.rectH);
      if (Math.abs(medianNy - startPt[1]) * bookH > maxDriftBookPx) {
        return null;
      }
      return medianNy;
    }

    snapCurrentStrokeStraight() {
      this._straightenHoldTimer = null;
      if (
        !this.drawing ||
        !this.currentStroke ||
        !this.holdStraightenEnabled ||
        !this.isDrawingPenTool(this.currentStroke.tool) ||
        this._strokeSnappedStraight
      ) {
        return;
      }
      const pts = this.currentStroke.points;
      if (!pts || pts.length < 2 || !this._lastMoveClient || !this.stage) return;

      const m = this.getStageMetrics(true);
      const bookW = Math.max(1, m.cssW || m.rectW);
      const bookH = Math.max(1, m.cssH || m.rectH);
      const perf = window.PaperInkPerf;
      const tool = this.normalizeTool(this.currentStroke.tool);
      const startPt = pts[0];
      const endNx = this._lastMoveClient.nx;
      const endNy = this._lastMoveClient.ny;
      const totalPx = Math.hypot((endNx - startPt[0]) * bookW, (endNy - startPt[1]) * bookH);
      if (totalPx < 16) return;

      // Compute average pressure across drawn points so fountain/calligraphy/pencil keep natural weight
      let sumP = 0;
      let countP = 0;
      for (let i = 0; i < pts.length; i++) {
        if (typeof pts[i][2] === 'number' && pts[i][2] > 0) {
          sumP += pts[i][2];
          countP++;
        }
      }
      const avgP = countP > 0 ? sumP / countP : 0.55;

      // For highlighter, gently center horizontal strokes onto the exact text line underneath
      // (clamped to <= 7px from initial pen placement so it NEVER drifts off text or start point!)
      const maxTextSnapPx = 7;
      const textLineNy =
        tool === 'highlighter'
          ? this.findBookLineCenterNy(startPt, endNx, endNy, m, maxTextSnapPx)
          : null;

      const res = perf?.computeStraightenedStroke
        ? perf.computeStraightenedStroke({
            tool,
            startPt,
            endNx,
            endNy,
            W: bookW,
            H: bookH,
            avgPressure: avgP,
            textLineNy,
            maxTextSnapPx,
          })
        : {
            points: [
              [startPt[0], startPt[1], avgP],
              [endNx, endNy, avgP],
            ],
            axis: 'free',
            lockedNy: null,
          };

      if (!res || !res.points?.length) return;

      this._strokeSnappedStraight = true;
      this._snappedStartPt = [startPt[0], startPt[1], avgP];
      this._snappedAvgPressure = avgP;
      this._snappedLockedNy = res.lockedNy ?? null;
      this.currentStroke.points = res.points;
      this.renderLiveFrame(true);
      try {
        navigator.vibrate?.(12);
      } catch (_) {}
      const pulseTarget = this.liveCanvas || this.canvas;
      pulseTarget?.classList.remove('hl-snap-pulse');
      requestAnimationFrame(() => {
        pulseTarget?.classList.add('hl-snap-pulse');
      });
    }

    snapCurrentHighlighterStraight() {
      return this.snapCurrentStrokeStraight();
    }

    getActivePalette() {
      return COLOR_PALETTES.find((p) => p.id === this.activePaletteId) || COLOR_PALETTES[0];
    }

    renderPaletteTabs() {
      const tabsEl = document.getElementById('pen-palette-tabs');
      if (!tabsEl) return;
      const allTabs = [{ id: 'spectrum', name: 'Quang phổ' }, ...COLOR_PALETTES];
      tabsEl.innerHTML = allTabs
        .map(
          (pal) => `
          <button class="pen-pal-tab ${pal.id === this.activePaletteId ? 'active' : ''}"
                  data-pen-palette="${pal.id}"
                  type="button">${pal.id === 'spectrum' ? '<span class="rainbow-wheel tab-mini-wheel" aria-hidden="true"></span><span>Quang phổ</span>' : pal.name}</button>
        `
        )
        .join('');
    }

    renderColorSwatches() {
      const isSpectrum = this.activePaletteId === 'spectrum';
      const pal = this.getActivePalette();
      const quickEl = document.getElementById('pen-quick-colors');
      const fullEl = document.getElementById('pen-palette-grid');
      const specPanel = document.getElementById('pen-spectrum-panel');
      const curUpper = String(this.color || 'auto').toUpperCase();

      fullEl?.classList.toggle('hidden', isSpectrum);
      specPanel?.classList.toggle('hidden', !isSpectrum);
      document
        .getElementById('pen-spectrum-btn')
        ?.classList.toggle('active', Boolean(this.detailOpen && this.detailTab === 'color' && isSpectrum));

      const makeDot = (c) => {
        const isAuto = c.hex === 'auto';
        const isActive = isAuto ? this.color === 'auto' : curUpper === c.hex.toUpperCase();
        const bg = isAuto ? 'linear-gradient(135deg,#1d1d1f 50%,#e4dfd5 50%)' : c.hex;
        return `<button class="pen-color-dot ${isActive ? 'active' : ''}" data-pencolor="${c.hex}" style="background:${bg}" title="${c.name}" aria-label="${c.name}" type="button"></button>`;
      };

      if (quickEl) {
        const quickList = pal.colors.slice(0, 5);
        const hasActiveInQuick = quickList.some((c) =>
          c.hex === 'auto' ? this.color === 'auto' : c.hex.toUpperCase() === curUpper
        );
        if (!hasActiveInQuick && this.color && this.color !== 'auto') {
          quickList[4] = { hex: this.color, name: `Màu đang chọn (${this.color})` };
        }
        quickEl.innerHTML = quickList.map(makeDot).join('');
      }
      if (fullEl && !isSpectrum) {
        fullEl.innerHTML = pal.colors.map(makeDot).join('');
      }
      if (isSpectrum && this.spectrumWheel) {
        requestAnimationFrame(() => {
          this.spectrumWheel.setHex(resolveStrokeColor(this.color), true);
          this.renderRecentColors();
        });
      }
    }

    renderFavoritesBar() {
      const wrap = document.getElementById('pen-favorites-row');
      if (!wrap) return;
      const toolShort = {
        fountain: 'Máy',
        ballpoint: 'Bi',
        calligraphy: 'Thư',
        pencil: 'Chì',
        highlighter: 'Quang',
      };
      wrap.innerHTML =
        this.favorites
          .map((fav) => {
            const bg =
              fav.color === 'auto'
                ? 'linear-gradient(135deg,#1d1d1f 50%,#e4dfd5 50%)'
                : fav.color;
            const active =
              this.tool === fav.tool &&
              String(this.color).toUpperCase() === String(fav.color).toUpperCase() &&
              Math.abs(this.width - fav.width) < 0.25;
            return `
              <div class="pen-fav-chip ${active ? 'active' : ''}">
                <button class="pen-fav-apply" data-fav-apply="${fav.id}" type="button" title="Chọn nhanh ${TOOL_META[fav.tool]?.label || fav.tool} (${fav.width}px)">
                  <span class="pen-fav-dot" style="background:${bg}"></span>
                  <span>${toolShort[fav.tool] || 'Bút'} ${Number(fav.width).toFixed(1)}</span>
                </button>
                <button class="pen-fav-del" data-fav-del="${fav.id}" type="button" aria-label="Xóa bút yêu thích">×</button>
              </div>
            `;
          })
          .join('') +
        (this.favorites.length < 6
          ? `<button class="pen-fav-add" id="pen-fav-add-btn" type="button" title="Lưu cấu hình bút hiện tại">+ Lưu bút</button>`
          : '');
    }

    renderPreviewWave() {
      const cv = this.previewCanvas;
      if (!cv) return;
      const rect = cv.getBoundingClientRect();
      const w = Math.max(180, Math.floor(rect.width || 280));
      const h = Math.max(44, Math.floor(rect.height || 50));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (cv.width !== w * dpr || cv.height !== h * dpr) {
        cv.width = w * dpr;
        cv.height = h * dpr;
      }
      const ctx = cv.getContext('2d');
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (this.tool === 'eraser') {
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink-muted') || '#666';
        ctx.font = '500 12px Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          this.eraserMode === 'area'
            ? `Tẩy vùng (${this.eraserSize}px) — xóa từng phần nét vẽ`
            : `Tẩy theo nét (${this.eraserSize}px) — chạm để xóa cả nét`,
          w / 2,
          h / 2
        );
        ctx.restore();
        return;
      }

      if (this.tool === 'lasso') {
        ctx.strokeStyle = '#6750A4';
        ctx.fillStyle = 'rgba(103, 80, 164, 0.08)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w * 0.36, h * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink') || '#1D1B20';
        ctx.font = '500 12px Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Khoanh vùng nét viết · Kéo · Phóng to/Thu nhỏ · Xoay', w / 2, h / 2);
        ctx.restore();
        return;
      }

      // Generate organic Samsung Notes S-wave with variable S Pen pressure!
      const pts = [];
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const nx = 0.08 + t * 0.84;
        const ny = this.tool === 'highlighter' && this.straightHighlighter
          ? 0.5
          : 0.5 + Math.sin(t * Math.PI * 2.15) * 0.27;
        const pressure = 0.22 + Math.sin(t * Math.PI) * 0.65 + Math.sin(t * Math.PI * 3) * 0.1;
        pts.push([nx, ny, Math.max(0.15, Math.min(0.98, pressure))]);
      }

      this.drawStroke(
        ctx,
        {
          id: 'preview',
          tool: this.tool,
          color: this.color,
          width: this.width,
          opacity: this.opacity,
          points: pts,
        },
        w,
        h
      );
      ctx.restore();
    }

    syncToolbarDynamicState() {
      const effectiveTool = this.barrelEraserActive ? 'eraser' : this.tool;
      const isEraser = effectiveTool === 'eraser';
      const isLasso = effectiveTool === 'lasso';
      document.querySelectorAll('.pen-tool-btn').forEach((btn) => {
        btn.classList.toggle('active', this.normalizeTool(btn.dataset.pentool) === effectiveTool);
      });
      this.syncPenNibColors();

      const titleEl = document.getElementById('pen-detail-title');
      if (titleEl) {
        titleEl.textContent = this.barrelEraserActive
          ? 'Tẩy (Đang ấn nút S Pen)'
          : TOOL_META[this.tool]?.label || 'Bút S Pen';
      }
      const metaEl = document.getElementById('pen-detail-meta');
      if (metaEl) {
        metaEl.textContent = isEraser
          ? `${this.eraserMode === 'area' ? 'Vùng' : 'Theo nét'} · ${this.eraserSize}px`
          : isLasso
          ? 'Chọn & biến đổi'
          : `${Number(this.width).toFixed(1)}px · ${Math.round(this.opacity * 100)}%`;
      }
      const expandLbl = document.getElementById('pen-expand-val');
      if (expandLbl) {
        expandLbl.textContent = isEraser ? `${this.eraserSize}px` : isLasso ? 'Lasso' : `${Number(this.width).toFixed(1)}`;
      }
      const dotBg = isEraser
        ? 'repeating-linear-gradient(45deg,#999 0 3px,#f0f0f0 3px 6px)'
        : isLasso
        ? 'conic-gradient(from 45deg, var(--accent) 0 50%, var(--md-primary-container) 50%)'
        : this.color === 'auto'
        ? 'linear-gradient(135deg,#1d1d1f 50%,#e4dfd5 50%)'
        : this.color;
      const swatchDot = document.getElementById('pen-expand-dot');
      if (swatchDot) swatchDot.style.background = dotBg;
      const detailDot = document.getElementById('pen-detail-dot');
      if (detailDot) detailDot.style.background = dotBg;

      const delLassoBtn = document.getElementById('pen-lasso-delete-sel');
      if (delLassoBtn) delLassoBtn.disabled = !this.selectedStrokeIndices?.length;
      const undoBtn = document.getElementById('pen-undo-btn');
      const redoBtn = document.getElementById('pen-redo-btn');
      const clearBtn = document.getElementById('pen-clear-btn');
      const eraserClearBtn = document.getElementById('pen-eraser-clear-btn');
      if (undoBtn) undoBtn.disabled = this.undoStack.length === 0 && this.strokes.length === 0;
      if (redoBtn) redoBtn.disabled = this.redoStack.length === 0;
      if (clearBtn) clearBtn.disabled = this.strokes.length === 0;
      if (eraserClearBtn) eraserClearBtn.disabled = this.strokes.length === 0;
      this.syncQuickPillUI();
    }

    syncToolbarUI() {
      const effectiveTool = this.barrelEraserActive ? 'eraser' : this.tool;
      const isEraser = effectiveTool === 'eraser';
      const isLasso = effectiveTool === 'lasso';
      const isHighlighter = effectiveTool === 'highlighter';
      const isDrawingPen = !isEraser && !isLasso;

      document.querySelectorAll('.pen-tool-btn').forEach((btn) => {
        btn.classList.toggle('active', this.normalizeTool(btn.dataset.pentool) === effectiveTool);
      });
      this.syncPenNibColors();

      const titleEl = document.getElementById('pen-detail-title');
      if (titleEl) {
        titleEl.textContent = this.barrelEraserActive
          ? 'Tẩy (Đang ấn nút S Pen)'
          : TOOL_META[this.tool]?.label || 'Bút S Pen';
      }
      const metaEl = document.getElementById('pen-detail-meta');
      if (metaEl) {
        metaEl.textContent = isEraser
          ? `${this.eraserMode === 'area' ? 'Vùng' : 'Theo nét'} · ${this.eraserSize}px`
          : isLasso
          ? 'Chọn & biến đổi'
          : `${Number(this.width).toFixed(1)}px · ${Math.round(this.opacity * 100)}%`;
      }

      const dotBg = isEraser
        ? 'repeating-linear-gradient(45deg,#999 0 3px,#f0f0f0 3px 6px)'
        : isLasso
        ? 'conic-gradient(from 45deg, var(--accent) 0 50%, var(--md-primary-container) 50%)'
        : this.color === 'auto'
        ? 'linear-gradient(135deg,#1d1d1f 50%,#e4dfd5 50%)'
        : this.color;
      const swatchDot = document.getElementById('pen-expand-dot');
      if (swatchDot) swatchDot.style.background = dotBg;
      const detailDot = document.getElementById('pen-detail-dot');
      if (detailDot) detailDot.style.background = dotBg;

      const expandLbl = document.getElementById('pen-expand-val');
      if (expandLbl) {
        expandLbl.textContent = isEraser ? `${this.eraserSize}px` : isLasso ? 'Lasso' : `${Number(this.width).toFixed(1)}`;
      }

      // Size & Opacity sliders
      const sizeSlider = document.getElementById('pen-width-slider');
      const sizeVal = document.getElementById('pen-width-val');
      if (sizeSlider) {
        const meta = TOOL_META[this.tool] || TOOL_META.fountain;
        sizeSlider.min = String(meta.minW);
        sizeSlider.max = String(meta.maxW);
        sizeSlider.step = '0.2';
        sizeSlider.value = String(this.width);
      }
      if (sizeVal) sizeVal.textContent = `${Number(this.width).toFixed(1)}px`;

      const opSlider = document.getElementById('pen-opacity-slider');
      const opVal = document.getElementById('pen-opacity-val');
      const pctOp = Math.round(this.opacity * 100);
      if (opSlider) opSlider.value = String(pctOp);
      if (opVal) opVal.textContent = `${pctOp}%`;

      document.querySelectorAll('.pen-size-btn').forEach((btn) => {
        btn.classList.toggle('active', Math.abs(parseFloat(btn.dataset.pensize) - this.width) < 0.35);
      });

      // Toggle One UI popover tabs & tool-specific panels cleanly
      const activeTab = this.detailTab === 'color' ? 'color' : 'stroke';
      document.getElementById('pen-detail-tabs')?.classList.toggle('hidden', !isDrawingPen);
      document.querySelectorAll('[data-pen-tab]').forEach((tabBtn) => {
        const isAct = tabBtn.dataset.penTab === activeTab;
        tabBtn.classList.toggle('active', isAct);
        tabBtn.setAttribute('aria-selected', String(isAct));
      });
      document.getElementById('pen-stroke-controls')?.classList.toggle('hidden', !isDrawingPen || activeTab !== 'stroke');
      document.getElementById('pen-colors-section')?.classList.toggle('hidden', !isDrawingPen || activeTab !== 'color');
      document.getElementById('pen-favorites-section')?.classList.toggle('hidden', !isDrawingPen);
      document.getElementById('pen-eraser-controls')?.classList.toggle('hidden', !isEraser);
      document.getElementById('pen-lasso-controls')?.classList.toggle('hidden', !isLasso);
      document.getElementById('pen-highlighter-row')?.classList.toggle('hidden', !isHighlighter);

      const delLassoBtn = document.getElementById('pen-lasso-delete-sel');
      if (delLassoBtn) delLassoBtn.disabled = !this.selectedStrokeIndices?.length;

      const straightChk = document.getElementById('pen-straight-hl');
      if (straightChk) straightChk.checked = Boolean(this.straightHighlighter);

      const holdChk = document.getElementById('pen-hold-straight-toggle');
      const holdSlider = document.getElementById('pen-hold-straight-sec');
      const holdVal = document.getElementById('pen-hold-straight-val');
      const holdHint = document.getElementById('pen-hold-straight-hint');
      const holdSliderRow = document.getElementById('pen-hold-straight-slider-row');
      const holdSec = Number(this.holdStraightenSec || 0.4).toFixed(1);
      if (holdChk) holdChk.checked = Boolean(this.holdStraightenEnabled);
      if (holdSlider) holdSlider.value = holdSec;
      if (holdVal) holdVal.textContent = `${holdSec}s`;
      if (holdSliderRow) holdSliderRow.classList.toggle('hidden', !this.holdStraightenEnabled);
      if (holdHint) {
        holdHint.textContent = this.holdStraightenEnabled
          ? `Mọi loại bút · Kẻ nét rồi giữ yên ${holdSec}s chưa thả để nắn thẳng`
          : 'Đang tắt · Bật để tự nắn thẳng nét khi giữ yên đầu bút';
      }

      document.querySelectorAll('[data-eraser-mode]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.eraserMode === this.eraserMode);
      });
      const erSlider = document.getElementById('pen-eraser-size');
      const erVal = document.getElementById('pen-eraser-size-val');
      if (erSlider) erSlider.value = String(this.eraserSize);
      if (erVal) erVal.textContent = `${this.eraserSize}px`;

      // Custom color picker
      const customInp = document.getElementById('pen-custom-color');
      const customHex = document.getElementById('pen-custom-hex');
      const resolvedHex = resolveStrokeColor(this.color);
      if (customInp && /^#[0-9a-fA-F]{6}$/.test(resolvedHex)) customInp.value = resolvedHex;
      if (customHex) customHex.textContent = this.color === 'auto' ? 'Auto' : resolvedHex.toUpperCase();

      const palmBtn = document.getElementById('pen-spen-only-btn');
      if (palmBtn) {
        palmBtn.classList.toggle('active', this.sPenOnly);
        palmBtn.setAttribute('aria-pressed', String(this.sPenOnly));
        palmBtn.textContent = this.sPenOnly ? 'Bút viết · Tay lật' : 'Vẽ cả bằng tay';
      }
      const undoBtn = document.getElementById('pen-undo-btn');
      const redoBtn = document.getElementById('pen-redo-btn');
      const clearBtn = document.getElementById('pen-clear-btn');
      const eraserClearBtn = document.getElementById('pen-eraser-clear-btn');
      if (undoBtn) undoBtn.disabled = this.undoStack.length === 0 && this.strokes.length === 0;
      if (redoBtn) redoBtn.disabled = this.redoStack.length === 0;
      if (clearBtn) clearBtn.disabled = this.strokes.length === 0;
      if (eraserClearBtn) eraserClearBtn.disabled = this.strokes.length === 0;

      this.syncQuickPillUI();
      this.renderPaletteTabs();
      this.renderColorSwatches();
      this.renderFavoritesBar();
      if (this.detailOpen) this.renderPreviewWave();
    }

    bindEvents() {
      if (!this.canvas || !this.stage) return;

      const ro = new ResizeObserver(() => {
        if (!this.bookId) return;
        this.invalidateStageMetrics();
        this.resizeCanvas();
        if (this.active) this.updateStageClearance();
        if (this._chapterAnchoredSource.length && !this.drawing) {
          this.reprojectAnchoredStrokes(false);
        }
        this.redraw();
      });
      ro.observe(this.stage);

      window.addEventListener('resize', () => {
        this.invalidateStageMetrics();
        if (this.active && this.bookId) this.updateStageClearance();
      });

      // Sync dynamic 'auto' pen nib colors & preview wave whenever user switches Light/Sepia/Dark/AMOLED theme
      const themeObs = new MutationObserver(() => {
        this.syncPenNibColors();
        if (this.detailOpen) this.renderPreviewWave();
      });
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

      // Close pen-detail-panel when tapping anywhere outside pen-detail-panel and pen-toolbar
      document.addEventListener('pointerdown', (e) => {
        if (!this.detailOpen) return;
        if (e.target.closest('#pen-detail-panel, #pen-toolbar')) return;
        this.setDetailOpen(false);
      });

      // Global Wacom EMR / S Pen Auto-Detection anywhere in the app
      const detectGlobalPen = (e) => {
        if (e.pointerType !== 'pen') return;
        if (!this.spenDetectedInSession) {
          this.spenDetectedInSession = true;
          this.syncQuickPillUI();
        }
      };
      document.addEventListener('pointerenter', detectGlobalPen, { capture: true, passive: true });
      document.addEventListener('pointerdown', detectGlobalPen, { capture: true, passive: true });

      // Suppress browser/OS right-click context menu on S Pen barrel press — NEVER lock/toggle into Eraser!
      const handlePenContextMenu = (e) => {
        if (!this.bookId || this.spenMode !== 'ink') return;
        const penRecent =
          e.pointerType === 'pen' ||
          this.penHovering ||
          this.penDown ||
          this.barrelEraserActive ||
          Date.now() - this.lastPenEventAt < 800;
        if (penRecent) {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      this.stage.addEventListener('contextmenu', handlePenContextMenu, { capture: true });
      document.addEventListener(
        'contextmenu',
        (e) => {
          if (
            this.bookId &&
            this.spenMode === 'ink' &&
            (e.pointerType === 'pen' ||
              this.penHovering ||
              this.barrelEraserActive ||
              Date.now() - this.lastPenEventAt < 500)
          ) {
            e.preventDefault();
            e.stopPropagation();
          }
        },
        { capture: true }
      );

      // Block Chromium's native S Pen barrel-button text selection (`selectstart` / `mousedown` / `dragstart` / `auxclick`)
      const shouldBlockNativePenSelection = () =>
        Boolean(
          this.bookId &&
            this.spenMode === 'ink' &&
            (this.drawing ||
              this.penDown ||
              this.barrelEraserActive ||
              this.isPenHoverFresh() ||
              Date.now() - this.lastPenEventAt < 700)
        );

      const blockPenSelectStart = (e) => {
        if (!shouldBlockNativePenSelection()) return;
        e.preventDefault();
        e.stopPropagation();
      };
      this.stage.addEventListener('selectstart', blockPenSelectStart, { capture: true });
      document.addEventListener(
        'selectstart',
        (e) => {
          if (!shouldBlockNativePenSelection()) return;
          if (this.stage.contains(e.target)) {
            e.preventDefault();
            e.stopPropagation();
          }
        },
        { capture: true }
      );
      this.stage.addEventListener('dragstart', blockPenSelectStart, { capture: true });
      this.stage.addEventListener(
        'mousedown',
        (e) => {
          if (!shouldBlockNativePenSelection()) return;
          if (e.target?.closest?.('#ink-selection-bar, input, textarea, select, [contenteditable="true"], button, a[href]')) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
        },
        { capture: true }
      );
      this.stage.addEventListener(
        'auxclick',
        (e) => {
          if (!shouldBlockNativePenSelection()) return;
          e.preventDefault();
          e.stopPropagation();
        },
        { capture: true }
      );

      const getStageCssCoords = (ev, forceRefresh = false) => {
        const m = this.getStageMetrics(forceRefresh);
        const perf = window.PaperInkPerf;
        if (perf) {
          const c = perf.clientToStageCoords(m, ev.clientX, ev.clientY);
          return { metrics: m, px: c.px, py: c.py, nx: c.nx, ny: c.ny };
        }
        const dx = ev.clientX - m.left;
        const dy = ev.clientY - m.top;
        return {
          metrics: m,
          px: dx / m.scaleX,
          py: dy / m.scaleY,
          nx: Math.max(0, Math.min(1, dx / m.rectW)),
          ny: Math.max(0, Math.min(1, dy / m.rectH)),
        };
      };

      const startPenStrokeAt = (ev, nx, ny) => {
        const perf = window.PaperInkPerf;
        const activeDrawTool = this.tool === 'eraser' ? this.lastNonEraserTool || 'fountain' : this.tool;
        if (activeDrawTool === 'lasso') return;
        const rawP =
          ev.pointerType === 'pen' && typeof ev.pressure === 'number' && ev.pressure > 0 ? ev.pressure : 0.52;
        const pressure = perf ? perf.quantizePressure(rawP) : Math.round(rawP * 100) / 100;
        this.pushUndoSnapshot();
        const qx = perf ? perf.quantizeCoord(nx) : Math.round(nx * 10000) / 10000;
        const qy = perf ? perf.quantizeCoord(ny) : Math.round(ny * 10000) / 10000;
        this.currentStroke = {
          id: uid('s'),
          tool: activeDrawTool,
          color: this.color,
          width: this.width,
          opacity: this.opacity,
          points: [[qx, qy, pressure]],
        };
        this._holdAnchor = { x: ev.clientX, y: ev.clientY };
        this._hlStartClient = { x: ev.clientX, y: ev.clientY };
        this._strokeSnappedStraight = false;
        this._snappedLockedNy = null;
        this._snappedStartPt = null;
        this.renderLiveFrame(true);
      };

      const finalizeMidGestureErase = () => {
        if (this.erasedDuringGesture) {
          if (this._committedRafId) {
            cancelAnimationFrame(this._committedRafId);
            this._committedRafId = 0;
            this.redrawCommitted();
          }
          this.persist();
          this.erasedDuringGesture = false;
        }
        this._preEraseSnapshot = null;
      };

      const flipActiveGestureToEraser = (ev, nx, ny, metrics) => {
        const perf = window.PaperInkPerf;
        clearTimeout(this._straightenHoldTimer);
        this._straightenHoldTimer = null;
        if (this.currentStroke) {
          const pts = this.currentStroke.points;
          let spanPx = 0;
          if (pts.length >= 2 && metrics) {
            const first = pts[0];
            const last = pts[pts.length - 1];
            spanPx = Math.hypot((last[0] - first[0]) * metrics.rectW, (last[1] - first[1]) * metrics.rectH);
          }
          if (spanPx >= 10) {
            // Preserve genuine ink written before pressing the barrel button
            const finished = this.currentStroke;
            this.currentStroke = null;
            this.clearLiveCanvas();
            const anchor = this.captureAnchorForStroke(finished);
            if (anchor) finished.anchor = anchor;
            this.strokes.push(finished);
            this.commitSingleStrokeToCanvas(finished);
            this.persist();
          } else {
            // Discard micro-dot if nib touched 1-2ms before barrel button pressed
            this.currentStroke = null;
            if (this.undoStack.length) this.undoStack.pop();
            this.clearLiveCanvas();
          }
        }
        this._gestureIsEraser = true;
        this.erasedDuringGesture = false;
        this._preEraseSnapshot = perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice();
        this.processBarrelButtonTransition(ev, false);
        this.updateEraserCursor(ev, false);
        this.eraseAtNormalized(nx, ny, { redraw: true });
      };

      const exitEraseGestureToPenCleanly = (ev) => {
        finalizeMidGestureErase();
        this.drawing = false;
        this.penDown = false;
        this._gestureIsEraser = false;
        const pid = this.activePointerId;
        this.activePointerId = null;
        this.activePointerType = '';
        if (pid != null) {
          try {
            this.stage.releasePointerCapture?.(pid);
          } catch (_) {}
          try {
            this.canvas.releasePointerCapture?.(pid);
          } catch (_) {}
        }
        if (ev) this.processBarrelButtonTransition(ev, false);
        if (this.tool === 'eraser') {
          this.selectTool(this.lastNonEraserTool || 'fountain', false);
        } else {
          this.syncBarrelVisualFast(this.isMomentaryEraserActive());
        }
        this.updateEraserCursor(null, !this.isMomentaryEraserActive() && this.tool !== 'eraser');
      };

      const beginChordContactGesture = (ev, isEraserMode) => {
        if (!this.isDrawingEnabledForPointer(ev)) return;
        const perf = window.PaperInkPerf;
        const cw = this.stage.clientWidth;
        const ch = this.stage.clientHeight;
        if (!this.cssW || (cw > 0 && cw !== this.cssW) || (ch > 0 && ch !== this.cssH)) {
          this.resizeCanvas();
        }
        const { nx, ny } = getStageCssCoords(ev, false);
        this.drawing = true;
        this.penDown = true;
        this.activePointerId = ev.pointerId;
        this.activePointerType = 'pen';
        this.erasedDuringGesture = false;
        this._gestureIsEraser = isEraserMode;
        this._lastMoveClient = { x: ev.clientX, y: ev.clientY, nx, ny };
        if (this.detailOpen) this.setDetailOpen(false);
        try {
          this.stage.setPointerCapture?.(ev.pointerId);
        } catch (_) {}
        if (isEraserMode) {
          this._preEraseSnapshot = perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice();
          this.updateEraserCursor(ev, false);
          this.eraseAtNormalized(nx, ny, { redraw: true });
        } else {
          this.updateEraserCursor(ev, true);
          startPenStrokeAt(ev, nx, ny);
        }
      };

      // Native Android APK Hardware S Pen Barrel Bridge (0ms direct MotionEvent.BUTTON_STYLUS_PRIMARY!)
      window.__paperInkNativeBarrel = (pressedRaw, clientX, clientY) => {
        if (!this.bookId || this.spenMode !== 'ink') return;
        const pressed = Boolean(pressedRaw);
        this.lastPenEventAt = Date.now();
        this._oneShotHoverEraser = false;
        this._barrelState.wasPressed = pressed;
        this._barrelState.activeEraser = pressed;
        this._barrelState.oneShotArmed = false;

        if (pressed !== this.barrelEraserActive) {
          this.barrelEraserActive = pressed;
          if (!pressed && this.tool === 'eraser') {
            this.selectTool(this.lastNonEraserTool || 'fountain', false);
          } else {
            this.syncBarrelVisualFast(this.isMomentaryEraserActive());
          }
        }

        if (typeof clientX === 'number' && typeof clientY === 'number' && clientX > 0 && clientY > 0) {
          this._lastHoverClient = { x: clientX, y: clientY };
        }

        // Mid-stroke instant transition without ever creating phantom hover strokes on release!
        if (this.drawing && this.activePointerType === 'pen' && !this.lassoInteraction && this.tool !== 'lasso') {
          if (pressed && !this._gestureIsEraser) {
            const lm = this._lastMoveClient;
            if (lm) {
              const synthEv = {
                pointerType: 'pen',
                clientX: lm.x,
                clientY: lm.y,
                pressure: 0.52,
                buttons: 33,
              };
              const m = this.getStageMetrics(false);
              flipActiveGestureToEraser(synthEv, lm.nx, lm.ny, m);
            }
          } else if (!pressed && this._gestureIsEraser && !this._thumbHoldEraser) {
            // Cleanly finalize erase & return immediately to Pen ready for next physical touchdown
            // (NEVER start a synthetic pen stroke while lifting/releasing the S Pen button!)
            exitEraseGestureToPenCleanly(null);
          }
          return;
        }

        // Hover cursor immediate feedback
        if (!this.drawing) {
          if (pressed) {
            this.setPenInRange(true);
            const pt = this._lastHoverClient;
            if (pt) {
              this.updateEraserCursor({ pointerType: 'pen', clientX: pt.x, clientY: pt.y, buttons: 32 }, false);
            }
          } else {
            this.updateEraserCursor(null, !this._thumbHoldEraser && this.tool !== 'eraser');
          }
        }
      };

      // Wacom EMR S Pen Hover & Zero-Latency Momentary Barrel Button Detection (Galaxy S25 Ultra & Galaxy Book5 360)
      const onStagePenHover = (e) => {
        if (!this.bookId || e.pointerType !== 'pen') return;
        this.penHovering = true;
        this.lastPenEventAt = Date.now();
        this._lastHoverClient = { x: e.clientX, y: e.clientY };
        if (!this.spenDetectedInSession) {
          this.spenDetectedInSession = true;
          this.syncQuickPillUI();
        }
        this.wakeQuickPill();
        if (this.spenMode === 'text') {
          this.setPenInRange(false);
          this.updateEraserCursor(null, true);
          return;
        }
        const sidePressed = this.processBarrelButtonTransition(e, false);
        this.setPenInRange(true);
        this.updateEraserCursor(e, false);
        this.onPenDetected?.();

        // W3C Multi-Button Chord Contact Catch (desktop non-APK only, strictly requires barrel held + primary bit 1)
        if (
          !this.drawing &&
          !this.isNativeAndroidBridge() &&
          sidePressed &&
          this.isPenNibTouching(e)
        ) {
          beginChordContactGesture(e, true);
        }
      };

      this.stage.addEventListener('pointerenter', onStagePenHover, { capture: true });
      this.stage.addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType === 'pen' && !this.drawing) {
            onStagePenHover(e);
          }
        },
        { capture: true }
      );
      // 240Hz Wacom EMR raw hardware packet listener (Chrome/Edge): flips Pen <-> Eraser BEFORE vsync!
      this.stage.addEventListener(
        'pointerrawupdate',
        (e) => {
          if (!this.bookId || e.pointerType !== 'pen' || this.spenMode !== 'ink') return;
          this.lastPenEventAt = Date.now();
          const sidePressed = this.isSPenSideButtonPressed(e);
          if (sidePressed !== this.barrelEraserActive) {
            this.processBarrelButtonTransition(e, this.erasedDuringGesture);
          }
          if (!this.drawing) {
            if (sidePressed || this.tool === 'eraser' || !this.eraserCursor?.classList.contains('hidden')) {
              this.updateEraserCursor(e, !sidePressed && this.tool !== 'eraser');
            }
            if (!this.isNativeAndroidBridge() && sidePressed && this.isPenNibTouching(e)) {
              beginChordContactGesture(e, true);
            }
          } else if (e.pointerId === this.activePointerId && !this.lassoInteraction && this.tool !== 'lasso') {
            if (!this._gestureIsEraser && sidePressed) {
              const { metrics, nx, ny } = getStageCssCoords(e, false);
              flipActiveGestureToEraser(e, nx, ny, metrics);
            } else if (
              this._gestureIsEraser &&
              !sidePressed &&
              !this._oneShotHoverEraser &&
              !this._thumbHoldEraser &&
              (this.tool !== 'eraser' || this._barrelState.wasPressed)
            ) {
              exitEraseGestureToPenCleanly(e);
            }
          }
        },
        { capture: true, passive: true }
      );
      document.addEventListener(
        'pointermove',
        (e) => {
          if (this.bookId && e.pointerType === 'pen' && !this.drawing && !this.penHovering && this.spenMode === 'ink') {
            this.lastPenEventAt = Date.now();
            this.processBarrelButtonTransition(e, false);
          }
        },
        { capture: true, passive: true }
      );
      this.stage.addEventListener(
        'pointerleave',
        (e) => {
          if (e.pointerType === 'pen') {
            this.penHovering = false;
            this.updateEraserCursor(null, true);
            if (!this.drawing && !this.penDown) {
              this.setPenInRange(false);
            }
          }
        },
        { capture: true }
      );

      // Prevent Android Chrome / Samsung Internet / Safari from cancelling S Pen strokes with native scroll ONLY in Ink Mode & single touch
      const blockStylusNativePan = (e) => {
        if (!this.bookId) return;
        if (e.touches && e.touches.length >= 2) {
          this.multiTouchPinching = true;
          return;
        }
        this.multiTouchPinching = false;
        if (this.spenMode === 'text') return;
        const firstTouch = e.touches?.[0];
        const isStylusTouch = firstTouch && firstTouch.touchType === 'stylus';
        if (this.drawing || this.penDown || this.isPenHoverFresh() || isStylusTouch) {
          if (e.cancelable) e.preventDefault();
        }
      };
      this.stage.addEventListener('touchstart', blockStylusNativePan, { capture: true, passive: false });
      this.stage.addEventListener('touchmove', blockStylusNativePan, { capture: true, passive: false });
      this.stage.addEventListener('touchend', (e) => {
        if (!e.touches || e.touches.length < 2) this.multiTouchPinching = false;
      }, { passive: true });

      // Capture-phase Seamless S Pen Writing & Lasso Manipulation
      this.stage.addEventListener(
        'pointerdown',
        (e) => {
          if (!this.isDrawingEnabledForPointer(e)) return;

          if (e.pointerType === 'pen') {
            this.penHovering = true;
            this.lastPenEventAt = Date.now();
            this.setPenInRange(true);
            this.onPenDetected?.();
            if (!this.spenDetectedInSession) {
              this.spenDetectedInSession = true;
              this.syncQuickPillUI();
              if (!this._shownSeamlessHint) {
                this._shownSeamlessHint = true;
                this.toast?.('S Pen: Giữ nút thân bút để Tẩy · Thả nút tự động về Bút');
              }
            }
            this.wakeQuickPill();
          }

          const sideEraser = this.isSPenSideButtonPressed(e);

          // NOTE: On Windows Ink (Galaxy Book5 360) and Android One UI (Galaxy S25 Ultra),
          // pressing the S Pen barrel button + touching the screen emits `pointerdown` with
          // `buttons: 2` or `32` (WITHOUT bit 1!) and sometimes `pressure: 0`.
          // NEVER ignore `pointerdown` here — ALWAYS capture the pointer, clear selection,
          // and start erasing immediately so Chromium cannot hijack the drag into Text Selection!
          // Guard against stray hover-only pointerdown with zero buttons & zero pressure
          if (
            e.pointerType === 'pen' &&
            !sideEraser &&
            !this._oneShotHoverEraser &&
            !this._thumbHoldEraser &&
            typeof e.buttons === 'number' &&
            e.buttons === 0 &&
            typeof e.pressure === 'number' &&
            e.pressure === 0
          ) {
            return;
          }

          if (e.pointerType === 'pen') {
            this.penDown = true;
            this.processBarrelButtonTransition(e, false);
          }

          // Auto-collapse pen settings drawer as soon as user starts writing/erasing on the page
          if (this.detailOpen) this.setDetailOpen(false);
          window.getSelection()?.removeAllRanges();

          e.preventDefault();
          e.stopPropagation();

          const cw = this.stage.clientWidth;
          const ch = this.stage.clientHeight;
          if (!this.cssW || (cw > 0 && cw !== this.cssW) || (ch > 0 && ch !== this.cssH)) {
            this.resizeCanvas();
          }
          const { px, py, nx, ny } = getStageCssCoords(e, false);
          const perf = window.PaperInkPerf;
          const rawPressure =
            e.pointerType === 'pen' && typeof e.pressure === 'number' && e.pressure > 0
              ? e.pressure
              : 0.52;
          const pressure = perf ? perf.quantizePressure(rawPressure) : Math.round(rawPressure * 100) / 100;

          this.drawing = true;
          this.activePointerId = e.pointerId;
          this.activePointerType = e.pointerType || '';
          this.erasedDuringGesture = false;
          clearTimeout(this._straightenHoldTimer);
          this._straightenHoldTimer = null;
          this._strokeSnappedStraight = false;
          this._snappedLockedNy = null;
          this._snappedStartPt = null;
          this._snappedAvgPressure = 0.55;
          this._holdAnchor = { x: e.clientX, y: e.clientY };
          this._hlStartClient = { x: e.clientX, y: e.clientY };
          this._lastMoveClient = { x: e.clientX, y: e.clientY, nx, ny };

          try {
            this.stage.setPointerCapture?.(e.pointerId);
          } catch (_) {}

          // Check if tapping on active Lasso selection box/handles first!
          if (!sideEraser && this.tool !== 'eraser' && this.selectedStrokeIndices?.length > 0 && this.lassoSelectionBox && window.PaperInkLasso) {
            const hitMode = window.PaperInkLasso.hitTestSelectionHandle(
              px,
              py,
              this.lassoSelectionBox,
              this.lassoSelectionAngle,
              22
            );
            if (hitMode) {
              const origBox = { ...this.lassoSelectionBox };
              const origStrokes = {};
              for (const idx of this.selectedStrokeIndices) {
                if (this.strokes[idx]) origStrokes[idx] = this.strokes[idx];
              }
              this.lassoInteraction = {
                mode: hitMode,
                startPx: px,
                startPy: py,
                origBox,
                origAngle: this.lassoSelectionAngle || 0,
                origStrokes,
                startPointerAngle: Math.atan2(py - origBox.cy, px - origBox.cx),
                didMutate: false,
              };
              return;
            }
            if (this.tool === 'lasso') {
              // Tapped outside selection in Lasso tool -> start fresh loop
              this.clearLassoSelection(false);
              this.renderLiveOverlayOnly();
            }
          }

          // Start drawing a Lasso selection loop
          if (!sideEraser && this.tool === 'lasso') {
            this.lassoPath = [[px, py]];
            this.renderLiveFrame(true);
            return;
          }

          const isEraser =
            this.tool === 'eraser' || sideEraser || this._oneShotHoverEraser || this._thumbHoldEraser;
          if (this._thumbHoldEraser && isEraser) this._thumbHoldErased = true;
          this._gestureIsEraser = isEraser;
          this.updateEraserCursor(e, !isEraser);

          if (isEraser) {
            this._preEraseSnapshot = perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice();
            this.eraseAtNormalized(nx, ny, { redraw: true });
            return;
          }

          this.pushUndoSnapshot();
          const qx = perf ? perf.quantizeCoord(nx) : Math.round(nx * 10000) / 10000;
          const qy = perf ? perf.quantizeCoord(ny) : Math.round(ny * 10000) / 10000;
          this.currentStroke = {
            id: uid('s'),
            tool: this.tool,
            color: this.color,
            width: this.width,
            opacity: this.opacity,
            points: [[qx, qy, pressure]],
          };
          this.renderLiveFrame(true);
        },
        { capture: true }
      );

      const handleMove = (e) => {
        if (!this.drawing || e.pointerId !== this.activePointerId) return;
        const perf = window.PaperInkPerf;
        const { metrics, px, py, nx: curNx, ny: curNy } = getStageCssCoords(e, false);
        const W = this.cssW || 1;
        const H = this.cssH || 1;

        if (e.pointerType === 'pen') {
          this.lastPenEventAt = Date.now();
          const sidePressed = this.isSPenSideButtonPressed(e);

          // CRITICAL HOVER GUARD: If pen is no longer physically touching screen (`buttons === 0`),
          // immediately end the active gesture instead of EVER recording phantom strokes in mid-air!
          if (typeof e.buttons === 'number' && e.buttons === 0 && !sidePressed) {
            handleUp(e);
            return;
          }

          // Instant mid-stroke Pen -> Eraser flip when pressing barrel button while drawing
          if (!this._gestureIsEraser && !this.lassoInteraction && this.tool !== 'lasso' && (sidePressed || this._thumbHoldEraser)) {
            flipActiveGestureToEraser(e, curNx, curNy, metrics);
          } else if (
            this._gestureIsEraser &&
            !sidePressed &&
            !this._oneShotHoverEraser &&
            !this._thumbHoldEraser &&
            (this.tool !== 'eraser' || this._barrelState.wasPressed)
          ) {
            // Cleanly end erase & return immediately to Pen (never draws stray ink on release!)
            exitEraseGestureToPenCleanly(e);
            return;
          } else {
            this.processBarrelButtonTransition(e, this.erasedDuringGesture);
            this.updateEraserCursor(
              e,
              !this._gestureIsEraser && !sidePressed && !this._oneShotHoverEraser && !this._thumbHoldEraser && this.tool !== 'eraser'
            );
          }
        }
        e.preventDefault();
        e.stopPropagation();

        // 1. Active Lasso Transform Interaction (Move / Corner Resize / Rotate)
        if (this.lassoInteraction && window.PaperInkLasso) {
          const inter = this.lassoInteraction;
          const distMoved = Math.hypot(px - inter.startPx, py - inter.startPy);
          if (!inter.didMutate && distMoved > 2) {
            const preSnapshot = perf ? perf.shallowCloneStrokes(this.strokes) : this.strokes.slice();
            for (const [idxStr, sObj] of Object.entries(inter.origStrokes)) {
              preSnapshot[Number(idxStr)] = sObj;
            }
            this.pushUndoSnapshot(preSnapshot);
            inter.didMutate = true;
            this._committedExcludeSet = new Set(this.selectedStrokeIndices);
            this.redrawCommitted();
          }

          if (inter.mode === 'move') {
            let dx = px - inter.startPx;
            let dy = py - inter.startPy;
            dx = Math.max(-inter.origBox.minX + 4, Math.min(W - inter.origBox.maxX - 4, dx));
            dy = Math.max(-inter.origBox.minY + 4, Math.min(H - inter.origBox.maxY - 4, dy));
            for (const [idxStr, origS] of Object.entries(inter.origStrokes)) {
              this.strokes[Number(idxStr)] = window.PaperInkLasso.transformStrokePx(origS, {
                cx: inter.origBox.cx,
                cy: inter.origBox.cy,
                dx,
                dy,
                scaleX: 1,
                scaleY: 1,
                angleRad: 0,
                W,
                H,
              });
            }
            this.lassoSelectionBox = {
              ...inter.origBox,
              minX: inter.origBox.minX + dx,
              maxX: inter.origBox.maxX + dx,
              minY: inter.origBox.minY + dy,
              maxY: inter.origBox.maxY + dy,
              cx: inter.origBox.cx + dx,
              cy: inter.origBox.cy + dy,
            };
          } else if (inter.mode === 'rotate') {
            const curPointerAngle = Math.atan2(py - inter.origBox.cy, px - inter.origBox.cx);
            const deltaAngle = curPointerAngle - inter.startPointerAngle;
            for (const [idxStr, origS] of Object.entries(inter.origStrokes)) {
              this.strokes[Number(idxStr)] = window.PaperInkLasso.transformStrokePx(origS, {
                cx: inter.origBox.cx,
                cy: inter.origBox.cy,
                dx: 0,
                dy: 0,
                scaleX: 1,
                scaleY: 1,
                angleRad: deltaAngle,
                W,
                H,
              });
            }
            this.lassoSelectionAngle = inter.origAngle + deltaAngle;
          } else if (['nw', 'ne', 'se', 'sw'].includes(inter.mode)) {
            const corner = inter.mode;
            const oppMap = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };
            const signMap = {
              nw: { sx: -1, sy: -1 },
              ne: { sx: 1, sy: -1 },
              se: { sx: 1, sy: 1 },
              sw: { sx: -1, sy: 1 },
            };
            const handlesOrig = window.PaperInkLasso.computeSelectionHandlesPx(inter.origBox, inter.origAngle);
            const opp = handlesOrig[oppMap[corner]];
            const sign = signMap[corner];
            const cos = Math.cos(inter.origAngle);
            const sin = Math.sin(inter.origAngle);
            const vx = px - opp.x;
            const vy = py - opp.y;
            const localX = vx * cos + vy * sin;
            const localY = -vx * sin + vy * cos;

            const newW = Math.max(24, localX * sign.sx);
            const newH = Math.max(24, localY * sign.sy);
            const scaleX = newW / Math.max(24, inter.origBox.width);
            const scaleY = newH / Math.max(24, inter.origBox.height);

            const newCx = opp.x + sign.sx * (newW * 0.5) * cos - sign.sy * (newH * 0.5) * sin;
            const newCy = opp.y + sign.sx * (newW * 0.5) * sin + sign.sy * (newH * 0.5) * cos;

            for (const [idxStr, origS] of Object.entries(inter.origStrokes)) {
              const rotatedLocalPts = origS.points.map((pt) => {
                const ox = pt[0] * W - inter.origBox.cx;
                const oy = pt[1] * H - inter.origBox.cy;
                const lx = (ox * cos + oy * sin) * scaleX;
                const ly = (-ox * sin + oy * cos) * scaleY;
                const fx = newCx + lx * cos - ly * sin;
                const fy = newCy + lx * sin + ly * cos;
                return [
                  Math.round(Math.max(0.001, Math.min(0.999, fx / W)) * 10000) / 10000,
                  Math.round(Math.max(0.001, Math.min(0.999, fy / H)) * 10000) / 10000,
                  pt[2] ?? 0.52,
                ];
              });
              const avgScale = Math.sqrt(Math.max(0.04, Math.abs(scaleX * scaleY)));
              this.strokes[Number(idxStr)] = {
                ...origS,
                width: Math.round(Math.max(0.7, Math.min(22, (Number(origS.width) || 2.4) * avgScale)) * 100) / 100,
                points: rotatedLocalPts,
              };
            }
            this.lassoSelectionBox = {
              minX: newCx - newW * 0.5,
              minY: newCy - newH * 0.5,
              maxX: newCx + newW * 0.5,
              maxY: newCy + newH * 0.5,
              cx: newCx,
              cy: newCy,
              width: newW,
              height: newH,
            };
          }
          if (!this._selBarRaf) {
            this._selBarRaf = requestAnimationFrame(() => {
              this._selBarRaf = 0;
              if (this.lassoInteraction) this.positionSelectionBar();
            });
          }
          this.scheduleLiveRender(true);
          return;
        }

        // 2. Active Lasso Freehand Loop Drawing
        if (this.lassoPath) {
          const last = this.lassoPath[this.lassoPath.length - 1];
          const dx = px - last[0];
          const dy = py - last[1];
          if (dx * dx + dy * dy >= 9) {
            this.lassoPath.push([px, py]);
            this.scheduleLiveRender(true);
          }
          return;
        }

        const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
        const events = coalesced && coalesced.length > 0 ? coalesced : [e];
        let erasedAny = false;
        let dirtyHighlighter = false;

        for (let idx = 0; idx < events.length; idx++) {
          const ev = events[idx];
          const nxRaw = (ev.clientX - metrics.left) / metrics.rectW;
          const nyRaw = (ev.clientY - metrics.top) / metrics.rectH;
          const nx = nxRaw < 0 ? 0 : nxRaw > 1 ? 1 : nxRaw;
          const ny = nyRaw < 0 ? 0 : nyRaw > 1 ? 1 : nyRaw;
          this._lastMoveClient = { x: ev.clientX, y: ev.clientY, nx, ny };

          if (this._gestureIsEraser) {
            if (this.eraseAtNormalized(nx, ny, { redraw: false })) {
              erasedAny = true;
            }
            continue;
          }

          if (!this.currentStroke) continue;
          const pts = this.currentStroke.points;

          // 1. Live Straightened Stroke (works for ALL pen tools once Hold-Snapped, plus instant Straight Highlighter mode!)
          const isAlwaysStraightHl = this.currentStroke.tool === 'highlighter' && this.straightHighlighter;
          if (this._strokeSnappedStraight || isAlwaysStraightHl) {
            const anchorStart = this._snappedStartPt || pts[0];
            const tool = this.normalizeTool(this.currentStroke.tool);
            const res = perf?.computeStraightenedStroke
              ? perf.computeStraightenedStroke({
                  tool,
                  startPt: anchorStart,
                  endNx: nx,
                  endNy: ny,
                  W: Math.max(1, metrics.cssW || metrics.rectW),
                  H: Math.max(1, metrics.cssH || metrics.rectH),
                  avgPressure: this._snappedAvgPressure || anchorStart[2] || 0.55,
                  lockedNy: this._strokeSnappedStraight ? this._snappedLockedNy : anchorStart[1],
                })
              : null;
            if (res?.points?.length) {
              this.currentStroke.points = res.points;
              dirtyHighlighter = true;
            }
            continue;
          }

          // 2. Universal Draw-and-Hold Straightener Detection for ALL Drawing Pen Tools!
          if (this.holdStraightenEnabled && this.isDrawingPenTool(this.currentStroke.tool)) {
            const start = pts[0];
            const totalDistPx = Math.hypot((nx - start[0]) * metrics.rectW, (ny - start[1]) * metrics.rectH);
            const moveFromAnchor = this._holdAnchor
              ? Math.hypot(ev.clientX - this._holdAnchor.x, ev.clientY - this._holdAnchor.y)
              : 999;
            if (moveFromAnchor > 5.5) {
              this._holdAnchor = { x: ev.clientX, y: ev.clientY };
              clearTimeout(this._straightenHoldTimer);
              this._straightenHoldTimer = null;
            }
            if (!this._straightenHoldTimer && totalDistPx >= 16) {
              this._straightenHoldTimer = setTimeout(() => {
                this.snapCurrentStrokeStraight();
              }, this.getHoldStraightenMs());
            }
          }

          const last = pts[pts.length - 1];
          const shouldAdd = perf
            ? perf.shouldAppendInkPoint(last, nx, ny, metrics.rectW, metrics.rectH, 1.5)
            : Math.hypot((nx - last[0]) * metrics.rectW, (ny - last[1]) * metrics.rectH) >= 1.5;
          if (!shouldAdd) continue;

          const rawP =
            ev.pointerType === 'pen' && typeof ev.pressure === 'number' && ev.pressure > 0
              ? ev.pressure
              : 0.52;
          const qx = perf ? perf.quantizeCoord(nx) : Math.round(nx * 10000) / 10000;
          const qy = perf ? perf.quantizeCoord(ny) : Math.round(ny * 10000) / 10000;
          const qp = perf ? perf.quantizePressure(rawP) : Math.round(rawP * 100) / 100;
          pts.push([qx, qy, qp]);
        }

        if (this._gestureIsEraser) {
          if (erasedAny) this.scheduleCommittedRedraw();
          return;
        }
        if (this.currentStroke) {
          this.scheduleLiveRender(dirtyHighlighter || this.currentStroke.tool === 'highlighter');
        }
      };

      const handleUp = (e) => {
        if (!this.drawing || e.pointerId !== this.activePointerId) {
          if (e.pointerType === 'pen') {
            const stillPressed = this.processBarrelButtonTransition(e, false);
            if (!stillPressed) {
              this.updateEraserCursor(e, this.tool !== 'eraser');
            }
          }
          return;
        }
        clearTimeout(this._straightenHoldTimer);
        this._straightenHoldTimer = null;
        if (this._liveRafId) {
          cancelAnimationFrame(this._liveRafId);
          this._liveRafId = 0;
        }
        if (this._selBarRaf) {
          cancelAnimationFrame(this._selBarRaf);
          this._selBarRaf = 0;
        }

        const wasPen = this.activePointerType === 'pen' || e.pointerType === 'pen';
        this.drawing = false;
        this.penDown = false;
        this.activePointerId = null;
        this.activePointerType = '';
        this._preEraseSnapshot = null;
        const wasEraser = this._gestureIsEraser;
        this._gestureIsEraser = false;
        this.lastAnyStrokeEndAt = Date.now();

        if (wasPen) {
          this.lastPenEventAt = Date.now();
          this.lastPenStrokeEndAt = Date.now();
          const stillPressed = this.processBarrelButtonTransition(e, this.erasedDuringGesture);
          this.setPenInRange(this.isPenHoverFresh());
          this.updateEraserCursor(e, !stillPressed && this.tool !== 'eraser');
          this.wakeQuickPill();
        } else {
          this.updateEraserCursor(null, true);
        }
        try {
          this.stage.releasePointerCapture?.(e.pointerId);
        } catch (_) {}
        try {
          this.canvas.releasePointerCapture?.(e.pointerId);
        } catch (_) {}

        // Finalize Lasso Transform (re-anchor moved/resized/rotated strokes to their new text location!)
        if (this.lassoInteraction) {
          const mutated = Boolean(this.lassoInteraction.didMutate);
          this.lassoInteraction = null;
          this._committedExcludeSet = null;
          if (mutated) {
            for (const idx of this.selectedStrokeIndices || []) {
              const st = this.strokes[idx];
              if (!st) continue;
              const updatedAnchor = this.captureAnchorForStroke({ ...st, anchor: null, _liveSubStrokes: null });
              if (updatedAnchor) {
                this.strokes[idx] = { ...st, anchor: updatedAnchor, _liveSubStrokes: null, _renderScale: 1 };
              }
            }
            this.redrawCommitted();
            this.renderLiveOverlayOnly();
            this.positionSelectionBar();
            this.persist();
          } else {
            this.renderLiveOverlayOnly();
          }
          return;
        }

        // Finalize Lasso Polygon Selection
        if (this.lassoPath) {
          const poly = this.lassoPath;
          this.lassoPath = null;
          if (poly.length >= 3 && window.PaperInkLasso) {
            const W = this.cssW || 1;
            const H = this.cssH || 1;
            const hits = [];
            for (let i = 0; i < this.strokes.length; i++) {
              if (window.PaperInkLasso.strokeIntersectsPolygon(this.strokes[i], poly, W, H)) {
                hits.push(i);
              }
            }
            this.selectedStrokeIndices = hits;
            this.lassoSelectionAngle = 0;
            this.updateLassoSelectionBox();
            this.renderLiveOverlayOnly();
            this.syncToolbarDynamicState();
            if (!hits.length && this.strokes.length > 0) {
              this.toast?.('Chưa khoanh trúng nét bút nào — hãy khoanh vòng quanh nét chữ');
            }
          } else {
            this.clearLassoSelection(true);
          }
          return;
        }

        if (wasEraser) {
          finalizeMidGestureErase();
          // Disarm Android 1-shot hover-click eraser immediately on nib lift -> instant auto-return to Pen!
          if (this._oneShotHoverEraser) {
            this._oneShotHoverEraser = false;
            this._barrelState.oneShotArmed = false;
            this._barrelState.activeEraser = false;
            this.syncBarrelVisualFast(this._thumbHoldEraser);
            this.updateEraserCursor(e, !this._thumbHoldEraser && this.tool !== 'eraser');
          }
          return;
        }

        if (this.currentStroke && this.currentStroke.points.length > 0) {
          const finished = this.currentStroke;
          this.currentStroke = null;
          this._strokeSnappedStraight = false;
          this._snappedLockedNy = null;
          this._snappedStartPt = null;
          this._snappedAvgPressure = 0.55;
          this.clearLiveCanvas();
          const anchor = this.captureAnchorForStroke(finished);
          if (anchor) finished.anchor = anchor;
          this.strokes.push(finished);
          this.commitSingleStrokeToCanvas(finished);
          this.persist();
        }
      };

      this.stage.addEventListener('pointermove', handleMove, { capture: true });
      this.stage.addEventListener('pointerup', handleUp, { capture: true });
      this.stage.addEventListener('pointercancel', handleUp, { capture: true });
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);

      // Lasso Floating Selection Action Bar buttons & Detail Panel Lasso Buttons
      document.getElementById('lasso-dup-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.duplicateSelectedStrokes();
      });
      document.getElementById('lasso-del-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteSelectedStrokes();
      });
      document.getElementById('lasso-done-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.clearLassoSelection(true);
        this.syncToolbarUI();
      });
      document.getElementById('pen-lasso-select-all')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setDetailOpen(false);
        this.selectAllStrokes();
      });
      document.getElementById('pen-lasso-delete-sel')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteSelectedStrokes();
      });

      // 2-Mode S Pen Switcher buttons (in both Quick Pill and Pen Toolbar)
      document.addEventListener('click', (e) => {
        const modeBtn = e.target.closest('[data-spen-mode]');
        if (modeBtn) {
          e.preventDefault();
          e.stopPropagation();
          this.setSPenMode(modeBtn.dataset.spenMode, { announce: true });
        }
      });

      document.getElementById('pen-spectrum-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.detailOpen && this.detailTab === 'color' && this.activePaletteId === 'spectrum') {
          this.setDetailOpen(false);
        } else {
          if (this.tool === 'eraser' || this.tool === 'lasso') {
            this.selectTool(this.lastNonEraserTool || 'fountain', false);
          }
          this.detailTab = 'color';
          this.activePaletteId = 'spectrum';
          this.setDetailOpen(true);
          this.saveCurrentBookPenPrefs();
          this.syncToolbarUI();
        }
      });

      // Left-Thumb Hold-to-Erase on Eraser buttons (0ms Momentary Eraser on phones even in Chrome for Android!)
      const bindThumbHoldEraser = (btnEl) => {
        if (!btnEl) return;
        btnEl.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'pen') return;
          this._thumbHoldEraser = true;
          this._thumbHoldPtrId = e.pointerId;
          this._thumbHoldStartAt = performance.now();
          this._thumbHoldErased = false;
          this.syncBarrelVisualFast(true);
        });
      };
      bindThumbHoldEraser(document.querySelector('.pen-tool-btn[data-pentool="eraser"]'));
      bindThumbHoldEraser(document.getElementById('spen-pill-eraser-btn'));

      const releaseThumbHoldEraser = (e) => {
        if (!this._thumbHoldEraser || (this._thumbHoldPtrId != null && e.pointerId !== this._thumbHoldPtrId)) {
          return;
        }
        const heldMs = performance.now() - (this._thumbHoldStartAt || 0);
        const usedAsHold = this._thumbHoldErased || heldMs >= 240;
        this._thumbHoldEraser = false;
        this._thumbHoldPtrId = null;
        this._thumbHoldErased = false;
        if (usedAsHold) {
          this._suppressNextEraserClick = true;
          setTimeout(() => {
            this._suppressNextEraserClick = false;
          }, 80);
          if (this.tool === 'eraser') {
            this.selectTool(this.lastNonEraserTool || 'fountain', false);
          } else {
            this.syncBarrelVisualFast(this.isMomentaryEraserActive());
          }
          this.updateEraserCursor(null, !this.isMomentaryEraserActive() && this.tool !== 'eraser');
        } else {
          this.syncBarrelVisualFast(this.isMomentaryEraserActive());
        }
      };
      window.addEventListener('pointerup', releaseThumbHoldEraser);
      window.addEventListener('pointercancel', releaseThumbHoldEraser);

      // Quick Pill actions (non-intrusive mini pill when full toolbar is collapsed)
      document.getElementById('spen-pill-open-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setActive(true);
      });
      document.getElementById('spen-pill-eraser-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._suppressNextEraserClick) {
          this._suppressNextEraserClick = false;
          return;
        }
        const next = this.tool === 'eraser' ? this.lastNonEraserTool || 'fountain' : 'eraser';
        this.selectTool(next, false);
        this.wakeQuickPill();
      });
      document.getElementById('spen-pill-undo-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.undo();
        this.wakeQuickPill();
      });

      // Tool buttons (tap again on active tool to open/close Samsung Notes Pen Panel!)
      document.querySelectorAll('.pen-tool-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.dataset.pentool === 'eraser' && this._suppressNextEraserClick) {
            this._suppressNextEraserClick = false;
            return;
          }
          this.selectTool(btn.dataset.pentool || 'fountain', true);
        });
      });

      // Delegated clicks inside toolbar + detail panel (colors, palettes, sizes, favorites, eraser modes)
      const handlePenUI = (e) => {
        const detailTabBtn = e.target.closest('[data-pen-tab]');
        if (detailTabBtn) {
          this.setDetailTab(detailTabBtn.dataset.penTab || 'stroke');
          return;
        }
        const colorBtn = e.target.closest('.pen-color-dot[data-pencolor]');
        if (colorBtn) {
          this.color = colorBtn.dataset.pencolor || 'auto';
          if (this.tool === 'eraser' || this.tool === 'lasso') {
            this.selectTool(this.lastNonEraserTool || 'fountain', false);
          }
          this.toolPrefs[this.tool] = { width: this.width, opacity: this.opacity, color: this.color };
          this.saveCurrentBookPenPrefs();
          this.syncToolbarUI();
          return;
        }
        const palTab = e.target.closest('[data-pen-palette]');
        if (palTab) {
          this.activePaletteId = palTab.dataset.penPalette || 'essential';
          this.saveCurrentBookPenPrefs();
          this.syncToolbarUI();
          return;
        }
        const sizeBtn = e.target.closest('.pen-size-btn[data-pensize]');
        if (sizeBtn) {
          this.width = parseFloat(sizeBtn.dataset.pensize) || 2.4;
          this.toolPrefs[this.tool] = { width: this.width, opacity: this.opacity, color: this.color };
          this.saveCurrentBookPenPrefs();
          this.syncToolbarUI();
          return;
        }
        const erMode = e.target.closest('[data-eraser-mode]');
        if (erMode) {
          this.eraserMode = erMode.dataset.eraserMode === 'area' ? 'area' : 'stroke';
          this.saveCurrentBookPenPrefs();
          this.syncToolbarUI();
          return;
        }
        const favApply = e.target.closest('[data-fav-apply]');
        if (favApply) {
          const fav = this.favorites.find((f) => f.id === favApply.dataset.favApply);
          if (fav) {
            this.tool = this.normalizeTool(fav.tool);
            if (this.tool !== 'eraser' && this.tool !== 'lasso') this.lastNonEraserTool = this.tool;
            this.color = fav.color;
            this.width = fav.width;
            this.opacity = fav.opacity ?? TOOL_META[this.tool].defaultOpacity;
            this.saveCurrentBookPenPrefs();
            this.syncToolbarUI();
          }
          return;
        }
        const favDel = e.target.closest('[data-fav-del]');
        if (favDel) {
          e.stopPropagation();
          this.favorites = this.favorites.filter((f) => f.id !== favDel.dataset.favDel);
          this.saveFavorites();
          this.syncToolbarUI();
          return;
        }
        if (e.target.closest('#pen-fav-add-btn')) {
          if (this.tool === 'eraser' || this.tool === 'lasso') {
            this.toast?.('Chọn một loại bút trước khi lưu yêu thích');
            return;
          }
          this.favorites.push({
            id: uid('fav'),
            tool: this.tool,
            color: this.color,
            width: Number(this.width.toFixed(1)),
            opacity: Number(this.opacity.toFixed(2)),
          });
          this.favorites = this.favorites.slice(-6);
          this.saveFavorites();
          this.syncToolbarUI();
          this.toast?.('Đã lưu vào Bút yêu thích');
        }
      };

      this.toolbar?.addEventListener('click', handlePenUI);
      this.detailPanel?.addEventListener('click', handlePenUI);

      document.getElementById('pen-expand-btn')?.addEventListener('click', () => {
        this.setDetailOpen(!this.detailOpen);
      });
      document.getElementById('pen-detail-close')?.addEventListener('click', () => {
        this.setDetailOpen(false);
      });

      document.getElementById('pen-width-slider')?.addEventListener('input', (e) => {
        this.width = parseFloat(e.target.value) || 2.4;
        this.toolPrefs[this.tool] = { width: this.width, opacity: this.opacity, color: this.color };
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-opacity-slider')?.addEventListener('input', (e) => {
        this.opacity = Math.max(0.15, Math.min(1, parseInt(e.target.value, 10) / 100));
        this.toolPrefs[this.tool] = { width: this.width, opacity: this.opacity, color: this.color };
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-straight-hl')?.addEventListener('change', (e) => {
        this.straightHighlighter = Boolean(e.target.checked);
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-hold-straight-toggle')?.addEventListener('change', (e) => {
        this.holdStraightenEnabled = Boolean(e.target.checked);
        this.saveHoldStraightenPref();
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-hold-straight-sec')?.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        this.holdStraightenSec = window.PaperInkPerf?.clampHoldStraightenSec
          ? window.PaperInkPerf.clampHoldStraightenSec(val, 0.4)
          : Math.round(Math.max(0.2, Math.min(1.5, val || 0.4)) * 10) / 10;
        this.saveHoldStraightenPref();
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-eraser-size')?.addEventListener('input', (e) => {
        this.eraserSize = parseInt(e.target.value, 10) || 18;
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-custom-color')?.addEventListener('input', (e) => {
        this.color = e.target.value;
        if (this.tool === 'eraser' || this.tool === 'lasso') {
          this.selectTool(this.lastNonEraserTool || 'fountain', false);
        }
        this.toolPrefs[this.tool] = { width: this.width, opacity: this.opacity, color: this.color };
        this.saveCurrentBookPenPrefs();
        this.syncToolbarUI();
      });

      document.getElementById('pen-undo-btn')?.addEventListener('click', () => this.undo());
      document.getElementById('pen-redo-btn')?.addEventListener('click', () => this.redo());
      const triggerClearPage = () => {
        if (this.strokes.length && confirm('Xóa toàn bộ nét viết S Pen trên trang này?')) {
          this.clearPage();
        }
      };
      document.getElementById('pen-clear-btn')?.addEventListener('click', triggerClearPage);
      document.getElementById('pen-eraser-clear-btn')?.addEventListener('click', triggerClearPage);
      document.getElementById('pen-spen-only-btn')?.addEventListener('click', () => {
        this.setSPenOnly(!this.sPenOnly);
        this.toast?.(
          this.sPenOnly
            ? 'Tự động: Bút S Pen ghi chú · Ngón tay lật trang & chống tì tay'
            : 'Cho phép vẽ bằng cả ngón tay và chuột'
        );
      });
      document.getElementById('pen-done-btn')?.addEventListener('click', () => {
        this.setActive(false);
        this.wakeQuickPill();
      });
    }
  }

  window.PaperInkSPen = SPenInkCanvas;
})();
