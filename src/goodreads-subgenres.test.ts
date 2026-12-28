import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const meta = require('../public/js/metadata-enricher.js');
const gr = require('../lib/goodreads.js');

test('Granular Goodreads sub-genre classification splits Domestic Noir, Amateur Sleuth, Whodunit, Cozy Mystery, Police Procedural, etc.', () => {
  const cases = [
    {
      label: 'Domestic Noir (Freida McFadden / Lisa Jewell / Shari Lapena)',
      input: { title: 'The Couple Next Door', author: 'Shari Lapena', description: 'Suburban secrets behind a perfect marriage.' },
      expect: ['Domestic Noir'],
      forbid: ['Thriller & Suspense', 'Mystery & Detective'],
    },
    {
      label: 'Whodunit (Benjamin Stevenson / Lucy Foley / Agatha Christie)',
      input: {
        title: 'Everyone In My Family Has Killed Someone',
        author: 'Benjamin Stevenson',
        series: 'Ernest Cunningham',
        description: 'A snowbound family reunion whodunit where every guest is a suspect.',
      },
      expect: ['Whodunit', 'Amateur Sleuth'],
      forbid: ['Mystery & Detective'],
    },
    {
      label: 'Amateur Sleuth & Cozy Mystery (Ginger Bolton / Richard Osman)',
      input: { title: 'Killer Donuts', author: 'Ginger Bolton', series: 'Deputy Donut Mystery' },
      expect: ['Amateur Sleuth', 'Cozy Mystery'],
      forbid: ['Mystery & Detective'],
    },
    {
      label: 'Police Procedural (Michael Connelly Harry Bosch)',
      input: { title: 'The Black Echo', author: 'Michael Connelly', series: 'Harry Bosch' },
      expect: ['Police Procedural'],
      forbid: ['Mystery & Detective'],
    },
    {
      label: 'Legal Thriller (Michael Connelly Lincoln Lawyer)',
      input: { title: 'The Lincoln Lawyer', author: 'Michael Connelly', series: 'The Lincoln Lawyer' },
      expect: ['Legal Thriller'],
      forbid: ['Thriller & Suspense'],
    },
    {
      label: 'Gothic & Haunted (Riley Sager / Carissa Orlando)',
      input: { title: 'The Only One Left', author: 'Riley Sager', description: 'A crumbling cliffside mansion with ghostly secrets.' },
      expect: ['Gothic & Haunted', 'Psychological Thriller'],
      forbid: ['Horror', 'Thriller & Suspense'],
    },
    {
      label: 'Mythological Retelling (Jennifer Saint / Natalie Haynes)',
      input: { title: 'Elektra', author: 'Jennifer Saint', description: 'A bold Greek mythology retelling of the Trojan War.' },
      expect: ['Mythological Retelling'],
      forbid: ['Fantasy'],
    },
    {
      label: 'Dystopian & Near-Future (John Marrs)',
      input: { title: 'The Marriage Act', author: 'John Marrs', description: 'A near-future dystopian society enforcing marriage contracts.' },
      expect: ['Dystopian & Near-Future'],
      forbid: ['Sci-Fi'],
    },
    {
      label: 'Dark & Steamy Romance (Sylvia Day)',
      input: { title: 'Bared to You', author: 'Sylvia Day', series: 'Crossfire' },
      expect: ['Dark & Steamy Romance'],
      forbid: ['Romance'],
    },
    {
      label: 'YA Mystery & Thriller (Holly Jackson)',
      input: { title: "A Good Girl's Guide to Murder", author: 'Holly Jackson' },
      expect: ['Amateur Sleuth', 'YA Mystery & Thriller'],
      forbid: ['Young Adult', 'Mystery & Detective'],
    },
  ];

  for (const tc of cases) {
    const res = meta.analyzeBookMetadata(tc.input);
    for (const exp of tc.expect) {
      assert.ok(
        res.genres.includes(exp),
        `[${tc.label}] Expected "${exp}" in [${res.genres.join(', ')}]`
      );
    }
    for (const bad of tc.forbid) {
      assert.ok(
        !res.genres.includes(bad),
        `[${tc.label}] Did not expect coarse umbrella "${bad}" alongside [${res.genres.join(', ')}]`
      );
    }
  }
});

test('mapGoodreadsGenres preserves granular Goodreads shelves and prunes redundant broad buckets', () => {
  const mapped1 = gr.mapGoodreadsGenres(['Mystery', 'Thriller', 'Domestic Noir', 'Psychological Thriller', 'Fiction']);
  assert.deepEqual(mapped1, ['Domestic Noir', 'Psychological Thriller']);

  const mapped2 = gr.mapGoodreadsGenres(['Mystery', 'Cozy Mystery', 'Amateur Sleuth', 'Whodunit', 'Audiobook']);
  assert.deepEqual(mapped2, ['Cozy Mystery', 'Amateur Sleuth', 'Whodunit']);

  const mapped3 = gr.mapGoodreadsGenres(['Fantasy', 'Romance', 'Romantasy', 'Mythology']);
  assert.deepEqual(mapped3, ['Romantasy', 'Mythological Retelling']);

  // Falls back cleanly to broad bucket when Goodreads has no specific sub-genre tag
  const mapped4 = gr.mapGoodreadsGenres(['Mystery', 'Fiction']);
  assert.deepEqual(mapped4, ['Mystery & Detective']);
});

test('Every granular Goodreads sub-genre has a bilingual Vietnamese label and Vietnamese taxonomy description', () => {
  const allSubGenres = new Set(Object.values(meta.BROAD_TO_SUBGENRES).flat());
  assert.ok(allSubGenres.size >= 25, `Expected >= 25 granular sub-genres, got ${allSubGenres.size}`);

  for (const sg of allSubGenres) {
    const label = meta.getGenreLabelVi(sg);
    assert.ok(label && label !== sg, `Expected bilingual Vietnamese label for "${sg}", got "${label}"`);
    const desc = meta.getGenreTaxonomyDescription(sg, []);
    assert.ok(desc.length >= 100, `Expected rich description for "${sg}"`);
    assert.equal(meta.isMostlyVietnamese(desc), true, `Description for "${sg}" must be Vietnamese`);
  }
});

test('META_SCHEMA_VERSION and Service Worker OTA cache are bumped for automatic library reclassification', () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
  const swJs = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
  assert.ok(meta.META_SCHEMA_VERSION >= 202612281, 'META_SCHEMA_VERSION must be bumped >= 202612281');
  const verMatch = swJs.match(/paperink-shell-v(\d+)/);
  assert.ok(verMatch && Number(verMatch[1]) >= 58, 'sw.js SHELL_CACHE must be >= v58');
});
