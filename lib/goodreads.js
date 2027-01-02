const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const metadataEnricher = require('../public/js/metadata-enricher');
const viProse = require('../public/js/vi-prose-polisher');
const translator = require('./translator');

const GOODREADS_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const GOODREADS_GENRE_MAP = [
  // Granular Mystery & Thriller Goodreads tags (matched BEFORE broad umbrella tags!)
  [/\b(domestic noir|domestic thriller|domestic suspense)\b/i, 'Domestic Noir'],
  [/\b(psychological thriller|psychological suspense)\b/i, 'Psychological Thriller'],
  [/\b(whodunit|whodunnit|locked[- ]room|murder mystery|golden age mystery|classic mystery)\b/i, 'Whodunit'],
  [/\b(amateur sleuth|amateur detective)\b/i, 'Amateur Sleuth'],
  [/\b(cozy mystery|cozy mysteries|cosy mystery|culinary mystery)\b/i, 'Cozy Mystery'],
  [/\b(police procedural|detective procedural)\b/i, 'Police Procedural'],
  [/\b(forensic|medical thriller|true crime)\b/i, 'Forensic & Crime'],
  [/\b(historical mystery|historical detective|victorian mystery|regency mystery)\b/i, 'Historical Mystery'],
  [/\b(private investigator|private eye|hardboiled|hard[- ]boiled)\b/i, 'Private Investigator'],
  [/\b(nordic noir|scandinavian noir|scandi noir|nordic crime)\b/i, 'Nordic Noir'],
  [/\b(legal thriller|courtroom thriller|courtroom)\b/i, 'Legal Thriller'],
  [/\b(espionage|spy thriller|spy fiction|\bspy\b|political thriller)\b/i, 'Espionage & Spy'],
  [/\b(action thriller|conspiracy thriller|techno-thriller)\b/i, 'Action Thriller'],
  [/\b(serial killer|dark crime)\b/i, 'Serial Killer & Dark Crime'],
  [/\b(ya mystery|ya thriller|young adult mystery|young adult thriller)\b/i, 'YA Mystery & Thriller'],
  // Granular Horror, Sci-Fi, Fantasy, Romance & Nonfiction Goodreads tags
  [/\b(gothic|gothic horror|gothic fiction|haunted house|ghost stor(?:y|ies))\b/i, 'Gothic & Haunted'],
  [/\b(supernatural horror|body horror|cosmic horror|lovecraftian|paranormal horror|slasher)\b/i, 'Supernatural & Body Horror'],
  [/\b(dystopia|dystopian|post[- ]apocalyptic|apocalyptic|near[- ]future|speculative fiction)\b/i, 'Dystopian & Near-Future'],
  [/\b(space opera|military sci-fi)\b/i, 'Space Opera & Sci-Fi'],
  [/\b(cyberpunk|time travel|futuristic)\b/i, 'Cyberpunk & Tech Sci-Fi'],
  [/\b(romantasy|romantic fantasy|fantasy romance)\b/i, 'Romantasy'],
  [/\b(epic fantasy|high fantasy|dark fantasy|grimdark)\b/i, 'Epic & High Fantasy'],
  [/\b(mythology|mythological|retellings?|fairy tale retelling)\b/i, 'Mythological Retelling'],
  [/\b(urban fantasy|cozy fantasy|paranormal fantasy|magical realism)\b/i, 'Urban & Cozy Fantasy'],
  [/\b(contemporary romance|romantic comedy|rom[- ]com|chick lit|small town romance)\b/i, 'Contemporary Romance'],
  [/\b(dark romance|erotica|erotic romance|steamy romance)\b/i, 'Dark & Steamy Romance'],
  [/\b(historical romance|regency romance)\b/i, 'Historical Romance'],
  [/\b(healing fiction|cozy fiction|comfort read|slice of life)\b/i, 'Healing & Cozy Fiction'],
  [/\b(feminism|feminist|gender studies|womens studies)\b/i, 'Feminism & Gender'],
  [/\b(health|medicine|womens health|neuroscience)\b/i, 'Health & Body Science'],
  // Vietnamese / Asian / dtv-ebook.com.vn Genre Shelves
  [/\b(xianxia|cultivation)\b|tiên hiệp|tu tiên/i, 'Xianxia & Cultivation'],
  [/\b(wuxia|martial arts)\b|kiếm hiệp|võ hiệp/i, 'Wuxia & Martial Arts'],
  [/\b(xuanhuan)\b|huyền ảo|huyền huyễn|dị năng/i, 'Xuanhuan & Superpowers'],
  [/\b(transmigration|isekai|rebirth)\b|xuyên không|trọng sinh|trùng sinh/i, 'Time-Slip & Rebirth'],
  [/\b(litrpg|gamelit|infinite flow)\b|võng du|vô hạn lưu|du hí/i, 'LitRPG & Infinite Flow'],
  [/\b(danmei|boys'? love|bl|yaoi)\b|đam mỹ/i, 'Danmei & BL'],
  [/ngôn tình cổ đại|cổ đại|cổ trang|cung đấu|điền văn/i, 'Ancient Romance & Palace'],
  [/đô thị|quan trường/i, 'Urban & Officialdom'],
  [/trộm mộ|đạo mộ|linh dị/i, 'Tomb Raiding & Occult'],
  [/khoa huyễn|mạt thế/i, 'Khoa Huyen & Apocalypse'],
  [/\b(vietnamese literature|vietnam)\b|văn học việt nam|truyện việt nam/i, 'Vietnamese Literature'],
  [/\b(humor|humour|comedy|satire)\b|hài hước|trào phúng/i, 'Humor & Satire'],
  [/\b(poetry|short stories)\b|thơ|truyện ngắn/i, 'Poetry & Short Stories'],
  [/\b(war|military fiction)\b|chiến tranh|quân sự/i, 'War & Military'],
  [/\b(spirituality|religion|buddhism|feng shui)\b|tâm linh|tôn giáo|phong thủy/i, 'Spirituality & Feng Shui'],
  [/\b(education|critical thinking)\b|giáo dục|tư duy/i, 'Education & Thinking'],
  // Broad Umbrella Fallbacks (only survive when no specific sub-genre matched)
  [/\b(thriller|suspense)\b/i, 'Thriller & Suspense'],
  [/\b(mystery|detective|crime|noir|murder)\b/i, 'Mystery & Detective'],
  [/\b(science fiction|sci-fi)\b/i, 'Sci-Fi'],
  [/\b(fantasy|magic|dragons?|fae|paranormal)\b/i, 'Fantasy'],
  [/\b(romance)\b/i, 'Romance'],
  [/\b(historical fiction|historical|tudor|world war)\b/i, 'Historical Fiction'],
  [/\b(horror|supernatural)\b/i, 'Horror'],
  [/\b(classic|classics|classic literature)\b/i, 'Classic Literature'],
  [/\b(children'?s|middle grade|fairy tale|picture book)\b/i, 'Children & Middle Grade'],
  [/\b(young adult|\bya\b|teen|coming of age)\b/i, 'Young Adult'],
  [/\b(adventure|action\s*&\s*adventure|expedition)\b/i, 'Adventure & Action'],
  [/\b(essays?|travel|travelogue)\b/i, 'Essays & Travel'],
  [/\b(biography|memoir|autobiography)\b/i, 'Biography & Memoir'],
  [/\b(history|sociology|politics|cultural studies|nonfiction)\b/i, 'History & Society'],
  [/\b(self help|personal development|productivity|habits)\b/i, 'Self-Help & Productivity'],
  [/\b(psychology|philosophy|stoicism|ethics)\b/i, 'Psychology & Philosophy'],
  [/\b(business|economics|finance|leadership|management|investing)\b/i, 'Business & Finance'],
  [/\b(science(?!\s+fiction)|physics|biology|astronomy|technology|computer science)\b/i, 'Science & Tech'],
  [/\b(manga|light novel|comics|graphic novels?)\b/i, 'Light Novel & Manga'],
  [/\b(literary fiction|contemporary fiction|contemporary)\b/i, 'Classic & Literary Fiction'],
];

function canonicalSeriesKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ');
}

function decodeEntities(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&rsquo;|&apos;/gi, '’')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function cleanHtmlDescription(rawHtml, maxLen = 2800) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  let s = decodeEntities(rawHtml);
  s = s
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|blockquote|h[1-6])\s*>/gi, '\n\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ');

  // Decode second pass in case entities were nested inside HTML
  s = decodeEntities(s);

  const lines = s
    .split(/\r?\n/)
    .map((ln) => ln.replace(/[ \t\f\v]+/g, ' ').trim())
    .filter((ln, idx, arr) => !(ln === '' && (idx === 0 || arr[idx - 1] === '')));

  s = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // Remove trailing Goodreads "...more" / "Librarian's note" artifacts
  s = s.replace(/\s*\.\.\.more\s*$/i, '').trim();
  s = s.replace(/\n*Librarian['’]s note:[\s\S]*$/i, '').trim();

  if (s.length > maxLen) {
    const sub = s.slice(0, maxLen);
    const lastStop = Math.max(
      sub.lastIndexOf('. '),
      sub.lastIndexOf('! '),
      sub.lastIndexOf('? '),
      sub.lastIndexOf('.\n')
    );
    s = lastStop > maxLen * 0.6 ? sub.slice(0, lastStop + 1).trim() : sub.replace(/\s+\S*$/, '').trim() + '…';
  }
  return s;
}

function stripDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .normalize('NFC');
}

function hasVietnameseDiacritics(str) {
  return /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(String(str || ''));
}

function normalizeCompare(str) {
  return stripDiacritics(String(str || ''))
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^the\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isJunkSeriesDescription(desc) {
  if (!desc || desc.length < 25) return true;
  const s = desc.toLowerCase();
  if (s.includes("librarian's note") || s.includes("librarians note")) return true;
  if (/currently\s*#\d+/i.test(s) || /should\s*be\s*#\d+/i.test(s)) return true;
  if (/reading\s*order/i.test(s) && !/series\s*follows/i.test(s)) return true;
  if (/publication\s*order/i.test(s) && s.length < 150) return true;
  return false;
}

function cleanSearchTitle(title) {
  let t = String(title || '').trim();
  // Remove trailing "(Series, #N)", "[Book 2]", "-- A Novel", or Vietnamese "Tập N / Full / DTV-eBook" noise
  t = t
    .replace(/\s*\([^)]*#\d+[^)]*\)\s*$/i, '')
    .replace(/\s*\((?:full|hoàn|trọn\s*bộ|tái\s*bản[^)]*|dtv[- ]?ebook[^)]*)\)\s*$/i, '')
    .replace(/\s*\[[^\]]*\]\s*$/i, '')
    .replace(/\s*[-–—:,]\s*(?:tập|quyển|phần|full|trọn\s*bộ)\s*\d*\s*$/i, '')
    .replace(/\s*:\s*a\s+novel.*$/i, '')
    .replace(/\s*-\s*a\s+novel.*$/i, '')
    .trim();
  return t || String(title || '').trim();
}

function parseSeriesFromGoodreadsTitle(fullTitle, author) {
  const m = String(fullTitle || '').match(/\(([^()]+?),\s*#(\d+(?:\.\d+)?)\)\s*$/);
  if (!m) return { series: '', seriesIndex: null };
  let rawSeries = m[1].trim();
  // Sometimes Goodreads has multiple series separated by "; " inside parens: "(Jack Reacher, #8; Chronological, #1)"
  if (rawSeries.includes(';')) {
    rawSeries = rawSeries.split(';')[0].trim();
  }
  const cleanSeries = metadataEnricher?.cleanSeriesName
    ? metadataEnricher.cleanSeriesName(rawSeries, author)
    : rawSeries;
  const idx = parseFloat(m[2]);
  return {
    series: cleanSeries || '',
    seriesIndex: !Number.isNaN(idx) ? idx : null,
  };
}

function mapGoodreadsGenres(rawGenreNames = []) {
  const mapped = [];
  const seen = new Set();
  for (const raw of rawGenreNames) {
    const g = String(raw || '').trim();
    if (!g) continue;
    for (const [rx, rawLabel] of GOODREADS_GENRE_MAP) {
      if (!rx.test(g)) continue;
      const label = metadataEnricher?.canonicalizeGenreName
        ? metadataEnricher.canonicalizeGenreName(rawLabel)
        : rawLabel;
      if (label && !seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        mapped.push(label);
      }
      break;
    }
    if (mapped.length >= 8) break;
  }
  const pruned = metadataEnricher?.suppressRedundantBroadGenres
    ? metadataEnricher.suppressRedundantBroadGenres(mapped)
    : mapped;
  return pruned.slice(0, 4);
}

class GoodreadsService {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.cacheFile = path.join(dataDir, 'goodreads-cache.json');
    this.cache = { version: 1, books: {}, series: {} };
    this.saveTimer = null;
    this.enrichStatus = {
      running: false,
      phase: 'idle',
      done: 0,
      total: 0,
      updatedBooks: 0,
      updatedSeries: 0,
      startedAt: 0,
      finishedAt: 0,
    };
  }

  async init() {
    await fsp.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fsp.readFile(this.cacheFile, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        this.cache = {
          version: 1,
          books: parsed.books || {},
          series: parsed.series || {},
        };
      }
    } catch (_) {}
  }

  scheduleSaveCache() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveCache().catch(() => {});
    }, 800);
  }

  async saveCache() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const tmp = `${this.cacheFile}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(this.cache, null, 2), 'utf8');
    await fsp.rename(tmp, this.cacheFile);
  }

  makeBookCacheKey(title, author) {
    return `${normalizeCompare(cleanSearchTitle(title))}__${normalizeCompare(author)}`;
  }

  scoreCandidate(item, targetTitle, targetAuthor) {
    if (!item || !item.bookId) return -999;
    const fullTitle = String(item.title || '');
    // Reject study guides, summaries, collections, anthologies, omnibuses, bundles unless target asks for them
    const junkRe =
      /\b(summary|study guide|workbook|analysis|cliffnotes|sparknotes|trivia|companion to|series guide|reader'?s guide|box\s*set|boxed\s*set|omnibus|bundle|collection|anthology|complete works|complete collection|selected stories|collected stories|short stories of|complete stories)\b/i;
    if (junkRe.test(fullTitle) && !junkRe.test(String(targetTitle || ''))) {
      return -500;
    }

    const candTitle = normalizeCompare(
      String(item.bookTitleBare || cleanSearchTitle(fullTitle)).replace(/\s*#\d+(?:\.\d+)?\s*$/, '')
    );
    const wantTitle = normalizeCompare(cleanSearchTitle(targetTitle));
    const wantShort = normalizeCompare(cleanSearchTitle(targetTitle).split(/[:\-–—]/)[0]);
    const candAuthor = normalizeCompare(item.author?.name || '');
    const wantAuthor = normalizeCompare(String(targetAuthor || '').split(/[,;&]/)[0]);
    const isViTitle = hasVietnameseDiacritics(targetTitle) && wantTitle.split(' ').filter(Boolean).length >= 2;

    if (!candTitle || !wantTitle) return -100;

    let score = 0;
    const exactTitleMatch = candTitle === wantTitle || (wantShort && candTitle === wantShort);
    if (candTitle === wantTitle) score += 60;
    else if (wantShort && candTitle === wantShort) score += 52;
    else if (candTitle.startsWith(wantTitle + ' ') || wantTitle.startsWith(candTitle + ' ')) score += 36;
    else if (wantShort && (candTitle.startsWith(wantShort + ' ') || wantShort.startsWith(candTitle + ' '))) score += 28;
    else {
      // Token overlap (require strict >= 0.75 overlap when titles differ)
      const wTokens = wantTitle.split(' ').filter((w) => w.length > 2);
      const cSet = new Set(candTitle.split(' '));
      const hits = wTokens.filter((w) => cSet.has(w)).length;
      if (wTokens.length > 0 && hits / wTokens.length >= 0.75) score += 20;
      else return -100;
    }

    if (wantAuthor && !/^unknown/.test(wantAuthor)) {
      const wantParts = wantAuthor.split(' ').filter(Boolean);
      const lastName = wantParts[wantParts.length - 1];
      if (candAuthor === wantAuthor) score += 45;
      else if (lastName && lastName.length >= 3 && candAuthor.includes(lastName)) score += 32;
      else if (isViTitle && exactTitleMatch) {
        // Vietnamese editions of Chinese/Japanese/Western books often have Pinyin/English author names on Goodreads
        // (e.g. "Cố Mạn" vs "Gu Man", "Thiên Tàm Thổ Đậu" vs "Tian Can Tu Dou", "Mặc Hương Đồng Khứu" vs "Mo Xiang Tong Xiu")
        score += 2;
      } else {
        score -= 45;
      }
    }

    const ratings = Number(item.ratingsCount || 0);
    if (ratings > 0) {
      score += Math.min(12, Math.log10(ratings + 1) * 2.2);
    }
    return score;
  }

  async fetchAutocomplete(query, timeoutMs = 6500) {
    const url = `https://www.goodreads.com/book/auto_complete?format=json&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: GOODREADS_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  }

  async fetchBookShowDetails(bookUrl, expectedBookId = null, timeoutMs = 8500) {
    const fullUrl = bookUrl.startsWith('http') ? bookUrl : `https://www.goodreads.com${bookUrl}`;
    const res = await fetch(fullUrl, {
      headers: GOODREADS_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const html = await res.text();

    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) return null;

    let parsed;
    try {
      parsed = JSON.parse(m[1]);
    } catch (_) {
      return null;
    }

    const apollo = parsed?.props?.pageProps?.apolloState || {};
    let bestBook = null;
    for (const [k, val] of Object.entries(apollo)) {
      if (!k.startsWith('Book:') || !val || typeof val !== 'object') continue;
      if (expectedBookId && String(val.legacyId || '') === String(expectedBookId) && val.description) {
        bestBook = val;
        break;
      }
      if (val.description && (!bestBook || String(val.description).length > String(bestBook.description).length)) {
        bestBook = val;
      }
    }

    if (!bestBook) return null;

    const description = cleanHtmlDescription(bestBook.description || '', 2800);
    const rawGenres = Array.isArray(bestBook.bookGenres)
      ? bestBook.bookGenres.map((bg) => bg?.genre?.name).filter(Boolean)
      : [];
    const genres = mapGoodreadsGenres(rawGenres);

    let seriesTitle = '';
    let seriesIndex = null;
    let seriesWebUrl = '';
    if (Array.isArray(bestBook.bookSeries) && bestBook.bookSeries.length > 0) {
      const bs = bestBook.bookSeries[0];
      if (bs?.userPosition != null && bs.userPosition !== '') {
        const idx = parseFloat(String(bs.userPosition));
        if (!Number.isNaN(idx)) seriesIndex = idx;
      }
      const ref = bs?.series?.__ref;
      const seriesObj = ref ? apollo[ref] : null;
      if (seriesObj) {
        seriesTitle = seriesObj.title || '';
        seriesWebUrl = seriesObj.webUrl || '';
      }
    }
    if (!seriesWebUrl) {
      const anySeriesKey = Object.keys(apollo).find((k) => k.startsWith('Series:') && apollo[k]?.webUrl);
      if (anySeriesKey) {
        seriesTitle = seriesTitle || apollo[anySeriesKey].title || '';
        seriesWebUrl = apollo[anySeriesKey].webUrl || '';
      }
    }

    return {
      description,
      genres,
      rawGenres: rawGenres.slice(0, 8),
      seriesTitle,
      seriesIndex,
      seriesWebUrl,
      webUrl: bestBook.webUrl || fullUrl,
    };
  }

  async fallbackBookDescription(title, author) {
    const cleanT = cleanSearchTitle(title);
    const cleanA = String(author || '').replace(/^unknown.*/i, '').split(/[,;&]/)[0].trim();
    const wantTitle = normalizeCompare(cleanT);
    const wantShort = normalizeCompare(cleanT.split(/[:\-–—]/)[0]);
    const wantAuthor = normalizeCompare(cleanA);
    const wantLast = wantAuthor.split(' ').filter(Boolean).pop() || '';
    const junkRe =
      /\b(summary|study guide|workbook|analysis|cliffnotes|sparknotes|trivia|companion to|box\s*set|boxed\s*set|omnibus|bundle|collection|anthology|complete works|selected stories|collected stories|short stories of)\b/i;

    const isAcceptableMatch = (candTitleRaw, candAuthorRaw) => {
      const ctRaw = String(candTitleRaw || '');
      if (!ctRaw) return false;
      if (junkRe.test(ctRaw) && !junkRe.test(cleanT)) return false;
      const candT = normalizeCompare(cleanSearchTitle(ctRaw));
      if (!candT || !wantTitle) return false;
      const titleOk =
        candT === wantTitle ||
        (wantShort && candT === wantShort) ||
        candT.startsWith(wantTitle + ' ') ||
        wantTitle.startsWith(candT + ' ');
      if (!titleOk) return false;
      if (wantLast && wantLast.length >= 3) {
        const candA = normalizeCompare(candAuthorRaw || '');
        if (candA && !candA.includes(wantLast)) return false;
      }
      return true;
    };

    // 0. For Vietnamese titles: try Vietnamese Wikipedia first (authentic Vietnamese synopsis + categories!)
    const isViTitle = hasVietnameseDiacritics(cleanT) || hasVietnameseDiacritics(cleanA);
    if (isViTitle && metadataEnricher?.fetchVietnameseWikipediaBook) {
      try {
        const viWiki = await metadataEnricher.fetchVietnameseWikipediaBook(cleanT, cleanA);
        if (viWiki && viWiki.description && viWiki.description.length >= 60) {
          return {
            description: viWiki.description,
            categories: viWiki.categories || [],
            source: 'vi-wikipedia',
          };
        }
      } catch (_) {}
    }

    // 1. Apple iTunes Books Search API (high quality publisher descriptions, fast JSON)
    try {
      const term = [cleanT, cleanA].filter(Boolean).join(' ');
      const countryParam = isViTitle ? '&country=vn' : '';
      const res = await fetch(
        `https://itunes.apple.com/search?media=ebook&entity=ebook${countryParam}&limit=5&term=${encodeURIComponent(term)}`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (res.ok) {
        const data = await res.json();
        for (const item of data.results || []) {
          if (!isAcceptableMatch(item.trackName || item.collectionName, item.artistName)) continue;
          const desc = cleanHtmlDescription(item.description || '', 2600);
          if (desc.length >= 80) {
            return { description: desc, source: 'apple-books' };
          }
        }
      }
    } catch (_) {}

    // 2. Google Books API (use plain Vietnamese query + langRestrict=vi for Vietnamese books)
    try {
      const q = isViTitle
        ? [cleanT, cleanA].filter(Boolean).join(' ')
        : cleanA
        ? `intitle:${cleanT} inauthor:${cleanA}`
        : `intitle:${cleanT}`;
      const langParam = isViTitle ? '&langRestrict=vi' : '';
      const res = await fetch(
        `https://www.googleapis.com/books/v1/volumes?maxResults=5${langParam}&q=${encodeURIComponent(q)}`,
        { signal: AbortSignal.timeout(5500) }
      );
      if (res.ok) {
        const data = await res.json();
        for (const item of data.items || []) {
          const info = item.volumeInfo || {};
          if (!isAcceptableMatch(info.title, (info.authors || []).join(' '))) continue;
          const desc = cleanHtmlDescription(info.description || '', 2600);
          if (desc.length >= 80) {
            return { description: desc, categories: info.categories || [], source: 'google-books' };
          }
        }
      }
    } catch (_) {}

    return null;
  }

  async lookupBook({ title, author = '', needFullDescription = true, forceRefresh = false } = {}) {
    if (!title) return null;
    const cacheKey = this.makeBookCacheKey(title, author);
    const cached = this.cache.books[cacheKey];
    if (
      cached &&
      !forceRefresh &&
      (!needFullDescription || (cached.fullFetched && cached.description && cached.description.length >= 80))
    ) {
      return cached;
    }

    const cleanT = cleanSearchTitle(title);
    const primaryAuthor = String(author || '').replace(/^unknown.*/i, '').split(/[,;&]/)[0].trim();
    const isViTitle = hasVietnameseDiacritics(cleanT) || hasVietnameseDiacritics(primaryAuthor);

    let items = [];
    try {
      const q1 = [cleanT, primaryAuthor].filter(Boolean).join(' ');
      items = await this.fetchAutocomplete(q1);
      // For Vietnamese titles whose author may be indexed in Pinyin on Goodreads (e.g. "Cố Mạn" -> "Gu Man"),
      // also fetch title-only candidates so exact Vietnamese editions are always discovered!
      if ((!items.length || isViTitle) && primaryAuthor) {
        const byTitleOnly = await this.fetchAutocomplete(cleanT);
        if (byTitleOnly.length) {
          const seenIds = new Set(items.map((x) => String(x?.bookId || '')));
          for (const it of byTitleOnly) {
            const bid = String(it?.bookId || '');
            if (bid && !seenIds.has(bid)) {
              seenIds.add(bid);
              items.push(it);
            }
          }
        }
      }
      if (!items.length && cleanT.includes(':')) {
        const shortT = cleanT.split(':')[0].trim();
        items = await this.fetchAutocomplete([shortT, primaryAuthor].filter(Boolean).join(' '));
      }
    } catch (_) {}

    let best = null;
    let bestScore = -999;
    for (const it of items) {
      const sc = this.scoreCandidate(it, cleanT, primaryAuthor);
      if (sc > bestScore) {
        bestScore = sc;
        best = it;
      }
    }

    let result = cached ? { ...cached } : null;

    if (best && bestScore >= 50) {
      const parsedSeries = parseSeriesFromGoodreadsTitle(best.title, primaryAuthor || best.author?.name);
      const snippetDesc = cleanHtmlDescription(best.description?.html || '', 1200);
      const bookUrl = best.bookUrl
        ? best.bookUrl.startsWith('http')
          ? best.bookUrl
          : `https://www.goodreads.com${best.bookUrl}`
        : `https://www.goodreads.com/book/show/${best.bookId}`;

      result = {
        found: true,
        source: 'goodreads',
        bookId: String(best.bookId),
        title: best.bookTitleBare || cleanT,
        author: best.author?.name || author,
        goodreadsRating: best.avgRating ? Number(best.avgRating) : null,
        ratingsCount: Number(best.ratingsCount || 0),
        goodreadsUrl: bookUrl,
        series: parsedSeries.series || result?.series || '',
        seriesIndex: parsedSeries.seriesIndex ?? result?.seriesIndex ?? null,
        seriesWebUrl: result?.seriesWebUrl || '',
        genres: result?.genres || [],
        description: result?.description || snippetDesc || '',
        fullFetched: Boolean(result?.fullFetched),
        updatedAt: Date.now(),
      };

      if (needFullDescription && (!result.fullFetched || forceRefresh || result.description.length < 200)) {
        try {
          const full = await this.fetchBookShowDetails(bookUrl, best.bookId);
          if (full) {
            if (full.description && full.description.length > 40) {
              result.description = full.description;
            }
            if (full.genres?.length) {
              result.genres = full.genres;
            }
            if (full.seriesTitle) {
              const cleanedS = metadataEnricher?.cleanSeriesName
                ? metadataEnricher.cleanSeriesName(full.seriesTitle, result.author)
                : full.seriesTitle;
              if (cleanedS) result.series = cleanedS;
            }
            if (full.seriesIndex != null && result.seriesIndex == null) {
              result.seriesIndex = full.seriesIndex;
            }
            if (full.seriesWebUrl) {
              result.seriesWebUrl = full.seriesWebUrl;
            }
            result.fullFetched = true;
          }
        } catch (_) {}
      }
    }

    // Fallback if Goodreads didn't yield a full description when needed
    if (needFullDescription && (!result || !result.description || result.description.length < 80)) {
      const fb = await this.fallbackBookDescription(title, author);
      if (fb && fb.description) {
        result = {
          ...(result || {
            found: true,
            title: cleanT,
            author,
            series: '',
            seriesIndex: null,
            genres: [],
          }),
          description: fb.description,
          genres:
            Array.isArray(fb.categories) && fb.categories.length
              ? [...(result?.genres || []), ...fb.categories]
              : result?.genres || [],
          source: result?.goodreadsUrl ? 'goodreads' : fb.source,
          fullFetched: true,
          updatedAt: Date.now(),
        };
      }
    }

    if (result) {
      if (result.description && metadataEnricher?.isMostlyVietnamese && !metadataEnricher.isMostlyVietnamese(result.description)) {
        try {
          const tr = await translator.translateToVi(result.description, { kind: 'book' });
          if (tr?.translated && tr.translated !== result.description) {
            result.descriptionOrig = result.description;
            result.description = tr.translated;
          }
        } catch (_) {}
      }
      if (result.description && viProse?.polishVietnameseBookProse && metadataEnricher?.isMostlyVietnamese?.(result.description)) {
        result.description = viProse.polishVietnameseBookProse(result.description, { kind: 'book' }) || result.description;
      }
      // Enrich genres with DTV eBook / Goodreads sub-genre inference over the full Vietnamese description!
      if (metadataEnricher?.inferGenresAndTags) {
        const inferred = metadataEnricher.inferGenresAndTags({
          title: cleanT,
          author: author || result.author || '',
          description: result.description || '',
          subjects: result.genres || [],
          series: result.series || '',
          language: isViTitle ? 'vi' : '',
          size: 0,
        });
        const baseGenres = Array.isArray(result.genres)
          ? result.genres.map((g) => metadataEnricher.canonicalizeGenreName(g)).filter(Boolean)
          : [];
        const combined = isViTitle
          ? [...(inferred.genres || []), ...baseGenres]
          : [...baseGenres, ...(inferred.genres || [])];
        result.genres = metadataEnricher.suppressRedundantBroadGenres
          ? metadataEnricher.suppressRedundantBroadGenres(combined).slice(0, 4)
          : combined.slice(0, 4);
      }
      this.cache.books[cacheKey] = result;
      this.scheduleSaveCache();
    }
    return result;
  }

  async fetchGoodreadsSeriesPage(seriesWebUrl, timeoutMs = 8500) {
    if (!seriesWebUrl) return null;
    const url = seriesWebUrl.startsWith('http')
      ? seriesWebUrl
      : `https://www.goodreads.com${seriesWebUrl}`;
    const res = await fetch(url, {
      headers: GOODREADS_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const html = await res.text();

    const m =
      html.match(/data-react-class="ReactComponents\.SeriesHeader"\s+data-react-props="([^"]+)"/) ||
      html.match(/SeriesHeader"\s+data-react-props="([^"]+)"/);
    if (!m) return null;

    const decodedJson = m[1]
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');

    let props;
    try {
      props = JSON.parse(decodedJson);
    } catch (_) {
      return null;
    }

    const rawDescHtml = props?.description?.html || props?.description?.truncatedHtml || '';
    const description = cleanHtmlDescription(rawDescHtml, 2600);

    // Also parse ReactComponents.SeriesList to recover authoritative Goodreads book numbering (bookIndices)
    const bookIndices = {};
    const mList =
      html.match(/data-react-class="ReactComponents\.SeriesList"\s+data-react-props="([^"]+)"/) ||
      html.match(/SeriesList"\s+data-react-props="([^"]+)"/);
    if (mList) {
      try {
        const decodedListJson = mList[1]
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&apos;/g, "'")
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&');
        const listProps = JSON.parse(decodedListJson);
        const seriesItems = Array.isArray(listProps?.series) ? listProps.series : [];
        const headers = Array.isArray(listProps?.seriesHeaders) ? listProps.seriesHeaders : [];
        for (let i = 0; i < seriesItems.length; i++) {
          const hdr = String(headers[i] || '').trim();
          const hm = hdr.match(/^(?:Book|Vol\.?|Volume|Part|#)\s*(\d+(?:\.\d+)?)$/i);
          if (!hm) continue;
          const idx = parseFloat(hm[1]);
          if (Number.isNaN(idx)) continue;
          const bObj = seriesItems[i]?.book || {};
          const bare = bObj.bookTitleBare || cleanSearchTitle(bObj.title || '');
          const normT = normalizeCompare(bare);
          if (normT && bookIndices[normT] == null) {
            bookIndices[normT] = idx;
          }
        }
      } catch (_) {}
    }

    return {
      title: props?.title || '',
      subtitle: props?.subtitle ? decodeEntities(String(props.subtitle)).trim() : '',
      description,
      seriesUrl: url,
      bookIndices,
    };
  }

  async fetchWikipediaSeriesFallback(seriesName, author) {
    const cleanS = String(seriesName || '').trim();
    const authorLast = String(author || '')
      .replace(/^unknown.*/i, '')
      .trim()
      .split(/\s+/)
      .pop()
      ?.toLowerCase();
    const candidates =
      cleanS.length >= 4
        ? [`${cleanS} (novel series)`, `${cleanS} (book series)`, cleanS]
        : [`${cleanS} (novel series)`, `${cleanS} (book series)`];

    for (const cand of candidates) {
      try {
        const slug = encodeURIComponent(cand.replace(/\s+/g, '_'));
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        });
        if (!res.ok) continue;
        const data = await res.json();
        if (!data || data.type === 'disambiguation' || !data.extract) continue;
        const extract = String(data.extract).trim();
        const lower = `${data.description || ''} ${extract}`.toLowerCase();
        const looksLiterary = /\b(novel|book|series|author|writer|detective|thriller|fiction|trilogy|character)\b/.test(lower);
        const matchesAuthor = !authorLast || authorLast.length < 3 || lower.includes(authorLast);
        if (extract.length >= 90 && looksLiterary && matchesAuthor) {
          return extract;
        }
      } catch (_) {}
    }
    return '';
  }

  async lookupSeries({ seriesName, author = '', books = [], seriesWebUrl = '', forceRefresh = false } = {}) {
    const key = canonicalSeriesKey(seriesName);
    if (!key) return null;

    const cached = this.cache.series[key];
    const curatedSeriesDesc = viProse?.getCuratedSeriesDescriptionVi ? viProse.getCuratedSeriesDescriptionVi(seriesName) : '';
    if (cached && !forceRefresh && cached.description && cached.description.length >= 90) {
      if (curatedSeriesDesc && cached.description !== curatedSeriesDesc) {
        cached.description = curatedSeriesDesc;
        cached.source = cached.seriesUrl ? 'goodreads+curated-vi' : 'curated-vi';
        this.scheduleSaveCache();
      } else if (metadataEnricher?.isMostlyVietnamese && !metadataEnricher.isMostlyVietnamese(cached.description)) {
        try {
          const tr = await translator.translateToVi(cached.description, { kind: 'series' });
          if (tr?.translated && tr.translated !== cached.description) {
            cached.descriptionOrig = cached.description;
            cached.description = tr.translated;
            this.scheduleSaveCache();
          }
        } catch (_) {}
      } else if (viProse?.polishVietnameseBookProse) {
        const polished = viProse.polishVietnameseBookProse(cached.description, { kind: 'series' });
        if (polished && polished !== cached.description) {
          cached.description = polished;
          this.scheduleSaveCache();
        }
      }
      return cached;
    }

    const sortedBooks = [...(books || [])].sort((a, b) => (a.seriesIndex ?? 9999) - (b.seriesIndex ?? 9999));
    const primaryAuthor = author || sortedBooks[0]?.author || '';
    const firstBook = sortedBooks[0] || null;

    // 1. Discover Goodreads Series URL if not provided
    let resolvedSeriesUrl = seriesWebUrl || cached?.seriesUrl || '';
    let firstBookGr = null;

    if (!resolvedSeriesUrl && firstBook) {
      firstBookGr = await this.lookupBook({
        title: firstBook.title,
        author: firstBook.author || primaryAuthor,
        needFullDescription: true,
        forceRefresh,
      });
      if (firstBookGr?.seriesWebUrl) {
        resolvedSeriesUrl = firstBookGr.seriesWebUrl;
      }
    }

    if (!resolvedSeriesUrl) {
      // Try querying Goodreads by seriesName + author
      const probe = await this.lookupBook({
        title: seriesName,
        author: primaryAuthor,
        needFullDescription: true,
      });
      if (probe?.seriesWebUrl) {
        resolvedSeriesUrl = probe.seriesWebUrl;
      }
      if (!firstBookGr && probe) firstBookGr = probe;
    }

    // 2. Fetch Goodreads Series Page
    let grSeries = null;
    if (resolvedSeriesUrl) {
      try {
        grSeries = await this.fetchGoodreadsSeriesPage(resolvedSeriesUrl);
      } catch (_) {}
    }

    // Aggregate genres from books + Goodreads
    const genreCounts = new Map();
    for (const b of sortedBooks) {
      for (const g of b.genres || []) {
        if (g && g !== 'General Fiction') {
          genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
        }
      }
    }
    if (firstBookGr?.genres?.length) {
      for (const g of firstBookGr.genres) {
        if (g && g !== 'General Fiction') {
          genreCounts.set(g, (genreCounts.get(g) || 0) + 2);
        }
      }
    }
    const knownSeries = metadataEnricher?.resolveKnownAuthorSeries?.({
      series: seriesName,
      author: primaryAuthor,
      title: firstBook?.title || '',
    });
    if (knownSeries?.genres?.length) {
      for (const g of knownSeries.genres) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 4);
      }
    }
    let genres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([g]) => g);
    if (!genres.length && metadataEnricher?.inferGenresAndTags) {
      const inf = metadataEnricher.inferGenresAndTags({
        title: seriesName,
        author: primaryAuthor,
        series: seriesName,
        description: grSeries?.description || '',
      });
      if (inf?.genres?.length) genres = inf.genres;
    }
    if (!genres.length) genres.push('General Fiction');

    let description = curatedSeriesDesc || grSeries?.description || '';
    if (!curatedSeriesDesc && isJunkSeriesDescription(description)) {
      description = '';
    }
    let source = curatedSeriesDesc ? (resolvedSeriesUrl ? 'goodreads+curated-vi' : 'curated-vi') : description ? 'goodreads-series' : '';

    // 3. Fallback if Goodreads SeriesHeader had empty description (some Goodreads series list works without header text)
    if (!description || description.length < 80) {
      const wiki = await this.fetchWikipediaSeriesFallback(seriesName, primaryAuthor);
      if (wiki) {
        description = wiki;
        source = resolvedSeriesUrl ? 'goodreads+wikipedia' : 'wikipedia';
      }
    }

    // 4. Rich Goodreads Book #1 + Series Header synthesis if neither Goodreads SeriesHeader nor Wikipedia had prose
    if (!description || description.length < 80) {
      if (!firstBookGr && firstBook) {
        firstBookGr = await this.lookupBook({
          title: firstBook.title,
          author: firstBook.author || primaryAuthor,
          needFullDescription: true,
        });
      }
      const book1Desc = (firstBookGr?.description || firstBook?.description || '').trim();
      const viSubtitle = viProse?.formatGoodreadsSubtitleVi ? viProse.formatGoodreadsSubtitleVi(grSeries?.subtitle) : '';
      const subtitleBit = viSubtitle ? ` (${viSubtitle})` : '';
      const genreBit = genres
        .filter((g) => g !== 'General Fiction')
        .slice(0, 2)
        .map((g) => (metadataEnricher?.getGenreLabelVi ? metadataEnricher.getGenreLabelVi(g) : g))
        .join(' · ');
      const headerSentence = `${seriesName} là bộ tiểu thuyết${genreBit ? ` thuộc thể loại ${genreBit}` : ''}${
        primaryAuthor && !/^unknown/i.test(primaryAuthor) ? ` của tác giả ${primaryAuthor}` : ''
      }${subtitleBit}, hiện có ${sortedBooks.length || 1} tập trong thư viện của bạn.`;

      if (book1Desc) {
        let finalBook1Desc = book1Desc;
        if (metadataEnricher?.isMostlyVietnamese && !metadataEnricher.isMostlyVietnamese(book1Desc)) {
          try {
            const tr = await translator.translateToVi(book1Desc, { kind: 'book' });
            if (tr?.translated && tr.translated !== book1Desc) {
              finalBook1Desc = tr.translated;
            }
          } catch (_) {}
        }
        if (viProse?.polishVietnameseBookProse) {
          finalBook1Desc = viProse.polishVietnameseBookProse(finalBook1Desc, { kind: 'book' }) || finalBook1Desc;
        }
        const introLabel = firstBook
          ? `Mở đầu từ tập ${firstBook.seriesIndex != null ? `#${firstBook.seriesIndex} ` : ''}“${firstBook.title}”: `
          : '';
        description = `${headerSentence}\n\n${introLabel}${finalBook1Desc}`;
        source = firstBookGr?.goodreadsUrl ? 'goodreads-book1' : 'synthesized';
      } else {
        description = headerSentence;
        source = 'synthesized';
      }
    }

    // Ensure final series description is translated & polished in natural Vietnamese
    if (description && metadataEnricher?.isMostlyVietnamese && !metadataEnricher.isMostlyVietnamese(description)) {
      try {
        const tr = await translator.translateToVi(description, { kind: 'series' });
        if (tr?.translated && tr.translated !== description) {
          description = tr.translated;
        }
      } catch (_) {}
    }
    if (description && !curatedSeriesDesc && viProse?.polishVietnameseBookProse) {
      description = viProse.polishVietnameseBookProse(description, { kind: 'series' }) || description;
    }

    // Collect clean tags
    const tagSet = new Set(['Theo bộ']);
    for (const b of sortedBooks.slice(0, 6)) {
      for (const t of b.tags || []) {
        if (t && tagSet.size < 6) tagSet.add(t);
      }
    }

    const finalSeries = {
      found: true,
      name: seriesName,
      key,
      author: primaryAuthor,
      subtitle: grSeries?.subtitle || '',
      seriesUrl: grSeries?.seriesUrl || resolvedSeriesUrl || '',
      bookIndices: grSeries?.bookIndices || cached?.bookIndices || {},
      genres,
      tags: Array.from(tagSet),
      description: cleanHtmlDescription(description, 2600),
      source,
      enrichedOnline: true,
      updatedAt: Date.now(),
    };

    this.cache.series[key] = finalSeries;
    this.scheduleSaveCache();
    return finalSeries;
  }

  getStatus() {
    return { ...this.enrichStatus };
  }

  async enrichLibraryAll(library, stateStore, { forceAllBooks = false, onProgress = null } = {}) {
    if (this.enrichStatus.running) {
      return this.enrichStatus;
    }

    this.enrichStatus = {
      running: true,
      phase: 'books',
      done: 0,
      total: library.books.length,
      updatedBooks: 0,
      updatedSeries: 0,
      startedAt: Date.now(),
      finishedAt: 0,
    };

    try {
      const books = library.books;
      let cursor = 0;
      const concurrency = 5;
      const discoveredSeriesUrls = new Map();

      const bookWorker = async () => {
        while (cursor < books.length) {
          const idx = cursor++;
          const b = books[idx];
          if (!b) continue;

          const existingDesc = String(b.description || '').trim();
          const needsFullDesc = forceAllBooks || existingDesc.length < 180;
          const needsAnyGoodreads = needsFullDesc || !b.goodreadsUrl || !b.series;

          if (needsAnyGoodreads) {
            try {
              const gr = await this.lookupBook({
                title: b.title,
                author: b.author,
                needFullDescription: needsFullDesc,
                forceRefresh: false,
              });

              if (gr) {
                const patch = {
                  goodreadsRating: gr.goodreadsRating || b.goodreadsRating || null,
                  goodreadsUrl: gr.goodreadsUrl || b.goodreadsUrl || null,
                };
                if (gr.description && (needsFullDesc || existingDesc.length < 180)) {
                  patch.description = gr.description;
                  patch.descSource = gr.source || 'goodreads';
                }
                if (gr.series && !b.series) {
                  patch.series = gr.series;
                  if (gr.seriesIndex != null) patch.seriesIndex = gr.seriesIndex;
                } else if (b.series && b.seriesIndex == null && gr.seriesIndex != null) {
                  if (canonicalSeriesKey(gr.series) === canonicalSeriesKey(b.series)) {
                    patch.seriesIndex = gr.seriesIndex;
                  }
                }
                if (Array.isArray(gr.genres) && gr.genres.length) {
                  patch.genres = gr.genres;
                }

                if (library.updateBookMetadata(b.id, patch)) {
                  this.enrichStatus.updatedBooks++;
                }

                // Also store in stateStore.bookMetaOverrides if description or series was missing so Cloud Sync / Mobile gets it immediately
                if ((needsFullDesc && patch.description) || patch.series) {
                  const curOv = stateStore.state.bookMetaOverrides?.[b.id];
                  if (!curOv?.manual) {
                    if (!stateStore.state.bookMetaOverrides) stateStore.state.bookMetaOverrides = {};
                    stateStore.state.bookMetaOverrides[b.id] = {
                      ...(curOv || {}),
                      author: b.author,
                      series: b.series || '',
                      seriesIndex: b.seriesIndex ?? null,
                      genres: b.genres,
                      tags: b.tags || [],
                      description: b.description || '',
                      goodreadsRating: b.goodreadsRating || null,
                      goodreadsUrl: b.goodreadsUrl || null,
                      updatedAt: Date.now(),
                    };
                  }
                }

                const sName = b.series || gr.series;
                if (sName && gr.seriesWebUrl) {
                  discoveredSeriesUrls.set(canonicalSeriesKey(sName), gr.seriesWebUrl);
                }
              }
            } catch (_) {}
          }

          this.enrichStatus.done++;
          if (onProgress) onProgress(this.getStatus());
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, books.length)) }, bookWorker));
      await library.saveIndex();

      // Phase 2: All Series in library
      const seriesGroups = new Map();
      const seriesDisplayNames = new Map();
      for (const b of library.books) {
        if (!b.series) continue;
        if (metadataEnricher?.isSeriesSameAsAuthor?.(b.series, b.author)) continue;
        const sKey = canonicalSeriesKey(b.series);
        if (!sKey) continue;
        if (!seriesGroups.has(sKey)) {
          seriesGroups.set(sKey, []);
          seriesDisplayNames.set(sKey, b.series);
        } else if (/^the\s+/i.test(seriesDisplayNames.get(sKey)) && !/^the\s+/i.test(b.series)) {
          seriesDisplayNames.set(sKey, b.series);
        }
        seriesGroups.get(sKey).push(b);
      }

      const seriesEntries = Array.from(seriesGroups.entries());
      this.enrichStatus.phase = 'series';
      this.enrichStatus.done = 0;
      this.enrichStatus.total = seriesEntries.length;

      let sCursor = 0;
      const seriesConcurrency = 4;
      const seriesWorker = async () => {
        while (sCursor < seriesEntries.length) {
          const idx = sCursor++;
          const [sKey, sBooks] = seriesEntries[idx];
          const sName = seriesDisplayNames.get(sKey) || sBooks[0]?.series || sKey;
          const existingMeta = stateStore.state.seriesMeta?.[sKey];
          if (existingMeta?.manual) {
            this.enrichStatus.done++;
            continue;
          }

          try {
            const sr = await this.lookupSeries({
              seriesName: sName,
              author: sBooks[0]?.author || '',
              books: sBooks,
              seriesWebUrl: discoveredSeriesUrls.get(sKey) || existingMeta?.seriesUrl || '',
              forceRefresh: false,
            });
              if (sr && sr.description) {
              if (!stateStore.state.seriesMeta) stateStore.state.seriesMeta = {};
              stateStore.state.seriesMeta[sKey] = {
                name: sName,
                subtitle: sr.subtitle || '',
                seriesUrl: sr.seriesUrl || '',
                genres: sr.genres,
                tags: sr.tags,
                description: sr.description,
                source: sr.source || 'goodreads',
                enrichedOnline: true,
                manual: false,
                updatedAt: Date.now(),
              };
              // Backfill missing or auto-numbered volumes using Goodreads SeriesList bookIndices
              if (sr.bookIndices && Object.keys(sr.bookIndices).length > 0) {
                for (const sb of sBooks) {
                  const known = metadataEnricher?.resolveKnownAuthorSeries?.(sb);
                  if (known?.authoritativeIndex) continue;
                  const normT = normalizeCompare(cleanSearchTitle(sb.title || ''));
                  const grIdx = normT ? sr.bookIndices[normT] : null;
                  if (grIdx != null && (sb.seriesIndex == null || sb.seriesIndexAuto)) {
                    sb.seriesIndex = grIdx;
                    sb.seriesIndexAuto = false;
                  }
                }
              }
              this.enrichStatus.updatedSeries++;
            }
          } catch (_) {}

          this.enrichStatus.done++;
          if (onProgress) onProgress(this.getStatus());
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(seriesConcurrency, Math.max(1, seriesEntries.length)) }, seriesWorker)
      );

      stateStore.state.updatedAt = Date.now();
      await Promise.all([library.saveIndex(), stateStore.flush(), this.saveCache()]);

      this.enrichStatus.running = false;
      this.enrichStatus.phase = 'done';
      this.enrichStatus.finishedAt = Date.now();
      return this.getStatus();
    } catch (err) {
      console.error('[Goodreads] Batch enrich error:', err);
      this.enrichStatus.running = false;
      this.enrichStatus.phase = 'error';
      this.enrichStatus.finishedAt = Date.now();
      return this.getStatus();
    }
  }
}

module.exports = {
  GoodreadsService,
  canonicalSeriesKey,
  cleanHtmlDescription,
  GOODREADS_GENRE_MAP,
  mapGoodreadsGenres,
};
