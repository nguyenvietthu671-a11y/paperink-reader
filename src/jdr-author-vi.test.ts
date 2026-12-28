import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = process.cwd();
const metadata = require(path.join(root, 'public/js/metadata-enricher.js'));
const translator = require(path.join(root, 'lib/translator.js'));

test('J. D. Robb author variants normalize to canonical "J. D. Robb"', () => {
  const variants = [
    'J.D. Robb',
    'JD Robb',
    'J. D. Robb',
    'Robb, J. D.',
    'J_ D_ Robb',
    'Nora Roberts writing as J. D. Robb',
    'J. D. Robb, Nora Roberts',
  ];
  for (const v of variants) {
    assert.equal(metadata.normalizeAuthor(v), 'J. D. Robb', `Failed for author variant: ${v}`);
  }
});

test('cleanSeriesName collapses all In Death / Eve Dallas aliases to "In Death"', () => {
  const aliases = [
    'In Death',
    'Eve Dallas',
    'Lt. Eve Dallas',
    'Lieutenant Eve Dallas',
    'In Death (Eve Dallas)',
    "J. D. Robb's In Death",
    "J.D. Robb's In Death",
    'An Eve Dallas Novel',
    'An In Death Novel',
    'Nora Roberts In Death',
    'Dallas in Death',
  ];
  for (const alias of aliases) {
    assert.equal(metadata.cleanSeriesName(alias, 'J. D. Robb'), 'In Death', `Failed for series alias: ${alias}`);
  }
});

test('unifyLibraryCatalog unifies all J. D. Robb / Eve Dallas / Nora Roberts In Death variants into 1 series with accurate numbering and genres', () => {
  const books = [
    { id: '1', title: 'Naked in Death', author: 'J.D. Robb', series: 'Eve Dallas', seriesIndex: null, genres: ['Romance'] },
    { id: '2', title: 'Glory in Death', author: 'JD Robb', series: 'In Death (Eve Dallas)', seriesIndex: null, genres: ['General Fiction'] },
    { id: '3', title: 'Immortal in Death', author: 'Nora Roberts writing as J. D. Robb', series: '', seriesIndex: null, genres: ['Romance'] },
    { id: '4', title: 'Eve Dallas: Rapture in Death', author: 'Robb, J. D.', series: 'Lt. Eve Dallas', seriesIndex: null, genres: ['Mystery & Detective'] },
    { id: '5', title: 'Midnight in Death', author: 'Nora Roberts', series: 'An In Death Novel', seriesIndex: null, genres: ['Romance'] },
    { id: '6', title: 'Bonded in Death', author: 'J. D. Robb', series: '', seriesIndex: null, genres: ['Thriller & Suspense'] },
  ];

  metadata.unifyLibraryCatalog(books);

  for (const b of books) {
    assert.equal(b.author, 'J. D. Robb', `Expected J. D. Robb for "${b.title}", got "${b.author}"`);
    assert.equal(b.series, 'In Death', `Expected "In Death" for "${b.title}", got "${b.series}"`);
    assert.ok(b.genres.includes('Police Procedural'), `Expected Police Procedural for "${b.title}", got ${b.genres.join(', ')}`);
    assert.ok(b.genres.includes('Cyberpunk & Tech Sci-Fi'), `Expected Cyberpunk & Tech Sci-Fi for "${b.title}", got ${b.genres.join(', ')}`);
    assert.ok(!b.genres.includes('Romance') && !b.genres.includes('Contemporary Romance'), `Romance prior should be excluded for "${b.title}"`);
  }

  assert.equal(books[0].seriesIndex, 1);
  assert.equal(books[1].seriesIndex, 2);
  assert.equal(books[2].seriesIndex, 3);
  assert.equal(books[3].seriesIndex, 4);
  assert.equal(books[4].seriesIndex, 7.5);
  assert.equal(books[5].seriesIndex, 60);
});

test('analyzeBookMetadata excludes Nora Roberts Romance prior for In Death books', () => {
  const res = metadata.analyzeBookMetadata({
    title: 'Ceremony in Death',
    author: 'Nora Roberts writing as J. D. Robb',
    description: 'Lieutenant Eve Dallas investigates a chilling murder in future New York with Roarke.',
  });
  assert.equal(res.author, 'J. D. Robb');
  assert.equal(res.series, 'In Death');
  assert.equal(res.seriesIndex, 5);
  assert.ok(res.genres.includes('Police Procedural'));
  assert.ok(!res.genres.includes('Romance') && !res.genres.includes('Contemporary Romance'));
});

test('isMostlyVietnamese distinguishes Vietnamese vs English descriptions', () => {
  assert.equal(
    metadata.isMostlyVietnamese('Thám tử Sherlock Holmes cùng bác sĩ Watson bước vào cuộc đấu trí khó quên tại Luân Đôn.'),
    true
  );
  assert.equal(
    metadata.isMostlyVietnamese(
      'When the hereditary King of Bohemia seeks to recover an indiscreet photograph from Irene Adler, Sherlock Holmes investigates a dangerous secret in London.'
    ),
    false
  );
  assert.equal(
    metadata.isMostlyVietnamese(
      'In the year 2058, technology completely rules the world. Lieutenant Eve Dallas hunts a ruthless killer in New York City.'
    ),
    false
  );
  assert.equal(metadata.isMostlyVietnamese(''), true);
});

test('getGenreLabelVi returns Vietnamese labels for canonical genres and synthesizeSeriesOverview is always Vietnamese', () => {
  assert.equal(metadata.getGenreLabelVi('Mystery & Detective'), 'Trinh thám & Điều tra');
  assert.equal(metadata.getGenreLabelVi('Thriller & Suspense'), 'Giật gân & Hồi hộp');
  assert.equal(metadata.getGenreLabelVi('Sci-Fi'), 'Khoa học Viễn tưởng');

  const ov1 = metadata.synthesizeSeriesOverview('In Death', [
    {
      title: 'Naked in Death',
      author: 'J. D. Robb',
      seriesIndex: 1,
      genres: ['Mystery & Detective', 'Thriller & Suspense'],
      description: 'In the year 2058, technology completely rules the world and Detective Eve Dallas hunts a killer.',
    },
  ]);
  assert.equal(metadata.isMostlyVietnamese(ov1.description), true);
  assert.match(ov1.description, /là bộ (?:truyện|tiểu thuyết)/);
  assert.match(ov1.description, /Trinh thám/i);
  assert.doesNotMatch(ov1.description, /is a .* series/i);

  const ov2 = metadata.synthesizeSeriesOverview('Sherlock Holmes', [
    {
      title: 'A Scandal in Bohemia',
      author: 'Arthur Conan Doyle',
      seriesIndex: 1,
      genres: ['Mystery & Detective'],
      description: 'Khi Quốc vương kế vị xứ Bohemia tìm cách thu hồi bức ảnh nhạy cảm từ nữ danh ca opera tài sắc Irene Adler.',
    },
  ]);
  assert.equal(metadata.isMostlyVietnamese(ov2.description), true);
  assert.match(ov2.description, /Mở đầu với tập #1|Nội dung mở đầu/);
});

test('demo book, Goodreads series fallback, translator chunking, and Author folders wiring are in place', () => {
  const demoJs = fs.readFileSync(path.join(root, 'public/js/demo-book.js'), 'utf8');
  assert.doesNotMatch(demoJs, /When the hereditary King of Bohemia/);
  assert.match(demoJs, /Khi Quốc vương kế vị xứ Bohemia/);

  const grJs = fs.readFileSync(path.join(root, 'lib/goodreads.js'), 'utf8');
  assert.doesNotMatch(grJs, /is a best-selling/);
  assert.match(grJs, /translateToVi/);

  const chunks = translator.splitParagraphIntoChunks('A sentence. '.repeat(250), 300);
  assert.ok(chunks.length >= 4);
  for (const ch of chunks) assert.ok(ch.length <= 300);

  const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  assert.match(html, /id="author-folders-section"/);

  const appJs = fs.readFileSync(path.join(root, 'public/js/app.js'), 'utf8');
  assert.match(appJs, /renderAuthorFoldersSection\(/);
  assert.match(appJs, /groupAuthorWorks\(/);
  assert.match(appJs, /author-standalone/);
  assert.match(appJs, /parentDrilldown/);
  assert.match(appJs, /translateDescriptionToVi\(/);

  const serverJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(serverJs, /\/api\/translate/);
});
