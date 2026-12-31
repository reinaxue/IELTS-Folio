  // =========================================================================
  // 09-command-palette.js · Global Instant Lookup & Command Palette (Ctrl+K)
  // Zero-latency (<30ms) search across Vocab (+Morphology/Derivatives),
  // Notes, Knowledge/Tips & Quick Workflow Commands.
  // =========================================================================
  const CMDP_MOD_META = {
    listening: { icon: '🎧', short: '听力', name: '听力 Listening' },
    reading: { icon: '📖', short: '阅读', name: '阅读 Reading' },
    writing: { icon: '✍️', short: '写作', name: '写作 Writing' },
    speaking: { icon: '🗣️', short: '口语', name: '口语 Speaking' }
  };

  const cmdpState = {
    open: false,
    scope: 'all', // 'all' | 'vocab' | 'notes' | 'commands' | 'dict' | 'visuals'
    query: '',
    activeIdx: 0,
    items: [],
    prevFocusEl: null,
    vocabCacheSig: '',
    vocabCache: [],
    dictActiveIdx: 0,
    dictResults: [],
    dictSelectedMod: '',
    dictHistory: [],
    dictSearchSeq: 0,
    dictLoading: false,
    visualFilter: 'all',
    visualOnlyMyVocab: false,
    visualActiveGroupId: '',
    visualActiveWord: '',
    visualPageLimit: 36,
    visualSearchSeq: 0
  };

  // =========================================================================
  // V21 Offline Sharded Dictionary Runtime (Zero-CORS <script> loader +
  // Bidirectional EN<->CN / Inflection->Lemma / Phrase & Idiom Engine)
  // =========================================================================
  const dictState = {
    manifest: null,
    manifestLoaded: false,
    manifestFailed: false,
    mounted: false,
    letters: Object.create(null), // letter -> { wordLow: [ipa, enDef, cnDef, tagsCsv, exchangeStr, displayWord?] }
    cnIndex: null,                // { cnTerm: [enWord1, enWord2, ...] }
    phrases: null,                // raw array: [[phrase, tagLabel, cnDef, enDef, example, source], ...]
    phrasesIdx: null,             // pre-normalized array for instant search
    promises: Object.create(null),
    failed: Object.create(null)
  };

  const DICT_IRREG_LEMMAS_EXTRAS = {
    am: 'be',
    is: 'be',
    are: 'be',
    does: 'do',
    has: 'have',
    studies: 'study',
    studied: 'study'
  };

  let _dictIrregLemmasCache = null;

  function getDictIrregLemmas() {
    if (_dictIrregLemmasCache) return _dictIrregLemmasCache;
    const map = Object.create(null);
    const add = (form, base) => {
      const f = String(form || '').trim().toLowerCase();
      const b = String(base || '').trim().toLowerCase();
      if (f && b && f !== b && /^[a-z]+$/.test(f) && !map[f]) {
        map[f] = b;
      }
    };

    if (typeof WF_ADJ_IRREG !== 'undefined' && WF_ADJ_IRREG && typeof WF_ADJ_IRREG === 'object') {
      Object.keys(WF_ADJ_IRREG).forEach(base => {
        if (base === 'well' || base === 'ill' || base === 'many') return;
        String(WF_ADJ_IRREG[base] || '').split(/[·/]/).forEach(f => add(f, base));
      });
    }

    const pluralMaps = [
      typeof VOCAB_IRREG_PL !== 'undefined' ? VOCAB_IRREG_PL : null,
      typeof WF_NOUN_IRREG_PL !== 'undefined' ? WF_NOUN_IRREG_PL : null
    ];
    for (let mi = 0; mi < pluralMaps.length; mi++) {
      const pMap = pluralMaps[mi];
      if (!pMap || typeof pMap !== 'object') continue;
      Object.keys(pMap).forEach(base => {
        String(pMap[base] || '').split('/').forEach(f => add(f, base));
      });
    }

    if (typeof WF_IRREG_VERBS_RAW === 'string' && WF_IRREG_VERBS_RAW) {
      const rows = WF_IRREG_VERBS_RAW.split('|');
      for (let i = 0; i < rows.length; i++) {
        const seg = rows[i].split(':');
        if (seg.length !== 3) continue;
        const base = seg[0];
        String(seg[1] || '').split('/').forEach(f => add(f, base));
        String(seg[2] || '').split('/').forEach(f => add(f, base));
      }
    }

    Object.keys(DICT_IRREG_LEMMAS_EXTRAS).forEach(k => {
      map[k] = DICT_IRREG_LEMMAS_EXTRAS[k];
    });
    _dictIrregLemmasCache = map;
    return map;
  }

  const DICT_EXCHANGE_LABELS = {
    p: '过去式',
    d: '过去分词',
    i: '现在分词',
    '3': '三单',
    s: '复数',
    r: '比较级',
    t: '最高级',
    '0': '原形'
  };

  function buildDictPhrasesIndex(arr) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const it = arr[i];
      if (!Array.isArray(it) || !it[0]) continue;
      const phrase = String(it[0]).trim();
      if (!phrase) continue;
      const phraseLow = phrase.toLowerCase();
      const tagLabel = String(it[1] || '').trim();
      const cnDef = String(it[2] || '').trim();
      const enDef = String(it[3] || '').trim();
      const example = String(it[4] || '').trim();
      const source = String(it[5] || '').trim();
      const tokens = phraseLow.replace(/[^a-z0-9'\s-]/g, ' ').split(/\s+/).filter(Boolean);
      out.push({
        phrase,
        phraseLow,
        tagLabel,
        cnDef,
        cnLow: cnDef.toLowerCase(),
        enDef,
        enLow: enDef.toLowerCase(),
        example,
        source,
        tokens
      });
    }
    return out;
  }

  function registerDictCallbacks() {
    const g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
    if (!g) return;
    if (g.__IELTS_DICT_MANIFEST__ && !dictState.manifest) {
      dictState.manifest = g.__IELTS_DICT_MANIFEST__;
      dictState.manifestLoaded = true;
      dictState.mounted = true;
    }
    g.__IELTS_DICT_LOAD__ = function onIeltsDictLoad(letter, mapObj) {
      const ch = String(letter || '').trim().toLowerCase();
      if (!ch || !mapObj || typeof mapObj !== 'object') return;
      dictState.letters[ch] = mapObj;
      dictState.mounted = true;
      dictState.manifestFailed = false;
    };
    g.__IELTS_DICT_CN__ = function onIeltsDictCn(cnIndexObj) {
      if (!cnIndexObj || typeof cnIndexObj !== 'object') return;
      dictState.cnIndex = cnIndexObj;
      dictState.mounted = true;
      dictState.manifestFailed = false;
    };
    g.__IELTS_DICT_PHRASES__ = function onIeltsDictPhrases(phrasesArr) {
      if (!Array.isArray(phrasesArr)) return;
      dictState.phrases = phrasesArr;
      dictState.phrasesIdx = buildDictPhrasesIndex(phrasesArr);
      dictState.mounted = true;
      dictState.manifestFailed = false;
    };
  }
  registerDictCallbacks();

  function loadDictShardScript(relPath, checkReadyFn) {
    if (typeof checkReadyFn === 'function' && checkReadyFn()) {
      return Promise.resolve(true);
    }
    if (dictState.failed[relPath]) {
      return Promise.resolve(false);
    }
    if (dictState.promises[relPath]) {
      return dictState.promises[relPath];
    }
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return Promise.resolve(false);
    }
    const parent = document.head || document.body || document.documentElement;
    if (!parent || typeof parent.appendChild !== 'function') {
      return Promise.resolve(false);
    }

    const p = new Promise(resolve => {
      let settled = false;
      let timer = null;
      const done = ok => {
        if (settled) return;
        settled = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (!ok) dictState.failed[relPath] = true;
        delete dictState.promises[relPath];
        resolve(Boolean(ok));
      };
      timer = setTimeout(() => done(typeof checkReadyFn === 'function' ? checkReadyFn() : false), 6000);
      try {
        const sc = document.createElement('script');
        sc.async = true;
        sc.src = `./dict/${relPath}`;
        sc.onload = () => {
          if (sc.parentNode) {
            try { sc.parentNode.removeChild(sc); } catch (_) {}
          }
          const ok = typeof checkReadyFn === 'function' ? checkReadyFn() : true;
          done(ok);
        };
        sc.onerror = () => {
          if (sc.parentNode) {
            try { sc.parentNode.removeChild(sc); } catch (_) {}
          }
          done(false);
        };
        parent.appendChild(sc);
      } catch (e) {
        done(false);
      }
    });
    dictState.promises[relPath] = p;
    return p;
  }

  function ensureDictManifest() {
    const g = typeof window !== 'undefined' ? window : globalThis;
    if (g && g.__IELTS_DICT_MANIFEST__) {
      dictState.manifest = g.__IELTS_DICT_MANIFEST__;
      dictState.manifestLoaded = true;
      dictState.mounted = true;
      return Promise.resolve(dictState.manifest);
    }
    if (dictState.mounted) return Promise.resolve(dictState.manifest);
    if (dictState.manifestFailed) return Promise.resolve(null);
    return loadDictShardScript('manifest.js', () => Boolean(g && g.__IELTS_DICT_MANIFEST__)).then(ok => {
      if (ok && g && g.__IELTS_DICT_MANIFEST__) {
        dictState.manifest = g.__IELTS_DICT_MANIFEST__;
        dictState.manifestLoaded = true;
        dictState.mounted = true;
        return dictState.manifest;
      }
      if (!dictState.mounted) dictState.manifestFailed = true;
      return null;
    });
  }

  function ensureDictLetter(letter) {
    const ch = String(letter || '').trim().toLowerCase();
    if (!(/^[a-z]$/.test(ch) || ch === 'other')) return Promise.resolve(null);
    if (dictState.letters[ch]) return Promise.resolve(dictState.letters[ch]);
    if (dictState.manifestFailed && !dictState.mounted) return Promise.resolve(null);
    if (dictState.manifest && Array.isArray(dictState.manifest.letters) && dictState.manifest.letters.length) {
      const hasL = dictState.manifest.letters.some(x => String(x || '').toLowerCase() === ch);
      if (!hasL) return Promise.resolve(null);
    }
    return loadDictShardScript(`${ch}.js`, () => Boolean(dictState.letters[ch])).then(ok => (ok ? dictState.letters[ch] : null));
  }

  function ensureDictCn() {
    if (dictState.cnIndex) return Promise.resolve(dictState.cnIndex);
    if (dictState.manifestFailed && !dictState.mounted) return Promise.resolve(null);
    if (dictState.manifest && dictState.manifest.hasCn === false) return Promise.resolve(null);
    return loadDictShardScript('cn.js', () => Boolean(dictState.cnIndex)).then(ok => (ok ? dictState.cnIndex : null));
  }

  function ensureDictPhrases() {
    if (dictState.phrasesIdx) return Promise.resolve(dictState.phrasesIdx);
    if (dictState.manifestFailed && !dictState.mounted) return Promise.resolve(null);
    return loadDictShardScript('phrases.js', () => Boolean(dictState.phrasesIdx)).then(ok => (ok ? dictState.phrasesIdx : null));
  }

  function resetFailedShards(opts) {
    dictState.failed = Object.create(null);
    dictState.manifestFailed = false;
    if (typeof resetVisualLexiconFailed === 'function') resetVisualLexiconFailed();
    if (opts && opts.refreshOpen && cmdpState.open && (cmdpState.scope === 'dict' || cmdpState.scope === 'visuals')) {
      try { renderCommandPaletteResults(); } catch (e) {}
    }
    return true;
  }

  function resetDictFailedShards(opts) {
    return resetFailedShards(opts);
  }

  function isStrictExamActive() {
    if (typeof window !== 'undefined' && window.__CD_IELTS_STRICT_ACTIVE__) return true;
    try {
      if (typeof window !== 'undefined' && typeof window.getCdIeltsViewSnapshot === 'function') {
        const snap = window.getCdIeltsViewSnapshot();
        if (snap && snap.activeSession) {
          if (snap.activeSession.submitted) return false;
          if (snap.activeSession.strictMode === true || snap.activeSession.mode === 'exam') {
            return true;
          }
          return false;
        }
      }
    } catch (e) {}
    if (typeof examState !== 'undefined' && examState && examState.active && examState.mode !== 'practice' && examState.mode !== 'review') {
      return true;
    }
    if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      const ov = typeof document.getElementById === 'function' ? document.getElementById('cd-exam-overlay') : null;
      const hasSubmitBtn = Boolean(
        (ov && typeof ov.querySelector === 'function' && ov.querySelector('#cd-btn-submit')) ||
        (typeof document.getElementById === 'function' && document.getElementById('cd-btn-submit')) ||
        document.querySelector('#cd-btn-submit')
      );
      if (hasSubmitBtn) {
        if (document.querySelector('.cd-exam-root.is-strict')) return true;
        if (ov && typeof ov.querySelector === 'function' && ov.querySelector('.cd-mode-tag:not(.is-practice)')) {
          return true;
        }
      }
    }
    return false;
  }

  function parseDictExchange(exchangeStr) {
    const raw = String(exchangeStr || '').trim();
    const forms = [];
    let lemma = '';
    let formCode = '';
    if (!raw) return { lemma, formCode, forms };
    const seen = new Set();
    raw.split('/').forEach(part => {
      const idx = part.indexOf(':');
      if (idx <= 0) return;
      const code = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (!val) return;
      if (code === '0') {
        lemma = val;
      } else if (code === '1') {
        formCode = val;
      } else if (DICT_EXCHANGE_LABELS[code]) {
        const k = `${code}:${val.toLowerCase()}`;
        if (!seen.has(k)) {
          seen.add(k);
          forms.push({ code, tag: DICT_EXCHANGE_LABELS[code], form: val });
        }
      }
    });
    return { lemma, formCode, forms };
  }

  function parseDictTags(tagsCsv) {
    const raw = String(tagsCsv || '').trim();
    if (!raw) return [];
    const tokens = raw.split(/[\s,;|]+/).map(t => t.trim()).filter(Boolean);
    const pills = [];
    const seen = new Set();
    const pushPill = (label, cls) => {
      if (!label || seen.has(label)) return;
      seen.add(label);
      pills.push({ label, cls });
    };
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const low = t.toLowerCase();
      if (low === 'ox3' || low === 'ox3000' || low === 'oxford' || low === 'oxford3000' || low === 'ox') {
        pushPill('Oxford 3000', 'is-ox');
      } else if (/^(?:c|collins)[:_-]?([1-5])$/.test(low)) {
        const m = low.match(/([1-5])$/);
        const n = m ? Number(m[1]) : 0;
        if (n >= 1) pushPill(`Collins ${'★'.repeat(n)}`, 'is-collins');
      } else if (low === 'ielts') {
        pushPill('IELTS', 'is-ielts');
      } else if (low === 'toefl') {
        pushPill('TOEFL', 'is-toefl');
      } else if (low === 'gre') {
        pushPill('GRE', 'is-gre');
      } else if (low === 'cet6') {
        pushPill('CET-6', 'is-exam');
      } else if (low === 'cet4') {
        pushPill('CET-4', 'is-exam');
      } else if (low === 'ky') {
        pushPill('考研', 'is-exam');
      } else if (low === 'gk') {
        pushPill('高考', 'is-exam');
      } else if (low === 'zk') {
        pushPill('中考', 'is-exam');
      } else if (!/^(?:bnc|frq|pos)[:_-]?/i.test(low) && t.length <= 18 && !/^\d+$/.test(t)) {
        pushPill(t, 'is-tag');
      }
    }
    return pills.slice(0, 6);
  }

  function getInflectionLemmaCandidates(wordLow) {
    const w = String(wordLow || '').trim().toLowerCase();
    const cands = [];
    const add = c => {
      const s = String(c || '').trim().toLowerCase();
      if (s && s !== w && /^[a-z][a-z'-]*$/.test(s) && !cands.includes(s)) cands.push(s);
    };
    if (!w) return cands;
    const irregMap = getDictIrregLemmas();
    if (irregMap[w]) add(irregMap[w]);
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV && UK_US_EQUIV[w]) add(UK_US_EQUIV[w]);
    if (typeof lemmatizeSingleWord === 'function') {
      const lem = lemmatizeSingleWord(w);
      if (lem && lem !== w) {
        add(lem);
        if (!lem.endsWith('e')) add(lem + 'e');
        if (irregMap[lem]) add(irregMap[lem]);
      }
    }
    if (w.length >= 5 && w.endsWith('ies')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ied')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ier')) add(w.slice(0, -3) + 'y');
    if (w.length >= 6 && w.endsWith('iest')) add(w.slice(0, -4) + 'y');
    if (w.length >= 5 && w.endsWith('ves')) {
      add(w.slice(0, -3) + 'f');
      add(w.slice(0, -3) + 'fe');
    }
    if (w.length >= 5 && w.endsWith('ing')) {
      const stem = w.slice(0, -3);
      add(stem);
      add(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) add(stem.slice(0, -1));
      if (w.endsWith('ying')) add(w.slice(0, -4) + 'ie');
    }
    if (w.length >= 4 && w.endsWith('ed')) {
      const stem = w.slice(0, -2);
      add(stem);
      add(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) add(stem.slice(0, -1));
    }
    if (w.length >= 4 && w.endsWith('er')) {
      const stem = w.slice(0, -2);
      add(stem);
      add(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) add(stem.slice(0, -1));
    }
    if (w.length >= 5 && w.endsWith('est')) {
      const stem = w.slice(0, -3);
      add(stem);
      add(stem + 'e');
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) add(stem.slice(0, -1));
    }
    if (w.length >= 4 && w.endsWith('es')) {
      add(w.slice(0, -2));
      add(w.slice(0, -1));
    }
    if (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
      add(w.slice(0, -1));
    }
    if (typeof getWordMorphology === 'function' && w.length >= 3) {
      try {
        const mo = getWordMorphology(w, '', 'word');
        if (mo && mo.family && Array.isArray(mo.derivatives)) {
          mo.derivatives.slice(0, 3).forEach(d => { if (d && d.w) add(d.w); });
        }
      } catch (e) {}
    }
    return cands;
  }

  function formatDictIpaText(ipaRaw) {
    const raw = String(ipaRaw || '').trim();
    if (!raw) return '';
    const isBracket = raw.startsWith('[') && raw.endsWith(']');
    let core = isBracket ? raw.slice(1, -1).trim() : raw.replace(/^\/+|\/+$/g, '').trim();
    if (!core) return '';
    const hasModernShortI = core.includes('ɪ');
    const hasModernShortU = core.includes('ʊ');
    // Normalize ECDICT DJ63 / Cyrillic / OCR / ASCII pseudo-IPA symbols into clean Oxford/Cambridge IPA
    core = core
      .replace(/\u04d9/g, 'ə')          // Cyrillic schwa ә -> IPA ə
      .replace(/\u0454(?=ə)/g, 'e')     // Cyrillic єә -> eə
      .replace(/[\u0454\u03b5]/g, 'ɛ')  // Cyrillic є / Greek ε -> IPA ɛ
      .replace(/\^/g, 'g')              // ECDICT OCR caret ^ -> g (e.g. engrossed)
      .replace(/:/g, 'ː')               // ASCII colon -> IPA length mark ː
      .replace(/['\u02ca]/g, 'ˈ')       // ASCII apostrophe / acute -> primary stress ˈ
      .replace(/,(?=\S)/g, 'ˌ')         // Secondary stress comma before non-space -> ˌ
      .replace(/\.\s+/g, '; ')          // Dot + space -> alternate pronunciation separator
      .replace(/əː/g, 'ɜː')             // DJ63 ə: -> ɜː
      .replace(/ɒː/g, 'ɔː')             // DJ63 ɒ: -> ɔː
      .replace(/aː/g, 'ɑː')             // ASCII a: -> ɑː
      .replace(/əj(?=[bcdfghklmnpqrstvwxzθðʃʒ])/g, 'əʊ') // ECDICT OCR əj -> əʊ
      .replace(/au/g, 'aʊ')             // DJ63 diphthongs -> standard IPA
      .replace(/ai/g, 'aɪ')
      .replace(/ei/g, 'eɪ')
      .replace(/[ɔɒ]i/g, 'ɔɪ')
      .replace(/əu/g, 'əʊ');
    if (core.includes('.')) {
      core = core.includes('ˈ')
        ? core.replace(/\.(?=\S)/g, 'ˌ')
        : core.replace(/(\S)\.(?=\S)/g, '$1; ');
    }
    if (!hasModernShortI) {
      core = core.replace(/i(?![ː\s,;.\]\)\/-]|$|[ˈˌ]?[aeæɑɒɔʌʊuɜɛ])/g, 'ɪ');
    }
    if (!hasModernShortU) {
      core = core.replace(/u(?![ː\s,;.\]\)\/-]|$|[ˈˌ]?[aeæɑɒɔʌʊɜɛiɪ])/g, 'ʊ');
    }
    return isBracket ? `[${core}]` : `/${core}/`;
  }

  function getIpaInflectionCandidates(wordLow) {
    const w = String(wordLow || '').trim().toLowerCase();
    const out = [];
    const add = c => {
      const s = String(c || '').trim().toLowerCase();
      if (s && s !== w && /^[a-z][a-z'-]*$/.test(s) && !out.includes(s)) out.push(s);
    };
    if (!w) return out;
    if (w.endsWith("'s") && w.length >= 3) add(w.slice(0, -2));
    const irregMap = getDictIrregLemmas();
    if (irregMap[w]) add(irregMap[w]);
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV && UK_US_EQUIV[w]) add(UK_US_EQUIV[w]);
    const isDoubleCons = stem => stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2] && /[bcdfghjklmnpqrstvwxz]/.test(stem[stem.length - 1]);
    if (w.length >= 5 && w.endsWith('ies')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ied')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ier')) add(w.slice(0, -3) + 'y');
    if (w.length >= 6 && w.endsWith('iest')) add(w.slice(0, -4) + 'y');
    if (w.length >= 5 && w.endsWith('ves')) {
      add(w.slice(0, -3) + 'f');
      add(w.slice(0, -3) + 'fe');
    }
    if (w.length >= 5 && w.endsWith('ing')) {
      if (w.endsWith('ying')) add(w.slice(0, -4) + 'ie');
      const stem = w.slice(0, -3);
      if (isDoubleCons(stem)) add(stem.slice(0, -1));
      add(stem);
      add(stem + 'e');
    }
    if (w.length >= 4 && w.endsWith('ed')) {
      const stem = w.slice(0, -2);
      if (isDoubleCons(stem)) add(stem.slice(0, -1));
      add(stem);
      add(stem + 'e');
    }
    if (w.length >= 4 && w.endsWith('er')) {
      const stem = w.slice(0, -2);
      if (isDoubleCons(stem)) add(stem.slice(0, -1));
      add(stem);
      add(stem + 'e');
    }
    if (w.length >= 5 && w.endsWith('est')) {
      const stem = w.slice(0, -3);
      if (isDoubleCons(stem)) add(stem.slice(0, -1));
      add(stem);
      add(stem + 'e');
    }
    if (w.length >= 5 && w.endsWith('ly')) {
      if (w.endsWith('ily')) add(w.slice(0, -3) + 'y');
      if (w.endsWith('ally') && w.length >= 6) {
        add(w.slice(0, -2));
        add(w.slice(0, -4));
      }
      const stem = w.slice(0, -2);
      add(stem);
      add(stem + 'e');
      if (w.endsWith('bly') || w.endsWith('ply') || w.endsWith('tly') || w.endsWith('dly') || w.endsWith('gly')) {
        add(w.slice(0, -1) + 'e');
      }
    }
    if (w.length >= 4 && w.endsWith('es')) {
      add(w.slice(0, -2));
      add(w.slice(0, -1));
    }
    if (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
      add(w.slice(0, -1));
    }
    return out;
  }

  function lookupDictIpaSync(word) {
    const raw = String(word || '').trim().toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
    if (!raw || !/^[a-z]/.test(raw)) return '';
    const pick = cand => {
      const c = String(cand || '').trim().toLowerCase();
      if (!c) return '';
      const ch = c[0];
      if (!/^[a-z]$/.test(ch)) return '';
      const shard = dictState.letters && dictState.letters[ch];
      if (!shard || typeof shard !== 'object') return '';
      const tup = shard[c];
      if (Array.isArray(tup) && tup[0] && String(tup[0]).trim()) {
        return formatDictIpaText(tup[0]);
      }
      return '';
    };
    const exact = pick(raw);
    if (exact) return exact;
    const cands = getIpaInflectionCandidates(raw);
    for (let i = 0; i < cands.length; i++) {
      const hit = pick(cands[i]);
      if (hit) return hit;
    }
    return '';
  }

  function ensureDictIpaWords(words, onReady) {
    const notify = loaded => {
      if (typeof onReady === 'function') {
        try { onReady(Boolean(loaded)); } catch (e) {}
      }
      return Boolean(loaded);
    };
    const list = Array.isArray(words) ? words : (words && typeof words[Symbol.iterator] === 'function' ? Array.from(words) : []);
    if (!list.length) return Promise.resolve(notify(false));
    if (dictState.manifestFailed && !dictState.mounted) return Promise.resolve(notify(false));

    const irregMap = getDictIrregLemmas();
    const collectMissing = () => {
      const letters = new Set();
      for (let i = 0; i < list.length; i++) {
        const w = String(list[i] || '').trim().toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
        if (!w || !/^[a-z]/.test(w)) continue;
        const ch = w[0];
        if (!dictState.letters[ch] && !dictState.failed[`${ch}.js`]) letters.add(ch);
        const irr = irregMap[w];
        if (irr && /^[a-z]/.test(irr)) {
          const ich = irr[0];
          if (!dictState.letters[ich] && !dictState.failed[`${ich}.js`]) letters.add(ich);
        }
      }
      return Array.from(letters);
    };

    const runLoad = () => {
      const missing = collectMissing();
      if (!missing.length) return Promise.resolve(notify(false));
      return Promise.all(missing.map(ch => ensureDictLetter(ch).catch(() => null)))
        .then(res => notify(res.some(Boolean)))
        .catch(() => notify(false));
    };

    if (!dictState.mounted && !dictState.manifestLoaded && !dictState.manifestFailed) {
      return ensureDictManifest()
        .then(m => {
          if (!m && !dictState.mounted) return notify(false);
          return runLoad();
        })
        .catch(() => notify(false));
    }
    return runLoad();
  }

  if (typeof window !== 'undefined') {
    window.formatDictIpaText = formatDictIpaText;
    window.lookupDictIpaSync = lookupDictIpaSync;
    window.ensureDictIpaWords = ensureDictIpaWords;
  }

  function dictEntryFromTuple(wordKey, tuple, extra) {
    const arr = Array.isArray(tuple) ? tuple : [];
    const displayWord = (arr[5] && String(arr[5]).trim()) ? String(arr[5]).trim() : String(wordKey || '').trim();
    const ipa = formatDictIpaText(arr[0] || '');
    const enDef = String(arr[1] || '').replace(/\\n/g, '\n').trim();
    const cnDef = String(arr[2] || '').replace(/\\n/g, '\n').trim();
    const tagsCsv = String(arr[3] || '').trim();
    const exchangeStr = String(arr[4] || '').trim();
    const ex = parseDictExchange(exchangeStr);
    const pills = parseDictTags(tagsCsv);
    return Object.assign({
      kind: displayWord.includes(' ') ? 'phrase' : 'word',
      word: displayWord,
      wordLow: displayWord.toLowerCase(),
      ipa,
      enDef,
      cnDef,
      tagsCsv,
      pills,
      exchangeStr,
      exchange: ex,
      example: '',
      source: '',
      matchedFrom: '',
      score: 0,
      fromDict: true
    }, extra || {});
  }

  function dictEntryFromPhraseObj(pObj, extra) {
    const pills = [];
    if (pObj.tagLabel) {
      pObj.tagLabel.split(/[\/|,，·]+/).map(s => s.trim()).filter(Boolean).forEach(lbl => {
        const isOx = /oxford|idiom|习语/i.test(lbl);
        pills.push({ label: lbl, cls: isOx ? 'is-ox' : 'is-phrase' });
      });
    } else {
      pills.push({ label: '高频词块', cls: 'is-phrase' });
    }
    return Object.assign({
      kind: 'phrase',
      word: pObj.phrase,
      wordLow: pObj.phraseLow,
      ipa: '',
      enDef: pObj.enDef,
      cnDef: pObj.cnDef,
      tagsCsv: pObj.tagLabel,
      pills,
      exchangeStr: '',
      exchange: { lemma: '', formCode: '', forms: [] },
      example: pObj.example,
      source: pObj.source,
      matchedFrom: '',
      score: 0,
      fromDict: true
    }, extra || {});
  }

  function findFolioMatchesForDictWord(data, word, altLemma) {
    const idx = getCmdpVocabIndex(data);
    const srsMap = (data && data.srs) || {};
    const targets = new Set();
    if (word) targets.add(String(word).trim().toLowerCase());
    if (altLemma) targets.add(String(altLemma).trim().toLowerCase());
    if (!targets.size) return [];
    const hits = [];
    for (let i = 0; i < idx.length; i++) {
      const e = idx[i];
      if (!targets.has(e.wLow)) continue;
      const rec = srsMap[srsKey(e.mod, e.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      hits.push({
        mod: e.mod,
        packId: e.packId,
        part: e.part,
        tier: e.tier,
        w: e.w,
        m: e.m,
        tip: e.tip,
        k: e.k,
        lv
      });
    }
    hits.sort((a, b) => {
      if (a.mod === currentModule && b.mod !== currentModule) return -1;
      if (b.mod === currentModule && a.mod !== currentModule) return 1;
      return (b.lv || 0) - (a.lv || 0);
    });
    return hits;
  }

  function enrichDictResultsWithFolio(results, data) {
    return results.map(item => {
      const folioHits = findFolioMatchesForDictWord(data, item.word, item.matchedFrom);
      return Object.assign({}, item, { folioHits });
    });
  }

  function inferSmartDictTargetMod(entry) {
    if (!entry) return 'reading';
    const isPhrase = entry.kind === 'phrase' || String(entry.word || '').includes(' ');
    const tagBlob = `${entry.tagsCsv || ''} ${entry.source || ''}`.toLowerCase();
    if (isPhrase) {
      if (/idiom|习语|生活|日常|口语|daily|speak|slang/i.test(tagBlob)) return 'speaking';
      if (/writing|essay|academic|写作|论证/i.test(tagBlob)) return 'writing';
      if (typeof currentModule === 'string' && (currentModule === 'writing' || currentModule === 'speaking')) return currentModule;
      return 'speaking';
    }
    if (typeof currentModule === 'string' && MODULE_ORDER.includes(currentModule)) {
      return currentModule;
    }
    return 'reading';
  }

  async function searchOfflineDict(rawQuery, data, opts) {
    const qTrim = String(rawQuery || '').trim();
    const qLow = qTrim.toLowerCase();
    const limit = Number((opts && opts.limit) || 14);
    if (!qTrim) return { results: [], mounted: dictState.mounted, queryType: 'empty' };

    await ensureDictManifest();

    const hasCjk = /[\u4e00-\u9fa5]/.test(qTrim);
    const outMap = new Map(); // wordLow -> entry
    const pushHit = entry => {
      if (!entry || !entry.wordLow) return;
      const existing = outMap.get(entry.wordLow);
      if (!existing) {
        outMap.set(entry.wordLow, entry);
      } else {
        // Keep richer entry (e.g. with IPA / enDef / example) and higher score
        const merged = Object.assign({}, existing);
        if ((entry.score || 0) > (existing.score || 0)) merged.score = entry.score;
        if (!merged.ipa && entry.ipa) merged.ipa = entry.ipa;
        if (!merged.enDef && entry.enDef) merged.enDef = entry.enDef;
        if (!merged.cnDef && entry.cnDef) merged.cnDef = entry.cnDef;
        if (!merged.example && entry.example) merged.example = entry.example;
        if (!merged.source && entry.source) merged.source = entry.source;
        if (!merged.exchangeStr && entry.exchangeStr) {
          merged.exchangeStr = entry.exchangeStr;
          merged.exchange = entry.exchange;
        }
        if ((!merged.pills || !merged.pills.length) && entry.pills && entry.pills.length) {
          merged.pills = entry.pills;
        }
        if (!merged.matchedFrom && entry.matchedFrom) merged.matchedFrom = entry.matchedFrom;
        outMap.set(entry.wordLow, merged);
      }
    };

    if (hasCjk) {
      // ---- Chinese -> English Reverse Lookup ----
      const [cnIdx, phrasesIdx] = await Promise.all([ensureDictCn(), ensureDictPhrases()]);
      const rankedWords = [];
      const seenW = new Set();
      const pushCnWord = (w, score) => {
        const wl = String(w || '').trim().toLowerCase();
        if (!wl || seenW.has(wl)) return;
        seenW.add(wl);
        rankedWords.push({ w: String(w).trim(), wl, score });
      };

      if (cnIdx) {
        // 1. Exact Chinese key
        if (Array.isArray(cnIdx[qTrim])) {
          cnIdx[qTrim].forEach((w, idx) => pushCnWord(w, 120 - Math.min(25, idx * 2)));
        }
        // 2. Prefix / substring Chinese keys
        const keys = Object.keys(cnIdx);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (k === qTrim) continue;
          let s = 0;
          if (k.startsWith(qTrim)) s = 92;
          else if (k.includes(qTrim)) s = 76;
          else if (qTrim.length >= 2 && k.length >= 2 && qTrim.includes(k)) s = 58;
          if (s > 0 && Array.isArray(cnIdx[k])) {
            const arr = cnIdx[k];
            for (let j = 0; j < arr.length && j < 8; j++) {
              pushCnWord(arr[j], s - j);
            }
          }
          if (rankedWords.length >= 48) break;
        }
      }

      // Lazily load letter shards for top matched English headwords
      const topCnWords = rankedWords.slice(0, 14);
      const phraseByLow = new Map();
      if (phrasesIdx) {
        for (let pi = 0; pi < phrasesIdx.length; pi++) {
          phraseByLow.set(phrasesIdx[pi].phraseLow, phrasesIdx[pi]);
        }
      }
      const lettersToLoad = new Set();
      topCnWords.forEach(item => {
        if (item.wl.includes(' ') && phraseByLow.has(item.wl)) return;
        const ch = item.wl[0];
        if (ch && /^[a-z]$/.test(ch)) lettersToLoad.add(ch);
      });
      await Promise.all(Array.from(lettersToLoad).map(ch => ensureDictLetter(ch)));

      topCnWords.forEach(item => {
        if (phraseByLow.has(item.wl)) {
          pushHit(dictEntryFromPhraseObj(phraseByLow.get(item.wl), { score: item.score }));
          return;
        }
        const ch = item.wl[0];
        const shard = ch ? dictState.letters[ch] : null;
        const tup = shard && (shard[item.wl] || shard[item.w]);
        if (tup) {
          pushHit(dictEntryFromTuple(item.w, tup, { score: item.score }));
        } else {
          pushHit({
            kind: item.w.includes(' ') ? 'phrase' : 'word',
            word: item.w,
            wordLow: item.wl,
            ipa: '',
            enDef: '',
            cnDef: qTrim,
            tagsCsv: '',
            pills: [],
            exchangeStr: '',
            exchange: { lemma: '', formCode: '', forms: [] },
            example: '',
            source: '',
            matchedFrom: '',
            score: item.score - 10,
            fromDict: true
          });
        }
      });

      // Phrases Chinese match
      if (phrasesIdx) {
        for (let i = 0; i < phrasesIdx.length; i++) {
          const p = phrasesIdx[i];
          if (!p.cnDef) continue;
          let s = 0;
          if (p.cnDef === qTrim) s = 112;
          else if (p.cnDef.includes(qTrim)) s = 84;
          if (s > 0) pushHit(dictEntryFromPhraseObj(p, { score: s }));
        }
      }

      // Internal Folio vocab Chinese match (works even when ./dict/ is unmounted!)
      const folioHits = searchCmdpVocab(data, qTrim, 10);
      folioHits.forEach((fv, idx) => {
        pushHit({
          kind: fv.k || (fv.w.includes(' ') ? 'phrase' : 'word'),
          word: fv.w,
          wordLow: fv.wLow,
          ipa: '',
          enDef: '',
          cnDef: fv.m,
          tagsCsv: '',
          pills: [{ label: `本库 ${fv.tier}`, cls: 'is-ielts' }],
          exchangeStr: '',
          exchange: { lemma: '', formCode: '', forms: [] },
          example: fv.tip || '',
          source: `${(CMDP_MOD_META[fv.mod] && CMDP_MOD_META[fv.mod].short) || fv.mod} · ${fv.part}`,
          matchedFrom: '',
          score: 70 - idx,
          fromDict: false
        });
      });

      const list = Array.from(outMap.values()).sort((a, b) => (b.score - a.score) || a.wordLow.localeCompare(b.wordLow)).slice(0, limit);
      return { results: enrichDictResultsWithFolio(list, data), mounted: dictState.mounted, queryType: 'cn' };
    }

    // ---- English Multi-Word Phrase / Idiom OR Single Word ----
    const isMultiWord = /\s+/.test(qLow);
    const cleanTokens = qLow.replace(/[^a-z0-9'\s-]/g, ' ').split(/\s+/).filter(Boolean);
    const firstAlpha = (qLow.match(/[a-z]/) || [])[0] || '';

    if (isMultiWord) {
      const lettersNeeded = new Set();
      if (firstAlpha) lettersNeeded.add(firstAlpha);
      cleanTokens.slice(0, 3).forEach(tk => {
        if (tk.length >= 3 && /^[a-z]/.test(tk)) lettersNeeded.add(tk[0]);
      });
      const [phrasesIdx] = await Promise.all([
        ensureDictPhrases(),
        ...Array.from(lettersNeeded).map(ch => ensureDictLetter(ch))
      ]);

      // 1. Search phrases.js
      if (phrasesIdx) {
        const stopSet = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'sb', 'sth', 'one', 'ones']);
        const contentToks = cleanTokens.filter(t => !stopSet.has(t) && t.length >= 2);
        for (let i = 0; i < phrasesIdx.length; i++) {
          const p = phrasesIdx[i];
          let s = 0;
          if (p.phraseLow === qLow) s = 130;
          else if (p.phraseLow.startsWith(qLow)) s = 104;
          else if (p.phraseLow.includes(qLow)) s = 88;
          else if (cleanTokens.length >= 2 && cleanTokens.every(t => p.phraseLow.includes(t))) s = 76;
          else if (contentToks.length >= 2 && contentToks.every(t => p.phraseLow.includes(t))) s = 68;
          if (s > 0) pushHit(dictEntryFromPhraseObj(p, { score: s }));
        }
      }

      // 2. Direct multi-word entry in letter shard (if present)
      const shard0 = firstAlpha ? dictState.letters[firstAlpha] : null;
      if (shard0 && shard0[qLow]) {
        pushHit(dictEntryFromTuple(qLow, shard0[qLow], { score: 118 }));
      }

      // 3. Internal Folio phrases (includes T3 daily-life & Oxford Idioms packs!)
      const folioPhrases = searchCmdpVocab(data, qLow, 10);
      folioPhrases.forEach((fv, idx) => {
        const exact = fv.wLow === qLow;
        pushHit({
          kind: fv.k || 'phrase',
          word: fv.w,
          wordLow: fv.wLow,
          ipa: '',
          enDef: '',
          cnDef: fv.m,
          tagsCsv: '',
          pills: [{ label: `本库 ${fv.tier}`, cls: 'is-ielts' }],
          exchangeStr: '',
          exchange: { lemma: '', formCode: '', forms: [] },
          example: fv.tip || '',
          source: `${(CMDP_MOD_META[fv.mod] && CMDP_MOD_META[fv.mod].short) || fv.mod} · ${fv.part}`,
          matchedFrom: '',
          score: exact ? 124 : (86 - idx * 2),
          fromDict: false
        });
      });

      // 4. Component headword fallback if few phrase matches
      if (outMap.size < 3) {
        const stopW = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'up', 'out', 'off', 'by', 'as', 'is', 'be']);
        const compTokens = cleanTokens.filter(t => t.length >= 3 && !stopW.has(t)).slice(0, 3);
        for (let ci = 0; ci < compTokens.length; ci++) {
          const tk = compTokens[ci];
          const sh = dictState.letters[tk[0]];
          if (sh && sh[tk]) {
            pushHit(dictEntryFromTuple(tk, sh[tk], { score: 44 - ci * 2 }));
          } else {
            const cands = getInflectionLemmaCandidates(tk);
            for (let li = 0; li < cands.length; li++) {
              const lc = cands[li];
              const lsh = dictState.letters[lc[0]] || await ensureDictLetter(lc[0]);
              if (lsh && lsh[lc]) {
                pushHit(dictEntryFromTuple(lc, lsh[lc], { score: 42 - ci * 2, matchedFrom: tk }));
                break;
              }
            }
          }
        }
      }

      const vlHitsP = (typeof ensureVisualLexiconLoaded === 'function' && typeof lookupVisualGroupsForWord === 'function')
        ? (await ensureVisualLexiconLoaded(), lookupVisualGroupsForWord(qTrim))
        : [];
      vlHitsP.forEach((vh, idx) => {
        const it = vh && vh.matchedItem;
        if (!it || !it.w) return;
        const wLow = String(it.w).trim().toLowerCase();
        if (!outMap.has(wLow)) {
          const pills = [{ label: '🎨 场景图解', cls: 'is-phrase' }];
          if (it.reg) pills.push({ label: it.reg, cls: 'is-tag' });
          pushHit({
            kind: it.w.includes(' ') ? 'phrase' : 'word',
            word: it.w,
            wordLow: wLow,
            ipa: '',
            enDef: '',
            cnDef: it.cn || '',
            tagsCsv: it.reg || '',
            pills,
            exchangeStr: '',
            exchange: { lemma: '', formCode: '', forms: [] },
            example: it.colloc || '',
            source: `场景图解 · ${(vh.group && vh.group.title) || ''}`,
            matchedFrom: wLow !== qLow ? qTrim : '',
            score: (wLow === qLow ? 116 : 96) - idx,
            fromDict: false
          });
        }
      });

      const list = Array.from(outMap.values()).sort((a, b) => (b.score - a.score) || a.wordLow.length - b.wordLow.length).slice(0, limit);
      return { results: enrichDictResultsWithFolio(list, data), mounted: dictState.mounted, queryType: 'phrase' };
    }

    // ---- English Single Word (Exact + Exchange 0:lemma + Inflection Fallback + Prefix + Phrases) ----
    const lemmaCands = getInflectionLemmaCandidates(qLow);
    const lettersToLoad = new Set();
    if (firstAlpha) lettersToLoad.add(firstAlpha);
    lemmaCands.slice(0, 4).forEach(lc => {
      if (lc && /^[a-z]/.test(lc[0])) lettersToLoad.add(lc[0]);
    });

    const [phrasesIdx] = await Promise.all([
      ensureDictPhrases(),
      ...Array.from(lettersToLoad).map(ch => ensureDictLetter(ch))
    ]);

    const mainShard = firstAlpha ? dictState.letters[firstAlpha] : null;
    const exactTup = mainShard ? mainShard[qLow] : null;
    if (mainShard) {
      if (exactTup) {
        const directEntry = dictEntryFromTuple(qLow, exactTup, { score: 120 });
        const exLemma = directEntry.exchange && directEntry.exchange.lemma
          ? directEntry.exchange.lemma.trim().toLowerCase()
          : '';
        // Follow ECDICT `0:<lemma>` to enrich / promote the true base headword!
        if (exLemma && exLemma !== qLow && /^[a-z]/.test(exLemma)) {
          const lemShard = dictState.letters[exLemma[0]] || await ensureDictLetter(exLemma[0]);
          const lemTup = lemShard && lemShard[exLemma];
          if (lemTup) {
            pushHit(dictEntryFromTuple(exLemma, lemTup, { score: 132, matchedFrom: qTrim }));
            directEntry.score = 112;
          }
        }
        pushHit(directEntry);
      }

      // Prefix & substring matches inside the loaded letter shard
      if (qLow.length >= 2) {
        const keys = Object.keys(mainShard);
        let prefCount = 0;
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (k === qLow || outMap.has(k)) continue;
          if (k.startsWith(qLow)) {
            const tup = mainShard[k];
            const bonus = (Array.isArray(tup) && tup[3] && /ox3000|ielts|c[45]/i.test(String(tup[3]))) ? 6 : 0;
            pushHit(dictEntryFromTuple(k, tup, { score: 82 + bonus - Math.min(18, k.length - qLow.length) }));
            prefCount++;
            if (prefCount >= 18) break;
          }
        }
      }
    }

    // Inflection / Lemma fallback (e.g. mitigated -> mitigate, children -> child, better -> good, studies -> study)
    for (let li = 0; li < lemmaCands.length; li++) {
      const lc = lemmaCands[li];
      const lShard = dictState.letters[lc[0]];
      if (lShard && lShard[lc]) {
        const lEntry = dictEntryFromTuple(lc, lShard[lc], {
          score: exactTup ? 102 - li : 126 - li * 2,
          matchedFrom: qTrim
        });
        pushHit(lEntry);
        const deepLem = lEntry.exchange && lEntry.exchange.lemma ? lEntry.exchange.lemma.toLowerCase() : '';
        if (deepLem && deepLem !== lc && /^[a-z]/.test(deepLem)) {
          const dShard = dictState.letters[deepLem[0]] || await ensureDictLetter(deepLem[0]);
          if (dShard && dShard[deepLem]) {
            pushHit(dictEntryFromTuple(deepLem, dShard[deepLem], { score: 124 - li, matchedFrom: qTrim }));
          }
        }
        break;
      }
    }

    // Phrase prefix/word matches in phrases.js
    if (phrasesIdx && qLow.length >= 2) {
      let pHits = 0;
      for (let i = 0; i < phrasesIdx.length; i++) {
        const p = phrasesIdx[i];
        let s = 0;
        if (p.phraseLow === qLow) s = 122;
        else if (p.phraseLow.startsWith(qLow + ' ')) s = 74;
        else if (p.tokens.includes(qLow)) s = 62;
        if (s > 0) {
          pushHit(dictEntryFromPhraseObj(p, { score: s }));
          pHits++;
          if (pHits >= 6) break;
        }
      }
    }

    // Internal Folio vocab fallback / enrichment
    const folioVocab = searchCmdpVocab(data, qLow, 8);
    folioVocab.forEach((fv, idx) => {
      if (!outMap.has(fv.wLow)) {
        pushHit({
          kind: fv.k || (fv.w.includes(' ') ? 'phrase' : 'word'),
          word: fv.w,
          wordLow: fv.wLow,
          ipa: '',
          enDef: '',
          cnDef: fv.m,
          tagsCsv: '',
          pills: [{ label: `本库 ${fv.tier}`, cls: 'is-ielts' }],
          exchangeStr: '',
          exchange: { lemma: '', formCode: '', forms: [] },
          example: fv.tip || '',
          source: `${(CMDP_MOD_META[fv.mod] && CMDP_MOD_META[fv.mod].short) || fv.mod} · ${fv.part}`,
          matchedFrom: fv.matchedMorph || '',
          score: fv.wLow === qLow ? 115 : (72 - idx * 2),
          fromDict: false
        });
      }
    });

    const vlHitsW = (typeof ensureVisualLexiconLoaded === 'function' && typeof lookupVisualGroupsForWord === 'function')
      ? (await ensureVisualLexiconLoaded(), lookupVisualGroupsForWord(qTrim))
      : [];
    vlHitsW.forEach((vh, idx) => {
      const it = vh && vh.matchedItem;
      if (!it || !it.w) return;
      const wLow = String(it.w).trim().toLowerCase();
      if (!outMap.has(wLow)) {
        const pills = [{ label: '🎨 场景图解', cls: 'is-phrase' }];
        if (it.reg) pills.push({ label: it.reg, cls: 'is-tag' });
        pushHit({
          kind: it.w.includes(' ') ? 'phrase' : 'word',
          word: it.w,
          wordLow: wLow,
          ipa: '',
          enDef: '',
          cnDef: it.cn || '',
          tagsCsv: it.reg || '',
          pills,
          exchangeStr: '',
          exchange: { lemma: '', formCode: '', forms: [] },
          example: it.colloc || '',
          source: `场景图解 · ${(vh.group && vh.group.title) || ''}`,
          matchedFrom: wLow !== qLow ? qTrim : '',
          score: (wLow === qLow ? 112 : 94) - idx,
          fromDict: false
        });
      }
    });

    const list = Array.from(outMap.values()).sort((a, b) => (b.score - a.score) || (a.wordLow.length - b.wordLow.length)).slice(0, limit);
    return { results: enrichDictResultsWithFolio(list, data), mounted: dictState.mounted, queryType: 'en' };
  }

  function addDictWordToNotebook(payload) {
    if (!payload || !payload.word) return { ok: false, reason: 'empty' };
    const mod = MODULE_ORDER.includes(payload.mod) ? payload.mod : 'reading';
    const cleanW = typeof sanitizeTerms === 'function' ? sanitizeTerms(String(payload.word).trim()) : String(payload.word).trim();
    const rawM = String(payload.meaning || '').replace(/\r?\n+/g, '；').trim();
    const cleanM = (typeof sanitizeTerms === 'function' ? sanitizeTerms(rawM) : rawM) || '（离线词典收录）';
    const cleanMShort = cleanM.slice(0, 220);
    const rawTip = String(payload.tip || '').trim();
    const cleanTip = typeof sanitizeTerms === 'function' ? sanitizeTerms(rawTip) : rawTip;
    const k = payload.kind === 'phrase' || cleanW.includes(' ') ? 'phrase' : 'word';
    const low = cleanW.toLowerCase();
    const today = typeof getTodayIso === 'function' ? getTodayIso() : new Date().toISOString().slice(0, 10);
    const forceResetL1 = Boolean(payload.forceResetL1);

    const mergedBefore = typeof getMergedData === 'function' ? getMergedData() : null;
    const sKey = typeof srsKey === 'function' ? srsKey(mod, cleanW) : `w:${mod}:${low}`;
    const prevSrs = (mergedBefore && mergedBefore.srs && mergedBefore.srs[sKey]) || null;
    const prevLv = prevSrs ? (Number(prevSrs.level) || 0) : 0;

    if (typeof localState !== 'undefined' && localState) {
      localState.customWords = (localState.customWords || []).filter(
        cw => !(cw && cw.mod === mod && String(cw.w || '').trim().toLowerCase() === low)
      );
      localState.customWords.push({
        mod,
        tier: 'T1',
        w: cleanW,
        m: cleanMShort,
        k,
        tip: cleanTip.slice(0, 240),
        src: payload.source || '离线词典收录',
        createdAt: today
      });
      if (Array.isArray(localState.deletedCustomWords)) {
        localState.deletedCustomWords = localState.deletedCustomWords.filter(d => {
          if (typeof isDeletedCustomWordEntryMatch === 'function') {
            return !isDeletedCustomWordEntryMatch(d, mod, low);
          }
          if (!d) return false;
          if (typeof d === 'string') return d.toLowerCase() !== `${mod}::${low}` && d.toLowerCase() !== `${mod}|${low}`;
          return !(d.mod === mod && String(d.w || '').trim().toLowerCase() === low);
        });
      }
      if (typeof baseData !== 'undefined' && baseData && baseData.meta) {
        baseData.meta.lastUpdated = today;
      }
      if (typeof registerWordMeta === 'function') registerWordMeta(mod, cleanW, cleanMShort);
      if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
    }

    let preservedLevel = 0;
    if (prevLv >= 1 && !forceResetL1) {
      // Preserve existing SRS level / wrong / due — only backfill missing meaning!
      preservedLevel = prevLv;
      if (typeof localState !== 'undefined' && localState) {
        if (localState.srs === null || typeof localState.srs !== 'object') localState.srs = {};
        const curRec = localState.srs[sKey] ? { ...localState.srs[sKey] } : { ...prevSrs };
        if (!curRec.m && cleanMShort && (typeof packMeaningIndex === 'undefined' || !packMeaningIndex.has(sKey))) {
          curRec.m = cleanMShort;
          curRec.updatedAt = typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
          localState.srs[sKey] = curRec;
        }
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
        if (typeof markDirty === 'function') markDirty();
      }
    } else if (typeof setSrsRating === 'function') {
      // setSrsRating calls invalidateMergedCache() + markDirty() once
      setSrsRating(mod, cleanW, cleanMShort, 1, false, undefined, undefined, { forceResetL1 });
    } else if (typeof markDirty === 'function') {
      markDirty();
    }

    // Invalidate command palette vocab cache so internal Folio banner updates immediately
    cmdpState.vocabCacheSig = '';
    cmdpState.vocabCache = [];

    // Lightweight background UI refresh (never closes palette or navigates away!)
    const freshData = typeof getMergedData === 'function' ? getMergedData() : null;
    if (freshData) {
      if (typeof renderSidebar === 'function') {
        try { renderSidebar(freshData); } catch (_) {}
      }
      try {
        const curMod = typeof currentModule !== 'undefined' ? currentModule : '';
        const curView = typeof currentView !== 'undefined' ? currentView : '';
        if (curMod === 'focus' && typeof renderFocusDashboard === 'function' && typeof bindFocusDashboard === 'function') {
          const areaEl = typeof document !== 'undefined' ? document.getElementById('content-area') : null;
          if (areaEl) {
            areaEl.innerHTML = renderFocusDashboard(freshData);
            bindFocusDashboard(areaEl);
          }
        } else if (curView === 'packs' && curMod === mod && typeof refreshPackDynamicRegion === 'function') {
          refreshPackDynamicRegion(mod, freshData);
          if (typeof refreshModuleCheckpointStrip === 'function') refreshModuleCheckpointStrip(mod, freshData);
        } else if (curView === 'train' && MODULE_ORDER.includes(curMod) && typeof refreshModuleCheckpointStrip === 'function') {
          refreshModuleCheckpointStrip(curMod, freshData);
        }
      } catch (_) {}
    }

    const prefix = (typeof MODULE_PREFIX !== 'undefined' && MODULE_PREFIX[mod]) ? MODULE_PREFIX[mod] : mod.toUpperCase();
    return {
      ok: true,
      mod,
      packId: `PK-${prefix}-CUSTOM`,
      word: cleanW,
      preservedLevel,
      resetToL1: forceResetL1
    };
  }

  function formatDictDefLinesHtml(rawText) {
    const normalized = String(rawText || '')
      .replace(/\\n/g, '\n')
      .replace(/\s+;\s+(?=[a-z]{1,6}\.\s)/gi, '\n');
    const lines = normalized.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) return '';
    return lines.map(line => {
      const m = line.match(/^([a-z]{1,6}\.)\s*(.*)$/i);
      if (m) {
        return `<div class="dict-def-line"><span class="dict-pos-tag">${escapeHtml(m[1])}</span><span>${escapeHtml(m[2])}</span></div>`;
      }
      return `<div class="dict-def-line">${escapeHtml(line)}</div>`;
    }).join('');
  }

  function renderDictDetailCardHtml(entry, data) {
    if (!entry) return '';
    const folioHits = Array.isArray(entry.folioHits) ? entry.folioHits : findFolioMatchesForDictWord(data, entry.word, entry.matchedFrom);
    const primaryFolio = folioHits[0] || null;
    let folioBannerHtml = '';
    if (primaryFolio) {
      const mm = CMDP_MOD_META[primaryFolio.mod] || { icon: '📦', short: primaryFolio.mod };
      const srsTxt = primaryFolio.lv > 0 ? `SRS L${primaryFolio.lv}` : '未学';
      const extraCount = folioHits.length > 1
        ? ` +${folioHits.slice(1).map(h => (CMDP_MOD_META[h.mod] && CMDP_MOD_META[h.mod].short) || h.mod).join('/')}`
        : '';
      folioBannerHtml = `
        <div class="dict-folio-banner">
          <span class="dict-folio-banner-text">✅ 已在本库：<strong>${escapeHtml(mm.short)} ${escapeHtml(primaryFolio.tier)} · ${escapeHtml(primaryFolio.part)}</strong>（${escapeHtml(srsTxt)}）${escapeHtml(extraCount)}</span>
          ${primaryFolio.packId ? `<button type="button" class="btn btn-sm dict-folio-jump-btn" data-dict-jump-mod="${escapeHtml(primaryFolio.mod)}" data-dict-jump-pack="${escapeHtml(primaryFolio.packId)}" data-dict-jump-word="${escapeHtml(primaryFolio.w)}">跳转词包 →</button>` : ''}
        </div>
      `;
    }

    const pillsHtml = (entry.pills || []).map(p => `<span class="dict-badge ${escapeHtml(p.cls || '')}">${escapeHtml(p.label)}</span>`).join('');
    const lemmaHintHtml = entry.matchedFrom && entry.matchedFrom.toLowerCase() !== entry.wordLow
      ? `<span class="dict-lemma-chip">↳ 原形解析：${escapeHtml(entry.matchedFrom)} → ${escapeHtml(entry.word)}</span>`
      : '';

    const cnHtml = entry.cnDef ? formatDictDefLinesHtml(entry.cnDef) : '<div class="dict-def-line is-muted">（暂无中文释义）</div>';
    const enHtml = entry.enDef ? formatDictDefLinesHtml(entry.enDef) : '';

    // Inflections from exchangeStr + morphology derivatives
    const exForms = (entry.exchange && Array.isArray(entry.exchange.forms)) ? entry.exchange.forms : [];
    const exPillsHtml = exForms.map(f =>
      `<span class="wf-inflect-pill"><span class="wf-inflect-tag">${escapeHtml(f.tag)}</span><span class="wf-inflect-form">${escapeHtml(f.form)}</span></span>`
    ).join('');
    let morphDerivHtml = '';
    if (typeof renderWordMorphologyStrip === 'function' && entry.kind !== 'phrase' && !entry.word.includes(' ')) {
      try {
        morphDerivHtml = renderWordMorphologyStrip(entry.word, entry.cnDef || '', 'word', { compact: true, maxDerivs: 6 });
      } catch (e) {}
    }

    let visualSectionHtml = '';
    if (typeof lookupVisualGroupsForWord === 'function' && typeof renderVisualLexiconCardHtml === 'function') {
      let vlHits = lookupVisualGroupsForWord(entry.word, { allowFamilyFallback: true });
      if (!vlHits.length && entry.matchedFrom) {
        vlHits = lookupVisualGroupsForWord(entry.matchedFrom, { allowFamilyFallback: true });
      }
      if (vlHits.length) {
        const vlCardHtml = renderVisualLexiconCardHtml(vlHits, vlHits[0].matchedWord, {
          context: 'dict',
          currentDictWord: entry.word,
          familyBridgeWord: vlHits[0].familyBridgeWord || ''
        });
        const metaTxt = vlHits.length > 1 ? `命中 ${vlHits.length} 组 · 点词切换/跳转` : '点图形或词条切换/跳转';
        visualSectionHtml = `
          <div class="dict-section dict-visual-wrap">
            <details class="dict-visual-details" open>
              <summary class="dict-visual-summary">
                <span>🎨 场景图解 &amp; 易混辨析</span>
                <span class="dict-visual-summary-meta">${escapeHtml(metaTxt)}</span>
              </summary>
              <div class="dict-visual-body">${vlCardHtml}</div>
            </details>
          </div>
        `;
      } else if (typeof getVisualLexiconSync === 'function' && !getVisualLexiconSync()) {
        visualSectionHtml = `<div class="dict-section dict-visual-wrap" data-dict-vl-slot="${escapeHtml(entry.word)}" data-dict-vl-alt="${escapeHtml(entry.matchedFrom || '')}" style="display:none"></div>`;
      }
    }

    const exampleHtml = entry.example
      ? `<div class="dict-section"><div class="dict-sec-label">例句</div><div class="dict-example-box">${escapeHtml(entry.example)}${entry.source ? `<span class="dict-source-tag">来源：${escapeHtml(entry.source)}</span>` : ''}</div></div>`
      : (entry.source ? `<div class="dict-source-row">来源：${escapeHtml(entry.source)}</div>` : '');

    // Smart target module for "+ 收入生词本"
    const activeMod = MODULE_ORDER.includes(cmdpState.dictSelectedMod)
      ? cmdpState.dictSelectedMod
      : inferSmartDictTargetMod(entry);
    const activeSrsRec = (data && data.srs && typeof srsKey === 'function') ? data.srs[srsKey(activeMod, entry.word)] : null;
    const activeSrsLv = activeSrsRec ? (Number(activeSrsRec.level) || 0) : 0;
    const alreadyInSelectedMod = activeSrsLv >= 1 || folioHits.some(h => h.mod === activeMod && h.lv >= 1);
    const modBtns = [
      { id: 'listening', label: '🎧 听' },
      { id: 'reading', label: '📖 读' },
      { id: 'writing', label: '✍️ 写' },
      { id: 'speaking', label: '🗣️ 口' }
    ].map(m =>
      `<button type="button" class="dict-mod-pill ${activeMod === m.id ? 'active' : ''}" data-dict-pick-mod="${m.id}">${m.label}</button>`
    ).join('');

    const saveBtnLabel = alreadyInSelectedMod
      ? `✓ 已收入生词本${activeSrsLv >= 1 ? ` (Lv.${activeSrsLv})` : ''}`
      : '+ 收入生词本';
    const saveBtnCls = alreadyInSelectedMod ? 'btn btn-sm dict-add-srs-btn is-saved' : 'btn btn-primary btn-sm dict-add-srs-btn';
    const resetL1BtnHtml = activeSrsLv >= 1
      ? `<button type="button" class="btn btn-sm dict-reset-srs-btn" id="btn-dict-reset-srs" data-dict-reset-srs="1" title="手动将该词重置为 L1 生疏并排入今日复习">↺ 重置为 L1 今日复习</button>`
      : '';

    const hasVlReturnCtx = Boolean(
      typeof window !== 'undefined' &&
      window.__VL_RETURN_CTX__ &&
      typeof window.restoreVisualLexiconReturnCtx === 'function'
    );
    const vlReturnBtnHtml = hasVlReturnCtx
      ? `<button type="button" class="btn btn-sm dict-vl-return-btn" data-vl-return-gallery="1" title="返回刚才浏览的辨析图鉴">← 返回辨析图鉴</button>`
      : '';

    return `
      <div class="dict-detail-card" data-dict-word="${escapeHtml(entry.word)}">
        ${vlReturnBtnHtml ? `<div class="dict-vl-return-bar">${vlReturnBtnHtml}</div>` : ''}
        ${folioBannerHtml}
        <div class="dict-card-head">
          <div class="dict-head-left">
            <span class="dict-headword">${escapeHtml(entry.word)}</span>
            ${entry.ipa ? `<span class="dict-ipa">${escapeHtml(entry.ipa)}</span>` : ''}
            <button type="button" class="btn btn-sm dict-speak-btn" data-speak="${escapeHtml(entry.word)}" title="朗读发音">🔊 发音</button>
          </div>
          ${lemmaHintHtml}
          ${pillsHtml ? `<div class="dict-pills-row">${pillsHtml}</div>` : ''}
        </div>
        <div class="dict-card-body">
          <div class="dict-section">
            <div class="dict-sec-label">中文释义</div>
            <div class="dict-def-block dict-def-cn">${cnHtml}</div>
          </div>
          ${visualSectionHtml}
          ${enHtml ? `<div class="dict-section"><div class="dict-sec-label">英英释义</div><div class="dict-def-block dict-def-en">${enHtml}</div></div>` : ''}
          ${exampleHtml}
          ${exPillsHtml ? `<div class="dict-section"><div class="dict-sec-label">词形变形</div><div class="wf-pills">${exPillsHtml}</div></div>` : ''}
          ${morphDerivHtml ? `<div class="dict-section dict-morph-wrap">${morphDerivHtml}</div>` : ''}
        </div>
        <div class="dict-card-foot">
          <div class="dict-mod-group" role="group" aria-label="选择收录模块">${modBtns}</div>
          <div class="dict-foot-actions" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${resetL1BtnHtml}
            <button type="button" class="${saveBtnCls}" id="btn-dict-add-srs" data-dict-add-srs="1">${saveBtnLabel}</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderDictCandidateRowHtml(entry, idx, isActive) {
    const firstCn = String(entry.cnDef || entry.enDef || '').replace(/\r?\n+/g, ' · ').slice(0, 64);
    const inFolio = Array.isArray(entry.folioHits) && entry.folioHits.length > 0;
    const hasVisual = typeof hasVisualLexiconHit === 'function' && hasVisualLexiconHit(entry.word, { allowFamilyFallback: true });
    const pillsMini = (entry.pills || []).slice(0, 2).map(p => `<span class="dict-badge is-mini ${escapeHtml(p.cls || '')}">${escapeHtml(p.label)}</span>`).join('');
    return `
      <div class="cmdp-item dict-cand-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" data-dict-cand-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            <strong class="cmdp-word-text">${escapeHtml(entry.word)}</strong>
            ${entry.ipa ? `<span class="dict-ipa-mini">${escapeHtml(entry.ipa)}</span>` : ''}
            ${pillsMini}
            ${inFolio ? '<span class="dict-folio-mini-tag">✅ 本库</span>' : ''}
            ${hasVisual ? '<span class="dict-vl-mini-tag">🎨 辨析</span>' : ''}
          </div>
          ${firstCn ? `<div class="cmdp-item-meta">${escapeHtml(firstCn)}</div>` : ''}
        </div>
        <div class="cmdp-item-actions">
          <button type="button" class="btn btn-sm" data-speak="${escapeHtml(entry.word)}" title="朗读">🔊</button>
        </div>
      </div>
    `;
  }

  const DICT_HISTORY_MAX = 30;

  function loadDictHistoryFromMemory() {
    try {
      const merged = typeof getMergedData === 'function' ? getMergedData() : null;
      const raw = (merged && merged.uiMemory && Array.isArray(merged.uiMemory.dictHistory))
        ? merged.uiMemory.dictHistory
        : ((typeof localState !== 'undefined' && localState && localState.uiMemory && Array.isArray(localState.uiMemory.dictHistory))
          ? localState.uiMemory.dictHistory
          : []);
      const seen = new Set();
      const out = [];
      for (let i = 0; i < raw.length && out.length < DICT_HISTORY_MAX; i++) {
        const s = String(raw[i] || '').trim();
        const low = s.toLowerCase();
        if (s && s.length <= 48 && !seen.has(low)) {
          seen.add(low);
          out.push(s);
        }
      }
      cmdpState.dictHistory = out;
    } catch (e) {}
    return cmdpState.dictHistory;
  }

  function pushDictHistory(q) {
    const clean = String(q || '').trim();
    if (!clean || clean.length > 48) return;
    const base = loadDictHistoryFromMemory();
    cmdpState.dictHistory = [clean, ...base.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, DICT_HISTORY_MAX);
    if (typeof saveUiMemory === 'function') {
      try { saveUiMemory({ dictHistory: cmdpState.dictHistory.slice() }); } catch (e) {}
    } else if (typeof localState !== 'undefined' && localState) {
      if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
      localState.uiMemory.dictHistory = cmdpState.dictHistory.slice();
    }
  }
  loadDictHistoryFromMemory();

  function buildCmdpVocabCacheSignature(data) {
    const packsRev = typeof _packsRev !== 'undefined' ? _packsRev : 0;
    const basePacksLen = (typeof baseData !== 'undefined' && baseData && Array.isArray(baseData.packs))
      ? baseData.packs.length : 0;
    const packs = Array.isArray(data && data.packs) ? data.packs : [];
    let totalItems = 0;
    for (let i = 0; i < packs.length; i++) {
      const pk = packs[i];
      if (pk && Array.isArray(pk.items)) totalItems += pk.items.length;
    }
    const cw = (typeof localState !== 'undefined' && localState && Array.isArray(localState.customWords))
      ? localState.customWords : [];
    const del = (typeof localState !== 'undefined' && localState && Array.isArray(localState.deletedCustomWords))
      ? localState.deletedCustomWords : [];
    const lastCw = cw.length ? `${cw[cw.length - 1].mod || ''}:${cw[cw.length - 1].w || ''}:${cw[cw.length - 1].m || ''}` : '';
    const lastDel = del.length ? `${del[del.length - 1].mod || ''}:${del[del.length - 1].w || ''}` : '';
    const hasMorph = typeof getWordMorphology === 'function' ? '1' : '0';
    return `${packsRev}|${basePacksLen}|${packs.length}|${totalItems}|${cw.length}|${del.length}|${lastCw}|${lastDel}|${hasMorph}`;
  }

  function getCmdpVocabIndex(data) {
    const sig = buildCmdpVocabCacheSignature(data);
    if (cmdpState.vocabCacheSig === sig && cmdpState.vocabCache.length > 0) {
      return cmdpState.vocabCache;
    }
    const packs = Array.isArray(data && data.packs) ? data.packs : [];
    const hasMorph = typeof getWordMorphology === 'function';
    const seenModWord = new Set();
    const morphByWord = new Map();
    const list = [];

    for (let pi = 0; pi < packs.length; pi++) {
      const pk = packs[pi];
      if (!pk || !pk.module || !Array.isArray(pk.items)) continue;
      const mod = pk.module;
      const packId = pk.id || '';
      const part = pk.part || packId;
      const packTier = pk.tier || 'T1';
      for (let ii = 0; ii < pk.items.length; ii++) {
        const it = pk.items[ii];
        if (!it || !it.w) continue;
        const wStr = String(it.w).trim();
        const wLow = wStr.toLowerCase();
        const dedupKey = `${mod}::${wLow}`;
        if (seenModWord.has(dedupKey)) continue;
        seenModWord.add(dedupKey);

        const mStr = String(it.m || '');
        const tipStr = String(it.tip || '');
        const kStr = it.k || (wStr.includes(' ') ? 'phrase' : 'word');
        let morphTokens = '';
        let morphPairs = null;

        if (hasMorph && kStr !== 'phrase' && !wLow.includes(' ')) {
          const posMatches = mStr.match(/(?:^|[\s;；,/（(])(?:v|vt|vi|vlink|n|adj|adv)\./gi);
          const posSig = posMatches ? Array.from(new Set(posMatches.map(x => x.replace(/^[^a-z]+/i, '').toLowerCase()))).sort().join(',') : '';
          const morphCacheKey = `${wLow}|${posSig}`;
          if (morphByWord.has(morphCacheKey)) {
            const cachedM = morphByWord.get(morphCacheKey);
            morphTokens = cachedM.tokens;
            morphPairs = cachedM.pairs;
          } else {
            try {
              const mo = getWordMorphology(wStr, mStr, kStr);
              if (mo && (Array.isArray(mo.derivatives) || Array.isArray(mo.inflections))) {
                const tokSet = new Set();
                if (Array.isArray(mo.derivatives)) {
                  for (let di = 0; di < mo.derivatives.length; di++) {
                    const dw = mo.derivatives[di] && mo.derivatives[di].w;
                    if (dw) tokSet.add(String(dw).trim().toLowerCase());
                  }
                }
                if (Array.isArray(mo.inflections)) {
                  for (let fi = 0; fi < mo.inflections.length; fi++) {
                    const fm = mo.inflections[fi] && mo.inflections[fi].form;
                    if (fm) {
                      String(fm).replace(/\([^)]*\)|（[^）]*）/g, ' ').split(/[\/,，·\s]+/).forEach(partForm => {
                        const cleanF = partForm.trim().toLowerCase();
                        if (cleanF && cleanF !== wLow && /^[a-z'-]+$/.test(cleanF)) tokSet.add(cleanF);
                      });
                    }
                  }
                }
                const toks = Array.from(tokSet);
                if (toks.length) {
                  morphTokens = '|' + toks.join('|') + '|';
                  morphPairs = toks;
                }
              }
            } catch (e) {}
            morphByWord.set(morphCacheKey, { tokens: morphTokens, pairs: morphPairs });
          }
        }

        list.push({
          mod,
          packId,
          part,
          tier: it.t || packTier,
          w: wStr,
          wLow,
          m: mStr,
          mLow: mStr.toLowerCase(),
          tip: tipStr,
          tipLow: tipStr.toLowerCase(),
          k: kStr,
          morphTokens,
          morphPairs
        });
      }
    }

    cmdpState.vocabCacheSig = sig;
    cmdpState.vocabCache = list;
    return list;
  }

  function findPackContainingWord(data, mod, word) {
    const low = String(word || '').trim().toLowerCase();
    if (!low || !data || !Array.isArray(data.packs)) return null;
    for (let i = 0; i < data.packs.length; i++) {
      const pk = data.packs[i];
      if (!pk || pk.module !== mod || !Array.isArray(pk.items)) continue;
      if (pk.items.some(it => it && String(it.w || '').trim().toLowerCase() === low)) {
        return pk;
      }
    }
    return null;
  }

  function jumpToPackAndWord(mod, packId, word) {
    const data = getMergedData();
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const targetPack = (data.packs || []).find(p => p && p.module === targetMod && p.id === packId) ||
      (word ? findPackContainingWord(data, targetMod, word) : null);

    if (typeof window !== 'undefined') window._pendingCustomPackJump = null;
    if (typeof packUiState !== 'undefined' && packUiState && packUiState[targetMod]) {
      const ui = packUiState[targetMod];
      const nextTier = (targetPack && targetPack.tier && !String(targetPack.id || '').endsWith('-CUSTOM'))
        ? targetPack.tier
        : 'all';
      ui.tier = nextTier;
      ui.query = '';
      ui.masteryFilter = 'all';
      ui.manualTierLock = true;
      ui._manualPartPick = true;
      ui._cpAligned = true;
      if (typeof getModuleCheckpoint === 'function' && typeof buildPackPlanSignature === 'function') {
        const cp = getModuleCheckpoint(data, targetMod);
        if (cp) ui._cpPlanSig = buildPackPlanSignature(data, targetMod, cp);
      }
      if (targetPack) {
        ui.partId = targetPack.id;
        const filtered = typeof getModulePacksFiltered === 'function'
          ? getModulePacksFiltered(data, targetMod, ui.tier)
          : [];
        const idx = filtered.findIndex(p => p && p.id === targetPack.id);
        ui.partPage = idx >= 0 ? Math.floor(idx / (typeof PART_PAGE_SIZE === 'number' ? PART_PAGE_SIZE : 24)) : 0;
      }
      if (typeof persistPartLastStudied === 'function') persistPartLastStudied(targetMod);
    }

    navigateTo(targetMod, 'packs');

    if (word) {
      const low = String(word).trim().toLowerCase();
      setTimeout(() => {
        const rows = document.querySelectorAll('.pack-item-row');
        for (let i = 0; i < rows.length; i++) {
          const wEl = rows[i].querySelector('.pack-word');
          if (wEl && String(wEl.textContent || '').trim().toLowerCase() === low) {
            rows[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            rows[i].classList.add('is-cmdp-flash');
            setTimeout(() => rows[i].classList.remove('is-cmdp-flash'), 1600);
            break;
          }
        }
      }, 40);
    }
  }

  function jumpToNoteById(mod, noteId) {
    const si = document.getElementById('search-input');
    const sf = document.getElementById('status-filter');
    const tf = document.getElementById('tag-filter');
    if (si) si.value = '';
    if (sf) sf.value = 'all';
    if (tf) tf.value = 'all';
    if (typeof compactMode !== 'undefined' && compactMode && typeof expandedCompactIds !== 'undefined' && expandedCompactIds) {
      expandedCompactIds.add(noteId);
    }
    if (typeof ensureNoteVisibleInList === 'function') {
      ensureNoteVisibleInList(noteId);
    }
    navigateTo(mod, 'notes');
    setTimeout(() => {
      const cards = document.querySelectorAll('.note-card');
      for (let i = 0; i < cards.length; i++) {
        if (cards[i].dataset.id === noteId) {
          cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    }, 45);
  }

  function jumpToKbById(mod, kbId) {
    const si = document.getElementById('search-input');
    if (si) si.value = '';
    navigateTo(mod, 'kb');
    setTimeout(() => {
      const cards = document.querySelectorAll('.kb-card');
      for (let i = 0; i < cards.length; i++) {
        if (!kbId || cards[i].dataset.kbId === kbId) {
          cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    }, 45);
  }

  function cycleGlobalAccentFromCmdp() {
    if (typeof cycleTtsAccent === 'function') {
      cycleTtsAccent();
      return;
    }
    const order = ['en-GB', 'en-US', 'en-AU'];
    const cur = typeof getTtsAccent === 'function' ? getTtsAccent() : (typeof currentTtsAccent === 'string' ? currentTtsAccent : 'en-GB');
    const next = order[(order.indexOf(cur) + 1) % order.length];
    if (typeof setTtsAccent === 'function') setTtsAccent(next, true);
    const meta = (typeof ACCENT_META !== 'undefined' && ACCENT_META[next]) ? ACCENT_META[next] : { label: next };
    const modeTag = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag(next) : '';
    if (typeof showToast === 'function') showToast(`已切换全局发音口音为 ${meta.label}${modeTag}`);
  }

  function getCmdpCommands() {
    const curAcc = typeof getTtsAccent === 'function' ? getTtsAccent() : (typeof currentTtsAccent === 'string' ? currentTtsAccent : 'en-GB');
    const order = ['en-GB', 'en-US', 'en-AU'];
    const nextAcc = order[(order.indexOf(curAcc) + 1) % order.length];
    const curAccShort = (typeof ACCENT_META !== 'undefined' && ACCENT_META[curAcc]) ? ACCENT_META[curAcc].short : curAcc;
    const nextAccShort = (typeof ACCENT_META !== 'undefined' && ACCENT_META[nextAcc]) ? ACCENT_META[nextAcc].short : nextAcc;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    return [
      {
        id: 'cmd-dict-lookup',
        icon: '📖',
        title: '打开离线双语大词典（Alt+D）',
        meta: '英汉/汉英双向检索 · 词形还原 · 牛津习语/生活词块 · 一键收入生词本',
        keywords: 'dict dictionary lookup 词典 查词 离线 英汉 汉英 习语 alt+d',
        featured: true,
        run: () => openDictLookup('')
      },
      {
        id: 'cmd-visual-lexicon-browser',
        icon: '🎨',
        title: '打开场景图解与易混词辨析图鉴',
        meta: '形近/象形词 · 近义辨析 · 介词动词 · 学术搭配图解全览（支持仅看本库/错词）',
        keywords: 'visual lexicon 辨析 图鉴 形近词 近义词 易混词',
        featured: true,
        run: () => {
          if (typeof openVisualLexiconBrowser === 'function') {
            openVisualLexiconBrowser({ onlyMyVocab: false });
          } else {
            openCommandPalette('', { scope: 'visuals' });
          }
        }
      },
      {
        id: 'cmd-focus',
        icon: '🎯',
        title: '进入今日学习节奏面板',
        meta: '倒推节奏 · 每日学习清单 · SRS 待复习队列（Alt+0）',
        keywords: 'focus today dashboard plan 今日 学习 待攻克 首页 作战板 节奏面板 节奏 alt+0',
        featured: true,
        run: () => navigateTo('focus', 'notes')
      },
      {
        id: 'cmd-cdielts-hall',
        icon: '🖥️',
        title: '进入统一考场 · 剑雅真卷 / 笔记抽测 (CD-IELTS)',
        meta: 'Inspera 1:1 仿真分屏机考 · 剑雅真题库 & 个人笔记抽测 · 考后归档闭环（Alt+5）',
        keywords: 'cd-ielts cdielts mock exam cambridge hall 考场 真卷 剑雅 机考 模考 大厅 笔记抽测 alt+5',
        featured: true,
        run: () => {
          if (typeof openCdIeltsExamHall === 'function') openCdIeltsExamHall({});
          else if (typeof openExamSession === 'function') openExamSession(MODULE_ORDER.includes(currentModule) ? currentModule : 'reading', 'bundle');
          else if (typeof navigateTo === 'function') navigateTo('mock', 'notes');
        }
      },
      {
        id: 'cmd-lan-sync',
        icon: '🔄',
        title: '跨设备实时同步 / PWA 离线设置',
        meta: 'PC ↔ 手机/平板局域网同步 · HTTPS 扫码配对 · 词典与真卷离线预缓存',
        keywords: 'sync lan pwa offline https qr mobile ipad iphone 同步 跨设备 局域网 离线 预缓存 二维码 配对',
        featured: true,
        run: () => {
          if (typeof openLanSyncModal === 'function') {
            openLanSyncModal();
          } else if (typeof window !== 'undefined' && window.__IELTS_LAN_SYNC__ && typeof window.__IELTS_LAN_SYNC__.openModal === 'function') {
            window.__IELTS_LAN_SYNC__.openModal();
          } else {
            const modal = document.getElementById('lan-sync-modal');
            if (modal) modal.classList.add('open');
          }
        }
      },
      {
        id: 'cmd-train-listening',
        icon: '🎧',
        title: '听力专项训练',
        meta: '盲拼纠错 · 离线英/美/澳朗读 · 6 档 SRS（Alt+1）',
        keywords: 'listening train 听力 专项 盲拼 拼写 训练 alt+1',
        featured: true,
        run: () => jumpToModuleCheckpoint('listening', 'train')
      },
      {
        id: 'cmd-train-reading',
        icon: '📖',
        title: '阅读专项训练',
        meta: '语境 4 选 1 秒选 · 极速翻卡 · 词形/派生词族（Alt+2）',
        keywords: 'reading train vocab 阅读 专项 识词 翻卡 训练 alt+2',
        featured: true,
        run: () => jumpToModuleCheckpoint('reading', 'train')
      },
      {
        id: 'cmd-train-writing',
        icon: '✍️',
        title: '写作专项训练',
        meta: 'Band 8.0+ 高分搭配手敲 · 语境填空（Alt+3）',
        keywords: 'writing train collocation 写作 专项 搭配 翻译 训练 alt+3',
        featured: true,
        run: () => jumpToModuleCheckpoint('writing', 'train')
      },
      {
        id: 'cmd-train-speaking',
        icon: '🗣️',
        title: '口语专项训练',
        meta: '地道词块脱口抽卡 · 计时开口（Alt+4）',
        keywords: 'speaking train chunks 口语 专项 词块 开口 训练 alt+4',
        featured: true,
        run: () => jumpToModuleCheckpoint('speaking', 'train')
      },
      {
        id: 'cmd-leave-override',
        icon: '📅',
        title: '临时请假 / 极简保底日程管理',
        meta: '标记休整日或极简保底 · 提前清明日复习 · 零断签保护',
        keywords: 'leave override rest off light vacation day 临时 请假 休整 极简 保底 日程 提前 明日 复习',
        featured: true,
        run: () => { if (typeof openLeaveOverrideModal === 'function') openLeaveOverrideModal(); }
      },
      {
        id: 'cmd-quick-note',
        icon: '💡',
        title: '随手记笔记 / 考前便签',
        meta: '3 秒记录技巧条或专题笔记卡（Alt+N）',
        keywords: 'note tip quick 笔记 随手 技巧 便签 知识 alt+n',
        featured: true,
        run: () => { if (typeof openQuickNoteModal === 'function') openQuickNoteModal(); }
      },
      {
        id: 'cmd-quick-word',
        icon: '⚡',
        title: '极速录词到自定义词袋',
        meta: '3 秒录入生词或高分搭配并同步至分级词库',
        keywords: 'word vocab quick add 录词 生词 单词 词组 自定义',
        featured: true,
        run: () => { if (typeof openQuickWordModal === 'function') openQuickWordModal(); }
      },
      {
        id: 'cmd-accent-cycle',
        icon: '🔊',
        title: `切换发音口音（${curAccShort} → ${nextAccShort}）`,
        meta: '一键循环切换英式 en-GB / 美式 en-US / 澳式 en-AU',
        keywords: 'accent tts voice audio uk us au 口音 发音 英音 美音 澳音 语音',
        featured: true,
        run: () => cycleGlobalAccentFromCmdp()
      },
      {
        id: 'cmd-audio-diag',
        icon: '🩺',
        title: '打开语音体检 · 音色切换 & 挂载本地音频',
        meta: '检测系统离线/在线英语语音、指定音色、试听发音或挂载本地音频文件夹',
        keywords: 'audio diag tts voice speech local mp3 check 语音 体检 朗读 发音 音色 离线 在线 音频 没声音',
        featured: true,
        run: () => { if (typeof openAudioDiagModal === 'function') openAudioDiagModal(); }
      },
      {
        id: 'cmd-export-html',
        icon: '💾',
        title: '保存最新单文件离线本（HTML）',
        meta: '将当前笔记、自定义词条、SRS 与学习记忆打包为单文件离线 HTML',
        keywords: 'save export html offline backup 保存 导出 离线 备份 固化',
        featured: true,
        run: () => { if (typeof exportCurrentHtml === 'function') exportCurrentHtml(); }
      },
      {
        id: 'cmd-theme',
        icon: isDark ? '☀️' : '🌙',
        title: isDark ? '切换为浅色护眼主题' : '切换为深色护眼主题',
        meta: '即时切换全局浅色 / 深色模式并持久保存',
        keywords: 'theme dark light mode 主题 深色 浅色 夜间 模式 护眼',
        featured: true,
        run: () => {
          if (typeof toggleThemeDarkLight === 'function') toggleThemeDarkLight();
          if (typeof showToast === 'function') {
            const nowDark = document.documentElement.getAttribute('data-theme') === 'dark';
            showToast(nowDark ? '已切换为深色护眼模式' : '已切换为浅色纸感模式');
          }
        }
      },
      {
        id: 'cmd-study-plan',
        icon: '🗓️',
        title: '调整考试倒推学习计划',
        meta: '设置目标考期、四科目标分、当前模考分与每日预算时长',
        keywords: 'plan countdown schedule exam date 计划 考期 倒推 节奏 目标分',
        featured: true,
        run: () => { if (typeof openStudyPlanModal === 'function') openStudyPlanModal(); }
      },
      {
        id: 'cmd-accent-uk',
        icon: '🇬🇧',
        title: '切换为英式英语发音（en-GB）',
        meta: '设置全局朗读口音为 British English',
        keywords: 'uk gb british english 英音 英式 发音 口音',
        featured: false,
        run: () => {
          if (typeof setTtsAccent === 'function') setTtsAccent('en-GB', true);
          const modeTag = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag('en-GB') : '';
          if (typeof showToast === 'function') showToast(`已切换发音口音为 英式英语 (UK)${modeTag}`);
        }
      },
      {
        id: 'cmd-accent-us',
        icon: '🇺🇸',
        title: '切换为美式英语发音（en-US）',
        meta: '设置全局朗读口音为 American English',
        keywords: 'us american english 美音 美式 发音 口音',
        featured: false,
        run: () => {
          if (typeof setTtsAccent === 'function') setTtsAccent('en-US', true);
          const modeTag = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag('en-US') : '';
          if (typeof showToast === 'function') showToast(`已切换发音口音为 美式英语 (US)${modeTag}`);
        }
      },
      {
        id: 'cmd-accent-au',
        icon: '🇦🇺',
        title: '切换为澳式英语发音（en-AU）',
        meta: '设置全局朗读口音为 Australian English',
        keywords: 'au australian english 澳音 澳式 发音 口音',
        featured: false,
        run: () => {
          if (typeof setTtsAccent === 'function') setTtsAccent('en-AU', true);
          const modeTag = typeof getActiveVoiceModeTag === 'function' ? getActiveVoiceModeTag('en-AU') : '';
          if (typeof showToast === 'function') showToast(`已切换发音口音为 澳式英语 (AU)${modeTag}`);
        }
      },
      {
        id: 'cmd-settings',
        icon: '⚙️',
        title: '打开外观设置与数据管理',
        meta: '主题风格、字号调节、JSON 备份导入与本地缓存状态',
        keywords: 'settings data json theme font 设置 数据 备份 导入 字号',
        featured: false,
        run: () => { if (typeof openSettingsModal === 'function') openSettingsModal(); }
      },
      {
        id: 'cmd-paste',
        icon: '📥',
        title: '智能多格式导入（JSON / Markdown / 词单）',
        meta: '粘贴任意 AI 输出或词表并自动去重入库',
        keywords: 'import paste json markdown csv 导入 粘贴 入库',
        featured: false,
        run: () => { if (typeof openPasteModal === 'function') openPasteModal(); }
      },
      {
        id: 'cmd-prompt-studio',
        icon: '🤖',
        title: '打开内置 AI 提示词工坊',
        meta: '按四科场景一键组装标准化 Prompt 发给任意大模型',
        keywords: 'ai prompt studio 提示词 工坊 大模型',
        featured: false,
        run: () => { if (typeof openPromptStudioModal === 'function') openPromptStudioModal(); }
      },
      {
        id: 'cmd-exam-notes',
        icon: '🎓',
        title: '开启个人笔记抽测（统一考场）',
        meta: '把当前模块的个人笔记一键转入 1:1 CD-IELTS 分屏考场演练',
        keywords: 'exam note test mock 考场 笔记 抽测 模考 精析 统一考场',
        featured: false,
        run: () => {
          const targetMod = MODULE_ORDER.includes(currentModule) ? currentModule : 'reading';
          if (typeof openExamSession === 'function') openExamSession(targetMod, 'bundle');
          else if (typeof openCdIeltsExamHall === 'function') openCdIeltsExamHall({ module: targetMod });
        }
      }
    ];
  }

  function renderCmdpSrsDot(lv) {
    const n = Number(lv) || 0;
    if (n === 1) return '<span class="cmdp-srs-dot is-l1" title="L1 生疏（需今日回炉）"></span>';
    if (n === 2) return '<span class="cmdp-srs-dot is-l2" title="L2 模糊"></span>';
    if (n >= 3) return `<span class="cmdp-srs-dot is-solid" title="${escapeHtml((typeof SRS_TIER_LABELS !== 'undefined' && SRS_TIER_LABELS[n]) || ('L' + n))}"></span>`;
    return '<span class="cmdp-srs-dot is-new" title="未学"></span>';
  }

  function collectCmdpWeakWords(data, limit) {
    const maxN = Number(limit) || 6;
    const srsMap = (data && data.srs) || {};
    const list = [];
    Object.keys(srsMap).forEach(k => {
      const e = srsMap[k];
      if (!e || e.level !== 1 || !e.w) return;
      list.push(e);
    });
    list.sort((a, b) => {
      const wDiff = (Number(b.wrong) || 0) - (Number(a.wrong) || 0);
      if (wDiff !== 0) return wDiff;
      return String(b.updatedAt || b.updated || '').localeCompare(String(a.updatedAt || a.updated || ''));
    });

    const out = [];
    const seen = new Set();
    for (let i = 0; i < list.length && out.length < maxN; i++) {
      const e = list[i];
      const mod = MODULE_ORDER.includes(e.mod) ? e.mod : 'listening';
      const wStr = String(e.w).trim();
      const key = `${mod}::${wStr.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const pk = findPackContainingWord(data, mod, wStr);
      let itemM = e.m || (typeof getWordMeaning === 'function' ? getWordMeaning(mod, wStr, e) : '');
      let itemK = wStr.includes(' ') ? 'phrase' : 'word';
      let itemTip = '';
      if (pk && Array.isArray(pk.items)) {
        const hit = pk.items.find(it => it && String(it.w || '').trim().toLowerCase() === wStr.toLowerCase());
        if (hit) {
          if (!itemM && hit.m) itemM = hit.m;
          if (hit.k) itemK = hit.k;
          if (hit.tip) itemTip = hit.tip;
        }
      }
      out.push({
        mod,
        packId: pk ? pk.id : '',
        part: pk ? (pk.part || pk.id) : '错词本',
        tier: pk ? (pk.tier || 'T1') : 'L1',
        w: wStr,
        m: itemM,
        k: itemK,
        tip: itemTip,
        lv: 1,
        wrong: Number(e.wrong) || 0,
        matchedMorph: '',
        isWeakDefault: true
      });
    }
    return out;
  }

  function searchCmdpVocab(data, qRaw, maxResults) {
    const q = String(qRaw || '').trim().toLowerCase();
    if (!q) return [];
    const index = getCmdpVocabIndex(data);
    const srsMap = (data && data.srs) || {};
    const limit = Number(maxResults) || 18;

    // Reverse family lookup via getWordMorphology(q) for exact derivative/variant hits
    const familyRootSet = new Set();
    if (typeof getWordMorphology === 'function' && q.length >= 3 && !q.includes(' ') && /^[a-z'-]+$/.test(q)) {
      try {
        const qMorph = getWordMorphology(q, '', 'word');
        if (qMorph && Array.isArray(qMorph.derivatives)) {
          qMorph.derivatives.forEach(d => {
            if (d && d.w) familyRootSet.add(String(d.w).trim().toLowerCase());
          });
        }
      } catch (e) {}
    }

    const scored = [];
    for (let i = 0; i < index.length; i++) {
      const e = index[i];
      let score = 0;
      let matchedMorph = '';

      if (e.wLow === q) {
        score = 100;
      } else if (e.wLow.startsWith(q)) {
        score = 85;
      } else if (e.wLow.includes(q)) {
        score = 70;
      } else if (familyRootSet.size > 0 && familyRootSet.has(e.wLow)) {
        score = 64;
        matchedMorph = q;
      } else if (e.morphTokens && q.length >= 2 && e.morphTokens.includes(q)) {
        const exactTok = e.morphTokens.includes(`|${q}|`);
        score = exactTok ? 62 : 50;
        if (e.morphPairs) {
          const hitTok = e.morphPairs.find(t => t === q || t.includes(q));
          if (hitTok) matchedMorph = hitTok;
        }
      } else if (e.mLow.includes(q)) {
        score = 45;
      } else if (e.tipLow.includes(q)) {
        score = 30;
      } else {
        continue;
      }

      if (e.mod === currentModule) score += 4;
      const rec = srsMap[srsKey(e.mod, e.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 1) score += 2;

      scored.push({
        ...e,
        lv,
        score,
        matchedMorph
      });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.wLow.length !== b.wLow.length) return a.wLow.length - b.wLow.length;
      return a.wLow.localeCompare(b.wLow);
    });

    // Deduplicate across modules so identical word appears once (preferring higher score / currentModule)
    const out = [];
    const byWord = new Map();
    for (let i = 0; i < scored.length; i++) {
      const hit = scored[i];
      const existing = byWord.get(hit.wLow);
      if (existing) {
        if (hit.mod !== existing.mod && !existing.otherMods.includes(hit.mod)) {
          existing.otherMods.push(hit.mod);
        }
        continue;
      }
      if (out.length >= limit) continue;
      const rec = { ...hit, otherMods: [] };
      byWord.set(hit.wLow, rec);
      out.push(rec);
    }
    return out;
  }

  function searchCmdpNotesAndKb(data, qRaw, maxResults) {
    const q = String(qRaw || '').trim().toLowerCase();
    const limit = Number(maxResults) || 12;
    const results = [];

    const notes = Array.isArray(data && data.notes) ? data.notes : [];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (!n || !n.id) continue;
      const title = String(n.title || '');
      const src = String(n.source || '');
      const tags = Array.isArray(n.tags) ? n.tags.join(' ') : '';
      const idStr = String(n.id || '');
      const promptStr = String(n.prompt || '');

      let score = 0;
      if (!q) {
        score = (data.masteredSet && !data.masteredSet.has(n.id)) ? 20 : 10;
      } else if (idStr.toLowerCase() === q || title.toLowerCase().includes(q)) {
        score = 80;
      } else if (tags.toLowerCase().includes(q) || src.toLowerCase().includes(q)) {
        score = 60;
      } else if (promptStr.toLowerCase().includes(q)) {
        score = 40;
      } else {
        continue;
      }
      if (n.module === currentModule) score += 3;

      const mm = CMDP_MOD_META[n.module] || { icon: '📝', short: n.module };
      results.push({
        kind: 'note',
        score,
        mod: n.module,
        id: n.id,
        icon: mm.icon,
        badge: `${mm.short} · 笔记 ${n.id}`,
        title: title || n.id,
        meta: [src, Array.isArray(n.tags) && n.tags.length ? n.tags.slice(0, 3).map(t => '#' + t).join(' ') : ''].filter(Boolean).join(' · ')
      });
    }

    const kbList = Array.isArray(data && data.knowledge) ? data.knowledge : [];
    for (let i = 0; i < kbList.length; i++) {
      const kb = kbList[i];
      if (!kb || !kb.id) continue;
      const mm = CMDP_MOD_META[kb.module] || { icon: '📚', short: kb.module };

      if (kb.type === 'tips') {
        const items = Array.isArray(kb.items) ? kb.items : [];
        for (let ti = 0; ti < items.length; ti++) {
          const tip = items[ti];
          if (!tip || !tip.text) continue;
          const rawTxt = typeof stripRich === 'function' ? stripRich(tip.text) : String(tip.text);
          const tagStr = String(tip.tag || '');
          const srcStr = String(tip.source || '');
          let score = 0;
          if (!q) {
            if (!tip.pinned) continue;
            score = 24;
          } else if (rawTxt.toLowerCase().includes(q)) {
            score = 72;
          } else if (tagStr.toLowerCase().includes(q) || srcStr.toLowerCase().includes(q)) {
            score = 56;
          } else {
            continue;
          }
          if (kb.module === currentModule) score += 3;
          results.push({
            kind: 'kb',
            score,
            mod: kb.module,
            id: kb.id,
            icon: tip.pinned ? '📌' : '💡',
            badge: `${mm.short} · 随手技巧`,
            title: rawTxt.length > 74 ? rawTxt.slice(0, 74) + '…' : rawTxt,
            meta: [tagStr ? '#' + tagStr : '', srcStr].filter(Boolean).join(' · ')
          });
        }
        continue;
      }

      const title = String(kb.title || '');
      const sub = String(kb.subtitle || '');
      const tags = Array.isArray(kb.tags) ? kb.tags.join(' ') : '';
      const bodyStr = String(kb.body || '');
      let itemsBlob = '';
      if (Array.isArray(kb.items)) {
        itemsBlob = kb.items.map(it => (it && typeof it === 'object' ? it.text : it) || '').join(' ');
      }
      let rowsBlob = '';
      if (Array.isArray(kb.rows)) {
        rowsBlob = kb.rows.map(r => (Array.isArray(r) ? r.join(' ') : '')).join(' ');
      }

      let score = 0;
      if (!q) {
        score = kb.pinned ? 22 : 8;
      } else if (title.toLowerCase().includes(q) || String(kb.id).toLowerCase() === q) {
        score = 78;
      } else if (sub.toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
        score = 58;
      } else if (bodyStr.toLowerCase().includes(q) || itemsBlob.toLowerCase().includes(q) || rowsBlob.toLowerCase().includes(q)) {
        score = 42;
      } else {
        continue;
      }
      if (kb.module === currentModule) score += 3;

      results.push({
        kind: 'kb',
        score,
        mod: kb.module,
        id: kb.id,
        icon: kb.type === 'table' ? '📊' : (kb.type === 'rules' ? '📋' : '📚'),
        badge: `${mm.short} · 知识卡 ${kb.id}`,
        title: title || kb.id,
        meta: [sub, Array.isArray(kb.tags) && kb.tags.length ? kb.tags.slice(0, 3).map(t => '#' + t).join(' ') : ''].filter(Boolean).join(' · ')
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  function searchCmdpCommands(qRaw) {
    const q = String(qRaw || '').trim().toLowerCase();
    const all = getCmdpCommands();
    if (!q) return all;
    const tokens = q.split(/\s+/).filter(Boolean);
    return all.filter(cmd => {
      const hay = `${cmd.title} ${cmd.meta} ${cmd.keywords}`.toLowerCase();
      return tokens.every(tk => hay.includes(tk));
    });
  }

  function renderCmdpVocabItemHtml(entry, idx, isActive) {
    const mm = CMDP_MOD_META[entry.mod] || { icon: '📦', short: entry.mod };
    const meanHtml = entry.m
      ? (typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(entry.m, 'inline', { w: entry.w, tip: entry.tip, k: entry.k, showCountability: true })
        : escapeHtml(entry.m))
      : '<span style="color:var(--ink-faint);">（点击查看详情）</span>';
    const morphHtml = typeof renderWordMorphologyStrip === 'function'
      ? renderWordMorphologyStrip(entry.w, entry.m, entry.k, { compact: true, maxDerivs: 4 })
      : '';
    const matchHint = entry.matchedMorph
      ? `<span class="cmdp-match-badge">🌱 派生/变形命中：${escapeHtml(entry.matchedMorph)}</span>`
      : '';
    const wrongHint = entry.wrong > 0
      ? `<span class="cmdp-wrong-badge">误 ${entry.wrong}</span>`
      : '';
    const extraModsTxt = (Array.isArray(entry.otherMods) && entry.otherMods.length)
      ? ` +${entry.otherMods.map(m => (CMDP_MOD_META[m] && CMDP_MOD_META[m].short) || m).join('/')}`
      : '';

    return `
      <div class="cmdp-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            ${renderCmdpSrsDot(entry.lv)}
            <strong class="cmdp-word-text">${escapeHtml(entry.w)}</strong>
            <span class="cmdp-mod-badge">${mm.icon} ${escapeHtml(mm.short)} · ${escapeHtml(entry.tier)} ${escapeHtml(entry.part)}${escapeHtml(extraModsTxt)}</span>
            ${wrongHint}
            ${matchHint}
          </div>
          <div class="cmdp-item-meta">${meanHtml}</div>
          ${morphHtml ? `<div class="cmdp-morph-box">${morphHtml}</div>` : ''}
        </div>
        <div class="cmdp-item-actions">
          <button type="button" class="btn btn-sm" data-speak="${escapeHtml(entry.w)}" title="朗读（不关闭面板）">🔊</button>
          ${entry.packId ? `<button type="button" class="btn btn-sm" data-cmdp-act="pack" data-cmdp-idx="${idx}" title="跳转到对应词包定位该词">📦 看词包</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" data-cmdp-act="train" data-cmdp-idx="${idx}" title="直接用该词包或错词队列开始训练">🎯 去训练</button>
        </div>
      </div>
    `;
  }

  function renderCmdpNoteKbItemHtml(entry, idx, isActive) {
    return `
      <div class="cmdp-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            <span class="cmdp-item-icon">${entry.icon}</span>
            <strong>${escapeHtml(entry.title)}</strong>
            <span class="cmdp-mod-badge">${escapeHtml(entry.badge)}</span>
          </div>
          ${entry.meta ? `<div class="cmdp-item-meta">${escapeHtml(entry.meta)}</div>` : ''}
        </div>
        <div class="cmdp-item-actions">
          <button type="button" class="btn btn-sm" data-cmdp-act="open" data-cmdp-idx="${idx}">打开 →</button>
        </div>
      </div>
    `;
  }

  function renderCmdpCommandItemHtml(cmd, idx, isActive) {
    return `
      <div class="cmdp-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            <span class="cmdp-item-icon">${cmd.icon}</span>
            <strong>${escapeHtml(cmd.title)}</strong>
          </div>
          <div class="cmdp-item-meta">${escapeHtml(cmd.meta)}</div>
        </div>
        <div class="cmdp-item-actions">
          <span class="cmdp-enter-hint">Enter ↵</span>
        </div>
      </div>
    `;
  }

  function renderDictScopeEmptyHtml() {
    const m = dictState.manifest;
    const unmountedBanner = (!dictState.mounted && dictState.manifestFailed)
      ? `<div class="dict-fallback-tip">ℹ️ 本地分片大词典未挂载，当前仅检索本库词条</div>`
      : '';
    const statusLine = m
      ? `<div class="dict-status-line">📚 已挂载本地离线大词典 · <strong>${Number(m.totalEntries || 0).toLocaleString()}</strong> 词条${m.totalPhrases ? ` + <strong>${Number(m.totalPhrases).toLocaleString()}</strong> 习语短语` : ''}</div>`
      : (dictState.mounted
        ? `<div class="dict-status-line">📚 离线词典分片已就绪 · 支持英汉 / 汉英 / 词形还原 / 习语短语</div>`
        : '');
    const samples = ['mitigated', '缓解', 'cut corners', 'brush up on', 'alleviate'];
    const sampleChips = samples.map(s =>
      `<button type="button" class="dict-quick-chip" data-dict-quick-q="${escapeHtml(s)}">${escapeHtml(s)}</button>`
    ).join('');
    const histList = loadDictHistoryFromMemory().slice(0, 15);
    const histChips = histList.length
      ? `<div class="dict-quick-row"><span class="dict-quick-label">最近查词：</span>${histList.map(h =>
        `<button type="button" class="dict-quick-chip" data-dict-quick-q="${escapeHtml(h)}">${escapeHtml(h)}</button>`
      ).join('')}</div>`
      : '';
    return `
      <div class="dict-empty-wrap">
        ${unmountedBanner}
        ${statusLine}
        <div class="dict-empty-title">输入英文单词、变形词（如 <code>mitigated</code> / <code>children</code>）、习语短语或中文释义</div>
        <div class="dict-quick-row"><span class="dict-quick-label">试试查询：</span>${sampleChips}</div>
        ${histChips}
      </div>
    `;
  }

  function paintDictScopeView(resultsEl, statEl, q, dtMs, opts) {
    const data = getMergedData();
    const list = cmdpState.dictResults || [];
    const unmountedTip = (!dictState.mounted && dictState.manifestFailed)
      ? `<div class="dict-fallback-tip">ℹ️ 本地分片大词典未挂载，当前仅检索本库词条</div>`
      : '';

    if (!list.length) {
      cmdpState.items = [];
      cmdpState.activeIdx = -1;
      const hasVlRet = Boolean(
        typeof window !== 'undefined' &&
        window.__VL_RETURN_CTX__ &&
        typeof window.restoreVisualLexiconReturnCtx === 'function'
      );
      const vlRetBar = hasVlRet
        ? `<div class="dict-vl-return-bar"><button type="button" class="btn btn-sm dict-vl-return-btn" data-vl-return-gallery="1" title="返回刚才浏览的辨析图鉴">← 返回辨析图鉴</button></div>`
        : '';
      resultsEl.innerHTML = `${vlRetBar}${unmountedTip}<div class="cmdp-empty">未找到与「<strong>${escapeHtml(q)}</strong>」匹配的离线词典或本库词条，请检查拼写或换个关键词试试。</div>`;
      resultsEl.scrollTop = 0;
      if (statEl) statEl.textContent = `未找到匹配 · ${dtMs}ms`;
      return;
    }

    const activeIdx = Math.max(0, Math.min(list.length - 1, cmdpState.dictActiveIdx || 0));
    cmdpState.dictActiveIdx = activeIdx;
    const activeEntry = list[activeIdx];
    const detailHtml = renderDictDetailCardHtml(activeEntry, data);

    const flatItems = [];
    let candHtml = '';
    if (list.length > 1) {
      const rows = list.map((it, idx) => {
        flatItems.push({ type: 'dict', payload: it });
        return renderDictCandidateRowHtml(it, idx, idx === activeIdx);
      }).join('');
      candHtml = `<div class="cmdp-group-title">📖 相关候选词条（${list.length}）</div>${rows}`;
    } else {
      flatItems.push({ type: 'dict', payload: activeEntry });
    }

    cmdpState.items = flatItems;
    cmdpState.activeIdx = activeIdx;
    resultsEl.innerHTML = `${unmountedTip}${detailHtml}${candHtml}`;
    if (typeof ensureVisualLexiconLoaded === 'function' && typeof lookupVisualGroupsForWord === 'function' && typeof renderVisualLexiconCardHtml === 'function') {
      const vlSlot = typeof resultsEl.querySelector === 'function' ? resultsEl.querySelector('[data-dict-vl-slot]') : null;
      if (vlSlot) {
        const slotWord = vlSlot.getAttribute('data-dict-vl-slot') || '';
        const slotAlt = vlSlot.getAttribute('data-dict-vl-alt') || '';
        ensureVisualLexiconLoaded().then(lex => {
          if (!lex || !vlSlot.isConnected) return;
          let hits = lookupVisualGroupsForWord(slotWord, { allowFamilyFallback: true });
          if (!hits.length && slotAlt) hits = lookupVisualGroupsForWord(slotAlt, { allowFamilyFallback: true });
          if (!hits.length) return;
          const cardHtml = renderVisualLexiconCardHtml(hits, hits[0].matchedWord, {
            context: 'dict',
            currentDictWord: slotWord,
            familyBridgeWord: hits[0].familyBridgeWord || ''
          });
          const metaTxt = hits.length > 1 ? `命中 ${hits.length} 组 · 点词切换/跳转` : '点图形或词条切换/跳转';
          vlSlot.style.display = '';
          vlSlot.removeAttribute('data-dict-vl-slot');
          vlSlot.innerHTML = `<details class="dict-visual-details" open><summary class="dict-visual-summary"><span>🎨 场景图解 &amp; 易混辨析</span><span class="dict-visual-summary-meta">${escapeHtml(metaTxt)}</span></summary><div class="dict-visual-body">${cardHtml}</div></details>`;
        }).catch(() => {});
      }
    }
    if (!(opts && opts.preserveScroll)) {
      resultsEl.scrollTop = 0;
    }
    if (statEl) {
      const altDLbl = typeof formatShortcutLabel === 'function' ? formatShortcutLabel('Alt+D') : 'Alt+D';
      statEl.textContent = `📖 词典命中 ${list.length} 条 · ${dtMs}ms · ${altDLbl} 随时查词`;
    }
  }

  function renderCommandPaletteResults() {
    const resultsEl = document.getElementById('cmdp-results');
    const statEl = document.getElementById('cmdp-stat');
    const boxEl = document.querySelector('#cmdp-modal .cmdp-box');
    if (!resultsEl) return;

    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const data = getMergedData();
    const q = (cmdpState.query || '').trim();
    const scope = cmdpState.scope || 'all';
    if (boxEl && boxEl.classList) {
      boxEl.classList.toggle('is-dict-mode', scope === 'dict' || scope === 'visuals');
      boxEl.classList.toggle('is-visuals-mode', scope === 'visuals');
    }

    // ---- Scope: 🎨 辨析 (Visual Disambiguation Lexicon Interactive Gallery) ----
    if (scope === 'visuals') {
      const seq = ++cmdpState.visualSearchSeq;
      cmdpState.items = [];
      cmdpState.activeIdx = -1;

      const paintVisuals = () => {
        if (typeof renderVisualLexiconBrowserHtml !== 'function') {
          resultsEl.innerHTML = '<div class="cmdp-empty">场景图解辨析图鉴引擎暂不可用。</div>';
          if (statEl) statEl.textContent = '🎨 辨析图鉴暂不可用';
          return;
        }
        const freshData = typeof getMergedData === 'function' ? getMergedData() : data;
        resultsEl.innerHTML = renderVisualLexiconBrowserHtml({
          query: cmdpState.query,
          filter: cmdpState.visualFilter || 'all',
          onlyMyVocab: Boolean(cmdpState.visualOnlyMyVocab),
          activeGroupId: cmdpState.visualActiveGroupId || '',
          activeWord: cmdpState.visualActiveWord || '',
          data: freshData,
          pageLimit: cmdpState.visualPageLimit || 36,
          embedMode: 'cmdp'
        });
        if (statEl) {
          const st = typeof getVisualLexiconStats === 'function' ? getVisualLexiconStats() : null;
          if (st && st.ready) {
            const lkTxt = st.lookalikeCount ? ` · 含 ${st.lookalikeCount} 组形近词` : '';
            statEl.textContent = `🎨 辨析图鉴 · 共 ${st.groupCount} 组 · ${st.wordCount} 词${lkTxt}`;
          } else {
            statEl.textContent = '🎨 辨析图鉴分片未挂载';
          }
        }
      };

      const readyLex = typeof getVisualLexiconSync === 'function' ? getVisualLexiconSync() : null;
      if (readyLex) {
        paintVisuals();
      } else if (typeof ensureVisualLexiconLoaded === 'function') {
        resultsEl.innerHTML = '<div class="dict-loading-row">正在加载场景图解与易混词辨析图鉴…</div>';
        if (statEl) statEl.textContent = '加载辨析图鉴中…';
        ensureVisualLexiconLoaded().then(() => {
          if (!cmdpState.open || cmdpState.scope !== 'visuals' || seq !== cmdpState.visualSearchSeq) return;
          paintVisuals();
        }).catch(() => {
          if (!cmdpState.open || cmdpState.scope !== 'visuals' || seq !== cmdpState.visualSearchSeq) return;
          resultsEl.innerHTML = '<div class="cmdp-empty">场景图解分片加载失败，请确认 <code>dict/visuals.js</code> 目录完整。</div>';
          if (statEl) statEl.textContent = '🎨 辨析图鉴加载失败';
        });
      } else {
        paintVisuals();
      }
      return;
    }

    // ---- Scope: 📖 词典 (Async lazy-shard bidirectional lookup) ----
    if (scope === 'dict') {
      const seq = ++cmdpState.dictSearchSeq;
      if (!q) {
        cmdpState.dictResults = [];
        cmdpState.dictActiveIdx = 0;
        cmdpState.items = [];
        cmdpState.activeIdx = -1;
        resultsEl.innerHTML = renderDictScopeEmptyHtml();
        if (statEl) {
          const altDLbl = typeof formatShortcutLabel === 'function' ? formatShortcutLabel('Alt+D') : 'Alt+D';
          statEl.textContent = `${altDLbl} 随时呼出离线大词典 · 不中断当前训练`;
        }
        ensureDictManifest().then(() => {
          if (cmdpState.open && cmdpState.scope === 'dict' && !(cmdpState.query || '').trim() && seq === cmdpState.dictSearchSeq) {
            resultsEl.innerHTML = renderDictScopeEmptyHtml();
          }
        });
        return;
      }

      cmdpState.dictLoading = true;
      resultsEl.innerHTML = `<div class="dict-loading-row">正在检索离线词典「${escapeHtml(q)}」…</div>`;
      if (statEl) statEl.textContent = '检索中…';

      searchOfflineDict(q, data, { limit: 14 }).then(res => {
        if (!cmdpState.open || cmdpState.scope !== 'dict' || seq !== cmdpState.dictSearchSeq) return;
        cmdpState.dictLoading = false;
        cmdpState.dictResults = res.results || [];
        cmdpState.dictActiveIdx = 0;
        cmdpState.dictSelectedMod = '';
        if (cmdpState.dictResults.length) pushDictHistory(q);
        const dt = Math.max(0, Math.round((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0));
        paintDictScopeView(resultsEl, statEl, q, dt);
      }).catch(() => {
        if (!cmdpState.open || cmdpState.scope !== 'dict' || seq !== cmdpState.dictSearchSeq) return;
        cmdpState.dictLoading = false;
        resultsEl.innerHTML = `<div class="cmdp-empty">离线词典检索遇到异常，请重试。</div>`;
      });
      return;
    }

    const flatItems = [];
    const htmlChunks = [];

    const pushGroup = (title, rowsHtml) => {
      if (!rowsHtml) return;
      htmlChunks.push(`<div class="cmdp-group-title">${title}</div>${rowsHtml}`);
    };

    if (!q) {
      if (scope === 'all' || scope === 'commands') {
        const cmds = scope === 'commands' ? getCmdpCommands() : getCmdpCommands().filter(c => c.featured).slice(0, 10);
        const rows = cmds.map(cmd => {
          const idx = flatItems.length;
          flatItems.push({ type: 'command', payload: cmd });
          return renderCmdpCommandItemHtml(cmd, idx, idx === 0);
        }).join('');
        pushGroup(scope === 'commands' ? '⚡ 全部快捷操作' : '⚡ 常用快捷跳转', rows);
      }

      if (scope === 'all' || scope === 'vocab') {
        const weakLimit = scope === 'vocab' ? 12 : 6;
        const weakWords = collectCmdpWeakWords(data, weakLimit);
        if (weakWords.length) {
          const rows = weakWords.map(wObj => {
            const idx = flatItems.length;
            flatItems.push({ type: 'vocab', payload: wObj });
            return renderCmdpVocabItemHtml(wObj, idx, idx === 0);
          }).join('');
          pushGroup(`📌 全局优先温习生疏词 L1（${weakWords.length}）`, rows);
        } else if (scope === 'vocab') {
          htmlChunks.push(`<div class="cmdp-empty">✨ 当前 L1 生疏温习已全部完成！输入任意英文单词、派生词（如 <code>observation</code>）或中文释义即可全站秒查。</div>`);
        }
      }

      if (scope === 'notes') {
        const recentNk = searchCmdpNotesAndKb(data, '', 10);
        if (recentNk.length) {
          const rows = recentNk.map(nk => {
            const idx = flatItems.length;
            flatItems.push({ type: nk.kind, payload: nk });
            return renderCmdpNoteKbItemHtml(nk, idx, idx === 0);
          }).join('');
          pushGroup('📝 待复习笔记与置顶锦囊', rows);
        } else {
          htmlChunks.push(`<div class="cmdp-empty">输入关键词即可检索全部四科笔记、知识卡与随手技巧。</div>`);
        }
      }
    } else {
      if (scope === 'all' || scope === 'vocab') {
        const vocabHits = searchCmdpVocab(data, q, 18);
        if (vocabHits.length) {
          const rows = vocabHits.map(v => {
            const idx = flatItems.length;
            flatItems.push({ type: 'vocab', payload: v });
            return renderCmdpVocabItemHtml(v, idx, idx === 0);
          }).join('');
          pushGroup(`📦 全站词库匹配（前 ${vocabHits.length} 条）`, rows);
        }
      }

      if (scope === 'all' || scope === 'notes') {
        const nkHits = searchCmdpNotesAndKb(data, q, scope === 'notes' ? 20 : 10);
        if (nkHits.length) {
          const rows = nkHits.map(nk => {
            const idx = flatItems.length;
            flatItems.push({ type: nk.kind, payload: nk });
            return renderCmdpNoteKbItemHtml(nk, idx, idx === 0);
          }).join('');
          pushGroup(`📝 笔记与知识 / 技巧（${nkHits.length}）`, rows);
        }
      }

      if (scope === 'all' || scope === 'commands') {
        const cmdHits = searchCmdpCommands(q);
        if (cmdHits.length) {
          const rows = cmdHits.map(cmd => {
            const idx = flatItems.length;
            flatItems.push({ type: 'command', payload: cmd });
            return renderCmdpCommandItemHtml(cmd, idx, idx === 0);
          }).join('');
          pushGroup(`⚡ 快捷操作（${cmdHits.length}）`, rows);
        }
      }

      if (!flatItems.length && scope !== 'all') {
        htmlChunks.push(`<div class="cmdp-empty">未找到与「<strong>${escapeHtml(q)}</strong>」匹配的词条、笔记或命令，换个关键词或切换上方作用域试试。</div>`);
      }
    }

    cmdpState.items = flatItems;
    cmdpState.activeIdx = flatItems.length ? 0 : -1;
    resultsEl.innerHTML = htmlChunks.join('');

    const dt = Math.max(0, Math.round((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0));
    if (statEl) {
      const ctrlKLbl = typeof formatShortcutLabel === 'function' ? formatShortcutLabel('Ctrl+K') : 'Ctrl+K';
      const altDLbl = typeof formatShortcutLabel === 'function' ? formatShortcutLabel('Alt+D') : 'Alt+D';
      statEl.textContent = q
        ? `共 ${flatItems.length} 条结果 · ${dt}ms`
        : `${ctrlKLbl} 随时呼出 · ${altDLbl} 离线词典`;
    }

    // In `all` scope with non-empty query, asynchronously append top offline dictionary hits!
    if (scope === 'all' && q) {
      const seq = ++cmdpState.dictSearchSeq;
      searchOfflineDict(q, data, { limit: 4 }).then(res => {
        if (!cmdpState.open || cmdpState.scope !== 'all' || seq !== cmdpState.dictSearchSeq) return;
        const dictHits = (res.results || []).filter(r => r.fromDict || !flatItems.some(fi => fi.type === 'vocab' && fi.payload && fi.payload.wLow === r.wordLow)).slice(0, 4);
        if (!dictHits.length) {
          if (!cmdpState.items.length) {
            resultsEl.innerHTML = `<div class="cmdp-empty">未找到与「<strong>${escapeHtml(q)}</strong>」匹配的词条、笔记或命令，换个关键词或切换「📖 词典」试试。</div>`;
          }
          return;
        }
        const hadEmpty = cmdpState.items.length === 0;
        const rows = dictHits.map(d => {
          const idx = cmdpState.items.length;
          cmdpState.items.push({ type: 'dict-preview', payload: d });
          return renderDictCandidateRowHtml(d, idx, hadEmpty && idx === 0);
        }).join('');
        const block = `<div class="cmdp-group-title">📖 离线词典速查（点击展开详情）</div>${rows}`;
        resultsEl.insertAdjacentHTML('beforeend', block);
        if (hadEmpty) cmdpState.activeIdx = 0;
        if (statEl) statEl.textContent = `共 ${cmdpState.items.length} 条结果 · 含离线词典`;
      }).catch(() => {});
    }
  }

  function updateCmdpActiveHighlight(nextIdx) {
    const resultsEl = document.getElementById('cmdp-results');
    if (!resultsEl || !cmdpState.items.length) return;
    const len = cmdpState.items.length;
    const clamped = ((nextIdx % len) + len) % len;
    cmdpState.activeIdx = clamped;

    if (cmdpState.scope === 'dict' && cmdpState.dictResults.length > 1) {
      cmdpState.dictActiveIdx = clamped;
      cmdpState.dictSelectedMod = '';
      paintDictScopeView(resultsEl, document.getElementById('cmdp-stat'), (cmdpState.query || '').trim(), 0);
      const actNode = resultsEl.querySelector(`.cmdp-item[data-cmdp-idx="${clamped}"]`);
      if (actNode && typeof actNode.scrollIntoView === 'function') actNode.scrollIntoView({ block: 'nearest' });
      return;
    }

    const nodes = resultsEl.querySelectorAll('.cmdp-item');
    for (let i = 0; i < nodes.length; i++) {
      const isAct = Number(nodes[i].dataset.cmdpIdx) === clamped;
      nodes[i].classList.toggle('is-active', isAct);
      nodes[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
      if (isAct && typeof nodes[i].scrollIntoView === 'function') {
        nodes[i].scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function executeCmdpItem(idx, actionOverride) {
    const entry = cmdpState.items[idx];
    if (!entry) return;

    if (entry.type === 'dict-preview') {
      const w = entry.payload && entry.payload.word ? entry.payload.word : cmdpState.query;
      openDictLookup(w);
      return;
    }

    if (entry.type === 'dict') {
      if (idx !== cmdpState.dictActiveIdx) {
        cmdpState.dictActiveIdx = idx;
        cmdpState.dictSelectedMod = '';
        paintDictScopeView(document.getElementById('cmdp-results'), document.getElementById('cmdp-stat'), (cmdpState.query || '').trim(), 0);
      } else if (entry.payload && entry.payload.word) {
        if (typeof speakWord === 'function') speakWord(entry.payload.word, { rate: 1.0 });
        else if (typeof speakEnglish === 'function') speakEnglish(entry.payload.word, 1.0);
      }
      return;
    }

    if (entry.type === 'command') {
      closeCommandPalette(false);
      if (entry.payload && typeof entry.payload.run === 'function') {
        entry.payload.run();
      }
      const vlModalEl = typeof document !== 'undefined' ? document.getElementById('visual-lex-modal') : null;
      const vlOpen = Boolean(vlModalEl && vlModalEl.classList && vlModalEl.classList.contains('open'));
      if (!cmdpState.open && !vlOpen && typeof resumeDrillTimerFromModal === 'function') {
        resumeDrillTimerFromModal();
      }
      return;
    }

    if (entry.type === 'note') {
      closeCommandPalette(false);
      jumpToNoteById(entry.payload.mod, entry.payload.id);
      return;
    }

    if (entry.type === 'kb') {
      closeCommandPalette(false);
      jumpToKbById(entry.payload.mod, entry.payload.id);
      return;
    }

    if (entry.type === 'vocab') {
      const v = entry.payload;
      const act = actionOverride || (v.isWeakDefault ? 'train' : (v.packId ? 'pack' : 'train'));
      closeCommandPalette(false);
      if (act === 'train') {
        if (v.isWeakDefault && typeof launchWeakReviewForModule === 'function') {
          launchWeakReviewForModule(v.mod);
        } else if (v.packId && typeof launchTrainerForPack === 'function') {
          launchTrainerForPack(v.mod, v.packId);
        } else if (typeof launchWeakReviewForModule === 'function') {
          launchWeakReviewForModule(v.mod);
        } else {
          jumpToModuleCheckpoint(v.mod, 'train');
        }
      } else {
        jumpToPackAndWord(v.mod, v.packId, v.w);
      }
    }
  }

  function syncCmdpModalityUi() {
    if (typeof document === 'undefined') return;
    const touch = typeof isTouchInputMode === 'function' && isTouchInputMode();
    const fmt = typeof formatShortcutLabel === 'function' ? formatShortcutLabel : (s => s);
    const closeBtn = document.getElementById('btn-close-cmdp');
    if (closeBtn) {
      closeBtn.textContent = touch ? '✕' : 'Esc';
      closeBtn.title = touch ? '关闭' : `关闭（${fmt('Esc')}）`;
      if (typeof closeBtn.setAttribute === 'function') closeBtn.setAttribute('aria-label', '关闭');
    }
    const dictBtn = document.getElementById('btn-cmdp-dict-trigger');
    if (dictBtn) {
      const altDLbl = fmt('Alt+D');
      dictBtn.title = touch ? '切换至离线双语大词典' : `切换至离线双语大词典（${altDLbl}）`;
      dictBtn.textContent = `📖 词典 (${altDLbl})`;
    }
    const footEl = document.querySelector && document.querySelector('#cmdp-modal .cmdp-foot > span:first-child');
    if (footEl) {
      footEl.innerHTML = `<kbd>↑</kbd><kbd>↓</kbd> 选择 · <kbd>Enter</kbd> 打开 · <kbd>${escapeHtml(fmt('Alt+D'))}</kbd> 词典 · <kbd>${escapeHtml(fmt('Esc'))}</kbd> 关闭`;
    }
    const inputEl = document.getElementById('cmdp-input');
    if (inputEl) {
      let curScope = 'all';
      try {
        if (cmdpState && cmdpState.scope) curScope = cmdpState.scope;
      } catch (e) {}
      inputEl.placeholder = curScope === 'visuals'
        ? '搜易混词 / 形近词 / 中文含义或词群标题...'
        : (curScope === 'dict'
          ? (touch
            ? '查英文单词 / 词形变形 / 牛津习语短语 / 中文反查...'
            : `查英文单词 / 词形变形 / 牛津习语短语 / 中文反查（${fmt('Alt+D')}）...`)
          : '查全站词库 / 派生词 / 笔记 / 技巧，或输入快捷命令...');
    }
  }

  function ensureDictPaletteUi() {
    if (typeof document === 'undefined') return;
    const tabsEl = document.getElementById('cmdp-tabs');
    if (tabsEl) {
      const existingTabs = typeof tabsEl.querySelectorAll === 'function' ? Array.from(tabsEl.querySelectorAll('.cmdp-tab')) : [];
      const hasDictTab = Boolean(
        (typeof tabsEl.querySelector === 'function' && tabsEl.querySelector('[data-cmdp-scope="dict"]')) ||
        existingTabs.some(c => c && c.dataset && c.dataset.cmdpScope === 'dict')
      );
      const visualsTabEl = (typeof tabsEl.querySelector === 'function' && tabsEl.querySelector('[data-cmdp-scope="visuals"]'))
        || existingTabs.find(c => c && c.dataset && c.dataset.cmdpScope === 'visuals')
        || null;
      if (!hasDictTab) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cmdp-tab';
        btn.dataset.cmdpScope = 'dict';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', 'false');
        btn.textContent = '📖 词典';
        if (visualsTabEl && visualsTabEl.parentNode === tabsEl && typeof tabsEl.insertBefore === 'function') {
          tabsEl.insertBefore(btn, visualsTabEl);
        } else if (typeof tabsEl.appendChild === 'function') {
          tabsEl.appendChild(btn);
        }
      }
      if (!visualsTabEl) {
        const vBtn = document.createElement('button');
        vBtn.type = 'button';
        vBtn.className = 'cmdp-tab';
        vBtn.dataset.cmdpScope = 'visuals';
        vBtn.setAttribute('role', 'tab');
        vBtn.setAttribute('aria-selected', 'false');
        vBtn.textContent = '🎨 辨析';
        if (typeof tabsEl.appendChild === 'function') tabsEl.appendChild(vBtn);
      }
    }
    const headEl = document.querySelector('#cmdp-modal .cmdp-head');
    if (headEl && typeof headEl.querySelector === 'function' && !headEl.querySelector('#btn-cmdp-dict-trigger')) {
      const dictBtn = document.createElement('button');
      dictBtn.type = 'button';
      dictBtn.id = 'btn-cmdp-dict-trigger';
      dictBtn.className = 'btn btn-sm cmdp-dict-trigger-btn';
      const altDLbl = typeof formatShortcutLabel === 'function' ? formatShortcutLabel('Alt+D') : 'Alt+D';
      dictBtn.title = `切换至离线双语大词典（${altDLbl}）`;
      dictBtn.textContent = `📖 词典 (${altDLbl})`;
      const closeBtn = document.getElementById('btn-close-cmdp');
      if (closeBtn && closeBtn.parentNode === headEl && typeof headEl.insertBefore === 'function') {
        headEl.insertBefore(dictBtn, closeBtn);
      } else if (typeof headEl.appendChild === 'function') {
        headEl.appendChild(dictBtn);
      }
    }
    syncCmdpModalityUi();
  }

  function syncCmdpScopeTabs() {
    ensureDictPaletteUi();
    const tabsEl = document.getElementById('cmdp-tabs');
    if (tabsEl) {
      tabsEl.querySelectorAll('.cmdp-tab').forEach(btn => {
        const isAct = btn.dataset.cmdpScope === cmdpState.scope;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
    }
    const headDictBtn = document.getElementById('btn-cmdp-dict-trigger');
    if (headDictBtn && headDictBtn.classList) {
      headDictBtn.classList.toggle('active', cmdpState.scope === 'dict');
    }
    syncCmdpModalityUi();
  }

  function openCommandPalette(initialQuery, opts) {
    if (isStrictExamActive()) return;
    ensureDictPaletteUi();
    const modalEl = document.getElementById('cmdp-modal');
    const inputEl = document.getElementById('cmdp-input');
    if (!modalEl) return;

    if (!cmdpState.open) {
      cmdpState.prevFocusEl = document.activeElement || null;
    }
    cmdpState.open = true;
    const reqScope = opts && opts.scope;
    cmdpState.scope = ['all', 'vocab', 'notes', 'commands', 'dict', 'visuals'].includes(reqScope) ? reqScope : 'all';
    cmdpState.query = typeof initialQuery === 'string' ? initialQuery.trim() : '';
    cmdpState.dictSelectedMod = '';
    if (opts && typeof opts.filter === 'string') cmdpState.visualFilter = opts.filter;
    if (opts && typeof opts.onlyMyVocab === 'boolean') cmdpState.visualOnlyMyVocab = opts.onlyMyVocab;
    cmdpState.visualActiveGroupId = (opts && typeof opts.activeGroupId === 'string') ? opts.activeGroupId : '';
    cmdpState.visualActiveWord = (opts && typeof opts.activeWord === 'string') ? opts.activeWord : '';
    cmdpState.visualPageLimit = 36;
    loadDictHistoryFromMemory();

    if (inputEl) inputEl.value = cmdpState.query;
    syncCmdpScopeTabs();
    renderCommandPaletteResults();
    modalEl.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();

    if (inputEl) {
      if (typeof focusForExplicitTyping === 'function') {
        focusForExplicitTyping(inputEl, { select: Boolean(cmdpState.query) });
      } else {
        try { inputEl.focus({ preventScroll: true }); }
        catch (e) { try { inputEl.focus(); } catch (__) {} }
        if (cmdpState.query && typeof inputEl.select === 'function') inputEl.select();
      }
    }
    setTimeout(() => {
      if (cmdpState.open) {
        try { getCmdpVocabIndex(getMergedData()); } catch (e) {}
      }
    }, 32);
  }

  function openDictLookup(initialQuery) {
    if (isStrictExamActive()) return false;
    openCommandPalette(typeof initialQuery === 'string' ? initialQuery : '', { scope: 'dict' });
    return true;
  }

  if (typeof window !== 'undefined') {
    window.openDictLookup = openDictLookup;
    window.isStrictExamActive = isStrictExamActive;
    window.resetDictFailedShards = resetDictFailedShards;
    window.__IELTS_DICT_API__ = {
      dictState,
      ensureDictManifest,
      ensureDictLetter,
      ensureDictCn,
      ensureDictPhrases,
      resetFailedShards,
      resetDictFailedShards,
      searchOfflineDict,
      parseDictExchange,
      parseDictTags,
      getInflectionLemmaCandidates,
      addDictWordToNotebook,
      openDictLookup,
      isStrictExamActive
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('online', () => {
        resetFailedShards({ refreshOpen: true });
      });
    }
    if (
      typeof navigator !== 'undefined' &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.addEventListener === 'function'
    ) {
      navigator.serviceWorker.addEventListener('message', ev => {
        const d = ev && ev.data;
        if (d && typeof d === 'object' && d.type === 'DICT_CACHE_DONE') {
          resetFailedShards({ refreshOpen: true });
        }
      });
    }
  }

  let cmdpInputDebounceTimer = null;
  function clearCmdpInputDebounce() {
    if (cmdpInputDebounceTimer) {
      clearTimeout(cmdpInputDebounceTimer);
      cmdpInputDebounceTimer = null;
    }
  }

  function closeCommandPalette(restoreFocus) {
    clearCmdpInputDebounce();
    cmdpState.dictSearchSeq++;
    cmdpState.visualSearchSeq++;
    const modalEl = document.getElementById('cmdp-modal');
    if (!modalEl) return;
    const wasOpen = cmdpState.open || modalEl.classList.contains('open');
    cmdpState.open = false;
    modalEl.classList.remove('open');
    const resultsEl = document.getElementById('cmdp-results');
    if (resultsEl) resultsEl.innerHTML = '';
    const inputEl = document.getElementById('cmdp-input');
    if (inputEl) inputEl.value = '';
    cmdpState.items = [];
    cmdpState.activeIdx = -1;
    cmdpState.dictResults = [];
    cmdpState.dictActiveIdx = 0;
    cmdpState.visualActiveGroupId = '';
    cmdpState.visualActiveWord = '';
    cmdpState.visualPageLimit = 36;
    if (restoreFocus !== false && typeof window !== 'undefined' && window.__VL_RETURN_CTX__) {
      window.__VL_RETURN_CTX__ = null;
    }

    const prev = cmdpState.prevFocusEl;
    cmdpState.prevFocusEl = null;
    if (wasOpen && restoreFocus !== false && typeof resumeDrillTimerFromModal === 'function') {
      resumeDrillTimerFromModal();
    }
    if (wasOpen && restoreFocus !== false && prev && prev.isConnected && typeof prev.focus === 'function') {
      setTimeout(() => {
        if (typeof focusIfKbdMode === 'function') {
          focusIfKbdMode(prev);
        } else {
          try { prev.focus({ preventScroll: true }); }
          catch (e) { try { prev.focus(); } catch (__) {} }
        }
      }, 10);
    }
  }

  (function bindCommandPaletteOnce() {
    if (typeof document === 'undefined') return;
    ensureDictPaletteUi();
    const modalEl = document.getElementById('cmdp-modal');
    const inputEl = document.getElementById('cmdp-input');
    const tabsEl = document.getElementById('cmdp-tabs');
    const resultsEl = document.getElementById('cmdp-results');
    const closeBtn = document.getElementById('btn-close-cmdp');

    // Global click delegation for #btn-open-cmdp, [data-open-cmdp], and [data-open-dict]
    document.addEventListener('click', e => {
      const dictTrigger = e.target && e.target.closest ? e.target.closest('[data-open-dict]') : null;
      if (dictTrigger) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window !== 'undefined' && window.__VL_RETURN_CTX__) {
          window.__VL_RETURN_CTX__ = null;
        }
        if (typeof closeMobileMenu === 'function') closeMobileMenu();
        openDictLookup(dictTrigger.dataset.dictQuery || '');
        return;
      }
      const trigger = e.target && e.target.closest ? e.target.closest('#btn-open-cmdp, [data-open-cmdp]') : null;
      if (!trigger) return;
      e.preventDefault();
      if (typeof closeMobileMenu === 'function') closeMobileMenu();
      const presetQ = trigger.dataset.cmdpQuery || '';
      openCommandPalette(presetQ);
    });

    if (!modalEl) return;

    modalEl.addEventListener('click', e => {
      if (e.target === modalEl) closeCommandPalette(true);
      const headDictBtn = e.target && e.target.closest ? e.target.closest('#btn-cmdp-dict-trigger') : null;
      if (headDictBtn) {
        e.preventDefault();
        clearCmdpInputDebounce();
        cmdpState.scope = 'dict';
        syncCmdpScopeTabs();
        renderCommandPaletteResults();
        if (inputEl) {
          if (!cmdpState.query && typeof focusForExplicitTyping === 'function') focusForExplicitTyping(inputEl);
          else if (typeof focusIfKbdMode === 'function') focusIfKbdMode(inputEl);
          else { try { inputEl.focus({ preventScroll: true }); } catch (_) {} }
        }
      }
    });
    if (closeBtn) {
      closeBtn.addEventListener('click', () => closeCommandPalette(true));
    }

    if (tabsEl) {
      tabsEl.addEventListener('click', e => {
        const tab = e.target && e.target.closest ? e.target.closest('.cmdp-tab') : null;
        if (!tab) return;
        const nextScope = tab.dataset.cmdpScope || 'all';
        if (['all', 'vocab', 'notes', 'commands', 'dict', 'visuals'].includes(nextScope)) {
          clearCmdpInputDebounce();
          if (typeof window !== 'undefined' && window.__VL_RETURN_CTX__) {
            window.__VL_RETURN_CTX__ = null;
          }
          cmdpState.scope = nextScope;
          if (nextScope === 'visuals') {
            cmdpState.visualActiveGroupId = '';
            cmdpState.visualActiveWord = '';
            cmdpState.visualPageLimit = 36;
          }
          syncCmdpScopeTabs();
          renderCommandPaletteResults();
          if (inputEl) {
            if (!cmdpState.query && nextScope === 'dict' && typeof focusForExplicitTyping === 'function') {
              focusForExplicitTyping(inputEl);
            } else if (typeof focusIfKbdMode === 'function') {
              focusIfKbdMode(inputEl);
            } else {
              try { inputEl.focus({ preventScroll: true }); } catch (_) {}
            }
          }
        }
      });
    }

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        cmdpState.query = inputEl.value;
        if (typeof window !== 'undefined' && window.__VL_RETURN_CTX__) {
          window.__VL_RETURN_CTX__ = null;
        }
        if (cmdpState.scope === 'visuals') {
          cmdpState.visualActiveGroupId = '';
          cmdpState.visualActiveWord = '';
          cmdpState.visualPageLimit = 36;
        }
        clearCmdpInputDebounce();
        cmdpInputDebounceTimer = setTimeout(() => {
          cmdpInputDebounceTimer = null;
          if (cmdpState.open) renderCommandPaletteResults();
        }, 100);
      });
    }

    modalEl.addEventListener('keydown', e => {
      if (!cmdpState.open) return;
      if (e.key === 'ArrowDown') {
        if (cmdpState.scope === 'visuals' && !cmdpState.items.length) return;
        e.preventDefault();
        updateCmdpActiveHighlight(cmdpState.activeIdx + 1);
      } else if (e.key === 'ArrowUp') {
        if (cmdpState.scope === 'visuals' && !cmdpState.items.length) return;
        e.preventDefault();
        updateCmdpActiveHighlight(cmdpState.activeIdx - 1);
      } else if (e.key === 'Enter') {
        if (e.isComposing) return;
        const tgt = e.target;
        const isInteractiveOrEmbed = Boolean(
          tgt && tgt.closest && (
            tgt.closest('button, a, summary, select, textarea') ||
            (tgt !== inputEl && tgt.closest('.vl-browser, .dict-detail-card, .vl-card'))
          )
        );
        if (isInteractiveOrEmbed) return;
        e.preventDefault();
        if (cmdpInputDebounceTimer) {
          clearCmdpInputDebounce();
          if (inputEl) cmdpState.query = inputEl.value;
          renderCommandPaletteResults();
          return;
        }
        if (cmdpState.activeIdx >= 0) executeCmdpItem(cmdpState.activeIdx);
      } else if (typeof isEscapeLikeKey === 'function' ? isEscapeLikeKey(e) : e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (cmdpState.scope === 'visuals' && cmdpState.visualActiveGroupId) {
          cmdpState.visualActiveGroupId = '';
          cmdpState.visualActiveWord = '';
          renderCommandPaletteResults();
          return;
        }
        closeCommandPalette(true);
      }
    });

    if (resultsEl) {
      resultsEl.addEventListener('click', e => {
        // 0. Return to Visual Lexicon Gallery chip inside Dict detail header
        const vlReturnBtn = e.target && e.target.closest ? e.target.closest('[data-vl-return-gallery]') : null;
        if (vlReturnBtn) {
          e.preventDefault();
          e.stopPropagation();
          if (typeof window !== 'undefined' && typeof window.restoreVisualLexiconReturnCtx === 'function') {
            window.restoreVisualLexiconReturnCtx();
          }
          return;
        }
        // 1. Speak button or derivative chip: play audio WITHOUT closing palette
        const speakBtn = e.target && e.target.closest ? e.target.closest('[data-speak]') : null;
        if (speakBtn) {
          e.stopPropagation();
          const w = speakBtn.dataset.speak;
          if (w) {
            if (typeof speakWord === 'function') speakWord(w, { rate: 1.0 });
            else if (typeof speakEnglish === 'function') speakEnglish(w, 1.0);
          }
          return;
        }
        // 2. Quick sample / history chip inside dict empty state
        const quickChip = e.target && e.target.closest ? e.target.closest('[data-dict-quick-q]') : null;
        if (quickChip) {
          e.stopPropagation();
          if (typeof window !== 'undefined' && window.__VL_RETURN_CTX__) {
            window.__VL_RETURN_CTX__ = null;
          }
          const qVal = quickChip.dataset.dictQuickQ || '';
          cmdpState.query = qVal;
          if (inputEl) inputEl.value = qVal;
          renderCommandPaletteResults();
          return;
        }
        // 3. Internal Folio jump button inside dict detail card
        const jumpBtn = e.target && e.target.closest ? e.target.closest('[data-dict-jump-mod]') : null;
        if (jumpBtn) {
          e.stopPropagation();
          const jMod = jumpBtn.dataset.dictJumpMod;
          const jPack = jumpBtn.dataset.dictJumpPack;
          const jWord = jumpBtn.dataset.dictJumpWord;
          closeCommandPalette(false);
          jumpToPackAndWord(jMod, jPack, jWord);
          return;
        }
        // 4. Module picker pill inside dict detail card
        const modPill = e.target && e.target.closest ? e.target.closest('[data-dict-pick-mod]') : null;
        if (modPill) {
          e.stopPropagation();
          const m = modPill.dataset.dictPickMod;
          if (MODULE_ORDER.includes(m)) {
            cmdpState.dictSelectedMod = m;
            paintDictScopeView(resultsEl, document.getElementById('cmdp-stat'), (cmdpState.query || '').trim(), 0);
          }
          return;
        }
        // 5. One-click "+ 收入生词本" (non-destructive if already in SRS) & explicit "重置为 L1 今日复习"
        const addBtn = e.target && e.target.closest ? e.target.closest('[data-dict-add-srs]') : null;
        if (addBtn) {
          e.stopPropagation();
          const curEntry = cmdpState.dictResults[cmdpState.dictActiveIdx || 0];
          if (!curEntry) return;
          const targetMod = MODULE_ORDER.includes(cmdpState.dictSelectedMod)
            ? cmdpState.dictSelectedMod
            : inferSmartDictTargetMod(curEntry);
          const res = addDictWordToNotebook({
            mod: targetMod,
            word: curEntry.word,
            meaning: curEntry.cnDef || curEntry.enDef,
            kind: curEntry.kind,
            tip: curEntry.example || curEntry.enDef || '',
            source: curEntry.source || '离线词典收录'
          });
          if (res.ok) {
            const refreshedData = getMergedData();
            cmdpState.dictResults = enrichDictResultsWithFolio(cmdpState.dictResults, refreshedData);
            cmdpState.dictSelectedMod = targetMod;
            paintDictScopeView(resultsEl, document.getElementById('cmdp-stat'), (cmdpState.query || '').trim(), 0);
            if (typeof showToast === 'function') {
              const mm = CMDP_MOD_META[targetMod] || { short: targetMod };
              if (res.preservedLevel >= 1) {
                showToast(`已将「${curEntry.word}」收入 ${mm.short} 生词本（保留 Lv.${res.preservedLevel} 进度）`);
              } else {
                showToast(`已将「${curEntry.word}」收入 ${mm.short} 生词本并加入 SRS 复习队列！`);
              }
            }
          }
          return;
        }
        const resetSrsBtn = e.target && e.target.closest ? e.target.closest('[data-dict-reset-srs]') : null;
        if (resetSrsBtn) {
          e.stopPropagation();
          const curEntry = cmdpState.dictResults[cmdpState.dictActiveIdx || 0];
          if (!curEntry) return;
          const targetMod = MODULE_ORDER.includes(cmdpState.dictSelectedMod)
            ? cmdpState.dictSelectedMod
            : inferSmartDictTargetMod(curEntry);
          const res = addDictWordToNotebook({
            mod: targetMod,
            word: curEntry.word,
            meaning: curEntry.cnDef || curEntry.enDef,
            kind: curEntry.kind,
            tip: curEntry.example || curEntry.enDef || '',
            source: curEntry.source || '离线词典收录',
            forceResetL1: true
          });
          if (res.ok) {
            const refreshedData = getMergedData();
            cmdpState.dictResults = enrichDictResultsWithFolio(cmdpState.dictResults, refreshedData);
            cmdpState.dictSelectedMod = targetMod;
            paintDictScopeView(resultsEl, document.getElementById('cmdp-stat'), (cmdpState.query || '').trim(), 0);
            if (typeof showToast === 'function') {
              const mm = CMDP_MOD_META[targetMod] || { short: targetMod };
              showToast(`已将「${curEntry.word}」在 ${mm.short} 重置为 L1 今日复习！`);
            }
          }
          return;
        }
        // 6. Morphology "+N" expand toggle: keep palette open
        if (e.target && e.target.closest && e.target.closest('[data-wf-more]')) {
          return;
        }
        // 7. Explicit action button inside row
        const actBtn = e.target && e.target.closest ? e.target.closest('[data-cmdp-act]') : null;
        if (actBtn) {
          e.stopPropagation();
          const idx = Number(actBtn.dataset.cmdpIdx);
          if (!isNaN(idx)) executeCmdpItem(idx, actBtn.dataset.cmdpAct);
          return;
        }
        // 8. Clicking anywhere else on a result row executes default action
        const row = e.target && e.target.closest ? e.target.closest('.cmdp-item') : null;
        if (row) {
          const idx = Number(row.dataset.cmdpIdx);
          if (!isNaN(idx)) executeCmdpItem(idx);
        }
      });

      resultsEl.addEventListener('mousemove', e => {
        if (cmdpState.scope === 'dict' || cmdpState.scope === 'visuals') return;
        const row = e.target && e.target.closest ? e.target.closest('.cmdp-item') : null;
        if (!row) return;
        const idx = Number(row.dataset.cmdpIdx);
        if (!isNaN(idx) && idx !== cmdpState.activeIdx) {
          cmdpState.activeIdx = idx;
          const nodes = resultsEl.querySelectorAll('.cmdp-item');
          for (let i = 0; i < nodes.length; i++) {
            const isAct = Number(nodes[i].dataset.cmdpIdx) === idx;
            nodes[i].classList.toggle('is-active', isAct);
            nodes[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
          }
        }
      });
    }
  })();
