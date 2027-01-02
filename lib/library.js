const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const yauzl = require('yauzl');
const { XMLParser } = require('fast-xml-parser');
const metadataEnricher = require('../public/js/metadata-enricher');
const mobiAzw3Parser = require('../public/js/mobi-azw3-parser');

const INDEX_VERSION = 12;
const SUPPORTED_BOOK_EXT_RE = mobiAzw3Parser.SUPPORTED_BOOK_EXT_RE || /\.(epub|pdf|azw3|mobi)$/i;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
});

function hashId(str) {
  return crypto.createHash('sha1').update(str).digest('hex').slice(0, 14);
}

function decodeHtmlEntities(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanFilenameFallback(fileName) {
  let base = fileName.replace(SUPPORTED_BOOK_EXT_RE, '');
  base = decodeHtmlEntities(base);
  base = base.replace(/^_?OceanofPDF\.com_/i, '');
  base = base.replace(/\s*\(z-library\.sk.*?\)/gi, '');
  base = base.replace(/\s*--\s*Anna[’']?s Archive$/i, '');
  if (base.includes(' -- ')) {
    const parts = base.split(' -- ').map((s) => s.trim()).filter(Boolean);
    const title = parts[0] || base;
    const author = parts[1] && !/^\d{4}$/.test(parts[1]) ? parts[1] : 'Unknown Author';
    return { title: title.replace(/_/g, ' ').trim(), author: author.replace(/_/g, ' ').trim() };
  }
  if (base.includes('_-_')) {
    const [t, a] = base.split('_-_');
    return {
      title: (t || base).replace(/_/g, ' ').trim(),
      author: (a || 'Unknown Author').replace(/_/g, ' ').replace(/\(\d+\)$/, '').trim(),
    };
  }
  return {
    title: base.replace(/_/g, ' ').trim(),
    author: 'Unknown Author',
  };
}

function extractRawString(val) {
  if (val == null) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (Array.isArray(val)) {
    for (const item of val) {
      const t = extractRawString(item);
      if (t) return t;
    }
    return '';
  }
  if (typeof val === 'object') {
    if (typeof val['#text'] === 'string' || typeof val['#text'] === 'number') {
      return String(val['#text']);
    }
  }
  return '';
}

function extractText(val) {
  const raw = extractRawString(val);
  return raw ? decodeHtmlEntities(raw) : '';
}

function cleanRichDescription(rawVal, maxLen = 2800) {
  let s = extractRawString(rawVal);
  if (!s) return '';
  // Decode entities first in case HTML tags inside OPF dc:description are entity-escaped (&lt;p&gt;)
  s = s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

  // Preserve paragraph breaks cleanly before stripping markup
  s = s
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|blockquote|h[1-6])\s*>/gi, '\n\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ');

  // Normalize line-by-line whitespace
  const lines = s
    .split(/\r?\n/)
    .map((ln) => ln.replace(/[ \t\f\v]+/g, ' ').trim());
  s = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  if (s.length > maxLen) {
    const sub = s.slice(0, maxLen);
    const lastPeriod = Math.max(sub.lastIndexOf('. '), sub.lastIndexOf('! '), sub.lastIndexOf('? '), sub.lastIndexOf('.\n'));
    s = lastPeriod > maxLen * 0.65 ? sub.slice(0, lastPeriod + 1).trim() : sub.replace(/\s+\S*$/, '').trim() + '…';
  }
  return s;
}

function normalizeAuthorName(name) {
  let n = decodeHtmlEntities(String(name || '')).replace(/\s+/g, ' ').trim();
  if (!n) return '';
  // Normalize initials like "C.J. Sansom" -> "C. J. Sansom"
  n = n.replace(/\b([A-Z])\.([A-Z])\./g, '$1. $2.');
  return n;
}

function extractAuthors(creatorVal) {
  if (!creatorVal) return '';
  const items = Array.isArray(creatorVal) ? creatorVal : [creatorVal];
  const names = [];
  const seenLower = new Set();
  for (const item of items) {
    const t = normalizeAuthorName(extractText(item));
    if (t && !seenLower.has(t.toLowerCase())) {
      seenLower.add(t.toLowerCase());
      names.push(t);
    }
  }
  return names.join(', ');
}

function extractGenres(subjectVal, description, series) {
  const rawList = Array.isArray(subjectVal) ? subjectVal : subjectVal ? [subjectVal] : [];
  const genres = [];
  const seen = new Set();

  for (const item of rawList) {
    const txt = extractText(item);
    if (!txt) continue;
    // Skip pure BISAC / junk codes or overly long sentences
    if (txt.length > 48 || /^(FIC|NON|JUV)\d+/i.test(txt)) continue;
    // Split on " / " or ";" if Calibre exported hierarchical subjects
    const parts = txt.split(/\s*[;/]\s*/).map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      if (part.length < 3 || part.length > 44) continue;
      if (/^(fiction|general|ebooks?|calibre|novel|books?)$/i.test(part)) continue;
      const key = part.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        genres.push(part);
      }
      if (genres.length >= 4) break;
    }
    if (genres.length >= 4) break;
  }

  // Smart fallback genre inference if EPUB had no dc:subject
  if (genres.length === 0) {
    const hay = `${series || ''} ${description || ''}`.toLowerCase();
    if (/\b(detective|murder|killer|homicide|police|inspector|crime|fbi|forensic)\b/.test(hay)) {
      genres.push('Crime & Detective');
    } else if (/\b(spy|espionage|cia|mossad|intelligence|assassin|conspiracy)\b/.test(hay)) {
      genres.push('Espionage & Thriller');
    } else if (/\b(romance|love|heart|wedding|kiss)\b/.test(hay)) {
      genres.push('Romance');
    } else if (/\b(magic|dragon|witch|fantasy|kingdom|spell)\b/.test(hay)) {
      genres.push('Fantasy & Magical');
    } else if (/\b(mystery|secret|missing|disappear|suspect|clue)\b/.test(hay)) {
      genres.push('Mystery & Suspense');
    } else if (/\b(thriller|danger|chase|revenge|survival)\b/.test(hay)) {
      genres.push('Thriller');
    } else {
      genres.push('General Fiction');
    }
  }

  return genres;
}

function parseSeriesIndexFromText(str) {
  if (!str) return null;
  const m = str.match(/(?:#|book\s+|vol\.?\s+|series\s+)(\d+(?:\.\d+)?)/i);
  if (m) return parseFloat(m[1]);
  return null;
}

function openZip(filePath) {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true, autoClose: false }, (err, zipfile) => {
      if (err) return reject(err);
      resolve(zipfile);
    });
  });
}

function readEntryBuffer(zipfile, entry) {
  return new Promise((resolve, reject) => {
    zipfile.openReadStream(entry, (err, stream) => {
      if (err) return reject(err);
      const chunks = [];
      stream.on('data', (c) => chunks.push(c));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  });
}

function listZipEntries(zipfile) {
  return new Promise((resolve, reject) => {
    const entries = new Map();
    const entriesLower = new Map();
    zipfile.on('entry', (entry) => {
      const norm = entry.fileName.replace(/\\/g, '/').replace(/^\/+/, '');
      entries.set(norm, entry);
      entriesLower.set(norm.toLowerCase(), entry);
      zipfile.readEntry();
    });
    zipfile.on('end', () => resolve({ entries, entriesLower }));
    zipfile.on('error', reject);
    zipfile.readEntry();
  });
}

function findEntry(entries, entriesLower, targetPath) {
  if (!targetPath) return null;
  const cleaned = targetPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (entries.has(cleaned)) return entries.get(cleaned);
  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch (_) {}
  if (entries.has(decoded)) return entries.get(decoded);
  if (entriesLower.has(cleaned.toLowerCase())) return entriesLower.get(cleaned.toLowerCase());
  if (entriesLower.has(decoded.toLowerCase())) return entriesLower.get(decoded.toLowerCase());
  return null;
}

function resolvePosix(baseDir, href) {
  if (!href) return '';
  let cleanHref = href.split('#')[0].split('?')[0];
  try {
    cleanHref = decodeURIComponent(cleanHref);
  } catch (_) {}
  if (!baseDir || baseDir === '.') return path.posix.normalize(cleanHref).replace(/^\/+/, '');
  return path.posix.normalize(path.posix.join(baseDir, cleanHref)).replace(/^\/+/, '');
}

async function parseEpubMetadata(fullPath, fileName) {
  const fallback = cleanFilenameFallback(fileName);
  let zipfile;
  try {
    zipfile = await openZip(fullPath);
    const { entries, entriesLower } = await listZipEntries(zipfile);

    let opfPath = null;
    const containerEntry = findEntry(entries, entriesLower, 'META-INF/container.xml');
    if (containerEntry) {
      const containerXml = (await readEntryBuffer(zipfile, containerEntry)).toString('utf8');
      const parsed = xmlParser.parse(containerXml);
      const rootfiles = parsed?.container?.rootfiles?.rootfile;
      const rf = Array.isArray(rootfiles) ? rootfiles[0] : rootfiles;
      if (rf && rf['@_full-path']) {
        opfPath = rf['@_full-path'];
      }
    }

    if (!opfPath) {
      for (const key of entries.keys()) {
        if (/\.opf$/i.test(key)) {
          opfPath = key;
          break;
        }
      }
    }

    if (!opfPath) {
      return {
        title: fallback.title,
        author: fallback.author,
        language: 'en',
        description: '',
        series: '',
        seriesIndex: null,
        genres: ['General Fiction'],
        hasCover: false,
        coverEntry: null,
        coverMime: null,
      };
    }

    const opfEntry = findEntry(entries, entriesLower, opfPath);
    if (!opfEntry) {
      return {
        title: fallback.title,
        author: fallback.author,
        language: 'en',
        description: '',
        series: '',
        seriesIndex: null,
        genres: ['General Fiction'],
        hasCover: false,
        coverEntry: null,
        coverMime: null,
      };
    }

    const opfXml = (await readEntryBuffer(zipfile, opfEntry)).toString('utf8');
    const opf = xmlParser.parse(opfXml);
    const pkg = opf?.package || {};
    const meta = pkg.metadata || {};
    const manifestRaw = pkg.manifest?.item;
    const manifestItems = Array.isArray(manifestRaw) ? manifestRaw : manifestRaw ? [manifestRaw] : [];
    const opfDir = path.posix.dirname(opfEntry.fileName.replace(/\\/g, '/'));

    let title = extractText(meta.title) || '';
    let author = extractAuthors(meta.creator) || '';

    const language = (extractText(meta.language) || '').slice(0, 12).toLowerCase();
    let description = cleanRichDescription(meta.description, 2800);

    let series = '';
    let seriesIndex = null;
    let coverId = null;
    const metaList = Array.isArray(meta.meta) ? meta.meta : meta.meta ? [meta.meta] : [];
    for (const m of metaList) {
      if (!m || typeof m !== 'object') continue;
      const name = String(m['@_name'] || m['@_property'] || '').toLowerCase();
      const content = m['@_content'] || m['#text'] || '';
      if (name === 'cover' && content) {
        coverId = String(content);
      }
      if ((name === 'calibre:series' || name === 'belongs-to-collection') && content) {
        series = decodeHtmlEntities(String(content));
      }
      if ((name === 'calibre:series_index' || name === 'group-position') && content !== '') {
        const num = parseFloat(String(content));
        if (!Number.isNaN(num)) seriesIndex = num;
      }
    }

    const rawSubjects = Array.isArray(meta.subject) ? meta.subject : meta.subject ? [meta.subject] : [];
    const subjectStrings = rawSubjects.map((s) => extractText(s)).filter(Boolean);

    // Extract embedded Vietnamese intro/văn-án & "Thể loại:" from intro XHTML when OPF description is missing/short
    if ((!description || description.length < 60) && metadataEnricher.extractVietnameseIntroMetadata) {
      const introNameRe =
        /(?:intro|gioi[-_]?thieu|van[-_]?an|thong[-_]?tin|synopsis|blurb|about|mo[-_]?dau|loi[-_]?gioi[-_]?thieu|bia[-_]?sau|chapter[-_]?0\b|chap[-_]?0\b|chuong[-_]?0\b)/i;
      const isViBook = metadataEnricher.isVietnameseBookMeta
        ? metadataEnricher.isVietnameseBookMeta({ title, author, fileName, language })
        : false;
      let introEntry = null;
      let firstSmallEntry = null;
      for (const it of manifestItems) {
        const mt = String(it?.['@_media-type'] || '');
        const props = String(it?.['@_properties'] || '');
        const id = String(it?.['@_id'] || '');
        const href = String(it?.['@_href'] || '');
        if (!/html|xml/i.test(mt) || /ncx|nav/i.test(`${mt} ${props}`)) continue;
        if (/cover|toc|muc[-_]?luc/i.test(`${id} ${href}`)) continue;
        const resolved = resolvePosix(opfDir === '.' ? '' : opfDir, href);
        const matched = findEntry(entries, entriesLower, resolved);
        if (!matched || matched.uncompressedSize > 65000) continue;
        if (introNameRe.test(`${id} ${href}`)) {
          introEntry = matched;
          break;
        }
        if (isViBook && !firstSmallEntry && matched.uncompressedSize > 120 && matched.uncompressedSize <= 24000) {
          firstSmallEntry = matched;
        }
      }
      const targetEntry = introEntry || firstSmallEntry;
      if (targetEntry) {
        try {
          const introHtml = (await readEntryBuffer(zipfile, targetEntry)).toString('utf8');
          const extracted = metadataEnricher.extractVietnameseIntroMetadata(introHtml);
          if (extracted.description && extracted.description.length > description.length) {
            description = extracted.description;
          }
          if (extracted.author && (!author || /^unknown/i.test(author))) {
            author = extracted.author;
          }
          if (Array.isArray(extracted.rawGenres) && extracted.rawGenres.length) {
            subjectStrings.push(...extracted.rawGenres);
          } else if (Array.isArray(extracted.genres) && extracted.genres.length) {
            subjectStrings.push(...extracted.genres);
          }
        } catch (_) {}
      }
    }

    const enriched = metadataEnricher.analyzeBookMetadata({
      title,
      author,
      fileName,
      description,
      series,
      seriesIndex,
      subjects: subjectStrings,
      language,
      size: 0,
    });

    title = enriched.title || title;
    author = enriched.author || author;
    series = enriched.series || series;
    seriesIndex = enriched.seriesIndex != null ? enriched.seriesIndex : seriesIndex;
    const genres = enriched.genres;
    const tags = enriched.tags;

    // Locate cover image in manifest
    let coverItem = manifestItems.find(
      (it) =>
        typeof it?.['@_properties'] === 'string' &&
        it['@_properties'].split(/\s+/).includes('cover-image')
    );
    if (!coverItem && coverId) {
      coverItem = manifestItems.find((it) => String(it?.['@_id'] || '') === coverId);
      if (!coverItem) {
        coverItem = manifestItems.find((it) => String(it?.['@_href'] || '') === coverId);
      }
    }
    if (!coverItem || !String(coverItem['@_media-type'] || '').startsWith('image/')) {
      const candidate = manifestItems.find((it) => {
        const mt = String(it?.['@_media-type'] || '');
        const id = String(it?.['@_id'] || '');
        const href = String(it?.['@_href'] || '');
        return mt.startsWith('image/') && /cover/i.test(`${id} ${href}`);
      });
      if (candidate) coverItem = candidate;
    }

    let coverEntryPath = null;
    let coverMime = null;
    if (coverItem && coverItem['@_href']) {
      const resolved = resolvePosix(opfDir === '.' ? '' : opfDir, coverItem['@_href']);
      const matched = findEntry(entries, entriesLower, resolved);
      if (matched) {
        coverEntryPath = matched.fileName;
        coverMime = coverItem['@_media-type'] || guessImageMime(matched.fileName);
      }
    }

    return {
      title,
      author,
      language: enriched.language || language,
      description,
      series,
      seriesIndex,
      subSeries: enriched.subSeries || '',
      subSeriesIndex: enriched.subSeriesIndex ?? null,
      genres,
      tags,
      hasCover: Boolean(coverEntryPath),
      coverEntry: coverEntryPath,
      coverMime,
      format: 'epub',
    };
  } catch (err) {
    const fb = metadataEnricher.analyzeBookMetadata({ fileName });
    return {
      title: fb.title || fallback.title,
      author: fb.author || fallback.author,
      language: fb.language || 'en',
      description: '',
      series: fb.series || '',
      seriesIndex: fb.seriesIndex ?? null,
      subSeries: fb.subSeries || '',
      subSeriesIndex: fb.subSeriesIndex ?? null,
      genres: fb.genres || ['General Fiction'],
      tags: fb.tags || [],
      hasCover: false,
      coverEntry: null,
      coverMime: null,
      format: 'epub',
    };
  } finally {
    if (zipfile) {
      try {
        zipfile.close();
      } catch (_) {}
    }
  }
}

async function readPdfHeadAndTail(fullPath) {
  const stat = await fsp.stat(fullPath);
  if (stat.size <= 512 * 1024) {
    return fsp.readFile(fullPath);
  }
  const CHUNK = 131072;
  const fh = await fsp.open(fullPath, 'r');
  try {
    const head = Buffer.alloc(CHUNK);
    const tail = Buffer.alloc(CHUNK);
    await fh.read(head, 0, CHUNK, 0);
    await fh.read(tail, 0, CHUNK, Math.max(0, stat.size - CHUNK));
    return Buffer.concat([head, Buffer.from('\n'), tail]);
  } finally {
    await fh.close();
  }
}

async function parseBookMetadata(fullPath, fileName) {
  const extFmt = mobiAzw3Parser.getExtensionFormat(fileName);
  if (extFmt === 'mobi' || extFmt === 'azw3') {
    const fallback = cleanFilenameFallback(fileName);
    try {
      const buf = await fsp.readFile(fullPath);
      const parsed = mobiAzw3Parser.parseMobiAzw3Metadata(buf, fileName);
      const enriched = metadataEnricher.analyzeBookMetadata({
        title: parsed.title,
        author: parsed.author,
        fileName,
        description: parsed.description,
        series: '',
        seriesIndex: null,
        subjects: parsed.subjects,
        language: parsed.language,
        size: buf.length,
      });
      return {
        title: enriched.title || parsed.title || fallback.title,
        author: enriched.author || parsed.author || fallback.author,
        language: enriched.language || parsed.language || 'en',
        description: parsed.description || '',
        series: enriched.series || '',
        seriesIndex: enriched.seriesIndex ?? null,
        subSeries: enriched.subSeries || '',
        subSeriesIndex: enriched.subSeriesIndex ?? null,
        genres: enriched.genres || ['General Fiction'],
        tags: enriched.tags || [],
        hasCover: Boolean(parsed.hasCover),
        coverEntry: parsed.hasCover ? '__mobi_cover__' : null,
        coverMime: parsed.coverMime || null,
        format: parsed.format || extFmt,
      };
    } catch (_) {
      const fb = metadataEnricher.analyzeBookMetadata({ fileName });
      return {
        title: fb.title || fallback.title,
        author: fb.author || fallback.author,
        language: fb.language || 'en',
        description: '',
        series: fb.series || '',
        seriesIndex: fb.seriesIndex ?? null,
        subSeries: fb.subSeries || '',
        subSeriesIndex: fb.subSeriesIndex ?? null,
        genres: fb.genres || ['General Fiction'],
        tags: fb.tags || [],
        hasCover: false,
        coverEntry: null,
        coverMime: null,
        format: extFmt,
      };
    }
  }

  if (extFmt === 'pdf') {
    const fallback = cleanFilenameFallback(fileName);
    try {
      const buf = await readPdfHeadAndTail(fullPath);
      const parsed = mobiAzw3Parser.parsePdfBasicMetadata(buf, fileName);
      const enriched = metadataEnricher.analyzeBookMetadata({
        title: parsed.title,
        author: parsed.author,
        fileName,
        description: parsed.description,
        series: '',
        seriesIndex: null,
        subjects: parsed.subjects,
        language: parsed.language,
        size: buf.length,
      });
      return {
        title: enriched.title || parsed.title || fallback.title,
        author: enriched.author || parsed.author || fallback.author,
        language: enriched.language || parsed.language || 'en',
        description: parsed.description || '',
        series: enriched.series || '',
        seriesIndex: enriched.seriesIndex ?? null,
        subSeries: enriched.subSeries || '',
        subSeriesIndex: enriched.subSeriesIndex ?? null,
        genres: enriched.genres || ['General Fiction'],
        tags: enriched.tags || [],
        hasCover: false,
        coverEntry: null,
        coverMime: null,
        format: 'pdf',
      };
    } catch (_) {
      const fb = metadataEnricher.analyzeBookMetadata({ fileName });
      return {
        title: fb.title || fallback.title,
        author: fb.author || fallback.author,
        language: fb.language || 'en',
        description: '',
        series: fb.series || '',
        seriesIndex: fb.seriesIndex ?? null,
        subSeries: fb.subSeries || '',
        subSeriesIndex: fb.subSeriesIndex ?? null,
        genres: fb.genres || ['General Fiction'],
        tags: fb.tags || [],
        hasCover: false,
        coverEntry: null,
        coverMime: null,
        format: 'pdf',
      };
    }
  }

  return parseEpubMetadata(fullPath, fileName);
}

function guessImageMime(name) {
  const ext = path.extname(name || '').toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/jpeg';
}

function mimeToExt(mime) {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  if (mime === 'image/gif') return '.gif';
  if (mime === 'image/svg+xml') return '.svg';
  return '.jpg';
}

class LibraryManager {
  constructor(booksDir, dataDir) {
    this.booksDir = booksDir;
    this.dataDir = dataDir;
    this.indexFile = path.join(dataDir, 'library-index.json');
    this.updateConfigFile = path.join(dataDir, 'update-config.json');
    this.coversDir = path.join(dataDir, 'covers');
    this.allRawBooks = [];
    this.books = [];
    this.booksById = new Map();
    this.scanning = false;
    this._extFileCache = new Map();
    this._dedupIndex = null;
    this._saveIndexTimer = null;
  }

  invalidateDedupIndex() {
    this._dedupIndex = null;
  }

  getDedupIndex() {
    if (!this._dedupIndex) {
      this._dedupIndex = metadataEnricher.buildCatalogDedupIndex(
        this.allRawBooks.length ? this.allRawBooks : this.books
      );
    }
    return this._dedupIndex;
  }

  scheduleSaveIndex(delayMs = 450) {
    if (this._saveIndexTimer) clearTimeout(this._saveIndexTimer);
    this._saveIndexTimer = setTimeout(() => {
      this._saveIndexTimer = null;
      this.saveIndex().catch(() => {});
    }, delayMs);
  }

  async init() {
    await fsp.mkdir(this.dataDir, { recursive: true });
    await fsp.mkdir(this.coversDir, { recursive: true });
    await this.scan();
  }

  async computeFileSha1(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha1');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  async loadPreferredBookIds() {
    const ids = new Set();
    try {
      const raw = await fsp.readFile(path.join(this.dataDir, 'state.json'), 'utf8');
      const st = JSON.parse(raw);
      for (const bucket of [st?.progress, st?.bookmarks, st?.highlights, st?.inkNotes, st?.bookReviews]) {
        if (bucket && typeof bucket === 'object') {
          for (const k of Object.keys(bucket)) ids.add(k);
        }
      }
    } catch (_) {}
    return ids;
  }

  async loadUpdateConfig() {
    try {
      const raw = await fsp.readFile(this.updateConfigFile, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        includeCommonDirs: parsed.includeCommonDirs !== false,
        extraDirs: Array.isArray(parsed.extraDirs) ? parsed.extraDirs.filter(Boolean) : [],
      };
    } catch (_) {
      return { includeCommonDirs: true, extraDirs: [] };
    }
  }

  async saveUpdateConfig(cfg) {
    const clean = {
      includeCommonDirs: cfg?.includeCommonDirs !== false,
      extraDirs: Array.from(new Set((cfg?.extraDirs || []).map((d) => String(d || '').trim()).filter(Boolean))),
    };
    await fsp.writeFile(this.updateConfigFile, JSON.stringify(clean, null, 2), 'utf8');
    return clean;
  }

  async getCandidateScanDirs(extraAdHocDirs = []) {
    const cfg = await this.loadUpdateConfig();
    const candidates = [];
    if (cfg.includeCommonDirs) {
      const home = os.homedir();
      if (home) {
        candidates.push(path.join(home, 'Downloads'));
        candidates.push(path.join(home, 'Desktop'));
        candidates.push(path.join(home, 'Documents'));
      }
    }
    for (const d of [...cfg.extraDirs, ...extraAdHocDirs]) {
      if (d) candidates.push(path.resolve(String(d)));
    }

    const normBooksDir = path.resolve(this.booksDir).toLowerCase();
    const valid = [];
    const seen = new Set();
    for (const dir of candidates) {
      const resolved = path.resolve(dir);
      const lower = resolved.toLowerCase();
      if (lower === normBooksDir || seen.has(lower)) continue;
      seen.add(lower);
      try {
        const st = await fsp.stat(resolved);
        if (st.isDirectory()) valid.push(resolved);
      } catch (_) {}
    }
    return valid;
  }

  async walkExternalEpubs(rootDir, maxDepth = 2, currentDepth = 0) {
    const results = [];
    if (currentDepth > maxDepth) return results;

    const normBooksDir = path.resolve(this.booksDir).toLowerCase();
    const normCurrent = path.resolve(rootDir).toLowerCase();
    // Skip booksDir itself (already scanned directly in step 1!)
    if (normCurrent === normBooksDir || normCurrent.startsWith(normBooksDir + path.sep)) {
      return results;
    }

    const skipNames = new Set([
      'paperink-reader',
      'node_modules',
      '.git',
      '.gemini',
      'appdata',
      '$recycle.bin',
      'system volume information',
      'windows',
      'program files',
      'program files (x86)',
      'library',
    ]);

    let entries;
    try {
      entries = await fsp.readdir(rootDir, { withFileTypes: true });
    } catch (_) {
      return results;
    }

    for (const ent of entries) {
      const full = path.join(rootDir, ent.name);
      if (ent.isDirectory()) {
        const lower = ent.name.toLowerCase();
        if (skipNames.has(lower) || lower.startsWith('.') || lower.endsWith('.sdr')) continue;
        if (path.resolve(full).toLowerCase() === normBooksDir) continue;
        if (currentDepth < maxDepth) {
          const sub = await this.walkExternalEpubs(full, maxDepth, currentDepth + 1);
          results.push(...sub);
        }
      } else if (ent.isFile() && SUPPORTED_BOOK_EXT_RE.test(ent.name)) {
        results.push(full);
      }
    }
    return results;
  }

  async walkEpubs(dir, skipDirs) {
    const results = [];
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch (_) {
      return results;
    }
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        const lower = ent.name.toLowerCase();
        if (skipDirs.has(lower) || lower.endsWith('.sdr') || lower.startsWith('.')) {
          continue;
        }
        const sub = await this.walkEpubs(full, skipDirs);
        results.push(...sub);
      } else if (ent.isFile() && SUPPORTED_BOOK_EXT_RE.test(ent.name)) {
        results.push(full);
      }
    }
    return results;
  }

  async loadCachedIndex() {
    try {
      const raw = await fsp.readFile(this.indexFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.books)) {
        const map = new Map();
        const isCurrentVersion = parsed.indexVersion === INDEX_VERSION;
        for (const b of parsed.books) {
          if (b && b.relPath) {
            map.set(b.relPath, { ...b, _isCurrentVersion: isCurrentVersion });
          }
        }
        return map;
      }
    } catch (_) {}
    return new Map();
  }

  async scan() {
    if (this.scanning) return this.books;
    this.scanning = true;
    const t0 = Date.now();
    try {
      const cachedMap = await this.loadCachedIndex();
      const skipDirs = new Set(['paperink-reader', 'node_modules', '.git']);
      const files = await this.walkEpubs(this.booksDir, skipDirs);

      const results = new Array(files.length);
      let cursor = 0;
      const concurrency = 12;

      const worker = async () => {
        while (cursor < files.length) {
          const i = cursor++;
          const fullPath = files[i];
          const relPath = path.relative(this.booksDir, fullPath).replace(/\\/g, '/');
          let stat;
          try {
            stat = await fsp.stat(fullPath);
          } catch (_) {
            continue;
          }

          const cached = cachedMap.get(relPath);
          if (
            cached &&
            cached._isCurrentVersion &&
            cached.size === stat.size &&
            Math.abs(cached.mtimeMs - stat.mtimeMs) < 1000 &&
            cached.id &&
            Array.isArray(cached.genres) &&
            Array.isArray(cached.tags)
          ) {
            const { _isCurrentVersion, ...cleanCached } = cached;
            results[i] = cleanCached;
            continue;
          }

          const meta = await parseBookMetadata(fullPath, path.basename(fullPath));
          // Preserve previously fetched Goodreads description/rating/series across index upgrades!
          const bestDesc =
            cached?.description && cached.description.length > (meta.description || '').length
              ? cached.description
              : meta.description;
          const finalMeta = metadataEnricher.analyzeBookMetadata({
            ...meta,
            description: bestDesc,
            series: meta.series || cached?.series || '',
            seriesIndex: meta.seriesIndex != null ? meta.seriesIndex : cached?.seriesIndex ?? null,
            fileName: path.basename(fullPath),
            subjects: meta.genres,
            size: stat.size,
          });
          const sha1 = cached?.sha1 || (await this.computeFileSha1(fullPath).catch(() => ''));
          const id = hashId(relPath);
          results[i] = {
            id,
            relPath,
            fileName: path.basename(fullPath),
            format: meta.format || mobiAzw3Parser.getExtensionFormat(path.basename(fullPath)) || 'epub',
            size: stat.size,
            mtimeMs: stat.mtimeMs,
            sha1,
            title: finalMeta.title,
            author: finalMeta.author,
            language: finalMeta.language,
            description: bestDesc,
            series: finalMeta.series,
            seriesIndex: finalMeta.seriesIndex,
            subSeries: finalMeta.subSeries || '',
            subSeriesIndex: finalMeta.subSeriesIndex ?? null,
            genres: finalMeta.genres,
            tags: finalMeta.tags,
            goodreadsRating: cached?.goodreadsRating || undefined,
            goodreadsUrl: cached?.goodreadsUrl || undefined,
            descSource: cached?.descSource || undefined,
            hasCover: meta.hasCover,
            coverEntry: meta.coverEntry,
            coverMime: meta.coverMime,
          };
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, Math.max(1, files.length)) }, worker)
      );

      const rawBooks = results.filter(Boolean);
      // Lazily backfill sha1 for cached entries that didn't have sha1 yet
      let shaBackfilled = false;
      for (const b of rawBooks) {
        if (!b.sha1) {
          const full = path.join(this.booksDir, b.relPath);
          b.sha1 = await this.computeFileSha1(full).catch(() => '');
          if (b.sha1) shaBackfilled = true;
        }
      }

      if (typeof metadataEnricher.unifyLibraryCatalog === 'function') {
        metadataEnricher.unifyLibraryCatalog(rawBooks);
      }

      const preferredIds = await this.loadPreferredBookIds();
      const dedupRes =
        typeof metadataEnricher.deduplicateBooksCatalog === 'function'
          ? metadataEnricher.deduplicateBooksCatalog(rawBooks, preferredIds)
          : { books: rawBooks, removedCount: 0 };

      const uniqueBooks = dedupRes.books;
      if (typeof metadataEnricher.assignSeriesVolumeNumbers === 'function') {
        metadataEnricher.assignSeriesVolumeNumbers(uniqueBooks);
      }
      if (typeof metadataEnricher.assignSubSeriesMetadata === 'function') {
        metadataEnricher.assignSubSeriesMetadata(uniqueBooks);
      }
      uniqueBooks.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));

      this.allRawBooks = rawBooks;
      this.books = uniqueBooks;
      // Map all raw IDs first so legacy bookmarks/progress on duplicate copies still resolve cleanly, then overwrite with winners
      this.booksById = new Map(rawBooks.map((b) => [b.id, b]));
      for (const b of uniqueBooks) {
        this.booksById.set(b.id, b);
      }
      this.invalidateDedupIndex();

      await this.saveIndex();

      console.log(
        `[PaperInk] Indexed ${uniqueBooks.length} unique books (${rawBooks.length} files, ${dedupRes.removedCount} duplicates hidden, v${INDEX_VERSION}) in ${Date.now() - t0}ms`
      );
      return uniqueBooks;
    } finally {
      this.scanning = false;
    }
  }

  async saveIndex() {
    const listToSave = this.allRawBooks && this.allRawBooks.length ? this.allRawBooks : this.books;
    const tmp = `${this.indexFile}.tmp`;
    await fsp.writeFile(
      tmp,
      JSON.stringify(
        { indexVersion: INDEX_VERSION, updatedAt: Date.now(), count: listToSave.length, books: listToSave },
        null,
        2
      ),
      'utf8'
    );
    await fsp.rename(tmp, this.indexFile);
  }

  async inspectCandidateFile(fullPath, explicitFileName = '') {
    const stat = await fsp.stat(fullPath);
    const fName = explicitFileName || path.basename(fullPath);
    const cachedExt = this._extFileCache.get(fullPath);
    if (cachedExt && cachedExt.size === stat.size && Math.abs(cachedExt.mtimeMs - stat.mtimeMs) < 1000) {
      return cachedExt.candidate;
    }
    const sha1 = await this.computeFileSha1(fullPath).catch(() => '');
    const meta = await parseBookMetadata(fullPath, fName);
    const analyzed = metadataEnricher.analyzeBookMetadata({
      ...meta,
      fileName: fName,
      subjects: meta.genres,
      size: stat.size,
    });
    const candidate = {
      fullPath,
      fileName: fName,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      sha1,
      title: analyzed.title,
      author: analyzed.author,
      series: analyzed.series,
      seriesIndex: analyzed.seriesIndex,
      subSeries: analyzed.subSeries || '',
      subSeriesIndex: analyzed.subSeriesIndex ?? null,
      genres: analyzed.genres,
      tags: analyzed.tags,
      description: meta.description || '',
    };
    this._extFileCache.set(fullPath, { size: stat.size, mtimeMs: stat.mtimeMs, candidate });
    return candidate;
  }

  async checkCandidateDuplicate(fullPath, explicitFileName = '') {
    const cand = await this.inspectCandidateFile(fullPath, explicitFileName);
    const idx = this.getDedupIndex();
    const check = metadataEnricher.isBookDuplicateOfCatalog(cand, idx);
    return { ...check, candidate: cand };
  }

  async addSingleFileFast(fullPath, explicitFileName = '', { deferUnify = false } = {}) {
    const fName = explicitFileName || path.basename(fullPath);
    const relPath = path.relative(this.booksDir, fullPath).replace(/\\/g, '/');
    const stat = await fsp.stat(fullPath);
    const meta = await parseBookMetadata(fullPath, fName);
    const sha1 = await this.computeFileSha1(fullPath).catch(() => '');
    const id = hashId(relPath);

    // Phase 1 fast record (minimal raw metadata; full classification runs immediately in Phase 2)
    const fastAnalyzed = metadataEnricher.analyzeBookMetadata({
      ...meta,
      fileName: fName,
      subjects: meta.genres,
      size: stat.size,
    });

    const record = {
      id,
      relPath,
      fileName: fName,
      format: meta.format || mobiAzw3Parser.getExtensionFormat(fName) || 'epub',
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      sha1,
      title: fastAnalyzed.title || meta.title || fName.replace(SUPPORTED_BOOK_EXT_RE, ''),
      author: fastAnalyzed.author || meta.author || 'Unknown Author',
      language: fastAnalyzed.language || meta.language || 'en',
      description: meta.description || '',
      series: fastAnalyzed.series || meta.series || '',
      seriesIndex: fastAnalyzed.seriesIndex ?? meta.seriesIndex ?? null,
      subSeries: fastAnalyzed.subSeries || meta.subSeries || '',
      subSeriesIndex: fastAnalyzed.subSeriesIndex ?? meta.subSeriesIndex ?? null,
      genres: Array.isArray(fastAnalyzed.genres) && fastAnalyzed.genres.length ? fastAnalyzed.genres : ['General Fiction'],
      tags: Array.isArray(fastAnalyzed.tags) ? fastAnalyzed.tags : [],
      hasCover: meta.hasCover,
      coverEntry: meta.coverEntry,
      coverMime: meta.coverMime,
    };

    if (deferUnify) {
      // O(1) incremental ingest during multi-file upload burst; client calls /api/library/finalize-upload once after batch!
      if (!Array.isArray(this.allRawBooks)) this.allRawBooks = [...this.books];
      const existingRawIdx = this.allRawBooks.findIndex((b) => b.id === id);
      if (existingRawIdx >= 0) this.allRawBooks[existingRawIdx] = record;
      else this.allRawBooks.push(record);

      const existingBookIdx = this.books.findIndex((b) => b.id === id);
      if (existingBookIdx >= 0) this.books[existingBookIdx] = record;
      else this.books.push(record);
      this.booksById.set(id, record);

      const dedupIdx = this.getDedupIndex();
      if (typeof metadataEnricher.getBookDedupKeys === 'function') {
        for (const k of metadataEnricher.getBookDedupKeys(record)) {
          dedupIdx.set(k, record);
        }
      }
      this.scheduleSaveIndex(450);
      return this.formatPublicBook(record);
    }

    const rawBooks = Array.isArray(this.allRawBooks) ? [...this.allRawBooks] : [...this.books];
    const existingIdx = rawBooks.findIndex((b) => b.id === id);
    if (existingIdx >= 0) rawBooks[existingIdx] = record;
    else rawBooks.push(record);

    if (typeof metadataEnricher.unifyLibraryCatalog === 'function') {
      metadataEnricher.unifyLibraryCatalog(rawBooks);
    }

    const preferredIds = await this.loadPreferredBookIds().catch(() => new Set());
    const dedupRes =
      typeof metadataEnricher.deduplicateBooksCatalog === 'function'
        ? metadataEnricher.deduplicateBooksCatalog(rawBooks, preferredIds)
        : { books: rawBooks, removedCount: 0 };

    const uniqueBooks = dedupRes.books;
    if (typeof metadataEnricher.assignSeriesVolumeNumbers === 'function') {
      metadataEnricher.assignSeriesVolumeNumbers(uniqueBooks);
    }
    if (typeof metadataEnricher.assignSubSeriesMetadata === 'function') {
      metadataEnricher.assignSubSeriesMetadata(uniqueBooks);
    }
    uniqueBooks.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));

    this.allRawBooks = rawBooks;
    this.books = uniqueBooks;
    this.booksById = new Map(rawBooks.map((b) => [b.id, b]));
    for (const b of uniqueBooks) this.booksById.set(b.id, b);
    this.invalidateDedupIndex();

    this.scheduleSaveIndex(300);
    const found = this.booksById.get(id);
    return found ? this.formatPublicBook(found) : null;
  }

  async finalizeBatchIngest() {
    if (this._saveIndexTimer) {
      clearTimeout(this._saveIndexTimer);
      this._saveIndexTimer = null;
    }
    const rawBooks = Array.isArray(this.allRawBooks) && this.allRawBooks.length ? this.allRawBooks : [...this.books];
    if (typeof metadataEnricher.unifyLibraryCatalog === 'function') {
      metadataEnricher.unifyLibraryCatalog(rawBooks);
    }
    const preferredIds = await this.loadPreferredBookIds().catch(() => new Set());
    const dedupRes =
      typeof metadataEnricher.deduplicateBooksCatalog === 'function'
        ? metadataEnricher.deduplicateBooksCatalog(rawBooks, preferredIds)
        : { books: rawBooks, removedCount: 0 };

    const uniqueBooks = dedupRes.books;
    if (typeof metadataEnricher.assignSeriesVolumeNumbers === 'function') {
      metadataEnricher.assignSeriesVolumeNumbers(uniqueBooks);
    }
    if (typeof metadataEnricher.assignSubSeriesMetadata === 'function') {
      metadataEnricher.assignSubSeriesMetadata(uniqueBooks);
    }
    uniqueBooks.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));

    this.allRawBooks = rawBooks;
    this.books = uniqueBooks;
    this.booksById = new Map(rawBooks.map((b) => [b.id, b]));
    for (const b of uniqueBooks) this.booksById.set(b.id, b);
    this.invalidateDedupIndex();

    await this.saveIndex();
    return this.getPublicList();
  }

  async autoUpdateFromMachine({ extraDirs = [], onProgress = null } = {}) {
    const emit = (payload) => {
      if (typeof onProgress === 'function') {
        try {
          onProgress(payload);
        } catch (_) {}
      }
    };

    // 1. Capture snapshot BEFORE update
    const prevUniqueIds = new Set(this.books.map((b) => b.id));
    const prevDedupIdx = metadataEnricher.buildCatalogDedupIndex(
      this.allRawBooks.length ? this.allRawBooks : this.books
    );
    const prevSeriesKeys = new Set(
      this.books.map((b) => (b.series || '').trim().toLowerCase()).filter(Boolean)
    );

    emit({
      stage: 'scan',
      current: 0,
      total: 0,
      added: 0,
      skipped: 0,
      fileName: 'Đang kiểm tra thư mục sách hiện tại…',
    });

    // 2. First rescan primary booksDir in case user placed new .epub files directly inside booksDir
    await this.scan();

    const liveDedupIdx = metadataEnricher.buildCatalogDedupIndex(
      this.allRawBooks.length ? this.allRawBooks : this.books
    );

    // 3. Walk external folders on this machine (Downloads, Desktop, Documents + custom folders)
    const scanDirs = await this.getCandidateScanDirs(extraDirs);
    const scannedFolderLabels = [path.basename(this.booksDir), ...scanDirs.map((d) => path.basename(d) || d)];

    const allExtFiles = [];
    for (const dir of scanDirs) {
      const extFiles = await this.walkExternalEpubs(dir, 2);
      allExtFiles.push(...extFiles);
    }

    const totalFiles = allExtFiles.length;
    let skippedDuplicates = 0;
    const copiedTargetNames = [];

    emit({
      stage: 'copy',
      current: 0,
      total: totalFiles,
      added: 0,
      skipped: 0,
      fileName: totalFiles ? `Tìm thấy ${totalFiles} tệp sách cần kiểm tra…` : 'Không có tệp sách mới ngoài thư mục chính',
    });

    let inspectedCount = 0;
    let extCursor = 0;
    const inspectWorker = async () => {
      while (extCursor < allExtFiles.length) {
        const extPath = allExtFiles[extCursor++];
        const baseLabel = path.basename(extPath);
        let cand;
        try {
          cand = await this.inspectCandidateFile(extPath);
        } catch (_) {
          inspectedCount++;
          emit({
            stage: 'copy',
            current: inspectedCount,
            total: totalFiles,
            added: copiedTargetNames.length,
            skipped: skippedDuplicates,
            fileName: baseLabel,
          });
          continue;
        }
        if (!cand || cand.size < 64) {
          inspectedCount++;
          emit({
            stage: 'copy',
            current: inspectedCount,
            total: totalFiles,
            added: copiedTargetNames.length,
            skipped: skippedDuplicates,
            fileName: baseLabel,
          });
          continue;
        }

        const dupCheck = metadataEnricher.isBookDuplicateOfCatalog(cand, liveDedupIdx);
        if (dupCheck.duplicate) {
          skippedDuplicates++;
          inspectedCount++;
          emit({
            stage: 'copy',
            current: inspectedCount,
            total: totalFiles,
            added: copiedTargetNames.length,
            skipped: skippedDuplicates,
            fileName: baseLabel,
          });
          continue;
        }

        // Immediately reserve dedup keys before async copyFile so concurrent workers skip duplicate files in Downloads!
        for (const k of metadataEnricher.getBookDedupKeys(cand)) {
          liveDedupIdx.set(k, cand);
        }

        // Genuinely NEW book/series installment -> copy cleanly into booksDir!
        const origBase = path.basename(extPath).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
        const parsed = path.parse(origBase);
        let targetName = origBase;
        let targetPath = path.join(this.booksDir, targetName);
        for (let suffix = 1; suffix <= 99; suffix++) {
          try {
            await fsp.stat(targetPath);
            targetName = `${parsed.name}_${suffix}${parsed.ext || '.epub'}`;
            targetPath = path.join(this.booksDir, targetName);
          } catch (_) {
            break;
          }
        }

        try {
          await fsp.copyFile(extPath, targetPath);
          copiedTargetNames.push(targetName);
          for (const k of metadataEnricher.getBookDedupKeys({ ...cand, fileName: targetName })) {
            liveDedupIdx.set(k, cand);
          }
        } catch (err) {
          console.warn('[PaperInk AutoUpdate] Failed to copy:', extPath, err.message);
        }

        inspectedCount++;
        emit({
          stage: 'copy',
          current: inspectedCount,
          total: totalFiles,
          added: copiedTargetNames.length,
          skipped: skippedDuplicates,
          fileName: baseLabel,
        });
      }
    };

    const workerCount = Math.min(4, Math.max(1, allExtFiles.length));
    await Promise.all(Array.from({ length: workerCount }, inspectWorker));

    // 4. Rescan if any new files were copied into booksDir
    if (copiedTargetNames.length > 0) {
      emit({
        stage: 'index',
        current: totalFiles,
        total: totalFiles,
        added: copiedTargetNames.length,
        skipped: skippedDuplicates,
        fileName: 'Đang thêm sách vào kệ & đánh số tập bộ truyện…',
      });
      await this.scan();
    }

    // 5. Identify genuinely newly added books & newly added / updated series!
    const publicBooks = this.getPublicList();
    const addedBooks = publicBooks.filter((b) => {
      if (prevUniqueIds.has(b.id)) return false;
      const checkOld = metadataEnricher.isBookDuplicateOfCatalog(b, prevDedupIdx);
      return !checkOld.duplicate;
    });

    const newSeriesSet = new Set();
    const updatedSeriesSet = new Set();
    for (const b of addedBooks) {
      if (!b.series) continue;
      const sKey = b.series.trim().toLowerCase();
      if (!prevSeriesKeys.has(sKey)) newSeriesSet.add(b.series);
      else updatedSeriesSet.add(b.series);
    }

    const result = {
      ok: true,
      addedCount: addedBooks.length,
      addedBooks,
      newSeriesCount: newSeriesSet.size,
      newSeriesNames: Array.from(newSeriesSet),
      updatedSeriesCount: updatedSeriesSet.size,
      updatedSeriesNames: Array.from(updatedSeriesSet),
      skippedDuplicates,
      scannedFolders: scannedFolderLabels,
      count: this.books.length,
      books: publicBooks,
    };

    emit({
      stage: 'done',
      current: totalFiles,
      total: totalFiles,
      added: addedBooks.length,
      skipped: skippedDuplicates,
      fileName: '',
    });

    return result;
  }

  updateBookMetadata(id, patch = {}) {
    const b = this.booksById.get(id);
    if (!b || !patch || typeof patch !== 'object') return false;
    let changed = false;
    if (typeof patch.description === 'string' && patch.description.trim() && patch.description.trim() !== b.description) {
      b.description = patch.description.trim();
      changed = true;
    }
    if (typeof patch.series === 'string' && patch.series.trim() && !b.series) {
      const cleanedS = metadataEnricher?.cleanSeriesName
        ? metadataEnricher.cleanSeriesName(patch.series.trim(), b.author)
        : patch.series.trim();
      if (cleanedS) {
        b.series = cleanedS;
        changed = true;
      }
    }
    if (patch.seriesIndex != null && b.seriesIndex == null) {
      b.seriesIndex = patch.seriesIndex;
      changed = true;
    }
    if (typeof patch.subSeries === 'string' && patch.subSeries.trim() && !b.subSeries) {
      b.subSeries = patch.subSeries.trim();
      changed = true;
    }
    if (patch.subSeriesIndex != null && b.subSeriesIndex == null) {
      b.subSeriesIndex = patch.subSeriesIndex;
      changed = true;
    }
    if (Array.isArray(patch.genres) && patch.genres.length) {
      const onlyGeneric = !Array.isArray(b.genres) || !b.genres.length || (b.genres.length === 1 && b.genres[0] === 'General Fiction');
      if (onlyGeneric) {
        const canon = metadataEnricher?.canonicalizeGenreName
          ? patch.genres.map(metadataEnricher.canonicalizeGenreName).filter((g, i, arr) => g && arr.indexOf(g) === i)
          : patch.genres;
        if (canon.length) {
          b.genres = canon.slice(0, 3);
          changed = true;
        }
      }
    }
    if (patch.goodreadsRating && b.goodreadsRating !== patch.goodreadsRating) {
      b.goodreadsRating = patch.goodreadsRating;
      changed = true;
    }
    if (patch.goodreadsUrl && b.goodreadsUrl !== patch.goodreadsUrl) {
      b.goodreadsUrl = patch.goodreadsUrl;
      changed = true;
    }
    if (patch.descSource && b.descSource !== patch.descSource) {
      b.descSource = patch.descSource;
      changed = true;
    }
    return changed;
  }

  async reclassifyAllBooks() {
    const rawBooks = Array.isArray(this.allRawBooks) && this.allRawBooks.length ? this.allRawBooks : this.books;
    let updatedCount = 0;

    for (const b of rawBooks) {
      if (!b) continue;
      const prevTitle = b.title || '';
      const prevGenres = JSON.stringify(b.genres || []);
      const prevSeries = b.series || '';
      const prevIdx = b.seriesIndex ?? null;
      const prevSubSeries = b.subSeries || '';

      // Re-run classification cleanly from title, author, filename, description (dropping stale guessed genres/junk series)
      const cleanedExistingSeries = metadataEnricher.cleanSeriesName
        ? metadataEnricher.cleanSeriesName(b.series || '', b.author)
        : b.series || '';
      const analyzed = metadataEnricher.analyzeBookMetadata({
        title: b.title,
        author: b.author,
        fileName: b.fileName || '',
        description: b.description || '',
        series: cleanedExistingSeries,
        seriesIndex: cleanedExistingSeries ? b.seriesIndex ?? null : null,
        subSeries: cleanedExistingSeries ? b.subSeries || '' : '',
        subSeriesIndex: cleanedExistingSeries ? b.subSeriesIndex ?? null : null,
        subjects: [],
        language: b.language || '',
        size: b.size || 0,
      });

      if (analyzed.title && analyzed.title !== 'Untitled') b.title = analyzed.title;
      b.author = analyzed.author || b.author || 'Unknown Author';
      b.series = analyzed.series || '';
      b.seriesIndex = b.series ? (analyzed.seriesIndex ?? null) : null;
      b.subSeries = b.series ? (analyzed.subSeries || '') : '';
      b.subSeriesIndex = b.subSeries ? (analyzed.subSeriesIndex ?? null) : null;
      b.genres = Array.isArray(analyzed.genres) && analyzed.genres.length ? analyzed.genres : ['Classic & Literary Fiction'];
      b.tags = Array.isArray(analyzed.tags) ? analyzed.tags : [];
      if (analyzed.language) b.language = analyzed.language;

      if (
        prevTitle !== b.title ||
        prevGenres !== JSON.stringify(b.genres) ||
        prevSeries !== b.series ||
        prevIdx !== b.seriesIndex ||
        prevSubSeries !== b.subSeries
      ) {
        updatedCount++;
      }
    }

    if (typeof metadataEnricher.unifyLibraryCatalog === 'function') {
      metadataEnricher.unifyLibraryCatalog(rawBooks);
    }

    const preferredIds = await this.loadPreferredBookIds().catch(() => new Set());
    const dedupRes =
      typeof metadataEnricher.deduplicateBooksCatalog === 'function'
        ? metadataEnricher.deduplicateBooksCatalog(rawBooks, preferredIds)
        : { books: rawBooks, removedCount: 0 };

    const uniqueBooks = dedupRes.books;
    if (typeof metadataEnricher.assignSeriesVolumeNumbers === 'function') {
      metadataEnricher.assignSeriesVolumeNumbers(uniqueBooks);
    }
    if (typeof metadataEnricher.assignSubSeriesMetadata === 'function') {
      metadataEnricher.assignSubSeriesMetadata(uniqueBooks);
    }
    uniqueBooks.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));

    this.allRawBooks = rawBooks;
    this.books = uniqueBooks;
    this.booksById = new Map(rawBooks.map((b) => [b.id, b]));
    for (const b of uniqueBooks) this.booksById.set(b.id, b);
    this.invalidateDedupIndex();

    await this.saveIndex();

    const seriesSet = new Set();
    let numberedCount = 0;
    for (const b of uniqueBooks) {
      if (b.series) {
        seriesSet.add(b.series.toLowerCase());
        if (b.seriesIndex != null) numberedCount++;
      }
    }

    return {
      ok: true,
      count: uniqueBooks.length,
      updatedCount,
      seriesCount: seriesSet.size,
      numberedCount,
      books: this.getPublicList(),
    };
  }

  formatPublicBook(b) {
    return {
      id: b.id,
      title: b.title,
      author: b.author,
      series: b.series || '',
      seriesIndex: b.seriesIndex ?? null,
      subSeries: b.subSeries || '',
      subSeriesIndex: b.subSeriesIndex ?? null,
      genres: Array.isArray(b.genres) && b.genres.length ? b.genres : ['General Fiction'],
      tags: Array.isArray(b.tags) ? b.tags : [],
      language: b.language,
      description: b.description || '',
      goodreadsRating: b.goodreadsRating || null,
      goodreadsUrl: b.goodreadsUrl || null,
      descSource: b.descSource || null,
      fileName: b.fileName,
      format: b.format || mobiAzw3Parser.getExtensionFormat(b.fileName) || 'epub',
      size: b.size,
      mtimeMs: b.mtimeMs,
      hasCover: b.hasCover,
      coverUrl: b.hasCover ? `/api/books/${b.id}/cover` : null,
    };
  }

  getPublicList() {
    return this.books.map((b) => this.formatPublicBook(b));
  }

  getBook(id) {
    return this.booksById.get(id) || null;
  }

  getBookFullPath(id) {
    const b = this.booksById.get(id);
    if (!b) return null;
    const full = path.resolve(this.booksDir, b.relPath);
    if (!full.startsWith(path.resolve(this.booksDir))) return null;
    return full;
  }

  async getCover(id) {
    const b = this.booksById.get(id);
    if (!b || !b.hasCover || !b.coverEntry) return null;

    const ext = mimeToExt(b.coverMime);
    const cacheFile = path.join(this.coversDir, `${b.id}${ext}`);
    try {
      const buf = await fsp.readFile(cacheFile);
      return { buffer: buf, mime: b.coverMime || 'image/jpeg' };
    } catch (_) {}

    const fullPath = this.getBookFullPath(id);
    if (!fullPath) return null;

    if (b.coverEntry === '__mobi_cover__' || b.format === 'mobi' || b.format === 'azw3') {
      try {
        const rawBuf = await fsp.readFile(fullPath);
        const parsed = mobiAzw3Parser.parseMobiAzw3Metadata(rawBuf, b.fileName);
        if (!parsed.coverBytes) return null;
        const buf = Buffer.from(parsed.coverBytes);
        const mime = parsed.coverMime || b.coverMime || 'image/jpeg';
        await fsp.writeFile(cacheFile, buf).catch(() => {});
        return { buffer: buf, mime };
      } catch (_) {
        return null;
      }
    }

    let zipfile;
    try {
      zipfile = await openZip(fullPath);
      const { entries, entriesLower } = await listZipEntries(zipfile);
      const entry = findEntry(entries, entriesLower, b.coverEntry);
      if (!entry) return null;
      const buf = await readEntryBuffer(zipfile, entry);
      await fsp.writeFile(cacheFile, buf).catch(() => {});
      return { buffer: buf, mime: b.coverMime || guessImageMime(b.coverEntry) };
    } catch (_) {
      return null;
    } finally {
      if (zipfile) {
        try {
          zipfile.close();
        } catch (_) {}
      }
    }
  }
}

module.exports = { LibraryManager };
