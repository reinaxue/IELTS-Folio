  // =========================================================================
  // Exam-Date Reverse Pacing & Adaptive Study Scheme Engine (V5)
  // Single-Source-of-Truth Coordinator: computeAdaptivePacingSnapshot(data)
  // =========================================================================
  const DEFAULT_STUDY_PLAN = {
    examDate: '',
    planStartDate: '',
    targetOverall: 8.0,
    targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 },
    currentScores: { listening: null, reading: null, writing: null, speaking: null },
    vocabScope: 'T1+T2',
    scopeOverrides: {},
    stageOverrides: {},
    moduleStages: { listening: 'auto', reading: 'auto', writing: 'auto', speaking: 'auto' },
    aheadStrategy: 'rebalance',
    baselineTouched: {},
    studyDaysPerWeek: 6,
    sprintBufferDays: 7,
    weekdayMinutes: 120,
    weekendMinutes: 240,
    dailyMinutesBudget: 154,
    dailyReviewCap: 16,
    dayOverrides: {},
    weekendNewPace: 'mock',
    dismissedAdviceSig: ''
  };

  const STAGE_FALLBACK_WEIGHTS = { T1: 16, T2: 14, T3: 11, T4: 11 };
  const TIER_ORDER = ['T1', 'T2', 'T3', 'T4'];
  const PACING_MOD_ORDER = ['listening', 'reading', 'writing', 'speaking'];
  const VALID_VOCAB_SCOPES_LIST = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
  const VALID_AHEAD_STRATEGIES_LIST = ['rebalance', 'keep_pace'];
  const VALID_CAPABILITY_STAGES_LIST = ['auto', 'foundation', 'consolidation', 'sprint'];
  const VALID_DAY_OVERRIDES_LIST = ['off', 'light'];
  const VALID_WEEKEND_NEW_PACES_LIST = ['mock', 'uniform'];

  function _isValidCalendarIso(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const parts = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return dt.getUTCFullYear() === parts[0] && (dt.getUTCMonth() + 1) === parts[1] && dt.getUTCDate() === parts[2];
  }

  function normalizeDayOverrides(rawMap, todayOpt) {
    const out = {};
    if (!rawMap || typeof rawMap !== 'object') return out;
    const today = (typeof todayOpt === 'string' && _isValidCalendarIso(todayOpt)) ? todayOpt : getTodayIso();
    const cutoff60 = addDaysIso(today, -60);
    Object.keys(rawMap).sort().forEach(k => {
      if (!_isValidCalendarIso(k)) return;
      if (k < cutoff60) return;
      const v = rawMap[k];
      if (typeof v === 'string' && VALID_DAY_OVERRIDES_LIST.includes(v)) {
        out[k] = v;
      }
    });
    return out;
  }

  function getDayOverride(planOrData, isoDate) {
    const iso = isoDate || getTodayIso();
    if (!planOrData || typeof planOrData !== 'object') return '';
    const map = planOrData.dayOverrides ||
      (planOrData.studyPlan && planOrData.studyPlan.dayOverrides) ||
      (planOrData.meta && planOrData.meta.studyPlan && planOrData.meta.studyPlan.dayOverrides) ||
      null;
    if (!map || typeof map !== 'object') return '';
    const v = map[iso];
    return VALID_DAY_OVERRIDES_LIST.includes(v) ? v : '';
  }

  function _extractDayOverridesMap(planOrOverrides) {
    if (!planOrOverrides || typeof planOrOverrides !== 'object') return null;
    if (planOrOverrides.dayOverrides && typeof planOrOverrides.dayOverrides === 'object') {
      return planOrOverrides.dayOverrides;
    }
    if (planOrOverrides.studyPlan && planOrOverrides.studyPlan.dayOverrides && typeof planOrOverrides.studyPlan.dayOverrides === 'object') {
      return planOrOverrides.studyPlan.dayOverrides;
    }
    if (planOrOverrides.meta && planOrOverrides.meta.studyPlan && planOrOverrides.meta.studyPlan.dayOverrides && typeof planOrOverrides.meta.studyPlan.dayOverrides === 'object') {
      return planOrOverrides.meta.studyPlan.dayOverrides;
    }
    if (
      Object.prototype.hasOwnProperty.call(planOrOverrides, 'examDate') ||
      Object.prototype.hasOwnProperty.call(planOrOverrides, 'vocabScope') ||
      Object.prototype.hasOwnProperty.call(planOrOverrides, 'studyDaysPerWeek')
    ) {
      return null;
    }
    return planOrOverrides;
  }

  function isNoNewWordOverride(ov) {
    return ov === 'off' || ov === 'light';
  }

  function countOffDaysInRange(planOrOverrides, startIso, endIsoExclusive) {
    const map = _extractDayOverridesMap(planOrOverrides);
    if (!map || !startIso || !endIsoExclusive || startIso >= endIsoExclusive) return 0;
    let cnt = 0;
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (map[k] === 'off' && k >= startIso && k < endIsoExclusive) cnt++;
    }
    return cnt;
  }

  function countLightDaysInRange(planOrOverrides, startIso, endIsoExclusive) {
    const map = _extractDayOverridesMap(planOrOverrides);
    if (!map || !startIso || !endIsoExclusive || startIso >= endIsoExclusive) return 0;
    let cnt = 0;
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (map[k] === 'light' && k >= startIso && k < endIsoExclusive) cnt++;
    }
    return cnt;
  }

  function countNoNewWordDaysInRange(planOrOverrides, startIso, endIsoExclusive) {
    const map = _extractDayOverridesMap(planOrOverrides);
    if (!map || !startIso || !endIsoExclusive || startIso >= endIsoExclusive) return 0;
    let cnt = 0;
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (isNoNewWordOverride(map[k]) && k >= startIso && k < endIsoExclusive) cnt++;
    }
    return cnt;
  }

  // Half-open [startIso, endIsoExclusive) effective calendar day split into weekday vs weekend days:
  // - 'off' and 'light' days carry 0 new-word weight.
  // - For studyDaysPerWeek < 7, explicit 'off'/'light' days consume the weekly planned rest budget
  //   (7 - studyDaysPerWeek) first per 7-day window; only unallocated rest days reduce active days.
  // - Independent of weekendNewPace so switching 'mock' -> 'uniform' can NEVER invert capacity.
  function computeEffectiveCalendarSplit(startIso, endIsoExclusive, overrides, studyDaysPerWeek) {
    if (!startIso || !endIsoExclusive || startIso >= endIsoExclusive) {
      return { effWdDays: 0, effWeDays: 0 };
    }
    const startEp = isoToDayEpoch(startIso);
    const endEp = isoToDayEpoch(endIsoExclusive);
    if (!isFinite(startEp) || !isFinite(endEp) || startEp >= endEp) {
      return { effWdDays: 0, effWeDays: 0 };
    }
    const ovMap = _extractDayOverridesMap(overrides);
    const hasOv = Boolean(ovMap && Object.keys(ovMap).length > 0);
    const dpw = (studyDaysPerWeek !== undefined && studyDaysPerWeek !== null && studyDaysPerWeek !== '' && !isNaN(Number(studyDaysPerWeek)) && isFinite(Number(studyDaysPerWeek)))
      ? Math.min(7, Math.max(1, Math.round(Number(studyDaysPerWeek))))
      : 7;
    const weeklyRestBudget = Math.max(0, 7 - dpw);

    let effWdDays = 0;
    let effWeDays = 0;
    for (let chunkStart = startEp; chunkStart < endEp; chunkStart += 7) {
      const chunkEnd = Math.min(endEp, chunkStart + 7);
      const chunkLen = chunkEnd - chunkStart;
      let chunkNoNew = 0;
      let chunkActiveWd = 0;
      let chunkActiveWe = 0;
      for (let ep = chunkStart; ep < chunkEnd; ep++) {
        if (hasOv) {
          const iso = dayEpochToIso(ep);
          if (isNoNewWordOverride(ovMap[iso])) {
            chunkNoNew++;
            continue;
          }
        }
        const dow = ((ep + 4) % 7 + 7) % 7;
        if (dow === 0 || dow === 6) chunkActiveWe++;
        else chunkActiveWd++;
      }
      const chunkActive = chunkActiveWd + chunkActiveWe;
      if (chunkActive <= 0) continue;
      let scale = 1;
      if (weeklyRestBudget > 0) {
        const plannedRest = weeklyRestBudget * (chunkLen / 7);
        const remainingRest = Math.max(0, plannedRest - chunkNoNew);
        if (remainingRest > 0) {
          scale = Math.max(0, chunkActive - remainingRest) / chunkActive;
        }
      }
      effWdDays += chunkActiveWd * scale;
      effWeDays += chunkActiveWe * scale;
    }
    return {
      effWdDays: Math.round(effWdDays * 10000) / 10000,
      effWeDays: Math.round(effWeDays * 10000) / 10000
    };
  }

  // Half-open [startIso, endIsoExclusive) weighted new-word study days:
  // - 'off' and 'light' days carry 0 new-word weight.
  // - Normal weekday = 1.0; normal weekend = 0.35 ('mock') or 1.0 ('uniform').
  // - For studyDaysPerWeek < 7, explicit 'off'/'light' days consume the weekly planned rest budget
  //   (7 - studyDaysPerWeek) first per 7-day window; only unallocated rest days reduce active weight.
  function computeWeightedNewWordDays(startIso, endIsoExclusive, overrides, weekendNewPace, studyDaysPerWeek) {
    const split = computeEffectiveCalendarSplit(startIso, endIsoExclusive, overrides, studyDaysPerWeek);
    const weWeight = weekendNewPace === 'uniform' ? 1.0 : 0.35;
    return Math.round((split.effWdDays + split.effWeDays * weWeight) * 10000) / 10000;
  }

  function _nextMonotonicIsoSafe() {
    if (typeof nextMonotonicIso === 'function') {
      return nextMonotonicIso.apply(null, arguments);
    }
    let prevMaxSec = 0;
    for (let i = 0; i < arguments.length; i++) {
      const s = arguments[i];
      if (typeof s !== 'string' || !s.trim()) continue;
      const ms = Date.parse(s);
      if (isFinite(ms) && ms > 0) {
        const sec = Math.floor(ms / 1000);
        if (sec > prevMaxSec) prevMaxSec = sec;
      }
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const nextSec = prevMaxSec > 0 ? Math.max(nowSec, prevMaxSec + 1) : nowSec;
    return new Date(nextSec * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  const VOCAB_SCOPE_SEQUENCES = {
    T1: ['T1'],
    'T1+T2': ['T1', 'T2'],
    'T1-T3': ['T1', 'T2', 'T3'],
    ALL: ['T1', 'T2', 'T3', 'T4']
  };
  const VOCAB_SCOPE_PATH_LABELS = {
    T1: '仅 T1 → 冲刺',
    'T1+T2': '先 T1 → 再 T2 → 冲刺',
    'T1-T3': '先 T1 → T2 → T3 → 冲刺',
    ALL: '先 T1 → T2 → T3 → T4 → 冲刺'
  };

  function getVocabStageSequence(vocabScope) {
    return (VOCAB_SCOPE_SEQUENCES[vocabScope] || VOCAB_SCOPE_SEQUENCES['T1+T2']).slice();
  }

  function formatShortDateIso(isoStr) {
    if (!isoStr || typeof isoStr !== 'string' || isoStr.length < 10) return '';
    return `${isoStr.slice(5, 7)}/${isoStr.slice(8, 10)}`;
  }

  // Convert half-open stage [startDate, endDate) into inclusive last study day for user-facing display,
  // clamped >= startDate when days <= 1 (internal startDate/endDate/days/stageDaysLeft remain half-open).
  function getInclusiveStageEndIso(startDate, endDate) {
    if (!endDate || typeof endDate !== 'string' || endDate.length < 10) return '';
    const prev = addDaysIso(endDate, -1);
    if (startDate && typeof startDate === 'string' && startDate.length >= 10 && prev < startDate) {
      return startDate;
    }
    return prev;
  }

  function formatPartLabel(pack, idxFallback) {
    if (pack && typeof pack.part === 'string' && pack.part.trim()) {
      const m = pack.part.trim().match(/^Part\s*(\d+)$/i);
      if (m) return `Part ${String(Number(m[1])).padStart(2, '0')}`;
      return pack.part.trim();
    }
    if (idxFallback && idxFallback > 0) return `Part ${String(idxFallback).padStart(2, '0')}`;
    return '';
  }

  // Recommended 4-skill default breakdown per Overall goal (L/R receptive boost + IELTS 0.25 rounding)
  const OVERALL_TARGET_PRESETS = {
    '6.0': { targets: { listening: 6.5, reading: 6.5, writing: 5.5, speaking: 5.5 }, vocabScope: 'T1', label: '稳 6.0 基础策略' },
    '6.5': { targets: { listening: 7.0, reading: 7.0, writing: 6.0, speaking: 6.0 }, vocabScope: 'T1', label: '冲 6.5 稳健策略' },
    '7.0': { targets: { listening: 7.5, reading: 7.5, writing: 6.5, speaking: 6.5 }, vocabScope: 'T1+T2', label: '保 7.0 经典策略' },
    '7.5': { targets: { listening: 8.0, reading: 8.0, writing: 7.0, speaking: 7.0 }, vocabScope: 'T1+T2', label: '冲 7.5 均衡提分策略' },
    '8.0': { targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 }, vocabScope: 'T1+T2', label: '冲 8.0 高分策略' },
    '8.5': { targets: { listening: 9.0, reading: 9.0, writing: 8.0, speaking: 8.0 }, vocabScope: 'T1-T3', label: '冲 8.5 顶尖策略' }
  };

  function getPresetForOverall(overallVal) {
    const key = Number(overallVal).toFixed(1);
    if (OVERALL_TARGET_PRESETS[key]) return OVERALL_TARGET_PRESETS[key];
    const base = Math.min(8.5, Math.max(6.0, Math.round((Number(overallVal) || 7.5) * 2) / 2));
    const rec = Math.min(9.0, base + 0.5);
    const prod = Math.max(5.0, base - 0.5);
    return {
      targets: { listening: rec, reading: rec, writing: prod, speaking: prod },
      vocabScope: base <= 6.5 ? 'T1' : (base >= 8.5 ? 'T1-T3' : 'T1+T2'),
      label: `冲 ${base.toFixed(1)} 推荐策略`
    };
  }

  function buildModuleDrillAction(mod, tierId, phaseId) {
    const isSprint = phaseId === 'sprint';
    const map = {
      listening: {
        intense: isSprint ? '1 套全真机考填空 + 错拼回炉收口' : '1 组编号精听填空 + 高频易错盲拼攻坚',
        focus: isSprint ? '1 套计时精听 + 错拼攻坚' : '1 组精听填空 + 盲拼训练',
        steady: '盲拼巩固 + 1 组音频精听',
        maintain: '轻量易错盲拼保持拼写手感',
        balanced: '盲拼训练 + 1 组听力填空练习'
      },
      reading: {
        intense: isSprint ? '2 篇 CD-IELTS 限时分屏 + 错题精析回溯' : '1–2 篇分屏模考 + 长难句解剖 + 语境识词',
        focus: isSprint ? '1–2 篇限时分屏 + 重点长难句复盘' : '1 篇分屏模考 + 语境识词与同义配对',
        steady: '1 篇阅读精析 + 同义速配',
        maintain: '隔日 1 篇限时泛读 + 语境快认',
        balanced: '1 篇阅读分屏/精析 + 同义识词'
      },
      writing: {
        intense: isSprint ? '1 篇 Task 2 限时机考 + AI 四维精批订正' : '1 篇 Task 2 分屏实战 + 高分搭配手敲 + 句型升格',
        focus: '1 篇分屏写作 / 2 句中译英 + 搭配手敲',
        steady: '2 句 Band 8.0+ 中译英 + 学术搭配手敲',
        maintain: '每周 2 篇保手感 + 搭配快刷',
        balanced: '2 句中译英精修 + 搭配手敲'
      },
      speaking: {
        intense: isSprint ? '2 轮 Part 2/3 连贯模考 + 录音导出精批' : '1 轮 Part 2 (1:00→2:00) 录音 + 导出给 AI 四维精批复盘',
        focus: '1 轮 Part 2 计时录音 + 高分词块脱口而出',
        steady: '1 题 2 分钟开口打卡 + 高分词块巩固',
        maintain: '每日 1 题 1 分钟快答保持流利度',
        balanced: '1 轮计时开口录音 + 高分词块打卡'
      }
    };
    return (map[mod] && (map[mod][tierId] || map[mod].balanced)) || '按节奏完成今日练习';
  }

  function buildAdaptiveModuleDrillAction(mod, ctx) {
    const modExamPhrase = {
      listening: '精听填空 / CD-IELTS 听力模考',
      reading: '分屏阅读模考 / 长难句精析',
      writing: 'Task 1/2 限时写作 / 中译英精修',
      speaking: 'Part 2/3 计时开口录音 / 批改复盘'
    }[mod] || '真题模考与精析';

    const l3 = Math.max(0, Number(ctx.layer3Minutes) || 0);
    const mNew = Math.max(0, Number(ctx.mandatoryNew) || 0);
    const dueCnt = Math.max(0, Number(ctx.dueMod) || 0);
    const stretch = Math.max(0, Number(ctx.optionalStretchNew) || 0);
    const pendingN = Math.max(0, Number(ctx.pendingNotesMod) || 0);

    if (ctx.activeStageConquered) {
      if (dueCnt > 0) {
        return `${ctx.modScope} 词库已通关 · 完成 ${dueCnt} 个到期复习词 + ${l3}m ${modExamPhrase}`;
      }
      return `${ctx.modScope} 词库已通关（0 新词）· ${l3}m 专注${modExamPhrase}${pendingN > 0 ? `（待精析 ${pendingN} 篇）` : ''}`;
    }

    if (ctx.isSprint) {
      if (dueCnt > 0) {
        return `冲刺聚焦：收口 ${dueCnt} 个薄弱/到期词 + ${l3}m 全真${modExamPhrase}`;
      }
      return `冲刺全真模式：${l3}m 计时${modExamPhrase}，稳定考场节奏`;
    }

    if (ctx.isAheadWaived) {
      const stretchCue = stretch > 0 ? `（可选加练 +${stretch} 词）` : '';
      if (dueCnt > 0) {
        return `新词超前豁免 · 先复 ${dueCnt} 个 SRS 温习 + ${l3}m ${modExamPhrase}${stretchCue}`;
      }
      if (ctx.donatedMinutes) {
        return `已达标且词库超前（0 新词）· ${l3}m 轻量保手感，已将富余时长支援短板科目${stretchCue}`;
      }
      return `词库超前免新词（0 新词）· 将 ${l3}m 投入${modExamPhrase}${pendingN > 0 ? `（待精析 ${pendingN} 篇）` : ''}${stretchCue}`;
    }

    if (ctx.isPass2Consolidation) {
      return `L1 生疏词巩固期：温习 ${dueCnt} 个薄弱词达 85% 解锁下一阶段 + ${l3}m ${modExamPhrase}`;
    }

    const parts = [];
    if (mNew > 0) parts.push(`${mNew} 词新学`);
    if (dueCnt > 0) parts.push(`${dueCnt} 词 SRS 复习`);
    if (l3 > 0) parts.push(`${l3}m ${ctx.isWeekend ? `真题套卷 + 1:1.3 精炼复盘（${modExamPhrase}）` : modExamPhrase}`);
    if (!parts.length) return buildModuleDrillAction(mod, ctx.tierId, ctx.phaseId);
    return parts.join(' + ');
  }

  // Largest-remainder exact integer distribution (guarantees sum === total)
  function allocateExactInts(total, weights) {
    const n = weights.length;
    if (n === 0) return [];
    const t = Math.max(0, Math.round(Number(total) || 0));
    const out = new Array(n).fill(0);
    if (t === 0) return out;
    const safeW = weights.map(w => Math.max(0, Number(w) || 0));
    const wSum = safeW.reduce((a, b) => a + b, 0);
    const effW = wSum > 0 ? safeW : weights.map(() => 1);
    const effSum = effW.reduce((a, b) => a + b, 0);

    const exact = effW.map(w => (t * w) / effSum);
    const floors = exact.map(x => Math.floor(x));
    let rem = t - floors.reduce((a, b) => a + b, 0);
    const order = exact
      .map((x, idx) => ({ idx, frac: x - floors[idx], w: effW[idx] }))
      .sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : b.w - a.w));
    for (let i = 0; i < n; i++) out[i] = floors[i];
    for (let i = 0; i < rem; i++) out[order[i % n].idx]++;
    return out;
  }

  // Score-gap weight & intensity tier classification (pure helper shared by snapshot & legacy callers)
  function computeScoreGapWeights(targets, currentScores) {
    const filledGaps = [];
    const rawGaps = {};
    PACING_MOD_ORDER.forEach(m => {
      const t = Number(targets && targets[m]) || 7.5;
      const cRaw = currentScores ? currentScores[m] : null;
      const c = (cRaw !== null && cRaw !== undefined && cRaw !== '' && !isNaN(Number(cRaw))) ? Number(cRaw) : null;
      const gap = c !== null ? Math.round((t - c) * 10) / 10 : null;
      rawGaps[m] = { target: t, current: c, gap };
      if (gap !== null) filledGaps.push(gap);
    });

    const hasRealScores = filledGaps.length > 0;
    const avgFilledGap = hasRealScores
      ? Math.max(0.25, filledGaps.reduce((a, b) => a + Math.max(0, b), 0) / filledGaps.length)
      : 0.5;

    const plans = {};
    PACING_MOD_ORDER.forEach(m => {
      const info = rawGaps[m];
      let tierId = 'balanced';
      let tierLabel = '标准均衡';
      let tierBadge = '⚖️ 均衡';
      let weight = 1.0;

      if (hasRealScores) {
        const effGap = info.gap !== null ? info.gap : avgFilledGap;
        if (info.gap === null) {
          tierId = 'steady';
          tierLabel = '未填分 · 常规推进';
          tierBadge = '📈 常规';
          weight = 0.95;
        } else if (effGap >= 1.5) {
          tierId = 'intense';
          tierLabel = '强攻提分（高强）';
          tierBadge = '🔥 强攻';
          weight = Math.min(2.4, 1.65 + (effGap - 1.5) * 0.35);
        } else if (effGap >= 1.0) {
          tierId = 'focus';
          tierLabel = '重点提分（中高）';
          tierBadge = '⚡ 重点';
          weight = 1.3;
        } else if (effGap > 0) {
          tierId = 'steady';
          tierLabel = '稳步冲刺（标准）';
          tierBadge = '📈 稳进';
          weight = 1.0;
        } else {
          tierId = 'maintain';
          tierLabel = '已达标 · 保持手感';
          tierBadge = '🛡️ 保分';
          weight = 0.55;
        }
      }
      plans[m] = {
        mod: m,
        target: info.target,
        current: info.current,
        gap: info.gap,
        tierId,
        tierLabel,
        tierBadge,
        weight
      };
    });

    const priorityOrder = PACING_MOD_ORDER.slice().sort((a, b) => {
      const ga = plans[a].gap !== null ? plans[a].gap : -0.1;
      const gb = plans[b].gap !== null ? plans[b].gap : -0.1;
      if (gb !== ga) return gb - ga;
      return plans[b].weight - plans[a].weight;
    });

    return { hasRealScores, plans, priorityOrder };
  }

  // Realistic full-lifecycle cognitive cost per item (minutes) by module (V20)
  // First-pass active study: memorize + recall think + 2x error retry + example reading
  const MOD_FIRST_PASS_MIN = {
    reading: 0.70,
    listening: 1.00,
    writing: 1.30,
    speaking: 1.40
  };
  // Cumulative multi-round SRS snowball reserve per item across non-sprint lifecycle
  const MOD_SRS_RESERVE_MIN = {
    reading: 0.40,
    listening: 0.60,
    writing: 0.70,
    speaking: 0.80
  };
  // Total lifecycle cost per new item = firstPass + srsReserve (R 1.10m, L 1.60m, W 2.00m, S 2.20m)
  const MOD_LIFECYCLE_MIN = {
    reading: 1.10,
    listening: 1.60,
    writing: 2.00,
    speaking: 2.20
  };
  // First-day active study cost per item (kept exported under legacy name for compatibility)
  const MOD_ITEM_MIN_COST = {
    listening: 1.00,
    reading: 0.70,
    writing: 1.30,
    speaking: 1.40
  };
  // Authentic Mock + 1:1.3 Deep Post-Exam Review duration table (minutes)
  const MOCK_DEEP_REVIEW_MIN = {
    listening: 85,
    reading: 135,
    writing: 120,
    speaking: 60,
    full: 330
  };

  function _hasFinitePlanNum(v) {
    return v !== undefined && v !== null && v !== '' && !isNaN(Number(v)) && isFinite(Number(v));
  }

  function _isSpeakingBehindT1Schedule(d) {
    if (!d || !Array.isArray(d.packs) || d.packs.length === 0) return false;
    const plan = getStudyPlan(d);
    if (!plan || !plan.examDate) return false;
    const t1Stat = getTierItemStats(d, 'T1', 'speaking');
    if (!t1Stat || t1Stat.totalItems <= 0 || t1Stat.isConquered) return false;
    const today = getTodayIso();
    const daysLeft = daysBetweenIso(today, plan.examDate);
    if (daysLeft === null || daysLeft < 0) return false;
    const planStart = (plan.planStartDate && plan.planStartDate <= plan.examDate && plan.planStartDate <= today)
      ? plan.planStartDate
      : today;
    const totalSpan = Math.max(0, daysBetweenIso(planStart, plan.examDate));
    const effSprint = Math.min(plan.sprintBufferDays, totalSpan);
    if (effSprint > 0 && daysLeft <= effSprint) return true;
    const nonSprintDays = Math.max(0, totalSpan - effSprint);
    if (nonSprintDays <= 0) return true;
    const modSeq = getModuleStageSequence(plan, 'speaking');
    if (!modSeq.includes('T1')) return false;
    const tierWeights = modSeq.map(t => {
      const st = t === 'T1' ? t1Stat : getTierItemStats(d, t, 'speaking');
      if (st.totalItems <= 0) return STAGE_FALLBACK_WEIGHTS[t] || 10;
      const bt = Math.min(st.totalItems, getBaselineTouchedForModTier(plan, 'speaking', t));
      const remB = Math.max(0, st.totalItems - bt);
      if (remB > 0) return remB;
      return st.isConquered ? 0 : Math.max(1, st.totalItems - st.nonWeakItems);
    });
    const sprintStart = addDaysIso(plan.examDate, -effSprint);
    const allNoNew = sprintStart > planStart ? countNoNewWordDaysInRange(plan, planStart, sprintStart) : 0;
    const effNonSprint = Math.max(0, nonSprintDays - allNoNew);
    if (effNonSprint <= 0) return false;
    const allocEffDays = allocateProportionalDays(effNonSprint, tierWeights);
    const t1Pos = modSeq.indexOf('T1');
    const t1EffDays = allocEffDays[t1Pos] || 0;
    const ovMap = plan.dayOverrides || {};
    let t1End = planStart;
    if (t1Pos === modSeq.length - 1) {
      t1End = sprintStart;
    } else {
      let need = t1EffDays;
      while (need > 0 && t1End < sprintStart) {
        if (!isNoNewWordOverride(ovMap[t1End])) need--;
        t1End = addDaysIso(t1End, 1);
      }
    }
    if (t1EffDays > 0 && today >= t1End) return true;
    const effBaseline = Math.min(t1Stat.totalItems, getBaselineTouchedForModTier(plan, 'speaking', 'T1'));
    const remFromBaseline = Math.max(0, t1Stat.totalItems - effBaseline);
    if (remFromBaseline <= 0 || t1EffDays <= 0) return false;
    const t1TotalRawW = computeWeightedNewWordDays(planStart, t1End, plan.dayOverrides, plan.weekendNewPace, 7);
    if (t1TotalRawW <= 0) return false;
    const elapsedRawW = today > planStart
      ? computeWeightedNewWordDays(planStart, today, plan.dayOverrides, plan.weekendNewPace, 7)
      : 0;
    const expectedByYesterday = Math.min(
      t1Stat.totalItems,
      effBaseline + Math.round(remFromBaseline * Math.min(1, elapsedRawW / t1TotalRawW))
    );
    return t1Stat.touchedItems < expectedByYesterday;
  }

  // Personal Velocity Calibration (±25%) based on actual dailyLog active days & per-module SRS error friction
  function computePersonalVelocityFactors(dataOpt) {
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : { dailyLog: {}, srs: {} });
    const dailyLog = (d && d.dailyLog && typeof d.dailyLog === 'object') ? d.dailyLog : {};
    const srsMap = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};

    let activeDays = 0;
    Object.keys(dailyLog).forEach(day => {
      const rec = dailyLog[day];
      if (rec && Number(rec.done) > 0) activeDays++;
    });

    const statsByMod = {};
    PACING_MOD_ORDER.forEach(m => {
      statsByMod[m] = { count: 0, wrong: 0, streak: 0, pronWeak: 0 };
    });

    let totalSrs = 0;
    Object.keys(srsMap).forEach(k => {
      const rec = srsMap[k];
      if (!rec || typeof rec !== 'object') return;
      const isTuple = Array.isArray(rec);
      let mod = !isTuple ? rec.mod : '';
      if (!PACING_MOD_ORDER.includes(mod) && typeof k === 'string') {
        const parts = k.split(':');
        if (parts.length >= 3 && PACING_MOD_ORDER.includes(parts[1])) mod = parts[1];
      }
      if (!PACING_MOD_ORDER.includes(mod)) return;
      totalSrs++;
      statsByMod[mod].count++;
      if (isTuple) {
        statsByMod[mod].streak += Math.max(0, Number(rec[2]) || 0);
        statsByMod[mod].wrong += Math.max(0, Number(rec[3]) || 0);
        statsByMod[mod].pronWeak += Math.max(0, Number(rec[7]) || 0);
      } else {
        statsByMod[mod].wrong += Math.max(0, Number(rec.wrong) || 0);
        statsByMod[mod].streak += Math.max(0, Number(rec.streak) || 0);
        statsByMod[mod].pronWeak += Math.max(0, Number(rec.pronWeakCount) || 0);
      }
    });

    const calibrated = activeDays >= 3 && totalSrs >= 25;
    const factors = { listening: 1.0, reading: 1.0, writing: 1.0, speaking: 1.0 };
    const speakingPronWeakTotal = statsByMod.speaking.pronWeak;

    if (!calibrated) {
      return {
        calibrated: false,
        activeDays,
        totalSrs,
        factors,
        speakingPronWeakTotal,
        speakingOptimismClamped: false,
        summaryText: `个人速度校准积累中（活跃 ${activeDays}/3 天 · 词条 ${totalSrs}/25），当前采用标准基线 1.00×`
      };
    }

    let factorSum = 0;
    let speakingOptimismClamped = false;
    PACING_MOD_ORDER.forEach(m => {
      const st = statsByMod[m];
      if (st.count < 5) {
        factors[m] = 1.0;
      } else {
        const effWrong = m === 'speaking' ? (st.wrong + st.pronWeak) : st.wrong;
        const friction = effWrong / Math.max(1, effWrong + st.streak + 1);
        const rawF = 0.85 + (friction - 0.05) * 0.75;
        let clampedF = Math.round(Math.min(1.25, Math.max(0.75, rawF)) * 100) / 100;
        // V26.4 Velocity Optimism Guard: unverified self-ratings (wrong===0 && pronWeak===0)
        // or behind-T1-schedule Speaking MUST NOT shrink Speaking's time budget below 0.95x!
        if (m === 'speaking' && clampedF < 0.95) {
          const unverifiedSelfRating = st.wrong === 0 && st.pronWeak === 0;
          const behindT1 = !unverifiedSelfRating && _isSpeakingBehindT1Schedule(d);
          if (unverifiedSelfRating || behindT1) {
            clampedF = 0.95;
            speakingOptimismClamped = true;
          }
        }
        factors[m] = clampedF;
      }
      factorSum += factors[m];
    });

    const avgFactor = Math.round((factorSum / PACING_MOD_ORDER.length) * 100) / 100;
    let toneText = '与标准节奏基本一致';
    if (avgFactor <= 0.94) toneText = '近期正确率高，容量略提升';
    else if (avgFactor >= 1.06) toneText = '含错词 2× 回炉余量，已自动留足缓冲';

    return {
      calibrated: true,
      activeDays,
      totalSrs,
      avgFactor,
      factors,
      speakingPronWeakTotal,
      speakingOptimismClamped,
      summaryText: `已按近 ${activeDays} 天实测速度校准（均值 ${avgFactor.toFixed(2)}× · ${toneText}）`
    };
  }

  // 4-Bucket Weekly Schedule Health Engine (New First-Pass + SRS Snowball + Mock/1:1.3 Review + Targeted Drills)
  function computeScheduleHealth(planDraft, dataOpt) {
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : { packs: [], srs: {}, dailyLog: {}, mockHistory: [] });
    const plan = normalizeStudyPlanObj(planDraft || getStudyPlan(d));
    const velocity = computePersonalVelocityFactors(d);
    const today = getTodayIso();
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;
    const isExamDay = Boolean(plan.examDate && daysLeft === 0);
    const isPastExam = Boolean(plan.examDate && daysLeft !== null && daysLeft < 0);
    const hasSchedule = Boolean(plan.examDate && daysLeft !== null && daysLeft >= 0);
    const effSprintDays = hasSchedule ? Math.min(plan.sprintBufferDays, daysLeft) : plan.sprintBufferDays;
    const nonSprintDays = hasSchedule ? Math.max(0, daysLeft - effSprintDays) : (isPastExam ? 0 : null);
    const sprintStartIsoForHealth = hasSchedule ? addDaysIso(plan.examDate, -effSprintDays) : '';
    const futureOffDaysBeforeSprint = (hasSchedule && sprintStartIsoForHealth > today)
      ? countOffDaysInRange(plan, today, sprintStartIsoForHealth)
      : 0;
    const futureLightDaysBeforeSprint = (hasSchedule && sprintStartIsoForHealth > today)
      ? countLightDaysInRange(plan, today, sprintStartIsoForHealth)
      : 0;
    const futureNoNewDaysBeforeSprint = futureOffDaysBeforeSprint + futureLightDaysBeforeSprint;
    const effectiveNonSprintDays = hasSchedule
      ? Math.max(0, nonSprintDays - futureNoNewDaysBeforeSprint)
      : (isPastExam ? 0 : null);
    const inSprint = Boolean(hasSchedule && (isExamDay || (effSprintDays > 0 && daysLeft <= effSprintDays)));
    const isSprintPhase = Boolean(inSprint || isExamDay || isPastExam);
    const daysPerWeek = plan.studyDaysPerWeek;
    const weekendStudyDays = daysPerWeek >= 6 ? 2 : 1;
    const weekdayStudyDays = Math.max(0, daysPerWeek - weekendStudyDays);
    const calSplit = (hasSchedule && !isSprintPhase && sprintStartIsoForHealth > today)
      ? computeEffectiveCalendarSplit(today, sprintStartIsoForHealth, plan.dayOverrides, daysPerWeek)
      : (isSprintPhase || hasSchedule
          ? { effWdDays: 0, effWeDays: 0 }
          : { effWdDays: weekdayStudyDays * 8, effWeDays: weekendStudyDays * 8 });
    const weightedNonSprintDays = (hasSchedule && !isSprintPhase && sprintStartIsoForHealth > today)
      ? computeWeightedNewWordDays(today, sprintStartIsoForHealth, plan.dayOverrides, plan.weekendNewPace, daysPerWeek)
      : (hasSchedule || isPastExam ? 0 : null);
    const nonSprintWeeks = (isSprintPhase || (hasSchedule && effectiveNonSprintDays <= 0))
      ? 0
      : (hasSchedule
          ? Math.max(0, (calSplit.effWdDays + calSplit.effWeDays) / Math.max(1, daysPerWeek))
          : 8);

    const weekdayTotalWk = weekdayStudyDays * plan.weekdayMinutes;
    const weekendTotalWk = weekendStudyDays * plan.weekendMinutes;
    const weeklyTotalMin = weekdayTotalWk + weekendTotalWk;

    // Determine dominant capability stage for realistic weekly mock + 1:1.3 deep review accounting
    const capStages = computeAllCapabilityStages(d, plan);
    const stageCounts = { foundation: 0, consolidation: 0, sprint: 0 };
    PACING_MOD_ORDER.forEach(m => {
      const s = capStages[m] ? capStages[m].stage : 'consolidation';
      if (stageCounts[s] !== undefined) stageCounts[s]++;
    });
    let dominantStage = 'consolidation';
    if (inSprint || (hasSchedule && daysLeft <= 14) || stageCounts.sprint >= 2) {
      dominantStage = 'sprint';
    } else if (stageCounts.foundation >= 2 && stageCounts.foundation >= stageCounts.consolidation) {
      dominantStage = 'foundation';
    }

    // Scale mock + 1:1.3 review budget smoothly when weekendMinutes > 240 in consolidation/sprint
    let rawMockTarget = 220;
    if (dominantStage === 'foundation') {
      rawMockTarget = 110;
    } else if (dominantStage === 'sprint') {
      rawMockTarget = plan.weekendMinutes > 240
        ? Math.min(560, Math.round(360 + (plan.weekendMinutes - 240) * 0.55))
        : 360;
    } else {
      rawMockTarget = plan.weekendMinutes > 240
        ? Math.min(460, Math.round(220 + (plan.weekendMinutes - 240) * 0.65))
        : 220;
    }
    const mockCap = dominantStage === 'sprint'
      ? Math.round(weeklyTotalMin * 0.55)
      : (weekendTotalWk > 0 ? Math.round(weekendTotalWk * 0.65) : Math.round(weeklyTotalMin * 0.30));
    const mockMin = Math.max(0, Math.min(rawMockTarget, mockCap));

    const stageCadenceMap = {
      foundation: `基础期：每周 ~1 次单 Part 精练 + 1:1.3 复盘（约 ${mockMin}m/周）`,
      consolidation: `巩固期：每周 1–2 场单科限时真卷 + 1:1.3 复盘（约 ${mockMin}m/周）`,
      sprint: `冲刺期：每周全真连考 + 弱科严考与 1:1.3 深度复盘（约 ${mockMin}m/周）`
    };

    // Separate weekday vs weekend non-mock time so excess weekend hours never teleport into weekday vocab slots
    const weekendMockMin = Math.min(mockMin, weekendTotalWk);
    const weekdayMockMin = Math.max(0, mockMin - weekendMockMin);
    const weekdayDrillFloor = weekdayTotalWk > 0
      ? Math.min(Math.max(0, weekdayTotalWk - weekdayMockMin), Math.round(weekdayTotalWk * 0.28))
      : 0;
    const wdVocabAvail = Math.max(0, weekdayTotalWk - weekdayMockMin - weekdayDrillFloor);
    const weekendRemAfterMock = Math.max(0, weekendTotalWk - weekendMockMin);
    const weekendDrillFloor = Math.round(weekendRemAfterMock * 0.25);
    const weVocabAvail = Math.max(0, weekendRemAfterMock - weekendDrillFloor);

    // Count actual unseen items per (mod, tier) from data.packs
    const srsMap = (d && d.srs && typeof d.srs === 'object') ? d.srs : {};
    const unseenByModTier = {};
    const corpusByModTier = {};
    PACING_MOD_ORDER.forEach(m => {
      unseenByModTier[m] = { T1: 0, T2: 0, T3: 0, T4: 0 };
      corpusByModTier[m] = { T1: 0, T2: 0, T3: 0, T4: 0 };
    });
    const seenKeys = new Set();
    let totalCorpus = 0;
    if (d && Array.isArray(d.packs)) {
      d.packs.forEach(pk => {
        if (!pk || !Array.isArray(pk.items) || !PACING_MOD_ORDER.includes(pk.module)) return;
        const m = pk.module;
        const pkTier = String(pk.tier || 'T1').toUpperCase();
        pk.items.forEach(it => {
          if (!it || !it.w) return;
          const k = srsKey(m, it.w);
          if (seenKeys.has(k)) return;
          seenKeys.add(k);
          const tRaw = String(it.t || pkTier).toUpperCase();
          const t = TIER_ORDER.includes(tRaw) ? tRaw : 'T1';
          corpusByModTier[m][t]++;
          totalCorpus++;
          if (!srsMap[k]) unseenByModTier[m][t]++;
        });
      });
    }

    // Fallback estimates only when corpus is completely absent (e.g. standalone preview without packs)
    const useFallback = totalCorpus === 0;
    const effUnseen = useFallback
      ? {
          listening: { T1: 320, T2: 655, T3: 140, T4: 0 },
          reading: { T1: 610, T2: 1060, T3: 705, T4: 525 },
          writing: { T1: 395, T2: 905, T3: 470, T4: 0 },
          speaking: { T1: 220, T2: 475, T3: 100, T4: 0 }
        }
      : unseenByModTier;

    const countsByScope = { T1: 0, 'T1+T2': 0, 'T1-T3': 0, ALL: 0 };
    const selectedUnseenByMod = { listening: 0, reading: 0, writing: 0, speaking: 0 };
    let selectedRemaining = 0;

    PACING_MOD_ORDER.forEach(m => {
      const mt = effUnseen[m];
      countsByScope.T1 += mt.T1;
      countsByScope['T1+T2'] += mt.T1 + mt.T2;
      countsByScope['T1-T3'] += mt.T1 + mt.T2 + mt.T3;
      countsByScope.ALL += mt.T1 + mt.T2 + mt.T3 + mt.T4;

      const modSeq = getModuleStageSequence(plan, m);
      let modRem = 0;
      modSeq.forEach(t => { modRem += mt[t] || 0; });
      selectedUnseenByMod[m] = modRem;
      selectedRemaining += modRem;
    });

    // Weighted full-lifecycle cognitive cost applying personal velocity factors
    let sumFirst = 0;
    let sumSrs = 0;
    let sumW = 0;
    PACING_MOD_ORDER.forEach(m => {
      const w = selectedUnseenByMod[m] > 0
        ? selectedUnseenByMod[m]
        : (countsByScope.ALL > 0
            ? (effUnseen[m].T1 + effUnseen[m].T2 + effUnseen[m].T3 + effUnseen[m].T4)
            : 1);
      if (w <= 0) return;
      const vf = (velocity.factors && velocity.factors[m]) || 1.0;
      sumFirst += w * (MOD_FIRST_PASS_MIN[m] * vf);
      sumSrs += w * (MOD_SRS_RESERVE_MIN[m] * vf);
      sumW += w;
    });
    if (sumW <= 0) {
      PACING_MOD_ORDER.forEach(m => {
        const vf = (velocity.factors && velocity.factors[m]) || 1.0;
        sumFirst += MOD_FIRST_PASS_MIN[m] * vf;
        sumSrs += MOD_SRS_RESERVE_MIN[m] * vf;
        sumW += 1;
      });
    }
    const avgFirstPassMin = Math.round((sumFirst / sumW) * 1000) / 1000;
    const avgSrsReserveMin = Math.round((sumSrs / sumW) * 1000) / 1000;
    // Lowering dailyReviewCap below default 16 buffers reviews rather than eliminating lifecycle SRS cost;
    // clamp >= 0 so lowering the cap never artificially inflates realisticCapacity.
    const capDeltaRatio = Math.max(0, (plan.dailyReviewCap - DEFAULT_STUDY_PLAN.dailyReviewCap) / DEFAULT_STUDY_PLAN.dailyReviewCap);
    const effSrsReserveMin = Math.round(Math.max(0.25, avgSrsReserveMin * (1 + capDeltaRatio * 0.28)) * 1000) / 1000;
    const avgLifecycleMin = Math.round((avgFirstPassMin + effSrsReserveMin) * 1000) / 1000;
    const newShareRatio = avgLifecycleMin > 0 ? (avgFirstPassMin / avgLifecycleMin) : 0.63;

    // Decoupled weekday vs weekend sustainable vocab capacity:
    // - Weekday new words + unavoidable daily urgent SRS (>=40% share) must fit strictly inside weekday vocab budget.
    // - Weekend honors configurable weekendNewPace ('mock': 0.35x vs 'uniform': 1.0x) and weVocabAvail; excess weekend minutes flow into drillMin.
    const WD_SRS_FLOOR_FRAC = 0.40;
    const weekendPaceFactor = plan.weekendNewPace === 'uniform' ? 1.0 : 0.35;
    let vocabPoolWk = 0;
    let sustainableWkNew = 0;
    let wdNewFromWd = 0;
    let weNewMaxFromWe = 0;
    let weNewCap = 0;
    let effWeRatio = weekendPaceFactor;
    let effActualSlots = Math.max(weekendPaceFactor, weekdayStudyDays + weekendStudyDays * weekendPaceFactor);
    const wdVocabPerDay = weekdayStudyDays > 0 ? (wdVocabAvail / weekdayStudyDays) : 0;
    const weVocabPerDay = weekendStudyDays > 0 ? (weVocabAvail / weekendStudyDays) : 0;

    if (weekdayStudyDays > 0) {
      // Pace-invariant weekday unit cost so switching 'mock' -> 'uniform' NEVER shrinks weekday capacity
      const baseSlots = weekdayStudyDays + weekendStudyDays * 0.35;
      const wdUnitCost = Math.max(0.5, avgFirstPassMin + WD_SRS_FLOOR_FRAC * (baseSlots / Math.max(1, daysPerWeek)) * effSrsReserveMin);
      wdNewFromWd = wdVocabPerDay / wdUnitCost;
      weNewMaxFromWe = weekendStudyDays > 0 ? (weVocabPerDay / Math.max(0.5, avgFirstPassMin)) : 0;
      weNewCap = Math.min(wdNewFromWd * weekendPaceFactor, weNewMaxFromWe);
      const sustBySlots = weekdayStudyDays * wdNewFromWd + weekendStudyDays * weNewCap;
      const sustByTotal = (wdVocabAvail + weVocabAvail) / Math.max(0.5, avgLifecycleMin);
      const sustFloat = Math.max(0, Math.min(sustBySlots, sustByTotal));
      vocabPoolWk = Math.min(wdVocabAvail + weVocabAvail, Math.round(sustFloat * avgLifecycleMin));
      sustainableWkNew = Math.round(sustFloat);
      effWeRatio = wdNewFromWd > 0 ? Math.min(weekendPaceFactor, weNewCap / wdNewFromWd) : weekendPaceFactor;
      effActualSlots = Math.max(weekendPaceFactor, weekdayStudyDays + weekendStudyDays * effWeRatio);
    } else {
      vocabPoolWk = weVocabAvail;
      const sustFloat = vocabPoolWk / Math.max(0.5, avgLifecycleMin);
      sustainableWkNew = Math.round(sustFloat);
      weNewMaxFromWe = weekendStudyDays > 0 ? (weVocabPerDay / Math.max(0.5, avgLifecycleMin)) : 0;
      weNewCap = weNewMaxFromWe;
    }

    const newMin = Math.round(vocabPoolWk * newShareRatio);
    const srsMin = Math.max(0, vocabPoolWk - newMin);
    const drillMin = Math.max(0, weeklyTotalMin - mockMin - vocabPoolWk);

    // Direct calendar-day remaining non-sprint capacity (guarantees uniform >= mock on EVERY calendar!)
    let realisticCapacity = 0;
    if (!isSprintPhase && !(hasSchedule && effectiveNonSprintDays <= 0)) {
      if (weekdayStudyDays > 0) {
        const capByCalendarSlots = calSplit.effWdDays * wdNewFromWd + calSplit.effWeDays * weNewCap;
        const windowVocabBudget = calSplit.effWdDays * wdVocabPerDay + calSplit.effWeDays * weVocabPerDay;
        const capByCalendarLifecycle = windowVocabBudget / Math.max(0.5, avgLifecycleMin);
        realisticCapacity = Math.max(0, Math.round(Math.min(capByCalendarSlots, capByCalendarLifecycle)));
      } else {
        const effWeOnlyDays = calSplit.effWdDays + calSplit.effWeDays;
        const capByCalendarSlots = effWeOnlyDays * weNewCap;
        const capByCalendarLifecycle = (effWeOnlyDays * weVocabPerDay) / Math.max(0.5, avgLifecycleMin);
        realisticCapacity = Math.max(0, Math.round(Math.min(capByCalendarSlots, capByCalendarLifecycle)));
      }
    }

    let loadRatio = 0;
    let healthLevel = 'ok';
    let healthBadge = '🟢 负荷健康';
    let advice = '';

    if (isSprintPhase) {
      realisticCapacity = 0;
      loadRatio = 0;
      healthLevel = 'ok';
      if (isExamDay) {
        healthBadge = '🏁 今日开考 · 保持状态';
        advice = '今日正式开考，已暂停全部强制新词，仅按需轻量浏览易错词，稳住心态发挥最佳状态。';
      } else if (isPastExam) {
        healthBadge = '📅 考期已过 · 待重设';
        advice = '原定考期已过，已暂停强制新词；请更新下一场目标考试日期以重新排期。';
      } else {
        healthBadge = '🏁 考前冲刺 · 负荷平稳';
        advice = '已进入考前冲刺期，暂停扩张生词，专注收口薄弱错词与全真模考节奏。';
      }
    } else {
      loadRatio = selectedRemaining === 0
        ? 0
        : Math.round((selectedRemaining / Math.max(1, realisticCapacity)) * 100) / 100;
      if (loadRatio > 1.35) {
        healthLevel = 'over';
        healthBadge = '🧭 建议减负（当前偏紧）';
        advice = '当前词库范围超过考前非冲刺期真实净承载，建议收缩词库范围或适当增加学习时长。';
      } else if (loadRatio > 1.0) {
        healthLevel = 'warn';
        healthBadge = '🟡 节奏偏紧';
        advice = '当前节奏略紧，建议保持稳定打卡或适度微调词库范围与学习时长。';
      }
    }

    // Weekday vs Weekend estimated daily new words (strictly bounded by achievable weekday/weekend budgets)
    const requiredWkNew = nonSprintWeeks > 0 ? Math.ceil(selectedRemaining / Math.max(0.25, nonSprintWeeks)) : 0;
    const plannedWkNew = (isSprintPhase || (hasSchedule && effectiveNonSprintDays <= 0))
      ? 0
      : (selectedRemaining > 0 ? Math.min(sustainableWkNew, requiredWkNew) : sustainableWkNew);
    let weekdayNewEst = 0;
    let weekendNewEst = 0;
    if (plannedWkNew > 0) {
      if (weekdayStudyDays > 0) {
        const wdCeil = Math.max(1, Math.floor(wdNewFromWd + 0.0001));
        weekdayNewEst = Math.max(1, Math.min(wdCeil, Math.round(plannedWkNew / effActualSlots)));
        weekendNewEst = (weekendStudyDays > 0 && weVocabAvail > 0)
          ? Math.min(Math.max(1, Math.round(weNewMaxFromWe)), Math.max(1, Math.round(weekdayNewEst * effWeRatio)))
          : 0;
      } else if (weekendStudyDays > 0) {
        weekendNewEst = Math.max(1, Math.round(plannedWkNew / weekendStudyDays));
      }
    }

    return {
      hasSchedule,
      daysLeft,
      isExamDay,
      isSprintPhase,
      nonSprintDays,
      effectiveNonSprintDays,
      weightedNonSprintDays: weightedNonSprintDays !== null ? Math.round(weightedNonSprintDays * 100) / 100 : null,
      futureOffDaysBeforeSprint,
      futureLightDaysBeforeSprint,
      futureNoNewDaysBeforeSprint,
      nonSprintWeeks: Math.round(nonSprintWeeks * 100) / 100,
      inSprint,
      dominantStage,
      weekendNewPace: plan.weekendNewPace,
      mockCadenceLabel: stageCadenceMap[dominantStage] || stageCadenceMap.consolidation,
      weeklyTotalMin,
      weekdayStudyDays,
      weekendStudyDays,
      weekdayMinutes: plan.weekdayMinutes,
      weekendMinutes: plan.weekendMinutes,
      dailyReviewCap: plan.dailyReviewCap,
      buckets: { newMin, srsMin, mockMin, drillMin },
      vocabPoolWk,
      avgFirstPassMin,
      avgSrsReserveMin,
      avgLifecycleMin,
      realisticCapacity,
      selectedRemaining,
      loadRatio,
      healthLevel,
      healthBadge,
      advice,
      weekdayNewEst,
      weekendNewEst,
      velocity,
      countsByScope,
      unseenByModTier: effUnseen
    };
  }

  // Context-aware vocabScope recommendation backed by computeScheduleHealth (V20)
  function recommendVocabScope(planDraft, data, healthOpt) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { packs: [], srs: {}, dailyLog: {}, mockHistory: [] });
    const plan = normalizeStudyPlanObj(planDraft || getStudyPlan(d));
    const health = (healthOpt && typeof healthOpt === 'object') ? healthOpt : computeScheduleHealth(plan, d);
    const targets = plan.targets || DEFAULT_STUDY_PLAN.targets;
    const currentScores = plan.currentScores || {};
    const calcTgt = calcIeltsOverall(targets) || Number(plan.targetOverall) || 8.0;
    const calcCur = calcIeltsOverall(currentScores);
    const curVals = PACING_MOD_ORDER
      .map(m => currentScores[m])
      .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
      .map(Number);
    const avgCur = calcCur !== null ? calcCur : (curVals.length ? curVals.reduce((a, b) => a + b, 0) / curVals.length : null);
    const daysLeft = health.daysLeft;
    const sprintDays = plan.sprintBufferDays;
    const counts = health.countsByScope;
    const capacity = health.realisticCapacity;

    const scopeNames = {
      T1: '仅 T1（单阶段必稳盘）',
      'T1+T2': '先 T1 → 再 T2（两阶段核心盘）',
      'T1-T3': '先 T1 → T2 → T3（三阶段高阶盘）',
      ALL: '全库 T1 → T2 → T3 → T4'
    };
    const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };

    let desired = 'T1+T2';
    let baseReason = `目标总分 ${calcTgt.toFixed(1)}，优先覆盖核心提分词`;
    if (calcTgt <= 6.5) {
      desired = 'T1';
      baseReason = `目标 ${calcTgt.toFixed(1)}，先稳吃 T1 高频基本盘性价比最高`;
    } else if (avgCur !== null && avgCur <= 5.5) {
      desired = 'T1';
      baseReason = `当前摸底约 ${avgCur.toFixed(1)}，先锁定 T1 打牢地基再扩 T2 更高效`;
    } else if (calcTgt >= 8.5 && (Number(targets.reading) || 8.0) >= 8.5) {
      desired = 'ALL';
      baseReason = `冲击 ${calcTgt.toFixed(1)} 且阅读目标 ${Number(targets.reading).toFixed(1)}，目标覆盖全库`;
    } else if (calcTgt >= 8.0) {
      desired = 'T1-T3';
      baseReason = `冲击 ${calcTgt.toFixed(1)} 高分段，目标推进至 T3 精准词`;
    }

    const ladder = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
    let idx = ladder.indexOf(desired);
    if (idx < 0) idx = 1;

    const packResult = (scope, label, reason, suggestedScopeOverrides) => ({
      scope,
      label,
      reason,
      suggestedScopeOverrides: suggestedScopeOverrides || {},
      healthLevel: health.healthLevel,
      healthBadge: health.healthBadge,
      loadRatio: health.loadRatio,
      weeklyTotalMin: health.weeklyTotalMin,
      buckets: health.buckets,
      realisticCapacity: health.realisticCapacity,
      selectedRemaining: health.selectedRemaining,
      weekdayNewEst: health.weekdayNewEst,
      weekendNewEst: health.weekendNewEst,
      velocity: health.velocity,
      mockCadenceLabel: health.mockCadenceLabel
    });

    if (daysLeft !== null && daysLeft >= 0 && daysLeft <= Math.max(14, sprintDays + 5)) {
      return packResult(
        'T1',
        scopeNames.T1,
        `距考仅 ${daysLeft} 天（已预留每周 ${health.buckets.mockMin}m 真题+1:1.3精炼复盘），建议锁定 T1 基本盘（剩 ${counts.T1} 词）保底零失误，避免临考负荷爆表`,
        {}
      );
    }

    const originalIdx = idx;
    while (idx > 0 && counts[ladder[idx]] > capacity * 1.15) {
      idx--;
    }

    let chosen = ladder[idx];
    let label = scopeNames[chosen];
    let suggestedScopeOverrides = {};
    let reason = '';

    // Hybrid recommendation: T1 fits cleanly + surplus capacity for top-gap module T2, while full T1+T2 overloads
    const t1Rem = counts.T1;
    const t1t2Rem = counts['T1+T2'];
    if (chosen === 'T1' && originalIdx > 0 && t1Rem <= capacity && t1t2Rem > capacity * 1.15) {
      const gapInfo = computeScoreGapWeights(targets, currentScores);
      const rankedCandidates = PACING_MOD_ORDER.slice().sort((a, b) => {
        const ga = gapInfo.plans[a].gap !== null ? gapInfo.plans[a].gap : 0.25;
        const gb = gapInfo.plans[b].gap !== null ? gapInfo.plans[b].gap : 0.25;
        if (gb !== ga) return gb - ga;
        const t2a = (health.unseenByModTier[a] && health.unseenByModTier[a].T2) || 0;
        const t2b = (health.unseenByModTier[b] && health.unseenByModTier[b].T2) || 0;
        return t2a - t2b;
      });
      let pickedMod = null;
      let pickedT2Rem = 0;
      for (let i = 0; i < rankedCandidates.length; i++) {
        const m = rankedCandidates[i];
        const mT2 = (health.unseenByModTier[m] && health.unseenByModTier[m].T2) || 0;
        if (mT2 > 0 && (t1Rem + mT2) <= capacity) {
          const hybridHealth = computeScheduleHealth({ ...plan, vocabScope: 'T1', scopeOverrides: { [m]: 'T1+T2' } }, d);
          if (hybridHealth.healthLevel === 'ok') {
            pickedMod = m;
            pickedT2Rem = mT2;
            break;
          }
        }
      }
      if (pickedMod) {
        suggestedScopeOverrides = { [pickedMod]: 'T1+T2' };
        label = '全科稳吃 T1 + 短板科拓展 T2';
        reason = `非冲刺期真实净承载约 ${capacity} 词（已预留每周 ${health.buckets.mockMin}m 真题+1:1.3精炼复盘与 ${health.buckets.drillMin}m 日常专项）：全科 T1+T2（${t1t2Rem} 词）会超载，建议全科稳吃 T1（${t1Rem} 词）并单独拓展短板科「${modCn[pickedMod]}」T2（+${pickedT2Rem} 词）`;
        return packResult('T1', label, reason, suggestedScopeOverrides);
      }
    }

    const horizonTxt = daysLeft !== null
      ? `距考 ${daysLeft} 天（非冲刺 ${health.nonSprintDays} 天）`
      : `按周总计 ${(health.weeklyTotalMin / 60).toFixed(1)}h`;

    const chosenRem = counts[chosen] || 0;
    const chosenLoadRatio = chosenRem === 0 ? 0 : Math.round((chosenRem / Math.max(1, capacity)) * 100) / 100;
    const chosenLevel = chosenLoadRatio > 1.35 ? 'over' : (chosenLoadRatio > 1.0 ? 'warn' : 'ok');
    const effHealthLevel = (health.healthLevel === 'over' || chosenLevel === 'over')
      ? 'over'
      : ((health.healthLevel === 'warn' || chosenLevel === 'warn') ? 'warn' : 'ok');
    const healthToneTxt = effHealthLevel === 'ok'
      ? '负荷健康'
      : (effHealthLevel === 'warn' ? '节奏偏紧，建议适度控量或加时' : '偏超载，建议减负');
    const currentDraftDiffers = (plan.vocabScope !== chosen) || (Object.keys(plan.scopeOverrides || {}).length > 0);

    if (idx < originalIdx) {
      const shrinkTone = chosenLevel === 'warn' ? '，节奏偏紧，建议适度控量或加时' : (chosenLevel === 'over' ? '，仍偏超载，建议减负' : '');
      reason = `${horizonTxt}，扣除每周 ${health.buckets.mockMin}m 真题+1:1.3复盘与 ${health.buckets.drillMin}m 专项后真实净承载约 ${capacity} 词；原目标 ${desired}（剩 ${counts[desired]} 词）将严重过载，已收束至 ${scopeNames[chosen]}（剩 ${chosenRem} 词${shrinkTone}）`;
    } else if (chosen === 'T1' && counts.T1 > capacity * 1.15) {
      reason = `${horizonTxt}，真实净承载约 ${capacity} 词（已预留每周 ${health.buckets.mockMin}m 真题+1:1.3复盘），T1 尚余 ${counts.T1} 词${effHealthLevel === 'over' ? '偏超载，建议减负（锁定 T1 或调高周末/工作日时长）' : '节奏偏紧，建议适度控量或加时'}`;
    } else if (health.healthLevel !== 'ok' && currentDraftDiffers && chosenLevel === 'ok') {
      const curDraftTone = health.healthLevel === 'over' ? '偏超载，建议减负' : '节奏偏紧，建议适度控量或加时';
      reason = `${baseReason}（${horizonTxt}，扣除每周 ${health.buckets.mockMin}m 真题+1:1.3复盘后真实净承载约 ${capacity} 词，当前方案${curDraftTone}，建议收束至 ${scopeNames[chosen]}，剩 ${chosenRem} 词）`;
    } else if (health.healthLevel === 'over' && chosenLevel !== 'over') {
      const targetTone = chosenLevel === 'warn' ? '，节奏偏紧，建议适度控量或加时' : '';
      reason = `${baseReason}（${horizonTxt}，扣除每周 ${health.buckets.mockMin}m 真题+1:1.3复盘后真实净承载约 ${capacity} 词，当前方案偏超载，建议减负至 ${scopeNames[chosen]}，剩 ${chosenRem} 词${targetTone}）`;
    } else {
      reason = `${baseReason}（${horizonTxt}，扣除每周 ${health.buckets.mockMin}m 真题+1:1.3复盘后真实净承载约 ${capacity} 词，所选剩 ${chosenRem} 词${healthToneTxt}）`;
    }

    return packResult(chosen, label, reason, suggestedScopeOverrides);
  }

  function normalizeModuleStages(rawMs) {
    const out = { listening: 'auto', reading: 'auto', writing: 'auto', speaking: 'auto' };
    if (!rawMs || typeof rawMs !== 'object') return out;
    PACING_MOD_ORDER.forEach(m => {
      const v = rawMs[m];
      if (typeof v === 'string' && VALID_CAPABILITY_STAGES_LIST.includes(v)) {
        out[m] = v;
      }
    });
    return out;
  }

  function normalizeStageOverrides(rawOv) {
    const out = {};
    if (!rawOv || typeof rawOv !== 'object') return out;
    MODULE_ORDER.forEach(m => {
      const v = rawOv[m];
      if (typeof v === 'string' && ['auto', 'T1', 'T2', 'T3', 'T4'].includes(v)) {
        out[m] = v;
      }
    });
    return out;
  }

  function normalizeScopeOverrides(rawOv, baseScopeOpt) {
    const out = {};
    if (!rawOv || typeof rawOv !== 'object') return out;
    const baseScope = (typeof baseScopeOpt === 'string' && VALID_VOCAB_SCOPES_LIST.includes(baseScopeOpt))
      ? baseScopeOpt
      : '';
    MODULE_ORDER.forEach(m => {
      const v = rawOv[m];
      if (typeof v === 'string' && VALID_VOCAB_SCOPES_LIST.includes(v) && (!baseScope || v !== baseScope)) {
        out[m] = v;
      }
    });
    return out;
  }

  function normalizeBaselineTouched(rawBt) {
    const out = {};
    if (!rawBt || typeof rawBt !== 'object') return out;
    MODULE_ORDER.forEach(m => {
      const modMap = rawBt[m];
      if (!modMap || typeof modMap !== 'object') return;
      const cleanMod = {};
      let hasAny = false;
      TIER_ORDER.forEach(t => {
        const val = modMap[t];
        if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val)) && Number(val) >= 0) {
          cleanMod[t] = Math.round(Number(val));
          hasAny = true;
        }
      });
      if (hasAny) out[m] = cleanMod;
    });
    return out;
  }

  function captureBaselineTouched(data) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { packs: [], srs: {} });
    const today = getTodayIso();
    const srsMap = d.srs || {};
    const uiMem = (d && d.uiMemory && typeof d.uiMemory === 'object') ? d.uiMemory : {};
    const track = (uiMem.srsTodayTrack && uiMem.srsTodayTrack.date === today) ? uiMem.srsTodayTrack : null;
    const creditedNewSet = new Set(Array.isArray(track && track.creditedNew) ? track.creditedNew : []);
    const creditedReviewSet = new Set(Array.isArray(track && track.creditedReview) ? track.creditedReview : []);
    const creditedAheadReviewSet = new Set(Array.isArray(track && track.creditedAheadReview) ? track.creditedAheadReview : []);
    const untrackedSet = new Set(Array.isArray(track && track.untracked) ? track.untracked : []);
    const out = {};
    MODULE_ORDER.forEach(m => {
      const modObj = {};
      TIER_ORDER.forEach(t => {
        // Anchor all words learned BEFORE today (keep today's reviewed old words, exclude only today's newly learned words!)
        let priorTouched = 0;
        const seen = new Set();
        (d.packs || []).forEach(pk => {
          if (!pk || pk.module !== m || !Array.isArray(pk.items)) return;
          const pkTier = String(pk.tier || 'T1').toUpperCase();
          pk.items.forEach(it => {
            if (!it || !it.w) return;
            const itemTier = String(it.t || pkTier).toUpperCase();
            if (itemTier !== t) return;
            const wKey = String(it.w).trim().toLowerCase();
            if (!wKey || seen.has(wKey)) return;
            seen.add(wKey);
            const fullKey = srsKey(m, it.w);
            const rec = srsMap[fullKey];
            if (!rec || (Number(rec.level) || 0) < 1) return;
            const recUpd = String(rec.updated || (rec.updatedAt ? isoTimestampToLocalDate(String(rec.updatedAt)) : ''));
            const isEstablishedReview = (Number(rec.level) || 0) >= 4 || (Number(rec.streak) || 0) >= 2;
            let isPrior = false;
            if (track) {
              if (creditedNewSet.has(fullKey)) {
                isPrior = false;
              } else if (creditedReviewSet.has(fullKey) || creditedAheadReviewSet.has(fullKey) || untrackedSet.has(fullKey) || recUpd !== today || isEstablishedReview) {
                isPrior = true;
              }
            } else {
              isPrior = (recUpd !== today || isEstablishedReview);
            }
            if (isPrior) priorTouched++;
          });
        });
        if (priorTouched > 0) modObj[t] = priorTouched;
      });
      if (Object.keys(modObj).length) out[m] = modObj;
    });
    return out;
  }

  function getBaselineTouchedForModTier(plan, mod, tier) {
    if (!plan || !plan.baselineTouched || !plan.baselineTouched[mod]) return 0;
    return Math.max(0, Math.round(Number(plan.baselineTouched[mod][tier]) || 0));
  }

  function getModuleVocabScope(plan, mod) {
    const p = plan || DEFAULT_STUDY_PLAN;
    const ov = p.scopeOverrides && p.scopeOverrides[mod];
    if (typeof ov === 'string' && VALID_VOCAB_SCOPES_LIST.includes(ov)) return ov;
    return VALID_VOCAB_SCOPES_LIST.includes(p.vocabScope) ? p.vocabScope : DEFAULT_STUDY_PLAN.vocabScope;
  }

  function getModuleStageSequence(plan, mod) {
    const p = plan || DEFAULT_STUDY_PLAN;
    const seqSet = new Set(getVocabStageSequence(getModuleVocabScope(p, mod)));
    const stOv = p.stageOverrides && p.stageOverrides[mod];
    if (typeof stOv === 'string' && TIER_ORDER.includes(stOv)) {
      seqSet.add(stOv);
    }
    return TIER_ORDER.filter(t => seqSet.has(t));
  }

  function isTierInModuleScope(tier, plan, mod) {
    const tNorm = String(tier || 'T1').toUpperCase();
    return getModuleStageSequence(plan, mod).includes(tNorm);
  }

  function getNextExpandScopeForMod(plan, mod, data) {
    const curScope = getModuleVocabScope(plan, mod);
    const ladder = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
    const idx = ladder.indexOf(curScope);
    if (idx < 0 || idx >= ladder.length - 1) return null;
    for (let i = idx + 1; i < ladder.length; i++) {
      const cand = ladder[i];
      const candSeq = getVocabStageSequence(cand);
      const addedTier = candSeq[candSeq.length - 1];
      const st = getTierItemStats(data, addedTier, mod);
      if (st.totalItems > 0 && !st.isConquered) {
        return { scope: cand, addedTier, itemsCount: st.totalItems };
      }
    }
    return null;
  }

  function normalizeStudyPlanObj(rawObj) {
    const raw = (rawObj && typeof rawObj === 'object') ? rawObj : {};
    const examDate = typeof raw.examDate === 'string' ? raw.examDate.trim() : '';
    const rawStart = typeof raw.planStartDate === 'string' ? raw.planStartDate.trim() : '';

    const clampWd = v => Math.min(480, Math.max(20, Math.round(Number(v))));
    const clampWe = v => Math.min(600, Math.max(20, Math.round(Number(v))));
    const clampLegacy = v => Math.min(480, Math.max(20, Math.round(Number(v))));

    const hasWd = _hasFinitePlanNum(raw.weekdayMinutes);
    const hasWe = _hasFinitePlanNum(raw.weekendMinutes);
    const hasLegacy = _hasFinitePlanNum(raw.dailyMinutesBudget);

    let weekdayMinutes;
    let weekendMinutes;
    let dailyMinutesBudget;

    if (hasWd || hasWe) {
      const legacyRef = hasLegacy ? clampLegacy(raw.dailyMinutesBudget) : null;
      weekdayMinutes = hasWd
        ? clampWd(raw.weekdayMinutes)
        : (legacyRef !== null ? legacyRef : DEFAULT_STUDY_PLAN.weekdayMinutes);
      weekendMinutes = hasWe
        ? clampWe(raw.weekendMinutes)
        : (legacyRef !== null
            ? Math.min(480, Math.max(20, Math.round((legacyRef * 1.4) / 15) * 15))
            : DEFAULT_STUDY_PLAN.weekendMinutes);
      dailyMinutesBudget = clampLegacy(Math.round((weekdayMinutes * 5 + weekendMinutes * 2) / 7));
    } else if (hasLegacy) {
      dailyMinutesBudget = clampLegacy(raw.dailyMinutesBudget);
      weekdayMinutes = dailyMinutesBudget;
      weekendMinutes = Math.min(480, Math.max(20, Math.round((dailyMinutesBudget * 1.4) / 15) * 15));
    } else {
      weekdayMinutes = DEFAULT_STUDY_PLAN.weekdayMinutes;
      weekendMinutes = DEFAULT_STUDY_PLAN.weekendMinutes;
      dailyMinutesBudget = clampLegacy(Math.round((weekdayMinutes * 5 + weekendMinutes * 2) / 7));
    }

    return {
      examDate,
      planStartDate: /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? rawStart : '',
      targetOverall: Number(raw.targetOverall) || DEFAULT_STUDY_PLAN.targetOverall,
      targets: {
        listening: Number(raw.targets && raw.targets.listening) || DEFAULT_STUDY_PLAN.targets.listening,
        reading: Number(raw.targets && raw.targets.reading) || DEFAULT_STUDY_PLAN.targets.reading,
        writing: Number(raw.targets && raw.targets.writing) || DEFAULT_STUDY_PLAN.targets.writing,
        speaking: Number(raw.targets && raw.targets.speaking) || DEFAULT_STUDY_PLAN.targets.speaking
      },
      currentScores: {
        listening: (raw.currentScores && raw.currentScores.listening !== null && raw.currentScores.listening !== undefined && raw.currentScores.listening !== '') ? Number(raw.currentScores.listening) : null,
        reading: (raw.currentScores && raw.currentScores.reading !== null && raw.currentScores.reading !== undefined && raw.currentScores.reading !== '') ? Number(raw.currentScores.reading) : null,
        writing: (raw.currentScores && raw.currentScores.writing !== null && raw.currentScores.writing !== undefined && raw.currentScores.writing !== '') ? Number(raw.currentScores.writing) : null,
        speaking: (raw.currentScores && raw.currentScores.speaking !== null && raw.currentScores.speaking !== undefined && raw.currentScores.speaking !== '') ? Number(raw.currentScores.speaking) : null
      },
      vocabScope: VALID_VOCAB_SCOPES_LIST.includes(raw.vocabScope) ? raw.vocabScope : DEFAULT_STUDY_PLAN.vocabScope,
      scopeOverrides: normalizeScopeOverrides(
        raw.scopeOverrides,
        VALID_VOCAB_SCOPES_LIST.includes(raw.vocabScope) ? raw.vocabScope : DEFAULT_STUDY_PLAN.vocabScope
      ),
      stageOverrides: normalizeStageOverrides(raw.stageOverrides),
      moduleStages: normalizeModuleStages(raw.moduleStages),
      aheadStrategy: VALID_AHEAD_STRATEGIES_LIST.includes(raw.aheadStrategy) ? raw.aheadStrategy : DEFAULT_STUDY_PLAN.aheadStrategy,
      baselineTouched: normalizeBaselineTouched(raw.baselineTouched),
      studyDaysPerWeek: Math.min(7, Math.max(1, Math.round(Number(raw.studyDaysPerWeek) || DEFAULT_STUDY_PLAN.studyDaysPerWeek))),
      sprintBufferDays: Math.min(30, Math.max(0, Math.round(
        (raw.sprintBufferDays !== undefined && raw.sprintBufferDays !== null && raw.sprintBufferDays !== '' && !isNaN(Number(raw.sprintBufferDays)))
          ? Number(raw.sprintBufferDays)
          : DEFAULT_STUDY_PLAN.sprintBufferDays
      ))),
      weekdayMinutes,
      weekendMinutes,
      dailyMinutesBudget,
      dailyReviewCap: _hasFinitePlanNum(raw.dailyReviewCap)
        ? Math.min(40, Math.max(8, Math.round(Number(raw.dailyReviewCap))))
        : DEFAULT_STUDY_PLAN.dailyReviewCap,
      dayOverrides: normalizeDayOverrides(raw.dayOverrides),
      weekendNewPace: VALID_WEEKEND_NEW_PACES_LIST.includes(raw.weekendNewPace)
        ? raw.weekendNewPace
        : DEFAULT_STUDY_PLAN.weekendNewPace,
      dismissedAdviceSig: typeof raw.dismissedAdviceSig === 'string' ? raw.dismissedAdviceSig.trim() : ''
    };
  }

  function getStudyPlan(data) {
    let raw = (data && data.studyPlan) || (data && data.meta && data.meta.studyPlan) || null;
    if (!raw && typeof getMergedData === 'function') {
      const merged = getMergedData();
      if (merged && merged.studyPlan) raw = merged.studyPlan;
    }
    if (!raw) {
      raw = (typeof localState !== 'undefined' && localState && localState.studyPlan)
        || (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.studyPlan)
        || {};
    }
    return normalizeStudyPlanObj(raw);
  }

  function saveStudyPlan(planObj) {
    const src = (planObj && typeof planObj === 'object') ? planObj : {};
    const mergedPrePlan = typeof getMergedData === 'function' ? getMergedData() : null;
    const prevRaw = (mergedPrePlan && mergedPrePlan.studyPlan)
      || (typeof localState !== 'undefined' && localState && localState.studyPlan)
      || (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.studyPlan)
      || {};
    const prevNorm = normalizeStudyPlanObj(prevRaw);
    const prevExam = typeof prevRaw.examDate === 'string' ? prevRaw.examDate.trim() : '';
    const prevStart = (typeof prevRaw.planStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prevRaw.planStartDate.trim()))
      ? prevRaw.planStartDate.trim()
      : '';
    const nextExam = typeof src.examDate === 'string' ? src.examDate.trim() : '';
    const explicitStart = (typeof src.planStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src.planStartDate.trim()))
      ? src.planStartDate.trim()
      : '';

    const hasIncomingWdWe = _hasFinitePlanNum(src.weekdayMinutes) || _hasFinitePlanNum(src.weekendMinutes);
    const hasIncomingLegacyOnly = !hasIncomingWdWe && _hasFinitePlanNum(src.dailyMinutesBudget);
    const budgetPreviewInput = hasIncomingWdWe
      ? { ...prevRaw, ...src }
      : (hasIncomingLegacyOnly
          ? { ...prevRaw, ...src, weekdayMinutes: undefined, weekendMinutes: undefined }
          : { ...prevRaw, ...src });
    const nextNormPreview = normalizeStudyPlanObj(budgetPreviewInput);

    const nextVocabScope = VALID_VOCAB_SCOPES_LIST.includes(src.vocabScope) ? src.vocabScope : prevNorm.vocabScope;
    const scopeChanged = Boolean(src.vocabScope && src.vocabScope !== prevNorm.vocabScope);
    const nextScopeOverrides = src.scopeOverrides !== undefined
      ? normalizeScopeOverrides(src.scopeOverrides, nextVocabScope)
      : (scopeChanged ? {} : normalizeScopeOverrides(prevRaw.scopeOverrides, nextVocabScope));
    const scopeOverridesChanged = JSON.stringify(nextScopeOverrides) !== JSON.stringify(prevNorm.scopeOverrides || {});
    // Pure time-budget tweaks (weekdayMinutes/weekendMinutes/studyDaysPerWeek/sprintBufferDays) must NOT reset
    // planStartDate or wipe out accumulated ahead-of-schedule progress; only examDate or scope/override changes re-anchor.
    const scopeOrOverridesChanged = Boolean(scopeChanged || scopeOverridesChanged);

    let nextStart = '';
    let planWindowReset = false;
    if (nextExam) {
      if (src._forceReanchor && getTodayIso() <= nextExam) {
        nextStart = getTodayIso();
        planWindowReset = true;
      } else if (!src._keepStartDate && (nextExam !== prevExam || scopeOrOverridesChanged)) {
        nextStart = getTodayIso();
        planWindowReset = true;
      } else if (nextExam !== prevExam) {
        if (src._keepStartDate && explicitStart && explicitStart <= nextExam) {
          nextStart = explicitStart;
        } else {
          nextStart = getTodayIso();
          planWindowReset = true;
        }
      } else if (explicitStart && explicitStart <= nextExam) {
        nextStart = explicitStart;
        if (explicitStart !== prevStart) planWindowReset = true;
      } else if (prevStart && prevStart <= nextExam) {
        nextStart = prevStart;
      } else {
        nextStart = getTodayIso();
        planWindowReset = true;
      }
    }

    const nextOverrides = src.stageOverrides !== undefined
      ? normalizeStageOverrides(src.stageOverrides)
      : normalizeStageOverrides(prevRaw.stageOverrides);

    const nextModuleStages = src.moduleStages !== undefined
      ? normalizeModuleStages({ ...(prevRaw.moduleStages || {}), ...(src.moduleStages || {}) })
      : normalizeModuleStages(prevRaw.moduleStages);

    const nextAheadStrategy = VALID_AHEAD_STRATEGIES_LIST.includes(src.aheadStrategy)
      ? src.aheadStrategy
      : (VALID_AHEAD_STRATEGIES_LIST.includes(prevRaw.aheadStrategy) ? prevRaw.aheadStrategy : DEFAULT_STUDY_PLAN.aheadStrategy);

    const nextDayOverrides = src.dayOverrides !== undefined
      ? normalizeDayOverrides(src.dayOverrides)
      : normalizeDayOverrides(prevRaw.dayOverrides);

    const nextWeekendNewPace = VALID_WEEKEND_NEW_PACES_LIST.includes(src.weekendNewPace)
      ? src.weekendNewPace
      : (VALID_WEEKEND_NEW_PACES_LIST.includes(prevRaw.weekendNewPace) ? prevRaw.weekendNewPace : DEFAULT_STUDY_PLAN.weekendNewPace);

    const nextDismissedAdviceSig = typeof src.dismissedAdviceSig === 'string'
      ? src.dismissedAdviceSig.trim()
      : (typeof prevRaw.dismissedAdviceSig === 'string' ? prevRaw.dismissedAdviceSig.trim() : '');

    // Anchor baselineTouched whenever examDate/planStartDate is initialized, rescheduled, or scope/budget adjusted (V20 zero phantom debt)
    let nextBaseline = {};
    if (nextExam) {
      if (planWindowReset) {
        nextBaseline = captureBaselineTouched(typeof getMergedData === 'function' ? getMergedData() : null);
      } else if (src.baselineTouched !== undefined) {
        nextBaseline = normalizeBaselineTouched(src.baselineTouched);
      } else {
        nextBaseline = normalizeBaselineTouched(prevRaw.baselineTouched);
      }
    }

    const cleaned = { ...src };
    delete cleaned._keepStartDate;
    delete cleaned._forceReanchor;

    const nextStoredPlan = {
      ...DEFAULT_STUDY_PLAN,
      ...cleaned,
      examDate: nextExam,
      planStartDate: nextStart,
      vocabScope: nextVocabScope,
      stageOverrides: nextOverrides,
      moduleStages: nextModuleStages,
      scopeOverrides: nextScopeOverrides,
      aheadStrategy: nextAheadStrategy,
      dayOverrides: nextDayOverrides,
      weekendNewPace: nextWeekendNewPace,
      baselineTouched: nextBaseline,
      dismissedAdviceSig: nextDismissedAdviceSig,
      targets: { ...DEFAULT_STUDY_PLAN.targets, ...(src.targets || {}) },
      currentScores: { ...DEFAULT_STUDY_PLAN.currentScores, ...(src.currentScores || {}) }
    };

    if (hasIncomingWdWe) {
      nextStoredPlan.weekdayMinutes = nextNormPreview.weekdayMinutes;
      nextStoredPlan.weekendMinutes = nextNormPreview.weekendMinutes;
      nextStoredPlan.dailyMinutesBudget = nextNormPreview.dailyMinutesBudget;
    } else if (hasIncomingLegacyOnly) {
      // Preserve legacy dailyMinutesBudget verbatim without polluting raw stored object with default weekday/weekend
      nextStoredPlan.dailyMinutesBudget = nextNormPreview.dailyMinutesBudget;
      delete nextStoredPlan.weekdayMinutes;
      delete nextStoredPlan.weekendMinutes;
    } else if (_hasFinitePlanNum(prevRaw.weekdayMinutes) || _hasFinitePlanNum(prevRaw.weekendMinutes)) {
      nextStoredPlan.weekdayMinutes = prevNorm.weekdayMinutes;
      nextStoredPlan.weekendMinutes = prevNorm.weekendMinutes;
      nextStoredPlan.dailyMinutesBudget = prevNorm.dailyMinutesBudget;
    } else if (_hasFinitePlanNum(prevRaw.dailyMinutesBudget)) {
      nextStoredPlan.dailyMinutesBudget = prevNorm.dailyMinutesBudget;
      delete nextStoredPlan.weekdayMinutes;
      delete nextStoredPlan.weekendMinutes;
    }

    if (_hasFinitePlanNum(src.dailyReviewCap)) {
      nextStoredPlan.dailyReviewCap = nextNormPreview.dailyReviewCap;
    } else if (_hasFinitePlanNum(prevRaw.dailyReviewCap)) {
      nextStoredPlan.dailyReviewCap = prevNorm.dailyReviewCap;
    } else {
      nextStoredPlan.dailyReviewCap = DEFAULT_STUDY_PLAN.dailyReviewCap;
    }

    // Stamp monotonic studyPlan.updatedAt BEFORE getMergedData() so mergeStudyPlanObjects always picks the new plan
    const prevLocalPlanTs = (localState && localState.studyPlan && localState.studyPlan.updatedAt) || '';
    const prevBasePlanTs = (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.studyPlan && baseData.meta.studyPlan.updatedAt) || '';
    const prevMergedPlanTs = (prevRaw && prevRaw.updatedAt) || '';
    const srcPlanTs = (src && src.updatedAt) || '';
    nextStoredPlan.updatedAt = _nextMonotonicIsoSafe(prevLocalPlanTs, prevBasePlanTs, prevMergedPlanTs, srcPlanTs);

    const _pickPacingSigFields = p => ({
      examDate: p.examDate || '',
      planStartDate: p.planStartDate || '',
      targetOverall: p.targetOverall,
      targets: p.targets,
      weekdayMinutes: p.weekdayMinutes,
      weekendMinutes: p.weekendMinutes,
      dailyMinutesBudget: p.dailyMinutesBudget,
      studyDaysPerWeek: p.studyDaysPerWeek,
      sprintBufferDays: p.sprintBufferDays,
      vocabScope: p.vocabScope,
      scopeOverrides: p.scopeOverrides,
      stageOverrides: p.stageOverrides,
      aheadStrategy: p.aheadStrategy,
      weekendNewPace: p.weekendNewPace,
      dayOverrides: p.dayOverrides,
      baselineTouched: p.baselineTouched
    });
    const nextNorm = normalizeStudyPlanObj(nextStoredPlan);
    const pacingFieldsChanged = JSON.stringify(_pickPacingSigFields(prevNorm)) !== JSON.stringify(_pickPacingSigFields(nextNorm));

    localState.studyPlan = nextStoredPlan;
    if (typeof invalidateMergedCache === 'function') invalidateMergedCache();

    // Refresh today's cached startTargets ONLY when pacing-relevant parameters change or today is 'off'/'light':
    // - Pure no-op save on a normal day leaves existing dailyLog[today].startTargets untouched (zero wipe/jump!).
    // - Real pacing change or 'off'/'light' ALWAYS stamps monotonic startTargetsUpdatedAt & updatedAt (even on a
    //   fresh device with no prior startTargets) so stale remote startTargets can NEVER resurrect across sync!
    const today = getTodayIso();
    const nextTodayOverride = getDayOverride(nextStoredPlan, today);
    const bakedTodayLog = (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.dailyLog && baseData.meta.dailyLog[today]) || null;
    const localTodayLog = (localState.dailyLog && localState.dailyLog[today]) || null;
    if (pacingFieldsChanged || isNoNewWordOverride(nextTodayOverride)) {
      const mergedPre = typeof getMergedData === 'function' ? getMergedData() : null;
      const baseTodayLog = (mergedPre && mergedPre.dailyLog && mergedPre.dailyLog[today])
        || localTodayLog
        || bakedTodayLog
        || null;
      if (!localState.dailyLog) {
        localState.dailyLog = mergedPre && mergedPre.dailyLog ? { ...mergedPre.dailyLog } : {};
      }
      const monotonicStIso = _nextMonotonicIsoSafe(
        baseTodayLog && baseTodayLog.startTargetsUpdatedAt,
        bakedTodayLog && bakedTodayLog.startTargetsUpdatedAt,
        localTodayLog && localTodayLog.startTargetsUpdatedAt
      );
      const monotonicDayIso = _nextMonotonicIsoSafe(
        baseTodayLog && baseTodayLog.updatedAt,
        bakedTodayLog && bakedTodayLog.updatedAt,
        localTodayLog && localTodayLog.updatedAt,
        monotonicStIso
      );

      const updatedToday = baseTodayLog ? { ...baseTodayLog } : { done: 0, correct: 0, minutes: 0 };
      delete updatedToday.startTargets;
      updatedToday.startTargetsUpdatedAt = monotonicStIso;
      updatedToday.updatedAt = monotonicDayIso;

      if (isNoNewWordOverride(nextTodayOverride)) {
        // Explicit clear tombstone (null + monotonic startTargetsUpdatedAt) stops stale target resurrection on off/light days
        updatedToday.startTargets = null;
        localState.dailyLog[today] = updatedToday;
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      } else {
        // Compute fresh targets under the new plan for BOTH baked and local/LAN today logs (incl. fresh devices)
        localState.dailyLog[today] = updatedToday;
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
        const snapFresh = computeAdaptivePacingSnapshot(
          { ...(mergedPre || {}), studyPlan: localState.studyPlan, dailyLog: { ...((mergedPre && mergedPre.dailyLog) || {}), [today]: updatedToday } },
          localState.studyPlan
        );
        const refreshed = {};
        PACING_MOD_ORDER.forEach(m => {
          refreshed[m] = snapFresh.checkpoints[m] ? (Number(snapFresh.checkpoints[m].mandatoryNew) || 0) : 0;
        });
        localState.dailyLog[today] = {
          ...updatedToday,
          startTargets: refreshed,
          startTargetsUpdatedAt: monotonicStIso,
          updatedAt: monotonicDayIso
        };
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      }
    }

    markDirty();
    if (typeof window !== 'undefined' && typeof window.__reinitActiveDueTrainers === 'function') {
      window.__reinitActiveDueTrainers();
    }
  }

  function setDayOverride(isoDate, modeOrNull, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (!_isValidCalendarIso(isoDate)) return false;
    const today = getTodayIso();
    const ageDays = daysBetweenIso(isoDate, today);
    if (ageDays !== null && ageDays > 60) return false;
    const curPlan = getStudyPlan(typeof getMergedData === 'function' ? getMergedData() : null);
    const nextMap = { ...(curPlan.dayOverrides || {}) };
    if (modeOrNull === 'off' || modeOrNull === 'light') {
      nextMap[isoDate] = modeOrNull;
    } else {
      delete nextMap[isoDate];
    }
    saveStudyPlan({ ...curPlan, dayOverrides: nextMap, _keepStartDate: true });
    if (!o.silent) {
      if (typeof renderAll === 'function') renderAll();
      if (typeof showToast === 'function') {
        const modeTxt = modeOrNull === 'off' ? '🛌 休整日' : (modeOrNull === 'light' ? '🌿 极简保底日' : '正常学习日');
        showToast(`已将 ${isoDate} 设为「${modeTxt}」`);
      }
    }
    return true;
  }

  function setDayOverridesBatch(dateModeMap, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (!dateModeMap || typeof dateModeMap !== 'object') return 0;
    const today = getTodayIso();
    const curPlan = getStudyPlan(typeof getMergedData === 'function' ? getMergedData() : null);
    const nextMap = { ...(curPlan.dayOverrides || {}) };
    let changed = 0;
    Object.keys(dateModeMap).forEach(iso => {
      if (!_isValidCalendarIso(iso)) return;
      const ageDays = daysBetweenIso(iso, today);
      if (ageDays !== null && ageDays > 60) return;
      const mode = dateModeMap[iso];
      if (mode === 'off' || mode === 'light') {
        if (nextMap[iso] !== mode) { nextMap[iso] = mode; changed++; }
      } else if (Object.prototype.hasOwnProperty.call(nextMap, iso)) {
        delete nextMap[iso];
        changed++;
      }
    });
    if (changed > 0) {
      saveStudyPlan({ ...curPlan, dayOverrides: nextMap, _keepStartDate: true });
    }
    if (!o.silent && changed > 0) {
      if (typeof renderAll === 'function') renderAll();
    }
    return changed;
  }

  function reanchorStudyPlanFromToday(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const merged = typeof getMergedData === 'function' ? getMergedData() : null;
    const curPlan = getStudyPlan(merged);
    const today = getTodayIso();
    if (!curPlan.examDate || curPlan.examDate < today) {
      if (!o.silent && typeof showToast === 'function') {
        showToast('请先设置一个未来的目标考试日期后再重排阶段');
      }
      return false;
    }
    saveStudyPlan({ ...curPlan, planStartDate: today, _forceReanchor: true });
    if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
    if (!o.silent) {
      if (typeof renderAll === 'function') renderAll();
      if (typeof showToast === 'function') {
        showToast(`已固定考期 ${curPlan.examDate} · 从今日（${today}）重新均衡排期！`);
      }
    }
    return true;
  }

  // Official IELTS 0.25-rounding overall score calculator (.25 -> .5, .75 -> next whole)
  function calcIeltsOverall(scores) {
    if (!scores) return null;
    const vals = MODULE_ORDER.map(m => scores[m]).filter(v => typeof v === 'number' && !isNaN(v) && v > 0);
    if (vals.length < 4) return null;
    const avg = (vals[0] + vals[1] + vals[2] + vals[3]) / 4;
    return Math.floor(avg * 2 + 0.5) / 2;
  }

  function tierInVocabScope(tier, scope) {
    const t = String(tier || 'T1').toUpperCase();
    if (scope === 'ALL') return true;
    if (scope === 'T1') return t === 'T1';
    if (scope === 'T1+T2') return t === 'T1' || t === 'T2';
    if (scope === 'T1-T3') return t === 'T1' || t === 'T2' || t === 'T3';
    return true;
  }

  // Selective pre-exam SRS clamping ONLY for vulnerable items (level<=2, wrong>0, or streak<=1)
  function applySelectivePreExamClamp(computedDue, level, wrong, streak, studyPlan) {
    const plan = (studyPlan && typeof studyPlan === 'object')
      ? normalizeStudyPlanObj(studyPlan.studyPlan || studyPlan)
      : getStudyPlan(null);
    const validExamDate = (plan && typeof plan.examDate === 'string' && _isValidCalendarIso(plan.examDate.trim()))
      ? plan.examDate.trim()
      : '';
    if (!validExamDate) return computedDue;
    const today = getTodayIso();
    if (!computedDue || computedDue <= today) return computedDue;
    const daysToExam = daysBetweenIso(today, validExamDate);
    if (daysToExam === null || daysToExam <= 0) return computedDue;
    const isVulnerable = (level <= 2) || (wrong > 0) || (streak <= 1);
    if (!isVulnerable) return computedDue;
    // On D-2+, clamp to examDate - 1 (strictly > today); on Exam Eve (D-1), clamp to validExamDate (tomorrow > today)
    // so rating L2/L3+ on D-1 NEVER pulls due back to <= today (infinite due-queue loop).
    const clampCeiling = daysToExam >= 2 ? addDaysIso(validExamDate, -1) : validExamDate;
    if (clampCeiling > today && computedDue > clampCeiling) {
      return clampCeiling;
    }
    return computedDue;
  }

  function _readOralLogSplitForDate(oralLog, isoDate) {
    if (!oralLog || typeof oralLog !== 'object' || !isoDate) {
      return { total: 0, word: 0, sentence: 0 };
    }
    const v = oralLog[isoDate];
    if (typeof v === 'number' && isFinite(v)) {
      return { total: Math.max(0, Math.round(v)), word: 0, sentence: 0 };
    }
    if (Array.isArray(v)) {
      return { total: v.length, word: 0, sentence: 0 };
    }
    if (v && typeof v === 'object') {
      const word = (typeof v.word === 'number' && isFinite(v.word)) ? Math.max(0, Math.round(v.word)) : 0;
      const sentence = (typeof v.sent === 'number' && isFinite(v.sent))
        ? Math.max(0, Math.round(v.sent))
        : ((typeof v.sentence === 'number' && isFinite(v.sentence)) ? Math.max(0, Math.round(v.sentence)) : 0);
      let total = 0;
      if (typeof v.count === 'number' && isFinite(v.count)) total = Math.max(total, Math.round(v.count));
      if (typeof v.shadowCount === 'number' && isFinite(v.shadowCount)) total = Math.max(total, Math.round(v.shadowCount));
      if (typeof v.total === 'number' && isFinite(v.total)) total = Math.max(total, Math.round(v.total));
      if (Array.isArray(v.items)) total = Math.max(total, v.items.length);
      total = Math.max(total, word + sentence);
      return { total, word, sentence };
    }
    return { total: 0, word: 0, sentence: 0 };
  }

  function _readOralLogCountForDate(oralLog, isoDate) {
    return _readOralLogSplitForDate(oralLog, isoDate).total;
  }

  function _hasActivityOnDate(dailyLog, speakingOralLog, iso) {
    const rec = dailyLog && dailyLog[iso];
    if (rec && (
      Number(rec.done) > 0 ||
      Number(rec.examDone) > 0 ||
      (rec.byModOral && Number(rec.byModOral.speaking) > 0) ||
      (rec.byModOralWord && Number(rec.byModOralWord.speaking) > 0) ||
      (rec.byModOralSent && Number(rec.byModOralSent.speaking) > 0)
    )) {
      return true;
    }
    if (speakingOralLog && _readOralLogCountForDate(speakingOralLog, iso) > 0) return true;
    return false;
  }

  function detectRecentMissedDays(data, planOpt, todayOpt) {
    const d = data || {};
    const plan = planOpt || getStudyPlan(d);
    const today = (typeof todayOpt === 'string' && _isValidCalendarIso(todayOpt)) ? todayOpt : getTodayIso();
    const dailyLog = (d.dailyLog && typeof d.dailyLog === 'object') ? d.dailyLog : {};
    const oralLog = (d.uiMemory && d.uiMemory.speakingOralLog && typeof d.uiMemory.speakingOralLog === 'object')
      ? d.uiMemory.speakingOralLog
      : null;
    const overrides = (plan && plan.dayOverrides && typeof plan.dayOverrides === 'object') ? plan.dayOverrides : {};
    const daysPerWeek = plan && _hasFinitePlanNum(plan.studyDaysPerWeek)
      ? Math.min(7, Math.max(1, Math.round(Number(plan.studyDaysPerWeek))))
      : 7;
    const weeklyRestBudget = Math.max(0, 7 - daysPerWeek);

    // Find earliest active date strictly before today so brand-new users never get false missed days
    let earliestActive = '';
    const checkKey = iso => {
      if (_isValidCalendarIso(iso) && iso < today && _hasActivityOnDate(dailyLog, oralLog, iso)) {
        if (!earliestActive || iso < earliestActive) earliestActive = iso;
      }
    };
    Object.keys(dailyLog).forEach(checkKey);
    if (oralLog) Object.keys(oralLog).forEach(checkKey);
    if (!earliestActive) return [];

    // Walk backward from yesterday across any contiguous non-active absence (spanning 'off'/'light' bridges)
    // so learners who already studied yesterday (e.g., after a planned weekly rest day 5 days ago) NEVER get false alarms!
    const recentGapUnmarked = [];
    for (let i = 1; i <= 7; i++) {
      const iso = addDaysIso(today, -i);
      if (iso <= earliestActive) break;
      if (_hasActivityOnDate(dailyLog, oralLog, iso)) break;
      if (overrides[iso] === 'off' || overrides[iso] === 'light') continue;
      recentGapUnmarked.push(iso);
    }
    if (!recentGapUnmarked.length) return [];

    // Respect studyDaysPerWeek planned weekly rest budget: if total unmarked missed days in the last 7 days
    // are within (7 - studyDaysPerWeek), streak is already naturally protected with zero guilt!
    if (weeklyRestBudget > 0) {
      let totalUnmarked7 = 0;
      for (let i = 1; i <= 7; i++) {
        const iso = addDaysIso(today, -i);
        if (iso <= earliestActive) break;
        if (overrides[iso] === 'off' || overrides[iso] === 'light') continue;
        if (!_hasActivityOnDate(dailyLog, oralLog, iso)) totalUnmarked7++;
      }
      if (totalUnmarked7 <= weeklyRestBudget) return [];
    }

    return recentGapUnmarked.reverse();
  }

  function computeStreakDays(dailyLog, speakingOralLogOpt, studyPlanOpt) {
    const log = dailyLog || {};
    const oralLog = (speakingOralLogOpt && typeof speakingOralLogOpt === 'object') ? speakingOralLogOpt : null;
    const plan = (studyPlanOpt && typeof studyPlanOpt === 'object') ? studyPlanOpt : null;
    const overrides = (plan && plan.dayOverrides && typeof plan.dayOverrides === 'object') ? plan.dayOverrides : {};
    const daysPerWeek = plan && _hasFinitePlanNum(plan.studyDaysPerWeek)
      ? Math.min(7, Math.max(1, Math.round(Number(plan.studyDaysPerWeek))))
      : 7;
    const weeklyRestBudget = Math.max(0, 7 - daysPerWeek);
    const today = getTodayIso();
    const hasActivity = iso => _hasActivityOnDate(log, oralLog, iso);

    let streak = 0;
    let cursor = today;
    if (!hasActivity(cursor)) {
      cursor = addDaysIso(today, -1);
    }

    const usedImplicitRestDates = [];
    let steps = 0;
    while (steps < 3650) {
      steps++;
      if (hasActivity(cursor)) {
        streak++;
        cursor = addDaysIso(cursor, -1);
        continue;
      }
      // Declared 'off' or 'light' days act as transparent streak bridges (neither increment nor break)
      if (overrides[cursor] === 'off' || overrides[cursor] === 'light') {
        cursor = addDaysIso(cursor, -1);
        continue;
      }
      // Up to (7 - studyDaysPerWeek) unmarked rest days per rolling 7-day window act as transparent bridges
      if (weeklyRestBudget > 0) {
        let usedIn7 = 0;
        for (let ui = 0; ui < usedImplicitRestDates.length; ui++) {
          const diff = daysBetweenIso(cursor, usedImplicitRestDates[ui]);
          if (diff !== null && diff >= 0 && diff < 7) usedIn7++;
        }
        if (usedIn7 < weeklyRestBudget) {
          usedImplicitRestDates.push(cursor);
          cursor = addDaysIso(cursor, -1);
          continue;
        }
      }
      break;
    }
    return streak;
  }

  // =========================================================================
  // Sequential Multi-Stage Roadmap & Per-Module Checkpoint Engine
  // =========================================================================
  function getModuleTierPacks(data, mod, tier) {
    const tNorm = String(tier || 'T1').toUpperCase();
    const packs = (data && Array.isArray(data.packs)) ? data.packs : [];
    const regular = packs.filter(p =>
      p && p.module === mod &&
      !String(p.id || '').endsWith('-CUSTOM') &&
      String(p.tier || 'T1').toUpperCase() === tNorm
    );
    if (regular.length) return regular;
    return packs.filter(p =>
      p && p.module === mod &&
      String(p.id || '').endsWith('-CUSTOM') &&
      Array.isArray(p.items) &&
      p.items.some(it => it && it.w && String(it.t || p.tier || 'T1').toUpperCase() === tNorm)
    );
  }

  function getTierItemStats(data, tier, modOpt) {
    const tNorm = String(tier || 'T1').toUpperCase();
    const packs = (data && Array.isArray(data.packs)) ? data.packs : [];
    const srsMap = (data && data.srs) || {};
    const seen = new Set();
    let totalItems = 0;
    let touchedItems = 0;
    let nonWeakItems = 0;
    let solidItems = 0;

    for (let pi = 0; pi < packs.length; pi++) {
      const pk = packs[pi];
      if (!pk || !Array.isArray(pk.items)) continue;
      if (modOpt && pk.module !== modOpt) continue;
      const pkTier = String(pk.tier || 'T1').toUpperCase();
      for (let ii = 0; ii < pk.items.length; ii++) {
        const it = pk.items[ii];
        if (!it || !it.w) continue;
        const itemTier = String(it.t || pkTier).toUpperCase();
        if (itemTier !== tNorm) continue;
        const k = srsKey(pk.module, it.w);
        if (seen.has(k)) continue;
        seen.add(k);
        totalItems++;
        const rec = srsMap[k];
        if (rec) {
          touchedItems++;
          const lv = Number(rec.level) || 1;
          if (lv >= 2) nonWeakItems++;
          if (lv >= 3) solidItems++;
        }
      }
    }

    const touchedPct = totalItems ? Math.round((touchedItems / totalItems) * 100) : 0;
    const nonWeakPct = totalItems ? Math.round((nonWeakItems / totalItems) * 100) : 0;
    // Conquest rule: 100% touched in SRS AND >= 85% escaped L1 (level >= 2), or empty tier
    const isConquered = totalItems === 0 || (touchedItems >= totalItems && (nonWeakItems / totalItems) >= 0.85);
    return { totalItems, touchedItems, nonWeakItems, solidItems, touchedPct, nonWeakPct, isConquered };
  }

  function allocateProportionalDays(totalDays, weights) {
    const n = weights.length;
    if (n === 0) return [];
    const out = new Array(n).fill(0);
    if (totalDays <= 0) return out;
    const positiveIdxs = [];
    for (let i = 0; i < n; i++) {
      if ((Number(weights[i]) || 0) > 0) positiveIdxs.push(i);
    }
    if (!positiveIdxs.length) {
      return allocateExactInts(totalDays, weights.map(() => 1));
    }
    const posWeights = positiveIdxs.map(i => Math.max(1, Number(weights[i]) || 1));
    const minEach = totalDays >= posWeights.length ? 1 : 0;
    const pool = totalDays - minEach * posWeights.length;
    const distributed = allocateExactInts(pool, posWeights);
    positiveIdxs.forEach((origIdx, k) => {
      out[origIdx] = minEach + distributed[k];
    });
    return out;
  }

  function computeSequentialRoadmap(data, planOpt) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : { packs: [], srs: {}, dailyLog: {}, notes: [], masteredSet: new Set() });
    const plan = planOpt ? normalizeStudyPlanObj(planOpt) : getStudyPlan(d);
    const today = getTodayIso();
    const globalBaseSeq = getVocabStageSequence(plan.vocabScope);

    // Effective roadmap tiers = union of global vocabScope + any per-module scopeOverrides / stageOverrides
    const seqSet = new Set(globalBaseSeq);
    const modsPerTier = {};
    TIER_ORDER.forEach(t => { modsPerTier[t] = []; });
    PACING_MOD_ORDER.forEach(m => {
      const mSeq = getModuleStageSequence(plan, m);
      mSeq.forEach(t => {
        seqSet.add(t);
        modsPerTier[t].push(m);
      });
    });
    const stageSeq = TIER_ORDER.filter(t => seqSet.has(t));
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;
    const isExamDay = Boolean(plan.examDate && daysLeft === 0);
    const isPastExam = Boolean(plan.examDate && daysLeft !== null && daysLeft < 0);
    const hasSchedule = Boolean(plan.examDate && daysLeft !== null && daysLeft >= 0);

    // Aggregate stats per tier across the modules participating in that tier
    const tierStats = {};
    const tierRemFromBaseline = {};
    let totalBaseSeqItems = 0;
    let totalSeqItems = 0;
    stageSeq.forEach(t => {
      const participating = modsPerTier[t] && modsPerTier[t].length ? modsPerTier[t] : PACING_MOD_ORDER;
      let totalItems = 0;
      let touchedItems = 0;
      let nonWeakItems = 0;
      let solidItems = 0;
      let remBaseline = 0;
      participating.forEach(m => {
        const st = getTierItemStats(d, t, m);
        totalItems += st.totalItems;
        touchedItems += st.touchedItems;
        nonWeakItems += st.nonWeakItems;
        solidItems += st.solidItems;
        const bt = Math.min(st.totalItems, getBaselineTouchedForModTier(plan, m, t));
        remBaseline += Math.max(0, st.totalItems - bt);
      });
      const touchedPct = totalItems ? Math.round((touchedItems / totalItems) * 100) : 0;
      const nonWeakPct = totalItems ? Math.round((nonWeakItems / totalItems) * 100) : 0;
      const isConquered = totalItems === 0 || (touchedItems >= totalItems && (nonWeakItems / totalItems) >= 0.85);
      tierStats[t] = { totalItems, touchedItems, nonWeakItems, solidItems, touchedPct, nonWeakPct, isConquered };
      tierRemFromBaseline[t] = remBaseline;
      totalSeqItems += totalItems;
      if (globalBaseSeq.includes(t)) totalBaseSeqItems += totalItems;
    });
    const useRealWeights = totalSeqItems >= 20;

    let planStartDate = '';
    let sprintStartDate = '';
    let effSprintDays = plan.sprintBufferDays;
    let nonSprintDays = 0;
    let futureOffDaysBeforeSprint = 0;
    let futureLightDaysBeforeSprint = 0;
    let futureNoNewDaysBeforeSprint = 0;
    let allOffDaysBeforeSprint = 0;
    let allLightDaysBeforeSprint = 0;
    let allNoNewDaysBeforeSprint = 0;
    let effectiveNonSprintDays = 0;
    let stageAllocDays = stageSeq.map(() => 0);
    let stageEffectiveAllocDays = stageSeq.map(() => 0);
    let stageCalendarRanges = stageSeq.map(() => ({ startDate: '', endDate: '', days: 0, effectiveDays: 0, offDays: 0, lightDays: 0, noNewDays: 0 }));

    if (hasSchedule) {
      planStartDate = (plan.planStartDate && plan.planStartDate <= plan.examDate && plan.planStartDate <= today)
        ? plan.planStartDate
        : today;
      const totalSpan = Math.max(0, daysBetweenIso(planStartDate, plan.examDate));
      effSprintDays = Math.min(plan.sprintBufferDays, totalSpan);
      sprintStartDate = addDaysIso(plan.examDate, -effSprintDays);
      nonSprintDays = Math.max(0, totalSpan - effSprintDays);
      futureOffDaysBeforeSprint = sprintStartDate > today
        ? countOffDaysInRange(plan, today, sprintStartDate)
        : 0;
      futureLightDaysBeforeSprint = sprintStartDate > today
        ? countLightDaysInRange(plan, today, sprintStartDate)
        : 0;
      futureNoNewDaysBeforeSprint = futureOffDaysBeforeSprint + futureLightDaysBeforeSprint;
      allOffDaysBeforeSprint = sprintStartDate > planStartDate
        ? countOffDaysInRange(plan, planStartDate, sprintStartDate)
        : 0;
      allLightDaysBeforeSprint = sprintStartDate > planStartDate
        ? countLightDaysInRange(plan, planStartDate, sprintStartDate)
        : 0;
      allNoNewDaysBeforeSprint = allOffDaysBeforeSprint + allLightDaysBeforeSprint;
      effectiveNonSprintDays = Math.max(0, nonSprintDays - allNoNewDaysBeforeSprint);

      // Allocate pre-sprint effective study days proportionally across ALL tiers in stageSeq
      // (deducting BOTH 'off' and 'light' days so no-new-word overrides shift stage ranges cleanly!)
      const stageWeights = stageSeq.map(t => {
        if (!useRealWeights || tierStats[t].totalItems <= 0) return STAGE_FALLBACK_WEIGHTS[t] || 10;
        const remB = tierRemFromBaseline[t];
        if (remB > 0) return remB;
        // Already 100% touched at baseline: 0 days if conquered, else tiny L1 consolidation slice
        const remNonW = Math.max(0, tierStats[t].totalItems - tierStats[t].nonWeakItems);
        return tierStats[t].isConquered ? 0 : Math.max(1, remNonW);
      });

      if (allNoNewDaysBeforeSprint === 0 || effectiveNonSprintDays <= 0) {
        stageAllocDays = allocateProportionalDays(nonSprintDays, stageWeights);
        let c = planStartDate;
        stageCalendarRanges = stageSeq.map((_t, i) => {
          const dCnt = stageAllocDays[i] || 0;
          const sD = c;
          const eD = (i === stageSeq.length - 1) ? sprintStartDate : addDaysIso(c, dCnt);
          c = eD;
          const offCnt = countOffDaysInRange(plan, sD, eD);
          const lightCnt = countLightDaysInRange(plan, sD, eD);
          const noNewCnt = offCnt + lightCnt;
          const calCnt = Math.max(0, daysBetweenIso(sD, eD) || 0);
          return { startDate: sD, endDate: eD, days: calCnt, effectiveDays: Math.max(0, calCnt - noNewCnt), offDays: offCnt, lightDays: lightCnt, noNewDays: noNewCnt };
        });
        stageEffectiveAllocDays = stageCalendarRanges.map(r => r.effectiveDays);
      } else {
        stageEffectiveAllocDays = allocateProportionalDays(effectiveNonSprintDays, stageWeights);
        const ovMap = plan.dayOverrides || {};
        let c = planStartDate;
        stageCalendarRanges = stageSeq.map((_t, i) => {
          const sD = c;
          if (i === stageSeq.length - 1) {
            c = sprintStartDate;
          } else {
            let needEff = stageEffectiveAllocDays[i] || 0;
            while (needEff > 0 && c < sprintStartDate) {
              if (!isNoNewWordOverride(ovMap[c])) needEff--;
              c = addDaysIso(c, 1);
            }
          }
          const eD = c;
          const offCnt = countOffDaysInRange(plan, sD, eD);
          const lightCnt = countLightDaysInRange(plan, sD, eD);
          const noNewCnt = offCnt + lightCnt;
          const calCnt = Math.max(0, daysBetweenIso(sD, eD) || 0);
          return { startDate: sD, endDate: eD, days: calCnt, effectiveDays: Math.max(0, calCnt - noNewCnt), offDays: offCnt, lightDays: lightCnt, noNewDays: noNewCnt };
        });
        stageAllocDays = stageCalendarRanges.map(r => r.days);
      }
    }

    const inSprint = Boolean(hasSchedule && (isExamDay || (effSprintDays > 0 && daysLeft <= effSprintDays)));
    let calendarStageIdx = 1; // 1-based across stageSeq; stageSeq.length + 1 means Sprint
    let firstUnconqueredFound = false;

    const stages = stageSeq.map((tier, i) => {
      const st = tierStats[tier];
      const isExtendedTier = !globalBaseSeq.includes(tier);
      const rng = stageCalendarRanges[i] || { startDate: '', endDate: '', days: 0, effectiveDays: 0, offDays: 0, lightDays: 0, noNewDays: 0 };
      const days = hasSchedule ? rng.days : 0;
      const effectiveDays = hasSchedule ? rng.effectiveDays : 0;
      const offDays = hasSchedule ? rng.offDays : 0;
      const lightDays = hasSchedule ? (rng.lightDays || 0) : 0;
      const noNewDays = hasSchedule ? (rng.noNewDays || (offDays + lightDays)) : 0;
      const startDate = hasSchedule ? rng.startDate : '';
      const endDate = hasSchedule ? rng.endDate : '';

      const isGlobalDone = st.totalItems > 0 && st.isConquered;
      let status = 'upcoming';
      if (isGlobalDone) {
        status = 'done';
      } else if (!firstUnconqueredFound) {
        status = 'active';
        firstUnconqueredFound = true;
      }

      const tm = (typeof TIER_META !== 'undefined' && TIER_META[tier]) ? TIER_META[tier] : { label: tier, short: tier, dot: '🟢' };
      const endDateInclusive = (hasSchedule && days > 0) ? getInclusiveStageEndIso(startDate, endDate) : '';
      const dateRangeLabel = !hasSchedule
        ? '设考期后排期'
        : (days === 0
          ? '0天（已并入后续）'
          : `${formatShortDateIso(startDate)} – ${formatShortDateIso(endDateInclusive)}`);

      return {
        tier,
        stageIdx: i + 1,
        label: isExtendedTier ? `拓展 · ${tier}` : `阶段 ${i + 1} · ${tier}`,
        subtitle: tm.label,
        dot: tm.dot,
        isSprint: false,
        isExtendedTier,
        participatingMods: (modsPerTier[tier] || []).slice(),
        startDate,
        endDate,
        endDateInclusive,
        startShort: (hasSchedule && days > 0) ? formatShortDateIso(startDate) : '',
        endShort: (hasSchedule && days > 0) ? formatShortDateIso(endDateInclusive) : '',
        dateRangeLabel,
        days,
        effectiveDays,
        offDays,
        lightDays,
        noNewDays,
        totalItems: st.totalItems,
        touchedItems: st.touchedItems,
        nonWeakItems: st.nonWeakItems,
        solidItems: st.solidItems,
        touchedPct: st.touchedPct,
        nonWeakPct: st.nonWeakPct,
        pct: st.nonWeakPct,
        isConquered: isGlobalDone,
        status
      };
    });

    // Consistent half-open boundary [startDate, endDate):
    // When today === endDate, stageDaysLeft === 0 -> stage has rolled over AND is overdue if undone!
    if (hasSchedule) {
      if (inSprint) {
        calendarStageIdx = stageSeq.length + 1;
      } else {
        calendarStageIdx = stages.length ? stages[stages.length - 1].stageIdx : 1;
        for (let i = 0; i < stages.length; i++) {
          if (today < stages[i].endDate || i === stages.length - 1) {
            calendarStageIdx = stages[i].stageIdx;
            break;
          }
        }
      }
    }

    stages.forEach(node => {
      node.isCalendarCurrent = hasSchedule && !inSprint && node.stageIdx === calendarStageIdx;
      node.isOverdue = Boolean(hasSchedule && node.endDate && today >= node.endDate && node.status !== 'done' && (node.days > 0 || inSprint));
    });

    const sprintEndInclusive = (hasSchedule && effSprintDays > 0) ? getInclusiveStageEndIso(sprintStartDate, plan.examDate) : '';
    const sprintNode = {
      tier: 'SPRINT',
      stageIdx: stageSeq.length + 1,
      label: '考前冲刺',
      subtitle: '全真模考 · 错词收口',
      dot: '🏁',
      isSprint: true,
      isExtendedTier: false,
      participatingMods: PACING_MOD_ORDER.slice(),
      startDate: sprintStartDate,
      endDate: hasSchedule ? plan.examDate : '',
      endDateInclusive: sprintEndInclusive,
      startShort: (hasSchedule && effSprintDays > 0) ? formatShortDateIso(sprintStartDate) : '',
      endShort: (hasSchedule && effSprintDays > 0) ? formatShortDateIso(sprintEndInclusive) : '',
      dateRangeLabel: !hasSchedule
        ? `考前 ${plan.sprintBufferDays} 天`
        : (effSprintDays === 0
          ? '0天（已并入后续）'
          : `${formatShortDateIso(sprintStartDate)} – ${formatShortDateIso(sprintEndInclusive)}`),
      days: effSprintDays,
      totalItems: 0,
      touchedItems: 0,
      nonWeakItems: 0,
      solidItems: 0,
      touchedPct: 0,
      nonWeakPct: 0,
      pct: (hasSchedule && inSprint)
        ? (isExamDay
          ? 100
          : (effSprintDays > 0 ? Math.min(100, Math.max(0, Math.round(((effSprintDays - Math.max(0, daysLeft)) / effSprintDays) * 100))) : 100))
        : 0,
      isConquered: false,
      isCalendarCurrent: inSprint,
      isOverdue: false,
      status: inSprint ? 'active' : 'upcoming'
    };

    const allStagesConquered = stages.length > 0 && stages.every(s => s.totalItems === 0 || s.isConquered) && totalSeqItems > 0;
    const activeStageNode = inSprint
      ? sprintNode
      : (stages.find(s => s.status === 'active') || stages[stages.length - 1] || sprintNode);

    const hasExtendedScopes = Object.keys(plan.scopeOverrides || {}).some(m => plan.scopeOverrides[m] && plan.scopeOverrides[m] !== plan.vocabScope);
    const basePathLabel = VOCAB_SCOPE_PATH_LABELS[plan.vocabScope] || VOCAB_SCOPE_PATH_LABELS['T1+T2'];

    return {
      vocabScope: plan.vocabScope,
      pathLabel: hasExtendedScopes ? `${basePathLabel}（含单科拓展）` : basePathLabel,
      globalBaseSeq,
      stageSeq,
      hasSchedule,
      planStartDate,
      sprintStartDate,
      examDate: plan.examDate,
      daysLeft,
      isExamDay,
      isPastExam,
      effSprintDays,
      nonSprintDays,
      effectiveNonSprintDays,
      futureOffDaysBeforeSprint,
      futureLightDaysBeforeSprint,
      futureNoNewDaysBeforeSprint,
      allOffDaysBeforeSprint,
      allLightDaysBeforeSprint,
      allNoNewDaysBeforeSprint,
      inSprint,
      calendarStageIdx,
      allStagesConquered,
      activeStageNode,
      stages,
      sprintNode,
      nodes: [...stages, sprintNode]
    };
  }

  // Resolve exact 1-based Part index containing `itemCount` by walking actual cumulative pack sizes
  // (avoids proportional overshoot when trailing pack has fewer than 25 items).
  function resolvePartIndexForItemCount(packs, itemCount, totalStageItems, totalStageParts, tierOpt) {
    const partsCount = Math.max(0, Math.round(Number(totalStageParts) || (Array.isArray(packs) ? packs.length : 0)));
    if (!partsCount) return 0;
    const target = Number(itemCount) || 0;
    if (target <= 0) return 1;
    const totalItems = Math.max(0, Number(totalStageItems) || 0);
    if (totalItems > 0 && target >= totalItems) return partsCount;

    if (Array.isArray(packs) && packs.length > 0) {
      const tNorm = tierOpt ? String(tierOpt).toUpperCase() : '';
      let cum = 0;
      let countedAny = false;
      for (let i = 0; i < packs.length; i++) {
        const pk = packs[i];
        let pkCount = 0;
        if (pk && Array.isArray(pk.items)) {
          if (tNorm && String(pk.id || '').endsWith('-CUSTOM')) {
            for (let j = 0; j < pk.items.length; j++) {
              const it = pk.items[j];
              if (it && it.w && String(it.t || pk.tier || 'T1').toUpperCase() === tNorm) pkCount++;
            }
          } else {
            for (let j = 0; j < pk.items.length; j++) {
              const it = pk.items[j];
              if (it && it.w) pkCount++;
            }
          }
        } else if (typeof pk === 'number' && isFinite(pk) && pk > 0) {
          pkCount = Math.round(pk);
        } else if (pk && typeof pk.count === 'number' && isFinite(pk.count) && pk.count > 0) {
          pkCount = Math.round(pk.count);
        }
        if (pkCount > 0) countedAny = true;
        cum += pkCount;
        if (pkCount > 0 && target <= cum) {
          return Math.min(partsCount, i + 1);
        }
      }
      if (countedAny) return partsCount;
    }

    if (totalItems <= 0) return 1;
    return Math.min(partsCount, Math.max(1, Math.ceil((target / totalItems) * partsCount)));
  }

  function findCheckpointPartInTier(data, mod, tier) {
    const stagePacks = getModuleTierPacks(data, mod, tier);
    const totalStageParts = stagePacks.length;
    if (!totalStageParts) {
      return { activePart: null, activePartIdx: 0, totalStageParts: 0, passNumber: 0, stagePacks: [] };
    }
    const srsMap = (data && data.srs) || {};
    const tNorm = String(tier || 'T1').toUpperCase();
    const getItems = pk => {
      const list = Array.isArray(pk.items) ? pk.items : [];
      if (String(pk.id || '').endsWith('-CUSTOM')) {
        return list.filter(it => it && it.w && String(it.t || pk.tier || 'T1').toUpperCase() === tNorm);
      }
      return list.filter(it => it && it.w);
    };

    // Pass 1: first Part that still has untouched items
    for (let i = 0; i < stagePacks.length; i++) {
      const items = getItems(stagePacks[i]);
      if (!items.length) continue;
      const allTouched = items.every(it => Boolean(srsMap[srsKey(mod, it.w)]));
      if (!allTouched) {
        return { activePart: stagePacks[i], activePartIdx: i + 1, totalStageParts, passNumber: 1, stagePacks };
      }
    }

    // Pass 2: all Parts 100% touched; sweep first Part with L1 (< L2) weak items
    for (let i = 0; i < stagePacks.length; i++) {
      const items = getItems(stagePacks[i]);
      if (!items.length) continue;
      const allEscapedL1 = items.every(it => {
        const rec = srsMap[srsKey(mod, it.w)];
        return rec && (Number(rec.level) || 0) >= 2;
      });
      if (!allEscapedL1) {
        return { activePart: stagePacks[i], activePartIdx: i + 1, totalStageParts, passNumber: 2, stagePacks };
      }
    }

    // Pass 3: all items >= L2, find first Part not yet all L3+ solid
    for (let i = 0; i < stagePacks.length; i++) {
      const items = getItems(stagePacks[i]);
      if (!items.length) continue;
      const allSolid = items.every(it => {
        const rec = srsMap[srsKey(mod, it.w)];
        return rec && (Number(rec.level) || 0) >= 3;
      });
      if (!allSolid) {
        return { activePart: stagePacks[i], activePartIdx: i + 1, totalStageParts, passNumber: 3, stagePacks };
      }
    }

    // Pass 4: entire tier is L3+ solid
    return { activePart: stagePacks[totalStageParts - 1], activePartIdx: totalStageParts, totalStageParts, passNumber: 4, stagePacks };
  }

  // =========================================================================
  // Unified Single-Source-of-Truth Adaptive Pacing Coordinator
  // =========================================================================
  let _pacingSnapshotCache = null;
  let _pacingSnapshotCacheRev = -1;
  let _pacingSnapshotCacheToday = '';
  let _pacingSnapshotCacheDataRef = null;

  function computeAdaptivePacingSnapshot(data, planOpt) {
    const d = data || (typeof getMergedData === 'function'
      ? getMergedData()
      : { packs: [], srs: {}, dailyLog: {}, notes: [], masteredSet: new Set() });
    const today = getTodayIso();
    const curRev = typeof _stateRev !== 'undefined' ? _stateRev : -1;
    if (
      !planOpt &&
      _pacingSnapshotCache !== null &&
      _pacingSnapshotCacheRev === curRev &&
      _pacingSnapshotCacheToday === today &&
      _pacingSnapshotCacheDataRef === d
    ) {
      return _pacingSnapshotCache;
    }
    const plan = planOpt ? normalizeStudyPlanObj(planOpt) : getStudyPlan(d);
    const todayOverride = getDayOverride(plan, today);
    const isOffDay = todayOverride === 'off';
    const isLightDay = todayOverride === 'light';
    const tomorrowIso = addDaysIso(today, 1);
    const tomorrowOverride = getDayOverride(plan, tomorrowIso);
    const isUniformWeekend = plan.weekendNewPace === 'uniform';
    const todayDow = new Date(`${today}T12:00:00`).getDay();
    const todayIsWeekend = (planOpt && typeof planOpt._forceWeekend === 'boolean')
      ? planOpt._forceWeekend
      : (todayDow === 0 || todayDow === 6);
    const dayType = isOffDay ? 'off' : (isLightDay ? 'light' : (todayIsWeekend ? 'weekend' : 'weekday'));
    const dayTypeLabel = isOffDay
      ? '休整日（已请假）'
      : (isLightDay ? '极简保底日' : (todayIsWeekend ? (isUniformWeekend ? '周末均速推进日' : '周末真题复盘日') : '工作日推进日'));
    const baseDayBudget = todayIsWeekend ? plan.weekendMinutes : plan.weekdayMinutes;
    const todayBudgetMinutes = isOffDay ? 0 : baseDayBudget;
    const velocity = computePersonalVelocityFactors(d);
    const scheduleHealth = computeScheduleHealth(plan, d);
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;
    const isExamDay = Boolean(plan.examDate && daysLeft === 0);
    const isPastExam = Boolean(plan.examDate && daysLeft !== null && daysLeft < 0);
    const roadmap = computeSequentialRoadmap(d, plan);
    const futureOffDaysBeforeSprint = Number(roadmap.futureOffDaysBeforeSprint) || 0;
    const futureLightDaysBeforeSprint = Number(roadmap.futureLightDaysBeforeSprint) || 0;
    const futureNoNewDaysBeforeSprint = Number(roadmap.futureNoNewDaysBeforeSprint) || (futureOffDaysBeforeSprint + futureLightDaysBeforeSprint);
    const recentMissedDays = detectRecentMissedDays(d, plan, today);
    const srsMap = d.srs || {};
    const studyRatio = plan.studyDaysPerWeek / 7;
    const avgWeightedPerCalDay = ((5 + 2 * (isUniformWeekend ? 1.0 : 0.35)) * studyRatio) / 7;

    // 1. Disjoint scopeMap accounting honoring per-module scopeOverrides & manual stageOverrides
    const scopeMap = new Map();
    (d.packs || []).forEach(pk => {
      if (!pk || !Array.isArray(pk.items) || !MODULE_ORDER.includes(pk.module)) return;
      pk.items.forEach(it => {
        if (!it || !it.w) return;
        const t = String(it.t || pk.tier || 'T1').toUpperCase();
        if (!isTierInModuleScope(t, plan, pk.module)) return;
        const k = srsKey(pk.module, it.w);
        if (!scopeMap.has(k)) {
          scopeMap.set(k, { mod: pk.module, w: it.w, t });
        }
      });
    });

    let unseenCount = 0;
    let dueInScopeCount = 0;
    let dueOutOfScopeCount = 0;
    let consolidatingCount = 0;
    let solidCount = 0;
    const unseenByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    const dueByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    const preExistingDueByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    const stillDueReviewedTodayByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    const srsTrackToday = (d.uiMemory && d.uiMemory.srsTodayTrack && d.uiMemory.srsTodayTrack.date === today)
      ? d.uiMemory.srsTodayTrack
      : null;
    const creditedNewSet = new Set(Array.isArray(srsTrackToday && srsTrackToday.creditedNew) ? srsTrackToday.creditedNew : []);
    const creditedRevSet = new Set(Array.isArray(srsTrackToday && srsTrackToday.creditedReview) ? srsTrackToday.creditedReview : []);
    const untrackedSet = new Set(Array.isArray(srsTrackToday && srsTrackToday.untracked) ? srsTrackToday.untracked : []);

    const isStillDueReviewedToday = (k, rec) => {
      if (!rec || rec.level !== 1) return false;
      const upd = String(rec.updated || (rec.updatedAt ? isoTimestampToLocalDate(String(rec.updatedAt)) : ''));
      if (upd !== today) return false;
      if (srsTrackToday) return creditedRevSet.has(k);
      return !creditedNewSet.has(k);
    };

    scopeMap.forEach((info, k) => {
      const rec = srsMap[k];
      if (!rec) {
        unseenCount++;
        unseenByMod[info.mod] = (unseenByMod[info.mod] || 0) + 1;
      } else if (rec.level === 1 || !rec.due || rec.due <= today) {
        dueInScopeCount++;
        dueByMod[info.mod] = (dueByMod[info.mod] || 0) + 1;
        if (!creditedNewSet.has(k)) {
          preExistingDueByMod[info.mod] = (preExistingDueByMod[info.mod] || 0) + 1;
        }
        if (isStillDueReviewedToday(k, rec)) {
          stillDueReviewedTodayByMod[info.mod] = (stillDueReviewedTodayByMod[info.mod] || 0) + 1;
        }
      } else if ((rec.level || 1) >= 4) {
        solidCount++;
      } else {
        consolidatingCount++;
      }
    });

    Object.keys(srsMap).forEach(k => {
      if (scopeMap.has(k)) return;
      const rec = srsMap[k];
      if (!rec || !rec.w) return;
      if (rec.level === 1 || !rec.due || rec.due <= today) {
        dueOutOfScopeCount++;
        if (dueByMod[rec.mod] !== undefined) {
          dueByMod[rec.mod]++;
          if (!creditedNewSet.has(k)) {
            preExistingDueByMod[rec.mod]++;
          }
          if (isStillDueReviewedToday(k, rec)) {
            stillDueReviewedTodayByMod[rec.mod] = (stillDueReviewedTodayByMod[rec.mod] || 0) + 1;
          }
        }
      }
    });

    const dueTotalCount = dueInScopeCount + dueOutOfScopeCount;
    const srsUpdatedTodayByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    const srsClearedReviewsTodayByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    let srsPoolSteadyReviews = 0;
    Object.keys(srsMap).forEach(k => {
      const rec = srsMap[k];
      if (!rec || srsUpdatedTodayByMod[rec.mod] === undefined) return;
      const upd = String(rec.updated || (rec.updatedAt ? isoTimestampToLocalDate(String(rec.updatedAt)) : ''));
      const isUntracked = untrackedSet.has(k);
      if (!isUntracked && upd === today) {
        srsUpdatedTodayByMod[rec.mod]++;
      }
      const isNewToday = creditedNewSet.has(k);
      const isClearedReviewToday = Boolean(
        !isUntracked && !isNewToday && upd === today && rec.due && rec.due > today && (Number(rec.level) || 0) >= 2 && (
          srsTrackToday ? creditedRevSet.has(k) : ((Number(rec.streak) || 0) >= 2 || (Number(rec.level) || 0) >= 3)
        )
      );
      if (isClearedReviewToday) {
        srsClearedReviewsTodayByMod[rec.mod]++;
      }
      if (!isNewToday) {
        const rawLv = Number(rec.level) || 1;
        const preLv = isClearedReviewToday ? Math.max(1, rawLv - 1) : rawLv;
        const rate = preLv <= 1 ? 0.50 : (preLv === 2 ? 0.35 : (preLv === 3 ? 0.25 : (preLv === 4 ? 0.12 : (preLv === 5 ? 0.06 : 0.03))));
        srsPoolSteadyReviews += rate;
      }
    });
    const totalScopeItems = scopeMap.size;
    const masteredSet = d.masteredSet instanceof Set ? d.masteredSet : new Set(Array.isArray(d.meta && d.meta.masteredIds) ? d.meta.masteredIds : []);
    const pendingNotesByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    (d.notes || []).forEach(n => {
      if (n && !masteredSet.has(n.id) && pendingNotesByMod[n.module] !== undefined) {
        pendingNotesByMod[n.module]++;
      }
    });
    const pendingNotes = PACING_MOD_ORDER.reduce((a, m) => a + pendingNotesByMod[m], 0);

    // 2. 3-Phase Engine Metadata
    let phaseId = 'unset';
    let phaseLabel = '未设考期';
    let phaseDesc = '设定目标考试日期后，系统将自动按「基础夯实 → 高频强化 → 冲刺模考」三阶段倒推每日任务与三层时长配比。';
    let phaseExamFloor = 25;

    if (daysLeft !== null) {
      if (daysLeft < 0) {
        phaseId = 'past';
        phaseLabel = '考期已过';
        phaseDesc = '所设考试日期已过，已暂停强制新词；请更新下一场目标考试日期以重新排程。';
        phaseExamFloor = 0;
      } else if (isExamDay) {
        phaseId = 'sprint';
        phaseLabel = '今日开考';
        phaseDesc = '今天正式开考！已暂停全部强制新词，仅可轻量浏览核心易错词，稳住心态发挥最佳状态。';
        phaseExamFloor = 0;
      } else if (roadmap.inSprint) {
        phaseId = 'sprint';
        phaseLabel = '冲刺模考期';
        phaseDesc = '暂停扩张拓展生词，专注收口薄弱错词与全真 CD-IELTS 计时连刷，稳定考场手感。';
        phaseExamFloor = 55;
      } else if (daysLeft <= 28) {
        phaseId = 'intensive';
        phaseLabel = '高频强化期';
        phaseDesc = '新词收尾 + 高频 SRS 复习 + 每日四科限时专项精炼，主攻提分短板。';
        phaseExamFloor = 35;
      } else {
        phaseId = 'foundation';
        phaseLabel = '基础夯实期';
        phaseDesc = '稳步推进核心词库学习与四科精析积累，超前科目自动均衡释放时长补短板。';
        phaseExamFloor = 25;
      }
    }

    // 3. Score-Gap Weights
    const targetOverallCalc = calcIeltsOverall(plan.targets) || plan.targetOverall;
    const currentOverallCalc = calcIeltsOverall(plan.currentScores);
    const gapBase = computeScoreGapWeights(plan.targets, plan.currentScores);
    const hasRealScores = gapBase.hasRealScores;
    const scorePlans = gapBase.plans;

    // 4. Today's Granular Activity Log
    const rawTodayRec = (d.dailyLog && d.dailyLog[today]) || null;
    const todayRec = rawTodayRec && typeof normalizeDailyLogEntry === 'function'
      ? normalizeDailyLogEntry(rawTodayRec)
      : rawTodayRec;
    // Ignore persisted startTargets when an explicit draft `planOpt` is passed OR on 'off'/'light'/Exam Day/Past Exam!
    const storedStartTargets = (!planOpt && !isOffDay && !isLightDay && !isExamDay && !isPastExam && todayRec && todayRec.startTargets && typeof todayRec.startTargets === 'object')
      ? todayRec.startTargets
      : null;

    // 5. Pass A: Per-Module Stage State, Sliding Window, Frozen Start-of-Day Target, Ahead Waiver & L1/L2 Minutes
    const modDraft = {};
    const dForPartition = planOpt ? { ...d, studyPlan: plan } : d;
    const daysToSprint = roadmap.hasSchedule && roadmap.sprintStartDate
      ? Math.max(0, daysBetweenIso(today, roadmap.sprintStartDate))
      : null;
    const effectiveDaysToSprint = daysToSprint !== null
      ? Math.max(0, daysToSprint - futureNoNewDaysBeforeSprint)
      : null;
    const weightedDaysToSprint = (roadmap.hasSchedule && roadmap.sprintStartDate && today < roadmap.sprintStartDate)
      ? computeWeightedNewWordDays(today, roadmap.sprintStartDate, plan.dayOverrides, plan.weekendNewPace, plan.studyDaysPerWeek)
      : 0;
    const fmtP = n => `Part ${String(n).padStart(2, '0')}`;
    const uiMemForSnap = (d && d.uiMemory && typeof d.uiMemory === 'object') ? d.uiMemory : {};
    const todaySrsTrack = (uiMemForSnap.srsTodayTrack && uiMemForSnap.srsTodayTrack.date === today)
      ? uiMemForSnap.srsTodayTrack
      : null;
    const todayCreditedNewSet = new Set(Array.isArray(todaySrsTrack && todaySrsTrack.creditedNew) ? todaySrsTrack.creditedNew : []);
    const countTierCreditedNewToday = (mod, tier) => {
      if (!todaySrsTrack || !todayCreditedNewSet.size) return null;
      const modPrefix = `w:${mod}:`;
      let hasModNew = false;
      for (const k of todayCreditedNewSet) {
        if (typeof k === 'string' && k.startsWith(modPrefix)) {
          hasModNew = true;
          break;
        }
      }
      if (!hasModNew) return null;
      const tNorm = String(tier || 'T1').toUpperCase();
      let cnt = 0;
      const seen = new Set();
      (d.packs || []).forEach(pk => {
        if (!pk || pk.module !== mod || !Array.isArray(pk.items)) return;
        const pkTier = String(pk.tier || 'T1').toUpperCase();
        pk.items.forEach(it => {
          if (!it || !it.w) return;
          if (String(it.t || pkTier).toUpperCase() !== tNorm) return;
          const k = srsKey(mod, it.w);
          if (seen.has(k)) return;
          seen.add(k);
          if (todayCreditedNewSet.has(k)) cnt++;
        });
      });
      return cnt;
    };

    PACING_MOD_ORDER.forEach(m => {
      const modScope = getModuleVocabScope(plan, m);
      const modStageSeq = getModuleStageSequence(plan, m);
      const unlockedTiers = [];
      const conqueredTiers = [];
      let autoTier = null;
      let lastNonEmptyTier = null;
      let totalModSeqItems = 0;
      const tierStatsMap = {};

      for (let i = 0; i < modStageSeq.length; i++) {
        const t = modStageSeq[i];
        const st = getTierItemStats(d, t, m);
        tierStatsMap[t] = st;
        totalModSeqItems += st.totalItems;
        if (st.totalItems > 0) lastNonEmptyTier = t;
        if (!autoTier) {
          unlockedTiers.push(t);
          if (st.isConquered) {
            if (st.totalItems > 0) conqueredTiers.push(t);
          } else {
            autoTier = t;
          }
        }
      }

      const allModStagesConquered = !autoTier && totalModSeqItems > 0;
      if (!autoTier) {
        if (totalModSeqItems > 0) {
          autoTier = lastNonEmptyTier || modStageSeq[modStageSeq.length - 1] || 'T1';
        } else {
          autoTier = modStageSeq[0] || 'T1';
          unlockedTiers.length = 0;
          unlockedTiers.push(autoTier);
        }
      }

      const rawOv = (plan.stageOverrides && plan.stageOverrides[m]) ? String(plan.stageOverrides[m]) : 'auto';
      const isManualOverride = TIER_ORDER.includes(rawOv);
      const overrideValue = isManualOverride ? rawOv : 'auto';
      const activeTier = isManualOverride ? rawOv : autoTier;
      const tierStat = tierStatsMap[activeTier] || getTierItemStats(d, activeTier, m);

      const roadmapPos = roadmap.stageSeq.indexOf(activeTier);
      const stageIdx = roadmapPos >= 0 ? (roadmapPos + 1) : 0;
      const stageNode = roadmapPos >= 0 ? roadmap.stages[roadmapPos] : null;
      const isScopeExtendedTier = Boolean(stageNode && stageNode.isExtendedTier);

      let stageStartDate = '';
      let stageEndDate = '';
      let stageDaysLeft = null;
      if (stageNode && stageNode.startDate && stageNode.endDate) {
        stageStartDate = stageNode.startDate;
        stageEndDate = stageNode.endDate;
        stageDaysLeft = daysBetweenIso(today, stageEndDate);
      } else if (roadmap.hasSchedule && roadmap.sprintStartDate) {
        stageStartDate = roadmap.planStartDate;
        stageEndDate = roadmap.sprintStartDate;
        stageDaysLeft = daysBetweenIso(today, stageEndDate);
      }
      const stageEndInclusive = stageEndDate ? getInclusiveStageEndIso(stageStartDate, stageEndDate) : '';

      // Active stage conquest: manual override MUST check active tier's own isConquered (Fixes #6!)
      const activeStageConquered = isManualOverride
        ? (tierStat.totalItems > 0 && tierStat.isConquered)
        : (allModStagesConquered || (tierStat.totalItems > 0 && tierStat.isConquered));
      const scopeConqueredEarly = allModStagesConquered && !isManualOverride && !roadmap.inSprint;

      const actualTouched = tierStat.touchedItems;
      const actualNonWeak = tierStat.nonWeakItems;
      const actualSolid = tierStat.solidItems;
      const totalStageItems = tierStat.totalItems;
      const unseenInStage = Math.max(0, totalStageItems - actualTouched);
      const l1InStage = Math.max(0, actualTouched - actualNonWeak);
      const needNonWeakToUnlock = Math.max(0, Math.ceil(totalStageItems * 0.85) - actualNonWeak);
      const isPass2Consolidation = totalStageItems > 0 && unseenInStage === 0 && !tierStat.isConquered;

      // Remaining unseen items in subsequent tiers of this module's modStageSeq
      const curModSeqPos = modStageSeq.indexOf(activeTier);
      let futureUnseenInMod = 0;
      if (curModSeqPos >= 0) {
        for (let fi = curModSeqPos + 1; fi < modStageSeq.length; fi++) {
          const ft = modStageSeq[fi];
          const fst = tierStatsMap[ft] || getTierItemStats(d, ft, m);
          futureUnseenInMod += Math.max(0, fst.totalItems - fst.touchedItems);
        }
      }

      const partInfo = findCheckpointPartInTier(d, m, activeTier);
      const stagePacks = Array.isArray(partInfo.stagePacks) ? partInfo.stagePacks : getModuleTierPacks(d, m, activeTier);
      const activePart = partInfo.activePart;
      const activePartIdx = partInfo.activePartIdx;
      const totalStageParts = partInfo.totalStageParts;
      const activePartId = activePart ? activePart.id : null;
      const activePartLabel = formatPartLabel(activePart, activePartIdx);

      // Today's granular counts (A3): only fall back to legacy byMod when entry predates granular schema
      const newTouchedToday = (todayRec && todayRec.byModNew && Number(todayRec.byModNew[m])) || 0;
      const reviewedToday = (todayRec && todayRec.byModReview && Number(todayRec.byModReview[m])) || 0;
      const aheadReviewedToday = (todayRec && todayRec.byModAheadReview && Number(todayRec.byModAheadReview[m])) || 0;
      const examDoneToday = (todayRec && todayRec.byModExam && Number(todayRec.byModExam[m])) || 0;
      const noteDoneToday = (todayRec && todayRec.byModNote && Number(todayRec.byModNote[m])) || 0;
      const rawOralWordToday = (rawTodayRec && rawTodayRec.byModOralWord && Number(rawTodayRec.byModOralWord[m])) || 0;
      const normOralWordToday = (todayRec && todayRec.byModOralWord && Number(todayRec.byModOralWord[m])) || 0;
      const rawOralSentToday = (rawTodayRec && rawTodayRec.byModOralSent && Number(rawTodayRec.byModOralSent[m])) || 0;
      const normOralSentToday = (todayRec && todayRec.byModOralSent && Number(todayRec.byModOralSent[m])) || 0;
      const rawOralToday = (rawTodayRec && rawTodayRec.byModOral && Number(rawTodayRec.byModOral[m])) || 0;
      const normOralToday = (todayRec && todayRec.byModOral && Number(todayRec.byModOral[m])) || 0;
      const uiOralSplit = m === 'speaking'
        ? _readOralLogSplitForDate(uiMemForSnap.speakingOralLog, today)
        : { total: 0, word: 0, sentence: 0 };
      const explicitOralSent = Math.max(0, Math.round(Math.max(rawOralSentToday, normOralSentToday, uiOralSplit.sentence)));
      const explicitOralWord = Math.max(0, Math.round(Math.max(rawOralWordToday, normOralWordToday, uiOralSplit.word)));
      const legacyOralTotal = Math.max(0, Math.round(Math.max(rawOralToday, normOralToday, uiOralSplit.total)));
      // V26.4 Honest Speaking Split:
      // - oralSentenceToday: ONLY explicit full-sentence shadows (byModOralSent, default 0 — NEVER inferred from legacy unsplit counts!)
      // - oralWordToday: word/chunk micro-echoes (byModOralWord or backward-compatible fallback legacyOralTotal - oralSentenceToday)
      // - oralShadowToday: total micro + sentence count kept for backward compatibility with historical dates
      const oralSentenceToday = explicitOralSent;
      const oralWordToday = Math.max(explicitOralWord, Math.max(0, legacyOralTotal - oralSentenceToday));
      const oralShadowToday = Math.max(legacyOralTotal, oralWordToday + oralSentenceToday);
      const legacyModDone = (todayRec && todayRec.byMod && Number(todayRec.byMod[m])) || 0;
      const hasGranularSchema = Boolean(
        rawTodayRec && (
          rawTodayRec.byModNew !== undefined ||
          rawTodayRec.byModReview !== undefined ||
          rawTodayRec.byModAheadReview !== undefined ||
          rawTodayRec.byModExam !== undefined ||
          rawTodayRec.byModNote !== undefined ||
          rawTodayRec.byModOral !== undefined ||
          rawTodayRec.byModOralWord !== undefined ||
          rawTodayRec.byModOralSent !== undefined
        )
      );
      const modGranularSum = newTouchedToday + reviewedToday + aheadReviewedToday + examDoneToday + noteDoneToday + oralShadowToday;
      const srsUpdToday = srsUpdatedTodayByMod[m] || 0;
      const unaccountedLegacyMod = Math.max(0, legacyModDone - modGranularSum);
      const unaccountedSrsToday = Math.max(0, srsUpdToday - (newTouchedToday + reviewedToday + aheadReviewedToday));
      const recoveredLegacyModNew = (hasGranularSchema && unaccountedLegacyMod > 0 && unaccountedSrsToday > 0)
        ? Math.min(unaccountedLegacyMod, unaccountedSrsToday)
        : 0;
      const effectiveNewToday = hasGranularSchema
        ? (newTouchedToday + recoveredLegacyModNew)
        : legacyModDone;
      const effectiveReviewToday = hasGranularSchema ? reviewedToday : 0;
      const effectiveVocabToday = hasGranularSchema ? (effectiveNewToday + reviewedToday) : legacyModDone;

      const revPart = typeof getDailyReviewPartition === 'function'
        ? getDailyReviewPartition(dForPartition, m)
        : null;
      const dueTotalMod = revPart ? revPart.totalDue : (dueByMod[m] || 0);
      const dueMod = revPart ? revPart.requiredCount : dueTotalMod;
      const dueBufferedMod = revPart ? revPart.bufferedCount : 0;
      const dueUrgentL1L2Mod = revPart ? revPart.urgentL1L2Count : 0;
      const reviewQuotaMet = revPart ? revPart.reviewQuotaMet : (dueMod === 0);
      const effRevTodayForDue = revPart ? Math.max(effectiveReviewToday, revPart.reviewedToday) : effectiveReviewToday;
      const revStillFromPart = revPart ? (Number(revPart.reviewedStillUrgent) || 0) : 0;
      const reviewStillDue = Math.min(effRevTodayForDue, Math.max(stillDueReviewedTodayByMod[m] || 0, revStillFromPart));
      const dueAtStartOfDay = dueMod + Math.max(0, effRevTodayForDue - reviewStillDue);

      // Reconstruct start-of-day touched & unseen (Fixes #3: 50% premature completion bug!
      // Tier-scoped when today's srsTodayTrack is present so Day-1 T1->T2 flips never subtract T1 new words from T2!)
      const tierNewToday = countTierCreditedNewToday(m, activeTier);
      const effectiveTierNewToday = tierNewToday !== null ? tierNewToday : effectiveNewToday;
      const unseenAtStartOfDay = Math.min(totalStageItems, unseenInStage + effectiveTierNewToday);
      const actualTouchedAtStartOfDay = Math.max(0, actualTouched - effectiveTierNewToday);

      // Baseline-anchored expected progress (A1 mid-prep examDate reschedule guard)
      // Self-heal Day-1 baseline against both corrupted higher and lower bounds (never swallow today's new words
      // and never under-anchor prior words due to old review-subtraction corruption).
      const rawBaseline = getBaselineTouchedForModTier(plan, m, activeTier);
      const selfHealedBaseline = (plan.planStartDate === today)
        ? actualTouchedAtStartOfDay
        : Math.min(rawBaseline, actualTouched);
      const effBaseline = Math.min(totalStageItems, Math.max(0, selfHealedBaseline));
      const remFromBaseline = Math.max(0, totalStageItems - effBaseline);

      let expectedByYesterday = effBaseline;
      let expectedItems = effBaseline;
      let expectedPartIdx = totalStageParts ? (activePartIdx || 1) : 0;
      let baseDaily = 0;

      const stageNoNewLeft = (stageEndDate && today < stageEndDate)
        ? countNoNewWordDaysInRange(plan, today, stageEndDate)
        : 0;
      const stageEffectiveDaysLeft = stageDaysLeft !== null
        ? Math.max(0, stageDaysLeft - stageNoNewLeft)
        : null;
      const stageWeightedDaysLeft = (stageEndDate && today < stageEndDate)
        ? computeWeightedNewWordDays(today, stageEndDate, plan.dayOverrides, plan.weekendNewPace, plan.studyDaysPerWeek)
        : 0;
      const todayEffInc = (isOffDay || isLightDay) ? 0 : 1;
      const todayRawWeight = todayEffInc === 0 ? 0 : (todayIsWeekend && !isUniformWeekend ? 0.35 : 1.0);

      if (isScopeExtendedTier && roadmap.hasSchedule && !roadmap.inSprint && totalStageItems > 0) {
        // Optional per-module extended tier (scopeOverrides / stageOverrides outside globalBaseSeq):
        // Honor this tier's allocated sequential window [stageStartDate, stageEndDate) weighted by overrides & weekendNewPace.
        const remWeighted = (stageEffectiveDaysLeft !== null && stageEffectiveDaysLeft > 0 && stageWeightedDaysLeft > 0)
          ? stageWeightedDaysLeft
          : (weightedDaysToSprint > 0 ? weightedDaysToSprint : Math.max(0.35, (daysToSprint || 1) * studyRatio));
        baseDaily = unseenAtStartOfDay > 0 ? Math.max(1, Math.ceil(unseenAtStartOfDay / Math.max(0.25, remWeighted))) : 0;
        expectedByYesterday = actualTouchedAtStartOfDay;
        expectedItems = Math.min(totalStageItems, actualTouchedAtStartOfDay + Math.round(baseDaily * todayRawWeight));
        expectedPartIdx = totalStageParts ? Math.max(1, activePartIdx || 1) : 0;
      } else if (roadmap.hasSchedule && stageStartDate && stageEndDate && totalStageItems > 0) {
        const stageSpanWeighted = computeWeightedNewWordDays(stageStartDate, stageEndDate, plan.dayOverrides, plan.weekendNewPace, plan.studyDaysPerWeek);
        const stageSpanRawW = computeWeightedNewWordDays(stageStartDate, stageEndDate, plan.dayOverrides, plan.weekendNewPace, 7);
        const stageSpanEffDays = Math.max(0.25, stageSpanWeighted);
        baseDaily = remFromBaseline > 0 ? Math.max(1, Math.ceil(remFromBaseline / stageSpanEffDays)) : 0;
        const elapsed = daysBetweenIso(stageStartDate, today);
        if (elapsed < 0) {
          // Future stage reached ahead of schedule
          expectedByYesterday = effBaseline;
          expectedItems = effBaseline;
          expectedPartIdx = totalStageParts
            ? resolvePartIndexForItemCount(stagePacks, expectedItems, totalStageItems, totalStageParts, activeTier)
            : 0;
        } else if (stageSpanRawW <= 0) {
          expectedByYesterday = effBaseline;
          expectedItems = effBaseline;
          expectedPartIdx = totalStageParts
            ? resolvePartIndexForItemCount(stagePacks, expectedItems, totalStageItems, totalStageParts, activeTier)
            : 0;
        } else {
          const elapsedRawW = elapsed > 0
            ? computeWeightedNewWordDays(stageStartDate, today, plan.dayOverrides, plan.weekendNewPace, 7)
            : 0;
          const fracYest = Math.min(1, Math.max(0, elapsedRawW / stageSpanRawW));
          const fracToday = Math.min(1, Math.max(0, (elapsedRawW + todayRawWeight) / stageSpanRawW));
          expectedByYesterday = Math.min(totalStageItems, effBaseline + Math.round(remFromBaseline * fracYest));
          expectedItems = remFromBaseline > 0
            ? Math.min(totalStageItems, Math.max(effBaseline + (todayRawWeight > 0 ? 1 : 0), effBaseline + Math.round(remFromBaseline * fracToday)))
            : totalStageItems;
          expectedPartIdx = totalStageParts
            ? resolvePartIndexForItemCount(stagePacks, expectedItems, totalStageItems, totalStageParts, activeTier)
            : 0;
        }
      } else if (totalStageItems > 0) {
        baseDaily = Math.max(5, Math.min(20, Math.ceil(totalStageItems / 20)));
      }

      const isOverdueStage = Boolean(roadmap.hasSchedule && !roadmap.inSprint && stageDaysLeft !== null && stageDaysLeft <= 0 && !activeStageConquered);

      // Determine Sprint behaviors (Fixes #10)
      const sprintArchivedStretch = Boolean(roadmap.inSprint && !isExamDay && activeTier !== 'T1' && !activeStageConquered && unseenInStage > 0);
      const sprintHasUnfinishedT1 = Boolean(roadmap.inSprint && !isExamDay && activeTier === 'T1' && !tierStat.isConquered);

      // Determine Pace Status (Zero red 'behind' guilt on 'off', 'light', Exam Day, or past exam!)
      let paceStatus = 'ontrack';
      if (activeStageConquered) {
        paceStatus = 'done';
      } else if (isOffDay) {
        paceStatus = 'rest';
      } else if (isLightDay) {
        paceStatus = 'light';
      } else if (isExamDay) {
        paceStatus = 'sprint_focus';
      } else if (isPastExam) {
        paceStatus = 'unset';
      } else if (!roadmap.hasSchedule) {
        paceStatus = 'unset';
      } else if (roadmap.inSprint) {
        paceStatus = sprintHasUnfinishedT1 ? 'sprint_t1_choice' : 'sprint_focus';
      } else if (isScopeExtendedTier) {
        paceStatus = isOverdueStage ? 'behind' : 'ontrack';
      } else if (isPass2Consolidation) {
        if ((stageIdx > 0 && stageIdx < roadmap.calendarStageIdx) || isOverdueStage) {
          paceStatus = 'behind';
        } else if (stageIdx > 0 && stageIdx > roadmap.calendarStageIdx) {
          paceStatus = 'ahead';
        } else {
          paceStatus = 'ontrack';
        }
      } else if (!isManualOverride && stageIdx > 0 && stageIdx > roadmap.calendarStageIdx) {
        paceStatus = 'ahead';
      } else if ((stageIdx > 0 && stageIdx < roadmap.calendarStageIdx) || isOverdueStage) {
        paceStatus = 'behind';
      } else {
        const aheadBuf = Math.max(5, Math.round(Math.max(1, baseDaily) * 0.5));
        const behindBuf = Math.max(3, Math.round(Math.max(1, baseDaily) * 0.25));
        if (actualTouched >= expectedItems + aheadBuf || (expectedItems > effBaseline && actualTouchedAtStartOfDay >= expectedItems)) {
          paceStatus = 'ahead';
        } else if (actualTouched < expectedByYesterday - behindBuf) {
          paceStatus = 'behind';
        } else {
          paceStatus = 'ontrack';
        }
      }

      const storedModTarget = (storedStartTargets && typeof storedStartTargets[m] === 'number')
        ? storedStartTargets[m]
        : null;
      const hasFrozenPositiveTarget = Boolean(
        !isOffDay && !isLightDay && !isExamDay && !isPastExam && storedModTarget !== null && storedModTarget > 0 && !roadmap.inSprint && !activeStageConquered
      );

      // A1 Ahead-Waiver check (evaluated against start-of-day position so completing today's quota never flickers)
      const isAheadStageAtStart = Boolean(
        !isManualOverride && !isScopeExtendedTier && roadmap.hasSchedule && !roadmap.inSprint &&
        stageIdx > 0 && stageIdx > roadmap.calendarStageIdx
      );
      const isAheadWithinStageAtStart = Boolean(
        !isScopeExtendedTier && roadmap.hasSchedule && !roadmap.inSprint && !isOverdueStage &&
        expectedItems > effBaseline && actualTouchedAtStartOfDay >= expectedItems
      );
      const isAheadWaived = Boolean(
        !isOffDay && !isLightDay &&
        !hasFrozenPositiveTarget &&
        plan.aheadStrategy === 'rebalance' &&
        !activeStageConquered &&
        !isPass2Consolidation &&
        !roadmap.inSprint &&
        totalStageItems > 0 &&
        (isAheadStageAtStart || isAheadWithinStageAtStart)
      );

      // Compute bounded daily catch-up ceiling <= ceil(1.35 * baseDaily) (Fixes #4!)
      const catchUpCap = baseDaily > 0 ? Math.max(1, Math.ceil(baseDaily * 1.35)) : 15;

      // Unscaled scheduled daily rate (words per full weekday weight 1.0, deducting both 'off'/'light'
      // days and honoring weekendNewPace 0.35x weighting without studyDaysPerWeek double-deduction)
      let unscaledDailyRate = 0;
      if (roadmap.hasSchedule && unseenAtStartOfDay > 0) {
        let rawDaily = 0;
        if (stageEffectiveDaysLeft !== null && stageEffectiveDaysLeft > 0 && stageWeightedDaysLeft > 0) {
          const effStageDays = Math.max(0.25, stageWeightedDaysLeft);
          rawDaily = Math.ceil(unseenAtStartOfDay / effStageDays);
        } else {
          // Sliding remaining window to Sprint (eliminates the stageDaysLeft<=0 -> 14 cliff!)
          const effToSprint = Math.max(0.25, weightedDaysToSprint > 0 ? weightedDaysToSprint : ((daysToSprint || 1) * studyRatio));
          const rateWithFuture = Math.ceil((unseenAtStartOfDay + futureUnseenInMod) / effToSprint);
          const rateStageOnly = Math.ceil(unseenAtStartOfDay / effToSprint);
          rawDaily = Math.max(rateWithFuture, rateStageOnly);
        }
        unscaledDailyRate = Math.max(1, Math.min(rawDaily, catchUpCap));
      }

      let mandatoryNew = 0;
      let projectedSlipDays = 0;
      let exceedsSprintCapacity = false;
      let optionalStretchNew = 0;

      if (isOffDay || isLightDay || isExamDay || isPastExam || activeStageConquered || roadmap.inSprint || totalStageItems === 0 || isPass2Consolidation) {
        mandatoryNew = 0;
      } else if (hasFrozenPositiveTarget) {
        // Frozen start-of-day target protects against mid-day target shrinkage & tier flips
        mandatoryNew = Math.max(0, storedModTarget);
      } else if (isAheadWaived) {
        mandatoryNew = 0;
        optionalStretchNew = unseenInStage > 0
          ? Math.min(unseenInStage, Math.max(5, Math.min(15, baseDaily || 10)))
          : 0;
      } else if (storedModTarget !== null) {
        mandatoryNew = Math.max(0, storedModTarget);
      } else if (unseenAtStartOfDay > 0) {
        const unscaledTarget = roadmap.hasSchedule ? unscaledDailyRate : (baseDaily || 12);
        // Weekend pacing (V20 / V26.5 / V26.7): when weekendNewPace === 'mock' (default), scale the
        // UNSCALED weekday rate by 0.35x BEFORE clamping to unseenAtStartOfDay so Layer 3 reserves
        // 真题套卷 + 1:1.3 精炼复盘 while a weekend stage-end day still receives its full planned quota!
        if (todayIsWeekend && !isUniformWeekend && unseenAtStartOfDay > 3) {
          mandatoryNew = Math.max(1, Math.min(unseenAtStartOfDay, Math.round(unscaledTarget * 0.35)));
        } else {
          mandatoryNew = Math.max(1, Math.min(unseenAtStartOfDay, unscaledTarget));
        }
      }

      // Total remaining unseen & lifecycle load across ALL tiers in this module's active scope (including upcoming T2/T3/T4)
      let totalModScopeUnseen = 0;
      for (let ti = 0; ti < modStageSeq.length; ti++) {
        const ts = tierStatsMap[modStageSeq[ti]] || getTierItemStats(d, modStageSeq[ti], m);
        totalModScopeUnseen += Math.max(0, ts.totalItems - ts.touchedItems);
      }
      const totalModRemUnseen = Math.max(totalModScopeUnseen, unseenInStage + futureUnseenInMod);
      const modVelF = (velocity.calibrated && velocity.factors && velocity.factors[m]) ? velocity.factors[m] : 1.0;
      const capDeltaRatioSnap = Math.max(0, (plan.dailyReviewCap - DEFAULT_STUDY_PLAN.dailyReviewCap) / DEFAULT_STUDY_PLAN.dailyReviewCap);
      const modLifecycleUnit = (MOD_FIRST_PASS_MIN[m] || 1.0) + (MOD_SRS_RESERVE_MIN[m] || 0.6) * (1 + capDeltaRatioSnap * 0.28);
      const modTotalLifecycleMin = totalModRemUnseen * modLifecycleUnit * modVelF;

      // Projected slip days (invariant mid-day, free of double-ceil false +1d on Day 1 or weekend stage-end days,
      // using weighted future new-word days matching weekendNewPace & non-double-deducted studyDaysPerWeek)
      if (!isOffDay && !isLightDay && roadmap.hasSchedule && !roadmap.inSprint && !activeStageConquered && unseenInStage > 0 && mandatoryNew > 0) {
        const futureCapRate = Math.max(1, catchUpCap);
        const overdueFutureRate = Math.max(1, unscaledDailyRate || catchUpCap);
        const remCalWindow = Math.max(0, stageEffectiveDaysLeft !== null ? stageEffectiveDaysLeft : 0);
        const remainingTodayQuota = Math.max(0, mandatoryNew - effectiveNewToday);
        const afterTodayUnseen = Math.max(0, unseenInStage - remainingTodayQuota);
        if (remCalWindow <= 0) {
          if (afterTodayUnseen <= 0) {
            projectedSlipDays = 1;
          } else {
            const extraWeightedDays = afterTodayUnseen / overdueFutureRate;
            projectedSlipDays = 1 + Math.ceil(extraWeightedDays / Math.max(0.14, avgWeightedPerCalDay));
          }
        } else if (afterTodayUnseen > 0) {
          const afterTodayWeighted = (stageEndDate && tomorrowIso < stageEndDate)
            ? computeWeightedNewWordDays(tomorrowIso, stageEndDate, plan.dayOverrides, plan.weekendNewPace, plan.studyDaysPerWeek)
            : 0;
          const afterTodayCap = futureCapRate * afterTodayWeighted;
          const shortfallWords = afterTodayUnseen - afterTodayCap;
          if (shortfallWords > 0.001) {
            const extraWeightedDays = shortfallWords / futureCapRate;
            projectedSlipDays = Math.max(1, Math.ceil(extraWeightedDays / Math.max(0.14, avgWeightedPerCalDay)));
          }
        }
        const maxCapBeforeSprint = Math.max(0.35, weightedDaysToSprint) * Math.max(1, catchUpCap);
        const planVocabTotalMin = (scheduleHealth.effectiveNonSprintDays !== null && scheduleHealth.effectiveNonSprintDays <= 0)
          ? 0
          : (scheduleHealth.vocabPoolWk * Math.max(0, scheduleHealth.nonSprintWeeks || 0));
        const realisticModOver = scheduleHealth.healthLevel !== 'ok' && (totalModRemUnseen > maxCapBeforeSprint * 1.05 || modTotalLifecycleMin > planVocabTotalMin * 0.72);
        if (realisticModOver) {
          exceedsSprintCapacity = true;
        }
      }

      // Layer 1 (Due SRS floor) & Layer 2 (Mandatory new vocab) minutes (V20 realistic cognitive cost × velocity)
      const velFactor = (velocity.calibrated && velocity.factors && velocity.factors[m]) ? velocity.factors[m] : 1.0;
      const itemCost = (MOD_FIRST_PASS_MIN[m] || MOD_ITEM_MIN_COST[m] || 1.0) * velFactor;
      const reviewCost = (MOD_SRS_RESERVE_MIN[m] || (itemCost * 0.58)) * velFactor;
      const layer1Minutes = isOffDay ? 0 : (dueAtStartOfDay > 0 ? Math.max(1, Math.round(dueAtStartOfDay * reviewCost)) : 0);
      const layer2Minutes = (isOffDay || isLightDay) ? 0 : (mandatoryNew > 0 ? Math.max(1, Math.round(mandatoryNew * itemCost)) : 0);

      // Track completion states (A1: separate isAheadCovered from genuine todayCompleted!)
      const vocabTargetTotal = mandatoryNew + dueAtStartOfDay;
      const newMet = mandatoryNew === 0 || effectiveNewToday >= mandatoryNew;
      const poolExhausted = Boolean(activeStageConquered || totalStageItems === 0 || unseenInStage === 0);
      const newQuotaMetOrExhausted = Boolean(newMet || poolExhausted);
      const dueMet = dueMod === 0;
      const vocabTrackMet = Boolean(dueMet && newQuotaMetOrExhausted);
      const speakingVocabMet = Boolean(m === 'speaking' && vocabTrackMet);
      // V26.4 Strict Dual-Track Speaking: Track 2 requires connected speech (examDoneToday>=1 or >=5 full-sentence shadows).
      // Single-word/chunk micro-echoes (oralWordToday) NEVER satisfy Track 2 on their own!
      const speakingOralGoalMet = Boolean(m === 'speaking' && (examDoneToday >= 1 || oralSentenceToday >= 5));
      const todayPracticed = (effectiveVocabToday + aheadReviewedToday + examDoneToday + noteDoneToday + oralShadowToday) > 0;
      const isAheadCovered = Boolean(isAheadWaived && mandatoryNew === 0 && dueMod === 0);
      const todayVocabDone = Boolean(
        !isAheadCovered && !activeStageConquered && (
          (vocabTargetTotal > 0 && newQuotaMetOrExhausted && dueMet && effectiveVocabToday > 0) ||
          (mandatoryNew > 0 && newQuotaMetOrExhausted && dueMod === 0 && effectiveNewToday > 0)
        )
      );
      // Genuine today-completed (used for checkmark & streak integrity; NEVER faked by ahead-covered 0-action!)
      // On 'light' day, zero remaining urgent SRS (dueMet) cleanly completes the module without full quota pressure.
      const todayCompleted = isOffDay
        ? Boolean(todayPracticed && dueMet)
        : (isLightDay
          ? Boolean(dueMet)
          : (m === 'speaking'
            ? Boolean(speakingVocabMet && speakingOralGoalMet)
            : Boolean(
                (todayVocabDone && dueMet) ||
                (activeStageConquered && dueMet && todayPracticed) ||
                (totalStageItems === 0 && dueMet && todayPracticed) ||
                (roadmap.inSprint && dueMet && (examDoneToday > 0 || noteDoneToday > 0 || effectiveReviewToday > 0)) ||
                (isAheadCovered && todayPracticed) ||
                (!roadmap.inSprint && mandatoryNew === 0 && dueMet && todayPracticed)
              )));

      const rawDeltaWords = expectedItems > effBaseline
        ? (actualTouched - expectedItems)
        : (actualTouched - effBaseline);
      const remainingTodayNew = Math.max(0, mandatoryNew - effectiveNewToday);
      const useQuotaRemainingForDelta = Boolean(
        paceStatus === 'ontrack' &&
        !todayCompleted &&
        !isAheadCovered &&
        !activeStageConquered &&
        !isPass2Consolidation &&
        !roadmap.inSprint &&
        remainingTodayNew > 0
      );
      const deltaWords = useQuotaRemainingForDelta ? -remainingTodayNew : rawDeltaWords;
      const deltaParts = (totalStageParts > 0 && expectedPartIdx > 0) ? (activePartIdx - expectedPartIdx) : 0;

      const nextExpandObj = scopeConqueredEarly ? getNextExpandScopeForMod(plan, m, d) : null;

      modDraft[m] = {
        mod: m,
        modScope,
        modStageSeq,
        activeTier,
        autoTier,
        isManualOverride,
        overrideValue,
        isScopeExtendedTier,
        stageIdx,
        stageStartDate,
        stageEndDate,
        stageEndInclusive,
        stageEndShort: formatShortDateIso(stageEndInclusive),
        stageDaysLeft,
        stageEffectiveDaysLeft,
        stageWeightedDaysLeft,
        isOverdueStage,
        unlockedTiers,
        conqueredTiers,
        allModStagesConquered,
        activeStageConquered,
        scopeConqueredEarly,
        nextExpandObj,
        activePart,
        activePartId,
        activePartLabel,
        activePartIdx,
        totalStageParts,
        passNumber: partInfo.passNumber,
        passMode: totalStageItems === 0
          ? 'empty'
          : (activeStageConquered ? 'conquered' : (isPass2Consolidation ? 'pass2_l1_consolidation' : 'pass1_new')),
        expectedPartIdx,
        expectedItems,
        expectedByYesterday,
        effBaseline,
        actualTouched,
        actualNonWeak,
        actualSolid,
        totalStageItems,
        unseenInStage,
        unseenAtStartOfDay,
        l1InStage,
        needNonWeakToUnlock,
        isPass2Consolidation,
        touchedPct: tierStat.touchedPct,
        nonWeakPct: tierStat.nonWeakPct,
        deltaWords,
        rawDeltaWords,
        deltaParts,
        baseDaily,
        unscaledDailyRate,
        catchUpCap,
        mandatoryNew,
        optionalStretchNew,
        projectedSlipDays,
        exceedsSprintCapacity,
        totalModRemUnseen,
        modTotalLifecycleMin,
        dueMod,
        dueBufferedMod,
        dueTotalMod,
        dueUrgentL1L2Mod,
        reviewQuotaMet,
        dueAtStartOfDay,
        newTouchedToday: effectiveNewToday,
        reviewedToday: effRevTodayForDue,
        examDoneToday,
        oralWordToday,
        oralSentenceToday,
        oralShadowToday,
        speakingOralGoalMet,
        speakingVocabMet,
        vocabTrackMet,
        noteDoneToday,
        todayVocabDone,
        todayDone: effectiveVocabToday,
        todayPracticed,
        todayCompleted,
        isAheadWaived,
        isAheadCovered,
        sprintArchivedStretch,
        sprintHasUnfinishedT1,
        paceStatus,
        layer1Minutes,
        layer2Minutes,
        pendingNotesMod: pendingNotesByMod[m] || 0
      };
    });

    // Aggregate 4-module lifecycle capacity check (eliminates T1 blind spot when combined T1+T2+... exceeds pre-sprint vocab budget)
    if (!isOffDay && !isLightDay && roadmap.hasSchedule && !roadmap.inSprint) {
      const planVocabTotalMin = (scheduleHealth.effectiveNonSprintDays !== null && scheduleHealth.effectiveNonSprintDays <= 0)
        ? 0
        : (scheduleHealth.vocabPoolWk * Math.max(0, scheduleHealth.nonSprintWeeks || 0));
      const totalAllModsLifecycleMin = PACING_MOD_ORDER.reduce((acc, m) => acc + (modDraft[m].modTotalLifecycleMin || 0), 0);
      if (totalAllModsLifecycleMin > planVocabTotalMin * 1.15) {
        PACING_MOD_ORDER.forEach(m => {
          if ((modDraft[m].totalModRemUnseen || 0) > 0) {
            modDraft[m].exceedsSprintCapacity = true;
          }
        });
      }
    }

    // 6. Pass B: 3-Layer Additive Time Budget & Layer-3 Score-Gap + Rebalance Distribution (V20/V26.5)
    const dueReviewCount = PACING_MOD_ORDER.reduce((a, m) => a + (modDraft[m].dueMod || 0), 0);
    const dueBufferedCount = PACING_MOD_ORDER.reduce((a, m) => a + (modDraft[m].dueBufferedMod || 0), 0);
    const budget = isOffDay
      ? 0
      : (isLightDay
        ? Math.max(20, Math.min(45, Number(baseDayBudget) || 30))
        : Math.max(20, Number(todayBudgetMinutes) || Number(plan.dailyMinutesBudget) || 120));
    const dueReviewMinutes = PACING_MOD_ORDER.reduce((a, m) => a + modDraft[m].layer1Minutes, 0);
    const vocabNewMinutes = PACING_MOD_ORDER.reduce((a, m) => a + modDraft[m].layer2Minutes, 0);
    const rawVocabMinutes = dueReviewMinutes + vocabNewMinutes;
    const residualMinutes = Math.max(0, budget - rawVocabMinutes);
    // Clamp Layer-3 floor to todayBudgetMinutes; on 'off'/'light' days Layer 3 is 0; on uniform weekends keep standard floor
    const effectiveExamFloor = (isOffDay || isLightDay)
      ? 0
      : (phaseId === 'sprint'
        ? Math.min(phaseExamFloor, budget)
        : (todayIsWeekend && !isUniformWeekend
            ? Math.min(budget, Math.max(phaseExamFloor, Math.round(budget * 0.45)))
            : Math.min(phaseExamFloor, Math.max(10, Math.round(budget * 0.35)))));
    const totalLayer3Minutes = (isOffDay || isLightDay) ? 0 : Math.max(residualMinutes, effectiveExamFloor);

    // Compute Layer-3 weights implementing A1 pivot (gap > 0) vs donate (gap <= 0)
    const anyDonating = PACING_MOD_ORDER.some(m => {
      const md = modDraft[m];
      const sp = scorePlans[m];
      return (md.isAheadWaived || md.scopeConqueredEarly) && sp.gap !== null && sp.gap <= 0;
    });

    const layer3Weights = PACING_MOD_ORDER.map(m => {
      const md = modDraft[m];
      const sp = scorePlans[m];
      let w = sp.weight;
      md.donatedMinutes = false;
      md.rebalanceMode = 'normal';

      if (md.isAheadWaived || md.scopeConqueredEarly) {
        if (sp.gap !== null && sp.gap <= 0) {
          // Met score target & ahead on vocab -> donate freed Layer-3 time to lagging/higher-gap modules
          w = Math.max(0.2, sp.weight * 0.45);
          md.donatedMinutes = true;
          md.rebalanceMode = 'donate';
        } else {
          // Score gap > 0 (or unset) & ahead on vocab -> pivot freed Layer-3 time into this module's exams/notes
          const noteBoost = md.pendingNotesMod > 0 ? 1.2 : 1.15;
          w = sp.weight * noteBoost;
          md.rebalanceMode = 'pivot_exam';
        }
      } else if (md.paceStatus === 'behind') {
        w = sp.weight * (anyDonating ? 1.25 : 1.1);
        if (anyDonating) md.rebalanceMode = 'boosted';
      } else if (anyDonating && (sp.gap === null || sp.gap > 0)) {
        w = sp.weight * 1.1;
      }
      return w;
    });

    const layer3Alloc = allocateExactInts(totalLayer3Minutes, layer3Weights);
    const modTotalMinsArr = PACING_MOD_ORDER.map((m, idx) => {
      modDraft[m].layer3Minutes = layer3Alloc[idx];
      modDraft[m].dailyMinutes = modDraft[m].layer1Minutes + modDraft[m].layer2Minutes + modDraft[m].layer3Minutes;
      return modDraft[m].dailyMinutes;
    });

    const estimatedMinutes = modTotalMinsArr.reduce((a, b) => a + b, 0);
    const sharePctAlloc = allocateExactInts(100, modTotalMinsArr);
    const examDrillMinutes = totalLayer3Minutes;

    // 7. Pass C: Finalize Unified modulePlans & checkpoints (Single Source of Truth!)
    const modulePlans = {};
    const checkpoints = {};
    let dailyNewQuota = 0;

    PACING_MOD_ORDER.forEach((m, idx) => {
      const md = modDraft[m];
      const sp = scorePlans[m];
      dailyNewQuota += md.mandatoryNew;

      // Stage label
      let stageLabel = `阶段 ${md.stageIdx || 1} · 攻克 ${md.activeTier}`;
      if (md.isManualOverride) stageLabel = `手动锁定 · ${md.activeTier}`;
      else if (isExamDay) stageLabel = '今日开考 · 保持状态';
      else if (roadmap.inSprint) stageLabel = `冲刺模考 · ${md.activeTier}`;
      else if (md.activeStageConquered) stageLabel = `已通关 · ${md.activeTier}`;
      else if (md.isScopeExtendedTier) stageLabel = `单科拓展 · ${md.activeTier}`;
      else stageLabel = `阶段 ${md.stageIdx} · 攻克 ${md.activeTier}`;

      // Pace label (Resolves #8 Pass-2 paradox, #4 slip label, #5 conquered, #10 sprint, A1 ahead-covered, V26.5 off/light!)
      let paceLabel = '';
      if (md.paceStatus === 'done') {
        paceLabel = `✓ ${md.activeTier} 本阶段已通关`;
      } else if (isOffDay) {
        paceLabel = md.dueMod > 0
          ? `🛌 今日休整日 · 0 强制新词 · 复习可选（待复 ${md.dueMod} 词）`
          : '🛌 今日休整日 · 安心休息，连击自动护航';
      } else if (isLightDay) {
        paceLabel = md.dueMod > 0
          ? `🌿 极简保底日 · 0 新词 · 仅清急需复习 ${md.dueMod} 词`
          : '🌿 极简保底已清零 · 连击护航 ✓';
      } else if (isExamDay) {
        paceLabel = md.dueMod > 0
          ? `🏁 今日开考 · 0 强制新词 · 可选轻量浏览 ${md.dueMod} 个易错词`
          : '🏁 今日开考 · 0 强制新词 · 稳住心态发挥最佳状态';
      } else if (isPastExam) {
        paceLabel = '📅 原定考期已过 · 已暂停强制新词，请更新下一场目标考期';
      } else if (md.isPass2Consolidation) {
        if (md.paceStatus === 'behind') {
          paceLabel = `🔁 L1 错词巩固期 · 待温习 ${md.l1InStage} 词（还需 ${md.needNonWeakToUnlock} 词达 85% 解锁下一阶段）`;
        } else {
          paceLabel = `🔁 L1 巩固回炉中（已触达 100% · 待巩固 ${md.l1InStage} 词，达 85% 自动晋级）`;
        }
      } else if (md.paceStatus === 'sprint_focus') {
        paceLabel = md.sprintArchivedStretch
          ? `🏁 冲刺期已暂存 ${md.activeTier} 拓展词（${md.unseenInStage} 词）· 聚焦错词收口与模考`
          : '🏁 冲刺模考期 · 专注错词收口与全真计时';
      } else if (md.paceStatus === 'sprint_t1_choice') {
        paceLabel = md.unseenInStage > 0
          ? `🏁 冲刺期：T1 尚余 ${md.unseenInStage} 个核心词未触达（可缩减冲刺期补完，或专注错词与模考）`
          : `🏁 冲刺期：T1 有 ${md.l1InStage} 个生疏词待巩固`;
      } else if (md.isAheadCovered && !(m === 'speaking' && md.todayCompleted)) {
        paceLabel = md.isManualOverride || md.stageIdx <= roadmap.calendarStageIdx
          ? `✓ 超前已覆盖（超前 +${Math.max(1, Math.abs(md.deltaWords))} 词 · 今日免强制新词）`
          : `✓ 超前已覆盖 · 已提前晋级 ${md.activeTier}（今日免强制新词）`;
      } else if (m === 'speaking' && md.todayCompleted) {
        const spDoneModeTxt = md.examDoneToday >= 1
          ? `实战 ${md.examDoneToday} 题${md.oralSentenceToday > 0 ? ` · 整句 ${md.oralSentenceToday} 句` : ''}`
          : `整句跟读 ${md.oralSentenceToday} 句`;
        paceLabel = `✓ 今日双轨已达标（${spDoneModeTxt}${md.oralWordToday > 0 ? ` · 词块 ${md.oralWordToday} 次` : ''}）`;
      } else if (md.todayCompleted) {
        paceLabel = '✓ 今日节奏已达标';
      } else if (m === 'speaking' && md.speakingVocabMet && !md.speakingOralGoalMet) {
        paceLabel = `词库已达标 · 差实战 1 题或整句跟读 ${Math.max(1, 5 - md.oralSentenceToday)} 句`;
      } else if (m === 'speaking' && md.speakingOralGoalMet && !md.speakingVocabMet) {
        const needNew = Math.max(0, md.mandatoryNew - md.newTouchedToday);
        const needBits = [];
        if (needNew > 0 && md.unseenInStage > 0) needBits.push(`新词 ${needNew}`);
        if (md.dueMod > 0) needBits.push(`待复习 ${md.dueMod}`);
        paceLabel = `开口已达标 · 词库尚差 ${needBits.length ? needBits.join(' + ') : '收尾'}`;
      } else if (md.paceStatus === 'unset') {
        paceLabel = md.totalStageParts
          ? `当前 ${md.activePartLabel || fmtP(md.activePartIdx)} / 共 ${md.totalStageParts} 组（已触达 ${md.touchedPct}%）`
          : '按今日实战建议稳步推进';
      } else if (!md.isScopeExtendedTier && !md.isManualOverride && md.stageIdx > 0 && !roadmap.inSprint && md.stageIdx > roadmap.calendarStageIdx) {
        paceLabel = `🚀 已提前晋级 ${md.activeTier} · 当前 ${md.activePartLabel || fmtP(md.activePartIdx)}`;
      } else if (md.paceStatus === 'ahead') {
        paceLabel = md.totalStageParts
          ? `计划应达 ${fmtP(md.expectedPartIdx)} · 当前 ${fmtP(md.activePartIdx)} · 超前 +${Math.abs(md.deltaWords)} 词`
          : `节奏超前 +${Math.abs(md.deltaWords)} 词`;
      } else if (md.paceStatus === 'behind') {
        const gapWords = Math.max(1, Math.abs(md.deltaWords));
        const slipTxt = md.projectedSlipDays > 0 ? ` · 预计顺延 +${md.projectedSlipDays} 天` : '';
        paceLabel = md.totalStageParts
          ? `计划应达 ${fmtP(md.expectedPartIdx)} · 当前 ${fmtP(md.activePartIdx)} · 距本段目标差 ${gapWords} 词${slipTxt}`
          : `距本段目标差 ${gapWords} 词${slipTxt}`;
      } else if (md.isScopeExtendedTier && md.paceStatus === 'ontrack') {
        const remTxt = daysToSprint !== null ? ` · 距冲刺 ${daysToSprint} 天` : '';
        paceLabel = md.totalStageParts
          ? `单科拓展 ${md.activeTier} · 当前 ${md.activePartLabel || fmtP(md.activePartIdx)}${remTxt}`
          : `单科拓展 ${md.activeTier} 稳步推进中`;
      } else {
        const slipTxt = md.projectedSlipDays > 0 ? ` · 预计顺延 +${md.projectedSlipDays} 天` : '';
        paceLabel = md.totalStageParts
          ? `计划应达 ${fmtP(md.expectedPartIdx)} · 当前 ${fmtP(md.activePartIdx)}${md.deltaWords < 0 ? ` · 今日待学 ${Math.abs(md.deltaWords)} 词` : ' · 节奏吻合'}${slipTxt}`
          : '节奏稳步推进中';
      }

      const drillPlan = buildAdaptiveModuleDrillAction(m, {
        ...md,
        tierId: sp.tierId,
        phaseId,
        isSprint: roadmap.inSprint,
        isWeekend: todayIsWeekend && !isUniformWeekend && !roadmap.inSprint
      });

      const availSet = new Set(md.modStageSeq);
      (d.packs || []).forEach(pk => {
        if (pk && pk.module === m && pk.tier && TIER_ORDER.includes(String(pk.tier).toUpperCase())) {
          availSet.add(String(pk.tier).toUpperCase());
        }
      });
      const availableTiers = TIER_ORDER.filter(t => availSet.has(t));

      // dailyTargetWords = genuine vocab workload for today (mandatoryNew + dueAtStartOfDay); 0 when conquered/ahead-covered (Fixes #5!)
      const dailyTargetWords = md.mandatoryNew + md.dueAtStartOfDay;

      modulePlans[m] = {
        mod: m,
        target: sp.target,
        current: sp.current,
        gap: sp.gap,
        tierId: sp.tierId,
        tierLabel: sp.tierLabel,
        tierBadge: sp.tierBadge,
        weight: sp.weight,
        sharePct: sharePctAlloc[idx],
        dailyMinutes: md.dailyMinutes,
        layer1Minutes: md.layer1Minutes,
        layer2Minutes: md.layer2Minutes,
        layer3Minutes: md.layer3Minutes,
        dailyNewWords: md.mandatoryNew,
        mandatoryNew: md.mandatoryNew,
        optionalStretchNew: md.optionalStretchNew,
        dueMod: md.dueMod,
        dueRequiredMod: md.dueMod,
        dueBufferedMod: md.dueBufferedMod,
        dueTotalMod: md.dueTotalMod,
        dueUrgentL1L2Mod: md.dueUrgentL1L2Mod,
        reviewQuotaMet: md.reviewQuotaMet,
        dailyReviewCap: plan.dailyReviewCap,
        isAheadWaived: md.isAheadWaived,
        isAheadCovered: md.isAheadCovered,
        examDoneToday: md.examDoneToday,
        oralWordToday: md.oralWordToday,
        oralSentenceToday: md.oralSentenceToday,
        oralShadowToday: md.oralShadowToday,
        speakingOralGoalMet: md.speakingOralGoalMet,
        speakingVocabMet: md.speakingVocabMet,
        vocabTrackMet: md.vocabTrackMet,
        rebalanceMode: md.rebalanceMode,
        drillPlan
      };

      checkpoints[m] = {
        mod: m,
        modScope: md.modScope,
        activeTier: md.activeTier,
        autoTier: md.autoTier,
        stageSeq: md.modStageSeq,
        stageIdx: md.stageIdx,
        stageNumber: md.stageIdx,
        stageLabel,
        stageStartDate: md.stageStartDate,
        stageEndDate: md.stageEndDate,
        stageEndInclusive: md.stageEndInclusive,
        stageEndShort: md.stageEndShort,
        stageDaysLeft: md.stageDaysLeft,
        stageEffectiveDaysLeft: md.stageEffectiveDaysLeft,
        stageWeightedDaysLeft: md.stageWeightedDaysLeft,
        isOverdueStage: md.isOverdueStage,
        isManualOverride: md.isManualOverride,
        overrideValue: md.overrideValue,
        isScopeExtendedTier: md.isScopeExtendedTier,
        unlockedTiers: md.unlockedTiers,
        conqueredTiers: md.conqueredTiers,
        availableTiers,
        allStagesConquered: md.allModStagesConquered,
        activeStageConquered: md.activeStageConquered,
        scopeConqueredEarly: md.scopeConqueredEarly,
        nextExpandScope: md.nextExpandObj ? md.nextExpandObj.scope : null,
        nextExpandTier: md.nextExpandObj ? md.nextExpandObj.addedTier : null,
        hasExamDate: roadmap.hasSchedule,
        isSprint: roadmap.inSprint,
        sprintArchivedStretch: md.sprintArchivedStretch,
        sprintHasUnfinishedT1: md.sprintHasUnfinishedT1,
        activePart: md.activePart,
        activePartId: md.activePartId,
        activePartLabel: md.activePartLabel,
        activePartIdx: md.activePartIdx,
        totalStageParts: md.totalStageParts,
        passNumber: md.passNumber,
        passMode: md.passMode,
        isPass2Consolidation: md.isPass2Consolidation,
        l1InStage: md.l1InStage,
        needNonWeakToUnlock: md.needNonWeakToUnlock,
        expectedPartIdx: md.expectedPartIdx,
        expectedItems: md.expectedItems,
        actualTouched: md.actualTouched,
        actualNonWeak: md.actualNonWeak,
        actualSolid: md.actualSolid,
        totalStageItems: md.totalStageItems,
        unseenInStage: md.unseenInStage,
        touchedPct: md.touchedPct,
        nonWeakPct: md.nonWeakPct,
        deltaWords: md.deltaWords,
        scheduleDeltaWords: md.rawDeltaWords,
        deltaParts: md.deltaParts,
        baseDaily: md.baseDaily,
        catchUpCap: md.catchUpCap,
        projectedSlipDays: md.projectedSlipDays,
        exceedsSprintCapacity: md.exceedsSprintCapacity,
        paceStatus: md.paceStatus,
        paceLabel,
        dailyMinutes: md.dailyMinutes,
        layer1Minutes: md.layer1Minutes,
        layer2Minutes: md.layer2Minutes,
        layer3Minutes: md.layer3Minutes,
        sharePct: sharePctAlloc[idx],
        mandatoryNew: md.mandatoryNew,
        optionalStretchNew: md.optionalStretchNew,
        dueMod: md.dueMod,
        dueRequiredMod: md.dueMod,
        dueBufferedMod: md.dueBufferedMod,
        dueTotalMod: md.dueTotalMod,
        dueUrgentL1L2Mod: md.dueUrgentL1L2Mod,
        reviewQuotaMet: md.reviewQuotaMet,
        dailyReviewCap: plan.dailyReviewCap,
        dueAtStartOfDay: md.dueAtStartOfDay,
        dailyTargetWords,
        newTouchedToday: md.newTouchedToday,
        reviewedToday: md.reviewedToday,
        examDoneToday: md.examDoneToday,
        oralWordToday: md.oralWordToday,
        oralSentenceToday: md.oralSentenceToday,
        oralShadowToday: md.oralShadowToday,
        speakingOralGoalMet: md.speakingOralGoalMet,
        speakingVocabMet: md.speakingVocabMet,
        vocabTrackMet: md.vocabTrackMet,
        noteDoneToday: md.noteDoneToday,
        pendingNotesMod: md.pendingNotesMod,
        todayDone: md.todayDone,
        todayVocabDone: md.todayVocabDone,
        todayPracticed: md.todayPracticed,
        todayCompleted: md.todayCompleted,
        isAheadWaived: md.isAheadWaived,
        isAheadCovered: md.isAheadCovered,
        rebalanceMode: md.rebalanceMode,
        drillPlan,
        tierBadge: sp.tierBadge,
        tierId: sp.tierId,
        tierLabel: sp.tierLabel
      };
    });

    // 8. Steady-state SRS forecast (explicitly separate from today's Layer-1 dueReviewMinutes!)
    let totalWeightedCost = 0;
    let totalModItems = 0;
    PACING_MOD_ORDER.forEach(m => {
      const cnt = (unseenByMod[m] || 0) + (dueByMod[m] || 0);
      const vf = (velocity.calibrated && velocity.factors && velocity.factors[m]) ? velocity.factors[m] : 1.0;
      totalWeightedCost += cnt * ((MOD_SRS_RESERVE_MIN[m] || 0.60) * vf);
      totalModItems += cnt;
    });
    const avgReviewMin = totalModItems > 0 ? (totalWeightedCost / totalModItems) : 0.60;
    const steadyReviewWave = dueReviewCount + Math.round(dailyNewQuota * 1.4);
    const srsWaveMinutes = Math.round(steadyReviewWave * avgReviewMin);

    // 9. Sprint Cold-Start Guard & Sprint T1 Choice Detection (Fixes #10)
    const sprintUnfinishedT1Mods = PACING_MOD_ORDER.filter(m => checkpoints[m].sprintHasUnfinishedT1);
    const sprintT1ChoiceNeeded = sprintUnfinishedT1Mods.length > 0;
    const sprintTrimCandidate = (sprintT1ChoiceNeeded && daysLeft !== null && daysLeft >= 5 && plan.sprintBufferDays > 4)
      ? Math.max(3, Math.min(4, daysLeft - 1))
      : null;

    const conqueredEarlyMods = PACING_MOD_ORDER.filter(m => checkpoints[m].scopeConqueredEarly);
    const aheadWaivedMods = PACING_MOD_ORDER.filter(m => checkpoints[m].isAheadWaived);

    let sprintColdStartInjected = false;
    let sprintColdStartTasks = [];
    if (!isOffDay && !isLightDay && !isExamDay && !isPastExam && dailyNewQuota === 0 && dueTotalCount === 0 && !aheadWaivedMods.length && !conqueredEarlyMods.length) {
      sprintColdStartInjected = true;
      sprintColdStartTasks = [
        { label: '🎧 听力高频 60 词盲拼抽测（20 词）', mod: 'listening', action: 'train' },
        { label: '📖 阅读 CD-IELTS 计时连刷 / 语境识词', mod: 'reading', action: 'exam' },
        { label: '✍️ 写作 Task 2 限时实战 + 搭配手敲', mod: 'writing', action: 'exam' },
        { label: '🗣️ 口语 Part 2 1:00→2:00 连贯模考', mod: 'speaking', action: 'exam' }
      ];
    }

    // 10. Overload Escape Valve (Zero red guilt / overload warning on 'off', 'light', Exam Day, or past exam!)
    const anyStructuralSlip = PACING_MOD_ORDER.some(m => checkpoints[m].exceedsSprintCapacity);
    const isOverloaded = (!isOffDay && !isLightDay && !isExamDay && !isPastExam) && (estimatedMinutes > budget || (roadmap.hasSchedule && !roadmap.inSprint && anyStructuralSlip));
    const overloadRecommendations = [];
    const escapeActions = [];
    if (isOverloaded) {
      const shrinkMap = { ALL: 'T1-T3', 'T1-T3': 'T1+T2', 'T1+T2': 'T1' };
      if (shrinkMap[plan.vocabScope]) {
        const nextSc = shrinkMap[plan.vocabScope];
        overloadRecommendations.push(`将全局词库范围收缩为「${nextSc}」，优先稳吃高频核心词`);
        escapeActions.push({ id: 'shrink-scope', value: nextSc, label: `📉 词库收束至 ${nextSc}` });
      }
      const maxBudgetCap = todayIsWeekend ? 600 : 480;
      const suggestedBudget = Math.min(maxBudgetCap, Math.max(budget + 15, Math.ceil(estimatedMinutes / 10) * 10));
      if (suggestedBudget > budget) {
        overloadRecommendations.push(`将每日可用时长预算从 ${budget} 分钟上调至 ${suggestedBudget} 分钟`);
        escapeActions.push({ id: 'raise-budget', value: String(suggestedBudget), label: `⏱️ 每日预算调至 ${suggestedBudget}m` });
      }
      if (plan.studyDaysPerWeek < 7) {
        overloadRecommendations.push(`将每周学习天数从 ${plan.studyDaysPerWeek} 天提升至 7 天以摊薄日均负荷`);
        escapeActions.push({ id: 'raise-days', value: '7', label: '📅 每周增至 7 天' });
      }
      if (plan.sprintBufferDays > 4 && daysLeft !== null && daysLeft >= 10) {
        const trimmedSprint = Math.max(3, Math.min(4, plan.sprintBufferDays - 3));
        overloadRecommendations.push(`将考前冲刺缓冲从 ${plan.sprintBufferDays} 天微调至 ${trimmedSprint} 天，腾出更多词库学习日`);
        escapeActions.push({ id: 'trim-sprint', value: String(trimmedSprint), label: `🏁 冲刺期微调至 ${trimmedSprint} 天` });
      }
    }

    // 11. Steady-State Rolling 7-Day Forecast (P1-5: skips off/light even if done>0, excludes unfinished today,
    //     uses invariant steadyDailyTarget = steadyNewTarget + steadyReviewTarget, and preserves prior logs after reanchor!)
    const dailyLog = d.dailyLog || {};
    let steadyNewWeekdaySum = 0;
    let normalDueStartTotal = 0;
    PACING_MOD_ORDER.forEach(m => {
      const md = modDraft[m];
      if (md && !roadmap.inSprint && !isExamDay && !isPastExam && !md.activeStageConquered && md.totalStageItems > 0 && !md.isPass2Consolidation) {
        if (roadmap.hasSchedule) {
          steadyNewWeekdaySum += md.unscaledDailyRate > 0 ? md.unscaledDailyRate : (md.unseenAtStartOfDay > 0 ? md.baseDaily : 0);
        } else {
          steadyNewWeekdaySum += md.unseenAtStartOfDay > 0 ? (md.baseDaily || 12) : 0;
        }
      }
      const clearedByLog = md ? Math.max(0, (Number(md.reviewedToday) || 0) - (stillDueReviewedTodayByMod[m] || 0)) : 0;
      const clearedTodayMod = Math.max(clearedByLog, srsClearedReviewsTodayByMod[m] || 0);
      const preExistingMod = (preExistingDueByMod[m] || 0) + clearedTodayMod;
      normalDueStartTotal += Math.min(plan.dailyReviewCap, preExistingMod);
    });
    const avgNewWeightPerActiveDay = isUniformWeekend ? 1.0 : ((5 + 2 * 0.35) / 7);
    const steadyNewTarget = Math.round(steadyNewWeekdaySum * avgNewWeightPerActiveDay);
    const steadyRevCap = Math.min(plan.dailyReviewCap * 4, Math.max(40, Math.round(plan.dailyReviewCap * 2.5)));
    const steadyReviewTarget = Math.min(steadyRevCap, Math.max(normalDueStartTotal, Math.round(srsPoolSteadyReviews)));
    const rawSteadyVocabTarget = steadyNewTarget + steadyReviewTarget;
    const steadyDailyTarget = rawSteadyVocabTarget > 0
      ? rawSteadyVocabTarget
      : (sprintColdStartInjected ? 15 : Math.max(1, pendingNotes > 0 ? 2 : 1));
    const totalDailyItemsTarget = steadyDailyTarget;

    let earliestLogIso = '';
    Object.keys(dailyLog).forEach(iso => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && dailyLog[iso] && Number(dailyLog[iso].done) > 0) {
        if (!earliestLogIso || iso < earliestLogIso) earliestLogIso = iso;
      }
    });

    // Preserve valid prior 7-day logs even after reanchorStudyPlanFromToday sets planStartDate = today!
    let forecastOriginIso = '';
    if (roadmap.hasSchedule && roadmap.planStartDate && roadmap.planStartDate <= today) {
      forecastOriginIso = roadmap.planStartDate;
    }
    if (earliestLogIso && earliestLogIso <= today) {
      if (!forecastOriginIso || earliestLogIso < forecastOriginIso) {
        forecastOriginIso = earliestLogIso;
      }
    }
    const daysSinceOrigin = forecastOriginIso ? Math.max(0, daysBetweenIso(forecastOriginIso, today)) : 0;
    const forecastWindowDays = Math.min(7, Math.max(1, daysSinceOrigin + 1));

    const planOverridesMap = (plan && plan.dayOverrides && typeof plan.dayOverrides === 'object') ? plan.dayOverrides : {};
    const todayLogRecForFc = dailyLog[today];
    const todayLogDoneForFc = (todayLogRecForFc && Number(todayLogRecForFc.done)) || 0;
    const todayIsOverrideForFc = isNoNewWordOverride(planOverridesMap[today]);
    const includeTodayInForecast = Boolean(!todayIsOverrideForFc && todayLogDoneForFc >= steadyDailyTarget);
    const todayExcludedInForecast = Boolean(!todayIsOverrideForFc && !includeTodayInForecast);

    let lastWindowDone = 0;
    let lastWindowMinutes = 0;
    let last7ExamDone = 0;
    let last7NoteDone = 0;
    let last7VocabDone = 0;
    let activeDays7 = 0;
    let offDaysInForecastWindow = 0;
    let lightDaysInForecastWindow = 0;
    let excludedOverrideDaysInForecastWindow = 0;
    let effForecastDays = 0;

    const fcStartOffset = todayExcludedInForecast ? 1 : 0;
    const fcEndOffset = todayExcludedInForecast
      ? Math.min(7, daysSinceOrigin)
      : (forecastWindowDays - 1);

    for (let i = fcStartOffset; i <= fcEndOffset; i++) {
      const iso = addDaysIso(today, -i);
      const ov = planOverridesMap[iso];
      // Skip BOTH 'off' and 'light' override days from denominator EVEN IF user did optional reviews (done > 0)!
      if (isNoNewWordOverride(ov)) {
        if (ov === 'off') offDaysInForecastWindow++;
        else lightDaysInForecastWindow++;
        excludedOverrideDaysInForecastWindow++;
        continue;
      }
      effForecastDays++;
      const rec = dailyLog[iso];
      const hasDone = Boolean(rec && Number(rec.done) > 0);
      if (hasDone) {
        lastWindowDone += Number(rec.done) || 0;
        lastWindowMinutes += Number(rec.minutes) || 0;
        last7ExamDone += Number(rec.examDone) || 0;
        last7NoteDone += Number(rec.notesReviewed) || 0;
        last7VocabDone += Number(rec.vocabDone) || 0;
        activeDays7++;
      }
    }

    const evaluatedCalDays = effForecastDays + excludedOverrideDaysInForecastWindow;
    const rollingDailyAvg = effForecastDays > 0
      ? Math.round((lastWindowDone / effForecastDays) * 10) / 10
      : 0;
    const windowPlannedRest = (7 - plan.studyDaysPerWeek) * (evaluatedCalDays / 7);
    const unallocRestInWindow = Math.max(0, windowPlannedRest - excludedOverrideDaysInForecastWindow);
    const expectedStudyDaysInWindow = effForecastDays <= 0
      ? 0
      : Math.max(1, Math.min(effForecastDays, Math.round(effForecastDays - unallocRestInWindow)));
    const expectedCalDailyAvg = effForecastDays > 0
      ? (steadyDailyTarget * expectedStudyDaysInWindow) / effForecastDays
      : 0;

    let forecastStatus = 'calibrating';
    let forecastLabel = '';
    if (effForecastDays <= 0) {
      if (excludedOverrideDaysInForecastWindow > 0) {
        forecastStatus = 'neutral';
        forecastLabel = `近 ${Math.max(1, evaluatedCalDays)} 天均已标记休整/保底日，安心休息`;
      } else {
        forecastStatus = 'calibrating';
        forecastLabel = '刚开始记录（暂无已完成的常规学习日，完成 ≥2 天后启用 7 日趋势预测）';
      }
    } else if (effForecastDays < 2) {
      forecastStatus = 'calibrating';
      forecastLabel = lastWindowDone > 0
        ? `节奏校准中（当前仅 1 个常规学习日样本 · ${rollingDailyAvg} 项，完成 ≥2 天后启用 7 日趋势预测）`
        : '刚开始记录（近 1 天暂无足够常规学习样本，完成 ≥2 天后启用趋势预测）';
    } else if (lastWindowDone <= 0) {
      forecastStatus = 'calibrating';
      forecastLabel = `刚开始记录（近 ${Math.max(1, evaluatedCalDays)} 天暂无足够样本）`;
    } else {
      const itemRatio = rollingDailyAvg / Math.max(0.5, expectedCalDailyAvg);
      const practicalDaysHit = (last7ExamDone + last7NoteDone) / Math.max(1, expectedStudyDaysInWindow);
      const forecastBudgetBase = Math.max(20, Number(plan.dailyMinutesBudget) || Number(baseDayBudget) || 120);
      const minExpectedWindow = Math.max(1, forecastBudgetBase * 0.6 * expectedStudyDaysInWindow);
      const minuteRatio = lastWindowMinutes / minExpectedWindow;
      const ratio = rawSteadyVocabTarget > 0
        ? Math.max(itemRatio, (last7ExamDone > 0 && minuteRatio >= 0.85) ? minuteRatio : 0)
        : Math.max(itemRatio, practicalDaysHit, minuteRatio);
      const windowTag = evaluatedCalDays < 7 ? `近 ${evaluatedCalDays} 天` : '近 7 天';
      let offSuffix = '';
      if (offDaysInForecastWindow > 0 && lightDaysInForecastWindow > 0) {
        offSuffix = `，已剔除 ${excludedOverrideDaysInForecastWindow} 天休整/保底`;
      } else if (offDaysInForecastWindow > 0) {
        offSuffix = `，已剔除 ${offDaysInForecastWindow} 天休整`;
      } else if (lightDaysInForecastWindow > 0) {
        offSuffix = `，已剔除 ${lightDaysInForecastWindow} 天保底`;
      }
      if (ratio >= 1.12) {
        const aheadDays = Math.max(1, Math.round((ratio - 1) * effForecastDays));
        forecastStatus = 'ahead';
        forecastLabel = `节奏超前约 +${aheadDays} 天（${windowTag}日均 ${rollingDailyAvg} 项，活跃 ${activeDays7}/${expectedStudyDaysInWindow} 计划日${offSuffix}）`;
      } else if (ratio >= 0.85) {
        forecastStatus = 'ontrack';
        forecastLabel = `节奏达标（${windowTag}日均 ${rollingDailyAvg} 项，活跃 ${activeDays7}/${expectedStudyDaysInWindow} 计划日${offSuffix}）`;
      } else {
        const behindDays = Math.max(1, Math.round((1 - ratio) * effForecastDays));
        forecastStatus = 'behind';
        forecastLabel = `距计划节奏差约 ${behindDays} 天（${windowTag}日均 ${rollingDailyAvg} 项 vs 折算目标 ${Math.round(expectedCalDailyAvg * 10) / 10} 项${offSuffix}）`;
      }
    }

    // 12. Skill Gaps, Priority Order & Checklist Order (A1: ahead-covered below unfinished/behind!)
    const priorityOrder = gapBase.priorityOrder;
    const skillGaps = {};
    let weakestMod = null;
    let maxGap = 0;
    PACING_MOD_ORDER.forEach(m => {
      const mp = modulePlans[m];
      skillGaps[m] = { target: mp.target, current: mp.current, gap: mp.gap };
      if (mp.gap !== null && mp.gap > maxGap) {
        maxGap = mp.gap;
        weakestMod = m;
      }
    });

    const getChecklistBucket = m => {
      const cp = checkpoints[m];
      if (!cp) return 9;
      if (cp.paceStatus === 'behind' && !cp.todayCompleted) return 0;
      if (!cp.isAheadCovered && !cp.activeStageConquered && !cp.todayCompleted && !cp.isAheadWaived) return 1;
      if (cp.isAheadWaived && cp.dueMod > 0) return 2;
      if (cp.isAheadCovered && !cp.todayPracticed) return 3;
      if (cp.activeStageConquered && cp.dueMod === 0) return 4;
      return 5;
    };
    const checklistOrder = PACING_MOD_ORDER.slice().sort((a, b) => {
      const ba = getChecklistBucket(a);
      const bb = getChecklistBucket(b);
      if (ba !== bb) return ba - bb;
      const ga = modulePlans[a].gap !== null ? modulePlans[a].gap : -0.1;
      const gb = modulePlans[b].gap !== null ? modulePlans[b].gap : -0.1;
      if (gb !== ga) return gb - ga;
      return modulePlans[b].weight - modulePlans[a].weight;
    });

    const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
    let examDrillQuotaText = '';
    if (hasRealScores) {
      const top2 = priorityOrder.filter(m => (modulePlans[m].gap || 0) > 0).slice(0, 2);
      if (top2.length) {
        examDrillQuotaText = top2.map(m => `${modCn[m]}（${modulePlans[m].tierBadge} · 约 ${modulePlans[m].dailyMinutes}m）：${modulePlans[m].drillPlan}`).join('；');
      } else {
        examDrillQuotaText = '四科当前均已达标！每日按轻量保分节奏保持全真手感即可';
      }
    } else {
      const top2 = checklistOrder.slice(0, 2);
      examDrillQuotaText = top2.map(m => `${modCn[m]}（约 ${modulePlans[m].dailyMinutes}m）：${modulePlans[m].drillPlan}`).join('；');
    }

    const snapshot = {
      plan,
      today,
      dayType,
      dayTypeLabel,
      todayOverride,
      isOffDay,
      isLightDay,
      tomorrowIso,
      tomorrowOverride,
      futureOffDaysBeforeSprint,
      futureLightDaysBeforeSprint,
      futureNoNewDaysBeforeSprint,
      recentMissedDays,
      weekendNewPace: plan.weekendNewPace,
      todayBudgetMinutes: budget,
      weekdayMinutes: plan.weekdayMinutes,
      weekendMinutes: plan.weekendMinutes,
      scheduleHealth,
      velocity,
      postMockPathAdvice: null,
      daysLeft,
      isExamDay,
      isPastExam,
      phaseId,
      phaseLabel,
      phaseDesc,
      totalScopeItems,
      unseenCount,
      dueInScopeCount,
      dueOutOfScopeCount,
      dueReviewCount,
      dueBufferedCount,
      dueTotalCount,
      dailyReviewCap: plan.dailyReviewCap,
      consolidatingCount,
      solidCount,
      pendingNotes,
      pendingNotesByMod,
      dailyNewQuota,
      steadyReviewWave,
      dueReviewMinutes,
      vocabNewMinutes,
      srsWaveMinutes,
      examDrillMinutes,
      examDrillQuotaText,
      estimatedMinutes,
      totalDailyItemsTarget,
      steadyNewTarget,
      steadyReviewTarget,
      steadyDailyTarget,
      isOverloaded,
      overloadRecommendations,
      escapeActions,
      sprintColdStartInjected,
      sprintColdStartTasks,
      sprintT1ChoiceNeeded,
      sprintUnfinishedT1Mods,
      sprintTrimCandidate,
      conqueredEarlyMods,
      aheadWaivedMods,
      streakDays: computeStreakDays(dailyLog, uiMemForSnap.speakingOralLog, plan),
      offDaysInForecastWindow,
      lightDaysInForecastWindow,
      excludedOverrideDaysInForecastWindow,
      todayExcludedInForecast,
      forecastWindowDays,
      expectedCalDailyAvg: Math.round(expectedCalDailyAvg * 10) / 10,
      rollingDailyAvg,
      activeDays7,
      last7ExamDone,
      last7VocabDone,
      forecastStatus,
      forecastLabel,
      targetOverallCalc,
      currentOverallCalc,
      skillGaps,
      weakestMod,
      hasRealScores,
      modulePlans,
      priorityOrder,
      checklistOrder,
      roadmap,
      checkpoints
    };
    snapshot.postMockPathAdvice = computePostMockPathAdvice(d, plan, snapshot);
    if (!planOpt) {
      _pacingSnapshotCache = snapshot;
      _pacingSnapshotCacheRev = curRev;
      _pacingSnapshotCacheToday = today;
      _pacingSnapshotCacheDataRef = d;
    }
    return snapshot;
  }

  // Post-Mock Intelligent Path Adjustment Advice (V20)
  function computePostMockPathAdvice(dataOpt, planOpt, snapshotOpt) {
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : { packs: [], srs: {}, mockHistory: [], uiMemory: {} });
    const plan = planOpt ? normalizeStudyPlanObj(planOpt) : getStudyPlan(d);
    const history = getMockHistoryList(d).filter(r => r && typeof r.band === 'number' && !isNaN(r.band));
    if (!history.length) return null;

    const dismissedSig = String(
      (d && d.uiMemory && d.uiMemory.dismissedAdviceSig) ||
      (plan && plan.dismissedAdviceSig) ||
      ''
    ).trim();

    const latestOverall = getLatestMockForMod(history);
    const latestMockId = latestOverall ? String(latestOverall.id || latestOverall.date || 'mock') : 'mock';
    const health = (snapshotOpt && snapshotOpt.scheduleHealth) || computeScheduleHealth(plan, d);
    const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };

    let advice = null;

    // (a) A mocked module reached/exceeded its target band (gap <= 0) while still carrying T2/T3/T4 stretch vocab
    for (let i = 0; i < PACING_MOD_ORDER.length; i++) {
      const m = PACING_MOD_ORDER[i];
      const modMocks = history.filter(r => r.module === m);
      if (!modMocks.length) continue;
      const latestModRec = getLatestMockForMod(modMocks, m);
      const tgt = Number(plan.targets && plan.targets[m]) || 7.5;
      const rawCur = plan.currentScores ? plan.currentScores[m] : null;
      const cur = _hasFinitePlanNum(rawCur) ? Number(rawCur) : (latestModRec ? Number(latestModRec.band) : null);
      if (cur === null) continue;
      const gap = Math.round((tgt - cur) * 10) / 10;
      const modScope = getModuleVocabScope(plan, m);
      const mt = (health.unseenByModTier && health.unseenByModTier[m]) || { T1: 0, T2: 0, T3: 0, T4: 0 };
      const stretchUnseen = (mt.T2 || 0) + (mt.T3 || 0) + (mt.T4 || 0);
      if (gap <= 0 && modScope !== 'T1' && (stretchUnseen > 0 || !d.packs || d.packs.length === 0)) {
        const nextOv = { ...(plan.scopeOverrides || {}), [m]: 'T1' };
        advice = {
          id: `mock-trim-${m}-${cur.toFixed(1)}-${modScope}-${latestMockId}`,
          title: `${modCn[m]}已达目标 ${tgt.toFixed(1)} 分 · 可收束拓展词库`,
          reason: `近期真机平滑分已达 ${cur.toFixed(1)}（目标 ${tgt.toFixed(1)}），当前仍携带 ${modScope} 拓展词（剩余约 ${stretchUnseen} 词）。建议将${modCn[m]}收束至 T1 保手感，释放时间支援短板科与真题复盘。`,
          actionLabel: `收束${modCn[m]}至 T1`,
          patch: { scopeOverrides: nextOv }
        };
        break;
      }
    }

    // (b) Current scheduleHealth is overloaded after mock-based recalibration
    if (!advice && health.healthLevel === 'over') {
      const rec = recommendVocabScope(plan, d);
      const nextOv = rec.suggestedScopeOverrides || {};
      const differs = rec.scope !== plan.vocabScope || JSON.stringify(nextOv) !== JSON.stringify(plan.scopeOverrides || {});
      if (differs) {
        advice = {
          id: `mock-overload-${plan.vocabScope}-to-${rec.scope}-${latestMockId}`,
          title: `考后负荷重算超载（${health.healthBadge}）· 建议收束路径`,
          reason: `扣除每周 ${health.buckets.mockMin}m 真题+1:1.3复盘与日常专项后，非冲刺期真实净承载约 ${health.realisticCapacity} 词，当前所选剩 ${health.selectedRemaining} 词（负荷比 ${health.loadRatio}×）。建议切换为「${rec.label}」。`,
          actionLabel: `采纳「${rec.scope}」方案`,
          patch: { vocabScope: rec.scope, scopeOverrides: { ...nextOv } }
        };
      }
    }

    // (c) A mocked module with strong mock score + T1 conquered is ready to expand T2
    if (!advice && health.healthLevel !== 'over') {
      for (let i = 0; i < PACING_MOD_ORDER.length; i++) {
        const m = PACING_MOD_ORDER[i];
        const modMocks = history.filter(r => r.module === m);
        if (!modMocks.length) continue;
        const modScope = getModuleVocabScope(plan, m);
        if (modScope !== 'T1') continue;
        const t1St = getTierItemStats(d, 'T1', m);
        if (!(t1St.totalItems > 0 && t1St.isConquered)) continue;
        const t2St = getTierItemStats(d, 'T2', m);
        if (!(t2St.totalItems > 0 && !t2St.isConquered)) continue;
        const latestModRec = getLatestMockForMod(modMocks, m);
        const tgt = Number(plan.targets && plan.targets[m]) || 7.5;
        const rawCur = plan.currentScores ? plan.currentScores[m] : null;
        const cur = _hasFinitePlanNum(rawCur) ? Number(rawCur) : (latestModRec ? Number(latestModRec.band) : null);
        if (cur === null) continue;
        const strongMock = cur >= tgt - 0.5 || cur >= 7.0;
        const t2Rem = Math.max(0, t2St.totalItems - t2St.touchedItems);
        const fitsCapacity = (health.selectedRemaining + t2Rem) <= Math.max(1, health.realisticCapacity) * 1.15;
        if (strongMock && fitsCapacity) {
          const nextOv = { ...(plan.scopeOverrides || {}), [m]: 'T1+T2' };
          advice = {
            id: `mock-expand-${m}-T2-${latestMockId}`,
            title: `${modCn[m]} T1 已通关且模考稳健 · 可拓展 T2 词库`,
            reason: `${modCn[m]} T1 已通关且近期真机实测达 ${cur.toFixed(1)} 分，当前时间预算尚有富余（承载 ${health.realisticCapacity} 词），建议单独解锁${modCn[m]} T2（+${t2Rem} 词）冲刺高分。`,
            actionLabel: `拓展${modCn[m]}至 T1+T2`,
            patch: { scopeOverrides: nextOv }
          };
          break;
        }
      }
    }

    if (advice && dismissedSig && advice.id === dismissedSig) return null;
    return advice;
  }

  function computeStartTargetsSnapshot(data) {
    const snap = computeAdaptivePacingSnapshot(data);
    const out = {};
    PACING_MOD_ORDER.forEach(m => {
      out[m] = snap.checkpoints[m] ? (Number(snap.checkpoints[m].mandatoryNew) || 0) : 0;
    });
    return out;
  }

  function getModuleCheckpoint(data, mod, _ctx) {
    const m = MODULE_ORDER.includes(mod) ? mod : 'listening';
    if (_ctx && _ctx.snapshot && _ctx.snapshot.checkpoints && _ctx.snapshot.checkpoints[m]) {
      return _ctx.snapshot.checkpoints[m];
    }
    const snap = computeAdaptivePacingSnapshot(data, _ctx && _ctx.plan ? _ctx.plan : null);
    return snap.checkpoints[m];
  }

  function setModuleStageOverride(mod, tierOrAuto, opts) {
    if (!MODULE_ORDER.includes(mod)) return;
    const val = TIER_ORDER.includes(tierOrAuto) ? tierOrAuto : 'auto';
    const curPlan = getStudyPlan(typeof getMergedData === 'function' ? getMergedData() : null);
    const nextOverrides = { ...(curPlan.stageOverrides || {}) };
    nextOverrides[mod] = val;
    saveStudyPlan({ ...curPlan, stageOverrides: nextOverrides, _keepStartDate: true });
    if (opts && opts.silent) return;
    if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign(mod);
    if (typeof syncModuleToCheckpoint === 'function') syncModuleToCheckpoint(mod, null);
    if (typeof renderAll === 'function') renderAll();
    if (typeof showToast === 'function') {
      const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' }[mod] || mod;
      showToast(val === 'auto' ? `已恢复${modCn}跟随计划自动晋级` : `已手动锁定${modCn}当前阶段为 ${val}`);
    }
  }

  function setModuleScopeOverride(mod, scopeOrNull, opts) {
    if (!MODULE_ORDER.includes(mod)) return;
    const curPlan = getStudyPlan(typeof getMergedData === 'function' ? getMergedData() : null);
    const nextScopeOv = { ...(curPlan.scopeOverrides || {}) };
    if (typeof scopeOrNull === 'string' && VALID_VOCAB_SCOPES_LIST.includes(scopeOrNull)) {
      nextScopeOv[mod] = scopeOrNull;
    } else {
      delete nextScopeOv[mod];
    }
    saveStudyPlan({ ...curPlan, scopeOverrides: nextScopeOv, _keepStartDate: true });
    if (opts && opts.silent) return;
    if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign(mod);
    if (typeof syncModuleToCheckpoint === 'function') syncModuleToCheckpoint(mod, null);
    if (typeof renderAll === 'function') renderAll();
    if (typeof showToast === 'function') {
      const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' }[mod] || mod;
      showToast(scopeOrNull ? `已将${modCn}词库范围单独拓展至 ${scopeOrNull}（其余科目保持不变）` : `已恢复${modCn}跟随全局词库范围`);
    }
  }

  function jumpToModuleCheckpoint(mod, preferredView, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const validViewList = ['notes', 'kb', 'packs', 'train'];
    let targetView = (preferredView && validViewList.includes(preferredView)) ? preferredView : 'train';
    if (o.returnTo && typeof setTrainerReturnTarget === 'function') {
      setTrainerReturnTarget(o.returnTo);
    } else if (targetView === 'train' && typeof captureCurrentReturnTarget === 'function') {
      captureCurrentReturnTarget();
    }
    if (typeof syncModuleToCheckpoint === 'function') {
      const resolved = syncModuleToCheckpoint(targetMod, preferredView || targetView);
      if (resolved && validViewList.includes(resolved)) {
        targetView = resolved;
      }
    }
    if (targetView === 'train' && o.openLobby && typeof openTrainerReadyLobby === 'function') {
      openTrainerReadyLobby(targetMod);
    }
    if (typeof navigateTo === 'function') {
      navigateTo(targetMod, targetView);
    }
  }

  function computePacingMetrics(data, planOpt) {
    return computeAdaptivePacingSnapshot(data, planOpt);
  }

  // =========================================================================
  // V16 Adaptive 3-Stage Capability Engine & Bidirectional Mock-Exam Loop
  // =========================================================================
  const CAPABILITY_STAGE_META = {
    foundation: {
      stage: 'foundation',
      label: '基础积累 · 素材与分块打底',
      shortLabel: '基础积累',
      badge: '🌱 基础积累',
      scaffoldLevel: 'full',
      recommendedMode: 'practice',
      actions: {
        listening: '优先 T1 场景盲拼打底 + 单 Part 精练摸底定位',
        reading: '优先 T1 高频同义词 + 单篇分屏精读定位',
        writing: '优先积累 16 大话题搭配 + 带框架精练写作',
        speaking: '优先 7.0–7.5 双立场跟读 + 8 大串题核心故事'
      }
    },
    consolidation: {
      stage: 'consolidation',
      label: '巩固提速 · 单科限时强化',
      shortLabel: '巩固提速',
      badge: '⚡ 巩固提速',
      scaffoldLevel: 'light',
      recommendedMode: 'exam',
      actions: {
        listening: 'T2 扩展词汇 + 每周 1–2 次单科 30m 限时模考',
        reading: '限时 60m 单科提速 + 错题同义替换回溯',
        writing: '每周 1–2 篇限时实战 + 轻提示搭配自检',
        speaking: '挖空脱稿演练 + 单科全套计时开口模考'
      }
    },
    sprint: {
      stage: 'sprint',
      label: '考前冲刺 · 全真模考',
      shortLabel: '考前冲刺',
      badge: '🏁 考前冲刺',
      scaffoldLevel: 'none',
      recommendedMode: 'exam',
      actions: {
        listening: '1:1 严格 1x 限播全套模考 + 错词回炉收口',
        reading: '60m 无查找全真套卷 + 考场配速稳分',
        writing: '60m 盲写无模板全真机考 + AI 四维精批',
        speaking: '无提示全真盲说模考 + 稳定流利度与节奏'
      }
    }
  };

  function getMockHistoryList(dataOpt) {
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    if (d && Array.isArray(d.mockHistory)) return d.mockHistory;
    if (d && d.meta && Array.isArray(d.meta.mockHistory)) return d.meta.mockHistory;
    if (typeof localState !== 'undefined' && localState && Array.isArray(localState.mockHistory)) {
      return localState.mockHistory;
    }
    return [];
  }

  function getLatestMockForMod(historyList, mod) {
    let best = null;
    let bestScoreKey = '';
    (historyList || []).forEach((rec, idx) => {
      if (!rec || typeof rec !== 'object') return;
      if (mod && rec.module !== mod) return;
      const key = `${String(rec.date || '')}|${String(rec.updatedAt || '')}|${String(idx).padStart(6, '0')}`;
      if (!best || key >= bestScoreKey) {
        best = rec;
        bestScoreKey = key;
      }
    });
    return best;
  }

  function computeModuleCapabilityStage(dataOpt, mod, planOpt) {
    const d = dataOpt || (typeof getMergedData === 'function'
      ? getMergedData()
      : { packs: [], srs: {}, dailyLog: {}, notes: [], mockHistory: [] });
    const m = PACING_MOD_ORDER.includes(mod) ? mod : 'listening';
    const plan = planOpt ? normalizeStudyPlanObj(planOpt) : getStudyPlan(d);
    const history = getMockHistoryList(d);
    const modMocks = history.filter(r => r && (r.module === m || r.module === 'full'));
    const modMockCount = modMocks.length;
    const latestModBandRec = getLatestMockForMod(
      history.filter(r => r && r.module === m && typeof r.band === 'number'),
      m
    );
    const latestMockBand = latestModBandRec ? Number(latestModBandRec.band) : null;

    const rawCur = plan.currentScores ? plan.currentScores[m] : null;
    const currentScore = (rawCur !== null && rawCur !== undefined && rawCur !== '' && !isNaN(Number(rawCur)))
      ? Number(rawCur)
      : latestMockBand;
    const targetScore = Number(plan.targets && plan.targets[m]) || 7.5;
    const gap = currentScore !== null ? Math.round((targetScore - currentScore) * 10) / 10 : null;

    const t1Stats = getTierItemStats(d, 'T1', m);
    const t1TouchedPct = t1Stats.touchedPct;
    const today = getTodayIso();
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;

    const isProductive = m === 'writing' || m === 'speaking';
    let autoStage = 'consolidation';
    let autoReason = '';

    const nearExamSprint = Boolean(daysLeft !== null && daysLeft >= 0 && daysLeft <= 14 && !(gap !== null && gap >= 2.0));
    const readyByScoreAndT1 = Boolean(gap !== null && gap <= 0.5 && t1TouchedPct >= 60);
    const readyByMocks = Boolean(modMockCount >= 3 && (gap === null || gap <= 0.5));

    const largeGapFoundation = Boolean(gap !== null && gap >= 1.5);
    const lowBaseFoundation = Boolean(t1TouchedPct < 30 && modMockCount === 0 && (gap === null || gap >= 1.0));
    const productiveZeroFoundation = Boolean(isProductive && t1TouchedPct < 35 && modMockCount === 0 && (gap === null || gap >= 0.5));

    if (nearExamSprint || readyByScoreAndT1 || readyByMocks) {
      autoStage = 'sprint';
      if (nearExamSprint) {
        autoReason = `距考仅 ${daysLeft} 天，自动切入考前全真模考冲刺`;
      } else if (readyByScoreAndT1) {
        autoReason = `距目标分差 ≤0.5 且 T1 已覆盖 ${t1TouchedPct}%，进入全真冲刺稳分`;
      } else {
        autoReason = `已完成 ${modMockCount} 次真机实测且接近目标分，进入全真冲刺`;
      }
    } else if (largeGapFoundation || lowBaseFoundation || productiveZeroFoundation) {
      autoStage = 'foundation';
      if (largeGapFoundation) {
        autoReason = `当前距目标分差 +${gap.toFixed(1)}，建议先夯实核心素材与分块训练`;
      } else if (productiveZeroFoundation) {
        autoReason = `输出科 T1 触达 ${t1TouchedPct}% 且暂无模考，优先积累话题搭配与跟读素材`;
      } else {
        autoReason = `T1 核心词触达 ${t1TouchedPct}% 且暂无真机模考，优先完成基础积累`;
      }
    } else {
      autoStage = 'consolidation';
      if (gap !== null && gap > 0) {
        autoReason = `距目标分差 +${gap.toFixed(1)} · T1 覆盖 ${t1TouchedPct}%，适合单科限时强化提速`;
      } else {
        autoReason = `T1 覆盖 ${t1TouchedPct}% · 已测 ${modMockCount} 次，处于单科限时巩固期`;
      }
    }

    const manualVal = plan.moduleStages && plan.moduleStages[m];
    const isManual = manualVal === 'foundation' || manualVal === 'consolidation' || manualVal === 'sprint';
    const finalStage = isManual ? manualVal : autoStage;
    const meta = CAPABILITY_STAGE_META[finalStage] || CAPABILITY_STAGE_META.consolidation;
    const autoMeta = CAPABILITY_STAGE_META[autoStage] || CAPABILITY_STAGE_META.consolidation;

    return {
      mod: m,
      stage: finalStage,
      autoStage,
      autoShortLabel: autoMeta.shortLabel,
      label: meta.label,
      shortLabel: meta.shortLabel,
      badge: meta.badge,
      source: isManual ? 'manual' : 'auto',
      scaffoldLevel: meta.scaffoldLevel,
      reason: isManual ? `已手动锁定为「${meta.shortLabel}」（系统感知：${autoMeta.shortLabel}）` : autoReason,
      recommendedMode: meta.recommendedMode,
      recommendedAction: meta.actions[m] || meta.actions.listening,
      gap,
      currentScore,
      targetScore,
      t1TouchedPct,
      modMockCount,
      daysLeft
    };
  }

  function computeAllCapabilityStages(dataOpt, planOpt) {
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null);
    const plan = planOpt || getStudyPlan(d);
    const out = {};
    PACING_MOD_ORDER.forEach(m => {
      out[m] = computeModuleCapabilityStage(d, m, plan);
    });
    return out;
  }

  function setModuleCapabilityStage(mod, stageVal, opts) {
    if (!PACING_MOD_ORDER.includes(mod)) return null;
    const clean = VALID_CAPABILITY_STAGES_LIST.includes(stageVal) ? stageVal : 'auto';
    const d = typeof getMergedData === 'function' ? getMergedData() : null;
    const curPlan = getStudyPlan(d);
    const nextMs = normalizeModuleStages({ ...(curPlan.moduleStages || {}), [mod]: clean });
    saveStudyPlan({ ...curPlan, moduleStages: nextMs, _keepStartDate: true });
    const freshData = typeof getMergedData === 'function' ? getMergedData() : d;
    const updatedStage = computeModuleCapabilityStage(freshData, mod);
    if (!(opts && opts.silent)) {
      if (typeof renderAll === 'function') renderAll();
      if (typeof showToast === 'function') {
        const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' }[mod] || mod;
        showToast(clean === 'auto'
          ? `${modCn}已切回自动感知（当前：${updatedStage.shortLabel}）`
          : `${modCn}能力阶段已切换为「${updatedStage.shortLabel}」`);
      }
    }
    return updatedStage;
  }

  function computeMockScheduleSuggestion(snapshotOpt, dataOpt) {
    const d = dataOpt || (typeof getMergedData === 'function' ? getMergedData() : { packs: [], srs: {}, mockHistory: [] });
    const snap = snapshotOpt || computeAdaptivePacingSnapshot(d);
    const plan = snap.plan || getStudyPlan(d);
    const stages = computeAllCapabilityStages(d, plan);
    const history = getMockHistoryList(d);
    const today = getTodayIso();

    const lastBandsByMod = { listening: null, reading: null, writing: null, speaking: null };
    const lastDatesByMod = { listening: null, reading: null, writing: null, speaking: null };
    const daysSinceByMod = { listening: null, reading: null, writing: null, speaking: null };

    PACING_MOD_ORDER.forEach(m => {
      const latestModAny = getLatestMockForMod(history.filter(r => r && (r.module === m || r.module === 'full')));
      const latestBandRec = getLatestMockForMod(history.filter(r => r && r.module === m && typeof r.band === 'number'), m);
      if (latestBandRec) lastBandsByMod[m] = Number(latestBandRec.band);
      if (latestModAny && latestModAny.date) {
        lastDatesByMod[m] = latestModAny.date;
        const diff = daysBetweenIso(latestModAny.date, today);
        daysSinceByMod[m] = diff !== null ? Math.max(0, diff) : null;
      }
    });

    const latestOverallRec = getLatestMockForMod(history);
    const daysSinceLastMock = (latestOverallRec && latestOverallRec.date)
      ? Math.max(0, daysBetweenIso(latestOverallRec.date, today) || 0)
      : null;

    const bandVals = PACING_MOD_ORDER.map(m => lastBandsByMod[m]).filter(v => typeof v === 'number');
    const verifiedModCount = bandVals.length;
    const overallMockBand = verifiedModCount === 4
      ? calcIeltsOverall(lastBandsByMod)
      : (verifiedModCount > 0 ? Math.floor(((bandVals.reduce((a, b) => a + b, 0) / verifiedModCount) * 2) + 0.5) / 2 : null);

    // Determine dominant cadence across the 4 skills
    const stageCounts = { foundation: 0, consolidation: 0, sprint: 0 };
    PACING_MOD_ORDER.forEach(m => {
      const s = stages[m] ? stages[m].stage : 'consolidation';
      if (stageCounts[s] !== undefined) stageCounts[s]++;
    });

    // Pick priority targetMod: largest score gap first, then longest days since last mock (never mocked = highest)
    const rankedMods = PACING_MOD_ORDER.slice().sort((a, b) => {
      const ga = stages[a] && stages[a].gap !== null ? stages[a].gap : 0.25;
      const gb = stages[b] && stages[b].gap !== null ? stages[b].gap : 0.25;
      if (gb !== ga) return gb - ga;
      const da = daysSinceByMod[a] === null ? 9999 : daysSinceByMod[a];
      const db = daysSinceByMod[b] === null ? 9999 : daysSinceByMod[b];
      if (db !== da) return db - da;
      return PACING_MOD_ORDER.indexOf(a) - PACING_MOD_ORDER.indexOf(b);
    });
    const targetMod = rankedMods[0] || 'listening';
    const targetStage = stages[targetMod] ? stages[targetMod].stage : 'consolidation';
    const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };

    let dominantStage = 'consolidation';
    if (snap.phaseId === 'sprint' || stageCounts.sprint >= 2 || targetStage === 'sprint') {
      dominantStage = 'sprint';
    } else if (stageCounts.foundation >= 2 && stageCounts.foundation >= stageCounts.consolidation) {
      dominantStage = 'foundation';
    } else {
      dominantStage = 'consolidation';
    }

    let recommendedMode = 'exam';
    let recommendedFormat = 'single';
    let cadenceLabel = '每周 1–2 次单科限时模考';
    let dueNow = false;
    let urgency = 'low';
    let headline = '';

    if (dominantStage === 'sprint') {
      recommendedMode = 'exam';
      recommendedFormat = 'full';
      cadenceLabel = '每周 2–3 套全真连考（L→R→W）或弱科严考';
      dueNow = daysSinceLastMock === null || daysSinceLastMock >= 3;
      urgency = (daysSinceLastMock === null || daysSinceLastMock >= 5) ? 'high' : (dueNow ? 'medium' : 'low');
      headline = dueNow
        ? `🏁 冲刺期真机穿插：建议今日完成 1 套全真机考（优先 ${modCn[targetMod]} / L→R→W 全科连考）`
        : `✓ 冲刺节奏良好（${daysSinceLastMock === 0 ? '今日' : `${daysSinceLastMock} 天前`}已真机实测），今日专注错词回炉与弱项精析`;
    } else if (dominantStage === 'foundation') {
      recommendedMode = 'practice';
      recommendedFormat = 'diagnostic';
      cadenceLabel = '每 10–14 天 1 次单 Part 精练摸底';
      dueNow = daysSinceLastMock === null || daysSinceLastMock >= 10;
      urgency = dueNow ? 'medium' : 'low';
      headline = dueNow
        ? `🌱 基础期轻摸底：建议用「精练复盘模式」测 1 组${modCn[targetMod]}真卷，精准校准基线分`
        : `✓ 基础期已校准基线（${daysSinceLastMock === 0 ? '今日' : `${daysSinceLastMock} 天前`}已测），继续按 T1 核心词与素材稳步打底`;
    } else {
      recommendedMode = 'exam';
      recommendedFormat = 'single';
      cadenceLabel = '每周 1–2 次单科限时模考';
      dueNow = daysSinceLastMock === null || daysSinceLastMock >= 5;
      urgency = (daysSinceLastMock === null || daysSinceLastMock >= 7) ? 'high' : (dueNow ? 'medium' : 'low');
      const gapHint = (stages[targetMod] && stages[targetMod].gap !== null && stages[targetMod].gap > 0)
        ? `（当前分差 +${stages[targetMod].gap.toFixed(1)}）`
        : '';
      headline = dueNow
        ? `⚡ 巩固期单科限时模考：建议穿插 1 场「${modCn[targetMod]}」全真机考${gapHint}检验提速效果`
        : `✓ 本周已完成真机实测（${daysSinceLastMock === 0 ? '今日' : `${daysSinceLastMock} 天前`}），继续日常强化，下场优先测「${modCn[targetMod]}」`;
    }

    return {
      dueNow,
      urgency,
      headline,
      targetMod,
      dominantStage,
      recommendedMode,
      recommendedFormat,
      cadenceLabel,
      daysSinceLastMock,
      daysSinceByMod,
      lastDatesByMod,
      lastBandsByMod,
      overallMockBand,
      verifiedModCount,
      stages
    };
  }

  function applyMockScoreToStudyPlan(attemptRecord, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const rec = typeof normalizeMockAttemptRecord === 'function'
      ? normalizeMockAttemptRecord({ ...(attemptRecord || {}), updatedAt: getNowIso() })
      : null;
    if (!rec) return { saved: false, updatedPlan: null, newStage: null, newSnapshot: null };

    if (!Array.isArray(localState.mockHistory)) localState.mockHistory = [];
    const existIdx = localState.mockHistory.findIndex(x => x && x.id === rec.id);
    if (existIdx >= 0) localState.mockHistory[existIdx] = rec;
    else localState.mockHistory.push(rec);
    if (localState.mockHistory.length > 120) {
      localState.mockHistory = localState.mockHistory.slice(-120);
    }
    if (typeof invalidateMergedCache === 'function') invalidateMergedCache();

    // Update dailyLog[today] (both examDone and examsCompleted + minutes)
    const today = getTodayIso();
    const minutesDelta = Math.max(1, Math.round((Number(rec.durationSec) || 600) / 60));
    const singleMod = PACING_MOD_ORDER.includes(rec.module) ? rec.module : null;
    if (typeof recordTodayActivity === 'function') {
      recordTodayActivity(true, singleMod, minutesDelta, { examDone: true, examCompleted: true });
    }
    if (localState.dailyLog && localState.dailyLog[today]) {
      const cnt = Math.max(1, Number(localState.dailyLog[today].examDone) || 0);
      localState.dailyLog[today].examDone = cnt;
      localState.dailyLog[today].examsCompleted = cnt;
    }

    // Optional bidirectional score sync -> 2-attempt smoothed (0.65 latest / 0.35 prev) into studyPlan.currentScores
    const shouldSync = o.syncScores !== false && typeof rec.band === 'number' && !isNaN(rec.band) && singleMod;
    let syncedBand = null;
    if (shouldSync) {
      const mergedForHist = typeof getMergedData === 'function' ? getMergedData() : null;
      const allHist = getMockHistoryList(mergedForHist);
      const modBandRecs = allHist.filter(r => r && r.module === singleMod && typeof r.band === 'number' && !isNaN(r.band));
      if (modBandRecs.length >= 2) {
        const latestBand = Number(modBandRecs[modBandRecs.length - 1].band);
        const prevBand = Number(modBandRecs[modBandRecs.length - 2].band);
        syncedBand = Math.min(9, Math.max(0, Math.round((latestBand * 0.65 + prevBand * 0.35) * 2) / 2));
      } else {
        syncedBand = Number(rec.band);
      }
      const curPlan = getStudyPlan(mergedForHist);
      const nextScores = { ...(curPlan.currentScores || {}), [singleMod]: syncedBand };
      saveStudyPlan({ ...curPlan, currentScores: nextScores, _keepStartDate: true });
    } else if (typeof markDirty === 'function') {
      markDirty();
    }

    const freshData = typeof getMergedData === 'function' ? getMergedData() : null;
    const updatedPlan = getStudyPlan(freshData);
    const newSnapshot = computeAdaptivePacingSnapshot(freshData);
    const newStage = singleMod ? computeModuleCapabilityStage(freshData, singleMod, updatedPlan) : null;

    if (!o.silent) {
      if (typeof renderAll === 'function' && (typeof currentModule === 'undefined' || currentModule !== 'mock')) {
        renderAll();
      } else if (typeof renderSidebar === 'function') {
        renderSidebar(freshData);
      }
    }

    return {
      saved: true,
      record: rec,
      syncedBand,
      updatedPlan,
      newStage,
      newSnapshot
    };
  }

  const PLACEHOLDER_WORD_MEANING_RE = /^(听力待攻克词|阅读待攻克词|写作待攻克搭配|口语待攻克词|精听填空词|（待查释义）|待查释义)$/;

  function isPlaceholderWordMeaning(str) {
    const s = String(str || '').trim();
    return !s || PLACEHOLDER_WORD_MEANING_RE.test(s);
  }

  function lookupOfflineDictMeaningSync(word) {
    const g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
    const api = g && g.__IELTS_DICT_API__;
    if (!api || !api.dictState) return '';
    const ds = api.dictState;
    const raw = String(word || '').trim();
    if (!raw) return '';
    const low = raw.toLowerCase();
    const cleanDef = s => String(s || '').replace(/\\n/g, '；').replace(/\r?\n+/g, '；').replace(/\s+/g, ' ').trim().slice(0, 220);

    if (low.includes(' ') && Array.isArray(ds.phrasesIdx)) {
      const hitP = ds.phrasesIdx.find(p => p && p.phraseLow === low);
      if (hitP && (hitP.cnDef || hitP.enDef)) return cleanDef(hitP.cnDef || hitP.enDef);
    }

    const checkWordInShard = wKey => {
      if (!wKey || !/^[a-z]/.test(wKey)) return '';
      const shard = ds.letters && ds.letters[wKey[0]];
      if (!shard) return '';
      const tup = shard[wKey];
      if (!Array.isArray(tup)) return '';
      return cleanDef(tup[2] || tup[1] || '');
    };

    const direct = checkWordInShard(low);
    if (direct) return direct;

    if (!low.includes(' ') && typeof api.getInflectionLemmaCandidates === 'function') {
      const cands = api.getInflectionLemmaCandidates(low);
      for (let i = 0; i < cands.length; i++) {
        const hit = checkWordInShard(cands[i]);
        if (hit) return hit;
      }
    }
    return '';
  }

  let _dictBackfillSaveTimer = null;
  let _dictBackfillCwDirty = false;
  function _scheduleDictBackfillSave(cwChanged) {
    if (cwChanged) _dictBackfillCwDirty = true;
    const flushBackfill = () => {
      _dictBackfillSaveTimer = null;
      const hadCw = _dictBackfillCwDirty;
      _dictBackfillCwDirty = false;
      if (hadCw && typeof bumpPacksRev === 'function') bumpPacksRev();
      else if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      if (typeof saveLocalState === 'function') saveLocalState(hadCw ? {} : { srsOnly: true });
    };
    if (typeof setTimeout !== 'function') {
      flushBackfill();
      return;
    }
    if (_dictBackfillSaveTimer !== null) clearTimeout(_dictBackfillSaveTimer);
    _dictBackfillSaveTimer = setTimeout(flushBackfill, 250);
  }

  function resolveWordMeaningQuick(mod, word, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const m = PACING_MOD_ORDER.includes(mod) ? mod : 'listening';
    const cleanW = String(word || '').trim();
    if (!cleanW) return '';
    const low = cleanW.toLowerCase();
    const merged = o.merged || (typeof getMergedData === 'function' ? getMergedData() : null);

    const keyCur = typeof srsKey === 'function' ? srsKey(m, cleanW) : `w:${m}:${low}`;
    const prevCur = merged && merged.srs && merged.srs[keyCur];
    if (typeof getWordMeaning === 'function') {
      const hitCur = getWordMeaning(m, cleanW, prevCur);
      if (!isPlaceholderWordMeaning(hitCur)) return String(hitCur).trim();
    }

    for (let i = 0; i < PACING_MOD_ORDER.length; i++) {
      const om = PACING_MOD_ORDER[i];
      if (om === m) continue;
      const oKey = typeof srsKey === 'function' ? srsKey(om, cleanW) : `w:${om}:${low}`;
      const oPrev = merged && merged.srs && merged.srs[oKey];
      if (typeof getWordMeaning === 'function') {
        const hitOther = getWordMeaning(om, cleanW, oPrev);
        if (!isPlaceholderWordMeaning(hitOther)) return String(hitOther).trim();
      }
    }

    if (merged && Array.isArray(merged.packs)) {
      for (let pi = 0; pi < merged.packs.length; pi++) {
        const pk = merged.packs[pi];
        if (!pk || !Array.isArray(pk.items)) continue;
        for (let ii = 0; ii < pk.items.length; ii++) {
          const it = pk.items[ii];
          if (it && it.w && String(it.w).trim().toLowerCase() === low && !isPlaceholderWordMeaning(it.m)) {
            return String(it.m).trim();
          }
        }
      }
    }

    const syncDictDef = lookupOfflineDictMeaningSync(cleanW);
    if (!isPlaceholderWordMeaning(syncDictDef)) return syncDictDef;

    if (o.asyncBackfill !== false) {
      const g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
      const api = g && g.__IELTS_DICT_API__;
      if (api && typeof api.searchOfflineDict === 'function' && !(api.dictState && api.dictState.manifestFailed && !api.dictState.mounted)) {
        Promise.resolve()
          .then(() => api.searchOfflineDict(cleanW, merged || (typeof getMergedData === 'function' ? getMergedData() : null), { limit: 3 }))
          .then(res => {
            const first = res && Array.isArray(res.results) && res.results[0];
            if (!first) return;
            const rawDef = String(first.cnDef || first.enDef || '').replace(/\\n/g, '；').replace(/\r?\n+/g, '；').replace(/\s+/g, ' ').trim().slice(0, 220);
            if (isPlaceholderWordMeaning(rawDef)) return;
            let changed = false;
            let cwChanged = false;
            const nowIso = typeof getNowIso === 'function'
              ? getNowIso()
              : new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
            const todayIso = typeof getTodayIso === 'function' ? getTodayIso() : nowIso.slice(0, 10);
            let nextStateTs = nowIso;
            if (typeof localState !== 'undefined' && localState) {
              if (localState.srs && localState.srs[keyCur] && isPlaceholderWordMeaning(localState.srs[keyCur].m)) {
                const prevUpd = String(localState.srs[keyCur].updatedAt || '');
                let nextUpd = nowIso;
                if (prevUpd && nextUpd <= prevUpd) {
                  const prevMs = Date.parse(prevUpd);
                  if (isFinite(prevMs) && prevMs > 0) {
                    nextUpd = new Date(prevMs + 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
                  }
                }
                localState.srs[keyCur].m = rawDef;
                localState.srs[keyCur].updatedAt = nextUpd;
                localState.srs[keyCur].updated = todayIso;
                if (nextUpd > nextStateTs) nextStateTs = nextUpd;
                changed = true;
              }
              if (Array.isArray(localState.customWords)) {
                localState.customWords.forEach(cw => {
                  if (cw && cw.mod === m && String(cw.w || '').trim().toLowerCase() === low && isPlaceholderWordMeaning(cw.m)) {
                    cw.m = rawDef;
                    changed = true;
                    cwChanged = true;
                  }
                });
              }
              if (changed) {
                localState.stateUpdatedAt = typeof maxIsoTimestamp === 'function'
                  ? maxIsoTimestamp(localState.stateUpdatedAt, nextStateTs)
                  : nextStateTs;
              }
            }
            if (changed) {
              if (cwChanged) {
                if (typeof packMeaningIndex !== 'undefined' && packMeaningIndex && typeof packMeaningIndex.set === 'function') {
                  packMeaningIndex.set(keyCur, rawDef);
                }
                if (typeof registerWordMeta === 'function') registerWordMeta(m, cleanW, rawDef);
              }
              if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
              _scheduleDictBackfillSave(cwChanged);
            }
          })
          .catch(() => {});
      }
    }

    return '';
  }

  function ensureMissedWordInCustomPack(mod, word, meaning, srcLabel, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const m = PACING_MOD_ORDER.includes(mod) ? mod : 'listening';
    const cleanW = String(word || '').trim();
    if (!cleanW || typeof localState === 'undefined' || !localState) return false;
    const low = cleanW.toLowerCase();
    let inBuiltInPack = false;
    if (o.builtinWordsSet instanceof Set) {
      inBuiltInPack = o.builtinWordsSet.has(low);
    } else {
      const merged = o.merged || (typeof getMergedData === 'function' ? getMergedData() : { packs: [] });
      inBuiltInPack = (merged.packs || []).some(pk =>
        pk && pk.module === m && !String(pk.id || '').endsWith('-CUSTOM') &&
        Array.isArray(pk.items) && pk.items.some(it => it && String(it.w || '').trim().toLowerCase() === low)
      );
    }
    if (inBuiltInPack) return false;

    const cleanM = (!isPlaceholderWordMeaning(meaning) ? String(meaning).trim().slice(0, 220) : '') || '（待查释义）';
    const today = typeof getTodayIso === 'function' ? getTodayIso() : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(localState.customWords)) localState.customWords = [];
    const existingIdx = localState.customWords.findIndex(cw => cw && cw.mod === m && String(cw.w || '').trim().toLowerCase() === low);
    if (existingIdx >= 0) {
      if (isPlaceholderWordMeaning(localState.customWords[existingIdx].m) && !isPlaceholderWordMeaning(meaning)) {
        localState.customWords[existingIdx].m = cleanM;
      }
    } else {
      localState.customWords.push({
        mod: m,
        tier: 'T1',
        w: cleanW,
        m: cleanM,
        k: cleanW.includes(' ') ? 'phrase' : 'word',
        tip: '',
        src: srcLabel || '考场错词收录',
        createdAt: today
      });
    }
    if (Array.isArray(localState.deletedCustomWords)) {
      localState.deletedCustomWords = localState.deletedCustomWords.filter(d => {
        if (!d) return false;
        if (typeof d === 'string') return d.toLowerCase() !== `${m}::${low}` && d.toLowerCase() !== `${m}|${low}`;
        return !(d.mod === m && String(d.w || '').trim().toLowerCase() === low);
      });
    }
    if (!isPlaceholderWordMeaning(meaning) && typeof registerWordMeta === 'function') {
      registerWordMeta(m, cleanW, cleanM);
    }
    if (!o.skipInvalidate) {
      if (typeof bumpPacksRev === 'function') bumpPacksRev();
      else if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
    }
    return true;
  }

  function addMissedWordsToSrs(mod, words) {
    const m = PACING_MOD_ORDER.includes(mod) ? mod : 'listening';
    if (!Array.isArray(words) || !words.length) return 0;
    const merged = typeof getMergedData === 'function' ? getMergedData() : { srs: {}, packs: [] };
    const builtinWordsSet = new Set();
    (merged.packs || []).forEach(pk => {
      if (!pk || pk.module !== m || String(pk.id || '').endsWith('-CUSTOM') || !Array.isArray(pk.items)) return;
      for (let i = 0; i < pk.items.length; i++) {
        const it = pk.items[i];
        if (it && it.w) builtinWordsSet.add(String(it.w).trim().toLowerCase());
      }
    });
    const seen = new Set();
    let added = 0;
    let customPackTouched = false;

    words.forEach(rawW => {
      const w = String(rawW || '').trim();
      if (!w) return;
      const low = w.toLowerCase();
      if (seen.has(low)) return;
      seen.add(low);

      const resolvedMeaning = resolveWordMeaningQuick(m, w, { asyncBackfill: true, merged });
      if (ensureMissedWordInCustomPack(m, w, resolvedMeaning, '考场错词收录', { merged, builtinWordsSet, skipInvalidate: true })) {
        customPackTouched = true;
      }

      if (typeof setSrsRating === 'function') {
        setSrsRating(m, w, resolvedMeaning, 1, false, undefined, undefined, { deferSave: true });
      } else {
        if (localState.srs === null || typeof localState.srs !== 'object') localState.srs = {};
        const today = getTodayIso();
        const key = srsKey(m, w);
        const prev = (merged.srs && merged.srs[key]) || {};
        const rec = {
          ...prev,
          level: 1,
          due: today,
          streak: 0,
          wrong: (Number(prev.wrong) || 0) + 1,
          mod: m,
          w: prev.w || w,
          updated: today,
          updatedAt: getNowIso()
        };
        if (resolvedMeaning && (typeof packMeaningIndex === 'undefined' || !packMeaningIndex.has(key))) {
          rec.m = resolvedMeaning;
        }
        localState.srs[key] = rec;
      }
      added++;
    });

    if (added > 0) {
      if (customPackTouched && typeof bumpPacksRev === 'function') bumpPacksRev();
      else if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      if (typeof markDirty === 'function') markDirty(customPackTouched ? {} : { srsOnly: true });
    }

    return added;
  }

  const WRITING_TOPIC_SYNONYMS = {
    education: ['教育', '学校', '大学', '学生', 'study', 'school', 'university', 'learn', 'academic'],
    technology: ['科技', '技术', '人工智能', '网络', 'tech', 'ai', 'digital', 'internet', 'automation', 'computer'],
    media: ['媒体', '新闻', '广告', '社交', 'news', 'advertising', 'social', 'press', 'broadcast'],
    government: ['政府', '政策', '公共', '税收', 'policy', 'public', 'state', 'tax', 'funding', 'welfare'],
    development: ['发展', '城市', '经济', '基础', 'urban', 'city', 'economy', 'economic', 'growth', 'infrastructure'],
    culture: ['文化', '传统', '遗产', '语言', '艺术', 'tradition', 'heritage', 'art', 'language', 'history'],
    environment: ['环保', '环境', '气候', '能源', '生态', 'climate', 'pollution', 'energy', 'carbon', 'green', 'eco'],
    crime: ['犯罪', '法律', '治安', '惩罚', 'law', 'prison', 'justice', 'legal', 'police', 'offence'],
    globalisation: ['全球化', '国际', '跨国', 'globalization', 'global', 'international', 'trade'],
    globalization: ['全球化', '国际', '跨国', 'globalisation', 'global', 'international', 'trade'],
    tourism: ['旅游', '旅行', '游客', 'travel', 'tourist', 'destination', 'hospitality'],
    animal: ['动物', '野生', '保护', 'wildlife', 'species', 'zoo', 'conservation', 'pet'],
    family: ['家庭', '儿童', '父母', '育儿', 'child', 'children', 'parent', 'marriage', 'youth'],
    ageing: ['老龄', '老年', '养老', 'aging', 'elderly', 'senior', 'retirement'],
    aging: ['老龄', '老年', '养老', 'ageing', 'elderly', 'senior', 'retirement'],
    employment: ['就业', '工作', '职场', '薪资', 'work', 'job', 'career', 'salary', 'remote', 'labour'],
    food: ['食品', '饮食', '健康', '营养', 'diet', 'health', 'obesity', 'nutrition', 'agriculture'],
    gender: ['性别', '平等', '女性', 'equality', 'women', 'men', 'diversity'],
    transport: ['交通', '出行', '拥堵', 'traffic', 'commute', 'vehicle', 'public transport'],
    chart: ['图表', '趋势', '数据', '增减', '比例', 'trend', 'proportion', 'figure', 'graph', 'table', 'map', 'process']
  };

  function getWritingTopicHints(topicTags) {
    const merged = typeof getMergedData === 'function' ? getMergedData() : { packs: [] };
    const rawTags = Array.isArray(topicTags)
      ? topicTags
      : (typeof topicTags === 'string' ? topicTags.split(/[,，\s]+/) : []);
    const expandedTokens = [];
    rawTags.forEach(t => {
      const s = String(t || '').trim().toLowerCase();
      if (!s) return;
      expandedTokens.push(s);
      if (WRITING_TOPIC_SYNONYMS[s]) {
        WRITING_TOPIC_SYNONYMS[s].forEach(syn => expandedTokens.push(syn));
      }
    });
    const uniqueTokens = Array.from(new Set(expandedTokens));

    const writingPacks = (merged.packs || []).filter(p => p && p.module === 'writing' && Array.isArray(p.items) && p.items.length > 0);
    const parsePackNum = id => {
      const m = String(id || '').match(/PK-W-(\d+)/i);
      return m ? Number(m[1]) : 0;
    };

    const scoredPacks = writingPacks.map(pk => {
      const num = parsePackNum(pk.id);
      const headerTxt = `${pk.title || ''} ${pk.subtitle || ''} ${pk.part || ''}`.toLowerCase();
      let matchScore = 0;
      uniqueTokens.forEach(tok => {
        if (headerTxt.includes(tok)) matchScore += 10;
      });
      const tierBonus = pk.tier === 'T2' ? 3 : (pk.tier === 'T1' ? 2 : 1);
      const topicPackBonus = num >= 60 ? 4 : 0;
      return { pk, matchScore, sortScore: matchScore * 10 + topicPackBonus + tierBonus };
    }).sort((a, b) => b.sortScore - a.sortScore);

    const out = [];
    const seenW = new Set();
    const pushItem = it => {
      if (!it || !it.w || out.length >= 16) return;
      const key = String(it.w).trim().toLowerCase();
      if (!key || seenW.has(key)) return;
      seenW.add(key);
      out.push({ w: String(it.w).trim(), m: String(it.m || '').trim(), tip: String(it.tip || '').trim() });
    };

    // Pass 1: items from topic-matched writing packs (preferring PK-W-60+ & T2/T1)
    scoredPacks.filter(x => x.matchScore > 0).forEach(x => {
      for (let i = 0; i < x.pk.items.length && out.length < 16; i++) {
        pushItem(x.pk.items[i]);
      }
    });

    // Pass 2: individual item matches across remaining writing packs
    if (out.length < 16 && uniqueTokens.length) {
      for (let pi = 0; pi < scoredPacks.length && out.length < 16; pi++) {
        const items = scoredPacks[pi].pk.items;
        for (let i = 0; i < items.length && out.length < 16; i++) {
          const it = items[i];
          const hay = `${it.w || ''} ${it.m || ''} ${it.tip || ''}`.toLowerCase();
          if (uniqueTokens.some(tok => hay.includes(tok))) pushItem(it);
        }
      }
    }

    // Pass 3: fill up to 16 with universal high-frequency T1/T2 writing collocations
    if (out.length < 16) {
      const universalPacks = scoredPacks.filter(x => x.pk.tier === 'T1' || x.pk.tier === 'T2');
      for (let pi = 0; pi < universalPacks.length && out.length < 16; pi++) {
        const items = universalPacks[pi].pk.items;
        for (let i = 0; i < items.length && out.length < 16; i++) {
          pushItem(items[i]);
        }
      }
    }

    // Pass 4: starter collocations fallback when notebook has 0 writing packs
    if (out.length < 8 && typeof WRITING_STARTER_COLLOCATIONS !== 'undefined' && Array.isArray(WRITING_STARTER_COLLOCATIONS)) {
      WRITING_STARTER_COLLOCATIONS.forEach(pushItem);
    }

    return out.slice(0, 16);
  }

  // Expose Public Window Bridge for 10-cdielts-exam.js & V20/V22 UI/tests
  if (typeof window !== 'undefined') {
    window.resolveWordMeaningQuick = resolveWordMeaningQuick;
    window.__IELTS_STAGE_API__ = {
      getModuleStage: (mod, dataOpt) => computeModuleCapabilityStage(dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null), mod),
      getAllStages: (dataOpt) => computeAllCapabilityStages(dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null)),
      setModuleStage: (mod, stageVal, opts) => setModuleCapabilityStage(mod, stageVal, opts),
      getMockHistory: (dataOpt) => getMockHistoryList(dataOpt),
      getMockSuggestion: (snapshotOpt, dataOpt) => computeMockScheduleSuggestion(snapshotOpt, dataOpt),
      applyMockScoreToStudyPlan: (attemptRecord, opts) => applyMockScoreToStudyPlan(attemptRecord, opts),
      addMissedWordsToSrs: (mod, words) => addMissedWordsToSrs(mod, words),
      resolveWordMeaningQuick: (mod, word, opts) => resolveWordMeaningQuick(mod, word, opts),
      getWritingTopicHints: (topicTags) => getWritingTopicHints(topicTags),
      computeScheduleHealth: (planDraft, dataOpt) => computeScheduleHealth(planDraft, dataOpt),
      computePersonalVelocityFactors: (dataOpt) => computePersonalVelocityFactors(dataOpt),
      computePostMockPathAdvice: (dataOpt, planOpt, snapshotOpt) => computePostMockPathAdvice(dataOpt, planOpt, snapshotOpt),
      recommendVocabScope: (planDraft, dataOpt) => recommendVocabScope(planDraft, dataOpt),
      getPacingSnapshot: (dataOpt, planOpt) => computeAdaptivePacingSnapshot(dataOpt, planOpt),
      isNoNewWordOverride: (ov) => isNoNewWordOverride(ov),
      countOffDaysInRange: (planOrOverrides, startIso, endIsoExclusive) => countOffDaysInRange(planOrOverrides, startIso, endIsoExclusive),
      countLightDaysInRange: (planOrOverrides, startIso, endIsoExclusive) => countLightDaysInRange(planOrOverrides, startIso, endIsoExclusive),
      countNoNewWordDaysInRange: (planOrOverrides, startIso, endIsoExclusive) => countNoNewWordDaysInRange(planOrOverrides, startIso, endIsoExclusive),
      computeWeightedNewWordDays: (startIso, endIsoExclusive, overrides, weekendNewPace, studyDaysPerWeek) => computeWeightedNewWordDays(startIso, endIsoExclusive, overrides, weekendNewPace, studyDaysPerWeek),
      resolvePartIndexForItemCount: (packs, itemCount, totalStageItems, totalStageParts, tierOpt) => resolvePartIndexForItemCount(packs, itemCount, totalStageItems, totalStageParts, tierOpt),
      getInclusiveStageEndIso: (startDate, endDate) => getInclusiveStageEndIso(startDate, endDate),
      getDailyReviewCap: (dataOpt) => (typeof getDailyReviewCap === 'function' ? getDailyReviewCap(dataOpt) : DEFAULT_STUDY_PLAN.dailyReviewCap),
      getEffectiveDayModCap: (planOrData, iso, mod, opts) => (typeof getEffectiveDayModCap === 'function' ? getEffectiveDayModCap(planOrData, iso, mod, opts) : null),
      getDailyReviewPartition: (dataOpt, mod, opts) => (typeof getDailyReviewPartition === 'function' ? getDailyReviewPartition(dataOpt, mod, opts) : null),
      computeEbbinghausFuzzDays: (mod, word, level, todayIso) => (typeof computeEbbinghausFuzzDays === 'function' ? computeEbbinghausFuzzDays(mod, word, level, todayIso) : 0),
      inspectUpcomingReviewPeaks: (dataOpt, daysAhead, opts) => (typeof inspectUpcomingReviewPeaks === 'function' ? inspectUpcomingReviewPeaks(dataOpt, daysAhead, opts) : null),
      smoothUpcomingSrsBacklog: (opts) => (typeof smoothUpcomingSrsBacklog === 'function' ? smoothUpcomingSrsBacklog(opts) : null),
      inspectOverDeferredL3Srs: (dataOpt) => (typeof inspectOverDeferredL3Srs === 'function' ? inspectOverDeferredL3Srs(dataOpt) : null),
      pullBackOverDeferredL3Srs: (opts) => (typeof pullBackOverDeferredL3Srs === 'function' ? pullBackOverDeferredL3Srs(opts) : null),
      openExamHall: (opts) => {
        if (typeof openCdIeltsExamHall === 'function') {
          openCdIeltsExamHall(opts);
        } else if (typeof navigateTo === 'function') {
          window._pendingMockHallOpts = (opts && typeof opts === 'object') ? { ...opts } : null;
          navigateTo('mock', 'notes');
        }
      }
    };
  }
