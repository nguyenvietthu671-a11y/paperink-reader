import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const enricher = require('../public/js/metadata-enricher.js');

test('In Death authoritative numbering resolves UK Eve Dallas / Calibre 1.0 / underscore decimal collisions to zero duplicates', () => {
  const rawBooks = [
    { id: 'b1', title: 'Naked in Death', author: 'J. D. Robb', series: 'In Death', seriesIndex: 1, fileName: 'Naked in Death.epub' },
    // Polluted Calibre 1.0 + OPF title "J.D. Robb - Eve Dallas 21"
    { id: 'b18', title: 'J.D. Robb - Eve Dallas 21', author: 'Robb, J. D.', series: 'Eve Dallas', seriesIndex: 1, fileName: 'In Death 18-Divided In Death.epub' },
    // Underscore decimal 12_5 that previously turned into 12 and collided with Betrayal in Death (#12)
    { id: 'b12', title: 'Betrayal in Death', author: 'J. D. Robb', series: 'In Death', seriesIndex: 12, fileName: 'Betrayal in Death.epub' },
    { id: 'b12_5', title: 'Interlude in Death', author: 'Robb, J D', fileName: 'Interlude in Death -- Robb, J D -- In Death 12_5, 2013.epub' },
    // UK Dallas/Eve Dallas numbering that previously collided with #39, #43, #45, #48
    { id: 'b31_5', title: 'Possession in Death', author: 'J. D. Robb', series: 'Eve Dallas', seriesIndex: 39, fileName: 'Possession in Death -- Eve Dallas 39.epub' },
    { id: 'b35', title: '44 Delusion in Death', author: 'J. D. Robb', series: 'Dallas', seriesIndex: 43, fileName: 'Delusion in Death -- Dallas 43.epub' },
    { id: 'b43', title: 'Apprentice in Death', author: 'J. D. Robb', fileName: '_OceanofPDF.com_Apprentice_in_Death_-_JD_Robb.epub' },
    { id: 'b36', title: 'Calculated in Death', author: 'J. D. Robb', series: 'In Death', seriesIndex: 45, fileName: 'Eve Dallas 45 - Calculated in Death.epub' },
    { id: 'b45', title: 'Secrets in Death', author: 'J. D. Robb', fileName: '_OceanofPDF.com_Secrets_in_Death_-_JD_Robb.epub' },
    { id: 'b38', title: 'Concealed in Death', author: 'J. D. Robb', series: 'Eve Dallas', seriesIndex: 48, fileName: 'Eve Dallas 48 - Concealed in Death.epub' },
    { id: 'b48', title: 'Connections in Death: An Eve Dallas Novel', author: 'J. D. Robb', fileName: '_OceanofPDF.com_Connections_in_Death__An_Eve_Dallas_Novel_-_JD_Robb.epub' },
    // Latest 2025/2026 installments (#62, #63) + crossover anthologies (#33.5 vs #33.55)
    { id: 'b33_5', title: 'Chaos in Death', author: 'J. D. Robb', fileName: 'Chaos in Death -- In Death, 33_5.epub' },
    { id: 'b33_55', title: 'The Unquiet', author: 'Roberts, Nora & as_Robb, J_D_', fileName: '[In Death 33_50] The Unquiet.epub' },
    { id: 'b62', title: 'Stolen in Death', author: 'JDRobb', fileName: '_OceanofPDF.com_Stolen_in_death_-_JD_Robb.epub' },
    { id: 'b63', title: 'Fury in Death', author: 'Jd Robb', fileName: '_OceanofPDF.com_Fury_in_Death_-_Jd_Robb.epub' },
  ];

  const analyzed = rawBooks.map((b) => ({ id: b.id, ...enricher.analyzeBookMetadata(b), fileName: b.fileName }));
  enricher.unifyLibraryCatalog(analyzed);

  const byId = Object.fromEntries(analyzed.map((b) => [b.id, b]));
  assert.equal(byId.b1.seriesIndex, 1);
  assert.equal(byId.b18.seriesIndex, 18);
  assert.equal(byId.b18.title, 'Divided in Death');
  assert.equal(byId.b12.seriesIndex, 12);
  assert.equal(byId.b12_5.seriesIndex, 12.5);
  assert.equal(byId.b31_5.seriesIndex, 31.5);
  assert.equal(byId.b35.seriesIndex, 35);
  assert.equal(byId.b43.seriesIndex, 43);
  assert.equal(byId.b36.seriesIndex, 36);
  assert.equal(byId.b45.seriesIndex, 45);
  assert.equal(byId.b38.seriesIndex, 38);
  assert.equal(byId.b48.seriesIndex, 48);
  assert.equal(byId.b33_5.seriesIndex, 33.5);
  assert.equal(byId.b33_55.seriesIndex, 33.55);
  assert.equal(byId.b62.seriesIndex, 62);
  assert.equal(byId.b63.seriesIndex, 63);

  // Verify zero duplicate seriesIndex across all 15 books and nested sub-series assignment
  const indices = analyzed.map((b) => b.seriesIndex);
  assert.equal(new Set(indices).size, analyzed.length, 'Every In Death volume must have a unique seriesIndex');
  assert.equal(byId.b1.subSeries, 'Mạch truyện chính · In Death');
  assert.equal(byId.b12_5.subSeries, 'Ngoại truyện & Tuyển tập · In Death');
});

test('Nested sub-series (series bé trong bộ truyện lớn) works for multi-branch universes and novella splits', () => {
  const catalog = [
    enricher.analyzeBookMetadata({ title: 'The Black Echo', author: 'Michael Connelly', fileName: 'The Black Echo.epub' }),
    enricher.analyzeBookMetadata({ title: 'Harry Bosch 14 9 Dragons', author: 'Michael Connelly', fileName: 'Harry Bosch 14 9 Dragons.epub' }),
    enricher.analyzeBookMetadata({ title: 'The Lincoln Lawyer', author: 'Michael Connelly', fileName: 'The Lincoln Lawyer.epub' }),
    enricher.analyzeBookMetadata({ title: 'Connelly, Michael - Mickey Haller 06 - The Law of Innocence', author: 'Connelly, Michael', fileName: 'Connelly, Michael - Mickey Haller 06 - The Law of Innocence.epub' }),
    enricher.analyzeBookMetadata({ title: 'The Late Show', author: 'Michael Connelly', fileName: 'The Late Show.epub' }),
    enricher.analyzeBookMetadata({ title: 'The Poet', author: 'Michael Connelly', fileName: 'The Poet.epub' }),
  ];

  enricher.unifyLibraryCatalog(catalog);

  for (const b of catalog) {
    assert.equal(b.series, 'Harry Bosch Universe');
    assert.ok(b.subSeries, `Expected subSeries on ${b.title}`);
  }

  const dragons = catalog.find((b) => /dragons/i.test(b.title));
  assert.equal(dragons.seriesIndex, 21);
  assert.equal(dragons.subSeries, 'Harry Bosch');
  assert.equal(dragons.subSeriesIndex, 14);

  const innocence = catalog.find((b) => /innocence/i.test(b.title));
  assert.equal(innocence.seriesIndex, 35);
  assert.equal(innocence.subSeries, 'The Lincoln Lawyer (Mickey Haller)');
  assert.equal(innocence.subSeriesIndex, 6);

  const lateShow = catalog.find((b) => /late show/i.test(b.title));
  assert.equal(lateShow.subSeries, 'Renée Ballard');
  assert.equal(lateShow.subSeriesIndex, 1);
});

test('Other authors audit: series books missing OPF tags are recovered with exact numbers while true standalones stay standalone', () => {
  const sample = [
    // Recovered series books across diverse authors & filename patterns
    { id: 'lp1', title: 'Still Life', author: 'Louise Penny', fileName: '_OceanofPDF.com_Still_Life_-_Louise_Penny.epub' },
    { id: 'lp18', title: 'A World of Curiosities', author: 'Louise Penny', fileName: '_OceanofPDF.com_A_World_of_Curiosities_-_Louise_Penny.epub' },
    { id: 'mw1', title: 'All Systems Red', author: 'Martha Wells', fileName: '_OceanofPDF.com_All_Systems_Red_-_Martha_Wells.epub' },
    { id: 'ro2', title: 'The Man Who Died Twice (The Thursday Murder Club)', author: 'Richard Osman', fileName: 'The Man Who Died Twice.epub' },
    { id: 'rg7', title: 'The Running Grave', author: 'Robert Galbraith', fileName: '_OceanofPDF.com_The_Running_Grave_-_Robert_Galbraith.epub' },
    { id: 'el0', title: 'Family of Liars: The Prequel to We Were Liars', author: 'E. Lockhart', fileName: 'Family of Liars.epub' },
    { id: 'ea1', title: 'The Body in the Bookstore', author: 'Ellie Alexander', fileName: 'Secret Bookcase Mystery 01.0 - The Body in the Bookstore (Ellie Alexander).epub' },
    { id: 'ex5', title: 'Nemesis Games', author: 'James S. A. Corey', fileName: '_OceanofPDF.com_Nemesis_Games_Expanse_5_-_James_S_A_Corey.epub' },
    { id: 'fd35', title: 'Veronica Ruiz Breaks the Bank', author: 'Elle Cosimano', fileName: 'Veronica Ruiz Breaks the Bank -- Elle Cosimano -- Finlay Donovan, 03_5, 2023.epub' },
    // True standalones that must NOT be given fake series
    { id: 'st1', title: 'All the Sinners Bleed', author: 'S. A. Cosby', fileName: '_OceanofPDF.com_All_the_Sinners_Bleed_-_SA_Cosby.epub' },
    { id: 'st2', title: 'The Lost Man', author: 'Jane Harper', fileName: '_OceanofPDF.com_The_Lost_Man_-_Jane_Harper.epub' },
    { id: 'st3', title: 'Run Away', author: 'Harlan Coben', fileName: 'Run Away -- Harlan Coben -- 2019.epub' },
    { id: 'st4', title: 'Into the Tower: A Choose-Your-Own-Path Book', author: 'Hari Conner', fileName: '_OceanofPDF.com_Into_the_Tower_A_Choose-Your-Own-Path_Book_-_Hari_Conner.epub' },
    { id: 'st5', title: 'The Golden Ticket: Charlie and the Chocolate Factory Recipe Book', author: 'Sharon Powell', fileName: 'The Golden Ticket -- Sharon Powell.epub' },
  ];

  const books = sample.map((b) => ({ id: b.id, ...enricher.analyzeBookMetadata(b), fileName: b.fileName }));
  enricher.unifyLibraryCatalog(books);
  const byId = Object.fromEntries(books.map((b) => [b.id, b]));

  assert.equal(byId.lp1.series, 'Chief Inspector Armand Gamache');
  assert.equal(byId.lp1.seriesIndex, 1);
  assert.equal(byId.lp18.seriesIndex, 18);
  assert.equal(byId.mw1.series, 'The Murderbot Diaries');
  assert.equal(byId.mw1.seriesIndex, 1);
  assert.equal(byId.ro2.series, 'The Thursday Murder Club');
  assert.equal(byId.ro2.seriesIndex, 2);
  assert.equal(byId.rg7.series, 'Cormoran Strike');
  assert.equal(byId.rg7.seriesIndex, 7);
  assert.equal(byId.el0.series, 'We Were Liars');
  assert.equal(byId.el0.seriesIndex, 0.5);
  assert.equal(byId.ea1.series, 'Secret Bookcase');
  assert.equal(byId.ea1.seriesIndex, 1);
  assert.equal(byId.ex5.series, 'The Expanse');
  assert.equal(byId.ex5.seriesIndex, 5);
  assert.equal(byId.fd35.series, 'Finlay Donovan');
  assert.equal(byId.fd35.seriesIndex, 3.5);

  for (const stId of ['st1', 'st2', 'st3', 'st4', 'st5']) {
    assert.equal(byId[stId].series, '', `Expected true standalone ${byId[stId].title} to have empty series`);
    assert.equal(byId[stId].seriesIndex, null);
  }
});

test('UI & Backend hooks exist for series-subfolders-section, subseries drilldown, and subSeries persistence', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
  const libJs = fs.readFileSync(path.join(root, 'lib', 'library.js'), 'utf8');

  assert.match(html, /id="series-subfolders-section"/);
  assert.match(appJs, /groupSeriesSubfolders\(/);
  assert.match(appJs, /renderSeriesSubfoldersSection\(/);
  assert.match(appJs, /type:\s*'subseries'/);
  assert.match(appJs, /id="meta-edit-subseries"/);
  assert.match(libJs, /subSeries:/);
  assert.match(libJs, /subSeriesIndex:/);
});

test('Zero duplicate volume numbers across Vietnamese đ/Đ titles, Sandford LD/bracketed editions, Thorndike editions, 4MK, Millennium & subSeries', () => {
  const sample = [
    // Vietnamese đ/Đ titles for Anne Tóc Đỏ (Lucy Maud Montgomery)
    { id: 'anne1', title: 'Anne Tóc Đỏ Dưới Chái Nhà Xanh', author: 'L.M. Montgomery', fileName: 'Anne Tóc Đỏ Dưới Chái Nhà Xanh - L.M. Montgomery.epub' },
    { id: 'anne2', title: 'Anne tóc đỏ làng Avonlea', author: 'Lucy Maud Montgomery', fileName: 'Anne tóc đỏ làng Avonlea - Lucy Maud Montgomery.epub' },
    { id: 'anne3', title: 'Anne tóc đỏ ở đảo Hoàng tử Edward', author: 'Lucy Maud Montgomery', fileName: 'Anne tóc đỏ ở đảo Hoàng tử Edward - Lucy Maud Montgomery.epub' },
    { id: 'anne4', title: 'Anne tóc đỏ dưới mái nhà bạch dương', author: 'Lucy Maud Montgomery', fileName: 'Anne tóc đỏ dưới mái nhà bạch dương - Lucy Maud Montgomery.epub' },
    { id: 'anne5', title: 'Anne Tóc Đỏ Và Ngôi Nhà Mơ Ước', author: 'Lucy Maud Montgomery', fileName: 'Anne Tóc Đỏ Và Ngôi Nhà Mơ Ước - Lucy Maud Montgomery.epub' },
    // John Sandford LD / Lucas Davenport [28] / Ocean Prey multi-series
    { id: 'js13', title: 'Mortal Prey', author: 'John Sandford', series: 'LD', seriesIndex: 1 },
    { id: 'js20', title: 'Storm Prey', author: 'John Sandford', series: 'LD', seriesIndex: 2 },
    { id: 'js28a', title: 'Twisted Prey', author: 'John Sandford', series: 'Lucas Davenport', seriesIndex: 28 },
    { id: 'js28b', title: 'Lucas Davenport [28] Twisted Prey', author: 'John Sandford', series: 'Lucas Davenport', seriesIndex: 28 },
    { id: 'js31', title: 'Ocean Prey', author: 'John Sandford', series: 'Lucas Davenport, #31; Virgil Flowers', seriesIndex: 13 },
    // Hope Street Church Jennifer Stanley vs Ellery Adams edition
    { id: 'hsc05', title: 'Stirring Up Strife: A Hope Street Church Mystery', author: 'Jennifer - a Hope Street Church Stanley', series: 'Hope Street Church', seriesIndex: 1 },
    { id: 'hsc1', title: 'The Path of the Crooked', author: 'Ellery Adams', series: 'Hope Street Church', seriesIndex: 1 },
    // 4MK vs 4MK Thriller unification
    { id: 'mk1', title: 'The Fourth Monkey', author: 'J. D. Barker', series: '4MK' },
    { id: 'mk2', title: 'The Fifth to Die', author: 'J. D. Barker', series: '4MK' },
    { id: 'mk3', title: 'The Sixth Wicked Child', author: 'J. D. Barker', series: '4MK Thriller', seriesIndex: 3 },
    // Millennium truncated prefix with distinct authors must NEVER share a volume number
    { id: 'mil2', title: 'Millennium 2 The Girl', author: 'Stieg Larsson', series: 'Millennium', seriesIndex: 9 },
    { id: 'mil6', title: 'Millennium 06 The Girl', author: 'David Lagercrantz', series: 'Millennium', seriesIndex: 9 },
  ];

  const analyzed = sample.map((b) => ({ id: b.id, ...enricher.analyzeBookMetadata(b), fileName: b.fileName || '' }));
  enricher.unifyLibraryCatalog(analyzed);
  const deduped = enricher.deduplicateBooksCatalog(analyzed, new Set()).books;
  enricher.assignSeriesVolumeNumbers(deduped);
  enricher.assignSubSeriesMetadata(deduped);

  const byId = Object.fromEntries(deduped.map((b) => [b.id, b]));
  assert.equal(byId.anne1.series, 'Anne Tóc Đỏ (Anne of Green Gables)');
  assert.deepEqual([byId.anne1.seriesIndex, byId.anne2.seriesIndex, byId.anne3.seriesIndex, byId.anne4.seriesIndex, byId.anne5.seriesIndex], [1, 2, 3, 4, 5]);

  assert.equal(byId.js13.series, 'Lucas Davenport');
  assert.equal(byId.js13.seriesIndex, 13);
  assert.equal(byId.js20.series, 'Lucas Davenport');
  assert.equal(byId.js20.seriesIndex, 20);
  assert.equal(byId.js31.series, 'Lucas Davenport');
  assert.equal(byId.js31.seriesIndex, 31);
  // Two Twisted Prey editions must collapse to 1 work
  assert.equal(deduped.filter((b) => b.title.toLowerCase().includes('twisted prey')).length, 1);

  assert.equal(byId.hsc05.series, 'Hope Street Church');
  assert.equal(byId.hsc05.author, 'Jennifer Stanley');
  assert.notEqual(byId.hsc05.seriesIndex, byId.hsc1.seriesIndex);

  assert.equal(byId.mk1.series, '4MK Thriller');
  assert.equal(byId.mk1.seriesIndex, 1);
  assert.equal(byId.mk2.seriesIndex, 2);
  assert.equal(byId.mk3.seriesIndex, 3);

  assert.notEqual(byId.mil2.seriesIndex, byId.mil6.seriesIndex);

  // Verify subSeriesIndex collision resolution inside subSeries branches
  const subTest = [
    { id: 'x1', title: 'Test Book A', author: 'Test Author', series: 'Test Universe', seriesIndex: 4, subSeries: 'Branch A', subSeriesIndex: 4, _authoritativeIndex: true },
    { id: 'x2', title: 'Test Book B', author: 'Test Author', series: 'Test Universe', seriesIndex: 4, subSeries: 'Branch A', subSeriesIndex: 4, _authoritativeIndex: true },
    { id: 'x3', title: 'Test Book C', author: 'Test Author', series: 'Test Universe', seriesIndex: 1, subSeries: 'Branch B', subSeriesIndex: 1, _authoritativeIndex: true },
  ];
  enricher.assignSeriesVolumeNumbers(subTest);
  enricher.assignSubSeriesMetadata(subTest);
  assert.notEqual(subTest[0].subSeriesIndex, subTest[1].subSeriesIndex);
});

test('isMostlyVietnamese rejects mixed Vietnamese+English paragraphs and clauses so hybrid blurbs are translated', () => {
  const mixedPara =
    'Sun Eater là bộ truyện thuộc thể loại Khoa học Viễn tưởng của tác giả Christopher Ruocchio.\n\n"[E]pic science fiction at its most genuinely epic." — James S. A. Corey. Hadrian Marlowe must embark on a dangerous journey across the stars.';
  assert.equal(enricher.isMostlyVietnamese(mixedPara), false);

  const mixedClause =
    'Khởi đầu từ tập #1 "The Black Echo": For maverick LAPD homicide detective Harry Bosch, the body in the drainpipe at Mulholland Dam is more than another anonymous statistic.';
  assert.equal(enricher.isMostlyVietnamese(mixedClause), false);

  const pureVi =
    'Sun Eater là bộ truyện thuộc thể loại Khoa học Viễn tưởng của tác giả Christopher Ruocchio (gồm 15 cuốn trong thư viện của bạn).\n\nĐế chế Sollan đang đứng trước cuộc chiến sinh tồn với chủng tộc Cielcin ngoài không gian.';
  assert.equal(enricher.isMostlyVietnamese(pureVi), true);
});
