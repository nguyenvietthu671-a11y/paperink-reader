const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const metadataEnricher = require('../public/js/metadata-enricher');
const viProse = require('../public/js/vi-prose-polisher');

const MAX_CHUNK_CHARS = 1500;
const REQUEST_TIMEOUT_MS = 9000;

function splitParagraphIntoChunks(paragraph, maxLen = MAX_CHUNK_CHARS) {
  const clean = String(paragraph || '').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.match(/[^.!?…]+(?:[.!?…]+["”’)]*|\s*$)/g) || [clean];
  const chunks = [];
  let current = '';

  for (const rawSent of sentences) {
    const sent = rawSent.trim();
    if (!sent) continue;
    if (!current) {
      if (sent.length <= maxLen) {
        current = sent;
      } else {
        for (let i = 0; i < sent.length; i += maxLen) {
          chunks.push(sent.slice(i, i + maxLen).trim());
        }
      }
      continue;
    }
    if (current.length + 1 + sent.length <= maxLen) {
      current = `${current} ${sent}`;
    } else {
      chunks.push(current);
      if (sent.length <= maxLen) {
        current = sent;
      } else {
        for (let i = 0; i < sent.length; i += maxLen) {
          chunks.push(sent.slice(i, i + maxLen).trim());
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function fetchTranslateChunk(text, targetLang = 'vi', timeoutMs = REQUEST_TIMEOUT_MS) {
  const clean = String(text || '').trim();
  if (!clean) return '';

  const fetchWithTimeout = async (url) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'PaperInkReader/1.0',
          Accept: 'application/json',
        },
      });
    } finally {
      clearTimeout(timer);
    }
  };

  // 1. Google dict-chrome-ex endpoint (resilient when client=gtx hits 429)
  try {
    const urlA = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&q=${encodeURIComponent(clean)}`;
    const resA = await fetchWithTimeout(urlA);
    if (resA.ok) {
      const dataA = await resA.json();
      let trA = '';
      if (Array.isArray(dataA)) {
        if (typeof dataA[0] === 'string') {
          trA = dataA.filter((x) => typeof x === 'string').join(' ').trim();
        } else if (Array.isArray(dataA[0])) {
          trA = dataA
            .map((row) => (Array.isArray(row) && typeof row[0] === 'string' ? row[0] : typeof row === 'string' ? row : ''))
            .join('')
            .trim();
        }
      }
      if (trA && trA.toLowerCase() !== clean.toLowerCase()) return trA;
    }
  } catch (_) {}

  // 2. Google Translate gtx endpoint fallback
  try {
    const urlB = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(clean)}`;
    const resB = await fetchWithTimeout(urlB);
    if (resB.ok) {
      const dataB = await resB.json();
      if (Array.isArray(dataB) && Array.isArray(dataB[0])) {
        const translated = dataB[0]
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();
        if (translated && translated.toLowerCase() !== clean.toLowerCase()) return translated;
      }
    }
  } catch (_) {}

  // 3. MyMemory public fallback (chunked <= 440 chars)
  try {
    const subChunks = splitParagraphIntoChunks(clean, 440);
    const outC = [];
    let anyOk = false;
    for (const sub of subChunks) {
      const urlC = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(sub)}&langpair=en|${encodeURIComponent(targetLang)}`;
      const resC = await fetchWithTimeout(urlC);
      if (!resC.ok) {
        outC.push(sub);
        continue;
      }
      const dataC = await resC.json();
      const trC = String(dataC?.responseData?.translatedText || '').trim();
      const isWarn = /MYMEMORY WARNING|PLEASE SELECT TWO DISTINCT|QUERY LENGTH LIMIT/i.test(trC);
      if (dataC?.responseStatus === 200 && trC && !isWarn && trC.toLowerCase() !== sub.toLowerCase()) {
        outC.push(trC);
        anyOk = true;
      } else {
        outC.push(sub);
      }
    }
    if (anyOk) return outC.join(' ').trim();
  } catch (_) {}

  return null;
}

class TranslatorService {
  constructor(cachePath = null) {
    this.cachePath = cachePath;
    this.cache = Object.create(null);
    this.saveTimer = null;
    this.loaded = false;
  }

  initSync() {
    if (this.loaded || !this.cachePath) return;
    this.loaded = true;
    try {
      if (fs.existsSync(this.cachePath)) {
        const raw = fs.readFileSync(this.cachePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.cache = Object.assign(Object.create(null), parsed);
        }
      }
    } catch (_) {
      this.cache = Object.create(null);
    }
  }

  scheduleSave() {
    if (!this.cachePath) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveCache().catch(() => {});
    }, 600);
  }

  async saveCache() {
    if (!this.cachePath) return;
    try {
      await fsp.mkdir(path.dirname(this.cachePath), { recursive: true });
      const tmp = `${this.cachePath}.tmp`;
      await fsp.writeFile(tmp, JSON.stringify(this.cache), 'utf8');
      await fsp.rename(tmp, this.cachePath);
    } catch (_) {}
  }

  makeKey(text, targetLang = 'vi') {
    return crypto.createHash('sha1').update(`${targetLang}::${text}`).digest('hex');
  }

  async translateToVi(text, { force = false, kind = 'book' } = {}) {
    const raw = String(text || '').trim();
    if (!raw) {
      return { ok: true, translated: '', cached: false, skipped: true };
    }

    if (!force && metadataEnricher?.isMostlyVietnamese?.(raw)) {
      const polishedVi = viProse?.polishVietnameseBookProse ? viProse.polishVietnameseBookProse(raw, { kind }) : raw;
      return { ok: true, translated: polishedVi || raw, cached: false, skipped: polishedVi === raw };
    }

    this.initSync();
    const key = this.makeKey(raw, 'vi');
    const cached = this.cache[key];
    if (!force && typeof cached === 'string' && cached.trim() && metadataEnricher?.isMostlyVietnamese?.(cached)) {
      const polishedCached = viProse?.polishVietnameseBookProse ? viProse.polishVietnameseBookProse(cached, { kind }) : cached;
      if (polishedCached && polishedCached !== cached) {
        this.cache[key] = polishedCached;
        this.scheduleSave();
      }
      return { ok: true, translated: polishedCached || cached, cached: true, skipped: false };
    }

    const preparedRaw = viProse?.preprocessEnglishBookBlurb ? viProse.preprocessEnglishBookBlurb(raw) : raw;
    const paragraphs = (preparedRaw || raw).split(/\n{2,}/);
    const outParagraphs = [];
    let anyTranslated = false;
    let hadFailure = false;

    const translateSubUnit = async (unitText) => {
      const chunks = splitParagraphIntoChunks(unitText, MAX_CHUNK_CHARS);
      const out = [];
      for (const ch of chunks) {
        let res = await fetchTranslateChunk(ch, 'vi');
        if (!res) res = await fetchTranslateChunk(ch, 'vi');
        if (res && res.trim()) {
          out.push(res.trim());
          anyTranslated = true;
        } else {
          out.push(ch);
          hadFailure = true;
        }
      }
      return out.join(' ');
    };

    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) continue;

      if (!force && metadataEnricher?.isMostlyVietnamese?.(trimmed)) {
        outParagraphs.push(trimmed);
        continue;
      }

      // Split mixed paragraphs at newlines/sentences/semicolons so Google Translate (sl=auto) never detects "vi" and skips trailing English clauses!
      const parts = trimmed.match(/[^.!?;…\n]+(?:[.!?;…]+["”’)]*|\n+|\s*$)/g) || [trimmed];
      if (!force && parts.length > 1) {
        const anyPartVi = parts.some((p) => p.trim().length >= 16 && metadataEnricher?.isMostlyVietnamese?.(p.trim()));
        const anyPartNonVi = parts.some((p) => p.trim().length >= 16 && !metadataEnricher?.isMostlyVietnamese?.(p.trim()));
        if (anyPartVi && anyPartNonVi) {
          const rebuilt = [];
          for (const part of parts) {
            const pt = part.trim();
            if (!pt) continue;
            // Handle "Vietnamese label: English text..." within a single sentence
            const colonIdx = pt.indexOf(': ');
            if (colonIdx > 8 && colonIdx < 160) {
              const pref = pt.slice(0, colonIdx + 1).trim();
              const suf = pt.slice(colonIdx + 2).trim();
              if (suf.length >= 18 && metadataEnricher?.isMostlyVietnamese?.(pref) && !metadataEnricher?.isMostlyVietnamese?.(suf)) {
                rebuilt.push(`${pref} ${await translateSubUnit(suf)}`);
                continue;
              }
            }
            if (metadataEnricher?.isMostlyVietnamese?.(pt)) {
              rebuilt.push(pt);
            } else {
              rebuilt.push(await translateSubUnit(pt));
            }
          }
          outParagraphs.push(rebuilt.join(' '));
          continue;
        }
      }

      outParagraphs.push(await translateSubUnit(trimmed));
    }

    const joined = outParagraphs.join('\n\n').trim() || raw;
    const result = (viProse?.polishVietnameseBookProse ? viProse.polishVietnameseBookProse(joined, { kind }) : joined) || joined;
    if (anyTranslated && !hadFailure) {
      this.cache[key] = result;
      this.scheduleSave();
    }

    return {
      ok: anyTranslated || !hadFailure,
      translated: result,
      cached: false,
      skipped: !anyTranslated && !hadFailure,
    };
  }
}

const defaultCachePath = path.join(__dirname, '..', 'data', 'translations-cache.json');
const defaultTranslator = new TranslatorService(defaultCachePath);

module.exports = {
  TranslatorService,
  defaultTranslator,
  translateToVi: (text, opts) => defaultTranslator.translateToVi(text, opts),
  splitParagraphIntoChunks,
};
