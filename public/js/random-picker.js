(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PaperInkRandomPicker = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  function canonicalSeriesKey(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/^the\s+/, '')
      .replace(/[’']/g, "'")
      .replace(/\s+/g, ' ');
  }

  function normalizeGenreList(rawGenres, canonicalizeGenreName) {
    const seen = new Set();
    const out = [];
    const list = Array.isArray(rawGenres) ? rawGenres : [];
    for (const raw of list) {
      const cleaned = typeof canonicalizeGenreName === 'function' ? canonicalizeGenreName(raw) : String(raw || '').trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(cleaned);
      }
    }
    const specific = out.filter((g) => g.toLowerCase() !== 'general fiction');
    if (specific.length) return specific;
    return out.length ? out : ['General Fiction'];
  }

  function defaultIsStandaloneBook(book, isSeriesSameAsAuthor) {
    if (!book) return false;
    const rawSeries = String(book.series || '').trim();
    if (!rawSeries) return true;
    if (typeof isSeriesSameAsAuthor === 'function' && isSeriesSameAsAuthor(rawSeries, book.author)) {
      return true;
    }
    return false;
  }

  function compareSeriesBooks(a, b) {
    const ia = a && a.seriesIndex != null ? Number(a.seriesIndex) : 9999;
    const ib = b && b.seriesIndex != null ? Number(b.seriesIndex) : 9999;
    if (ia !== ib) return ia - ib;
    return String(a?.title || '').localeCompare(String(b?.title || ''), undefined, { sensitivity: 'base' });
  }

  function getRecommendedVolume(seriesBooks) {
    const list = Array.isArray(seriesBooks) ? seriesBooks : [];
    if (!list.length) return null;
    const inProgress = list.find((b) => {
      const p = Number(b?.progress?.bookPercent || 0);
      return p > 0 && p < 95;
    });
    if (inProgress) return inProgress;
    const firstUnread = list.find((b) => Number(b?.progress?.bookPercent || 0) < 95);
    return firstUnread || list[0];
  }

  /**
   * Build uniform random candidates from the merged library book list:
   * - Every series is collapsed into ONE `type: 'series'` candidate representing the entire series (cả bộ),
   *   so individual volumes are never picked in isolation and long series don't skew probabilities.
   * - Every standalone book becomes ONE `type: 'standalone'` candidate representing that standalone work.
   */
  function buildRandomCandidates(books, options = {}) {
    const safeBooks = Array.isArray(books) ? books.filter((b) => b && b.id) : [];
    const canonicalize = options.canonicalizeGenreName || null;
    const isStandaloneFn =
      typeof options.isStandaloneBook === 'function'
        ? options.isStandaloneBook
        : (b) => defaultIsStandaloneBook(b, options.isSeriesSameAsAuthor);
    const getSeriesProfileFn = typeof options.getSeriesProfile === 'function' ? options.getSeriesProfile : null;

    const seriesGroups = new Map();
    const seriesDisplayNames = new Map();
    const standaloneCandidates = [];

    for (const book of safeBooks) {
      if (isStandaloneFn(book)) {
        standaloneCandidates.push({
          id: `book:${book.id}`,
          type: 'standalone',
          bookId: book.id,
          book,
          title: book.title || 'Không rõ tiêu đề',
          author: book.author || 'Unknown Author',
          genres: normalizeGenreList(book.genres, canonicalize),
        });
        continue;
      }

      const key = canonicalSeriesKey(book.series);
      if (!key) {
        standaloneCandidates.push({
          id: `book:${book.id}`,
          type: 'standalone',
          bookId: book.id,
          book,
          title: book.title || 'Không rõ tiêu đề',
          author: book.author || 'Unknown Author',
          genres: normalizeGenreList(book.genres, canonicalize),
        });
        continue;
      }

      if (!seriesGroups.has(key)) {
        seriesGroups.set(key, []);
        seriesDisplayNames.set(key, String(book.series).trim());
      } else {
        const prevName = seriesDisplayNames.get(key) || String(book.series).trim();
        if (/^the\s+/i.test(prevName) && !/^the\s+/i.test(String(book.series).trim())) {
          seriesDisplayNames.set(key, String(book.series).trim());
        }
      }
      seriesGroups.get(key).push(book);
    }

    const seriesCandidates = [];
    for (const [key, rawBooks] of seriesGroups.entries()) {
      const sortedBooks = rawBooks.slice().sort(compareSeriesBooks);
      const displayName = seriesDisplayNames.get(key) || key;
      const profile = getSeriesProfileFn ? getSeriesProfileFn(displayName, sortedBooks) : null;

      const combinedGenres = [];
      if (Array.isArray(profile?.genres)) {
        combinedGenres.push(...profile.genres);
      }
      for (const b of sortedBooks) {
        if (Array.isArray(b.genres)) combinedGenres.push(...b.genres);
      }

      const readCount = sortedBooks.filter((b) => Number(b?.progress?.bookPercent || 0) >= 95).length;
      const recommendedBook = getRecommendedVolume(sortedBooks);

      seriesCandidates.push({
        id: `series:${key}`,
        type: 'series',
        seriesKey: key,
        seriesName: displayName,
        title: displayName,
        author: profile?.author || sortedBooks[0]?.author || 'Unknown Author',
        books: sortedBooks,
        volumeCount: sortedBooks.length,
        readCount,
        recommendedBookId: recommendedBook ? recommendedBook.id : null,
        genres: normalizeGenreList(combinedGenres, canonicalize),
        profile,
      });
    }

    seriesCandidates.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    standaloneCandidates.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));

    return {
      series: seriesCandidates,
      standalone: standaloneCandidates,
      all: [...seriesCandidates, ...standaloneCandidates],
    };
  }

  function normalizeWorkType(workType) {
    const v = String(workType || 'all').toLowerCase();
    if (v === 'series' || v === 'standalone') return v;
    return 'all';
  }

  function filterRandomCandidates(candidates, filters = {}) {
    const list = Array.isArray(candidates) ? candidates : [];
    const workType = normalizeWorkType(filters.workType);
    const selectedGenres = Array.isArray(filters.genres)
      ? filters.genres.map((g) => String(g || '').trim().toLowerCase()).filter(Boolean)
      : [];
    const genreSet = new Set(selectedGenres);

    return list.filter((item) => {
      if (!item) return false;
      if (workType !== 'all' && item.type !== workType) return false;
      if (genreSet.size > 0) {
        const itemGenres = Array.isArray(item.genres) ? item.genres : [];
        const matched = itemGenres.some((g) => genreSet.has(String(g || '').trim().toLowerCase()));
        if (!matched) return false;
      }
      return true;
    });
  }

  function extractRandomGenres(candidates, workType = 'all', options = {}) {
    const allList = Array.isArray(candidates) ? candidates : [];
    const scopedType = normalizeWorkType(workType);
    const getGenreLabelVi = typeof options.getGenreLabelVi === 'function' ? options.getGenreLabelVi : (g) => g;

    const genreMap = new Map();
    for (const item of allList) {
      const genres = Array.isArray(item?.genres) ? item.genres : [];
      const seenInItem = new Set();
      for (const raw of genres) {
        const name = String(raw || '').trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (seenInItem.has(key)) continue;
        seenInItem.add(key);

        if (!genreMap.has(key)) {
          genreMap.set(key, {
            key: name,
            lowerKey: key,
            label: getGenreLabelVi(name) || name,
            count: 0,
            totalCount: 0,
            seriesCount: 0,
            standaloneCount: 0,
          });
        }
        const entry = genreMap.get(key);
        entry.totalCount += 1;
        if (item.type === 'series') entry.seriesCount += 1;
        else entry.standaloneCount += 1;
        if (scopedType === 'all' || item.type === scopedType) {
          entry.count += 1;
        }
      }
    }

    return Array.from(genreMap.values()).sort((a, b) => {
      const aGen = a.lowerKey === 'general fiction' ? 1 : 0;
      const bGen = b.lowerKey === 'general fiction' ? 1 : 0;
      if (b.count !== a.count) return b.count - a.count;
      if (aGen !== bGen) return aGen - bGen;
      if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
      return a.label.localeCompare(b.label, 'vi');
    });
  }

  function pickRandomCandidate(candidates, filters = {}, options = {}) {
    const pool = filterRandomCandidates(candidates, filters);
    const seriesCount = pool.filter((c) => c.type === 'series').length;
    const standaloneCount = pool.length - seriesCount;

    if (!pool.length) {
      return {
        picked: null,
        poolCount: 0,
        seriesCount: 0,
        standaloneCount: 0,
        repeatedOnlyOption: false,
      };
    }

    const excludeId = options.excludeId ? String(options.excludeId) : '';
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;

    if (pool.length === 1) {
      const only = pool[0];
      return {
        picked: only,
        poolCount: 1,
        seriesCount,
        standaloneCount,
        repeatedOnlyOption: Boolean(excludeId && only.id === excludeId),
      };
    }

    const eligible = excludeId ? pool.filter((c) => c.id !== excludeId) : pool;
    const source = eligible.length ? eligible : pool;
    const rawRand = Number(rng());
    const clamped = Number.isFinite(rawRand) ? Math.min(0.999999999, Math.max(0, rawRand)) : 0;
    const idx = Math.floor(clamped * source.length);

    return {
      picked: source[idx] || source[0],
      poolCount: pool.length,
      seriesCount,
      standaloneCount,
      repeatedOnlyOption: false,
    };
  }

  return {
    canonicalSeriesKey,
    normalizeGenreList,
    compareSeriesBooks,
    getRecommendedVolume,
    buildRandomCandidates,
    normalizeWorkType,
    filterRandomCandidates,
    extractRandomGenres,
    pickRandomCandidate,
  };
});
