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
        intense: isSprint ? '1 套全真机考填空 + 25 词错拼回炉清零' : '1 组编号精听填空 + 25 词高频易错盲拼死磕',
        focus: isSprint ? '1 套计时精听 + 15 词盲拼攻坚' : '1 组精听填空 + 15 词盲拼训练',
        steady: '15 词盲拼 + 1 组音频精听巩固',
        maintain: '10 词易错盲拼保持拼写手感',
        balanced: '15 词盲拼 + 1 组听力填空练习'
      },
      reading: {
        intense: isSprint ? '2 篇 CD-IELTS 限时分屏 + 错题精析回溯' : '1–2 篇分屏模考 + 长难句解剖 + 30 词同义识词',
        focus: isSprint ? '1–2 篇限时分屏 + 重点长难句复盘' : '1 篇分屏模考 + 20 词语境识词与同义配对',
        steady: '1 篇阅读精析 + 15 词同义速配',
        maintain: '隔日 1 篇限时泛读 + 10 词语境快认',
        balanced: '1 篇阅读分屏/精析 + 15 词同义识词'
      },
      writing: {
        intense: isSprint ? '1 篇 Task 2 限时机考 + AI 四维精批订正' : '1 篇 Task 2 分屏实战 + 15 组高分搭配手敲 + 句型升格',
        focus: '1 篇分屏写作/2 句中译英 + 10 组搭配手敲',
        steady: '2 句 Band 8.0+ 中译英 + 8 组学术搭配手敲',
        maintain: '每周 2 篇保手感 + 5 组搭配快刷',
        balanced: '2 句中译英精修 + 10 组搭配手敲'
      },
      speaking: {
        intense: isSprint ? '2 轮 Part 2/3 连贯模考 + 录音导出精批' : '1 轮 Part 2 (1:00→2:00) 录音 + 导出给 AI 四维精批复盘',
        focus: '1 轮 Part 2 计时录音 + 6 个高分词块脱口而出',
        steady: '1 题 2 分钟开口打卡 + 4 个高分词块巩固',
        maintain: '每日 1 题 1 分钟快答保持流利度',
        balanced: '1 轮计时开口录音 + 5 个高分词块打卡'
      }
    };
    return (map[mod] && (map[mod][tierId] || map[mod].balanced)) || '按节奏完成今日练习';
  }

  // Auto-adjust per-module practice intensity, time share & vocab quota based on real score gaps
  function computeModuleIntensityPlans(targets, currentScores, dailyMinutesBudget, phaseId, dailyNewQuota, unseenByMod) {
    const mods = ['listening', 'reading', 'writing', 'speaking'];
    const filledGaps = [];
    const rawGaps = {};
    mods.forEach(m => {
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
    let weightSum = 0;
    mods.forEach(m => {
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
      weightSum += weight;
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

    const budget = Math.max(20, Number(dailyMinutesBudget) || 90);
    const totalNew = Math.max(0, Number(dailyNewQuota) || 0);
    let weightedUnseenSum = 0;
    mods.forEach(m => {
      const u = (unseenByMod && unseenByMod[m]) ? unseenByMod[m] : 0;
      weightedUnseenSum += u * plans[m].weight;
    });

    mods.forEach(m => {
      const mp = plans[m];
      mp.sharePct = Math.round((mp.weight / Math.max(0.01, weightSum)) * 100);
      mp.dailyMinutes = Math.max(5, Math.round((budget * mp.weight) / Math.max(0.01, weightSum)));
      const u = (unseenByMod && unseenByMod[m]) ? unseenByMod[m] : 0;
      mp.dailyNewWords = (totalNew > 0 && u > 0 && weightedUnseenSum > 0)
        ? Math.max(1, Math.round((totalNew * u * mp.weight) / weightedUnseenSum))
        : 0;
      mp.drillPlan = buildModuleDrillAction(m, mp.tierId, phaseId || 'foundation');
    });

    // Normalize sharePct rounding drift so 4 shares sum cleanly to 100%
    const sumPct = mods.reduce((a, m) => a + plans[m].sharePct, 0);
    if (sumPct !== 100) {
      const topMod = mods.slice().sort((a, b) => plans[b].weight - plans[a].weight)[0];
      plans[topMod].sharePct += (100 - sumPct);
    }

    const priorityOrder = mods.slice().sort((a, b) => {
      const ga = plans[a].gap !== null ? plans[a].gap : -0.1;
      const gb = plans[b].gap !== null ? plans[b].gap : -0.1;
      if (gb !== ga) return gb - ga;
      return plans[b].weight - plans[a].weight;
    });

    return { hasRealScores, plans, priorityOrder };
  }

  // Context-aware default vocabScope recommendation from goals, real scores, examDate & time budget
  function recommendVocabScope(planDraft, data) {
    const p = planDraft || {};
    const targets = p.targets || DEFAULT_STUDY_PLAN.targets;
    const currentScores = p.currentScores || {};
    const calcTgt = calcIeltsOverall(targets) || Number(p.targetOverall) || 8.0;
    const calcCur = calcIeltsOverall(currentScores);
    const curVals = ['listening', 'reading', 'writing', 'speaking']
      .map(m => currentScores[m])
      .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
      .map(Number);
    const avgCur = calcCur !== null ? calcCur : (curVals.length ? curVals.reduce((a, b) => a + b, 0) / curVals.length : null);
    const budget = Math.max(20, Number(p.dailyMinutesBudget) || 90);
    const daysPerWeek = Math.min(7, Math.max(1, Number(p.studyDaysPerWeek) || 6));
    const sprintDays = Math.min(30, Math.max(0, p.sprintBufferDays !== undefined ? Number(p.sprintBufferDays) : 7));
    const today = getTodayIso();
    const daysLeft = p.examDate ? daysBetweenIso(today, p.examDate) : null;

    const scopeNames = {
      T1: '仅 T1 必稳盘',
      'T1+T2': 'T1 + T2 核心盘',
      'T1-T3': 'T1 – T3 高阶盘',
      ALL: '全部词库（含 T4）'
    };

    // Count real unseen items per scope if user has a full wordbook; else use realistic standard benchmarks
    const realCounts = { T1: 0, 'T1+T2': 0, 'T1-T3': 0, ALL: 0 };
    const srsMap = (data && data.srs) || {};
    const seenKeys = new Set();
    if (data && Array.isArray(data.packs)) {
      data.packs.forEach(pk => {
        if (!pk || !Array.isArray(pk.items)) return;
        pk.items.forEach(it => {
          if (!it || !it.w) return;
          const k = srsKey(pk.module, it.w);
          if (seenKeys.has(k) || srsMap[k]) return;
          seenKeys.add(k);
          const t = String(it.t || pk.tier || 'T1').toUpperCase();
          realCounts.ALL++;
          if (t === 'T1') { realCounts.T1++; realCounts['T1+T2']++; realCounts['T1-T3']++; }
          else if (t === 'T2') { realCounts['T1+T2']++; realCounts['T1-T3']++; }
          else if (t === 'T3') { realCounts['T1-T3']++; }
        });
      });
    }
    const useReal = realCounts.ALL >= 300;
    const estCounts = useReal ? realCounts : { T1: 1600, 'T1+T2': 3000, 'T1-T3': 4100, ALL: 5200 };

    // 1. Desired ceiling based on target overall, reading target & current baseline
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
      baseReason = `冲击 ${calcTgt.toFixed(1)} 且阅读目标 ${Number(targets.reading).toFixed(1)}，建议覆盖全库`;
    } else if (calcTgt >= 8.0) {
      desired = 'T1-T3';
      baseReason = `冲击 ${calcTgt.toFixed(1)} 高分段，建议推进至 T3 精准词`;
    }

    // 2. Guard against overload using actual remaining exam days & daily time budget
    const ladder = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
    let idx = ladder.indexOf(desired);
    if (idx < 0) idx = 1;

    if (daysLeft !== null && daysLeft >= 0) {
      if (daysLeft <= Math.max(14, sprintDays + 5)) {
        return {
          scope: 'T1',
          label: scopeNames.T1,
          reason: `距考仅 ${daysLeft} 天，建议锁定 T1 基本盘保底零失误，避免临考负荷爆表`
        };
      }
      const usableDays = Math.max(1, Math.round(Math.max(1, daysLeft - sprintDays) * (daysPerWeek / 7)));
      const drillMin = daysLeft <= 28 ? 35 : 25;
      const vocabMin = Math.max(20, budget - drillMin);
      const maxNewPerDay = Math.max(15, Math.round(vocabMin / 0.92));
      const capacity = Math.round(usableDays * maxNewPerDay * 1.15);

      const originalIdx = idx;
      while (idx > 0 && estCounts[ladder[idx]] > capacity) {
        idx--;
      }
      const chosen = ladder[idx];
      if (idx < originalIdx) {
        return {
          scope: chosen,
          label: scopeNames[chosen],
          reason: `距考 ${daysLeft} 天 / ${budget}m/天，已自动收束至 ${scopeNames[chosen]} 防过载`
        };
      }
      return {
        scope: chosen,
        label: scopeNames[chosen],
        reason: `${baseReason}（距考 ${daysLeft} 天 / ${budget}m/天负荷合理）`
      };
    }

    // No exam date yet: still respect low daily budget
    if (budget < 70 && idx > 1) {
      idx = 1;
      return {
        scope: 'T1+T2',
        label: scopeNames['T1+T2'],
        reason: `每日预算 ${budget} 分钟偏紧凑，优先聚焦 T1+T2 核心盘不贪多`
      };
    }
    if (budget < 45 && idx > 0) {
      idx = 0;
      return {
        scope: 'T1',
        label: scopeNames.T1,
        reason: `每日预算 ${budget} 分钟，先锁定 T1 高频基本盘确保稳步推进`
      };
    }
    const chosen = ladder[idx];
    return { scope: chosen, label: scopeNames[chosen], reason: baseReason };
  }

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

    // Target vs Current Gap Analysis + Gap-Driven Per-Module Intensity Allocation
    const targetOverallCalc = calcIeltsOverall(plan.targets) || plan.targetOverall;
    const currentOverallCalc = calcIeltsOverall(plan.currentScores);
    const adaptive = computeModuleIntensityPlans(
      plan.targets,
      plan.currentScores,
      plan.dailyMinutesBudget,
      phaseId,
      dailyNewQuota,
      unseenByMod
    );
    const modulePlans = adaptive.plans;
    const hasRealScores = adaptive.hasRealScores;
    const priorityOrder = adaptive.priorityOrder;

    const skillGaps = {};
    let weakestMod = null;
    let maxGap = 0;
    MODULE_ORDER.forEach(m => {
      const mp = modulePlans[m];
      skillGaps[m] = { target: mp.target, current: mp.current, gap: mp.gap };
      if (mp.gap !== null && mp.gap > maxGap) {
        maxGap = mp.gap;
        weakestMod = m;
      }
    });

    if (hasRealScores) {
      const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
      const top2 = priorityOrder.filter(m => (modulePlans[m].gap || 0) > 0).slice(0, 2);
      if (top2.length) {
        examDrillQuotaText = top2.map(m => `${modCn[m]}（${modulePlans[m].tierBadge} · 约 ${modulePlans[m].dailyMinutes}m）：${modulePlans[m].drillPlan}`).join('；');
      } else {
        examDrillQuotaText = '四科当前均已达标！每日按轻量保分节奏各保持 15–20 分钟全真手感即可';
      }
    }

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
      weakestMod,
      hasRealScores,
      modulePlans,
      priorityOrder
    };
  }
