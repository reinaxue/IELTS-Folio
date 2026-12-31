  // =========================================================================
  // 4-Module Targeted Trainers (🎯 专项训练) V3 + V4 Checkpoint + V7 Drill Timer
  // =========================================================================
  const DRILL_TIMER_MODES = ['off', 'standard', 'sprint'];
  const drillTimer = {
    key: '',
    mod: '',
    budgetMs: 0,
    elapsedMs: 0,
    running: false,
    waitingAudio: false,
    audioStarted: false,
    audioBlocked: false,
    pausedByHidden: false,
    pausedByModal: false,
    pausedByReload: false,
    lastTickAt: 0,
    intervalId: null,
    audioFallbackId: null
  };

  const byId = id => document.getElementById(id);
  const onClickId = (id, fn) => { const el = byId(id); if (el) el.addEventListener('click', fn); };
  const _trIsApple = () => (typeof isApplePlatform === 'function' ? isApplePlatform() : false);
  const _trIsTouch = () => (typeof isTouchInputMode === 'function' ? isTouchInputMode() : false);
  const _trIsEscKey = e => (typeof isEscapeLikeKey === 'function'
    ? isEscapeLikeKey(e)
    : Boolean(e && (e.key === 'Escape' || (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '.' || e.code === 'Period')))));
  const _trFmtKbd = lbl => (typeof formatShortcutLabel === 'function' ? formatShortcutLabel(lbl) : String(lbl == null ? '' : lbl));
  const _trKbdHint = (lbl, opts) => {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (typeof kbdHintHtml === 'function') return kbdHintHtml(lbl, o);
    const formatted = _trFmtKbd(lbl);
    let prefix = typeof o.prefix === 'string' ? o.prefix : '';
    let suffix = typeof o.suffix === 'string' ? o.suffix : '';
    if (!o.prefix && !o.suffix) {
      if (o.paren) {
        prefix = (o.space ? ' ' : '') + '(';
        suffix = ')';
      } else if (o.space) {
        prefix = ' ';
      }
    }
    return `<span class="kbd-hint">${escapeHtml(prefix + formatted + suffix)}</span>`;
  };
  const _trFocusIfKbd = el => {
    if (!el) return false;
    if (typeof focusIfKbdMode === 'function') return focusIfKbdMode(el);
    if (_trIsTouch()) return false;
    focusNoScroll(el);
    return true;
  };
  const _trIsReviewSource = (mod, st) => {
    if (typeof isReviewSourceForModule === 'function') return isReviewSourceForModule(mod, st);
    const s = st || (typeof trainerState !== 'undefined' && trainerState ? trainerState[mod] : null);
    if (!s || typeof s !== 'object') return false;
    if (mod === 'speaking') {
      if (s.mode === 'studio') return s._phrasesSourceActual === 'due' || s.phraseSource === 'due';
      return s.flashSource === 'due';
    }
    return s.source === 'due' || s.source === 'customErrors';
  };
  const _wrapSrsKbdNum = lbl => String(lbl == null ? '' : lbl).replace(/^([123]\s+)/, '<span class="srs-kbd-num">$1</span>');
  const srsBtnsHtml = (attr, act, l1, l2, l3) => `<div class="srs-group srs-group-crisp"><button type="button" class="srs-btn srs-1 ${act === 1 ? 'active' : ''}" ${attr}="1">${_wrapSrsKbdNum(l1)}</button><button type="button" class="srs-btn srs-2 ${act === 2 ? 'active' : ''}" ${attr}="2">${_wrapSrsKbdNum(l2)}</button><button type="button" class="srs-btn srs-3 ${act === 3 ? 'active' : ''}" ${attr}="3">${_wrapSrsKbdNum(l3)}</button></div>`;
  const renderRetryBadgeHtml = (cur, verb) => cur._wrongRetry ? `<span class="kind-pill is-wrong-retry${(Number(cur._wrongOkCount) || 0) > 0 ? ' is-wrong-progress' : ''}">🔁 错词攻坚 · 需${verb} ${Math.max(1, (Number(cur._wrongTarget) || 2) - (Number(cur._wrongOkCount) || 0))} 次（${Number(cur._wrongOkCount) || 0}/${Number(cur._wrongTarget) || 2}）</span>` : (cur._fuzzyRetry ? `<span class="kind-pill is-fuzzy-retry">🔁 模糊词队尾复测${cur._fuzzyRetryNum > 1 ? ` · 第 ${cur._fuzzyRetryNum} 次` : ''}</span>` : '');
  const getCpPartId = cp => (cp && cp.activePart && cp.activePart.id) || (cp && cp.activePartId) || null;
  const findCurPack = (st, packs) => (st.source === 'pack' && st.packId) ? packs.find(p => p.id === st.packId) : null;
  const clearDtFallback = () => { if (drillTimer.audioFallbackId) { clearTimeout(drillTimer.audioFallbackId); drillTimer.audioFallbackId = null; } };
  const clearDtInterval = () => { if (drillTimer.intervalId) { clearInterval(drillTimer.intervalId); drillTimer.intervalId = null; } };
  const clearMatchTimer = st => { if (st.matchResetTimer) { clearTimeout(st.matchResetTimer); st.matchResetTimer = null; } };
  const cancelTts = () => {
    if (typeof stopAllAudio === 'function') { stopAllAudio(); return; }
    try { if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  };
  const packOptsHtml = (packs, selId, cpId) => packs.map(p => `<option value="${escapeHtml(p.id)}" ${selId === p.id ? 'selected' : ''}>${p.id === cpId ? '📍 ' : ''}${escapeHtml(p.tier)} · ${escapeHtml(p.part)} · ${escapeHtml(p.title)} (${p.items.length})</option>`).join('');
  const hasWrongItem = (st, cur) => st.roundWrongItems.some(it => String(it.w || '').toLowerCase() === String(cur.w || '').toLowerCase());
  const pushWrongItem = (st, cur) => { if (!Array.isArray(st.roundWrongItems)) st.roundWrongItems = []; if (!hasWrongItem(st, cur)) st.roundWrongItems.push(cleanRetryItem(cur)); };
  const consumePendingLobby = (st, opts) => { const wp = Boolean(st._pendingLobby); const keep = Boolean(wp || (opts && opts.preservePreview && st.previewOpen)); const isL = wp ? true : Boolean(st._isReadyLobby); st._pendingLobby = false; return { keep, isL }; };
  const applyInitLobby = (st, lob) => { st.previewOpen = lob.keep; st._isReadyLobby = lob.keep ? lob.isL : false; if (lob.keep) { st.exitConfirmOpen = false; stopDrillTimer(); } };
  const calcWrongOutcome = (cur, isOk, timedOut) => {
    const isWr = Boolean(cur._wrongRetry), curOk = Number(cur._wrongOkCount) || 0, target = Number(cur._wrongTarget) || 2;
    if (isWr) {
      if (isOk) { const nextOk = curOk + 1; return { isWr, curOk, target, wrongNextOk: nextOk, autoLv: nextOk < target ? 2 : (timedOut ? 2 : 3) }; }
      return { isWr, curOk, target, wrongNextOk: 0, autoLv: 1 };
    }
    return { isWr, curOk, target, wrongNextOk: isOk ? undefined : 0, autoLv: isOk ? (timedOut ? 2 : 3) : 1 };
  };
  const calcWrongManual = (cur, lv) => {
    const isWr = Boolean(cur._wrongRetry), curOk = Number(cur._wrongOkCount) || 0, target = Number(cur._wrongTarget) || 2;
    if (isWr) {
      if (lv === 3) { const nextOk = curOk + 1; return { isWr, curOk, target, wrongNextOk: nextOk, effLv: nextOk < target ? 2 : 3 }; }
      return { isWr, curOk, target, wrongNextOk: lv === 2 ? curOk : 0, effLv: lv };
    }
    return { isWr, curOk, target, wrongNextOk: lv === 1 ? 0 : undefined, effLv: lv };
  };
  const bindTrainerSourceSelects = (mod, data, srcId, pkId, initFn) => {
    const st = trainerState[mod], srcSel = byId(srcId), pkSel = byId(pkId);
    const updLock = (isSrc, freshData) => {
      const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(freshData, mod) : null;
      const cpId = getCpPartId(cp);
      st.manualSourceLock = isSrc ? !(st.source === 'pack' && cpId && st.packId === cpId) : Boolean(cpId && st.packId !== cpId);
    };
    if (srcSel) srcSel.addEventListener('change', () => {
      const fresh = getMergedData();
      const prevSrc = st.source;
      const nextSrc = srcSel.value;
      if (nextSrc !== 'due') st.dueAheadDays = 0;
      if (nextSrc !== 'due') st.dueAheadMode = 'combined';
      st.source = nextSrc;
      updLock(true, fresh);
      if (_trIsReviewSource(mod, st)) {
        st.previewOpen = false;
        st._isReadyLobby = false;
        st._pendingLobby = false;
        initFn(fresh, { preservePreview: false });
      } else {
        const wantLobby = nextSrc !== prevSrc && typeof shouldOpenReadyLobby === 'function' && shouldOpenReadyLobby();
        if (wantLobby) openTrainerReadyLobby(mod);
        initFn(fresh, { preservePreview: Boolean(st.previewOpen) });
        if (wantLobby) st._pendingLobby = false;
      }
      renderAll();
    });
    if (pkSel) pkSel.addEventListener('change', () => {
      const fresh = getMergedData();
      const prevPk = st.packId;
      const nextPk = pkSel.value;
      st.packId = nextPk;
      updLock(false, fresh);
      if (_trIsReviewSource(mod, st)) {
        st.previewOpen = false;
        st._isReadyLobby = false;
        st._pendingLobby = false;
        initFn(fresh, { preservePreview: false });
      } else {
        const wantLobby = nextPk !== prevPk && typeof shouldOpenReadyLobby === 'function' && shouldOpenReadyLobby();
        if (wantLobby) openTrainerReadyLobby(mod);
        initFn(fresh, { preservePreview: Boolean(st.previewOpen) });
        if (wantLobby) st._pendingLobby = false;
      }
      renderAll();
    });
  };
  const scopeDoneHtml = (sc, lbl, cls) => sc ? (cls ? `<div class="${cls}">` : `<p style="font-size:12.5px;color:var(--accent-deep);font-weight:600;">`) + `🎯 当前计划范围（${escapeHtml(sc)}）内${lbl}词包已全部完成！如需进阶更高分级，可在学习计划扩展范围或上方下拉切换。${cls ? '</div>' : '</p>'}` : '';

  // =========================================================================
  // V24 Unified 4-Module 8-Word Micro-Chunk Due Review & Soft-Cap Partition
  // =========================================================================
  const DUE_CHUNK_SIZES = [5, 8, 10];
  const SPEAKING_FLASH_CHUNK_SIZES = [5, 8, 10, 0];

  function normalizeDueChunkSize(raw) {
    const n = Number(raw);
    return DUE_CHUNK_SIZES.includes(n) ? n : 8;
  }

  function normalizeSpeakingFlashChunkSize(raw) {
    if (raw === 0 || raw === '0') return 0;
    const n = Number(raw);
    return SPEAKING_FLASH_CHUNK_SIZES.includes(n) ? n : 8;
  }

  function sliceItemsIntoChunks(pool, size) {
    const list = Array.isArray(pool) ? pool : [];
    if (!list.length) return [];
    const sz = Number(size) || 0;
    if (sz <= 0 || list.length <= sz) return [list.slice()];
    const out = [];
    for (let i = 0; i < list.length; i += sz) out.push(list.slice(i, i + sz));
    return out;
  }

  function formatChunkRangeLabel(chunks, chunkIdx) {
    if (!Array.isArray(chunks) || !chunks.length) return '';
    const idx = Math.max(0, Math.min(chunks.length - 1, Number(chunkIdx) || 0));
    let offset = 0;
    for (let i = 0; i < idx; i++) offset += Array.isArray(chunks[i]) ? chunks[i].length : 0;
    const len = Array.isArray(chunks[idx]) ? chunks[idx].length : 0;
    if (!len) return '';
    const s1 = offset + 1;
    const e1 = offset + len;
    return s1 === e1 ? `${s1}` : `${s1}–${e1}`;
  }

  function getSafeDailyReviewPartition(data, mod, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const stMod = (typeof trainerState !== 'undefined' && trainerState && mod) ? trainerState[mod] : null;
    const inDueSrc = Boolean(stMod && (mod === 'speaking' ? stMod.flashSource === 'due' : stMod.source === 'due'));
    const aheadDays = o.aheadDays !== undefined
      ? Math.max(0, Math.min(7, Math.round(Number(o.aheadDays) || 0)))
      : (inDueSrc && stMod ? Math.max(0, Math.min(7, Math.round(Number(stMod.dueAheadDays) || 0))) : 0);
    const rawAheadMode = o.aheadMode !== undefined
      ? o.aheadMode
      : (inDueSrc && stMod ? stMod.dueAheadMode : 'combined');
    const aheadMode = (aheadDays > 0 && rawAheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined';
    const passOpts = aheadDays > 0 ? { ...o, aheadDays, aheadMode } : { ...o, aheadMode: 'combined' };
    if (typeof window !== 'undefined' && typeof window.getDailyReviewPartition === 'function') {
      return window.getDailyReviewPartition(data, mod, passOpts);
    }
    if (typeof getDailyReviewPartition === 'function') {
      return getDailyReviewPartition(data, mod, passOpts);
    }
    const rawCap = (typeof getDailyReviewCap === 'function')
      ? getDailyReviewCap(data)
      : Number(data && data.studyPlan && data.studyPlan.dailyReviewCap);
    const cap = (isFinite(rawCap) && rawCap >= 8 && rawCap <= 40) ? Math.round(rawCap) : 16;
    const today = typeof getTodayIso === 'function' ? getTodayIso() : '';
    const rawDueAll = typeof getDueSrsList === 'function' ? getDueSrsList(data, mod, passOpts) : [];
    const rawDue = (aheadMode === 'tomorrow_only' && aheadDays > 0 && today)
      ? rawDueAll.filter(e => e && e.due && e.due > today)
      : rawDueAll;
    const fullOrderedList = rawDue.slice().sort((a, b) => {
      const la = Math.min(3, Math.max(1, Number(a && a.level) || 1));
      const lb = Math.min(3, Math.max(1, Number(b && b.level) || 1));
      if (la !== lb) return la - lb;
      if (la === 1) {
        if ((Number(b.wrong) || 0) !== (Number(a.wrong) || 0)) return (Number(b.wrong) || 0) - (Number(a.wrong) || 0);
        return String(a.updated || '').localeCompare(String(b.updated || ''));
      }
      if (la === 2) {
        const dc = String(a.due || '').localeCompare(String(b.due || ''));
        if (dc !== 0) return dc;
        return (Number(b.wrong) || 0) - (Number(a.wrong) || 0);
      }
      const dc = String(a.due || '').localeCompare(String(b.due || ''));
      if (dc !== 0) return dc;
      return (Number(a.level) || 3) - (Number(b.level) || 3);
    });
    let reviewedToday = 0;
    const track = data && data.uiMemory && data.uiMemory.srsTodayTrack;
    if (track && track.date === today && Array.isArray(track.creditedReview)) {
      const prefix = `w:${mod}:`;
      reviewedToday = track.creditedReview.filter(k => String(k || '').startsWith(prefix)).length;
    }
    const urgentL1L2 = fullOrderedList.filter(e => (Number(e && e.level) || 1) <= 2);
    const l3Plus = fullOrderedList.filter(e => (Number(e && e.level) || 1) >= 3);
    const effectiveCap = aheadDays > 0
      ? (aheadMode === 'tomorrow_only' ? cap * aheadDays : cap * (1 + aheadDays))
      : cap;
    const l3Allowance = aheadMode === 'tomorrow_only'
      ? Math.max(0, effectiveCap - urgentL1L2.length)
      : Math.max(0, effectiveCap - reviewedToday - urgentL1L2.length);
    const requiredList = [...urgentL1L2, ...l3Plus.slice(0, l3Allowance)];
    const bufferedList = l3Plus.slice(l3Allowance);
    const aheadOnlyCountUncapped = (aheadDays > 0 && today) ? fullOrderedList.filter(e => e && e.due && e.due > today).length : 0;
    const aheadOnlyCount = (aheadDays > 0 && today) ? requiredList.filter(e => e && e.due && e.due > today).length : 0;
    return {
      cap,
      effectiveCap,
      aheadDays,
      aheadMode,
      aheadOnlyCount,
      aheadOnlyCountUncapped,
      starvedAheadCount: Math.max(0, aheadOnlyCountUncapped - aheadOnlyCount),
      reviewedToday,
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

  function getTodayNewPackTarget(data, mod) {
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
    const cpPart = typeof resolveCheckpointPackForModule === 'function'
      ? resolveCheckpointPackForModule(data, mod, cp)
      : ((cp && cp.activePart) || null);
    const modPacks = (data && Array.isArray(data.packs))
      ? data.packs.filter(p => p && p.module === mod && Array.isArray(p.items) && p.items.length > 0)
      : [];
    const pack = cpPart || modPacks[0] || null;
    const partLabel = pack
      ? (pack.part || pack.title || `${pack.tier || ''}`.trim())
      : (mod === 'listening' ? '高频起步包' : (mod === 'writing' ? '范文高分搭配' : (mod === 'reading' ? '核心词汇表' : '口语核心词块')));
    const fullLabel = pack ? `${pack.tier || 'T1'} · ${pack.part || pack.title}` : partLabel;
    return { cp, pack, partLabel, fullLabel };
  }

  function resumeTodayNewWordsFromDue(dataOpt, mod) {
    const freshData = typeof getMergedData === 'function' ? getMergedData() : dataOpt;
    const st = trainerState && trainerState[mod];
    if (!st) return false;
    const target = getTodayNewPackTarget(freshData, mod);
    const cp = target.cp;
    const pk = target.pack;
    const wantLobby = typeof shouldOpenReadyLobby === 'function' ? shouldOpenReadyLobby() : true;
    st.manualSourceLock = false;
    st.dueAheadDays = 0;
    st.dueAheadMode = 'combined';
    st._cpAutoAligned = true;
    st._cpNeedsRefresh = false;
    if (typeof buildPackPlanSignature === 'function' && cp) {
      st._cpPlanSig = buildPackPlanSignature(freshData, mod, cp);
    }
    if (typeof alignPackUiToCheckpoint === 'function' && cp) {
      alignPackUiToCheckpoint(freshData, mod, { force: true, checkpoint: cp });
    }
    if (mod === 'listening') {
      st.dueIncludeBuffered = false;
      st.dueChunkIdx = 0;
      if (pk) { st.source = 'pack'; st.packId = pk.id; }
      else { st.source = 'starter60'; }
      initListeningQueue(freshData, { preservePreview: false });
      if (wantLobby) {
        openTrainerReadyLobby('listening');
        st._pendingLobby = false;
      } else {
        st.previewOpen = false;
        st._isReadyLobby = false;
        st._pendingLobby = false;
      }
    } else if (mod === 'reading') {
      st.dueIncludeBuffered = false;
      st.dueChunkIdx = 0;
      st.mode = 'vocab';
      if (pk) { st.source = 'pack'; st.packId = pk.id; }
      else { st.source = 'kb'; }
      initReadingVocab(freshData, { preservePreview: false });
      if (wantLobby) {
        openTrainerReadyLobby('reading');
        st._pendingLobby = false;
      } else {
        st.previewOpen = false;
        st._isReadyLobby = false;
        st._pendingLobby = false;
      }
    } else if (mod === 'writing') {
      st.dueIncludeBuffered = false;
      st.mode = 'collocation';
      if (pk) { st.source = 'pack'; st.packId = pk.id; }
      else { st.source = 'notes'; }
      initWritingCollocations(freshData, { preservePreview: false });
      if (wantLobby) {
        openTrainerReadyLobby('writing');
        st._pendingLobby = false;
      } else {
        st.previewOpen = false;
        st._isReadyLobby = false;
        st._pendingLobby = false;
      }
    } else if (mod === 'speaking') {
      st.mode = 'flash';
      st.flashDueIncludeBuffered = false;
      st.flashSource = 'pack';
      if (pk) { st.flashPackId = pk.id; st.packId = pk.id; }
      initSpeakingFlashQueue(freshData, { openPreview: wantLobby });
      if (wantLobby) {
        st._isReadyLobby = true;
        st._pendingLobby = false;
      } else {
        st.flashPreviewOpen = false;
        st.previewOpen = false;
        st._isReadyLobby = false;
        st._pendingLobby = false;
      }
    }
    renderAll();
    if (!st.previewOpen && !st.flashPreviewOpen) {
      if (mod === 'listening') _trFocusIfKbd(byId('listen-spell-input'));
      else if (mod === 'writing') _trFocusIfKbd(byId('write-cloze-input'));
    }
    showToast(`🎉 今日急需复习已达标！已顺滑切入今日新词（${target.fullLabel}）`);
    return true;
  }

  function getModDueChunkMeta(mod, st) {
    if (mod === 'speaking') {
      const sz = [5, 8, 10].includes(Number(st.flashChunkSize)) ? Number(st.flashChunkSize) : 8;
      return {
        chunkSize: sz,
        chunkIdx: Number(st.flashChunkIdx) || 0,
        chunks: Array.isArray(st.flashChunks) ? st.flashChunks : [],
        includeBuffered: Boolean(st.flashDueIncludeBuffered)
      };
    }
    if (mod === 'writing') {
      return {
        chunkSize: normalizeDueChunkSize(st.dueChunkSize),
        chunkIdx: Number(st.chunkIdx) || 0,
        chunks: Array.isArray(st.chunks) ? st.chunks : [],
        includeBuffered: Boolean(st.dueIncludeBuffered)
      };
    }
    return {
      chunkSize: normalizeDueChunkSize(st.dueChunkSize),
      chunkIdx: Number(st.dueChunkIdx) || 0,
      chunks: Array.isArray(st.dueChunks) ? st.dueChunks : [],
      includeBuffered: Boolean(st.dueIncludeBuffered)
    };
  }

  function resolvePartAheadMode(part, stOpt) {
    const aheadDays = Math.max(0, Number(part && part.aheadDays) || 0);
    if (aheadDays <= 0) return 'combined';
    if (part && part.aheadMode === 'tomorrow_only') return 'tomorrow_only';
    if (stOpt && stOpt.dueAheadMode === 'tomorrow_only') return 'tomorrow_only';
    return 'combined';
  }

  function formatAheadDueCompletionBanner(modCn, part, opts) {
    const o = opts || {};
    const prefix = o.sessionPrefix ? String(o.sessionPrefix) : '';
    const bufCnt = Math.max(0, Number(part && part.bufferedCount) || 0);
    const aheadMode = resolvePartAheadMode(part, o.st);
    const isTomorrowOnly = aheadMode === 'tomorrow_only';
    if (isTomorrowOnly) {
      if (bufCnt === 0) {
        return {
          heading: `✅ ${modCn}明日到期词已全部提前清完！`,
          desc: `${prefix}✅ 明日到期词已全部提前清完！`
        };
      }
      return {
        heading: `✅ ${modCn}本轮明日必复配额已达标！`,
        desc: `${prefix}✅ 本轮必复配额已达标（仍有 ${bufCnt} 个缓冲词，可顺手巩固或前往「请假/保底」错峰平摊）`
      };
    }
    if (bufCnt === 0) {
      return {
        heading: `✅ ${modCn}今日+明日复习已全部清零！`,
        desc: `${prefix}✅ 今日+明日复习已全部清零！`
      };
    }
    return {
      heading: `✅ ${modCn}本轮必复配额已达标！`,
      desc: `${prefix}✅ 本轮必复配额已达标（仍有 ${bufCnt} 个缓冲词，可顺手巩固或前往「请假/保底」错峰平摊）`
    };
  }

  function formatDueSoftCapStatusInfo(part, meta) {
    const aheadDays = Math.max(0, Number(part && part.aheadDays) || 0);
    const aheadMode = resolvePartAheadMode(part);
    const isTomorrowOnly = aheadDays > 0 && aheadMode === 'tomorrow_only';
    const effCapLbl = (part && (part.effectiveCap || part.cap)) || 16;
    const reqCnt = Math.max(0, Number(part && part.requiredCount) || 0);
    const revToday = Math.max(0, Number(part && part.reviewedToday) || 0);
    const urgCnt = Math.max(0, Number(part && part.urgentL1L2Count) || 0);
    const bufCnt = Math.max(0, Number(part && part.bufferedCount) || 0);
    const aheadOnly = Math.max(0, Number(part && part.aheadOnlyCount) || 0);
    const totalDue = Math.max(0, Number(part && part.totalDue) || 0);
    const isOffDay = Boolean(part && (part.isOffDay || part.reviewsOptional));
    const isLight = Boolean(!isOffDay && part && part.isLightDay);
    const incBuf = Boolean(meta && meta.includeBuffered);
    const chunkSz = Math.max(1, Number(meta && meta.chunkSize) || 8);

    let fullTip = '';
    let statusText = '';
    if (isTomorrowOnly) {
      if (reqCnt > 0) {
        fullTip = `仅清明日到期复习（+${aheadDays}天）：剩余 ${reqCnt} 词${bufCnt > 0 ? `（另有 ${bufCnt} 个缓冲词）` : ''}`;
        statusText = `⚡ 仅清明日到期（+${aheadDays}天）：剩余 <strong>${reqCnt}</strong> 词<span class="due-sc-meta">· 不受今日缓冲挤占${bufCnt > 0 ? ` · 缓冲 ${bufCnt}` : ''}</span>`;
      } else if (bufCnt === 0) {
        fullTip = '明日到期词已全部提前清完！';
        statusText = '✅ 明日到期词已全部提前清完！';
      } else {
        fullTip = `本轮必复配额已达标（仍有 ${bufCnt} 个缓冲词，可顺手巩固或前往「请假/保底」错峰平摊）`;
        statusText = `✅ 本轮明日必复已达标<span class="due-sc-meta">· 仍有 ${bufCnt} 缓冲词${incBuf ? '（加练中）' : ''}</span>`;
      }
    } else if (aheadDays > 0) {
      if (reqCnt > 0) {
        fullTip = `提前清明日复习（+${aheadDays}天）：剩余 ${reqCnt} 词（含明日到期 ${aheadOnly} 词${bufCnt > 0 ? ` · 另有 ${bufCnt} 个缓冲词` : ''}）`;
        statusText = `⏩ 提前清明日复习（+${aheadDays}天）：剩余 <strong>${reqCnt}</strong> 词<span class="due-sc-meta">${aheadOnly > 0 ? `· 含明日 ${aheadOnly}` : ''}${bufCnt > 0 ? ` · 缓冲 ${bufCnt}` : ''}</span>`;
      } else if (bufCnt === 0) {
        fullTip = '今日+明日复习已全部清零！';
        statusText = '✅ 今日+明日复习已全部清零！';
      } else {
        fullTip = `本轮必复配额已达标（仍有 ${bufCnt} 个缓冲词，可顺手巩固或前往「请假/保底」错峰平摊）`;
        statusText = `✅ 本轮必复配额已达标<span class="due-sc-meta">· 仍有 ${bufCnt} 缓冲词${incBuf ? '（加练中）' : ''}</span>`;
      }
    } else if (isOffDay) {
      fullTip = `🛌 休整日 · 复习完全可选（今日剩余 ${totalDue} 词）`;
      statusText = `🛌 休整日 · 复习完全可选（今日剩余 ${totalDue} 词）`;
    } else {
      fullTip = reqCnt > 0
        ? `今日急需复习剩余 ${reqCnt} 词（每块 ${chunkSz} 词 · 每日软上限 ${effCapLbl} 词${isLight ? ' · 极简保底' : ''}${urgCnt > 0 ? ` · 含高危 L1/L2 ${urgCnt}` : ''}）`
        : `今日急需复习已达标（今日已复 ${revToday}/${effCapLbl} 词）`;
      statusText = reqCnt > 0
        ? `${isLight ? '🌿 极简保底复习' : '📌 急需复习'}：剩余 <strong>${reqCnt}</strong> 词<span class="due-sc-meta">· 上限 ${effCapLbl}${urgCnt > 0 ? ` · 高危 ${urgCnt}` : ''}</span>`
        : `✅ 急需已达标 <strong>${revToday}</strong>/${effCapLbl}${incBuf && bufCnt > 0 ? '<span class="due-sc-meta">· 加练缓冲中</span>' : ''}`;
    }

    return { aheadDays, aheadMode, effCapLbl, fullTip, statusText };
  }

  function renderDueSoftCapBarHtml(data, mod, st) {
    const part = getSafeDailyReviewPartition(data, mod);
    const meta = getModDueChunkMeta(mod, st);
    const { aheadDays, aheadMode, fullTip, statusText } = formatDueSoftCapStatusInfo(part, meta);
    const exitAheadHtml = aheadDays > 0
      ? `<button type="button" class="btn btn-sm" data-due-exit-ahead="${escapeHtml(mod)}" title="${aheadMode === 'tomorrow_only' ? '退出仅清明日到期模式，切回今日到期复习' : '退出提前清明日模式，仅看今日到期复习'}">仅看今日</button>`
      : '';

    const sizeBtnsHtml = `
      <div class="due-size-group" role="group" aria-label="待复习每小块词数">
        <span class="due-size-lbl">每块</span>
        ${DUE_CHUNK_SIZES.map(sz => `<button type="button" class="w-chunk-size-btn ${meta.chunkSize === sz ? 'active' : ''}" data-due-mod="${escapeHtml(mod)}" data-due-size="${sz}">${sz}</button>`).join('')}
      </div>
    `;

    const chunkPillsHtml = meta.chunks.length > 1 ? `
      <div class="due-chunk-pills" role="tablist" aria-label="待复习微块列表">
        ${meta.chunks.map((ch, ci) => {
          const rStr = formatChunkRangeLabel(meta.chunks, ci);
          const isAct = ci === meta.chunkIdx;
          return `<button type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" class="w-chunk-pill ${isAct ? 'active' : ''}" data-due-mod="${escapeHtml(mod)}" data-due-chunk="${ci}">块${ci + 1} (${escapeHtml(rStr)})</button>`;
        }).join('')}
      </div>
    ` : '';

    const bufToggleHtml = part.bufferedCount > 0 ? `
      <button type="button" class="due-buf-toggle ${meta.includeBuffered ? 'active' : ''}" data-due-toggle-buf="${escapeHtml(mod)}" title="另有 ${part.bufferedCount} 词 L3+ 温和缓冲，不占新词预算，随时可点此展开加练">
        ${meta.includeBuffered ? `✓ 缓冲词 (${part.bufferedCount})` : `+${part.bufferedCount} 缓冲词 · <span class="due-buf-cta">加练</span>`}
      </button>
    ` : '';

    return `
      <div class="due-softcap-bar ${(part.reviewQuotaMet || part.isOffDay || part.reviewsOptional) ? 'is-met' : ''}" id="due-softcap-bar-${escapeHtml(mod)}" role="region" aria-label="今日急需复习软上限状态条">
        <div class="due-sc-main">
          <span class="due-sc-status" title="${escapeHtml(fullTip)}">${statusText}</span>
          ${chunkPillsHtml}
        </div>
        <div class="due-sc-tools">
          ${exitAheadHtml}
          ${sizeBtnsHtml}
          ${bufToggleHtml}
        </div>
      </div>
    `;
  }

  function renderDueDoneActionsHtml(data, mod) {
    const part = getSafeDailyReviewPartition(data, mod);
    const target = getTodayNewPackTarget(data, mod);
    const st = trainerState && trainerState[mod];
    const meta = getModDueChunkMeta(mod, st || {});
    const aheadDays = Math.max(0, Number(part && part.aheadDays) || 0);
    const aheadMode = resolvePartAheadMode(part, st);
    const isTomorrowOnly = aheadDays > 0 && aheadMode === 'tomorrow_only';
    const bufCnt = Math.max(0, Number(part && part.bufferedCount) || 0);
    const isMet = part.requiredCount === 0 || part.reviewQuotaMet;
    const snap = typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
    const isLightDay = Boolean((part && part.isLightDay) || (snap && snap.isLightDay));
    const isOffDay = Boolean((part && part.isOffDay) || (snap && snap.isOffDay));
    const cpMandatoryNew = target && target.cp && typeof target.cp.mandatoryNew === 'number' ? target.cp.mandatoryNew : null;
    const noMandatoryNew = Boolean(isLightDay || isOffDay || cpMandatoryNew === 0);

    if (isMet) {
      let nextAheadBtnHtml = '';
      let hasNextAhead = false;
      if (aheadDays > 0 && typeof getReviewAheadSummary === 'function') {
        const aheadSum = getReviewAheadSummary(data, aheadDays);
        const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
        const nextMap = (isTomorrowOnly && aheadSum && aheadSum.tomorrowOnlyByMod) ? aheadSum.tomorrowOnlyByMod : ((aheadSum && aheadSum.byMod) || {});
        const nextMod = ['listening', 'reading', 'writing', 'speaking'].find(m => m !== mod && (nextMap[m] || 0) > 0);
        if (nextMod) {
          hasNextAhead = true;
          const nextLbl = isTomorrowOnly
            ? `⚡ 继续仅清下一科明日到期（${escapeHtml(modCn[nextMod] || nextMod)} ${nextMap[nextMod]} 词）`
            : `⏩ 继续提前清下一科（${escapeHtml(modCn[nextMod] || nextMod)} ${nextMap[nextMod]} 词）`;
          nextAheadBtnHtml = `<button type="button" class="btn btn-primary btn-sm" id="btn-due-next-ahead-${escapeHtml(mod)}" data-due-next-ahead-mod="${escapeHtml(nextMod)}" data-due-next-ahead-days="${aheadDays}" data-due-next-ahead-mode="${escapeHtml(aheadMode)}">${nextLbl}</button>`;
        }
      }
      const primaryCls = hasNextAhead ? 'btn btn-sm' : 'btn btn-primary btn-sm';
      let mainActionHtml = '';
      if (noMandatoryNew) {
        const backLbl = isTomorrowOnly
          ? (hasNextAhead ? '返回今日学习' : (bufCnt === 0 ? '✅ 明日到期词已全部提前清完！返回今日学习' : '✅ 本轮必复配额已达标！返回今日学习'))
          : (aheadDays > 0
            ? (hasNextAhead ? '返回今日学习' : (bufCnt === 0 ? '✅ 今日+明日复习已全部清零！返回今日学习' : '✅ 本轮必复配额已达标！返回今日学习'))
            : (isOffDay ? '✓ 休整日加练已完成！返回今日学习' : '✓ 今日保底复习已完成！返回今日学习'));
        mainActionHtml = `<button type="button" class="${primaryCls}" id="btn-due-back-focus-${escapeHtml(mod)}" data-due-back-focus="${escapeHtml(mod)}">${backLbl}</button>`;
      } else {
        const primaryLbl = isTomorrowOnly
          ? (hasNextAhead
            ? `续刷今日新词（${escapeHtml(target.partLabel)}）`
            : (bufCnt === 0
              ? `✅ 明日到期词已全部提前清完！续刷今日新词（${escapeHtml(target.partLabel)}）`
              : `✅ 本轮必复配额已达标！续刷今日新词（${escapeHtml(target.partLabel)}）`))
          : (aheadDays > 0
            ? (hasNextAhead
              ? `续刷今日新词（${escapeHtml(target.partLabel)}）`
              : (bufCnt === 0
                ? `✅ 今日+明日复习已全部清零！续刷今日新词（${escapeHtml(target.partLabel)}）`
                : `✅ 本轮必复配额已达标！续刷今日新词（${escapeHtml(target.partLabel)}）`))
            : `▶ 今日急需复习已达标！顺滑续刷今日新词（${escapeHtml(target.partLabel)}）`);
        mainActionHtml = `<button type="button" class="${primaryCls}" id="btn-due-resume-new-${escapeHtml(mod)}" data-due-resume-new="${escapeHtml(mod)}">${primaryLbl}</button>`;
      }
      return `
        ${nextAheadBtnHtml}
        ${mainActionHtml}
        ${bufCnt > 0 ? `<button type="button" class="btn btn-sm" id="btn-due-continue-buf-${escapeHtml(mod)}" data-due-continue-buf="${escapeHtml(mod)}">${meta.includeBuffered ? `继续下一小块缓冲词（剩 ${bufCnt} 词）` : `继续顺手巩固缓冲词（${bufCnt} 词）`}</button>` : ''}
      `;
    }
    return `
      <button type="button" class="btn btn-primary btn-sm" id="btn-due-next-chunk-${escapeHtml(mod)}" data-due-next-chunk="${escapeHtml(mod)}">▶ 继续下一小块${isTomorrowOnly ? '明日到期复习' : (aheadDays > 0 ? '提前复习' : '急需复习')}（剩余 ${part.requiredCount} 词）</button>
    `;
  }

  function buildDuePartitionPolicySig(data, mod, st, partOpt) {
    const part = partOpt || getSafeDailyReviewPartition(data, mod);
    const today = typeof getTodayIso === 'function' ? getTodayIso() : '';
    const aheadDays = Math.max(0, Number(part && part.aheadDays) || 0);
    const aheadMode = resolvePartAheadMode(part, st);
    const incBuf = mod === 'speaking' ? Boolean(st && st.flashDueIncludeBuffered) : Boolean(st && st.dueIncludeBuffered);
    const chunkSz = mod === 'speaking'
      ? normalizeDueChunkSize(st && st.flashChunkSize)
      : normalizeDueChunkSize(st && st.dueChunkSize);
    const planUpd = String((data && data.studyPlan && data.studyPlan.updatedAt) || '');
    return [
      today,
      Number(part && part.cap) || 0,
      Number(part && part.effectiveCap) || 0,
      (part && part.isLightDay) ? 1 : 0,
      (part && (part.isOffDay || part.reviewsOptional)) ? 1 : 0,
      aheadDays,
      aheadMode,
      incBuf ? 1 : 0,
      chunkSz,
      planUpd
    ].join('|');
  }

  function buildDuePoolWordKeys(entries) {
    if (!Array.isArray(entries)) return [];
    return entries.map(e => String(e && e.w || '').trim().toLowerCase()).filter(Boolean);
  }

  function stampDueQueuePartitionMeta(data, mod, st, part, srcEntries) {
    if (!st) return;
    st._duePartitionSig = buildDuePartitionPolicySig(data, mod, st, part);
    st._duePoolWordKeys = buildDuePoolWordKeys(srcEntries);
    st._dueBuiltChunksRef = mod === 'speaking'
      ? st.flashChunks
      : (mod === 'writing' ? st.chunks : st.dueChunks);
  }

  function clearDueQueuePartitionMeta(st) {
    if (!st) return;
    st._duePartitionSig = '';
    st._duePoolWordKeys = null;
    st._dueBuiltChunksRef = null;
  }

  function isTargetedCustomDueDrill(mod, st) {
    if (!st) return false;
    if (st.isRetryWrong) return true;
    if (
      mod === 'reading' &&
      st.source === 'due' &&
      Array.isArray(st.dueChunks) &&
      st.dueChunks.length === 1 &&
      Array.isArray(st.dueFullPool) &&
      st.dueFullPool.length > 0 &&
      st.dueChunks[0] === st.dueFullPool &&
      st.items === st.dueFullPool &&
      st._dueBuiltChunksRef !== st.dueChunks
    ) {
      return true;
    }
    return false;
  }

  function getSessionAnsweredDueWordSet(mod, st) {
    const answered = new Set();
    if (!st) return answered;
    const addW = w => {
      const k = String(w || '').trim().toLowerCase();
      if (k) answered.add(k);
    };
    if (mod === 'listening') {
      if (Array.isArray(st.history)) st.history.forEach(h => addW(h && h.item && h.item.w));
      if (st.checked && Array.isArray(st.queue) && st.queue[0]) addW(st.queue[0].w);
    } else if (mod === 'reading' || mod === 'writing') {
      if (st.history && typeof st.history === 'object' && Array.isArray(st.items)) {
        Object.keys(st.history).forEach(idxStr => {
          const it = st.items[Number(idxStr)];
          if (it) addW(it.w);
        });
      }
    } else if (mod === 'speaking') {
      if (st.flashHistory && typeof st.flashHistory === 'object' && Array.isArray(st.flashItems)) {
        Object.keys(st.flashHistory).forEach(idxStr => {
          const it = st.flashItems[Number(idxStr)];
          if (it) addW(it.w);
        });
      }
    }
    return answered;
  }

  function hasActiveDueDrillProgress(mod, st) {
    if (!st) return false;
    if (mod === 'listening') {
      return Boolean(
        (Number(st.sessionTotal) || 0) > 0 ||
        st.checked ||
        (Array.isArray(st.history) && st.history.length > 0)
      );
    }
    if (mod === 'reading') {
      return Boolean(
        st.roundDone ||
        (Number(st.roundTotal) || 0) > 0 ||
        (Number(st.idx) || 0) > 0 ||
        st.mcqPicked !== null ||
        st.flipped ||
        (st.history && Object.keys(st.history).length > 0)
      );
    }
    if (mod === 'writing') {
      return Boolean(
        st.roundDone ||
        (Number(st.roundTotal) || 0) > 0 ||
        (Number(st.idx) || 0) > 0 ||
        st.checked ||
        (st.history && Object.keys(st.history).length > 0)
      );
    }
    if (mod === 'speaking') {
      return Boolean(
        st.flashSessionDone ||
        (Number(st.flashIdx) || 0) > 0 ||
        st.flashRevealed ||
        (st.flashRoundStats && (Number(st.flashRoundStats.total) || 0) > 0) ||
        (st.flashHistory && Object.keys(st.flashHistory).length > 0)
      );
    }
    return false;
  }

  function isDueQueueStale(data, mod, st) {
    if (!st) return false;
    const inDue = mod === 'speaking' ? (st.flashSource === 'due') : (st.source === 'due');
    if (!inDue) return false;
    if (isTargetedCustomDueDrill(mod, st)) return false;
    const part = getSafeDailyReviewPartition(data, mod);
    const curSig = buildDuePartitionPolicySig(data, mod, st, part);
    if (st._duePartitionSig !== curSig) return true;

    const incBuf = mod === 'speaking' ? Boolean(st.flashDueIncludeBuffered) : Boolean(st.dueIncludeBuffered);
    const liveEntries = incBuf ? (part.fullOrderedList || []) : (part.requiredList || []);
    const liveKeys = buildDuePoolWordKeys(liveEntries);
    const builtKeys = Array.isArray(st._duePoolWordKeys)
      ? st._duePoolWordKeys
      : buildDuePoolWordKeys(mod === 'speaking' ? st.flashFullPool : (mod === 'writing' ? st.fullPool : st.dueFullPool));

    if (!hasActiveDueDrillProgress(mod, st)) {
      if (liveKeys.length !== builtKeys.length) return true;
      for (let i = 0; i < liveKeys.length; i++) {
        if (liveKeys[i] !== builtKeys[i]) return true;
      }
      return false;
    }

    const builtSet = new Set(builtKeys);
    for (let i = 0; i < liveKeys.length; i++) {
      if (!builtSet.has(liveKeys[i])) return true;
    }
    const liveSet = new Set(liveKeys);
    const liveFullSet = new Set(buildDuePoolWordKeys(part.fullOrderedList || []));
    const answeredSet = getSessionAnsweredDueWordSet(mod, st);
    for (let i = 0; i < builtKeys.length; i++) {
      const bk = builtKeys[i];
      if (!liveSet.has(bk) && !liveFullSet.has(bk) && !answeredSet.has(bk)) return true;
    }
    return false;
  }

  function ensureDueQueueFresh(data, mod) {
    const st = trainerState && trainerState[mod];
    if (!st) return false;
    const inDue = mod === 'speaking' ? (st.flashSource === 'due') : (st.source === 'due');
    if (!inDue) return false;
    if (!isDueQueueStale(data, mod, st)) return false;
    const keepPrev = Boolean(mod === 'speaking' ? st.flashPreviewOpen : st.previewOpen);
    reinitModuleDueQueue(data, mod, { chunkIdx: 0, preservePreview: keepPrev, openPreview: keepPrev });
    return true;
  }

  function reinitModuleDueQueue(dataOpt, mod, opts) {
    let targetMod = mod;
    let o = opts || {};
    let freshData = dataOpt;
    if (typeof dataOpt === 'string' && MODULE_ORDER.includes(dataOpt)) {
      targetMod = dataOpt;
      o = (mod && typeof mod === 'object') ? mod : {};
      freshData = typeof getMergedData === 'function' ? getMergedData() : null;
    } else {
      freshData = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    }
    if (!freshData) return;
    const st = trainerState && trainerState[targetMod];
    if (!st) return;
    const keepPrev = Boolean(o.preservePreview && o.openPreview !== false);
    if (!keepPrev) {
      st.previewOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
    }
    if (targetMod === 'listening') {
      if (typeof o.chunkIdx === 'number') st.dueChunkIdx = o.chunkIdx;
      initListeningQueue(freshData, { preservePreview: keepPrev, dueChunkIdx: o.chunkIdx });
    } else if (targetMod === 'reading') {
      if (typeof o.chunkIdx === 'number') st.dueChunkIdx = o.chunkIdx;
      initReadingVocab(freshData, { preservePreview: keepPrev, dueChunkIdx: o.chunkIdx });
    } else if (targetMod === 'writing') {
      initWritingCollocations(freshData, { preservePreview: keepPrev, chunkIdx: o.chunkIdx });
    } else if (targetMod === 'speaking') {
      initSpeakingFlashQueue(freshData, { preservePreview: keepPrev, chunkIdx: o.chunkIdx, openPreview: o.openPreview === true ? true : false });
    }
  }

  function reinitActiveDueTrainers(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const freshData = o.data || (typeof getMergedData === 'function' ? getMergedData() : null);
    if (!freshData || typeof trainerState === 'undefined' || !trainerState) return [];
    const reinited = [];
    MODULE_ORDER.forEach(mod => {
      const st = trainerState[mod];
      if (!st) return;
      const inDue = mod === 'speaking' ? (st.flashSource === 'due') : (st.source === 'due');
      if (inDue && !isTargetedCustomDueDrill(mod, st)) {
        const keepPrev = Boolean(mod === 'speaking' ? st.flashPreviewOpen : st.previewOpen);
        reinitModuleDueQueue(freshData, mod, {
          chunkIdx: 0,
          preservePreview: keepPrev,
          openPreview: keepPrev
        });
        reinited.push(mod);
      }
      if (mod === 'speaking' && st.phraseSource === 'due' && !st._isFlashHandoff) {
        st._phrasesSourceActual = '';
        if (!reinited.includes('speaking')) reinited.push('speaking');
      }
    });
    if (
      reinited.length &&
      o.skipRender !== true &&
      typeof currentView !== 'undefined' && currentView === 'train' &&
      typeof currentModule !== 'undefined' && reinited.includes(currentModule)
    ) {
      if (typeof renderAll === 'function') renderAll();
      else if (typeof renderTrainerStageOnly === 'function') renderTrainerStageOnly(currentModule);
    }
    return reinited;
  }
  if (typeof window !== 'undefined') window.__reinitActiveDueTrainers = reinitActiveDueTrainers;

  function handleDueDoneHandoff(dataOpt, mod) {
    const data = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    const st = trainerState && trainerState[mod];
    if (!data || !st) return false;
    const part = getSafeDailyReviewPartition(data, mod);
    if (part.requiredCount === 0 || part.reviewQuotaMet) {
      const aheadDays = Math.max(0, Number(part && part.aheadDays) || 0);
      const aheadMode = resolvePartAheadMode(part, st);
      if (aheadDays > 0 && typeof getReviewAheadSummary === 'function') {
        const aheadSum = getReviewAheadSummary(data, aheadDays);
        const nextMap = (aheadMode === 'tomorrow_only' && aheadSum && aheadSum.tomorrowOnlyByMod)
          ? aheadSum.tomorrowOnlyByMod
          : ((aheadSum && aheadSum.byMod) || {});
        const nextMod = ['listening', 'reading', 'writing', 'speaking'].find(m => m !== mod && (nextMap[m] || 0) > 0);
        if (nextMod && typeof launchDueReviewForModule === 'function') {
          st.dueAheadDays = 0;
          st.dueAheadMode = 'combined';
          launchDueReviewForModule(nextMod, { aheadDays, aheadMode, openLobby: false });
          return true;
        }
      }
      const snap = typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
      const cp = (snap && snap.checkpoints && snap.checkpoints[mod])
        ? snap.checkpoints[mod]
        : (typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null);
      const isOffDay = Boolean((part && (part.isOffDay || part.reviewsOptional)) || (snap && (snap.isOffDay || snap.todayOverride === 'off')));
      const isLightDay = Boolean(!isOffDay && ((part && part.isLightDay) || (snap && (snap.isLightDay || snap.todayOverride === 'light'))));
      const mandatoryNew = (cp && typeof cp.mandatoryNew === 'number') ? cp.mandatoryNew : null;
      const noNew = Boolean(isLightDay || isOffDay || mandatoryNew === 0);
      if (noNew) {
        st.dueAheadDays = 0;
        st.dueAheadMode = 'combined';
        stopDrillTimer();
        cancelTts();
        if (isOffDay) {
          if (typeof navigateTo === 'function') navigateTo('focus');
          showToast('🛌 休整日加练已完成，安心休息！');
          return true;
        }
        const flowOrder = ['listening', 'reading', 'writing', 'speaking'];
        const curIdx = flowOrder.indexOf(mod);
        let nextDueMod = null;
        for (let step = 1; step < flowOrder.length; step++) {
          const cand = flowOrder[(curIdx + step) % flowOrder.length];
          const candPart = getSafeDailyReviewPartition(data, cand, { aheadDays: 0, aheadMode: 'combined' });
          if (candPart && candPart.requiredCount > 0) {
            nextDueMod = cand;
            break;
          }
        }
        if (nextDueMod && typeof launchDueReviewForModule === 'function') {
          launchDueReviewForModule(nextDueMod, { openLobby: false });
          return true;
        }
        if (typeof navigateTo === 'function') navigateTo('focus');
        showToast(isLightDay ? '🌿 今日极简保底复习已全部达标！' : '✅ 今日急需复习已全部达标！');
        return true;
      }
      return resumeTodayNewWordsFromDue(data, mod);
    }
    reinitModuleDueQueue(data, mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
    if (typeof renderAll === 'function') renderAll();
    else if (typeof renderTrainerStageOnly === 'function') renderTrainerStageOnly(mod);
    if (!st.previewOpen && !st.flashPreviewOpen) {
      if (mod === 'listening') _trFocusIfKbd(byId('listen-spell-input'));
      else if (mod === 'writing') _trFocusIfKbd(byId('write-cloze-input'));
    }
    return true;
  }

  function startListeningNextOrRestart(dataOpt) {
    const data = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    const st = trainerState.listening;
    if (!st || !data) return false;
    const isRev = typeof st.reviewPos === 'number' && st.reviewPos >= 0 && st.history && st.history[st.reviewPos];
    const cur = isRev ? st.history[st.reviewPos].item : st.queue[0];
    if (cur) return false;
    if (st.source === 'due') {
      return handleDueDoneHandoff(data, 'listening');
    }
    if (st.sessionTotal <= 0) return false;
    const np = (st.source === 'pack' && st.packId) ? getNextPackForModule(data, 'listening', st.packId) : null;
    if (np) {
      advanceTrainerToPack(data, 'listening', np);
    } else {
      initListeningQueue(data);
      if (typeof renderAll === 'function') renderAll();
      else renderTrainerStageOnly('listening');
    }
    return true;
  }

  function bindDueSoftCapControls(container, data, mod) {
    const st = trainerState && trainerState[mod];
    if (!st) return;
    container.querySelectorAll(`[data-due-size][data-due-mod="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        const nextSz = normalizeDueChunkSize(btn.dataset.dueSize);
        if (mod === 'speaking') st.flashChunkSize = nextSz;
        else st.dueChunkSize = nextSz;
        if (typeof saveUiMemory === 'function') {
          saveUiMemory(mod === 'speaking' ? { speakingFlashChunkSize: nextSz, dueChunkSize: nextSz } : { dueChunkSize: nextSz });
        }
        reinitModuleDueQueue(getMergedData(), mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
        renderAll();
        showToast(`已切换待复习微块大小：每块 ${nextSz} 词`);
      });
    });
    container.querySelectorAll(`[data-due-chunk][data-due-mod="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        const ci = Math.max(0, Number(btn.dataset.dueChunk) || 0);
        reinitModuleDueQueue(getMergedData(), mod, { chunkIdx: ci, preservePreview: false, openPreview: false });
        renderAll();
        showToast(`已切至待复习 第 ${ci + 1} 小块`);
      });
    });
    container.querySelectorAll(`[data-due-toggle-buf="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        const nextVal = mod === 'speaking' ? !st.flashDueIncludeBuffered : !st.dueIncludeBuffered;
        if (mod === 'speaking') st.flashDueIncludeBuffered = nextVal;
        else st.dueIncludeBuffered = nextVal;
        reinitModuleDueQueue(getMergedData(), mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
        renderAll();
        showToast(nextVal ? '已展开 L3+ 温和缓冲词（仍按微块切分）' : '已收起缓冲词，专注今日急需复习');
      });
    });
    container.querySelectorAll(`[data-due-exit-ahead="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        st.dueAheadDays = 0;
        st.dueAheadMode = 'combined';
        reinitModuleDueQueue(getMergedData(), mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
        renderAll();
        showToast('已切回今日急需复习队列');
      });
    });
    container.querySelectorAll(`[data-due-next-ahead-mod]`).forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMod = btn.dataset.dueNextAheadMod || 'listening';
        const days = Math.max(1, Number(btn.dataset.dueNextAheadDays) || 1);
        const nextMode = btn.dataset.dueNextAheadMode === 'tomorrow_only' ? 'tomorrow_only' : 'combined';
        st.dueAheadDays = 0;
        st.dueAheadMode = 'combined';
        if (typeof launchDueReviewForModule === 'function') {
          launchDueReviewForModule(nextMod, { aheadDays: days, aheadMode: nextMode, openLobby: false });
        }
      });
    });
    container.querySelectorAll(`[data-due-resume-new="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => resumeTodayNewWordsFromDue(getMergedData(), mod));
    });
    container.querySelectorAll(`[data-due-back-focus]`).forEach(btn => {
      btn.addEventListener('click', () => {
        st.dueAheadDays = 0;
        st.dueAheadMode = 'combined';
        stopDrillTimer();
        cancelTts();
        if (typeof navigateTo === 'function') navigateTo('focus');
      });
    });
    container.querySelectorAll(`[data-due-continue-buf="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        if (mod === 'speaking') st.flashDueIncludeBuffered = true;
        else st.dueIncludeBuffered = true;
        reinitModuleDueQueue(getMergedData(), mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
        renderAll();
        showToast('已装载下一小块 L3+ 缓冲词，轻松加练！');
      });
    });
    container.querySelectorAll(`[data-due-next-chunk="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        reinitModuleDueQueue(getMergedData(), mod, { chunkIdx: 0, preservePreview: false, openPreview: false });
        renderAll();
      });
    });
  }

  // =========================================================================
  // V25 SLA High-Leverage Loops (Transfer Bridge · Typo Attribution · Leech)
  // + Cross-Module Seamless Flow + Hot-Path Partial Stage Renderer
  // =========================================================================
  const SLA_MOD_CN = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
  const SLA_STOP_WORDS = new Set([
    'a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'as',
    'into', 'over', 'out', 'up', 'off', 'down', 'about', 'through', 'under', 'between',
    'among', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'make', 'take', 'give', 'get', 'put',
    'set', 'keep', 'go', 'come', 'one', 'ones', 'sb', 'sth', 'someone', 'something',
    'your', 'my', 'our', 'their', 'his', 'her', 'its', 'this', 'that', 'these', 'those',
    'more', 'most', 'very', 'much', 'many', 'some', 'any', 'no', 'not', 'can', 'will'
  ]);

  function safeIsLeechEntry(entry) {
    if (typeof window !== 'undefined' && typeof window.isLeechSrsEntry === 'function') {
      return Boolean(window.isLeechSrsEntry(entry));
    }
    if (typeof isLeechSrsEntry === 'function') {
      return Boolean(isLeechSrsEntry(entry));
    }
    return Boolean(entry && Number(entry.wrong) >= 2);
  }

  function renderLeechPillHtml(data, mod, word) {
    if (!data || !data.srs || !word) return '';
    const entry = data.srs[srsKey(mod, word)];
    if (!safeIsLeechEntry(entry)) return '';
    const wCnt = Number(entry && entry.wrong) || 2;
    return `<span class="srs-leech-pill" title="该词累计答错 ${wCnt} 次，建议放慢节奏定向留意">🩹 易错词</span>`;
  }

  function safeClassifyTypoPatterns(data, mod) {
    const fn = (typeof window !== 'undefined' && typeof window.classifyTypoPatterns === 'function')
      ? window.classifyTypoPatterns
      : (typeof classifyTypoPatterns === 'function' ? classifyTypoPatterns : null);
    if (!fn) return null;
    try { return fn(data, mod); } catch (e) { return null; }
  }

  function renderTypoPatternBarHtml(data, mod, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const report = safeClassifyTypoPatterns(data, mod);
    if (!report || (Number(report.totalErrors) || 0) < 3) return '';
    const top2 = Array.isArray(report.topPatterns)
      ? report.topPatterns.filter(p => p && Number(p.count) > 0).slice(0, 2)
      : [];
    if (!top2.length) return '';
    const hasExamples = top2.some(p => Array.isArray(p.examples) && p.examples.length > 0);
    const pillsHtml = top2.map(p => {
      const ex0 = (Array.isArray(p.examples) && p.examples.length) ? String(p.examples[0]) : '';
      const tipAttr = ex0 ? ` title="例：${escapeHtml(ex0)}"` : '';
      return `<span class="tpb-pill"${tipAttr}>${escapeHtml(p.label)} <em>×${Number(p.count)}</em></span>`;
    }).join('');
    if (!hasExamples) {
      return `
        <div class="typo-pattern-bar is-static" id="typo-pattern-bar-${escapeHtml(mod)}" role="note" aria-label="个人错误模式归因">
          <strong>🔍 易错画像：</strong>${pillsHtml}
        </div>
      `;
    }
    const detailsHtml = top2.map(p => {
      const exs = (Array.isArray(p.examples) ? p.examples.slice(0, 2) : []).map(x => escapeHtml(String(x))).join(' · ');
      if (!exs) return '';
      return `<span class="tpb-ex-item"><strong>${escapeHtml(p.label)}</strong>：${exs}</span>`;
    }).filter(Boolean).join('');
    return `
      <details class="typo-pattern-bar" id="typo-pattern-bar-${escapeHtml(mod)}" role="note" aria-label="个人错误模式归因"${o.expanded ? ' open' : ''}>
        <summary class="tpb-summary">
          <strong>🔍 易错留意</strong>
          ${pillsHtml}
          <span class="tpb-toggle" aria-hidden="true">例词</span>
        </summary>
        <div class="tpb-details">${detailsHtml}</div>
      </details>
    `;
  }

  let _r2pIndexCacheSig = '';
  let _r2pIndexCacheMap = null;

  function extractSlaContentTokens(raw) {
    const clean = String(raw || '')
      .toLowerCase()
      .replace(/\([^)]*\)|（[^）]*）/g, ' ')
      .replace(/\.{2,}/g, ' ')
      .replace(/\b(?:sb|sth|sb\.|sth\.|sb's|one's)\b/g, ' ')
      .replace(/[^a-z\s'-]/g, ' ');
    const toks = clean.split(/\s+/).map(t => t.replace(/^['-]+|['-]+$/g, '')).filter(t => t.length >= 3 && !SLA_STOP_WORDS.has(t));
    return Array.from(new Set(toks));
  }

  function buildReceptiveToProductiveIndex(data) {
    const packs = (data && Array.isArray(data.packs)) ? data.packs : [];
    const pRev = typeof _packsRev !== 'undefined' ? _packsRev : 0;
    let wsPackCount = 0;
    let wsItemCount = 0;
    for (let i = 0; i < packs.length; i++) {
      const pk = packs[i];
      if (pk && (pk.module === 'writing' || pk.module === 'speaking') && Array.isArray(pk.items)) {
        wsPackCount++;
        wsItemCount += pk.items.length;
      }
    }
    const sig = `${pRev}|${packs.length}|${wsPackCount}|${wsItemCount}`;
    if (_r2pIndexCacheMap && _r2pIndexCacheSig === sig) {
      return _r2pIndexCacheMap;
    }

    const index = new Map();
    const seenEntries = new Set();
    const pushTokenEntry = (tok, entry) => {
      if (!tok || tok.length < 3 || SLA_STOP_WORDS.has(tok)) return;
      let bucket = index.get(tok);
      if (!bucket) {
        bucket = [];
        index.set(tok, bucket);
      }
      if (bucket.length >= 6) return;
      if (bucket.some(b => b.mod === entry.mod && b.wLow === entry.wLow)) return;
      bucket.push(entry);
    };

    const allProd = [];
    for (let pi = 0; pi < packs.length; pi++) {
      const pk = packs[pi];
      if (!pk || (pk.module !== 'writing' && pk.module !== 'speaking') || !Array.isArray(pk.items)) continue;
      for (let ii = 0; ii < pk.items.length; ii++) {
        const it = pk.items[ii];
        if (!it || !it.w) continue;
        const w = String(it.w).trim();
        const wLow = w.toLowerCase();
        const dedup = `${pk.module}::${wLow}`;
        if (!w || seenEntries.has(dedup)) continue;
        seenEntries.add(dedup);
        const isPhrase = w.includes(' ');
        const tier = String(it.t || pk.tier || 'T1').toUpperCase();
        const tierScore = tier === 'T1' ? 3 : (tier === 'T2' ? 2 : 1);
        allProd.push({
          mod: pk.module,
          w,
          wLow,
          m: String(it.m || '').trim(),
          tier,
          isPhrase,
          baseScore: (isPhrase ? 12 : 4) + tierScore
        });
      }
    }
    // Sort phrases ahead of single words so per-token buckets hold highest-value collocations first
    allProd.sort((a, b) => (b.baseScore - a.baseScore) || (a.wLow.length - b.wLow.length));

    for (let i = 0; i < allProd.length; i++) {
      const entry = allProd[i];
      const toks = extractSlaContentTokens(entry.w);
      for (let ti = 0; ti < toks.length; ti++) {
        const tok = toks[ti];
        pushTokenEntry(tok, entry);
        if (typeof lemmatizeSingleWord === 'function') {
          const lem = lemmatizeSingleWord(tok);
          if (lem && lem !== tok) pushTokenEntry(lem, entry);
        }
        if (typeof wfGetSpellingVariants === 'function') {
          const vars = wfGetSpellingVariants(tok);
          for (let vi = 0; vi < vars.length; vi++) {
            if (vars[vi] && vars[vi] !== tok) pushTokenEntry(vars[vi], entry);
          }
        }
      }
    }

    _r2pIndexCacheSig = sig;
    _r2pIndexCacheMap = index;
    return index;
  }

  function findProductiveTransferMatch(data, receptiveWord, sourceMod) {
    const rawW = String(receptiveWord || '').trim();
    if (!rawW || !data) return null;
    const index = buildReceptiveToProductiveIndex(data);
    if (!index || !index.size) return null;

    const rLow = rawW.toLowerCase();
    const baseToks = extractSlaContentTokens(rawW);
    if (!baseToks.length) return null;

    const queryKeys = new Map(); // token -> matchBonus (direct=6, lemma/variant=4, family=2)
    const addKey = (k, bonus) => {
      const clean = String(k || '').trim().toLowerCase();
      if (!clean || clean.length < 3 || SLA_STOP_WORDS.has(clean)) return;
      const prev = queryKeys.get(clean) || 0;
      if (bonus > prev) queryKeys.set(clean, bonus);
    };

    for (let i = 0; i < baseToks.length; i++) {
      const tok = baseToks[i];
      addKey(tok, 6);
      if (typeof lemmatizeSingleWord === 'function') {
        const lem = lemmatizeSingleWord(tok);
        if (lem && lem !== tok) addKey(lem, 5);
      }
      if (typeof wfGetSpellingVariants === 'function') {
        wfGetSpellingVariants(tok).forEach(v => addKey(v, 5));
      }
      if (typeof lookupWordFamily === 'function') {
        try {
          const fam = lookupWordFamily(tok);
          if (fam && Array.isArray(fam.derivatives)) {
            fam.derivatives.forEach(d => { if (d && d.w) addKey(d.w, 3); });
          }
        } catch (e) {}
      }
    }

    const srsMap = (data && data.srs) || {};
    let best = null;
    let bestScore = -1;

    queryKeys.forEach((bonus, qk) => {
      const bucket = index.get(qk);
      if (!bucket) return;
      for (let bi = 0; bi < bucket.length; bi++) {
        const cand = bucket[bi];
        // Skip trivial identical single-word echo (only surface upgrades / collocations!)
        if (!cand.isPhrase && cand.wLow === rLow) continue;
        const sRec = srsMap[srsKey(cand.mod, cand.w)] || null;
        const existingLv = sRec ? (Number(sRec.level) || 0) : 0;
        const noveltyBonus = existingLv === 0 ? 4 : (existingLv < 3 ? 2 : 0);
        const modBonus = (sourceMod === 'reading' && cand.mod === 'writing')
          ? 2
          : ((sourceMod === 'listening' && cand.mod === 'speaking') ? 1 : 0);
        const total = cand.baseScore + bonus + noveltyBonus + modBonus;
        if (total > bestScore) {
          bestScore = total;
          best = { ...cand, existingLv };
        }
      }
    });

    return best;
  }

  function addProductiveTransferToReview(targetMod, word, meaning) {
    if (!word || (targetMod !== 'writing' && targetMod !== 'speaking')) return { ok: false };
    const merged = getMergedData();
    const key = srsKey(targetMod, word);
    const existing = (merged && merged.srs && merged.srs[key]) || null;
    const existingLv = existing ? (Number(existing.level) || 0) : 0;
    if (existingLv >= 1) {
      return { ok: true, preserved: true, level: existingLv };
    }
    if (typeof setSrsRating === 'function') {
      setSrsRating(targetMod, word, meaning || '', 2, false);
    }
    return { ok: true, preserved: false, level: 2 };
  }

  function renderSlaTransferChipHtml(data, sourceMod, word, currentLv) {
    if (sourceMod !== 'listening' && sourceMod !== 'reading') return '';
    if ((Number(currentLv) || 0) < 3) return '';
    const hit = findProductiveTransferMatch(data, word, sourceMod);
    if (!hit) return '';
    const modShort = hit.mod === 'writing' ? '写' : '说';
    const modLabel = hit.mod === 'writing' ? '✍️ 写作升级搭配' : '🗣️ 口语升级搭配';
    const shortM = String(hit.m || '').replace(/\r?\n+/g, '；').trim();
    const meanFrag = shortM ? `<span class="sla-tc-mean">（${escapeHtml(shortM.length > 36 ? shortM.slice(0, 36) + '…' : shortM)}）</span>` : '';
    const addHtml = hit.existingLv >= 1
      ? `<span class="sla-tc-done">✓ 已在${modShort}复习 (L${hit.existingLv})</span>`
      : `<button type="button" class="btn btn-sm sla-tc-add-btn" data-sla-add-mod="${escapeHtml(hit.mod)}" data-sla-add-w="${escapeHtml(hit.w)}" data-sla-add-m="${escapeHtml(hit.m || '')}" title="轻轻加入${SLA_MOD_CN[hit.mod]} L2 复习队列（不破坏已有进度）">+入${modShort}复习</button>`;
    return `
      <div class="sla-transfer-chip" data-sla-transfer-mod="${escapeHtml(hit.mod)}" data-sla-transfer-w="${escapeHtml(hit.w)}">
        <span class="sla-tc-main">
          <span class="sla-tc-label">${modLabel}：</span>
          <strong class="sla-transfer-phrase">${escapeHtml(hit.w)}</strong>
          ${meanFrag}
        </span>
        <span class="sla-transfer-actions">
          ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(hit.w)}" title="朗读升级搭配">🔊</button>` : ''}
          <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(hit.w)}" title="查离线词典">📖</button>
          ${addHtml}
        </span>
      </div>
    `;
  }

  function bindSlaTransferChips(container) {
    if (!container) return;
    container.querySelectorAll('[data-sla-add-mod]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const mod = btn.dataset.slaAddMod;
        const w = btn.dataset.slaAddW || '';
        const m = btn.dataset.slaAddM || '';
        const res = addProductiveTransferToReview(mod, w, m);
        if (!res.ok) return;
        const modShort = mod === 'writing' ? '写' : '说';
        const modCn = SLA_MOD_CN[mod] || mod;
        btn.disabled = true;
        btn.classList.add('is-added');
        btn.textContent = `✓ 已入${modShort}复习 (L${res.level})`;
        if (typeof updateTrainerChromeBadges === 'function') {
          updateTrainerChromeBadges(getMergedData(), currentModule);
        }
        if (res.preserved) {
          showToast(`「${w}」已在${modCn}复习队列中（保留 Lv.${res.level} 进度）`);
        } else {
          showToast(`✓ 已将「${w}」轻轻加入${modCn} L2 复习队列！`);
        }
      });
    });
  }

  function findNextUnfinishedModule(data, mod) {
    if (!MODULE_ORDER.includes(mod) || typeof computeAdaptivePacingSnapshot !== 'function') return null;
    const snap = computeAdaptivePacingSnapshot(data);
    if (!snap || !snap.checkpoints || !snap.checkpoints[mod]) return null;
    if (snap.isOffDay || snap.todayOverride === 'off') return null;
    const curCp = snap.checkpoints[mod];
    const curRemNew = Math.max(0, (Number(curCp.mandatoryNew) || 0) - (Number(curCp.newTouchedToday) || 0));
    const curRemDue = Math.max(0, Number(curCp.dueMod) || 0);
    const curMet = Boolean(
      curCp.todayCompleted
      || curCp.isAheadCovered
      || curCp.todayVocabDone
      || (curRemNew === 0 && curRemDue === 0)
    );
    if (!curMet) return null;

    const flowOrder = ['listening', 'reading', 'writing', 'speaking'];
    const idx = flowOrder.indexOf(mod);
    let fallbackCandidate = null;
    for (let step = 1; step < flowOrder.length; step++) {
      const nextMod = flowOrder[(idx + step) % flowOrder.length];
      const ncp = snap.checkpoints[nextMod];
      if (!ncp) continue;
      if (ncp.todayCompleted || ncp.isAheadCovered) continue;
      const remNew = Math.max(0, (Number(ncp.mandatoryNew) || 0) - (Number(ncp.newTouchedToday) || 0));
      const remDue = Math.max(0, Number(ncp.dueMod) || 0);
      const remWords = remNew + remDue;
      const info = {
        nextMod,
        curLabel: SLA_MOD_CN[mod] || mod,
        nextLabel: SLA_MOD_CN[nextMod] || nextMod,
        remainingWords: remWords,
        remDue,
        remNew
      };
      if (remWords > 0) return info;
      if (!fallbackCandidate) fallbackCandidate = info;
    }
    return fallbackCandidate;
  }

  function renderCrossModuleNextCtaHtml(data, mod) {
    const info = findNextUnfinishedModule(data, mod);
    if (!info) return '';
    const remTxt = info.remainingWords > 0 ? `（还需 ${info.remainingWords} 词）` : '';
    return `<button type="button" class="btn btn-primary btn-sm sla-cross-next-btn" id="btn-cross-next-${escapeHtml(mod)}" data-cross-next-mod="${escapeHtml(info.nextMod)}" data-cross-prefer-due="${info.remDue > 0 ? '1' : '0'}">▶ 今日${escapeHtml(info.curLabel)}已达标！顺滑进入下一科：${escapeHtml(info.nextLabel)}${escapeHtml(remTxt)}</button>`;
  }

  function launchCrossModuleNext(nextMod, preferDue) {
    if (!MODULE_ORDER.includes(nextMod)) return false;
    stopDrillTimer();
    cancelTts();
    if (preferDue && typeof launchDueReviewForModule === 'function') {
      launchDueReviewForModule(nextMod, { openLobby: false });
      return true;
    }
    if (typeof jumpToModuleCheckpoint === 'function') {
      jumpToModuleCheckpoint(nextMod, 'train', { openLobby: true });
      return true;
    }
    if (typeof navigateTo === 'function') {
      navigateTo(nextMod, 'train');
      return true;
    }
    return false;
  }

  function bindCrossModuleNextBtn(container) {
    if (!container) return;
    container.querySelectorAll('[data-cross-next-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMod = btn.dataset.crossNextMod;
        const preferDue = btn.dataset.crossPreferDue === '1';
        launchCrossModuleNext(nextMod, preferDue);
      });
    });
  }

  function formatTrainerTodayPillInfo(data) {
    const tStats = (data && data.todayStats) || { done: 0, correct: 0, goal: 25 };
    const done = Math.max(0, Number(tStats.done) || 0);
    const correct = Math.max(0, Number(tStats.correct) || 0);
    const acc = done > 0 ? Math.round((correct / done) * 100) : 0;
    const snap = typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
    const isOff = Boolean(snap && (snap.isOffDay || snap.todayOverride === 'off'));
    const isLight = Boolean(!isOff && snap && (snap.isLightDay || snap.todayOverride === 'light'));
    if (isOff) {
      const pct = done > 0 ? 100 : 0;
      return {
        title: `今日休整日（0 强制目标）· 休整选练 ${done} 项${done > 0 ? ` · 正确率 ${acc}%` : ''}`,
        innerHtml: `休整选练 <strong>${done}</strong>${done > 0 ? ` · ${acc}%` : ''}<span class="tch-today-bar" style="width:${pct}%;"></span>`
      };
    }
    if (isLight) {
      const lightGoal = Object.values((snap && snap.checkpoints) || {}).reduce(
        (sum, cp) => sum + (Number(cp && cp.dueAtStartOfDay) || 0),
        0
      );
      const pct = lightGoal > 0 ? Math.min(100, Math.round((done / lightGoal) * 100)) : 100;
      if (lightGoal > 0) {
        return {
          title: `今日极简保底日 · 保底已练 ${done} / ${lightGoal} 项${done > 0 ? ` · 正确率 ${acc}%` : ''}`,
          innerHtml: `保底 <strong>${done}/${lightGoal}</strong>${done > 0 ? ` · ${acc}%` : ''}<span class="tch-today-bar" style="width:${pct}%;"></span>`
        };
      }
      return {
        title: `今日极简保底日 · 0 急需复习${done > 0 ? `（额外已练 ${done} 项 · 正确率 ${acc}%）` : ''}`,
        innerHtml: `保底 <strong>${done > 0 ? `${done} · ✓` : '✓'}</strong>${done > 0 ? ` · ${acc}%` : ''}<span class="tch-today-bar" style="width:100%;"></span>`
      };
    }
    const goal = Math.max(1, Number(tStats.goal) || 25);
    const pct = Math.min(100, Math.round((done / goal) * 100));
    return {
      title: `今日已练 ${done} / ${goal} 项${done > 0 ? ` · 正确率 ${acc}%` : ''}`,
      innerHtml: `今日 <strong>${done}/${goal}</strong>${done > 0 ? ` · ${acc}%` : ''}<span class="tch-today-bar" style="width:${pct}%;"></span>`
    };
  }

  function updateTrainerChromeBadges(data, mod) {
    if (typeof document === 'undefined' || !data) return;

    // 1. Compact head today progress badge (respects lightGoal on light days & 休整选练 on off days)
    const todayPill = byId('tch-today-pill') || document.querySelector('.trainer-compact-head .tch-pill.is-today');
    if (todayPill) {
      const pillInfo = formatTrainerTodayPillInfo(data);
      todayPill.title = pillInfo.title;
      todayPill.innerHTML = pillInfo.innerHtml;
    }

    // 2. Module-specific lightweight topbar toggles & progress pills
    const st = trainerState && trainerState[mod];
    if (st) {
      const tpBtn = byId('btn-tp-open');
      if (tpBtn) {
        const isOpen = Boolean(st.previewOpen);
        if (mod === 'listening') {
          const cnt = (st.queue || []).length;
          if (!cnt) {
            st.previewOpen = false;
            tpBtn.style.display = 'none';
            tpBtn.classList.remove('btn-primary');
          } else {
            tpBtn.style.display = '';
            tpBtn.classList.toggle('btn-primary', isOpen);
            tpBtn.textContent = isOpen ? (st._isReadyLobby ? '▶ 开始练习' : '← 返回练习') : `👀 预习本组词表 (${cnt})`;
          }
        } else if (mod === 'reading') {
          const cnt = (st.items || []).length;
          if (!cnt) {
            st.previewOpen = false;
            tpBtn.style.display = 'none';
            tpBtn.classList.remove('btn-primary');
          } else {
            tpBtn.style.display = '';
            tpBtn.classList.toggle('btn-primary', isOpen);
            tpBtn.textContent = isOpen ? (st._isReadyLobby ? '▶ 开始练习' : '← 返回练习') : `👀 预习本组词表 (${cnt})`;
          }
        } else if (mod === 'writing') {
          const cnt = (st.items || []).length;
          if (!cnt) {
            st.previewOpen = false;
            tpBtn.style.display = 'none';
            tpBtn.classList.remove('btn-primary');
          } else {
            const hasChunks = Array.isArray(st.chunks) && st.chunks.length > 1;
            tpBtn.style.display = '';
            tpBtn.classList.toggle('btn-primary', isOpen);
            tpBtn.textContent = isOpen ? (st._isReadyLobby ? '▶ 开始练习' : '← 返回练习') : (hasChunks ? `👀 预习本小块 (${cnt})` : `👀 预习本组词组 (${cnt})`);
          }
        } else if (mod === 'speaking') {
          tpBtn.style.display = '';
          tpBtn.classList.toggle('btn-primary', isOpen);
          tpBtn.textContent = isOpen ? '← 返回训练' : '👀 预习词块';
        }
      }
      if (mod === 'listening') {
        const cnBtn = byId('btn-listen-toggle-cn');
        if (cnBtn) {
          cnBtn.classList.toggle('active', Boolean(st.showHintCn));
          const sp = cnBtn.querySelector('span');
          if (sp) sp.textContent = st.showHintCn ? '中文释义提示：开' : '纯听音盲拼：开';
        }
      } else if (mod === 'writing') {
        const hBtn = byId('btn-write-toggle-hint');
        if (hBtn) {
          hBtn.classList.toggle('active', Boolean(st.alwaysShowHint));
          const sp = hBtn.querySelector('span');
          if (sp) sp.textContent = st.alwaysShowHint ? '常驻首字母：开' : '常驻首字母：关';
        }
        const chunkBar = byId('w-chunk-bar');
        if (chunkBar && Array.isArray(st.chunks) && st.chunks.length > 1) {
          chunkBar.querySelectorAll('[data-w-chunk-idx]').forEach(pill => {
            const ci = Number(pill.dataset.wChunkIdx);
            if (isNaN(ci) || !st.chunks[ci]) return;
            const prog = getWritingChunkProgress(st.chunks[ci], data.srs || {});
            const isAct = ci === st.chunkIdx;
            pill.classList.toggle('active', isAct);
            pill.classList.toggle('is-done', prog.isCleared);
            pill.setAttribute('aria-selected', isAct ? 'true' : 'false');
            const pEl = pill.querySelector('.wcp-prog');
            if (pEl) pEl.textContent = `· ${prog.consolidatedCount}/${prog.total}`;
          });
        }
        const transTitle = byId('w-trans-title-wrap');
        if (transTitle && st.mode === 'translation') {
          const tNotes = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
          const pool = tNotes.length ? tNotes : WRITING_TRANSLATION_FALLBACK;
          const idx = Math.max(0, Math.min(pool.length - 1, Number(st.transIdx) || 0));
          const curN = pool[idx];
          if (curN) {
            transTitle.innerHTML = `题库：<strong>${escapeHtml(curN.id)} · ${escapeHtml(curN.title)}</strong>（${idx + 1} / ${pool.length}）`;
          }
        }
      } else if (mod === 'reading' && st.mode === 'blind') {
        const blindTitle = byId('r-blind-title-wrap');
        if (blindTitle) {
          const rNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
          const idx = rNotes.length ? (Number(st.blindIdx) || 0) % rNotes.length : 0;
          const curN = rNotes[idx];
          if (curN) {
            const bTitle = st.blindRevealed ? curN.title : (typeof stripReadingTitleSpoiler === 'function' ? stripReadingTitleSpoiler(curN.title) : curN.title);
            blindTitle.innerHTML = `当前句子：<strong>${escapeHtml(curN.id)} · ${escapeHtml(bTitle || curN.title)}</strong>${!st.blindRevealed ? ' <span class="kind-pill">盲拆中</span>' : ''}（${idx + 1} / ${rNotes.length}）`;
          }
        }
      } else if (mod === 'speaking' && st.mode !== 'studio') {
        const prevBtn = byId('btn-sp-flash-preview-toggle');
        if (prevBtn) {
          const fCnt = (st.flashItems || []).length;
          if (!fCnt) {
            st.flashPreviewOpen = false;
            prevBtn.style.display = 'none';
            prevBtn.classList.remove('btn-primary');
          } else {
            prevBtn.style.display = '';
            prevBtn.classList.toggle('btn-primary', Boolean(st.flashPreviewOpen));
            const midFlashBtn = Boolean(st.flashIdx > 0 || (st.flashRoundStats && st.flashRoundStats.total > 0));
            prevBtn.textContent = st.flashPreviewOpen ? (midFlashBtn ? '← 返回快刷' : '▶ 进入快刷') : `👀 预热词表 (${fCnt})`;
          }
        }
        const fBar = byId('sp-flash-chunk-bar');
        if (fBar && Array.isArray(st.flashChunks) && st.flashChunks.length > 1) {
          fBar.querySelectorAll('[data-sp-flash-chunk]').forEach(pill => {
            const ci = Number(pill.dataset.spFlashChunk);
            if (isNaN(ci) || !st.flashChunks[ci]) return;
            const prog = getSpeakingChunkProgress(st.flashChunks[ci], data.srs || {});
            const isAct = ci === st.flashChunkIdx;
            pill.classList.toggle('active', isAct);
            pill.classList.toggle('is-done', prog.isCleared);
            pill.setAttribute('aria-selected', isAct ? 'true' : 'false');
            const pEl = pill.querySelector('.wcp-prog');
            if (pEl) pEl.textContent = `· ${prog.consolidatedCount}/${prog.total}`;
          });
        }
      }

      // 3. Lightweight due-softcap status text update (when in due mode)
      const isDueMode = (mod === 'speaking' && st.mode !== 'studio') ? st.flashSource === 'due' : st.source === 'due';
      if (isDueMode) {
        const scBar = byId(`due-softcap-bar-${mod}`);
        if (scBar) {
          const part = getSafeDailyReviewPartition(data, mod);
          const meta = getModDueChunkMeta(mod, st);
          scBar.classList.toggle('is-met', Boolean(part.reviewQuotaMet));
          const stEl = scBar.querySelector('.due-sc-status');
          if (stEl) {
            const info = formatDueSoftCapStatusInfo(part, meta);
            stEl.title = info.fullTip;
            stEl.innerHTML = info.statusText;
          }
        }
      }
    }

    // 4. Lightweight sidebar pill + stats badge text update (no DOM teardown, throttled during active drills!)
    try {
      const curStateRev = typeof _stateRev !== 'undefined' ? _stateRev : -1;
      const duePill = document.querySelector('#sidebar-nav .nav-due-pill');
      if (duePill && typeof computeAdaptivePacingSnapshot === 'function') {
        const nowMs = Date.now();
        const revUnchanged = (curStateRev >= 0 && curStateRev === _lastSidebarDuePillRev);
        const isRapidDrill = Boolean(
          document.body && document.body.classList && document.body.classList.contains('is-trainer-focus') &&
          _lastSidebarDuePillAt > 0 && (nowMs - _lastSidebarDuePillAt) < 2500
        );
        const applySidebarDuePill = freshData => {
          const pillEl = document.querySelector('#sidebar-nav .nav-due-pill');
          if (!pillEl || typeof computeAdaptivePacingSnapshot !== 'function') return;
          const snapSide = computeAdaptivePacingSnapshot(freshData);
          if (snapSide && snapSide.checkpoints) {
            const isOffDaySide = Boolean(snapSide.isOffDay || snapSide.todayOverride === 'off');
            const doneMods = MODULE_ORDER.filter(m => snapSide.checkpoints[m] && snapSide.checkpoints[m].todayCompleted).length;
            const remMods = Math.max(0, MODULE_ORDER.length - doneMods);
            const dueCnt = Number(snapSide.dueReviewCount) || 0;
            pillEl.textContent = isOffDaySide
              ? '休整日'
              : (remMods > 0 ? `剩${remMods}科` : (dueCnt > 0 ? `复${dueCnt}` : '✓'));
          }
          _lastSidebarDuePillRev = typeof _stateRev !== 'undefined' ? _stateRev : curStateRev;
          _lastSidebarDuePillAt = Date.now();
        };
        if (!revUnchanged) {
          if (isRapidDrill && typeof setTimeout === 'function') {
            if (_sidebarDuePillTimer !== null) clearTimeout(_sidebarDuePillTimer);
            _sidebarDuePillTimer = setTimeout(() => {
              _sidebarDuePillTimer = null;
              try { applySidebarDuePill(getMergedData()); } catch (_) {}
            }, 2500);
          } else {
            if (_sidebarDuePillTimer !== null) {
              clearTimeout(_sidebarDuePillTimer);
              _sidebarDuePillTimer = null;
            }
            applySidebarDuePill(data);
          }
        }
      }
      const statsEl = byId('stats-box');
      if (statsEl && (curStateRev < 0 || curStateRev !== _lastStatsBoxRev)) {
        const nums = statsEl.querySelectorAll('.stat-num');
        if (nums && nums.length >= 4) {
          const srsSolid = Object.values(data.srs || {}).filter(e => e && (e.level || 0) >= 3).length;
          nums[3].textContent = String(srsSolid);
        }
        _lastStatsBoxRev = curStateRev;
      }
      if (typeof updateDirtyBadge === 'function') updateDirtyBadge();
    } catch (e) {}
  }

  let _lastSidebarDuePillRev = -1;
  let _lastSidebarDuePillAt = 0;
  let _sidebarDuePillTimer = null;
  let _lastStatsBoxRev = -1;

  function renderTrainerStageOnly(mod) {
    if (typeof document === 'undefined' || !MODULE_ORDER.includes(mod)) {
      if (typeof renderAll === 'function') renderAll();
      return false;
    }
    const host = byId('trainer-stage-host');
    const st = trainerState && trainerState[mod];
    if (
      !host ||
      !st ||
      (host.dataset && host.dataset.trainerMod !== mod) ||
      (typeof currentModule !== 'undefined' && currentModule !== mod) ||
      (typeof currentView !== 'undefined' && currentView !== 'train')
    ) {
      if (typeof renderAll === 'function') renderAll();
      return false;
    }
    if (Boolean(st.exitConfirmOpen) !== Boolean(byId('trainer-exit-bar'))) {
      if (typeof renderAll === 'function') renderAll();
      return false;
    }
    if ((mod === 'reading' || mod === 'writing') && host.dataset && host.dataset.trainerMode && host.dataset.trainerMode !== st.mode) {
      if (typeof renderAll === 'function') renderAll();
      return false;
    }
    if (mod === 'speaking') {
      const track = st.mode === 'studio' ? 'studio' : 'flash';
      if (host.dataset && host.dataset.trainerTrack && host.dataset.trainerTrack !== track) {
        if (typeof renderAll === 'function') renderAll();
        return false;
      }
      if (track === 'studio' && typeof getSpeakingCuePool === 'function' && typeof getSpeakingShadowOptions === 'function') {
        const freshD = getMergedData();
        const pool = getSpeakingCuePool(freshD);
        const curCard = pool[st.cardIdx] || pool[0] || null;
        if (curCard) {
          const curHasShadow = getSpeakingShadowOptions(curCard, st.qIdx).length > 0;
          if (Boolean(byId('btn-sp-mode-shadow')) !== curHasShadow) {
            if (typeof renderAll === 'function') renderAll();
            return false;
          }
        }
      }
    }

    const data = getMergedData();
    if (mod === 'listening') {
      const modPacks = data.packs.filter(p => p.module === 'listening');
      host.innerHTML = renderListeningStageHtml(data, modPacks);
      bindListeningStage(host, data);
    } else if (mod === 'reading') {
      const modPacks = data.packs.filter(p => p.module === 'reading');
      const kbVocab = extractReadingKbVocab(data);
      const readingNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
      host.innerHTML = renderReadingStageHtml(data, modPacks, kbVocab, readingNotes);
      bindReadingStage(host, data);
      if (st.mode === 'blind') {
        if (typeof bindReadingAnatomyInteractions === 'function') bindReadingAnatomyInteractions(host);
        if (typeof bindCommonMasteryButtons === 'function') bindCommonMasteryButtons(host, data);
      }
    } else if (mod === 'writing') {
      const modPacks = data.packs.filter(p => p.module === 'writing');
      const transNotes = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
      const activeTransPool = transNotes.length ? transNotes : WRITING_TRANSLATION_FALLBACK;
      const hasChunks = Boolean(st.mode === 'collocation' && Array.isArray(st.chunks) && st.chunks.length > 1);
      host.innerHTML = renderWritingStageHtml(data, modPacks, activeTransPool, transNotes, hasChunks);
      bindWritingStage(host, data);
      if (st.mode === 'translation' && typeof bindCommonMasteryButtons === 'function') {
        bindCommonMasteryButtons(host, data);
      }
    } else if (mod === 'speaking') {
      const modPacks = data.packs.filter(p => p.module === 'speaking');
      if (st.mode !== 'studio') {
        host.innerHTML = renderSpeakingFlashStageHtml(data, modPacks);
        bindSpeakingFlashStage(host, data);
      } else {
        host.innerHTML = renderSpeakingStudioStageHtml(data, modPacks);
        bindSpeakingStudioStage(host, data);
      }
    }

    updateTrainerChromeBadges(data, mod);
    if (typeof scheduleViewSnapshot === 'function') scheduleViewSnapshot(400);
    else if (typeof saveViewSnapshot === 'function') saveViewSnapshot();
    return true;
  }

  if (typeof window !== 'undefined') {
    window.buildReceptiveToProductiveIndex = buildReceptiveToProductiveIndex;
    window.findProductiveTransferMatch = findProductiveTransferMatch;
    window.addProductiveTransferToReview = addProductiveTransferToReview;
    window.findNextUnfinishedModule = findNextUnfinishedModule;
    window.renderTrainerStageOnly = renderTrainerStageOnly;
  }

  function isAnyModalOpen() {
    if (typeof document === 'undefined') return false;
    return Boolean(document.querySelector('.modal-backdrop.open, .cmdp-modal.open'));
  }

  function pauseDrillTimerForModal() {
    if (drillTimer.running || drillTimer.waitingAudio) {
      drillTimer.pausedByModal = true;
      pauseDrillTimer();
    }
  }

  function resumeDrillTimerFromModal() {
    if (!drillTimer.pausedByModal) return;
    if (isAnyModalOpen()) return;
    if (typeof examState !== 'undefined' && examState && examState.active) {
      drillTimer.pausedByModal = false;
      return;
    }
    const st = drillTimer.mod && typeof trainerState !== 'undefined' ? trainerState[drillTimer.mod] : null;
    if (st && (st.exitConfirmOpen || st.previewOpen)) {
      drillTimer.pausedByModal = false;
      return;
    }
    drillTimer.pausedByModal = false;
    if (drillTimer.pausedByReload || drillTimer.audioBlocked) {
      updateDrillTimerDom();
      return;
    }
    if (drillTimer.key && drillTimer.budgetMs > 0) {
      if (document.hidden) {
        drillTimer.pausedByHidden = true;
        updateDrillTimerDom();
      } else {
        startDrillTimerInterval();
      }
    }
  }

  function resumeDrillTimerFromReload(opts) {
    if (!drillTimer.pausedByReload) return false;
    drillTimer.pausedByReload = false;
    if (opts && opts.skipStart) {
      updateDrillTimerDom();
      return true;
    }
    if (typeof examState !== 'undefined' && examState && examState.active) return true;
    const st = drillTimer.mod && typeof trainerState !== 'undefined' ? trainerState[drillTimer.mod] : null;
    if (st && (st.exitConfirmOpen || st.previewOpen)) {
      updateDrillTimerDom();
      return true;
    }
    if (drillTimer.key && drillTimer.budgetMs > 0) {
      if (isAnyModalOpen()) {
        drillTimer.pausedByModal = true;
        updateDrillTimerDom();
      } else if (document.hidden) {
        drillTimer.pausedByHidden = true;
        updateDrillTimerDom();
      } else if (!drillTimer.running && !drillTimer.waitingAudio) {
        startDrillTimerInterval();
      }
    } else {
      updateDrillTimerDom();
    }
    return true;
  }

  function getTrainerTimerMode(mod) {
    const st = trainerState && trainerState[mod];
    const m = st && st.timerMode;
    return DRILL_TIMER_MODES.includes(m) ? m : 'standard';
  }

  function setTrainerTimerMode(mod, mode) {
    if (!DRILL_TIMER_MODES.includes(mode) || !trainerState[mod]) return;
    trainerState[mod].timerMode = mode;
    if (typeof saveUiMemory === 'function') {
      saveUiMemory({
        trainerTimerMode: {
          listening: getTrainerTimerMode('listening'),
          reading: getTrainerTimerMode('reading'),
          writing: getTrainerTimerMode('writing')
        }
      });
    }
    stopDrillTimer();
    if (typeof renderAll === 'function') renderAll();
  }

  function getDrillBudgetSec(mod, subKind, item) {
    const mode = getTrainerTimerMode(mod);
    if (mode === 'off') return 0;
    const isSprint = mode === 'sprint';
    const isPhrase = Boolean(item && (item.k === 'phrase' || String(item.w || '').trim().includes(' ')));
    if (mod === 'listening') {
      return isPhrase ? (isSprint ? 10 : 14) : (isSprint ? 7 : 10);
    }
    if (mod === 'reading') {
      if (subKind === 'flash') return isSprint ? 3.5 : 5;
      if (subKind === 'match') return isSprint ? 32 : 45;
      if (subKind === 'blind') return isSprint ? 25 : 35;
      return isSprint ? 5 : 8; // mcq
    }
    if (mod === 'writing') {
      if (subKind === 'translation') return isSprint ? 90 : 120;
      return isPhrase ? (isSprint ? 15 : 22) : (isSprint ? 10 : 15);
    }
    return 0;
  }

  function formatDrillSec(sec) {
    const n = Math.max(0, Number(sec) || 0);
    if (n >= 60) {
      const m = Math.floor(n / 60);
      const s = Math.floor(n % 60);
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    return n.toFixed(1) + 's';
  }

  function stopDrillTimer() {
    clearDtInterval();
    clearDtFallback();
    Object.assign(drillTimer, { key: '', mod: '', budgetMs: 0, elapsedMs: 0, running: false, waitingAudio: false, audioStarted: false, audioBlocked: false, pausedByHidden: false, pausedByModal: false, pausedByReload: false, lastTickAt: 0 });
  }

  function pauseDrillTimer() {
    if (drillTimer.running && drillTimer.lastTickAt) {
      drillTimer.elapsedMs += Math.max(0, Date.now() - drillTimer.lastTickAt);
    }
    clearDtInterval();
    clearDtFallback();
    drillTimer.running = false;
    drillTimer.waitingAudio = false;
    drillTimer.audioStarted = false;
    drillTimer.audioBlocked = false;
    drillTimer.lastTickAt = 0;
    updateDrillTimerDom();
  }

  function startDrillTimerInterval() {
    if (drillTimer.intervalId) clearInterval(drillTimer.intervalId);
    drillTimer.running = true;
    drillTimer.waitingAudio = false;
    drillTimer.audioBlocked = false;
    drillTimer.lastTickAt = Date.now();
    updateDrillTimerDom();
    drillTimer.intervalId = setInterval(() => {
      if (!drillTimer.running) return;
      const now = Date.now();
      drillTimer.elapsedMs += Math.max(0, now - drillTimer.lastTickAt);
      drillTimer.lastTickAt = now;
      updateDrillTimerDom();
    }, 100);
  }

  function markDrillTimerAudioStarted(expectedKey, maxDurationMs) {
    if (expectedKey && drillTimer.key !== expectedKey) return;
    if (!drillTimer.waitingAudio && !drillTimer.audioBlocked) return;
    drillTimer.waitingAudio = true;
    drillTimer.audioStarted = true;
    drillTimer.audioBlocked = false;
    if (drillTimer.audioFallbackId) clearTimeout(drillTimer.audioFallbackId);
    const safetyMs = Math.max(4000, Math.min(12000, Number(maxDurationMs) || 6000));
    drillTimer.audioFallbackId = setTimeout(() => {
      drillTimer.audioFallbackId = null;
      releaseDrillTimerAudioWait(expectedKey);
    }, safetyMs);
    updateDrillTimerDom();
  }

  function markDrillTimerAudioBlocked(expectedKey) {
    if (expectedKey && drillTimer.key !== expectedKey) return;
    if (drillTimer.running || drillTimer.elapsedMs > 0) return;
    clearDtFallback();
    drillTimer.waitingAudio = false;
    drillTimer.audioStarted = false;
    drillTimer.audioBlocked = true;
    drillTimer.running = false;
    updateDrillTimerDom();
  }

  function releaseDrillTimerAudioWait(expectedKey) {
    if (expectedKey && drillTimer.key !== expectedKey) return;
    if (!drillTimer.waitingAudio && !drillTimer.audioBlocked) return;
    clearDtFallback();
    drillTimer.waitingAudio = false;
    drillTimer.audioStarted = false;
    drillTimer.audioBlocked = false;
    if (drillTimer.key && drillTimer.budgetMs > 0) {
      if (document.hidden) {
        drillTimer.pausedByHidden = true;
        updateDrillTimerDom();
      } else if (isAnyModalOpen()) {
        drillTimer.pausedByModal = true;
        updateDrillTimerDom();
      } else {
        startDrillTimerInterval();
      }
    }
  }

  function updateDrillTimerDom() {
    const fill = byId('drill-timer-bar-fill');
    const pill = byId('drill-timer-pill');
    const playBtn = byId('btn-listen-play');
    if (playBtn) {
      const needsAudio = Boolean(drillTimer.mod === 'listening' && drillTimer.audioBlocked);
      playBtn.classList.toggle('is-needs-audio', needsAudio);
      const nextHtml = `${needsAudio ? '🔊 点击朗读并开始计时' : '🔊 朗读单词'}${_trKbdHint('Space', { prefix: '（', suffix: '）' })}`;
      if (playBtn.innerHTML !== nextHtml) playBtn.innerHTML = nextHtml;
    }
    if (!fill && !pill) return;
    const budgetMs = drillTimer.budgetMs || 10000;
    const elapsedMs = drillTimer.elapsedMs || 0;
    const remMs = budgetMs - elapsedMs;

    let cls = '';
    let pillText = '';
    let pct = 100;

    if (drillTimer.pausedByReload) {
      cls = 'is-paused';
      pillText = '⏸ 刷新已暂停 · 操作后继续';
      pct = 100;
    } else if (drillTimer.waitingAudio) {
      cls = 'is-wait';
      pillText = '🔊 听音中…';
      pct = 100;
    } else if (drillTimer.audioBlocked) {
      cls = 'is-blocked';
      pillText = '🔇 未发声 · 点朗读开始';
      pct = 100;
    } else if (remMs <= 0) {
      cls = 'is-over';
      pillText = `⏱ 超时 +${formatDrillSec(Math.abs(remMs) / 1000)}`;
      pct = 100;
    } else {
      pct = Math.max(0, Math.min(100, (remMs / budgetMs) * 100));
      if (remMs <= 3000) cls = 'is-urgent';
      else if (remMs <= budgetMs * 0.35) cls = 'is-warn';
      pillText = `${drillTimer.running ? '⏱' : '⏸'} ${formatDrillSec(remMs / 1000)}`;
      if (!drillTimer.running && !cls) cls = 'is-paused';
    }

    if (fill) {
      fill.style.width = `${pct.toFixed(1)}%`;
      fill.className = `dt-fill${cls ? ' ' + cls : ''}`;
    }
    if (pill) {
      pill.textContent = pillText;
      pill.className = `dt-pill${cls ? ' ' + cls : ''}`;
    }
  }

  function syncDrillTimerForActiveView(mod, key, budgetSec, shouldRun, opts) {
    if (getTrainerTimerMode(mod) === 'off' || !key || !budgetSec || budgetSec <= 0) {
      stopDrillTimer();
      return;
    }
    const waitAudio = Boolean(opts && opts.waitForAudio);
    const wasReloadPaused = Boolean(drillTimer.pausedByReload && (!drillTimer.key || drillTimer.key === key));
    if (drillTimer.key !== key) {
      stopDrillTimer();
      drillTimer.key = key;
      drillTimer.mod = mod;
      if (wasReloadPaused) drillTimer.pausedByReload = true;
    }
    drillTimer.budgetMs = Math.round(budgetSec * 1000);

    if (!shouldRun) {
      if (drillTimer.running || drillTimer.waitingAudio || drillTimer.audioBlocked) pauseDrillTimer();
      else updateDrillTimerDom();
      return;
    }

    if (drillTimer.pausedByReload) {
      if (drillTimer.running || drillTimer.waitingAudio) pauseDrillTimer();
      drillTimer.running = false;
      drillTimer.waitingAudio = false;
      drillTimer.audioBlocked = false;
      updateDrillTimerDom();
      return;
    }

    if (isAnyModalOpen()) {
      drillTimer.pausedByModal = true;
      if (drillTimer.running || drillTimer.waitingAudio) pauseDrillTimer();
      else updateDrillTimerDom();
      return;
    }

    if (waitAudio && drillTimer.elapsedMs === 0) {
      drillTimer.waitingAudio = true;
      drillTimer.audioBlocked = false;
      drillTimer.audioStarted = false;
      drillTimer.running = false;
      updateDrillTimerDom();
      if (drillTimer.audioFallbackId) clearTimeout(drillTimer.audioFallbackId);
      const fbMs = (typeof supportsTTS !== 'undefined' && supportsTTS) ? 7500 : 120;
      drillTimer.audioFallbackId = setTimeout(() => {
        drillTimer.audioFallbackId = null;
        if (drillTimer.audioStarted || !(typeof supportsTTS !== 'undefined' && supportsTTS)) {
          releaseDrillTimerAudioWait(key);
        } else {
          markDrillTimerAudioBlocked(key);
        }
      }, fbMs);
      return;
    }

    if (drillTimer.audioBlocked && drillTimer.elapsedMs === 0) {
      updateDrillTimerDom();
      return;
    }

    if (!drillTimer.running) {
      if (document.hidden) {
        drillTimer.pausedByHidden = true;
        updateDrillTimerDom();
      } else {
        startDrillTimerInterval();
      }
    } else {
      updateDrillTimerDom();
    }
  }

  function captureDrillTimingResult(mod) {
    drillTimer.pausedByReload = false;
    const mode = getTrainerTimerMode(mod);
    if (mode === 'off' || drillTimer.mod !== mod || !drillTimer.budgetMs) {
      return { active: false, elapsedSec: 0, budgetSec: 0, timedOut: false };
    }
    if (drillTimer.running && drillTimer.lastTickAt) {
      drillTimer.elapsedMs += Math.max(0, Date.now() - drillTimer.lastTickAt);
      drillTimer.lastTickAt = Date.now();
    }
    const elapsedMs = Math.max(0, drillTimer.elapsedMs);
    const budgetMs = drillTimer.budgetMs;
    const elapsedSec = Math.max(0.1, Math.round(elapsedMs / 100) / 10);
    const budgetSec = Math.round(budgetMs / 100) / 10;
    const timedOut = elapsedMs > budgetMs;
    pauseDrillTimer();
    return { active: true, elapsedSec, budgetSec, timedOut };
  }

  function recordRoundTimingStats(st, timing, opts) {
    if (!st || !timing || !timing.active) return;
    if (opts && opts.gaveUp) {
      st.roundGaveUp = (Number(st.roundGaveUp) || 0) + 1;
      return;
    }
    st.roundTimeSum = (Number(st.roundTimeSum) || 0) + timing.elapsedSec;
    st.roundTimeCount = (Number(st.roundTimeCount) || 0) + 1;
    if (timing.timedOut) st.roundTimedOut = (Number(st.roundTimedOut) || 0) + 1;
  }

  function renderDrillTimerGearHtml(mod) {
    const mode = getTrainerTimerMode(mod);
    return `
      <div class="dt-gear-group" title="单题考场倒计时（软超时：归0不打断输入，超时答对记为 L2 模糊）">
        <span class="dt-gear-lbl">⏱</span>
        <button type="button" class="speed-btn ${mode === 'off' ? 'active' : ''}" data-dt-mod="${mod}" data-dt-mode="off">关</button>
        <button type="button" class="speed-btn ${mode === 'standard' ? 'active' : ''}" data-dt-mod="${mod}" data-dt-mode="standard">标准</button>
        <button type="button" class="speed-btn ${mode === 'sprint' ? 'active' : ''}" data-dt-mod="${mod}" data-dt-mode="sprint">冲刺</button>
      </div>
    `;
  }

  function renderDrillTimerTrackHtml(mod, budgetSec) {
    if (getTrainerTimerMode(mod) === 'off' || !budgetSec) return '';
    return `<div class="dt-track" aria-hidden="true"><div class="dt-fill" id="drill-timer-bar-fill"></div></div>`;
  }

  function renderDrillTimerPillHtml(mod, budgetSec, paused) {
    if (getTrainerTimerMode(mod) === 'off' || !budgetSec) return '';
    const isReloadPaused = Boolean(drillTimer.pausedByReload && (!drillTimer.mod || drillTimer.mod === mod));
    const pillCls = (paused || isReloadPaused) ? ' is-paused' : '';
    const pillTxt = isReloadPaused ? '⏸ 刷新已暂停 · 操作后继续' : `${paused ? '⏸' : '⏱'} ${formatDrillSec(budgetSec)}`;
    return `<span class="dt-pill${pillCls}" id="drill-timer-pill" title="${isReloadPaused ? '刷新已自动暂停，点击或开始操作后继续倒计时' : `单题目标 ${budgetSec}s · 软超时模式`}">${pillTxt}</span>`;
  }

  function renderDrillResultSpeedBadge(timing, isOk, customOverLabel) {
    if (!timing || !timing.active) return '';
    const tStr = formatDrillSec(timing.elapsedSec);
    if (timing.timedOut) {
      const msg = customOverLabel || (isOk ? `用时 ${tStr} · 超时慢认 → 记为「模糊」` : `用时 ${tStr}（超出 ${formatDrillSec(timing.budgetSec)}）`);
      return `<span class="dt-speed-badge is-over">⏱ ${escapeHtml(msg)}</span>`;
    }
    const isFast = isOk && timing.elapsedSec <= timing.budgetSec * 0.55;
    return `<span class="dt-speed-badge ${isFast ? 'is-fast' : (isOk ? 'is-ok' : '')}">${isFast ? '⚡' : (isOk ? '✓' : '⏱')} ${isFast ? `${tStr} 秒答` : `用时 ${tStr}`}</span>`;
  }

  function renderRoundSpeedSummaryHtml(st) {
    const cnt = Number(st && st.roundTimeCount) || 0;
    const gaveUp = Number(st && st.roundGaveUp) || 0;
    const totalTiming = cnt + gaveUp;
    if (totalTiming <= 0) return '';
    const avg = cnt > 0 ? ((Number(st.roundTimeSum) || 0) / cnt).toFixed(1) : '';
    const over = Number(st.roundTimedOut) || 0;
    const onTimePct = Math.round((Math.max(0, cnt - over) / totalTiming) * 100);
    const statusParts = [];
    if (over > 0) statusParts.push(`<span class="is-over-cnt">超时慢认 ${over} 词（已降为 L2 模糊）</span>`);
    if (gaveUp > 0) statusParts.push(`<span class="is-over-cnt">看答案跳过 ${gaveUp} 词</span>`);
    if (!statusParts.length) {
      statusParts.push(`<span style="color:var(--accent-deep);font-weight:700;">全员准时过关</span>`);
    }
    return `
      <div class="dt-round-stats">
        ${avg ? `<span>⏱ 平均用时 <strong>${avg}s</strong>/题</span>` : ''}
        <span>准时率 <strong>${onTimePct}%</strong></span>
        ${statusParts.join('')}
      </div>
    `;
  }

  function bindDrillTimerPill(container) {
    const scope = container || document;
    const pillEl = (scope && scope.querySelector ? scope.querySelector('#drill-timer-pill') : null) || byId('drill-timer-pill');
    if (pillEl && !pillEl.dataset.dtReloadBound) {
      pillEl.dataset.dtReloadBound = '1';
      pillEl.addEventListener('click', () => {
        if (drillTimer.pausedByReload) {
          resumeDrillTimerFromReload();
          showToast('⏱ 已恢复单题倒计时');
        }
      });
    }
  }

  function bindDrillTimerGear(container, mod) {
    container.querySelectorAll(`[data-dt-mod="${mod}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.dtMode || 'standard';
        setTrainerTimerMode(mod, nextMode);
        const lbl = nextMode === 'off' ? '已关闭单题倒计时' : (nextMode === 'sprint' ? '已切至「冲刺极速」倒计时' : '已切至「标准考场」倒计时');
        showToast(lbl);
      });
    });
    bindDrillTimerPill(container);
  }

  if (typeof document !== 'undefined' && !window.__folioDrillVisBound) {
    window.__folioDrillVisBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (drillTimer.running || drillTimer.waitingAudio) {
          drillTimer.pausedByHidden = true;
          pauseDrillTimer();
        }
      } else if (drillTimer.pausedByHidden && drillTimer.key && drillTimer.budgetMs > 0) {
        drillTimer.pausedByHidden = false;
        if (typeof examState !== 'undefined' && examState && examState.active) {
          return;
        }
        const st = drillTimer.mod && typeof trainerState !== 'undefined' ? trainerState[drillTimer.mod] : null;
        if (drillTimer.pausedByReload || (st && (st.exitConfirmOpen || st.previewOpen))) {
          updateDrillTimerDom();
          return;
        }
        if (isAnyModalOpen()) {
          drillTimer.pausedByModal = true;
          updateDrillTimerDom();
        } else if (drillTimer.mod === 'listening' && drillTimer.elapsedMs === 0) {
          markDrillTimerAudioBlocked(drillTimer.key);
        } else {
          startDrillTimerInterval();
        }
      }
    });
  }

  function focusNoScroll(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); }
    catch (_) { try { el.focus(); } catch (__) {} }
  }

  function scrollTrainerFeedbackIntoView(selector) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const target = document.querySelector(selector || '.diff-box, .wc-syn-box, .flashcard-answer');
        if (!target) return;
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        const rect = target.getBoundingClientRect();
        const padTop = 16;
        const padBottom = 18;
        if (rect.top >= padTop && rect.bottom <= vh - padBottom) return;
        const prev = target.previousElementSibling;
        const anchor = (prev && prev.classList && prev.classList.contains('spell-input-row')) ? prev : target;
        const anchorRect = anchor.getBoundingClientRect();
        const combinedHeight = rect.bottom - anchorRect.top;
        if (combinedHeight <= vh - padTop - padBottom) {
          const delta = rect.bottom - (vh - padBottom);
          if (delta > 4) {
            window.scrollBy({ top: delta, behavior: 'smooth' });
          } else if (anchorRect.top < padTop) {
            window.scrollBy({ top: anchorRect.top - padTop, behavior: 'smooth' });
          }
        } else if (rect.height <= vh - padTop - padBottom) {
          const delta = rect.bottom - (vh - padBottom);
          if (Math.abs(delta) > 4) window.scrollBy({ top: delta, behavior: 'smooth' });
        } else {
          const topGoal = (anchorRect.top < rect.top && (rect.top - anchorRect.top) < 110) ? anchorRect.top : rect.top;
          const delta = topGoal - padTop;
          if (Math.abs(delta) > 6) window.scrollBy({ top: delta, behavior: 'smooth' });
        }
      });
    });
  }

  function scrollTrainerStageIntoView() {
    requestAnimationFrame(() => {
      const stage = document.querySelector('.trainer-stage');
      if (!stage) return;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const rect = stage.getBoundingClientRect();
      if (rect.top < 14) {
        window.scrollBy({ top: rect.top - 14, behavior: 'smooth' });
      } else if (rect.top > vh - 180) {
        window.scrollBy({ top: rect.top - 24, behavior: 'smooth' });
      }
    });
  }

  function resetModuleAutoAlign(modOpt) {
    const targets = (modOpt && MODULE_ORDER.includes(modOpt)) ? [modOpt] : MODULE_ORDER;
    targets.forEach(m => {
      if (typeof packUiState !== 'undefined' && packUiState && packUiState[m]) {
        packUiState[m].manualTierLock = false;
        packUiState[m]._manualPartPick = false;
        packUiState[m]._cpAligned = false;
        packUiState[m]._cpPlanSig = '';
      }
      if (typeof trainerState !== 'undefined' && trainerState && trainerState[m]) {
        trainerState[m].manualSourceLock = false;
        trainerState[m]._cpAutoAligned = false;
        trainerState[m]._cpPlanSig = '';
        trainerState[m]._cpNeedsRefresh = true;
      }
    });
  }

  function applyTrainerCheckpoint(data, mod, cp, opts) {
    const st = trainerState[mod];
    if (!st) return null;
    const cpPart = typeof resolveCheckpointPackForModule === 'function'
      ? resolveCheckpointPackForModule(data, mod, cp)
      : ((cp && cp.activePart) || null);
    const forceMode = Boolean(opts && opts.forceMode);
    const forceReinit = Boolean(opts && opts.forceReinit);
    st.dueAheadDays = 0;
    st.dueAheadMode = 'combined';

    if (mod === 'listening') {
      if (cpPart) {
        const changed = st.source !== 'pack' || st.packId !== cpPart.id || !st.queue.length;
        st.source = 'pack';
        st.packId = cpPart.id;
        if (changed || forceReinit) initListeningQueue(data);
      } else if (forceReinit) {
        initListeningQueue(data);
      }
    } else if (mod === 'reading') {
      if (cpPart) {
        if (forceMode) st.mode = 'vocab';
        const changed = st.source !== 'pack' || st.packId !== cpPart.id || !st.items.length;
        st.source = 'pack';
        st.packId = cpPart.id;
        if (changed || forceReinit) initReadingVocab(data);
      } else if (forceReinit) {
        initReadingVocab(data);
      }
    } else if (mod === 'writing') {
      if (cpPart) {
        if (forceMode) st.mode = 'collocation';
        const changed = st.source !== 'pack' || st.packId !== cpPart.id || !st.items.length;
        st.source = 'pack';
        st.packId = cpPart.id;
        if (changed || forceReinit) initWritingCollocations(data);
      } else if (forceReinit) {
        initWritingCollocations(data);
      }
    } else if (mod === 'speaking') {
      if (cpPart) {
        const flashChanged = st.flashSource !== 'pack' || st.flashPackId !== cpPart.id || !Array.isArray(st.flashItems) || !st.flashItems.length;
        st.flashSource = 'pack';
        st.flashPackId = cpPart.id;
        if (forceMode && st.mode !== 'studio') st.mode = 'flash';
        if (flashChanged || forceReinit) initSpeakingFlashQueue(data);
      } else if (forceReinit) {
        initSpeakingFlashQueue(data);
      }
      if (!st.isRecording) {
        const prevPk = st.packId;
        if (cpPart) st.packId = cpPart.id;
        if (!st.activePhrases.length || prevPk !== st.packId || forceReinit) {
          drawSpeakingPhrases(data);
        }
      }
    }

    st._cpAutoAligned = true;
    st._cpNeedsRefresh = false;
    if (typeof buildPackPlanSignature === 'function') {
      st._cpPlanSig = buildPackPlanSignature(data, mod, cp);
    }
    return cpPart;
  }

  function ensureTrainerAutoAligned(data, mod) {
    if (typeof getModuleCheckpoint !== 'function') return null;
    const cp = getModuleCheckpoint(data, mod);
    if (!cp || !cp.activeTier) return cp;
    const st = trainerState[mod];
    if (!st) return cp;

    if (st._restoredFromSnap) {
      st._restoredFromSnap = false;
      return cp;
    }

    // Never clobber an active Listening exam wrong-words re-drill or explicit due review session
    if (mod === 'listening' && st.source === 'customErrors' && Array.isArray(st.customErrorItems) && st.customErrorItems.length) {
      return cp;
    }
    if ((mod !== 'speaking' && st.source === 'due') || (mod === 'speaking' && (st.flashSource === 'due' || st.phraseSource === 'due'))) {
      return cp;
    }

    const sig = typeof buildPackPlanSignature === 'function' ? buildPackPlanSignature(data, mod, cp) : `${cp.activeTier}`;
    const planChanged = Boolean(st._cpPlanSig && st._cpPlanSig !== sig);
    const midSession = (mod === 'listening' && st.sessionTotal > 0 && st.queue.length > 0) ||
      (mod === 'reading' && st.mode === 'vocab' && (st.idx > 0 || st.mcqPicked !== null || st.flipped || st.roundDone)) ||
      (mod === 'writing' && st.mode === 'collocation' && (st.idx > 0 || st.checked || st.roundDone || st.chunkIdx > 0)) ||
      (mod === 'speaking' && (Boolean(st.isRecording) || (st.mode === 'flash' && (st.flashIdx > 0 || st.flashRevealed || st.flashSessionDone || st.flashChunkIdx > 0))));

    if (!st.manualSourceLock && (!st._cpAutoAligned || (planChanged && !midSession) || (st._cpNeedsRefresh && !midSession))) {
      applyTrainerCheckpoint(data, mod, cp, { forceMode: false, forceReinit: planChanged });
    } else if (planChanged) {
      st._cpPlanSig = sig;
    }
    return cp;
  }

  function syncModuleToCheckpoint(mod, preferredView) {
    if (!MODULE_ORDER.includes(mod)) return preferredView || 'notes';
    const data = getMergedData();
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;

    if (typeof alignPackUiToCheckpoint === 'function') {
      alignPackUiToCheckpoint(data, mod, { force: true, checkpoint: cp });
      if (typeof persistPartLastStudied === 'function') persistPartLastStudied(mod);
    }

    const st = trainerState[mod];
    let cpPart = null;
    if (st) {
      st.manualSourceLock = false;
      cpPart = applyTrainerCheckpoint(data, mod, cp, {
        forceMode: preferredView === 'train' || !preferredView,
        forceReinit: true
      });
    }

    if (preferredView === 'packs' || preferredView === 'notes' || preferredView === 'kb') {
      return preferredView;
    }
    if (preferredView === 'train') {
      const hasAnyPack = Boolean(cpPart) || data.packs.some(p => p.module === mod);
      return (hasAnyPack || mod === 'listening' || mod === 'speaking' || mod === 'writing') ? 'train' : 'packs';
    }
    return (cpPart || mod === 'listening' || mod === 'speaking' || mod === 'writing') ? 'train' : 'packs';
  }

  function isPackInStudyScope(pack, scope, cp, planOpt, modOpt) {
    if (!pack) return false;
    const tier = String(pack.tier || 'T1').toUpperCase();
    const effMod = modOpt || pack.module;
    if (planOpt && effMod && typeof isTierInModuleScope === 'function') {
      if (isTierInModuleScope(tier, planOpt, effMod)) return true;
    }
    if (typeof tierInVocabScope === 'function') {
      if (tierInVocabScope(tier, scope)) return true;
    } else {
      if (scope === 'ALL') return true;
      if (scope === 'T1' && tier === 'T1') return true;
      if (scope === 'T1+T2' && (tier === 'T1' || tier === 'T2')) return true;
      if (scope === 'T1-T3' && (tier === 'T1' || tier === 'T2' || tier === 'T3')) return true;
    }
    if (cp && Array.isArray(cp.unlockedTiers) && cp.unlockedTiers.includes(tier)) return true;
    if (cp && cp.isManualOverride && cp.activeTier === tier) return true;
    return false;
  }

  function hasOutOfScopePacksAfter(data, mod, currentPackId) {
    if (!data || !Array.isArray(data.packs) || !currentPackId) return null;
    const modPacks = data.packs.filter(p => p && p.module === mod && Array.isArray(p.items) && p.items.length > 0);
    const idx = modPacks.findIndex(p => p.id === currentPackId);
    if (idx < 0 || idx + 1 >= modPacks.length) return null;
    const plan = typeof getStudyPlan === 'function' ? getStudyPlan(data) : null;
    const scope = (plan && typeof getModuleVocabScope === 'function')
      ? getModuleVocabScope(plan, mod)
      : ((plan && plan.vocabScope) || 'ALL');
    if (scope === 'ALL') return null;
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
    if (!isPackInStudyScope(modPacks[idx], scope, cp, plan, mod)) return null;
    const hasMoreOutside = modPacks.slice(idx + 1).some(p => !isPackInStudyScope(p, scope, cp, plan, mod));
    return hasMoreOutside ? scope : null;
  }

  function getNextPackForModule(data, mod, currentPackId) {
    if (!data || !Array.isArray(data.packs) || !currentPackId) return null;
    const modPacks = data.packs.filter(p => p && p.module === mod && Array.isArray(p.items) && p.items.length > 0);
    const idx = modPacks.findIndex(p => p.id === currentPackId);
    if (idx < 0 || idx + 1 >= modPacks.length) return null;
    const curPack = modPacks[idx];
    const plan = typeof getStudyPlan === 'function' ? getStudyPlan(data) : null;
    const scope = (plan && typeof getModuleVocabScope === 'function')
      ? getModuleVocabScope(plan, mod)
      : ((plan && plan.vocabScope) || 'ALL');
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
    const curInScope = isPackInStudyScope(curPack, scope, cp, plan, mod);

    if (curInScope && scope !== 'ALL') {
      for (let i = idx + 1; i < modPacks.length; i++) {
        if (isPackInStudyScope(modPacks[i], scope, cp, plan, mod)) {
          return modPacks[i];
        }
      }
      return null;
    }
    return modPacks[idx + 1];
  }

  // A2: Unfinished Part Resume — keep the full Part intact while prioritizing
  // unseen (level === 0) and L1 weak (level === 1) items at the front of the queue.
  function prioritizeUnfinishedPackItems(items, mod, srsMap, opts) {
    const list = Array.isArray(items) ? items : [];
    const srs = srsMap || {};
    const shuffleBuckets = Boolean(opts && opts.shuffleBuckets);
    const unseen = [];
    const weak = [];
    const consolidated = [];

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || !it.w) continue;
      const rec = srs[srsKey(mod, it.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 0) unseen.push(it);
      else if (lv === 1) weak.push(it);
      else consolidated.push(it);
    }

    const uOut = shuffleBuckets ? shuffleArray(unseen) : unseen;
    const wOut = shuffleBuckets ? shuffleArray(weak) : weak;
    const cOut = shuffleBuckets ? shuffleArray(consolidated) : consolidated;
    const ordered = [...uOut, ...wOut, ...cOut];
    const remainingCount = unseen.length + weak.length;
    const isPartialResume = consolidated.length > 0 && remainingCount > 0;

    return {
      items: ordered,
      buckets: { unseen: uOut, weak: wOut, consolidated: cOut },
      meta: {
        total: ordered.length,
        unseenCount: unseen.length,
        weakCount: weak.length,
        consolidatedCount: consolidated.length,
        remainingCount,
        isPartialResume,
        isPass2WeakOnly: unseen.length === 0 && weak.length > 0 && consolidated.length > 0,
        isAllConsolidated: remainingCount === 0 && ordered.length > 0
      }
    };
  }

  function renderTrainerResumeCueBanner(resumeInfo, modLabel, mod) {
    if (!resumeInfo || !resumeInfo.isPartialResume) return '';
    const st = mod && typeof trainerState !== 'undefined' && trainerState[mod];
    if (st && st._resumeNoticeDismissed) return '';
    const detailBits = [];
    if (resumeInfo.unseenCount > 0) detailBits.push(`未学 ${resumeInfo.unseenCount}`);
    if (resumeInfo.weakCount > 0) detailBits.push(`L1 生疏 ${resumeInfo.weakCount}`);
    const detailStr = detailBits.length ? `（${detailBits.join(' · ')}）` : '';
    return `
      <div class="trainer-resume-slim" role="status">
        <span class="trs-text">⚡ <strong>未学优先续练：</strong>剩余 <strong>${resumeInfo.remainingCount}</strong>/${resumeInfo.total} 条${escapeHtml(modLabel || '词条')}${detailStr}已置顶（已巩固 ${resumeInfo.consolidatedCount}）</span>
        <button type="button" class="trainer-resume-close" data-dismiss-resume="${escapeHtml(mod || '')}" title="本轮不再提示" aria-label="关闭本轮续练提示">×</button>
      </div>
    `;
  }

  function advanceTrainerToPack(data, mod, targetPack) {
    if (!targetPack) return false;
    const st = trainerState[mod];
    if (!st) return false;
    const freshData = getMergedData();
    st.source = 'pack';
    st.packId = targetPack.id;
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(freshData, mod) : null;
    const cpPartId = getCpPartId(cp);
    st.manualSourceLock = Boolean(cpPartId && st.packId !== cpPartId);
    st._cpAutoAligned = true;
    st._cpNeedsRefresh = false;
    if (typeof buildPackPlanSignature === 'function' && cp) {
      st._cpPlanSig = buildPackPlanSignature(freshData, mod, cp);
    }
    if (!st.manualSourceLock && typeof alignPackUiToCheckpoint === 'function') {
      alignPackUiToCheckpoint(freshData, mod, { force: true, checkpoint: cp });
    }
    if (mod === 'listening') initListeningQueue(freshData);
    else if (mod === 'reading') initReadingVocab(freshData);
    else if (mod === 'writing') initWritingCollocations(freshData);
    if (typeof shouldOpenReadyLobby === 'function' && shouldOpenReadyLobby()) {
      openTrainerReadyLobby(mod);
      st._pendingLobby = false;
    } else {
      st.previewOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
    }
    renderAll();
    showToast(`已切入下一组：${targetPack.tier} · ${targetPack.part}（可先预习本组词表或直接开始）`);
    return true;
  }

  // =========================================================================
  // Pre-Drill Ready Lobby Buffer & Mid-Session Exit / Pause Controller
  // =========================================================================
  let trainerReturnTarget = { mod: 'focus', view: 'notes', label: '今日学习' };

  function setTrainerReturnTarget(target) {
    if (!target || typeof target !== 'object') return;
    const mod = target.mod || 'focus';
    const view = target.view || 'notes';
    const viewCn = { notes: '笔记精析', kb: '知识库', packs: '分级词库', train: '专项训练' };
    const modCn = { focus: '今日学习', listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
    const label = target.label || (mod === 'focus' ? '今日学习' : `${modCn[mod] || mod} · ${viewCn[view] || '词库'}`);
    trainerReturnTarget = { mod, view, label };
  }

  function captureCurrentReturnTarget() {
    if (typeof currentModule === 'undefined') return;
    if (currentModule === 'focus') {
      setTrainerReturnTarget({ mod: 'focus', view: 'notes', label: '今日学习' });
    } else if (MODULE_ORDER.includes(currentModule) && currentView !== 'train') {
      setTrainerReturnTarget({ mod: currentModule, view: currentView || 'packs' });
    }
  }

  function shouldOpenReadyLobby() {
    try {
      const d = typeof getMergedData === 'function' ? getMergedData() : null;
      return !(d && d.uiMemory && d.uiMemory.skipReadyLobby === true);
    } catch (e) {
      return true;
    }
  }

  function openTrainerReadyLobby(mod, opts) {
    const st = trainerState && trainerState[mod];
    if (!st) return false;
    const force = Boolean(opts && opts.force);
    st.exitConfirmOpen = false;
    if (!force && _trIsReviewSource(mod, st)) {
      st.previewOpen = false;
      if (mod === 'speaking' && st.mode === 'flash') st.flashPreviewOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
      return false;
    }
    if (!force && !shouldOpenReadyLobby()) {
      st._isReadyLobby = false;
      st._pendingLobby = false;
      return false;
    }
    st.previewOpen = true;
    if (mod === 'speaking' && st.mode === 'flash') st.flashPreviewOpen = true;
    st._isReadyLobby = true;
    st._pendingLobby = true;
    stopDrillTimer();
    return true;
  }

  function getTrainerSessionAnsweredCount(mod) {
    const st = trainerState && trainerState[mod];
    if (!st) return 0;
    if (mod === 'listening') return Math.max((st.history || []).length, st.sessionTotal || 0);
    if (mod === 'reading') {
      if (st.mode === 'vocab') return Math.max(st.roundTotal || 0, Object.keys(st.history || {}).length);
      if (st.mode === 'match') return st.matchedIds ? st.matchedIds.size : 0;
      return st.blindRevealed ? 1 : 0;
    }
    if (mod === 'writing') {
      if (st.mode === 'collocation') return Math.max(st.roundTotal || 0, Object.keys(st.history || {}).length);
      return (st.transRevealed || String(st.transDraft || '').trim().length > 0) ? 1 : 0;
    }
    if (mod === 'speaking') {
      if (st.mode === 'flash') {
        return (st.flashRoundStats && Number(st.flashRoundStats.total)) || 0;
      }
      let spCount = (st.usedPhrases ? st.usedPhrases.size : 0) + (st.isRecording ? 1 : 0);
      if (st.timerRunning || st._wasTimerRunningBeforeExit) spCount += 1;
      if (String(st.draft || '').trim().length > 0) spCount += 1;
      let activeCardId = '';
      try {
        const d = typeof getMergedData === 'function' ? getMergedData() : null;
        if (d && typeof getSpeakingCuePool === 'function') {
          const pool = getSpeakingCuePool(d);
          const c = pool && pool[Math.min(st.cardIdx || 0, Math.max(0, pool.length - 1))];
          if (c && c.id) activeCardId = c.id;
        }
      } catch (e) {}
      if (activeCardId && st.prepNotes && String(st.prepNotes[activeCardId] || '').trim().length > 0) {
        spCount += 1;
      }
      return spCount;
    }
    return 0;
  }

  function startSpeakingTrainerTimer(st, card) {
    if (!st) return;
    if (typeof startSpeakingClock === 'function') {
      startSpeakingClock(card || st._activeCardRef, { badgeId: 'sp-phase-pill', isExam: false });
    }
  }

  function resumeTrainerFromExit(mod) {
    const st = trainerState && trainerState[mod];
    if (!st) return;
    st.exitConfirmOpen = false;
    const shouldRestartSpeaking = mod === 'speaking' && Boolean(st._wasTimerRunningBeforeExit);
    st._wasTimerRunningBeforeExit = false;
    renderAll();
    if (shouldRestartSpeaking) {
      startSpeakingTrainerTimer(st);
    }
  }

  function performTrainerExit(mod) {
    const st = trainerState && trainerState[mod];
    const answered = getTrainerSessionAnsweredCount(mod);
    stopDrillTimer();
    cancelTts();
    if (mod === 'speaking') {
      if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
      if (typeof window !== 'undefined' && window.spEchoEngine) {
        try {
          if (typeof window.spEchoEngine.abortRecord === 'function') window.spEchoEngine.abortRecord();
          else if (typeof window.spEchoEngine.isRecording === 'function' && window.spEchoEngine.isRecording()) {
            window.spEchoEngine.stopRecord();
          }
        } catch (e) {}
        try { if (typeof window.spEchoEngine.cancelEcho === 'function') window.spEchoEngine.cancelEcho(); } catch (e) {}
      }
      if (typeof cleanupSpeakingResources === 'function') cleanupSpeakingResources();
    }
    if (st) {
      st.exitConfirmOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
      st.previewOpen = false;
      if (mod === 'listening') st._autoPlayedFor = '';
    }
    if (typeof persistPartLastStudied === 'function' && MODULE_ORDER.includes(mod)) {
      persistPartLastStudied(mod);
    }
    const rt = trainerReturnTarget || { mod: 'focus', view: 'notes', label: '今日学习' };
    const destMod = (rt.mod === 'focus' || MODULE_ORDER.includes(rt.mod)) ? rt.mod : 'focus';
    const destView = destMod === 'focus' ? 'notes' : (rt.view && rt.view !== 'train' ? rt.view : 'packs');
    navigateTo(destMod, destView);
    if (answered > 0) {
      showToast(`已自动保存本轮 ${answered} 项进度，下次进入自动续练`);
    } else {
      showToast(`已退出练习，返回${rt.label || '今日学习'}`);
    }
  }

  function requestTrainerExit(mod) {
    const st = trainerState && trainerState[mod];
    if (!st) {
      performTrainerExit(mod);
      return;
    }
    if (st.exitConfirmOpen) {
      resumeTrainerFromExit(mod);
      return;
    }
    if (typeof pauseDrillTimer === 'function') pauseDrillTimer();
    if (mod === 'speaking' && st.timerRunning) {
      if (st.timerHandle) {
        clearInterval(st.timerHandle);
        st.timerHandle = null;
      }
      st.timerRunning = false;
      st._wasTimerRunningBeforeExit = true;
    }
    cancelTts();
    const answered = getTrainerSessionAnsweredCount(mod);
    const isRoundOver = Boolean(
      st.roundDone
      || (mod === 'listening' && (!st.queue || !st.queue.length))
      || (mod === 'speaking' && st.mode === 'flash' && (st.flashSessionDone || !st.flashItems || !st.flashItems.length))
    );
    const inPreview = Boolean(mod === 'speaking' && st.mode === 'flash' ? st.flashPreviewOpen : st.previewOpen);
    if (inPreview || isRoundOver || answered === 0) {
      st._wasTimerRunningBeforeExit = false;
      performTrainerExit(mod);
      return;
    }
    st.exitConfirmOpen = true;
    renderAll();
  }

  function renderTrainerExitBarHtml(mod) {
    const st = trainerState && trainerState[mod];
    if (!st || !st.exitConfirmOpen) return '';
    const answered = getTrainerSessionAnsweredCount(mod);
    const rt = trainerReturnTarget || { label: '今日学习' };
    const canPreview = mod !== 'speaking' || (st.mode === 'flash' ? Boolean(st.flashItems && st.flashItems.length) : Boolean(st.activePhrases && st.activePhrases.length));
    return `
      <div class="trainer-exit-bar" id="trainer-exit-bar" role="region" aria-label="暂停与退出练习">
        <div class="teb-left">
          <span class="teb-badge">⏸ 已暂停计时</span>
          <span class="teb-msg">已保存 <strong>${answered}</strong> 项进度，下次自动从未学词继续。</span>
        </div>
        <div class="teb-actions">
          <button type="button" class="btn btn-sm" data-exit-resume="${escapeHtml(mod)}">▶ 继续练习${_trKbdHint('Esc', { paren: true, space: true })}</button>
          ${canPreview ? `<button type="button" class="btn btn-sm" data-exit-preview="${escapeHtml(mod)}">👀 暂看本组词表</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" data-exit-confirm="${escapeHtml(mod)}">✓ 确认退出 → ${escapeHtml(rt.label || '今日学习')}</button>
        </div>
      </div>
    `;
  }

  const PREVIEW_POS_EN_RE = /^(?:(?:vi|vt|v|n|adj|adv|prep|conj|pron|int|num|art|phr|phrv|idm|usage|collocation|vlink|pref|suff)\.(?:\s*\/\s*|\s*))+/i;
  const PREVIEW_POS_CN_RE = /^(?:[\[【]\s*(短语|习语)\s*[\]】]\s*|(短语|习语)[\s:：]+)/;
  const PREVIEW_NICHE_SENSE_RE = /(?:费用或数量|尤指|从\s*(?:\.\.\.|…)\s*中|旧时|古语|俚语|俚|方言|戏谑|贬义|罕用|特指)/;
  const PREVIEW_CORE_SENSE_RE = /(?:解决|处理|难题|困境|锻炼|做运动|进展顺利|拒绝|结果|最终|培养|养成|抚养|养育|提出|占用|占据|开始从事|放弃|依赖|适应|影响|改善|提升|缓解|导致|平衡|克服|实现|维持|避免|坚持|关注|放松|起飞|成功|流行|迅速走红)/;

  function splitMeaningSenses(cnText) {
    const src = String(cnText == null ? '' : cnText).trim();
    if (!src) return [];
    const senses = [];
    let buf = '';
    let depth = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '（') {
        depth++;
        buf += ch;
      } else if (ch === ')' || ch === '）') {
        if (depth > 0) depth--;
        buf += ch;
      } else if ((ch === ';' || ch === '；') && depth === 0) {
        const seg = buf.trim();
        if (seg) senses.push(seg);
        buf = '';
      } else {
        buf += ch;
      }
    }
    const tail = buf.trim();
    if (tail) senses.push(tail);
    return senses;
  }

  function _hasPreviewTipOverlap(senseText, tipText) {
    const sCjk = String(senseText || '').replace(/[^\u4e00-\u9fff]+/g, '');
    const tRaw = String(tipText || '');
    if (sCjk.length < 2 || !tRaw) return false;
    const tCleaned = tRaw.replace(/(?:高频|同义替换|常考|例句|常用|注意|词组|短语|习语|口语|写作|阅读|听力|雅思|不可数|可数|及物|不及物|搭配|复数|单数|用法|表达|语气|强调)/g, ' ');
    const runs = tCleaned.match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i];
      if (sCjk.includes(run)) return true;
      for (let j = 0; j <= run.length - 2; j++) {
        if (sCjk.includes(run.slice(j, j + 2))) return true;
      }
    }
    return false;
  }

  function _scorePreviewMeaningSense(senseText, item) {
    const s = String(senseText || '').trim();
    if (!s) return -100;
    let score = 0;
    const tipStr = item && typeof item === 'object' ? (item.tip || '') : (typeof item === 'string' ? item : '');
    if (tipStr && _hasPreviewTipOverlap(s, tipStr)) score += 45;
    if (PREVIEW_CORE_SENSE_RE.test(s)) score += 30;
    if (/^[（(]/.test(s)) score -= 15;
    if (PREVIEW_NICHE_SENSE_RE.test(s)) score -= 35;
    return score;
  }

  function prioritizeMeaningSenses(senses, item) {
    const arr = Array.isArray(senses) ? senses.map(s => String(s == null ? '' : s).trim()).filter(Boolean) : [];
    if (arr.length <= 1) return arr.slice();
    return arr
      .map((text, idx) => ({ text, idx, score: _scorePreviewMeaningSense(text, item) }))
      .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
      .map(x => x.text);
  }

  function _resolvePreviewPosTag(rawPrefix, cnLabel) {
    if (cnLabel) return { label: cnLabel, cls: 'pos-phr', title: '' };
    if (typeof normalizeVocabPosTag === 'function') return normalizeVocabPosTag(rawPrefix);
    const tokens = (String(rawPrefix || '').toLowerCase().match(/[a-z]+\./g) || []);
    if (!tokens.length) return { label: '', cls: '', title: '' };
    const uniq = [];
    tokens.forEach(t => {
      let norm = t;
      if (t === 'vlink.') norm = 'v.';
      else if (t === 'phrv.' || t === 'phr.' || t === 'usage.' || t === 'collocation.') norm = '短语';
      else if (t === 'idm.') norm = '习语';
      if (!uniq.includes(norm)) uniq.push(norm);
    });
    const label = uniq.join('/');
    const first = uniq[0];
    let cls = 'pos-other';
    if (first === 'vt.' || first === 'vi.' || first === 'v.') cls = 'pos-v';
    else if (first === 'n.') cls = 'pos-n';
    else if (first === 'adj.') cls = 'pos-adj';
    else if (first === 'adv.') cls = 'pos-adv';
    else if (first === '短语' || first === '习语') cls = 'pos-phr';
    return { label, cls, title: '' };
  }

  function _tidyPreviewSenseText(seg) {
    if (typeof cleanVocabSenseText === 'function') return cleanVocabSenseText(seg, false);
    let s = String(seg || '').trim();
    if (!s) return '';
    s = s.replace(/\s*[,，]\s*/g, '、');
    s = s.replace(/\s{2,}/g, ' ').replace(/^[、；;，,\s]+|[、；;，,\s]+$/g, '').trim();
    return s;
  }

  function parsePreviewMeaningMeta(rawMean, opts) {
    const src = String(rawMean == null ? '' : rawMean).trim();
    if (!src) return { pos: null, posHtml: '', cntHtml: '', senses: [], bodyHtml: '' };
    const o = (opts && typeof opts === 'object') ? opts : {};
    const itemObj = o.item || o;
    const optWord = o.word || o.w || (itemObj && itemObj.w) || '';
    const optTip = o.tip || (itemObj && itemObj.tip) || '';
    const showCnt = Boolean(o.showCountability !== false && optWord && typeof getNounCountability === 'function');
    const nounCnt = showCnt ? getNounCountability(optWord, src, optTip) : null;

    const parts = splitMeaningSenses(src);
    const groups = [];
    const groupByLabel = new Map();
    let lastPos = { label: '', cls: '', title: '' };

    parts.forEach(part => {
      let rest = part;
      let pos = lastPos;
      const mEn = part.match(PREVIEW_POS_EN_RE);
      const mCn = !mEn ? part.match(PREVIEW_POS_CN_RE) : null;
      if (mEn) {
        pos = _resolvePreviewPosTag(mEn[0], '');
        lastPos = pos;
        rest = part.slice(mEn[0].length).trim();
      } else if (mCn) {
        pos = _resolvePreviewPosTag('', mCn[1] || mCn[2] || '');
        lastPos = pos;
        rest = part.slice(mCn[0].length).trim();
      }
      const cleaned = _tidyPreviewSenseText(rest);
      if (!cleaned) return;
      const key = pos.label || '_plain';
      if (groupByLabel.has(key)) {
        const g = groupByLabel.get(key);
        if (!g.senses.includes(cleaned)) g.senses.push(cleaned);
      } else {
        const g = { label: pos.label, cls: pos.cls, title: pos.title || '', senses: [cleaned] };
        groupByLabel.set(key, g);
        groups.push(g);
      }
    });

    if (!groups.length) {
      const fb = _tidyPreviewSenseText(src.replace(PREVIEW_POS_EN_RE, '').replace(PREVIEW_POS_CN_RE, '')) || src;
      groups.push({ label: '', cls: '', title: '', senses: [fb] });
    }

    const mkPosBadge = (g, extraCls) => (g && g.label
      ? `<span class="vm-pos ${escapeHtml(g.cls || 'pos-other')}${extraCls ? ` ${extraCls}` : ''}"${g.title ? ` title="${escapeHtml(g.title)}"` : ''}>${escapeHtml(g.label)}</span>`
      : '');
    const mkCntBadge = (g) => {
      if (!nounCnt || !g || !g.label) return '';
      const isNounRow = g.label === 'n.' || g.label.split('/').includes('n.');
      if (!isNounRow) return '';
      return `<span class="vm-cnt ${escapeHtml(nounCnt.cls)}" title="${escapeHtml(nounCnt.note)}">${escapeHtml(nounCnt.short)}</span>`;
    };

    const primaryGroup = groups[0] && groups[0].label ? groups[0] : null;
    const posHtml = mkPosBadge(primaryGroup, '');
    const cntHtml = mkCntBadge(primaryGroup);

    const _senseEffLen = (txt, hasPos, hasCnt) => {
      const s = String(txt || '');
      let w = 0;
      for (let i = 0; i < s.length; i++) {
        w += s.charCodeAt(i) > 255 ? 1 : 0.55;
      }
      if (hasPos) w += 4.5;
      if (hasCnt) w += 4.5;
      return w;
    };

    const entries = [];
    groups.forEach((g, gi) => {
      const ordered = prioritizeMeaningSenses(g.senses, { tip: optTip, w: optWord });
      ordered.forEach((text, si) => {
        const hasPos = gi > 0 && si === 0 && Boolean(g && g.label);
        const cntStr = hasPos ? mkCntBadge(g) : '';
        const inlineBadge = hasPos ? `${mkPosBadge(g, 'tp-sense-pos')}${cntStr}` : '';
        entries.push({
          text,
          posBadgeHtml: inlineBadge,
          effLen: _senseEffLen(text, hasPos, Boolean(cntStr)),
          score: _scorePreviewMeaningSense(text, { tip: optTip, w: optWord })
        });
      });
    });

    const secEntries = entries.slice(1);
    const shortSecCnt = secEntries.filter(en => en.effLen <= 14).length;
    const isTwoCol = (entries.length >= 4 && shortSecCnt >= 2);
    let visualRows = 1;
    let bodyHtml = '';

    if (entries.length === 1) {
      visualRows = Math.max(1, Math.ceil(entries[0].effLen / 18));
      bodyHtml = `<div class="tp-sense-single">${entries[0].posBadgeHtml}${escapeHtml(entries[0].text)}</div>`;
    } else if (isTwoCol) {
      let shortRun = 0;
      let wideCnt = 0;
      const linesHtml = entries.map((en, i) => {
        if (i === 0) {
          return `<div class="tp-sense-line is-primary is-hero">${en.posBadgeHtml}${escapeHtml(en.text)}</div>`;
        }
        const isWide = en.effLen > 14;
        if (isWide) wideCnt++;
        else shortRun++;
        const isAlsoPrimary = (i === 1 && !PREVIEW_NICHE_SENSE_RE.test(en.text) && en.score > 0);
        const cls = `tp-sense-line${isAlsoPrimary ? ' is-primary' : ''}${isWide ? ' is-wide' : ''}`;
        return `<div class="${cls}">${en.posBadgeHtml}${escapeHtml(en.text)}</div>`;
      }).join('');
      visualRows = 1 + Math.ceil(shortRun / 2) + wideCnt;
      bodyHtml = `<div class="tp-sense-list is-two-col">${linesHtml}</div>`;
    } else if (entries.length > 1) {
      visualRows = entries.reduce((sum, en) => sum + Math.max(1, Math.ceil(en.effLen / 18)), 0);
      const linesHtml = entries.map((en, i) => {
        const isPrimary = i === 0 || (i === 1 && entries.length >= 4 && !PREVIEW_NICHE_SENSE_RE.test(en.text) && en.score > 0);
        return `<div class="tp-sense-line${isPrimary ? ' is-primary' : ''}">${en.posBadgeHtml}${escapeHtml(en.text)}</div>`;
      }).join('');
      bodyHtml = `<div class="tp-sense-list">${linesHtml}</div>`;
    }

    const densityRank = (isTwoCol ? (visualRows + 1) : visualRows) * 100 + Math.min(9, entries.length) * 10;

    return {
      pos: primaryGroup ? { label: primaryGroup.label, cls: primaryGroup.cls, title: primaryGroup.title } : null,
      posHtml,
      cntHtml,
      senses: entries.map(e => e.text),
      isTwoCol,
      visualRows,
      densityRank,
      bodyHtml
    };
  }

  function orderPreviewDisplayIndices(metas, resumeSplitIdx) {
    const n = Array.isArray(metas) ? metas.length : 0;
    const allIdx = Array.from({ length: n }, (_, i) => i);
    const sortSlice = slice => slice.slice().sort((a, b) => {
      const da = (metas[a] && metas[a].densityRank) || 0;
      const db = (metas[b] && metas[b].densityRank) || 0;
      return da !== db ? (da - db) : (a - b);
    });
    if (resumeSplitIdx > 0 && resumeSplitIdx < n) {
      return sortSlice(allIdx.slice(0, resumeSplitIdx)).concat(sortSlice(allIdx.slice(resumeSplitIdx)));
    }
    return sortSlice(allIdx);
  }

  function detectPreviewResumeSplit(list, mod, srsMap, resumeInfo, activeIdx) {
    if (!resumeInfo || !resumeInfo.isPartialResume || !Array.isArray(list) || list.length < 2) return -1;
    const startIdx = Math.max(0, Math.min(list.length - 1, Number(activeIdx) || 0));
    let firstStudied = -1;
    for (let i = startIdx; i < list.length; i++) {
      const it = list[i];
      const rec = it && it.w ? srsMap[srsKey(mod, it.w)] : null;
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv >= 2) {
        if (firstStudied === -1) firstStudied = i;
      } else if (firstStudied !== -1) {
        return -1;
      }
    }
    return firstStudied > 0 ? firstStudied : -1;
  }

  function renderPreviewResumeDividerHtml(frontCnt, studiedCnt, frontRemainingCnt) {
    const rem = typeof frontRemainingCnt === 'number' ? frontRemainingCnt : frontCnt;
    const msg = rem <= 0
      ? `✅ 以下 ${studiedCnt} 条为此前已学词条（学习记录已完整保留 · 上方 ${frontCnt} 条本轮已练完）`
      : (rem < frontCnt
        ? `✅ 以下 ${studiedCnt} 条为已学词条（学习记录已完整保留 · 上方 ${frontCnt} 条含剩余 ${rem} 条未学/生疏词已置顶优先练）`
        : `✅ 以下 ${studiedCnt} 条为已学词条（学习记录已完整保留 · 上方 ${frontCnt} 条未学/生疏词已置顶优先练）`);
    return `<div class="tp-resume-divider" role="separator" aria-label="未学置顶与已学词条分界线"><span class="tp-rd-line" aria-hidden="true"></span><span class="tp-rd-pill">${msg}</span><span class="tp-rd-line" aria-hidden="true"></span></div>`;
  }

  function renderTrainerGroupPreviewPanel(mod, items, st, packLabel) {
    const list = Array.isArray(items) ? items : [];
    const hideCn = Boolean(st && st.previewHideCn), isOut = mod !== 'reading', isLobby = Boolean(st && st._isReadyLobby);
    const labelText = packLabel || `本组词表（共 ${list.length} 条）`, rt = trainerReturnTarget || { label: '今日学习' };
    const data = typeof getMergedData === 'function' ? getMergedData() : null, srsMap = (data && data.srs) || {};
    const skipLobby = Boolean(data && data.uiMemory && data.uiMemory.skipReadyLobby === true);
    const sig = `${mod}|${labelText}|${list.length}|${list[0] ? list[0].w : ''}`;
    if (st && (st._previewPeekSig !== sig || !(st._previewPeek instanceof Set))) { st._previewPeekSig = sig; st._previewPeek = new Set(); st._previewScrollTop = 0; }
    const peekSet = (st && st._previewPeek) || new Set();
    if (st) { st._previewWords = []; st._previewMeans = []; st._previewPosHtml = []; }
    const activeIdx = mod === 'reading'
      ? ((Number(st && st.idx) || 0) + (st && st.mcqPicked !== null && st.mcqPicked !== undefined ? 1 : 0))
      : (mod === 'writing' ? ((Number(st && st.idx) || 0) + (st && st.checked ? 1 : 0)) : 0);
    const resumeSplitIdx = detectPreviewResumeSplit(list, mod, srsMap, st && st.resumeInfo, activeIdx);
    const studiedTailCnt = resumeSplitIdx > 0 ? (list.length - resumeSplitIdx) : 0;
    let frontRemainingCnt = 0;
    if (resumeSplitIdx > 0) {
      for (let fi = 0; fi < resumeSplitIdx; fi++) {
        const fRec = list[fi] && list[fi].w ? srsMap[srsKey(mod, list[fi].w)] : null;
        if (!fRec || (Number(fRec.level) || 0) <= 1) frontRemainingCnt++;
      }
    }
    let unseenCnt = 0, weakCnt = 0, solidCnt = 0;
    const meanMetas = list.map(it => parsePreviewMeaningMeta(it.m || '', { item: it, w: it.w, word: it.w, tip: it.tip, showCountability: mod !== 'speaking' }));
    const displayOrder = orderPreviewDisplayIndices(meanMetas, resumeSplitIdx);
    const rowsHtml = displayOrder.map((idx, dispPos) => {
      const it = list[idx];
      const k = it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word');
      const rec = srsMap[srsKey(mod, it.w)], lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 0) unseenCnt++; else if (lv === 1) weakCnt++; else if (lv >= 3) solidCnt++;
      const dotCls = lv >= 3 ? 'lv-3' : `lv-${lv}`;
      const dotTitle = lv === 0 ? '未学' : (lv === 1 ? 'L1 生疏' : (lv === 2 ? 'L2 模糊' : `L${lv} 已巩固`));
      const meanMeta = meanMetas[idx];
      const headPosHtml = `${meanMeta.posHtml}${meanMeta.cntHtml}`;
      const isPk = hideCn && peekSet.has(idx), isMask = hideCn && !isPk;
      const isStudiedTail = resumeSplitIdx > 0 && idx >= resumeSplitIdx;
      const studiedTagHtml = isStudiedTail ? '<span class="tp-studied-tag" title="学习记录已保留">已学</span>' : '';
      const dividerHtml = (resumeSplitIdx > 0 && dispPos === resumeSplitIdx) ? renderPreviewResumeDividerHtml(resumeSplitIdx, studiedTailCnt, frontRemainingCnt) : '';
      const wc = String(it.w || '').trim().split(/\s+/).filter(Boolean).length;
      if (st) { st._previewWords[idx] = { w: it.w, wc, k }; st._previewMeans[idx] = meanMeta.bodyHtml; st._previewPosHtml[idx] = headPosHtml; }
      const pkAttr = ` data-tp-peek="${idx}" title="点此收起"`;
      const kindPillHtml = `<span class="kind-pill ${k === 'phrase' ? 'k-phrase' : ''}">${k === 'phrase' ? '词组' : '单词'}</span>`;
      const ttsBtnHtml = (supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn tp-tts" data-speak="${escapeHtml(it.w)}" title="朗读">🔊</button>` : '';
      const dictBtnHtml = `<button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(it.w)}" title="查牛津离线词典">📖</button>`;
      const vlPillHtml = (!(isOut && isMask) && typeof renderVisualLexiconPillHtml === 'function')
        ? renderVisualLexiconPillHtml(it.w, { compact: true, allowFamilyFallback: true })
        : '';
      const spPhModePrev = (mod === 'speaking') ? resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics') : 'clean';
      const spPreviewIpaHtml = (mod === 'speaking' && spPhModePrev !== 'clean' && typeof renderSpeakingIpaChipsHtml === 'function')
        ? renderSpeakingIpaChipsHtml(it.w, { variant: 'preview', maxCount: spPhModePrev === 'focus' ? 2 : 3 })
        : '';
      const denseCls = meanMeta.isTwoCol ? ' is-dense-senses' : '';
      if (isOut && hideCn) {
        const ansHtml = isMask
          ? `<div class="tp-en-ans"><button type="button" class="tp-peek-pill" data-tp-peek="${idx}">${wc > 1 ? `👁 英文 · ${wc}词` : '👁 英文'}</button></div>`
          : `<div class="tp-en-ans"><div class="tp-en-ans-row"><span class="tp-en-reveal"${pkAttr}><strong class="tp-word">${escapeHtml(it.w)}</strong>${kindPillHtml}</span>${dictBtnHtml}${vlPillHtml}</div>${spPreviewIpaHtml}</div>`;
        return `${dividerHtml}<div class="tp-item${isMask ? ' is-masked' : ' is-peeked'}${isStudiedTail ? ' is-already-studied' : ''}${denseCls}" data-tp-word="${escapeHtml(it.w)}" data-tp-orig-idx="${idx}"${isMask ? ' data-tp-en-hidden="1"' : ''}><div class="tp-item-top tp-item-head"><span class="tp-num">${dispPos + 1}</span><span class="tp-srs-dot ${dotCls}" title="${dotTitle}"></span>${headPosHtml ? `<span class="tp-head-pos">${headPosHtml}</span>` : ''}${studiedTagHtml}${ttsBtnHtml}</div><div class="tp-mean tp-prompt-cn">${meanMeta.bodyHtml}</div>${ansHtml}</div>`;
      }
      const meanBoxHtml = (!isOut && isMask)
        ? `<div class="tp-mean"><button type="button" class="tp-peek-pill" data-tp-peek="${idx}">👁 释义</button></div>`
        : `<div class="tp-mean"${!isOut && isPk ? pkAttr : ''}>${meanMeta.bodyHtml}</div>`;
      return `${dividerHtml}<div class="tp-item${isMask ? ' is-masked' : (isPk ? ' is-peeked' : '')}${isStudiedTail ? ' is-already-studied' : ''}${denseCls}" data-tp-word="${escapeHtml(it.w)}" data-tp-orig-idx="${idx}"><div class="tp-item-top tp-item-head"><span class="tp-num">${dispPos + 1}</span><span class="tp-srs-dot ${dotCls}" title="${dotTitle}"></span><span class="tp-head-pos">${(!isOut && isMask) ? '' : headPosHtml}</span>${studiedTagHtml}<span class="tp-head-acts">${ttsBtnHtml}${dictBtnHtml}${vlPillHtml}</span></div><div class="tp-en-head"><strong class="tp-word">${escapeHtml(it.w)}</strong>${kindPillHtml}</div>${spPreviewIpaHtml}${meanBoxHtml}</div>`;
    }).join('');
    const badgeBits = [`共 ${list.length} 条`];
    if (unseenCnt) badgeBits.push(`未学 ${unseenCnt}`);
    if (weakCnt) badgeBits.push(`生疏 ${weakCnt}`);
    if (solidCnt) badgeBits.push(`已巩固 ${solidCnt}`);
    const resumeHint = (resumeSplitIdx > 0 && frontRemainingCnt > 0) ? `（剩余 ${frontRemainingCnt}/${list.length} 置顶）` : '';
    const tapHint = (isOut && hideCn) ? '点 🔊 听音，点 👁 英文核对后再点卡片可发音' : '点击卡片空白或单词即可发音';
    const enterHint = typeof kbdHintHtml === 'function' ? kbdHintHtml('Enter', { paren: true, space: true }) : '<span class="kbd-hint"> (Enter)</span>';
    return `<div class="trainer-stage tp-panel trainer-preview-card ${isLobby ? 'is-lobby' : ''}"><div class="tp-head"><div style="min-width:0;"><div class="tp-title-row"><strong class="tp-title">${isLobby ? '🏁 练前缓冲 · ' : '👀 词表速览 · '}${escapeHtml(labelText)}</strong><span class="tp-lobby-badge is-paused">⏱ 倒计时暂未开始</span></div><div class="tp-sub">${escapeHtml(badgeBits.join(' · '))}${escapeHtml(resumeHint)} · ${tapHint}</div></div><div class="trainer-nav-inline"><button type="button" class="btn btn-sm" id="btn-tp-toggle-cn">${isOut ? (hideCn ? '👁 显英文' : '🙈 隐英文') : (hideCn ? '👁 显释义' : '🙈 隐释义')}</button><button type="button" class="btn btn-sm" id="btn-tp-exit">${isLobby ? `← 返回${escapeHtml(rt.label || '今日学习')}` : '← 回到当前题'}</button><button type="button" class="btn btn-primary btn-sm" id="btn-tp-start">▶ 开始本组练习${enterHint}</button></div></div><div class="tp-grid">${rowsHtml}</div><div class="tp-foot"><label class="tp-lobby-pref" title="勾选后进入本组前先预热，不直接计时"><input type="checkbox" id="chk-tp-lobby-pref" ${skipLobby ? '' : 'checked'}><span>直达本组前先进入缓冲预热页（推荐）</span></label><div class="trainer-nav-inline"><button type="button" class="btn btn-sm" id="btn-tp-exit-foot">${isLobby ? '← 暂不练，退出' : '← 返回当前题'}</button><button type="button" class="btn btn-primary btn-sm" id="btn-tp-start-foot">▶ 开始练习${enterHint} →</button></div></div></div>`;
  }

  function renderTrainerPreStartStrip(count, modLabel) {
    return `
      <div class="tp-prestart-strip">
        <span>💡 本组共 <strong>${count}</strong> 条${escapeHtml(modLabel || '词条')}：可先预习词表，或直接作答</span>
        <button type="button" class="btn btn-sm" id="btn-tp-open-prestart">👀 预习本组词表 (${count})</button>
      </div>
    `;
  }

  function bindTrainerPreviewToggleBtn(mod, st, focusInputId) {
    onClickId('btn-tp-open', () => {
      if (mod === 'speaking' && st.isRecording) { showToast('录音中，请先停止'); return; }
      const isEmptyQueue = (mod === 'listening' && !(st.queue && st.queue.length))
        || ((mod === 'reading' || mod === 'writing') && !(st.items && st.items.length));
      if (!st.previewOpen && isEmptyQueue) return;
      st.previewOpen = !st.previewOpen;
      if (st.previewOpen && mod === 'speaking' && st.timerRunning) {
        if (st.timerHandle) { clearInterval(st.timerHandle); st.timerHandle = null; }
        st.timerRunning = false;
        st._wasTimerRunningBeforeExit = true;
      }
      const shouldResumeSp = !st.previewOpen && mod === 'speaking' && Boolean(st._wasTimerRunningBeforeExit);
      if (!st.previewOpen) {
        st._isReadyLobby = false;
        st._pendingLobby = false;
        if (mod === 'speaking') st._wasTimerRunningBeforeExit = false;
      }
      st.exitConfirmOpen = false;
      renderTrainerStageOnly(mod);
      if (shouldResumeSp) startSpeakingTrainerTimer(st);
      if (!st.previewOpen && focusInputId) {
        const inpEl = byId(focusInputId);
        if (inpEl) setTimeout(() => _trFocusIfKbd(inpEl), 20);
      }
    });
  }

  function bindTrainerGroupPreview(container, mod, st, focusInputId) {
    onClickId('btn-tp-open-prestart', () => { st.previewOpen = true; st._isReadyLobby = false; st.exitConfirmOpen = false; renderTrainerStageOnly(mod); });
    const tpGrid = container.querySelector('.tp-grid');
    if (tpGrid && st._previewScrollTop > 0) tpGrid.scrollTop = st._previewScrollTop;
    onClickId('btn-tp-toggle-cn', () => { st._previewScrollTop = tpGrid ? tpGrid.scrollTop : 0; st.previewHideCn = !st.previewHideCn; st._previewPeek = new Set(); renderTrainerStageOnly(mod); });
    if (tpGrid) tpGrid.addEventListener('click', e => {
      const el = e.target && e.target.closest && e.target.closest('[data-tp-peek]');
      if (el) {
        e.stopPropagation();
        const i = Number(el.dataset.tpPeek), card = el.closest('.tp-item');
        if (!card || isNaN(i)) return;
        if (!(st._previewPeek instanceof Set)) st._previewPeek = new Set();
        const on = !st._previewPeek.has(i);
        on ? st._previewPeek.add(i) : st._previewPeek.delete(i);
        card.classList.toggle('is-masked', !on);
        card.classList.toggle('is-peeked', on);
        if (mod !== 'reading') {
          card.toggleAttribute('data-tp-en-hidden', !on);
          const ab = card.querySelector('.tp-en-ans');
          const info = (st._previewWords && st._previewWords[i]) || { w: '', wc: 1, k: 'word' };
          if (ab) {
            const spPhModePeek = (mod === 'speaking') ? resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics') : 'clean';
            const spIpaInline = (on && mod === 'speaking' && spPhModePeek !== 'clean' && typeof renderSpeakingIpaChipsHtml === 'function')
              ? renderSpeakingIpaChipsHtml(info.w, { variant: 'preview', maxCount: spPhModePeek === 'focus' ? 2 : 3 })
              : '';
            const vlPeekHtml = (on && typeof renderVisualLexiconPillHtml === 'function')
              ? renderVisualLexiconPillHtml(info.w, { compact: true, allowFamilyFallback: true })
              : '';
            ab.innerHTML = on
              ? `<div class="tp-en-ans-row"><span class="tp-en-reveal" data-tp-peek="${i}" title="点此收起"><strong class="tp-word">${escapeHtml(info.w)}</strong><span class="kind-pill ${info.k === 'phrase' ? 'k-phrase' : ''}">${info.k === 'phrase' ? '词组' : '单词'}</span></span><button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(info.w)}" title="查牛津离线词典">📖</button>${vlPeekHtml}</div>${spIpaInline}`
              : `<button type="button" class="tp-peek-pill" data-tp-peek="${i}">${info.wc > 1 ? `👁 英文 · ${info.wc}词` : '👁 英文'}</button>`;
            if (on && mod === 'speaking' && typeof hydrateSpeakingIpaDom === 'function') hydrateSpeakingIpaDom(ab);
          }
        } else {
          const mb = card.querySelector('.tp-mean');
          if (mb) {
            mb.innerHTML = on ? ((st._previewMeans && st._previewMeans[i]) || '') : `<button type="button" class="tp-peek-pill" data-tp-peek="${i}">👁 释义</button>`;
            if (on) { mb.dataset.tpPeek = String(i); mb.title = '点此收起'; }
            else { delete mb.dataset.tpPeek; mb.removeAttribute('title'); }
          }
          const posSlot = card.querySelector('.tp-head-pos');
          if (posSlot) {
            posSlot.innerHTML = on ? ((st._previewPosHtml && st._previewPosHtml[i]) || '') : '';
          }
        }
        return;
      }
      const card = e.target && e.target.closest && e.target.closest('.tp-item');
      if (!card) return;
      if (e.target.closest('button, a, input, select, textarea, summary, [data-tp-peek], [data-open-dict], [data-open-visual-lex], [data-speak], [data-speak-word], [data-speak-text], [data-wf-more], .wf-strip')) return;
      if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
      if (card.hasAttribute('data-tp-en-hidden')) return;
      const w = card.dataset.tpWord || '';
      if (!w) return;
      if (typeof speakWord === 'function') speakWord(w, { rate: 1.0 });
      else if (typeof speakText === 'function') speakText(w, { rate: 1.0 });
      pulseSpeakingCard(card, tpGrid);
    });
    const startHandler = () => {
      const shouldResumeSp = mod === 'speaking' && Boolean(st._wasTimerRunningBeforeExit);
      st.previewOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
      st.exitConfirmOpen = false;
      st._previewScrollTop = 0;
      if (mod === 'speaking') st._wasTimerRunningBeforeExit = false;
      renderTrainerStageOnly(mod);
      if (shouldResumeSp) startSpeakingTrainerTimer(st);
      if (focusInputId) {
        const inpEl = byId(focusInputId);
        if (inpEl) setTimeout(() => _trFocusIfKbd(inpEl), 20);
      }
    };
    const exitHandler = () => (st._isReadyLobby ? performTrainerExit(mod) : startHandler());
    onClickId('btn-tp-start', startHandler);
    onClickId('btn-tp-start-foot', startHandler);
    onClickId('btn-tp-exit', exitHandler);
    onClickId('btn-tp-exit-foot', exitHandler);
    const prefChk = byId('chk-tp-lobby-pref');
    if (prefChk) {
      prefChk.addEventListener('change', () => {
        if (typeof saveUiMemory === 'function') {
          saveUiMemory({ skipReadyLobby: !prefChk.checked });
        }
        showToast(prefChk.checked ? '已开启：直达本组前先进入缓冲预热页' : '已关闭：直达本组将直接进入练习');
      });
    }
    container.querySelectorAll('.tp-tts[data-speak]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const w = btn.dataset.speak || '';
        if (w) { speakWord(w, { rate: 1.0 }); pulseSpeakingCard(btn.closest('.tp-item'), tpGrid); }
      });
    });
    if (mod === 'speaking' && typeof hydrateSpeakingIpaDom === 'function') hydrateSpeakingIpaDom(container);
  }

  function pulseSpeakingCard(card, scope) {
    if (!card) return;
    if (scope) scope.querySelectorAll('.is-speaking').forEach(el => {
      if (el !== card) { if (el._spkT) { clearTimeout(el._spkT); el._spkT = 0; } el.classList.remove('is-speaking'); }
    });
    if (card._spkT) clearTimeout(card._spkT);
    card.classList.remove('is-speaking');
    void card.offsetWidth;
    card.classList.add('is-speaking');
    card._spkT = setTimeout(() => { card.classList.remove('is-speaking'); card._spkT = 0; }, 460);
  }

  function bindTrainerSpeakBtns(container) {
    container.querySelectorAll('[data-speak]:not(.tp-tts)').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const w = btn.dataset.speak || '';
      if (w) {
        speakWord(w, { rate: 1.0 });
        const row = btn.closest('.sp-idiom-row, .phrase-chip');
        if (row) pulseSpeakingCard(row, container);
      }
    }));
    container.querySelectorAll('[data-speak-sentence],[data-speak-text]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const t = btn.dataset.speakSentence || btn.dataset.speakText || '';
      if (t) {
        speakText(t, { rate: btn.dataset.speakSentence ? 0.96 : 1.0 });
        pulseSpeakingCard(btn, container);
      }
    }));
    container.querySelectorAll('.sp-idiom-row[data-idiom-speak]').forEach(row => row.addEventListener('click', e => {
      if (e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, summary, [data-speak], [data-speak-text]')) return;
      if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
      const w = row.dataset.idiomSpeak || '';
      if (!w) return;
      speakWord(w, { rate: 1.0 });
      pulseSpeakingCard(row, container);
    }));
  }

  let _trainerRemoteBanner = null;

  function clearTrainerRemoteBanner() {
    _trainerRemoteBanner = null;
    if (typeof document !== 'undefined') {
      const el = document.getElementById('trainer-remote-banner');
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
  }
  if (typeof window !== 'undefined') window.clearTrainerRemoteBanner = clearTrainerRemoteBanner;

  function renderTrainerRemoteBannerHtml(mod) {
    if (!_trainerRemoteBanner || _trainerRemoteBanner.mod !== mod) return '';
    const cnt = Math.max(0, Number(_trainerRemoteBanner.count) || 0);
    const lbl = cnt > 0
      ? `另一端已同步更新 ${cnt} 词 · 点击刷新队列`
      : (_trainerRemoteBanner.changedPlan ? '另一端已同步更新备考计划 · 点击刷新队列' : '另一端已同步更新学习进度 · 点击刷新队列');
    return `
      <div class="trainer-remote-banner" id="trainer-remote-banner" role="status" aria-live="polite">
        <button type="button" class="trb-refresh-btn" id="btn-trainer-remote-refresh">🔄 ${escapeHtml(lbl)}</button>
        <button type="button" class="trb-dismiss-btn" id="btn-trainer-remote-dismiss" title="忽略本次提示" aria-label="关闭同步提醒">✕</button>
      </div>
    `;
  }

  function bindTrainerRemoteBanner(scopeEl, mod) {
    const root = scopeEl || (typeof document !== 'undefined' ? document : null);
    if (!root) return;
    const refreshBtn = typeof root.querySelector === 'function' ? root.querySelector('#btn-trainer-remote-refresh') : byId('btn-trainer-remote-refresh');
    const dismissBtn = typeof root.querySelector === 'function' ? root.querySelector('#btn-trainer-remote-dismiss') : byId('btn-trainer-remote-dismiss');
    if (refreshBtn && !refreshBtn.dataset.trbBound) {
      refreshBtn.dataset.trbBound = '1';
      refreshBtn.addEventListener('click', e => {
        e.stopPropagation();
        const activeMod = mod || (typeof currentModule !== 'undefined' ? currentModule : '');
        const stCur = trainerState && activeMod ? trainerState[activeMod] : null;
        if (activeMod === 'speaking' && stCur && (stCur.isRecording || (typeof window !== 'undefined' && window.spEchoEngine && typeof window.spEchoEngine.isRecording === 'function' && window.spEchoEngine.isRecording()))) {
          if (typeof showToast === 'function') showToast('录音进行中，请先停止后再刷新同步队列');
          return;
        }
        clearTrainerRemoteBanner();
        const fresh = typeof getMergedData === 'function' ? getMergedData() : null;
        if (fresh && activeMod && stCur) {
          if (activeMod === 'speaking' && stCur.mode !== 'studio') {
            if (typeof initSpeakingFlashQueue === 'function') initSpeakingFlashQueue(fresh, { preservePreview: true });
          } else if (stCur.source === 'due' && typeof reinitModuleDueQueue === 'function') {
            reinitModuleDueQueue(fresh, activeMod, { preservePreview: true });
          }
        }
        if (typeof renderAll === 'function') renderAll();
        else if (activeMod) renderTrainerStageOnly(activeMod);
        if (typeof showToast === 'function') showToast('✅ 已刷新至另一端最新同步队列');
      });
    }
    if (dismissBtn && !dismissBtn.dataset.trbBound) {
      dismissBtn.dataset.trbBound = '1';
      dismissBtn.addEventListener('click', e => {
        e.stopPropagation();
        clearTrainerRemoteBanner();
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.__onLanRemoteStateUpdated = function onLanRemoteStateUpdated(info) {
      if (typeof currentView === 'undefined' || currentView !== 'train') return false;
      if (typeof currentModule === 'undefined' || !MODULE_ORDER.includes(currentModule)) return false;
      const d = (info && typeof info === 'object') ? info : {};
      const changedMods = Array.isArray(d.changedMods) ? d.changedMods : (Array.isArray(d.mods) ? d.mods : []);
      const changedSrsCount = Math.max(0, Number(d.changedSrsCount != null ? d.changedSrsCount : (d.changedCount != null ? d.changedCount : 0)) || 0);
      const changedPlan = Boolean(d.changedPlan);
      try {
        if (typeof getMergedData === 'function') updateTrainerChromeBadges(getMergedData(), currentModule);
        if (typeof refreshLanSyncPillUi === 'function') refreshLanSyncPillUi();
      } catch (e) {}
      const affectsCurrent = !changedMods.length || changedMods.includes(currentModule) || changedPlan;
      if (!affectsCurrent && changedSrsCount === 0) return false;

      const prevCnt = (_trainerRemoteBanner && _trainerRemoteBanner.mod === currentModule)
        ? Math.max(0, Number(_trainerRemoteBanner.count) || 0)
        : 0;
      _trainerRemoteBanner = {
        mod: currentModule,
        count: prevCnt + changedSrsCount,
        changedPlan: Boolean(changedPlan || (_trainerRemoteBanner && _trainerRemoteBanner.changedPlan)),
        changedMods,
        ts: Date.now()
      };

      if (typeof document !== 'undefined') {
        const bannerHtml = renderTrainerRemoteBannerHtml(currentModule);
        const host = document.getElementById('trainer-remote-banner-host');
        if (host) {
          host.innerHTML = bannerHtml;
          bindTrainerRemoteBanner(host, currentModule);
        } else {
          const existing = document.getElementById('trainer-remote-banner');
          if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
          const stageHost = document.getElementById('trainer-stage-host');
          if (stageHost && stageHost.parentNode && typeof document.createElement === 'function') {
            const wrap = document.createElement('div');
            wrap.id = 'trainer-remote-banner-host';
            wrap.innerHTML = bannerHtml;
            stageHost.parentNode.insertBefore(wrap, stageHost);
            bindTrainerRemoteBanner(wrap, currentModule);
          }
        }
      }
      return true;
    };
  }

  function renderTrainerCompactHead(data, mod, cp, opts) {
    const o = opts || {};
    const todayPillInfo = formatTrainerTodayPillInfo(data);

    let cpPillHtml = '';
    if (cp && cp.activeTier) {
      const st = trainerState[mod];
      const cpPartId = (cp.activePart && cp.activePart.id) || cp.activePartId || null;
      const cpPartText = cp.activePartLabel || (cp.activePart && cp.activePart.part) || '';
      const shortTag = cpPartText ? `${cp.activeTier} · ${cpPartText}` : cp.activeTier;
      let isSynced = false;
      if (mod === 'speaking') {
        isSynced = st && st.mode === 'flash'
          ? Boolean(st.flashSource === 'pack' && (!cpPartId || st.flashPackId === cpPartId))
          : Boolean(st && (!cpPartId || st.packId === cpPartId));
      } else {
        isSynced = Boolean(st && st.source === 'pack' && (!cpPartId || st.packId === cpPartId));
      }
      if (isSynced) {
        cpPillHtml = `<span class="tch-pill is-cp" title="当前正在练习计划节奏点">${escapeHtml(`🧭 ${shortTag}`)}</span>`;
      } else {
        cpPillHtml = `<button type="button" class="tch-pill is-diverged" data-trainer-snap-cp="${escapeHtml(mod)}" title="点击一键切回今日计划节奏点">📍 切回 ${escapeHtml(shortTag)}</button>`;
      }
    }

    const curAcc = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
    const accMeta = (typeof ACCENT_META !== 'undefined' && ACCENT_META[curAcc]) || { short: '🇬🇧 英', label: '英式英语 (UK)' };

    const kbdPopHtml = o.kbdTips ? `
      <details class="tch-kbd-pop">
        <summary title="查看键盘快捷键">⌨️ 快捷键</summary>
        <div class="tch-kbd-card">
          ${o.kbdTips}
          <div class="tch-kbd-divider"></div>
          <span><span class="kbd-key">${escapeHtml(_trFmtKbd('Esc'))}</span>暂停 / 退出练习</span>
          <span><span class="kbd-key">${escapeHtml(_trFmtKbd('Ctrl+K'))}</span>全局快查</span>
          <span><span class="kbd-key">${escapeHtml(_trFmtKbd('Alt+D'))}</span>离线词典</span>
          <span><span class="kbd-key">${escapeHtml(_trFmtKbd('Alt+N'))}</span>随手记笔记</span>
          <span><span class="kbd-key">${escapeHtml(_trFmtKbd('Alt+0~5'))}</span>切科/考场</span>
        </div>
      </details>
    ` : '';

    const noteTitle = _trIsTouch() ? '随手记一条本科技巧或避坑点' : `随手记一条本科技巧或避坑点（${_trFmtKbd('Alt+N')}）`;
    const cmdpTitle = _trIsTouch() ? '全局快查与命令面板' : `全局快查与命令面板（${_trFmtKbd('Ctrl+K')}）`;
    const showSyncDot = typeof isNetworkOriginAvailable === 'function' && isNetworkOriginAvailable();
    const syncDotHtml = showSyncDot
      ? '<button type="button" class="trainer-mini-tool trainer-sync-dot lan-sync-dot-mirror" id="btn-trainer-sync-dot" title="局域网同步状态 · 点击查看详情" aria-label="同步状态"><span class="tsd-dot" aria-hidden="true"></span><span class="tsd-text">同步</span></button>'
      : '';
    const miniToolsHtml = `
      ${syncDotHtml}
      <button type="button" class="trainer-mini-tool" data-cycle-accent="1" title="切换发音口音（当前：${escapeHtml(accMeta.label)}，点击循环英/美/澳）">${escapeHtml(accMeta.short)}</button>
      <button type="button" class="trainer-mini-tool" data-open-audio-diag="1" title="语音体检、音色切换与本地音频挂载">🩺 语音体检</button>
      ${typeof renderMasterVolumeBtnHtml === 'function' ? renderMasterVolumeBtnHtml('trainer-vol-btn') : ''}
      <button type="button" class="trainer-mini-tool" data-trainer-quick-note="${escapeHtml(mod)}" title="${escapeHtml(noteTitle)}">💡 记一条</button>
      <button type="button" class="trainer-mini-tool is-icon" data-open-cmdp="1" title="${escapeHtml(cmdpTitle)}" aria-label="全局快查">🔍</button>
    `;

    const rt = trainerReturnTarget || { label: '今日学习' };
    const exitTitle = `暂停并退出当前练习，返回${rt.label || '今日学习'}（已练进度自动保存${_trIsTouch() ? '' : `，快捷键 ${_trFmtKbd('Esc')}`}）`;

    return `
      <div class="trainer-compact-head">
        <div class="tch-left">
          <button type="button" class="trainer-exit-btn" data-trainer-exit="${escapeHtml(mod)}" title="${escapeHtml(exitTitle)}">← 退出</button>
          <strong class="tch-title">${o.title || ''}</strong>
          ${o.modeTabsHtml || ''}
        </div>
        <div class="tch-right">
          ${cpPillHtml}
          <span class="tch-pill is-today" id="tch-today-pill" title="${escapeHtml(todayPillInfo.title)}">
            ${todayPillInfo.innerHtml}
          </span>
          ${kbdPopHtml}
          ${miniToolsHtml}
          ${o.extraRightHtml || ''}
        </div>
      </div>
      ${renderTrainerExitBarHtml(mod)}
      <div id="trainer-remote-banner-host">${renderTrainerRemoteBannerHtml(mod)}</div>
    `;
  }

  function bindTrainerStageResumeDismiss(container, mod) {
    if (!container) return;
    container.querySelectorAll('[data-dismiss-resume]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const targetMod = btn.dataset.dismissResume || mod;
        if (trainerState && trainerState[targetMod]) {
          trainerState[targetMod]._resumeNoticeDismissed = true;
        }
        const bar = btn.closest('.trainer-resume-slim');
        if (bar) bar.remove();
      });
    });
  }

  function bindTrainerStageBadge(container, mod) {
    container.querySelectorAll('[data-trainer-snap-cp]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetMod = btn.dataset.trainerSnapCp || mod;
        syncModuleToCheckpoint(targetMod, 'train');
        const stTarget = trainerState && trainerState[targetMod];
        if (stTarget && typeof shouldOpenReadyLobby === 'function' && shouldOpenReadyLobby() && !_trIsReviewSource(targetMod, stTarget)) {
          if (targetMod === 'speaking' && stTarget.mode === 'flash') {
            stTarget.flashPreviewOpen = true;
            stTarget._isReadyLobby = true;
            stTarget._pendingLobby = false;
          } else {
            openTrainerReadyLobby(targetMod);
            stTarget._pendingLobby = false;
          }
        }
        renderAll();
        showToast('已切回当前计划节奏点！');
      });
    });
    container.querySelectorAll('[data-trainer-quick-note]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const targetMod = btn.dataset.trainerQuickNote || mod;
        if (typeof openQuickNoteModal === 'function') {
          openQuickNoteModal({ mode: 'tip', mod: targetMod });
        }
      });
    });
    container.querySelectorAll('[data-trainer-exit]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        requestTrainerExit(btn.dataset.trainerExit || mod);
      });
    });
    container.querySelectorAll('[data-exit-resume]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        resumeTrainerFromExit(btn.dataset.exitResume || mod);
      });
    });
    container.querySelectorAll('[data-exit-preview]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const m = btn.dataset.exitPreview || mod;
        if (trainerState && trainerState[m]) {
          trainerState[m].exitConfirmOpen = false;
          if (m === 'speaking' && trainerState[m].mode === 'flash') {
            trainerState[m].flashPreviewOpen = true;
          } else {
            trainerState[m].previewOpen = true;
            trainerState[m]._isReadyLobby = false;
          }
        }
        renderAll();
      });
    });
    container.querySelectorAll('[data-exit-confirm]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        performTrainerExit(btn.dataset.exitConfirm || mod);
      });
    });
    container.querySelectorAll('#btn-trainer-sync-dot, .trainer-sync-dot').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof openLanSyncModal === 'function') openLanSyncModal();
      });
    });
    if (typeof refreshLanSyncPillUi === 'function') {
      try { refreshLanSyncPillUi(); } catch (e) {}
    }
    bindTrainerRemoteBanner(container, mod);
  }

  // --- 3A. Listening Blind Spelling Trainer ---
  function extractListeningRadarItems(data) {
    const items = [];
    const seen = new Set();
    const pushItem = (w, m, tip) => {
      const cleanW = stripRich(w).replace(/\(.*?\)/g, '').trim();
      if (!cleanW || cleanW.length < 2) return;
      const key = cleanW.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ w: cleanW, m: stripRich(m) || '听力高频考点词', k: cleanW.includes(' ') ? 'phrase' : 'word', tip: stripRich(tip) || '' });
    };

    data.knowledge.filter(k => k.module === 'listening' && k.type === 'table').forEach(kb => {
      (kb.rows || []).forEach(r => {
        const rawWords = stripRich(r[0] || '').split('/').map(s => s.trim()).filter(Boolean);
        rawWords.forEach(rw => pushItem(rw, r[3] || '听力拼写雷达', r[1] || r[2] || ''));
      });
    });

    data.notes.filter(n => n.module === 'listening' && n.listeningCard && Array.isArray(n.listeningCard.dictationItems)).forEach(n => {
      n.listeningCard.dictationItems.forEach(di => {
        (di.blanks || []).forEach(b => pushItem(b, n.title || '精听填空词', di.phoneticTip || di.trap || ''));
      });
    });
    return items;
  }

  function initListeningQueue(data, opts) {
    const st = trainerState.listening;
    const lob = consumePendingLobby(st, opts);
    const modPacks = data.packs.filter(p => p.module === 'listening');
    if (st.source === 'pack' && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks.length ? modPacks[0].id : null;
    }

    let rawList = [];
    if (st.source === 'customErrors' && Array.isArray(st.customErrorItems) && st.customErrorItems.length) {
      rawList = st.customErrorItems;
    } else if (st.source === 'starter60') {
      if (st.starterBatch === '0-20') rawList = LISTENING_STARTER_60.slice(0, 20);
      else if (st.starterBatch === '20-40') rawList = LISTENING_STARTER_60.slice(20, 40);
      else if (st.starterBatch === '40-60') rawList = LISTENING_STARTER_60.slice(40, 60);
      else rawList = shuffleArray(LISTENING_STARTER_60).slice(0, 20);
    } else if (st.source === 'radar') {
      rawList = extractListeningRadarItems(data);
    } else if (st.source === 'due') {
      const packLookup = new Map();
      modPacks.forEach(pk => (pk.items || []).forEach(it => {
        const key = String(it.w || '').trim().toLowerCase();
        if (key && !packLookup.has(key)) packLookup.set(key, { ...it, _packTier: pk.tier || 'T2' });
      }));
      const part = getSafeDailyReviewPartition(data, 'listening');
      const srcEntries = st.dueIncludeBuffered ? part.fullOrderedList : part.requiredList;
      const mappedPool = srcEntries.map(e => {
        const ref = packLookup.get(String(e.w || '').trim().toLowerCase()) || null;
        const typoNote = (e.recentTypos && e.recentTypos.length) ? `历史误拼：${e.recentTypos.join(' / ')}` : '';
        const combinedTip = [typoNote, ref && ref.tip].filter(Boolean).join(' · ') || '来自 6 档艾宾浩斯待攻克队列';
        const resolvedM = e.m || (ref && ref.m) || (typeof resolveWordMeaningQuick === 'function' ? resolveWordMeaningQuick('listening', e.w, { asyncBackfill: true, merged: data }) : '');
        return {
          w: e.w,
          m: resolvedM,
          k: e.k || (ref && ref.k) || (String(e.w || '').includes(' ') ? 'phrase' : 'word'),
          t: (ref && (ref.t || ref._packTier)) || 'T2',
          tip: combinedTip,
          usage: (ref && ref.usage) || null
        };
      });
      const dueSz = normalizeDueChunkSize(st.dueChunkSize);
      st.dueChunkSize = dueSz;
      st.dueFullPool = mappedPool;
      st.dueChunks = sliceItemsIntoChunks(mappedPool, dueSz);
      const reqChunkIdx = (opts && typeof opts.dueChunkIdx === 'number' && !isNaN(opts.dueChunkIdx))
        ? opts.dueChunkIdx
        : (st.dueChunkIdx || 0);
      st.dueChunkIdx = st.dueChunks.length ? Math.max(0, Math.min(st.dueChunks.length - 1, reqChunkIdx)) : 0;
      rawList = st.dueChunks[st.dueChunkIdx] || [];
      stampDueQueuePartitionMeta(data, 'listening', st, part, srcEntries);
    } else if (st.source === 'pack') {
      clearDueQueuePartitionMeta(st);
      const pk = modPacks.find(p => p.id === st.packId) || modPacks[0];
      if (pk) {
        st.packId = pk.id;
        rawList = (pk.items || []).map(it => ({ w: it.w, m: it.m, k: it.k, tip: it.tip || '' }));
      }
    } else {
      clearDueQueuePartitionMeta(st);
    }

    if (st.source === 'pack' && rawList.length) {
      const prio = prioritizeUnfinishedPackItems(rawList, 'listening', data.srs || {});
      rawList = prio.items;
      st.resumeInfo = prio.meta;
    } else {
      st.resumeInfo = null;
    }

    st.queue = rawList.map(it => ({
      w: it.w,
      m: it.m,
      k: it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word'),
      t: it.t || '',
      tip: it.tip || '',
      usage: it.usage || null,
      everWrong: false,
      consecutiveOk: 0
    }));
    st.checked = false;
    st.lastInput = '';
    st.lastOk = false;
    st.lastVariantNote = '';
    st.lastTiming = null;
    st.roundTimeSum = 0;
    st.roundTimeCount = 0;
    st.roundTimedOut = 0;
    st.roundGaveUp = 0;
    st.sessionRight = 0;
    st.sessionTotal = 0;
    st.history = [];
    st.reviewPos = -1;
    applyInitLobby(st, lob);
    st._resumeNoticeDismissed = false;
    st._checkedAt = 0;
    st._playNonce = (st._playNonce || 0) + 1;
    st._autoPlayedFor = '';
  }

  function getListeningItemKey(st, item) {
    if (!st || !item) return '';
    return `L:${st._playNonce || 0}:${st.sessionTotal || 0}:${item.w}`;
  }

  function playListeningWordWithTimer(item, lKey, opts) {
    const st = trainerState.listening;
    if (!item || !item.w) return { ok: false };
    const o = opts && typeof opts === 'object' ? opts : {};
    const rate = Number(o.rate) > 0 ? Number(o.rate) : (st.speed || 1.0);
    const key = lKey || getListeningItemKey(st, item);
    if (o.isManual && drillTimer.pausedByReload) {
      drillTimer.pausedByReload = false;
    }
    const shouldHoldTimer = Boolean(
      o.holdTimer !== false
      && !st.checked
      && !(typeof st.reviewPos === 'number' && st.reviewPos >= 0)
      && drillTimer.key === key
      && drillTimer.elapsedMs === 0
      && !drillTimer.running
      && getTrainerTimerMode('listening') !== 'off'
    );
    const estMs = Math.max(4200, Math.min(10000, Math.round((String(item.w).length * 260 + 2000) / Math.max(0.6, rate))));

    if (shouldHoldTimer) {
      const budget = getDrillBudgetSec('listening', 'spell', item);
      syncDrillTimerForActiveView('listening', key, budget, true, { waitForAudio: true });
    }

    const spOpts = {
      rate,
      onStart: () => {
        if (shouldHoldTimer) markDrillTimerAudioStarted(key, estMs);
      },
      onEnd: () => {
        if (shouldHoldTimer) releaseDrillTimerAudioWait(key);
      },
      onError: () => {
        if (shouldHoldTimer) markDrillTimerAudioBlocked(key);
      }
    };

    let res = { ok: false };
    if (typeof speakWord === 'function') res = speakWord(item.w, spOpts) || { ok: false };
    else if (supportsTTS && typeof speakEnglish === 'function') res = speakEnglish(item.w, spOpts) || { ok: false };

    if (!res.ok && shouldHoldTimer) {
      if (supportsTTS) markDrillTimerAudioBlocked(key);
      else releaseDrillTimerAudioWait(key);
    }
    return res;
  }

  function renderListeningStageHtml(data, modPacks) {
    const st = trainerState.listening;
    if (!Array.isArray(st.history)) st.history = [];
    if (typeof st.reviewPos !== 'number') st.reviewPos = -1;
    if (st.reviewPos >= st.history.length) st.reviewPos = st.history.length ? st.history.length - 1 : -1;

    const isReviewingHistory = st.reviewPos >= 0 && Boolean(st.history[st.reviewPos]);
    const revEntry = isReviewingHistory ? st.history[st.reviewPos] : null;
    const cur = st.queue[0] || null;
    const loopCount = st.queue.filter(q => q.everWrong).length;
    const lDuePart = getSafeDailyReviewPartition(data, 'listening');
    const dueTypoBarHtml = st.source === 'due' ? renderTypoPatternBarHtml(data, 'listening') : '';

    if (st.previewOpen && st.queue.length) {
      const curPackObj = findCurPack(st, modPacks);
      const pkLbl = curPackObj ? `${curPackObj.tier} · ${curPackObj.part} · ${curPackObj.title}` : '听力本组词表';
      return dueTypoBarHtml + renderTrainerGroupPreviewPanel('listening', st.queue, st, pkLbl);
    }
    if (isReviewingHistory && revEntry && revEntry.item) {
      const rItem = revEntry.item;
      const diffMarkup = buildCharDiffHtml(revEntry.lastInput, rItem.w);
      const rSrsRec = (data.srs && data.srs[srsKey('listening', rItem.w)]) || null;
      const rLv = rSrsRec ? (Number(rSrsRec.level) || 0) : (revEntry.lastOk ? 3 : 1);
      const rActiveSrs = rLv >= 3 ? 3 : (rLv === 2 ? 2 : (rLv === 1 ? 1 : 0));
      const hasPrevHist = st.reviewPos > 0;
      const hasNextHist = st.reviewPos + 1 < st.history.length;
      const rTransferHtml = revEntry.lastOk ? renderSlaTransferChipHtml(data, 'listening', rItem.w, rLv) : '';
      return `
        ${dueTypoBarHtml}
        ${(st.source === 'pack' && st.resumeInfo && st.resumeInfo.isPartialResume) ? renderTrainerResumeCueBanner(st.resumeInfo, '听力词', 'listening') : ''}
        ${(st.sessionTotal === 0 && !st.checked && st.queue.length > 0) ? renderTrainerPreStartStrip(st.queue.length, '听力词') : ''}
        <div class="trainer-stage">
          <div class="trainer-review-banner">
            <span>🔙 正在回看已练词（第 <strong>${st.reviewPos + 1}</strong> / ${st.history.length} 条）· 可随时复听发音、查看用法或微调记忆等级</span>
            <div class="trainer-nav-inline">
              <button type="button" class="btn btn-sm" id="btn-listen-prev" ${hasPrevHist ? '' : 'disabled'}>← 更早一词</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-listen-return-live">${cur ? '返回当前待拼词 →' : '返回结算页 →'}</button>
            </div>
          </div>
          <div class="audio-panel">
            ${supportsTTS ? `<button type="button" class="btn btn-primary" id="btn-listen-play">🔊 重听此词${_trKbdHint('Space', { prefix: '（', suffix: '）' })}</button>` : ''}
            <span style="font-size:12px;color:var(--ink-faint);">当时输入：<code>${escapeHtml(revEntry.lastInput || '（看答案）')}</code></span>
          </div>
          <div class="diff-box ${revEntry.lastOk ? 'is-ok' : 'is-bad'}">
            <strong style="font-size:13.5px;color:${revEntry.lastOk ? 'var(--accent-deep)' : 'var(--clay)'};">
              ${revEntry.lastOk ? '✓ 当时拼写正确' : '✗ 当时拼写存在偏差'}
            </strong>
            <div class="diff-chars">${diffMarkup}</div>
            <div class="listen-std-row">
              <strong>标准拼写：</strong><span class="good-chip">${escapeHtml(rItem.w)}</span>
              ${renderLeechPillHtml(data, 'listening', rItem.w)}
              <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(rItem.w)}" title="查牛津离线词典">📖</button>
              ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(rItem.w, { allowFamilyFallback: true }) : ''}
              <span class="listen-std-meaning">${typeof formatVocabMeaning === 'function' ? formatVocabMeaning(rItem.m, 'inline', { w: rItem.w, tip: rItem.tip, k: rItem.k, showCountability: true }) : escapeHtml(rItem.m)}</span>
            </div>
            ${typeof renderVocabUsageStrip === 'function' ? renderVocabUsageStrip(rItem.w, rItem.m, rItem.tip, rItem.k, false) : ''}
            ${typeof renderWordMorphologyStrip === 'function' ? renderWordMorphologyStrip(rItem.w, rItem.m, rItem.k, { compact: false, maxDerivs: 5 }) : ''}
            ${revEntry.lastVariantNote ? `<div style="font-size:12px;color:var(--accent-deep);">💡 ${escapeHtml(revEntry.lastVariantNote)}</div>` : ''}
            ${rItem.tip ? `<div style="font-size:12.5px;color:var(--ink-muted);">📌 记忆要点：${formatRich(rItem.tip)}</div>` : ''}
            ${rTransferHtml}
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:6px;border-top:1px dashed var(--line);">
              ${srsBtnsHtml('data-train-srs', rActiveSrs, '1 生疏 (0天)', '2 模糊 (1天)', '3 牢记 (进阶)')}
              <div class="trainer-nav-inline">
                ${hasNextHist
                  ? `<button type="button" class="btn btn-primary btn-sm" id="btn-listen-review-next">下一条历史${_trKbdHint('Enter', { paren: true, space: true })} →</button>`
                  : `<button type="button" class="btn btn-primary btn-sm" id="btn-listen-return-live-2">${cur ? `回到当前词${_trKbdHint('Enter', { paren: true, space: true })} →` : `返回结算页${_trKbdHint('Enter', { paren: true, space: true })} →`}</button>`}
              </div>
            </div>
          </div>
        </div>
      `;
    }
    if (!cur) {
      const rate = st.sessionTotal ? Math.round((st.sessionRight / st.sessionTotal) * 100) : 100;
      const nextPack = (st.source === 'pack' && st.packId) ? getNextPackForModule(data, 'listening', st.packId) : null;
      const completedScope = (!nextPack && st.source === 'pack' && st.packId) ? hasOutOfScopePacksAfter(data, 'listening', st.packId) : null;
      const curPackObj = findCurPack(st, modPacks);
      const isDueMode = st.source === 'due';
      const lAhead = Math.max(0, Number(lDuePart && lDuePart.aheadDays) || 0);
      const lSnap = isDueMode && typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
      const lNoNew = Boolean((lDuePart && lDuePart.isLightDay) || (lSnap && (lSnap.isLightDay || lSnap.isOffDay)) || (lSnap && lSnap.checkpoints && lSnap.checkpoints.listening && lSnap.checkpoints.listening.mandatoryNew === 0));
      const dueMet = isDueMode && (lDuePart.requiredCount === 0 || lDuePart.reviewQuotaMet);
      const lAheadBanner = (isDueMode && dueMet && lAhead > 0)
        ? formatAheadDueCompletionBanner('听力', lDuePart, {
            st,
            sessionPrefix: st.sessionTotal > 0 ? `本轮共作答 ${st.sessionTotal} 次，正确率 ${rate}%。` : ''
          })
        : null;
      const doneHeading = isDueMode
        ? (dueMet
          ? (lAheadBanner ? lAheadBanner.heading : '🎉 听力今日急需复习已达标！')
          : (st.sessionTotal > 0 ? `🎉 本小块听力待复习已完成！（剩余急需 ${lDuePart.requiredCount} 词）` : '当前待复习小块暂无词条'))
        : (st.sessionTotal > 0 ? `🎉 ${curPackObj ? `${escapeHtml(curPackObj.tier)} · ${escapeHtml(curPackObj.part)} ` : '本组'}盲拼已全部完成！` : '当前词源暂无词条');
      const doneDesc = isDueMode
        ? (dueMet
          ? (lAheadBanner
            ? lAheadBanner.desc
            : (lNoNew
              ? (st.sessionTotal > 0
                ? `本轮共作答 ${st.sessionTotal} 次，正确率 ${rate}%。今日听力保底复习已完成，可安心返回今日学习！`
                : `今日听力保底复习已完成${lDuePart.bufferedCount > 0 ? `（另有 ${lDuePart.bufferedCount} 词 L3+ 温和缓冲，可按需选练）` : ''}，可安心返回今日学习！`)
              : (st.sessionTotal > 0
                ? `本轮共作答 ${st.sessionTotal} 次，正确率 ${rate}%。今日听力急需复习已完成，可一键顺滑续刷今日新词！`
                : `今日听力急需复习队列已完成${lDuePart.bufferedCount > 0 ? `（另有 ${lDuePart.bufferedCount} 词 L3+ 温和缓冲，不占新词预算）` : ''}，直接进入今日新词继续推进！`)))
          : `本小块共作答 ${st.sessionTotal} 次，正确率 ${rate}%。所有拼错过的词条均已连续拼对 2 次彻底巩固！`)
        : (st.sessionTotal > 0
          ? `本轮共作答 ${st.sessionTotal} 次，正确率 ${rate}%。所有拼错过的词条均已连续拼对 2 次彻底巩固！`
          : '请点击下方「切换到内置高频 60 词」或选择其他听力词包开始训练。');
      const doneTypoHtml = renderTypoPatternBarHtml(data, 'listening', { expanded: true });
      const crossNextHtml = (isDueMode && lAhead > 0) ? '' : renderCrossModuleNextCtaHtml(data, 'listening');
      return `
        <div class="empty-state" style="padding:30px 20px;">
          <h3>${doneHeading}</h3>
          <p>${doneDesc}</p>
          ${st.sessionTotal > 0 ? renderRoundSpeedSummaryHtml(st) : ''}
          ${doneTypoHtml}
          ${st.sessionTotal > 0 ? scopeDoneHtml(completedScope, '听力') : ''}
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            ${crossNextHtml}
            ${isDueMode ? renderDueDoneActionsHtml(data, 'listening') : ''}
            ${!isDueMode && st.sessionTotal > 0 && nextPack ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-listen-next-pack">▶ 进入下一组：${escapeHtml(nextPack.tier)} · ${escapeHtml(nextPack.part)}${_trKbdHint('Enter', { paren: true, space: true })} →</button>` : ''}
            ${st.history.length ? `<button type="button" class="btn btn-sm" id="btn-listen-prev">← 回看已练词 (${st.history.length})</button>` : ''}
            ${!isDueMode ? `<button type="button" class="btn ${(st.sessionTotal > 0 && nextPack) || crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-listen-again">↻ 再刷一遍本组</button>` : ''}
            ${!isDueMode && st.source !== 'starter60' ? `<button type="button" class="btn btn-sm" id="btn-listen-use-starter">切换到内置高频 60 词</button>` : ''}
          </div>
        </div>
      `;
    }

    const loopBadgeHtml = cur.everWrong
      ? `<span class="loop-badge ${cur.consecutiveOk > 0 ? 'is-progress' : ''}">🔁 错词回炉巩固 · 需连续拼对 2 次过关（当前 ${cur.consecutiveOk}/2）</span>`
      : '';
    const curLeechHtml = renderLeechPillHtml(data, 'listening', cur.w);

    let feedbackHtml = '';
    if (st.checked) {
      const diffMarkup = buildCharDiffHtml(st.lastInput, cur.w);
      const lSrsRec = (data.srs && data.srs[srsKey('listening', cur.w)]) || null;
      const lLv = lSrsRec ? (Number(lSrsRec.level) || 0) : (st.lastOk ? 3 : 1);
      const lActiveSrs = lLv >= 3 ? 3 : (lLv === 2 ? 2 : (lLv === 1 ? 1 : 0));
      const loopHint = !st.lastOk
        ? '已自动加入回炉队列并记录误拼，须连续拼对 2 次才会移出本轮！'
        : (st.lastTiming && st.lastTiming.timedOut
          ? '拼写正确但反应超时，已按软超时记为「模糊 (1天)」强化熟练度，可手动调整'
          : (cur.everWrong
            ? (cur.consecutiveOk >= 2 ? '连续 2 次全对，已彻底巩固移出队列！' : '已连对 1/2 次，稍后再考 1 次即可彻底过关！')
            : (_trIsTouch() ? '一次拼对！可查看用法或微调等级，点击「下一词」继续' : '一次拼对！可查看用法或微调等级，按 Enter 进入下一词')));
      const lTransferHtml = st.lastOk ? renderSlaTransferChipHtml(data, 'listening', cur.w, lLv) : '';

      feedbackHtml = `
        <div class="diff-box ${st.lastOk ? 'is-ok' : 'is-bad'}">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:13.5px;color:${st.lastOk ? 'var(--accent-deep)' : 'var(--clay)'};">
                ${st.lastOk ? '✓ 拼写正确！' : '✗ 存在拼写偏差，请逐字母核对：'}
              </strong>
              ${renderDrillResultSpeedBadge(st.lastTiming, st.lastOk)}
            </span>
            <span style="font-size:12px;color:var(--ink-muted);">${escapeHtml(loopHint)}</span>
          </div>
          <div class="diff-chars">${diffMarkup}</div>
          <div class="listen-std-row">
            <strong>标准拼写：</strong><span class="good-chip">${escapeHtml(cur.w)}</span>
            <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(cur.w)}" title="查牛津离线词典">📖</button>
            ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(cur.w, { allowFamilyFallback: true }) : ''}
            <span class="listen-std-meaning">${typeof formatVocabMeaning === 'function' ? formatVocabMeaning(cur.m, 'inline', { w: cur.w, tip: cur.tip, k: cur.k, showCountability: true }) : escapeHtml(cur.m)}</span>
          </div>
          ${typeof renderVocabUsageStrip === 'function' ? renderVocabUsageStrip(cur.w, cur.m, cur.tip, cur.k, false) : ''}
          ${typeof renderWordMorphologyStrip === 'function' ? renderWordMorphologyStrip(cur.w, cur.m, cur.k, { compact: false, maxDerivs: 5 }) : ''}
          ${st.lastVariantNote ? `<div style="font-size:12px;color:var(--accent-deep);">💡 ${escapeHtml(st.lastVariantNote)}</div>` : ''}
          ${cur.tip ? `<div style="font-size:12.5px;color:var(--ink-muted);">📌 记忆要点：${formatRich(cur.tip)}</div>` : ''}
          ${lTransferHtml}
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:6px;border-top:1px dashed var(--line);">
            ${srsBtnsHtml('data-train-srs', lActiveSrs, '1 生疏 (0天)', '2 模糊 (1天)', '3 牢记 (进阶)')}
            <div class="trainer-nav-inline">
              ${st.history.length ? `<button type="button" class="btn btn-sm" id="btn-listen-prev-foot">← 上一词</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" id="btn-listen-next">下一词${_trKbdHint('Enter', { paren: true, space: true })} →</button>
            </div>
          </div>
        </div>
      `;
    }

    const lBudget = getDrillBudgetSec('listening', 'spell', cur);
    return `
      ${dueTypoBarHtml}
      ${(st.source === 'pack' && st.resumeInfo && st.resumeInfo.isPartialResume) ? renderTrainerResumeCueBanner(st.resumeInfo, '听力词', 'listening') : ''}
      ${(st.sessionTotal === 0 && !st.checked && st.queue.length > 0) ? renderTrainerPreStartStrip(st.queue.length, '听力词') : ''}
      <div class="trainer-stage">
        ${renderDrillTimerTrackHtml('listening', lBudget)}
        <div class="trainer-meta-row">
          <span class="trainer-nav-inline">
            ${st.history.length ? `<button type="button" class="btn-xs-nav" id="btn-listen-prev">← 上一词</button>` : ''}
            <span>队列剩余 <strong>${st.queue.length}</strong> 词${loopCount ? `（含回炉巩固 ${loopCount} 词）` : ''}</span>
            ${curLeechHtml}
          </span>
          <span class="trainer-nav-inline">
            ${renderDrillTimerPillHtml('listening', lBudget, st.checked)}
            <span>本轮正确：${st.sessionRight} / ${st.sessionTotal}</span>
          </span>
        </div>
        <div class="trainer-deck ${st.checked ? 'is-split' : ''}">
          <div class="trainer-pane-left">
            ${loopBadgeHtml}
            <div class="audio-panel">
              ${supportsTTS ? `
                <button type="button" class="btn btn-primary" id="btn-listen-play">🔊 朗读单词${_trKbdHint('Space', { prefix: '（', suffix: '）' })}</button>
                <div class="speed-group" title="调节朗读语速">
                  ${[0.85, 1.0, 1.15, 1.25].map(sp => `<button type="button" class="speed-btn ${st.speed === sp ? 'active' : ''}" data-listen-speed="${sp}">${sp}x</button>`).join('')}
                </div>
              ` : `<span style="font-size:12.5px;color:var(--ochre);">当前浏览器不支持语音合成，已自动为您展示中文释义辅助拼写。</span>`}
              <span style="font-size:12px;color:var(--ink-faint);">字母数提示：${cur.w.replace(/\s+/g, '').length} 字母${cur.w.includes(' ') ? ` · ${cur.w.split(/\s+/).length} 词` : ''}</span>
            </div>
            ${(st.showHintCn || !supportsTTS) ? `
              <div class="listen-hint-meaning">
                <span class="listen-hint-label">释义提示</span>
                ${typeof formatVocabMeaning === 'function' ? formatVocabMeaning(cur.m, 'full', { w: cur.w, tip: cur.tip, k: cur.k, showCountability: true }) : escapeHtml(cur.m)}
              </div>
            ` : `<div style="font-size:12.5px;color:var(--ink-faint);">纯听音盲拼模式已开启（点击上方「朗读单词」听音拼写）</div>`}

            <div class="spell-input-row">
              <input type="text" class="spell-input ${st.checked ? (st.lastOk ? 'is-ok' : 'is-bad') : ''}" id="listen-spell-input"
                value="${escapeHtml(st.lastInput)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"
                placeholder="${_trIsTouch() ? '输入拼写后点击核对...' : '盲拼输入听到的英文单词，按 Enter 核对...'}" ${st.checked ? 'readonly' : ''}>
              ${!st.checked
                ? `<button type="button" class="btn btn-primary" id="btn-listen-submit">核对拼写${_trKbdHint('Enter', { paren: true, space: true })}</button>
                   <button type="button" class="btn" id="btn-listen-giveup">看答案</button>`
                : ''}
            </div>
          </div>
          ${st.checked ? `<div class="trainer-pane-right">${feedbackHtml}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderListeningTrainer(data) {
    const st = trainerState.listening;
    const modPacks = data.packs.filter(p => p.module === 'listening');
    const cp = ensureTrainerAutoAligned(data, 'listening');
    const cpPartId = getCpPartId(cp);
    if (st.source === 'due') ensureDueQueueFresh(data, 'listening');
    if (!st.queue.length && st.sessionTotal === 0) initListeningQueue(data);
    st._pendingLobby = false;

    const kbdTips = `
      <span><span class="kbd-key">Space</span>重听当前词（输入框外）</span>
      <span><span class="kbd-key">Enter</span>提交拼写 / 下一词</span>
      <span><span class="kbd-key">←</span>回看上一词</span>
      <span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span>微调艾宾浩斯评级</span>
    `;

    const lDuePart = getSafeDailyReviewPartition(data, 'listening');
    const sourceOptionsHtml = `
      <select class="filter-select" id="listen-source-sel">
        ${st.customErrorItems.length ? `<option value="customErrors" ${st.source === 'customErrors' ? 'selected' : ''}>本场错词专项回炉（${st.customErrorItems.length} 词）</option>` : ''}
        <option value="starter60" ${st.source === 'starter60' ? 'selected' : ''}>内置起步包：雅思听力高频易错拼写 60 词</option>
        <option value="pack" ${st.source === 'pack' ? 'selected' : ''}>当前模块分级词包（${modPacks.length} 组）</option>
        <option value="radar" ${st.source === 'radar' ? 'selected' : ''}>个人拼写雷达（KB-L-* & 听力笔记）</option>
        <option value="due" ${st.source === 'due' ? 'selected' : ''}>听力待复习错词本（急需 ${lDuePart.requiredCount} 词${lDuePart.bufferedCount > 0 ? ` / 共 ${lDuePart.totalDue}` : ''}）</option>
      </select>
      ${st.source === 'starter60' ? `
        <select class="filter-select" id="listen-batch-sel">
          <option value="0-20" ${st.starterBatch === '0-20' ? 'selected' : ''}>第 1 组（1–20 词 · 租房/校园/日常）</option>
          <option value="20-40" ${st.starterBatch === '20-40' ? 'selected' : ''}>第 2 组（21–40 词 · 健康/交通/学术）</option>
          <option value="40-60" ${st.starterBatch === '40-60' ? 'selected' : ''}>第 3 组（41–60 词 · 场馆/科研/自然）</option>
          <option value="rand20" ${st.starterBatch === 'rand20' ? 'selected' : ''}>60 词随机抽测 20 词</option>
        </select>
      ` : ''}
      ${st.source === 'pack' && modPacks.length ? `
        <select class="filter-select" id="listen-pack-sel">
          ${packOptsHtml(modPacks, st.packId, cpPartId)}
        </select>
      ` : ''}
      <button type="button" class="btn btn-sm" id="btn-listen-restart">重新洗牌本组</button>
      ${st.queue.length ? `<button type="button" class="btn btn-sm ${st.previewOpen ? 'btn-primary' : ''}" id="btn-tp-open">${st.previewOpen ? (st._isReadyLobby ? '▶ 开始练习' : '← 返回练习') : `👀 预习本组词表 (${st.queue.length})`}</button>` : ''}
      ${renderDrillTimerGearHtml('listening')}
      <label class="mode-pill ${st.showHintCn ? 'active' : ''}" id="btn-listen-toggle-cn" style="margin-left:auto;">
        <span>${st.showHintCn ? '中文释义提示：开' : '纯听音盲拼：开'}</span>
      </label>
    `;

    const stageHtml = renderListeningStageHtml(data, modPacks);

    return `
      <div class="trainer-shell">
        ${renderTrainerCompactHead(data, 'listening', cp, {
          title: '🎧 听力盲拼',
          kbdTips
        })}
        <div class="trainer-source-bar">${sourceOptionsHtml}</div>
        ${st.source === 'due' ? renderDueSoftCapBarHtml(data, 'listening', st) : ''}
        <div id="trainer-stage-host" data-trainer-mod="listening">${stageHtml}</div>
      </div>
    `;
  }

  function goPrevListeningWord() {
    const st = trainerState.listening;
    if (!Array.isArray(st.history) || !st.history.length) return;
    if (typeof st.reviewPos !== 'number' || st.reviewPos < 0) {
      st.reviewPos = st.history.length - 1;
    } else if (st.reviewPos > 0) {
      st.reviewPos -= 1;
    } else {
      return;
    }
    renderTrainerStageOnly('listening');
  }

  function advanceListeningReviewOrReturn() {
    const st = trainerState.listening;
    if (!Array.isArray(st.history) || st.reviewPos < 0) return;
    if (st.reviewPos + 1 < st.history.length) {
      st.reviewPos += 1;
    } else {
      st.reviewPos = -1;
    }
    renderTrainerStageOnly('listening');
    if (st.reviewPos === -1 && !st.checked) {
      const inp = byId('listen-spell-input');
      if (inp) _trFocusIfKbd(inp);
    }
  }

  function returnListeningLive() {
    const st = trainerState.listening;
    st.reviewPos = -1;
    renderTrainerStageOnly('listening');
    if (!st.checked) {
      const inp = byId('listen-spell-input');
      if (inp) _trFocusIfKbd(inp);
    }
  }

  function advanceListeningQueue() {
    const st = trainerState.listening;
    if (typeof st.reviewPos === 'number' && st.reviewPos >= 0) {
      advanceListeningReviewOrReturn();
      return;
    }
    if (!st.queue.length) return;
    const cur = st.queue.shift();
    if (!Array.isArray(st.history)) st.history = [];
    st.history.push({
      item: { ...cur },
      lastInput: st.lastInput,
      lastOk: st.lastOk,
      lastVariantNote: st.lastVariantNote
    });
    if (!st.lastOk) {
      cur.everWrong = true;
      cur.consecutiveOk = 0;
      const insertAt = Math.min(st.queue.length, 2);
      st.queue.splice(insertAt, 0, cur);
    } else if (cur.everWrong && cur.consecutiveOk < 2) {
      const insertAt = Math.min(st.queue.length, 3);
      st.queue.splice(insertAt, 0, cur);
    }
    st.checked = false;
    st.lastInput = '';
    st.lastOk = false;
    st.lastVariantNote = '';
    st.lastTiming = null;
    st._checkedAt = 0;
    st._playNonce = (st._playNonce || 0) + 1;
    st._autoPlayedFor = '';
    renderTrainerStageOnly('listening');
    const inp = byId('listen-spell-input');
    if (inp) _trFocusIfKbd(inp);
    scrollTrainerStageIntoView();
  }

  function submitListeningAnswer(forceGiveUp) {
    const st = trainerState.listening;
    const cur = st.queue[0];
    if (!cur || st.checked) return;
    const inp = byId('listen-spell-input');
    const val = forceGiveUp ? '' : (inp ? inp.value.trim() : '');
    if (!forceGiveUp && !val) { showToast('请先输入拼写，或点击「看答案」'); return; }

    const timing = captureDrillTimingResult('listening');
    const res = forceGiveUp ? { ok: false, variantNote: '' } : checkSpellingMatch(val, cur.w);
    st.lastInput = val;
    st.lastOk = res.ok;
    st.lastVariantNote = res.variantNote;
    st.lastTiming = timing;
    st.checked = true;
    st._checkedAt = Date.now();
    st.sessionTotal += 1;
    recordRoundTimingStats(st, timing, { gaveUp: forceGiveUp });

    if (res.ok) {
      st.sessionRight += 1;
      if (cur.everWrong) cur.consecutiveOk += 1;
      const autoLv = timing.timedOut ? 2 : ((cur.everWrong && cur.consecutiveOk < 2) ? 2 : 3);
      setSrsRating('listening', cur.w, cur.m, autoLv, true, true);
    } else {
      cur.everWrong = true;
      cur.consecutiveOk = 0;
      setSrsRating('listening', cur.w, cur.m, 1, true, false, val);
    }
    renderTrainerStageOnly('listening');
    scrollTrainerFeedbackIntoView('.diff-box');
  }

  function bindListeningStage(host, data) {
    const st = trainerState.listening;
    bindTrainerStageResumeDismiss(host, 'listening');
    bindTrainerGroupPreview(host, 'listening', st, 'listen-spell-input');
    bindDrillTimerPill(host);
    bindDueSoftCapControls(host, data, 'listening');
    bindSlaTransferChips(host);
    bindCrossModuleNextBtn(host);

    const lCurItem = st.queue[0] || null;
    const lKey = getListeningItemKey(st, lCurItem);
    const lBudget = lCurItem ? getDrillBudgetSec('listening', 'spell', lCurItem) : 0;
    const lShouldRun = Boolean(lCurItem && !st.checked && !st.previewOpen && !st.exitConfirmOpen && !(typeof st.reviewPos === 'number' && st.reviewPos >= 0));
    const shouldAutoPlay = Boolean(lShouldRun && !drillTimer.pausedByReload && st._autoPlayedFor !== lKey && !isAnyModalOpen() && !document.hidden);
    const lHasAudioChannel = Boolean(supportsTTS || (typeof localAudioStore !== 'undefined' && localAudioStore && localAudioStore.totalFiles > 0));
    syncDrillTimerForActiveView('listening', lKey, lBudget, lShouldRun, { waitForAudio: Boolean(shouldAutoPlay && lHasAudioChannel) });
    if (shouldAutoPlay) {
      st._autoPlayedFor = lKey;
      if (lHasAudioChannel) {
        playListeningWordWithTimer(lCurItem, lKey, { rate: st.speed, isAuto: true });
      }
    }

    onClickId('btn-listen-next-pack', () => { const np = getNextPackForModule(data, 'listening', st.packId); if (np) advanceTrainerToPack(data, 'listening', np); });
    onClickId('btn-listen-again', () => { initListeningQueue(data); renderTrainerStageOnly('listening'); });
    onClickId('btn-listen-use-starter', () => { st.source = 'starter60'; st.manualSourceLock = true; initListeningQueue(data); renderAll(); });

    const playBtn = byId('btn-listen-play');
    const activeListenItem = (typeof st.reviewPos === 'number' && st.reviewPos >= 0 && st.history && st.history[st.reviewPos])
      ? st.history[st.reviewPos].item
      : st.queue[0];
    if (playBtn && activeListenItem) playBtn.addEventListener('click', () => {
      playListeningWordWithTimer(activeListenItem, lKey, { rate: st.speed, isManual: true });
      const inpEl = byId('listen-spell-input');
      if (inpEl && !st.checked) _trFocusIfKbd(inpEl);
    });
    host.querySelectorAll('[data-listen-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.speed = Number(btn.dataset.listenSpeed);
        persistentAudioState.speed = st.speed;
        syncPersistentAudioDock();
        renderTrainerStageOnly('listening');
        if (activeListenItem) {
          playListeningWordWithTimer(activeListenItem, lKey, { rate: st.speed, isManual: true });
        }
      });
    });

    onClickId('btn-listen-prev', goPrevListeningWord);
    onClickId('btn-listen-prev-foot', goPrevListeningWord);
    onClickId('btn-listen-return-live', returnListeningLive);
    onClickId('btn-listen-return-live-2', returnListeningLive);
    onClickId('btn-listen-review-next', advanceListeningReviewOrReturn);

    const inp = byId('listen-spell-input');
    if (inp) {
      if (!st.checked) setTimeout(() => _trFocusIfKbd(inp), 20);
      inp.addEventListener('input', () => {
        if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
        else releaseDrillTimerAudioWait(lKey);
      });
      inp.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (e.code === 'Space' && !st.checked && inp.value === '' && lCurItem) {
          e.preventDefault();
          e.stopPropagation();
          playListeningWordWithTimer(lCurItem, lKey, { rate: st.speed, isManual: true });
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (st.checked) advanceListeningQueue();
          else submitListeningAnswer(false);
        }
      });
    }
    onClickId('btn-listen-submit', () => submitListeningAnswer(false));
    onClickId('btn-listen-giveup', () => submitListeningAnswer(true));
    onClickId('btn-listen-next', advanceListeningQueue);

    bindTrainerSpeakBtns(host);

    host.querySelectorAll('[data-train-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const isRev = typeof st.reviewPos === 'number' && st.reviewPos >= 0 && st.history && st.history[st.reviewPos];
        const target = isRev ? st.history[st.reviewPos].item : st.queue[0];
        if (!target) return;
        const lv = Number(btn.dataset.trainSrs);
        if (!isRev) {
          if (lv === 1) {
            target.everWrong = true;
            target.consecutiveOk = 0;
            st.lastOk = false;
          } else if (lv >= 3) {
            target.everWrong = false;
            target.consecutiveOk = 2;
            st.lastOk = true;
          }
        }
        setSrsRating('listening', target.w, target.m, lv, false);
        showToast(`已调整为「${lv === 3 ? '牢记进阶' : (lv === 2 ? '模糊' : '生疏')}」`);
        renderTrainerStageOnly('listening');
      });
    });
  }

  function bindListeningTrainer(container, data) {
    const st = trainerState.listening;
    bindTrainerStageBadge(container, 'listening');
    bindTrainerPreviewToggleBtn('listening', st, 'listen-spell-input');
    const srcBar = (container.querySelector && container.querySelector('.trainer-source-bar')) || container;
    if (srcBar) bindDrillTimerGear(srcBar, 'listening');
    const scBar = byId('due-softcap-bar-listening');
    if (scBar) bindDueSoftCapControls(scBar, data, 'listening');

    bindTrainerSourceSelects('listening', data, 'listen-source-sel', 'listen-pack-sel', initListeningQueue);
    const batchSel = byId('listen-batch-sel');
    if (batchSel) batchSel.addEventListener('change', () => {
      const fresh = getMergedData();
      const prevBatch = st.starterBatch;
      const nextBatch = batchSel.value;
      st.starterBatch = nextBatch;
      st.manualSourceLock = true;
      const wantLobby = nextBatch !== prevBatch && typeof shouldOpenReadyLobby === 'function' && shouldOpenReadyLobby();
      if (wantLobby) openTrainerReadyLobby('listening');
      initListeningQueue(fresh, { preservePreview: Boolean(st.previewOpen) });
      if (wantLobby) st._pendingLobby = false;
      renderAll();
    });
    onClickId('btn-listen-restart', () => { initListeningQueue(getMergedData()); st.queue = shuffleArray(st.queue); st.resumeInfo = null; renderTrainerStageOnly('listening'); showToast('已重新洗牌本组词条'); });
    onClickId('btn-listen-toggle-cn', () => { st.showHintCn = !st.showHintCn; renderTrainerStageOnly('listening'); });

    bindListeningStage(byId('trainer-stage-host') || container, data);
  }

  // --- 3B. Reading Band 8.5 Trainer (Context Vocab / Paraphrase Match / Blind Anatomy) ---
  function extractReadingKbVocab(data) {
    const items = [];
    const seen = new Set();
    data.knowledge.filter(k => k.module === 'reading' && k.type === 'table').forEach(kb => {
      if (/同义替换|paraphras/i.test(kb.title || '')) return;
      (kb.rows || []).forEach(r => {
        const rawW = stripRich(r[0] || '').replace(/\b(v\.|n\.|adj\.|adv\.|prep\.)\b/gi, '').trim();
        const rawM = stripRich(r[1] || '');
        if (!rawW || !rawM) return;
        const key = rawW.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        items.push({ w: rawW, m: rawM, tip: stripRich(r[2] || ''), t: 'T1', k: rawW.includes(' ') ? 'phrase' : 'word' });
      });
    });
    return items;
  }

  const RP_FB_CN = '建立、设立|引发、导致|监管、监控|脆弱易损|大幅削减|普遍存在|高度依赖|彻底革新|资金短缺|悠久传统|意外后果|逐渐消亡'.split('|');

  function extractReadingParaphrasePairs(data) {
    const pairs = [], seen = new Set(), mm = new Map();
    const zh = s => /[\u4e00-\u9fa5]/.test(s || '');
    const cc = s => stripRich(s || '').replace(/^(?:(?:adj|adv|prep|conj|phrv|phr|vt|vi|v|n)\.\s*\/?\s*)+/i, '').replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, ' ').trim().slice(0, 22);
    const nk = w => String(w || '').toLowerCase().replace(/[（(][^）)]*[）)]/g, '').replace(/^(?:be|is|are|was|were|the|a|an|to)\s+/i, '').replace(/\.{2,}|[^a-z\s-]/g, ' ').replace(/\s+/g, ' ').trim();
    const reg = (w, m) => { const k = nk(w), c = cc(m); if (k && c && zh(c) && !mm.has(k)) mm.set(k, c); };
    (data.packs || []).forEach(pk => (pk.items || []).forEach(it => reg(it.w, it.m)));
    extractReadingKbVocab(data).forEach(it => reg(it.w, it.m));
    const stopW = new Set(['like','other','such','back','from','with','that','this','have','make','take','give','more','most','into','over','than','then','when','what','where','only','very','also','some','many','much','people','thing','things','time','part','year','years','work','used','past','life']);
    const fc = (l, r) => {
      const segs = `${r}/${l}`.split(/[/,;；]/).map(nk).filter(Boolean);
      for (const s of segs) if (mm.has(s)) return mm.get(s);
      const pm = `${r} ${l}`.match(/[（(]([^）)]*[\u4e00-\u9fa5][^）)]*)[）)]/);
      if (pm) return pm[1].trim().slice(0, 24);
      for (const s of segs) for (const [k, v] of mm) if (k.length >= 6 && k.includes(' ') && (` ${s} `).includes(` ${k} `)) return v;
      for (const s of segs) {
        const toks = s.split(/\s+/);
        if (toks.length > 2) continue;
        for (const t of toks) {
          if (t.length < 4 || stopW.has(t)) continue;
          for (const c of [t, t.replace(/ies$/, 'y'), t.replace(/(?:ed|ing|es|s)$/, ''), t.replace(/([a-z])\1(?:ed|ing)$/, '$1'), t.replace(/ed$/, 'e')]) {
            if (c.length >= 4 && !stopW.has(c) && mm.has(c)) return mm.get(c);
          }
        }
      }
      return '';
    };
    const pushPair = (l, r, cr0, nr0) => {
      const cl = stripRich(l).replace(/^["']|["']$/g, '').trim(), cr = stripRich(r).replace(/^["']|["']$/g, '').trim();
      if (!cl || !cr || cl.toLowerCase() === cr.toLowerCase()) return;
      const key = cl.toLowerCase() + '|' + cr.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const ex = (cr0 && zh(cr0) && !/^[\u4e00-\u9fa5、与和及]+类(?:[（(][^）)]*[）)])?$/.test(cr0.trim())) ? cc(cr0) : '';
      const cn = ex || fc(cl, cr) || (nr0 && zh(nr0) ? cc(nr0) : '') || (cr0 && zh(cr0) ? cc(cr0) : '') || '同义替换';
      pairs.push({ id: 'P' + (pairs.length + 1), left: cl, right: cr, cn });
    };
    (data.knowledge || []).filter(k => k.module === 'reading' && k.type === 'table').forEach(kb => {
      if (kb.id === 'KB-R-01' || /同义|替换|paraphras/i.test(kb.title || '')) {
        const ci = (kb.headers || []).findIndex(h => /释义|中文|含义|意思|meaning/i.test(String(h || '')));
        (kb.rows || []).forEach(r => { if (r[0] && r[1]) pushPair(r[0], r[1], ci >= 2 ? r[ci] : (r[2] || ''), r[2] || ''); });
      }
    });
    (data.notes || []).filter(n => n.module === 'reading').forEach(n => {
      const rp = n.readingCard && (n.readingCard.paraphrases || n.readingCard.pairs);
      if (Array.isArray(rp)) rp.forEach(p => { if (p && p.left && p.right) pushPair(p.left, p.right, p.cn || p.meaning || '', p.note || ''); });
      (n.extensions || []).forEach(ext => {
        if (ext.muted) return;
        const val = String(ext.val || '');
        if (val.includes('⇔')) val.split(/[；;]/).forEach(part => {
          const segs = part.split('⇔'); if (segs.length >= 2) pushPair(segs[0], segs[1], '', ext.key || '');
        });
      });
    });
    if (pairs.length < 5) READING_PARAPHRASE_FALLBACK.forEach((fp, i) => pushPair(fp.left, fp.right, fp.cn || RP_FB_CN[i] || '', ''));
    return pairs;
  }

  function buildReadingMcqChoices(items, curIdx, allFallbackItems) {
    const cur = items[curIdx];
    if (!cur) return [];
    const curW = String(cur.w || '').toLowerCase();
    const curK = cur.k || (curW.includes(' ') ? 'phrase' : 'word');
    const isCleanCand = it => it && it.m && String(it.w || '').toLowerCase() !== curW && it.m !== cur.m;

    // Prefer same-pack & same-kind distractors first so choice lengths/styles stay uniform
    // and verbose KB-R note rows never pollute normal pack drills unless pack has < 4 items.
    const samePack = (items || []).filter(isCleanCand);
    const samePackSameKind = samePack.filter(it => (it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word')) === curK);
    const samePackOtherKind = samePack.filter(it => (it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word')) !== curK);
    const fallbackOnly = (allFallbackItems || []).filter(isCleanCand);

    const distractors = [];
    const usedM = new Set([cur.m]);
    const pushFrom = list => {
      shuffleArray(list).forEach(it => {
        if (distractors.length < 3 && !usedM.has(it.m)) {
          usedM.add(it.m);
          distractors.push({ text: it.m, correct: false });
        }
      });
    };
    pushFrom(samePackSameKind);
    if (distractors.length < 3) pushFrom(samePackOtherKind);
    if (distractors.length < 3) pushFrom(fallbackOnly);

    const fallbackDistractors = ['加速城市扩张与人口迁徙', '维持生态系统的长期稳定', '缺乏足够实证支持的假设', '通过立法手段加以限制'];
    while (distractors.length < 3) {
      const fb = fallbackDistractors[distractors.length % fallbackDistractors.length];
      distractors.push({ text: fb, correct: false });
    }
    return shuffleArray([{ text: cur.m, correct: true }, ...distractors]);
  }

  function initReadingVocab(data, opts) {
    const st = trainerState.reading;
    const lob = consumePendingLobby(st, opts);
    const modPacks = data.packs.filter(p => p.module === 'reading');
    if (st.source === 'pack' && !modPacks.length) st.source = 'kb';
    if (st.source === 'pack' && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks.length ? modPacks[0].id : null;
    }

    let list = [];
    if (st.source === 'pack') {
      const pk = modPacks.find(p => p.id === st.packId) || modPacks[0];
      if (pk) {
        st.packId = pk.id;
        list = (pk.items || []).map(it => ({ ...it }));
      }
    } else if (st.source === 'kb') {
      list = extractReadingKbVocab(data);
    } else if (st.source === 'due') {
      const packLookup = new Map();
      modPacks.forEach(pk => (pk.items || []).forEach(it => {
        const key = String(it.w || '').trim().toLowerCase();
        if (key && !packLookup.has(key)) packLookup.set(key, { ...it, _packTier: pk.tier || 'T2' });
      }));
      const part = getSafeDailyReviewPartition(data, 'reading');
      const srcEntries = st.dueIncludeBuffered ? part.fullOrderedList : part.requiredList;
      const mappedPool = srcEntries.map(e => {
        const ref = packLookup.get(String(e.w || '').trim().toLowerCase()) || null;
        const resolvedM = e.m || (ref && ref.m) || (typeof resolveWordMeaningQuick === 'function' ? resolveWordMeaningQuick('reading', e.w, { asyncBackfill: true, merged: data }) : '');
        return {
          w: e.w,
          m: resolvedM,
          t: (ref && (ref.t || ref._packTier)) || 'T2',
          k: e.k || (ref && ref.k) || (String(e.w || '').includes(' ') ? 'phrase' : 'word'),
          tip: (ref && ref.tip) || '',
          usage: (ref && ref.usage) || null
        };
      });
      const dueSz = normalizeDueChunkSize(st.dueChunkSize);
      st.dueChunkSize = dueSz;
      st.dueFullPool = mappedPool;
      st.dueChunks = sliceItemsIntoChunks(mappedPool, dueSz);
      const reqChunkIdx = (opts && typeof opts.dueChunkIdx === 'number' && !isNaN(opts.dueChunkIdx))
        ? opts.dueChunkIdx
        : (st.dueChunkIdx || 0);
      st.dueChunkIdx = st.dueChunks.length ? Math.max(0, Math.min(st.dueChunks.length - 1, reqChunkIdx)) : 0;
      list = st.dueChunks[st.dueChunkIdx] || [];
      stampDueQueuePartitionMeta(data, 'reading', st, part, srcEntries);
    }
    if (st.source !== 'due') clearDueQueuePartitionMeta(st);

    if (st.source === 'pack' && list.length) {
      const prio = prioritizeUnfinishedPackItems(list, 'reading', data.srs || {});
      list = prio.items;
      st.resumeInfo = prio.meta;
    } else {
      st.resumeInfo = null;
    }

    st.items = list;
    st.idx = 0;
    st.mcqPicked = null;
    st.flipped = false;
    st.lastTiming = null;
    st.roundDone = false;
    st.roundRight = 0;
    st.roundTotal = 0;
    st.roundTimeSum = 0;
    st.roundTimeCount = 0;
    st.roundTimedOut = 0;
    st.roundGaveUp = 0;
    st.roundWrongItems = [];
    st.isRetryWrong = false;
    st.history = {};
    st.maxReachedIdx = 0;
    applyInitLobby(st, lob);
    st._resumeNoticeDismissed = false;
    st._checkedAt = 0;
    const fallbackPool = st.source === 'due'
      ? [...(st.dueFullPool || []), ...extractReadingKbVocab(data), ...modPacks.slice(0, 2).flatMap(p => p.items || [])]
      : extractReadingKbVocab(data);
    st.mcqOptions = buildReadingMcqChoices(st.items, 0, fallbackPool);
  }

  function initReadingMatchRound(data) {
    const st = trainerState.reading;
    clearMatchTimer(st);
    st.matchRoundToken += 1;
    st.matchPool = extractReadingParaphrasePairs(data);
    const round = shuffleArray(st.matchPool).slice(0, Math.min(5, st.matchPool.length));
    st.matchRound = round;
    st.matchRightOrder = shuffleArray(round.map(r => r.id));
    st.selLeft = null;
    st.selRight = null;
    st.matchedIds = new Set();
    st.mismatchPair = null;
    st.matchErrors = 0;
  }

  function renderReadingStageHtml(data, modPacks, kbVocab, readingNotes) {
    const st = trainerState.reading;
    if (st.mode === 'vocab') {
      const cur = st.items[st.idx] || null;
      const rDuePart = getSafeDailyReviewPartition(data, 'reading');
      const rAhead = Math.max(0, Number(rDuePart && rDuePart.aheadDays) || 0);
      if (!st.items.length) {
        const isDueEmpty = st.source === 'due';
        const rSnap = isDueEmpty && typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
        const rNoNew = Boolean((rDuePart && rDuePart.isLightDay) || (rSnap && (rSnap.isLightDay || rSnap.isOffDay)) || (rSnap && rSnap.checkpoints && rSnap.checkpoints.reading && rSnap.checkpoints.reading.mandatoryNew === 0));
        const rAheadBanner = (isDueEmpty && rAhead > 0) ? formatAheadDueCompletionBanner('阅读', rDuePart, { st }) : null;
        const crossNextHtml = (isDueEmpty && rAhead === 0) ? renderCrossModuleNextCtaHtml(data, 'reading') : '';
        return `
          <div class="empty-state">
            <h3>${isDueEmpty ? (rAheadBanner ? rAheadBanner.heading : '🎉 阅读今日急需复习已达标！') : '当前词源暂无阅读词条'}</h3>
            <p>${isDueEmpty
              ? (rAheadBanner
                ? rAheadBanner.desc
                : (rNoNew
                  ? `今日阅读保底复习已完成${rDuePart.bufferedCount > 0 ? `（另有 ${rDuePart.bufferedCount} 词 L3+ 温和缓冲，可按需选练）` : ''}，可安心返回今日学习！`
                  : `今日阅读急需复习队列已完成${rDuePart.bufferedCount > 0 ? `（另有 ${rDuePart.bufferedCount} 词 L3+ 温和缓冲，不占新词预算）` : ''}，可一键顺滑续刷今日新词！`))
              : '可切换其他词包、录入自定义阅读词汇，或直接开启内置「同义替换速配」起步训练。'}</p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
              ${crossNextHtml}
              ${isDueEmpty
                ? renderDueDoneActionsHtml(data, 'reading')
                : '<button type="button" class="btn btn-primary btn-sm" id="btn-read-fallback-match">🎯 开启同义替换速配（内置起步题）</button>'}
            </div>
          </div>
        `;
      }
      if (st.previewOpen) {
        const curPackObj = findCurPack(st, modPacks);
        const pkLbl = curPackObj ? `${curPackObj.tier} · ${curPackObj.part} · ${curPackObj.title}` : '阅读本组词表';
        return renderTrainerGroupPreviewPanel('reading', st.items, st, pkLbl);
      }
      if (st.roundDone) {
        const nextPack = (st.source === 'pack' && st.packId) ? getNextPackForModule(data, 'reading', st.packId) : null;
        const completedScope = (!nextPack && st.source === 'pack' && st.packId) ? hasOutOfScopePacksAfter(data, 'reading', st.packId) : null;
        const curPackObj = findCurPack(st, modPacks);
        const wrongCnt = Array.isArray(st.roundWrongItems) ? st.roundWrongItems.length : 0;
        const totalCnt = st.roundTotal || st.items.length;
        const rightCnt = Math.min(totalCnt, st.roundRight || 0);
        const rate = totalCnt ? Math.round((rightCnt / totalCnt) * 100) : 100;
        const isDueDone = st.source === 'due';
        const isDueMet = isDueDone && (rDuePart.requiredCount === 0 || rDuePart.reviewQuotaMet);
        const rDoneAheadBanner = (isDueDone && isDueMet && rAhead > 0) ? formatAheadDueCompletionBanner('阅读', rDuePart, { st }) : null;
        const titlePrefix = st.isRetryWrong
          ? '本组错词回炉'
          : (isDueDone
            ? (isDueMet ? (rDoneAheadBanner ? rDoneAheadBanner.heading.replace(/^[✅🎉]\s*/, '').replace(/！$/, '') : '阅读今日急需复习已达标') : '本小块阅读待复习')
            : (curPackObj ? `${curPackObj.tier} · ${curPackObj.part}` : '本组阅读词条'));
        const crossNextHtml = (isDueDone && rAhead > 0) ? '' : renderCrossModuleNextCtaHtml(data, 'reading');
        return ((st.idx === 0 && st.roundTotal === 0 && st.mcqPicked === null && !st.flipped) ? renderTrainerPreStartStrip(st.items.length, '阅读词') : '') + `
          <div class="trainer-stage reading-vocab-stage">
            <div class="empty-state" style="padding:28px 18px;border:none;background:transparent;box-shadow:none;">
              <h3>🎉 ${escapeHtml(titlePrefix)}${isDueMet ? '！' : ` 已全部刷完！（${totalCnt} / ${totalCnt}）`}</h3>
              <p>本轮共检验 <strong>${totalCnt}</strong> 词，秒认/答对 <strong>${rightCnt}</strong> 词（正确率 <strong>${rate}%</strong>）${wrongCnt ? `，其中 <strong>${wrongCnt}</strong> 词曾选错，均已回炉成功选对 2 次彻底通关！` : '，本组全对通关！'}${rDoneAheadBanner && rDuePart.bufferedCount > 0 ? ` ${escapeHtml(rDoneAheadBanner.desc)}` : ''}</p>
              ${renderRoundSpeedSummaryHtml(st)}
              ${scopeDoneHtml(completedScope, '阅读')}
              <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px;">
                ${crossNextHtml}
                ${isDueDone ? renderDueDoneActionsHtml(data, 'reading') : ''}
                ${!isDueDone && nextPack ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-read-next-pack">▶ 进入下一组：${escapeHtml(nextPack.tier)} · ${escapeHtml(nextPack.part)}${_trKbdHint('Enter', { paren: true, space: true })} →</button>` : ''}
                ${wrongCnt ? `<button type="button" class="btn ${(nextPack || isDueDone || crossNextHtml) ? 'btn-accent-soft' : 'btn-primary'} btn-sm" id="btn-read-retry-wrong">🔁 仅回炉本组 ${wrongCnt} 个错词</button>` : ''}
                <button type="button" class="btn btn-sm" id="btn-read-prev">← 回看本组词条</button>
                ${!isDueDone ? `<button type="button" class="btn ${(!nextPack && !wrongCnt && !crossNextHtml) ? 'btn-primary ' : ''}btn-sm" id="btn-read-restart">↻ 再刷一遍本组</button>` : ''}
              </div>
            </div>
          </div>
        `;
      }
      const curReadHist = (st.history && st.history[st.idx]) || null;
      const readRequeuePlan = getTrainerRequeuePlan(st, st.idx);
      const willRequeueReadWrong = Boolean(readRequeuePlan && readRequeuePlan.kind === 'wrong');
      const willRequeueReadFuzzy = Boolean(readRequeuePlan && readRequeuePlan.kind === 'fuzzy');
      const readRetryPending = st.items.slice(st.idx + 1).filter(it => it && (it._fuzzyRetry || it._wrongRetry)).length + (willRequeueReadWrong || willRequeueReadFuzzy ? 1 : 0);
      const isLastWord = st.idx >= st.items.length - 1 && !willRequeueReadFuzzy && !willRequeueReadWrong;
      const isAnsweredMcq = st.subMode === 'mcq' && st.mcqPicked !== null;
      const pickedOpt = isAnsweredMcq ? st.mcqOptions[st.mcqPicked] : null;
      const pickedCorrect = Boolean(pickedOpt && pickedOpt.correct);
      const srsRec = (data.srs && data.srs[srsKey('reading', cur.w)]) || null;
      const curLv = (curReadHist && Number(curReadHist.lv)) || (srsRec ? (Number(srsRec.level) || 0) : (isAnsweredMcq ? (pickedCorrect ? 3 : 1) : 0));
      const activeSrsChoice = curLv >= 3 ? 3 : (curLv === 2 ? 2 : (curLv === 1 ? 1 : 0));
      const curWrongTarget = Number(cur._wrongTarget) || 2;
      const curWrongOk = Number(cur._wrongOkCount) || 0;
      const histWrongNextOk = (curReadHist && typeof curReadHist.wrongNextOk === 'number') ? curReadHist.wrongNextOk : curWrongOk;
      const wrongCleared = Boolean(cur._wrongRetry && histWrongNextOk >= curWrongTarget);
      const wrongProgressed = Boolean(cur._wrongRetry && !wrongCleared && histWrongNextOk > curWrongOk);
      const mcqIsOkStyle = cur._wrongRetry
        ? (wrongCleared || wrongProgressed || (pickedCorrect && activeSrsChoice !== 1))
        : (pickedCorrect && !willRequeueReadWrong);
      const mcqVerdictText = cur._wrongRetry
        ? (wrongCleared
          ? `✓ 错词已连续选对 ${curWrongTarget}/${curWrongTarget} 次，彻底通关！`
          : (wrongProgressed
            ? `🔁 错词巩固 ${histWrongNextOk}/${curWrongTarget}`
            : (activeSrsChoice === 2 ? `🔁 错词待巩固（${histWrongNextOk}/${curWrongTarget}）` : `✗ 再次选错 · 进度归零 (0/${curWrongTarget})`)))
        : (willRequeueReadWrong
          ? (pickedCorrect ? '✓ 已标「生疏」· 加入错词巩固' : '✗ 选错了 · 已加入错词巩固队列')
          : (pickedCorrect ? '✓ 秒选正确' : '✗ 选错了 · 已加入生疏队列'));
      const mcqAutoSrsText = cur._wrongRetry
        ? (wrongCleared
          ? (st.lastTiming && st.lastTiming.timedOut ? '反应超时记为 L2 模糊，已连续选对 2/2 次彻底通关！' : '✓ 错词已连续选对 2/2 次，彻底通关！')
          : (wrongProgressed
            ? `🔁 错词巩固 ${histWrongNextOk}/${curWrongTarget} · 切下一词后将再次入队，再选对 ${curWrongTarget - histWrongNextOk} 次即通关！`
            : (activeSrsChoice === 2
              ? `已标「模糊」· 进度保持 ${histWrongNextOk}/${curWrongTarget}，切下一词后将再次入队 🔁`
              : `✗ 再次选错 · 进度归零 (0/${curWrongTarget})，将重新入队须成功选对 ${curWrongTarget} 次通关 🔁`)))
        : (willRequeueReadWrong
          ? '切下一词后将自动入队，须成功选对 2 次彻底通关 🔁'
          : (willRequeueReadFuzzy
            ? '已标为「模糊」· 切下一词时将自动插回队尾再考一次 🔁'
            : (pickedCorrect
              ? (st.lastTiming && st.lastTiming.timedOut ? '反应超时，已按软超时记为「模糊 (1天)」强化秒认，可手动微调' : '已记为「秒认」，下方可手动微调记忆等级')
              : '请对照下方完整释义与定位提示快速强化')));
      const pctProg = st.items.length ? Math.round(((st.idx + 1) / st.items.length) * 100) : 0;
      const fullMeaningHtml = typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(cur.m, 'full', { w: cur.w, tip: cur.tip, k: cur.k, showCountability: true })
        : escapeHtml(cur.m);
      const usageStripHtml = typeof renderVocabUsageStrip === 'function'
        ? renderVocabUsageStrip(cur.w, cur.m, cur.tip, cur.k, false)
        : '';
      const morphStripHtml = typeof renderWordMorphologyStrip === 'function'
        ? renderWordMorphologyStrip(cur.w, cur.m, cur.k, { compact: false, maxDerivs: 5 })
        : '';
      const readMcqTransferHtml = (isAnsweredMcq && pickedCorrect) ? renderSlaTransferChipHtml(data, 'reading', cur.w, curLv) : '';
      const readFlashTransferHtml = st.flipped ? renderSlaTransferChipHtml(data, 'reading', cur.w, curLv) : '';
      const readLeechHtml = renderLeechPillHtml(data, 'reading', cur.w);

      const mcqOptionsHtml = st.subMode === 'mcq' ? `
        <div class="mcq-grid">
          ${st.mcqOptions.map((opt, oi) => {
            let cls = '';
            let keyHtml = `<span class="mcq-key-kbd">${oi + 1}</span><span class="mcq-key-touch">${String.fromCharCode(65 + oi)}</span>`;
            let statusBadge = '';
            if (isAnsweredMcq) {
              if (opt.correct) {
                cls = 'is-correct';
                keyHtml = '✓';
                statusBadge = '<span class="mcq-status-tag is-ok">正确</span>';
              } else if (oi === st.mcqPicked) {
                cls = 'is-wrong';
                keyHtml = '✗';
                statusBadge = '<span class="mcq-status-tag is-bad">已选</span>';
              } else {
                cls = 'is-dimmed';
              }
            }
            const optHtml = typeof formatVocabMeaning === 'function' ? formatVocabMeaning(opt.text, 'mcq') : escapeHtml(opt.text);
            return `
              <button type="button" class="mcq-opt ${cls}" data-r-mcq="${oi}" ${isAnsweredMcq ? 'disabled' : ''}>
                <span class="mcq-key">${keyHtml}</span>
                <span class="mcq-opt-body">${optHtml}</span>
                ${statusBadge}
              </button>
            `;
          }).join('')}
        </div>
      ` : (!st.flipped ? `
        <div style="text-align:center;padding:18px 0;">
          <button type="button" class="btn btn-primary" id="btn-read-flip">翻开释义${_trKbdHint('Space', { prefix: '（', suffix: '）' })}</button>
        </div>
      ` : '');

      const readAnswerHtml = st.subMode === 'mcq' ? (isAnsweredMcq ? `
        <div class="flashcard-answer ${mcqIsOkStyle ? 'is-ok' : 'is-bad'}">
          <div class="fa-result-head">
            <span style="display:inline-flex;align-items:center;gap:7px;flex-wrap:wrap;">
              <span class="fa-verdict-pill ${mcqIsOkStyle ? 'is-ok' : 'is-bad'}">${mcqVerdictText}</span>
              ${renderDrillResultSpeedBadge(st.lastTiming, pickedCorrect)}
            </span>
            <span class="fa-auto-srs">${mcqAutoSrsText}</span>
          </div>
          <div class="fa-meaning-block">
            <div class="fa-section-label" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span>完整释义</span>
              <span class="vl-inline-tools">
                ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(cur.w, { allowFamilyFallback: true }) : ''}
                <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(cur.w)}" title="查牛津离线词典">📖</button>
              </span>
            </div>
            <div class="fa-meaning-val">${fullMeaningHtml}</div>
          </div>
          ${usageStripHtml}
          ${cur.tip ? `<div class="fa-tip-box"><span class="fa-tip-icon">📌</span><span>${formatRich(cur.tip)}</span></div>` : ''}
          ${morphStripHtml}
          ${readMcqTransferHtml}
          <div class="fa-foot-row trainer-pane-foot">
            ${srsBtnsHtml('data-r-srs', activeSrsChoice, '1 生疏', '2 模糊', '3 秒认')}
            <div class="trainer-nav-inline">
              ${st.idx > 0 ? `<button type="button" class="btn btn-sm" id="btn-read-prev-foot">← 上一词</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" id="btn-read-next">${isLastWord ? `完成本组${_trKbdHint('Enter', { paren: true, space: true })} ✓` : `下一词${_trKbdHint('Enter', { paren: true, space: true })} →`}</button>
            </div>
          </div>
        </div>
      ` : '') : (st.flipped ? `
        <div class="flashcard-answer is-ok">
          ${(st.lastTiming && st.lastTiming.active) || cur._wrongRetry ? `
            <div class="fa-result-head">
              ${st.lastTiming && st.lastTiming.active ? renderDrillResultSpeedBadge(st.lastTiming, true, st.lastTiming.timedOut ? `用时 ${formatDrillSec(st.lastTiming.elapsedSec)} · 超时慢认，建议选「${_trIsTouch() ? '模糊' : '2 模糊'}」` : '') : ''}
              <span class="fa-auto-srs">${cur._wrongRetry ? `🔁 错词巩固（${curWrongOk}/${curWrongTarget}）：选「${_trIsTouch() ? '秒认' : '3 秒认'}」推进进度，选「${_trIsTouch() ? '生疏' : '1 生疏'}」进度归零重练` : (st.lastTiming.timedOut ? (_trIsTouch() ? '超时翻卡建议选「模糊」，1 天后再练到秒认' : '超时翻卡建议选 2 模糊，1 天后再练到秒认') : (_trIsTouch() ? '点击下方「生疏 / 模糊 / 秒认」评级并自动下一词' : '按下方 1 / 2 / 3 评级并自动下一词'))}</span>
            </div>
          ` : ''}
          <div class="fa-meaning-block">
            <div class="fa-section-label" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span>完整释义</span>
              <span class="vl-inline-tools">
                ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(cur.w, { allowFamilyFallback: true }) : ''}
                <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(cur.w)}" title="查牛津离线词典">📖</button>
              </span>
            </div>
            <div class="fa-meaning-val">${fullMeaningHtml}</div>
          </div>
          ${usageStripHtml}
          ${cur.tip ? `<div class="fa-tip-box"><span class="fa-tip-icon">📌</span><span>${formatRich(cur.tip)}</span></div>` : ''}
          ${morphStripHtml}
          ${readFlashTransferHtml}
          <div class="fa-foot-row trainer-pane-foot">
            ${srsBtnsHtml('data-r-srs', activeSrsChoice, '1 生疏 (0天)', '2 模糊 (1天)', '3 秒认 (进阶)')}
            <div class="trainer-nav-inline">
              ${st.idx > 0 ? `<button type="button" class="btn btn-sm" id="btn-read-prev-foot">← 上一词</button>` : ''}
              <button type="button" class="btn btn-sm" id="btn-read-next">${isLastWord ? '完成本组 ✓' : '下一词 →'}</button>
            </div>
          </div>
        </div>
      ` : '');

      const isReviewingEarlierRead = Boolean(st.history && st.history[st.idx] && st.idx < (st.maxReachedIdx || 0));
      const rBudget = getDrillBudgetSec('reading', st.subMode, cur);
      const rPaused = isAnsweredMcq || (st.subMode === 'flash' && st.flipped) || isReviewingEarlierRead || st.exitConfirmOpen;
      const rSplit = Boolean(readAnswerHtml);
      return ((st.source === 'pack' && !st.isRetryWrong && st.resumeInfo && st.resumeInfo.isPartialResume) ? renderTrainerResumeCueBanner(st.resumeInfo, '阅读词', 'reading') : '') +
        ((st.idx === 0 && st.roundTotal === 0 && st.mcqPicked === null && !st.flipped) ? renderTrainerPreStartStrip(st.items.length, '阅读词') : '') + `
        <div class="trainer-stage reading-vocab-stage">
          ${renderDrillTimerTrackHtml('reading', rBudget)}
          <div class="rv-progress-wrap">
            <div class="trainer-meta-row">
              <span class="trainer-nav-inline">
                <button type="button" class="btn-xs-nav" id="btn-read-prev" ${st.idx > 0 ? '' : 'disabled'}>← 上一词</button>
                <span>进度 <strong>${st.idx + 1}</strong> / ${st.items.length}${readRetryPending ? `（含回炉待巩固 ${readRetryPending} 词）` : ''}</span>
                ${isReviewingEarlierRead ? `<button type="button" class="btn-xs-nav is-accent" id="btn-read-jump-latest">回到最新题 →</button>` : ''}
              </span>
              <span class="trainer-nav-inline">
                ${renderDrillTimerPillHtml('reading', rBudget, rPaused)}
                <span>${cur.t ? (TIER_META[cur.t] ? TIER_META[cur.t].short : cur.t) : '阅读核心词'} · 仅考快速识义</span>
              </span>
            </div>
            <div class="rv-progress-track"><div class="rv-progress-fill" style="width:${pctProg}%"></div></div>
          </div>
          <div class="trainer-deck ${rSplit ? 'is-split is-split-read' : ''}">
            <div class="trainer-pane-left">
              <div class="rv-word-hero">
                <div class="trainer-hero-word">${escapeHtml(cur.w)}</div>
                <div class="rv-word-pills">
                  ${renderRetryBadgeHtml(cur, '再选对')}
                  ${readLeechHtml}
                  ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(cur.w)}">🔊 发音</button>` : ''}
                  <span class="kind-pill ${cur.k === 'phrase' ? 'k-phrase' : ''}">${cur.k === 'phrase' ? '词组' : '单词'}</span>
                </div>
              </div>
              ${mcqOptionsHtml}
            </div>
            ${rSplit ? `<div class="trainer-pane-right">${readAnswerHtml}</div>` : ''}
          </div>
        </div>
      `;
    }
    if (st.mode === 'match') {
      const doneRound = st.matchedIds.size >= st.matchRound.length && st.matchRound.length > 0;
      const matchBudget = getDrillBudgetSec('reading', 'match');
      const rightMap = new Map(st.matchRound.map(r => [r.id, r]));
      const crossNextHtml = doneRound ? renderCrossModuleNextCtaHtml(data, 'reading') : '';
      return `
        <div class="trainer-stage">
          ${renderDrillTimerTrackHtml('reading', matchBudget)}
          <div class="trainer-meta-row">
            <span>已成功配对 <strong>${st.matchedIds.size} / ${st.matchRound.length}</strong></span>
            <span class="trainer-nav-inline">
              ${renderDrillTimerPillHtml('reading', matchBudget, doneRound || st.exitConfirmOpen)}
              <span>误点：${st.matchErrors} · 共 ${st.matchPool.length} 对</span>
            </span>
          </div>
          ${doneRound ? `
            <div class="diff-box is-ok">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong>🎉 ${st.matchRound.length} 组同义替换全部完成！</strong>
                ${renderDrillResultSpeedBadge(st.matchTiming, true, st.matchTiming && st.matchTiming.timedOut ? `用时 ${formatDrillSec(st.matchTiming.elapsedSec)}（超出 ${formatDrillSec(st.matchTiming.budgetSec)}）` : '')}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                ${crossNextHtml}
                <button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-match-next-round">再来一组同义替换${_trKbdHint('Enter', { paren: true, space: true })} →</button>
              </div>
            </div>
            <div class="match-review-list">
              ${st.matchRound.map((pair, idx) => {
                const spk = pair.right.replace(/[（(][^）)]*[）)]/g, '').split('/')[0].replace(/\.{2,}/g, '').trim() || pair.left;
                return `<div class="match-review-row"><span class="mr-idx">${idx + 1}</span><span class="mr-left">${escapeHtml(pair.left)}</span><span class="mr-arrow">⇄</span><span class="mr-right">${escapeHtml(pair.right)}</span><span class="mr-cn">${escapeHtml(pair.cn || '同义替换')}</span>${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn mr-tts" data-speak="${escapeHtml(spk)}" title="朗读">🔊</button>` : ''}</div>`;
              }).join('')}
            </div>
          ` : `
          <div class="match-board">
            <div class="match-col">
              <div class="match-col-label">题干常见基础词<span class="kbd-hint">（按 1–${st.matchRound.length} 选左）</span></div>
              ${st.matchRound.map((pair, li) => {
                const matched = st.matchedIds.has(pair.id);
                const selected = st.selLeft === pair.id;
                const bad = st.mismatchPair && st.mismatchPair.left === pair.id;
                return `<button type="button" class="match-tile ${matched ? 'is-matched' : (bad ? 'is-mismatch' : (selected ? 'is-selected' : ''))}" data-match-left="${escapeHtml(pair.id)}" ${matched ? 'disabled' : ''}>${matched ? '✓ ' : `<span class="kbd-key match-kbd-key" style="margin-right:6px;">${li + 1}</span>`}${escapeHtml(pair.left)}</button>`;
              }).join('')}
            </div>
            <div class="match-col">
              <div class="match-col-label">原文高阶同义替换<span class="kbd-hint">（按 A–${String.fromCharCode(64 + Math.max(1, st.matchRightOrder.length))} 配对）</span></div>
              ${st.matchRightOrder.map((rid, ri) => {
                const pair = rightMap.get(rid);
                if (!pair) return '';
                const matched = st.matchedIds.has(pair.id);
                const selected = st.selRight === pair.id;
                const bad = st.mismatchPair && st.mismatchPair.right === pair.id;
                const keyCh = String.fromCharCode(65 + ri);
                return `<button type="button" class="match-tile ${matched ? 'is-matched' : (bad ? 'is-mismatch' : (selected ? 'is-selected' : ''))}" data-match-right="${escapeHtml(pair.id)}" ${matched ? 'disabled' : ''}>${matched ? '✓ ' : `<span class="kbd-key match-kbd-key" style="margin-right:6px;">${keyCh}</span>`}${escapeHtml(pair.right)}</button>`;
              }).join('')}
            </div>
          </div>`}
        </div>
      `;
    }
    if (!readingNotes.length) {
      return `<div class="empty-state"><h3>暂无阅读长难句笔记</h3><p>导入含 <code>readingAnatomy</code> 的阅读笔记后，这里会自动生成长难句盲拆自测。</p></div>`;
    }
    if (st.blindIdx >= readingNotes.length) st.blindIdx = 0;
    const n = readingNotes[st.blindIdx];
    const ra = n.readingAnatomy;
    // Bug 7 Fix: synthesize clean passage without ①②③ markers in blind mode
    const rawText = synthesizeRawPassage(ra) || n.prompt || '';
    const isMastered = data.masteredSet.has(n.id);
    const blindBudget = getDrillBudgetSec('reading', 'blind');
    return `
      <div class="trainer-stage">
        ${renderDrillTimerTrackHtml('reading', blindBudget)}
        <div class="trainer-meta-row">
          <span>长难句盲拆 · 先抓主干与修饰链</span>
          ${renderDrillTimerPillHtml('reading', blindBudget, st.blindRevealed || st.exitConfirmOpen)}
        </div>
        <div class="trainer-deck ${st.blindRevealed ? 'is-split' : ''}">
          <div class="trainer-pane-left">
            <div style="font-size:14px;font-weight:600;color:var(--ink);">${escapeHtml(n.prompt || '')}</div>
            <div style="padding:13px 15px;border-radius:var(--radius-sm);background:var(--paper);border:1px solid var(--line);font-family:var(--font-hero);font-size:15px;line-height:1.85;color:var(--ink);">
              <div class="mini-label">纯原文盲读区（先抓主干、定从与指代）</div>
              <div>${escapeHtml(rawText)}</div>
            </div>
            <div style="display:flex;gap:8px;justify-content:${st.blindRevealed ? 'flex-start' : 'center'};flex-wrap:wrap;">
              ${!st.blindRevealed
                ? `<button type="button" class="btn btn-primary" id="btn-blind-reveal">揭示彩色句法拆解${_trKbdHint('Space', { prefix: '（', suffix: '）' })}</button>`
                : `<button type="button" class="btn btn-sm" id="btn-blind-hide">重新盲读</button>`}
              <button type="button" class="btn ${st.blindRevealed ? 'btn-sm' : ''}" id="btn-blind-open-exam">📝 分屏考场做本题</button>
            </div>
          </div>
          ${st.blindRevealed ? `
            <div class="trainer-pane-right">
              ${st.blindTiming && st.blindTiming.active ? `<div style="display:flex;align-items:center;gap:8px;">${renderDrillResultSpeedBadge(st.blindTiming, true, st.blindTiming.timedOut ? `盲拆用时 ${formatDrillSec(st.blindTiming.elapsedSec)}（超出 ${formatDrillSec(st.blindTiming.budgetSec)} 建议）` : '')}</div>` : ''}
              ${buildReadingAnatomyHtml(n)}
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:6px;">
                <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(n.id)}">${isMastered ? '✓ 已掌握本句' : '○ 标记掌握本句'}</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-blind-next-2">下一句 →</button>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderReadingTrainer(data) {
    const st = trainerState.reading;
    const modPacks = data.packs.filter(p => p.module === 'reading');
    const kbVocab = extractReadingKbVocab(data);
    const readingNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
    const cp = ensureTrainerAutoAligned(data, 'reading');
    const cpPartId = getCpPartId(cp);

    if (st.mode === 'vocab' && st.source === 'due') ensureDueQueueFresh(data, 'reading');
    if (st.mode === 'vocab' && !st.items.length) initReadingVocab(data);
    st._pendingLobby = false;
    // Blank Personal Folio cold-start: auto-fallback to built-in paraphrase match starter when 0 packs & 0 KB vocab exist
    if (st.mode === 'vocab' && !st.items.length && !modPacks.length && !kbVocab.length && !st._userPickedMode) {
      st.mode = 'match';
    }
    if (st.mode === 'match' && !st.matchRound.length) initReadingMatchRound(data);

    const modeTabsHtml = `
      <div class="trainer-mode-tabs">
        <button type="button" class="trainer-mode-btn ${st.mode === 'vocab' ? 'active' : ''}" data-r-mode="vocab">1. 语境识词</button>
        <button type="button" class="trainer-mode-btn ${st.mode === 'match' ? 'active' : ''}" data-r-mode="match">2. 同义速配</button>
        <button type="button" class="trainer-mode-btn ${st.mode === 'blind' ? 'active' : ''}" data-r-mode="blind">3. 长难句盲拆</button>
      </div>
    `;

    let topBarHtml = '';
    if (st.mode === 'vocab') {
      const rDuePart = getSafeDailyReviewPartition(data, 'reading');
      topBarHtml = `
        <div class="trainer-source-bar">
          <select class="filter-select" id="read-source-sel">
            <option value="pack" ${st.source === 'pack' ? 'selected' : ''}>阅读分级词包（${modPacks.length} 组）</option>
            <option value="kb" ${st.source === 'kb' ? 'selected' : ''}>阅读核心词汇表 KB-R-*（${kbVocab.length} 词）</option>
            <option value="due" ${st.source === 'due' ? 'selected' : ''}>阅读待复习队列（急需 ${rDuePart.requiredCount} 词${rDuePart.bufferedCount > 0 ? ` / 共 ${rDuePart.totalDue}` : ''}）</option>
          </select>
          ${st.source === 'pack' && modPacks.length ? `
            <select class="filter-select" id="read-pack-sel">
              ${packOptsHtml(modPacks, st.packId, cpPartId)}
            </select>
          ` : ''}
          ${st.items.length ? `<button type="button" class="btn btn-sm ${st.previewOpen ? 'btn-primary' : ''}" id="btn-tp-open">${st.previewOpen ? (st._isReadyLobby ? '▶ 开始练习' : '← 返回练习') : `👀 预习本组词表 (${st.items.length})`}</button>` : ''}
          ${renderDrillTimerGearHtml('reading')}
          <div class="speed-group" style="margin-left:auto;">
            <button type="button" class="speed-btn ${st.subMode === 'mcq' ? 'active' : ''}" data-r-sub="mcq">4 选 1 秒选</button>
            <button type="button" class="speed-btn ${st.subMode === 'flash' ? 'active' : ''}" data-r-sub="flash">极速翻卡秒认</button>
          </div>
        </div>
        ${st.source === 'due' ? renderDueSoftCapBarHtml(data, 'reading', st) : ''}
      `;
    } else if (st.mode === 'match') {
      topBarHtml = `
        <div class="trainer-source-bar">
          <span>左列题干基础词，右列原文同义替换<span class="kbd-hint">；支持键盘 <strong>1–9</strong> + <strong>A–I</strong> 或方向键速配！</span><span class="touch-only-hint">；点左侧词条，再点右侧同义表达完成配对</span></span>
          <div style="margin-left:auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${renderDrillTimerGearHtml('reading')}
            <button type="button" class="btn btn-sm" id="btn-match-new">换一组配对</button>
          </div>
        </div>
      `;
    } else if (readingNotes.length) {
      if (st.blindIdx >= readingNotes.length) st.blindIdx = 0;
      const n = readingNotes[st.blindIdx];
      const blindTitle = st.blindRevealed ? n.title : (typeof stripReadingTitleSpoiler === 'function' ? stripReadingTitleSpoiler(n.title) : n.title);
      topBarHtml = `
        <div class="trainer-source-bar">
          <span id="r-blind-title-wrap">当前句子：<strong>${escapeHtml(n.id)} · ${escapeHtml(blindTitle || n.title)}</strong>${!st.blindRevealed ? ' <span class="kind-pill">盲拆中</span>' : ''}（${st.blindIdx + 1} / ${readingNotes.length}）</span>
          <div style="margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${renderDrillTimerGearHtml('reading')}
            <button type="button" class="btn btn-sm" id="btn-blind-prev">← 上一句</button>
            <button type="button" class="btn btn-sm" id="btn-blind-next">下一句 →</button>
          </div>
        </div>
      `;
    }

    const stageHtml = renderReadingStageHtml(data, modPacks, kbVocab, readingNotes);

    const kbdTips = st.mode === 'vocab'
      ? `<span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span><span class="kbd-key">4</span>选答案或微调评级</span><span><span class="kbd-key">Space</span>翻卡/朗读</span><span><span class="kbd-key">←</span>上一词</span><span><span class="kbd-key">Enter</span>下一词</span>`
      : (st.mode === 'match'
        ? `<span><span class="kbd-key">1–9</span>选左列</span><span><span class="kbd-key">A–I</span>选右列配对</span><span><span class="kbd-key">↑↓←→</span>切换选中</span><span><span class="kbd-key">Enter</span>确认配对 / 下一组</span>`
        : `<span><span class="kbd-key">Space</span>盲拆模式一键揭示彩色句法</span>`);

    return `
      <div class="trainer-shell">
        ${renderTrainerCompactHead(data, 'reading', cp, {
          title: '📖 阅读专项',
          modeTabsHtml,
          kbdTips
        })}
        ${topBarHtml}
        <div id="trainer-stage-host" data-trainer-mod="reading" data-trainer-mode="${escapeHtml(st.mode)}">${stageHtml}</div>
      </div>
    `;
  }

  function getTrainerRequeuePlan(st, curIdx) {
    if (!st || !Array.isArray(st.items) || curIdx < 0 || curIdx >= st.items.length) return null;
    const cur = st.items[curIdx];
    const hist = st.history && st.history[curIdx];
    if (!cur || !hist || hist.requeued) return null;
    if (cur._wrongRetry) {
      const target = Number(cur._wrongTarget) || 2;
      const curOk = Number(cur._wrongOkCount) || 0;
      const nextOk = typeof hist.wrongNextOk === 'number'
        ? hist.wrongNextOk
        : (Number(hist.lv) === 1 ? 0 : (Number(hist.lv) >= 3 ? curOk + 1 : curOk));
      if (nextOk >= target) return null;
      return { kind: 'wrong', nextOk, target, offset: nextOk > curOk ? 4 : 3 };
    }
    if (Number(hist.lv) === 1) {
      return { kind: 'wrong', nextOk: 0, target: 2, offset: 3 };
    }
    const retryNum = Number(cur._fuzzyRetryNum) || 0;
    if (Number(hist.lv) === 2 && retryNum < 2) {
      return { kind: 'fuzzy', retryNum: retryNum + 1 };
    }
    return null;
  }

  function enqueueTrainerRetry(st, curIdx) {
    const plan = getTrainerRequeuePlan(st, curIdx);
    if (!plan) return false;
    const cur = st.items[curIdx];
    const hist = st.history[curIdx];
    hist.requeued = true;
    if (plan.kind === 'fuzzy') {
      st.items.push({ ...cur, _fuzzyRetry: true, _fuzzyRetryNum: plan.retryNum });
      return true;
    }
    const wLow = String(cur.w || '').toLowerCase();
    if (st.items.slice(curIdx + 1).some(it => it && String(it.w || '').toLowerCase() === wLow)) {
      return false;
    }
    const clone = { ...cur, _wrongRetry: true, _wrongOkCount: plan.nextOk, _wrongTarget: plan.target };
    delete clone._fuzzyRetry;
    delete clone._fuzzyRetryNum;
    const insertAt = Math.min(st.items.length, curIdx + plan.offset);
    st.items.splice(insertAt, 0, clone);
    return true;
  }

  function cleanRetryItem(cur) {
    const copy = { ...cur };
    delete copy._wrongRetry;
    delete copy._wrongOkCount;
    delete copy._wrongTarget;
    delete copy._fuzzyRetry;
    delete copy._fuzzyRetryNum;
    return copy;
  }

  function recordReadingRoundItem(cur, isRight) {
    const st = trainerState.reading;
    if (!cur) return;
    if (!cur._fuzzyRetry && !cur._wrongRetry) {
      st.roundTotal = (st.roundTotal || 0) + 1;
      if (isRight) st.roundRight = (st.roundRight || 0) + 1;
    }
    if (!isRight) {
      if (!Array.isArray(st.roundWrongItems)) st.roundWrongItems = [];
      if (!hasWrongItem(st, cur)) {
        st.roundWrongItems.push(cleanRetryItem(cur));
      }
    }
  }

  function restoreReadingIdxState(targetIdx, data) {
    const st = trainerState.reading;
    st.roundDone = false;
    st.idx = Math.max(0, Math.min(st.items.length - 1, targetIdx));
    const hist = (st.history && st.history[st.idx]) || null;
    if (hist) {
      if (hist.mcqOptions && hist.mcqOptions.length) {
        st.mcqOptions = hist.mcqOptions.map(o => ({ ...o }));
      } else {
        st.mcqOptions = buildReadingMcqChoices(st.items, st.idx, extractReadingKbVocab(data));
      }
      st.mcqPicked = hist.mcqPicked !== undefined ? hist.mcqPicked : null;
      st.flipped = Boolean(hist.flipped);
      st.lastTiming = hist.timing || null;
    } else {
      st.mcqPicked = null;
      st.flipped = false;
      st.lastTiming = null;
      st.mcqOptions = buildReadingMcqChoices(st.items, st.idx, extractReadingKbVocab(data));
    }
  }

  function goPrevReadingVocab(data) {
    const st = trainerState.reading;
    if (!st.items.length) return;
    if (st.roundDone) {
      restoreReadingIdxState(st.items.length - 1, data);
      renderTrainerStageOnly('reading');
      return;
    }
    if (st.idx <= 0) return;
    restoreReadingIdxState(st.idx - 1, data);
    renderTrainerStageOnly('reading');
  }

  function jumpReadingToLatest(data) {
    const st = trainerState.reading;
    if (!st.items.length) return;
    const maxI = Math.min(st.items.length - 1, Number(st.maxReachedIdx) || 0);
    const nextFresh = (st.history && st.history[maxI] && maxI + 1 < st.items.length) ? (maxI + 1) : maxI;
    restoreReadingIdxState(nextFresh, data);
    renderTrainerStageOnly('reading');
  }

  function advanceReadingVocab(data) {
    const st = trainerState.reading;
    if (!st.items.length) return;
    enqueueTrainerRetry(st, st.idx);
    if (st.idx + 1 >= st.items.length) {
      st.roundDone = true;
      st.mcqPicked = null;
      st.flipped = false;
      renderTrainerStageOnly('reading');
      return;
    }
    restoreReadingIdxState(st.idx + 1, data);
    st.maxReachedIdx = Math.max(st.maxReachedIdx || 0, st.idx);
    renderTrainerStageOnly('reading');
    scrollTrainerStageIntoView();
  }

  function applyReadingSrsChoice(lv, dataOpt) {
    const st = trainerState.reading;
    const cur = st.items[st.idx];
    if (!cur) return;
    const data = dataOpt || getMergedData();
    if (!st.history || typeof st.history !== 'object') st.history = {};
    const prevHist = st.history[st.idx] || null;
    const alreadyRecorded = Boolean(prevHist);
    const { isWr, curOk, target, wrongNextOk, effLv } = calcWrongManual(cur, lv);
    const nextHist = st.subMode === 'flash'
      ? { ...(prevHist || {}), subMode: 'flash', flipped: true, ok: lv >= 2, lv: effLv, timing: st.lastTiming }
      : { ...(prevHist || {}), lv: effLv };
    if (typeof wrongNextOk === 'number') nextHist.wrongNextOk = wrongNextOk;
    else delete nextHist.wrongNextOk;
    st.history[st.idx] = nextHist;
    if (st.subMode === 'flash') {
      if (!alreadyRecorded) { recordReadingRoundItem(cur, lv >= 2); recordRoundTimingStats(st, st.lastTiming); }
      else if (lv === 1) pushWrongItem(st, cur);
      st.maxReachedIdx = Math.max(st.maxReachedIdx || 0, st.idx);
      setSrsRating('reading', cur.w, cur.m, effLv, !alreadyRecorded && !cur._fuzzyRetry && !isWr);
      const plan = getTrainerRequeuePlan(st, st.idx);
      if (!alreadyRecorded) {
        if (isWr) showToast(wrongNextOk >= target ? '✓ 错词已连续选对 2/2 次，彻底通关！' : (wrongNextOk > curOk ? `🔁 错词巩固 ${wrongNextOk}/${target} · 已再次入队，再选对 ${target - wrongNextOk} 次即通关！` : (lv === 2 ? `🔁 仍较模糊（${curOk}/${target}）· 已再次入队，需秒认满 ${target} 次通关` : `✗ 再次选错 · 进度归零 (0/${target})，将重新入队须成功选对 ${target} 次通关 🔁`)));
        else if (plan) showToast(plan.kind === 'wrong' ? '✗ 已标「生疏」· 将自动入队须成功选对 2 次通关 🔁' : '已标「模糊」· 已加入本轮队尾再考一次 🔁');
        advanceReadingVocab(data);
        return;
      }
      showToast(plan ? (plan.kind === 'wrong' ? '已加入错词巩固队列 · 切下一词后自动入队 🔁' : '已标「模糊」· 切下一词时将自动插回队尾再考一次 🔁') : `已微调为「${lv === 3 ? '秒认' : (lv === 2 ? '模糊' : '生疏')}」`);
    } else {
      if (lv === 1) pushWrongItem(st, cur);
      setSrsRating('reading', cur.w, cur.m, effLv, false);
      const plan = getTrainerRequeuePlan(st, st.idx);
      showToast(plan ? (plan.kind === 'wrong' ? (isWr && wrongNextOk > curOk ? `🔁 错词巩固 ${wrongNextOk}/${target} · 切下一词后将再次入队` : '已标「生疏」· 切下一词后将自动入队须成功选对 2 次通关 🔁') : '已标「模糊」· 切下一词时将自动插回队尾再考一次 🔁') : (isWr && wrongNextOk >= target ? '✓ 错词已连续选对 2/2 次，彻底通关！' : `已微调为「${lv === 3 ? '秒认' : (lv === 2 ? '模糊' : '生疏')}」`));
    }
    renderTrainerStageOnly('reading');
  }

  function pickReadingMcq(optIdx, data) {
    const st = trainerState.reading;
    const cur = st.items[st.idx];
    if (!cur || st.mcqPicked !== null) return;
    const opt = st.mcqOptions[optIdx];
    if (!opt) return;
    const timing = captureDrillTimingResult('reading');
    st.mcqPicked = optIdx;
    st.lastTiming = timing;
    st._checkedAt = Date.now();
    if (!st.history || typeof st.history !== 'object') st.history = {};
    const alreadyRecorded = Boolean(st.history[st.idx]);
    const { isWr, wrongNextOk, autoLv } = calcWrongOutcome(cur, Boolean(opt.correct), timing.timedOut);
    const entry = { subMode: 'mcq', mcqOptions: st.mcqOptions.map(o => ({ ...o })), mcqPicked: optIdx, flipped: true, ok: Boolean(opt.correct), lv: autoLv, timing };
    if (typeof wrongNextOk === 'number') entry.wrongNextOk = wrongNextOk;
    st.history[st.idx] = entry;
    st.maxReachedIdx = Math.max(st.maxReachedIdx || 0, st.idx);
    if (!alreadyRecorded) { recordReadingRoundItem(cur, Boolean(opt.correct)); recordRoundTimingStats(st, timing); }
    setSrsRating('reading', cur.w, cur.m, autoLv, !alreadyRecorded && !cur._fuzzyRetry && !isWr, opt.correct);
    renderTrainerStageOnly('reading');
    scrollTrainerFeedbackIntoView('.flashcard-answer');
  }

  function startReadingNextOrRestart(data) {
    const st = trainerState.reading;
    if (!st || (!st.roundDone && !(st.source === 'due' && !st.items.length))) return;
    if (st.source === 'due') {
      handleDueDoneHandoff(data, 'reading');
      return;
    }
    const np = (st.source === 'pack' && st.packId) ? getNextPackForModule(data, 'reading', st.packId) : null;
    if (np) {
      advanceTrainerToPack(data, 'reading', np);
    } else {
      initReadingVocab(data);
      renderTrainerStageOnly('reading');
    }
  }

  function executeReadingMatchPair() {
    const st = trainerState.reading;
    if (!st.selLeft || !st.selRight) return;
    clearMatchTimer(st);
    const leftPair = st.matchRound.find(p => p.id === st.selLeft);
    if (st.selLeft === st.selRight) {
      st.matchedIds.add(st.selLeft);
      if (st.matchedIds.size >= st.matchRound.length && st.matchRound.length > 0) {
        st.matchTiming = captureDrillTimingResult('reading');
      }
      if (leftPair) setSrsRating('reading', leftPair.right, `同义替换：${leftPair.left}`, 3, true, true);
      else recordTodayActivity(true, 'reading', 0.4, { vocabReview: true });
      st.selLeft = null;
      st.selRight = null;
      st.mismatchPair = null;
      renderTrainerStageOnly('reading');
    } else {
      st.mismatchPair = { left: st.selLeft, right: st.selRight };
      st.matchErrors += 1;
      if (leftPair) setSrsRating('reading', leftPair.right, `同义替换：${leftPair.left}`, 1, true, false);
      else recordTodayActivity(false, 'reading', 0.4, { vocabReview: true });
      const tokenSnapshot = st.matchRoundToken;
      renderTrainerStageOnly('reading');
      st.matchResetTimer = setTimeout(() => {
        st.matchResetTimer = null;
        if (st.matchRoundToken !== tokenSnapshot) return;
        st.selLeft = null;
        st.selRight = null;
        st.mismatchPair = null;
        if (currentModule === 'reading' && currentView === 'train' && st.mode === 'match') renderTrainerStageOnly('reading');
      }, 650);
    }
  }

  function stepReadingBlind(data, delta) {
    const st = trainerState.reading;
    const rNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
    if (!rNotes.length) return;
    st.blindIdx = (st.blindIdx + delta + rNotes.length) % rNotes.length;
    st.blindRevealed = false;
    st.blindTiming = null;
    stopDrillTimer();
    renderTrainerStageOnly('reading');
  }

  function bindReadingStage(host, data) {
    const st = trainerState.reading;
    bindTrainerStageResumeDismiss(host, 'reading');
    bindTrainerGroupPreview(host, 'reading', st, '');
    bindDrillTimerPill(host);
    bindDueSoftCapControls(host, data, 'reading');
    bindSlaTransferChips(host);
    bindCrossModuleNextBtn(host);

    if (st.mode === 'vocab') {
      const rCur = st.items[st.idx] || null;
      const rKey = rCur ? `R:${st.subMode}:${st.idx}:${rCur.w}` : '';
      const rBudget = rCur ? getDrillBudgetSec('reading', st.subMode, rCur) : 0;
      const isRevR = Boolean(st.history && st.history[st.idx] && st.idx < (st.maxReachedIdx || 0));
      const rRun = Boolean(rCur && !st.previewOpen && !st.exitConfirmOpen && !st.roundDone && !isRevR && (st.subMode === 'mcq' ? st.mcqPicked === null : !st.flipped));
      syncDrillTimerForActiveView('reading', rKey, rBudget, rRun);
    } else if (st.mode === 'match') {
      const doneR = st.matchedIds.size >= st.matchRound.length && st.matchRound.length > 0;
      syncDrillTimerForActiveView('reading', `R:match:${st.matchRoundToken}`, getDrillBudgetSec('reading', 'match'), Boolean(st.matchRound.length && !doneR && !st.previewOpen && !st.exitConfirmOpen));
    } else {
      const rNotesNow = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
      const curRN = rNotesNow[st.blindIdx];
      syncDrillTimerForActiveView('reading', curRN ? `R:blind:${curRN.id}` : '', getDrillBudgetSec('reading', 'blind'), Boolean(curRN && !st.blindRevealed && !st.previewOpen && !st.exitConfirmOpen));
    }

    const fallbackMatchBtn = byId('btn-read-fallback-match');
    if (fallbackMatchBtn) {
      fallbackMatchBtn.addEventListener('click', () => {
        st._userPickedMode = true;
        st.mode = 'match';
        if (!st.matchRound.length) initReadingMatchRound(data);
        renderAll();
      });
    }

    host.querySelectorAll('[data-wu-ex-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = btn.dataset.wuExTab;
        const wrap = btn.closest('.wu-examples');
        if (!wrap) return;
        wrap.querySelectorAll('[data-wu-ex-tab]').forEach(b => b.classList.toggle('active', b === btn));
        wrap.querySelectorAll('[data-wu-ex-pane]').forEach(p => p.classList.toggle('is-active', p.dataset.wuExPane === idx));
      });
    });

    bindTrainerSpeakBtns(host);
    host.querySelectorAll('[data-r-mcq]').forEach(btn => btn.addEventListener('click', () => pickReadingMcq(Number(btn.dataset.rMcq), data)));
    const flipBtn = byId('btn-read-flip');
    if (flipBtn) flipBtn.addEventListener('click', () => {
      st.lastTiming = captureDrillTimingResult('reading');
      st.flipped = true;
      renderTrainerStageOnly('reading');
      scrollTrainerFeedbackIntoView('.flashcard-answer');
    });

    host.querySelectorAll('[data-r-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyReadingSrsChoice(Number(btn.dataset.rSrs), data);
      });
    });
    onClickId('btn-read-prev', () => goPrevReadingVocab(data));
    onClickId('btn-read-prev-foot', () => goPrevReadingVocab(data));
    onClickId('btn-read-jump-latest', () => jumpReadingToLatest(data));
    onClickId('btn-read-next', () => advanceReadingVocab(data));
    onClickId('btn-read-next-pack', () => { const np = getNextPackForModule(data, 'reading', st.packId); if (np) advanceTrainerToPack(data, 'reading', np); });
    onClickId('btn-read-retry-wrong', () => {
      const wrongs = Array.isArray(st.roundWrongItems) ? st.roundWrongItems.map(cleanRetryItem) : [];
      if (!wrongs.length) return;
      Object.assign(st, { items: wrongs, idx: 0, mcqPicked: null, flipped: false, roundDone: false, roundRight: 0, roundTotal: 0, roundTimeSum: 0, roundTimeCount: 0, roundTimedOut: 0, roundGaveUp: 0, roundWrongItems: [], isRetryWrong: true, history: {}, maxReachedIdx: 0, _checkedAt: 0 });
      st.mcqOptions = buildReadingMcqChoices(st.items, 0, extractReadingKbVocab(data));
      renderTrainerStageOnly('reading');
      showToast(`开始回炉本组 ${wrongs.length} 个错词`);
    });
    onClickId('btn-read-restart', () => { initReadingVocab(data); renderTrainerStageOnly('reading'); });

    host.querySelectorAll('[data-match-left]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
        clearMatchTimer(st);
        st.mismatchPair = null;
        st._matchFocusCol = 'left';
        st.selLeft = btn.dataset.matchLeft;
        if (st.selRight) executeReadingMatchPair();
        else renderTrainerStageOnly('reading');
      });
    });
    host.querySelectorAll('[data-match-right]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
        clearMatchTimer(st);
        st.mismatchPair = null;
        st._matchFocusCol = 'right';
        st.selRight = btn.dataset.matchRight;
        if (st.selLeft) executeReadingMatchPair();
        else renderTrainerStageOnly('reading');
      });
    });
    onClickId('btn-match-next-round', () => { initReadingMatchRound(data); renderTrainerStageOnly('reading'); });

    const rNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
    onClickId('btn-blind-reveal', () => {
      st.blindTiming = captureDrillTimingResult('reading');
      if (!st.blindRevealed) recordTodayActivity(true, 'reading', 1, { noteDone: true });
      st.blindRevealed = true;
      renderTrainerStageOnly('reading');
    });
    onClickId('btn-blind-hide', () => { st.blindRevealed = false; st.blindTiming = null; stopDrillTimer(); renderTrainerStageOnly('reading'); });
    if (rNotes[st.blindIdx]) onClickId('btn-blind-open-exam', () => openExamSession('reading', 'single', rNotes[st.blindIdx].id));
    onClickId('btn-blind-next-2', () => stepReadingBlind(data, 1));
  }

  function bindReadingTrainer(container, data) {
    const st = trainerState.reading;
    bindTrainerStageBadge(container, 'reading');
    bindTrainerPreviewToggleBtn('reading', st, '');
    const srcBar = (container.querySelector && container.querySelector('.trainer-source-bar')) || container;
    if (srcBar) bindDrillTimerGear(srcBar, 'reading');
    const scBar = byId('due-softcap-bar-reading');
    if (scBar) bindDueSoftCapControls(scBar, data, 'reading');

    container.querySelectorAll('[data-r-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        clearMatchTimer(st);
        st._userPickedMode = true;
        st.mode = btn.dataset.rMode;
        const fresh = getMergedData();
        if (st.mode === 'vocab' && !st.items.length) initReadingVocab(fresh);
        st._pendingLobby = false;
        if (st.mode === 'match' && !st.matchRound.length) initReadingMatchRound(fresh);
        renderAll();
      });
    });
    container.querySelectorAll('[data-r-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        st.subMode = btn.dataset.rSub;
        st.mcqPicked = null;
        st.flipped = false;
        st.mcqOptions = buildReadingMcqChoices(st.items, st.idx, extractReadingKbVocab(getMergedData()));
        renderAll();
      });
    });

    bindTrainerSourceSelects('reading', data, 'read-source-sel', 'read-pack-sel', initReadingVocab);
    onClickId('btn-match-new', () => { initReadingMatchRound(getMergedData()); renderTrainerStageOnly('reading'); });
    onClickId('btn-blind-prev', () => stepReadingBlind(getMergedData(), -1));
    onClickId('btn-blind-next', () => stepReadingBlind(getMergedData(), 1));

    bindReadingStage(byId('trainer-stage-host') || container, data);
  }

  // --- 3C. Writing Band 7.5+ Trainer ---
  function extractWritingNoteCollocations(data) {
    const items = [];
    const seen = new Set();
    const addColloc = (phrase, cue, tip) => {
      const clean = String(phrase || '').replace(/\s*\([^)]*\)/g, '').replace(/\.\.\./g, '').trim();
      if (!clean || clean.length < 3 || !/[a-zA-Z]/.test(clean) || /[\u4e00-\u9fff]/.test(clean)) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ w: clean, m: cue || 'Task 2 高分学术搭配', k: clean.includes(' ') ? 'phrase' : 'word', tip: tip || '' });
    };

    data.notes.filter(n => n.module === 'writing').forEach(n => {
      (n.extensions || []).forEach(ext => {
        if (ext.muted) return;
        const val = String(ext.val || '');
        const backticks = val.match(/`([^`]+)`/g) || [];
        const highlights = val.match(/==([^=]+)==/g) || [];
        [...backticks, ...highlights].forEach(tok => {
          const inner = tok.replace(/[`=]/g, '').trim();
          addColloc(inner, `${ext.key}（出自 ${n.id}）`, `原题主题：${n.title}`);
        });
      });
      (n.writingVersions || []).forEach(v => {
        const noteStr = String(v.note || '');
        const bts = noteStr.match(/`([^`]+)`/g) || [];
        bts.forEach(tok => {
          const inner = tok.replace(/`/g, '').trim();
          if (inner.includes(' ')) addColloc(inner, `${n.title} · 范文核心词块`, stripRich(v.note));
        });
      });
    });
    return items;
  }

  const WRITING_CHUNK_SIZES = [5, 8, 10, 0];

  function normalizeWritingChunkSize(raw) {
    const n = Number(raw);
    return WRITING_CHUNK_SIZES.includes(n) ? n : 5;
  }

  function ensureWritingChunkState(dataOpt) {
    const st = typeof trainerState !== 'undefined' && trainerState && trainerState.writing;
    if (!st) return null;
    if (typeof st.chunkSize !== 'number' || !WRITING_CHUNK_SIZES.includes(st.chunkSize)) {
      const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
      const savedVal = d && d.uiMemory && d.uiMemory.writingChunkSize;
      st.chunkSize = (savedVal === undefined || savedVal === null) ? 5 : normalizeWritingChunkSize(savedVal);
    }
    if (typeof st.chunkIdx !== 'number' || st.chunkIdx < 0 || !isFinite(st.chunkIdx)) st.chunkIdx = 0;
    if (!Array.isArray(st.fullPool)) st.fullPool = [];
    if (!Array.isArray(st.chunks)) st.chunks = [];
    return st;
  }
  ensureWritingChunkState();

  function sliceWritingChunks(pool, source, chunkSize, dueChunkSize) {
    const list = Array.isArray(pool) ? pool : [];
    if (!list.length) return [];
    if (source === 'due') {
      const dSize = normalizeDueChunkSize(dueChunkSize);
      return sliceItemsIntoChunks(list, dSize);
    }
    const size = normalizeWritingChunkSize(chunkSize);
    if (source !== 'pack' || size <= 0 || list.length <= size) {
      return [list.slice()];
    }
    const out = [];
    for (let i = 0; i < list.length; i += size) {
      out.push(list.slice(i, i + size));
    }
    return out;
  }

  function formatWritingChunkRange(chunks, chunkIdx) {
    if (!Array.isArray(chunks) || !chunks.length) return '';
    const idx = Math.max(0, Math.min(chunks.length - 1, Number(chunkIdx) || 0));
    let offset = 0;
    for (let i = 0; i < idx; i++) {
      offset += Array.isArray(chunks[i]) ? chunks[i].length : 0;
    }
    const len = Array.isArray(chunks[idx]) ? chunks[idx].length : 0;
    if (!len) return '';
    const start1 = offset + 1;
    const end1 = offset + len;
    return start1 === end1 ? `${start1}` : `${start1}–${end1}`;
  }

  function getWritingChunkProgress(chunkItems, srsMap) {
    const list = Array.isArray(chunkItems) ? chunkItems : [];
    const srs = srsMap || {};
    let unseenCount = 0;
    let weakCount = 0;
    let consolidatedCount = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || !it.w) continue;
      const rec = srs[srsKey('writing', it.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 0) unseenCount++;
      else if (lv === 1) weakCount++;
      else consolidatedCount++;
    }
    const total = list.length;
    const remainingCount = unseenCount + weakCount;
    return {
      total,
      unseenCount,
      weakCount,
      consolidatedCount,
      remainingCount,
      isCleared: total > 0 && remainingCount === 0
    };
  }

  function findFirstUnfinishedWritingChunkIdx(chunks, srsMap) {
    if (!Array.isArray(chunks) || !chunks.length) return 0;
    for (let i = 0; i < chunks.length; i++) {
      const prog = getWritingChunkProgress(chunks[i], srsMap);
      if (prog.remainingCount > 0) return i;
    }
    return 0;
  }

  const resetWriteCard = st => Object.assign(st, { checked: false, lastInput: '', lastOk: false, lastGrammarNote: '', lastTiming: null, synonymHit: null, synonymAccepted: false, showHint: false, hintLevel: 0 });

  function resetWritingChunkSession(st, itemsList) {
    const list = Array.isArray(itemsList) ? itemsList : [];
    resetWriteCard(st);
    Object.assign(st, {
      items: list, idx: 0,
      exampleIdx: list.length ? pickRandomWritingExampleIdx(list[0], -1) : 0,
      roundDone: false, _roundDoneAt: 0, roundRight: 0, roundTotal: 0,
      roundTimeSum: 0, roundTimeCount: 0, roundTimedOut: 0, roundGaveUp: 0,
      roundWrongItems: [], isRetryWrong: false, history: {}, maxReachedIdx: 0,
      _resumeNoticeDismissed: false, _checkedAt: 0
    });
  }

  function selectWritingChunk(data, targetChunkIdx, opts) {
    const st = ensureWritingChunkState(data);
    if (!st) return false;
    const o = opts || {};
    const wasPending = Boolean(st._pendingLobby);
    st._pendingLobby = false;
    if (!Array.isArray(st.chunks) || !st.chunks.length) {
      st.chunkIdx = 0;
      st.resumeInfo = null;
      resetWritingChunkSession(st, []);
      st.previewOpen = false;
      st._isReadyLobby = false;
      stopDrillTimer();
      return false;
    }
    const clamped = Math.max(0, Math.min(st.chunks.length - 1, Number(targetChunkIdx) || 0));
    const wasPreview = Boolean(st.previewOpen);
    const wasLobby = Boolean(st._isReadyLobby);
    st.chunkIdx = clamped;
    let chunkList = (st.chunks[clamped] || []).map(it => ({ ...it }));
    if (st.source === 'pack' && chunkList.length) {
      const prio = prioritizeUnfinishedPackItems(chunkList, 'writing', (data && data.srs) || {});
      chunkList = prio.items;
      st.resumeInfo = prio.meta;
    } else {
      st.resumeInfo = null;
    }
    resetWritingChunkSession(st, chunkList);
    if (o.openReadyLobby && typeof openTrainerReadyLobby === 'function') {
      openTrainerReadyLobby('writing');
      st._pendingLobby = false;
    } else if (wasPending || (o.preservePreview && wasPreview)) {
      st.previewOpen = true;
      st._isReadyLobby = wasPending ? true : wasLobby;
      st.exitConfirmOpen = false;
    } else {
      st.previewOpen = false;
      st._isReadyLobby = false;
    }
    stopDrillTimer();
    return true;
  }

  function setWritingChunkSize(data, nextSize) {
    const st = ensureWritingChunkState(data);
    if (!st) return;
    const norm = normalizeWritingChunkSize(nextSize);
    if (norm === st.chunkSize && st.chunks.length) return;
    st.chunkSize = norm;
    if (typeof saveUiMemory === 'function') {
      saveUiMemory({ writingChunkSize: norm });
    }
    const freshData = getMergedData();
    if (!st.fullPool.length) {
      initWritingCollocations(freshData, { preservePreview: true });
    } else {
      st.chunks = sliceWritingChunks(st.fullPool, st.source, st.chunkSize, st.dueChunkSize);
      const targetIdx = findFirstUnfinishedWritingChunkIdx(st.chunks, (freshData && freshData.srs) || {});
      selectWritingChunk(freshData, targetIdx, { preservePreview: true });
    }
    renderAll();
    if (!st.previewOpen) {
      const inp = byId('write-cloze-input');
      if (inp) _trFocusIfKbd(inp);
    }
    if (norm === 0) {
      showToast(`已切换为整组模式（共 ${st.fullPool.length} 词，不切分）`);
    } else if (st.chunks.length > 1) {
      showToast(`已切换写作小块规格：每块 ${norm} 词（共 ${st.chunks.length} 小块，已定位第 ${st.chunkIdx + 1} 块）`);
    } else {
      showToast(`已保存每块 ${norm} 词（本组共 ${st.fullPool.length} 词，无需切分）`);
    }
  }

  function initWritingCollocations(data, opts) {
    const st = ensureWritingChunkState(data);
    const o = opts || {};
    const modPacks = data.packs.filter(p => p.module === 'writing');
    if (st.source === 'pack' && !modPacks.length) st.source = 'notes';
    if (st.source === 'pack' && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = modPacks.length ? modPacks[0].id : null;
    }

    let list = [];
    if (st.source === 'pack') {
      const pk = modPacks.find(p => p.id === st.packId) || modPacks[0];
      if (pk) {
        st.packId = pk.id;
        list = (pk.items || []).map(it => ({
          w: it.w,
          m: it.m,
          k: it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word'),
          tip: it.tip || '',
          usage: it.usage || null
        }));
      }
    } else if (st.source === 'notes') {
      list = extractWritingNoteCollocations(data);
      if (!list.length) list = WRITING_STARTER_COLLOCATIONS.map(it => ({ ...it, k: it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word') }));
    } else if (st.source === 'due') {
      const packLookup = new Map();
      modPacks.forEach(pk => (pk.items || []).forEach(it => {
        const key = String(it.w || '').trim().toLowerCase();
        if (key && !packLookup.has(key)) packLookup.set(key, it);
      }));
      const part = getSafeDailyReviewPartition(data, 'writing');
      const srcEntries = st.dueIncludeBuffered ? part.fullOrderedList : part.requiredList;
      st.dueChunkSize = normalizeDueChunkSize(st.dueChunkSize);
      list = srcEntries.map(e => {
        const ref = packLookup.get(String(e.w || '').trim().toLowerCase()) || null;
        const resolvedM = e.m || (ref && ref.m) || (typeof resolveWordMeaningQuick === 'function' ? resolveWordMeaningQuick('writing', e.w, { asyncBackfill: true, merged: data }) : '');
        return {
          w: e.w,
          m: resolvedM,
          k: e.k || (ref && ref.k) || (String(e.w || '').includes(' ') ? 'phrase' : 'word'),
          tip: (ref && ref.tip) || '',
          usage: (ref && ref.usage) || null
        };
      });
      st._pendingDueStamp = { part, srcEntries };
    }
    if (st.source !== 'due') {
      st._pendingDueStamp = null;
      clearDueQueuePartitionMeta(st);
    }

    st.fullPool = list.map(it => ({ ...it }));
    st.chunks = sliceWritingChunks(st.fullPool, st.source, st.chunkSize, st.dueChunkSize);
    if (st.source === 'due' && st._pendingDueStamp) {
      stampDueQueuePartitionMeta(data, 'writing', st, st._pendingDueStamp.part, st._pendingDueStamp.srcEntries);
      st._pendingDueStamp = null;
    }

    if (!st.chunks.length) {
      st.chunkIdx = 0;
      st.resumeInfo = null;
      resetWritingChunkSession(st, []);
      st.previewOpen = false;
      st._isReadyLobby = false;
      st._pendingLobby = false;
      stopDrillTimer();
      return;
    }

    let targetIdx = 0;
    if (typeof o.chunkIdx === 'number' && !isNaN(o.chunkIdx)) {
      targetIdx = Math.max(0, Math.min(st.chunks.length - 1, o.chunkIdx));
    } else if (st.source === 'pack' && st.chunks.length > 1) {
      targetIdx = findFirstUnfinishedWritingChunkIdx(st.chunks, data.srs || {});
    }
    selectWritingChunk(data, targetIdx, { preservePreview: Boolean(o.preservePreview) });
  }

  function renderWritingChunkSizeGroupHtml(st, isInline) {
    const curSize = normalizeWritingChunkSize(st && st.chunkSize);
    const opts = [
      { v: 5, lbl: '5' },
      { v: 8, lbl: '8' },
      { v: 10, lbl: '10' },
      { v: 0, lbl: '整组' }
    ];
    return `
      <div class="w-chunk-size-group${isInline ? ' is-inline' : ''}" role="group" aria-label="每小块词数" title="按小块拆分本组写作搭配，降低记忆负荷">
        <span class="w-chunk-size-lbl">每块：</span>
        ${opts.map(o => `<button type="button" class="w-chunk-size-btn ${curSize === o.v ? 'active' : ''}" data-w-chunk-size="${o.v}">${o.lbl}</button>`).join('')}
      </div>
    `;
  }

  function renderWritingChunkBarHtml(st, srsMap) {
    if (!st || !Array.isArray(st.chunks) || st.chunks.length <= 1) return '';
    const pillsHtml = st.chunks.map((chunk, ci) => {
      const prog = getWritingChunkProgress(chunk, srsMap);
      const rangeStr = formatWritingChunkRange(st.chunks, ci);
      const isActive = ci === st.chunkIdx;
      const isDone = prog.isCleared;
      return `
        <button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}"
          class="w-chunk-pill ${isActive ? 'active' : ''} ${isDone ? 'is-done' : ''}"
          data-w-chunk-idx="${ci}"
          title="第 ${ci + 1} 小块（第 ${rangeStr} 词）：已巩固 ${prog.consolidatedCount}/${prog.total} · 未学 ${prog.unseenCount} · 生疏 ${prog.weakCount}">
          ${isDone ? '<span class="wcp-check" aria-hidden="true">✓</span>' : ''}
          <span class="wcp-name">块${ci + 1} (${escapeHtml(rangeStr)})</span>
          <span class="wcp-prog">· ${prog.consolidatedCount}/${prog.total}</span>
        </button>
      `;
    }).join('');
    return `
      <div class="w-chunk-bar" id="w-chunk-bar" role="region" aria-label="写作分小块切换">
        ${renderWritingChunkSizeGroupHtml(st, false)}
        <div class="w-chunk-pills" role="tablist" aria-label="写作小块列表">${pillsHtml}</div>
      </div>
    `;
  }

  function renderWritingChunkRecapCardHtml(data, st, curPackObj, nextPack, completedScope) {
    const chunkCount = st.chunks.length;
    const chunkNo = st.chunkIdx + 1;
    const hasNextChunk = st.chunkIdx + 1 < chunkCount;
    const nextRange = hasNextChunk ? formatWritingChunkRange(st.chunks, st.chunkIdx + 1) : '';
    const wrongCnt = Array.isArray(st.roundWrongItems) ? st.roundWrongItems.length : 0;
    const wrongKeySet = new Set((st.roundWrongItems || []).map(it => String(it && it.w || '').trim().toLowerCase()));
    const uniqueRecapEntries = [];
    const recapByKey = new Map();
    st.items.forEach((it, idx) => {
      const keyLow = String(it && it.w || '').trim().toLowerCase();
      const hist = st.history && st.history[idx];
      if (!recapByKey.has(keyLow)) {
        const entry = { item: it, hist, retried: Boolean(it._fuzzyRetry || it._wrongRetry), wrongCleared: Boolean(it._wrongRetry && hist && hist.lastOk && (Number(hist.wrongNextOk) || 0) >= 2) };
        recapByKey.set(keyLow, entry);
        uniqueRecapEntries.push(entry);
      } else {
        const prev = recapByKey.get(keyLow);
        prev.hist = hist || prev.hist;
        prev.retried = true;
        if (it._wrongRetry && hist && hist.lastOk && (Number(hist.wrongNextOk) || 0) >= 2) prev.wrongCleared = true;
      }
    });
    const baseItemCount = uniqueRecapEntries.length || st.items.length;
    const totalCnt = st.roundTotal || baseItemCount;
    const rightCnt = Math.min(totalCnt, st.roundRight || 0);
    const fullChunkLen = (st.chunks[st.chunkIdx] && st.chunks[st.chunkIdx].length) || baseItemCount;
    const allChunksCleared = st.chunks.every(ch => getWritingChunkProgress(ch, data.srs || {}).isCleared);

    const titleText = st.isRetryWrong
      ? `✨ 小块 ${chunkNo} / ${chunkCount} 错词巩固完成！（本轮 ${baseItemCount} 词 · 一次过 ${rightCnt}/${totalCnt}）`
      : `✨ 小块 ${chunkNo} / ${chunkCount} 完成！（本小块 ${baseItemCount} 词 · 一次过 ${rightCnt}/${totalCnt}）`;

    const recapRowsHtml = uniqueRecapEntries.map((entry, idx) => {
      const it = entry.item;
      const hist = entry.hist;
      const k = it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word');
      const keyLow = String(it.w || '').trim().toLowerCase();
      const isWrong = !entry.wrongCleared && (wrongKeySet.has(keyLow) || Boolean(hist && hist.checked && !hist.lastOk));
      const isRetriedOk = Boolean(!isWrong && entry.retried);
      const meanHtml = typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(it.m || '', 'inline', { w: it.w, word: it.w, tip: it.tip, k, kind: k, showCountability: false })
        : escapeHtml(it.m || '');
      return `
        <div class="w-chunk-recap-item ${isWrong ? 'is-wrong' : 'is-ok'}">
          <span class="wcr-idx">${idx + 1}</span>
          <strong class="wcr-word" title="${escapeHtml(it.w)}">${escapeHtml(it.w)}</strong>
          <span class="wcr-mean" title="${escapeHtml(it.m || '')}">${meanHtml}</span>
          <div class="wcr-right">
            ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn wcr-tts" data-speak="${escapeHtml(it.w)}" title="朗读">🔊</button>` : ''}
            <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(it.w)}" title="查牛津离线词典">📖</button>
            <span class="wcr-badge ${isWrong ? 'is-bad' : 'is-ok'}">${isWrong ? '✗ 错词' : (entry.wrongCleared ? '🔁 2/2 通关' : (isRetriedOk ? '🔁 复测过关' : '✓ 过关'))}</span>
          </div>
        </div>
      `;
    }).join('');

    const celebrateHtml = !hasNextChunk ? `
      <div class="w-chunk-celebrate-banner" id="w-chunk-celebrate-banner">
        <span>🎉 整组 ${curPackObj ? `${escapeHtml(curPackObj.tier)} · ${escapeHtml(curPackObj.part)}` : 'Part'} 全部 ${chunkCount} 小块通关！</span>
        ${!allChunksCleared ? `<span class="wcr-cele-note">上方胶囊可随时回补前面未清零小块</span>` : `<span class="wcr-cele-note">全组 100% 巩固达成 ✓</span>`}
      </div>
    ` : '';

    const scopeHtml = (!hasNextChunk && completedScope)
      ? scopeDoneHtml(completedScope, '写作', 'wcr-scope-note')
      : '';

    const restartLabel = (st.isRetryWrong && fullChunkLen !== st.items.length)
      ? `↻ 再刷一遍本小块 (${fullChunkLen} 词)`
      : `↻ 再刷一遍这 ${st.items.length} 词`;

    const typoBarHtml = renderTypoPatternBarHtml(data, 'writing', { expanded: true });
    const crossNextHtml = renderCrossModuleNextCtaHtml(data, 'writing');

    return `
      <div class="trainer-stage w-chunk-recap-stage">
        <div class="w-chunk-recap-card" id="w-chunk-recap-card">
          <div class="w-chunk-recap-head">
            <div style="min-width:0;">
              <h3 class="wcr-title">${escapeHtml(titleText)}</h3>
              <div class="wcr-sub">10 秒速记回放：看一遍刚刷完的这 ${baseItemCount} 个搭配并点 🔊 复听，加深长期记忆闭环</div>
            </div>
            ${renderRoundSpeedSummaryHtml(st)}
          </div>
          ${celebrateHtml}
          ${typoBarHtml}
          <div class="w-chunk-recap-list" id="w-chunk-recap-list">${recapRowsHtml}</div>
          ${scopeHtml}
          <div class="w-chunk-recap-actions">
            ${crossNextHtml}
            ${hasNextChunk
              ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-write-next-chunk">▶ 下一小块：块 ${chunkNo + 1} (${escapeHtml(nextRange)})${_trKbdHint('Enter', { paren: true, space: true })} →</button>`
              : (nextPack
                ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-write-next-pack">▶ 进入下一组 Part：${escapeHtml(nextPack.tier)} · ${escapeHtml(nextPack.part)}${_trKbdHint('Enter', { paren: true, space: true })} →</button>`
                : '')}
            <button type="button" class="btn btn-accent-soft btn-sm" id="btn-write-handoff-trans">✍️ 带本块 ${baseItemCount} 词进中译英造句</button>
            ${wrongCnt ? `<button type="button" class="btn ${(!hasNextChunk && !nextPack && !crossNextHtml) ? 'btn-primary' : 'btn-accent-soft'} btn-sm" id="btn-write-retry-wrong">🔁 仅巩固本小块 ${wrongCnt} 个错词</button>` : ''}
            <button type="button" class="btn btn-sm" id="btn-write-restart-chunk">${escapeHtml(restartLabel)}</button>
            <button type="button" class="btn btn-sm" id="btn-write-chunk-rest">← 歇一下，返回今日学习</button>
          </div>
        </div>
      </div>
    `;
  }

  function matchWritingAmmoPhrase(phrase, text) {
    const rawP = String(phrase || '').trim();
    const rawT = String(text || '').toLowerCase();
    if (!rawP || !rawT) return false;
    const stripped = (typeof stripWritingPlaceholders === 'function' ? stripWritingPlaceholders(rawP) : rawP)
      .replace(/\s*\.{2,}\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (!stripped) return false;
    if (typeof matchPhraseInTranscript === 'function' && matchPhraseInTranscript(stripped, rawT)) {
      return true;
    }
    const esc = stripped.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z])${esc}([^a-z]|$)`, 'i').test(rawT)) return true;
    const toks = extractSlaContentTokens(stripped);
    if (toks.length >= 2) {
      return toks.every(tk => {
        const stem = tk.length >= 5 ? tk.slice(0, tk.length - 1) : tk;
        return new RegExp(`(^|[^a-z])${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(rawT);
      });
    }
    return false;
  }

  function handoffWritingChunkToTranslation(dataOpt) {
    const data = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    const st = ensureWritingChunkState(data);
    if (!st) return false;
    cancelTts();
    stopDrillTimer();
    const srcList = (Array.isArray(st.items) && st.items.length)
      ? st.items
      : ((Array.isArray(st.chunks) && st.chunks[st.chunkIdx]) || []);
    const uniqueAmmo = [];
    const seen = new Set();
    for (let i = 0; i < srcList.length && uniqueAmmo.length < 10; i++) {
      const it = srcList[i];
      const w = String(it && it.w || '').trim();
      const k = w.toLowerCase();
      if (!w || seen.has(k)) continue;
      seen.add(k);
      uniqueAmmo.push({
        w,
        m: String(it.m || '').trim(),
        k: it.k || (w.includes(' ') ? 'phrase' : 'word'),
        tip: String(it.tip || '').trim()
      });
    }
    st.transAmmoPhrases = uniqueAmmo;
    st.transUsedAmmo = new Set();
    st.transManualUsedAmmo = new Set();
    st.mode = 'translation';
    st.previewOpen = false;
    st.roundDone = false;
    st.exitConfirmOpen = false;
    if (st.transDraft) {
      uniqueAmmo.forEach(a => {
        if (matchWritingAmmoPhrase(a.w, st.transDraft)) st.transUsedAmmo.add(a.w);
      });
    }
    renderAll();
    const ta = byId('write-trans-input');
    if (ta) setTimeout(() => _trFocusIfKbd(ta), 20);
    showToast(`✍️ 已带入本块 ${uniqueAmmo.length} 个写作搭配进中译英造句，点击插入或输入即自动点亮！`);
    return true;
  }
  if (typeof window !== 'undefined') window.handoffWritingChunkToTranslation = handoffWritingChunkToTranslation;

  function pickRandomWritingExampleIdx(item, avoidIdx) {
    const exs = (item && item.usage && Array.isArray(item.usage.examples))
      ? item.usage.examples.filter(e => e && e.en && e.cn)
      : [];
    if (!exs.length) return 0;
    const validIdxs = [];
    for (let i = 0; i < exs.length; i++) {
      if (typeof buildWritingClozePrompt === 'function' && buildWritingClozePrompt(exs[i].en, item.w, 0).matched) {
        validIdxs.push(i);
      }
    }
    const pool = validIdxs.length ? validIdxs : exs.map((_, i) => i);
    if (pool.length === 1) return pool[0];
    const filtered = (typeof avoidIdx === 'number' && avoidIdx >= 0)
      ? pool.filter(i => i !== avoidIdx)
      : pool;
    const pickPool = filtered.length ? filtered : pool;
    return pickPool[Math.floor(Math.random() * pickPool.length)];
  }

  function getActiveWritingClozeInfo(st, cur) {
    const exs = (cur && cur.usage && Array.isArray(cur.usage.examples))
      ? cur.usage.examples.filter(e => e && e.en && e.cn)
      : [];
    if (!exs.length) return { hasExample: false, ex: null, exCount: 0, cloze: { matched: false } };
    const eIdx = Math.max(0, Math.min(exs.length - 1, Number(st.exampleIdx) || 0));
    const ex = exs[eIdx];
    const effHint = Math.max(Number(st.hintLevel) || 0, st.alwaysShowHint ? 1 : 0);
    const cloze = typeof buildWritingClozePrompt === 'function'
      ? buildWritingClozePrompt(ex.en, cur.w, effHint)
      : { matched: false };
    return { hasExample: Boolean(cloze && cloze.matched), ex, exCount: exs.length, exIdx: eIdx, cloze };
  }

  function speakActiveWritingExample() {
    const st = trainerState.writing, cur = st && st.items[st.idx];
    if (!cur) return false;
    const b = document.querySelector('.wu-examples [data-wu-ex-pane].is-active [data-speak-sentence]');
    let en = (b && b.dataset && b.dataset.speakSentence) || '';
    if (!en) {
      const cp = getActiveWritingClozeInfo(st, cur);
      en = (cp.ex && cp.ex.en) || '';
    }
    if (en) speakText(en, { rate: 0.96 });
    else speakWord(cur.w, { rate: 1.0 });
    pulseSpeakingCard(byId('btn-write-speak-ex') || document.querySelector('.wc-cloze-card'));
    return true;
  }

  function renderWritingStageHtml(data, modPacks, activeTransPool, transNotes, hasChunks) {
    const st = ensureWritingChunkState(data);
    if (st.mode === 'collocation') {
      const cur = st.items[st.idx] || null;
      const wDuePart = getSafeDailyReviewPartition(data, 'writing');
      const wAhead = Math.max(0, Number(wDuePart && wDuePart.aheadDays) || 0);
      const dueTypoBarHtml = st.source === 'due' ? renderTypoPatternBarHtml(data, 'writing') : '';

      if (!st.items.length) {
        const isDueEmpty = st.source === 'due';
        const wSnap = isDueEmpty && typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
        const wNoNew = Boolean((wDuePart && wDuePart.isLightDay) || (wSnap && (wSnap.isLightDay || wSnap.isOffDay)) || (wSnap && wSnap.checkpoints && wSnap.checkpoints.writing && wSnap.checkpoints.writing.mandatoryNew === 0));
        const wAheadBanner = (isDueEmpty && wAhead > 0) ? formatAheadDueCompletionBanner('写作', wDuePart, { st }) : null;
        const crossNextHtml = (isDueEmpty && wAhead === 0) ? renderCrossModuleNextCtaHtml(data, 'writing') : '';
        return dueTypoBarHtml + `
          <div class="empty-state">
            <h3>${isDueEmpty ? (wAheadBanner ? wAheadBanner.heading : '🎉 写作今日急需复习已达标！') : '当前词源暂无写作搭配'}</h3>
            <p>${isDueEmpty
              ? (wAheadBanner
                ? wAheadBanner.desc
                : (wNoNew
                  ? `今日写作保底复习已完成${wDuePart.bufferedCount > 0 ? `（另有 ${wDuePart.bufferedCount} 词 L3+ 温和缓冲，可按需选练）` : ''}，可安心返回今日学习！`
                  : `今日写作急需复习队列已完成${wDuePart.bufferedCount > 0 ? `（另有 ${wDuePart.bufferedCount} 词 L3+ 温和缓冲，不占新词预算）` : ''}，可一键顺滑续刷今日新词！`))
              : '切换写作分级词包或「范文自动抽取高分搭配」即可开始手敲拼写训练。'}</p>
            ${isDueEmpty ? `<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;">${crossNextHtml}${renderDueDoneActionsHtml(data, 'writing')}</div>` : ''}
          </div>
        `;
      }
      if (st.previewOpen) {
        const curPackObj = findCurPack(st, modPacks);
        const chunkRange = hasChunks ? formatWritingChunkRange(st.chunks, st.chunkIdx) : '';
        const chunkSuffix = hasChunks ? ` · 小块 ${st.chunkIdx + 1}/${st.chunks.length}（第 ${chunkRange} 词）` : '';
        const pkLbl = (curPackObj ? `${curPackObj.tier} · ${curPackObj.part} · ${curPackObj.title}` : (st.source === 'due' ? '写作待复习微块' : '写作本组词组/词条')) + chunkSuffix;
        return dueTypoBarHtml + renderTrainerGroupPreviewPanel('writing', st.items, st, pkLbl);
      }
      if (st.roundDone) {
        const nextPack = (st.source === 'pack' && st.packId) ? getNextPackForModule(data, 'writing', st.packId) : null;
        const completedScope = (!nextPack && st.source === 'pack' && st.packId) ? hasOutOfScopePacksAfter(data, 'writing', st.packId) : null;
        const curPackObj = findCurPack(st, modPacks);
        if (st.source === 'due') {
          const wrongCnt = Array.isArray(st.roundWrongItems) ? st.roundWrongItems.length : 0;
          const totalCnt = st.roundTotal || st.items.length;
          const rightCnt = Math.min(totalCnt, st.roundRight || 0);
          const rate = totalCnt ? Math.round((rightCnt / totalCnt) * 100) : 100;
          const isDueMet = wDuePart.requiredCount === 0 || wDuePart.reviewQuotaMet;
          const wDoneAheadBanner = (isDueMet && wAhead > 0) ? formatAheadDueCompletionBanner('写作', wDuePart, { st }) : null;
          const crossNextHtml = wAhead > 0 ? '' : renderCrossModuleNextCtaHtml(data, 'writing');
          const uniqCnt = new Set(st.items.map(it => String(it && it.w || '').trim().toLowerCase()).filter(Boolean)).size || st.items.length;
          return `
            <div class="trainer-stage">
              <div class="empty-state" style="padding:28px 18px;border:none;background:transparent;box-shadow:none;">
                <h3>${isDueMet ? (wDoneAheadBanner ? wDoneAheadBanner.heading : '🎉 写作今日急需复习已达标！') : `🎉 本小块写作待复习已完成！（${totalCnt} / ${totalCnt}）`}</h3>
                <p>本小块共手敲 <strong>${totalCnt}</strong> 条，首轮精准 <strong>${rightCnt}</strong> 条（正确率 <strong>${rate}%</strong>）${wrongCnt ? `，其中 <strong>${wrongCnt}</strong> 条曾答错，均已回炉连续答对 2 次彻底通关！` : '，全部精准通关！'}${wDoneAheadBanner && wDuePart.bufferedCount > 0 ? ` ${escapeHtml(wDoneAheadBanner.desc)}` : ''}</p>
                ${renderRoundSpeedSummaryHtml(st)}
                ${renderTypoPatternBarHtml(data, 'writing', { expanded: true })}
                <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px;">
                  ${crossNextHtml}
                  ${renderDueDoneActionsHtml(data, 'writing')}
                  <button type="button" class="btn btn-accent-soft btn-sm" id="btn-write-handoff-trans">✍️ 带本块 ${uniqCnt} 词进中译英造句</button>
                  ${wrongCnt ? `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-write-retry-wrong">🔁 仅巩固本小块 ${wrongCnt} 个错词</button>` : ''}
                  <button type="button" class="btn btn-sm" id="btn-write-prev">← 回看本小块搭配</button>
                </div>
              </div>
            </div>
          `;
        }
        if (hasChunks) {
          return renderWritingChunkRecapCardHtml(data, st, curPackObj, nextPack, completedScope);
        }
        const wrongCnt = Array.isArray(st.roundWrongItems) ? st.roundWrongItems.length : 0;
        const totalCnt = st.roundTotal || st.items.length;
        const rightCnt = Math.min(totalCnt, st.roundRight || 0);
        const rate = totalCnt ? Math.round((rightCnt / totalCnt) * 100) : 100;
        const titlePrefix = st.isRetryWrong
          ? '本组错词回炉'
          : (curPackObj ? `${curPackObj.tier} · ${curPackObj.part}` : '本组写作搭配');
        const crossNextHtml = renderCrossModuleNextCtaHtml(data, 'writing');
        const uniqCnt = new Set(st.items.map(it => String(it && it.w || '').trim().toLowerCase()).filter(Boolean)).size || st.items.length;
        return `
          <div class="trainer-stage">
            <div class="empty-state" style="padding:28px 18px;border:none;background:transparent;box-shadow:none;">
              <h3>🎉 ${escapeHtml(titlePrefix)} 已全部刷完！（${totalCnt} / ${totalCnt}）</h3>
              <p>本轮共手敲 <strong>${totalCnt}</strong> 条，首轮精准 <strong>${rightCnt}</strong> 条（正确率 <strong>${rate}%</strong>）${wrongCnt ? `，其中 <strong>${wrongCnt}</strong> 条曾答错，均已回炉连续答对 2 次彻底通关！` : '，全部精准通关！'}</p>
              ${renderRoundSpeedSummaryHtml(st)}
              ${renderTypoPatternBarHtml(data, 'writing', { expanded: true })}
              ${scopeDoneHtml(completedScope, '写作')}
              <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px;">
                ${crossNextHtml}
                ${nextPack ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-write-next-pack">▶ 进入下一组：${escapeHtml(nextPack.tier)} · ${escapeHtml(nextPack.part)}${_trKbdHint('Enter', { paren: true, space: true })} →</button>` : ''}
                <button type="button" class="btn btn-accent-soft btn-sm" id="btn-write-handoff-trans">✍️ 带本块 ${uniqCnt} 词进中译英造句</button>
                ${wrongCnt ? `<button type="button" class="btn ${(nextPack || crossNextHtml) ? 'btn-accent-soft' : 'btn-primary'} btn-sm" id="btn-write-retry-wrong">🔁 仅回炉本组 ${wrongCnt} 个错词</button>` : ''}
                <button type="button" class="btn btn-sm" id="btn-write-prev">← 回看本组搭配</button>
                <button type="button" class="btn ${(!nextPack && !wrongCnt && !crossNextHtml) ? 'btn-primary ' : ''}btn-sm" id="btn-write-restart">↻ 再刷一遍本组</button>
              </div>
            </div>
          </div>
        `;
      }

      const curWriteHist = (st.history && st.history[st.idx]) || null;
      const writeRequeuePlan = getTrainerRequeuePlan(st, st.idx);
      const willRequeueWriteWrong = Boolean(writeRequeuePlan && writeRequeuePlan.kind === 'wrong');
      const willRequeueWriteFuzzy = Boolean(writeRequeuePlan && writeRequeuePlan.kind === 'fuzzy');
      const writeRetryPending = st.items.slice(st.idx + 1).filter(it => it && (it._fuzzyRetry || it._wrongRetry)).length + (willRequeueWriteWrong || willRequeueWriteFuzzy ? 1 : 0);
      const isLastColloc = st.idx >= st.items.length - 1 && !willRequeueWriteFuzzy && !willRequeueWriteWrong;
      const wWrongOk = Number(cur._wrongOkCount) || 0;
      const wWrongTarget = Number(cur._wrongTarget) || 2;
      const wHistNextOk = (curWriteHist && typeof curWriteHist.wrongNextOk === 'number') ? curWriteHist.wrongNextOk : wWrongOk;
      const wWrongCleared = Boolean(cur._wrongRetry && wHistNextOk >= wWrongTarget);
      const wWrongProgressed = Boolean(cur._wrongRetry && !wWrongCleared && wHistNextOk > wWrongOk);
      const curKind = cur.k || (String(cur.w || '').includes(' ') ? 'phrase' : 'word');
      const effHintLevel = Math.max(Number(st.hintLevel) || 0, st.alwaysShowHint ? 1 : 0);
      const clozePack = getActiveWritingClozeInfo(st, cur);
      const coreStripped = typeof stripWritingPlaceholders === 'function' ? stripWritingPlaceholders(cur.w) : cur.w;
      const wordCount = clozePack.hasExample
        ? (clozePack.cloze.anchorWordCount || coreStripped.split(/\s+/).filter(Boolean).length)
        : coreStripped.trim().split(/\s+/).filter(Boolean).length;
      const letterCount = coreStripped.replace(/[^a-zA-Z]/g, '').length;
      const wSrsRec = (data.srs && data.srs[srsKey('writing', cur.w)]) || null;
      const wLv = (curWriteHist && Number(curWriteHist.lv)) || (wSrsRec ? (Number(wSrsRec.level) || 0) : (st.checked ? (st.lastOk ? 3 : 1) : 0));
      const wActiveSrs = wLv >= 3 ? 3 : (wLv === 2 ? 2 : (wLv === 1 ? 1 : 0));
      const isReviewingEarlierWrite = Boolean(st.history && st.history[st.idx] && st.idx < (st.maxReachedIdx || 0));
      const promptMeaningHtml = typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(cur.m, 'full', { w: cur.w, word: cur.w, tip: cur.tip, k: curKind, kind: curKind, showCountability: false })
        : escapeHtml(cur.m);
      const feedbackMeaningHtml = typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(cur.m, 'inline', { w: cur.w, word: cur.w, tip: cur.tip, k: curKind, kind: curKind, showCountability: true })
        : escapeHtml(cur.m);
      const usageStripHtml = typeof renderVocabUsageStrip === 'function'
        ? renderVocabUsageStrip(cur.w, cur.m, cur.tip, curKind, false)
        : '';
      const morphStripHtml = typeof renderWordMorphologyStrip === 'function'
        ? renderWordMorphologyStrip(cur.w, cur.m, curKind, cur.usage ? { compact: true, maxDerivs: 4 } : { compact: false, maxDerivs: 5 })
        : '';
      const writingUsageCardHtml = typeof renderWritingUsagePanel === 'function'
        ? renderWritingUsagePanel(cur, { compact: false, tabbedExamples: true, activeExIdx: clozePack.hasExample ? clozePack.exIdx : 0 })
        : '';
      const singleWordSlot = typeof formatWordSkeletonHint === 'function'
        ? formatWordSkeletonHint(cur.w, effHintLevel, clozePack.hasExample ? clozePack.cloze.expectedInSentence : '')
        : makeClozeHint(cur.w);
      const synHintMask = typeof formatWordSkeletonHint === 'function'
        ? formatWordSkeletonHint(cur.w, 1, clozePack.hasExample ? clozePack.cloze.expectedInSentence : '')
        : makeClozeHint(cur.w);
      const hintBtnLabel = effHintLevel <= 0 ? '首字母提示' : (effHintLevel === 1 ? '再露尾字母' : '已显首尾线索');
      const writeLeechHtml = renderLeechPillHtml(data, 'writing', cur.w);

      const promptBlockHtml = clozePack.hasExample ? `
        <div class="wc-cloze-card">
          <div class="wc-cloze-head">
            <span class="wc-cloze-kicker">📝 语境挖空 · 按句意补全目标${curKind === 'phrase' ? '搭配' : '词'}（${wordCount} 词${clozePack.cloze.hasSplitGap ? '拆分结构' : ''}）</span>
            <div class="trainer-nav-inline">
              ${clozePack.ex.tag ? `<span class="wu-ex-tag">${escapeHtml(clozePack.ex.tag)}</span>` : ''}
              ${clozePack.exCount > 1 && !st.checked ? `<button type="button" class="btn-xs-nav" id="btn-write-swap-ex" title="切换另一条不同句位的权威例句">🎲 换一句例句 (${clozePack.exIdx + 1}/${clozePack.exCount})</button>` : ''}
              ${st.checked ? `<button type="button" class="tts-btn" id="btn-write-speak-ex" data-speak-sentence="${escapeHtml(clozePack.ex.en)}">🔊 整句${_trKbdHint('Space', { paren: true, space: true })}</button>` : ''}
            </div>
          </div>
          <div class="wc-cloze-en">
            ${st.checked ? (clozePack.cloze.revealHtml || highlightWritingPhraseInExample(clozePack.ex.en, cur.w)) : clozePack.cloze.clozeHtml}
          </div>
          <div class="wc-cloze-cn">${escapeHtml(clozePack.ex.cn)}</div>
          <div class="wc-target-cue">
            <span class="wc-target-cue-lbl">目标释义</span>
            <span class="wc-target-cue-body">${promptMeaningHtml}</span>
          </div>
        </div>
      ` : `
        <div class="listen-hint-meaning">
          <span class="listen-hint-label">中文提示</span>
          ${promptMeaningHtml}
          <div class="wc-word-slot-row">
            <span class="wc-slot-badge">${curKind === 'phrase' ? `${wordCount} 词` : `${letterCount} 字母`}</span>
            <span class="wc-slot-mask">${escapeHtml(singleWordSlot)}</span>
          </div>
        </div>
      `;

      const synonymPromptHtml = (!st.checked && st.synonymHit) ? `
        <div class="wc-syn-box">
          <div class="wc-syn-head">
            <strong>✨ 同义替换成立！</strong>
            <span>「<code>${escapeHtml(st.synonymHit.input)}</code>」在雅思学术语境中语义地道，已不计错题。本卡重点演练的是 <strong>${wordCount} 词</strong>目标表达（<code class="wc-syn-clue">${escapeHtml(synHintMask)}</code>）：</span>
          </div>
          <div class="wc-syn-actions">
            <button type="button" class="btn btn-sm" id="btn-write-syn-retry">✍️ 再敲一次目标词</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-write-accept-syn">✓ 直接展开目标用法卡并过关 →</button>
          </div>
        </div>
      ` : '';

      const wBudget = getDrillBudgetSec('writing', 'collocation', cur);
      const wPaused = Boolean(st.checked || st.synonymHit || isReviewingEarlierWrite || st.exitConfirmOpen);
      return dueTypoBarHtml +
        ((st.source === 'pack' && !st.isRetryWrong && st.resumeInfo && st.resumeInfo.isPartialResume) ? renderTrainerResumeCueBanner(st.resumeInfo, hasChunks ? '本小块搭配' : '写作搭配/词', 'writing') : '') +
        ((st.idx === 0 && st.roundTotal === 0 && !st.checked && !st.synonymHit) ? renderTrainerPreStartStrip(st.items.length, hasChunks ? '本小块搭配' : '写作搭配/词') : '') + `
        <div class="trainer-stage">
          ${renderDrillTimerTrackHtml('writing', wBudget)}
          <div class="trainer-meta-row">
            <span class="trainer-nav-inline">
              <button type="button" class="btn-xs-nav" id="btn-write-prev" ${st.idx > 0 ? '' : 'disabled'}>← 上一词</button>
              <span>${hasChunks ? `小块 <strong>${st.chunkIdx + 1}/${st.chunks.length}</strong> · ` : ''}进度 <strong>${st.idx + 1}</strong> / ${st.items.length}${writeRetryPending ? `（含回炉待巩固 ${writeRetryPending} 词）` : ''}</span>
              ${isReviewingEarlierWrite ? `<button type="button" class="btn-xs-nav is-accent" id="btn-write-jump-latest">回到最新题 →</button>` : ''}
            </span>
            <span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${renderRetryBadgeHtml(cur, '连续答对')}
              ${writeLeechHtml}
              ${renderDrillTimerPillHtml('writing', wBudget, wPaused)}
              <span class="kind-pill ${curKind === 'phrase' ? 'k-phrase' : ''}">${curKind === 'phrase' ? '词组' : '单词'}</span>
              <span>${clozePack.hasExample ? `语境挖空 · 共 ${wordCount} 词` : `精确核对 · 共 ${letterCount} 字母`}</span>
            </span>
          </div>
          <div class="trainer-deck ${st.checked ? 'is-split is-split-write' : ''}">
            <div class="trainer-pane-left">
              ${isReviewingEarlierWrite ? `
                <div class="trainer-review-banner">
                  <span>🔙 正在回看第 ${st.idx + 1} 题（已作答）</span>
                  <div class="trainer-nav-inline">
                    <button type="button" class="btn btn-sm" id="btn-write-retry-cur">↻ 重练此词</button>
                    <button type="button" class="btn btn-primary btn-sm" id="btn-write-jump-latest-2">回到最新题 →</button>
                  </div>
                </div>
              ` : ''}
              ${promptBlockHtml}

              <div class="spell-input-row">
                <input type="text" class="spell-input ${st.checked ? (st.lastOk ? 'is-ok' : 'is-bad') : (st.synonymHit ? 'is-syn' : '')}" id="write-cloze-input"
                  value="${escapeHtml(st.lastInput)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"
                  placeholder="${clozePack.hasExample ? '手敲空格中的英文搭配（原型或句中变位均可，免敲 sth/sb）...' : '手敲对应的英文高分词（支持英美拼写与同义词智能识别）...'}" ${st.checked ? 'readonly' : ''}>
                ${!st.checked ? `
                  <button type="button" class="btn btn-primary" id="btn-write-check">核对搭配${_trKbdHint('Enter', { paren: true, space: true })}</button>
                  <button type="button" class="btn" id="btn-write-hint" ${effHintLevel >= 2 ? 'disabled' : ''}>${hintBtnLabel}</button>
                  <button type="button" class="btn" id="btn-write-giveup">看答案</button>
                ` : `
                  <button type="button" class="btn" id="btn-write-retry-cur-inline">↻ 重练此词</button>
                `}
              </div>
              ${synonymPromptHtml}
            </div>

            ${st.checked ? `
              <div class="trainer-pane-right">
                <div class="diff-box ${(cur._wrongRetry ? (wWrongCleared || wWrongProgressed || (st.lastOk && wActiveSrs !== 1)) : (st.lastOk && !willRequeueWriteWrong)) ? 'is-ok' : 'is-bad'}">
                  <div class="w-diff-scroll">
                    <div class="w-diff-head">
                      <span class="w-diff-head-left">
                        <strong class="w-diff-title" style="color:${(cur._wrongRetry ? (wWrongCleared || wWrongProgressed || (st.lastOk && wActiveSrs !== 1)) : (st.lastOk && !willRequeueWriteWrong)) ? 'var(--accent-deep)' : 'var(--clay)'};">
                          ${cur._wrongRetry
                            ? (wWrongCleared
                              ? `✓ 错词连对 ${wWrongTarget}/${wWrongTarget} 次通关！`
                              : (wWrongProgressed
                                ? `🔁 错词巩固 ${wHistNextOk}/${wWrongTarget} · 再对 ${wWrongTarget - wHistNextOk} 次通关`
                                : (wActiveSrs === 2 && st.lastOk ? `🔁 错词待巩固 (${wHistNextOk}/${wWrongTarget})` : `✗ 再次答错 · 进度归零 (0/${wWrongTarget})`)))
                            : (willRequeueWriteWrong
                              ? (st.lastOk ? '✓ 已标「生疏」· 加入错词队列' : '✗ 拼写/介词有差异')
                              : (st.lastOk ? '✓ 搭配拼写与语境匹配通过！' : '✗ 拼写/介词有差异'))}
                        </strong>
                        ${(!st.lastOk && !st.synonymAccepted) ? `<span class="w-diff-legend">红=误/多 · 琥珀=漏</span>` : ''}
                        ${renderDrillResultSpeedBadge(st.lastTiming, st.lastOk)}
                      </span>
                      <span class="w-diff-status">${cur._wrongRetry
                        ? (wWrongCleared
                          ? (st.lastTiming && st.lastTiming.timedOut ? '超时慢输出记为 L2 模糊 · 已通关' : '✓ 已彻底通关')
                          : (wWrongProgressed
                            ? `切下题后再次入队 (${wHistNextOk}/${wWrongTarget}) 🔁`
                            : `重新入队 · 须连对 ${wWrongTarget} 次通关 🔁`))
                        : (willRequeueWriteWrong
                          ? '自动入队 · 须连对 2 次通关 🔁'
                          : (willRequeueWriteFuzzy ? '已标「模糊」· 队尾再考 🔁' : (st.lastOk ? (st.lastTiming && st.lastTiming.timedOut ? '超时慢输出 →「模糊 (1天)」' : (_trIsTouch() ? '已记「牢记」，点击「下一题」继续' : '已记「牢记」，按 Enter 下一题')) : '已记「生疏」，结合用法卡强化')))}</span>
                    </div>
                    ${st.lastGrammarNote ? `<div style="font-size:12px;color:var(--accent-deep);font-weight:600;">💡 ${escapeHtml(st.lastGrammarNote)}</div>` : ''}
                    ${st.synonymAccepted ? `
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:14px;">
                        <span class="good-chip">${escapeHtml(st.lastInput)}</span>
                        <span style="color:var(--ink-faint);font-weight:700;">≈</span>
                        <span class="good-chip">${escapeHtml(cur.w)}</span>
                      </div>
                    ` : (!st.lastOk ? `
                      <div class="diff-chars" style="font-size:15px;">${(() => {
                        const cj = clozePack.hasExample && clozePack.cloze && clozePack.cloze.anchorTextJoined;
                        const uTok0 = String(st.lastInput || '').trim().toLowerCase().split(/\s+/)[0] || '';
                        const cjTok0 = cj ? cj.trim().toLowerCase().split(/\s+/)[0] : '';
                        const wTok0 = String(cur.w || '').trim().toLowerCase().split(/\s+/)[0] || '';
                        const diffTarget = (cj && uTok0 && uTok0 === cjTok0 && uTok0 !== wTok0) ? cj : cur.w;
                        return buildWordDiffHtml(st.lastInput, diffTarget);
                      })()}</div>
                    ` : '')}
                    <div class="listen-std-row">
                      <strong>标准高分表达：</strong><span class="good-chip">${escapeHtml(cur.w)}</span>
                      <span class="kind-pill ${curKind === 'phrase' ? 'k-phrase' : ''}">${curKind === 'phrase' ? '词组' : '单词'}</span>
                      ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(cur.w)}">🔊 朗读</button>` : ''}
                      <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(cur.w)}" title="查牛津离线词典">📖</button>
                      ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(cur.w, { allowFamilyFallback: true }) : ''}
                      <span class="listen-std-meaning">${feedbackMeaningHtml}</span>
                    </div>
                    ${usageStripHtml}
                    ${morphStripHtml}
                    ${(!cur.usage && cur.tip) ? `<div style="font-size:12px;color:var(--ink-muted);">📌 ${formatRich(cur.tip)}</div>` : ''}
                    ${writingUsageCardHtml}
                  </div>
                  <div class="trainer-pane-foot" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding-top:6px;border-top:1px dashed var(--line);">
                    ${srsBtnsHtml('data-w-srs', wActiveSrs, '1 生疏', '2 模糊', '3 牢记')}
                    <div class="trainer-nav-inline">
                      ${st.idx > 0 ? `<button type="button" class="btn btn-sm" id="btn-write-prev-foot">← 上一词</button>` : ''}
                      <button type="button" class="btn btn-primary btn-sm" id="btn-write-next">${isLastColloc ? (hasChunks ? `完成本小块${_trKbdHint('Enter', { paren: true, space: true })} ✓` : `完成本组${_trKbdHint('Enter', { paren: true, space: true })} ✓`) : `下一题${_trKbdHint('Enter', { paren: true, space: true })} →`}</button>
                    </div>
                  </div>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }

    if (st.transIdx >= activeTransPool.length) st.transIdx = 0;
    const curNote = activeTransPool[st.transIdx];
    if (!st.transDraft) {
      const saved = getActiveDraft(curNote.id);
      if (saved) st.transDraft = saved;
    }
    const wc = countWords(st.transDraft);
    const isMastered = data.masteredSet.has(curNote.id);
    const hintChips = (curNote.extensions || []).filter(e => !e.muted).map(e => `${e.key}：${formatRich(e.val)}`);
    const transBudget = getDrillBudgetSec('writing', 'translation');
    const ammoList = Array.isArray(st.transAmmoPhrases) ? st.transAmmoPhrases : [];
    if (!(st.transUsedAmmo instanceof Set)) st.transUsedAmmo = new Set();
    if (!(st.transManualUsedAmmo instanceof Set)) st.transManualUsedAmmo = new Set();
    if (ammoList.length && st.transDraft) {
      ammoList.forEach(a => {
        if (matchWritingAmmoPhrase(a.w, st.transDraft)) st.transUsedAmmo.add(a.w);
      });
    }
    const ammoUsedCnt = ammoList.filter(a => st.transUsedAmmo.has(a.w) || st.transManualUsedAmmo.has(a.w)).length;
    const ammoBarHtml = ammoList.length ? `
      <div class="cue-card-box" id="write-trans-ammo-bar" style="background:var(--paper);padding:10px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          <strong style="font-size:12.5px;">🎯 本块写作搭配弹药（<span id="w-trans-ammo-cnt">${ammoUsedCnt}</span>/${ammoList.length}）· 点击插入或输入即点亮</strong>
          <button type="button" class="btn btn-sm" id="btn-trans-ammo-clear" style="padding:2px 8px;font-size:11px;">× 收起弹药条</button>
        </div>
        <div class="phrase-chip-grid" id="w-trans-ammo-grid">
          ${ammoList.map(ph => {
            const used = st.transUsedAmmo.has(ph.w) || st.transManualUsedAmmo.has(ph.w);
            const shortM = String(ph.m || '').replace(/\r?\n+/g, '；').slice(0, 28);
            return `
              <button type="button" class="phrase-chip ${used ? 'is-used' : ''}" data-w-ammo-w="${escapeHtml(ph.w)}" title="${escapeHtml(ph.m || ph.w)}">
                <div class="phrase-chip-top">
                  <span class="phrase-chip-en">${used ? '✓ ' : '○ '}${escapeHtml(ph.w)}</span>
                </div>
                ${shortM ? `<span class="phrase-chip-cn">${escapeHtml(shortM)}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const wTransSubmitLbl = _trFmtKbd('Ctrl+Enter');
    const wTransStepLbl = _trIsApple() ? '⌃⌥←/→' : 'Alt+←/→';
    const wTransNextLbl = _trIsApple() ? '⌃⌥→' : 'Alt+→';

    return `
      <div class="trainer-stage">
        ${renderDrillTimerTrackHtml('writing', transBudget)}
        <div class="trainer-meta-row">
          <span>中译英全句限时手敲<span class="kbd-hint"> · <span class="kbd-key">${escapeHtml(wTransSubmitLbl)}</span> 提交保存 · <span class="kbd-key">${escapeHtml(wTransStepLbl)}</span> 切题</span></span>
          ${renderDrillTimerPillHtml('writing', transBudget, st.transRevealed || st.exitConfirmOpen)}
        </div>
        <div class="trainer-deck ${st.transRevealed ? 'is-split' : ''}">
          <div class="trainer-pane-left">
            <div style="font-size:15.5px;font-weight:700;color:var(--ink);line-height:1.65;">${escapeHtml(curNote.prompt)}</div>
            ${st.transShowHint && hintChips.length ? `
              <div style="padding:8px 12px;border-radius:8px;background:var(--paper);border:1px dashed var(--accent-border);font-size:12.5px;display:flex;flex-direction:column;gap:4px;">
                ${hintChips.map(h => `<div>${h}</div>`).join('')}
              </div>
            ` : ''}
            ${ammoBarHtml}
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;font-size:12px;color:var(--ink-faint);">
                <span>手敲完整英文句（草稿自动保存<span class="kbd-hint"> · ${escapeHtml(wTransSubmitLbl)} 核对保存</span>）</span>
                <span id="write-word-count" style="font-variant-numeric:tabular-nums;">当前词数：${wc} words</span>
              </div>
              <textarea class="trans-box" id="write-trans-input" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="在这里写出你的英文翻译...">${escapeHtml(st.transDraft)}</textarea>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-trans-reveal">${st.transRevealed ? `更新并保存最新译文${_trKbdHint('Ctrl+Enter', { paren: true, space: true })}` : `完成作答 · 展开 Band 8.0+ 对照${_trKbdHint('Ctrl+Enter', { paren: true, space: true })}`}</button>
              <button type="button" class="btn btn-sm" id="btn-trans-copy-prompt">📋 复制批改 Prompt</button>
              ${hintChips.length ? `<button type="button" class="btn btn-sm" id="btn-trans-hint">${st.transShowHint ? '隐藏关键词' : '关键词提示'}</button>` : ''}
              <button type="button" class="btn btn-sm" id="btn-trans-clear">清空</button>
            </div>
          </div>

          ${st.transRevealed ? `
            <div class="trainer-pane-right">
              ${st.transTiming && st.transTiming.active ? `<div style="display:flex;align-items:center;gap:8px;">${renderDrillResultSpeedBadge(st.transTiming, true, st.transTiming.timedOut ? `构思用时 ${formatDrillSec(st.transTiming.elapsedSec)}（超出 ${formatDrillSec(st.transTiming.budgetSec)} 建议）` : '')}</div>` : ''}
              <div class="compare-col is-model">
                <div class="band8-kicker">BAND 8.0+ 学术书面范式</div>
                ${(curNote.writingVersions || []).map(v => `
                  <div class="ver-entry">
                    ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
                    <div class="en-hero" style="font-size:15px;">${escapeHtml(v.text)}</div>
                    ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
                  </div>
                `).join('')}
                ${curNote.baseline ? `<div style="margin-top:6px;padding-top:8px;border-top:1px solid var(--line-soft);font-size:12px;color:var(--ink-muted);"><strong>保底参考：</strong>${escapeHtml(curNote.baseline)}</div>` : ''}
              </div>
              ${transNotes.length ? `
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                  <button type="button" class="mastery-btn ${isMastered ? 'checked' : ''}" data-master-id="${escapeHtml(curNote.id)}">${isMastered ? '✓ 已掌握本句' : '○ 标记掌握本句'}</button>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-trans-next-2">下一题<span class="kbd-hint"> (${escapeHtml(wTransNextLbl)})</span> →</button>
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderWritingTrainer(data) {
    const st = ensureWritingChunkState(data);
    const modPacks = data.packs.filter(p => p.module === 'writing');
    const noteCollocs = extractWritingNoteCollocations(data);
    const transNotes = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
    const activeTransPool = transNotes.length ? transNotes : WRITING_TRANSLATION_FALLBACK;
    const cp = ensureTrainerAutoAligned(data, 'writing');
    const cpPartId = getCpPartId(cp);

    if (st.mode === 'collocation' && st.source === 'due') ensureDueQueueFresh(data, 'writing');
    if (st.mode === 'collocation' && (!st.items.length || !st.chunks.length)) initWritingCollocations(data);
    st._pendingLobby = false;
    const hasChunks = Boolean(st.mode === 'collocation' && Array.isArray(st.chunks) && st.chunks.length > 1);

    const modeTabsHtml = `
      <div class="trainer-mode-tabs">
        <button type="button" class="trainer-mode-btn ${st.mode === 'collocation' ? 'active' : ''}" data-w-mode="collocation">1. 搭配挖空</button>
        <button type="button" class="trainer-mode-btn ${st.mode === 'translation' ? 'active' : ''}" data-w-mode="translation">2. 全句中译英</button>
      </div>
    `;

    let topControlsHtml = '';
    if (st.mode === 'collocation') {
      const wDuePart = getSafeDailyReviewPartition(data, 'writing');
      const showInlineSizeSwitcher = Boolean(st.source === 'pack' && st.fullPool.length > 5 && !hasChunks);
      const sourceBar = `
        <div class="trainer-source-bar">
          <select class="filter-select" id="write-source-sel">
            <option value="pack" ${st.source === 'pack' ? 'selected' : ''}>写作分级词包（${modPacks.length} 组）</option>
            <option value="notes" ${st.source === 'notes' ? 'selected' : ''}>范文自动抽取高分搭配（${noteCollocs.length} 条）</option>
            <option value="due" ${st.source === 'due' ? 'selected' : ''}>写作待复习队列（急需 ${wDuePart.requiredCount} 条${wDuePart.bufferedCount > 0 ? ` / 共 ${wDuePart.totalDue}` : ''}）</option>
          </select>
          ${st.source === 'pack' && modPacks.length ? `
            <select class="filter-select" id="write-pack-sel">
              ${packOptsHtml(modPacks, st.packId, cpPartId)}
            </select>
          ` : ''}
          <button type="button" class="btn btn-sm" id="btn-write-shuffle">随机洗牌</button>
          ${st.items.length ? `<button type="button" class="btn btn-sm ${st.previewOpen ? 'btn-primary' : ''}" id="btn-tp-open">${st.previewOpen ? (st._isReadyLobby ? '▶ 开始练习' : '← 返回练习') : (hasChunks ? `👀 预习本小块 (${st.items.length})` : `👀 预习本组词组 (${st.items.length})`)}</button>` : ''}
          ${renderDrillTimerGearHtml('writing')}
          ${showInlineSizeSwitcher ? renderWritingChunkSizeGroupHtml(st, true) : ''}
          <label class="mode-pill ${st.alwaysShowHint ? 'active' : ''}" id="btn-write-toggle-hint" style="margin-left:auto;" title="开启后默认在空格槽位露出首字母，关闭则仅显示词数/字母数槽位">
            <span>${st.alwaysShowHint ? '常驻首字母：开' : '常驻首字母：关'}</span>
          </label>
        </div>
      `;
      const chunkBarHtml = st.source === 'due'
        ? renderDueSoftCapBarHtml(data, 'writing', st)
        : (hasChunks ? renderWritingChunkBarHtml(st, data.srs || {}) : '');
      topControlsHtml = sourceBar + chunkBarHtml;
    } else {
      if (st.transIdx >= activeTransPool.length) st.transIdx = 0;
      const curNote = activeTransPool[st.transIdx];
      topControlsHtml = `
        <div class="trainer-source-bar">
          <span id="w-trans-title-wrap">题库：<strong>${escapeHtml(curNote.id)} · ${escapeHtml(curNote.title)}</strong>（${st.transIdx + 1} / ${activeTransPool.length}）</span>
          <div style="margin-left:auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${renderDrillTimerGearHtml('writing')}
            <button type="button" class="btn btn-sm" id="btn-trans-prev">← 上一题</button>
            <button type="button" class="btn btn-sm" id="btn-trans-next">下一题 →</button>
          </div>
        </div>
      `;
    }

    const stageHtml = renderWritingStageHtml(data, modPacks, activeTransPool, transNotes, hasChunks);

    const kbdTips = st.mode === 'collocation'
      ? `<span><span class="kbd-key">Enter</span>核对搭配 / 下一题</span><span><span class="kbd-key">Space</span>朗读整句例句</span><span><span class="kbd-key">←</span>回看上一词</span><span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span>微调艾宾浩斯评级</span>`
      : `<span><span class="kbd-key">${escapeHtml(_trFmtKbd('Ctrl+Enter'))}</span>提交核对并保存译文</span><span><span class="kbd-key">${escapeHtml(_trIsApple() ? '⌃⌥←' : 'Alt+←')}</span>上一题</span><span><span class="kbd-key">${escapeHtml(_trIsApple() ? '⌃⌥→' : 'Alt+→')}</span>下一题</span>`;

    return `
      <div class="trainer-shell${hasChunks ? ' has-w-chunk-bar' : ''}">
        ${renderTrainerCompactHead(data, 'writing', cp, {
          title: '✍️ 写作实战',
          modeTabsHtml,
          kbdTips
        })}
        ${topControlsHtml}
        <div id="trainer-stage-host" data-trainer-mod="writing" data-trainer-mode="${escapeHtml(st.mode)}">${stageHtml}</div>
      </div>
    `;
  }

  function restoreWritingIdxState(targetIdx) {
    const st = trainerState.writing;
    st.roundDone = false;
    st.idx = Math.max(0, Math.min(st.items.length - 1, targetIdx));
    resetWriteCard(st);
    const hist = (st.history && st.history[st.idx]) || null;
    if (hist && hist.checked) {
      Object.assign(st, { checked: true, lastInput: hist.lastInput || '', lastOk: Boolean(hist.lastOk), lastGrammarNote: hist.lastGrammarNote || '', lastTiming: hist.timing || null, synonymAccepted: Boolean(hist.synonymAccepted), exampleIdx: typeof hist.exampleIdx === 'number' ? hist.exampleIdx : 0 });
    } else {
      st.exampleIdx = pickRandomWritingExampleIdx(st.items[st.idx], -1);
    }
  }

  function goPrevWritingColloc() {
    const st = trainerState.writing;
    if (!st.items.length) return;
    if (st.roundDone) {
      restoreWritingIdxState(st.items.length - 1);
      renderTrainerStageOnly('writing');
      return;
    }
    if (st.idx <= 0) return;
    restoreWritingIdxState(st.idx - 1);
    renderTrainerStageOnly('writing');
  }

  function retryCurrentWritingColloc() {
    const st = trainerState.writing;
    if (!st.items[st.idx]) return;
    resetWriteCard(st);
    st.exampleIdx = pickRandomWritingExampleIdx(st.items[st.idx], st.exampleIdx);
    st._checkedAt = 0;
    stopDrillTimer();
    renderTrainerStageOnly('writing');
    const inp = byId('write-cloze-input');
    if (inp) _trFocusIfKbd(inp);
  }

  function jumpWritingToLatest() {
    const st = trainerState.writing;
    if (!st.items.length) return;
    const maxI = Math.min(st.items.length - 1, Number(st.maxReachedIdx) || 0);
    const nextFresh = (st.history && st.history[maxI] && maxI + 1 < st.items.length) ? (maxI + 1) : maxI;
    restoreWritingIdxState(nextFresh);
    renderTrainerStageOnly('writing');
    if (!st.checked) {
      const inp = byId('write-cloze-input');
      if (inp) _trFocusIfKbd(inp);
    }
    scrollTrainerStageIntoView();
  }

  function acceptWritingSynonymAndPass() {
    const st = trainerState.writing;
    const cur = st.items[st.idx];
    if (!cur || !st.synonymHit) return;
    const timing = captureDrillTimingResult('writing');
    const synIn = st.synonymHit.input || '';
    if (!st.history || typeof st.history !== 'object') st.history = {};
    const alreadyRecorded = Boolean(st.history[st.idx]);
    const { isWr, wrongNextOk, autoLv: synAutoLv } = calcWrongOutcome(cur, true, timing.timedOut);
    Object.assign(st, { lastInput: synIn, lastOk: true, synonymAccepted: true, lastTiming: timing, lastGrammarNote: `同义替换「${synIn}」已认可过关！建议顺手对比下方目标搭配「${cur.w}」的用法卡`, synonymHit: null, checked: true, _checkedAt: Date.now() });
    const entry = { lastInput: synIn, lastOk: true, synonymAccepted: true, lastGrammarNote: st.lastGrammarNote, timing, exampleIdx: st.exampleIdx, lv: synAutoLv, checked: true };
    if (typeof wrongNextOk === 'number') entry.wrongNextOk = wrongNextOk;
    st.history[st.idx] = entry;
    st.maxReachedIdx = Math.max(st.maxReachedIdx || 0, st.idx);
    if (!alreadyRecorded && !cur._fuzzyRetry && !isWr) { st.roundTotal = (st.roundTotal || 0) + 1; st.roundRight = (st.roundRight || 0) + 1; recordRoundTimingStats(st, timing); }
    setSrsRating('writing', cur.w, cur.m, synAutoLv, !alreadyRecorded && !cur._fuzzyRetry && !isWr, true, '');
    renderTrainerStageOnly('writing');
    scrollTrainerFeedbackIntoView('.diff-box');
  }

  function submitWritingColloc(forceGiveUp, dataOpt) {
    const st = trainerState.writing;
    const cur = st.items[st.idx];
    if (!cur || st.checked) return;
    const inp = byId('write-cloze-input');
    const rawTyped = inp ? inp.value.trim() : '';
    const hadSynonymHit = Boolean(st.synonymHit);
    const val = forceGiveUp ? '' : rawTyped;
    if (!forceGiveUp && !val) { showToast('请先输入英文搭配，或点击「首字母提示」'); return; }
    if (!forceGiveUp && st.synonymHit && val.toLowerCase() === String(st.synonymHit.input || '').trim().toLowerCase()) { acceptWritingSynonymAndPass(); return; }

    const clozePack = getActiveWritingClozeInfo(st, cur);
    const data = dataOpt || getMergedData();
    const allWItems = data && Array.isArray(data.packs) ? data.packs.filter(p => p.module === 'writing').flatMap(p => p.items || []) : st.items;
    let res;
    let rawIsSyn = false;
    if (forceGiveUp) {
      if (!hadSynonymHit && rawTyped && typeof checkWritingCollocationAnswer === 'function') {
        try {
          const probe = checkWritingCollocationAnswer(rawTyped, cur, clozePack.cloze, allWItems);
          if (probe && probe.status === 'synonym') rawIsSyn = true;
        } catch (e) {}
      }
      res = { status: 'wrong', note: (hadSynonymHit || rawIsSyn) ? '已展开目标表达（原有效同义替换未记入拼写错词）' : '' };
    } else if (typeof checkWritingCollocationAnswer === 'function') {
      res = checkWritingCollocationAnswer(val, cur, clozePack.cloze, allWItems);
    } else {
      const m = checkSpellingMatch(val, cur.w);
      res = { status: m.ok ? 'exact' : 'wrong', note: m.variantNote || '' };
    }

    if (res.status === 'synonym') {
      pauseDrillTimer();
      Object.assign(st, { lastInput: val, synonymHit: { input: val }, _checkedAt: Date.now() });
      renderTrainerStageOnly('writing');
      const inp2 = byId('write-cloze-input');
      if (inp2 && _trFocusIfKbd(inp2)) inp2.select();
      scrollTrainerFeedbackIntoView('.wc-syn-box');
      return;
    }

    const timing = captureDrillTimingResult('writing');
    const isOk = res.status === 'exact';
    if (!st.history || typeof st.history !== 'object') st.history = {};
    const alreadyRecorded = Boolean(st.history[st.idx]);
    const { isWr, wrongNextOk, autoLv } = calcWrongOutcome(cur, isOk, timing.timedOut);
    Object.assign(st, { lastInput: val, lastOk: isOk, synonymAccepted: false, lastTiming: timing, lastGrammarNote: res.note || '', synonymHit: null, checked: true, _checkedAt: Date.now() });
    const entry = { lastInput: val, lastOk: isOk, synonymAccepted: false, lastGrammarNote: st.lastGrammarNote, timing, exampleIdx: st.exampleIdx, lv: autoLv, checked: true };
    if (typeof wrongNextOk === 'number') entry.wrongNextOk = wrongNextOk;
    st.history[st.idx] = entry;
    st.maxReachedIdx = Math.max(st.maxReachedIdx || 0, st.idx);
    if (!alreadyRecorded) {
      if (!cur._fuzzyRetry && !isWr) { st.roundTotal = (st.roundTotal || 0) + 1; recordRoundTimingStats(st, timing, { gaveUp: forceGiveUp }); if (isOk) st.roundRight = (st.roundRight || 0) + 1; }
      if (!isOk) pushWrongItem(st, cur);
    }
    const typoForSrs = (isOk || forceGiveUp || hadSynonymHit || rawIsSyn || res.status === 'synonym') ? '' : val;
    setSrsRating('writing', cur.w, cur.m, autoLv, !alreadyRecorded && !cur._fuzzyRetry && !isWr, isOk, typoForSrs);
    renderTrainerStageOnly('writing');
    scrollTrainerFeedbackIntoView('.diff-box');
  }

  function applyWritingSrsChoice(lv) {
    const st = trainerState.writing;
    const cur = st.items[st.idx];
    if (!cur) return;
    if (!st.history || typeof st.history !== 'object') st.history = {};
    const { isWr, curOk, target, wrongNextOk, effLv } = calcWrongManual(cur, lv);
    const nextHist = { ...(st.history[st.idx] || {}), lv: effLv };
    if (typeof wrongNextOk === 'number') nextHist.wrongNextOk = wrongNextOk;
    else delete nextHist.wrongNextOk;
    st.history[st.idx] = nextHist;
    if (lv === 1) pushWrongItem(st, cur);
    else if (!isWr && lv >= 3 && Array.isArray(st.roundWrongItems)) {
      const kLow = String(cur.w || '').toLowerCase();
      st.roundWrongItems = st.roundWrongItems.filter(it => String(it.w || '').toLowerCase() !== kLow);
    }
    setSrsRating('writing', cur.w, cur.m, effLv, false);
    const plan = getTrainerRequeuePlan(st, st.idx);
    showToast(plan ? (plan.kind === 'wrong' ? (isWr && wrongNextOk > curOk ? `🔁 错词巩固 ${wrongNextOk}/${target} · 切下一题后将再次入队` : '已标「生疏」· 切下一题后将自动入队须连续答对 2 次通关 🔁') : '已标「模糊」· 切下一题时将自动插回队尾再考一次 🔁') : (isWr && wrongNextOk >= target ? '✓ 错词已连续答对 2/2 次，彻底通关！' : `已调整为「${lv === 3 ? '牢记进阶' : (lv === 2 ? '模糊' : '生疏')}」`));
    renderTrainerStageOnly('writing');
  }

  function advanceWritingColloc() {
    const st = trainerState.writing;
    if (!st.items.length) return;
    enqueueTrainerRetry(st, st.idx);
    if (st.idx + 1 >= st.items.length) {
      st.roundDone = true;
      st._roundDoneAt = Date.now();
      resetWriteCard(st);
      stopDrillTimer();
      renderTrainerStageOnly('writing');
      return;
    }
    restoreWritingIdxState(st.idx + 1);
    st.maxReachedIdx = Math.max(st.maxReachedIdx || 0, st.idx);
    renderTrainerStageOnly('writing');
    if (!st.checked) {
      const inp = byId('write-cloze-input');
      if (inp) _trFocusIfKbd(inp);
    }
    scrollTrainerStageIntoView();
  }

  function advanceWritingToNextChunk(data) {
    const st = ensureWritingChunkState(data);
    if (!st || !Array.isArray(st.chunks) || st.chunkIdx + 1 >= st.chunks.length) return false;
    const freshData = getMergedData();
    const nextIdx = st.chunkIdx + 1;
    selectWritingChunk(freshData, nextIdx, { openReadyLobby: true });
    renderTrainerStageOnly('writing');
    const rangeStr = formatWritingChunkRange(st.chunks, nextIdx);
    if (!st.previewOpen) {
      const inp = byId('write-cloze-input');
      if (inp) _trFocusIfKbd(inp);
    }
    showToast(st.previewOpen
      ? `已切入 小块 ${nextIdx + 1}/${st.chunks.length}（第 ${rangeStr} 词）· 可先速览再开练`
      : `已切入 小块 ${nextIdx + 1}/${st.chunks.length}（第 ${rangeStr} 词）`);
    return true;
  }

  function startWritingNextOrRestart(data) {
    const st = ensureWritingChunkState(data);
    if (!st || (!st.roundDone && !(st.source === 'due' && !st.items.length))) return;
    if (st.source === 'due') {
      handleDueDoneHandoff(data, 'writing');
      return;
    }
    if (Array.isArray(st.chunks) && st.chunks.length > 1 && st.chunkIdx + 1 < st.chunks.length) {
      advanceWritingToNextChunk(data);
      return;
    }
    const np = (st.source === 'pack' && st.packId) ? getNextPackForModule(data, 'writing', st.packId) : null;
    if (np) {
      advanceTrainerToPack(data, 'writing', np);
    } else {
      initWritingCollocations(data);
      renderTrainerStageOnly('writing');
    }
  }

  function getWritingTransPool(data) {
    const tPool = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
    return tPool.length ? tPool : WRITING_TRANSLATION_FALLBACK;
  }

  function submitWritingTranslation(dataOpt) {
    const data = dataOpt || getMergedData();
    const st = ensureWritingChunkState(data);
    const activePool = getWritingTransPool(data);
    const curNote = activePool[st.transIdx % activePool.length];
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    const ta = byId('write-trans-input');
    if (ta) st.transDraft = ta.value;
    if (st.transDraft.trim() && curNote) {
      const wc = countWords(st.transDraft);
      const attemptObj = {
        date: getTodayIso(),
        ts: getNowIso(),
        mode: 'translation',
        taskType: 'Translation',
        wordCount: wc,
        prompt: curNote.prompt,
        text: st.transDraft.trim()
      };
      const prev = (getMergedData().noteMemory && getMergedData().noteMemory[curNote.id]) || {};
      const nextBestWc = Math.max(Number(prev.bestWordCount) || 0, wc);
      if (typeof recordNoteAttempt === 'function') {
        recordNoteAttempt(curNote.id, attemptObj, { score: wc });
        updateNoteMemory(curNote.id, { bestWordCount: nextBestWc });
      } else {
        updateNoteMemory(curNote.id, {
          reviewCount: (Number(prev.reviewCount) || 0) + 1,
          bestScore: Math.max(Number(prev.bestScore) || 0, wc),
          bestWordCount: nextBestWc,
          lastAttempt: attemptObj
        });
      }
    }
    st.transTiming = captureDrillTimingResult('writing');
    if (!st.transRevealed) recordTodayActivity(true, 'writing', 2, { examDone: true });
    st.transRevealed = true;
    renderTrainerStageOnly('writing');
  }

  function stepWritingTranslation(dataOpt, delta) {
    const data = dataOpt || getMergedData();
    const st = ensureWritingChunkState(data);
    const activePool = getWritingTransPool(data);
    if (!activePool.length) return;
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    st.transIdx = (st.transIdx + delta + activePool.length) % activePool.length;
    const nextNote = activePool[st.transIdx];
    st.transDraft = nextNote ? getActiveDraft(nextNote.id) : '';
    st.transRevealed = false;
    st.transShowHint = false;
    st.transTiming = null;
    stopDrillTimer();
    renderTrainerStageOnly('writing');
    const ta = byId('write-trans-input');
    if (ta) _trFocusIfKbd(ta);
  }

  function bindWritingStage(host, data) {
    const st = ensureWritingChunkState(data);
    bindTrainerStageResumeDismiss(host, 'writing');
    bindTrainerGroupPreview(host, 'writing', st, 'write-cloze-input');
    bindDrillTimerPill(host);
    bindDueSoftCapControls(host, data, 'writing');
    bindCrossModuleNextBtn(host);

    if (st.mode === 'collocation') {
      const wCur = st.items[st.idx] || null;
      const wKey = wCur ? `W:col:${st.packId || st.source}:${st.chunkIdx}:${st.idx}:${wCur.w}` : '';
      const wBudget = wCur ? getDrillBudgetSec('writing', 'collocation', wCur) : 0;
      const isRevW = Boolean(st.history && st.history[st.idx] && st.idx < (st.maxReachedIdx || 0));
      const wRun = Boolean(wCur && !st.checked && !st.synonymHit && !st.previewOpen && !st.exitConfirmOpen && !st.roundDone && !isRevW);
      syncDrillTimerForActiveView('writing', wKey, wBudget, wRun);
    } else {
      const aPoolNow = getWritingTransPool(data);
      const curTNote = aPoolNow[st.transIdx % aPoolNow.length];
      syncDrillTimerForActiveView('writing', curTNote ? `W:trans:${curTNote.id}` : '', getDrillBudgetSec('writing', 'translation'), Boolean(curTNote && !st.transRevealed && !st.previewOpen && !st.exitConfirmOpen));
    }

    onClickId('btn-write-swap-ex', () => { const cur = st.items[st.idx]; if (!cur) return; st.exampleIdx = pickRandomWritingExampleIdx(cur, st.exampleIdx); renderTrainerStageOnly('writing'); const el = byId('write-cloze-input'); if (el) _trFocusIfKbd(el); });
    onClickId('btn-write-prev', goPrevWritingColloc);
    onClickId('btn-write-prev-foot', goPrevWritingColloc);
    onClickId('btn-write-retry-cur', retryCurrentWritingColloc);
    onClickId('btn-write-retry-cur-inline', retryCurrentWritingColloc);
    onClickId('btn-write-jump-latest', jumpWritingToLatest);
    onClickId('btn-write-jump-latest-2', jumpWritingToLatest);
    onClickId('btn-write-syn-retry', () => { st.synonymHit = null; st.lastInput = ''; renderTrainerStageOnly('writing'); focusNoScroll(byId('write-cloze-input')); });
    onClickId('btn-write-accept-syn', acceptWritingSynonymAndPass);
    onClickId('btn-write-handoff-trans', () => handoffWritingChunkToTranslation(getMergedData()));

    const inp = byId('write-cloze-input');
    if (inp) {
      if (!st.checked) setTimeout(() => _trFocusIfKbd(inp), 20);
      inp.addEventListener('input', () => {
        if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
      });
      inp.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (st.checked && e.code === 'Space') { e.preventDefault(); e.stopPropagation(); speakActiveWritingExample(); return; }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.stopPropagation();
        if (st.checked) advanceWritingColloc();
        else if (st.synonymHit && String(inp.value || '').trim().toLowerCase() === String(st.synonymHit.input || '').trim().toLowerCase()) acceptWritingSynonymAndPass();
        else submitWritingColloc(false, data);
      });
    }
    onClickId('btn-write-check', () => submitWritingColloc(false, data));
    onClickId('btn-write-hint', () => { if (drillTimer.pausedByReload) resumeDrillTimerFromReload(); const eff = Math.max(Number(st.hintLevel) || 0, st.alwaysShowHint ? 1 : 0); st.hintLevel = Math.min(2, eff + 1); st.showHint = true; renderTrainerStageOnly('writing'); const el = byId('write-cloze-input'); if (el) _trFocusIfKbd(el); });
    onClickId('btn-write-giveup', () => submitWritingColloc(true, data));
    onClickId('btn-write-next', advanceWritingColloc);
    onClickId('btn-write-next-chunk', () => advanceWritingToNextChunk(data));
    onClickId('btn-write-next-pack', () => { const np = getNextPackForModule(data, 'writing', st.packId); if (np) advanceTrainerToPack(data, 'writing', np); });
    onClickId('btn-write-retry-wrong', () => {
      const wrongs = Array.isArray(st.roundWrongItems) ? st.roundWrongItems.map(cleanRetryItem) : [];
      if (!wrongs.length) return;
      st.resumeInfo = null;
      resetWritingChunkSession(st, wrongs);
      st.isRetryWrong = true;
      st.previewOpen = false;
      st._isReadyLobby = false;
      stopDrillTimer();
      renderTrainerStageOnly('writing');
      showToast(st.chunks.length > 1 ? `开始巩固本小块 ${wrongs.length} 个错词` : `开始回炉本组 ${wrongs.length} 个错词`);
    });
    onClickId('btn-write-restart-chunk', () => { selectWritingChunk(getMergedData(), st.chunkIdx, { preservePreview: false }); renderTrainerStageOnly('writing'); _trFocusIfKbd(byId('write-cloze-input')); showToast(`重新开始本小块（共 ${st.items.length} 词）`); });
    onClickId('btn-write-chunk-rest', () => { stopDrillTimer(); cancelTts(); st.exitConfirmOpen = false; st._isReadyLobby = false; st.previewOpen = false; if (typeof persistPartLastStudied === 'function') persistPartLastStudied('writing'); navigateTo('focus', 'notes'); showToast('已保存本小块进度，先歇一下！下次回来自动续练'); });
    onClickId('btn-write-restart', () => { initWritingCollocations(data); renderTrainerStageOnly('writing'); });

    host.querySelectorAll('[data-w-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyWritingSrsChoice(Number(btn.dataset.wSrs));
      });
    });
    host.querySelectorAll('[data-wu-ex-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = btn.dataset.wuExTab;
        const wrap = btn.closest('.wu-examples');
        if (!wrap) return;
        wrap.querySelectorAll('[data-wu-ex-tab]').forEach(b => b.classList.toggle('active', b === btn));
        wrap.querySelectorAll('[data-wu-ex-pane]').forEach(p => p.classList.toggle('is-active', p.dataset.wuExPane === idx));
      });
    });

    bindTrainerSpeakBtns(host);

    const activePool = getWritingTransPool(data);
    const curNote = activePool[st.transIdx % activePool.length];
    const transBox = byId('write-trans-input');

    const syncTransAmmoLights = txt => {
      const ammoList = Array.isArray(st.transAmmoPhrases) ? st.transAmmoPhrases : [];
      if (!ammoList.length) return;
      if (!(st.transUsedAmmo instanceof Set)) st.transUsedAmmo = new Set();
      if (!(st.transManualUsedAmmo instanceof Set)) st.transManualUsedAmmo = new Set();
      let usedCnt = 0;
      ammoList.forEach(ph => {
        const hit = matchWritingAmmoPhrase(ph.w, txt);
        if (hit) st.transUsedAmmo.add(ph.w);
        else st.transUsedAmmo.delete(ph.w);
        const isUsed = hit || st.transManualUsedAmmo.has(ph.w);
        if (isUsed) usedCnt++;
        const chip = host.querySelector(`[data-w-ammo-w="${CSS.escape(ph.w)}"]`);
        if (chip) {
          chip.classList.toggle('is-used', isUsed);
          const enEl = chip.querySelector('.phrase-chip-en');
          if (enEl) enEl.textContent = `${isUsed ? '✓ ' : '○ '}${ph.w}`;
        }
      });
      const cntEl = byId('w-trans-ammo-cnt');
      if (cntEl) cntEl.textContent = String(usedCnt);
    };

    if (transBox) {
      transBox.addEventListener('input', () => {
        if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
        st.transDraft = transBox.value;
        if (curNote) setActiveDraft(curNote.id, st.transDraft);
        const wcEl = byId('write-word-count');
        if (wcEl) wcEl.textContent = `当前词数：${countWords(st.transDraft)} words`;
        syncTransAmmoLights(st.transDraft);
      });
      transBox.addEventListener('blur', () => {
        if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
      });
    }

    onClickId('btn-trans-ammo-clear', () => {
      st.transAmmoPhrases = [];
      st.transUsedAmmo = new Set();
      st.transManualUsedAmmo = new Set();
      renderTrainerStageOnly('writing');
    });

    host.querySelectorAll('[data-w-ammo-w]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rawW = btn.dataset.wAmmoW || '';
        if (!rawW) return;
        const insertStr = typeof stripWritingPlaceholders === 'function'
          ? (stripWritingPlaceholders(rawW).replace(/\s*\.{2,}\s*/g, ' ').trim() || rawW)
          : rawW;
        if (!(st.transManualUsedAmmo instanceof Set)) st.transManualUsedAmmo = new Set();
        st.transManualUsedAmmo.add(rawW);
        if (transBox) {
          const start = typeof transBox.selectionStart === 'number' ? transBox.selectionStart : transBox.value.length;
          const end = typeof transBox.selectionEnd === 'number' ? transBox.selectionEnd : transBox.value.length;
          const before = transBox.value.slice(0, start);
          const after = transBox.value.slice(end);
          const needLead = before.length > 0 && !/\s$/.test(before);
          const needTrail = after.length > 0 && !/^\s/.test(after);
          const inserted = `${needLead ? ' ' : ''}${insertStr}${needTrail ? ' ' : ''}`;
          transBox.value = before + inserted + after;
          const nextPos = before.length + inserted.length;
          st.transDraft = transBox.value;
          if (curNote) setActiveDraft(curNote.id, st.transDraft);
          const wcEl = byId('write-word-count');
          if (wcEl) wcEl.textContent = `当前词数：${countWords(st.transDraft)} words`;
          focusNoScroll(transBox);
          try { transBox.setSelectionRange(nextPos, nextPos); } catch (e) {}
          syncTransAmmoLights(st.transDraft);
        }
      });
    });

    onClickId('btn-trans-reveal', () => submitWritingTranslation(data));
    const cpBtn = byId('btn-trans-copy-prompt');
    if (cpBtn && curNote) {
      cpBtn.addEventListener('click', () => {
        copyTextToClipboard(buildWritingGradingPrompt(curNote, st.transDraft), '已复制译文 + 雅思考官批改 Prompt！');
      });
    }
    onClickId('btn-trans-hint', () => { st.transShowHint = !st.transShowHint; renderTrainerStageOnly('writing'); });
    onClickId('btn-trans-clear', () => { st.transDraft = ''; if (curNote) { setActiveDraft(curNote.id, ''); if (typeof flushActiveDrafts === 'function') flushActiveDrafts(); } st.transRevealed = false; st.transTiming = null; stopDrillTimer(); renderTrainerStageOnly('writing'); });
    onClickId('btn-trans-next-2', () => stepWritingTranslation(data, 1));
  }

  function bindWritingTrainer(container, data) {
    const st = ensureWritingChunkState(data);
    bindTrainerStageBadge(container, 'writing');
    bindTrainerPreviewToggleBtn('writing', st, 'write-cloze-input');
    const srcBar = (container.querySelector && container.querySelector('.trainer-source-bar')) || container;
    if (srcBar) bindDrillTimerGear(srcBar, 'writing');
    const scBar = byId('due-softcap-bar-writing');
    if (scBar) bindDueSoftCapControls(scBar, data, 'writing');

    container.querySelectorAll('[data-w-mode]').forEach(btn => btn.addEventListener('click', () => { st.mode = btn.dataset.wMode; if (st.mode === 'collocation' && !st.items.length) initWritingCollocations(getMergedData()); renderAll(); }));
    bindTrainerSourceSelects('writing', data, 'write-source-sel', 'write-pack-sel', initWritingCollocations);
    onClickId('btn-write-shuffle', () => {
      st.resumeInfo = null;
      resetWritingChunkSession(st, shuffleArray(st.items));
      stopDrillTimer();
      renderTrainerStageOnly('writing');
      if (!st.previewOpen) _trFocusIfKbd(byId('write-cloze-input'));
      showToast(st.chunks.length > 1 ? '已洗牌当前小块搭配顺序' : '已重新洗牌本组搭配');
    });
    container.querySelectorAll('[data-w-chunk-size]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextSize = Number(btn.dataset.wChunkSize);
        setWritingChunkSize(getMergedData(), nextSize);
      });
    });
    container.querySelectorAll('[data-w-chunk-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetIdx = Number(btn.dataset.wChunkIdx);
        if (isNaN(targetIdx)) return;
        if (targetIdx === st.chunkIdx && !st.roundDone && !st.isRetryWrong && st.idx === 0 && !st.checked) return;
        const freshData = getMergedData();
        selectWritingChunk(freshData, targetIdx, { preservePreview: true });
        renderTrainerStageOnly('writing');
        const rangeStr = formatWritingChunkRange(st.chunks, st.chunkIdx);
        if (!st.previewOpen) {
          const inpEl = byId('write-cloze-input');
          if (inpEl) _trFocusIfKbd(inpEl);
        }
        showToast(`已切至 小块 ${st.chunkIdx + 1}/${st.chunks.length}（第 ${rangeStr} 词）`);
      });
    });
    onClickId('btn-write-toggle-hint', () => { st.alwaysShowHint = !st.alwaysShowHint; if (typeof saveUiMemory === 'function') saveUiMemory({ writeAlwaysHint: st.alwaysShowHint }); renderTrainerStageOnly('writing'); });
    onClickId('btn-trans-prev', () => stepWritingTranslation(getMergedData(), -1));
    onClickId('btn-trans-next', () => stepWritingTranslation(getMergedData(), 1));

    bindWritingStage(byId('trainer-stage-host') || container, data);
  }

  // --- 3D. Speaking Band 7.5+ Trainer ---
  function ensureSpeakingWrongMap(st) {
    if (!st.wrongRetryMap || typeof st.wrongRetryMap !== 'object') st.wrongRetryMap = {};
    return st.wrongRetryMap;
  }

  function prependSpeakingPendingRetries(list, st, maxCount) {
    const map = ensureSpeakingWrongMap(st);
    const pending = Object.values(map).filter(e => e && e.w && (Number(e.okCount) || 0) < 2);
    if (!pending.length) return list.slice(0, maxCount);
    const out = [];
    const seen = new Set();
    pending.forEach(e => {
      const k = String(e.w).trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push({ w: e.w, m: e.m || '', k: e.k || (String(e.w).includes(' ') ? 'phrase' : 'word'), tip: e.tip || '' });
      }
    });
    const cap = Math.max(maxCount, out.length);
    for (let i = 0; i < list.length && out.length < cap; i++) {
      const it = list[i];
      const k = String(it && it.w || '').trim().toLowerCase();
      if (k && !seen.has(k)) { seen.add(k); out.push(it); }
    }
    return out;
  }

  function markSpeakingPhraseMissed(ph, silent) {
    const st = trainerState.speaking;
    const w = typeof ph === 'string' ? ph : (ph && ph.w);
    if (!w) return null;
    const map = ensureSpeakingWrongMap(st);
    const kLow = String(w).trim().toLowerCase();
    const m = (ph && ph.m) || '';
    const k = (ph && ph.k) || (String(w).includes(' ') ? 'phrase' : 'word');
    const tip = (ph && ph.tip) || '';
    map[kLow] = { w, m, k, tip, okCount: 0 };
    if (st.usedPhrases instanceof Set) st.usedPhrases.delete(w);
    if (st.manualUsedPhrases instanceof Set) st.manualUsedPhrases.delete(w);
    if (st.autoUsedPhrasesBySlot && typeof st.autoUsedPhrasesBySlot === 'object') {
      Object.values(st.autoUsedPhrasesBySlot).forEach(s => { if (s instanceof Set) s.delete(w); });
    }
    if (st.sessionAwardedPhrases instanceof Set) st.sessionAwardedPhrases.delete(kLow);
    setSrsRating('speaking', w, m, 1, false, false);
    if (!silent) showToast(`已标错入队「${w}」· 需连续成功调用 2 次通关 (0/2)`);
    return map[kLow];
  }

  function markSpeakingPhraseUsed(w, m, silent) {
    const st = trainerState.speaking;
    if (!w || (st.usedPhrases instanceof Set && st.usedPhrases.has(w))) return { changed: false };
    if (!(st.usedPhrases instanceof Set)) st.usedPhrases = new Set();
    st.usedPhrases.add(w);
    if (!(st.sessionAwardedPhrases instanceof Set)) st.sessionAwardedPhrases = new Set();
    const kLow = String(w).trim().toLowerCase();
    const map = ensureSpeakingWrongMap(st);
    const entry = map[kLow];
    if (entry) {
      const nextOk = (Number(entry.okCount) || 0) + 1;
      if (nextOk < 2) {
        entry.okCount = nextOk;
        setSrsRating('speaking', w, m || entry.m || '', 2, false, true);
        if (!silent) showToast(`🔁 「${w}」巩固 ${nextOk}/2 · 下轮/换一批自动保留，再成功调用 1 次通关！`);
        return { changed: true, status: 'progress', okCount: nextOk };
      }
      delete map[kLow];
      const freshAward = !st.sessionAwardedPhrases.has(kLow);
      st.sessionAwardedPhrases.add(kLow);
      setSrsRating('speaking', w, m || entry.m || '', 3, freshAward, true);
      if (!silent) showToast(`✓ 「${w}」已连续成功调用 2/2 次，彻底通关！`);
      return { changed: true, status: 'cleared', okCount: 2 };
    }
    if (kLow && !st.sessionAwardedPhrases.has(kLow)) {
      st.sessionAwardedPhrases.add(kLow);
      setSrsRating('speaking', w, m || '', 3, true, true);
      if (!silent) showToast(`已成功调用词块「${w}」！`);
    }
    return { changed: true, status: 'used' };
  }

  function getSpeakingCuePool(data) {
    const userCards = data.notes.filter(n => n.module === 'speaking').map(normalizeSpeakingNoteCard);
    if (!userCards.length || trainerState.speaking.includeStarters) {
      return [...userCards, ...SPEAKING_STARTER_CARDS.map(c => ({ ...c, isStarter: true }))];
    }
    return userCards;
  }

  function drawSpeakingPhrases(data, cardArg, opts) {
    const o = opts || {};
    const st = trainerState.speaking;
    const modPacks = data.packs.filter(p => p.module === 'speaking');
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, 'speaking') : null;
    const activeTier = (cp && cp.activeTier) ? cp.activeTier : null;
    const tierPacks = activeTier
      ? modPacks.filter(p => p.tier === activeTier || (String(p.id || '').endsWith('-CUSTOM') && (p.items || []).some(it => it.t === activeTier)))
      : [];

    if (!st.manualSourceLock && tierPacks.length) {
      const cpPartId = getCpPartId(cp);
      const targetPk = (cpPartId && tierPacks.find(p => p.id === cpPartId)) || tierPacks[0];
      if (targetPk) st.packId = targetPk.id;
    } else if (modPacks.length && (!st.packId || !modPacks.some(p => p.id === st.packId))) {
      st.packId = (tierPacks[0] || modPacks[0]).id;
    }

    const cards = getSpeakingCuePool(data);
    const activeCard = cardArg || cards[st.cardIdx] || cards[0] || null;
    const activeQIdx = Math.max(0, Number(st.qIdx) || 0);
    const activeProfile = (activeCard && typeof buildSpeakingActiveContextProfile === 'function')
      ? buildSpeakingActiveContextProfile(activeCard, activeQIdx, st.shadowStanceIdx)
      : null;
    const scoreItemRel = (it, pkMeta) => (
      activeProfile && typeof scoreSpeakingChunkRelevance === 'function'
        ? scoreSpeakingChunkRelevance(it, activeProfile, pkMeta)
        : 0
    );
    const packLookup = new Map();
    const packMetaByWord = new Map();
    modPacks.forEach(pk => {
      const pkMeta = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
      (pk.items || []).forEach(it => {
        const key = String(it && it.w || '').trim().toLowerCase();
        if (!key) return;
        if (!packLookup.has(key)) packLookup.set(key, it);
        if (!packMetaByWord.has(key)) packMetaByWord.set(key, pkMeta);
      });
    });

    const cardIdiomRes = (activeCard && typeof resolveSpeakingIdiomsForQuestion === 'function')
      ? resolveSpeakingIdiomsForQuestion(activeCard, activeQIdx)
      : {
          matched: (activeCard && Array.isArray(activeCard.idioms)) ? activeCard.idioms.filter(x => x && x.phrase) : [],
          otherQIdioms: [],
          hasExplicitQ: false
        };
    const cardIdioms = cardIdiomRes.matched;
    const cardFallbackIdioms = (!cardIdiomRes.hasExplicitQ && Array.isArray(cardIdiomRes.otherQIdioms))
      ? cardIdiomRes.otherQIdioms.map(x => x && x.idiom).filter(Boolean)
      : [];
    const prevDrawnSet = new Set((st.activePhrases || []).map(p => String(p && p.w || '').trim().toLowerCase()));
    st._lastDrawNoMoreTopic = false;
    st._isFlashHandoff = false;

    // Unified SRS 'due' review queue mode for Speaking (topic/Q relevance boosted within SRS urgency)
    if (st.phraseSource === 'due') {
      const part = getSafeDailyReviewPartition(data, 'speaking');
      const dueRaw = (st.flashDueIncludeBuffered || (!part.requiredList.length && part.fullOrderedList.length))
        ? part.fullOrderedList
        : part.requiredList;
      const dueItems = [];
      const seenDue = new Set();
      dueRaw.forEach((e, idx) => {
        const key = String(e && e.w || '').trim().toLowerCase();
        if (!key || seenDue.has(key)) return;
        seenDue.add(key);
        const ref = packLookup.get(key) || null;
        const pkMeta = packMetaByWord.get(key) || null;
        const resolvedM = e.m || (ref && ref.m) || (typeof resolveWordMeaningQuick === 'function' ? resolveWordMeaningQuick('speaking', e.w, { asyncBackfill: true, merged: data }) : '');
        const item = {
          w: e.w,
          m: resolvedM,
          k: e.k || (ref && ref.k) || (String(e.w || '').includes(' ') ? 'phrase' : 'word'),
          tip: (ref && ref.tip) || '',
          isDueSrs: true
        };
        item._relScore = scoreItemRel(item, pkMeta);
        item._srsIdx = idx;
        item.isTopicRelevant = item._relScore >= 18;
        dueItems.push(item);
      });
      const sortDueGroup = arr => arr.slice().sort((a, b) => {
        const aRel = a._relScore >= 18 ? 1 : 0;
        const bRel = b._relScore >= 18 ? 1 : 0;
        if (bRel !== aRel) return bRel - aRel;
        if (b._relScore !== a._relScore) return b._relScore - a._relScore;
        return a._srsIdx - b._srsIdx;
      });
      let orderedDue;
      if (o.rotate) {
        const freshDue = sortDueGroup(dueItems.filter(it => !prevDrawnSet.has(String(it.w || '').trim().toLowerCase())));
        const seenBeforeDue = sortDueGroup(dueItems.filter(it => prevDrawnSet.has(String(it.w || '').trim().toLowerCase())));
        orderedDue = [...freshDue, ...seenBeforeDue];
      } else {
        orderedDue = sortDueGroup(dueItems);
      }
      st._dueTotalCount = dueItems.length;
      st.activePhrases = dueItems.length ? prependSpeakingPendingRetries(orderedDue, st, 6) : [];
      st._phrasesCardId = activeCard ? activeCard.id : null;
      st._phrasesQIdx = activeQIdx;
      st._phrasesSourceActual = 'due';
      st.resumeInfo = null;
      if (!o.keepUsedPhrases) {
        st.usedPhrases = new Set();
        st.manualUsedPhrases = new Set();
        st.autoUsedPhrasesBySlot = {};
      }
      if (!(st.sessionAwardedPhrases instanceof Set)) st.sessionAwardedPhrases = new Set();
      if (st.mode === 'flash' && !st._restoredFromSnap && st.flashSource !== 'due') {
        st.flashSource = 'due';
        st._flashNeedsInit = true;
      }
      return;
    }

    // Topic-aware default: active question's matched idioms prioritized by active shadow script / Band 8.0 hits
    if (st.phraseSource !== 'pack' && (cardIdioms.length || cardFallbackIdioms.length)) {
      const toTopicItem = id => {
        const item = {
          w: id.phrase,
          m: id.meaning || '',
          k: String(id.phrase).includes(' ') ? 'phrase' : 'word',
          tip: id.example || '',
          isTopicIdiom: true
        };
        item._relScore = scoreItemRel(item, null);
        return item;
      };
      const seenTopic = new Set();
      const dedupeRank = list => {
        const arr = [];
        list.forEach((id, idx) => {
          const key = String(id && id.phrase || '').trim().toLowerCase();
          if (!key || seenTopic.has(key)) return;
          seenTopic.add(key);
          const it = toTopicItem(id);
          it._origIdx = idx;
          arr.push(it);
        });
        arr.sort((a, b) => (b._relScore - a._relScore) || (a._origIdx - b._origIdx));
        return arr;
      };
      const rankedPrimary = dedupeRank(cardIdioms);
      const rankedFallback = dedupeRank(cardFallbackIdioms);
      const allTopic = [...rankedPrimary, ...rankedFallback];
      let picked = [];
      if (o.rotate && allTopic.length > 4) {
        const freshTopic = allTopic.filter(it => !prevDrawnSet.has(String(it.w || '').trim().toLowerCase()));
        const prevTopic = allTopic.filter(it => prevDrawnSet.has(String(it.w || '').trim().toLowerCase()));
        picked = [...freshTopic, ...prevTopic].slice(0, 4);
      } else {
        if (o.rotate && allTopic.length <= 4) st._lastDrawNoMoreTopic = true;
        picked = allTopic.slice(0, 4);
      }
      // Relevance-scored SRS padding ONLY if this question has fewer than 4 matched idioms
      if (picked.length < 4) {
        const padCandidates = [];
        const padSeen = new Set(picked.map(p => String(p.w || '').trim().toLowerCase()));
        const pushPad = (it, pkMeta, tierRank) => {
          const key = String(it && it.w || '').trim().toLowerCase();
          if (!key || padSeen.has(key)) return;
          padSeen.add(key);
          const cand = {
            w: it.w,
            m: it.m || '',
            k: it.k || (String(it.w).includes(' ') ? 'phrase' : 'word'),
            tip: it.tip || '',
            isSrsPad: true
          };
          cand._relScore = scoreItemRel(cand, pkMeta);
          cand._tierRank = tierRank;
          cand._origIdx = padCandidates.length;
          padCandidates.push(cand);
        };
        const activePk = modPacks.find(p => p.id === st.packId) || modPacks[0];
        if (activePk && Array.isArray(activePk.items)) {
          const m = { id: activePk.id, title: activePk.title || '', part: activePk.part || '', tier: activePk.tier || '' };
          activePk.items.forEach(it => pushPad(it, m, 0));
        }
        tierPacks.forEach(pk => {
          if (activePk && pk.id === activePk.id) return;
          const m = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
          (pk.items || []).forEach(it => pushPad(it, m, 1));
        });
        modPacks.forEach(pk => {
          if (activePk && pk.id === activePk.id) return;
          const m = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
          (pk.items || []).forEach(it => pushPad(it, m, 2));
        });
        SPEAKING_STARTER_CHUNKS.forEach(c => pushPad(c, null, 3));
        padCandidates.sort((a, b) => (b._relScore - a._relScore) || (a._tierRank - b._tierRank) || (a._origIdx - b._origIdx));
        for (let i = 0; i < padCandidates.length && picked.length < 4; i++) {
          picked.push(padCandidates[i]);
        }
      }
      st.activePhrases = prependSpeakingPendingRetries(picked, st, 4);
      st._phrasesCardId = activeCard ? activeCard.id : null;
      st._phrasesQIdx = activeQIdx;
      st._phrasesSourceActual = 'topic';
      st.resumeInfo = null;
      if (!o.keepUsedPhrases) {
        st.usedPhrases = new Set();
        st.manualUsedPhrases = new Set();
        st.autoUsedPhrasesBySlot = {};
      }
      if (!(st.sessionAwardedPhrases instanceof Set)) st.sessionAwardedPhrases = new Set();
      return;
    }

    const pool = [];
    const seen = new Set();
    const pushPhrase = (w, m, k, tip, pkMeta) => {
      const key = String(w || '').trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      const item = {
        w,
        m: m || '',
        k: k || (String(w || '').includes(' ') ? 'phrase' : 'word'),
        tip: tip || ''
      };
      item._relScore = scoreItemRel(item, pkMeta || packMetaByWord.get(key) || null);
      item.isTopicRelevant = item._relScore >= 18;
      pool.push(item);
    };

    if (st.packId) {
      const pk = modPacks.find(p => p.id === st.packId);
      if (pk && pk.items && pk.items.length) {
        const pkMeta = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
        const items = (!st.manualSourceLock && activeTier && String(pk.id || '').endsWith('-CUSTOM'))
          ? pk.items.filter(it => it.t === activeTier)
          : pk.items;
        items.forEach(it => pushPhrase(it.w, it.m, it.k, it.tip, pkMeta));
      }
    }
    if (pool.length < 4 && tierPacks.length) {
      tierPacks.forEach(pk => {
        const pkMeta = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
        (pk.items || []).forEach(it => {
          if (!String(pk.id || '').endsWith('-CUSTOM') || !activeTier || it.t === activeTier) {
            pushPhrase(it.w, it.m, it.k, it.tip, pkMeta);
          }
        });
      });
    }
    if (pool.length < 4 && modPacks.length) {
      modPacks.forEach(pk => {
        const pkMeta = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
        (pk.items || []).forEach(it => pushPhrase(it.w, it.m, it.k, it.tip, pkMeta));
      });
    }
    if (pool.length < 4) {
      data.notes.filter(n => n.module === 'speaking' && n.speakingCard && n.speakingCard.idioms).forEach(n => {
        n.speakingCard.idioms.forEach(id => pushPhrase(id.phrase, id.meaning, 'phrase', '', null));
      });
    }
    if (pool.length < 4) {
      SPEAKING_STARTER_CHUNKS.forEach(c => pushPhrase(c.w, c.m, c.k || 'phrase', c.tip || '', null));
    }

    // Prioritize unseen (level 0) -> L1 weak (level 1) -> consolidated (L2+), relevance-ranked within each bucket
    const prio = prioritizeUnfinishedPackItems(pool, 'speaking', data.srs || {}, { shuffleBuckets: true });
    st.resumeInfo = prio.meta;
    const sortPackBucket = bucket => bucket.map((it, idx) => ({
      it,
      idx,
      isFresh: !prevDrawnSet.has(String(it && it.w || '').trim().toLowerCase()) ? 1 : 0,
      rel: Number(it && it._relScore) || 0
    })).sort((a, b) => {
      if (o.rotate && b.isFresh !== a.isFresh) return b.isFresh - a.isFresh;
      const aHigh = a.rel >= 18 ? 1 : 0;
      const bHigh = b.rel >= 18 ? 1 : 0;
      if (bHigh !== aHigh) return bHigh - aHigh;
      if (b.rel !== a.rel) return b.rel - a.rel;
      if (b.isFresh !== a.isFresh) return b.isFresh - a.isFresh;
      return a.idx - b.idx;
    }).map(x => x.it);

    const pickFromBucket = (bucket, need, outArr, chosenSet) => {
      const seq = sortPackBucket(bucket);
      for (let i = 0; i < seq.length && outArr.length < need; i++) {
        const k = String(seq[i].w || '').trim().toLowerCase();
        if (!k || chosenSet.has(k)) continue;
        chosenSet.add(k);
        outArr.push(seq[i]);
      }
    };
    const pickedPhrases = [];
    const chosenKeys = new Set();
    // If active pack has <2 topic-relevant chunks and user didn't lock a specific pack, pull up to 2 high-relevance cross-pack chunks
    const activePackRelCount = pool.filter(it => (Number(it._relScore) || 0) >= 18).length;
    if (!st.manualSourceLock && activeProfile && activePackRelCount < 2 && modPacks.length > 1) {
      const crossPool = [];
      const crossSeen = new Set(seen);
      const scanPacks = [...tierPacks, ...modPacks.filter(p => !tierPacks.includes(p))];
      scanPacks.forEach(pk => {
        if (pk.id === st.packId) return;
        const pkMeta = { id: pk.id, title: pk.title || '', part: pk.part || '', tier: pk.tier || '' };
        (pk.items || []).forEach(it => {
          const key = String(it && it.w || '').trim().toLowerCase();
          if (!key || crossSeen.has(key)) return;
          const cand = { w: it.w, m: it.m || '', k: it.k || (String(it.w).includes(' ') ? 'phrase' : 'word'), tip: it.tip || '' };
          const rel = scoreItemRel(cand, pkMeta);
          if (rel >= 24) {
            crossSeen.add(key);
            cand._relScore = rel;
            cand.isTopicRelevant = true;
            crossPool.push(cand);
          }
        });
      });
      if (crossPool.length) {
        const crossPrio = prioritizeUnfinishedPackItems(crossPool, 'speaking', data.srs || {}, { shuffleBuckets: true });
        pickFromBucket(crossPrio.buckets.unseen, 2, pickedPhrases, chosenKeys);
        pickFromBucket(crossPrio.buckets.weak, 2, pickedPhrases, chosenKeys);
        pickFromBucket(crossPrio.buckets.consolidated, 2, pickedPhrases, chosenKeys);
      }
    }
    pickFromBucket(prio.buckets.unseen, 4, pickedPhrases, chosenKeys);
    pickFromBucket(prio.buckets.weak, 4, pickedPhrases, chosenKeys);
    pickFromBucket(prio.buckets.consolidated, 4, pickedPhrases, chosenKeys);
    st.activePhrases = prependSpeakingPendingRetries(pickedPhrases, st, 4);
    st._phrasesCardId = activeCard ? activeCard.id : null;
    st._phrasesQIdx = activeQIdx;
    st._phrasesSourceActual = 'pack';
    if (!o.keepUsedPhrases) {
      st.usedPhrases = new Set();
      st.manualUsedPhrases = new Set();
      st.autoUsedPhrasesBySlot = {};
    }
    if (!(st.sessionAwardedPhrases instanceof Set)) st.sessionAwardedPhrases = new Set();
    if (st.mode === 'flash' && !st._restoredFromSnap && st.packId && st.flashSource === 'pack' && st.flashPackId !== st.packId) {
      st.flashPackId = st.packId;
      st._flashNeedsInit = true;
    }
  }

  // =========================================================================
  // V26.2 Speaking Oral Practice Credit, 3-Tier Phonetics Bridge,
  //       Carrier Sentence Hydration & Echo Audio-First Helpers
  // =========================================================================

  function recordSpeakingOralPractice(deltaOpt, metaOpt) {
    const meta = (metaOpt && typeof metaOpt === 'object') ? metaOpt : {};
    const today = typeof getTodayIso === 'function'
      ? getTodayIso()
      : new Date().toISOString().slice(0, 10);
    if (meta.hasSpeech === false || meta.speechDetected === false) {
      return { ok: false, skipped: true, reason: 'no-speech', date: today, count: 0, meta: metaOpt || null };
    }
    const delta = Math.max(1, Math.round(Number(deltaOpt) || 1));
    const kind = String(meta.kind || '').trim();
    const isSentence = meta.granularity === 'sentence'
      || meta.isSentence === true
      || kind === 'shadow_sent_echo'
      || kind === 'flash_ex_echo';
    let oralTotalToday = delta;
    let wordCountToday = 0;
    let sentCountToday = 0;
    try {
      const merged = typeof getMergedData === 'function' ? getMergedData() : null;
      if (typeof localState !== 'undefined' && localState && typeof localState === 'object') {
        const preDailyLog = (merged && merged.dailyLog && typeof merged.dailyLog === 'object')
          ? merged.dailyLog
          : {};
        if (!localState.dailyLog || typeof localState.dailyLog !== 'object') {
          localState.dailyLog = { ...preDailyLog };
        }
        const rawToday = localState.dailyLog[today] || preDailyLog[today] || null;
        const curLog = (typeof normalizeDailyLogEntry === 'function')
          ? normalizeDailyLogEntry(rawToday)
          : (rawToday && typeof rawToday === 'object'
            ? { ...rawToday }
            : { done: 0, correct: 0, minutes: 0, byMod: { writing: 0, speaking: 0, listening: 0, reading: 0 }, examDone: 0, examsCompleted: 0, vocabDone: 0, notesReviewed: 0 });
        const prevOralMap = (rawToday && rawToday.byModOral && typeof rawToday.byModOral === 'object')
          ? rawToday.byModOral
          : (curLog.byModOral && typeof curLog.byModOral === 'object' ? curLog.byModOral : {});
        const prevSpeakingOral = Math.max(0, Number(prevOralMap.speaking) || 0);
        curLog.byModOral = {
          writing: Math.max(0, Number(prevOralMap.writing) || 0),
          speaking: prevSpeakingOral + delta,
          listening: Math.max(0, Number(prevOralMap.listening) || 0),
          reading: Math.max(0, Number(prevOralMap.reading) || 0)
        };
        const prevWordMap = (rawToday && rawToday.byModOralWord && typeof rawToday.byModOralWord === 'object')
          ? rawToday.byModOralWord
          : (curLog.byModOralWord && typeof curLog.byModOralWord === 'object' ? curLog.byModOralWord : {});
        const prevSentMap = (rawToday && rawToday.byModOralSent && typeof rawToday.byModOralSent === 'object')
          ? rawToday.byModOralSent
          : (curLog.byModOralSent && typeof curLog.byModOralSent === 'object' ? curLog.byModOralSent : {});
        if (isSentence) {
          curLog.byModOralSent = {
            writing: Math.max(0, Number(prevSentMap.writing) || 0),
            speaking: Math.max(0, Number(prevSentMap.speaking) || 0) + delta,
            listening: Math.max(0, Number(prevSentMap.listening) || 0),
            reading: Math.max(0, Number(prevSentMap.reading) || 0)
          };
          sentCountToday = curLog.byModOralSent.speaking;
          wordCountToday = Math.max(0, Number(prevWordMap.speaking) || 0);
        } else {
          curLog.byModOralWord = {
            writing: Math.max(0, Number(prevWordMap.writing) || 0),
            speaking: Math.max(0, Number(prevWordMap.speaking) || 0) + delta,
            listening: Math.max(0, Number(prevWordMap.listening) || 0),
            reading: Math.max(0, Number(prevWordMap.reading) || 0)
          };
          wordCountToday = curLog.byModOralWord.speaking;
          sentCountToday = Math.max(0, Number(prevSentMap.speaking) || 0);
        }
        curLog.minutes = Math.round(((Number(curLog.minutes) || 0) + (delta * 0.3)) * 10) / 10;
        localState.dailyLog[today] = curLog;
        oralTotalToday = curLog.byModOral.speaking;
      }

      const existingUiOral = (merged && merged.uiMemory && merged.uiMemory.speakingOralLog && typeof merged.uiMemory.speakingOralLog === 'object')
        ? { ...merged.uiMemory.speakingOralLog }
        : ((typeof localState !== 'undefined' && localState && localState.uiMemory && localState.uiMemory.speakingOralLog && typeof localState.uiMemory.speakingOralLog === 'object')
          ? { ...localState.uiMemory.speakingOralLog }
          : {});
      const prevUiCnt = Math.max(0, Number(existingUiOral[today]) || 0);
      const nextUiCnt = Math.max(oralTotalToday, prevUiCnt + delta);
      existingUiOral[today] = nextUiCnt;
      const dayKeys = Object.keys(existingUiOral).sort();
      while (dayKeys.length > 45) delete existingUiOral[dayKeys.shift()];
      oralTotalToday = nextUiCnt;

      if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      if (typeof saveUiMemory === 'function') {
        saveUiMemory({ speakingOralLog: existingUiOral });
      } else if (typeof localState !== 'undefined' && localState) {
        if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
        localState.uiMemory.speakingOralLog = existingUiOral;
      }
      if (typeof markDirty === 'function') {
        markDirty({ srsOnly: true });
      }
    } catch (e) {}

    try {
      if (typeof getMergedData === 'function' && typeof updateTrainerChromeBadges === 'function') {
        updateTrainerChromeBadges(getMergedData(), 'speaking');
      }
    } catch (e) {}
    return {
      ok: true,
      date: today,
      count: oralTotalToday,
      wordCount: wordCountToday,
      sentCount: sentCountToday,
      bucket: isSentence ? 'sentence' : 'word',
      meta: metaOpt || null
    };
  }
  if (typeof window !== 'undefined') window.recordSpeakingOralPractice = recordSpeakingOralPractice;

  function resolveSpeakingPhoneticsModeLocal(st, legacyKey) {
    const valid = m => (m === 'clean' || m === 'focus' || m === 'full');
    if (typeof getSpeakingPhoneticsMode === 'function') {
      const m = getSpeakingPhoneticsMode(st);
      if (st && legacyKey && st[legacyKey] === false && m !== 'clean') return 'clean';
      if (st && legacyKey && st[legacyKey] === true && m === 'clean' && st._phoneticsModeExplicit !== true) return 'full';
      return valid(m) ? m : 'clean';
    }
    if (st && valid(st.phoneticsMode)) {
      if (legacyKey && st[legacyKey] === false) return 'clean';
      return st.phoneticsMode;
    }
    if (st && legacyKey && typeof st[legacyKey] === 'boolean') {
      return st[legacyKey] ? 'full' : 'clean';
    }
    if (typeof localState !== 'undefined' && localState && localState.uiMemory && valid(localState.uiMemory.speakingPhoneticsMode)) {
      return localState.uiMemory.speakingPhoneticsMode;
    }
    return 'clean';
  }

  function applySpeakingPhoneticsModeLocal(st, mode) {
    const next = (mode === 'focus' || mode === 'full') ? mode : 'clean';
    if (typeof setSpeakingPhoneticsMode === 'function') {
      setSpeakingPhoneticsMode(st, next);
    } else if (st) {
      st.phoneticsMode = next;
      st.showPhonetics = next !== 'clean';
      st.shadowPhonetics = next !== 'clean';
      if (typeof saveUiMemory === 'function') saveUiMemory({ speakingPhoneticsMode: next });
    }
    if (st) {
      st.phoneticsMode = next;
      st._phoneticsModeExplicit = true;
      st.showPhonetics = next !== 'clean';
      st.shadowPhonetics = next !== 'clean';
    }
    return next;
  }

  function renderSpeakingPhoneticsModeBarLocal(mode, opts) {
    const o = opts || {};
    const m = (mode === 'focus' || mode === 'full') ? mode : 'clean';
    if (typeof renderSpeakingPhoneticsModeBarHtml === 'function') {
      return renderSpeakingPhoneticsModeBarHtml(m, o);
    }
    const idAttr = o.id ? ` id="${escapeHtml(o.id)}"` : '';
    const extraCls = o.compact ? ' is-compact' : '';
    const tiers = [
      { id: 'clean', label: '清爽', title: '清爽节奏：仅留换气斜杠与重读，零干扰' },
      { id: 'focus', label: '坑点', title: '重点坑点：只标个人发音盲区与高频弱读/连读' },
      { id: 'full', label: '完整', title: '完整语流精析：显示全套 IPA 与连读/浊化/失爆标注' }
    ];
    return `<div class="sp-phon-mode-bar${extraCls}"${idAttr} role="group" aria-label="语流标注层级">${tiers.map(t => `<button type="button" class="sp-phon-mode-btn${m === t.id ? ' active' : ''}" data-sp-phon-mode="${t.id}" aria-pressed="${m === t.id ? 'true' : 'false'}" title="${escapeHtml(t.title)}">${t.label}</button>`).join('')}</div>`;
  }

  function getSpeakingQuietMode(st) {
    if (st && typeof st.quietMode === 'boolean') return st.quietMode;
    if (typeof localState !== 'undefined' && localState && localState.uiMemory && typeof localState.uiMemory.speakingQuietMode === 'boolean') {
      if (st) st.quietMode = localState.uiMemory.speakingQuietMode;
      return localState.uiMemory.speakingQuietMode;
    }
    return false;
  }

  function setSpeakingQuietMode(st, val) {
    const b = Boolean(val);
    if (st) st.quietMode = b;
    if (b) cancelSpeakingEchoSafe(true);
    try {
      if (typeof saveUiMemory === 'function') saveUiMemory({ speakingQuietMode: b });
    } catch (e) {}
    return b;
  }

  const SP_ECHO_PREF_STATE_KEY = Object.freeze({
    speakingEchoAutoStop: 'echoAutoStop',
    speakingEchoAutoAb: 'echoAutoAb',
    speakingEchoAutoPlay: 'echoAutoPlay'
  });

  function getSpeakingEchoPref(st, uiKey, defaultVal) {
    const stProp = SP_ECHO_PREF_STATE_KEY[uiKey] || uiKey;
    if (st && typeof st[stProp] === 'boolean') return st[stProp];
    if (typeof localState !== 'undefined' && localState && localState.uiMemory && typeof localState.uiMemory[uiKey] === 'boolean') {
      if (st) st[stProp] = localState.uiMemory[uiKey];
      return localState.uiMemory[uiKey];
    }
    return Boolean(defaultVal);
  }

  function setSpeakingEchoPref(st, uiKey, val) {
    const b = Boolean(val);
    const stProp = SP_ECHO_PREF_STATE_KEY[uiKey] || uiKey;
    if (st) st[stProp] = b;
    try {
      if (typeof saveUiMemory === 'function') saveUiMemory({ [uiKey]: b });
    } catch (e) {}
    return b;
  }

  let _spFlashAutoAbTimer = null;
  let _spFlashAutoAbSeq = 0;

  function clearPendingSpeakingAutoAb() {
    _spFlashAutoAbSeq += 1;
    if (_spFlashAutoAbTimer) {
      clearTimeout(_spFlashAutoAbTimer);
      _spFlashAutoAbTimer = null;
    }
  }

  function getSpeakingEchoEngineSafe() {
    if (typeof window !== 'undefined' && window.spEchoEngine) return window.spEchoEngine;
    if (typeof spEchoEngine !== 'undefined' && spEchoEngine) return spEchoEngine;
    return null;
  }

  function cancelSpeakingEchoSafe(stopRecToo) {
    clearPendingSpeakingAutoAb();
    const eng = getSpeakingEchoEngineSafe();
    if (!eng) return;
    if (stopRecToo) {
      try {
        if (typeof eng.abortRecord === 'function') eng.abortRecord();
        else if (typeof eng.isRecording === 'function' && eng.isRecording() && typeof eng.stopRecord === 'function') {
          eng.stopRecord();
        }
      } catch (e) {}
    }
    try { if (typeof eng.cancelEcho === 'function') eng.cancelEcho(); } catch (e) {}
  }

  function extractEchoTickInfo(tick) {
    if (tick && typeof tick === 'object') {
      const elapsedSec = Math.max(0, Number(tick.elapsedSec) || 0);
      const remainingSec = Math.max(0, Number(tick.remainingSec) || 0);
      const levelPct = Math.min(100, Math.max(4, Math.round(Number(tick.levelPct) || 4)));
      return {
        elapsedSec,
        displaySec: elapsedSec.toFixed(1),
        remainingSec,
        levelPct,
        spoken: Boolean(tick.spoken),
        silenceAfterSpeechSec: Math.max(0, Number(tick.silenceAfterSpeechSec) || 0)
      };
    }
    const elapsedSec = Math.max(0, Number(tick) || 0);
    return {
      elapsedSec,
      displaySec: elapsedSec.toFixed(1),
      remainingSec: 0,
      levelPct: 4,
      spoken: false,
      silenceAfterSpeechSec: 0
    };
  }

  function isShortEchoTarget(text, echoRec) {
    let raw = String(text || (echoRec && echoRec.text) || '').trim();
    if (raw) {
      // Strip dictionary placeholders & collapse slash alternatives before counting words
      // so "be used to sth/doing sth" & "be popular with/among sb" stay short phrases!
      raw = raw
        .replace(/\bdoing\s+(?:sth\.?|something)\b/gi, ' ')
        .replace(/([A-Za-z'’-]+)(?:\s*\/\s*[A-Za-z'’-]+)+/g, '$1');
      if (typeof formatPhraseForTts === 'function') {
        raw = formatPhraseForTts(raw) || raw;
      }
      raw = raw
        .replace(/\bdoing\s+(?:sth\.?|something)\b/gi, ' ')
        .replace(/\b(?:sb\.?|sth\.?|somebody|something|someone)(?:['’]s)?\b|\bone['’]s\b/gi, ' ')
        .replace(/[\u2026]+|\.{2,}/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }
    const words = raw ? (raw.match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g) || []) : [];
    if (words.length > 0) return words.length <= 4;
    const activeSec = Number(echoRec && (echoRec.activeSpeechSec || (echoRec.acoustic && echoRec.acoustic.activeSpeechSec) || echoRec.durationSec)) || 0;
    return activeSec > 0 && activeSec < 3.0;
  }

  function buildSpeakingFlashCardKeys(st, item) {
    const wLow = String((item && item.w) || '').toLowerCase();
    const src = (st && st.flashSource) || 'pack';
    const idx = Math.max(0, Number(st && st.flashIdx) || 0);
    const wordKey = `flash:${src}:${idx}:${wLow}`;
    const exKey = `flash-ex:${src}:${idx}:${wLow}`;
    return { cardKey: wordKey, wordKey, exKey, src, idx, wLow };
  }

  function isSpeakingFlashCardStillActive(st, expectedCardKey) {
    if (!st || st.mode !== 'flash' || st.flashPreviewOpen || st.flashSessionDone) return false;
    if (typeof currentModule !== 'undefined' && (currentModule !== 'speaking' || currentView !== 'train')) return false;
    const cur = st.flashItems && st.flashItems[st.flashIdx];
    if (!cur) return false;
    return buildSpeakingFlashCardKeys(st, cur).cardKey === expectedCardKey;
  }

  function computeCalibratedEchoQuality(echoRec, opts) {
    const o = opts || {};
    const ac = (echoRec && echoRec.acoustic && typeof echoRec.acoustic === 'object') ? echoRec.acoustic : {};
    const env = (echoRec && echoRec.envelope && typeof echoRec.envelope === 'object') ? echoRec.envelope : {};
    const rawPct = ac.speechPct != null ? Number(ac.speechPct) : (env.speechPct != null ? Number(env.speechPct) : null);
    const speechPct = rawPct !== null && !isNaN(rawPct) ? Math.max(0, Math.min(100, Math.round(rawPct))) : null;
    const rawSil = ac.maxSilenceSec != null ? Number(ac.maxSilenceSec) : (env.maxSilenceSec != null ? Number(env.maxSilenceSec) : 0);
    const maxSilenceSec = !isNaN(rawSil) ? Math.round(Math.max(0, rawSil) * 10) / 10 : 0;
    const pauses = Math.max(0, Number(ac.hesitationPauses != null ? ac.hesitationPauses : env.hesitationPauses) || 0);
    const dur = Math.round(Math.max(0, Number(echoRec && echoRec.durationSec) || 0) * 10) / 10;
    const activeSec = Math.round(Math.max(0, Number(ac.activeSpeechSec != null ? ac.activeSpeechSec : (env.activeSpeechSec != null ? env.activeSpeechSec : dur)) || 0) * 10) / 10;
    const shortPhrase = o.shortPhrase != null ? Boolean(o.shortPhrase) : isShortEchoTarget(echoRec && echoRec.text, echoRec);

    if (speechPct === null) {
      return { cls: 'is-warn', label: dur > 0 ? `已录 ${dur}s` : '已录音', speechPct: null, maxSilenceSec, pauses, dur, activeSec, shortPhrase };
    }
    if (speechPct === 0 || ac.hasSpeech === false) {
      return { cls: 'is-bad', label: '未检测到有效人声 (0%)', speechPct: 0, maxSilenceSec, pauses, dur, activeSec: 0, shortPhrase };
    }
    if (shortPhrase) {
      if (pauses >= 1 || maxSilenceSec > 0.7) {
        return { cls: 'is-warn', label: `短语内停顿 ${maxSilenceSec}s · 有效发声 ${activeSec}s`, speechPct, maxSilenceSec, pauses, dur, activeSec, shortPhrase: true };
      }
      return { cls: 'is-good', label: `收音连贯 · 有效发声 ${activeSec}s`, speechPct, maxSilenceSec, pauses, dur, activeSec, shortPhrase: true };
    }
    if (speechPct < 55 || maxSilenceSec > 1.8 || pauses >= 3) {
      return { cls: 'is-warn', label: `卡顿偏多 · 发声 ${speechPct}% · 静音 ${maxSilenceSec}s`, speechPct, maxSilenceSec, pauses, dur, activeSec, shortPhrase: false };
    }
    if (speechPct < 68 || maxSilenceSec > 1.2 || pauses >= 2) {
      return { cls: 'is-warn', label: `略显迟疑 · 发声 ${speechPct}%（目标≥68%）`, speechPct, maxSilenceSec, pauses, dur, activeSec, shortPhrase: false };
    }
    return { cls: 'is-good', label: `连贯饱满 · 发声 ${speechPct}% · ${dur}s`, speechPct, maxSilenceSec, pauses, dur, activeSec, shortPhrase: false };
  }

  function renderEchoResultStripHtml(echoRec, opts) {
    if (!echoRec) return '';
    const o = opts || {};
    const shortPhrase = o.shortPhrase != null ? Boolean(o.shortPhrase) : isShortEchoTarget(echoRec.text, echoRec);
    const q = computeCalibratedEchoQuality(echoRec, { shortPhrase });
    const eng = getSpeakingEchoEngineSafe();
    const activeStage = (eng && typeof eng.getStage === 'function' && o.echoKey && typeof eng.getActiveKey === 'function' && eng.getActiveKey() === o.echoKey)
      ? eng.getStage()
      : 'idle';
    const abLbl = activeStage === 'native'
      ? '🔊 原声中...'
      : (activeStage === 'self' ? '🎙️ 自录中...' : `🔁 原声→自录 A/B${o.abKbdHint || ''}`);
    const abAttr = o.abAttr || 'data-echo-ab="1"';
    const selfAttr = o.selfAttr || 'data-echo-self="1"';
    const bars = Array.isArray(echoRec.envelopeBars) ? echoRec.envelopeBars : (echoRec.envelope && Array.isArray(echoRec.envelope.bars) ? echoRec.envelope.bars : null);
    const refBars = Array.isArray(echoRec.refBars) ? echoRec.refBars : null;
    const rhythmHtml = (bars && bars.length && typeof renderDualRhythmBarsHtml === 'function')
      ? renderDualRhythmBarsHtml(bars, refBars, {
          userSec: q.dur,
          refSec: echoRec.refDurationSec || null,
          speechPct: q.speechPct,
          shortPhrase,
          compact: true
        })
      : '';
    const fluencyCls = (typeof classifySpeakingFluency === 'function' && (echoRec.acoustic || echoRec.envelope))
      ? classifySpeakingFluency(echoRec.acoustic || null, { shortPhrase })
      : null;
    const assessHtml = (echoRec.assess && typeof renderSpeakingAssessStripHtml === 'function')
      ? renderSpeakingAssessStripHtml(echoRec.assess, { compact: Boolean(o.compact) })
      : '';
    const hasVerifiedAssess = Boolean(echoRec.assess && echoRec.assess.ok);
    // For short phrases (or Echo Flash compact cards) with dual rhythm bars, merge the fluency badge inline on the action row to keep rating buttons above the fold
    // When verified pronunciation assessment is displayed, suppress redundant acoustic-only badge to keep Echo Flash compact above the fold!
    const useInlineBadge = Boolean(!hasVerifiedAssess && (shortPhrase || o.inlineFluencyBadge) && rhythmHtml && fluencyCls);
    const inlineBadgeMetric = fluencyCls
      ? (shortPhrase
        ? (fluencyCls.level !== 'bad' && fluencyCls.activeSpeechSec > 0 ? ` · ${fluencyCls.activeSpeechSec}s` : '')
        : (fluencyCls.level !== 'bad' && fluencyCls.speechPct > 0 ? ` · ${fluencyCls.speechPct}%` : ''))
      : '';
    const inlineShortBadgeHtml = useInlineBadge
      ? `<span class="sp-fluency-badge is-${fluencyCls.level} sp-echo-inline-badge" data-fluency-level="${fluencyCls.level}" title="${escapeHtml(fluencyCls.detail || fluencyCls.label)}">${escapeHtml(fluencyCls.badge)}${inlineBadgeMetric}</span>`
      : '';
    // Deduplicate double bar stack: hide .sp-fluency-mini-bars when dual rhythm track is rendered below
    const fluencyHtml = (inlineShortBadgeHtml || hasVerifiedAssess)
      ? ''
      : ((typeof renderSpeakingFluencyStripHtml === 'function' && (echoRec.acoustic || echoRec.envelope))
        ? renderSpeakingFluencyStripHtml(echoRec.acoustic || null, echoRec.envelope || null, {
            compact: true,
            durationSec: q.dur,
            shortPhrase,
            hideMiniBars: Boolean(rhythmHtml)
          })
        : `<div class="sp-fluency-strip ${q.cls}"><span>${escapeHtml(q.label)}</span></div>`);

    return `
      <div class="sp-echo-result${o.compact ? ' is-compact' : ''}">
        <div class="sp-echo-result-actions">
          ${o.takeTabsHtml || ''}
          ${inlineShortBadgeHtml}
          <button type="button" class="btn btn-accent-soft btn-sm sp-echo-ab-btn${activeStage !== 'idle' ? ' is-playing' : ''}" ${abAttr}>${abLbl}</button>
          <button type="button" class="btn btn-sm sp-echo-self-btn" ${selfAttr}>▶ 仅听自录</button>
          ${o.extraBtnHtml || ''}
        </div>
        ${assessHtml}
        ${fluencyHtml}
        ${rhythmHtml}
      </div>
    `;
  }

  function triggerSpeakingEchoAssess(echoRec, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (!echoRec || !echoRec.blob) return Promise.resolve(null);
    const speechDetected = echoRec.hasSpeech !== false && !(echoRec.acoustic && echoRec.acoustic.speechPct === 0);
    if (!speechDetected) return Promise.resolve(null);
    const canAssess = (typeof isLocalSpeechAssessAvailable === 'function' && isLocalSpeechAssessAvailable())
      || Boolean(o.forceAssess);
    if (!canAssess || typeof assessSpeakingAudioViaLan !== 'function') return Promise.resolve(null);

    const rawText = String(o.targetText || echoRec.text || '').trim();
    const spokenTarget = (typeof formatPhraseForTts === 'function' ? (formatPhraseForTts(rawText) || rawText) : rawText).trim();
    if (!spokenTarget) return Promise.resolve(null);
    const accent = String(o.accent || (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB');
    const targetIpa = String(
      o.targetIpa ||
      (typeof lookupSpeakingIpa === 'function' ? (lookupSpeakingIpa(rawText) || '') : '')
    ).trim();
    const mode = String(o.mode || (isShortEchoTarget(rawText, echoRec) ? 'phrase' : 'sentence'));
    const isStillValid = typeof o.isStillValid === 'function' ? o.isStillValid : () => true;
    const onUpdate = typeof o.onUpdate === 'function' ? o.onUpdate : () => {};

    echoRec.assess = { status: 'loading' };
    try { onUpdate(echoRec); } catch (e) {}

    const wavPromise = echoRec.trimmedBlob
      ? Promise.resolve({ blob: echoRec.trimmedBlob, converted: true })
      : (typeof convertAudioBlobToWav16k === 'function'
        ? Promise.resolve(convertAudioBlobToWav16k(echoRec.blob)).catch(() => ({ blob: echoRec.blob, converted: false }))
        : Promise.resolve({ blob: echoRec.blob, converted: false }));

    return wavPromise
      .then(conv => {
        const wavBlob = conv && conv.blob;
        const isWav = Boolean(wavBlob && (conv.converted || /wav/i.test(String(wavBlob.type || (echoRec.blob && echoRec.blob.type) || ''))));
        // Skip WAV-only worker POST when decode/conversion failed on non-WAV blob (avoids wasted HTTP 400)
        if (!wavBlob || !isWav || !isStillValid()) {
          if (isStillValid()) {
            echoRec.assess = null;
            try { onUpdate(echoRec); } catch (e) {}
          }
          return null;
        }
        return assessSpeakingAudioViaLan(wavBlob, {
          targetText: spokenTarget,
          accent,
          targetIpa,
          mode,
          force: Boolean(o.forceAssess)
        }).then(res => ({ res, wavBlob }));
      })
      .then(pack => {
        if (!pack || !isStillValid()) return null;
        const { res, wavBlob } = pack;
        if (!res || !res.ok) {
          // Quiet graceful degradation to honest acoustic-only (ZERO error popups!)
          echoRec.assess = null;
          try { onUpdate(echoRec); } catch (e) {}
          return null;
        }
        const norm = typeof normalizeSpeakingAssessResult === 'function'
          ? normalizeSpeakingAssessResult(res)
          : res;
        if (!norm || !norm.ok) {
          echoRec.assess = null;
          try { onUpdate(echoRec); } catch (e) {}
          return null;
        }
        echoRec.assess = norm;

        const explicitSrsWord = o.srsWord !== undefined
          ? String(o.srsWord || '').trim()
          : String(o.rawWord || rawText).trim();

        // Auto-telemetry on genuine weak pronunciation ONLY (NEVER bump pronWeakCount or archive pure noise when speechDetected===false!)
        if (norm.speechDetected !== false && norm.isWeak && !echoRec._pronWeakTelemetryLogged) {
          echoRec._pronWeakTelemetryLogged = true;
          if (explicitSrsWord && !o.skipSrsWeakBump && typeof incrementSrsPronWeakCount === 'function') {
            try {
              incrementSrsPronWeakCount('speaking', explicitSrsWord, 1, o.meaning || '');
              if (typeof o.onPronWeakBumped === 'function') o.onPronWeakBumped(explicitSrsWord, norm);
            } catch (e) {}
          }
          if (wavBlob && typeof uploadSpeakingRecordingToLan === 'function') {
            const labelBase = explicitSrsWord || String(o.rawWord || rawText || 'clip').trim();
            const safeSlug = labelBase.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'clip';
            try {
              Promise.resolve(uploadSpeakingRecordingToLan(wavBlob, {
                scope: 'echo_weak',
                topicId: `echo-weak-${safeSlug}`,
                word: labelBase.slice(0, 48),
                slotKey: String(o.echoKey || safeSlug).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48),
                ext: 'wav',
                mimeType: 'audio/wav',
                silentAuthPrompt: true
              })).then(upRes => {
                if (upRes && upRes.ok && trainerState && trainerState.speaking) {
                  trainerState.speaking._echoArchiveDirty = true;
                }
              }).catch(() => {});
            } catch (e) {}
          }
        } else if (norm.speechDetected !== false && !norm.isWeak && norm.score >= 85 && !echoRec._pronGraduatedLogged) {
          // V26.6 Clinic graduation closed-loop: clean green pass (>=85 & !isWeak) clears SRS pronWeakCount & examiner clinic mastery
          echoRec._pronGraduatedLogged = true;
          if (explicitSrsWord && !o.skipSrsWeakBump && typeof clearSrsPronWeakCount === 'function') {
            try {
              const clearedRec = clearSrsPronWeakCount('speaking', explicitSrsWord);
              if (clearedRec) {
                if (typeof syncSpeakingFlashClinicOptionCount === 'function') syncSpeakingFlashClinicOptionCount();
                if (typeof o.onPronCleared === 'function') o.onPronCleared(explicitSrsWord, norm);
              }
            } catch (e) {}
          }
          if (o.clinicId && !o.isSrsWeakClinic && typeof markClinicItemMastered === 'function') {
            try {
              const alreadyMastered = typeof isClinicItemMastered === 'function' && isClinicItemMastered(o.clinicId);
              if (!alreadyMastered) {
                markClinicItemMastered(o.clinicId, true);
                if (typeof syncSpeakingFlashClinicOptionCount === 'function') syncSpeakingFlashClinicOptionCount();
                if (typeof o.onClinicMastered === 'function') o.onClinicMastered(o.clinicId, norm);
              }
            } catch (e) {}
          }
        }

        try { onUpdate(echoRec); } catch (e) {}
        return norm;
      })
      .catch(() => {
        if (!isStillValid()) return null;
        echoRec.assess = null;
        try { onUpdate(echoRec); } catch (e) {}
        return null;
      });
  }
  if (typeof window !== 'undefined') window.triggerSpeakingEchoAssess = triggerSpeakingEchoAssess;

  function loadRefRhythmForEchoAsync(text, echoRec, onLoaded) {
    if (!text || !echoRec) return Promise.resolve(null);
    if (echoRec._refPromise) return echoRec._refPromise;
    if (echoRec._refLoaded) return Promise.resolve(echoRec);
    echoRec._refLoaded = true;
    if (typeof loadRefRhythmBarsForText !== 'function') return Promise.resolve(null);
    try {
      const acc = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
      const spoken = typeof formatPhraseForTts === 'function' ? (formatPhraseForTts(text) || text) : text;
      const p = Promise.resolve(loadRefRhythmBarsForText(spoken, acc)).then(res => {
        if (!res) return null;
        const bars = Array.isArray(res) ? res : (Array.isArray(res.bars) ? res.bars : null);
        if (bars && bars.length) {
          echoRec.refBars = bars;
          if (res.durationSec) echoRec.refDurationSec = res.durationSec;
          if (res.trimmedBlob) echoRec.refBlob = res.trimmedBlob;
          if (typeof onLoaded === 'function') onLoaded(echoRec);
        }
        return echoRec;
      }).catch(() => null);
      echoRec._refPromise = p;
      return p;
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  let _spPhraseExCacheSrc = null;
  let _spPhraseExCacheLen = -1;
  let _spPhraseExExactMap = null;
  let _spPhraseExEntries = null;
  let _spPhrasesHydrationRequested = false;

  function _normalizePhraseLookupKey(raw) {
    return String(raw || '')
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/\b(sb\.?|sth\.?|one's|someone's|someone|something)\b/g, ' ')
      .replace(/[^a-z0-9'\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _ensureSpeakingPhraseExIndex() {
    let rawSource = null;
    if (typeof dictState !== 'undefined' && dictState) {
      if (Array.isArray(dictState.phrasesIdx) && dictState.phrasesIdx.length) rawSource = dictState.phrasesIdx;
      else if (Array.isArray(dictState.phrases) && dictState.phrases.length) rawSource = dictState.phrases;
    }
    if (!rawSource && typeof window !== 'undefined' && window.__IELTS_DICT_PHRASES__) {
      const gp = window.__IELTS_DICT_PHRASES__;
      if (Array.isArray(gp) && gp.length) rawSource = gp;
      else if (typeof gp === 'object' && !Array.isArray(gp)) rawSource = gp;
    }
    if (!rawSource) return null;

    const curLen = Array.isArray(rawSource) ? rawSource.length : Object.keys(rawSource).length;
    if (_spPhraseExCacheSrc === rawSource && _spPhraseExCacheLen === curLen && _spPhraseExExactMap) {
      return { exact: _spPhraseExExactMap, entries: _spPhraseExEntries };
    }

    const exact = new Map();
    const entries = [];
    const pushEntry = (phRaw, exRaw, cnRaw) => {
      const en = String(exRaw || '').trim();
      const ph = String(phRaw || '').trim();
      if (!ph || !en) return;
      // Defense-in-depth CJK guard: never allow Chinese tips/translations into English carrier sentences
      if (/[\u4e00-\u9fff]/.test(en) || !/[A-Za-z]/.test(en)) return;
      const low = ph.toLowerCase();
      const norm = _normalizePhraseLookupKey(ph);
      const cn = String(cnRaw || '').trim();
      const rec = { phrase: ph, low, norm, en, cn, source: 'phrases' };
      if (!exact.has(low)) exact.set(low, rec);
      if (norm && !exact.has(norm)) exact.set(norm, rec);
      entries.push(rec);
    };

    if (Array.isArray(rawSource)) {
      for (let i = 0; i < rawSource.length; i++) {
        const it = rawSource[i];
        if (!it) continue;
        if (Array.isArray(it)) {
          pushEntry(it[0], it[4], it[2]);
        } else if (typeof it === 'object') {
          pushEntry(it.phrase || it.w || it.word, it.example || it.ex || it.en, it.cn || it.cnDef || it.m || '');
        }
      }
    } else if (typeof rawSource === 'object') {
      Object.keys(rawSource).forEach(k => {
        const v = rawSource[k];
        if (typeof v === 'string') pushEntry(k, v, '');
        else if (v && typeof v === 'object') pushEntry(k, v.example || v.ex || v.en, v.cn || v.m || '');
      });
    }

    _spPhraseExCacheSrc = rawSource;
    _spPhraseExCacheLen = curLen;
    _spPhraseExExactMap = exact;
    _spPhraseExEntries = entries;
    return { exact, entries };
  }

  function lookupSpeakingPhraseExampleSync(word) {
    const w = String(word || '').trim();
    if (!w) return null;
    const idx = _ensureSpeakingPhraseExIndex();
    if (!idx) return null;
    const low = w.toLowerCase();
    const norm = _normalizePhraseLookupKey(w);
    if (idx.exact.has(low)) return idx.exact.get(low);
    if (norm && idx.exact.has(norm)) return idx.exact.get(norm);
    // Secondary boundary match for single words >= 4 chars or multi-word chunks inside phrase examples
    const needle = norm || low;
    if (needle.length >= 4) {
      const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      for (let i = 0; i < idx.entries.length; i++) {
        const e = idx.entries[i];
        if (re.test(e.phrase) || re.test(e.en)) return e;
      }
    }
    return null;
  }

  function triggerSpeakingPhrasesHydration() {
    if (_spPhrasesHydrationRequested) return;
    if (typeof ensureDictPhrases !== 'function') return;
    if (typeof dictState !== 'undefined' && dictState && (dictState.phrasesIdx || (dictState.failed && dictState.failed['phrases.js']))) return;
    _spPhrasesHydrationRequested = true;
    try {
      Promise.resolve(ensureDictPhrases()).then(loaded => {
        if (!loaded) return;
        if (typeof currentModule !== 'undefined' && currentModule === 'speaking' && typeof currentView !== 'undefined' && currentView === 'train') {
          const st = trainerState && trainerState.speaking;
          if (st && st.mode === 'flash' && !st.flashPreviewOpen && !st.flashSessionDone && st.flashRevealed) {
            renderTrainerStageOnly('speaking');
          }
        }
      }).catch(() => {});
    } catch (e) {}
  }

  function resolveSpeakingFlashCarrierSentence(item, data, stOpt) {
    if (!item || typeof item !== 'object') return null;
    // 0. Explicit carrier or shadow sentence itself
    if (item._isShadowSent) return null;
    const directEx = item.example || item.ex || '';
    if (typeof directEx === 'string' && directEx.trim()) {
      return { en: directEx.trim(), cn: String(item.exampleCn || item.exCn || '').trim(), source: 'item' };
    }
    if (directEx && typeof directEx === 'object' && directEx.en) {
      return { en: String(directEx.en).trim(), cn: String(directEx.cn || '').trim(), source: 'item' };
    }
    if (item.usage && Array.isArray(item.usage.examples)) {
      const hitEx = item.usage.examples.find(e => e && e.en && String(e.en).trim());
      if (hitEx) {
        return { en: String(hitEx.en).trim(), cn: String(hitEx.cn || '').trim(), source: 'item' };
      }
    }

    // 1. phrases.js (window.__IELTS_DICT_PHRASES__ / dictState.phrasesIdx)
    const phHit = lookupSpeakingPhraseExampleSync(item.w);
    if (phHit && phHit.en) {
      return { en: phHit.en, cn: '', source: 'phrases', matchedPhrase: phHit.phrase };
    }

    // 2. Matching Speaking Topic idioms / shadow scripts / model sentences
    const wNorm = _normalizePhraseLookupKey(item.w);
    if (!wNorm || wNorm.length < 3 || !data) return null;
    const escaped = wNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordRe = new RegExp(`\\b${escaped}\\b`, 'i');
    const cards = typeof getSpeakingCuePool === 'function' ? getSpeakingCuePool(data) : [];
    const st = stOpt || (trainerState && trainerState.speaking) || null;
    const orderedCards = [];
    if (st && cards[st.cardIdx]) orderedCards.push(cards[st.cardIdx]);
    cards.forEach((c, ci) => { if (!st || ci !== st.cardIdx) orderedCards.push(c); });

    for (let ci = 0; ci < orderedCards.length; ci++) {
      const card = orderedCards[ci];
      if (!card) continue;
      if (Array.isArray(card.idioms)) {
        for (let ii = 0; ii < card.idioms.length; ii++) {
          const idm = card.idioms[ii];
          if (!idm || !idm.example) continue;
          if (_normalizePhraseLookupKey(idm.phrase) === wNorm || wordRe.test(String(idm.phrase || '')) || wordRe.test(String(idm.example || ''))) {
            return { en: String(idm.example).trim(), cn: '', source: 'topic', topicTitle: card.title || '' };
          }
        }
      }
      if (Array.isArray(card.shadowScripts)) {
        for (let gi = 0; gi < card.shadowScripts.length; gi++) {
          const grp = card.shadowScripts[gi];
          const stances = (grp && Array.isArray(grp.stances)) ? grp.stances : [];
          for (let si = 0; si < stances.length; si++) {
            const rawText = String((stances[si] && stances[si].text) || '').trim();
            if (!rawText || !wordRe.test(rawText)) continue;
            const sents = typeof splitSpeakingShadowSentences === 'function'
              ? splitSpeakingShadowSentences(rawText)
              : rawText.split(/(?<=[.!?])\s+/);
            const matchedSent = sents.find(s => wordRe.test(s));
            if (matchedSent) {
              const clean = typeof cleanSpeakingShadowSentenceForTts === 'function'
                ? cleanSpeakingShadowSentenceForTts(matchedSent)
                : matchedSent.trim();
              if (clean) return { en: clean, cn: '', source: 'shadow', topicTitle: card.title || '' };
            }
          }
        }
      }
    }
    return null;
  }
  if (typeof window !== 'undefined') window.resolveSpeakingFlashCarrierSentence = resolveSpeakingFlashCarrierSentence;

  function buildSpeakingClinicFlashPool(data) {
    if (typeof collectPersonalPronunciationClinic !== 'function') return [];
    const raw = collectPersonalPronunciationClinic(data);
    if (!Array.isArray(raw) || !raw.length) return [];
    return raw.map(it => {
      const isSrsWeak = it.source === 'srs_pron_weak';
      return {
        w: it.speakText || it.title || '',
        m: it.tip || it.title || (isSrsWeak ? '自练弱音纠音项' : '考官发音诊所纠音项'),
        k: 'phrase',
        t: '诊所',
        f: isSrsWeak ? '自练弱音' : (it.noteId ? String(it.noteId) : '考官纠音'),
        tip: it.tip || '',
        ipa: it.ipa || '',
        _isClinicItem: true,
        _isSrsWeakClinic: isSrsWeak,
        _srsWord: isSrsWeak ? (it.title || '') : '',
        _clinicId: it.id || it.title,
        _clinicTitle: it.title || it.speakText || ''
      };
    }).filter(it => it.w);
  }

  function syncSpeakingFlashClinicOptionCount(dataOpt) {
    if (typeof document === 'undefined') return;
    const sel = document.getElementById('sp-flash-source-sel');
    if (!sel) return;
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    if (!d) return;
    const clinicCnt = buildSpeakingClinicFlashPool(d).length;
    const existingOpt = sel.querySelector ? sel.querySelector('option[value="clinic"]') : null;
    if (clinicCnt > 0) {
      const label = `🩺 个人发音诊所（${clinicCnt} 项）`;
      if (existingOpt) {
        existingOpt.textContent = label;
      } else if (typeof document.createElement === 'function') {
        const opt = document.createElement('option');
        opt.value = 'clinic';
        opt.textContent = label;
        sel.appendChild(opt);
      }
    } else if (existingOpt) {
      if (sel.value !== 'clinic') existingOpt.remove();
      else existingOpt.textContent = '🩺 个人发音诊所（0 项）';
    }
  }

  function buildSpeakingShadowFlashPool(data, stOpt) {
    const st = stOpt || (trainerState && trainerState.speaking) || {};
    const cards = typeof getSpeakingCuePool === 'function' ? getSpeakingCuePool(data) : [];
    if (!cards.length) return [];
    const card = cards[Math.min(cards.length - 1, Math.max(0, Number(st.cardIdx) || 0))] || cards[0];
    if (!card || typeof getSpeakingShadowOptions !== 'function') return [];
    const opts = getSpeakingShadowOptions(card, st.qIdx || 0);
    if (!opts.length) return [];
    const stanceIdx = Math.min(opts.length - 1, Math.max(0, Number(st.shadowStanceIdx) || 0));
    const curOpt = opts[stanceIdx] || opts[0];
    if (!curOpt) return [];
    const normMarked = typeof normalizeShadowStressCase === 'function'
      ? normalizeShadowStressCase(curOpt.marked || curOpt.text || '')
      : String(curOpt.marked || curOpt.text || '');
    const sents = typeof splitSpeakingShadowSentences === 'function'
      ? splitSpeakingShadowSentences(normMarked)
      : normMarked.split(/(?<=[.!?])\s+/).filter(Boolean);
    return sents.map((sentRaw, idx) => {
      const clean = typeof cleanSpeakingShadowSentenceForTts === 'function'
        ? cleanSpeakingShadowSentenceForTts(sentRaw)
        : String(sentRaw || '').replace(/\*+/g, '').replace(/\s*\/\s*/g, ' ').trim();
      return {
        w: clean,
        m: `${card.title || card.id || '当前话题'} · ${curOpt.label || '跟读示范'}（第 ${idx + 1}/${sents.length} 句）`,
        k: 'sentence',
        t: '跟读句',
        f: `${detectSpeakingPart(card)} 跟读`,
        tip: curOpt.cn || '',
        _isShadowSent: true,
        _markedSent: sentRaw,
        _cardId: card.id || '',
        _sentIdx: idx
      };
    }).filter(it => it.w);
  }

  // =========================================================================
  // V26.2 Speaking Dual-Track: Audio-First Echo Pronunciation Drill (🔊 听音跟读快练)
  // =========================================================================
  function getSpeakingChunkProgress(chunkItems, srsMap) {
    const list = Array.isArray(chunkItems) ? chunkItems : [];
    const srs = srsMap || {};
    let unseenCount = 0;
    let weakCount = 0;
    let consolidatedCount = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || !it.w) continue;
      const rec = srs[srsKey('speaking', it.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 0) unseenCount++;
      else if (lv === 1) weakCount++;
      else consolidatedCount++;
    }
    const total = list.length;
    const remainingCount = unseenCount + weakCount;
    return { total, unseenCount, weakCount, consolidatedCount, remainingCount, isCleared: total > 0 && remainingCount === 0 };
  }

  function findFirstUnfinishedSpeakingChunkIdx(chunks, srsMap) {
    if (!Array.isArray(chunks) || !chunks.length) return 0;
    for (let i = 0; i < chunks.length; i++) {
      if (getSpeakingChunkProgress(chunks[i], srsMap).remainingCount > 0) return i;
    }
    return 0;
  }

  function speakSpeakingFlashWord(word, rateOpt) {
    const w = String(word || '').trim();
    if (!w) return;
    const rate = Number(rateOpt) > 0 ? Number(rateOpt) : 1.0;
    const spoken = typeof formatPhraseForTts === 'function' ? (formatPhraseForTts(w) || w) : w;
    if (typeof speakText === 'function') speakText(spoken, { rate, word: w });
    else if (typeof speakWord === 'function') speakWord(w, { rate });
  }

  function selectSpeakingFlashChunk(data, chunkIdx, opts) {
    const st = trainerState.speaking;
    const o = opts || {};
    const chunks = Array.isArray(st.flashChunks) ? st.flashChunks : [];
    if (!chunks.length) {
      st.flashChunkIdx = 0;
      st.flashItems = [];
      st.flashIdx = 0;
      st.flashRevealed = false;
      st.flashRetryQueue = [];
      st.flashSessionDone = false;
      st.flashRoundStats = { fast: 0, fuzzy: 0, forgot: 0, pronWeakCount: 0, total: 0 };
      st.flashHistory = [];
      st.flashResumeInfo = null;
      return false;
    }
    const clamped = Math.max(0, Math.min(chunks.length - 1, Number(chunkIdx) || 0));
    st.flashChunkIdx = clamped;
    let itemsList = (chunks[clamped] || []).map(it => ({ ...it, _isFlashRetry: false }));
    if (st.flashSource === 'pack' && itemsList.length) {
      const prio = prioritizeUnfinishedPackItems(itemsList, 'speaking', (data && data.srs) || {});
      itemsList = prio.items.map(it => ({ ...it, _isFlashRetry: false }));
      st.flashResumeInfo = prio.meta;
    } else {
      st.flashResumeInfo = null;
    }
    st.flashItems = itemsList;
    st.flashIdx = 0;
    const autoRevealSource = st.flashSource === 'clinic' || st.flashSource === 'shadow';
    st.flashRevealed = autoRevealSource;
    st.flashRetryQueue = [];
    st.flashSessionDone = false;
    st.flashRoundStats = { fast: 0, fuzzy: 0, forgot: 0, pronWeakCount: 0, total: 0 };
    st.flashHistory = [];
    st.flashWeakWords = new Set();
    st._flashPeekSet = new Set();
    st._flashPreviewScrollTop = 0;
    if (o.openPreview === true) st.flashPreviewOpen = true;
    else if (o.openPreview === false) st.flashPreviewOpen = false;
    else if (st.flashSource === 'due' || autoRevealSource) st.flashPreviewOpen = false;
    else if (!o.preservePreview) st.flashPreviewOpen = typeof shouldOpenReadyLobby === 'function' ? shouldOpenReadyLobby() : true;
    return true;
  }

  function initSpeakingFlashQueue(dataOpt, opts) {
    const data = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    const st = trainerState.speaking;
    const o = opts || {};
    if (!st || !data) return false;

    const modPacks = (data.packs || []).filter(p => p && p.module === 'speaking' && Array.isArray(p.items) && p.items.length > 0);
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, 'speaking') : null;
    const cpPartId = getCpPartId(cp);

    const validSrcs = ['pack', 'due', 'shadow', 'clinic'];
    st.flashSource = validSrcs.includes(st.flashSource) ? st.flashSource : 'pack';
    st.flashChunkSize = normalizeSpeakingFlashChunkSize(st.flashChunkSize);
    st._flashNeedsInit = false;

    let pool = [];
    if (st.flashSource === 'clinic') {
      pool = buildSpeakingClinicFlashPool(data);
      if (!pool.length) st.flashSource = 'pack';
    } else if (st.flashSource === 'shadow') {
      pool = buildSpeakingShadowFlashPool(data, st);
      if (!pool.length) st.flashSource = 'pack';
    }

    if (st.flashSource === 'due') {
      const packLookup = new Map();
      modPacks.forEach(pk => (pk.items || []).forEach(it => {
        const key = String(it.w || '').trim().toLowerCase();
        if (key && !packLookup.has(key)) packLookup.set(key, { ...it, _packTier: pk.tier || 'T2' });
      }));
      const part = getSafeDailyReviewPartition(data, 'speaking');
      const srcEntries = st.flashDueIncludeBuffered ? part.fullOrderedList : part.requiredList;
      pool = srcEntries.map(e => {
        const ref = packLookup.get(String(e.w || '').trim().toLowerCase()) || null;
        const resolvedM = e.m || (ref && ref.m) || (typeof resolveWordMeaningQuick === 'function' ? resolveWordMeaningQuick('speaking', e.w, { asyncBackfill: true, merged: data }) : '');
        return {
          w: e.w,
          m: resolvedM,
          k: e.k || (ref && ref.k) || (String(e.w || '').includes(' ') ? 'phrase' : 'word'),
          t: (ref && (ref.t || ref._packTier)) || 'T2',
          f: (ref && ref.f) || '',
          tip: (ref && ref.tip) || '',
          example: (ref && (ref.example || ref.ex)) || '',
          usage: (ref && ref.usage) || null,
          isDueSrs: true
        };
      });
      st._pendingDueStamp = { part, srcEntries };
    } else if (st.flashSource === 'pack') {
      st._pendingDueStamp = null;
      clearDueQueuePartitionMeta(st);
      if (!st.flashPackId || !modPacks.some(p => p.id === st.flashPackId)) {
        if (cpPartId && modPacks.some(p => p.id === cpPartId)) st.flashPackId = cpPartId;
        else if (st.packId && modPacks.some(p => p.id === st.packId)) st.flashPackId = st.packId;
        else st.flashPackId = modPacks.length ? modPacks[0].id : null;
      }
      const pk = modPacks.find(p => p.id === st.flashPackId) || modPacks[0] || null;
      if (pk) {
        st.flashPackId = pk.id;
        pool = (pk.items || []).map(it => ({
          w: it.w,
          m: it.m || '',
          k: it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word'),
          t: it.t || pk.tier || 'T1',
          f: it.f || '',
          tip: it.tip || '',
          example: it.example || it.ex || '',
          usage: it.usage || null
        }));
      } else {
        pool = SPEAKING_STARTER_CHUNKS.map(c => ({
          w: c.w,
          m: c.m || '',
          k: c.k || (String(c.w || '').includes(' ') ? 'phrase' : 'word'),
          t: 'T1',
          f: '高频',
          tip: c.tip || '',
          example: c.example || c.ex || '',
          usage: null
        }));
      }
    }

    const effChunkSz = st.flashSource === 'due'
      ? normalizeDueChunkSize(st.flashChunkSize)
      : ((st.flashSource === 'clinic' || st.flashSource === 'shadow') ? 0 : normalizeSpeakingFlashChunkSize(st.flashChunkSize));
    if (st.flashSource !== 'due') {
      st._pendingDueStamp = null;
      clearDueQueuePartitionMeta(st);
    }
    st.flashFullPool = pool;
    st.flashChunks = sliceItemsIntoChunks(pool, effChunkSz);
    if (st.flashSource === 'due' && st._pendingDueStamp) {
      stampDueQueuePartitionMeta(data, 'speaking', st, st._pendingDueStamp.part, st._pendingDueStamp.srcEntries);
      st._pendingDueStamp = null;
    }

    if (!st.flashChunks.length) {
      selectSpeakingFlashChunk(data, 0, o);
      return true;
    }

    const isBootRestore = Boolean(st._flashBootRestored && o.fromBoot);
    let targetChunkIdx = 0;
    if (typeof o.chunkIdx === 'number' && !isNaN(o.chunkIdx)) {
      targetChunkIdx = Math.max(0, Math.min(st.flashChunks.length - 1, o.chunkIdx));
    } else if (isBootRestore) {
      targetChunkIdx = Math.max(0, Math.min(st.flashChunks.length - 1, Number(st.flashChunkIdx) || 0));
    } else if (st.flashSource === 'pack' && st.flashChunks.length > 1) {
      targetChunkIdx = findFirstUnfinishedSpeakingChunkIdx(st.flashChunks, data.srs || {});
    }

    const savedBootIdx = isBootRestore ? (Number(st.flashIdx) || 0) : 0;
    const savedBootPreview = isBootRestore ? Boolean(st.flashPreviewOpen) : undefined;
    const savedBootWord = isBootRestore ? st._flashBootCurWord : null;
    selectSpeakingFlashChunk(data, targetChunkIdx, isBootRestore ? { openPreview: savedBootPreview } : o);
    if (isBootRestore) {
      let restoredPos = -1;
      if (savedBootWord && st.flashItems.length) {
        const wLow = String(savedBootWord).toLowerCase();
        restoredPos = st.flashItems.findIndex(it => it && String(it.w || '').toLowerCase() === wLow);
      }
      if (restoredPos < 0 && st.flashItems.length) {
        restoredPos = Math.max(0, Math.min(st.flashItems.length - 1, savedBootIdx));
      }
      if (restoredPos >= 0) st.flashIdx = restoredPos;
      st._flashBootRestored = false;
      st._flashBootCurWord = null;
    }
    return true;
  }
  if (typeof window !== 'undefined') window.initSpeakingFlashQueue = initSpeakingFlashQueue;

  function revealSpeakingFlashCard() {
    const st = trainerState.speaking;
    if (!st || st.mode !== 'flash' || st.flashPreviewOpen || st.flashSessionDone) return false;
    const cur = st.flashItems && st.flashItems[st.flashIdx];
    if (!cur) return false;
    st.flashRevealed = true;
    // Trigger speech synchronously inside user gesture for iOS Safari compatibility
    speakSpeakingFlashWord(cur.w, 1.0);
    renderTrainerStageOnly('speaking');
    return true;
  }

  function rateSpeakingFlashCard(choice) {
    const st = trainerState.speaking;
    if (!st || st.mode !== 'flash' || st.flashPreviewOpen || st.flashSessionDone) return false;
    const cur = st.flashItems && st.flashItems[st.flashIdx];
    if (!cur) return false;
    cancelSpeakingEchoSafe(true);
    const rating = choice === 1 ? 1 : (choice === 2 ? 2 : 3);
    const freshData = getMergedData();
    const isExaminerClinic = Boolean(cur._isClinicItem && !cur._isSrsWeakClinic);
    const srsTargetWord = cur._isSrsWeakClinic ? (cur._srsWord || cur.w) : cur.w;
    const key = srsKey('speaking', srsTargetWord);
    const curRec = (freshData.srs && freshData.srs[key]) || null;
    const curLv = curRec ? (Number(curRec.level) || 0) : 0;
    const targetLv = rating === 1 ? 1 : (rating === 2 ? 2 : Math.min(6, Math.max(3, curLv + 1)));
    const cardKeys = buildSpeakingFlashCardKeys(st, cur);
    const wordRecNow = (st.flashEchoByKey && st.flashEchoByKey[cardKeys.wordKey]) || null;
    const justScoredWeak = Boolean(wordRecNow && wordRecNow.assess && wordRecNow.assess.ok && wordRecNow.assess.isWeak);

    // Only rate SRS for real vocab/phrases/SRS-weak items (NEVER pollute SRS with shadow sentences or examiner titles like "quiet vs quite")
    if (!cur._isShadowSent && !isExaminerClinic) {
      // Rating 2 ("略生硬") marks explicitCorrect=false + increments SRS wrong & session pronWeakCount so hesitation is never buried as 0 wrong
      setSrsRating('speaking', srsTargetWord, cur.m, targetLv, true, rating === 3);
      if (rating === 2 && typeof localState !== 'undefined' && localState && localState.srs && localState.srs[key]) {
        const prevWrong = Math.max(0, Number(curRec && curRec.wrong) || 0);
        localState.srs[key].wrong = Math.max(Number(localState.srs[key].wrong) || 0, prevWrong + 1);
        const alreadyWeakCredited = Boolean(st._flashPronWeakCreditedKeys instanceof Set && st._flashPronWeakCreditedKeys.has(cardKeys.cardKey));
        if (!alreadyWeakCredited) {
          localState.srs[key].pronWeakCount = Math.max(0, Number(localState.srs[key].pronWeakCount || (curRec && curRec.pronWeakCount)) || 0) + 1;
        }
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
        if (typeof markDirty === 'function') markDirty({ srsOnly: true });
      } else if (rating === 3 && !justScoredWeak && curRec && Number(curRec.pronWeakCount) > 0 && typeof clearSrsPronWeakCount === 'function') {
        clearSrsPronWeakCount('speaking', srsTargetWord);
      }
      syncSpeakingFlashClinicOptionCount();
    } else if (isExaminerClinic && rating === 3 && cur._clinicId && typeof markClinicItemMastered === 'function') {
      markClinicItemMastered(cur._clinicId, true);
      if (cur.w && typeof clearSrsPronWeakCount === 'function') {
        clearSrsPronWeakCount('speaking', cur.w);
      }
      syncSpeakingFlashClinicOptionCount();
    }

    const hasSpokenTake = k => {
      const rec = st.flashEchoByKey && st.flashEchoByKey[k];
      if (rec) return rec.hasSpeech !== false && !(rec.acoustic && rec.acoustic.speechPct === 0);
      return Boolean(st._flashMicUsedKeys instanceof Set && st._flashMicUsedKeys.has(k));
    };
    const wordMicUsed = hasSpokenTake(cardKeys.wordKey);
    const exMicUsed = hasSpokenTake(cardKeys.exKey);
    const usedMic = Boolean(wordMicUsed || exMicUsed);
    if (rating === 3 && usedMic) {
      if (!(st._flashOralCreditedKeys instanceof Set)) st._flashOralCreditedKeys = new Set();
      if (!st._flashOralCreditedKeys.has(cardKeys.cardKey)) {
        st._flashOralCreditedKeys.add(cardKeys.cardKey);
        const isSentTake = Boolean(cur._isShadowSent || (exMicUsed && !wordMicUsed));
        recordSpeakingOralPractice(1, {
          kind: isSentTake ? (cur._isShadowSent ? 'shadow_sent_echo' : 'flash_ex_echo') : 'flash_vocal_pass',
          granularity: isSentTake ? 'sentence' : 'word',
          w: cur.w
        });
      }
    }

    if (!st.flashRoundStats || typeof st.flashRoundStats !== 'object') {
      st.flashRoundStats = { fast: 0, fuzzy: 0, forgot: 0, pronWeakCount: 0, total: 0 };
    }
    if (!cur._isFlashRetry) {
      st.flashRoundStats.total += 1;
      if (rating === 1) st.flashRoundStats.forgot += 1;
      else if (rating === 2) {
        st.flashRoundStats.fuzzy += 1;
        st.flashRoundStats.pronWeakCount = (Number(st.flashRoundStats.pronWeakCount) || 0) + 1;
        if (!(st.flashWeakWords instanceof Set)) st.flashWeakWords = new Set();
        st.flashWeakWords.add(String(cur.w || '').toLowerCase());
      } else {
        st.flashRoundStats.fast += 1;
      }
    }
    if (!Array.isArray(st.flashHistory)) st.flashHistory = [];
    st.flashHistory[st.flashIdx] = { w: cur.w, m: cur.m, rating, isRetry: Boolean(cur._isFlashRetry), usedMic };

    if (rating === 1 && !cur._isFlashRetry) {
      if (!Array.isArray(st.flashRetryQueue)) st.flashRetryQueue = [];
      const wLow = String(cur.w || '').trim().toLowerCase();
      if (!st.flashRetryQueue.some(r => String(r && r.w || '').trim().toLowerCase() === wLow)) {
        const retryClone = { ...cur, _isFlashRetry: true };
        st.flashRetryQueue.push(retryClone);
        st.flashItems.push(retryClone);
      }
    }

    const autoRevealNext = st.flashSource === 'clinic' || st.flashSource === 'shadow';
    st.flashRevealed = autoRevealNext;
    if (st.flashIdx + 1 >= st.flashItems.length) {
      st.flashSessionDone = true;
    } else {
      st.flashIdx += 1;
      if (getSpeakingEchoPref(st, 'speakingEchoAutoPlay', false)) {
        const nextIt = st.flashItems[st.flashIdx];
        if (nextIt && nextIt.w) speakSpeakingFlashWord(nextIt.w, 1.0);
      }
    }
    renderTrainerStageOnly('speaking');
    return true;
  }

  function goPrevSpeakingFlashCard() {
    const st = trainerState.speaking;
    if (!st || st.mode !== 'flash' || !Array.isArray(st.flashItems) || !st.flashItems.length) return false;
    cancelSpeakingEchoSafe(true);
    if (st.flashSessionDone) {
      st.flashSessionDone = false;
      st.flashIdx = st.flashItems.length - 1;
      st.flashRevealed = true;
      if (getSpeakingEchoPref(st, 'speakingEchoAutoPlay', false)) {
        const prevIt = st.flashItems[st.flashIdx];
        if (prevIt && prevIt.w) speakSpeakingFlashWord(prevIt.w, 1.0);
      }
      renderTrainerStageOnly('speaking');
      return true;
    }
    if (st.flashIdx <= 0) return false;
    st.flashIdx -= 1;
    st.flashRevealed = true;
    if (getSpeakingEchoPref(st, 'speakingEchoAutoPlay', false)) {
      const prevIt = st.flashItems[st.flashIdx];
      if (prevIt && prevIt.w) speakSpeakingFlashWord(prevIt.w, 1.0);
    }
    renderTrainerStageOnly('speaking');
    return true;
  }

  function handoffSpeakingFlashToStudio(dataOpt) {
    const data = dataOpt || getMergedData();
    const st = trainerState.speaking;
    if (!st) return false;
    cancelTts();
    cancelSpeakingEchoSafe(true);
    const cards = getSpeakingCuePool(data);
    if (st.cardIdx >= cards.length) st.cardIdx = 0;
    const card = cards[st.cardIdx] || cards[0] || null;
    if (card && st.activeCardId !== card.id && typeof applySpeakingCardDefaults === 'function') {
      applySpeakingCardDefaults(card);
    }
    if (st.flashPackId) st.packId = st.flashPackId;
    const uniqueAmmo = [];
    const seen = new Set();
    (st.flashItems || []).forEach(it => {
      if (!it || it._isShadowSent) return;
      const k = String(it.w || '').trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      uniqueAmmo.push({
        w: it.w,
        m: it.m || '',
        k: it.k || (String(it.w).includes(' ') ? 'phrase' : 'word'),
        tip: it.tip || ''
      });
    });
    st.mode = 'studio';
    st.previewOpen = false;
    st.phraseSource = st.flashSource === 'due' ? 'due' : 'pack';
    st._phraseSourceExplicit = false;
    if (uniqueAmmo.length) {
      st.activePhrases = uniqueAmmo.slice(0, 8);
      st._phrasesCardId = card ? card.id : null;
      st._phrasesQIdx = Math.max(0, Number(st.qIdx) || 0);
      st._phrasesSourceActual = st.flashSource === 'due' ? 'due' : 'pack';
      st._isFlashHandoff = true;
      st.usedPhrases = new Set();
      st.manualUsedPhrases = new Set();
      st.autoUsedPhrasesBySlot = {};
    } else {
      st._isFlashHandoff = false;
      drawSpeakingPhrases(data, card);
    }
    renderAll();
    showToast('🎙️ 已带着本组口语词块进入开口实战录音室，直接点亮调用！');
    return true;
  }

  function advanceSpeakingFlashAfterDone(dataOpt) {
    const data = dataOpt || getMergedData();
    const st = trainerState.speaking;
    if (!st || (!st.flashSessionDone && !(st.flashSource === 'due' && (!st.flashItems || !st.flashItems.length)))) return false;
    if (st.flashSource === 'due') {
      return handleDueDoneHandoff(data, 'speaking');
    }
    if (st.flashSource === 'clinic' || st.flashSource === 'shadow') {
      selectSpeakingFlashChunk(data, 0, { openPreview: false });
      renderTrainerStageOnly('speaking');
      return true;
    }
    if (Array.isArray(st.flashChunks) && st.flashChunkIdx + 1 < st.flashChunks.length) {
      selectSpeakingFlashChunk(data, st.flashChunkIdx + 1, { openPreview: typeof shouldOpenReadyLobby === 'function' ? shouldOpenReadyLobby() : true });
      renderTrainerStageOnly('speaking');
      showToast(`已切入 块 ${st.flashChunkIdx + 1}/${st.flashChunks.length}`);
      return true;
    }
    const nextPack = st.flashPackId ? getNextPackForModule(data, 'speaking', st.flashPackId) : null;
    if (nextPack) {
      st.flashPackId = nextPack.id;
      st.packId = nextPack.id;
      initSpeakingFlashQueue(data, { chunkIdx: 0, openPreview: typeof shouldOpenReadyLobby === 'function' ? shouldOpenReadyLobby() : true });
      renderAll();
      showToast(`已切入下一组口语词包：${nextPack.tier} · ${nextPack.part}`);
      return true;
    }
    selectSpeakingFlashChunk(data, st.flashChunkIdx, { openPreview: false });
    renderTrainerStageOnly('speaking');
    return true;
  }

  function renderSpeakingTrackSwitcherHtml(st) {
    const isFlash = st.mode !== 'studio';
    return `
      <div class="sp-track-switch" role="tablist" aria-label="口语轻重双轨切换">
        <button type="button" role="tab" aria-selected="${isFlash ? 'true' : 'false'}" class="sp-track-btn ${isFlash ? 'active' : ''}" id="btn-sp-mode-flash">🔊 听音跟读快练</button>
        <button type="button" role="tab" aria-selected="${!isFlash ? 'true' : 'false'}" class="sp-track-btn ${!isFlash ? 'active' : ''}" id="btn-sp-mode-studio">🎙️ 开口实战录音室</button>
      </div>
    `;
  }

  function renderSpeakingFlashPreviewHtml(data, st, labelText) {
    const list = Array.isArray(st.flashItems) ? st.flashItems : [];
    const hideEn = st.flashPreviewHideEn !== false;
    const phMode = resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics');
    const srsMap = (data && data.srs) || {};
    const rt = trainerReturnTarget || { label: '今日学习' };
    if (!(st._flashPeekSet instanceof Set)) st._flashPeekSet = new Set();
    const resumeSplitIdx = detectPreviewResumeSplit(list, 'speaking', srsMap, st && st.flashResumeInfo, Number(st && st.flashIdx) || 0);
    const studiedTailCnt = resumeSplitIdx > 0 ? (list.length - resumeSplitIdx) : 0;
    let frontRemainingCnt = 0;
    if (resumeSplitIdx > 0) {
      for (let fi = 0; fi < resumeSplitIdx; fi++) {
        const fRec = list[fi] && list[fi].w ? srsMap[srsKey('speaking', list[fi].w)] : null;
        if (!fRec || (Number(fRec.level) || 0) <= 1) frontRemainingCnt++;
      }
    }
    let unseenCnt = 0, weakCnt = 0, solidCnt = 0;
    const meanMetas = list.map(it => parsePreviewMeaningMeta(it.m || '', { item: it, w: it.w, word: it.w, tip: it.tip, showCountability: false }));
    const displayOrder = orderPreviewDisplayIndices(meanMetas, resumeSplitIdx);
    const rowsHtml = displayOrder.map((idx, dispPos) => {
      const it = list[idx];
      const k = it.k || (String(it.w || '').includes(' ') ? 'phrase' : 'word');
      const rec = srsMap[srsKey('speaking', it.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 0) unseenCnt++;
      else if (lv === 1) weakCnt++;
      else if (lv >= 3) solidCnt++;
      const dotCls = lv >= 3 ? 'lv-3' : `lv-${lv}`;
      const dotTitle = lv === 0 ? '未学' : (lv === 1 ? 'L1 生疏' : (lv === 2 ? 'L2 模糊' : `L${lv} 已巩固`));
      const meanMeta = meanMetas[idx];
      const isPk = hideEn && st._flashPeekSet.has(idx);
      const isMask = hideEn && !isPk;
      const isStudiedTail = resumeSplitIdx > 0 && idx >= resumeSplitIdx;
      const studiedTagHtml = isStudiedTail ? '<span class="tp-studied-tag" title="学习记录已保留">已学</span>' : '';
      const dividerHtml = (resumeSplitIdx > 0 && dispPos === resumeSplitIdx) ? renderPreviewResumeDividerHtml(resumeSplitIdx, studiedTailCnt, frontRemainingCnt) : '';
      const wc = String(it.w || '').trim().split(/\s+/).filter(Boolean).length;
      const ttsBtn = (supportsTTS || typeof speakText === 'function')
        ? `<button type="button" class="tts-btn tp-tts" data-sp-flash-speak="${escapeHtml(it.w)}" title="朗读">🔊</button>`
        : '';
      const dictBtn = `<button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(it.w)}" title="查牛津离线词典">📖</button>`;
      const vlFlashPrevPill = (!isMask && typeof renderVisualLexiconPillHtml === 'function')
        ? renderVisualLexiconPillHtml(it.w, { compact: true, allowFamilyFallback: true })
        : '';
      const kindPill = `<span class="kind-pill ${k === 'phrase' ? 'k-phrase' : ''}">${k === 'phrase' ? '词组' : '单词'}</span>`;
      const spPreviewIpaHtml = (!isMask && phMode !== 'clean' && typeof renderSpeakingIpaChipsHtml === 'function')
        ? renderSpeakingIpaChipsHtml(it.w, { variant: 'preview', maxCount: phMode === 'focus' ? 2 : 3 })
        : '';
      const denseCls = meanMeta.isTwoCol ? ' is-dense-senses' : '';
      const ansHtml = isMask
        ? `<div class="tp-en-ans"><button type="button" class="tp-peek-pill" data-sp-flash-peek="${idx}">${wc > 1 ? `👁 英文 · ${wc}词` : '👁 英文'}</button></div>`
        : `<div class="tp-en-ans"><div class="tp-en-ans-row"><span class="tp-en-reveal"${hideEn ? ` data-sp-flash-peek="${idx}" title="点此收起"` : ''}><strong class="tp-word">${escapeHtml(it.w)}</strong>${kindPill}</span>${dictBtn}${vlFlashPrevPill}</div>${spPreviewIpaHtml}</div>`;
      return `${dividerHtml}<div class="tp-item${isMask ? ' is-masked' : (isPk ? ' is-peeked' : '')}${isStudiedTail ? ' is-already-studied' : ''}${denseCls}" data-sp-flash-card-w="${escapeHtml(it.w)}" data-tp-orig-idx="${idx}"${isMask ? ' data-tp-en-hidden="1"' : ''}><div class="tp-item-top tp-item-head"><span class="tp-num">${dispPos + 1}</span><span class="tp-srs-dot ${dotCls}" title="${dotTitle}"></span>${meanMeta.posHtml ? `<span class="tp-head-pos">${meanMeta.posHtml}</span>` : ''}${studiedTagHtml}${ttsBtn}</div><div class="tp-mean tp-prompt-cn">${meanMeta.bodyHtml}</div>${ansHtml}</div>`;
    }).join('');
    const badgeBits = [`共 ${list.length} 条`];
    if (unseenCnt) badgeBits.push(`未学 ${unseenCnt}`);
    if (weakCnt) badgeBits.push(`生疏 ${weakCnt}`);
    if (solidCnt) badgeBits.push(`已巩固 ${solidCnt}`);
    const resumeHint = (resumeSplitIdx > 0 && frontRemainingCnt > 0) ? `（剩余 ${frontRemainingCnt}/${list.length} 置顶）` : '';
    const spPreviewTip = hideEn
      ? '看中文默念英文，点 🔊 听音或点 👁 核对英文'
      : '点击卡片空白或 🔊 即可朗读，点「🙈 遮英文」可遮罩自测';
    const midFlash = Boolean(st.flashIdx > 0 || (st.flashRoundStats && st.flashRoundStats.total > 0));
    return `
      <div class="trainer-stage tp-panel trainer-preview-card is-lobby" id="sp-flash-preview-panel">
        <div class="tp-head">
          <div style="min-width:0;">
            <div class="tp-title-row">
              <strong class="tp-title">🔊 听音预热 · ${escapeHtml(labelText)}</strong>
              <span class="tp-lobby-badge">听音跟读 · Echo A/B 对听</span>
            </div>
            <div class="tp-sub">${escapeHtml(badgeBits.join(' · '))}${escapeHtml(resumeHint)} · ${spPreviewTip}</div>
          </div>
          <div class="trainer-nav-inline">
            <button type="button" class="btn btn-sm" id="btn-sp-flash-toggle-en">${hideEn ? '👁 显英文' : '🙈 遮英文'}</button>
            <button type="button" class="btn btn-sm" id="btn-sp-flash-preview-exit">${midFlash ? '← 返回当前卡' : `← 返回${escapeHtml(rt.label || '今日学习')}`}</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-sp-flash-start">▶ ${midFlash ? `继续快刷${_trKbdHint('Enter', { paren: true, space: true })}` : `开始本组快刷${_trKbdHint('Enter', { paren: true, space: true })}`}</button>
          </div>
        </div>
        <div class="tp-grid">${rowsHtml}</div>
        <div class="tp-foot">
          <span class="kbd-hint" style="font-size:12px;color:var(--ink-muted);">预热快捷键：<span class="kbd-key">Enter</span> ${midFlash ? '继续快刷' : '开始本组快刷'} · <span class="kbd-key">${escapeHtml(_trFmtKbd('Esc'))}</span> ${midFlash ? '返回当前卡' : `返回${escapeHtml(rt.label || '今日学习')}`}（进入跟读后可用 <span class="kbd-key">Space</span> 揭示 · <span class="kbd-key">1/2/3</span> 自评）</span>
          <span class="touch-only-hint" style="font-size:12px;color:var(--ink-muted);">点卡片空白或 🔊 听音预热，准备就绪后点右侧按钮开始快刷</span>
          <div class="trainer-nav-inline">
            <button type="button" class="btn btn-primary btn-sm" id="btn-sp-flash-start-foot">▶ ${midFlash ? `继续快刷${_trKbdHint('Enter', { paren: true, space: true })}` : `开始本组快刷${_trKbdHint('Enter', { paren: true, space: true })}`} →</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderSpeakingFlashStageHtml(data, modPacks) {
    const st = trainerState.speaking;
    const spDuePart = getSafeDailyReviewPartition(data, 'speaking');
    const sAhead = Math.max(0, Number(spDuePart && spDuePart.aheadDays) || 0);
    const isDue = st.flashSource === 'due';
    const isClinic = st.flashSource === 'clinic';
    const isShadowSrc = st.flashSource === 'shadow';
    const curPackObj = (!isDue && !isClinic && !isShadowSrc) ? (modPacks.find(p => p.id === st.flashPackId) || modPacks[0] || null) : null;
    const hasChunks = Array.isArray(st.flashChunks) && st.flashChunks.length > 1;
    const chunkRange = hasChunks ? formatChunkRangeLabel(st.flashChunks, st.flashChunkIdx) : '';
    const packLabel = isClinic
      ? '个人发音诊所纠音队列'
      : (isShadowSrc
        ? '当前话题跟读句 Echo 队列'
        : (isDue
          ? `口语待复习队列${hasChunks ? ` · 块 ${st.flashChunkIdx + 1}/${st.flashChunks.length}（第 ${chunkRange} 词）` : ''}`
          : `${curPackObj ? `${curPackObj.tier} · ${curPackObj.part} · ${curPackObj.title}` : '口语核心词块'}${hasChunks ? ` · 块 ${st.flashChunkIdx + 1}/${st.flashChunks.length}（第 ${chunkRange} 词）` : ''}`));

    if (!st.flashItems.length) {
      const sSnap = isDue && typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
      const sNoNew = Boolean((spDuePart && spDuePart.isLightDay) || (sSnap && (sSnap.isLightDay || sSnap.isOffDay)) || (sSnap && sSnap.checkpoints && sSnap.checkpoints.speaking && sSnap.checkpoints.speaking.mandatoryNew === 0));
      const sAheadBanner = (isDue && sAhead > 0) ? formatAheadDueCompletionBanner('口语', spDuePart, { st }) : null;
      const crossNextHtml = (isDue && sAhead === 0) ? renderCrossModuleNextCtaHtml(data, 'speaking') : '';
      return `
        <div class="empty-state" style="padding:32px 20px;">
          <h3>${isDue ? (sAheadBanner ? sAheadBanner.heading : '🎉 口语今日急需复习已达标！') : (isClinic ? '🩺 暂无发音诊所待纠音项' : '当前词包暂无口语词块')}</h3>
          <p>${isDue
            ? (sAheadBanner
              ? sAheadBanner.desc
              : (sNoNew
                ? `今日口语保底复习已完成${spDuePart.bufferedCount > 0 ? `（另有 ${spDuePart.bufferedCount} 词 L3+ 温和缓冲，可按需选练）` : ''}，可安心返回今日学习！`
                : `今日口语急需复习队列已完成${spDuePart.bufferedCount > 0 ? `（另有 ${spDuePart.bufferedCount} 词 L3+ 温和缓冲，不占新词预算）` : ''}，可一键顺滑续刷今日新词，或切进实战录音室开口练！`))
            : '请选择其他口语数据源，或点击下方一键切换至「开口实战录音室」。'}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
            ${crossNextHtml}
            ${isDue ? renderDueDoneActionsHtml(data, 'speaking') : ''}
            <button type="button" class="btn btn-sm" id="btn-sp-flash-to-studio">🎙️ 进入开口实战录音室</button>
          </div>
        </div>
      `;
    }
    if (st.flashPreviewOpen) {
      return renderSpeakingFlashPreviewHtml(data, st, packLabel);
    }
    if (st.flashSessionDone) {
      const stats = st.flashRoundStats || { fast: 0, fuzzy: 0, forgot: 0, pronWeakCount: 0, total: 0 };
      const uniqueMap = new Map();
      st.flashItems.forEach((it, idx) => {
        const k = String(it && it.w || '').trim().toLowerCase();
        const h = (st.flashHistory && st.flashHistory[idx]) || null;
        if (!uniqueMap.has(k)) uniqueMap.set(k, { item: it, rating: h ? h.rating : 3, retried: Boolean(it._isFlashRetry), usedMic: Boolean(h && h.usedMic) });
        else {
          const prev = uniqueMap.get(k);
          prev.retried = true;
          if (h) {
            prev.finalRating = h.rating;
            if (h.usedMic) prev.usedMic = true;
          }
        }
      });
      const doneRows = Array.from(uniqueMap.values()).map((entry, idx) => {
        const it = entry.item;
        const badgeCls = entry.rating === 1 ? 'is-bad' : (entry.rating === 2 ? 'is-warn' : 'is-ok');
        const badgeTxt = entry.rating === 1
          ? (entry.retried ? '🔁 回炉过关' : '🔴 读偏/卡顿')
          : (entry.rating === 2 ? '🟡 略生硬' : (entry.usedMic ? '🟢 顺口自然 · 🎙️' : '🟢 顺口自然'));
        return `
          <div class="w-chunk-recap-item ${entry.rating === 1 ? 'is-wrong' : 'is-ok'}">
            <span class="wcr-idx">${idx + 1}</span>
            <strong class="wcr-word">${escapeHtml(it.w)}</strong>
            <span class="wcr-mean">${escapeHtml(it.m || '')}</span>
            <div class="wcr-right">
              <button type="button" class="tts-btn wcr-tts" data-sp-flash-speak="${escapeHtml(it.w)}" title="朗读">🔊</button>
              ${!it._isShadowSent ? `<button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(it.w)}" title="查牛津离线词典">📖</button>` : ''}
              ${(!it._isShadowSent && typeof renderVisualLexiconPillHtml === 'function') ? renderVisualLexiconPillHtml(it.w, { allowFamilyFallback: true }) : ''}
              <span class="wcr-badge ${badgeCls}">${badgeTxt}</span>
            </div>
          </div>
        `;
      }).join('');
      const hasNextChunk = !isDue && !isClinic && !isShadowSrc && Array.isArray(st.flashChunks) && st.flashChunkIdx + 1 < st.flashChunks.length;
      const nextPack = (!isDue && !isClinic && !isShadowSrc && !hasNextChunk && st.flashPackId) ? getNextPackForModule(data, 'speaking', st.flashPackId) : null;
      const isDueMet = isDue && (spDuePart.requiredCount === 0 || spDuePart.reviewQuotaMet);
      const sDoneAheadBanner = (isDueMet && sAhead > 0) ? formatAheadDueCompletionBanner('口语', spDuePart, { st }) : null;
      const crossNextHtml = (isDue && sAhead > 0) ? '' : renderCrossModuleNextCtaHtml(data, 'speaking');
      return `
        <div class="trainer-stage sp-flash-done-card" id="sp-flash-done-card">
          <div class="sp-flash-done-head">
            <div>
              <h3 class="wcr-title">${isDueMet ? (sDoneAheadBanner ? sDoneAheadBanner.heading : '🎉 口语今日急需复习已达标！') : `🎉 本组听音跟读快练完成！（${escapeHtml(packLabel)}）`}</h3>
              <div class="wcr-sub">${sDoneAheadBanner && spDuePart.bufferedCount > 0 ? escapeHtml(sDoneAheadBanner.desc) : '听音 → 跟读 → A/B 对听闭环完成 · 可顺手进实战录音室把刚练顺的表达融入完整回答！'}</div>
            </div>
          </div>
          <div class="sp-flash-stat-grid">
            <div class="sp-flash-stat is-fast"><span>🟢 顺口自然</span><strong>${stats.fast}</strong></div>
            <div class="sp-flash-stat is-fuzzy"><span>🟡 略生硬</span><strong>${stats.fuzzy}</strong></div>
            <div class="sp-flash-stat is-forgot"><span>🔴 读偏（已回炉）</span><strong>${stats.forgot}</strong></div>
          </div>
          <div class="w-chunk-recap-list sp-flash-done-list">${doneRows}</div>
          <div class="sp-flash-done-actions">
            ${crossNextHtml}
            ${isDue ? renderDueDoneActionsHtml(data, 'speaking') : ''}
            ${hasNextChunk ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-sp-flash-next-chunk">▶ 下一小块：块 ${st.flashChunkIdx + 2}/${st.flashChunks.length}${_trKbdHint('Enter', { paren: true, space: true })} →</button>` : ''}
            ${!isDue && !isClinic && !isShadowSrc && !hasNextChunk && nextPack ? `<button type="button" class="btn ${crossNextHtml ? '' : 'btn-primary '}btn-sm" id="btn-sp-flash-next-pack">▶ 下一组词包：${escapeHtml(nextPack.tier)} · ${escapeHtml(nextPack.part)}${_trKbdHint('Enter', { paren: true, space: true })} →</button>` : ''}
            <button type="button" class="btn btn-accent-soft btn-sm" id="btn-sp-flash-to-studio">🎙️ 带本组词块进实战录音室开口练</button>
            <button type="button" class="btn btn-sm" id="btn-sp-flash-again">↻ 再练一遍本组</button>
          </div>
        </div>
      `;
    }

    const cur = st.flashItems[st.flashIdx];
    const curKind = cur.k || (String(cur.w || '').includes(' ') ? 'phrase' : 'word');
    const srsRec = (data.srs && data.srs[srsKey('speaking', cur.w)]) || null;
    const curLv = srsRec ? (Number(srsRec.level) || 0) : 0;
    const lvLabel = cur._isShadowSent ? '跟读句' : (cur._isClinicItem ? '发音诊所' : (curLv === 0 ? '新词' : (curLv === 1 ? 'L1 生疏' : (curLv === 2 ? 'L2 模糊' : `L${curLv} 已巩固`))));
    const lvCls = curLv === 1 ? 'is-l1' : (curLv === 2 ? 'is-l2' : (curLv >= 3 ? 'is-solid' : 'is-new'));
    const stats = st.flashRoundStats || { fast: 0, fuzzy: 0, forgot: 0, pronWeakCount: 0, total: 0 };
    const pctProg = st.flashItems.length ? Math.round(((st.flashIdx + 1) / st.flashItems.length) * 100) : 0;
    const phMode = resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics');
    const personalTargets = (phMode === 'focus' && typeof getPersonalPronunciationTargetWords === 'function')
      ? getPersonalPronunciationTargetWords(data)
      : null;
    const quietMode = getSpeakingQuietMode(st);
    const cardKeys = buildSpeakingFlashCardKeys(st, cur);
    const echoKey = cardKeys.wordKey;
    const exEchoKey = cardKeys.exKey;
    const wordEchoRec = (st.flashEchoByKey && st.flashEchoByKey[echoKey]) || null;
    const exEchoRec = (st.flashEchoByKey && st.flashEchoByKey[exEchoKey]) || null;
    const preferredTakeKey = (st._activeFlashEchoKeyByCard && st._activeFlashEchoKeyByCard[cardKeys.cardKey]) || '';
    const activeTakeKey = (preferredTakeKey === exEchoKey && exEchoRec) ? exEchoKey : (wordEchoRec ? echoKey : (exEchoRec ? exEchoKey : echoKey));
    const activeEchoRec = (st.flashEchoByKey && st.flashEchoByKey[activeTakeKey]) || null;
    const eng = getSpeakingEchoEngineSafe();
    const engActiveKey = (eng && typeof eng.getActiveKey === 'function') ? eng.getActiveKey() : '';
    const engIsRec = Boolean(eng && typeof eng.isRecording === 'function' && eng.isRecording());
    const engIsAcq = Boolean(eng && typeof eng.isAcquiring === 'function' && eng.isAcquiring());
    const isWordRecThis = Boolean(engIsRec && engActiveKey === echoKey);
    const isExRecThis = Boolean(engIsRec && engActiveKey === exEchoKey);
    const isAnyRecThis = isWordRecThis || isExRecThis;
    const micUsedOnCard = Boolean(wordEchoRec || exEchoRec || (st._flashMicUsedKeys instanceof Set && (st._flashMicUsedKeys.has(echoKey) || st._flashMicUsedKeys.has(exEchoKey))));
    const autoStopOn = getSpeakingEchoPref(st, 'speakingEchoAutoStop', true);
    const autoAbOn = getSpeakingEchoPref(st, 'speakingEchoAutoAb', true);
    const autoPlayOn = getSpeakingEchoPref(st, 'speakingEchoAutoPlay', false);

    const cnMeaningHtml = cur._isClinicItem
      ? `<div class="sp-flash-clinic-head"><strong>🩺 ${escapeHtml(cur._clinicTitle || cur.w)}</strong>${cur.ipa ? ` <span class="sp-ipa-val">${escapeHtml(cur.ipa)}</span>` : ''}</div><div class="sp-flash-clinic-tip">${escapeHtml(cur.tip || cur.m || '')}</div>`
      : (typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(cur.m || '', 'full', { w: cur.w, word: cur.w, tip: cur.tip, k: curKind, kind: curKind, showCountability: false })
        : escapeHtml(cur.m || ''));
    const usageStripHtml = (st.flashRevealed && !cur._isShadowSent && typeof renderVocabUsageStrip === 'function')
      ? renderVocabUsageStrip(cur.w, cur.m, cur.tip, curKind, false)
      : '';
    const carrier = resolveSpeakingFlashCarrierSentence(cur, data, st);
    const carrierSrcTag = carrier
      ? (carrier.source === 'phrases' ? '短语库例句' : (carrier.source === 'shadow' || carrier.source === 'topic' ? '话题原句' : '口语例句'))
      : '';
    const spLeechHtml = cur._isShadowSent ? '' : renderLeechPillHtml(data, 'speaking', cur.w);

    const hasInlineConnectedHead = Boolean(st.flashRevealed && phMode !== 'clean' && typeof renderConnectedSpeechHtml === 'function');
    const headwordInnerHtml = hasInlineConnectedHead
      ? `<span class="sp-flash-ph-line">${renderConnectedSpeechHtml(cur._markedSent || cur.w, { compact: false, mode: phMode, personalTargets, preserveShadowMarkup: Boolean(cur._markedSent) })}</span>`
      : escapeHtml(cur.w);
    const spFlashCompactIpaHtml = (st.flashRevealed && phMode === 'clean' && !cur._isShadowSent && typeof renderSpeakingInlinePhraseIpaHtml === 'function')
      ? renderSpeakingInlinePhraseIpaHtml(cur.w, { maxWords: 5 })
      : '';
    const spFlashIpaHtml = (st.flashRevealed && phMode !== 'clean' && typeof renderSpeakingIpaChipsHtml === 'function')
      ? renderSpeakingIpaChipsHtml(cur.w, { variant: 'flash', maxCount: phMode === 'focus' ? 3 : 4 })
      : '';
    const spFlashLegendHtml = (st.flashRevealed && phMode !== 'clean' && typeof renderSpeakingPhoneticLegendHtml === 'function')
      ? renderSpeakingPhoneticLegendHtml({ compact: true, includePause: Boolean(cur._isShadowSent) })
      : '';

    const carrierEnHtml = (carrier && carrier.en)
      ? ((phMode !== 'clean' && typeof renderConnectedSpeechHtml === 'function')
        ? renderConnectedSpeechHtml(carrier.en, { compact: false, mode: phMode, personalTargets })
        : escapeHtml(carrier.en))
      : '';

    const echoTargetLabel = cur._isShadowSent
      ? '跟读本句 (4–8s)'
      : (cur._isClinicItem ? '跟读本条 (3–6s)' : '跟读本词 (3–5s)');

    const takeTabsHtml = (wordEchoRec && exEchoRec) ? `
      <span class="sp-echo-take-tabs" role="group" aria-label="切换本词或例句录音">
        <button type="button" class="sp-echo-take-tab${activeTakeKey === echoKey ? ' active' : ''}" data-flash-take-key="${escapeHtml(echoKey)}">本词</button>
        <button type="button" class="sp-echo-take-tab${activeTakeKey === exEchoKey ? ' active' : ''}" data-flash-take-key="${escapeHtml(exEchoKey)}">例句</button>
      </span>
    ` : (activeEchoRec && activeTakeKey === exEchoKey ? '<span class="sp-echo-take-badge">例句跟读</span>' : '');

    const activeResultInnerHtml = activeEchoRec ? renderEchoResultStripHtml(activeEchoRec, {
      echoKey: activeTakeKey,
      compact: true,
      inlineFluencyBadge: true,
      abKbdHint: _trKbdHint('A', { paren: true, space: true }),
      takeTabsHtml,
      abAttr: `id="btn-sp-flash-echo-ab" data-flash-echo-ab="${escapeHtml(activeTakeKey)}"`,
      selfAttr: `id="btn-sp-flash-echo-self" data-flash-echo-self="${escapeHtml(activeTakeKey)}"`
    }) : '';

    const echoBtnInner = isWordRecThis
      ? (engIsAcq ? '⏳ 打开麦克风...' : '<span class="rec-live-dot"></span>⏹ 停止跟读 (0.0s)')
      : `🎙️ ${echoTargetLabel}${_trKbdHint('V', { paren: true, space: true })}`;
    const echoHintText = isAnyRecThis
      ? (engIsAcq ? '正在打开麦克风，请稍候...' : (autoStopOn ? '收音中 · 说完停顿自动停录' : '收音中 · 说完松手或点停止'))
      : (activeEchoRec ? '' : '点按切录或按住开口（松手即停）');

    const echoBarHtml = !quietMode ? `
      <div class="sp-echo-bar${isAnyRecThis ? ' is-recording' : ''}" id="sp-flash-echo-bar" data-echo-key="${escapeHtml(echoKey)}" data-card-key="${escapeHtml(cardKeys.cardKey)}">
        <div class="sp-echo-bar-main">
          <button type="button" class="btn ${isWordRecThis ? (engIsAcq ? 'btn-primary is-acquiring' : 'sp-rec-stop-btn is-recording') : 'btn-primary'} sp-echo-rec-btn" id="btn-sp-flash-echo-rec" data-flash-echo-key="${escapeHtml(echoKey)}">${echoBtnInner}</button>
          <div class="sp-echo-prefs-row" role="group" aria-label="跟读顺手开关">
            <button type="button" class="sp-echo-pref-chip${autoStopOn ? ' active' : ''}" data-sp-echo-pref="speakingEchoAutoStop" aria-pressed="${autoStopOn ? 'true' : 'false'}" title="说完停顿约 0.85 秒后自动停止录音">⚡ 自动停录</button>
            <button type="button" class="sp-echo-pref-chip${autoAbOn ? ' active' : ''}" data-sp-echo-pref="speakingEchoAutoAb" aria-pressed="${autoAbOn ? 'true' : 'false'}" title="录完自动播放原声→自录 A/B 对听">🔁 录完自动A/B</button>
            <button type="button" class="sp-echo-pref-chip${autoPlayOn ? ' active' : ''}" data-sp-echo-pref="speakingEchoAutoPlay" aria-pressed="${autoPlayOn ? 'true' : 'false'}" title="切到下一词时自动播放原声">🔊 切卡自动听音</button>
          </div>
          <span class="sp-echo-bar-hint" id="sp-flash-echo-hint"${echoHintText ? '' : ' hidden'}>${echoHintText}</span>
        </div>
        <div class="sp-echo-meter" id="sp-flash-echo-meter"${isAnyRecThis ? '' : ' hidden'}><div class="sp-echo-meter-fill" id="sp-flash-echo-meter-fill" style="width:4%"></div></div>
        <div class="sp-echo-result-host" id="sp-flash-echo-result-host">${activeResultInnerHtml}</div>
      </div>
    ` : `<div class="sp-quiet-hint">🔇 静音通勤模式 · 仅听原声与例句，随时可切回「🎙️ 开口跟读」</div>`;

    return `
      <div class="trainer-stage sp-flash-stage">
        <div class="rv-progress-wrap">
          <div class="trainer-meta-row">
            <span class="trainer-nav-inline">
              <button type="button" class="btn-xs-nav" id="btn-sp-flash-prev" ${st.flashIdx > 0 ? '' : 'disabled'}>← 上一词</button>
              <span>${hasChunks ? `块 <strong>${st.flashChunkIdx + 1}/${st.flashChunks.length}</strong> · ` : ''}进度 <strong>${st.flashIdx + 1}</strong> / ${st.flashItems.length}</span>
              ${cur._isFlashRetry ? '<span class="kind-pill is-fuzzy-retry">🔁 本块回炉 · 过关即走</span>' : ''}
            </span>
            <span class="trainer-nav-inline sp-flash-live-tally">
              <span>🟢${stats.fast}</span>
              <span>🟡${stats.fuzzy}</span>
              <span>🔴${stats.forgot}</span>
            </span>
          </div>
          <div class="rv-progress-track"><div class="rv-progress-fill" style="width:${pctProg}%"></div></div>
        </div>

        <div class="sp-flash-card ${st.flashRevealed ? 'is-revealed' : 'is-front'}" id="sp-flash-card" ${!st.flashRevealed ? 'role="button" tabindex="0" aria-label="点击揭示英文并朗读"' : ''}>
          <div class="sp-flash-badges">
            ${cur.t ? `<span class="pack-tier-tag t-${escapeHtml(cur.t)}">${escapeHtml(cur.t)}</span>` : ''}
            <span class="kind-pill ${curKind === 'phrase' ? 'k-phrase' : ''}">${curKind === 'sentence' ? '话题跟读句' : (curKind === 'phrase' ? '口语词块' : '口语高频词')}</span>
            ${cur.f ? `<span class="sp-flash-freq-pill">${escapeHtml(cur.f)}</span>` : ''}
            <span class="sp-flash-lv-pill ${lvCls}">${escapeHtml(lvLabel)}</span>
            ${spLeechHtml}
          </div>

          <div class="sp-flash-cn">${cnMeaningHtml}</div>

          ${!st.flashRevealed ? `
            <div class="sp-flash-audio-cue">
              <button type="button" class="btn btn-sm" id="btn-sp-flash-front-play" title="先听原声再开口回忆">🔊 听原声${_trKbdHint('R', { paren: true, space: true })}</button>
              <button type="button" class="btn btn-sm" id="btn-sp-flash-front-slow" title="0.85x 慢速清晰听音">🐢 0.85x 慢听${_trKbdHint('S', { paren: true, space: true })}</button>
            </div>
            <div class="sp-flash-cue">🗣️ 先听原声并开口说出表达，再<span class="kbd-hint">按 <span class="kbd-key">Space</span> 或</span>点击揭示核对</div>
            ${echoBarHtml}
            <div class="sp-flash-reveal-wrap">
              <button type="button" class="btn btn-primary sp-flash-reveal-btn" id="btn-sp-flash-reveal">👁 揭示并朗读${_trKbdHint('Space', { paren: true, space: true })}</button>
            </div>
          ` : `
            <div class="sp-flash-en-wrap">
              <div class="sp-flash-en-head">
                <div class="sp-flash-en">${headwordInnerHtml}</div>
                ${spFlashCompactIpaHtml}
              </div>
              ${spFlashIpaHtml}
              <div class="sp-flash-en-tools">
                <button type="button" class="btn btn-sm" id="btn-sp-flash-replay">🔊 听原声${_trKbdHint('R', { paren: true, space: true })}</button>
                <button type="button" class="btn btn-sm" id="btn-sp-flash-slow" title="0.85x 慢速听音模仿">🐢 0.85x 慢听${_trKbdHint('S', { paren: true, space: true })}</button>
                ${!cur._isShadowSent ? `<button type="button" class="dict-inline-btn sp-flash-dict-btn" data-open-dict data-dict-query="${escapeHtml(cur.w)}" title="查牛津离线词典">📖 查词</button>` : ''}
                ${(!cur._isShadowSent && typeof renderVisualLexiconPillHtml === 'function') ? renderVisualLexiconPillHtml(cur.w, { allowFamilyFallback: true }) : ''}
              </div>
            </div>
            ${echoBarHtml}
            ${(cur.tip || carrier || usageStripHtml) ? `
              <div class="sp-flash-details">
                ${(cur.tip && !cur._isClinicItem) ? `<div class="sp-flash-tip">💬 <strong>${cur._isShadowSent ? '参考中文：' : '口语场景：'}</strong>${formatRich(cur.tip)}</div>` : ''}
                ${carrier ? `
                  <div class="sp-flash-ex">
                    <div class="sp-flash-ex-en">
                      <span class="kind-pill sp-carrier-tag">${escapeHtml(carrierSrcTag)}</span>
                      <span>${carrierEnHtml}</span>
                      <button type="button" class="tts-btn" data-speak-sentence="${escapeHtml(carrier.en)}" title="原速朗读例句">🔊</button>
                      <button type="button" class="tts-btn" data-speak-slow="${escapeHtml(carrier.en)}" title="0.85x 慢听例句">🐢</button>
                      ${!quietMode ? `<button type="button" class="sp-sent-echo-btn sp-flash-ex-echo-btn${isExRecThis ? ' is-recording' : ''}${exEchoRec ? ' has-take has-echo' : ''}" id="btn-sp-flash-ex-echo" data-flash-ex-echo-key="${escapeHtml(exEchoKey)}" data-flash-ex-text="${escapeHtml(carrier.en)}" title="跟读完整例句 (8–10s) 并 A/B 对听">${isExRecThis ? '⏹ 停止' : (exEchoRec ? '🎙️ 重录例句' : '🎙️ 跟读例句')}</button>` : ''}
                    </div>
                    ${carrier.cn ? `<div class="sp-flash-ex-cn">${escapeHtml(carrier.cn)}</div>` : ''}
                  </div>
                ` : ''}
                ${usageStripHtml}
              </div>
            ` : ''}
          `}
        </div>

        ${st.flashRevealed ? (() => {
          const recRating = (activeEchoRec && activeEchoRec.assess && activeEchoRec.assess.ok)
            ? Number(activeEchoRec.assess.suggestedRating) || 0
            : 0;
          const recBadge = r => (recRating === r ? '<span class="sfr-rec-badge">推荐</span>' : '');
          return `
          <div class="sp-flash-actions" role="group" aria-label="口语发音流畅度自评">
            <button type="button" class="sp-flash-rate-btn is-l1${recRating === 1 ? ' is-ai-recommended' : ''}" id="btn-sp-flash-rate-1" data-sp-flash-rate="1">
              <span class="sfr-key">1${recBadge(1)}</span>
              <span class="sfr-main">🔴 读偏/卡顿</span>
              <span class="sfr-sub">${cur._isFlashRetry ? '记 L1 推进' : '降 L1 · 本块末尾回炉'}</span>
            </button>
            <button type="button" class="sp-flash-rate-btn is-l2${recRating === 2 ? ' is-ai-recommended' : ''}" id="btn-sp-flash-rate-2" data-sp-flash-rate="2">
              <span class="sfr-key">2${recBadge(2)}</span>
              <span class="sfr-main">🟡 略生硬</span>
              <span class="sfr-sub">记 L2 · 标记发音待打磨</span>
            </button>
            <button type="button" class="sp-flash-rate-btn is-l3${recRating === 3 ? ' is-ai-recommended' : ''}" id="btn-sp-flash-rate-3" data-sp-flash-rate="3">
              <span class="sfr-key">3 · Enter${recBadge(3)}</span>
              <span class="sfr-main">🟢 顺口自然</span>
              <span class="sfr-sub">${micUsedOnCard ? '进阶艾宾浩斯 · 已记开口' : '自动进阶艾宾浩斯'}</span>
            </button>
          </div>
          ${spFlashLegendHtml}
          `;
        })() : ''}
      </div>
    `;
  }

  function renderSpeakingFlashTrack(data, modPacks, cp, cpPartId) {
    const st = trainerState.speaking;
    if (st._flashBootRestored || st._flashNeedsInit || (!st.flashItems.length && !st.flashSessionDone && !st.flashFullPool.length)) {
      initSpeakingFlashQueue(data, { fromBoot: Boolean(st._flashBootRestored), preservePreview: true });
    }
    if (st.flashSource === 'due') ensureDueQueueFresh(data, 'speaking');
    const spDuePart = getSafeDailyReviewPartition(data, 'speaking');
    const clinicPool = buildSpeakingClinicFlashPool(data);
    const shadowPool = buildSpeakingShadowFlashPool(data, st);
    const isDue = st.flashSource === 'due';
    const isClinic = st.flashSource === 'clinic';
    const isShadowSrc = st.flashSource === 'shadow';
    const isPack = !isDue && !isClinic && !isShadowSrc;
    const hasChunks = Array.isArray(st.flashChunks) && st.flashChunks.length > 1;
    const quietMode = getSpeakingQuietMode(st);
    const phMode = resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics');

    const sourceBarHtml = `
      <div class="trainer-source-bar">
        <select class="filter-select" id="sp-flash-source-sel">
          <option value="pack" ${isPack ? 'selected' : ''}>口语分级词包（全部 ${modPacks.length} 词包）</option>
          <option value="due" ${isDue ? 'selected' : ''}>口语待复习队列（急需 ${spDuePart.requiredCount} 词${spDuePart.bufferedCount > 0 ? ` / 共 ${spDuePart.totalDue}` : ''}）</option>
          ${shadowPool.length ? `<option value="shadow" ${isShadowSrc ? 'selected' : ''}>🎯 当前话题跟读句（${shadowPool.length} 句）</option>` : ''}
          ${clinicPool.length ? `<option value="clinic" ${isClinic ? 'selected' : ''}>🩺 个人发音诊所（${clinicPool.length} 项）</option>` : ''}
        </select>
        ${isPack && modPacks.length ? `
          <select class="filter-select" id="sp-flash-pack-sel">
            ${packOptsHtml(modPacks, st.flashPackId, cpPartId)}
          </select>
        ` : ''}
        <button type="button" class="mode-pill${quietMode ? ' active' : ''}" id="btn-sp-flash-quiet" aria-pressed="${quietMode ? 'true' : 'false'}" title="静音通勤模式：隐藏跟读录音键，保留听原声与例句">${quietMode ? '🔇 静音通勤: 开' : '🎙️ 开口跟读'}</button>
        ${renderSpeakingPhoneticsModeBarLocal(phMode, { compact: true })}
        <button type="button" class="btn btn-sm" id="btn-sp-flash-shuffle">🎲 洗牌本块</button>
        ${(isPack || isDue) && st.flashItems.length ? `<button type="button" class="btn btn-sm ${st.flashPreviewOpen ? 'btn-primary' : ''}" id="btn-sp-flash-preview-toggle">${st.flashPreviewOpen ? ((st.flashIdx > 0 || (st.flashRoundStats && st.flashRoundStats.total > 0)) ? '← 返回快刷' : '▶ 进入快刷') : `👀 预热词表 (${st.flashItems.length})`}</button>` : ''}
      </div>
    `;

    const curFlashSz = normalizeSpeakingFlashChunkSize(st.flashChunkSize);
    const packChunkBarHtml = isPack && (hasChunks || st.flashFullPool.length > 5) ? `
      <div class="w-chunk-bar sp-flash-chunk-bar" id="sp-flash-chunk-bar" role="region" aria-label="口语快刷分小块切换">
        <div class="w-chunk-size-group" role="group" aria-label="每块词数">
          <span class="w-chunk-size-lbl">每块：</span>
          ${[{ v: 5, l: '5' }, { v: 8, l: '8' }, { v: 10, l: '10' }, { v: 0, l: '整组' }].map(o => `<button type="button" class="w-chunk-size-btn ${curFlashSz === o.v ? 'active' : ''}" data-sp-flash-size="${o.v}">${o.l}</button>`).join('')}
        </div>
        ${hasChunks ? `
          <div class="w-chunk-pills" role="tablist" aria-label="口语快刷小块列表">
            ${st.flashChunks.map((ch, ci) => {
              const prog = getSpeakingChunkProgress(ch, data.srs || {});
              const rStr = formatChunkRangeLabel(st.flashChunks, ci);
              const isAct = ci === st.flashChunkIdx;
              return `<button type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" class="w-chunk-pill ${isAct ? 'active' : ''} ${prog.isCleared ? 'is-done' : ''}" data-sp-flash-chunk="${ci}">${prog.isCleared ? '<span class="wcp-check" aria-hidden="true">✓</span>' : ''}<span class="wcp-name">块${ci + 1} (${escapeHtml(rStr)})</span><span class="wcp-prog">· ${prog.consolidatedCount}/${prog.total}</span></button>`;
            }).join('')}
          </div>
        ` : `<span style="font-size:11.5px;color:var(--ink-faint);">本组共 ${st.flashFullPool.length} 词</span>`}
      </div>
    ` : '';

    const topBarHtml = sourceBarHtml + (isDue ? renderDueSoftCapBarHtml(data, 'speaking', st) : packChunkBarHtml);
    const stageHtml = renderSpeakingFlashStageHtml(data, modPacks);

    const kbdTips = `
      <span><span class="kbd-key">Enter</span>预热页开始快刷 / 揭示后顺口自然</span>
      <span><span class="kbd-key">Space</span>揭示并朗读 / 重播原音</span>
      <span><span class="kbd-key">R</span>原速 · <span class="kbd-key">S</span>0.85x慢听</span>
      <span><span class="kbd-key">V/M</span>跟读录停 · <span class="kbd-key">A</span>A/B对听</span>
      <span><span class="kbd-key">1/2/3</span>自评 · <span class="kbd-key">←</span>上一词</span>
    `;

    return `
      <div class="trainer-shell sp-flash-shell">
        ${renderTrainerCompactHead(data, 'speaking', cp, {
          title: '🗣️ 口语训练',
          modeTabsHtml: renderSpeakingTrackSwitcherHtml(st),
          kbdTips
        })}
        ${topBarHtml}
        <div id="trainer-stage-host" data-trainer-mod="speaking" data-trainer-track="flash">${stageHtml}</div>
      </div>
    `;
  }

  function bindSpeakingTrackSwitcher(container, data) {
    const st = trainerState.speaking;
    onClickId('btn-sp-mode-flash', () => {
      if (st.mode === 'flash') return;
      if (st.isRecording) { showToast('录音进行中，请先停止后再切到听音跟读'); return; }
      if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
      cancelSpeakingEchoSafe(true);
      cleanupSpeakingResources({ keepUsedPhrases: true });
      st.mode = 'flash';
      if (!st.flashItems.length && !st.flashSessionDone) {
        initSpeakingFlashQueue(
          getMergedData(),
          st._flashBootRestored ? { fromBoot: true, preservePreview: true } : undefined
        );
      }
      renderAll();
    });
    onClickId('btn-sp-mode-studio', () => {
      if (st.mode === 'studio') return;
      cancelTts();
      cancelSpeakingEchoSafe(true);
      st.mode = 'studio';
      renderAll();
    });
  }

  function bindSpeakingFlashStage(host, data) {
    const st = trainerState.speaking;
    triggerSpeakingPhrasesHydration();
    bindDueSoftCapControls(host, data, 'speaking');
    bindCrossModuleNextBtn(host);
    bindTrainerSpeakBtns(host);

    // 0.85x slow sentence buttons inside carrier example
    host.querySelectorAll('[data-speak-slow]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const t = btn.dataset.speakSlow || '';
        if (t && typeof speakText === 'function') speakText(t, { rate: 0.85 });
      });
    });

    // Preview panel interactions (preserve .tp-grid scrollTop across peek/mask re-renders)
    const flashGrid = host && typeof host.querySelector === 'function' ? host.querySelector('#sp-flash-preview-panel .tp-grid') : null;
    if (flashGrid && st._flashPreviewScrollTop > 0) flashGrid.scrollTop = st._flashPreviewScrollTop;
    onClickId('btn-sp-flash-toggle-en', () => {
      st._flashPreviewScrollTop = flashGrid ? flashGrid.scrollTop : 0;
      st.flashPreviewHideEn = !(st.flashPreviewHideEn !== false);
      st._flashPeekSet = new Set();
      renderTrainerStageOnly('speaking');
    });
    onClickId('btn-sp-flash-preview-exit', () => {
      if (st.flashIdx > 0 || (st.flashRoundStats && st.flashRoundStats.total > 0)) {
        st.flashPreviewOpen = false;
        st._flashPreviewScrollTop = 0;
        renderTrainerStageOnly('speaking');
      } else {
        performTrainerExit('speaking');
      }
    });
    const startFlash = () => {
      st.flashPreviewOpen = false;
      st._flashPreviewScrollTop = 0;
      if (getSpeakingEchoPref(st, 'speakingEchoAutoPlay', false)) {
        const firstIt = st.flashItems && st.flashItems[st.flashIdx];
        if (firstIt && firstIt.w) speakSpeakingFlashWord(firstIt.w, 1.0);
      }
      renderTrainerStageOnly('speaking');
    };
    onClickId('btn-sp-flash-start', startFlash);
    onClickId('btn-sp-flash-start-foot', startFlash);
    host.querySelectorAll('[data-sp-flash-peek]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.spFlashPeek);
        if (isNaN(idx)) return;
        st._flashPreviewScrollTop = flashGrid ? flashGrid.scrollTop : 0;
        if (!(st._flashPeekSet instanceof Set)) st._flashPeekSet = new Set();
        if (st._flashPeekSet.has(idx)) st._flashPeekSet.delete(idx);
        else {
          st._flashPeekSet.add(idx);
          const item = st.flashItems[idx];
          if (item && item.w) speakSpeakingFlashWord(item.w, 1.0);
        }
        renderTrainerStageOnly('speaking');
      });
    });
    host.querySelectorAll('[data-sp-flash-speak]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const w = btn.dataset.spFlashSpeak || '';
        if (w) {
          speakSpeakingFlashWord(w, 1.0);
          const cardEl = btn.closest('.tp-item, .w-chunk-recap-item');
          if (cardEl) pulseSpeakingCard(cardEl, host);
        }
      });
    });
    host.querySelectorAll('.tp-item[data-sp-flash-card-w]').forEach(cardEl => {
      cardEl.addEventListener('click', e => {
        if (e.target.closest('button, a, [data-open-dict], [data-open-visual-lex], [data-speak-word], [data-sp-flash-peek], [data-sp-flash-speak]')) return;
        if (cardEl.hasAttribute('data-tp-en-hidden')) return;
        const w = cardEl.dataset.spFlashCardW || '';
        if (w) { speakSpeakingFlashWord(w, 1.0); pulseSpeakingCard(cardEl, host); }
      });
    });

    // Active card interactions
    const cardBox = byId('sp-flash-card');
    if (cardBox && !st.flashRevealed) {
      cardBox.addEventListener('click', e => {
        if (e.target && e.target.closest('button, a, .sp-echo-bar, [data-open-dict], [data-open-visual-lex], [data-phon-tip]')) return;
        revealSpeakingFlashCard();
      });
    }
    onClickId('btn-sp-flash-front-play', e => {
      if (e && e.stopPropagation) e.stopPropagation();
      const cur = st.flashItems && st.flashItems[st.flashIdx];
      if (cur) speakSpeakingFlashWord(cur.w, 1.0);
    });
    onClickId('btn-sp-flash-front-slow', e => {
      if (e && e.stopPropagation) e.stopPropagation();
      const cur = st.flashItems && st.flashItems[st.flashIdx];
      if (cur) speakSpeakingFlashWord(cur.w, 0.85);
    });
    onClickId('btn-sp-flash-reveal', revealSpeakingFlashCard);
    onClickId('btn-sp-flash-replay', () => {
      const cur = st.flashItems && st.flashItems[st.flashIdx];
      if (cur) speakSpeakingFlashWord(cur.w, 1.0);
    });
    onClickId('btn-sp-flash-slow', () => {
      const cur = st.flashItems && st.flashItems[st.flashIdx];
      if (cur) speakSpeakingFlashWord(cur.w, 0.85);
    });

    // Echo Audio-First Micro-Recorder, Push-to-Talk, Silence Auto-Stop & In-Place A/B Compare
    const curItem = st.flashItems && st.flashItems[st.flashIdx];
    const cardKeys = curItem ? buildSpeakingFlashCardKeys(st, curItem) : null;
    const echoWordLabel = curItem
      ? (curItem._isShadowSent ? '跟读本句 (4–8s)' : (curItem._isClinicItem ? '跟读本条 (3–6s)' : '跟读本词 (3–5s)'))
      : '跟读本词 (3–5s)';

    const setFlashMeterUi = (visible, pct) => {
      const meterEl = byId('sp-flash-echo-meter');
      const fillEl = byId('sp-flash-echo-meter-fill');
      if (meterEl) meterEl.hidden = !visible;
      if (fillEl) fillEl.style.width = `${Math.min(100, Math.max(4, Math.round(Number(pct) || 4)))}%`;
    };

    const resetFlashEchoIdleButtons = () => {
      const barEl = byId('sp-flash-echo-bar');
      if (barEl) barEl.classList.remove('is-recording', 'is-stage-native', 'is-stage-self');
      setFlashMeterUi(false, 4);
      const wordBtn = byId('btn-sp-flash-echo-rec');
      if (wordBtn) {
        wordBtn.classList.remove('sp-rec-stop-btn', 'is-recording', 'is-acquiring');
        wordBtn.classList.add('btn-primary');
        wordBtn.removeAttribute('aria-busy');
        wordBtn.innerHTML = `🎙️ ${echoWordLabel}${_trKbdHint('V', { paren: true, space: true })}`;
      }
      const exBtn = byId('btn-sp-flash-ex-echo');
      if (exBtn && cardKeys) {
        exBtn.classList.remove('is-recording', 'is-acquiring');
        exBtn.removeAttribute('aria-busy');
        const hasEx = Boolean(st.flashEchoByKey && st.flashEchoByKey[cardKeys.exKey]);
        exBtn.classList.toggle('has-take', hasEx);
        exBtn.classList.toggle('has-echo', hasEx);
        exBtn.textContent = hasEx ? '🎙️ 重录例句' : '🎙️ 跟读例句';
      }
    };

    const triggerFlashAbForKey = (targetKey, abOpts) => {
      if (!curItem || !cardKeys || !targetKey) return false;
      const eng = getSpeakingEchoEngineSafe();
      const recObj = st.flashEchoByKey && st.flashEchoByKey[targetKey];
      if (!eng || !recObj || !recObj.blob || typeof eng.playAbEcho !== 'function') return false;
      const isAuto = Boolean(abOpts && abOpts.auto);
      if (!isAuto) {
        recObj._autoAbBlocked = false;
        const hintEl = byId('sp-flash-echo-hint');
        if (hintEl) { hintEl.hidden = true; hintEl.textContent = ''; }
      }
      clearPendingSpeakingAutoAb();
      const spokenTarget = typeof formatPhraseForTts === 'function'
        ? (formatPhraseForTts(recObj.text || curItem.w) || (recObj.text || curItem.w))
        : (recObj.text || curItem.w);
      const abIdleHtml = `🔁 原声→自录 A/B${_trKbdHint('A', { paren: true, space: true })}`;
      eng.playAbEcho({
        key: targetKey,
        text: spokenTarget,
        refBlob: recObj.refBlob || null,
        userBlob: recObj.blob,
        userTrimmedBlob: recObj.trimmedBlob || null,
        rate: 1.0,
        gapMs: 280,
        onStage: stage => {
          const barEl = byId('sp-flash-echo-bar');
          if (barEl) {
            barEl.classList.toggle('is-stage-native', stage === 'native');
            barEl.classList.toggle('is-stage-self', stage === 'self');
          }
          const b = byId('btn-sp-flash-echo-ab');
          if (!b) return;
          b.classList.toggle('is-playing', stage !== 'idle');
          if (stage === 'native') b.textContent = '🔊 原声中...';
          else if (stage === 'self') b.textContent = '🎙️ 自录中...';
          else b.innerHTML = abIdleHtml;
        },
        onEnd: info => {
          const r = info && info.reason;
          const isAutoplayBlocked = r === 'play-blocked' || r === 'NotAllowedError' || r === 'AbortError';
          if (isAuto && info && info.ok === false && isAutoplayBlocked) {
            recObj._autoAbBlocked = true;
            const hint = byId('sp-flash-echo-hint');
            if (hint) {
              hint.hidden = false;
              hint.textContent = '已录好 · 点下方「原声→自录 A/B」播放对比';
            }
          }
        }
      });
      return true;
    };

    const blurOnPointerClick = (el, ev) => {
      if (el && ev && ev.detail > 0 && typeof el.blur === 'function') {
        try { el.blur(); } catch (e) {}
      }
    };

    const bindFlashEchoResultHost = scope => {
      if (!scope || !curItem || !cardKeys) return;
      const abBtn = scope.querySelector ? scope.querySelector('[data-flash-echo-ab]') : byId('btn-sp-flash-echo-ab');
      if (abBtn && !abBtn.dataset.feBound) {
        abBtn.dataset.feBound = '1';
        abBtn.addEventListener('click', e => {
          e.stopPropagation();
          blurOnPointerClick(abBtn, e);
          triggerFlashAbForKey(abBtn.dataset.flashEchoAb || '');
        });
      }
      const selfBtn = scope.querySelector ? scope.querySelector('[data-flash-echo-self]') : byId('btn-sp-flash-echo-self');
      if (selfBtn && !selfBtn.dataset.feBound) {
        selfBtn.dataset.feBound = '1';
        selfBtn.addEventListener('click', e => {
          e.stopPropagation();
          blurOnPointerClick(selfBtn, e);
          const eng = getSpeakingEchoEngineSafe();
          const k = selfBtn.dataset.flashEchoSelf || '';
          const recObj = st.flashEchoByKey && st.flashEchoByKey[k];
          if (eng && recObj && recObj.blob && typeof eng.playUserBlob === 'function') {
            recObj._autoAbBlocked = false;
            const hintEl = byId('sp-flash-echo-hint');
            if (hintEl) { hintEl.hidden = true; hintEl.textContent = ''; }
            clearPendingSpeakingAutoAb();
            eng.playUserBlob(recObj.trimmedBlob || recObj.blob, { key: k });
          }
        });
      }
      if (scope.querySelectorAll) {
        scope.querySelectorAll('[data-flash-take-key]').forEach(tabBtn => {
          if (tabBtn.dataset.feBound) return;
          tabBtn.dataset.feBound = '1';
          tabBtn.addEventListener('click', e => {
            e.stopPropagation();
            blurOnPointerClick(tabBtn, e);
            const nextKey = tabBtn.dataset.flashTakeKey || '';
            if (!nextKey || !st.flashEchoByKey || !st.flashEchoByKey[nextKey]) return;
            if (!st._activeFlashEchoKeyByCard || typeof st._activeFlashEchoKeyByCard !== 'object') st._activeFlashEchoKeyByCard = {};
            st._activeFlashEchoKeyByCard[cardKeys.cardKey] = nextKey;
            refreshFlashEchoResultInPlace(nextKey);
          });
        });
      }
    };

    const refreshFlashEchoResultInPlace = activeKeyOpt => {
      if (!curItem || !cardKeys || !isSpeakingFlashCardStillActive(st, cardKeys.cardKey)) return false;
      const resultHost = byId('sp-flash-echo-result-host');
      if (!resultHost) return false;
      const wordRec = (st.flashEchoByKey && st.flashEchoByKey[cardKeys.wordKey]) || null;
      const exRec = (st.flashEchoByKey && st.flashEchoByKey[cardKeys.exKey]) || null;
      const prefKey = activeKeyOpt || (st._activeFlashEchoKeyByCard && st._activeFlashEchoKeyByCard[cardKeys.cardKey]) || '';
      const activeKey = (prefKey === cardKeys.exKey && exRec) ? cardKeys.exKey : (wordRec ? cardKeys.wordKey : (exRec ? cardKeys.exKey : cardKeys.wordKey));
      const activeRec = (st.flashEchoByKey && st.flashEchoByKey[activeKey]) || null;
      const takeTabsHtml = (wordRec && exRec) ? `
        <span class="sp-echo-take-tabs" role="group" aria-label="切换本词或例句录音">
          <button type="button" class="sp-echo-take-tab${activeKey === cardKeys.wordKey ? ' active' : ''}" data-flash-take-key="${escapeHtml(cardKeys.wordKey)}">本词</button>
          <button type="button" class="sp-echo-take-tab${activeKey === cardKeys.exKey ? ' active' : ''}" data-flash-take-key="${escapeHtml(cardKeys.exKey)}">例句</button>
        </span>
      ` : (activeRec && activeKey === cardKeys.exKey ? '<span class="sp-echo-take-badge">例句跟读</span>' : '');
      resultHost.innerHTML = activeRec ? renderEchoResultStripHtml(activeRec, {
        echoKey: activeKey,
        compact: true,
        inlineFluencyBadge: true,
        abKbdHint: _trKbdHint('A', { paren: true, space: true }),
        takeTabsHtml,
        abAttr: `id="btn-sp-flash-echo-ab" data-flash-echo-ab="${escapeHtml(activeKey)}"`,
        selfAttr: `id="btn-sp-flash-echo-self" data-flash-echo-self="${escapeHtml(activeKey)}"`
      }) : '';
      bindFlashEchoResultHost(resultHost);
      const hint = byId('sp-flash-echo-hint');
      if (hint) {
        if (activeRec && activeRec._autoAbBlocked) {
          hint.textContent = '已录好 · 点下方「原声→自录 A/B」播放对比';
          hint.hidden = false;
        } else if (activeRec) {
          hint.textContent = '';
          hint.hidden = true;
        } else {
          hint.textContent = '点按切录或按住开口（松手即停）';
          hint.hidden = false;
        }
      }
      const rate3Sub = byId('btn-sp-flash-rate-3') && byId('btn-sp-flash-rate-3').querySelector ? byId('btn-sp-flash-rate-3').querySelector('.sfr-sub') : null;
      if (rate3Sub && activeRec && activeRec.hasSpeech !== false) rate3Sub.textContent = '进阶艾宾浩斯 · 已记开口';
      // Sync soft-recommendation highlight & subtle "推荐" badge on rating 1/2/3 buttons in-place
      const recRating = (activeRec && activeRec.assess && activeRec.assess.ok)
        ? Number(activeRec.assess.suggestedRating) || 0
        : 0;
      [1, 2, 3].forEach(r => {
        const rb = byId(`btn-sp-flash-rate-${r}`);
        if (!rb) return;
        const isRec = recRating === r;
        rb.classList.toggle('is-ai-recommended', isRec);
        const keySpan = rb.querySelector ? rb.querySelector('.sfr-key') : null;
        if (keySpan) {
          const existingBadge = keySpan.querySelector ? keySpan.querySelector('.sfr-rec-badge') : null;
          if (isRec && !existingBadge && typeof document !== 'undefined') {
            const b = document.createElement('span');
            b.className = 'sfr-rec-badge';
            b.textContent = '推荐';
            keySpan.appendChild(b);
          } else if (!isRec && existingBadge) {
            existingBadge.remove();
          }
        }
      });
      return true;
    };

    bindFlashEchoResultHost(byId('sp-flash-echo-result-host'));

    // Toggle chips for Echo preferences (pure local-only uiMemory, zero sync impact)
    host.querySelectorAll('[data-sp-echo-pref]').forEach(chip => {
      chip.addEventListener('click', e => {
        e.stopPropagation();
        blurOnPointerClick(chip, e);
        const prefKey = chip.dataset.spEchoPref || '';
        if (!prefKey) return;
        const defVal = prefKey !== 'speakingEchoAutoPlay';
        const nextVal = !getSpeakingEchoPref(st, prefKey, defVal);
        setSpeakingEchoPref(st, prefKey, nextVal);
        chip.classList.toggle('active', nextVal);
        chip.setAttribute('aria-pressed', nextVal ? 'true' : 'false');
      });
    });

    const startOrStopFlashEcho = (kind, overrideText, recHooks) => {
      if (!curItem || !cardKeys) return;
      const isExample = kind === 'example';
      const targetKey = isExample ? cardKeys.exKey : cardKeys.wordKey;
      const targetText = isExample ? String(overrideText || '').trim() : curItem.w;
      if (!targetText) return;
      const eng = getSpeakingEchoEngineSafe();
      if (!eng || typeof eng.startRecord !== 'function') {
        showToast('当前环境麦克风不可用，已切换为听音跟读');
        return;
      }
      // Guard accidental double-click while getUserMedia() is still initializing!
      if (typeof eng.isAcquiring === 'function' && eng.isAcquiring() && typeof eng.getActiveKey === 'function' && eng.getActiveKey() === targetKey) {
        return;
      }
      if (typeof eng.isRecording === 'function' && eng.isRecording()) {
        const wasSame = typeof eng.getActiveKey === 'function' && eng.getActiveKey() === targetKey;
        if (wasSame) {
          eng.stopRecord();
          return;
        }
        // Switching target (word <-> example) mid-recording: abort old take & reset sibling button cleanly!
        if (typeof eng.abortRecord === 'function') eng.abortRecord();
        else eng.stopRecord();
        resetFlashEchoIdleButtons();
      }
      clearPendingSpeakingAutoAb();

      // Pre-warm trimmed native reference WAV & rhythm bars while the user is speaking!
      if (typeof loadRefRhythmBarsForText === 'function') {
        try {
          const accPre = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
          const spokenPre = typeof formatPhraseForTts === 'function' ? (formatPhraseForTts(targetText) || targetText) : targetText;
          loadRefRhythmBarsForText(spokenPre, accPre);
        } catch (e) {}
      }

      const expectedCardKey = cardKeys.cardKey;
      const autoStopOn = getSpeakingEchoPref(st, 'speakingEchoAutoStop', true);
      const maxSec = isExample ? 10 : (curItem._isShadowSent ? 9 : 5);
      const silenceStopMs = isExample ? 1050 : (curItem._isShadowSent ? 1000 : 850);

      eng.startRecord({
        key: targetKey,
        maxSec,
        autoStopOnSilence: autoStopOn,
        silenceStopMs,
        onAbort: () => {
          if (isSpeakingFlashCardStillActive(st, expectedCardKey)) resetFlashEchoIdleButtons();
        },
        onAcquiring: () => {
          if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
          const barEl = byId('sp-flash-echo-bar');
          if (barEl) barEl.classList.add('is-recording');
          if (isExample) {
            const exBtn = byId('btn-sp-flash-ex-echo');
            if (exBtn) {
              exBtn.classList.add('is-acquiring');
              exBtn.setAttribute('aria-busy', 'true');
              exBtn.textContent = '⏳ 麦克风...';
            }
          } else {
            const btn = byId('btn-sp-flash-echo-rec');
            if (btn) {
              btn.classList.add('is-acquiring');
              btn.setAttribute('aria-busy', 'true');
              btn.innerHTML = '⏳ 打开麦克风...';
            }
          }
          const hint = byId('sp-flash-echo-hint');
          if (hint) { hint.hidden = false; hint.textContent = '正在打开麦克风，请稍候...'; }
        },
        onReady: () => {
          if (recHooks && typeof recHooks.onReady === 'function') {
            try { recHooks.onReady(); } catch (e) {}
          }
          if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
          const barEl = byId('sp-flash-echo-bar');
          if (barEl) barEl.classList.add('is-recording');
          setFlashMeterUi(true, 6);
          if (isExample) {
            const exBtn = byId('btn-sp-flash-ex-echo');
            if (exBtn) {
              exBtn.classList.remove('is-acquiring');
              exBtn.classList.add('is-recording');
              exBtn.removeAttribute('aria-busy');
              exBtn.textContent = '⏹ 0.0s';
            }
          } else {
            const btn = byId('btn-sp-flash-echo-rec');
            if (btn) {
              btn.classList.remove('btn-primary', 'is-acquiring');
              btn.classList.add('sp-rec-stop-btn', 'is-recording');
              btn.removeAttribute('aria-busy');
              btn.innerHTML = '<span class="rec-live-dot"></span>⏹ 停止跟读 (0.0s)';
            }
          }
          const hint = byId('sp-flash-echo-hint');
          if (hint) {
            hint.hidden = false;
            hint.textContent = isExample
              ? (autoStopOn ? '正在录例句 · 说完停顿自动停录' : '正在录例句 · 说完点停止')
              : (autoStopOn ? '收音中 · 说完停顿自动停录' : '收音中 · 说完松手或点停止');
          }
        },
        onTick: tick => {
          if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
          const info = extractEchoTickInfo(tick);
          setFlashMeterUi(true, info.levelPct);
          if (isExample) {
            const exBtn = byId('btn-sp-flash-ex-echo');
            if (exBtn) exBtn.textContent = `⏹ ${info.displaySec}s`;
          } else {
            const btn = byId('btn-sp-flash-echo-rec');
            if (btn) btn.innerHTML = `<span class="rec-live-dot"></span>⏹ 停止跟读 (${info.displaySec}s)`;
          }
          if (info.spoken && autoStopOn) {
            const hint = byId('sp-flash-echo-hint');
            if (hint) hint.textContent = '检测到人声 · 说完停顿自动停录';
          }
        },
        onStop: res => {
          // Guard against card-switch / rating race: NEVER reveal or mutate a different card!
          if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
          resetFlashEchoIdleButtons();
          // Blur record button when take ends so keyboard `Enter` (`3 · Enter`) immediately advances instead of re-recording
          const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
          if (activeEl && (activeEl.id === 'btn-sp-flash-echo-rec' || activeEl.id === 'btn-sp-flash-ex-echo') && typeof activeEl.blur === 'function') {
            try { activeEl.blur(); } catch (e) {}
          }
          if (!res || !res.blob) {
            const hint = byId('sp-flash-echo-hint');
            if (hint) hint.textContent = '未录到音频，点击按钮重录';
            return;
          }
          if (!st.flashEchoByKey || typeof st.flashEchoByKey !== 'object') st.flashEchoByKey = {};
          if (!st._activeFlashEchoKeyByCard || typeof st._activeFlashEchoKeyByCard !== 'object') st._activeFlashEchoKeyByCard = {};
          if (!(st._flashMicUsedKeys instanceof Set)) st._flashMicUsedKeys = new Set();
          if (!(st._flashOralCreditedKeys instanceof Set)) st._flashOralCreditedKeys = new Set();
          const recObj = {
            blob: res.blob,
            trimmedBlob: res.trimmedBlob || null,
            durationSec: res.durationSec || 0,
            rawDurationSec: res.rawDurationSec || res.durationSec || 0,
            activeSpeechSec: res.activeSpeechSec || 0,
            hasSpeech: res.hasSpeech !== false,
            autoStopped: Boolean(res.autoStopped),
            acoustic: res.acoustic || null,
            envelopeBars: res.envelopeBars || (res.envelope && res.envelope.bars) || null,
            envelope: res.envelope || null,
            text: targetText,
            kind: isExample ? 'example' : 'word'
          };
          st.flashEchoByKey[targetKey] = recObj;
          st._activeFlashEchoKeyByCard[expectedCardKey] = targetKey;
          const speechDetected = recObj.hasSpeech !== false && !(recObj.acoustic && recObj.acoustic.speechPct === 0);
          if (speechDetected) {
            st._flashMicUsedKeys.add(targetKey);
            const oralCreditKey = isExample ? `${expectedCardKey}:ex` : expectedCardKey;
            if (!st._flashOralCreditedKeys.has(oralCreditKey)) {
              st._flashOralCreditedKeys.add(oralCreditKey);
              const isSentTake = Boolean(isExample || curItem._isShadowSent || !isShortEchoTarget(targetText, recObj));
              recordSpeakingOralPractice(1, {
                kind: isExample ? 'flash_ex_echo' : (curItem._isShadowSent ? 'shadow_sent_echo' : 'flash_echo'),
                granularity: isSentTake ? 'sentence' : 'word',
                w: curItem.w
              });
            }
          }

          const refPromise = loadRefRhythmForEchoAsync(targetText, recObj, () => {
            if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
            refreshFlashEchoResultInPlace(targetKey);
          });

          // V26.4 Local LAN Pronunciation Assessment (non-blocking; staleness-guarded by expectedCardKey & targetKey)
          if (speechDetected) {
            const assessMode = (isExample || curItem._isShadowSent)
              ? 'sentence'
              : (isShortEchoTarget(targetText, recObj) ? (/\s/.test(targetText.trim()) ? 'phrase' : 'word') : 'sentence');
            const isExaminerClinicCard = Boolean(curItem._isClinicItem && !curItem._isSrsWeakClinic);
            const flashSrsWord = (curItem._isShadowSent || isExaminerClinicCard)
              ? ''
              : (curItem._isSrsWeakClinic ? (curItem._srsWord || curItem.w) : curItem.w);
            triggerSpeakingEchoAssess(recObj, {
              echoKey: targetKey,
              targetText,
              rawWord: curItem.w,
              srsWord: flashSrsWord,
              clinicId: isExaminerClinicCard ? (curItem._clinicId || '') : '',
              isSrsWeakClinic: Boolean(curItem._isSrsWeakClinic),
              meaning: curItem.m || '',
              mode: assessMode,
              skipSrsWeakBump: Boolean(curItem._isShadowSent || isExaminerClinicCard),
              isStillValid: () => isSpeakingFlashCardStillActive(st, expectedCardKey) && st.flashEchoByKey && st.flashEchoByKey[targetKey] === recObj,
              onPronWeakBumped: () => {
                if (!(st._flashPronWeakCreditedKeys instanceof Set)) st._flashPronWeakCreditedKeys = new Set();
                st._flashPronWeakCreditedKeys.add(expectedCardKey);
                syncSpeakingFlashClinicOptionCount();
              },
              onPronCleared: () => {
                syncSpeakingFlashClinicOptionCount();
                if (st.flashSource === 'clinic') showToast('🎉 发音清晰过关，已从发音诊所毕业！');
              },
              onClinicMastered: () => {
                syncSpeakingFlashClinicOptionCount();
                showToast('🎉 考官纠音项已清晰过关并毕业！');
              },
              onUpdate: () => {
                if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
                refreshFlashEchoResultInPlace(targetKey);
              }
            });
          }

          const wasRevealed = Boolean(st.flashRevealed);
          if (!wasRevealed) {
            st.flashRevealed = true;
            renderTrainerStageOnly('speaking');
          } else {
            refreshFlashEchoResultInPlace(targetKey);
          }

          // Hands-free Auto A/B compare after recording (when enabled and genuine speech was captured)
          if (speechDetected && getSpeakingEchoPref(st, 'speakingEchoAutoAb', true)) {
            clearPendingSpeakingAutoAb();
            const myAbSeq = _spFlashAutoAbSeq;
            const waitRef = refPromise && typeof refPromise.then === 'function'
              ? Promise.race([refPromise, new Promise(r => setTimeout(r, 180))])
              : Promise.resolve();
            waitRef.then(() => {
              if (_spFlashAutoAbSeq !== myAbSeq) return;
              if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
              const engNow = getSpeakingEchoEngineSafe();
              if (engNow && typeof engNow.isRecording === 'function' && engNow.isRecording()) return;
              triggerFlashAbForKey(targetKey, { auto: true });
            }).catch(() => {});
          }
        },
        onError: err => {
          if (!isSpeakingFlashCardStillActive(st, expectedCardKey)) return;
          resetFlashEchoIdleButtons();
          showToast((err && err.message) ? `麦克风提示：${err.message}` : '麦克风启动失败，请检查录音权限');
        }
      });
    };

    const echoRecBtn = byId('btn-sp-flash-echo-rec');
    if (echoRecBtn && curItem && cardKeys) {
      let pttDownAt = 0;
      let pttReadyAt = 0;
      let pttActive = false;
      let suppressNextClick = false;
      echoRecBtn.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        const eng = getSpeakingEchoEngineSafe();
        const isRecNow = Boolean(eng && typeof eng.isRecording === 'function' && eng.isRecording());
        const isSameKey = Boolean(eng && typeof eng.getActiveKey === 'function' && eng.getActiveKey() === cardKeys.wordKey);
        if (isRecNow && isSameKey) return; // let normal click stop recording
        pttDownAt = Date.now();
        pttReadyAt = 0;
        pttActive = true;
        suppressNextClick = true;
        startOrStopFlashEcho('word', '', { onReady: () => { pttReadyAt = Date.now(); } });
        const onPointerRelease = () => {
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('pointerup', onPointerRelease);
            window.removeEventListener('pointercancel', onPointerRelease);
          }
          if (typeof echoRecBtn.blur === 'function') {
            try { echoRecBtn.blur(); } catch (e2) {}
          }
          if (!pttActive) return;
          pttActive = false;
          const now = Date.now();
          const heldMs = now - pttDownAt;
          const engRel = getSpeakingEchoEngineSafe();
          const stillAcquiring = Boolean(engRel && typeof engRel.isAcquiring === 'function' && engRel.isAcquiring());
          const readyElapsed = pttReadyAt > 0 ? (now - pttReadyAt) : heldMs;
          // Never abort while cold getUserMedia() is still initializing; only PTT-stop after real recording ran >= 200ms
          if (!stillAcquiring && heldMs >= 380 && readyElapsed >= 200) {
            if (engRel && typeof engRel.isRecording === 'function' && engRel.isRecording() && typeof engRel.getActiveKey === 'function' && engRel.getActiveKey() === cardKeys.wordKey) {
              engRel.stopRecord();
            }
          }
          setTimeout(() => { suppressNextClick = false; }, 120);
        };
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('pointerup', onPointerRelease);
          window.addEventListener('pointercancel', onPointerRelease);
        }
      });
      echoRecBtn.addEventListener('click', e => {
        e.stopPropagation();
        blurOnPointerClick(echoRecBtn, e);
        if (suppressNextClick) {
          suppressNextClick = false;
          return;
        }
        startOrStopFlashEcho('word');
      });
    }

    const exEchoBtn = byId('btn-sp-flash-ex-echo');
    if (exEchoBtn && curItem && cardKeys) {
      exEchoBtn.addEventListener('click', e => {
        e.stopPropagation();
        blurOnPointerClick(exEchoBtn, e);
        const exText = exEchoBtn.dataset.flashExText || '';
        if (exText) startOrStopFlashEcho('example', exText);
      });
    }

    onClickId('btn-sp-flash-prev', goPrevSpeakingFlashCard);
    host.querySelectorAll('[data-sp-flash-rate]').forEach(btn => {
      btn.addEventListener('click', () => rateSpeakingFlashCard(Number(btn.dataset.spFlashRate)));
    });

    // Completion actions
    onClickId('btn-sp-flash-next-chunk', () => advanceSpeakingFlashAfterDone(getMergedData()));
    onClickId('btn-sp-flash-next-pack', () => advanceSpeakingFlashAfterDone(getMergedData()));
    onClickId('btn-sp-flash-to-studio', () => handoffSpeakingFlashToStudio(getMergedData()));
    onClickId('btn-sp-flash-again', () => {
      selectSpeakingFlashChunk(getMergedData(), st.flashChunkIdx, { openPreview: false });
      renderTrainerStageOnly('speaking');
    });
    if (typeof hydrateSpeakingIpaDom === 'function') hydrateSpeakingIpaDom(host);
  }

  function bindSpeakingFlashTrack(container, data) {
    const st = trainerState.speaking;
    triggerSpeakingPhrasesHydration();
    bindTrainerStageBadge(container, 'speaking');
    bindSpeakingTrackSwitcher(container, data);
    const scBar = byId('due-softcap-bar-speaking');
    if (scBar) bindDueSoftCapControls(scBar, data, 'speaking');

    const srcSel = byId('sp-flash-source-sel');
    if (srcSel) {
      srcSel.addEventListener('change', () => {
        cancelSpeakingEchoSafe(true);
        const fresh = getMergedData();
        const prevSrc = st.flashSource;
        const val = srcSel.value;
        const nextSrc = ['due', 'shadow', 'clinic'].includes(val) ? val : 'pack';
        if (nextSrc !== 'due') st.dueAheadDays = 0;
        if (nextSrc !== 'due') st.dueAheadMode = 'combined';
        st.flashSource = nextSrc;
        const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(fresh, 'speaking') : null;
        const cpId = getCpPartId(cp);
        st.manualSourceLock = st.flashSource !== 'pack' || Boolean(cpId && st.flashPackId !== cpId);
        if (nextSrc !== 'pack') {
          st.flashPreviewOpen = false;
          st.previewOpen = false;
          st._isReadyLobby = false;
          st._pendingLobby = false;
          initSpeakingFlashQueue(fresh, { chunkIdx: 0, openPreview: false });
        } else {
          const wantPreview = nextSrc !== prevSrc && (typeof shouldOpenReadyLobby === 'function' ? shouldOpenReadyLobby() : true);
          initSpeakingFlashQueue(fresh, { chunkIdx: 0, openPreview: wantPreview ? true : undefined, preservePreview: !wantPreview });
        }
        renderAll();
      });
    }
    const pkSel = byId('sp-flash-pack-sel');
    if (pkSel) {
      pkSel.addEventListener('change', () => {
        cancelSpeakingEchoSafe(true);
        const fresh = getMergedData();
        const prevPk = st.flashPackId;
        const nextPk = pkSel.value;
        st.flashPackId = nextPk;
        st.packId = nextPk;
        const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(fresh, 'speaking') : null;
        const cpId = getCpPartId(cp);
        st.manualSourceLock = Boolean(cpId && st.flashPackId !== cpId);
        const wantPreview = nextPk !== prevPk && (typeof shouldOpenReadyLobby === 'function' ? shouldOpenReadyLobby() : true);
        initSpeakingFlashQueue(fresh, { openPreview: wantPreview ? true : undefined, preservePreview: !wantPreview });
        renderAll();
      });
    }
    onClickId('btn-sp-flash-quiet', () => {
      const next = !getSpeakingQuietMode(st);
      setSpeakingQuietMode(st, next);
      renderAll();
      showToast(next ? '🔇 已开启静音通勤模式（隐藏录音键，保留听原声与例句）' : '🎙️ 已切回开口跟读模式（支持 3–6s 秒录与 A/B 对听）');
    });
    container.querySelectorAll('[data-sp-phon-mode]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const nextMode = btn.dataset.spPhonMode || 'clean';
        applySpeakingPhoneticsModeLocal(st, nextMode);
        renderAll();
      });
    });
    onClickId('btn-sp-flash-shuffle', () => {
      if (!st.flashItems.length) return;
      cancelSpeakingEchoSafe(true);
      st.flashItems = shuffleArray(st.flashItems.filter(it => !it._isFlashRetry)).map(it => ({ ...it, _isFlashRetry: false }));
      st.flashResumeInfo = null;
      st.flashIdx = 0;
      st.flashRevealed = st.flashSource === 'clinic' || st.flashSource === 'shadow';
      st.flashRetryQueue = [];
      st.flashSessionDone = false;
      st.flashRoundStats = { fast: 0, fuzzy: 0, forgot: 0, pronWeakCount: 0, total: 0 };
      st.flashHistory = [];
      st._flashPreviewScrollTop = 0;
      renderTrainerStageOnly('speaking');
      showToast('已洗牌本块口语词块顺序');
    });
    onClickId('btn-sp-flash-preview-toggle', () => {
      st.flashPreviewOpen = !st.flashPreviewOpen;
      renderTrainerStageOnly('speaking');
    });
    container.querySelectorAll('[data-sp-flash-size]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextSz = normalizeSpeakingFlashChunkSize(btn.dataset.spFlashSize);
        st.flashChunkSize = nextSz;
        if (typeof saveUiMemory === 'function') saveUiMemory({ speakingFlashChunkSize: nextSz });
        initSpeakingFlashQueue(getMergedData(), { preservePreview: true });
        renderAll();
        showToast(nextSz === 0 ? `已切换为整组模式（共 ${st.flashFullPool.length} 词）` : `已切换口语快刷小块：每块 ${nextSz} 词`);
      });
    });
    container.querySelectorAll('[data-sp-flash-chunk]').forEach(btn => {
      btn.addEventListener('click', () => {
        cancelSpeakingEchoSafe(true);
        const ci = Math.max(0, Number(btn.dataset.spFlashChunk) || 0);
        selectSpeakingFlashChunk(getMergedData(), ci, { preservePreview: true });
        renderTrainerStageOnly('speaking');
        showToast(`已切至 块 ${ci + 1}/${st.flashChunks.length}`);
      });
    });

    bindSpeakingFlashStage(byId('trainer-stage-host') || container, data);
  }

  // Dedicated Keyboard Shortcuts for Speaking Fast-Track (Space / R / 1 / 2 / 3 / Enter / ArrowLeft / Esc / Cmd+.)
  if (typeof document !== 'undefined' && !window.__folioSpFlashKeyBound) {
    window.__folioSpFlashKeyBound = true;
    document.addEventListener('keydown', e => {
      if (e.isComposing) return;
      const isEscLike = _trIsEscKey(e);
      if (!isEscLike && (e.ctrlKey || e.metaKey || e.altKey)) return;
      if (typeof currentModule === 'undefined' || currentModule !== 'speaking' || currentView !== 'train') return;
      const st = typeof trainerState !== 'undefined' && trainerState && trainerState.speaking;
      if (!st || st.mode !== 'flash' || st.exitConfirmOpen) return;
      if (typeof examState !== 'undefined' && examState && examState.active) return;
      const cdOpen = typeof isCdExamOverlayOpen === 'function'
        ? isCdExamOverlayOpen()
        : Boolean(document.getElementById('cd-exam-overlay'));
      if (cdOpen) return;
      if (typeof isAnyModalOpen === 'function' && isAnyModalOpen()) return;
      const ae = document.activeElement;
      const tag = (ae && ae.tagName) ? ae.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(ae && ae.isContentEditable)) return;
      const isInteractiveFocus = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY';

      if (st.flashPreviewOpen) {
        if (e.key === 'Enter' && !isInteractiveFocus) {
          e.preventDefault();
          e.stopImmediatePropagation();
          st.flashPreviewOpen = false;
          if (getSpeakingEchoPref(st, 'speakingEchoAutoPlay', false)) {
            const firstIt = st.flashItems && st.flashItems[st.flashIdx];
            if (firstIt && firstIt.w) speakSpeakingFlashWord(firstIt.w, 1.0);
          }
          renderTrainerStageOnly('speaking');
        } else if (isEscLike && !e.__folioEscHandled) {
          e.__folioEscHandled = true;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (st.flashIdx > 0 || (st.flashRoundStats && st.flashRoundStats.total > 0)) {
            st.flashPreviewOpen = false;
            renderTrainerStageOnly('speaking');
          } else {
            performTrainerExit('speaking');
          }
        }
        return;
      }

      if (isEscLike) return;

      if (st.flashSessionDone || (st.flashSource === 'due' && (!st.flashItems || !st.flashItems.length))) {
        if (e.key === 'Enter' && !isInteractiveFocus) {
          e.preventDefault();
          e.stopImmediatePropagation();
          advanceSpeakingFlashAfterDone(getMergedData());
        } else if (st.flashSessionDone && e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopImmediatePropagation();
          goPrevSpeakingFlashCard();
        }
        return;
      }

      const cur = st.flashItems && st.flashItems[st.flashIdx];
      if (!cur) return;

      if ((e.code === 'Space' || e.key === ' ') && !isInteractiveFocus) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!st.flashRevealed) revealSpeakingFlashCard();
        else speakSpeakingFlashWord(cur.w);
      } else if (e.key === 'r' || e.key === 'R' || e.code === 'KeyR') {
        e.preventDefault();
        e.stopImmediatePropagation();
        speakSpeakingFlashWord(cur.w, 1.0);
      } else if (e.key === 's' || e.key === 'S' || e.code === 'KeyS') {
        e.preventDefault();
        e.stopImmediatePropagation();
        speakSpeakingFlashWord(cur.w, 0.85);
      } else if (e.key === 'v' || e.key === 'V' || e.code === 'KeyV' || e.key === 'm' || e.key === 'M' || e.code === 'KeyM') {
        if (!getSpeakingQuietMode(st)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          const recBtn = byId('btn-sp-flash-echo-rec');
          if (recBtn && typeof recBtn.click === 'function') recBtn.click();
        }
      } else if (e.key === 'a' || e.key === 'A' || e.code === 'KeyA') {
        if (!getSpeakingQuietMode(st)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          const abBtn = byId('btn-sp-flash-echo-ab');
          if (abBtn && typeof abBtn.click === 'function') abBtn.click();
          else showToast('先按 V 跟读本词，录好后即可按 A 原声→自录对听');
        }
      } else if (st.flashRevealed && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        rateSpeakingFlashCard(Number(e.key));
      } else if (st.flashRevealed && e.key === 'Enter' && !isInteractiveFocus) {
        e.preventDefault();
        e.stopImmediatePropagation();
        rateSpeakingFlashCard(3);
      } else if (e.key === 'ArrowLeft' && st.flashIdx > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        goPrevSpeakingFlashCard();
      }
    });
  }

  function buildShadowSentEchoKey(card, st, sentIdx) {
    const cid = (card && card.id) ? String(card.id) : 'card';
    const qi = Math.max(0, Number(st && st.qIdx) || 0);
    const si = Math.max(0, Number(st && st.shadowStanceIdx) || 0);
    return `sent:${cid}:${qi}:${si}:${Math.max(0, Number(sentIdx) || 0)}`;
  }

  function renderActiveShadowSentEchoHtml(card, st) {
    if (!st || !st.sentEchoByKey || typeof st.sentEchoByKey !== 'object') return '';
    const prefix = `sent:${(card && card.id) ? String(card.id) : 'card'}:${Math.max(0, Number(st.qIdx) || 0)}:${Math.max(0, Number(st.shadowStanceIdx) || 0)}:`;
    let targetKey = (st._activeShadowEchoKey && String(st._activeShadowEchoKey).startsWith(prefix) && st.sentEchoByKey[st._activeShadowEchoKey])
      ? st._activeShadowEchoKey
      : null;
    if (!targetKey) {
      const keys = Object.keys(st.sentEchoByKey).filter(k => k.startsWith(prefix));
      if (keys.length) targetKey = keys[keys.length - 1];
    }
    if (!targetKey) return '';
    const rec = st.sentEchoByKey[targetKey];
    if (!rec) return '';
    const sentNum = Math.max(0, Number(rec.sentIdx) || 0) + 1;
    const excerpt = String(rec.text || '').trim();
    const shortTxt = excerpt.length > 76 ? `${excerpt.slice(0, 74)}…` : excerpt;
    return `
      <div class="sp-sent-echo-panel" data-sent-echo-key="${escapeHtml(targetKey)}">
        <div class="sp-sent-echo-panel-head">
          <span class="sp-sent-echo-title">🎙️ 第 ${sentNum} 句微跟读 A/B 对听</span>
          ${shortTxt ? `<span class="sp-sent-echo-quote">${escapeHtml(shortTxt)}</span>` : ''}
        </div>
        ${renderEchoResultStripHtml(rec, {
          echoKey: targetKey,
          compact: true,
          abAttr: `id="btn-sp-sent-echo-ab" data-sent-echo-ab="${escapeHtml(targetKey)}"`,
          selfAttr: `id="btn-sp-sent-echo-self" data-sent-echo-self="${escapeHtml(targetKey)}"`
        })}
      </div>
    `;
  }

  function enhanceStudioShadowCardHtml(rawHtml, card, st) {
    if (!rawHtml) return '';
    let html = String(rawHtml);
    const isCloze = Boolean(st && st.shadowCloze);
    const eng = getSpeakingEchoEngineSafe();
    const activeRecKey = (eng && typeof eng.isRecording === 'function' && eng.isRecording() && typeof eng.getActiveKey === 'function')
      ? eng.getActiveKey()
      : '';

    // 1. Ensure 3-tier phonetics segmented control replaces legacy binary #btn-sh-phonetics if still present
    if (!isCloze && !html.includes('data-sp-phon-mode=')) {
      const phMode = resolveSpeakingPhoneticsModeLocal(st, 'shadowPhonetics');
      const segBarHtml = renderSpeakingPhoneticsModeBarLocal(phMode, { id: 'btn-sh-phonetics', compact: true });
      html = html.replace(/<button[^>]*id="btn-sh-phonetics"[^>]*>[\s\S]*?<\/button>/, segBarHtml);
    }

    // 2. Ensure every .sp-shadow-sent has an inline .sp-sent-echo-btn when not cloze (defensive fallback)
    if (!isCloze && !html.includes('data-sp-sent-echo=')) {
      html = html.replace(
        /(<span class="sp-shadow-sent"[^>]*data-shadow-sent-idx="(\d+)"[^>]*data-shadow-sent-text="([^"]*)"[^>]*>[\s\S]*?<span class="sp-sent-body">[\s\S]*?<\/span>)(<\/span>)/g,
        (full, openPart, idxStr, textEsc, closeSpan) => {
          const sKey = buildShadowSentEchoKey(card, st, Number(idxStr) || 0);
          const isThisRec = activeRecKey === sKey;
          const hasEcho = Boolean(st && st.sentEchoByKey && st.sentEchoByKey[sKey]);
          return `${openPart}<button type="button" class="sp-sent-echo-btn${isThisRec ? ' is-recording' : ''}${hasEcho ? ' has-take has-echo' : ''}" data-sp-sent-echo="${idxStr}" data-sp-sent-text="${textEsc}" title="${isThisRec ? '点击停止本句秒录' : '秒录本句 (3–6s) 并 A/B 对听原声'}">${isThisRec ? '⏹ 停止' : '🎙️ 秒录'}</button>${closeSpan}`;
        }
      );
    } else if (!isCloze && st && st.sentEchoByKey) {
      // Mark already-recorded or active-recording sentence buttons cleanly
      html = html.replace(
        /<button([^>]*class="sp-sent-echo-btn[^"]*"[^>]*data-sp-sent-echo="(\d+)"[^>]*)>([\s\S]*?)<\/button>/g,
        (full, attrs, idxStr, inner) => {
          const sKey = buildShadowSentEchoKey(card, st, Number(idxStr) || 0);
          const isThisRec = activeRecKey === sKey;
          const hasEcho = Boolean(st.sentEchoByKey[sKey]);
          let nextAttrs = attrs;
          if (isThisRec && !nextAttrs.includes('is-recording')) nextAttrs = nextAttrs.replace('sp-sent-echo-btn', 'sp-sent-echo-btn is-recording');
          if (hasEcho && !nextAttrs.includes('has-take')) nextAttrs = nextAttrs.replace('sp-sent-echo-btn', 'sp-sent-echo-btn has-take has-echo');
          const nextInner = isThisRec ? '⏹ 停止' : (hasEcho ? '🎙️ 重录' : inner);
          return `<button${nextAttrs}>${nextInner}</button>`;
        }
      );
    }

    // 3. Hydrate or inject #sp-sent-echo-host below .sp-shadow-text
    const echoHostInner = renderActiveShadowSentEchoHtml(card, st);
    if (html.includes('id="sp-sent-echo-host"')) {
      if (echoHostInner) {
        html = html.replace(
          /(<div[^>]*id="sp-sent-echo-host"[^>]*>)([\s\S]*?)(<\/div>)/,
          `$1${echoHostInner}$3`
        );
      }
    } else if (html.includes('</div>') && html.includes('sp-shadow-text')) {
      html = html.replace(
        /(<div class="sp-shadow-text">[\s\S]*?<\/div>)/,
        `$1<div class="sp-sent-echo-host" id="sp-sent-echo-host">${echoHostInner}</div>`
      );
    }
    return html;
  }

  function extractEchoArchiveWordLabel(clip) {
    if (!clip || typeof clip !== 'object') return '弱音片段';
    if (clip.word && String(clip.word).trim()) return String(clip.word).trim();
    const rawNote = String(clip.noteId || '').trim();
    if (/^echo[-_]weak[-_]/i.test(rawNote)) {
      const slug = rawNote.replace(/^echo[-_]weak[-_]+/i, '').replace(/[-_]+/g, ' ').trim();
      if (slug) return slug;
    }
    const fn = String(clip.filename || '').replace(/\.[^.]+$/, '');
    const seg0 = fn.split('__')[0] || fn;
    const cleaned = seg0.replace(/^echo[-_]weak[-_]+/i, '').replace(/[-_]+/g, ' ').trim();
    return cleaned || fn || '弱音片段';
  }

  function formatEchoArchiveTime(isoStr) {
    const raw = String(isoStr || '').trim();
    if (!raw) return '';
    try {
      const dt = new Date(raw);
      if (isNaN(dt.getTime())) return raw.slice(0, 16).replace('T', ' ');
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      const hh = String(dt.getHours()).padStart(2, '0');
      const mi = String(dt.getMinutes()).padStart(2, '0');
      return `${mm}-${dd} ${hh}:${mi}`;
    } catch (e) {
      return raw.slice(0, 16).replace('T', ' ');
    }
  }

  function renderSpeakingEchoArchiveHtml(st) {
    const clips = st && Array.isArray(st._echoArchiveClips) ? st._echoArchiveClips : [];
    if (!clips.length) return '';
    const isOpen = Boolean(st && st.echoArchiveOpen);
    const rowsHtml = clips.map(clip => {
      const fn = String(clip.filename || '').trim();
      if (!fn) return '';
      const wordLabel = extractEchoArchiveWordLabel(clip);
      const tsLabel = formatEchoArchiveTime(clip.mtime);
      const kbLabel = clip.sizeBytes ? `${Math.max(1, Math.round(Number(clip.sizeBytes) / 1024))} KB` : '';
      const url = clip.playbackUrl || `/api/speaking/recordings/echo/${encodeURIComponent(fn)}`;
      return `
        <div class="sp-echo-archive-row" data-echo-archive-fn="${escapeHtml(fn)}">
          <div class="sp-echo-archive-meta">
            <strong class="sp-echo-archive-word">${escapeHtml(wordLabel)}</strong>
            <span class="sp-echo-archive-ts">${escapeHtml([tsLabel, kbLabel].filter(Boolean).join(' · '))}</span>
          </div>
          <div class="sp-echo-archive-controls">
            <audio class="sp-echo-archive-audio" controls preload="none" src="${escapeHtml(url)}" aria-label="回听自录 ${escapeHtml(wordLabel)}"></audio>
            <button type="button" class="btn btn-sm sp-echo-archive-play-btn" data-echo-archive-play="${escapeHtml(fn)}" title="播放这段自录弱音">▶ 回听自录</button>
            <button type="button" class="btn btn-sm sp-echo-archive-native-btn" data-echo-archive-speak="${escapeHtml(wordLabel)}" title="播放原声对照">🔊 听原声</button>
            <button type="button" class="btn btn-sm btn-danger-ghost sp-echo-archive-del-btn" data-echo-archive-del="${escapeHtml(fn)}" title="从电脑端删除这段弱音录音">🗑️ 删除</button>
          </div>
        </div>
      `;
    }).filter(Boolean).join('');
    if (!rowsHtml) return '';
    return `
      <details class="sp-echo-archive-box" id="sp-echo-archive-box"${isOpen ? ' open' : ''}>
        <summary class="sp-echo-archive-summary">
          <span>🗂️ 弱音留存回听</span>
          <span class="sp-echo-archive-count">${clips.length} 条弱音录音</span>
        </summary>
        <div class="sp-echo-archive-body">${rowsHtml}</div>
      </details>
    `;
  }

  function bindSpeakingEchoArchiveDom(hostEl, st) {
    if (!hostEl || !st) return;
    const box = hostEl.querySelector ? hostEl.querySelector('#sp-echo-archive-box') : null;
    if (box) {
      box.addEventListener('toggle', () => { st.echoArchiveOpen = box.open; });
    }
    const pauseOtherArchiveAudios = currentAudioEl => {
      hostEl.querySelectorAll('audio.sp-echo-archive-audio').forEach(other => {
        if (other && other !== currentAudioEl && !other.paused) {
          try { other.pause(); } catch (_) {}
        }
      });
    };
    hostEl.querySelectorAll('audio.sp-echo-archive-audio').forEach(audioEl => {
      audioEl.addEventListener('play', () => pauseOtherArchiveAudios(audioEl));
    });
    hostEl.querySelectorAll('[data-echo-archive-play]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const row = btn.closest('.sp-echo-archive-row');
        const audioEl = row ? row.querySelector('audio.sp-echo-archive-audio') : null;
        if (!audioEl) return;
        try {
          if (!audioEl.paused) {
            audioEl.pause();
            audioEl.currentTime = 0;
          } else {
            pauseOtherArchiveAudios(audioEl);
            audioEl.currentTime = 0;
            const p = audioEl.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        } catch (err) {}
      });
    });
    hostEl.querySelectorAll('[data-echo-archive-speak]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const w = btn.dataset.echoArchiveSpeak || '';
        if (w && typeof speakWord === 'function') speakWord(w, { rate: 0.9 });
        else if (w && typeof speakText === 'function') speakText(w, { rate: 0.9 });
      });
    });
    hostEl.querySelectorAll('[data-echo-archive-del]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const fn = btn.dataset.echoArchiveDel || '';
        if (!fn || typeof deleteLanSpeakingRecording !== 'function') return;
        btn.disabled = true;
        btn.textContent = '删除中...';
        Promise.resolve(deleteLanSpeakingRecording(fn, { silentAuthPrompt: false }))
          .then(res => {
            if (res && res.ok) {
              if (Array.isArray(st._echoArchiveClips)) {
                st._echoArchiveClips = st._echoArchiveClips.filter(c => c && c.filename !== fn);
              }
              showToast('🗑️ 已删除弱音留存录音');
              const curHost = byId('sp-echo-archive-host');
              if (curHost) {
                curHost.innerHTML = renderSpeakingEchoArchiveHtml(st);
                bindSpeakingEchoArchiveDom(curHost, st);
              }
              refreshSpeakingEchoArchiveAsync(st, true);
            } else {
              btn.disabled = false;
              btn.textContent = '🗑️ 删除';
              showToast(res && res.unauthorized ? '请先完成局域网配对后再删除录音' : '删除失败，请检查本机服务连接');
            }
          })
          .catch(() => {
            btn.disabled = false;
            btn.textContent = '🗑️ 删除';
            showToast('删除失败，请检查本机服务连接');
          });
      });
    });
  }

  function refreshSpeakingEchoArchiveAsync(st, force) {
    if (!st || typeof fetchLanSpeakingRecordings !== 'function') return;
    const canLan = typeof canUploadSpeakingRecordingToLan === 'function'
      ? canUploadSpeakingRecordingToLan()
      : Boolean(typeof lanSyncState !== 'undefined' && lanSyncState && lanSyncState.online && !lanSyncState.staticWeb);
    if (!canLan) {
      if (st._echoArchiveClips && st._echoArchiveClips.length) {
        st._echoArchiveClips = [];
        const curHost = byId('sp-echo-archive-host');
        if (curHost) curHost.innerHTML = '';
      }
      return;
    }
    if (st._echoArchiveLoading) return;
    const freshEnough = !force && !st._echoArchiveDirty && Array.isArray(st._echoArchiveClips) && (Date.now() - (st._echoArchiveLoadedAt || 0) < 15000);
    if (freshEnough) return;
    st._echoArchiveLoading = true;
    const reqSeq = (st._echoArchiveSeq = (st._echoArchiveSeq || 0) + 1);
    Promise.resolve(fetchLanSpeakingRecordings({ scope: 'echo_weak', silentAuthPrompt: true }))
      .then(res => {
        st._echoArchiveLoading = false;
        if (st._echoArchiveSeq !== reqSeq) return;
        st._echoArchiveLoadedAt = Date.now();
        st._echoArchiveDirty = false;
        st._echoArchiveClips = (res && res.ok && Array.isArray(res.recordings)) ? res.recordings : [];
        if (currentModule === 'speaking' && currentView === 'train' && st.mode === 'studio') {
          const curHost = byId('sp-echo-archive-host');
          if (curHost && curHost.isConnected) {
            curHost.innerHTML = renderSpeakingEchoArchiveHtml(st);
            bindSpeakingEchoArchiveDom(curHost, st);
          }
        }
      })
      .catch(() => {
        st._echoArchiveLoading = false;
      });
  }

  function renderSpeakingClinicStripHtml(data, st) {
    const items = typeof collectPersonalPronunciationClinic === 'function'
      ? (collectPersonalPronunciationClinic(data) || [])
      : [];
    const archiveHtml = `<div id="sp-echo-archive-host">${renderSpeakingEchoArchiveHtml(st)}</div>`;
    if (!Array.isArray(items) || !items.length) {
      return archiveHtml;
    }
    const practicedSet = (st && st.clinicPracticed instanceof Set) ? st.clinicPracticed : new Set();
    const practicedCnt = items.filter(it => practicedSet.has(it.id)).length;
    const isOpen = st ? (st.clinicOpen !== false) : true;
    const eng = getSpeakingEchoEngineSafe();
    const activeRecKey = (eng && typeof eng.isRecording === 'function' && eng.isRecording() && typeof eng.getActiveKey === 'function')
      ? eng.getActiveKey()
      : '';

    const examinerCnt = items.filter(it => it.source !== 'srs_pron_weak').length;
    const srsWeakCnt = items.filter(it => it.source === 'srs_pron_weak').length;
    const countParts = [];
    if (examinerCnt > 0) countParts.push(`${examinerCnt} 项考官纠音`);
    if (srsWeakCnt > 0) countParts.push(`${srsWeakCnt} 项自练弱音`);
    const countSummary = countParts.join(' · ') || `${items.length} 项待纠音`;

    const isExpanded = Boolean(st && st.clinicExpanded);
    const visibleItems = isExpanded ? items : items.slice(0, 12);

    const cardsHtml = visibleItems.map((it, idx) => {
      const done = practicedSet.has(it.id);
      const isSrsWeak = it.source === 'srs_pron_weak';
      const cKey = `clinic:${it.id}`;
      const isThisRec = activeRecKey === cKey;
      const echoRec = (st && st.clinicEchoById && st.clinicEchoById[it.id]) || null;
      const speakTarget = it.speakText || it.title || '';
      const srcMeta = isSrsWeak
        ? ''
        : [it.noteId, it.slotKey && !String(it.slotKey).includes(it.noteId || '') ? it.slotKey : ''].filter(Boolean).join(' · ');
      return `
        <div class="sp-clinic-card${done ? ' is-practiced' : ''}${isThisRec ? ' is-recording' : ''}${echoRec ? ' has-echo' : ''}" data-clinic-id="${escapeHtml(it.id)}">
          <div class="sp-clinic-card-top">
            <div class="sp-clinic-title-wrap">
              <strong class="sp-clinic-title">${escapeHtml(it.title || speakTarget)}</strong>
              <span class="sp-clinic-src-tag ${isSrsWeak ? 'is-srs-weak' : 'is-examiner'}">${isSrsWeak ? '自练弱音' : '考官纠音'}</span>
              ${it.ipa ? `<span class="sp-clinic-ipa">${escapeHtml(it.ipa)}</span>` : ''}
              ${srcMeta ? `<span class="sp-faint">${escapeHtml(srcMeta)}</span>` : ''}
            </div>
            <div class="sp-clinic-actions">
              <button type="button" class="btn btn-sm" data-clinic-slow="${idx}" data-clinic-speak="${escapeHtml(speakTarget)}" title="0.85x 慢速示范">🐢 0.85x</button>
              <button type="button" class="btn btn-sm${isThisRec ? ' sp-rec-stop-btn' : ''}" data-clinic-rec="${idx}" data-clinic-key="${escapeHtml(cKey)}" title="${isThisRec ? '停止录音' : '秒录纠音 (3–6s)'}">${isThisRec ? '⏹ 停止' : '🎙️ 秒录'}</button>
              <button type="button" class="btn btn-sm${echoRec ? ' btn-accent-soft' : ''}" data-clinic-ab="${idx}" data-clinic-key="${escapeHtml(cKey)}" title="${echoRec ? '原声→自录 A/B 对比听' : '先点秒录后再 A/B 对听'}">🔁 A/B 对听</button>
              <button type="button" class="btn btn-sm${done ? ' btn-primary' : ''}" data-clinic-done="${idx}" data-clinic-done-id="${escapeHtml(it.id)}" title="标记已练顺毕业（持久化并同步）并记入今日开口输出">${done ? '✓ 已练顺' : '✓ 练顺'}</button>
            </div>
          </div>
          ${it.tip ? `<div class="sp-clinic-tip">${escapeHtml(it.tip)}</div>` : ''}
          ${echoRec ? renderEchoResultStripHtml(echoRec, {
            echoKey: cKey,
            compact: true,
            abAttr: `data-clinic-ab="${idx}" data-clinic-key="${escapeHtml(cKey)}"`,
            selfAttr: `data-clinic-self="${idx}" data-clinic-key="${escapeHtml(cKey)}"`
          }) : ''}
        </div>
      `;
    }).join('');

    const expandToggleHtml = items.length > 12
      ? `<div class="sp-clinic-expand-wrap"><button type="button" class="btn btn-sm sp-clinic-expand-btn" id="btn-sp-clinic-expand-all">${isExpanded ? '收起至前 12 项' : `展开全部 (${items.length} 项)`}</button></div>`
      : '';

    return `
      <details class="sp-clinic-strip" id="sp-clinic-strip"${isOpen ? ' open' : ''}>
        <summary class="sp-clinic-summary">
          <span>🩺 个人发音诊所</span>
          <span class="sp-clinic-count">${escapeHtml(countSummary)}${practicedCnt > 0 ? ` · 本次已练 ${practicedCnt}` : ''}</span>
        </summary>
        <div class="sp-clinic-body">${cardsHtml}${expandToggleHtml}${archiveHtml}</div>
      </details>
    `;
  }

  function renderSpeakingStudioStageHtml(data, modPacks) {
    const st = trainerState.speaking;
    const cards = getSpeakingCuePool(data);
    if (st.cardIdx >= cards.length) st.cardIdx = 0;
    const card = cards[st.cardIdx];
    const part = detectSpeakingPart(card);
    const isP2 = part === 'P2';
    const questions = parseSpeakingQuestions(card);
    if (st.qIdx >= questions.length) st.qIdx = 0;
    const slotKey = getSpeakingAudioSlotKey(card, st.qIdx);
    if (st.recAudioTopicId !== slotKey && st._preloadedSlotKey !== slotKey) preloadSpeakingTopicAudio(slotKey);

    const usedCnt = st.activePhrases.filter(p => st.usedPhrases.has(p.w)).length;
    const spDuePart = getSafeDailyReviewPartition(data, 'speaking');
    const spDueList = spDuePart.fullOrderedList;
    const spDueCount = spDuePart.requiredCount;
    const hasCardIdioms = Boolean(card.idioms && card.idioms.length);
    const qLabel = (!isP2 && questions.length > 1) ? `Q${st.qIdx + 1}` : '';
    const fbRes = typeof resolveSpeakingFeedbackForSlot === 'function'
      ? resolveSpeakingFeedbackForSlot(data, card.id, slotKey, card, st.fbScopeView)
      : (() => {
          const legacyFb = typeof getExaminerFeedback === 'function' ? getExaminerFeedback(data, card.id, card) : null;
          return { active: legacyFb, activeScope: legacyFb ? 'single' : null, singleFb: legacyFb, topicFb: null, hasBoth: false, otherGradedSlots: [] };
        })();
    const fbObj = fbRes.active;
    const fbVerbatim = fbRes.singleFb
      ? String(fbRes.singleFb.verbatimTranscript || fbRes.singleFb.verbatim_transcript || fbRes.singleFb.audioTranscript || '').trim()
      : '';
    const refHintHtml = fbObj
      ? renderSpeakingRefHintCard(card.id, data, false, {
          fbOverride: fbObj,
          slotKey,
          activeScope: fbRes.activeScope,
          hasBoth: fbRes.hasBoth,
          otherGradedSlots: fbRes.otherGradedSlots,
          qLabel,
          questionCount: questions.length
        })
      : '';
    const localDiag = (st.localDiagBySlot && st.localDiagBySlot[slotKey]) || null;

    const hasShadow = getSpeakingShadowOptions(card, st.qIdx).length > 0;
    const isShadowMode = Boolean(hasShadow && st.practiceMode === 'shadow');
    const promptStageHtml = renderSpeakingPromptStageHtml(card, st, {
      ttsBtnId: 'btn-sp-examiner-tts', peekBtnId: 'btn-sp-peek-text', qAttr: 'data-sp-qidx', prepId: 'sp-prep-scratchpad',
      forceShowText: isShadowMode, hidePeekBtn: isShadowMode, hideHints: isShadowMode
    });
    const clinicStripHtml = renderSpeakingClinicStripHtml(data, st);
    const rawShadowHtml = isShadowMode ? renderSpeakingShadowCardHtml(card, st) : '';
    const shadowCardHtml = isShadowMode ? enhanceStudioShadowCardHtml(rawShadowHtml, card, st) : '';

    const activeTab = st.studyTab || 'models';
    const idiomRes = typeof resolveSpeakingIdiomsForQuestion === 'function'
      ? resolveSpeakingIdiomsForQuestion(card, st.qIdx)
      : { matched: card.idioms || [], otherQIdioms: [], isMultiQ: false };
    const idiomCountBadge = (!idiomRes.isMultiQ)
      ? `(${(card.idioms || []).length})`
      : (idiomRes.matched.length > 0
        ? `(${idiomRes.matched.length})`
        : (idiomRes.otherQIdioms.length > 0 ? `(0/${(card.idioms || []).length})` : '(0)'));
    const studyTabBody = renderSpeakingStudySectionHtml(card, activeTab, refHintHtml, {
      slotKey,
      qIdx: st.qIdx,
      qLabel,
      questionCount: questions.length,
      shadowStanceIdx: st.shadowStanceIdx,
      fbResolution: fbRes,
      data
    });

    const studyDrawerHtml = `<details class="sp-study-drawer" id="sp-study-drawer" ${st.studyDrawerOpen ? 'open' : ''}><summary class="sp-study-summary"><span>📚 考后学习与精评${qLabel ? ` · ${escapeHtml(qLabel)}` : ''}（范答 · 地道表达 · 发音 · 考官评语${fbObj ? ' ●' : ''}）</span><span class="sp-study-caret">展开 / 收起</span></summary><div class="sp-study-body"><div class="sp-study-tabs"><button type="button" class="mode-pill ${activeTab === 'models' ? 'active' : ''}" data-sp-study-tab="models">Band 8.0+ 范答</button><button type="button" class="mode-pill ${activeTab === 'idioms' ? 'active' : ''}" data-sp-study-tab="idioms">地道表达 ${idiomCountBadge}</button><button type="button" class="mode-pill ${activeTab === 'pr' ? 'active' : ''}" data-sp-study-tab="pr">发音提示</button><button type="button" class="mode-pill ${activeTab === 'feedback' ? 'active' : ''}" data-sp-study-tab="feedback">考官评语${fbObj ? ' ●' : ''}</button></div><div class="sp-study-panel">${studyTabBody}</div></div></details>`;

    const recorderHtml = renderSpeakingRecorderBoxHtml(card, st, slotKey, {
      topicBtnHtml: (!isP2 && questions.length > 1) ? `<button type="button" class="btn btn-sm" id="btn-sp-copy-topic-prompt" title="一键复制整话题评审指令 + 自动拼接下载 Q1–Q${questions.length}.wav">📦 整话题打包</button>` : '',
      extraFootHtml: '<button type="button" class="btn btn-sm" id="btn-sp-save-session" title="保存本次录音与进度">✓ 保存记录</button>',
      aiVerbatim: fbVerbatim,
      localDiag
    });

    if (st.previewOpen) {
      if (st._phrasesSourceActual === 'due') {
        const duePreviewItems = spDueList.length ? spDueList.map(e => ({ w: e.w, m: e.m || '', k: e.k || (String(e.w || '').includes(' ') ? 'phrase' : 'word'), tip: '' })) : st.activePhrases;
        return renderTrainerGroupPreviewPanel('speaking', duePreviewItems, st, `口语待复习 SRS 队列（共 ${duePreviewItems.length} 条）`);
      }
      const spPackObj = modPacks.find(p => p.id === st.packId) || null;
      const spItems = (spPackObj && Array.isArray(spPackObj.items) && spPackObj.items.length) ? spPackObj.items : st.activePhrases;
      const spLbl = spPackObj ? `${spPackObj.tier} · ${spPackObj.part} · ${spPackObj.title}` : `口语话题词块（${card.title}）`;
      return renderTrainerGroupPreviewPanel('speaking', spItems, st, spLbl);
    }

    const phrasePhMode = resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics');
    const showPhonetics = phrasePhMode !== 'clean';
    const personalTargets = (phrasePhMode === 'focus' && typeof getPersonalPronunciationTargetWords === 'function')
      ? getPersonalPronunciationTargetWords(data)
      : null;
    const phraseBoxHeading = st._phrasesSourceActual === 'due'
      ? '🔄 待复习词块挑战'
      : (st._phrasesSourceActual === 'pack'
        ? '📦 SRS词库跨题迁移'
        : `🎯 本题可用词块${qLabel ? ` (${escapeHtml(qLabel)})` : ''}`);
    const phraseSourceHintHtml = st._phrasesSourceActual === 'pack'
      ? `<div class="sp-faint" style="margin:-2px 0 8px;">${st._isFlashHandoff ? '🔊 当前为听音跟读快练带入的本组词块' : '按当前题干相关度从 SRS 词库优先抽取，训练跨题迁移'}${hasCardIdioms ? ' · 点「🎯 本题表达」切回本问专属词块' : ''}</div>`
      : (st._phrasesSourceActual === 'due' && st.activePhrases.length
        ? `<div class="sp-faint" style="margin:-2px 0 8px;">按当前题干相关度优先调度到期 SRS 词块，开口自然用出即完成复习</div>`
        : '');

    const engDock = getSpeakingEchoEngineSafe();
    const isEchoRecActive = Boolean(engDock && typeof engDock.isRecording === 'function' && engDock.isRecording());
    const isAnyRecActive = Boolean(st.isRecording || isEchoRecActive);
    const hasActiveSentEcho = Boolean(st._activeShadowEchoKey && st.sentEchoByKey && st.sentEchoByKey[st._activeShadowEchoKey]);
    const hasDockPlayback = Boolean(hasActiveSentEcho || st.recAudioUrl || st.recAudioBlob);
    const mobileDockHtml = `
      <div class="sp-mobile-dock" id="sp-mobile-dock" role="region" aria-label="口语单手快捷录音与跟读栏">
        <button type="button" class="btn sp-dock-btn is-listen" id="btn-sp-dock-slow" title="0.85x 慢听当前跟读句或题干">
          <span class="sp-dock-ico" aria-hidden="true">🐢</span>
          <span class="sp-dock-lbl">0.85x 听句</span>
        </button>
        <button type="button" class="btn ${isAnyRecActive ? 'is-recording ' : 'btn-primary '}sp-dock-btn sp-dock-rec" id="btn-sp-dock-rec" title="${isAnyRecActive ? '停止当前录音' : '一键录音 / 停止'}">
          <span class="sp-dock-ico" aria-hidden="true">${isAnyRecActive ? '⏹' : '🎙️'}</span>
          <span class="sp-dock-lbl">${isAnyRecActive ? (st.isRecording ? `停止 ${formatTimer(st.recSeconds)}` : '停止秒录') : '录音 / 停止'}</span>
        </button>
        <button type="button" class="btn sp-dock-btn is-echo${hasDockPlayback ? ' is-echo-active' : ''}" id="btn-sp-dock-echo" title="回放最新录音或 A/B 原声自录对听">
          <span class="sp-dock-ico" aria-hidden="true">🔁</span>
          <span class="sp-dock-lbl">${hasActiveSentEcho ? 'A/B 对听' : '回放/对听'}</span>
        </button>
      </div>
    `;

    return `
      <div class="speaking-trainer-grid">
        <div class="sp-col-left">
          ${promptStageHtml}
          ${clinicStripHtml}
          ${shadowCardHtml}

          <div class="cue-card-box" id="sp-phrases-box" style="background:var(--paper);">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              <strong style="font-size:12.8px;">${phraseBoxHeading}（<span id="sp-used-count">${usedCnt}</span>/${st.activePhrases.length}）</strong>
              <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
                ${hasCardIdioms ? `<button type="button" class="mode-pill ${st._phrasesSourceActual === 'topic' ? 'active' : ''}" id="btn-speak-phrase-src" data-sp-phrase-src="topic" style="padding:2px 8px;font-size:11px;">🎯 本题表达</button>` : ''}
                <button type="button" class="mode-pill ${st._phrasesSourceActual === 'pack' ? 'active' : ''}" data-sp-phrase-src="pack" style="padding:2px 8px;font-size:11px;">📦 SRS词库</button>
                <button type="button" class="mode-pill ${st._phrasesSourceActual === 'due' ? 'active' : ''}" data-sp-phrase-src="due" style="padding:2px 8px;font-size:11px;" title="拉取口语待复习 SRS 队列作为本轮必用弹药库">🔄 待复习 (${spDueCount})</button>
                ${renderSpeakingPhoneticsModeBarLocal(phrasePhMode, { id: 'btn-sp-toggle-phonetics', compact: true })}
                <button type="button" class="btn btn-sm" id="btn-speak-toggle-cn" style="padding:2px 7px;font-size:11px;">${st.showPhraseCn ? '隐中文' : '显中文'}</button>
                <button type="button" class="btn btn-sm" id="btn-speak-draw" style="padding:2px 7px;font-size:11px;">换一批</button>
              </div>
            </div>
            ${phraseSourceHintHtml}
            ${(st._phrasesSourceActual === 'due' && !st.activePhrases.length) ? `
              <div class="empty-state" style="padding:14px 12px;margin:4px 0;">
                <div style="font-weight:700;color:var(--accent-deep);margin-bottom:4px;">🎉 口语待复习 SRS 队列已完成！</div>
                <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">当前暂无到期或生疏的口语词块，可以切回本题地道表达或分级词包继续开口练习。</div>
                <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                  ${hasCardIdioms ? '<button type="button" class="btn btn-primary btn-sm" data-sp-phrase-src="topic">🎯 切回当前话题表达</button>' : ''}
                  <button type="button" class="btn ${hasCardIdioms ? '' : 'btn-primary '}btn-sm" data-sp-phrase-src="pack">📦 切回口语词包</button>
                </div>
              </div>
            ` : `
            <div class="phrase-chip-grid" id="sp-phrase-chip-grid">
              ${st.activePhrases.map(ph => {
                const used = st.usedPhrases.has(ph.w);
                const wEntry = ensureSpeakingWrongMap(st)[String(ph.w || '').trim().toLowerCase()] || null;
                const phKind = ph.k || (String(ph.w || '').includes(' ') ? 'phrase' : 'word');
                const phMeaningHtml = typeof formatVocabMeaning === 'function'
                  ? formatVocabMeaning(ph.m, 'inline', { w: ph.w, word: ph.w, tip: ph.tip || '', k: phKind, kind: phKind, showCountability: true })
                  : escapeHtml(ph.m);
                const phLeechHtml = renderLeechPillHtml(data, 'speaking', ph.w);
                const phEnHtml = (showPhonetics && typeof renderSpeakingPhraseEnHtml === 'function')
                  ? renderSpeakingPhraseEnHtml(ph.w, used, true, { mode: phrasePhMode, personalTargets })
                  : `${used ? '✓ ' : '○ '}${escapeHtml(ph.w)}`;
                const phIpaLineHtml = (showPhonetics && typeof renderSpeakingIpaChipsHtml === 'function')
                  ? renderSpeakingIpaChipsHtml(ph.w, { variant: 'inline', maxCount: phrasePhMode === 'focus' ? 2 : 3 })
                  : '';
                return `
                  <div role="button" tabindex="0" class="phrase-chip ${used ? 'is-used' : ''}${wEntry ? ' is-retry' : ''}" data-use-phrase="${escapeHtml(ph.w)}" data-use-m="${escapeHtml(ph.m)}" title="${escapeHtml(ph.m)}">
                    <div class="phrase-chip-top">
                      <span class="phrase-chip-en${showPhonetics ? ' has-phonetics' : ''}">${phEnHtml}</span>
                      <span class="phrase-chip-acts">
                        ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="phrase-chip-tts" data-speak="${escapeHtml(ph.w)}" title="朗读词块">🔊</button>` : ''}
                        <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(ph.w)}" title="查牛津离线词典">📖</button>
                        ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(ph.w, { compact: true, allowFamilyFallback: true }) : ''}
                        <button type="button" class="phrase-chip-miss" data-miss-phrase="${escapeHtml(ph.w)}" data-miss-m="${escapeHtml(ph.m || '')}" data-miss-tip="${escapeHtml(ph.tip || '')}" title="标错/卡壳：自动入队，需连续成功用对 2 次通关">✗</button>
                      </span>
                    </div>
                    ${phIpaLineHtml}
                    ${phLeechHtml}
                    ${wEntry ? `<span class="kind-pill is-wrong-retry${wEntry.okCount > 0 ? ' is-wrong-progress' : ''} sp-chip-retry">${wEntry.okCount > 0 ? `🔁 巩固 ${wEntry.okCount}/2` : '🔁 错词 0/2'}</span>` : ''}
                    ${st.showPhraseCn ? `<span class="phrase-chip-cn">${phMeaningHtml}</span>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
            `}
          </div>
        </div>

        <div class="sp-col-right">
          <div class="sp-console">
            ${renderSpeakingTimerBoxHtml(card, st, { badgeId: 'sp-phase-pill', presetAttr: 'data-timer-preset', slotKey })}
            ${recorderHtml}
          </div>
          ${fbObj && !st.studyDrawerOpen ? `
            <div class="sp-fb-banner">
              <span>${fbRes.activeScope === 'topic' ? `📦 本话题已有整话题综合评语` : (qLabel ? `🎯 ${escapeHtml(qLabel)} 已有单问考官评语` : '📌 本题已有考官评语')}（Overall <strong>${Number((fbObj.scores && fbObj.scores.overall) || fbObj.overall || 7.0).toFixed(1)}</strong>）</span>
              <button type="button" class="btn btn-sm" id="btn-sp-open-fb-tab">查看评语与升格版</button>
            </div>
          ` : ''}
          ${studyDrawerHtml}
        </div>
      </div>
      ${mobileDockHtml}
    `;
  }

  function renderSpeakingTrainer(data) {
    const st = trainerState.speaking;
    const modPacks = data.packs.filter(p => p.module === 'speaking');
    const cp = ensureTrainerAutoAligned(data, 'speaking');
    const cpPartId = getCpPartId(cp);

    if (st.flashSource === 'due' && !st._flashBootRestored) ensureDueQueueFresh(data, 'speaking');
    if (st.mode !== 'studio') {
      return renderSpeakingFlashTrack(data, modPacks, cp, cpPartId);
    }

    const cards = getSpeakingCuePool(data);
    if (st.cardIdx >= cards.length) st.cardIdx = 0;
    const card = cards[st.cardIdx];
    if (st.activeCardId !== card.id) {
      applySpeakingCardDefaults(card);
      st._isFlashHandoff = false;
      if (st.phraseSource === 'pack' && !st._phraseSourceExplicit && Array.isArray(card.idioms) && card.idioms.length) {
        st.phraseSource = 'topic';
      }
      drawSpeakingPhrases(data, card);
    } else if (st.phraseSource === 'due') {
      if (!st._isFlashHandoff && (st._phrasesSourceActual !== 'due' || st._phrasesCardId !== card.id || st._phrasesQIdx !== st.qIdx)) {
        drawSpeakingPhrases(data, card, { keepUsedPhrases: st._phrasesCardId === card.id, onQuestionSwitch: st._phrasesCardId === card.id });
      }
    } else if (!st.activePhrases.length || (!st._isFlashHandoff && (st._phrasesCardId !== card.id || st._phrasesQIdx !== st.qIdx))) {
      drawSpeakingPhrases(data, card, { keepUsedPhrases: st._phrasesCardId === card.id, onQuestionSwitch: st._phrasesCardId === card.id });
    }

    const part = detectSpeakingPart(card);
    const isP2 = part === 'P2';
    const hasUserCards = data.notes.some(n => n.module === 'speaking');
    const hasShadow = getSpeakingShadowOptions(card, st.qIdx).length > 0;
    const isShadowMode = Boolean(hasShadow && st.practiceMode === 'shadow');
    const studioStageHtml = renderSpeakingStudioStageHtml(data, modPacks);

    return `
      <div class="trainer-shell">
        ${renderTrainerCompactHead(data, 'speaking', cp, {
          title: '🗣️ 口语训练',
          modeTabsHtml: renderSpeakingTrackSwitcherHtml(st),
          kbdTips: '<span><span class="kbd-key">Enter</span> / <span class="kbd-key">Space</span> 聚焦词块或跟读句时切换/朗读</span>',
          extraRightHtml: hasUserCards ? `
            <button type="button" class="mode-pill ${st.includeStarters ? 'active' : ''}" id="btn-speak-toggle-starters" style="padding:3px 9px;font-size:11.5px;">
              ${st.includeStarters ? '含9张内置卡' : '+ 9张起步卡'}
            </button>
          ` : ''
        })}

        <div class="trainer-source-bar">
          <select class="filter-select" id="speak-card-sel" style="max-width:100%;">
            ${cards.map((c, ci) => `<option value="${ci}" ${ci === st.cardIdx ? 'selected' : ''}>[${detectSpeakingPart(c)}] ${escapeHtml(c.id)} · ${escapeHtml(c.title)}</option>`).join('')}
          </select>
          ${modPacks.length ? `
            <select class="filter-select" id="speak-pack-sel">
              ${modPacks.map(p => `<option value="${escapeHtml(p.id)}" ${st.packId === p.id ? 'selected' : ''}>SRS词库：${p.id === cpPartId ? '📍 ' : ''}${escapeHtml(p.tier)} · ${escapeHtml(p.part)} (${p.items.length})</option>`).join('')}
            </select>
          ` : ''}
          ${(modPacks.length || st.activePhrases.length) ? `<button type="button" class="btn btn-sm ${st.previewOpen ? 'btn-primary' : ''}" id="btn-tp-open">${st.previewOpen ? '← 返回训练' : '👀 预习词块'}</button>` : ''}
          ${hasShadow ? `<button type="button" class="mode-pill ${isShadowMode ? 'active' : ''}" id="btn-sp-mode-shadow" style="margin-left:auto;">${isShadowMode ? '🗣️ 跟读背诵中' : '🗣️ 切跟读背诵'}</button>` : ''}
          ${!isP2 && !isShadowMode ? `<button type="button" class="mode-pill ${st.blindListen ? 'active' : ''}" id="btn-sp-blind"${hasShadow ? '' : ' style="margin-left:auto;"'}>${st.blindListen ? '盲听模式：开' : '盲听模式：关'}</button>` : (!isShadowMode ? `<span class="pack-tier-tag t-T1" style="margin-left:auto;">Part 2 题卡模式</span>` : '')}
        </div>
        <div class="sp-studio-mode-hint">🎙️ 逐句秒录 A/B 对听 · 个人发音诊所 · 三档语流标注（清爽/坑点/完整） · 离线 16kHz WAV 导出/局域网直传精批</div>

        <div id="trainer-stage-host" data-trainer-mod="speaking" data-trainer-track="studio">${studioStageHtml}</div>
      </div>
    `;
  }

  function bindSpeakingStudioStage(host, data) {
    const st = trainerState.speaking;
    bindTrainerGroupPreview(host, 'speaking', st, '');
    const cards = getSpeakingCuePool(data);
    const card = cards[st.cardIdx] || cards[0];
    const part = detectSpeakingPart(card);
    const questions = parseSpeakingQuestions(card);
    const activeQ = questions[st.qIdx] || card.prompt || card.title;
    const slotKey = getSpeakingAudioSlotKey(card, st.qIdx);
    const onClick = onClickId;

    host.querySelectorAll('[data-sp-phrase-src]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (st.isRecording) { showToast('录音进行中，停止后再切换词块源'); return; }
        const nextSrc = btn.dataset.spPhraseSrc;
        if (nextSrc === 'topic' || nextSrc === 'pack' || nextSrc === 'due') {
          st.phraseSource = nextSrc;
          st._phraseSourceExplicit = nextSrc !== 'topic';
          st._isFlashHandoff = false;
          if (nextSrc === 'due') st.manualSourceLock = true;
          drawSpeakingPhrases(typeof getMergedData === 'function' ? getMergedData() : data, card);
          renderTrainerStageOnly('speaking');
        }
      });
    });
    onClick('btn-speak-draw', () => {
      if (st.isRecording) { showToast('录音进行中，停止后再换词块'); return; }
      const freshData = getMergedData();
      st._isFlashHandoff = false;
      drawSpeakingPhrases(freshData, card, { rotate: true });
      if (st._phrasesSourceActual === 'topic' && st._lastDrawNoMoreTopic) {
        showToast(`本题已有全部 ${st.activePhrases.length} 个专属词块；想跨题迁移可点「📦 SRS词库」`);
      }
      renderTrainerStageOnly('speaking');
    });
    onClick('btn-speak-toggle-cn', () => {
      if (st.isRecording) { showToast('录音进行中，请先停止录音'); return; }
      st.showPhraseCn = !st.showPhraseCn;
      renderTrainerStageOnly('speaking');
    });

    // 3-Tier Phonetics Segmented Control (unified across Shadow Script & Phrase Chips)
    host.querySelectorAll('[data-sp-phon-mode]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (st.isRecording) { showToast('录音进行中，请先停止录音'); return; }
        if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
        const nextMode = btn.dataset.spPhonMode || 'clean';
        applySpeakingPhoneticsModeLocal(st, nextMode);
        renderTrainerStageOnly('speaking');
      });
    });

    // Personal Pronunciation Clinic Strip + Archived Weak-Echo Drawer bindings
    const clinicDetails = byId('sp-clinic-strip');
    if (clinicDetails) {
      clinicDetails.addEventListener('toggle', () => { st.clinicOpen = clinicDetails.open; });
    }
    onClick('btn-sp-clinic-expand-all', () => {
      st.clinicExpanded = !st.clinicExpanded;
      renderTrainerStageOnly('speaking');
    });
    const echoArchiveHost = byId('sp-echo-archive-host');
    if (echoArchiveHost) {
      bindSpeakingEchoArchiveDom(echoArchiveHost, st);
    }
    refreshSpeakingEchoArchiveAsync(st, false);
    const clinicItems = (typeof collectPersonalPronunciationClinic === 'function')
      ? (collectPersonalPronunciationClinic(data) || [])
      : [];
    host.querySelectorAll('[data-clinic-slow]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const txt = btn.dataset.clinicSpeak || '';
        if (txt && typeof speakText === 'function') speakText(txt, { rate: 0.85 });
      });
    });
    const resetStudioEchoBtnsIdle = () => {
      host.querySelectorAll('[data-clinic-rec]').forEach(b => {
        b.classList.remove('is-acquiring', 'sp-rec-stop-btn');
        b.removeAttribute('aria-busy');
        b.textContent = '🎙️ 秒录';
      });
      host.querySelectorAll('[data-sp-sent-echo]').forEach(b => {
        b.classList.remove('is-recording', 'is-acquiring');
        b.removeAttribute('aria-busy');
        const sIdx = Math.max(0, Number(b.dataset.spSentEcho) || 0);
        const k = buildShadowSentEchoKey(card, st, sIdx);
        const hasTake = Boolean(st.sentEchoByKey && st.sentEchoByKey[k]);
        b.textContent = hasTake ? '🎙️ 重录' : '🎙️ 秒录';
      });
      const dockRec = byId('btn-sp-dock-rec');
      if (dockRec && !st.isRecording) {
        dockRec.classList.remove('is-recording');
        const ico = dockRec.querySelector('.sp-dock-ico');
        const lbl = dockRec.querySelector('.sp-dock-lbl');
        if (ico) ico.textContent = '🎙️';
        if (lbl) lbl.textContent = '录音 / 停止';
      }
    };
    host.querySelectorAll('[data-clinic-rec]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.clinicRec);
        const item = clinicItems[idx];
        if (!item) return;
        const eng = getSpeakingEchoEngineSafe();
        const cKey = btn.dataset.clinicKey || `clinic:${item.id}`;
        if (!eng || typeof eng.startRecord !== 'function') {
          showToast('当前环境麦克风不可用，请使用 🐢 0.85x 跟读');
          return;
        }
        if (typeof eng.isAcquiring === 'function' && eng.isAcquiring() && typeof eng.getActiveKey === 'function' && eng.getActiveKey() === cKey) {
          return;
        }
        if (typeof eng.isRecording === 'function' && eng.isRecording()) {
          const wasSame = typeof eng.getActiveKey === 'function' && eng.getActiveKey() === cKey;
          if (wasSame) {
            eng.stopRecord();
            return;
          }
          if (typeof eng.abortRecord === 'function') eng.abortRecord();
          else eng.stopRecord();
          resetStudioEchoBtnsIdle();
        }
        if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
        const speakTarget = item.speakText || item.title || '';
        if (speakTarget && typeof loadRefRhythmBarsForText === 'function') {
          try { loadRefRhythmBarsForText(speakTarget, typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB'); } catch (e2) {}
        }
        const snapCardId = card && card.id;
        const isClinicStillActive = () => currentModule === 'speaking' && currentView === 'train' && st.mode === 'studio' && (!snapCardId || st.activeCardId === snapCardId);
        eng.startRecord({
          key: cKey,
          maxSec: 6,
          autoStopOnSilence: getSpeakingEchoPref(st, 'speakingEchoAutoStop', true),
          silenceStopMs: 850,
          onAbort: () => {
            btn.classList.remove('is-acquiring', 'sp-rec-stop-btn');
            btn.removeAttribute('aria-busy');
            btn.textContent = '🎙️ 秒录';
          },
          onAcquiring: () => {
            btn.classList.add('is-acquiring');
            btn.setAttribute('aria-busy', 'true');
            btn.textContent = '⏳ 打开麦克风...';
          },
          onReady: () => {
            btn.classList.remove('is-acquiring');
            btn.removeAttribute('aria-busy');
            btn.classList.add('sp-rec-stop-btn');
            btn.textContent = '⏹ 停止 (0.0s)';
          },
          onTick: tick => {
            const info = extractEchoTickInfo(tick);
            btn.textContent = `⏹ 停止 (${info.displaySec}s)`;
          },
          onStop: res => {
            btn.classList.remove('is-acquiring', 'sp-rec-stop-btn');
            btn.removeAttribute('aria-busy');
            if (!isClinicStillActive()) return;
            if (!res || !res.blob) {
              btn.textContent = '🎙️ 秒录';
              renderTrainerStageOnly('speaking');
              return;
            }
            if (!st.clinicEchoById || typeof st.clinicEchoById !== 'object') st.clinicEchoById = {};
            const recObj = {
              blob: res.blob,
              trimmedBlob: res.trimmedBlob || null,
              durationSec: res.durationSec || 0,
              rawDurationSec: res.rawDurationSec || res.durationSec || 0,
              activeSpeechSec: res.activeSpeechSec || 0,
              hasSpeech: res.hasSpeech !== false,
              acoustic: res.acoustic || null,
              envelopeBars: res.envelopeBars || (res.envelope && res.envelope.bars) || null,
              envelope: res.envelope || null,
              text: speakTarget
            };
            st.clinicEchoById[item.id] = recObj;
            const clinicSpeechDetected = recObj.hasSpeech !== false && !(recObj.acoustic && recObj.acoustic.speechPct === 0);
            if (clinicSpeechDetected) {
              const isClinicSent = !isShortEchoTarget(speakTarget, recObj);
              const isSrsWeakItem = item.source === 'srs_pron_weak';
              recordSpeakingOralPractice(1, { kind: 'clinic_echo', granularity: isClinicSent ? 'sentence' : 'word', id: item.id });
              triggerSpeakingEchoAssess(recObj, {
                echoKey: cKey,
                targetText: speakTarget,
                rawWord: item.title || speakTarget,
                // NEVER pass examiner item.title ("quiet vs quite") as srsWord — prevents junk SRS card creation!
                srsWord: isSrsWeakItem ? (item.title || '') : '',
                skipSrsWeakBump: !isSrsWeakItem,
                clinicId: isSrsWeakItem ? '' : (item.id || ''),
                isSrsWeakClinic: isSrsWeakItem,
                targetIpa: item.ipa || '',
                mode: isClinicSent ? 'sentence' : 'phrase',
                isStillValid: () => isClinicStillActive() && st.clinicEchoById && st.clinicEchoById[item.id] === recObj,
                onPronCleared: () => {
                  showToast(`🎉 「${item.title || speakTarget}」发音过关，已从发音诊所毕业！`);
                  if (isClinicStillActive()) renderTrainerStageOnly('speaking');
                },
                onClinicMastered: () => {
                  showToast(`🎉 「${item.title || speakTarget}」考官纠音过关，已毕业！`);
                  if (isClinicStillActive()) renderTrainerStageOnly('speaking');
                },
                onUpdate: () => { if (isClinicStillActive()) renderTrainerStageOnly('speaking'); }
              });
            }
            loadRefRhythmForEchoAsync(speakTarget, recObj, () => {
              if (isClinicStillActive()) {
                renderTrainerStageOnly('speaking');
              }
            });
            renderTrainerStageOnly('speaking');
          },
          onError: err => {
            btn.classList.remove('is-acquiring', 'sp-rec-stop-btn');
            btn.removeAttribute('aria-busy');
            btn.textContent = '🎙️ 秒录';
            showToast((err && err.message) ? `麦克风提示：${err.message}` : '麦克风启动失败，请检查录音权限');
            if (isClinicStillActive()) renderTrainerStageOnly('speaking');
          }
        });
      });
    });
    host.querySelectorAll('[data-clinic-ab]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.clinicAb);
        const item = clinicItems[idx];
        if (!item) return;
        const speakTarget = item.speakText || item.title || '';
        const recObj = st.clinicEchoById && st.clinicEchoById[item.id];
        const eng = getSpeakingEchoEngineSafe();
        if (!recObj || !recObj.blob || !eng || typeof eng.playAbEcho !== 'function') {
          if (speakTarget && typeof speakText === 'function') speakText(speakTarget, { rate: 0.85 });
          showToast('先点「🎙️ 秒录」录一句，即可原声→自录 A/B 对听');
          return;
        }
        const cKey = btn.dataset.clinicKey || `clinic:${item.id}`;
        eng.playAbEcho({
          key: cKey,
          text: speakTarget,
          refBlob: recObj.refBlob || null,
          userBlob: recObj.blob,
          userTrimmedBlob: recObj.trimmedBlob || null,
          rate: 1.0,
          gapMs: 280,
          onStage: stage => {
            btn.classList.toggle('is-playing', stage !== 'idle');
            btn.textContent = stage === 'native' ? '🔊 原声...' : (stage === 'self' ? '🎙️ 自录...' : '🔁 A/B 对听');
          }
        });
      });
    });
    host.querySelectorAll('[data-clinic-self]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.clinicSelf);
        const item = clinicItems[idx];
        const recObj = item && st.clinicEchoById && st.clinicEchoById[item.id];
        const eng = getSpeakingEchoEngineSafe();
        if (eng && recObj && recObj.blob && typeof eng.playUserBlob === 'function') {
          eng.playUserBlob(recObj.trimmedBlob || recObj.blob);
        }
      });
    });
    host.querySelectorAll('[data-clinic-done]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const doneId = btn.dataset.clinicDoneId || '';
        const idx = Number(btn.dataset.clinicDone);
        const item = (!isNaN(idx) && clinicItems[idx]) || clinicItems.find(x => x && x.id === doneId) || null;
        if (!doneId) return;
        if (!(st.clinicPracticed instanceof Set)) st.clinicPracticed = new Set();
        const isSrsWeakItem = Boolean(item && item.source === 'srs_pron_weak');
        let persisted = false;
        if (isSrsWeakItem) {
          if (typeof clearSrsPronWeakCount === 'function' && item && item.title) {
            clearSrsPronWeakCount('speaking', item.title);
            persisted = true;
          }
        } else {
          if (typeof markClinicItemMastered === 'function') {
            markClinicItemMastered(doneId, true);
            persisted = true;
          }
          if (item && item.speakText && typeof clearSrsPronWeakCount === 'function') {
            clearSrsPronWeakCount('speaking', item.speakText);
          }
        }
        st.clinicPracticed.add(doneId);
        recordSpeakingOralPractice(1, { kind: 'clinic_done', id: doneId });
        showToast(persisted
          ? '✅ 已标为练顺并毕业移出诊所（跨设备同步）！'
          : '✅ 已标为练顺并记入今日口语开口练习！');
        renderTrainerStageOnly('speaking');
      });
    });

    host.querySelectorAll('[data-sh-stance]').forEach(btn => btn.addEventListener('click', () => {
      if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
      cancelSpeakingEchoSafe(true);
      st.shadowStanceIdx = Number(btn.dataset.shStance) || 0;
      st.shadowPeeked = new Set();
      st._lastActiveShadowIdx = 0;
      if (st._phrasesSourceActual === 'topic' && !st._isFlashHandoff) {
        drawSpeakingPhrases(typeof getMergedData === 'function' ? getMergedData() : data, card, { keepUsedPhrases: true, onStanceSwitch: true });
      }
      renderTrainerStageOnly('speaking');
    }));

    const stopShadowLocal = stopAudio => {
      if (typeof stopSpeakingShadowPlayback === 'function') {
        stopSpeakingShadowPlayback(st, { stopAudio: stopAudio !== false });
      }
    };
    const updateShadowRateButtons = () => {
      const rate = Number(st.shadowRate) === 0.85 ? 0.85 : 1.0;
      const slowBtn = byId('btn-sh-tts-slow');
      const normBtn = byId('btn-sh-tts-norm');
      if (slowBtn) slowBtn.classList.toggle('btn-primary', rate === 0.85);
      if (normBtn) normBtn.classList.toggle('btn-primary', rate !== 0.85);
    };
    const playShadowSentenceAt = (sentEls, idx, playOpts) => {
      const po = playOpts || {};
      const el = sentEls && sentEls[idx];
      if (!el || !el.isConnected) { stopShadowLocal(true); return; }
      const cleanText = (el.dataset.shadowSentText || el.dataset.speakSent || '').trim();
      if (!cleanText) return;
      stopShadowLocal(false);
      st._lastActiveShadowIdx = idx;
      const mySeq = (st._shadowPlaySeq = (st._shadowPlaySeq || 0) + 1);
      st._shadowPlayingIdx = idx;
      st._shadowPlayingEl = el;
      el.classList.add('is-playing');
      const rate = Number(po.rate) > 0 ? Number(po.rate) : (Number(st.shadowRate) === 0.85 ? 0.85 : 1.0);
      const res = speakText(cleanText, {
        rate,
        onEnd: () => {
          if (st._shadowPlaySeq !== mySeq) return;
          if (!el.isConnected) { stopShadowLocal(false); return; }
          if (po.mode === 'sequence') {
            el.classList.remove('is-playing');
            const nextIdx = idx + 1;
            if (nextIdx < sentEls.length) {
              st._shadowLoopTimer = setTimeout(() => {
                if (st._shadowPlaySeq !== mySeq) return;
                playShadowSentenceAt(sentEls, nextIdx, po);
              }, 260);
            } else {
              st._shadowPlayingIdx = -1;
              st._shadowPlayingEl = null;
            }
            return;
          }
          if (po.allowLoop && st.shadowLoopSent) {
            el.classList.remove('is-playing');
            el.classList.add('is-repeat-pause');
            st._shadowRepeatPause = true;
            if (!el.querySelector('.sp-sent-repeat-badge')) {
              const badge = document.createElement('span');
              badge.className = 'sp-sent-repeat-badge';
              badge.textContent = '跟读中...';
              el.appendChild(badge);
            }
            st._shadowLoopTimer = setTimeout(() => {
              if (st._shadowPlaySeq !== mySeq || !st.shadowLoopSent || !el.isConnected) {
                stopShadowLocal(false);
                return;
              }
              playShadowSentenceAt(sentEls, idx, po);
            }, 1800);
            return;
          }
          el.classList.remove('is-playing');
          st._shadowPlayingIdx = -1;
          st._shadowPlayingEl = null;
        },
        onError: () => {
          if (st._shadowPlaySeq !== mySeq) return;
          stopShadowLocal(false);
        }
      });
      if (res && res.ok === false) {
        stopShadowLocal(false);
      }
    };

    const bindClickableSentGroup = (rootEl, allowLoop) => {
      if (!rootEl) return [];
      const sentEls = Array.from(rootEl.querySelectorAll('.sp-shadow-sent'));
      sentEls.forEach((el, idx) => {
        const trigger = e => {
          if (e && e.target && e.target.closest('.sp-cloze-blank, .dict-inline-btn, .sp-sent-echo-btn, [data-sp-sent-echo], [data-phon-tip]')) return;
          if (el.classList.contains('is-playing') || el.classList.contains('is-repeat-pause')) {
            stopShadowLocal(true);
            return;
          }
          playShadowSentenceAt(sentEls, idx, { mode: 'single', allowLoop: Boolean(allowLoop) });
        };
        el.addEventListener('click', trigger);
        el.addEventListener('keydown', e => {
          if (e.target === el && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            trigger(e);
          }
        });
      });
      return sentEls;
    };

    const shadowCardEl = byId('sp-shadow-card');
    const shadowSentEls = bindClickableSentGroup(shadowCardEl, true);
    host.querySelectorAll('.sp-model-sents').forEach(modelBox => bindClickableSentGroup(modelBox, false));

    // Per-Sentence 3-6s Micro-Echo bindings ([data-sp-sent-echo] + #sp-sent-echo-host)
    const refreshSentEchoHostDom = () => {
      const echoHost = byId('sp-sent-echo-host');
      if (!echoHost) return;
      echoHost.innerHTML = renderActiveShadowSentEchoHtml(card, st);
      bindSentEchoHostActions(echoHost);
    };
    const bindSentEchoHostActions = scope => {
      if (!scope) return;
      const abBtn = scope.querySelector ? scope.querySelector('[data-sent-echo-ab]') : byId('btn-sp-sent-echo-ab');
      if (abBtn && !abBtn.dataset.seBound) {
        abBtn.dataset.seBound = '1';
        abBtn.addEventListener('click', e => {
          e.stopPropagation();
          const sKey = abBtn.dataset.sentEchoAb || '';
          const recObj = st.sentEchoByKey && st.sentEchoByKey[sKey];
          const eng = getSpeakingEchoEngineSafe();
          if (!eng || !recObj || !recObj.blob || typeof eng.playAbEcho !== 'function') return;
          stopShadowLocal(false);
          eng.playAbEcho({
            key: sKey,
            text: recObj.text,
            refBlob: recObj.refBlob || null,
            userBlob: recObj.blob,
            userTrimmedBlob: recObj.trimmedBlob || null,
            rate: Number(st.shadowRate) === 0.85 ? 0.85 : 1.0,
            gapMs: 280,
            onStage: stage => {
              abBtn.classList.toggle('is-playing', stage !== 'idle');
              abBtn.textContent = stage === 'native' ? '🔊 原声中...' : (stage === 'self' ? '🎙️ 自录中...' : '🔁 原声→自录 A/B');
            }
          });
        });
      }
      const selfBtn = scope.querySelector ? scope.querySelector('[data-sent-echo-self]') : byId('btn-sp-sent-echo-self');
      if (selfBtn && !selfBtn.dataset.seBound) {
        selfBtn.dataset.seBound = '1';
        selfBtn.addEventListener('click', e => {
          e.stopPropagation();
          const sKey = selfBtn.dataset.sentEchoSelf || '';
          const recObj = st.sentEchoByKey && st.sentEchoByKey[sKey];
          const eng = getSpeakingEchoEngineSafe();
          if (eng && recObj && recObj.blob && typeof eng.playUserBlob === 'function') {
            eng.playUserBlob(recObj.trimmedBlob || recObj.blob);
          }
        });
      }
    };
    bindSentEchoHostActions(byId('sp-sent-echo-host'));

    if (shadowCardEl) {
      shadowCardEl.querySelectorAll('[data-sp-sent-echo]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (st.isRecording) { showToast('整问录音进行中，请先停止后再单句秒录'); return; }
          const sentIdx = Math.max(0, Number(btn.dataset.spSentEcho) || 0);
          const sentEl = btn.closest('.sp-shadow-sent');
          const cleanSent = (btn.dataset.spSentText || (sentEl && (sentEl.dataset.shadowSentText || sentEl.dataset.speakSent)) || '').trim();
          const sKey = buildShadowSentEchoKey(card, st, sentIdx);
          const eng = getSpeakingEchoEngineSafe();
          if (!eng || typeof eng.startRecord !== 'function') {
            showToast('当前环境麦克风不可用，请点击句子跟读');
            return;
          }
          if (typeof eng.isAcquiring === 'function' && eng.isAcquiring() && typeof eng.getActiveKey === 'function' && eng.getActiveKey() === sKey) {
            return;
          }
          if (typeof eng.isRecording === 'function' && eng.isRecording()) {
            const wasSame = typeof eng.getActiveKey === 'function' && eng.getActiveKey() === sKey;
            if (wasSame) {
              eng.stopRecord();
              return;
            }
            if (typeof eng.abortRecord === 'function') eng.abortRecord();
            else eng.stopRecord();
            resetStudioEchoBtnsIdle();
          }
          stopShadowLocal(true);
          if (cleanSent && typeof loadRefRhythmBarsForText === 'function') {
            try { loadRefRhythmBarsForText(cleanSent, typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB'); } catch (e2) {}
          }
          st._lastActiveShadowIdx = sentIdx;
          const snapCardId = card && card.id;
          const snapQIdx = st.qIdx;
          const snapStanceIdx = st.shadowStanceIdx;
          const isSentStillActive = () => currentModule === 'speaking' && currentView === 'train' && st.mode === 'studio' && st.activeCardId === snapCardId && st.qIdx === snapQIdx && st.shadowStanceIdx === snapStanceIdx;
          eng.startRecord({
            key: sKey,
            maxSec: 8,
            autoStopOnSilence: getSpeakingEchoPref(st, 'speakingEchoAutoStop', true),
            silenceStopMs: 1000,
            onAbort: () => {
              btn.classList.remove('is-recording', 'is-acquiring');
              btn.removeAttribute('aria-busy');
              const hasTake = Boolean(st.sentEchoByKey && st.sentEchoByKey[sKey]);
              btn.textContent = hasTake ? '🎙️ 重录' : '🎙️ 秒录';
              const dockRec = byId('btn-sp-dock-rec');
              if (dockRec && !st.isRecording) {
                dockRec.classList.remove('is-recording');
                const ico = dockRec.querySelector('.sp-dock-ico');
                const lbl = dockRec.querySelector('.sp-dock-lbl');
                if (ico) ico.textContent = '🎙️';
                if (lbl) lbl.textContent = '录音 / 停止';
              }
            },
            onAcquiring: () => {
              btn.classList.add('is-acquiring');
              btn.setAttribute('aria-busy', 'true');
              btn.textContent = '⏳...';
            },
            onReady: () => {
              btn.classList.remove('is-acquiring');
              btn.removeAttribute('aria-busy');
              btn.classList.add('is-recording');
              btn.textContent = '⏹ 0.0s';
              const dockRec = byId('btn-sp-dock-rec');
              if (dockRec) {
                dockRec.classList.add('is-recording');
                const ico = dockRec.querySelector('.sp-dock-ico');
                const lbl = dockRec.querySelector('.sp-dock-lbl');
                if (ico) ico.textContent = '⏹';
                if (lbl) lbl.textContent = '停止秒录';
              }
            },
            onTick: tick => {
              const info = extractEchoTickInfo(tick);
              btn.textContent = `⏹ ${info.displaySec}s`;
            },
            onStop: res => {
              btn.classList.remove('is-recording', 'is-acquiring');
              btn.removeAttribute('aria-busy');
              if (!isSentStillActive()) return;
              if (!res || !res.blob) {
                btn.textContent = '🎙️ 秒录';
                return;
              }
              if (!st.sentEchoByKey || typeof st.sentEchoByKey !== 'object') st.sentEchoByKey = {};
              const recObj = {
                blob: res.blob,
                trimmedBlob: res.trimmedBlob || null,
                durationSec: res.durationSec || 0,
                rawDurationSec: res.rawDurationSec || res.durationSec || 0,
                activeSpeechSec: res.activeSpeechSec || 0,
                hasSpeech: res.hasSpeech !== false,
                acoustic: res.acoustic || null,
                envelopeBars: res.envelopeBars || (res.envelope && res.envelope.bars) || null,
                envelope: res.envelope || null,
                text: cleanSent,
                sentIdx
              };
              st.sentEchoByKey[sKey] = recObj;
              st._activeShadowEchoKey = sKey;
              btn.classList.add('has-take', 'has-echo');
              btn.textContent = '🎙️ 重录';
              const sentSpeechDetected = recObj.hasSpeech !== false && !(recObj.acoustic && recObj.acoustic.speechPct === 0);
              if (sentSpeechDetected) {
                recordSpeakingOralPractice(1, { kind: 'shadow_sent_echo', granularity: 'sentence', cardId: card && card.id, qIdx: st.qIdx, sentIdx });
                triggerSpeakingEchoAssess(recObj, {
                  echoKey: sKey,
                  targetText: cleanSent,
                  rawWord: cleanSent.slice(0, 48),
                  mode: 'sentence',
                  skipSrsWeakBump: true,
                  isStillValid: () => isSentStillActive() && st.sentEchoByKey && st.sentEchoByKey[sKey] === recObj,
                  onUpdate: () => { if (isSentStillActive()) refreshSentEchoHostDom(); }
                });
              }
              refreshSentEchoHostDom();
              loadRefRhythmForEchoAsync(cleanSent, recObj, () => {
                if (isSentStillActive()) {
                  refreshSentEchoHostDom();
                }
              });
              const dockRec = byId('btn-sp-dock-rec');
              if (dockRec) {
                dockRec.classList.remove('is-recording');
                const ico = dockRec.querySelector('.sp-dock-ico');
                const lbl = dockRec.querySelector('.sp-dock-lbl');
                if (ico) ico.textContent = '🎙️';
                if (lbl) lbl.textContent = '录音 / 停止';
              }
              const dockEcho = byId('btn-sp-dock-echo');
              if (dockEcho) {
                dockEcho.classList.add('is-echo-active');
                const lbl = dockEcho.querySelector('.sp-dock-lbl');
                if (lbl) lbl.textContent = 'A/B 对听';
              }
            },
            onError: err => {
              btn.classList.remove('is-recording', 'is-acquiring');
              btn.removeAttribute('aria-busy');
              btn.textContent = '🎙️ 秒录';
              showToast((err && err.message) ? `麦克风提示：${err.message}` : '麦克风启动失败，请检查录音权限');
            }
          });
        });
      });
    }

    const activeShadow = st.practiceMode === 'shadow' ? getActiveShadowScript(card, st) : null;
    if (activeShadow) {
      onClick('btn-sh-tts-slow', () => {
        st.shadowRate = 0.85;
        updateShadowRateButtons();
        if (shadowSentEls.length) playShadowSentenceAt(shadowSentEls, 0, { mode: 'sequence', rate: 0.85 });
        else speakText(activeShadow.text, { rate: 0.85 });
      });
      onClick('btn-sh-tts-norm', () => {
        st.shadowRate = 1.0;
        updateShadowRateButtons();
        if (shadowSentEls.length) playShadowSentenceAt(shadowSentEls, 0, { mode: 'sequence', rate: 1.0 });
        else speakText(activeShadow.text, { rate: 1.0 });
      });
      onClick('btn-sp-shadow-loop', () => {
        st.shadowLoopSent = !st.shadowLoopSent;
        const loopBtn = byId('btn-sp-shadow-loop');
        if (loopBtn) {
          loopBtn.classList.toggle('btn-accent-soft', st.shadowLoopSent);
          loopBtn.classList.toggle('is-loop-on', st.shadowLoopSent);
          loopBtn.setAttribute('aria-pressed', st.shadowLoopSent ? 'true' : 'false');
          loopBtn.textContent = st.shadowLoopSent ? '🔁 单句循环: 开' : '🔁 单句循环';
        }
        if (!st.shadowLoopSent && st._shadowRepeatPause) {
          stopShadowLocal(false);
        }
      });
    }
    onClick('btn-sh-cloze', () => {
      stopShadowLocal(true);
      st.shadowCloze = !st.shadowCloze;
      st.shadowPeeked = new Set();
      renderTrainerStageOnly('speaking');
    });
    host.querySelectorAll('[data-sh-peek]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const si = Number(btn.dataset.shPeek), w = btn.dataset.shW || '';
      if (!(st.shadowPeeked instanceof Set)) st.shadowPeeked = new Set();
      const on = !st.shadowPeeked.has(si);
      on ? st.shadowPeeked.add(si) : st.shadowPeeked.delete(si);
      btn.classList.toggle('is-open', on);
      btn.textContent = on ? w : '_'.repeat(Math.min(8, Math.max(4, w.length)));
    }));
    if (card) onClick('btn-sp-examiner-tts', () => { stopShadowLocal(false); speakText(activeQ, { rate: 1.0 }); });
    onClick('btn-sp-peek-text', () => {
      if (!st.blindListen) { st.blindListen = true; st.qTextRevealed = false; } else st.qTextRevealed = !st.qTextRevealed;
      renderTrainerStageOnly('speaking');
    });
    onClick('btn-sp-toggle-hints', () => { st.hintsOpen = !st.hintsOpen; renderTrainerStageOnly('speaking'); });
    const switchSpeakingQuestionIdx = (qi, extraAfter) => {
      if (qi === st.qIdx || qi < 0 || qi >= questions.length) return;
      stopShadowLocal(true);
      cancelSpeakingEchoSafe(true);
      cleanupSpeakingResources({ keepUsedPhrases: true });
      if (typeof stopAllAudio === 'function') stopAllAudio();
      st.qIdx = qi;
      st._lastActiveShadowIdx = 0;
      applySpeakingCardDefaults(card, { keepQuestion: true, keepBlind: true });
      if (!st._isFlashHandoff) {
        drawSpeakingPhrases(typeof getMergedData === 'function' ? getMergedData() : data, card, { keepUsedPhrases: true, onQuestionSwitch: true });
      }
      const nextSlot = getSpeakingAudioSlotKey(card, qi);
      st.asrStatus = (st.asrStatusBySlot && st.asrStatusBySlot[nextSlot]) || 'idle';
      st.asrErrorCode = (st.asrErrorCodeBySlot && st.asrErrorCodeBySlot[nextSlot]) || '';
      if (typeof extraAfter === 'function') extraAfter();
      preloadSpeakingTopicAudio(nextSlot);
      renderTrainerStageOnly('speaking');
    };
    host.querySelectorAll('[data-sp-qidx]').forEach(btn => btn.addEventListener('click', () => {
      switchSpeakingQuestionIdx(Number(btn.dataset.spQidx) || 0);
    }));
    host.querySelectorAll('[data-sp-jump-q]').forEach(btn => btn.addEventListener('click', () => {
      const targetIdx = Number(btn.dataset.spJumpQ);
      const targetTab = btn.dataset.spJumpTab || st.studyTab || 'models';
      if (!isNaN(targetIdx) && targetIdx >= 0) {
        switchSpeakingQuestionIdx(targetIdx, () => {
          st.studyTab = targetTab;
          st.studyDrawerOpen = true;
          st._scrollStudyIntoView = true;
        });
      }
    }));
    host.querySelectorAll('[data-sp-jump-slot]').forEach(btn => btn.addEventListener('click', () => {
      const targetIdx = Number(btn.dataset.spJumpSlot);
      if (!isNaN(targetIdx) && targetIdx >= 0) {
        switchSpeakingQuestionIdx(targetIdx, () => {
          st.studyTab = 'feedback';
          st.studyDrawerOpen = true;
          st._scrollStudyIntoView = true;
        });
      }
    }));
    host.querySelectorAll('[data-sp-fb-scope]').forEach(btn => btn.addEventListener('click', () => {
      const nextScope = btn.dataset.spFbScope === 'topic' ? 'topic' : 'single';
      if (st.fbScopeView === nextScope) return;
      st.fbScopeView = nextScope;
      renderTrainerStageOnly('speaking');
    }));
    const studyDrawer = byId('sp-study-drawer');
    if (studyDrawer) {
      studyDrawer.addEventListener('toggle', () => {
        st.studyDrawerOpen = studyDrawer.open;
        if (typeof scheduleViewSnapshot === 'function') scheduleViewSnapshot(400);
        else if (typeof saveViewSnapshot === 'function') saveViewSnapshot();
        if (studyDrawer.open) studyDrawer.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
      if (st._scrollStudyIntoView && studyDrawer.open) {
        st._scrollStudyIntoView = false;
        studyDrawer.scrollIntoView({ block: 'end' });
      }
    }
    host.querySelectorAll('[data-sp-study-tab]').forEach(btn => btn.addEventListener('click', () => { st.studyTab = btn.dataset.spStudyTab || 'models'; st.studyDrawerOpen = true; st._scrollStudyIntoView = true; renderTrainerStageOnly('speaking'); }));
    onClick('btn-sp-open-fb-tab', () => { st.studyTab = 'feedback'; st.studyDrawerOpen = true; st._scrollStudyIntoView = true; renderTrainerStageOnly('speaking'); });
    const prepTa = byId('sp-prep-scratchpad');
    if (prepTa && card) prepTa.addEventListener('input', () => { st.prepNotes[card.id] = prepTa.value; });

    if (!(st.sessionAwardedPhrases instanceof Set)) st.sessionAwardedPhrases = new Set();
    const syncSpeakingChipRetryDom = (chip, w) => {
      if (!chip) return;
      const entry = ensureSpeakingWrongMap(st)[String(w || '').trim().toLowerCase()] || null;
      chip.classList.toggle('is-retry', Boolean(entry));
      let pill = chip.querySelector('.sp-chip-retry');
      if (entry) {
        if (!pill) {
          pill = document.createElement('span');
          const topEl = chip.querySelector('.phrase-chip-top');
          if (topEl && topEl.nextSibling) chip.insertBefore(pill, topEl.nextSibling);
          else chip.appendChild(pill);
        }
        pill.className = `kind-pill is-wrong-retry${entry.okCount > 0 ? ' is-wrong-progress' : ''} sp-chip-retry`;
        pill.textContent = entry.okCount > 0 ? `🔁 巩固 ${entry.okCount}/2` : '🔁 错词 0/2';
      } else if (pill) {
        pill.remove();
      }
    };
    const setPhraseChipEn = (enEl, w, used) => {
      if (!enEl) return;
      const phMode = resolveSpeakingPhoneticsModeLocal(st, 'showPhonetics');
      const pTargets = (phMode === 'focus' && typeof getPersonalPronunciationTargetWords === 'function')
        ? getPersonalPronunciationTargetWords(getMergedData())
        : null;
      if (phMode !== 'clean' && typeof updateSpeakingPhraseChipEnEl === 'function') {
        updateSpeakingPhraseChipEnEl(enEl, w, used, true, { mode: phMode, personalTargets: pTargets });
      } else {
        enEl.textContent = (used ? '✓ ' : '○ ') + w;
      }
    };
    const markPhraseUsedInDom = (w, m, silent) => {
      const res = markSpeakingPhraseUsed(w, m, silent);
      if (!res || !res.changed) return false;
      const chip = host.querySelector(`[data-use-phrase="${CSS.escape(w)}"]`);
      if (chip) {
        chip.classList.add('is-used');
        setPhraseChipEn(chip.querySelector('.phrase-chip-en'), w, true);
        syncSpeakingChipRetryDom(chip, w);
      }
      const fresh = getMergedData();
      updateTrainerChromeBadges(fresh, 'speaking');
      if (typeof refreshModuleCheckpointStrip === 'function') refreshModuleCheckpointStrip('speaking');
      const cntEl = byId('sp-used-count');
      if (cntEl) cntEl.textContent = String(st.activePhrases.filter(p => st.usedPhrases.has(p.w)).length);
      return true;
    };
    const autoLightChunksFromText = txt => {
      const lower = String(txt || '').toLowerCase();
      if (!lower) return;
      if (!st.autoUsedPhrasesBySlot || typeof st.autoUsedPhrasesBySlot !== 'object') st.autoUsedPhrasesBySlot = {};
      if (!(st.autoUsedPhrasesBySlot[slotKey] instanceof Set)) st.autoUsedPhrasesBySlot[slotKey] = new Set();
      st.activePhrases.forEach(ph => {
        if (matchPhraseInTranscript(ph.w, lower)) {
          st.autoUsedPhrasesBySlot[slotKey].add(ph.w);
          markPhraseUsedInDom(ph.w, ph.m, true);
        }
      });
    };
    const trInput = byId('sp-transcript-input');
    if (trInput) trInput.addEventListener('input', () => {
      if (!st.transcripts) st.transcripts = {};
      st.transcripts[slotKey] = trInput.value;
      autoLightChunksFromText(trInput.value);
      const hasTxt = Boolean(String(trInput.value || '').trim());
      const hintEl = byId('sp-asr-status-hint');
      if (hintEl && hasTxt && !st.isRecording) hintEl.hidden = true;
      const fillBtn = byId('btn-sp-fill-ai-verbatim');
      if (fillBtn) fillBtn.style.display = hasTxt ? 'none' : '';
    });
    const selfCheckDetails = byId('sp-local-selfcheck-details');
    if (selfCheckDetails) {
      selfCheckDetails.addEventListener('toggle', () => { st.localSelfCheckOpen = selfCheckDetails.open; });
    }
    onClick('btn-sp-fill-ai-verbatim', () => {
      const freshData = typeof getMergedData === 'function' ? getMergedData() : data;
      const fbResFresh = (card && typeof resolveSpeakingFeedbackForSlot === 'function')
        ? resolveSpeakingFeedbackForSlot(freshData, card.id, slotKey, card)
        : null;
      const fb = fbResFresh ? fbResFresh.singleFb : (card && typeof getExaminerFeedback === 'function' ? getExaminerFeedback(freshData, card.id) : null);
      const verbatim = fb ? String(fb.verbatimTranscript || fb.verbatim_transcript || fb.audioTranscript || '').trim() : '';
      if (!verbatim) { showToast('当前问位暂无已导入的 AI 考官逐字稿'); return; }
      if (!st.transcripts) st.transcripts = {};
      st.transcripts[slotKey] = verbatim;
      if (trInput) trInput.value = verbatim;
      autoLightChunksFromText(verbatim);
      const dur = (st.recordedSlots && st.recordedSlots[slotKey] && st.recordedSlots[slotKey].durationSec) || st.recSeconds || getSpeakingTimerElapsedSec(st);
      if (!st.localDiagBySlot) st.localDiagBySlot = {};
      st.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({ card, part, slotKey, qIdx: st.qIdx, transcript: verbatim, durationSec: dur, acousticStats: (st.acousticBySlot && st.acousticBySlot[slotKey]) || null, targetPhrases: st.activePhrases, referenceScript: st.practiceMode === 'shadow' ? getActiveShadowScript(card, st) : null });
      if (!st.asrStatusBySlot) st.asrStatusBySlot = {};
      if (!st.asrErrorCodeBySlot) st.asrErrorCodeBySlot = {};
      st.asrStatus = 'ok';
      st.asrErrorCode = '';
      st.asrStatusBySlot[slotKey] = 'ok';
      st.asrErrorCodeBySlot[slotKey] = '';
      st.localSelfCheckOpen = true;
      if (!st.isRecording) renderTrainerStageOnly('speaking');
      showToast('✨ 已填入 AI 考官逐字稿，并刷新词块命中与本地体检！');
    });
    onClick('btn-sp-run-check', () => {
      const tr = (st.transcripts && st.transcripts[slotKey]) || '';
      autoLightChunksFromText(tr);
      const dur = (st.recordedSlots && st.recordedSlots[slotKey] && st.recordedSlots[slotKey].durationSec) || st.recSeconds || getSpeakingTimerElapsedSec(st);
      if (!st.localDiagBySlot) st.localDiagBySlot = {};
      st.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({ card, part, slotKey, qIdx: st.qIdx, transcript: tr, durationSec: dur, acousticStats: (st.acousticBySlot && st.acousticBySlot[slotKey]) || null, targetPhrases: st.activePhrases, referenceScript: st.practiceMode === 'shadow' ? getActiveShadowScript(card, st) : null });
      st.localSelfCheckOpen = true;
      if (!st.isRecording) renderTrainerStageOnly('speaking');
      showToast(st.isRecording ? '录音进行中，停止后将显示本地体检结果' : '🩺 本地初步体检已更新！');
    });
    bindTrainerSpeakBtns(host);

    const toggleSpeakingPhraseChip = btn => {
      const w = btn.dataset.usePhrase, m = btn.dataset.useM || '', enEl = btn.querySelector('.phrase-chip-en');
      if (st.usedPhrases.has(w)) {
        st.usedPhrases.delete(w); btn.classList.remove('is-used');
        if (st.manualUsedPhrases instanceof Set) st.manualUsedPhrases.delete(w);
        if (st.autoUsedPhrasesBySlot && st.autoUsedPhrasesBySlot[slotKey] instanceof Set) st.autoUsedPhrasesBySlot[slotKey].delete(w);
        setPhraseChipEn(enEl, w, false);
        const cntEl = byId('sp-used-count');
        if (cntEl) cntEl.textContent = String(st.activePhrases.filter(p => st.usedPhrases.has(p.w)).length);
      } else {
        if (!(st.manualUsedPhrases instanceof Set)) st.manualUsedPhrases = new Set();
        st.manualUsedPhrases.add(w);
        markPhraseUsedInDom(w, m, false);
      }
    };
    host.querySelectorAll('[data-miss-phrase]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const w = btn.dataset.missPhrase || '';
        const m = btn.dataset.missM || '';
        const tip = btn.dataset.missTip || '';
        markSpeakingPhraseMissed({ w, m, tip }, false);
        const chip = btn.closest('[data-use-phrase]');
        if (chip) {
          chip.classList.remove('is-used');
          setPhraseChipEn(chip.querySelector('.phrase-chip-en'), w, false);
          syncSpeakingChipRetryDom(chip, w);
        }
        const cntEl = byId('sp-used-count');
        if (cntEl) cntEl.textContent = String(st.activePhrases.filter(p => st.usedPhrases.has(p.w)).length);
      });
    });
    host.querySelectorAll('[data-use-phrase]').forEach(btn => {
      btn.addEventListener('click', e => { if (!e.target || !e.target.closest('[data-speak], [data-speak-word], [data-miss-phrase], [data-open-dict], [data-open-visual-lex], [data-wf-more], .wf-strip, [data-phon-tip]')) toggleSpeakingPhraseChip(btn); });
      btn.addEventListener('keydown', e => { if (e.target === btn && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleSpeakingPhraseChip(btn); } });
    });

    bindSpeakingTimerControls(host, card, { presetAttr: 'data-timer-preset', badgeId: 'sp-phase-pill', prepInputId: 'sp-prep-scratchpad', onRefresh: () => renderTrainerStageOnly('speaking') });
    const startStudioRec = () => {
      if (!card) return;
      cancelSpeakingEchoSafe(true);
      startSpeakingRecordingSession(card, slotKey, {
        badgeId: 'sp-phase-pill', isExam: false, stopBtnId: 'btn-rec-stop', transcriptId: 'sp-transcript-input', targetPhrases: st.activePhrases, onTranscriptLive: autoLightChunksFromText,
        isStillActive: () => currentModule === 'speaking' && currentView === 'train' && !(typeof examState !== 'undefined' && examState.active),
        onRefresh: () => renderTrainerStageOnly('speaking')
      });
    };
    if (card) onClick('btn-rec-start', startStudioRec);
    onClick('btn-rec-stop', () => { if (st.mediaRecorder && st.mediaRecorder.state !== 'inactive') { try { st.mediaRecorder.stop(); } catch (e) {} } });
    onClick('btn-rec-wav', () => triggerSpeakingAudioExport(slotKey));

    // Fallback LAN .wav upload binding ONLY when 05-exam-shell.js delegated handler is absent
    if (!(typeof document !== 'undefined' && document.__spLanUploadBound)) {
      const uploadLanBtn = byId('btn-rec-upload-lan') || (host.querySelector && host.querySelector('[data-sp-upload-lan]'));
      if (uploadLanBtn && card && !uploadLanBtn.dataset.lanUploadBound) {
        uploadLanBtn.dataset.lanUploadBound = '1';
        uploadLanBtn.addEventListener('click', () => {
          if (typeof uploadSpeakingSlotToLan === 'function') {
            uploadSpeakingSlotToLan(card, slotKey);
          }
        });
      }
      const autoUploadChk = byId('chk-sp-auto-upload-lan');
      if (autoUploadChk && !autoUploadChk.dataset.lanUploadBound) {
        autoUploadChk.dataset.lanUploadBound = '1';
        autoUploadChk.addEventListener('change', () => {
          st.autoUploadLan = Boolean(autoUploadChk.checked);
          if (typeof saveUiMemory === 'function') saveUiMemory({ speakingAutoUploadLan: st.autoUploadLan });
        });
      }
    }

    // Sticky Mobile/iPad Bottom Dock bindings (.sp-mobile-dock)
    onClick('btn-sp-dock-slow', () => {
      if (shadowSentEls.length) {
        const idx = Math.max(0, Math.min(shadowSentEls.length - 1, Number(st._lastActiveShadowIdx) || 0));
        playShadowSentenceAt(shadowSentEls, idx, { mode: 'single', rate: 0.85, allowLoop: false });
      } else if (activeQ && typeof speakText === 'function') {
        stopShadowLocal(false);
        speakText(activeQ, { rate: 0.85 });
      }
    });
    onClick('btn-sp-dock-rec', () => {
      const eng = getSpeakingEchoEngineSafe();
      if (eng && typeof eng.isRecording === 'function' && eng.isRecording()) {
        eng.stopRecord();
        return;
      }
      if (st.isRecording) {
        if (st.mediaRecorder && st.mediaRecorder.state !== 'inactive') {
          try { st.mediaRecorder.stop(); } catch (e) {}
        }
        return;
      }
      startStudioRec();
    });
    onClick('btn-sp-dock-echo', () => {
      const eng = getSpeakingEchoEngineSafe();
      const sKey = st._activeShadowEchoKey;
      const sentRec = sKey && st.sentEchoByKey && st.sentEchoByKey[sKey];
      if (sentRec && sentRec.blob && eng && typeof eng.playAbEcho === 'function') {
        stopShadowLocal(false);
        eng.playAbEcho({
          key: sKey,
          text: sentRec.text,
          refBlob: sentRec.refBlob || null,
          userBlob: sentRec.blob,
          userTrimmedBlob: sentRec.trimmedBlob || null,
          rate: Number(st.shadowRate) === 0.85 ? 0.85 : 1.0,
          gapMs: 280
        });
        return;
      }
      if (st.recAudioBlob && eng && typeof eng.playUserBlob === 'function') {
        stopShadowLocal(false);
        eng.playUserBlob(st.recAudioBlob);
        return;
      }
      const audioEl = byId('speak-rec-audio');
      if (audioEl && typeof audioEl.play === 'function') {
        if (!audioEl.paused) { try { audioEl.pause(); } catch (e) {} }
        else { try { const p = audioEl.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
        return;
      }
      showToast('先点中间「🎙️ 录音」录一句，即可一键回放或 A/B 对听');
    });

    if (card) onClick('btn-sp-copy-prompt', () => copySpeakingGradingBundle(card, slotKey, questions, 'single'));
    if (card) onClick('btn-sp-copy-topic-prompt', () => copySpeakingGradingBundle(card, slotKey, questions, 'topic'));
    const hasMultiQCard = part !== 'P2' && questions.length > 1;
    const curQLabel = hasMultiQCard ? `Q${st.qIdx + 1}` : '';
    host.querySelectorAll('[data-open-sf-modal]').forEach(btn => btn.addEventListener('click', () => {
      openSpeakingFeedbackModal(btn.dataset.openSfModal, btn.dataset.sfMod || 'speaking', {
        slotKey: btn.dataset.sfSlot || slotKey,
        scope: btn.dataset.sfScope || '',
        qLabel: btn.dataset.sfQlabel || curQLabel,
        hasMultiQ: hasMultiQCard
      });
    }));
    const saveSessBtn = byId('btn-sp-save-session');
    if (saveSessBtn && card) saveSessBtn.addEventListener('click', () => saveSpeakingAttemptSession(card, slotKey, questions, {
      onAfterSave: () => { if (!st.isRecording) renderTrainerStageOnly('speaking'); }
    }));
    if (typeof hydrateSpeakingIpaDom === 'function') hydrateSpeakingIpaDom(host);
  }

  function bindSpeakingTrainer(container, data) {
    const st = trainerState.speaking;
    if (st.mode !== 'studio') {
      bindSpeakingFlashTrack(container, data);
      return;
    }
    bindTrainerStageBadge(container, 'speaking');
    bindSpeakingTrackSwitcher(container, data);
    bindTrainerPreviewToggleBtn('speaking', st, '');
    const cards = getSpeakingCuePool(data);
    const card = cards[st.cardIdx] || cards[0];
    const part = detectSpeakingPart(card);

    const starterBtn = byId('btn-speak-toggle-starters');
    if (starterBtn) starterBtn.addEventListener('click', () => {
      if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
      cancelSpeakingEchoSafe(true);
      cleanupSpeakingResources();
      st.includeStarters = !st.includeStarters;
      st.cardIdx = 0;
      st.activeCardId = null;
      st._isFlashHandoff = false;
      if (st.phraseSource === 'pack') {
        st.phraseSource = 'topic';
        st._phraseSourceExplicit = false;
      }
      renderAll();
    });
    const cardSel = byId('speak-card-sel');
    if (cardSel) cardSel.addEventListener('change', () => {
      if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
      cancelSpeakingEchoSafe(true);
      cleanupSpeakingResources();
      if (typeof stopAllAudio === 'function') stopAllAudio();
      st.cardIdx = Number(cardSel.value) || 0;
      st.activeCardId = null;
      st._lastActiveShadowIdx = 0;
      st._isFlashHandoff = false;
      const nextCard = cards[st.cardIdx] || cards[0];
      if (st.phraseSource === 'pack' && nextCard && Array.isArray(nextCard.idioms) && nextCard.idioms.length) {
        st.phraseSource = 'topic';
        st._phraseSourceExplicit = false;
      }
      renderAll();
    });
    const packSel = byId('speak-pack-sel');
    if (packSel) packSel.addEventListener('change', () => {
      const freshData = getMergedData();
      const freshCards = getSpeakingCuePool(freshData);
      const freshCard = freshCards[st.cardIdx] || freshCards[0];
      st.packId = packSel.value;
      st.phraseSource = 'pack';
      st._phraseSourceExplicit = true;
      st._isFlashHandoff = false;
      const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(freshData, 'speaking') : null;
      const cpPartId = getCpPartId(cp);
      st.manualSourceLock = Boolean(cpPartId && st.packId !== cpPartId);
      drawSpeakingPhrases(freshData, freshCard);
      renderAll();
    });
    onClickId('btn-sp-mode-shadow', () => {
      if (st.isRecording) { showToast('录音中，请先停止'); return; }
      cancelSpeakingEchoSafe(true);
      if (typeof stopSpeakingShadowPlayback === 'function') stopSpeakingShadowPlayback(st, { stopAudio: true });
      st.practiceMode = st.practiceMode === 'shadow' ? 'blind' : 'shadow';
      st.shadowCloze = false; st.shadowPeeked = new Set();
      if (part === 'P2' && !st.timerRunning) {
        const ss = Number(st.speakSecTarget) || 120;
        const sh = st.practiceMode === 'shadow';
        st.autoChain = !sh; st.phase = sh ? 'speak' : 'prep'; st.timerMode = 'down';
        st.timerPreset = st.timerLeft = sh ? ss : 60; st.timerElapsed = st.timerOvertime = 0;
      }
      renderAll();
    });
    onClickId('btn-sp-blind', () => { st.blindListen = !st.blindListen; st.qTextRevealed = !st.blindListen; renderAll(); });

    bindSpeakingStudioStage(byId('trainer-stage-host') || container, data);
  }

  // =========================================================================
  // V25 Keyboard Blind-Spot Completion:
  //   1. Reading `match` (1–9 left, A–I right, Arrow navigation + Enter/Space)
  //   2. Writing `translation` (Ctrl+Enter save/reveal, Alt+ArrowLeft/Right step)
  // =========================================================================
  if (typeof document !== 'undefined' && !window.__folioV25TrainerKeyBound) {
    window.__folioV25TrainerKeyBound = true;
    document.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (typeof currentView === 'undefined' || currentView !== 'train') return;
      if (typeof examState !== 'undefined' && examState && examState.active) return;
      const cdOpen = typeof isCdExamOverlayOpen === 'function'
        ? isCdExamOverlayOpen()
        : Boolean(document.getElementById('cd-exam-overlay'));
      if (cdOpen) return;
      if (typeof isAnyModalOpen === 'function' && isAnyModalOpen()) return;

      const ae = document.activeElement;
      const tag = (ae && ae.tagName) ? ae.tagName.toUpperCase() : '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(ae && ae.isContentEditable);
      const isInteractiveFocus = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY';

      // 1. Writing Translation: Ctrl/Cmd+Enter (check/save), Ctrl+Alt+ArrowLeft/Right (all platforms),
      //    Windows Alt+ArrowLeft/Right (!shiftKey), and blurred ArrowLeft/Right (never hijack Apple Option+Arrow word nav!)
      if (currentModule === 'writing' && trainerState && trainerState.writing && trainerState.writing.mode === 'translation') {
        const stW = trainerState.writing;
        if (stW.exitConfirmOpen || stW.previewOpen) return;
        const allowInTarget = !isTyping || (ae && ae.id === 'write-trans-input');
        if (!allowInTarget) return;
        if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Enter') {
          e.preventDefault();
          e.stopImmediatePropagation();
          submitWritingTranslation(getMergedData());
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const isCtrlAltStep = e.ctrlKey && e.altKey && !e.metaKey && !e.shiftKey;
          const isWinAltStep = !_trIsApple() && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
          const isBlurredArrowStep = !isTyping && !isInteractiveFocus && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
          if (isCtrlAltStep || isWinAltStep || isBlurredArrowStep) {
            e.preventDefault();
            e.stopImmediatePropagation();
            stepWritingTranslation(getMergedData(), e.key === 'ArrowLeft' ? -1 : 1);
            return;
          }
        }
        return;
      }

      // 2. Reading Paraphrase Match: 1-9 (left), A-I (right, with e.code KeyA..KeyI fallback), Arrow keys + Enter/Space
      if (currentModule === 'reading' && trainerState && trainerState.reading && trainerState.reading.mode === 'match') {
        if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;
        const stR = trainerState.reading;
        if (stR.exitConfirmOpen || stR.previewOpen || !Array.isArray(stR.matchRound) || !stR.matchRound.length) return;
        const doneRound = stR.matchedIds && stR.matchedIds.size >= stR.matchRound.length;
        if (doneRound) {
          if (e.key === 'Enter' && !isInteractiveFocus) {
            e.preventDefault();
            e.stopImmediatePropagation();
            initReadingMatchRound(getMergedData());
            renderTrainerStageOnly('reading');
          }
          return;
        }

        const key = String(e.key || '');
        const keyLow = key.toLowerCase();

        // Digits 1..9 -> select left tile
        if (/^[1-9]$/.test(key)) {
          const idx = Number(key) - 1;
          const pair = stR.matchRound[idx];
          if (pair && !stR.matchedIds.has(pair.id)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
            clearMatchTimer(stR);
            stR.mismatchPair = null;
            stR._matchFocusCol = 'left';
            stR.selLeft = pair.id;
            if (stR.selRight) executeReadingMatchPair();
            else renderTrainerStageOnly('reading');
          }
          return;
        }

        // Letters A..I -> select right tile (with e.code KeyA..KeyI fallback)
        let letterIdx = -1;
        if (/^[a-i]$/.test(keyLow)) {
          letterIdx = keyLow.charCodeAt(0) - 97;
        } else if (typeof e.code === 'string' && /^Key([A-I])$/.test(e.code)) {
          letterIdx = e.code.charCodeAt(3) - 65;
        }
        if (letterIdx >= 0) {
          const rid = Array.isArray(stR.matchRightOrder) ? stR.matchRightOrder[letterIdx] : null;
          if (rid && !stR.matchedIds.has(rid)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
            clearMatchTimer(stR);
            stR.mismatchPair = null;
            stR._matchFocusCol = 'right';
            stR.selRight = rid;
            if (stR.selLeft) executeReadingMatchPair();
            else renderTrainerStageOnly('reading');
          }
          return;
        }

        // Arrow navigation across unmatched left/right tiles + Enter/Space confirm
        if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (drillTimer.pausedByReload) resumeDrillTimerFromReload();
          clearMatchTimer(stR);
          stR.mismatchPair = null;
          const openLeft = stR.matchRound.filter(p => !stR.matchedIds.has(p.id)).map(p => p.id);
          const openRight = (stR.matchRightOrder || []).filter(id => !stR.matchedIds.has(id));
          if (!openLeft.length || !openRight.length) return;
          if (key === 'ArrowLeft') {
            stR._matchFocusCol = 'left';
            if (!stR.selLeft || !openLeft.includes(stR.selLeft)) stR.selLeft = openLeft[0];
          } else if (key === 'ArrowRight') {
            stR._matchFocusCol = 'right';
            if (!stR.selRight || !openRight.includes(stR.selRight)) stR.selRight = openRight[0];
          } else {
            const col = stR._matchFocusCol === 'right' ? 'right' : 'left';
            const list = col === 'right' ? openRight : openLeft;
            const curId = col === 'right' ? stR.selRight : stR.selLeft;
            const curPos = list.indexOf(curId);
            const delta = key === 'ArrowDown' ? 1 : -1;
            const nextPos = curPos < 0 ? 0 : (curPos + delta + list.length) % list.length;
            if (col === 'right') stR.selRight = list[nextPos];
            else stR.selLeft = list[nextPos];
          }
          renderTrainerStageOnly('reading');
          return;
        }

        if ((key === 'Enter' || e.code === 'Space' || key === ' ') && !isInteractiveFocus && stR.selLeft && stR.selRight) {
          e.preventDefault();
          e.stopImmediatePropagation();
          executeReadingMatchPair();
        }
      }
    });
  }

  // Auto-close any open <details class="tch-kbd-pop"> on outside click or Escape/Cmd+.
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !window.__folioTchKbdPopCloseBound) {
    window.__folioTchKbdPopCloseBound = true;
    document.addEventListener('click', e => {
      if (typeof document.querySelectorAll !== 'function') return;
      const openPops = document.querySelectorAll('details.tch-kbd-pop[open]');
      if (!openPops || !openPops.length) return;
      for (let i = 0; i < openPops.length; i++) {
        const pop = openPops[i];
        if (!e.target || (typeof pop.contains === 'function' && !pop.contains(e.target))) {
          pop.removeAttribute('open');
        }
      }
    });
    document.addEventListener('keydown', e => {
      if (!e || e.__folioEscHandled || !_trIsEscKey(e) || typeof document.querySelectorAll !== 'function') return;
      const openPops = document.querySelectorAll('details.tch-kbd-pop[open]');
      if (!openPops || !openPops.length) return;
      e.__folioEscHandled = true;
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      else if (typeof e.stopPropagation === 'function') e.stopPropagation();
      for (let i = 0; i < openPops.length; i++) {
        openPops[i].removeAttribute('open');
      }
    });
  }
