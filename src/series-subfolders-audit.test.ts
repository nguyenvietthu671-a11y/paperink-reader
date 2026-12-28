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

test('Upgraded series & genre classification handles Vietnamese descriptions, expanded priors, and newly curated series', () => {
  const sample = [
    { id: 'wr1', title: 'The Holy Thief', author: 'William Ryan', description: 'Moscow năm 1936, thi thể nạn nhân trong nhà thờ buộc thanh tra cảnh sát điều tra án mạng.' },
    { id: 'rjb25', title: "The Lion’s Tusk", author: 'Robert Jackson Bennett', series: 'Ana and Din', seriesIndex: 3 },
    { id: 'ac1', title: 'The Most Wonderful Crime of the Year', author: 'Ally Carter' },
    { id: 'ac2', title: "It's Beginning to Look a Lot Like Murder", author: 'Ally Carter' },
    { id: 'vs4', title: 'A Dangerous Collaboration', author: 'Deanna Raybourn', description: 'Năm 1888 tại London thời Victoria, Veronica Speedwell điều tra bí ẩn trên hòn đảo cô lập.' },
    { id: 'ni1', title: 'Ask for Andrea', author: 'Noelle W. Ihli', description: 'Ba người phụ nữ bị sát hại quyết tâm vạch mặt kẻ giết người hàng loạt và ngăn hắn ra tay.' },
    { id: 'ar1', title: 'Into the Light', author: 'Aleatha Romig', description: 'Thức dậy với chứng mất trí nhớ trong một giáo phái bí ẩn, cô phải sống sót trước những âm mưu đen tối.' },
    { id: 'dw2', title: 'The Cartel', author: 'Don Winslow', description: 'Cuộc chiến chống ma túy tàn khốc giữa đặc vụ DEA và tập đoàn ma túy đẫm máu.' },
    { id: 'tc1', title: 'A Thousand Boy Kisses', author: 'Tillie Cole', description: 'Lời thề về một nghìn nụ hôn và mối tình đầu đầy rung động tuổi 17.' },
    { id: 'viSer', title: 'Bí Mật Mùa Đông', author: 'Tác Giả Mới', description: 'Đây là tập thứ hai trong bộ truyện Hồ Sơ Bóng Đêm của tác giả, xoay quanh vụ án mạng và kẻ sát nhân bí ẩn giữa đêm đông.' },
  ];

  const analyzed = sample.map((b) => ({ id: b.id, ...enricher.analyzeBookMetadata(b) }));
  enricher.unifyLibraryCatalog(analyzed);
  const byId = Object.fromEntries(analyzed.map((b) => [b.id, b]));

  assert.equal(byId.wr1.series, 'Captain Alexei Dimitrevich Korolev');
  assert.equal(byId.wr1.seriesIndex, 1);
  assert.ok(byId.wr1.genres.includes('Historical Mystery'));

  assert.equal(byId.rjb25.series, 'Shadow of the Leviathan');
  assert.equal(byId.rjb25.seriesIndex, 2.5);
  assert.ok(byId.rjb25.genres.includes('Epic & High Fantasy'));

  assert.equal(byId.ac1.series, 'Kiss, Merry, Kill');
  assert.equal(byId.ac1.seriesIndex, 1);
  assert.equal(byId.ac2.series, 'Kiss, Merry, Kill');
  assert.equal(byId.ac2.seriesIndex, 2);
  assert.ok(byId.ac1.genres.includes('Amateur Sleuth'));

  assert.equal(byId.vs4.series, 'Veronica Speedwell');
  assert.equal(byId.vs4.seriesIndex, 4);
  assert.ok(byId.vs4.genres.includes('Historical Mystery'));

  assert.ok(byId.ni1.genres.includes('Psychological Thriller'));
  assert.ok(byId.ar1.genres.includes('Psychological Thriller') || byId.ar1.genres.includes('Dark & Steamy Romance'));
  assert.ok(byId.dw2.genres.includes('Action Thriller'));
  assert.ok(byId.tc1.genres.includes('Dark & Steamy Romance'));
  assert.ok(byId.tc1.genres.includes('Young Adult'));

  assert.equal(byId.viSer.series, 'Hồ Sơ Bóng Đêm');
  assert.equal(byId.viSer.seriesIndex, 2);
  assert.ok(byId.viSer.genres.includes('Mystery & Detective') || byId.viSer.genres.includes('Police Procedural'));
});

test('Instant book-import popup & fast ingest hooks are wired in order across app.js, epub-engine.js, library.js, and server.js', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const appJs = fs.readFileSync(path.join(root, 'public', 'js', 'app.js'), 'utf8');
  const epubJs = fs.readFileSync(path.join(root, 'public', 'js', 'epub-engine.js'), 'utf8');
  const libJs = fs.readFileSync(path.join(root, 'lib', 'library.js'), 'utf8');
  const srvJs = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

  const importStart = appJs.indexOf('async importLocalEpubFiles(');
  assert.ok(importStart > 0);
  const importSnippet = appJs.slice(importStart, importStart + 1800);
  const modalOpenPos = importSnippet.indexOf('this.openLibraryProgressModal(');
  const yieldPos = importSnippet.indexOf('await this.yieldToPaint()');
  const dedupPos = importSnippet.indexOf('this.buildFastCatalogDedupIndex()');
  assert.ok(modalOpenPos > 0 && yieldPos > modalOpenPos && dedupPos > yieldPos, 'Popup must open and yield a paint frame BEFORE building dedup index');
  assert.equal(importSnippet.indexOf('this.getMergedBooks()'), -1, 'importLocalEpubFiles must not stall on full getMergedBooks() before popup');

  assert.match(appJs, /\/api\/books\/upload\?deferScan=1&lite=1/);
  assert.match(appJs, /\/api\/library\/finalize-upload/);
  assert.match(appJs, /loadFromBlob\(file,\s*file\.name,\s*\{\s*metaOnly:\s*true\s*\}\)/);
  assert.match(epubJs, /if\s*\(metaOnly\)\s*\{\s*return;\s*\}/);
  assert.match(libJs, /async finalizeBatchIngest\(/);
  assert.match(libJs, /getDedupIndex\(/);
  assert.match(srvJs, /pathname === '\/api\/library\/finalize-upload'/);
});

test('Donna Andrews, Gabrielle Meyer, Elly Griffiths, Tonya Kappes, junk-series guards & description-based clustering', () => {
  const sample = [
    {
      id: 'da05',
      title: 'A Murder Hatched',
      author: 'Donna Andrews',
      fileName: '_OceanofPDF.com_A_Murder_Hatched_-_Donna_Andrews.epub',
    },
    {
      id: 'da21',
      title: '• Gone Gull',
      author: 'Donna Andrews',
      fileName: '_OceanofPDF.com_Gone_gull_-_Donna_Andrews.epub',
    },
    {
      id: 'da25',
      title: 'Meg Langslow – 25 – Terns of Endearment',
      author: 'Donna Andrews',
      fileName: '_OceanofPDF.com_Terns_of_Endearment_-_Donna_Andrews.epub',
    },
    {
      id: 'da33',
      title: 'Birder, She Wrote',
      author: 'Donna Andrews',
      fileName: '_OceanofPDF.com_33_-_Birder_She_Wrote_-_Donna_Andrews.epub',
    },
    {
      id: 'da38',
      title: 'Five Golden Wings',
      author: 'Donna Andrews',
      fileName: '_OceanofPDF.com_Five_golden_wings_-_Donna_Andrews.epub',
    },
    {
      id: 'gm1',
      title: 'When the Day Comes',
      author: 'Gabrielle Meyer',
      fileName: '_OceanofPDF.com_When_the_Day_Comes_-_Gabrielle_Meyer.epub',
    },
    {
      id: 'gm4',
      title: 'Across the Ages',
      author: 'Gabrielle Meyer',
      fileName: '_OceanofPDF.com_Across_the_Ages_Timeless_4_-_Gabrielle_Meyer.epub',
    },
    {
      id: 'gmdp1',
      title: 'To Love a Lady (Dollar Princess Series',
      author: 'Gabrielle Meyer',
      series: 'Five Gilded Age Stories Inspired',
      fileName: '_OceanofPDF.com_To_Love_a_Lady_-_Gabrielle_Meyer.epub',
    },
    {
      id: 'eg25',
      title: 'Case of the Christmas Card',
      author: 'Elly Griffiths',
      fileName: '_OceanofPDF.com_The_Case_of_the_Christmas_Card_-_Elly_Griffiths.epub',
    },
    {
      id: 'tk10',
      title: 'Columbus Day Conundrum',
      author: 'Tonya Kappes',
      fileName: 'Columbus Day Conundrum (Holiday Cozy Mystery 10) (Tonya Kappes).epub',
    },
    {
      id: 've1',
      title: 'The Correspondent',
      author: 'Virginia Evans',
      series: 'The Correspondent A',
      fileName: 'The Correspondent_ A Novel -- Virginia Evans -- 2025.epub',
    },
    // Generalized cross-catalog description clustering for an uncurated series
    {
      id: 'gen1',
      title: 'First Tea Murder (Silver Teapot, #1)',
      author: 'Clara Testwriter',
      description: 'A cozy crime tale.',
    },
    {
      id: 'gen2',
      title: 'Second Cup of Poison',
      author: 'Clara Testwriter',
      fileName: '_OceanofPDF.com_2_-_Second_Cup_of_Poison_-_Clara_Testwriter.epub',
      description: 'Cuốn tiếp theo xoay quanh vụ án bí ẩn mới tại tiệm trà Silver Teapot.',
    },
  ];

  const analyzed = sample.map((b) => ({ id: b.id, fileName: b.fileName || '', ...enricher.analyzeBookMetadata(b) }));
  enricher.unifyLibraryCatalog(analyzed);
  const byId = Object.fromEntries(analyzed.map((b) => [b.id, b]));

  assert.equal(byId.da05.series, 'Meg Langslow');
  assert.equal(byId.da05.seriesIndex, 0.5);
  assert.equal(byId.da21.title, 'Gone Gull');
  assert.equal(byId.da21.seriesIndex, 21);
  assert.equal(byId.da25.title, 'Terns of Endearment');
  assert.equal(byId.da25.seriesIndex, 25);
  assert.equal(byId.da33.seriesIndex, 33);
  assert.equal(byId.da38.seriesIndex, 38);
  assert.ok(byId.da33.genres.includes('Cozy Mystery') && byId.da33.genres.includes('Amateur Sleuth'));

  assert.equal(byId.gm1.series, 'Timeless');
  assert.equal(byId.gm1.seriesIndex, 1);
  assert.equal(byId.gm4.series, 'Timeless');
  assert.equal(byId.gm4.seriesIndex, 4);
  assert.ok(byId.gm1.genres.includes('Historical Romance'));

  assert.equal(byId.gmdp1.title, 'To Love a Lady');
  assert.equal(byId.gmdp1.series, 'Dollar Princess');
  assert.equal(byId.gmdp1.seriesIndex, 1);

  assert.equal(byId.eg25.series, 'Ali Dawson');
  assert.equal(byId.eg25.seriesIndex, 2.5);
  assert.ok(byId.eg25.genres.includes('Amateur Sleuth') || byId.eg25.genres.includes('Forensic & Crime'));

  assert.equal(byId.tk10.series, 'Holiday Cozy');
  assert.equal(byId.tk10.seriesIndex, 10);
  assert.ok(byId.tk10.genres.includes('Cozy Mystery'));

  assert.equal(byId.ve1.series, '');
  assert.equal(byId.ve1.seriesIndex, null);

  assert.equal(byId.gen2.series, 'Silver Teapot');
  assert.equal(byId.gen2.seriesIndex, 2);
});

test('Vietnamese literary prose polisher refines series & book descriptions cleanly while preserving real film references', () => {
  const viProse = require('../public/js/vi-prose-polisher.js');

  // 1. Curated series descriptions cover major library series & aliases in refined Vietnamese (no "loạt phim"/"bộ phim")
  const iqDesc = viProse.getCuratedSeriesDescriptionVi('IQ');
  assert.ok(iqDesc.includes('Isaiah Quintabe') && !iqDesc.includes('Roland Smith'));
  const megDesc = viProse.getCuratedSeriesDescriptionVi('Meg Langslow');
  assert.ok(megDesc.includes('Donna Andrews') && !/loạt phim|bộ phim/i.test(megDesc));
  const boschAlias = viProse.getCuratedSeriesDescriptionVi('Harry Bosch');
  assert.equal(boschAlias, viProse.getCuratedSeriesDescriptionVi('Harry Bosch Universe'));

  // 2. Goodreads subtitle formatting in Vietnamese
  assert.equal(
    viProse.formatGoodreadsSubtitleVi('63 primary works • 78 total works'),
    'gồm 63 tập chính truyện và 15 ngoại truyện trên Goodreads'
  );
  assert.equal(
    viProse.formatGoodreadsSubtitleVi('2 primary works • 2 total works'),
    'gồm 2 tập chính truyện trên Goodreads'
  );

  // 3. Machine-translation idioms -> polished Vietnamese literary prose
  const uglyBook =
    'Từ Nhà xuất bản hàng tuầnThật là một trò tung hứng thú vị! Trong bộ phim kinh dị tâm lý mới nhất của tác giả sách bán chạy số 1 New York Times, cảnh sát giết người Eve Dallas và đối tác cũ tại Ashland, HOẶC truy lùng kẻ giết người hàng loạt bằng điện thoại có ổ ghi. Kiệt sức vì sự kiệt sức của công ty, nhà nghiên cứu bệnh bạch cầu điều tra vụ án lạnh lùng tại Đơn vị Vụ án Lạnh. Tải xuống từ Thư viện Z https://z-library.sk';
  const polished = viProse.polishVietnameseBookProse(uglyBook, { kind: 'book' });
  assert.ok(!/Nhà xuất bản hàng tuần/i.test(polished));
  assert.ok(!/bộ phim kinh dị/i.test(polished));
  assert.ok(!/cảnh sát giết người/i.test(polished));
  assert.ok(!/Ashland,\s*HOẶC/i.test(polished));
  assert.ok(!/điện thoại có ổ ghi/i.test(polished));
  assert.ok(!/bệnh bạch cầu/i.test(polished));
  assert.ok(!/z-library\.sk/i.test(polished));
  assert.ok(polished.includes('thám tử đội trọng án'));
  assert.ok(polished.includes('Ashland, bang Oregon'));
  assert.ok(polished.includes('điện thoại dùng một lần'));
  assert.ok(polished.includes('nhà nghiên cứu bướm học'));
  assert.ok(polished.includes('Đội Điều tra Án Tồn đọng'));
  // Idempotent
  assert.equal(viProse.polishVietnameseBookProse(polished, { kind: 'book' }), polished);

  // 4. Preserve genuine movie references inside book plots!
  const realMoviePlot =
    'Cuốn tiểu thuyết hấp dẫn đã truyền cảm hứng cho bộ phim với sự tham gia của Clint Eastwood và có đoạn phim giám sát rất quan trọng.';
  const kept = viProse.polishVietnameseBookProse(realMoviePlot, { kind: 'book' });
  assert.ok(kept.includes('truyền cảm hứng cho bộ phim với sự tham gia của Clint Eastwood'));
  assert.ok(kept.includes('đoạn phim giám sát'));

  // 5. Trim abruptly truncated mid-sentence blurb cleanly
  const truncated =
    'Thám tử Ana Dolabra được triệu tập đến một tòa tháp bị khóa kín từ bên trong để giải mã bí ẩn mất tích đầy khó hiểu. Cuộc điều tra mở ra những âm mưu rúng động cả đế chế giữa bầu không khí kỳ ảo căng thẳng. Nhưng';
  const trimmed = viProse.polishVietnameseBookProse(truncated, { kind: 'book' });
  assert.ok(trimmed.endsWith('căng thẳng.'));
  assert.ok(!trimmed.endsWith('Nhưng'));
});
