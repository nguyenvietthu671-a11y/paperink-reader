(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PaperInkMetadata = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const viProse =
    typeof module === 'object' && module.exports
      ? require('./vi-prose-polisher')
      : typeof globalThis !== 'undefined' && globalThis.PaperInkViProse
      ? globalThis.PaperInkViProse
      : null;

  function decodeEntities(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      // Strip invisible anti-DMCA / soft-hyphen / variation-selector format characters (e.g. Z-Lib obfuscated titles/authors)
      .replace(/[\u00ad\u034f\u061c\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isUnknownAuthor(a) {
    const t = String(a || '').trim().toLowerCase();
    return !t || t === 'unknown' || t === 'unknown author' || t === 'anonymous' || t === 'n/a' || t === 'none';
  }

  const NON_AUTHOR_CORP_RE =
    /\b(overdrive|inc\.?|llc|ltd\.?|corp\.?|publishing|publishers|publisher|imprint|penguin|random house|harpercollins|simon\s*&\s*schuster|macmillan|hachette(?:\s+audio)?|kensington|ballantine|flatiron|quill|calibre|epublibre|z-library|z-lib|oceanofpdf|anna[’']?s archive|gutenberg|amazon|audible|bolinda(?:\s+audio)?|recorded\s+books|brilliance(?:\s+audio)?|tantor|blackstone|axis\s+360|thorndike|3m\s+company|jefferson\s+mays?|george\s+guidall|david\s+soul|saskia\s+maarleveld)\b/i;

  const NON_AUTHOR_ROLE_RE =
    /\((?:translator|translation|translated by|narrator|editor|edited by|illustrator|illustrated by|foreword|introduction|afterword|compiler|biên dịch|người dịch|dịch giả|dịch|biên tập|minh họa|aut|author_?|novelist|fiction writer|freelance journalist)[^)]*\)/i;

  function normalizeSingleAuthor(raw) {
    let s = decodeEntities(String(raw || '')).trim();
    if (!s) return '';
    // Drop unparenthesized Vietnamese/Chinese translator or editor credit segments (e.g. "Nguyễn Vinh Chi dịch", "董辉 主编")
    if (/\s+(?:biên\s+dịch|người\s+dịch|dịch\s+giả|dịch)\s*$/i.test(s) || /主编\s*$/.test(s)) {
      return '';
    }
    // Skip pure translator/editor/illustrator credits when tagged in parens
    if (NON_AUTHOR_ROLE_RE.test(s)) {
      const strippedRole = s.replace(NON_AUTHOR_ROLE_RE, '').trim();
      // If original raw string explicitly marked THIS person as translator/editor (e.g. "Slin Jung (translator)", "Lan Young (dịch)"), drop them!
      if (/\((?:translator|translation|translated by|narrator|illustrator|editor|edited by|biên dịch|người dịch|dịch giả|dịch|biên tập|minh họa)\b/i.test(s)) {
        return '';
      }
      s = strippedRole;
    }
    if (NON_AUTHOR_CORP_RE.test(s)) return '';

    let n = s
      .replace(/\[[^\]]*\]/g, ' ') // Strip Anna's Archive "[Hanff, Helene]" duplicate bracket
      .replace(/\s+-\s+a\s+[a-z0-9\s'&.-]{3,38}\s+(?=[A-ZÀ-Ỹ][a-zà-ỹ]{2,}$)/i, ' ') // Strip Calibre mid-author series note e.g. "Jennifer - a Hope Street Church Stanley"
      .replace(/^\s*(?:by|as[_\s]+)\s*/i, '')
      .replace(/\s*\((?:author_?|aut|tác giả|novelist|fiction writer|freelance journalist)\)\s*/gi, '')
      .replace(/,?\s*\b(?:18|19|20)\d{2}\s*-\s*(?:(?:19|20)\d{2})?\b/g, '') // Strip catalog birth-death years like ", 1980-"
      .replace(/,?\s*\b(?:Ph\.?D\.?|M\.?D\.?)\b/gi, '')
      .replace(/^(?:Dr\.?|Ph\.?D\.?)\s+/i, '')
      .replace(/\s+etc\.?$/i, '')
      // Convert underscore initials like "S_ A_ Cosby" or "Noelle W_ Ihli" -> "S. A. Cosby", "Noelle W. Ihli"
      .replace(/\b([A-Z])_(?=\s|$|[A-Z]_)/g, '$1.')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!n || NON_AUTHOR_CORP_RE.test(n)) return '';
    if (/\s+(?:dịch|biên\s+dịch)\s*$/i.test(n)) return '';

    // Flip "Last, First" -> "First Last" when there is exactly one comma and no suffixes
    if (/^[^,]{2,34},\s*[^,]{2,34}$/.test(n) && !/\b(jr\.?|sr\.?|iii|ii|phd|md|inc\.?|ltd\.?)\b/i.test(n)) {
      const [last, first] = n.split(',').map((x) => x.trim());
      if (first && last && !/\d/.test(first) && !/\d/.test(last)) {
        n = `${first} ${last}`;
      }
    }
    // Expand compact two-letter uppercase initials at start of name: "AR Torre" -> "A. R. Torre", "JD Barker" -> "J. D. Barker"
    n = n.replace(/^([A-Z])([A-Z])\s+([A-Z][a-z]{2,})\b/, '$1. $2. $3');
    // Normalize dotted or spaced initials like "C.J. Sansom", "C.J Sansom", "M C Beaton" -> "C. J. Sansom", "M. C. Beaton"
    n = n.replace(/\b([A-Z])\.([A-Z])\./g, '$1. $2.');
    n = n.replace(/\b([A-Z])\.([A-Z])\b(?!\.)/g, '$1. $2.');
    n = n.replace(/^([A-Z])\.?\s+([A-Z])\.?\s+([A-Z][a-z]{2,})$/, '$1. $2. $3');
    // Expand 3-initial author like "J. S. A. Corey" or "James SA Corey" / "James S A Corey" -> "James S. A. Corey"
    n = n.replace(/^James\s+S\.?\s*A\.?\s+Corey$/i, 'James S. A. Corey');
    n = n.replace(/\s+/g, ' ').replace(/[-_,.]+$/, '').trim();
    // Canonicalize well-known author aliases & diacritics
    if (/^(?:j\.?\s*d\.?\s*robb|robb\s+j\.?\s*d\.?|as\s+j\.?\s*d\.?\s*robb)$/i.test(n)) return 'J. D. Robb';
    if (/^(?:l\.?\s*m\.?\s*montgomery|lucy\s+maud\s+montgomery)$/i.test(n)) return 'Lucy Maud Montgomery';
    if (/^(?:bren[eé]\s+brown)$/i.test(n)) return 'Brené Brown';
    if (/^(?:john\s+le\s*carr[eé])$/i.test(n)) return 'John le Carré';
    if (/^(?:ry[uū]\s+murakami)$/i.test(n)) return 'Ryu Murakami';
    if (/^(?:m\.?\s*c\.?m?\s*beaton|beaton\s+m\.?\s*c\.?|marion\s+chesney)$/i.test(n)) return 'M. C. Beaton';
    if (/^(?:gregg\s+andrew\s+hurwitz|gregg\s+hurwitz)$/i.test(n)) return 'Gregg Hurwitz';
    if (/^(?:gerald\s+brom|brom)$/i.test(n)) return 'Gerald Brom';
    if (/^(?:a\.?\s*r\.?\s*torre|alessandra\s+torre)$/i.test(n)) return 'A. R. Torre';
    if (/^(?:cho\s+chang[-\s]+in)$/i.test(n)) return 'Cho Chang-In';
    if (/^(?:caroline\s+criado[-\s]+perez)$/i.test(n)) return 'Caroline Criado-Perez';
    if (/^(?:david\s+baldacce)$/i.test(n)) return 'David Baldacci';
    if (/^(?:katty\s+brett)$/i.test(n)) return 'Katy Brent';
    if (/^(?:lara\s+dave)$/i.test(n)) return 'Laura Dave';
    if (/^(?:mia\s+p\.?\s*mananasala)$/i.test(n)) return 'Mia P. Manansala';
    if (/^(?:beaton\s*,?\s*m\.?(?:\s*c\.?m?)?)$/i.test(n)) return 'M. C. Beaton';
    if (/^(?:jacqueline\s+hapman)$/i.test(n)) return 'Jacqueline Harpman';
    if (/^(?:johnathon\s+haidt)$/i.test(n)) return 'Jonathan Haidt';
    if (n.length < 2 || /^\d+$/.test(n)) return '';
    return n;
  }

  function normalizeAuthor(raw) {
    if (!raw) return '';
    const items = Array.isArray(raw) ? raw : [String(raw)];
    const parts = [];
    for (const item of items) {
      let str = decodeEntities(String(item || ''))
        .replace(/\[[^\]]*\]/g, ' ')
        .trim();
      if (!str) continue;
      // Handle "Nora Roberts writing as J. D. Robb" or "Roberts, Nora & as_Robb, J_D_" -> "J. D. Robb"
      if (/\bas[_\s]+(?:robb[,\s]+j[._\s]*d|j[._\s]*d[._\s]*robb)\b/i.test(str)) {
        return 'J. D. Robb';
      }
      const penMatch = str.match(/\b(?:writing\s+as|pseudonym|aka|a\.k\.a\.)\s+(.+)$/i);
      if (penMatch && penMatch[1].trim().length >= 3) {
        str = penMatch[1].trim();
      }
      // Split multi-author strings carefully:
      // Split on ";", "&", " and ", OR ", " when NOT a single "Last, First" pair!
      const semiSplit = str.split(/\s*(?:;|&\s+(?=[A-ZÀ-Ỹa-z])|\band\b(?=\s+[A-ZÀ-Ỹ]))\s*/);
      for (const chunk of semiSplit) {
        const commaCount = (chunk.match(/,/g) || []).length;
        if (commaCount >= 2) {
          // Handle "Saini, Angela, 1980-" before splitting on commas
          const cleanedChunk = chunk.replace(/,\s*(?:18|19|20)\d{2}\s*-\s*(?:(?:19|20)\d{2})?\s*$/, '');
          if ((cleanedChunk.match(/,/g) || []).length === 1) {
            parts.push(cleanedChunk);
          } else {
            parts.push(...cleanedChunk.split(',').map((x) => x.trim()).filter(Boolean));
          }
        } else if (commaCount === 1) {
          const [a, b] = chunk.split(',').map((x) => x.trim());
          // Check if "First1 Last1, First2 Last2" (both sides have spaces or role parens!) vs "Last, First"
          if (
            NON_AUTHOR_ROLE_RE.test(b) ||
            NON_AUTHOR_CORP_RE.test(b) ||
            /\s+dịch$/i.test(b) ||
            a.toLowerCase() === b.toLowerCase() ||
            (a.includes(' ') && b.includes(' ') && !/^[A-Z]\.\s*[A-Z]\.$/.test(b))
          ) {
            parts.push(a, b);
          } else {
            parts.push(chunk);
          }
        } else {
          parts.push(chunk);
        }
      }
    }

    const out = [];
    const seen = new Set();
    for (const part of parts) {
      const clean = normalizeSingleAuthor(part);
      if (clean && !isUnknownAuthor(clean)) {
        const key = clean.toLowerCase().replace(/[^a-z0-9\u00c0-\u1eff]/g, '');
        if (!key || seen.has(key)) continue;
        // Deduplicate pseudonym/initial variant in same credit like "A. R. Torre, Alessandra Torre"
        const tokens = clean.split(/\s+/);
        const lastTok = tokens[tokens.length - 1]?.toLowerCase();
        const firstInit = tokens[0]?.charAt(0)?.toLowerCase();
        const dupIdx = out.findIndex((existing) => {
          const et = existing.split(/\s+/);
          return et[et.length - 1]?.toLowerCase() === lastTok && et[0]?.charAt(0)?.toLowerCase() === firstInit;
        });
        if (dupIdx !== -1) continue;
        seen.add(key);
        out.push(clean);
      }
    }
    // Collapse dual pseudonym or multi-author anthology credit when J. D. Robb is primary/present with Nora Roberts
    if (out.includes('J. D. Robb') && (out.some((x) => /^nora\s+roberts$/i.test(x)) || out[0] === 'J. D. Robb')) {
      return 'J. D. Robb';
    }
    return out.join(', ');
  }

  function romanToInt(str) {
    const s = String(str || '').trim().toUpperCase();
    if (!s || !/^[IVXL]+$/.test(s)) return null;
    const vals = { I: 1, V: 5, X: 10, L: 50 };
    let total = 0;
    for (let i = 0; i < s.length; i++) {
      const cur = vals[s[i]];
      const next = vals[s[i + 1]] || 0;
      if (!cur) return null;
      if (cur < next) total -= cur;
      else total += cur;
    }
    return total > 0 && total <= 50 ? total : null;
  }

  function parseNumberWord(token) {
    if (token == null) return null;
    const s = String(token).trim().toLowerCase().replace(/(st|nd|rd|th)$/i, '');
    if (!s) return null;
    if (/^(prequel|prologue|tiền truyện)$/i.test(s)) return 0.5;
    if (/^\d+(?:\.\d+)?$/.test(s)) {
      const num = parseFloat(s);
      return Number.isNaN(num) ? null : num;
    }
    const map = {
      zero: 0, không: 0,
      one: 1, first: 1, một: 1, nhất: 1, 'đầu tiên': 1, 'mở đầu': 1, 'thứ nhất': 1,
      two: 2, second: 2, hai: 2, nhì: 2, 'thứ hai': 2,
      three: 3, third: 3, ba: 3, 'thứ ba': 3,
      four: 4, fourth: 4, bốn: 4, tư: 4, 'thứ tư': 4, 'thứ bốn': 4,
      five: 5, fifth: 5, năm: 5, lăm: 5, 'thứ năm': 5,
      six: 6, sixth: 6, sáu: 6, 'thứ sáu': 6,
      seven: 7, seventh: 7, bảy: 7, 'thứ bảy': 7,
      eight: 8, eighth: 8, tám: 8, 'thứ tám': 8,
      nine: 9, ninth: 9, chín: 9, 'thứ chín': 9,
      ten: 10, tenth: 10, mười: 10, 'thứ mười': 10,
      eleven: 11, eleventh: 11,
      twelve: 12, twelfth: 12,
      thirteen: 13, thirteenth: 13,
      fourteen: 14, fourteenth: 14,
      fifteen: 15, fifteenth: 15,
      sixteen: 16, seventeenth: 17, eighteen: 18, nineteen: 19, twenty: 20,
    };
    if (map[s] !== undefined) return map[s];
    const roman = romanToInt(s);
    return roman != null ? roman : null;
  }

  function normalizePersonTokens(str) {
    return decodeEntities(String(str || ''))
      .toLowerCase()
      .replace(/[’']s\b/g, '')
      .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff\s]/gi, ' ')
      .split(/\s+/)
      .filter(Boolean);
  }

  function isSeriesSameAsAuthor(series, author) {
    if (!series || !author || isUnknownAuthor(author)) return false;
    const sClean = decodeEntities(String(series))
      .replace(/\b(bestselling|new york times|international|psychological|gripping|acclaimed|classic|thriller|mystery|novel|series|collection|works|books)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const sTokens = normalizePersonTokens(sClean);
    if (!sTokens.length) return true;
    const sJoined = sTokens.join('');

    const authorParts = String(author)
      .split(/[,;&]+|\band\b/i)
      .map((a) => normalizeSingleAuthor(a))
      .filter((a) => a && !isUnknownAuthor(a));

    // Also include whole normalized author string
    const fullNorm = normalizeAuthor(author);
    if (fullNorm) {
      for (const a of fullNorm.split(',').map((x) => x.trim()).filter(Boolean)) {
        if (!authorParts.includes(a)) authorParts.push(a);
      }
    }

    for (const a of authorParts) {
      const aTokens = normalizePersonTokens(a);
      if (!aTokens.length) continue;
      const aJoined = aTokens.join('');
      const aRevJoined = [...aTokens].reverse().join('');
      if (sJoined === aJoined || sJoined === aRevJoined) return true;
      // Same token set regardless of order (e.g. "Patterson James" vs "James Patterson")
      if (
        sTokens.length === aTokens.length &&
        sTokens.every((t) => aTokens.includes(t))
      ) {
        return true;
      }
    }
    return false;
  }

  function stripAuthorPrefixFromSeries(series, author) {
    if (!series || !author || isUnknownAuthor(author)) return series;
    let out = series;
    const authorList = normalizeAuthor(author)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const a of authorList) {
      const escaped = a
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        // Allow optional dot/space variations in initials (e.g. "J.D. Robb", "JD Robb", "J. D. Robb")
        .replace(/\\\. /g, '\\.?\\s*');
      out = out
        .replace(new RegExp(`^${escaped}(?:[’']s)?\\s+(?:bestselling\\s+|#?1\\s+new\\s+york\\s+times\\s+bestselling\\s+)?`, 'i'), '')
        .trim();
    }
    return out;
  }

  const IN_DEATH_VOLUMES = {
    'naked in death': 1,
    'glory in death': 2,
    'immortal in death': 3,
    'rapture in death': 4,
    'ceremony in death': 5,
    'vengeance in death': 6,
    'holiday in death': 7,
    'midnight in death': 7.5,
    'silent night': 7.52,
    'three in death': 7.55,
    'conspiracy in death': 8,
    'loyalty in death': 9,
    'witness in death': 10,
    'judgment in death': 11,
    'judgement in death': 11,
    'betrayal in death': 12,
    'interlude in death': 12.5,
    'out of this world': 12.52,
    'time of death': 12.55,
    'seduction in death': 13,
    'reunion in death': 14,
    'purity in death': 15,
    'portrait in death': 16,
    'imitation in death': 17,
    'remember when': 17.5,
    'big jack': 17.6,
    'divided in death': 18,
    'visions in death': 19,
    'survivor in death': 20,
    'origin in death': 21,
    'memory in death': 22,
    'haunted in death': 22.5,
    'bump in the night': 22.55,
    'born in death': 23,
    'innocent in death': 24,
    'eternity in death': 24.5,
    'dead of night': 24.55,
    'creation in death': 25,
    'strangers in death': 26,
    'salvation in death': 27,
    'ritual in death': 27.5,
    'suite 606': 27.55,
    'promises in death': 28,
    'kindred in death': 29,
    'missing in death': 29.5,
    'the lost': 29.55,
    'fantasy in death': 30,
    'indulgence in death': 31,
    'possession in death': 31.5,
    'the other side': 31.55,
    'treachery in death': 32,
    'new york to dallas': 33,
    'chaos in death': 33.5,
    'the unquiet': 33.55,
    'celebrity in death': 34,
    'delusion in death': 35,
    'calculated in death': 36,
    'thankless in death': 37,
    'taken in death': 37.5,
    'mirror mirror': 37.55,
    'concealed in death': 38,
    'festive in death': 39,
    'obsession in death': 40,
    'devoted in death': 41,
    'wonderment in death': 41.5,
    'down the rabbit hole': 41.55,
    'brotherhood in death': 42,
    'apprentice in death': 43,
    'echoes in death': 44,
    'secrets in death': 45,
    'dark in death': 46,
    'leverage in death': 47,
    'connections in death': 48,
    'vendetta in death': 49,
    'golden in death': 50,
    'shadows in death': 51,
    'faithless in death': 52,
    'forgotten in death': 53,
    'abandoned in death': 54,
    'desperation in death': 55,
    'encore in death': 56,
    'payback in death': 57,
    'random in death': 58,
    'passions in death': 59,
    'bonded in death': 60,
    'framed in death': 61,
    'stolen in death': 62,
    'fury in death': 63,
  };

  function toWordsTitleCase(key) {
    const small = new Set(['in', 'of', 'the', 'to', 'and', 'a', 'an', 'on', 'at', 'for']);
    return String(key || '')
      .split(' ')
      .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(' ');
  }

  function normalizeTitleLookupKey(title) {
    return decodeEntities(String(title || ''))
      .toLowerCase()
      .replace(/^[•·*\s]+/, '')
      .replace(/[đĐ]/g, 'd')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s*\([^)]*$/g, ' ')
      .replace(/\s*\[[^\]]*\]\s*/g, ' ')
      .replace(/^(?:the|a|an)\s+/i, '')
      .replace(/\s*[:\-–—_]+\s*(?:an?\s+|the\s+)?[\w\s'&-]{0,36}?(?:novel|novella|thriller|mystery|mysteries|story|book|retelling|romantasy|fantasy|romance|series|trilogy|duology|diaries).*$/i, '')
      .replace(/['’‘`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Curated Multi-Author Series & Sub-Series Bibliography Map
  // Entry format: normalizedTitleNoArticle -> [seriesName, seriesIndex, subSeriesName?, subSeriesIndex?]
  const CURATED_AUTHOR_SERIES_BOOKS = {
    'michael connelly': {
      'black echo': ['Harry Bosch Universe', 1, 'Harry Bosch', 1],
      'black ice': ['Harry Bosch Universe', 2, 'Harry Bosch', 2],
      'concrete blonde': ['Harry Bosch Universe', 3, 'Harry Bosch', 3],
      'last coyote': ['Harry Bosch Universe', 4, 'Harry Bosch', 4],
      'poet': ['Harry Bosch Universe', 5, 'Jack McEvoy', 1],
      'trunk music': ['Harry Bosch Universe', 6, 'Harry Bosch', 5],
      'blood work': ['Harry Bosch Universe', 7, 'Terry McCaleb & Cùng vũ trụ', 1],
      'angels flight': ['Harry Bosch Universe', 8, 'Harry Bosch', 6],
      'void moon': ['Harry Bosch Universe', 9, 'Terry McCaleb & Cùng vũ trụ', 2],
      'darkness more than night': ['Harry Bosch Universe', 10, 'Harry Bosch', 7],
      'city of bones': ['Harry Bosch Universe', 11, 'Harry Bosch', 8],
      'chasing the dime': ['Harry Bosch Universe', 12, 'Terry McCaleb & Cùng vũ trụ', 3],
      'lost light': ['Harry Bosch Universe', 13, 'Harry Bosch', 9],
      'narrows': ['Harry Bosch Universe', 14, 'Harry Bosch', 10],
      'closers': ['Harry Bosch Universe', 15, 'Harry Bosch', 11],
      'lincoln lawyer': ['Harry Bosch Universe', 16, 'The Lincoln Lawyer (Mickey Haller)', 1],
      'echo park': ['Harry Bosch Universe', 17, 'Harry Bosch', 12],
      'overlook': ['Harry Bosch Universe', 18, 'Harry Bosch', 13],
      'brass verdict': ['Harry Bosch Universe', 19, 'The Lincoln Lawyer (Mickey Haller)', 2],
      'scarecrow': ['Harry Bosch Universe', 20, 'Jack McEvoy', 2],
      '9 dragons': ['Harry Bosch Universe', 21, 'Harry Bosch', 14],
      'harry bosch 14 9 dragons': ['Harry Bosch Universe', 21, 'Harry Bosch', 14],
      'nine dragons': ['Harry Bosch Universe', 21, 'Harry Bosch', 14],
      'reversal': ['Harry Bosch Universe', 22, 'The Lincoln Lawyer (Mickey Haller)', 3],
      'fifth witness': ['Harry Bosch Universe', 23, 'The Lincoln Lawyer (Mickey Haller)', 4],
      'angle of investigation': ['Harry Bosch Universe', 23.5, 'Harry Bosch', 14.5],
      'drop': ['Harry Bosch Universe', 24, 'Harry Bosch', 15],
      'blue on black': ['Harry Bosch Universe', 24.5, 'Harry Bosch', 15.5],
      'black box': ['Harry Bosch Universe', 25, 'Harry Bosch', 16],
      'switchblade': ['Harry Bosch Universe', 25.5, 'Harry Bosch', 16.5],
      'gods of guilt': ['Harry Bosch Universe', 26, 'The Lincoln Lawyer (Mickey Haller)', 5],
      'burning room': ['Harry Bosch Universe', 27, 'Harry Bosch', 17],
      'brandhaard': ['Harry Bosch Universe', 27, 'Harry Bosch', 17],
      'crossing': ['Harry Bosch Universe', 28, 'Harry Bosch', 18],
      'wrong side of goodbye': ['Harry Bosch Universe', 29, 'Harry Bosch', 19],
      'late show': ['Harry Bosch Universe', 30, 'Renée Ballard', 1],
      'two kinds of truth': ['Harry Bosch Universe', 31, 'Harry Bosch', 20],
      'dark sacred night': ['Harry Bosch Universe', 32, 'Renée Ballard', 2],
      'night fire': ['Harry Bosch Universe', 33, 'Renée Ballard', 3],
      'fair warning': ['Harry Bosch Universe', 34, 'Jack McEvoy', 3],
      'law of innocence': ['Harry Bosch Universe', 35, 'The Lincoln Lawyer (Mickey Haller)', 6],
      'dark hours': ['Harry Bosch Universe', 36, 'Renée Ballard', 4],
      'desert star': ['Harry Bosch Universe', 37, 'Renée Ballard', 5],
      'resurrection walk': ['Harry Bosch Universe', 38, 'The Lincoln Lawyer (Mickey Haller)', 7],
      'waiting': ['Harry Bosch Universe', 39, 'Renée Ballard', 6],
      'proving ground': ['Harry Bosch Universe', 40, 'The Lincoln Lawyer (Mickey Haller)', 8],
      'nightshade': ['Detective Stilwell', 1],
      'ironwood': ['Detective Stilwell', 2],
    },
    'christopher ruocchio': {
      'empire of silence': ['Sun Eater', 1, 'Mạch truyện chính · Sun Eater', 1],
      'lesser devil': ['Sun Eater', 1.5, 'Ngoại truyện · Sun Eater', 1.5],
      'tales of the sun eater vol 1': ['Sun Eater', 1.6, 'Tales of the Sun Eater', 1],
      'howling dark': ['Sun Eater', 2, 'Mạch truyện chính · Sun Eater', 2],
      'queen amid ashes': ['Sun Eater', 2.5, 'Ngoại truyện · Sun Eater', 2.5],
      'demon in white': ['Sun Eater', 3, 'Mạch truyện chính · Sun Eater', 3],
      'dregs of empire': ['Sun Eater', 3.5, 'Ngoại truyện · Sun Eater', 3.5],
      'kingdoms of death': ['Sun Eater', 4, 'Mạch truyện chính · Sun Eater', 4],
      'tales of the sun eater vol 2': ['Sun Eater', 4.3, 'Tales of the Sun Eater', 2],
      'sun eater 4 3 tales of the sun eater vol 2': ['Sun Eater', 4.3, 'Tales of the Sun Eater', 2],
      'ashes of man': ['Sun Eater', 5, 'Mạch truyện chính · Sun Eater', 5],
      'tales of the sun eater vol 3': ['Sun Eater', 5.1, 'Tales of the Sun Eater', 3],
      'sun eater 5 1 tales of the sun eater vol 3': ['Sun Eater', 5.1, 'Tales of the Sun Eater', 3],
      'fangs of oannos': ['Sun Eater', 5.6, 'Ngoại truyện · Sun Eater', 5.6],
      'disquiet gods': ['Sun Eater', 6, 'Mạch truyện chính · Sun Eater', 6],
      'tales of the sun eater vol 4': ['Sun Eater', 6.5, 'Tales of the Sun Eater', 4],
      'shadows upon time': ['Sun Eater', 7, 'Mạch truyện chính · Sun Eater', 7],
    },
    'jonathan maberry': {
      'countdown': ['Joe Ledger', 0.5, 'Ngoại truyện & Tuyển tập · Joe Ledger', 0.5],
      'patient zero': ['Joe Ledger', 1, 'Mạch truyện chính · Joe Ledger', 1],
      'zero tolerance': ['Joe Ledger', 1.1, 'Ngoại truyện & Tuyển tập · Joe Ledger', 1.1],
      'material witness': ['Joe Ledger', 1.2, 'Ngoại truyện & Tuyển tập · Joe Ledger', 1.2],
      'deep dark': ['Joe Ledger', 1.3, 'Ngoại truyện & Tuyển tập · Joe Ledger', 1.3],
      'dragon factory': ['Joe Ledger', 2, 'Mạch truyện chính · Joe Ledger', 2],
      'king of plagues': ['Joe Ledger', 3, 'Mạch truyện chính · Joe Ledger', 3],
      'assassins code': ['Joe Ledger', 4, 'Mạch truyện chính · Joe Ledger', 4],
      'extinction machine': ['Joe Ledger', 5, 'Mạch truyện chính · Joe Ledger', 5],
      'joe ledger special ops': ['Joe Ledger', 5.5, 'Ngoại truyện & Tuyển tập · Joe Ledger', 5.5],
      'special ops': ['Joe Ledger', 5.5, 'Ngoại truyện & Tuyển tập · Joe Ledger', 5.5],
      'borrowed power': ['Joe Ledger', 5.6, 'Ngoại truyện & Tuyển tập · Joe Ledger', 5.6],
      'code zero': ['Joe Ledger', 6, 'Mạch truyện chính · Joe Ledger', 6],
      'predator one': ['Joe Ledger', 7, 'Mạch truyện chính · Joe Ledger', 7],
      'kill switch': ['Joe Ledger', 8, 'Mạch truyện chính · Joe Ledger', 8],
      'dogs of war': ['Joe Ledger', 9, 'Mạch truyện chính · Joe Ledger', 9],
      'joe ledger unstoppable': ['Joe Ledger', 9.5, 'Ngoại truyện & Tuyển tập · Joe Ledger', 9.5],
      'joe ledger secret missions volume one and two': ['Joe Ledger', 9.6, 'Ngoại truyện & Tuyển tập · Joe Ledger', 9.6],
      'deep silence': ['Joe Ledger', 10, 'Mạch truyện chính · Joe Ledger', 10],
      'rage': ['Joe Ledger', 11, 'Rogue Team International', 1],
      'relentless': ['Joe Ledger', 12, 'Rogue Team International', 2],
      'long past midnight 1 relentless': ['Joe Ledger', 12, 'Rogue Team International', 2],
      'burn to shine': ['Joe Ledger', 13, 'Rogue Team International', 3],
    },
    'brent weeks': {
      'perfect shadow': ['Night Angel', 0.5, 'Night Angel Trilogy', 0.5],
      'way of shadows': ['Night Angel', 1, 'Night Angel Trilogy', 1],
      'shadows edge': ['Night Angel', 2, 'Night Angel Trilogy', 2],
      'beyond the shadows': ['Night Angel', 3, 'Night Angel Trilogy', 3],
      'night angel nemesis': ['Night Angel', 4, 'The Kylar Chronicles', 1],
    },
    'stieg larsson': {
      'girl with the dragon tattoo': ['Millennium', 1, 'Bộ ba gốc · Stieg Larsson', 1],
      'girl who played with fire': ['Millennium', 2, 'Bộ ba gốc · Stieg Larsson', 2],
      'girl who kicked the hornets nest': ['Millennium', 3, 'Bộ ba gốc · Stieg Larsson', 3],
      'girl who takes an eye for an eye': ['Millennium', 5, 'Phần tiếp theo · David Lagercrantz', 2],
    },
    'david lagercrantz': {
      'girl in the spiders web': ['Millennium', 4, 'Phần tiếp theo · David Lagercrantz', 1],
      'girl who takes an eye for an eye': ['Millennium', 5, 'Phần tiếp theo · David Lagercrantz', 2],
      'girl who lived twice': ['Millennium', 6, 'Phần tiếp theo · David Lagercrantz', 3],
    },
    'karin smirnoff': {
      'girl in the eagles talons': ['Millennium', 7, 'Phần tiếp theo · Karin Smirnoff', 1],
      'girl with ice in her veins': ['Millennium', 8, 'Phần tiếp theo · Karin Smirnoff', 2],
      'millennium 8 the girl with ice in her veins': ['Millennium', 8, 'Phần tiếp theo · Karin Smirnoff', 2],
    },
    'louise penny': {
      'still life': ['Chief Inspector Armand Gamache', 1],
      'fatal grace': ['Chief Inspector Armand Gamache', 2],
      'dead cold': ['Chief Inspector Armand Gamache', 2],
      'cruelest month': ['Chief Inspector Armand Gamache', 3],
      'rule against murder': ['Chief Inspector Armand Gamache', 4],
      'brutal telling': ['Chief Inspector Armand Gamache', 5],
      'bury your dead': ['Chief Inspector Armand Gamache', 6],
      'hangman': ['Chief Inspector Armand Gamache', 6.5],
      'trick of the light': ['Chief Inspector Armand Gamache', 7],
      'beautiful mystery': ['Chief Inspector Armand Gamache', 8],
      'how the light gets in': ['Chief Inspector Armand Gamache', 9],
      'long way home': ['Chief Inspector Armand Gamache', 10],
      'nature of the beast': ['Chief Inspector Armand Gamache', 11],
      'great reckoning': ['Chief Inspector Armand Gamache', 12],
      'glass houses': ['Chief Inspector Armand Gamache', 13],
      'kingdom of the blind': ['Chief Inspector Armand Gamache', 14],
      'better man': ['Chief Inspector Armand Gamache', 15],
      'all the devils are here': ['Chief Inspector Armand Gamache', 16],
      'madness of crowds': ['Chief Inspector Armand Gamache', 17],
      'world of curiosities': ['Chief Inspector Armand Gamache', 18],
      'grey wolf': ['Chief Inspector Armand Gamache', 19],
      'miss wolcotts ghost': ['Chief Inspector Armand Gamache', 19.5],
      'black wolf': ['Chief Inspector Armand Gamache', 20],
    },
    'martha wells': {
      'compulsory': ['The Murderbot Diaries', 0.5],
      'all systems red': ['The Murderbot Diaries', 1],
      'artificial condition': ['The Murderbot Diaries', 2],
      'rogue protocol': ['The Murderbot Diaries', 3],
      'exit strategy': ['The Murderbot Diaries', 4],
      'home habitat range niche territory': ['The Murderbot Diaries', 4.5],
      'home': ['The Murderbot Diaries', 4.5],
      'network effect': ['The Murderbot Diaries', 5],
      'fugitive telemetry': ['The Murderbot Diaries', 6],
      'system collapse': ['The Murderbot Diaries', 7],
      'rapport friendship solidarity communion empathy': ['The Murderbot Diaries', 7.5],
      'rapport': ['The Murderbot Diaries', 7.5],
      'platform decay': ['The Murderbot Diaries', 8],
    },
    'james s a corey': {
      'drive': ['The Expanse', 0.1, 'Ngoại truyện · The Expanse', 0.1],
      'churn': ['The Expanse', 0.3, 'Ngoại truyện · The Expanse', 0.3],
      'butcher of anderson station': ['The Expanse', 0.5, 'Ngoại truyện · The Expanse', 0.5],
      'leviathan wakes': ['The Expanse', 1, 'Mạch truyện chính · The Expanse', 1],
      'calibans war': ['The Expanse', 2, 'Mạch truyện chính · The Expanse', 2],
      'gods of risk': ['The Expanse', 2.5, 'Ngoại truyện · The Expanse', 2.5],
      'abaddons gate': ['The Expanse', 3, 'Mạch truyện chính · The Expanse', 3],
      'cibola burn': ['The Expanse', 4, 'Mạch truyện chính · The Expanse', 4],
      'nemesis games': ['The Expanse', 5, 'Mạch truyện chính · The Expanse', 5],
      'vital abyss': ['The Expanse', 5.5, 'Ngoại truyện · The Expanse', 5.5],
      'babylons ashes': ['The Expanse', 6, 'Mạch truyện chính · The Expanse', 6],
      'strange dogs': ['The Expanse', 6.5, 'Ngoại truyện · The Expanse', 6.5],
      'persepolis rising': ['The Expanse', 7, 'Mạch truyện chính · The Expanse', 7],
      'tiamats wrath': ['The Expanse', 8, 'Mạch truyện chính · The Expanse', 8],
      'auberon': ['The Expanse', 8.5, 'Ngoại truyện · The Expanse', 8.5],
      'leviathan falls': ['The Expanse', 9, 'Mạch truyện chính · The Expanse', 9],
      'sins of our fathers': ['The Expanse', 9.5, 'Ngoại truyện · The Expanse', 9.5],
    },
    'richard osman': {
      'thursday murder club': ['The Thursday Murder Club', 1],
      'man who died twice': ['The Thursday Murder Club', 2],
      'bullet that missed': ['The Thursday Murder Club', 3],
      'last devil to die': ['The Thursday Murder Club', 4],
      'impossible fortune': ['The Thursday Murder Club', 5],
      'we solve murders': ['We Solve Murders', 1],
      'we chase shadows': ['We Solve Murders', 2],
    },
    'robert galbraith': {
      'cuckoos calling': ['Cormoran Strike', 1],
      'silkworm': ['Cormoran Strike', 2],
      'career of evil': ['Cormoran Strike', 3],
      'lethal white': ['Cormoran Strike', 4],
      'troubled blood': ['Cormoran Strike', 5],
      'ink black heart': ['Cormoran Strike', 6],
      'running grave': ['Cormoran Strike', 7],
      'hallmarked man': ['Cormoran Strike', 8],
    },
    'karin slaughter': {
      'triptych': ['Will Trent', 1],
      'fractured': ['Will Trent', 2],
      'undone': ['Will Trent', 3],
      'genesis': ['Will Trent', 3],
      'broken': ['Will Trent', 4],
      'fallen': ['Will Trent', 5],
      'snatched': ['Will Trent', 5.5],
      'criminal': ['Will Trent', 6],
      'busted': ['Will Trent', 6.5],
      'unseen': ['Will Trent', 7],
      'kept woman': ['Will Trent', 8],
      'last widow': ['Will Trent', 9],
      'silent wife': ['Will Trent', 10],
      'after that night': ['Will Trent', 11],
      'this is why we lied': ['Will Trent', 12],
      'we are all guilty here': ['North Falls', 1],
      'secrets we hide': ['North Falls', 2],
    },
    'c j box': {
      'open season': ['Joe Pickett', 1],
      'savage run': ['Joe Pickett', 2],
      'winterkill': ['Joe Pickett', 3],
      'trophy hunt': ['Joe Pickett', 4],
      'dull knife': ['Joe Pickett', 4.5],
      'out of range': ['Joe Pickett', 5],
      'in plain sight': ['Joe Pickett', 6],
      'free fire': ['Joe Pickett', 7],
      'blood trail': ['Joe Pickett', 8],
      'below zero': ['Joe Pickett', 9],
      'nowhere to run': ['Joe Pickett', 10],
      'cold wind': ['Joe Pickett', 11],
      'master falconer': ['Joe Pickett', 12.5],
      'dark sky': ['Joe Pickett', 21],
    },
    'jeffrey archer': {
      'nothing ventured': ['William Warwick', 1],
      'hidden in plain sight': ['William Warwick', 2],
      'turn a blind eye': ['William Warwick', 3],
      'over my dead body': ['William Warwick', 4],
      'next in line': ['William Warwick', 5],
      'traitors gate': ['William Warwick', 6],
      'eye for an eye': ['William Warwick', 7],
      'end game': ['William Warwick', 8],
    },
    'jack carr': {
      'terminal list': ['The Terminal List', 1],
      'true believer': ['The Terminal List', 2],
      'savage son': ['The Terminal List', 3],
      'devils hand': ['The Terminal List', 4],
      'in the blood': ['The Terminal List', 5],
      'only the dead': ['The Terminal List', 6],
      'red sky mourning': ['The Terminal List', 7],
      'cry havoc': ['The Terminal List', 0.5],
    },
    'mia p manansala': {
      'arsenic and adobo': ["Tita Rosie's Kitchen Mystery", 1],
      'homicide and halo halo': ["Tita Rosie's Kitchen Mystery", 2],
      'blackmail and bibingka': ["Tita Rosie's Kitchen Mystery", 3],
      'murder and mamon': ["Tita Rosie's Kitchen Mystery", 4],
      'guilt and ginataan': ["Tita Rosie's Kitchen Mystery", 5],
      'death and dinuguan': ["Tita Rosie's Kitchen Mystery", 6],
    },
    'ellie alexander': {
      'meet your baker': ['Bakeshop', 1],
      'batter of life and death': ['Bakeshop', 2],
      'on thin icing': ['Bakeshop', 3],
      'caught bread handed': ['Bakeshop', 4],
      'fudge and jury': ['Bakeshop', 5],
      'crime of passion fruit': ['Bakeshop', 6],
      'another one bites the crust': ['Bakeshop', 7],
      'till death do us tart': ['Bakeshop', 8],
      'live and let pie': ['Bakeshop', 9],
      'chilled to the cone': ['Bakeshop', 12],
      'whisking hour': ['Bakeshop', 13],
      'brunch with death': ['Bakeshop', 13.5],
      'bake borrow and steal': ['Bakeshop', 14],
      'donut disturb': ['Bakeshop', 15],
      'muffin but the truth': ['Bakeshop', 16],
      'catch me if you candy': ['Bakeshop', 17],
      'smoking bun': ['Bakeshop', 18],
      'sticks and scones': ['Bakeshop', 19],
      'body in the bookstore': ['Secret Bookcase', 1],
      'murder at the movies': ['Secret Bookcase', 2],
      'death at the dinner party': ['Secret Bookcase', 3],
      'holiday homicide': ['Secret Bookcase', 4],
      'victim at valentines': ['Secret Bookcase', 5],
      'body at the book fair': ['Secret Bookcase', 6],
      'murder at the mansion': ['Secret Bookcase', 7],
      'murder at midnight': ['Secret Bookcase', 8],
      'very novel murder': ['Novel Detectives', 1],
      'death in the dark': ['Novel Detectives', 2],
    },
    'm c beaton': {
      'agathas first case': ['Agatha Raisin', 0.5],
      'agatha raisin omnibus': ['Agatha Raisin', 1],
      'blood of an englishman': ['Agatha Raisin', 21.5],
      'as the pig turns': ['Agatha Raisin', 22],
      'agatha raisin as the pig turns': ['Agatha Raisin', 22],
      'hiss and hers': ['Agatha Raisin', 23],
      'christmas crumble': ['Agatha Raisin', 23.5],
      'something borrowed someone dead': ['Agatha Raisin', 24],
      'beating about the bush': ['Agatha Raisin', 25],
      'dishing the dirt': ['Agatha Raisin', 26],
      'pushing up daisies': ['Agatha Raisin', 27],
      'witches tree': ['Agatha Raisin', 28],
      'dead ringer': ['Agatha Raisin', 29],
      'devils delight': ['Agatha Raisin', 30],
      'hot to trot': ['Agatha Raisin', 31],
      'dead on target': ['Agatha Raisin', 32],
      'down the hatch': ['Agatha Raisin', 33],
      'killing time': ['Agatha Raisin', 34],
      'sugar and spite': ['Agatha Raisin', 35],
    },
    'ellery adams': {
      'secret book and scone society': ['Secret, Book, & Scone Society', 1],
      'whispered word': ['Secret, Book, & Scone Society', 2],
      'book of candlelight': ['Secret, Book, & Scone Society', 3],
      'inkstained cloak': ['Secret, Book, & Scone Society', 4],
      'vanishing type': ['Secret, Book, & Scone Society', 5],
      'paper cuts': ['Secret, Book, & Scone Society', 6],
      'little lost library': ['Secret, Book, & Scone Society', 7],
      'liars book club': ['Secret, Book, & Scone Society', 8],
      'tattered cover': ['Secret, Book, & Scone Society', 9],
      'path of the crooked': ['Hope Street Church', 1],
      'way of the wicked': ['Hope Street Church', 2],
      'way of the guilty': ['Hope Street Church', 3],
      'root of all evil': ['Hope Street Church', 4],
      'harbor of deceit': ['Hope Street Church', 5],
      'fate of the fallen': ['Hope Street Church', 5],
      'deeds of the deceitful': ['Hope Street Church', 6],
      'methods of malice': ['Hope Street Church', 7],
    },
    'jennifer stanley': {
      'path of the crooked': ['Hope Street Church', 1],
      'way of the wicked': ['Hope Street Church', 2],
      'way of the guilty': ['Hope Street Church', 3],
      'stirring up strife': ['Hope Street Church', 0.5],
    },
    'tessonja odette': {
      'curse of the wolf king': ['Entangled with Fae', 1],
      'heart of the raven prince': ['Entangled with Fae', 2],
      'dream so wicked': ['Entangled with Fae', 3],
      'kiss of the selkie': ['Entangled with Fae', 4],
      'taste of poison': ['Entangled with Fae', 4.5],
      'to rule a fae throne': ['Entangled with Fae', 5],
      'heart of thorns': ['Fae of Flame and Thorns', 1],
      'fate of flame': ['Fae of Flame and Thorns', 2],
    },
    'harlan coben': {
      'fool me once': ['Sami Kierce', 1],
      'nobodys fool': ['Sami Kierce', 2],
      'boy from the woods': ['Wilde', 1],
      'match': ['Wilde', 2],
    },
    'tana french': {
      'in the woods': ['Dublin Murder Squad', 1],
      'likeness': ['Dublin Murder Squad', 2],
      'faithful place': ['Dublin Murder Squad', 3],
      'broken harbor': ['Dublin Murder Squad', 4],
      'secret place': ['Dublin Murder Squad', 5],
      'trespasser': ['Dublin Murder Squad', 6],
      'searcher': ['Cal Hooper', 1],
      'hunter': ['Cal Hooper', 2],
      'keeper': ['Cal Hooper', 3],
    },
    'jane harper': {
      'dry': ['Aaron Falk', 1],
      'force of nature': ['Aaron Falk', 2],
      'exiles': ['Aaron Falk', 3],
    },
    'joe ide': {
      'iq': ['IQ', 1],
      'righteous': ['IQ', 2],
      'wrecked': ['IQ', 3],
      'hi five': ['IQ', 4],
      'smoke': ['IQ', 5],
    },
    'katharine schellman': {
      'body in the garden': ['Lily Adler', 1],
      'silence in the library': ['Lily Adler', 2],
      'death at the manor': ['Lily Adler', 3],
      'murder at midnight': ['Lily Adler', 4],
      'scandal in mayfair': ['Lily Adler', 5],
    },
    'lucy maud montgomery': {
      'anne toc do duoi chai nha xanh': ['Anne Tóc Đỏ (Anne of Green Gables)', 1],
      'anne of green gables': ['Anne Tóc Đỏ (Anne of Green Gables)', 1],
      'anne toc do lang avonlea': ['Anne Tóc Đỏ (Anne of Green Gables)', 2],
      'anne of avonlea': ['Anne Tóc Đỏ (Anne of Green Gables)', 2],
      'anne toc do o dao hoang tu edward': ['Anne Tóc Đỏ (Anne of Green Gables)', 3],
      'anne of the island': ['Anne Tóc Đỏ (Anne of Green Gables)', 3],
      'anne toc do duoi mai nha bach duong': ['Anne Tóc Đỏ (Anne of Green Gables)', 4],
      'anne of windy poplars': ['Anne Tóc Đỏ (Anne of Green Gables)', 4],
      'anne toc do va ngoi nha mo uoc': ['Anne Tóc Đỏ (Anne of Green Gables)', 5],
      'annes house of dreams': ['Anne Tóc Đỏ (Anne of Green Gables)', 5],
    },
    'robert thorogood': {
      'marlow murder club': ['The Marlow Murder Club', 1],
      'death comes to marlow': ['The Marlow Murder Club', 2],
      'queen of poisons': ['The Marlow Murder Club', 3],
      'murder on the marlow belle': ['The Marlow Murder Club', 4],
      'death knocks twice': ['The Marlow Murder Club', 5],
    },
    'steph broadribb': {
      'death in the sunshine': ['The Retired Detectives Club', 1],
      'death at paradise palms': ['The Retired Detectives Club', 2],
      'death on the beach': ['The Retired Detectives Club', 3],
      'deep blue trouble': ['Lori Anderson', 0.5],
    },
    't kingfisher': {
      'what moves the dead': ['Sworn Soldier', 1],
      'what feasts at night': ['Sworn Soldier', 2],
      'what stalks the deep': ['Sworn Soldier', 3],
    },
    'adrian tchaikovsky': {
      'shards of earth': ['The Final Architecture', 1],
      'eyes of the void': ['The Final Architecture', 2],
      'lords of uncreation': ['The Final Architecture', 3],
    },
    'anthony horowitz': {
      'word is murder': ['Hawthorne & Horowitz', 1],
      'sentence is death': ['Hawthorne & Horowitz', 2],
      'line to kill': ['Hawthorne & Horowitz', 3],
      'twist of a knife': ['Hawthorne & Horowitz', 4],
      'close to death': ['Hawthorne & Horowitz', 5],
      'anthony horowitz detective daniel hawthorne 3 books collection': ['Hawthorne & Horowitz', 0.5],
      'magpie murders': ['Susan Ryeland', 1],
      'moonflower murders': ['Susan Ryeland', 2],
      'marble hall murders': ['Susan Ryeland', 3],
    },
    'e lockhart': {
      'family of liars': ['We Were Liars', 0.5],
      'we were liars': ['We Were Liars', 1],
      'we fell apart': ['We Were Liars', 2],
    },
    'emily hauser': {
      'for the most beautiful': ['Golden Apple Trilogy', 1],
      'for the winner': ['Golden Apple Trilogy', 2],
      'for the immortal': ['Golden Apple Trilogy', 3],
    },
    'hisashi kashiwai': {
      'kamogawa food detectives': ['Kamogawa Food Detectives', 1],
      'restaurant of lost recipes': ['Kamogawa Food Detectives', 2],
      'menu of happiness': ['Kamogawa Food Detectives', 3],
    },
    'jo walton': {
      'just city': ['Thessaly', 1],
      'philosopher kings': ['Thessaly', 2],
      'necessity': ['Thessaly', 3],
    },
    'karen m mcmanus': {
      'one of us is lying': ['One of Us Is Lying', 1],
      'one of us is next': ['One of Us Is Lying', 2],
      'one of us is back': ['One of Us Is Lying', 3],
      'one of us 03 one of us is back': ['One of Us Is Lying', 3],
    },
    'katy brent': {
      'how to kill men and get away with it': ['How to Kill Men', 1],
      'i bet youd look good in a coffin': ['How to Kill Men', 2],
    },
    'leonie swann': {
      'three bags full': ['Miss Maple', 1],
      'garou': ['Miss Maple', 2],
      'big bad wool': ['Miss Maple', 2],
      'sunset years of agnes sharp': ['Agnes Sharp', 1],
      'agnes sharp and the wedding to die for': ['Agnes Sharp', 2],
    },
    'linsey miller': {
      'prince of song sea': ['Disney Villains: Princes', 1],
      'prince of glass midnight': ['Disney Villains: Princes', 2],
      'prince of thorns nightmares': ['Disney Villains: Princes', 3],
    },
    'lynne truss': {
      'shot in the dark': ['Constable Twitten', 1],
      'man that got away': ['Constable Twitten', 2],
      'murder by milk bottle': ['Constable Twitten', 3],
      'psycho by the sea': ['Constable Twitten', 4],
    },
    'serena valentino': {
      'never never': ['Disney Villains', 9],
      'fate and fire': ['Disney Villains', 10],
      'heartbroken': ['Disney Villains', 11],
    },
    'v e schwab': {
      'extraordinary': ['Villains', 0.5],
      'v e schwabs extraordinary 0': ['Villains', 0.5],
      'vicious': ['Villains', 1],
      'villains series vicious vengeful warm up': ['Villains', 1],
      'vengeful': ['Villains', 2],
      'victorious': ['Villains', 3],
    },
    'alexandria warwick': {
      'north wind': ['The Four Winds', 1],
      'west wind': ['The Four Winds', 2],
      'south wind': ['The Four Winds', 3],
      'east wind': ['The Four Winds', 4],
    },
    'audrey j cole': {
      'first hunt': ['The Hunt', 1],
      'last hunt': ['The Hunt', 2],
      'final hunt': ['The Hunt', 3],
    },
    'jessie mihalik': {
      'hunt the stars': ["Starlight's Shadow", 1],
      'eclipse the moon': ["Starlight's Shadow", 2],
      'honor and shadows': ["Starlight's Shadow", 2.5],
      'capture the sun': ["Starlight's Shadow", 3],
    },
    'elle cosimano': {
      'finlay donovan is killing it': ['Finlay Donovan', 1],
      'finlay donovan 01 finlay donovan is killing it': ['Finlay Donovan', 1],
      'finlay donovan knocks em dead': ['Finlay Donovan', 2],
      'finlay donovan jumps the gun': ['Finlay Donovan', 3],
      'veronica ruiz breaks the bank': ['Finlay Donovan', 3.5],
      'finlay donovan rolls the dice': ['Finlay Donovan', 4],
      'finlay donovan digs her own grave': ['Finlay Donovan', 5],
      'finlay donovan crosses the line': ['Finlay Donovan', 6],
    },
    'david baldacci': {
      'memory man': ['Amos Decker', 1],
      'last mile': ['Amos Decker', 2],
      'fix': ['Amos Decker', 3],
      'fallen': ['Amos Decker', 4],
      'redemption': ['Amos Decker', 5],
      'walk the wire': ['Amos Decker', 6],
      'long shadows': ['Amos Decker', 7],
      'nash falls': ['Walter Nash', 1],
    },
    'ian moore': {
      'death and croissants': ['Follet Valley', 1],
      'death and fromage': ['Follet Valley', 2],
      'death at the chateau': ['Follet Valley', 3],
      'death and papa noel': ['Follet Valley', 3.5],
      'death and boules': ['Follet Valley', 4],
      'death in le jardin': ['Follet Valley', 5],
      'death and deja vu': ['Follet Valley', 6],
    },
    'katee robert': {
      'desperate measures': ['Wicked Villains', 1],
      'learn my lesson': ['Wicked Villains', 2],
      'worthy opponent': ['Wicked Villains', 3],
      'wicked villain shorts': ['Wicked Villains', 3.5],
      'queen takes rose': ['Wicked Villains', 6],
      'sea witch': ['Wicked Villains', 5],
    },
    'greg iles': {
      'quiet game': ['Penn Cage', 1],
      'turning angel': ['Penn Cage', 2],
      'devils punchbowl': ['Penn Cage', 3],
      'death factory': ['Penn Cage', 3.5],
      'natchez burning': ['Penn Cage', 4],
      'bone tree': ['Penn Cage', 5],
      'mississippi blood': ['Penn Cage', 6],
      'southern man': ['Penn Cage', 7],
    },
    'jesse q sutanto': {
      'vera wongs unsolicited advice for murderers': ['Vera Wong', 1],
      'vera wongs guide to snooping': ['Vera Wong', 2],
    },
    'deanna raybourn': {
      'curious beginning': ['Veronica Speedwell', 1],
      'perilous undertaking': ['Veronica Speedwell', 2],
      'treacherous curse': ['Veronica Speedwell', 3],
      'dangerous collaboration': ['Veronica Speedwell', 4],
      'murderous relation': ['Veronica Speedwell', 5],
      'unexpected peril': ['Veronica Speedwell', 6],
      'impossible impostor': ['Veronica Speedwell', 7],
      'sinister revenge': ['Veronica Speedwell', 8],
      'grave robbery': ['Veronica Speedwell', 9],
      'grim inheritance': ['Veronica Speedwell', 10],
      'killers of a certain age': ['Killers of a Certain Age', 1],
      'kills well with others': ['Killers of a Certain Age', 2],
    },
    'sujata massey': {
      'widows of malabar hill': ['Perveen Mistry', 1],
      'satapur moonstone': ['Perveen Mistry', 2],
      'bombay prince': ['Perveen Mistry', 3],
      'mistress of bhatia house': ['Perveen Mistry', 4],
      'star from calcutta': ['Perveen Mistry', 5],
    },
    'arkady martine': {
      'memory called empire': ['Teixcalaan', 1],
      'desolation called peace': ['Teixcalaan', 2],
    },
    'andrea stewart': {
      'bone shard daughter': ['The Drowning Empire', 1],
      'bone shard emperor': ['The Drowning Empire', 2],
      'bone shard war': ['The Drowning Empire', 3],
    },
    'amanda foody': {
      'all of us villains': ['All of Us Villains', 1],
      'all of our demise': ['All of Us Villains', 2],
    },
    'hank green': {
      'absolutely remarkable thing': ['The Carls', 1],
      'beautifully foolish endeavor': ['The Carls', 2],
    },
    'laura dave': {
      'last thing he told me': ['The Last Thing He Told Me', 1],
      'novels2021 the last thing he told me': ['The Last Thing He Told Me', 1],
      'first time i saw him': ['The Last Thing He Told Me', 2],
    },
    'm r carey': {
      'girl with all the gifts': ['The Girl With All the Gifts', 1],
      'boy on the bridge': ['The Girl With All the Gifts', 2],
      'book of koli': ['Rampart Trilogy', 1],
      'trials of koli': ['Rampart Trilogy', 2],
      'fall of koli': ['Rampart Trilogy', 3],
    },
    'matthew fitzsimmons': {
      'constance': ['Constance', 1],
      'chance': ['Constance', 2],
    },
    'rachel caine': {
      'stillhouse lake': ['Stillhouse Lake', 1],
      'killman creek': ['Stillhouse Lake', 2],
    },
    'richard chizmar': {
      'chasing the boogeyman': ['Boogeyman', 1],
      'killing the boogeyman': ['Boogeyman', 2],
    },
    'shelley parker chan': {
      'she who became the sun': ['The Radiant Emperor', 1],
      'he who drowned the world': ['The Radiant Emperor', 2],
    },
    'william gibson': {
      'peripheral': ['The Jackpot Trilogy', 1],
      'agency': ['The Jackpot Trilogy', 2],
    },
    'william r forstchen': {
      'one second after': ['John Matherson', 1],
      'one year after': ['John Matherson', 2],
      'final day': ['John Matherson', 3],
      'five years after': ['John Matherson', 4],
    },
    'jordanna max brodsky': {
      'immortals': ['Olympus Bound', 1],
      'winter of the gods': ['Olympus Bound', 2],
      'olympus bound': ['Olympus Bound', 3],
    },
    'shichiri nakayama': {
      'nguoi ech': ['Người Ếch', 1],
      'nguoi ech tro lai': ['Người Ếch', 2],
    },
    'megan goldin': {
      'night swim': ['Rachel Krall', 1],
      'dark corners': ['Rachel Krall', 2],
    },
    'victoria helen stone': {
      'jane doe': ['Jane Doe', 1],
      'problem child': ['Jane Doe', 2],
    },
    'noelle w ihli': {
      'forget you saw her': ['Ask for Andrea', 0.5],
      'ask for andrea': ['Ask for Andrea', 1],
    },
    'john marrs': {
      'one': ['Dark Future', 1],
      'passengers': ['Dark Future', 2],
      'minders': ['Dark Future', 3],
      'marriage act': ['Dark Future', 4],
      'family experiment': ['Dark Future', 5],
    },
    'eliza chan': {
      'fathomfolk': ['Drowned World', 1],
      'tideborn': ['Drowned World', 2],
    },
    'bailey cates': {
      'brownies and broomsticks': ['Magical Bakery', 1],
      'bewitched and bewildered': ['Magical Bakery', 2],
      'charms and chocolate chips': ['Magical Bakery', 3],
      'some enchanted eclair': ['Magical Bakery', 4],
      'some enchanted clair': ['Magical Bakery', 4],
      'magic and macaroons': ['Magical Bakery', 5],
      'spells and scones': ['Magical Bakery', 6],
      'potions and pastries': ['Magical Bakery', 7],
      'cookies and clairvoyance': ['Magical Bakery', 8],
      'witches and wedding cake': ['Magical Bakery', 9],
      'spirits and sourdough': ['Magical Bakery', 10],
    },
    'becky chambers': {
      'psalm for the wild built': ['Monk & Robot', 1],
      'prayer for the crown shy': ['Monk & Robot', 2],
    },
    'glen duncan': {
      'last werewolf': ['The Last Werewolf Trilogy', 1],
    },
    'heather walter': {
      'malice': ['Malice', 1],
      'misrule': ['Malice', 2],
    },
    'isabella maldonado': {
      'forgotten kill': ['Daniela Vega', 2],
    },
    'j d barker': {
      'fourth monkey': ['4MK Thriller', 1],
      'fifth to die': ['4MK Thriller', 2],
      'sixth wicked child': ['4MK Thriller', 3],
      'first scarlet door': ['4MK Thriller', 4],
    },
    'jerry spinelli': {
      'stargirl': ['Stargirl', 1],
      'love stargirl': ['Stargirl', 2],
    },
    's j bennett': {
      'windsor knot': ['Her Majesty the Queen Investigates', 1],
      'three dog problem': ['Her Majesty the Queen Investigates', 2],
    },
    'sarah a denzil': {
      'silent child': ['Silent Child', 1],
    },
    'sarah a parker': {
      'to bleed a crystal bloom': ['Crystal Bloom', 1],
    },
    'elizabeth lim': {
      'six crimson cranes': ['Six Crimson Cranes', 1],
      'dragons promise': ['Six Crimson Cranes', 2],
    },
    'erin lindsey': {
      'pearls and poison': ['Rose Gallagher', 4],
    },
    'casey hill': {
      'tabitha': ['CSI Reilly Steel', 1],
      'crime scene': ['CSI Reilly Steel', 1],
    },
    'james schannep': {
      'spied': ['Click Your Poison', 6],
      'spied can you crack the code as a secret agent': ['Click Your Poison', 6],
    },
    'robert jackson bennett': {
      'tainted cup': ['Shadow of the Leviathan', 1],
      'drop of corruption': ['Shadow of the Leviathan', 2],
      'lions tusk': ['Shadow of the Leviathan', 2.5],
      'trade of blood': ['Shadow of the Leviathan', 3],
    },
    'tasha creed': {
      'entangled with a shadow fae': ['Court of Shadows', 2],
    },
    'lena jeong': {
      'and break the pretty kings': ['Sacred Bone', 1],
      'witch of wol sin lake': ['Sacred Bone', 2],
    },
    'k a tucker': {
      'fate of wrath and flame': ['Fate & Flame', 1],
      'curse of blood and stone': ['Fate & Flame', 2],
      'curse of blood stone': ['Fate & Flame', 2],
    },
    'stephen king': {
      'gwendys button box': ["Gwendy's Button Box", 1],
      'gwendys magic feather': ["Gwendy's Button Box", 2],
      'gwendys final task': ["Gwendy's Button Box", 3],
    },
    'elise kova': {
      'deal with the elf king': ['Married to Magic', 1],
      'dance with the fae prince': ['Married to Magic', 2],
      'duel with the vampire lord': ['Married to Magic', 3],
      'duet with the siren duke': ['Married to Magic', 4],
      'dawn with the wolf knight': ['Married to Magic', 5],
    },
    'jasmine mas': {
      'blood of hercules': ['Villains of Lore', 1],
      'bonds of hercules': ['Villains of Lore', 2],
    },
    'thien ha ba xuong': {
      'me tong chi quoc i cham pa an suong': ['Mê Tông Chi Quốc', 1],
    },
    'mick herron': {
      'slow horses': ['Slough House', 1],
      'dead lions': ['Slough House', 2],
      'list': ['Slough House', 2.5],
      'nobody walks': ['Slough House', 2.6],
      'real tigers': ['Slough House', 3],
      'spook street': ['Slough House', 4],
      'london rules': ['Slough House', 5],
      'drop': ['Slough House', 5.5],
      'joe country': ['Slough House', 6],
      'catch': ['Slough House', 6.5],
      'slough house': ['Slough House', 7],
      'bad actors': ['Slough House', 8],
      'standing by the wall': ['Slough House', 8.5],
      'secret hours': ['Slough House', 8.6],
      'clown town': ['Slough House', 9],
    },
    'sarah pinborough': {
      'poison': ['Tales from the Kingdoms', 1],
      'charm': ['Tales from the Kingdoms', 2],
      'beauty': ['Tales from the Kingdoms', 3],
      'mayhem': ['Mayhem', 1],
      'murder': ['Mayhem', 2],
      'matter of blood': ['The Dog-Faced Gods', 1],
      'shadow of the soul': ['The Dog-Faced Gods', 2],
      'chosen seed': ['The Dog-Faced Gods', 3],
    },
    'john sandford': {
      'rules of prey': ['Lucas Davenport', 1],
      'shadow prey': ['Lucas Davenport', 2],
      'eyes of prey': ['Lucas Davenport', 3],
      'silent prey': ['Lucas Davenport', 4],
      'winter prey': ['Lucas Davenport', 5],
      'night prey': ['Lucas Davenport', 6],
      'mind prey': ['Lucas Davenport', 7],
      'sudden prey': ['Lucas Davenport', 8],
      'secret prey': ['Lucas Davenport', 9],
      'certain prey': ['Lucas Davenport', 10],
      'easy prey': ['Lucas Davenport', 11],
      'chosen prey': ['Lucas Davenport', 12],
      'mortal prey': ['Lucas Davenport', 13],
      'naked prey': ['Lucas Davenport', 14],
      'hidden prey': ['Lucas Davenport', 15],
      'broken prey': ['Lucas Davenport', 16],
      'invisible prey': ['Lucas Davenport', 17],
      'phantom prey': ['Lucas Davenport', 18],
      'wicked prey': ['Lucas Davenport', 19],
      'storm prey': ['Lucas Davenport', 20],
      'buried prey': ['Lucas Davenport', 21],
      'stolen prey': ['Lucas Davenport', 22],
      'silken prey': ['Lucas Davenport', 23],
      'field of prey': ['Lucas Davenport', 24],
      'gathering prey': ['Lucas Davenport', 25],
      'extreme prey': ['Lucas Davenport', 26],
      'golden prey': ['Lucas Davenport', 27],
      'twisted prey': ['Lucas Davenport', 28],
      'neon prey': ['Lucas Davenport', 29],
      'masked prey': ['Lucas Davenport', 30],
      'ocean prey': ['Lucas Davenport', 31],
      'righteous prey': ['Lucas Davenport', 32],
      'judgment prey': ['Lucas Davenport', 33],
      'toxic prey': ['Lucas Davenport', 34],
      'lethal prey': ['Lucas Davenport', 35],
    },
    'william ryan': {
      'holy thief': ['Captain Alexei Dimitrevich Korolev', 1],
      'bloody meadow': ['Captain Alexei Dimitrevich Korolev', 2],
      'darkening field': ['Captain Alexei Dimitrevich Korolev', 2],
      'twelfth department': ['Captain Alexei Dimitrevich Korolev', 3],
    },
    'ally carter': {
      'most wonderful crime of the year': ['Kiss, Merry, Kill', 1],
      'its beginning to look a lot like murder': ['Kiss, Merry, Kill', 2],
    },
    'don winslow': {
      'power of the dog': ['The Power of the Dog', 1],
      'cartel': ['The Power of the Dog', 2],
      'border': ['The Power of the Dog', 3],
    },
    'liane moriarty': {
      'big little lies': ['Big Little Lies', 1],
      'big little truths': ['Big Little Lies', 2],
    },
    'aleatha romig': {
      'into the light': ['The Light', 1],
      'away from the dark': ['The Light', 2],
    },
    'tillie cole': {
      'thousand boy kisses': ['Thousand Boy Kisses', 1],
      'thousand broken pieces': ['Thousand Boy Kisses', 2],
    },
    'laura nowlin': {
      'if he had been with me': ['If He Had Been with Me', 1],
      'if only i had told her': ['If He Had Been with Me', 2],
    },
    'sonoko machida': {
      'convenience store by the sea': ['Convenience Store', 1],
    },
    'masateru konishi': {
      'my grandfather the master detective': ['My Grandfather, the Master Detective', 1],
    },
    'c l miller': {
      'antique hunters guide to murder': ["Antique Hunter's Mysteries", 1],
      'antique hunters death on the red sea': ["Antique Hunter's Mysteries", 2],
    },
    'yuta takahashi': {
      'curious kitten at the chibineko kitchen': ['Chibineko Kitchen', 1],
    },
    'donna andrews': {
      'murder hatched': ['Meg Langslow', 0.5],
      'murder with peacocks': ['Meg Langslow', 1],
      'murder with puffins': ['Meg Langslow', 2],
      'revenge of the wrought iron flamingos': ['Meg Langslow', 3],
      'crouching buzzard leaping loon': ['Meg Langslow', 4],
      'well always have parrots': ['Meg Langslow', 5],
      'owls well that ends well': ['Meg Langslow', 6],
      'no nest for the wicket': ['Meg Langslow', 7],
      'penguin who knew too much': ['Meg Langslow', 8],
      'cockatiels at seven': ['Meg Langslow', 9],
      'six geese a slaying': ['Meg Langslow', 10],
      'swan for the money': ['Meg Langslow', 11],
      'stork raving mad': ['Meg Langslow', 12],
      'real macaw': ['Meg Langslow', 13],
      'some like it hawk': ['Meg Langslow', 14],
      'hen of the baskervilles': ['Meg Langslow', 15],
      'duck the halls': ['Meg Langslow', 16],
      'good the bad and the emus': ['Meg Langslow', 17],
      'nightingale before christmas': ['Meg Langslow', 18],
      'lord of the wings': ['Meg Langslow', 19],
      'die like an eagle': ['Meg Langslow', 20],
      'gone gull': ['Meg Langslow', 21],
      'how the finch stole christmas': ['Meg Langslow', 22],
      'toucan keep a secret': ['Meg Langslow', 23],
      'lark the herald angels sing': ['Meg Langslow', 24],
      'terns of endearment': ['Meg Langslow', 25],
      'owl be home for christmas': ['Meg Langslow', 26],
      'falcon always wings twice': ['Meg Langslow', 27],
      'gift of the magpie': ['Meg Langslow', 28],
      'murder most fowl': ['Meg Langslow', 29],
      'twelve jays of christmas': ['Meg Langslow', 30],
      'round up the usual peacocks': ['Meg Langslow', 31],
      'dashing through the snowbirds': ['Meg Langslow', 32],
      'birder she wrote': ['Meg Langslow', 33],
      'let it crow let it crow let it crow': ['Meg Langslow', 34],
      'between a flock and a hard place': ['Meg Langslow', 35],
      'rockin around the chickadee': ['Meg Langslow', 36],
      'for ducks sake': ['Meg Langslow', 37],
      'five golden wings': ['Meg Langslow', 38],
    },
    'gabrielle meyer': {
      'when the day comes': ['Timeless', 1],
      'in this moment': ['Timeless', 2],
      'for a lifetime': ['Timeless', 3],
      'across the ages': ['Timeless', 4],
      'every hour until then': ['Timeless', 5],
      'through each tomorrow': ['Timeless', 6],
      'into a golden era': ['Timeless', 7],
      'echoes of yesterday': ['Timeless', 8],
      'to love a lady': ['Dollar Princess', 1],
      'to dance with a duke': ['Dollar Princess', 2],
      'to educate an earl': ['Dollar Princess', 3],
      'to bless a baron at christmas': ['Dollar Princess', 3.5],
      'to marry a marquess': ['Dollar Princess', 4],
      'to vex a viscount': ['Dollar Princess', 5],
    },
    'elly griffiths': {
      'frozen people': ['Ali Dawson', 1],
      'killing time': ['Ali Dawson', 2],
      'case of the christmas card': ['Ali Dawson', 2.5],
      'night watchman': ['Ali Dawson', 3],
    },
  };

  function normalizeInDeathTitleLookup(title) {
    return decodeEntities(String(title || ''))
      .toLowerCase()
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s*\[[^\]]*\]\s*/g, ' ')
      .replace(/\s*[:\-–—]\s*(?:an?\s+)?(?:in\s+death|eve\s+dallas|lt\.?\s*eve\s+dallas|lieutenant\s+eve\s+dallas).*$/i, '')
      .replace(/^(?:j\.?\s*d\.?\s*robb\s*[:\-–—]\s*)?(?:in\s+death|eve\s+dallas|dallas|lt\.?\s*eve\s+dallas|lieutenant\s+eve\s+dallas)\s*(?:book\s*)?#?\d*(?:\.\d+)?\s*[:\-–—•]?\s*/i, '')
      .replace(/^\d{1,3}\s+/, '')
      .replace(/['’‘`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isInDeathSeriesAlias(seriesStr) {
    const s = decodeEntities(String(seriesStr || '')).trim();
    if (!s) return false;
    return /^(?:(?:j\.?\s*d\.?\s*robb[’']?s|nora\s+roberts[’']?s?)\s+)?(?:the\s+)?(?:in\s+death(?:\s*\(?eve\s+dallas\)?)?|eve\s+dallas(?:\s*\(?in\s+death\)?|\s+in\s+death|\s+mysteries|\s+novels?|\s+series)?|dallas|(?:lt\.?|lieutenant)\s+eve\s+dallas(?:\s+in\s+death)?|dallas\s+in\s+death)(?:\s+(?:series|novels?|books?|mysteries|files|collection))?$/i.test(
      s
    );
  }

  function resolveKnownAuthorSeries(book = {}) {
    const rawAuthor = String(book.author || '');
    const rawTitle = String(book.title || '');
    const rawFile = String(book.fileName || '');
    const rawSeries = String(book.series || '');
    const rawDesc = String(book.description || '');

    const hasRobbAuthor = /\bj\.?\s*d\.?\s*robb\b|\brobb\s*,?\s*j\.?\s*d\.?/i.test(rawAuthor) || /\bj\.?\s*d\.?\s*robb\b|\brobb,\s*j[_\s]*d\b/i.test(rawFile);
    const hasNoraAuthor = /\bnora\s+roberts\b|\broberts,\s*nora\b/i.test(rawAuthor) || /\broberts,\s*nora\b/i.test(rawFile);
    const hasInDeathSeries =
      isInDeathSeriesAlias(rawSeries) ||
      ((hasRobbAuthor || hasNoraAuthor) && (/\bin\s+death\b/i.test(rawSeries) || /\beve\s+dallas\b/i.test(rawSeries)));
    const titleLookup = normalizeInDeathTitleLookup(rawTitle);
    const fileStem = rawFile.replace(/\.(epub|pdf|azw3|mobi)$/i, '').split(' -- ')[0].replace(/^_?OceanofPDF\.com_/i, '').replace(/_/g, ' ');
    const fileLookup = normalizeInDeathTitleLookup(fileStem);

    let matchedInDeathKey = null;
    if (IN_DEATH_VOLUMES[titleLookup] !== undefined) {
      matchedInDeathKey = titleLookup;
    } else if (IN_DEATH_VOLUMES[fileLookup] !== undefined) {
      matchedInDeathKey = fileLookup;
    } else {
      // Sort longest key first so "interlude in death" / "faithless in death" never falsely under-match
      const sortedKeys = Object.keys(IN_DEATH_VOLUMES).sort((a, b) => b.length - a.length);
      for (const k of sortedKeys) {
        if (titleLookup === k || titleLookup.startsWith(`${k} `) || titleLookup.endsWith(` ${k}`)) {
          matchedInDeathKey = k;
          break;
        }
      }
      if (!matchedInDeathKey) {
        for (const k of sortedKeys) {
          if (new RegExp(`\\b${k.replace(/\s+/g, '\\s+')}\\b`, 'i').test(fileLookup)) {
            matchedInDeathKey = k;
            break;
          }
        }
      }
    }
    const knownVol = matchedInDeathKey ? IN_DEATH_VOLUMES[matchedInDeathKey] : null;
    const hasInDeathTitle = /\bin\s+death\b/i.test(rawTitle) || /\bin\s+death\b/i.test(fileStem) || /\beve\s+dallas\b/i.test(rawTitle);
    const hasEveDallasDesc = /\b(?:lt\.?|lieutenant)\s+eve\s+dallas\b|\beve\s+dallas\b.*\broarke\b/i.test(rawDesc);

    if (
      hasInDeathSeries ||
      (hasRobbAuthor && (hasInDeathTitle || knownVol != null || hasEveDallasDesc || !rawSeries || /in\s+death|eve\s+dallas|dallas|robb/i.test(rawSeries))) ||
      (hasNoraAuthor && (hasInDeathTitle || hasInDeathSeries || knownVol != null || hasEveDallasDesc))
    ) {
      // Clean polluted OPF titles like "J.D. Robb - Eve Dallas 21", "44 Delusion in Death", "In Death 12 - Judgment In Death", "- Portrait in Death"
      let cleanedInDeathTitle = '';
      if (
        matchedInDeathKey &&
        (/^(?:[-•\s]+|\d+\s+|\[?(?:in\s+death|eve\s+dallas|dallas|j\.?\s*d\.?\s*robb)\b)/i.test(rawTitle.trim()) ||
          /\b(?:thorndike|large\s+print)\b/i.test(rawTitle))
      ) {
        // Keep clean title if only prefixed; if OPF title didn't even contain the real book name (e.g. "J.D. Robb - Eve Dallas 21"), restore canonical title!
        if (!new RegExp(matchedInDeathKey.split(' ')[0], 'i').test(rawTitle)) {
          cleanedInDeathTitle = toWordsTitleCase(matchedInDeathKey);
        } else {
          cleanedInDeathTitle = decodeEntities(rawTitle)
            .replace(/^\[[^\]]+\]\s*[•\-–—:]*\s*/i, '')
            .replace(/^(?:j\.?\s*d\.?\s*robb\s*[-–—:]\s*)?(?:(?:in\s+death|eve\s+dallas|dallas)\s*#?\d+(?:\.\d+)?\s*[-–—:•]\s*)/i, '')
            .replace(/^\d{1,3}\s+(?=[A-Z])/i, '')
            .replace(/^[-–—•]+\s*/, '')
            .replace(/\s*\(Thorndike[^)]*\)?/gi, '')
            .replace(/[-_]+$/, '')
            .trim();
        }
      }
      const subSeries =
        knownVol != null
          ? Number.isInteger(knownVol)
            ? 'Mạch truyện chính · In Death'
            : 'Ngoại truyện & Tuyển tập · In Death'
          : '';
      return {
        author: 'J. D. Robb',
        series: 'In Death',
        seriesIndex: knownVol,
        authoritativeIndex: knownVol != null,
        subSeries,
        subSeriesIndex: knownVol,
        cleanTitle: cleanedInDeathTitle || undefined,
        genres: ['Police Procedural', 'Cyberpunk & Tech Sci-Fi'],
      };
    }

    // Check curated multi-author series bibliography
    const normAuth = normalizeAuthor(rawAuthor);
    const primaryAuthorKey = normAuth
      .split(',')[0]
      .toLowerCase()
      .replace(/[đĐ]/g, 'd')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’‘`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const authorMap = CURATED_AUTHOR_SERIES_BOOKS[primaryAuthorKey];
    if (authorMap) {
      const tKey = normalizeTitleLookupKey(rawTitle);
      const fKey = normalizeTitleLookupKey(fileStem);
      let entry = authorMap[tKey] || authorMap[fKey] || null;
      if (!entry) {
        // Check before-subtitle head segment (e.g. "Family of Liars: The Prequel to We Were Liars") and after-prefix tail segment
        const headSeg = normalizeTitleLookupKey(rawTitle.split(/\s*[:_—–]\s*|\s+-\s+/)[0] || '');
        if (headSeg && headSeg.length >= 3 && authorMap[headSeg]) {
          entry = authorMap[headSeg];
        }
      }
      if (!entry) {
        const tailSeg = normalizeTitleLookupKey(rawTitle.split(/\s+[–—-]\s+|\s*:\s*/).pop() || '');
        if (tailSeg && tailSeg.length >= 4 && authorMap[tailSeg]) {
          entry = authorMap[tailSeg];
        }
      }
      if (!entry) {
        // Fallback: strip leading "<Series> NN" prefix (e.g. "Lucas Davenport 2: Shadow Prey", "Meg Langslow – 25 – Terns of Endearment")
        const strippedSeriesPref = normalizeTitleLookupKey(
          rawTitle.replace(/^[A-Za-z][A-Za-z\s'.]{2,32}(?:\[\s*#?\d+(?:\.\d+)?\s*\]|[\s–—-]+#?\d+(?:\.\d+)?)\s*[:_\-–—•]*\s*/i, '')
        );
        if (strippedSeriesPref && strippedSeriesPref.length >= 3 && authorMap[strippedSeriesPref]) {
          entry = authorMap[strippedSeriesPref];
        }
      }
      if (entry) {
        const [ser, idx, subSer, subIdx] = entry;
        let cleanedCuratedTitle = '';
        const trimmedRaw = decodeEntities(String(rawTitle || '')).trim();
        if (trimmedRaw) {
          const escSer = ser.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const stripped = trimmedRaw
            .replace(/^[•·*\s]+/, '')
            .replace(new RegExp(`^(?:the\\s+)?${escSer}\\s*(?:[–—-]\\s*)?#?\\d+(?:\\.\\d+)?\\s*[:_\\-–—•]+\\s*`, 'i'), '')
            .replace(/\s*\([^)]*$/, '')
            .trim();
          if (stripped.length >= 2 && stripped !== trimmedRaw) {
            cleanedCuratedTitle = stripped;
          }
        }
        return {
          author: normAuth || rawAuthor,
          series: ser,
          seriesIndex: idx,
          authoritativeIndex: true,
          subSeries: subSer || '',
          subSeriesIndex: subIdx ?? (subSer ? idx : null),
          cleanTitle: cleanedCuratedTitle || undefined,
        };
      }
    }

    return null;
  }

  function cleanSeriesName(raw, author = '') {
    const preDecoded = decodeEntities(String(raw || '')).trim();
    if (isInDeathSeriesAlias(preDecoded)) {
      return 'In Death';
    }
    if (/^.+?(?:[:\-–—_]\s*|\s+)an?\s+(?:novel|thriller|mystery|memoir|story)\s*$/i.test(preDecoded)) {
      return '';
    }
    let s = preDecoded
      .replace(/^([^,;]+?),\s*#?\d+(?:\.\d+)?\s*;.*$/, '$1')
      .replace(/\s*\((?:unabridged|abridged|illustrated|annotated|disney)\)\s*/gi, (m) => (/disney/i.test(m) ? m : ' '))
      .replace(/\s*:\s*(?:summary|book analysis|conversation starters|study guide).*$/i, '')
      .replace(/\s+\bby\s+[A-Z][\w\s.'-]+$/i, '')
      .replace(/^(?:an?\s+|tales\s+of\s+(?:the\s+)?)(?=[A-Z0-9])/i, '')
      .replace(/\s*(?:crime\s+thriller|psychological\s+thriller|detective\s+series|mystery\s+series|thriller\s+series)\s*$/i, '')
      // Do NOT strip "Mysteries" / "Guide" if preceded by possessive "'s" (e.g. "Antique Hunter's Mysteries")!
      .replace(/(.+?)\s+(series|trilogy|saga|chronicles?|novels?|books?|mysteries|investigations?|adventures?|files|cases)\s*$/i, (full, prefix, suffix) => {
        if (/trilogy|saga|chronicles?|sequence/i.test(suffix)) return full.trim();
        if (/[’']s$/i.test(prefix.trim()) && /mysteries|adventures?|investigations?|cases|files/i.test(suffix)) {
          return `${prefix.trim()} ${suffix.charAt(0).toUpperCase()}${suffix.slice(1).toLowerCase()}`;
        }
        return prefix.trim();
      })
      .replace(/^(.{4,}?)\s+(?:mystery|thriller)\s*$/i, (full, baseName) => {
        if (/[’']s$/i.test(baseName.trim())) return full.trim();
        return /^[A-Z0-9]{2,4}$/.test(baseName.trim()) ? `${baseName.trim()} Thriller` : baseName;
      })
      // Fix dangling possessive "'s" if source already lacked the trailing noun (e.g. "Antique Hunter's" -> "Antique Hunter's Mysteries")
      .replace(/^(.*?\bHunter)[’']s$/i, "$1's Mysteries")
      .replace(/\s*(?:tập|quyển|phần|vol\.?|volume|part|bk\.?)\s*$/i, '')
      .replace(/^[\s\-–—:,#•_]+|[\s\-–—:,#•_(]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (author) {
      s = stripAuthorPrefixFromSeries(s, author);
      if (/^ld$/i.test(s) && /john\s+sandford/i.test(author)) {
        return 'Lucas Davenport';
      }
      if (/^ana\s+(?:and|&)\s+din$/i.test(s) && /robert\s+jackson\s+bennett/i.test(author)) {
        return 'Shadow of the Leviathan';
      }
      if (/^(?:the\s+)?power\s+of\s+the\s+dog$/i.test(s) && /don\s+winslow/i.test(author)) {
        return 'The Power of the Dog';
      }
    }
    if (/^4mk$/i.test(s)) {
      return '4MK Thriller';
    }
    if (isInDeathSeriesAlias(s)) {
      return 'In Death';
    }
    if (!s || s.length < 2 || s.length > 68 || /^\d+$/.test(s)) return '';
    if (
      /^(edition|first edition|special edition|anniversary edition|collector'?s edition|limited edition|revised edition|version|unabridged|abridged|illustrated|annotated|retail|epub|pdf|kindle|kindle single|ebook|ebooks|audiobook|paperback|hardcover|z-lib|z-library|oceanofpdf|calibre|none|null|unknown|author|various|novel|novels|a novel|a thriller|a mystery|thrillers|mysteries|romances|books|short story|short stories|stories|selected stories|collected stories|complete works|complete collection|collection|anthology|omnibus|box\s*set|boxed\s*set|bundle|sample|preview|bonus|guide|study guide|summary|companion|reader'?s guide|fiction|nonfiction|non-fiction|mystery|thriller|romance|fantasy|horror|classic|classics|modern classics|rediscovered classics|famous authors|literature|history|biography|memoir|culinary cozy|cozy mystery|epic|pandemic|and flame|magic &|raised|us|uk|fr|pt|ps|ibs thriller|tập|quyển|phần|cuốn|book|vol\.?|volume|part|bestseller|new york times|standalone|stand-alone|stand alone)$/i.test(
        s
      )
    ) {
      return '';
    }
    if (/^novels?\s*\d{4}$/i.test(s) || /^97[89]\d{10}$/.test(s)) {
      return '';
    }
    if (/\s+(?:a|an)$/i.test(s) && s.split(/\s+/).length >= 3) {
      return '';
    }
    if (
      /\b(?:complete\s+works|collected\s+stories|selected\s+stories|short\s+stories\s+of|stories\s+inspired|inspired\s+by|gilded\s+age\s+stories|box\s*set|boxed\s*set|omnibus|study\s+guide|reader'?s\s+guide|series\s+guide|conversation\s+starters|unputdownable|gripping\s+(?:crime|mystery|thriller|psychological)|laugh[- ]out[- ]loud|choose[- ]your[- ]own|your[- ]own[- ]path|recipe|recipes|cookbook|tiktok\s+made\s+me|thorndike|hmh\s+selects|jerry\s+ebooks|women'?s\s+prize)\b/i.test(
        s
      )
    ) {
      return '';
    }
    if (/\bcollection$/i.test(s) && author) {
      const aLast = String(author).trim().split(/\s+/).pop();
      if (aLast && aLast.length >= 3 && s.toLowerCase().includes(aLast.toLowerCase())) return '';
    }
    if (/award|finalist|prize|isbn|publisher|penguin|harpercollins|random house|simon\s*&\s*schuster/i.test(s)) {
      return '';
    }
    // Capitalize leading lowercase word in English series (e.g. "alex Cross" -> "Alex Cross")
    if (/^[a-z]/.test(s)) {
      s = s.charAt(0).toUpperCase() + s.slice(1);
    }
    if (author && isSeriesSameAsAuthor(s, author)) {
      return '';
    }
    return s;
  }

  function normalizeVolumeDecimals(str = '') {
    return String(str || '')
      .replace(/#(\d{1,3})_(\d{1,2})\b/g, '#$1.$2')
      .replace(/(^|[\s,#(\[])(\d{1,2})_(\d)(?=[\s,)\]:\-–—.]|$)/g, '$1$2.$3')
      .replace(/(^|[\s#(\[])(\d{1,2}),(5)(?=[\s)\]:\-–—.]|$)/g, '$1$2.$3');
  }

  function extractVolumeIndexHint(title = '', fileName = '', description = '', series = '') {
    const cleanFile = normalizeVolumeDecimals(decodeEntities(String(fileName || '')).replace(/\.(epub|pdf|azw3|mobi)$/i, ''))
      .replace(/^_?OceanofPDF\.com_/i, '')
      .replace(/\s*\((?:z-library|z-lib|1lib)[^)]*\)/gi, '')
      .replace(/\s*--\s*Anna[’']?s Archive.*$/i, '')
      .replace(/\s*\(\d\)(?=\s*\([^()]+\)\s*$|\s*$)/g, '')
      .replace(/_/g, ' ')
      .trim();
    const cleanTit = normalizeVolumeDecimals(decodeEntities(String(title || '')));
    const primary = `${cleanTit} ${cleanFile}`;

    // 0. Series-name anchored number (e.g. "Across the Ages Timeless 4 - Gabrielle Meyer", "Meg Langslow – 25 – Terns")
    if (series && String(series).trim().length >= 3) {
      const escS = String(series).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      const ms = primary.match(new RegExp(`\\b${escS}\\s*(?:[-–—:,#]|book\\s+|vol\\.?\\s*)?\\s*0*(\\d{1,3}(?:\\.\\d+)?)\\b`, 'i'));
      if (ms && ms[1]) {
        const n = parseFloat(ms[1]);
        if (!Number.isNaN(n) && n >= 0 && n < 500 && !(n >= 1800 && n <= 2099)) return n;
      }
    }

    // 1. Explicit markers: #3, #0.5, [06], Book 3, Book III, Vol. 2, Tập 03, Quyển 2, Cuốn 4, Part IV, No. 5, (3 of 5)
    const patterns = [
      /(?:#|\b(?:book|bk\.?|vol\.?|volume|part|tập|tap|quyển|quyen|cuốn|cuon|phần|phan|no\.?)\s*)(\d+(?:\.\d+)?)\b/i,
      /\[\s*#?0*(\d{1,2}(?:\.\d+)?)\s*\]/,
      /\b(?:book|vol\.?|volume|part|tập|tap|quyển|quyen|cuốn|cuon|phần|phan)\s+([ivxl]{1,5}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\b/i,
      /\((\d+(?:\.\d+)?)\s*(?:of|\/)\s*\d+\)/i,
      /^\s*(\d{1,3}(?:\.\d+)?)\s*[-–—:.]\s+\S/,
      /\b(?:prequel|prologue|tiền truyện|tien truyen)\b/i,
    ];
    for (const re of patterns) {
      const m = primary.match(re);
      if (!m) continue;
      if (!m[1]) return 0.5;
      const n = parseNumberWord(m[1]);
      if (n != null && !Number.isNaN(n) && n >= 0 && n < 500 && !(n >= 1800 && n <= 2099)) {
        return n;
      }
    }

    // 2. Description markers: "book two of the...", "3rd novel in the..."
    if (description) {
      const descRe = [
        /\b(?:book|volume|novel|novella|installment|part)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|prequel|\d+(?:\.\d+)?)\s+(?:of|in)\b/i,
        /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\d+(?:st|nd|rd|th))\s+(?:book|novel|novella|installment|thriller|mystery|volume)\s+(?:in|of)\b/i,
      ];
      for (const re of descRe) {
        const md = description.match(re);
        if (md && md[1]) {
          const n = parseNumberWord(md[1]);
          if (n != null && !Number.isNaN(n) && n >= 0 && n < 500) return n;
        }
      }
    }

    // 3. Last resort: standalone trailing number (not a year) in title like "Sherlock Holmes 2"
    const trail = cleanTit.match(/\s(\d{1,2}(?:\.\d+)?)\s*$/);
    if (trail) {
      const n = parseFloat(trail[1]);
      if (!Number.isNaN(n) && n > 0 && n < 100) return n;
    }
    return null;
  }

  function extractSeriesFromText(title = '', fileName = '', description = '', author = '') {
    let series = '';
    let seriesIndex = null;
    let subSeries = '';
    let subSeriesIndex = null;
    let cleanTitle = normalizeVolumeDecimals(decodeEntities(String(title || ''))).trim();

    const stripNoiseFromFile = (fn) =>
      normalizeVolumeDecimals(decodeEntities(String(fn || '')).replace(/\.(epub|pdf|azw3|mobi)$/i, ''))
        .replace(/^_?OceanofPDF\.com_/i, '')
        .replace(/\s*\((?:z-library|z-lib|1lib)[^)]*\)/gi, '')
        .replace(/\s*--\s*Anna[’']?s Archive.*$/i, '')
        // Strip Windows duplicate "(1)", "(2)" right before author paren or end of filename
        .replace(/\s*\(\d\)(?=\s*\([^()]+\)\s*$|\s*$)/g, '')
        .replace(/_/g, ' ')
        .trim();

    const parseParenClause = (clause) => {
      const m = String(clause || '')
        .trim()
        .match(
          /^(.{2,64}?)(?:[,:\-\s]+)(?:#|book\s+|bk\.?\s*|vol\.?\s*|volume\s+|part\s+|tập\s+|tap\s+|quyển\s+|quyen\s+|cuốn\s+|cuon\s+|phần\s+|phan\s+|no\.?\s*)?(\d+(?:\.\d+)?|[ivxl]{1,5})$/i
        );
      if (!m) return null;
      const rawName = m[1].trim();
      if (/\b(?:chronological|publication\s+order|reading\s+order)\b/i.test(rawName)) return null;
      const cand = cleanSeriesName(rawName, author);
      const hasExplicitWord = /(?:#|book|bk|vol|volume|part|tập|tap|quyển|quyen|cuốn|cuon|phần|phan|no\.)\s*(?:\d|[ivxl])/i.test(clause);
      const isRoman = /^[ivxl]{1,5}$/i.test(m[2]);
      if (isRoman && !hasExplicitWord) return null;
      const idx = parseNumberWord(m[2]);
      if (!cand || idx == null || Number.isNaN(idx) || idx < 0 || (idx >= 500 && !hasExplicitWord) || (idx >= 1800 && idx <= 2099 && !hasExplicitWord)) {
        return null;
      }
      return { series: cand, seriesIndex: idx };
    };

    const tryParen = (source, stripFromTitle = false) => {
      if (!source || series) return;

      // 0. Check "Series Name [06]" inside parens or inline (where [06] is nested brackets)
      const bracketNumParen = source.match(/\s*\(([^()]{2,60}?)\s*\[\s*#?0*(\d{1,3}(?:\.\d+)?)\s*\]\)/);
      if (bracketNumParen) {
        const cand = cleanSeriesName(bracketNumParen[1], author);
        const idx = parseFloat(bracketNumParen[2]);
        if (cand && !Number.isNaN(idx) && idx >= 0 && idx < 500) {
          series = cand;
          seriesIndex = idx;
          if (stripFromTitle) {
            const stripped = source.replace(bracketNumParen[0], '').replace(/\s+/g, ' ').trim();
            if (stripped.length >= 2) cleanTitle = stripped;
          }
          return;
        }
      }

      // 1. Scan all (...) or [...] groups in source (supports multi-series "(SubSeries, #4; MainUniverse, #23)")
      const groupRe = /\s*([\(\[])([^()\[\]]{2,110}?)([\)\]])/g;
      let match;
      while ((match = groupRe.exec(source)) !== null) {
        const inner = match[2].trim();
        if (inner.includes(';')) {
          const parsedClauses = inner
            .split(';')
            .map((c) => parseParenClause(c))
            .filter(Boolean);
          if (parsedClauses.length >= 2) {
            // Determine parent universe vs sub-series
            const secondIsBroader =
              /\buniverse\b/i.test(parsedClauses[1].series) ||
              (parsedClauses[1].seriesIndex > parsedClauses[0].seriesIndex &&
                parsedClauses[1].series.toLowerCase() !== parsedClauses[0].series.toLowerCase());
            const mainC = secondIsBroader ? parsedClauses[1] : parsedClauses[0];
            const subC = secondIsBroader ? parsedClauses[0] : parsedClauses[1];
            series = mainC.series;
            seriesIndex = mainC.seriesIndex;
            if (subC.series.toLowerCase() !== mainC.series.toLowerCase()) {
              subSeries = subC.series;
              subSeriesIndex = subC.seriesIndex;
            }
            if (stripFromTitle) {
              const stripped = source.replace(match[0], '').replace(/\s+/g, ' ').trim();
              if (stripped.length >= 2) cleanTitle = stripped;
            }
            return;
          } else if (parsedClauses.length === 1) {
            series = parsedClauses[0].series;
            seriesIndex = parsedClauses[0].seriesIndex;
            if (stripFromTitle) {
              const stripped = source.replace(match[0], '').replace(/\s+/g, ' ').trim();
              if (stripped.length >= 2) cleanTitle = stripped;
            }
            return;
          }
        }

        const single = parseParenClause(inner);
        if (single) {
          series = single.series;
          seriesIndex = single.seriesIndex;
          if (stripFromTitle) {
            const stripped = source.replace(match[0], '').replace(/\s+/g, ' ').trim();
            if (stripped.length >= 2) cleanTitle = stripped;
          }
          return;
        }
      }

      // 2. Truncated unclosed parenthetical at end of Anna's Archive title: "The Fifth Witness (The Lincoln Lawyer, #4; Harry Bosch..."
      const unclosedMatch = source.match(/\s*\(([^()]{3,75}?),\s*#?(\d+(?:\.\d+)?)(?:\s*;[^()]*)?$/);
      if (unclosedMatch) {
        const cand = cleanSeriesName(unclosedMatch[1], author);
        const idx = parseFloat(unclosedMatch[2]);
        if (cand && !Number.isNaN(idx) && idx >= 0 && idx < 500) {
          series = cand;
          seriesIndex = idx;
          if (stripFromTitle) {
            const stripped = source.slice(0, unclosedMatch.index).replace(/\s+/g, ' ').trim();
            if (stripped.length >= 2) cleanTitle = stripped;
          }
          return;
        }
      }

      // 3. Trailing parenthetical series without #N when it explicitly contains series markers (e.g. "(The Thursday Murder Club)", "(The Slough House Series)")
      const trailingSeriesParen = source.match(/\s*\(([^()]{3,56})\)\s*$/);
      if (trailingSeriesParen) {
        const inner = trailingSeriesParen[1].trim();
        if (
          /\b(?:trilogy|duology|quartet|chronicles?|mysteries|mystery|club|saga|sequence|cycle|files|universe|investigations|diaries|series)\b/i.test(inner) &&
          !/\b(?:novel|novella|thriller|edition|unabridged|abridged|translated|published|previously|press|collectors?)\b/i.test(inner)
        ) {
          const cand = cleanSeriesName(inner, author);
          if (cand) {
            series = cand;
            if (stripFromTitle) {
              const stripped = source.slice(0, trailingSeriesParen.index).replace(/\s+/g, ' ').trim();
              if (stripped.length >= 2) cleanTitle = stripped;
            }
          }
        }
      }
    };

    tryParen(cleanTitle, true);
    const cleanedFileSource = stripNoiseFromFile(fileName);
    tryParen(cleanedFileSource.split(' -- ')[0], false);

    // Pattern: "Series Name [06] - Title" or "Title - Series Name [06]"
    if (!series && cleanTitle) {
      const bracketLead = cleanTitle.match(/^([A-Z0-9][\wÀ-ỹ\s'&,.-]{2,48}?)\s*\[\s*#?0*(\d{1,3}(?:\.\d+)?)\s*\]\s*[:\-–—•]+\s*(.{2,90})$/);
      if (bracketLead) {
        const cand = cleanSeriesName(bracketLead[1], author);
        const idx = parseFloat(bracketLead[2]);
        if (cand && !Number.isNaN(idx) && idx < 500) {
          series = cand;
          seriesIndex = idx;
          cleanTitle = bracketLead[3].trim();
        }
      }
    }

    // Pattern: "Series #1 - Title" or "Series #2: Title" (unparenthesized leading hash)
    if (!series && cleanTitle) {
      const leadHashRe = /^([A-Z0-9][\wÀ-ỹ\s'&,.-]{2,48}?)\s+#(\d+(?:\.\d+)?)\s*[:\-–—]\s*(.{2,80})$/;
      const mHash = cleanTitle.match(leadHashRe);
      if (mHash) {
        const cand = cleanSeriesName(mHash[1], author);
        const idx = parseFloat(mHash[2]);
        if (cand && !Number.isNaN(idx) && idx >= 0 && idx < 500) {
          series = cand;
          seriesIndex = idx;
          cleanTitle = mHash[3].trim();
        }
      }
    }

    // Pattern: "Outsiders Sequence 2: The Other" or "[Series] Book 3: Title"
    if (!series && cleanTitle) {
      const prefixSeqRe = /^([A-Z][\wÀ-ỹ\s'&,.-]{2,48}?\s+(?:Sequence|Chronicles?|Trilogy|Duology|Quartet|Saga|Cycle|Files))\s+#?(\d+(?:\.\d+)?|[ivxl]{1,5})\s*[:\-–—]\s*(.{2,80})$/i;
      const mPref = cleanTitle.match(prefixSeqRe);
      if (mPref) {
        const cand = cleanSeriesName(mPref[1], author);
        const idx = parseNumberWord(mPref[2]);
        if (cand && idx != null && !Number.isNaN(idx) && idx < 500) {
          series = cand;
          seriesIndex = idx;
          cleanTitle = mPref[3].trim();
        }
      }
    }

    // Pattern: "Title: Series Name, Book 4" / "Title - Series #1" / "Title - Series, Phần II"
    if (!series && cleanTitle) {
      const colonSubRe =
        /^(.{2,65}?)\s*(?:[:•—–]|--|_|\s-\s)\s*([A-Z0-9À-Ỹ][\wÀ-ỹ\s'&,.-]{1,52}?)(?:[,:\s]+)(?:series[,:\s]+)?(?:#|book\s+|bk\.?\s*|vol\.?\s*|volume\s+|part\s+|tập\s+|tap\s+|quyển\s+|quyen\s+|cuốn\s+|cuon\s+|phần\s+|phan\s+)(\d+(?:\.\d+)?|[ivxl]{1,5})\b/i;
      const mSub = cleanTitle.match(colonSubRe);
      if (mSub) {
        const cand = cleanSeriesName(mSub[2], author);
        const idx = parseNumberWord(mSub[3]);
        if (cand && idx != null && !Number.isNaN(idx) && idx < 500) {
          series = cand;
          seriesIndex = idx;
          const stripped = mSub[1].replace(/\s*#\d+(?:\.\d+)?\s*$/, '').trim();
          if (stripped.length >= 2) cleanTitle = stripped;
        }
      }
    }

    // Pattern: "Title: Book One of the First Law" / "Title Book 1 of the Shadow Game Series"
    if (!series && cleanTitle) {
      const titleOfPatterns = [
        {
          re: /\s*(?:[:\-–—_]+|\s)\s*(?:book|volume|vol\.?|novel|novella|part)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|prequel|[ivxl]{1,5}|\d+(?:\.\d+)?)\s+(?:of|in)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9',\s&-]{2,48}?)(?:\s+(?:series|trilogy|duology|saga|quartet|cycle|sequence))?\s*$/i,
          idxGroup: 1,
          serGroup: 2,
        },
        {
          re: /\s*[\(\[]\s*(?:book|volume|vol\.?|part)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|prequel|[ivxl]{1,5}|\d+(?:\.\d+)?)\s+(?:of|in)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9',\s&-]{2,48}?)(?:\s+(?:series|trilogy|duology|saga|quartet|cycle|sequence))?\s*[\)\]]\s*$/i,
          idxGroup: 1,
          serGroup: 2,
        },
      ];
      for (const p of titleOfPatterns) {
        const mt = cleanTitle.match(p.re);
        if (mt && mt.index > 1) {
          const cand = cleanSeriesName(mt[p.serGroup], author);
          if (cand) {
            series = cand;
            seriesIndex = parseNumberWord(mt[p.idxGroup]);
            const stripped = cleanTitle.slice(0, mt.index).replace(/\s+/g, ' ').trim();
            if (stripped.length >= 2) cleanTitle = stripped;
            break;
          }
        }
      }
    }

    // Pattern: "(A Sherlock Holmes Novel)", ": A Jack Reacher Novel", "--A Murderbot Diaries Book"
    if (!series && cleanTitle) {
      const novelOfRe =
        /(?:\s*[\(\[]\s*|\s*(?:[:\-–—_]+)\s*)(?:(?:an?|the)\s+)?(?:tales?\s+of\s+(?:the\s+)?)?([A-Z0-9][\wÀ-ỹ\s'&,.-]{2,48}?)\s+(?:novel|novella|mystery|mysteries|thriller|adventure|adventures|story|stories|case|cases|chronicle|chronicles|trilogy|duology|quartet|saga|sequence|files|investigations|diaries)\s*[\)\]]?$/i;
      const m = cleanTitle.match(novelOfRe);
      if (m) {
        const cand = cleanSeriesName(m[1], author);
        if (cand) {
          series = cand;
          const stripped = cleanTitle.slice(0, m.index).replace(/\s+/g, ' ').trim();
          if (stripped.length >= 2) cleanTitle = stripped;
        }
      } else {
        const talesOnlyRe = /\s*(?:[:\-–—_]+)\s*(?:an?\s+)?tales?\s+of\s+(?:the\s+)?([A-Z0-9][\w\s'&.-]{2,40})$/i;
        const mt = cleanTitle.match(talesOnlyRe);
        if (mt) {
          const cand = cleanSeriesName(mt[1], author);
          if (cand) {
            series = cand;
            const stripped = cleanTitle.slice(0, mt.index).replace(/\s+/g, ' ').trim();
            if (stripped.length >= 2) cleanTitle = stripped;
          }
        }
      }
    }

    // Pattern: "Đấu Phá Thương Khung - Tập 3" / "Title - Quyển 2" / "Title - Cuốn 4" / "Vol. III" (only when prefix is NOT the author!)
    if (!series && cleanTitle) {
      const viRe = /^(.{2,55}?)\s*[-–—:,]?\s*(?:tập|tap|quyển|quyen|phần|phan|cuốn|cuon|book|vol\.?|volume|part|no\.?)\s*(\d+(?:\.\d+)?|[ivxl]+)\b/i;
      const m = cleanTitle.match(viRe);
      if (m) {
        const cand = cleanSeriesName(m[1], author);
        const idx = parseNumberWord(m[2]);
        if (cand && idx != null && !Number.isNaN(idx) && idx >= 0 && idx < 500) {
          series = cand;
          seriesIndex = idx;
        }
      }
    }

    // Pattern in description: "Book One of the Kingkiller Chronicle", "first in the 4MK Thriller series", "sixth novel of the ... Sun Eater series"
    if (!series && description) {
      const descPatterns = [
        {
          re: /\b(?:book|volume|novel|novella|installment|part)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|prequel|[ivxl]{1,5}|\d+(?:\.\d+)?)\s+(?:of|in)\s+(?:the\s+)?(?:[a-z]+[- ][a-z]+\s+)?([A-Z0-9][A-Za-z0-9',\s&-]{2,48}?)\s+(?:series|trilogy|duology|saga|quartet|cycle|sequence)\b/i,
          idxGroup: 1,
          serGroup: 2,
        },
        {
          re: /\b(?:book|volume|novel|novella|installment|part)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|prequel|[ivxl]{1,5}|\d+(?:\.\d+)?)\s+(?:of|in)\s+(?:the\s+)?([A-Z0-9][A-Za-z0-9',\s&-]{2,48}?\s+chronicles?)\b/i,
          idxGroup: 1,
          serGroup: 2,
        },
        {
          re: /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|prequel|\d+(?:st|nd|rd|th))\s+(?:(?:book|novel|novella|installment|thriller|mystery|entry)\s+)?(?:in|of)\s+(?:the\s+)?(?:[a-z]+[- ][a-z]+\s+)?([A-Z0-9][A-Za-z0-9',\s&-]{2,48}?)\s+(?:series|trilogy|duology|saga|sequence|mysteries|mystery|thriller|chronicles?|quartet|cycle)\b/i,
          idxGroup: 1,
          serGroup: 2,
        },
        {
          // Vietnamese description pattern: "tập thứ hai trong bộ truyện ...", "cuốn đầu tiên của loạt tiểu thuyết ..."
          re: /(?:tập|cuốn|quyển|phần)\s+(?:thứ\s+)?(đầu\s+tiên|mở\s+đầu|nhất|hai|nhì|ba|bốn|tư|năm|sáu|bảy|tám|chín|mười|\d+(?:\.\d+)?)\s+(?:trong|của)\s+(?:bộ\s+truyện|bộ\s+tiểu\s+thuyết|loạt\s+truyện|loạt\s+tiểu\s+thuyết|bộ\s+ba|series)\s+["“'‘]?([A-ZÀ-Ỹ0-9][\wÀ-ỹ\s'&.-]{2,48}?)["”'’]?(?=\s*(?:của|do|,|\.|\(|—|$))/i,
          idxGroup: 1,
          serGroup: 2,
        },
      ];
      for (const p of descPatterns) {
        const md = description.match(p.re);
        if (md) {
          const cand = cleanSeriesName(md[p.serGroup], author);
          if (cand) {
            series = cand;
            const tok = String(md[p.idxGroup] || '').replace(/(st|nd|rd|th)$/i, '');
            seriesIndex = parseNumberWord(tok);
            break;
          }
        }
      }
    }

    // Index fallback from filename/title/description if series already known
    if (series && seriesIndex == null) {
      seriesIndex = extractVolumeIndexHint(title, fileName, description, series);
    }

    // Clean leftover subtitle noise from title (e.g. ": A Novel", "_ A Novel", leading bullets, unclosed trailing parens)
    cleanTitle = cleanTitle
      .replace(/^[•·*]+\s*/, '')
      .replace(/^Novels20\d{2}-/i, '')
      .replace(/\s*[_:]\s*An?\s+(?:Novel|Thriller|Mystery|Psychological\s+Thriller|Domestic\s+Thriller)\s*$/i, '')
      .replace(/\s*\(Previously\s+Published\s+As\b[^)]*\)?\s*$/i, '')
      .replace(/\s*\(\d\)\s*$/, '')
      .replace(/^(.{3,}?)\s*\([^()]{3,}$/, '$1')
      .trim();

    return { cleanTitle: cleanTitle || title, series, seriesIndex, subSeries, subSeriesIndex };
  }

  function parseFilenameMeta(fileName) {
    let base = normalizeVolumeDecimals(decodeEntities(String(fileName || '')).replace(/\.(epub|pdf|azw3|mobi)$/i, ''));
    base = base.replace(/^_?OceanofPDF\.com_/i, '');
    base = base.replace(/^Novels20\d{2}-/i, '');
    base = base.replace(/\s*\((?:z-library|z-lib|1lib)[^)]*\)/gi, '');
    base = base.replace(/\s*--\s*Anna[’']?s Archive.*$/i, '');
    base = base.replace(/\s*\[(?:epub|pdf|azw3|mobi|kf8|ebook[^\]]*|retail|v\d+|converted)\]\s*/gi, ' ').trim();
    // Strip trailing Windows duplicate counter like " (1)" ONLY when preceded by another paren or author
    base = base.replace(/(\))\s*\(\d\)$/, '$1').trim();

    let title = base;
    let author = '';
    let series = '';
    let seriesIndex = null;
    let subSeries = '';
    let subSeriesIndex = null;

    if (base.includes(' -- ')) {
      const parts = base.split(' -- ').map((s) => s.trim()).filter(Boolean);
      title = (parts[0] || base)
        .replace(/\s+_\s*/g, ': ')
        .replace(/_\s+/g, ': ')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (parts[1] && !/^\d{4}$/.test(parts[1]) && !/^none$/i.test(parts[1])) {
        author = normalizeAuthor(parts[1].replace(/\[[^\]]+\]/g, '').replace(/_/g, ' '));
      }

      // Anna's Archive parts[0] sometimes has "Connelly, Michael - Mickey Haller 06 - The Law of Innocence" or "Author - Title"
      if (/\s-\s/.test(title)) {
        const subParts = title.split(/\s-\s/).map((s) => s.trim()).filter(Boolean);
        if (subParts.length >= 2 && author && isSeriesSameAsAuthor(normalizeAuthor(subParts[0]), author)) {
          if (subParts.length >= 3) {
            const midM = subParts[1].match(/^(.+?)\s+(?:#|\[\s*#?)?0*(\d{1,3}(?:\.\d+)?)\]?$/);
            const candMid = midM ? cleanSeriesName(midM[1], author) : '';
            if (midM && candMid) {
              series = candMid;
              seriesIndex = parseFloat(midM[2]);
              title = subParts.slice(2).join(' - ');
            } else {
              title = subParts.slice(1).join(' - ');
            }
          } else {
            title = subParts[1];
          }
        }
      }

      // Anna's Archive often stores series in parts[2]: "Gabriel Allon, 4, 2003" or "Joe Ledger, 5_5, 2013" or "Alex Cross, bk_ 20"
      if (parts[2]) {
        const seg = normalizeVolumeDecimals(parts[2].replace(/bk_\s*/i, '#'))
          .replace(/_/g, ' ')
          .trim();
        const segMatch = seg.match(
          /^([A-Z0-9][^;()]{1,52}?)(?:[,:\s]+)(?:#|book\s+|vol\.?\s*)?(\d+(?:\.\d+)?)\b/i
        );
        if (segMatch) {
          const idx = parseFloat(segMatch[2]);
          const cand = cleanSeriesName(segMatch[1], author);
          if (cand && !Number.isNaN(idx) && idx >= 0 && idx < 500 && !(idx >= 1800 && idx <= 2099)) {
            series = series || cand;
            seriesIndex = seriesIndex ?? idx;
          } else if (cand && idx >= 1900 && idx <= 2099) {
            // Unnumbered series followed by publication year, e.g. "Golden Apple Trilogy, 2016"
            if (
              /\b(?:trilogy|duology|quartet|chronicles?|saga|sequence|mysteries|series)\b/i.test(segMatch[1]) &&
              !/\b(?:press|publish|books|house|penguin|harper|simon|hachette|macmillan|knopf|bantam|vintage|anchor|scribner|dutton|putnam|minotaur|berkley|tor|orbit|hodder|piatkus|sphere|orion|bloomsbury|doubleday|little,\s*brown|st\.?\s*martin)\b/i.test(
                segMatch[1]
              )
            ) {
              series = series || cand;
            }
          }
        }
      }
    } else if (base.includes('_-_')) {
      const parts = base.split('_-_').map((s) => s.replace(/_/g, ' ').trim()).filter(Boolean);
      if (parts.length >= 3 && /^\d{1,3}(?:\.\d+)?$/.test(parts[0])) {
        // e.g. "_OceanofPDF.com_33_-_Birder_She_Wrote_-_Donna_Andrews.epub"
        const idx = parseFloat(parts[0]);
        if (!Number.isNaN(idx) && idx >= 0 && idx < 500) seriesIndex = idx;
        title = parts.slice(1, -1).join(' - ');
        author = normalizeAuthor(parts[parts.length - 1].replace(/\(\d+\)$/, '').trim());
      } else if (parts.length >= 3) {
        const tailAuthor = normalizeAuthor(parts[parts.length - 1].replace(/\(\d+\)$/, '').trim());
        const leadM = parts[0].match(/^([A-Z][\wÀ-ỹ\s'&,.-]{2,42}?)\s+#?0*(\d{1,3}(?:\.\d+)?)$/);
        if (leadM) {
          const cand = cleanSeriesName(leadM[1], tailAuthor);
          if (cand) series = cand;
          seriesIndex = parseFloat(leadM[2]);
          title = parts.slice(1, -1).join(' - ');
          author = tailAuthor;
        } else {
          title = parts.slice(0, -1).join(' - ');
          author = tailAuthor;
        }
      } else {
        title = parts[0] || base;
        if (parts[1]) {
          author = normalizeAuthor(parts[1].replace(/\(\d+\)$/, '').trim());
        }
      }
    } else {
      // Z-Library format: "Title (Series 24) (Author Name)" or "Title (Author Name)"
      const trailingParens = base.match(/^(.*?\S)\s*\(([^()]{3,64})\)\s*$/);
      if (trailingParens) {
        const inside = trailingParens[2].trim();
        const looksLikeSeriesWithNum = /(?:#|book\s+|vol\.?\s*|tập\s+|\s)\d+(?:\.\d+)?$/i.test(inside);
        if (
          !looksLikeSeriesWithNum &&
          !/\b(trilogy|duology|quartet|series|saga|chronicles?|mysteries|mystery|club|edition|unabridged)\b/i.test(inside)
        ) {
          const cleanedInside = inside
            .replace(/,?\s*[^,()]*\((?:translat|editor|illustrat)[^)]*\).*$/i, '')
            .replace(/\s+etc\.?$/i, '')
            .trim();
          const candAuthor = normalizeAuthor(cleanedInside);
          if (!isUnknownAuthor(candAuthor)) {
            author = candAuthor;
            base = trailingParens[1].trim();
            title = base;
          }
        }
      }

      if (/\s-\s/.test(base)) {
        const parts = base.split(/\s-\s/).map((s) => s.replace(/_/g, ' ').trim()).filter(Boolean);
        if (parts.length >= 3) {
          // Vietnamese/volume pattern: "Đấu Phá Thương Khung - Tập 2 - Thiên Tàm Thổ Đậu"
          const volMatch = parts[1].match(/^(?:tập|quyển|phần|book|vol\.?|volume|part|#)\s*(\d+(?:\.\d+)?)$/i);
          if (volMatch) {
            const tailAuthor = normalizeAuthor(parts.slice(2).join(' - '));
            const cand = cleanSeriesName(parts[0], tailAuthor);
            if (cand) series = cand;
            seriesIndex = parseFloat(volMatch[1]);
            title = `${parts[0]} - ${parts[1]}`;
            author = tailAuthor;
          } else {
            // Common Calibre/eBook naming: "Author - Series 01 - Title"
            const midMatch = parts[1].match(/^(.+?)\s+(?:#|\[\s*#?)?0*(\d+(?:\.\d+)?)\]?$/);
            const headAuthor = normalizeAuthor(parts[0]);
            const candSeries = midMatch ? cleanSeriesName(midMatch[1], headAuthor) : '';
            if (midMatch && candSeries) {
              author = headAuthor;
              series = candSeries;
              seriesIndex = parseFloat(midMatch[2]);
              title = parts.slice(2).join(' - ');
            } else {
              title = parts[0];
              author = normalizeAuthor(parts[parts.length - 1]);
            }
          }
        } else if (parts.length === 2) {
          // 1) "Series 01.0 - Title" or "Hope Street Church Mystery [06] - Title"
          const leftSeriesMatch = parts[0].match(
            /^([A-Z0-9][\wÀ-ỹ\s'&,.-]{2,50}?)\s+(?:#|\[\s*#?)?0*(\d{1,3}(?:\.\d+)?)\]?$/
          );
          // 2) "Cold Blood - Detective Erika Foster 5" (when author was already stripped from Z-Lib paren!)
          const rightSeriesMatch = author
            ? parts[1].match(/^([A-Z0-9][\wÀ-ỹ\s'&,.-]{2,50}?)\s+(?:#|\[\s*#?)?0*(\d{1,3}(?:\.\d+)?)\]?$/)
            : null;

          if (leftSeriesMatch) {
            const leftPrefix = leftSeriesMatch[1].trim();
            const leftIdx = parseFloat(leftSeriesMatch[2]);
            if (author && isSeriesSameAsAuthor(leftPrefix, author)) {
              title = parts[1];
              seriesIndex = leftIdx;
            } else {
              const cand = cleanSeriesName(leftPrefix, author);
              if (cand && leftIdx >= 0 && leftIdx < 500) {
                series = cand;
                seriesIndex = leftIdx;
                title = parts[1];
              } else {
                title = parts[0];
                if (!author) author = normalizeAuthor(parts[1]);
              }
            }
          } else if (rightSeriesMatch) {
            const cand = cleanSeriesName(rightSeriesMatch[1], author);
            if (cand) {
              title = parts[0];
              series = cand;
              seriesIndex = parseFloat(rightSeriesMatch[2]);
            } else {
              title = parts[0];
              if (!author) author = normalizeAuthor(parts[1]);
            }
          } else {
            title = parts[0];
            if (!author) author = normalizeAuthor(parts[1]);
          }
        }
      } else {
        title = base.replace(/_/g, ' ').trim();
      }
    }

    // Pre-check "Title #19 _ Series_ Book 19" or "Title _ Series Series, Book 4" BEFORE leadSeq!
    const earlySub = title.match(
      /^(.{2,60}?)\s*(?:[:•—–]|\s-\s|\s+_\s*|\s*_\s+)\s*([A-Z][\wÀ-ỹ\s'&,.-]{2,48}?)(?:[,:\s]+)(?:series[,:\s]+)?(?:#|book\s+|bk\.?\s*|vol\.?\s*|tập\s+|quyển\s+)(\d+(?:\.\d+)?)\b/i
    );
    if (earlySub) {
      const cand = cleanSeriesName(earlySub[2], author);
      const idx = parseFloat(earlySub[3]);
      if (cand && !Number.isNaN(idx) && idx < 500) {
        series = series || cand;
        seriesIndex = seriesIndex ?? idx;
        title = earlySub[1].replace(/\s*#\d+(?:\.\d+)?\s*$/, '').trim();
      }
    }

    // Handle leading "[Series 04] • Title", "Series 04_ Title", "Series 01-Title", or "Prefix 08 Title"
    const leadBracket = title.match(/^\[([^[\]]{2,52}?)\s+#?(\d+(?:\.\d+)?)\]\s*[•\-–—:]*\s*(.+)$/);
    if (leadBracket) {
      const idx = parseFloat(leadBracket[2]);
      const restTitle = leadBracket[3].trim();
      const cand = cleanSeriesName(leadBracket[1], author);
      if (restTitle.length >= 2 && !Number.isNaN(idx)) {
        title = restTitle;
        seriesIndex = seriesIndex ?? idx;
        if (cand && !series) series = cand;
      }
    } else if (!series) {
      const leadSeq = title.match(
        /^([A-Z][\wÀ-ỹ\s'&,.-]{2,42}?)\s+(\d{1,2}(?:\.\d+)?)(?:\s*[_:\-–—]\s*|\s+)(.+)$/
      );
      if (leadSeq) {
        const prefix = leadSeq[1].trim();
        const idx = parseFloat(leadSeq[2]);
        const restTitle = leadSeq[3].trim();
        if (restTitle.length >= 2 && !Number.isNaN(idx) && idx > 0 && idx < 200) {
          if (author && isSeriesSameAsAuthor(prefix, author)) {
            // Prefix is the Author (e.g. "Lee Child 08 The Enemy") — strip author & number from title, NEVER set series = author!
            title = restTitle;
            seriesIndex = seriesIndex ?? idx;
          } else if (!author && /^[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(prefix) && /^\d{2}$/.test(leadSeq[2])) {
            // Pattern "Lee Child 08 The Enemy" when author wasn't known yet: treat prefix as candidate author, NOT series!
            author = normalizeAuthor(prefix);
            title = restTitle;
            seriesIndex = seriesIndex ?? idx;
          } else {
            const cand = cleanSeriesName(prefix, author);
            if (cand && !series) series = cand;
            seriesIndex = seriesIndex ?? idx;
            title = restTitle;
          }
        }
      }
    }

    const fromTitle = extractSeriesFromText(title, fileName, '', author);
    if (!series && fromTitle.series) {
      series = fromTitle.series;
      seriesIndex = seriesIndex ?? fromTitle.seriesIndex;
    }
    if (!subSeries && fromTitle.subSeries) {
      subSeries = fromTitle.subSeries;
      subSeriesIndex = subSeriesIndex ?? fromTitle.subSeriesIndex;
    }
    if (fromTitle.cleanTitle && fromTitle.cleanTitle.length >= 2) {
      title = fromTitle.cleanTitle;
    }
    if (series && isSeriesSameAsAuthor(series, author)) {
      series = '';
    }

    return {
      title: title || 'Untitled',
      author: author || 'Unknown Author',
      series,
      seriesIndex,
      subSeries,
      subSeriesIndex,
    };
  }

  // Canonical Genre Alias Map (unifies Goodreads, Open Library, Google Books, legacy overrides & Vietnamese labels)
  const GENRE_CANONICAL_MAP = {
    'science fiction': 'Sci-Fi',
    'sci-fi': 'Sci-Fi',
    'sci fi': 'Sci-Fi',
    'sf': 'Sci-Fi',
    'history': 'History & Society',
    'history & society': 'History & Society',
    'history & social': 'History & Society',
    'social science': 'History & Society',
    'self-help': 'Self-Help & Productivity',
    'self help': 'Self-Help & Productivity',
    'self-help & psychology': 'Self-Help & Productivity',
    'self-help & productivity': 'Self-Help & Productivity',
    'personal development': 'Self-Help & Productivity',
    'philosophy': 'Psychology & Philosophy',
    'psychology': 'Psychology & Philosophy',
    'psychology & philosophy': 'Psychology & Philosophy',
    'business': 'Business & Finance',
    'business & economics': 'Business & Finance',
    'business & finance': 'Business & Finance',
    'economics': 'Business & Finance',
    'finance': 'Business & Finance',
    'science': 'Science & Tech',
    'science & technology': 'Science & Tech',
    'science & tech': 'Science & Tech',
    'technology': 'Science & Tech',
    'literary fiction': 'Classic & Literary Fiction',
    'contemporary fiction': 'Classic & Literary Fiction',
    'contemporary': 'Classic & Literary Fiction',
    'classic & literary fiction': 'Classic & Literary Fiction',
    'classic literature': 'Classic Literature',
    'classics': 'Classic Literature',
    'classic': 'Classic Literature',
    'crime & detective': 'Mystery & Detective',
    'crime': 'Mystery & Detective',
    'mystery': 'Mystery & Detective',
    'mystery & detective': 'Mystery & Detective',
    'mystery & suspense': 'Mystery & Detective',
    'detective': 'Mystery & Detective',
    'espionage & thriller': 'Espionage & Spy',
    'thriller': 'Thriller & Suspense',
    'thriller & suspense': 'Thriller & Suspense',
    'suspense': 'Thriller & Suspense',
    'fantasy & magical': 'Fantasy',
    'fantasy': 'Fantasy',
    'romance': 'Romance',
    'horror': 'Horror',
    'historical fiction': 'Historical Fiction',
    'historical': 'Historical Fiction',
    'biography': 'Biography & Memoir',
    'memoir': 'Biography & Memoir',
    'biography & memoir': 'Biography & Memoir',
    'light novel': 'Light Novel & Manga',
    'manga': 'Light Novel & Manga',
    'light novel & manga': 'Light Novel & Manga',
    'adventure': 'Adventure & Action',
    'action & adventure': 'Adventure & Action',
    'adventure & action': 'Adventure & Action',
    'essays': 'Essays & Travel',
    'travel': 'Essays & Travel',
    'essays & travel': 'Essays & Travel',
    'children': 'Children & Middle Grade',
    "children's": 'Children & Middle Grade',
    'middle grade': 'Children & Middle Grade',
    'children & middle grade': 'Children & Middle Grade',
    'young adult': 'Young Adult',
    'ya': 'Young Adult',
    'general fiction': 'General Fiction',
    // Granular Goodreads Sub-Genre Shelves
    'domestic noir': 'Domestic Noir',
    'domestic thriller': 'Domestic Noir',
    'domestic suspense': 'Domestic Noir',
    'domestic': 'Domestic Noir',
    'amateur sleuth': 'Amateur Sleuth',
    'amateur sleuths': 'Amateur Sleuth',
    'amateur detective': 'Amateur Sleuth',
    'whodunit': 'Whodunit',
    'whodunnit': 'Whodunit',
    'locked room': 'Whodunit',
    'locked room mystery': 'Whodunit',
    'locked-room mystery': 'Whodunit',
    'classic mystery': 'Whodunit',
    'golden age mystery': 'Whodunit',
    'murder mystery': 'Whodunit',
    'cozy mystery': 'Cozy Mystery',
    'cozy mysteries': 'Cozy Mystery',
    'cosy mystery': 'Cozy Mystery',
    'culinary mystery': 'Cozy Mystery',
    'cozy': 'Cozy Mystery',
    'police procedural': 'Police Procedural',
    'police procedurals': 'Police Procedural',
    'detective procedural': 'Police Procedural',
    'psychological thriller': 'Psychological Thriller',
    'psychological suspense': 'Psychological Thriller',
    'psych thriller': 'Psychological Thriller',
    'historical mystery': 'Historical Mystery',
    'historical detective': 'Historical Mystery',
    'victorian mystery': 'Historical Mystery',
    'regency mystery': 'Historical Mystery',
    'private investigator': 'Private Investigator',
    'private eye': 'Private Investigator',
    'pi mystery': 'Private Investigator',
    'hardboiled': 'Private Investigator',
    'hard-boiled': 'Private Investigator',
    'noir': 'Private Investigator',
    'nordic noir': 'Nordic Noir',
    'scandinavian noir': 'Nordic Noir',
    'scandi noir': 'Nordic Noir',
    'nordic crime': 'Nordic Noir',
    'forensic': 'Forensic & Crime',
    'forensic mystery': 'Forensic & Crime',
    'forensic thriller': 'Forensic & Crime',
    'forensic crime': 'Forensic & Crime',
    'forensic & crime': 'Forensic & Crime',
    'medical thriller': 'Forensic & Crime',
    'true crime': 'Forensic & Crime',
    'legal thriller': 'Legal Thriller',
    'courtroom thriller': 'Legal Thriller',
    'courtroom drama': 'Legal Thriller',
    'espionage': 'Espionage & Spy',
    'spy': 'Espionage & Spy',
    'spy thriller': 'Espionage & Spy',
    'spy fiction': 'Espionage & Spy',
    'espionage & spy': 'Espionage & Spy',
    'political thriller': 'Espionage & Spy',
    'action thriller': 'Action Thriller',
    'crime thriller': 'Action Thriller',
    'conspiracy thriller': 'Action Thriller',
    'techno-thriller': 'Action Thriller',
    'serial killer': 'Serial Killer & Dark Crime',
    'serial killers': 'Serial Killer & Dark Crime',
    'serial killer & dark crime': 'Serial Killer & Dark Crime',
    'dark crime': 'Serial Killer & Dark Crime',
    'gothic': 'Gothic & Haunted',
    'gothic horror': 'Gothic & Haunted',
    'gothic fiction': 'Gothic & Haunted',
    'gothic mystery': 'Gothic & Haunted',
    'haunted house': 'Gothic & Haunted',
    'ghost story': 'Gothic & Haunted',
    'ghost stories': 'Gothic & Haunted',
    'gothic & haunted': 'Gothic & Haunted',
    'supernatural horror': 'Supernatural & Body Horror',
    'body horror': 'Supernatural & Body Horror',
    'cosmic horror': 'Supernatural & Body Horror',
    'lovecraftian': 'Supernatural & Body Horror',
    'paranormal horror': 'Supernatural & Body Horror',
    'supernatural & body horror': 'Supernatural & Body Horror',
    'slasher': 'Supernatural & Body Horror',
    'dystopia': 'Dystopian & Near-Future',
    'dystopian': 'Dystopian & Near-Future',
    'post-apocalyptic': 'Dystopian & Near-Future',
    'post apocalyptic': 'Dystopian & Near-Future',
    'apocalyptic': 'Dystopian & Near-Future',
    'near future': 'Dystopian & Near-Future',
    'near-future': 'Dystopian & Near-Future',
    'dystopian & near-future': 'Dystopian & Near-Future',
    'speculative fiction': 'Dystopian & Near-Future',
    'space opera': 'Space Opera & Sci-Fi',
    'military sci-fi': 'Space Opera & Sci-Fi',
    'space opera & sci-fi': 'Space Opera & Sci-Fi',
    'first contact': 'Space Opera & Sci-Fi',
    'cyberpunk': 'Cyberpunk & Tech Sci-Fi',
    'futuristic': 'Cyberpunk & Tech Sci-Fi',
    'tech thriller': 'Cyberpunk & Tech Sci-Fi',
    'cyberpunk & tech sci-fi': 'Cyberpunk & Tech Sci-Fi',
    'time travel': 'Cyberpunk & Tech Sci-Fi',
    'romantasy': 'Romantasy',
    'romantic fantasy': 'Romantasy',
    'fantasy romance': 'Romantasy',
    'epic fantasy': 'Epic & High Fantasy',
    'high fantasy': 'Epic & High Fantasy',
    'dark fantasy': 'Epic & High Fantasy',
    'grimdark': 'Epic & High Fantasy',
    'sword and sorcery': 'Epic & High Fantasy',
    'epic & high fantasy': 'Epic & High Fantasy',
    'mythology': 'Mythological Retelling',
    'mythological': 'Mythological Retelling',
    'mythological retelling': 'Mythological Retelling',
    'greek mythology': 'Mythological Retelling',
    'retellings': 'Mythological Retelling',
    'fairy tale retelling': 'Mythological Retelling',
    'urban fantasy': 'Urban & Cozy Fantasy',
    'cozy fantasy': 'Urban & Cozy Fantasy',
    'paranormal fantasy': 'Urban & Cozy Fantasy',
    'magical realism': 'Urban & Cozy Fantasy',
    'urban & cozy fantasy': 'Urban & Cozy Fantasy',
    'contemporary romance': 'Contemporary Romance',
    'rom-com': 'Contemporary Romance',
    'romantic comedy': 'Contemporary Romance',
    'small town romance': 'Contemporary Romance',
    'chick lit': 'Contemporary Romance',
    'dark romance': 'Dark & Steamy Romance',
    'erotica': 'Dark & Steamy Romance',
    'erotic romance': 'Dark & Steamy Romance',
    'steamy romance': 'Dark & Steamy Romance',
    'dark & steamy romance': 'Dark & Steamy Romance',
    'historical romance': 'Historical Romance',
    'regency romance': 'Historical Romance',
    'ya mystery': 'YA Mystery & Thriller',
    'ya thriller': 'YA Mystery & Thriller',
    'young adult mystery': 'YA Mystery & Thriller',
    'young adult thriller': 'YA Mystery & Thriller',
    'teen thriller': 'YA Mystery & Thriller',
    'ya mystery & thriller': 'YA Mystery & Thriller',
    'healing fiction': 'Healing & Cozy Fiction',
    'cozy fiction': 'Healing & Cozy Fiction',
    'comfort read': 'Healing & Cozy Fiction',
    'slice of life': 'Healing & Cozy Fiction',
    'healing & cozy fiction': 'Healing & Cozy Fiction',
    'feminism': 'Feminism & Gender',
    'feminist': 'Feminism & Gender',
    'gender studies': 'Feminism & Gender',
    'womens studies': 'Feminism & Gender',
    'feminism & gender': 'Feminism & Gender',
    'health': 'Health & Body Science',
    'medicine': 'Health & Body Science',
    'womens health': 'Health & Body Science',
    'health & body science': 'Health & Body Science',
    // --- Vietnamese / dtv-ebook.com.vn Genre & Tag Canonical Aliases ---
    'xianxia & cultivation': 'Xianxia & Cultivation',
    'tiên hiệp': 'Xianxia & Cultivation',
    'tien hiep': 'Xianxia & Cultivation',
    'tu tiên': 'Xianxia & Cultivation',
    'tu chân': 'Xianxia & Cultivation',
    'xianxia': 'Xianxia & Cultivation',
    'cultivation': 'Xianxia & Cultivation',
    'wuxia & martial arts': 'Wuxia & Martial Arts',
    'kiếm hiệp': 'Wuxia & Martial Arts',
    'kiem hiep': 'Wuxia & Martial Arts',
    'võ hiệp': 'Wuxia & Martial Arts',
    'vo hiep': 'Wuxia & Martial Arts',
    'kiếm hiệp - võ hiệp': 'Wuxia & Martial Arts',
    'kiếm hiệp · võ hiệp': 'Wuxia & Martial Arts',
    'wuxia': 'Wuxia & Martial Arts',
    'xuanhuan & superpowers': 'Xuanhuan & Superpowers',
    'huyền ảo': 'Xuanhuan & Superpowers',
    'huyen ao': 'Xuanhuan & Superpowers',
    'huyền huyễn': 'Xuanhuan & Superpowers',
    'huyen huyen': 'Xuanhuan & Superpowers',
    'dị năng': 'Xuanhuan & Superpowers',
    'di nang': 'Xuanhuan & Superpowers',
    'dị giới': 'Xuanhuan & Superpowers',
    'xuanhuan': 'Xuanhuan & Superpowers',
    'time-slip & rebirth': 'Time-Slip & Rebirth',
    'xuyên không': 'Time-Slip & Rebirth',
    'xuyen khong': 'Time-Slip & Rebirth',
    'trọng sinh': 'Time-Slip & Rebirth',
    'trong sinh': 'Time-Slip & Rebirth',
    'trùng sinh': 'Time-Slip & Rebirth',
    'xuyên nhanh': 'Time-Slip & Rebirth',
    'khoái xuyên': 'Time-Slip & Rebirth',
    'xuyên sách': 'Time-Slip & Rebirth',
    'litrpg & infinite flow': 'LitRPG & Infinite Flow',
    'võng du': 'LitRPG & Infinite Flow',
    'vong du': 'LitRPG & Infinite Flow',
    'vô hạn lưu': 'LitRPG & Infinite Flow',
    'vo han luu': 'LitRPG & Infinite Flow',
    'du hí': 'LitRPG & Infinite Flow',
    'du hi': 'LitRPG & Infinite Flow',
    'litrpg': 'LitRPG & Infinite Flow',
    'infinite flow': 'LitRPG & Infinite Flow',
    'ancient romance & palace': 'Ancient Romance & Palace',
    'ngôn tình cổ đại': 'Ancient Romance & Palace',
    'cổ đại': 'Ancient Romance & Palace',
    'co dai': 'Ancient Romance & Palace',
    'cổ trang': 'Ancient Romance & Palace',
    'co trang': 'Ancient Romance & Palace',
    'cung đấu': 'Ancient Romance & Palace',
    'gia đấu': 'Ancient Romance & Palace',
    'trạch đấu': 'Ancient Romance & Palace',
    'điền văn': 'Ancient Romance & Palace',
    'nữ tôn': 'Ancient Romance & Palace',
    'ngôn tình': 'Contemporary Romance',
    'ngon tinh': 'Contemporary Romance',
    'ngôn tình hiện đại': 'Contemporary Romance',
    'hiện đại': 'Contemporary Romance',
    'lãng mạn': 'Contemporary Romance',
    'sắc hiệp': 'Dark & Steamy Romance',
    'sac hiep': 'Dark & Steamy Romance',
    '18+': 'Dark & Steamy Romance',
    'cưỡng thủ hào đoạt': 'Dark & Steamy Romance',
    'danmei & bl': 'Danmei & BL',
    'đam mỹ': 'Danmei & BL',
    'dam my': 'Danmei & BL',
    'cường công thụ sủng': 'Danmei & BL',
    'danmei': 'Danmei & BL',
    'boys love': 'Danmei & BL',
    'bl': 'Danmei & BL',
    'urban & officialdom': 'Urban & Officialdom',
    'đô thị': 'Urban & Officialdom',
    'do thi': 'Urban & Officialdom',
    'quan trường': 'Urban & Officialdom',
    'quan truong': 'Urban & Officialdom',
    'đô thị - quan trường': 'Urban & Officialdom',
    'đô thị · quan trường': 'Urban & Officialdom',
    'tomb raiding & occult': 'Tomb Raiding & Occult',
    'trộm mộ': 'Tomb Raiding & Occult',
    'trom mo': 'Tomb Raiding & Occult',
    'đạo mộ': 'Tomb Raiding & Occult',
    'linh dị': 'Tomb Raiding & Occult',
    'khoa huyen & apocalypse': 'Khoa Huyen & Apocalypse',
    'khoa huyễn': 'Khoa Huyen & Apocalypse',
    'khoa huyen': 'Khoa Huyen & Apocalypse',
    'mạt thế': 'Khoa Huyen & Apocalypse',
    'mat the': 'Khoa Huyen & Apocalypse',
    'gián điệp - phản gián': 'Espionage & Spy',
    'gián điệp': 'Espionage & Spy',
    'phản gián': 'Espionage & Spy',
    'war & military': 'War & Military',
    'chiến tranh': 'War & Military',
    'quân sự': 'War & Military',
    'sử thi': 'War & Military',
    'humor & satire': 'Humor & Satire',
    'hài hước': 'Humor & Satire',
    'hai huoc': 'Humor & Satire',
    'trào phúng': 'Humor & Satire',
    'vietnamese literature': 'Vietnamese Literature',
    'văn học việt nam': 'Vietnamese Literature',
    'van hoc viet nam': 'Vietnamese Literature',
    'tiểu thuyết việt nam': 'Vietnamese Literature',
    'truyện việt nam': 'Vietnamese Literature',
    'poetry & short stories': 'Poetry & Short Stories',
    'thơ': 'Poetry & Short Stories',
    'truyện ngắn': 'Poetry & Short Stories',
    'tuyển tập': 'Poetry & Short Stories',
    'tản văn': 'Essays & Travel',
    'tạp văn': 'Essays & Travel',
    'hồi ký - bút ký': 'Biography & Memoir',
    'hồi ký': 'Biography & Memoir',
    'bút ký': 'Biography & Memoir',
    'tự truyện': 'Biography & Memoir',
    'spirituality & feng shui': 'Spirituality & Feng Shui',
    'phong thủy': 'Spirituality & Feng Shui',
    'tôn giáo': 'Spirituality & Feng Shui',
    'sách tâm linh': 'Spirituality & Feng Shui',
    'tâm linh': 'Spirituality & Feng Shui',
    'education & thinking': 'Education & Thinking',
    'giáo dục': 'Education & Thinking',
    'tư duy': 'Education & Thinking',
    'kỹ năng sống - khởi nghiệp': 'Self-Help & Productivity',
    'kỹ năng sống': 'Self-Help & Productivity',
    'khởi nghiệp': 'Self-Help & Productivity',
    'quản trị - kinh doanh': 'Business & Finance',
    'kinh tế': 'Business & Finance',
    'khoa học - tâm lý học': 'Psychology & Philosophy',
    'sách teen': 'Young Adult',
    'thanh xuân vườn trường': 'Young Adult',
    'cổ tích': 'Children & Middle Grade',
    'truyện dân gian': 'Children & Middle Grade',
    'thiếu nhi': 'Children & Middle Grade',
    'kinh điển': 'Classic Literature',
    'phiêu lưu': 'Adventure & Action',
    'viễn tưởng': 'Sci-Fi',
    'trinh thám': 'Mystery & Detective',
    'kinh dị': 'Horror',
  };

  // Broad umbrella genres -> their specific Goodreads & DTV eBook sub-genres (used to split mega-buckets cleanly!)
  const BROAD_TO_SUBGENRES = {
    'Mystery & Detective': [
      'Whodunit',
      'Amateur Sleuth',
      'Cozy Mystery',
      'Police Procedural',
      'Historical Mystery',
      'Private Investigator',
      'Nordic Noir',
      'Forensic & Crime',
      'Tomb Raiding & Occult',
    ],
    'Thriller & Suspense': [
      'Domestic Noir',
      'Psychological Thriller',
      'Legal Thriller',
      'Espionage & Spy',
      'Action Thriller',
      'Serial Killer & Dark Crime',
      'YA Mystery & Thriller',
    ],
    'Sci-Fi': ['Dystopian & Near-Future', 'Space Opera & Sci-Fi', 'Cyberpunk & Tech Sci-Fi', 'Khoa Huyen & Apocalypse'],
    Fantasy: [
      'Romantasy',
      'Epic & High Fantasy',
      'Mythological Retelling',
      'Urban & Cozy Fantasy',
      'Xianxia & Cultivation',
      'Wuxia & Martial Arts',
      'Xuanhuan & Superpowers',
      'Time-Slip & Rebirth',
      'LitRPG & Infinite Flow',
    ],
    Romance: [
      'Contemporary Romance',
      'Dark & Steamy Romance',
      'Historical Romance',
      'Romantasy',
      'Ancient Romance & Palace',
      'Danmei & BL',
      'Urban & Officialdom',
    ],
    Horror: ['Gothic & Haunted', 'Supernatural & Body Horror', 'Tomb Raiding & Occult'],
    'Historical Fiction': ['Historical Mystery', 'Historical Romance', 'Ancient Romance & Palace', 'War & Military'],
    'Classic & Literary Fiction': [
      'Healing & Cozy Fiction',
      'Classic Literature',
      'Vietnamese Literature',
      'Humor & Satire',
      'Poetry & Short Stories',
    ],
    'Psychology & Philosophy': ['Spirituality & Feng Shui'],
    'Self-Help & Productivity': ['Education & Thinking'],
    'History & Society': ['Feminism & Gender'],
    'Science & Tech': ['Health & Body Science'],
    'Young Adult': ['YA Mystery & Thriller'],
  };

  const CRIME_THRILLER_HORROR_GENRES = new Set([
    'Mystery & Detective',
    'Thriller & Suspense',
    'Horror',
    'Domestic Noir',
    'Psychological Thriller',
    'Whodunit',
    'Amateur Sleuth',
    'Cozy Mystery',
    'Police Procedural',
    'Historical Mystery',
    'Private Investigator',
    'Nordic Noir',
    'Forensic & Crime',
    'Legal Thriller',
    'Espionage & Spy',
    'Action Thriller',
    'Serial Killer & Dark Crime',
    'Gothic & Haunted',
    'Supernatural & Body Horror',
    'YA Mystery & Thriller',
  ]);

  function suppressRedundantBroadGenres(genresList = []) {
    const clean = [];
    const seen = new Set();
    for (const raw of Array.isArray(genresList) ? genresList : []) {
      const g = canonicalizeGenreName(raw);
      if (!g) continue;
      const k = g.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        clean.push(g);
      }
    }
    const present = new Set(clean);
    const hasSpecificCrimeOrThriller =
      BROAD_TO_SUBGENRES['Mystery & Detective'].some((sg) => present.has(sg)) ||
      BROAD_TO_SUBGENRES['Thriller & Suspense'].some((sg) => present.has(sg));
    const filtered = clean.filter((g) => {
      if ((g === 'Mystery & Detective' || g === 'Thriller & Suspense') && hasSpecificCrimeOrThriller) {
        return false;
      }
      const subs = BROAD_TO_SUBGENRES[g];
      if (!subs) return true;
      return !subs.some((sg) => present.has(sg));
    });
    return filtered.length ? filtered : clean;
  }

  function canonicalizeGenreName(name) {
    const raw = decodeEntities(String(name || '')).replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (GENRE_CANONICAL_MAP[lower]) return GENRE_CANONICAL_MAP[lower];
    return raw;
  }

  // Bilingual Granular Goodreads Tag & Genre Taxonomy Rules
  const GENRE_RULES = [
    // --- Granular Mystery & Crime Goodreads Sub-Genres ---
    {
      genre: 'Domestic Noir',
      tag: 'Domestic Noir',
      re: /\b(domestic noir|domestic thriller|domestic suspense|husband'?s secret|wife'?s secret|perfect marriage|missing wife|couple next door|family upstairs|housemaid|surrogate mother|suburban secrets|marriage of lies|unhappy marriage|dark family secret)\b|hôn nhân đen tối|bí mật gia đình|người vợ mất tích|hàng xóm bí ẩn|cuộc hôn nhân hoàn hảo|người giúp việc/i,
    },
    {
      genre: 'Psychological Thriller',
      tag: 'Giật gân tâm lý',
      re: /\b(psychological thriller|psychological suspense|unreliable narrator|gaslight|gaslighting|mind games|twisted truth|amnesia|memory loss|paranoia|obsession|stalker|dark past|everyone here is lying|sometimes i lie|never lie|first lie wins|unputdownable)\b|giật gân tâm lý|tâm lý đen tối|thao túng tâm lý|mất trí nhớ|ám ảnh tâm lý|dối trá|cú lừa ngoạn mục/i,
    },
    {
      genre: 'Whodunit',
      tag: 'Whodunit',
      re: /\b(whodunit|whodunnit|locked[- ]room|impossible crime|country house mystery|isolated island|snowbound|everyone'?s a suspect|every guest is a suspect|golden age mystery|puzzling murder|fair[- ]play mystery|murder party|manor house murder|hercule poirot|orient express|knives out|clue[- ]puzzle)\b|phá án cổ điển|án mạng phòng kín|phòng kín|mọi người đều là nghi phạm|biệt thự cô lập|đảo hoang án mạng|giải đố phá án/i,
    },
    {
      genre: 'Amateur Sleuth',
      tag: 'Amateur Sleuth',
      re: /\b(amateur sleuth|amateur detective|sleuths?|murder club|good girl'?s guide to murder|podcast investigation|true[- ]crime podcast|nosy neighbor|bookshop sleuth|baker sleuth|retired friends? solve|investigates? the murder on her own|takes matters into her own hands|unlikely sleuth|accidental detective)\b|thám tử nghiệp dư|câu lạc bộ phá án|tự mình điều tra|phá án nghiệp dư/i,
    },
    {
      genre: 'Cozy Mystery',
      tag: 'Cozy Mystery',
      re: /\b(cozy mystery|cozy mysteries|cosy mystery|culinary mystery|bakeshop mystery|bakery mystery|donut mystery|bookshop mystery|tea shop mystery|cat cafe mystery|small[- ]town mystery|quaint village|charming mystery|holiday cozy|crafting mystery|gardening mystery)\b|trinh thám nhẹ nhàng|trinh thám ấm áp|tiệm bánh phá án|thị trấn nhỏ yên bình/i,
    },
    {
      genre: 'Police Procedural',
      tag: 'Điều tra cảnh sát',
      re: /\b(police procedural|homicide detective|homicide squad|police lieutenant|detective inspector|chief inspector|dci\b|nypd|lapd|metropolitan police|scotland yard|major crimes|precinct|cold case unit|fbi agent|special agent|detective sergeant|task force|police investigation)\b|điều tra cảnh sát|đội trọng án|thanh tra cảnh sát|trung úy cảnh sát|sở cảnh sát|đội điều tra án mạng|hồ sơ vụ án nguội/i,
    },
    {
      genre: 'Forensic & Crime',
      tag: 'Pháp y · Hình sự',
      re: /\b(forensic|medical examiner|pathologist|autopsy|post[- ]mortem|crime lab|dna evidence|coroner|forensic archaeologist|forensic anthropologist|criminal profiler|behavioral analysis|true crime)\b|pháp y|giám định tử thi|khám nghiệm tử thi|bác sĩ pháp y|tâm lý học tội phạm|phân tích hành vi/i,
    },
    {
      genre: 'Historical Mystery',
      tag: 'Trinh thám lịch sử',
      re: /\b(historical mystery|historical detective|victorian mystery|edwardian mystery|regency mystery|tudor mystery|wartime mystery|1920s mystery|1930s mystery|1940s mystery|medieval mystery|gaslamp mystery|gilded age mystery)\b|trinh thám lịch sử|phá án thời cổ|vụ án thời victoria|kỳ án cổ đại/i,
      excludeIf: /\b(sherlock\s+holmes|arthur\s+conan\s+doyle)\b/i,
    },
    {
      genre: 'Private Investigator',
      tag: 'Thám tử tư',
      re: /\b(private investigator|private detective|private eye|detective agency|hardboiled|hard[- ]boiled|gumshoe|hired to find|consulting detective|baker street)\b|thám tử tư|văn phòng thám tử|thám tử cố vấn/i,
    },
    {
      genre: 'Nordic Noir',
      tag: 'Nordic Noir',
      re: /\b(nordic noir|scandinavian noir|scandi noir|stockholm|oslo|swedish detective|norwegian detective|icelandic mystery|danish crime|nordic crime|frozen swedish forest)\b|trinh thám bắc âu|tội phạm bắc âu/i,
    },
    {
      genre: 'Legal Thriller',
      tag: 'Pháp đình',
      re: /\b(legal thriller|courtroom thriller|defense attorney|criminal defense|prosecutor|trial lawyer|law firm|cross[- ]examination|verdict|jury trial|lincoln lawyer|mickey haller)\b|giật gân pháp đình|luật sư bào chữa|phiên tòa sinh tử|tòa án hình sự/i,
    },
    {
      genre: 'Espionage & Spy',
      tag: 'Tình báo · Điệp viên',
      re: /\b(espionage|spy thriller|spy fiction|intelligence agency|secret agent|double agent|cia operative|mi6|mossad|kgb|cold war spy|covert operation|slough house|counterintelligence|intelligence officer)\b|tình báo|điệp viên|gián điệp|điệp vụ tuyệt mật|mật vụ/i,
    },
    {
      genre: 'Action Thriller',
      tag: 'Hành động · Truy đuổi',
      re: /\b(action thriller|conspiracy thriller|manhunt|on the run|fugitive|assassin|mercenary|cartel|drug war|hostage rescue|high[- ]stakes chase|ticking clock|global conspiracy|special forces|ex[- ]military)\b|hành động giật gân|truy đuổi nghẹt thở|sát thủ chuyên nghiệp|âm mưu toàn cầu|giải cứu con tin|tập đoàn ma túy/i,
    },
    {
      genre: 'Serial Killer & Dark Crime',
      tag: 'Sát nhân hàng loạt',
      re: /\b(serial killer|serial murderer|twisted killer|sadistic killer|copycat killer|cat[- ]and[- ]mouse|abducted women|missing girls|dark crime|grim crime|signature kill|hunting a monster)\b|sát nhân hàng loạt|kẻ giết người hàng loạt|tên sát nhân biến thái|mèo vờn chuột/i,
    },
    // --- Granular Horror Goodreads Sub-Genres ---
    {
      genre: 'Gothic & Haunted',
      tag: 'Gothic · Ma ám',
      re: /\b(gothic horror|gothic thriller|gothic mystery|gothic fiction|haunted house|haunted mansion|crumbling estate|cliffside mansion|ghost story|ghosts?|apparition|spectral|cursed house|isolated manor|seance|eerie estate)\b|kinh dị gothic|ngôi nhà ma ám|biệt thự ma ám|hồn ma|bóng ma|lời nguyền cổ/i,
    },
    {
      genre: 'Supernatural & Body Horror',
      tag: 'Kinh dị siêu nhiên',
      re: /\b(supernatural horror|body horror|cosmic horror|lovecraftian|occult|exorcism|demonic|possession|slasher|macabre|zombie|zombies|eldritch|grotesque|cannibal|parasite|quarantined island|nightmare creature)\b|kinh dị siêu nhiên|trừ tà|ác quỷ|quỷ ám|kinh dị cơ thể|xác sống|linh dị/i,
    },
    // --- Granular Sci-Fi Goodreads Sub-Genres ---
    {
      genre: 'Dystopian & Near-Future',
      tag: 'Phản địa đàng',
      re: /\b(dystopia|dystopian|post[- ]apocalyptic|apocalyptic|near[- ]future|totalitarian|authoritarian regime|reproductive rights|fertility crisis|surveillance state|collapse of society|outbreak|pandemic|emp|self[- ]driving cars|marriage act|speculative fiction)\b|phản địa đàng|hậu tận thế|tận thế|tương lai gần|xã hội kiểm soát|dịch bệnh toàn cầu/i,
    },
    {
      genre: 'Space Opera & Sci-Fi',
      tag: 'Space Opera',
      re: /\b(space opera|spaceship|starship|interstellar|galaxy|galactic empire|alien civilization|mars colony|orbital|terraforming|deep space|fleet|military sci[- ]fi|first contact|exoplanet)\b|sử thi không gian|đế chế thiên hà|phi thuyền|vũ trụ bao la|thuộc địa sao hỏa|người ngoài hành tinh/i,
    },
    {
      genre: 'Cyberpunk & Tech Sci-Fi',
      tag: 'Cyberpunk · Công nghệ',
      re: /\b(cyberpunk|artificial intelligence|cybernetic|android|virtual reality|simulation|quantum|dna match|genetic engineering|futuristic new york|year 205\d|year 206\d|time travel|multiverse|tech thriller)\b|công nghệ tương lai|trí tuệ nhân tạo|thực tế ảo|du hành thời gian|đa vũ trụ|thế giới mạng/i,
    },
    // --- Granular Fantasy Goodreads Sub-Genres ---
    {
      genre: 'Romantasy',
      tag: 'Romantasy',
      re: /\b(romantasy|romantic fantasy|fantasy romance|fae|faerie|fated mates?|high lord|shadow daddy|court of|dragon rider|married to magic|dark fae|forbidden magic romance)\b|kỳ ảo lãng mạn|tiên tộc lãng mạn|định mệnh kỳ ảo/i,
    },
    {
      genre: 'Epic & High Fantasy',
      tag: 'Epic Fantasy',
      re: /\b(epic fantasy|high fantasy|dark fantasy|grimdark|magic system|ancient kingdom|chosen one|dark lord|sword and sorcery|warring kingdoms|imperial throne|prophecy|leviathan|dragons? of)\b|kỳ ảo sử thi|vương quốc cổ đại|ngai vàng|lời tiên tri/i,
    },
    // --- Granular Vietnamese / dtv-ebook.com.vn Sub-Genres ---
    {
      genre: 'Xianxia & Cultivation',
      tag: 'Tiên Hiệp',
      re: /\b(xianxia|cultivation novel|immortal cultivation)\b|tiên hiệp|tu tiên|tu chân|luyện khí|trúc cơ|kim đan|nguyên anh|hóa thần|độ kiếp|phi thăng|linh khí|linh căn|đan dược|tông môn|đấu khí|hồn hoàn|tiên tôn|tiên đế|tiên giới|ma giới|yêu tộc|phàm nhân tu tiên|đấu phá thương khung|già thiên|tiên nghịch|nhất niệm vĩnh hằng|tru tiên/i,
    },
    {
      genre: 'Wuxia & Martial Arts',
      tag: 'Kiếm Hiệp',
      re: /\b(wuxia|martial arts fiction)\b|kiếm hiệp|võ hiệp|giang hồ|võ lâm|minh chủ|thiếu lâm|võ đang|cái bang|bí kíp võ công|nội công|kiếm pháp|hiệp khách|ân oán giang hồ|đao pháp|tiếu ngạo giang hồ|anh hùng xạ điêu|thần điêu hiệp lữ|thiên long bát bộ|ỷ thiên đồ long ký|lộc đỉnh ký|lục tiểu phụng|sở lưu hương/i,
    },
    {
      genre: 'Xuanhuan & Superpowers',
      tag: 'Huyền Ảo',
      re: /\b(xuanhuan)\b|huyền ảo|huyền huyễn|dị năng|dị giới|thức tỉnh dị năng|kỳ huyễn|ma pháp dị giới|quỷ bí|siêu phàm|thần khí|huyết mạch thượng cổ|cường giả dị giới/i,
    },
    {
      genre: 'Time-Slip & Rebirth',
      tag: 'Xuyên Không · Trọng Sinh',
      re: /\b(transmigration|rebirth novel|quick transmigration)\b|xuyên không|xuyên sách|xuyên nhanh|khoái xuyên|trọng sinh|trùng sinh|sống lại một đời|quay về kiếp trước|xuyên về cổ đại|xuyên vào tiểu thuyết|nữ phụ xuyên sách|chuyển sinh dị giới/i,
    },
    {
      genre: 'LitRPG & Infinite Flow',
      tag: 'Võng Du · Vô Hạn Lưu',
      re: /\b(litrpg|gamelit|infinite flow|unlimited flow|vrmmorpg)\b|võng du|vô hạn lưu|du hí|phó bản sinh tồn|luân hồi không gian|trò chơi thực tế ảo|toàn chức cao thủ|game online|đẳng cấp nhân vật|bảng thuộc tính|nhiệm vụ hệ thống/i,
    },
    {
      genre: 'Ancient Romance & Palace',
      tag: 'Cổ Đại · Cung Đấu',
      re: /ngôn tình cổ đại|cổ đại|cổ trang|cung đấu|gia đấu|trạch đấu|hậu cung|phi tần|hoàng thượng|vương gia|vương phi|thái tử|thế tử|nữ tôn|điền văn|phủ thừa tướng|hoàng hậu|bộ bộ kinh tâm|chân hoàn truyện|đông cung|trường tương tư/i,
    },
    {
      genre: 'Danmei & BL',
      tag: 'Đam Mỹ',
      re: /\b(danmei|boys'? love|yaoi|shonen[- ]ai)\b|đam mỹ|cường công|thụ sủng|công thụ|chủ thụ|chủ công|niên hạ|niên thượng|song nam chủ|hắc hóa công|sư đồ luyến|ma đạo tổ sư|thiên quan tứ phúc|sát phá lang|nhị ha/i,
    },
    {
      genre: 'Urban & Officialdom',
      tag: 'Đô Thị · Quan Trường',
      re: /đô thị\s*[-·]\s*quan trường|quan trường|chốn quan trường|chính trường|thương chiến|tổng tài bá đạo|hào môn thế gia|bá đạo tổng tài|đô thị dị năng|đô thị tình duyên|làm giàu đô thị|sảng văn đô thị/i,
    },
    {
      genre: 'Tomb Raiding & Occult',
      tag: 'Trộm Mộ',
      re: /trộm mộ|đạo mộ|đạo mộ bút ký|ma thổi đèn|cổ mộ|lăng mộ cổ|mô kim hiệu úy|tầm long quyết|phong thủy cổ mộ|quỷ sự|linh dị|bút tiên|âm dương nhãn|bắt ma|trừ yêu/i,
    },
    {
      genre: 'Khoa Huyen & Apocalypse',
      tag: 'Khoa Huyễn',
      re: /khoa huyễn|mạt thế|tang thi|tận thế dị năng|cơ giáp|tinh tế|trùng tộc|khai hoang tinh cầu|tận thế sinh tồn|dị biến toàn cầu/i,
    },
    {
      genre: 'Vietnamese Literature',
      tag: 'Văn Học Việt Nam',
      re: /văn học việt nam|tiểu thuyết việt nam|truyện ngắn việt nam|hiện thực phê phán|làng quê việt nam|nông thôn việt nam|nam bộ|đất rừng phương nam|số đỏ|chí phèo|tắt đèn|lão hạc|nỗi buồn chiến tranh|cánh đồng bất tận/i,
    },
    {
      genre: 'Humor & Satire',
      tag: 'Hài Hước',
      re: /\b(satirical fiction|comic novel|humorous fiction)\b|hài hước|trào phúng|châm biếm|cười ra nước mắt|truyện cười|hài hước duyên dáng|dí dỏm hài hước/i,
    },
    {
      genre: 'Poetry & Short Stories',
      tag: 'Thơ · Truyện Ngắn',
      re: /\b(poetry collection|short story collection|anthology of poems)\b|tập thơ|tuyển tập thơ|truyện ngắn|tập truyện ngắn|tuyển tập truyện ngắn|thơ ca|thi phẩm/i,
    },
    {
      genre: 'War & Military',
      tag: 'Chiến Tranh',
      re: /\b(war fiction|military fiction|war novel)\b|chiến tranh|quân sự|chiến trường|người lính|kháng chiến|hành quân|trận đánh|sử thi chiến tranh|thời chiến/i,
    },
    {
      genre: 'Spirituality & Feng Shui',
      tag: 'Tâm Linh · Phong Thủy',
      re: /\b(spirituality|feng shui|buddhism|zen practice|metaphysical)\b|sách tâm linh|tâm linh|tôn giáo|phong thủy|phật giáo|thiền định|luân hồi nhân quả|tỉnh thức|hành trình về phương đông|muôn kiếp nhân sinh|kinh dịch|tử vi/i,
    },
    {
      genre: 'Education & Thinking',
      tag: 'Giáo Dục · Tư Duy',
      re: /\b(critical thinking|education theory|learning how to learn|pedagogy)\b|giáo dục|phương pháp học|tư duy phản biện|tư duy sáng tạo|tư duy logic|nuôi dạy con|rèn luyện tư duy/i,
    },
    {
      genre: 'Mythological Retelling',
      tag: 'Thần thoại cải biên',
      re: /\b(mythological retelling|greek mythology|norse mythology|mythology|olympus|medusa|circe|achilles|persephone|hades|athena|aphrodite|artemis|atalanta|elektra|hekate|hera|hercules|jocasta|lilith|medea|pandora|perseus|psyche|styx|troy|trojan war|fairy tale retelling|folklore retelling|goddesses?)\b|thần thoại hy lạp|thần thoại cải biên|truyền thuyết cổ đại|cải biên cổ tích/i,
    },
    {
      genre: 'Urban & Cozy Fantasy',
      tag: 'Kỳ ảo đô thị',
      re: /\b(urban fantasy|cozy fantasy|magical realism|hidden magic|modern[- ]day witch|witchcraft|magical bakery|enchanted shop|secret magical world|vampire|werewolf|necromancer|wizardry)\b|kỳ ảo đô thị|hiện thực huyền ảo|phù thủy hiện đại|ma cà rồng|tiệm bánh phép thuật/i,
      excludeIf: /\bmagic\s+of\s+(?:love|life|music|cinema|friendship|words|books|reading|cooking|storytelling|christmas|the\s+moment)\b/i,
    },
    // --- Granular Romance Goodreads Sub-Genres ---
    {
      genre: 'Contemporary Romance',
      tag: 'Tình cảm hiện đại',
      re: /\b(contemporary romance|romantic comedy|rom[- ]com|enemies to lovers|friends to lovers|fake dating|grumpy sunshine|small[- ]town romance|second chance romance|workplace romance|slow burn romance|dream harbor|beach read)\b|ngôn tình hiện đại|ngôn tình|tình cảm hiện đại|sủng ngọt|hài lãng mạn|oan gia ngõ hẹp|thị trấn nhỏ lãng mạn|bên nhau trọn đời|yêu em từ cái nhìn đầu tiên/i,
    },
    {
      genre: 'Dark & Steamy Romance',
      tag: 'Dark Romance',
      re: /\b(dark romance|erotic romance|erotica|steamy romance|billionaire romance|obsessive love|forbidden desire|bdsm|sensual romance|captive romance|mafia romance)\b|tình cảm gai góc|lãng mạn táo bạo|ngôn tình ngược|ngược luyến|cưỡng thủ hào đoạt|sắc hiệp|truyện 18\+|đam mê mãnh liệt/i,
    },
    {
      genre: 'Historical Romance',
      tag: 'Lãng mạn cổ điển',
      re: /\b(historical romance|regency romance|gilded age romance|duke|earl|viscount|ballroom|heiress|marrying for title|dollar princess|time[- ]slip romance)\b|lãng mạn lịch sử|tình yêu quý tộc|thời nhiếp chính/i,
    },
    // --- Granular YA, Healing & Nonfiction Goodreads Sub-Genres ---
    {
      genre: 'YA Mystery & Thriller',
      tag: 'YA Mystery',
      re: /\b(ya mystery|ya thriller|young adult mystery|young adult thriller|teen detective|high school murder|prep school mystery|boarding school mystery|teenager investigates|five survive|we were liars)\b|trinh thám tuổi teen|bí ẩn học đường|án mạng học đường/i,
    },
    {
      genre: 'Healing & Cozy Fiction',
      tag: 'Chữa lành',
      re: /\b(healing fiction|cozy fiction|comfort read|japanese healing|korean healing|bookshop|pastry shop|convenience store|mind laundry|cat cafe|slice of life|heartwarming novel|before the coffee gets cold)\b|chữa lành|văn học chữa lành|cửa hàng tiện lợi|tiệm bánh|hiệu sách nhỏ|bốt điện thoại|ấm áp dịu dàng/i,
    },
    {
      genre: 'Feminism & Gender',
      tag: 'Nữ quyền · Giới',
      re: /\b(feminism|feminist|white feminism|decolonial feminism|patriarchy|gender gap|gender bias|gender studies|women'?s rights|misogyny|sexism|invisible women|asexuality)\b|nữ quyền|bình đẳng giới|nghiên cứu giới|phụ nữ trong xã hội/i,
      excludeIf: /\b(thriller|serial killer|detective|murder|fantasy)\b/i,
    },
    {
      genre: 'Health & Body Science',
      tag: 'Sức khỏe · Cơ thể',
      re: /\b(women'?s health|birth control|hormones?|menstrual cycle|fertility|vital sign|reproductive health|brain on|clinical medicine|medical science|nutrition science|sleep science)\b|sức khỏe phụ nữ|nội tiết tố|chu kỳ sinh học|y học thường thức|khoa học giấc ngủ/i,
    },
    // --- Broad Umbrella Fallbacks (used when no specific sub-genre matched) ---
    {
      genre: 'Mystery & Detective',
      tag: 'Trinh thám',
      re: /\b(detective|murder|murdered|murderer|killer|homicide|police|inspector|crime|fbi|sleuth|investigation|investigator|mystery|mysteries|cold case|suspect|corpse|missing person|disappearance|unsolved)\b|trinh thám|án mạng|phá án|vụ án|kỳ án|thám tử|hung thủ|tội phạm|giết người|sát hại|mất tích|cảnh sát|thanh tra|thi thể|xác chết|nghi phạm|điều tra|kẻ sát nhân|vụ giết|sát nhân|bắt cóc/i,
    },
    {
      genre: 'Thriller & Suspense',
      tag: 'Giật gân',
      re: /\b(thriller|thrillers|suspense|conspiracy|hostage|kidnap|kidnapped|abduction|blackmail|cult|revenge|betrayal|terrorist|bioweapon|deadly)\b|giật gân|ly kỳ|âm mưu|hồi hộp|sát thủ|bí mật đen tối|phản bội|giáo phái|đe dọa|kinh hoàng|tuyệt mật|tống tiền|cái chết bí ẩn|nguy hiểm chết người|bẫy|sống sót|sinh tử|căng thẳng|trả thù/i,
    },
    {
      genre: 'Sci-Fi',
      tag: 'Khoa học VT',
      re: /\b(sci-fi|science fiction|alien|aliens|mars|colony|starship)\b|khoa học viễn tưởng|viễn tưởng|vũ trụ|hành tinh|phi thuyền|robot/i,
    },
    {
      genre: 'Fantasy',
      tag: 'Kỳ ảo',
      re: /\b(fantasy|ancient magic|dark magic|spellcraft|dragon|dragons|witch|witches|wizard|sorcerer|sorceress|spell|elf|elves|immortal|enchanted|alchemy)\b|kỳ ảo|ma thuật|phép thuật|rồng|vương quốc|dị giới|xuyên không|trùng sinh|phù thủy|tiên tộc|ma pháp|phép màu|siêu năng lực/i,
      excludeIf: /\bmagic\s+of\s+(?:love|life|music|cinema|friendship|words|books|reading|cooking|storytelling|christmas|the\s+moment)\b/i,
    },
    {
      genre: 'Romance',
      tag: 'Tình cảm',
      re: /\b(romance|love story|soulmate|first love|heartbreak|boyfriend|kisses)\b|ngôn tình|tình cảm|lãng mạn|chuyện tình|nụ hôn|mối tình|tình yêu đích thực|yêu nhau|bạn thuở nhỏ|rung động|chuyện tình yêu|người yêu cũ/i,
    },
    {
      genre: 'Horror',
      tag: 'Kinh dị',
      re: /\b(horror|nightmare|curse|cursed|terrorizing)\b|kinh dị|ma quái|quái vật|kinh hãi|rùng rợn|cơn ác mộng|rình rập trong nhà/i,
    },
    {
      genre: 'Historical Fiction',
      tag: 'Lịch sử',
      re: /\b(historical fiction|tudor|medieval|world war|wwii|wwi|16th century|17th century|18th century|19th century|victorian|regency|ancient rome|samurai|blitzkrieg|nazi|civil war|stalinist|soviet|188\d|189\d|193\d|194\d)\b|tiểu thuyết lịch sử|triều đại|cổ đại|thời victoria|thế kỷ 19|thế kỷ 18|thế chiến|chiến tranh thế giới|đức quốc xã|năm 188\d|năm 189\d|năm 193\d|năm 194\d|thời trung cổ|nữ hoàng victoria|hoàng gia anh|moscow năm 193/i,
      excludeIf: /\b(sherlock\s+holmes|hercule\s+poirot|miss\s+marple|arthur\s+conan\s+doyle|agatha\s+christie)\b/i,
    },
    {
      genre: 'Classic Literature',
      tag: 'Kinh điển',
      re: /\b(classic literature|classic novel|classics|gutenberg|world classic|literary masterpiece|dostoevsky|tolstoy|austen|dickens|shakespeare|hemingway|orwell|kafka|hugo|f\.?\s*scott\s*fitzgerald|bront[eë]|edith wharton)\b|kinh điển|văn học cổ điển|kiệt tác văn học/i,
    },
    {
      genre: 'Classic & Literary Fiction',
      tag: 'Văn học',
      re: /\b(literary fiction|contemporary fiction|murakami|booker prize|pulitzer fiction)\b|văn học đương đại|văn học nhật bản|văn học hàn quốc/i,
    },
    {
      genre: 'Business & Finance',
      tag: 'Kinh doanh',
      re: /\b(business\s*&\s*economics|corporate finance|investing|stock market|entrepreneur|entrepreneurship|venture capital|macroeconomics|microeconomics|marketing strategy|business management|business strategy)\b|kinh doanh|tài chính|đầu tư|khởi nghiệp|kinh tế học|quản trị doanh nghiệp/i,
    },
    {
      genre: 'Self-Help & Productivity',
      tag: 'Phát triển bản thân',
      re: /\b(self-help|self help|personal growth|personal development|habit formation|atomic habits|productivity|mindfulness|time management|self-improvement)\b|kỹ năng sống|phát triển bản thân|rèn luyện thói quen|hiệu suất|tự lực/i,
    },
    {
      genre: 'Psychology & Philosophy',
      tag: 'Tâm lý · Triết học',
      re: /\b(philosophy|stoicism|stoic|cognitive psychology|behavioral science|attachment theory|existentialism|metaphysics|epistemology|plato|socrates|aristotle|nietzsche|meditations|freud|jung)\b|tâm lý học|triết học|nhận thức luận|chủ nghĩa khắc kỷ/i,
      excludeIf: /\b(thriller|murder|serial killer|detective|homicide|inspector|domestic noir|crime fiction)\b|sát hại|án mạng|thám tử|kẻ sát nhân|giật gân/i,
    },
    {
      genre: 'History & Society',
      tag: 'Xã hội · Khảo cứu',
      re: /\b(social science|sociology|cultural studies|anthropology|political science|social analysis)\b|xã hội học|khảo cứu|văn hóa|lịch sử xã hội/i,
      excludeIf: /\b(thriller|serial killer|detective|fantasy|magic system|murder)\b|sát hại|án mạng|thám tử|kẻ sát nhân|phù thủy/i,
    },
    {
      genre: 'Science & Tech',
      tag: 'Khoa học · Công nghệ',
      re: /\b(astrophysics|quantum physics|evolutionary biology|cosmology|computer science|software engineering|programming|algorithms|genetics|popular science)\b|vật lý học|sinh học|lập trình|thuật toán|khoa học tự nhiên/i,
    },
    {
      genre: 'Biography & Memoir',
      tag: 'Tiểu sử · Hồi ký',
      re: /\b(biography|autobiography|memoir|memoirs|correspondence|letters from)\b|tiểu sử|tự truyện|hồi ký|nhật ký|thư từ trao đổi/i,
    },
    {
      genre: 'Light Novel & Manga',
      tag: 'Light Novel',
      re: /\b(light novel|isekai|manga|anime|shonen|seinen|manhwa)\b|light novel|tiểu thuyết nhẹ|chuyển sinh/i,
    },
    {
      genre: 'Adventure & Action',
      tag: 'Phiêu lưu',
      re: /\b(action[- ]adventure|expedition|treasure hunt|lost city|archaeolog|explorer|wilderness survival|desert island|pirate|shipwreck|jungle|daring heist)\b|phiêu lưu|thám hiểm|kho báu|sinh tồn|hành trình phiêu lưu/i,
      excludeIf: /\b(business|self-help|investing|macroeconomics|agatha christie collection)\b/i,
    },
    {
      genre: 'Essays & Travel',
      tag: 'Tản văn · Du ký',
      re: /\b(essay|essays|travelogue|travel memoir|collected essays|reflections on)\b|tản văn|tùy bút|du ký|ghi chép du lịch/i,
    },
    {
      genre: 'Children & Middle Grade',
      tag: 'Thiếu nhi',
      re: /\b(children'?s|middle grade|picture book|fairy tale|fable|bedtime story)\b|thiếu nhi|cổ tích|truyện trẻ em|đồng thoại/i,
    },
    {
      genre: 'Young Adult',
      tag: 'Tuổi mới lớn',
      re: /\b(young adult|ya fiction|juvenile fiction|teen\s*&\s*young adult|coming-of-age|coming of age|high school|teenager|sixteen-year-old|seventeen-year-old)\b|tuổi mới lớn|văn học tuổi teen|thanh xuân vườn trường|trường trung học|tuổi teen|16 tuổi|17 tuổi|18 tuổi|19 tuổi|thanh xuân/i,
    },
  ];

  // Granular Goodreads Author & Series Priors (splits broad buckets into accurate Goodreads shelves!)
  const AUTHOR_GENRE_PRIORS = [
    // Police Procedural & Forensic
    { re: /\b(?:j\.?\s*d\.?\s*robb|eve\s+dallas|in\s+death)\b/i, genre: 'Police Procedural', tag: 'Điều tra cảnh sát' },
    { re: /\b(?:j\.?\s*d\.?\s*robb|eve\s+dallas|in\s+death)\b/i, genre: 'Cyberpunk & Tech Sci-Fi', tag: 'Cyberpunk · Công nghệ' },
    { re: /\b(michael connelly|harry bosch|ren[eé]e ballard|john sandford|lucas davenport|louise penny|armand gamache|robert dugoni|tracy crosswhite|tana french|elizabeth george|robert bryndza|angela marsons|karin slaughter|will trent|tess gerritsen|rizzoli\s*&\s*isles|val mcdermid|m\.?\s*w\.?\s*craven|jane harper|aaron falk|keigo higashino|higashino keigo|đông dã khuê ngô|james patterson|alex cross)\b/i, genre: 'Police Procedural', tag: 'Điều tra cảnh sát', excludeIf: /\b(lincoln lawyer|mickey haller)\b/i },
    { re: /\b(tess gerritsen|rizzoli\s*&\s*isles|elly griffiths|ruth galloway|val mcdermid|j\.?\s*d\.?\s*barker|4mk|lôi mễ|tử kim trần|shichiri nakayama|asako yuzuki)\b/i, genre: 'Forensic & Crime', tag: 'Pháp y · Hình sự' },
    // Whodunit / Locked-Room
    { re: /\b(agatha christie|hercule poirot|miss marple|benjamin stevenson|ernest cunningham|lucy foley|hunting party|guest list|paris apartment|anthony horowitz|daisy darker|peter swanson|christmas guest|stephanie von reiswitz|murder most puzzling|edogawa ranpo|seishi yokomizo)\b/i, genre: 'Whodunit', tag: 'Whodunit' },
    // Amateur Sleuth
    { re: /\b(richard osman|thursday murder club|robert thorogood|marlow murder club|holly jackson|good girl'?s guide|ginger bolton|deputy donut|donna andrews|meg langslow|ellie alexander|bakeshop|ellery adams|secret bookcase|jennifer stanley|hope street church|elle cosimano|finlay donovan|jesse q\.?\s*sutanto|vera wong|s\.?\s*j\.?\s*bennett|c\.?\s*l\.?\s*miller|antique hunter|m\.?\s*c\.?\s*beaton|suk pannu|mrs sidhu|hisashi kashiwai|kamogawa food|ally carter|kiss,?\s*merry,?\s*kill|ali dawson|bailey cates|magical bakery|miss marple|benjamin stevenson|ernest cunningham)\b/i, genre: 'Amateur Sleuth', tag: 'Amateur Sleuth' },
    // Cozy Mystery
    { re: /\b(ginger bolton|deputy donut|tonya kappes|holiday cozy|donna andrews|meg langslow|ellie alexander|bakeshop|ellery adams|secret bookcase|jennifer stanley|hope street church|bailey cates|magical bakery|m\.?\s*c\.?\s*beaton|richard osman|thursday murder club|robert thorogood|marlow murder club|jesse q\.?\s*sutanto|vera wong|s\.?\s*j\.?\s*bennett|hisashi kashiwai|kamogawa food|alice bell|c\.?\s*l\.?\s*miller|suk pannu)\b/i, genre: 'Cozy Mystery', tag: 'Cozy Mystery' },
    // Historical Mystery
    { re: /\b(deanna raybourn|veronica speedwell|c\.?\s*j\.?\s*sansom|matthew shardlake|sujata massey|perveen mistry|katharine schellman|lily adler|susan elia macneal|maggie hope|william ryan|korolev|rory clements|sebastian wolff|laura joh rowland|sano ichiro|erin lindsey|rose gallagher|charles veley|anna elliott|homefront sleuths)\b/i, genre: 'Historical Mystery', tag: 'Trinh thám lịch sử' },
    // Private Investigator
    { re: /\b(arthur conan doyle|sherlock holmes|robert galbraith|cormoran strike|raymond chandler|dashiell hammett|joe ide|masateru konishi|master detective)\b/i, genre: 'Private Investigator', tag: 'Thám tử tư' },
    // Nordic Noir
    { re: /\b(stieg larsson|david lagercrantz|karin smirnoff|millennium|jo nesb[oø]|tuva moodyson)\b/i, genre: 'Nordic Noir', tag: 'Nordic Noir' },
    // Domestic Noir
    { re: /\b(freida mcfadden|lisa jewell|shari lapena|alice feeney|gillian flynn|paula hawkins|liane moriarty|big little lies|kimberly belle|lucinda berry|saving noah|ruth ware|clare mackintosh|liv constantine|senator'?s wife|victoria helen stone|seraphina nova glass|laura dave|sarah pinborough|joshilyn jackson|sophie stava|count my lies|liza north|weekend guests|saratoga schaefer|trad wife)\b/i, genre: 'Domestic Noir', tag: 'Domestic Noir', excludeIf: /\bdaisy darker\b/i },
    // Psychological Thriller
    { re: /\b(freida mcfadden|lisa jewell|alice feeney|riley sager|shari lapena|ruth ware|gillian flynn|paula hawkins|ashley elston|first lie wins|john marrs|will dean|the last one|lisa unger|megan goldin|charlie donlea|rachel caine|stillhouse lake|noelle w\.?\s*ihli|ask for andrea|aleatha romig|sarah a\.?\s*denzil|minato kanae|caleb stephens|kristina brune|annie neugebauer|lilli sutton|christina dotson|lucy foley|sophie stava|liza north|alison gaylin|the collective)\b/i, genre: 'Psychological Thriller', tag: 'Giật gân tâm lý' },
    // Legal Thriller
    { re: /\b(lincoln lawyer|mickey haller|john grisham|greg iles|penn cage)\b/i, genre: 'Legal Thriller', tag: 'Pháp đình' },
    // Espionage & Spy
    { re: /\b(daniel silva|gabriel allon|john le carr[eé]|mick herron|slough house|tom clancy|frederick forsyth|brad thor|mark greaney|vince flynn)\b/i, genre: 'Espionage & Spy', tag: 'Tình báo · Điệp viên' },
    // Action Thriller
    { re: /\b(lee child|jack reacher|david baldacci|dan brown|robert langdon|don winslow|power of the dog|amy mcculloch|breathless|steph broadribb|jonathan maberry|joe ledger|rachel grant|kendra elliot)\b/i, genre: 'Action Thriller', tag: 'Hành động · Truy đuổi' },
    // Serial Killer & Dark Crime
    { re: /\b(j\.?\s*d\.?\s*barker|4mk|dan wells|john cleaver|s\.?\s*a\.?\s*cosby|brian freeman|frost easton|karin slaughter|m\.?\s*w\.?\s*craven)\b/i, genre: 'Serial Killer & Dark Crime', tag: 'Sát nhân hàng loạt' },
    // Gothic & Supernatural Horror
    { re: /\b(riley sager|only one left|michelle paver|thin air|simone st\.?\s*james|darcy coates|shirley jackson|jennifer mcmahon|t\.?\s*kingfisher|sworn soldier|carissa orlando|september house)\b/i, genre: 'Gothic & Haunted', tag: 'Gothic · Ma ám' },
    { re: /\b(stephen king|clive barker|h\.?\s*p\.?\s*lovecraft|junji ito|otsuichi|paul tremblay|grady hendrix|monika kim|eyes are the best part|rory power|wilder girls|rachel yoder|nightbitch|matt ruff|lovecraft country|richard chizmar|kelley armstrong|mona awad|agustina bazterrica|sayaka murata|tlotlo tsamaase)\b/i, genre: 'Supernatural & Body Horror', tag: 'Kinh dị siêu nhiên' },
    // Sci-Fi Sub-Genres
    { re: /\b(john marrs|marriage act|the passengers|dark future|margaret atwood|hillary jordan|when she woke|leni zumas|red clocks|johanna sinisalo|core of the sun|william r\.?\s*forstchen|john matherson|blake crouch|m\.?\s*r\.?\s*carey|matthew fitzsimmons|suzanne collins|joanne ramos|the farm|agustina bazterrica|tlotlo tsamaase|womb city)\b/i, genre: 'Dystopian & Near-Future', tag: 'Phản địa đàng' },
    { re: /\b(pierce brown|red rising|iron gold|james s\.?\s*a\.?\s*corey|the expanse|martha wells|murderbot|christopher ruocchio|sun eater|frank herbert|liu cixin|lưu từ hân|arkady martine|isaac asimov|arthur c\.?\s*clarke|andy weir|adrian tchaikovsky|dan simmons|octavia butler|ursula k\.?\s*le guin)\b/i, genre: 'Space Opera & Sci-Fi', tag: 'Space Opera' },
    { re: /\b(william gibson|neal stephenson|philip k\.?\s*dick|ted chiang|michael crichton|hank green)\b/i, genre: 'Cyberpunk & Tech Sci-Fi', tag: 'Cyberpunk · Công nghệ' },
    // Fantasy Sub-Genres
    { re: /\b(sarah j\.?\s*maas|rebecca yarros|krista street|fae of snow|elise kova|married to magic|k\.?\s*a\.?\s*tucker|fate\s*&\s*flame|tessonja odette|entangled with fae|sarah a\.?\s*parker|jasmine mas|elizabeth lim|danielle l\.?\s*jensen|inadequate heir|tempest blade|sue lynn tan|moon goddess|celestial kingdom|judy i\.?\s*lin|magic steeped|sarah k\.?\s*l\.?\s*wilson|teagan olivia king|jennifer donnelly|shallcross leife)\b/i, genre: 'Romantasy', tag: 'Romantasy' },
    { re: /\b(j\.?\s*r\.?\s*r\.?\s*tolkien|brandon sanderson|george r\.?\s*r\.?\s*martin|patrick rothfuss|robin hobb|joe abercrombie|robert jordan|r\.?\s*f\.?\s*kuang|brent weeks|night angel|andrea stewart|shelley parker[-\s]chan|robert jackson bennett|shadow of the leviathan|joan he|descendant of the crane|zen cho|sue lynn tan)\b/i, genre: 'Epic & High Fantasy', tag: 'Epic Fantasy' },
    // Vietnamese & Chinese-translated DTV eBook Author Priors (keep Unicode Vietnamese outside ASCII \b!)
    { re: /\b(tian can tu dou|er gen|i eat tomatoes|tang jia san shao)\b|thiên tàm thổ đậu|vong ngữ|nhĩ căn|thần đông|ngã cật tây hồng thị|tiêu đỉnh|đường gia tam thiếu|mộng nhập thần cơ|cổ chân nhân|trạch trư|phong lăng thiên hạ|lão ưng cật tiểu kê|đấu phá thương khung|phàm nhân tu tiên|già thiên|tiên nghịch|nhất niệm vĩnh hằng|tru tiên/i, genre: 'Xianxia & Cultivation', tag: 'Tiên Hiệp' },
    { re: /\b(jin yong|gu long)\b|kim dung|cổ long|ôn thụy an|lương vũ sinh|huỳnh dị|hoàng dịch|ngọa long sinh|anh hùng xạ điêu|thần điêu hiệp lữ|thiên long bát bộ|tiếu ngạo giang hồ|ỷ thiên đồ long ký|lộc đỉnh ký|lục tiểu phụng|sở lưu hương/i, genre: 'Wuxia & Martial Arts', tag: 'Kiếm Hiệp' },
    { re: /\b(cuttlefish that loves diving|lord of the mysteries)\b|ái tiềm thủy đích ô tặc|mực thích lặn nước|quỷ bí chi chủ|hội thuyết thoại đích trửu tử/i, genre: 'Xuanhuan & Superpowers', tag: 'Huyền Ảo' },
    { re: /\b(butterfly blue|king'?s avatar)\b|hồ điệp lam|toàn chức cao thủ/i, genre: 'LitRPG & Infinite Flow', tag: 'Võng Du · Vô Hạn Lưu' },
    { re: /\b(m[oò]\s*xi[aā]ng\s*t[oó]ng\s*xi[uù]|meatbun)\b|mặc hương đồng khứu|nhục bao bất cật nhục|thủy thiên thừa|hoài thượng|mộc tô lý|vũ điền quân|tây tử tự|lam lâm|mạn mạn hà kỳ đa|vu triết|ma đạo tổ sư|thiên quan tứ phúc|sát phá lang|trấn hồn|mặc độc|thiên nhai khách|sơn hà lệnh/i, genre: 'Danmei & BL', tag: 'Đam Mỹ' },
    { re: /\b(tong hua)\b|đồng hoa|lưu liễm tử|thiên sơn trà khách|cửu lộ phi hương|bồng lai khách|quan tâm tắc loạn|đường thất công tử|thục khách|bộ bộ kinh tâm|chân hoàn truyện|trường tương tư|vân trung ca|đông cung/i, genre: 'Ancient Romance & Palace', tag: 'Cổ Đại · Cung Đấu' },
    { re: /bộ bộ kinh tâm|khánh dư niên|miêu nị|sống lại|trọng sinh|xuyên không/i, genre: 'Time-Slip & Rebirth', tag: 'Xuyên Không · Trọng Sinh' },
    { re: /\b(xu lei)\b|nam phái tam thúc|thiên hạ bá xướng|sái tuấn|vĩ ngư|đạo mộ bút ký|ma thổi đèn|nguyễn ngọc ngạn/i, genre: 'Tomb Raiding & Occult', tag: 'Trộm Mộ' },
    { re: /\b(ding mo)\b|đinh mặc|hãy nhắm mắt khi anh đến|nếu ốc sên có tình yêu|truy tìm ký ức|chu hạo huy/i, genre: 'Psychological Thriller', tag: 'Giật gân tâm lý' },
    { re: /\b(thich nhat hanh)\b|thích nhất hạnh|nguyên phong|hành trình về phương đông|muôn kiếp nhân sinh/i, genre: 'Spirituality & Feng Shui', tag: 'Tâm Linh · Phong Thủy' },
    { re: /nam cao|vũ trọng phụng|ngô tất tố|thạch lam|nguyễn công hoan|nguyên hồng|nguyễn huy thiệp|nguyễn minh châu|nguyễn ngọc tư|bảo ninh|hồ biểu chánh|sơn nam|ma văn kháng|nguyễn xuân khánh|đoàn giỏi|dương hướng|chu lai|số đỏ|chí phèo|tắt đèn|đất rừng phương nam|cánh đồng bất tận/i, genre: 'Vietnamese Literature', tag: 'Văn Học Việt Nam' },
    { re: /\b(rosie hewlett|medusa|madeline miller|emily hauser|jordanna max brodsky|jennifer saint|natalie haynes|nikita gill|claire heywood|eilish quin|hannah lynn|luna mcnamara|nikki marmery|bea fitzgerald|sarah underwood|elyse john|stokes[-\s]chapman|phoenicia rogerson|katharine corr|patricia monaghan)\b/i, genre: 'Mythological Retelling', tag: 'Thần thoại cải biên' },
    { re: /\b(j\.?\s*k\.?\s*rowling|harry potter|neil gaiman|v\.?\s*e\.?\s*schwab|terry pratchett|leigh bardugo|bailey cates|magical bakery|t\.?\s*kingfisher|eliza chan|amanda foody|tasha creed|lena jeong|jay aury|amanda clover|lindsey lamar|c\.?\s*a\.?\s*wright|skysong)\b/i, genre: 'Urban & Cozy Fantasy', tag: 'Kỳ ảo đô thị' },
    // Romance Sub-Genres
    { re: /\b(colleen hoover|emily henry|ali hazelwood|abby jimenez|laurie gilmore|dream harbor|nicholas sparks|jojo moyes|nora roberts|taylor jenkins reid|laura nowlin|jennifer niven|carley fortune|every summer after|rainbow rowell|libby page|jana casale|lai sanders|gu man|xin yiwu)\b|cố mạn|tân di ổ|điệp chi linh|phỉ ngã tư tồn|trúc dĩ|mạch ngôn xuyên|bắc khuynh|diệp lạc vô tâm|cố tây tước|mặc bảo phi bảo|đinh mặc|bên nhau trọn đời/i, genre: 'Contemporary Romance', tag: 'Tình cảm hiện đại', excludeIf: /\b(?:j\.?\s*d\.?\s*robb|eve\s+dallas|in\s+death)\b|đông\s+cung/i },
    { re: /\b(sylvia day|crossfire|a\.?\s*n\.?\s*roquelaure|sleeping beauty|beauty'?s release|beauty'?s kingdom|jayne rylon|pick your pleasure|tillie cole|thousand boy kisses|aleatha romig|emily mcintire|hooked)\b/i, genre: 'Dark & Steamy Romance', tag: 'Dark Romance' },
    { re: /\b(gabrielle meyer|dollar princess|timeless)\b/i, genre: 'Historical Romance', tag: 'Lãng mạn cổ điển' },
    // YA Mystery, Healing, Nonfiction & Classics
    { re: /\b(holly jackson|good girl'?s guide|five survive|megan lally|no place left to hide|e\.?\s*lockhart|we were liars|olivia worley|so happy together|stephanie perkins|jo salazar)\b/i, genre: 'YA Mystery & Thriller', tag: 'YA Mystery' },
    { re: /\b(nguyen nhat anh|john green|rick riordan|holly black|laura nowlin|jennifer niven|tillie cole|jerry spinelli|elizabeth lim|amanda foody)\b|nguyễn nhật ánh|cửu nguyệt hi/i, genre: 'Young Adult', tag: 'Tuổi mới lớn' },
    { re: /\b(toshikazu kawaguchi|hwang bo-reum|kim ji-yun|sonoko machida|laura imai messina|fredrik backman|jungeun yun|lee onhwa|yuta takahashi|genki kawamura)\b|卢思浩|张嘉佳|大冰|张皓宸/i, genre: 'Healing & Cozy Fiction', tag: 'Chữa lành' },
    { re: /\b(rafia zakaria|white feminism|fran[cç]oise verg[eè]s|decolonial feminism|caroline criado[-\s]perez|angela saini|angela y\.?\s*davis|women,?\s*race|eleanor herman|off with her head)\b/i, genre: 'Feminism & Gender', tag: 'Nữ quyền · Giới' },
    { re: /\b(sarah e\.?\s*hill|brain on birth control|lisa hendrickson[-\s]jack|fifth vital sign|siddhartha mukherjee|anna lembke|dopamine nation)\b/i, genre: 'Health & Body Science', tag: 'Sức khỏe · Cơ thể' },
    { re: /史铁生|季羡林/i, genre: 'Essays & Travel', tag: 'Tản văn · Du ký' },
    { re: /\b(jeffrey archer|william warwick|gabrielle meyer|timeless|dollar princess)\b/i, genre: 'Historical Fiction', tag: 'Lịch sử' },
    { re: /\b(roald dahl|tô hoài|enid blyton|e\.?\s*b\.?\s*white|antoine de saint-exup[eé]ry|lucy maud montgomery|l\.?\s*m\.?\s*montgomery|anne tóc đỏ)\b/i, genre: 'Children & Middle Grade', tag: 'Thiếu nhi' },
    { re: /\b(james clear|cal newport|dale carnegie|stephen covey|charles duhigg|mark manson|ryan holiday|rosie nguyễn|napoleon hill|robin sharma|bodo sch[aä]fer)\b/i, genre: 'Self-Help & Productivity', tag: 'Phát triển bản thân' },
    { re: /\b(morgan housel|benjamin graham|peter lynch|robert kiyosaki|nassim nicholas taleb|ray dalio|peter thiel|eric ries)\b/i, genre: 'Business & Finance', tag: 'Kinh doanh' },
    { re: /\b(yuval noah harari|malcolm gladwell|jared diamond|bill bryson|walter isaacson|đặng hoàng giang|erik larson|anne applebaum)\b/i, genre: 'History & Society', tag: 'Xã hội · Khảo cứu' },
    { re: /\b(daniel kahneman|viktor frankl|marcus aurelius|epictetus|seneca|friedrich nietzsche|carl jung|sigmund freud|alain de botton|thích nhất hạnh|thich nhat hanh|jonathan haidt)\b/i, genre: 'Psychology & Philosophy', tag: 'Tâm lý · Triết học' },
    { re: /\b(carl sagan|stephen hawking|richard dawkins|neil degrasse tyson|brian greene|richard feynman)\b/i, genre: 'Science & Tech', tag: 'Khoa học · Công nghệ' },
    { re: /\b(fyodor dostoevsky|leo tolstoy|jane austen|charles dickens|george orwell|franz kafka|victor hugo|ernest hemingway|f\.?\s*scott fitzgerald|albert camus|edith wharton|nam cao|vũ trọng phụng|thạch lam|ngô tất tố|bảo ninh)\b/i, genre: 'Classic Literature', tag: 'Kinh điển' },
    { re: /\b(haruki murakami|kazuo ishiguro|elena ferrante|paulo coelho|gabriel garc[ií]a m[aá]rquez|jodi picoult|kristin hannah|nguyễn ngọc tư|ocean vuong|gu byeong-mo|young-ha kim|madhuri vijay|jessi jezewska stevens)\b/i, genre: 'Classic & Literary Fiction', tag: 'Văn học' },
  ];

  // Comprehensive Multi-Paragraph Literary Genre Descriptions (Bilingual / Vietnamese)
  const GENRE_TAXONOMY_DESCRIPTIONS = {
    // --- Granular Goodreads Sub-Genre Descriptions ---
    'Domestic Noir':
      'Domestic Noir (Hôn nhân & Gia đình Đen tối) xoay quanh những bí mật rợn người ẩn giấu ngay sau cánh cửa những gia đình tưởng như hoàn hảo, khu ngoại ô yên bình hay cuộc hôn nhân đáng mơ ước. Khác với trinh thám đường phố, hiểm nguy ở đây đến từ chính người đầu ấp tay gối, hàng xóm thân quen hoặc quá khứ gia tộc bị chôn vùi.\n\nNhịp truyện dồn dập, đa góc nhìn (multiple POVs) và những cú lật kèo nghẹt thở khiến người đọc liên tục nghi ngờ từng nhân vật cho đến chương cuối cùng.',
    'Psychological Thriller':
      'Psychological Thriller (Giật gân Tâm lý) khai thác sâu vào sự mong manh của tâm trí, người kể chuyện không đáng tin cậy (unreliable narrator), những trò thao túng tinh thần (gaslighting) và nỗi ám ảnh quá khứ. Căng thẳng không chỉ đến từ tội ác mà từ cuộc đấu trí căng như dây đàn bên trong suy nghĩ của nhân vật.\n\nĐây là dòng sách nổi tiếng với những cú twist khó lường, khiến bạn muốn đọc một mạch không dừng lại để tìm ra sự thật thật sự.',
    Whodunit:
      'Whodunit (Trinh thám Phá án Cổ điển) là nghệ thuật giải đố công bằng (fair-play mystery): một án mạng xảy ra giữa một nhóm nghi phạm giới hạn — trong biệt thự cô lập, trên chuyến tàu đêm, đảo hoang hay bữa tiệc gia đình — nơi ai cũng có động cơ và bí mật riêng.\n\nTừng manh mối được cài cắm khéo léo qua lời khai và hiện trường, mời gọi người đọc thi tài suy luận cùng thám tử để chỉ mặt đúng hung thủ.',
    'Amateur Sleuth':
      'Amateur Sleuth (Thám tử Nghiệp dư) theo chân những nhân vật không thuộc lực lượng cảnh sát — từ cụ ông cụ bà hưu trí, nữ sinh làm podcast, thợ làm bánh đến chủ tiệm sách — bất đắc dĩ hoặc đầy tò mò dấn thân vào cuộc điều tra phá án.\n\nSức hấp dẫn của dòng sách này nằm ở góc nhìn đời thường duyên dáng, sự nhanh trí, những mối quan hệ cộng đồng gần gũi và tinh thần dám đi tới tận cùng sự thật.',
    'Cozy Mystery':
      'Cozy Mystery (Trinh thám Nhẹ nhàng) kết hợp niềm vui giải đố phá án với bầu không khí ấm áp, hài hước và dễ chịu — thường lấy bối cảnh thị trấn nhỏ, tiệm bánh ngọt, hiệu sách cổ hay kỳ nghỉ lễ hội, tránh mô tả bạo lực ghê rợn.\n\nĐây là thể loại hoàn hảo để thư giãn cuối ngày: vẫn đủ tò mò và lắt léo của một vụ án, nhưng luôn giữ cảm giác dễ thương và chữa lành.',
    'Police Procedural':
      'Police Procedural (Điều tra Cảnh sát) bám sát quy trình nghiệp vụ thực tế của các thám tử hình sự, đội trọng án và thanh tra cảnh sát — từ khám nghiệm hiện trường, lấy lời khai, lần theo hồ sơ vụ án nguội (cold case) cho đến áp lực nội bộ sở cảnh sát.\n\nDòng sách chinh phục độc giả nhờ tính chân thực cao, sự bền bỉ của đội ngũ phá án và những nhân vật thám tử mang chiều sâu nội tâm qua nhiều tập dài kỳ.',
    'Forensic & Crime':
      'Forensic & Crime (Pháp y & Hình sự) đưa người đọc vào phòng thí nghiệm pháp y, bàn giải phẫu tử thi và khoa học phân tích hành vi tội phạm. Những dấu vết vi mô tưởng chừng vô hình lại trở thành chiếc chìa khóa phơi bày chân tướng kẻ thủ ác.\n\nSự kết hợp giữa tri thức khoa học hình sự chính xác và nhịp điều tra căng thẳng tạo nên sức hút đặc biệt sắc lạnh và trí tuệ.',
    'Historical Mystery':
      'Historical Mystery (Trinh thám Lịch sử) đặt những vụ án hóc búa vào bối cảnh các thời đại đã qua — nước Anh thời Victoria, triều đại Tudor, thời Chiến tranh Thế giới hay Nhật Bản phong kiến — khi chưa có công nghệ pháp y hiện đại.\n\nNgười đọc vừa được đắm mình trong không khí lịch sử giàu tư liệu, vừa dõi theo trí tuệ sắc sảo của các nhà điều tra vượt qua định kiến thời đại để tìm công lý.',
    'Private Investigator':
      'Private Investigator (Thám tử Tư) tôn vinh hình tượng những nhà điều tra độc lập, sắc bén và đôi khi gai góc — từ phòng khách phố Baker cổ điển cho đến văn phòng thám tử tư giữa lòng đô thị hiện đại.\n\nKhông bị ràng buộc bởi khuôn khổ hành chính, họ tự do len lỏi vào mọi ngóc ngách xã hội để vạch trần những bí mật mà người khác muốn giấu kín.',
    'Nordic Noir':
      'Nordic Noir (Trinh thám Bắc Âu) nổi bật với bầu không khí lạnh lẽo u ám, tiết tấu sâu lắng nhưng sắc lẹm và cái nhìn trực diện vào những mặt tối ẩn sau xã hội hiện đại. Các nhân vật điều tra thường mang vết thương nội tâm và sự kiên định đáng nể.\n\nPhong cách kể chuyện tinh giản mà ám ảnh tạo nên dấu ấn không thể nhầm lẫn của dòng văn học tội phạm vùng Scandinavia.',
    'Legal Thriller':
      'Legal Thriller (Giật gân Pháp đình) biến phòng xử án thành chiến trường trí tuệ nghẹt thở giữa luật sư bào chữa, công tố viên và những thế lực đứng sau bức màn. Từng màn thẩm vấn chéo, bằng chứng phút chót và tình huống tiến thoái lưỡng nan về đạo đức nghề nghiệp giữ nhịp truyện luôn căng như dây đàn.',
    'Espionage & Spy':
      'Espionage & Spy (Tình báo & Điệp viên) mở ra thế giới ngầm của các cơ quan tình báo quốc tế, điệp viên hai mang, mật mã và những phi vụ chạy đua ngăn chặn khủng hoảng toàn cầu.\n\nMọi liên minh đều mong manh, mọi danh tính đều có thể là vỏ bọc — đòi hỏi sự lạnh lùng, mưu trí và bản lĩnh thép.',
    'Action Thriller':
      'Action Thriller (Hành động & Truy đuổi) mang tiết tấu bùng nổ không ngừng nghỉ với những cuộc truy đuổi xuyên biên giới, âm mưu quy mô lớn và các nhân vật chính bản lĩnh đối đầu giữa lằn ranh sinh tử.',
    'Serial Killer & Dark Crime':
      'Serial Killer & Dark Crime (Sát nhân Hàng loạt & Tội phạm Đen tối) là cuộc đấu trí mèo vờn chuột lạnh gáy giữa lực lượng điều tra và những kẻ sát nhân mưu mô để lại dấu ấn riêng qua từng vụ án.\n\nKhông khí căng thẳng tột độ và những màn truy vết đầy ám ảnh dành cho độc giả thích trinh thám gai góc.',
    'Gothic & Haunted':
      'Gothic & Haunted (Kinh dị Gothic & Ma ám) bao trùm người đọc bằng bầu không khí u tịch của những tòa biệt thự đổ nát ven vách đá, gia tộc mang lời nguyền và những bóng ma quá khứ chưa chịu ngủ yên.\n\nSự giao thoa giữa bí ẩn, lãng mạn u tối và nỗi rờn rợn tinh tế khiến thể loại này có sức mê hoặc rất riêng.',
    'Supernatural & Body Horror':
      'Supernatural & Body Horror (Kinh dị Siêu nhiên & Ám ảnh) chạm vào những nỗi sợ nguyên sơ nhất — từ thực thể siêu nhiên, nghi thức huyền bí cho đến sự biến đổi dị thường của cơ thể và tâm trí con người.',
    'Dystopian & Near-Future':
      'Dystopian & Near-Future (Phản địa đàng & Tương lai Gần) đặt ra những giả thuyết rợn người chỉ cách hiện tại vài bước chân: công nghệ kiểm soát hôn nhân, xe tự hành bị chiếm quyền, xã hội toàn trị hay hậu tận thế.\n\nMỗi câu chuyện vừa hồi hộp như thriller, vừa là lời cảnh tỉnh sâu sắc về xã hội đương đại.',
    'Space Opera & Sci-Fi':
      'Space Opera & Sci-Fi (Sử thi Không gian) đưa độc giả du hành qua các hệ sao, đế chế thiên hà, cuộc nổi dậy giữa các hành tinh và những nền văn minh ngoài Trái Đất với quy mô hoành tráng cùng thế giới quan đồ sộ.',
    'Cyberpunk & Tech Sci-Fi':
      'Cyberpunk & Tech Sci-Fi (Công nghệ & Tương lai) kết hợp đô thị công nghệ cao, trí tuệ nhân tạo, thực tế ảo, kỹ thuật gen hoặc du hành thời gian vào cốt truyện sắc sảo, đậm chất tương lai.',
    Romantasy:
      'Romantasy (Kỳ ảo Lãng mạn) hòa quyện trọn vẹn giữa thế giới phép thuật, tiên tộc, rồng thiêng hay triều đình bóng tối với tuyến tình cảm mãnh liệt, cháy bỏng và đầy kịch tính (enemies-to-lovers, fated mates).',
    'Epic & High Fantasy':
      'Epic & High Fantasy (Kỳ ảo Sử thi) xây dựng những thế giới rộng lớn với hệ thống ma thuật chặt chẽ, bản đồ vương quốc, chính trị quyền mưu và những cuộc hành trình định đoạt vận mệnh thời đại.',
    'Mythological Retelling':
      'Mythological Retelling (Thần thoại Cải biên) thổi hồn hiện đại và chiều sâu nhân tính mới mẻ vào các nhân vật huyền thoại Hy Lạp, Bắc Âu hay cổ tích kinh điển — kể lại câu chuyện từ góc nhìn chưa từng được lắng nghe.',
    'Urban & Cozy Fantasy':
      'Urban & Cozy Fantasy (Kỳ ảo Đô thị & Nhẹ nhàng) mang phép thuật len lỏi vào phố thị hiện đại, tiệm bánh huyền bí hay những góc nhỏ đời thường, tạo nên thế giới vừa kỳ diệu vừa gần gũi.',
    'Contemporary Romance':
      'Contemporary Romance (Tình cảm Hiện đại) khắc họa những chuyện tình ngọt ngào, dí dỏm và giàu cảm xúc giữa nhịp sống hôm nay — từ oan gia ngõ hẹp, bạn thân thành người yêu đến thị trấn nhỏ ấm áp.',
    'Dark & Steamy Romance':
      'Dark & Steamy Romance (Tình cảm Gai góc & Táo bạo) tập trung vào những mối quan hệ mãnh liệt, nhiều giằng xé cảm xúc, đam mê cháy bỏng và ranh giới mong manh giữa yêu thương và chiếm hữu (dành cho độc giả trưởng thành).',
    'Historical Romance':
      'Historical Romance (Lãng mạn Cổ điển) mở ra những mối tình thanh lịch mà sâu nặng giữa bối cảnh quý tộc châu Âu, thời kỳ Gilded Age hay những chuyến xuyên thời gian đầy duyên nợ.',
    'YA Mystery & Thriller':
      'YA Mystery & Thriller (Trinh thám Tuổi mới lớn) kết hợp nhịp điệu trẻ trung, sắc sảo của văn học tuổi teen với những bí ẩn học đường, vụ án mất tích và hành trình tự điều tra đầy kịch tính.',
    'Healing & Cozy Fiction':
      'Healing & Cozy Fiction (Văn học Chữa lành) mang đến những trang viết dịu êm về hiệu sách nhỏ, quán cà phê, tiệm bánh đêm và những cuộc gặp gỡ bình dị giúp sưởi ấm và xoa dịu tâm hồn.',
    'Feminism & Gender':
      'Feminism & Gender (Nữ quyền & Nghiên cứu Giới) tập hợp các công trình tiểu luận và khảo cứu sắc bén phân tích bình đẳng giới, định kiến xã hội, lịch sử phụ nữ và những góc nhìn đa chiều về bản sắc trong thế giới hiện đại.',
    'Health & Body Science':
      'Health & Body Science (Sức khỏe & Khoa học Cơ thể) giải mã sinh học con người, nội tiết tố, não bộ và sức khỏe phụ nữ dựa trên nghiên cứu khoa học cập nhật, dễ hiểu và thiết thực cho đời sống hằng ngày.',
    // --- Vietnamese / dtv-ebook.com.vn Granular Genre Descriptions ---
    'Xianxia & Cultivation':
      'Tiên Hiệp · Tu Tiên (Xianxia) khắc họa hành trình tu luyện nghịch thiên cải mệnh của các tu sĩ từ phàm nhân bước lên con đường cầu đạo trường sinh — trải qua các cảnh giới luyện khí, trúc cơ, kim đan, nguyên anh, độ kiếp phi thăng giữa thế giới tông môn tranh đấu và cơ duyên kỳ ngộ.\n\nNhịp truyện khoáng đạt, hệ thống công pháp – đan dược – pháp bảo phong phú cùng tinh thần kiên định vượt qua nghịch cảnh tạo nên sức hút đặc trưng của dòng truyện Tiên Hiệp.',
    'Wuxia & Martial Arts':
      'Kiếm Hiệp · Võ Hiệp (Wuxia) tái hiện thế giới giang hồ hào sảng đầy ân oán tình thù, nơi các hiệp khách lấy trọng nghĩa khinh tài làm đầu, giao đấu bằng tuyệt học võ công từ Thiếu Lâm, Võ Đang, Cái Bang đến những bí kíp thất truyền.\n\nBên dưới những màn tỷ võ kinh thiên động địa là triết lý nhân sinh sâu sắc về trung hiếu, tình huynh đệ, tình yêu vượt qua chính – tà và khí phách trượng nghĩa.',
    'Xuanhuan & Superpowers':
      'Huyền Ảo · Huyền Huyễn · Dị Năng (Xuanhuan) pha trộn giữa giả tưởng phương Đông, thế giới dị giới, hệ thống siêu năng lực thức tỉnh và những bí ẩn siêu phàm không giới hạn bởi khuôn khổ cổ điển.\n\nTừ những trận chiến năng lực mãn nhãn, khám phá di tích thần bí cho đến hành trình trưởng thành ở đại lục rộng lớn, đây là dòng truyện giàu trí tưởng tượng và kịch tính.',
    'Time-Slip & Rebirth':
      'Xuyên Không · Trọng Sinh đưa nhân vật chính vượt thời gian về triều đại cổ đại, bước vào thế giới trong sách hoặc sống lại một đời với ký ức kiếp trước để xoay chuyển bi kịch, vả mặt kẻ phản bội và tự viết lại số phận.\n\nCảm giác hả hê khi tận dụng tri thức đi trước thời đại cùng những cú xoay chuyển cục diện thông minh giúp thể loại này luôn nằm trong nhóm được yêu thích nhất.',
    'LitRPG & Infinite Flow':
      'Võng Du · Vô Hạn Lưu · Du Hí kết hợp kịch tính của thế giới trò chơi trực tuyến, bảng chỉ số kỹ năng, eSports hoặc những phó bản sinh tồn luân hồi đầy thử thách trí tuệ.\n\nMỗi màn chơi là một bài toán chiến thuật mới mẻ, nơi tư duy sắc bén, phối hợp đồng đội và bản lĩnh sinh tồn quyết định tất cả.',
    'Ancient Romance & Palace':
      'Ngôn Tình Cổ Đại · Cung Đấu đặt những chuyện tình sâu nặng vào bối cảnh cung đình, vương phủ hay điền viên cổ trang — đan xen giữa quyền mưu chốn hậu cung, tranh đấu gia tộc (trạch đấu) và những lời thề son sắt vượt qua lễ giáo phong kiến.\n\nBút pháp cổ phong giàu chất thơ, nhân vật sắc sảo và cảm xúc da diết tạo nên sức mê hoặc khó quên.',
    'Danmei & BL':
      'Đam Mỹ (Danmei / BL) khai thác đa dạng từ cổ trang tu tiên, quyền mưu triều chính, trinh thám phá án đến đô thị hiện đại xoay quanh mối tình đồng hành sâu sắc, trung thành và đầy cảm xúc giữa hai nam chính.\n\nNổi bật với tuyến nhân vật có chiều sâu, tương tác duyên dáng (cường công – thụ sủng, niên hạ, đồng sinh cộng tử) và cốt truyện giàu kịch tính.',
    'Urban & Officialdom':
      'Đô Thị · Quan Trường khắc họa những cuộc đấu trí chốn thương trường, chính trường và nhịp sống thành thị hiện đại — nơi nhân vật chính từng bước khẳng định bản lĩnh qua những thương vụ, mối quan hệ hào môn và thử thách thực tế.\n\nCốt truyện gần gũi đời sống đương đại nhưng vẫn đầy cao trào tranh đấu và khát vọng vươn lên.',
    'Tomb Raiding & Occult':
      'Trộm Mộ · Linh Dị dẫn dắt độc giả thám hiểm những cổ mộ ngàn năm ẩn sâu dưới lòng đất, giải mã cơ quan bí thuật, phong thủy cổ đại và đối mặt với những hiện tượng kỳ bí rợn người.\n\nSự hòa quyện giữa phiêu lưu khảo cổ, kinh dị tâm linh và tình đồng đội vào sinh ra tử khiến từng chương truyện luôn căng thẳng nghẹt thở.',
    'Khoa Huyen & Apocalypse':
      'Khoa Huyễn · Mạt Thế mở ra khung cảnh tận thế tang thi, dị biến toàn cầu, kỷ nguyên tinh tế – cơ giáp và cuộc chiến sinh tồn khốc liệt của nhân loại trước những biến cố chưa từng có.\n\nNhịp truyện dồn dập, yếu tố sinh tồn – xây dựng căn cứ – thức tỉnh dị năng đem lại trải nghiệm đọc đầy lôi cuốn.',
    'Vietnamese Literature':
      'Văn Học Việt Nam quy tụ những tác phẩm đậm đà bản sắc dân tộc — từ hiện thực phê phán sắc sảo, truyện ngắn trữ tình vùng sông nước Nam Bộ, ký ức tuổi thơ trong trẻo cho tới những trang viết suy tư về thời cuộc và thân phận con người Việt.\n\nNgôn ngữ tiếng Việt giàu nhạc điệu, gần gũi và lắng đọng giúp mỗi trang sách chạm sâu vào ký ức và trái tim người đọc.',
    'Humor & Satire':
      'Hài Hước · Trào Phúng mang đến tiếng cười duyên dáng, những tình huống oái oăm thông minh và góc nhìn châm biếm sâu cay trước những thói hư tật xấu trong đời sống.\n\nĐây là thể loại giúp giải tỏa căng thẳng tuyệt vời nhưng vẫn đọng lại nhiều suy ngẫm tinh tế sau nụ cười.',
    'Poetry & Short Stories':
      'Thơ · Truyện Ngắn · Tuyển Tập là không gian của những lát cắt đời sống cô đọng, giàu hình ảnh và dư âm cảm xúc — thích hợp để nhâm nhi chậm rãi trong những khoảng lặng mỗi ngày.\n\nMỗi bài thơ hay truyện ngắn đều chắt lọc tinh hoa ngôn từ để khắc họa trọn vẹn một khoảnh khắc đáng nhớ của tâm hồn.',
    'War & Military':
      'Chiến Tranh · Sử Thi tái hiện những năm tháng hào hùng nhưng khốc liệt nơi chiến trường, tôn vinh lòng quả cảm, tình đồng đội, sự hy sinh và khát vọng hòa bình của con người giữa lửa đạn.\n\nNhững trang viết giàu tư liệu lịch sử và chiều sâu nhân bản để lại xúc động mạnh mẽ lâu dài.',
    'Spirituality & Feng Shui':
      'Tâm Linh · Tôn Giáo · Phong Thủy đồng hành cùng người đọc trên hành trình quay về bên trong, tìm hiểu triết lý phương Đông, thực hành chánh niệm, nhân quả và nghệ thuật hài hòa không gian sống.\n\nGiọng văn điềm đạm, sâu lắng giúp tâm trí lắng dịu và tìm thấy sự an nhiên giữa cuộc sống bộn bề.',
    'Education & Thinking':
      'Giáo Dục · Tư Duy tập trung vào phương pháp học tập suốt đời, rèn luyện tư duy phản biện, tư duy logic – sáng tạo và nghệ thuật nuôi dạy, truyền cảm hứng cho thế hệ trẻ.\n\nNhững kiến thức nền tảng thực tế giúp người đọc nâng cao năng lực tự học và giải quyết vấn đề hiệu quả.',
    // --- Broad Umbrella Descriptions ---
    'Mystery & Detective':
      'Trinh thám & Điều tra (Mystery & Detective) là dòng văn học tôn vinh trí tuệ sắc bén, óc quan sát tinh tường và nghệ thuật suy luận logic trước những vụ án tưởng chừng không lời giải. Từ hiện trường khép kín đầy bí ẩn, những manh mối mong manh bị che giấu khéo léo cho đến quá khứ phức tạp của từng nghi phạm, mỗi trang sách đều mời gọi người đọc trực tiếp tham gia vào cuộc điều tra phá án cùng người thám tử.\n\nDòng sách này trải rộng từ trinh thám cổ điển (Whodunit), điều tra cảnh sát hiện đại (Police Procedural), pháp y hình sự (Forensic Mystery) cho tới trinh thám tâm lý Bắc Âu (Nordic Noir). Sức hút bền bỉ của thể loại nằm ở sự cân bằng hoàn hảo giữa những cú ngoặt bất ngờ (plot twists), bầu không khí căng thẳng và chiều sâu đạo đức đằng sau mỗi tội ác.',
    'Thriller & Suspense':
      'Giật gân & Hồi hộp (Thriller & Suspense) cuốn người đọc vào nhịp độ dồn dập nghẹt thở ngay từ những chương đầu tiên, nơi hiểm nguy luôn rình rập và thời gian đếm ngược từng giờ. Khác với trinh thám thuần giải đố, dòng sách Thriller đẩy nhân vật chính vào những tình thế ngàn cân treo sợi tóc — buộc họ phải chạy đua để ngăn chặn một âm mưu lớn, vạch trần kẻ phản bội hoặc bảo vệ mạng sống của những người thân yêu.\n\nThể loại này bao hàm nhiều nhánh đặc sắc như Giật gân tâm lý & Hôn nhân đen tối (Psychological Thriller & Domestic Noir), Tình báo – Điệp viên quốc tế (Espionage), Hành động – Tội phạm và Pháp đình. Những bí mật bị chôn vùi dưới vẻ ngoài hoàn hảo cùng sự đảo chiều liên tục khiến độc giả không thể rời mắt cho đến dòng cuối cùng.',
    'Sci-Fi':
      'Khoa học Viễn tưởng (Science Fiction / Sci-Fi) mở ra cánh cửa khám phá tương lai nhân loại, những nền văn minh ngoài vũ trụ bao la và giới hạn tận cùng của khoa học – công nghệ. Dựa trên nền tảng các giả thuyết vật lý, sinh học, trí tuệ nhân tạo (AI), du hành không gian – thời gian và kỹ thuật di truyền, Sci-Fi đặt ra câu hỏi lớn lao: Điều gì định nghĩa bản chất con người khi thế giới thay đổi hoàn toàn?\n\nTừ sử thi không gian hào hùng (Space Opera), thế giới hậu tận thế khắc nghiệt (Post-Apocalyptic & Dystopian) cho tới Cyberpunk gai góc, mỗi tác phẩm vừa là chuyến phiêu lưu kỳ vĩ vượt qua các vì sao, vừa là tấm gương phản chiếu sâu sắc xã hội hiện đại.',
    'Fantasy':
      'Kỳ ảo & Huyền huyễn (Fantasy) đưa người đọc bước qua ranh giới thực tại để tiến vào những thế giới nhiệm màu của phép thuật cổ xưa, thần thoại, rồng thiêng, các vương quốc huyền bí và những lời tiên tri định mệnh. Ở đó, trí tưởng tượng được giải phóng trọn vẹn qua hệ thống ma thuật độc đáo, lịch sử các chủng tộc và những cuộc hành trình anh hùng vượt qua bóng tối.\n\nBên cạnh dòng Epic Fantasy & Urban Fantasy phương Tây, thể loại này còn giao thoa với Hiện thực huyền ảo (Magical Realism), Cải biên cổ tích – thần thoại và Kiếm hiệp – Tiên hiệp phương Đông, nơi tình bạn, lòng quả cảm, sự hy sinh và khát vọng tự do luôn tỏa sáng rực rỡ.',
    'Romance':
      'Tình cảm & Lãng mạn (Romance) là bản giao hưởng của những rung động trái tim, sự đồng điệu tâm hồn và hành trình hai con người tìm thấy nhau giữa muôn vàn thử thách của cuộc đời. Với lối viết giàu cảm xúc, tinh tế trong từng ánh nhìn và đối thoại, thể loại này khắc họa trọn vẹn vẻ đẹp vừa ngọt ngào vừa mong manh của tình yêu đôi lứa.\n\nDù là chuyện tình thị trấn nhỏ ấm áp (Small-Town Cozy Romance), oan gia ngõ hẹp (Enemies to Lovers), cơ hội thứ hai sau tổn thương hay những mối tình khắc cốt ghi tâm vượt thời gian, dòng sách Romance luôn mang lại cảm giác ấm áp, chữa lành và niềm tin vào hạnh phúc.',
    'Horror':
      'Kinh dị & Siêu nhiên (Horror) đánh thức những nỗi sợ nguyên thủy sâu thẳm nhất trong tiềm thức con người — nơi bóng tối không chỉ ẩn náu trong những ngôi nhà bị nguyền rủa, thực thể tâm linh kỳ dị hay nghi thức trừ tà cổ xưa, mà còn len lỏi ngay trong tâm trí con người khi đối diện với cái chưa biết.\n\nKết hợp giữa bầu không khí u tối ngột ngạt (Gothic & Atmospheric Horror), yếu tố siêu nhiên rùng rợn và chiều sâu ẩn dụ xã hội, những tác phẩm kinh dị xuất sắc không chỉ khiến người đọc lạnh sống lưng mà còn để lại dư âm ám ảnh lâu dài về lòng dũng cảm và bản năng sinh tồn.',
    'Historical Fiction':
      'Tiểu thuyết Lịch sử (Historical Fiction) tái hiện sống động hơi thở của những thời đại đã lùi xa — từ các triều đại phong kiến đầy biến động, châu Âu thời Trung cổ & Phục hưng, nước Anh thời Tudor – Victoria cho tới khói lửa của hai cuộc Thế chiến. Qua lăng kính văn chương giàu tư liệu, quá khứ hiện lên không còn là những con số khô khan mà bằng máu thịt, khát vọng và số phận con người.\n\nSự hòa quyện giữa bối cảnh lịch sử chân thực với cốt truyện trinh thám, gián điệp hoặc bi kịch gia tộc giúp người đọc vừa đắm chìm trong một câu chuyện cuốn hút, vừa thấu hiểu sâu sắc văn hóa, phong tục và những bước ngoặt định hình thế giới.',
    'Classic & Literary Fiction':
      'Văn học Kinh điển & Đương đại (Classic & Literary Fiction) quy tụ những kiệt tác vượt thời gian của các đại văn hào thế giới cùng những tiểu thuyết văn chương đương đại giàu chất suy tư và chữa lành. Không chạy theo công thức giải trí đơn thuần, dòng sách này chăm chút từng câu chữ nghệ thuật, đi sâu khám phá vẻ đẹp bình dị đời thường, nỗi cô đơn đô thị và những góc khuất tinh tế nhất của tâm hồn.\n\nTừ các tác phẩm kinh điển bất hủ cho đến dòng văn học chữa lành Á Đông (những hiệu sách nhỏ, tiệm bánh đêm khuya, cửa hàng tiện lợi ven biển), mỗi cuốn sách là một khoảng lặng dịu dàng giúp người đọc lắng nghe và thấu cảm với chính mình.',
    'Classic Literature':
      'Văn học Kinh điển (Classic Literature) là kho tàng những kiệt tác văn chương vượt qua thử thách của hàng thế kỷ, kết tinh tư tưởng nhân văn sâu sắc và nghệ thuật ngôn từ bậc thầy của nhân loại. Mỗi tác phẩm mở ra bức tranh toàn cảnh về thời đại, phẩm giá con người, tình yêu, tham vọng và sự cứu rỗi.\n\nĐọc lại kinh điển ở mỗi giai đoạn cuộc đời luôn mang đến những tầng ý nghĩa mới mẻ, bồi đắp nền tảng thẩm mỹ và chiều sâu tri thức bền vững cho người yêu sách.',
    'Business & Finance':
      'Kinh doanh & Tài chính (Business & Finance) cung cấp hệ thống tư duy chiến lược, nguyên lý kinh tế học ứng dụng, nghệ thuật quản trị lãnh đạo và phương pháp đầu tư tài chính bền vững trong kỷ nguyên hiện đại. Thông qua các nghiên cứu tình huống thực tiễn và bài học thành bại của những tập đoàn lớn, dòng sách này giúp người đọc nhìn thấu quy luật vận hành của dòng tiền và thị trường.\n\nĐây là nguồn tham khảo thiết thực dành cho bất kỳ ai muốn nâng cao năng lực ra quyết định, khởi nghiệp thông minh và xây dựng tự do tài chính cá nhân.',
    'Self-Help & Productivity':
      'Phát triển Bản thân & Hiệu suất (Self-Help & Productivity) tập trung vào nghệ thuật kiến tạo thói quen tích cực, quản trị thời gian – năng lượng, rèn luyện sự tập trung sâu (Deep Work) và nuôi dưỡng tư duy cầu tiến. Thay vì những lời khuyên sáo rỗng, các tác phẩm tiêu biểu trong thể loại này kết hợp khoa học hành vi với lộ trình thực hành cụ thể từng bước nhỏ mỗi ngày.\n\nMỗi cuốn sách đóng vai trò như một người đồng hành thực tế, giúp bạn tháo gỡ trì hoãn, cân bằng cảm xúc và phát huy tối đa tiềm năng sẵn có.',
    'Psychology & Philosophy':
      'Tâm lý học & Triết học (Psychology & Philosophy) dẫn dắt người đọc đi sâu khám phá cơ chế vận hành kỳ diệu của tâm trí, khoa học gắn kết tình cảm, các thiên kiến nhận thức cũng như những câu hỏi nền tảng về đạo đức, tình bạn, tình yêu và ý nghĩa tồn tại. Từ đối thoại triết học cổ điển Hy Lạp, chủ nghĩa Khắc kỷ (Stoicism) cho đến tâm lý học thực nghiệm hiện đại, tri thức luôn gắn liền với nghệ thuật sống tỉnh thức.\n\nĐọc dòng sách này giúp mở rộng nhãn quan đa chiều, rèn luyện tư duy phản biện sắc sảo và tìm thấy sự điềm tĩnh vững vàng trước biến động ngoại cảnh.',
    'History & Society':
      'Lịch sử & Khảo cứu Xã hội (History & Society) tập hợp các công trình phi hư cấu sắc sảo phân tích văn hóa, biến chuyển xã hội, lịch sử tư tưởng, bình đẳng giới và những mối quan hệ con người trong thế giới hiện đại. Bằng lập luận chặt chẽ kết hợp tư liệu phong phú và những câu chuyện đời thực sống động, các tác giả bóc tách những định kiến quen thuộc để hé lộ góc nhìn sâu rộng hơn về cộng đồng quanh ta.\n\nĐây là dòng sách khơi gợi đối thoại trí tuệ, bồi đắp sự thấu cảm xã hội và giúp người đọc hiểu rõ cội nguồn của những xu hướng đương đại.',
    'Science & Tech':
      'Khoa học & Công nghệ (Science & Tech) giải mã những quy luật kỳ thú của vũ trụ, vật lý lượng tử, sinh học tiến hóa, y học hiện đại cùng cuộc cách mạng phần mềm và trí tuệ nhân tạo đang định hình tương lai thế giới. Với lối diễn giải mạch lạc, giàu hình ảnh dành cho đại chúng, những khái niệm khoa học phức tạp trở nên gần gũi và đầy cảm hứng khám phá.\n\nThể loại này nuôi dưỡng trí tò mò khoa học, tư duy duy lý dựa trên bằng chứng và cái nhìn toàn diện về hành trình tri thức của nhân loại.',
    'Biography & Memoir':
      'Tiểu sử & Hồi ký (Biography & Memoir) lưu giữ những lát cắt đời thực chân thành, xúc động về hành trình sống, lao động sáng tạo và vượt qua nghịch cảnh của các nhân vật lịch sử, nghệ sĩ, nhà tư tưởng lẫn những con người bình dị phi thường. Không có kịch bản hư cấu nào mạnh mẽ hơn chính sự thật được kể lại bằng trải nghiệm xương máu và sự chiêm nghiệm sâu lắng.\n\nTừng trang hồi ký truyền tải nguồn cảm hứng sống mãnh liệt, sự đồng cảm sâu sắc và những bài học quý giá rút ra từ chính cuộc đời thật.',
    'Light Novel & Manga':
      'Light Novel & Manga mang phong cách kể chuyện trẻ trung, giàu tính thị giác, nhịp điệu linh hoạt và trí tưởng tượng phóng khoáng đặc trưng của văn hóa đại chúng Nhật Bản – Á Đông. Từ những cuộc phiêu lưu chuyển sinh sang thế giới khác (Isekai), giả tưởng học đường cho tới trinh thám đời thường dí dỏm, thể loại này luôn tạo nên thế giới nhân vật sống động và giàu cá tính.\n\nSự kết hợp giữa cốt truyện lôi cuốn, hội thoại tự nhiên và cảm xúc trong trẻo giúp dòng sách này trở thành lựa chọn giải trí tuyệt vời sau những giờ làm việc căng thẳng.',
    'Young Adult':
      'Văn học Tuổi mới lớn (Young Adult / YA) khắc họa chân thực ngưỡng cửa trưởng thành đầy bão giông nhưng cũng rực rỡ ước mơ của tuổi trẻ — nơi những rung động đầu đời, tình bạn tri kỷ, nỗi chênh vênh định hình bản sắc cá nhân và lòng dũng cảm đối diện mất mát đan xen mãnh liệt.\n\nDù đặt trong bối cảnh hiện đại, học đường hay giả tưởng kịch tính, các tác phẩm YA luôn chạm tới trái tim người đọc ở mọi lứa tuổi nhờ sự chân thành, nồng nhiệt và khát vọng vươn tới ánh sáng.',
    'Adventure & Action':
      'Phiêu lưu & Hành động (Adventure & Action) đưa người đọc dấn thân vào những chuyến thám hiểm kỳ vĩ qua rừng rậm hoang sơ, đại dương sâu thẳm, thành phố cổ bị lãng quên hay những phi vụ chạy đua nghẹt thở. Nhịp truyện sôi nổi, bối cảnh rộng mở và tinh thần khám phá không giới hạn tạo nên sức lôi cuốn khó cưỡng.\n\nTừng thử thách sinh tồn, mật mã cổ đại và tình đồng đội gắn kết giúp người đọc trải nghiệm cảm giác hồi hộp, tự do và đầy năng lượng.',
    'Essays & Travel':
      'Tản văn & Du ký (Essays & Travel) ghi lại những chiêm nghiệm tinh tế về đời sống, văn hóa, ký ức và những vùng đất xa xôi qua lăng kính cá nhân giàu chất thơ của tác giả. Không bị ràng buộc bởi cốt truyện kịch tính, dòng sách này chinh phục độc giả bằng giọng văn chân thành, quan sát sắc sảo và nhịp điệu khoan thai.\n\nĐây là lựa chọn hoàn hảo cho những buổi tối yên tĩnh, giúp mở rộng tầm mắt về thế giới và lắng dịu tâm hồn.',
    'Children & Middle Grade':
      'Văn học Thiếu nhi & Đồng thoại (Children & Middle Grade) mở ra khu vườn trí tưởng tượng trong trẻo, hài hước và giàu tính nhân văn dành cho độc giả nhỏ tuổi lẫn những người lớn muốn tìm lại tuổi thơ. Qua những nhân vật đáng yêu, bài học về lòng tốt, sự dũng cảm và tình bạn luôn được truyền tải một cách tự nhiên, ấm áp.\n\nNhững câu chuyện nhẹ nhàng nhưng sâu sắc này bồi đắp niềm yêu thích đọc sách và sự đồng cảm từ những trang đầu đời.',
    'General Fiction':
      'Văn học Tổng hợp (General Fiction) bao gồm những câu chuyện đa sắc màu phản ánh muôn mặt đời sống xã hội, các mối quan hệ gia đình, tình bạn và hành trình nội tâm của con người hiện đại. Không bị giới hạn trong một khuôn mẫu thể loại cứng nhắc, mỗi cuốn sách mang một giọng điệu riêng biệt và giàu sức gợi.\n\nĐây là không gian dành cho những độc giả yêu thích sự tự do khám phá những miền cảm xúc mới mẻ qua từng trang viết.',
  };

  // Vietnamese aliases pointing to canonical essays
  const GENRE_VI_ALIASES = {
    'Trinh thám': 'Mystery & Detective',
    'Giật gân': 'Thriller & Suspense',
    'Khoa học VT': 'Sci-Fi',
    'Kỳ ảo': 'Fantasy',
    'Tình cảm': 'Romance',
    'Kinh dị': 'Horror',
    'Lịch sử': 'Historical Fiction',
    'Kinh điển': 'Classic Literature',
    'Văn học': 'Classic & Literary Fiction',
    'Kinh doanh': 'Business & Finance',
    'Phát triển bản thân': 'Self-Help & Productivity',
    'Tâm lý · Triết học': 'Psychology & Philosophy',
    'Xã hội · Khảo cứu': 'History & Society',
    'Khoa học · Công nghệ': 'Science & Tech',
    'Tiểu sử · Hồi ký': 'Biography & Memoir',
    'Light Novel': 'Light Novel & Manga',
    'Phiêu lưu': 'Adventure & Action',
    'Tản văn · Du ký': 'Essays & Travel',
    'Thiếu nhi': 'Children & Middle Grade',
    'Tuổi mới lớn': 'Young Adult',
    'Tiên Hiệp': 'Xianxia & Cultivation',
    'Kiếm Hiệp': 'Wuxia & Martial Arts',
    'Huyền Ảo': 'Xuanhuan & Superpowers',
    'Xuyên Không · Trọng Sinh': 'Time-Slip & Rebirth',
    'Võng Du · Vô Hạn Lưu': 'LitRPG & Infinite Flow',
    'Cổ Đại · Cung Đấu': 'Ancient Romance & Palace',
    'Đam Mỹ': 'Danmei & BL',
    'Đô Thị · Quan Trường': 'Urban & Officialdom',
    'Trộm Mộ': 'Tomb Raiding & Occult',
    'Khoa Huyễn': 'Khoa Huyen & Apocalypse',
    'Văn Học Việt Nam': 'Vietnamese Literature',
    'Hài Hước': 'Humor & Satire',
    'Thơ · Truyện Ngắn': 'Poetry & Short Stories',
    'Chiến Tranh': 'War & Military',
    'Tâm Linh · Phong Thủy': 'Spirituality & Feng Shui',
    'Giáo Dục · Tư Duy': 'Education & Thinking',
  };

  const GENRE_LABELS_VI = {
    // Granular Goodreads & DTV eBook Sub-Genre Labels
    'Xianxia & Cultivation': 'Tiên Hiệp · Tu Tiên',
    'Wuxia & Martial Arts': 'Kiếm Hiệp · Võ Hiệp',
    'Xuanhuan & Superpowers': 'Huyền Ảo · Dị Năng',
    'Time-Slip & Rebirth': 'Xuyên Không · Trọng Sinh',
    'LitRPG & Infinite Flow': 'Võng Du · Vô Hạn Lưu',
    'Ancient Romance & Palace': 'Ngôn Tình Cổ Đại · Cung Đấu',
    'Danmei & BL': 'Đam Mỹ · BL',
    'Urban & Officialdom': 'Đô Thị · Quan Trường',
    'Tomb Raiding & Occult': 'Trộm Mộ · Linh Dị',
    'Khoa Huyen & Apocalypse': 'Khoa Huyễn · Mạt Thế',
    'Vietnamese Literature': 'Văn Học Việt Nam',
    'Humor & Satire': 'Hài Hước · Trào Phúng',
    'Poetry & Short Stories': 'Thơ · Truyện Ngắn',
    'War & Military': 'Chiến Tranh · Sử Thi',
    'Spirituality & Feng Shui': 'Tâm Linh · Phong Thủy',
    'Education & Thinking': 'Giáo Dục · Tư Duy',
    'Domestic Noir': 'Domestic Noir · Hôn nhân đen tối',
    'Psychological Thriller': 'Psychological Thriller · Giật gân tâm lý',
    Whodunit: 'Whodunit · Phá án cổ điển',
    'Amateur Sleuth': 'Amateur Sleuth · Thám tử nghiệp dư',
    'Cozy Mystery': 'Cozy Mystery · Trinh thám nhẹ nhàng',
    'Police Procedural': 'Police Procedural · Điều tra cảnh sát',
    'Forensic & Crime': 'Forensic & Crime · Pháp y & Hình sự',
    'Historical Mystery': 'Historical Mystery · Trinh thám lịch sử',
    'Private Investigator': 'Private Investigator · Thám tử tư',
    'Nordic Noir': 'Nordic Noir · Trinh thám Bắc Âu',
    'Legal Thriller': 'Legal Thriller · Giật gân pháp đình',
    'Espionage & Spy': 'Espionage · Tình báo & Điệp viên',
    'Action Thriller': 'Action Thriller · Hành động & Truy đuổi',
    'Serial Killer & Dark Crime': 'Serial Killer · Sát nhân hàng loạt',
    'Gothic & Haunted': 'Gothic Horror · Kinh dị Ma ám',
    'Supernatural & Body Horror': 'Supernatural Horror · Kinh dị Siêu nhiên',
    'Dystopian & Near-Future': 'Dystopian · Phản địa đàng',
    'Space Opera & Sci-Fi': 'Space Opera · Sử thi Không gian',
    'Cyberpunk & Tech Sci-Fi': 'Cyberpunk · Công nghệ & AI',
    Romantasy: 'Romantasy · Kỳ ảo Lãng mạn',
    'Epic & High Fantasy': 'Epic Fantasy · Kỳ ảo Sử thi',
    'Mythological Retelling': 'Mythology · Thần thoại Cải biên',
    'Urban & Cozy Fantasy': 'Urban Fantasy · Kỳ ảo Đô thị',
    'Contemporary Romance': 'Contemporary Romance · Tình cảm Hiện đại',
    'Dark & Steamy Romance': 'Dark Romance · Tình cảm Gai góc',
    'Historical Romance': 'Historical Romance · Lãng mạn Cổ điển',
    'YA Mystery & Thriller': 'YA Mystery · Trinh thám Tuổi teen',
    'Healing & Cozy Fiction': 'Healing Fiction · Văn học Chữa lành',
    'Feminism & Gender': 'Feminism · Nữ quyền & Giới',
    'Health & Body Science': 'Health & Body · Sức khỏe & Cơ thể',
    // Broad Umbrella Labels
    'Mystery & Detective': 'Trinh thám & Điều tra',
    'Thriller & Suspense': 'Giật gân & Hồi hộp',
    'Sci-Fi': 'Khoa học Viễn tưởng',
    'Fantasy': 'Kỳ ảo & Huyền huyễn',
    'Romance': 'Tình cảm & Lãng mạn',
    'Horror': 'Kinh dị & Siêu nhiên',
    'Historical Fiction': 'Tiểu thuyết Lịch sử',
    'Classic & Literary Fiction': 'Văn học Đương đại',
    'Classic Literature': 'Văn học Kinh điển',
    'Business & Finance': 'Kinh doanh & Tài chính',
    'Self-Help & Productivity': 'Phát triển Bản thân',
    'Psychology & Philosophy': 'Tâm lý học & Triết học',
    'History & Society': 'Lịch sử & Xã hội',
    'Science & Tech': 'Khoa học & Công nghệ',
    'Biography & Memoir': 'Tiểu sử & Hồi ký',
    'Light Novel & Manga': 'Light Novel & Manga',
    'Young Adult': 'Tuổi mới lớn',
    'Adventure & Action': 'Phiêu lưu & Hành động',
    'Essays & Travel': 'Tản văn & Du ký',
    'Children & Middle Grade': 'Thiếu nhi',
    'General Fiction': 'Tiểu thuyết tổng hợp',
  };

  function getGenreLabelVi(genreName) {
    const raw = String(genreName || '').trim();
    if (!raw) return 'Khác';
    if (GENRE_LABELS_VI[raw]) return GENRE_LABELS_VI[raw];
    const canon = canonicalizeGenreName(raw);
    return GENRE_LABELS_VI[canon] || raw;
  }

  function isSegmentVietnamese(seg) {
    const s = String(seg || '').trim();
    if (!s || s.length < 18) return true;
    const letters = (s.match(/[a-zA-Z\u00c0-\u024f\u1e00-\u1eff]/g) || []).length;
    if (letters < 12) return true;
    const viChars = (s.match(/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi) || []).length;
    const viWordHits = (s.match(/\b(của|và|những|người|trong|một|được|không|với|truyện|cuốn|tác|giả|bộ|thể|loại|câu|chuyện|sách|tập|này|khi|đã|sẽ|về|cho|nhưng|rất|cùng|hay|đến|như|mình|bạn|đời|là|có|từ|sau|trước|giữa|khởi|đầu|tiểu|thuyết)\b/gi) || []).length;
    const enWordHits = (s.match(/\b(the|and|with|that|this|from|have|has|will|into|about|their|when|where|which|who|his|her|she|him|for|but|not|are|was|were|been|novel|story|series|murder|detective|author|book|bestselling|years?|after|before|in|of|to|on|at|by|is|it|as|an|or|be|new|world|killer|hunts|rules|follows|following|between)\b/gi) || []).length;
    const asciiWords = (s.match(/\b[a-zA-Z]{3,}\b/g) || []).length;
    if (viChars === 0 && (asciiWords >= 4 || (asciiWords >= 3 && enWordHits >= 1))) return false;
    if (enWordHits >= 2 && viChars <= 1) return false;
    if (enWordHits >= 4 && enWordHits > viWordHits * 1.4 && viChars / letters < 0.06) return false;
    const ratio = viChars / letters;
    if (ratio >= 0.045 || (viWordHits >= 3 && viWordHits >= enWordHits)) return true;
    return true;
  }

  function isMostlyVietnamese(text) {
    const s = String(text || '').trim();
    if (!s || s.length < 18) return true;
    if (!isSegmentVietnamese(s)) return false;
    // Detect bilingual / half-translated descriptions (e.g. Vietnamese header paragraph + English blurb paragraph or sentence)
    const paragraphs = s.split(/\n+/).map((p) => p.trim()).filter((p) => p.length >= 20);
    for (const para of paragraphs) {
      if (!isSegmentVietnamese(para)) return false;
      // Also check mixed single-paragraph prefix: "Vietnamese intro: English blurb..." or sentences
      const clauses = para.split(/(?<=[.!?])\s+|:\s+/).map((c) => c.trim()).filter((c) => c.length >= 26);
      for (const c of clauses) {
        if (!isSegmentVietnamese(c)) return false;
      }
    }
    return true;
  }

  function getGenreTaxonomyDescription(genreName, books = []) {
    const raw = String(genreName || '').trim();
    const safeBooks = Array.isArray(books) ? books : [];
    if (!raw) return 'Tuyển tập các tác phẩm đặc sắc được lưu trữ và phân loại trong thư viện cá nhân của bạn.';

    const mappedKey = GENRE_VI_ALIASES[raw] || raw;
    let baseEssay = GENRE_TAXONOMY_DESCRIPTIONS[mappedKey] || '';

    if (!baseEssay) {
      const lower = raw.toLowerCase();
      for (const [key, desc] of Object.entries(GENRE_TAXONOMY_DESCRIPTIONS)) {
        if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) {
          baseEssay = desc;
          break;
        }
      }
    }
    if (!baseEssay) {
      for (const rule of GENRE_RULES) {
        if (rule.genre.toLowerCase() === raw.toLowerCase() || rule.tag.toLowerCase() === raw.toLowerCase() || rule.re.test(raw)) {
          baseEssay = GENRE_TAXONOMY_DESCRIPTIONS[rule.genre] || '';
          if (baseEssay) break;
        }
      }
    }
    if (!baseEssay) {
      baseEssay =
        `${raw} là nhóm chủ đề quy tụ những tác phẩm mang phong cách, bối cảnh và cảm hứng nghệ thuật đặc trưng trong thư viện của bạn. Các đầu sách thuộc nhánh này mở ra những góc nhìn phong phú, kết hợp giữa chiều sâu nội dung và sức hấp dẫn riêng biệt của từng tác giả.\n\nViệc phân loại theo chủ đề ${raw} giúp bạn dễ dàng khám phá mạch đọc liền mạch, so sánh bút pháp giữa các nhà văn cùng dòng và nhanh chóng tìm thấy cuốn sách phù hợp nhất với tâm trạng hiện tại.`;
    }

    // Append rich personalized library insights paragraph if books are provided!
    if (safeBooks.length > 0) {
      const authorCounts = new Map();
      const seriesSet = new Set();
      for (const b of safeBooks) {
        if (b?.author && !isUnknownAuthor(b.author)) {
          authorCounts.set(b.author, (authorCounts.get(b.author) || 0) + 1);
        }
        if (b?.series) seriesSet.add(b.series);
      }
      const topAuthors = Array.from(authorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([a]) => a);
      const sampleTitles = safeBooks
        .slice(0, 4)
        .map((b) => b?.title)
        .filter(Boolean);

      const parts = [`Trong thư viện hiện tại của bạn có ${safeBooks.length} cuốn sách thuộc thể loại này`];
      if (seriesSet.size > 0) {
        parts[0] += ` (bao gồm ${seriesSet.size} bộ truyện dài kỳ)`;
      }
      parts[0] += '.';
      if (topAuthors.length > 0) {
        parts.push(`Các tác giả tiêu biểu góp mặt gồm: ${topAuthors.join(', ')}.`);
      }
      if (sampleTitles.length > 0) {
        parts.push(`Một số tựa sách nổi bật bạn có thể bắt đầu đọc ngay: "${sampleTitles.join('", "')}".`);
      }
      return `${baseEssay}\n\n${parts.join(' ')}`;
    }

    return baseEssay;
  }

  // Clean raw OPF subjects / Google Books categories into canonical genres (strictCanonical by default to avoid micro-genre clutter!)
  function normalizeSubjectsToGenres(subjectsRaw, { strictCanonical = true } = {}) {
    const list = Array.isArray(subjectsRaw) ? subjectsRaw : subjectsRaw ? [subjectsRaw] : [];
    const genres = [];
    const tags = [];
    const seenG = new Set();
    const seenT = new Set();

    const noisyRe =
      /\b(fiction|general|ebooks?|calibre|novel|books?|nonfiction|non-fiction|literature|general fiction|protected daisy|accessible book|in library|large type|open_syllabus|reading level|reviewed|award|bestseller|new york times|internet archive|overdrive|lending|translations? into|juvenile)\b|\(|\)|,\s*fiction$/i;

    const addGenre = (g) => {
      const clean = canonicalizeGenreName(g);
      if (!clean || clean.length < 2 || clean.length > 44) return;
      if (noisyRe.test(clean) && !GENRE_CANONICAL_MAP[clean.toLowerCase()]) return;
      if (/^(FIC|NON|JUV|BIO|BUS|HIS|SCI)\d+/i.test(clean)) return;
      const key = clean.toLowerCase();
      if (!seenG.has(key)) {
        seenG.add(key);
        genres.push(clean);
      }
    };

    const addTag = (t) => {
      const clean = String(t || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seenT.has(key)) {
        seenT.add(key);
        tags.push(clean);
      }
    };

    // Preserve granular Goodreads sub-genre subjects directly instead of flattening them!
    const subGenreMap = [
      { re: /\b(domestic noir|domestic thriller|domestic suspense)\b/i, genre: 'Domestic Noir', tag: 'Domestic Noir' },
      { re: /\b(psychological thriller|psychological suspense)\b/i, genre: 'Psychological Thriller', tag: 'Giật gân tâm lý' },
      { re: /\b(whodunit|whodunnit|locked[- ]room|murder mystery|golden age mystery)\b/i, genre: 'Whodunit', tag: 'Whodunit' },
      { re: /\b(amateur sleuth|amateur detective)\b/i, genre: 'Amateur Sleuth', tag: 'Amateur Sleuth' },
      { re: /\b(cozy mystery|cosy mystery|culinary mystery)\b/i, genre: 'Cozy Mystery', tag: 'Cozy Mystery' },
      { re: /\b(police procedural|detective procedural)\b/i, genre: 'Police Procedural', tag: 'Điều tra cảnh sát' },
      { re: /\b(forensic|true crime|medical thriller)\b/i, genre: 'Forensic & Crime', tag: 'Pháp y · Hình sự' },
      { re: /\b(historical mystery|victorian mystery|regency mystery)\b/i, genre: 'Historical Mystery', tag: 'Trinh thám lịch sử' },
      { re: /\b(private investigator|private eye|hardboiled|noir)\b/i, genre: 'Private Investigator', tag: 'Thám tử tư' },
      { re: /\b(nordic noir|scandinavian noir|scandi noir)\b/i, genre: 'Nordic Noir', tag: 'Nordic Noir' },
      { re: /\b(legal thriller|courtroom)\b/i, genre: 'Legal Thriller', tag: 'Pháp đình' },
      { re: /\b(espionage|spy thriller|spy fiction)\b/i, genre: 'Espionage & Spy', tag: 'Tình báo · Điệp viên' },
      { re: /\b(action thriller|conspiracy thriller|techno-thriller)\b/i, genre: 'Action Thriller', tag: 'Hành động · Truy đuổi' },
      { re: /\b(serial killer|dark crime)\b/i, genre: 'Serial Killer & Dark Crime', tag: 'Sát nhân hàng loạt' },
      { re: /\b(gothic|haunted house|ghost story)\b/i, genre: 'Gothic & Haunted', tag: 'Gothic · Ma ám' },
      { re: /\b(supernatural horror|body horror|cosmic horror|lovecraftian)\b/i, genre: 'Supernatural & Body Horror', tag: 'Kinh dị siêu nhiên' },
      { re: /\b(post[- ]apocalyptic|dystopia|dystopian|near[- ]future|speculative)\b/i, genre: 'Dystopian & Near-Future', tag: 'Phản địa đàng' },
      { re: /\b(space opera|military sci-fi)\b/i, genre: 'Space Opera & Sci-Fi', tag: 'Space Opera' },
      { re: /\b(cyberpunk|time travel|futuristic)\b/i, genre: 'Cyberpunk & Tech Sci-Fi', tag: 'Cyberpunk · Công nghệ' },
      { re: /\b(romantasy|romantic fantasy|fantasy romance)\b/i, genre: 'Romantasy', tag: 'Romantasy' },
      { re: /\b(epic fantasy|high fantasy|dark fantasy|grimdark)\b/i, genre: 'Epic & High Fantasy', tag: 'Epic Fantasy' },
      { re: /\b(mytholog|retelling|fairy tale retelling)\b/i, genre: 'Mythological Retelling', tag: 'Thần thoại cải biên' },
      { re: /\b(urban fantasy|cozy fantasy|magical realism)\b/i, genre: 'Urban & Cozy Fantasy', tag: 'Kỳ ảo đô thị' },
      { re: /\b(contemporary romance|rom-com|romantic comedy|chick lit)\b/i, genre: 'Contemporary Romance', tag: 'Tình cảm hiện đại' },
      { re: /\b(dark romance|erotica|erotic romance|steamy romance)\b/i, genre: 'Dark & Steamy Romance', tag: 'Dark Romance' },
      { re: /\b(historical romance|regency romance)\b/i, genre: 'Historical Romance', tag: 'Lãng mạn cổ điển' },
      { re: /\b(ya mystery|ya thriller|young adult mystery|young adult thriller)\b/i, genre: 'YA Mystery & Thriller', tag: 'YA Mystery' },
      { re: /\b(healing fiction|cozy fiction|comfort read|slice of life)\b/i, genre: 'Healing & Cozy Fiction', tag: 'Chữa lành' },
      { re: /\b(feminism|feminist|gender studies)\b/i, genre: 'Feminism & Gender', tag: 'Nữ quyền · Giới' },
      { re: /\b(women'?s health|reproductive health|birth control|medical science)\b/i, genre: 'Health & Body Science', tag: 'Sức khỏe · Cơ thể' },
      { re: /\b(tomb raiding|grave robbing)\b/i, genre: 'Tomb Raiding & Occult', tag: 'Trộm Mộ' },
      { re: /\b(action\s*&\s*adventure)\b/i, genre: 'Adventure & Action', tag: 'Phiêu lưu' },
      { re: /\b(humorous|satire|comedy)\b/i, genre: 'Humor & Satire', tag: 'Hài Hước' },
      { re: /\b(literary|contemporary|bookshop)\b/i, genre: 'Classic & Literary Fiction', tag: 'Văn học' },
      { re: /\b(history\s*&\s*social|social|sociology|cultural|politics)\b/i, genre: 'History & Society', tag: 'Xã hội · Khảo cứu' },
    ];

    const fullSubjectStr = list.join(' ; ');

    for (const raw of list) {
      const txt = decodeEntities(String(raw || ''));
      if (!txt || txt.length > 90) continue;
      const parts = txt.split(/\s*[;/|]\s*/).map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        if (/\b(new york times|bestseller|pulitzer|hugo award|nebula award|booker prize|nobel|award)\b/i.test(part)) {
          addTag('Nổi bật');
        }
        // Check exact canonical alias first (handles Goodreads & legacy names like "Science Fiction", "History", "Classic Literature")
        const directCanon = GENRE_CANONICAL_MAP[part.toLowerCase()];
        if (directCanon && directCanon !== 'General Fiction') {
          addGenre(directCanon);
          const matchedCanonRule = GENRE_RULES.find((r) => r.genre === directCanon);
          if (matchedCanonRule) addTag(matchedCanonRule.tag);
          continue;
        }
        let matchedRule = false;
        for (const rule of GENRE_RULES) {
          if (rule.re.test(part) && !(rule.excludeIf && rule.excludeIf.test(fullSubjectStr))) {
            addGenre(rule.genre);
            addTag(rule.tag);
            matchedRule = true;
          }
        }
        if (!matchedRule) {
          for (const sm of subGenreMap) {
            if (sm.re.test(part)) {
              addGenre(sm.genre);
              addTag(sm.tag);
              matchedRule = true;
              break;
            }
          }
        }
        if (!strictCanonical && !matchedRule && part.length >= 3 && part.length <= 36) {
          addGenre(part);
        }
        if (genres.length >= 5) break;
      }
      if (genres.length >= 5) break;
    }

    return { genres: suppressRedundantBroadGenres(genres).slice(0, 4), tags };
  }

  function detectLanguageTag(lang, title, description) {
    const l = String(lang || '').toLowerCase();
    const sample = `${title || ''} ${description || ''}`;
    const viChars = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
    if (l.startsWith('vi') || viChars.test(sample)) return 'Tiếng Việt';
    if (l.startsWith('en')) return 'Tiếng Anh';
    if (l.startsWith('ja') || /[\u3040-\u30ff]/.test(sample)) return 'Tiếng Nhật';
    if (l.startsWith('fr')) return 'Tiếng Pháp';
    if (l.startsWith('zh') || /[\u4e00-\u9fff]/.test(sample)) return 'Tiếng Trung';
    if (l.startsWith('ko') || /[\uac00-\ud7af]/.test(sample)) return 'Tiếng Hàn';
    if (l.startsWith('de')) return 'Tiếng Đức';
    if (/[a-zA-Z]{3,}/.test(sample)) return 'Tiếng Anh';
    return '';
  }

  function inferGenresAndTags({ title = '', author = '', description = '', subjects = [], series = '', language = '', size = 0 }) {
    const fromSub = normalizeSubjectsToGenres(subjects, { strictCanonical: true });
    const scoreMap = new Map(); // genre -> score
    const tagByGenre = new Map(); // genre -> canonical tag
    const tags = [...fromSub.tags];
    const seenT = new Set(tags.map((t) => t.toLowerCase()));

    for (const rule of GENRE_RULES) {
      tagByGenre.set(rule.genre, rule.tag);
    }

    const addScore = (genre, pts, tag = '') => {
      if (!genre || genre === 'General Fiction') return;
      scoreMap.set(genre, (scoreMap.get(genre) || 0) + pts);
      if (tag) pushT(tag);
    };

    const pushT = (t) => {
      const k = String(t || '').toLowerCase();
      if (t && !seenT.has(k) && tags.length < 8) {
        seenT.add(k);
        tags.push(t);
      }
    };

    // Signal 1: Explicit OPF / API subjects (+4)
    fromSub.genres.forEach((g, idx) => {
      addScore(g, idx === 0 ? 5 : 4, tagByGenre.get(g) || '');
    });

    // Signal 2: Author / Series curated priors (+4)
    const authorSeriesHay = `${author || ''} ${series || ''} ${title || ''}`;
    for (const prior of AUTHOR_GENRE_PRIORS) {
      if (prior.excludeIf && prior.excludeIf.test(authorSeriesHay)) continue;
      if (prior.re.test(authorSeriesHay)) {
        addScore(prior.genre, 4, prior.tag);
      }
    }

    // Signal 3 & 4: Title/Series match (+3) vs Description match (multi-hit density bonus up to +3.2), respecting excludeIf
    const titleSeriesHay = `${title || ''} ${series || ''}`;
    const descHay = `${description || ''}`;
    const fullHay = `${titleSeriesHay} ${author || ''} ${descHay}`;

    for (const rule of GENRE_RULES) {
      if (rule.excludeIf && rule.excludeIf.test(fullHay)) continue;
      const titleMatched = rule.re.test(titleSeriesHay);
      if (titleMatched) {
        addScore(rule.genre, 3, rule.tag);
      }
      if (descHay) {
        const globalRe = new RegExp(rule.re.source, 'gi');
        const hits = descHay.match(globalRe);
        if (hits && hits.length > 0) {
          const uniqHits = new Set(hits.map((h) => h.toLowerCase())).size;
          const descPts = titleMatched
            ? Math.min(2, 0.8 + uniqHits * 0.4)
            : uniqHits >= 3
            ? 3.2
            : uniqHits === 2
            ? 2.2
            : 1.5;
          addScore(rule.genre, descPts, rule.tag);
        }
      }
    }

    // Slight suppression for weak blurb-only noise when Mystery/Thriller/Horror sub-genres strongly dominate
    let strongCrime = 0;
    for (const [g, pts] of scoreMap.entries()) {
      if (CRIME_THRILLER_HORROR_GENRES.has(g)) strongCrime += pts;
    }
    if (strongCrime >= 4) {
      for (const noisy of ['Romance', 'Contemporary Romance', 'Adventure & Action', 'History & Society']) {
        if ((scoreMap.get(noisy) || 0) > 0 && (scoreMap.get(noisy) || 0) <= 1.5) {
          scoreMap.delete(noisy);
        }
      }
    }

    // Drop broad umbrella buckets whenever at least one specific Goodreads sub-genre of that family matched strongly!
    for (const [broad, subs] of Object.entries(BROAD_TO_SUBGENRES)) {
      if (!scoreMap.has(broad)) continue;
      const hasStrongSub = subs.some((sg) => (scoreMap.get(sg) || 0) >= 2);
      if (hasStrongSub) {
        scoreMap.delete(broad);
      }
    }

    // Cross-umbrella cleanup: when strong granular Thriller/Mystery sub-genres already classify a book,
    // prevent casual blurb words ("murder", "detective", "suspense") from re-adding the coarse opposite umbrella!
    const strongMysterySub = BROAD_TO_SUBGENRES['Mystery & Detective'].some((sg) => (scoreMap.get(sg) || 0) >= 4);
    const strongThrillerSub = BROAD_TO_SUBGENRES['Thriller & Suspense'].some((sg) => (scoreMap.get(sg) || 0) >= 4);
    if (strongThrillerSub && (scoreMap.get('Mystery & Detective') || 0) <= 3.5) {
      scoreMap.delete('Mystery & Detective');
    }
    if (strongMysterySub && (scoreMap.get('Thriller & Suspense') || 0) <= 3.5) {
      scoreMap.delete('Thriller & Suspense');
    }

    // Avoid keeping both Classic Literature and Classic & Literary Fiction together
    if (scoreMap.has('Classic Literature') && scoreMap.has('Classic & Literary Fiction')) {
      if ((scoreMap.get('Classic Literature') || 0) >= (scoreMap.get('Classic & Literary Fiction') || 0)) {
        scoreMap.delete('Classic & Literary Fiction');
      } else {
        scoreMap.delete('Classic Literature');
      }
    }

    const sortedEntries = Array.from(scoreMap.entries())
      .filter(([, s]) => s >= 1)
      .sort((a, b) => b[1] - a[1]);

    // Require stronger evidence (>= 1.5) for secondary genres when primary is already strong (>= 4)
    const primaryScore = sortedEntries[0]?.[1] || 0;
    const genres = suppressRedundantBroadGenres(
      sortedEntries
        .filter(([, s], idx) => idx === 0 || (primaryScore >= 4 ? s >= 2 : s >= 1.5))
        .map(([g]) => g)
    ).slice(0, 4);

    if (/\bpsychological\s+(?:thriller|suspense)\b|\bdomestic\s+noir\b/i.test(fullHay)) {
      pushT('Tâm lý tội phạm');
    }

    // Only apply 'Chữa lành' tag when cozy/healing keywords genuinely match
    if (/\b(healing fiction|bookshop|pastry shop|convenience store|mind laundry|cozy|comfort read)\b|chữa lành|ấm áp|hiệu sách|tiệm bánh/i.test(fullHay)) {
      pushT('Chữa lành');
    }

    if (genres.length === 0) {
      genres.push('Classic & Literary Fiction');
    }

    // Keep only tags aligned with surviving genres (+ smart meta tags)
    const validGenreTags = new Set(genres.map((g) => tagByGenre.get(g)).filter(Boolean));
    const cleanedTags = [];
    const seenClean = new Set();
    const allKnownGenreTags = new Set(GENRE_RULES.map((r) => r.tag));
    for (const t of tags) {
      if (allKnownGenreTags.has(t) && !validGenreTags.has(t)) continue;
      if (t === 'Văn học · Chữa lành') continue;
      const k = t.toLowerCase();
      if (!seenClean.has(k)) {
        seenClean.add(k);
        cleanedTags.push(t);
      }
    }

    // Ensure primary genre tag is placed prominently near the front
    const primaryTag = tagByGenre.get(genres[0]);
    if (primaryTag && !seenClean.has(primaryTag.toLowerCase())) {
      cleanedTags.unshift(primaryTag);
      seenClean.add(primaryTag.toLowerCase());
    }

    const pushFinal = (t) => {
      const k = String(t || '').toLowerCase();
      if (t && !seenClean.has(k) && cleanedTags.length < 8) {
        seenClean.add(k);
        cleanedTags.push(t);
      }
    };

    // Add useful smart discovery tags
    const langTag = detectLanguageTag(language, title, description);
    if (langTag) pushFinal(langTag);

    if (series) pushFinal('Theo bộ');
    if (/\b(bestseller|new york times|pulitzer|nobel|booker prize|hugo award|nebula award|award[- ]winning)\b|bán chạy|giải thưởng/i.test(fullHay)) {
      pushFinal('Nổi bật');
    }
    if (size > 0) {
      if (size < 280 * 1024) pushFinal('Đọc nhanh');
      else if (size > 2.2 * 1024 * 1024) pushFinal('Trường thiên');
    }

    return { genres: genres.slice(0, 4), tags: cleanedTags.slice(0, 6) };
  }

  function extractPubYearHint(book = {}) {
    const hay = `${book.fileName || ''} ${book.title || ''} ${(book.description || '').slice(0, 320)}`;
    const m = hay.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
    return m ? Number(m[1]) : 9999;
  }

  /**
   * Guarantees EVERY distinct work belonging to a series has a valid, collision-free numeric `seriesIndex`.
   * - Duplicate editions of the SAME work (same `normalizeBookDedupTitle`) share the same `seriesIndex` so pre-dedup scans stay consistent.
   * - Distinct works claiming the same `seriesIndex` (e.g. Calibre default `1.0` or UK/US numbering conflict) are disambiguated cleanly.
   */
  function assignSeriesVolumeNumbers(books) {
    if (!Array.isArray(books) || books.length === 0) return books;

    const groups = new Map(); // canonicalSeriesKey -> book[]
    for (const b of books) {
      if (!b || !b.series) continue;
      const key = String(b.series)
        .trim()
        .toLowerCase()
        .replace(/^(?:the|a|an)\s+/i, '')
        .replace(/[’']/g, "'")
        .replace(/\s+/g, ' ');
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }

    const getExplicitFileOrTitleIdx = (b) => {
      const fnMeta = parseFilenameMeta(b.fileName || '');
      if (fnMeta.seriesIndex != null && Number.isFinite(fnMeta.seriesIndex)) return fnMeta.seriesIndex;
      const hint = extractVolumeIndexHint(b.title || '', b.fileName || '', '', b.series || '');
      return hint != null && Number.isFinite(hint) ? hint : null;
    };

    for (const group of groups.values()) {
      // Cluster group members by canonical work title so duplicate files of the exact same book move together.
      // Never merge two works that have different authors or conflicting non-null explicit volume numbers (e.g. truncated "Millennium 06 The Girl" vs "Millennium 2 The Girl").
      const workMap = new Map(); // workKey -> { workKey, books: [], explicitNums: Set, rep: book }
      for (const b of group) {
        const baseTitleKey = normalizeBookDedupTitle(b.title, b.series);
        const authKey = normalizeBookDedupAuthor(b.author);
        const explicitHint = getExplicitFileOrTitleIdx(b);
        const baseKey = b._keepDistinctWork
          ? `${baseTitleKey || ''}::${authKey}::id:${b.id || Math.random()}`
          : baseTitleKey
          ? `${baseTitleKey}::${authKey}`
          : String(b.id || b.title || Math.random());
        let targetKey = baseKey;
        if (baseTitleKey && explicitHint != null && workMap.has(baseKey)) {
          const existing = workMap.get(baseKey);
          const hasConflict = existing.explicitNums.size > 0 && !existing.explicitNums.has(explicitHint);
          if (hasConflict) {
            targetKey = `${baseKey}::#${explicitHint}`;
          }
        }
        if (!workMap.has(targetKey)) {
          workMap.set(targetKey, {
            workKey: targetKey,
            books: [b],
            explicitNums: new Set(explicitHint != null ? [explicitHint] : []),
          });
        } else {
          const entry = workMap.get(targetKey);
          entry.books.push(b);
          if (explicitHint != null) entry.explicitNums.add(explicitHint);
        }
      }

      const works = Array.from(workMap.values());
      for (const w of works) {
        // Pick best representative index among duplicate copies of this work
        let chosenIdx = null;
        let authoritative = false;
        let isAuto = false;
        const normalizeSyntheticOffset = (n) => {
          // Strip artificial .01-.09 collision offsets created on a prior un-deduplicated pass so deduplicated survivors snap back cleanly
          if (n != null && Number.isFinite(n) && /\.\d*0[1-9]$/.test(n.toFixed(2))) {
            return Math.floor(n);
          }
          return n;
        };
        for (const b of w.books) {
          if (b._authoritativeIndex && b.seriesIndex != null && Number.isFinite(Number(b.seriesIndex))) {
            chosenIdx = normalizeSyntheticOffset(Number(b.seriesIndex));
            authoritative = true;
            isAuto = false;
            break;
          }
        }
        if (chosenIdx == null) {
          for (const b of w.books) {
            const rawIdx = b.seriesIndex;
            let num = rawIdx !== null && rawIdx !== undefined && rawIdx !== '' ? normalizeSyntheticOffset(Number(rawIdx)) : NaN;
            // Override bogus Calibre 1.0 default when filename/title explicitly states another volume number (e.g. "Will Trent 10 - The Silent Wife")
            if (num === 1 && !b._authoritativeIndex) {
              const explicitIdx = getExplicitFileOrTitleIdx(b);
              if (explicitIdx != null && explicitIdx !== 1 && explicitIdx > 0 && explicitIdx < 500) {
                num = explicitIdx;
              }
            }
            if (Number.isFinite(num) && num >= 0) {
              chosenIdx = num;
              isAuto = Boolean(b.seriesIndexAuto);
              break;
            }
          }
        }
        w.chosenIdx = chosenIdx;
        w.authoritative = authoritative;
        w.isAuto = isAuto;
        w.rep = w.books[0];
      }

      const usedNums = new Set();
      const pendingWorks = [];
      const byClaimedNum = new Map(); // num -> work[]

      for (const w of works) {
        if (w.chosenIdx != null && Number.isFinite(w.chosenIdx) && w.chosenIdx >= 0) {
          if (!byClaimedNum.has(w.chosenIdx)) byClaimedNum.set(w.chosenIdx, []);
          byClaimedNum.get(w.chosenIdx).push(w);
        } else {
          pendingWorks.push(w);
        }
      }

      // Pass 1: Lock unique valid indices & resolve collisions between distinct works
      for (const [num, claimants] of byClaimedNum.entries()) {
        if (claimants.length === 1) {
          const w = claimants[0];
          usedNums.add(num);
          for (const b of w.books) {
            b.seriesIndex = num;
            if (!w.isAuto) b.seriesIndexAuto = false;
          }
          continue;
        }

        // Rank competing distinct works claiming `num`
        claimants.sort((wa, wb) => {
          const scoreW = (w) => {
            let s = 0;
            if (w.authoritative) s += 1000;
            if (w.books.some((b) => getExplicitFileOrTitleIdx(b) === num)) s += 120;
            if (!w.isAuto) s += 25;
            s -= extractPubYearHint(w.rep) * 0.001;
            return s;
          };
          const diff = scoreW(wb) - scoreW(wa);
          if (diff !== 0) return diff;
          return String(wa.rep.title || '').localeCompare(String(wb.rep.title || ''), undefined, { sensitivity: 'base' });
        });

        const winner = claimants[0];
        usedNums.add(num);
        for (const b of winner.books) {
          b.seriesIndex = num;
          if (!winner.isAuto) b.seriesIndexAuto = false;
        }

        for (let i = 1; i < claimants.length; i++) {
          const loser = claimants[i];
          if (loser.authoritative) {
            // Alternate-title US/UK edition of the same authoritative volume (e.g. Undone vs Genesis): keep right next to `num` without duplicate number
            let offset = 1;
            let altNum = Number((num + offset * 0.01).toFixed(2));
            while (usedNums.has(altNum)) {
              offset++;
              altNum = Number((num + offset * 0.01).toFixed(2));
            }
            usedNums.add(altNum);
            for (const b of loser.books) {
              b.seriesIndex = altNum;
            }
          } else {
            for (const b of loser.books) {
              b.seriesIndex = null;
            }
            pendingWorks.push(loser);
          }
        }
      }

      if (pendingWorks.length === 0) continue;

      // Pass 2: Recover volume hints from title, filename, description
      const stillMissing = [];
      for (const w of pendingWorks) {
        let hint = null;
        for (const b of w.books) {
          const h = getExplicitFileOrTitleIdx(b) ?? extractVolumeIndexHint(b.title || '', b.fileName || '', b.description || '', b.series || '');
          if (h != null && Number.isFinite(h) && h >= 0 && !usedNums.has(h)) {
            hint = h;
            break;
          }
        }
        if (hint !== null) {
          usedNums.add(hint);
          for (const b of w.books) {
            b.seriesIndex = hint;
            b.seriesIndexAuto = true;
          }
        } else {
          stillMissing.push(w);
        }
      }

      if (stillMissing.length === 0) continue;

      // Pass 3: Deterministic ordering for remaining unnumbered works
      stillMissing.sort((wa, wb) => {
        const a = wa.rep;
        const b = wb.rep;
        const ya = extractPubYearHint(a);
        const yb = extractPubYearHint(b);
        if (ya !== yb) return ya - yb;
        const fa = String(a.fileName || '');
        const fb = String(b.fileName || '');
        if (fa && fb) {
          const fnCmp = fa.localeCompare(fb, undefined, { numeric: true, sensitivity: 'base' });
          if (fnCmp !== 0) return fnCmp;
        }
        const ma = Number(a.mtimeMs || a.savedAt || 0);
        const mb = Number(b.mtimeMs || b.savedAt || 0);
        if (ma && mb && ma !== mb) return ma - mb;
        return String(a.title || '').localeCompare(String(b.title || ''), undefined, { numeric: true, sensitivity: 'base' });
      });

      let nextInt = 1;
      for (const w of stillMissing) {
        while (usedNums.has(nextInt)) nextInt++;
        usedNums.add(nextInt);
        for (const b of w.books) {
          b.seriesIndex = nextInt;
          b.seriesIndexAuto = true;
        }
        nextInt++;
      }
    }

    return books;
  }

  /**
   * Organizes books inside multi-branch universes or large series with novellas into nested `subSeries` ("series bé").
   * - Preserves explicit/curated `subSeries` & `subSeriesIndex` (e.g. Harry Bosch Universe -> Harry Bosch / The Lincoln Lawyer / Renée Ballard).
   * - Fills missing `subSeries` when sibling books in the same series already define sub-series branches.
   * - Automatically splits large series containing both main novels (>= 3 integer volumes) and novellas (>= 2 fractional volumes)
   *   into "Mạch truyện chính · <Series>" and "Ngoại truyện & Tuyển tập · <Series>".
   */
  function assignSubSeriesMetadata(books) {
    if (!Array.isArray(books) || books.length === 0) return books;

    const groups = new Map();
    for (const b of books) {
      if (!b || !b.series) {
        if (b) {
          b.subSeries = '';
          b.subSeriesIndex = null;
        }
        continue;
      }
      const key = String(b.series)
        .trim()
        .toLowerCase()
        .replace(/^(?:the|a|an)\s+/i, '')
        .replace(/[’']/g, "'")
        .replace(/\s+/g, ' ');
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }

    for (const group of groups.values()) {
      const displaySeries = group[0]?.series || '';
      const explicitSubSet = new Set();
      let integerWorks = new Set();
      let fractionalWorks = new Set();

      for (const b of group) {
        if (b.subSeries && String(b.subSeries).trim()) {
          explicitSubSet.add(String(b.subSeries).trim());
        }
        const wKey = normalizeBookDedupTitle(b.title, b.series) || b.id || b.title;
        const idx = b.seriesIndex;
        if (idx != null && Number.isFinite(Number(idx))) {
          if (Number.isInteger(Number(idx)) && Number(idx) >= 1) integerWorks.add(wKey);
          else fractionalWorks.add(wKey);
        }
      }

      const shouldAutoSplitMainAndNovellas =
        explicitSubSet.size === 0 && integerWorks.size >= 3 && fractionalWorks.size >= 2;

      if (explicitSubSet.size > 0 || shouldAutoSplitMainAndNovellas) {
        // Check if an existing explicit main sub-series label already exists
        let defaultMainLabel = `Mạch truyện chính · ${displaySeries}`;
        let defaultNovellaLabel = `Ngoại truyện & Tuyển tập · ${displaySeries}`;
        for (const s of explicitSubSet) {
          if (/^mạch truyện chính/i.test(s)) defaultMainLabel = s;
          if (/^ngoại truyện/i.test(s)) defaultNovellaLabel = s;
        }

        for (const b of group) {
          const idx = b.seriesIndex != null && Number.isFinite(Number(b.seriesIndex)) ? Number(b.seriesIndex) : null;
          if (!b.subSeries || !String(b.subSeries).trim()) {
            const isMainVol = idx == null || (Number.isInteger(idx) && idx >= 1);
            b.subSeries = isMainVol ? defaultMainLabel : defaultNovellaLabel;
          }
          if (b.subSeriesIndex == null && idx != null) {
            b.subSeriesIndex = idx;
          } else if (
            idx != null &&
            b.subSeriesIndex != null &&
            /\.\d*0[1-9]$/.test(Number(b.subSeriesIndex).toFixed(2)) &&
            Math.floor(Number(b.subSeriesIndex)) === idx &&
            /^mạch truyện chính|^ngoại truyện/i.test(String(b.subSeries || ''))
          ) {
            b.subSeriesIndex = idx;
          } else if (
            b._authoritativeIndex &&
            idx != null &&
            !Number.isInteger(idx) &&
            b.subSeriesIndex != null &&
            Math.floor(idx) === Number(b.subSeriesIndex) &&
            /^mạch truyện chính|^ngoại truyện/i.test(String(b.subSeries || ''))
          ) {
            // Sync fractional collision offset (e.g. 14.01) into auto main/novella subSeriesIndex
            b.subSeriesIndex = idx;
          }
        }

        // Guarantee zero subSeriesIndex collisions inside every subSeries branch
        const subBuckets = new Map();
        for (const b of group) {
          if (!b.subSeries) continue;
          const sk = String(b.subSeries).trim().toLowerCase();
          if (!subBuckets.has(sk)) subBuckets.set(sk, []);
          subBuckets.get(sk).push(b);
        }
        for (const subBooks of subBuckets.values()) {
          if (subBooks.length < 2) continue;
          const usedSub = new Set();
          const bySubNum = new Map();
          const missingSub = [];
          for (const b of subBooks) {
            const sn = b.subSeriesIndex != null && Number.isFinite(Number(b.subSeriesIndex)) ? Number(b.subSeriesIndex) : null;
            if (sn != null && sn >= 0) {
              if (!bySubNum.has(sn)) bySubNum.set(sn, []);
              bySubNum.get(sn).push(b);
            } else {
              missingSub.push(b);
            }
          }
          for (const [sn, claimants] of bySubNum.entries()) {
            if (claimants.length === 1) {
              usedSub.add(sn);
              continue;
            }
            claimants.sort((a, b) => {
              const sa = (a._authoritativeIndex ? 100 : 0) + (!a.seriesIndexAuto ? 20 : 0) - extractPubYearHint(a) * 0.001;
              const sb = (b._authoritativeIndex ? 100 : 0) + (!b.seriesIndexAuto ? 20 : 0) - extractPubYearHint(b) * 0.001;
              return sb - sa;
            });
            usedSub.add(sn);
            for (let i = 1; i < claimants.length; i++) {
              const loser = claimants[i];
              if (loser._authoritativeIndex || (loser.seriesIndex != null && !Number.isInteger(loser.seriesIndex))) {
                let offset = 1;
                let alt = Number((sn + offset * 0.01).toFixed(2));
                while (usedSub.has(alt)) {
                  offset++;
                  alt = Number((sn + offset * 0.01).toFixed(2));
                }
                usedSub.add(alt);
                loser.subSeriesIndex = alt;
              } else {
                missingSub.push(loser);
              }
            }
          }
          let nextSubInt = 1;
          for (const b of missingSub) {
            while (usedSub.has(nextSubInt)) nextSubInt++;
            usedSub.add(nextSubInt);
            b.subSeriesIndex = nextSubInt;
            nextSubInt++;
          }
        }

        // Verify at least 2 distinct subSeries exist; if only 1 subSeries ended up populated (e.g. In Death with only main novels present), collapse cleanly unless user manually named a distinct subSeries
        const finalSubs = new Set(group.map((b) => b.subSeries).filter(Boolean));
        if (finalSubs.size < 2) {
          const singleSub = Array.from(finalSubs)[0] || '';
          if (/^(?:mạch truyện chính|ngoại truyện)/i.test(singleSub)) {
            for (const b of group) {
              b.subSeries = '';
              b.subSeriesIndex = null;
            }
          }
        }
      }
    }

    return books;
  }

  // Cross-catalog intelligence: unify inverted 2-token author names ("Belle Kimberly" -> "Kimberly Belle")
  // and same-author series variants ("Detective Roger 'Sami' Kierce" -> "Sami Kierce", "The Sun Eater" -> "Sun Eater")!
  function unifyLibraryCatalog(books) {
    if (!Array.isArray(books) || books.length === 0) return books;

    // 0. Canonicalize & dedupe every book's genres (eliminates duplicate Goodreads vs client shelves)
    for (const b of books) {
      if (!b) continue;
      if (Array.isArray(b.genres) && b.genres.length) {
        const seenG = new Set();
        const canonGenres = [];
        for (const g of b.genres) {
          const cg = canonicalizeGenreName(g);
          if (!cg) continue;
          const k = cg.toLowerCase();
          if (!seenG.has(k)) {
            seenG.add(k);
            canonGenres.push(cg);
          }
        }
        b.genres = canonGenres.length ? canonGenres.slice(0, 3) : ['General Fiction'];
      }
      if (Array.isArray(b.tags) && b.tags.length) {
        b.tags = b.tags.map((t) => (t === 'Văn học · Chữa lành' ? 'Văn học' : t)).filter((t, i, arr) => t && arr.indexOf(t) === i);
      }
    }

    // 0B. Known canonical author/series unification (e.g. J. D. Robb / Eve Dallas / In Death + curated multi-author series)
    for (const b of books) {
      if (!b) continue;
      const known = resolveKnownAuthorSeries(b);
      if (known) {
        b.author = known.author;
        b.series = known.series;
        if (known.cleanTitle) {
          b.title = known.cleanTitle;
        }
        if (known.seriesIndex != null && (known.authoritativeIndex || b.seriesIndex == null || b.seriesIndexAuto)) {
          b.seriesIndex = known.seriesIndex;
          b.seriesIndexAuto = false;
          if (known.authoritativeIndex) b._authoritativeIndex = true;
        }
        if (known.subSeries) {
          b.subSeries = known.subSeries;
          b.subSeriesIndex = known.subSeriesIndex ?? known.seriesIndex ?? b.subSeriesIndex ?? null;
        }
        if (Array.isArray(known.genres) && known.genres.length) {
          const curG = Array.isArray(b.genres) ? b.genres.filter((g) => g && g !== 'General Fiction' && g !== 'Romance') : [];
          const nextG = [...known.genres];
          for (const g of curG) {
            if (!nextG.some((x) => x.toLowerCase() === g.toLowerCase()) && nextG.length < 3) {
              nextG.push(g);
            }
          }
          b.genres = nextG;
        }
      }
    }

    // 1. Author frequency & token-set unification (handles inverted 2-3 token names and accent/hyphen variants)
    const authorCounts = new Map();
    for (const b of books) {
      const a = normalizeAuthor(b.author) || b.author || 'Unknown Author';
      b.author = a;
      if (!isUnknownAuthor(a) && !a.includes(',')) {
        authorCounts.set(a, (authorCounts.get(a) || 0) + 1);
      }
    }

    const makeAuthorTokenSig = (name) => {
      const toks = String(name || '')
        .replace(/[đĐ]/g, 'd')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['’‘`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2);
      return toks.length >= 2 && toks.length <= 3 ? [...toks].sort().join('|') : '';
    };

    const tokenSignatureMap = new Map(); // sortedTokensKey -> { name, count, hasDiacritics }
    for (const [aName, count] of authorCounts.entries()) {
      const sig = makeAuthorTokenSig(aName);
      if (sig) {
        const hasDiacritics = /[^\x00-\x7F]/.test(aName);
        const prev = tokenSignatureMap.get(sig);
        if (!prev || count > prev.count || (count === prev.count && hasDiacritics && !prev.hasDiacritics)) {
          tokenSignatureMap.set(sig, { name: aName, count, hasDiacritics });
        }
      }
    }

    for (const b of books) {
      if (!b.author || b.author.includes(',')) continue;
      const sig = makeAuthorTokenSig(b.author);
      if (sig) {
        const best = tokenSignatureMap.get(sig);
        if (
          best &&
          best.name !== b.author &&
          (best.count > (authorCounts.get(b.author) || 0) || (best.hasDiacritics && !/[^\x00-\x7F]/.test(b.author)))
        ) {
          b.author = best.name;
        }
      }
    }

    // 2. Same-author series variant unification (e.g. "Rizzoli & Isle" / "Rizzoli and Isles" -> "Rizzoli & Isles", "The Sun Eater" -> "Sun Eater")
    const simplifySeriesCore = (s) =>
      String(s || '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/,/g, ' ')
        .replace(/\bvillians\b/g, 'villains')
        .replace(/\bisle\b/g, 'isles')
        .replace(/^(?:the|a|an)\s+/i, '')
        .replace(/^(?:detective|inspector|agent|chief\s+inspector|di|dci|dr\.?|doctor)\s+/i, '')
        .replace(/\s+(?:investigate|society|mysteries|mystery|thrillers?|series)\s*$/i, '')
        .replace(/['"‘’“”]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const byAuthorSeries = new Map(); // authorLower -> Map<seriesName, count>
    for (const b of books) {
      if (!b.series) continue;
      const cleaned = cleanSeriesName(b.series, b.author);
      if (!cleaned) {
        b.series = '';
        continue;
      }
      b.series = cleaned;
      const aKey = (b.author || '').toLowerCase();
      if (!byAuthorSeries.has(aKey)) byAuthorSeries.set(aKey, new Map());
      const sMap = byAuthorSeries.get(aKey);
      sMap.set(b.series, (sMap.get(b.series) || 0) + 1);
    }

    const seriesRemap = new Map(); // `${aKey}::${oldSeries}` -> canonicalSeries
    for (const [aKey, sMap] of byAuthorSeries.entries()) {
      const entries = Array.from(sMap.entries()); // [seriesName, count]
      if (entries.length < 2) continue;
      entries.sort((x, y) => y[1] - x[1] || x[0].replace(/^the\s+/i, '').length - y[0].replace(/^the\s+/i, '').length);

      for (let i = 0; i < entries.length; i++) {
        const [candA] = entries[i];
        const coreA = simplifySeriesCore(candA);
        const toksA = coreA.split(' ').filter(Boolean);
        for (let j = i + 1; j < entries.length; j++) {
          const [candB] = entries[j];
          const keyB = `${aKey}::${candB}`;
          if (seriesRemap.has(keyB)) continue;
          const coreB = simplifySeriesCore(candB);
          const toksB = coreB.split(' ').filter(Boolean);

          // Exact match after normalization
          if (coreA && coreA === coreB) {
            const preferred = /^the\s+/i.test(candA) && !/^the\s+/i.test(candB) ? candB : candA;
            seriesRemap.set(`${aKey}::${candA}`, preferred);
            seriesRemap.set(`${aKey}::${candB}`, preferred);
            continue;
          }

          // Subset token match for character/series names (at least 2 tokens, or 1 distinctive >= 6-char token for Disney Villains etc.)
          const shorter = toksA.length <= toksB.length ? { name: candA, toks: toksA, count: entries[i][1] } : { name: candB, toks: toksB, count: entries[j][1] };
          const longer = toksA.length <= toksB.length ? { name: candB, toks: toksB, count: entries[j][1] } : { name: candA, toks: toksA, count: entries[i][1] };
          if (shorter.toks.length >= 2 && shorter.toks.every((t) => longer.toks.includes(t))) {
            // Prefer higher-frequency series name (e.g. "Chief Inspector Armand Gamache" over "Armand Gamache" when more books use the canonical name)
            const target = longer.count > shorter.count ? longer.name : shorter.name;
            const source = target === longer.name ? shorter.name : longer.name;
            seriesRemap.set(`${aKey}::${source}`, target);
          } else if (
            shorter.toks.length === 1 &&
            shorter.toks[0].length >= 7 &&
            longer.toks.includes(shorter.toks[0]) &&
            entries[0][1] >= 2
          ) {
            seriesRemap.set(`${aKey}::${candB}`, entries[0][0]);
          }
        }
      }
    }

    for (const b of books) {
      if (!b.series) continue;
      const aKey = (b.author || '').toLowerCase();
      const mapped = seriesRemap.get(`${aKey}::${b.series}`);
      if (mapped) b.series = mapped;
    }

    // 2B. Cross-catalog sibling series inference for ungrouped books by the same author
    const authorPrefixMap = new Map(); // authorLower -> Map<prefixLower, { display, books: [] }>
    const authorKnownSeries = new Map(); // authorLower -> Array<seriesName>
    for (const b of books) {
      const aKey = (b.author || '').toLowerCase();
      if (!aKey || isUnknownAuthor(b.author)) continue;
      if (b.series) {
        if (!authorKnownSeries.has(aKey)) authorKnownSeries.set(aKey, []);
        const list = authorKnownSeries.get(aKey);
        if (!list.includes(b.series)) list.push(b.series);
        continue;
      }
      const rawT = decodeEntities(String(b.title || '')).trim();
      const mPref = rawT.match(/^([A-Z0-9À-Ỹ][\wÀ-ỹ\s'&.-]{3,38}?)\s*(?::|\s+-\s+)\s+\S.{2,}$/i);
      if (mPref) {
        const cleanedPref = cleanSeriesName(mPref[1], b.author);
        if (cleanedPref && cleanedPref.length >= 4) {
          if (!authorPrefixMap.has(aKey)) authorPrefixMap.set(aKey, new Map());
          const pMap = authorPrefixMap.get(aKey);
          const pKey = cleanedPref.toLowerCase();
          if (!pMap.has(pKey)) pMap.set(pKey, { display: cleanedPref, books: [] });
          pMap.get(pKey).books.push(b);
        }
      }
    }
    // 2B-i: Match ungrouped books whose title starts with or ends with (<KnownSeries>) of the same author, and strip redundant trailing (<Series>) on grouped books
    for (const b of books) {
      const rawT = decodeEntities(String(b.title || '')).trim();
      if (b.series) {
        const trailParen = rawT.match(/\s*\(([^()]{2,56})\)\s*$/);
        if (trailParen) {
          const parenCore = simplifySeriesCore(cleanSeriesName(trailParen[1], b.author) || trailParen[1]);
          if (parenCore && parenCore === simplifySeriesCore(b.series)) {
            const stripped = rawT.slice(0, trailParen.index).trim();
            if (stripped.length >= 2) b.title = stripped;
          }
        }
        continue;
      }
      const aKey = (b.author || '').toLowerCase();
      const known = authorKnownSeries.get(aKey);
      if (!known || !known.length) continue;
      for (const sName of known) {
        const esc = sName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`^(?:the\\s+)?${esc}(?:\\s*[:\\-–—]|\\s+#?\\d+\\b)`, 'i').test(rawT)) {
          b.series = sName;
          break;
        }
      }
      if (!b.series) {
        const trailParen = rawT.match(/\s*\(([^()]{2,56})\)\s*$/);
        if (trailParen) {
          const parenCore = simplifySeriesCore(cleanSeriesName(trailParen[1], b.author) || trailParen[1]);
          if (parenCore) {
            const matchedKnown = known.find((sName) => simplifySeriesCore(sName) === parenCore);
            if (matchedKnown) {
              b.series = matchedKnown;
              const stripped = rawT.slice(0, trailParen.index).trim();
              if (stripped.length >= 2) b.title = stripped;
            }
          }
        }
      }
      if (!b.series) {
        // Generalized cross-catalog inference: match known series of the same author mentioned in fileName or description!
        const cleanFn = decodeEntities(String(b.fileName || '')).replace(/\.(epub|pdf|azw3|mobi)$/i, '').replace(/_/g, ' ');
        const descText = decodeEntities(String(b.description || ''));
        for (const sName of known) {
          const core = simplifySeriesCore(sName);
          if (!core || core.length < 5) continue;
          const esc = sName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
          const wordCount = core.split(/\s+/).filter(Boolean).length;
          if (wordCount >= 2 && sName.length >= 6) {
            if (new RegExp(`\\b${esc}\\b`, 'i').test(cleanFn) || (descText && new RegExp(`\\b${esc}\\b`, 'i').test(descText))) {
              b.series = sName;
              break;
            }
          } else if (wordCount === 1 && sName.length >= 5) {
            if (
              new RegExp(`\\b${esc}\\s+#?\\d{1,3}(?:\\.\\d+)?\\b`, 'i').test(cleanFn) ||
              (descText &&
                (new RegExp(`\\b${esc}\\s+(?:series|trilogy|duology|saga|mysteries|mystery|thriller|book|novel|novella)\\b`, 'i').test(descText) ||
                  new RegExp(`(?:bộ\\s+truyện|loạt\\s+truyện|series)\\s+["“'‘]?${esc}\\b`, 'i').test(descText)))
            ) {
              b.series = sName;
              break;
            }
          }
        }
      }
    }
    // 2B-ii: Cluster 2+ ungrouped books by same author sharing the exact same "Series: Title" prefix
    for (const pMap of authorPrefixMap.values()) {
      for (const group of pMap.values()) {
        if (group.books.length >= 2) {
          for (const b of group.books) {
            if (!b.series) b.series = group.display;
          }
        }
      }
    }

    // 3. Series-level genre consensus: propagate majority specific genre to generic/weak members in multi-book series
    const seriesBuckets = new Map();
    for (const b of books) {
      if (!b.series) continue;
      const sKey = b.series.toLowerCase().replace(/^(?:the|a|an)\s+/i, '').trim();
      if (!sKey) continue;
      if (!seriesBuckets.has(sKey)) seriesBuckets.set(sKey, []);
      seriesBuckets.get(sKey).push(b);
    }

    for (const members of seriesBuckets.values()) {
      if (members.length < 2) continue;
      const freq = new Map();
      for (const m of members) {
        const gs = Array.isArray(m.genres) ? m.genres : [];
        for (const g of gs) {
          if (!g || g === 'General Fiction') continue;
          freq.set(g, (freq.get(g) || 0) + 1);
        }
      }
      if (!freq.size) continue;
      const ranked = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]);
      const [topGenre, topCount] = ranked[0];
      const consensusGenres = ranked
        .filter(([g, cnt]) => cnt >= Math.ceil(members.length * 0.5) && g !== 'General Fiction')
        .map(([g]) => g)
        .slice(0, 2);
      if (!consensusGenres.length && topCount >= 2 && topGenre !== 'Classic & Literary Fiction') {
        consensusGenres.push(topGenre);
      }
      if (!consensusGenres.length) continue;

      for (const m of members) {
        const cur = Array.isArray(m.genres) ? m.genres.filter(Boolean) : [];
        const isGenericOnly =
          cur.length === 0 ||
          cur.every((g) => g === 'General Fiction') ||
          (cur.length === 1 && cur[0] === 'Classic & Literary Fiction' && consensusGenres[0] !== 'Classic & Literary Fiction');
        if (isGenericOnly) {
          m.genres = suppressRedundantBroadGenres([...consensusGenres]).slice(0, 4);
        } else {
          // Ensure primary consensus genre appears if missing and prune redundant broad buckets
          const next = [...cur];
          for (const cg of consensusGenres) {
            if (!next.some((x) => x.toLowerCase() === cg.toLowerCase())) {
              next.push(cg);
            }
          }
          m.genres = suppressRedundantBroadGenres(next).slice(0, 4);
        }
      }
    }

    // 4. Mandatory collision-free series volume numbering & nested sub-series metadata!
    assignSeriesVolumeNumbers(books);
    assignSubSeriesMetadata(books);

    return books;
  }

  // ==================== SMART INCREMENTAL UPDATE & STRICT ANTI-DUPLICATE ENGINE ====================
  function normalizeBookDedupTitle(rawTitle, rawSeries = '') {
    let t = decodeEntities(String(rawTitle || '')).trim();
    if (!t) return '';

    // Strip leading bullets, author/bracketed series tags ("Connelly, Michael [Bosch] 09 Lost Light", "Lucas Davenport [28] Twisted Prey"), or leading volume numbers ("4: The Last Coyote")
    t = t
      .replace(/^[•·*\s]+/, '')
      .replace(/^[^[\]]{0,42}\[[^[\]]{2,32}\]\s*#?\d{1,3}(?:\.\d+)?\s*[:_\-–—•]?\s*/i, '')
      .replace(/^[A-Za-z][A-Za-z\s'.]{2,32}\[\s*#?\d{1,3}(?:\.\d+)?\s*\]\s*[:_\-–—•]?\s*/i, '')
      .replace(/^\d{1,3}(?:\.\d+)?\s*[:_\-–—•]+\s*(?=[A-ZÀ-Ỹ])/i, '');

    // Strip leading series prefix like "Alex Cross 27 - Criss Cross" or trailing "(Gabriel Allon)"
    if (rawSeries) {
      const escS = rawSeries.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      t = t.replace(new RegExp(`^(?:the\\s+)?${escS}\\s*(?:-\\s*)?#?\\d+(?:\\.\\d+)?(?:\\s*[:_\\-–—]+\\s*|\\s+)`, 'i'), '');
      t = t.replace(new RegExp(`\\s*\\(\\s*(?:the\\s+)?${escS}(?:\\s+series)?\\s*\\)\\s*$`, 'i'), '');
    }
    t = t.replace(/^[A-Za-z][A-Za-z\s'.]{2,28}\s+\d{1,2}\s*[:_\-–—]+\s*(?=[A-Z])/i, '');

    // Strip parenthetical / bracketed series or edition suffixes
    t = t
      .replace(/\s*\([^)]*(?:#\d|book\s+\d|series|novel|mystery|thriller|edition|thorndike|large\s+print|vol\.?\s*\d|z-lib|1lib)[^)]*\)/gi, '')
      .replace(/\s*\[[^\]]*\]/g, '')
      .replace(/\s*\(\d+\)\s*$/, '');

    // Strip subtitle after ":" or " _ " when it's an edition/series/marketing subtitle (including "An Eve Dallas Thriller", "Thorndike Press")
    t = t.replace(
      /\s*(?::|_|—|–|\s-\s)\s*(?:an?\s+[\w\s'’-]{0,36}(?:novel|novella|mystery|thriller|story|suspense|romance)|[\w\s'’-]*edition|thorndike(?:\s+press)?.*|large\s+print.*|tiktok\s+made\s+me\s+buy\s+it.*|book\s+\d+.*)$/i,
      ''
    );

    return t
      .toLowerCase()
      .replace(/[đĐ]/g, 'd')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '')
      .trim();
  }

  function normalizeBookDedupAuthor(rawAuthor) {
    const clean = normalizeAuthor(rawAuthor);
    if (!clean || isUnknownAuthor(clean)) return 'unknown';
    const primary = clean.split(',')[0].trim();
    const toks = normalizePersonTokens(primary);
    if (!toks.length) return primary.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'unknown';
    return [...toks].sort().join('_');
  }

  function normalizeEpubStem(fileName) {
    let s = String(fileName || '').replace(/\.(epub|pdf|azw3|mobi)$/i, '').trim();
    if (!s) return '';
    s = s
      .replace(/^_?oceanofpdf\.com_/i, '')
      .replace(/\s*\(z-library[^)]*\)/gi, '')
      .replace(/\s*--\s*[0-9a-f]{24,36}.*$/i, '')
      .replace(/\s*--\s*anna[’']?s\s*archive.*$/i, '')
      .replace(/\s*\(\d+\)\s*$/g, '')
      .replace(/(?:_|\s-\s)copy\s*$/i, '')
      .replace(/_\d{1,2}$/, '');
    return s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '')
      .trim();
  }

  function getBookDedupKeys(book = {}) {
    const keys = [];
    if (book.sha1 && typeof book.sha1 === 'string') {
      keys.push(`sha1:${book.sha1.toLowerCase()}`);
    }
    const normTitle = normalizeBookDedupTitle(book.title, book.series);
    const normAuthor = normalizeBookDedupAuthor(book.author);
    if (normTitle.length >= 2 && normAuthor !== 'unknown') {
      keys.push(`ta:${normTitle}::${normAuthor}`);
    } else if (normTitle.length >= 6) {
      keys.push(`to:${normTitle}`);
    }
    const stem = normalizeEpubStem(book.fileName || '');
    if (stem.length >= 6) {
      keys.push(`fn:${stem}`);
    }
    return keys;
  }

  function scoreBookQuality(b, preferredIds) {
    let score = 0;
    if (preferredIds && b.id && preferredIds.has(b.id)) score += 1000;
    if (b.isOffline) score += 200;
    if (b.hasCover || b.coverUrl || b.coverDisplayUrl) score += 50;
    if (b.goodreadsRating) score += 35;
    if ((b.description || '').length >= 160) score += 25;
    if (b.series && b.seriesIndex != null) score += 15;
    if (!/\(\d+\)\.(epub|pdf|azw3|mobi)$/i.test(b.fileName || '') && !/_\d\.(epub|pdf|azw3|mobi)$/i.test(b.fileName || '')) score += 12;
    return score;
  }

  function mergeDuplicateMetadataIntoWinner(winner, loser) {
    if (!winner || !loser) return winner;
    if ((!winner.description || winner.description.length < 80) && loser.description && loser.description.length > (winner.description || '').length) {
      winner.description = loser.description;
      if (loser.descSource) winner.descSource = loser.descSource;
    }
    if (!winner.goodreadsRating && loser.goodreadsRating) {
      winner.goodreadsRating = loser.goodreadsRating;
    }
    if (!winner.goodreadsUrl && loser.goodreadsUrl) {
      winner.goodreadsUrl = loser.goodreadsUrl;
    }
    if (!winner.series && loser.series) {
      winner.series = loser.series;
    }
    if (winner.seriesIndex == null && loser.seriesIndex != null) {
      winner.seriesIndex = loser.seriesIndex;
    }
    return winner;
  }

  function deduplicateBooksCatalog(books, preferredIds = new Set()) {
    if (!Array.isArray(books) || books.length <= 1) {
      return { books: Array.isArray(books) ? books : [], removedCount: 0, aliasMap: new Map() };
    }

    const prefSet = preferredIds instanceof Set ? preferredIds : new Set(preferredIds || []);
    // Sort highest quality first so the strongest edition wins naturally
    const sorted = [...books].sort((a, b) => {
      const diff = scoreBookQuality(b, prefSet) - scoreBookQuality(a, prefSet);
      if (diff !== 0) return diff;
      return (b.size || 0) - (a.size || 0);
    });

    const keyToWinner = new Map();
    const uniqueBooks = [];
    const aliasMap = new Map();
    let removedCount = 0;

    for (const book of sorted) {
      const keys = getBookDedupKeys(book);
      let matchedWinner = null;
      for (const k of keys) {
        if (keyToWinner.has(k)) {
          matchedWinner = keyToWinner.get(k);
          break;
        }
      }

      if (matchedWinner) {
        removedCount++;
        mergeDuplicateMetadataIntoWinner(matchedWinner, book);
        if (book.id && matchedWinner.id && book.id !== matchedWinner.id) {
          aliasMap.set(book.id, matchedWinner.id);
        }
        // Register all keys of loser to winner as well
        for (const k of keys) {
          if (!keyToWinner.has(k)) keyToWinner.set(k, matchedWinner);
        }
      } else {
        uniqueBooks.push(book);
        for (const k of keys) {
          keyToWinner.set(k, book);
        }
      }
    }

    return { books: uniqueBooks, removedCount, aliasMap };
  }

  function buildCatalogDedupIndex(catalogBooks = []) {
    const map = new Map();
    for (const b of catalogBooks || []) {
      for (const k of getBookDedupKeys(b)) {
        if (!map.has(k)) map.set(k, b);
      }
    }
    return map;
  }

  function isBookDuplicateOfCatalog(candidate, catalogOrIndex) {
    const idx = catalogOrIndex instanceof Map ? catalogOrIndex : buildCatalogDedupIndex(catalogOrIndex);
    const keys = getBookDedupKeys(candidate);
    for (const k of keys) {
      if (idx.has(k)) {
        return { duplicate: true, matchedBook: idx.get(k), matchedKey: k };
      }
    }
    return { duplicate: false, matchedBook: null, matchedKey: '' };
  }

  function analyzeBookMetadata(raw = {}) {
    const fileFallback = parseFilenameMeta(raw.fileName || '');

    let title = decodeEntities(String(raw.title || ''))
      .replace(/^Novels20\d{2}-/i, '')
      .trim();
    const compactTitle = title.replace(/[-\s]/g, '');
    if (
      !title ||
      /^untitled$/i.test(title) ||
      /^unknown$/i.test(title) ||
      /^B0[A-Z0-9]{8}$/i.test(title) ||
      /^(?:97[89])?\d{9}[\dX]$/i.test(compactTitle)
    ) {
      title = fileFallback.title;
    }

    let author = normalizeAuthor(raw.author);
    if (isUnknownAuthor(author)) {
      author = fileFallback.author;
    }

    // Strip leading "Author - Series NN - " or "Author - " if OPF title embedded it
    if (title && /\s-\s/.test(title) && !isUnknownAuthor(author)) {
      const tParts = title.split(/\s-\s/).map((s) => s.trim()).filter(Boolean);
      if (tParts.length >= 2 && isSeriesSameAsAuthor(normalizeAuthor(tParts[0]), author)) {
        if (tParts.length >= 3) {
          const midM = tParts[1].match(/^(.+?)\s+(?:#|\[\s*#?)?0*(\d{1,3}(?:\.\d+)?)\]?$/);
          if (midM && cleanSeriesName(midM[1], author)) {
            title = tParts.slice(2).join(' - ');
          } else {
            title = tParts.slice(1).join(' - ');
          }
        } else {
          title = tParts[1];
        }
      }
    }

    const description = decodeEntities(String(raw.description || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    let rawSeriesStr = decodeEntities(String(raw.series || '')).trim();
    let rawSubSeriesStr = decodeEntities(String(raw.subSeries || '')).trim();
    if (!rawSubSeriesStr && /\s+(?:\/|·)\s+/.test(rawSeriesStr)) {
      const [pSer, cSer] = rawSeriesStr.split(/\s+(?:\/|·)\s+/, 2);
      if (pSer && cSer) {
        rawSeriesStr = pSer.trim();
        rawSubSeriesStr = cSer.trim();
      }
    }

    let series = cleanSeriesName(rawSeriesStr, author);
    let seriesIndex = raw.seriesIndex != null && !Number.isNaN(Number(raw.seriesIndex)) ? Number(raw.seriesIndex) : null;
    let subSeries = cleanSeriesName(rawSubSeriesStr, author) || rawSubSeriesStr;
    let subSeriesIndex =
      raw.subSeriesIndex != null && !Number.isNaN(Number(raw.subSeriesIndex)) ? Number(raw.subSeriesIndex) : null;

    // If raw.series was rejected because it equaled the author name or junk, clear bogus seriesIndex unless confirmed by real series
    if (raw.series && !series) {
      seriesIndex = fileFallback.series && !isSeriesSameAsAuthor(fileFallback.series, author) ? fileFallback.seriesIndex : null;
    }

    const extracted = extractSeriesFromText(title, raw.fileName || '', description, author);
    if (!series) {
      if (extracted.series) {
        series = extracted.series;
        seriesIndex = seriesIndex ?? extracted.seriesIndex;
        title = extracted.cleanTitle;
      } else if (fileFallback.series && !isSeriesSameAsAuthor(fileFallback.series, author)) {
        series = cleanSeriesName(fileFallback.series, author);
        seriesIndex = seriesIndex ?? fileFallback.seriesIndex;
        if (extracted.cleanTitle && extracted.cleanTitle.length >= 2) title = extracted.cleanTitle;
      } else if (title && fileFallback.title) {
        // OceanofPDF embedded series suffix: OPF title = "Nemesis Games", filename fallback = "Nemesis Games Expanse 5"
        const normT = title.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        const normF = fileFallback.title.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        if (normT.length >= 3 && normF.startsWith(normT + ' ')) {
          const tailWords = fileFallback.title.trim().slice(title.trim().length).replace(/^[\s:,\-–—_]+/, '').trim();
          const tailM = tailWords.match(/^([A-Z0-9][\w\s'&.-]{2,42}?)\s+0*(\d{1,2}(?:\.\d+)?)$/);
          if (tailM) {
            const candTail = cleanSeriesName(tailM[1], author);
            const idxTail = parseFloat(tailM[2]);
            if (candTail && !Number.isNaN(idxTail) && idxTail > 0 && idxTail < 150) {
              series = candTail;
              seriesIndex = seriesIndex ?? idxTail;
            }
          }
        }
      }
    } else {
      if (extracted.cleanTitle && extracted.cleanTitle.length >= 2 && extracted.series) {
        title = extracted.cleanTitle;
      }
      if (seriesIndex == null) {
        if (extracted.seriesIndex != null) seriesIndex = extracted.seriesIndex;
        else if (fileFallback.seriesIndex != null) seriesIndex = fileFallback.seriesIndex;
      } else if (seriesIndex === 1) {
        // Override Calibre 1.0 default if filename explicitly gives another volume number
        const fnIdx = fileFallback.seriesIndex ?? extracted.seriesIndex;
        if (fnIdx != null && fnIdx !== 1 && fnIdx > 0 && fnIdx < 500) {
          seriesIndex = fnIdx;
        }
      }
    }

    if (!subSeries && (extracted.subSeries || fileFallback.subSeries)) {
      subSeries = extracted.subSeries || fileFallback.subSeries || '';
      subSeriesIndex = subSeriesIndex ?? extracted.subSeriesIndex ?? fileFallback.subSeriesIndex ?? null;
    }

    if (series && isSeriesSameAsAuthor(series, author)) {
      series = '';
    }

    // Canonical authoritative override for well-known multi-variant series (e.g. J. D. Robb / In Death + curated multi-author bibliography)
    const knownMatch = resolveKnownAuthorSeries({
      title,
      author,
      fileName: raw.fileName || '',
      series,
      description,
    });
    if (knownMatch) {
      author = knownMatch.author;
      series = knownMatch.series;
      if (knownMatch.cleanTitle) {
        title = knownMatch.cleanTitle;
      }
      if (knownMatch.seriesIndex != null && (knownMatch.authoritativeIndex || seriesIndex == null)) {
        seriesIndex = knownMatch.seriesIndex;
      }
      if (knownMatch.subSeries) {
        subSeries = knownMatch.subSeries;
        subSeriesIndex = knownMatch.subSeriesIndex ?? knownMatch.seriesIndex ?? subSeriesIndex;
      }
    }

    if (!series) {
      seriesIndex = null;
      subSeries = '';
      subSeriesIndex = null;
    }

    const rawSubjects = Array.isArray(raw.subjects) ? raw.subjects : Array.isArray(raw.genres) ? raw.genres : [];
    const subjects = Array.isArray(knownMatch?.genres) && knownMatch.genres.length
      ? [...knownMatch.genres, ...rawSubjects.filter((s) => !/^romance$/i.test(String(s || '').trim()))]
      : rawSubjects;
    const { genres, tags } = inferGenresAndTags({
      title,
      author,
      description,
      subjects,
      series,
      language: raw.language || '',
      size: Number(raw.size) || 0,
    });

    const finalDescription =
      description && viProse?.polishVietnameseBookProse && isMostlyVietnamese(description)
        ? viProse.polishVietnameseBookProse(description, { kind: 'book' }) || description
        : description;

    return {
      title,
      author: author || 'Unknown Author',
      series,
      seriesIndex,
      subSeries: subSeries || '',
      subSeriesIndex: subSeries ? (subSeriesIndex ?? seriesIndex ?? null) : null,
      genres,
      tags,
      description: finalDescription,
      language: (raw.language || (tags.includes('Tiếng Việt') ? 'vi' : 'en')).slice(0, 12).toLowerCase(),
    };
  }

  async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function titleMatchesBook(candidateTitle, targetTitle) {
    const norm = (s) =>
      decodeEntities(String(s || ''))
        .toLowerCase()
        .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff\s]/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const c = norm(candidateTitle);
    const t = norm(targetTitle);
    if (!c || !t) return false;
    return c === t || c.startsWith(`${t} `) || t.startsWith(`${c} `);
  }

  function stripViDiacritics(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
      .normalize('NFC');
  }

  function isVietnameseBookMeta(book = {}) {
    const lang = String(book.language || '').toLowerCase();
    if (lang.startsWith('vi')) return true;
    const sample = `${book.title || ''} ${book.author || ''} ${book.fileName || ''}`;
    return /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(sample);
  }

  function cleanVietnameseSearchTitle(title) {
    return decodeEntities(String(title || ''))
      .replace(/\.(epub|pdf|azw3|mobi)$/i, '')
      .replace(/\[(?:full|hoàn|prc|epub|pdf|azw3|mobi|dtv[- ]?ebook[^\]]*|ebook[^\]]*)\]/gi, ' ')
      .replace(/\((?:full|hoàn|trọn\s*bộ|bản\s*đẹp|tái\s*bản[^)]*|dtv[- ]?ebook[^)]*)\)/gi, ' ')
      .replace(/\s*[-–—:,]\s*(?:tập|quyển|phần|chương|full|trọn\s*bộ)\s*\d*\s*$/i, '')
      .replace(/\s+(?:full|trọn\s*bộ)\s*$/i, '')
      .replace(/\s*[:(\[].*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeViCompare(str) {
    return stripViDiacritics(String(str || ''))
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Extracts embedded Vietnamese ebook metadata ("Thể loại: ...", "Tác giả: ...",
   * "Văn án / Giới thiệu / Tóm tắt") commonly placed inside Chapter 0 / intro pages
   * of Vietnamese EPUB/MOBI/AZW3 releases (dtv-ebook.com.vn, tve-4u, sachvui, truyenfull).
   */
  function decodeEntitiesKeepNewlines(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
      .replace(/[\u00ad\u034f\u061c\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
  }

  function extractVietnameseIntroMetadata(rawHtmlOrText = '') {
    if (!rawHtmlOrText || typeof rawHtmlOrText !== 'string') {
      return { description: '', genres: [], rawGenres: [], author: '' };
    }
    let text = decodeEntitiesKeepNewlines(rawHtmlOrText)
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|li|h[1-6]|tr|blockquote)\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    text = decodeEntitiesKeepNewlines(text)
      .replace(/\r/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!text) return { description: '', genres: [], rawGenres: [], author: '' };

    const rawGenres = [];
    const genreMatch = text.match(/(?:^|\n)\s*(?:thể\s*loại|danh\s*mục|chủ\s*đề|tag)\s*[:：\-]\s*([^\n]{2,160})/i);
    if (genreMatch && genreMatch[1]) {
      for (const part of genreMatch[1].split(/[,;|/•·]+/)) {
        const clean = part.replace(/\s+/g, ' ').trim();
        if (clean && clean.length >= 2 && clean.length <= 44) rawGenres.push(clean);
      }
    }

    let extractedAuthor = '';
    const authorMatch = text.match(/(?:^|\n)\s*tác\s*giả\s*[:：\-]\s*([^\n]{2,70})/i);
    if (authorMatch && authorMatch[1]) {
      extractedAuthor = authorMatch[1].replace(/\s*(?:dịch|edit|convert|nguồn|thể\s*loại).*$/i, '').trim();
    }

    // Locate explicit blurb header ("Văn án", "Giới thiệu", "Tóm tắt", "Lời giới thiệu", "Nội dung")
    const blurbHeaderRe =
      /(?:^|\n)\s*(?:văn\s*án|giới\s*thiệu(?:\s*truyện|\s*sách|\s*tác\s*phẩm)?|lời\s*giới\s*thiệu|tóm\s*tắt(?:\s*nội\s*dung)?|nội\s*dung(?:\s*truyện|\s*sách)?|cốt\s*truyện)\s*[:：\-]?\s*\n?/i;
    let body = '';
    const bm = blurbHeaderRe.exec(text);
    if (bm) {
      body = text.slice(bm.index + bm[0].length);
    } else if (genreMatch) {
      // Fall back to paragraphs after metadata header lines
      body = text.slice(genreMatch.index + genreMatch[0].length);
    }

    // Filter out site watermarks & technical ebook headers/footers
    const junkLineRe =
      /^(?:tên\s*(?:truyện|sách)|tác\s*giả|thể\s*loại|nguồn|convert|editor|edit|beta|nhà\s*xuất\s*bản|nxb|số\s*chương|tình\s*trạng|trạng\s*thái|đánh\s*giá|ebook\s*được|chúc\s*(?:các\s*)?bạn\s*đọc|mọi\s*thông\s*tin|bản\s*quyền|dtv[- ]?ebook|www\.|https?:\/\/|tải\s*ebook|chia\s*sẻ\s*tại|mục\s*lục|chương\s*1\b)/i;

    const cleanParas = [];
    let totalLen = 0;
    for (const rawLine of body.split(/\n+/)) {
      const ln = rawLine
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\b(?:dtv-ebook\.com\.vn|dtv-ebook\.com|sachvui\.com|truyenfull\.\w+|tve-4u\.org)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!ln || ln.length < 18) continue;
      if (junkLineRe.test(ln)) {
        if (/^(?:chương\s*1\b|mục\s*lục)/i.test(ln) && totalLen >= 60) break;
        continue;
      }
      cleanParas.push(ln);
      totalLen += ln.length;
      if (totalLen >= 1300 || cleanParas.length >= 6) break;
    }

    const description = cleanParas.join('\n\n').slice(0, 1500).trim();
    const { genres } = rawGenres.length
      ? normalizeSubjectsToGenres(rawGenres, { strictCanonical: true })
      : { genres: [] };

    return {
      description: description.length >= 55 ? description : '',
      genres,
      rawGenres,
      author: extractedAuthor,
    };
  }

  /**
   * Fetches Vietnamese novel synopsis & genre categories from vi.wikipedia.org (CORS origin=*).
   * Strictly verifies title match and prefers book/novel articles over film/song adaptations.
   */
  async function fetchVietnameseWikipediaBook(title, author = '') {
    const cleanT = cleanVietnameseSearchTitle(title);
    if (!cleanT || cleanT.length < 2) return null;
    const wantNorm = normalizeViCompare(cleanT);
    const authorNorm = !isUnknownAuthor(author) ? normalizeViCompare(author) : '';
    const uaHeaders =
      typeof window === 'undefined'
        ? { 'User-Agent': 'PaperInkReader/1.0 (https://github.com/nguyenvietthu671-a11y/paperink-reader)' }
        : undefined;

    const wikiFetchJson = async (url) => {
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
        const res = await fetch(url, {
          ...(ctrl ? { signal: ctrl.signal } : {}),
          ...(uaHeaders ? { headers: uaHeaders } : {}),
        });
        if (timer) clearTimeout(timer);
        if (!res.ok) return null;
        return await res.json();
      } catch (_) {
        return null;
      }
    };

    const searchQueries = [cleanT];
    if (cleanT.split(/\s+/).length <= 5) {
      searchQueries.push(`${cleanT} tiểu thuyết`);
    }

    const candidates = new Map();
    for (const q of searchQueries) {
      const sData = await wikiFetchJson(
        `https://vi.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          q
        )}&srlimit=6&format=json&origin=*`
      );
      for (const hit of sData?.query?.search || []) {
        if (!hit?.title || candidates.has(hit.title)) continue;
        const candBaseNorm = normalizeViCompare(hit.title);
        if (!candBaseNorm) continue;
        let score = 0;
        if (candBaseNorm === wantNorm) score += 80;
        else if (wantNorm.length >= 6 && (candBaseNorm.startsWith(`${wantNorm} `) || wantNorm.startsWith(`${candBaseNorm} `))) {
          score += 50;
        } else {
          continue; // Strict title match prevents unrelated articles like "Thế Lữ" or "Truyện kể Genji"
        }

        if (/\((?:tiểu\s*thuyết|truyện(?:\s*dài|\s*ngắn|\s*kiếm\s*hiệp|\s*tiên\s*hiệp)?|sách|tác\s*phẩm|văn\s*học)\)/i.test(hit.title)) {
          score += 45;
        } else if (/\((?:phim|bài\s*hát|album|ca\s*khúc|trò\s*chơi|nhân\s*vật|định\s*hướng)\)/i.test(hit.title)) {
          score -= 35;
        }

        const snipNorm = normalizeViCompare(decodeEntities(String(hit.snippet || '').replace(/<[^>]+>/g, ' ')));
        if (/\b(tieu thuyet|truyen dai|truyen ngan|tac pham|nha van|cuon sach|van hoc)\b/.test(snipNorm)) {
          score += 22;
        }
        if (authorNorm && authorNorm.length >= 4) {
          const lastTok = authorNorm.split(' ').pop();
          if (snipNorm.includes(authorNorm) || (lastTok && lastTok.length >= 3 && snipNorm.includes(lastTok))) {
            score += 25;
          }
        }
        candidates.set(hit.title, { title: hit.title, score });
      }
      const bestSoFar = Array.from(candidates.values()).sort((a, b) => b.score - a.score)[0];
      if (bestSoFar && bestSoFar.score >= 100) break;
    }

    const sorted = Array.from(candidates.values()).sort((a, b) => b.score - a.score);
    const best = sorted[0];
    if (!best || best.score < 50) return null;

    const pageData = await wikiFetchJson(
      `https://vi.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
        best.title
      )}&prop=extracts|categories&explaintext=1&exchars=2200&cllimit=20&format=json&origin=*`
    );
    const pages = pageData?.query?.pages ? Object.values(pageData.query.pages) : [];
    const page = pages[0];
    if (!page || page.missing !== undefined) return null;

    const rawExtract = String(page.extract || '').trim();
    if (!rawExtract || rawExtract.length < 40) return null;

    // Guard against matching a pure movie/song article that doesn't describe the book
    const firstPara = rawExtract.split(/\n+/)[0] || '';
    const looksLikeFilmOnly =
      /\blà\s+(?:một\s+)?(?:bộ\s+)?phim\b|\blà\s+(?:một\s+)?(?:bài\s*hát|ca\s*khúc|album)\b/i.test(firstPara) &&
      !/tiểu\s*thuyết|truyện|tác\s*phẩm|nhà\s*văn|sách/i.test(firstPara);
    if (looksLikeFilmOnly) return null;

    // Extract intro + Nội dung / Cốt truyện / Tóm tắt section if present
    const sections = rawExtract.split(/\n==+\s*/);
    const introClean = (sections[0] || '').trim();
    let plotText = '';
    for (let i = 1; i < sections.length; i++) {
      const sec = sections[i];
      const hdrEnd = sec.indexOf('==');
      if (hdrEnd < 0) continue;
      const hdr = sec.slice(0, hdrEnd).trim();
      const secBody = sec.slice(hdrEnd).replace(/^=+\s*/, '').trim();
      if (/^(?:nội\s*dung|cốt\s*truyện|tóm\s*tắt|sơ\s*lược|giới\s*thiệu)/i.test(hdr) && secBody.length >= 40) {
        plotText = secBody;
        break;
      }
    }

    const description = [introClean, plotText]
      .filter(Boolean)
      .join('\n\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 1800);

    const rawCats = (page.categories || [])
      .map((c) => String(c?.title || '').replace(/^Thể\s*loại:/i, '').trim())
      .filter((c) => c && !/^(?:bài\s*viết|trang\s*thiếu|bản\s*mẫu|nguồn\s*cs1|tất\s*cả|sơ\s*khai|wikipedia|bài\s*chọn\s*lọc)/i.test(c));

    return {
      title: best.title,
      description,
      categories: rawCats.slice(0, 12),
      source: 'vi-wikipedia',
    };
  }

  // Online Auto-Enrichment (Goodreads via PC Server first, with Vietnamese Wikipedia + Google Books vi + Apple Books + Open Library)
  async function enrichBookOnline(book, options = {}) {
    const base = analyzeBookMetadata({
      title: book.title,
      author: book.author,
      fileName: book.fileName,
      description: book.description,
      series: book.series,
      seriesIndex: book.seriesIndex,
      subjects: book.genres,
      language: book.language,
      size: book.size,
    });
    const isViBook = isVietnameseBookMeta({ ...book, ...base });

    // 0. Try Goodreads (and Vietnamese fallback pipeline) via PaperInk Server API if reachable
    if (options.serverBase !== false) {
      try {
        const prefix = typeof options.serverBase === 'string' && options.serverBase ? options.serverBase.replace(/\/+$/, '') : '.';
        const grParams = new URLSearchParams({
          title: base.title || book.title || '',
          author: base.author || book.author || '',
          bookId: book.id || '',
          force: options.force ? '1' : '0',
        });
        const grRes = await fetchJsonWithTimeout(`${prefix}/api/goodreads/book?${grParams.toString()}`, 9500);
        if (grRes?.ok && grRes.result) {
          const gr = grRes.result;
          const grAuthor = (!isUnknownAuthor(base.author) ? base.author : normalizeAuthor(gr.author)) || 'Unknown Author';
          const grSeries = cleanSeriesName(gr.series || base.series || '', grAuthor);
          const grIdx = gr.seriesIndex ?? base.seriesIndex ?? null;
          const grDesc = (gr.description && gr.description.length >= 60 ? gr.description : base.description) || '';
          const { genres, tags } = inferGenresAndTags({
            title: base.title,
            author: grAuthor,
            description: grDesc,
            subjects: [...(gr.genres || []), ...(base.genres || [])],
            series: grSeries,
            language: base.language,
            size: book.size || 0,
          });
          const canonGrGenres = Array.isArray(gr.genres)
            ? gr.genres.map(canonicalizeGenreName).filter((g, i, arr) => g && g !== 'General Fiction' && arr.indexOf(g) === i)
            : [];
          // Merge Goodreads genres + description-inferred DTV/Goodreads sub-genres and prune broad umbrellas!
          const mergedGenres = suppressRedundantBroadGenres(
            isViBook ? [...genres, ...canonGrGenres] : [...canonGrGenres, ...genres]
          ).slice(0, 4);
          if (grDesc.length >= 60 || gr.goodreadsUrl) {
            return {
              title: base.title,
              author: grAuthor,
              series: grSeries,
              seriesIndex: grIdx,
              genres: mergedGenres.length ? mergedGenres : genres,
              tags,
              description: grDesc,
              goodreadsRating: gr.goodreadsRating || null,
              goodreadsUrl: gr.goodreadsUrl || null,
              descSource: gr.source || 'goodreads',
              language: base.language || (isViBook ? 'vi' : 'en'),
              enrichedOnline: true,
            };
          }
        }
      } catch (_) {}
    }

    const queryTitle = isViBook
      ? cleanVietnameseSearchTitle(base.title || book.title || '')
      : (base.title || '').replace(/\s*[:(\[].*$/, '').trim();
    if (!queryTitle || queryTitle.length < 2) return base;

    const hasRealAuthor = !isUnknownAuthor(base.author);
    const primaryAuthor = hasRealAuthor ? base.author.split(',')[0].trim() : '';
    const gbQ = isViBook
      ? hasRealAuthor
        ? `${queryTitle} ${primaryAuthor}`
        : queryTitle
      : hasRealAuthor
      ? `intitle:${queryTitle} inauthor:${primaryAuthor}`
      : `intitle:${queryTitle}`;
    const gbLangParam = isViBook ? '&langRestrict=vi' : '';
    const appleTerm = hasRealAuthor ? `${queryTitle} ${primaryAuthor}` : queryTitle;
    const appleCountryParam = isViBook ? '&country=vn' : '';

    const [viWikiHit, gbData, olData, appleEbookData, appleAudioData] = await Promise.all([
      isViBook ? fetchVietnameseWikipediaBook(queryTitle, primaryAuthor) : Promise.resolve(null),
      fetchJsonWithTimeout(
        `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQ)}${gbLangParam}&maxResults=4`,
        4500
      ),
      fetchJsonWithTimeout(
        `https://openlibrary.org/search.json?title=${encodeURIComponent(queryTitle)}${
          hasRealAuthor ? `&author=${encodeURIComponent(primaryAuthor)}` : ''
        }&limit=3&fields=title,author_name,subject,first_sentence`,
        4500
      ),
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?media=ebook&entity=ebook${appleCountryParam}&limit=5&term=${encodeURIComponent(appleTerm)}`,
        4500
      ),
      isViBook
        ? Promise.resolve(null)
        : fetchJsonWithTimeout(
            `https://itunes.apple.com/search?media=audiobook&entity=audiobook&limit=5&term=${encodeURIComponent(appleTerm)}`,
            4500
          ),
    ]);

    const extraSubjects = [...(base.genres || [])];
    let author = base.author;
    let description = base.description;
    let descSource = '';
    let series = base.series;
    let seriesIndex = base.seriesIndex;
    let language = base.language;

    // 0. Merge Vietnamese Wikipedia hit (rich authentic Vietnamese synopsis + categories!)
    if (viWikiHit) {
      if (Array.isArray(viWikiHit.categories) && viWikiHit.categories.length) {
        extraSubjects.push(...viWikiHit.categories);
      }
      if (viWikiHit.description && (!description || description.length < 60 || !isMostlyVietnamese(description))) {
        description = viWikiHit.description;
        descSource = viWikiHit.source || 'vi-wikipedia';
      }
      if (!language) language = 'vi';
    }

    // 1. Merge Google Books hit (pick best title-matched item)
    const gbItems = Array.isArray(gbData?.items) ? gbData.items : [];
    const gbVol =
      gbItems.find((it) => {
        const t = it?.volumeInfo?.title || '';
        return isViBook ? normalizeViCompare(t).includes(normalizeViCompare(queryTitle)) : titleMatchesBook(t, queryTitle);
      })?.volumeInfo || gbItems[0]?.volumeInfo;
    if (gbVol) {
      if (isUnknownAuthor(author) && Array.isArray(gbVol.authors) && gbVol.authors.length) {
        author = normalizeAuthor(gbVol.authors);
      }
      if (Array.isArray(gbVol.categories)) {
        extraSubjects.push(...gbVol.categories);
      }
      if (gbVol.description) {
        const cleanGbDesc = decodeEntities(gbVol.description)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 1500);
        const gbIsVi = isMostlyVietnamese(cleanGbDesc);
        if (
          cleanGbDesc.length >= 40 &&
          (!description || description.length < 60 || (isViBook && gbIsVi && cleanGbDesc.length > description.length * 1.15))
        ) {
          description = cleanGbDesc;
          descSource = 'google-books';
        }
      }
      if (!series && gbVol.seriesInfo?.volumeSeries?.[0]?.seriesBookType) {
        const disp = gbVol.seriesInfo.bookDisplayNumber;
        if (disp && seriesIndex == null && !Number.isNaN(parseFloat(disp))) {
          seriesIndex = parseFloat(disp);
        }
      }
      if (!series && gbVol.subtitle) {
        const fromSub = extractSeriesFromText(`${gbVol.title || ''}: ${gbVol.subtitle}`, '', gbVol.description || '', author);
        if (fromSub.series) {
          series = fromSub.series;
          seriesIndex = seriesIndex ?? fromSub.seriesIndex;
        }
      }
      if (gbVol.language && !language) language = gbVol.language;
    }

    // 2. Merge Apple Books eBook + Audiobook hits (CORS *, fast, rich series & book number titles!)
    const appleEbooks = Array.isArray(appleEbookData?.results) ? appleEbookData.results : [];
    const appleAudios = Array.isArray(appleAudioData?.results) ? appleAudioData.results : [];
    const matchedEbook = appleEbooks.find((it) => {
      const name = it.trackName || '';
      if (/\b(summary|analysis|conversation starters|study guide)\b/i.test(name)) return false;
      return isViBook
        ? normalizeViCompare(name).includes(normalizeViCompare(queryTitle))
        : titleMatchesBook(name, queryTitle);
    });
    if (matchedEbook) {
      if (isUnknownAuthor(author) && matchedEbook.artistName) {
        author = normalizeAuthor(matchedEbook.artistName);
      }
      if (Array.isArray(matchedEbook.genres)) {
        extraSubjects.push(...matchedEbook.genres);
      }
      if ((!description || description.length < 40) && matchedEbook.description) {
        description = decodeEntities(matchedEbook.description)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 1200);
        if (description.length >= 40) descSource = 'apple-books';
      }
    }

    // Inspect matching Apple eBook & Audiobook titles for explicit series + book index!
    // e.g. "36 Hours: Detective Kim Stone, Book 21 (Unabridged)" or "The Fourth Monkey (4MK)" or "The Enemy: A Jack Reacher Novel"
    if (!series || seriesIndex == null) {
      const candidateTitles = [
        ...appleAudios.map((a) => a.collectionName || ''),
        ...appleEbooks.map((e) => e.trackName || ''),
      ].filter((t) => titleMatchesBook(t, queryTitle));

      for (const rawCand of candidateTitles) {
        const cleanedCand = decodeEntities(rawCand)
          .replace(/\s*\((?:unabridged|abridged)\)\s*/gi, '')
          .replace(/\s+by\s+[A-Z][\w\s.'-]+(?::\s*(?:summary|conversation starters|book analysis).*)?$/i, '')
          .trim();
        const ext = extractSeriesFromText(cleanedCand, '', '', author);
        if (ext.series && !series) {
          series = ext.series;
        }
        if (ext.seriesIndex != null && seriesIndex == null) {
          seriesIndex = ext.seriesIndex;
        }
        // Also check trailing short paren like "The Fourth Monkey (4MK)" or "A Curious Beginning (Veronica Speedwell Mysteries)"
        if (!series) {
          const parenOnly = cleanedCand.match(/\(([^()]{2,48})\)\s*$/);
          if (parenOnly) {
            const candS = cleanSeriesName(parenOnly[1], author);
            if (candS && !titleMatchesBook(candS, queryTitle)) {
              series = candS;
            }
          }
        }
        if (series && seriesIndex != null) break;
      }
    }

    // 3. Merge Open Library hit (extract canonical genres/tags only so LoC headings don't pollute genres)
    const olDoc = olData?.docs?.[0];
    let olExtraTags = [];
    if (olDoc) {
      if (isUnknownAuthor(author) && Array.isArray(olDoc.author_name) && olDoc.author_name.length) {
        author = normalizeAuthor(olDoc.author_name);
      }
      if (Array.isArray(olDoc.subject)) {
        const fromOl = normalizeSubjectsToGenres(olDoc.subject.slice(0, 24), { strictCanonical: true });
        extraSubjects.push(...fromOl.genres);
        olExtraTags = fromOl.tags;
      }
    }

    // Re-run series detection if description got enriched!
    if ((!series || seriesIndex == null) && description) {
      const fromDesc = extractSeriesFromText('', '', description, author);
      if (!series && fromDesc.series) {
        series = fromDesc.series;
      }
      if (seriesIndex == null && fromDesc.seriesIndex != null) {
        seriesIndex = fromDesc.seriesIndex;
      }
    }

    // If online lookup found a real series and filename had an explicit book number (e.g. "Lee Child 08 The Enemy.epub"), preserve that book number!
    if (series && seriesIndex == null && book.fileName) {
      const fnParsed = parseFilenameMeta(book.fileName);
      if (fnParsed.seriesIndex != null) {
        seriesIndex = fnParsed.seriesIndex;
      }
    }

    // Final strict author-vs-series guard!
    if (series) {
      series = cleanSeriesName(series, author);
    }

    const { genres, tags } = inferGenresAndTags({
      title: base.title,
      author,
      description,
      subjects: extraSubjects,
      series,
      language,
      size: book.size || 0,
    });
    const mergedTags = [...tags];
    for (const t of olExtraTags) {
      if (mergedTags.length < 6 && !mergedTags.some((x) => x.toLowerCase() === t.toLowerCase())) {
        mergedTags.push(t);
      }
    }

    return {
      title: base.title,
      author: author || 'Unknown Author',
      series,
      seriesIndex,
      genres,
      tags: mergedTags,
      description,
      descSource: descSource || undefined,
      language: language || base.language || (isViBook ? 'vi' : 'en'),
      enrichedOnline: Boolean(viWikiHit || gbVol || olDoc || matchedEbook || appleAudios.length),
    };
  }

  function synthesizeSeriesOverview(seriesName, books = []) {
    const safeBooks = Array.isArray(books) ? [...books] : [];
    safeBooks.sort((a, b) => (a.seriesIndex ?? 9999) - (b.seriesIndex ?? 9999));

    const primaryAuthor =
      safeBooks.map((b) => b.author).find((a) => a && !isUnknownAuthor(a)) || 'Unknown Author';

    const genreFreq = new Map();
    const tagFreq = new Map();
    for (const b of safeBooks) {
      for (const g of b.genres || []) {
        if (!g || g === 'General Fiction') continue;
        genreFreq.set(g, (genreFreq.get(g) || 0) + 1);
      }
      for (const t of b.tags || []) {
        if (!t) continue;
        tagFreq.set(t, (tagFreq.get(t) || 0) + 1);
      }
    }

    const firstWithDesc = safeBooks.find((b) => b.description && b.description.trim().length >= 30);
    const combinedText = `${seriesName} ${safeBooks.map((b) => `${b.title || ''} ${b.description || ''}`).slice(0, 5).join(' ')}`;
    const inferred = inferGenresAndTags({
      title: seriesName,
      author: primaryAuthor,
      description: combinedText,
      subjects: Array.from(genreFreq.keys()),
      series: seriesName,
      language: safeBooks[0]?.language || '',
      size: 0,
    });

    let genres = Array.from(genreFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([g]) => g)
      .slice(0, 4);
    for (const ig of inferred.genres) {
      if (genres.length >= 4) break;
      if (ig !== 'General Fiction' && !genres.some((x) => x.toLowerCase() === ig.toLowerCase())) {
        genres.push(ig);
      }
    }
    if (!genres.length) genres = inferred.genres.length ? inferred.genres : ['General Fiction'];

    let tags = Array.from(tagFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t)
      .filter((t) => t !== 'Đọc nhanh' && t !== 'Trường thiên')
      .slice(0, 6);
    if (!tags.includes('Theo bộ')) tags.unshift('Theo bộ');
    for (const it of inferred.tags) {
      if (tags.length >= 6) break;
      if (!tags.some((x) => x.toLowerCase() === it.toLowerCase())) tags.push(it);
    }
    tags = tags.slice(0, 6);

    // ALWAYS generate polished literary Vietnamese series overview descriptions
    const curatedOverview = viProse?.getCuratedSeriesDescriptionVi
      ? viProse.getCuratedSeriesDescriptionVi(seriesName)
      : '';
    let description = curatedOverview;
    if (!description) {
      const genreLabelsVi = genres
        .filter((g) => g && g !== 'General Fiction')
        .slice(0, 2)
        .map((g) => getGenreLabelVi(g));
      const genreClause = genreLabelsVi.length ? ` thuộc thể loại ${genreLabelsVi.join(' · ')}` : '';
      const authorClause = !isUnknownAuthor(primaryAuthor) ? ` của tác giả ${primaryAuthor}` : '';
      const countClause = safeBooks.length > 0 ? ` (hiện có ${safeBooks.length} tập trong thư viện của bạn)` : '';
      const introLine = `${seriesName} là bộ tiểu thuyết${genreClause}${authorClause}${countClause}.`;
      description = introLine;
      if (firstWithDesc) {
        const rawSnippet = firstWithDesc.description.trim();
        const bookLabel =
          firstWithDesc.seriesIndex != null
            ? `tập #${firstWithDesc.seriesIndex} “${firstWithDesc.title}”`
            : `“${firstWithDesc.title}”`;
        if (isMostlyVietnamese(rawSnippet)) {
          const polished = viProse?.polishVietnameseBookProse
            ? viProse.polishVietnameseBookProse(rawSnippet, { kind: 'book' })
            : rawSnippet;
          const clipped = viProse?.trimIncompleteEnding
            ? viProse.trimIncompleteEnding(polished.slice(0, 620))
            : polished.slice(0, 560);
          description = `${introLine}\n\nMở đầu với ${bookLabel}: ${clipped}`;
        } else {
          description = `${introLine}\n\nBộ truyện mở đầu với ${bookLabel}. Hệ thống sẽ tự động chuyển ngữ và trau chuốt phần giới thiệu chi tiết sang tiếng Việt khi có kết nối mạng.`;
        }
      }
      if (viProse?.polishVietnameseBookProse) {
        description = viProse.polishVietnameseBookProse(description, { kind: 'series' }) || description;
      }
    }

    return {
      series: seriesName,
      name: seriesName,
      author: primaryAuthor,
      genres,
      tags,
      description,
    };
  }

  async function enrichSeriesOnline(seriesName, books = [], options = {}) {
    const base = synthesizeSeriesOverview(seriesName, books);
    const cleanName = String(seriesName || '').trim();
    if (!cleanName) return { ...base, enrichedOnline: false };

    // 0. Try Goodreads Series endpoint via PaperInk Server first
    if (options.serverBase !== false) {
      try {
        const prefix = typeof options.serverBase === 'string' && options.serverBase ? options.serverBase.replace(/\/+$/, '') : '.';
        const grParams = new URLSearchParams({
          series: cleanName,
          author: !isUnknownAuthor(base.author) ? base.author : '',
          force: options.force ? '1' : '0',
        });
        const grRes = await fetchJsonWithTimeout(`${prefix}/api/goodreads/series?${grParams.toString()}`, 10500);
        if (grRes?.ok && grRes.result?.description) {
          const gr = grRes.result;
          return {
            series: cleanName,
            name: cleanName,
            author: gr.author || base.author,
            subtitle: gr.subtitle || '',
            seriesUrl: gr.seriesUrl || '',
            genres: Array.isArray(gr.genres) && gr.genres.length ? gr.genres : base.genres,
            tags: Array.isArray(gr.tags) && gr.tags.length ? gr.tags : base.tags,
            description: gr.description,
            source: gr.source || 'goodreads',
            enrichedOnline: true,
          };
        }
      } catch (_) {}
    }

    const isVi = /[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i.test(cleanName) || base.tags.includes('Tiếng Việt');
    const authorLast = !isUnknownAuthor(base.author)
      ? base.author.split(',')[0].trim().split(/\s+/).pop().toLowerCase()
      : '';

    const wikiCandidates = isVi
      ? [
          `https://vi.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanName.replace(/\s+/g, '_'))}`,
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(`${cleanName} (book series)`.replace(/\s+/g, '_'))}`,
        ]
      : [
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(`${cleanName} (book series)`.replace(/\s+/g, '_'))}`,
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(`${cleanName} (novel series)`.replace(/\s+/g, '_'))}`,
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanName.replace(/\s+/g, '_'))}`,
        ];

    const firstBook = [...(books || [])].sort((a, b) => (a.seriesIndex ?? 9999) - (b.seriesIndex ?? 9999))[0];
    const appleQuery = firstBook
      ? `${firstBook.title} ${!isUnknownAuthor(base.author) ? base.author.split(',')[0] : cleanName}`
      : `${cleanName} ${!isUnknownAuthor(base.author) ? base.author.split(',')[0] : ''}`;

    const [viSeriesWikiHit, wikiResults, appleData] = await Promise.all([
      isVi ? fetchVietnameseWikipediaBook(cleanName, !isUnknownAuthor(base.author) ? base.author : '') : Promise.resolve(null),
      Promise.all(wikiCandidates.map((u) => fetchJsonWithTimeout(u, 4200))),
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?media=ebook&entity=ebook${isVi ? '&country=vn' : ''}&limit=4&term=${encodeURIComponent(appleQuery.trim())}`,
        4200
      ),
    ]);

    let wikiExtract = viSeriesWikiHit?.description ? viSeriesWikiHit.description.slice(0, 1200) : '';
    if (!wikiExtract) {
      for (const w of wikiResults) {
        if (!w || w.type === 'disambiguation' || !w.extract || w.extract.length < 50) continue;
        const hay = `${w.description || ''} ${w.extract}`.toLowerCase();
        const looksBookRelated =
          /\b(novel|novels|book|series|fictional|detective|character|author|writer|thriller|mystery|fantasy|trilogy|saga)\b|tiểu thuyết|truyện|nhân vật|tác giả/i.test(
            hay
          ) || (authorLast && authorLast.length >= 3 && hay.includes(authorLast));
        if (looksBookRelated) {
          wikiExtract = w.extract.trim().slice(0, 950);
          break;
        }
      }
    }

    const extraSubjects = [...base.genres, ...(viSeriesWikiHit?.categories || [])];
    let appleDesc = '';
    const appleItems = Array.isArray(appleData?.results) ? appleData.results : [];
    for (const item of appleItems) {
      if (Array.isArray(item.genres)) extraSubjects.push(...item.genres);
      if (!appleDesc && item.description) {
        appleDesc = decodeEntities(item.description)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 700);
      }
    }

    const finalDescription = wikiExtract || (appleDesc ? `${base.description.split('\n\n')[0]}\n\n${appleDesc}` : base.description);
    const { genres, tags } = inferGenresAndTags({
      title: cleanName,
      author: base.author,
      description: `${finalDescription} ${base.description}`,
      subjects: extraSubjects,
      series: cleanName,
      language: isVi ? 'vi' : 'en',
      size: 0,
    });

    const finalTags = [...tags];
    if (!finalTags.includes('Theo bộ')) finalTags.unshift('Theo bộ');

    return {
      series: cleanName,
      name: cleanName,
      author: base.author,
      genres: genres.length ? genres : base.genres,
      tags: finalTags.slice(0, 6),
      description: finalDescription,
      enrichedOnline: Boolean(wikiExtract || appleDesc),
    };
  }

  return {
    META_SCHEMA_VERSION: 202701021,
    BROAD_TO_SUBGENRES,
    suppressRedundantBroadGenres,
    stripViDiacritics,
    isVietnameseBookMeta,
    cleanVietnameseSearchTitle,
    extractVietnameseIntroMetadata,
    fetchVietnameseWikipediaBook,
    polishVietnameseBookProse: viProse?.polishVietnameseBookProse || ((t) => String(t || '')),
    getCuratedSeriesDescriptionVi: viProse?.getCuratedSeriesDescriptionVi || (() => ''),
    formatGoodreadsSubtitleVi: viProse?.formatGoodreadsSubtitleVi || (() => ''),
    preprocessEnglishBookBlurb: viProse?.preprocessEnglishBookBlurb || ((t) => String(t || '')),
    normalizeAuthor,
    isSeriesSameAsAuthor,
    cleanSeriesName,
    parseFilenameMeta,
    extractSeriesFromText,
    inferGenresAndTags,
    analyzeBookMetadata,
    enrichBookOnline,
    synthesizeSeriesOverview,
    enrichSeriesOnline,
    getGenreTaxonomyDescription,
    GENRE_TAXONOMY_DESCRIPTIONS,
    GENRE_CANONICAL_MAP,
    GENRE_LABELS_VI,
    getGenreLabelVi,
    isMostlyVietnamese,
    canonicalizeGenreName,
    IN_DEATH_VOLUMES,
    CURATED_AUTHOR_SERIES_BOOKS,
    resolveKnownAuthorSeries,
    romanToInt,
    parseNumberWord,
    extractVolumeIndexHint,
    assignSeriesVolumeNumbers,
    assignSubSeriesMetadata,
    unifyLibraryCatalog,
    normalizeBookDedupTitle,
    normalizeBookDedupAuthor,
    normalizeEpubStem,
    getBookDedupKeys,
    deduplicateBooksCatalog,
    buildCatalogDedupIndex,
    isBookDuplicateOfCatalog,
  };
});
