const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const linguistics = require('../public/js/dict-linguistics');

const DICT_CACHE_SCHEMA = 3;

const POS_VI_MAP = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  preposition: 'Giới từ',
  conjunction: 'Liên từ',
  pronoun: 'Đại từ',
  interjection: 'Thán từ',
  exclamation: 'Thán từ',
  article: 'Mạo từ',
  abbreviation: 'Viết tắt',
  phrase: 'Cụm từ',
  idiom: 'Thành ngữ',
  'phrasal verb': 'Cụm động từ',
};

function cleanQuery(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/^[^\p{L}\p{N}'-]+/u, '')
    .replace(/[^\p{L}\p{N}'.!?\-]+$/u, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

function getLemmaCandidates(word) {
  const base = linguistics.lemmatizeEnglishVerb(word);
  const w = String(word || '').toLowerCase();
  const cands = [...base, w];
  if (w.endsWith("'s")) cands.push(w.slice(0, -2));
  return [...new Set(cands.filter(Boolean))];
}

function dedupeStrings(arr, excludeLower = '', max = 8) {
  const out = [];
  const seen = new Set();
  const ex = String(excludeLower || '').toLowerCase().trim();
  for (const item of arr || []) {
    const clean = String(item || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (key === ex || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PaperInkReader/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGoogleTranslateRich(text, sl = 'en', tl = 'vi') {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
    sl
  )}&tl=${encodeURIComponent(tl)}&dt=t&dt=bd&dt=rm&dt=ss&dt=md&dt=ex&q=${encodeURIComponent(text)}`;
  const data = await fetchJsonWithTimeout(url, 5200);
  if (!Array.isArray(data)) return null;

  let translation = '';
  let targetPinyin = '';
  let sourcePinyin = '';
  if (Array.isArray(data[0])) {
    const parts = [];
    for (const seg of data[0]) {
      if (!Array.isArray(seg)) continue;
      if (typeof seg[0] === 'string' && seg[0]) parts.push(seg[0]);
      if (typeof seg[2] === 'string' && seg[2] && !targetPinyin) targetPinyin = seg[2].trim();
      if (typeof seg[3] === 'string' && seg[3] && !sourcePinyin) sourcePinyin = seg[3].trim();
    }
    translation = linguistics.normalizeTextNfc(parts.join(''));
  }

  const dictGroups = [];
  if (Array.isArray(data[1])) {
    for (const block of data[1]) {
      if (!Array.isArray(block)) continue;
      const posEn = String(block[0] || '').toLowerCase();
      const posVi = POS_VI_MAP[posEn] || posEn;
      const terms = Array.isArray(block[1])
        ? block[1].slice(0, 8).map((t) => linguistics.normalizeTextNfc(t)).filter(Boolean)
        : [];
      if (terms.length > 0) {
        dictGroups.push({ pos: posVi, posEn, terms });
      }
    }
  }

  const sourceSynonyms = [];
  if (Array.isArray(data[11])) {
    for (const grp of data[11]) {
      if (!Array.isArray(grp) || !Array.isArray(grp[1])) continue;
      for (const bucket of grp[1]) {
        if (Array.isArray(bucket) && Array.isArray(bucket[0])) {
          for (const w of bucket[0].slice(0, 5)) {
            if (typeof w === 'string' && w.trim()) sourceSynonyms.push(w.trim());
          }
        }
      }
    }
  }

  const mdMeanings = [];
  if (Array.isArray(data[12])) {
    for (const grp of data[12]) {
      if (!Array.isArray(grp) || !Array.isArray(grp[1])) continue;
      const posEn = String(grp[0] || '').toLowerCase();
      const posVi = POS_VI_MAP[posEn] || posEn;
      const defs = grp[1]
        .slice(0, 4)
        .map((entry) => ({
          definition: Array.isArray(entry) ? linguistics.normalizeTextNfc(entry[0] || '') : '',
          example: Array.isArray(entry) && typeof entry[2] === 'string' ? linguistics.normalizeTextNfc(entry[2]) : '',
        }))
        .filter((d) => d.definition);
      if (defs.length) {
        mdMeanings.push({ pos: posVi, posEn, definitions: defs });
      }
    }
  }

  const examples = [];
  if (Array.isArray(data[13]) && Array.isArray(data[13][0])) {
    for (const exItem of data[13][0].slice(0, 8)) {
      if (Array.isArray(exItem) && typeof exItem[0] === 'string' && exItem[0].trim()) {
        const cleanEx = exItem[0].replace(/<\/?b>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (cleanEx) examples.push(linguistics.normalizeTextNfc(cleanEx));
      }
    }
  }

  return {
    translation,
    targetPinyin,
    sourcePinyin,
    dictGroups,
    sourceSynonyms: dedupeStrings(sourceSynonyms, text, 10),
    mdMeanings,
    examples: dedupeStrings(examples, '', 8),
  };
}

async function fetchEnglishEntry(word) {
  const candidates = getLemmaCandidates(word);
  for (const cand of candidates.slice(0, 3)) {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cand)}`;
    const data = await fetchJsonWithTimeout(url, 3500);
    if (Array.isArray(data) && data.length > 0) {
      const entry = data[0];
      let phonetic = entry.phonetic || '';
      let audio = '';
      if (Array.isArray(entry.phonetics)) {
        for (const ph of entry.phonetics) {
          if (!phonetic && ph.text) phonetic = ph.text;
          if (!audio && ph.audio) audio = ph.audio;
        }
      }
      const meanings = [];
      const synonyms = [];
      const antonyms = [];
      if (Array.isArray(entry.meanings)) {
        for (const m of entry.meanings.slice(0, 4)) {
          if (Array.isArray(m.synonyms)) synonyms.push(...m.synonyms);
          if (Array.isArray(m.antonyms)) antonyms.push(...m.antonyms);
          const defs = (m.definitions || []).slice(0, 3).map((d) => {
            if (Array.isArray(d.synonyms)) synonyms.push(...d.synonyms);
            if (Array.isArray(d.antonyms)) antonyms.push(...d.antonyms);
            return {
              definition: d.definition || '',
              example: d.example || '',
            };
          });
          if (defs.length) {
            meanings.push({
              pos: POS_VI_MAP[String(m.partOfSpeech || '').toLowerCase()] || m.partOfSpeech || '',
              posEn: m.partOfSpeech || '',
              definitions: defs,
            });
          }
        }
      }
      return {
        lemma: entry.word || cand,
        phonetic,
        audio,
        meanings,
        synonyms: dedupeStrings(synonyms, cand, 10),
        antonyms: dedupeStrings(antonyms, cand, 8),
      };
    }
  }
  return null;
}

async function fetchDatamuseEnrichment(lemma) {
  const clean = String(lemma || '').toLowerCase().trim();
  if (!clean || !/^[a-z][a-z'-]{1,28}$/.test(clean)) {
    return { synonyms: [], antonyms: [], collocations: [] };
  }
  const q = encodeURIComponent(clean);
  const [synRes, antRes, jjbRes, jjaRes, bgaRes] = await Promise.all([
    fetchJsonWithTimeout(`https://api.datamuse.com/words?rel_syn=${q}&max=8`, 3000),
    fetchJsonWithTimeout(`https://api.datamuse.com/words?rel_ant=${q}&max=8`, 3000),
    fetchJsonWithTimeout(`https://api.datamuse.com/words?rel_jjb=${q}&max=6`, 3000),
    fetchJsonWithTimeout(`https://api.datamuse.com/words?rel_jja=${q}&max=6`, 3000),
    fetchJsonWithTimeout(`https://api.datamuse.com/words?rel_bga=${q}&max=5`, 3000),
  ]);

  const synonyms = dedupeStrings((synRes || []).map((x) => x?.word), clean, 8);
  const antonyms = dedupeStrings((antRes || []).map((x) => x?.word), clean, 8);
  const curated = linguistics.getCuratedWordCollocations(clean);
  const collocations = linguistics.buildCollocationsFromDatamuse(clean, {
    jjb: jjbRes || [],
    jja: jjaRes || [],
    bga: bgaRes || [],
    curated,
  });

  return { synonyms, antonyms, collocations };
}

async function batchTranslateLines(lines, sl, tl) {
  const cleanLines = (lines || []).map((s) => String(s || '').replace(/\r?\n/g, ' ').trim()).filter(Boolean);
  if (!cleanLines.length) return [];
  const joined = cleanLines.join('\n');

  // Primary: translate.googleapis.com gtx
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
    sl
  )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(joined)}`;
  const gtx = await fetchJsonWithTimeout(url, 4200);
  if (Array.isArray(gtx) && Array.isArray(gtx[0])) {
    const out = gtx[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .split(/\r?\n/)
      .map((s) => linguistics.normalizeTextNfc(s))
      .filter(Boolean);
    if (out.length === cleanLines.length) return out;
  }

  // Fallback: clients5.google.com dict-chrome-ex
  const fbUrl = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
    sl
  )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(joined)}`;
  const fb = await fetchJsonWithTimeout(fbUrl, 4200);
  let fbText = '';
  if (Array.isArray(fb)) {
    fbText = typeof fb[0] === 'string' ? fb[0] : Array.isArray(fb[0]) && typeof fb[0][0] === 'string' ? fb[0][0] : '';
  }
  if (fbText) {
    const out = fbText
      .split(/\r?\n/)
      .map((s) => linguistics.normalizeTextNfc(s))
      .filter(Boolean);
    if (out.length === cleanLines.length) return out;
  }
  return [];
}

async function translateEnglishSensesToVi(selectedSenses) {
  if (!Array.isArray(selectedSenses) || !selectedSenses.length) return [];
  const lines = [];
  const defSlots = [];
  const exSlots = [];

  for (const s of selectedSenses) {
    defSlots.push(lines.length);
    lines.push(s.enDefinition);
    if (s.example) {
      exSlots.push(lines.length);
      lines.push(s.example);
    } else {
      exSlots.push(-1);
    }
  }

  const translated = await batchTranslateLines(lines, 'en', 'vi');
  if (translated.length !== lines.length) {
    // Fallback: translate definitions only
    const defOnly = await batchTranslateLines(
      selectedSenses.map((s) => s.enDefinition),
      'en',
      'vi'
    );
    return selectedSenses.map((s, idx) => ({
      pos: s.pos,
      viMeaning: defOnly[idx] || '',
      enDefinition: s.enDefinition,
      example: s.example,
      exampleVi: '',
    }));
  }

  return selectedSenses.map((s, idx) => ({
    pos: s.pos,
    viMeaning: translated[defSlots[idx]] || '',
    enDefinition: s.enDefinition,
    example: s.example,
    exampleVi: exSlots[idx] >= 0 ? translated[exSlots[idx]] || '' : '',
  }));
}

class DictionaryService {
  constructor(dataDir) {
    this.cacheFile = path.join(dataDir, 'dict-cache.json');
    this.cache = new Map();
    this.saveTimer = null;
  }

  async init() {
    await fsp.mkdir(path.dirname(this.cacheFile), { recursive: true });
    try {
      const raw = await fsp.readFile(this.cacheFile, 'utf8');
      const obj = JSON.parse(raw);
      for (const [k, v] of Object.entries(obj)) {
        this.cache.set(k, v);
      }
    } catch (_) {}
  }

  scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      const entries = Array.from(this.cache.entries()).slice(-5000);
      const obj = Object.fromEntries(entries);
      fsp.writeFile(this.cacheFile, JSON.stringify(obj), 'utf8').catch(() => {});
    }, 500);
  }

  async lookup(rawQuery, requestedMode = 'auto') {
    const query = cleanQuery(rawQuery);
    if (!query) return { error: 'empty_query' };

    const resolved = linguistics.resolveDictMode(query, requestedMode);
    const isSingleEnWord = resolved.script === 'en' && /^[a-zA-Z'-]+$/.test(query) && query.length <= 36;
    const isSingleToken = !/\s/.test(query) && query.length <= 36;
    const isShortCacheable = query.length <= 64;
    const cacheKey = isShortCacheable ? `${resolved.mode}::${query.toLowerCase()}` : null;

    if (cacheKey && this.cache.has(cacheKey)) {
      const hit = this.cache.get(cacheKey);
      if (hit && Number(hit.schemaVersion || 0) >= DICT_CACHE_SCHEMA) {
        return { ...hit, cached: true };
      }
    }

    const expressionInfo = linguistics.analyzeExpression(query, resolved.script);

    // ==================== 1. ENGLISH -> VIETNAMESE ====================
    if (resolved.mode === 'en-vi') {
      const lookupWord = isSingleEnWord
        ? query
        : expressionInfo?.canonical && !/\s/.test(expressionInfo.canonical)
        ? expressionInfo.canonical
        : '';

      const [gRes, enRes, dmRes] = await Promise.all([
        fetchGoogleTranslateRich(query, 'en', 'vi'),
        lookupWord ? fetchEnglishEntry(lookupWord) : Promise.resolve(null),
        lookupWord ? fetchDatamuseEnrichment(getLemmaCandidates(lookupWord)[0] || lookupWord) : Promise.resolve(null),
      ]);

      const lemma = enRes?.lemma || (isSingleEnWord ? getLemmaCandidates(query)[0] || query : expressionInfo?.canonical || query);
      // If lemma differs significantly from raw word (e.g. "decisions" -> "decision") and Datamuse ran on raw, enrich lemma too
      let finalDm = dmRes;
      if (isSingleEnWord && lemma && lemma.toLowerCase() !== query.toLowerCase() && (!dmRes || (!dmRes.synonyms.length && !dmRes.collocations.length))) {
        finalDm = await fetchDatamuseEnrichment(lemma);
      }

      const curatedCollocs = isSingleEnWord ? linguistics.getCuratedWordCollocations(lemma) : [];
      const synonyms = dedupeStrings(
        [
          ...(expressionInfo?.synonyms || []),
          ...(enRes?.synonyms || []),
          ...(finalDm?.synonyms || []),
          ...(gRes?.sourceSynonyms || []),
        ],
        lemma,
        8
      );
      const antonyms = dedupeStrings(
        [
          ...(expressionInfo?.antonyms || []),
          ...(enRes?.antonyms || []),
          ...(finalDm?.antonyms || []),
        ],
        lemma,
        8
      );
      const collocations = dedupeStrings(
        [
          ...(expressionInfo?.collocations || []),
          ...curatedCollocs,
          ...(finalDm?.collocations || []),
        ],
        query,
        8
      );

      const primaryMeaning = expressionInfo?.viMeaning || gRes?.translation || '';
      if (!primaryMeaning && !enRes && !(gRes?.dictGroups?.length)) {
        return {
          schemaVersion: DICT_CACHE_SCHEMA,
          query,
          mode: resolved.mode,
          modeLabel: resolved.label,
          sourceLang: 'en',
          targetLang: 'vi',
          isSingleWord: isSingleEnWord,
          offlineError: true,
          expressionInfo,
          viTranslation: '',
          viDict: [],
          phonetic: '',
          audio: '',
          enMeanings: [],
          synonyms,
          antonyms,
          collocations,
        };
      }

      const selectedEnSenses = linguistics.selectTopEnglishSenses(
        enRes?.meanings || [],
        gRes?.mdMeanings || [],
        gRes?.examples || [],
        expressionInfo?.isExpression && expressionInfo?.viMeaning ? 4 : 5
      );
      const translatedSenses = selectedEnSenses.length
        ? await translateEnglishSensesToVi(selectedEnSenses)
        : [];
      const structuredSenses = linguistics.buildStructuredSenses({
        expressionInfo,
        viTranslation: primaryMeaning,
        literalTranslation:
          expressionInfo?.viMeaning &&
          gRes?.translation &&
          gRes.translation.toLowerCase() !== expressionInfo.viMeaning.toLowerCase()
            ? gRes.translation
            : '',
        viDict: gRes?.dictGroups || [],
        enMeanings: enRes?.meanings || [],
        examples: gRes?.examples || [],
        senses: translatedSenses,
      });

      const result = {
        schemaVersion: DICT_CACHE_SCHEMA,
        query,
        lemma,
        mode: resolved.mode,
        modeLabel: resolved.label,
        sourceLang: 'en',
        targetLang: 'vi',
        isSingleWord: isSingleEnWord,
        expressionInfo,
        viTranslation: primaryMeaning,
        literalTranslation: expressionInfo?.viMeaning && gRes?.translation && gRes.translation.toLowerCase() !== expressionInfo.viMeaning.toLowerCase() ? gRes.translation : '',
        viDict: gRes?.dictGroups || [],
        phonetic: enRes?.phonetic || '',
        audio: enRes?.audio || '',
        enMeanings: enRes?.meanings || [],
        examples: gRes?.examples || [],
        senses: structuredSenses,
        synonyms,
        antonyms,
        collocations,
      };

      if (cacheKey) {
        this.cache.set(cacheKey, result);
        this.scheduleSave();
      }
      return result;
    }

    // ==================== 2. CHINESE <-> VIETNAMESE (zh-vi / vi-zh) & VI -> EN ====================
    const isViZh = resolved.mode === 'vi-zh';
    const isZhVi = resolved.mode === 'zh-vi';
    const [mainRes, pivotEnRes] = await Promise.all([
      fetchGoogleTranslateRich(query, resolved.sl, resolved.tl),
      (isViZh || isZhVi) && query.length <= 28
        ? fetchGoogleTranslateRich(query, resolved.sl, 'en')
        : Promise.resolve(null),
    ]);

    const pinyin = isZhVi
      ? expressionInfo?.pinyin || mainRes?.sourcePinyin || ''
      : isViZh
      ? mainRes?.targetPinyin || ''
      : '';
    const hanViet = expressionInfo?.hanViet || '';

    let synonyms = [...(expressionInfo?.synonyms || [])];
    let antonyms = [...(expressionInfo?.antonyms || [])];
    let collocations = [...(expressionInfo?.collocations || [])];

    // Enrich Synonyms, Antonyms & Collocations for Việt-Trung / Trung-Việt via English pivot + Datamuse + single batched translate!
    const pivotWordRaw = String(pivotEnRes?.translation || '').trim().toLowerCase().replace(/^to\s+/, '');
    const pivotWord = /^[a-z][a-z'-]{1,24}$/.test(pivotWordRaw) ? pivotWordRaw : '';
    if (pivotWord && (synonyms.length < 3 || antonyms.length < 2 || collocations.length < 3)) {
      const dm = await fetchDatamuseEnrichment(pivotWord);
      const wantSyn = synonyms.length < 4 ? dm.synonyms.slice(0, 5) : [];
      const wantAnt = antonyms.length < 4 ? dm.antonyms.slice(0, 4) : [];
      const wantCol = collocations.length < 4 ? dm.collocations.slice(0, 5) : [];

      const batchIn = [...wantSyn, ...wantAnt, ...wantCol];
      if (batchIn.length > 0) {
        const targetForExtras = isViZh ? 'zh-CN' : isZhVi ? 'zh-CN' : 'en';
        const batchOut = targetForExtras === 'en' ? batchIn : await batchTranslateLines(batchIn, 'en', targetForExtras);
        const sLen = wantSyn.length;
        const aLen = wantAnt.length;
        if (batchOut.length >= sLen + aLen) {
          synonyms = dedupeStrings([...synonyms, ...batchOut.slice(0, sLen)], isZhVi ? query : mainRes?.translation || query, 8);
          antonyms = dedupeStrings([...antonyms, ...batchOut.slice(sLen, sLen + aLen)], isZhVi ? query : mainRes?.translation || query, 6);
          collocations = dedupeStrings([...collocations, ...batchOut.slice(sLen + aLen)], isZhVi ? query : mainRes?.translation || query, 6);
        } else if (batchOut.length > 0) {
          synonyms = dedupeStrings([...synonyms, ...batchOut.slice(0, sLen)], query, 8);
        }
      }
    }

    // Merge any source-language synonyms returned by Google Translate
    if (mainRes?.sourceSynonyms?.length && synonyms.length < 6) {
      synonyms = dedupeStrings([...synonyms, ...mainRes.sourceSynonyms], query, 8);
    }

    const mainTranslation =
      isZhVi && expressionInfo?.viMeaning
        ? expressionInfo.viMeaning
        : mainRes?.translation || '';

    if (!mainTranslation && !(mainRes?.dictGroups?.length) && !expressionInfo?.viMeaning) {
      return {
        schemaVersion: DICT_CACHE_SCHEMA,
        query,
        mode: resolved.mode,
        modeLabel: resolved.label,
        sourceLang: resolved.sl,
        targetLang: resolved.tl,
        isSingleWord: isSingleToken,
        offlineError: true,
        expressionInfo,
        viTranslation: '',
        pinyin,
        hanViet,
        viDict: [],
        phonetic: pinyin,
        audio: '',
        enMeanings: [],
        synonyms,
        antonyms,
        collocations,
      };
    }

    const structuredSenses = linguistics.buildStructuredSenses({
      expressionInfo,
      viTranslation: mainTranslation,
      viDict: mainRes?.dictGroups || [],
      examples: mainRes?.examples || [],
    });

    const result = {
      schemaVersion: DICT_CACHE_SCHEMA,
      query,
      lemma: expressionInfo?.canonical || query,
      mode: resolved.mode,
      modeLabel: resolved.label,
      sourceLang: resolved.sl,
      targetLang: resolved.tl,
      isSingleWord: isSingleToken,
      expressionInfo,
      viTranslation: mainTranslation,
      pinyin,
      hanViet,
      viDict: mainRes?.dictGroups || [],
      phonetic: pinyin,
      audio: '',
      enMeanings: [],
      examples: mainRes?.examples || [],
      senses: structuredSenses,
      synonyms,
      antonyms,
      collocations,
    };

    if (cacheKey) {
      this.cache.set(cacheKey, result);
      this.scheduleSave();
    }

    return result;
  }
}

module.exports = {
  DictionaryService,
  cleanQuery,
  getLemmaCandidates,
  fetchGoogleTranslateRich,
  fetchDatamuseEnrichment,
};
