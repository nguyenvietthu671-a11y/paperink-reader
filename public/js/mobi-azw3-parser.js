(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.PaperInkMobiAzw3 = api;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SUPPORTED_BOOK_EXT_RE = /\.(epub|pdf|azw3|mobi)$/i;

  const FORMAT_MIME_MAP = {
    epub: 'application/epub+zip',
    pdf: 'application/pdf',
    azw3: 'application/vnd.amazon.ebook',
    mobi: 'application/x-mobipocket-ebook',
  };

  const MOBI_LANG_MAP = {
    4: 'zh',
    7: 'de',
    9: 'en',
    10: 'es',
    12: 'fr',
    16: 'it',
    17: 'ja',
    18: 'ko',
    19: 'nl',
    21: 'pl',
    22: 'pt',
    25: 'ru',
    42: 'vi',
  };

  function getExtensionFormat(fileName = '') {
    const m = String(fileName || '').trim().match(SUPPORTED_BOOK_EXT_RE);
    return m ? m[1].toLowerCase() : '';
  }

  function isSupportedBookFile(fileName = '') {
    return SUPPORTED_BOOK_EXT_RE.test(String(fileName || '').trim());
  }

  function stripBookExtension(fileName = '') {
    return String(fileName || '').replace(SUPPORTED_BOOK_EXT_RE, '');
  }

  function getBookMimeType(fileNameOrFormat = '') {
    const raw = String(fileNameOrFormat || '').trim().toLowerCase();
    if (FORMAT_MIME_MAP[raw]) return FORMAT_MIME_MAP[raw];
    const ext = getExtensionFormat(raw);
    return FORMAT_MIME_MAP[ext] || 'application/octet-stream';
  }

  function getBookFormatLabel(fileNameOrFormat = '') {
    const raw = String(fileNameOrFormat || '').trim().toLowerCase();
    const fmt = FORMAT_MIME_MAP[raw] ? raw : getExtensionFormat(raw);
    return fmt ? fmt.toUpperCase() : 'EPUB';
  }

  function readAscii(bytes, start, len) {
    let out = '';
    const end = Math.min(bytes.length, start + len);
    for (let i = start; i < end; i++) {
      const c = bytes[i];
      if (c === 0) break;
      out += String.fromCharCode(c);
    }
    return out;
  }

  function readU16BE(bytes, off) {
    if (off + 2 > bytes.length) return 0;
    return ((bytes[off] << 8) | bytes[off + 1]) >>> 0;
  }

  function readU32BE(bytes, off) {
    if (off + 4 > bytes.length) return 0;
    return (
      ((bytes[off] << 24) |
        (bytes[off + 1] << 16) |
        (bytes[off + 2] << 8) |
        bytes[off + 3]) >>>
      0
    );
  }

  function hasPdfSignature(bytes) {
    if (!bytes || bytes.length < 5) return false;
    const limit = Math.min(bytes.length - 5, 1024);
    for (let i = 0; i <= limit; i++) {
      if (
        bytes[i] === 0x25 && // %
        bytes[i + 1] === 0x50 && // P
        bytes[i + 2] === 0x44 && // D
        bytes[i + 3] === 0x46 && // F
        bytes[i + 4] === 0x2d // -
      ) {
        return true;
      }
    }
    return false;
  }

  function hasZipSignature(bytes) {
    if (!bytes || bytes.length < 4) return false;
    return (
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
    );
  }

  function hasPalmMobiSignature(bytes) {
    if (!bytes || bytes.length < 78) return false;
    const ident = readAscii(bytes, 60, 8);
    return ident === 'BOOKMOBI' || ident === 'TEXtREAd';
  }

  function detectBookFormat(bytes, fileName = '') {
    const u8 =
      bytes instanceof Uint8Array
        ? bytes
        : bytes && bytes.buffer
        ? new Uint8Array(bytes.buffer, bytes.byteOffset || 0, bytes.byteLength)
        : null;
    const extFmt = getExtensionFormat(fileName);

    if (u8 && u8.length >= 4) {
      if (hasPdfSignature(u8)) return 'pdf';
      if (hasZipSignature(u8)) return 'epub';
      if (hasPalmMobiSignature(u8)) {
        if (extFmt === 'azw3') return 'azw3';
        if (extFmt === 'mobi') return 'mobi';
        try {
          const numRec = readU16BE(u8, 76);
          if (numRec > 0 && 78 + 8 <= u8.length) {
            const rec0Off = readU32BE(u8, 78);
            if (rec0Off + 40 <= u8.length && readAscii(u8, rec0Off + 16, 4) === 'MOBI') {
              const ver = readU32BE(u8, rec0Off + 36);
              if (ver >= 8) return 'azw3';
            }
          }
        } catch (_) {}
        return 'mobi';
      }
    }
    return extFmt || 'epub';
  }

  function isValidBookBuffer(bytes, fileName = '') {
    const u8 =
      bytes instanceof Uint8Array
        ? bytes
        : bytes && bytes.buffer
        ? new Uint8Array(bytes.buffer, bytes.byteOffset || 0, bytes.byteLength)
        : null;
    if (!u8 || u8.length < 32) return false;
    if (hasZipSignature(u8)) return true;
    if (hasPdfSignature(u8)) return true;
    if (hasPalmMobiSignature(u8)) return true;
    // Allow small/edge PalmDB MOBI/AZW3 files whose extension matches and have valid record count
    const ext = getExtensionFormat(fileName);
    if ((ext === 'mobi' || ext === 'azw3') && u8.length >= 86) {
      const numRec = readU16BE(u8, 76);
      if (numRec > 0 && numRec < 65000 && 78 + numRec * 8 < u8.length) {
        return true;
      }
    }
    return false;
  }

  function detectImageMime(bytes) {
    if (!bytes || bytes.length < 12) return null;
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    return null;
  }

  function decodeBytes(bytes, encoding = 65001) {
    if (!bytes || bytes.length === 0) return '';
    const encLabel = encoding === 1252 ? 'windows-1252' : 'utf-8';
    try {
      return new TextDecoder(encLabel, { fatal: false }).decode(bytes);
    } catch (_) {
      try {
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      } catch (_2) {
        let s = '';
        for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
        return s;
      }
    }
  }

  function decodeHtmlEntities(str) {
    if (!str) return '';
    return String(str)
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
        try {
          return String.fromCodePoint(parseInt(hex, 16));
        } catch (_) {
          return '';
        }
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        try {
          return String.fromCodePoint(parseInt(dec, 10));
        } catch (_) {
          return '';
        }
      })
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'");
  }

  function cleanDescriptionText(raw, maxLen = 2800) {
    if (!raw) return '';
    let s = decodeHtmlEntities(raw);
    s = s
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|li|blockquote|h[1-6])\s*>/gi, '\n\n')
      .replace(/<\s*li[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (s.length > maxLen) s = `${s.slice(0, maxLen).trim()}…`;
    return s;
  }

  // ==================== PALMDB & MOBI/AZW3 LOW-LEVEL PARSER ====================

  function parsePalmDb(bytes) {
    if (!bytes || bytes.length < 78) {
      throw new Error('File MOBI/AZW3 quá ngắn hoặc bị hỏng.');
    }
    const pdbName = readAscii(bytes, 0, 32).replace(/_/g, ' ').trim();
    const typeCreator = readAscii(bytes, 60, 8);
    const numRecords = readU16BE(bytes, 76);
    if (!numRecords || 78 + numRecords * 8 > bytes.length) {
      throw new Error('Cấu trúc PalmDB không hợp lệ.');
    }

    const offsets = new Array(numRecords);
    for (let i = 0; i < numRecords; i++) {
      offsets[i] = readU32BE(bytes, 78 + i * 8);
    }

    const getRecord = (index) => {
      if (index < 0 || index >= numRecords) return null;
      const start = offsets[index];
      if (start >= bytes.length) return new Uint8Array(0);
      let end = bytes.length;
      if (index + 1 < numRecords) {
        const next = offsets[index + 1];
        if (next >= start && next <= bytes.length) end = next;
      }
      return bytes.subarray(start, end);
    };

    return { pdbName, typeCreator, numRecords, offsets, getRecord };
  }

  function parseExthHeader(rec, exthStart, textEncoding) {
    const out = {
      authors: [],
      subjects: [],
      publisher: '',
      description: '',
      updatedTitle: '',
      language: '',
      isbn: '',
      coverOffset: null,
      thumbOffset: null,
      kf8Boundary: null,
    };
    if (!rec || exthStart + 12 > rec.length) return out;
    if (readAscii(rec, exthStart, 4) !== 'EXTH') return out;

    const recordCount = readU32BE(rec, exthStart + 8);
    let pos = exthStart + 12;

    for (let i = 0; i < recordCount && pos + 8 <= rec.length; i++) {
      const type = readU32BE(rec, pos);
      const len = readU32BE(rec, pos + 4);
      if (len < 8 || pos + len > rec.length) break;
      const data = rec.subarray(pos + 8, pos + len);
      pos += len;

      if (type === 100) {
        const a = decodeBytes(data, textEncoding).trim();
        if (a && !out.authors.includes(a)) out.authors.push(a);
      } else if (type === 101) {
        out.publisher = decodeBytes(data, textEncoding).trim();
      } else if (type === 103) {
        out.description = decodeBytes(data, textEncoding).trim();
      } else if (type === 104) {
        out.isbn = decodeBytes(data, textEncoding).trim();
      } else if (type === 105) {
        const subj = decodeBytes(data, textEncoding).trim();
        if (subj) {
          for (const part of subj.split(/[;,|]+/)) {
            const p = part.trim();
            if (p && !out.subjects.includes(p)) out.subjects.push(p);
          }
        }
      } else if (type === 121 && data.length >= 4) {
        const v = readU32BE(data, 0);
        if (v !== 0xffffffff) out.kf8Boundary = v;
      } else if (type === 201 && data.length >= 4) {
        const v = readU32BE(data, 0);
        if (v !== 0xffffffff) out.coverOffset = v;
      } else if (type === 202 && data.length >= 4) {
        const v = readU32BE(data, 0);
        if (v !== 0xffffffff) out.thumbOffset = v;
      } else if (type === 503) {
        out.updatedTitle = decodeBytes(data, textEncoding).trim();
      } else if (type === 524) {
        out.language = decodeBytes(data, textEncoding).trim().toLowerCase();
      }
    }
    return out;
  }

  function parseMobiHeaderRecord(rec) {
    if (!rec || rec.length < 16) {
      throw new Error('Header MOBI/AZW3 bị trống hoặc không hợp lệ.');
    }
    const compression = readU16BE(rec, 0);
    const textLength = readU32BE(rec, 4);
    const textRecordCount = readU16BE(rec, 8);
    const textRecordSize = readU16BE(rec, 10) || 4096;
    const rawEncryption = readU16BE(rec, 12);

    const hasMobiIdent = rec.length >= 24 && readAscii(rec, 16, 4) === 'MOBI';
    if (!hasMobiIdent) {
      return {
        isPalmDocOnly: true,
        compression,
        textLength,
        textRecordCount,
        textRecordSize,
        encryptionType: 0,
        headerLength: 0,
        mobiVersion: 0,
        textEncoding: 1252,
        fullName: '',
        language: '',
        firstImageIndex: 0xffffffff,
        huffRecordOffset: 0xffffffff,
        huffRecordCount: 0,
        extraFlags: 0,
        fdstIndex: 0xffffffff,
        exth: parseExthHeader(null, 0, 1252),
      };
    }

    const headerLength = readU32BE(rec, 20);
    const textEncoding = readU32BE(rec, 28) === 1252 ? 1252 : 65001;
    const mobiVersion = readU32BE(rec, 36);
    const fullNameOffset = readU32BE(rec, 84);
    const fullNameLength = readU32BE(rec, 88);
    const locale = readU32BE(rec, 92);
    const langCode = MOBI_LANG_MAP[locale & 0xff] || '';
    const firstImageIndex = rec.length >= 112 ? readU32BE(rec, 108) : 0xffffffff;
    const huffRecordOffset = rec.length >= 116 ? readU32BE(rec, 112) : 0xffffffff;
    const huffRecordCount = rec.length >= 120 ? readU32BE(rec, 116) : 0;
    const exthFlags = rec.length >= 132 ? readU32BE(rec, 128) : 0;
    const fdstIndex = mobiVersion >= 8 && headerLength >= 180 && rec.length >= 196 ? readU32BE(rec, 192) : 0xffffffff;
    const extraFlags = headerLength >= 228 && rec.length >= 244 ? readU16BE(rec, 242) : 0;

    let fullName = '';
    if (fullNameOffset > 0 && fullNameLength > 0 && fullNameOffset + fullNameLength <= rec.length) {
      fullName = decodeBytes(rec.subarray(fullNameOffset, fullNameOffset + fullNameLength), textEncoding).trim();
    }

    const exth =
      (exthFlags & 0x40) !== 0
        ? parseExthHeader(rec, 16 + headerLength, textEncoding)
        : parseExthHeader(null, 0, textEncoding);

    return {
      isPalmDocOnly: false,
      compression,
      textLength,
      textRecordCount,
      textRecordSize,
      encryptionType: rawEncryption,
      headerLength,
      mobiVersion,
      textEncoding,
      fullName,
      language: exth.language || langCode || '',
      firstImageIndex,
      huffRecordOffset,
      huffRecordCount,
      extraFlags,
      fdstIndex,
      exth,
    };
  }

  function readBackwardVwi(buf, end) {
    let val = 0;
    let shift = 0;
    let pos = end - 1;
    while (pos >= 0 && shift < 28) {
      const b = buf[pos--];
      val |= (b & 0x7f) << shift;
      shift += 7;
      if (b & 0x80) break;
    }
    return val;
  }

  function stripTrailingRecordBytes(rec, extraFlags) {
    if (!rec || !rec.length || !extraFlags) return rec;
    let end = rec.length;
    let flags = extraFlags >>> 1;
    while (flags > 0 && end > 0) {
      if (flags & 1) {
        const size = readBackwardVwi(rec, end);
        if (size > 0 && size <= end) {
          end -= size;
        } else {
          break;
        }
      }
      flags >>>= 1;
    }
    if ((extraFlags & 1) !== 0 && end > 0) {
      const overlap = (rec[end - 1] & 0x03) + 1;
      if (overlap <= end) {
        end -= overlap;
      }
    }
    return rec.subarray(0, Math.max(0, end));
  }

  function decompressPalmDoc(src) {
    const out = [];
    let i = 0;
    const len = src.length;
    while (i < len) {
      const b = src[i++];
      if (b === 0 || (b >= 0x09 && b <= 0x7f)) {
        out.push(b);
      } else if (b >= 0x01 && b <= 0x08) {
        for (let k = 0; k < b && i < len; k++) {
          out.push(src[i++]);
        }
      } else if (b >= 0x80 && b <= 0xbf) {
        if (i >= len) break;
        const b2 = src[i++];
        const pair = ((b << 8) | b2) & 0x3fff;
        const dist = pair >>> 3;
        const copyLen = (pair & 0x07) + 3;
        if (dist > 0 && dist <= out.length) {
          for (let k = 0; k < copyLen; k++) {
            out.push(out[out.length - dist]);
          }
        }
      } else {
        // 0xC0..0xFF: space + (b ^ 0x80)
        out.push(0x20, b ^ 0x80);
      }
    }
    return new Uint8Array(out);
  }

  function createHuffCdicDecoder(pdb, huffOffset, huffCount) {
    if (huffOffset === 0xffffffff || huffCount < 2) {
      throw new Error('Không tìm thấy bảng giải nén HUFF/CDIC trong tệp.');
    }
    const huffRec = pdb.getRecord(huffOffset);
    if (!huffRec || huffRec.length < 24 || readAscii(huffRec, 0, 4) !== 'HUFF') {
      throw new Error('Header HUFF không hợp lệ.');
    }
    const off1 = readU32BE(huffRec, 8);
    const off2 = readU32BE(huffRec, 12);
    if (off1 + 1024 > huffRec.length || off2 + 256 > huffRec.length) {
      throw new Error('Bảng giải mã HUFF bị cắt cụt.');
    }

    const dict1 = new Array(256);
    for (let i = 0; i < 256; i++) {
      const v = readU32BE(huffRec, off1 + i * 4);
      const codelen = v & 0x1f;
      const term = (v & 0x80) !== 0;
      const rawMax = v >>> 8;
      const scale = codelen > 0 && codelen <= 32 ? Math.pow(2, 32 - codelen) : 1;
      dict1[i] = {
        codelen,
        term,
        maxcode: (rawMax + 1) * scale - 1,
      };
    }

    const mincode = new Array(33).fill(0);
    const maxcode = new Array(33).fill(0);
    for (let codelen = 1; codelen <= 32; codelen++) {
      const idx = (codelen - 1) * 2;
      const mn = readU32BE(huffRec, off2 + idx * 4);
      const mx = readU32BE(huffRec, off2 + (idx + 1) * 4);
      const scale = Math.pow(2, 32 - codelen);
      mincode[codelen] = mn * scale;
      maxcode[codelen] = (mx + 1) * scale - 1;
    }

    const dictionary = [];
    for (let r = 1; r < huffCount; r++) {
      const cdic = pdb.getRecord(huffOffset + r);
      if (!cdic || cdic.length < 16 || readAscii(cdic, 0, 4) !== 'CDIC') continue;
      const phrases = readU32BE(cdic, 8);
      const bits = readU32BE(cdic, 12);
      const n = Math.min(1 << bits, phrases - dictionary.length);
      for (let i = 0; i < n; i++) {
        if (16 + i * 2 + 2 > cdic.length) break;
        const off = readU16BE(cdic, 16 + i * 2);
        const abs = 16 + off;
        if (abs + 2 > cdic.length) {
          dictionary.push({ slice: new Uint8Array(0), flag: 1 });
          continue;
        }
        const h = readU16BE(cdic, abs);
        const blen = h & 0x7fff;
        const flag = (h & 0x8000) !== 0 ? 1 : 0;
        const slice = cdic.subarray(abs + 2, Math.min(cdic.length, abs + 2 + blen));
        dictionary.push({ slice, flag });
      }
    }

    const decodeChunk = (data, depth = 0) => {
      if (depth > 32 || !data || !data.length) return new Uint8Array(0);
      const out = [];
      let bitsLeft = data.length * 8;
      let steps = 0;

      const readTop32 = (bitOffset) => {
        const bytePos = bitOffset >>> 3;
        const bitShift = bitOffset & 7;
        const b0 = bytePos < data.length ? data[bytePos] : 0;
        const b1 = bytePos + 1 < data.length ? data[bytePos + 1] : 0;
        const b2 = bytePos + 2 < data.length ? data[bytePos + 2] : 0;
        const b3 = bytePos + 3 < data.length ? data[bytePos + 3] : 0;
        const w = ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
        if (bitShift === 0) return w;
        const b4 = bytePos + 4 < data.length ? data[bytePos + 4] : 0;
        return (((w << bitShift) >>> 0) | (b4 >>> (8 - bitShift))) >>> 0;
      };

      let bitPos = 0;
      while (bitsLeft > 0) {
        const code = readTop32(bitPos);
        const d1 = dict1[code >>> 24];
        let codelen = d1.codelen;
        let maxc = d1.maxcode;
        if (!d1.term) {
          while (codelen < 32 && code < mincode[codelen]) {
            codelen++;
          }
          maxc = maxcode[codelen];
        }
        if (codelen === 0 || codelen > bitsLeft) break;
        bitPos += codelen;
        bitsLeft -= codelen;

        const r = Math.floor((maxc - code) / Math.pow(2, 32 - codelen));
        if (r < 0 || r >= dictionary.length) break;
        let entry = dictionary[r];
        if (entry.flag === 0) {
          const decoded = decodeChunk(entry.slice, depth + 1);
          entry = { slice: decoded, flag: 1 };
          dictionary[r] = entry;
        }
        for (let k = 0; k < entry.slice.length; k++) {
          out.push(entry.slice[k]);
        }
        steps++;
        if (steps > 2000000) break;
      }
      return new Uint8Array(out);
    };

    return decodeChunk;
  }

  function parseFdstFlow0Range(pdb, sectionStart, fdstIndex) {
    if (fdstIndex === 0xffffffff) return null;
    const candidates = [sectionStart + fdstIndex, fdstIndex];
    for (const recIdx of candidates) {
      const rec = pdb.getRecord(recIdx);
      if (!rec || rec.length < 20 || readAscii(rec, 0, 4) !== 'FDST') continue;
      const tableOffset = readU32BE(rec, 4);
      const numFlows = readU32BE(rec, 8);
      if (numFlows > 0 && tableOffset + 8 <= rec.length) {
        const start = readU32BE(rec, tableOffset);
        const end = readU32BE(rec, tableOffset + 4);
        if (end > start) return { start, end };
      }
    }
    return null;
  }

  function resolveFirstImageIndex(pdb, mobi0, activeMobi, sectionStart) {
    const candidates = [];
    if (activeMobi.firstImageIndex !== 0xffffffff && activeMobi.firstImageIndex < pdb.numRecords) {
      candidates.push(activeMobi.firstImageIndex);
      if (sectionStart > 0 && sectionStart + activeMobi.firstImageIndex < pdb.numRecords) {
        candidates.push(sectionStart + activeMobi.firstImageIndex);
      }
    }
    if (mobi0.firstImageIndex !== 0xffffffff && mobi0.firstImageIndex < pdb.numRecords) {
      candidates.push(mobi0.firstImageIndex);
    }
    for (const base of candidates) {
      for (let probe = 0; probe < 6 && base + probe < pdb.numRecords; probe++) {
        const rec = pdb.getRecord(base + probe);
        if (detectImageMime(rec)) return base;
      }
    }
    // Fallback: scan after text records for first valid image record
    const scanStart = Math.max(1, sectionStart + activeMobi.textRecordCount + 1);
    for (let i = scanStart; i < Math.min(pdb.numRecords, scanStart + 200); i++) {
      const rec = pdb.getRecord(i);
      if (detectImageMime(rec)) return i;
    }
    return candidates[0] ?? -1;
  }

  function extractCoverFromPdb(pdb, mobi0, activeMobi, sectionStart) {
    const firstImg = resolveFirstImageIndex(pdb, mobi0, activeMobi, sectionStart);
    if (firstImg < 0) return null;

    const offsetsToTry = [];
    for (const ex of [activeMobi.exth, mobi0.exth]) {
      if (ex?.coverOffset != null) offsetsToTry.push(ex.coverOffset);
      if (ex?.thumbOffset != null) offsetsToTry.push(ex.thumbOffset);
    }

    for (const off of offsetsToTry) {
      const rec = pdb.getRecord(firstImg + off);
      const mime = detectImageMime(rec);
      if (mime && rec.length >= 200) {
        return { bytes: new Uint8Array(rec), mime, recordIndex: firstImg + off };
      }
    }

    // Fallback: pick first substantial image record near firstImg
    let bestFallback = null;
    for (let i = firstImg; i < Math.min(pdb.numRecords, firstImg + 8); i++) {
      const rec = pdb.getRecord(i);
      const mime = detectImageMime(rec);
      if (!mime) continue;
      if (rec.length >= 2048) {
        return { bytes: new Uint8Array(rec), mime, recordIndex: i };
      }
      if (!bestFallback || rec.length > bestFallback.bytes.length) {
        bestFallback = { bytes: new Uint8Array(rec), mime, recordIndex: i };
      }
    }
    return bestFallback;
  }

  function parseMobiAzw3Metadata(bytes, fileName = '') {
    const u8 =
      bytes instanceof Uint8Array
        ? bytes
        : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength || bytes.length);

    const pdb = parsePalmDb(u8);
    const rec0 = pdb.getRecord(0);
    const mobi0 = parseMobiHeaderRecord(rec0);

    let sectionStart = 0;
    let activeMobi = mobi0;
    if (mobi0.exth?.kf8Boundary != null && mobi0.exth.kf8Boundary > 0 && mobi0.exth.kf8Boundary < pdb.numRecords) {
      const kf8Rec = pdb.getRecord(mobi0.exth.kf8Boundary);
      if (kf8Rec && kf8Rec.length >= 24 && readAscii(kf8Rec, 16, 4) === 'MOBI') {
        sectionStart = mobi0.exth.kf8Boundary;
        activeMobi = parseMobiHeaderRecord(kf8Rec);
      }
    }

    const drmProtected = activeMobi.encryptionType !== 0 && mobi0.encryptionType !== 0;
    const rawTitle =
      activeMobi.exth.updatedTitle ||
      mobi0.exth.updatedTitle ||
      activeMobi.fullName ||
      mobi0.fullName ||
      pdb.pdbName ||
      stripBookExtension(fileName).replace(/[_]+/g, ' ').trim();

    const authors = activeMobi.exth.authors.length ? activeMobi.exth.authors : mobi0.exth.authors;
    const rawAuthor = authors.join(', ') || '';
    const rawDesc = activeMobi.exth.description || mobi0.exth.description || '';
    const subjects = activeMobi.exth.subjects.length ? activeMobi.exth.subjects : mobi0.exth.subjects;
    const language = (activeMobi.language || mobi0.language || 'en').slice(0, 12).toLowerCase();
    const cover = extractCoverFromPdb(pdb, mobi0, activeMobi, sectionStart);
    const format = activeMobi.mobiVersion >= 8 || getExtensionFormat(fileName) === 'azw3' ? 'azw3' : 'mobi';

    return {
      format,
      drmProtected,
      title: decodeHtmlEntities(rawTitle).trim(),
      author: decodeHtmlEntities(rawAuthor).trim(),
      description: cleanDescriptionText(rawDesc, 2800),
      subjects,
      language,
      publisher: activeMobi.exth.publisher || mobi0.exth.publisher || '',
      hasCover: Boolean(cover),
      coverMime: cover?.mime || null,
      coverBytes: cover?.bytes || null,
      _pdb: pdb,
      _mobi0: mobi0,
      _activeMobi: activeMobi,
      _sectionStart: sectionStart,
    };
  }

  function extractMobiAzw3Html(parsedState) {
    const { _pdb: pdb, _mobi0: mobi0, _activeMobi: mobi, _sectionStart: sectionStart } = parsedState;
    if (mobi.encryptionType !== 0) {
      const err = new Error(
        'Tệp MOBI/AZW3 này đang được bảo vệ bằng khóa DRM. Vui lòng dùng tệp không khóa DRM để đọc trên PaperInk.'
      );
      err.isDrmError = true;
      throw err;
    }

    let huffDecode = null;
    if (mobi.compression === 17480) {
      const hOff =
        mobi.huffRecordOffset !== 0xffffffff && mobi.huffRecordOffset < pdb.numRecords
          ? sectionStart + mobi.huffRecordOffset < pdb.numRecords &&
            readAscii(pdb.getRecord(sectionStart + mobi.huffRecordOffset) || new Uint8Array(0), 0, 4) === 'HUFF'
            ? sectionStart + mobi.huffRecordOffset
            : mobi.huffRecordOffset
          : mobi0.huffRecordOffset;
      const hCount = mobi.huffRecordCount || mobi0.huffRecordCount;
      huffDecode = createHuffCdicDecoder(pdb, hOff, hCount);
    }

    const chunks = [];
    let totalLen = 0;
    const maxRec = Math.min(pdb.numRecords - 1, sectionStart + mobi.textRecordCount);
    for (let idx = sectionStart + 1; idx <= maxRec; idx++) {
      const rawRec = pdb.getRecord(idx);
      if (!rawRec || !rawRec.length) continue;
      const stripped = stripTrailingRecordBytes(rawRec, mobi.extraFlags);
      let out;
      if (mobi.compression === 1) {
        out = stripped;
      } else if (mobi.compression === 2) {
        out = decompressPalmDoc(stripped);
      } else if (mobi.compression === 17480 && huffDecode) {
        out = huffDecode(stripped);
      } else {
        out = stripped;
      }
      if (out && out.length) {
        chunks.push(out);
        totalLen += out.length;
      }
    }

    let combined = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      combined.set(c, offset);
      offset += c.length;
    }

    // For KF8/AZW3: slice strictly to FDST flow 0 so CSS/SVG auxiliary flows don't leak into body text
    if (mobi.mobiVersion >= 8 && mobi.fdstIndex !== 0xffffffff) {
      const flow0 = parseFdstFlow0Range(pdb, sectionStart, mobi.fdstIndex);
      if (flow0 && flow0.end <= combined.length && flow0.end > flow0.start) {
        combined = combined.subarray(flow0.start, flow0.end);
      }
    } else if (mobi.textLength > 0 && mobi.textLength < combined.length) {
      combined = combined.subarray(0, mobi.textLength);
    }

    return decodeBytes(combined, mobi.textEncoding);
  }

  function splitHtmlIntoChapters(rawHtml, bookTitle = '') {
    let html = String(rawHtml || '');
    // Extract <body> contents if full HTML document
    const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) html = bodyMatch[1];

    // Strip non-content tags cleanly
    html = html
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/<head\b[\s\S]*?<\/head>/gi, '')
      .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '');

    // If plain text (old PalmDOC without HTML tags), wrap paragraphs
    if (!/<(p|div|br|h[1-6]|img|table)\b/i.test(html)) {
      const paras = html
        .split(/\r?\n\s*\r?\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map(
          (p) =>
            `<p>${p
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/\r?\n/g, '<br/>')}</p>`
        );
      html = paras.join('\n');
    }

    const extractPlainLen = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;

    // 1. Try splitting on <mbp:pagebreak> or explicit page-break divs
    let parts = html
      .split(/<mbp:pagebreak\b[^>]*\/?>|<div[^>]*style=["'][^"']*page-break-before\s*:\s*always[^"']*["'][^>]*>\s*<\/div>/gi)
      .filter((s) => extractPlainLen(s) > 0 || /<img\b/i.test(s));

    // Merge tiny stub chunks (< 180 chars without image) into their neighbors if there are too many splits
    if (parts.length > 2) {
      const merged = [];
      for (const p of parts) {
        if (merged.length > 0 && extractPlainLen(p) < 120 && !/<img\b/i.test(p) && extractPlainLen(merged[merged.length - 1]) < 40000) {
          merged[merged.length - 1] += '\n' + p;
        } else {
          merged.push(p);
        }
      }
      parts = merged;
    }

    // 2. If only 1 large chunk, try splitting on <h1> / <h2>
    if (parts.length <= 1 && html.length > 18000) {
      const headingSplit = html.split(/(?=<h[12]\b[^>]*>)/i).filter((s) => extractPlainLen(s) > 0 || /<img\b/i.test(s));
      if (headingSplit.length >= 2 && headingSplit.length <= 350) {
        parts = headingSplit;
      }
    }

    // 3. Sub-chunk any remaining oversized section (> 48KB) safely on paragraph endings so mobile pagination stays instant
    const finalParts = [];
    const MAX_CHUNK = 42000;
    for (const part of parts.length ? parts : [html]) {
      if (part.length <= MAX_CHUNK) {
        finalParts.push(part);
        continue;
      }
      let cursor = 0;
      while (cursor < part.length) {
        if (part.length - cursor <= MAX_CHUNK) {
          finalParts.push(part.slice(cursor));
          break;
        }
        let splitAt = part.lastIndexOf('</p>', cursor + MAX_CHUNK);
        if (splitAt <= cursor + 6000) splitAt = part.lastIndexOf('</div>', cursor + MAX_CHUNK);
        if (splitAt <= cursor + 6000) splitAt = part.lastIndexOf('<br', cursor + MAX_CHUNK);
        if (splitAt <= cursor + 6000) {
          splitAt = cursor + MAX_CHUNK;
        } else {
          const closeGt = part.indexOf('>', splitAt);
          splitAt = closeGt >= 0 ? closeGt + 1 : splitAt;
        }
        finalParts.push(part.slice(cursor, splitAt));
        cursor = splitAt;
      }
    }

    return finalParts
      .filter((s) => s && (extractPlainLen(s) > 0 || /<img\b/i.test(s)))
      .map((chunkHtml, idx) => {
        const hMatch = chunkHtml.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i);
        let title = '';
        if (hMatch) {
          title = decodeHtmlEntities(hMatch[1].replace(/<[^>]+>/g, ' '))
            .replace(/\s+/g, ' ')
            .trim();
        }
        if (!title || title.length > 90) {
          title = idx === 0 && bookTitle ? bookTitle : `Chương ${idx + 1}`;
        }
        return {
          index: idx,
          title,
          rawHtml: chunkHtml,
          weight: Math.max(500, chunkHtml.length),
        };
      });
  }

  // ==================== PURE-JS PDF BASIC METADATA PARSER ====================

  function decodePdfStringValue(raw) {
    if (!raw) return '';
    const trimmed = raw.trim();
    if (trimmed.startsWith('<') && trimmed.endsWith('>')) {
      const hex = trimmed.slice(1, -1).replace(/\s+/g, '');
      const bytes = new Uint8Array(Math.floor(hex.length / 2));
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
      }
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        let out = '';
        for (let i = 2; i + 1 < bytes.length; i += 2) {
          out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
        }
        return out.replace(/\0/g, '').trim();
      }
      return decodeBytes(bytes, 65001).replace(/\0/g, '').trim();
    }
    if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
      const inner = trimmed.slice(1, -1);
      const outBytes = [];
      for (let i = 0; i < inner.length; i++) {
        const ch = inner[i];
        if (ch === '\\' && i + 1 < inner.length) {
          const nxt = inner[++i];
          if (nxt === 'n') outBytes.push(10);
          else if (nxt === 'r') outBytes.push(13);
          else if (nxt === 't') outBytes.push(9);
          else if (nxt === 'b') outBytes.push(8);
          else if (nxt === 'f') outBytes.push(12);
          else if (nxt === '(' || nxt === ')' || nxt === '\\') outBytes.push(nxt.charCodeAt(0));
          else if (/[0-7]/.test(nxt)) {
            let oct = nxt;
            if (i + 1 < inner.length && /[0-7]/.test(inner[i + 1])) oct += inner[++i];
            if (i + 1 < inner.length && /[0-7]/.test(inner[i + 1])) oct += inner[++i];
            outBytes.push(parseInt(oct, 8) & 0xff);
          } else {
            outBytes.push(nxt.charCodeAt(0));
          }
        } else {
          outBytes.push(inner.charCodeAt(i) & 0xff);
        }
      }
      const u8 = new Uint8Array(outBytes);
      if (u8.length >= 2 && u8[0] === 0xfe && u8[1] === 0xff) {
        let out = '';
        for (let i = 2; i + 1 < u8.length; i += 2) {
          out += String.fromCharCode((u8[i] << 8) | u8[i + 1]);
        }
        return out.replace(/\0/g, '').trim();
      }
      return decodeBytes(u8, 65001).replace(/\0/g, '').trim();
    }
    return trimmed;
  }

  function extractPdfDictField(latinText, fieldName) {
    // Match /FieldName (escaped literal) or /FieldName <hex>
    const re = new RegExp(`\\/${fieldName}\\s*(\\((?:\\\\.|[^\\\\)])*\\)|<[0-9a-fA-F\\s]+>)`);
    const m = latinText.match(re);
    return m ? decodePdfStringValue(m[1]) : '';
  }

  function parsePdfBasicMetadata(bytes, fileName = '') {
    const u8 =
      bytes instanceof Uint8Array
        ? bytes
        : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength || bytes.length);

    if (!hasPdfSignature(u8)) {
      throw new Error('Tệp không phải định dạng PDF hợp lệ.');
    }

    // Read head (128KB) and tail (128KB) as latin1 for fast Info/XMP extraction without cloning massive PDFs
    const headLen = Math.min(u8.length, 131072);
    const tailStart = Math.max(headLen, u8.length - 131072);
    const toLatin1 = (slice) => {
      let s = '';
      const CHUNK = 16384;
      for (let i = 0; i < slice.length; i += CHUNK) {
        const sub = slice.subarray(i, Math.min(slice.length, i + CHUNK));
        s += String.fromCharCode.apply(null, sub);
      }
      return s;
    };
    const scanText = toLatin1(u8.subarray(0, headLen)) + '\n' + (tailStart < u8.length ? toLatin1(u8.subarray(tailStart)) : '');

    let title = extractPdfDictField(scanText, 'Title');
    let author = extractPdfDictField(scanText, 'Author');
    let subject = extractPdfDictField(scanText, 'Subject');
    let keywords = extractPdfDictField(scanText, 'Keywords');

    // Also inspect XMP metadata if present
    const xmpMatch = scanText.match(/<x:xmpmeta\b[\s\S]*?<\/x:xmpmeta>/i);
    if (xmpMatch) {
      const xmp = xmpMatch[0];
      const readXmpTag = (tag) => {
        const block = xmp.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        if (!block) return '';
        const li = block[1].match(/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/i);
        return decodeHtmlEntities((li ? li[1] : block[1]).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      };
      if (!title) title = readXmpTag('dc:title');
      if (!author) author = readXmpTag('dc:creator');
      if (!subject) subject = readXmpTag('dc:description');
    }

    // Approximate page count from /Count N in /Pages dictionary (or /Type /Page matches)
    let pageCount = 0;
    const pagesCountRe = /\/Type\s*\/Pages\b[\s\S]{0,180}?\/Count\s+(\d+)/g;
    let pm;
    while ((pm = pagesCountRe.exec(scanText)) !== null) {
      const n = parseInt(pm[1], 10);
      if (n > pageCount && n < 20000) pageCount = n;
    }
    if (!pageCount) {
      const pageMatches = scanText.match(/\/Type\s*\/Page\b(?!s)/g);
      pageCount = pageMatches ? pageMatches.length : 1;
    }

    const subjects = [];
    if (keywords) {
      for (const kw of keywords.split(/[;,|]+/)) {
        const t = kw.trim();
        if (t && t.length < 60 && !subjects.includes(t)) subjects.push(t);
      }
    }

    return {
      format: 'pdf',
      title: title || stripBookExtension(fileName).replace(/[_]+/g, ' ').trim() || 'Untitled PDF',
      author: author || '',
      description: cleanDescriptionText(subject, 2800),
      subjects,
      language: 'en',
      pageCount: Math.max(1, pageCount),
      hasCover: false,
      coverMime: null,
      coverBytes: null,
    };
  }

  // ==================== BROWSER BOOK ADAPTER (MATCHES EpubBook API) ====================

  class MobiAzw3Book {
    constructor(arrayBuffer) {
      this.bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
      this.format = 'mobi';
      this.isPdf = false;
      this.meta = {
        title: 'Untitled',
        author: 'Unknown Author',
        language: 'en',
        description: '',
        series: '',
        seriesIndex: null,
        genres: [],
      };
      this.spine = [];
      this.toc = [];
      this.totalWeight = 1;
      this.chapterCache = new Map();
      this.blobUrls = new Map();
      this._parsed = null;
      this._firstImageIndex = -1;
      this._chapters = [];
    }

    async parse(fileName = '', fileSize = 0, options = {}) {
      const metaOnly = Boolean(options && options.metaOnly);
      const parsed = parseMobiAzw3Metadata(this.bytes, fileName);
      this._parsed = parsed;
      this.format = parsed.format;
      this._firstImageIndex = resolveFirstImageIndex(
        parsed._pdb,
        parsed._mobi0,
        parsed._activeMobi,
        parsed._sectionStart
      );

      let title = parsed.title || stripBookExtension(fileName).replace(/[_]+/g, ' ').trim() || 'Untitled';
      let author = parsed.author || 'Unknown Author';
      let series = '';
      let seriesIndex = null;
      let genres = [];
      let language = parsed.language || 'en';

      const metaMod = typeof window !== 'undefined' ? window.PaperInkMetadata : null;
      if (metaMod?.analyzeBookMetadata) {
        const analyzed = metaMod.analyzeBookMetadata({
          title,
          author,
          fileName,
          description: parsed.description,
          series,
          seriesIndex,
          subjects: parsed.subjects,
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
        description: parsed.description || '',
        series,
        seriesIndex,
        genres,
        format: this.format,
      };

      if (metaOnly) {
        return this;
      }

      const html = extractMobiAzw3Html(parsed);
      this._chapters = splitHtmlIntoChapters(html, title);
      if (!this._chapters.length) {
        this._chapters = [
          {
            index: 0,
            title: title || 'Chương 1',
            rawHtml: '<p>Không tìm thấy nội dung văn bản trong tệp này.</p>',
            weight: 500,
          },
        ];
      }

      let cum = 0;
      this.spine = this._chapters.map((ch, idx) => {
        const item = {
          index: idx,
          id: `mobi_ch_${idx}`,
          fullPath: `mobi_ch_${idx}`,
          title: ch.title,
          weight: ch.weight,
          cumStart: cum,
        };
        cum += ch.weight;
        return item;
      });
      this.totalWeight = Math.max(1, cum);
      this.toc = this.spine.map((s) => ({
        label: s.title,
        spineIndex: s.index,
        fragment: '',
        level: 0,
      }));

      return this;
    }

    async getCoverBlob() {
      if (!this._parsed?.coverBytes || typeof Blob === 'undefined') return null;
      return new Blob([this._parsed.coverBytes], { type: this._parsed.coverMime || 'image/jpeg' });
    }

    _getImageBlobUrlByZeroBasedOffset(imgOffset) {
      if (imgOffset < 0 || this._firstImageIndex < 0 || !this._parsed?._pdb) return null;
      const recIdx = this._firstImageIndex + imgOffset;
      if (this.blobUrls.has(recIdx)) return this.blobUrls.get(recIdx);
      const rec = this._parsed._pdb.getRecord(recIdx);
      const mime = detectImageMime(rec);
      if (!mime || typeof Blob === 'undefined' || typeof URL === 'undefined') return null;
      const url = URL.createObjectURL(new Blob([rec], { type: mime }));
      this.blobUrls.set(recIdx, url);
      return url;
    }

    async loadChapter(spineIndex) {
      if (this.chapterCache.has(spineIndex)) {
        return this.chapterCache.get(spineIndex);
      }
      const ch = this._chapters[spineIndex];
      if (!ch) return null;

      let safeHtml = ch.rawHtml;
      let detectedTitle = ch.title;

      if (typeof DOMParser !== 'undefined') {
        const parser = new DOMParser();
        const doc = parser.parseFromString(`<!DOCTYPE html><html><body>${ch.rawHtml}</body></html>`, 'text/html');
        const body = doc.body;

        body.querySelectorAll('script, style, link, meta, iframe, object, embed, form').forEach((el) => el.remove());

        // Resolve MOBI6 recindex / KF8 kindle:embed images
        const imgs = Array.from(body.querySelectorAll('img, image'));
        for (const img of imgs) {
          const recIdxAttr = img.getAttribute('recindex') || img.getAttribute('mediarecindex') || '';
          const srcAttr = img.getAttribute('src') || img.getAttribute('xlink:href') || '';
          let imgZeroOffset = -1;

          if (recIdxAttr && /^\d+$/.test(recIdxAttr.trim())) {
            imgZeroOffset = parseInt(recIdxAttr.trim(), 10) - 1;
          } else {
            const embedMatch = srcAttr.match(/kindle:embed:([0-9a-vA-V]+)/i);
            if (embedMatch) {
              imgZeroOffset = parseInt(embedMatch[1], 32) - 1;
            }
          }

          if (imgZeroOffset >= 0) {
            const blobUrl = this._getImageBlobUrlByZeroBasedOffset(imgZeroOffset);
            if (blobUrl) {
              img.setAttribute('src', blobUrl);
              img.removeAttribute('recindex');
              img.removeAttribute('mediarecindex');
              img.removeAttribute('width');
              img.removeAttribute('height');
              continue;
            }
          }
          if (!/^data:|^blob:|^https?:/i.test(srcAttr)) {
            img.remove();
          }
        }

        const allEls = Array.from(body.querySelectorAll('*'));
        for (const el of allEls) {
          for (const attr of Array.from(el.attributes)) {
            if (/^on/i.test(attr.name) || attr.name === 'bgcolor' || attr.name === 'color') {
              el.removeAttribute(attr.name);
            }
          }
          if (el.hasAttribute('style')) {
            const st = el.getAttribute('style') || '';
            if (/text-align\s*:\s*center/i.test(st)) {
              el.classList.add('epub-centered');
            }
            el.removeAttribute('style');
          }
          if (el.tagName.toLowerCase() === 'a') {
            const href = el.getAttribute('href') || '';
            if (/^https?:/i.test(href)) {
              el.setAttribute('target', '_blank');
              el.setAttribute('rel', 'noopener noreferrer');
            } else if (/^javascript:/i.test(href)) {
              el.removeAttribute('href');
            }
          }
        }

        const heading = body.querySelector('h1, h2, h3');
        if (heading && heading.textContent.trim().length > 0 && heading.textContent.trim().length < 90) {
          const hText = heading.textContent.replace(/\s+/g, ' ').trim();
          if (!detectedTitle || detectedTitle === this.meta.title || /^Chương \d+$/.test(detectedTitle)) {
            detectedTitle = hText;
          }
        }

        safeHtml = body.innerHTML;
      }

      const wordCount = safeHtml
        .replace(/<[^>]+>/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;

      const chapter = {
        index: spineIndex,
        title: detectedTitle || `Chương ${spineIndex + 1}`,
        html: safeHtml,
        wordCount,
      };
      this.chapterCache.set(spineIndex, chapter);
      return chapter;
    }

    getBookPercent(spineIndex, chapterRatio) {
      if (!this.spine.length) return 0;
      const clampedIdx = Math.max(0, Math.min(this.spine.length - 1, spineIndex));
      const item = this.spine[clampedIdx];
      const clampedRatio = Math.max(0, Math.min(1, chapterRatio || 0));
      const pos = item.cumStart + item.weight * clampedRatio;
      return Math.max(0, Math.min(100, (pos / this.totalWeight) * 100));
    }

    getEstimatedMinutesLeft(spineIndex, chapterRatio) {
      if (!this.spine.length) return 0;
      const pct = this.getBookPercent(spineIndex, chapterRatio);
      const remainingBytes = this.totalWeight * (1 - pct / 100);
      const approxWords = remainingBytes / 7.5;
      return Math.max(1, Math.round(approxWords / 230));
    }

    destroy() {
      for (const url of this.blobUrls.values()) {
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }
      this.blobUrls.clear();
      this.chapterCache.clear();
      this._chapters = [];
      this._parsed = null;
    }
  }

  return {
    SUPPORTED_BOOK_EXT_RE,
    FORMAT_MIME_MAP,
    getExtensionFormat,
    isSupportedBookFile,
    stripBookExtension,
    getBookMimeType,
    getBookFormatLabel,
    hasPdfSignature,
    hasZipSignature,
    hasPalmMobiSignature,
    detectBookFormat,
    isValidBookBuffer,
    detectImageMime,
    decompressPalmDoc,
    stripTrailingRecordBytes,
    parseMobiAzw3Metadata,
    extractMobiAzw3Html,
    splitHtmlIntoChapters,
    parsePdfBasicMetadata,
    MobiAzw3Book,
    async loadFromBlob(blob, fileName = '', options = {}) {
      const ab = await blob.arrayBuffer();
      const book = new MobiAzw3Book(ab);
      await book.parse(fileName || blob?.name || '', blob?.size || ab.byteLength, options);
      return book;
    },
  };
});
