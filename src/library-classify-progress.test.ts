import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const meta = require(path.join(rootDir, 'public/js/metadata-enricher.js'));

test('romanToInt and parseNumberWord support Roman numerals, Vietnamese words, and prequels', () => {
  assert.equal(meta.romanToInt('I'), 1);
  assert.equal(meta.romanToInt('IV'), 4);
  assert.equal(meta.romanToInt('IX'), 9);
  assert.equal(meta.romanToInt('XII'), 12);
  assert.equal(meta.romanToInt('XLII'), 42);
  assert.equal(meta.parseNumberWord('prequel'), 0.5);
  assert.equal(meta.parseNumberWord('tiền truyện'), 0.5);
  assert.equal(meta.parseNumberWord('zero'), 0);
  assert.equal(meta.parseNumberWord('mười'), 10);
  assert.equal(meta.parseNumberWord('VIII'), 8);
});

test('extractVolumeIndexHint extracts volume numbers from diverse formats', () => {
  assert.equal(meta.extractVolumeIndexHint('Shadow Blade #2.5', '', ''), 2.5);
  assert.equal(meta.extractVolumeIndexHint('Đấu Phá Thương Khung - Tập 4', '', ''), 4);
  assert.equal(meta.extractVolumeIndexHint('Dune Quyển III', '', ''), 3);
  assert.equal(meta.extractVolumeIndexHint('Storm (3 of 5)', '', ''), 3);
  assert.equal(meta.extractVolumeIndexHint('01 - Dawn of Stars', '', ''), 1);
  assert.equal(meta.extractVolumeIndexHint('Secret Origins: A Prequel', '', ''), 0.5);
  assert.equal(meta.extractVolumeIndexHint('Mystery House', 'Series_Cuon_7.epub', ''), 7);
});

test('assignSeriesVolumeNumbers guarantees every book in a series has a numeric seriesIndex', () => {
  const books = [
    { id: 'a', title: 'Alpha Dawn', series: 'Night Watch', seriesIndex: 2, fileName: 'nw_dawn.epub' },
    { id: 'b', title: 'Alpha Dusk', series: 'Night Watch', seriesIndex: null, fileName: 'nw_dusk.epub', mtimeMs: 100 },
    { id: 'c', title: 'Alpha Origin Prequel', series: 'Night Watch', seriesIndex: undefined, fileName: 'nw_prequel.epub' },
    { id: 'd', title: 'Alpha Midnight', series: 'Night Watch', seriesIndex: null, fileName: 'nw_midnight.epub', mtimeMs: 200 },
    { id: 'e', title: 'Standalone Novel', series: '', seriesIndex: null, fileName: 'solo.epub' },
  ];

  meta.assignSeriesVolumeNumbers(books);
  const byId = Object.fromEntries(books.map((b) => [b.id, b]));

  assert.equal(byId.a.seriesIndex, 2);
  assert.equal(byId.c.seriesIndex, 0.5);
  assert.ok(Number.isFinite(byId.b.seriesIndex), 'Book b must receive a volume number');
  assert.ok(Number.isFinite(byId.d.seriesIndex), 'Book d must receive a volume number');
  const nwIndices = [byId.a.seriesIndex, byId.b.seriesIndex, byId.c.seriesIndex, byId.d.seriesIndex];
  assert.equal(new Set(nwIndices).size, 4, 'Assigned numbers within the same series should be unique');
  assert.equal(byId.e.seriesIndex, null, 'Standalone book should remain unnumbered');
});

test('unifyLibraryCatalog unifies series names, propagates consensus genres, and numbers all series members', () => {
  const catalog = [
    {
      id: '1',
      title: 'Case One',
      author: 'Agatha Christie',
      series: 'The Poirot',
      seriesIndex: 1,
      genres: ['Mystery & Detective'],
      fileName: 'poirot_1.epub',
    },
    {
      id: '2',
      title: 'Case Two',
      author: 'Christie Agatha',
      series: 'Poirot',
      seriesIndex: null,
      genres: ['Mystery & Detective'],
      fileName: 'poirot_2.epub',
    },
    {
      id: '3',
      title: 'Case Three',
      author: 'Agatha Christie',
      series: 'Poirot',
      seriesIndex: null,
      genres: ['General Fiction'],
      fileName: 'poirot_3.epub',
    },
  ];

  meta.unifyLibraryCatalog(catalog);

  // Author & series unified
  assert.equal(catalog[0].author, 'Agatha Christie');
  assert.equal(catalog[1].author, 'Agatha Christie');
  assert.equal(catalog[0].series, 'Poirot');
  assert.equal(catalog[1].series, 'Poirot');
  assert.equal(catalog[2].series, 'Poirot');

  // Consensus genre propagated to generic member
  assert.equal(catalog[2].genres[0], 'Mystery & Detective');

  // Every series member has a numeric seriesIndex
  for (const b of catalog) {
    assert.equal(typeof b.seriesIndex, 'number');
    assert.ok(Number.isFinite(b.seriesIndex));
  }
  assert.equal(new Set(catalog.map((b) => b.seriesIndex)).size, 3);
});

test('weighted genre scoring resists weak romance blurb hits on thrillers and supports new genres', () => {
  const thriller = meta.inferGenresAndTags({
    title: 'The Silent Killer',
    author: 'Freida McFadden',
    description: 'A shocking murder mystery and psychological thriller about a detective who fell in love story long ago.',
  });
  assert.ok(
    thriller.genres[0] === 'Psychological Thriller' || thriller.genres[0] === 'Domestic Noir',
    `Expected Psychological Thriller or Domestic Noir primary genre, got ${thriller.genres.join(', ')}`
  );
  assert.ok(!thriller.genres.includes('Romance') && !thriller.genres.includes('Contemporary Romance'), 'Romance should be suppressed when crime dominates');

  const adventure = meta.inferGenresAndTags({
    title: 'Lost City Expedition',
    author: 'Unknown Author',
    description: 'A daring treasure hunt and jungle survival quest.',
  });
  assert.equal(adventure.genres[0], 'Adventure & Action');

  const travel = meta.inferGenresAndTags({
    title: 'Nhật ký du ký miền Bắc',
    author: 'Tác giả A',
    description: 'Những trang tản văn và tùy bút nhẹ nhàng.',
  });
  assert.equal(travel.genres[0], 'Essays & Travel');
});

test('progress popup modal, two-phase pipeline, NDJSON stream, and universal series badges exist', () => {
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(rootDir, 'public/css/styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(rootDir, 'public/js/app.js'), 'utf8');
  const serverJs = fs.readFileSync(path.join(rootDir, 'server.js'), 'utf8');

  assert.match(html, /id="library-progress-modal"/);
  assert.match(html, /id="lib-prog-track"/);
  assert.match(html, /id="lib-prog-fill"/);
  assert.match(html, /id="library-progress-pill"/);
  assert.match(html, /id="lib-prog-stage-1"/);
  assert.match(html, /id="lib-prog-stage-2"/);

  assert.match(css, /\.lib-progress-modal/);
  assert.match(css, /\.lib-progress-pill/);
  assert.match(css, /\.lib-prog-track\.indeterminate/);

  assert.match(appJs, /runPostImportClassificationPipeline/);
  assert.match(appJs, /auto-update-stream/);
  assert.match(appJs, /deferScan=1/);
  assert.match(appJs, /Boolean\(\(book\.series \|\| showSeriesBadge\) && dispIdx != null\)/);

  assert.match(serverJs, /\/api\/library\/auto-update-stream/);
  assert.match(serverJs, /deferScan/);
  assert.match(serverJs, /\/api\/library\/reclassify-all/);
  assert.match(html, /id="more-reclassify-btn"/);
  assert.match(appJs, /reclassifyEntireLibrary/);
});

test('canonicalizeGenreName unifies Goodreads and legacy genre names without duplicates', () => {
  const gr = require(path.join(rootDir, 'lib/goodreads.js'));
  assert.equal(meta.canonicalizeGenreName('Science Fiction'), 'Sci-Fi');
  assert.equal(meta.canonicalizeGenreName('History'), 'History & Society');
  assert.equal(meta.canonicalizeGenreName('Self-Help & Psychology'), 'Self-Help & Productivity');
  assert.equal(meta.canonicalizeGenreName('Philosophy'), 'Psychology & Philosophy');
  assert.equal(meta.canonicalizeGenreName('Business & Economics'), 'Business & Finance');
  assert.equal(meta.canonicalizeGenreName('Science & Technology'), 'Science & Tech');
  assert.equal(meta.canonicalizeGenreName('Literary Fiction'), 'Classic & Literary Fiction');
  assert.equal(meta.canonicalizeGenreName('Classic Literature'), 'Classic Literature');

  // Every Goodreads mapped genre must already be canonical
  for (const [, label] of gr.GOODREADS_GENRE_MAP) {
    assert.equal(meta.canonicalizeGenreName(label), label, `Goodreads label "${label}" must be canonical`);
  }
  const mapped = gr.mapGoodreadsGenres(['Science Fiction', 'Sci-Fi', 'Business', 'History']);
  assert.deepEqual(mapped, ['Sci-Fi', 'Business & Finance', 'History & Society']);
});

test('Sherlock Holmes & classic/literary books do not get false-positive healing or history tags', () => {
  const holmes = meta.inferGenresAndTags({
    title: 'A Scandal in Bohemia',
    author: 'Arthur Conan Doyle',
    series: 'Sherlock Holmes',
    description: 'A classic Victorian detective mystery in London featuring Sherlock Holmes.',
    subjects: ['Mystery & Detective', 'Classic Literature'],
  });
  assert.ok(holmes.genres.includes('Private Investigator'));
  assert.ok(!holmes.genres.includes('Historical Fiction') && !holmes.genres.includes('Historical Mystery'), 'Victorian Sherlock Holmes should not be Historical Fiction');
  assert.ok(!holmes.tags.includes('Văn học · Chữa lành'), 'Sherlock Holmes must never get healing tag');
  assert.ok(!holmes.tags.includes('Lịch sử'), 'Sherlock Holmes must never get Lịch sử tag');
  assert.ok(holmes.tags.includes('Kinh điển') || holmes.tags.includes('Thám tử tư'));

  const metaphor = meta.inferGenresAndTags({
    title: 'A Quiet Afternoon',
    author: 'Unknown Author',
    description: 'A contemporary story about the magic of love and the magic of friendship in a small town.',
  });
  assert.ok(!metaphor.genres.includes('Fantasy'), 'Metaphorical "magic of love" must not trigger Fantasy');
});

test('cleanSeriesName rejects junk series names and extractSeriesFromText handles new patterns', () => {
  for (const junk of [
    'Collection',
    'Anthology',
    'Complete Works',
    'Box Set',
    'Omnibus',
    'Paperback',
    'Hardcover',
    'Fiction',
    'Mystery',
    'Classics',
    'Short Stories',
    'Special Edition',
  ]) {
    assert.equal(meta.cleanSeriesName(junk, 'Agatha Christie'), '', `Should reject junk series "${junk}"`);
  }
  assert.equal(meta.cleanSeriesName('The Agatha Christie Collection', 'Agatha Christie'), '');

  const firstLaw = meta.extractSeriesFromText('The Blade Itself: Book One of the First Law', '', '', 'Joe Abercrombie');
  assert.equal(firstLaw.series, 'First Law');
  assert.equal(firstLaw.seriesIndex, 1);

  const reacher = meta.extractSeriesFromText('Jack Reacher #1 - Killing Floor', '', '', 'Lee Child');
  assert.equal(reacher.series, 'Jack Reacher');
  assert.equal(reacher.seriesIndex, 1);

  const cuonRoman = meta.extractSeriesFromText('Bí Mật Đêm (Thám Tử K, Cuốn IV)', '', '', 'Author X');
  assert.equal(cuonRoman.series, 'Thám Tử K');
  assert.equal(cuonRoman.seriesIndex, 4);

  const phanRoman = meta.extractSeriesFromText('Chiến Binh - Biên Niên Sử, Phần II', '', '', 'Author Y');
  assert.equal(phanRoman.series, 'Biên Niên Sử');
  assert.equal(phanRoman.seriesIndex, 2);
});

test('unifyLibraryCatalog clusters ungrouped sibling books by shared author prefix and canonicalizes genres', () => {
  const catalog = [
    {
      id: 's1',
      title: 'Stormlight Archive: The Way of Kings',
      author: 'Brandon Sanderson',
      series: '',
      seriesIndex: null,
      genres: ['Fantasy'],
    },
    {
      id: 's2',
      title: 'Stormlight Archive: Words of Radiance',
      author: 'Brandon Sanderson',
      series: '',
      seriesIndex: null,
      genres: ['Fantasy'],
    },
    {
      id: 'sc1',
      title: 'Dune',
      author: 'Frank Herbert',
      series: 'Dune',
      seriesIndex: 1,
      genres: ['Science Fiction', 'Sci-Fi'],
    },
  ];
  meta.unifyLibraryCatalog(catalog);

  assert.equal(catalog[0].series, 'Stormlight Archive');
  assert.equal(catalog[1].series, 'Stormlight Archive');
  assert.equal(typeof catalog[0].seriesIndex, 'number');
  assert.equal(typeof catalog[1].seriesIndex, 'number');
  assert.deepEqual(catalog[2].genres, ['Sci-Fi']);
});

test('Goodreads scoreCandidate rejects collections/anthologies and low-confidence wrong matches', () => {
  const { GoodreadsService } = require(path.join(rootDir, 'lib/goodreads.js'));
  const svc = new GoodreadsService('/tmp/paperink-gr-test');

  const collScore = svc.scoreCandidate(
    { bookId: '1', title: 'The Agatha Christie Collection', bookTitleBare: 'The Agatha Christie Collection', author: { name: 'Agatha Christie' }, ratingsCount: 50000 },
    'Silent Harbor',
    'Agatha Christie'
  );
  assert.ok(collScore < 0, `Collection must be rejected, got score ${collScore}`);

  const exactScore = svc.scoreCandidate(
    { bookId: '2', title: 'Murder on the Orient Express (Hercule Poirot, #10)', bookTitleBare: 'Murder on the Orient Express', author: { name: 'Agatha Christie' }, ratingsCount: 500000 },
    'Murder on the Orient Express',
    'Agatha Christie'
  );
  assert.ok(exactScore >= 50, `Exact match must pass threshold 50, got ${exactScore}`);
});

