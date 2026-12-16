  // =========================================================================
  // Exam-Date Reverse Pacing Engine (Q6)
  // =========================================================================
  const DEFAULT_STUDY_PLAN = {
    examDate: '',
    targetOverall: 8.0,
    targets: { listening: 8.5, reading: 8.5, writing: 7.5, speaking: 7.5 },
    currentScores: { listening: null, reading: null, writing: null, speaking: null },
    vocabScope: 'T1+T2',
    studyDaysPerWeek: 6,
    sprintBufferDays: 7,
    dailyMinutesBudget: 90
  };

  // Estimated study cost per item (minutes) by module
  const MOD_ITEM_MIN_COST = {
    listening: 0.65,
    reading: 0.35,
    writing: 0.75,
    speaking: 0.85
  };

  function getStudyPlan(data) {
    const raw = (data && data.studyPlan) || (localState && localState.studyPlan) || (baseData.meta && baseData.meta.studyPlan) || {};
    return {
      examDate: typeof raw.examDate === 'string' ? raw.examDate : '',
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
      vocabScope: ['T1', 'T1+T2', 'T1-T3', 'ALL'].includes(raw.vocabScope) ? raw.vocabScope : DEFAULT_STUDY_PLAN.vocabScope,
      studyDaysPerWeek: Math.min(7, Math.max(1, Math.round(Number(raw.studyDaysPerWeek) || DEFAULT_STUDY_PLAN.studyDaysPerWeek))),
      sprintBufferDays: Math.min(30, Math.max(0, Math.round(raw.sprintBufferDays !== undefined ? Number(raw.sprintBufferDays) : DEFAULT_STUDY_PLAN.sprintBufferDays))),
      dailyMinutesBudget: Math.min(480, Math.max(20, Math.round(Number(raw.dailyMinutesBudget) || DEFAULT_STUDY_PLAN.dailyMinutesBudget)))
    };
  }

  function saveStudyPlan(planObj) {
    localState.studyPlan = {
      ...DEFAULT_STUDY_PLAN,
      ...planObj,
      targets: { ...DEFAULT_STUDY_PLAN.targets, ...(planObj.targets || {}) },
      currentScores: { ...DEFAULT_STUDY_PLAN.currentScores, ...(planObj.currentScores || {}) }
    };
    markDirty();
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
    const plan = studyPlan || getStudyPlan(null);
    if (!plan || !plan.examDate) return computedDue;
    const today = getTodayIso();
    const daysToExam = daysBetweenIso(today, plan.examDate);
    if (daysToExam === null || daysToExam <= 0) return computedDue;
    const isVulnerable = (level <= 2) || (wrong > 0) || (streak <= 1);
    if (!isVulnerable) return computedDue;
    const clampCeiling = addDaysIso(plan.examDate, -1);
    if (clampCeiling >= today && computedDue > clampCeiling) {
      return clampCeiling;
    }
    return computedDue;
  }

  function computeStreakDays(dailyLog) {
    const log = dailyLog || {};
    const today = getTodayIso();
    let streak = 0;
    let cursor = today;
    // Allow streak to continue from yesterday if user hasn't studied today yet
    if (!(log[cursor] && Number(log[cursor].done) > 0)) {
      cursor = addDaysIso(today, -1);
    }
    while (log[cursor] && Number(log[cursor].done) > 0) {
      streak++;
      cursor = addDaysIso(cursor, -1);
      if (streak > 3650) break;
    }
    return streak;
  }

  function computePacingMetrics(data) {
    const plan = getStudyPlan(data);
    const today = getTodayIso();
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;

    // Disjoint accounting across unique (mod, word) in selected vocabScope
    const scopeMap = new Map(); // srsKey -> { mod, w, t }
    (data.packs || []).forEach(pk => {
      if (!pk || !Array.isArray(pk.items)) return;
      pk.items.forEach(it => {
        if (!it || !it.w) return;
        const t = it.t || pk.tier || 'T1';
        if (!tierInVocabScope(t, plan.vocabScope)) return;
        const k = srsKey(pk.module, it.w);
        if (!scopeMap.has(k)) {
          scopeMap.set(k, { mod: pk.module, w: it.w, t });
        }
      });
    });

    const srsMap = data.srs || {};
    let unseenCount = 0;
    let dueReviewCount = 0;
    let consolidatingCount = 0;
    let solidCount = 0;
    const unseenByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    const dueByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };

    // First partition items inside vocabScope strictly disjointly
    scopeMap.forEach((info, k) => {
      const rec = srsMap[k];
      if (!rec) {
        unseenCount++;
        unseenByMod[info.mod] = (unseenByMod[info.mod] || 0) + 1;
      } else if (rec.level === 1 || !rec.due || rec.due <= today) {
        dueReviewCount++;
        dueByMod[info.mod] = (dueByMod[info.mod] || 0) + 1;
      } else if ((rec.level || 1) >= 4) {
        solidCount++;
      } else {
        consolidatingCount++;
      }
    });

    // Include out-of-scope due SRS items (e.g. starter60 / notes) without double-counting scope items
    Object.keys(srsMap).forEach(k => {
      if (scopeMap.has(k)) return;
      const rec = srsMap[k];
      if (!rec || !rec.w) return;
      if (rec.level === 1 || !rec.due || rec.due <= today) {
        dueReviewCount++;
        if (dueByMod[rec.mod] !== undefined) dueByMod[rec.mod]++;
      }
    });

    const totalScopeItems = scopeMap.size;
    const pendingNotes = (data.notes || []).filter(n => !data.masteredSet.has(n.id)).length;

    // 3-Phase Auto-Engine
    let phaseId = 'unset';
    let phaseLabel = '未设考期';
    let phaseDesc = '设定目标考试日期后，系统将自动按「基础夯实 → 高频强化 → 冲刺模考」三阶段倒推每日任务配额。';
    let examDrillMinutes = 30;
    let examDrillQuotaText = '1 篇阅读精析 + 1 组听力/写作实战';

    if (daysLeft !== null) {
      if (daysLeft < 0) {
        phaseId = 'past';
        phaseLabel = '考期已过';
        phaseDesc = '所设考试日期已过，请更新下一场目标考试日期以重新排程。';
        examDrillMinutes = 30;
      } else if (daysLeft <= plan.sprintBufferDays || daysLeft <= 7) {
        phaseId = 'sprint';
        phaseLabel = '冲刺模考期';
        phaseDesc = '暂停扩张生词，全力清零薄弱错词与全真 CD-IELTS 计时连刷，稳定考场手感。';
        examDrillMinutes = 55;
        examDrillQuotaText = '2 套 CD-IELTS 计时模考（读/听/写/说轮转）+ 错词回炉清零';
      } else if (daysLeft <= 28) {
        phaseId = 'intensive';
        phaseLabel = '高频强化期';
        phaseDesc = '新词收尾 + 高频 SRS 复习波峰 + 每日四科限时专项精炼，主攻提分短板。';
        examDrillMinutes = 40;
        examDrillQuotaText = '1 场计时阅读/听力 + 1 篇写作/口语输出复盘';
      } else {
        phaseId = 'foundation';
        phaseLabel = '基础夯实期';
        phaseDesc = '稳步推进核心词库清零与四科精析积累，为强化期建立牢固词汇与句法地基。';
        examDrillMinutes = 25;
        examDrillQuotaText = '1–2 条笔记精析 + 1 轮四科专项训练';
      }
    }

    const effectiveDaysBeforeSprint = daysLeft !== null
      ? Math.max(0, Math.round(Math.max(0, daysLeft - plan.sprintBufferDays) * (plan.studyDaysPerWeek / 7)))
      : 30;
    const effectiveTotalDays = daysLeft !== null
      ? Math.max(1, Math.round(Math.max(0, daysLeft) * (plan.studyDaysPerWeek / 7)))
      : 30;

    // Daily new vocab quota (0 during Sprint phase)
    let dailyNewQuota = 0;
    if (phaseId !== 'sprint' && unseenCount > 0) {
      const denom = Math.max(1, effectiveDaysBeforeSprint || effectiveTotalDays);
      dailyNewQuota = Math.ceil(unseenCount / denom);
    }

    // Steady-state SRS review wave model (due today + ~1.4x daily new ripple)
    const steadyReviewWave = dueReviewCount + Math.round(dailyNewQuota * 1.4);

    // Weighted average minute cost per item based on unseen/due module distribution
    let totalWeightedCost = 0;
    let totalModItems = 0;
    MODULE_ORDER.forEach(m => {
      const cnt = (unseenByMod[m] || 0) + (dueByMod[m] || 0);
      totalWeightedCost += cnt * (MOD_ITEM_MIN_COST[m] || 0.55);
      totalModItems += cnt;
    });
    const avgItemMin = totalModItems > 0 ? (totalWeightedCost / totalModItems) : 0.55;

    const vocabNewMinutes = Math.round(dailyNewQuota * avgItemMin);
    const srsWaveMinutes = Math.round(steadyReviewWave * avgItemMin * 0.62);
    let estimatedMinutes = vocabNewMinutes + srsWaveMinutes + examDrillMinutes;

    // Sprint Cold-Start Guard: never show 0/0 empty daily plan!
    let sprintColdStartInjected = false;
    let sprintColdStartTasks = [];
    if (dailyNewQuota === 0 && dueReviewCount === 0) {
      sprintColdStartInjected = true;
      sprintColdStartTasks = [
        { label: '🎧 听力高频 60 词盲拼抽测（20 词）', mod: 'listening', action: 'train' },
        { label: '📖 阅读 CD-IELTS 计时连刷 / 语境识词', mod: 'reading', action: 'exam' },
        { label: '✍️ 写作 Task 2 限时实战 + 搭配手敲', mod: 'writing', action: 'exam' },
        { label: '🗣️ 口语 Part 2 1:00→2:00 连贯模考', mod: 'speaking', action: 'exam' }
      ];
      estimatedMinutes = Math.max(estimatedMinutes, 45);
    }

    const totalDailyItemsTarget = Math.max(15, dailyNewQuota + Math.min(dueReviewCount, 40) + (sprintColdStartInjected ? 20 : 0));
    const isOverloaded = estimatedMinutes > plan.dailyMinutesBudget;
    const overloadRecommendations = [];
    if (isOverloaded) {
      if (plan.vocabScope === 'ALL') overloadRecommendations.push('将词库范围收缩为「T1+T2 核心盘」（剔除 T4 拓展词），可大幅压缩每日新词量');
      else if (plan.vocabScope === 'T1-T3') overloadRecommendations.push('将词库范围收缩为「T1+T2 核心盘」，把精力集中在冲 7.5–8.0 核心高频词');
      else if (plan.vocabScope === 'T1+T2') overloadRecommendations.push('若距考试不足 2 周，可先锁定「仅 T1 必稳盘」优先保底 7.0 零失误');
      overloadRecommendations.push(`将每日可用时长预算从 ${plan.dailyMinutesBudget} 分钟上调至约 ${Math.ceil(estimatedMinutes / 10) * 10} 分钟`);
      if (plan.studyDaysPerWeek < 7) overloadRecommendations.push(`将每周学习天数从 ${plan.studyDaysPerWeek} 天提升至 7 天以摊薄日均负荷`);
    }

    // 7-day rolling behind/ahead forecast
    const dailyLog = data.dailyLog || {};
    let last7Done = 0;
    let last7ExamDone = 0;
    let last7VocabDone = 0;
    let activeDays7 = 0;
    for (let i = 0; i < 7; i++) {
      const iso = addDaysIso(today, -i);
      const rec = dailyLog[iso];
      if (rec && Number(rec.done) > 0) {
        last7Done += Number(rec.done) || 0;
        last7ExamDone += Number(rec.examDone) || 0;
        last7VocabDone += Number(rec.vocabDone) || 0;
        activeDays7++;
      }
    }
    const rollingDailyAvg = Math.round((last7Done / 7) * 10) / 10;
    let forecastStatus = 'neutral';
    let forecastLabel = '刚开始记录（近 7 天暂无足够样本）';
    if (last7Done > 0) {
      const ratio = rollingDailyAvg / Math.max(1, totalDailyItemsTarget);
      if (ratio >= 1.12) {
        const aheadDays = Math.max(1, Math.round((ratio - 1) * 7));
        forecastStatus = 'ahead';
        forecastLabel = `节奏超前约 +${aheadDays} 天（近 7 天日均 ${rollingDailyAvg} 项，目标 ${totalDailyItemsTarget} 项）`;
      } else if (ratio >= 0.85) {
        forecastStatus = 'ontrack';
        forecastLabel = `节奏达标（近 7 天日均 ${rollingDailyAvg} 项，活跃 ${activeDays7}/7 天）`;
      } else {
        const behindDays = Math.max(1, Math.round((1 - ratio) * 7));
        forecastStatus = 'behind';
        forecastLabel = `落后约 ${behindDays} 天（近 7 天日均 ${rollingDailyAvg} 项 vs 目标 ${totalDailyItemsTarget} 项）`;
      }
    }

    // Target vs Current Gap Analysis (IELTS 0.25 rounding)
    const targetOverallCalc = calcIeltsOverall(plan.targets) || plan.targetOverall;
    const currentOverallCalc = calcIeltsOverall(plan.currentScores);
    const skillGaps = {};
    let weakestMod = null;
    let maxGap = -99;
    MODULE_ORDER.forEach(m => {
      const tgt = plan.targets[m];
      const cur = plan.currentScores[m];
      const gap = (cur !== null && cur !== undefined) ? Math.round((tgt - cur) * 10) / 10 : null;
      skillGaps[m] = { target: tgt, current: cur, gap };
      if (gap !== null && gap > maxGap) {
        maxGap = gap;
        weakestMod = m;
      }
    });

    return {
      plan,
      today,
      daysLeft,
      phaseId,
      phaseLabel,
      phaseDesc,
      totalScopeItems,
      unseenCount,
      dueReviewCount,
      consolidatingCount,
      solidCount,
      pendingNotes,
      dailyNewQuota,
      steadyReviewWave,
      vocabNewMinutes,
      srsWaveMinutes,
      examDrillMinutes,
      examDrillQuotaText,
      estimatedMinutes,
      totalDailyItemsTarget,
      isOverloaded,
      overloadRecommendations,
      sprintColdStartInjected,
      sprintColdStartTasks,
      streakDays: computeStreakDays(dailyLog),
      rollingDailyAvg,
      activeDays7,
      last7ExamDone,
      last7VocabDone,
      forecastStatus,
      forecastLabel,
      targetOverallCalc,
      currentOverallCalc,
      skillGaps,
      weakestMod
    };
  }
