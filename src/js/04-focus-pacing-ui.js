  // =========================================================================
  // Focus Dashboard (🎯 今日学习) + Reverse Pacing UI + Study Plan Modal
  // =========================================================================
  function renderTodayProgressBar(data, showGoalControls, kbdTips, pacingOpt) {
    const st = data.todayStats;
    const isOff = Boolean(pacingOpt && pacingOpt.isOffDay);
    const isLight = Boolean(pacingOpt && pacingOpt.isLightDay);
    const lightGoal = isLight
      ? Object.values((pacingOpt && pacingOpt.checkpoints) || {}).reduce((sum, cp) => sum + (Number(cp && cp.dueAtStartOfDay) || 0), 0)
      : 0;
    const effGoal = isOff ? 0 : (isLight ? lightGoal : Math.max(1, Number(st.goal) || 25));
    const pct = isOff
      ? (st.done > 0 ? 100 : 0)
      : (effGoal > 0 ? Math.min(100, Math.round((st.done / effGoal) * 100)) : 100);
    const acc = st.done > 0 ? Math.round((st.correct / st.done) * 100) : 0;
    const goalHtml = (showGoalControls && !isOff && !isLight) ? `
      <span class="goal-pills" title="自定义今日训练目标">
        <span class="focus-inline-meta">目标：</span>
        ${[15, 25, 40, 60].map(g => `<button type="button" class="goal-chip ${st.goal === g ? 'active' : ''}" data-set-goal="${g}">${g}</button>`).join('')}
      </span>
    ` : (isOff
      ? `<span class="focus-inline-meta">🛌 今日休整日（0 强制目标）</span>`
      : (isLight ? `<span class="focus-inline-meta">🌿 极简保底日${lightGoal > 0 ? `（保底目标 ${lightGoal} 词）` : '（0 急需复习）'}</span>` : ''));
    const kbdHtml = kbdTips ? `<div class="kbd-strip">${kbdTips}</div>` : '';
    const doneMetricHtml = isOff
      ? `<span>休整日已选练 <strong>${st.done}</strong> 次</span>`
      : (isLight
        ? (lightGoal > 0
          ? `<span>保底已练 <strong>${st.done} / ${lightGoal}</strong> (${pct}%)</span>`
          : `<span>保底已清零${st.done > 0 ? `（额外练 ${st.done} 次）` : ''} ✓</span>`)
        : `<span>已完成 <strong>${st.done} / ${st.goal}</strong> (${pct}%)</span>`);

    return `
      <div class="today-bar">
        <div class="today-bar-top">
          <div class="today-bar-title">
            <span>今日训练进度</span>
            <span class="focus-inline-meta is-date">${escapeHtml(st.date)}</span>
            ${goalHtml}
          </div>
          <div class="today-metrics">
            ${doneMetricHtml}
            <span>正确率 <strong>${st.done > 0 ? acc + '%' : '—'}</strong>${st.done > 0 ? ` (${st.correct}/${st.done})` : ''}</span>
          </div>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${kbdHtml}
      </div>
    `;
  }

  function buildModuleStageSummaryText(checkpoints) {
    const order = ['listening', 'reading', 'writing', 'speaking'];
    const shortCn = { listening: '听', reading: '读', writing: '写', speaking: '说' };
    const fullCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
    const byTier = {};
    order.forEach(m => {
      const cp = checkpoints[m];
      if (!cp) return;
      const t = cp.activeTier || 'T1';
      if (!byTier[t]) byTier[t] = [];
      byTier[t].push(m);
    });
    const tiers = Object.keys(byTier).sort((a, b) => b.localeCompare(a));
    if (tiers.length === 1) {
      return `四科均在 ${tiers[0]}`;
    }
    const parts = tiers.map((t, idx) => {
      const mods = byTier[t];
      const names = mods.length === 1 ? fullCn[mods[0]] : mods.map(m => shortCn[m]).join('/');
      return idx === 0 ? `${names}已进 ${t}` : `${names}在 ${t}`;
    });
    return parts.join(' · ');
  }

  function renderSequentialRoadmapHtml(p) {
    const rm = p.roadmap;
    const cps = p.checkpoints || {};
    if (!rm || !Array.isArray(rm.nodes)) return '';

    const modMeta = {
      listening: { icon: '🎧', short: '听', name: '听力' },
      reading: { icon: '📖', short: '读', name: '阅读' },
      writing: { icon: '✍️', short: '写', name: '写作' },
      speaking: { icon: '🗣️', short: '说', name: '口语' }
    };
    const modOrder = ['listening', 'reading', 'writing', 'speaking'];
    const summaryText = buildModuleStageSummaryText(cps);

    // Aggregate pace pill across 4 modules
    const statuses = modOrder.map(m => cps[m] && cps[m].paceStatus).filter(Boolean);
    let aggCls = 'is-ontrack';
    let aggText = '📍 节奏吻合';
    if (!rm.hasSchedule) {
      aggCls = 'is-unset';
      aggText = '⏳ 设考期解锁排期';
    } else if (p.isOffDay) {
      aggCls = 'is-rest';
      aggText = '🛌 今日休整中 · 连击护航';
    } else if (p.isLightDay) {
      aggCls = 'is-ahead';
      aggText = '🌿 极简保底日 · 仅清急需复习';
    } else if (statuses.every(s => s === 'done')) {
      aggCls = 'is-done';
      aggText = '✓ 词库全阶段通关';
    } else if (rm.inSprint) {
      aggCls = statuses.some(s => s === 'sprint_t1_choice') ? 'is-behind' : 'is-ahead';
      aggText = statuses.some(s => s === 'sprint_t1_choice') ? '🏁 冲刺期 · T1 收尾可选' : '🏁 冲刺全真模考中';
    } else if (statuses.some(s => s === 'behind')) {
      aggCls = 'is-behind';
      aggText = '🧭 优先推进核心科';
    } else if (statuses.some(s => s === 'ahead')) {
      aggCls = 'is-ahead';
      aggText = '🚀 进度超前 · 已均衡补短板';
    }

    const livePillsHtml = modOrder.map(m => {
      const cp = cps[m];
      if (!cp) return '';
      const mm = modMeta[m];
      // Fix #7: Never paint a lagging module green (e.g. T2 during T3/Sprint)!
      const isStageAhead = Boolean(
        cp.paceStatus !== 'behind' &&
        cp.paceStatus !== 'sprint_t1_choice' &&
        !cp.isManualOverride &&
        !cp.isScopeExtendedTier &&
        cp.stageIdx > 0 &&
        rm.hasSchedule &&
        !rm.inSprint &&
        cp.stageIdx > rm.calendarStageIdx
      );
      const cls = cp.paceStatus === 'done'
        ? 'is-done'
        : ((cp.paceStatus === 'behind' || cp.paceStatus === 'sprint_t1_choice')
          ? 'is-behind'
          : ((cp.paceStatus === 'ahead' || isStageAhead) ? 'is-ahead' : ''));
      const tag = cp.isManualOverride
        ? `${cp.activeTier}⚙`
        : (isStageAhead ? `${cp.activeTier}↑` : cp.activeTier);
      return `<span class="rm-mod-pill ${cls}" title="${escapeHtml(mm.name)}：${escapeHtml(cp.stageLabel)} · ${escapeHtml(cp.paceLabel)}">${mm.icon} ${mm.short} ${escapeHtml(tag)}</span>`;
    }).join('');

    const nodesHtml = rm.nodes.map((node, idx) => {
      const isActive = node.status === 'active';
      const isDone = node.status === 'done';
      const isSprint = Boolean(node.isSprint);
      const modsHere = isSprint
        ? (rm.inSprint ? modOrder : [])
        : modOrder.filter(m => cps[m] && cps[m].activeTier === node.tier && !rm.inSprint);
      // Fix #7: A tier card containing an active ahead/extended module must NOT be dimmed as "待解锁"
      const hasEarlyMods = !isSprint && !isDone && !isActive && modsHere.length > 0;

      const nodeCls = [
        'roadmap-node',
        isActive ? 'is-active' : (isDone ? 'is-done' : (hasEarlyMods ? 'is-early-active' : 'is-upcoming')),
        isSprint ? 'is-sprint' : '',
        node.isExtendedTier ? 'is-extended' : '',
        node.isOverdue ? 'is-overdue' : ''
      ].filter(Boolean).join(' ');

      const badgeHtml = isActive
        ? `<span class="rm-state-badge is-active">📍 当前节奏点</span>`
        : (isDone
          ? `<span class="rm-state-badge is-done">✓ 已通关</span>`
          : (hasEarlyMods
            ? `<span class="rm-state-badge is-early">${node.isExtendedTier ? '🚀 单科拓展中' : '🚀 提前开启'}</span>`
            : `<span class="rm-state-badge is-upcoming">${isSprint ? '冲刺阶段' : '待解锁'}</span>`));

      const modsHereHtml = modsHere.length ? `
        <div class="rm-node-mods">
          ${modsHere.map(m => {
            const cp = cps[m];
            const partTxt = (cp && cp.activePartLabel) ? ` ${cp.activePartLabel}` : '';
            return `<span class="rm-here-chip" title="${escapeHtml(modMeta[m].name)}当前进度">${modMeta[m].icon} ${modMeta[m].short}${escapeHtml(partTxt)}</span>`;
          }).join('')}
        </div>
      ` : '';

      const subInfo = isSprint
        ? `<div class="rm-node-meta">全真模考连刷 · 错词回炉收口${rm.hasSchedule ? `（考前 ${node.days} 天）` : ''}</div>`
        : `<div class="rm-node-meta">${node.totalItems ? `已触达 ${node.touchedItems}/${node.totalItems} 词 · 摆脱生疏 ${node.nonWeakPct}%` : `${escapeHtml(node.subtitle)}（导入词库后自动追踪）`}</div>`;

      const pctWidth = isDone ? 100 : Math.min(100, Math.max(0, node.pct || 0));
      const arrowHtml = idx < rm.nodes.length - 1 ? `<div class="roadmap-arrow" aria-hidden="true">→</div>` : '';
      const nodeNoNewDays = Number(node.noNewDays !== undefined ? node.noNewDays : node.offDays) || 0;
      const nodeLightDays = Number(node.lightDays) || 0;
      const nodeOffOnly = Number(node.offDays) || 0;
      const nodeDaysLabel = nodeNoNewDays > 0
        ? (nodeLightDays > 0 && nodeOffOnly > 0
          ? `有效 ${node.effectiveDays}天（含休/保底 ${nodeNoNewDays}天）`
          : (nodeLightDays > 0 && nodeOffOnly === 0
            ? `有效 ${node.effectiveDays}天（含保底 ${nodeLightDays}天）`
            : `有效 ${node.effectiveDays}天（含休 ${nodeNoNewDays}天）`))
        : `${node.days}天`;

      return `
        <div class="${nodeCls}" data-rm-tier="${escapeHtml(node.tier)}">
          <div class="rm-node-top">
            <span class="rm-node-title">${node.dot} ${escapeHtml(node.label)}</span>
            ${badgeHtml}
          </div>
          <div class="rm-node-dates">${escapeHtml(node.dateRangeLabel)}${rm.hasSchedule && node.days > 0 ? ` · ${nodeDaysLabel}` : ''}</div>
          <div class="rm-progress-track"><div class="rm-progress-fill" style="width:${pctWidth}%"></div></div>
          ${subInfo}
          ${modsHereHtml}
        </div>
        ${arrowHtml}
      `;
    }).join('');

    return `
      <div class="roadmap-box" id="pacing-roadmap-box">
        <div class="roadmap-head">
          <div class="roadmap-head-left">
            <strong class="roadmap-title">🗺️ 序贯阶段路线图（${escapeHtml(rm.pathLabel)}）</strong>
            <span class="rm-agg-pill ${aggCls}">${escapeHtml(aggText)}</span>
          </div>
          <div class="roadmap-head-right">
            <span class="rm-live-summary">${escapeHtml(summaryText)}</span>
            <div class="rm-mod-pills">${livePillsHtml}</div>
          </div>
        </div>
        <div class="roadmap-track">${nodesHtml}</div>
      </div>
    `;
  }

  function hasCdIeltsRealExamAvailable(data) {
    const isPersonal = Boolean(data && data.meta && data.meta.profile === 'personal');
    const hasEngine = Boolean(
      typeof openCdIeltsExam === 'function' ||
      (typeof openCdIeltsExamHall === 'function' && typeof window !== 'undefined' && (
        typeof window.renderCdIeltsExamHall === 'function' ||
        (window.__CD_IELTS_ENGINE__ && typeof window.__CD_IELTS_ENGINE__.renderCdIeltsExamHall === 'function')
      ))
    );
    return isPersonal || hasEngine;
  }

  function openFocusRealExamEntry(mod, opts) {
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const mode = (opts && opts.mode) || 'exam';
    if (typeof openCdIeltsExam === 'function') {
      openCdIeltsExam({ module: targetMod, mode });
      return true;
    }
    if (typeof openCdIeltsExamHall === 'function' && hasCdIeltsRealExamAvailable(typeof getMergedData === 'function' ? getMergedData() : null)) {
      openCdIeltsExamHall({ module: targetMod, mode });
      return true;
    }
    if (typeof openExamSession === 'function') {
      openExamSession(targetMod, 'bundle');
      return true;
    }
    return false;
  }

  function renderDailyChecklistHtml(p, data) {
    const cps = p.checkpoints || {};
    const hasRealExam = hasCdIeltsRealExamAvailable(data);
    const orderedMods = Array.isArray(p.checklistOrder) && p.checklistOrder.length
      ? p.checklistOrder
      : (p.hasRealScores ? p.priorityOrder : ['listening', 'reading', 'writing', 'speaking']);
    const modMeta = {
      listening: { icon: '🎧', name: '听力', shortDrill: '盲拼纠错 + 精听填空' },
      reading: { icon: '📖', name: '阅读', shortDrill: '语境识词 + 分屏精析' },
      writing: { icon: '✍️', name: '写作', shortDrill: '高分搭配 + 限时机考' },
      speaking: { icon: '🗣️', name: '口语', shortDrill: '词块脱口 + 计时开口' }
    };

    let completedCount = 0;
    let aheadCoveredCount = 0;
    const rowsHtml = orderedMods.map(m => {
      const cp = cps[m];
      if (!cp) return '';
      if (cp.todayCompleted) completedCount++;
      else if (cp.isAheadCovered || (cp.activeStageConquered && cp.dueMod === 0)) aheadCoveredCount++;

      const mm = modMeta[m];
      const stageTag = cp.isManualOverride
        ? `手动 (${cp.activeTier})`
        : (cp.isScopeExtendedTier
          ? `拓展 (${cp.activeTier})`
          : (cp.stageIdx > 0 ? `阶段 ${cp.stageIdx} (${cp.activeTier})` : cp.activeTier));

      // Part progress text (never show paradoxical "计划应达 Part 09 / 当前 Part 01" during Pass-2 L1 consolidation!)
      let partProgressStr = '按专项实战推进';
      if (cp.isPass2Consolidation) {
        partProgressStr = `🔁 L1 巩固回炉 · 余 ${cp.l1InStage} 生疏词（摆脱生疏 ${cp.nonWeakPct}% / 目标 85%）`;
      } else if (cp.totalStageParts > 0) {
        partProgressStr = (cp.hasExamDate && !cp.isScopeExtendedTier)
          ? `计划应达 Part ${String(cp.expectedPartIdx).padStart(2, '0')} / 当前 ${cp.activePartLabel || ('Part ' + String(cp.activePartIdx).padStart(2, '0'))}`
          : `当前 ${cp.activePartLabel || ('Part ' + String(cp.activePartIdx).padStart(2, '0'))} / 共 ${cp.totalStageParts} 组`;
      }

      const paceBadgeCls = (cp.todayCompleted || cp.paceStatus === 'done')
        ? 'is-done'
        : ((cp.paceStatus === 'rest' || cp.paceStatus === 'light')
          ? 'is-ahead-covered'
          : (cp.isAheadCovered
            ? 'is-ahead-covered'
            : ((cp.paceStatus === 'behind' || cp.paceStatus === 'sprint_t1_choice')
              ? 'is-behind'
              : (cp.paceStatus === 'ahead' ? 'is-ahead' : ''))));

      const calStageIdx = p.roadmap ? p.roadmap.calendarStageIdx : 1;
      const isSpeakingMod = m === 'speaking';
      const spExamCnt = Math.max(0, Number(cp.examDoneToday) || 0);
      const spOralSentCnt = Math.max(0, Number(cp.oralSentenceToday) || 0);
      const spOralWordCnt = Math.max(
        0,
        cp.oralWordToday !== undefined
          ? (Number(cp.oralWordToday) || 0)
          : Math.max(0, (Number(cp.oralShadowToday) || 0) - spOralSentCnt)
      );
      const spOralMet = Boolean(isSpeakingMod && cp.speakingOralGoalMet);
      const spVocabMet = Boolean(isSpeakingMod && (
        cp.speakingVocabMet !== undefined
          ? cp.speakingVocabMet
          : (cp.dueMod === 0 && (cp.mandatoryNew === 0 || cp.newTouchedToday >= cp.mandatoryNew || cp.unseenInStage === 0 || cp.activeStageConquered))
      ));
      const hasSpeakingOral = Boolean(isSpeakingMod && (spOralMet || spExamCnt > 0 || spOralSentCnt > 0 || spOralWordCnt > 0));
      let clPaceNote = '';
      if (cp.paceStatus === 'done') {
        clPaceNote = `✓ ${cp.activeTier} 本阶段已通关`;
      } else if (p.isOffDay) {
        clPaceNote = cp.dueMod > 0 ? `🛌 今日休整 · 复习可选（待复 ${cp.dueMod} 词）` : '🛌 今日休整 · 安心休息';
      } else if (p.isLightDay) {
        clPaceNote = cp.dueMod > 0 ? `🌿 极简保底 · 仅复急需 ${cp.dueMod} 词` : '🌿 极简保底已清零 ✓';
      } else if (isSpeakingMod && cp.todayCompleted) {
        clPaceNote = spExamCnt >= 1
          ? `✓ 双轨已达标（实战 ${spExamCnt} 题${spOralSentCnt > 0 ? ` · 整句 ${spOralSentCnt} 句` : ''}）`
          : `✓ 双轨已达标（整句跟读 ${spOralSentCnt} 句）`;
      } else if (isSpeakingMod && spVocabMet && !spOralMet && !cp.isAheadCovered) {
        clPaceNote = `词库已达标 · 差实战 1 题或整句跟读 ${Math.max(1, 5 - spOralSentCnt)} 句`;
      } else if (isSpeakingMod && spOralMet && !spVocabMet) {
        const spNeedNew = Math.max(0, (Number(cp.mandatoryNew) || 0) - (Number(cp.newTouchedToday) || 0));
        if (cp.dueMod > 0 && spNeedNew > 0 && cp.unseenInStage > 0) {
          clPaceNote = `开口已达标 · 词库尚差新词 ${spNeedNew} + 复 ${cp.dueMod}`;
        } else if (cp.dueMod > 0) {
          clPaceNote = `开口已达标 · 仅差 ${cp.dueMod} 词到期复习即完成本科`;
        } else if (spNeedNew > 0 && cp.unseenInStage > 0) {
          clPaceNote = `开口已达标 · 词库尚差新词 ${spNeedNew} 词`;
        } else {
          clPaceNote = '开口已达标 · 词库待收尾';
        }
      } else if (cp.isPass2Consolidation) {
        clPaceNote = `还需 ${cp.needNonWeakToUnlock} 词脱离 L1 即可自动晋级`;
      } else if (cp.paceStatus === 'sprint_focus') {
        clPaceNote = cp.sprintArchivedStretch
          ? `冲刺期已暂存 ${cp.activeTier} 拓展词 · 专注错词与模考`
          : '冲刺模考聚焦中';
      } else if (cp.paceStatus === 'sprint_t1_choice') {
        clPaceNote = cp.unseenInStage > 0 ? `T1 余 ${cp.unseenInStage} 词未触达（可在上方选策略）` : `T1 余 ${cp.l1InStage} 词待巩固`;
      } else if (cp.isAheadCovered) {
        clPaceNote = cp.rebalanceMode === 'donate'
          ? '已达标且词库超前 · 释放时长支援短板'
          : '词库超前免新词 · 释放时长转向模考/精析';
      } else if (cp.todayCompleted) {
        clPaceNote = '✓ 今日节奏已达标';
      } else if (cp.mandatoryNew > 0 && cp.newTouchedToday >= cp.mandatoryNew && cp.dueMod > 0) {
        clPaceNote = `新词已达标 · 仅差 ${cp.dueMod} 词到期温习即完成本科`;
      } else if (cp.isAheadWaived && cp.dueMod > 0) {
        clPaceNote = `新词已超前豁免 · 完成 ${cp.dueMod} 词到期复习即可打卡`;
      } else if (!cp.hasExamDate) {
        clPaceNote = cp.totalStageParts ? `已触达 ${cp.touchedPct}%` : '按建议稳步推进';
      } else if (!cp.isScopeExtendedTier && !cp.isManualOverride && cp.stageIdx > 0 && !cp.isSprint && cp.stageIdx > calStageIdx) {
        clPaceNote = `🚀 已提前晋级 ${cp.activeTier}`;
      } else if (cp.paceStatus === 'ahead') {
        clPaceNote = `超前 +${Math.abs(cp.deltaWords)} 词`;
      } else if (cp.paceStatus === 'behind') {
        clPaceNote = `距本段目标差 ${Math.max(1, Math.abs(cp.deltaWords))} 词`;
      } else {
        clPaceNote = cp.deltaWords < 0 ? `今日待学 ${Math.abs(cp.deltaWords)} 词` : '节奏吻合';
      }

      // Dual-Track Pills (A3 / V26.4 Strict Honest Dual-Track):
      // Track 1 = Vocab (New/Review or Ahead-Covered; NEVER masked by Speaking oral activity!)
      // Track 2 = Practical (Exam/Note, or for Speaking: Studio/Exam >=1 or Full-Sentence >=5; micro-echoes shown truthfully without green!)
      const bufCnt = Math.max(0, Number(cp.dueBufferedMod) || 0);
      const bufSuffix = bufCnt > 0 ? `（+${bufCnt} 缓冲）` : '';
      const newQuotaMetOrPoolEmpty = Boolean(cp.newTouchedToday >= cp.mandatoryNew || cp.unseenInStage === 0);
      let vocabPillText = '';
      let vocabPillCls = '';
      if (p.isOffDay) {
        vocabPillText = cp.dueMod > 0 ? `🛌 休整可选（待复 ${cp.dueMod}）` : '🛌 休整日 · 0 强制';
        vocabPillCls = 'is-ahead-covered';
      } else if (p.isLightDay) {
        vocabPillText = cp.dueAtStartOfDay > 0
          ? `${cp.dueMod === 0 ? '✓ ' : ''}🌿 保底复 ${cp.reviewedToday}/${cp.dueAtStartOfDay}${bufSuffix}`
          : `🌿 保底 0 急需${bufSuffix}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else if (cp.activeStageConquered && cp.dueMod === 0) {
        vocabPillText = `✓ ${cp.modScope} 已通关${bufSuffix}`;
        vocabPillCls = 'is-done';
      } else if (cp.isAheadCovered) {
        if (cp.reviewedToday > 0 && cp.dueAtStartOfDay > 0) {
          vocabPillText = `✓ 超前已覆盖 · 复 ${cp.reviewedToday}/${cp.dueAtStartOfDay}${bufSuffix}`;
          vocabPillCls = 'is-done';
        } else {
          vocabPillText = (cp.newTouchedToday > 0 ? `✓ 超前已覆盖 (+${cp.newTouchedToday})` : '✓ 超前已覆盖') + bufSuffix;
          vocabPillCls = 'is-ahead-covered';
        }
      } else if (cp.isAheadWaived && cp.dueAtStartOfDay > 0) {
        vocabPillText = `${cp.dueMod === 0 ? '✓ ' : ''}复习 ${cp.reviewedToday}/${cp.dueAtStartOfDay}${bufSuffix}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else if (cp.isPass2Consolidation) {
        vocabPillText = `${cp.dueMod === 0 ? '✓ ' : ''}L1 巩固 ${cp.reviewedToday}/${cp.dueAtStartOfDay}${bufSuffix}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else if (cp.mandatoryNew > 0 && cp.dueAtStartOfDay > 0) {
        const track1Done = Boolean(newQuotaMetOrPoolEmpty && cp.dueMod === 0);
        vocabPillText = `${track1Done ? '✓ ' : ''}词库 新 ${cp.newTouchedToday}/${cp.mandatoryNew} · 复 ${cp.reviewedToday}/${cp.dueAtStartOfDay}${bufSuffix}`;
        vocabPillCls = track1Done ? 'is-done' : '';
      } else if (cp.mandatoryNew > 0) {
        const track1Done = Boolean(newQuotaMetOrPoolEmpty && cp.dueMod === 0);
        vocabPillText = `${track1Done ? '✓ ' : ''}词库 新 ${cp.newTouchedToday}/${cp.mandatoryNew}${bufSuffix}`;
        vocabPillCls = track1Done ? 'is-done' : '';
      } else if (cp.dueAtStartOfDay > 0) {
        vocabPillText = `${cp.dueMod === 0 ? '✓ ' : ''}复习 ${cp.reviewedToday}/${cp.dueAtStartOfDay}${bufSuffix}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else {
        vocabPillText = bufCnt > 0 ? `词库 0 急需${bufSuffix}` : '词库已同步';
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      }

      let pracPillText = '';
      let pracPillCls = '';
      const isRelaxedDay = Boolean(p.isLightDay || p.isOffDay);
      if (isSpeakingMod) {
        if (spExamCnt >= 1) {
          const spExtra = [];
          if (spOralSentCnt > 0) spExtra.push(`整句 ${spOralSentCnt} 句`);
          if (spOralWordCnt > 0) spExtra.push(`词块跟读 ${spOralWordCnt} 次`);
          pracPillText = `✓ 实战 ${spExamCnt} 题${spExtra.length ? ` · ${spExtra.join(' · ')}` : ''}`;
          pracPillCls = 'is-done';
        } else if (spOralSentCnt >= 5) {
          pracPillText = `✓ 整句跟读 ${spOralSentCnt} 句${spOralWordCnt > 0 ? ` · 词块跟读 ${spOralWordCnt} 次` : ''}`;
          pracPillCls = 'is-done';
        } else if (isRelaxedDay) {
          if (spOralSentCnt > 0) {
            pracPillText = `整句跟读 ${spOralSentCnt} 句${spOralWordCnt > 0 ? ` · 词块跟读 ${spOralWordCnt} 次` : ''}`;
            pracPillCls = 'is-done';
          } else if (spOralWordCnt > 0) {
            pracPillText = `词块跟读 ${spOralWordCnt} 次`;
            pracPillCls = 'is-done';
          } else {
            pracPillText = '';
            pracPillCls = '';
          }
        } else {
          pracPillText = `实战 0 题${spOralSentCnt > 0 ? ` · 整句 ${spOralSentCnt}/5` : ''}${spOralWordCnt > 0 ? ` · 词块跟读 ${spOralWordCnt} 次` : ''}`;
          pracPillCls = '';
        }
      } else {
        const pracBits = [];
        if (cp.examDoneToday > 0) pracBits.push(`模考 ${cp.examDoneToday} 场`);
        if (cp.noteDoneToday > 0) pracBits.push(`精析 ${cp.noteDoneToday} 篇`);
        const hasPracToday = pracBits.length > 0;
        pracPillText = hasPracToday
          ? `✓ ${pracBits.join(' · ')}`
          : (isRelaxedDay ? '' : `实战 ${cp.layer3Minutes}m${cp.pendingNotesMod > 0 ? ` · 待精析 ${cp.pendingNotesMod}` : ''}`);
        pracPillCls = hasPracToday ? 'is-done' : '';
      }

      // Sub-line workload summary (never hides Speaking vocab workload behind word echoes!)
      let subWorkloadHtml = '';
      const bufNoteInline = bufCnt > 0
        ? ` <span class="focus-buf-note">（+${bufCnt} 缓冲）</span>`
        : '';
      const spOralCueHtml = hasSpeakingOral
        ? (isRelaxedDay
          ? (spExamCnt >= 1
            ? ` · 🎙️ 实战 <strong>${spExamCnt}</strong> 题${spOralWordCnt > 0 ? ` · 词块跟读 <strong>${spOralWordCnt}</strong> 次` : ''} ✓`
            : (spOralSentCnt > 0
              ? ` · 🎙️ 整句跟读 <strong>${spOralSentCnt}</strong> 句${spOralWordCnt > 0 ? ` · 词块跟读 <strong>${spOralWordCnt}</strong> 次` : ''} ✓`
              : ` · 🎙️ 词块跟读 <strong>${spOralWordCnt}</strong> 次`))
          : (spOralMet
            ? ` · 🎙️ ${spExamCnt >= 1 ? `实战 <strong>${spExamCnt}</strong> 题` : `整句跟读 <strong>${spOralSentCnt}</strong> 句`}${spOralWordCnt > 0 ? ` · 词块跟读 <strong>${spOralWordCnt}</strong> 次` : ''} ✓`
            : ` · 🎙️ 实战 <strong>0</strong> 题${spOralSentCnt > 0 ? ` · 整句 <strong>${spOralSentCnt}/5</strong>` : ''}${spOralWordCnt > 0 ? ` · 词块跟读 <strong>${spOralWordCnt}</strong> 次` : ''}（实战 1 题或整句 5 句达标）`))
        : '';
      if (cp.isAheadCovered) {
        const stretchTxt = cp.optionalStretchNew > 0 ? ` · <span class="cl-stretch-cue">可选加练 +${cp.optionalStretchNew} 词</span>` : '';
        const revDoneTxt = (cp.reviewedToday > 0 && cp.dueAtStartOfDay > 0) ? `SRS 复习 <strong>${cp.dueAtStartOfDay}</strong>${bufNoteInline} ✓ · ` : (bufCnt > 0 ? `L3+ 缓冲 ${bufCnt} 词 · ` : '');
        subWorkloadHtml = `<span>${revDoneTxt}新词 0m · 实战 <strong>${cp.layer3Minutes}m</strong>${stretchTxt}${spOralCueHtml}</span>`;
      } else if (cp.activeStageConquered && cp.dueMod === 0) {
        subWorkloadHtml = `<span>词汇 0 急需${bufNoteInline} · 实战 <strong>${cp.layer3Minutes}m</strong>${spOralCueHtml}</span>`;
      } else {
        const bits = [];
        if (cp.mandatoryNew > 0) bits.push(`新词 <strong>${cp.mandatoryNew}</strong> (${cp.layer2Minutes}m)`);
        if (cp.dueAtStartOfDay > 0) bits.push(`复 <strong>${cp.dueAtStartOfDay}</strong>${bufNoteInline} (${cp.layer1Minutes}m)`);
        else if (bufCnt > 0) bits.push(`<span class="focus-buf-note">L3+ 缓冲 ${bufCnt} 词</span>`);
        if (cp.layer3Minutes > 0) bits.push(`实战 <strong>${cp.layer3Minutes}m</strong>`);
        subWorkloadHtml = `<span>${bits.length ? bits.join(' · ') : escapeHtml(mm.shortDrill)}${spOralCueHtml}</span>`;
      }

      const slipBadgeHtml = cp.projectedSlipDays > 0
        ? `<span class="cl-slip-pill" title="按安全追赶上限（≤1.35×基线）测算的阶段顺延天数">预计顺延 +${cp.projectedSlipDays} 天</span>`
        : '';

      const expandBtnHtml = (cp.scopeConqueredEarly && cp.nextExpandScope)
        ? `<button type="button" class="btn btn-sm" data-expand-mod-scope="${m}" data-next-scope="${escapeHtml(cp.nextExpandScope)}" title="仅将本模块词库范围单独拓展至 ${escapeHtml(cp.nextExpandScope)}，其余科目保持原计划">➕ 拓展 ${escapeHtml(cp.nextExpandScope)}</button>`
        : '';

      const checkIcon = cp.todayCompleted
        ? '☑'
        : ((cp.isAheadCovered || (cp.activeStageConquered && cp.dueMod === 0)) ? '✦' : '☐');
      const checkAria = cp.todayCompleted
        ? '今日已完成'
        : (cp.isAheadCovered ? '超前已覆盖' : '待完成');
      const rowCls = [
        'checklist-row',
        cp.todayCompleted ? 'is-completed' : '',
        (!cp.todayCompleted && (cp.isAheadCovered || (cp.activeStageConquered && cp.dueMod === 0))) ? 'is-ahead-covered' : '',
        (!cp.todayCompleted && !cp.isAheadCovered && (cp.paceStatus === 'behind' || cp.paceStatus === 'sprint_t1_choice')) ? 'is-behind' : ''
      ].filter(Boolean).join(' ');
      const newAlreadyMet = cp.mandatoryNew === 0 || cp.newTouchedToday >= cp.mandatoryNew;
      const prioritizeDueCta = Boolean(cp.dueMod > 0 && (newAlreadyMet || cp.isPass2Consolidation));
      const dueSz = (typeof getModDueChunkMeta === 'function' && typeof trainerState !== 'undefined' && trainerState && trainerState[m])
        ? getModDueChunkMeta(m, trainerState[m]).chunkSize
        : 8;
      const smartMainBtnHtml = isSpeakingMod
        ? (isRelaxedDay
          ? `<button type="button" class="btn btn-primary btn-sm" ${cp.dueMod > 0 ? `data-cp-jump-due="speaking" title="进入口语听音快练急需复习队列（${cp.dueMod} 词）"` : `data-cp-jump-train="speaking" title="进入口语听音快练（Echo 音频词块跟读）"`}>🔊 听音快练${cp.dueMod > 0 ? ` (${cp.dueMod})` : ''}</button><button type="button" class="btn btn-sm" data-cp-jump-speaking-studio="1" title="可选：进入口语录音工作室（逐句跟读 · 个人发音诊所 · 16kHz 开口录音）">🎙️ 开口跟读</button>`
          : `<button type="button" class="btn btn-accent-soft btn-sm" data-cp-jump-speaking-studio="1" title="直达口语录音工作室（逐句跟读 · 个人发音诊所 · 16kHz 开口录音）">🎙️ 开口跟读</button><button type="button" class="btn btn-sm" ${prioritizeDueCta ? `data-cp-jump-due="speaking" title="进入口语听音快练急需复习队列（${cp.dueMod} 词）"` : `data-cp-jump-train="speaking" title="进入口语听音快练（Echo 音频词块跟读）"`}>🔊 听音快练${cp.dueMod > 0 ? ` (${cp.dueMod})` : ''}</button>`)
        : (prioritizeDueCta
          ? `<button type="button" class="btn btn-accent-soft btn-sm" data-cp-jump-due="${m}" title="直接进入本科急需复习队列（每块 ${dueSz} 词${bufCnt > 0 ? `；另有 ${bufCnt} 词 L3+ 温和缓冲不挤占预算` : ''}），完成后即可打卡">${bufCnt > 0 ? `🔁 复 ${cp.dueMod} 词` : `🔁 完成 ${cp.dueMod} 词复习`}</button>`
          : `<button type="button" class="btn btn-accent-soft btn-sm" data-cp-jump-train="${m}" title="${cp.dueMod > 0 ? `先完成 ${cp.dueMod} 词到期温习，再推进本组新词` : '直达本组专项训练'}">${cp.dueMod > 0 ? `▶ 复 ${cp.dueMod} + 训练` : (cp.activePartLabel ? '▶ 本组训练' : '▶ 专项训练')}</button>`);
      const examBtnHtml = `<button type="button" class="btn btn-sm cl-exam-btn" data-cp-jump-exam="${m}" title="${hasRealExam ? '进入 CD-IELTS 统一考场（支持剑雅真卷模考与个人笔记抽测）' : '进入 CD-IELTS 仿真考场'}">🖥️ 考场</button>`;
      const dualTrackTitle = p.isOffDay
        ? '今日休整日：0 强制任务，复习与实战均完全可选'
        : (p.isLightDay
          ? (isSpeakingMod
            ? '今日极简保底日：仅需完成急需词块复习即可达标，无强制实战开口要求'
            : '今日极简保底日：仅需完成急需复习即可达标，无强制新词或实战要求')
          : (isSpeakingMod
            ? '口语严格双轨：词库（新词达标且 0 待复习）与 实战开口（实战 ≥1 题或整句跟读 ≥5 句；词块微跟读单独计次不替代实战）需双双达标'
            : '双轨独立追踪：词库新学/复习 与 模考/精析实战互不混淆'));

      return `
        <div class="${rowCls}" data-checklist-mod="${m}">
          <div class="cl-check-icon" aria-label="${checkAria}" title="${checkAria}">${checkIcon}</div>
          <div class="cl-body">
            <div class="cl-line-top">
              <strong class="cl-mod-name">${mm.icon} ${mm.name}</strong>
              <span class="cl-stage-pill">${escapeHtml(stageTag)}</span>
              <span class="intensity-pill is-${cp.tierId}" title="L1 复习 ${cp.layer1Minutes}m + L2 新词 ${cp.layer2Minutes}m + L3 实战 ${cp.layer3Minutes}m">${cp.tierBadge} · ${cp.dailyMinutes}m</span>
              <span class="cl-part-meta">${escapeHtml(partProgressStr)}</span>
              ${slipBadgeHtml}
            </div>
            <div class="cl-line-sub">
              ${subWorkloadHtml}
              <span class="cl-pace-note ${paceBadgeCls}">${escapeHtml(clPaceNote)}</span>
            </div>
          </div>
          <div class="cl-right">
            <div class="cl-dual-tracks" title="${escapeHtml(dualTrackTitle)}">
              <span class="cl-counter cl-track-pill ${vocabPillCls}">${escapeHtml(vocabPillText)}</span>
              ${pracPillText ? `<span class="cl-counter cl-track-pill is-practical ${pracPillCls}">${escapeHtml(pracPillText)}</span>` : ''}
            </div>
            <div class="cl-actions">
              ${expandBtnHtml}
              ${smartMainBtnHtml}
              ${examBtnHtml}
            </div>
          </div>
        </div>
      `;
    }).join('');

    const summaryText = p.isOffDay
      ? (completedCount > 0 ? `🛌 今日休整 · 已选学 ${completedCount} / 4 科` : '🛌 今日休整 · 0 强制任务')
      : `${completedCount} / 4 科今日完成${aheadCoveredCount > 0 ? ` · ${aheadCoveredCount} 科超前已覆盖` : ''}`;
    const allCoveredOrDone = p.isOffDay || (completedCount + aheadCoveredCount) === 4;

    return `
      <div class="daily-checklist-box" id="daily-checklist-box">
        <div class="cl-head">
          <div>
            <strong class="cl-title">📋 今日节奏打卡清单</strong>
            <span class="cl-sub">优先推进科目置顶 · 词库与模考/精析/开口实战严格双轨独立记录，超前科目自动均衡补短板</span>
          </div>
          <span class="cl-done-summary ${allCoveredOrDone ? 'is-all-done' : ''}">${escapeHtml(summaryText)}</span>
        </div>
        <div class="cl-list">${rowsHtml}</div>
      </div>
    `;
  }

  let sprintT1BannerDismissedExamDate = '';

  function renderPacingSection(data, precomputedPacing) {
    const p = precomputedPacing || computePacingMetrics(data);
    const plan = p.plan;
    const countdownLabel = p.daysLeft === null
      ? '尚未设定考试日期'
      : (p.daysLeft > 0 ? `距考试还剩 ${p.daysLeft} 天（${plan.examDate}）` : (p.daysLeft === 0 ? '今天开考！稳住心态，发挥最佳状态' : `原定考期 ${plan.examDate} 已过`));
    const phaseCls = p.phaseId === 'sprint' ? 'p-sprint' : (p.phaseId === 'intensive' ? 'p-intensive' : '');

    const todayBudgetMin = p.isOffDay ? 0 : (p.todayBudgetMinutes || plan.dailyMinutesBudget || 90);
    const wdMin = p.weekdayMinutes || plan.weekdayMinutes || 90;
    const weMin = p.weekendMinutes || plan.weekendMinutes || 150;
    const sh = p.scheduleHealth || (typeof computeScheduleHealth === 'function' ? computeScheduleHealth(plan, data) : null);
    const healthLevel = (sh && sh.healthLevel) || 'ok';
    const healthBadge = (sh && sh.healthBadge) || '🟢 负荷健康';
    const mockWkHours = sh && sh.buckets ? (sh.buckets.mockMin / 60).toFixed(1) : '0.0';
    const futOffTip = Number(p.futureOffDaysBeforeSprint !== undefined ? p.futureOffDaysBeforeSprint : (sh && sh.futureOffDaysBeforeSprint)) || 0;
    const futLightTip = Number(p.futureLightDaysBeforeSprint !== undefined ? p.futureLightDaysBeforeSprint : (sh && sh.futureLightDaysBeforeSprint)) || 0;
    const futNoNewTip = Number(p.futureNoNewDaysBeforeSprint !== undefined ? p.futureNoNewDaysBeforeSprint : (sh && sh.futureNoNewDaysBeforeSprint)) || (futOffTip + futLightTip);
    const offDaysTooltipTail = futNoNewTip > 0
      ? (futOffTip > 0 && futLightTip > 0
        ? ` · 已扣考前 ${futNoNewTip} 天无新词日（休整 ${futOffTip} + 保底 ${futLightTip}）`
        : (futOffTip > 0 ? ` · 已扣考前 ${futOffTip} 天休整` : ` · 已扣考前 ${futLightTip} 天保底`))
      : '';
    const healthTooltip = sh
      ? `工作日 ${wdMin}m / 周末 ${weMin}m${offDaysTooltipTail} · 每周真题+复盘 ${mockWkHours}h · 非冲刺期承载 ~${sh.realisticCapacity} 词（当前剩 ${sh.selectedRemaining} 词）`
      : `工作日 ${wdMin}m / 周末 ${weMin}m${offDaysTooltipTail}`;
    const dayTypeIsWe = p.dayType === 'weekend';
    const dayTypePillCls = p.isOffDay
      ? 'is-off'
      : (p.isLightDay ? 'is-light' : (dayTypeIsWe ? 'is-weekend' : 'is-weekday'));
    const dayTypePillText = p.isOffDay
      ? '🛌 今日休整日'
      : (p.isLightDay
        ? '🌿 极简保底日'
        : (dayTypeIsWe ? (p.weekendNewPace === 'uniform' ? '⚡ 周末均速推进日' : '🖥️ 周末真题复盘日') : '📅 工作日推进日'));

    const overloadHtml = p.isOverloaded ? `
      <div class="overload-box" id="overload-escape-box">
        <strong>🧭 今日节奏偏紧 · 建议轻度减负：</strong>三层测算今日需约 <strong>${p.estimatedMinutes} 分钟</strong>（L1 复习 ${p.dueReviewMinutes}m + L2 新词 ${p.vocabNewMinutes}m + L3 实战 ${p.examDrillMinutes}m，今日预算 ${todayBudgetMin}m）${p.checkpoints && Object.values(p.checkpoints).some(c => c.exceedsSprintCapacity) ? '，且当前词库量略高于考前有效学习容量' : ''}。可按需一键减压：
        <ul class="focus-overload-list">
          ${p.overloadRecommendations.map(r => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>
        ${(p.escapeActions && p.escapeActions.length) ? `
          <div class="escape-actions-row">
            ${p.escapeActions.map(act => `<button type="button" class="btn btn-sm escape-act-btn" data-escape-action="${escapeHtml(act.id)}" data-escape-val="${escapeHtml(act.value)}">${escapeHtml(act.label)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
    ` : '';

    const modCnMap = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
    const dismissedExamIso = String((data && data.uiMemory && data.uiMemory.sprintT1DismissedExamDate) || '').trim();
    const isSprintBannerDismissed = Boolean(
      (plan.examDate && (dismissedExamIso === plan.examDate || sprintT1BannerDismissedExamDate === plan.examDate)) ||
      (!plan.examDate && sprintT1BannerDismissedExamDate === '__session__')
    );
    const sprintT1ChoiceHtml = (p.sprintT1ChoiceNeeded && !isSprintBannerDismissed) ? `
      <div class="sprint-choice-box" id="sprint-t1-choice-box">
        <div>
          <strong>🏁 已进入考前冲刺期（距考 ${p.daysLeft} 天）：</strong>
          ${p.sprintUnfinishedT1Mods.map(m => `${modCnMap[m]} T1 尚余 ${p.checkpoints[m].unseenInStage} 未触达 / ${p.checkpoints[m].l1InStage} 生疏`).join('，')}。系统已自动暂存高阶拓展词，避免无谓焦虑；请选择你的冲刺策略：
        </div>
        <div class="escape-actions-row focus-sprint-actions">
          ${p.sprintTrimCandidate !== null ? `<button type="button" class="btn btn-accent-soft btn-sm" data-sprint-trim-days="${p.sprintTrimCandidate}">⏱️ 缩减冲刺期至 ${p.sprintTrimCandidate} 天（腾出时间收尾 T1）</button>` : ''}
          <button type="button" class="btn btn-sm" data-sprint-keep-mock="1">🎯 保持冲刺模考模式（专注薄弱词收口 + 全真模考）</button>
        </div>
      </div>
    ` : '';

    const sprintGuardHtml = p.sprintColdStartInjected ? `
      <div class="pack-tip-banner focus-sprint-guard">
        <strong>🚀 冲刺冷启动护航（防 0/0 空转）：</strong>当前范围内暂无待温习词条，已自动为你编排今日全真保持手感任务：
        <div class="focus-sprint-tasks">
          ${p.sprintColdStartTasks.map(t => `<button type="button" class="btn btn-sm" data-pacing-act="${escapeHtml(t.action)}" data-pacing-mod="${escapeHtml(t.mod)}">${escapeHtml(t.label)}</button>`).join('')}
        </div>
      </div>
    ` : '';

    const modLabels = { listening: '听力 L', reading: '阅读 R', writing: '写作 W', speaking: '口语 S' };
    const gapHtml = `
      <div>
        <div class="focus-gap-head">
          <span class="mini-label">目标分数 vs 模考差距与三层时长自动分配（雅思 0.25 进位总分：目标 ${p.targetOverallCalc.toFixed(1)}${p.currentOverallCalc !== null ? ` · 当前 ${p.currentOverallCalc.toFixed(1)}` : ''}）</span>
          ${p.hasRealScores
            ? `<span class="focus-gap-status ${p.weakestMod ? 'is-weak' : 'is-met'}">${p.weakestMod ? `✨ 已按分差与超前进度动态调节 · 主攻短板：${modLabels[p.weakestMod]}` : '✨ 当前四科均达标 · 已切入轻量保分节奏'}</span>`
            : `<span class="focus-inline-meta">填写最近真实分数后，自动按分差倾斜 Layer-3 实战时长与优先级</span>`}
        </div>
        <div class="gap-grid">
          ${['listening', 'reading', 'writing', 'speaking'].map(m => {
            const g = p.skillGaps[m];
            const mp = p.modulePlans[m];
            const cp = p.checkpoints[m];
            const deltaText = g.gap === null
              ? '未填模考分'
              : (g.gap <= 0 ? '已达标 ✓' : `需提 +${g.gap.toFixed(1)}`);
            const newCue = cp && cp.activeStageConquered
              ? ' · 已通关'
              : (mp.isAheadWaived
                ? ' · 超前免新词'
                : (mp.mandatoryNew > 0 ? ` · 新词 ${mp.mandatoryNew}` : ''));
            return `
              <div class="gap-chip">
                <div class="focus-gap-row">
                  <span class="focus-gap-name">${modLabels[m]} · 目标 ${g.target.toFixed(1)}</span>
                  <span class="intensity-pill is-${mp.tierId}">${mp.tierBadge}</span>
                </div>
                <div class="focus-gap-row">
                  <span class="focus-gap-cur">当前：${g.current !== null ? g.current.toFixed(1) : '—'}</span>
                  <span class="gap-delta ${g.gap !== null && g.gap <= 0 ? 'is-met' : ''}">${deltaText}</span>
                </div>
                <div class="intensity-mini-bar" title="L1 复习 ${mp.layer1Minutes}m + L2 新词 ${mp.layer2Minutes}m + L3 实战 ${mp.layer3Minutes}m = ${mp.dailyMinutes}m (${mp.sharePct}%)">
                  <div class="intensity-mini-fill is-${mp.tierId}" style="width:${Math.min(100, Math.round(mp.sharePct * 2.2))}%"></div>
                </div>
                <div class="focus-gap-note">建议 <strong>${mp.dailyMinutes}m/天</strong>（${mp.sharePct}%）${newCue}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const scopeScopes = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
    const scopeLabels = { T1: '仅 T1', 'T1+T2': '先 T1 → 再 T2', 'T1-T3': '先 T1 → T2 → T3', ALL: '全库 T1–T4' };
    const scopePct = p.totalScopeItems ? Math.min(100, Math.round(((p.totalScopeItems - p.unseenCount) / p.totalScopeItems) * 100)) : 0;
    const touchedTotal = Math.max(0, p.totalScopeItems - p.unseenCount);
    const roadmapHtml = renderSequentialRoadmapHtml(p);
    const checklistHtml = renderDailyChecklistHtml(p, data);
    const kbCardsAll = (data && Array.isArray(data.knowledge) ? data.knowledge : []).filter(k => k && k.type !== 'tips');
    const kbMemMap = (data && data.kbMemory && typeof data.kbMemory === 'object') ? data.kbMemory : {};
    const kbMasteredCnt = kbCardsAll.filter(k => kbMemMap[k.id] && kbMemMap[k.id].mastered).length;

    // V25: Move Per-Module 3-Stage Capability Strip into Roadmap Drawer; show slim Mock Banner on Hero only when dueNow!
    const capStages = typeof computeAllCapabilityStages === 'function' ? computeAllCapabilityStages(data, plan) : null;
    const mockSug = typeof computeMockScheduleSuggestion === 'function' ? computeMockScheduleSuggestion(p, data) : null;
    const mockHist = Array.isArray(data && data.mockHistory) ? data.mockHistory : [];

    const stageBadgeCls = stg => (stg === 'sprint' ? 'is-sprint' : (stg === 'foundation' ? 'is-foundation' : 'is-consolidation'));

    const capStripHtml = capStages ? `
      <div id="capability-stage-strip" class="cap-stage-strip">
        <div class="cap-stage-head">
          <strong class="cap-stage-title">🧭 四科当前能力阶段（自动感知 · 可按科微调）</strong>
          <span class="cap-stage-sub">决定精练模式脚手架详略与模考穿插频率：基础积累（详框架）→ 巩固提速（轻提示）→ 考前冲刺（高频全真连考；全真考场统一无提示）</span>
        </div>
        <div class="cap-stage-grid">
          ${['listening', 'reading', 'writing', 'speaking'].map(m => {
            const st = capStages[m];
            if (!st) return '';
            const mIcon = { listening: '🎧', reading: '📖', writing: '✍️', speaking: '🗣️' }[m];
            const mName = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' }[m];
            const curOv = (plan.moduleStages && plan.moduleStages[m]) || 'auto';
            return `
              <div data-cap-card="${m}" class="cap-stage-card">
                <div class="cap-stage-card-top">
                  <strong class="cap-stage-name">${mIcon} ${mName}</strong>
                  <span class="cap-stage-badge ${stageBadgeCls(st.stage)}" title="${escapeHtml(st.reason)}">${escapeHtml(st.badge)}${st.source === 'manual' ? ' ⚙' : ''}</span>
                </div>
                <div class="cap-stage-reason" title="${escapeHtml(st.recommendedAction)}">${escapeHtml(st.reason)}</div>
                <div class="cap-stage-foot">
                  <span class="cap-stage-src">${st.source === 'manual' ? '手动锁定' : '自动感知'}</span>
                  <select data-cap-stage-mod="${m}" aria-label="${mName}能力阶段切换" class="cap-stage-select">
                    <option value="auto"${curOv === 'auto' ? ' selected' : ''}>自动（${escapeHtml(st.autoShortLabel || st.shortLabel)}）</option>
                    <option value="foundation"${curOv === 'foundation' ? ' selected' : ''}>🌱 基础积累</option>
                    <option value="consolidation"${curOv === 'consolidation' ? ' selected' : ''}>⚡ 巩固提速</option>
                    <option value="sprint"${curOv === 'sprint' ? ' selected' : ''}>🏁 考前冲刺</option>
                  </select>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    let mockHeroStripHtml = '';
    let mockDrawerDetailHtml = '';
    if (mockSug) {
      const mShort = { listening: '🎧 听', reading: '📖 读', writing: '✍️ 写', speaking: '🗣️ 说', full: '🖥️ 全科' };
      const mFull = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
      const toneCls = mockSug.dueNow
        ? (mockSug.urgency === 'high' ? 'is-due-high' : 'is-due-mid')
        : 'is-calm';
      const urgLabel = mockSug.dueNow
        ? (mockSug.urgency === 'high' ? '🔔 今日建议穿插' : '📅 本周模考检查点')
        : '✓ 近期已实测';
      const scoreVerifyChips = ['listening', 'reading', 'writing', 'speaking'].map(m => {
        const verified = mockSug.lastBandsByMod ? mockSug.lastBandsByMod[m] : null;
        const tgt = Number(plan.targets && plan.targets[m]) || 7.5;
        const met = typeof verified === 'number' && verified >= tgt;
        const txt = typeof verified === 'number'
          ? `${mShort[m]} <strong>${verified.toFixed(1)}</strong>/${tgt.toFixed(1)}`
          : `${mShort[m]} 待实测/${tgt.toFixed(1)}`;
        return `<span class="mib-score-chip ${met ? 'is-met' : ''}">${txt}</span>`;
      }).join('');
      const recentTrend = mockHist.slice(-5).reverse();
      const trendHtml = recentTrend.length ? `
        <div class="mib-trend-row">
          <span>📈 近期真机趋势：</span>
          ${recentTrend.map(rec => {
            const bStr = typeof rec.band === 'number' ? `Band ${rec.band.toFixed(1)}` : (rec.rawScore !== null && rec.totalQuestions ? `${rec.rawScore}/${rec.totalQuestions}` : '已记录');
            return `<span class="mib-trend-chip" title="${escapeHtml(rec.date || '')} · ${rec.mode === 'practice' ? '精练复盘' : '全真严考'}">${escapeHtml(rec.testId || 'Mock')} ${mShort[rec.module] || rec.module} <strong>${escapeHtml(bStr)}</strong></span>`;
          }).join('')}
        </div>
      ` : '';

      if (mockSug.dueNow) {
        mockHeroStripHtml = `
          <div id="mock-interleave-banner" class="mock-interleave-banner is-compact ${toneCls}">
            <div class="mib-top">
              <div class="mib-left">
                <span class="mib-pill">${urgLabel}</span>
                <strong class="mib-headline">${escapeHtml(mockSug.headline)}</strong>
              </div>
              <div class="mib-actions">
                <button type="button" class="btn btn-accent-soft btn-sm" data-open-mock-mod="${escapeHtml(mockSug.targetMod)}" data-open-mock-mode="${escapeHtml(mockSug.recommendedMode)}">🖥️ 测「${escapeHtml(mFull[mockSug.targetMod] || '听力')}」真卷</button>
                <button type="button" class="btn btn-sm" data-open-mock-hall="1">真卷大厅</button>
              </div>
            </div>
          </div>
        `;
        mockDrawerDetailHtml = `
          <div class="mock-interleave-banner is-drawer-detail ${toneCls}">
            <div class="mib-scores-row">
              <span class="focus-inline-meta">实测分 vs 目标分${mockSug.overallMockBand !== null ? `（实测参考 <strong>${mockSug.overallMockBand.toFixed(1)}</strong>）` : ''}：</span>
              ${scoreVerifyChips}
              <span class="mib-cadence">推荐频次：${escapeHtml(mockSug.cadenceLabel)}</span>
            </div>
            ${trendHtml}
          </div>
        `;
      } else {
        mockDrawerDetailHtml = `
          <div id="mock-interleave-banner" class="mock-interleave-banner ${toneCls}">
            <div class="mib-top">
              <div class="mib-left">
                <span class="mib-pill">${urgLabel}</span>
                <strong class="mib-headline">${escapeHtml(mockSug.headline)}</strong>
              </div>
              <div class="mib-actions">
                <button type="button" class="btn btn-accent-soft btn-sm" data-open-mock-mod="${escapeHtml(mockSug.targetMod)}" data-open-mock-mode="${escapeHtml(mockSug.recommendedMode)}">🖥️ 测「${escapeHtml(mFull[mockSug.targetMod] || '听力')}」真卷</button>
                <button type="button" class="btn btn-sm" data-open-mock-random="1" data-open-mock-mode="${escapeHtml(mockSug.recommendedMode)}">🎲 随机抽卷</button>
                <button type="button" class="btn btn-sm" data-open-mock-hall="1">📚 真卷大厅</button>
              </div>
            </div>
            <div class="mib-scores-row">
              <span class="focus-inline-meta">实测分 vs 目标分${mockSug.overallMockBand !== null ? `（实测参考 <strong>${mockSug.overallMockBand.toFixed(1)}</strong>）` : ''}：</span>
              ${scoreVerifyChips}
              <span class="mib-cadence">推荐频次：${escapeHtml(mockSug.cadenceLabel)}</span>
            </div>
            ${trendHtml}
          </div>
        `;
      }
    }

    // Compact action buttons (merged cleanly into the slim top hero — sole solid dark primary CTA!)
    const resume = resolveFocusQuickResumeTarget(data, p);
    const l1ByMod = { listening: 0, reading: 0, writing: 0, speaking: 0 };
    let totalL1 = 0;
    Object.values(data.srs || {}).forEach(e => {
      if (e && e.level === 1) {
        totalL1++;
        if (l1ByMod[e.mod] !== undefined) l1ByMod[e.mod]++;
      }
    });
    const modShortCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
    let topL1Mod = 'listening';
    let topL1Cnt = -1;
    ['listening', 'reading', 'writing', 'speaking'].forEach(m => {
      if (l1ByMod[m] > topL1Cnt) { topL1Cnt = l1ByMod[m]; topL1Mod = m; }
    });
    const weakActionHtml = totalL1 > 0
      ? `<button type="button" class="fqr-pill is-warn" data-fqr-weak-mod="${escapeHtml(topL1Mod)}" title="全站共 ${totalL1} 个 L1 生疏词，点击直达${modShortCn[topL1Mod]}待温习队列">🔥 待温习 ${totalL1} 词（${modShortCn[topL1Mod]} ${topL1Cnt}）</button>`
      : '';
    const peakInfo = typeof inspectUpcomingReviewPeaks === 'function' ? inspectUpcomingReviewPeaks(data, 14) : null;
    const canUndoSmooth = typeof hasSmoothUndoSnapshot === 'function' && hasSmoothUndoSnapshot();
    const undoSmoothMeta = canUndoSmooth && typeof getSmoothUndoMeta === 'function' ? getSmoothUndoMeta() : null;
    const heroCanSmooth = Boolean(peakInfo && peakInfo.hasPeak && peakInfo.canSmooth !== false);
    const heroSmoothMoveCnt = Number(peakInfo && (peakInfo.dryRunMovedCount !== undefined ? peakInfo.dryRunMovedCount : peakInfo.movableExcessCount)) || 0;
    const heroSmoothL3Tail = (peakInfo && Number(peakInfo.maxL3ShiftDays) > 0) ? `，L3 最多后移 ${peakInfo.maxL3ShiftDays} 天` : '';
    const smoothPeakActionHtml = heroCanSmooth
      ? `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-focus-smooth-peaks" title="检测到未来 14 天单日峰值 ${peakInfo.peakTotal} 词（单科最高 ${peakInfo.maxModPeak} 词，上限 ${peakInfo.cap} 词/科）。点击可平稳错峰搬动 ${heroSmoothMoveCnt} 个超额 L3+ 稳固词至后续可用日（绝不移动 L1/L2 错词，跳过休整/饱和保底日${heroSmoothL3Tail}）">🌊 错峰平摊波峰${heroSmoothMoveCnt > 0 ? ` (${heroSmoothMoveCnt})` : ''}</button>`
      : '';
    const undoSmoothActionHtml = canUndoSmooth
      ? `<button type="button" class="btn btn-sm" id="btn-focus-undo-smooth" title="撤销上次错峰/回拉调整（恢复 ${undoSmoothMeta ? undoSmoothMeta.movedCount : ''} 词的原到期日；已新学词条不受影响）">${escapeHtml(formatSmoothUndoBtnLabel(undoSmoothMeta))}</button>`
      : '';

    const heroCapVal = Number(plan && plan.dailyReviewCap) || 16;
    const heroLightAllModsCap = Math.min(8, heroCapVal) * 4;
    const reviewAheadSum = (!p.isOffDay && (p.tomorrowOverride === 'off' || p.tomorrowOverride === 'light') && typeof getReviewAheadSummary === 'function')
      ? getReviewAheadSummary(data, 1)
      : null;
    const heroUncappedTm = reviewAheadSum
      ? (Number(reviewAheadSum.aheadOnlyTotalUncapped !== undefined ? reviewAheadSum.aheadOnlyTotalUncapped : reviewAheadSum.aheadOnlyTotal) || 0)
      : 0;
    const heroStarvedTm = reviewAheadSum ? (Number(reviewAheadSum.starvedAheadTotal) || 0) : 0;
    const heroTmOnlyTotal = reviewAheadSum
      ? (Number(reviewAheadSum.tomorrowOnlyTotal !== undefined ? reviewAheadSum.tomorrowOnlyTotal : heroUncappedTm) || 0)
      : 0;
    let heroTopTmMod = (reviewAheadSum && reviewAheadSum.topMod) || 'listening';
    if (reviewAheadSum) {
      const tmMap = reviewAheadSum.tomorrowOnlyByMod || reviewAheadSum.aheadOnlyUncappedByMod || {};
      let bestTmCnt = -1;
      PACING_MOD_ORDER.forEach(m => {
        const c = Number(tmMap[m]) || 0;
        if (c > bestTmCnt) { bestTmCnt = c; heroTopTmMod = m; }
      });
    }
    const showHeroReviewAhead = Boolean(
      reviewAheadSum &&
      (reviewAheadSum.total > 0 || heroUncappedTm > 0) &&
      (p.tomorrowOverride === 'off' || (p.tomorrowOverride === 'light' && heroUncappedTm > heroLightAllModsCap))
    );
    const heroTmTypeLabel = p.tomorrowOverride === 'off' ? '休整日' : '极简保底日';
    const reviewAheadHeroBtnHtml = showHeroReviewAhead
      ? (heroStarvedTm > 0 && heroTmOnlyTotal > 0
        ? `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-focus-review-ahead" data-review-ahead-mod="${escapeHtml(heroTopTmMod)}" data-review-ahead-mode="tomorrow_only" title="明日（${escapeHtml(p.tomorrowIso)}）已标记${heroTmTypeLabel}，明日真实到期 ${heroUncappedTm} 词（今日缓冲占满合并队列槽位，点此优先仅清明日到期词）">⚡ 仅清明日到期 (${heroTmOnlyTotal})</button>`
        : `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-focus-review-ahead" data-review-ahead-mod="${escapeHtml(reviewAheadSum.topMod)}" data-review-ahead-mode="combined" title="明日（${escapeHtml(p.tomorrowIso)}）已标记${heroTmTypeLabel}，明日真实到期 ${heroUncappedTm} 词（今日+明日必复配额共 ${reviewAheadSum.total} 词）">⏩ 提前清明日复习 (${heroUncappedTm > 0 ? `明${heroUncappedTm}` : reviewAheadSum.total})</button>`)
      : '';

    const leaveBtnTag = p.isOffDay
      ? ' · 休整中'
      : (p.isLightDay ? ' · 保底中' : (p.tomorrowOverride === 'off' ? ' · 明日休整' : (p.tomorrowOverride === 'light' ? ' · 明日保底' : '')));
    const leaveBtnCls = (p.isOffDay || p.isLightDay || p.tomorrowOverride) ? 'btn btn-accent-soft btn-sm' : 'btn btn-sm';

    const dayOverrideBannerHtml = p.isOffDay ? `
      <div class="day-override-banner is-off" id="focus-day-override-banner" role="region" aria-label="今日休整日提示">
        <div class="dob-text">
          <strong>🛌 今日已设为「休整日」</strong>
          <span>今日 0 强制新词、复习完全可选、零红字催促，连续打卡连击自动无缝护航。</span>
        </div>
        <div class="dob-actions">
          <button type="button" class="btn btn-sm" data-quick-today-override="light">🌿 切为极简保底</button>
          <button type="button" class="btn btn-sm" data-quick-today-override="normal">恢复正常学习</button>
        </div>
      </div>
    ` : (p.isLightDay ? `
      <div class="day-override-banner is-light" id="focus-day-override-banner" role="region" aria-label="今日极简保底日提示">
        <div class="dob-text">
          <strong>🌿 今日已设为「极简保底日」</strong>
          <span>0 新词、仅保留高危 L1/L2 与每科 ≤${Math.min(8, plan.dailyReviewCap || 16)} 词微保底复习，不锁定完整日目标、护航连击不断档。</span>
        </div>
        <div class="dob-actions">
          <button type="button" class="btn btn-sm" data-quick-today-override="off">🛌 切为休整日</button>
          <button type="button" class="btn btn-sm" data-quick-today-override="normal">恢复正常学习</button>
        </div>
      </div>
    ` : '');

    // Welcome-Back Recovery Banner (休整归来): auto-detects >= 1 recent unmarked missed day(s)
    const missedDays = Array.isArray(p.recentMissedDays) ? p.recentMissedDays : [];
    const missedSig = missedDays.join(',');
    const dismissedWbSig = String((data && data.uiMemory && data.uiMemory.dismissedRecoverySig) || '').trim();
    const showWelcomeBack = Boolean(!p.isOffDay && missedDays.length >= 1 && missedSig !== dismissedWbSig);
    const canReanchor = Boolean(plan.examDate && plan.examDate >= p.today);
    const alreadyReanchoredToday = Boolean(canReanchor && plan.planStartDate === p.today);
    const missedShortList = missedDays.map(dIso => formatShortDateIso(dIso)).join('、');
    const welcomeBackBannerHtml = showWelcomeBack ? `
      <div class="welcome-back-banner" id="welcome-back-recovery-banner" data-missed-sig="${escapeHtml(missedSig)}" role="region" aria-label="休整归来一键恢复">
        <div class="wb-head">
          <div class="wb-title-group">
            <span class="wb-tag">🌤️ 休整归来</span>
            <strong class="wb-title">近 7 天检测到 ${missedDays.length} 天未打卡（${escapeHtml(missedShortList)}），无需硬补旧债</strong>
          </div>
          <button type="button" class="wb-close-btn" id="btn-wb-dismiss" title="暂不处理，收起本提示" aria-label="收起提示">×</button>
        </div>
        <div class="wb-desc">${alreadyReanchoredToday ? '阶段已从今日重新均衡排期！如需恢复连续打卡连击，可点下方补标休整日：' : '选一个顺手的动作，3 秒把考期节奏、连续打卡连击与未来复习曲线调回舒适区：'}</div>
        <div class="wb-actions">
          ${canReanchor ? (alreadyReanchoredToday
            ? `<button type="button" class="btn btn-sm" id="btn-wb-reanchor" disabled title="今日已完成阶段重排，各科已重置为 ontrack">✓ 已从今日重排阶段</button>`
            : `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-wb-reanchor" title="固定考期 ${escapeHtml(plan.examDate)} 与冲刺期不变，以今天为新起点按剩余未学词重新均衡分配阶段">🔄 固定考期 · 从今天重排阶段</button>`) : ''}
          <button type="button" class="btn ${alreadyReanchoredToday ? 'btn-accent-soft ' : ''}btn-sm" id="btn-wb-mark-off" title="将 ${escapeHtml(missedShortList)} 补标为休整日，立即无损恢复连续打卡连击并剔除历史统计误报">🛌 补标为休整日（护航连击）</button>
          ${heroCanSmooth ? `<button type="button" class="btn btn-sm" id="btn-wb-smooth-peaks" title="把未来 14 天超额 L3+ 复习平稳错峰分摊到各科空位（不移动 L1/L2，跳过休整与饱和保底日${heroSmoothL3Tail}）">🌊 精准错峰平摊</button>` : ''}
          ${canUndoSmooth ? `<button type="button" class="btn btn-sm" id="btn-wb-undo-smooth">${escapeHtml(formatSmoothUndoBtnLabel(undoSmoothMeta))}</button>` : ''}
        </div>
      </div>
    ` : '';

    const roadmapOpen = Boolean(focusRoadmapDrawerOpen || !plan.examDate);
    const rmSummaryBits = [];
    if (p.roadmap && p.roadmap.pathLabel) rmSummaryBits.push(p.roadmap.pathLabel);
    if (p.roadmap && Array.isArray(p.roadmap.nodes)) {
      const actNode = p.roadmap.nodes.find(n => n.status === 'active');
      if (actNode) rmSummaryBits.push(`${actNode.label} (${actNode.dateRangeLabel})`);
    }
    rmSummaryBits.push(`已触达 ${scopePct}%`);
    if (p.hasRealScores && p.weakestMod) rmSummaryBits.push(`主攻 ${modLabels[p.weakestMod]}`);

    const dismissedAdviceId = String((data && data.uiMemory && data.uiMemory.dismissedAdviceSig) || (plan && plan.dismissedAdviceSig) || '').trim();
    const advice = (p.postMockPathAdvice && p.postMockPathAdvice.id && p.postMockPathAdvice.id !== dismissedAdviceId)
      ? p.postMockPathAdvice
      : null;
    const postMockAdviceHtml = advice ? `
      <div class="post-mock-advice-card" id="post-mock-advice-banner" data-advice-id="${escapeHtml(advice.id)}">
        <div class="pma-head">
          <div class="pma-title-group">
            <span class="pma-tag">💡 考后智能路径微调建议</span>
            <strong class="pma-title">${escapeHtml(advice.title)}</strong>
          </div>
          <div class="pma-actions">
            <button type="button" class="btn btn-accent-soft btn-sm" id="btn-apply-post-mock-advice" data-advice-id="${escapeHtml(advice.id)}">✓ 一键采纳微调</button>
            <button type="button" class="btn btn-sm" id="btn-dismiss-post-mock-advice" data-advice-id="${escapeHtml(advice.id)}">暂不调整</button>
          </div>
        </div>
        <div class="pma-reason">${escapeHtml(advice.reason)}</div>
      </div>
    ` : '';

    return `
      <section class="pacing-card focus-workspace-card">
        <div class="focus-hero-compact focus-quick-ribbon" id="focus-quick-ribbon">
          <div class="fhc-top">
            <div class="fhc-title-group">
              <strong class="fhc-countdown">${escapeHtml(countdownLabel)}</strong>
              <span class="sc-phase-pill ${phaseCls}">${escapeHtml(p.phaseLabel)}</span>
              <span class="fhc-daytype-pill ${dayTypePillCls}" title="工作日 ${wdMin}m / 周末 ${weMin}m（今日按${escapeHtml(p.dayTypeLabel)}排程${offDaysTooltipTail}）">${escapeHtml(dayTypePillText)}</span>
              <span class="fhc-health-pill is-${escapeHtml(healthLevel)}" title="${escapeHtml(healthTooltip)}">${escapeHtml(healthBadge)}</span>
              <span class="fhc-streak" title="${escapeHtml(p.forecastLabel)}">🔥 ${p.streakDays} 天连击</span>
            </div>
            <div class="fhc-actions">
              <button type="button" class="fqr-pill is-primary" id="btn-fqr-resume" data-fqr-mod="${escapeHtml(resume.mod)}" data-fqr-pack="${escapeHtml(resume.packId || '')}"${resume.speakingStudioDirect ? ' data-fqr-speaking-studio="1"' : ''} title="${resume.speakingStudioDirect ? '直达口语录音工作室开口跟读（首页按 Enter 直达）' : '点击先进入练前缓冲页，确认后再开始计时（首页按 Enter 直达）'}">⚡ ${resume.isLastStudied ? '续练' : '立即开始'}：${escapeHtml(resume.label)}</button>
              ${weakActionHtml}
              ${reviewAheadHeroBtnHtml}
              ${smoothPeakActionHtml}
              ${undoSmoothActionHtml}
              <button type="button" class="${leaveBtnCls}" id="btn-open-leave-popover" title="临时有事请假、切换极简保底或提前清明日复习">📅 请假/保底${escapeHtml(leaveBtnTag)}</button>
              <button type="button" class="btn btn-sm" id="btn-open-study-plan" title="调整考试日期、目标分数与工作日/周末预算">⚙️ 调计划</button>
            </div>
          </div>
          <div class="fhc-metrics-bar">
            <span class="fhc-metric" title="未学剩余 ${p.unseenCount} 词">今日新词 <strong>${p.dailyNewQuota}</strong></span>
            <span class="fhc-sep" aria-hidden="true">·</span>
            <span class="fhc-metric" title="${p.isOffDay ? `今日休整日复习可选（当前待复 ${p.dueReviewCount} 词）` : `今日急需复习 ${p.dueReviewCount} 词（约 ${p.dueReviewMinutes}m，每科软上限 ${p.isLightDay ? Math.min(8, p.dailyReviewCap || 16) : (p.dailyReviewCap || 16)} 词${p.dueBufferedCount > 0 ? `；另有 ${p.dueBufferedCount} 词 L3+ 温和缓冲` : ''}）· 稳态波峰预估 ${p.steadyReviewWave} 词`}">${p.isOffDay ? '可选复习' : '待复习'} <strong>${p.dueReviewCount}</strong>${p.dueBufferedCount > 0 ? `<span class="focus-buf-note">（+${p.dueBufferedCount}缓冲）</span>` : ''}</span>
            <span class="fhc-sep" aria-hidden="true">·</span>
            <span class="fhc-metric ${p.isOverloaded ? 'is-warn' : ''}" title="L1 复习 ${p.dueReviewMinutes}m + L2 新词 ${p.vocabNewMinutes}m + L3 实战 ${p.examDrillMinutes}m（工作日 ${wdMin}m / 周末 ${weMin}m）">预算 <strong>${p.estimatedMinutes}/${todayBudgetMin}m</strong></span>
            <span class="fhc-sep" aria-hidden="true">·</span>
            <span class="fhc-metric" title="当前范围 ${scopeLabels[plan.vocabScope] || plan.vocabScope}：未学 ${p.unseenCount} · 巩固中 ${p.consolidatingCount} · 稳固 ${p.solidCount}">词库进度 <strong>${touchedTotal}/${p.totalScopeItems}</strong> (${scopePct}%)</span>
            ${kbCardsAll.length ? `<span class="fhc-sep" aria-hidden="true">·</span><span class="fhc-metric" title="四科知识库专题卡片熟记进度（标记熟记自动联动每日活跃）">知识卡 <strong>${kbMasteredCnt}/${kbCardsAll.length}</strong></span>` : ''}
            <span class="fhc-sync-note" title="所有练习记录实时保存在浏览器本地，升级新版刷新即自动继承">🛡️ 自动同步</span>
          </div>
          <div class="progress-track fhc-progress"><div class="progress-fill" style="width:${scopePct}%"></div></div>
        </div>

        ${dayOverrideBannerHtml}
        ${welcomeBackBannerHtml}
        ${sprintT1ChoiceHtml}
        ${overloadHtml}
        ${sprintGuardHtml}
        ${mockHeroStripHtml}
        ${postMockAdviceHtml}
        ${checklistHtml}

        <details class="focus-drawer" id="focus-drawer-roadmap"${roadmapOpen ? ' open' : ''}>
          <summary class="focus-drawer-summary">
            <span class="fds-title">🗺️ 备考路线图、能力阶段与四科配比</span>
            <span class="fds-meta">${escapeHtml(rmSummaryBits.join(' · '))}</span>
            <span class="fds-caret" aria-hidden="true">▾</span>
          </summary>
          <div class="focus-drawer-body">
            <div class="focus-scope-bar">
              <div class="focus-scope-group">
                <span>序贯攻克路径：</span>
                ${scopeScopes.map(sc => `<button type="button" class="goal-chip ${plan.vocabScope === sc ? 'active' : ''}" data-quick-scope="${sc}">${scopeLabels[sc]}</button>`).join('')}
              </div>
              <span>范围内共 ${p.totalScopeItems} 词 · 未学 ${p.unseenCount} · 待复习 ${p.dueInScopeCount} · 巩固中 ${p.consolidatingCount} · 稳固 ${p.solidCount}${p.dueOutOfScopeCount > 0 ? ` · 范围外待复习 ${p.dueOutOfScopeCount}` : ''}</span>
            </div>
            ${roadmapHtml}
            ${capStripHtml}
            ${mockDrawerDetailHtml}
            <div class="focus-drill-tip">📌 <strong>今日四科实战建议：</strong>${escapeHtml(p.examDrillQuotaText)}（当前待复习精析 ${p.pendingNotes} 篇）</div>
            ${gapHtml}
          </div>
        </details>
      </section>
    `;
  }

  function renderHeatmapAndBalance(data) {
    const today = getTodayIso();
    const log = data.dailyLog || {};
    const days = heatmapRangeDays === 90 ? 90 : 28;
    const cells = [];
    const totalsByMod = { listening: 0, reading: 0, writing: 0, speaking: 0 };
    let periodDone = 0;
    let periodExam = 0;
    let periodVocab = 0;

    for (let i = days - 1; i >= 0; i--) {
      const iso = addDaysIso(today, -i);
      const rec = log[iso];
      const done = rec ? (Number(rec.done) || 0) : 0;
      const exDone = rec ? (Number(rec.examDone) || 0) : 0;
      const vcDone = rec ? (Number(rec.vocabDone) || 0) : 0;
      periodDone += done;
      periodExam += exDone;
      periodVocab += vcDone;
      if (rec && rec.byMod) {
        MODULE_ORDER.forEach(m => { totalsByMod[m] += Number(rec.byMod[m]) || 0; });
      }
      const lv = done === 0 ? 0 : (done < 10 ? 1 : (done < 25 ? 2 : (done < 45 ? 3 : 4)));
      const tipDetail = exDone || vcDone ? `（模考 ${exDone} · 词汇 ${vcDone}）` : '';
      cells.push(`<div class="hm-cell lv-${lv}" title="${iso}：完成 ${done} 次练习${tipDetail}"></div>`);
    }

    const modSum = totalsByMod.listening + totalsByMod.reading + totalsByMod.writing + totalsByMod.speaking;
    const pctOf = m => modSum ? Math.round((totalsByMod[m] / modSum) * 100) : 25;

    return `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong class="focus-section-title">📊 学习轨迹热力图与四科均衡度</strong>
            <div class="focus-hm-sub">近 ${days} 天累计完成 ${periodDone} 次有效打卡（模考 ${periodExam} 场 · 词汇 ${periodVocab} 词）</div>
          </div>
          <div class="goal-pills">
            <button type="button" class="goal-chip ${days === 28 ? 'active' : ''}" data-hm-days="28">近 28 天</button>
            <button type="button" class="goal-chip ${days === 90 ? 'active' : ''}" data-hm-days="90">近 90 天</button>
          </div>
        </div>
        <div class="heatmap-grid ${days === 90 ? 'days-90' : ''}">${cells.join('')}</div>
        <div class="focus-hm-balance">
          <div class="focus-hm-balance-head">
            <span>四科均衡度（近 ${days} 天）：</span>
            <span>听力 ${totalsByMod.listening} (${pctOf('listening')}%) · 阅读 ${totalsByMod.reading} (${pctOf('reading')}%) · 写作 ${totalsByMod.writing} (${pctOf('writing')}%) · 口语 ${totalsByMod.speaking} (${pctOf('speaking')}%)</span>
          </div>
          <div class="skill-balance-bar">
            <div class="sb-seg-listening" style="width:${pctOf('listening')}%" title="听力"></div>
            <div class="sb-seg-reading" style="width:${pctOf('reading')}%" title="阅读"></div>
            <div class="sb-seg-writing" style="width:${pctOf('writing')}%" title="写作"></div>
            <div class="sb-seg-speaking" style="width:${pctOf('speaking')}%" title="口语"></div>
          </div>
        </div>
      </section>
    `;
  }

  let focusPinnedModFilter = 'all';
  let focusPinnedOpen = false;
  let focusRoadmapDrawerOpen = false;
  let focusAnalyticsDrawerOpen = false;
  let emptyServerGuideDismissed = false;

  function renderEmptyServerGuideBanner(data) {
    if (emptyServerGuideDismissed) return '';
    const isServerOrigin = typeof location !== 'undefined' && Boolean(location && location.protocol && location.protocol !== 'file:');
    if (!isServerOrigin) return '';
    const profileName = String(
      (data && data.meta && data.meta.profile) ||
      (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.profile) ||
      ''
    ).trim().toLowerCase();
    if (profileName === 'demo') return '';
    if (typeof lanSyncState !== 'undefined' && lanSyncState && lanSyncState.staticWeb) return '';
    let srsCount = 0;
    let dailyDays = 0;
    if (typeof getLocalSyncStats === 'function') {
      const st = getLocalSyncStats(data);
      srsCount = Number(st && st.srsCount) || 0;
      dailyDays = Number(st && st.dailyDays) || 0;
    } else {
      const srsMap = (data && data.srs && typeof data.srs === 'object') ? data.srs : {};
      srsCount = Object.keys(srsMap).filter(k => srsMap[k] && srsMap[k].w).length;
      const dLog = (data && data.dailyLog && typeof data.dailyLog === 'object') ? data.dailyLog : {};
      dailyDays = Object.keys(dLog).filter(iso => dLog[iso] && (Number(dLog[iso].done) || 0) > 0).length;
    }
    if (srsCount > 0 || dailyDays > 0) return '';
    return `
      <div class="empty-server-guide-card" id="empty-server-guide-banner" role="region" aria-label="首次接入空服务档案引导">
        <span class="esg-text">💡 当前本地服务档案尚无学习记录——如果你之前在旧离线网页学过，点此导入同步包即可一键接回全部进度</span>
        <div class="esg-actions">
          <button type="button" class="btn btn-accent-soft btn-sm" id="btn-empty-guide-import">📥 导入同步包</button>
          <button type="button" class="esg-close-btn" id="btn-empty-guide-close" title="本次会话收起提示" aria-label="收起提示">×</button>
        </div>
      </div>
    `;
  }

  function renderFocusPinnedDigest(data) {
    if (typeof getPinnedDigest !== 'function') return '';
    const allDigest = getPinnedDigest(data);
    const totalAll = allDigest.tips.length + allDigest.cards.length;
    if (totalAll === 0) return '';

    const modOrder = ['listening', 'reading', 'writing', 'speaking'];
    const modMeta = {
      listening: { icon: '🎧', label: '听力' },
      reading: { icon: '📖', label: '阅读' },
      writing: { icon: '✍️', label: '写作' },
      speaking: { icon: '🗣️', label: '口语' }
    };

    const countByMod = {};
    modOrder.forEach(m => { countByMod[m] = 0; });
    allDigest.tips.forEach(t => { if (countByMod[t.module] !== undefined) countByMod[t.module]++; });
    allDigest.cards.forEach(c => { if (countByMod[c.module] !== undefined) countByMod[c.module]++; });

    const activeFilter = (focusPinnedModFilter === 'all' || countByMod[focusPinnedModFilter] > 0) ? focusPinnedModFilter : 'all';
    const filteredTips = activeFilter === 'all' ? allDigest.tips : allDigest.tips.filter(t => t.module === activeFilter);
    const filteredCards = activeFilter === 'all' ? allDigest.cards : allDigest.cards.filter(c => c.module === activeFilter);

    const summaryCounts = modOrder
      .filter(m => countByMod[m] > 0)
      .map(m => `${modMeta[m].icon}${modMeta[m].label} ${countByMod[m]}`)
      .join(' · ');

    const rowsHtml = [
      ...filteredTips.map(t => {
        const mm = modMeta[t.module] || { icon: '📌', label: t.module };
        const tIcon = t.tone === 'muted' ? '⚠️ ' : '';
        const tHtml = typeof formatTipBody === 'function' ? formatTipBody(t.text, tIcon) : `${tIcon}${formatRich(t.text)}`;
        return `
          <div class="pinned-tips-item focus-pin-row" data-focus-pin-jump="${escapeHtml(t.module)}" title="点击进入${escapeHtml(mm.label)}知识库管理">
            <div class="focus-pin-main">
              <span class="kind-pill focus-pin-badge">${mm.icon} ${mm.label}</span>
              <div class="focus-pin-text">${tHtml}</div>
              ${t.tag ? `<span class="compact-tag-pill"># ${escapeHtml(t.tag)}</span>` : ''}
              ${t.source ? `<span class="kb-source-pill">${escapeHtml(t.source)}</span>` : ''}
            </div>
          </div>
        `;
      }),
      ...filteredCards.map(c => {
        const mm = modMeta[c.module] || { icon: '📚', label: c.module };
        const icon = c.type === 'note' ? '📝' : (c.type === 'table' ? '📊' : '📋');
        return `
          <div class="pinned-tips-item focus-pin-row" data-focus-pin-jump="${escapeHtml(c.module)}" data-focus-pin-kb="${escapeHtml(c.id)}" title="点击跳转至${escapeHtml(mm.label)}知识库查看完整卡片">
            <div class="focus-pin-main">
              <span class="kind-pill focus-pin-badge">${mm.icon} ${mm.label}</span>
              <strong>${icon} ${escapeHtml(c.title)}</strong>
              ${c.subtitle ? `<span class="focus-pin-sub">${escapeHtml(c.subtitle)}</span>` : ''}
            </div>
            <span class="focus-pin-link">知识库 →</span>
          </div>
        `;
      })
    ].join('');

    return `
      <details class="pinned-tips-strip" id="focus-pinned-digest"${focusPinnedOpen ? ' open' : ''}>
        <summary>
          <span>📌 四科考前置顶锦囊（共 ${totalAll} 条${summaryCounts ? ` · ${summaryCounts}` : ''}）</span>
          <span class="focus-pin-caret">考前速览 ▾</span>
        </summary>
        <div class="pinned-tips-strip-body">
          <div class="focus-pin-toolbar">
            <div class="goal-pills">
              <button type="button" class="kb-tag-pill ${activeFilter === 'all' ? 'active' : ''}" data-focus-pin-mod="all">全部 (${totalAll})</button>
              ${modOrder.map(m => `<button type="button" class="kb-tag-pill ${activeFilter === m ? 'active' : ''}" data-focus-pin-mod="${m}">${modMeta[m].label}${countByMod[m] ? ` (${countByMod[m]})` : ''}</button>`).join('')}
            </div>
            <button type="button" class="btn btn-accent-soft btn-sm" id="btn-focus-pin-add">+ 💡 记一条</button>
          </div>
          ${rowsHtml || '<div class="focus-pin-empty">该科目暂无置顶条目，点击右侧「+ 💡 记一条」快速添加。</div>'}
        </div>
      </details>
    `;
  }

  function resolveFocusQuickResumeTarget(data, pacing) {
    const modOrder = ['listening', 'reading', 'writing', 'speaking'];
    const modMeta = {
      listening: { icon: '🎧', name: '听力' },
      reading: { icon: '📖', name: '阅读' },
      writing: { icon: '✍️', name: '写作' },
      speaking: { icon: '🗣️', name: '口语' }
    };
    const packs = Array.isArray(data && data.packs) ? data.packs : [];
    const findPack = (mod, pid) => {
      if (!pid) return null;
      return packs.find(p => p && p.module === mod && p.id === pid && Array.isArray(p.items) && p.items.length > 0) || null;
    };

    const uiMem = (data && data.uiMemory && typeof data.uiMemory === 'object') ? data.uiMemory : {};
    const savedParts = (uiMem.partLastStudied && typeof uiMem.partLastStudied === 'object') ? uiMem.partLastStudied : {};
    const lastMod = modOrder.includes(uiMem.lastModule) ? uiMem.lastModule : '';

    // 1. Prefer last active module's last studied Part (Speaking always offers direct Studio oral entry!)
    if (lastMod === 'speaking') {
      return {
        mod: 'speaking',
        packId: (savedParts.speaking && savedParts.speaking.partId) || '',
        label: '🎙️ 口语 · 开口跟读',
        isLastStudied: true,
        speakingStudioDirect: true
      };
    }
    if (lastMod && savedParts[lastMod] && savedParts[lastMod].partId) {
      const pk = findPack(lastMod, savedParts[lastMod].partId);
      if (pk) {
        const mm = modMeta[lastMod];
        return {
          mod: lastMod,
          packId: pk.id,
          label: `${mm.icon} ${mm.name} · ${pk.tier || 'T1'} ${pk.part || pk.id}`,
          isLastStudied: true
        };
      }
    }

    // 2. Otherwise any module with a saved last studied Part (ordered by checklist priority)
    const prioOrder = (pacing && Array.isArray(pacing.checklistOrder) && pacing.checklistOrder.length)
      ? pacing.checklistOrder
      : modOrder;
    for (let i = 0; i < prioOrder.length; i++) {
      const m = prioOrder[i];
      if (!savedParts[m] || !savedParts[m].partId) continue;
      const pk = findPack(m, savedParts[m].partId);
      if (pk) {
        if (m === 'speaking') {
          return {
            mod: 'speaking',
            packId: pk.id,
            label: '🎙️ 口语 · 开口跟读',
            isLastStudied: true,
            speakingStudioDirect: true
          };
        }
        const mm = modMeta[m];
        return {
          mod: m,
          packId: pk.id,
          label: `${mm.icon} ${mm.name} · ${pk.tier || 'T1'} ${pk.part || pk.id}`,
          isLastStudied: true
        };
      }
    }

    // 3. Fallback to highest-priority active checkpoint or last active module
    const cps = (pacing && pacing.checkpoints) || {};
    const fallbackMod = lastMod || prioOrder.find(m => cps[m] && !cps[m].todayCompleted) || prioOrder[0] || 'listening';
    const cp = cps[fallbackMod] || null;
    const mm = modMeta[fallbackMod] || modMeta.listening;
    const cpPartId = (cp && cp.activePart && cp.activePart.id) || (cp && cp.activePartId) || '';
    const cpPartLabel = (cp && cp.activePartLabel) || (cp && cp.activePart && cp.activePart.part) || '';
    const cpTier = (cp && cp.activeTier) || '';
    if (fallbackMod === 'speaking') {
      return {
        mod: 'speaking',
        packId: cpPartId,
        label: '🎙️ 口语 · 开口跟读',
        isLastStudied: false,
        speakingStudioDirect: true
      };
    }
    const sub = [cpTier, cpPartLabel].filter(Boolean).join(' ');
    return {
      mod: fallbackMod,
      packId: cpPartId,
      label: sub ? `${mm.icon} ${mm.name} · ${sub}` : `${mm.icon} ${mm.name}专项`,
      isLastStudied: false
    };
  }

  function isPullbackUndoMeta(undoMeta) {
    if (!undoMeta || typeof undoMeta !== 'object') return false;
    return undoMeta.reason === 'pullback_l3' || undoMeta.kind === 'pullback_l3';
  }

  function formatSmoothUndoBtnLabel(undoMeta) {
    const cnt = undoMeta && Number(undoMeta.movedCount) > 0 ? Number(undoMeta.movedCount) : 0;
    const cntTail = cnt > 0 ? ` (${cnt}词)` : '';
    return isPullbackUndoMeta(undoMeta)
      ? `↩ 撤销回拉${cntTail}`
      : `↩ 撤销上次错峰${cntTail}`;
  }

  function runSrsBacklogSmoothingFromUi(capOverride) {
    if (typeof smoothUpcomingSrsBacklog !== 'function') return null;
    const opts = { daysAhead: 14 };
    if (typeof capOverride === 'number' && !isNaN(capOverride) && capOverride >= 8) {
      opts.cap = Math.min(40, Math.max(8, Math.round(capOverride)));
    }
    const res = smoothUpcomingSrsBacklog(opts);
    if (!res) return null;
    if (res.movedCount > 0) {
      const shiftTail = Number(res.maxL3ShiftDays) > 0 ? `，L3 最多后移 ${res.maxL3ShiftDays} 天` : '';
      const remTail = Number(res.unsmoothedRemainder) > 0 ? `（另有 ${res.unsmoothedRemainder} 词受安全上限保护保留原位）` : '';
      const beforePk = Number(res.beforePeak) || 0;
      const afterPk = Number(res.afterPeak) || 0;
      if (afterPk < beforePk) {
        showToast(`已平稳错峰 ${res.movedCount} 个 L3+ 稳固词：未来峰值 ${beforePk}→${afterPk} 词/天${shiftTail}${remTail}（可随时撤销）`);
      } else {
        showToast(`已避开休整/保底日并搬动 ${res.movedCount} 词${shiftTail}${remTail}（可随时撤销）`);
      }
      if (typeof window !== 'undefined' && typeof window.__reinitActiveDueTrainers === 'function') {
        window.__reinitActiveDueTrainers();
      }
    } else {
      showToast(`未来 14 天复习分布已较平稳（当前峰值 ${res.beforePeak} 词/天，每科上限 ${res.cap} 词），暂无超额 L3+ 词需移动`);
    }
    if (typeof renderAll === 'function') renderAll();
    return res;
  }

  function runSrsBacklogUndoFromUi() {
    if (typeof undoSmoothUpcomingSrsBacklog !== 'function') return null;
    const res = undoSmoothUpcomingSrsBacklog();
    if (!res) return null;
    if (res.restoredCount > 0) {
      const skipNote = res.skippedStudiedCount > 0 ? `（保留 ${res.skippedStudiedCount} 个平摊后已新学词条）` : '';
      showToast(`已撤销上次错峰/回拉调整，恢复 ${res.restoredCount} 词的原到期日${skipNote}`);
      if (typeof window !== 'undefined' && typeof window.__reinitActiveDueTrainers === 'function') {
        window.__reinitActiveDueTrainers();
      }
    } else {
      showToast('暂无可撤销的错峰/回拉快照');
    }
    if (typeof renderAll === 'function') renderAll();
    return res;
  }

  function runOverDeferredL3PullBackFromUi(opts) {
    if (typeof pullBackOverDeferredL3Srs !== 'function') return null;
    const res = pullBackOverDeferredL3Srs(opts || {});
    if (!res) return null;
    if (res.movedCount > 0) {
      const beforeMax = Number(res.beforeMaxInterval) || 0;
      const afterMax = Number(res.afterMaxInterval) || 0;
      const remaining = Math.max(0, Number(res.remainingCount) || 0);
      let detailTail = '';
      if (beforeMax > 0 && afterMax > 0 && afterMax < beforeMax) {
        detailTail = `（最远间隔 ${beforeMax}→${afterMax} 天${remaining > 0 ? `，另有 ${remaining} 词待后续空位再回拉` : ''}）`;
      } else if (remaining > 0) {
        detailTail = `（仍有 ${remaining} 词待后续空位再回拉）`;
      }
      showToast(`已回拉 ${res.movedCount} 个过远 L3 词至近 7 天空位${detailTail}，可随时点「↩ 撤销」恢复`);
      if (typeof window !== 'undefined' && typeof window.__reinitActiveDueTrainers === 'function') {
        window.__reinitActiveDueTrainers();
      }
    } else {
      showToast('近 7 天可用空位已满或暂无可回拉的过远 L3 词（不挤占今日与休整/保底日）');
    }
    if (typeof renderAll === 'function') renderAll();
    return res;
  }

  function renderOverDeferredL3StripHtml(data, opts) {
    if (typeof inspectOverDeferredL3Srs !== 'function') return '';
    const o = (opts && typeof opts === 'object') ? opts : {};
    const info = inspectOverDeferredL3Srs(data, o.inspectOpts);
    const odCount = Number(info && info.count) || 0;
    const dryMoved = (info && info.dryRunMovedCount !== undefined)
      ? (Number(info.dryRunMovedCount) || 0)
      : odCount;
    const canPullBack = Boolean(
      info &&
      odCount > 0 &&
      (info.canPullBack !== undefined ? info.canPullBack : (dryMoved > 0)) &&
      dryMoved > 0
    );
    const canUndo = typeof hasSmoothUndoSnapshot === 'function' && hasSmoothUndoSnapshot();
    const undoMeta = canUndo && typeof getSmoothUndoMeta === 'function' ? getSmoothUndoMeta() : null;
    if (!canPullBack && !canUndo) return '';
    if (!canPullBack && canUndo && odCount === 0 && !isPullbackUndoMeta(undoMeta)) return '';

    const pullBtnId = o.pullBtnId || 'btn-pullback-l3';
    const undoBtnId = o.undoBtnId || 'btn-pullback-l3-undo';
    const eDue = info && info.earliestDue ? String(info.earliestDue).slice(5) : '';
    const lDue = info && info.latestDue ? String(info.latestDue).slice(5) : '';
    const rangeTxt = (eDue && lDue) ? (eDue === lDue ? `，${eDue}` : `，${eDue}–${lDue}`) : '';
    const modShort = { listening: '听', reading: '读', writing: '写', speaking: '说' };
    const modBits = (info && info.byMod)
      ? PACING_MOD_ORDER.filter(m => (Number(info.byMod[m]) || 0) > 0).map(m => `${modShort[m]} ${info.byMod[m]}`)
      : [];
    const modTail = modBits.length ? `（${modBits.join(' · ')}）` : '';
    const draftHint = (canPullBack && o.hasUnsavedDraft)
      ? `<div class="sp-smooth-draft-note">💡 已修改上限、考期或冲刺期，请先点击「保存计划」生效后再执行回拉。</div>`
      : '';
    const textHtml = canPullBack
      ? `<strong>🧲 检测到 ${odCount} 个 L3 词距上次学习已超 7 天</strong>${escapeHtml(modTail)}（最远 ${Number(info.maxIntervalDays) || 8} 天${escapeHtml(rangeTxt)}），可按需回拉 ${dryMoved} 词到近 7 天空位（不挤占今日与休整/保底日）。`
      : (odCount > 0
        ? `<strong>🧲 检测到 ${odCount} 个 L3 词距上次学习已超 7 天</strong>${escapeHtml(modTail)}（最远 ${Number(info.maxIntervalDays) || 8} 天${escapeHtml(rangeTxt)}）· 近7天槽位已满，暂无可回拉空位。`
        : `<strong>✓ 已完成过远 L3 词回拉</strong>，可随时撤销恢复原到期日（已新学词条不受影响）。`);
    const pullBtnHtml = canPullBack
      ? `<button type="button" class="btn btn-sm" id="${escapeHtml(pullBtnId)}">🧲 回拉过远 L3 词 (${dryMoved}词)</button>`
      : '';
    const undoBtnHtml = canUndo
      ? `<button type="button" class="btn btn-sm" id="${escapeHtml(undoBtnId)}">${escapeHtml(formatSmoothUndoBtnLabel(undoMeta))}</button>`
      : '';
    return `
      <div class="over-deferred-strip" role="region" aria-label="历史过远 L3 词按需回拉">
        <div class="over-deferred-text">
          ${textHtml}
        </div>
        ${draftHint}
        <div class="over-deferred-actions">
          ${pullBtnHtml}
          ${undoBtnHtml}
        </div>
      </div>
    `;
  }

  function launchSpeakingStudioDirect(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const returnTo = o.returnTo || { mod: 'focus', view: 'notes', label: '今日学习' };
    if (typeof setTrainerReturnTarget === 'function') {
      setTrainerReturnTarget(returnTo);
    }
    if (typeof trainerState !== 'undefined' && trainerState && trainerState.speaking) {
      trainerState.speaking.mode = 'studio';
      trainerState.speaking.previewOpen = false;
      trainerState.speaking.flashPreviewOpen = false;
      trainerState.speaking._isReadyLobby = false;
      trainerState.speaking._pendingLobby = false;
    }
    if (typeof navigateTo === 'function') {
      navigateTo('speaking', 'train', { skipLobby: true });
    }
    return true;
  }

  function launchDueReviewForModule(mod, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const freshData = getMergedData();
    const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' }[targetMod] || targetMod;
    const returnTo = o.returnTo || { mod: 'focus', view: 'notes', label: '今日学习' };
    const openLobby = o.openLobby === true;
    const aheadDays = Math.max(0, Math.min(7, Math.round(Number(o.aheadDays) || 0)));
    const aheadMode = (aheadDays > 0 && o.aheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined';
    const partOpts = aheadDays > 0 ? { aheadDays, aheadMode } : undefined;
    const part = typeof getDailyReviewPartition === 'function' ? getDailyReviewPartition(freshData, targetMod, partOpts) : null;
    const reqCnt = part ? part.requiredCount : (typeof getDueSrsList === 'function' ? getDueSrsList(freshData, targetMod, partOpts).length : 0);

    if (typeof setTrainerReturnTarget === 'function') {
      setTrainerReturnTarget(returnTo);
    }
    const getDueSz = m => {
      const rawSz = (typeof getModDueChunkMeta === 'function' && typeof trainerState !== 'undefined' && trainerState && trainerState[m])
        ? getModDueChunkMeta(m, trainerState[m]).chunkSize
        : 8;
      return reqCnt > 0 ? Math.min(rawSz, reqCnt) : rawSz;
    };
    const aheadToast = aheadDays > 0
      ? (aheadMode === 'tomorrow_only'
        ? `已进入${modCn}仅清明日到期队列（明日到期 ${reqCnt} 词），不与今日缓冲争抢槽位`
        : `已进入${modCn}提前清明日复习队列（+${aheadDays}天 · 共 ${reqCnt} 词）`)
      : '';
    if (targetMod === 'listening' && typeof trainerState !== 'undefined' && trainerState.listening) {
      trainerState.listening.source = 'due';
      trainerState.listening.dueAheadDays = aheadDays;
      trainerState.listening.dueAheadMode = aheadMode;
      trainerState.listening.dueChunkIdx = 0;
      trainerState.listening.dueIncludeBuffered = false;
      trainerState.listening.manualSourceLock = true;
      if (typeof initListeningQueue === 'function') initListeningQueue(freshData, { dueChunkIdx: 0 });
      if (openLobby && typeof openTrainerReadyLobby === 'function') {
        openTrainerReadyLobby('listening', { force: true });
      } else {
        trainerState.listening.previewOpen = false;
        trainerState.listening._isReadyLobby = false;
        trainerState.listening._pendingLobby = false;
      }
      navigateTo('listening', 'train', { skipLobby: !openLobby });
      showToast(o.toastMsg || aheadToast || `已进入${modCn}今日急需复习队列（${reqCnt} 词 · 每块 ${getDueSz('listening')} 词），完成后可一键续刷今日新词`);
      return true;
    }
    if (targetMod === 'reading' && typeof trainerState !== 'undefined' && trainerState.reading) {
      trainerState.reading.mode = 'vocab';
      trainerState.reading.source = 'due';
      trainerState.reading.dueAheadDays = aheadDays;
      trainerState.reading.dueAheadMode = aheadMode;
      trainerState.reading.dueChunkIdx = 0;
      trainerState.reading.dueIncludeBuffered = false;
      trainerState.reading.manualSourceLock = true;
      if (typeof initReadingVocab === 'function') initReadingVocab(freshData, { dueChunkIdx: 0 });
      if (openLobby && typeof openTrainerReadyLobby === 'function') {
        openTrainerReadyLobby('reading', { force: true });
      } else {
        trainerState.reading.previewOpen = false;
        trainerState.reading._isReadyLobby = false;
        trainerState.reading._pendingLobby = false;
      }
      navigateTo('reading', 'train', { skipLobby: !openLobby });
      showToast(o.toastMsg || aheadToast || `已进入${modCn}今日急需复习队列（${reqCnt} 词 · 每块 ${getDueSz('reading')} 词），完成后可一键续刷今日新词`);
      return true;
    }
    if (targetMod === 'writing' && typeof trainerState !== 'undefined' && trainerState.writing) {
      trainerState.writing.mode = 'collocation';
      trainerState.writing.source = 'due';
      trainerState.writing.dueAheadDays = aheadDays;
      trainerState.writing.dueAheadMode = aheadMode;
      trainerState.writing.dueChunkIdx = 0;
      trainerState.writing.chunkIdx = 0;
      trainerState.writing.dueIncludeBuffered = false;
      trainerState.writing.manualSourceLock = true;
      if (typeof initWritingCollocations === 'function') initWritingCollocations(freshData);
      if (openLobby && typeof openTrainerReadyLobby === 'function') {
        openTrainerReadyLobby('writing', { force: true });
      } else {
        trainerState.writing.previewOpen = false;
        trainerState.writing._isReadyLobby = false;
        trainerState.writing._pendingLobby = false;
      }
      navigateTo('writing', 'train', { skipLobby: !openLobby });
      showToast(o.toastMsg || aheadToast || `已进入${modCn}今日急需复习队列（${reqCnt} 词 · 每块 ${getDueSz('writing')} 词），完成后可一键续刷今日新词`);
      return true;
    }
    if (targetMod === 'speaking' && typeof trainerState !== 'undefined' && trainerState.speaking) {
      trainerState.speaking.mode = 'flash';
      trainerState.speaking.flashSource = 'due';
      trainerState.speaking.dueAheadDays = aheadDays;
      trainerState.speaking.dueAheadMode = aheadMode;
      trainerState.speaking.dueChunkIdx = 0;
      trainerState.speaking.flashChunkIdx = 0;
      trainerState.speaking.dueIncludeBuffered = false;
      trainerState.speaking.flashDueIncludeBuffered = false;
      trainerState.speaking.manualSourceLock = true;
      if (typeof initSpeakingFlashQueue === 'function') initSpeakingFlashQueue(freshData, { openPreview: openLobby });
      if (openLobby && typeof openTrainerReadyLobby === 'function') {
        openTrainerReadyLobby('speaking', { force: true });
      } else {
        trainerState.speaking.flashPreviewOpen = false;
        trainerState.speaking.previewOpen = false;
        trainerState.speaking._isReadyLobby = false;
        trainerState.speaking._pendingLobby = false;
      }
      navigateTo('speaking', 'train', { skipLobby: !openLobby });
      showToast(o.toastMsg || aheadToast || `已进入${modCn}极速词块待复习队列（${reqCnt} 词 · 每块 ${getDueSz('speaking')} 词），完成后可一键续刷今日新词`);
      return true;
    }
    jumpToModuleCheckpoint(targetMod, 'train', { openLobby, returnTo });
    return false;
  }

  function launchWeakReviewForModule(mod) {
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' }[targetMod] || targetMod;
    return launchDueReviewForModule(targetMod, {
      openLobby: false,
      returnTo: { mod: 'focus', view: 'notes', label: '今日学习' },
      toastMsg: targetMod === 'speaking'
        ? `已载入${modCn} L1 生疏/待复习词块队列，直接开练`
        : `已载入${modCn} L1 生疏/待复习错词队列，直接开练`
    });
  }

  function renderFocusDashboard(data) {
    const dueAll = getDueSrsList(data);
    const srsVals = Object.values(data.srs || {});
    const weakCnt = srsVals.filter(e => e && e.level === 1).length;
    const fuzzyCnt = srsVals.filter(e => e && e.level === 2).length;
    const solidCnt = srsVals.filter(e => e && (e.level || 0) >= 3).length;
    const masterCnt = srsVals.filter(e => e && (e.level || 0) >= 5).length;
    const pendingNotes = data.notes.filter(n => !data.masteredSet.has(n.id));

    const pacing = computePacingMetrics(data);

    const dueSlice = dueAll.slice(0, 30);
    const modShortName = m => (data.modules[m] && data.modules[m].shortName) || m;

    const srsQueueHtml = `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong class="focus-section-title">6 档自适应艾宾浩斯 SRS 待温习词条</strong>
            <div class="focus-hm-sub">L1 生疏(0d) · L2 模糊(1d) · L3 初牢(4d) · L4 稳固(7d) · L5 熟练(15d) · L6 精通(30d)</div>
          </div>
          <div class="srs-summary-pills">
            <span class="srs-pill p-weak">生疏 ${weakCnt}</span>
            <span class="srs-pill p-fuzzy">模糊 ${fuzzyCnt}</span>
            <span class="srs-pill p-solid">已巩固 ${solidCnt}（熟练+ ${masterCnt}）</span>
          </div>
        </div>
        ${dueSlice.length ? `
          <div class="pack-items-card focus-no-shadow">
            ${dueSlice.map((entry, idx) => `
              <div class="pack-item-row">
                <span class="pack-idx">${String(idx + 1).padStart(2, '0')}</span>
                <div class="pack-word-cell">
                  <div class="pack-word-line">
                    <span class="pack-word">${escapeHtml(entry.w)}</span>
                    <span class="kind-pill">${escapeHtml(modShortName(entry.mod))}</span>
                    <span class="kind-pill">${escapeHtml(SRS_TIER_LABELS[entry.level || 1] || 'L1')}</span>
                    ${supportsTTS ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(entry.w)}">🔊 朗读</button>` : ''}
                    <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(entry.w)}" title="查牛津离线词典">📖</button>
                  </div>
                  <div class="pack-sub-meta">
                    ${entry.level === 1 ? '生疏 · 需今日温习' : `到期日 ${escapeHtml(entry.due || '')}`}${entry.wrong ? ` · 错拼/误认 ${entry.wrong} 次` : ''}
                    ${(entry.recentTypos && entry.recentTypos.length) ? ` · 曾误拼：${escapeHtml(entry.recentTypos.join(' / '))}` : ''}
                  </div>
                </div>
                <div class="pack-meaning-cell">${entry.m ? (typeof formatVocabMeaning === 'function' ? formatVocabMeaning(entry.m, 'inline', { w: entry.w, word: entry.w, k: entry.k || (String(entry.w || '').includes(' ') ? 'phrase' : 'word'), kind: entry.k || (String(entry.w || '').includes(' ') ? 'phrase' : 'word') }) : escapeHtml(entry.m)) : '（去对应专项训练查看完整解析）'}</div>
                <div class="srs-group">
                  <button type="button" class="srs-btn srs-1 ${entry.level === 1 ? 'active' : ''}" data-focus-srs="1" data-srs-mod="${escapeHtml(entry.mod)}" data-srs-w="${escapeHtml(entry.w)}" data-srs-m="${escapeHtml(entry.m || '')}">生疏</button>
                  <button type="button" class="srs-btn srs-2 ${entry.level === 2 ? 'active' : ''}" data-focus-srs="2" data-srs-mod="${escapeHtml(entry.mod)}" data-srs-w="${escapeHtml(entry.w)}" data-srs-m="${escapeHtml(entry.m || '')}">模糊</button>
                  <button type="button" class="srs-btn srs-3 ${(entry.level || 0) >= 3 ? 'active' : ''}" data-focus-srs="3" data-srs-mod="${escapeHtml(entry.mod)}" data-srs-w="${escapeHtml(entry.w)}" data-srs-m="${escapeHtml(entry.m || '')}">牢记</button>
                </div>
              </div>
            `).join('')}
          </div>
          ${dueAll.length > 30 ? `<div class="focus-srs-more">仅展示最优先的 30 条，共 ${dueAll.length} 条待温习词条。</div>` : ''}
        ` : `
          <div class="empty-state focus-empty-compact">
            <h3>当前暂无到期的 SRS 薄弱词条</h3>
            <p>打开任意模块的「🎯 专项训练」或「🖥️ 考场真卷 / 笔记抽测」，系统会自动为你排程 6 档艾宾浩斯温习队列。</p>
            <div class="focus-empty-actions">
              <button type="button" class="btn btn-accent-soft btn-sm" data-jump-train="listening">🎧 立即测听力高频 60 词</button>
              <button type="button" class="btn btn-sm" data-jump-exam="reading">${hasCdIeltsRealExamAvailable(data) ? '🖥️ 立即进阅读真卷考场' : '📖 立即进阅读仿真考场'}</button>
            </div>
          </div>
        `}
      </section>
    `;

    const pendingNotesHtml = `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong class="focus-section-title">待复习练习精析（${pendingNotes.length}）</strong>
            <div class="focus-hm-sub">支持一键直达「考场作答模式」或回看「考官精析」</div>
          </div>
        </div>
        ${pendingNotes.length ? `
          <div class="card-stack focus-notes-stack">
            ${pendingNotes.slice(0, 10).map(n => `
              <div class="compact-row focus-note-row" data-jump-note-mod="${escapeHtml(n.module)}" data-jump-note-id="${escapeHtml(n.id)}">
                <div class="compact-row-left">
                  <span class="card-id">${escapeHtml(n.id)}</span>
                  <span class="kind-pill">${escapeHtml(modShortName(n.module))}</span>
                  <span class="compact-title">${escapeHtml(n.title)}</span>
                </div>
                <div class="focus-note-actions">
                  <button type="button" class="btn btn-accent-soft btn-sm" data-focus-exam-note="${escapeHtml(n.id)}">📝 考场作答</button>
                  <span class="focus-note-link">精析 →</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="focus-all-mastered">所有练习精析均已标记为「已掌握」！可以继续粘贴新练习或开启 CD-IELTS 仿真模考。</div>`}
      </section>
    `;

    const fmtKbd = lbl => (typeof formatShortcutLabel === 'function' ? formatShortcutLabel(lbl) : lbl);
    const kbdTips = `
      <span><span class="kbd-key">${escapeHtml(fmtKbd('Ctrl+K'))}</span>全局快查</span>
      <span><span class="kbd-key">${escapeHtml(fmtKbd('Alt+D'))}</span>离线词典</span>
      <span><span class="kbd-key">${escapeHtml(fmtKbd('Alt+N'))}</span>随手记笔记</span>
      <span><span class="kbd-key">${escapeHtml(fmtKbd('Alt+0~5'))}</span>切科/考场</span>
      <span><span class="kbd-key">[</span>收起/展开侧栏</span>
      <span><span class="kbd-key">${escapeHtml(fmtKbd('Esc'))}</span>训练中暂停/退出</span>
    `;

    const stToday = data.todayStats || { done: 0, goal: 25 };
    const kbCardsSummaryAll = (data.knowledge || []).filter(k => k && k.type !== 'tips');
    const kbMemSummary = (data && data.kbMemory) || {};
    const kbMasteredSummary = kbCardsSummaryAll.filter(k => kbMemSummary[k.id] && kbMemSummary[k.id].mastered).length;
    const reqDueSummary = typeof pacing.dueReviewCount === 'number' ? pacing.dueReviewCount : dueAll.length;
    const bufDueSummary = Math.max(0, Number(pacing.dueBufferedCount) || 0);
    const lightDueTargetSum = pacing.isLightDay
      ? Object.values((pacing && pacing.checkpoints) || {}).reduce((s, cp) => s + (Number(cp && cp.dueAtStartOfDay) || 0), 0)
      : 0;
    const todayDoneSummaryPart = pacing.isOffDay
      ? (stToday.done > 0 ? `今日休整 · 已选练 ${stToday.done} 次` : '今日休整 · 无强制目标')
      : (pacing.isLightDay
        ? (lightDueTargetSum > 0 ? `今日保底已练 ${stToday.done}/${lightDueTargetSum}` : (stToday.done > 0 ? `今日保底已练 ${stToday.done} 次` : '今日保底 · 0 急需'))
        : `今日已练 ${stToday.done}/${stToday.goal}`);
    const analyticsSummary = `${todayDoneSummaryPart} · SRS 待温习 ${reqDueSummary} 词${bufDueSummary > 0 ? ` (+${bufDueSummary} 缓冲)` : ''} · 待复习精析 ${pendingNotes.length} 篇${kbCardsSummaryAll.length ? ` · 知识卡熟记 ${kbMasteredSummary}/${kbCardsSummaryAll.length}` : ''}`;
    const analyticsDrawerHtml = `
      <details class="focus-drawer" id="focus-drawer-analytics"${focusAnalyticsDrawerOpen ? ' open' : ''}>
        <summary class="focus-drawer-summary">
          <span class="fds-title">📊 今日明细、学习热力图与待复习清单</span>
          <span class="fds-meta">${escapeHtml(analyticsSummary)}</span>
          <span class="fds-caret" aria-hidden="true">▾</span>
        </summary>
        <div class="focus-drawer-body">
          ${renderTodayProgressBar(data, true, kbdTips, pacing)}
          ${renderHeatmapAndBalance(data)}
          ${srsQueueHtml}
          ${pendingNotesHtml}
        </div>
      </details>
    `;

    return renderEmptyServerGuideBanner(data) + renderPacingSection(data, pacing) + renderFocusPinnedDigest(data) + analyticsDrawerHtml;
  }

  function bindFocusDashboard(container) {
    const emptyGuideImportBtn = document.getElementById('btn-empty-guide-import');
    if (emptyGuideImportBtn) {
      emptyGuideImportBtn.addEventListener('click', () => {
        if (typeof window !== 'undefined' && typeof window.openSyncPackImportPicker === 'function') {
          window.openSyncPackImportPicker('merge');
        } else {
          const inp = document.getElementById('import-file-input');
          if (inp) inp.click();
        }
      });
    }
    const emptyGuideCloseBtn = document.getElementById('btn-empty-guide-close');
    if (emptyGuideCloseBtn) {
      emptyGuideCloseBtn.addEventListener('click', () => {
        emptyServerGuideDismissed = true;
        const banner = document.getElementById('empty-server-guide-banner');
        if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
      });
    }

    const roadmapDrawer = document.getElementById('focus-drawer-roadmap');
    if (roadmapDrawer) {
      roadmapDrawer.addEventListener('toggle', () => {
        focusRoadmapDrawerOpen = roadmapDrawer.open;
      });
    }
    const analyticsDrawer = document.getElementById('focus-drawer-analytics');
    if (analyticsDrawer) {
      analyticsDrawer.addEventListener('toggle', () => {
        focusAnalyticsDrawerOpen = analyticsDrawer.open;
      });
    }

    const focusReturnTo = { mod: 'focus', view: 'notes', label: '今日学习' };
    const fqrResumeBtn = document.getElementById('btn-fqr-resume');
    if (fqrResumeBtn) {
      fqrResumeBtn.addEventListener('click', () => {
        const mod = fqrResumeBtn.dataset.fqrMod || 'listening';
        const packId = fqrResumeBtn.dataset.fqrPack || '';
        if (mod === 'speaking' && fqrResumeBtn.dataset.fqrSpeakingStudio === '1') {
          launchSpeakingStudioDirect({ returnTo: focusReturnTo });
          return;
        }
        if (packId && typeof launchTrainerForPack === 'function') {
          launchTrainerForPack(mod, packId, { openLobby: true, returnTo: focusReturnTo });
        } else {
          jumpToModuleCheckpoint(mod, 'train', { openLobby: true, returnTo: focusReturnTo });
        }
      });
    }
    container.querySelectorAll('[data-fqr-weak-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        launchWeakReviewForModule(btn.dataset.fqrWeakMod);
      });
    });

    const focusPinDetails = document.getElementById('focus-pinned-digest');
    if (focusPinDetails) {
      focusPinDetails.addEventListener('toggle', () => {
        focusPinnedOpen = focusPinDetails.open;
      });
    }
    container.querySelectorAll('[data-focus-pin-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        focusPinnedModFilter = btn.dataset.focusPinMod || 'all';
        focusPinnedOpen = true;
        renderAll();
      });
    });
    const focusPinAddBtn = document.getElementById('btn-focus-pin-add');
    if (focusPinAddBtn) {
      focusPinAddBtn.addEventListener('click', () => {
        if (typeof openQuickNoteModal === 'function') {
          openQuickNoteModal({
            mode: 'tip',
            mod: MODULE_ORDER.includes(focusPinnedModFilter) ? focusPinnedModFilter : 'listening'
          });
        }
      });
    }
    container.querySelectorAll('[data-focus-pin-jump]').forEach(row => {
      row.addEventListener('click', () => {
        const mod = row.dataset.focusPinJump;
        const kbId = row.dataset.focusPinKb;
        if (MODULE_ORDER.includes(mod)) {
          navigateTo(mod, 'kb');
          if (kbId) {
            setTimeout(() => {
              const el = document.querySelector(`.kb-card[data-kb-id="${kbId}"]`);
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 30);
          }
        }
      });
    });

    const planBtn = document.getElementById('btn-open-study-plan');
    if (planBtn) planBtn.addEventListener('click', openStudyPlanModal);

    const leaveBtn = document.getElementById('btn-open-leave-popover');
    if (leaveBtn) leaveBtn.addEventListener('click', openLeaveOverrideModal);

    const smoothPeakBtn = document.getElementById('btn-focus-smooth-peaks');
    if (smoothPeakBtn) {
      smoothPeakBtn.addEventListener('click', () => {
        runSrsBacklogSmoothingFromUi();
      });
    }
    const undoSmoothBtn = document.getElementById('btn-focus-undo-smooth');
    if (undoSmoothBtn) {
      undoSmoothBtn.addEventListener('click', () => {
        runSrsBacklogUndoFromUi();
      });
    }
    const reviewAheadBtn = document.getElementById('btn-focus-review-ahead');
    if (reviewAheadBtn) {
      reviewAheadBtn.addEventListener('click', () => {
        const mod = reviewAheadBtn.dataset.reviewAheadMod || 'listening';
        const aheadMode = reviewAheadBtn.dataset.reviewAheadMode || 'combined';
        launchDueReviewForModule(mod, { aheadDays: 1, aheadMode, openLobby: false, returnTo: focusReturnTo });
      });
    }
    container.querySelectorAll('[data-quick-today-override]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.quickTodayOverride;
        if (typeof setDayOverride === 'function') {
          setDayOverride(getTodayIso(), mode === 'normal' ? null : mode);
        }
      });
    });

    const wbReanchorBtn = document.getElementById('btn-wb-reanchor');
    if (wbReanchorBtn) {
      wbReanchorBtn.addEventListener('click', () => {
        if (typeof reanchorStudyPlanFromToday === 'function') {
          reanchorStudyPlanFromToday();
        }
      });
    }
    const wbMarkOffBtn = document.getElementById('btn-wb-mark-off');
    if (wbMarkOffBtn) {
      wbMarkOffBtn.addEventListener('click', () => {
        const freshData = getMergedData();
        const snapNow = computeAdaptivePacingSnapshot(freshData);
        const missed = Array.isArray(snapNow.recentMissedDays) ? snapNow.recentMissedDays : [];
        if (!missed.length) return;
        const patch = {};
        missed.forEach(iso => { patch[iso] = 'off'; });
        if (typeof setDayOverridesBatch === 'function') {
          setDayOverridesBatch(patch, { silent: true });
        }
        const postSnap = computeAdaptivePacingSnapshot(getMergedData());
        renderAll();
        showToast(`已将 ${missed.length} 天未打卡日补标为休整日，连续打卡连击已保护（当前 ${postSnap.streakDays} 天）！`);
      });
    }
    const wbSmoothBtn = document.getElementById('btn-wb-smooth-peaks');
    if (wbSmoothBtn) {
      wbSmoothBtn.addEventListener('click', () => {
        runSrsBacklogSmoothingFromUi();
      });
    }
    const wbUndoSmoothBtn = document.getElementById('btn-wb-undo-smooth');
    if (wbUndoSmoothBtn) {
      wbUndoSmoothBtn.addEventListener('click', () => {
        runSrsBacklogUndoFromUi();
      });
    }
    const wbDismissBtn = document.getElementById('btn-wb-dismiss');
    if (wbDismissBtn) {
      wbDismissBtn.addEventListener('click', () => {
        const banner = document.getElementById('welcome-back-recovery-banner');
        const sig = banner ? String(banner.dataset.missedSig || '').trim() : '';
        if (sig && typeof saveUiMemory === 'function') {
          saveUiMemory({ dismissedRecoverySig: sig });
        }
        if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
      });
    }

    container.querySelectorAll('[data-cap-stage-mod]').forEach(sel => {
      sel.addEventListener('change', () => {
        const mod = sel.dataset.capStageMod;
        if (typeof setModuleCapabilityStage === 'function' && mod) {
          setModuleCapabilityStage(mod, sel.value);
        }
      });
    });
    container.querySelectorAll('[data-open-mock-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.openMockMod || 'listening';
        const mode = btn.dataset.openMockMode || 'exam';
        if (typeof openCdIeltsExamHall === 'function') openCdIeltsExamHall({ module: mod, mode });
        else if (window.__IELTS_STAGE_API__) window.__IELTS_STAGE_API__.openExamHall({ module: mod, mode });
      });
    });
    container.querySelectorAll('[data-open-mock-random]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.openMockMode || 'exam';
        if (typeof openCdIeltsExamHall === 'function') openCdIeltsExamHall({ random: true, mode });
        else if (window.__IELTS_STAGE_API__) window.__IELTS_STAGE_API__.openExamHall({ random: true, mode });
      });
    });
    container.querySelectorAll('[data-open-mock-hall]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof openCdIeltsExamHall === 'function') openCdIeltsExamHall({});
        else if (window.__IELTS_STAGE_API__) window.__IELTS_STAGE_API__.openExamHall({});
      });
    });

    const applyAdviceBtn = document.getElementById('btn-apply-post-mock-advice');
    if (applyAdviceBtn) {
      applyAdviceBtn.addEventListener('click', () => {
        const freshData = getMergedData();
        const curSnap = computeAdaptivePacingSnapshot(freshData);
        const adviceObj = curSnap && curSnap.postMockPathAdvice;
        if (!adviceObj || !adviceObj.patch) return;
        const curPlan = getStudyPlan(freshData);
        const nextPatch = { ...adviceObj.patch };
        saveStudyPlan({ ...curPlan, ...nextPatch });
        if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
        renderAll();
        showToast(`已采纳考后路径微调：${adviceObj.actionLabel || adviceObj.title}`);
      });
    }
    const dismissAdviceBtn = document.getElementById('btn-dismiss-post-mock-advice');
    if (dismissAdviceBtn) {
      dismissAdviceBtn.addEventListener('click', () => {
        const advId = (dismissAdviceBtn.dataset.adviceId || '').trim();
        if (advId && typeof saveUiMemory === 'function') {
          saveUiMemory({ dismissedAdviceSig: advId });
        }
        renderAll();
        showToast('已忽略当前考后路径建议，后续有新模考记录时将重新评估');
      });
    }

    container.querySelectorAll('[data-quick-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        const curPlan = getStudyPlan(getMergedData());
        saveStudyPlan({ ...curPlan, vocabScope: btn.dataset.quickScope, scopeOverrides: {} });
        if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
        renderAll();
        showToast(`已切换序贯词库路径为：${VOCAB_SCOPE_PATH_LABELS[btn.dataset.quickScope] || btn.dataset.quickScope}`);
      });
    });

    container.querySelectorAll('[data-expand-mod-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.expandModScope;
        const nextScope = btn.dataset.nextScope;
        if (typeof setModuleScopeOverride === 'function' && mod && nextScope) {
          setModuleScopeOverride(mod, nextScope);
        }
      });
    });

    container.querySelectorAll('[data-escape-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.escapeAction;
        const val = btn.dataset.escapeVal;
        const freshData = getMergedData();
        const curPlan = getStudyPlan(freshData);
        if (act === 'shrink-scope' && val) {
          saveStudyPlan({ ...curPlan, vocabScope: val, scopeOverrides: {} });
          if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
          renderAll();
          showToast(`已将全局词库范围收束至 ${val}，每日负荷已重新测算！`);
        } else if (act === 'raise-budget' && Number(val) > 0) {
          const snapNow = computeAdaptivePacingSnapshot(freshData);
          const nextNum = Number(val);
          const budgetPatch = snapNow.dayType === 'weekend'
            ? { weekdayMinutes: curPlan.weekdayMinutes, weekendMinutes: Math.max(curPlan.weekendMinutes, nextNum) }
            : { weekdayMinutes: Math.max(curPlan.weekdayMinutes, nextNum), weekendMinutes: curPlan.weekendMinutes };
          saveStudyPlan({ ...curPlan, ...budgetPatch });
          renderAll();
          showToast(`已将${snapNow.dayType === 'weekend' ? '周末' : '工作日'}可用时长上调至 ${nextNum} 分钟！`);
        } else if (act === 'raise-days' && Number(val) > 0) {
          saveStudyPlan({ ...curPlan, studyDaysPerWeek: Number(val) });
          renderAll();
          showToast(`已将每周学习天数调至 ${val} 天！`);
        } else if (act === 'trim-sprint' && val !== '') {
          saveStudyPlan({ ...curPlan, sprintBufferDays: Number(val) });
          renderAll();
          showToast(`已将考前冲刺缓冲调至 ${val} 天，已腾出更多词库学习日！`);
        }
      });
    });

    container.querySelectorAll('[data-sprint-trim-days]').forEach(btn => {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.sprintTrimDays);
        if (!isNaN(days) && days >= 0) {
          const curPlan = getStudyPlan(getMergedData());
          saveStudyPlan({ ...curPlan, sprintBufferDays: days, _keepStartDate: true });
          if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
          renderAll();
          showToast(`已将冲刺缓冲缩减至 ${days} 天，腾出时间完成 T1 核心词收尾！`);
        }
      });
    });
    container.querySelectorAll('[data-sprint-keep-mock]').forEach(btn => {
      btn.addEventListener('click', () => {
        const curPlan = getStudyPlan(getMergedData());
        const examIso = (curPlan && curPlan.examDate) ? String(curPlan.examDate).trim() : '';
        sprintT1BannerDismissedExamDate = examIso || '__session__';
        if (typeof saveUiMemory === 'function' && examIso) {
          saveUiMemory({ sprintT1DismissedExamDate: examIso });
        }
        renderAll();
        showToast('已确认保持冲刺全真模考模式（专注错词收口 + 计时模考）');
      });
    });

    container.querySelectorAll('[data-cp-jump-speaking-studio]').forEach(btn => {
      btn.addEventListener('click', () => {
        launchSpeakingStudioDirect({ returnTo: focusReturnTo });
      });
    });

    container.querySelectorAll('[data-cp-jump-due]').forEach(btn => {
      btn.addEventListener('click', () => {
        launchDueReviewForModule(btn.dataset.cpJumpDue, {
          openLobby: false,
          returnTo: focusReturnTo
        });
      });
    });

    container.querySelectorAll('[data-cp-jump-train]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.cpJumpTrain;
        const freshData = getMergedData();
        const part = typeof getDailyReviewPartition === 'function' ? getDailyReviewPartition(freshData, mod) : null;
        if (part && part.requiredCount > 0) {
          launchDueReviewForModule(mod, {
            openLobby: false,
            returnTo: focusReturnTo
          });
          return;
        }
        if (mod === 'speaking' && typeof trainerState !== 'undefined' && trainerState.speaking) {
          trainerState.speaking.mode = 'flash';
          trainerState.speaking.flashSource = 'pack';
        }
        jumpToModuleCheckpoint(mod, 'train', {
          openLobby: true,
          returnTo: focusReturnTo
        });
      });
    });
    container.querySelectorAll('[data-cp-jump-exam]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.cpJumpExam;
        if (hasCdIeltsRealExamAvailable(getMergedData())) {
          openFocusRealExamEntry(mod);
        } else {
          openExamSession(mod, 'bundle');
        }
      });
    });
    container.querySelectorAll('[data-cp-jump-drill-exam]').forEach(btn => {
      btn.addEventListener('click', () => {
        openExamSession(btn.dataset.cpJumpDrillExam, 'bundle');
      });
    });

    container.querySelectorAll('[data-pacing-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.pacingMod;
        if (btn.dataset.pacingAct === 'exam') {
          if (hasCdIeltsRealExamAvailable(getMergedData())) {
            openFocusRealExamEntry(mod);
          } else {
            openExamSession(mod, 'bundle');
          }
        } else {
          jumpToModuleCheckpoint(mod, 'train', {
            openLobby: true,
            returnTo: { mod: 'focus', view: 'notes', label: '今日学习' }
          });
        }
      });
    });

    container.querySelectorAll('[data-hm-days]').forEach(btn => {
      btn.addEventListener('click', () => {
        heatmapRangeDays = Number(btn.dataset.hmDays) === 90 ? 90 : 28;
        renderAll();
      });
    });

    container.querySelectorAll('[data-set-goal]').forEach(btn => {
      btn.addEventListener('click', () => setDailyGoal(Number(btn.dataset.setGoal)));
    });
    container.querySelectorAll('[data-jump-exam]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.jumpExam;
        if (hasCdIeltsRealExamAvailable(getMergedData())) {
          openFocusRealExamEntry(mod);
        } else {
          openExamSession(mod, 'bundle');
        }
      });
    });
    container.querySelectorAll('[data-jump-train]').forEach(btn => {
      btn.addEventListener('click', () => jumpToModuleCheckpoint(btn.dataset.jumpTrain, 'train'));
    });
    container.querySelectorAll('[data-jump-packs]').forEach(btn => {
      btn.addEventListener('click', () => jumpToModuleCheckpoint(btn.dataset.jumpPacks, 'packs'));
    });
    container.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', e => { e.stopPropagation(); speakWord(btn.dataset.speak, 1.0); });
    });
    container.querySelectorAll('[data-focus-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lv = Number(btn.dataset.focusSrs);
        const rec = setSrsRating(btn.dataset.srsMod, btn.dataset.srsW, btn.dataset.srsM, lv, true);
        showToast(`已更新为 ${SRS_TIER_LABELS[rec.level] || ('L' + rec.level)}（下次复习 ${rec.due}）`);
        renderAll();
      });
    });
    container.querySelectorAll('[data-focus-exam-note]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const data = getMergedData();
        const note = data.notes.find(x => x.id === btn.dataset.focusExamNote);
        if (note) openExamSession(note.module, 'single', note.id);
      });
    });
    container.querySelectorAll('[data-jump-note-mod]').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('button')) return;
        const targetMod = row.dataset.jumpNoteMod;
        const targetId = row.dataset.jumpNoteId;
        if (typeof jumpToNoteById === 'function') {
          jumpToNoteById(targetMod, targetId);
          return;
        }
        if (typeof compactMode !== 'undefined' && compactMode && typeof expandedCompactIds !== 'undefined' && expandedCompactIds) {
          expandedCompactIds.add(targetId);
        }
        if (typeof ensureNoteVisibleInList === 'function') {
          ensureNoteVisibleInList(targetId);
        }
        navigateTo(targetMod, 'notes');
        const cards = document.querySelectorAll('.note-card');
        for (let ci = 0; ci < cards.length; ci++) {
          if (cards[ci].dataset.id === targetId) {
            cards[ci].scrollIntoView({ behavior: 'smooth', block: 'center' });
            break;
          }
        }
      });
    });
  }

  // Study Plan Modal Controller (V20: Weekday/Weekend Dual Inputs + 4-Bucket Realistic Health Preview)
  const studyPlanModal = document.getElementById('study-plan-modal');
  let spScopeManualOverride = false;
  let spDraftScopeOverrides = {};

  function upgradeStudyPlanModalDom() {
    if (!studyPlanModal || document.getElementById('sp-weekday-min')) return;
    const oldDailyInput = document.getElementById('sp-daily-mins');
    const scopeSel = document.getElementById('sp-vocab-scope');
    if (!oldDailyInput || !scopeSel) return;
    const scopeGroup = scopeSel.closest('.form-group');
    const dailyGroup = oldDailyInput.closest('.form-group');
    const parentRow = scopeGroup ? scopeGroup.closest('.form-row') : null;
    if (!scopeGroup || !dailyGroup || !parentRow || !parentRow.parentNode) return;

    const budgetRow = document.createElement('div');
    budgetRow.className = 'form-row';
    budgetRow.id = 'sp-budget-row';
    budgetRow.innerHTML = `
      <div class="form-group">
        <label for="sp-weekday-min">工作日可用时长（周一–周五，分钟）</label>
        <input type="number" min="20" max="480" step="10" class="form-control" id="sp-weekday-min" value="90">
      </div>
      <div class="form-group">
        <label for="sp-weekend-min">周末可用时长（周六–周日，分钟）</label>
        <input type="number" min="20" max="600" step="15" class="form-control" id="sp-weekend-min" value="150">
      </div>
    `;

    parentRow.parentNode.insertBefore(budgetRow, parentRow);
    // Elevate scopeGroup to full-width so the 4-bucket weekly time breakdown bar & health lamp never wrap awkwardly
    parentRow.parentNode.insertBefore(scopeGroup, parentRow);
    parentRow.remove();
  }

  function sameScopeOverridesMap(a, b, baseScope) {
    const clean = m => Object.keys(m || {}).filter(k => m[k] && (!baseScope || m[k] !== baseScope)).sort();
    const ka = clean(a);
    const kb = clean(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k, i) => k === kb[i] && a[k] === b[k]);
  }

  function normalizeModalSprintDays(v) {
    if (v === undefined || v === null || v === '' || isNaN(Number(v))) return 7;
    return Math.min(30, Math.max(0, Math.round(Number(v))));
  }

  function readModalTargetsAndCurrent() {
    const readNum = (id, fb) => {
      const el = document.getElementById(id);
      const v = el ? String(el.value || '').trim() : '';
      if (v === '') return fb;
      const n = Number(v);
      return isNaN(n) ? fb : n;
    };
    const targets = {
      listening: readNum('sp-t-listening', 8.0),
      reading: readNum('sp-t-reading', 8.0),
      writing: readNum('sp-t-writing', 7.0),
      speaking: readNum('sp-t-speaking', 7.0)
    };
    const currentScores = {
      listening: readNum('sp-c-listening', null),
      reading: readNum('sp-c-reading', null),
      writing: readNum('sp-c-writing', null),
      speaking: readNum('sp-c-speaking', null)
    };
    const examDate = ((document.getElementById('sp-exam-date') && document.getElementById('sp-exam-date').value) || '').trim();
    const targetOverall = Number((document.getElementById('sp-target-overall') && document.getElementById('sp-target-overall').value) || 8.0);
    const weekdayMinutes = Math.min(480, Math.max(20, Math.round(readNum('sp-weekday-min', 90))));
    const weekendMinutes = Math.min(600, Math.max(20, Math.round(readNum('sp-weekend-min', 150))));
    const dailyMinutesBudget = Math.min(480, Math.max(20, Math.round((weekdayMinutes * 5 + weekendMinutes * 2) / 7)));
    const studyDaysPerWeek = readNum('sp-days-week', 6);
    const sprintBufferDays = normalizeModalSprintDays(readNum('sp-sprint-days', 7));
    const dailyReviewCap = Math.min(40, Math.max(8, Math.round(readNum('sp-daily-review-cap', 16))));
    const wpEl = document.getElementById('sp-weekend-pace');
    const weekendNewPace = (wpEl && wpEl.value === 'uniform') ? 'uniform' : 'mock';
    return {
      examDate,
      targetOverall,
      targets,
      currentScores,
      weekdayMinutes,
      weekendMinutes,
      dailyMinutesBudget,
      studyDaysPerWeek,
      sprintBufferDays,
      dailyReviewCap,
      weekendNewPace
    };
  }

  function applyOverallTargetPreset(overallVal, alsoSyncScope, forceUnlockScope) {
    const preset = getPresetForOverall(overallVal);
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = String(val); };
    setVal('sp-t-listening', preset.targets.listening.toFixed(1));
    setVal('sp-t-reading', preset.targets.reading.toFixed(1));
    setVal('sp-t-writing', preset.targets.writing.toFixed(1));
    setVal('sp-t-speaking', preset.targets.speaking.toFixed(1));
    const prevManual = spScopeManualOverride;
    if (forceUnlockScope) spScopeManualOverride = false;
    updateStudyPlanModalPreview(Boolean(alsoSyncScope));
    if (forceUnlockScope && prevManual) spScopeManualOverride = true;
  }

  function updateStudyPlanModalPreview(allowAutoScope) {
    const draft = readModalTargetsAndCurrent();
    const selectedOverall = draft.targetOverall || 8.0;
    const preset = getPresetForOverall(selectedOverall);
    const { targets, currentScores, weekdayMinutes, weekendMinutes } = draft;
    const calcOverall = calcIeltsOverall(targets);
    const labelEl = document.getElementById('sp-targets-label');
    if (labelEl) {
      const calcTxt = calcOverall !== null ? `当前四科折算总分 ${calcOverall.toFixed(1)}` : '';
      labelEl.textContent = `四科目标分（${preset.label}：L ${preset.targets.listening.toFixed(1)} / R ${preset.targets.reading.toFixed(1)} / W ${preset.targets.writing.toFixed(1)} / S ${preset.targets.speaking.toFixed(1)}${calcTxt ? ` · ${calcTxt}` : ''}，可自由微调）`;
    }

    // Smart context-aware vocabScope recommendation backed by 4-bucket realistic scheduleHealth
    const scopeSel = document.getElementById('sp-vocab-scope');
    const scopeHintEl = document.getElementById('sp-scope-rec-hint');
    const mergedSnap = getMergedData();
    const savedPlanForPrev = getStudyPlan(mergedSnap);
    const curScopeInit = (scopeSel && scopeSel.value) || savedPlanForPrev.vocabScope;
    const ovInit = (spDraftScopeOverrides && typeof spDraftScopeOverrides === 'object')
      ? { ...spDraftScopeOverrides }
      : {};

    // Never silently rewrite a saved/manual vocabScope or destructively clear spDraftScopeOverrides during live preview!
    if (scopeSel && allowAutoScope && !spScopeManualOverride) {
      const autoProbePlan = {
        ...savedPlanForPrev,
        ...draft,
        vocabScope: curScopeInit,
        scopeOverrides: ovInit
      };
      const recAuto = recommendVocabScope(autoProbePlan, mergedSnap);
      scopeSel.value = recAuto.scope;
      spDraftScopeOverrides = { ...(recAuto.suggestedScopeOverrides || {}) };
    }

    const curScopeForPrev = (scopeSel && scopeSel.value) || savedPlanForPrev.vocabScope;
    const activeOverrides = (spDraftScopeOverrides && typeof spDraftScopeOverrides === 'object')
      ? { ...spDraftScopeOverrides }
      : {};
    // Match saveStudyPlan exactly: pure time-budget tweaks MUST NOT reset planStartDate or wipe accumulated progress
    const planWindowWillReset = Boolean(
      !savedPlanForPrev.planStartDate ||
      (draft.examDate && savedPlanForPrev.planStartDate > draft.examDate) ||
      draft.examDate !== savedPlanForPrev.examDate ||
      curScopeForPrev !== savedPlanForPrev.vocabScope ||
      !sameScopeOverridesMap(activeOverrides, savedPlanForPrev.scopeOverrides, curScopeForPrev)
    );
    const fullPreviewPlan = {
      ...savedPlanForPrev,
      ...draft,
      planStartDate: planWindowWillReset ? (draft.examDate ? getTodayIso() : '') : savedPlanForPrev.planStartDate,
      baselineTouched: planWindowWillReset ? captureBaselineTouched(mergedSnap) : savedPlanForPrev.baselineTouched,
      scopeOverrides: activeOverrides,
      vocabScope: curScopeForPrev
    };
    const snapPreview = computeAdaptivePacingSnapshot(mergedSnap, fullPreviewPlan);
    const sh = snapPreview.scheduleHealth || (typeof computeScheduleHealth === 'function' ? computeScheduleHealth(fullPreviewPlan, mergedSnap) : null);
    // Pass the exact same `sh` so capSummary and rec.reason NEVER show contradictory 真实净承载 numbers
    const rec = recommendVocabScope(fullPreviewPlan, mergedSnap, sh);

    if (scopeHintEl && scopeSel && sh) {
      const rmPreview = snapPreview.roadmap;
      const b = sh.buckets || { newMin: 0, srsMin: 0, mockMin: 0, drillMin: 0 };
      const bTotal = Math.max(1, (b.newMin || 0) + (b.srsMin || 0) + (b.mockMin || 0) + (b.drillMin || 0));
      const pctOf = v => (v > 0 ? Math.max(2, Math.round((v / bTotal) * 100)) : 0);
      const pNew = pctOf(b.newMin);
      const pSrs = pctOf(b.srsMin);
      const pMock = pctOf(b.mockMin);
      const pDrill = pctOf(b.drillMin);
      const wkHours = (sh.weeklyTotalMin / 60).toFixed(1);

      const shFutOff = Number(sh.futureOffDaysBeforeSprint !== undefined ? sh.futureOffDaysBeforeSprint : snapPreview.futureOffDaysBeforeSprint) || 0;
      const shFutLight = Number(sh.futureLightDaysBeforeSprint !== undefined ? sh.futureLightDaysBeforeSprint : snapPreview.futureLightDaysBeforeSprint) || 0;
      const shFutNoNew = Number(sh.futureNoNewDaysBeforeSprint !== undefined ? sh.futureNoNewDaysBeforeSprint : snapPreview.futureNoNewDaysBeforeSprint) || (shFutOff + shFutLight);
      const offCapNote = shFutNoNew > 0
        ? (shFutOff > 0 && shFutLight > 0
          ? ` · 已扣考前 ${shFutNoNew} 天无新词日（休整 ${shFutOff} + 保底 ${shFutLight}）`
          : (shFutOff > 0 ? ` · 已扣考前 ${shFutOff} 天休整` : ` · 已扣考前 ${shFutLight} 天保底`))
        : '';
      const capSummary = sh.inSprint
        ? `周总计 ${wkHours}h · 已进入考前冲刺期（聚焦错词收口 + 全真模考）`
        : `周总计 ${wkHours}h${offCapNote} · 非冲刺期真实净承载 ~${sh.realisticCapacity} 词（当前所选剩 ${sh.selectedRemaining} 词）`;

      const vel = (rec && rec.velocity) || sh.velocity;
      const velHtml = (vel && vel.calibrated)
        ? `<div class="sp-rec-vel">⚡ ${escapeHtml(vel.summaryText || `已按近 ${vel.activeDays} 天实测速度校准（×${vel.avgFactor}）`)}</div>`
        : '';

      const modShortCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
      const ovKeys = Object.keys(activeOverrides).filter(k => activeOverrides[k] && activeOverrides[k] !== curScopeForPrev);
      const matchesRec = curScopeForPrev === rec.scope && sameScopeOverridesMap(activeOverrides, rec.suggestedScopeOverrides || {}, curScopeForPrev);
      const ovLabelPrefix = matchesRec ? '单科拓展' : '当前单科拓展';
      const ovBadgesHtml = ovKeys.length
        ? `<span class="sp-rec-ov-tag">${ovLabelPrefix}：${ovKeys.map(k => `${modShortCn[k] || k}→${escapeHtml(activeOverrides[k])}`).join(' · ')}</span><button type="button" class="btn btn-sm" id="btn-sp-clear-overrides" style="padding:0 6px;font-size:10.5px;margin-left:4px;line-height:1.45;" title="清除单科拓展范围">× 清除</button>`
        : '';

      const adviceHtml = matchesRec
        ? `<div class="sp-rec-advice-row"><div><span class="sp-rec-em-ok">✨ 已采用智能推荐「${escapeHtml(rec.label)}」：</span>${escapeHtml(rec.reason)} ${ovBadgesHtml}</div></div>`
        : `<div class="sp-rec-advice-row"><div class="sp-advice-text"><span class="sp-rec-em-tip">💡 智能推荐「${escapeHtml(rec.label)}」：</span>${escapeHtml(rec.reason)} ${ovBadgesHtml}</div><button type="button" class="btn btn-primary btn-sm sp-apply-btn" id="btn-sp-apply-rec-scope">采用推荐方案</button></div>`;

      const schedLine = rmPreview && rmPreview.hasSchedule
        ? `<div class="sp-rec-sched">🗺️ <strong>序贯排期预览：</strong>${rmPreview.nodes.map(nd => nd.isExtendedTier ? `${nd.tier}（单科拓展 · ${nd.dateRangeLabel}）` : `${nd.isSprint ? '冲刺' : nd.tier}（${nd.dateRangeLabel}）`).join(' → ')}</div>`
        : '';

      scopeHintEl.innerHTML = `
        <div class="sp-rec-card" id="sp-rec-card">
          <div class="sp-rec-head">
            <span class="sp-health-pill is-${escapeHtml(sh.healthLevel)}">${escapeHtml(sh.healthBadge)}</span>
            <span class="sp-rec-cap">${escapeHtml(capSummary)}</span>
          </div>
          <div class="sp-bucket-bar" role="img" aria-label="每周四桶时间分配：新词 ${b.newMin}m、SRS 复习 ${b.srsMin}m、真题+复盘 ${b.mockMin}m、专项实战 ${b.drillMin}m">
            ${b.newMin > 0 ? `<div class="sp-bseg sp-bseg-new" style="flex:${b.newMin} 1 0%;min-width:4px;" title="新词记忆&回炉：${b.newMin}m/周 (${pNew}%)"></div>` : ''}
            ${b.srsMin > 0 ? `<div class="sp-bseg sp-bseg-srs" style="flex:${b.srsMin} 1 0%;min-width:4px;" title="SRS 滚雪球：${b.srsMin}m/周 (${pSrs}%)"></div>` : ''}
            ${b.mockMin > 0 ? `<div class="sp-bseg sp-bseg-mock" style="flex:${b.mockMin} 1 0%;min-width:4px;" title="真题考+1:1.3精炼复盘：${b.mockMin}m/周 (${pMock}%)"></div>` : ''}
            ${b.drillMin > 0 ? `<div class="sp-bseg sp-bseg-drill" style="flex:${b.drillMin} 1 0%;min-width:4px;" title="日常单项实战：${b.drillMin}m/周 (${pDrill}%)"></div>` : ''}
          </div>
          <div class="sp-bucket-legend">
            <span><i class="sp-bdot sp-bdot-new"></i>新词记忆&回炉 <strong>${b.newMin}m</strong></span>
            <span><i class="sp-bdot sp-bdot-srs"></i>SRS 滚雪球 <strong>${b.srsMin}m</strong></span>
            <span><i class="sp-bdot sp-bdot-mock"></i>真题考+1:1.3精炼复盘 <strong>${b.mockMin}m</strong></span>
            <span><i class="sp-bdot sp-bdot-drill"></i>日常单项实战 <strong>${b.drillMin}m</strong></span>
          </div>
          <div class="sp-rec-cadence">
            <span>📅 工作日产能上限 <strong>~${sh.weekdayNewEst}词/天</strong> · ${draft.weekendNewPace === 'uniform' ? '⚡ 周末均速' : '🖥️ 周末真题日'}产能 <strong>~${sh.weekendNewEst}词/天</strong> · 🔁 复习软上限 <strong>${draft.dailyReviewCap}词/科</strong></span>
          </div>
          ${velHtml}
          ${adviceHtml}
          ${schedLine}
        </div>
      `;

      const applyRecBtn = document.getElementById('btn-sp-apply-rec-scope');
      if (applyRecBtn) {
        applyRecBtn.addEventListener('click', () => {
          spScopeManualOverride = true;
          scopeSel.value = rec.scope;
          spDraftScopeOverrides = { ...(rec.suggestedScopeOverrides || {}) };
          updateStudyPlanModalPreview(false);
        });
      }
      const clearOvBtn = document.getElementById('btn-sp-clear-overrides');
      if (clearOvBtn) {
        clearOvBtn.addEventListener('click', () => {
          spScopeManualOverride = true;
          spDraftScopeOverrides = {};
          updateStudyPlanModalPreview(false);
        });
      }
    }

    const savedCapVal = Number(savedPlanForPrev && savedPlanForPrev.dailyReviewCap) || 16;
    const savedExamVal = String((savedPlanForPrev && savedPlanForPrev.examDate) || '').trim();
    const savedSprintVal = normalizeModalSprintDays(savedPlanForPrev && savedPlanForPrev.sprintBufferDays);
    const draftExamVal = String(draft.examDate || '').trim();
    const draftSprintVal = normalizeModalSprintDays(draft.sprintBufferDays);
    const hasUnsavedPeakDraft = (draft.dailyReviewCap !== savedCapVal) || (draftExamVal !== savedExamVal) || (draftSprintVal !== savedSprintVal);

    const smoothStatusEl = document.getElementById('sp-smooth-peaks-status');
    if (smoothStatusEl && typeof inspectUpcomingReviewPeaks === 'function') {
      const pk = inspectUpcomingReviewPeaks(mergedSnap, 14, { cap: draft.dailyReviewCap, examDate: draftExamVal, sprintBufferDays: draftSprintVal });
      const movedPrev = Number(pk && (pk.dryRunMovedCount !== undefined ? pk.dryRunMovedCount : pk.movableExcessCount)) || 0;
      const afterPk = Number(pk && pk.dryRunAfterPeak) || 0;
      const maxL3Sh = Number(pk && pk.maxL3ShiftDays) || 0;
      const offLightEx = Number(pk && (pk.offOrLightExcessCount !== undefined ? pk.offOrLightExcessCount : pk.offDayMovableCount)) || 0;
      const pkCanSmooth = Boolean(pk && pk.canSmooth !== false && movedPrev > 0);
      const draftGuardNote = (hasUnsavedPeakDraft && pkCanSmooth && (pk.hasPeak || offLightEx > 0))
        ? `<div class="sp-smooth-draft-note">💡 已修改上限、考期或冲刺期，请先点击「保存计划」生效后再执行错峰平摊。</div>`
        : '';
      if (pk && pkCanSmooth && (pk.hasPeak || offLightEx > 0)) {
        if (offLightEx > 0) {
          const shiftTxt = maxL3Sh > 0 ? `，L3 最多后移 ${maxL3Sh} 天` : '';
          const peakDrop = (afterPk > 0 && pk.peakTotal > afterPk) ? `（峰值 ${pk.peakTotal}→${afterPk} 词/天）` : '';
          smoothStatusEl.innerHTML = `<span class="sp-smooth-warn">⚠️ 未来 14 天休整/保底日有 ${offLightEx} 个超额 L3+ 词</span>，共可错峰搬动 ${movedPrev} 词${peakDrop}（不碰 L1/L2${shiftTxt}）${draftGuardNote}`;
        } else {
          const modPeakDateStr = pk.maxModPeakDate || pk.peakDate || '';
          const peakDateTag = (pk.peakDate && pk.maxModPeakDate && pk.peakDate !== pk.maxModPeakDate)
            ? `（${escapeHtml(pk.peakDate)}）`
            : '';
          const afterTxt = (afterPk > 0 && afterPk < pk.peakTotal) ? `降至 ${afterPk} 词/天` : '';
          const shiftTxt = maxL3Sh > 0 ? `L3 最多后移 ${maxL3Sh} 天` : '';
          const detailBits = [afterTxt, shiftTxt].filter(Boolean).join('，');
          smoothStatusEl.innerHTML = `<span class="sp-smooth-warn">⚠️ 未来 14 天峰值 ${pk.peakTotal} 词/天${peakDateTag}（单科最高 ${pk.maxModPeak} 词${modPeakDateStr ? `，${escapeHtml(modPeakDateStr)}` : ''}）</span>，可一键错峰搬动 ${movedPrev} 个超额 L3+ 词${detailBits ? `（${detailBits}）` : ''}${draftGuardNote}`;
        }
      } else if (pk && pk.peakTotal > 0) {
        if (pk.maxModPeak <= draft.dailyReviewCap) {
          smoothStatusEl.textContent = `✓ 未来 14 天分布平稳（峰值 ${pk.peakTotal} 词/天 · 单科最高 ${pk.maxModPeak} 词 ≤ 上限 ${draft.dailyReviewCap}）`;
        } else {
          const modDateTail = pk.maxModPeakDate ? `，${pk.maxModPeakDate}` : '';
          smoothStatusEl.textContent = `✓ 未来 14 天暂无可安全错峰的超额 L3+ 波峰（峰值 ${pk.peakTotal} 词/天 · 单科最高 ${pk.maxModPeak} 词${modDateTail}）`;
        }
      } else {
        smoothStatusEl.textContent = '✓ 未来 14 天暂无待复习波峰';
      }
      const spSmoothBtn = document.getElementById('btn-sp-smooth-peaks');
      if (spSmoothBtn) {
        spSmoothBtn.textContent = (pk && pkCanSmooth && (pk.hasPeak || offLightEx > 0))
          ? `🌊 一键错峰平摊未来复习波峰 (移 ${movedPrev} 词)`
          : '🌊 一键错峰平摊未来复习波峰';
      }
    }

    const spUndoBtn = document.getElementById('btn-sp-undo-smooth');
    if (spUndoBtn) {
      const canUndo = typeof hasSmoothUndoSnapshot === 'function' && hasSmoothUndoSnapshot();
      const spUndoMeta = canUndo && typeof getSmoothUndoMeta === 'function' ? getSmoothUndoMeta() : null;
      spUndoBtn.style.display = canUndo ? '' : 'none';
      if (canUndo) spUndoBtn.textContent = formatSmoothUndoBtnLabel(spUndoMeta);
    }

    const spOverDefBox = document.getElementById('sp-over-deferred-box');
    if (spOverDefBox) {
      spOverDefBox.innerHTML = renderOverDeferredL3StripHtml(mergedSnap, {
        pullBtnId: 'btn-sp-pullback-l3',
        undoBtnId: 'btn-sp-pullback-undo',
        hasUnsavedDraft: hasUnsavedPeakDraft,
        inspectOpts: { cap: draft.dailyReviewCap, examDate: draftExamVal }
      });
      const btnSpPull = document.getElementById('btn-sp-pullback-l3');
      if (btnSpPull) {
        btnSpPull.addEventListener('click', () => {
          const curSaved = getStudyPlan(getMergedData());
          const curSavedCap = Number(curSaved && curSaved.dailyReviewCap) || 16;
          const curSavedExam = String((curSaved && curSaved.examDate) || '').trim();
          const curSavedSprint = normalizeModalSprintDays(curSaved && curSaved.sprintBufferDays);
          const curDraft = readModalTargetsAndCurrent();
          const curDraftSprint = normalizeModalSprintDays(curDraft.sprintBufferDays);
          if (curDraft.dailyReviewCap !== curSavedCap || String(curDraft.examDate || '').trim() !== curSavedExam || curDraftSprint !== curSavedSprint) {
            showToast('请先点击「保存计划」生效新上限/考期/冲刺期，再执行过远 L3 词回拉');
            return;
          }
          runOverDeferredL3PullBackFromUi();
          updateStudyPlanModalPreview(false);
        });
      }
      const btnSpPullUndo = document.getElementById('btn-sp-pullback-undo');
      if (btnSpPullUndo) {
        btnSpPullUndo.addEventListener('click', () => {
          runSrsBacklogUndoFromUi();
          updateStudyPlanModalPreview(false);
        });
      }
    }
    const spReanchorBtn = document.getElementById('btn-sp-reanchor-today');
    if (spReanchorBtn) {
      const todayIso = getTodayIso();
      spReanchorBtn.disabled = !(draft.examDate && draft.examDate >= todayIso);
    }

    const previewEl = document.getElementById('sp-adaptive-preview');
    if (!previewEl) return;
    const modCn = { listening: '听力 L', reading: '阅读 R', writing: '写作 W', speaking: '口语 S' };
    if (!snapPreview.hasRealScores && !fullPreviewPlan.examDate) {
      previewEl.innerHTML = `<span class="focus-inline-meta">💡 填写目标考期或任意单科最近真实分数后，下方将实时演示三层时长配比与工作日/周末每日新词量。</span>`;
      return;
    }
    const curOverall = calcIeltsOverall(currentScores);
    const todayBgt = snapPreview.isOffDay ? 0 : (snapPreview.todayBudgetMinutes || draft.dailyMinutesBudget);
    const overloadTag = snapPreview.isOffDay
      ? ` · 今日休整零强制`
      : (snapPreview.estimatedMinutes > todayBgt
        ? `<span class="sp-preview-warn"> · 🧭 预估 ${snapPreview.estimatedMinutes}m 略超今日预算</span>`
        : (snapPreview.isOverloaded
          ? ` · 今日三层 ${snapPreview.estimatedMinutes}m <span class="sp-preview-ochre">· 🧭 局部词量偏紧</span>`
          : ` · 今日三层合计 ${snapPreview.estimatedMinutes}m`));
    previewEl.innerHTML = `
      <div class="sp-preview-head">
        <strong class="sp-preview-title">⚡ 实时三层自适应配比${curOverall !== null ? `（当前 ${curOverall.toFixed(1)} → 目标 ${(calcOverall || selectedOverall).toFixed(1)}）` : ''}</strong>
        <span class="sp-preview-meta">今日（${escapeHtml(snapPreview.dayTypeLabel || '工作日')}）预算 ${todayBgt}m${overloadTag} · 今日新词 ${snapPreview.dailyNewQuota}</span>
      </div>
      <div class="sp-adaptive-grid">
        ${snapPreview.priorityOrder.map(m => {
          const mp = snapPreview.modulePlans[m];
          const gapStr = mp.gap === null ? '未填' : (mp.gap <= 0 ? '已达标' : `差 +${mp.gap.toFixed(1)}`);
          const newTag = mp.isAheadWaived ? '超前免新词' : (mp.mandatoryNew > 0 ? `新词 ${mp.mandatoryNew}` : '0 新词');
          const vocabMin = (Number(mp.layer1Minutes) || 0) + (Number(mp.layer2Minutes) || 0);
          const drillMin = Number(mp.layer3Minutes) || 0;
          return `
            <div class="sp-adaptive-item">
              <div class="sp-preview-row">
                <strong>${modCn[m]}</strong>
                <span class="intensity-pill is-${mp.tierId}">${mp.tierBadge}</span>
              </div>
              <div class="sp-preview-sub">${gapStr} · <strong>${mp.dailyMinutes}m/天</strong>（${mp.sharePct}%）· ${newTag}</div>
              <div class="sp-preview-sub">词库 ${vocabMin}m + 实战 ${drillMin}m</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function openStudyPlanModal() {
    upgradeStudyPlanModalDom();
    const mergedSnap = getMergedData();
    const plan = getStudyPlan(mergedSnap);
    const hasSavedPlan = Boolean((mergedSnap && mergedSnap.studyPlan) || (localState && localState.studyPlan) || (baseData.meta && baseData.meta.studyPlan));
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val !== null && val !== undefined ? String(val) : ''; };
    setVal('sp-exam-date', plan.examDate || '');
    setVal('sp-target-overall', plan.targetOverall.toFixed(1));
    setVal('sp-t-listening', plan.targets.listening.toFixed(1));
    setVal('sp-t-reading', plan.targets.reading.toFixed(1));
    setVal('sp-t-writing', plan.targets.writing.toFixed(1));
    setVal('sp-t-speaking', plan.targets.speaking.toFixed(1));
    setVal('sp-c-listening', plan.currentScores.listening !== null ? plan.currentScores.listening : '');
    setVal('sp-c-reading', plan.currentScores.reading !== null ? plan.currentScores.reading : '');
    setVal('sp-c-writing', plan.currentScores.writing !== null ? plan.currentScores.writing : '');
    setVal('sp-c-speaking', plan.currentScores.speaking !== null ? plan.currentScores.speaking : '');
    setVal('sp-vocab-scope', plan.vocabScope);
    setVal('sp-weekday-min', plan.weekdayMinutes);
    setVal('sp-weekend-min', plan.weekendMinutes);
    setVal('sp-days-week', plan.studyDaysPerWeek);
    setVal('sp-sprint-days', plan.sprintBufferDays);
    setVal('sp-daily-review-cap', plan.dailyReviewCap || 16);
    setVal('sp-weekend-pace', plan.weekendNewPace || 'mock');
    spDraftScopeOverrides = { ...(plan.scopeOverrides || {}) };
    // Whenever a saved plan already exists, lock auto-scope override so tweaking minutes/sprint/examDate
    // NEVER silently mutates the user's saved vocabScope or resets planStartDate!
    spScopeManualOverride = Boolean(hasSavedPlan);
    updateStudyPlanModalPreview(false);
    if (studyPlanModal) studyPlanModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }
  function closeStudyPlanModal() {
    if (studyPlanModal) studyPlanModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  (function bindStudyPlanModalOnce() {
    upgradeStudyPlanModalDom();
    const btnClose = document.getElementById('btn-close-plan');
    const btnCancel = document.getElementById('btn-cancel-plan');
    const btnSave = document.getElementById('btn-save-plan');
    const overallSel = document.getElementById('sp-target-overall');
    const resetPresetBtn = document.getElementById('btn-sp-reset-preset');
    const scopeSel = document.getElementById('sp-vocab-scope');
    if (btnClose) btnClose.addEventListener('click', closeStudyPlanModal);
    if (btnCancel) btnCancel.addEventListener('click', closeStudyPlanModal);
    if (studyPlanModal) studyPlanModal.addEventListener('click', e => { if (e.target === studyPlanModal) closeStudyPlanModal(); });
    if (overallSel) {
      overallSel.addEventListener('change', () => {
        applyOverallTargetPreset(overallSel.value, true, false);
      });
    }
    if (resetPresetBtn) {
      resetPresetBtn.addEventListener('click', () => {
        applyOverallTargetPreset(overallSel ? overallSel.value : 8.0, true, true);
        showToast('已按目标总分恢复四科推荐配分与词库范围');
      });
    }
    if (scopeSel) {
      scopeSel.addEventListener('change', () => {
        spScopeManualOverride = true;
        spDraftScopeOverrides = {};
        updateStudyPlanModalPreview(false);
      });
    }
    ['sp-exam-date', 'sp-t-listening', 'sp-t-reading', 'sp-t-writing', 'sp-t-speaking', 'sp-c-listening', 'sp-c-reading', 'sp-c-writing', 'sp-c-speaking', 'sp-weekday-min', 'sp-weekend-min', 'sp-days-week', 'sp-sprint-days', 'sp-daily-review-cap', 'sp-weekend-pace'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        // Never auto-mutate vocabScope or scopeOverrides mid-keystroke on input; only preview!
        el.addEventListener('input', () => updateStudyPlanModalPreview(false));
        el.addEventListener('change', () => updateStudyPlanModalPreview(!spScopeManualOverride));
      }
    });
    const btnSpSmooth = document.getElementById('btn-sp-smooth-peaks');
    if (btnSpSmooth) {
      btnSpSmooth.addEventListener('click', () => {
        const savedPlan = getStudyPlan(getMergedData());
        const savedCap = Number(savedPlan && savedPlan.dailyReviewCap) || 16;
        const savedExamDate = String((savedPlan && savedPlan.examDate) || '').trim();
        const savedSprint = normalizeModalSprintDays(savedPlan && savedPlan.sprintBufferDays);
        const draftNow = readModalTargetsAndCurrent();
        const draftSprint = normalizeModalSprintDays(draftNow.sprintBufferDays);
        if (draftNow.dailyReviewCap !== savedCap || String(draftNow.examDate || '').trim() !== savedExamDate || draftSprint !== savedSprint) {
          showToast('请先点击「保存计划」生效新上限/考期/冲刺期，再执行错峰平摊');
          return;
        }
        runSrsBacklogSmoothingFromUi(savedCap);
        updateStudyPlanModalPreview(false);
      });
    }
    const btnSpUndoSmooth = document.getElementById('btn-sp-undo-smooth');
    if (btnSpUndoSmooth) {
      btnSpUndoSmooth.addEventListener('click', () => {
        runSrsBacklogUndoFromUi();
        updateStudyPlanModalPreview(false);
      });
    }
    const collectStudyPlanModalDraft = () => {
      const basePlan = getStudyPlan(typeof getMergedData === 'function' ? getMergedData() : null);
      const readNumOrNull = id => {
        const v = (document.getElementById(id) && document.getElementById(id).value || '').trim();
        return v === '' ? null : Number(v);
      };
      const examDate = ((document.getElementById('sp-exam-date') && document.getElementById('sp-exam-date').value) || '').trim();
      const wdMin = Math.min(480, Math.max(20, Math.round(Number(document.getElementById('sp-weekday-min') && document.getElementById('sp-weekday-min').value) || 90)));
      const weMin = Math.min(600, Math.max(20, Math.round(Number(document.getElementById('sp-weekend-min') && document.getElementById('sp-weekend-min').value) || 150)));
      return {
        ...basePlan,
        examDate,
        planStartDate: basePlan.planStartDate || '',
        dayOverrides: { ...(basePlan.dayOverrides || {}) },
        stageOverrides: { ...(basePlan.stageOverrides || {}) },
        moduleStages: { ...(basePlan.moduleStages || {}) },
        aheadStrategy: basePlan.aheadStrategy,
        baselineTouched: basePlan.baselineTouched ? JSON.parse(JSON.stringify(basePlan.baselineTouched)) : {},
        dismissedAdviceSig: basePlan.dismissedAdviceSig || '',
        targetOverall: Number((document.getElementById('sp-target-overall') && document.getElementById('sp-target-overall').value) || 8.0),
        targets: {
          listening: Number((document.getElementById('sp-t-listening') && document.getElementById('sp-t-listening').value) || 8.5),
          reading: Number((document.getElementById('sp-t-reading') && document.getElementById('sp-t-reading').value) || 8.5),
          writing: Number((document.getElementById('sp-t-writing') && document.getElementById('sp-t-writing').value) || 7.5),
          speaking: Number((document.getElementById('sp-t-speaking') && document.getElementById('sp-t-speaking').value) || 7.5)
        },
        currentScores: {
          listening: readNumOrNull('sp-c-listening'),
          reading: readNumOrNull('sp-c-reading'),
          writing: readNumOrNull('sp-c-writing'),
          speaking: readNumOrNull('sp-c-speaking')
        },
        vocabScope: (document.getElementById('sp-vocab-scope') && document.getElementById('sp-vocab-scope').value) || 'T1+T2',
        scopeOverrides: { ...(spDraftScopeOverrides || {}) },
        weekdayMinutes: wdMin,
        weekendMinutes: weMin,
        weekendNewPace: (document.getElementById('sp-weekend-pace') && document.getElementById('sp-weekend-pace').value === 'uniform') ? 'uniform' : 'mock',
        studyDaysPerWeek: Number((document.getElementById('sp-days-week') && document.getElementById('sp-days-week').value) || 6),
        dailyReviewCap: (() => {
          const rawC = (document.getElementById('sp-daily-review-cap') && document.getElementById('sp-daily-review-cap').value || '').trim();
          const n = (rawC !== '' && !isNaN(Number(rawC))) ? Math.round(Number(rawC)) : 16;
          return Math.min(40, Math.max(8, n));
        })(),
        sprintBufferDays: normalizeModalSprintDays(document.getElementById('sp-sprint-days') && document.getElementById('sp-sprint-days').value)
      };
    };

    const btnSpReanchor = document.getElementById('btn-sp-reanchor-today');
    if (btnSpReanchor) {
      btnSpReanchor.addEventListener('click', () => {
        const modalDraft = collectStudyPlanModalDraft();
        const examVal = modalDraft.examDate;
        const todayIso = getTodayIso();
        if (!examVal || examVal < todayIso) {
          showToast('请先填写一个不早于今天的雅思目标考试日期');
          return;
        }
        const curPlan = getStudyPlan(getMergedData());
        saveStudyPlan({
          ...curPlan,
          ...modalDraft,
          examDate: examVal,
          planStartDate: todayIso,
          _forceReanchor: true
        });
        if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
        closeStudyPlanModal();
        renderAll();
        showToast(`已固定考期 ${examVal} · 从今日（${todayIso}）重新均衡排期！`);
      });
    }
    if (btnSave) {
      btnSave.addEventListener('click', () => {
        const plan = collectStudyPlanModalDraft();
        saveStudyPlan(plan);
        if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
        closeStudyPlanModal();
        renderAll();
        showToast('已更新考试计划并同步刷新今日节奏与侧栏倒计时！');
      });
    }
  })();

  // Leave / Light-Day Override & Review-Ahead Modal Controller (V26.5)
  const leaveOverrideModal = document.getElementById('leave-override-modal');

  function syncLeaveCustomDateActiveBtns(overridesOpt) {
    if (!leaveOverrideModal) return;
    const dtEl = document.getElementById('lo-custom-date');
    const dtVal = (dtEl && dtEl.value || '').trim();
    const ov = overridesOpt || ((getStudyPlan(getMergedData()) || {}).dayOverrides || {});
    const curMode = /^\d{4}-\d{2}-\d{2}$/.test(dtVal) ? (ov[dtVal] || 'normal') : '';
    leaveOverrideModal.querySelectorAll('[data-lo-custom-mode]').forEach(btn => {
      const isAct = Boolean(curMode && btn.dataset.loCustomMode === curMode);
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
  }

  function renderLeaveOverrideModalBody() {
    if (!leaveOverrideModal) return;
    const data = getMergedData();
    const plan = getStudyPlan(data);
    const snap = computeAdaptivePacingSnapshot(data, plan);
    const today = getTodayIso();
    const tomorrow = addDaysIso(today, 1);
    const dayAfter = addDaysIso(today, 2);
    const yesterday = addDaysIso(today, -1);
    const overrides = (plan && plan.dayOverrides && typeof plan.dayOverrides === 'object') ? plan.dayOverrides : {};
    const dailyLog = (data && data.dailyLog && typeof data.dailyLog === 'object') ? data.dailyLog : {};
    const oralLog = (data && data.uiMemory && data.uiMemory.speakingOralLog && typeof data.uiMemory.speakingOralLog === 'object')
      ? data.uiMemory.speakingOralLog
      : null;
    const yRec = dailyLog[yesterday];
    const hasOralRecCount = mapObj => Boolean(
      mapObj && typeof mapObj === 'object' && Object.values(mapObj).some(v => (Number(v) || 0) > 0)
    );
    const hasOralLogForDate = (logMap, iso) => {
      if (!logMap || typeof logMap !== 'object' || !iso) return false;
      if (typeof _readOralLogCountForDate === 'function') {
        return _readOralLogCountForDate(logMap, iso) > 0;
      }
      const v = logMap[iso];
      if (typeof v === 'number' && isFinite(v)) return v > 0;
      if (Array.isArray(v)) return v.length > 0;
      if (v && typeof v === 'object') {
        return (
          (Number(v.word) || 0) > 0 ||
          (Number(v.sent) || 0) > 0 ||
          (Number(v.sentence) || 0) > 0 ||
          (Number(v.count) || 0) > 0 ||
          (Number(v.shadowCount) || 0) > 0 ||
          (Number(v.total) || 0) > 0 ||
          (Array.isArray(v.items) && v.items.length > 0)
        );
      }
      return false;
    };
    const yesterdayHasActivity = Boolean(
      (typeof _hasActivityOnDate === 'function' && _hasActivityOnDate(dailyLog, oralLog, yesterday)) ||
      (yRec && typeof yRec === 'object' && (
        (Number(yRec.done) || 0) > 0 ||
        (Number(yRec.examDone) || 0) > 0 ||
        (Number(yRec.vocabDone) || 0) > 0 ||
        (Number(yRec.notesReviewed) || 0) > 0 ||
        hasOralRecCount(yRec.byModOral) ||
        hasOralRecCount(yRec.byModOralWord) ||
        hasOralRecCount(yRec.byModOralSent)
      )) ||
      hasOralLogForDate(oralLog, yesterday)
    );

    const todayMode = overrides[today] || 'normal';
    const tomorrowMode = overrides[tomorrow] || 'normal';
    const dayAfterMode = overrides[dayAfter] || 'normal';
    const yesterdayMode = overrides[yesterday] || 'normal';

    const todayHint = todayMode === 'off'
      ? '今日已设休整日：0 强制新词、复习完全可选，连击自动护航'
      : (todayMode === 'light'
        ? '今日已设极简保底：0新词+少量保底复习，自动顺延新词排期（不扣连击）'
        : '设为休整/保底立即生效，零红字压力');
    const tomorrowHint = tomorrowMode === 'off'
      ? '已标记休整日：新学词自动避开明日，可从下方错峰避让或提前清明日复习'
      : (tomorrowMode === 'light'
        ? '已标记极简保底：0新词+少量保底复习，自动顺延新词排期（不扣连击）'
        : '提前设为休整/保底：自动顺延新词排期，可从下方错峰避让或提前清明日复习');
    const dayAfterHint = dayAfterMode === 'off'
      ? '已标记休整日：自动从考前新词排期有效学习日扣除'
      : (dayAfterMode === 'light'
        ? '已标记极简保底：0新词+少量保底复习，自动顺延新词排期（不扣连击）'
        : '按需提前标记休整或保底（休整与极简保底均自动顺延新词排期，不扣连击）');
    const yesterdayHint = yesterdayHasActivity
      ? (yesterdayMode === 'off'
        ? '昨天已有打卡记录 ✓（已标记休整日）'
        : (yesterdayMode === 'light' ? '昨天已有打卡记录 ✓（已标记极简保底）' : '昨天已有打卡记录 ✓'))
      : (yesterdayMode === 'off'
        ? '已补标休整日：连击已无缝护航恢复 ✓'
        : (yesterdayMode === 'light'
          ? '已标记极简保底日'
          : '昨天有事忘打卡？补标休整日立即护航恢复连击'));

    const quickRows = [
      { iso: today, title: '今天', hint: todayHint },
      { iso: tomorrow, title: '明天', hint: tomorrowHint },
      { iso: dayAfter, title: '后天', hint: dayAfterHint },
      { iso: yesterday, title: '昨天', hint: yesterdayHint }
    ];

    const quickListEl = document.getElementById('lo-quick-list');
    if (quickListEl) {
      quickListEl.innerHTML = quickRows.map(r => {
        const cur = overrides[r.iso] || 'normal';
        return `
          <div class="lo-day-row" data-lo-date="${escapeHtml(r.iso)}">
            <div class="lo-day-info">
              <div class="lo-day-head">
                <strong>${escapeHtml(r.title)}</strong>
                <span class="lo-day-iso">${escapeHtml(r.iso)}</span>
              </div>
              <div class="lo-day-hint">${escapeHtml(r.hint)}</div>
            </div>
            <div class="lo-seg-group" role="group" aria-label="${escapeHtml(r.title)}学习模式">
              <button type="button" class="lo-seg-btn ${cur === 'normal' ? 'active' : ''}" data-lo-set-date="${escapeHtml(r.iso)}" data-lo-set-mode="normal">正常</button>
              <button type="button" class="lo-seg-btn is-light ${cur === 'light' ? 'active' : ''}" data-lo-set-date="${escapeHtml(r.iso)}" data-lo-set-mode="light">🌿 极简保底</button>
              <button type="button" class="lo-seg-btn is-off ${cur === 'off' ? 'active' : ''}" data-lo-set-date="${escapeHtml(r.iso)}" data-lo-set-mode="off">🛌 休整日</button>
            </div>
          </div>
        `;
      }).join('');
    }

    const customDateEl = document.getElementById('lo-custom-date');
    if (customDateEl && !customDateEl.value) {
      customDateEl.value = addDaysIso(today, 3);
    }
    syncLeaveCustomDateActiveBtns(overrides);

    const activeEl = document.getElementById('lo-active-overrides');
    if (activeEl) {
      const ovKeys = Object.keys(overrides).sort();
      const futOff = Number(snap.futureOffDaysBeforeSprint !== undefined ? snap.futureOffDaysBeforeSprint : (snap.scheduleHealth && snap.scheduleHealth.futureOffDaysBeforeSprint)) || 0;
      const futLight = Number(snap.futureLightDaysBeforeSprint !== undefined ? snap.futureLightDaysBeforeSprint : (snap.scheduleHealth && snap.scheduleHealth.futureLightDaysBeforeSprint)) || 0;
      const futNoNew = Number(snap.futureNoNewDaysBeforeSprint !== undefined ? snap.futureNoNewDaysBeforeSprint : (snap.scheduleHealth && snap.scheduleHealth.futureNoNewDaysBeforeSprint)) || (futOff + futLight);
      const futSummaryTail = futNoNew > 0
        ? (futOff > 0 && futLight > 0
          ? ` · 含考前未来 ${futNoNew} 天无新词日（休整 ${futOff} + 保底 ${futLight}），已从新词排期扣除`
          : (futOff > 0
            ? ` · 含考前未来 ${futOff} 天休整，已从新词排期扣除`
            : ` · 含考前未来 ${futLight} 天极简保底，已从新词排期扣除`))
        : '';
      if (ovKeys.length) {
        activeEl.innerHTML = `
          <div class="lo-active-box">
            <div class="lo-active-head">
              <span>已标记日程（共 ${ovKeys.length} 天${futSummaryTail}）：</span>
            </div>
            <div class="lo-active-chips">
              ${ovKeys.map(dk => {
                const mv = overrides[dk];
                const lbl = mv === 'off' ? '🛌 休整' : '🌿 保底';
                return `<span class="lo-chip is-${escapeHtml(mv)}">${escapeHtml(dk)} ${lbl}<button type="button" class="lo-chip-del" data-lo-set-date="${escapeHtml(dk)}" data-lo-set-mode="normal" title="恢复为正常学习日" aria-label="清除 ${escapeHtml(dk)}">×</button></span>`;
              }).join('')}
            </div>
          </div>
        `;
      } else {
        activeEl.innerHTML = `<div class="lo-empty-note">当前暂无已标记的休整日或保底日（超过 60 天的历史记录会自动清理）。</div>`;
      }
    }

    const peakBoxEl = document.getElementById('lo-peak-smooth-box');
    if (peakBoxEl) {
      const peakInfo = typeof inspectUpcomingReviewPeaks === 'function' ? inspectUpcomingReviewPeaks(data, 14) : null;
      const canUndoSmooth = typeof hasSmoothUndoSnapshot === 'function' && hasSmoothUndoSnapshot();
      const undoMeta = canUndoSmooth && typeof getSmoothUndoMeta === 'function' ? getSmoothUndoMeta() : null;
      const offOrLightExcess = Number(peakInfo && (peakInfo.offOrLightExcessCount !== undefined ? peakInfo.offOrLightExcessCount : peakInfo.offDayMovableCount)) || 0;
      const dryRunMoved = Number(peakInfo && (peakInfo.dryRunMovedCount !== undefined ? peakInfo.dryRunMovedCount : peakInfo.movableExcessCount)) || 0;
      const dryRunAfterPeak = Number(peakInfo && peakInfo.dryRunAfterPeak) || 0;
      const maxL3Shift = Number(peakInfo && peakInfo.maxL3ShiftDays) || 0;
      const overCeilL3 = Number(peakInfo && peakInfo.dryRunOverCeilingL3Count) || 0;
      const canShowSmooth = Boolean(peakInfo && peakInfo.canSmooth && dryRunMoved > 0 && (offOrLightExcess > 0 || peakInfo.hasPeak));

      if (canShowSmooth || canUndoSmooth) {
        let headTitle = '';
        let subText = '';
        let actionBtnHtml = '';
        if (canShowSmooth && offOrLightExcess > 0) {
          const dropNote = (dryRunAfterPeak > 0 && peakInfo.peakTotal > dryRunAfterPeak)
            ? `，峰值 ${peakInfo.peakTotal}→${dryRunAfterPeak} 词/天`
            : '';
          const shiftNote = maxL3Shift > 0 ? `，L3 最多后移 ${maxL3Shift} 天` : '';
          const ceilNote = overCeilL3 > 0 ? `（含 ${overCeilL3} 个因连续休整超出 4 天上限）` : '';
          headTitle = '🌊 休整/保底日错峰避让';
          subText = `⚠️ 已标记休整/保底日有 ${offOrLightExcess} 个超额 L3+ 词（连同积压共可错峰搬动 ${dryRunMoved} 词至后续可用日${dropNote}，不碰 L1/L2${shiftNote}${ceilNote}）。`;
          actionBtnHtml = `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-lo-smooth-peaks">🌊 一键错峰避让 (移 ${dryRunMoved} 词)</button>`;
        } else if (canShowSmooth) {
          const afterNote = (dryRunAfterPeak > 0 && dryRunAfterPeak < peakInfo.peakTotal) ? `峰值降至 ${dryRunAfterPeak} 词/天` : '';
          const shiftNote = maxL3Shift > 0 ? `L3 最多后移 ${maxL3Shift} 天` : '';
          const detailJoin = [afterNote, shiftNote].filter(Boolean).join('，');
          headTitle = '🌊 未来 14 天复习波峰错峰';
          subText = `⚠️ 未来 14 天单日峰值 ${peakInfo.peakTotal} 词/天${peakInfo.peakDate ? `（${peakInfo.peakDate}）` : ''}，可错峰搬动 ${dryRunMoved} 个超额 L3+ 词至后续可用日${detailJoin ? `（${detailJoin}）` : ''}，不碰 L1/L2。`;
          actionBtnHtml = `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-lo-smooth-peaks">🌊 一键错峰避让 (移 ${dryRunMoved} 词)</button>`;
        } else {
          headTitle = isPullbackUndoMeta(undoMeta) ? '✓ 已执行过远 L3 词回拉' : '✓ 已执行错峰/回拉调整';
          subText = `最近一次调整已搬动 ${undoMeta && undoMeta.movedCount ? undoMeta.movedCount : '若干'} 个 L3+ 词，可随时一键撤销恢复原到期日（已新学词条不受影响）。`;
        }
        const undoBtnHtml = canUndoSmooth
          ? `<button type="button" class="btn btn-sm" id="btn-lo-undo-smooth">${escapeHtml(formatSmoothUndoBtnLabel(undoMeta))}</button>`
          : '';
        peakBoxEl.innerHTML = `
          <div class="lo-peak-box ${canShowSmooth ? '' : 'is-done'}">
            <div class="lo-peak-head">
              <strong>${escapeHtml(headTitle)}</strong>
              <span class="lo-peak-sub">${escapeHtml(subText)}</span>
            </div>
            <div class="lo-peak-actions">
              ${actionBtnHtml}
              ${undoBtnHtml}
            </div>
          </div>
        `;
      } else {
        peakBoxEl.innerHTML = '';
      }
    }

    const aheadEl = document.getElementById('lo-review-ahead-box');
    if (aheadEl && typeof getReviewAheadSummary === 'function') {
      const aheadSum = getReviewAheadSummary(data, 1);
      const tmMode = overrides[tomorrow] || 'normal';
      const tmIsOff = tmMode === 'off';
      const tmIsLight = tmMode === 'light';
      const modCn = { listening: '听力', reading: '阅读', writing: '写作', speaking: '口语' };
      const uncappedTomorrow = Number(aheadSum.aheadOnlyTotalUncapped !== undefined ? aheadSum.aheadOnlyTotalUncapped : aheadSum.aheadOnlyTotal) || 0;
      const starvedTotal = Number(aheadSum.starvedAheadTotal) || 0;
      const tmOnlyTotal = Number(aheadSum.tomorrowOnlyTotal !== undefined ? aheadSum.tomorrowOnlyTotal : uncappedTomorrow) || 0;
      const tmOnlyByMod = aheadSum.tomorrowOnlyByMod || aheadSum.aheadOnlyUncappedByMod || {};
      const uncappedByMod = aheadSum.aheadOnlyUncappedByMod || tmOnlyByMod;
      const starvedByMod = aheadSum.starvedAheadByMod || {};

      let topTomorrowMod = aheadSum.topMod || 'listening';
      let bestTmModCnt = -1;
      PACING_MOD_ORDER.forEach(m => {
        const c = Number(tmOnlyByMod[m]) || 0;
        if (c > bestTmModCnt) { bestTmModCnt = c; topTomorrowMod = m; }
      });

      const modButtons = PACING_MOD_ORDER
        .map(m => {
          const combCnt = Number(aheadSum.byMod && aheadSum.byMod[m]) || 0;
          const tmRealCnt = Number(uncappedByMod[m]) || 0;
          const tmStarvedMod = Number(starvedByMod[m]) || 0;
          if (combCnt === 0 && tmRealCnt === 0) return '';
          if (starvedTotal > 0 && tmRealCnt > 0) {
            return `<button type="button" class="btn btn-sm" data-lo-review-ahead-mod="${m}" data-lo-review-ahead-mode="tomorrow_only" title="直接只清${modCn[m]}明日真实到期 ${tmRealCnt} 词（合并队列另有今日词 ${Math.max(0, combCnt - Math.max(0, tmRealCnt - tmStarvedMod))} 词）">${modCn[m]} 明日 ${tmRealCnt} 词</button>`;
          }
          if (tmRealCnt > 0 && combCnt > tmRealCnt) {
            return `<button type="button" class="btn btn-sm" data-lo-review-ahead-mod="${m}" data-lo-review-ahead-mode="combined" title="今日+明日共 ${combCnt} 词（含明日真实到期 ${tmRealCnt} 词）">${modCn[m]} ${combCnt} 词（明${tmRealCnt}）</button>`;
          }
          return `<button type="button" class="btn btn-sm" data-lo-review-ahead-mod="${m}" data-lo-review-ahead-mode="combined">${modCn[m]} ${combCnt || tmRealCnt} 词</button>`;
        })
        .filter(Boolean)
        .join('');

      if (aheadSum.total > 0 || uncappedTomorrow > 0 || tmOnlyTotal > 0) {
        const headLine = uncappedTomorrow > 0
          ? `⏩ 提前清明日复习（明日真实到期 ${uncappedTomorrow} 词 · 今日+明日必复配额 ${aheadSum.total} 词）`
          : `⏩ 提前清明日复习（今日待复 ${aheadSum.total} 词 · 明日暂无新增到期）`;
        const subLineHtml = starvedTotal > 0
          ? `<span class="lo-ahead-starve-note">今日缓冲占用部分槽位（${starvedTotal} 个明日词未挤进合并队列）；可先错峰今日缓冲，或直接只清明日到期词。</span>`
          : escapeHtml(tmIsOff
            ? '明日已设休整日，建议今晚提前清完明日复习，明天彻底安心休息！'
            : (tmIsLight
              ? '明日已设极简保底日，可提前清掉超额明日到期词，明天只留轻保底。'
              : '若明天没空，可提前 1 天把明天到期复习清掉（不影响今日新词量）。'));
        const primaryActionHtml = (starvedTotal > 0 && tmOnlyTotal > 0)
          ? `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-lo-review-tomorrow-only" data-lo-review-ahead-mod="${escapeHtml(topTomorrowMod)}" data-lo-review-ahead-mode="tomorrow_only">⚡ 仅清明日到期 (${tmOnlyTotal} 词)</button>${aheadSum.total > 0 ? `<button type="button" class="btn btn-sm" id="btn-lo-review-ahead-top" data-lo-review-ahead-mod="${escapeHtml(aheadSum.topMod)}" data-lo-review-ahead-mode="combined">⏩ 清今日+明日 (${aheadSum.total} 词)</button>` : ''}`
          : `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-lo-review-ahead-top" data-lo-review-ahead-mod="${escapeHtml(aheadSum.topMod)}" data-lo-review-ahead-mode="combined">⏩ 提前清明日复习（先开${escapeHtml(modCn[aheadSum.topMod] || '听力')}）</button>${(tmOnlyTotal > 0 && aheadSum.total > tmOnlyTotal) ? `<button type="button" class="btn btn-sm" id="btn-lo-review-tomorrow-only" data-lo-review-ahead-mod="${escapeHtml(topTomorrowMod)}" data-lo-review-ahead-mode="tomorrow_only">⚡ 仅清明日到期 (${tmOnlyTotal} 词)</button>` : ''}`;
        aheadEl.innerHTML = `
          <div class="lo-ahead-box ${(tmIsOff || tmIsLight || starvedTotal > 0) ? 'is-highlight' : ''}">
            <div class="lo-ahead-head">
              <strong>${escapeHtml(headLine)}</strong>
              <span class="lo-ahead-sub">${subLineHtml}</span>
            </div>
            <div class="lo-ahead-actions">
              ${primaryActionHtml}
              ${modButtons}
            </div>
          </div>
        `;
      } else {
        aheadEl.innerHTML = `<div class="lo-ahead-box"><span class="lo-ahead-sub">✅ 今日与明日暂无待复习词条，随时可安心休整。</span></div>`;
      }
    }

    const overDefEl = document.getElementById('lo-over-deferred-box');
    if (overDefEl) {
      overDefEl.innerHTML = renderOverDeferredL3StripHtml(data, {
        pullBtnId: 'btn-lo-pullback-l3',
        undoBtnId: 'btn-lo-pullback-undo'
      });
    }

    const reanchorBtn = document.getElementById('btn-lo-reanchor-today');
    if (reanchorBtn) {
      reanchorBtn.disabled = !(plan.examDate && plan.examDate >= today);
    }

    // Bind dynamic buttons inside body
    leaveOverrideModal.querySelectorAll('[data-lo-set-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dt = btn.dataset.loSetDate;
        const mode = btn.dataset.loSetMode;
        if (typeof setDayOverride === 'function') {
          setDayOverride(dt, mode === 'normal' ? null : mode);
          renderLeaveOverrideModalBody();
        }
      });
    });
    const loSmoothBtn = document.getElementById('btn-lo-smooth-peaks');
    if (loSmoothBtn) {
      loSmoothBtn.addEventListener('click', () => {
        runSrsBacklogSmoothingFromUi();
        renderLeaveOverrideModalBody();
      });
    }
    const loUndoSmoothBtn = document.getElementById('btn-lo-undo-smooth');
    if (loUndoSmoothBtn) {
      loUndoSmoothBtn.addEventListener('click', () => {
        runSrsBacklogUndoFromUi();
        renderLeaveOverrideModalBody();
      });
    }
    const loPullBackBtn = document.getElementById('btn-lo-pullback-l3');
    if (loPullBackBtn) {
      loPullBackBtn.addEventListener('click', () => {
        runOverDeferredL3PullBackFromUi();
        renderLeaveOverrideModalBody();
      });
    }
    const loPullBackUndoBtn = document.getElementById('btn-lo-pullback-undo');
    if (loPullBackUndoBtn) {
      loPullBackUndoBtn.addEventListener('click', () => {
        runSrsBacklogUndoFromUi();
        renderLeaveOverrideModalBody();
      });
    }
    leaveOverrideModal.querySelectorAll('[data-lo-review-ahead-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.loReviewAheadMod || 'listening';
        const aheadMode = btn.dataset.loReviewAheadMode || 'combined';
        closeLeaveOverrideModal();
        launchDueReviewForModule(mod, {
          aheadDays: 1,
          aheadMode,
          openLobby: false,
          returnTo: { mod: 'focus', view: 'notes', label: '今日学习' }
        });
      });
    });
  }

  function openLeaveOverrideModal() {
    if (!leaveOverrideModal) return;
    renderLeaveOverrideModalBody();
    leaveOverrideModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function closeLeaveOverrideModal() {
    if (!leaveOverrideModal) return;
    leaveOverrideModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  (function bindLeaveOverrideModalOnce() {
    if (!leaveOverrideModal) return;
    const btnClose = document.getElementById('btn-close-leave');
    const btnDone = document.getElementById('btn-done-leave');
    const btnReanchor = document.getElementById('btn-lo-reanchor-today');
    if (btnClose) btnClose.addEventListener('click', closeLeaveOverrideModal);
    if (btnDone) btnDone.addEventListener('click', closeLeaveOverrideModal);
    leaveOverrideModal.addEventListener('click', e => {
      if (e.target === leaveOverrideModal) closeLeaveOverrideModal();
    });
    const customDateInp = document.getElementById('lo-custom-date');
    if (customDateInp) {
      customDateInp.addEventListener('change', () => syncLeaveCustomDateActiveBtns());
      customDateInp.addEventListener('input', () => syncLeaveCustomDateActiveBtns());
    }
    leaveOverrideModal.querySelectorAll('[data-lo-custom-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dtEl = document.getElementById('lo-custom-date');
        const dtVal = (dtEl && dtEl.value || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dtVal)) {
          showToast('请先选择一个有效日期');
          return;
        }
        const mode = btn.dataset.loCustomMode;
        if (typeof setDayOverride === 'function') {
          setDayOverride(dtVal, mode === 'normal' ? null : mode);
          renderLeaveOverrideModalBody();
        }
      });
    });
    if (btnReanchor) {
      btnReanchor.addEventListener('click', () => {
        if (typeof reanchorStudyPlanFromToday === 'function' && reanchorStudyPlanFromToday()) {
          closeLeaveOverrideModal();
        }
      });
    }
  })();
