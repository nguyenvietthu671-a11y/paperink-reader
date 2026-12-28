import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const picker = require('../public/js/random-picker.js');
const enricher = require('../public/js/metadata-enricher.js');

const SAMPLE_BOOKS = [
  // Series 1: In Death (3 volumes — must collapse into 1 whole-series candidate!)
  {
    id: 'id-1',
    title: 'Naked in Death',
    author: 'J. D. Robb',
    series: 'In Death',
    seriesIndex: 1,
    genres: ['Mystery & Detective', 'Crime & Procedural'],
    progress: { bookPercent: 100 },
  },
  {
    id: 'id-2',
    title: 'Glory in Death',
    author: 'J. D. Robb',
    series: 'The In Death',
    seriesIndex: 2,
    genres: ['Mystery & Detective', 'Science Fiction'],
    progress: { bookPercent: 42 },
  },
  {
    id: 'id-3',
    title: 'Immortal in Death',
    author: 'J. D. Robb',
    series: 'In Death',
    seriesIndex: 3,
    genres: ['Mystery & Detective'],
    progress: null,
  },
  // Series 2: Crossfire (2 volumes, Romance)
  {
    id: 'cf-1',
    title: 'Bared to You',
    author: 'Sylvia Day',
    series: 'Crossfire',
    seriesIndex: 1,
    genres: ['Romance'],
    progress: null,
  },
  {
    id: 'cf-2',
    title: 'Reflected in You',
    author: 'Sylvia Day',
    series: 'Crossfire',
    seriesIndex: 2,
    genres: ['Romance'],
    progress: null,
  },
  // Standalone 1: Thriller
  {
    id: 'st-1',
    title: 'The Only One Left',
    author: 'Riley Sager',
    series: '',
    seriesIndex: null,
    genres: ['Thriller & Suspense', 'Mystery & Detective'],
    progress: null,
  },
  // Standalone 2: Romance
  {
    id: 'st-2',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    series: '',
    seriesIndex: null,
    genres: ['Classic & Literary Fiction', 'Romance'],
    progress: { bookPercent: 15 },
  },
  // Standalone 3: Series mistakenly equals Author name -> must stay standalone!
  {
    id: 'st-3',
    title: 'Never Lie',
    author: 'Freida McFadden',
    series: 'Freida McFadden',
    seriesIndex: null,
    genres: ['Thriller & Suspense'],
    progress: null,
  },
];

test('buildRandomCandidates groups every series as 1 whole-series candidate and keeps standalones individual', () => {
  const catalog = picker.buildRandomCandidates(SAMPLE_BOOKS, {
    isSeriesSameAsAuthor: enricher.isSeriesSameAsAuthor,
    canonicalizeGenreName: enricher.canonicalizeGenreName,
  });

  // 2 series (In Death, Crossfire) + 3 standalones (The Only One Left, Pride and Prejudice, Never Lie)
  assert.equal(catalog.series.length, 2);
  assert.equal(catalog.standalone.length, 3);
  assert.equal(catalog.all.length, 5);

  const inDeath = catalog.series.find((s) => s.seriesKey === 'in death');
  assert.ok(inDeath, 'In Death series candidate must exist');
  assert.equal(inDeath.type, 'series');
  assert.equal(inDeath.seriesName, 'In Death', 'Prefers name without leading "The "');
  assert.equal(inDeath.volumeCount, 3);
  assert.deepEqual(
    inDeath.books.map((b) => b.seriesIndex),
    [1, 2, 3],
    'Volumes inside series candidate must be sorted #1 -> #N'
  );
  assert.equal(inDeath.readCount, 1);
  assert.equal(inDeath.recommendedBookId, 'id-2', 'Recommends in-progress volume #2 without auto-opening');
  assert.ok(inDeath.genres.includes('Mystery & Detective'));
  assert.ok(inDeath.genres.includes('Sci-Fi'), 'Science Fiction canonicalizes cleanly to Sci-Fi');

  // Never Lie had series === author -> must be standalone
  assert.ok(
    catalog.standalone.some((s) => s.bookId === 'st-3'),
    'Book whose series equals author name must be treated as standalone'
  );
});

test('filterRandomCandidates supports unconditional mode and conditional filters (series/standalone & genres)', () => {
  const catalog = picker.buildRandomCandidates(SAMPLE_BOOKS, {
    isSeriesSameAsAuthor: enricher.isSeriesSameAsAuthor,
    canonicalizeGenreName: enricher.canonicalizeGenreName,
  });

  // Unconditional (all types, all genres)
  const freePool = picker.filterRandomCandidates(catalog.all, { workType: 'all', genres: [] });
  assert.equal(freePool.length, 5);

  // Conditional: series only
  const seriesOnly = picker.filterRandomCandidates(catalog.all, { workType: 'series', genres: [] });
  assert.equal(seriesOnly.length, 2);
  assert.ok(seriesOnly.every((c) => c.type === 'series'));

  // Conditional: standalone only
  const standaloneOnly = picker.filterRandomCandidates(catalog.all, { workType: 'standalone', genres: [] });
  assert.equal(standaloneOnly.length, 3);
  assert.ok(standaloneOnly.every((c) => c.type === 'standalone'));

  // Conditional: genre only (Mystery & Detective -> In Death series + The Only One Left standalone)
  const mysteryAll = picker.filterRandomCandidates(catalog.all, {
    workType: 'all',
    genres: ['Mystery & Detective'],
  });
  assert.equal(mysteryAll.length, 2);
  assert.deepEqual(
    mysteryAll.map((c) => c.id).sort(),
    ['book:st-1', 'series:in death']
  );

  // Conditional: series + Romance -> Crossfire only
  const romanceSeries = picker.filterRandomCandidates(catalog.all, {
    workType: 'series',
    genres: ['Romance'],
  });
  assert.equal(romanceSeries.length, 1);
  assert.equal(romanceSeries[0].seriesName, 'Crossfire');

  // Conditional: multi-genre OR match on standalone (Romance OR Thriller -> all 3 standalones)
  const multiGenreStandalone = picker.filterRandomCandidates(catalog.all, {
    workType: 'standalone',
    genres: ['Romance', 'Thriller & Suspense'],
  });
  assert.equal(multiGenreStandalone.length, 3);

  // Conditional: zero matches (standalone + Sci-Fi)
  const emptyPool = picker.filterRandomCandidates(catalog.all, {
    workType: 'standalone',
    genres: ['Sci-Fi'],
  });
  assert.equal(emptyPool.length, 0);
});

test('extractRandomGenres computes accurate scoped counts and Vietnamese labels', () => {
  const catalog = picker.buildRandomCandidates(SAMPLE_BOOKS, {
    isSeriesSameAsAuthor: enricher.isSeriesSameAsAuthor,
    canonicalizeGenreName: enricher.canonicalizeGenreName,
  });

  const allGenres = picker.extractRandomGenres(catalog.all, 'all', {
    getGenreLabelVi: enricher.getGenreLabelVi,
  });
  const mystery = allGenres.find((g) => g.key === 'Mystery & Detective');
  assert.ok(mystery);
  assert.equal(mystery.count, 2);
  assert.equal(mystery.seriesCount, 1);
  assert.equal(mystery.standaloneCount, 1);
  assert.notEqual(mystery.label, 'Mystery & Detective', 'Should use Vietnamese label from getGenreLabelVi');

  const standaloneGenres = picker.extractRandomGenres(catalog.all, 'standalone', {
    getGenreLabelVi: enricher.getGenreLabelVi,
  });
  const sciFiInStandalone = standaloneGenres.find((g) => g.key === 'Sci-Fi');
  assert.ok(sciFiInStandalone);
  assert.equal(sciFiInStandalone.label, 'Khoa học Viễn tưởng');
  assert.equal(sciFiInStandalone.count, 0, 'Sci-Fi only belongs to a series here, so standalone count is 0');
});

test('pickRandomCandidate avoids immediate repeat when pool > 1 and handles single/empty pools gracefully', () => {
  const catalog = picker.buildRandomCandidates(SAMPLE_BOOKS, {
    isSeriesSameAsAuthor: enricher.isSeriesSameAsAuthor,
    canonicalizeGenreName: enricher.canonicalizeGenreName,
  });

  // With 2 series candidates, excluding Crossfire must pick In Death even when rng returns 0
  const pick1 = picker.pickRandomCandidate(
    catalog.all,
    { workType: 'series', genres: [] },
    { excludeId: 'series:crossfire', rng: () => 0 }
  );
  assert.equal(pick1.picked?.id, 'series:in death');
  assert.equal(pick1.poolCount, 2);
  assert.equal(pick1.repeatedOnlyOption, false);

  // Pool of 1 item: returns that 1 item and marks repeatedOnlyOption when excludeId matches
  const pickSingle = picker.pickRandomCandidate(
    catalog.all,
    { workType: 'series', genres: ['Romance'] },
    { excludeId: 'series:crossfire', rng: () => 0.5 }
  );
  assert.equal(pickSingle.picked?.id, 'series:crossfire');
  assert.equal(pickSingle.poolCount, 1);
  assert.equal(pickSingle.repeatedOnlyOption, true);

  // Pool of 0 items
  const pickEmpty = picker.pickRandomCandidate(
    catalog.all,
    { workType: 'standalone', genres: ['Sci-Fi'] },
    { rng: () => 0.3 }
  );
  assert.equal(pickEmpty.picked, null);
  assert.equal(pickEmpty.poolCount, 0);
});

test('UI popup, never-auto-open behavior, series volume selector, and OTA service worker cache hooks are wired', () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8');
  const swJs = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

  // HTML hooks for triggers, popup modal, unconditional/conditional controls, and script
  for (const id of [
    'lib-random-btn',
    'shelf-random-btn',
    'more-random-btn',
    'random-book-backdrop',
    'random-book-modal',
    'random-filter-panel',
    'random-worktype-pills',
    'random-genre-chips',
    'random-result-body',
    'random-reroll-btn',
    'random-primary-cta',
    './js/random-picker.js',
  ]) {
    assert.ok(html.includes(id), `public/index.html must include ${id}`);
  }

  // Verify openRandomBookModal and rollRandomSuggestion NEVER auto-open a book!
  const openFnMatch = appJs.match(/openRandomBookModal\([\s\S]*?^\s{4}\}/m);
  assert.ok(openFnMatch, 'openRandomBookModal method must exist in app.js');
  assert.ok(!openFnMatch[0].includes('openBookById'), 'openRandomBookModal must never auto-open a book');

  const rollFnMatch = appJs.match(/rollRandomSuggestion\([\s\S]*?^\s{4}\}/m);
  assert.ok(rollFnMatch, 'rollRandomSuggestion method must exist in app.js');
  assert.ok(!rollFnMatch[0].includes('openBookById'), 'rollRandomSuggestion must never auto-open a book');

  // Verify series popup shows full series info + volume selector + native Android back support
  assert.ok(appJs.includes('Thông tin cả bộ truyện'), 'Series random popup must show full series info');
  assert.ok(appJs.includes('Chọn tập để đọc'), 'Series random popup must let user choose a volume');
  assert.ok(appJs.includes('data-random-select-vol'), 'Series volumes must be selectable');
  assert.ok(appJs.includes('data-random-read-vol'), 'Each volume must have an explicit Read action');
  assert.ok(appJs.includes('.modal-panel.open'), 'Native back handler must close modal-panel dialogs');

  // Verify OTA service worker includes random-picker.js and bumped cache version >= v57
  assert.ok(swJs.includes("'./js/random-picker.js'"), 'sw.js must precache random-picker.js');
  const verMatch = swJs.match(/paperink-shell-v(\d+)/);
  assert.ok(verMatch && Number(verMatch[1]) >= 57, 'sw.js SHELL_CACHE must be bumped to >= v57 for instant OTA');

  // Verify M3 top badge removed, single horizontal scroll bar in CSS, and multi-provider Vi translator fallback
  const css = fs.readFileSync(path.join(root, 'public/css/styles.css'), 'utf8');
  const serverTranslatorJs = fs.readFileSync(path.join(root, 'lib/translator.js'), 'utf8');
  assert.ok(!html.includes('m3-top-app-badge'), 'Material Design 3 top badge must be removed to prevent header overlap');
  assert.ok(html.includes('quiet-bar-divider'), 'Shelf filter & action buttons should live on one unified scrollable bar');
  assert.ok(css.includes('.quiet-filter-bar::-webkit-scrollbar'), 'Unified shelf bar must scroll horizontally cleanly');
  assert.ok(appJs.includes('clients5.google.com/translate_a/t'), 'Client translator must support clients5 fallback');
  assert.ok(appJs.includes('api.mymemory.translated.net/get'), 'Client translator must support MyMemory fallback');
  assert.ok(serverTranslatorJs.includes('clients5.google.com/translate_a/t'), 'Server translator must support clients5 fallback');
  assert.ok(serverTranslatorJs.includes('api.mymemory.translated.net/get'), 'Server translator must support MyMemory fallback');
});
