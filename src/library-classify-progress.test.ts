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
    thriller.genres[0] === 'Thriller & Suspense' || thriller.genres[0] === 'Mystery & Detective',
    `Expected thriller/mystery primary genre, got ${thriller.genres.join(', ')}`
  );
  assert.ok(!thriller.genres.includes('Romance'), 'Romance should be suppressed when crime dominates');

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
});
