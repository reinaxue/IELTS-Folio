  // =========================================================================
  // Layer A/B/C State, v3-tuple Pack & SRS Codecs, Merge Engine, Audio LRU DB
  // =========================================================================
  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getNowIso() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function isoTimestampToLocalDate(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return '';
    const s = isoStr.trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const ms = Date.parse(s);
    if (!isFinite(ms)) return s.slice(0, 10);
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isoToDayEpoch(isoStr) {
    const parts = String(isoStr || getTodayIso()).slice(0, 10).split('-').map(Number);
    if (parts.length < 3 || parts.some(isNaN)) {
      const t = getTodayIso().split('-').map(Number);
      return Math.floor(Date.UTC(t[0], (t[1] || 1) - 1, t[2] || 1) / 86400000);
    }
    return Math.floor(Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1) / 86400000);
  }

  function dayEpochToIso(dayNum) {
    const n = Number(dayNum);
    if (!isFinite(n)) return getTodayIso();
    const d = new Date(Math.round(n) * 86400000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function epochSecToIso(sec) {
    const n = Number(sec);
    if (!isFinite(n) || n <= 0) return '';
    return new Date(Math.round(n) * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function isoToEpochSec(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return 0;
    const ms = Date.parse(isoStr);
    if (!isFinite(ms) || ms <= 0) return 0;
    return Math.floor(ms / 1000);
  }

  function addDaysIso(isoStr, days) {
    return dayEpochToIso(isoToDayEpoch(isoStr) + (Number(days) || 0));
  }

  function daysBetweenIso(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    const a = String(fromIso).slice(0, 10).split('-').map(Number);
    const b = String(toIso).slice(0, 10).split('-').map(Number);
    if (a.length < 3 || b.length < 3 || a.some(isNaN) || b.some(isNaN)) return null;
    const ua = Date.UTC(a[0], a[1] - 1, a[2]);
    const ub = Date.UTC(b[0], b[1] - 1, b[2]);
    return Math.round((ub - ua) / 86400000);
  }

  function srsKey(mod, word) {
    return `w:${mod}:${String(word || '').trim().toLowerCase()}`;
  }

  function generateNotebookId() {
    const rand = Math.random().toString(36).slice(2, 8);
    return `nb_${Date.now().toString(36)}_${rand}`;
  }

  // =========================================================================
  // Pack Columnar Tuple Codec (v3-tuple: [w, m, k, f, tip, src, t])
  // =========================================================================
  function decodeKindToken(rawK, word, defaultK) {
    const k = String(rawK || '').trim();
    if (!k) return defaultK || (String(word || '').includes(' ') ? 'phrase' : 'word');
    if (k === 'w') return 'word';
    if (k === 'p') return 'phrase';
    return k;
  }

  function expandPack(pack) {
    if (!pack || typeof pack !== 'object') return null;
    const packTier = String(pack.tier || 'T1');
    const defaultK = typeof pack.defaultK === 'string' ? pack.defaultK : '';
    const defaultF = typeof pack.defaultF === 'string' ? pack.defaultF : '';
    const defaultSrc = typeof pack.defaultSrc === 'string' ? pack.defaultSrc : '';
    const srcPrefix = typeof pack.srcPrefix === 'string' ? pack.srcPrefix : '';
    const srcCols = typeof pack.srcCols === 'string' ? pack.srcCols.split(',') : null;
    const rawItems = Array.isArray(pack.items) ? pack.items : [];

    const items = [];
    for (let i = 0; i < rawItems.length; i++) {
      const row = rawItems[i];
      if (!row) continue;
      if (Array.isArray(row)) {
        const w = String(row[0] || '');
        if (!w) continue;
        const m = String(row[1] || '');
        const k = decodeKindToken(row[2], w, defaultK);
        const f = (row[3] !== undefined && row[3] !== null && row[3] !== '') ? String(row[3]) : defaultF;
        const tip = (row[4] !== undefined && row[4] !== null) ? String(row[4]) : '';
        const rawSrc = (row[5] !== undefined && row[5] !== null && row[5] !== '')
          ? String(row[5])
          : ((srcCols && srcCols[i]) ? srcCols[i] : '');
        const src = rawSrc === '' ? defaultSrc : (srcPrefix ? (srcPrefix + rawSrc) : rawSrc);
        const t = (row[6] !== undefined && row[6] !== null && row[6] !== '') ? String(row[6]) : packTier;
        const usage = (row[7] && typeof row[7] === 'object' && !Array.isArray(row[7])) ? row[7] : null;
        const itemObj = { w, m, k, t, f, src, tip };
        if (usage) itemObj.usage = usage;
        items.push(itemObj);
      } else if (typeof row === 'object' && row.w) {
        const w = String(row.w);
        const fallbackSrc = (srcCols && srcCols[i]) ? (srcPrefix ? (srcPrefix + srcCols[i]) : srcCols[i]) : defaultSrc;
        const itemObj = {
          w,
          m: String(row.m || ''),
          k: decodeKindToken(row.k, w, defaultK),
          t: String(row.t || packTier),
          f: row.f !== undefined ? String(row.f) : defaultF,
          src: row.src !== undefined ? String(row.src) : fallbackSrc,
          tip: row.tip !== undefined ? String(row.tip) : ''
        };
        if (row.usage && typeof row.usage === 'object' && !Array.isArray(row.usage)) {
          itemObj.usage = row.usage;
        }
        items.push(itemObj);
      }
    }

    const out = { ...pack, items };
    delete out.itemsFormat;
    delete out.defaultK;
    delete out.defaultF;
    delete out.defaultSrc;
    delete out.srcPrefix;
    delete out.srcCols;
    return out;
  }

  function expandPacks(packsList) {
    if (!Array.isArray(packsList)) return [];
    const out = [];
    for (let i = 0; i < packsList.length; i++) {
      const exp = expandPack(packsList[i]);
      if (exp) out.push(exp);
    }
    return out;
  }

  function compressPackForExport(pack) {
    const exp = expandPack(pack);
    if (!exp) return null;
    const packTier = String(exp.tier || 'T1');
    const items = exp.items || [];

    // Only factor out defaultF when 100% of items share the exact same non-empty f
    // (matches scripts/build.py so empty f:"" is never overwritten on reload).
    const fSet = new Set();
    const srcSet = new Set();
    const nonEmptySrcs = [];
    items.forEach(it => {
      fSet.add(String(it.f || ''));
      srcSet.add(it.src || '');
      if (it.src) nonEmptySrcs.push(it.src);
    });

    let defaultF = '';
    if (items.length > 0 && fSet.size === 1) {
      const onlyF = Array.from(fSet)[0];
      if (onlyF) defaultF = onlyF;
    }

    let defaultSrc = '';
    let srcPrefix = '';
    if (items.length > 0 && srcSet.size === 1) {
      const only = Array.from(srcSet)[0];
      if (only) defaultSrc = only;
    } else if (nonEmptySrcs.length >= 2) {
      const firstHash = nonEmptySrcs[0].lastIndexOf('#');
      if (firstHash > 0) {
        const cand = nonEmptySrcs[0].slice(0, firstHash + 1);
        if (nonEmptySrcs.every(s => s.startsWith(cand) && s.length > cand.length)) {
          srcPrefix = cand;
        }
      }
    }

    const srcSuffixes = items.map(it => {
      if (defaultSrc) return (it.src || '') === defaultSrc ? '' : String(it.src || '');
      if (srcPrefix) return (it.src && it.src.startsWith(srcPrefix)) ? it.src.slice(srcPrefix.length) : String(it.src || '');
      return String(it.src || '');
    });
    const useSrcCols = !defaultSrc && items.length >= 2 && srcSuffixes.some(Boolean) && srcSuffixes.every(s => !s.includes(','));

    const tuples = items.map((it, idx) => {
      const w = String(it.w || '');
      const m = String(it.m || '');
      const autoK = w.includes(' ') ? 'phrase' : 'word';
      const kNorm = it.k || autoK;
      const kCell = kNorm === autoK ? '' : (kNorm === 'word' ? 'w' : (kNorm === 'phrase' ? 'p' : kNorm));
      const fCell = (it.f || '') === defaultF ? '' : String(it.f || '');
      const tipCell = String(it.tip || '');
      const srcCell = useSrcCols ? '' : srcSuffixes[idx];
      const tCell = (it.t || packTier) === packTier ? '' : String(it.t || '');

      const row = [w, m, kCell, fCell, tipCell, srcCell, tCell];
      if (it.usage && typeof it.usage === 'object' && !Array.isArray(it.usage)) {
        row.push(it.usage);
      } else {
        while (row.length > 2 && row[row.length - 1] === '') {
          row.pop();
        }
      }
      return row;
    });

    const out = { ...exp, itemsFormat: 'v3-tuple', items: tuples };
    if (defaultF) out.defaultF = defaultF;
    if (defaultSrc) out.defaultSrc = defaultSrc;
    if (srcPrefix) out.srcPrefix = srcPrefix;
    if (useSrcCols) out.srcCols = srcSuffixes.join(',');
    return out;
  }

  function compressPacksForExport(packsList) {
    if (!Array.isArray(packsList)) return [];
    const out = [];
    for (let i = 0; i < packsList.length; i++) {
      const c = compressPackForExport(packsList[i]);
      if (c) out.push(c);
    }
    return out;
  }

  // Immediately expand any v3-tuple packs inside baked baseData
  baseData.packs = expandPacks(baseData.packs);

  // =========================================================================
  // Storage Keys & Pack Meaning/Case Indexes
  // =========================================================================
  const profileKey = (baseData.meta && baseData.meta.profile) ? baseData.meta.profile : 'default';
  const bakedNotebookId = (baseData.meta && typeof baseData.meta.notebookId === 'string' && baseData.meta.notebookId.trim())
    ? baseData.meta.notebookId.trim()
    : '';
  const STORAGE_KEY = bakedNotebookId
    ? `ielts_folio_state_v2_${profileKey}_${bakedNotebookId}`
    : `ielts_folio_state_v2_${profileKey}`;
  const PROFILE_V2_KEY = `ielts_folio_state_v2_${profileKey}`;
  const MIGRATION_FLAG_KEY = `${STORAGE_KEY}__v2_migrated`;
  const LEGACY_STORAGE_KEY = 'ielts_folio_state_v1_' + profileKey;
  const THEME_KEY = 'ielts_folio_theme_v1';
  const STYLE_KEY = 'ielts_folio_style_v1';

  // =========================================================================
  // V10 Revision Counters, Safe Merge/Baked-SRS/Compact-SRS Caches & Draft Debounce
  // =========================================================================
  let _stateRev = 0;
  let _packsRev = 0;
  let _mergedCache = null;
  let _mergedCacheRev = -1;
  let _mergedCacheToday = '';
  let _mergedCacheBaseRef = null;
  let _mergedCacheBaseMetaRef = null;
  let _mergedCacheLocalRef = null;

  let _bakedSrsCacheRef = null;
  let _bakedSrsCacheTs = '';
  let _bakedSrsCacheExpanded = null;

  const _compactedSrsCache = new Map();
  let _compactedSrsSourceRef = null;

  let _draftSaveTimer = null;
  let _draftSavePending = false;

  let _lastCustomWordsRef = null;
  let _lastCustomWordsLen = 0;
  let _lastDeletedCustomRef = null;
  let _lastDeletedCustomLen = 0;
  let _lastImportedPacksRef = null;
  let _lastClearedPacksRef = null;
  let _lastClearedPacksLen = 0;

  function invalidateMergedCache() {
    _stateRev++;
    _mergedCache = null;
    _mergedCacheRev = -1;
  }

  function invalidateBakedSrsCache() {
    _bakedSrsCacheRef = null;
    _bakedSrsCacheTs = '';
    _bakedSrsCacheExpanded = null;
  }

  function resetCompactedSrsCache() {
    _compactedSrsCache.clear();
    _compactedSrsSourceRef = null;
  }

  function bumpPacksRev() {
    _packsRev++;
    invalidateMergedCache();
  }

  function syncPacksRevSnapshot(loc) {
    const s = loc || localState;
    if (!s || typeof s !== 'object') return;
    _lastCustomWordsRef = s.customWords;
    _lastCustomWordsLen = Array.isArray(s.customWords) ? s.customWords.length : 0;
    _lastDeletedCustomRef = s.deletedCustomWords;
    _lastDeletedCustomLen = Array.isArray(s.deletedCustomWords) ? s.deletedCustomWords.length : 0;
    _lastImportedPacksRef = s.importedPacks;
    _lastClearedPacksRef = s.clearedCustomPackIds;
    _lastClearedPacksLen = Array.isArray(s.clearedCustomPackIds) ? s.clearedCustomPackIds.length : 0;
  }

  function checkAndBumpPacksRevFromLocalState(loc) {
    const s = loc || localState;
    if (!s || typeof s !== 'object') return false;
    const cwLen = Array.isArray(s.customWords) ? s.customWords.length : 0;
    const delLen = Array.isArray(s.deletedCustomWords) ? s.deletedCustomWords.length : 0;
    const clrLen = Array.isArray(s.clearedCustomPackIds) ? s.clearedCustomPackIds.length : 0;
    const changed = (
      s.customWords !== _lastCustomWordsRef ||
      cwLen !== _lastCustomWordsLen ||
      s.deletedCustomWords !== _lastDeletedCustomRef ||
      delLen !== _lastDeletedCustomLen ||
      s.importedPacks !== _lastImportedPacksRef ||
      s.clearedCustomPackIds !== _lastClearedPacksRef ||
      clrLen !== _lastClearedPacksLen
    );
    if (changed) {
      syncPacksRevSnapshot(s);
      _packsRev++;
    }
    return changed;
  }

  const packMeaningIndex = new Map();
  const packWordCaseIndex = new Map();

  function registerWordMeta(mod, word, meaning) {
    if (!mod || !word) return;
    const k = srsKey(mod, word);
    if (meaning && !packMeaningIndex.has(k)) packMeaningIndex.set(k, meaning);
    if (!packWordCaseIndex.has(k)) packWordCaseIndex.set(k, String(word).trim());
  }

  function rebuildPackMeaningIndex(packsList) {
    packMeaningIndex.clear();
    packWordCaseIndex.clear();
    (packsList || []).forEach(pk => {
      if (!pk || !Array.isArray(pk.items)) return;
      pk.items.forEach(it => {
        if (it && it.w) registerWordMeta(pk.module, it.w, it.m || '');
      });
    });
    LISTENING_STARTER_60.forEach(it => registerWordMeta('listening', it.w, it.m));
    WRITING_STARTER_COLLOCATIONS.forEach(it => registerWordMeta('writing', it.w, it.m));
    SPEAKING_STARTER_CHUNKS.forEach(it => registerWordMeta('speaking', it.w, it.m));
    invalidateBakedSrsCache();
    resetCompactedSrsCache();
  }
  rebuildPackMeaningIndex(baseData.packs);

  function getWordMeaning(mod, word, entry) {
    if (entry && entry.m) return entry.m;
    const hit = packMeaningIndex.get(srsKey(mod, word));
    return hit || '';
  }

  // =========================================================================
  // Compact Tuple SRS Codec ([level, dueDayEpoch, streak, wrong, typos?, customMeaning?, updatedEpochSec?])
  // =========================================================================
  function parseSrsKeyParts(key) {
    const parts = String(key || '').split(':');
    if (parts.length >= 3 && parts[0] === 'w') {
      const mod = parts[1];
      const wLower = parts.slice(2).join(':');
      const w = packWordCaseIndex.get(key) || wLower;
      return { mod, w };
    }
    return { mod: 'listening', w: String(key || '') };
  }

  function expandSrsEntry(key, rawVal, fallbackTsIso) {
    if (!rawVal) return null;
    const keyParts = parseSrsKeyParts(key);
    if (Array.isArray(rawVal)) {
      const level = Math.min(6, Math.max(1, Number(rawVal[0]) || 1));
      const due = typeof rawVal[1] === 'number'
        ? dayEpochToIso(rawVal[1])
        : (typeof rawVal[1] === 'string' && rawVal[1] ? rawVal[1] : getTodayIso());
      const streak = Math.max(0, Number(rawVal[2]) || 0);
      const wrong = Math.max(0, Number(rawVal[3]) || 0);
      const typos = Array.isArray(rawVal[4]) ? rawVal[4].filter(Boolean).map(String).slice(0, 3) : [];
      const customM = (typeof rawVal[5] === 'string' && rawVal[5].trim()) ? rawVal[5].trim() : '';
      const updatedAt = (typeof rawVal[6] === 'number' && rawVal[6] > 0)
        ? epochSecToIso(rawVal[6])
        : ((typeof rawVal[6] === 'string' && rawVal[6].trim()) ? rawVal[6].trim() : (fallbackTsIso || ''));
      const rec = {
        level,
        due,
        streak,
        wrong,
        mod: keyParts.mod,
        w: keyParts.w,
        updated: updatedAt ? isoTimestampToLocalDate(updatedAt) : '',
        updatedAt
      };
      if (typos.length) rec.recentTypos = typos;
      if (customM) rec.m = customM;
      return rec;
    }
    if (typeof rawVal === 'object') {
      const level = Math.min(6, Math.max(1, Number(rawVal.level) || 1));
      const due = typeof rawVal.due === 'number'
        ? dayEpochToIso(rawVal.due)
        : String(rawVal.due || getTodayIso());
      const streak = Math.max(0, Number(rawVal.streak) || 0);
      const wrong = Math.max(0, Number(rawVal.wrong) || 0);
      const updatedAt = String(rawVal.updatedAt || rawVal.updated || fallbackTsIso || '');
      const rec = {
        level,
        due,
        streak,
        wrong,
        mod: rawVal.mod || keyParts.mod,
        w: rawVal.w || keyParts.w,
        updated: rawVal.updated ? isoTimestampToLocalDate(String(rawVal.updated)) : (updatedAt ? isoTimestampToLocalDate(updatedAt) : ''),
        updatedAt
      };
      if (Array.isArray(rawVal.recentTypos) && rawVal.recentTypos.length) {
        rec.recentTypos = rawVal.recentTypos.filter(Boolean).map(String).slice(0, 3);
      }
      if (typeof rawVal.m === 'string' && rawVal.m.trim()) rec.m = rawVal.m.trim();
      return rec;
    }
    return null;
  }

  function expandSrsMap(rawMap, fallbackTsIso) {
    const out = {};
    if (!rawMap || typeof rawMap !== 'object') return out;
    Object.keys(rawMap).forEach(k => {
      const exp = expandSrsEntry(k, rawValOrNull(rawMap[k]), fallbackTsIso);
      if (exp && exp.w) out[k] = exp;
    });
    return out;
  }

  function rawValOrNull(v) {
    return (v && (Array.isArray(v) || typeof v === 'object')) ? v : null;
  }

  function compactSrsEntry(key, rawEntry) {
    const e = Array.isArray(rawEntry) ? expandSrsEntry(key, rawEntry, '') : rawEntry;
    if (!e || typeof e !== 'object') return null;
    const lv = Math.min(6, Math.max(1, Number(e.level) || 1));
    const dueDay = isoToDayEpoch(e.due || getTodayIso());
    const streak = Math.max(0, Number(e.streak) || 0);
    const wrong = Math.max(0, Number(e.wrong) || 0);
    const typos = Array.isArray(e.recentTypos) && e.recentTypos.length
      ? e.recentTypos.filter(Boolean).map(String).slice(0, 3)
      : null;
    const customM = (typeof e.m === 'string' && e.m.trim() && !packMeaningIndex.has(key))
      ? e.m.trim()
      : null;
    const updSec = isoToEpochSec(e.updatedAt || e.updated || '');

    if (updSec > 0) return [lv, dueDay, streak, wrong, typos, customM, updSec];
    if (customM) return [lv, dueDay, streak, wrong, typos, customM];
    if (typos) return [lv, dueDay, streak, wrong, typos];
    return [lv, dueDay, streak, wrong];
  }

  function getExpandedBakedSrs(bakedRaw, bakedTs) {
    if (!bakedRaw || typeof bakedRaw !== 'object') return {};
    const ts = String(bakedTs || '');
    const isCurrentBaked = Boolean(baseData && baseData.meta && bakedRaw === baseData.meta.srs);
    if (
      isCurrentBaked &&
      _bakedSrsCacheRef === bakedRaw &&
      _bakedSrsCacheTs === ts &&
      _bakedSrsCacheExpanded !== null
    ) {
      return _bakedSrsCacheExpanded;
    }
    const exp = expandSrsMap(bakedRaw, ts);
    if (isCurrentBaked) {
      _bakedSrsCacheRef = bakedRaw;
      _bakedSrsCacheTs = ts;
      _bakedSrsCacheExpanded = exp;
    }
    return exp;
  }

  function compactSrsMap(srsMap) {
    const out = {};
    if (!srsMap || typeof srsMap !== 'object') return out;
    Object.keys(srsMap).forEach(k => {
      const t = compactSrsEntry(k, srsMap[k]);
      if (t) out[k] = t;
    });
    return out;
  }

  function compactLocalSrsMapIncremental(srsMap) {
    if (!srsMap || typeof srsMap !== 'object') {
      resetCompactedSrsCache();
      return null;
    }
    if (_compactedSrsSourceRef !== srsMap) {
      _compactedSrsCache.clear();
      _compactedSrsSourceRef = srsMap;
    }
    const out = {};
    const keys = Object.keys(srsMap);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = srsMap[k];
      if (!v || typeof v !== 'object') continue;
      const isArr = Array.isArray(v);
      const c = !isArr ? _compactedSrsCache.get(k) : null;
      const typos = !isArr && Array.isArray(v.recentTypos) ? v.recentTypos : null;
      const tLen = typos ? typos.length : 0;
      const t0 = tLen > 0 ? typos[0] : '';
      if (
        c &&
        c.ref === v &&
        c.lv === v.level &&
        c.due === v.due &&
        c.streak === v.streak &&
        c.wrong === v.wrong &&
        c.updatedAt === v.updatedAt &&
        c.updated === v.updated &&
        c.m === v.m &&
        c.typosRef === typos &&
        c.typosLen === tLen &&
        c.typos0 === t0
      ) {
        out[k] = c.tuple;
      } else {
        const tuple = compactSrsEntry(k, v);
        if (tuple) {
          out[k] = tuple;
          if (!isArr) {
            _compactedSrsCache.set(k, {
              ref: v,
              lv: v.level,
              due: v.due,
              streak: v.streak,
              wrong: v.wrong,
              updatedAt: v.updatedAt,
              updated: v.updated,
              m: v.m,
              typosRef: typos,
              typosLen: tLen,
              typos0: t0,
              tuple
            });
          }
        }
      }
    }
    if (_compactedSrsCache.size > keys.length) {
      for (const ck of _compactedSrsCache.keys()) {
        if (!Object.prototype.hasOwnProperty.call(srsMap, ck)) {
          _compactedSrsCache.delete(ck);
        }
      }
    }
    return out;
  }

  const MOCK_HISTORY_MAX = 120;
  const VALID_MOCK_MODULES_SET = new Set(['listening', 'reading', 'writing', 'speaking', 'full']);
  const VALID_CAP_STAGES_SET = new Set(['auto', 'foundation', 'consolidation', 'sprint']);

  function normalizeMockAttemptRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rawMod = String(raw.module || '').trim().toLowerCase();
    const mod = VALID_MOCK_MODULES_SET.has(rawMod) ? rawMod : 'listening';
    const rawDate = String(raw.date || '').trim();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIso();
    const id = String(raw.id || '').trim() || `mk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const rawStage = String(raw.stage || '').trim().toLowerCase();
    const stage = (rawStage === 'foundation' || rawStage === 'consolidation' || rawStage === 'sprint') ? rawStage : 'consolidation';
    const numOrNull = v => (v !== undefined && v !== null && v !== '' && !isNaN(Number(v))) ? Number(v) : null;
    const bandRaw = numOrNull(raw.band);
    const band = bandRaw !== null ? Math.min(9, Math.max(0, Math.round(bandRaw * 2) / 2)) : null;
    const rawScoreVal = numOrNull(raw.rawScore);
    const totalQVal = numOrNull(raw.totalQuestions);
    const yearVal = numOrNull(raw.year);
    const essayWcVal = numOrNull(raw.essayWordCount);
    const rec = {
      id,
      testId: String(raw.testId || '').trim(),
      bookId: String(raw.bookId || '').trim(),
      year: yearVal !== null ? Math.round(yearVal) : null,
      module: mod,
      mode: raw.mode === 'practice' ? 'practice' : 'exam',
      stage,
      date: dateStr,
      rawScore: rawScoreVal !== null ? Math.max(0, rawScoreVal) : null,
      totalQuestions: totalQVal !== null ? Math.max(0, Math.round(totalQVal)) : null,
      band,
      durationSec: Math.max(0, Math.round(Number(raw.durationSec) || 0)),
      missedWords: Array.isArray(raw.missedWords)
        ? Array.from(new Set(raw.missedWords.map(w => String(w || '').trim()).filter(Boolean))).slice(0, 40)
        : [],
      essayWordCount: essayWcVal !== null ? Math.max(0, Math.round(essayWcVal)) : null,
      notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 500) : ''
    };
    if (raw.updatedAt || raw.ts) rec.updatedAt = String(raw.updatedAt || raw.ts);
    return rec;
  }

  function mergeMockHistoryArrays(bakedArr, localArr) {
    const map = new Map();
    let seq = 0;
    const absorb = (arr, isLocal) => {
      if (!Array.isArray(arr)) return;
      for (let i = 0; i < arr.length; i++) {
        const rec = normalizeMockAttemptRecord(arr[i]);
        if (!rec) continue;
        const prev = map.get(rec.id);
        if (!prev) {
          map.set(rec.id, { rec, seq: seq++, isLocal });
        } else {
          const prevTs = String(prev.rec.updatedAt || prev.rec.date || '');
          const nextTs = String(rec.updatedAt || rec.date || '');
          if (nextTs > prevTs || (nextTs === prevTs && isLocal)) {
            map.set(rec.id, { rec, seq: prev.seq, isLocal });
          }
        }
      }
    };
    absorb(bakedArr, false);
    absorb(localArr, true);
    const list = Array.from(map.values()).sort((a, b) => {
      const da = String(a.rec.date || '');
      const db = String(b.rec.date || '');
      if (da !== db) return da.localeCompare(db);
      const ta = String(a.rec.updatedAt || '');
      const tb = String(b.rec.updatedAt || '');
      if (ta !== tb) return ta.localeCompare(tb);
      return a.seq - b.seq;
    });
    return list.slice(-MOCK_HISTORY_MAX).map(x => x.rec);
  }

  // =========================================================================
  // Minimal Bounded Local State (No bulky multi-version or global history lists)
  // =========================================================================
  function createEmptyLocalState() {
    return {
      addedNotes: [],
      editedNotes: {},
      deletedNoteIds: [],
      addedKnowledge: [],
      editedKnowledge: {},
      deletedKnowledgeIds: [],
      deletedTipIds: [],
      importedPacks: null,
      customWords: [],
      deletedCustomWords: [],
      clearedCustomPackIds: [],
      masteredIds: null,
      srs: null,
      todayStats: null,
      dailyLog: null,
      noteMemory: null,
      kbMemory: null,
      studyPlan: null,
      mockHistory: [],
      uiMemory: {},
      stateUpdatedAt: '',
      dirty: false
    };
  }

  let localState = createEmptyLocalState();
  let storageQuotaExceeded = false;
  if (typeof window !== 'undefined') window._pendingCustomPackJump = null;

  function migrateLegacySpeakingFeedbackIntoNoteMemory(nmMap, sfMap) {
    const out = {};
    if (nmMap && typeof nmMap === 'object') {
      Object.keys(nmMap).forEach(k => {
        if (nmMap[k] && typeof nmMap[k] === 'object') out[k] = { ...nmMap[k] };
      });
    }
    if (sfMap && typeof sfMap === 'object') {
      Object.keys(sfMap).forEach(topicId => {
        const fb = sfMap[topicId];
        if (!fb || typeof fb !== 'object') return;
        const prev = out[topicId] || {};
        const prevFbTs = prev.examinerFeedback ? String(prev.examinerFeedback.updatedAt || '') : '';
        const nextFbTs = String(fb.updatedAt || '');
        if (!prev.examinerFeedback || nextFbTs >= prevFbTs) {
          out[topicId] = {
            ...prev,
            examinerFeedback: { ...fb },
            updatedAt: nextFbTs > String(prev.updatedAt || '') ? nextFbTs : (prev.updatedAt || nextFbTs)
          };
        }
      });
    }
    return out;
  }

  function parseLocalStateRaw(raw) {
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const savedTs = typeof parsed.stateUpdatedAt === 'string' ? parsed.stateUpdatedAt : '';
      const importedPacks = Array.isArray(parsed.importedPacks) ? expandPacks(parsed.importedPacks) : null;
      if (importedPacks) rebuildPackMeaningIndex([...(baseData.packs || []), ...importedPacks]);
      const migratedNm = (parsed.noteMemory || parsed.speakingFeedback)
        ? migrateLegacySpeakingFeedbackIntoNoteMemory(parsed.noteMemory, parsed.speakingFeedback)
        : null;

      return {
        ...createEmptyLocalState(),
        addedNotes: Array.isArray(parsed.addedNotes) ? parsed.addedNotes : [],
        editedNotes: (parsed.editedNotes && typeof parsed.editedNotes === 'object') ? parsed.editedNotes : {},
        deletedNoteIds: Array.isArray(parsed.deletedNoteIds) ? parsed.deletedNoteIds : [],
        addedKnowledge: Array.isArray(parsed.addedKnowledge) ? parsed.addedKnowledge : [],
        editedKnowledge: (parsed.editedKnowledge && typeof parsed.editedKnowledge === 'object') ? parsed.editedKnowledge : {},
        deletedKnowledgeIds: Array.isArray(parsed.deletedKnowledgeIds) ? parsed.deletedKnowledgeIds : [],
        deletedTipIds: Array.isArray(parsed.deletedTipIds) ? parsed.deletedTipIds : [],
        importedPacks,
        customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
        deletedCustomWords: Array.isArray(parsed.deletedCustomWords) ? parsed.deletedCustomWords : [],
        clearedCustomPackIds: Array.isArray(parsed.clearedCustomPackIds) ? parsed.clearedCustomPackIds : [],
        masteredIds: Array.isArray(parsed.masteredIds) ? parsed.masteredIds : null,
        srs: (parsed.srs && typeof parsed.srs === 'object') ? expandSrsMap(parsed.srs, savedTs) : null,
        todayStats: (parsed.todayStats && typeof parsed.todayStats === 'object') ? parsed.todayStats : null,
        dailyLog: (parsed.dailyLog && typeof parsed.dailyLog === 'object') ? parsed.dailyLog : null,
        noteMemory: migratedNm,
        kbMemory: (parsed.kbMemory && typeof parsed.kbMemory === 'object') ? parsed.kbMemory : null,
        studyPlan: (parsed.studyPlan && typeof parsed.studyPlan === 'object') ? parsed.studyPlan : null,
        mockHistory: Array.isArray(parsed.mockHistory)
          ? parsed.mockHistory.map(normalizeMockAttemptRecord).filter(Boolean).slice(-MOCK_HISTORY_MAX)
          : [],
        uiMemory: (parsed.uiMemory && typeof parsed.uiMemory === 'object') ? parsed.uiMemory : {},
        stateUpdatedAt: savedTs,
        dirty: Boolean(parsed.dirty)
      };
    } catch (e) {
      return null;
    }
  }

  function mergeTipsItemsSimple(baseItems, newerItems) {
    const out = [];
    const byId = new Map();
    const byText = new Map();
    const pushOne = (it) => {
      if (!it || typeof it !== 'object') return;
      const id = String(it.id || '').trim();
      const normText = String(it.text || '').trim().toLowerCase();
      if (id && byId.has(id)) {
        out[byId.get(id)] = { ...out[byId.get(id)], ...it };
        return;
      }
      if (normText && byText.has(normText)) {
        out[byText.get(normText)] = { ...out[byText.get(normText)], ...it };
        return;
      }
      const idx = out.length;
      out.push({ ...it });
      if (id) byId.set(id, idx);
      if (normText) byText.set(normText, idx);
    };
    (Array.isArray(baseItems) ? baseItems : []).forEach(pushOne);
    (Array.isArray(newerItems) ? newerItems : []).forEach(pushOne);
    return out;
  }

  function mergeTwoLocalStates(baseLoc, newerLoc) {
    if (!baseLoc) return newerLoc || createEmptyLocalState();
    if (!newerLoc) return baseLoc;
    const olderTs = String(baseLoc.stateUpdatedAt || '');
    const newerTs = String(newerLoc.stateUpdatedAt || '');

    const mergeByIdArr = (a, b) => {
      const map = new Map();
      (Array.isArray(a) ? a : []).forEach(x => { if (x && x.id) map.set(x.id, x); });
      (Array.isArray(b) ? b : []).forEach(x => {
        if (!x || !x.id) return;
        const prev = map.get(x.id);
        if (prev && prev.type === 'tips' && x.type === 'tips') {
          map.set(x.id, { ...prev, ...x, items: mergeTipsItemsSimple(prev.items, x.items) });
        } else {
          map.set(x.id, x);
        }
      });
      return Array.from(map.values());
    };

    const mergeStrArr = (a, b) => Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].filter(Boolean)));

    const mergedEditedKb = { ...(baseLoc.editedKnowledge || {}) };
    Object.keys(newerLoc.editedKnowledge || {}).forEach(k => {
      const prev = mergedEditedKb[k];
      const next = newerLoc.editedKnowledge[k];
      if (prev && next && prev.type === 'tips' && next.type === 'tips') {
        mergedEditedKb[k] = { ...prev, ...next, items: mergeTipsItemsSimple(prev.items, next.items) };
      } else {
        mergedEditedKb[k] = next;
      }
    });

    const cwMap = new Map();
    [...(baseLoc.customWords || []), ...(newerLoc.customWords || [])].forEach(cw => {
      if (!cw || !cw.mod || !cw.w) return;
      cwMap.set(`${cw.mod}::${String(cw.w).trim().toLowerCase()}`, cw);
    });

    const delCwMap = new Map();
    [...(baseLoc.deletedCustomWords || []), ...(newerLoc.deletedCustomWords || [])].forEach(it => {
      const p = parseDeletedCustomEntry(it);
      if (p) delCwMap.set(`${p.mod}::${p.w.toLowerCase()}`, p);
    });

    let mergedToday = newerLoc.todayStats || baseLoc.todayStats || null;
    if (baseLoc.todayStats && newerLoc.todayStats) {
      const bd = String(baseLoc.todayStats.date || '');
      const nd = String(newerLoc.todayStats.date || '');
      if (bd && bd === nd) {
        mergedToday = {
          ...baseLoc.todayStats,
          ...newerLoc.todayStats,
          done: Math.max(Number(baseLoc.todayStats.done) || 0, Number(newerLoc.todayStats.done) || 0),
          correct: Math.max(Number(baseLoc.todayStats.correct) || 0, Number(newerLoc.todayStats.correct) || 0)
        };
      } else {
        mergedToday = nd >= bd ? newerLoc.todayStats : baseLoc.todayStats;
      }
    }

    const baseMastered = Array.isArray(baseLoc.masteredIds) ? baseLoc.masteredIds : null;
    const newerMastered = Array.isArray(newerLoc.masteredIds) ? newerLoc.masteredIds : null;
    const mergedMastered = (baseMastered || newerMastered)
      ? Array.from(new Set([...(baseMastered || []), ...(newerMastered || [])]))
      : null;

    const mergedSrs = (baseLoc.srs || newerLoc.srs)
      ? mergeSrsMaps(baseLoc.srs || {}, newerLoc.srs || {}, olderTs, newerTs)
      : null;
    const mergedDailyLog = (baseLoc.dailyLog || newerLoc.dailyLog)
      ? mergeDailyLogMaps(baseLoc.dailyLog || {}, newerLoc.dailyLog || {})
      : null;
    const mergedNoteMemory = (baseLoc.noteMemory || newerLoc.noteMemory)
      ? mergeNoteMemoryMaps(baseLoc.noteMemory || {}, newerLoc.noteMemory || {}, null, null, olderTs, newerTs)
      : null;
    const mergedKbMemory = (baseLoc.kbMemory || newerLoc.kbMemory)
      ? mergeTimestampedMap(baseLoc.kbMemory || {}, newerLoc.kbMemory || {}, olderTs, newerTs)
      : null;

    const baseUi = (baseLoc.uiMemory && typeof baseLoc.uiMemory === 'object') ? baseLoc.uiMemory : {};
    const newerUi = (newerLoc.uiMemory && typeof newerLoc.uiMemory === 'object') ? newerLoc.uiMemory : {};
    const mergedUi = {
      ...baseUi,
      ...newerUi,
      activeDrafts: mergeActiveDraftsMap(baseUi.activeDrafts, newerUi.activeDrafts, olderTs, newerTs)
    };

    return {
      ...createEmptyLocalState(),
      addedNotes: mergeByIdArr(baseLoc.addedNotes, newerLoc.addedNotes),
      editedNotes: { ...(baseLoc.editedNotes || {}), ...(newerLoc.editedNotes || {}) },
      deletedNoteIds: mergeStrArr(baseLoc.deletedNoteIds, newerLoc.deletedNoteIds),
      addedKnowledge: mergeByIdArr(baseLoc.addedKnowledge, newerLoc.addedKnowledge),
      editedKnowledge: mergedEditedKb,
      deletedKnowledgeIds: mergeStrArr(baseLoc.deletedKnowledgeIds, newerLoc.deletedKnowledgeIds),
      deletedTipIds: mergeStrArr(baseLoc.deletedTipIds, newerLoc.deletedTipIds),
      importedPacks: newerLoc.importedPacks || baseLoc.importedPacks || null,
      customWords: Array.from(cwMap.values()),
      deletedCustomWords: Array.from(delCwMap.values()),
      clearedCustomPackIds: mergeStrArr(baseLoc.clearedCustomPackIds, newerLoc.clearedCustomPackIds),
      masteredIds: mergedMastered,
      srs: mergedSrs,
      todayStats: mergedToday,
      dailyLog: mergedDailyLog,
      noteMemory: mergedNoteMemory,
      kbMemory: mergedKbMemory,
      studyPlan: mergeStudyPlanObjects(baseLoc.studyPlan, newerLoc.studyPlan),
      mockHistory: mergeMockHistoryArrays(baseLoc.mockHistory, newerLoc.mockHistory),
      uiMemory: mergedUi,
      stateUpdatedAt: newerTs >= olderTs ? (newerTs || getNowIso()) : olderTs,
      dirty: Boolean(baseLoc.dirty || newerLoc.dirty)
    };
  }

  function pruneRedundantLocalSrs() {
    if (!localState || !localState.srs || typeof localState.srs !== 'object') return false;
    const bakedMeta = (baseData && baseData.meta && typeof baseData.meta === 'object') ? baseData.meta : null;
    if (!bakedMeta || !bakedMeta.srs || typeof bakedMeta.srs !== 'object') return false;
    const bakedTs = String(bakedMeta.stateUpdatedAt || bakedMeta.lastUpdated || '');
    const localTs = String(localState.stateUpdatedAt || '');
    const bakedExpanded = getExpandedBakedSrs(bakedMeta.srs, bakedTs);
    const localKeys = Object.keys(localState.srs);
    if (!localKeys.length) return false;

    let pruned = false;
    for (let i = 0; i < localKeys.length; i++) {
      const k = localKeys[i];
      const lv = localState.srs[k];
      const bv = bakedExpanded[k];
      if (!bv) continue;
      if (!lv) {
        delete localState.srs[k];
        pruned = true;
        continue;
      }
      const bTs = entryTs(bv, bakedTs);
      const lTs = entryTs(lv, localTs);
      if (bTs < lTs) continue;
      const bWrong = Number(bv.wrong) || 0;
      const lWrong = Number(lv.wrong) || 0;
      if (bWrong < lWrong) continue;
      if (Array.isArray(lv.recentTypos) && lv.recentTypos.length) {
        const bTypos = Array.isArray(bv.recentTypos) ? bv.recentTypos : [];
        if (lv.recentTypos.some(t => t && !bTypos.includes(t))) continue;
      }
      const isStrictlyNewerBaked = bTs > lTs;
      const coreSame = (
        (Number(bv.level) || 1) === (Number(lv.level) || 1) &&
        String(bv.due || '') === String(lv.due || '') &&
        (Number(bv.streak) || 0) === (Number(lv.streak) || 0) &&
        bWrong === lWrong
      );
      const customMSafe = !lv.m || packMeaningIndex.has(k) || bv.m === lv.m;
      if (isStrictlyNewerBaked || (coreSame && customMSafe)) {
        delete localState.srs[k];
        pruned = true;
      }
    }
    if (pruned) {
      if (Object.keys(localState.srs).length === 0) {
        localState.srs = null;
      }
      resetCompactedSrsCache();
      invalidateMergedCache();
    }
    return pruned;
  }

  (function loadPersistedLocalState() {
    try {
      const curRaw = localStorage.getItem(STORAGE_KEY);
      if (!bakedNotebookId) {
        const parsed = parseLocalStateRaw(curRaw || localStorage.getItem(LEGACY_STORAGE_KEY));
        if (parsed) {
          localState = parsed;
          invalidateMergedCache();
          if (pruneRedundantLocalSrs()) saveLocalState();
        }
        return;
      }

      const isNonBlankNotebook = Boolean(
        (Array.isArray(baseData.notes) && baseData.notes.length > 0) ||
        (Array.isArray(baseData.packs) && baseData.packs.length > 0) ||
        (Array.isArray(baseData.knowledge) && baseData.knowledge.length > 0)
      );
      const hasBakedSrs = Boolean(baseData.meta && baseData.meta.srs && Object.keys(baseData.meta.srs).length > 0);
      const alreadyMigrated = Boolean(localStorage.getItem(MIGRATION_FLAG_KEY));

      if (isNonBlankNotebook && (!hasBakedSrs || !bakedNotebookId.startsWith('nb_')) && !alreadyMigrated) {
        const legacyRaw = localStorage.getItem(PROFILE_V2_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          const legacyLoc = parseLocalStateRaw(legacyRaw);
          const curLoc = parseLocalStateRaw(curRaw);
          if (legacyLoc) {
            localState = curLoc ? mergeTwoLocalStates(legacyLoc, curLoc) : legacyLoc;
            localState.dirty = true;
            invalidateMergedCache();
            pruneRedundantLocalSrs();
            saveLocalState();
            try { localStorage.setItem(MIGRATION_FLAG_KEY, '1'); } catch (e) {}
            const srsCnt = localState.srs ? Object.keys(localState.srs).length : 0;
            const daysCnt = localState.dailyLog ? Object.keys(localState.dailyLog).length : 0;
            if (typeof window !== 'undefined') {
              window._autoRecoveredLegacyState = { srsCount: srsCnt, dailyDays: daysCnt };
              setTimeout(() => {
                if (typeof showToast === 'function' && (srsCnt > 0 || daysCnt > 0 || localState.studyPlan)) {
                  showToast(`已自动找回旧缓存记录（${srsCnt} 条刷词记忆）！建议点击左下角「保存离线本」固化。`);
                }
              }, 350);
            }
            return;
          }
        }
      }

      const parsed = parseLocalStateRaw(curRaw);
      if (parsed) {
        localState = parsed;
        invalidateMergedCache();
        if (pruneRedundantLocalSrs()) saveLocalState();
      }
    } catch (e) {}
  })();

  // Pre-expand immutable baked baseData.meta.srs once at startup & sync initial pack fingerprint
  if (baseData && baseData.meta && baseData.meta.srs && typeof baseData.meta.srs === 'object') {
    getExpandedBakedSrs(baseData.meta.srs, String(baseData.meta.stateUpdatedAt || baseData.meta.lastUpdated || ''));
  }
  syncPacksRevSnapshot(localState);

  function showQuotaBanner(errMsg) {
    storageQuotaExceeded = true;
    const banner = document.getElementById('quota-banner');
    const msgEl = document.getElementById('quota-banner-msg');
    if (banner) banner.style.display = 'flex';
    if (msgEl && errMsg) {
      msgEl.textContent = `浏览器 localStorage 写入失败（${errMsg}）。最新修改目前仅保存在内存中，请立即点击右侧「立即导出 HTML」或「备份 JSON」固化保存！`;
    }
  }

  function hideQuotaBanner() {
    storageQuotaExceeded = false;
    const banner = document.getElementById('quota-banner');
    if (banner) banner.style.display = 'none';
  }

  function saveLocalState() {
    if (_draftSaveTimer !== null) {
      clearTimeout(_draftSaveTimer);
      _draftSaveTimer = null;
    }
    _draftSavePending = false;
    checkAndBumpPacksRevFromLocalState(localState);
    invalidateMergedCache();
    try {
      const toStore = {
        ...localState,
        srs: localState.srs ? compactLocalSrsMapIncremental(localState.srs) : null,
        importedPacks: Array.isArray(localState.importedPacks) ? compressPacksForExport(localState.importedPacks) : null
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
      if (storageQuotaExceeded) hideQuotaBanner();
      return true;
    } catch (e) {
      const name = (e && e.name) ? e.name : 'StorageError';
      showQuotaBanner(name);
      return false;
    }
  }

  function updateDirtyBadge() {
    const badge = document.getElementById('dirty-badge');
    const miniDot = document.getElementById('mini-dirty-dot');
    const btn = document.getElementById('btn-export-html');
    const isDirty = Boolean(localState.dirty);
    if (badge) badge.style.display = isDirty ? 'inline-flex' : 'none';
    if (miniDot) miniDot.style.display = isDirty ? 'block' : 'none';
    if (btn) btn.classList.toggle('has-dirty', isDirty);
  }

  function markDirty() {
    localState.dirty = true;
    localState.stateUpdatedAt = getNowIso();
    saveLocalState();
    updateDirtyBadge();
  }

  // =========================================================================
  // Field-Level Timestamp Merge Engine (file:// safe, zero stale rollback)
  // =========================================================================
  function entryTs(obj, fallbackTs) {
    if (!obj || typeof obj !== 'object') return fallbackTs || '';
    return String(obj.updatedAt || obj.ts || obj.lastReviewed || obj.updated || fallbackTs || '');
  }

  function mergeSrsMaps(bakedRaw, localRaw, bakedTs, localTs) {
    const out = {};
    const b = getExpandedBakedSrs(bakedRaw, bakedTs);
    const l = expandSrsMap(localRaw, localTs);
    const bKeys = Object.keys(b);
    const lKeys = Object.keys(l);
    for (let i = 0; i < bKeys.length; i++) {
      const k = bKeys[i];
      const bv = b[k];
      const lv = l[k];
      if (!lv) {
        out[k] = { ...bv };
        continue;
      }
      const useLocal = entryTs(lv, localTs) >= entryTs(bv, bakedTs);
      const winner = useLocal ? { ...lv } : { ...bv };
      const loser = useLocal ? bv : lv;
      const typos = [];
      [winner.recentTypos, loser.recentTypos].forEach(arr => {
        if (Array.isArray(arr)) arr.forEach(t => { if (t && !typos.includes(t)) typos.push(t); });
      });
      if (typos.length) winner.recentTypos = typos.slice(0, 3);
      winner.wrong = Math.max(Number(bv.wrong) || 0, Number(lv.wrong) || 0);
      out[k] = winner;
    }
    for (let i = 0; i < lKeys.length; i++) {
      const k = lKeys[i];
      if (!Object.prototype.hasOwnProperty.call(b, k)) {
        out[k] = { ...l[k] };
      }
    }
    return out;
  }

  function mergeStudyPlanObjects(olderPlan, newerPlan) {
    if (!newerPlan || typeof newerPlan !== 'object') return olderPlan && typeof olderPlan === 'object' ? { ...olderPlan } : null;
    if (!olderPlan || typeof olderPlan !== 'object') return { ...newerPlan };
    const out = { ...olderPlan, ...newerPlan };
    const sameExam = String(newerPlan.examDate || '').trim() === String(olderPlan.examDate || '').trim();
    if (!String(out.planStartDate || '').trim() && olderPlan.planStartDate && sameExam) {
      out.planStartDate = olderPlan.planStartDate;
    }
    const sameWindow = sameExam && String(out.planStartDate || '').trim() === String(olderPlan.planStartDate || '').trim();
    if ((!out.baselineTouched || !Object.keys(out.baselineTouched).length) && olderPlan.baselineTouched && sameWindow) {
      out.baselineTouched = JSON.parse(JSON.stringify(olderPlan.baselineTouched));
    }
    if (olderPlan.stageOverrides || newerPlan.stageOverrides) {
      out.stageOverrides = { ...(olderPlan.stageOverrides || {}), ...(newerPlan.stageOverrides || {}) };
    }
    if (olderPlan.moduleStages || newerPlan.moduleStages) {
      const mergedMs = {};
      MODULE_ORDER.forEach(m => {
        const nv = newerPlan.moduleStages && newerPlan.moduleStages[m];
        const ov = olderPlan.moduleStages && olderPlan.moduleStages[m];
        const chosen = (typeof nv === 'string' && VALID_CAP_STAGES_SET.has(nv))
          ? nv
          : ((typeof ov === 'string' && VALID_CAP_STAGES_SET.has(ov)) ? ov : 'auto');
        mergedMs[m] = chosen;
      });
      out.moduleStages = mergedMs;
    }
    const sameScope = String(newerPlan.vocabScope || '') === String(olderPlan.vocabScope || '');
    if (newerPlan.scopeOverrides && typeof newerPlan.scopeOverrides === 'object') {
      out.scopeOverrides = { ...newerPlan.scopeOverrides };
    } else if (newerPlan.scopeOverrides === undefined && sameScope && olderPlan.scopeOverrides && typeof olderPlan.scopeOverrides === 'object') {
      out.scopeOverrides = { ...olderPlan.scopeOverrides };
    } else {
      out.scopeOverrides = {};
    }
    if (!out.aheadStrategy && olderPlan.aheadStrategy) {
      out.aheadStrategy = olderPlan.aheadStrategy;
    }
    return out;
  }

  function normalizeModCountMap(rawMap) {
    const out = {};
    const src = (rawMap && typeof rawMap === 'object') ? rawMap : {};
    MODULE_ORDER.forEach(m => {
      out[m] = Math.max(0, Math.round(Number(src[m]) || 0));
    });
    return out;
  }

  function normalizeStartTargetsMap(rawMap) {
    if (!rawMap || typeof rawMap !== 'object') return null;
    const out = {};
    let hasAny = false;
    MODULE_ORDER.forEach(m => {
      const v = rawMap[m];
      if (v !== undefined && v !== null && v !== '' && !isNaN(Number(v)) && Number(v) >= 0) {
        out[m] = Math.round(Number(v));
        hasAny = true;
      }
    });
    return hasAny ? out : null;
  }

  function normalizeDailyLogEntry(v) {
    const src = (v && typeof v === 'object') ? v : {};
    const examCnt = Math.max(0, Math.round(Math.max(Number(src.examDone) || 0, Number(src.examsCompleted) || 0)));
    const entry = {
      done: Math.max(0, Math.round(Number(src.done) || 0)),
      correct: Math.max(0, Math.round(Number(src.correct) || 0)),
      minutes: Math.max(0, Math.round((Number(src.minutes) || 0) * 10) / 10),
      byMod: normalizeModCountMap(src.byMod),
      examDone: examCnt,
      examsCompleted: examCnt,
      vocabDone: Math.max(0, Math.round(Number(src.vocabDone) || 0)),
      notesReviewed: Math.max(0, Math.round(Number(src.notesReviewed) || 0))
    };
    const hasGranular = Boolean(src.byModNew || src.byModReview || src.byModExam || src.byModNote);
    if (hasGranular) {
      entry.byModNew = normalizeModCountMap(src.byModNew);
      entry.byModReview = normalizeModCountMap(src.byModReview);
      entry.byModExam = normalizeModCountMap(src.byModExam);
      entry.byModNote = normalizeModCountMap(src.byModNote);
    }
    const st = normalizeStartTargetsMap(src.startTargets);
    if (st) entry.startTargets = st;
    return entry;
  }

  function mergeDailyLogMaps(bakedLog, localLog, preferLocalTargets) {
    const out = {};
    const b = (bakedLog && typeof bakedLog === 'object') ? bakedLog : {};
    const l = (localLog && typeof localLog === 'object') ? localLog : {};
    const days = new Set([...Object.keys(b), ...Object.keys(l)]);
    days.forEach(d => {
      const bv = b[d] ? normalizeDailyLogEntry(b[d]) : null;
      const lv = l[d] ? normalizeDailyLogEntry(l[d]) : null;
      if (!bv) { out[d] = lv; return; }
      if (!lv) { out[d] = bv; return; }
      const mergeMapMax = (ma, mb) => {
        const res = {};
        MODULE_ORDER.forEach(m => {
          res[m] = Math.max(Number((ma || {})[m]) || 0, Number((mb || {})[m]) || 0);
        });
        return res;
      };
      const examCnt = Math.max(bv.examDone, lv.examDone);
      const merged = {
        done: Math.max(bv.done, lv.done),
        correct: Math.max(bv.correct, lv.correct),
        minutes: Math.max(bv.minutes, lv.minutes),
        byMod: mergeMapMax(bv.byMod, lv.byMod),
        examDone: examCnt,
        examsCompleted: examCnt,
        vocabDone: Math.max(bv.vocabDone, lv.vocabDone),
        notesReviewed: Math.max(bv.notesReviewed || 0, lv.notesReviewed || 0)
      };
      const anyGranular = Boolean(
        bv.byModNew || bv.byModReview || bv.byModExam || bv.byModNote ||
        lv.byModNew || lv.byModReview || lv.byModExam || lv.byModNote
      );
      if (anyGranular) {
        merged.byModNew = mergeMapMax(bv.byModNew, lv.byModNew);
        merged.byModReview = mergeMapMax(bv.byModReview, lv.byModReview);
        merged.byModExam = mergeMapMax(bv.byModExam, lv.byModExam);
        merged.byModNote = mergeMapMax(bv.byModNote, lv.byModNote);
      }
      if (preferLocalTargets && lv.startTargets) {
        merged.startTargets = { ...lv.startTargets };
      } else if (bv.startTargets || lv.startTargets) {
        const st = {};
        let hasSt = false;
        MODULE_ORDER.forEach(m => {
          const bHas = bv.startTargets && typeof bv.startTargets[m] === 'number';
          const lHas = lv.startTargets && typeof lv.startTargets[m] === 'number';
          if (bHas && lHas) { st[m] = Math.max(bv.startTargets[m], lv.startTargets[m]); hasSt = true; }
          else if (bHas) { st[m] = bv.startTargets[m]; hasSt = true; }
          else if (lHas) { st[m] = lv.startTargets[m]; hasSt = true; }
        });
        if (hasSt) merged.startTargets = st;
      }
      out[d] = merged;
    });
    return out;
  }

  function normalizeNoteMemoryEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const out = { ...raw };
    const rc = Math.max(Number(raw.reviewCount) || 0, Number(raw.attemptsCount) || 0);
    if (rc > 0) out.reviewCount = rc;
    delete out.attemptsCount;
    if (Array.isArray(out.highlights)) {
      out.highlights = out.highlights.slice(0, 60);
    }
    return out;
  }

  function mergeNoteMemoryMaps(bakedNmRaw, localNmRaw, bakedSfRaw, localSfRaw, bakedTs, localTs) {
    const out = {};
    const b = migrateLegacySpeakingFeedbackIntoNoteMemory(bakedNmRaw, bakedSfRaw);
    const l = migrateLegacySpeakingFeedbackIntoNoteMemory(localNmRaw, localSfRaw);
    const keys = new Set([...Object.keys(b), ...Object.keys(l)]);
    keys.forEach(k => {
      const bv = normalizeNoteMemoryEntry(b[k]);
      const lv = normalizeNoteMemoryEntry(l[k]);
      if (!bv) { out[k] = lv; return; }
      if (!lv) { out[k] = bv; return; }

      const useLocal = entryTs(lv, localTs) >= entryTs(bv, bakedTs);
      const winner = useLocal ? { ...lv } : { ...bv };
      const loser = useLocal ? bv : lv;

      const rc = Math.max(Number(bv.reviewCount) || 0, Number(lv.reviewCount) || 0);
      if (rc > 0) winner.reviewCount = rc;

      if (typeof bv.bestScore === 'number' || typeof lv.bestScore === 'number') {
        const bScore = typeof bv.bestScore === 'number' ? bv.bestScore : -Infinity;
        const lScore = typeof lv.bestScore === 'number' ? lv.bestScore : -Infinity;
        winner.bestScore = Math.max(bScore, lScore);
      }

      // Keep ONLY latest 1 lastAttempt by timestamp, losslessly preserving transcript/localDiag/questionAttempts
      if (bv.lastAttempt || lv.lastAttempt) {
        const bAttTs = bv.lastAttempt ? String(bv.lastAttempt.ts || entryTs(bv, bakedTs)) : '';
        const lAttTs = lv.lastAttempt ? String(lv.lastAttempt.ts || entryTs(lv, localTs)) : '';
        const pickLocalAtt = !bv.lastAttempt || (lv.lastAttempt && lAttTs >= bAttTs);
        const attWin = pickLocalAtt ? { ...lv.lastAttempt } : { ...bv.lastAttempt };
        const attLose = pickLocalAtt ? bv.lastAttempt : lv.lastAttempt;
        if (attLose && typeof attLose === 'object') {
          if (!attWin.transcript && attLose.transcript) attWin.transcript = attLose.transcript;
          if (!attWin.localDiag && attLose.localDiag) attWin.localDiag = { ...attLose.localDiag };
          if (attLose.questionAttempts && typeof attLose.questionAttempts === 'object') {
            attWin.questionAttempts = {
              ...attLose.questionAttempts,
              ...(attWin.questionAttempts && typeof attWin.questionAttempts === 'object' ? attWin.questionAttempts : {})
            };
          }
        }
        winner.lastAttempt = attWin;
      }

      // Keep latest examinerFeedback by timestamp (preserving upgradedAnswer)
      if (bv.examinerFeedback || lv.examinerFeedback) {
        const bFbTs = bv.examinerFeedback ? String(bv.examinerFeedback.updatedAt || entryTs(bv, bakedTs)) : '';
        const lFbTs = lv.examinerFeedback ? String(lv.examinerFeedback.updatedAt || entryTs(lv, localTs)) : '';
        const pickLocalFb = !bv.examinerFeedback || (lv.examinerFeedback && lFbTs >= bFbTs);
        const fbWin = pickLocalFb ? { ...lv.examinerFeedback } : { ...bv.examinerFeedback };
        const fbLose = pickLocalFb ? bv.examinerFeedback : lv.examinerFeedback;
        if (!fbWin.upgradedAnswer && fbLose && fbLose.upgradedAnswer) {
          fbWin.upgradedAnswer = fbLose.upgradedAnswer;
        }
        winner.examinerFeedback = fbWin;
      }

      // Authoritative Reading passage highlights by highlightsUpdatedAt || updatedAt (supports delete & clear to [])
      const bHasHl = Array.isArray(bv.highlights);
      const lHasHl = Array.isArray(lv.highlights);
      if (bHasHl || lHasHl) {
        const bHlTs = String(bv.highlightsUpdatedAt || entryTs(bv, bakedTs));
        const lHlTs = String(lv.highlightsUpdatedAt || entryTs(lv, localTs));
        const pickLocalHl = lHasHl && (!bHasHl || lHlTs >= bHlTs);
        const hlSrc = pickLocalHl ? lv : bv;
        winner.highlights = hlSrc.highlights
          .filter(h => h && typeof h === 'object')
          .map(h => ({ ...h }))
          .slice(0, 60);
        if (hlSrc.highlightsUpdatedAt) {
          winner.highlightsUpdatedAt = String(hlSrc.highlightsUpdatedAt);
        }
      }

      out[k] = winner;
    });
    return out;
  }

  function mergeTimestampedMap(bakedMap, localMap, bakedTs, localTs) {
    const out = {};
    const b = (bakedMap && typeof bakedMap === 'object') ? bakedMap : {};
    const l = (localMap && typeof localMap === 'object') ? localMap : {};
    const keys = new Set([...Object.keys(b), ...Object.keys(l)]);
    keys.forEach(k => {
      const bv = b[k];
      const lv = l[k];
      if (!bv) { out[k] = { ...lv }; return; }
      if (!lv) { out[k] = { ...bv }; return; }
      out[k] = entryTs(lv, localTs) >= entryTs(bv, bakedTs) ? { ...lv } : { ...bv };
    });
    return out;
  }

  function parseDeletedCustomEntry(it) {
    if (!it) return null;
    if (typeof it === 'string') {
      const sep = it.includes('::') ? '::' : (it.includes('|') ? '|' : '');
      if (!sep) return null;
      const idx = it.indexOf(sep);
      const mod = it.slice(0, idx).trim();
      const w = it.slice(idx + sep.length).trim();
      if (!mod || !w) return null;
      return { mod, w };
    }
    if (typeof it === 'object' && it.mod && it.w) {
      const mod = String(it.mod).trim();
      const w = String(it.w).trim();
      if (!mod || !w) return null;
      return { mod, w };
    }
    return null;
  }

  function mergeActiveDraftsMap(bmDrafts, locDrafts, bakedTs, localTs) {
    const out = {};
    const b = (bmDrafts && typeof bmDrafts === 'object') ? bmDrafts : {};
    const l = (locDrafts && typeof locDrafts === 'object') ? locDrafts : {};
    const norm = (v, fbTs) => {
      if (typeof v === 'string') return { text: v, updatedAt: fbTs || '' };
      if (v && typeof v === 'object') return { text: String(v.text || ''), updatedAt: String(v.updatedAt || fbTs || '') };
      return null;
    };
    const keys = new Set([...Object.keys(b), ...Object.keys(l)]);
    keys.forEach(k => {
      const bv = norm(b[k], bakedTs);
      const lv = norm(l[k], localTs);
      if (!bv) { if (lv) out[k] = lv; return; }
      if (!lv) { out[k] = bv; return; }
      out[k] = lv.updatedAt >= bv.updatedAt ? lv : bv;
    });
    return out;
  }

  function mergeBakedAndLocalState(bakedMeta, loc) {
    const bm = (bakedMeta && typeof bakedMeta === 'object') ? bakedMeta : {};
    const bakedTs = String(bm.stateUpdatedAt || bm.lastUpdated || '');
    const localTs = String(loc.stateUpdatedAt || '');
    const localWinsScalar = !bakedTs || (localTs && localTs >= bakedTs) || (loc.dirty && !bakedTs);

    const masteredIds = (loc.masteredIds !== null && localWinsScalar)
      ? loc.masteredIds
      : (Array.isArray(bm.masteredIds) ? bm.masteredIds : (loc.masteredIds || []));

    const srs = mergeSrsMaps(bm.srs, loc.srs, bakedTs, localTs);
    const dailyLog = mergeDailyLogMaps(bm.dailyLog, loc.dailyLog, localWinsScalar);
    const noteMemory = mergeNoteMemoryMaps(bm.noteMemory, loc.noteMemory, bm.speakingFeedback, null, bakedTs, localTs);
    const kbMemory = mergeTimestampedMap(bm.kbMemory, loc.kbMemory, bakedTs, localTs);

    const studyPlan = (loc.studyPlan && (localWinsScalar || !bm.studyPlan))
      ? mergeStudyPlanObjects(bm.studyPlan, loc.studyPlan)
      : mergeStudyPlanObjects(loc.studyPlan, bm.studyPlan);
    const mockHistory = mergeMockHistoryArrays(bm.mockHistory, loc.mockHistory);

    const bmUi = (bm.uiMemory && typeof bm.uiMemory === 'object') ? bm.uiMemory : {};
    const locUi = (loc.uiMemory && typeof loc.uiMemory === 'object') ? loc.uiMemory : {};
    const mergedDrafts = mergeActiveDraftsMap(bmUi.activeDrafts, locUi.activeDrafts, bakedTs, localTs);
    const mergeSrsTodayTrack = (a, b) => {
      const ta = (a && typeof a === 'object' && a.date) ? a : null;
      const tb = (b && typeof b === 'object' && b.date) ? b : null;
      if (!ta) return tb ? { ...tb } : undefined;
      if (!tb) return { ...ta };
      if (ta.date !== tb.date) return ta.date > tb.date ? { ...ta } : { ...tb };
      const uniq = (x, y) => Array.from(new Set([...(Array.isArray(x) ? x : []), ...(Array.isArray(y) ? y : [])].filter(Boolean)));
      const creditedNew = uniq(ta.creditedNew, tb.creditedNew);
      const creditedNewSet = new Set(creditedNew);
      const creditedReview = uniq(ta.creditedReview, tb.creditedReview).filter(k => !creditedNewSet.has(k));
      const creditedAll = new Set([...creditedNew, ...creditedReview]);
      const untracked = uniq(ta.untracked, tb.untracked).filter(k => !creditedAll.has(k));
      return { date: ta.date, creditedNew, creditedReview, untracked };
    };
    const mergedSrsTrack = mergeSrsTodayTrack(bmUi.srsTodayTrack, locUi.srsTodayTrack);
    const mergedTimerMode = (bmUi.trainerTimerMode || locUi.trainerTimerMode)
      ? (localWinsScalar
        ? { ...(bmUi.trainerTimerMode || {}), ...(locUi.trainerTimerMode || {}) }
        : { ...(locUi.trainerTimerMode || {}), ...(bmUi.trainerTimerMode || {}) })
      : undefined;
    const uiMemory = localWinsScalar
      ? {
          ...bmUi,
          ...locUi,
          partLastStudied: { ...(bmUi.partLastStudied || {}), ...(locUi.partLastStudied || {}) },
          activeDrafts: mergedDrafts
        }
      : {
          ...locUi,
          ...bmUi,
          partLastStudied: { ...(locUi.partLastStudied || {}), ...(bmUi.partLastStudied || {}) },
          activeDrafts: mergedDrafts
        };
    if (mergedSrsTrack) uiMemory.srsTodayTrack = mergedSrsTrack;
    if (mergedTimerMode) uiMemory.trainerTimerMode = mergedTimerMode;

    // Deleted Notes tombstones (merge baked + local; active local add/edit overrides baked tombstone)
    const deletedNoteSet = new Set();
    (Array.isArray(bm.deletedNoteIds) ? bm.deletedNoteIds : []).forEach(id => {
      if (id) deletedNoteSet.add(String(id).trim());
    });
    (Array.isArray(loc.addedNotes) ? loc.addedNotes : []).forEach(n => {
      if (n && n.id) deletedNoteSet.delete(String(n.id).trim());
    });
    if (loc.editedNotes && typeof loc.editedNotes === 'object') {
      Object.keys(loc.editedNotes).forEach(id => {
        if (id && loc.editedNotes[id]) deletedNoteSet.delete(String(id).trim());
      });
    }
    (Array.isArray(loc.deletedNoteIds) ? loc.deletedNoteIds : []).forEach(id => {
      if (id) deletedNoteSet.add(String(id).trim());
    });

    // Deleted Tips tombstones (merge baked + local; active local tips override baked tombstone)
    const deletedTipSet = new Set();
    (Array.isArray(bm.deletedTipIds) ? bm.deletedTipIds : []).forEach(id => {
      if (id) deletedTipSet.add(String(id).trim());
    });
    const collectLocalTips = card => {
      if (card && card.type === 'tips' && Array.isArray(card.items)) {
        card.items.forEach(it => { if (it && it.id) deletedTipSet.delete(String(it.id).trim()); });
      }
    };
    (Array.isArray(loc.addedKnowledge) ? loc.addedKnowledge : []).forEach(collectLocalTips);
    if (loc.editedKnowledge && typeof loc.editedKnowledge === 'object') {
      Object.values(loc.editedKnowledge).forEach(collectLocalTips);
    }
    (Array.isArray(loc.deletedTipIds) ? loc.deletedTipIds : []).forEach(id => {
      if (id) deletedTipSet.add(String(id).trim());
    });

    // Deleted Custom Words tombstones (accept {mod,w} & 'mod::word'; active local customWords override baked!)
    const deletedCustomMap = new Map();
    [...(Array.isArray(bm.deletedCustomWords) ? bm.deletedCustomWords : []), ...(Array.isArray(loc.deletedCustomWords) ? loc.deletedCustomWords : [])].forEach(raw => {
      const parsed = parseDeletedCustomEntry(raw);
      if (parsed) {
        deletedCustomMap.set(`${parsed.mod}|${parsed.w.toLowerCase()}`, parsed);
      }
    });
    (Array.isArray(loc.customWords) ? loc.customWords : []).forEach(cw => {
      if (cw && cw.mod && cw.w) {
        deletedCustomMap.delete(`${String(cw.mod).trim()}|${String(cw.w).trim().toLowerCase()}`);
      }
    });

    const clearedPackSet = new Set();
    [...(Array.isArray(bm.clearedCustomPackIds) ? bm.clearedCustomPackIds : []), ...(Array.isArray(loc.clearedCustomPackIds) ? loc.clearedCustomPackIds : [])].forEach(pid => {
      if (pid) clearedPackSet.add(String(pid).trim());
    });

    const deletedKbSet = new Set();
    [...(Array.isArray(bm.deletedKnowledgeIds) ? bm.deletedKnowledgeIds : []), ...(Array.isArray(loc.deletedKnowledgeIds) ? loc.deletedKnowledgeIds : [])].forEach(id => {
      if (id) deletedKbSet.add(String(id));
    });
    (Array.isArray(loc.addedKnowledge) ? loc.addedKnowledge : []).forEach(k => {
      if (k && k.id) deletedKbSet.delete(String(k.id));
    });
    if (loc.editedKnowledge && typeof loc.editedKnowledge === 'object') {
      Object.keys(loc.editedKnowledge).forEach(id => {
        if (id && loc.editedKnowledge[id]) deletedKbSet.delete(String(id));
      });
    }

    return {
      masteredIds,
      srs,
      dailyLog,
      noteMemory,
      kbMemory,
      studyPlan,
      mockHistory,
      uiMemory,
      deletedNoteIds: Array.from(deletedNoteSet),
      deletedTipIds: Array.from(deletedTipSet),
      deletedCustomWords: Array.from(deletedCustomMap.values()),
      clearedCustomPackIds: Array.from(clearedPackSet),
      deletedKnowledgeIds: Array.from(deletedKbSet),
      stateUpdatedAt: localTs > bakedTs ? localTs : bakedTs
    };
  }

  // =========================================================================
  // Daily Activity Log, UI Memory & Merged Data Snapshot
  // =========================================================================
  function getTodayStatsObj(mergedStateOpt) {
    const today = getTodayIso();
    let mergedMeta = (mergedStateOpt && typeof mergedStateOpt === 'object') ? mergedStateOpt : null;
    if (!mergedMeta) {
      const baseMetaRef = (baseData && baseData.meta) || null;
      if (
        _mergedCache !== null &&
        _mergedCacheRev === _stateRev &&
        _mergedCacheToday === today &&
        _mergedCacheBaseRef === baseData &&
        _mergedCacheBaseMetaRef === baseMetaRef &&
        _mergedCacheLocalRef === localState
      ) {
        mergedMeta = _mergedCache;
      } else {
        mergedMeta = mergeBakedAndLocalState(baseData.meta, localState);
      }
    }
    const logToday = (mergedMeta.dailyLog && mergedMeta.dailyLog[today]) || null;
    const baseStats = (baseData.meta && baseData.meta.todayStats) ? baseData.meta.todayStats : null;
    const src = localState.todayStats || baseStats;
    const goal = (src && Number(src.goal) > 0) ? Number(src.goal) : 25;
    let done = 0;
    let correct = 0;
    if (src && src.date === today) {
      done = Number(src.done) || 0;
      correct = Number(src.correct) || 0;
    }
    if (logToday) {
      done = Math.max(done, Number(logToday.done) || 0);
      correct = Math.max(correct, Number(logToday.correct) || 0);
    }
    return { date: today, done, correct, goal };
  }

  function recordTodayActivity(isCorrect, modOpt, minutesDelta, extraFlags) {
    const flags = extraFlags && typeof extraFlags === 'object' ? extraFlags : {};
    if (flags.duplicate) {
      markDirty();
      return;
    }
    const today = getTodayIso();
    const mergedBefore = (flags._mergedSnapshot && typeof flags._mergedSnapshot === 'object')
      ? flags._mergedSnapshot
      : getMergedData();
    const curLogPre = (mergedBefore.dailyLog && mergedBefore.dailyLog[today]) || null;
    let frozenTargets = flags.startTargets ? normalizeStartTargetsMap(flags.startTargets) : null;
    if (!frozenTargets && !(curLogPre && curLogPre.startTargets) && typeof computeStartTargetsSnapshot === 'function') {
      frozenTargets = normalizeStartTargetsMap(computeStartTargetsSnapshot(mergedBefore));
    }

    const st = getTodayStatsObj(mergedBefore);
    st.done += 1;
    if (isCorrect) st.correct += 1;
    localState.todayStats = st;
    invalidateMergedCache();

    const preDailyLog = (mergedBefore && mergedBefore.dailyLog && typeof mergedBefore.dailyLog === 'object')
      ? mergedBefore.dailyLog
      : {};
    if (!localState.dailyLog) localState.dailyLog = { ...preDailyLog };
    const rawPreToday = preDailyLog[today] || localState.dailyLog[today] || null;
    const curLog = normalizeDailyLogEntry(rawPreToday);
    if (!curLog.byModNew) curLog.byModNew = normalizeModCountMap(curLog.byModNew);
    if (!curLog.byModReview) curLog.byModReview = normalizeModCountMap(curLog.byModReview);
    if (!curLog.byModExam) curLog.byModExam = normalizeModCountMap(curLog.byModExam);
    if (!curLog.byModNote) curLog.byModNote = normalizeModCountMap(curLog.byModNote);
    if (curLog.byMod) {
      // Per-module lossless backfill: preserve pre-existing same-day legacy vocab counts in byMod
      // not yet accounted for in granular counters (covers both V6->V7/V8 mid-day upgrade and
      // modules whose legacy counts were skipped when another module initialized byModNew first).
      const srsTodayCounts = { writing: 0, speaking: 0, listening: 0, reading: 0 };
      const allSrs = (mergedBefore && mergedBefore.srs) || {};
      const uiMemPre = (mergedBefore && mergedBefore.uiMemory) || {};
      const trackPre = (uiMemPre.srsTodayTrack && uiMemPre.srsTodayTrack.date === today)
        ? uiMemPre.srsTodayTrack
        : null;
      const untrackedPre = new Set(Array.isArray(trackPre && trackPre.untracked) ? trackPre.untracked : []);
      const skipCurrentKey = (typeof flags.srsKey === 'string' && flags.srsKey) ? flags.srsKey : '';
      Object.keys(allSrs).forEach(k => {
        if (k === skipCurrentKey || untrackedPre.has(k)) return;
        const rec = allSrs[k];
        if (!rec || srsTodayCounts[rec.mod] === undefined) return;
        const upd = String(rec.updated || (rec.updatedAt ? isoTimestampToLocalDate(String(rec.updatedAt)) : ''));
        if (upd === today) srsTodayCounts[rec.mod]++;
      });
      MODULE_ORDER.forEach(mm => {
        const leg = Number(curLog.byMod[mm]) || 0;
        const curNew = Number(curLog.byModNew[mm]) || 0;
        const curRev = Number(curLog.byModReview[mm]) || 0;
        const curExam = Number(curLog.byModExam[mm]) || 0;
        const curNote = Number(curLog.byModNote[mm]) || 0;
        const granSum = curNew + curRev + curExam + curNote;
        const unaccountedLegacy = Math.max(0, leg - granSum);
        const unaccountedSrs = Math.max(0, srsTodayCounts[mm] - (curNew + curRev));
        if (unaccountedLegacy > 0 && unaccountedSrs > 0) {
          curLog.byModNew[mm] = curNew + Math.min(unaccountedLegacy, unaccountedSrs);
        }
      });
    }
    if (!curLog.startTargets && frozenTargets) {
      curLog.startTargets = frozenTargets;
    }
    curLog.done = Math.max(curLog.done + 1, st.done);
    if (isCorrect) curLog.correct = Math.max(curLog.correct + 1, st.correct);
    curLog.minutes = Math.round(((Number(curLog.minutes) || 0) + (Number(minutesDelta) || 0.5)) * 10) / 10;
    const validMod = Boolean(modOpt && MODULE_ORDER.includes(modOpt));
    if (validMod) {
      curLog.byMod[modOpt] = (Number(curLog.byMod[modOpt]) || 0) + 1;
    }
    if (flags.examDone || flags.examCompleted) {
      curLog.examDone = (Number(curLog.examDone) || 0) + 1;
      if (validMod) curLog.byModExam[modOpt] = (Number(curLog.byModExam[modOpt]) || 0) + 1;
    }
    if (flags.noteDone) {
      curLog.notesReviewed = (Number(curLog.notesReviewed) || 0) + 1;
      if (validMod) curLog.byModNote[modOpt] = (Number(curLog.byModNote[modOpt]) || 0) + 1;
    }
    if (flags.vocabNew) {
      curLog.vocabDone = (Number(curLog.vocabDone) || 0) + 1;
      if (validMod) curLog.byModNew[modOpt] = (Number(curLog.byModNew[modOpt]) || 0) + 1;
    } else if (flags.vocabReview) {
      curLog.vocabDone = (Number(curLog.vocabDone) || 0) + 1;
      if (validMod) curLog.byModReview[modOpt] = (Number(curLog.byModReview[modOpt]) || 0) + 1;
    } else if (flags.vocabDone) {
      curLog.vocabDone = (Number(curLog.vocabDone) || 0) + 1;
    }
    localState.dailyLog[today] = curLog;
    markDirty();
  }

  function setDailyGoal(goal) {
    const st = getTodayStatsObj();
    st.goal = goal;
    localState.todayStats = st;
    invalidateMergedCache();
    markDirty();
    if (typeof renderAll === 'function') renderAll();
  }

  function saveUiMemory(patch) {
    if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
    Object.assign(localState.uiMemory, patch);
    localState.stateUpdatedAt = getNowIso();
    invalidateMergedCache();
    saveLocalState();
  }

  function flushActiveDrafts() {
    if (_draftSaveTimer !== null) {
      clearTimeout(_draftSaveTimer);
      _draftSaveTimer = null;
    }
    if (_draftSavePending) {
      _draftSavePending = false;
      saveLocalState();
    }
  }

  function setActiveDraft(noteId, text) {
    if (!noteId) return;
    if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
    if (!localState.uiMemory.activeDrafts || typeof localState.uiMemory.activeDrafts !== 'object') {
      localState.uiMemory.activeDrafts = {};
    }
    const nowIso = getNowIso();
    localState.uiMemory.activeDrafts[noteId] = { text: String(text || ''), updatedAt: nowIso };
    localState.stateUpdatedAt = nowIso;
    invalidateMergedCache();
    _draftSavePending = true;
    if (_draftSaveTimer !== null) clearTimeout(_draftSaveTimer);
    _draftSaveTimer = setTimeout(() => {
      _draftSaveTimer = null;
      if (_draftSavePending) {
        _draftSavePending = false;
        saveLocalState();
      }
    }, 500);
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', flushActiveDrafts);
    window.addEventListener('beforeunload', flushActiveDrafts);
  }

  function getActiveDraft(noteId) {
    if (!noteId) return '';
    const bm = (baseData && baseData.meta && typeof baseData.meta === 'object') ? baseData.meta : {};
    const bakedTs = String(bm.stateUpdatedAt || bm.lastUpdated || '');
    const localTs = String((localState && localState.stateUpdatedAt) || '');
    const rawB = (bm.uiMemory && bm.uiMemory.activeDrafts) ? bm.uiMemory.activeDrafts[noteId] : null;
    const rawL = (localState && localState.uiMemory && localState.uiMemory.activeDrafts) ? localState.uiMemory.activeDrafts[noteId] : null;
    const norm = (v, fbTs) => {
      if (typeof v === 'string') return { text: v, updatedAt: fbTs || '' };
      if (v && typeof v === 'object') return { text: String(v.text || ''), updatedAt: String(v.updatedAt || fbTs || '') };
      return null;
    };
    const bv = norm(rawB, bakedTs);
    const lv = norm(rawL, localTs);
    if (!bv && !lv) return '';
    if (!bv) return lv.text;
    if (!lv) return bv.text;
    return lv.updatedAt >= bv.updatedAt ? lv.text : bv.text;
  }

  function getMergedData() {
    const today = getTodayIso();
    const baseMetaRef = (baseData && baseData.meta) || null;
    if (
      _mergedCache !== null &&
      _mergedCacheRev === _stateRev &&
      _mergedCacheToday === today &&
      _mergedCacheBaseRef === baseData &&
      _mergedCacheBaseMetaRef === baseMetaRef &&
      _mergedCacheLocalRef === localState
    ) {
      return _mergedCache;
    }
    const mergedState = mergeBakedAndLocalState(baseData.meta, localState);
    const deletedSet = new Set(mergedState.deletedNoteIds || []);
    const editedMap = localState.editedNotes || {};
    const mergedNotes = [];
    const noteIds = new Set();

    (baseData.notes || []).forEach(n => {
      if (deletedSet.has(n.id)) return;
      const finalNote = editedMap[n.id] ? editedMap[n.id] : n;
      mergedNotes.push(finalNote);
      noteIds.add(finalNote.id);
    });
    (localState.addedNotes || []).forEach(n => {
      if (deletedSet.has(n.id)) return;
      const finalNote = editedMap[n.id] ? editedMap[n.id] : n;
      if (!noteIds.has(finalNote.id)) {
        mergedNotes.push(finalNote);
        noteIds.add(finalNote.id);
      }
    });

    const deletedKbSet = new Set(mergedState.deletedKnowledgeIds || []);
    const deletedTipSet = new Set(mergedState.deletedTipIds || []);
    const editedKbMap = localState.editedKnowledge || {};
    const mergedKb = [];
    const kbMap = new Map();
    const mergeTipsItemsUnion = (baseItems, localItems) => {
      const out = [];
      const seen = new Set();
      (Array.isArray(localItems) ? localItems : []).forEach(it => {
        if (!it || typeof it !== 'object' || !it.id || !it.text || deletedTipSet.has(it.id) || seen.has(it.id)) return;
        seen.add(it.id);
        out.push({ ...it });
      });
      (Array.isArray(baseItems) ? baseItems : []).forEach(it => {
        if (!it || typeof it !== 'object' || !it.id || !it.text || deletedTipSet.has(it.id) || seen.has(it.id)) return;
        seen.add(it.id);
        out.push({ ...it });
      });
      return sortTipItems(out);
    };
    const upsertMergedKb = (k, isFromBase) => {
      if (!k || !k.id || deletedKbSet.has(k.id)) return;
      const localOverride = isFromBase ? editedKbMap[k.id] : null;
      let finalKb = localOverride || k;
      if (!finalKb || !finalKb.id || deletedKbSet.has(finalKb.id)) return;
      if (finalKb.type === 'tips') {
        const baseItems = isFromBase ? k.items : (kbMap.has(finalKb.id) ? mergedKb[kbMap.get(finalKb.id)].items : []);
        const localItems = localOverride ? localOverride.items : (isFromBase ? [] : finalKb.items);
        finalKb = { ...finalKb, items: mergeTipsItemsUnion(baseItems, localItems) };
      }
      if (kbMap.has(finalKb.id)) {
        mergedKb[kbMap.get(finalKb.id)] = finalKb;
      } else {
        kbMap.set(finalKb.id, mergedKb.length);
        mergedKb.push(finalKb);
      }
    };
    (baseData.knowledge || []).forEach(k => upsertMergedKb(k, true));
    (localState.addedKnowledge || []).forEach(k => upsertMergedKb(k, false));
    Object.keys(editedKbMap).forEach(kid => {
      if (!kbMap.has(kid) && editedKbMap[kid]) upsertMergedKb(editedKbMap[kid], false);
    });

    const deletedCustomSet = new Set(
      (mergedState.deletedCustomWords || []).map(x => `${x.mod}|${String(x.w).trim().toLowerCase()}`)
    );

    // Combine baseData.packs with any non-overlapping extra importedPacks (never shadow base packs!)
    const basePacks = Array.isArray(baseData.packs) ? baseData.packs : [];
    const basePackIdSet = new Set(basePacks.map(p => p && p.id).filter(Boolean));
    const extraImported = Array.isArray(localState.importedPacks)
      ? localState.importedPacks.filter(p => p && p.id && !basePackIdSet.has(p.id))
      : [];
    const sourcePacks = [...basePacks, ...extraImported];

    const mergedPacks = [];
    const emptiedCustomPackIds = new Set();
    sourcePacks.forEach(p => {
      if (!p) return;
      let items = Array.isArray(p.items) ? p.items.map(it => ({ ...it })) : [];
      if (String(p.id || '').endsWith('-CUSTOM')) {
        const hadItems = items.length > 0;
        items = items.filter(it => !deletedCustomSet.has(`${p.module}|${String(it.w || '').trim().toLowerCase()}`));
        if (!items.length) {
          if (hadItems && p.id) emptiedCustomPackIds.add(String(p.id));
          return;
        }
      }
      mergedPacks.push({ ...p, items });
    });

    const customByMod = {};
    (localState.customWords || []).forEach(cw => {
      if (!cw || !cw.mod || !cw.w) return;
      if (deletedCustomSet.has(`${cw.mod}|${String(cw.w).trim().toLowerCase()}`)) return;
      if (!customByMod[cw.mod]) customByMod[cw.mod] = [];
      customByMod[cw.mod].push(cw);
    });
    Object.keys(customByMod).forEach(mod => {
      const prefix = MODULE_PREFIX[mod] || 'W';
      const customId = `PK-${prefix}-CUSTOM`;
      let pack = mergedPacks.find(p => p.id === customId);
      if (!pack) {
        pack = {
          id: customId,
          module: mod,
          tier: 'T1',
          tierLabel: '个人极速录词',
          part: '⚡ 自定义词袋',
          title: '个人极速录词库（自定义）',
          subtitle: '通过右上角「⚡ 录词」或智能导入收录的生词与高分搭配',
          items: []
        };
        mergedPacks.unshift(pack);
      }
      customByMod[mod].forEach(cw => {
        const item = {
          w: cw.w,
          m: cw.m,
          k: cw.k || (cw.w.includes(' ') ? 'phrase' : 'word'),
          t: cw.tier || 'T1',
          f: cw.f || '',
          src: cw.src || '极速录词',
          tip: cw.tip || ''
        };
        registerWordMeta(mod, item.w, item.m);
        const key = String(cw.w).trim().toLowerCase();
        const existingIdx = pack.items.findIndex(it => String(it.w).trim().toLowerCase() === key);
        if (existingIdx >= 0) pack.items[existingIdx] = item;
        else pack.items.unshift(item);
      });
    });

    // Strip any currently active items/packs from exported tombstones so re-adds never collide
    const activeCustomWordKeys = new Set();
    const activeCustomPackIds = new Set();
    mergedPacks.forEach(p => {
      if (p && String(p.id || '').endsWith('-CUSTOM') && Array.isArray(p.items) && p.items.length > 0) {
        activeCustomPackIds.add(String(p.id));
        p.items.forEach(it => {
          if (it && it.w) activeCustomWordKeys.add(`${p.module}|${String(it.w).trim().toLowerCase()}`);
        });
      }
    });
    const finalDeletedCustomWords = (mergedState.deletedCustomWords || []).filter(
      x => !activeCustomWordKeys.has(`${x.mod}|${String(x.w).trim().toLowerCase()}`)
    );
    const clearedPackUnion = new Set([
      ...(mergedState.clearedCustomPackIds || []),
      ...Array.from(emptiedCustomPackIds)
    ]);
    activeCustomPackIds.forEach(pid => clearedPackUnion.delete(pid));
    const finalClearedCustomPackIds = Array.from(clearedPackUnion);

    const activeTipIds = new Set();
    mergedKb.forEach(k => {
      if (k && k.type === 'tips' && Array.isArray(k.items)) {
        k.items.forEach(it => { if (it && it.id) activeTipIds.add(String(it.id)); });
      }
    });
    const finalDeletedNoteIds = (mergedState.deletedNoteIds || []).filter(id => !noteIds.has(id));
    const finalDeletedTipIds = (mergedState.deletedTipIds || []).filter(id => !activeTipIds.has(id));

    const masteredSet = new Set(mergedState.masteredIds || []);
    const todayStats = getTodayStatsObj(mergedState);

    const result = {
      meta: {
        ...(baseData.meta || {}),
        version: '3.0',
        notebookId: bakedNotebookId || (baseData.meta && baseData.meta.notebookId) || undefined,
        stateUpdatedAt: mergedState.stateUpdatedAt || getNowIso(),
        masteredIds: Array.from(masteredSet),
        srs: mergedState.srs,
        todayStats,
        dailyLog: mergedState.dailyLog,
        noteMemory: mergedState.noteMemory,
        kbMemory: mergedState.kbMemory,
        studyPlan: mergedState.studyPlan,
        mockHistory: mergedState.mockHistory,
        uiMemory: mergedState.uiMemory,
        deletedNoteIds: finalDeletedNoteIds,
        deletedTipIds: finalDeletedTipIds,
        deletedCustomWords: finalDeletedCustomWords,
        clearedCustomPackIds: finalClearedCustomPackIds,
        deletedKnowledgeIds: mergedState.deletedKnowledgeIds
      },
      modules: baseData.modules,
      notes: mergedNotes,
      knowledge: mergedKb,
      packs: mergedPacks,
      masteredSet,
      srs: mergedState.srs,
      todayStats,
      dailyLog: mergedState.dailyLog,
      noteMemory: mergedState.noteMemory,
      kbMemory: mergedState.kbMemory,
      studyPlan: mergedState.studyPlan,
      mockHistory: mergedState.mockHistory,
      uiMemory: mergedState.uiMemory
    };
    _mergedCache = result;
    _mergedCacheRev = _stateRev;
    _mergedCacheToday = today;
    _mergedCacheBaseRef = baseData;
    _mergedCacheBaseMetaRef = baseMetaRef;
    _mergedCacheLocalRef = localState;
    return result;
  }

  // =========================================================================
  // 6-Tier Adaptive SRS + Minimal Note/KB Memory Helpers
  // =========================================================================
  function getTodaySrsTrackObj(uiMem, today) {
    const raw = (uiMem && uiMem.srsTodayTrack && typeof uiMem.srsTodayTrack === 'object' && uiMem.srsTodayTrack.date === today)
      ? uiMem.srsTodayTrack
      : null;
    return {
      date: today,
      creditedNew: Array.isArray(raw && raw.creditedNew) ? raw.creditedNew.slice() : [],
      creditedReview: Array.isArray(raw && raw.creditedReview) ? raw.creditedReview.slice() : [],
      untracked: Array.isArray(raw && raw.untracked) ? raw.untracked.slice() : []
    };
  }

  function setSrsRating(mod, word, meaning, ratingChoice, trackProgress, explicitCorrect, typoStr) {
    const merged = getMergedData();
    if (localState.srs === null) localState.srs = {};
    const key = srsKey(mod, word);
    const prev = (merged.srs && merged.srs[key]) || {};
    const prevLv = Number(prev.level) || 0;
    const today = getTodayIso();
    const prevUpdated = String(prev.updated || (prev.updatedAt ? isoTimestampToLocalDate(String(prev.updatedAt)) : ''));

    // Track per-day credited vs untracked (e.g. exam/manual trackProgress=false) touches so:
    // (a) duplicate trainer clicks never inflate daily counters, and
    // (b) clearing an exam-wrong word in trainer still receives proper vocab review credit!
    const srsTrack = getTodaySrsTrackObj(merged.uiMemory, today);
    const creditedNewSet = new Set(srsTrack.creditedNew);
    const creditedRevSet = new Set(srsTrack.creditedReview);
    const untrackedSet = new Set(srsTrack.untracked);
    const alreadyCreditedToday = Boolean(
      creditedNewSet.has(key) ||
      creditedRevSet.has(key) ||
      (prevLv > 0 && prevUpdated === today && !untrackedSet.has(key))
    );

    // Freeze start-of-day new-word targets BEFORE mutating localState.srs so unseen counts match start-of-day
    let preStartTargets = null;
    if (trackProgress && !alreadyCreditedToday) {
      const todayLog = merged.dailyLog && merged.dailyLog[today];
      if (!(todayLog && todayLog.startTargets) && typeof computeStartTargetsSnapshot === 'function') {
        preStartTargets = computeStartTargetsSnapshot(merged);
      }
    }

    let nextLevel = 1;
    if (ratingChoice === 1) nextLevel = 1;
    else if (ratingChoice === 2) nextLevel = 2;
    else if (ratingChoice >= 3) {
      // Anti-cheese: already-L3+ word re-rated on the same calendar day stays at prevLv
      nextLevel = prevLv >= 3
        ? (prevUpdated === today ? prevLv : Math.min(6, prevLv + 1))
        : 3;
    }

    const sameDayL3ReRate = (ratingChoice >= 3 && prevLv >= 3 && prevUpdated === today);
    const nextStreak = nextLevel >= 3
      ? (sameDayL3ReRate ? Math.max(1, Number(prev.streak) || 1) : (Number(prev.streak) || 0) + 1)
      : 0;
    const nextWrong = nextLevel === 1 ? (Number(prev.wrong) || 0) + 1 : (Number(prev.wrong) || 0);
    const baseInterval = SRS_INTERVALS[nextLevel] !== undefined ? SRS_INTERVALS[nextLevel] : 4;
    let dueDate = addDaysIso(today, baseInterval);

    if (typeof applySelectivePreExamClamp === 'function') {
      dueDate = applySelectivePreExamClamp(dueDate, nextLevel, nextWrong, nextStreak, merged.studyPlan);
    }

    const recentTypos = Array.isArray(prev.recentTypos) ? [...prev.recentTypos] : [];
    if (typoStr && String(typoStr).trim() && String(typoStr).trim().toLowerCase() !== String(word || '').trim().toLowerCase()) {
      const cleanT = String(typoStr).trim();
      const idx = recentTypos.indexOf(cleanT);
      if (idx >= 0) recentTypos.splice(idx, 1);
      recentTypos.unshift(cleanT);
    }

    const rec = {
      level: nextLevel,
      due: dueDate,
      streak: nextStreak,
      wrong: nextWrong,
      mod,
      w: word,
      updated: today,
      updatedAt: getNowIso()
    };
    const finalM = meaning || prev.m || '';
    if (finalM && !packMeaningIndex.has(key)) rec.m = finalM;
    if (recentTypos.length) rec.recentTypos = recentTypos.slice(0, 3);

    localState.srs[key] = rec;
    if (!localState.uiMemory || typeof localState.uiMemory !== 'object') {
      localState.uiMemory = merged.uiMemory ? { ...merged.uiMemory } : {};
    }
    invalidateMergedCache();

    if (trackProgress) {
      if (alreadyCreditedToday) {
        // Duplicate click / re-rating of the same word today must NEVER inflate daily new/review counters
        markDirty();
      } else {
        const isOk = explicitCorrect !== undefined && explicitCorrect !== null ? Boolean(explicitCorrect) : nextLevel >= 2;
        const isNewCredit = prevLv === 0;
        untrackedSet.delete(key);
        if (isNewCredit) creditedNewSet.add(key);
        else creditedRevSet.add(key);
        localState.uiMemory.srsTodayTrack = {
          date: today,
          creditedNew: Array.from(creditedNewSet),
          creditedReview: Array.from(creditedRevSet),
          untracked: Array.from(untrackedSet)
        };
        invalidateMergedCache();
        const flags = isNewCredit
          ? { vocabDone: true, vocabNew: true, startTargets: preStartTargets, srsKey: key, _mergedSnapshot: merged }
          : { vocabDone: true, vocabReview: true, startTargets: preStartTargets, srsKey: key, _mergedSnapshot: merged };
        recordTodayActivity(isOk, mod, 0.5, flags);
      }
    } else {
      if (!creditedNewSet.has(key) && !creditedRevSet.has(key)) {
        untrackedSet.add(key);
        localState.uiMemory.srsTodayTrack = {
          date: today,
          creditedNew: Array.from(creditedNewSet),
          creditedReview: Array.from(creditedRevSet),
          untracked: Array.from(untrackedSet)
        };
        invalidateMergedCache();
      }
      markDirty();
    }
    return rec;
  }

  function countDueSrs(data, modFilter) {
    const srsMap = (data && data.srs) || {};
    const today = getTodayIso();
    let count = 0;
    for (const key in srsMap) {
      if (!Object.prototype.hasOwnProperty.call(srsMap, key)) continue;
      const entry = srsMap[key];
      if (!entry || !entry.w) continue;
      if (modFilter && entry.mod !== modFilter) continue;
      if (entry.level === 1 || !entry.due || entry.due <= today) {
        count++;
      }
    }
    return count;
  }

  function getDueSrsList(data, modFilter) {
    const today = getTodayIso();
    const list = [];
    Object.keys(data.srs || {}).forEach(key => {
      const entry = data.srs[key];
      if (!entry || !entry.w) return;
      if (modFilter && entry.mod !== modFilter) return;
      if (entry.level === 1 || !entry.due || entry.due <= today) {
        list.push({
          ...entry,
          m: getWordMeaning(entry.mod, entry.w, entry)
        });
      }
    });
    list.sort((a, b) => {
      if ((a.level || 1) !== (b.level || 1)) return (a.level || 1) - (b.level || 1);
      if ((b.wrong || 0) !== (a.wrong || 0)) return (b.wrong || 0) - (a.wrong || 0);
      return String(a.due || '').localeCompare(String(b.due || ''));
    });
    return list;
  }

  function updateNoteMemory(noteId, patch, syncMastery) {
    if (!noteId) return null;
    const merged = getMergedData();
    if (!localState.noteMemory) localState.noteMemory = { ...merged.noteMemory };
    const prev = normalizeNoteMemoryEntry(localState.noteMemory[noteId]) || {};
    const today = getTodayIso();
    const now = getNowIso();
    const extraHlTs = (patch && Object.prototype.hasOwnProperty.call(patch, 'highlights') && Array.isArray(patch.highlights))
      ? { highlightsUpdatedAt: patch.highlightsUpdatedAt || now }
      : {};
    const next = normalizeNoteMemoryEntry({
      ...prev,
      ...(patch || {}),
      ...extraHlTs,
      lastReviewed: (patch && patch.lastReviewed) || today,
      updatedAt: now
    });
    localState.noteMemory[noteId] = next;
    if (syncMastery === true) {
      const mSet = new Set(merged.masteredSet);
      mSet.add(noteId);
      localState.masteredIds = Array.from(mSet);
    } else if (syncMastery === false) {
      const mSet = new Set(merged.masteredSet);
      mSet.delete(noteId);
      localState.masteredIds = Array.from(mSet);
    }
    markDirty();
    return next;
  }

  // Minimal bounded attempt recorder: keeps ONLY bestScore + latest 1 attempt + reviewCount
  function recordNoteAttempt(noteId, attemptObj, opts) {
    if (!noteId) return null;
    const merged = getMergedData();
    const prev = (merged.noteMemory && merged.noteMemory[noteId]) || {};
    const options = opts || {};
    const today = getTodayIso();
    const now = getNowIso();
    const reviewCount = (Number(prev.reviewCount) || 0) + 1;

    const rawScore = options.score !== undefined
      ? Number(options.score)
      : (attemptObj && attemptObj.score !== undefined
        ? Number(attemptObj.score)
        : (attemptObj && attemptObj.accuracy !== undefined ? Number(attemptObj.accuracy) : null));

    let bestScore = typeof prev.bestScore === 'number' ? prev.bestScore : undefined;
    if (rawScore !== null && !isNaN(rawScore)) {
      bestScore = bestScore === undefined ? rawScore : Math.max(bestScore, rawScore);
    }

    const patch = {
      reviewCount,
      lastReviewed: today,
      lastAttempt: { ts: now, date: today, ...(attemptObj || {}) }
    };
    if (bestScore !== undefined) patch.bestScore = bestScore;
    if (options.level !== undefined) patch.level = options.level;
    if (options.nextDue !== undefined) patch.nextDue = options.nextDue;
    return updateNoteMemory(noteId, patch, options.syncMastery);
  }

  function saveExaminerFeedback(topicKey, feedbackObj) {
    if (!topicKey || !feedbackObj) return null;
    return updateNoteMemory(topicKey, {
      examinerFeedback: {
        ...feedbackObj,
        updatedAt: getNowIso()
      }
    });
  }

  // Supports both getExaminerFeedback(topicKey, noteObj?) and legacy getExaminerFeedback(data, topicKey, noteObj?)
  function getExaminerFeedback(arg1, arg2, arg3) {
    let data = null;
    let topicKey = '';
    let noteObj = null;

    if (typeof arg1 === 'string') {
      topicKey = arg1.trim();
      if (arg2 && typeof arg2 === 'object') {
        if (Array.isArray(arg2.notes) || arg2.noteMemory) data = arg2;
        else noteObj = arg2;
      }
      if (arg3 && typeof arg3 === 'object') {
        if (Array.isArray(arg3.notes) || arg3.noteMemory) data = arg3;
        else if (!noteObj) noteObj = arg3;
      }
    } else if (arg1 && typeof arg1 === 'object') {
      if (typeof arg2 === 'string') {
        data = arg1;
        topicKey = arg2.trim();
        if (arg3 && typeof arg3 === 'object') noteObj = arg3;
      } else if (arg1.id) {
        noteObj = arg1;
        topicKey = String(arg1.id).trim();
      }
    }

    if (!topicKey && noteObj && noteObj.id) topicKey = String(noteObj.id).trim();
    if (!topicKey && !noteObj) return null;

    const d = data || getMergedData();
    const nm = (d && d.noteMemory) || {};
    if (topicKey && nm[topicKey] && nm[topicKey].examinerFeedback) {
      return nm[topicKey].examinerFeedback;
    }
    const n = noteObj || ((d && Array.isArray(d.notes) && topicKey) ? d.notes.find(x => x && x.id === topicKey) : null);
    if (n && typeof n === 'object') {
      if (n.examinerFeedback && typeof n.examinerFeedback === 'object') return n.examinerFeedback;
      if (n.speakingCard && n.speakingCard.examinerFeedback && typeof n.speakingCard.examinerFeedback === 'object') {
        return n.speakingCard.examinerFeedback;
      }
    }
    return null;
  }

  // Merge nested fb.scores and top-level flat schema/CLI criterion keys into one clean numeric map
  function normalizeExaminerScores(fb) {
    const out = {};
    if (!fb || typeof fb !== 'object') return out;
    const keys = ['overall', 'fc', 'lr', 'gra', 'pr', 'tr', 'cc', 'ta'];
    const nested = (fb.scores && typeof fb.scores === 'object') ? fb.scores : {};
    keys.forEach(k => {
      const up = k.toUpperCase();
      let raw = nested[k];
      if (raw === undefined || raw === null || raw === '') raw = nested[up];
      if (raw === undefined || raw === null || raw === '') raw = fb[k];
      if (raw === undefined || raw === null || raw === '') raw = fb[up];
      if (raw !== undefined && raw !== null && raw !== '') {
        const num = Number(raw);
        if (!isNaN(num) && isFinite(num)) out[k] = num;
      }
    });
    return out;
  }

  function updateKbMemory(kbId, patch) {
    if (!kbId) return;
    const merged = getMergedData();
    if (!localState.kbMemory) localState.kbMemory = { ...merged.kbMemory };
    const prev = localState.kbMemory[kbId] || {};
    localState.kbMemory[kbId] = {
      ...prev,
      ...patch,
      reviewedCount: (Number(prev.reviewedCount) || 0) + (patch && patch._incReview ? 1 : 0),
      lastReviewed: getTodayIso(),
      updatedAt: getNowIso()
    };
    delete localState.kbMemory[kbId]._incReview;
    markDirty();
  }

  // =========================================================================
  // 4-Skill Personal Notes & Quick Tips Engine (KB-[WSLR]-TIPS + CRUD + MD Export)
  // =========================================================================
  function getKbTipsIdSafe(mod) {
    if (typeof kbTipsId === 'function') return kbTipsId(mod);
    return 'KB-' + (MODULE_PREFIX[mod] || 'W') + '-TIPS';
  }

  function nextKbId(mod, data) {
    const d = data || getMergedData();
    const prefix = MODULE_PREFIX[mod] || 'W';
    const used = new Set();
    (baseData.knowledge || []).forEach(k => { if (k && k.id) used.add(k.id); });
    (d.knowledge || []).forEach(k => { if (k && k.id) used.add(k.id); });
    (localState.addedKnowledge || []).forEach(k => { if (k && k.id) used.add(k.id); });
    Object.keys(localState.editedKnowledge || {}).forEach(id => used.add(id));
    ((baseData.meta && baseData.meta.deletedKnowledgeIds) || []).forEach(id => used.add(id));
    (localState.deletedKnowledgeIds || []).forEach(id => used.add(id));

    let maxNum = 0;
    const re = new RegExp(`^KB-${prefix}-(\\d+)$`, 'i');
    used.forEach(id => {
      const m = String(id || '').match(re);
      if (m) maxNum = Math.max(maxNum, Number(m[1]) || 0);
    });
    let num = maxNum + 1;
    let cand = `KB-${prefix}-${String(num).padStart(2, '0')}`;
    while (used.has(cand)) {
      num++;
      cand = `KB-${prefix}-${String(num).padStart(2, '0')}`;
    }
    return cand;
  }

  function getTipsCard(data, mod) {
    const d = data || getMergedData();
    if (!mod) return null;
    const targetId = getKbTipsIdSafe(mod);
    const list = Array.isArray(d.knowledge) ? d.knowledge : [];
    return list.find(k => k && (k.id === targetId || (k.module === mod && k.type === 'tips'))) || null;
  }

  function saveKbCard(cardObj) {
    if (!cardObj || typeof cardObj !== 'object' || !cardObj.id || !cardObj.module) return null;
    const cleanCard = {
      ...cardObj,
      updatedAt: getNowIso()
    };
    const isBuiltIn = (baseData.knowledge || []).some(k => k && k.id === cleanCard.id);
    if (!localState.editedKnowledge || typeof localState.editedKnowledge !== 'object') localState.editedKnowledge = {};
    if (!Array.isArray(localState.addedKnowledge)) localState.addedKnowledge = [];
    if (!Array.isArray(localState.deletedKnowledgeIds)) localState.deletedKnowledgeIds = [];

    if (isBuiltIn) {
      localState.editedKnowledge[cleanCard.id] = cleanCard;
      localState.addedKnowledge = localState.addedKnowledge.filter(k => k && k.id !== cleanCard.id);
    } else {
      const idx = localState.addedKnowledge.findIndex(k => k && k.id === cleanCard.id);
      if (idx >= 0) localState.addedKnowledge[idx] = cleanCard;
      else localState.addedKnowledge.push(cleanCard);
      delete localState.editedKnowledge[cleanCard.id];
    }
    localState.deletedKnowledgeIds = localState.deletedKnowledgeIds.filter(id => id !== cleanCard.id);
    baseData.meta.lastUpdated = getTodayIso();
    markDirty();
    return cleanCard;
  }

  function deleteKbCard(kbId) {
    if (!kbId) return false;
    localState.addedKnowledge = (localState.addedKnowledge || []).filter(k => k && k.id !== kbId);
    if (localState.editedKnowledge && typeof localState.editedKnowledge === 'object') {
      delete localState.editedKnowledge[kbId];
    }
    if (!Array.isArray(localState.deletedKnowledgeIds)) localState.deletedKnowledgeIds = [];
    if (!localState.deletedKnowledgeIds.includes(kbId)) {
      localState.deletedKnowledgeIds.push(kbId);
    }
    baseData.meta.lastUpdated = getTodayIso();
    markDirty();
    return true;
  }

  function sortTipItems(items) {
    const arr = Array.isArray(items) ? [...items] : [];
    return arr.sort((a, b) => {
      const pa = a && a.pinned ? 1 : 0;
      const pb = b && b.pinned ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const ta = String((a && a.updatedAt) || '');
      const tb = String((b && b.updatedAt) || '');
      if (ta !== tb) return tb.localeCompare(ta);
      return 0;
    });
  }

  function upsertQuickTip(mod, tipObj) {
    if (!mod || !MODULE_ORDER.includes(mod) || !tipObj) return null;
    const rawText = String(tipObj.text || '').trim();
    if (!rawText) return null;

    const merged = getMergedData();
    const existingCard = getTipsCard(merged, mod);
    const tipsId = getKbTipsIdSafe(mod);
    const baseCard = existingCard ? { ...existingCard } : {
      id: tipsId,
      module: mod,
      title: '💡 随手技巧流',
      subtitle: '3 秒记录的考场避坑点、高频同义替换与做题心得',
      type: 'tips',
      items: []
    };
    const items = Array.isArray(baseCard.items)
      ? baseCard.items.filter(it => it && typeof it === 'object' && it.id && it.text).map(it => ({ ...it }))
      : [];

    const now = getNowIso();
    let tipId = (typeof tipObj.id === 'string' && tipObj.id.trim()) ? tipObj.id.trim() : '';
    if (!tipId) {
      do {
        tipId = `tip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      } while (items.some(it => it.id === tipId));
    }
    const cleanTip = {
      id: tipId,
      text: rawText,
      tone: tipObj.tone === 'muted' ? 'muted' : 'good',
      pinned: Boolean(tipObj.pinned),
      updatedAt: tipObj.updatedAt || now
    };
    const tagStr = String(tipObj.tag || '').trim();
    if (tagStr) cleanTip.tag = tagStr;
    const srcStr = String(tipObj.source || '').trim();
    if (srcStr) cleanTip.source = srcStr;

    const idx = items.findIndex(it => it.id === tipId);
    if (idx >= 0) items[idx] = cleanTip;
    else items.unshift(cleanTip);

    if (Array.isArray(localState.deletedTipIds)) {
      localState.deletedTipIds = localState.deletedTipIds.filter(id => id !== tipId);
    }

    baseCard.id = tipsId;
    baseCard.module = mod;
    baseCard.type = 'tips';
    baseCard.title = baseCard.title || '💡 随手技巧流';
    baseCard.items = sortTipItems(items);
    saveKbCard(baseCard);
    return cleanTip;
  }

  function deleteQuickTip(mod, tipId) {
    if (!mod || !tipId) return false;
    const card = getTipsCard(getMergedData(), mod);
    if (!card || !Array.isArray(card.items)) return false;
    const nextItems = card.items.filter(it => it && it.id !== tipId);
    if (nextItems.length === card.items.length) return false;
    if (!Array.isArray(localState.deletedTipIds)) localState.deletedTipIds = [];
    if (!localState.deletedTipIds.includes(tipId)) localState.deletedTipIds.push(tipId);
    saveKbCard({ ...card, items: nextItems });
    return true;
  }

  function mergeQuickTips(mod, tipIds) {
    if (!mod || !Array.isArray(tipIds) || tipIds.length < 2) return null;
    const card = getTipsCard(getMergedData(), mod);
    if (!card || !Array.isArray(card.items)) return null;
    const byId = new Map(card.items.filter(it => it && it.id).map(it => [it.id, it]));
    const picked = [];
    const pickedSet = new Set();
    tipIds.forEach(id => {
      if (byId.has(id) && !pickedSet.has(id)) {
        picked.push(byId.get(id));
        pickedSet.add(id);
      }
    });
    if (picked.length < 2) return null;

    const mergedText = picked.map(it => String(it.text || '').trim()).filter(Boolean).join('\n');
    const firstTag = (picked.find(it => it.tag) || {}).tag || '';
    const firstSource = (picked.find(it => it.source) || {}).source || '';
    const anyPinned = picked.some(it => Boolean(it.pinned));
    const allMuted = picked.every(it => it.tone === 'muted');
    const mergedTip = {
      id: picked[0].id,
      text: mergedText,
      tone: allMuted ? 'muted' : 'good',
      pinned: anyPinned,
      updatedAt: getNowIso()
    };
    if (firstTag) mergedTip.tag = firstTag;
    if (firstSource) mergedTip.source = firstSource;

    let inserted = false;
    const nextItems = [];
    card.items.forEach(it => {
      if (!it || !it.id) return;
      if (pickedSet.has(it.id)) {
        if (!inserted) {
          nextItems.push(mergedTip);
          inserted = true;
        }
      } else {
        nextItems.push(it);
      }
    });
    if (!inserted) nextItems.unshift(mergedTip);
    if (!Array.isArray(localState.deletedTipIds)) localState.deletedTipIds = [];
    picked.slice(1).forEach(p => {
      if (p.id && !localState.deletedTipIds.includes(p.id)) localState.deletedTipIds.push(p.id);
    });
    saveKbCard({ ...card, items: sortTipItems(nextItems) });
    return { tip: mergedTip, count: picked.length };
  }

  function toggleTipPin(mod, tipId) {
    if (!mod || !tipId) return null;
    const card = getTipsCard(getMergedData(), mod);
    if (!card || !Array.isArray(card.items)) return null;
    let updatedTip = null;
    const nextItems = card.items.map(it => {
      if (it && it.id === tipId) {
        updatedTip = { ...it, pinned: !Boolean(it.pinned), updatedAt: getNowIso() };
        return updatedTip;
      }
      return it;
    });
    if (!updatedTip) return null;
    saveKbCard({ ...card, items: sortTipItems(nextItems) });
    return updatedTip;
  }

  function toggleKbCardPin(kbId) {
    if (!kbId) return null;
    const merged = getMergedData();
    const card = (merged.knowledge || []).find(k => k && k.id === kbId);
    if (!card) return null;
    const updated = { ...card, pinned: !Boolean(card.pinned) };
    return saveKbCard(updated);
  }

  function promoteTipToNoteCard(mod, tipId) {
    const card = getTipsCard(getMergedData(), mod);
    if (!card || !Array.isArray(card.items)) return null;
    const tip = card.items.find(it => it && it.id === tipId);
    if (!tip) return null;
    if (typeof openQuickNoteModal === 'function') {
      openQuickNoteModal({
        mode: 'card',
        mod,
        source: tip.source || '',
        promoteTip: { ...tip, mod, tipId }
      });
      return true;
    }
    const plainTitle = (typeof stripRich === 'function' ? stripRich(tip.text) : tip.text).slice(0, 32) || '专题笔记';
    const newCard = {
      id: nextKbId(mod),
      module: mod,
      type: 'note',
      title: plainTitle,
      body: tip.text,
      tags: tip.tag ? [tip.tag] : [],
      pinned: Boolean(tip.pinned)
    };
    if (tip.source) newCard.source = tip.source;
    return saveKbCard(newCard);
  }

  function getPinnedDigest(data, modOpt) {
    const d = data || getMergedData();
    const list = Array.isArray(d.knowledge) ? d.knowledge : [];
    const tips = [];
    const cards = [];

    list.forEach(kb => {
      if (!kb || !kb.module) return;
      if (modOpt && kb.module !== modOpt) return;
      if (kb.type === 'tips') {
        (Array.isArray(kb.items) ? kb.items : []).forEach(it => {
          if (it && typeof it === 'object' && it.pinned && it.text) {
            tips.push({ ...it, module: kb.module, cardId: kb.id });
          }
        });
      } else if (kb.pinned) {
        cards.push(kb);
      }
    });

    tips.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return { tips, cards };
  }

  function exportModuleNotesMarkdown(data, mod) {
    const d = data || getMergedData();
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const modMeta = (d.modules && d.modules[targetMod]) || { name: targetMod };
    const today = getTodayIso();
    const tipsCard = getTipsCard(d, targetMod);
    const tips = (tipsCard && Array.isArray(tipsCard.items)) ? sortTipItems(tipsCard.items) : [];
    const cards = (d.knowledge || [])
      .filter(k => k && k.module === targetMod && k.type !== 'tips')
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

    const lines = [
      `# IELTS Folio · ${modMeta.name} 个人笔记与考前锦囊`,
      '',
      `> 导出日期：${today} · 随手便签 ${tips.length} 条 · 专题知识卡 ${cards.length} 张`,
      '',
      `## 💡 随手技巧流 (${getKbTipsIdSafe(targetMod)})`,
      ''
    ];

    if (tips.length) {
      tips.forEach(t => {
        const prefix = `${t.pinned ? '📌 ' : ''}${t.tone === 'muted' ? '⚠️ ' : ''}`;
        const metaBits = [];
        if (t.tag) metaBits.push(`#${t.tag}`);
        if (t.source) metaBits.push(`来源: ${t.source}`);
        const suffix = metaBits.length ? `  _(${metaBits.join(' · ')})_` : '';
        const indentedTip = String(t.text || '')
          .replace(/\r\n?/g, '\n')
          .split('\n')
          .map((ln, idx) => (idx === 0 ? ln : '  ' + ln))
          .join('\n');
        lines.push(`- ${prefix}${indentedTip}${suffix}`);
      });
    } else {
      lines.push('_（暂无随手便签）_');
    }

    lines.push('', '## 📚 专题笔记与知识卡', '');

    if (cards.length) {
      cards.forEach(kb => {
        lines.push(`### ${kb.pinned ? '📌 ' : ''}${kb.title} (\`${kb.id}\`)`);
        if (kb.subtitle) lines.push(`_${kb.subtitle}_`);
        const metaParts = [];
        if (Array.isArray(kb.tags) && kb.tags.length) metaParts.push(kb.tags.map(t => `#${t}`).join(' '));
        if (kb.source) metaParts.push(`来源：${kb.source}`);
        if (kb.updatedAt) metaParts.push(`更新：${String(kb.updatedAt).slice(0, 10)}`);
        if (metaParts.length) lines.push(`> ${metaParts.join(' · ')}`);
        lines.push('');

        if (kb.type === 'note') {
          if (kb.body) lines.push(String(kb.body).trim(), '');
          if (Array.isArray(kb.items) && kb.items.length) {
            kb.items.forEach(it => {
              const txt = (it && typeof it === 'object') ? it.text : String(it || '');
              const muted = it && typeof it === 'object' && it.tone === 'muted';
              if (txt) lines.push(`- ${muted ? '⚠️ ' : ''}${txt}`);
            });
            lines.push('');
          }
        } else if (kb.type === 'rules') {
          (kb.items || []).forEach(it => {
            const txt = (it && typeof it === 'object') ? it.text : String(it || '');
            const muted = it && typeof it === 'object' && it.tone === 'muted';
            if (txt) lines.push(`- ${muted ? '⚠️ ' : ''}${txt}`);
          });
          lines.push('');
        } else if (kb.type === 'table') {
          const hdrs = Array.isArray(kb.headers) ? kb.headers : [];
          const rows = Array.isArray(kb.rows) ? kb.rows : [];
          if (hdrs.length) {
            lines.push('| ' + hdrs.map(h => String(h).replace(/\|/g, '\\|')).join(' | ') + ' |');
            lines.push('| ' + hdrs.map(() => '---').join(' | ') + ' |');
            rows.forEach(r => {
              if (Array.isArray(r)) {
                lines.push('| ' + r.map(c => String(c || '').replace(/\|/g, '\\|')).join(' | ') + ' |');
              }
            });
            lines.push('');
          }
        }
      });
    } else {
      lines.push('_（暂无专题笔记或知识卡片）_', '');
    }

    const mdContent = lines.join('\n');
    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ielts-folio-${targetMod}-notes-${today}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === 'function') showToast(`已导出 ${modMeta.name} 笔记与锦囊（.md）`);
    return mdContent;
  }

  // =========================================================================
  // IndexedDB Speaking Audio Helper (Namespaced by bakedNotebookId + 20-Topic LRU Cap)
  // =========================================================================
  const SPEAKING_AUDIO_LRU_CAP = 20;
  const speakingAudioDb = (function createSpeakingAudioDb() {
    const DB_NAME = `ielts_folio_audio_v1_${profileKey}`;
    const STORE = 'recordings';
    const KEY_PREFIX = bakedNotebookId ? `${bakedNotebookId}::` : '';
    const nsKey = topicKey => `${KEY_PREFIX}${String(topicKey)}`;
    const keyBelongsToCurrentNs = rawKey => {
      const k = String(rawKey || '');
      return KEY_PREFIX ? k.startsWith(KEY_PREFIX) : !k.includes('::');
    };
    let dbPromise = null;

    function openDb() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise(resolve => {
        try {
          if (typeof indexedDB === 'undefined') { resolve(null); return; }
          const req = indexedDB.open(DB_NAME, 1);
          req.onupgradeneeded = () => {
            try {
              const db = req.result;
              if (!db.objectStoreNames.contains(STORE)) {
                db.createObjectStore(STORE, { keyPath: 'topicId' });
              }
            } catch (e) {}
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
      return dbPromise;
    }

    function enforceLruCap(db) {
      return new Promise(resolve => {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          const st = tx.objectStore(STORE);
          const entries = [];
          const cursorReq = st.openCursor();
          cursorReq.onsuccess = ev => {
            const cursor = ev.target.result;
            if (cursor) {
              if (keyBelongsToCurrentNs(cursor.key)) {
                const v = cursor.value || {};
                const ts = Number(v.lruTs) || Date.parse(v.updatedAt || '') || 0;
                entries.push({ key: cursor.key, ts });
              }
              cursor.continue();
            } else {
              if (entries.length > SPEAKING_AUDIO_LRU_CAP) {
                entries.sort((a, b) => a.ts - b.ts);
                const toDrop = entries.slice(0, entries.length - SPEAKING_AUDIO_LRU_CAP);
                toDrop.forEach(item => {
                  try { st.delete(item.key); } catch (e) {}
                });
              }
            }
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (e) {
          resolve(false);
        }
      });
    }

    async function saveLatest(topicKey, blob, durationSec) {
      if (!topicKey || !blob) return false;
      try {
        const db = await openDb();
        if (!db) return false;
        const storageKey = nsKey(topicKey);
        const ok = await new Promise(resolve => {
          try {
            const tx = db.transaction(STORE, 'readwrite');
            const st = tx.objectStore(STORE);
            st.put({
              topicId: storageKey,
              topicKey: String(topicKey),
              notebookId: bakedNotebookId || '',
              blob,
              mimeType: blob.type || 'audio/webm',
              duration: Number(durationSec) || 0,
              updatedAt: getNowIso(),
              lruTs: Date.now()
            });
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (e) {
            resolve(false);
          }
        });
        if (ok) await enforceLruCap(db);
        return ok;
      } catch (e) {
        return false;
      }
    }

    function getOneByKey(db, key) {
      return new Promise(resolve => {
        try {
          const tx = db.transaction(STORE, 'readonly');
          const req = tx.objectStore(STORE).get(String(key));
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    }

    async function loadLatest(topicKey) {
      if (!topicKey) return null;
      try {
        const db = await openDb();
        if (!db) return null;
        const hit = await getOneByKey(db, nsKey(topicKey));
        if (hit) return hit;
        // Read-fallback to legacy unprefixed key so existing recordings still play
        if (KEY_PREFIX) {
          return await getOneByKey(db, String(topicKey));
        }
        return null;
      } catch (e) {
        return null;
      }
    }

    async function deleteLatest(topicKey) {
      if (!topicKey) return false;
      try {
        const db = await openDb();
        if (!db) return false;
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STORE, 'readwrite');
            const st = tx.objectStore(STORE);
            st.delete(nsKey(topicKey));
            if (KEY_PREFIX) st.delete(String(topicKey));
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (e) {
            resolve(false);
          }
        });
      } catch (e) {
        return false;
      }
    }

    async function countEntries() {
      try {
        const db = await openDb();
        if (!db) return 0;
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STORE, 'readonly');
            const st = tx.objectStore(STORE);
            const seenTopics = new Set();
            const cursorReq = st.openCursor();
            cursorReq.onsuccess = ev => {
              const cursor = ev.target.result;
              if (cursor) {
                const k = String(cursor.key || '');
                if (KEY_PREFIX) {
                  if (k.startsWith(KEY_PREFIX)) seenTopics.add(k.slice(KEY_PREFIX.length));
                  else if (!k.includes('::')) seenTopics.add(k);
                } else if (!k.includes('::')) {
                  seenTopics.add(k);
                }
                cursor.continue();
              }
            };
            tx.oncomplete = () => resolve(seenTopics.size);
            tx.onerror = () => resolve(0);
          } catch (e) {
            resolve(0);
          }
        });
      } catch (e) {
        return 0;
      }
    }

    return { saveLatest, loadLatest, deleteLatest, countEntries };
  })();

  function saveTopicAudio(topicKey, blob, durationSec) {
    return speakingAudioDb.saveLatest(topicKey, blob, durationSec);
  }
  function loadTopicAudio(topicKey) {
    return speakingAudioDb.loadLatest(topicKey);
  }
  function deleteTopicAudio(topicKey) {
    return speakingAudioDb.deleteLatest(topicKey);
  }

  // =========================================================================
  // Local Data & History Sync Health Report (Browser Local vs Baked HTML)
  // =========================================================================
  function getDataSyncHealthReport(data) {
    const d = data || getMergedData();
    const srsMap = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};
    const srsKeys = Object.keys(srsMap).filter(k => srsMap[k] && srsMap[k].w);
    let masteredCount = 0;
    let weakCount = 0;
    srsKeys.forEach(k => {
      const lv = Number(srsMap[k].level) || 1;
      if (lv >= 3) masteredCount++;
      if (lv === 1) weakCount++;
    });

    const dailyLog = (d && d.dailyLog && typeof d.dailyLog === 'object') ? d.dailyLog : {};
    let dailyLogDays = 0;
    let totalDailyDone = 0;
    Object.keys(dailyLog).forEach(iso => {
      const rec = dailyLog[iso];
      if (!rec || typeof rec !== 'object') return;
      const done = Math.max(0, Math.round(Number(rec.done) || 0));
      if (done > 0) {
        dailyLogDays++;
        totalDailyDone += done;
      }
    });

    const notesCount = Array.isArray(d && d.notes) ? d.notes.length : 0;
    const kbCount = Array.isArray(d && d.knowledge) ? d.knowledge.length : 0;
    const customWordsCount = (Array.isArray(d && d.packs) ? d.packs : []).reduce((acc, pk) => {
      if (pk && String(pk.id || '').endsWith('-CUSTOM') && Array.isArray(pk.items)) {
        return acc + pk.items.length;
      }
      return acc;
    }, 0);

    const bakedMeta = (baseData && baseData.meta && typeof baseData.meta === 'object') ? baseData.meta : {};
    const bakedSrsRaw = (bakedMeta.srs && typeof bakedMeta.srs === 'object') ? bakedMeta.srs : {};
    const bakedTs = String(bakedMeta.stateUpdatedAt || bakedMeta.lastUpdated || '');
    const bakedExpanded = getExpandedBakedSrs(bakedSrsRaw, bakedTs);
    const bakedSrsCount = Object.keys(bakedExpanded).length;

    let pendingSyncCount = 0;
    srsKeys.forEach(k => {
      const cur = srsMap[k];
      const bk = bakedExpanded[k];
      if (!bk) {
        pendingSyncCount++;
      } else if (
        (Number(cur.level) || 1) !== (Number(bk.level) || 1) ||
        String(cur.due || '') !== String(bk.due || '') ||
        (Number(cur.streak) || 0) !== (Number(bk.streak) || 0) ||
        (Number(cur.wrong) || 0) !== (Number(bk.wrong) || 0)
      ) {
        pendingSyncCount++;
      }
    });

    const lastSavedAt = String(
      (localState && localState.stateUpdatedAt) ||
      (d && d.meta && (d.meta.stateUpdatedAt || d.meta.lastUpdated)) ||
      bakedTs ||
      ''
    );

    return {
      storageKey: STORAGE_KEY,
      notebookId: bakedNotebookId || (d && d.meta && d.meta.notebookId) || '',
      srsCount: srsKeys.length,
      masteredCount,
      weakCount,
      dailyLogDays,
      totalDailyDone,
      notesCount,
      kbCount,
      customWordsCount,
      bakedSrsCount,
      pendingSyncCount,
      dirty: Boolean(localState && localState.dirty),
      storageQuotaExceeded: Boolean(storageQuotaExceeded),
      lastSavedAt
    };
  }
  if (typeof window !== 'undefined') window.getDataSyncHealthReport = getDataSyncHealthReport;

  // =========================================================================
  // Standalone Offline HTML Export (v3-tuple Packs + Compact SRS) & JSON Backup
  // =========================================================================
  function exportStandaloneHtml(payload, filename, toastMsg) {
    const clone = document.documentElement.cloneNode(true);
    ['sidebar-nav', 'sidebar-countdown', 'stats-box', 'content-area', 'exam-stage-root', 'module-title', 'module-desc', 'paste-preview-box', 'cmdp-results', 'audio-voices-diag-list', 'f-diagnosis-list'].forEach(cid => {
      const el = clone.querySelector('#' + cid);
      if (el) el.innerHTML = '';
    });
    const cmdpInputClone = clone.querySelector('#cmdp-input');
    if (cmdpInputClone) { cmdpInputClone.value = ''; cmdpInputClone.setAttribute('value', ''); }
    const psPreviewClone = clone.querySelector('#ps-preview');
    if (psPreviewClone) { psPreviewClone.value = ''; psPreviewClone.textContent = ''; }
    const syncHealthClone = clone.querySelector('#settings-sync-health-card');
    if (syncHealthClone && syncHealthClone.parentNode) {
      syncHealthClone.parentNode.removeChild(syncHealthClone);
    }
    const cdHallBtnClone = clone.querySelector('#btn-open-cdielts-hall');
    if (cdHallBtnClone && cdHallBtnClone.parentNode) {
      cdHallBtnClone.parentNode.removeChild(cdHallBtnClone);
    }
    const examRoot = clone.querySelector('#exam-stage-root');
    if (examRoot) examRoot.style.display = 'none';
    const contentArea = clone.querySelector('#content-area');
    if (contentArea) contentArea.style.display = 'block';

    ['add-modal', 'paste-modal', 'quick-word-modal', 'quick-note-modal', 'settings-modal', 'study-plan-modal', 'speaking-feedback-modal', 'prompt-studio-modal', 'audio-diag-modal', 'cmdp-modal'].forEach(mid => {
      const m = clone.querySelector('#' + mid);
      if (m) m.classList.remove('open');
    });
    const accPop = clone.querySelector('#accent-popover-menu');
    if (accPop) accPop.classList.remove('open');
    const shell = clone.querySelector('#app-shell');
    if (shell) {
      shell.classList.remove('is-exam-mode');
      shell.setAttribute('data-sidebar', 'expanded');
    }
    const cloneBody = clone.querySelector('body');
    if (cloneBody) cloneBody.classList.remove('sidebar-is-hidden', 'is-trainer-focus');
    const sb = clone.querySelector('#app-sidebar');
    if (sb) sb.classList.remove('mobile-open');

    ['hl-popover', 'quota-banner', 'persistent-audio-dock', 'persistent-audio-player-wrap', 'local-audio-badge'].forEach(hid => {
      const el = clone.querySelector('#' + hid);
      if (el) el.style.display = 'none';
    });
    const padAudioClone = clone.querySelector('#persistent-listen-audio');
    if (padAudioClone) {
      padAudioClone.removeAttribute('src');
      padAudioClone.innerHTML = '';
    }
    const padNameClone = clone.querySelector('#persistent-audio-name');
    if (padNameClone) {
      padNameClone.textContent = '未挂载音频（可使用下方离线英/美/澳朗读，或导入剑雅真题 MP3）';
    }

    const blankBtn = clone.querySelector('#btn-export-blank');
    if (blankBtn) {
      if (payload.meta && payload.meta.profile === 'demo') {
        blankBtn.classList.add('btn-accent-soft', 'btn-sm');
        blankBtn.textContent = '📄 下载空白个人离线本';
      } else {
        blankBtn.classList.remove('btn-accent-soft');
        blankBtn.classList.add('btn-sm');
        blankBtn.textContent = '📄 新建空白个人离线本';
      }
    }
    const bannerEl = clone.querySelector('#demo-banner');
    if (bannerEl) bannerEl.style.display = (payload.meta && payload.meta.profile === 'demo') ? 'flex' : 'none';
    const badgeEl = clone.querySelector('#profile-badge');
    if (badgeEl) badgeEl.textContent = (payload.meta && payload.meta.profile === 'demo') ? 'Demo 演示' : '离线版';
    const dirtyEl = clone.querySelector('#dirty-badge');
    if (dirtyEl) dirtyEl.style.display = 'none';
    const miniDirty = clone.querySelector('#mini-dirty-dot');
    if (miniDirty) miniDirty.style.display = 'none';
    const expBtn = clone.querySelector('#btn-export-html');
    if (expBtn) expBtn.classList.remove('has-dirty');

    const toastEl = clone.querySelector('#toast');
    if (toastEl) { toastEl.classList.remove('show'); toastEl.textContent = ''; }
    const compEl = clone.querySelector('#compact-toggle');
    if (compEl) compEl.classList.remove('active');
    const compTxt = clone.querySelector('#compact-toggle-text');
    if (compTxt) compTxt.textContent = '紧凑目录：关';
    const revEl = clone.querySelector('#reviews-toggle');
    if (revEl) revEl.classList.remove('active');
    const revTxt = clone.querySelector('#reviews-toggle-text');
    if (revTxt) revTxt.textContent = '展开全部纠错：关';
    const qEl = clone.querySelector('#quiz-toggle');
    if (qEl) qEl.classList.remove('active');
    const qTxt = clone.querySelector('#quiz-toggle-text');
    if (qTxt) qTxt.textContent = '👁 藏答案速刷：关';
    const searchEl = clone.querySelector('#search-input');
    if (searchEl) searchEl.setAttribute('value', '');

    clone.querySelectorAll('#sub-tab-pills .sub-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.view === 'notes');
    });

    // Re-encode packs into compact v3-tuple and SRS into compact tuples
    const compactPayload = {
      ...payload,
      meta: {
        ...(payload.meta || {}),
        version: '3.0',
        srs: compactSrsMap(payload.meta && payload.meta.srs)
      },
      packs: compressPacksForExport(payload.packs || [])
    };
    delete compactPayload.meta.examHistory;
    delete compactPayload.meta.speakingFeedback;

    const totalPackItems = (payload.packs || []).reduce((acc, p) => acc + (p && p.items ? p.items.length : 0), 0);
    const jsonStr = totalPackItems > 200
      ? JSON.stringify(compactPayload)
      : JSON.stringify(compactPayload, null, 2);

    const dataScript = clone.querySelector('#ielts-data-store');
    if (dataScript) {
      dataScript.textContent = '\n' + jsonStr.replace(/<\/(script)/gi, '<\\/$1') + '\n';
    }

    const blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === 'function' && toastMsg) showToast(toastMsg);
  }

  function exportCurrentHtml() {
    const merged = getMergedData();
    const today = getTodayIso();
    const exportTs = getNowIso();
    const cleanPayload = {
      meta: {
        version: '3.0',
        profile: merged.meta.profile || 'personal',
        notebookId: merged.meta.notebookId || generateNotebookId(),
        lastUpdated: today,
        stateUpdatedAt: exportTs,
        defaultTheme: document.documentElement.getAttribute('data-style') || 'botanical',
        masteredIds: merged.meta.masteredIds,
        srs: merged.srs,
        todayStats: merged.todayStats,
        dailyLog: merged.dailyLog,
        noteMemory: merged.noteMemory,
        kbMemory: merged.kbMemory,
        studyPlan: merged.studyPlan,
        mockHistory: merged.mockHistory || [],
        uiMemory: merged.uiMemory,
        deletedNoteIds: merged.meta.deletedNoteIds || [],
        deletedTipIds: merged.meta.deletedTipIds || [],
        deletedCustomWords: merged.meta.deletedCustomWords || [],
        clearedCustomPackIds: merged.meta.clearedCustomPackIds || [],
        deletedKnowledgeIds: merged.meta.deletedKnowledgeIds || []
      },
      modules: merged.modules,
      notes: merged.notes,
      knowledge: merged.knowledge,
      packs: merged.packs
    };
    exportStandaloneHtml(cleanPayload, `ielts-folio-${today}.html`, '已导出最新精简版单文件离线 HTML（含压缩词库、SRS 与学习记忆）');
    localState.stateUpdatedAt = exportTs;
    localState.dirty = false;
    invalidateMergedCache();
    saveLocalState();
    updateDirtyBadge();
  }

  function downloadBlankFolio() {
    const today = getTodayIso();
    const freshId = generateNotebookId();
    const blankPayload = {
      meta: {
        version: '3.0',
        profile: 'personal',
        notebookId: freshId,
        lastUpdated: today,
        stateUpdatedAt: getNowIso(),
        defaultTheme: document.documentElement.getAttribute('data-style') || 'botanical',
        masteredIds: [],
        srs: {},
        todayStats: null,
        dailyLog: {},
        noteMemory: {},
        kbMemory: {},
        studyPlan: null,
        mockHistory: [],
        uiMemory: {},
        deletedNoteIds: [],
        deletedTipIds: [],
        deletedCustomWords: [],
        clearedCustomPackIds: [],
        deletedKnowledgeIds: []
      },
      modules: baseData.modules,
      notes: [],
      knowledge: [],
      packs: []
    };
    exportStandaloneHtml(blankPayload, 'ielts-folio-personal.html', '已下载全新空白个人离线本（独立 notebookId），双击即可开始记录');
  }

  function exportBackupJson() {
    const merged = getMergedData();
    const cleanMeta = {
      ...merged.meta,
      version: '3.0',
      stateUpdatedAt: getNowIso(),
      srs: compactSrsMap(merged.srs),
      deletedNoteIds: merged.meta.deletedNoteIds || [],
      deletedTipIds: merged.meta.deletedTipIds || [],
      deletedCustomWords: merged.meta.deletedCustomWords || [],
      clearedCustomPackIds: merged.meta.clearedCustomPackIds || [],
      deletedKnowledgeIds: merged.meta.deletedKnowledgeIds || []
    };
    delete cleanMeta.examHistory;
    delete cleanMeta.speakingFeedback;
    const payload = {
      meta: cleanMeta,
      modules: merged.modules,
      notes: merged.notes,
      knowledge: merged.knowledge,
      packs: merged.packs
    };
    const totalPackItems = (merged.packs || []).reduce((acc, p) => acc + (p && p.items ? p.items.length : 0), 0);
    const jsonStr = totalPackItems > 400 ? JSON.stringify(payload) : JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ielts-folio-backup-${getTodayIso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === 'function') showToast('已导出精简版 JSON 备份');
  }

  function importBackupJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (!imported || typeof imported !== 'object' || !Array.isArray(imported.notes)) {
          throw new Error('invalid');
        }

        const im = (imported.meta && typeof imported.meta === 'object') ? imported.meta : {};
        const restoreTs = getNowIso();

        const baseMap = new Map((baseData.notes || []).map(n => [n.id, n]));
        const impIds = new Set(imported.notes.map(n => n.id));
        localState.addedNotes = imported.notes.filter(n => !baseMap.has(n.id));
        localState.editedNotes = {};
        imported.notes.forEach(n => {
          if (baseMap.has(n.id) && JSON.stringify(baseMap.get(n.id)) !== JSON.stringify(n)) {
            localState.editedNotes[n.id] = n;
          }
        });
        const delNotesSet = new Set(Array.isArray(im.deletedNoteIds) ? im.deletedNoteIds.map(String) : []);
        (baseData.notes || []).forEach(n => { if (n && n.id && !impIds.has(n.id)) delNotesSet.add(n.id); });
        impIds.forEach(id => delNotesSet.delete(id));
        localState.deletedNoteIds = Array.from(delNotesSet);

        const activeImpTipIds = new Set();
        if (Array.isArray(imported.knowledge)) {
          const baseKbById = new Map((baseData.knowledge || []).map(k => [k.id, k]));
          const impKbIds = new Set(imported.knowledge.map(k => k && k.id).filter(Boolean));
          localState.addedKnowledge = imported.knowledge.filter(k => k && k.id && !baseKbById.has(k.id));
          localState.editedKnowledge = {};
          imported.knowledge.forEach(k => {
            if (k && k.type === 'tips' && Array.isArray(k.items)) {
              k.items.forEach(it => { if (it && it.id) activeImpTipIds.add(String(it.id)); });
            }
            if (k && k.id && baseKbById.has(k.id) && JSON.stringify(baseKbById.get(k.id)) !== JSON.stringify(k)) {
              localState.editedKnowledge[k.id] = k;
            }
          });
          const deletedKbSet = new Set(Array.isArray(im.deletedKnowledgeIds) ? im.deletedKnowledgeIds : []);
          (baseData.knowledge || []).forEach(k => {
            if (k && k.id && !impKbIds.has(k.id)) deletedKbSet.add(k.id);
          });
          impKbIds.forEach(id => deletedKbSet.delete(id));
          localState.deletedKnowledgeIds = Array.from(deletedKbSet);
        } else if (Array.isArray(im.deletedKnowledgeIds)) {
          localState.deletedKnowledgeIds = im.deletedKnowledgeIds;
        }
        if (Array.isArray(im.deletedTipIds)) {
          localState.deletedTipIds = im.deletedTipIds.map(String).filter(id => id && !activeImpTipIds.has(id));
        }

        // Preserve packs cleanly without shadowing built-in baseData.packs upgrades
        const extractedCustom = [];
        const activeImpCustomPackIds = new Set();
        if (Array.isArray(imported.packs) && imported.packs.length > 0) {
          const basePackIdSet = new Set((baseData.packs || []).map(p => p && p.id).filter(Boolean));
          const expandedPacks = expandPacks(imported.packs);
          const extraNonBase = [];
          expandedPacks.forEach(pk => {
            if (!pk) return;
            if (String(pk.id || '').endsWith('-CUSTOM') && Array.isArray(pk.items)) {
              if (pk.items.length > 0) activeImpCustomPackIds.add(String(pk.id));
              pk.items.forEach(it => extractedCustom.push({
                mod: pk.module,
                tier: it.t || pk.tier || 'T1',
                w: it.w,
                m: it.m,
                k: it.k || 'word',
                f: it.f || '',
                src: it.src || '极速录词',
                tip: it.tip || ''
              }));
            } else if (!basePackIdSet.has(pk.id)) {
              extraNonBase.push(pk);
            }
          });
          localState.importedPacks = extraNonBase.length > 0 ? extraNonBase : null;
          rebuildPackMeaningIndex([...(baseData.packs || []), ...extraNonBase]);
          localState.customWords = extractedCustom;
        }

        // Intentional backup restore: stamp restored SRS & memory with restoreTs so older backups are not discarded
        if (Array.isArray(im.masteredIds)) localState.masteredIds = im.masteredIds;
        if (im.srs && typeof im.srs === 'object') {
          const restoredSrs = expandSrsMap(im.srs, restoreTs);
          Object.keys(restoredSrs).forEach(k => {
            if (restoredSrs[k]) restoredSrs[k].updatedAt = restoreTs;
          });
          localState.srs = restoredSrs;
        }
        if (im.todayStats && typeof im.todayStats === 'object') localState.todayStats = im.todayStats;
        if (im.dailyLog && typeof im.dailyLog === 'object') localState.dailyLog = mergeDailyLogMaps(null, im.dailyLog);
        if (im.noteMemory || im.speakingFeedback) {
          const restoredNm = migrateLegacySpeakingFeedbackIntoNoteMemory(im.noteMemory, im.speakingFeedback);
          Object.keys(restoredNm).forEach(nid => {
            const entry = restoredNm[nid];
            if (!entry || typeof entry !== 'object') return;
            entry.updatedAt = restoreTs;
            if (Array.isArray(entry.highlights)) entry.highlightsUpdatedAt = restoreTs;
            if (entry.examinerFeedback && typeof entry.examinerFeedback === 'object') {
              entry.examinerFeedback = { ...entry.examinerFeedback, updatedAt: restoreTs };
            }
          });
          localState.noteMemory = restoredNm;
        }
        if (im.kbMemory && typeof im.kbMemory === 'object') {
          const restoredKb = {};
          Object.keys(im.kbMemory).forEach(kid => {
            if (im.kbMemory[kid] && typeof im.kbMemory[kid] === 'object') {
              restoredKb[kid] = { ...im.kbMemory[kid], updatedAt: restoreTs };
            }
          });
          localState.kbMemory = restoredKb;
        }
        if (im.studyPlan && typeof im.studyPlan === 'object') localState.studyPlan = im.studyPlan;
        if (Array.isArray(im.mockHistory)) {
          localState.mockHistory = im.mockHistory.map(normalizeMockAttemptRecord).filter(Boolean).slice(-MOCK_HISTORY_MAX);
        }
        if (im.uiMemory && typeof im.uiMemory === 'object') {
          const nextUi = { ...(localState.uiMemory || {}), ...im.uiMemory };
          if (im.uiMemory.activeDrafts && typeof im.uiMemory.activeDrafts === 'object') {
            const restoredDrafts = {};
            Object.keys(im.uiMemory.activeDrafts).forEach(dk => {
              const dv = im.uiMemory.activeDrafts[dk];
              const txt = typeof dv === 'string' ? dv : (dv && typeof dv === 'object' ? String(dv.text || '') : '');
              restoredDrafts[dk] = { text: txt, updatedAt: restoreTs };
            });
            nextUi.activeDrafts = restoredDrafts;
          }
          localState.uiMemory = nextUi;
        }
        const extractedCustomKeySet = new Set(extractedCustom.map(cw => `${cw.mod}|${String(cw.w).trim().toLowerCase()}`));
        if (Array.isArray(im.deletedCustomWords)) {
          localState.deletedCustomWords = im.deletedCustomWords
            .map(parseDeletedCustomEntry)
            .filter(p => p && !extractedCustomKeySet.has(`${p.mod}|${p.w.toLowerCase()}`));
        }
        if (Array.isArray(im.clearedCustomPackIds)) {
          localState.clearedCustomPackIds = im.clearedCustomPackIds
            .map(String)
            .filter(pid => pid && !activeImpCustomPackIds.has(pid));
        }

        localState.stateUpdatedAt = restoreTs;
        resetCompactedSrsCache();
        bumpPacksRev();
        markDirty();
        if (typeof renderAll === 'function') renderAll();
        if (typeof showToast === 'function') showToast('JSON 导入成功（完整保留分级词库、笔记、压缩 SRS 与记忆）');
      } catch (err) {
        if (typeof showToast === 'function') showToast('导入失败：JSON 格式不正确或缺少 notes 数组');
      }
    };
    reader.readAsText(file, 'utf-8');
  }
