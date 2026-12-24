import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, '..');
const ling = require('../public/js/dict-linguistics.js');
const dictMod = require('../lib/dictionary.js');

test('Script detection & dictionary mode resolution support Anh-Việt, Việt-Trung, and Trung-Việt', () => {
  assert.equal(ling.detectQueryScript('decision'), 'en');
  assert.equal(ling.detectQueryScript('quyết định'), 'vi');
  assert.equal(ling.detectQueryScript('一举两得'), 'zh');
  assert.equal(ling.detectQueryScript('学习'), 'zh');

  assert.equal(ling.resolveDictMode('decision', 'auto').mode, 'en-vi');
  assert.equal(ling.resolveDictMode('quyết định', 'auto').mode, 'vi-zh');
  assert.equal(ling.resolveDictMode('一举两得', 'auto').mode, 'zh-vi');
  assert.equal(ling.resolveDictMode('一举两得', 'vi-zh').mode, 'zh-vi');
  assert.equal(ling.resolveDictMode('hạnh phúc', 'vi-zh').mode, 'vi-zh');
});

test('Multi-word analyzer detects English idioms, inflected & separable phrasal verbs, fixed collocations, and ordinary phrases', () => {
  // Exact & inflected idioms (including pronoun/possessive slots)
  const id1 = ling.analyzeExpression('break a leg');
  assert.equal(id1.isExpression, true);
  assert.equal(id1.type, 'idiom');
  assert.ok(id1.viMeaning.includes('Chúc may mắn'));

  const id2 = ling.analyzeExpression('bit her tongue');
  assert.equal(id2.isExpression, true);
  assert.equal(id2.type, 'idiom');
  assert.equal(id2.canonical, "bite one's tongue");

  const id3 = ling.analyzeExpression('hates his guts');
  assert.equal(id3.isExpression, true);
  assert.equal(id3.type, 'idiom');
  assert.equal(id3.canonical, "hate someone's guts");

  // Inflected phrasal verbs
  const pv1 = ling.analyzeExpression('gave up');
  assert.equal(pv1.isExpression, true);
  assert.equal(pv1.type, 'phrasal_verb');
  assert.equal(pv1.canonical, 'give up');
  assert.ok(pv1.synonyms.includes('quit'));

  const pv2 = ling.analyzeExpression('looking forward to');
  assert.equal(pv2.isExpression, true);
  assert.equal(pv2.type, 'phrasal_verb');
  assert.equal(pv2.canonical, 'look forward to');

  // Separable phrasal verbs with object in between!
  const pv3 = ling.analyzeExpression('turned it down');
  assert.equal(pv3.isExpression, true);
  assert.equal(pv3.type, 'phrasal_verb');
  assert.equal(pv3.canonical, 'turn down');
  assert.ok(pv3.separableNote.includes('turn down'));

  const pv4 = ling.analyzeExpression('put the meeting off');
  assert.equal(pv4.isExpression, true);
  assert.equal(pv4.type, 'phrasal_verb');
  assert.equal(pv4.canonical, 'put off');

  // Heuristic uncurated phrasal verb
  const pvHeur = ling.analyzeExpression('zoomed out');
  assert.equal(pvHeur.isExpression, true);
  assert.equal(pvHeur.type, 'phrasal_verb');
  assert.equal(pvHeur.confidence, 'heuristic');

  // Fixed expression / collocation
  const col = ling.analyzeExpression('as a matter of fact');
  assert.equal(col.isExpression, true);
  assert.equal(col.type, 'collocation');

  // Ordinary multi-word phrase explicitly reports isExpression = false
  const ord = ling.analyzeExpression('blue wooden chair');
  assert.equal(ord.isExpression, false);
  assert.equal(ord.type, 'phrase');
  assert.match(ord.literalNote, /Không phải thành ngữ/);
});

test('Chinese Chengyu (成语) detection, cleanQuery Hanzi support & Datamuse collocation builder', () => {
  const cy = ling.analyzeExpression('一举两得');
  assert.equal(cy.isExpression, true);
  assert.equal(cy.type, 'chinese_idiom');
  assert.equal(cy.hanViet, 'Nhất cử lưỡng đắc');
  assert.ok(cy.synonyms.length >= 2);
  assert.ok(cy.antonyms.length >= 2);
  assert.ok(cy.collocations.length >= 1);

  // Substring Chengyu detection inside a longer Chinese phrase
  const subCy = ling.analyzeExpression('不要画蛇添足');
  assert.equal(subCy.isExpression, true);
  assert.equal(subCy.canonical, '画蛇添足');

  // Server cleanQuery preserves Hanzi, Vietnamese diacritics, and multi-word spaces
  assert.equal(dictMod.cleanQuery('  一举两得！ '), '一举两得');
  assert.equal(dictMod.cleanQuery('  quyết định  '), 'quyết định');
  assert.equal(dictMod.cleanQuery('  turned it down, '), 'turned it down');

  // Collocation builder combines curated + Datamuse modifiers while filtering stopwords
  const colls = ling.buildCollocationsFromDatamuse('decision', {
    jjb: [{ word: 'final' }, { word: 'the' }, { word: 'important' }],
    curated: ling.getCuratedWordCollocations('decision'),
  });
  assert.ok(colls.includes('make a decision'));
  assert.ok(colls.includes('final decision'));
  assert.ok(colls.every((c) => !/^the decision$/i.test(c)));
});

test('UI, Reader multi-word swipe, and Service Worker hooks are wired for upgraded dictionary', () => {
  const html = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  const readerJs = fs.readFileSync(path.join(rootDir, 'public/js/reader.js'), 'utf8');
  const dictUiJs = fs.readFileSync(path.join(rootDir, 'public/js/dictionary-ui.js'), 'utf8');
  const swJs = fs.readFileSync(path.join(rootDir, 'public/sw.js'), 'utf8');

  assert.ok(html.includes('id="dict-mode-switch"'));
  assert.ok(html.includes('data-dict-mode="vi-zh"'));
  assert.ok(html.includes('id="dict-search-input"'));
  assert.ok(html.includes('./js/dict-linguistics.js'));
  assert.ok(swJs.includes('./js/dict-linguistics.js'));
  assert.ok(readerJs.includes('snapSelectionToWordBoundaries()'));
  assert.ok(readerJs.includes('extractAutoLookupSpan('));
  assert.ok(dictUiJs.includes('Collocation · Cụm từ thường đi kèm'));
  assert.ok(dictUiJs.includes('Đồng nghĩa'));
  assert.ok(dictUiJs.includes('Trái nghĩa'));
});
