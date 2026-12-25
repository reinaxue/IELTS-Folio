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
    dailyMinutesBudget: 90
  };

  const STAGE_FALLBACK_WEIGHTS = { T1: 16, T2: 14, T3: 11, T4: 11 };
  const TIER_ORDER = ['T1', 'T2', 'T3', 'T4'];
  const PACING_MOD_ORDER = ['listening', 'reading', 'writing', 'speaking'];
  const VALID_VOCAB_SCOPES_LIST = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
  const VALID_AHEAD_STRATEGIES_LIST = ['rebalance', 'keep_pace'];
  const VALID_CAPABILITY_STAGES_LIST = ['auto', 'foundation', 'consolidation', 'sprint'];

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
        intense: isSprint ? '1 套全真机考填空 + 错拼回炉清零' : '1 组编号精听填空 + 高频易错盲拼攻坚',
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
        return `${ctx.modScope} 词库已通关 · 清零 ${dueCnt} 个到期复习词 + ${l3}m ${modExamPhrase}`;
      }
      return `${ctx.modScope} 词库已通关（0 新词）· ${l3}m 专注${modExamPhrase}${pendingN > 0 ? `（待精析 ${pendingN} 篇）` : ''}`;
    }

    if (ctx.isSprint) {
      if (dueCnt > 0) {
        return `冲刺聚焦：清零 ${dueCnt} 个薄弱/到期词 + ${l3}m 全真${modExamPhrase}`;
      }
      return `冲刺全真模式：${l3}m 计时${modExamPhrase}，稳定考场节奏`;
    }

    if (ctx.isAheadWaived) {
      const stretchCue = stretch > 0 ? `（可选加练 +${stretch} 词）` : '';
      if (dueCnt > 0) {
        return `新词超前豁免 · 先清 ${dueCnt} 个 SRS 复习 + ${l3}m ${modExamPhrase}${stretchCue}`;
      }
      if (ctx.donatedMinutes) {
        return `已达标且词库超前（0 新词）· ${l3}m 轻量保手感，已将富余时长支援短板科目${stretchCue}`;
      }
      return `词库超前免新词（0 新词）· 将 ${l3}m 投入${modExamPhrase}${pendingN > 0 ? `（待精析 ${pendingN} 篇）` : ''}${stretchCue}`;
    }

    if (ctx.isPass2Consolidation) {
      return `L1 生疏词清零期：攻克 ${dueCnt} 个薄弱词达 85% 解锁下一阶段 + ${l3}m ${modExamPhrase}`;
    }

    const parts = [];
    if (mNew > 0) parts.push(`${mNew} 词新学`);
    if (dueCnt > 0) parts.push(`${dueCnt} 词 SRS 复习`);
    if (l3 > 0) parts.push(`${l3}m ${modExamPhrase}`);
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

  // Context-aware default vocabScope recommendation from goals, real scores, examDate & time budget
  function recommendVocabScope(planDraft, data) {
    const p = planDraft || {};
    const targets = p.targets || DEFAULT_STUDY_PLAN.targets;
    const currentScores = p.currentScores || {};
    const calcTgt = calcIeltsOverall(targets) || Number(p.targetOverall) || 8.0;
    const calcCur = calcIeltsOverall(currentScores);
    const curVals = PACING_MOD_ORDER
      .map(m => currentScores[m])
      .filter(v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v)))
      .map(Number);
    const avgCur = calcCur !== null ? calcCur : (curVals.length ? curVals.reduce((a, b) => a + b, 0) / curVals.length : null);
    const budget = Math.max(20, Number(p.dailyMinutesBudget) || 90);
    const daysPerWeek = Math.min(7, Math.max(1, Number(p.studyDaysPerWeek) || 6));
    const hasSprintRaw = p.sprintBufferDays !== undefined && p.sprintBufferDays !== null && p.sprintBufferDays !== '' && !isNaN(Number(p.sprintBufferDays));
    const sprintDays = Math.min(30, Math.max(0, hasSprintRaw ? Number(p.sprintBufferDays) : 7));
    const today = getTodayIso();
    const daysLeft = p.examDate ? daysBetweenIso(today, p.examDate) : null;

    const scopeNames = {
      T1: '仅 T1（单阶段必稳盘）',
      'T1+T2': '先 T1 → 再 T2（两阶段核心盘）',
      'T1-T3': '先 T1 → T2 → T3（三阶段高阶盘）',
      ALL: '全库 T1 → T2 → T3 → T4'
    };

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

    if (budget < 45 && idx > 0) {
      idx = 0;
      return {
        scope: 'T1',
        label: scopeNames.T1,
        reason: `每日预算 ${budget} 分钟，先锁定 T1 高频基本盘确保稳步推进`
      };
    }
    if (budget < 70 && idx > 1) {
      idx = 1;
      return {
        scope: 'T1+T2',
        label: scopeNames['T1+T2'],
        reason: `每日预算 ${budget} 分钟偏紧凑，优先聚焦 T1+T2 核心盘不贪多`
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

  function normalizeScopeOverrides(rawOv) {
    const out = {};
    if (!rawOv || typeof rawOv !== 'object') return out;
    MODULE_ORDER.forEach(m => {
      const v = rawOv[m];
      if (typeof v === 'string' && VALID_VOCAB_SCOPES_LIST.includes(v)) {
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
    const out = {};
    MODULE_ORDER.forEach(m => {
      const modObj = {};
      TIER_ORDER.forEach(t => {
        // Only anchor words learned BEFORE today so saving/adjusting a plan mid-day never swallows today's work!
        let priorTouched = 0;
        const seen = new Set();
        (d.packs || []).forEach(pk => {
          if (pk.module !== m || String(pk.tier || 'T1').toUpperCase() !== t) return;
          (pk.items || []).forEach(it => {
            const wKey = String(it.w || '').trim().toLowerCase();
            if (!wKey || seen.has(wKey)) return;
            seen.add(wKey);
            const rec = srsMap[srsKey(m, it.w)];
            if (rec && (Number(rec.level) || 0) >= 1 && rec.updated !== today) {
              priorTouched++;
            }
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
      scopeOverrides: normalizeScopeOverrides(raw.scopeOverrides),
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
      dailyMinutesBudget: Math.min(480, Math.max(20, Math.round(Number(raw.dailyMinutesBudget) || DEFAULT_STUDY_PLAN.dailyMinutesBudget)))
    };
  }

  function getStudyPlan(data) {
    const raw = (data && data.studyPlan) || (localState && localState.studyPlan) || (baseData.meta && baseData.meta.studyPlan) || {};
    return normalizeStudyPlanObj(raw);
  }

  function saveStudyPlan(planObj) {
    const prevRaw = (localState && localState.studyPlan) || (baseData.meta && baseData.meta.studyPlan) || {};
    const prevExam = typeof prevRaw.examDate === 'string' ? prevRaw.examDate.trim() : '';
    const prevStart = (typeof prevRaw.planStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prevRaw.planStartDate.trim()))
      ? prevRaw.planStartDate.trim()
      : '';
    const nextExam = typeof planObj.examDate === 'string' ? planObj.examDate.trim() : '';
    const explicitStart = (typeof planObj.planStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(planObj.planStartDate.trim()))
      ? planObj.planStartDate.trim()
      : '';

    let nextStart = '';
    let planWindowReset = false;
    if (nextExam) {
      if (nextExam !== prevExam) {
        if (planObj._keepStartDate && explicitStart && explicitStart <= nextExam) {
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

    const nextOverrides = planObj.stageOverrides !== undefined
      ? normalizeStageOverrides(planObj.stageOverrides)
      : normalizeStageOverrides(prevRaw.stageOverrides);

    const nextModuleStages = planObj.moduleStages !== undefined
      ? normalizeModuleStages({ ...(prevRaw.moduleStages || {}), ...(planObj.moduleStages || {}) })
      : normalizeModuleStages(prevRaw.moduleStages);

    const scopeChanged = Boolean(planObj.vocabScope && prevRaw.vocabScope && planObj.vocabScope !== prevRaw.vocabScope);
    const nextScopeOverrides = planObj.scopeOverrides !== undefined
      ? normalizeScopeOverrides(planObj.scopeOverrides)
      : (scopeChanged ? {} : normalizeScopeOverrides(prevRaw.scopeOverrides));

    const nextAheadStrategy = VALID_AHEAD_STRATEGIES_LIST.includes(planObj.aheadStrategy)
      ? planObj.aheadStrategy
      : (VALID_AHEAD_STRATEGIES_LIST.includes(prevRaw.aheadStrategy) ? prevRaw.aheadStrategy : DEFAULT_STUDY_PLAN.aheadStrategy);

    // Anchor baselineTouched whenever examDate/planStartDate is initialized or rescheduled (A1)
    let nextBaseline = {};
    if (nextExam) {
      if (planObj.baselineTouched !== undefined && !planWindowReset) {
        nextBaseline = normalizeBaselineTouched(planObj.baselineTouched);
      } else if (planWindowReset) {
        nextBaseline = planObj.baselineTouched !== undefined
          ? normalizeBaselineTouched(planObj.baselineTouched)
          : captureBaselineTouched(typeof getMergedData === 'function' ? getMergedData() : null);
      } else {
        nextBaseline = normalizeBaselineTouched(prevRaw.baselineTouched);
      }
    }

    const cleaned = { ...planObj };
    delete cleaned._keepStartDate;

    localState.studyPlan = {
      ...DEFAULT_STUDY_PLAN,
      ...cleaned,
      examDate: nextExam,
      planStartDate: nextStart,
      stageOverrides: nextOverrides,
      moduleStages: nextModuleStages,
      scopeOverrides: nextScopeOverrides,
      aheadStrategy: nextAheadStrategy,
      baselineTouched: nextBaseline,
      targets: { ...DEFAULT_STUDY_PLAN.targets, ...(planObj.targets || {}) },
      currentScores: { ...DEFAULT_STUDY_PLAN.currentScores, ...(planObj.currentScores || {}) }
    };
    if (typeof invalidateMergedCache === 'function') invalidateMergedCache();

    // Refresh today's cached startTargets when plan parameters change (handles both localState and baked HTML dailyLog!)
    const today = getTodayIso();
    const hadBakedTodaySt = Boolean(baseData.meta && baseData.meta.dailyLog && baseData.meta.dailyLog[today] && baseData.meta.dailyLog[today].startTargets);
    const hadLocalTodaySt = Boolean(localState.dailyLog && localState.dailyLog[today] && localState.dailyLog[today].startTargets);
    if (hadBakedTodaySt || hadLocalTodaySt) {
      const mergedPre = typeof getMergedData === 'function' ? getMergedData() : null;
      const baseTodayLog = (mergedPre && mergedPre.dailyLog && mergedPre.dailyLog[today])
        || (localState.dailyLog && localState.dailyLog[today])
        || (baseData.meta && baseData.meta.dailyLog && baseData.meta.dailyLog[today])
        || null;
      if (!localState.dailyLog) {
        localState.dailyLog = mergedPre && mergedPre.dailyLog ? { ...mergedPre.dailyLog } : {};
      }
      if (baseTodayLog) {
        const updatedToday = { ...baseTodayLog };
        delete updatedToday.startTargets;
        localState.dailyLog[today] = updatedToday;
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      }
      if (hadBakedTodaySt) {
        // Compute fresh targets under the new plan so localWinsScalar overrides baked startTargets even across reloads
        const snapFresh = computeAdaptivePacingSnapshot(
          { ...(mergedPre || {}), dailyLog: { ...((mergedPre && mergedPre.dailyLog) || {}), [today]: localState.dailyLog[today] } },
          localState.studyPlan
        );
        const refreshed = {};
        PACING_MOD_ORDER.forEach(m => {
          refreshed[m] = snapFresh.checkpoints[m] ? (Number(snapFresh.checkpoints[m].mandatoryNew) || 0) : 0;
        });
        localState.dailyLog[today] = { ...(localState.dailyLog[today] || {}), startTargets: refreshed };
        if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      }
    }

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
    const useRealWeights = totalBaseSeqItems >= 20;

    let planStartDate = '';
    let sprintStartDate = '';
    let effSprintDays = plan.sprintBufferDays;
    let nonSprintDays = 0;
    let baseAllocDays = globalBaseSeq.map(() => 0);

    if (hasSchedule) {
      planStartDate = (plan.planStartDate && plan.planStartDate <= plan.examDate && plan.planStartDate <= today)
        ? plan.planStartDate
        : today;
      const totalSpan = Math.max(0, daysBetweenIso(planStartDate, plan.examDate));
      effSprintDays = Math.min(plan.sprintBufferDays, totalSpan);
      sprintStartDate = addDaysIso(plan.examDate, -effSprintDays);
      nonSprintDays = Math.max(0, totalSpan - effSprintDays);

      const baseWeights = globalBaseSeq.map(t => {
        if (!useRealWeights || tierStats[t].totalItems <= 0) return STAGE_FALLBACK_WEIGHTS[t] || 10;
        const remB = tierRemFromBaseline[t];
        if (remB > 0) return remB;
        // Already 100% touched at baseline: 0 days if conquered, else tiny L1 consolidation slice
        const remNonW = Math.max(0, tierStats[t].totalItems - tierStats[t].nonWeakItems);
        return tierStats[t].isConquered ? 0 : Math.max(1, remNonW);
      });
      baseAllocDays = allocateProportionalDays(nonSprintDays, baseWeights);
    }

    const inSprint = hasSchedule && effSprintDays > 0 && daysLeft <= effSprintDays;
    let calendarStageIdx = 1; // 1-based across globalBaseSeq; globalBaseSeq.length + 1 means Sprint
    let cursor = planStartDate;
    let firstUnconqueredFound = false;

    // Assign dates to globalBaseSeq stages sequentially; per-module extended tiers span [planStartDate..sprintStartDate]
    const baseWindowMap = {};
    globalBaseSeq.forEach((tier, bi) => {
      const days = baseAllocDays[bi] || 0;
      let startDate = '';
      let endDate = '';
      if (hasSchedule) {
        startDate = cursor;
        endDate = (bi === globalBaseSeq.length - 1) ? sprintStartDate : addDaysIso(cursor, days);
        cursor = endDate;
      }
      baseWindowMap[tier] = { days, startDate, endDate, baseIdx: bi + 1 };
    });

    const stages = stageSeq.map((tier, i) => {
      const st = tierStats[tier];
      const isExtendedTier = !globalBaseSeq.includes(tier);
      let days = 0;
      let startDate = '';
      let endDate = '';
      if (!isExtendedTier && baseWindowMap[tier]) {
        days = baseWindowMap[tier].days;
        startDate = baseWindowMap[tier].startDate;
        endDate = baseWindowMap[tier].endDate;
      } else if (hasSchedule) {
        // Per-module extended tier (scopeOverrides / stageOverrides) runs over the remaining pre-sprint window
        startDate = (today > planStartDate && today < sprintStartDate) ? today : planStartDate;
        endDate = sprintStartDate;
        days = Math.max(0, daysBetweenIso(startDate, endDate));
      }

      const isGlobalDone = st.totalItems > 0 && st.isConquered;
      let status = 'upcoming';
      if (isGlobalDone) {
        status = 'done';
      } else if (!isExtendedTier && !firstUnconqueredFound) {
        status = 'active';
        firstUnconqueredFound = true;
      }

      const tm = (typeof TIER_META !== 'undefined' && TIER_META[tier]) ? TIER_META[tier] : { label: tier, short: tier, dot: '🟢' };
      const dateRangeLabel = hasSchedule
        ? `${formatShortDateIso(startDate)} – ${formatShortDateIso(endDate)}`
        : '设考期后排期';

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
        startShort: formatShortDateIso(startDate),
        endShort: formatShortDateIso(endDate),
        dateRangeLabel,
        days,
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
        const baseStages = stages.filter(s => !s.isExtendedTier);
        calendarStageIdx = baseStages.length ? baseStages[baseStages.length - 1].stageIdx : 1;
        for (let i = 0; i < baseStages.length; i++) {
          if (today < baseStages[i].endDate || i === baseStages.length - 1) {
            calendarStageIdx = baseStages[i].stageIdx;
            break;
          }
        }
      }
    }

    stages.forEach(node => {
      node.isCalendarCurrent = hasSchedule && !inSprint && !node.isExtendedTier && node.stageIdx === calendarStageIdx;
      node.isOverdue = Boolean(hasSchedule && node.endDate && today >= node.endDate && node.status !== 'done' && (node.days > 0 || inSprint));
    });

    const sprintNode = {
      tier: 'SPRINT',
      stageIdx: stageSeq.length + 1,
      label: '考前冲刺',
      subtitle: '全真模考 · 错词清零',
      dot: '🏁',
      isSprint: true,
      isExtendedTier: false,
      participatingMods: PACING_MOD_ORDER.slice(),
      startDate: sprintStartDate,
      endDate: hasSchedule ? plan.examDate : '',
      startShort: formatShortDateIso(sprintStartDate),
      endShort: hasSchedule ? formatShortDateIso(plan.examDate) : '',
      dateRangeLabel: hasSchedule
        ? `${formatShortDateIso(sprintStartDate)} – ${formatShortDateIso(plan.examDate)}`
        : `考前 ${plan.sprintBufferDays} 天`,
      days: effSprintDays,
      totalItems: 0,
      touchedItems: 0,
      nonWeakItems: 0,
      solidItems: 0,
      touchedPct: 0,
      nonWeakPct: 0,
      pct: (hasSchedule && inSprint && effSprintDays > 0)
        ? Math.min(100, Math.max(0, Math.round(((effSprintDays - Math.max(0, daysLeft)) / effSprintDays) * 100)))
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
      effSprintDays,
      nonSprintDays,
      inSprint,
      calendarStageIdx,
      allStagesConquered,
      activeStageNode,
      stages,
      sprintNode,
      nodes: [...stages, sprintNode]
    };
  }

  function findCheckpointPartInTier(data, mod, tier) {
    const stagePacks = getModuleTierPacks(data, mod, tier);
    const totalStageParts = stagePacks.length;
    if (!totalStageParts) {
      return { activePart: null, activePartIdx: 0, totalStageParts: 0, passNumber: 0 };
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
        return { activePart: stagePacks[i], activePartIdx: i + 1, totalStageParts, passNumber: 1 };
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
        return { activePart: stagePacks[i], activePartIdx: i + 1, totalStageParts, passNumber: 2 };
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
        return { activePart: stagePacks[i], activePartIdx: i + 1, totalStageParts, passNumber: 3 };
      }
    }

    // Pass 4: entire tier is L3+ solid
    return { activePart: stagePacks[totalStageParts - 1], activePartIdx: totalStageParts, totalStageParts, passNumber: 4 };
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
    const daysLeft = plan.examDate ? daysBetweenIso(today, plan.examDate) : null;
    const roadmap = computeSequentialRoadmap(d, plan);
    const srsMap = d.srs || {};
    const studyRatio = plan.studyDaysPerWeek / 7;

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
          if (isStillDueReviewedToday(k, rec)) {
            stillDueReviewedTodayByMod[rec.mod] = (stillDueReviewedTodayByMod[rec.mod] || 0) + 1;
          }
        }
      }
    });

    const dueReviewCount = dueInScopeCount + dueOutOfScopeCount;
    const srsUpdatedTodayByMod = { writing: 0, speaking: 0, listening: 0, reading: 0 };
    Object.keys(srsMap).forEach(k => {
      if (untrackedSet.has(k)) return;
      const rec = srsMap[k];
      if (!rec || srsUpdatedTodayByMod[rec.mod] === undefined) return;
      const upd = String(rec.updated || (rec.updatedAt ? isoTimestampToLocalDate(String(rec.updatedAt)) : ''));
      if (upd === today) {
        srsUpdatedTodayByMod[rec.mod]++;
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
        phaseDesc = '所设考试日期已过，请更新下一场目标考试日期以重新排程。';
        phaseExamFloor = 25;
      } else if (roadmap.inSprint) {
        phaseId = 'sprint';
        phaseLabel = '冲刺模考期';
        phaseDesc = '暂停扩张拓展生词，全力清零薄弱错词与全真 CD-IELTS 计时连刷，稳定考场手感。';
        phaseExamFloor = 55;
      } else if (daysLeft <= 28) {
        phaseId = 'intensive';
        phaseLabel = '高频强化期';
        phaseDesc = '新词收尾 + 高频 SRS 复习 + 每日四科限时专项精炼，主攻提分短板。';
        phaseExamFloor = 35;
      } else {
        phaseId = 'foundation';
        phaseLabel = '基础夯实期';
        phaseDesc = '稳步推进核心词库清零与四科精析积累，超前科目自动均衡释放时长补短板。';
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
    // Ignore persisted startTargets when an explicit draft `planOpt` is passed (Study Plan Modal live preview / what-if!)
    const storedStartTargets = (!planOpt && todayRec && todayRec.startTargets && typeof todayRec.startTargets === 'object')
      ? todayRec.startTargets
      : null;

    // 5. Pass A: Per-Module Stage State, Sliding Window, Frozen Start-of-Day Target, Ahead Waiver & L1/L2 Minutes
    const modDraft = {};
    const daysToSprint = roadmap.hasSchedule && roadmap.sprintStartDate
      ? Math.max(0, daysBetweenIso(today, roadmap.sprintStartDate))
      : null;
    const fmtP = n => `Part ${String(n).padStart(2, '0')}`;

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
      const activePart = partInfo.activePart;
      const activePartIdx = partInfo.activePartIdx;
      const totalStageParts = partInfo.totalStageParts;
      const activePartId = activePart ? activePart.id : null;
      const activePartLabel = formatPartLabel(activePart, activePartIdx);

      // Today's granular counts (A3): only fall back to legacy byMod when entry predates granular schema
      const newTouchedToday = (todayRec && todayRec.byModNew && Number(todayRec.byModNew[m])) || 0;
      const reviewedToday = (todayRec && todayRec.byModReview && Number(todayRec.byModReview[m])) || 0;
      const examDoneToday = (todayRec && todayRec.byModExam && Number(todayRec.byModExam[m])) || 0;
      const noteDoneToday = (todayRec && todayRec.byModNote && Number(todayRec.byModNote[m])) || 0;
      const legacyModDone = (todayRec && todayRec.byMod && Number(todayRec.byMod[m])) || 0;
      const hasGranularSchema = Boolean(
        rawTodayRec && (
          rawTodayRec.byModNew !== undefined ||
          rawTodayRec.byModReview !== undefined ||
          rawTodayRec.byModExam !== undefined ||
          rawTodayRec.byModNote !== undefined
        )
      );
      const modGranularSum = newTouchedToday + reviewedToday + examDoneToday + noteDoneToday;
      const srsUpdToday = srsUpdatedTodayByMod[m] || 0;
      const unaccountedLegacyMod = Math.max(0, legacyModDone - modGranularSum);
      const unaccountedSrsToday = Math.max(0, srsUpdToday - (newTouchedToday + reviewedToday));
      const recoveredLegacyModNew = (hasGranularSchema && unaccountedLegacyMod > 0 && unaccountedSrsToday > 0)
        ? Math.min(unaccountedLegacyMod, unaccountedSrsToday)
        : 0;
      const effectiveNewToday = hasGranularSchema
        ? (newTouchedToday + recoveredLegacyModNew)
        : legacyModDone;
      const effectiveReviewToday = hasGranularSchema ? reviewedToday : 0;
      const effectiveVocabToday = hasGranularSchema ? (effectiveNewToday + reviewedToday) : legacyModDone;

      const dueMod = dueByMod[m] || 0;
      const reviewStillDue = Math.min(effectiveReviewToday, stillDueReviewedTodayByMod[m] || 0);
      const dueAtStartOfDay = dueMod + Math.max(0, effectiveReviewToday - reviewStillDue);

      // Reconstruct start-of-day touched & unseen (Fixes #3: 50% premature completion bug!)
      const unseenAtStartOfDay = Math.min(totalStageItems, unseenInStage + effectiveNewToday);
      const actualTouchedAtStartOfDay = Math.max(0, actualTouched - effectiveNewToday);

      // Baseline-anchored expected progress (A1 mid-prep examDate reschedule guard)
      // Self-heal Day-1 baseline if saved mid-day after studying today (never swallow today's newly learned words!)
      const rawBaseline = getBaselineTouchedForModTier(plan, m, activeTier);
      const selfHealedBaseline = (plan.planStartDate === today && rawBaseline > actualTouchedAtStartOfDay)
        ? actualTouchedAtStartOfDay
        : rawBaseline;
      const effBaseline = Math.min(totalStageItems, Math.max(0, selfHealedBaseline));
      const remFromBaseline = Math.max(0, totalStageItems - effBaseline);

      let expectedByYesterday = effBaseline;
      let expectedItems = effBaseline;
      let expectedPartIdx = totalStageParts ? (activePartIdx || 1) : 0;
      let baseDaily = 0;

      if (isScopeExtendedTier && roadmap.hasSchedule && !roadmap.inSprint && totalStageItems > 0) {
        // Optional per-module extended tier (scopeOverrides / stageOverrides outside globalBaseSeq):
        // Pace smoothly over remaining days to Sprint so newly expanded tiers are NEVER falsely marked behind/overloaded.
        const remSpan = Math.max(1, daysToSprint || 1);
        const effRemDays = Math.max(1, remSpan * studyRatio);
        baseDaily = unseenAtStartOfDay > 0 ? Math.max(1, Math.ceil(unseenAtStartOfDay / effRemDays)) : 0;
        expectedByYesterday = actualTouchedAtStartOfDay;
        expectedItems = Math.min(totalStageItems, actualTouchedAtStartOfDay + baseDaily);
        expectedPartIdx = totalStageParts ? Math.max(1, activePartIdx || 1) : 0;
      } else if (roadmap.hasSchedule && stageStartDate && stageEndDate && totalStageItems > 0) {
        const stageSpanDays = Math.max(1, daysBetweenIso(stageStartDate, stageEndDate));
        const stageSpanEffDays = Math.max(1, stageSpanDays * studyRatio);
        baseDaily = remFromBaseline > 0 ? Math.max(1, Math.ceil(remFromBaseline / stageSpanEffDays)) : 0;
        const elapsed = daysBetweenIso(stageStartDate, today);
        if (elapsed < 0) {
          // Future stage reached ahead of schedule
          expectedByYesterday = effBaseline;
          expectedItems = effBaseline;
          expectedPartIdx = totalStageParts ? 1 : 0;
        } else {
          const fracYest = Math.min(1, Math.max(0, elapsed / stageSpanDays));
          const fracToday = Math.min(1, Math.max(0, (elapsed + 1) / stageSpanDays));
          expectedByYesterday = Math.min(totalStageItems, effBaseline + Math.round(remFromBaseline * fracYest));
          expectedItems = remFromBaseline > 0
            ? Math.min(totalStageItems, Math.max(effBaseline + 1, effBaseline + Math.round(remFromBaseline * fracToday)))
            : totalStageItems;
          expectedPartIdx = totalStageParts
            ? Math.min(totalStageParts, Math.max(1, Math.ceil((expectedItems / totalStageItems) * totalStageParts)))
            : 0;
        }
      } else if (totalStageItems > 0) {
        baseDaily = Math.max(5, Math.min(20, Math.ceil(totalStageItems / 20)));
      }

      const isOverdueStage = Boolean(roadmap.hasSchedule && !roadmap.inSprint && stageDaysLeft !== null && stageDaysLeft <= 0 && !activeStageConquered);

      // Determine Sprint behaviors (Fixes #10)
      const sprintArchivedStretch = Boolean(roadmap.inSprint && activeTier !== 'T1' && !activeStageConquered && unseenInStage > 0);
      const sprintHasUnfinishedT1 = Boolean(roadmap.inSprint && activeTier === 'T1' && !tierStat.isConquered);

      // Determine Pace Status
      let paceStatus = 'ontrack';
      if (activeStageConquered) {
        paceStatus = 'done';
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
        storedModTarget !== null && storedModTarget > 0 && !roadmap.inSprint && !activeStageConquered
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

      let mandatoryNew = 0;
      let projectedSlipDays = 0;
      let exceedsSprintCapacity = false;
      let optionalStretchNew = 0;

      if (activeStageConquered || roadmap.inSprint || totalStageItems === 0 || isPass2Consolidation) {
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
        if (roadmap.hasSchedule) {
          let rawDaily = 0;
          if (stageDaysLeft !== null && stageDaysLeft > 0) {
            const effStageDays = Math.max(1, stageDaysLeft * studyRatio);
            rawDaily = Math.ceil(unseenAtStartOfDay / effStageDays);
          } else {
            // Sliding remaining window to Sprint (eliminates the stageDaysLeft<=0 -> 14 cliff!)
            const effToSprint = Math.max(1, (daysToSprint || 1) * studyRatio);
            const rateWithFuture = Math.ceil((unseenAtStartOfDay + futureUnseenInMod) / effToSprint);
            const rateStageOnly = Math.ceil(unseenAtStartOfDay / effToSprint);
            rawDaily = Math.max(rateWithFuture, rateStageOnly);
          }
          mandatoryNew = Math.max(1, Math.min(unseenAtStartOfDay, Math.min(rawDaily, catchUpCap)));
        } else {
          mandatoryNew = Math.max(1, Math.min(unseenAtStartOfDay, baseDaily || 12));
        }
      }

      // Projected slip days (invariant mid-day & free of double-ceil false +1d on Day 1!)
      if (roadmap.hasSchedule && !roadmap.inSprint && !activeStageConquered && unseenInStage > 0 && mandatoryNew > 0) {
        const effRate = Math.max(1, mandatoryNew);
        const remCalWindow = Math.max(0, stageDaysLeft !== null ? stageDaysLeft : 0);
        if (remCalWindow <= 0) {
          const neededEffDays = Math.ceil(unseenInStage / effRate);
          projectedSlipDays = Math.max(1, Math.ceil(neededEffDays / Math.max(0.14, studyRatio)));
        } else {
          const remainingTodayQuota = Math.max(0, mandatoryNew - effectiveNewToday);
          const afterTodayUnseen = Math.max(0, unseenInStage - remainingTodayQuota);
          if (afterTodayUnseen > 0) {
            const afterTodayCalDays = Math.max(0, remCalWindow - 1);
            const afterTodayCap = effRate * (afterTodayCalDays * studyRatio);
            const shortfallWords = afterTodayUnseen - afterTodayCap;
            if (shortfallWords > 0.001) {
              const extraEffDays = Math.ceil(shortfallWords / effRate);
              projectedSlipDays = Math.max(1, Math.ceil(extraEffDays / Math.max(0.14, studyRatio)));
            }
          }
        }
        const totalModRemUnseen = unseenInStage + futureUnseenInMod;
        const maxCapBeforeSprint = Math.max(1, (daysToSprint || 0) * studyRatio) * Math.max(1, catchUpCap);
        if (totalModRemUnseen > maxCapBeforeSprint * 1.05) {
          exceedsSprintCapacity = true;
        }
      }

      // Layer 1 (Due SRS floor) & Layer 2 (Mandatory new vocab) minutes
      const itemCost = MOD_ITEM_MIN_COST[m] || 0.55;
      const reviewCost = itemCost * 0.62;
      const layer1Minutes = dueAtStartOfDay > 0 ? Math.max(1, Math.round(dueAtStartOfDay * reviewCost)) : 0;
      const layer2Minutes = mandatoryNew > 0 ? Math.max(1, Math.round(mandatoryNew * itemCost)) : 0;

      // Track completion states (A1: separate isAheadCovered from genuine todayCompleted!)
      const vocabTargetTotal = mandatoryNew + dueAtStartOfDay;
      const newMet = mandatoryNew === 0 || effectiveNewToday >= mandatoryNew;
      const dueMet = dueMod === 0;
      const todayPracticed = (effectiveVocabToday + examDoneToday + noteDoneToday) > 0;
      const isAheadCovered = Boolean(isAheadWaived && mandatoryNew === 0 && dueMod === 0);
      const todayVocabDone = Boolean(
        !isAheadCovered && !activeStageConquered && (
          (vocabTargetTotal > 0 && newMet && dueMet && effectiveVocabToday > 0) ||
          (mandatoryNew > 0 && effectiveNewToday >= mandatoryNew && dueMod === 0)
        )
      );
      // Genuine today-completed (used for checkmark & streak integrity; NEVER faked by ahead-covered 0-action!)
      const todayCompleted = Boolean(
        (todayVocabDone && dueMet) ||
        (activeStageConquered && dueMet && todayPracticed) ||
        (totalStageItems === 0 && dueMet && todayPracticed) ||
        (roadmap.inSprint && dueMet && (examDoneToday > 0 || noteDoneToday > 0 || effectiveReviewToday > 0)) ||
        (isAheadCovered && todayPracticed) ||
        (!roadmap.inSprint && mandatoryNew === 0 && dueMet && todayPracticed)
      );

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
        stageEndShort: formatShortDateIso(stageEndDate),
        stageDaysLeft,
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
        catchUpCap,
        mandatoryNew,
        optionalStretchNew,
        projectedSlipDays,
        exceedsSprintCapacity,
        dueMod,
        dueAtStartOfDay,
        newTouchedToday: effectiveNewToday,
        reviewedToday: effectiveReviewToday,
        examDoneToday,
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

    // 6. Pass B: 3-Layer Additive Time Budget & Layer-3 Score-Gap + Rebalance Distribution
    const budget = Math.max(20, Number(plan.dailyMinutesBudget) || 90);
    const dueReviewMinutes = PACING_MOD_ORDER.reduce((a, m) => a + modDraft[m].layer1Minutes, 0);
    const vocabNewMinutes = PACING_MOD_ORDER.reduce((a, m) => a + modDraft[m].layer2Minutes, 0);
    const rawVocabMinutes = dueReviewMinutes + vocabNewMinutes;
    const residualMinutes = Math.max(0, budget - rawVocabMinutes);
    // Clamp Layer-3 floor to dailyMinutesBudget so low-budget plans (e.g. 40m Sprint) never falsely overload at 0 vocab!
    const effectiveExamFloor = phaseId === 'sprint'
      ? Math.min(phaseExamFloor, budget)
      : Math.min(phaseExamFloor, Math.max(10, Math.round(budget * 0.4)));
    const totalLayer3Minutes = Math.max(residualMinutes, effectiveExamFloor);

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
      else if (roadmap.inSprint) stageLabel = `冲刺模考 · ${md.activeTier}`;
      else if (md.activeStageConquered) stageLabel = `已通关 · ${md.activeTier}`;
      else if (md.isScopeExtendedTier) stageLabel = `单科拓展 · ${md.activeTier}`;
      else stageLabel = `阶段 ${md.stageIdx} · 攻克 ${md.activeTier}`;

      // Pace label (Resolves #8 Pass-2 paradox, #4 slip label, #5 conquered, #10 sprint, A1 ahead-covered!)
      let paceLabel = '';
      if (md.paceStatus === 'done') {
        paceLabel = `✓ ${md.activeTier} 本阶段已通关`;
      } else if (md.isPass2Consolidation) {
        if (md.paceStatus === 'behind') {
          paceLabel = `🔁 L1 错词清零期 · 待巩固 ${md.l1InStage} 词（还需 ${md.needNonWeakToUnlock} 词达 85% 解锁下一阶段）`;
        } else {
          paceLabel = `🔁 L1 巩固回炉中（已触达 100% · 待清零 ${md.l1InStage} 词，达 85% 自动晋级）`;
        }
      } else if (md.paceStatus === 'sprint_focus') {
        paceLabel = md.sprintArchivedStretch
          ? `🏁 冲刺期已暂存 ${md.activeTier} 拓展词（${md.unseenInStage} 词）· 聚焦错词清零与模考`
          : '🏁 冲刺模考期 · 专注错词清零与全真计时';
      } else if (md.paceStatus === 'sprint_t1_choice') {
        paceLabel = md.unseenInStage > 0
          ? `🏁 冲刺期：T1 尚余 ${md.unseenInStage} 个核心词未触达（可缩减冲刺期补完，或专注错词与模考）`
          : `🏁 冲刺期：T1 有 ${md.l1InStage} 个生疏词待清零`;
      } else if (md.isAheadCovered) {
        paceLabel = md.isManualOverride || md.stageIdx <= roadmap.calendarStageIdx
          ? `✓ 超前已覆盖（超前 +${Math.max(1, Math.abs(md.deltaWords))} 词 · 今日免强制新词）`
          : `✓ 超前已覆盖 · 已提前晋级 ${md.activeTier}（今日免强制新词）`;
      } else if (md.todayCompleted) {
        paceLabel = '✓ 今日节奏已达标';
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
          ? `计划应达 ${fmtP(md.expectedPartIdx)} · 当前 ${fmtP(md.activePartIdx)} · 差 ${gapWords} 词${slipTxt}`
          : `落后约 ${gapWords} 词${slipTxt}`;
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
        isSprint: roadmap.inSprint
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
        isAheadWaived: md.isAheadWaived,
        isAheadCovered: md.isAheadCovered,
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
        stageEndShort: md.stageEndShort,
        stageDaysLeft: md.stageDaysLeft,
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
        dueAtStartOfDay: md.dueAtStartOfDay,
        dailyTargetWords,
        newTouchedToday: md.newTouchedToday,
        reviewedToday: md.reviewedToday,
        examDoneToday: md.examDoneToday,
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
      totalWeightedCost += cnt * (MOD_ITEM_MIN_COST[m] || 0.55);
      totalModItems += cnt;
    });
    const avgItemMin = totalModItems > 0 ? (totalWeightedCost / totalModItems) : 0.55;
    const steadyReviewWave = dueReviewCount + Math.round(dailyNewQuota * 1.4);
    const srsWaveMinutes = Math.round(steadyReviewWave * avgItemMin * 0.62);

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
    if (dailyNewQuota === 0 && dueReviewCount === 0 && !aheadWaivedMods.length && !conqueredEarlyMods.length) {
      sprintColdStartInjected = true;
      sprintColdStartTasks = [
        { label: '🎧 听力高频 60 词盲拼抽测（20 词）', mod: 'listening', action: 'train' },
        { label: '📖 阅读 CD-IELTS 计时连刷 / 语境识词', mod: 'reading', action: 'exam' },
        { label: '✍️ 写作 Task 2 限时实战 + 搭配手敲', mod: 'writing', action: 'exam' },
        { label: '🗣️ 口语 Part 2 1:00→2:00 连贯模考', mod: 'speaking', action: 'exam' }
      ];
    }

    // 10. Overload Escape Valve (Fixes #4: detects both time overload AND structural capacity shortfall!)
    const anyStructuralSlip = PACING_MOD_ORDER.some(m => checkpoints[m].exceedsSprintCapacity);
    const isOverloaded = estimatedMinutes > budget || (roadmap.hasSchedule && !roadmap.inSprint && anyStructuralSlip);
    const overloadRecommendations = [];
    const escapeActions = [];
    if (isOverloaded) {
      const shrinkMap = { ALL: 'T1-T3', 'T1-T3': 'T1+T2', 'T1+T2': 'T1' };
      if (shrinkMap[plan.vocabScope]) {
        const nextSc = shrinkMap[plan.vocabScope];
        overloadRecommendations.push(`将全局词库范围收缩为「${nextSc}」，优先稳吃高频核心词`);
        escapeActions.push({ id: 'shrink-scope', value: nextSc, label: `📉 词库收束至 ${nextSc}` });
      }
      const suggestedBudget = Math.min(480, Math.max(budget + 15, Math.ceil(estimatedMinutes / 10) * 10));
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

    // 11. Fixed Rolling 7-Day Forecast (Fixes #9: scales by studyDaysPerWeek/7, aligns Day-1 & avoids artificial floor!)
    const dailyLog = d.dailyLog || {};
    const rawVocabTarget = dailyNewQuota + Math.min(dueReviewCount, 40);
    const totalDailyItemsTarget = rawVocabTarget > 0
      ? rawVocabTarget
      : (sprintColdStartInjected ? 15 : Math.max(1, pendingNotes > 0 ? 2 : 1));

    let earliestLogIso = '';
    Object.keys(dailyLog).forEach(iso => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && dailyLog[iso] && Number(dailyLog[iso].done) > 0) {
        if (!earliestLogIso || iso < earliestLogIso) earliestLogIso = iso;
      }
    });

    let daysSinceOrigin = 0;
    if (roadmap.hasSchedule && roadmap.planStartDate && roadmap.planStartDate <= today) {
      daysSinceOrigin = Math.max(0, daysBetweenIso(roadmap.planStartDate, today));
    } else if (earliestLogIso && earliestLogIso <= today) {
      daysSinceOrigin = Math.max(0, daysBetweenIso(earliestLogIso, today));
    }
    const forecastWindowDays = Math.min(7, Math.max(1, daysSinceOrigin + 1));

    let lastWindowDone = 0;
    let lastWindowMinutes = 0;
    let last7ExamDone = 0;
    let last7NoteDone = 0;
    let last7VocabDone = 0;
    let activeDays7 = 0;
    for (let i = 0; i < forecastWindowDays; i++) {
      const iso = addDaysIso(today, -i);
      const rec = dailyLog[iso];
      if (rec && Number(rec.done) > 0) {
        lastWindowDone += Number(rec.done) || 0;
        lastWindowMinutes += Number(rec.minutes) || 0;
        last7ExamDone += Number(rec.examDone) || 0;
        last7NoteDone += Number(rec.notesReviewed) || 0;
        last7VocabDone += Number(rec.vocabDone) || 0;
        activeDays7++;
      }
    }
    const rollingDailyAvg = Math.round((lastWindowDone / forecastWindowDays) * 10) / 10;
    const expectedStudyDaysInWindow = forecastWindowDays >= 7
      ? plan.studyDaysPerWeek
      : Math.max(1, Math.min(forecastWindowDays, Math.round(forecastWindowDays * studyRatio)));
    const expectedCalDailyAvg = (totalDailyItemsTarget * expectedStudyDaysInWindow) / forecastWindowDays;

    let forecastStatus = 'neutral';
    let forecastLabel = `刚开始记录（近 ${forecastWindowDays} 天暂无足够样本）`;
    if (lastWindowDone > 0) {
      const itemRatio = rollingDailyAvg / Math.max(0.5, expectedCalDailyAvg);
      const practicalDaysHit = (last7ExamDone + last7NoteDone) / Math.max(1, expectedStudyDaysInWindow);
      const minExpectedWindow = Math.max(1, budget * 0.6 * expectedStudyDaysInWindow);
      const minuteRatio = lastWindowMinutes / minExpectedWindow;
      const ratio = rawVocabTarget > 0
        ? Math.max(itemRatio, (last7ExamDone > 0 && minuteRatio >= 0.85) ? minuteRatio : 0)
        : Math.max(itemRatio, practicalDaysHit, minuteRatio);
      const windowTag = forecastWindowDays < 7 ? `近 ${forecastWindowDays} 天` : '近 7 天';
      if (ratio >= 1.12) {
        const aheadDays = Math.max(1, Math.round((ratio - 1) * forecastWindowDays));
        forecastStatus = 'ahead';
        forecastLabel = `节奏超前约 +${aheadDays} 天（${windowTag}日均 ${rollingDailyAvg} 项，活跃 ${activeDays7}/${expectedStudyDaysInWindow} 计划日）`;
      } else if (ratio >= 0.85) {
        forecastStatus = 'ontrack';
        forecastLabel = `节奏达标（${windowTag}日均 ${rollingDailyAvg} 项，活跃 ${activeDays7}/${expectedStudyDaysInWindow} 计划日）`;
      } else {
        const behindDays = Math.max(1, Math.round((1 - ratio) * forecastWindowDays));
        forecastStatus = 'behind';
        forecastLabel = `落后约 ${behindDays} 天（${windowTag}日均 ${rollingDailyAvg} 项 vs 折算目标 ${Math.round(expectedCalDailyAvg * 10) / 10} 项）`;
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
      daysLeft,
      phaseId,
      phaseLabel,
      phaseDesc,
      totalScopeItems,
      unseenCount,
      dueInScopeCount,
      dueOutOfScopeCount,
      dueReviewCount,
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
      streakDays: computeStreakDays(dailyLog),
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
    if (!planOpt) {
      _pacingSnapshotCache = snapshot;
      _pacingSnapshotCacheRev = curRev;
      _pacingSnapshotCacheToday = today;
      _pacingSnapshotCacheDataRef = d;
    }
    return snapshot;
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
        listening: '1:1 严格 1x 限播全套模考 + 错词回炉清零',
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
    } else if (stageCounts.foundation === 4 || (stageCounts.consolidation === 0 && stageCounts.sprint === 0)) {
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

    // Optional bidirectional score sync -> studyPlan.currentScores & immediate pacing rebalance
    const shouldSync = o.syncScores !== false && typeof rec.band === 'number' && !isNaN(rec.band) && singleMod;
    if (shouldSync) {
      const curPlan = getStudyPlan(typeof getMergedData === 'function' ? getMergedData() : null);
      const nextScores = { ...(curPlan.currentScores || {}), [singleMod]: rec.band };
      saveStudyPlan({ ...curPlan, currentScores: nextScores, _keepStartDate: true });
    } else if (typeof markDirty === 'function') {
      markDirty();
    }

    const freshData = typeof getMergedData === 'function' ? getMergedData() : null;
    const updatedPlan = getStudyPlan(freshData);
    const newSnapshot = computeAdaptivePacingSnapshot(freshData);
    const newStage = singleMod ? computeModuleCapabilityStage(freshData, singleMod, updatedPlan) : null;

    if (!o.silent && typeof renderAll === 'function' && (typeof currentModule === 'undefined' || currentModule !== 'mock')) {
      renderAll();
    }

    return {
      saved: true,
      record: rec,
      updatedPlan,
      newStage,
      newSnapshot
    };
  }

  function addMissedWordsToSrs(mod, words) {
    const m = PACING_MOD_ORDER.includes(mod) ? mod : 'listening';
    if (!Array.isArray(words) || !words.length) return 0;
    const merged = typeof getMergedData === 'function' ? getMergedData() : { srs: {} };
    if (localState.srs === null || typeof localState.srs !== 'object') localState.srs = {};
    const today = getTodayIso();
    const nowIso = getNowIso();
    const seen = new Set();
    let added = 0;

    words.forEach(rawW => {
      const w = String(rawW || '').trim();
      if (!w) return;
      const low = w.toLowerCase();
      if (seen.has(low)) return;
      seen.add(low);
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
        updatedAt: nowIso
      };
      if (typeof getWordMeaning === 'function' && !rec.m) {
        const hitM = getWordMeaning(m, rec.w, prev);
        if (hitM && (typeof packMeaningIndex === 'undefined' || !packMeaningIndex.has(key))) {
          rec.m = hitM;
        }
      }
      localState.srs[key] = rec;
      added++;
    });

    if (added > 0) {
      if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
      if (typeof markDirty === 'function') markDirty();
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

  // Expose Public Window Bridge for 10-cdielts-exam.js
  if (typeof window !== 'undefined') {
    window.__IELTS_STAGE_API__ = {
      getModuleStage: (mod, dataOpt) => computeModuleCapabilityStage(dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null), mod),
      getAllStages: (dataOpt) => computeAllCapabilityStages(dataOpt || (typeof getMergedData === 'function' ? getMergedData() : null)),
      setModuleStage: (mod, stageVal, opts) => setModuleCapabilityStage(mod, stageVal, opts),
      getMockHistory: (dataOpt) => getMockHistoryList(dataOpt),
      getMockSuggestion: (snapshotOpt, dataOpt) => computeMockScheduleSuggestion(snapshotOpt, dataOpt),
      applyMockScoreToStudyPlan: (attemptRecord, opts) => applyMockScoreToStudyPlan(attemptRecord, opts),
      addMissedWordsToSrs: (mod, words) => addMissedWordsToSrs(mod, words),
      getWritingTopicHints: (topicTags) => getWritingTopicHints(topicTags),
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
