import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parser = require('../public/js/mobi-azw3-parser.js');
const meta = require('../public/js/metadata-enricher.js');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

/**
 * Simple valid PalmDOC LZ77 compressor for generating real compressed MOBI/AZW3 binary test fixtures.
 */
function compressPalmDoc(input: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < input.length) {
    // Space + printable ASCII [0x40..0x7F] -> single byte (ch ^ 0x80)
    if (
      input[i] === 0x20 &&
      i + 1 < input.length &&
      input[i + 1] >= 0x40 &&
      input[i + 1] <= 0x7f
    ) {
      out.push(input[i + 1] ^ 0x80);
      i += 2;
      continue;
    }
    // Check simple back-reference (length 3..10, distance 1..2047)
    let bestLen = 0;
    let bestDist = 0;
    const maxDist = Math.min(2047, i);
    const maxLen = Math.min(10, input.length - i);
    if (maxLen >= 3) {
      for (let d = 1; d <= maxDist; d++) {
        let l = 0;
        while (l < maxLen && input[i - d + l] === input[i + l]) l++;
        if (l >= 3 && l > bestLen) {
          bestLen = l;
          bestDist = d;
          if (bestLen === maxLen) break;
        }
      }
    }
    if (bestLen >= 3) {
      const code = 0x8000 | (bestDist << 3) | (bestLen - 3);
      out.push((code >>> 8) & 0xff, code & 0xff);
      i += bestLen;
      continue;
    }
    const b = input[i];
    if (b === 0 || (b >= 0x09 && b <= 0x7f)) {
      out.push(b);
      i++;
    } else {
      // Literal run of 1..8 raw bytes
      const run: number[] = [];
      while (run.length < 8 && i < input.length && !(input[i] >= 0x09 && input[i] <= 0x7f)) {
        run.push(input[i++]);
      }
      out.push(run.length, ...run);
    }
  }
  return new Uint8Array(out);
}

function buildExthRecord(type: number, payload: Uint8Array): Buffer {
  const b = Buffer.alloc(8 + payload.length);
  b.writeUInt32BE(type, 0);
  b.writeUInt32BE(8 + payload.length, 4);
  Buffer.from(payload).copy(b, 8);
  return b;
}

function u32Buf(val: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(val >>> 0, 0);
  return b;
}

function makeFakeJpeg(): Buffer {
  const body = Buffer.alloc(240, 0xaa);
  body[0] = 0xff;
  body[1] = 0xd8;
  body[2] = 0xff;
  body[3] = 0xe0;
  body[body.length - 2] = 0xff;
  body[body.length - 1] = 0xd9;
  return body;
}

function buildSyntheticMobiBuffer(opts: {
  title: string;
  author?: string;
  description?: string;
  subjects?: string[];
  language?: string;
  html: string;
  compression?: 1 | 2;
  mobiVersion?: 6 | 8;
  encryptionType?: 0 | 2;
  includeCover?: boolean;
  includeTrailingOverlap?: boolean;
}): Uint8Array {
  const compression = opts.compression ?? 2;
  const mobiVersion = opts.mobiVersion ?? 6;
  const encryptionType = opts.encryptionType ?? 0;
  const htmlBytes = Buffer.from(opts.html, 'utf8');

  // Split text into 1 or 2 records (~180 bytes each so multi-record + overlap gets tested)
  const rawChunks: Buffer[] = [];
  const splitSize = opts.includeTrailingOverlap ? Math.max(40, Math.floor(htmlBytes.length / 2)) : 4096;
  for (let off = 0; off < htmlBytes.length; off += splitSize) {
    rawChunks.push(htmlBytes.subarray(off, Math.min(htmlBytes.length, off + splitSize)));
  }

  const textRecords: Buffer[] = rawChunks.map((chunk) => {
    const encoded = compression === 2 ? Buffer.from(compressPalmDoc(chunk)) : chunk;
    if (opts.includeTrailingOverlap) {
      // Append 2 fake multibyte overlap bytes + trailer byte (0x02 -> strip (2 & 3) + 1 = 3 bytes total!)
      return Buffer.concat([encoded, Buffer.from([0xc3, 0xa1, 0x02])]);
    }
    return encoded;
  });

  const extraFlags = opts.includeTrailingOverlap ? 1 : 0;
  const firstImageIndex = 1 + textRecords.length;
  const coverBuf = opts.includeCover ? makeFakeJpeg() : null;

  // Build EXTH entries
  const exthEntries: Buffer[] = [];
  if (opts.author) exthEntries.push(buildExthRecord(100, Buffer.from(opts.author, 'utf8')));
  if (opts.description) exthEntries.push(buildExthRecord(103, Buffer.from(opts.description, 'utf8')));
  for (const subj of opts.subjects || []) {
    exthEntries.push(buildExthRecord(105, Buffer.from(subj, 'utf8')));
  }
  if (coverBuf) exthEntries.push(buildExthRecord(201, u32Buf(0)));
  exthEntries.push(buildExthRecord(503, Buffer.from(opts.title, 'utf8')));
  if (opts.language) exthEntries.push(buildExthRecord(524, Buffer.from(opts.language, 'utf8')));

  const exthBody = Buffer.concat(exthEntries);
  const exthLenRaw = 12 + exthBody.length;
  const exthPad = (4 - (exthLenRaw % 4)) % 4;
  const exthHeader = Buffer.alloc(exthLenRaw + exthPad);
  exthHeader.write('EXTH', 0, 'ascii');
  exthHeader.writeUInt32BE(exthLenRaw + exthPad, 4);
  exthHeader.writeUInt32BE(exthEntries.length, 8);
  exthBody.copy(exthHeader, 12);

  // Build Record 0: PalmDOC (16 bytes) + MOBI header (232 bytes) + EXTH + FullName
  const mobiHeaderLen = 232;
  const fullNameBuf = Buffer.from(opts.title, 'utf8');
  const fullNameOffset = 16 + mobiHeaderLen + exthHeader.length;
  const rec0 = Buffer.alloc(fullNameOffset + fullNameBuf.length + 4);

  // PalmDOC header
  rec0.writeUInt16BE(compression, 0);
  rec0.writeUInt32BE(htmlBytes.length, 4);
  rec0.writeUInt16BE(textRecords.length, 8);
  rec0.writeUInt16BE(4096, 10);
  rec0.writeUInt16BE(encryptionType, 12);

  // MOBI header
  rec0.write('MOBI', 16, 'ascii');
  rec0.writeUInt32BE(mobiHeaderLen, 20);
  rec0.writeUInt32BE(2, 24); // Mobipocket book
  rec0.writeUInt32BE(65001, 28); // UTF-8
  rec0.writeUInt32BE(mobiVersion, 36);
  rec0.writeUInt32BE(fullNameOffset, 84);
  rec0.writeUInt32BE(fullNameBuf.length, 88);
  rec0.writeUInt32BE(9, 92); // en locale
  rec0.writeUInt32BE(coverBuf ? firstImageIndex : 0xffffffff, 108);
  rec0.writeUInt32BE(0x40, 128); // EXTH present
  rec0.writeUInt32BE(0xffffffff, 192); // no FDST
  rec0.writeUInt16BE(extraFlags, 242);

  exthHeader.copy(rec0, 16 + mobiHeaderLen);
  fullNameBuf.copy(rec0, fullNameOffset);

  const records: Buffer[] = [rec0, ...textRecords];
  if (coverBuf) records.push(coverBuf);

  // Build PalmDB header (78 bytes) + record info list (8 * N) + 2 gap bytes
  const headerSize = 78 + records.length * 8 + 2;
  const totalSize = headerSize + records.reduce((acc, r) => acc + r.length, 0);
  const file = Buffer.alloc(totalSize);

  file.write(opts.title.slice(0, 31).replace(/[^\x20-\x7e]/g, '_'), 0, 'ascii');
  file.write('BOOKMOBI', 60, 'ascii');
  file.writeUInt16BE(records.length, 76);

  let curOffset = headerSize;
  for (let i = 0; i < records.length; i++) {
    file.writeUInt32BE(curOffset, 78 + i * 8);
    file.writeUInt32BE(i * 2, 78 + i * 8 + 4);
    records[i].copy(file, curOffset);
    curOffset += records[i].length;
  }

  return new Uint8Array(file);
}

function encodePdfUtf16Hex(str: string): string {
  const bytes: number[] = [0xfe, 0xff];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    bytes.push((code >>> 8) & 0xff, code & 0xff);
  }
  return '<' + bytes.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase() + '>';
}

function buildSyntheticPdfBuffer(opts: {
  title: string;
  author: string;
  subject?: string;
  keywords?: string;
  pageCount?: number;
}): Uint8Array {
  const pages = opts.pageCount ?? 12;
  const titleHex = encodePdfUtf16Hex(opts.title);
  const pdfText = [
    '%PDF-1.7',
    '1 0 obj',
    `<< /Type /Pages /Count ${pages} /Kids [2 0 R] >>`,
    'endobj',
    '2 0 obj',
    '<< /Type /Page /Parent 1 0 R /MediaBox [0 0 612 792] >>',
    'endobj',
    '3 0 obj',
    `<< /Title ${titleHex} /Author (${opts.author}) /Subject (${opts.subject || ''}) /Keywords (${opts.keywords || ''}) >>`,
    'endobj',
    'trailer',
    '<< /Info 3 0 R >>',
    '%%EOF',
  ].join('\n');
  return new Uint8Array(Buffer.from(pdfText, 'latin1'));
}

test('detectBookFormat and isValidBookBuffer recognize EPUB, PDF, AZW3, and MOBI accurately', () => {
  const zipBytes = new Uint8Array(64);
  zipBytes.set([0x50, 0x4b, 0x03, 0x04], 0);
  assert.equal(parser.detectBookFormat(zipBytes, 'sample.epub'), 'epub');
  assert.equal(parser.isValidBookBuffer(zipBytes, 'sample.epub'), true);

  const pdfBytes = buildSyntheticPdfBuffer({ title: 'Demo PDF', author: 'Jane Doe' });
  assert.equal(parser.detectBookFormat(pdfBytes, 'demo.pdf'), 'pdf');
  assert.equal(parser.detectBookFormat(pdfBytes, 'renamed_without_ext'), 'pdf');
  assert.equal(parser.isValidBookBuffer(pdfBytes, 'demo.pdf'), true);

  const mobiBytes = buildSyntheticMobiBuffer({
    title: 'The Quiet Witness',
    author: 'Agatha Christie',
    html: '<html><body><h1>Chapter 1</h1><p>A mystery unfolds.</p></body></html>',
    mobiVersion: 6,
  });
  assert.equal(parser.detectBookFormat(mobiBytes, 'witness.mobi'), 'mobi');
  assert.equal(parser.detectBookFormat(mobiBytes, 'noext'), 'mobi');
  assert.equal(parser.isValidBookBuffer(mobiBytes, 'witness.mobi'), true);

  const azw3Bytes = buildSyntheticMobiBuffer({
    title: 'Kindle KF8 Novel',
    author: 'Freida McFadden',
    html: '<html><body><h1>Chapter 1</h1><p>Domestic suspense story.</p></body></html>',
    mobiVersion: 8,
  });
  assert.equal(parser.detectBookFormat(azw3Bytes, 'novel.azw3'), 'azw3');
  assert.equal(parser.detectBookFormat(azw3Bytes, 'noext'), 'azw3');
  assert.equal(parser.isValidBookBuffer(azw3Bytes, 'novel.azw3'), true);

  // Reject random garbage
  const garbage = new Uint8Array(64).fill(0x21);
  assert.equal(parser.isValidBookBuffer(garbage, 'notes.txt'), false);
  assert.equal(parser.isSupportedBookFile('book.epub'), true);
  assert.equal(parser.isSupportedBookFile('book.pdf'), true);
  assert.equal(parser.isSupportedBookFile('book.azw3'), true);
  assert.equal(parser.isSupportedBookFile('book.mobi'), true);
  assert.equal(parser.isSupportedBookFile('book.docx'), false);
});

test('MOBI PalmDOC LZ77 decompression, EXTH metadata, cover extraction, and chapter splitting work end-to-end', async () => {
  const html = [
    '<html><body>',
    '<h1>Chapter 1: The Locked Room</h1>',
    '<p>Inspector Poirot examined the brass latch carefully. Inspector Poirot noted every clue in the locked room.</p>',
    '<mbp:pagebreak/>',
    '<h1>Chapter 2: Midnight Alibi</h1>',
    '<p>Everyone in the manor claimed to be asleep when the grandfather clock struck twelve.</p>',
    '</body></html>',
  ].join('');

  const mobiBuf = buildSyntheticMobiBuffer({
    title: 'Murder at Oak Manor',
    author: 'Agatha Christie',
    description: '<p>A classic <b>whodunit</b> set in a snowbound country estate.</p>',
    subjects: ['Whodunit', 'Cozy Mystery'],
    language: 'en',
    html,
    compression: 2,
    mobiVersion: 6,
    includeCover: true,
  });

  const parsed = parser.parseMobiAzw3Metadata(mobiBuf, 'Murder_at_Oak_Manor.mobi');
  assert.equal(parsed.format, 'mobi');
  assert.equal(parsed.drmProtected, false);
  assert.equal(parsed.title, 'Murder at Oak Manor');
  assert.equal(parsed.author, 'Agatha Christie');
  assert.match(parsed.description, /classic whodunit/i);
  assert.deepEqual(parsed.subjects, ['Whodunit', 'Cozy Mystery']);
  assert.equal(parsed.hasCover, true);
  assert.equal(parsed.coverMime, 'image/jpeg');
  assert.ok(parsed.coverBytes && parsed.coverBytes[0] === 0xff && parsed.coverBytes[1] === 0xd8);

  const book = new parser.MobiAzw3Book(mobiBuf);
  await book.parse('Murder_at_Oak_Manor.mobi', mobiBuf.length);
  assert.equal(book.format, 'mobi');
  assert.equal(book.spine.length, 2);
  assert.equal(book.toc.length, 2);
  assert.equal(book.spine[0].title, 'Chapter 1: The Locked Room');
  assert.equal(book.spine[1].title, 'Chapter 2: Midnight Alibi');

  const ch0 = await book.loadChapter(0);
  const ch1 = await book.loadChapter(1);
  assert.ok(ch0 && ch0.html.includes('Inspector Poirot examined the brass latch'));
  assert.ok(ch1 && ch1.html.includes('grandfather clock struck twelve'));
  assert.ok(book.getBookPercent(1, 0.5) > 50);
  assert.ok(book.getEstimatedMinutesLeft(0, 0) >= 1);
  book.destroy();
});

test('AZW3 (KF8 v8) strips extraFlags trailing overlap bytes and preserves Vietnamese UTF-8 cleanly', async () => {
  const vnHtml =
    '<html><body><h1>Chương 1: Án mạng trên chuyến tàu tốc hành</h1>' +
    '<p>Thám tử bước qua toa tàu phủ đầy tuyết trắng giữa đêm đông giá lạnh và lặng lẽ ghi chép từng chi tiết đáng ngờ.</p>' +
    '<mbp:pagebreak/>' +
    '<h2>Chương 2: Lời khai bí ẩn</h2>' +
    '<p>Mười hai hành khách đều có bằng chứng ngoại phạm hoàn hảo đến khó tin.</p></body></html>';

  const azw3Buf = buildSyntheticMobiBuffer({
    title: 'Án Mạng Trên Chuyến Tàu Tốc Hành',
    author: 'Agatha Christie',
    language: 'vi',
    html: vnHtml,
    compression: 2,
    mobiVersion: 8,
    includeTrailingOverlap: true,
    includeCover: true,
  });

  const book = new parser.MobiAzw3Book(azw3Buf);
  await book.parse('An_Mang_Chuyen_Tau.azw3', azw3Buf.length);
  assert.equal(book.format, 'azw3');
  assert.equal(book.meta.title, 'Án Mạng Trên Chuyến Tàu Tốc Hành');
  assert.equal(book.spine.length, 2);

  const ch0 = await book.loadChapter(0);
  const ch1 = await book.loadChapter(1);
  assert.ok(ch0 && ch0.html.includes('Án mạng trên chuyến tàu tốc hành'));
  assert.ok(ch1 && ch1.html.includes('Mười hai hành khách'));
  book.destroy();
});

test('DRM-protected MOBI/AZW3 surfaces clear Vietnamese DRM error when opening full book', async () => {
  const drmBuf = buildSyntheticMobiBuffer({
    title: 'Encrypted Kindle Book',
    author: 'Some Author',
    html: '<html><body><p>Encrypted bytes</p></body></html>',
    encryptionType: 2,
    mobiVersion: 8,
  });

  const metaRes = parser.parseMobiAzw3Metadata(drmBuf, 'locked.azw3');
  assert.equal(metaRes.drmProtected, true);
  assert.equal(metaRes.title, 'Encrypted Kindle Book');

  const book = new parser.MobiAzw3Book(drmBuf);
  await assert.rejects(
    () => book.parse('locked.azw3', drmBuf.length),
    (err: any) => Boolean(err && err.isDrmError && /DRM/i.test(err.message))
  );
});

test('parsePdfBasicMetadata extracts UTF-16BE Vietnamese title, author, subject, keywords, and page count', () => {
  const pdfBuf = buildSyntheticPdfBuffer({
    title: 'Bí Mật Căn Phòng Kín',
    author: 'Higashino Keigo',
    subject: 'A locked-room detective mystery.',
    keywords: 'Whodunit, Detective, Japanese Mystery',
    pageCount: 248,
  });

  const md = parser.parsePdfBasicMetadata(pdfBuf, 'Bi_Mat_Can_Phong_Kin.pdf');
  assert.equal(md.format, 'pdf');
  assert.equal(md.title, 'Bí Mật Căn Phòng Kín');
  assert.equal(md.author, 'Higashino Keigo');
  assert.equal(md.description, 'A locked-room detective mystery.');
  assert.deepEqual(md.subjects, ['Whodunit', 'Detective', 'Japanese Mystery']);
  assert.equal(md.pageCount, 248);
});

test('metadata-enricher strips .pdf, .azw3, .mobi extensions cleanly and deduplicates across formats', () => {
  const pdfMeta = meta.analyzeBookMetadata({
    fileName: '_OceanofPDF.com_The_Housemaid_-_Freida_McFadden.pdf',
  });
  const azw3Meta = meta.analyzeBookMetadata({
    fileName: 'The Housemaid - Freida McFadden.azw3',
  });
  const mobiMeta = meta.analyzeBookMetadata({
    fileName: 'The_Housemaid_-_Freida_McFadden.mobi',
  });

  assert.equal(pdfMeta.title, 'The Housemaid');
  assert.equal(azw3Meta.title, 'The Housemaid');
  assert.equal(mobiMeta.title, 'The Housemaid');
  assert.ok(!/\.(pdf|azw3|mobi)$/i.test(pdfMeta.title));
  assert.equal(meta.normalizeEpubStem('The Housemaid.pdf'), meta.normalizeEpubStem('The Housemaid.azw3'));
  assert.equal(meta.normalizeEpubStem('The Housemaid.mobi'), meta.normalizeEpubStem('The Housemaid.epub'));

  const catalog = [{ id: 'b1', title: 'The Housemaid', author: 'Freida McFadden', fileName: 'The Housemaid.epub' }];
  const dedupIdx = meta.buildCatalogDedupIndex(catalog);
  assert.equal(
    meta.isBookDuplicateOfCatalog(
      { title: 'The Housemaid', author: 'Freida McFadden', fileName: 'The Housemaid.pdf' },
      dedupIdx
    ).duplicate,
    true
  );
  assert.equal(
    meta.isBookDuplicateOfCatalog(
      { title: 'The Housemaid', author: 'Freida McFadden', fileName: 'The Housemaid.azw3' },
      dedupIdx
    ).duplicate,
    true
  );
});

test('App shell, PDF.js vendor bundle, reader, PC server, and SW v59 are wired for EPUB/PDF/AZW3/MOBI', () => {
  assert.ok(fs.statSync(path.join(ROOT, 'public/vendor/pdf.min.js')).size > 100000);
  assert.ok(fs.statSync(path.join(ROOT, 'public/vendor/pdf.worker.min.js')).size > 500000);

  const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(indexHtml, /id="import-epub-input"[^>]*accept="[^"]*\.epub,\.pdf,\.azw3,\.mobi/);
  assert.ok(indexHtml.indexOf('./vendor/pdf.min.js') < indexHtml.indexOf('./js/pdf-engine.js'));
  assert.ok(indexHtml.indexOf('./js/mobi-azw3-parser.js') < indexHtml.indexOf('./js/epub-engine.js'));
  assert.ok(indexHtml.indexOf('./js/pdf-engine.js') < indexHtml.indexOf('./js/epub-engine.js'));

  const swJs = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  const swVerMatch = swJs.match(/paperink-shell-v(\d+)/);
  assert.ok(swVerMatch && Number(swVerMatch[1]) >= 59, 'Expected Service Worker cache >= paperink-shell-v59');
  assert.match(swJs, /\.\/vendor\/pdf\.min\.js/);
  assert.match(swJs, /\.\/vendor\/pdf\.worker\.min\.js/);
  assert.match(swJs, /\.\/js\/mobi-azw3-parser\.js/);
  assert.match(swJs, /\.\/js\/pdf-engine\.js/);

  const readerJs = fs.readFileSync(path.join(ROOT, 'public/js/reader.js'), 'utf8');
  assert.match(readerJs, /loadFromBlob\(epubBlob,\s*bookMeta\.fileName/);
  assert.match(readerJs, /this\.epub\.isPdf/);

  const libJs = fs.readFileSync(path.join(ROOT, 'lib/library.js'), 'utf8');
  const idxVerMatch = libJs.match(/INDEX_VERSION\s*=\s*(\d+)/);
  assert.ok(idxVerMatch && Number(idxVerMatch[1]) >= 11, 'Expected INDEX_VERSION >= 11');
  assert.match(libJs, /parseBookMetadata/);

  const serverJs = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(serverJs, /isValidBookBuffer/);
  assert.match(serverJs, /getBookMimeType/);
});
