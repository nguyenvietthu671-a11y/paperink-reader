const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');

const { LibraryManager } = require('./lib/library');
const { StateStore } = require('./lib/state');
const { DictionaryService } = require('./lib/dictionary');
const { ServerCloudSync } = require('./lib/cloud-sync');
const { AuthManager } = require('./lib/auth');
const { GoodreadsService, canonicalSeriesKey } = require('./lib/goodreads');
const { TranslatorService } = require('./lib/translator');
const viProse = require('./public/js/vi-prose-polisher');
const mobiAzw3Parser = require('./public/js/mobi-azw3-parser');

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const APP_DIR = __dirname;
const PUBLIC_DIR = path.join(APP_DIR, 'public');
const DATA_DIR = process.env.PAPERINK_DATA_DIR
  ? path.resolve(process.env.PAPERINK_DATA_DIR)
  : path.join(APP_DIR, 'data');
const serverTranslator = new TranslatorService(path.join(DATA_DIR, 'translations-cache.json'));
let BOOKS_DIR = process.env.PAPERINK_BOOKS_DIR
  ? path.resolve(process.env.PAPERINK_BOOKS_DIR)
  : path.resolve(APP_DIR, '..');
if (!process.env.PAPERINK_BOOKS_DIR) {
  try {
    fs.accessSync(BOOKS_DIR, fs.constants.W_OK);
  } catch (_) {
    BOOKS_DIR = path.join(DATA_DIR, 'books');
    try {
      fs.mkdirSync(BOOKS_DIR, { recursive: true });
    } catch (__) {}
  }
}

const JSZIP_PATH = path.join(APP_DIR, 'node_modules', 'jszip', 'dist', 'jszip.min.js');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.epub': 'application/epub+zip',
  '.pdf': 'application/pdf',
  '.azw3': 'application/vnd.amazon.ebook',
  '.mobi': 'application/x-mobipocket-ebook',
};

function getLanIPs() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    const lower = name.toLowerCase();
    const isVirtual =
      lower.includes('vethernet') ||
      lower.includes('wsl') ||
      lower.includes('hyper-v') ||
      lower.includes('virtual') ||
      lower.includes('vmware') ||
      lower.includes('docker') ||
      lower.includes('loopback');
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        let score = 0;
        if (!isVirtual) score += 10;
        if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan')) score += 5;
        if (net.address.startsWith('192.168.')) score += 3;
        else if (net.address.startsWith('10.')) score += 2;
        candidates.push({ name, address: net.address, score });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.map((c) => c.address);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 32 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function readRawBody(req, maxBytes = 150 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('File too large (max 150MB)'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sanitizeBookFileName(rawName, fallbackExt = '.epub') {
  let name = String(rawName || `book${fallbackExt}`);
  try {
    name = decodeURIComponent(name);
  } catch (_) {}
  name = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
  if (!name) name = `book_${Date.now()}${fallbackExt}`;
  if (!mobiAzw3Parser.SUPPORTED_BOOK_EXT_RE.test(name)) name += fallbackExt;
  return name;
}

async function serveStaticFile(res, filePath, customHeaders = {}) {
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) return false;
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': mime,
      'Content-Length': stat.size,
      ...customHeaders,
    };
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
    return true;
  } catch (_) {
    return false;
  }
}

async function main() {
  const library = new LibraryManager(BOOKS_DIR, DATA_DIR);
  const stateStore = new StateStore(DATA_DIR);
  const dictService = new DictionaryService(DATA_DIR);
  const cloudSync = new ServerCloudSync(DATA_DIR, stateStore);
  const authManager = new AuthManager(DATA_DIR);
  const goodreads = new GoodreadsService(DATA_DIR);

  await Promise.all([
    library.init(),
    stateStore.init(),
    dictService.init(),
    cloudSync.init(),
    authManager.init(),
    goodreads.init(),
  ]);

  // Watch PC books folder so newly copied/downloaded EPUB/PDF/AZW3/MOBI books auto-sync into Online library
  let watchTimer = null;
  try {
    fs.watch(BOOKS_DIR, { persistent: false }, (_eventType, fileName) => {
      if (fileName && !mobiAzw3Parser.SUPPORTED_BOOK_EXT_RE.test(String(fileName))) return;
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        library.scan().catch((err) => console.error('[PaperInk] Auto-rescan error:', err));
      }, 1200);
    });
  } catch (_) {}

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(urlObj.pathname);

      // Full CORS + Chrome Private Network Access support for cross-origin PC <-> Web/PWA sync
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Filename, X-File-Name');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      // API: Server info + LAN QR Code + Cloud Sync info + Auth status
      if (req.method === 'GET' && pathname === '/api/info') {
        const ips = getLanIPs();
        const lanUrls = ips.map((ip) => `http://${ip}:${PORT}`);
        const primaryUrl = lanUrls[0] || `http://localhost:${PORT}`;
        const qrSvg = await QRCode.toString(primaryUrl, {
          type: 'svg',
          margin: 1,
          width: 220,
          color: { dark: '#1c1b18', light: '#00000000' },
        });
        sendJson(res, 200, {
          name: 'PaperInk',
          version: '1.0.0',
          booksCount: library.books.length,
          booksDir: BOOKS_DIR,
          lanUrls,
          primaryUrl,
          qrSvg,
          cloudSync: cloudSync.getInfo(),
          userCount: authManager.users.size,
        });
        return;
      }

      // API: Auth Register
      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const { username, password, displayName } = body || {};
        const regResult = await authManager.register(username, password, displayName);
        if (!regResult.ok) {
          sendJson(res, 400, regResult);
          return;
        }
        sendJson(res, 200, {
          ...regResult,
          cloudSync: cloudSync.getInfo(),
        });
        return;
      }

      // API: Auth Login
      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const { username, password } = body || {};
        const loginResult = await authManager.login(username, password);
        if (!loginResult.ok) {
          sendJson(res, 401, loginResult);
          return;
        }
        sendJson(res, 200, {
          ...loginResult,
          cloudSync: cloudSync.getInfo(),
        });
        return;
      }

      // API: Auth Me (Verify current session token)
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const authHdr = req.headers['authorization'] || '';
        const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
        const user = authManager.verifyToken(token);
        if (!user) {
          sendJson(res, 401, { ok: false, error: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn' });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          user: {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
          },
          cloudSync: cloudSync.getInfo(),
        });
        return;
      }

      // API: Auth State Sync (Sync library state tied to user)
      if (req.method === 'POST' && pathname === '/api/auth/sync') {
        const authHdr = req.headers['authorization'] || '';
        const token = authHdr.startsWith('Bearer ') ? authHdr.slice(7).trim() : '';
        const user = authManager.verifyToken(token);
        const body = await readJsonBody(req);
        const merged = stateStore.mergeState(body);
        cloudSync.syncPush().catch(() => {});
        sendJson(res, 200, {
          ok: true,
          user: user ? { id: user.id, username: user.username, displayName: user.displayName } : null,
          state: merged,
        });
        return;
      }

      // API: Library list
      if (req.method === 'GET' && pathname === '/api/library') {
        sendJson(res, 200, {
          count: library.books.length,
          books: library.getPublicList(),
        });
        return;
      }

      // API: Rescan library folder
      if (req.method === 'POST' && pathname === '/api/library/rescan') {
        await library.scan();
        sendJson(res, 200, {
          ok: true,
          count: library.books.length,
          books: library.getPublicList(),
        });
        return;
      }

      // API: Smart 1-Click Auto-Update EPUBs from Machine (Phase 1 fast add — classification runs in Phase 2!)
      if (req.method === 'POST' && pathname === '/api/library/auto-update') {
        const body = await readJsonBody(req).catch(() => ({}));
        const extraDirs = Array.isArray(body?.extraDirs) ? body.extraDirs : [];
        const shouldEnrich = urlObj.searchParams.get('enrich') === '1';
        const updateRes = await library.autoUpdateFromMachine({ extraDirs });

        if (updateRes.addedCount > 0) {
          let stateChanged = false;
          for (const b of updateRes.addedBooks || []) {
            if (b?.id && stateStore.state.hiddenBookIds?.[b.id]) {
              delete stateStore.state.hiddenBookIds[b.id];
              stateChanged = true;
            }
          }
          if (stateChanged) stateStore.scheduleSave();

          if (shouldEnrich) {
            goodreads
              .enrichLibraryAll(library, stateStore, { forceAllBooks: false })
              .then(() => cloudSync.syncPush())
              .catch(() => {});
          }
        }

        sendJson(res, 200, updateRes);
        return;
      }

      // API: Streaming NDJSON Auto-Update with live per-file progress events
      if (req.method === 'POST' && pathname === '/api/library/auto-update-stream') {
        const body = await readJsonBody(req).catch(() => ({}));
        const extraDirs = Array.isArray(body?.extraDirs) ? body.extraDirs : [];
        res.writeHead(200, {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        const writeEvt = (obj) => {
          if (res.writableEnded || res.destroyed) return;
          try {
            res.write(JSON.stringify(obj) + '\n');
          } catch (_) {}
        };
        try {
          const updateRes = await library.autoUpdateFromMachine({
            extraDirs,
            onProgress: (prog) => writeEvt({ type: 'progress', ...prog }),
          });
          if (updateRes.addedCount > 0) {
            let stateChanged = false;
            for (const b of updateRes.addedBooks || []) {
              if (b?.id && stateStore.state.hiddenBookIds?.[b.id]) {
                delete stateStore.state.hiddenBookIds[b.id];
                stateChanged = true;
              }
            }
            if (stateChanged) stateStore.scheduleSave();
          }
          writeEvt({ type: 'done', ...updateRes });
        } catch (err) {
          writeEvt({ type: 'error', error: err.message || 'Auto-update failed' });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // API: Get / Save PC Auto-Update Scan Folders Config
      if (req.method === 'GET' && pathname === '/api/library/update-config') {
        const cfg = await library.loadUpdateConfig();
        const activeDirs = await library.getCandidateScanDirs();
        sendJson(res, 200, {
          ok: true,
          booksDir: BOOKS_DIR,
          config: cfg,
          activeScanDirs: activeDirs,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/library/update-config') {
        const body = await readJsonBody(req).catch(() => ({}));
        const saved = await library.saveUpdateConfig(body);
        const activeDirs = await library.getCandidateScanDirs();
        sendJson(res, 200, {
          ok: true,
          booksDir: BOOKS_DIR,
          config: saved,
          activeScanDirs: activeDirs,
        });
        return;
      }

      // API: Single Book Goodreads Description & Metadata Lookup
      if (req.method === 'GET' && pathname === '/api/goodreads/book') {
        const title = urlObj.searchParams.get('title') || '';
        const author = urlObj.searchParams.get('author') || '';
        const bookId = urlObj.searchParams.get('bookId') || '';
        const force = urlObj.searchParams.get('force') === '1';

        const result = await goodreads.lookupBook({
          title,
          author,
          needFullDescription: true,
          forceRefresh: force,
        });

        if (result && bookId && library.getBook(bookId)) {
          const changed = library.updateBookMetadata(bookId, {
            description: result.description || '',
            series: result.series || '',
            seriesIndex: result.seriesIndex ?? null,
            genres: result.genres || [],
            goodreadsRating: result.goodreadsRating || null,
            goodreadsUrl: result.goodreadsUrl || null,
            descSource: result.source || 'goodreads',
          });
          if (changed) {
            library.saveIndex().catch(() => {});
          }
        }

        sendJson(res, 200, { ok: Boolean(result), result: result || null });
        return;
      }

      // API: Single Series Goodreads Description & Metadata Lookup
      if (req.method === 'GET' && pathname === '/api/goodreads/series') {
        const series = urlObj.searchParams.get('series') || '';
        const author = urlObj.searchParams.get('author') || '';
        const force = urlObj.searchParams.get('force') === '1';
        const sKey = canonicalSeriesKey(series);
        const sBooks = library.books.filter((b) => b.series && canonicalSeriesKey(b.series) === sKey);

        const result = await goodreads.lookupSeries({
          seriesName: series,
          author,
          books: sBooks,
          forceRefresh: force,
        });

        if (result && result.description && sKey) {
          const existing = stateStore.state.seriesMeta?.[sKey];
          if (!existing?.manual || force) {
            if (!stateStore.state.seriesMeta) stateStore.state.seriesMeta = {};
            stateStore.state.seriesMeta[sKey] = {
              name: series,
              author: result.author || author || '',
              subtitle: result.subtitle || '',
              seriesUrl: result.seriesUrl || '',
              genres: result.genres,
              tags: result.tags,
              description: result.description,
              source: result.source || 'goodreads',
              enrichedOnline: true,
              manual: false,
              updatedAt: Date.now(),
            };
            stateStore.scheduleSave();
            cloudSync.syncPush().catch(() => {});
          }
        }

        sendJson(res, 200, { ok: Boolean(result), result: result || null });
        return;
      }

      // API: Batch Enrich All Books & Series from Goodreads
      if (req.method === 'POST' && pathname === '/api/library/enrich-all') {
        const body = await readJsonBody(req).catch(() => ({}));
        const status = await goodreads.enrichLibraryAll(library, stateStore, {
          forceAllBooks: Boolean(body?.forceAllBooks),
        });
        cloudSync.syncPush().catch(() => {});
        sendJson(res, 200, {
          ok: true,
          status,
          count: library.books.length,
          books: library.getPublicList(),
          state: stateStore.getState(),
        });
        return;
      }

      // API: Goodreads Batch Enrich Status
      if (req.method === 'GET' && pathname === '/api/library/enrich-status') {
        sendJson(res, 200, goodreads.getStatus());
        return;
      }

      // API: Reclassify All Books & Series (drops stale auto guesses, preserves manual overrides & reading progress)
      if (req.method === 'POST' && pathname === '/api/library/reclassify-all') {
        const resReclass = await library.reclassifyAllBooks();
        const junkGrRe = /\b(collection|anthology|complete works|box\s*set|omnibus)\b/i;
        let purgedCache = 0;
        if (goodreads?.cache?.books) {
          for (const [ck, val] of Object.entries(goodreads.cache.books)) {
            if (!val) continue;
            const descHead = String(val.description || '').slice(0, 180);
            if (junkGrRe.test(String(val.title || '')) || /the\s+agatha\s+christie\s+collection/i.test(descHead)) {
              delete goodreads.cache.books[ck];
              purgedCache++;
            }
          }
          if (purgedCache > 0) goodreads.saveCache().catch(() => {});
        }

        // Update non-manual bookMetaOverrides so desktop & mobile clients immediately inherit accurate genres/series & Vietnamese descriptions
        const ovMap = stateStore.state.bookMetaOverrides || {};
        let updatedOverrides = 0;
        let translatedCount = 0;
        const metadataMod = require('./public/js/metadata-enricher');
        const trService = serverTranslator;
        const junkDescRe = /the\s+agatha\s+christie\s+collection|agatha\s+raisin\s+has\s+already\s+come\s+a\s+long\s+way/i;
        const currentSchema = Number(metadataMod.META_SCHEMA_VERSION || 0);
        for (const b of resReclass.books) {
          const ov = ovMap[b.id];
          if (!ov || ov.manual) continue;
          ov.title = b.title || ov.title || '';
          ov.fileName = b.fileName || ov.fileName || '';
          ov.author = b.author || ov.author;
          ov.series = b.series || '';
          ov.seriesIndex = b.series ? (b.seriesIndex ?? null) : null;
          ov.subSeries = b.series ? (b.subSeries || '') : '';
          ov.subSeriesIndex = b.subSeries ? (b.subSeriesIndex ?? null) : null;
          ov.genres = Array.isArray(b.genres) && b.genres.length ? b.genres : ['Classic & Literary Fiction'];
          ov.tags = Array.isArray(b.tags) ? b.tags : [];
          ov.metaSchema = currentSchema;
          if (ov.description && junkDescRe.test(String(ov.description))) {
            ov.description = b.description || '';
            ov.descSource = null;
          }
          if (ov.description && metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(ov.description)) {
            const tr = await trService.translateToVi(ov.description, { kind: 'book' });
            if (tr?.translated && tr.translated !== ov.description) {
              ov.description = tr.translated;
              translatedCount++;
            }
          } else if (ov.description && viProse?.polishVietnameseBookProse) {
            const polished = viProse.polishVietnameseBookProse(ov.description, { kind: 'book' });
            if (polished && polished !== ov.description) {
              ov.description = polished;
            }
          }
          ov.updatedAt = Date.now();
          updatedOverrides++;
        }

        // Helper: infer readable title hint from legacy local_... IDs that lacked saved title/fileName
        const inferHintFromOverrideId = (id, ov) => {
          if (ov.title || ov.fileName) return ov.title || ov.fileName;
          if (id === 'demo_scandal_in_bohemia') return 'A Scandal in Bohemia';
          if (!String(id).startsWith('local_')) return '';
          let stem = String(id)
            .replace(/^local_/, '')
            .replace(/_\d+$/, '')
            .replace(/^_+OceanofPDF_com_/i, '')
            .replace(/^_*(?:In_Death|Lucas_Davenport|Millennium|Fae_of_Snow___Ice|Hope_Street_Church|Penn_Cage|Sun_Eater)_*\d*(?:_\d+)?_*/i, '')
            .replace(/_+/g, ' ')
            .trim();
          const normKey = stem.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
          if (normKey.length >= 4 && /robb|nora roberts/i.test(String(ov.author || '')) && metadataMod.IN_DEATH_VOLUMES) {
            const cand = Object.keys(metadataMod.IN_DEATH_VOLUMES).filter((k) => k.startsWith(normKey));
            if (cand.length === 1) return cand[0];
          }
          const authNorm = metadataMod.normalizeAuthor ? metadataMod.normalizeAuthor(ov.author || '') : String(ov.author || '');
          const authKey = authNorm.split(',')[0].toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
          const curated = metadataMod.CURATED_AUTHOR_SERIES_BOOKS?.[authKey];
          if (curated && normKey.length >= 4) {
            const strippedArt = normKey.replace(/^(?:the|a|an)\s+/, '');
            const cand = Object.keys(curated).filter((k) => k.startsWith(normKey) || (strippedArt.length >= 4 && k.startsWith(strippedArt)));
            if (cand.length === 1) return cand[0];
          }
          return stem;
        };

        // Also re-analyze any override-only (e.g. demo/offline-synced) book entries that are not in server files
        const overrideEntries = [];
        for (const [id, ov] of Object.entries(ovMap)) {
          if (!ov || ov.manual || library.getBook(id)) continue;
          const origDescBefore = String(ov.description || '');
          if (ov.description && junkDescRe.test(String(ov.description))) {
            ov.description = '';
            ov.descSource = null;
          }
          if (id === 'demo_scandal_in_bohemia' && /^When the hereditary King of Bohemia/i.test(String(ov.description || ''))) {
            ov.description =
              'Khi Quốc vương kế vị xứ Bohemia tìm cách thu hồi bức ảnh nhạy cảm từ nữ danh ca opera tài sắc Irene Adler, thám tử Sherlock Holmes cùng bác sĩ Watson bước vào cuộc đấu trí khó quên giữa lòng Luân Đôn thời Victoria. (Bản mẫu cổ điển thuộc phạm vi công cộng để bạn trải nghiệm ngay hiệu ứng lật gập trang 3D, bút S Pen, tùy chỉnh phông chữ & từ điển Anh–Việt trên PaperInk.)';
          } else if (ov.description && metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(ov.description)) {
            const tr = await trService.translateToVi(ov.description, { kind: 'book' });
            if (tr?.translated && tr.translated !== ov.description) {
              ov.description = tr.translated;
              translatedCount++;
            }
          } else if (ov.description && viProse?.polishVietnameseBookProse) {
            const polished = viProse.polishVietnameseBookProse(ov.description, { kind: 'book' });
            if (polished && polished !== ov.description) {
              ov.description = polished;
            }
          }
          const isStaleSchema = Number(ov.metaSchema || 0) < currentSchema;
          const hasStoredIdentity = Boolean(ov.title || ov.fileName);
          const titleHint = inferHintFromOverrideId(id, ov);
          const cleanS = metadataMod.cleanSeriesName ? metadataMod.cleanSeriesName(ov.series || '', ov.author || '') : ov.series || '';
          const rawOvGenres = Array.isArray(ov.genres) ? ov.genres.map(metadataMod.canonicalizeGenreName).filter(Boolean) : [];
          const effectiveSubjects = isStaleSchema
            ? rawOvGenres.filter((g) => g !== 'Classic & Literary Fiction' && g !== 'General Fiction')
            : rawOvGenres;
          const re = metadataMod.analyzeBookMetadata({
            title: titleHint,
            fileName: ov.fileName || '',
            author: ov.author || (id === 'demo_scandal_in_bohemia' ? 'Arthur Conan Doyle' : ''),
            description: ov.description || '',
            series: cleanS,
            seriesIndex: !cleanS || (isStaleSchema && hasStoredIdentity) ? null : ov.seriesIndex ?? null,
            subjects: effectiveSubjects,
            language: (ov.tags || []).includes('Tiếng Việt') ? 'vi' : '',
          });
          overrideEntries.push({
            id,
            _ovRef: ov,
            _keepDistinctWork: !hasStoredIdentity,
            title: (hasStoredIdentity && re.title ? re.title : ov.title) || titleHint || id,
            fileName: ov.fileName || '',
            author: re.author || ov.author || 'Unknown Author',
            series: re.series || '',
            seriesIndex: re.series ? (re.seriesIndex ?? null) : null,
            subSeries: re.subSeries || '',
            subSeriesIndex: re.subSeriesIndex ?? null,
            genres: Array.isArray(re.genres) && re.genres.length ? re.genres : ['Classic & Literary Fiction'],
            tags: Array.isArray(re.tags) ? re.tags : [],
            description: ov.description || '',
            _origTitle: ov.title || '',
            _origIdx: ov.seriesIndex ?? null,
            _origSub: ov.subSeries || '',
            _origSubIdx: ov.subSeriesIndex ?? null,
            _origAuthor: ov.author || '',
            _origSeries: ov.series || '',
            _origGenres: JSON.stringify(ov.genres || []),
            _origTags: JSON.stringify(ov.tags || []),
            _origDesc: origDescBefore,
          });
        }

        // Unify series & eliminate every collision across combined server + override-only entries
        if (overrideEntries.length > 0 && metadataMod.unifyLibraryCatalog) {
          const combined = [
            ...resReclass.books.map((b) => ({
              ...b,
              _isServer: true,
              _authoritativeIndex: b.seriesIndex != null,
            })),
            ...overrideEntries,
          ];
          metadataMod.unifyLibraryCatalog(combined);
          for (const entry of overrideEntries) {
            const ov = entry._ovRef;
            if (ov.title && entry.title && entry.title !== ov.title) ov.title = entry.title;
            ov.author = entry.author || ov.author;
            ov.series = entry.series || '';
            ov.seriesIndex = ov.series ? (entry.seriesIndex ?? null) : null;
            ov.subSeries = ov.series ? (entry.subSeries || '') : '';
            ov.subSeriesIndex = ov.subSeries ? (entry.subSeriesIndex ?? null) : null;
            ov.genres = entry.genres;
            ov.tags = entry.tags;
            ov.metaSchema = currentSchema;
            if (
              entry._origTitle !== String(ov.title || '') ||
              entry._origGenres !== JSON.stringify(ov.genres) ||
              entry._origTags !== JSON.stringify(ov.tags) ||
              entry._origDesc !== String(ov.description || '') ||
              entry._origAuthor !== String(ov.author || '') ||
              entry._origSeries !== String(ov.series || '') ||
              entry._origIdx !== (ov.seriesIndex ?? null) ||
              entry._origSub !== String(ov.subSeries || '') ||
              entry._origSubIdx !== (ov.subSeriesIndex ?? null)
            ) {
              ov.updatedAt = Date.now();
              updatedOverrides++;
            }
          }
        }
        // Helper: run async translation across a list with bounded concurrency
        const translateBatchPool = async (items, fn, concurrency = 8) => {
          let cursor = 0;
          const runWorker = async () => {
            while (cursor < items.length) {
              const item = items[cursor++];
              await fn(item);
            }
          };
          await Promise.all(
            Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, runWorker)
          );
        };

        // Translate & polish all server library descriptions in library-index.json so PC & mobile always receive refined Vietnamese
        const allServerRecords = Array.isArray(library.allRawBooks) && library.allRawBooks.length ? library.allRawBooks : library.books || [];
        const libBooksToTranslate = allServerRecords.filter(
          (b) => b && b.description && metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(b.description)
        );
        let libTranslatedCount = 0;
        let libPolishedCount = 0;
        if (libBooksToTranslate.length > 0) {
          await translateBatchPool(libBooksToTranslate, async (b) => {
            const tr = await trService.translateToVi(b.description, { kind: 'book' });
            if (tr?.translated && tr.translated !== b.description) {
              b.description = tr.translated;
              libTranslatedCount++;
              translatedCount++;
            }
          });
        }
        // Polish Vietnamese phrasing across every server book record
        if (viProse?.polishVietnameseBookProse) {
          for (const b of allServerRecords) {
            if (!b || !b.description) continue;
            const polished = viProse.polishVietnameseBookProse(b.description, { kind: 'book' });
            if (polished && polished !== b.description) {
              b.description = polished;
              libPolishedCount++;
            }
          }
        }
        // Sync updated descriptions into unique library.books view & persist library-index.json
        for (const ub of library.books || []) {
          if (!ub || !ub.description) continue;
          const matchRaw = library.booksById?.get(ub.id);
          if (matchRaw?.description && matchRaw.description !== ub.description) {
            ub.description = matchRaw.description;
            libPolishedCount++;
          } else if (metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(ub.description)) {
            const tr = await trService.translateToVi(ub.description, { kind: 'book' });
            if (tr?.translated && tr.translated !== ub.description) {
              ub.description = tr.translated;
              libTranslatedCount++;
            }
          } else if (viProse?.polishVietnameseBookProse) {
            const polished = viProse.polishVietnameseBookProse(ub.description, { kind: 'book' });
            if (polished && polished !== ub.description) {
              ub.description = polished;
              libPolishedCount++;
            }
          }
        }
        if ((libTranslatedCount > 0 || libPolishedCount > 0) && typeof library.saveIndex === 'function') {
          await library.saveIndex().catch(() => {});
        }

        // Also translate & polish cached Goodreads book & series descriptions in goodreads-cache.json
        if (goodreads?.cache) {
          let grCacheUpdated = 0;
          const grBookEntries = Object.values(goodreads.cache.books || {}).filter(
            (v) => v && v.description && metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(v.description)
          );
          await translateBatchPool(grBookEntries, async (v) => {
            const tr = await trService.translateToVi(v.description, { kind: 'book' });
            if (tr?.translated && tr.translated !== v.description) {
              v.descriptionOrig = v.descriptionOrig || v.description;
              v.description = tr.translated;
              grCacheUpdated++;
              translatedCount++;
            }
          });
          if (viProse?.polishVietnameseBookProse) {
            for (const v of Object.values(goodreads.cache.books || {})) {
              if (!v || !v.description) continue;
              const polished = viProse.polishVietnameseBookProse(v.description, { kind: 'book' });
              if (polished && polished !== v.description) {
                v.description = polished;
                grCacheUpdated++;
              }
            }
          }
          const grSeriesEntries = Object.values(goodreads.cache.series || {}).filter(
            (v) => v && v.description && metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(v.description)
          );
          await translateBatchPool(grSeriesEntries, async (v) => {
            const tr = await trService.translateToVi(v.description, { kind: 'series' });
            if (tr?.translated && tr.translated !== v.description) {
              v.descriptionOrig = v.descriptionOrig || v.description;
              v.description = tr.translated;
              grCacheUpdated++;
              translatedCount++;
            }
          });
          for (const [sk, v] of Object.entries(goodreads.cache.series || {})) {
            if (!v) continue;
            const curatedS = viProse?.getCuratedSeriesDescriptionVi ? viProse.getCuratedSeriesDescriptionVi(v.name || sk) : '';
            if (curatedS && v.description !== curatedS) {
              v.description = curatedS;
              v.source = v.seriesUrl ? 'goodreads+curated-vi' : 'curated-vi';
              grCacheUpdated++;
            } else if (v.description && viProse?.polishVietnameseBookProse) {
              const polished = viProse.polishVietnameseBookProse(v.description, { kind: 'series' });
              if (polished && polished !== v.description) {
                v.description = polished;
                grCacheUpdated++;
              }
            }
          }
          if (grCacheUpdated > 0 && typeof goodreads.saveCache === 'function') {
            await goodreads.saveCache().catch(() => {});
          }
        }

        // Upgrade, translate & polish all non-manual seriesMeta entries + ensure every active series has a clean literary overview
        if (!stateStore.state.seriesMeta) stateStore.state.seriesMeta = {};
        const sMeta = stateStore.state.seriesMeta;
        const activeSeriesByKey = new Map();
        const collectActiveSeries = (b) => {
          const sName = String(b?.series || '').trim();
          if (!sName) return;
          const sk = canonicalSeriesKey(sName);
          if (!sk) return;
          if (!activeSeriesByKey.has(sk)) {
            activeSeriesByKey.set(sk, { name: sName, books: [] });
          }
          activeSeriesByKey.get(sk).books.push(b);
        };
        for (const b of library.books || []) collectActiveSeries(b);
        for (const [id, ov] of Object.entries(ovMap)) {
          if (ov && !library.getBook(id)) collectActiveSeries(ov);
        }

        // Prune obsolete non-manual junk / duplicate alias seriesMeta keys that have no active books
        const obsoleteJunkKeys = new Set([
          'magic &',
          'correspondent a',
          'five gilded age stories inspired',
          'terry mccaleb 01',
          'dallas',
          'eve dallas',
          'ana and din',
          'after',
          'homefront sleuths cozy',
          'william warwick chronicle',
          "detective roger 'sami' kierce",
          "antique hunter's",
          'secret, book and scone',
          'harry bosch',
        ]);
        for (const sk of Object.keys(sMeta)) {
          if (sMeta[sk]?.manual) continue;
          if (obsoleteJunkKeys.has(sk) && !activeSeriesByKey.has(sk)) {
            delete sMeta[sk];
            updatedOverrides++;
          }
        }

        // Ensure every active series with a curated literary Vietnamese overview gets populated in seriesMeta
        for (const [sk, info] of activeSeriesByKey.entries()) {
          const existing = sMeta[sk];
          if (existing?.manual) continue;
          const curatedDesc = viProse?.getCuratedSeriesDescriptionVi
            ? viProse.getCuratedSeriesDescriptionVi(info.name)
            : '';
          if (curatedDesc) {
            const synth = metadataMod.synthesizeSeriesOverview
              ? metadataMod.synthesizeSeriesOverview(info.name, info.books)
              : null;
            const prevDesc = existing?.description || '';
            sMeta[sk] = {
              ...(existing || {}),
              name: info.name,
              author: synth?.author && !/^unknown/i.test(synth.author) ? synth.author : existing?.author || '',
              genres: synth?.genres?.length ? synth.genres : existing?.genres || ['General Fiction'],
              tags: synth?.tags?.length ? synth.tags : existing?.tags || ['Theo bộ'],
              description: curatedDesc,
              source: existing?.seriesUrl ? 'goodreads+curated-vi' : 'curated-vi',
              enrichedOnline: true,
              manual: false,
              updatedAt: Date.now(),
            };
            if (prevDesc !== curatedDesc) updatedOverrides++;
          }
        }

        for (const [sk, sm] of Object.entries(sMeta)) {
          if (!sm || sm.manual || !sm.description) continue;
          const curatedDesc = viProse?.getCuratedSeriesDescriptionVi
            ? viProse.getCuratedSeriesDescriptionVi(sm.name || sk)
            : '';
          if (curatedDesc && sm.description !== curatedDesc) {
            sm.description = curatedDesc;
            sm.updatedAt = Date.now();
            updatedOverrides++;
            continue;
          }
          if (metadataMod.getGenreLabelVi) {
            for (const gKey of Object.keys(metadataMod.GENRE_LABELS_VI || {})) {
              if (sm.description.includes(gKey)) {
                sm.description = sm.description.split(gKey).join(metadataMod.getGenreLabelVi(gKey));
                sm.updatedAt = Date.now();
                updatedOverrides++;
              }
            }
          }
          if (metadataMod.isMostlyVietnamese && !metadataMod.isMostlyVietnamese(sm.description)) {
            const tr = await trService.translateToVi(sm.description, { kind: 'series' });
            if (tr?.translated && tr.translated !== sm.description) {
              sm.description = tr.translated;
              sm.updatedAt = Date.now();
              updatedOverrides++;
              translatedCount++;
            }
          }
          if (viProse?.polishVietnameseBookProse) {
            const polished = viProse.polishVietnameseBookProse(sm.description, { kind: 'series' });
            if (polished && polished !== sm.description) {
              sm.description = polished;
              sm.updatedAt = Date.now();
              updatedOverrides++;
            }
          }
        }
        if (updatedOverrides > 0 || libTranslatedCount > 0 || libPolishedCount > 0) {
          stateStore.state.updatedAt = Date.now();
          await stateStore.flush().catch(() => {});
          cloudSync.syncPush().catch(() => {});
        }
        sendJson(res, 200, {
          ...resReclass,
          books: library.books,
          purgedCache,
          updatedOverrides,
          translatedCount,
          libPolishedCount,
          state: stateStore.getState(),
        });
        return;
      }

      // API: Upload EPUB / PDF / AZW3 / MOBI directly into PC Online library folder (with strict anti-duplicate check!)
      if (req.method === 'POST' && pathname === '/api/books/upload') {
        const rawHeaderName =
          req.headers['x-filename'] || req.headers['x-file-name'] || urlObj.searchParams.get('filename') || '';
        const buf = await readRawBody(req);
        if (!mobiAzw3Parser.isValidBookBuffer(buf, rawHeaderName)) {
          sendJson(res, 400, { error: 'Invalid book file (supported: EPUB, PDF, AZW3, MOBI)' });
          return;
        }
        const detectedFmt = mobiAzw3Parser.detectBookFormat(buf, rawHeaderName) || 'epub';
        const safeName = sanitizeBookFileName(rawHeaderName, `.${detectedFmt}`);
        const tmpExt = path.extname(safeName).toLowerCase() || `.${detectedFmt}`;

        const tmpPath = path.join(DATA_DIR, `.upload_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${tmpExt}`);
        await fsp.writeFile(tmpPath, buf);

        try {
          let dupInfo = { duplicate: false, matchedBook: null };
          try {
            dupInfo = await library.checkCandidateDuplicate(tmpPath, safeName);
          } catch (_) {}

          if (dupInfo.duplicate) {
            const lite = urlObj.searchParams.get('lite') === '1';
            const matchedRaw = dupInfo.matchedBook?.id ? library.getBook(dupInfo.matchedBook.id) : null;
            const matchedPublic = matchedRaw && typeof library.formatPublicBook === 'function'
              ? library.formatPublicBook(matchedRaw)
              : null;
            const payload = {
              ok: true,
              duplicate: true,
              fileName: dupInfo.matchedBook?.fileName || safeName,
              book: matchedPublic,
              count: library.books.length,
            };
            if (!lite) payload.books = library.getPublicList();
            sendJson(res, 200, payload);
            return;
          }

          await fsp.mkdir(BOOKS_DIR, { recursive: true }).catch(() => {});
          let targetName = safeName;
          let targetPath = path.join(BOOKS_DIR, targetName);
          const parsedName = path.parse(safeName);

          for (let suffix = 1; suffix <= 99; suffix++) {
            try {
              await fsp.stat(targetPath);
              targetName = `${parsedName.name}_${suffix}${parsedName.ext}`;
              targetPath = path.join(BOOKS_DIR, targetName);
            } catch (_) {
              break;
            }
          }

          await fsp.rename(tmpPath, targetPath).catch(async () => {
            await fsp.copyFile(tmpPath, targetPath);
            await fsp.unlink(tmpPath).catch(() => {});
          });

          const deferScan = urlObj.searchParams.get('deferScan') === '1';
          const lite = urlObj.searchParams.get('lite') === '1';
          let uploadedBook = null;
          if (deferScan && typeof library.addSingleFileFast === 'function') {
            uploadedBook = await library.addSingleFileFast(targetPath, targetName, { deferUnify: lite });
          } else {
            await library.scan();
            uploadedBook =
              library.getPublicList().find((b) => b.fileName === targetName) || null;
          }
          const respPayload = {
            ok: true,
            duplicate: false,
            fileName: targetName,
            book: uploadedBook,
            count: library.books.length,
          };
          if (!lite) respPayload.books = library.getPublicList();
          sendJson(res, 200, respPayload);
          return;
        } finally {
          await fsp.unlink(tmpPath).catch(() => {});
        }
      }

      // API: Finalize a fast multi-file upload batch (unify series, dedupe & flush library index ONCE)
      if (req.method === 'POST' && pathname === '/api/library/finalize-upload') {
        const books = typeof library.finalizeBatchIngest === 'function'
          ? await library.finalizeBatchIngest()
          : library.getPublicList();
        sendJson(res, 200, {
          ok: true,
          count: books.length,
          books,
        });
        return;
      }

      // API: Book cover
      const coverMatch = pathname.match(/^\/api\/books\/([a-zA-Z0-9_-]+)\/cover$/);
      if (req.method === 'GET' && coverMatch) {
        const cover = await library.getCover(coverMatch[1]);
        if (!cover) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, {
          'Content-Type': cover.mime,
          'Content-Length': cover.buffer.length,
          'Cache-Control': 'public, max-age=604800, immutable',
        });
        res.end(cover.buffer);
        return;
      }

      // API: Book EPUB binary
      const fileMatch = pathname.match(/^\/api\/books\/([a-zA-Z0-9_-]+)\/file$/);
      if (req.method === 'GET' && fileMatch) {
        const bookId = fileMatch[1];
        const book = library.getBook(bookId);
        const fullPath = library.getBookFullPath(bookId);
        if (!book || !fullPath) {
          sendJson(res, 404, { error: 'Book not found' });
          return;
        }
        const stat = await fsp.stat(fullPath);
        const etag = `"${book.id}-${stat.size}-${Math.floor(stat.mtimeMs)}"`;
        if (req.headers['if-none-match'] === etag) {
          res.writeHead(304);
          res.end();
          return;
        }
        res.writeHead(200, {
          'Content-Type': mobiAzw3Parser.getBookMimeType(book.fileName || book.format || 'epub'),
          'Content-Length': stat.size,
          ETag: etag,
          'Cache-Control': 'private, max-age=86400',
          'Content-Disposition': `inline; filename="${encodeURIComponent(book.fileName)}"`,
        });
        fs.createReadStream(fullPath).pipe(res);
        return;
      }

      // API: State get & bidirectional sync
      if (req.method === 'GET' && pathname === '/api/state') {
        sendJson(res, 200, stateStore.getState());
        return;
      }

      if (req.method === 'POST' && pathname === '/api/state/sync') {
        const body = await readJsonBody(req);
        const merged = stateStore.mergeState(body);
        cloudSync.syncPush().catch(() => {});
        sendJson(res, 200, merged);
        return;
      }

      // API: Trigger cloud sync pull/push
      if (req.method === 'POST' && pathname === '/api/cloud/sync') {
        await cloudSync.syncPull();
        await cloudSync.syncPush();
        sendJson(res, 200, { ok: true, info: cloudSync.getInfo() });
        return;
      }

      // API: Multi-language dictionary (Anh-Việt, Việt-Trung, Trung-Việt + Idiom/Phrasal Verb/Collocation)
      if (req.method === 'GET' && pathname === '/api/dict') {
        const q = urlObj.searchParams.get('q') || '';
        const mode = urlObj.searchParams.get('mode') || 'auto';
        const result = await dictService.lookup(q, mode);
        sendJson(res, 200, result);
        return;
      }

      // API: Disk-cached description translation to Vietnamese
      if (req.method === 'POST' && pathname === '/api/translate') {
        const body = await readJsonBody(req);
        const text = typeof body?.text === 'string' ? body.text : '';
        if (!text.trim()) {
          sendJson(res, 200, { ok: true, translated: '', cached: false, skipped: true });
          return;
        }
        const result = await serverTranslator.translateToVi(text, {
          force: Boolean(body?.force),
          kind: body?.kind === 'series' ? 'series' : 'book',
        });
        sendJson(res, 200, result);
        return;
      }

      // Vendor JSZip (local, works offline via SW)
      if (req.method === 'GET' && pathname === '/vendor/jszip.min.js') {
        const ok = await serveStaticFile(res, JSZIP_PATH, {
          'Cache-Control': 'public, max-age=2592000',
        });
        if (!ok) {
          res.writeHead(404);
          res.end('Not found');
        }
        return;
      }

      // Static files from public/
      if (req.method === 'GET') {
        let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const safePath = path.resolve(PUBLIC_DIR, rel);
        if (safePath.startsWith(PUBLIC_DIR)) {
          const headers = {};
          if (rel === 'sw.js') {
            headers['Cache-Control'] = 'no-cache';
            headers['Service-Worker-Allowed'] = '/';
          } else if (rel === 'manifest.webmanifest' || rel === 'index.html') {
            headers['Cache-Control'] = 'no-cache';
          } else {
            headers['Cache-Control'] = 'public, max-age=3600';
          }
          const ok = await serveStaticFile(res, safePath, headers);
          if (ok) return;
        }
        // SPA fallback
        await serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'), {
          'Cache-Control': 'no-cache',
        });
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    } catch (err) {
      console.error('[PaperInk] Request error:', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Internal server error' });
      }
    }
  });

  server.listen(PORT, HOST, () => {
    const ips = getLanIPs();
    console.log('');
    console.log('=======================================================');
    console.log('  PaperInk — E-Ink EPUB Reader & Library Server');
    console.log('=======================================================');
    console.log(`  Books folder : ${BOOKS_DIR}`);
    console.log(`  Books found  : ${library.books.length} EPUBs`);
    console.log(`  On this PC   : http://localhost:${PORT}`);
    if (ips.length > 0) {
      for (const ip of ips) {
        console.log(`  On S25 Ultra : http://${ip}:${PORT}`);
      }
    }
    console.log('=======================================================');
    console.log('');

    // Background Goodreads enrichment for any books or series missing descriptions
    const hasMissingBooks = library.books.some((b) => !b.description || b.description.trim().length < 140);
    const allSeriesKeys = new Set(
      library.books
        .map((b) => (b.series ? canonicalSeriesKey(b.series) : ''))
        .filter(Boolean)
    );
    const hasMissingSeries = Array.from(allSeriesKeys).some(
      (k) => !stateStore.state.seriesMeta?.[k]?.description
    );
    if (hasMissingBooks || hasMissingSeries) {
      console.log('[PaperInk] Background Goodreads enrichment starting for books & series...');
      goodreads
        .enrichLibraryAll(library, stateStore)
        .then((st) => {
          console.log(
            `[PaperInk] Goodreads enrichment complete: ${st.updatedBooks} books & ${st.updatedSeries} series updated.`
          );
          return cloudSync.syncPush();
        })
        .catch(() => {});
    }
  });
}

main().catch((err) => {
  console.error('[PaperInk] Fatal startup error:', err);
  process.exit(1);
});
