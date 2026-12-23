  // =========================================================================
  // Focus Dashboard (🎯 今日待攻克) + Reverse Pacing UI + Study Plan Modal
  // =========================================================================
  function renderTodayProgressBar(data, showGoalControls, kbdTips) {
    const st = data.todayStats;
    const pct = Math.min(100, Math.round((st.done / Math.max(1, st.goal)) * 100));
    const acc = st.done > 0 ? Math.round((st.correct / st.done) * 100) : 0;
    const goalHtml = showGoalControls ? `
      <span class="goal-pills" title="自定义今日训练目标">
        <span style="font-size:11.5px;color:var(--ink-faint);">目标：</span>
        ${[15, 25, 40, 60].map(g => `<button type="button" class="goal-chip ${st.goal === g ? 'active' : ''}" data-set-goal="${g}">${g}</button>`).join('')}
      </span>
    ` : '';
    const kbdHtml = kbdTips ? `<div class="kbd-strip">${kbdTips}</div>` : '';

    return `
      <div class="today-bar">
        <div class="today-bar-top">
          <div class="today-bar-title">
            <span>今日训练进度</span>
            <span style="font-size:12px;color:var(--ink-faint);font-weight:500;">${escapeHtml(st.date)}</span>
            ${goalHtml}
          </div>
          <div class="today-metrics">
            <span>已完成 <strong>${st.done} / ${st.goal}</strong> (${pct}%)</span>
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
    } else if (statuses.every(s => s === 'done')) {
      aggCls = 'is-done';
      aggText = '✓ 词库全阶段通关';
    } else if (rm.inSprint) {
      aggCls = statuses.some(s => s === 'sprint_t1_choice') ? 'is-behind' : 'is-ahead';
      aggText = statuses.some(s => s === 'sprint_t1_choice') ? '🏁 冲刺期 · T1 收尾可选' : '🏁 冲刺全真模考中';
    } else if (statuses.some(s => s === 'behind')) {
      aggCls = 'is-behind';
      aggText = '⚠️ 部分科目待追赶';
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
        ? `<div class="rm-node-meta">全真模考连刷 · 错词回炉清零${rm.hasSchedule ? `（考前 ${node.days} 天）` : ''}</div>`
        : `<div class="rm-node-meta">${node.totalItems ? `已触达 ${node.touchedItems}/${node.totalItems} 词 · 摆脱生疏 ${node.nonWeakPct}%` : `${escapeHtml(node.subtitle)}（导入词库后自动追踪）`}</div>`;

      const pctWidth = isDone ? 100 : Math.min(100, Math.max(0, node.pct || 0));
      const arrowHtml = idx < rm.nodes.length - 1 ? `<div class="roadmap-arrow" aria-hidden="true">→</div>` : '';

      return `
        <div class="${nodeCls}" data-rm-tier="${escapeHtml(node.tier)}">
          <div class="rm-node-top">
            <span class="rm-node-title">${node.dot} ${escapeHtml(node.label)}</span>
            ${badgeHtml}
          </div>
          <div class="rm-node-dates">${escapeHtml(node.dateRangeLabel)}${rm.hasSchedule && node.days > 0 ? ` · ${node.days}天` : ''}</div>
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

  function renderDailyChecklistHtml(p) {
    const cps = p.checkpoints || {};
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
        : (cp.isAheadCovered
          ? 'is-ahead-covered'
          : ((cp.paceStatus === 'behind' || cp.paceStatus === 'sprint_t1_choice')
            ? 'is-behind'
            : (cp.paceStatus === 'ahead' ? 'is-ahead' : '')));

      const calStageIdx = p.roadmap ? p.roadmap.calendarStageIdx : 1;
      let clPaceNote = '';
      if (cp.paceStatus === 'done') {
        clPaceNote = `✓ ${cp.activeTier} 本阶段已通关`;
      } else if (cp.isPass2Consolidation) {
        clPaceNote = `还需 ${cp.needNonWeakToUnlock} 词脱离 L1 即可自动晋级`;
      } else if (cp.paceStatus === 'sprint_focus') {
        clPaceNote = cp.sprintArchivedStretch
          ? `冲刺期已暂存 ${cp.activeTier} 拓展词 · 专注错词与模考`
          : '冲刺模考聚焦中';
      } else if (cp.paceStatus === 'sprint_t1_choice') {
        clPaceNote = cp.unseenInStage > 0 ? `T1 余 ${cp.unseenInStage} 词未触达（可在上方选策略）` : `T1 余 ${cp.l1InStage} 词待清零`;
      } else if (cp.isAheadCovered) {
        clPaceNote = cp.rebalanceMode === 'donate'
          ? '已达标且词库超前 · 释放时长支援短板'
          : '词库超前免新词 · 释放时长转向模考/精析';
      } else if (cp.todayCompleted) {
        clPaceNote = '✓ 今日节奏已达标';
      } else if (cp.mandatoryNew > 0 && cp.newTouchedToday >= cp.mandatoryNew && cp.dueMod > 0) {
        clPaceNote = `新词已达标 · 仅差 ${cp.dueMod} 词到期复习即完成本科`;
      } else if (cp.isAheadWaived && cp.dueMod > 0) {
        clPaceNote = `新词已超前豁免 · 清零 ${cp.dueMod} 词到期复习即可打卡`;
      } else if (!cp.hasExamDate) {
        clPaceNote = cp.totalStageParts ? `已触达 ${cp.touchedPct}%` : '按建议稳步推进';
      } else if (!cp.isScopeExtendedTier && !cp.isManualOverride && cp.stageIdx > 0 && !cp.isSprint && cp.stageIdx > calStageIdx) {
        clPaceNote = `🚀 已提前晋级 ${cp.activeTier}`;
      } else if (cp.paceStatus === 'ahead') {
        clPaceNote = `超前 +${Math.abs(cp.deltaWords)} 词`;
      } else if (cp.paceStatus === 'behind') {
        clPaceNote = `落后 ${Math.max(1, Math.abs(cp.deltaWords))} 词`;
      } else {
        clPaceNote = cp.deltaWords < 0 ? `今日待学 ${Math.abs(cp.deltaWords)} 词` : '节奏吻合';
      }

      // Dual-Track Pills (A3): Track 1 = Vocab (New/Review or Ahead-Covered), Track 2 = Practical (Exam/Note)
      let vocabPillText = '';
      let vocabPillCls = '';
      if (cp.activeStageConquered && cp.dueMod === 0) {
        vocabPillText = `✓ ${cp.modScope} 已通关`;
        vocabPillCls = 'is-done';
      } else if (cp.isAheadCovered) {
        if (cp.reviewedToday > 0 && cp.dueAtStartOfDay > 0) {
          vocabPillText = `✓ 超前已覆盖 · 复 ${cp.reviewedToday}/${cp.dueAtStartOfDay}`;
          vocabPillCls = 'is-done';
        } else {
          vocabPillText = cp.newTouchedToday > 0 ? `✓ 超前已覆盖 (+${cp.newTouchedToday})` : '✓ 超前已覆盖';
          vocabPillCls = 'is-ahead-covered';
        }
      } else if (cp.isAheadWaived && cp.dueAtStartOfDay > 0) {
        vocabPillText = `复习 ${cp.reviewedToday}/${cp.dueAtStartOfDay}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else if (cp.isPass2Consolidation) {
        vocabPillText = `L1 清零 ${cp.reviewedToday}/${cp.dueAtStartOfDay}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else if (cp.mandatoryNew > 0 && cp.dueAtStartOfDay > 0) {
        vocabPillText = `词库 新${cp.newTouchedToday}/${cp.mandatoryNew} · 复${cp.reviewedToday}/${cp.dueAtStartOfDay}`;
        vocabPillCls = (cp.newTouchedToday >= cp.mandatoryNew && cp.dueMod === 0) ? 'is-done' : '';
      } else if (cp.mandatoryNew > 0) {
        vocabPillText = `词库 ${cp.newTouchedToday}/${cp.mandatoryNew}`;
        vocabPillCls = cp.newTouchedToday >= cp.mandatoryNew ? 'is-done' : '';
      } else if (cp.dueAtStartOfDay > 0) {
        vocabPillText = `复习 ${cp.reviewedToday}/${cp.dueAtStartOfDay}`;
        vocabPillCls = cp.dueMod === 0 ? 'is-done' : '';
      } else {
        vocabPillText = '词库 0 积压';
        vocabPillCls = 'is-done';
      }

      const pracBits = [];
      if (cp.examDoneToday > 0) pracBits.push(`模考 ${cp.examDoneToday} 场`);
      if (cp.noteDoneToday > 0) pracBits.push(`精析 ${cp.noteDoneToday} 篇`);
      const hasPracToday = pracBits.length > 0;
      const pracPillText = hasPracToday
        ? `✓ ${pracBits.join(' · ')}`
        : `实战 ${cp.layer3Minutes}m${cp.pendingNotesMod > 0 ? ` · 待精析 ${cp.pendingNotesMod}` : ''}`;
      const pracPillCls = hasPracToday ? 'is-done' : '';

      // Sub-line workload summary
      let subWorkloadHtml = '';
      if (cp.isAheadCovered) {
        const stretchTxt = cp.optionalStretchNew > 0 ? ` · <span class="cl-stretch-cue">可选加练 +${cp.optionalStretchNew} 词</span>` : '';
        const revDoneTxt = (cp.reviewedToday > 0 && cp.dueAtStartOfDay > 0) ? `SRS 复习 <strong>${cp.dueAtStartOfDay}</strong> ✓ · ` : '';
        subWorkloadHtml = `<span>${revDoneTxt}新词 0m · 实战 <strong>${cp.layer3Minutes}m</strong>${stretchTxt}</span>`;
      } else if (cp.activeStageConquered && cp.dueMod === 0) {
        subWorkloadHtml = `<span>词汇 0 积压 · 实战 <strong>${cp.layer3Minutes}m</strong></span>`;
      } else {
        const bits = [];
        if (cp.mandatoryNew > 0) bits.push(`新词 <strong>${cp.mandatoryNew}</strong> (${cp.layer2Minutes}m)`);
        if (cp.dueAtStartOfDay > 0) bits.push(`SRS 复习 <strong>${cp.dueAtStartOfDay}</strong> (${cp.layer1Minutes}m)`);
        if (cp.layer3Minutes > 0) bits.push(`实战 <strong>${cp.layer3Minutes}m</strong>`);
        subWorkloadHtml = `<span>${bits.length ? bits.join(' · ') : escapeHtml(mm.shortDrill)}</span>`;
      }

      const slipBadgeHtml = cp.projectedSlipDays > 0
        ? `<span class="cl-slip-pill" title="按安全追赶上限（≤1.35×基线）测算的阶段顺延天数">预计顺延 +${cp.projectedSlipDays} 天</span>`
        : '';

      const expandBtnHtml = (cp.scopeConqueredEarly && cp.nextExpandScope)
        ? `<button type="button" class="btn btn-accent-soft btn-sm" data-expand-mod-scope="${m}" data-next-scope="${escapeHtml(cp.nextExpandScope)}" title="仅将本模块词库范围单独拓展至 ${escapeHtml(cp.nextExpandScope)}，其余科目保持原计划">➕ 拓展至 ${escapeHtml(cp.nextExpandScope)}</button>`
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
      const dueCtaHtml = cp.dueMod > 0
        ? `<button type="button" class="btn ${prioritizeDueCta ? 'btn-primary' : 'btn-accent-soft'} btn-sm" data-cp-jump-due="${m}" title="直接进入本科到期/生疏词复习队列，清零后即可完成本科打卡">🔁 ${prioritizeDueCta ? `清零 ${cp.dueMod} 词复习` : `复 ${cp.dueMod} 词`}</button>`
        : '';
      const trainBtnLabel = cp.activePartLabel ? `▶ 直达本组训练` : `▶ 专项训练`;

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
            <div class="cl-dual-tracks" title="双轨独立追踪：词库新学/复习 与 模考/精析实战互不混淆">
              <span class="cl-counter cl-track-pill ${vocabPillCls}">${escapeHtml(vocabPillText)}</span>
              <span class="cl-counter cl-track-pill is-practical ${pracPillCls}">${escapeHtml(pracPillText)}</span>
            </div>
            <div class="cl-actions">
              ${expandBtnHtml}
              ${dueCtaHtml}
              <button type="button" class="btn ${prioritizeDueCta ? '' : 'btn-primary '}btn-sm" data-cp-jump-train="${m}">${trainBtnLabel}</button>
              <button type="button" class="btn btn-sm" data-cp-jump-exam="${m}">🎓 进考场</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const summaryText = `${completedCount} / 4 科今日完成${aheadCoveredCount > 0 ? ` · ${aheadCoveredCount} 科超前已覆盖` : ''}`;
    const allCoveredOrDone = (completedCount + aheadCoveredCount) === 4;

    return `
      <div class="daily-checklist-box" id="daily-checklist-box">
        <div class="cl-head">
          <div>
            <strong class="cl-title">📋 今日节奏打卡清单</strong>
            <span class="cl-sub">未完成/落后科目置顶 · 词库与模考/精析双轨独立记录，超前科目自动均衡补短板</span>
          </div>
          <span class="cl-done-summary ${allCoveredOrDone ? 'is-all-done' : ''}">${escapeHtml(summaryText)}</span>
        </div>
        <div class="cl-list">${rowsHtml}</div>
      </div>
    `;
  }

  let sprintT1BannerDismissed = false;

  function renderPacingSection(data, precomputedPacing) {
    const p = precomputedPacing || computePacingMetrics(data);
    const plan = p.plan;
    const countdownLabel = p.daysLeft === null
      ? '尚未设定考试日期'
      : (p.daysLeft > 0 ? `距考试还剩 ${p.daysLeft} 天（${plan.examDate}）` : (p.daysLeft === 0 ? '今天开考！稳住心态，发挥最佳状态' : `原定考期 ${plan.examDate} 已过`));
    const phaseCls = p.phaseId === 'sprint' ? 'p-sprint' : (p.phaseId === 'intensive' ? 'p-intensive' : '');

    const overloadHtml = p.isOverloaded ? `
      <div class="overload-box" id="overload-escape-box">
        <strong>⚠️ 每日负荷 / 剩余容量超载预警：</strong>三层测算今日需约 <strong>${p.estimatedMinutes} 分钟</strong>（L1 复习 ${p.dueReviewMinutes}m + L2 新词 ${p.vocabNewMinutes}m + L3 实战 ${p.examDrillMinutes}m，预算 ${plan.dailyMinutesBudget}m）${p.checkpoints && Object.values(p.checkpoints).some(c => c.exceedsSprintCapacity) ? '，且当前词库量超出考前有效学习容量' : ''}。一键减压：
        <ul style="margin:5px 0 6px 18px;font-size:12.3px;">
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
    const dismissedExamIso = (data && data.uiMemory && data.uiMemory.sprintT1DismissedExamDate) || '';
    const isSprintBannerDismissed = Boolean(sprintT1BannerDismissed || (plan.examDate && dismissedExamIso === plan.examDate));
    const sprintT1ChoiceHtml = (p.sprintT1ChoiceNeeded && !isSprintBannerDismissed) ? `
      <div class="sprint-choice-box" id="sprint-t1-choice-box">
        <div>
          <strong>🏁 已进入考前冲刺期（距考 ${p.daysLeft} 天）：</strong>
          ${p.sprintUnfinishedT1Mods.map(m => `${modCnMap[m]} T1 尚余 ${p.checkpoints[m].unseenInStage} 未触达 / ${p.checkpoints[m].l1InStage} 生疏`).join('，')}。系统已自动暂存高阶拓展词，避免无谓焦虑；请选择你的冲刺策略：
        </div>
        <div class="escape-actions-row" style="margin-top:8px;">
          ${p.sprintTrimCandidate !== null ? `<button type="button" class="btn btn-primary btn-sm" data-sprint-trim-days="${p.sprintTrimCandidate}">⏱️ 缩减冲刺期至 ${p.sprintTrimCandidate} 天（腾出时间收尾 T1）</button>` : ''}
          <button type="button" class="btn btn-sm" data-sprint-keep-mock="1">🎯 保持冲刺模考模式（专注薄弱词清零 + 全真模考）</button>
        </div>
      </div>
    ` : '';

    const sprintGuardHtml = p.sprintColdStartInjected ? `
      <div class="pack-tip-banner" style="margin-bottom:0;">
        <strong>🚀 冲刺冷启动护航（防 0/0 空转）：</strong>当前范围内暂无积压词条，已自动为你编排今日全真保持手感任务：
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          ${p.sprintColdStartTasks.map(t => `<button type="button" class="btn btn-sm" data-pacing-act="${escapeHtml(t.action)}" data-pacing-mod="${escapeHtml(t.mod)}">${escapeHtml(t.label)}</button>`).join('')}
        </div>
      </div>
    ` : '';

    const modLabels = { listening: '听力 L', reading: '阅读 R', writing: '写作 W', speaking: '口语 S' };
    const gapHtml = `
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
          <span class="mini-label" style="margin:0;">目标分数 vs 模考差距与三层时长自动分配（雅思 0.25 进位总分：目标 ${p.targetOverallCalc.toFixed(1)}${p.currentOverallCalc !== null ? ` · 当前 ${p.currentOverallCalc.toFixed(1)}` : ''}）</span>
          ${p.hasRealScores
            ? `<span style="font-size:11.5px;color:${p.weakestMod ? 'var(--clay)' : 'var(--accent-deep)'};font-weight:600;">${p.weakestMod ? `✨ 已按分差与超前进度动态调节 · 主攻短板：${modLabels[p.weakestMod]}` : '✨ 当前四科均达标 · 已切入轻量保分节奏'}</span>`
            : `<span style="font-size:11.5px;color:var(--ink-faint);">填写最近真实分数后，自动按分差倾斜 Layer-3 实战时长与优先级</span>`}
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
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <span style="font-weight:700;color:var(--ink);">${modLabels[m]} · 目标 ${g.target.toFixed(1)}</span>
                  <span class="intensity-pill is-${mp.tierId}">${mp.tierBadge}</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <span style="color:var(--ink-faint);">当前：${g.current !== null ? g.current.toFixed(1) : '—'}</span>
                  <span class="gap-delta ${g.gap !== null && g.gap <= 0 ? 'is-met' : ''}">${deltaText}</span>
                </div>
                <div class="intensity-mini-bar" title="L1 复习 ${mp.layer1Minutes}m + L2 新词 ${mp.layer2Minutes}m + L3 实战 ${mp.layer3Minutes}m = ${mp.dailyMinutes}m (${mp.sharePct}%)">
                  <div class="intensity-mini-fill is-${mp.tierId}" style="width:${Math.min(100, Math.round(mp.sharePct * 2.2))}%"></div>
                </div>
                <div style="font-size:11px;color:var(--ink-muted);">建议 <strong>${mp.dailyMinutes}m/天</strong>（${mp.sharePct}%）${newCue}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const scopeScopes = ['T1', 'T1+T2', 'T1-T3', 'ALL'];
    const scopeLabels = { T1: '仅 T1', 'T1+T2': '先 T1 → 再 T2', 'T1-T3': '先 T1 → T2 → T3', ALL: '全库 T1–T4' };
    const scopePct = p.totalScopeItems ? Math.min(100, Math.round(((p.totalScopeItems - p.unseenCount) / p.totalScopeItems) * 100)) : 0;
    const roadmapHtml = renderSequentialRoadmapHtml(p);
    const checklistHtml = renderDailyChecklistHtml(p);
    const aheadNote = (p.aheadWaivedMods && p.aheadWaivedMods.length)
      ? `（已豁免 ${p.aheadWaivedMods.length} 科超前新词）`
      : '（互斥计数，与清单完全对齐）';

    return `
      <section class="pacing-card">
        <div class="pacing-head">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:16px;">🗓️ 考试倒推自适应节奏引擎</strong>
              <span class="sc-phase-pill ${phaseCls}">${escapeHtml(p.phaseLabel)}</span>
              <span style="font-size:12.5px;font-weight:700;color:var(--accent-deep);">${escapeHtml(countdownLabel)}</span>
            </div>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:4px;">${escapeHtml(p.phaseDesc)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-open-study-plan">⚙️ 设置考期与目标</button>
          </div>
        </div>

        <div class="pacing-kpi-grid">
          <div class="pacing-kpi">
            <div class="pacing-kpi-val accent">${p.dailyNewQuota} <span style="font-size:12px;font-weight:600;">今日必学新词</span></div>
            <div class="pacing-kpi-label">未学剩余 ${p.unseenCount} 词${escapeHtml(aheadNote)}</div>
          </div>
          <div class="pacing-kpi">
            <div class="pacing-kpi-val">${p.dueReviewCount} <span style="font-size:12px;font-weight:600;">今日待复习</span></div>
            <div class="pacing-kpi-label">今日到期约 ${p.dueReviewMinutes}m · 稳态波峰预估 ${p.steadyReviewWave} 词 (${p.srsWaveMinutes}m)</div>
          </div>
          <div class="pacing-kpi">
            <div class="pacing-kpi-val ${p.isOverloaded ? 'warn' : 'accent'}">${p.estimatedMinutes} / ${plan.dailyMinutesBudget}<span style="font-size:12px;font-weight:600;">m</span></div>
            <div class="pacing-kpi-label">L1 复习 ${p.dueReviewMinutes}m + L2 新词 ${p.vocabNewMinutes}m + L3 实战 ${p.examDrillMinutes}m</div>
          </div>
          <div class="pacing-kpi">
            <div class="pacing-kpi-val">${p.streakDays} <span style="font-size:12px;font-weight:600;">天连击</span></div>
            <div class="pacing-kpi-label">${escapeHtml(p.forecastLabel)}</div>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--ink-muted);">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span>序贯攻克路径：</span>
            ${scopeScopes.map(sc => `<button type="button" class="goal-chip ${plan.vocabScope === sc ? 'active' : ''}" data-quick-scope="${sc}">${scopeLabels[sc]}</button>`).join('')}
          </div>
          <span>范围内共 ${p.totalScopeItems} 词 · 未学 ${p.unseenCount} · 待复习 ${p.dueInScopeCount} · 巩固中 ${p.consolidatingCount} · 稳固 ${p.solidCount}（已触达 ${scopePct}%）${p.dueOutOfScopeCount > 0 ? ` · 另含范围外待复习 ${p.dueOutOfScopeCount}` : ''}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${scopePct}%"></div></div>

        ${roadmapHtml}
        ${sprintT1ChoiceHtml}
        ${overloadHtml}
        ${checklistHtml}

        <div style="font-size:12.5px;color:var(--ink-muted);">📌 <strong>今日四科实战建议：</strong>${escapeHtml(p.examDrillQuotaText)}（当前待复习精析 ${p.pendingNotes} 篇）</div>

        ${sprintGuardHtml}
        ${gapHtml}
      </section>
    `;
  }

  function renderHeatmapAndBalance(data) {
    const today = getTodayIso();
    const log = data.dailyLog || {};
    const days = heatmapRangeDays === 90 ? 90 : 28;
    const cells = [];
    const totalsByMod = { writing: 0, reading: 0, listening: 0, speaking: 0 };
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

    const modSum = totalsByMod.writing + totalsByMod.reading + totalsByMod.listening + totalsByMod.speaking;
    const pctOf = m => modSum ? Math.round((totalsByMod[m] / modSum) * 100) : 25;

    return `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong style="font-size:15px;">📊 学习轨迹热力图与四科均衡度</strong>
            <div style="font-size:12px;color:var(--ink-faint);margin-top:2px;">近 ${days} 天累计完成 ${periodDone} 次有效打卡（模考 ${periodExam} 场 · 词汇 ${periodVocab} 词）</div>
          </div>
          <div class="goal-pills">
            <button type="button" class="goal-chip ${days === 28 ? 'active' : ''}" data-hm-days="28">近 28 天</button>
            <button type="button" class="goal-chip ${days === 90 ? 'active' : ''}" data-hm-days="90">近 90 天</button>
          </div>
        </div>
        <div class="heatmap-grid ${days === 90 ? 'days-90' : ''}">${cells.join('')}</div>
        <div style="margin-top:14px;">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:12px;color:var(--ink-muted);margin-bottom:6px;">
            <span>四科均衡度（近 ${days} 天）：</span>
            <span>写作 ${totalsByMod.writing} (${pctOf('writing')}%) · 阅读 ${totalsByMod.reading} (${pctOf('reading')}%) · 听力 ${totalsByMod.listening} (${pctOf('listening')}%) · 口语 ${totalsByMod.speaking} (${pctOf('speaking')}%)</span>
          </div>
          <div class="skill-balance-bar">
            <div class="sb-seg-writing" style="width:${pctOf('writing')}%" title="写作"></div>
            <div class="sb-seg-reading" style="width:${pctOf('reading')}%" title="阅读"></div>
            <div class="sb-seg-listening" style="width:${pctOf('listening')}%" title="听力"></div>
            <div class="sb-seg-speaking" style="width:${pctOf('speaking')}%" title="口语"></div>
          </div>
        </div>
      </section>
    `;
  }

  let focusPinnedModFilter = 'all';
  let focusPinnedOpen = false;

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
          <div class="pinned-tips-item" style="cursor:pointer;" data-focus-pin-jump="${escapeHtml(t.module)}" title="点击进入${escapeHtml(mm.label)}知识库管理">
            <div style="flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;">
              <span class="kind-pill" style="flex-shrink:0;">${mm.icon} ${mm.label}</span>
              <div style="flex:1;min-width:180px;">${tHtml}</div>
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
          <div class="pinned-tips-item" style="cursor:pointer;" data-focus-pin-jump="${escapeHtml(c.module)}" data-focus-pin-kb="${escapeHtml(c.id)}" title="点击跳转至${escapeHtml(mm.label)}知识库查看完整卡片">
            <div style="flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;">
              <span class="kind-pill" style="flex-shrink:0;">${mm.icon} ${mm.label}</span>
              <strong>${icon} ${escapeHtml(c.title)}</strong>
              ${c.subtitle ? `<span style="color:var(--ink-muted);font-size:12px;">${escapeHtml(c.subtitle)}</span>` : ''}
            </div>
            <span style="font-size:11.5px;color:var(--accent);font-weight:600;flex-shrink:0;">知识库 →</span>
          </div>
        `;
      })
    ].join('');

    return `
      <details class="pinned-tips-strip" id="focus-pinned-digest"${focusPinnedOpen ? ' open' : ''}>
        <summary>
          <span>📌 四科考前置顶锦囊（共 ${totalAll} 条${summaryCounts ? ` · ${summaryCounts}` : ''}）</span>
          <span style="font-size:11.5px;font-weight:600;opacity:0.85;">考前速览 ▾</span>
        </summary>
        <div class="pinned-tips-strip-body">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 10px;">
            <div class="goal-pills">
              <button type="button" class="kb-tag-pill ${activeFilter === 'all' ? 'active' : ''}" data-focus-pin-mod="all">全部 (${totalAll})</button>
              ${modOrder.map(m => `<button type="button" class="kb-tag-pill ${activeFilter === m ? 'active' : ''}" data-focus-pin-mod="${m}">${modMeta[m].label}${countByMod[m] ? ` (${countByMod[m]})` : ''}</button>`).join('')}
            </div>
            <button type="button" class="btn btn-accent-soft btn-sm" id="btn-focus-pin-add">+ 💡 记一条</button>
          </div>
          ${rowsHtml || '<div style="font-size:12.5px;color:var(--ink-faint);padding:4px 2px;">该科目暂无置顶条目，点击右侧「+ 💡 记一条」快速添加。</div>'}
        </div>
      </details>
    `;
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
    const modCardsMap = {
      listening: {
        mod: 'listening',
        title: '🎧 听力 · CD-IELTS 仿真 & 盲拼死磕',
        desc: '持久音频条不中断 + [1][2] 表格/笔记填空 + 句级插值朗读 + 逐字红绿纠错回炉。',
        cta: '进入听力模考'
      },
      reading: {
        mod: 'reading',
        title: '📖 阅读 · 左右分屏考场 & 语境识词',
        desc: '官网可拖拽双栏 + 荧光高亮批注 + 右键划除干扰项 + 实时词数红线 + 精析回溯。',
        cta: '进入阅读模考'
      },
      writing: {
        mod: 'writing',
        title: '✍️ 写作 · 机考分屏实战 & 搭配手敲',
        desc: 'Task 1/2 内置题 & 单句翻译 + 实时词数与拼写检查开关 + 最近作答回放 + 一键复制考官批改 Prompt。',
        cta: '进入写作模考'
      },
      speaking: {
        mod: 'speaking',
        title: '🗣️ 口语 · 1:00→2:00 仿真 & 第三方批改闭环',
        desc: '考官朗读/盲听 + Part 2 草稿纸 + 提示音自动连计时 + 本题最新录音缓存 + 外部批改参考提示卡。',
        cta: '进入口语模考'
      }
    };
    const orderedModSpecs = (pacing.hasRealScores ? pacing.priorityOrder : ['listening', 'reading', 'writing', 'speaking']).map(m => modCardsMap[m]);

    const gridHtml = `
      <div class="focus-grid">
        ${orderedModSpecs.map(spec => {
          const mp = pacing.modulePlans[spec.mod];
          const modDue = dueAll.filter(e => e.mod === spec.mod).length;
          const modNotesTodo = pendingNotes.filter(n => n.module === spec.mod).length;
          const modPackItems = data.packs.filter(p => p.module === spec.mod).reduce((a, p) => a + (p.items ? p.items.length : 0), 0);
          return `
            <div class="focus-mod-card">
              <div class="focus-mod-head">
                <div class="focus-mod-name">${spec.title}</div>
                <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                  <span class="intensity-pill is-${mp.tierId}">${mp.tierBadge} · ${mp.dailyMinutes}m</span>
                  <span class="focus-band-pill">冲 ${mp.target.toFixed(1)}</span>
                </div>
              </div>
              <div class="focus-mod-plan-line">
                <strong>今日计划：</strong>${escapeHtml(mp.drillPlan)}
              </div>
              <div class="focus-mod-desc">${spec.desc}</div>
              <div class="focus-mod-stats">
                <span class="focus-stat-pill ${modDue > 0 ? 'is-warn' : ''}">待攻克词条 ${modDue}</span>
                <span class="focus-stat-pill">待复习精析 ${modNotesTodo}</span>
                <span class="focus-stat-pill">词库 ${modPackItems} 词</span>
              </div>
              <div class="focus-mod-foot">
                <button type="button" class="btn btn-primary btn-sm" data-jump-exam="${spec.mod}">🎓 ${spec.cta}</button>
                <button type="button" class="btn btn-sm" data-jump-train="${spec.mod}">🎯 专项训练</button>
                <button type="button" class="btn btn-sm" data-jump-packs="${spec.mod}">📦 分级词库</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const dueSlice = dueAll.slice(0, 30);
    const modShortName = m => (data.modules[m] && data.modules[m].shortName) || m;

    const srsQueueHtml = `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong style="font-size:15px;">6 档自适应艾宾浩斯 SRS 待攻克词条</strong>
            <div style="font-size:12px;color:var(--ink-faint);margin-top:2px;">L1 生疏(0d) · L2 模糊(2d) · L3 初牢(4d) · L4 稳固(7d) · L5 熟练(15d) · L6 精通(30d)</div>
          </div>
          <div class="srs-summary-pills">
            <span class="srs-pill p-weak">生疏 ${weakCnt}</span>
            <span class="srs-pill p-fuzzy">模糊 ${fuzzyCnt}</span>
            <span class="srs-pill p-solid">已巩固 ${solidCnt}（熟练+ ${masterCnt}）</span>
          </div>
        </div>
        ${dueSlice.length ? `
          <div class="pack-items-card" style="box-shadow:none;">
            ${dueSlice.map((entry, idx) => `
              <div class="pack-item-row">
                <span class="pack-idx">${String(idx + 1).padStart(2, '0')}</span>
                <div class="pack-word-cell">
                  <div class="pack-word-line">
                    <span class="pack-word">${escapeHtml(entry.w)}</span>
                    <span class="kind-pill">${escapeHtml(modShortName(entry.mod))}</span>
                    <span class="kind-pill">${escapeHtml(SRS_TIER_LABELS[entry.level || 1] || 'L1')}</span>
                    ${supportsTTS ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(entry.w)}">🔊 朗读</button>` : ''}
                  </div>
                  <div class="pack-sub-meta">
                    ${entry.level === 1 ? '生疏 · 需今日攻克' : `到期日 ${escapeHtml(entry.due || '')}`}${entry.wrong ? ` · 错拼/误认 ${entry.wrong} 次` : ''}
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
          ${dueAll.length > 30 ? `<div style="font-size:12px;color:var(--ink-faint);margin-top:10px;">仅展示最优先的 30 条，共 ${dueAll.length} 条待攻克词条。</div>` : ''}
        ` : `
          <div class="empty-state" style="padding:26px 18px;">
            <h3>当前暂无到期的 SRS 薄弱词条</h3>
            <p>打开任意模块的「🎯 专项训练」或「🎓 CD-IELTS 考场连刷」，系统会自动为你排程 6 档艾宾浩斯回炉队列。</p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-jump-train="listening">🎧 立即测听力高频 60 词</button>
              <button type="button" class="btn btn-sm" data-jump-exam="reading">📖 立即进阅读仿真考场</button>
            </div>
          </div>
        `}
      </section>
    `;

    const pendingNotesHtml = `
      <section class="focus-section-card">
        <div class="focus-section-head">
          <div>
            <strong style="font-size:15px;">待复习练习精析（${pendingNotes.length}）</strong>
            <div style="font-size:12px;color:var(--ink-faint);margin-top:2px;">支持一键直达「考场作答模式」或回看「考官精析」</div>
          </div>
        </div>
        ${pendingNotes.length ? `
          <div class="card-stack" style="gap:8px;">
            ${pendingNotes.slice(0, 10).map(n => `
              <div class="compact-row" style="padding:9px 12px;border:1px solid var(--line-soft);border-radius:9px;background:var(--subtle);" data-jump-note-mod="${escapeHtml(n.module)}" data-jump-note-id="${escapeHtml(n.id)}">
                <div class="compact-row-left">
                  <span class="card-id">${escapeHtml(n.id)}</span>
                  <span class="kind-pill">${escapeHtml(modShortName(n.module))}</span>
                  <span class="compact-title">${escapeHtml(n.title)}</span>
                </div>
                <div style="display:flex;gap:6px;flex-shrink:0;">
                  <button type="button" class="btn btn-primary btn-sm" data-focus-exam-note="${escapeHtml(n.id)}">📝 考场作答</button>
                  <span style="font-size:12px;color:var(--accent);font-weight:600;align-self:center;">精析 →</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div style="font-size:13px;color:var(--ink-faint);">所有练习精析均已标记为「已掌握」！可以继续粘贴新练习或开启 CD-IELTS 考场连刷。</div>`}
      </section>
    `;

    const kbdTips = `
      <span><span class="kbd-key">Alt+N</span>随手记笔记</span>
      <span><span class="kbd-key">[</span>或<span class="kbd-key">Ctrl+\\</span>收起/展开侧栏</span>
      <span><span class="kbd-key">Ctrl+K</span>或<span class="kbd-key">/</span>快捷搜索</span>
      <span><span class="kbd-key">Space</span>训练区朗读/翻卡</span>
      <span><span class="kbd-key">1</span><span class="kbd-key">2</span><span class="kbd-key">3</span>艾宾浩斯评级</span>
    `;

    return renderFocusPinnedDigest(data) + renderPacingSection(data, pacing) + renderTodayProgressBar(data, true, kbdTips) + gridHtml + renderHeatmapAndBalance(data) + srsQueueHtml + pendingNotesHtml;
  }

  function bindFocusDashboard(container) {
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

    container.querySelectorAll('[data-quick-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        const curPlan = getStudyPlan(getMergedData());
        saveStudyPlan({ ...curPlan, vocabScope: btn.dataset.quickScope, scopeOverrides: {}, _keepStartDate: true });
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
        const curPlan = getStudyPlan(getMergedData());
        if (act === 'shrink-scope' && val) {
          saveStudyPlan({ ...curPlan, vocabScope: val, scopeOverrides: {}, _keepStartDate: true });
          if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
          renderAll();
          showToast(`已将全局词库范围收束至 ${val}，每日负荷已重新测算！`);
        } else if (act === 'raise-budget' && Number(val) > 0) {
          saveStudyPlan({ ...curPlan, dailyMinutesBudget: Number(val), _keepStartDate: true });
          renderAll();
          showToast(`已将每日可用时长预算调至 ${val} 分钟！`);
        } else if (act === 'raise-days' && Number(val) > 0) {
          saveStudyPlan({ ...curPlan, studyDaysPerWeek: Number(val), _keepStartDate: true });
          renderAll();
          showToast(`已将每周学习天数调至 ${val} 天！`);
        } else if (act === 'trim-sprint' && val !== '') {
          saveStudyPlan({ ...curPlan, sprintBufferDays: Number(val), _keepStartDate: true });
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
        sprintT1BannerDismissed = true;
        const curPlan = getStudyPlan(getMergedData());
        if (typeof saveUiMemory === 'function' && curPlan && curPlan.examDate) {
          saveUiMemory({ sprintT1DismissedExamDate: curPlan.examDate });
        }
        renderAll();
        showToast('已确认保持冲刺全真模考模式（专注错词清零 + 计时模考）');
      });
    });

    container.querySelectorAll('[data-cp-jump-due]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.cpJumpDue;
        const freshData = getMergedData();
        if (mod === 'listening' && typeof trainerState !== 'undefined' && trainerState.listening) {
          trainerState.listening.source = 'due';
          trainerState.listening.manualSourceLock = true;
          if (typeof initListeningQueue === 'function') initListeningQueue(freshData);
          navigateTo('listening', 'train');
          showToast('已进入听力待复习队列，清零后自动完成本科打卡！');
        } else if (mod === 'reading' && typeof trainerState !== 'undefined' && trainerState.reading) {
          trainerState.reading.mode = 'vocab';
          trainerState.reading.source = 'due';
          trainerState.reading.manualSourceLock = true;
          if (typeof initReadingVocab === 'function') initReadingVocab(freshData);
          navigateTo('reading', 'train');
          showToast('已进入阅读待复习队列，清零后自动完成本科打卡！');
        } else if (mod === 'writing' && typeof trainerState !== 'undefined' && trainerState.writing) {
          trainerState.writing.mode = 'collocation';
          trainerState.writing.source = 'due';
          trainerState.writing.manualSourceLock = true;
          if (typeof initWritingCollocations === 'function') initWritingCollocations(freshData);
          navigateTo('writing', 'train');
          showToast('已进入写作待复习队列，清零后自动完成本科打卡！');
        } else {
          const srsEl = document.querySelector('[data-focus-srs]');
          if (srsEl) srsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          else jumpToModuleCheckpoint(mod, 'train');
        }
      });
    });

    container.querySelectorAll('[data-cp-jump-train]').forEach(btn => {
      btn.addEventListener('click', () => {
        jumpToModuleCheckpoint(btn.dataset.cpJumpTrain, 'train');
      });
    });
    container.querySelectorAll('[data-cp-jump-exam]').forEach(btn => {
      btn.addEventListener('click', () => {
        openExamSession(btn.dataset.cpJumpExam, 'bundle');
      });
    });

    container.querySelectorAll('[data-pacing-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.pacingMod;
        if (btn.dataset.pacingAct === 'exam') {
          openExamSession(mod, 'bundle');
        } else {
          jumpToModuleCheckpoint(mod, 'train');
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
      btn.addEventListener('click', () => openExamSession(btn.dataset.jumpExam, 'bundle'));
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
        const targetId = row.dataset.jumpNoteId;
        navigateTo(row.dataset.jumpNoteMod, 'notes');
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

  // Study Plan Modal Controller
  const studyPlanModal = document.getElementById('study-plan-modal');
  let spScopeManualOverride = false;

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
    const dailyMinutesBudget = readNum('sp-daily-mins', 90);
    const studyDaysPerWeek = readNum('sp-days-week', 6);
    const sprintBufferDays = readNum('sp-sprint-days', 7);
    return { examDate, targetOverall, targets, currentScores, dailyMinutesBudget, studyDaysPerWeek, sprintBufferDays };
  }

  function applyOverallTargetPreset(overallVal, alsoSyncScope, forceUnlockScope) {
    const preset = getPresetForOverall(overallVal);
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = String(val); };
    setVal('sp-t-listening', preset.targets.listening.toFixed(1));
    setVal('sp-t-reading', preset.targets.reading.toFixed(1));
    setVal('sp-t-writing', preset.targets.writing.toFixed(1));
    setVal('sp-t-speaking', preset.targets.speaking.toFixed(1));
    if (forceUnlockScope) spScopeManualOverride = false;
    updateStudyPlanModalPreview(Boolean(alsoSyncScope));
  }

  function updateStudyPlanModalPreview(allowAutoScope) {
    const draft = readModalTargetsAndCurrent();
    const selectedOverall = draft.targetOverall || 8.0;
    const preset = getPresetForOverall(selectedOverall);
    const { targets, currentScores, dailyMinutesBudget } = draft;
    const calcOverall = calcIeltsOverall(targets);
    const labelEl = document.getElementById('sp-targets-label');
    if (labelEl) {
      const calcTxt = calcOverall !== null ? `当前四科折算总分 ${calcOverall.toFixed(1)}` : '';
      labelEl.textContent = `四科目标分（${preset.label}：L ${preset.targets.listening.toFixed(1)} / R ${preset.targets.reading.toFixed(1)} / W ${preset.targets.writing.toFixed(1)} / S ${preset.targets.speaking.toFixed(1)}${calcTxt ? ` · ${calcTxt}` : ''}，可自由微调）`;
    }

    // Smart context-aware vocabScope recommendation (auto-applies unless user manually locked scope)
    const scopeSel = document.getElementById('sp-vocab-scope');
    const scopeHintEl = document.getElementById('sp-scope-rec-hint');
    const mergedSnap = getMergedData();
    const rec = recommendVocabScope(draft, mergedSnap);
    if (scopeSel && allowAutoScope && !spScopeManualOverride) {
      scopeSel.value = rec.scope;
    }
    const savedPlanForPrev = getStudyPlan(mergedSnap);
    const curScopeForPrev = (scopeSel && scopeSel.value) || savedPlanForPrev.vocabScope;
    const examChanged = draft.examDate !== savedPlanForPrev.examDate;
    const scopeChanged = curScopeForPrev !== savedPlanForPrev.vocabScope;
    const fullPreviewPlan = {
      ...savedPlanForPrev,
      ...draft,
      planStartDate: examChanged ? '' : savedPlanForPrev.planStartDate,
      baselineTouched: examChanged ? captureBaselineTouched(mergedSnap) : savedPlanForPrev.baselineTouched,
      scopeOverrides: scopeChanged ? {} : savedPlanForPrev.scopeOverrides,
      vocabScope: curScopeForPrev
    };
    const snapPreview = computeAdaptivePacingSnapshot(mergedSnap, fullPreviewPlan);

    if (scopeHintEl && scopeSel) {
      const curScope = curScopeForPrev;
      const rmPreview = snapPreview.roadmap;
      const schedLine = rmPreview.hasSchedule
        ? `<div style="margin-top:3px;color:var(--ink-muted);">🗺️ <strong>序贯排期预览：</strong>${rmPreview.nodes.map(nd => `${nd.isSprint ? '冲刺' : nd.tier}（${nd.dateRangeLabel}）`).join(' → ')}</div>`
        : '';
      if (curScope === rec.scope) {
        scopeHintEl.innerHTML = `<span style="color:var(--accent-deep);font-weight:600;">✨ 已按条件推荐「${escapeHtml(rec.label)}」：</span>${escapeHtml(rec.reason)}${schedLine}`;
      } else {
        scopeHintEl.innerHTML = `<span style="color:var(--ochre);font-weight:600;">💡 综合推荐「${escapeHtml(rec.label)}」：</span>${escapeHtml(rec.reason)} <button type="button" class="btn btn-sm" id="btn-sp-apply-rec-scope" style="padding:1px 7px;font-size:11px;margin-left:4px;">采用推荐范围</button>${schedLine}`;
        const applyRecBtn = document.getElementById('btn-sp-apply-rec-scope');
        if (applyRecBtn) {
          applyRecBtn.addEventListener('click', () => {
            spScopeManualOverride = false;
            scopeSel.value = rec.scope;
            updateStudyPlanModalPreview(false);
          });
        }
      }
    }

    const previewEl = document.getElementById('sp-adaptive-preview');
    if (!previewEl) return;
    const modCn = { listening: '听力 L', reading: '阅读 R', writing: '写作 W', speaking: '口语 S' };
    if (!snapPreview.hasRealScores && !fullPreviewPlan.examDate) {
      previewEl.innerHTML = `<span style="color:var(--ink-faint);">💡 填写目标考期或任意单科最近真实分数后，下方将实时演示三层时长配比与每日新词量。</span>`;
      return;
    }
    const curOverall = calcIeltsOverall(currentScores);
    const overloadTag = snapPreview.isOverloaded
      ? `<span style="color:var(--clay);font-weight:700;"> · ⚠️ 预估 ${snapPreview.estimatedMinutes}m 超出预算</span>`
      : ` · 三层合计 ${snapPreview.estimatedMinutes}m`;
    previewEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
        <strong style="color:var(--accent-deep);">⚡ 实时三层自适应配比${curOverall !== null ? `（当前 ${curOverall.toFixed(1)} → 目标 ${(calcOverall || selectedOverall).toFixed(1)}）` : ''}</strong>
        <span style="font-size:11.5px;color:var(--ink-faint);">总预算 ${dailyMinutesBudget}m/天${overloadTag} · 新词 ${snapPreview.dailyNewQuota}/天</span>
      </div>
      <div class="sp-adaptive-grid">
        ${snapPreview.priorityOrder.map(m => {
          const mp = snapPreview.modulePlans[m];
          const gapStr = mp.gap === null ? '未填' : (mp.gap <= 0 ? '已达标' : `差 +${mp.gap.toFixed(1)}`);
          const newTag = mp.isAheadWaived ? '超前免新词' : (mp.mandatoryNew > 0 ? `新词 ${mp.mandatoryNew}` : '0 新词');
          return `
            <div class="sp-adaptive-item">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                <strong>${modCn[m]}</strong>
                <span class="intensity-pill is-${mp.tierId}">${mp.tierBadge}</span>
              </div>
              <div style="font-size:11px;color:var(--ink-muted);">${gapStr} · <strong>${mp.dailyMinutes}m/天</strong>（${mp.sharePct}%）· ${newTag}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function openStudyPlanModal() {
    const mergedSnap = getMergedData();
    const plan = getStudyPlan(mergedSnap);
    const hasSavedPlan = Boolean((localState && localState.studyPlan) || (baseData.meta && baseData.meta.studyPlan));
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
    setVal('sp-daily-mins', plan.dailyMinutesBudget);
    setVal('sp-days-week', plan.studyDaysPerWeek);
    setVal('sp-sprint-days', plan.sprintBufferDays);
    const initialRec = recommendVocabScope(plan, mergedSnap);
    spScopeManualOverride = Boolean(hasSavedPlan && plan.vocabScope && initialRec && plan.vocabScope !== initialRec.scope);
    updateStudyPlanModalPreview(false);
    if (studyPlanModal) studyPlanModal.classList.add('open');
  }
  function closeStudyPlanModal() {
    if (studyPlanModal) studyPlanModal.classList.remove('open');
  }

  (function bindStudyPlanModalOnce() {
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
        updateStudyPlanModalPreview(false);
      });
    }
    ['sp-exam-date', 'sp-t-listening', 'sp-t-reading', 'sp-t-writing', 'sp-t-speaking', 'sp-c-listening', 'sp-c-reading', 'sp-c-writing', 'sp-c-speaking', 'sp-daily-mins', 'sp-days-week', 'sp-sprint-days'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        const handler = () => updateStudyPlanModalPreview(true);
        el.addEventListener('input', handler);
        el.addEventListener('change', handler);
      }
    });
    if (btnSave) {
      btnSave.addEventListener('click', () => {
        const readNumOrNull = id => {
          const v = (document.getElementById(id) && document.getElementById(id).value || '').trim();
          return v === '' ? null : Number(v);
        };
        const examDate = (document.getElementById('sp-exam-date').value || '').trim();
        const plan = {
          examDate,
          targetOverall: Number(document.getElementById('sp-target-overall').value) || 8.0,
          targets: {
            listening: Number(document.getElementById('sp-t-listening').value) || 8.5,
            reading: Number(document.getElementById('sp-t-reading').value) || 8.5,
            writing: Number(document.getElementById('sp-t-writing').value) || 7.5,
            speaking: Number(document.getElementById('sp-t-speaking').value) || 7.5
          },
          currentScores: {
            listening: readNumOrNull('sp-c-listening'),
            reading: readNumOrNull('sp-c-reading'),
            writing: readNumOrNull('sp-c-writing'),
            speaking: readNumOrNull('sp-c-speaking')
          },
          vocabScope: document.getElementById('sp-vocab-scope').value || 'T1+T2',
          dailyMinutesBudget: Number(document.getElementById('sp-daily-mins').value) || 90,
          studyDaysPerWeek: Number(document.getElementById('sp-days-week').value) || 6,
          sprintBufferDays: (() => {
            const rawV = (document.getElementById('sp-sprint-days') && document.getElementById('sp-sprint-days').value || '').trim();
            return (rawV !== '' && !isNaN(Number(rawV))) ? Number(rawV) : 7;
          })()
        };
        saveStudyPlan(plan);
        if (typeof resetModuleAutoAlign === 'function') resetModuleAutoAlign();
        closeStudyPlanModal();
        renderAll();
        showToast('已更新考试计划并重新排定序贯路线图与今日节奏！');
      });
    }
  })();
