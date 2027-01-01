(function () {
  'use strict';

  const WORKER_SRC = './vendor/pdf.worker.min.js';
  const MAX_CACHED_PAGES = 6;

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function configureWorker() {
    const lib = window.pdfjsLib;
    if (!lib) return null;
    if (lib.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
      lib.GlobalWorkerOptions.workerSrc = WORKER_SRC;
    }
    return lib;
  }

  async function openPdfDocument(uint8Array) {
    const lib = configureWorker();
    if (!lib) {
      throw new Error('Trình đọc PDF chưa sẵn sàng. Vui lòng tải lại ứng dụng.');
    }
    // Pass a copy because PDF.js worker may detach/transfer the underlying ArrayBuffer
    const copy1 = new Uint8Array(uint8Array);
    try {
      const loadingTask = lib.getDocument({
        data: copy1,
        useSystemFonts: true,
        isEvalSupported: false,
      });
      return await loadingTask.promise;
    } catch (workerErr) {
      // Fallback for restricted WebViews where WebWorker loading may fail
      const copy2 = new Uint8Array(uint8Array);
      const fallbackTask = lib.getDocument({
        data: copy2,
        disableWorker: true,
        useSystemFonts: true,
        isEvalSupported: false,
      });
      return await fallbackTask.promise;
    }
  }

  function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.88) {
    return new Promise((resolve) => {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => resolve(blob), type, quality);
      } else {
        try {
          const dataUrl = canvas.toDataURL(type, quality);
          const parts = dataUrl.split(',');
          const bin = atob(parts[1] || '');
          const u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          resolve(new Blob([u8], { type }));
        } catch (_) {
          resolve(null);
        }
      }
    });
  }

  function buildTextLayerHtml(textContent, viewport, pdfjsLib) {
    if (!textContent || !Array.isArray(textContent.items) || !textContent.items.length) {
      return { html: '', wordCount: 0 };
    }
    const vw = Math.max(1, viewport.width);
    const vh = Math.max(1, viewport.height);
    const spans = [];
    let words = 0;

    for (const item of textContent.items) {
      const str = typeof item.str === 'string' ? item.str : '';
      if (!str || !str.trim()) continue;
      words += str.trim().split(/\s+/).filter(Boolean).length;

      let tx = null;
      if (pdfjsLib?.Util?.transform && Array.isArray(item.transform)) {
        tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
      } else if (Array.isArray(item.transform)) {
        const [a, b, c, d, e, f] = item.transform;
        tx = [a, b, c, d, e, vh - f];
      }
      if (!tx) continue;

      const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12);
      const leftPct = Math.max(0, Math.min(99, (tx[4] / vw) * 100));
      const topPx = tx[5] - fontHeight * 0.85;
      const topPct = Math.max(0, Math.min(99, (topPx / vh) * 100));
      const heightPct = Math.max(0.8, Math.min(20, (fontHeight / vh) * 100));
      const widthPx = (item.width || 0) * viewport.scale;
      const widthStyle = widthPx > 2 ? `width:${Math.min(100 - leftPct, (widthPx / vw) * 100).toFixed(3)}%;` : '';

      spans.push(
        `<span class="pdf-text-span" style="left:${leftPct.toFixed(3)}%;top:${topPct.toFixed(3)}%;height:${heightPct.toFixed(3)}%;font-size:${Math.max(8, fontHeight * 0.85).toFixed(1)}px;${widthStyle}">${escHtml(str)}</span>`
      );
    }

    return {
      html: spans.length ? `<div class="pdf-text-layer">${spans.join('')}</div>` : '',
      wordCount: words,
    };
  }

  class PdfBook {
    constructor(uint8Array) {
      this.bytes = uint8Array instanceof Uint8Array ? uint8Array : new Uint8Array(uint8Array);
      this.format = 'pdf';
      this.isPdf = true;
      this.pdfDoc = null;
      this.meta = {
        title: 'Untitled PDF',
        author: 'Unknown Author',
        language: 'en',
        description: '',
        series: '',
        seriesIndex: null,
        genres: [],
        format: 'pdf',
        pageCount: 0,
      };
      this.spine = [];
      this.toc = [];
      this.totalWeight = 1;
      this.pageCache = new Map();
      this.pageBlobUrls = new Map();
      this.pageOrder = [];
      this.tocTitleByPage = new Map();
    }

    async parse(fileName = '', fileSize = 0, options = {}) {
      const metaOnly = Boolean(options && options.metaOnly);
      this.pdfDoc = await openPdfDocument(this.bytes);
      const numPages = Math.max(1, this.pdfDoc.numPages || 1);

      let info = {};
      let xmp = null;
      try {
        const md = await this.pdfDoc.getMetadata();
        info = md?.info || {};
        xmp = md?.metadata || null;
      } catch (_) {}

      const stripExt =
        window.PaperInkMobiAzw3?.stripBookExtension || ((n) => String(n || '').replace(/\.pdf$/i, ''));
      const rawTitle =
        (typeof info.Title === 'string' && info.Title.trim()) ||
        (xmp && typeof xmp.get === 'function' && (xmp.get('dc:title') || '')) ||
        stripExt(fileName).replace(/[_]+/g, ' ').trim() ||
        'Untitled PDF';
      const rawAuthor =
        (typeof info.Author === 'string' && info.Author.trim()) ||
        (xmp && typeof xmp.get === 'function' && (xmp.get('dc:creator') || '')) ||
        '';
      const rawDesc =
        (typeof info.Subject === 'string' && info.Subject.trim()) ||
        (xmp && typeof xmp.get === 'function' && (xmp.get('dc:description') || '')) ||
        '';
      const rawKeywords = typeof info.Keywords === 'string' ? info.Keywords : '';
      const subjects = rawKeywords
        ? rawKeywords
            .split(/[;,|]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      let title = rawTitle;
      let author = rawAuthor || 'Unknown Author';
      let series = '';
      let seriesIndex = null;
      let genres = [];
      let language = 'en';

      const metaMod = window.PaperInkMetadata;
      if (metaMod?.analyzeBookMetadata) {
        const analyzed = metaMod.analyzeBookMetadata({
          title,
          author,
          fileName,
          description: rawDesc,
          series,
          seriesIndex,
          subjects,
          language,
          size: fileSize || this.bytes.length,
        });
        title = analyzed.title || title;
        author = analyzed.author || author;
        series = analyzed.series || '';
        seriesIndex = analyzed.seriesIndex ?? null;
        genres = Array.isArray(analyzed.genres) ? analyzed.genres : [];
        language = analyzed.language || language;
      }

      this.meta = {
        title,
        author,
        language,
        description: rawDesc,
        series,
        seriesIndex,
        genres,
        format: 'pdf',
        pageCount: numPages,
      };

      if (metaOnly) {
        return this;
      }

      // Build spine: 1 spine item = 1 PDF page
      this.spine = [];
      for (let i = 0; i < numPages; i++) {
        this.spine.push({
          index: i,
          id: `pdf_p_${i + 1}`,
          fullPath: `pdf_p_${i + 1}`,
          title: `Trang ${i + 1} / ${numPages}`,
          weight: 1000,
          cumStart: i * 1000,
        });
      }
      this.totalWeight = Math.max(1, numPages * 1000);

      // Parse PDF outline (table of contents) if available
      await this._loadOutline();
      return this;
    }

    async _loadOutline() {
      this.toc = [];
      this.tocTitleByPage.clear();
      if (!this.pdfDoc || typeof this.pdfDoc.getOutline !== 'function') return;
      try {
        const outline = await this.pdfDoc.getOutline();
        if (!Array.isArray(outline) || !outline.length) return;

        const walk = async (items, level) => {
          for (const item of items) {
            if (!item) continue;
            let pageIndex = -1;
            try {
              let dest = item.dest;
              if (typeof dest === 'string') {
                dest = await this.pdfDoc.getDestination(dest);
              }
              if (Array.isArray(dest) && dest[0]) {
                if (typeof dest[0] === 'number') {
                  pageIndex = dest[0];
                } else {
                  pageIndex = await this.pdfDoc.getPageIndex(dest[0]);
                }
              }
            } catch (_) {}

            const label = String(item.title || '').replace(/\s+/g, ' ').trim();
            if (label && pageIndex >= 0 && pageIndex < this.spine.length) {
              this.toc.push({
                label,
                spineIndex: pageIndex,
                fragment: '',
                level,
              });
              if (!this.tocTitleByPage.has(pageIndex)) {
                this.tocTitleByPage.set(pageIndex, label);
                this.spine[pageIndex].title = `${label} · Tr.${pageIndex + 1}`;
              }
            }
            if (Array.isArray(item.items) && item.items.length) {
              await walk(item.items, Math.min(3, level + 1));
            }
          }
        };

        await walk(outline, 0);
      } catch (_) {}

      // If PDF has no outline, provide quick landmark jumps every 10 pages for easy navigation
      if (!this.toc.length && this.spine.length > 1) {
        const step = this.spine.length <= 20 ? 1 : this.spine.length <= 100 ? 5 : 10;
        for (let i = 0; i < this.spine.length; i += step) {
          this.toc.push({
            label: `Trang ${i + 1}`,
            spineIndex: i,
            fragment: '',
            level: 0,
          });
        }
      }
    }

    async getCoverBlob() {
      if (!this.pdfDoc || typeof document === 'undefined') return null;
      let page = null;
      try {
        page = await this.pdfDoc.getPage(1);
        const baseVp = page.getViewport({ scale: 1 });
        const targetW = 360;
        const scale = Math.max(0.25, Math.min(2.0, targetW / Math.max(1, baseVp.width)));
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return null;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        return await canvasToBlob(canvas, 'image/jpeg', 0.84);
      } catch (_) {
        return null;
      } finally {
        try {
          page?.cleanup?.();
        } catch (_) {}
      }
    }

    _evictOldPages(keepIndex) {
      while (this.pageOrder.length > MAX_CACHED_PAGES) {
        const oldest = this.pageOrder.shift();
        if (oldest === keepIndex) {
          this.pageOrder.push(oldest);
          break;
        }
        this.pageCache.delete(oldest);
        const oldUrl = this.pageBlobUrls.get(oldest);
        if (oldUrl) {
          try {
            URL.revokeObjectURL(oldUrl);
          } catch (_) {}
          this.pageBlobUrls.delete(oldest);
        }
      }
    }

    async loadChapter(pageIndex) {
      if (!this.pdfDoc) return null;
      const clamped = Math.max(0, Math.min(this.spine.length - 1, pageIndex));
      if (this.pageCache.has(clamped)) {
        return this.pageCache.get(clamped);
      }

      const page = await this.pdfDoc.getPage(clamped + 1);
      try {
        const baseVp = page.getViewport({ scale: 1 });
        const stageEl = document.getElementById('page-mask') || document.getElementById('reader-stage');
        const availW = Math.max(320, (stageEl?.clientWidth || window.innerWidth || 420) - 16);
        const availH = Math.max(420, (stageEl?.clientHeight || window.innerHeight || 740) - 16);

        const fitScale = Math.min(availW / Math.max(1, baseVp.width), availH / Math.max(1, baseVp.height));
        const dpr = Math.min(window.devicePixelRatio || 1.5, 2.25);
        let renderScale = Math.max(1.0, fitScale * dpr);

        // Cap total pixel count so memory stays smooth on Android phones
        const estPixels = baseVp.width * renderScale * baseVp.height * renderScale;
        if (estPixels > 3800000) {
          renderScale *= Math.sqrt(3800000 / estPixels);
        }

        const renderVp = page.getViewport({ scale: renderScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(renderVp.width));
        canvas.height = Math.max(1, Math.round(renderVp.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) throw new Error('Không khởi tạo được canvas vẽ trang PDF.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.91);
        const imgUrl = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/jpeg', 0.88);
        if (blob) {
          this.pageBlobUrls.set(clamped, imgUrl);
        }

        // Build selectable transparent text overlay for A->V tap-translate, highlights & dictionary
        let textLayer = { html: '', wordCount: 0 };
        try {
          const textContent = await page.getTextContent();
          const cssVp = page.getViewport({ scale: Math.max(0.5, fitScale) });
          textLayer = buildTextLayerHtml(textContent, cssVp, window.pdfjsLib);
        } catch (_) {}

        const ratio = (baseVp.width / Math.max(1, baseVp.height)).toFixed(4);
        const tocName = this.tocTitleByPage.get(clamped);
        const pageTitle = tocName
          ? `${tocName} · Trang ${clamped + 1}/${this.spine.length}`
          : `Trang ${clamped + 1} / ${this.spine.length}`;

        const html = `
          <div class="pdf-page-shell" data-pdf-page="${clamped + 1}">
            <div class="pdf-page-wrap" style="--pdf-ar:${ratio};aspect-ratio:${ratio};">
              <img class="pdf-page-img" src="${imgUrl}" alt="Trang ${clamped + 1}" draggable="false" />
              ${textLayer.html}
            </div>
          </div>
        `;

        const chapter = {
          index: clamped,
          title: pageTitle,
          html,
          wordCount: textLayer.wordCount,
          isPdfPage: true,
        };
        this.pageCache.set(clamped, chapter);
        this.pageOrder.push(clamped);
        this._evictOldPages(clamped);
        return chapter;
      } finally {
        try {
          page.cleanup?.();
        } catch (_) {}
      }
    }

    getBookPercent(spineIndex, _chapterRatio) {
      if (!this.spine.length) return 0;
      if (this.spine.length === 1) return 100;
      const clampedIdx = Math.max(0, Math.min(this.spine.length - 1, spineIndex));
      return Math.max(0, Math.min(100, (clampedIdx / (this.spine.length - 1)) * 100));
    }

    getEstimatedMinutesLeft(spineIndex, _chapterRatio) {
      if (!this.spine.length) return 0;
      const remainingPages = Math.max(0, this.spine.length - 1 - spineIndex);
      return remainingPages === 0 ? 1 : Math.max(1, Math.round(remainingPages * 1.4));
    }

    destroy() {
      for (const url of this.pageBlobUrls.values()) {
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }
      this.pageBlobUrls.clear();
      this.pageCache.clear();
      this.pageOrder = [];
      if (this.pdfDoc) {
        try {
          this.pdfDoc.destroy();
        } catch (_) {}
        this.pdfDoc = null;
      }
      this.bytes = null;
    }
  }

  window.PaperInkPdf = {
    PdfBook,
    async loadFromBlob(blob, fileName = '', options = {}) {
      const ab = await blob.arrayBuffer();
      const book = new PdfBook(new Uint8Array(ab));
      await book.parse(fileName || blob?.name || '', blob?.size || ab.byteLength, options);
      return book;
    },
  };
})();
