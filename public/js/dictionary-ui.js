(function () {
  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  const DICT_CLIENT_SCHEMA = 3;

  function normalizeNfc(s) {
    const out = String(s || '').replace(/\s+/g, ' ').trim();
    return out && typeof out.normalize === 'function' ? out.normalize('NFC') : out;
  }

  class DictionaryUI {
    constructor({ onSaveVocab, isWordSaved, onHighlightSelection }) {
      this.onSaveVocab = onSaveVocab;
      this.isWordSaved = isWordSaved;
      this.onHighlightSelection = onHighlightSelection;
      this.sheet = document.getElementById('dict-sheet');
      this.backdrop = document.getElementById('dict-backdrop');
      this.body = document.getElementById('dict-body');
      this.titleEl = document.getElementById('dict-sheet-title');
      this.closeBtn = document.getElementById('dict-close-btn');
      this.modeSwitch = document.getElementById('dict-mode-switch');
      this.searchForm = document.getElementById('dict-quick-search-form');
      this.searchInput = document.getElementById('dict-search-input');

      this.mode = this.loadMode(); // 'auto' | 'en-vi' | 'vi-zh'
      this.currentLookup = null;
      this.audioEl = null;

      this.closeBtn?.addEventListener('click', () => this.close());
      this.backdrop?.addEventListener('click', () => this.close());

      this.modeSwitch?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-dict-mode]');
        if (!btn) return;
        const nextMode = btn.dataset.dictMode || 'auto';
        this.setMode(nextMode);
        if (this.currentLookup?.data?.query) {
          this.lookup({
            query: this.currentLookup.data.query,
            context: this.currentLookup.context,
            bookId: this.currentLookup.bookId,
            bookTitle: this.currentLookup.bookTitle,
            canHighlightSelection: this.currentLookup.canHighlightSelection,
            modeOverride: nextMode,
          });
        }
      });

      this.searchForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = (this.searchInput?.value || '').trim();
        if (!q) return;
        this.lookup({
          query: q,
          context: '',
          bookId: this.currentLookup?.bookId || '',
          bookTitle: this.currentLookup?.bookTitle || '',
          canHighlightSelection: false,
        });
      });

      this.syncModeUI();
    }

    loadMode() {
      try {
        const saved = localStorage.getItem('paperink_dict_mode_v1');
        if (saved === 'auto' || saved === 'en-vi' || saved === 'vi-zh') return saved;
      } catch (_) {}
      return 'auto';
    }

    setMode(nextMode) {
      if (!['auto', 'en-vi', 'vi-zh'].includes(nextMode)) return;
      this.mode = nextMode;
      try {
        localStorage.setItem('paperink_dict_mode_v1', nextMode);
      } catch (_) {}
      this.syncModeUI();
    }

    syncModeUI(activeLabel = '') {
      this.modeSwitch?.querySelectorAll('[data-dict-mode]').forEach((btn) => {
        const active = btn.dataset.dictMode === this.mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      if (this.titleEl) {
        this.titleEl.textContent = activeLabel ? `Từ điển · ${activeLabel}` : 'Từ điển';
      }
    }

    isOpen() {
      return Boolean(this.sheet && this.sheet.classList.contains('open'));
    }

    close() {
      this.sheet?.classList.remove('open');
      this.backdrop?.classList.remove('open');
      if (this.audioEl) {
        try {
          this.audioEl.pause();
        } catch (_) {}
      }
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch (_) {}
      }
    }

    speak(text, audioUrl, lang = 'en-US') {
      if (audioUrl && lang.startsWith('en')) {
        try {
          if (this.audioEl) this.audioEl.pause();
          this.audioEl = new Audio(audioUrl);
          this.audioEl.play().catch(() => this.speakTTS(text, lang));
          return;
        } catch (_) {}
      }
      this.speakTTS(text, lang);
    }

    speakTTS(text, lang = 'en-US') {
      if (!('speechSynthesis' in window) || !text) return;
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = lang || (/[\u4e00-\u9fff]/.test(text) ? 'zh-CN' : 'en-US');
        utt.rate = utt.lang.startsWith('zh') ? 0.9 : 0.94;
        window.speechSynthesis.speak(utt);
      } catch (_) {}
    }

    async lookup({ query, context = '', bookId = '', bookTitle = '', canHighlightSelection = false, modeOverride = null }) {
      const cleaned = String(query || '').trim();
      if (!cleaned) return;

      const reqMode = modeOverride || this.mode || 'auto';
      const ling = window.PaperInkDictLinguistics;
      const resolved = ling
        ? ling.resolveDictMode(cleaned, reqMode)
        : { mode: 'en-vi', sl: 'en', tl: 'vi', script: 'en', label: 'Anh – Việt' };

      this.sheet?.classList.add('open');
      this.backdrop?.classList.add('open');
      this.syncModeUI(resolved.label);
      if (this.searchInput && document.activeElement !== this.searchInput) {
        this.searchInput.value = cleaned.length <= 64 ? cleaned : '';
      }

      // Show immediate local Idiom / Phrasal Verb / Chengyu hint while network loads!
      const instantExpr = ling?.analyzeExpression ? ling.analyzeExpression(cleaned, resolved.script) : null;
      const instantHintHtml = instantExpr?.isExpression
        ? `<div class="dict-expr-pill ${escHtml(instantExpr.type)}">${escHtml(instantExpr.badge)}</div>`
        : '';

      this.body.innerHTML = `
        <div class="dict-loading">
          ${instantHintHtml}
          <div class="dict-word-row">
            <span class="dict-word">${escHtml(cleaned.length > 52 ? cleaned.slice(0, 52) + '…' : cleaned)}</span>
          </div>
          <p class="muted-text">Đang tra từ điển ${escHtml(resolved.label)} (nghĩa tiếng Việt, ví dụ, collocation &amp; đồng/trái nghĩa)…</p>
        </div>
      `;

      const isShortCacheable = cleaned.length <= 64;
      const localCacheKey = `${resolved.mode}::${cleaned.toLowerCase()}`;
      let data = null;

      // 1) Try IndexedDB cache first (instant & works 100% offline!)
      if (isShortCacheable && window.PaperInkDB) {
        try {
          const cached = await window.PaperInkDB.getDictCache(localCacheKey);
          if (cached && Number(cached.schemaVersion || 0) >= DICT_CLIENT_SCHEMA) {
            data = { ...cached, fromLocalCache: true };
          }
        } catch (_) {}
      }

      // 2) Fetch from local backend if running on PaperInk PC server, otherwise direct browser lookup!
      if (!data) {
        const useLocalApi = Boolean(window.__paperInk?.isOnlineToServer);
        if (useLocalApi) {
          try {
            const prefix = window.__paperInk?.activeServerOrigin
              ? window.__paperInk.activeServerOrigin.replace(/\/+$/, '')
              : '.';
            const res = await fetch(
              `${prefix}/api/dict?q=${encodeURIComponent(cleaned)}&mode=${encodeURIComponent(reqMode)}`
            );
            if (res.ok) data = await res.json();
          } catch (_) {}
        }

        if (!data) {
          try {
            data = await this.lookupDirectClient(cleaned, reqMode);
          } catch (_) {
            data = {
              schemaVersion: DICT_CLIENT_SCHEMA,
              query: cleaned,
              mode: resolved.mode,
              modeLabel: resolved.label,
              sourceLang: resolved.sl,
              targetLang: resolved.tl,
              isSingleWord: !/\s/.test(cleaned),
              expressionInfo: instantExpr,
              offlineError: !instantExpr?.viMeaning,
              viTranslation: instantExpr?.viMeaning || '',
              pinyin: instantExpr?.pinyin || '',
              hanViet: instantExpr?.hanViet || '',
              synonyms: instantExpr?.synonyms || [],
              antonyms: instantExpr?.antonyms || [],
              collocations: instantExpr?.collocations || [],
            };
          }
        }

        if (
          isShortCacheable &&
          data &&
          !data.offlineError &&
          (data.viTranslation || (data.enMeanings && data.enMeanings.length)) &&
          window.PaperInkDB
        ) {
          window.PaperInkDB.setDictCache(localCacheKey, data).catch(() => {});
        }
      }

      if (!data) {
        data = {
          schemaVersion: DICT_CLIENT_SCHEMA,
          query: cleaned,
          mode: resolved.mode,
          modeLabel: resolved.label,
          isSingleWord: !/\s/.test(cleaned),
          expressionInfo: instantExpr,
          offlineError: !instantExpr?.viMeaning,
          viTranslation: instantExpr?.viMeaning || '',
          pinyin: instantExpr?.pinyin || '',
          hanViet: instantExpr?.hanViet || '',
          synonyms: instantExpr?.synonyms || [],
          antonyms: instantExpr?.antonyms || [],
          collocations: instantExpr?.collocations || [],
        };
      }

      this.syncModeUI(data.modeLabel || resolved.label);
      this.currentLookup = { data, context, bookId, bookTitle, canHighlightSelection };
      this.renderResult(data, context, bookId, bookTitle, canHighlightSelection);
    }

    async fetchJsonSafe(url, timeoutMs = 4200) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (!res.ok) return null;
        return await res.json();
      } catch (_) {
        return null;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async fetchGoogleRichClient(text, sl, tl) {
      const posMap = {
        noun: 'Danh từ',
        verb: 'Động từ',
        adjective: 'Tính từ',
        adverb: 'Trạng từ',
        pronoun: 'Đại từ',
        preposition: 'Giới từ',
        conjunction: 'Liên từ',
        interjection: 'Thán từ',
      };
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
        sl
      )}&tl=${encodeURIComponent(tl)}&dt=t&dt=bd&dt=rm&dt=ss&dt=md&dt=ex&q=${encodeURIComponent(text)}`;
      const gData = await this.fetchJsonSafe(url, 4800);
      if (!Array.isArray(gData)) return null;

      let translation = '';
      let targetPinyin = '';
      let sourcePinyin = '';
      if (Array.isArray(gData[0])) {
        const parts = [];
        for (const seg of gData[0]) {
          if (!Array.isArray(seg)) continue;
          if (typeof seg[0] === 'string' && seg[0]) parts.push(seg[0]);
          if (typeof seg[2] === 'string' && seg[2] && !targetPinyin) targetPinyin = seg[2].trim();
          if (typeof seg[3] === 'string' && seg[3] && !sourcePinyin) sourcePinyin = seg[3].trim();
        }
        translation = normalizeNfc(parts.join(''));
      }

      const dictGroups = [];
      if (Array.isArray(gData[1])) {
        for (const grp of gData[1]) {
          if (!Array.isArray(grp) || !grp[0] || !Array.isArray(grp[1])) continue;
          const rawPos = String(grp[0]).toLowerCase();
          dictGroups.push({
            pos: posMap[rawPos] || grp[0],
            posEn: rawPos,
            terms: grp[1].slice(0, 8).map(normalizeNfc).filter(Boolean),
          });
        }
      }

      const sourceSynonyms = [];
      if (Array.isArray(gData[11])) {
        for (const grp of gData[11]) {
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
      if (Array.isArray(gData[12])) {
        for (const grp of gData[12]) {
          if (!Array.isArray(grp) || !Array.isArray(grp[1])) continue;
          const rawPos = String(grp[0] || '').toLowerCase();
          const defs = grp[1]
            .slice(0, 4)
            .map((entry) => ({
              definition: Array.isArray(entry) ? normalizeNfc(entry[0] || '') : '',
              example: Array.isArray(entry) && typeof entry[2] === 'string' ? normalizeNfc(entry[2]) : '',
            }))
            .filter((d) => d.definition);
          if (defs.length) {
            mdMeanings.push({ pos: posMap[rawPos] || grp[0], posEn: rawPos, definitions: defs });
          }
        }
      }

      const examples = [];
      if (Array.isArray(gData[13]) && Array.isArray(gData[13][0])) {
        for (const exItem of gData[13][0].slice(0, 8)) {
          if (Array.isArray(exItem) && typeof exItem[0] === 'string' && exItem[0].trim()) {
            const cleanEx = normalizeNfc(exItem[0].replace(/<\/?b>/gi, '').replace(/<[^>]+>/g, ' '));
            if (cleanEx) examples.push(cleanEx);
          }
        }
      }

      return { translation, targetPinyin, sourcePinyin, dictGroups, sourceSynonyms, mdMeanings, examples: dedupeStrings(examples, '', 8) };
    }

    async batchTranslateLinesClient(lines, sl, tl) {
      const cleanLines = (lines || []).map((s) => String(s || '').replace(/\r?\n/g, ' ').trim()).filter(Boolean);
      if (!cleanLines.length) return [];
      const joined = cleanLines.join('\n');

      const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
        sl
      )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(joined)}`;
      const gtx = await this.fetchJsonSafe(gtxUrl, 4000);
      if (Array.isArray(gtx) && Array.isArray(gtx[0])) {
        const out = gtx[0]
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .split(/\r?\n/)
          .map(normalizeNfc)
          .filter(Boolean);
        if (out.length === cleanLines.length) return out;
      }

      const fbUrl = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
        sl
      )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(joined)}`;
      const fb = await this.fetchJsonSafe(fbUrl, 4000);
      let fbText = '';
      if (Array.isArray(fb)) {
        fbText = typeof fb[0] === 'string' ? fb[0] : Array.isArray(fb[0]) && typeof fb[0][0] === 'string' ? fb[0][0] : '';
      }
      if (fbText) {
        const out = fbText.split(/\r?\n/).map(normalizeNfc).filter(Boolean);
        if (out.length === cleanLines.length) return out;
      }
      return [];
    }

    async translateEnglishSensesClient(selectedSenses) {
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
      const translated = await this.batchTranslateLinesClient(lines, 'en', 'vi');
      if (translated.length !== lines.length) {
        const defOnly = await this.batchTranslateLinesClient(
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

    async fetchDatamuseClient(lemma) {
      const clean = String(lemma || '').toLowerCase().trim();
      if (!clean || !/^[a-z][a-z'-]{1,28}$/.test(clean)) {
        return { synonyms: [], antonyms: [], collocations: [] };
      }
      const q = encodeURIComponent(clean);
      const [synRes, antRes, jjbRes, jjaRes, bgaRes] = await Promise.all([
        this.fetchJsonSafe(`https://api.datamuse.com/words?rel_syn=${q}&max=8`, 3000),
        this.fetchJsonSafe(`https://api.datamuse.com/words?rel_ant=${q}&max=8`, 3000),
        this.fetchJsonSafe(`https://api.datamuse.com/words?rel_jjb=${q}&max=6`, 3000),
        this.fetchJsonSafe(`https://api.datamuse.com/words?rel_jja=${q}&max=6`, 3000),
        this.fetchJsonSafe(`https://api.datamuse.com/words?rel_bga=${q}&max=5`, 3000),
      ]);
      const ling = window.PaperInkDictLinguistics;
      const synonyms = dedupeStrings((synRes || []).map((x) => x?.word), clean, 8);
      const antonyms = dedupeStrings((antRes || []).map((x) => x?.word), clean, 8);
      const curated = ling?.getCuratedWordCollocations ? ling.getCuratedWordCollocations(clean) : [];
      const collocations = ling?.buildCollocationsFromDatamuse
        ? ling.buildCollocationsFromDatamuse(clean, {
            jjb: jjbRes || [],
            jja: jjaRes || [],
            bga: bgaRes || [],
            curated,
          })
        : curated;
      return { synonyms, antonyms, collocations };
    }

    async lookupDirectClient(query, requestedMode = 'auto') {
      const ling = window.PaperInkDictLinguistics;
      const resolved = ling
        ? ling.resolveDictMode(query, requestedMode)
        : { mode: 'en-vi', sl: 'en', tl: 'vi', script: 'en', label: 'Anh – Việt' };
      const expressionInfo = ling?.analyzeExpression ? ling.analyzeExpression(query, resolved.script) : null;
      const isSingleEnWord = resolved.script === 'en' && /^[a-zA-Z'-]+$/.test(query) && query.length <= 36;
      const isSingleToken = !/\s/.test(query) && query.length <= 36;

      if (resolved.mode === 'en-vi') {
        const posMap = {
          noun: 'Danh từ',
          verb: 'Động từ',
          adjective: 'Tính từ',
          adverb: 'Trạng từ',
          pronoun: 'Đại từ',
          preposition: 'Giới từ',
          conjunction: 'Liên từ',
          interjection: 'Thán từ',
        };
        const baseCand = ling?.lemmatizeEnglishVerb
          ? ling.lemmatizeEnglishVerb(query)[0] || query.toLowerCase()
          : query.toLowerCase();

        const [gRes, enData, dmRes] = await Promise.all([
          this.fetchGoogleRichClient(query, 'en', 'vi'),
          isSingleEnWord
            ? this.fetchJsonSafe(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(baseCand)}`, 3400)
            : Promise.resolve(null),
          isSingleEnWord ? this.fetchDatamuseClient(baseCand) : Promise.resolve(null),
        ]);

        let phonetic = '';
        let audio = '';
        let lemma = isSingleEnWord ? baseCand : expressionInfo?.canonical || query;
        const enMeanings = [];
        const enSyns = [];
        const enAnts = [];
        if (Array.isArray(enData) && enData[0]) {
          const entry = enData[0];
          lemma = entry.word || lemma;
          phonetic = entry.phonetic || '';
          for (const p of entry.phonetics || []) {
            if (!phonetic && p.text) phonetic = p.text;
            if (!audio && p.audio) audio = p.audio;
          }
          for (const m of (entry.meanings || []).slice(0, 4)) {
            if (Array.isArray(m.synonyms)) enSyns.push(...m.synonyms);
            if (Array.isArray(m.antonyms)) enAnts.push(...m.antonyms);
            enMeanings.push({
              pos: posMap[(m.partOfSpeech || '').toLowerCase()] || m.partOfSpeech || '',
              posEn: m.partOfSpeech || '',
              definitions: (m.definitions || []).slice(0, 3).map((d) => {
                if (Array.isArray(d.synonyms)) enSyns.push(...d.synonyms);
                if (Array.isArray(d.antonyms)) enAnts.push(...d.antonyms);
                return { definition: d.definition || '', example: d.example || '' };
              }),
            });
          }
        }

        const curatedCollocs = isSingleEnWord && ling?.getCuratedWordCollocations ? ling.getCuratedWordCollocations(lemma) : [];
        const synonyms = dedupeStrings(
          [...(expressionInfo?.synonyms || []), ...enSyns, ...(dmRes?.synonyms || []), ...(gRes?.sourceSynonyms || [])],
          lemma,
          8
        );
        const antonyms = dedupeStrings([...(expressionInfo?.antonyms || []), ...enAnts, ...(dmRes?.antonyms || [])], lemma, 8);
        const collocations = dedupeStrings(
          [...(expressionInfo?.collocations || []), ...curatedCollocs, ...(dmRes?.collocations || [])],
          query,
          8
        );
        const viTranslation = expressionInfo?.viMeaning || gRes?.translation || '';

        if (!viTranslation && !enMeanings.length && !(gRes?.dictGroups?.length)) {
          return {
            schemaVersion: DICT_CLIENT_SCHEMA,
            query,
            mode: resolved.mode,
            modeLabel: resolved.label,
            sourceLang: 'en',
            targetLang: 'vi',
            isSingleWord: isSingleEnWord,
            expressionInfo,
            offlineError: true,
          };
        }

        const selectedEnSenses = ling?.selectTopEnglishSenses
          ? ling.selectTopEnglishSenses(
              enMeanings,
              gRes?.mdMeanings || [],
              gRes?.examples || [],
              expressionInfo?.isExpression && expressionInfo?.viMeaning ? 4 : 5
            )
          : [];
        const translatedSenses = selectedEnSenses.length
          ? await this.translateEnglishSensesClient(selectedEnSenses)
          : [];
        const literalTrans =
          expressionInfo?.viMeaning && gRes?.translation && gRes.translation.toLowerCase() !== expressionInfo.viMeaning.toLowerCase()
            ? gRes.translation
            : '';
        const structuredSenses = ling?.buildStructuredSenses
          ? ling.buildStructuredSenses({
              expressionInfo,
              viTranslation,
              literalTranslation: literalTrans,
              viDict: gRes?.dictGroups || [],
              enMeanings,
              examples: gRes?.examples || [],
              senses: translatedSenses,
            })
          : translatedSenses;

        return {
          schemaVersion: DICT_CLIENT_SCHEMA,
          query,
          lemma,
          mode: resolved.mode,
          modeLabel: resolved.label,
          sourceLang: 'en',
          targetLang: 'vi',
          isSingleWord: isSingleEnWord,
          expressionInfo,
          phonetic,
          audio,
          viTranslation,
          literalTranslation: literalTrans,
          viDict: gRes?.dictGroups || [],
          enMeanings,
          examples: gRes?.examples || [],
          senses: structuredSenses,
          synonyms,
          antonyms,
          collocations,
        };
      }

      // Việt <-> Trung (vi-zh / zh-vi) direct client fallback
      const isViZh = resolved.mode === 'vi-zh';
      const isZhVi = resolved.mode === 'zh-vi';
      const [mainRes, pivotEn] = await Promise.all([
        this.fetchGoogleRichClient(query, resolved.sl, resolved.tl),
        query.length <= 28 ? this.fetchGoogleRichClient(query, resolved.sl, 'en') : Promise.resolve(null),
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

      const pivotRaw = String(pivotEn?.translation || '').trim().toLowerCase().replace(/^to\s+/, '');
      if (/^[a-z][a-z'-]{1,24}$/.test(pivotRaw) && (synonyms.length < 3 || antonyms.length < 2 || collocations.length < 3)) {
        const dm = await this.fetchDatamuseClient(pivotRaw);
        const wantSyn = synonyms.length < 4 ? dm.synonyms.slice(0, 5) : [];
        const wantAnt = antonyms.length < 4 ? dm.antonyms.slice(0, 4) : [];
        const wantCol = collocations.length < 4 ? dm.collocations.slice(0, 5) : [];
        const batchIn = [...wantSyn, ...wantAnt, ...wantCol];
        if (batchIn.length > 0) {
          const batchRes = await this.fetchGoogleRichClient(batchIn.join('\n'), 'en', 'zh-CN');
          const lines = (batchRes?.translation || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          const sLen = wantSyn.length;
          const aLen = wantAnt.length;
          if (lines.length >= sLen + aLen) {
            synonyms = dedupeStrings([...synonyms, ...lines.slice(0, sLen)], isZhVi ? query : mainRes?.translation || query, 8);
            antonyms = dedupeStrings([...antonyms, ...lines.slice(sLen, sLen + aLen)], isZhVi ? query : mainRes?.translation || query, 6);
            collocations = dedupeStrings([...collocations, ...lines.slice(sLen + aLen)], isZhVi ? query : mainRes?.translation || query, 6);
          }
        }
      }

      const mainTranslation = isZhVi && expressionInfo?.viMeaning ? expressionInfo.viMeaning : mainRes?.translation || '';
      if (!mainTranslation && !(mainRes?.dictGroups?.length) && !expressionInfo?.viMeaning) {
        return {
          schemaVersion: DICT_CLIENT_SCHEMA,
          query,
          mode: resolved.mode,
          modeLabel: resolved.label,
          sourceLang: resolved.sl,
          targetLang: resolved.tl,
          isSingleWord: isSingleToken,
          expressionInfo,
          offlineError: true,
        };
      }

      const structuredSenses = ling?.buildStructuredSenses
        ? ling.buildStructuredSenses({
            expressionInfo,
            viTranslation: mainTranslation,
            viDict: mainRes?.dictGroups || [],
            examples: mainRes?.examples || [],
          })
        : [];

      return {
        schemaVersion: DICT_CLIENT_SCHEMA,
        query,
        lemma: expressionInfo?.canonical || query,
        mode: resolved.mode,
        modeLabel: resolved.label,
        sourceLang: resolved.sl,
        targetLang: resolved.tl,
        isSingleWord: isSingleToken,
        expressionInfo,
        pinyin,
        hanViet,
        phonetic: pinyin,
        audio: '',
        viTranslation: mainTranslation,
        viDict: mainRes?.dictGroups || [],
        enMeanings: [],
        examples: mainRes?.examples || [],
        senses: structuredSenses,
        synonyms,
        antonyms,
        collocations,
      };
    }

    renderResult(data, context, bookId, bookTitle, canHighlightSelection = false) {
      const word = data.query || '';
      const alreadySaved = this.isWordSaved ? this.isWordSaved(word) : false;
      const isViZh = data.mode === 'vi-zh';
      const isZhVi = data.mode === 'zh-vi';
      const speakLang = isZhVi ? 'zh-CN' : isViZh ? 'zh-CN' : 'en-US';
      const speakText = isViZh ? data.viTranslation || word : word;

      if (data.offlineError) {
        this.body.innerHTML = `
          <div class="dict-header-block">
            <div class="dict-word-row">
              <span class="dict-word">${escHtml(word)}</span>
              <button class="icon-chip" id="dict-speak-btn" title="Phát âm">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
              </button>
            </div>
          </div>
          <div class="dict-offline-box">
            <p><strong>Đang ngoại tuyến</strong> — từ này chưa có trong bộ nhớ đệm offline.</p>
            <p class="muted-text">Các từ đã tra trước đó luôn xem lại được khi mất mạng. Bạn có thể lưu từ này vào sổ từ vựng để tra sau.</p>
            <button class="apple-pill-btn secondary" id="dict-save-btn" type="button">${alreadySaved ? 'Đã lưu vào Sổ từ vựng' : 'Lưu từ để tra sau'}</button>
          </div>
        `;
        this.wireActions(data, context, bookId, bookTitle, speakText, speakLang);
        return;
      }

      // 1. Compact Idiom / Phrasal Verb / Chengyu classification pill (example lives inside Sense #1)
      const expr = data.expressionInfo || null;
      let exprBannerHtml = '';
      if (expr && (expr.isExpression || expr.separableNote)) {
        const showCanonical =
          expr.canonical && expr.canonical.toLowerCase() !== word.toLowerCase();
        const typeClass = expr.isExpression ? expr.type || 'idiom' : 'ordinary';
        exprBannerHtml = `
          <div class="dict-expr-card ${escHtml(typeClass)}">
            <div class="dict-expr-top">
              <span class="dict-expr-pill ${escHtml(typeClass)}">${escHtml(expr.badge)}</span>
              ${showCanonical ? `<span class="dict-expr-canon">Gốc: <strong>${escHtml(expr.canonical)}</strong></span>` : ''}
            </div>
            ${expr.separableNote ? `<div class="dict-expr-note">${escHtml(expr.separableNote)}</div>` : ''}
            ${expr.literalNote ? `<div class="dict-expr-note">${escHtml(expr.literalNote)}</div>` : ''}
          </div>
        `;
      }

      // 2. Numbered Vietnamese meanings with paired examples:
      //    1. Nghĩa tiếng Việt 1 + ví dụ
      //    2. Nghĩa tiếng Việt 2 + ví dụ
      const ling = window.PaperInkDictLinguistics;
      const structuredSenses = ling?.buildStructuredSenses
        ? ling.buildStructuredSenses(data, { maxSenses: 5 })
        : Array.isArray(data.senses)
        ? data.senses
        : [];

      const quickGlossVi =
        !isViZh && data.viTranslation
          ? normalizeNfc(data.viTranslation)
          : '';
      const firstSenseText = structuredSenses[0]?.viMeaning || '';
      const showQuickGloss =
        Boolean(quickGlossVi) &&
        structuredSenses.length > 0 &&
        quickGlossVi.toLowerCase() !== firstSenseText.toLowerCase() &&
        !firstSenseText.toLowerCase().startsWith(quickGlossVi.toLowerCase());

      const sensesHtml = structuredSenses.length
        ? `
          <div class="dict-senses-section" data-dict-section="meanings">
            <div class="dict-section-kicker">Nghĩa tiếng Việt &amp; Ví dụ</div>
            ${
              showQuickGloss
                ? `<div class="dict-quick-gloss"><span class="dict-quick-gloss-lbl">Nghĩa nhanh:</span> <strong>${escHtml(quickGlossVi)}</strong></div>`
                : ''
            }
            <ol class="dict-sense-list">
              ${structuredSenses
                .map(
                  (s, i) => `
                  <li class="dict-sense-item">
                    <span class="dict-sense-num tabular">${s.index || i + 1}.</span>
                    <div class="dict-sense-body">
                      <div class="dict-sense-vi-line">
                        ${s.pos ? `<span class="dict-pos-tag dict-sense-pos">${escHtml(s.pos)}</span>` : ''}
                        <span class="dict-sense-vi">${escHtml(s.viMeaning || s.enDefinition)}</span>
                      </div>
                      ${
                        s.viMeaning && s.enDefinition
                          ? `<div class="dict-sense-en-sub">${escHtml(s.enDefinition)}</div>`
                          : ''
                      }
                      ${
                        s.example
                          ? `<div class="dict-sense-ex-block">
                               <div class="dict-sense-ex"><span class="dict-ex-lbl">Ví dụ:</span> “${escHtml(s.example)}”</div>
                               ${s.exampleVi ? `<div class="dict-sense-ex-vi">→ ${escHtml(s.exampleVi)}</div>` : ''}
                             </div>`
                          : ''
                      }
                    </div>
                  </li>
                `
                )
                .join('')}
            </ol>
          </div>
        `
        : '';

      // 3. Collocations section (STRICTLY AFTER numbered meanings & BEFORE Synonyms/Antonyms)
      const collocs = Array.isArray(data.collocations) ? data.collocations.filter(Boolean) : [];
      const collocHtml = collocs.length
        ? `
          <div class="dict-colloc-section" data-dict-section="collocations">
            <div class="dict-section-kicker">Collocation · Cụm từ thường đi kèm</div>
            <div class="dict-chip-row">${collocs
              .map((c) => `<button class="dict-chip colloc" type="button" data-dict-jump="${escHtml(c)}">${escHtml(c)}</button>`)
              .join('')}</div>
          </div>
        `
        : '';

      // 4. Synonyms & Antonyms section (STRICTLY AFTER Collocations)
      const syns = Array.isArray(data.synonyms) ? data.synonyms.filter(Boolean) : [];
      const ants = Array.isArray(data.antonyms) ? data.antonyms.filter(Boolean) : [];
      const synAntHtml =
        syns.length || ants.length
          ? `
          <div class="dict-lex-section" data-dict-section="syn-ant">
            <div class="dict-section-kicker">Từ đồng nghĩa · Từ trái nghĩa</div>
            ${
              syns.length
                ? `<div class="dict-lex-group">
                     <span class="dict-lex-label syn">Đồng nghĩa</span>
                     <div class="dict-chip-row">${syns
                       .map((w) => `<button class="dict-chip syn" type="button" data-dict-jump="${escHtml(w)}">${escHtml(w)}</button>`)
                       .join('')}</div>
                   </div>`
                : ''
            }
            ${
              ants.length
                ? `<div class="dict-lex-group">
                     <span class="dict-lex-label ant">Trái nghĩa</span>
                     <div class="dict-chip-row">${ants
                       .map((w) => `<button class="dict-chip ant" type="button" data-dict-jump="${escHtml(w)}">${escHtml(w)}</button>`)
                       .join('')}</div>
                   </div>`
                : ''
            }
          </div>
        `
          : '';

      const isPhrase = !data.isSingleWord;
      const phoneticLine = isViZh
        ? ''
        : [data.phonetic || data.pinyin || '', data.hanViet ? `Hán–Việt: ${data.hanViet}` : ''].filter(Boolean).join(' · ');

      const mainCardHtml =
        isViZh && data.viTranslation
          ? `<div class="dict-vi-main dict-zh-result">
               <div class="dict-zh-main-row">
                 <span class="dict-zh-hanzi">${escHtml(data.viTranslation)}</span>
                 ${data.pinyin ? `<span class="dict-zh-pinyin">${escHtml(data.pinyin)}</span>` : ''}
               </div>
             </div>`
          : !sensesHtml && data.viTranslation
          ? `<div class="dict-vi-main">
               <div>${escHtml(data.viTranslation)}</div>
               ${data.literalTranslation ? `<div class="dict-literal-sub">Dịch sát chữ: ${escHtml(data.literalTranslation)}</div>` : ''}
             </div>`
          : '';

      this.body.innerHTML = `
        <div class="dict-header-block">
          <div class="dict-word-row">
            <div>
              <span class="dict-word ${isPhrase ? 'dict-phrase' : ''} ${isZhVi ? 'dict-word-zh' : ''}">${escHtml(word)}</span>
              ${
                data.lemma && data.lemma.toLowerCase() !== word.toLowerCase()
                  ? `<span class="dict-lemma">(${escHtml(data.lemma)})</span>`
                  : ''
              }
            </div>
            <div class="dict-head-actions">
              ${
                canHighlightSelection && this.onHighlightSelection
                  ? `<button class="icon-chip small" id="dict-hl-btn" type="button" title="Tô sáng đoạn đang chọn">
                       <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l-6 6v3h9l3-3"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>
                     </button>`
                  : ''
              }
              <button class="icon-chip" id="dict-speak-btn" type="button" title="${isViZh || isZhVi ? 'Phát âm tiếng Trung' : 'Phát âm tiếng Anh'}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>
              </button>
              <button class="icon-chip ${alreadySaved ? 'active' : ''}" id="dict-save-btn" type="button" title="Lưu vào Sổ từ vựng">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="${alreadySaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
              </button>
            </div>
          </div>
          ${phoneticLine ? `<div class="dict-phonetic">${escHtml(phoneticLine)}</div>` : ''}
        </div>

        ${exprBannerHtml}
        ${mainCardHtml}
        ${sensesHtml}
        ${collocHtml}
        ${synAntHtml}

        ${
          context
            ? `<div class="dict-context"><span>Ngữ cảnh:</span> ${escHtml(context)}</div>`
            : ''
        }
      `;

      this.wireActions(data, context, bookId, bookTitle, speakText, speakLang);
    }

    wireActions(data, context, bookId, bookTitle, speakText = data.query, speakLang = 'en-US') {
      const speakBtn = document.getElementById('dict-speak-btn');
      const saveBtn = document.getElementById('dict-save-btn');
      const hlBtn = document.getElementById('dict-hl-btn');

      speakBtn?.addEventListener('click', () => {
        this.speak(speakText, data.audio, speakLang);
      });

      hlBtn?.addEventListener('click', () => {
        this.close();
        this.onHighlightSelection?.();
      });

      this.body.querySelectorAll('[data-dict-jump]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const nextQ = chip.dataset.dictJump;
          if (!nextQ) return;
          this.lookup({
            query: nextQ,
            context: '',
            bookId,
            bookTitle,
            canHighlightSelection: false,
          });
        });
      });

      saveBtn?.addEventListener('click', () => {
        if (!this.onSaveVocab) return;
        const firstEnDef = data.enMeanings?.[0]?.definitions?.[0]?.definition || data.expressionInfo?.literalNote || '';
        const meaning =
          data.mode === 'vi-zh'
            ? `${data.viTranslation || ''}${data.pinyin ? ` (${data.pinyin})` : ''}`.trim()
            : data.viTranslation ||
              (data.viDict?.[0]?.terms || []).slice(0, 3).join(', ') ||
              '(Chưa có nghĩa — tra lại khi online)';
        const saved = this.onSaveVocab({
          word: data.query,
          lemma: data.lemma || data.query,
          phonetic: data.phonetic || data.pinyin || '',
          viMeaning: meaning,
          enDef: firstEnDef,
          context: context || '',
          bookId,
          bookTitle,
        });
        if (saved) {
          saveBtn.classList.add('active');
          saveBtn.setAttribute('aria-pressed', 'true');
          if (saveBtn.tagName === 'BUTTON' && !saveBtn.querySelector('svg')) {
            saveBtn.textContent = 'Đã lưu vào Sổ từ vựng';
          } else {
            const poly = saveBtn.querySelector('polygon');
            if (poly) poly.setAttribute('fill', 'currentColor');
          }
        }
      });
    }
  }

  window.PaperInkDictUI = DictionaryUI;
})();
