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

  function normalizeIsoTimestamp(val) {
    if (typeof val !== 'string') return '';
    const s = val.trim();
    if (!s) return '';
    const ms = Date.parse(s);
    return isFinite(ms) && ms > 0 ? s : '';
  }

  function maxIsoTimestamp(a, b) {
    const sa = normalizeIsoTimestamp(a);
    const sb = normalizeIsoTimestamp(b);
    if (!sa) return sb;
    if (!sb) return sa;
    const ma = Date.parse(sa);
    const mb = Date.parse(sb);
    if (mb > ma) return sb;
    if (ma > mb) return sa;
    return sb.length >= sa.length ? sb : sa;
  }

  function nextMonotonicIso() {
    let prevMaxSec = 0;
    for (let i = 0; i < arguments.length; i++) {
      const sec = isoToEpochSec(arguments[i]);
      if (sec > prevMaxSec) prevMaxSec = sec;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const nextSec = prevMaxSec > 0 ? Math.max(nowSec, prevMaxSec + 1) : nowSec;
    return epochSecToIso(nextSec) || getNowIso();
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

  let _mergedPacksCache = null;
  let _mergedPacksCacheRev = -1;
  let _mergedPacksCacheBaseRef = null;
  let _mergedPacksCacheBaseLen = -1;
  let _mergedPacksCacheImpRef = null;
  let _mergedPacksCacheImpLen = -1;
  let _mergedPacksCacheDelSig = '';
  let _mergedPacksCacheClrSig = '';
  let _mergedPacksCacheCwSig = '';

  let _bakedSrsCacheRef = null;
  let _bakedSrsCacheTs = '';
  let _bakedSrsCacheExpanded = null;

  const _compactedSrsCache = new Map();
  let _compactedSrsSourceRef = null;
  const _dirtySrsKeys = new Set();
  const _dirtyNoteMemoryKeys = new Set();
  const _dirtyKbMemoryKeys = new Set();
  const _dirtyDraftKeys = new Set();
  const _dirtyUiSyncKeys = new Set();
  const _dirtyMockIds = new Set();
  let _mutationSeq = 0;
  const _dirtySrsSeq = new Map();
  const _dirtyNmSeq = new Map();
  const _dirtyKbSeq = new Map();
  const _dirtyDraftSeq = new Map();
  const _dirtyUiSeq = new Map();
  const _dirtyMockIdSeq = new Map();
  let _dirtyMasteredSeq = 0;
  let _dirtyPlanSeq = 0;
  let _dirtyMockSeq = 0;
  let _dirtyContentSeq = 0;
  let _dirtyMastered = false;
  let _dirtyStudyPlan = false;
  let _dirtyMockHistory = false;
  let _lastMasteredRef = null;
  let _lastStudyPlanRef = null;
  let _lastStudyPlanFp = '';
  let _lastMockHistoryLen = 0;
  let _lastMockHistoryFp = '0';
  let _lastMockIdFpMap = new Map();

  function canonicalJsonStringify(val) {
    const _canon = (v) => {
      if (v === null || v === undefined || typeof v !== 'object') return v;
      if (Array.isArray(v)) return v.map(_canon);
      const out = {};
      const keys = Object.keys(v).sort();
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const child = v[k];
        if (child === undefined) continue;
        out[k] = _canon(child);
      }
      return out;
    };
    return JSON.stringify(_canon(val));
  }

  function computeStudyPlanFingerprint(plan) {
    if (!plan || typeof plan !== 'object') return '';
    try {
      const clone = { ...plan };
      delete clone.updatedAt;
      const sorted = {};
      Object.keys(clone).sort().forEach(k => {
        const v = clone[k];
        if (v === undefined) return;
        if (k === 'weekendNewPace' && v === 'mock') return;
        if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) return;
        sorted[k] = v;
      });
      return canonicalJsonStringify(sorted);
    } catch (e) {
      return String(plan.examDate || '') + '|' + String(plan.targetBand || '');
    }
  }

  function computeMockRecordFingerprint(r) {
    if (!r || typeof r !== 'object') return '';
    let sub = '';
    try {
      sub = JSON.stringify(r);
    } catch (e) {
      sub = `${r.id || ''}|${r.ts || ''}|${r.updatedAt || ''}|${r.band || ''}`;
    }
    let h = 0x811c9dc5;
    for (let j = 0; j < sub.length; j++) {
      h ^= sub.charCodeAt(j);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }

  function buildMockIdFpMap(arr) {
    const map = new Map();
    if (!Array.isArray(arr)) return map;
    for (let i = 0; i < arr.length; i++) {
      const r = arr[i];
      if (!r || typeof r !== 'object') continue;
      const id = String(r.id || '').trim();
      if (!id) continue;
      map.set(id, computeMockRecordFingerprint(r));
    }
    return map;
  }

  function computeMockHistoryFingerprint(arr) {
    if (!Array.isArray(arr) || arr.length === 0) return '0';
    const parts = [String(arr.length)];
    for (let i = 0; i < arr.length; i++) {
      parts.push(computeMockRecordFingerprint(arr[i]));
    }
    return parts.join(',');
  }

  function markDirtySrsKey(k) {
    if (!k) return 0;
    const key = String(k);
    const seq = ++_mutationSeq;
    _dirtySrsSeq.set(key, seq);
    _dirtySrsKeys.add(key);
    return seq;
  }

  function markDirtyNoteMemoryKey(k) {
    if (!k) return 0;
    const key = String(k);
    const seq = ++_mutationSeq;
    _dirtyNmSeq.set(key, seq);
    _dirtyNoteMemoryKeys.add(key);
    return seq;
  }

  function markDirtyKbMemoryKey(k) {
    if (!k) return 0;
    const key = String(k);
    const seq = ++_mutationSeq;
    _dirtyKbSeq.set(key, seq);
    _dirtyKbMemoryKeys.add(key);
    return seq;
  }

  function markDirtyDraftKey(k) {
    if (!k) return 0;
    const key = String(k);
    const seq = ++_mutationSeq;
    _dirtyDraftSeq.set(key, seq);
    _dirtyDraftKeys.add(key);
    return seq;
  }

  function markDirtyUiSyncKey(k) {
    if (!k) return 0;
    const key = String(k);
    const seq = ++_mutationSeq;
    _dirtyUiSeq.set(key, seq);
    _dirtyUiSyncKeys.add(key);
    return seq;
  }

  function markDirtyMastered() {
    _dirtyMasteredSeq = ++_mutationSeq;
    _dirtyMastered = true;
    return _dirtyMasteredSeq;
  }

  function markDirtyStudyPlan() {
    _dirtyPlanSeq = ++_mutationSeq;
    _dirtyStudyPlan = true;
    return _dirtyPlanSeq;
  }

  function markDirtyMockHistory() {
    _dirtyMockSeq = ++_mutationSeq;
    _dirtyMockHistory = true;
    return _dirtyMockSeq;
  }

  function markDirtyMockId(id) {
    const key = String(id || '').trim();
    if (!key) return markDirtyMockHistory();
    const seq = ++_mutationSeq;
    _dirtyMockIdSeq.set(key, seq);
    _dirtyMockIds.add(key);
    _dirtyMockSeq = seq;
    _dirtyMockHistory = true;
    return seq;
  }

  function markDirtyContent() {
    _dirtyContentSeq = ++_mutationSeq;
    return _dirtyContentSeq;
  }

  function hasAnyDirtyTrackedChanges() {
    return Boolean(
      _dirtySrsSeq.size > 0 ||
      _dirtyNmSeq.size > 0 ||
      _dirtyKbSeq.size > 0 ||
      _dirtyDraftSeq.size > 0 ||
      _dirtyUiSeq.size > 0 ||
      _dirtyMockIdSeq.size > 0 ||
      _dirtyMasteredSeq > 0 ||
      _dirtyPlanSeq > 0 ||
      _dirtyMockSeq > 0 ||
      _dirtySrsKeys.size > 0 ||
      _dirtyNoteMemoryKeys.size > 0 ||
      _dirtyKbMemoryKeys.size > 0 ||
      _dirtyDraftKeys.size > 0 ||
      _dirtyUiSyncKeys.size > 0 ||
      _dirtyMockIds.size > 0 ||
      _dirtyMastered ||
      _dirtyStudyPlan ||
      _dirtyMockHistory
    );
  }

  function clearDirtyTrackersUpToSeq(maxSeq, sentScope) {
    const pruneMapAndSet = (seqMap, keySet, allowedKeys) => {
      for (const [k, seq] of Array.from(seqMap.entries())) {
        if (seq <= maxSeq && (!allowedKeys || allowedKeys.has(k))) {
          seqMap.delete(k);
          keySet.delete(k);
        }
      }
      // Clean any legacy direct Set additions that had no seq entry when allowed
      for (const k of Array.from(keySet)) {
        if (!seqMap.has(k) && (!allowedKeys || allowedKeys.has(k))) {
          keySet.delete(k);
        }
      }
    };
    if (!sentScope || sentScope.all) {
      pruneMapAndSet(_dirtySrsSeq, _dirtySrsKeys, null);
      pruneMapAndSet(_dirtyNmSeq, _dirtyNoteMemoryKeys, null);
      pruneMapAndSet(_dirtyKbSeq, _dirtyKbMemoryKeys, null);
      pruneMapAndSet(_dirtyDraftSeq, _dirtyDraftKeys, null);
      pruneMapAndSet(_dirtyUiSeq, _dirtyUiSyncKeys, null);
      pruneMapAndSet(_dirtyMockIdSeq, _dirtyMockIds, null);
      if (_dirtyMasteredSeq <= maxSeq) { _dirtyMasteredSeq = 0; _dirtyMastered = false; }
      if (_dirtyPlanSeq <= maxSeq) { _dirtyPlanSeq = 0; _dirtyStudyPlan = false; }
      if (_dirtyMockSeq <= maxSeq && _dirtyMockIds.size === 0) { _dirtyMockSeq = 0; _dirtyMockHistory = false; }
      return;
    }
    if (sentScope.srsKeys) pruneMapAndSet(_dirtySrsSeq, _dirtySrsKeys, sentScope.srsKeys);
    if (sentScope.nmKeys) pruneMapAndSet(_dirtyNmSeq, _dirtyNoteMemoryKeys, sentScope.nmKeys);
    if (sentScope.kbKeys) pruneMapAndSet(_dirtyKbSeq, _dirtyKbMemoryKeys, sentScope.kbKeys);
    if (sentScope.draftKeys) pruneMapAndSet(_dirtyDraftSeq, _dirtyDraftKeys, sentScope.draftKeys);
    if (sentScope.uiKeys) pruneMapAndSet(_dirtyUiSeq, _dirtyUiSyncKeys, sentScope.uiKeys);
    if (sentScope.mockIds) pruneMapAndSet(_dirtyMockIdSeq, _dirtyMockIds, sentScope.mockIds);
    if (sentScope.mastered && _dirtyMasteredSeq <= maxSeq) { _dirtyMasteredSeq = 0; _dirtyMastered = false; }
    if (sentScope.plan && _dirtyPlanSeq <= maxSeq) { _dirtyPlanSeq = 0; _dirtyStudyPlan = false; }
    if (sentScope.mock && _dirtyMockSeq <= maxSeq && _dirtyMockIds.size === 0) { _dirtyMockSeq = 0; _dirtyMockHistory = false; }
  }

  let _draftSaveTimer = null;
  let _draftSavePending = false;
  let _uiSaveTimer = null;
  let _uiSavePending = false;
  let _uiSavePendingOpts = null;

  let _lastCustomWordsRef = null;
  let _lastCustomWordsLen = 0;
  let _lastDeletedCustomRef = null;
  let _lastDeletedCustomLen = 0;
  let _lastImportedPacksRef = null;
  let _lastClearedPacksRef = null;
  let _lastClearedPacksLen = 0;

  let _compressedImportedPacksRef = null;
  let _compressedImportedPacksLen = -1;
  let _compressedImportedPacksRev = -1;
  let _compressedImportedPacksVal = null;
  let _hadLocalStorageOnBoot = false;
  let _localStorageCorruptOnBoot = false;
  let _applyingRemoteStorage = false;
  let _idbMirrorTimer = null;
  let _idbMirrorPendingObj = null;

  function getCompressedImportedPacksCached(packsList) {
    if (!Array.isArray(packsList)) {
      _compressedImportedPacksRef = null;
      _compressedImportedPacksLen = -1;
      _compressedImportedPacksRev = -1;
      _compressedImportedPacksVal = null;
      return null;
    }
    if (
      packsList === _compressedImportedPacksRef &&
      packsList.length === _compressedImportedPacksLen &&
      _packsRev === _compressedImportedPacksRev &&
      _compressedImportedPacksVal !== null
    ) {
      return _compressedImportedPacksVal;
    }
    const compressed = compressPacksForExport(packsList);
    _compressedImportedPacksRef = packsList;
    _compressedImportedPacksLen = packsList.length;
    _compressedImportedPacksRev = _packsRev;
    _compressedImportedPacksVal = compressed;
    return compressed;
  }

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
    _mergedPacksCache = null;
    _mergedPacksCacheRev = -1;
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
    _mergedPacksCache = null;
    _mergedPacksCacheRev = -1;
  }
  rebuildPackMeaningIndex(baseData.packs);

  function getWordMeaning(mod, word, entry) {
    if (entry && entry.m) return entry.m;
    const hit = packMeaningIndex.get(srsKey(mod, word));
    return hit || '';
  }

  // =========================================================================
  // Compact Tuple SRS Codec ([level, dueDayEpoch, streak, wrong, typos?, customMeaning?, updatedEpochSec?, pronWeakCount?, dueShiftSec?])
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
      const hasExplicitUpd = (typeof rawVal[6] === 'number' && rawVal[6] > 0) ||
        (typeof rawVal[6] === 'string' && Boolean(rawVal[6].trim()));
      const updatedAt = (typeof rawVal[6] === 'number' && rawVal[6] > 0)
        ? epochSecToIso(rawVal[6])
        : ((typeof rawVal[6] === 'string' && rawVal[6].trim()) ? rawVal[6].trim() : (fallbackTsIso || ''));
      const pronWeakCount = Math.max(0, Math.round(Number(rawVal[7]) || 0));
      const dueShiftSec = Math.max(0, Math.round(Number(rawVal[8]) || 0));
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
      if (pronWeakCount > 0) rec.pronWeakCount = pronWeakCount;
      if (dueShiftSec > 0) rec.dueShiftSec = dueShiftSec;
      if (!hasExplicitUpd) {
        Object.defineProperty(rec, '_fallbackTs', { value: true, enumerable: false, configurable: true });
      }
      return rec;
    }
    if (typeof rawVal === 'object') {
      const level = Math.min(6, Math.max(1, Number(rawVal.level) || 1));
      const due = typeof rawVal.due === 'number'
        ? dayEpochToIso(rawVal.due)
        : String(rawVal.due || getTodayIso());
      const streak = Math.max(0, Number(rawVal.streak) || 0);
      const wrong = Math.max(0, Number(rawVal.wrong) || 0);
      const hasExplicitUpd = !rawVal._fallbackTs && Boolean(
        (typeof rawVal.updatedAt === 'string' && rawVal.updatedAt.trim()) ||
        (typeof rawVal.updated === 'string' && rawVal.updated.trim())
      );
      const updatedAt = String(rawVal.updatedAt || rawVal.updated || fallbackTsIso || '');
      const pronWeakCount = Math.max(0, Math.round(Number(rawVal.pronWeakCount) || 0));
      const dueShiftSec = Math.max(0, Math.round(Number(rawVal.dueShiftSec) || 0));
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
      if (pronWeakCount > 0) rec.pronWeakCount = pronWeakCount;
      if (dueShiftSec > 0) rec.dueShiftSec = dueShiftSec;
      if (rawVal._pronWeakUnrated) rec._pronWeakUnrated = true;
      if (!hasExplicitUpd) {
        Object.defineProperty(rec, '_fallbackTs', { value: true, enumerable: false, configurable: true });
      }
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
    const pronWeak = Math.max(0, Math.round(Number(e.pronWeakCount) || 0));
    const dueShiftSec = Math.max(0, Math.round(Number(e.dueShiftSec) || 0));

    if (dueShiftSec > 0) return [lv, dueDay, streak, wrong, typos, customM, updSec > 0 ? updSec : null, pronWeak > 0 ? pronWeak : null, dueShiftSec];
    if (pronWeak > 0) return [lv, dueDay, streak, wrong, typos, customM, updSec > 0 ? updSec : null, pronWeak];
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

  function compactLocalSrsMapIncremental(srsMap, trackDirty) {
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
      const pronWeak = !isArr ? Math.max(0, Math.round(Number(v.pronWeakCount) || 0)) : 0;
      const dueShiftSec = !isArr ? Math.max(0, Math.round(Number(v.dueShiftSec) || 0)) : 0;
      if (
        c &&
        c.ref === v &&
        c.lv === v.level &&
        c.due === v.due &&
        c.streak === v.streak &&
        c.wrong === v.wrong &&
        c.pronWeak === pronWeak &&
        c.dueShiftSec === dueShiftSec &&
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
          if (trackDirty) markDirtySrsKey(k);
          if (!isArr) {
            _compactedSrsCache.set(k, {
              ref: v,
              lv: v.level,
              due: v.due,
              streak: v.streak,
              wrong: v.wrong,
              pronWeak,
              dueShiftSec,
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
    if (typeof raw.syncedToPlan === 'boolean') rec.syncedToPlan = raw.syncedToPlan;
    if (typeof raw.testTitle === 'string' && raw.testTitle.trim()) {
      rec.testTitle = raw.testTitle.trim().slice(0, 200);
    }
    if (typeof raw.srsAdded === 'boolean') rec.srsAdded = raw.srsAdded;
    if (typeof raw.noteSavedId === 'string' && raw.noteSavedId.trim()) {
      rec.noteSavedId = raw.noteSavedId.trim().slice(0, 120);
    }
    if (raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers)) {
      const ansOut = {};
      const aKeys = Object.keys(raw.answers).slice(0, 120);
      for (let i = 0; i < aKeys.length; i++) {
        const ak = String(aKeys[i] || '').trim().slice(0, 40);
        if (!ak) continue;
        const av = raw.answers[aKeys[i]];
        if (typeof av === 'string') {
          const trimmed = av.trim();
          if (trimmed) ansOut[ak] = trimmed.slice(0, 300);
        } else if (Array.isArray(av)) {
          const arr = av
            .map(x => String(x == null ? '' : x).trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 20);
          if (arr.length > 0) ansOut[ak] = arr;
        } else if (typeof av === 'number' && isFinite(av)) {
          ansOut[ak] = String(av);
        }
      }
      if (Object.keys(ansOut).length > 0) rec.answers = ansOut;
    }
    if (raw.subScores && typeof raw.subScores === 'object' && !Array.isArray(raw.subScores)) {
      const subOut = {};
      Object.keys(raw.subScores).slice(0, 20).forEach(sk => {
        const key = String(sk || '').trim().slice(0, 32);
        if (!key) return;
        const rawVal = raw.subScores[sk];
        if (rawVal === '' || rawVal === null || rawVal === undefined) return;
        const num = Number(rawVal);
        if (isFinite(num) && num >= 0) {
          subOut[key] = Math.round(num * 100) / 100;
        }
      });
      if (Object.keys(subOut).length > 0) rec.subScores = subOut;
    }
    if (raw.writingDrafts && typeof raw.writingDrafts === 'object' && !Array.isArray(raw.writingDrafts)) {
      const wd = {};
      Object.keys(raw.writingDrafts).forEach(k => {
        if (typeof raw.writingDrafts[k] === 'string') {
          wd[k] = raw.writingDrafts[k].slice(0, 12000);
        }
      });
      if (Object.keys(wd).length > 0) rec.writingDrafts = wd;
    }
    if (raw.speakingTranscripts && typeof raw.speakingTranscripts === 'object' && !Array.isArray(raw.speakingTranscripts)) {
      const st = {};
      Object.keys(raw.speakingTranscripts).forEach(k => {
        if (typeof raw.speakingTranscripts[k] === 'string') {
          st[k] = raw.speakingTranscripts[k].slice(0, 12000);
        }
      });
      if (Object.keys(st).length > 0) rec.speakingTranscripts = st;
    }
    if (typeof raw.speakingPrepNote === 'string' && raw.speakingPrepNote.trim()) {
      rec.speakingPrepNote = raw.speakingPrepNote.slice(0, 4000);
    }
    if (Array.isArray(raw.missedItems)) {
      const normMissed = raw.missedItems
        .filter(it => it && typeof it === 'object')
        .slice(0, 80)
        .map(it => ({
          q: it.q !== undefined ? it.q : '',
          partNum: it.partNum !== undefined ? it.partNum : null,
          user: typeof it.user === 'string' ? it.user.slice(0, 200) : String(it.user == null ? '' : it.user).slice(0, 200),
          expected: typeof it.expected === 'string' ? it.expected.slice(0, 200) : String(it.expected == null ? '' : it.expected).slice(0, 200),
          type: typeof it.type === 'string' ? it.type.slice(0, 60) : ''
        }));
      if (normMissed.length > 0 || mod === 'listening' || mod === 'reading') {
        rec.missedItems = normMissed;
      }
    }
    if (raw.aiFeedback && typeof raw.aiFeedback === 'object' && !Array.isArray(raw.aiFeedback)) {
      try {
        rec.aiFeedback = JSON.parse(JSON.stringify(raw.aiFeedback));
      } catch (e) {
        rec.aiFeedback = { ...raw.aiFeedback };
      }
    }
    if (raw.updatedAt || raw.ts) rec.updatedAt = String(raw.updatedAt || raw.ts);
    return rec;
  }

  function mergeMockHistoryArrays(bakedArr, localArr) {
    const map = new Map();
    let seq = 0;
    const hasNonEmptyObj = v => Boolean(v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0);
    const hasNonEmptyStr = v => Boolean(typeof v === 'string' && v.trim());
    const mergeMockPair = (olderRec, newerRec) => {
      const merged = { ...olderRec, ...newerRec };
      if (olderRec.syncedToPlan === true || newerRec.syncedToPlan === true) {
        merged.syncedToPlan = true;
      }
      if (olderRec.srsAdded === true || newerRec.srsAdded === true) {
        merged.srsAdded = true;
      } else if (typeof olderRec.srsAdded === 'boolean' || typeof newerRec.srsAdded === 'boolean') {
        merged.srsAdded = Boolean(olderRec.srsAdded || newerRec.srsAdded);
      }
      if (!hasNonEmptyObj(merged.answers) && hasNonEmptyObj(olderRec.answers)) {
        merged.answers = { ...olderRec.answers };
      }
      if (!hasNonEmptyObj(merged.subScores) && hasNonEmptyObj(olderRec.subScores)) {
        merged.subScores = { ...olderRec.subScores };
      }
      if (!hasNonEmptyStr(merged.testTitle) && hasNonEmptyStr(olderRec.testTitle)) {
        merged.testTitle = olderRec.testTitle.trim();
      }
      if (!hasNonEmptyStr(merged.noteSavedId) && hasNonEmptyStr(olderRec.noteSavedId)) {
        merged.noteSavedId = olderRec.noteSavedId.trim();
      }
      if (!hasNonEmptyObj(merged.writingDrafts) && hasNonEmptyObj(olderRec.writingDrafts)) {
        merged.writingDrafts = olderRec.writingDrafts;
      }
      if (!hasNonEmptyObj(merged.speakingTranscripts) && hasNonEmptyObj(olderRec.speakingTranscripts)) {
        merged.speakingTranscripts = olderRec.speakingTranscripts;
      }
      if (!hasNonEmptyStr(merged.speakingPrepNote) && hasNonEmptyStr(olderRec.speakingPrepNote)) {
        merged.speakingPrepNote = olderRec.speakingPrepNote;
      }
      if ((!Array.isArray(merged.missedItems) || !merged.missedItems.length) && Array.isArray(olderRec.missedItems) && olderRec.missedItems.length) {
        merged.missedItems = olderRec.missedItems;
      } else if (!Array.isArray(merged.missedItems) && Array.isArray(olderRec.missedItems)) {
        merged.missedItems = olderRec.missedItems;
      }
      if (!hasNonEmptyObj(merged.aiFeedback) && hasNonEmptyObj(olderRec.aiFeedback)) {
        merged.aiFeedback = olderRec.aiFeedback;
      }
      return merged;
    };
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
            map.set(rec.id, { rec: mergeMockPair(prev.rec, rec), seq: prev.seq, isLocal });
          } else {
            map.set(rec.id, { rec: mergeMockPair(rec, prev.rec), seq: prev.seq, isLocal: prev.isLocal });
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
      lastMeaningfulEditAt: '',
      dirty: false,
      bakedHtmlDirty: false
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
        uiMemory: (parsed.uiMemory && typeof parsed.uiMemory === 'object')
          ? sanitizeUiMemoryPrefs(parsed.uiMemory)
          : {},
        stateUpdatedAt: savedTs,
        lastMeaningfulEditAt: normalizeIsoTimestamp(parsed.lastMeaningfulEditAt),
        dirty: Boolean(parsed.dirty),
        bakedHtmlDirty: Boolean(
          Object.prototype.hasOwnProperty.call(parsed, 'bakedHtmlDirty')
            ? parsed.bakedHtmlDirty
            : parsed.dirty
        )
      };
    } catch (e) {
      return null;
    }
  }

  const VALID_UI_SHORTCUT_HINT_MODES = ['auto', 'show', 'hide'];
  const VALID_SPEAKING_PHONETICS_MODES = ['clean', 'focus', 'full'];
  const SYNCED_UI_MEMORY_KEYS = new Set([
    'dictHistory',
    'dictHistoryUpdatedAt',
    'partLastStudied',
    'srsTodayTrack',
    'activeDrafts',
    'skipReadyLobby',
    'speakingOralLog',
    'speakingEchoAutoStop',
    'speakingEchoAutoAb',
    'speakingEchoAutoPlay',
    'clearedClinicKeys',
    'dismissedRecoverySig',
    'dismissedAdviceSig',
    'sprintT1DismissedExamDate'
  ]);
  const ACTIVE_DRAFTS_MAX = 30;
  const ACTIVE_DRAFTS_TTL_DAYS = 30;
  const ACTIVE_DRAFTS_TOMBSTONE_MAX = 60;
  const SPEAKING_ORAL_LOG_TTL_DAYS = 90;
  const CLEARED_CLINIC_KEYS_MAX = 200;

  function pruneActiveDraftsMap(rawMap, refDateOpt) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
    const refToday = (typeof refDateOpt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(refDateOpt))
      ? refDateOpt
      : getTodayIso();
    const cutoffIso = addDaysIso(refToday, -ACTIVE_DRAFTS_TTL_DAYS);
    const activeEntries = [];
    const tombstones = [];
    Object.keys(rawMap).forEach(k => {
      const key = String(k || '').trim();
      if (!key) return;
      const v = rawMap[k];
      let text = '';
      let updatedAt = '';
      let cleared = false;
      if (typeof v === 'string') {
        text = v;
      } else if (v && typeof v === 'object') {
        text = String(v.text || '');
        updatedAt = String(v.updatedAt || '').trim();
        cleared = Boolean(v.cleared === true);
      } else {
        return;
      }
      if (updatedAt) {
        const dIso = isoTimestampToLocalDate(updatedAt);
        if (/^\d{4}-\d{2}-\d{2}$/.test(dIso) && dIso < cutoffIso) return;
      }
      if (cleared || !text.trim()) {
        if (cleared && updatedAt) {
          tombstones.push([key, { text: '', cleared: true, updatedAt }]);
        }
        return;
      }
      activeEntries.push([key, { text, updatedAt }]);
    });
    if (activeEntries.length > ACTIVE_DRAFTS_MAX) {
      activeEntries.sort((a, b) => compareIsoTimestamps(b[1].updatedAt, a[1].updatedAt));
      activeEntries.length = ACTIVE_DRAFTS_MAX;
    }
    if (tombstones.length > ACTIVE_DRAFTS_TOMBSTONE_MAX) {
      tombstones.sort((a, b) => compareIsoTimestamps(b[1].updatedAt, a[1].updatedAt));
      tombstones.length = ACTIVE_DRAFTS_TOMBSTONE_MAX;
    }
    const out = {};
    for (let i = 0; i < activeEntries.length; i++) {
      out[activeEntries[i][0]] = activeEntries[i][1];
    }
    for (let i = 0; i < tombstones.length; i++) {
      out[tombstones[i][0]] = tombstones[i][1];
    }
    return out;
  }

  function pruneSpeakingOralLogMap(rawMap, refDateOpt) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return undefined;
    const refToday = (typeof refDateOpt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(refDateOpt))
      ? refDateOpt
      : getTodayIso();
    const cutoffIso = addDaysIso(refToday, -SPEAKING_ORAL_LOG_TTL_DAYS);
    const out = {};
    Object.keys(rawMap).forEach(k => {
      const key = String(k || '').trim();
      if (!key) return;
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && key < cutoffIso) return;
      out[key] = rawMap[k];
    });
    return Object.keys(out).length ? out : undefined;
  }

  function _normalizeClearedClinicEntry(raw) {
    if (!raw) return null;
    if (raw === true) return { cleared: true, updatedAt: '' };
    if (typeof raw === 'string') {
      const ts = raw.trim();
      return ts ? { cleared: true, updatedAt: ts } : null;
    }
    if (typeof raw === 'object' && !Array.isArray(raw)) {
      const cleared = Boolean(raw.cleared);
      const updatedAt = String(raw.updatedAt || '').trim();
      return { cleared, updatedAt };
    }
    return null;
  }

  function mergeClearedClinicKeysMaps(a, b) {
    const hasA = Boolean(a && typeof a === 'object' && !Array.isArray(a));
    const hasB = Boolean(b && typeof b === 'object' && !Array.isArray(b));
    if (!hasA && !hasB) return undefined;
    const acc = {};
    const absorb = src => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      Object.keys(src).forEach(rawK => {
        const key = String(rawK || '').trim();
        if (!key) return;
        const norm = _normalizeClearedClinicEntry(src[rawK]);
        if (!norm) return;
        const prev = acc[key];
        if (!prev) {
          acc[key] = norm;
          return;
        }
        const cmp = compareIsoTimestamps(norm.updatedAt, prev.updatedAt);
        if (cmp > 0) {
          acc[key] = norm;
        } else if (cmp === 0 && norm.cleared && !prev.cleared) {
          acc[key] = norm;
        }
      });
    };
    absorb(a);
    absorb(b);
    const entries = Object.keys(acc).map(k => [k, acc[k]]);
    if (entries.length > CLEARED_CLINIC_KEYS_MAX) {
      entries.sort((x, y) => {
        const cmp = compareIsoTimestamps(y[1].updatedAt, x[1].updatedAt);
        if (cmp !== 0) return cmp;
        return x[0].localeCompare(y[0]);
      });
      entries.length = CLEARED_CLINIC_KEYS_MAX;
    }
    const out = {};
    for (let i = 0; i < entries.length; i++) {
      const [k, ent] = entries[i];
      if (ent.cleared) {
        out[k] = ent.updatedAt || getNowIso();
      } else {
        out[k] = { cleared: false, updatedAt: ent.updatedAt || getNowIso() };
      }
    }
    return Object.keys(out).length ? out : undefined;
  }

  function sanitizeUiMemoryPrefs(uiObj) {
    if (!uiObj || typeof uiObj !== 'object') return {};
    let next = uiObj;
    const ensureCopy = () => {
      if (next === uiObj) next = { ...uiObj };
      return next;
    };
    if (Object.prototype.hasOwnProperty.call(uiObj, 'shortcutHintMode')) {
      const norm = String(uiObj.shortcutHintMode || '').trim().toLowerCase();
      if (VALID_UI_SHORTCUT_HINT_MODES.includes(norm)) {
        if (uiObj.shortcutHintMode !== norm) ensureCopy().shortcutHintMode = norm;
      } else {
        delete ensureCopy().shortcutHintMode;
      }
    }
    if (Object.prototype.hasOwnProperty.call(uiObj, 'speakingPhoneticsMode')) {
      const norm = String(uiObj.speakingPhoneticsMode || '').trim().toLowerCase();
      if (VALID_SPEAKING_PHONETICS_MODES.includes(norm)) {
        if (uiObj.speakingPhoneticsMode !== norm) ensureCopy().speakingPhoneticsMode = norm;
      } else {
        delete ensureCopy().speakingPhoneticsMode;
      }
    }
    if (Object.prototype.hasOwnProperty.call(uiObj, 'speakingQuietMode')) {
      const bVal = Boolean(uiObj.speakingQuietMode);
      if (uiObj.speakingQuietMode !== bVal) ensureCopy().speakingQuietMode = bVal;
    }
    for (const echoPrefKey of ['speakingEchoAutoStop', 'speakingEchoAutoAb', 'speakingEchoAutoPlay']) {
      if (Object.prototype.hasOwnProperty.call(uiObj, echoPrefKey)) {
        const bVal = Boolean(uiObj[echoPrefKey]);
        if (uiObj[echoPrefKey] !== bVal) ensureCopy()[echoPrefKey] = bVal;
      }
    }
    for (const dismissKey of ['dismissedRecoverySig', 'dismissedAdviceSig', 'sprintT1DismissedExamDate']) {
      if (Object.prototype.hasOwnProperty.call(uiObj, dismissKey)) {
        const sVal = typeof uiObj[dismissKey] === 'string' ? uiObj[dismissKey].trim().slice(0, 200) : '';
        if (uiObj[dismissKey] !== sVal) ensureCopy()[dismissKey] = sVal;
      }
    }
    if (Object.prototype.hasOwnProperty.call(uiObj, 'dictHistoryUpdatedAt')) {
      const tsVal = normalizeIsoTimestamp(uiObj.dictHistoryUpdatedAt);
      if (tsVal) {
        if (uiObj.dictHistoryUpdatedAt !== tsVal) ensureCopy().dictHistoryUpdatedAt = tsVal;
      } else {
        delete ensureCopy().dictHistoryUpdatedAt;
      }
    }
    if (uiObj.activeDrafts && typeof uiObj.activeDrafts === 'object' && !Array.isArray(uiObj.activeDrafts)) {
      const origKeys = Object.keys(uiObj.activeDrafts);
      const prunedDrafts = pruneActiveDraftsMap(uiObj.activeDrafts);
      if (Object.keys(prunedDrafts).length !== origKeys.length) {
        ensureCopy().activeDrafts = prunedDrafts;
      }
    }
    if (uiObj.speakingOralLog && typeof uiObj.speakingOralLog === 'object' && !Array.isArray(uiObj.speakingOralLog)) {
      const origKeys = Object.keys(uiObj.speakingOralLog);
      const prunedOral = pruneSpeakingOralLogMap(uiObj.speakingOralLog);
      const nextCount = prunedOral ? Object.keys(prunedOral).length : 0;
      if (nextCount !== origKeys.length) {
        if (prunedOral) ensureCopy().speakingOralLog = prunedOral;
        else delete ensureCopy().speakingOralLog;
      }
    }
    if (uiObj.clearedClinicKeys && typeof uiObj.clearedClinicKeys === 'object' && !Array.isArray(uiObj.clearedClinicKeys)) {
      const origKeys = Object.keys(uiObj.clearedClinicKeys);
      const normClinic = mergeClearedClinicKeysMaps(uiObj.clearedClinicKeys, null);
      const nextCount = normClinic ? Object.keys(normClinic).length : 0;
      if (nextCount !== origKeys.length) {
        if (normClinic) ensureCopy().clearedClinicKeys = normClinic;
        else delete ensureCopy().clearedClinicKeys;
      }
    }
    return next;
  }

  function mergeSpeakingOralLogMaps(a, b) {
    const hasObjA = Boolean(a && typeof a === 'object' && !Array.isArray(a));
    const hasObjB = Boolean(b && typeof b === 'object' && !Array.isArray(b));
    if (!hasObjA && !hasObjB) return undefined;
    const out = {};
    const apply = src => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      Object.keys(src).forEach(k => {
        const key = String(k || '').trim();
        if (!key) return;
        const val = src[k];
        if (typeof val === 'number' && isFinite(val)) {
          out[key] = Math.max(Number(out[key]) || 0, Math.max(0, Math.round(val)));
        } else if (val && typeof val === 'object') {
          const prev = (out[key] && typeof out[key] === 'object') ? out[key] : {};
          const prevTs = String(prev.updatedAt || '');
          const nextTs = String(val.updatedAt || '');
          out[key] = nextTs >= prevTs ? { ...prev, ...val } : { ...val, ...prev };
        }
      });
    };
    apply(a);
    apply(b);
    return pruneSpeakingOralLogMap(out);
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

  function mergeSrsTodayTrackObjects(a, b) {
    const ta = (a && typeof a === 'object' && a.date) ? a : null;
    const tb = (b && typeof b === 'object' && b.date) ? b : null;
    const copySingle = (src) => ({
      date: String(src.date),
      creditedNew: Array.isArray(src.creditedNew) ? src.creditedNew.slice() : [],
      creditedReview: Array.isArray(src.creditedReview) ? src.creditedReview.slice() : [],
      creditedAheadReview: Array.isArray(src.creditedAheadReview) ? src.creditedAheadReview.slice() : [],
      untracked: Array.isArray(src.untracked) ? src.untracked.slice() : []
    });
    if (!ta) return tb ? copySingle(tb) : undefined;
    if (!tb) return copySingle(ta);
    if (String(ta.date) !== String(tb.date)) {
      const pick = String(tb.date) >= String(ta.date) ? tb : ta;
      return copySingle(pick);
    }
    const uniq = (x, y) => Array.from(new Set([...(Array.isArray(x) ? x : []), ...(Array.isArray(y) ? y : [])].filter(Boolean)));
    const creditedNew = uniq(ta.creditedNew, tb.creditedNew);
    const creditedNewSet = new Set(creditedNew);
    const creditedReview = uniq(ta.creditedReview, tb.creditedReview).filter(k => !creditedNewSet.has(k));
    const creditedNewOrRevSet = new Set([...creditedNew, ...creditedReview]);
    const creditedAheadReview = uniq(ta.creditedAheadReview, tb.creditedAheadReview).filter(k => !creditedNewOrRevSet.has(k));
    const creditedAll = new Set([...creditedNew, ...creditedReview, ...creditedAheadReview]);
    const untracked = uniq(ta.untracked, tb.untracked).filter(k => !creditedAll.has(k));
    return { date: String(ta.date), creditedNew, creditedReview, creditedAheadReview, untracked };
  }

  function mergeDictHistoryArrays(olderArr, newerArr, maxLen) {
    const cap = Number(maxLen) || 30;
    const ordered = [
      ...(Array.isArray(newerArr) ? newerArr : []),
      ...(Array.isArray(olderArr) ? olderArr : [])
    ];
    if (!ordered.length) return undefined;
    const seen = new Set();
    const out = [];
    for (let i = 0; i < ordered.length; i++) {
      const s = typeof ordered[i] === 'string' ? ordered[i].trim() : '';
      if (!s) continue;
      const lk = s.toLowerCase();
      if (seen.has(lk)) continue;
      seen.add(lk);
      out.push(s);
      if (out.length >= cap) break;
    }
    return out.length ? out : undefined;
  }

  function mergeDictHistoryState(uiA, uiB, maxLen, preferB) {
    const a = (uiA && typeof uiA === 'object') ? uiA : {};
    const b = (uiB && typeof uiB === 'object') ? uiB : {};
    const tsA = normalizeIsoTimestamp(a.dictHistoryUpdatedAt);
    const tsB = normalizeIsoTimestamp(b.dictHistoryUpdatedAt);
    const hasArrA = Array.isArray(a.dictHistory);
    const hasArrB = Array.isArray(b.dictHistory);
    const arrA = hasArrA ? a.dictHistory : [];
    const arrB = hasArrB ? b.dictHistory : [];
    const tsCmp = compareIsoTimestamps(tsB, tsA);

    if (tsB && tsCmp > 0 && hasArrB && arrB.length === 0) {
      return { dictHistory: [], dictHistoryUpdatedAt: tsB };
    }
    if (tsA && tsCmp < 0 && hasArrA && arrA.length === 0) {
      return { dictHistory: [], dictHistoryUpdatedAt: tsA };
    }

    const newerIsB = tsCmp !== 0 ? (tsCmp > 0) : Boolean(preferB);
    const mergedArr = newerIsB
      ? mergeDictHistoryArrays(arrA, arrB, maxLen)
      : mergeDictHistoryArrays(arrB, arrA, maxLen);
    const mergedTs = maxIsoTimestamp(tsA, tsB);
    return {
      dictHistory: mergedArr || ((hasArrA || hasArrB) ? [] : undefined),
      dictHistoryUpdatedAt: mergedTs || undefined
    };
  }

  function mergeImportedPacksArrays(basePacks, newerPacks) {
    const a = Array.isArray(basePacks) ? basePacks : null;
    const b = Array.isArray(newerPacks) ? newerPacks : null;
    if (!a && !b) return null;
    if (!a) return expandPacks(b);
    if (!b) return expandPacks(a);
    const map = new Map();
    const absorb = (list, isNewer) => {
      expandPacks(list).forEach(pk => {
        if (!pk || !pk.id) return;
        const prev = map.get(pk.id);
        if (!prev) {
          map.set(pk.id, { ...pk, items: Array.isArray(pk.items) ? pk.items.map(it => ({ ...it })) : [] });
          return;
        }
        const itemMap = new Map();
        const firstItems = isNewer ? (prev.items || []) : (pk.items || []);
        const secondItems = isNewer ? (pk.items || []) : (prev.items || []);
        firstItems.forEach(it => {
          if (it && it.w) itemMap.set(String(it.w).trim().toLowerCase(), { ...it });
        });
        secondItems.forEach(it => {
          if (!it || !it.w) return;
          const wk = String(it.w).trim().toLowerCase();
          const curIt = itemMap.get(wk);
          itemMap.set(wk, curIt ? { ...curIt, ...it, m: it.m || curIt.m || '', tip: it.tip || curIt.tip || '' } : { ...it });
        });
        const mergedPack = isNewer ? { ...prev, ...pk } : { ...pk, ...prev };
        mergedPack.items = Array.from(itemMap.values());
        map.set(pk.id, mergedPack);
      });
    };
    absorb(a, false);
    absorb(b, true);
    const out = Array.from(map.values());
    return out.length ? out : null;
  }

  function mergeEditedNotesMaps(baseMap, newerMap, olderTs, newerTs) {
    const out = {};
    const b = (baseMap && typeof baseMap === 'object') ? baseMap : {};
    const n = (newerMap && typeof newerMap === 'object') ? newerMap : {};
    const keys = new Set([...Object.keys(b), ...Object.keys(n)]);
    keys.forEach(id => {
      const bv = b[id];
      const nv = n[id];
      if (!bv) { if (nv) out[id] = nv; return; }
      if (!nv) { out[id] = bv; return; }
      const bTs = String((bv && (bv.updatedAt || bv.date)) || olderTs || '');
      const nTs = String((nv && (nv.updatedAt || nv.date)) || newerTs || '');
      out[id] = nTs >= bTs ? nv : bv;
    });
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
          const pTs = String((prev && (prev.updatedAt || prev.date)) || olderTs || '');
          const nTs = String((x && (x.updatedAt || x.date)) || newerTs || '');
          map.set(x.id, (!prev || nTs >= pTs) ? x : prev);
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
      } else if (prev && next) {
        const pTs = String((prev && prev.updatedAt) || olderTs || '');
        const nTs = String((next && next.updatedAt) || newerTs || '');
        mergedEditedKb[k] = nTs >= pTs ? next : prev;
      } else {
        mergedEditedKb[k] = next;
      }
    });

    const newerDelCwSet = new Set();
    (newerLoc.deletedCustomWords || []).forEach(it => {
      const p = parseDeletedCustomEntry(it);
      if (p) newerDelCwSet.add(`${p.mod}::${p.w.toLowerCase()}`);
    });
    const newerActiveCwSet = new Set();
    const newerActiveCustomPackSet = new Set();
    (newerLoc.customWords || []).forEach(cw => {
      if (!cw || !cw.mod || !cw.w) return;
      const sig = `${String(cw.mod).trim()}::${String(cw.w).trim().toLowerCase()}`;
      if (!newerDelCwSet.has(sig)) {
        newerActiveCwSet.add(sig);
        const pfx = MODULE_PREFIX[String(cw.mod).trim()] || 'W';
        newerActiveCustomPackSet.add(`PK-${pfx}-CUSTOM`);
      }
    });

    const cwMap = new Map();
    [...(baseLoc.customWords || []), ...(newerLoc.customWords || [])].forEach(cw => {
      if (!cw || !cw.mod || !cw.w) return;
      const sig = `${String(cw.mod).trim()}::${String(cw.w).trim().toLowerCase()}`;
      if (newerDelCwSet.has(sig) && !newerActiveCwSet.has(sig)) return;
      cwMap.set(sig, cw);
    });

    const delCwMap = new Map();
    [...(baseLoc.deletedCustomWords || []), ...(newerLoc.deletedCustomWords || [])].forEach(it => {
      const p = parseDeletedCustomEntry(it);
      if (p) {
        const sig = `${p.mod}::${p.w.toLowerCase()}`;
        if (!newerActiveCwSet.has(sig)) delCwMap.set(sig, p);
      }
    });

    const newerDelNoteSet = new Set((Array.isArray(newerLoc.deletedNoteIds) ? newerLoc.deletedNoteIds : []).map(String).filter(Boolean));
    const newerActiveNoteIds = new Set();
    (Array.isArray(newerLoc.addedNotes) ? newerLoc.addedNotes : []).forEach(n => {
      if (n && n.id) {
        const nid = String(n.id).trim();
        if (nid && !newerDelNoteSet.has(nid)) newerActiveNoteIds.add(nid);
      }
    });
    Object.keys(newerLoc.editedNotes || {}).forEach(id => {
      const nid = String(id || '').trim();
      if (nid && newerLoc.editedNotes[id] && !newerDelNoteSet.has(nid)) newerActiveNoteIds.add(nid);
    });
    const mergedDeletedNoteIds = mergeStrArr(baseLoc.deletedNoteIds, newerLoc.deletedNoteIds)
      .filter(id => !newerActiveNoteIds.has(String(id).trim()));

    const newerDelKbSet = new Set((Array.isArray(newerLoc.deletedKnowledgeIds) ? newerLoc.deletedKnowledgeIds : []).map(String).filter(Boolean));
    const newerActiveKbIds = new Set();
    const newerDelTipSet = new Set((Array.isArray(newerLoc.deletedTipIds) ? newerLoc.deletedTipIds : []).map(String).filter(Boolean));
    const newerActiveTipIds = new Set();
    const collectNewerKbAndTips = card => {
      if (!card || !card.id) return;
      const kid = String(card.id).trim();
      if (kid && !newerDelKbSet.has(kid)) newerActiveKbIds.add(kid);
      if (card.type === 'tips' && Array.isArray(card.items)) {
        card.items.forEach(it => {
          if (it && it.id) {
            const tid = String(it.id).trim();
            if (tid && !newerDelTipSet.has(tid)) newerActiveTipIds.add(tid);
          }
        });
      }
    };
    (Array.isArray(newerLoc.addedKnowledge) ? newerLoc.addedKnowledge : []).forEach(collectNewerKbAndTips);
    Object.values(newerLoc.editedKnowledge || {}).forEach(collectNewerKbAndTips);
    const mergedDeletedKbIds = mergeStrArr(baseLoc.deletedKnowledgeIds, newerLoc.deletedKnowledgeIds)
      .filter(id => !newerActiveKbIds.has(String(id).trim()));
    const mergedDeletedTipIds = mergeStrArr(baseLoc.deletedTipIds, newerLoc.deletedTipIds)
      .filter(id => !newerActiveTipIds.has(String(id).trim()));
    const mergedClearedPacks = mergeStrArr(baseLoc.clearedCustomPackIds, newerLoc.clearedCustomPackIds)
      .filter(pid => !newerActiveCustomPackSet.has(String(pid).trim()));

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

    const baseMastered = Array.isArray(baseLoc.masteredIds) ? baseLoc.masteredIds.map(String) : null;
    const newerMastered = Array.isArray(newerLoc.masteredIds) ? newerLoc.masteredIds.map(String) : null;
    let mergedMastered = null;
    if (baseMastered && newerMastered) {
      const newerWinsMastered = !olderTs || newerTs >= olderTs;
      mergedMastered = Array.from(new Set(newerWinsMastered ? newerMastered : baseMastered));
    } else if (newerMastered) {
      mergedMastered = Array.from(new Set(newerMastered));
    } else if (baseMastered) {
      mergedMastered = Array.from(new Set(baseMastered));
    }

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
    const mergedSrsTrack = mergeSrsTodayTrackObjects(baseUi.srsTodayTrack, newerUi.srsTodayTrack);
    const mergedTimerMode = (baseUi.trainerTimerMode || newerUi.trainerTimerMode)
      ? { ...(baseUi.trainerTimerMode || {}), ...(newerUi.trainerTimerMode || {}) }
      : undefined;
    const mergedDictState = mergeDictHistoryState(baseUi, newerUi, 30, true);
    const mergedOralLog = mergeSpeakingOralLogMaps(baseUi.speakingOralLog, newerUi.speakingOralLog);
    const mergedClearedClinic = mergeClearedClinicKeysMaps(baseUi.clearedClinicKeys, newerUi.clearedClinicKeys);
    const mergedUi = sanitizeUiMemoryPrefs({
      ...baseUi,
      ...newerUi,
      partLastStudied: { ...(baseUi.partLastStudied || {}), ...(newerUi.partLastStudied || {}) },
      activeDrafts: mergeActiveDraftsMap(baseUi.activeDrafts, newerUi.activeDrafts, olderTs, newerTs)
    });
    if (mergedSrsTrack) mergedUi.srsTodayTrack = mergedSrsTrack;
    if (mergedTimerMode) mergedUi.trainerTimerMode = mergedTimerMode;
    if (mergedDictState.dictHistory !== undefined) mergedUi.dictHistory = mergedDictState.dictHistory;
    else delete mergedUi.dictHistory;
    if (mergedDictState.dictHistoryUpdatedAt) mergedUi.dictHistoryUpdatedAt = mergedDictState.dictHistoryUpdatedAt;
    if (mergedOralLog) mergedUi.speakingOralLog = mergedOralLog;
    if (mergedClearedClinic) mergedUi.clearedClinicKeys = mergedClearedClinic;

    return {
      ...createEmptyLocalState(),
      addedNotes: mergeByIdArr(baseLoc.addedNotes, newerLoc.addedNotes),
      editedNotes: mergeEditedNotesMaps(baseLoc.editedNotes, newerLoc.editedNotes, olderTs, newerTs),
      deletedNoteIds: mergedDeletedNoteIds,
      addedKnowledge: mergeByIdArr(baseLoc.addedKnowledge, newerLoc.addedKnowledge),
      editedKnowledge: mergedEditedKb,
      deletedKnowledgeIds: mergedDeletedKbIds,
      deletedTipIds: mergedDeletedTipIds,
      importedPacks: mergeImportedPacksArrays(baseLoc.importedPacks, newerLoc.importedPacks),
      customWords: Array.from(cwMap.values()),
      deletedCustomWords: Array.from(delCwMap.values()),
      clearedCustomPackIds: mergedClearedPacks,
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
      lastMeaningfulEditAt: maxIsoTimestamp(baseLoc.lastMeaningfulEditAt, newerLoc.lastMeaningfulEditAt),
      dirty: Boolean(baseLoc.dirty || newerLoc.dirty),
      bakedHtmlDirty: Boolean(baseLoc.bakedHtmlDirty || newerLoc.bakedHtmlDirty || baseLoc.dirty || newerLoc.dirty)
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
      const tsCmp = compareIsoTimestamps(bTs, lTs);
      const bShift = Math.max(0, Math.round(Number(bv.dueShiftSec) || 0));
      const lShift = Math.max(0, Math.round(Number(lv.dueShiftSec) || 0));
      const bStudySec = bv._fallbackTs ? 0 : isoToEpochSec(bTs);
      const lStudySec = lv._fallbackTs ? 0 : isoToEpochSec(lTs);
      if (bStudySec < lStudySec) continue;
      if (bStudySec === lStudySec) {
        if (tsCmp < 0) continue;
        const bDueEff = Math.max(bStudySec, bShift);
        const lDueEff = Math.max(lStudySec, lShift);
        if (bDueEff < lDueEff) continue;
      }
      const bWrong = Number(bv.wrong) || 0;
      const lWrong = Number(lv.wrong) || 0;
      if (bWrong < lWrong) continue;
      const bPronWeak = Number(bv.pronWeakCount) || 0;
      const lPronWeak = Number(lv.pronWeakCount) || 0;
      if (bStudySec === lStudySec && tsCmp === 0 && bPronWeak < lPronWeak) continue;
      if (Array.isArray(lv.recentTypos) && lv.recentTypos.length) {
        const bTypos = Array.isArray(bv.recentTypos) ? bv.recentTypos : [];
        if (lv.recentTypos.some(t => t && !bTypos.includes(t))) continue;
      }
      const isStrictlyNewerBaked = (bStudySec > lStudySec) || (bStudySec === lStudySec && tsCmp > 0 && Math.max(bStudySec, bShift) >= Math.max(lStudySec, lShift));
      const coreSame = (
        (Number(bv.level) || 1) === (Number(lv.level) || 1) &&
        String(bv.due || '') === String(lv.due || '') &&
        (Number(bv.streak) || 0) === (Number(lv.streak) || 0) &&
        bWrong === lWrong &&
        bPronWeak === lPronWeak &&
        bShift === lShift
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

  function quarantineCorruptLocalState(rawStr) {
    if (!rawStr || typeof rawStr !== 'string') return;
    _localStorageCorruptOnBoot = true;
    const bakKey = `${STORAGE_KEY}__corrupt_bak`;
    const truncated = rawStr.slice(0, 262144);
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage && typeof sessionStorage.setItem === 'function') {
        sessionStorage.setItem(bakKey, truncated);
      }
    } catch (e) {}
    try {
      localStorage.setItem(bakKey, truncated);
    } catch (e) {}
  }

  (function loadPersistedLocalState() {
    try {
      const curRaw = localStorage.getItem(STORAGE_KEY);
      _hadLocalStorageOnBoot = Boolean(curRaw && curRaw.trim());
      if (!bakedNotebookId) {
        const parsed = parseLocalStateRaw(curRaw || localStorage.getItem(LEGACY_STORAGE_KEY));
        if (parsed) {
          localState = parsed;
          invalidateMergedCache();
          if (pruneRedundantLocalSrs()) saveLocalState({ uiOnly: true, immediate: true });
        } else if (curRaw && curRaw.trim()) {
          quarantineCorruptLocalState(curRaw);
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
          if (curRaw && curRaw.trim() && !curLoc) {
            quarantineCorruptLocalState(curRaw);
          }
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
        if (pruneRedundantLocalSrs()) saveLocalState({ uiOnly: true, immediate: true });
      } else if (curRaw && curRaw.trim()) {
        quarantineCorruptLocalState(curRaw);
      }
    } catch (e) {}
  })();

  // Pre-expand immutable baked baseData.meta.srs once at startup & sync initial pack/SRS snapshots
  if (baseData && baseData.meta && baseData.meta.srs && typeof baseData.meta.srs === 'object') {
    getExpandedBakedSrs(baseData.meta.srs, String(baseData.meta.stateUpdatedAt || baseData.meta.lastUpdated || ''));
  }
  syncPacksRevSnapshot(localState);
  if (localState && localState.srs) {
    compactLocalSrsMapIncremental(localState.srs, false);
  }
  _lastMasteredRef = localState ? localState.masteredIds : null;
  _lastStudyPlanRef = localState ? localState.studyPlan : null;
  _lastStudyPlanFp = computeStudyPlanFingerprint(localState ? localState.studyPlan : null);
  _lastMockHistoryLen = (localState && Array.isArray(localState.mockHistory)) ? localState.mockHistory.length : 0;
  _lastMockHistoryFp = computeMockHistoryFingerprint(localState ? localState.mockHistory : null);
  _lastMockIdFpMap = buildMockIdFpMap(localState ? localState.mockHistory : null);

  function showQuotaBanner(errMsg, mirroredToIdb) {
    storageQuotaExceeded = true;
    const banner = document.getElementById('quota-banner');
    const msgEl = document.getElementById('quota-banner-msg');
    if (banner) banner.style.display = 'flex';
    if (msgEl && errMsg) {
      msgEl.textContent = mirroredToIdb
        ? `浏览器 localStorage 写入失败（${errMsg}），已自动降级镜像保存到 IndexedDB 兜底。建议点击右侧「🧹 清理旧缓存 Key」释放配额，或立即导出离线 HTML / JSON！`
        : `浏览器 localStorage 写入失败（${errMsg}）。最新修改目前暂存在内存与 IndexedDB 兜底中，请立即点击右侧「立即导出 HTML」「备份 JSON」或「清理旧缓存 Key」！`;
    }
  }

  function hideQuotaBanner() {
    storageQuotaExceeded = false;
    const banner = document.getElementById('quota-banner');
    if (banner) banner.style.display = 'none';
  }

  function scheduleIdbStateMirror(snapshotObj, immediate) {
    if (typeof indexedDB === 'undefined') return;
    _idbMirrorPendingObj = snapshotObj;
    const runMirror = () => {
      _idbMirrorTimer = null;
      const toWrite = _idbMirrorPendingObj;
      _idbMirrorPendingObj = null;
      if (!toWrite || typeof speakingAudioDb === 'undefined' || !speakingAudioDb || typeof speakingAudioDb.saveStateBackup !== 'function') return;
      try {
        speakingAudioDb.saveStateBackup(STORAGE_KEY, toWrite);
      } catch (e) {}
    };
    if (immediate) {
      if (_idbMirrorTimer !== null) {
        clearTimeout(_idbMirrorTimer);
        _idbMirrorTimer = null;
      }
      runMirror();
      return;
    }
    if (_idbMirrorTimer !== null) clearTimeout(_idbMirrorTimer);
    _idbMirrorTimer = setTimeout(runMirror, 350);
  }

  function flushPendingIdbMirror() {
    if (_idbMirrorPendingObj) {
      scheduleIdbStateMirror(_idbMirrorPendingObj, true);
    }
  }

  function cleanLegacyStorageKeys(opts) {
    const silent = Boolean(opts && opts.silent);
    const removedKeys = [];
    let freedBytes = 0;
    try {
      const candidates = new Set([LEGACY_STORAGE_KEY]);
      if (bakedNotebookId && PROFILE_V2_KEY !== STORAGE_KEY) {
        candidates.add(PROFILE_V2_KEY);
      }
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k === STORAGE_KEY) continue;
        if (k.startsWith('ielts_folio_state_v1_')) {
          candidates.add(k);
        }
      }
      candidates.forEach(k => {
        if (!k || k === STORAGE_KEY) return;
        const val = localStorage.getItem(k);
        if (val !== null) {
          freedBytes += (k.length + val.length) * 2;
          localStorage.removeItem(k);
          removedKeys.push(k);
        }
      });
    } catch (e) {}
    const savedOk = saveLocalState({ uiOnly: true, immediate: true });
    if (!silent && typeof refreshSettingsStorageInfo === 'function') {
      try { refreshSettingsStorageInfo(); } catch (e) {}
    }
    const kbStr = (freedBytes / 1024).toFixed(1);
    if (!silent && typeof showToast === 'function') {
      if (removedKeys.length > 0) {
        showToast(`已清理 ${removedKeys.length} 个旧版缓存 Key，释放 ${kbStr} KB${savedOk ? '（本地存储已恢复正常）' : ''}`);
      } else {
        showToast('未发现可清理的旧版缓存 Key（当前缓存已是最简状态）');
      }
    }
    return { removedKeys, freedBytes, savedOk };
  }
  if (typeof window !== 'undefined') window.cleanLegacyStorageKeys = cleanLegacyStorageKeys;

  function _writeLocalStateSync(opts) {
    const hadPendingDraft = _draftSavePending;
    if (_draftSaveTimer !== null) {
      clearTimeout(_draftSaveTimer);
      _draftSaveTimer = null;
    }
    _draftSavePending = false;
    const effectiveOpts = hadPendingDraft
      ? { ...(opts && typeof opts === 'object' ? opts : {}), uiOnly: false }
      : opts;
    checkAndBumpPacksRevFromLocalState(localState);
    invalidateMergedCache();
    const trackDirty = !_applyingRemoteStorage && !(effectiveOpts && effectiveOpts.uiOnly);
    if (trackDirty) {
      if (localState.masteredIds !== _lastMasteredRef) {
        markDirtyMastered();
        _lastMasteredRef = localState.masteredIds;
      }
      const curPlanFp = computeStudyPlanFingerprint(localState.studyPlan);
      if (localState.studyPlan !== _lastStudyPlanRef || curPlanFp !== _lastStudyPlanFp) {
        if (localState.studyPlan && typeof localState.studyPlan === 'object') {
          const prevLocalPlanTs = (_lastStudyPlanRef && typeof _lastStudyPlanRef === 'object') ? _lastStudyPlanRef.updatedAt : '';
          const curLocalPlanTs = localState.studyPlan.updatedAt || '';
          const basePlanTs = (baseData && baseData.meta && baseData.meta.studyPlan && baseData.meta.studyPlan.updatedAt) || '';
          const prevMaxSec = Math.max(isoToEpochSec(prevLocalPlanTs), isoToEpochSec(basePlanTs));
          const curPlanSec = isoToEpochSec(curLocalPlanTs);
          const nowSec = Math.floor(Date.now() / 1000);
          const stampedPlanTs = (curPlanSec > prevMaxSec && curPlanSec >= nowSec)
            ? curLocalPlanTs
            : nextMonotonicIso(prevLocalPlanTs, curLocalPlanTs, basePlanTs);
          localState.studyPlan = { ...localState.studyPlan, updatedAt: stampedPlanTs };
        }
        markDirtyStudyPlan();
        _lastStudyPlanRef = localState.studyPlan;
        _lastStudyPlanFp = curPlanFp;
      }
      const curMockLen = Array.isArray(localState.mockHistory) ? localState.mockHistory.length : 0;
      const curMockFp = computeMockHistoryFingerprint(localState.mockHistory);
      if (curMockLen !== _lastMockHistoryLen || curMockFp !== _lastMockHistoryFp) {
        const curMockMap = buildMockIdFpMap(localState.mockHistory);
        let foundDirtyId = false;
        curMockMap.forEach((fp, id) => {
          if (_lastMockIdFpMap.get(id) !== fp) {
            markDirtyMockId(id);
            foundDirtyId = true;
          }
        });
        if (!foundDirtyId) {
          markDirtyMockHistory();
        }
        _lastMockHistoryLen = curMockLen;
        _lastMockHistoryFp = curMockFp;
        _lastMockIdFpMap = curMockMap;
      }
    } else if (_applyingRemoteStorage) {
      _lastMasteredRef = localState.masteredIds;
      _lastStudyPlanRef = localState.studyPlan;
      _lastStudyPlanFp = computeStudyPlanFingerprint(localState.studyPlan);
      _lastMockHistoryLen = Array.isArray(localState.mockHistory) ? localState.mockHistory.length : 0;
      _lastMockHistoryFp = computeMockHistoryFingerprint(localState.mockHistory);
      _lastMockIdFpMap = buildMockIdFpMap(localState.mockHistory);
    }
    const toStore = {
      ...localState,
      srs: localState.srs ? compactLocalSrsMapIncremental(localState.srs, trackDirty) : null,
      importedPacks: Array.isArray(localState.importedPacks) ? getCompressedImportedPacksCached(localState.importedPacks) : null
    };
    let ok = false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
      ok = true;
      if (storageQuotaExceeded) hideQuotaBanner();
      scheduleIdbStateMirror(toStore, false);
    } catch (e) {
      const name = (e && e.name) ? e.name : 'StorageError';
      scheduleIdbStateMirror(toStore, true);
      showQuotaBanner(name, typeof indexedDB !== 'undefined');
      ok = false;
    }
    if (!_applyingRemoteStorage && typeof notifyLanSyncLocalChange === 'function') {
      notifyLanSyncLocalChange(effectiveOpts);
    }
    return ok;
  }

  function flushPendingUiSave() {
    if (_uiSaveTimer !== null) {
      clearTimeout(_uiSaveTimer);
      _uiSaveTimer = null;
    }
    if (_uiSavePending) {
      const runOpts = _uiSavePendingOpts || { uiOnly: true };
      _uiSavePending = false;
      _uiSavePendingOpts = null;
      return _writeLocalStateSync({ ...runOpts, immediate: true });
    }
    return true;
  }

  function saveLocalState(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (o.uiOnly && !o.immediate && !_applyingRemoteStorage && typeof setTimeout === 'function') {
      checkAndBumpPacksRevFromLocalState(localState);
      invalidateMergedCache();
      _uiSavePending = true;
      _uiSavePendingOpts = o;
      if (_uiSaveTimer !== null) clearTimeout(_uiSaveTimer);
      _uiSaveTimer = setTimeout(() => {
        _uiSaveTimer = null;
        if (_uiSavePending) {
          const runOpts = _uiSavePendingOpts || { uiOnly: true };
          _uiSavePending = false;
          _uiSavePendingOpts = null;
          _writeLocalStateSync({ ...runOpts, immediate: true });
        }
      }, 150);
      return true;
    }
    if (_uiSaveTimer !== null) {
      clearTimeout(_uiSaveTimer);
      _uiSaveTimer = null;
    }
    _uiSavePending = false;
    _uiSavePendingOpts = null;
    return _writeLocalStateSync(o);
  }
  if (typeof window !== 'undefined') window.flushPendingUiSave = flushPendingUiSave;

  function safeRenderAfterRemoteMerge() {
    const ae = typeof document !== 'undefined' ? document.activeElement : null;
    const aeTag = ae && ae.tagName ? ae.tagName.toUpperCase() : '';
    const isTyping = aeTag === 'INPUT' || aeTag === 'TEXTAREA' || aeTag === 'SELECT' || Boolean(ae && ae.isContentEditable);
    const inExam = Boolean(
      (typeof examState !== 'undefined' && examState && examState.active) ||
      (typeof document !== 'undefined' && document.getElementById('cd-exam-overlay'))
    );
    if (!isTyping && !inExam && typeof renderAll === 'function') {
      renderAll();
    } else if (typeof renderSidebar === 'function') {
      renderSidebar(getMergedData());
    }
  }

  function _quickExpandedSrsSig(srsMap) {
    if (!srsMap || typeof srsMap !== 'object') return '';
    const keys = Object.keys(srsMap).sort();
    const parts = new Array(keys.length);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = srsMap[k];
      parts[i] = (v && typeof v === 'object')
        ? `${k}:${v.level || 0}|${v.due || ''}|${v.streak || 0}|${v.wrong || 0}|${v.updatedAt || v.updated || ''}|${v.dueShiftSec || ''}`
        : k;
    }
    return parts.join(';');
  }

  function applyCrossTabStorageEvent(ev) {
    if (!ev || ev.key !== STORAGE_KEY || !ev.newValue || _applyingRemoteStorage) return;
    const remoteLoc = parseLocalStateRaw(ev.newValue);
    if (!remoteLoc) return;
    const localTs = String((localState && localState.stateUpdatedAt) || '');
    const remoteTs = String(remoteLoc.stateUpdatedAt || '');
    const preMerged = getMergedData();
    const prePlanFp = computeStudyPlanFingerprint(preMerged && preMerged.studyPlan);
    const prePlanTs = String((preMerged && preMerged.studyPlan && preMerged.studyPlan.updatedAt) || '');
    const preSrsSig = _quickExpandedSrsSig(preMerged && preMerged.srs);
    _applyingRemoteStorage = true;
    try {
      localState = remoteTs >= localTs
        ? mergeTwoLocalStates(localState, remoteLoc)
        : mergeTwoLocalStates(remoteLoc, localState);
      resetCompactedSrsCache();
      checkAndBumpPacksRevFromLocalState(localState);
      invalidateMergedCache();
      const postMerged = getMergedData();
      const postPlanFp = computeStudyPlanFingerprint(postMerged && postMerged.studyPlan);
      const postPlanTs = String((postMerged && postMerged.studyPlan && postMerged.studyPlan.updatedAt) || '');
      const postSrsSig = _quickExpandedSrsSig(postMerged && postMerged.srs);
      const touchedPlanOrSrs = Boolean(
        prePlanFp !== postPlanFp ||
        prePlanTs !== postPlanTs ||
        preSrsSig !== postSrsSig
      );
      updateDirtyBadge();
      if (touchedPlanOrSrs && typeof window !== 'undefined' && typeof window.__reinitActiveDueTrainers === 'function') {
        try { window.__reinitActiveDueTrainers(); } catch (_reinitErr) {}
      }
      safeRenderAfterRemoteMerge();
    } catch (e) {
    } finally {
      _applyingRemoteStorage = false;
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', applyCrossTabStorageEvent);
  }

  function updateDirtyBadge() {
    if (typeof document === 'undefined') return;
    const badge = document.getElementById('dirty-badge');
    const miniDot = document.getElementById('mini-dirty-dot');
    const btn = document.getElementById('btn-export-html');
    const labelEl = document.getElementById('btn-export-html-label');

    let isOnlineSynced = false;
    let hasUnsyncedToServer = false;
    try {
      isOnlineSynced = Boolean(
        lanSyncState &&
        lanSyncState.online &&
        lanSyncState.authenticated &&
        lanSyncState.status !== 'auth_required' &&
        !lanSyncState.staticWeb
      );
      hasUnsyncedToServer = Boolean(
        lanSyncState && (
          lanSyncState.hasUnsyncedLocal ||
          lanSyncState.pendingContentSync ||
          hasAnyDirtyTrackedChanges()
        )
      );
    } catch (_tdz) {
      isOnlineSynced = false;
      hasUnsyncedToServer = false;
    }

    const isDirty = isOnlineSynced
      ? hasUnsyncedToServer
      : Boolean(localState.dirty || localState.bakedHtmlDirty);
    if (badge) {
      badge.textContent = isOnlineSynced ? '待同步' : '待固化';
      badge.style.display = isDirty ? 'inline-flex' : 'none';
    }
    if (miniDot) miniDot.style.display = isDirty ? 'block' : 'none';
    if (btn) {
      btn.classList.toggle('has-dirty', isDirty);
      btn.title = isOnlineSynced
        ? (isDirty
          ? '有最新学习变更等待回传电脑；也可点击另存单文件离线 HTML 副本'
          : '实时进度已自动同步落盘；点击可随时另存一份单文件离线 HTML 便携副本')
        : '将新增笔记、自定义词条、随手技巧、压缩 SRS 与掌握状态重新打包为单文件离线 HTML';
    }
    if (labelEl) {
      labelEl.textContent = (isOnlineSynced && !isDirty) ? '导出离线本' : '保存离线本';
    }
  }

  function markDirty(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const nowIso = getNowIso();
    localState.dirty = true;
    localState.bakedHtmlDirty = true;
    localState.stateUpdatedAt = nowIso;
    localState.lastMeaningfulEditAt = maxIsoTimestamp(localState.lastMeaningfulEditAt, nowIso);
    saveLocalState({ ...o, meaningful: true });
    updateDirtyBadge();
  }

  function clearLocalDirtyAfterConfirmedSync() {
    if (!localState || !localState.dirty) return false;
    localState.dirty = false;
    const prevApplying = _applyingRemoteStorage;
    _applyingRemoteStorage = true;
    try {
      saveLocalState({ uiOnly: true, localViewPrefOnly: true, immediate: true });
    } finally {
      _applyingRemoteStorage = prevApplying;
    }
    updateDirtyBadge();
    return true;
  }

  // =========================================================================
  // Field-Level Timestamp Merge Engine (file:// safe, zero stale rollback)
  // =========================================================================
  function entryTs(obj, fallbackTs) {
    if (!obj || typeof obj !== 'object') return fallbackTs || '';
    return String(obj.updatedAt || obj.ts || obj.lastReviewed || obj.updated || fallbackTs || '');
  }

  function compareIsoTimestamps(a, b) {
    const sa = String(a || '').trim();
    const sb = String(b || '').trim();
    if (sa === sb) return 0;
    if (!sa) return -1;
    if (!sb) return 1;
    const ma = Date.parse(sa);
    const mb = Date.parse(sb);
    if (isFinite(ma) && isFinite(mb)) {
      if (ma !== mb) return ma > mb ? 1 : -1;
      return 0;
    }
    return sa > sb ? 1 : -1;
  }

  function cloneSrsRec(rec) {
    const copy = { ...rec };
    if (rec && rec._fallbackTs) {
      Object.defineProperty(copy, '_fallbackTs', { value: true, enumerable: false, configurable: true });
    }
    return copy;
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
        out[k] = cloneSrsRec(bv);
        continue;
      }
      const lEntryTs = entryTs(lv, localTs);
      const bEntryTs = entryTs(bv, bakedTs);
      const entryCmp = compareIsoTimestamps(lEntryTs, bEntryTs);
      const lStudySec = lv._fallbackTs ? 0 : isoToEpochSec(lEntryTs);
      const bStudySec = bv._fallbackTs ? 0 : isoToEpochSec(bEntryTs);
      let useLocal;
      if (lStudySec !== bStudySec) {
        useLocal = lStudySec > bStudySec;
      } else if (entryCmp !== 0) {
        useLocal = entryCmp > 0;
      } else {
        useLocal = !bakedTs || !localTs ? true : compareIsoTimestamps(localTs, bakedTs) >= 0;
      }
      const winner = useLocal ? cloneSrsRec(lv) : cloneSrsRec(bv);
      const loser = useLocal ? bv : lv;

      // Decouple due-date shift freshness (dueShiftSec) from real study updatedAt ONLY within the SAME
      // study generation (lStudySec === bStudySec). Across study generations (lStudySec !== bStudySec),
      // NEVER let an older-generation loser's dueShiftSec clobber the newer study-state winner's due!
      const lShiftSec = Math.max(0, Math.round(Number(lv.dueShiftSec) || 0));
      const bShiftSec = Math.max(0, Math.round(Number(bv.dueShiftSec) || 0));
      if (lShiftSec > 0 || bShiftSec > 0) {
        if (lStudySec !== bStudySec) {
          const winStudySec = useLocal ? lStudySec : bStudySec;
          const winShiftSec = useLocal ? lShiftSec : bShiftSec;
          if (winShiftSec > 0 && winShiftSec >= winStudySec) {
            winner.dueShiftSec = winShiftSec;
          } else {
            delete winner.dueShiftSec;
          }
        } else {
          const lDueEff = Math.max(lStudySec, lShiftSec);
          const bDueEff = Math.max(bStudySec, bShiftSec);
          if (lDueEff !== bDueEff) {
            const dueUseLocal = lDueEff > bDueEff;
            const dueWinner = dueUseLocal ? lv : bv;
            const dueWinStudySec = dueUseLocal ? lStudySec : bStudySec;
            const dueWinShiftSec = dueUseLocal ? lShiftSec : bShiftSec;
            winner.due = dueWinner.due;
            if (dueWinShiftSec > 0 && dueWinShiftSec >= dueWinStudySec) {
              winner.dueShiftSec = dueWinShiftSec;
            } else {
              delete winner.dueShiftSec;
            }
          } else {
            const wShift = Math.max(0, Math.round(Number(winner.dueShiftSec) || 0));
            const winStudySec = useLocal ? lStudySec : bStudySec;
            if (wShift > 0 && wShift >= winStudySec) winner.dueShiftSec = wShift;
            else delete winner.dueShiftSec;
          }
        }
      } else {
        delete winner.dueShiftSec;
      }

      const typos = [];
      [winner.recentTypos, loser.recentTypos].forEach(arr => {
        if (Array.isArray(arr)) arr.forEach(t => { if (t && !typos.includes(t)) typos.push(t); });
      });
      if (typos.length) winner.recentTypos = typos.slice(0, 3);
      winner.wrong = Math.max(Number(bv.wrong) || 0, Number(lv.wrong) || 0);
      // V26.6 Clinic Graduation Sync: strictly newer study updatedAt wins for pronWeakCount (so clearing to 0 propagates!);
      // keep monotonic max() ONLY when study timestamps tie.
      const studyDiffers = (lStudySec !== bStudySec) || (entryCmp !== 0);
      const mergedPronWeak = studyDiffers
        ? Math.max(0, Math.round(Number(winner.pronWeakCount) || 0))
        : Math.max(Number(bv.pronWeakCount) || 0, Number(lv.pronWeakCount) || 0);
      if (mergedPronWeak > 0) winner.pronWeakCount = mergedPronWeak;
      else delete winner.pronWeakCount;
      out[k] = winner;
    }
    for (let i = 0; i < lKeys.length; i++) {
      const k = lKeys[i];
      if (!Object.prototype.hasOwnProperty.call(b, k)) {
        out[k] = cloneSrsRec(l[k]);
      }
    }
    return out;
  }

  function mergeStudyPlanObjects(olderPlan, newerPlan) {
    if (!newerPlan || typeof newerPlan !== 'object') return olderPlan && typeof olderPlan === 'object' ? { ...olderPlan } : null;
    if (!olderPlan || typeof olderPlan !== 'object') return { ...newerPlan };
    const oldTs = String(olderPlan.updatedAt || '').trim();
    const newTs = String(newerPlan.updatedAt || '').trim();
    const tsCmp = (oldTs || newTs) ? compareIsoTimestamps(newTs, oldTs) : 0;
    let oldP = olderPlan;
    let newP = newerPlan;
    if (tsCmp < 0) {
      oldP = newerPlan;
      newP = olderPlan;
    }
    const hasStrictWinner = tsCmp !== 0;
    const out = { ...oldP, ...newP };
    const sameExam = String(newP.examDate || '').trim() === String(oldP.examDate || '').trim();
    if (!String(out.planStartDate || '').trim() && oldP.planStartDate && sameExam) {
      out.planStartDate = oldP.planStartDate;
    }
    const sameWindow = sameExam && String(out.planStartDate || '').trim() === String(oldP.planStartDate || '').trim();
    if ((!out.baselineTouched || !Object.keys(out.baselineTouched).length) && oldP.baselineTouched && sameWindow) {
      out.baselineTouched = JSON.parse(JSON.stringify(oldP.baselineTouched));
    }
    if (hasStrictWinner) {
      if (newP.stageOverrides && typeof newP.stageOverrides === 'object') {
        out.stageOverrides = { ...newP.stageOverrides };
      } else if (oldP.stageOverrides || Object.prototype.hasOwnProperty.call(newP, 'stageOverrides')) {
        out.stageOverrides = {};
      }
    } else if (oldP.stageOverrides || newP.stageOverrides) {
      out.stageOverrides = { ...(oldP.stageOverrides || {}), ...(newP.stageOverrides || {}) };
    }
    if (oldP.moduleStages || newP.moduleStages) {
      const mergedMs = {};
      MODULE_ORDER.forEach(m => {
        const nv = newP.moduleStages && newP.moduleStages[m];
        const ov = oldP.moduleStages && oldP.moduleStages[m];
        const chosen = (typeof nv === 'string' && VALID_CAP_STAGES_SET.has(nv))
          ? nv
          : ((typeof ov === 'string' && VALID_CAP_STAGES_SET.has(ov)) ? ov : 'auto');
        mergedMs[m] = chosen;
      });
      out.moduleStages = mergedMs;
    }
    const sameScope = String(newP.vocabScope || '') === String(oldP.vocabScope || '');
    if (hasStrictWinner) {
      if (newP.scopeOverrides && typeof newP.scopeOverrides === 'object') {
        out.scopeOverrides = { ...newP.scopeOverrides };
      } else {
        out.scopeOverrides = {};
      }
    } else if (newP.scopeOverrides && typeof newP.scopeOverrides === 'object') {
      out.scopeOverrides = (sameScope && oldP.scopeOverrides && typeof oldP.scopeOverrides === 'object')
        ? { ...oldP.scopeOverrides, ...newP.scopeOverrides }
        : { ...newP.scopeOverrides };
    } else if (newP.scopeOverrides === undefined && sameScope && oldP.scopeOverrides && typeof oldP.scopeOverrides === 'object') {
      out.scopeOverrides = { ...oldP.scopeOverrides };
    } else {
      out.scopeOverrides = {};
    }
    if (!out.aheadStrategy && oldP.aheadStrategy) {
      out.aheadStrategy = oldP.aheadStrategy;
    }
    if (out.dailyReviewCap === undefined && oldP.dailyReviewCap !== undefined) {
      out.dailyReviewCap = oldP.dailyReviewCap;
    }
    if (newP.dayOverrides && typeof newP.dayOverrides === 'object') {
      out.dayOverrides = typeof normalizeDayOverrides === 'function'
        ? normalizeDayOverrides(newP.dayOverrides)
        : { ...newP.dayOverrides };
    } else if (newP.dayOverrides === undefined && oldP.dayOverrides && typeof oldP.dayOverrides === 'object') {
      out.dayOverrides = typeof normalizeDayOverrides === 'function'
        ? normalizeDayOverrides(oldP.dayOverrides)
        : { ...oldP.dayOverrides };
    } else {
      out.dayOverrides = {};
    }
    if (newP.weekendNewPace === 'mock' || newP.weekendNewPace === 'uniform') {
      out.weekendNewPace = newP.weekendNewPace;
    } else if (oldP.weekendNewPace === 'mock' || oldP.weekendNewPace === 'uniform') {
      out.weekendNewPace = oldP.weekendNewPace;
    }
    if (oldTs || newTs) {
      out.updatedAt = maxIsoTimestamp(oldTs, newTs);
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
    const hasGranular = Boolean(src.byModNew || src.byModReview || src.byModAheadReview || src.byModExam || src.byModNote);
    if (hasGranular) {
      entry.byModNew = normalizeModCountMap(src.byModNew);
      entry.byModReview = normalizeModCountMap(src.byModReview);
      entry.byModExam = normalizeModCountMap(src.byModExam);
      entry.byModNote = normalizeModCountMap(src.byModNote);
    }
    if (src.byModAheadReview && typeof src.byModAheadReview === 'object') {
      entry.byModAheadReview = normalizeModCountMap(src.byModAheadReview);
    }
    if (src.byModOral && typeof src.byModOral === 'object') {
      entry.byModOral = normalizeModCountMap(src.byModOral);
    }
    if (src.byModOralWord && typeof src.byModOralWord === 'object') {
      entry.byModOralWord = normalizeModCountMap(src.byModOralWord);
    }
    if (src.byModOralSent && typeof src.byModOralSent === 'object') {
      entry.byModOralSent = normalizeModCountMap(src.byModOralSent);
    }
    const st = normalizeStartTargetsMap(src.startTargets);
    if (st) entry.startTargets = st;
    const stUpdAt = normalizeIsoTimestamp(src.startTargetsUpdatedAt);
    if (stUpdAt) entry.startTargetsUpdatedAt = stUpdAt;
    const updAt = normalizeIsoTimestamp(src.updatedAt);
    if (updAt) entry.updatedAt = updAt;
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
        bv.byModNew || bv.byModReview || bv.byModAheadReview || bv.byModExam || bv.byModNote ||
        lv.byModNew || lv.byModReview || lv.byModAheadReview || lv.byModExam || lv.byModNote
      );
      if (anyGranular) {
        merged.byModNew = mergeMapMax(bv.byModNew, lv.byModNew);
        merged.byModReview = mergeMapMax(bv.byModReview, lv.byModReview);
        merged.byModExam = mergeMapMax(bv.byModExam, lv.byModExam);
        merged.byModNote = mergeMapMax(bv.byModNote, lv.byModNote);
        if (bv.byModAheadReview || lv.byModAheadReview) {
          merged.byModAheadReview = mergeMapMax(bv.byModAheadReview, lv.byModAheadReview);
        }
        MODULE_ORDER.forEach(m => {
          const granMin = (merged.byModNew[m] || 0) +
            (merged.byModReview[m] || 0) +
            ((merged.byModAheadReview && merged.byModAheadReview[m]) || 0);
          if (merged.byMod[m] < granMin) merged.byMod[m] = granMin;
        });
      }
      if (bv.byModOral || lv.byModOral) {
        merged.byModOral = mergeMapMax(bv.byModOral, lv.byModOral);
      }
      if (bv.byModOralWord || lv.byModOralWord) {
        merged.byModOralWord = mergeMapMax(bv.byModOralWord, lv.byModOralWord);
      }
      if (bv.byModOralSent || lv.byModOralSent) {
        merged.byModOralSent = mergeMapMax(bv.byModOralSent, lv.byModOralSent);
      }
      const mergedUpdAt = maxIsoTimestamp(bv.updatedAt, lv.updatedAt);
      if (mergedUpdAt) merged.updatedAt = mergedUpdAt;

      const bStTs = normalizeIsoTimestamp(bv.startTargetsUpdatedAt);
      const lStTs = normalizeIsoTimestamp(lv.startTargetsUpdatedAt);
      if (bStTs || lStTs) {
        const stCmp = compareIsoTimestamps(lStTs, bStTs);
        if (stCmp > 0) {
          if (lv.startTargets) merged.startTargets = { ...lv.startTargets };
          merged.startTargetsUpdatedAt = lStTs;
        } else if (stCmp < 0) {
          if (bv.startTargets) merged.startTargets = { ...bv.startTargets };
          merged.startTargetsUpdatedAt = bStTs;
        } else {
          merged.startTargetsUpdatedAt = lStTs || bStTs;
          if (preferLocalTargets) {
            if (lv.startTargets) merged.startTargets = { ...lv.startTargets };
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
        }
      } else if (preferLocalTargets && lv.startTargets) {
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
    if (out.examinerFeedbackBySlot && typeof out.examinerFeedbackBySlot === 'object' && !Array.isArray(out.examinerFeedbackBySlot)) {
      const cleanBySlot = {};
      Object.keys(out.examinerFeedbackBySlot).forEach(sk => {
        const key = String(sk || '').trim();
        const val = out.examinerFeedbackBySlot[sk];
        if (key && val && typeof val === 'object' && !Array.isArray(val)) {
          cleanBySlot[key] = { ...val };
        }
      });
      if (Object.keys(cleanBySlot).length > 0) out.examinerFeedbackBySlot = cleanBySlot;
      else delete out.examinerFeedbackBySlot;
    } else if (Object.prototype.hasOwnProperty.call(out, 'examinerFeedbackBySlot')) {
      delete out.examinerFeedbackBySlot;
    }
    return out;
  }

  function mergeExaminerFeedbackPair(bFb, lFb, bFallbackTs, lFallbackTs, allowCrossFieldCopy) {
    if (!bFb && !lFb) return null;
    if (!bFb) return { ...lFb };
    if (!lFb) return { ...bFb };
    const bTs = String(bFb.importedAt || bFb.updatedAt || bFallbackTs || '');
    const lTs = String(lFb.importedAt || lFb.updatedAt || lFallbackTs || '');
    const pickLocal = lTs >= bTs;
    const fbWin = pickLocal ? { ...lFb } : { ...bFb };
    const fbLose = pickLocal ? bFb : lFb;
    const sameSlot = allowCrossFieldCopy || !fbWin.slotKey || !fbLose.slotKey || fbWin.slotKey === fbLose.slotKey;
    if (sameSlot && fbLose && typeof fbLose === 'object') {
      if (!fbWin.upgradedAnswer && fbLose.upgradedAnswer) fbWin.upgradedAnswer = fbLose.upgradedAnswer;
      if (!fbWin.verbatimTranscript && fbLose.verbatimTranscript) fbWin.verbatimTranscript = fbLose.verbatimTranscript;
      if ((!Array.isArray(fbWin.questionBreakdown) || !fbWin.questionBreakdown.length) && Array.isArray(fbLose.questionBreakdown) && fbLose.questionBreakdown.length) {
        fbWin.questionBreakdown = fbLose.questionBreakdown.map(item => (item && typeof item === 'object' ? { ...item } : item));
      }
      if ((!Array.isArray(fbWin.pronunciationFixes) || !fbWin.pronunciationFixes.length) && Array.isArray(fbLose.pronunciationFixes) && fbLose.pronunciationFixes.length) {
        fbWin.pronunciationFixes = fbLose.pronunciationFixes.map(item => (item && typeof item === 'object' ? { ...item } : item));
      }
    }
    return fbWin;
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
          if (!Object.prototype.hasOwnProperty.call(attWin, 'transcript') && attLose.transcript) attWin.transcript = attLose.transcript;
          if (!Object.prototype.hasOwnProperty.call(attWin, 'localDiag') && attLose.localDiag) attWin.localDiag = { ...attLose.localDiag };
          if (attLose.questionAttempts && typeof attLose.questionAttempts === 'object') {
            attWin.questionAttempts = {
              ...attLose.questionAttempts,
              ...(attWin.questionAttempts && typeof attWin.questionAttempts === 'object' ? attWin.questionAttempts : {})
            };
          }
          // Merge clearedSlots (supports both timestamp map { slotKey: isoTs } and legacy string array)
          const rawWinCs = attWin.clearedSlots;
          const rawLoseCs = attLose.clearedSlots;
          const isMapCs = (rawWinCs && typeof rawWinCs === 'object' && !Array.isArray(rawWinCs)) ||
            (rawLoseCs && typeof rawLoseCs === 'object' && !Array.isArray(rawLoseCs));
          if (isMapCs) {
            const winCsTs = String(attWin.ts || (pickLocalAtt ? entryTs(lv, localTs) : entryTs(bv, bakedTs)) || '');
            const loseCsTs = String(attLose.ts || (pickLocalAtt ? entryTs(bv, bakedTs) : entryTs(lv, localTs)) || '');
            const mergedCs = {};
            const ingestCs = (src, fbTs) => {
              if (!src) return;
              if (Array.isArray(src)) {
                src.forEach(sk => {
                  const key = String(sk || '').trim();
                  if (key) mergedCs[key] = maxIsoTimestamp(mergedCs[key], fbTs);
                });
              } else if (typeof src === 'object') {
                Object.keys(src).forEach(sk => {
                  const key = String(sk || '').trim();
                  if (key) mergedCs[key] = maxIsoTimestamp(mergedCs[key], String(src[sk] || fbTs || ''));
                });
              }
            };
            ingestCs(rawLoseCs, loseCsTs);
            ingestCs(rawWinCs, winCsTs);
            attWin.clearedSlots = mergedCs;
            if (attWin.questionAttempts && typeof attWin.questionAttempts === 'object') {
              Object.keys(mergedCs).forEach(sk => {
                const qa = attWin.questionAttempts[sk];
                if (!qa) return;
                const qaTs = String((qa && qa.ts) || loseCsTs || '');
                const clrTs = String(mergedCs[sk] || '');
                if (!qaTs || (clrTs && compareIsoTimestamps(clrTs, qaTs) >= 0)) {
                  delete attWin.questionAttempts[sk];
                }
              });
            }
          } else if (Array.isArray(rawWinCs) && attWin.questionAttempts && typeof attWin.questionAttempts === 'object') {
            rawWinCs.forEach(sk => { delete attWin.questionAttempts[sk]; });
          }
        }
        winner.lastAttempt = attWin;
      }

      // Keep latest examinerFeedback by timestamp (preserving upgradedAnswer & verbatimTranscript when same slot)
      if (bv.examinerFeedback || lv.examinerFeedback) {
        winner.examinerFeedback = mergeExaminerFeedbackPair(
          bv.examinerFeedback,
          lv.examinerFeedback,
          entryTs(bv, bakedTs),
          entryTs(lv, localTs),
          false
        );
      }

      // Per-slot examinerFeedbackBySlot merge by per-slot importedAt/updatedAt timestamp (never drops any slot!)
      if (bv.examinerFeedbackBySlot || lv.examinerFeedbackBySlot) {
        const bSlotMap = (bv.examinerFeedbackBySlot && typeof bv.examinerFeedbackBySlot === 'object') ? { ...bv.examinerFeedbackBySlot } : {};
        const lSlotMap = (lv.examinerFeedbackBySlot && typeof lv.examinerFeedbackBySlot === 'object') ? { ...lv.examinerFeedbackBySlot } : {};
        const hasMultiSlotKeys = [...Object.keys(bSlotMap), ...Object.keys(lSlotMap)].some(sk => /#(?:Q\d+|ALL)$/i.test(sk));
        if (!bv.examinerFeedbackBySlot && bv.examinerFeedback) {
          const bLegacyKey = inferLegacyExaminerFeedbackSlot(k, bv.examinerFeedback, bv.lastAttempt, hasMultiSlotKeys);
          if (bLegacyKey && !bSlotMap[bLegacyKey]) {
            bSlotMap[bLegacyKey] = {
              ...bv.examinerFeedback,
              slotKey: bLegacyKey,
              scope: /#ALL$/i.test(bLegacyKey) ? 'topic' : (bv.examinerFeedback.scope || 'single')
            };
          }
        }
        if (!lv.examinerFeedbackBySlot && lv.examinerFeedback) {
          const lLegacyKey = inferLegacyExaminerFeedbackSlot(k, lv.examinerFeedback, lv.lastAttempt, hasMultiSlotKeys);
          if (lLegacyKey && !lSlotMap[lLegacyKey]) {
            lSlotMap[lLegacyKey] = {
              ...lv.examinerFeedback,
              slotKey: lLegacyKey,
              scope: /#ALL$/i.test(lLegacyKey) ? 'topic' : (lv.examinerFeedback.scope || 'single')
            };
          }
        }
        const mergedBySlot = {};
        const allSlotKeys = new Set([...Object.keys(bSlotMap), ...Object.keys(lSlotMap)]);
        allSlotKeys.forEach(sk => {
          const mergedSlotFb = mergeExaminerFeedbackPair(
            bSlotMap[sk],
            lSlotMap[sk],
            entryTs(bv, bakedTs),
            entryTs(lv, localTs),
            true
          );
          if (mergedSlotFb) mergedBySlot[sk] = mergedSlotFb;
        });
        if (Object.keys(mergedBySlot).length > 0) {
          winner.examinerFeedbackBySlot = mergedBySlot;
        }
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
      if (typeof v === 'string') return v.trim() ? { text: v, updatedAt: fbTs || '' } : null;
      if (v && typeof v === 'object') {
        const text = String(v.text || '');
        const updatedAt = String(v.updatedAt || fbTs || '').trim();
        if (v.cleared === true) {
          return { text: '', cleared: true, updatedAt };
        }
        if (!text.trim()) return null;
        return { text, updatedAt };
      }
      return null;
    };
    const keys = new Set([...Object.keys(b), ...Object.keys(l)]);
    keys.forEach(k => {
      const bv = norm(b[k], bakedTs);
      const lv = norm(l[k], localTs);
      if (!bv) { if (lv) out[k] = lv; return; }
      if (!lv) { out[k] = bv; return; }
      const cmp = compareIsoTimestamps(lv.updatedAt, bv.updatedAt);
      if (cmp > 0) out[k] = lv;
      else if (cmp < 0) out[k] = bv;
      else out[k] = lv.cleared ? lv : (bv.cleared ? bv : lv);
    });
    return pruneActiveDraftsMap(out);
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
    const mergedSrsTrack = mergeSrsTodayTrackObjects(bmUi.srsTodayTrack, locUi.srsTodayTrack);
    const mergedTimerMode = (bmUi.trainerTimerMode || locUi.trainerTimerMode)
      ? (localWinsScalar
        ? { ...(bmUi.trainerTimerMode || {}), ...(locUi.trainerTimerMode || {}) }
        : { ...(locUi.trainerTimerMode || {}), ...(bmUi.trainerTimerMode || {}) })
      : undefined;
    const mergedDictState = mergeDictHistoryState(bmUi, locUi, 30, localWinsScalar);
    const mergedOralLog = mergeSpeakingOralLogMaps(bmUi.speakingOralLog, locUi.speakingOralLog);
    const mergedClearedClinic = mergeClearedClinicKeysMaps(bmUi.clearedClinicKeys, locUi.clearedClinicKeys);
    const rawUiMerged = localWinsScalar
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
    // Device-local view prefs stored in localState.uiMemory ALWAYS take precedence over baked defaults
    // even when localState.stateUpdatedAt was intentionally not advanced by saveUiMemory().
    Object.keys(locUi).forEach(uk => {
      if (!SYNCED_UI_MEMORY_KEYS.has(uk)) {
        rawUiMerged[uk] = locUi[uk];
      }
    });
    const uiMemory = sanitizeUiMemoryPrefs(rawUiMerged);
    if (mergedSrsTrack) uiMemory.srsTodayTrack = mergedSrsTrack;
    if (mergedTimerMode) uiMemory.trainerTimerMode = mergedTimerMode;
    if (mergedDictState.dictHistory !== undefined) uiMemory.dictHistory = mergedDictState.dictHistory;
    else delete uiMemory.dictHistory;
    if (mergedDictState.dictHistoryUpdatedAt) uiMemory.dictHistoryUpdatedAt = mergedDictState.dictHistoryUpdatedAt;
    if (mergedOralLog) uiMemory.speakingOralLog = mergedOralLog;
    if (mergedClearedClinic) uiMemory.clearedClinicKeys = mergedClearedClinic;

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
      stateUpdatedAt: localTs > bakedTs ? localTs : bakedTs,
      lastMeaningfulEditAt: maxIsoTimestamp(bm.lastMeaningfulEditAt, loc.lastMeaningfulEditAt)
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

  function _getDayOverrideFromData(dataOpt, isoDate) {
    const iso = isoDate || getTodayIso();
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    let rawPlan = (d && d.studyPlan) || (d && d.meta && d.meta.studyPlan) || null;
    if (
      !rawPlan &&
      (!dataOpt || (!Object.prototype.hasOwnProperty.call(dataOpt, 'studyPlan') && !(dataOpt.meta && Object.prototype.hasOwnProperty.call(dataOpt.meta, 'studyPlan'))))
    ) {
      const mergedFallback = (dataOpt && typeof getMergedData === 'function') ? getMergedData() : null;
      rawPlan = (mergedFallback && mergedFallback.studyPlan) ||
        (mergedFallback && mergedFallback.meta && mergedFallback.meta.studyPlan) ||
        (typeof getMergedData !== 'function' && typeof localState !== 'undefined' && localState && localState.studyPlan) ||
        (typeof getMergedData !== 'function' && typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.studyPlan) ||
        null;
    }
    const map = rawPlan && rawPlan.dayOverrides;
    if (!map || typeof map !== 'object') return '';
    const v = map[iso];
    return (v === 'off' || v === 'light') ? v : '';
  }

  function applyOffDayDueShift(computedDue, studyPlan, todayOpt, opts) {
    const due = String(computedDue || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return due;
    const o = (opts && typeof opts === 'object') ? opts : {};
    const plan = studyPlan ||
      (typeof getStudyPlan === 'function'
        ? getStudyPlan(null)
        : (typeof getMergedData === 'function' ? ((getMergedData() || {}).studyPlan || null) : null));
    const overrides = (o.dayOverrides && typeof o.dayOverrides === 'object')
      ? o.dayOverrides
      : (plan && plan.dayOverrides);
    if (!overrides || typeof overrides !== 'object') return due;
    const today = (typeof todayOpt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayOpt)) ? todayOpt : getTodayIso();
    if (due <= today) return due;

    const lv = (o.level !== undefined && o.level !== null && !isNaN(Number(o.level))) ? Number(o.level) : null;
    const effInt = (o.effectiveInterval !== undefined && o.effectiveInterval !== null && !isNaN(Number(o.effectiveInterval)))
      ? Number(o.effectiveInterval)
      : daysBetweenIso(today, due);
    // Keep L1/L2 (or effectiveInterval <= 1 when level omitted) allowed on 'light' days; still shift off 'off' days.
    // For L3+ (level >= 3, or effectiveInterval >= 2 when level omitted), skip BOTH 'off' and saturated 'light' days.
    const isL3Plus = lv !== null
      ? (lv >= 3)
      : Boolean(effInt !== null && effInt >= 2);

    const dueOv = overrides[due];
    if (dueOv !== 'off' && !(isL3Plus && dueOv === 'light')) return due;

    const cap = (o.cap !== undefined && o.cap !== null && !isNaN(Number(o.cap)))
      ? normalizeDailyReviewCap(o.cap)
      : normalizeDailyReviewCap(plan && plan.dailyReviewCap);
    const lightCap = Math.min(8, cap);
    const targetMod = (typeof o.mod === 'string' && MODULE_ORDER.includes(o.mod)) ? o.mod : '';
    const wordStr = typeof o.word === 'string' ? o.word.trim().toLowerCase() : '';

    // Build per-date count for this module (only runs when landing on an 'off' or L3+ 'light' day)
    const modDateCounts = new Map();
    const srsSource = (o.data && o.data.srs && typeof o.data.srs === 'object')
      ? o.data.srs
      : ((typeof getMergedData === 'function' ? (getMergedData() || {}).srs : null) || {});
    Object.keys(srsSource).forEach(k => {
      const rec = srsSource[k];
      if (!rec || !rec.w) return;
      if (targetMod && rec.mod !== targetMod) return;
      const rDue = (typeof rec.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.due)) ? rec.due : '';
      if (!rDue || rDue <= today) return;
      modDateCounts.set(rDue, (modDateCounts.get(rDue) || 0) + 1);
    });
    const getModCnt = iso => {
      const rawCnt = modDateCounts.get(iso) || 0;
      return targetMod ? rawCnt : Math.floor(rawCnt / MODULE_ORDER.length);
    };
    const getDayCap = iso => {
      const ov = overrides[iso];
      if (ov === 'off') return 0;
      if (ov === 'light') return lightCap;
      return cap;
    };
    const isDayBlocked = iso => {
      const ov = overrides[iso];
      if (ov === 'off') return true;
      if (isL3Plus && ov === 'light') {
        return getModCnt(iso) >= lightCap;
      }
      return false;
    };

    // If landing on a 'light' day with remaining light headroom (< Math.min(8, cap)), stay there
    if (!isDayBlocked(due)) return due;

    const rawExam = plan && typeof plan.examDate === 'string' ? plan.examDate.trim() : '';
    const hasExamCeiling = Boolean(/^\d{4}-\d{2}-\d{2}$/.test(rawExam) && rawExam > today);
    const examCeiling = hasExamCeiling ? addDaysIso(rawExam, -1) : '';
    const maxStep = 60;

    // Urgent L1/L2 (!isL3Plus) must land on the very first non-off return day (maxSpread = 1);
    // L3+ spreads across the next 1..3 eligible non-off/non-saturated days (within examDate - 1)
    // to prevent 100% of shifted words from colliding onto the single return day after a leave block!
    const maxSpread = isL3Plus ? 3 : 1;
    const eligibleCands = [];
    for (let step = 1; step <= maxStep && eligibleCands.length < maxSpread; step++) {
      const cand = addDaysIso(due, step);
      if (hasExamCeiling && cand > examCeiling) break;
      if (!isDayBlocked(cand)) {
        eligibleCands.push(cand);
      }
    }

    if (eligibleCands.length > 0) {
      if (eligibleCands.length === 1) return eligibleCands[0];
      const seedStr = `${targetMod}::${wordStr || due}::${due}`;
      let h = 2166136261;
      for (let i = 0; i < seedStr.length; i++) {
        h ^= seedStr.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      h ^= h >>> 16;
      h = Math.imul(h, 2246822507);
      h ^= h >>> 13;
      const k = eligibleCands.length;
      const hIdx = (h >>> 0) % k;

      const underCap = [];
      let minUnderCnt = Infinity;
      for (let i = 0; i < k; i++) {
        const cand = eligibleCands[i];
        const cnt = getModCnt(cand);
        const dCap = getDayCap(cand);
        if (cnt < dCap) {
          underCap.push({ i, cand, cnt });
          if (cnt < minUnderCnt) minUnderCnt = cnt;
        }
      }
      if (underCap.length > 0) {
        const prefItem = underCap.find(x => x.i === hIdx);
        if (prefItem && prefItem.cnt <= minUnderCnt + 2) {
          return prefItem.cand;
        }
        underCap.sort((a, b) => {
          if (a.cnt !== b.cnt) return a.cnt - b.cnt;
          return ((a.i - hIdx + k) % k) - ((b.i - hIdx + k) % k);
        });
        return underCap[0].cand;
      }
      // All 1..3 candidates are at/above cap: pick lowest load, breaking ties deterministically by hash
      let best = eligibleCands[hIdx];
      let bestCnt = getModCnt(best);
      for (let offset = 1; offset < k; offset++) {
        const idx = (hIdx + offset) % k;
        const cand = eligibleCands[idx];
        const cnt = getModCnt(cand);
        if (cnt < bestCnt) {
          bestCnt = cnt;
          best = cand;
        }
      }
      return best;
    }

    // If every date between due and examDate - 1 is blocked, step backward to an eligible day > today
    const backStart = (hasExamCeiling && examCeiling < due) ? examCeiling : addDaysIso(due, -1);
    let back = backStart;
    for (let step = 0; step < maxStep && back > today; step++) {
      if (!isDayBlocked(back)) return back;
      back = addDaysIso(back, -1);
    }
    back = backStart;
    for (let step = 0; step < maxStep && back > today; step++) {
      if (overrides[back] !== 'off') return back;
      back = addDaysIso(back, -1);
    }
    return hasExamCeiling && due > examCeiling ? examCeiling : due;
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
    const todayOverride = _getDayOverrideFromData(mergedBefore, today);
    const isLightOrOffToday = todayOverride === 'off' || todayOverride === 'light';
    const curLogPre = (mergedBefore.dailyLog && mergedBefore.dailyLog[today]) || null;
    let frozenTargets = (!isLightOrOffToday && flags.startTargets) ? normalizeStartTargetsMap(flags.startTargets) : null;
    if (!isLightOrOffToday && !frozenTargets && !(curLogPre && curLogPre.startTargets) && typeof computeStartTargetsSnapshot === 'function') {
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
        const curAhead = Number((curLog.byModAheadReview && curLog.byModAheadReview[mm]) || 0);
        const curExam = Number(curLog.byModExam[mm]) || 0;
        const curNote = Number(curLog.byModNote[mm]) || 0;
        const granSum = curNew + curRev + curAhead + curExam + curNote;
        const unaccountedLegacy = Math.max(0, leg - granSum);
        const unaccountedSrs = Math.max(0, srsTodayCounts[mm] - (curNew + curRev + curAhead));
        if (unaccountedLegacy > 0 && unaccountedSrs > 0) {
          curLog.byModNew[mm] = curNew + Math.min(unaccountedLegacy, unaccountedSrs);
        }
      });
    }
    if (!curLog.startTargets && frozenTargets) {
      curLog.startTargets = frozenTargets;
      curLog.startTargetsUpdatedAt = nextMonotonicIso(curLog.startTargetsUpdatedAt);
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
    } else if (flags.vocabAheadReview) {
      curLog.vocabDone = (Number(curLog.vocabDone) || 0) + 1;
      if (!curLog.byModAheadReview) curLog.byModAheadReview = normalizeModCountMap(curLog.byModAheadReview);
      if (validMod) curLog.byModAheadReview[modOpt] = (Number(curLog.byModAheadReview[modOpt]) || 0) + 1;
    } else if (flags.vocabReview) {
      curLog.vocabDone = (Number(curLog.vocabDone) || 0) + 1;
      if (validMod) curLog.byModReview[modOpt] = (Number(curLog.byModReview[modOpt]) || 0) + 1;
    } else if (flags.vocabDone) {
      curLog.vocabDone = (Number(curLog.vocabDone) || 0) + 1;
    }
    localState.dailyLog[today] = curLog;
    markDirty({ srsOnly: Boolean(!flags.noteDone && !flags.examDone && !flags.examCompleted) });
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
    if (!patch || typeof patch !== 'object') return;
    if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
    const sanitizedPatch = sanitizeUiMemoryPrefs(patch);
    if (Object.prototype.hasOwnProperty.call(patch, 'dictHistory')) {
      const cleanDh = Array.isArray(patch.dictHistory)
        ? patch.dictHistory.map(s => String(s || '').trim()).filter(Boolean).slice(0, 30)
        : [];
      const prevLocalDhTs = (localState.uiMemory && localState.uiMemory.dictHistoryUpdatedAt) || '';
      const prevBaseDhTs = (baseData && baseData.meta && baseData.meta.uiMemory && baseData.meta.uiMemory.dictHistoryUpdatedAt) || '';
      sanitizedPatch.dictHistory = cleanDh;
      sanitizedPatch.dictHistoryUpdatedAt = nextMonotonicIso(prevLocalDhTs, prevBaseDhTs, sanitizedPatch.dictHistoryUpdatedAt);
    }
    Object.assign(localState.uiMemory, sanitizedPatch);
    const syncedKeys = Object.keys(sanitizedPatch).filter(k => SYNCED_UI_MEMORY_KEYS.has(k));
    if (syncedKeys.length === 0) {
      // Pure local-only view preference: persist to localStorage ONLY; NEVER bump stateUpdatedAt,
      // NEVER set hasUnsyncedLocal, and NEVER schedule a LAN sync push!
      invalidateMergedCache();
      saveLocalState({ uiOnly: true, localViewPrefOnly: true });
      return;
    }
    syncedKeys.forEach(k => {
      markDirtyUiSyncKey(k);
      if (k === 'activeDrafts' && sanitizedPatch.activeDrafts && typeof sanitizedPatch.activeDrafts === 'object') {
        Object.keys(sanitizedPatch.activeDrafts).forEach(dk => markDirtyDraftKey(dk));
      }
    });
    localState.stateUpdatedAt = nextMonotonicIso(
      localState.stateUpdatedAt,
      baseData && baseData.meta && baseData.meta.stateUpdatedAt,
      baseData && baseData.meta && baseData.meta.lastUpdated
    );
    invalidateMergedCache();
    saveLocalState({ uiOnly: true, uiSyncDelta: true, immediate: true });
  }

  function flushActiveDrafts() {
    if (_draftSaveTimer !== null) {
      clearTimeout(_draftSaveTimer);
      _draftSaveTimer = null;
    }
    if (_draftSavePending) {
      _draftSavePending = false;
      saveLocalState();
    } else {
      flushPendingUiSave();
    }
  }

  function setActiveDraft(noteId, text) {
    if (!noteId) return;
    if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
    if (!localState.uiMemory.activeDrafts || typeof localState.uiMemory.activeDrafts !== 'object') {
      localState.uiMemory.activeDrafts = {};
    }
    const prevLocalDraft = localState.uiMemory.activeDrafts[noteId];
    const prevBaseDraft = (baseData && baseData.meta && baseData.meta.uiMemory && baseData.meta.uiMemory.activeDrafts)
      ? baseData.meta.uiMemory.activeDrafts[noteId]
      : null;
    const prevLocalTs = (prevLocalDraft && typeof prevLocalDraft === 'object') ? prevLocalDraft.updatedAt : '';
    const prevBaseTs = (prevBaseDraft && typeof prevBaseDraft === 'object') ? prevBaseDraft.updatedAt : '';
    const monoIso = nextMonotonicIso(prevLocalTs, prevBaseTs);
    const rawText = String(text || '');
    if (!rawText.trim()) {
      localState.uiMemory.activeDrafts[noteId] = { text: '', cleared: true, updatedAt: monoIso };
      localState.uiMemory.activeDrafts = pruneActiveDraftsMap(localState.uiMemory.activeDrafts);
    } else {
      localState.uiMemory.activeDrafts[noteId] = { text: rawText, updatedAt: monoIso };
      localState.uiMemory.activeDrafts = pruneActiveDraftsMap(localState.uiMemory.activeDrafts);
    }
    markDirtyDraftKey(String(noteId));
    markDirtyUiSyncKey('activeDrafts');
    localState.stateUpdatedAt = monoIso;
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
    window.addEventListener('pagehide', () => {
      flushActiveDrafts();
      flushPendingUiSave();
      flushPendingIdbMirror();
    });
    window.addEventListener('beforeunload', () => {
      flushActiveDrafts();
      flushPendingUiSave();
      flushPendingIdbMirror();
    });
  }

  function getActiveDraft(noteId) {
    if (!noteId) return '';
    const bm = (baseData && baseData.meta && typeof baseData.meta === 'object') ? baseData.meta : {};
    const bakedTs = String(bm.stateUpdatedAt || bm.lastUpdated || '');
    const localTs = String((localState && localState.stateUpdatedAt) || '');
    const rawB = (bm.uiMemory && bm.uiMemory.activeDrafts) ? bm.uiMemory.activeDrafts[noteId] : null;
    const rawL = (localState && localState.uiMemory && localState.uiMemory.activeDrafts) ? localState.uiMemory.activeDrafts[noteId] : null;
    const norm = (v, fbTs) => {
      if (typeof v === 'string') return { text: v, cleared: !v.trim(), updatedAt: fbTs || '' };
      if (v && typeof v === 'object') {
        const text = String(v.text || '');
        const cleared = Boolean(v.cleared === true) || !text.trim();
        return { text: cleared ? '' : text, cleared, updatedAt: String(v.updatedAt || fbTs || '').trim() };
      }
      return null;
    };
    const bv = norm(rawB, bakedTs);
    const lv = norm(rawL, localTs);
    let win = null;
    if (!bv && !lv) return '';
    if (!bv) win = lv;
    else if (!lv) win = bv;
    else {
      const cmp = compareIsoTimestamps(lv.updatedAt, bv.updatedAt);
      if (cmp > 0) win = lv;
      else if (cmp < 0) win = bv;
      else win = lv.cleared ? lv : (bv.cleared ? bv : lv);
    }
    return (!win || win.cleared || !String(win.text || '').trim()) ? '' : win.text;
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

    checkAndBumpPacksRevFromLocalState(localState);

    const basePacks = Array.isArray(baseData.packs) ? baseData.packs : [];
    const impPacks = Array.isArray(localState.importedPacks) ? localState.importedPacks : null;
    const rawDelCw = Array.isArray(mergedState.deletedCustomWords) ? mergedState.deletedCustomWords : [];
    const rawClrPk = Array.isArray(mergedState.clearedCustomPackIds) ? mergedState.clearedCustomPackIds : [];
    const rawCw = Array.isArray(localState.customWords) ? localState.customWords : [];
    const delSig = rawDelCw.length
      ? rawDelCw.map(x => `${x.mod}|${String(x.w || '').trim().toLowerCase()}`).join('\x1f')
      : '';
    const clrSig = rawClrPk.length ? rawClrPk.join('\x1f') : '';
    const cwSig = rawCw.length
      ? rawCw.map(cw => (cw ? `${cw.mod}|${cw.w}|${cw.m || ''}|${cw.tip || ''}|${cw.tier || ''}` : '')).join('\x1f')
      : '';

    let mergedPacks;
    let finalDeletedCustomWords;
    let finalClearedCustomPackIds;
    let builtinWordKeys;

    if (
      _mergedPacksCache !== null &&
      _mergedPacksCacheRev === _packsRev &&
      _mergedPacksCacheBaseRef === basePacks &&
      _mergedPacksCacheBaseLen === basePacks.length &&
      _mergedPacksCacheImpRef === impPacks &&
      _mergedPacksCacheImpLen === (impPacks ? impPacks.length : -1) &&
      _mergedPacksCacheDelSig === delSig &&
      _mergedPacksCacheClrSig === clrSig &&
      _mergedPacksCacheCwSig === cwSig
    ) {
      mergedPacks = _mergedPacksCache.mergedPacks;
      finalDeletedCustomWords = _mergedPacksCache.finalDeletedCustomWords;
      finalClearedCustomPackIds = _mergedPacksCache.finalClearedCustomPackIds;
      builtinWordKeys = _mergedPacksCache.builtinWordKeys;
    } else {
      const deletedCustomSet = new Set(
        rawDelCw.map(x => `${x.mod}|${String(x.w).trim().toLowerCase()}`)
      );

      // Combine baseData.packs with any non-overlapping extra importedPacks (never shadow base packs!)
      const basePackIdSet = new Set(basePacks.map(p => p && p.id).filter(Boolean));
      const extraImported = impPacks
        ? impPacks.filter(p => p && p.id && !basePackIdSet.has(p.id))
        : [];
      const sourcePacks = [...basePacks, ...extraImported];

      mergedPacks = [];
      const emptiedCustomPackIds = new Set();
      builtinWordKeys = new Set();
      sourcePacks.forEach(p => {
        if (!p) return;
        const isCustomPk = String(p.id || '').endsWith('-CUSTOM');
        let items = Array.isArray(p.items) ? p.items.map(it => ({ ...it })) : [];
        if (isCustomPk) {
          const hadItems = items.length > 0;
          items = items.filter(it => !deletedCustomSet.has(`${p.module}|${String(it.w || '').trim().toLowerCase()}`));
          if (!items.length) {
            if (hadItems && p.id) emptiedCustomPackIds.add(String(p.id));
            return;
          }
        } else {
          const pMod = String(p.module || '').trim().toLowerCase();
          if (pMod) {
            for (let i = 0; i < items.length; i++) {
              const it = items[i];
              if (it && it.w) builtinWordKeys.add(`${pMod}|${String(it.w).trim().toLowerCase()}`);
            }
          }
        }
        mergedPacks.push({ ...p, items });
      });

      const customByMod = {};
      rawCw.forEach(cw => {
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
      finalDeletedCustomWords = rawDelCw.filter(
        x => !activeCustomWordKeys.has(`${x.mod}|${String(x.w).trim().toLowerCase()}`)
      );
      const clearedPackUnion = new Set([
        ...rawClrPk,
        ...Array.from(emptiedCustomPackIds)
      ]);
      activeCustomPackIds.forEach(pid => clearedPackUnion.delete(pid));
      finalClearedCustomPackIds = Array.from(clearedPackUnion);

      _mergedPacksCache = {
        mergedPacks,
        finalDeletedCustomWords,
        finalClearedCustomPackIds,
        builtinWordKeys
      };
      _mergedPacksCacheRev = _packsRev;
      _mergedPacksCacheBaseRef = basePacks;
      _mergedPacksCacheBaseLen = basePacks.length;
      _mergedPacksCacheImpRef = impPacks;
      _mergedPacksCacheImpLen = impPacks ? impPacks.length : -1;
      _mergedPacksCacheDelSig = delSig;
      _mergedPacksCacheClrSig = clrSig;
      _mergedPacksCacheCwSig = cwSig;
    }

    const activeTipIds = new Set();
    mergedKb.forEach(k => {
      if (k && k.type === 'tips' && Array.isArray(k.items)) {
        k.items.forEach(it => { if (it && it.id) activeTipIds.add(String(it.id)); });
      }
    });
    const finalDeletedNoteIds = (mergedState.deletedNoteIds || []).filter(id => !noteIds.has(id));
    const finalDeletedTipIds = (mergedState.deletedTipIds || []).filter(id => !activeTipIds.has(id));

    // Filter out orphan SRS entries for deletedCustomWords not belonging to any built-in pack
    // (prevents F5 refresh from resurrecting deleted custom-word SRS from baked #ielts-data-store)
    let finalSrs = mergedState.srs;
    if (finalDeletedCustomWords.length > 0 && finalSrs && typeof finalSrs === 'object') {
      let filteredSrs = null;
      for (let i = 0; i < finalDeletedCustomWords.length; i++) {
        const dc = finalDeletedCustomWords[i];
        if (!dc || !dc.mod || !dc.w) continue;
        const modL = String(dc.mod).trim().toLowerCase();
        const wL = String(dc.w).trim().toLowerCase();
        if (builtinWordKeys.has(`${modL}|${wL}`)) continue;
        const sk = srsKey(modL, wL);
        if (Object.prototype.hasOwnProperty.call(finalSrs, sk)) {
          if (!filteredSrs) filteredSrs = { ...finalSrs };
          delete filteredSrs[sk];
        }
      }
      if (filteredSrs) finalSrs = filteredSrs;
    }

    const masteredSet = new Set(mergedState.masteredIds || []);
    const todayStats = getTodayStatsObj(mergedState);

    const result = {
      meta: {
        ...(baseData.meta || {}),
        version: '3.0',
        notebookId: bakedNotebookId || (baseData.meta && baseData.meta.notebookId) || undefined,
        stateUpdatedAt: mergedState.stateUpdatedAt || getNowIso(),
        lastMeaningfulEditAt: mergedState.lastMeaningfulEditAt || '',
        masteredIds: Array.from(masteredSet),
        srs: finalSrs,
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
      srs: finalSrs,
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
      creditedAheadReview: Array.isArray(raw && raw.creditedAheadReview) ? raw.creditedAheadReview.slice() : [],
      untracked: Array.isArray(raw && raw.untracked) ? raw.untracked.slice() : []
    };
  }

  const DEFAULT_DAILY_REVIEW_CAP = 16;
  const MIN_DAILY_REVIEW_CAP = 8;
  const MAX_DAILY_REVIEW_CAP = 40;

  function normalizeDailyReviewCap(rawVal) {
    if (rawVal === undefined || rawVal === null || rawVal === '' || isNaN(Number(rawVal))) {
      return DEFAULT_DAILY_REVIEW_CAP;
    }
    return Math.min(MAX_DAILY_REVIEW_CAP, Math.max(MIN_DAILY_REVIEW_CAP, Math.round(Number(rawVal))));
  }

  // Anki-style deterministic fuzz spread (L1/L2 strictly 0; L3/L4 ±1d; L5 ±2d; L6 ±3d)
  function computeEbbinghausFuzzDays(mod, word, level, todayIso) {
    const lv = Number(level) || 1;
    if (lv <= 2) return 0;
    let range = 0;
    if (lv === 3 || lv === 4) range = 1;
    else if (lv === 5) range = 2;
    else if (lv >= 6) range = 3;
    if (range <= 0) return 0;
    const normMod = String(mod || '').trim().toLowerCase();
    const normWord = String(word || '').trim().toLowerCase();
    const dateStr = String(todayIso || getTodayIso()).slice(0, 10);
    const seedStr = `${normMod}::${normWord}::${dateStr}`;
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    const span = range * 2 + 1;
    return ((h >>> 0) % span) - range;
  }

  function setSrsRating(mod, word, meaning, ratingChoice, trackProgress, explicitCorrect, typoStr, opts) {
    const merged = getMergedData();
    if (localState.srs === null) localState.srs = {};
    const key = srsKey(mod, word);
    const prev = (merged.srs && merged.srs[key]) || {};
    const prevLv = Number(prev.level) || 0;
    const prevDue = (typeof prev.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prev.due)) ? prev.due : '';
    const today = getTodayIso();
    const prevUpdated = String(prev.updated || (prev.updatedAt ? isoTimestampToLocalDate(String(prev.updatedAt)) : ''));

    let cleanTypoStr = typoStr;
    let ratingOpts = (opts && typeof opts === 'object') ? opts : null;
    if (typoStr && typeof typoStr === 'object' && !Array.isArray(typoStr) && !ratingOpts) {
      ratingOpts = typoStr;
      cleanTypoStr = '';
    }
    const forceResetL1 = Boolean(ratingOpts && ratingOpts.forceResetL1);
    const deferSave = Boolean(ratingOpts && ratingOpts.deferSave);

    // Track per-day credited vs untracked (e.g. exam/manual trackProgress=false) touches so:
    // (a) duplicate trainer clicks never inflate daily counters, and
    // (b) clearing an exam-wrong word in trainer still receives proper vocab review credit!
    const srsTrack = getTodaySrsTrackObj(merged.uiMemory, today);
    const creditedNewSet = new Set(srsTrack.creditedNew);
    const creditedRevSet = new Set(srsTrack.creditedReview);
    const creditedAheadRevSet = new Set(srsTrack.creditedAheadReview);
    const untrackedSet = new Set(srsTrack.untracked);
    const alreadyCreditedToday = Boolean(
      creditedNewSet.has(key) ||
      creditedRevSet.has(key) ||
      creditedAheadRevSet.has(key) ||
      (prevLv > 0 && prevUpdated === today && !untrackedSet.has(key))
    );

    // Freeze start-of-day new-word targets BEFORE mutating localState.srs so unseen counts match start-of-day
    // NEVER freeze startTargets on 'off' or 'light' days!
    const todayOvForRating = _getDayOverrideFromData(merged, today);
    let preStartTargets = null;
    if (trackProgress && !alreadyCreditedToday && todayOvForRating !== 'off' && todayOvForRating !== 'light') {
      const todayLog = merged.dailyLog && merged.dailyLog[today];
      if (!(todayLog && todayLog.startTargets) && typeof computeStartTargetsSnapshot === 'function') {
        preStartTargets = computeStartTargetsSnapshot(merged);
      }
    }

    let nextLevel = 1;
    let softDemoted = false;
    if (ratingChoice === 1) {
      // Anti-punishment soft demotion: mature L5/L6 words (streak >= 2) lapse to L2 (1d) on first miss
      // instead of dropping straight to L1; a subsequent miss demotes normally to L1.
      if (!forceResetL1 && prevLv >= 5 && (Number(prev.streak) || 0) >= 2) {
        nextLevel = 2;
        softDemoted = true;
      } else {
        nextLevel = 1;
      }
    } else if (ratingChoice === 2) {
      nextLevel = 2;
    } else if (ratingChoice >= 3) {
      // Anti-cheese: already-L3+ word re-rated on the same calendar day stays at prevLv
      nextLevel = prevLv >= 3
        ? (prevUpdated === today ? prevLv : Math.min(6, prevLv + 1))
        : 3;
    }

    const sameDayL3ReRate = (ratingChoice >= 3 && prevLv >= 3 && prevUpdated === today);
    const nextStreak = nextLevel >= 3
      ? (sameDayL3ReRate ? Math.max(1, Number(prev.streak) || 1) : (Number(prev.streak) || 0) + 1)
      : 0;
    const nextWrong = (nextLevel === 1 || softDemoted) ? (Number(prev.wrong) || 0) + 1 : (Number(prev.wrong) || 0);
    // First-pass consolidation window: prevLv === 0 -> L3 uses 2d base (+ fuzz {-1,0,+1} = 1/2/3d Ebbinghaus window)
    let baseInterval = SRS_INTERVALS[nextLevel] !== undefined ? SRS_INTERVALS[nextLevel] : 4;
    if (prevLv === 0 && nextLevel === 3) {
      baseInterval = 2;
    }
    const fuzzDays = computeEbbinghausFuzzDays(mod, word, nextLevel, today);
    const effectiveInterval = Math.max(0, baseInterval + fuzzDays);
    let dueDate = addDaysIso(today, effectiveInterval);

    if (effectiveInterval > 0) {
      dueDate = applyOffDayDueShift(dueDate, merged.studyPlan, today, {
        level: nextLevel,
        effectiveInterval,
        mod,
        word,
        data: merged
      });
    }
    if (typeof applySelectivePreExamClamp === 'function') {
      const clampedDue = applySelectivePreExamClamp(dueDate, nextLevel, nextWrong, nextStreak, merged.studyPlan);
      if (clampedDue !== dueDate) {
        dueDate = clampedDue;
        // If clamping pulled dueDate onto a declared 'off' day, nudge earlier (still > today) if possible
        const ovMap = merged.studyPlan && merged.studyPlan.dayOverrides;
        if (ovMap && ovMap[dueDate] === 'off' && dueDate > today) {
          let back = addDaysIso(dueDate, -1);
          for (let step = 0; step < 30 && back > today; step++) {
            if (ovMap[back] !== 'off') {
              dueDate = back;
              break;
            }
            back = addDaysIso(back, -1);
          }
        }
      }
    }

    const recentTypos = Array.isArray(prev.recentTypos) ? [...prev.recentTypos] : [];
    if (cleanTypoStr && String(cleanTypoStr).trim() && String(cleanTypoStr).trim().toLowerCase() !== String(word || '').trim().toLowerCase()) {
      const cleanT = String(cleanTypoStr).trim();
      const idx = recentTypos.indexOf(cleanT);
      if (idx >= 0) recentTypos.splice(idx, 1);
      recentTypos.unshift(cleanT);
    }

    let studyNowIso = getNowIso();
    const prevDueShift = Math.max(0, Math.round(Number(prev.dueShiftSec) || 0));
    if (prevDueShift > 0 && isoToEpochSec(studyNowIso) <= prevDueShift) {
      studyNowIso = epochSecToIso(prevDueShift + 1);
    }

    const rec = {
      level: nextLevel,
      due: dueDate,
      streak: nextStreak,
      wrong: nextWrong,
      mod,
      w: word,
      updated: today,
      updatedAt: studyNowIso
    };
    const finalM = meaning || prev.m || '';
    if (finalM && !packMeaningIndex.has(key)) rec.m = finalM;
    if (recentTypos.length) rec.recentTypos = recentTypos.slice(0, 3);
    const prevPronWeak = Math.max(0, Math.round(Number(prev.pronWeakCount) || 0));
    if (prevPronWeak > 0) rec.pronWeakCount = prevPronWeak;

    localState.srs[key] = rec;
    markDirtySrsKey(key);
    if (!localState.uiMemory || typeof localState.uiMemory !== 'object') {
      localState.uiMemory = merged.uiMemory ? { ...merged.uiMemory } : {};
    }
    invalidateMergedCache();

    if (trackProgress) {
      if (alreadyCreditedToday) {
        // Duplicate click / re-rating of the same word today must NEVER inflate daily new/review counters
        if (!deferSave) markDirty({ srsOnly: true });
      } else {
        const isOk = explicitCorrect !== undefined && explicitCorrect !== null ? Boolean(explicitCorrect) : (!softDemoted && nextLevel >= 2);
        const isNewCredit = prevLv === 0 || Boolean(prev._pronWeakUnrated);
        const isAheadReviewCredit = !isNewCredit && Boolean(
          (ratingOpts && ratingOpts.isAheadOnly) ||
          (prevDue && prevDue > today)
        );
        untrackedSet.delete(key);
        if (isNewCredit) creditedNewSet.add(key);
        else if (isAheadReviewCredit) creditedAheadRevSet.add(key);
        else creditedRevSet.add(key);
        localState.uiMemory.srsTodayTrack = {
          date: today,
          creditedNew: Array.from(creditedNewSet),
          creditedReview: Array.from(creditedRevSet),
          creditedAheadReview: Array.from(creditedAheadRevSet),
          untracked: Array.from(untrackedSet)
        };
        markDirtyUiSyncKey('srsTodayTrack');
        invalidateMergedCache();
        const flags = isNewCredit
          ? { vocabDone: true, vocabNew: true, startTargets: preStartTargets, srsKey: key, _mergedSnapshot: merged }
          : (isAheadReviewCredit
            ? { vocabDone: true, vocabAheadReview: true, startTargets: preStartTargets, srsKey: key, _mergedSnapshot: merged }
            : { vocabDone: true, vocabReview: true, startTargets: preStartTargets, srsKey: key, _mergedSnapshot: merged });
        recordTodayActivity(isOk, mod, 0.5, flags);
      }
    } else {
      if (!creditedNewSet.has(key) && !creditedRevSet.has(key) && !creditedAheadRevSet.has(key)) {
        untrackedSet.add(key);
        localState.uiMemory.srsTodayTrack = {
          date: today,
          creditedNew: Array.from(creditedNewSet),
          creditedReview: Array.from(creditedRevSet),
          creditedAheadReview: Array.from(creditedAheadRevSet),
          untracked: Array.from(untrackedSet)
        };
        markDirtyUiSyncKey('srsTodayTrack');
        invalidateMergedCache();
      }
      if (!deferSave) markDirty({ srsOnly: true });
    }
    return rec;
  }

  function incrementSrsPronWeakCount(mod, word, deltaOpt, meaningOpt) {
    const cleanWord = String(word || '').trim();
    if (!cleanWord) return null;
    const normMod = String(mod || 'speaking').trim().toLowerCase() || 'speaking';
    const delta = Math.max(1, Math.round(Number(deltaOpt) || 1));
    const merged = getMergedData();
    if (localState.srs === null) localState.srs = {};
    const key = srsKey(normMod, cleanWord);
    const prev = (localState.srs && localState.srs[key]) || (merged.srs && merged.srs[key]) || null;
    const today = getTodayIso();
    const prevUpdSec = prev ? isoToEpochSec(prev.updatedAt || prev.updated || '') : 0;
    const nowSec = isoToEpochSec(getNowIso());
    const nowIso = epochSecToIso(Math.max(nowSec, prevUpdSec + 1));
    const prevPronWeak = Math.max(0, Math.round(Number(prev && prev.pronWeakCount) || 0));
    const nextPronWeak = prevPronWeak + delta;
    let rec;
    if (prev && typeof prev === 'object') {
      rec = {
        ...prev,
        mod: prev.mod || normMod,
        w: prev.w || cleanWord,
        pronWeakCount: nextPronWeak,
        updatedAt: nowIso
      };
    } else {
      rec = {
        level: 1,
        due: today,
        streak: 0,
        wrong: 0,
        mod: normMod,
        w: cleanWord,
        updated: '',
        updatedAt: nowIso,
        pronWeakCount: nextPronWeak,
        _pronWeakUnrated: true
      };
      if (meaningOpt && typeof meaningOpt === 'string' && meaningOpt.trim() && !packMeaningIndex.has(key)) {
        rec.m = meaningOpt.trim();
      }
      if (!localState.uiMemory || typeof localState.uiMemory !== 'object') {
        localState.uiMemory = merged.uiMemory ? { ...merged.uiMemory } : {};
      }
      const srsTrack = getTodaySrsTrackObj(localState.uiMemory, today);
      const untrackedSet = new Set(srsTrack.untracked);
      untrackedSet.add(key);
      localState.uiMemory.srsTodayTrack = {
        date: today,
        creditedNew: srsTrack.creditedNew,
        creditedReview: srsTrack.creditedReview,
        creditedAheadReview: srsTrack.creditedAheadReview,
        untracked: Array.from(untrackedSet)
      };
      markDirtyUiSyncKey('srsTodayTrack');
    }
    localState.srs[key] = rec;
    markDirtySrsKey(key);
    invalidateMergedCache();
    markDirty({ srsOnly: true });
    return rec;
  }

  function clearSrsPronWeakCount(mod, word, opts) {
    const cleanWord = String(word || '').trim();
    if (!cleanWord) return null;
    const normMod = String(mod || 'speaking').trim().toLowerCase() || 'speaking';
    const merged = getMergedData();
    if (localState.srs === null) localState.srs = {};
    const key = srsKey(normMod, cleanWord);
    const prev = (localState.srs && localState.srs[key]) || (merged.srs && merged.srs[key]) || null;
    if (!prev || typeof prev !== 'object') return null;
    const prevPronWeak = Math.max(0, Math.round(Number(prev.pronWeakCount) || 0));
    const force = Boolean(opts && opts.force);
    if (prevPronWeak <= 0 && !force) return prev;
    const prevUpdSec = isoToEpochSec(prev.updatedAt || prev.updated || '');
    const nowSec = isoToEpochSec(getNowIso());
    const nextIso = epochSecToIso(Math.max(nowSec, prevUpdSec + 1));
    const rec = {
      ...prev,
      mod: prev.mod || normMod,
      w: prev.w || cleanWord,
      updatedAt: nextIso
    };
    delete rec.pronWeakCount;
    localState.srs[key] = rec;
    markDirtySrsKey(key);
    invalidateMergedCache();
    markDirty({ srsOnly: true });
    return rec;
  }

  function markClinicItemMastered(clinicKey, masteredOpt) {
    const key = String(clinicKey || '').trim();
    if (!key) return false;
    const mastered = masteredOpt === undefined ? true : Boolean(masteredOpt);
    const merged = getMergedData();
    const curMap = (merged && merged.uiMemory && merged.uiMemory.clearedClinicKeys && typeof merged.uiMemory.clearedClinicKeys === 'object')
      ? { ...merged.uiMemory.clearedClinicKeys }
      : {};
    const prevRaw = curMap[key];
    const prevTs = typeof prevRaw === 'string'
      ? prevRaw
      : (prevRaw && typeof prevRaw === 'object' ? String(prevRaw.updatedAt || '') : '');
    const prevSec = isoToEpochSec(prevTs);
    const nowSec = isoToEpochSec(getNowIso());
    const nextIso = epochSecToIso(Math.max(nowSec, prevSec + 1));
    curMap[key] = mastered ? nextIso : { cleared: false, updatedAt: nextIso };
    const bounded = mergeClearedClinicKeysMaps(curMap, null) || {};
    saveUiMemory({ clearedClinicKeys: bounded });
    return mastered;
  }

  function isClinicItemMastered(clinicKey, dataOpt) {
    const key = String(clinicKey || '').trim();
    if (!key) return false;
    const d = dataOpt || getMergedData();
    const map = d && d.uiMemory && d.uiMemory.clearedClinicKeys;
    if (!map || typeof map !== 'object') return false;
    const raw = map[key];
    if (!raw) return false;
    if (raw === true) return true;
    if (typeof raw === 'string') return Boolean(raw.trim());
    if (typeof raw === 'object') return Boolean(raw.cleared);
    return false;
  }

  if (typeof window !== 'undefined') {
    window.incrementSrsPronWeakCount = incrementSrsPronWeakCount;
    window.clearSrsPronWeakCount = clearSrsPronWeakCount;
    window.markClinicItemMastered = markClinicItemMastered;
    window.isClinicItemMastered = isClinicItemMastered;
  }

  // =========================================================================
  // Token-Aligned Typo Pattern Diagnostic Engine & Leech Marker (Pure, Zero Storage)
  // =========================================================================
  function isLeechSrsEntry(entry) {
    return Boolean(entry && Number(entry.wrong) >= 2);
  }

  const TYPO_PATTERN_META = {
    double_letter: '双写字母',
    vowel_swap: '元音混淆',
    suffix_form: '词尾/词形',
    omitted_letter: '漏写/静音字母',
    transposition: '相邻字母颠倒',
    collocation_prep: '介词/搭配误用'
  };
  const TYPO_PREP_PARTICLE_SET = new Set([
    'in', 'on', 'at', 'to', 'for', 'of', 'with', 'from', 'by', 'into', 'onto',
    'over', 'under', 'about', 'against', 'through', 'between', 'among', 'upon',
    'as', 'up', 'out', 'off', 'down', 'away', 'around', 'towards', 'toward',
    'across', 'during', 'without', 'within', 'beyond', 'a', 'an', 'the'
  ]);
  const TYPO_SUFFIX_GROUPS = [
    ['ance', 'ence'], ['ant', 'ent'], ['able', 'ible'],
    ['tion', 'sion', 'cian'], ['ary', 'ery', 'ory'],
    ['ar', 'er', 'or'], ['al', 'el', 'le'], ['ic', 'ical']
  ];

  function _typoEditDist(a, b) {
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    let prev = new Array(n + 1);
    let cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) {
        cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
      }
      const tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }

  function _typoIsSubseq(shorter, longer) {
    let i = 0;
    for (let j = 0; j < longer.length && i < shorter.length; j++) {
      if (shorter[i] === longer[j]) i++;
    }
    return i === shorter.length;
  }

  function _classifySingleWordTypo(g, e) {
    if (!g || !e || g === e) return null;
    // 1. Adjacent letter transposition (e.g. recieve -> receive, freind -> friend)
    if (g.length === e.length && g.length >= 2) {
      let diff = 0;
      while (diff < g.length && g[diff] === e[diff]) diff++;
      if (diff + 1 < g.length && g[diff] === e[diff + 1] && g[diff + 1] === e[diff] && g.slice(diff + 2) === e.slice(diff + 2)) {
        return 'transposition';
      }
    }
    // 2. Double letter missing/extra/shifted (e.g. accomodation, dispposal, writting, sattelite)
    if (g.replace(/(.)\1+/g, '$1') === e.replace(/(.)\1+/g, '$1')) return 'double_letter';
    if (Math.abs(g.length - e.length) === 1) {
      const longer = g.length > e.length ? g : e;
      const shorter = g.length > e.length ? e : g;
      let idx = 0;
      while (idx < shorter.length && longer[idx] === shorter[idx]) idx++;
      if (longer.slice(0, idx) + longer.slice(idx + 1) === shorter && (longer[idx] === longer[idx - 1] || longer[idx] === longer[idx + 1])) {
        return 'double_letter';
      }
    }
    // 3. Suffix / inflectional form confusion (e.g. maintenence, accessable, erotion, students/student)
    for (let gi = 0; gi < TYPO_SUFFIX_GROUPS.length; gi++) {
      const grp = TYPO_SUFFIX_GROUPS[gi];
      for (let a = 0; a < grp.length; a++) {
        if (!g.endsWith(grp[a]) || g.length - grp[a].length < 3) continue;
        const gStem = g.slice(0, -grp[a].length);
        for (let b = 0; b < grp.length; b++) {
          if (a !== b && e.endsWith(grp[b]) && e.slice(0, -grp[b].length) === gStem) return 'suffix_form';
        }
      }
    }
    let lcp = 0;
    while (lcp < g.length && lcp < e.length && g[lcp] === e[lcp]) lcp++;
    let lcs = 0;
    while (lcs < g.length - lcp && lcs < e.length - lcp && g[g.length - 1 - lcs] === e[e.length - 1 - lcs]) lcs++;
    if (lcp >= 3 && lcp >= Math.floor(Math.min(g.length, e.length) * 0.55) && lcs <= 1) {
      const gt = g.slice(lcp);
      const et = e.slice(lcp);
      const suffRe = /^(?:s|es|d|ed|ing|er|or|ly|ally|al|ic|ion|tion|sion|ment|ness|ity|ty|ive|ful|full|less|ous|able|ible|ance|ence|ant|ent|y|ies|ied|ier|ily|ys|yed|e)$/;
      if ((!gt || suffRe.test(gt)) && (!et || suffRe.test(et))) return 'suffix_form';
    }
    // 4. Vowel swap (e.g. seperate -> separate, restorant -> restaurant, definately -> definitely)
    const gCons = g.replace(/[aeiouy]/g, '');
    const eCons = e.replace(/[aeiouy]/g, '');
    if (gCons.length >= 1 && gCons === eCons) return 'vowel_swap';
    if (g.length === e.length) {
      let diffs = 0;
      let allVowel = true;
      for (let i = 0; i < g.length; i++) {
        if (g[i] !== e[i]) {
          diffs++;
          if (!/[aeiouy]/.test(g[i]) || !/[aeiouy]/.test(e[i])) { allVowel = false; break; }
        }
      }
      if (diffs >= 1 && diffs <= 2 && allVowel) return 'vowel_swap';
    }
    // 5. Omitted / silent letter (e.g. enviroment, goverment, exibition, labratory, receit, wensday)
    if (g.length < e.length && (e.length - g.length) <= Math.max(2, Math.floor(e.length * 0.35))) {
      if (_typoIsSubseq(g, e) || _typoEditDist(g, e) <= 2) return 'omitted_letter';
    }
    return null;
  }

  function _classifyTypoPair(typoRaw, targetRaw) {
    const clean = s => String(s || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\u2026|\.{2,}/g, ' ')
      .replace(/\b(?:sb|sth)\.?\b/gi, ' ')
      .toLowerCase()
      .replace(/[^a-z0-9'\s/-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const got = clean(typoRaw);
    const rawTgt = String(targetRaw || '');
    const tgtClean = clean(rawTgt);
    if (!got || !rawTgt || got === tgtClean) return null;
    const cands = rawTgt.split(/\s+\/\s+/).map(clean).filter(Boolean);
    if (!cands.length) return null;
    let exp = cands[0];
    if (cands.length > 1) {
      let bestD = Infinity;
      for (let i = 0; i < cands.length; i++) {
        const d = _typoEditDist(got, cands[i]);
        if (d < bestD) { bestD = d; exp = cands[i]; }
      }
    }
    if (got === exp) return null;
    const gToks = got.split(' ').filter(Boolean);
    const eToks = exp.split(' ').filter(Boolean);
    if (gToks.length === 1 && eToks.length === 1) {
      return _classifySingleWordTypo(gToks[0], eToks[0]);
    }
    // Token-level alignment: strip matching prefix/suffix words so spelling errors inside
    // multi-word phrases (e.g. "waste dispposal", "in writting") classify as spelling, not collocation!
    let si = 0;
    while (si < gToks.length && si < eToks.length && gToks[si] === eToks[si]) si++;
    let ge = gToks.length;
    let ee = eToks.length;
    while (ge > si && ee > si && gToks[ge - 1] === eToks[ee - 1]) { ge--; ee--; }
    const gRem = gToks.slice(si, ge);
    const eRem = eToks.slice(si, ee);
    if (!gRem.length && !eRem.length) return null;
    if (gRem.length === 1 && eRem.length === 1) {
      if (TYPO_PREP_PARTICLE_SET.has(gRem[0]) && TYPO_PREP_PARTICLE_SET.has(eRem[0])) return 'collocation_prep';
      const sw = _classifySingleWordTypo(gRem[0], eRem[0]);
      if (sw) return sw;
      return 'collocation_prep';
    }
    if (gRem.length === eRem.length && gRem.length <= 3) {
      let firstSpell = null;
      let allSpell = true;
      for (let i = 0; i < gRem.length; i++) {
        if (gRem[i] === eRem[i]) continue;
        if (TYPO_PREP_PARTICLE_SET.has(gRem[i]) || TYPO_PREP_PARTICLE_SET.has(eRem[i])) {
          allSpell = false;
          break;
        }
        const sw = _classifySingleWordTypo(gRem[i], eRem[i]);
        if (!sw) { allSpell = false; break; }
        if (!firstSpell) firstSpell = sw;
      }
      if (allSpell && firstSpell) return firstSpell;
    }
    return 'collocation_prep';
  }

  function classifyTypoPatterns(data, modFilter) {
    const src = data || (typeof getMergedData === 'function' ? getMergedData() : null);
    const srsMap = (src && src.srs && typeof src.srs === 'object')
      ? src.srs
      : ((src && typeof src === 'object' && !Array.isArray(src)) ? src : {});
    const buckets = {};
    Object.keys(TYPO_PATTERN_META).forEach(k => {
      buckets[k] = { key: k, label: TYPO_PATTERN_META[k], count: 0, examples: [] };
    });
    let totalErrors = 0;
    let leechCount = 0;
    const keys = Object.keys(srsMap);
    for (let i = 0; i < keys.length; i++) {
      const entry = srsMap[keys[i]];
      if (!entry || !entry.w) continue;
      if (modFilter && entry.mod !== modFilter) continue;
      if (isLeechSrsEntry(entry)) leechCount++;
      if (!Array.isArray(entry.recentTypos) || !entry.recentTypos.length) continue;
      const wNorm = String(entry.w || '').trim().toLowerCase();
      for (let ti = 0; ti < entry.recentTypos.length; ti++) {
        const typo = String(entry.recentTypos[ti] || '').trim();
        if (!typo || typo.toLowerCase() === wNorm) continue;
        const pat = _classifyTypoPair(typo, entry.w);
        if (!pat || !buckets[pat]) continue;
        totalErrors++;
        buckets[pat].count++;
        const ex = `${typo} → ${entry.w}`;
        if (buckets[pat].examples.length < 3 && !buckets[pat].examples.includes(ex)) {
          buckets[pat].examples.push(ex);
        }
      }
    }
    const topPatterns = Object.keys(buckets)
      .map(k => buckets[k])
      .filter(b => b.count > 0)
      .sort((a, b) => b.count - a.count);
    return { totalErrors, leechCount, topPatterns };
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

  function getDueSrsList(data, modFilter, opts) {
    const d = data || getMergedData();
    const o = (opts && typeof opts === 'object') ? opts : {};
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today)) ? o.today : getTodayIso();
    const aheadDays = Math.max(0, Math.min(7, Math.round(Number(o.aheadDays) || 0)));
    const cutoffIso = aheadDays > 0 ? addDaysIso(today, aheadDays) : today;
    const list = [];
    Object.keys((d && d.srs) || {}).forEach(key => {
      const entry = d.srs[key];
      if (!entry || !entry.w) return;
      if (modFilter && entry.mod !== modFilter) return;
      if (aheadDays > 0 && (Number(entry.level) || 1) >= 2) {
        const entryUpdated = String(entry.updated || (entry.updatedAt ? isoTimestampToLocalDate(String(entry.updatedAt)) : ''));
        if (entryUpdated === today) return;
      }
      if (entry.level === 1 || !entry.due || entry.due <= cutoffIso) {
        list.push({
          ...entry,
          m: getWordMeaning(entry.mod, entry.w, entry)
        });
      }
    });
    const tierRank = lv => (lv === 1 ? 0 : (lv === 2 ? 1 : 2));
    list.sort((a, b) => {
      const la = Number(a.level) || 1;
      const lb = Number(b.level) || 1;
      const ra = tierRank(la);
      const rb = tierRank(lb);
      if (ra !== rb) return ra - rb;
      if (ra === 0) {
        if ((b.wrong || 0) !== (a.wrong || 0)) return (b.wrong || 0) - (a.wrong || 0);
        const ua = String(a.updated || a.updatedAt || '');
        const ub = String(b.updated || b.updatedAt || '');
        if (ua !== ub) return ua.localeCompare(ub);
        const da = String(a.due || '');
        const db = String(b.due || '');
        if (da !== db) return da.localeCompare(db);
        return String(a.w || '').localeCompare(String(b.w || ''));
      }
      if (ra === 1) {
        const da = String(a.due || '');
        const db = String(b.due || '');
        if (da !== db) return da.localeCompare(db);
        if ((b.wrong || 0) !== (a.wrong || 0)) return (b.wrong || 0) - (a.wrong || 0);
        const ua = String(a.updated || a.updatedAt || '');
        const ub = String(b.updated || b.updatedAt || '');
        if (ua !== ub) return ua.localeCompare(ub);
        return String(a.w || '').localeCompare(String(b.w || ''));
      }
      const da = String(a.due || '');
      const db = String(b.due || '');
      if (da !== db) return da.localeCompare(db);
      if (la !== lb) return la - lb;
      if ((b.wrong || 0) !== (a.wrong || 0)) return (b.wrong || 0) - (a.wrong || 0);
      return String(a.w || '').localeCompare(String(b.w || ''));
    });
    return list;
  }

  function getDailyReviewCap(data) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : null);
    let rawPlan = (d && d.studyPlan) || (d && d.meta && d.meta.studyPlan) || null;
    if (!rawPlan && data && typeof getMergedData === 'function') {
      const merged = getMergedData();
      rawPlan = (merged && merged.studyPlan) || (merged && merged.meta && merged.meta.studyPlan) || null;
    }
    if (!rawPlan && typeof getMergedData !== 'function') {
      rawPlan = (typeof localState !== 'undefined' && localState && localState.studyPlan) ||
        (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.studyPlan) ||
        null;
    }
    return normalizeDailyReviewCap(rawPlan && rawPlan.dailyReviewCap);
  }

  function getReviewedTodayForMod(data, mod, todayIso) {
    const d = data || {};
    const today = todayIso || getTodayIso();
    const dailyLog = d.dailyLog || (d.meta && d.meta.dailyLog) || {};
    const todayRec = dailyLog[today];
    const fromLog = (todayRec && todayRec.byModReview && Number(todayRec.byModReview[mod])) || 0;
    const uiMem = d.uiMemory || (d.meta && d.meta.uiMemory) || {};
    const track = (uiMem.srsTodayTrack && uiMem.srsTodayTrack.date === today) ? uiMem.srsTodayTrack : null;
    let fromTrack = 0;
    if (track && Array.isArray(track.creditedReview)) {
      const prefix = `w:${mod}:`;
      for (let i = 0; i < track.creditedReview.length; i++) {
        if (String(track.creditedReview[i] || '').startsWith(prefix)) fromTrack++;
      }
    }
    return Math.max(0, Math.round(Math.max(fromLog, fromTrack)));
  }

  function getAheadReviewedTodayForMod(data, mod, todayIso) {
    const d = data || {};
    const today = todayIso || getTodayIso();
    const dailyLog = d.dailyLog || (d.meta && d.meta.dailyLog) || {};
    const todayRec = dailyLog[today];
    const fromLog = (todayRec && todayRec.byModAheadReview && Number(todayRec.byModAheadReview[mod])) || 0;
    const uiMem = d.uiMemory || (d.meta && d.meta.uiMemory) || {};
    const track = (uiMem.srsTodayTrack && uiMem.srsTodayTrack.date === today) ? uiMem.srsTodayTrack : null;
    let fromTrack = 0;
    if (track && Array.isArray(track.creditedAheadReview)) {
      const prefix = `w:${mod}:`;
      for (let i = 0; i < track.creditedAheadReview.length; i++) {
        if (String(track.creditedAheadReview[i] || '').startsWith(prefix)) fromTrack++;
      }
    }
    return Math.max(0, Math.round(Math.max(fromLog, fromTrack)));
  }

  function _computeCompletedAheadReviewsTodayForMod(data, mod, todayIso, dueListOpt) {
    if (!mod || !MODULE_ORDER.includes(mod)) {
      return { aheadReviewedToday: 0, aheadReviewedStillUrgent: 0, completedAheadReviewsToday: 0 };
    }
    const d = (data && typeof data === 'object') ? data : {};
    const today = (typeof todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)) ? todayIso : getTodayIso();
    const aheadReviewedToday = getAheadReviewedTodayForMod(d, mod, today);
    if (aheadReviewedToday <= 0) {
      return { aheadReviewedToday: 0, aheadReviewedStillUrgent: 0, completedAheadReviewsToday: 0 };
    }
    const uiMemForTrack = d.uiMemory || (d.meta && d.meta.uiMemory) || {};
    const srsTrackToday = (uiMemForTrack.srsTodayTrack && uiMemForTrack.srsTodayTrack.date === today)
      ? uiMemForTrack.srsTodayTrack
      : null;
    const creditedAheadSet = new Set(Array.isArray(srsTrackToday && srsTrackToday.creditedAheadReview) ? srsTrackToday.creditedAheadReview : []);
    let rawAheadStillUrgent = 0;
    if (creditedAheadSet.size > 0) {
      const checkItem = item => {
        if (!item || !item.w) return;
        if (item.mod && item.mod !== mod) return;
        if ((Number(item.level) || 1) !== 1) return;
        const itemUpd = String(item.updated || (item.updatedAt ? isoTimestampToLocalDate(String(item.updatedAt)) : ''));
        if (itemUpd === today) {
          const k = srsKey(item.mod || mod, item.w);
          if (creditedAheadSet.has(k)) rawAheadStillUrgent++;
        }
      };
      if (Array.isArray(dueListOpt)) {
        for (let i = 0; i < dueListOpt.length; i++) checkItem(dueListOpt[i]);
      } else {
        const srsMap = d.srs || (d.meta && d.meta.srs) || {};
        const keys = Object.keys(srsMap);
        for (let i = 0; i < keys.length; i++) checkItem(srsMap[keys[i]]);
      }
    }
    const aheadReviewedStillUrgent = Math.min(aheadReviewedToday, rawAheadStillUrgent);
    const completedAheadReviewsToday = Math.max(0, aheadReviewedToday - aheadReviewedStillUrgent);
    return { aheadReviewedToday, aheadReviewedStillUrgent, completedAheadReviewsToday };
  }

  function _computeCompletedReviewsTodayForMod(data, mod, todayIso, dueListOpt) {
    if (!mod || !MODULE_ORDER.includes(mod)) {
      return { reviewedToday: 0, reviewedStillUrgent: 0, completedReviewsToday: 0 };
    }
    const d = (data && typeof data === 'object') ? data : {};
    const today = (typeof todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)) ? todayIso : getTodayIso();
    const reviewedToday = getReviewedTodayForMod(d, mod, today);
    if (reviewedToday <= 0) {
      return { reviewedToday: 0, reviewedStillUrgent: 0, completedReviewsToday: 0 };
    }
    const uiMemForTrack = d.uiMemory || (d.meta && d.meta.uiMemory) || {};
    const srsTrackToday = (uiMemForTrack.srsTodayTrack && uiMemForTrack.srsTodayTrack.date === today)
      ? uiMemForTrack.srsTodayTrack
      : null;
    const creditedRevSet = new Set(Array.isArray(srsTrackToday && srsTrackToday.creditedReview) ? srsTrackToday.creditedReview : []);
    const creditedNewSet = new Set(Array.isArray(srsTrackToday && srsTrackToday.creditedNew) ? srsTrackToday.creditedNew : []);

    let rawReviewedStillUrgent = 0;
    const checkItem = item => {
      if (!item || !item.w) return;
      if (item.mod && item.mod !== mod) return;
      if ((Number(item.level) || 1) !== 1) return;
      const itemUpd = String(item.updated || (item.updatedAt ? isoTimestampToLocalDate(String(item.updatedAt)) : ''));
      if (itemUpd === today) {
        const k = srsKey(item.mod || mod, item.w);
        if (srsTrackToday ? creditedRevSet.has(k) : !creditedNewSet.has(k)) {
          rawReviewedStillUrgent++;
        }
      }
    };

    if (Array.isArray(dueListOpt)) {
      for (let i = 0; i < dueListOpt.length; i++) checkItem(dueListOpt[i]);
    } else {
      const srsMap = d.srs || (d.meta && d.meta.srs) || {};
      const keys = Object.keys(srsMap);
      for (let i = 0; i < keys.length; i++) checkItem(srsMap[keys[i]]);
    }

    const reviewedStillUrgent = Math.min(reviewedToday, rawReviewedStillUrgent);
    const completedReviewsToday = Math.max(0, reviewedToday - reviewedStillUrgent);
    return { reviewedToday, reviewedStillUrgent, completedReviewsToday };
  }

  function getEffectiveDayModCap(planOrData, iso, mod, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const hasInput = Boolean(planOrData && typeof planOrData === 'object');
    const isDataObj = Boolean(
      hasInput && (
        Object.prototype.hasOwnProperty.call(planOrData, 'srs') ||
        Object.prototype.hasOwnProperty.call(planOrData, 'dailyLog') ||
        Object.prototype.hasOwnProperty.call(planOrData, 'studyPlan') ||
        Object.prototype.hasOwnProperty.call(planOrData, 'meta') ||
        Object.prototype.hasOwnProperty.call(planOrData, 'uiMemory')
      )
    );
    const dataObj = (o.data && typeof o.data === 'object')
      ? o.data
      : (isDataObj ? planOrData : (!hasInput ? (typeof getMergedData === 'function' ? getMergedData() : {}) : null));
    const planObj = isDataObj
      ? (planOrData.studyPlan || (planOrData.meta && planOrData.meta.studyPlan) || null)
      : (hasInput ? planOrData : (dataObj && (dataObj.studyPlan || (dataObj.meta && dataObj.meta.studyPlan)) || null));

    const cap = (o.cap !== undefined && o.cap !== null && !isNaN(Number(o.cap)))
      ? normalizeDailyReviewCap(o.cap)
      : (planObj && planObj.dailyReviewCap !== undefined
        ? normalizeDailyReviewCap(planObj.dailyReviewCap)
        : getDailyReviewCap(dataObj));
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today))
      ? o.today
      : getTodayIso();
    const targetIso = (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso))
      ? iso
      : today;
    const overrides = (o.dayOverrides && typeof o.dayOverrides === 'object')
      ? o.dayOverrides
      : ((planObj && planObj.dayOverrides && typeof planObj.dayOverrides === 'object')
        ? planObj.dayOverrides
        : {});
    const rawOv = overrides[targetIso];
    const override = (rawOv === 'off' || rawOv === 'light') ? rawOv : '';
    const isOffDay = override === 'off';
    const isLightDay = override === 'light';
    const effectiveCap = isOffDay ? 0 : (isLightDay ? Math.min(8, cap) : cap);

    let reviewedToday = 0;
    let reviewedStillUrgent = 0;
    let completedReviewsToday = 0;
    if (
      targetIso === today &&
      o.subtractReviewedToday !== false &&
      mod &&
      MODULE_ORDER.includes(mod) &&
      dataObj
    ) {
      const doneStats = _computeCompletedReviewsTodayForMod(dataObj, mod, today);
      reviewedToday = doneStats.reviewedToday;
      reviewedStillUrgent = doneStats.reviewedStillUrgent;
      completedReviewsToday = doneStats.completedReviewsToday;
    }

    const remainingCap = isOffDay
      ? 0
      : Math.max(0, effectiveCap - (targetIso === today && o.subtractReviewedToday !== false ? completedReviewsToday : 0));

    return {
      cap,
      effectiveCap,
      remainingCap,
      completedReviewsToday,
      reviewedToday,
      reviewedStillUrgent,
      override,
      isOffDay,
      isLightDay,
      iso: targetIso,
      mod: mod || ''
    };
  }

  function getDailyReviewPartition(data, mod, opts) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { srs: {}, dailyLog: {}, uiMemory: {} });
    const o = (opts && typeof opts === 'object') ? opts : {};
    const cap = getDailyReviewCap(d);
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today)) ? o.today : getTodayIso();
    const aheadDays = Math.max(0, Math.min(7, Math.round(Number(o.aheadDays) || 0)));
    const aheadMode = (aheadDays > 0 && o.aheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined';
    const cutoffIso = aheadDays > 0 ? addDaysIso(today, aheadDays) : today;
    const todayOverride = o.ignoreDayOverride ? '' : _getDayOverrideFromData(d, today);
    const isTodayLight = todayOverride === 'light';
    const isTodayOff = todayOverride === 'off';
    const isLightDay = aheadDays === 0 && isTodayLight;
    const isOffDay = aheadDays === 0 && isTodayOff;

    const computeEffectiveCap = () => {
      if (aheadDays === 0) {
        return isTodayLight ? Math.min(8, cap) : cap;
      }
      if (aheadMode === 'tomorrow_only') {
        return cap * aheadDays;
      }
      const todayCap = isTodayOff ? 0 : (isTodayLight ? Math.min(8, cap) : cap);
      return todayCap + cap * aheadDays;
    };

    if (!mod) {
      const requiredList = [];
      const bufferedList = [];
      let reviewedToday = 0;
      let reviewedStillUrgent = 0;
      let aheadReviewedToday = 0;
      let urgentL1L2Count = 0;
      let aheadOnlyCount = 0;
      let aheadOnlyCountUncapped = 0;
      MODULE_ORDER.forEach(m => {
        const part = getDailyReviewPartition(d, m, o);
        reviewedToday += part.reviewedToday;
        reviewedStillUrgent += part.reviewedStillUrgent || 0;
        aheadReviewedToday += part.aheadReviewedToday || 0;
        urgentL1L2Count += part.urgentL1L2Count;
        aheadOnlyCount += part.aheadOnlyCount || 0;
        aheadOnlyCountUncapped += part.aheadOnlyCountUncapped || 0;
        requiredList.push(...part.requiredList);
        bufferedList.push(...part.bufferedList);
      });
      const fullOrderedList = [...requiredList, ...bufferedList];
      const starvedAheadCount = Math.max(0, aheadOnlyCountUncapped - aheadOnlyCount);
      return {
        cap,
        effectiveCap: computeEffectiveCap(),
        aheadDays,
        aheadMode,
        aheadOnlyCount,
        aheadOnlyCountUncapped,
        starvedAheadCount,
        isLightDay,
        isOffDay,
        reviewsOptional: isOffDay,
        reviewedToday,
        reviewedStillUrgent,
        completedReviewsToday: Math.max(0, reviewedToday - reviewedStillUrgent),
        aheadReviewedToday,
        totalDue: fullOrderedList.length,
        urgentL1L2Count,
        requiredCount: requiredList.length,
        bufferedCount: bufferedList.length,
        requiredList,
        bufferedList,
        fullOrderedList,
        reviewQuotaMet: requiredList.length === 0
      };
    }

    const rawDueOrdered = getDueSrsList(d, mod, { aheadDays, today });
    const fullOrderedList = (aheadDays > 0 && aheadMode === 'tomorrow_only')
      ? rawDueOrdered.filter(item => Boolean(item && item.due && item.due > today && item.due <= cutoffIso))
      : rawDueOrdered;

    const doneStats = _computeCompletedReviewsTodayForMod(d, mod, today, rawDueOrdered);
    const reviewedToday = doneStats.reviewedToday;
    const reviewedStillUrgent = doneStats.reviewedStillUrgent;
    const completedReviewsToday = doneStats.completedReviewsToday;
    const aheadDoneStats = _computeCompletedAheadReviewsTodayForMod(d, mod, today, rawDueOrdered);
    const aheadReviewedToday = aheadDoneStats.aheadReviewedToday;
    const completedAheadReviewsToday = aheadDoneStats.completedAheadReviewsToday;

    const urgentL1L2 = [];
    const matureDue = [];
    let aheadOnlyCountUncapped = 0;
    for (let i = 0; i < fullOrderedList.length; i++) {
      const item = fullOrderedList[i];
      if (aheadDays > 0 && item.due && item.due > today) aheadOnlyCountUncapped++;
      const lv = Number(item.level) || 1;
      if (lv <= 2) {
        urgentL1L2.push(item);
      } else {
        matureDue.push(item);
      }
    }

    const effectiveCap = computeEffectiveCap();
    const usedTodayForSlots = (aheadDays > 0 && aheadMode === 'tomorrow_only')
      ? aheadReviewedToday
      : (aheadDays > 0 ? (completedReviewsToday + completedAheadReviewsToday) : completedReviewsToday);
    const l3Slots = Math.max(0, effectiveCap - usedTodayForSlots - urgentL1L2.length);
    const requiredMature = matureDue.slice(0, l3Slots);
    const bufferedList = matureDue.slice(l3Slots);
    const requiredList = [...urgentL1L2, ...requiredMature];
    let aheadOnlyCount = 0;
    if (aheadDays > 0) {
      for (let i = 0; i < requiredList.length; i++) {
        if (requiredList[i].due && requiredList[i].due > today) aheadOnlyCount++;
      }
    }
    const starvedAheadCount = Math.max(0, aheadOnlyCountUncapped - aheadOnlyCount);
    return {
      cap,
      effectiveCap,
      aheadDays,
      aheadMode,
      aheadOnlyCount,
      aheadOnlyCountUncapped,
      starvedAheadCount,
      isLightDay,
      isOffDay,
      reviewsOptional: isOffDay,
      reviewedToday,
      reviewedStillUrgent,
      completedReviewsToday,
      aheadReviewedToday,
      totalDue: fullOrderedList.length,
      urgentL1L2Count: urgentL1L2.length,
      requiredCount: requiredList.length,
      bufferedCount: bufferedList.length,
      requiredList,
      bufferedList,
      fullOrderedList,
      reviewQuotaMet: requiredList.length === 0
    };
  }

  function getReviewAheadSummary(data, aheadDaysOpt) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { srs: {} });
    const aheadDays = Math.max(1, Math.min(7, Math.round(Number(aheadDaysOpt) || 1)));
    const today = getTodayIso();
    const cutoffIso = addDaysIso(today, aheadDays);
    const byMod = {};
    const aheadOnlyByMod = {};
    const aheadOnlyUncappedByMod = {};
    const starvedAheadByMod = {};
    const tomorrowOnlyByMod = {};
    let total = 0;
    let aheadOnlyTotal = 0;
    let aheadOnlyTotalUncapped = 0;
    let starvedAheadTotal = 0;
    let tomorrowOnlyTotal = 0;
    let topMod = 'listening';
    let topCnt = -1;
    let topTomorrowMod = 'listening';
    let topTomorrowCnt = -1;
    MODULE_ORDER.forEach(m => {
      const part = getDailyReviewPartition(d, m, { aheadDays, today, aheadMode: 'combined' });
      const tomPart = getDailyReviewPartition(d, m, { aheadDays, today, aheadMode: 'tomorrow_only' });
      byMod[m] = part.requiredCount;
      aheadOnlyByMod[m] = part.aheadOnlyCount || 0;
      aheadOnlyUncappedByMod[m] = part.aheadOnlyCountUncapped || 0;
      starvedAheadByMod[m] = part.starvedAheadCount || 0;
      tomorrowOnlyByMod[m] = tomPart.requiredCount || 0;
      total += part.requiredCount;
      aheadOnlyTotal += part.aheadOnlyCount || 0;
      aheadOnlyTotalUncapped += part.aheadOnlyCountUncapped || 0;
      starvedAheadTotal += part.starvedAheadCount || 0;
      tomorrowOnlyTotal += tomPart.requiredCount || 0;
      if (part.requiredCount > topCnt) {
        topCnt = part.requiredCount;
        topMod = m;
      }
      if ((tomPart.requiredCount || 0) > topTomorrowCnt) {
        topTomorrowCnt = tomPart.requiredCount || 0;
        topTomorrowMod = m;
      }
    });
    return {
      aheadDays,
      cutoffIso,
      total,
      aheadOnlyTotal,
      aheadOnlyTotalUncapped,
      starvedAheadTotal,
      starvedAheadByMod,
      tomorrowOnlyTotal,
      tomorrowOnlyByMod,
      byMod,
      aheadOnlyByMod,
      aheadOnlyUncappedByMod,
      topMod,
      topTomorrowMod: topTomorrowCnt > 0 ? topTomorrowMod : topMod
    };
  }

  function inspectUpcomingReviewPeaks(data, daysAhead, opts) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { srs: {} });
    const o = (opts && typeof opts === 'object') ? opts : {};
    const horizon = Math.max(1, Math.round(Number(daysAhead) || 14));
    const cap = (o.cap !== undefined && o.cap !== null && !isNaN(Number(o.cap)))
      ? normalizeDailyReviewCap(o.cap)
      : getDailyReviewCap(d);
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today))
      ? o.today
      : getTodayIso();
    const endDate = addDaysIso(today, horizon);

    const byDate = {};
    const l3ByDateMod = {};
    for (let i = 0; i <= horizon; i++) {
      const iso = addDaysIso(today, i);
      byDate[iso] = {
        total: 0,
        maxMod: 0,
        maxModName: '',
        movableExcess: 0,
        byMod: { listening: 0, reading: 0, writing: 0, speaking: 0 }
      };
      l3ByDateMod[iso] = { listening: 0, reading: 0, writing: 0, speaking: 0 };
    }

    const srsMap = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};
    Object.keys(srsMap).forEach(k => {
      const entry = srsMap[k];
      if (!entry || !entry.w || !MODULE_ORDER.includes(entry.mod)) return;
      const lv = Number(entry.level) || 1;
      const rawDue = (typeof entry.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.due)) ? entry.due : today;
      const effDue = (lv === 1 || rawDue < today) ? today : rawDue;
      if (effDue < today || effDue > endDate) return;
      const bucket = byDate[effDue];
      if (!bucket) return;
      bucket.total++;
      bucket.byMod[entry.mod]++;
      if (lv >= 3) l3ByDateMod[effDue][entry.mod]++;
    });

    const rawOverrides = (o.dayOverrides && typeof o.dayOverrides === 'object')
      ? o.dayOverrides
      : ((d && d.studyPlan && d.studyPlan.dayOverrides && typeof d.studyPlan.dayOverrides === 'object')
        ? d.studyPlan.dayOverrides
        : {});
    const rawExamDate = typeof o.examDate === 'string'
      ? o.examDate.trim()
      : String((d && d.studyPlan && d.studyPlan.examDate) || '').trim();
    const validExamDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExamDate) ? rawExamDate : '';

    let peakDate = '';
    let peakTotal = 0;
    let maxModPeak = 0;
    let maxModPeakDate = '';
    let maxModPeakMod = '';
    let maxModOverCapRatio = 0;
    let dayOverTotalCap = false;
    let totalBufferedToday = 0;
    let movableExcessCount = 0;
    let offDayMovableCount = 0;
    let lightDayMovableCount = 0;
    let offPeakDate = '';
    let lightPeakDate = '';

    for (let i = 0; i <= horizon; i++) {
      const iso = addDaysIso(today, i);
      const b = byDate[iso];
      const dayOv = (rawOverrides && (rawOverrides[iso] === 'off' || rawOverrides[iso] === 'light'))
        ? rawOverrides[iso]
        : '';
      const isOff = dayOv === 'off';
      const isLight = dayOv === 'light';
      let dayMax = 0;
      let dayMaxMod = '';
      let dayMovableExcess = 0;
      let dayOffMovable = 0;
      let dayLightMovable = 0;
      let dayRemTotalCap = 0;

      MODULE_ORDER.forEach(m => {
        const cnt = b.byMod[m] || 0;
        const l3Cnt = l3ByDateMod[iso][m] || 0;
        const capInfo = getEffectiveDayModCap(d, iso, m, {
          cap,
          dayOverrides: rawOverrides,
          today,
          subtractReviewedToday: true
        });
        const effRemCap = capInfo.remainingCap;
        dayRemTotalCap += effRemCap;

        if (cnt > dayMax) {
          dayMax = cnt;
          dayMaxMod = m;
        }
        const excess = Math.max(0, cnt - effRemCap);
        const movable = Math.min(l3Cnt, excess);
        dayMovableExcess += movable;
        if (isOff) dayOffMovable += movable;
        else if (isLight) dayLightMovable += movable;

        if (!isOff && !isLight && capInfo.effectiveCap > 0) {
          const loadForRatio = cnt + (i === 0 ? capInfo.completedReviewsToday : 0);
          const ratio = loadForRatio / capInfo.effectiveCap;
          if (ratio > maxModOverCapRatio) maxModOverCapRatio = ratio;
        }

        if (i === 0) {
          const urgentCnt = Math.max(0, cnt - l3Cnt);
          const l3Slots = Math.max(0, effRemCap - urgentCnt);
          totalBufferedToday += Math.max(0, l3Cnt - l3Slots);
        }
      });

      if (!isOff && !isLight && b.total > dayRemTotalCap) {
        dayOverTotalCap = true;
      }

      b.maxMod = dayMax;
      b.maxModName = dayMaxMod;
      b.movableExcess = dayMovableExcess;
      b.isOffDay = isOff;
      b.isLightDay = isLight;
      movableExcessCount += dayMovableExcess;
      offDayMovableCount += dayOffMovable;
      lightDayMovableCount += dayLightMovable;
      if (dayOffMovable > 0 && !offPeakDate) offPeakDate = iso;
      if (dayLightMovable > 0 && !lightPeakDate) lightPeakDate = iso;
      if (b.total > peakTotal) {
        peakTotal = b.total;
        peakDate = iso;
      }
      if (dayMax > maxModPeak) {
        maxModPeak = dayMax;
        maxModPeakDate = iso;
        maxModPeakMod = dayMaxMod;
      }
    }

    const offOrLightExcessCount = offDayMovableCount + lightDayMovableCount;

    // Honor examDate ceiling: within D-3 of exam, smoothing cannot shift beyond examDate - 3
    if (validExamDate && addDaysIso(validExamDate, -3) <= today) {
      return {
        hasPeak: false,
        canSmooth: false,
        rawPeakDetected: false,
        cap,
        daysAhead: horizon,
        peakDate,
        peakTotal,
        maxModPeak,
        maxModPeakDate,
        maxModPeakMod,
        maxModOverCapRatio: Math.round(maxModOverCapRatio * 100) / 100,
        dayOverTotalCap,
        totalBufferedToday,
        movableExcessCount,
        offDayMovableCount,
        lightDayMovableCount,
        offOrLightExcessCount,
        offPeakDate,
        lightPeakDate,
        dryRunMovedCount: 0,
        dryRunAfterPeak: peakTotal,
        dryRunOverCeilingL3Count: 0,
        maxL3ShiftDays: 0,
        unsmoothedRemainder: movableExcessCount,
        byDate
      };
    }

    const dryRes = smoothUpcomingSrsBacklog({
      data: d,
      cap,
      daysAhead: horizon,
      dayOverrides: rawOverrides,
      examDate: rawExamDate,
      today,
      dryRun: true
    });
    const dryRunMovedCount = Number(dryRes && dryRes.movedCount) || 0;
    const dryRunAfterPeak = Number(dryRes && dryRes.afterPeak) || 0;
    const dryRunOverCeilingL3Count = Number(dryRes && dryRes.overCeilingL3Count) || 0;
    const maxL3ShiftDays = Number(dryRes && dryRes.maxL3ShiftDays) || 0;
    const unsmoothedRemainder = Number(dryRes && dryRes.unsmoothedRemainder) || 0;
    const canSmooth = dryRunMovedCount > 0;
    const minMovesThreshold = Math.max(6, Math.round(cap * 0.25));
    const rawPeakDetected = Boolean(
      offOrLightExcessCount >= 1 ||
      (
        dryRunMovedCount >= minMovesThreshold &&
        (
          maxModOverCapRatio >= 1.4 ||
          dayOverTotalCap ||
          totalBufferedToday >= Math.ceil(cap * 1.5)
        )
      )
    );
    const hasPeak = Boolean(canSmooth && rawPeakDetected);

    return {
      hasPeak,
      canSmooth,
      rawPeakDetected,
      cap,
      daysAhead: horizon,
      peakDate,
      peakTotal,
      maxModPeak,
      maxModPeakDate,
      maxModPeakMod,
      maxModOverCapRatio: Math.round(maxModOverCapRatio * 100) / 100,
      dayOverTotalCap,
      totalBufferedToday,
      movableExcessCount,
      offDayMovableCount,
      lightDayMovableCount,
      offOrLightExcessCount,
      offPeakDate,
      lightPeakDate,
      dryRunMovedCount,
      dryRunAfterPeak,
      dryRunOverCeilingL3Count,
      maxL3ShiftDays,
      unsmoothedRemainder,
      byDate
    };
  }

  const SMOOTH_UNDO_SESSION_KEY = `${STORAGE_KEY}__smooth_undo_v1`;
  const MAX_SMOOTH_UNDO_STACK = 4;
  let _smoothUndoStack = [];

  function _isValidSmoothUndoSnap(snap) {
    return Boolean(snap && typeof snap === 'object' && Array.isArray(snap.entries) && snap.entries.length > 0);
  }

  function _normalizeSmoothUndoStack(rawParsed) {
    if (Array.isArray(rawParsed)) {
      return rawParsed.filter(_isValidSmoothUndoSnap).slice(-MAX_SMOOTH_UNDO_STACK);
    }
    if (rawParsed && typeof rawParsed === 'object' && Array.isArray(rawParsed.stack)) {
      return rawParsed.stack.filter(_isValidSmoothUndoSnap).slice(-MAX_SMOOTH_UNDO_STACK);
    }
    if (_isValidSmoothUndoSnap(rawParsed)) {
      return [rawParsed];
    }
    return [];
  }

  function _readSmoothUndoStackFromStorage() {
    const storages = [];
    try { if (typeof sessionStorage !== 'undefined' && sessionStorage) storages.push(sessionStorage); } catch (_e) {}
    try { if (typeof localStorage !== 'undefined' && localStorage) storages.push(localStorage); } catch (_e) {}
    for (let i = 0; i < storages.length; i++) {
      try {
        if (typeof storages[i].getItem !== 'function') continue;
        const raw = storages[i].getItem(SMOOTH_UNDO_SESSION_KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const stack = _normalizeSmoothUndoStack(parsed);
        if (stack.length > 0) return stack;
      } catch (_e) {}
    }
    return [];
  }

  (function hydrateSmoothUndoFromSession() {
    _smoothUndoStack = _readSmoothUndoStackFromStorage();
  })();

  function _persistSmoothUndoStack(stackArr) {
    const clean = (Array.isArray(stackArr) ? stackArr : []).filter(_isValidSmoothUndoSnap).slice(-MAX_SMOOTH_UNDO_STACK);
    _smoothUndoStack = clean;
    const serialized = clean.length > 0 ? JSON.stringify(clean) : '';
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        if (clean.length > 0 && typeof sessionStorage.setItem === 'function') {
          sessionStorage.setItem(SMOOTH_UNDO_SESSION_KEY, serialized);
        } else if (typeof sessionStorage.removeItem === 'function') {
          sessionStorage.removeItem(SMOOTH_UNDO_SESSION_KEY);
        }
      }
    } catch (_e) {}
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        if (clean.length > 0 && typeof localStorage.setItem === 'function') {
          localStorage.setItem(SMOOTH_UNDO_SESSION_KEY, serialized);
        } else if (typeof localStorage.removeItem === 'function') {
          localStorage.removeItem(SMOOTH_UNDO_SESSION_KEY);
        }
      }
    } catch (_e) {}
  }

  function _pushSmoothUndoSnapshot(snapObj) {
    if (!_isValidSmoothUndoSnap(snapObj)) return;
    if (!_smoothUndoStack.length) {
      _smoothUndoStack = _readSmoothUndoStackFromStorage();
    }
    const nextStack = [..._smoothUndoStack, snapObj].slice(-MAX_SMOOTH_UNDO_STACK);
    _persistSmoothUndoStack(nextStack);
  }

  function hasSmoothUndoSnapshot() {
    if (!_smoothUndoStack.length) {
      const hydrated = _readSmoothUndoStackFromStorage();
      if (hydrated.length) _smoothUndoStack = hydrated;
    }
    return _smoothUndoStack.length > 0;
  }

  function getSmoothUndoMeta() {
    if (!hasSmoothUndoSnapshot()) return null;
    const top = _smoothUndoStack[_smoothUndoStack.length - 1];
    const kind = top.kind || top.reason || 'smooth';
    return {
      createdAt: top.createdAt || '',
      kind,
      reason: kind,
      movedCount: Number(top.movedCount) || top.entries.length,
      beforePeak: Number(top.beforePeak) || 0,
      afterPeak: Number(top.afterPeak) || 0,
      stackDepth: _smoothUndoStack.length
    };
  }

  function undoSmoothUpcomingSrsBacklog() {
    if (!hasSmoothUndoSnapshot()) {
      return { restoredCount: 0, skippedStudiedCount: 0, remainingStackDepth: 0 };
    }
    const snap = _smoothUndoStack[_smoothUndoStack.length - 1];
    const remainingStack = _smoothUndoStack.slice(0, -1);
    const merged = getMergedData();
    const srsMap = (merged && merged.srs && typeof merged.srs === 'object') ? merged.srs : {};
    if (localState.srs === null) localState.srs = {};
    const nowSec = Math.floor(Date.now() / 1000);
    let restoredCount = 0;
    let skippedStudiedCount = 0;

    for (let i = 0; i < snap.entries.length; i++) {
      const it = snap.entries[i];
      if (!it || !it.key || !it.prevDue) continue;
      const cur = srsMap[it.key];
      if (!cur) continue;
      // Protect any word that the user already studied after smoothing (compare epoch seconds so ms/date-only tuple reload normalization never false-skips!)
      const curUpdAt = String(cur.updatedAt || '');
      const curUpd = String(cur.updated || '');
      const prevUpdSec = isoToEpochSec(it.prevUpdatedAt || it.prevUpdated || '');
      const curUpdSec = isoToEpochSec(curUpdAt || curUpd || '');
      const updChanged = (prevUpdSec > 0 && curUpdSec > 0)
        ? (curUpdSec !== prevUpdSec)
        : Boolean(
            (it.prevUpdatedAt && curUpdAt && curUpdAt !== it.prevUpdatedAt) ||
            (it.prevUpdated && curUpd && curUpd !== it.prevUpdated)
          );
      const studiedSince = Boolean(updChanged || cur.due !== it.nextDue);
      if (studiedSince) {
        skippedStudiedCount++;
        continue;
      }
      const curShiftSec = Math.max(0, Math.round(Number(cur.dueShiftSec) || 0));
      const nextShiftSec = Math.max(nowSec, curUpdSec + 1, curShiftSec + 1);
      localState.srs[it.key] = {
        ...cur,
        due: it.prevDue,
        dueShiftSec: nextShiftSec
      };
      markDirtySrsKey(it.key);
      restoredCount++;
    }

    _persistSmoothUndoStack(remainingStack);
    if (restoredCount > 0) {
      invalidateMergedCache();
      markDirty();
    }
    return {
      restoredCount,
      skippedStudiedCount,
      kind: snap.kind || snap.reason || 'smooth',
      remainingStackDepth: remainingStack.length
    };
  }

  function smoothUpcomingSrsBacklog(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const merged = o.data || getMergedData();
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today))
      ? o.today
      : getTodayIso();
    const cap = (o.cap !== undefined && o.cap !== null && !isNaN(Number(o.cap)))
      ? normalizeDailyReviewCap(o.cap)
      : getDailyReviewCap(merged);
    const scanDays = Math.max(1, Math.round(Number(o.daysAhead) || 14));
    const dryRun = Boolean(o.dryRun);
    const onlyOffOrLight = Boolean(o.onlyOffOrLight);
    const rawOverrides = (o.dayOverrides && typeof o.dayOverrides === 'object')
      ? o.dayOverrides
      : ((merged && merged.studyPlan && merged.studyPlan.dayOverrides && typeof merged.studyPlan.dayOverrides === 'object')
        ? merged.studyPlan.dayOverrides
        : {});

    const rawExamDate = typeof o.examDate === 'string'
      ? o.examDate.trim()
      : String((merged && merged.studyPlan && merged.studyPlan.examDate) || '').trim();
    const validExamDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExamDate) ? rawExamDate : '';
    const rawSprintBuf = (o.sprintBufferDays !== undefined && o.sprintBufferDays !== null && !isNaN(Number(o.sprintBufferDays)))
      ? Number(o.sprintBufferDays)
      : Number(merged && merged.studyPlan && merged.studyPlan.sprintBufferDays);
    const sprintBufferDays = (isFinite(rawSprintBuf) && rawSprintBuf >= 0) ? Math.min(30, Math.round(rawSprintBuf)) : 7;

    const defaultCeiling = addDaysIso(today, Math.max(scanDays + 21, 35));
    let maxDueDate = defaultCeiling;
    if (validExamDate && validExamDate >= today) {
      maxDueDate = addDaysIso(validExamDate, -3);
    }
    let preSprintLimit = addDaysIso(maxDueDate, 1);
    if (validExamDate && validExamDate >= today) {
      const sprintStart = addDaysIso(validExamDate, -sprintBufferDays);
      preSprintLimit = sprintStart <= maxDueDate ? sprintStart : maxDueDate;
    }

    const dayCapCache = new Map();
    const getDayModCapInfo = (iso, mod) => {
      const ck = `${iso}|${mod}`;
      if (!dayCapCache.has(ck)) {
        dayCapCache.set(ck, getEffectiveDayModCap(merged, iso, mod, {
          cap,
          dayOverrides: rawOverrides,
          today,
          subtractReviewedToday: true
        }));
      }
      return dayCapCache.get(ck);
    };
    const getDayModCap = (iso, mod) => getDayModCapInfo(iso, mod).remainingCap;
    const getDayTotalCap = iso => {
      let sum = 0;
      for (let i = 0; i < MODULE_ORDER.length; i++) {
        sum += getDayModCap(iso, MODULE_ORDER[i]);
      }
      return sum;
    };
    const getLevelMaxShiftDays = lv => {
      const n = Number(lv) || 3;
      if (n <= 3) return 4;
      if (n === 4) return 7;
      if (n === 5) return 11;
      return 15;
    };

    const dayModItems = {};
    const dayModCount = {};
    const dayTotalCount = {};
    const ensureDay = iso => {
      if (!dayModItems[iso]) {
        dayModItems[iso] = { listening: [], reading: [], writing: [], speaking: [] };
        dayModCount[iso] = { listening: 0, reading: 0, writing: 0, speaking: 0 };
        dayTotalCount[iso] = 0;
      }
    };

    const srsMap = (merged && merged.srs && typeof merged.srs === 'object') ? merged.srs : {};
    Object.keys(srsMap).forEach(key => {
      const entry = srsMap[key];
      if (!entry || !entry.w || !MODULE_ORDER.includes(entry.mod)) return;
      const lv = Number(entry.level) || 1;
      const origDue = (typeof entry.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.due)) ? entry.due : today;
      const effDue = (lv === 1 || origDue < today) ? today : origDue;
      ensureDay(effDue);
      dayModItems[effDue][entry.mod].push({ key, entry, lv, origDue, effDue });
      dayModCount[effDue][entry.mod]++;
      dayTotalCount[effDue]++;
    });

    const getModCnt = (iso, mod) => (dayModCount[iso] && dayModCount[iso][mod]) || 0;
    const getTotCnt = iso => dayTotalCount[iso] || 0;

    const perMod = {};
    MODULE_ORDER.forEach(m => {
      perMod[m] = { moved: 0, beforeModPeak: 0, afterModPeak: 0 };
    });

    let beforePeak = 0;
    let beforeMaxModPeak = 0;
    Object.keys(dayTotalCount).forEach(iso => {
      if (iso < today) return;
      const tot = dayTotalCount[iso] || 0;
      if (tot > beforePeak) beforePeak = tot;
      MODULE_ORDER.forEach(m => {
        const mc = getModCnt(iso, m);
        if (mc > perMod[m].beforeModPeak) perMod[m].beforeModPeak = mc;
        if (mc > beforeMaxModPeak) beforeMaxModPeak = mc;
      });
    });

    const movesByKey = new Map();
    let unsmoothedRemainder = 0;

    if (maxDueDate > today) {
      for (let off = 0; off <= scanDays; off++) {
        const srcDate = addDaysIso(today, off);
        if (srcDate >= maxDueDate) break;
        if (!dayModItems[srcDate]) continue;

        MODULE_ORDER.forEach(mod => {
          const list = dayModItems[srcDate][mod];
          if (!list || !list.length) return;
          const srcCapInfo = getDayModCapInfo(srcDate, mod);
          const isOffSrc = srcCapInfo.isOffDay;
          const isLightSrc = srcCapInfo.isLightDay;
          if (onlyOffOrLight && !isOffSrc && !isLightSrc) return;
          const srcCap = srcCapInfo.remainingCap;
          if (!isOffSrc && list.length <= srcCap) return;

          const locked = [];
          const movable = [];
          for (let i = 0; i < list.length; i++) {
            if (list[i].lv <= 2) locked.push(list[i]);
            else movable.push(list[i]);
          }
          if (!movable.length) return;

          // Keep L3/more-urgent items on srcDate; move higher level (L6->L5->L4->L3),
          // lower wrong, higher streak, newer origDue first.
          movable.sort((a, b) => {
            if (a.lv !== b.lv) return a.lv - b.lv;
            const wa = Number(a.entry.wrong) || 0;
            const wb = Number(b.entry.wrong) || 0;
            if (wb !== wa) return wb - wa;
            const sa = Number(a.entry.streak) || 0;
            const sb = Number(b.entry.streak) || 0;
            if (sa !== sb) return sa - sb;
            if (a.origDue !== b.origDue) return a.origDue.localeCompare(b.origDue);
            const ua = String(a.entry.updated || '');
            const ub = String(b.entry.updated || '');
            if (ua !== ub) return ua.localeCompare(ub);
            return String(a.entry.w || '').localeCompare(String(b.entry.w || ''));
          });

          const keepMovable = isOffSrc ? 0 : Math.max(0, srcCap - locked.length);
          const toMove = movable.slice(keepMovable);
          if (!toMove.length) return;

          const maxSpanToExam = Math.max(0, daysBetweenIso(srcDate, maxDueDate) || 0);
          if (maxSpanToExam <= 0) {
            unsmoothedRemainder += toMove.length;
            return;
          }

          for (let mi = 0; mi < toMove.length; mi++) {
            const item = toMove[mi];
            const levelCeilingDays = getLevelMaxShiftDays(item.lv);
            let rawItemCeiling = addDaysIso(item.origDue, levelCeilingDays);
            if (item.lv === 3 && !item.entry._fallbackTs) {
              const rawUpd = String(item.entry.updated || (item.entry.updatedAt ? isoTimestampToLocalDate(String(item.entry.updatedAt)) : '')).slice(0, 10);
              if (/^\d{4}-\d{2}-\d{2}$/.test(rawUpd) && rawUpd <= item.origDue) {
                const studiedCeiling = addDaysIso(rawUpd, 7);
                const clampedStudiedCeiling = studiedCeiling < item.origDue ? item.origDue : studiedCeiling;
                if (clampedStudiedCeiling < rawItemCeiling) {
                  rawItemCeiling = clampedStudiedCeiling;
                }
              }
            }
            const itemMaxDue = rawItemCeiling < maxDueDate ? rawItemCeiling : maxDueDate;
            const maxSpanWithinCeiling = itemMaxDue > srcDate
              ? Math.max(0, daysBetweenIso(srcDate, itemMaxDue) || 0)
              : 0;

            let targetDate = '';
            let overCeilingL3 = false;

            // Pass 1: pre-sprint days within per-level safe deferral ceiling where per-mod AND total day cap have headroom
            if (maxSpanWithinCeiling > 0) {
              for (let dOff = 1; dOff <= maxSpanWithinCeiling; dOff++) {
                const cand = addDaysIso(srcDate, dOff);
                if (cand >= preSprintLimit) break;
                const tCap = getDayModCap(cand, mod);
                if (tCap <= 0) continue;
                if (getModCnt(cand, mod) < tCap && getTotCnt(cand) < getDayTotalCap(cand)) {
                  targetDate = cand;
                  break;
                }
              }
            }

            // Pass 2: allow [sprintStart, maxDueDate] (and single-module headroom) within level ceiling where modCount < targetDayCap
            if (!targetDate && maxSpanWithinCeiling > 0) {
              for (let dOff = 1; dOff <= maxSpanWithinCeiling; dOff++) {
                const cand = addDaysIso(srcDate, dOff);
                const tCap = getDayModCap(cand, mod);
                if (tCap <= 0) continue;
                if (getModCnt(cand, mod) < tCap) {
                  targetDate = cand;
                  break;
                }
              }
            }

            // Pass 3: ONLY for isOffSrc (e.g. multi-day off block exceeding L3 <= +4d) — place on earliest
            // non-off/non-saturated recovery day + 0..2d spread; never silently fling non-off L3 +21d!
            if (!targetDate && isOffSrc && maxSpanToExam > 0) {
              let firstRecOff = 0;
              for (let dOff = 1; dOff <= maxSpanToExam; dOff++) {
                const cand = addDaysIso(srcDate, dOff);
                const tCap = getDayModCap(cand, mod);
                if (tCap > 0 && getModCnt(cand, mod) < tCap) {
                  firstRecOff = dOff;
                  break;
                }
              }
              if (firstRecOff > 0) {
                let bestCand = '';
                let bestMc = Infinity;
                let bestTc = Infinity;
                const spreadEnd = Math.min(maxSpanToExam, firstRecOff + 2);
                for (let dOff = firstRecOff; dOff <= spreadEnd; dOff++) {
                  const cand = addDaysIso(srcDate, dOff);
                  const tCap = getDayModCap(cand, mod);
                  if (tCap <= 0) continue;
                  const mc = getModCnt(cand, mod);
                  if (mc >= tCap) continue;
                  const tc = getTotCnt(cand);
                  if (mc < bestMc || (mc === bestMc && tc < bestTc)) {
                    bestMc = mc;
                    bestTc = tc;
                    bestCand = cand;
                  }
                }
                targetDate = bestCand || addDaysIso(srcDate, firstRecOff);
              } else {
                // All recovery days up to maxDueDate are saturated: rescue off-day word onto lowest-load normal recovery day + 0..2d
                let firstNormalOff = 0;
                for (let dOff = 1; dOff <= maxSpanToExam; dOff++) {
                  const cand = addDaysIso(srcDate, dOff);
                  const cInfo = getDayModCapInfo(cand, mod);
                  if (!cInfo.isOffDay && !cInfo.isLightDay) {
                    firstNormalOff = dOff;
                    break;
                  }
                }
                if (firstNormalOff > 0) {
                  let bestCand = '';
                  let bestMc = Infinity;
                  let bestTc = Infinity;
                  const spreadEnd = Math.min(maxSpanToExam, firstNormalOff + 2);
                  for (let dOff = firstNormalOff; dOff <= spreadEnd; dOff++) {
                    const cand = addDaysIso(srcDate, dOff);
                    const cInfo = getDayModCapInfo(cand, mod);
                    if (cInfo.isOffDay || cInfo.isLightDay) continue;
                    const mc = getModCnt(cand, mod);
                    const tc = getTotCnt(cand);
                    if (mc < bestMc || (mc === bestMc && tc < bestTc)) {
                      bestMc = mc;
                      bestTc = tc;
                      bestCand = cand;
                    }
                  }
                  targetDate = bestCand;
                }
              }
              if (targetDate && item.lv <= 3) {
                const shiftFromOrig = daysBetweenIso(item.origDue, targetDate) || 0;
                if (shiftFromOrig > levelCeilingDays || targetDate > rawItemCeiling) overCeilingL3 = true;
              }
            }

            if (!targetDate) {
              unsmoothedRemainder++;
              continue;
            }
            ensureDay(targetDate);
            dayModCount[srcDate][mod] = Math.max(0, dayModCount[srcDate][mod] - 1);
            dayTotalCount[srcDate] = Math.max(0, dayTotalCount[srcDate] - 1);
            dayModCount[targetDate][mod]++;
            dayTotalCount[targetDate]++;
            dayModItems[targetDate][mod].push({ ...item, effDue: targetDate });

            const prevMv = movesByKey.get(item.key);
            if (prevMv) {
              prevMv.to = targetDate;
              prevMv.overCeilingL3 = prevMv.overCeilingL3 || overCeilingL3;
            } else {
              movesByKey.set(item.key, {
                key: item.key,
                entry: item.entry,
                mod,
                lv: item.lv,
                from: item.origDue,
                to: targetDate,
                overCeilingL3
              });
            }
          }
        });
      }
    }

    const moves = Array.from(movesByKey.values()).filter(mv => mv.to && mv.to !== mv.from);
    let overCeilingL3Count = 0;
    let maxL3ShiftDays = 0;
    for (let i = 0; i < moves.length; i++) {
      const mv = moves[i];
      if (perMod[mv.mod]) perMod[mv.mod].moved++;
      if (mv.lv <= 3) {
        const shiftDays = Math.max(0, daysBetweenIso(mv.from, mv.to) || 0);
        if (shiftDays > maxL3ShiftDays) maxL3ShiftDays = shiftDays;
        if (mv.overCeilingL3 || shiftDays > 4) overCeilingL3Count++;
      }
    }

    let afterPeak = 0;
    let afterMaxModPeak = 0;
    Object.keys(dayTotalCount).forEach(iso => {
      if (iso < today) return;
      const tot = dayTotalCount[iso] || 0;
      if (tot > afterPeak) afterPeak = tot;
      MODULE_ORDER.forEach(m => {
        const mc = getModCnt(iso, m);
        if (mc > perMod[m].afterModPeak) perMod[m].afterModPeak = mc;
        if (mc > afterMaxModPeak) afterMaxModPeak = mc;
      });
    });

    if (moves.length > 0 && !dryRun) {
      if (localState.srs === null) localState.srs = {};
      const fallbackPriorDate = addDaysIso(today, -1);
      const fallbackPriorIso = `${fallbackPriorDate}T12:00:00Z`;
      const nowSec = Math.floor(Date.now() / 1000);
      const undoEntries = [];

      for (let i = 0; i < moves.length; i++) {
        const mv = moves[i];
        // Preserve the word's real last-studied updated/updatedAt timestamp so peak-smoothing
        // never falsely triggers sameDayL3ReRate after reload; track due-shift freshness via
        // dedicated slot-8 `dueShiftSec` so offline-wake cross-device sync NEVER reverts smoothing!
        const hasPrevTs = Boolean(!mv.entry._fallbackTs && (String(mv.entry.updatedAt || '').trim() || String(mv.entry.updated || '').trim()));
        const effUpdAt = hasPrevTs ? String(mv.entry.updatedAt || '') : fallbackPriorIso;
        const effUpd = hasPrevTs ? String(mv.entry.updated || '') : fallbackPriorDate;
        const prevUpdSec = isoToEpochSec(effUpdAt || effUpd);
        const prevShiftSec = Math.max(0, Math.round(Number(mv.entry.dueShiftSec) || 0));
        const nextShiftSec = Math.max(nowSec, prevUpdSec + 1, prevShiftSec + 1);

        undoEntries.push({
          key: mv.key,
          prevDue: mv.from,
          nextDue: mv.to,
          prevUpdated: effUpd,
          prevUpdatedAt: effUpdAt,
          prevDueShiftSec: prevShiftSec
        });

        localState.srs[mv.key] = hasPrevTs
          ? { ...mv.entry, due: mv.to, dueShiftSec: nextShiftSec }
          : { ...mv.entry, due: mv.to, updated: fallbackPriorDate, updatedAt: fallbackPriorIso, dueShiftSec: nextShiftSec };
        markDirtySrsKey(mv.key);
      }

      _pushSmoothUndoSnapshot({
        createdAt: getNowIso(),
        kind: 'smooth',
        reason: 'smooth',
        movedCount: moves.length,
        beforePeak,
        afterPeak,
        entries: undoEntries
      });

      invalidateMergedCache();
      markDirty();
    }

    return {
      movedCount: moves.length,
      overCeilingL3Count,
      unsmoothedRemainder,
      maxL3ShiftDays,
      cap,
      beforePeak,
      afterPeak,
      beforeMaxModPeak,
      afterMaxModPeak,
      maxDueDate,
      canUndo: !dryRun && moves.length > 0 && hasSmoothUndoSnapshot(),
      perMod
    };
  }

  function _scanOverDeferredL3Srs(d, o) {
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today))
      ? o.today
      : getTodayIso();
    const thresholdDays = Math.max(4, Math.round(Number(o.thresholdDays) || 7));
    const cutoffIso = addDaysIso(today, thresholdDays);
    const byMod = { listening: 0, reading: 0, writing: 0, speaking: 0 };
    const items = [];
    let maxIntervalDays = 0;
    let earliestDue = '';
    let latestDue = '';

    const srsMap = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};
    Object.keys(srsMap).forEach(key => {
      const entry = srsMap[key];
      if (!entry || !entry.w || !MODULE_ORDER.includes(entry.mod)) return;
      if ((Number(entry.level) || 1) !== 3) return;
      const due = (typeof entry.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.due)) ? entry.due : '';
      if (!due || due <= cutoffIso) return;
      const rawUpd = String(entry.updated || (entry.updatedAt ? isoTimestampToLocalDate(String(entry.updatedAt)) : '')).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawUpd)) return;
      const intervalDays = daysBetweenIso(rawUpd, due);
      if (intervalDays === null || intervalDays <= thresholdDays) return;

      items.push({
        key,
        mod: entry.mod,
        w: entry.w,
        due,
        updated: rawUpd,
        intervalDays,
        entry
      });
      byMod[entry.mod]++;
      if (intervalDays > maxIntervalDays) maxIntervalDays = intervalDays;
      if (!earliestDue || due < earliestDue) earliestDue = due;
      if (!latestDue || due > latestDue) latestDue = due;
    });

    items.sort((a, b) => {
      if (b.intervalDays !== a.intervalDays) return b.intervalDays - a.intervalDays;
      if (b.due !== a.due) return b.due.localeCompare(a.due);
      const wa = Number(a.entry.wrong) || 0;
      const wb = Number(b.entry.wrong) || 0;
      if (wb !== wa) return wb - wa;
      return String(a.w || '').localeCompare(String(b.w || ''));
    });

    return {
      count: items.length,
      byMod,
      maxIntervalDays,
      earliestDue,
      latestDue,
      items
    };
  }

  function inspectOverDeferredL3Srs(data, opts) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { srs: {} });
    const o = (opts && typeof opts === 'object') ? opts : {};
    const scan = _scanOverDeferredL3Srs(d, o);
    let dryRunMovedCount = 0;
    let afterMaxInterval = scan.maxIntervalDays;
    if (scan.count > 0 && !o._skipDryRun) {
      const dryRes = pullBackOverDeferredL3Srs({
        data: d,
        dryRun: true,
        today: o.today,
        cap: o.cap,
        dayOverrides: o.dayOverrides,
        examDate: o.examDate,
        thresholdDays: o.thresholdDays
      });
      dryRunMovedCount = Number(dryRes && dryRes.movedCount) || 0;
      afterMaxInterval = Number(dryRes && dryRes.afterMaxInterval) || scan.maxIntervalDays;
    }
    return {
      count: scan.count,
      byMod: scan.byMod,
      maxIntervalDays: scan.maxIntervalDays,
      earliestDue: scan.earliestDue,
      latestDue: scan.latestDue,
      items: scan.items,
      dryRunMovedCount,
      afterMaxInterval,
      canPullBack: dryRunMovedCount > 0
    };
  }

  function pullBackOverDeferredL3Srs(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const merged = o.data || getMergedData();
    const today = (typeof o.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.today))
      ? o.today
      : getTodayIso();
    const cap = (o.cap !== undefined && o.cap !== null && !isNaN(Number(o.cap)))
      ? normalizeDailyReviewCap(o.cap)
      : getDailyReviewCap(merged);
    const dryRun = Boolean(o.dryRun);
    const rawOverrides = (o.dayOverrides && typeof o.dayOverrides === 'object')
      ? o.dayOverrides
      : ((merged && merged.studyPlan && merged.studyPlan.dayOverrides && typeof merged.studyPlan.dayOverrides === 'object')
        ? merged.studyPlan.dayOverrides
        : {});
    const rawExamDate = typeof o.examDate === 'string'
      ? o.examDate.trim()
      : String((merged && merged.studyPlan && merged.studyPlan.examDate) || '').trim();
    const validExamDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExamDate) ? rawExamDate : '';
    const sevenDayCap = addDaysIso(today, 7);
    const examMaxDue = (validExamDate && validExamDate >= today) ? addDaysIso(validExamDate, -3) : sevenDayCap;
    const windowEnd = sevenDayCap < examMaxDue ? sevenDayCap : examMaxDue;

    const info = _scanOverDeferredL3Srs(merged, { today, thresholdDays: o.thresholdDays });
    const beforeMaxInterval = info.maxIntervalDays;
    const movedByMod = { listening: 0, reading: 0, writing: 0, speaking: 0 };

    if (info.count === 0 || windowEnd <= today) {
      return {
        movedCount: 0,
        beforeMaxInterval,
        afterMaxInterval: beforeMaxInterval,
        byMod: movedByMod,
        remainingCount: info.count,
        beforePeak: 0,
        afterPeak: 0,
        canUndo: false
      };
    }

    const dayModCount = {};
    const dayTotalCount = {};
    const ensureDay = iso => {
      if (!dayModCount[iso]) {
        dayModCount[iso] = { listening: 0, reading: 0, writing: 0, speaking: 0 };
        dayTotalCount[iso] = 0;
      }
    };
    const srsMap = (merged && merged.srs && typeof merged.srs === 'object') ? merged.srs : {};
    Object.keys(srsMap).forEach(k => {
      const entry = srsMap[k];
      if (!entry || !entry.w || !MODULE_ORDER.includes(entry.mod)) return;
      const lv = Number(entry.level) || 1;
      const rawDue = (typeof entry.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.due)) ? entry.due : today;
      const effDue = (lv === 1 || rawDue < today) ? today : rawDue;
      ensureDay(effDue);
      dayModCount[effDue][entry.mod]++;
      dayTotalCount[effDue]++;
    });

    const getModCnt = (iso, mod) => (dayModCount[iso] && dayModCount[iso][mod]) || 0;
    const getTotCnt = iso => dayTotalCount[iso] || 0;

    let beforePeak = 0;
    Object.keys(dayTotalCount).forEach(iso => {
      if (iso >= today && (dayTotalCount[iso] || 0) > beforePeak) {
        beforePeak = dayTotalCount[iso] || 0;
      }
    });

    const windowSpan = Math.max(0, daysBetweenIso(today, windowEnd) || 0);
    const candDates = [];
    for (let dOff = 1; dOff <= windowSpan; dOff++) {
      const cand = addDaysIso(today, dOff);
      const ov = rawOverrides && rawOverrides[cand];
      if (ov === 'off' || ov === 'light') continue;
      candDates.push(cand);
    }

    const dayCapCache = new Map();
    const getTargetCap = (iso, mod) => {
      const ck = `${iso}|${mod}`;
      if (!dayCapCache.has(ck)) {
        dayCapCache.set(ck, getEffectiveDayModCap(merged, iso, mod, {
          cap,
          dayOverrides: rawOverrides,
          today,
          subtractReviewedToday: false
        }).effectiveCap);
      }
      return dayCapCache.get(ck);
    };

    const moves = [];
    const movedMap = new Map();
    for (let i = 0; i < info.items.length; i++) {
      const item = info.items[i];
      let bestCand = '';
      let bestMc = Infinity;
      let bestTc = Infinity;
      for (let ci = 0; ci < candDates.length; ci++) {
        const cand = candDates[ci];
        if (cand >= item.due) continue;
        const tCap = getTargetCap(cand, item.mod);
        if (tCap <= 0) continue;
        const mc = getModCnt(cand, item.mod);
        if (mc >= tCap) continue;
        const tc = getTotCnt(cand);
        if (mc < bestMc || (mc === bestMc && tc < bestTc)) {
          bestMc = mc;
          bestTc = tc;
          bestCand = cand;
        }
      }
      if (!bestCand) continue;
      ensureDay(bestCand);
      if (dayModCount[item.due]) {
        dayModCount[item.due][item.mod] = Math.max(0, (dayModCount[item.due][item.mod] || 0) - 1);
        dayTotalCount[item.due] = Math.max(0, (dayTotalCount[item.due] || 0) - 1);
      }
      dayModCount[bestCand][item.mod]++;
      dayTotalCount[bestCand]++;
      moves.push({ key: item.key, entry: item.entry, mod: item.mod, from: item.due, to: bestCand, updated: item.updated });
      movedMap.set(item.key, bestCand);
      movedByMod[item.mod]++;
    }

    let afterMaxInterval = 0;
    for (let i = 0; i < info.items.length; i++) {
      const item = info.items[i];
      const finalDue = movedMap.get(item.key) || item.due;
      const iv = daysBetweenIso(item.updated, finalDue) || 0;
      if (iv > afterMaxInterval) afterMaxInterval = iv;
    }

    let afterPeak = 0;
    Object.keys(dayTotalCount).forEach(iso => {
      if (iso >= today && (dayTotalCount[iso] || 0) > afterPeak) {
        afterPeak = dayTotalCount[iso] || 0;
      }
    });

    if (moves.length > 0 && !dryRun) {
      if (localState.srs === null) localState.srs = {};
      const fallbackPriorDate = addDaysIso(today, -1);
      const fallbackPriorIso = `${fallbackPriorDate}T12:00:00Z`;
      const nowSec = Math.floor(Date.now() / 1000);
      const undoEntries = [];

      for (let i = 0; i < moves.length; i++) {
        const mv = moves[i];
        const hasPrevTs = Boolean(!mv.entry._fallbackTs && (String(mv.entry.updatedAt || '').trim() || String(mv.entry.updated || '').trim()));
        const effUpdAt = hasPrevTs ? String(mv.entry.updatedAt || '') : fallbackPriorIso;
        const effUpd = hasPrevTs ? String(mv.entry.updated || '') : fallbackPriorDate;
        const prevUpdSec = isoToEpochSec(effUpdAt || effUpd);
        const prevShiftSec = Math.max(0, Math.round(Number(mv.entry.dueShiftSec) || 0));
        const nextShiftSec = Math.max(nowSec, prevUpdSec + 1, prevShiftSec + 1);

        undoEntries.push({
          key: mv.key,
          prevDue: mv.from,
          nextDue: mv.to,
          prevUpdated: effUpd,
          prevUpdatedAt: effUpdAt,
          prevDueShiftSec: prevShiftSec
        });

        localState.srs[mv.key] = hasPrevTs
          ? { ...mv.entry, due: mv.to, dueShiftSec: nextShiftSec }
          : { ...mv.entry, due: mv.to, updated: fallbackPriorDate, updatedAt: fallbackPriorIso, dueShiftSec: nextShiftSec };
        markDirtySrsKey(mv.key);
      }

      _pushSmoothUndoSnapshot({
        createdAt: getNowIso(),
        kind: 'pullback_l3',
        reason: 'pullback_l3',
        movedCount: moves.length,
        beforePeak,
        afterPeak,
        entries: undoEntries
      });

      invalidateMergedCache();
      markDirty();
    }

    return {
      movedCount: moves.length,
      beforeMaxInterval,
      afterMaxInterval,
      byMod: movedByMod,
      remainingCount: Math.max(0, info.count - moves.length),
      beforePeak,
      afterPeak,
      canUndo: !dryRun && moves.length > 0 && hasSmoothUndoSnapshot()
    };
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
    markDirtyNoteMemoryKey(String(noteId));
    if (syncMastery === true) {
      const mSet = new Set(merged.masteredSet);
      mSet.add(noteId);
      localState.masteredIds = Array.from(mSet);
      markDirtyMastered();
    } else if (syncMastery === false) {
      const mSet = new Set(merged.masteredSet);
      mSet.delete(noteId);
      localState.masteredIds = Array.from(mSet);
      markDirtyMastered();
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

  function getSpeakingTopicAllSlotKey(topicId) {
    const raw = String(topicId || '').trim();
    if (!raw) return '';
    const hashIdx = raw.indexOf('#');
    const base = hashIdx >= 0 ? raw.slice(0, hashIdx).trim() : raw;
    return base ? `${base}#ALL` : '';
  }

  function extractBaseExaminerTopicId(topicIdOrSlotKey) {
    const raw = String(topicIdOrSlotKey || '').trim();
    if (!raw) return '';
    const hashIdx = raw.indexOf('#');
    return hashIdx >= 0 ? raw.slice(0, hashIdx).trim() : raw;
  }

  function inferLegacyExaminerFeedbackSlot(topicId, fb, lastAttempt, isMultiQContext) {
    const baseId = extractBaseExaminerTopicId(topicId);
    if (!baseId || !fb || typeof fb !== 'object') return '';
    const allKey = getSpeakingTopicAllSlotKey(baseId);
    const rawScope = String(fb.scope || '').trim().toLowerCase();
    const rawSlot = String(fb.slotKey || '').trim();
    if (rawScope === 'topic' || /#ALL$/i.test(rawSlot)) return allKey;
    if (rawSlot) {
      return rawSlot.includes('#') ? rawSlot : (isMultiQContext ? `${baseId}#Q1` : rawSlot);
    }
    if (isMultiQContext) {
      const laSlot = (lastAttempt && typeof lastAttempt.slotKey === 'string') ? lastAttempt.slotKey.trim() : '';
      if (laSlot && laSlot.startsWith(`${baseId}#`) && /#Q\d+$/i.test(laSlot)) {
        return laSlot;
      }
      return `${baseId}#Q1`;
    }
    return baseId;
  }

  function compareSpeakingSlotOrder(a, b) {
    const ma = String(a || '').match(/#Q(\d+)$/i);
    const mb = String(b || '').match(/#Q(\d+)$/i);
    if (ma && mb) return Number(ma[1]) - Number(mb[1]);
    if (ma) return -1;
    if (mb) return 1;
    return String(a || '').localeCompare(String(b || ''));
  }

  function resolveSpeakingFeedbackForSlot(data, topicId, slotKey, noteObj, prefView) {
    let d = data;
    let rawTopicId = topicId;
    let rawSlotKey = slotKey;
    let rawNote = noteObj;
    let rawPref = prefView;
    if (typeof data === 'string') {
      d = null;
      rawTopicId = data;
      rawSlotKey = topicId;
      rawNote = slotKey;
      rawPref = noteObj;
    }
    const merged = (d && (d.noteMemory || Array.isArray(d.notes))) ? d : getMergedData();
    const cleanTopicArg = String(rawTopicId || '').trim();
    const cleanSlotArg = String(rawSlotKey || '').trim();
    const baseId = extractBaseExaminerTopicId(cleanTopicArg || cleanSlotArg || (rawNote && rawNote.id) || '');
    if (!baseId) {
      return { active: null, activeScope: null, singleFb: null, topicFb: null, hasBoth: false, otherGradedSlots: [] };
    }

    const allKey = getSpeakingTopicAllSlotKey(baseId);
    const effSlotKey = cleanSlotArg || (cleanTopicArg.includes('#') ? cleanTopicArg : baseId);
    const isAllQuery = /#ALL$/i.test(effSlotKey);
    const isMultiQSlot = /#Q\d+$/i.test(effSlotKey) || isAllQuery;
    const nm = (merged && merged.noteMemory) || {};
    const nMem = (nm[baseId] && typeof nm[baseId] === 'object') ? nm[baseId] : null;
    const matchedNote = rawNote || ((merged && Array.isArray(merged.notes)) ? merged.notes.find(x => x && x.id === baseId) : null);

    const slotMap = {};
    if (nMem && nMem.examinerFeedbackBySlot && typeof nMem.examinerFeedbackBySlot === 'object') {
      Object.keys(nMem.examinerFeedbackBySlot).forEach(sk => {
        const k = String(sk || '').trim();
        const v = nMem.examinerFeedbackBySlot[sk];
        if (k && v && typeof v === 'object') {
          const normKey = /#ALL$/i.test(k) ? allKey : k;
          slotMap[normKey] = v;
        }
      });
    }

    let legacyFb = (nMem && nMem.examinerFeedback && typeof nMem.examinerFeedback === 'object') ? nMem.examinerFeedback : null;
    if (!legacyFb && matchedNote && typeof matchedNote === 'object') {
      if (matchedNote.examinerFeedback && typeof matchedNote.examinerFeedback === 'object') {
        legacyFb = matchedNote.examinerFeedback;
      } else if (matchedNote.speakingCard && matchedNote.speakingCard.examinerFeedback && typeof matchedNote.speakingCard.examinerFeedback === 'object') {
        legacyFb = matchedNote.speakingCard.examinerFeedback;
      }
    }
    if (legacyFb) {
      const legacyKey = inferLegacyExaminerFeedbackSlot(baseId, legacyFb, nMem && nMem.lastAttempt, isMultiQSlot);
      if (legacyKey && !slotMap[legacyKey]) {
        slotMap[legacyKey] = legacyFb;
      }
    }

    const topicFb = slotMap[allKey] || null;
    let singleFb = null;
    let usedBaseKeyForQ1 = false;
    if (!isAllQuery) {
      if (slotMap[effSlotKey]) {
        singleFb = slotMap[effSlotKey];
      } else if (!isMultiQSlot && slotMap[baseId]) {
        singleFb = slotMap[baseId];
      } else if (isMultiQSlot && effSlotKey === `${baseId}#Q1` && slotMap[baseId] && String(slotMap[baseId].scope || '').toLowerCase() !== 'topic') {
        singleFb = slotMap[baseId];
        usedBaseKeyForQ1 = true;
      }
    }

    const otherGradedSlots = Object.keys(slotMap)
      .filter(k => {
        if (!slotMap[k]) return false;
        if (k === allKey || k === effSlotKey) return false;
        if (usedBaseKeyForQ1 && k === baseId) return false;
        return true;
      })
      .sort(compareSpeakingSlotOrder);

    const hasBoth = Boolean(singleFb && topicFb);
    let active = null;
    let activeScope = null;
    if (isAllQuery) {
      active = topicFb;
      activeScope = topicFb ? 'topic' : null;
    } else if (rawPref === 'topic' && topicFb) {
      active = topicFb;
      activeScope = 'topic';
    } else if (rawPref === 'single' && singleFb) {
      active = singleFb;
      activeScope = 'single';
    } else if (singleFb) {
      active = singleFb;
      activeScope = 'single';
    } else if (topicFb) {
      active = topicFb;
      activeScope = 'topic';
    }

    return { active, activeScope, singleFb, topicFb, hasBoth, otherGradedSlots };
  }

  function saveExaminerFeedback(topicKey, feedbackObj, opts) {
    if (!topicKey || !feedbackObj || typeof feedbackObj !== 'object') return null;
    const rawKey = String(topicKey).trim();
    const baseId = extractBaseExaminerTopicId(rawKey);
    if (!baseId) return null;

    const options = (opts && typeof opts === 'object') ? opts : {};
    const allKey = getSpeakingTopicAllSlotKey(baseId);
    const keySlotFromArg = rawKey.includes('#') ? rawKey : '';
    const optSlot = typeof options.slotKey === 'string' ? options.slotKey.trim() : '';
    const fbSlot = typeof feedbackObj.slotKey === 'string' ? feedbackObj.slotKey.trim() : '';
    const optScope = typeof options.scope === 'string' ? options.scope.trim().toLowerCase() : '';
    const fbScope = typeof feedbackObj.scope === 'string' ? feedbackObj.scope.trim().toLowerCase() : '';

    let targetSlotKey = optSlot || keySlotFromArg || fbSlot || baseId;
    let targetScope = optScope || fbScope || (/#ALL$/i.test(targetSlotKey) ? 'topic' : 'single');
    if (targetScope === 'topic' || /#ALL$/i.test(targetSlotKey)) {
      targetScope = 'topic';
      targetSlotKey = allKey;
    } else {
      targetScope = 'single';
    }

    const merged = getMergedData();
    const prev = (merged.noteMemory && merged.noteMemory[baseId]) || {};
    const nextBySlot = (prev.examinerFeedbackBySlot && typeof prev.examinerFeedbackBySlot === 'object')
      ? { ...prev.examinerFeedbackBySlot }
      : {};

    // Preserve any pre-existing legacy unscoped examinerFeedback (e.g. Q1) before updating top-level pointer
    const isMultiQWrite = /#(?:Q\d+|ALL)$/i.test(targetSlotKey);
    if (prev.examinerFeedback && typeof prev.examinerFeedback === 'object') {
      const prevLegacySlot = inferLegacyExaminerFeedbackSlot(baseId, prev.examinerFeedback, prev.lastAttempt, isMultiQWrite);
      if (prevLegacySlot && prevLegacySlot !== targetSlotKey && !nextBySlot[prevLegacySlot]) {
        nextBySlot[prevLegacySlot] = {
          ...prev.examinerFeedback,
          slotKey: prevLegacySlot,
          scope: /#ALL$/i.test(prevLegacySlot) ? 'topic' : (prev.examinerFeedback.scope || 'single')
        };
      }
    }

    const now = getNowIso();
    const savedFb = {
      ...feedbackObj,
      slotKey: targetSlotKey,
      scope: targetScope,
      importedAt: feedbackObj.importedAt || now,
      updatedAt: now
    };
    nextBySlot[targetSlotKey] = savedFb;

    return updateNoteMemory(baseId, {
      examinerFeedbackBySlot: nextBySlot,
      examinerFeedback: savedFb
    });
  }

  // Supports both getExaminerFeedback(topicKey, noteObj?) and legacy getExaminerFeedback(data, topicKey, noteObj?)
  // Also supports slot-qualified keys like 'S-001#Q2' or 'S-001#ALL' via resolveSpeakingFeedbackForSlot.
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
    if (topicKey && topicKey.includes('#')) {
      const baseId = extractBaseExaminerTopicId(topicKey);
      return resolveSpeakingFeedbackForSlot(d, baseId, topicKey, noteObj).active;
    }

    const nm = (d && d.noteMemory) || {};
    if (topicKey && nm[topicKey]) {
      if (nm[topicKey].examinerFeedback) return nm[topicKey].examinerFeedback;
      const bySlot = nm[topicKey].examinerFeedbackBySlot;
      if (bySlot && typeof bySlot === 'object') {
        const allKey = getSpeakingTopicAllSlotKey(topicKey);
        if (bySlot[allKey]) return bySlot[allKey];
        const slotKeys = Object.keys(bySlot).filter(k => bySlot[k] && typeof bySlot[k] === 'object');
        if (slotKeys.length) {
          slotKeys.sort((a, b) => String((bySlot[b] && (bySlot[b].updatedAt || bySlot[b].importedAt)) || '').localeCompare(String((bySlot[a] && (bySlot[a].updatedAt || bySlot[a].importedAt)) || '')));
          return bySlot[slotKeys[0]];
        }
      }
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
    markDirtyKbMemoryKey(String(kbId));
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
  // IndexedDB v2 Helper: Speaking Audio LRU + State Backup Mirror (state_backup)
  // =========================================================================
  const SPEAKING_AUDIO_LRU_CAP = 20;
  const speakingAudioDb = (function createSpeakingAudioDb() {
    const DB_NAME = `ielts_folio_audio_v1_${profileKey}`;
    const DB_VERSION = 2;
    const STORE = 'recordings';
    const STATE_STORE = 'state_backup';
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
          if (typeof indexedDB === 'undefined') { dbPromise = null; resolve(null); return; }
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = () => {
            try {
              const db = req.result;
              if (!db.objectStoreNames.contains(STORE)) {
                db.createObjectStore(STORE, { keyPath: 'topicId' });
              }
              if (!db.objectStoreNames.contains(STATE_STORE)) {
                db.createObjectStore(STATE_STORE, { keyPath: 'key' });
              }
            } catch (e) {}
          };
          req.onblocked = () => {
            dbPromise = null;
            resolve(null);
          };
          req.onsuccess = () => {
            const db = req.result;
            if (db) {
              db.onversionchange = () => {
                try { db.close(); } catch (e) {}
                dbPromise = null;
              };
              db.onclose = () => {
                dbPromise = null;
              };
            } else {
              dbPromise = null;
            }
            resolve(db || null);
          };
          req.onerror = () => {
            dbPromise = null;
            resolve(null);
          };
        } catch (e) {
          dbPromise = null;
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

    async function getAllTopicKeys() {
      const resultSet = new Set();
      try {
        const db = await openDb();
        if (!db) return resultSet;
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STORE, 'readonly');
            const st = tx.objectStore(STORE);
            const absorbKey = rawKey => {
              const k = String(rawKey || '');
              if (!k) return;
              if (KEY_PREFIX) {
                if (k.startsWith(KEY_PREFIX)) resultSet.add(k.slice(KEY_PREFIX.length));
                else if (!k.includes('::')) resultSet.add(k);
              } else if (!k.includes('::')) {
                resultSet.add(k);
              }
            };
            if (typeof st.getAllKeys === 'function') {
              const req = st.getAllKeys();
              req.onsuccess = () => {
                const keys = Array.isArray(req.result) ? req.result : [];
                for (let i = 0; i < keys.length; i++) absorbKey(keys[i]);
                resolve(resultSet);
              };
              req.onerror = () => resolve(resultSet);
            } else {
              const cursorReq = typeof st.openKeyCursor === 'function' ? st.openKeyCursor() : st.openCursor();
              cursorReq.onsuccess = ev => {
                const cursor = ev.target.result;
                if (cursor) {
                  absorbKey(cursor.key);
                  cursor.continue();
                }
              };
              tx.oncomplete = () => resolve(resultSet);
              tx.onerror = () => resolve(resultSet);
            }
          } catch (e) {
            resolve(resultSet);
          }
        });
      } catch (e) {
        return resultSet;
      }
    }

    async function countEntries() {
      const keys = await getAllTopicKeys();
      return keys.size;
    }

    async function getStorageStats() {
      const seenLogical = new Map();
      try {
        const db = await openDb();
        if (!db) return { count: 0, totalBytes: 0 };
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STORE, 'readonly');
            const st = tx.objectStore(STORE);
            const cursorReq = st.openCursor();
            cursorReq.onsuccess = ev => {
              const cursor = ev.target.result;
              if (cursor) {
                const rawKey = String(cursor.key || '');
                let logical = '';
                let isNamespaced = false;
                if (KEY_PREFIX) {
                  if (rawKey.startsWith(KEY_PREFIX)) {
                    logical = rawKey.slice(KEY_PREFIX.length);
                    isNamespaced = true;
                  } else if (!rawKey.includes('::')) {
                    logical = rawKey;
                  }
                } else if (!rawKey.includes('::')) {
                  logical = rawKey;
                  isNamespaced = true;
                }
                if (logical) {
                  const val = cursor.value || {};
                  const bytes = (val.blob && typeof val.blob.size === 'number') ? val.blob.size : 0;
                  const prev = seenLogical.get(logical);
                  if (!prev || (isNamespaced && !prev.isNamespaced)) {
                    seenLogical.set(logical, { bytes, isNamespaced });
                  }
                }
                cursor.continue();
              }
            };
            tx.oncomplete = () => {
              let totalBytes = 0;
              seenLogical.forEach(item => { totalBytes += item.bytes; });
              resolve({ count: seenLogical.size, totalBytes });
            };
            tx.onerror = () => resolve({ count: 0, totalBytes: 0 });
          } catch (e) {
            resolve({ count: 0, totalBytes: 0 });
          }
        });
      } catch (e) {
        return { count: 0, totalBytes: 0 };
      }
    }

    async function saveStateBackup(storageKey, stateObj) {
      if (!storageKey || !stateObj) return false;
      try {
        const db = await openDb();
        if (!db || !db.objectStoreNames.contains(STATE_STORE)) return false;
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STATE_STORE, 'readwrite');
            const st = tx.objectStore(STATE_STORE);
            st.put({
              key: String(storageKey),
              notebookId: bakedNotebookId || '',
              updatedAt: String(stateObj.stateUpdatedAt || getNowIso()),
              savedTs: Date.now(),
              data: stateObj
            });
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

    async function loadStateBackup(storageKey) {
      if (!storageKey) return null;
      try {
        const db = await openDb();
        if (!db || !db.objectStoreNames.contains(STATE_STORE)) return null;
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STATE_STORE, 'readonly');
            const req = tx.objectStore(STATE_STORE).get(String(storageKey));
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          } catch (e) {
            resolve(null);
          }
        });
      } catch (e) {
        return null;
      }
    }

    async function deleteStateBackup(storageKey) {
      if (!storageKey) return false;
      try {
        const db = await openDb();
        if (!db || !db.objectStoreNames.contains(STATE_STORE)) return false;
        return await new Promise(resolve => {
          try {
            const tx = db.transaction(STATE_STORE, 'readwrite');
            tx.objectStore(STATE_STORE).delete(String(storageKey));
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

    return { saveLatest, loadLatest, deleteLatest, getAllTopicKeys, countEntries, getStorageStats, saveStateBackup, loadStateBackup, deleteStateBackup };
  })();
  if (typeof window !== 'undefined') window.speakingAudioDb = speakingAudioDb;

  let _idbRecoveryAttempted = false;
  function attemptIdbStateRecovery() {
    if (_idbRecoveryAttempted) return false;
    _idbRecoveryAttempted = true;
    const notifyCorruptFallback = () => {
      if (_localStorageCorruptOnBoot && typeof showToast === 'function') {
        showToast('检测到本地缓存损坏，已隔离至 __corrupt_bak 备份并回退内置快照；建议导入 JSON 备份恢复。');
      }
    };
    if (typeof indexedDB === 'undefined') {
      notifyCorruptFallback();
      return false;
    }
    return (async () => {
      try {
        const rec = await speakingAudioDb.loadStateBackup(STORAGE_KEY);
        if (!rec || !rec.data) {
          notifyCorruptFallback();
          return false;
        }
        const rawStr = typeof rec.data === 'string' ? rec.data : JSON.stringify(rec.data);
        const idbLoc = parseLocalStateRaw(rawStr);
        if (!idbLoc) {
          notifyCorruptFallback();
          return false;
        }
        const idbTs = String(idbLoc.stateUpdatedAt || rec.updatedAt || '');
        const curTs = String((localState && localState.stateUpdatedAt) || '');
        const bakedTs = String((baseData && baseData.meta && (baseData.meta.stateUpdatedAt || baseData.meta.lastUpdated)) || '');
        const hasData = Boolean(
          (idbLoc.srs && Object.keys(idbLoc.srs).length > 0) ||
          (idbLoc.dailyLog && Object.keys(idbLoc.dailyLog).length > 0) ||
          (idbLoc.addedNotes && idbLoc.addedNotes.length > 0) ||
          (idbLoc.customWords && idbLoc.customWords.length > 0) ||
          (idbLoc.mockHistory && idbLoc.mockHistory.length > 0) ||
          idbLoc.studyPlan
        );
        const shouldRecover = (
          ((_localStorageCorruptOnBoot || !_hadLocalStorageOnBoot) && hasData && (_localStorageCorruptOnBoot || !bakedTs || !idbTs || idbTs >= bakedTs)) ||
          (Boolean(idbTs) && (!curTs || idbTs > curTs))
        );
        if (!shouldRecover) {
          notifyCorruptFallback();
          return false;
        }

        _applyingRemoteStorage = true;
        try {
          localState = mergeTwoLocalStates(localState, idbLoc);
          resetCompactedSrsCache();
          checkAndBumpPacksRevFromLocalState(localState);
          invalidateMergedCache();
        } finally {
          _applyingRemoteStorage = false;
        }
        saveLocalState();
        updateDirtyBadge();
        safeRenderAfterRemoteMerge();
        if (typeof showToast === 'function') {
          showToast(
            _localStorageCorruptOnBoot
              ? '检测到本地缓存损坏（已隔离备份），已从 IndexedDB 镜像自动恢复最新学习进度！'
              : '已从 IndexedDB 镜像兜底自动恢复最新学习进度！'
          );
        }
        return true;
      } catch (e) {
        notifyCorruptFallback();
        return false;
      }
    })();
  }
  if (typeof window !== 'undefined') window.attemptIdbStateRecovery = attemptIdbStateRecovery;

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
    const lastMeaningfulEditAt = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      d && d.meta && d.meta.lastMeaningfulEditAt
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
      lastSavedAt,
      lastMeaningfulEditAt
    };
  }
  if (typeof window !== 'undefined') window.getDataSyncHealthReport = getDataSyncHealthReport;

  // =========================================================================
  // Safe Base85 + Native CompressionStream('deflate-raw') Export Codec
  // (100% bit-compatible with scripts/build.py SAFE_Z85_ALPHABET & __IF_INFLATE_B85__)
  // =========================================================================
  const DATA_STORE_Z85_EXPORT_THRESHOLD = 32 * 1024;
  const SAFE_Z85_ALPHABET = (function buildSafeZ85Alphabet() {
    let s = '';
    for (let c = 33; c < 127; c++) {
      const ch = String.fromCharCode(c);
      if ('"\'\\`<>&/$'.indexOf(ch) === -1) s += ch;
    }
    return s;
  })();

  function encodeSafeZ85(bytes) {
    if (!bytes || !bytes.length) return '';
    const len = bytes.length;
    const full = len - (len % 4);
    const chunks = [];
    let out = '';
    const A = SAFE_Z85_ALPHABET;
    for (let i = 0; i < full; i += 4) {
      let v = ((bytes[i] << 24) >>> 0) + (bytes[i + 1] << 16) + (bytes[i + 2] << 8) + bytes[i + 3];
      const d4 = v % 85; v = (v - d4) / 85;
      const d3 = v % 85; v = (v - d3) / 85;
      const d2 = v % 85; v = (v - d2) / 85;
      const d1 = v % 85; v = (v - d1) / 85;
      const d0 = v;
      out += A[d0] + A[d1] + A[d2] + A[d3] + A[d4];
      if (out.length >= 16384) {
        chunks.push(out);
        out = '';
      }
    }
    const rem = len - full;
    if (rem > 0) {
      const b0 = bytes[full];
      const b1 = rem > 1 ? bytes[full + 1] : 0;
      const b2 = rem > 2 ? bytes[full + 2] : 0;
      let v = ((b0 << 24) >>> 0) + (b1 << 16) + (b2 << 8);
      const d4 = v % 85; v = (v - d4) / 85;
      const d3 = v % 85; v = (v - d3) / 85;
      const d2 = v % 85; v = (v - d2) / 85;
      const d1 = v % 85; v = (v - d1) / 85;
      const d0 = v;
      out += (A[d0] + A[d1] + A[d2] + A[d3] + A[d4]).slice(0, rem + 1);
    }
    if (out) chunks.push(out);
    return chunks.join('');
  }

  async function compressTextToZ85Async(rawText) {
    if (typeof CompressionStream !== 'function' || typeof TextEncoder !== 'function') return null;
    const inputBytes = new TextEncoder().encode(String(rawText || ''));
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const writePromise = writer.write(inputBytes).then(() => writer.close());
    const reader = cs.readable.getReader();
    const parts = [];
    let totalLen = 0;
    for (;;) {
      const step = await reader.read();
      if (step.done) break;
      if (step.value && step.value.byteLength) {
        parts.push(step.value);
        totalLen += step.value.byteLength;
      }
    }
    await writePromise;
    const merged = new Uint8Array(totalLen);
    let off = 0;
    for (let i = 0; i < parts.length; i++) {
      merged.set(parts[i], off);
      off += parts[i].byteLength;
    }
    const z85 = encodeSafeZ85(merged);
    if (typeof window !== 'undefined' && typeof window.__IF_INFLATE_B85__ === 'function') {
      const roundtrip = window.__IF_INFLATE_B85__(z85);
      if (roundtrip !== rawText) {
        throw new Error('z85 roundtrip mismatch');
      }
    }
    return '{"__z85":"' + z85 + '"}';
  }

  // =========================================================================
  // Standalone Offline HTML Export (v3-tuple Packs + Compact SRS + Z85 Deflate)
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
    // Strip runtime external scripts (papers/*.js, dict/*.js), dynamic PWA manifest/apple-touch-icon links, and transient overlays/menus/toasts
    if (typeof clone.querySelectorAll === 'function') {
      clone.querySelectorAll('script[src], link[rel="manifest"]').forEach(s => {
        if (s && s.parentNode) s.parentNode.removeChild(s);
      });
      clone.querySelectorAll('link[rel="apple-touch-icon"]').forEach(s => {
        if (s && s.parentNode) s.parentNode.removeChild(s);
      });
    }
    ['#cd-exam-overlay', '#cd-hl-menu', '#cd-note-popover', '#dict-sel-pill', '#cd-toast'].forEach(sel => {
      const node = clone.querySelector(sel);
      if (node && node.parentNode) node.parentNode.removeChild(node);
    });
    const examRoot = clone.querySelector('#exam-stage-root');
    if (examRoot) examRoot.style.display = 'none';
    const contentArea = clone.querySelector('#content-area');
    if (contentArea) contentArea.style.display = 'block';

    ['add-modal', 'paste-modal', 'quick-word-modal', 'quick-note-modal', 'settings-modal', 'study-plan-modal', 'speaking-feedback-modal', 'prompt-studio-modal', 'audio-diag-modal', 'cmdp-modal', 'lan-sync-modal', 'import-mode-modal', 'folio-confirm-modal', 'visual-lex-modal', 'leave-override-modal'].forEach(mid => {
      const m = clone.querySelector('#' + mid);
      if (m) m.classList.remove('open');
    });
    const lanPillClone = clone.querySelector('#lan-sync-pill');
    if (lanPillClone) {
      lanPillClone.textContent = '💾 本地存储';
      lanPillClone.classList.remove('is-synced', 'is-syncing', 'is-lan', 'is-error', 'is-offline-pending', 'is-auth-required');
    }
    ['#lan-qr-svg', '#lan-ca-qr-svg', '#lan-pair-code-display', '#lan-url-text', '#lan-ip-url-text', '#lan-ca-url-text', '#lan-rebuild-blocked-box', '#lan-pair-error'].forEach(sel => {
      const el = clone.querySelector(sel);
      if (el) el.innerHTML = '';
    });
    ['#lan-progress-compare', '#lan-pair-section', '#lan-pwa-section', '#lan-ca-card', '#lan-qr-card', '#lan-ip-url-row', '#lan-server-actions', '#lan-advanced-details', '#lan-rebuild-blocked-box'].forEach(sel => {
      const el = clone.querySelector(sel);
      if (el) el.style.display = 'none';
    });
    const accPop = clone.querySelector('#accent-popover-menu');
    if (accPop) accPop.classList.remove('open');
    const qeMenu = clone.querySelector('#quick-entry-menu');
    if (qeMenu) qeMenu.classList.remove('open');
    const pwaUpdBanner = clone.querySelector('#pwa-update-banner');
    if (pwaUpdBanner) {
      pwaUpdBanner.style.display = 'none';
      pwaUpdBanner.classList.remove('show');
    }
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
    if (badgeEl) {
      badgeEl.textContent = (payload.meta && payload.meta.profile === 'demo') ? 'Demo 演示' : '离线版';
      badgeEl.classList.remove('is-online', 'is-warn');
    }
    const dirtyEl = clone.querySelector('#dirty-badge');
    if (dirtyEl) {
      dirtyEl.textContent = '待固化';
      dirtyEl.style.display = 'none';
    }
    const miniDirty = clone.querySelector('#mini-dirty-dot');
    if (miniDirty) miniDirty.style.display = 'none';
    const expBtn = clone.querySelector('#btn-export-html');
    if (expBtn) expBtn.classList.remove('has-dirty');
    const expLabel = clone.querySelector('#btn-export-html-label');
    if (expLabel) expLabel.textContent = '保存离线本';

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
    // Restore packed z85 CSS tag if present so exported HTML avoids +144 KiB unpacked CSS bloat
    const packedCssTag = (typeof window !== 'undefined' && typeof window.__PACKED_CSS_TAG__ === 'string' && window.__PACKED_CSS_TAG__.trim())
      ? window.__PACKED_CSS_TAG__
      : '';
    let hasPackedSlot = false;
    if (packedCssTag) {
      const unpackedCss = clone.querySelector('#ielts-unpacked-css');
      if (unpackedCss && unpackedCss.parentNode) unpackedCss.parentNode.removeChild(unpackedCss);
      const appStyle = clone.querySelector('#app-styles');
      if (appStyle) {
        appStyle.textContent = '';
        appStyle.setAttribute('data-packed-css-slot', '1');
        hasPackedSlot = true;
      }
    }

    const safePlainJson = jsonStr.replace(/<\/(script)/gi, '<\\/$1');
    const finalizeDownload = storeContentStr => {
      if (dataScript) {
        dataScript.textContent = '\n' + String(storeContentStr || '').replace(/<\/(script)/gi, '<\\/$1') + '\n';
      }
      let finalHtml = '<!DOCTYPE html>\n' + clone.outerHTML;
      if (packedCssTag && hasPackedSlot) {
        finalHtml = finalHtml.replace(/<style\b[^>]*data-packed-css-slot="1"[^>]*>[\s\S]*?<\/style>/i, () => packedCssTag);
      }
      const blob = new Blob([finalHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (typeof showToast === 'function' && toastMsg) showToast(toastMsg);
    };

    const rawUtf8Bytes = (typeof TextEncoder === 'function')
      ? new TextEncoder().encode(jsonStr).byteLength
      : jsonStr.length;
    const canAsyncZ85 = (
      rawUtf8Bytes > DATA_STORE_Z85_EXPORT_THRESHOLD &&
      typeof CompressionStream === 'function' &&
      typeof TextEncoder === 'function' &&
      typeof window !== 'undefined' &&
      typeof window.__IF_INFLATE_B85__ === 'function'
    );
    if (!canAsyncZ85) {
      finalizeDownload(safePlainJson);
      return;
    }
    return compressTextToZ85Async(jsonStr).then(wrapped => {
      const chosen = (wrapped && wrapped.length < jsonStr.length) ? wrapped : safePlainJson;
      finalizeDownload(chosen);
      return true;
    }).catch(() => {
      finalizeDownload(safePlainJson);
      return true;
    });
  }

  function exportCurrentHtml() {
    const merged = getMergedData();
    const today = getTodayIso();
    const exportTs = getNowIso();
    const exportLme = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      merged.meta && merged.meta.lastMeaningfulEditAt
    );
    const cleanPayload = {
      meta: {
        version: '3.0',
        profile: merged.meta.profile || 'personal',
        notebookId: merged.meta.notebookId || generateNotebookId(),
        lastUpdated: today,
        stateUpdatedAt: exportTs,
        ...(exportLme ? { lastMeaningfulEditAt: exportLme } : {}),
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
    localState.bakedHtmlDirty = false;
    invalidateMergedCache();
    saveLocalState({ uiOnly: true, localViewPrefOnly: true, immediate: true });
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
    const backupLme = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      merged.meta && merged.meta.lastMeaningfulEditAt
    );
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
    if (backupLme) cleanMeta.lastMeaningfulEditAt = backupLme;
    else delete cleanMeta.lastMeaningfulEditAt;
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

  function collectActiveCustomWordsList(merged) {
    const d = merged || getMergedData();
    const map = new Map();
    const absorb = (cw) => {
      if (!cw || !cw.mod || !cw.w) return;
      const mod = String(cw.mod).trim().toLowerCase();
      const w = String(cw.w).trim();
      if (!w) return;
      map.set(`${mod}::${w.toLowerCase()}`, {
        mod,
        tier: cw.tier || cw.t || 'T1',
        w,
        m: String(cw.m || ''),
        k: cw.k || (w.includes(' ') ? 'phrase' : 'word'),
        f: cw.f || '',
        src: cw.src || '极速录词',
        tip: cw.tip || ''
      });
    };
    (d.packs || []).forEach(pk => {
      if (!pk || !String(pk.id || '').endsWith('-CUSTOM') || !Array.isArray(pk.items)) return;
      pk.items.forEach(it => absorb({ ...it, mod: pk.module, tier: it.t || pk.tier || 'T1' }));
    });
    (localState.customWords || []).forEach(absorb);
    return Array.from(map.values());
  }

  function isMobileSharePreferred() {
    if (typeof isIosTouchDevice === 'function' && isIosTouchDevice()) return true;
    if (typeof isCoarseTouchPointer === 'function' && isCoarseTouchPointer()) return true;
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    const isAndroid = /Android/i.test(ua);
    if (isIos || isAndroid) return true;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  function buildLightweightSyncPayload() {
    const merged = getMergedData();
    const nowIso = getNowIso();
    const syncLme = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      merged.meta && merged.meta.lastMeaningfulEditAt
    );
    const cleanMeta = {
      version: '3.0',
      profile: (merged.meta && merged.meta.profile) || 'personal',
      notebookId: (merged.meta && merged.meta.notebookId) || bakedNotebookId || '',
      lastUpdated: getTodayIso(),
      stateUpdatedAt: nowIso,
      ...(syncLme ? { lastMeaningfulEditAt: syncLme } : {}),
      defaultTheme: (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-style')) || 'botanical',
      masteredIds: Array.isArray(merged.meta && merged.meta.masteredIds) ? merged.meta.masteredIds : [],
      srs: compactSrsMap(merged.srs),
      todayStats: merged.todayStats,
      dailyLog: merged.dailyLog,
      noteMemory: merged.noteMemory,
      kbMemory: merged.kbMemory,
      studyPlan: merged.studyPlan,
      mockHistory: merged.mockHistory || [],
      uiMemory: merged.uiMemory || {},
      deletedNoteIds: (merged.meta && merged.meta.deletedNoteIds) || [],
      deletedTipIds: (merged.meta && merged.meta.deletedTipIds) || [],
      deletedCustomWords: (merged.meta && merged.meta.deletedCustomWords) || [],
      clearedCustomPackIds: (merged.meta && merged.meta.clearedCustomPackIds) || [],
      deletedKnowledgeIds: (merged.meta && merged.meta.deletedKnowledgeIds) || []
    };
    return {
      schema: 'ielts-folio-sync-v1',
      type: 'folio-sync',
      exportedAt: nowIso,
      meta: cleanMeta,
      customWords: collectActiveCustomWordsList(merged),
      editedNotes: localState.editedNotes || {},
      addedNotes: Array.isArray(localState.addedNotes) ? localState.addedNotes : [],
      addedKnowledge: Array.isArray(localState.addedKnowledge) ? localState.addedKnowledge : [],
      editedKnowledge: localState.editedKnowledge || {}
    };
  }

  function exportStateSyncJson() {
    const payload = buildLightweightSyncPayload();
    const jsonStr = JSON.stringify(payload);
    const filename = `ielts-folio-sync-${getTodayIso()}.json`;
    const kbLabel = `${Math.max(1, Math.round(jsonStr.length / 1024))} KB`;

    const triggerDownload = () => {
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (typeof showToast === 'function') {
        showToast(`已导出轻量同步包（约 ${kbLabel}），可在另一台设备无损合并导入`);
      }
    };

    try {
      if (
        isMobileSharePreferred() &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof File === 'function'
      ) {
        const file = new File([jsonStr], filename, { type: 'application/json' });
        const canShareFiles = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
        if (canShareFiles) {
          navigator.share({
            files: [file],
            title: 'IELTS Folio 轻量同步包',
            text: `IELTS Folio 进度同步包（${getTodayIso()}，约 ${kbLabel}）`
          }).then(() => {
            if (typeof showToast === 'function') showToast(`已分享轻量同步包（约 ${kbLabel}）`);
          }).catch(err => {
            if (err && err.name === 'AbortError') return;
            triggerDownload();
          });
          return payload;
        }
      }
    } catch (e) {}

    triggerDownload();
    return payload;
  }
  if (typeof window !== 'undefined') window.exportStateSyncJson = exportStateSyncJson;

  function buildIncomingLocalStateFromBackup(imported, opts) {
    const o = opts || {};
    const isSyncPack = Boolean(o.isSyncPack);
    const stampNow = Boolean(o.stampNow);
    const im = (imported && imported.meta && typeof imported.meta === 'object') ? imported.meta : {};
    const rawTs = String(im.stateUpdatedAt || imported.exportedAt || im.lastUpdated || '');
    const effTs = stampNow ? getNowIso() : (rawTs || getNowIso());

    const incoming = createEmptyLocalState();
    incoming.stateUpdatedAt = effTs;
    incoming.lastMeaningfulEditAt = normalizeIsoTimestamp(
      im.lastMeaningfulEditAt || (imported && imported.lastMeaningfulEditAt)
    );
    incoming.dirty = o.markDirty === false ? false : true;

    const baseMap = new Map((baseData.notes || []).map(n => [n.id, n]));
    const baseKbById = new Map((baseData.knowledge || []).map(k => [k.id, k]));

    if (isSyncPack) {
      if (Array.isArray(imported.addedNotes)) {
        incoming.addedNotes = imported.addedNotes.filter(n => n && n.id && !baseMap.has(n.id));
        imported.addedNotes.forEach(n => {
          if (n && n.id && baseMap.has(n.id)) incoming.editedNotes[n.id] = n;
        });
      }
      if (imported.editedNotes && typeof imported.editedNotes === 'object') {
        Object.keys(imported.editedNotes).forEach(nid => {
          const n = imported.editedNotes[nid];
          if (n && typeof n === 'object') incoming.editedNotes[nid] = n;
        });
      }
      if (Array.isArray(imported.notes)) {
        imported.notes.forEach(n => {
          if (!n || !n.id) return;
          if (baseMap.has(n.id)) {
            if (JSON.stringify(baseMap.get(n.id)) !== JSON.stringify(n)) incoming.editedNotes[n.id] = n;
          } else if (!incoming.addedNotes.some(x => x && x.id === n.id)) {
            incoming.addedNotes.push(n);
          }
        });
      }
      if (Array.isArray(imported.addedKnowledge)) {
        incoming.addedKnowledge = imported.addedKnowledge.filter(k => k && k.id);
      }
      if (imported.editedKnowledge && typeof imported.editedKnowledge === 'object') {
        incoming.editedKnowledge = { ...imported.editedKnowledge };
      }
      if (Array.isArray(imported.knowledge)) {
        imported.knowledge.forEach(k => {
          if (!k || !k.id) return;
          if (baseKbById.has(k.id)) {
            if (JSON.stringify(baseKbById.get(k.id)) !== JSON.stringify(k)) incoming.editedKnowledge[k.id] = k;
          } else if (!incoming.addedKnowledge.some(x => x && x.id === k.id)) {
            incoming.addedKnowledge.push(k);
          }
        });
      }
      if (Array.isArray(im.deletedNoteIds)) incoming.deletedNoteIds = im.deletedNoteIds.map(String).filter(Boolean);
      if (Array.isArray(im.deletedKnowledgeIds)) incoming.deletedKnowledgeIds = im.deletedKnowledgeIds.map(String).filter(Boolean);
      if (Array.isArray(im.deletedTipIds)) incoming.deletedTipIds = im.deletedTipIds.map(String).filter(Boolean);
      if (Array.isArray(imported.customWords)) {
        incoming.customWords = imported.customWords.filter(cw => cw && cw.mod && cw.w).map(cw => ({
          mod: String(cw.mod).trim().toLowerCase(),
          tier: cw.tier || cw.t || 'T1',
          w: String(cw.w).trim(),
          m: String(cw.m || ''),
          k: cw.k || (String(cw.w).includes(' ') ? 'phrase' : 'word'),
          f: cw.f || '',
          src: cw.src || '极速录词',
          tip: cw.tip || ''
        }));
      }
    } else {
      const notesArr = Array.isArray(imported.notes) ? imported.notes : [];
      const impIds = new Set(notesArr.map(n => n && n.id).filter(Boolean));
      incoming.addedNotes = notesArr.filter(n => n && n.id && !baseMap.has(n.id));
      notesArr.forEach(n => {
        if (n && n.id && baseMap.has(n.id) && JSON.stringify(baseMap.get(n.id)) !== JSON.stringify(n)) {
          incoming.editedNotes[n.id] = n;
        }
      });
      const delNotesSet = new Set(Array.isArray(im.deletedNoteIds) ? im.deletedNoteIds.map(String) : []);
      if (o.includeImplicitBaseDeletes) {
        (baseData.notes || []).forEach(n => { if (n && n.id && !impIds.has(n.id)) delNotesSet.add(n.id); });
      }
      impIds.forEach(id => delNotesSet.delete(id));
      incoming.deletedNoteIds = Array.from(delNotesSet);

      const activeImpTipIds = new Set();
      if (Array.isArray(imported.knowledge)) {
        const impKbIds = new Set(imported.knowledge.map(k => k && k.id).filter(Boolean));
        incoming.addedKnowledge = imported.knowledge.filter(k => k && k.id && !baseKbById.has(k.id));
        imported.knowledge.forEach(k => {
          if (k && k.type === 'tips' && Array.isArray(k.items)) {
            k.items.forEach(it => { if (it && it.id) activeImpTipIds.add(String(it.id)); });
          }
          if (k && k.id && baseKbById.has(k.id) && JSON.stringify(baseKbById.get(k.id)) !== JSON.stringify(k)) {
            incoming.editedKnowledge[k.id] = k;
          }
        });
        const deletedKbSet = new Set(Array.isArray(im.deletedKnowledgeIds) ? im.deletedKnowledgeIds : []);
        if (o.includeImplicitBaseDeletes) {
          (baseData.knowledge || []).forEach(k => {
            if (k && k.id && !impKbIds.has(k.id)) deletedKbSet.add(k.id);
          });
        }
        impKbIds.forEach(id => deletedKbSet.delete(id));
        incoming.deletedKnowledgeIds = Array.from(deletedKbSet);
      } else if (Array.isArray(im.deletedKnowledgeIds)) {
        incoming.deletedKnowledgeIds = im.deletedKnowledgeIds.map(String).filter(Boolean);
      }
      if (Array.isArray(im.deletedTipIds)) {
        incoming.deletedTipIds = im.deletedTipIds.map(String).filter(id => id && !activeImpTipIds.has(id));
      }

      const extractedCustom = [];
      if (Array.isArray(imported.packs) && imported.packs.length > 0) {
        const basePackIdSet = new Set((baseData.packs || []).map(p => p && p.id).filter(Boolean));
        const expandedPacks = expandPacks(imported.packs);
        const extraNonBase = [];
        expandedPacks.forEach(pk => {
          if (!pk) return;
          if (String(pk.id || '').endsWith('-CUSTOM') && Array.isArray(pk.items)) {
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
        incoming.importedPacks = extraNonBase.length > 0 ? extraNonBase : null;
      }
      if (Array.isArray(imported.customWords)) {
        imported.customWords.forEach(cw => {
          if (cw && cw.mod && cw.w) extractedCustom.push(cw);
        });
      }
      incoming.customWords = extractedCustom;
    }

    if (Array.isArray(im.masteredIds)) incoming.masteredIds = im.masteredIds.map(String);
    if (im.srs && typeof im.srs === 'object') {
      const expandedSrs = expandSrsMap(im.srs, effTs);
      if (stampNow) {
        Object.keys(expandedSrs).forEach(k => {
          if (expandedSrs[k]) expandedSrs[k].updatedAt = effTs;
        });
      }
      incoming.srs = expandedSrs;
    }
    if (im.todayStats && typeof im.todayStats === 'object') incoming.todayStats = im.todayStats;
    if (im.dailyLog && typeof im.dailyLog === 'object') incoming.dailyLog = mergeDailyLogMaps(null, im.dailyLog);
    if (im.noteMemory || im.speakingFeedback) {
      const nm = migrateLegacySpeakingFeedbackIntoNoteMemory(im.noteMemory, im.speakingFeedback);
      if (stampNow) {
        Object.keys(nm).forEach(nid => {
          const entry = nm[nid];
          if (!entry || typeof entry !== 'object') return;
          entry.updatedAt = effTs;
          if (Array.isArray(entry.highlights)) entry.highlightsUpdatedAt = effTs;
          if (entry.examinerFeedback && typeof entry.examinerFeedback === 'object') {
            entry.examinerFeedback = { ...entry.examinerFeedback, updatedAt: effTs };
          }
          if (entry.examinerFeedbackBySlot && typeof entry.examinerFeedbackBySlot === 'object') {
            const stampedBySlot = {};
            Object.keys(entry.examinerFeedbackBySlot).forEach(sk => {
              const sv = entry.examinerFeedbackBySlot[sk];
              if (sv && typeof sv === 'object') stampedBySlot[sk] = { ...sv, updatedAt: effTs };
            });
            entry.examinerFeedbackBySlot = stampedBySlot;
          }
        });
      }
      incoming.noteMemory = nm;
    }
    if (im.kbMemory && typeof im.kbMemory === 'object') {
      const km = {};
      Object.keys(im.kbMemory).forEach(kid => {
        if (im.kbMemory[kid] && typeof im.kbMemory[kid] === 'object') {
          km[kid] = stampNow ? { ...im.kbMemory[kid], updatedAt: effTs } : { ...im.kbMemory[kid] };
        }
      });
      incoming.kbMemory = km;
    }
    if (im.studyPlan && typeof im.studyPlan === 'object') incoming.studyPlan = { ...im.studyPlan };
    if (Array.isArray(im.mockHistory)) {
      incoming.mockHistory = im.mockHistory.map(normalizeMockAttemptRecord).filter(Boolean).slice(-MOCK_HISTORY_MAX);
    }
    if (im.uiMemory && typeof im.uiMemory === 'object') {
      const nextUi = { ...im.uiMemory };
      if (stampNow && im.uiMemory.activeDrafts && typeof im.uiMemory.activeDrafts === 'object') {
        const restoredDrafts = {};
        Object.keys(im.uiMemory.activeDrafts).forEach(dk => {
          const dv = im.uiMemory.activeDrafts[dk];
          if (dv && typeof dv === 'object' && dv.cleared === true) {
            restoredDrafts[dk] = { text: '', cleared: true, updatedAt: effTs };
          } else {
            const txt = typeof dv === 'string' ? dv : (dv && typeof dv === 'object' ? String(dv.text || '') : '');
            restoredDrafts[dk] = { text: txt, updatedAt: effTs };
          }
        });
        nextUi.activeDrafts = restoredDrafts;
      }
      incoming.uiMemory = nextUi;
    }

    const activeCwKeySet = new Set((incoming.customWords || []).map(cw => `${cw.mod}|${String(cw.w).trim().toLowerCase()}`));
    if (Array.isArray(im.deletedCustomWords)) {
      incoming.deletedCustomWords = im.deletedCustomWords
        .map(parseDeletedCustomEntry)
        .filter(p => p && !activeCwKeySet.has(`${p.mod}|${p.w.toLowerCase()}`));
    }
    if (Array.isArray(im.clearedCustomPackIds)) {
      incoming.clearedCustomPackIds = im.clearedCustomPackIds.map(String).filter(Boolean);
    }
    return incoming;
  }

  function applyImportedBackupObject(imported, mode) {
    const chosenMode = mode === 'overwrite' ? 'overwrite' : 'merge';
    const isSyncPack = Boolean(
      imported &&
      (imported.type === 'folio-sync' || imported.schema === 'ielts-folio-sync-v1' || !Array.isArray(imported.notes))
    );
    const incoming = buildIncomingLocalStateFromBackup(imported, {
      isSyncPack,
      stampNow: chosenMode === 'overwrite',
      includeImplicitBaseDeletes: chosenMode === 'overwrite' && !isSyncPack
    });

    if (chosenMode === 'merge') {
      const curTs = String((localState && localState.stateUpdatedAt) || '');
      const incTs = String(incoming.stateUpdatedAt || '');
      localState = incTs >= curTs
        ? mergeTwoLocalStates(localState, incoming)
        : mergeTwoLocalStates(incoming, localState);
      if (localState.importedPacks) {
        rebuildPackMeaningIndex([...(baseData.packs || []), ...localState.importedPacks]);
      }
    } else {
      localState = incoming;
      if (localState.importedPacks) {
        rebuildPackMeaningIndex([...(baseData.packs || []), ...localState.importedPacks]);
      }
      localState.stateUpdatedAt = getNowIso();
    }

    resetCompactedSrsCache();
    bumpPacksRev();
    markDirty();
    if (typeof renderAll === 'function') renderAll();
    const srsCnt = localState.srs ? Object.keys(localState.srs).length : 0;
    const cwCnt = Array.isArray(localState.customWords) ? localState.customWords.length : 0;
    if (typeof showToast === 'function') {
      showToast(
        chosenMode === 'merge'
          ? `无损合并导入成功（SRS ${srsCnt} 条 · 自定义词 ${cwCnt} 个 · 已保留两端最新进度）`
          : `覆盖恢复成功（SRS ${srsCnt} 条 · 自定义词 ${cwCnt} 个）`
      );
    }
    return true;
  }

  let _pendingImportPayload = null;
  function openImportModeModal(imported, filename) {
    const modal = document.getElementById('import-mode-modal');
    if (!modal) {
      applyImportedBackupObject(imported, 'merge');
      return;
    }
    _pendingImportPayload = imported;
    const sumEl = document.getElementById('imp-mode-summary');
    if (sumEl) {
      const isSyncPack = Boolean(imported.type === 'folio-sync' || imported.schema === 'ielts-folio-sync-v1' || !Array.isArray(imported.notes));
      const im = (imported.meta && typeof imported.meta === 'object') ? imported.meta : {};
      const srsCnt = (im.srs && typeof im.srs === 'object') ? Object.keys(im.srs).length : 0;
      const daysCnt = (im.dailyLog && typeof im.dailyLog === 'object') ? Object.keys(im.dailyLog).length : 0;
      const notesCnt = Array.isArray(imported.notes)
        ? imported.notes.length
        : ((Array.isArray(imported.addedNotes) ? imported.addedNotes.length : 0) + Object.keys(imported.editedNotes || {}).length);
      const cwCnt = Array.isArray(imported.customWords) ? imported.customWords.length : 0;
      const safeName = typeof escapeHtml === 'function' ? escapeHtml(filename || 'backup.json') : String(filename || 'backup.json');
      sumEl.innerHTML = `文件：<strong>${safeName}</strong>（${isSyncPack ? '⚡ 轻量同步包' : '📦 完整备份包'}）<br>包含：SRS 记忆 <strong>${srsCnt}</strong> 条 · 打卡 <strong>${daysCnt}</strong> 天 · 笔记变更 <strong>${notesCnt}</strong> 篇 · 自定义词 <strong>${cwCnt}</strong> 个。`;
    }
    modal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function closeImportModeModal() {
    _pendingImportPayload = null;
    const modal = document.getElementById('import-mode-modal');
    if (modal) modal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  function confirmImportModeChoice(mode) {
    const payload = _pendingImportPayload;
    closeImportModeModal();
    if (payload) applyImportedBackupObject(payload, mode);
  }

  function importBackupJsonFile(file, modeOpt) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        const isValid = Boolean(
          imported &&
          typeof imported === 'object' &&
          (Array.isArray(imported.notes) ||
            imported.type === 'folio-sync' ||
            imported.schema === 'ielts-folio-sync-v1' ||
            (imported.meta && typeof imported.meta === 'object'))
        );
        if (!isValid) throw new Error('invalid');

        if (modeOpt === 'merge' || modeOpt === 'overwrite') {
          applyImportedBackupObject(imported, modeOpt);
        } else {
          openImportModeModal(imported, file.name);
        }
      } catch (err) {
        if (typeof showToast === 'function') showToast('导入失败：JSON 格式不正确（需为轻量同步包或完整备份 JSON）');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // =========================================================================
  // V22.1 LAN Real-Time Bidirectional Sync, Auto-Reconnect & PWA Client
  // (Relative /api/*, /sw.js, /manifest.webmanifest Only — Zero Hardcoded URLs)
  // =========================================================================
  const LAN_TOKEN_KEY = 'ielts_folio_lan_token_v1';
  const LAN_LAST_SYNC_KEY = 'ielts_folio_lan_last_sync_v1';
  const PWA_FP_KEY = 'ielts_folio_pwa_fp_v1';
  const RECONNECT_PROBE_INTERVAL_MS = 4000;
  const LIVE_POLL_INTERVAL_MS = 5000;
  const WAKE_UP_RETRY_DELAYS_MS = [400, 1500, 3500];
  const PAGEHIDE_MAX_UTF8_BYTES = 60 * 1024;
  const MAX_SPEAKING_PRECACHE_CLIPS = 600;
  const RECONNECT_DEBOUNCE_MS = 2500;
  const HEALTH_PROBE_TIMEOUT_MS = 5000;

  const lanSyncState = {
    online: false,
    staticWeb: false,
    lanEnabled: false,
    mdnsHost: '',
    lanUrl: '',
    lanIpUrl: '',
    lanIpUrls: [],
    caInstallUrl: '',
    caQrSvg: '',
    isLoopback: false,
    authRequired: false,
    authenticated: false,
    pairCode: null,
    qrSvg: '',
    profile: '',
    port: 0,
    https: false,
    speechAssessConfigured: false,
    speechAssessReady: false,
    speechAssessEngines: null,
    speechAssessError: '',
    diskStats: null,
    bakedHtmlStats: null,
    lastRebuildBlockedError: '',
    rateLimitRetryAfter: 0,
    etag: '',
    lastSyncedAt: '',
    lastContentUpdatedAt: '',
    status: (typeof location !== 'undefined' && location && location.protocol && location.protocol !== 'file:') ? 'offline' : 'local', // 'local' | 'offline' | 'static-web' | 'synced' | 'syncing' | 'auth_required' | 'error'
    pendingContentSync: false,
    hasUnsyncedLocal: false,
    rerunPushAfterFlight: false,
    syncTimer: null,
    reconnectTimer: null,
    livePollTimer: null,
    livePollActive: false,
    wakeRetryTimer: null,
    wakeRetryAttempt: 0,
    inFlight: false,
    rebuilding: false,
    syncingNow: false,
    lastContentSig: ''
  };

  function utf8ByteLength(str) {
    const s = String(str || '');
    try {
      if (typeof TextEncoder === 'function') {
        return new TextEncoder().encode(s).length;
      }
    } catch (e) {}
    let bytes = 0;
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        i++;
        bytes += 4;
      } else {
        bytes += 3;
      }
    }
    return bytes;
  }

  const pwaState = {
    supported: false,
    secureContext: false,
    swRegistered: false,
    swRegistration: null,
    swActive: false,
    swError: '',
    storagePersisted: false,
    appCached: false,
    dictCachedCount: 0,
    dictTotal: 30,
    dictCaching: false,
    dictProgressDone: 0,
    dictProgressTotal: 30,
    dictLastFailed: 0,
    dictFingerprint: '',
    papersCachedCount: 0,
    papersTotal: 0,
    papersCaching: false,
    papersProgressDone: 0,
    papersProgressTotal: 0,
    papersLastFailed: 0,
    papersFingerprint: '',
    audioCachedCount: 0,
    audioStageCachedCount: 0,
    audioStageTotal: 0,
    audioCaching: false,
    audioProgressDone: 0,
    audioProgressTotal: 0,
    audioLastFailed: 0,
    audioStageLabel: 'T1',
    appFingerprint: '',
    swAppCodeHash: '',
    swSchemaVersion: '',
    lastAppCacheRefreshAt: '',
    updateReady: false
  };

  const _autoSyncDictAttemptedFps = new Set();
  const _autoSyncPapersAttemptedFps = new Set();

  function readPwaFingerprints() {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(PWA_FP_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_e) {
      return {};
    }
  }

  function writePwaFingerprints(patch) {
    try {
      if (typeof localStorage === 'undefined') return;
      const prev = readPwaFingerprints();
      const next = { ...prev, ...(patch || {}), savedAt: getNowIso() };
      localStorage.setItem(PWA_FP_KEY, JSON.stringify(next));
    } catch (_e) {}
  }

  function clearPwaFingerprints() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(PWA_FP_KEY);
    } catch (_e) {}
    _autoSyncDictAttemptedFps.clear();
    _autoSyncPapersAttemptedFps.clear();
  }

  function getPwaOriginModeInfo() {
    const origin = (typeof location !== 'undefined' && location)
      ? (
        (location.origin && location.origin !== 'null')
          ? String(location.origin)
          : (location.protocol && location.host ? `${location.protocol}//${location.host}` : '')
      )
      : '';
    let isStandalone = false;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        if (window.matchMedia('(display-mode: standalone)').matches) isStandalone = true;
      }
    } catch (_e) {}
    try {
      if (typeof navigator !== 'undefined' && navigator && navigator.standalone === true) {
        isStandalone = true;
      }
    } catch (_e) {}
    let isMobileOrIos = false;
    try {
      const ua = (typeof navigator !== 'undefined' && navigator && navigator.userAgent) ? String(navigator.userAgent) : '';
      const maxTouch = (typeof navigator !== 'undefined' && navigator && Number(navigator.maxTouchPoints)) || 0;
      isMobileOrIos = /iPhone|iPad|iPod|Android|Mobile|CriOS|FxiOS/i.test(ua) || (/Macintosh/i.test(ua) && maxTouch > 1);
    } catch (_e) {}

    let mode = 'desktop';
    let text = '';
    if (isStandalone) {
      mode = 'standalone';
      text = `📱 当前入口：主屏幕独立 App (${origin || '未知地址'})`;
    } else if (isMobileOrIos) {
      mode = 'mobile-tab';
      text = `🧭 当前在浏览器标签页 (${origin || '未知地址'}) — 与主屏幕 App 缓存独立，建议从主屏幕图标打开避免重复缓存`;
    } else {
      mode = 'desktop';
      text = `💻 当前入口：${origin || '未知地址'}`;
    }
    return { origin, mode, isStandalone, isMobileOrIos, text };
  }

  function refreshPwaOriginBadgeUi() {
    if (typeof document === 'undefined') return;
    const isNet = isNetworkOriginAvailable() && !lanSyncState.staticWeb;
    let badge = document.getElementById('lan-pwa-origin-badge');
    if (!isNet) {
      if (badge && badge.style) badge.style.display = 'none';
      return;
    }
    const info = getPwaOriginModeInfo();
    if (!info.origin) {
      if (badge && badge.style) badge.style.display = 'none';
      return;
    }
    if (!badge && typeof document.createElement === 'function') {
      const statusEl = document.getElementById('lan-pwa-status-text');
      const pwaSec = document.getElementById('lan-pwa-section');
      const descEl = document.getElementById('lan-sync-status-desc');
      const hostParent = (statusEl && statusEl.parentNode) || pwaSec || (descEl && descEl.parentNode) || null;
      if (hostParent && typeof hostParent.appendChild === 'function') {
        badge = document.createElement('div');
        badge.id = 'lan-pwa-origin-badge';
        badge.className = 'lan-pwa-origin-badge';
        if (badge.style) {
          badge.style.fontSize = '11.5px';
          badge.style.lineHeight = '1.5';
          badge.style.marginTop = '5px';
          badge.style.padding = '4px 8px';
          badge.style.borderRadius = '6px';
          badge.style.background = 'var(--subtle, rgba(128,128,128,0.08))';
          badge.style.color = 'var(--ink-muted, #666)';
          badge.style.wordBreak = 'break-all';
        }
        try {
          if (statusEl && statusEl.parentNode === hostParent && typeof hostParent.insertBefore === 'function') {
            hostParent.insertBefore(badge, statusEl.nextSibling || null);
          } else {
            hostParent.appendChild(badge);
          }
        } catch (_e) {
          try { hostParent.appendChild(badge); } catch (_e2) {}
        }
      }
    }
    if (badge) {
      if (badge.style) {
        badge.style.display = 'block';
        badge.style.color = info.mode === 'mobile-tab' ? 'var(--ochre, #b45309)' : 'var(--ink-muted, #666)';
      }
      if (badge.dataset) badge.dataset.originMode = info.mode;
      badge.textContent = info.text;
    }
  }

  function isNetworkOriginAvailable() {
    try {
      return typeof location !== 'undefined' && Boolean(location && location.protocol && location.protocol !== 'file:');
    } catch (e) {
      return false;
    }
  }

  function isSecurePwaContext() {
    if (!isNetworkOriginAvailable()) return false;
    try {
      if (typeof window !== 'undefined' && window.isSecureContext === true) return true;
      return typeof location !== 'undefined' && location.protocol === 'https:';
    } catch (e) {
      return false;
    }
  }

  function getStoredLanToken() {
    try {
      return String(localStorage.getItem(LAN_TOKEN_KEY) || '').trim();
    } catch (e) {
      return '';
    }
  }

  function setStoredLanToken(tok) {
    try {
      const clean = String(tok || '').trim();
      if (clean) localStorage.setItem(LAN_TOKEN_KEY, clean);
      else localStorage.removeItem(LAN_TOKEN_KEY);
    } catch (e) {}
  }

  function readLanLastSyncRecord() {
    try {
      const raw = localStorage.getItem(LAN_LAST_SYNC_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeLanLastSyncRecord(patch) {
    try {
      const prev = readLanLastSyncRecord();
      const next = { ...prev, ...(patch || {}), savedAt: getNowIso() };
      localStorage.setItem(LAN_LAST_SYNC_KEY, JSON.stringify(next));
    } catch (e) {}
  }

  function getLastSyncedMeaningfulAt() {
    const rec = readLanLastSyncRecord();
    return normalizeIsoTimestamp(rec && rec.syncedMeaningfulAt);
  }

  function setLastSyncedMeaningfulAt(isoStr) {
    const clean = normalizeIsoTimestamp(isoStr);
    if (!clean) return;
    const prev = getLastSyncedMeaningfulAt();
    const next = maxIsoTimestamp(prev, clean);
    writeLanLastSyncRecord({ syncedMeaningfulAt: next });
  }

  function getLastSyncedContentSig() {
    const rec = readLanLastSyncRecord();
    if (rec && rec.contentSigByKey && typeof rec.contentSigByKey === 'object' && typeof rec.contentSigByKey[STORAGE_KEY] === 'string') {
      return rec.contentSigByKey[STORAGE_KEY];
    }
    if (rec && typeof rec.lastSyncedContentSig === 'string' && (!rec.storageKey || rec.storageKey === STORAGE_KEY)) {
      return rec.lastSyncedContentSig;
    }
    return '';
  }

  function setLastSyncedContentSig(sig) {
    const clean = String(sig || '');
    const rec = readLanLastSyncRecord();
    const byKey = (rec && rec.contentSigByKey && typeof rec.contentSigByKey === 'object')
      ? { ...rec.contentSigByKey }
      : {};
    byKey[STORAGE_KEY] = clean;
    writeLanLastSyncRecord({
      storageKey: STORAGE_KEY,
      lastSyncedContentSig: clean,
      contentSigByKey: byKey
    });
  }

  function hasLocalContentMutations() {
    return Boolean(
      (Array.isArray(localState.addedNotes) && localState.addedNotes.length > 0) ||
      (localState.editedNotes && Object.keys(localState.editedNotes).length > 0) ||
      (Array.isArray(localState.deletedNoteIds) && localState.deletedNoteIds.length > 0) ||
      (Array.isArray(localState.addedKnowledge) && localState.addedKnowledge.length > 0) ||
      (localState.editedKnowledge && Object.keys(localState.editedKnowledge).length > 0) ||
      (Array.isArray(localState.deletedKnowledgeIds) && localState.deletedKnowledgeIds.length > 0) ||
      (Array.isArray(localState.deletedTipIds) && localState.deletedTipIds.length > 0) ||
      (Array.isArray(localState.customWords) && localState.customWords.length > 0) ||
      (Array.isArray(localState.deletedCustomWords) && localState.deletedCustomWords.length > 0) ||
      (Array.isArray(localState.clearedCustomPackIds) && localState.clearedCustomPackIds.length > 0)
    );
  }

  function hasUnsyncedLocalContent() {
    if (lanSyncState.pendingContentSync) return true;
    const curSig = computeLocalContentFingerprint();
    const persistedSig = getLastSyncedContentSig();
    if (persistedSig) return curSig !== persistedSig;
    return hasLocalContentMutations();
  }

  function extractAndStripUrlLanToken() {
    if (!isNetworkOriginAvailable()) return '';
    try {
      const searchStr = typeof location !== 'undefined' ? (location.search || '') : '';
      if (!searchStr || !searchStr.includes('token=')) return '';
      const params = new URLSearchParams(searchStr);
      const tok = String(params.get('token') || '').trim();
      if (!tok) return '';
      setStoredLanToken(tok);
      params.delete('token');
      const nextSearch = params.toString();
      const cleanUrl = `${location.pathname}${nextSearch ? '?' + nextSearch : ''}${location.hash || ''}`;
      if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
        history.replaceState(null, '', cleanUrl);
      }
      return tok;
    } catch (e) {
      return '';
    }
  }

  // Strip ?token=... from address bar immediately on module load
  extractAndStripUrlLanToken();

  function computeLocalContentFingerprint() {
    try {
      return JSON.stringify({
        an: (localState.addedNotes || []).map(n => [n && n.id, n && n.updatedAt, n && n.title]),
        en: Object.keys(localState.editedNotes || {}).sort().map(k => [k, localState.editedNotes[k] && localState.editedNotes[k].updatedAt]),
        dn: localState.deletedNoteIds || [],
        ak: (localState.addedKnowledge || []).map(k => [k && k.id, k && k.updatedAt, k && Array.isArray(k.items) ? k.items.length : 0]),
        ek: Object.keys(localState.editedKnowledge || {}).sort().map(k => [k, localState.editedKnowledge[k] && localState.editedKnowledge[k].updatedAt]),
        dk: localState.deletedKnowledgeIds || [],
        dt: localState.deletedTipIds || [],
        cw: (localState.customWords || []).map(c => [c && c.mod, c && c.w, c && c.m, c && c.tip]),
        dcw: localState.deletedCustomWords || [],
        ccp: localState.clearedCustomPackIds || []
      });
    } catch (e) {
      return String(Date.now());
    }
  }
  lanSyncState.lastContentSig = computeLocalContentFingerprint();

  function getLocalSyncStats(dataOpt) {
    const d = dataOpt || getMergedData();
    const srsMap = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};
    let srsCount = 0;
    for (const k in srsMap) {
      if (Object.prototype.hasOwnProperty.call(srsMap, k) && srsMap[k] && srsMap[k].w) {
        srsCount++;
      }
    }
    const dailyLog = (d && d.dailyLog && typeof d.dailyLog === 'object') ? d.dailyLog : {};
    let dailyDays = 0;
    for (const iso in dailyLog) {
      if (!Object.prototype.hasOwnProperty.call(dailyLog, iso)) continue;
      const rec = dailyLog[iso];
      if (rec && typeof rec === 'object' && Math.max(0, Number(rec.done) || 0) > 0) {
        dailyDays++;
      }
    }
    const lastMeaningfulEditAt = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      d && d.meta && d.meta.lastMeaningfulEditAt
    );
    const hasUnsyncedLocal = Boolean(
      lanSyncState.hasUnsyncedLocal ||
      lanSyncState.pendingContentSync ||
      hasAnyDirtyTrackedChanges()
    );
    return { srsCount, dailyDays, lastMeaningfulEditAt, hasUnsyncedLocal };
  }

  function formatSyncClockHHMM(isoStr) {
    try {
      const d = isoStr ? new Date(isoStr) : new Date();
      if (isNaN(d.getTime())) return '';
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch (e) {
      return '';
    }
  }

  function formatMeaningfulTimeLabel(isoStr) {
    const clean = normalizeIsoTimestamp(isoStr);
    if (!clean) return '';
    try {
      const d = new Date(clean);
      if (isNaN(d.getTime())) return '';
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      if (isoTimestampToLocalDate(clean) === getTodayIso()) return hhmm;
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${mm}-${dd} ${hhmm}`;
    } catch (e) {
      return '';
    }
  }

  function updateDiskStatsFromResponse(respObj) {
    if (!respObj || typeof respObj !== 'object') return;
    const hasSummary = (
      respObj.srsCount !== undefined ||
      respObj.dailyDays !== undefined ||
      respObj.lastMeaningfulEditAt !== undefined ||
      (respObj.meta && typeof respObj.meta === 'object')
    );
    if (!hasSummary) return;
    const prev = (lanSyncState.diskStats && typeof lanSyncState.diskStats === 'object') ? lanSyncState.diskStats : {};
    const meta = (respObj.meta && typeof respObj.meta === 'object') ? respObj.meta : {};
    const nextDisk = {
      srsCount: typeof respObj.srsCount === 'number'
        ? respObj.srsCount
        : (meta.srs && typeof meta.srs === 'object' ? Object.keys(meta.srs).length : (Number(prev.srsCount) || 0)),
      dailyDays: typeof respObj.dailyDays === 'number'
        ? respObj.dailyDays
        : (Number(prev.dailyDays) || 0),
      customWordCount: typeof respObj.customWordCount === 'number'
        ? respObj.customWordCount
        : (Number(prev.customWordCount) || 0),
      lastMeaningfulEditAt: maxIsoTimestamp(
        prev.lastMeaningfulEditAt,
        normalizeIsoTimestamp(respObj.lastMeaningfulEditAt || meta.lastMeaningfulEditAt)
      ),
      stateUpdatedAt: String(respObj.stateUpdatedAt || meta.stateUpdatedAt || prev.stateUpdatedAt || '')
    };
    lanSyncState.diskStats = nextDisk;
    if (lanSyncState.bakedHtmlStats && typeof lanSyncState.bakedHtmlStats === 'object') {
      const bs = lanSyncState.bakedHtmlStats;
      const dSrs = Number(nextDisk.srsCount) || 0;
      const bSrs = Number(bs.srsCount) || 0;
      const dEdit = normalizeIsoTimestamp(nextDisk.lastMeaningfulEditAt);
      const bEdit = normalizeIsoTimestamp(bs.lastMeaningfulEditAt);
      bs.needsRebuild = Boolean(
        dSrs > 0 && (
          !bs.exists ||
          dSrs > bSrs ||
          (dEdit && (!bEdit || Date.parse(dEdit) > Date.parse(bEdit)))
        )
      );
    }
  }

  function refreshLanSyncPillUi() {
    if (typeof document === 'undefined') return;
    const hhmm = formatSyncClockHHMM(lanSyncState.lastSyncedAt);
    const hasPending = Boolean(lanSyncState.hasUnsyncedLocal || lanSyncState.pendingContentSync || hasAnyDirtyTrackedChanges());

    let pillCls = '';
    let dotClasses = [];
    let syncStateTag = 'local';
    let pillText = '💾 本地存储';
    let dotText = '💾';
    let pillTitle = '当前为离线本地存储模式（点击查看跨设备同步与轻量同步包）';

    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb) {
      syncStateTag = 'local';
      dotClasses = ['is-local'];
      pillText = '💾 本地存储';
      dotText = '💾';
      pillTitle = lanSyncState.staticWeb
        ? '当前为静态网页本地存储模式（进度保存在本机浏览器，点击可重试连接或使用轻量同步包跨设备合并）'
        : '当前为离线本地存储模式（点击查看跨设备同步与轻量同步包）';
    } else if (lanSyncState.status === 'syncing' || lanSyncState.syncingNow) {
      syncStateTag = 'syncing';
      pillCls = 'is-syncing';
      dotClasses = ['is-syncing'];
      pillText = '🔄 同步中...';
      dotText = '🔄';
      pillTitle = '正在与电脑端实时双向同步学习进度';
    } else if (lanSyncState.status === 'auth_required' || (lanSyncState.online && lanSyncState.authRequired && !lanSyncState.authenticated)) {
      syncStateTag = 'auth';
      pillCls = 'is-auth-required';
      dotClasses = ['is-auth', 'is-auth-required'];
      pillText = '🔒 需配对';
      dotText = '🔒';
      pillTitle = hasPending
        ? '电脑服务在线但需重新配对（本机有待回传进度已安全排队，点击输入 6 位配对码后将立即自动回传）'
        : '电脑服务在线但需输入 6 位配对码完成联机（点击在应用内直接配对）';
    } else if (!lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local') {
      syncStateTag = 'offline';
      pillCls = 'is-offline-pending';
      dotClasses = ['is-offline', 'is-offline-pending'];
      pillText = hasPending ? '🟠 离线待回传' : '🟠 离线学习中';
      dotText = '🟠';
      pillTitle = '进度已安全存在本机缓存，连回 Wi-Fi/重启电脑服务后自动双向合并（点击立刻重连并同步）';
    } else if (lanSyncState.status === 'error') {
      syncStateTag = 'error';
      pillCls = 'is-error';
      dotClasses = ['is-error'];
      pillText = '⚠️ 同步待重试';
      dotText = '⚠️';
      pillTitle = '上次同步异常，点击立即重试双向同步或导出同步包';
    } else {
      syncStateTag = 'synced';
      pillCls = 'is-synced';
      dotClasses = ['is-synced'];
      pillText = hhmm ? `🟢 已实时同步 ${hhmm}` : '🟢 已实时同步';
      dotText = '🟢';
      if (lanSyncState.lanEnabled && !lanSyncState.isLoopback) {
        pillTitle = '已通过局域网与电脑端实时双向同步（点击管理同步与 PWA 离线词典）';
      } else if (lanSyncState.lanEnabled && lanSyncState.isLoopback) {
        pillTitle = '已开启本机与局域网实时同步（点击显示扫码二维码与证书安装引导）';
      } else {
        pillTitle = '已连接本机同步服务，进度自动落盘 data/（点击管理或查看对比）';
      }
    }

    const pill = document.getElementById('lan-sync-pill');
    if (pill) {
      pill.classList.remove('is-synced', 'is-syncing', 'is-lan', 'is-error', 'is-offline-pending', 'is-auth-required');
      if (pillCls) pill.classList.add(pillCls);
      pill.textContent = pillText;
      pill.title = pillTitle;
    }

    // Keep top-left #profile-badge aligned with live connection mode (never contradict top-right sync pill!)
    const profileBadgeEl = document.getElementById('profile-badge');
    if (profileBadgeEl) {
      const isDemo = Boolean(baseData && baseData.meta && baseData.meta.profile === 'demo');
      if (profileBadgeEl.classList && typeof profileBadgeEl.classList.remove === 'function') {
        profileBadgeEl.classList.remove('is-online', 'is-warn');
      }
      if (isDemo) {
        profileBadgeEl.textContent = 'Demo 演示';
        profileBadgeEl.title = '当前为公开演示数据档案';
      } else if (syncStateTag === 'synced' || syncStateTag === 'syncing') {
        profileBadgeEl.textContent = '联机版';
        if (profileBadgeEl.classList && typeof profileBadgeEl.classList.add === 'function') {
          profileBadgeEl.classList.add('is-online');
        }
        profileBadgeEl.title = lanSyncState.lanEnabled
          ? '已连接局域网实时同步服务（进度自动落盘，支持跨设备同步）'
          : '已连接本机实时同步服务（进度自动落盘 data/）';
      } else if (syncStateTag === 'auth') {
        profileBadgeEl.textContent = '待配对';
        if (profileBadgeEl.classList && typeof profileBadgeEl.classList.add === 'function') {
          profileBadgeEl.classList.add('is-warn');
        }
        profileBadgeEl.title = '已检测到电脑服务，点击右上角输入 6 位配对码即可恢复实时同步';
      } else if (syncStateTag === 'error') {
        profileBadgeEl.textContent = '待重试';
        if (profileBadgeEl.classList && typeof profileBadgeEl.classList.add === 'function') {
          profileBadgeEl.classList.add('is-warn');
        }
        profileBadgeEl.title = '上次同步异常，点击右上角状态胶囊可立即重试';
      } else {
        profileBadgeEl.textContent = '离线版';
        profileBadgeEl.title = isNetworkOriginAvailable() && !lanSyncState.staticWeb
          ? '当前未连上电脑服务，进度安全存于本机缓存（连回同一 Wi-Fi/热点后自动重连同步）'
          : '当前为单文件离线本地模式（进度保存在本机浏览器）';
      }
    }

    // Keep bottom-left save/export button calm when real-time LAN sync is healthy
    updateDirtyBadge();

    // Mirror live sync status into any training-bar compact .trainer-sync-dot elements
    if (typeof document.querySelectorAll === 'function') {
      try {
        const dots = document.querySelectorAll('.trainer-sync-dot, .lan-sync-dot-mirror');
        if (dots && dots.length) {
          dots.forEach(dot => {
            if (!dot) return;
            if (dot.classList && typeof dot.classList.remove === 'function') {
              dot.classList.remove('is-synced', 'is-syncing', 'is-offline', 'is-offline-pending', 'is-auth', 'is-auth-required', 'is-error', 'is-local');
              dotClasses.forEach(c => dot.classList.add(c));
            }
            if (typeof dot.setAttribute === 'function') {
              dot.setAttribute('data-sync-state', syncStateTag);
              dot.setAttribute('aria-label', `同步状态：${pillText}`);
            }
            dot.title = `${pillText} · ${pillTitle}`;
            const labelEl = typeof dot.querySelector === 'function' ? dot.querySelector('.tsd-label') : null;
            const iconEl = typeof dot.querySelector === 'function' ? dot.querySelector('.tsd-icon') : null;
            if (iconEl) iconEl.textContent = dotText;
            if (labelEl) labelEl.textContent = pillText;
            if (!iconEl && !labelEl && !(typeof dot.querySelector === 'function' && dot.querySelector('.tsd-dot'))) {
              dot.textContent = dotText;
            }
          });
        }
      } catch (e) {}
    }
  }

  function refreshPwaModalSectionUi() {
    if (typeof document === 'undefined') return;
    const pwaSec = document.getElementById('lan-pwa-section');
    const statusEl = document.getElementById('lan-pwa-status-text');
    const dictBox = document.getElementById('lan-pwa-dict-box');
    const dictCntEl = document.getElementById('lan-pwa-dict-count');
    const dictBadgeEl = document.getElementById('lan-pwa-dict-badge');
    const progWrap = document.getElementById('lan-pwa-progress-wrap');
    const progFill = document.getElementById('lan-pwa-progress-fill');
    const progLabel = document.getElementById('lan-pwa-progress-label');
    const cacheBtn = document.getElementById('btn-pwa-cache-dict');
    const papersBtn = document.getElementById('btn-pwa-cache-papers');
    const papersCntEl = document.getElementById('lan-pwa-papers-count');
    const papersBadgeEl = document.getElementById('lan-pwa-papers-badge');
    const papersProgWrap = document.getElementById('lan-pwa-papers-progress-wrap');
    const papersProgFill = document.getElementById('lan-pwa-papers-progress-fill');
    const papersProgLabel = document.getElementById('lan-pwa-papers-progress-label');
    const audioBtn = document.getElementById('btn-pwa-cache-audio');
    const audioCntEl = document.getElementById('lan-pwa-audio-count');
    const audioBadgeEl = document.getElementById('lan-pwa-audio-badge');
    const audioProgWrap = document.getElementById('lan-pwa-audio-progress-wrap');
    const audioProgFill = document.getElementById('lan-pwa-audio-progress-fill');
    const audioProgLabel = document.getElementById('lan-pwa-audio-progress-label');

    if (!pwaSec) return;
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb) {
      pwaSec.style.display = 'none';
      refreshPwaOriginBadgeUi();
      return;
    }
    pwaSec.style.display = 'block';
    refreshPwaOriginBadgeUi();

    const isSecure = Boolean(pwaState.secureContext || isSecurePwaContext() || lanSyncState.https);
    if (!isSecure) {
      if (statusEl) {
        statusEl.classList.remove('is-ready');
        statusEl.textContent = '当前为 HTTP 联机，电脑端选模式 [3] 开启 HTTPS + PWA 即可解锁断网杀后台秒开与麦克风录音。';
      }
      if (dictBox) dictBox.style.display = 'none';
      return;
    }

    if (!pwaState.swActive) {
      if (statusEl) {
        statusEl.classList.remove('is-ready');
        if (pwaState.swError) {
          statusEl.textContent = `⚠️ 离线服务初始化受限：${pwaState.swError}（若刚安装证书，重启 Safari 或刷新一次即可激活）`;
        } else if (pwaState.supported) {
          statusEl.textContent = '⏳ 正在激活 PWA 离线原生模式…（首次接入请稍候或刷新一次页面）';
        } else {
          statusEl.textContent = '当前浏览器暂不支持 Service Worker 离线原生模式，本地数据仍会安全保存在 localStorage 中。';
        }
      }
      if (dictBox) dictBox.style.display = 'none';
      return;
    }

    if (statusEl) {
      statusEl.classList.add('is-ready');
      statusEl.textContent = '✅ 已开启断网秒开（关网页/切飞行模式均可直接打开学习）';
    }
    if (dictBox) dictBox.style.display = 'block';

    const total = Math.max(1, Number(pwaState.dictTotal) || 30);
    const cached = Math.min(total, Math.max(0, Number(pwaState.dictCachedCount) || 0));
    const allReady = !pwaState.dictCaching && cached >= total;

    if (dictCntEl) dictCntEl.textContent = `牛津离线词典分片：${cached} / ${total}`;
    if (dictBadgeEl) {
      dictBadgeEl.style.display = allReady ? 'inline-flex' : 'none';
      dictBadgeEl.textContent = '✅ 4.9 万牛津词条已全量离线就绪';
    }

    if (progWrap) progWrap.style.display = pwaState.dictCaching ? 'flex' : 'none';
    if (pwaState.dictCaching) {
      const done = Math.max(0, Number(pwaState.dictProgressDone) || 0);
      const pTotal = Math.max(1, Number(pwaState.dictProgressTotal) || total);
      const pct = Math.min(100, Math.round((done / pTotal) * 100));
      if (progFill) progFill.style.width = `${pct}%`;
      if (progLabel) progLabel.textContent = `${done} / ${pTotal}`;
    }

    if (cacheBtn) {
      cacheBtn.disabled = Boolean(pwaState.dictCaching);
      if (pwaState.dictCaching) {
        const done = Math.max(0, Number(pwaState.dictProgressDone) || 0);
        const pTotal = Math.max(1, Number(pwaState.dictProgressTotal) || total);
        cacheBtn.textContent = `⏳ 正在预缓存牛津词典 (${done}/${pTotal})…`;
      } else if (allReady) {
        cacheBtn.textContent = '✅ 全套已离线（点此校验增量更新）';
      } else if (cached > 0 && cached < total) {
        cacheBtn.textContent = `📥 补齐剩余 ${total - cached} 个词典分片`;
      } else {
        cacheBtn.textContent = '📥 一键预缓存全套牛津词典（~4.6 MiB）';
      }
    }

    const pTotalCount = Math.max(0, Number(pwaState.papersTotal) || 0);
    const pCached = pTotalCount > 0
      ? Math.min(pTotalCount, Math.max(0, Number(pwaState.papersCachedCount) || 0))
      : Math.max(0, Number(pwaState.papersCachedCount) || 0);
    const papersAllReady = !pwaState.papersCaching && pTotalCount > 0 && pCached >= pTotalCount;

    if (papersCntEl) {
      papersCntEl.textContent = pTotalCount > 0
        ? `剑雅真卷文本分片：${pCached} / ${pTotalCount}`
        : '剑雅真卷文本分片：可按需预缓存（不含音频）';
    }
    if (papersBadgeEl) {
      papersBadgeEl.style.display = papersAllReady ? 'inline-flex' : 'none';
      papersBadgeEl.textContent = '✅ 剑雅真卷文本已全量离线就绪';
    }
    if (papersProgWrap) papersProgWrap.style.display = pwaState.papersCaching ? 'flex' : 'none';
    if (pwaState.papersCaching) {
      const done = Math.max(0, Number(pwaState.papersProgressDone) || 0);
      const tot = Math.max(1, Number(pwaState.papersProgressTotal) || pTotalCount || 1);
      const pct = Math.min(100, Math.round((done / tot) * 100));
      if (papersProgFill) papersProgFill.style.width = `${pct}%`;
      if (papersProgLabel) papersProgLabel.textContent = `${done} / ${tot}`;
    }
    if (papersBtn) {
      papersBtn.disabled = Boolean(pwaState.papersCaching);
      if (pwaState.papersCaching) {
        const done = Math.max(0, Number(pwaState.papersProgressDone) || 0);
        const tot = Math.max(1, Number(pwaState.papersProgressTotal) || pTotalCount || 1);
        papersBtn.textContent = `⏳ 正在预缓存剑雅真卷 (${done}/${tot})…`;
      } else if (papersAllReady) {
        papersBtn.textContent = '✅ 剑雅真卷文本已离线就绪（点此校验增量更新）';
      } else if (pCached > 0 && pTotalCount > pCached) {
        papersBtn.textContent = `📥 补齐剩余 ${pTotalCount - pCached} 个真卷文本分片`;
      } else {
        papersBtn.textContent = '📥 预缓存剑雅真卷文本 (~1.5 MiB，不含音频)';
      }
    }

    const aCached = Math.max(0, Number(pwaState.audioCachedCount) || 0);
    const aStageCached = Math.max(0, Number(pwaState.audioStageCachedCount) || 0);
    const aStageTot = Math.max(0, Number(pwaState.audioStageTotal) || 0);
    const hasAutoPack = typeof autoAudioStore !== 'undefined' && autoAudioStore && autoAudioStore.totalFiles > 0;
    const audioManifestLoading = !hasAutoPack && typeof autoAudioStore !== 'undefined' && autoAudioStore && !autoAudioStore.loaded && !autoAudioStore.failed;
    const accCode = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
    const audioCounts = (hasAutoPack && autoAudioStore.counts) ? autoAudioStore.counts : null;
    const effAcc = (audioCounts && audioCounts[accCode] > 0)
      ? accCode
      : (['en-GB', 'en-US', 'en-AU'].find(a => audioCounts && audioCounts[a] > 0) || accCode);
    const accLabel = effAcc === 'en-US' ? '美音' : (effAcc === 'en-AU' ? '澳音' : '英音');
    const audioStageReady = !pwaState.audioCaching && aStageTot > 0 && aStageCached >= aStageTot;

    if (audioCntEl) {
      if (audioManifestLoading) {
        audioCntEl.textContent = '离线神经语音本机缓存：正在检查离线语音索引…';
      } else if (!hasAutoPack) {
        audioCntEl.textContent = '离线神经语音本机缓存：未检测到电脑端 audio/ 离线语音包';
      } else if (aStageTot > 0) {
        audioCntEl.textContent = `离线神经语音本机缓存：本阶段 ${Math.min(aStageTot, aStageCached)}/${aStageTot} · 共存 ${aCached} 条（${accLabel}）`;
      } else {
        audioCntEl.textContent = `离线神经语音本机缓存：已存 ${aCached} 条（支持 iPhone/iPad 断网播 ${accLabel}）`;
      }
    }
    if (audioBadgeEl) {
      audioBadgeEl.style.display = audioStageReady ? 'inline-flex' : 'none';
      audioBadgeEl.textContent = `✅ ${pwaState.audioStageLabel || 'T1'} 阶段${accLabel}已离线就绪`;
    }
    if (audioProgWrap) audioProgWrap.style.display = pwaState.audioCaching ? 'flex' : 'none';
    if (pwaState.audioCaching) {
      const done = Math.max(0, Number(pwaState.audioProgressDone) || 0);
      const tot = Math.max(1, Number(pwaState.audioProgressTotal) || aStageTot || 1);
      const pct = Math.min(100, Math.round((done / tot) * 100));
      if (audioProgFill) audioProgFill.style.width = `${pct}%`;
      if (audioProgLabel) audioProgLabel.textContent = `${done} / ${tot}`;
    }
    if (audioBtn) {
      audioBtn.disabled = Boolean(pwaState.audioCaching) || !hasAutoPack;
      if (pwaState.audioCaching) {
        const done = Math.max(0, Number(pwaState.audioProgressDone) || 0);
        const tot = Math.max(1, Number(pwaState.audioProgressTotal) || aStageTot || 1);
        audioBtn.textContent = `⏳ 正在预缓存本阶段${accLabel} (${done}/${tot})…`;
      } else if (audioManifestLoading) {
        audioBtn.textContent = '⏳ 正在检查离线语音索引…';
      } else if (!hasAutoPack) {
        audioBtn.textContent = '🔊 预缓存本阶段离线语音（需先生成 audio/ 包）';
      } else if (audioStageReady) {
        audioBtn.textContent = `✅ 本阶段${accLabel}已缓存到本机（点此校验补齐）`;
      } else if (aStageCached > 0 && aStageTot > aStageCached) {
        audioBtn.textContent = `🔊 补齐本阶段剩余 ${aStageTot - aStageCached} 条${accLabel}离线语音`;
      } else {
        audioBtn.textContent = `🔊 预缓存本阶段${accLabel}离线语音 (~20 MiB)`;
      }
    }
  }

  function refreshLanSyncModalUi() {
    if (typeof document === 'undefined') return;
    const titleEl = document.getElementById('lan-sync-status-title');
    const descEl = document.getElementById('lan-sync-status-desc');
    const compareGrid = document.getElementById('lan-progress-compare');
    const localValEl = document.getElementById('lan-local-progress-val');
    const localTimeEl = document.getElementById('lan-local-progress-time');
    const localPendingTag = document.getElementById('lan-local-pending-tag');
    const diskValEl = document.getElementById('lan-disk-progress-val');
    const diskTimeEl = document.getElementById('lan-disk-progress-time');

    const pairSec = document.getElementById('lan-pair-section');
    const caCard = document.getElementById('lan-ca-card');
    const caQrSvgEl = document.getElementById('lan-ca-qr-svg');
    const caUrlTextEl = document.getElementById('lan-ca-url-text');
    const qrCard = document.getElementById('lan-qr-card');
    const qrTitleEl = document.getElementById('lan-qr-title');
    const qrSvgEl = document.getElementById('lan-qr-svg');
    const urlTextEl = document.getElementById('lan-url-text');
    const ipUrlRow = document.getElementById('lan-ip-url-row');
    const ipUrlTextEl = document.getElementById('lan-ip-url-text');
    const pairCodeEl = document.getElementById('lan-pair-code-display');
    const pairCodeRow = document.getElementById('lan-pair-code-row');
    const srvActions = document.getElementById('lan-server-actions');
    const syncNowBtn = document.getElementById('btn-lan-sync-now');
    const advDetails = document.getElementById('lan-advanced-details');
    const advBadge = document.getElementById('lan-advanced-summary-badge');
    const rebuildHintEl = document.getElementById('lan-rebuild-hint');
    const rebuildBlockedEl = document.getElementById('lan-rebuild-blocked-box');
    const rebuildBtn = document.getElementById('btn-lan-rebuild');

    const isNetOrigin = isNetworkOriginAvailable() && !lanSyncState.staticWeb;
    const hhmm = formatSyncClockHHMM(lanSyncState.lastSyncedAt);
    const localStats = getLocalSyncStats();
    const localTimeText = formatMeaningfulTimeLabel(localStats.lastMeaningfulEditAt) || '暂无记录';

    if (compareGrid) {
      compareGrid.style.display = (isNetOrigin || lanSyncState.diskStats) ? 'grid' : 'none';
    }
    if (localValEl) localValEl.textContent = `${localStats.srsCount} 词 · ${localStats.dailyDays} 天`;
    if (localTimeEl) localTimeEl.textContent = `最新有效学习：${localTimeText}`;
    if (localPendingTag) {
      localPendingTag.style.display = (isNetOrigin && localStats.hasUnsyncedLocal) ? 'inline-flex' : 'none';
    }
    if (lanSyncState.diskStats && typeof lanSyncState.diskStats === 'object') {
      const ds = lanSyncState.diskStats;
      const dTime = formatMeaningfulTimeLabel(ds.lastMeaningfulEditAt) || '暂无记录';
      if (diskValEl) diskValEl.textContent = `${Number(ds.srsCount) || 0} 词 · ${Number(ds.dailyDays) || 0} 天`;
      if (diskTimeEl) {
        diskTimeEl.textContent = `最新有效学习：${dTime}${!lanSyncState.online ? '（上次连线）' : ''}`;
      }
    } else if (!lanSyncState.online) {
      if (diskValEl) diskValEl.textContent = isNetOrigin ? '离线未连接' : '本地文件模式';
      if (diskTimeEl) diskTimeEl.textContent = isNetOrigin ? '连回 Wi-Fi / 重启电脑服务后自动读取' : '无需服务端，直接本机保存';
    } else {
      if (diskValEl) diskValEl.textContent = '读取中…';
      if (diskTimeEl) diskTimeEl.textContent = '最新有效学习：—';
    }

    refreshPwaModalSectionUi();

    if (!isNetOrigin) {
      if (titleEl) {
        titleEl.textContent = lanSyncState.staticWeb
          ? '💾 当前为静态网页本地存储模式'
          : '💾 当前为纯离线本地存储模式';
      }
      if (descEl) descEl.textContent = '数据实时保存在浏览器 localStorage，并自动镜像备份至 IndexedDB。如需电脑与 iPhone / iPad 实时双向同步，请运行电脑端服务脚本，或直接使用下方轻量同步包。';
      if (pairSec) pairSec.style.display = 'none';
      if (caCard) caCard.style.display = 'none';
      if (qrCard) qrCard.style.display = 'none';
      if (srvActions) srvActions.style.display = 'none';
      if (advDetails) advDetails.style.display = 'none';
      return;
    }

    const needAuth = Boolean(
      lanSyncState.status === 'auth_required' ||
      (lanSyncState.online && lanSyncState.authRequired && !lanSyncState.authenticated)
    );
    if (pairSec) {
      pairSec.style.display = needAuth ? 'block' : 'none';
      if (pairSec.classList && typeof pairSec.classList.toggle === 'function') {
        pairSec.classList.toggle('lan-pair-section-active', needAuth);
      }
    }
    const pairErrEl = document.getElementById('lan-pair-error');
    if (pairErrEl && needAuth && lanSyncState.rateLimitRetryAfter > 0 && !pairErrEl.textContent) {
      pairErrEl.style.display = 'block';
      pairErrEl.textContent = `尝试次数过多，请约 ${lanSyncState.rateLimitRetryAfter} 秒后重新输入 6 位配对码`;
    }

    if (needAuth) {
      if (titleEl) titleEl.textContent = '🔒 电脑在线但需输入 6 位配对码';
      if (descEl) {
        descEl.textContent = localStats.hasUnsyncedLocal
          ? '已检测到电脑同步服务，本机未回传进度已安全保留在队列中。请在下方直接输入 6 位配对码，验证通过后将立即自动回传并双向同步（无需刷新页面）。'
          : '已检测到电脑同步服务，但当前设备尚未配对或登录态已过期。请在下方输入电脑端显示的 6 位配对码即可恢复实时双向同步。';
      }
    } else if (!lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local') {
      if (titleEl) titleEl.textContent = '📡 暂未检测到电脑服务（点击重试或确认同一 Wi-Fi）';
      if (descEl) {
        descEl.textContent = localStats.hasUnsyncedLocal
          ? '本机有待回传进度并已安全保存在离线缓存中；当电脑开启服务且处于同一 Wi-Fi/热点时，应用会在前台每 4 秒及切回时自动重连并回传，也可点击下方按钮立刻重试。'
          : '当前未检测到电脑同步服务，你仍可照常刷词、记笔记与模考（进度安全存于本机）；电脑开启服务且在同一 Wi-Fi/热点后会在前台每 4 秒自动重连并双向无损合并。';
      }
    } else if (lanSyncState.lanEnabled) {
      if (titleEl) titleEl.textContent = '✅ 已连接电脑实时同步';
      if (descEl) {
        const hostLabel = lanSyncState.isLoopback ? '局域网主机运行中' : '局域网实时同步已连接';
        const protoLabel = lanSyncState.https ? 'HTTPS 安全联机' : 'HTTP 局域网联机';
        descEl.textContent = `${hostLabel} · 当前档案：${lanSyncState.profile || 'personal'} · ${protoLabel} · ${hhmm ? '最近同步 ' + hhmm : '实时自动同步已开启'} · 每次刷词与笔记改动自动落盘。`;
      }
    } else {
      if (titleEl) titleEl.textContent = '✅ 已连接电脑实时同步';
      if (descEl) {
        descEl.textContent = `本机实时同步已连接 · 当前档案：${lanSyncState.profile || 'personal'} · ${hhmm ? '最近同步 ' + hhmm : '实时自动同步已开启'} · 如需 iPhone / iPad 扫码直连与 PWA 断网秒开，请选启动菜单模式 [3]。`;
      }
    }

    if (srvActions) srvActions.style.display = !needAuth ? 'block' : 'none';
    if (syncNowBtn) {
      syncNowBtn.disabled = Boolean(lanSyncState.syncingNow);
      if (lanSyncState.syncingNow) {
        syncNowBtn.textContent = '⏳ 正在探测并双向同步…';
      } else if (!lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local') {
        syncNowBtn.textContent = '🔄 立即重连并双向同步（点击重试）';
      } else {
        syncNowBtn.textContent = '🔄 立即双向同步（出门前 / 回家后点这里）';
      }
    }

    const showCa = Boolean(lanSyncState.online && lanSyncState.isLoopback && lanSyncState.caInstallUrl && lanSyncState.caQrSvg);
    if (caCard) caCard.style.display = showCa ? 'flex' : 'none';
    if (showCa) {
      if (caQrSvgEl) caQrSvgEl.innerHTML = lanSyncState.caQrSvg;
      if (caUrlTextEl) caUrlTextEl.textContent = lanSyncState.caInstallUrl;
    }

    const showQr = Boolean(lanSyncState.online && lanSyncState.isLoopback && lanSyncState.lanEnabled && lanSyncState.qrSvg);
    if (qrCard) qrCard.style.display = showQr ? 'flex' : 'none';
    if (showQr) {
      if (qrTitleEl) {
        qrTitleEl.textContent = showCa
          ? '📱 步骤 2：扫码直连学习（优先 .local 固定地址，免输配对码）'
          : '📱 iPhone / iPad 扫码即连（免输配对码）';
      }
      if (qrSvgEl) qrSvgEl.innerHTML = lanSyncState.qrSvg;
      if (urlTextEl) urlTextEl.textContent = lanSyncState.lanUrl || '';
      const fallbackIps = Array.isArray(lanSyncState.lanIpUrls) && lanSyncState.lanIpUrls.length
        ? lanSyncState.lanIpUrls.filter(u => u && u !== lanSyncState.lanUrl)
        : (lanSyncState.lanIpUrl && lanSyncState.lanIpUrl !== lanSyncState.lanUrl ? [lanSyncState.lanIpUrl] : []);
      const hasFallbackIp = fallbackIps.length > 0;
      if (ipUrlRow) ipUrlRow.style.display = hasFallbackIp ? 'flex' : 'none';
      if (ipUrlTextEl) ipUrlTextEl.textContent = hasFallbackIp ? fallbackIps.join('  |  ') : '';
      if (pairCodeEl) pairCodeEl.textContent = lanSyncState.pairCode || '免密';
      if (pairCodeRow) pairCodeRow.style.display = lanSyncState.pairCode ? 'block' : 'none';
    }

    const showAdv = Boolean(lanSyncState.online && !needAuth);
    if (advDetails) {
      advDetails.style.display = showAdv ? 'block' : 'none';
      if (showAdv) {
        if (lanSyncState.lastRebuildBlockedError) {
          advDetails.open = true;
        } else if (!lanSyncState.isLoopback && !advDetails.dataset.userToggled) {
          advDetails.open = false;
        }
      }
    }

    if (showAdv) {
      const ds = lanSyncState.diskStats;
      const bs = lanSyncState.bakedHtmlStats;
      const dSrs = ds ? (Number(ds.srsCount) || 0) : 0;
      const bSrs = bs ? (Number(bs.srsCount) || 0) : 0;
      const bExists = Boolean(bs && bs.exists);
      const needsRebuild = Boolean(bs && bs.needsRebuild);

      if (advBadge) {
        advBadge.classList.remove('is-needs-rebuild', 'is-blocked');
        if (lanSyncState.lastRebuildBlockedError) {
          advBadge.classList.add('is-blocked');
          advBadge.textContent = '已拦截防误覆盖';
        } else if (!bs) {
          advBadge.textContent = '离线本固化';
        } else if (!bExists) {
          advBadge.classList.add('is-needs-rebuild');
          advBadge.textContent = '待生成离线本';
        } else if (needsRebuild) {
          advBadge.classList.add('is-needs-rebuild');
          advBadge.textContent = dSrs > bSrs ? `${dSrs} > ${bSrs} 词可固化` : '有更新可固化';
        } else if (dSrs === 0 && bSrs > 0) {
          advBadge.classList.add('is-blocked');
          advBadge.textContent = '防空覆盖保护';
        } else {
          advBadge.textContent = `已是最新 ${bSrs} 词`;
        }
      }

      if (rebuildHintEl) {
        if (!bs) {
          rebuildHintEl.textContent = '实时同步已自动落盘数据目录；仅当需要更新单个离线 HTML 文件时再点此固化。';
        } else if (!bExists) {
          rebuildHintEl.textContent = `磁盘尚未生成单个离线 HTML（当前磁盘 ${dSrs} 词），可点此一键打包固化。`;
        } else if (needsRebuild) {
          rebuildHintEl.textContent = dSrs > bSrs
            ? `磁盘有更新进度 ${dSrs} 词 > 离线本 ${bSrs} 词，可点此固化到磁盘离线本。`
            : `磁盘有较新的有效学习记录（${dSrs} 词），可点此固化更新磁盘离线本。`;
        } else if (dSrs === 0 && bSrs > 0) {
          rebuildHintEl.textContent = `⚠️ 磁盘当前 0 词，已有离线本含 ${bSrs} 词；直接固化将被服务端防空覆盖拦截，请先同步或导入完整进度。`;
        } else {
          rebuildHintEl.textContent = `离线本已是最新 ${bSrs} 词（无需重复固化）。`;
        }
      }

      if (rebuildBlockedEl) {
        if (lanSyncState.lastRebuildBlockedError) {
          rebuildBlockedEl.style.display = 'block';
          rebuildBlockedEl.textContent = lanSyncState.lastRebuildBlockedError;
        } else {
          rebuildBlockedEl.style.display = 'none';
          rebuildBlockedEl.textContent = '';
        }
      }
      if (rebuildBtn) {
        rebuildBtn.disabled = Boolean(lanSyncState.rebuilding);
        rebuildBtn.textContent = lanSyncState.rebuilding ? '⏳ 正在固化磁盘离线本…' : '📦 固化到磁盘离线本';
      }
    }
  }

  function openLanSyncModal(opts) {
    const o = opts || {};
    refreshLanSyncModalUi();
    const modal = document.getElementById('lan-sync-modal');
    if (modal) modal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
    if (pwaState.swActive) {
      requestPwaCacheStatus();
    }
    const isNeedAuth = Boolean(
      lanSyncState.status === 'auth_required' ||
      (lanSyncState.online && lanSyncState.authRequired && !lanSyncState.authenticated)
    );
    if (isNetworkOriginAvailable() && !o.skipProbe) {
      if (o.fromPillClick) {
        if (isNeedAuth) {
          probeLanServer({ silentAuthPrompt: true, skipAutoPull: true }).then(res => {
            if (res && res.ok && lanSyncState.authenticated) {
              probeAndReconnectLanServer({ force: true, alwaysPush: true, silent: false });
            }
          });
        } else {
          bidirectionalSyncNow({ allowRetryFromStatic: true, fromPillClick: true, quietIfStatic: true });
        }
      } else if (!lanSyncState.staticWeb) {
        if (lanSyncState.online && lanSyncState.authenticated) {
          probeLanServer({ silentAuthPrompt: true, skipAutoPull: true });
        } else if (!lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local') {
          probeAndReconnectLanServer({ force: true, silent: true });
        }
      }
    }
    if (o.focusPair || isNeedAuth) {
      setTimeout(() => {
        try {
          const inp = document.getElementById('lan-pair-code-input');
          if (inp) inp.focus();
        } catch (e) {}
      }, 40);
    }
  }

  function closeLanSyncModal() {
    const modal = document.getElementById('lan-sync-modal');
    if (modal) modal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  function buildAuthHeaders(extraHeaders) {
    const headers = { ...(extraHeaders || {}) };
    const tok = getStoredLanToken();
    if (tok) headers['X-Folio-Token'] = tok;
    return headers;
  }

  function buildServerSyncPayload(includeContent) {
    const merged = getMergedData();
    const lme = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      merged.meta && merged.meta.lastMeaningfulEditAt
    );
    const cleanMeta = {
      version: '3.0',
      profile: (merged.meta && merged.meta.profile) || 'personal',
      notebookId: (merged.meta && merged.meta.notebookId) || bakedNotebookId || '',
      lastUpdated: getTodayIso(),
      stateUpdatedAt: String(localState.stateUpdatedAt || (merged.meta && merged.meta.stateUpdatedAt) || getNowIso()),
      lastMeaningfulEditAt: lme,
      defaultTheme: (typeof document !== 'undefined' && document.documentElement && document.documentElement.getAttribute('data-style')) || 'botanical',
      masteredIds: Array.isArray(merged.meta && merged.meta.masteredIds) ? merged.meta.masteredIds : [],
      srs: compactSrsMap(merged.srs),
      todayStats: merged.todayStats,
      dailyLog: merged.dailyLog,
      noteMemory: merged.noteMemory,
      kbMemory: merged.kbMemory,
      studyPlan: merged.studyPlan,
      mockHistory: merged.mockHistory || [],
      uiMemory: merged.uiMemory || {},
      deletedNoteIds: (merged.meta && merged.meta.deletedNoteIds) || [],
      deletedTipIds: (merged.meta && merged.meta.deletedTipIds) || [],
      deletedCustomWords: (merged.meta && merged.meta.deletedCustomWords) || [],
      clearedCustomPackIds: (merged.meta && merged.meta.clearedCustomPackIds) || [],
      deletedKnowledgeIds: (merged.meta && merged.meta.deletedKnowledgeIds) || []
    };
    const body = { meta: cleanMeta, contentChanged: Boolean(includeContent), baseEtag: String(lanSyncState.etag || '') };
    if (includeContent) {
      body.customWords = collectActiveCustomWordsList(merged);
      const changedNotes = [
        ...(Array.isArray(localState.addedNotes) ? localState.addedNotes : []),
        ...Object.values(localState.editedNotes || {})
      ].filter(n => n && n.id);
      const changedKb = [
        ...(Array.isArray(localState.addedKnowledge) ? localState.addedKnowledge : []),
        ...Object.values(localState.editedKnowledge || {})
      ].filter(k => k && k.id);
      if (changedNotes.length) body.notes = changedNotes;
      if (changedKb.length) body.knowledge = changedKb;
    }
    return body;
  }

  function buildDeltaServerSyncPayload(opts) {
    const o = opts || {};
    const maxBytes = (typeof o.maxBytes === 'number' && o.maxBytes > 2048) ? o.maxBytes : 56000;
    const merged = getMergedData();
    const today = getTodayIso();
    const lme = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      merged.meta && merged.meta.lastMeaningfulEditAt
    );
    const deltaMeta = {
      version: '3.0',
      profile: (merged.meta && merged.meta.profile) || 'personal',
      notebookId: (merged.meta && merged.meta.notebookId) || bakedNotebookId || '',
      lastUpdated: today,
      stateUpdatedAt: String(localState.stateUpdatedAt || (merged.meta && merged.meta.stateUpdatedAt) || getNowIso()),
      lastMeaningfulEditAt: lme
    };

    const allSrs = (merged && merged.srs && typeof merged.srs === 'object') ? merged.srs : {};
    const dirtySrs = {};
    let dirtySrsCount = 0;
    _dirtySrsKeys.forEach(k => {
      if (Object.prototype.hasOwnProperty.call(allSrs, k) && allSrs[k]) {
        const t = compactSrsEntry(k, allSrs[k]);
        if (t) {
          dirtySrs[k] = t;
          dirtySrsCount++;
        }
      }
    });
    if (
      dirtySrsCount === 0 &&
      _dirtyNoteMemoryKeys.size === 0 &&
      _dirtyKbMemoryKeys.size === 0 &&
      _dirtyDraftKeys.size === 0 &&
      _dirtyUiSyncKeys.size === 0 &&
      !_dirtyMastered &&
      !_dirtyStudyPlan &&
      !_dirtyMockHistory &&
      localState && localState.srs && typeof localState.srs === 'object'
    ) {
      const sinceTs = String(lanSyncState.lastSyncedAt || '');
      const recentCandidates = [];
      Object.keys(localState.srs).forEach(k => {
        const rec = allSrs[k] || localState.srs[k];
        if (!rec || typeof rec !== 'object') return;
        const ts = String(rec.updatedAt || '');
        const shiftSec = Math.max(0, Math.round(Number(rec.dueShiftSec) || 0));
        const shiftIso = shiftSec > 0 ? epochSecToIso(shiftSec) : '';
        const effTs = (shiftIso && (!ts || shiftIso > ts)) ? shiftIso : ts;
        if (
          (sinceTs && effTs && effTs >= sinceTs) ||
          String(rec.updated || '') === today ||
          (shiftIso && isoTimestampToLocalDate(shiftIso) === today)
        ) {
          recentCandidates.push({ k, ts: effTs, rec });
        }
      });
      recentCandidates.sort((a, b) => b.ts.localeCompare(a.ts));
      recentCandidates.slice(0, 60).forEach(item => {
        const t = compactSrsEntry(item.k, item.rec);
        if (t) {
          dirtySrs[item.k] = t;
          dirtySrsCount++;
        }
      });
    }
    if (dirtySrsCount > 0) deltaMeta.srs = dirtySrs;

    if (merged.todayStats && typeof merged.todayStats === 'object') {
      deltaMeta.todayStats = merged.todayStats;
    }
    if (merged.dailyLog && merged.dailyLog[today]) {
      deltaMeta.dailyLog = { [today]: merged.dailyLog[today] };
    }
    // StudyPlan delta guard: ONLY include studyPlan when explicitly edited locally!
    if (_dirtyStudyPlan && merged.studyPlan && typeof merged.studyPlan === 'object') {
      deltaMeta.studyPlan = merged.studyPlan;
    }
    if (_dirtyMastered && Array.isArray(merged.meta && merged.meta.masteredIds)) {
      deltaMeta.masteredIds = merged.meta.masteredIds;
    }
    if (_dirtyNoteMemoryKeys.size > 0 && merged.noteMemory && typeof merged.noteMemory === 'object') {
      const nmSub = {};
      _dirtyNoteMemoryKeys.forEach(k => {
        if (merged.noteMemory[k]) nmSub[k] = merged.noteMemory[k];
      });
      if (Object.keys(nmSub).length > 0) deltaMeta.noteMemory = nmSub;
    }
    if (_dirtyKbMemoryKeys.size > 0 && merged.kbMemory && typeof merged.kbMemory === 'object') {
      const kmSub = {};
      _dirtyKbMemoryKeys.forEach(k => {
        if (merged.kbMemory[k]) kmSub[k] = merged.kbMemory[k];
      });
      if (Object.keys(kmSub).length > 0) deltaMeta.kbMemory = kmSub;
    }
    if ((_dirtyMockHistory || _dirtyMockIds.size > 0) && Array.isArray(merged.mockHistory) && merged.mockHistory.length > 0) {
      if (_dirtyMockIds.size > 0) {
        const dirtyMocks = merged.mockHistory.filter(r => r && r.id && _dirtyMockIds.has(String(r.id)));
        if (dirtyMocks.length > 0) {
          deltaMeta.mockHistory = dirtyMocks;
        } else {
          deltaMeta.mockHistory = merged.mockHistory.slice(-3);
        }
      } else {
        deltaMeta.mockHistory = merged.mockHistory.slice(-3);
      }
    }
    if (merged.uiMemory && typeof merged.uiMemory === 'object') {
      const compactUi = {};
      if ((dirtySrsCount > 0 || _dirtyUiSyncKeys.has('srsTodayTrack')) && merged.uiMemory.srsTodayTrack) {
        compactUi.srsTodayTrack = merged.uiMemory.srsTodayTrack;
      }
      if (_dirtyUiSyncKeys.has('partLastStudied') && merged.uiMemory.partLastStudied) {
        compactUi.partLastStudied = merged.uiMemory.partLastStudied;
      }
      if (_dirtyUiSyncKeys.has('dictHistory') || _dirtyUiSyncKeys.has('dictHistoryUpdatedAt')) {
        compactUi.dictHistory = Array.isArray(merged.uiMemory.dictHistory)
          ? merged.uiMemory.dictHistory.slice(0, 30)
          : [];
        if (merged.uiMemory.dictHistoryUpdatedAt) {
          compactUi.dictHistoryUpdatedAt = String(merged.uiMemory.dictHistoryUpdatedAt);
        }
      }
      if (_dirtyUiSyncKeys.has('skipReadyLobby') && Object.prototype.hasOwnProperty.call(merged.uiMemory, 'skipReadyLobby')) {
        compactUi.skipReadyLobby = Boolean(merged.uiMemory.skipReadyLobby);
      }
      for (const echoKey of ['speakingEchoAutoStop', 'speakingEchoAutoAb', 'speakingEchoAutoPlay']) {
        if (_dirtyUiSyncKeys.has(echoKey) && Object.prototype.hasOwnProperty.call(merged.uiMemory, echoKey)) {
          compactUi[echoKey] = Boolean(merged.uiMemory[echoKey]);
        }
      }
      for (const dismissKey of ['dismissedRecoverySig', 'dismissedAdviceSig', 'sprintT1DismissedExamDate']) {
        if (_dirtyUiSyncKeys.has(dismissKey)) {
          compactUi[dismissKey] = typeof merged.uiMemory[dismissKey] === 'string' ? merged.uiMemory[dismissKey] : '';
        }
      }
      if (_dirtyUiSyncKeys.has('speakingOralLog') && merged.uiMemory.speakingOralLog && typeof merged.uiMemory.speakingOralLog === 'object') {
        compactUi.speakingOralLog = merged.uiMemory.speakingOralLog;
      }
      if (_dirtyUiSyncKeys.has('clearedClinicKeys') && merged.uiMemory.clearedClinicKeys && typeof merged.uiMemory.clearedClinicKeys === 'object') {
        compactUi.clearedClinicKeys = merged.uiMemory.clearedClinicKeys;
      }
      if ((_dirtyDraftKeys.size > 0 || _dirtyUiSyncKeys.has('activeDrafts')) && merged.uiMemory.activeDrafts && typeof merged.uiMemory.activeDrafts === 'object') {
        const draftsSub = {};
        if (_dirtyDraftKeys.size > 0) {
          _dirtyDraftKeys.forEach(dk => {
            if (Object.prototype.hasOwnProperty.call(merged.uiMemory.activeDrafts, dk) && merged.uiMemory.activeDrafts[dk]) {
              draftsSub[dk] = merged.uiMemory.activeDrafts[dk];
            }
          });
        } else {
          Object.assign(draftsSub, merged.uiMemory.activeDrafts);
        }
        if (Object.keys(draftsSub).length > 0) compactUi.activeDrafts = draftsSub;
      }
      if (Object.keys(compactUi).length > 0) deltaMeta.uiMemory = compactUi;
    }

    const payload = { delta: true, baseEtag: String(lanSyncState.etag || ''), meta: deltaMeta };
    if (o.returnMeta) payload.returnMeta = true;

    let incomplete = false;
    // Enforce exact UTF-8 byte budget so pagehide keepalive / sendBeacon never hits the 64 KiB cap (incl. CJK 3-byte chars)
    let serialized = JSON.stringify(payload);
    if (utf8ByteLength(serialized) > maxBytes && deltaMeta.mockHistory) {
      delete deltaMeta.mockHistory;
      incomplete = true;
      serialized = JSON.stringify(payload);
    }
    if (utf8ByteLength(serialized) > maxBytes && deltaMeta.uiMemory && deltaMeta.uiMemory.activeDrafts) {
      delete deltaMeta.uiMemory.activeDrafts;
      if (Object.keys(deltaMeta.uiMemory).length === 0) delete deltaMeta.uiMemory;
      incomplete = true;
      serialized = JSON.stringify(payload);
    }
    if (utf8ByteLength(serialized) > maxBytes && deltaMeta.noteMemory) {
      delete deltaMeta.noteMemory;
      incomplete = true;
      serialized = JSON.stringify(payload);
    }
    if (utf8ByteLength(serialized) > maxBytes && deltaMeta.srs) {
      const srsKeys = Object.keys(deltaMeta.srs);
      let cap = Math.min(80, srsKeys.length);
      while (cap > 10 && utf8ByteLength(serialized) > maxBytes) {
        const trimmed = {};
        srsKeys.slice(-cap).forEach(k => { trimmed[k] = deltaMeta.srs[k]; });
        deltaMeta.srs = trimmed;
        incomplete = true;
        serialized = JSON.stringify(payload);
        cap = Math.floor(cap / 2);
      }
    }
    if (utf8ByteLength(serialized) > maxBytes) {
      incomplete = true;
    }

    // Verify every tracked dirty item is actually represented in deltaMeta so regular fetch
    // falls back to full sync instead of leaving dirty keys stranded in a 1.5s retry loop!
    if (!incomplete) {
      const dmSrs = deltaMeta.srs || {};
      const dmNm = deltaMeta.noteMemory || {};
      const dmKb = deltaMeta.kbMemory || {};
      const dmUi = deltaMeta.uiMemory || {};
      const dmDrafts = dmUi.activeDrafts || {};
      const dmMockIds = new Set(Array.isArray(deltaMeta.mockHistory) ? deltaMeta.mockHistory.map(r => r && r.id ? String(r.id) : '').filter(Boolean) : []);
      if (!incomplete && _dirtySrsKeys.size > 0) {
        for (const k of _dirtySrsKeys) { if (!Object.prototype.hasOwnProperty.call(dmSrs, k)) { incomplete = true; break; } }
      }
      if (!incomplete && _dirtyNoteMemoryKeys.size > 0) {
        for (const k of _dirtyNoteMemoryKeys) { if (!Object.prototype.hasOwnProperty.call(dmNm, k)) { incomplete = true; break; } }
      }
      if (!incomplete && _dirtyKbMemoryKeys.size > 0) {
        for (const k of _dirtyKbMemoryKeys) { if (!Object.prototype.hasOwnProperty.call(dmKb, k)) { incomplete = true; break; } }
      }
      if (!incomplete && _dirtyDraftKeys.size > 0) {
        for (const k of _dirtyDraftKeys) { if (!Object.prototype.hasOwnProperty.call(dmDrafts, k)) { incomplete = true; break; } }
      }
      if (!incomplete && _dirtyUiSyncKeys.size > 0) {
        for (const k of _dirtyUiSyncKeys) { if (!Object.prototype.hasOwnProperty.call(dmUi, k)) { incomplete = true; break; } }
      }
      if (!incomplete && _dirtyMastered && !Array.isArray(deltaMeta.masteredIds)) incomplete = true;
      if (!incomplete && _dirtyStudyPlan && !(deltaMeta.studyPlan && typeof deltaMeta.studyPlan === 'object')) incomplete = true;
      if (!incomplete && _dirtyMockIds.size > 0) {
        for (const id of _dirtyMockIds) { if (!dmMockIds.has(id)) { incomplete = true; break; } }
      } else if (!incomplete && _dirtyMockHistory && !Array.isArray(deltaMeta.mockHistory)) {
        incomplete = true;
      }
    }

    Object.defineProperty(payload, 'incomplete', {
      value: incomplete,
      enumerable: false,
      configurable: true
    });
    return payload;
  }

  function buildContentDeltaServerSyncPayload(opts) {
    const o = opts || {};
    const maxBytes = (typeof o.maxBytes === 'number' && o.maxBytes > 2048) ? o.maxBytes : (58 * 1024);
    const merged = getMergedData();
    const today = getTodayIso();
    const lme = maxIsoTimestamp(
      localState && localState.lastMeaningfulEditAt,
      merged.meta && merged.meta.lastMeaningfulEditAt
    );
    const minMeta = {
      version: '3.0',
      profile: (merged.meta && merged.meta.profile) || 'personal',
      notebookId: (merged.meta && merged.meta.notebookId) || bakedNotebookId || '',
      lastUpdated: today,
      stateUpdatedAt: String(localState.stateUpdatedAt || (merged.meta && merged.meta.stateUpdatedAt) || getNowIso()),
      lastMeaningfulEditAt: lme,
      deletedNoteIds: (merged.meta && merged.meta.deletedNoteIds) || [],
      deletedTipIds: (merged.meta && merged.meta.deletedTipIds) || [],
      deletedCustomWords: (merged.meta && merged.meta.deletedCustomWords) || [],
      clearedCustomPackIds: (merged.meta && merged.meta.clearedCustomPackIds) || [],
      deletedKnowledgeIds: (merged.meta && merged.meta.deletedKnowledgeIds) || []
    };
    if (_dirtyStudyPlan && merged.studyPlan && typeof merged.studyPlan === 'object') {
      minMeta.studyPlan = merged.studyPlan;
    }
    if (_dirtyMastered && Array.isArray(merged.meta && merged.meta.masteredIds)) {
      minMeta.masteredIds = merged.meta.masteredIds;
    }
    if (merged.dailyLog && merged.dailyLog[today]) {
      minMeta.dailyLog = { [today]: merged.dailyLog[today] };
    }
    if (_dirtySrsKeys.size > 0 && merged.srs && typeof merged.srs === 'object') {
      const dirtySrs = {};
      _dirtySrsKeys.forEach(k => {
        if (merged.srs[k]) {
          const t = compactSrsEntry(k, merged.srs[k]);
          if (t) dirtySrs[k] = t;
        }
      });
      if (Object.keys(dirtySrs).length > 0) minMeta.srs = dirtySrs;
    }

    const payload = {
      contentDelta: true,
      contentChanged: true,
      baseEtag: String(lanSyncState.etag || ''),
      meta: minMeta
    };
    const changedNotes = [
      ...(Array.isArray(localState.addedNotes) ? localState.addedNotes : []),
      ...Object.values(localState.editedNotes || {})
    ].filter(n => n && n.id);
    const changedKb = [
      ...(Array.isArray(localState.addedKnowledge) ? localState.addedKnowledge : []),
      ...Object.values(localState.editedKnowledge || {})
    ].filter(k => k && k.id);
    const activeCustomWords = collectActiveCustomWordsList(merged);
    if (changedNotes.length) payload.notes = changedNotes;
    if (changedKb.length) payload.knowledge = changedKb;
    if (
      activeCustomWords.length ||
      (Array.isArray(localState.deletedCustomWords) && localState.deletedCustomWords.length) ||
      (Array.isArray(localState.clearedCustomPackIds) && localState.clearedCustomPackIds.length)
    ) {
      payload.customWords = activeCustomWords;
    }

    let serialized = JSON.stringify(payload);
    if (utf8ByteLength(serialized) > maxBytes && minMeta.srs) {
      delete minMeta.srs;
      serialized = JSON.stringify(payload);
    }
    if (utf8ByteLength(serialized) > maxBytes && payload.customWords && payload.customWords.length > 0 && (changedNotes.length || changedKb.length)) {
      delete payload.customWords;
      serialized = JSON.stringify(payload);
    }
    return payload;
  }

  function _hashCompactStr(str) {
    const s = String(str || '');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }

  function captureSemanticStateDigest(dataObj) {
    const d = dataObj || getMergedData();
    const srs = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};
    const srsEntries = new Map();
    const srsByMod = { listening: [], reading: [], writing: [], speaking: [] };
    Object.keys(srs).sort().forEach(k => {
      const r = srs[k];
      if (!r || typeof r !== 'object') return;
      const sig = `${r.level || 0}|${r.due || ''}|${r.streak || 0}|${r.wrong || 0}|${r.pronWeakCount || 0}|${r.dueShiftSec || 0}|${r.updatedAt || r.updated || ''}`;
      srsEntries.set(k, { mod: r.mod || '', sig });
      if (srsByMod[r.mod]) srsByMod[r.mod].push(`${k}=${sig}`);
    });
    const modSrsHash = {};
    MODULE_ORDER.forEach(m => { modSrsHash[m] = _hashCompactStr(srsByMod[m].join(';')); });

    const today = getTodayIso();
    const dailyRec = (d && d.dailyLog && d.dailyLog[today]) ? d.dailyLog[today] : null;
    const dailyHash = _hashCompactStr(dailyRec ? JSON.stringify(dailyRec) : '');
    const dailyModHash = {};
    MODULE_ORDER.forEach(m => {
      dailyModHash[m] = dailyRec
        ? `${(dailyRec.byMod && dailyRec.byMod[m]) || 0}|${(dailyRec.byModReview && dailyRec.byModReview[m]) || 0}|${(dailyRec.byModAheadReview && dailyRec.byModAheadReview[m]) || 0}|${(dailyRec.byModExam && dailyRec.byModExam[m]) || 0}|${(dailyRec.byModOral && dailyRec.byModOral[m]) || 0}|${(dailyRec.byModOralWord && dailyRec.byModOralWord[m]) || 0}|${(dailyRec.byModOralSent && dailyRec.byModOralSent[m]) || 0}|${(dailyRec.byModNote && dailyRec.byModNote[m]) || 0}`
        : '';
    });

    const planHash = computeStudyPlanFingerprint(d && d.studyPlan);
    const notesByMod = { listening: [], reading: [], writing: [], speaking: [] };
    (Array.isArray(d && d.notes) ? d.notes : []).forEach(n => {
      if (!n || !n.id) return;
      const nm = d.noteMemory && d.noteMemory[n.id];
      const nmSig = nm ? `${nm.updatedAt || ''}|${nm.reviewCount || 0}|${nm.bestScore || ''}|${nm.examinerFeedback ? (nm.examinerFeedback.importedAt || nm.examinerFeedback.updatedAt || '1') : ''}|${nm.examinerFeedbackBySlot ? Object.keys(nm.examinerFeedbackBySlot).sort().join(',') : ''}` : '';
      const entry = `${n.id}|${n.updatedAt || ''}|${n.title || ''}|${nmSig}`;
      if (notesByMod[n.module]) notesByMod[n.module].push(entry);
    });
    const modNotesHash = {};
    MODULE_ORDER.forEach(m => { modNotesHash[m] = _hashCompactStr(notesByMod[m].sort().join(';')); });

    const kbHash = _hashCompactStr(
      (Array.isArray(d && d.knowledge) ? d.knowledge : [])
        .map(k => `${k && k.id}|${k && k.updatedAt}|${k && Array.isArray(k.items) ? k.items.length : 0}|${d.kbMemory && k && d.kbMemory[k.id] ? (d.kbMemory[k.id].updatedAt || '') : ''}`)
        .sort()
        .join(';')
    );
    const customWordsHash = _hashCompactStr(
      (Array.isArray(d && d.packs) ? d.packs : [])
        .filter(p => p && String(p.id || '').endsWith('-CUSTOM'))
        .map(p => `${p.id}:${(p.items || []).map(it => `${it.w}|${it.m || ''}`).sort().join(',')}`)
        .sort()
        .join(';')
    );
    const masteredHash = _hashCompactStr(
      (Array.isArray(d && d.meta && d.meta.masteredIds) ? d.meta.masteredIds : []).slice().sort().join(',')
    );
    const mockHash = computeMockHistoryFingerprint(d && d.mockHistory);
    const uiObj = (d && d.uiMemory && typeof d.uiMemory === 'object') ? d.uiMemory : {};
    const syncedUiSnap = {};
    SYNCED_UI_MEMORY_KEYS.forEach(k => {
      if (Object.prototype.hasOwnProperty.call(uiObj, k)) syncedUiSnap[k] = uiObj[k];
    });
    const uiSyncHash = _hashCompactStr(JSON.stringify(syncedUiSnap));

    return {
      srsEntries,
      modSrsHash,
      dailyHash,
      dailyModHash,
      planHash,
      modNotesHash,
      kbHash,
      customWordsHash,
      masteredHash,
      mockHash,
      uiSyncHash
    };
  }

  function diffSemanticStateDigests(pre, post) {
    const changedModsSet = new Set();
    let changedSrsCount = 0;
    const allSrsKeys = new Set([...pre.srsEntries.keys(), ...post.srsEntries.keys()]);
    allSrsKeys.forEach(k => {
      const a = pre.srsEntries.get(k);
      const b = post.srsEntries.get(k);
      if (!a || !b || a.sig !== b.sig) {
        changedSrsCount++;
        const mod = (b && b.mod) || (a && a.mod) || '';
        if (MODULE_ORDER.includes(mod)) changedModsSet.add(mod);
      }
    });
    MODULE_ORDER.forEach(m => {
      if (pre.modSrsHash[m] !== post.modSrsHash[m] || pre.modNotesHash[m] !== post.modNotesHash[m] || pre.dailyModHash[m] !== post.dailyModHash[m]) {
        changedModsSet.add(m);
      }
    });
    const changedPlan = pre.planHash !== post.planHash;
    const changedDaily = pre.dailyHash !== post.dailyHash;
    const changedContent = Boolean(
      pre.kbHash !== post.kbHash ||
      pre.customWordsHash !== post.customWordsHash ||
      pre.masteredHash !== post.masteredHash ||
      pre.mockHash !== post.mockHash ||
      MODULE_ORDER.some(m => pre.modNotesHash[m] !== post.modNotesHash[m])
    );
    const changedUiSync = pre.uiSyncHash !== post.uiSyncHash;
    const changedMods = Array.from(changedModsSet);
    const hasSemanticChange = Boolean(
      changedSrsCount > 0 ||
      changedMods.length > 0 ||
      changedPlan ||
      changedDaily ||
      changedContent ||
      changedUiSync
    );
    return {
      hasSemanticChange,
      changedMods,
      changedSrsCount,
      changedPlan,
      changedContent,
      changedDaily,
      changedUiSync
    };
  }

  function applyAuthoritativeServerSnapshot(serverMeta, serverCustomWords, serverNotes, serverKnowledge) {
    if (!serverMeta || typeof serverMeta !== 'object') return false;
    const hadPendingContent = Boolean(lanSyncState.pendingContentSync);
    const incomingObj = {
      type: 'folio-sync',
      meta: serverMeta
    };
    if (Array.isArray(serverCustomWords)) incomingObj.customWords = serverCustomWords;
    if (Array.isArray(serverNotes) && serverNotes.length > 0) incomingObj.notes = serverNotes;
    if (Array.isArray(serverKnowledge) && serverKnowledge.length > 0) incomingObj.knowledge = serverKnowledge;

    const preMerged = getMergedData();
    const preDigest = captureSemanticStateDigest(preMerged);
    const savedLocalViewPrefs = {};
    const preMergedUi = (preMerged && preMerged.uiMemory && typeof preMerged.uiMemory === 'object') ? preMerged.uiMemory : {};
    Object.keys(preMergedUi).forEach(k => {
      if (!SYNCED_UI_MEMORY_KEYS.has(k)) {
        savedLocalViewPrefs[k] = preMergedUi[k];
      }
    });
    if (localState && localState.uiMemory && typeof localState.uiMemory === 'object') {
      Object.keys(localState.uiMemory).forEach(k => {
        if (!SYNCED_UI_MEMORY_KEYS.has(k)) {
          savedLocalViewPrefs[k] = localState.uiMemory[k];
        }
      });
    }

    const incomingLoc = buildIncomingLocalStateFromBackup(incomingObj, {
      isSyncPack: true,
      stampNow: false,
      markDirty: false
    });
    // Strip remote device's local-only view prefs so another device's tab/volume/compactMode never leaks locally
    if (incomingLoc && incomingLoc.uiMemory && typeof incomingLoc.uiMemory === 'object') {
      const syncedOnlyRemoteUi = {};
      Object.keys(incomingLoc.uiMemory).forEach(k => {
        if (SYNCED_UI_MEMORY_KEYS.has(k)) syncedOnlyRemoteUi[k] = incomingLoc.uiMemory[k];
      });
      incomingLoc.uiMemory = syncedOnlyRemoteUi;
    }
    const prevSrsCount = localState.srs ? Object.keys(localState.srs).length : 0;
    const prevTs = String(localState.stateUpdatedAt || '');
    const srvTs = String(incomingLoc.stateUpdatedAt || '');

    _applyingRemoteStorage = true;
    try {
      const mergedNext = srvTs >= prevTs
        ? mergeTwoLocalStates(localState, incomingLoc)
        : mergeTwoLocalStates(incomingLoc, localState);
      // Preserve THIS device's local-only view prefs (volume, tab, compactMode, phoneticsMode, quietMode, etc.)
      if (Object.keys(savedLocalViewPrefs).length > 0) {
        mergedNext.uiMemory = sanitizeUiMemoryPrefs({
          ...(mergedNext.uiMemory && typeof mergedNext.uiMemory === 'object' ? mergedNext.uiMemory : {}),
          ...savedLocalViewPrefs
        });
      }
      localState = mergedNext;
      resetCompactedSrsCache();
      checkAndBumpPacksRevFromLocalState(localState);
      invalidateMergedCache();
      saveLocalState({ uiOnly: true, localViewPrefOnly: true, immediate: true });
      updateDirtyBadge();
    } finally {
      _applyingRemoteStorage = false;
    }

    if (!hadPendingContent && !hasLocalContentMutations()) {
      const nextSig = computeLocalContentFingerprint();
      lanSyncState.lastContentSig = nextSig;
      setLastSyncedContentSig(nextSig);
    } else if (!hadPendingContent && (Array.isArray(serverNotes) || Array.isArray(serverKnowledge) || Array.isArray(serverCustomWords))) {
      const nextSig = computeLocalContentFingerprint();
      lanSyncState.lastContentSig = nextSig;
      setLastSyncedContentSig(nextSig);
    }

    const postDigest = captureSemanticStateDigest(getMergedData());
    const diffInfo = diffSemanticStateDigests(preDigest, postDigest);
    refreshLanSyncPillUi();

    if (diffInfo.hasSemanticChange) {
      const inActiveTrainer = (typeof currentView !== 'undefined' && currentView === 'train');
      if (inActiveTrainer) {
        if (typeof renderSidebar === 'function') {
          try { renderSidebar(getMergedData()); } catch (e) {}
        }
        if (typeof window !== 'undefined' && typeof window.__onLanRemoteStateUpdated === 'function') {
          try { window.__onLanRemoteStateUpdated(diffInfo); } catch (e) {}
        }
      } else {
        safeRenderAfterRemoteMerge();
      }
    }

    const nextSrsCount = localState.srs ? Object.keys(localState.srs).length : 0;
    const mergedContent = Boolean(
      (Array.isArray(serverNotes) && serverNotes.length > 0) ||
      (Array.isArray(serverKnowledge) && serverKnowledge.length > 0)
    );
    return diffInfo.hasSemanticChange || nextSrsCount !== prevSrsCount || srvTs > prevTs || mergedContent;
  }

  function isDocumentVisible() {
    if (typeof document === 'undefined') return true;
    if (document.hidden === true) return false;
    if (document.visibilityState && document.visibilityState !== 'visible') return false;
    return true;
  }

  async function fetchWithProbeTimeout(url, init, timeoutMs) {
    const reqInit = { credentials: 'same-origin', ...(init || {}) };
    if (typeof AbortController !== 'function' || !(timeoutMs > 0)) {
      return fetch(url, reqInit);
    }
    const ctrl = new AbortController();
    let timerId = null;
    try {
      timerId = setTimeout(() => {
        try { ctrl.abort(); } catch (_e) {}
      }, timeoutMs);
    } catch (_e) {
      timerId = null;
    }
    try {
      return await fetch(url, { ...reqInit, signal: ctrl.signal });
    } finally {
      if (timerId !== null) {
        try { clearTimeout(timerId); } catch (_e) {}
      }
    }
  }

  function cancelLanWakeRetry() {
    if (lanSyncState.wakeRetryTimer !== null) {
      clearTimeout(lanSyncState.wakeRetryTimer);
      lanSyncState.wakeRetryTimer = null;
    }
    lanSyncState.wakeRetryAttempt = 0;
  }

  function stopLanLivePoll() {
    lanSyncState.livePollActive = false;
    if (lanSyncState.livePollTimer !== null) {
      clearTimeout(lanSyncState.livePollTimer);
      lanSyncState.livePollTimer = null;
    }
  }

  function startLanLivePoll() {
    if (
      !isNetworkOriginAvailable() ||
      lanSyncState.staticWeb ||
      !lanSyncState.online ||
      !lanSyncState.authenticated ||
      lanSyncState.status === 'auth_required' ||
      !isDocumentVisible()
    ) {
      stopLanLivePoll();
      return;
    }
    if (lanSyncState.livePollActive && lanSyncState.livePollTimer !== null) return;
    lanSyncState.livePollActive = true;
    const scheduleNext = () => {
      if (!lanSyncState.livePollActive) return;
      if (
        !isNetworkOriginAvailable() ||
        lanSyncState.staticWeb ||
        !lanSyncState.online ||
        !lanSyncState.authenticated ||
        lanSyncState.status === 'auth_required' ||
        !isDocumentVisible()
      ) {
        stopLanLivePoll();
        return;
      }
      if (lanSyncState.livePollTimer !== null) clearTimeout(lanSyncState.livePollTimer);
      lanSyncState.livePollTimer = setTimeout(() => {
        lanSyncState.livePollTimer = null;
        if (!lanSyncState.livePollActive) return;
        if (
          !isNetworkOriginAvailable() ||
          lanSyncState.staticWeb ||
          !lanSyncState.online ||
          !lanSyncState.authenticated ||
          lanSyncState.status === 'auth_required' ||
          !isDocumentVisible()
        ) {
          stopLanLivePoll();
          return;
        }
        if (lanSyncState.inFlight || lanSyncState.syncingNow || _reconnectInFlight) {
          scheduleNext();
          return;
        }
        pullServerState({ force: false, mergeAndPush: false, silentAuthPrompt: true, fromLivePoll: true })
          .catch(() => {})
          .finally(() => {
            if (lanSyncState.livePollActive) scheduleNext();
          });
      }, LIVE_POLL_INTERVAL_MS);
    };
    scheduleNext();
  }

  function stopLanReconnectProbe() {
    if (lanSyncState.reconnectTimer !== null) {
      clearInterval(lanSyncState.reconnectTimer);
      lanSyncState.reconnectTimer = null;
    }
  }

  function startLanReconnectProbe() {
    const isDisconnected = !lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local';
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || !isDisconnected) {
      stopLanReconnectProbe();
      return;
    }
    if (!isDocumentVisible()) {
      stopLanReconnectProbe();
      return;
    }
    if (lanSyncState.reconnectTimer !== null) return;
    lanSyncState.reconnectTimer = setInterval(() => {
      const stillDisconnected = !lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local';
      if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || !stillDisconnected || !isDocumentVisible()) {
        stopLanReconnectProbe();
        return;
      }
      probeAndReconnectLanServer({ silent: true, fromProbe: true });
    }, RECONNECT_PROBE_INTERVAL_MS);
  }

  function markLanStaticWeb() {
    stopLanReconnectProbe();
    stopLanLivePoll();
    cancelLanWakeRetry();
    if (lanSyncState.syncTimer !== null) {
      clearTimeout(lanSyncState.syncTimer);
      lanSyncState.syncTimer = null;
    }
    lanSyncState.staticWeb = true;
    lanSyncState.online = false;
    lanSyncState.status = 'static-web';
    refreshLanSyncPillUi();
    refreshLanSyncModalUi();
    if (typeof document !== 'undefined') {
      const banner = document.getElementById('empty-server-guide-banner');
      if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    }
  }

  function markLanAuthRequired(opts) {
    const o = opts || {};
    stopLanReconnectProbe();
    stopLanLivePoll();
    cancelLanWakeRetry();
    if (lanSyncState.syncTimer !== null) {
      clearTimeout(lanSyncState.syncTimer);
      lanSyncState.syncTimer = null;
    }
    // Clear stale localStorage token so subsequent probes never trip server 429 rate-limit
    setStoredLanToken('');
    lanSyncState.staticWeb = false;
    lanSyncState.online = true;
    lanSyncState.authRequired = true;
    lanSyncState.authenticated = false;
    lanSyncState.status = 'auth_required';
    lanSyncState.rateLimitRetryAfter = Number(o.retryAfter) > 0 ? Number(o.retryAfter) : 0;
    refreshLanSyncPillUi();
    refreshLanSyncModalUi();
    if (!o.silentAuthPrompt) {
      openLanSyncModal({ focusPair: true, skipProbe: true });
    }
  }

  let _lastReconnectAttemptAt = 0;
  let _lastResumePullAt = 0;

  function markLanServerOffline() {
    if (lanSyncState.staticWeb) return;
    stopLanLivePoll();
    if (lanSyncState.syncTimer !== null) {
      clearTimeout(lanSyncState.syncTimer);
      lanSyncState.syncTimer = null;
    }
    _lastReconnectAttemptAt = 0;
    lanSyncState.online = false;
    lanSyncState.status = 'offline';
    refreshLanSyncPillUi();
    refreshLanSyncModalUi();
    startLanReconnectProbe();
  }

  async function pullServerState(opts) {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || typeof fetch !== 'function' || !lanSyncState.online) {
      return { ok: false, offline: true, staticWeb: Boolean(lanSyncState.staticWeb) };
    }
    const o = opts || {};
    const headers = buildAuthHeaders();
    if (!o.force && !o.includeContent && lanSyncState.etag) {
      headers['If-None-Match'] = `"${lanSyncState.etag}"`;
    }
    let reqUrl = '/api/state';
    if (o.includeContent) {
      const qs = new URLSearchParams({ includeContent: '1' });
      if (o.since) qs.set('since', String(o.since));
      reqUrl = `/api/state?${qs.toString()}`;
    }
    try {
      const resp = await fetch(reqUrl, { method: 'GET', credentials: 'same-origin', headers, cache: 'no-store' });
      if (resp.status === 304) {
        cancelLanWakeRetry();
        const prevClock = formatSyncClockHHMM(lanSyncState.lastSyncedAt);
        lanSyncState.lastSyncedAt = getNowIso();
        lanSyncState.status = 'synced';
        if (!lanSyncState.hasUnsyncedLocal && !lanSyncState.pendingContentSync && !hasAnyDirtyTrackedChanges()) {
          clearLocalDirtyAfterConfirmedSync();
        }
        const nextClock = formatSyncClockHHMM(lanSyncState.lastSyncedAt);
        if (!o.fromLivePoll || nextClock !== prevClock) {
          refreshLanSyncPillUi();
        }
        if (!o.fromLivePoll) {
          refreshLanSyncModalUi();
        }
        startLanLivePoll();
        return { ok: true, notModified: true };
      }
      if (resp.status === 401 || resp.status === 429) {
        let retryAfter = 0;
        if (resp.status === 429) {
          try {
            const errJson = await resp.json();
            retryAfter = Number(errJson && errJson.retryAfter) || 0;
          } catch (_e) {}
        }
        markLanAuthRequired({ silentAuthPrompt: Boolean(o.silentAuthPrompt), retryAfter });
        return { ok: false, unauthorized: true, authRequired: true, rateLimited: resp.status === 429 };
      }
      if (!resp.ok) {
        lanSyncState.status = 'error';
        refreshLanSyncPillUi();
        return { ok: false };
      }
      const data = await resp.json();
      if (!data || !data.ok) return { ok: false };

      const prevMerged = getMergedData();
      const prevStats = getLocalSyncStats(prevMerged);
      const prevLocalTs = String(localState.stateUpdatedAt || '');
      const hadLocalDirty = Boolean(localState.dirty);
      const hadUnsyncedContent = hasUnsyncedLocalContent();
      const hadUnsynced = Boolean(lanSyncState.hasUnsyncedLocal || hadUnsyncedContent);
      const srvTs = String(data.stateUpdatedAt || (data.meta && data.meta.stateUpdatedAt) || '');
      const srvMeaningful = normalizeIsoTimestamp(data.lastMeaningfulEditAt || (data.meta && data.meta.lastMeaningfulEditAt));
      const srvSrsCount = typeof data.srsCount === 'number'
        ? data.srsCount
        : (data.meta && data.meta.srs && typeof data.meta.srs === 'object' ? Object.keys(data.meta.srs).length : 0);

      // On-demand cross-device pull of added/updated notes & knowledge via /api/state?includeContent=1
      let pulledNotes = Array.isArray(data.notes) ? data.notes : null;
      let pulledKb = Array.isArray(data.knowledge) ? data.knowledge : null;
      const srvContentTs = String(data.contentUpdatedAt || '');
      if (!pulledNotes && !pulledKb) {
        const needNoteIds = [];
        const needKbIds = [];
        if (Array.isArray(data.notesMeta) && data.notesMeta.length > 0) {
          const localNoteMap = new Map((prevMerged.notes || []).map(n => [n.id, n]));
          const localDelNotes = new Set((localState.deletedNoteIds || []).map(String));
          data.notesMeta.forEach(nm => {
            if (!nm || !nm.id) return;
            const nid = String(nm.id);
            const rTs = String(nm.updatedAt || '');
            if (localDelNotes.has(nid) && (!rTs || rTs <= prevLocalTs)) return;
            const locN = localNoteMap.get(nid);
            if (!locN) {
              needNoteIds.push(nid);
            } else {
              const lTs = String(locN.updatedAt || '');
              if ((rTs && (!lTs || rTs > lTs)) || (nm.title && nm.title !== locN.title && (!lTs || rTs >= lTs))) {
                needNoteIds.push(nid);
              }
            }
          });
        }
        if (Array.isArray(data.knowledgeMeta) && data.knowledgeMeta.length > 0) {
          const localKbMap = new Map((prevMerged.knowledge || []).map(k => [k.id, k]));
          const localDelKb = new Set((localState.deletedKnowledgeIds || []).map(String));
          data.knowledgeMeta.forEach(km => {
            if (!km || !km.id) return;
            const kid = String(km.id);
            const rTs = String(km.updatedAt || '');
            if (localDelKb.has(kid) && (!rTs || rTs <= prevLocalTs)) return;
            const locK = localKbMap.get(kid);
            if (!locK) {
              needKbIds.push(kid);
            } else {
              const lTs = String(locK.updatedAt || '');
              const tipsChanged = km.type === 'tips' && Boolean(srvContentTs && srvContentTs !== lanSyncState.lastContentUpdatedAt);
              if ((rTs && (!lTs || rTs > lTs)) || tipsChanged) {
                needKbIds.push(kid);
              }
            }
          });
        }
        if (needNoteIds.length > 0 || needKbIds.length > 0) {
          try {
            let contentUrl = '/api/state?includeContent=1';
            if (needNoteIds.length + needKbIds.length <= 50) {
              const cqs = new URLSearchParams({ includeContent: '1' });
              if (needNoteIds.length) cqs.set('noteIds', needNoteIds.join(','));
              if (needKbIds.length) cqs.set('kbIds', needKbIds.join(','));
              contentUrl = `/api/state?${cqs.toString()}`;
            }
            const cResp = await fetch(contentUrl, { method: 'GET', credentials: 'same-origin', headers: buildAuthHeaders(), cache: 'no-store' });
            if (cResp && cResp.ok) {
              const cData = await cResp.json();
              if (cData && cData.ok) {
                if (Array.isArray(cData.notes)) pulledNotes = cData.notes;
                if (Array.isArray(cData.knowledge)) pulledKb = cData.knowledge;
              }
            }
          } catch (_cErr) {}
        } else if (
          !Array.isArray(data.notesMeta) &&
          !Array.isArray(data.knowledgeMeta) &&
          srvContentTs &&
          srvContentTs !== lanSyncState.lastContentUpdatedAt
        ) {
          try {
            const cqs = new URLSearchParams({ includeContent: '1' });
            if (lanSyncState.lastContentUpdatedAt) cqs.set('since', lanSyncState.lastContentUpdatedAt);
            const cResp = await fetch(`/api/state?${cqs.toString()}`, { method: 'GET', credentials: 'same-origin', headers: buildAuthHeaders(), cache: 'no-store' });
            if (cResp && cResp.ok) {
              const cData = await cResp.json();
              if (cData && cData.ok) {
                if (Array.isArray(cData.notes)) pulledNotes = cData.notes;
                if (Array.isArray(cData.knowledge)) pulledKb = cData.knowledge;
              }
            }
          } catch (_cErr2) {}
        }
      }

      cancelLanWakeRetry();
      lanSyncState.authenticated = true;
      lanSyncState.etag = String(data.etag || '');
      lanSyncState.lastSyncedAt = getNowIso();
      if (srvContentTs) lanSyncState.lastContentUpdatedAt = srvContentTs;
      lanSyncState.status = 'synced';
      updateDiskStatsFromResponse(data);

      const preLocalSrsKeys = (localState && localState.srs && typeof localState.srs === 'object')
        ? Object.keys(localState.srs)
        : [];
      const hadLocalStudyPlan = Boolean(localState && localState.studyPlan && typeof localState.studyPlan === 'object');

      applyAuthoritativeServerSnapshot(
        data.meta,
        Array.isArray(data.customWords) ? data.customWords : null,
        pulledNotes,
        pulledKb
      );
      const postMerged = getMergedData();
      const postStats = getLocalSyncStats(postMerged);
      let mergedAheadOfServer = false;
      if (data.meta && typeof data.meta === 'object') {
        if (preLocalSrsKeys.length > 0 && postMerged && postMerged.srs && typeof postMerged.srs === 'object') {
          const srvSrsExpanded = expandSrsMap(data.meta.srs || {}, srvTs);
          for (let i = 0; i < preLocalSrsKeys.length; i++) {
            const k = preLocalSrsKeys[i];
            const pRec = postMerged.srs[k];
            if (!pRec) continue;
            const sRec = srvSrsExpanded[k];
            const sShift = sRec ? Math.max(0, Math.round(Number(sRec.dueShiftSec) || 0)) : 0;
            const pShift = Math.max(0, Math.round(Number(pRec.dueShiftSec) || 0));
            const sUpd = sRec && !sRec._fallbackTs ? String(sRec.updatedAt || '') : '';
            const pUpd = !pRec._fallbackTs ? String(pRec.updatedAt || '') : '';
            const differsFromServer = !sRec ||
              String(pRec.due || '') !== String(sRec.due || '') ||
              pShift !== sShift ||
              (Number(pRec.level) || 1) !== (Number(sRec.level) || 1) ||
              (Number(pRec.streak) || 0) !== (Number(sRec.streak) || 0) ||
              (Number(pRec.wrong) || 0) !== (Number(sRec.wrong) || 0) ||
              (Number(pRec.pronWeakCount) || 0) !== (Number(sRec.pronWeakCount) || 0) ||
              (pUpd && pUpd !== sUpd);
            if (differsFromServer) {
              markDirtySrsKey(k);
              mergedAheadOfServer = true;
            }
          }
        }
        if (hadLocalStudyPlan && postMerged && postMerged.studyPlan && typeof postMerged.studyPlan === 'object') {
          const postPlanFp = computeStudyPlanFingerprint(postMerged.studyPlan);
          const srvPlanFp = computeStudyPlanFingerprint(data.meta.studyPlan);
          if (postPlanFp !== srvPlanFp) {
            markDirtyStudyPlan();
            mergedAheadOfServer = true;
          }
        }
      }
      const localHasNewerMeaningful = Boolean(
        prevStats.lastMeaningfulEditAt &&
        (!srvMeaningful || Date.parse(prevStats.lastMeaningfulEditAt) > Date.parse(srvMeaningful))
      );
      const mergedHasMoreWords = postStats.srsCount > srvSrsCount;
      const needContentPush = Boolean(hadUnsyncedContent || hasUnsyncedLocalContent());
      if (needContentPush) {
        lanSyncState.pendingContentSync = true;
      }
      // NOTE: Never let stale localState.dirty alone force an 82 KiB push when no actual tracked/meaningful
      // edits exist locally (cleared below once confirmed synced!).
      const shouldPushBack = Boolean(
        hadUnsynced ||
        needContentPush ||
        mergedAheadOfServer ||
        hasAnyDirtyTrackedChanges() ||
        localHasNewerMeaningful ||
        mergedHasMoreWords ||
        (hadLocalDirty && Boolean(prevLocalTs && (!srvTs || prevLocalTs > srvTs)))
      );

      if (!shouldPushBack) {
        if (postStats.lastMeaningfulEditAt) setLastSyncedMeaningfulAt(postStats.lastMeaningfulEditAt);
        lanSyncState.hasUnsyncedLocal = false;
        const cleanSig = computeLocalContentFingerprint();
        lanSyncState.lastContentSig = cleanSig;
        setLastSyncedContentSig(cleanSig);
        clearLocalDirtyAfterConfirmedSync();
      }

      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
      startLanLivePoll();

      if (o.mergeAndPush && shouldPushBack) {
        await pushServerSync({ force: true, includeContent: needContentPush, silentAuthPrompt: Boolean(o.silentAuthPrompt) });
      }
      return { ok: true, data, shouldPushBack, needContentPush };
    } catch (e) {
      const wakeAttempt = Math.max(0, Number(o._wakeAttempt) || 0);
      if (
        o.wakeUpRetry &&
        wakeAttempt < WAKE_UP_RETRY_DELAYS_MS.length &&
        isDocumentVisible() &&
        !lanSyncState.staticWeb
      ) {
        const delayMs = WAKE_UP_RETRY_DELAYS_MS[wakeAttempt];
        cancelLanWakeRetry();
        lanSyncState.wakeRetryAttempt = wakeAttempt + 1;
        lanSyncState.wakeRetryTimer = setTimeout(() => {
          lanSyncState.wakeRetryTimer = null;
          if (!isDocumentVisible() || lanSyncState.staticWeb || !lanSyncState.online) return;
          pullServerState({ ...o, _wakeAttempt: wakeAttempt + 1 }).then(res => {
            if (
              res && res.ok &&
              o.pushAfterWake &&
              lanSyncState.online &&
              lanSyncState.authenticated &&
              lanSyncState.status !== 'auth_required' &&
              (lanSyncState.hasUnsyncedLocal || lanSyncState.pendingContentSync || hasAnyDirtyTrackedChanges())
            ) {
              pushServerSync({
                includeContent: Boolean(lanSyncState.pendingContentSync || hasUnsyncedLocalContent()),
                silentAuthPrompt: true
              });
            }
          });
        }, delayMs);
        return { ok: false, offline: false, retrying: true, retryAttempt: wakeAttempt + 1, retryDelayMs: delayMs };
      }
      cancelLanWakeRetry();
      markLanServerOffline();
      return { ok: false, offline: true };
    }
  }

  async function pushServerSync(opts) {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || typeof fetch !== 'function' || !lanSyncState.online) {
      return { ok: false, offline: true, staticWeb: Boolean(lanSyncState.staticWeb) };
    }
    if (lanSyncState.status === 'auth_required' || (lanSyncState.authRequired && !lanSyncState.authenticated)) {
      lanSyncState.hasUnsyncedLocal = true;
      return { ok: false, unauthorized: true, authRequired: true };
    }
    if (lanSyncState.inFlight) {
      lanSyncState.hasUnsyncedLocal = true;
      lanSyncState.rerunPushAfterFlight = true;
      return { ok: false, busy: true };
    }
    if (lanSyncState.syncTimer !== null) {
      clearTimeout(lanSyncState.syncTimer);
      lanSyncState.syncTimer = null;
    }
    const o = opts || {};
    const includeContent = Boolean(o.includeContent || lanSyncState.pendingContentSync || hasUnsyncedLocalContent());
    lanSyncState.inFlight = true;
    lanSyncState.status = 'syncing';
    refreshLanSyncPillUi();

    try {
      const baseEtag = String(lanSyncState.etag || '');
      let payload = buildServerSyncPayload(includeContent);
      payload.baseEtag = baseEtag;
      let bodyStr = JSON.stringify(payload);
      let usedDelta = false;
      let sentScope = { all: true };
      const hasNonContentDirty = hasAnyDirtyTrackedChanges();

      if (
        !includeContent &&
        !o.force &&
        !o.forceFull &&
        utf8ByteLength(bodyStr) > 48 * 1024 &&
        hasNonContentDirty
      ) {
        const deltaPayload = buildDeltaServerSyncPayload({ returnMeta: false, maxBytes: 4 * 1024 * 1024 });
        if (deltaPayload && !deltaPayload.incomplete) {
          deltaPayload.baseEtag = baseEtag;
          const deltaStr = JSON.stringify(deltaPayload);
          if (utf8ByteLength(deltaStr) < utf8ByteLength(bodyStr)) {
            payload = deltaPayload;
            bodyStr = deltaStr;
            usedDelta = true;
            const dm = deltaPayload.meta || {};
            const dmUi = (dm.uiMemory && typeof dm.uiMemory === 'object') ? dm.uiMemory : {};
            sentScope = {
              all: false,
              srsKeys: new Set(dm.srs ? Object.keys(dm.srs) : []),
              nmKeys: new Set(dm.noteMemory ? Object.keys(dm.noteMemory) : []),
              kbKeys: new Set(dm.kbMemory ? Object.keys(dm.kbMemory) : []),
              draftKeys: new Set(dmUi.activeDrafts ? Object.keys(dmUi.activeDrafts) : []),
              uiKeys: new Set(Object.keys(dmUi)),
              mockIds: Array.isArray(dm.mockHistory)
                ? new Set(dm.mockHistory.map(r => r && r.id ? String(r.id) : '').filter(Boolean))
                : null,
              mastered: Array.isArray(dm.masteredIds),
              plan: Boolean(dm.studyPlan && typeof dm.studyPlan === 'object'),
              mock: Array.isArray(dm.mockHistory)
            };
          }
        }
      }

      // Snapshot monotonic mutation sequence right before dispatch so any concurrent in-flight edits
      // (seq > pushSnapSeq) survive the 200 OK cleanup and automatically schedule a follow-up push!
      const pushSnapSeq = _mutationSeq;

      const resp = await fetch('/api/sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: bodyStr
      });
      if (resp.status === 401 || resp.status === 429) {
        // NEVER discard local dirty edits on 401/429; keep them safely queued!
        lanSyncState.hasUnsyncedLocal = true;
        if (includeContent) lanSyncState.pendingContentSync = true;
        let retryAfter = 0;
        if (resp.status === 429) {
          try {
            const errJson = await resp.json();
            retryAfter = Number(errJson && errJson.retryAfter) || 0;
          } catch (_e) {}
        }
        markLanAuthRequired({ silentAuthPrompt: Boolean(o.silentAuthPrompt), retryAfter });
        return { ok: false, unauthorized: true, authRequired: true, rateLimited: resp.status === 429 };
      }
      if (!resp.ok) {
        lanSyncState.hasUnsyncedLocal = true;
        lanSyncState.status = 'error';
        refreshLanSyncPillUi();
        return { ok: false };
      }
      const data = await resp.json();
      if (data && data.ok) {
        cancelLanWakeRetry();
        const prevEtag = lanSyncState.etag;
        lanSyncState.lastSyncedAt = String(data.syncedAt || getNowIso());
        lanSyncState.status = 'synced';
        lanSyncState.lastRebuildBlockedError = '';
        updateDiskStatsFromResponse(data);

        clearDirtyTrackersUpToSeq(pushSnapSeq, usedDelta ? sentScope : { all: true });
        if (includeContent && _dirtyContentSeq <= pushSnapSeq) {
          lanSyncState.pendingContentSync = false;
          const nextSig = computeLocalContentFingerprint();
          lanSyncState.lastContentSig = nextSig;
          setLastSyncedContentSig(nextSig);
        }

        const stillHasDirty = Boolean(
          hasAnyDirtyTrackedChanges() ||
          lanSyncState.pendingContentSync ||
          lanSyncState.rerunPushAfterFlight
        );
        lanSyncState.hasUnsyncedLocal = stillHasDirty;
        if (stillHasDirty) {
          lanSyncState.rerunPushAfterFlight = true;
        } else {
          clearLocalDirtyAfterConfirmedSync();
        }

        const syncedLme = maxIsoTimestamp(
          localState && localState.lastMeaningfulEditAt,
          data.lastMeaningfulEditAt || (data.meta && data.meta.lastMeaningfulEditAt)
        );
        if (syncedLme) setLastSyncedMeaningfulAt(syncedLme);

        const localSrsCount = getLocalSyncStats().srsCount;
        const hasRespMeta = Boolean(
          data.meta && typeof data.meta === 'object' &&
          data.etag && data.etag !== prevEtag &&
          o.applyResponseMeta !== false
        );
        const hasRespContentArrays = Boolean(Array.isArray(data.notes) || Array.isArray(data.knowledge));
        const needsRemotePull = Boolean(
          data.remoteAhead === true ||
          (usedDelta && typeof data.srsCount === 'number' && data.srsCount > localSrsCount)
        );
        const needsContentPullAfterMeta = Boolean(
          hasRespMeta && data.remoteAhead === true && !hasRespContentArrays
        );

        if (hasRespMeta) {
          if (!needsContentPullAfterMeta) {
            lanSyncState.etag = String(data.etag || prevEtag || '');
          }
          applyAuthoritativeServerSnapshot(
            data.meta,
            Array.isArray(data.customWords) ? data.customWords : null,
            Array.isArray(data.notes) ? data.notes : null,
            Array.isArray(data.knowledge) ? data.knowledge : null
          );
          if (needsContentPullAfterMeta) {
            // Remote was ahead and POST /api/sync returned meta without notes/knowledge/notesMeta;
            // keep prevEtag until forced GET /api/state pulls peer notes/knowledge cleanly!
            try {
              await pullServerState({ force: true, mergeAndPush: false, silentAuthPrompt: true });
            } catch (_pullErr) {}
          }
        } else if (needsRemotePull) {
          // Do NOT poison lanSyncState.etag with server's merged etag before pulling the remote-ahead
          // edits, otherwise the next conditional GET /api/state would wrongly get 304 Not Modified!
          try {
            await pullServerState({ force: true, mergeAndPush: false, silentAuthPrompt: true });
          } catch (_pullErr) {}
        } else {
          lanSyncState.etag = String(data.etag || prevEtag || '');
        }

        refreshLanSyncPillUi();
        refreshLanSyncModalUi();
        startLanLivePoll();
        return { ok: true, data, delta: usedDelta, remoteAhead: Boolean(data.remoteAhead === true) };
      }
      lanSyncState.hasUnsyncedLocal = true;
      lanSyncState.status = 'error';
      refreshLanSyncPillUi();
      return { ok: false };
    } catch (e) {
      lanSyncState.hasUnsyncedLocal = true;
      markLanServerOffline();
      return { ok: false, offline: true };
    } finally {
      lanSyncState.inFlight = false;
      if (lanSyncState.rerunPushAfterFlight) {
        lanSyncState.rerunPushAfterFlight = false;
        if (lanSyncState.online && lanSyncState.authenticated) {
          scheduleLanSyncPush(1500);
        }
      }
    }
  }

  function scheduleLanSyncPush(delayMs) {
    if (lanSyncState.staticWeb || !lanSyncState.online || lanSyncState.status === 'auth_required' || (lanSyncState.authRequired && !lanSyncState.authenticated)) return;
    if (lanSyncState.syncTimer !== null) clearTimeout(lanSyncState.syncTimer);
    const wait = (typeof delayMs === 'number' && isFinite(delayMs)) ? delayMs : 1500;
    lanSyncState.syncTimer = setTimeout(() => {
      lanSyncState.syncTimer = null;
      pushServerSync();
    }, wait);
  }

  function notifyLanSyncLocalChange(opts) {
    const o = opts || {};
    // Pure local-only view prefs (tab switch, volume, font size, compact mode, phonetics mode, etc.)
    // write to localStorage ONLY and NEVER trigger LAN sync push or mark unsynced!
    if (o.localViewPrefOnly) return;
    let contentChanged = false;
    if (!o.uiOnly && !o.srsOnly) {
      const nextSig = computeLocalContentFingerprint();
      contentChanged = nextSig !== lanSyncState.lastContentSig;
      if (contentChanged) {
        markDirtyContent();
        lanSyncState.pendingContentSync = true;
      }
    }
    if (!o.uiOnly || o.uiSyncDelta || contentChanged) {
      lanSyncState.hasUnsyncedLocal = true;
    }
    if (lanSyncState.staticWeb) return;
    if (lanSyncState.online && lanSyncState.authenticated && lanSyncState.status !== 'auth_required') {
      scheduleLanSyncPush(1500);
    } else if (isNetworkOriginAvailable()) {
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
    }
  }

  function flushLanSyncOnPageHide() {
    flushActiveDrafts();
    flushPendingUiSave();
    flushPendingIdbMirror();
    if (lanSyncState.syncTimer !== null) {
      clearTimeout(lanSyncState.syncTimer);
      lanSyncState.syncTimer = null;
    }
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || !lanSyncState.online || !lanSyncState.authenticated) return;
    if (!lanSyncState.hasUnsyncedLocal && !lanSyncState.pendingContentSync && !hasAnyDirtyTrackedChanges()) return;

    const tok = getStoredLanToken();
    let body = '';
    if (lanSyncState.pendingContentSync || hasUnsyncedLocalContent()) {
      // Build lightweight contentDelta:true payload (notes/knowledge/customWords/tombstones WITHOUT 82 KiB srs!)
      const contentDeltaBody = JSON.stringify(buildContentDeltaServerSyncPayload({ maxBytes: 58 * 1024 }));
      if (utf8ByteLength(contentDeltaBody) <= PAGEHIDE_MAX_UTF8_BYTES) {
        body = contentDeltaBody;
      } else {
        body = JSON.stringify(buildDeltaServerSyncPayload({ maxBytes: 56 * 1024 }));
      }
    } else {
      body = JSON.stringify(buildDeltaServerSyncPayload({ maxBytes: 56 * 1024 }));
    }

    const bodyUtf8Bytes = utf8ByteLength(body);
    const sendViaBeacon = () => {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const qs = tok ? `?token=${encodeURIComponent(tok)}` : '';
          return navigator.sendBeacon(`/api/sync${qs}`, new Blob([body], { type: 'text/plain;charset=utf-8' }));
        }
      } catch (e) {}
      return false;
    };

    if (typeof fetch === 'function' && bodyUtf8Bytes <= PAGEHIDE_MAX_UTF8_BYTES) {
      try {
        fetch('/api/sync', {
          method: 'POST',
          credentials: 'same-origin',
          keepalive: true,
          headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
          body
        }).catch(() => { sendViaBeacon(); });
        return;
      } catch (e) {}
    }
    sendViaBeacon();
  }

  async function probeLanServer(opts) {
    const o = opts || {};
    const wasOffline = !lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local';
    if (!isNetworkOriginAvailable() || typeof fetch !== 'function') {
      stopLanReconnectProbe();
      lanSyncState.online = false;
      lanSyncState.speechAssessConfigured = false;
      lanSyncState.speechAssessReady = false;
      lanSyncState.speechAssessEngines = null;
      lanSyncState.speechAssessError = '';
      lanSyncState.status = isNetworkOriginAvailable() ? 'offline' : 'local';
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
      return { ok: false, offline: true, local: !isNetworkOriginAvailable() };
    }
    if (lanSyncState.staticWeb && !o.allowRetryFromStatic) {
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
      return { ok: false, staticWeb: true };
    }
    try {
      const resp = await fetchWithProbeTimeout(
        '/api/health',
        { method: 'GET', headers: buildAuthHeaders({ 'Cache-Control': 'no-cache' }), cache: 'no-store' },
        HEALTH_PROBE_TIMEOUT_MS
      );
      const ct = (resp && resp.headers && typeof resp.headers.get === 'function')
        ? String(resp.headers.get('content-type') || '').toLowerCase()
        : '';
      if (resp.status === 401 || resp.status === 429) {
        let retryAfter = 0;
        if (resp.status === 429) {
          try {
            const errJson = await resp.json();
            retryAfter = Number(errJson && errJson.retryAfter) || 0;
          } catch (_e) {}
        }
        markLanAuthRequired({ silentAuthPrompt: Boolean(o.silentAuthPrompt), retryAfter });
        return { ok: false, unauthorized: true, authRequired: true, rateLimited: resp.status === 429, retryAfter };
      }
      if (resp.status === 404 || resp.status === 405) {
        markLanStaticWeb();
        return { ok: false, staticWeb: true };
      }
      if (!resp.ok) {
        // 5xx / transient gateway or SW offline responses MUST NEVER lock into staticWeb!
        if (resp.status < 500 && ct && !ct.includes('json') && (ct.includes('text/html') || ct.includes('text/plain'))) {
          markLanStaticWeb();
          return { ok: false, staticWeb: true };
        }
        markLanServerOffline();
        return { ok: false, offline: true };
      }
      let info = null;
      try {
        info = await resp.json();
      } catch (_jsonErr) {
        if (ct && !ct.includes('json') && ct.includes('text/html')) {
          markLanStaticWeb();
          return { ok: false, staticWeb: true };
        }
        markLanServerOffline();
        return { ok: false, offline: true };
      }
      if (!info || typeof info !== 'object' || info.ok !== true) {
        if (ct && !ct.includes('json')) {
          markLanStaticWeb();
          return { ok: false, staticWeb: true };
        }
        markLanServerOffline();
        return { ok: false, offline: true };
      }
      stopLanReconnectProbe();
      lanSyncState.staticWeb = false;
      lanSyncState.online = true;
      lanSyncState.lanEnabled = Boolean(info.lanEnabled);
      lanSyncState.mdnsHost = info.mdnsHost ? String(info.mdnsHost) : '';
      lanSyncState.lanUrl = String(info.lanUrl || '');
      lanSyncState.lanIpUrl = info.lanIpUrl ? String(info.lanIpUrl) : '';
      lanSyncState.lanIpUrls = Array.isArray(info.lanIpUrls) ? info.lanIpUrls.map(String).filter(Boolean) : (lanSyncState.lanIpUrl ? [lanSyncState.lanIpUrl] : []);
      lanSyncState.caInstallUrl = info.caInstallUrl ? String(info.caInstallUrl) : '';
      lanSyncState.caQrSvg = info.caQrSvg ? String(info.caQrSvg) : '';
      lanSyncState.isLoopback = Boolean(info.isLoopback);
      lanSyncState.authRequired = Boolean(info.authRequired);
      lanSyncState.authenticated = Boolean(info.authenticated);
      lanSyncState.pairCode = info.pairCode || null;
      lanSyncState.qrSvg = String(info.qrSvg || '');
      lanSyncState.profile = String(info.profile || '');
      lanSyncState.port = Number(info.port) || 0;
      lanSyncState.https = Boolean(info.https || isSecurePwaContext());
      lanSyncState.speechAssessConfigured = Boolean(info.speechAssessConfigured);
      lanSyncState.speechAssessReady = Boolean(info.speechAssessReady);
      lanSyncState.speechAssessEngines = (info.speechAssessEngines && typeof info.speechAssessEngines === 'object')
        ? { ...info.speechAssessEngines }
        : null;
      lanSyncState.speechAssessError = info.speechAssessError ? String(info.speechAssessError) : '';
      if (info.diskStats && typeof info.diskStats === 'object') {
        lanSyncState.diskStats = { ...info.diskStats };
      }
      if (info.bakedHtmlStats && typeof info.bakedHtmlStats === 'object') {
        lanSyncState.bakedHtmlStats = { ...info.bakedHtmlStats };
      }

      if (lanSyncState.authenticated) {
        cancelLanWakeRetry();
        lanSyncState.rateLimitRetryAfter = 0;
        lanSyncState.status = 'synced';
        refreshLanSyncPillUi();
        refreshLanSyncModalUi();
        startLanLivePoll();
        if (wasOffline && !o._skipReconnectPwaCatchUp) {
          onLanReconnectPwaCatchUp({ wasOffline: true, source: 'probeLanServer' });
        }
        if (!o.skipAutoPull) {
          await pullServerState({ mergeAndPush: true, force: Boolean(o.forcePull), silentAuthPrompt: Boolean(o.silentAuthPrompt) });
        }
      } else if (lanSyncState.authRequired) {
        markLanAuthRequired({ silentAuthPrompt: Boolean(o.silentAuthPrompt) });
        return { ok: true, info, unauthorized: true, authRequired: true };
      }
      return { ok: true, info };
    } catch (e) {
      if (o.allowRetryFromStatic && lanSyncState.staticWeb) {
        lanSyncState.staticWeb = false;
      }
      const wakeAttempt = Math.max(0, Number(o._wakeAttempt) || 0);
      if (
        lanSyncState.online &&
        o.wakeUpRetry &&
        wakeAttempt < WAKE_UP_RETRY_DELAYS_MS.length &&
        isDocumentVisible() &&
        !lanSyncState.staticWeb
      ) {
        const delayMs = WAKE_UP_RETRY_DELAYS_MS[wakeAttempt];
        cancelLanWakeRetry();
        lanSyncState.wakeRetryAttempt = wakeAttempt + 1;
        lanSyncState.wakeRetryTimer = setTimeout(() => {
          lanSyncState.wakeRetryTimer = null;
          if (!isDocumentVisible() || lanSyncState.staticWeb) return;
          probeLanServer({ ...o, _wakeAttempt: wakeAttempt + 1 });
        }, delayMs);
        return { ok: false, offline: false, retrying: true, retryAttempt: wakeAttempt + 1, retryDelayMs: delayMs };
      }
      markLanServerOffline();
      return { ok: false, offline: true };
    }
  }

  let _reconnectInFlight = false;
  async function probeAndReconnectLanServer(opts) {
    const o = opts || {};
    if (!isNetworkOriginAvailable()) {
      return { ok: false, offline: true, local: true };
    }
    if (lanSyncState.staticWeb && !o.allowRetryFromStatic) {
      return { ok: false, offline: true, staticWeb: true };
    }
    if (_reconnectInFlight) return { ok: false, busy: true };
    const now = Date.now();
    if (!o.force && _lastReconnectAttemptAt > 0 && (now - _lastReconnectAttemptAt) < RECONNECT_DEBOUNCE_MS) {
      return { ok: false, debounced: true };
    }
    _lastReconnectAttemptAt = now;
    _reconnectInFlight = true;
    const wasOffline = !lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local';
    const hadPending = Boolean(
      lanSyncState.hasUnsyncedLocal ||
      lanSyncState.pendingContentSync ||
      hasUnsyncedLocalContent() ||
      hasAnyDirtyTrackedChanges()
    );
    try {
      const probeRes = await probeLanServer({
        silentAuthPrompt: Boolean(o.silent),
        skipAutoPull: true,
        allowRetryFromStatic: Boolean(o.allowRetryFromStatic),
        _skipReconnectPwaCatchUp: true
      });
      if (probeRes && probeRes.unauthorized) {
        return { ok: false, unauthorized: true, authRequired: true };
      }
      if (!probeRes || !probeRes.ok) {
        if (!lanSyncState.staticWeb && isDocumentVisible()) {
          startLanReconnectProbe();
          const wakeAttempt = Math.max(0, Number(o._wakeAttempt) || 0);
          if (o.wakeUpRetry && wakeAttempt < WAKE_UP_RETRY_DELAYS_MS.length) {
            const delayMs = WAKE_UP_RETRY_DELAYS_MS[wakeAttempt];
            cancelLanWakeRetry();
            lanSyncState.wakeRetryAttempt = wakeAttempt + 1;
            lanSyncState.wakeRetryTimer = setTimeout(() => {
              lanSyncState.wakeRetryTimer = null;
              if (!isDocumentVisible() || lanSyncState.staticWeb || lanSyncState.online) return;
              probeAndReconnectLanServer({ ...o, force: true, _wakeAttempt: wakeAttempt + 1 });
            }, delayMs);
          }
        }
        return { ok: false, offline: true, staticWeb: Boolean(lanSyncState.staticWeb) };
      }
      if (lanSyncState.authRequired && !lanSyncState.authenticated) {
        return { ok: false, unauthorized: true, authRequired: true };
      }
      const pullRes = await pullServerState({
        force: true,
        mergeAndPush: false,
        silentAuthPrompt: Boolean(o.silent)
      });
      if (!pullRes || !pullRes.ok) {
        return pullRes || { ok: false };
      }
      const needContentPush = Boolean(o.includeContent || lanSyncState.pendingContentSync || hasUnsyncedLocalContent());
      const needPush = Boolean(
        o.alwaysPush ||
        hadPending ||
        needContentPush ||
        pullRes.shouldPushBack ||
        lanSyncState.hasUnsyncedLocal ||
        lanSyncState.pendingContentSync ||
        hasAnyDirtyTrackedChanges()
      );
      if (needPush) {
        const pushRes = await pushServerSync({
          includeContent: needContentPush,
          force: true,
          silentAuthPrompt: Boolean(o.silent)
        });
        if (!pushRes || !pushRes.ok) return pushRes || { ok: false };
      }
      onLanReconnectPwaCatchUp({ wasOffline, source: 'probeAndReconnectLanServer' });
      if (wasOffline && (hadPending || !o.silent) && typeof showToast === 'function') {
        const st = getLocalSyncStats();
        const tLabel = formatMeaningfulTimeLabel(st.lastMeaningfulEditAt);
        showToast(
          `已自动重连并双向合并：共 ${st.srsCount} 词 · ${st.dailyDays} 天打卡${tLabel ? ' · 最新有效学习 ' + tLabel : ''}`
        );
      }
      return { ok: true, stats: getLocalSyncStats() };
    } finally {
      _reconnectInFlight = false;
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
    }
  }

  function reconnectAndBidirectionalSync(opts) {
    return probeAndReconnectLanServer(opts);
  }

  async function bidirectionalSyncNow(opts) {
    const o = opts || {};
    if (!isNetworkOriginAvailable()) {
      if (typeof showToast === 'function') {
        showToast('当前为离线本地文件模式，请使用下方轻量同步包跨设备合并');
      }
      return { ok: false, offline: true, local: true };
    }
    if (lanSyncState.staticWeb && !o.allowRetryFromStatic) {
      if (typeof showToast === 'function') {
        showToast('当前为静态网页本地存储模式，请使用下方轻量同步包跨设备合并');
      }
      return { ok: false, offline: true, staticWeb: true };
    }
    if (lanSyncState.syncingNow) return { ok: false, busy: true };
    lanSyncState.syncingNow = true;
    lanSyncState.status = 'syncing';
    refreshLanSyncPillUi();
    refreshLanSyncModalUi();

    try {
      const probeRes = await probeLanServer({
        silentAuthPrompt: false,
        skipAutoPull: true,
        allowRetryFromStatic: Boolean(o.allowRetryFromStatic)
      });
      if (probeRes && probeRes.unauthorized) {
        return { ok: false, unauthorized: true, authRequired: true };
      }
      if (probeRes && probeRes.staticWeb) {
        if (!o.quietIfStatic && typeof showToast === 'function') {
          showToast('当前为静态网页本地存储模式，请使用下方轻量同步包跨设备合并');
        }
        return { ok: false, offline: true, staticWeb: true };
      }
      if (!probeRes || !probeRes.ok) {
        if (typeof showToast === 'function') {
          showToast('暂未检测到电脑服务：进度已安全存在本机缓存，确认同一 Wi-Fi 后点击重试或等待自动重连');
        }
        return { ok: false, offline: true };
      }
      if (lanSyncState.authRequired && !lanSyncState.authenticated) {
        return { ok: false, unauthorized: true, authRequired: true };
      }

      const pullRes = await pullServerState({ force: true, mergeAndPush: false });
      if (!pullRes || !pullRes.ok) {
        if (!pullRes || !pullRes.unauthorized) {
          if (typeof showToast === 'function') showToast('双向同步拉取未完成，请稍后重试');
        }
        return pullRes || { ok: false };
      }

      const pushRes = await pushServerSync({ includeContent: true, force: true });
      if (!pushRes || !pushRes.ok) {
        if (!pushRes || !pushRes.unauthorized) {
          if (typeof showToast === 'function') showToast('双向同步推送未完成，本地进度已安全保留');
        }
        return pushRes || { ok: false };
      }

      await probeLanServer({ silentAuthPrompt: true, skipAutoPull: true });
      if (pwaState.swActive) {
        requestSwAppCacheRefresh();
      }

      const stats = getLocalSyncStats();
      const timeLabel = formatMeaningfulTimeLabel(stats.lastMeaningfulEditAt);
      if (typeof showToast === 'function') {
        showToast(
          `已完成双向同步：共 ${stats.srsCount} 词 · ${stats.dailyDays} 天打卡${timeLabel ? ' · 最新有效学习 ' + timeLabel : ''}`
        );
      }
      return { ok: true, stats };
    } finally {
      lanSyncState.syncingNow = false;
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
    }
  }

  let _pairInFlight = false;
  async function verifyLanPairCode(rawCode) {
    const code = String(rawCode || '').trim();
    const errEl = document.getElementById('lan-pair-error');
    const submitBtn = document.getElementById('btn-lan-pair-submit');
    const inpEl = document.getElementById('lan-pair-code-input');
    if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }
    if (!code) {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = '请输入 6 位数字配对码'; }
      return false;
    }
    if (!isNetworkOriginAvailable() || typeof fetch !== 'function') {
      if (errEl) { errEl.style.display = 'block'; errEl.textContent = '当前为本地文件模式，无需配对'; }
      return false;
    }
    if (_pairInFlight) return false;
    _pairInFlight = true;
    const prevBtnText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '验证中…';
    }
    try {
      const resp = await fetch('/api/pair', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, token: code })
      });
      let data = null;
      try { data = await resp.json(); } catch (_e) { data = null; }

      if (resp.status === 429) {
        const waitSec = Number(data && data.retryAfter) || 30;
        lanSyncState.rateLimitRetryAfter = waitSec;
        if (errEl) {
          errEl.style.display = 'block';
          errEl.textContent = `尝试次数过多，请 ${waitSec} 秒后重试`;
        }
        refreshLanSyncPillUi();
        refreshLanSyncModalUi();
        return false;
      }
      if (!resp.ok || (data && data.ok === false)) {
        if (errEl) {
          errEl.style.display = 'block';
          errEl.textContent = (data && data.error)
            ? String(data.error)
            : '配对码不正确，请核对电脑端显示的 6 位配对码';
        }
        refreshLanSyncPillUi();
        refreshLanSyncModalUi();
        return false;
      }

      // Pairing succeeded! Server set persistent HttpOnly folio_auth cookie.
      // Clear any stale localStorage pair token and flush all queued dirty edits immediately (zero reload!).
      setStoredLanToken('');
      if (inpEl) inpEl.value = '';
      if (lanSyncState.syncTimer !== null) {
        clearTimeout(lanSyncState.syncTimer);
        lanSyncState.syncTimer = null;
      }
      stopLanReconnectProbe();
      lanSyncState.staticWeb = false;
      lanSyncState.online = true;
      lanSyncState.authenticated = true;
      lanSyncState.rateLimitRetryAfter = 0;
      lanSyncState.status = 'syncing';
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();

      const hadDirtyLocal = Boolean(
        lanSyncState.hasUnsyncedLocal ||
        lanSyncState.pendingContentSync ||
        hasUnsyncedLocalContent() ||
        hasAnyDirtyTrackedChanges()
      );
      const needContentPush = Boolean(lanSyncState.pendingContentSync || hasUnsyncedLocalContent());

      const pullRes = await pullServerState({ force: true, mergeAndPush: false, silentAuthPrompt: true });
      if (pullRes && pullRes.unauthorized) {
        if (errEl) {
          errEl.style.display = 'block';
          errEl.textContent = '配对码已验证，但登录 Cookie 未生效，请检查浏览器 Cookie 设置后重试';
        }
        return false;
      }

      if (
        hadDirtyLocal ||
        needContentPush ||
        (pullRes && pullRes.shouldPushBack) ||
        lanSyncState.hasUnsyncedLocal ||
        lanSyncState.pendingContentSync ||
        hasAnyDirtyTrackedChanges()
      ) {
        const pushRes = await pushServerSync({
          includeContent: Boolean(needContentPush || lanSyncState.pendingContentSync || hasUnsyncedLocalContent()),
          force: true,
          silentAuthPrompt: true
        });
        if (pushRes && pushRes.unauthorized) {
          if (errEl) {
            errEl.style.display = 'block';
            errEl.textContent = '配对登录态未保持，请重试输入 6 位配对码';
          }
          return false;
        }
      }

      if (lanSyncState.online && lanSyncState.authenticated) {
        await probeLanServer({ silentAuthPrompt: true, skipAutoPull: true, _skipReconnectPwaCatchUp: true });
        if (lanSyncState.online && lanSyncState.authenticated) {
          lanSyncState.status = 'synced';
        }
        onLanReconnectPwaCatchUp({ wasOffline: true, source: 'pair' });
        if (pwaState.swActive) {
          requestSwAppCacheRefresh();
        }
      }
      if (typeof showToast === 'function') {
        showToast(
          hadDirtyLocal
            ? '配对成功！已立即回传本地排队进度并同步最新数据'
            : '配对成功！已开启跨设备实时双向同步'
        );
      }
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
      return true;
    } catch (e) {
      if (errEl) {
        errEl.style.display = 'block';
        errEl.textContent = '暂未连上电脑服务，请确认手机与电脑在同一 Wi-Fi 后重试';
      }
      refreshLanSyncPillUi();
      refreshLanSyncModalUi();
      return false;
    } finally {
      _pairInFlight = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = prevBtnText || '配对并立即同步';
      }
    }
  }

  async function triggerServerRebuild(opts) {
    if (!isNetworkOriginAvailable() || typeof fetch !== 'function' || !lanSyncState.online) return { ok: false, offline: true };
    if (lanSyncState.rebuilding) return { ok: false, busy: true };
    const o = opts || {};
    lanSyncState.rebuilding = true;
    lanSyncState.lastRebuildBlockedError = '';
    refreshLanSyncModalUi();
    try {
      await pushServerSync({ includeContent: true });
      const reqBody = o.force ? JSON.stringify({ force: true }) : '{}';
      const resp = await fetch('/api/rebuild', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: reqBody
      });
      if (resp.status === 401 || resp.status === 429) {
        markLanAuthRequired({ silentAuthPrompt: false });
        return { ok: false, unauthorized: true, authRequired: true };
      }
      let data = null;
      try { data = await resp.json(); } catch (e) { data = null; }
      if (data && data.diskStats && typeof data.diskStats === 'object') {
        lanSyncState.diskStats = { ...data.diskStats };
      }
      if (data && data.bakedHtmlStats && typeof data.bakedHtmlStats === 'object') {
        lanSyncState.bakedHtmlStats = { ...data.bakedHtmlStats };
      }
      if (resp.status === 409) {
        if (data && data.blocked) {
          const msg = String(data.error || '已拦截：磁盘有效进度少于已有离线本，防止误覆盖！请先同步或导入完整进度。');
          lanSyncState.lastRebuildBlockedError = msg;
          if (typeof showToast === 'function') showToast(msg);
          refreshLanSyncModalUi();
          return {
            ok: false,
            blocked: true,
            error: msg,
            diskStats: data.diskStats || null,
            bakedHtmlStats: data.bakedHtmlStats || null
          };
        }
        if (typeof showToast === 'function') {
          showToast((data && data.error) || '磁盘离线本正在固化中，请稍候片刻');
        }
        return { ok: false, busy: true, conflict: true };
      }
      if (resp.ok && data && data.ok) {
        lanSyncState.lastRebuildBlockedError = '';
        if (localState && localState.bakedHtmlDirty) {
          localState.bakedHtmlDirty = false;
          updateDirtyBadge();
        }
        if (pwaState.swActive) {
          requestSwAppCacheRefresh();
        }
        const kb = data.sizeBytes ? `${(data.sizeBytes / 1024).toFixed(1)} KiB` : '';
        if (typeof showToast === 'function') {
          showToast(`已固化到磁盘离线本：${data.outFile || 'index.html'}${kb ? '（' + kb + '）' : ''}`);
        }
        return { ok: true, data };
      }
      if (typeof showToast === 'function') showToast('固化离线本失败：' + ((data && data.error) || '请查看服务端终端日志'));
      return { ok: false };
    } catch (e) {
      markLanServerOffline();
      if (typeof showToast === 'function') showToast('固化离线本失败：服务端未响应');
      return { ok: false, offline: true };
    } finally {
      lanSyncState.rebuilding = false;
      refreshLanSyncModalUi();
    }
  }

  // =========================================================================
  // PWA Dynamic Manifest Injection, Service Worker Lifecycle & Dict Pre-Cache
  // =========================================================================
  function injectDynamicManifestLink() {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb) return false;
    if (typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function') return false;
    let injected = false;
    try {
      if (!(document.querySelector && document.querySelector('link[rel="manifest"]'))) {
        const link = document.createElement('link');
        link.id = 'folio-pwa-manifest-link';
        link.rel = 'manifest';
        link.href = '/manifest.webmanifest';
        if (typeof document.head.appendChild === 'function') {
          document.head.appendChild(link);
          injected = true;
        }
      } else {
        injected = true;
      }
      if (!(document.querySelector && document.querySelector('link[rel="apple-touch-icon"]'))) {
        const iconLink = document.createElement('link');
        iconLink.id = 'folio-pwa-apple-icon-link';
        iconLink.rel = 'apple-touch-icon';
        iconLink.href = '/icon-180.png';
        if (typeof document.head.appendChild === 'function') {
          document.head.appendChild(iconLink);
        }
      }
    } catch (e) {}
    return injected;
  }

  async function postSwMessage(msg) {
    if (!msg || typeof navigator === 'undefined' || !navigator.serviceWorker) return false;
    try {
      if (navigator.serviceWorker.controller && typeof navigator.serviceWorker.controller.postMessage === 'function') {
        navigator.serviceWorker.controller.postMessage(msg);
        return true;
      }
      if (navigator.serviceWorker.ready) {
        const reg = await navigator.serviceWorker.ready;
        const target = reg && (reg.active || reg.waiting || reg.installing);
        if (target && typeof target.postMessage === 'function') {
          target.postMessage(msg);
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  let _pwaPersistInitTried = false;
  let _pwaPersistAfterCacheTried = false;
  async function requestPwaStoragePersist(opts) {
    const o = opts || {};
    if (pwaState.storagePersisted === true) return true;
    if (o.afterCache) {
      if (_pwaPersistAfterCacheTried) return Boolean(pwaState.storagePersisted);
      _pwaPersistAfterCacheTried = true;
    } else {
      if (_pwaPersistInitTried) return Boolean(pwaState.storagePersisted);
      _pwaPersistInitTried = true;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persist !== 'function'
    ) {
      return false;
    }
    try {
      if (typeof navigator.storage.persisted === 'function') {
        const already = await navigator.storage.persisted();
        if (already) {
          pwaState.storagePersisted = true;
          return true;
        }
      }
      const granted = await navigator.storage.persist();
      pwaState.storagePersisted = Boolean(granted);
      return pwaState.storagePersisted;
    } catch (_e) {
      return Boolean(pwaState.storagePersisted);
    }
  }

  let _lastAudioStatusKey = '';
  function requestPwaCacheStatus() {
    const msg = { type: 'GET_CACHE_STATUS' };
    const audioReady = Boolean(
      typeof autoAudioStore !== 'undefined' &&
      autoAudioStore &&
      (autoAudioStore.loaded || autoAudioStore.totalFiles > 0)
    );
    if (audioReady && typeof collectCurrentStageAudioUrls === 'function') {
      try {
        const acc = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
        const picked = collectCurrentStageAudioUrls(acc);
        if (picked && Array.isArray(picked.urls)) {
          msg.stageAudioUrls = picked.urls;
          const nextKey = `${acc}|${picked.stageLabel || 'T1'}|${picked.urls.length}`;
          if (_lastAudioStatusKey && _lastAudioStatusKey !== nextKey) {
            pwaState.audioStageCachedCount = 0;
          }
          _lastAudioStatusKey = nextKey;
          if (picked.stageLabel) pwaState.audioStageLabel = picked.stageLabel;
          pwaState.audioStageTotal = picked.urls.length;
        }
      } catch (_e) {}
    }
    return postSwMessage(msg);
  }

  function maybeTriggerSilentIncrementalSync() {
    if (!lanSyncState.online || lanSyncState.staticWeb || !pwaState.swActive) return;
    const savedFp = readPwaFingerprints();
    const lastDictFp = String(savedFp.dictFingerprint || '');
    const lastPapersFp = String(savedFp.papersFingerprint || '');
    const curDictFp = String(pwaState.dictFingerprint || '');
    const curPapersFp = String(pwaState.papersFingerprint || '');
    const dictKey = curDictFp || '__no_fp__';
    const papersKey = curPapersFp || '__no_fp__';

    const dCached = Math.max(0, Number(pwaState.dictCachedCount) || 0);
    const dTotal = Math.max(0, Number(pwaState.dictTotal) || 0);
    const needDictCatchUp = dCached > 0 && dTotal > 0 && (
      dCached < dTotal ||
      Boolean(curDictFp && curDictFp !== lastDictFp)
    );
    if (needDictCatchUp && !pwaState.dictCaching && !_autoSyncDictAttemptedFps.has(dictKey)) {
      _autoSyncDictAttemptedFps.add(dictKey);
      postSwMessage({ type: 'CACHE_ALL_DICT', silent: true, mode: 'incremental' });
    }

    const pCached = Math.max(0, Number(pwaState.papersCachedCount) || 0);
    const pTotal = Math.max(0, Number(pwaState.papersTotal) || 0);
    const needPapersCatchUp = pCached > 0 && pTotal > 0 && (
      pCached < pTotal ||
      Boolean(curPapersFp && curPapersFp !== lastPapersFp)
    );
    if (needPapersCatchUp && !pwaState.papersCaching && !_autoSyncPapersAttemptedFps.has(papersKey)) {
      _autoSyncPapersAttemptedFps.add(papersKey);
      postSwMessage({ type: 'CACHE_ALL_PAPERS', silent: true, mode: 'incremental' });
    }
  }

  function onLanReconnectPwaCatchUp() {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb) return;
    // 1. Reset all permanently-locked offline loaders so session self-heals immediately
    const hadAudioManifestFail = Boolean(
      typeof autoAudioStore !== 'undefined' && autoAudioStore && autoAudioStore.failed
    );
    const resetAudioFn = typeof resetAutoAudioManifestLoad === 'function'
      ? resetAutoAudioManifestLoad
      : (typeof window !== 'undefined' && typeof window.resetAutoAudioManifestLoad === 'function' ? window.resetAutoAudioManifestLoad : null);
    if (resetAudioFn) {
      try { resetAudioFn(); } catch (_e) {}
    }
    if (hadAudioManifestFail) {
      const loadAudioFn = typeof ensureAutoAudioManifestLoaded === 'function'
        ? ensureAutoAudioManifestLoaded
        : (typeof window !== 'undefined' && typeof window.ensureAutoAudioManifestLoaded === 'function' ? window.ensureAutoAudioManifestLoaded : null);
      if (loadAudioFn) {
        try { loadAudioFn(); } catch (_e) {}
      }
    }
    const resetDictFn = typeof resetDictFailedShards === 'function'
      ? resetDictFailedShards
      : (typeof window !== 'undefined' && typeof window.resetDictFailedShards === 'function'
          ? window.resetDictFailedShards
          : (typeof window !== 'undefined' && window.__IELTS_DICT_API__ && typeof window.__IELTS_DICT_API__.resetFailedShards === 'function'
              ? window.__IELTS_DICT_API__.resetFailedShards
              : null));
    if (resetDictFn) {
      try { resetDictFn({ refreshOpen: true }); } catch (_e) {}
    }
    const resetVlFn = typeof resetVisualLexiconFailed === 'function'
      ? resetVisualLexiconFailed
      : (typeof window !== 'undefined' && typeof window.resetVisualLexiconFailed === 'function' ? window.resetVisualLexiconFailed : null);
    if (resetVlFn) {
      try { resetVlFn(); } catch (_e) {}
    }

    // 2. Ensure SW is registered (retrying failed offline registration) or check for SW updates
    if (!pwaState.swRegistration) {
      initPwaClient();
    } else if (typeof pwaState.swRegistration.update === 'function') {
      try {
        const upd = pwaState.swRegistration.update();
        if (upd && typeof upd.catch === 'function') upd.catch(() => {});
      } catch (_e) {}
    }

    // 3. Query exact cache status + fingerprints (triggers silent incremental sync if needed)
    if (pwaState.swActive || (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller)) {
      requestPwaCacheStatus();
    }
  }

  function requestSwAppCacheRefresh() {
    if (!pwaState.swActive) return Promise.resolve(false);
    return postSwMessage({ type: 'REFRESH_APP_CACHE' });
  }

  function handleSwMessage(ev) {
    const d = ev && ev.data;
    if (!d || typeof d !== 'object') return;
    const msgType = String(d.type || '');
    if (msgType === 'CACHE_STATUS') {
      pwaState.swActive = true;
      pwaState.appCached = Boolean(d.appCached);
      if (typeof d.dictTotal === 'number' && d.dictTotal > 0) pwaState.dictTotal = d.dictTotal;
      const rawDictCached = typeof d.dictCachedCount === 'number'
        ? d.dictCachedCount
        : (typeof d.dictCached === 'number' ? d.dictCached : null);
      if (rawDictCached !== null) pwaState.dictCachedCount = Math.max(0, rawDictCached);

      if (typeof d.papersTotal === 'number' && d.papersTotal >= 0) pwaState.papersTotal = d.papersTotal;
      const rawPapersCached = typeof d.papersCachedCount === 'number'
        ? d.papersCachedCount
        : (typeof d.papersCached === 'number' ? d.papersCached : null);
      if (rawPapersCached !== null) pwaState.papersCachedCount = Math.max(0, rawPapersCached);

      const rawAudioCached = typeof d.audioCachedCount === 'number'
        ? d.audioCachedCount
        : (typeof d.audioCached === 'number' ? d.audioCached : null);
      if (rawAudioCached !== null) pwaState.audioCachedCount = Math.max(0, rawAudioCached);

      if (typeof d.stageAudioTotal === 'number' && d.stageAudioTotal >= 0) {
        if (d.stageAudioTotal > 0 || pwaState.audioStageTotal === 0) {
          pwaState.audioStageTotal = d.stageAudioTotal;
        }
      }
      if (typeof d.stageAudioCachedCount === 'number' && d.stageAudioCachedCount >= 0) {
        if ((typeof d.stageAudioTotal === 'number' && d.stageAudioTotal > 0) || pwaState.audioStageTotal === 0) {
          pwaState.audioStageCachedCount = d.stageAudioCachedCount;
        }
      }
      if (typeof d.dictFingerprint === 'string') pwaState.dictFingerprint = d.dictFingerprint;
      if (typeof d.papersFingerprint === 'string') pwaState.papersFingerprint = d.papersFingerprint;
      if (typeof d.appFingerprint === 'string') pwaState.appFingerprint = d.appFingerprint;
      if (typeof d.swSchemaVersion === 'string') pwaState.swSchemaVersion = d.swSchemaVersion;
      pwaState.swAppCodeHash = _normalizePwaCodeHash(d.appCodeHash);

      const pageHash = getCurrentPageCodeHash();
      const swHash = pwaState.swAppCodeHash;
      const hadPendingCheck = _pwaPendingUpdateCheck;
      _pwaPendingUpdateCheck = false;

      if (pageHash && swHash && pageHash === swHash) {
        _pwaDeferredMismatchCheck = false;
        _clearDeferredMismatchTimer();
        if (_pwaUpdateBannerAutoShown) {
          _hideAutoShownPwaUpdateBanner();
        }
      } else if (hadPendingCheck) {
        _pwaDeferredMismatchCheck = false;
        _clearDeferredMismatchTimer();
        if (shouldShowPwaUpdateBanner({ appCodeHash: swHash }) && !_isPwaUpdateDismissed(swHash)) {
          _autoShowPwaUpdateBanner(swHash);
        }
      } else if (swHash && pageHash !== swHash && pwaState.swActive && !_isPwaUpdateDismissed(swHash)) {
        const reg = pwaState.swRegistration;
        const hasPendingWorker = Boolean(
          _pwaRegisterInFlight ||
          (reg && (reg.installing || reg.waiting))
        );
        if (pageHash && hasPendingWorker) {
          _pwaDeferredMismatchCheck = true;
          if (_pwaRegisterInFlight && _pwaDeferredMismatchTimer === null && typeof setTimeout === 'function') {
            _pwaDeferredMismatchTimer = setTimeout(() => {
              _pwaDeferredMismatchTimer = null;
              if (!_pwaDeferredMismatchCheck) return;
              const curReg = pwaState.swRegistration;
              if (curReg && (curReg.installing || curReg.waiting)) return;
              _pwaDeferredMismatchCheck = false;
              const curSwHash = _normalizePwaCodeHash(pwaState.swAppCodeHash);
              const curPageHash = getCurrentPageCodeHash();
              if (curSwHash && curPageHash !== curSwHash && pwaState.swActive && !_isPwaUpdateDismissed(curSwHash)) {
                _autoShowPwaUpdateBanner(curSwHash);
              }
            }, 2500);
          }
        } else {
          _pwaDeferredMismatchCheck = false;
          _clearDeferredMismatchTimer();
          _autoShowPwaUpdateBanner(swHash);
        }
      }

      refreshPwaModalSectionUi();
      maybeTriggerSilentIncrementalSync();
    } else if (msgType === 'DICT_CACHE_PROGRESS') {
      const isSilent = Boolean(d.silent);
      const done = Math.max(0, Number(d.done) || 0);
      const total = Math.max(1, Number(d.total) || pwaState.dictTotal || 30);
      const failed = Math.max(0, Number(d.failed) || 0);
      const succeeded = typeof d.cached === 'number'
        ? Math.max(0, d.cached)
        : ((typeof d.updated === 'number' || typeof d.unchanged === 'number')
            ? Math.max(0, (Number(d.updated) || 0) + (Number(d.unchanged) || 0))
            : Math.max(0, done - failed));
      if (!isSilent) {
        pwaState.dictCaching = true;
        pwaState.dictProgressDone = done;
        pwaState.dictProgressTotal = total;
      }
      pwaState.dictTotal = total;
      pwaState.dictCachedCount = Math.min(total, Math.max(pwaState.dictCachedCount, succeeded));
      refreshPwaModalSectionUi();
    } else if (msgType === 'DICT_CACHE_DONE') {
      const isSilent = Boolean(d.silent);
      if (!isSilent) pwaState.dictCaching = false;
      const prevCached = Math.max(0, Number(pwaState.dictCachedCount) || 0);
      const total = Math.max(1, Number(d.total) || pwaState.dictTotal || 30);
      const rawCached = Math.max(0, Number(d.cached) || 0);
      const failed = Math.max(0, Number(d.failed) || 0);
      const hasActual = typeof d.actualCachedCount === 'number' && !isNaN(d.actualCachedCount);
      const nextCached = hasActual
        ? Math.max(0, d.actualCachedCount)
        : (failed > 0 ? Math.max(prevCached, rawCached) : rawCached);
      const hasIncStats = typeof d.updated === 'number' || typeof d.unchanged === 'number';
      const updated = Math.max(0, Number(d.updated) || 0);
      const unchanged = Math.max(0, Number(d.unchanged) || 0);
      pwaState.dictTotal = total;
      pwaState.dictCachedCount = Math.min(total, nextCached);
      pwaState.dictProgressDone = pwaState.dictCachedCount;
      pwaState.dictProgressTotal = total;
      pwaState.dictLastFailed = failed;
      if (typeof d.dictFingerprint === 'string' && d.dictFingerprint) {
        pwaState.dictFingerprint = d.dictFingerprint;
      }
      const fp = String(d.dictFingerprint || pwaState.dictFingerprint || '');
      if (failed === 0 && pwaState.dictCachedCount >= total && fp) {
        writePwaFingerprints({ dictFingerprint: fp });
      }
      if (pwaState.dictCachedCount > 0) {
        requestPwaStoragePersist({ afterCache: true });
      }
      refreshPwaModalSectionUi();
      if (typeof showToast === 'function') {
        if (isSilent) {
          if (updated > 0) {
            showToast(`✨ 牛津词典后台增量更新完成：更新 ${updated} 项，${unchanged} 项未变（${pwaState.dictCachedCount}/${total}）`);
          }
        } else if (failed > 0) {
          showToast(`牛津词典校验完成：已就绪 ${pwaState.dictCachedCount}/${total} 分片（${failed} 项未命中，联网后可重试）`);
        } else if (hasIncStats && updated === 0 && unchanged > 0) {
          showToast(`✅ 词典已是最新（${pwaState.dictCachedCount}/${total}，0 个需更新）`);
        } else if (hasIncStats && updated > 0 && unchanged > 0) {
          showToast(`✅ 增量更新完成：更新 ${updated} 项，${unchanged} 项未变（${pwaState.dictCachedCount}/${total}）`);
        } else {
          showToast(`✅ 4.9 万牛津词条已全量离线就绪（${pwaState.dictCachedCount}/${total} 分片）`);
        }
      }
    } else if (msgType === 'PAPERS_CACHE_PROGRESS') {
      const isSilent = Boolean(d.silent);
      const done = Math.max(0, Number(d.done) || 0);
      const total = Math.max(1, Number(d.total) || pwaState.papersTotal || 1);
      const failed = Math.max(0, Number(d.failed) || 0);
      const succeeded = typeof d.cached === 'number'
        ? Math.max(0, d.cached)
        : ((typeof d.updated === 'number' || typeof d.unchanged === 'number')
            ? Math.max(0, (Number(d.updated) || 0) + (Number(d.unchanged) || 0))
            : Math.max(0, done - failed));
      if (!isSilent) {
        pwaState.papersCaching = true;
        pwaState.papersProgressDone = done;
        pwaState.papersProgressTotal = total;
      }
      pwaState.papersTotal = total;
      pwaState.papersCachedCount = Math.min(total, Math.max(pwaState.papersCachedCount, succeeded));
      refreshPwaModalSectionUi();
    } else if (msgType === 'PAPERS_CACHE_DONE') {
      const isSilent = Boolean(d.silent);
      if (!isSilent) pwaState.papersCaching = false;
      const prevCached = Math.max(0, Number(pwaState.papersCachedCount) || 0);
      const total = Math.max(0, Number(d.total) || pwaState.papersTotal || 0);
      const rawCached = Math.max(0, Number(d.cached) || 0);
      const failed = Math.max(0, Number(d.failed) || 0);
      const hasActual = typeof d.actualCachedCount === 'number' && !isNaN(d.actualCachedCount);
      const nextCached = hasActual
        ? Math.max(0, d.actualCachedCount)
        : (failed > 0 ? Math.max(prevCached, rawCached) : rawCached);
      const hasIncStats = typeof d.updated === 'number' || typeof d.unchanged === 'number';
      const updated = Math.max(0, Number(d.updated) || 0);
      const unchanged = Math.max(0, Number(d.unchanged) || 0);
      pwaState.papersTotal = total;
      pwaState.papersCachedCount = total > 0 ? Math.min(total, nextCached) : nextCached;
      pwaState.papersProgressDone = pwaState.papersCachedCount;
      pwaState.papersProgressTotal = total;
      pwaState.papersLastFailed = failed;
      if (typeof d.papersFingerprint === 'string' && d.papersFingerprint) {
        pwaState.papersFingerprint = d.papersFingerprint;
      }
      const fp = String(d.papersFingerprint || pwaState.papersFingerprint || '');
      if (failed === 0 && total > 0 && pwaState.papersCachedCount >= total && fp) {
        writePwaFingerprints({ papersFingerprint: fp });
      }
      if (pwaState.papersCachedCount > 0) {
        requestPwaStoragePersist({ afterCache: true });
      }
      refreshPwaModalSectionUi();
      if (typeof showToast === 'function') {
        if (isSilent) {
          if (updated > 0) {
            showToast(`✨ 剑雅真卷后台增量更新完成：更新 ${updated} 项，${unchanged} 项未变（${pwaState.papersCachedCount}/${total}）`);
          }
        } else if (total === 0) {
          showToast('未检测到本地剑雅真卷文本分片（请先确认 papers/ 目录已就绪）');
        } else if (failed > 0) {
          showToast(`剑雅真卷文本校验完成：已就绪 ${pwaState.papersCachedCount}/${total} 分片（${failed} 项未命中，联网后可重试）`);
        } else if (hasIncStats && updated === 0 && unchanged > 0) {
          showToast(`✅ 剑雅真卷文本已是最新（${pwaState.papersCachedCount}/${total}，0 个需更新）`);
        } else if (hasIncStats && updated > 0 && unchanged > 0) {
          showToast(`✅ 剑雅真卷增量更新完成：更新 ${updated} 项，${unchanged} 项未变（${pwaState.papersCachedCount}/${total}）`);
        } else {
          showToast(`✅ 剑雅真卷文本已全量离线就绪（${pwaState.papersCachedCount}/${total} 分片，不含音频）`);
        }
      }
    } else if (msgType === 'AUDIO_CACHE_PROGRESS') {
      pwaState.audioCaching = true;
      const done = Math.max(0, Number(d.done) || 0);
      const total = Math.max(1, Number(d.total) || pwaState.audioStageTotal || 1);
      pwaState.audioProgressDone = done;
      pwaState.audioProgressTotal = total;
      pwaState.audioStageTotal = total;
      if (typeof d.cached === 'number') {
        const c = Math.max(0, d.cached);
        pwaState.audioStageCachedCount = Math.min(total, Math.max(pwaState.audioStageCachedCount, c));
        pwaState.audioCachedCount = Math.max(pwaState.audioCachedCount, c);
      }
      refreshPwaModalSectionUi();
    } else if (msgType === 'AUDIO_CACHE_DONE') {
      pwaState.audioCaching = false;
      const prevStage = Math.max(0, Number(pwaState.audioStageCachedCount) || 0);
      const prevTotal = Math.max(0, Number(pwaState.audioCachedCount) || 0);
      const total = Math.max(0, Number(d.total) || pwaState.audioStageTotal || 0);
      const cached = Math.max(0, Number(d.cached) || 0);
      const failed = Math.max(0, Number(d.failed) || 0);
      const totalInCache = Math.max(cached, Number(d.totalInCache) || 0);
      const nextStage = typeof d.stageAudioCachedCount === 'number'
        ? Math.max(0, d.stageAudioCachedCount)
        : (failed > 0 ? Math.max(prevStage, cached) : cached);
      pwaState.audioStageTotal = total;
      pwaState.audioStageCachedCount = total > 0 ? Math.min(total, nextStage) : nextStage;
      pwaState.audioCachedCount = failed > 0 ? Math.max(prevTotal, totalInCache) : Math.max(pwaState.audioStageCachedCount, totalInCache);
      pwaState.audioProgressDone = pwaState.audioStageCachedCount;
      pwaState.audioProgressTotal = total;
      pwaState.audioLastFailed = failed;
      if (pwaState.audioCachedCount > 0) {
        requestPwaStoragePersist({ afterCache: true });
      }
      refreshPwaModalSectionUi();
      if (typeof showToast === 'function') {
        if (total === 0) {
          showToast('当前阶段暂未匹配到可缓存的离线语音片段');
        } else if (failed > 0) {
          showToast(`本阶段离线语音缓存完成：${pwaState.audioStageCachedCount}/${total} 条就绪（${failed} 条未命中，联网后可重试）`);
        } else {
          showToast(`✅ 本阶段 ${pwaState.audioStageCachedCount} 条神经语音已离线存入本机，断网/飞行模式可直接听！`);
        }
      }
    } else if (msgType === 'SW_VERSION_INFO') {
      _applySwVersionInfoForBanner(d, { fromBroadcast: true });
    } else if (msgType === 'APP_CACHE_REFRESHED') {
      pwaState.lastAppCacheRefreshAt = getNowIso();
      if (d.ok) pwaState.appCached = true;
      refreshPwaModalSectionUi();
    }
  }

  async function triggerPreCacheAllDict() {
    if (!isSecurePwaContext() || lanSyncState.staticWeb || !pwaState.swActive) {
      if (typeof showToast === 'function') {
        showToast('请先在电脑端选模式 [3] 开启 HTTPS + PWA 离线模式后再预缓存词典');
      }
      return false;
    }
    if (pwaState.dictCaching) return false;
    pwaState.dictCaching = true;
    pwaState.dictProgressDone = 0;
    pwaState.dictProgressTotal = pwaState.dictTotal || 30;
    pwaState.dictLastFailed = 0;
    refreshPwaModalSectionUi();

    const sent = await postSwMessage({ type: 'CACHE_ALL_DICT', silent: false, mode: 'incremental' });
    if (!sent) {
      pwaState.dictCaching = false;
      refreshPwaModalSectionUi();
      if (typeof showToast === 'function') showToast('离线服务尚未激活，请刷新页面后重试');
      return false;
    }
    return true;
  }

  // =========================================================================
  // V26.2 Speaking Audio Direct LAN Upload & List API (/api/speaking/recordings)
  // =========================================================================
  async function uploadSpeakingRecordingToLan(blob, meta) {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || typeof fetch !== 'function' || !lanSyncState.online) {
      return { ok: false, offline: true, staticWeb: Boolean(lanSyncState.staticWeb) };
    }
    if (lanSyncState.status === 'auth_required' || (lanSyncState.authRequired && !lanSyncState.authenticated)) {
      return { ok: false, unauthorized: true, authRequired: true };
    }
    if (!blob) {
      return { ok: false, error: 'empty-blob' };
    }
    const m = (meta && typeof meta === 'object') ? meta : {};
    const rawMime = String(m.mimeType || (blob && blob.type) || '').trim().toLowerCase();
    let ext = String(m.ext || '').trim().toLowerCase().replace(/^\.+/, '');
    if (!ext) {
      if (rawMime.includes('wav')) ext = 'wav';
      else if (rawMime.includes('mp4') || rawMime.includes('m4a') || rawMime.includes('aac')) ext = 'm4a';
      else if (rawMime.includes('webm')) ext = 'webm';
      else if (rawMime.includes('mpeg') || rawMime.includes('mp3')) ext = 'mp3';
      else ext = 'wav';
    }
    const contentType = rawMime || (ext === 'm4a' ? 'audio/mp4' : (ext === 'webm' ? 'audio/webm' : 'audio/wav'));
    const cleanParam = val => String(val || '').replace(/[\\/]+/g, '_').replace(/\.\./g, '').trim();
    const qs = new URLSearchParams();
    if (m.noteId) qs.set('noteId', cleanParam(m.noteId));
    if (m.slotKey) qs.set('slotKey', cleanParam(m.slotKey));
    if (m.scope) qs.set('scope', cleanParam(m.scope));
    if (m.topicId) qs.set('topicId', cleanParam(m.topicId));
    if (m.word) qs.set('word', cleanParam(m.word).slice(0, 64));
    qs.set('ts', String(m.ts || getNowIso()));
    qs.set('ext', ext);

    try {
      const resp = await fetch(`/api/speaking/recordings?${qs.toString()}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders({
          'Content-Type': contentType,
          'X-Requested-With': 'XMLHttpRequest'
        }),
        body: blob
      });
      if (resp.status === 401 || resp.status === 429) {
        let retryAfter = 0;
        if (resp.status === 429) {
          try {
            const errJson = await resp.json();
            retryAfter = Number(errJson && errJson.retryAfter) || 0;
          } catch (_e) {}
        }
        markLanAuthRequired({ silentAuthPrompt: Boolean(m.silentAuthPrompt), retryAfter });
        return { ok: false, unauthorized: true, authRequired: true, rateLimited: resp.status === 429 };
      }
      let data = null;
      try { data = await resp.json(); } catch (_e) { data = null; }
      if (!resp.ok || !data || !data.ok) {
        return {
          ok: false,
          status: resp.status,
          error: String((data && data.error) || `HTTP ${resp.status}`)
        };
      }
      return {
        ok: true,
        filename: String(data.filename || ''),
        relPath: String(data.relPath || ''),
        playbackUrl: String(data.playbackUrl || ''),
        scope: String(data.scope || m.scope || ''),
        sizeBytes: Number(data.sizeBytes) || Number(blob && blob.size) || 0,
        savedAt: String(data.savedAt || getNowIso()),
        noteId: String(data.noteId || m.noteId || ''),
        slotKey: String(data.slotKey || m.slotKey || ''),
        ...(typeof data.echoCount === 'number' ? { echoCount: data.echoCount } : {}),
        ...(typeof data.echoMax === 'number' ? { echoMax: data.echoMax } : {}),
        ...(typeof data.prunedCount === 'number' ? { prunedCount: data.prunedCount } : {})
      };
    } catch (e) {
      return { ok: false, offline: true, error: String((e && e.message) || 'network-error') };
    }
  }

  // =========================================================================
  // V26.4 Dual-Engine Local LAN Speech Assessment (/api/speaking/assess)
  //       & Verbatim Offline ASR (/api/speaking/asr)
  // =========================================================================
  function isLocalSpeechAssessAvailable() {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || typeof fetch !== 'function' || !lanSyncState.online) {
      return false;
    }
    if (lanSyncState.status === 'auth_required' || (lanSyncState.authRequired && !lanSyncState.authenticated)) {
      return false;
    }
    return Boolean(lanSyncState.speechAssessConfigured);
  }

  async function _postLanSpeechAudio(endpoint, wavBlob, qs, timeoutMs, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (!o.force && !isLocalSpeechAssessAvailable()) {
      return { ok: false, unavailable: true, offline: !lanSyncState.online, error: 'speech_worker_not_configured' };
    }
    if (typeof fetch !== 'function' || !wavBlob) {
      return { ok: false, unavailable: true, error: !wavBlob ? 'empty-blob' : 'no-fetch' };
    }
    const contentType = String((wavBlob && wavBlob.type) || '').trim().toLowerCase() || 'audio/wav';
    const url = qs && qs.toString() ? `${endpoint}?${qs.toString()}` : endpoint;
    let ctrl = null;
    let timer = null;
    const effTimeout = Math.max(2000, Math.min(90000, Number(timeoutMs) || 32000));
    try {
      if (typeof AbortController === 'function') {
        ctrl = new AbortController();
        timer = setTimeout(() => { try { ctrl.abort(); } catch (_e) {} }, effTimeout);
      }
      const resp = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders({
          'Content-Type': contentType,
          'X-Requested-With': 'XMLHttpRequest'
        }),
        body: wavBlob,
        ...(ctrl ? { signal: ctrl.signal } : {})
      });
      if (timer) { clearTimeout(timer); timer = null; }
      if (resp.status === 401 || resp.status === 429) {
        markLanAuthRequired({ silentAuthPrompt: true });
        return { ok: false, unauthorized: true, authRequired: true, status: resp.status };
      }
      let data = null;
      try { data = await resp.json(); } catch (_e) { data = null; }
      if (resp.status === 503 || resp.status === 404 || resp.status === 405 || resp.status >= 500) {
        lanSyncState.speechAssessReady = false;
        return {
          ok: false,
          unavailable: true,
          status: resp.status,
          error: String((data && data.error) || 'speech_worker_unavailable'),
          detail: String((data && data.detail) || '')
        };
      }
      if (!resp.ok || !data || data.ok === false) {
        return {
          ok: false,
          status: resp.status,
          error: String((data && data.error) || `HTTP ${resp.status}`),
          detail: String((data && data.detail) || '')
        };
      }
      lanSyncState.speechAssessReady = true;
      lanSyncState.speechAssessError = '';
      return { ...data, ok: true };
    } catch (e) {
      if (timer) { clearTimeout(timer); timer = null; }
      const isAbort = Boolean(e && e.name === 'AbortError');
      return {
        ok: false,
        unavailable: true,
        timeout: isAbort,
        error: isAbort ? 'timeout' : String((e && e.message) || 'network-error')
      };
    }
  }

  async function assessSpeakingAudioViaLan(wavBlob, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const qs = new URLSearchParams();
    if (o.targetText) qs.set('targetText', String(o.targetText).trim());
    const accent = String(o.accent || (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB').trim();
    if (accent) qs.set('accent', accent);
    if (o.targetIpa) qs.set('targetIpa', String(o.targetIpa).trim());
    if (o.mode) qs.set('mode', String(o.mode).trim());
    return _postLanSpeechAudio('/api/speaking/assess', wavBlob, qs, o.timeoutMs || 32000, o);
  }

  async function transcribeSpeakingAudioViaLan(wavBlob, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const qs = new URLSearchParams();
    const accent = String(o.accent || (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB').trim();
    if (accent) qs.set('accent', accent);
    qs.set('preserveDisfluencies', o.preserveDisfluencies === false ? '0' : '1');
    if (o.prompt) qs.set('prompt', String(o.prompt).trim().slice(0, 400));
    if (Array.isArray(o.targetPhrases) && o.targetPhrases.length) {
      const cleaned = o.targetPhrases
        .map(p => (typeof p === 'string' ? p : (p && (p.w || p.phrase))))
        .map(s => String(s || '').trim())
        .filter(Boolean)
        .slice(0, 100);
      if (cleaned.length) {
        qs.set('targetPhrases', JSON.stringify(cleaned));
      }
    }
    return _postLanSpeechAudio('/api/speaking/asr', wavBlob, qs, o.timeoutMs || 62000, o);
  }

  if (typeof window !== 'undefined') {
    window.uploadSpeakingRecordingToLan = uploadSpeakingRecordingToLan;
    window.isLocalSpeechAssessAvailable = isLocalSpeechAssessAvailable;
    window.assessSpeakingAudioViaLan = assessSpeakingAudioViaLan;
    window.transcribeSpeakingAudioViaLan = transcribeSpeakingAudioViaLan;
  }

  async function fetchLanSpeakingRecordings(opts) {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || typeof fetch !== 'function' || !lanSyncState.online) {
      return { ok: false, offline: true, staticWeb: Boolean(lanSyncState.staticWeb), recordings: [] };
    }
    if (lanSyncState.status === 'auth_required' || (lanSyncState.authRequired && !lanSyncState.authenticated)) {
      return { ok: false, unauthorized: true, authRequired: true, recordings: [] };
    }
    const o = (opts && typeof opts === 'object') ? opts : {};
    const cleanScope = String(o.scope || '').replace(/[\\/]+/g, '_').replace(/\.\./g, '').trim();
    const qs = new URLSearchParams();
    if (cleanScope) qs.set('scope', cleanScope);
    const url = qs.toString() ? `/api/speaking/recordings?${qs.toString()}` : '/api/speaking/recordings';
    try {
      const resp = await fetch(url, {
        method: 'GET',
        credentials: 'same-origin',
        headers: buildAuthHeaders(),
        cache: 'no-store'
      });
      if (resp.status === 401 || resp.status === 429) {
        markLanAuthRequired({ silentAuthPrompt: Boolean(o.silentAuthPrompt) });
        return { ok: false, unauthorized: true, authRequired: true, recordings: [] };
      }
      if (!resp.ok) {
        return { ok: false, status: resp.status, recordings: [] };
      }
      const data = await resp.json();
      if (!data || !data.ok) {
        return { ok: false, error: String((data && data.error) || 'invalid-response'), recordings: [] };
      }
      const list = Array.isArray(data.recordings)
        ? data.recordings
        : (Array.isArray(data.items) ? data.items : []);
      return { ok: true, recordings: list, scope: String(data.scope || cleanScope || '') };
    } catch (e) {
      return { ok: false, offline: true, recordings: [] };
    }
  }

  async function deleteLanSpeakingRecording(filename, opts) {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb || typeof fetch !== 'function' || !lanSyncState.online) {
      return { ok: false, offline: true, staticWeb: Boolean(lanSyncState.staticWeb) };
    }
    if (lanSyncState.status === 'auth_required' || (lanSyncState.authRequired && !lanSyncState.authenticated)) {
      return { ok: false, unauthorized: true, authRequired: true };
    }
    const o = (opts && typeof opts === 'object') ? opts : {};
    const rawFn = String(filename || '').trim();
    if (!rawFn || rawFn.includes('/') || rawFn.includes('\\') || rawFn.includes('..')) {
      return { ok: false, error: 'invalid-filename' };
    }
    const url = `/api/speaking/recordings/echo/${encodeURIComponent(rawFn)}`;
    try {
      const resp = await fetch(url, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: buildAuthHeaders({
          'X-Requested-With': 'XMLHttpRequest'
        })
      });
      if (resp.status === 401 || resp.status === 429) {
        let retryAfter = 0;
        if (resp.status === 429) {
          try {
            const errJson = await resp.json();
            retryAfter = Number(errJson && errJson.retryAfter) || 0;
          } catch (_e) {}
        }
        markLanAuthRequired({ silentAuthPrompt: Boolean(o.silentAuthPrompt), retryAfter });
        return { ok: false, unauthorized: true, authRequired: true, rateLimited: resp.status === 429 };
      }
      let data = null;
      try { data = await resp.json(); } catch (_e) { data = null; }
      if (!resp.ok || !data || !data.ok) {
        return {
          ok: false,
          status: resp.status,
          error: String((data && data.error) || `HTTP ${resp.status}`)
        };
      }
      return {
        ok: true,
        deleted: String(data.deleted || rawFn),
        ...(typeof data.remainingCount === 'number' ? { remainingCount: data.remainingCount } : {})
      };
    } catch (e) {
      return { ok: false, offline: true, error: String((e && e.message) || 'network-error') };
    }
  }

  function _splitSpeakingPreCacheSentences(text) {
    const clean = (typeof stripRich === 'function' ? stripRich(String(text || '')) : String(text || ''))
      .replace(/\//g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return [];
    const protectedStr = clean
      .replace(/(\d)\.(\d)/g, '$1\u0000$2')
      .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|e\.g|i\.e|etc|a\.m|p\.m|U\.S\.A|U\.S|U\.K)\./gi, m => m.replace(/\./g, '\u0000'));
    const parts = protectedStr.match(/[^.!?]+(?:[.!?]+["'\u201d\u2019)\]]*)?/g) || [protectedStr];
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const s = parts[i].replace(/\u0000/g, '.').trim();
      if (s && /[A-Za-z]/.test(s)) out.push(s);
    }
    return out;
  }

  function collectCurrentStageAudioUrls(accentCode) {
    if (typeof findAutoAudioEntry !== 'function') return { urls: [], stageLabel: 'T1', speakingClipCount: 0 };
    const acc = accentCode || (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB');
    const data = typeof getMergedData === 'function' ? getMergedData() : null;
    if (!data) return { urls: [], stageLabel: 'T1', speakingClipCount: 0 };

    let activeTier = 'T1';
    try {
      if (typeof computeAdaptivePacingSnapshot === 'function') {
        const snap = computeAdaptivePacingSnapshot(data);
        const rm = snap && snap.roadmap;
        if (rm) {
          const activeNode = rm.activeStageNode;
          const stages = Array.isArray(rm.stages) ? rm.stages : [];
          const calIdx = Number(rm.calendarStageIdx) || 1;
          const stg = (activeNode && activeNode.tier && /^T[1234]$/i.test(String(activeNode.tier)))
            ? activeNode
            : (stages.find(s => s && s.stageIdx === calIdx) ||
               stages[Math.max(0, Math.min(stages.length - 1, calIdx - 1))] ||
               null);
          if (stg && stg.tier && /^T[1234]$/i.test(String(stg.tier))) {
            activeTier = String(stg.tier).toUpperCase();
          }
        }
      }
    } catch (e) {}

    const seen = new Set();
    const urls = [];
    const pushText = (txt) => {
      if (!txt) return false;
      const hit = findAutoAudioEntry(txt, acc, { allowCrossAccentFallback: true });
      if (!hit || !hit.url) return false;
      const normUrl = hit.url.startsWith('/') ? hit.url : ('/' + hit.url.replace(/^\.?\//, ''));
      if (!seen.has(normUrl)) {
        seen.add(normUrl);
        urls.push(normUrl);
        return true;
      }
      return false;
    };

    // 1. All packs in current active tier (default T1, ~1,545 words)
    (data.packs || []).forEach(pk => {
      const pkTier = String((pk && pk.tier) || '').toUpperCase();
      (pk && pk.items || []).forEach(it => {
        const t = String((it && it.t) || pkTier || '').toUpperCase();
        if (t === activeTier && it && it.w) pushText(it.w);
      });
    });

    // 2. Due / recently active SRS words so review queue works 100% offline too
    const srsMap = (data.meta && data.meta.srs) || {};
    Object.keys(srsMap).forEach(k => {
      const idx = k.indexOf(':', 2);
      if (k.startsWith('w:') && idx > 2) pushText(k.slice(idx + 1));
    });

    // 3. Selective Active + Next 10 Speaking Topics (questions, shadow sentences & idioms),
    //    deduped against autoAudioStore and safely capped at MAX_SPEAKING_PRECACHE_CLIPS (~600 clips / ~18 MB)
    let speakingClipCount = 0;
    const pushSpeakingText = (txt) => {
      if (speakingClipCount >= MAX_SPEAKING_PRECACHE_CLIPS || !txt) return;
      if (pushText(txt)) speakingClipCount++;
    };
    const pushSpeakingParagraph = (txt) => {
      if (speakingClipCount >= MAX_SPEAKING_PRECACHE_CLIPS || !txt) return;
      pushSpeakingText(txt);
      const sents = _splitSpeakingPreCacheSentences(txt);
      for (let i = 0; i < sents.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; i++) {
        pushSpeakingText(sents[i]);
      }
    };

    try {
      const userSpNotes = (Array.isArray(data.notes) ? data.notes : []).filter(n => n && n.module === 'speaking');
      const starterSpCards = (typeof SPEAKING_STARTER_CARDS !== 'undefined' && Array.isArray(SPEAKING_STARTER_CARDS))
        ? SPEAKING_STARTER_CARDS
        : [];
      const topicPool = userSpNotes.length >= 11
        ? userSpNotes
        : [...userSpNotes, ...starterSpCards];

      if (topicPool.length > 0) {
        let startIdx = 0;
        if (typeof trainerState !== 'undefined' && trainerState && trainerState.speaking && typeof trainerState.speaking.cardIdx === 'number') {
          startIdx = Math.max(0, Math.min(topicPool.length - 1, Math.floor(trainerState.speaking.cardIdx)));
        }
        const selectedTopics = [];
        const takeCount = Math.min(11, topicPool.length);
        for (let offset = 0; offset < takeCount; offset++) {
          selectedTopics.push(topicPool[(startIdx + offset) % topicPool.length]);
        }
        for (let ti = 0; ti < selectedTopics.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; ti++) {
          const item = selectedTopics[ti];
          if (!item || typeof item !== 'object') continue;
          const sc = (item.speakingCard && typeof item.speakingCard === 'object') ? item.speakingCard : item;
          if (sc.cueCardTitle) pushSpeakingText(sc.cueCardTitle);
          if (Array.isArray(sc.questions)) {
            for (let qi = 0; qi < sc.questions.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; qi++) {
              if (typeof sc.questions[qi] === 'string') pushSpeakingText(sc.questions[qi]);
            }
          }
          if (Array.isArray(sc.idioms)) {
            for (let ii = 0; ii < sc.idioms.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; ii++) {
              const idm = sc.idioms[ii];
              if (typeof idm === 'string') {
                pushSpeakingText(idm);
              } else if (idm && typeof idm === 'object') {
                if (idm.phrase || idm.w) pushSpeakingText(idm.phrase || idm.w);
                if (idm.example) pushSpeakingText(idm.example);
              }
            }
          }
          if (Array.isArray(sc.shadowScripts)) {
            for (let si = 0; si < sc.shadowScripts.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; si++) {
              const sh = sc.shadowScripts[si];
              if (!sh || typeof sh !== 'object') continue;
              if (Array.isArray(sh.stances)) {
                for (let stI = 0; stI < sh.stances.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; stI++) {
                  const st = sh.stances[stI];
                  if (!st || typeof st !== 'object') continue;
                  let stTxt = String(st.text || '').trim();
                  if (!stTxt && st.marked) {
                    stTxt = typeof deriveShadowText === 'function'
                      ? deriveShadowText(st.marked)
                      : String(st.marked).replace(/\s*\/\s*/g, ' ').replace(/\s+/g, ' ').trim();
                  }
                  if (stTxt) pushSpeakingParagraph(stTxt);
                }
              }
              if (sh.en) pushSpeakingParagraph(sh.en);
            }
          }
          if (Array.isArray(sc.versions)) {
            for (let vi = 0; vi < sc.versions.length && speakingClipCount < MAX_SPEAKING_PRECACHE_CLIPS; vi++) {
              const ver = sc.versions[vi];
              if (ver && typeof ver === 'object' && ver.text) pushSpeakingParagraph(ver.text);
            }
          }
        }
      }
    } catch (_spErr) {}

    return { urls, stageLabel: activeTier, speakingClipCount };
  }

  async function triggerPreCacheStageAudio() {
    if (!isSecurePwaContext() || lanSyncState.staticWeb || !pwaState.swActive) {
      if (typeof showToast === 'function') {
        showToast('请先在电脑端选模式 [3] 开启 HTTPS + PWA 离线模式后再预缓存语音到手机');
      }
      return false;
    }
    if (pwaState.audioCaching) return false;
    if (typeof autoAudioStore !== 'undefined' && autoAudioStore && autoAudioStore.failed) {
      const resetAudioFn = typeof resetAutoAudioManifestLoad === 'function'
        ? resetAutoAudioManifestLoad
        : (typeof window !== 'undefined' && typeof window.resetAutoAudioManifestLoad === 'function' ? window.resetAutoAudioManifestLoad : null);
      if (resetAudioFn) {
        try { resetAudioFn(); } catch (_e) {}
      }
    }
    if (typeof ensureOfflineAudioManifestLoaded === 'function') {
      try { await ensureOfflineAudioManifestLoaded(); } catch (_e) {}
    } else if (typeof ensureAutoAudioManifestLoaded === 'function') {
      try { await ensureAutoAudioManifestLoaded(); } catch (_e) {}
    }
    const acc = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
    const picked = collectCurrentStageAudioUrls(acc);
    if (!picked.urls.length) {
      if (typeof showToast === 'function') showToast('未检测到可用的电脑端离线语音包（audio/manifest.js）');
      return false;
    }
    pwaState.audioCaching = true;
    pwaState.audioStageLabel = picked.stageLabel;
    pwaState.audioStageTotal = picked.urls.length;
    pwaState.audioProgressDone = 0;
    pwaState.audioProgressTotal = picked.urls.length;
    pwaState.audioLastFailed = 0;
    refreshPwaModalSectionUi();

    const sent = await postSwMessage({ type: 'CACHE_AUDIO_URLS', urls: picked.urls });
    if (!sent) {
      pwaState.audioCaching = false;
      refreshPwaModalSectionUi();
      if (typeof showToast === 'function') showToast('离线服务尚未激活，请刷新页面后重试');
      return false;
    }
    return true;
  }

  async function triggerPreCacheAllPapers() {
    if (!isSecurePwaContext() || lanSyncState.staticWeb || !pwaState.swActive) {
      if (typeof showToast === 'function') {
        showToast('请先在电脑端选模式 [3] 开启 HTTPS + PWA 离线模式后再预缓存剑雅真卷文本');
      }
      return false;
    }
    if (pwaState.papersCaching) return false;
    pwaState.papersCaching = true;
    pwaState.papersProgressDone = 0;
    pwaState.papersProgressTotal = pwaState.papersTotal || 1;
    pwaState.papersLastFailed = 0;
    refreshPwaModalSectionUi();

    const sent = await postSwMessage({ type: 'CACHE_ALL_PAPERS', silent: false, mode: 'incremental' });
    if (!sent) {
      pwaState.papersCaching = false;
      refreshPwaModalSectionUi();
      if (typeof showToast === 'function') showToast('离线服务尚未激活，请刷新页面后重试');
      return false;
    }
    return true;
  }

  let _pwaUpdateBannerBound = false;
  let _pwaPendingUpdateCheck = false;
  let _pwaDeferredMismatchCheck = false;
  let _pwaDeferredMismatchTimer = null;
  let _pwaUpdateDismissedHash = '';
  let _pwaLastUpdateSwHash = '';
  let _pwaUpdateBannerAutoShown = false;
  const _pwaWatchedWorkers = typeof WeakSet === 'function' ? new WeakSet() : null;

  function _normalizePwaCodeHash(val) {
    return String(val || '').trim().toLowerCase();
  }

  function _getPwaDismissKey(swHash) {
    return _normalizePwaCodeHash(swHash) || '__legacy__';
  }

  function _isPwaUpdateDismissed(swHash) {
    if (!_pwaUpdateDismissedHash) return false;
    return _pwaUpdateDismissedHash === _getPwaDismissKey(swHash);
  }

  function _clearDeferredMismatchTimer() {
    if (_pwaDeferredMismatchTimer !== null) {
      try { clearTimeout(_pwaDeferredMismatchTimer); } catch (_e) {}
      _pwaDeferredMismatchTimer = null;
    }
  }

  function getCurrentPageCodeHash() {
    try {
      if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return '';
      const metaEl = document.querySelector('meta[name="ielts-folio-code-hash"]');
      if (!metaEl) return '';
      const attrVal = typeof metaEl.getAttribute === 'function' ? metaEl.getAttribute('content') : null;
      const raw = (attrVal !== null && attrVal !== undefined && String(attrVal).trim() !== '')
        ? attrVal
        : (metaEl.content || '');
      return _normalizePwaCodeHash(raw);
    } catch (_e) {
      return '';
    }
  }

  function shouldShowPwaUpdateBanner(swMeta) {
    const pageHash = getCurrentPageCodeHash();
    const swHash = _normalizePwaCodeHash(swMeta && swMeta.appCodeHash);
    if (pageHash && swHash) {
      return pageHash !== swHash;
    }
    if (!pageHash && swHash) {
      return true;
    }
    return true;
  }

  function _hideAutoShownPwaUpdateBanner() {
    if (!_pwaUpdateBannerAutoShown) return;
    _pwaUpdateBannerAutoShown = false;
    pwaState.updateReady = false;
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('pwa-update-banner');
    if (banner) {
      banner.style.display = 'none';
      if (banner.classList && typeof banner.classList.remove === 'function') {
        banner.classList.remove('show');
      }
    }
  }

  function _autoShowPwaUpdateBanner(swHash) {
    const normHash = _normalizePwaCodeHash(swHash);
    if (_isPwaUpdateDismissed(normHash)) return false;
    const dismissKey = _getPwaDismissKey(normHash);
    const shown = showPwaUpdateBanner();
    _pwaLastUpdateSwHash = dismissKey;
    _pwaUpdateBannerAutoShown = true;
    return shown;
  }

  function _applySwVersionInfoForBanner(meta, opts) {
    const m = (meta && typeof meta === 'object') ? meta : {};
    const o = (opts && typeof opts === 'object') ? opts : {};
    const swHash = _normalizePwaCodeHash(m.appCodeHash);
    if (swHash) {
      pwaState.swAppCodeHash = swHash;
    }
    if (typeof m.appFingerprint === 'string' && m.appFingerprint) {
      pwaState.appFingerprint = m.appFingerprint;
    }
    if (typeof m.swSchemaVersion === 'string' && m.swSchemaVersion) {
      pwaState.swSchemaVersion = m.swSchemaVersion;
    }
    const hadPendingCheck = _pwaPendingUpdateCheck;
    _pwaPendingUpdateCheck = false;

    const pageHash = getCurrentPageCodeHash();
    if (pageHash && swHash && pageHash === swHash) {
      _pwaDeferredMismatchCheck = false;
      _clearDeferredMismatchTimer();
      if (_pwaUpdateBannerAutoShown) {
        _hideAutoShownPwaUpdateBanner();
      }
      return false;
    }
    if (!shouldShowPwaUpdateBanner({ appCodeHash: swHash })) {
      return false;
    }
    if (_isPwaUpdateDismissed(swHash)) {
      return false;
    }
    if (o.fromBroadcast && !hadPendingCheck && pageHash && swHash) {
      const reg = pwaState.swRegistration;
      if (_pwaRegisterInFlight || (reg && (reg.installing || reg.waiting))) {
        _pwaDeferredMismatchCheck = true;
        return false;
      }
    }
    _pwaDeferredMismatchCheck = false;
    _clearDeferredMismatchTimer();
    return _autoShowPwaUpdateBanner(swHash);
  }

  function _flushDeferredMismatchCheck() {
    _clearDeferredMismatchTimer();
    if (!_pwaDeferredMismatchCheck) return false;
    const reg = pwaState.swRegistration;
    if (_pwaRegisterInFlight || (reg && (reg.installing || reg.waiting))) {
      return false;
    }
    _pwaDeferredMismatchCheck = false;
    const swHash = _normalizePwaCodeHash(pwaState.swAppCodeHash);
    const pageHash = getCurrentPageCodeHash();
    if (pageHash && swHash && pageHash === swHash) {
      if (_pwaUpdateBannerAutoShown) _hideAutoShownPwaUpdateBanner();
      return false;
    }
    if (swHash && pageHash !== swHash && pwaState.swActive && !_isPwaUpdateDismissed(swHash)) {
      return _autoShowPwaUpdateBanner(swHash);
    }
    return false;
  }

  function verifyAndMaybeShowPwaUpdateBanner(targetWorker) {
    const swContainer = (typeof navigator !== 'undefined' && navigator.serviceWorker) ? navigator.serviceWorker : null;
    const worker = (targetWorker && typeof targetWorker.postMessage === 'function')
      ? targetWorker
      : ((swContainer && swContainer.controller && typeof swContainer.controller.postMessage === 'function')
          ? swContainer.controller
          : null);

    if (!worker) {
      _pwaPendingUpdateCheck = true;
      requestPwaCacheStatus();
      return Promise.resolve(false);
    }

    if (typeof MessageChannel !== 'function') {
      _pwaPendingUpdateCheck = true;
      try { worker.postMessage({ type: 'GET_SW_VERSION' }); } catch (_e) {}
      requestPwaCacheStatus();
      return Promise.resolve(false);
    }

    return new Promise(resolve => {
      let settled = false;
      let timer = null;
      let channel = null;

      const cleanup = () => {
        if (timer !== null) {
          try { clearTimeout(timer); } catch (_e) {}
          timer = null;
        }
        if (channel) {
          try { if (channel.port1) channel.port1.onmessage = null; } catch (_e) {}
          try { if (channel.port1 && typeof channel.port1.close === 'function') channel.port1.close(); } catch (_e) {}
          channel = null;
        }
      };

      const fallbackToCacheStatus = () => {
        if (settled) return;
        settled = true;
        cleanup();
        _pwaPendingUpdateCheck = true;
        requestPwaCacheStatus();
        resolve(false);
      };

      try {
        channel = new MessageChannel();
        const port1 = channel.port1;
        const port2 = channel.port2;
        if (!port1 || !port2) {
          fallbackToCacheStatus();
          return;
        }
        port1.onmessage = (ev) => {
          if (settled) return;
          settled = true;
          cleanup();
          const meta = (ev && ev.data && typeof ev.data === 'object') ? ev.data : {};
          const shown = _applySwVersionInfoForBanner(meta);
          resolve(shown);
        };
        if (typeof port1.start === 'function') {
          try { port1.start(); } catch (_e) {}
        }
        if (typeof setTimeout === 'function') {
          timer = setTimeout(fallbackToCacheStatus, 1200);
        }
        worker.postMessage({ type: 'GET_SW_VERSION' }, [port2]);
      } catch (_e) {
        fallbackToCacheStatus();
      }
    });
  }

  function showPwaUpdateBanner() {
    pwaState.updateReady = true;
    _pwaUpdateBannerAutoShown = false;
    _pwaLastUpdateSwHash = '';
    if (typeof document === 'undefined') return false;
    const banner = document.getElementById('pwa-update-banner');
    if (!banner) return false;
    banner.style.display = 'flex';
    banner.classList.add('show');
    if (!_pwaUpdateBannerBound) {
      _pwaUpdateBannerBound = true;
      const reloadBtn = document.getElementById('btn-pwa-reload') || banner.querySelector('[data-pwa-reload]');
      if (reloadBtn && typeof reloadBtn.addEventListener === 'function') {
        reloadBtn.addEventListener('click', () => {
          try { window.location.reload(); } catch (e) {}
        });
      }
      const dismissBtn = document.getElementById('btn-pwa-update-dismiss') || banner.querySelector('[data-pwa-dismiss]');
      if (dismissBtn && typeof dismissBtn.addEventListener === 'function') {
        dismissBtn.addEventListener('click', () => {
          banner.style.display = 'none';
          banner.classList.remove('show');
          _pwaUpdateBannerAutoShown = false;
          _pwaUpdateDismissedHash = _pwaLastUpdateSwHash || _getPwaDismissKey(pwaState.swAppCodeHash);
        });
      }
    }
    return true;
  }

  let _pwaSwEventsBound = false;
  let _pwaReadyHooked = false;
  let _pwaRegisterInFlight = false;
  let _pwaHadControllerAtBoot = false;
  let _pwaTrackedController = null;
  let _pwaFirstInstallWorker = null;
  let _pwaUpdateFoundBoundReg = null;

  function _bindSwRegistrationUpdates(reg) {
    if (!reg) return;
    pwaState.swRegistration = reg;
    pwaState.swRegistered = true;
    pwaState.swError = '';
    if ((reg && reg.active) || (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller)) {
      pwaState.swActive = true;
    }
    const watchUpdateWorker = worker => {
      if (!worker || worker === _pwaFirstInstallWorker || typeof worker.addEventListener !== 'function') return;
      if (_pwaWatchedWorkers && _pwaWatchedWorkers.has(worker)) return;
      if (_pwaWatchedWorkers) _pwaWatchedWorkers.add(worker);
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' || worker.state === 'activated') {
          verifyAndMaybeShowPwaUpdateBanner(worker);
        }
      });
      if (worker.state === 'installed' || worker.state === 'activated') {
        verifyAndMaybeShowPwaUpdateBanner(worker);
      }
    };
    if (!_pwaHadControllerAtBoot && !_pwaTrackedController && reg.installing) {
      _pwaFirstInstallWorker = reg.installing;
    }
    if (_pwaHadControllerAtBoot) {
      if (reg.waiting) {
        verifyAndMaybeShowPwaUpdateBanner(reg.waiting);
      }
      if (reg.installing) {
        watchUpdateWorker(reg.installing);
      }
    }
    if (typeof reg.addEventListener === 'function' && _pwaUpdateFoundBoundReg !== reg) {
      _pwaUpdateFoundBoundReg = reg;
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        const isRealUpdate = Boolean(_pwaHadControllerAtBoot || _pwaTrackedController);
        if (!isRealUpdate) {
          _pwaFirstInstallWorker = newWorker;
          return;
        }
        watchUpdateWorker(newWorker);
      });
    }
  }

  function initPwaClient() {
    if (!isNetworkOriginAvailable() || lanSyncState.staticWeb) return;

    injectDynamicManifestLink();
    pwaState.secureContext = isSecurePwaContext();
    pwaState.supported = Boolean(
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.register === 'function'
    );
    refreshPwaModalSectionUi();

    if (!pwaState.secureContext || !pwaState.supported) return;

    requestPwaStoragePersist();

    try {
      const curController = navigator.serviceWorker.controller || null;
      if (curController) {
        pwaState.swActive = true;
      }

      if (!_pwaSwEventsBound) {
        _pwaSwEventsBound = true;
        _pwaHadControllerAtBoot = Boolean(curController);
        _pwaTrackedController = curController;

        if (typeof navigator.serviceWorker.addEventListener === 'function') {
          navigator.serviceWorker.addEventListener('message', handleSwMessage);
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            const curCtrl = navigator.serviceWorker.controller;
            if (curCtrl) pwaState.swActive = true;
            requestPwaCacheStatus();
            // Ignore the very first clients.claim() on a fresh profile with no prior controller
            if (!_pwaHadControllerAtBoot && !_pwaTrackedController) {
              _pwaTrackedController = curCtrl || { _initialClaimed: true };
              return;
            }
            if (!curCtrl || curCtrl !== _pwaTrackedController) {
              _pwaTrackedController = curCtrl || _pwaTrackedController;
              verifyAndMaybeShowPwaUpdateBanner(curCtrl);
            }
          });
        }
        if (curController) {
          refreshPwaModalSectionUi();
          requestPwaCacheStatus();
        }
      }

      if (!pwaState.swRegistration && !_pwaRegisterInFlight) {
        _pwaRegisterInFlight = true;
        navigator.serviceWorker.register('/sw.js').then(reg => {
          _pwaRegisterInFlight = false;
          _bindSwRegistrationUpdates(reg);
          refreshPwaModalSectionUi();
          if (pwaState.swActive) {
            requestPwaCacheStatus();
          }
          _flushDeferredMismatchCheck();
        }).catch(err => {
          _pwaRegisterInFlight = false;
          if (!navigator.serviceWorker.controller) {
            pwaState.swError = (err && err.message) ? String(err.message) : '注册失败';
          }
          refreshPwaModalSectionUi();
          _flushDeferredMismatchCheck();
        });
      }

      if (!_pwaReadyHooked && navigator.serviceWorker.ready && typeof navigator.serviceWorker.ready.then === 'function') {
        _pwaReadyHooked = true;
        navigator.serviceWorker.ready.then(reg => {
          if (
            reg &&
            !pwaState.swRegistration &&
            typeof reg.addEventListener === 'function' &&
            typeof reg.update === 'function'
          ) {
            _bindSwRegistrationUpdates(reg);
          } else {
            if (reg && reg.active) pwaState.swRegistered = true;
            pwaState.swActive = Boolean((reg && reg.active) || navigator.serviceWorker.controller);
          }
          refreshPwaModalSectionUi();
          if (pwaState.swActive) {
            requestPwaCacheStatus();
          }
        }).catch(() => {});
      }
    } catch (e) {
      _pwaRegisterInFlight = false;
      if (!(typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller)) {
        pwaState.swError = (e && e.message) ? String(e.message) : '初始化异常';
      }
      refreshPwaModalSectionUi();
    }
  }

  let _lanSyncInited = false;
  function initLanSyncClient() {
    if (_lanSyncInited) return;
    _lanSyncInited = true;

    if (!isNetworkOriginAvailable()) {
      stopLanReconnectProbe();
      lanSyncState.online = false;
      lanSyncState.status = 'local';
      refreshLanSyncPillUi();
      return;
    }

    // Track user manual toggle of advanced rebuild details so we don't override their choice
    if (typeof document !== 'undefined') {
      const advDetails = document.getElementById('lan-advanced-details');
      if (advDetails && typeof advDetails.addEventListener === 'function') {
        advDetails.addEventListener('toggle', () => {
          advDetails.dataset.userToggled = '1';
        });
      }
    }

    // Detect unsynced local meaningful edits left over from an offline PWA session
    const bootStats = getLocalSyncStats();
    const lastSyncedLme = getLastSyncedMeaningfulAt();
    if (
      bootStats.lastMeaningfulEditAt &&
      (!lastSyncedLme || Date.parse(bootStats.lastMeaningfulEditAt) > Date.parse(lastSyncedLme))
    ) {
      lanSyncState.hasUnsyncedLocal = true;
    }

    // Detect unsynced local notes/knowledge/customWords/tombstones left over after PWA cold restart
    const bootContentSig = computeLocalContentFingerprint();
    const persistedContentSig = getLastSyncedContentSig();
    if (persistedContentSig) {
      lanSyncState.lastContentSig = persistedContentSig;
      if (bootContentSig !== persistedContentSig) {
        lanSyncState.pendingContentSync = true;
        lanSyncState.hasUnsyncedLocal = true;
      }
    } else if (hasLocalContentMutations()) {
      lanSyncState.lastContentSig = '';
      lanSyncState.pendingContentSync = true;
      lanSyncState.hasUnsyncedLocal = true;
    } else {
      lanSyncState.lastContentSig = bootContentSig;
    }

    refreshLanSyncPillUi();

    const handleAppResumeTrigger = (triggerName, opts) => {
      if (!isNetworkOriginAvailable() || lanSyncState.staticWeb) return;
      if (!isDocumentVisible()) {
        stopLanReconnectProbe();
        stopLanLivePoll();
        cancelLanWakeRetry();
        return;
      }
      const isWakeTrigger = (triggerName === 'visibilitychange' || triggerName === 'pageshow' || triggerName === 'focus');
      const disconnected = !lanSyncState.online || lanSyncState.status === 'offline' || lanSyncState.status === 'local';
      if (disconnected) {
        probeAndReconnectLanServer({ silent: !(opts && opts.loud), trigger: triggerName, wakeUpRetry: isWakeTrigger }).then(res => {
          if (!res || (!res.ok && !res.staticWeb && !res.unauthorized && !res.debounced && !res.busy)) {
            startLanReconnectProbe();
          }
        });
      } else if (lanSyncState.online && lanSyncState.authenticated && lanSyncState.status !== 'auth_required') {
        startLanLivePoll();
        const now = Date.now();
        if (_lastResumePullAt > 0 && (now - _lastResumePullAt) < RECONNECT_DEBOUNCE_MS) return;
        _lastResumePullAt = now;
        pullServerState({ silentAuthPrompt: true, wakeUpRetry: isWakeTrigger, pushAfterWake: true }).then(res => {
          if (
            res && res.ok &&
            lanSyncState.online &&
            lanSyncState.authenticated &&
            lanSyncState.status !== 'auth_required' &&
            (lanSyncState.hasUnsyncedLocal || lanSyncState.pendingContentSync || hasAnyDirtyTrackedChanges())
          ) {
            pushServerSync({
              includeContent: Boolean(lanSyncState.pendingContentSync || hasUnsyncedLocalContent()),
              silentAuthPrompt: true
            });
          }
        });
      } else if (
        lanSyncState.status === 'auth_required' &&
        (triggerName === 'online' || triggerName === 'visibilitychange' || triggerName === 'pageshow')
      ) {
        probeAndReconnectLanServer({ silent: true, trigger: triggerName, wakeUpRetry: isWakeTrigger });
      }
    };

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (lanSyncState.staticWeb) return;
        if (isDocumentVisible()) {
          handleAppResumeTrigger('visibilitychange');
        } else {
          stopLanReconnectProbe();
          stopLanLivePoll();
          cancelLanWakeRetry();
          // iOS Safari frequently skips pagehide on lock-screen / app switch — flush immediately on hidden!
          flushLanSyncOnPageHide();
        }
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pageshow', () => {
        handleAppResumeTrigger('pageshow');
      });
      window.addEventListener('focus', () => {
        handleAppResumeTrigger('focus');
      });
      window.addEventListener('online', () => {
        if (lanSyncState.staticWeb) return;
        _lastReconnectAttemptAt = 0;
        handleAppResumeTrigger('online', { loud: true });
      });
      window.addEventListener('offline', () => {
        if (lanSyncState.staticWeb) return;
        cancelLanWakeRetry();
        markLanServerOffline();
      });
      window.addEventListener('pagehide', () => {
        stopLanReconnectProbe();
        stopLanLivePoll();
        cancelLanWakeRetry();
        flushLanSyncOnPageHide();
      });
    }

    // If a Service Worker controller is already active (e.g. iPhone PWA cold boot offline),
    // initialize PWA listeners and query cache status immediately without blocking 5-7s behind probeLanServer().
    if (
      typeof navigator !== 'undefined' &&
      navigator.serviceWorker &&
      navigator.serviceWorker.controller
    ) {
      initPwaClient();
    }

    // Probe server first on fresh visits so static-web hosts (e.g. GitHub Pages) skip /sw.js, /manifest.webmanifest & /icon-180.png cleanly
    probeLanServer().then(() => {
      if (!lanSyncState.staticWeb) {
        initPwaClient();
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.isLeechSrsEntry = isLeechSrsEntry;
    window.classifyTypoPatterns = classifyTypoPatterns;
    window.computeEbbinghausFuzzDays = computeEbbinghausFuzzDays;
    window.getDailyReviewCap = getDailyReviewCap;
    window.getReviewedTodayForMod = getReviewedTodayForMod;
    window.getAheadReviewedTodayForMod = getAheadReviewedTodayForMod;
    window.getEffectiveDayModCap = getEffectiveDayModCap;
    window.getDailyReviewPartition = getDailyReviewPartition;
    window.getReviewAheadSummary = getReviewAheadSummary;
    window.inspectUpcomingReviewPeaks = inspectUpcomingReviewPeaks;
    window.smoothUpcomingSrsBacklog = smoothUpcomingSrsBacklog;
    window.hasSmoothUndoSnapshot = hasSmoothUndoSnapshot;
    window.getSmoothUndoMeta = getSmoothUndoMeta;
    window.undoSmoothUpcomingSrsBacklog = undoSmoothUpcomingSrsBacklog;
    window.inspectOverDeferredL3Srs = inspectOverDeferredL3Srs;
    window.pullBackOverDeferredL3Srs = pullBackOverDeferredL3Srs;
    window.applyOffDayDueShift = applyOffDayDueShift;
    window.getLocalSyncStats = getLocalSyncStats;
    window.initLanSyncClient = initLanSyncClient;
    window.initPwaClient = initPwaClient;
    window.bidirectionalSyncNow = bidirectionalSyncNow;
    window.probeAndReconnectLanServer = probeAndReconnectLanServer;
    window.reconnectAndBidirectionalSync = reconnectAndBidirectionalSync;
    window.startLanLivePoll = startLanLivePoll;
    window.stopLanLivePoll = stopLanLivePoll;
    window.uploadSpeakingRecordingToLan = uploadSpeakingRecordingToLan;
    window.fetchLanSpeakingRecordings = fetchLanSpeakingRecordings;
    window.deleteLanSpeakingRecording = deleteLanSpeakingRecording;
    if (typeof window.ensureOfflineAudioManifestLoaded !== 'function') {
      window.ensureOfflineAudioManifestLoaded = () => (
        typeof ensureAutoAudioManifestLoaded === 'function'
          ? ensureAutoAudioManifestLoaded()
          : Promise.resolve(false)
      );
    }
    window.triggerPreCacheAllDict = triggerPreCacheAllDict;
    window.triggerPreCacheAllPapers = triggerPreCacheAllPapers;
    window.requestPwaCacheStatus = requestPwaCacheStatus;
    window.__IELTS_PWA__ = {
      getState: () => ({ ...pwaState }),
      init: initPwaClient,
      showUpdateBanner: showPwaUpdateBanner,
      shouldShowUpdateBanner: shouldShowPwaUpdateBanner,
      getPageCodeHash: getCurrentPageCodeHash,
      verifyAndMaybeShowUpdateBanner: verifyAndMaybeShowPwaUpdateBanner,
      cacheAllDict: triggerPreCacheAllDict,
      cacheAllPapers: triggerPreCacheAllPapers,
      refreshAppCache: requestSwAppCacheRefresh,
      queryStatus: requestPwaCacheStatus,
      getOriginModeInfo: getPwaOriginModeInfo,
      clearFingerprints: clearPwaFingerprints,
      requestStoragePersist: requestPwaStoragePersist
    };
    window.__IELTS_LAN_SYNC__ = {
      getState: () => ({ ...lanSyncState }),
      getLocalStats: getLocalSyncStats,
      getDirtySrsKeys: () => Array.from(_dirtySrsKeys),
      getDirtyUiSyncKeys: () => Array.from(_dirtyUiSyncKeys),
      getDirtyMockIds: () => Array.from(_dirtyMockIds),
      getDirtyDraftKeys: () => Array.from(_dirtyDraftKeys),
      getMutationSeq: () => _mutationSeq,
      getReconnectProbeIntervalMs: () => RECONNECT_PROBE_INTERVAL_MS,
      utf8ByteLength,
      getLastSyncedContentSig,
      buildDeltaPayload: buildDeltaServerSyncPayload,
      buildContentDeltaPayload: buildContentDeltaServerSyncPayload,
      flushPageHide: flushLanSyncOnPageHide,
      startLivePoll: startLanLivePoll,
      stopLivePoll: stopLanLivePoll,
      uploadSpeakingRecording: uploadSpeakingRecordingToLan,
      fetchSpeakingRecordings: fetchLanSpeakingRecordings,
      deleteSpeakingRecording: deleteLanSpeakingRecording,
      probe: probeLanServer,
      probeAndReconnect: probeAndReconnectLanServer,
      pull: pullServerState,
      push: pushServerSync,
      syncNow: bidirectionalSyncNow,
      reconnect: reconnectAndBidirectionalSync,
      rebuild: triggerServerRebuild,
      verifyPairCode: verifyLanPairCode,
      openModal: openLanSyncModal,
      closeModal: closeLanSyncModal,
      resetDebounce: () => { _lastReconnectAttemptAt = 0; _lastResumePullAt = 0; }
    };
  }
