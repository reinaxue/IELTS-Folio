  // =========================================================================
  // Tiered Vocabulary & Phrase Packs Explorer (view === 'packs')
  // Performance invariant: ONLY renders 1 active Part (25-40 items) at once!
  // =========================================================================
  function buildPackPlanSignature(data, mod, cp) {
    const plan = typeof getStudyPlan === 'function' ? getStudyPlan(data) : null;
    const scope = plan
      ? (typeof getModuleVocabScope === 'function' ? getModuleVocabScope(plan, mod) : String(plan.vocabScope || ''))
      : '';
    const exam = plan ? String(plan.examDate || '') : '';
    const start = plan ? String(plan.planStartDate || '') : '';
    const ov = (plan && plan.stageOverrides && plan.stageOverrides[mod]) ? String(plan.stageOverrides[mod]) : 'auto';
    const tier = cp && cp.activeTier ? String(cp.activeTier) : '';
    const partId = (cp && cp.activePart && cp.activePart.id) || (cp && cp.activePartId) || '';
    return `${scope}|${exam}|${start}|${ov}|${tier}|${partId}`;
  }

  function resolveCheckpointPackForModule(data, mod, cp) {
    if (!data || !Array.isArray(data.packs)) return null;
    const modPacks = data.packs.filter(p => p && p.module === mod && Array.isArray(p.items) && p.items.length > 0);
    if (!modPacks.length) return null;
    const targetId = (cp && cp.activePart && cp.activePart.id) || (cp && cp.activePartId) || null;
    if (targetId) {
      const exact = modPacks.find(p => p.id === targetId);
      if (exact) return exact;
    }
    const activeTier = cp && cp.activeTier ? cp.activeTier : null;
    if (activeTier) {
      const tierPacks = getModulePacksFiltered(data, mod, activeTier).filter(p => Array.isArray(p.items) && p.items.length > 0);
      if (tierPacks.length) {
        const unf = findNextUnfinishedPack(tierPacks, mod, data.srs || {});
        return unf ? unf.pack : tierPacks[0];
      }
    }
    return null;
  }

  function consumePendingCustomPackJump(data, mod, cp) {
    const ui = packUiState[mod];
    if (!ui || typeof window === 'undefined') return false;
    const pending = window._pendingCustomPackJump;
    if (!pending || typeof pending !== 'object' || pending.mod !== mod) return false;
    const targetId = pending.packId || `PK-${MODULE_PREFIX[mod] || 'W'}-CUSTOM`;
    const allModPacks = getModulePacksFiltered(data, mod, 'all');
    const idx = allModPacks.findIndex(p => p && p.id === targetId);
    window._pendingCustomPackJump = null;
    if (idx < 0) return false;
    ui.tier = 'all';
    ui.partId = targetId;
    ui.partPage = Math.floor(idx / PART_PAGE_SIZE);
    ui.query = '';
    ui.manualTierLock = true;
    ui._manualPartPick = true;
    ui._cpAligned = true;
    if (cp) ui._cpPlanSig = buildPackPlanSignature(data, mod, cp);
    return true;
  }

  function alignPackUiToCheckpoint(data, mod, opts) {
    const ui = packUiState[mod];
    if (!ui) return null;
    const cp = (opts && opts.checkpoint) || (typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null);
    const force = Boolean(opts && opts.force);

    if (!force && consumePendingCustomPackJump(data, mod, cp)) {
      return cp;
    }

    if (!cp || !cp.activeTier) return cp;
    if (typeof ui.manualTierLock !== 'boolean') ui.manualTierLock = false;

    const moduleChanged = Boolean(opts && opts.moduleChanged);
    const sig = buildPackPlanSignature(data, mod, cp);
    const planChanged = Boolean(ui._cpPlanSig && ui._cpPlanSig !== sig);

    if (force) {
      ui.manualTierLock = false;
      ui._manualPartPick = false;
    }

    const isFreshCustom = !force && !moduleChanged && !planChanged && ui._cpAligned && String(ui.partId || '').endsWith('-CUSTOM');
    if (isFreshCustom) return cp;

    const shouldAlign = force || !ui._cpAligned || (planChanged && !ui.manualTierLock) || (moduleChanged && !ui.manualTierLock);
    if (shouldAlign) {
      const tierPacks = getModulePacksFiltered(data, mod, cp.activeTier);
      if (tierPacks.length) {
        ui.tier = cp.activeTier;
        const targetPk = resolveCheckpointPackForModule(data, mod, cp);
        let idx = targetPk ? tierPacks.findIndex(p => p.id === targetPk.id) : -1;
        if (idx < 0) {
          const nextUnf = findNextUnfinishedPack(tierPacks, mod, data.srs || {});
          idx = nextUnf ? nextUnf.index : 0;
        }
        ui.partId = tierPacks[idx].id;
        ui.partPage = Math.floor(idx / PART_PAGE_SIZE);
        ui._manualPartPick = false;
      }
      ui._cpAligned = true;
      ui._cpPlanSig = sig;
    } else if (planChanged) {
      ui._cpPlanSig = sig;
    }
    return cp;
  }

  function persistPartLastStudied(mod) {
    const ui = packUiState[mod];
    if (!ui) return;
    if (!localState.uiMemory) localState.uiMemory = {};
    if (!localState.uiMemory.partLastStudied) localState.uiMemory.partLastStudied = {};
    localState.uiMemory.partLastStudied[mod] = {
      tier: ui.tier,
      partId: ui.partId,
      partPage: ui.partPage
    };
    if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
    saveLocalState({ uiOnly: true });
  }

  function getModulePacksFiltered(data, mod, tierFilter) {
    const modPacks = data.packs.filter(p => p.module === mod);
    if (tierFilter === 'all') return modPacks;
    return modPacks.filter(p => {
      if (p.tier === tierFilter) return true;
      if (p.id.endsWith('-CUSTOM')) return (p.items || []).some(it => it.t === tierFilter);
      return false;
    });
  }

  function findNextUnfinishedPack(packs, mod, srsMap) {
    for (let i = 0; i < packs.length; i++) {
      const pk = packs[i];
      const items = pk.items || [];
      if (!items.length) continue;
      const allSolid = items.every(it => {
        const rec = srsMap[srsKey(mod, it.w)];
        return rec && (rec.level || 0) >= 3;
      });
      if (!allSolid) return { pack: pk, index: i };
    }
    return null;
  }

  const PACK_MASTERY_FILTERS = ['all', 'unlearned', 'weak', 'fuzzy', 'solid'];
  const PACK_MASTERY_LABELS = {
    all: '全部',
    unlearned: '未学',
    weak: '生疏 L1',
    fuzzy: '模糊 L2',
    solid: '已巩固'
  };

  function getPackMasteryFilter(ui) {
    const val = ui && ui.masteryFilter;
    return PACK_MASTERY_FILTERS.includes(val) ? val : 'all';
  }

  function getPackItemSrsLevel(entry, mod, srsMap) {
    const it = entry && entry.item ? entry.item : entry;
    if (!it || !it.w) return 0;
    const rec = srsMap && srsMap[srsKey(mod, it.w)];
    return rec ? (Number(rec.level) || 0) : 0;
  }

  function filterPackItemsByMastery(entries, mod, srsMap, masteryFilter) {
    const list = Array.isArray(entries) ? entries : [];
    const counts = { all: list.length, unlearned: 0, weak: 0, fuzzy: 0, solid: 0 };
    const filtered = [];
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      const lv = getPackItemSrsLevel(entry, mod, srsMap);
      if (lv === 0) counts.unlearned++;
      else if (lv === 1) counts.weak++;
      else if (lv === 2) counts.fuzzy++;
      else counts.solid++;

      if (
        masteryFilter === 'all' ||
        (masteryFilter === 'unlearned' && lv === 0) ||
        (masteryFilter === 'weak' && lv === 1) ||
        (masteryFilter === 'fuzzy' && lv === 2) ||
        (masteryFilter === 'solid' && lv >= 3)
      ) {
        filtered.push(entry);
      }
    }
    return { filtered, counts };
  }

  function renderPackMasteryPillsHtml(counts, activeFilter) {
    return `
      <div class="pack-mastery-pills" role="group" aria-label="按掌握度快筛词条">
        <button type="button" class="pack-mastery-pill ${activeFilter === 'all' ? 'active' : ''}" data-mastery-filter="all">全部 (${counts.all})</button>
        <button type="button" class="pack-mastery-pill ${activeFilter === 'unlearned' ? 'active' : ''}" data-mastery-filter="unlearned">未学 (${counts.unlearned})</button>
        <button type="button" class="pack-mastery-pill ${activeFilter === 'weak' ? 'active' : ''}" data-mastery-filter="weak">生疏 L1 (${counts.weak})</button>
        <button type="button" class="pack-mastery-pill ${activeFilter === 'fuzzy' ? 'active' : ''}" data-mastery-filter="fuzzy">模糊 L2 (${counts.fuzzy})</button>
        <button type="button" class="pack-mastery-pill ${activeFilter === 'solid' ? 'active' : ''}" data-mastery-filter="solid">已巩固 (${counts.solid})</button>
      </div>
    `;
  }

  function renderPackMasteryEmptyHtml(activeFilter, totalCount) {
    const lbl = PACK_MASTERY_LABELS[activeFilter] || '当前条件';
    return `
      <div class="empty-state" style="padding:26px 18px;">
        <h3>当前掌握度筛选下暂无词条</h3>
        <p>本组目前没有处于「${escapeHtml(lbl)}」状态的词条。</p>
        <button type="button" class="btn btn-primary btn-sm" data-reset-pack-mastery="1">显示全部 (${totalCount})</button>
      </div>
    `;
  }

  function renderPackItemsRows(items, mod, srsMap, hideMeaning, showPackTag, isCustomPack) {
    return items.map((entry, idx) => {
      const it = entry.item || entry;
      const srsRec = srsMap[srsKey(mod, it.w)];
      const lv = srsRec ? (srsRec.level || 0) : 0;
      const isPhrase = it.k === 'phrase' || String(it.w || '').includes(' ');
      const metaParts = [];
      if (showPackTag && entry.packPart) metaParts.push(entry.packPart);
      if (it.t && TIER_META[it.t]) metaParts.push(TIER_META[it.t].short);
      if (lv > 0) metaParts.push(SRS_TIER_LABELS[lv] || `L${lv}`);
      if (it.f) metaParts.push(it.f);
      if (it.src) metaParts.push(it.src);
      const morphHtml = typeof renderWordMorphologyStrip === 'function'
        ? renderWordMorphologyStrip(it.w, it.m, it.k, { compact: true, maxDerivs: 4 })
        : '';

      return `
        <div class="pack-item-row" data-pack-word="${escapeHtml(it.w)}">
          <span class="pack-idx">${String(idx + 1).padStart(2, '0')}</span>
          <div class="pack-word-cell">
            <div class="pack-word-line">
              <span class="pack-word">${escapeHtml(it.w)}</span>
              <span class="kind-pill ${isPhrase ? 'k-phrase' : ''}">${isPhrase ? '词组' : '单词'}</span>
              ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(it.w)}" title="播放当前口音发音（优先匹配挂载本地音频目录）">🔊 朗读</button>` : ''}
              <button type="button" class="dict-inline-btn" data-open-dict data-dict-query="${escapeHtml(it.w)}" title="查牛津离线词典">📖</button>
              ${typeof renderVisualLexiconPillHtml === 'function' ? renderVisualLexiconPillHtml(it.w, { compact: true, allowFamilyFallback: true }) : ''}
              ${isCustomPack ? `<button type="button" class="card-icon-btn btn-danger-ghost" data-del-custom-w="${escapeHtml(it.w)}" title="从自定义词袋永久移除（支持已固化词条）">删除</button>` : ''}
            </div>
            ${metaParts.length ? `<div class="pack-sub-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
          </div>
          <div class="pack-meaning-cell">
            <span class="pack-meaning-text ${hideMeaning ? 'is-masked' : ''}" data-peek-meaning="1">${typeof formatVocabMeaning === 'function' ? formatVocabMeaning(it.m, 'full', { w: it.w, tip: it.tip, k: it.k, showCountability: true }) : escapeHtml(it.m)}</span>
            ${typeof renderVocabUsageStrip === 'function' ? `<div class="pack-usage-wrap ${hideMeaning ? 'is-masked-sub' : ''}">${renderVocabUsageStrip(it.w, it.m, it.tip, it.k, true)}</div>` : ''}
            ${morphHtml ? `<div class="pack-morph-wrap ${hideMeaning ? 'is-masked-sub' : ''}">${morphHtml}</div>` : ''}
            ${it.tip ? `<div class="pack-tip-inline">💡 ${formatRich(it.tip)}</div>` : ''}
            ${(mod === 'writing' && it.usage && typeof renderWritingUsagePanel === 'function') ? `
              <details class="pack-usage-drawer ${hideMeaning ? 'is-masked-sub' : ''}">
                <summary class="pack-usage-summary">📖 展开用法、句中位置与 ${(it.usage.examples || []).length} 组高分例句</summary>
                ${renderWritingUsagePanel(it, { compact: true })}
              </details>
            ` : ''}
          </div>
          <div class="srs-group">
            <button type="button" class="srs-btn srs-1 ${lv === 1 ? 'active' : ''}" data-pack-srs="1" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="L1 生疏：今天回炉">生疏</button>
            <button type="button" class="srs-btn srs-2 ${lv === 2 ? 'active' : ''}" data-pack-srs="2" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="L2 模糊：1 天后复盘">模糊</button>
            <button type="button" class="srs-btn srs-3 ${lv >= 3 ? 'active' : ''}" data-pack-srs="3" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="自适应巩固：4→7→15→30 天">牢记</button>
          </div>
        </div>
      `;
    }).join('');
  }

  let _packSearchDebounceTimer = null;

  function buildPackDynamicRegion(data, mod, precomputedCp) {
    const ui = packUiState[mod];
    const filteredPacks = getModulePacksFiltered(data, mod, ui.tier);
    const q = (ui.query || '').trim().toLowerCase();

    if (!filteredPacks.length) {
      return `
        <div class="empty-state">
          <h3>当前筛选下暂无词包</h3>
          <p>可以切换到「全部」分段，或点击下方「⚡ 极速录词」（也可在顶栏「+ 录入 ▾」菜单呼出）3 秒录入个人词汇，也可使用 <code>python scripts/import_vocab.py</code> 批量导入词表。</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-pack-empty-quick">⚡ 极速录词</button>
            <button type="button" class="btn btn-sm" id="btn-pack-empty-train">🎯 直接进入专项训练</button>
          </div>
        </div>
      `;
    }

    const masteryFilter = getPackMasteryFilter(ui);
    if (q) {
      const matches = [];
      for (let pi = 0; pi < filteredPacks.length; pi++) {
        const pk = filteredPacks[pi];
        const items = pk.items || [];
        for (let ii = 0; ii < items.length; ii++) {
          const it = items[ii];
          if (ui.tier !== 'all' && pk.id.endsWith('-CUSTOM') && it.t !== ui.tier) continue;
          if (String(it.w).toLowerCase().includes(q) || String(it.m).toLowerCase().includes(q) || String(it.tip || '').toLowerCase().includes(q)) {
            matches.push({ item: it, packId: pk.id, packPart: `${pk.part} (${pk.tier})` });
          }
        }
      }
      if (!matches.length) {
        return `<div class="empty-state"><h3>未找到匹配「${escapeHtml(ui.query)}」的词条</h3><p>换一个关键词或切换「全部」分段试试。</p></div>`;
      }
      const searchRes = filterPackItemsByMastery(matches, mod, data.srs, masteryFilter);
      const shown = searchRes.filtered.slice(0, 60);
      return `
        <div class="pack-header-card">
          <div class="pack-header-top">
            <div>
              <strong style="font-size:15px;">跨词包检索结果</strong>
              <div style="font-size:12.5px;color:var(--ink-faint);margin-top:2px;">共命中 ${matches.length} 条${masteryFilter !== 'all' ? ` · 当前筛选 ${searchRes.filtered.length} 条` : ''}${searchRes.filtered.length > 60 ? '（为保证流畅性能，仅展示前 60 条，可输入更精确关键词缩小范围）' : ''}</div>
            </div>
            <button type="button" class="btn btn-sm" data-clear-pack-search="1">清除搜索</button>
          </div>
          ${renderPackMasteryPillsHtml(searchRes.counts, masteryFilter)}
        </div>
        <div class="pack-items-card">
          ${shown.length ? renderPackItemsRows(shown, mod, data.srs, ui.hideMeaning, true, false) : renderPackMasteryEmptyHtml(masteryFilter, matches.length)}
        </div>
      `;
    }

    let activeIdx = filteredPacks.findIndex(p => p.id === ui.partId);
    if (activeIdx < 0) {
      activeIdx = 0;
      ui.partId = filteredPacks[0].id;
      ui.partPage = 0;
    } else {
      ui.partPage = Math.floor(activeIdx / PART_PAGE_SIZE);
    }
    const totalPages = Math.max(1, Math.ceil(filteredPacks.length / PART_PAGE_SIZE));
    if (ui.partPage >= totalPages) ui.partPage = totalPages - 1;
    if (ui.partPage < 0) ui.partPage = 0;

    const pageStart = ui.partPage * PART_PAGE_SIZE;
    const pagePacks = filteredPacks.slice(pageStart, pageStart + PART_PAGE_SIZE);
    const activePack = filteredPacks[activeIdx];
    const isCustomPack = String(activePack.id || '').endsWith('-CUSTOM');
    const activeItems = (isCustomPack && ui.tier !== 'all')
      ? (activePack.items || []).filter(it => it.t === ui.tier)
      : (activePack.items || []);

    const activeSolid = activeItems.filter(it => {
      const r = data.srs[srsKey(mod, it.w)];
      return r && (r.level || 0) >= 3;
    }).length;
    const activeFuzzy = activeItems.filter(it => {
      const r = data.srs[srsKey(mod, it.w)];
      return r && r.level === 2;
    }).length;
    const activePct = activeItems.length ? Math.round((activeSolid / activeItems.length) * 100) : 0;
    const activeMasteryRes = filterPackItemsByMastery(activeItems, mod, data.srs, masteryFilter);

    const cp = precomputedCp !== undefined
      ? precomputedCp
      : (typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null);
    const cpPartId = (cp && cp.activePart && cp.activePart.id) || (cp && cp.activePartId) || null;

    const partChipsHtml = pagePacks.map(pk => {
      const pkItems = pk.items || [];
      const mastered = pkItems.filter(it => {
        const r = data.srs[srsKey(mod, it.w)];
        return r && (r.level || 0) >= 3;
      }).length;
      const isAct = pk.id === activePack.id;
      const isCp = Boolean(cpPartId && pk.id === cpPartId);
      return `
        <button type="button" class="part-chip ${isAct ? 'active' : ''} ${isCp ? 'is-checkpoint' : ''}" data-select-part="${escapeHtml(pk.id)}" title="${escapeHtml(pk.title)}${isCp ? '（📍 当前计划节奏点）' : ''}">
          ${isCp ? '<span class="part-cp-pin" aria-hidden="true">📍</span>' : `<span class="tier-dot tier-dot-${escapeHtml(pk.tier || 'T1')}"></span>`}
          <span>${escapeHtml(pk.part || pk.id)}</span>
          <span class="part-chip-prog">${mastered}/${pkItems.length}</span>
        </button>
      `;
    }).join('');

    const pagerHtml = totalPages > 1 ? `
      <div class="part-pager">
        <button type="button" class="btn btn-sm" data-part-page="${ui.partPage - 1}" ${ui.partPage === 0 ? 'disabled' : ''}>← 上一组 Part</button>
        <span>第 ${ui.partPage + 1} / ${totalPages} 页 · 共 ${filteredPacks.length} 组</span>
        <button type="button" class="btn btn-sm" data-part-page="${ui.partPage + 1}" ${ui.partPage >= totalPages - 1 ? 'disabled' : ''}>下一组 Part →</button>
      </div>
    ` : '';

    const t4BannerHtml = (mod === 'reading' && activePack.tier === 'T4') ? `
      <div class="pack-tip-banner">
        <strong>考官备考策略：</strong>这批为阅读拓展认知词，只需在语境中混眼熟识义，无需花时间默写拼写！
      </div>
    ` : '';

    const savedLast = (data.uiMemory && data.uiMemory.partLastStudied && data.uiMemory.partLastStudied[mod]) || null;
    const nextUnfinished = findNextUnfinishedPack(filteredPacks, mod, data.srs);
    const hasCpInFiltered = Boolean(cpPartId && cpPartId !== activePack.id && filteredPacks.some(p => p.id === cpPartId));
    const activeIsCp = Boolean(cpPartId && activePack.id === cpPartId);

    return `
      <div class="part-selector-box">
        <div class="part-selector-head">
          <span>选择分包（每次仅渲染当前 1 组 25–40 词，保持极速响应）</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${hasCpInFiltered ? `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-pack-jump-cp">📍 回到节奏点（${escapeHtml((cp && cp.activePartLabel) || '当前组')}）</button>` : ''}
            ${savedLast && savedLast.partId && savedLast.partId !== activePack.id ? `<button type="button" class="btn btn-sm" id="btn-pack-resume-last">📍 续学上次 Part</button>` : ''}
            ${nextUnfinished && nextUnfinished.pack.id !== activePack.id ? `<button type="button" class="btn btn-accent-soft btn-sm" id="btn-pack-next-unfinished">⏭️ 跳至下一个未清零 Part（${escapeHtml(nextUnfinished.pack.part)}）</button>` : ''}
            <span>共 ${filteredPacks.length} 组</span>
          </div>
        </div>
        <div class="part-chip-grid">${partChipsHtml}</div>
        ${pagerHtml}
      </div>

      <div class="pack-header-card">
        <div class="pack-header-top">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="pack-tier-tag t-${escapeHtml(activePack.tier || 'T1')}">${escapeHtml(activePack.tier || 'T1')} · ${escapeHtml(activePack.tierLabel || '')}</span>
              ${activeIsCp ? `<span class="trainer-stage-badge is-synced">📍 今日计划节奏点</span>` : ''}
              <span class="card-id">${escapeHtml(activePack.id)}</span>
              <span style="font-size:12px;color:var(--ink-faint);">${escapeHtml(activePack.part || '')}</span>
            </div>
            <div style="font-size:16px;font-weight:700;color:var(--ink);">${escapeHtml(activePack.title)}</div>
            ${activePack.subtitle ? `<div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">${escapeHtml(activePack.subtitle)}</div>` : ''}
          </div>
          <button type="button" class="btn btn-primary" data-train-this-pack="${escapeHtml(activePack.id)}">🎯 用本组开启专项训练 →</button>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ink-faint);margin-bottom:5px;font-variant-numeric:tabular-nums;">
            <span>本组掌握进度：已巩固 ${activeSolid} · 模糊 ${activeFuzzy} · 共 ${activeItems.length} 词</span>
            <span>${activePct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${activePct}%"></div></div>
        </div>
        ${renderPackMasteryPillsHtml(activeMasteryRes.counts, masteryFilter)}
      </div>

      ${t4BannerHtml}

      <div class="pack-items-card">
        ${activeMasteryRes.filtered.length
          ? renderPackItemsRows(activeMasteryRes.filtered, mod, data.srs, ui.hideMeaning, false, isCustomPack)
          : renderPackMasteryEmptyHtml(masteryFilter, activeItems.length)}
      </div>
    `;
  }

  function renderPacksView(data, mod) {
    const ui = packUiState[mod];
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
    consumePendingCustomPackJump(data, mod, cp);
    alignPackUiToCheckpoint(data, mod, { checkpoint: cp });
    const modPacks = data.packs.filter(p => p.module === mod);
    const countTier = t => {
      if (t === 'all') return modPacks.reduce((a, p) => a + (p.items ? p.items.length : 0), 0);
      return modPacks.reduce((a, p) => {
        if (p.tier === t) return a + (p.items ? p.items.length : 0);
        if (p.id.endsWith('-CUSTOM')) return a + (p.items || []).filter(it => it.t === t).length;
        return a;
      }, 0);
    };

    const hasT4 = mod === 'reading' || countTier('T4') > 0;
    const tierTabs = [
      { id: 'all', label: '全部', cnt: countTier('all') },
      { id: 'T1', label: '🟢 T1 冲7.0必稳', cnt: countTier('T1') },
      { id: 'T2', label: '🔵 T2 冲7.5核心', cnt: countTier('T2') },
      { id: 'T3', label: '🟡 T3 冲8.0+高阶', cnt: countTier('T3') }
    ];
    if (hasT4) tierTabs.push({ id: 'T4', label: '⚪ T4 阅读混眼熟', cnt: countTier('T4') });

    const showReturnStageChip = Boolean(cp && cp.activeTier && (ui.manualTierLock || ui.tier !== cp.activeTier) && countTier(cp.activeTier) > 0);
    const isTouchPack = typeof isTouchInputMode === 'function' && isTouchInputMode();
    const packCmdpLabel = typeof formatShortcutLabel === 'function' ? formatShortcutLabel('Ctrl+K') : 'Ctrl+K';
    const packSearchPlaceholder = isTouchPack
      ? '在本模块词库中搜索单词、词组或中文释义...'
      : `在本模块词库中搜索单词、词组或中文释义...（${packCmdpLabel}）`;

    return `
      <div class="pack-controls">
        <div class="tier-pills">
          ${tierTabs.map(t => `
            <button type="button" class="tier-pill ${ui.tier === t.id ? 'active' : ''}" data-pack-tier="${t.id}">
              <span>${t.label}</span>
              <span class="tier-pill-cnt">${t.cnt}</span>
            </button>
          `).join('')}
          ${showReturnStageChip ? `
            <button type="button" class="tier-pill is-plan-return" id="btn-pack-return-stage" title="取消手动筛选，恢复自动对齐当前学习计划阶段与节奏点 Part">
              <span>📍 回到计划阶段 (${escapeHtml(cp.activeTier)})</span>
            </button>
          ` : ''}
        </div>
        <div class="pack-search-row">
          <input type="text" class="search-input" id="pack-search-input" value="${escapeHtml(ui.query)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${escapeHtml(packSearchPlaceholder)}">
          <button type="button" class="mode-pill ${ui.hideMeaning ? 'active' : ''}" id="btn-toggle-mask">
            ${ui.hideMeaning ? '👁 显释义' : '🙈 隐释义'}
          </button>
          <button type="button" class="btn btn-sm pack-vl-browser-btn" id="btn-pack-visual-browser" title="浏览易混词与形近词场景图解图鉴（默认优先本库词条）">🎨 辨析图鉴</button>
          <button type="button" class="btn btn-sm" id="btn-pack-quick-add">⚡ 极速录词</button>
        </div>
      </div>
      <div id="pack-results-region">
        ${buildPackDynamicRegion(data, mod, cp)}
      </div>
    `;
  }

  function bindPackDynamicRegion(regionEl, mod) {
    const ui = packUiState[mod];
    const emptyQuick = regionEl.querySelector('#btn-pack-empty-quick');
    if (emptyQuick) emptyQuick.addEventListener('click', () => openQuickWordModal(mod));
    const emptyTrain = regionEl.querySelector('#btn-pack-empty-train');
    if (emptyTrain) emptyTrain.addEventListener('click', () => navigateTo(mod, 'train'));

    const jumpCpBtn = regionEl.querySelector('#btn-pack-jump-cp');
    if (jumpCpBtn) {
      jumpCpBtn.addEventListener('click', () => {
        const data = getMergedData();
        const cp = alignPackUiToCheckpoint(data, mod, { force: true });
        persistPartLastStudied(mod);
        refreshPackDynamicRegion(mod);
        if (cp) showToast(`已定位至当前节奏点：${cp.activeTier}${cp.activePartLabel ? ' · ' + cp.activePartLabel : ''}`);
      });
    }

    const resumeBtn = regionEl.querySelector('#btn-pack-resume-last');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        const data = getMergedData();
        const saved = data.uiMemory && data.uiMemory.partLastStudied && data.uiMemory.partLastStudied[mod];
        if (saved && saved.partId) {
          const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
          ui.tier = saved.tier || 'all';
          ui.partId = saved.partId;
          ui.partPage = Number(saved.partPage) || 0;
          ui.manualTierLock = Boolean(cp && cp.activeTier && ui.tier !== cp.activeTier);
          ui._manualPartPick = true;
          renderAll();
        }
      });
    }

    const nextUnfBtn = regionEl.querySelector('#btn-pack-next-unfinished');
    if (nextUnfBtn) {
      nextUnfBtn.addEventListener('click', () => {
        const data = getMergedData();
        const filtered = getModulePacksFiltered(data, mod, ui.tier);
        const found = findNextUnfinishedPack(filtered, mod, data.srs);
        if (found) {
          ui.partId = found.pack.id;
          ui.partPage = Math.floor(found.index / PART_PAGE_SIZE);
          ui._manualPartPick = true;
          persistPartLastStudied(mod);
          refreshPackDynamicRegion(mod);
          showToast(`已跳至未清零分包：${found.pack.part}`);
        }
      });
    }

    regionEl.querySelectorAll('[data-clear-pack-search]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (_packSearchDebounceTimer) {
          clearTimeout(_packSearchDebounceTimer);
          _packSearchDebounceTimer = null;
        }
        ui.query = '';
        const inp = document.getElementById('pack-search-input');
        if (inp) inp.value = '';
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-mastery-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextVal = btn.dataset.masteryFilter || 'all';
        ui.masteryFilter = PACK_MASTERY_FILTERS.includes(nextVal) ? nextVal : 'all';
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-reset-pack-mastery]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.masteryFilter = 'all';
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-select-part]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.partId = btn.dataset.selectPart;
        ui._manualPartPick = true;
        persistPartLastStudied(mod);
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-part-page]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.partPage = Number(btn.dataset.partPage);
        const data = getMergedData();
        const filtered = getModulePacksFiltered(data, mod, ui.tier);
        const firstOnPage = filtered[ui.partPage * PART_PAGE_SIZE];
        if (firstOnPage) ui.partId = firstOnPage.id;
        ui._manualPartPick = true;
        persistPartLastStudied(mod);
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-train-this-pack]').forEach(btn => {
      btn.addEventListener('click', () => {
        persistPartLastStudied(mod);
        launchTrainerForPack(mod, btn.dataset.trainThisPack);
      });
    });

    const pulsePackRow = row => {
      if (!row) return;
      regionEl.querySelectorAll('.pack-item-row.is-speaking').forEach(el => {
        if (el !== row) { if (el._spkT) { clearTimeout(el._spkT); el._spkT = 0; } el.classList.remove('is-speaking'); }
      });
      if (row._spkT) clearTimeout(row._spkT);
      row.classList.remove('is-speaking');
      void row.offsetWidth;
      row.classList.add('is-speaking');
      row._spkT = setTimeout(() => { row.classList.remove('is-speaking'); row._spkT = 0; }, 460);
    };

    regionEl.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof speakWord === 'function') speakWord(btn.dataset.speak, { rate: 1.0 });
        else speakEnglish(btn.dataset.speak, 1.0);
        pulsePackRow(btn.closest('.pack-item-row'));
      });
    });
    regionEl.querySelectorAll('[data-speak-sentence]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const txt = btn.dataset.speakSentence || '';
        if (!txt) return;
        if (typeof speakText === 'function') speakText(txt, { rate: 0.96 });
        else speakEnglish(txt, 0.96);
      });
    });

    regionEl.querySelectorAll('[data-peek-meaning]').forEach(el => {
      el.addEventListener('click', e => {
        if (el.classList.contains('is-masked')) {
          e.stopPropagation();
          el.classList.toggle('is-peeked');
        }
      });
    });

    const packItemsCard = regionEl.querySelector('.pack-items-card');
    if (packItemsCard) packItemsCard.addEventListener('click', e => {
      const row = e.target && e.target.closest && e.target.closest('.pack-item-row');
      if (!row) return;
      if (e.target.closest('button, a, input, select, textarea, summary, details, [data-open-dict], [data-open-visual-lex], [data-speak], [data-speak-sentence], [data-speak-text], [data-wf-more], .wf-strip, .srs-btn, [data-pack-srs], [data-action], [data-del-custom-w], .pack-meaning-text.is-masked')) return;
      if (window.getSelection && window.getSelection().toString().trim().length > 0) return;
      const w = row.dataset.packWord || '';
      if (!w) return;
      if (typeof speakWord === 'function') speakWord(w, { rate: 1.0 });
      else if (typeof speakText === 'function') speakText(w, { rate: 1.0 });
      else speakEnglish(w, 1.0);
      pulsePackRow(row);
    });

    // Bug 9 Fix + V22/V23 Orphan SRS Cleanup: Delete custom words cleanly with tombstone & clean orphan SRS
    regionEl.querySelectorAll('[data-del-custom-w]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const rawW = btn.dataset.delCustomW;
        const cleanW = String(rawW || '').trim();
        if (!cleanW) return;
        const executeDelete = () => {
          const low = cleanW.toLowerCase();
          const curData = getMergedData();
          const existsInBuiltIn = (curData.packs || []).some(pk =>
            pk && pk.module === mod && !String(pk.id || '').endsWith('-CUSTOM') &&
            Array.isArray(pk.items) && pk.items.some(it => it && String(it.w || '').trim().toLowerCase() === low)
          );
          localState.customWords = (localState.customWords || []).filter(cw => !(cw && cw.mod === mod && String(cw.w || '').trim().toLowerCase() === low));
          if (!Array.isArray(localState.deletedCustomWords)) localState.deletedCustomWords = [];
          const alreadyTombstoned = localState.deletedCustomWords.some(d => {
            if (!d) return false;
            if (typeof d === 'string') {
              const dl = d.trim().toLowerCase();
              return dl === `${mod}::${low}` || dl === `${mod}|${low}`;
            }
            return d.mod === mod && String(d.w || '').trim().toLowerCase() === low;
          });
          if (!alreadyTombstoned) {
            localState.deletedCustomWords.push({ mod, w: cleanW });
          }
          let cleanedSrs = false;
          if (!existsInBuiltIn) {
            const sKey = srsKey(mod, cleanW);
            const legacyKey = `${mod}::${low}`;
            if (localState.srs && typeof localState.srs === 'object') {
              if (Object.prototype.hasOwnProperty.call(localState.srs, sKey)) {
                delete localState.srs[sKey];
                cleanedSrs = true;
              }
              if (Object.prototype.hasOwnProperty.call(localState.srs, legacyKey)) {
                delete localState.srs[legacyKey];
                cleanedSrs = true;
              }
            }
            if (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.srs && typeof baseData.meta.srs === 'object') {
              let bakedChanged = false;
              if (Object.prototype.hasOwnProperty.call(baseData.meta.srs, sKey)) {
                delete baseData.meta.srs[sKey];
                cleanedSrs = true;
                bakedChanged = true;
              }
              if (Object.prototype.hasOwnProperty.call(baseData.meta.srs, legacyKey)) {
                delete baseData.meta.srs[legacyKey];
                cleanedSrs = true;
                bakedChanged = true;
              }
              if (bakedChanged && typeof invalidateBakedSrsCache === 'function') invalidateBakedSrsCache();
            }
            if (localState.uiMemory && localState.uiMemory.srsTodayTrack && typeof localState.uiMemory.srsTodayTrack === 'object') {
              const tr = localState.uiMemory.srsTodayTrack;
              ['creditedNew', 'creditedReview', 'untracked'].forEach(arrKey => {
                if (Array.isArray(tr[arrKey])) {
                  tr[arrKey] = tr[arrKey].filter(k => k !== sKey && k !== legacyKey);
                }
              });
            }
            if (typeof packMeaningIndex !== 'undefined' && packMeaningIndex && typeof packMeaningIndex.delete === 'function') {
              packMeaningIndex.delete(sKey);
            }
            if (typeof packWordCaseIndex !== 'undefined' && packWordCaseIndex && typeof packWordCaseIndex.delete === 'function') {
              packWordCaseIndex.delete(sKey);
            }
            if (typeof resetCompactedSrsCache === 'function') resetCompactedSrsCache();
          }
          if (typeof bumpPacksRev === 'function') bumpPacksRev();
          else if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
          markDirty();
          renderAll();
          showToast(cleanedSrs ? `已移除自定义词条「${cleanW}」并同步清理孤立 SRS 记录` : `已移除自定义词条「${cleanW}」`);
        };
        const msg = `确认从自定义词袋删除「${cleanW}」吗？`;
        if (typeof confirmActionSafe === 'function') {
          confirmActionSafe(msg, { title: '删除自定义词条', confirmText: '删除', danger: true }, executeDelete);
        } else if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
          if (window.confirm(msg)) executeDelete();
        } else {
          executeDelete();
        }
      });
    });

    regionEl.querySelectorAll('[data-pack-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const prevData = getMergedData();
        const prevCp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(prevData, mod) : null;
        const prevTier = prevCp ? prevCp.activeTier : null;
        const lv = Number(btn.dataset.packSrs);
        setSrsRating(mod, btn.dataset.w, btn.dataset.m, lv, true);
        persistPartLastStudied(mod);
        const data = getMergedData();
        const nextCp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
        renderSidebar(data);
        refreshPackDynamicRegion(mod, data, nextCp);
        if (typeof refreshModuleCheckpointStrip === 'function') refreshModuleCheckpointStrip(mod, data, nextCp);
        if (prevTier && nextCp && nextCp.activeTier && nextCp.activeTier !== prevTier && !nextCp.isManualOverride) {
          showToast(`🎉 恭喜攻克 ${prevTier}！本模块已自动解锁下一阶段 ${nextCp.activeTier}`);
        }
      });
    });
  }

  function refreshPackDynamicRegion(mod, existingData, precomputedCp) {
    const regionEl = document.getElementById('pack-results-region');
    if (!regionEl) return;
    const data = existingData || getMergedData();
    regionEl.innerHTML = buildPackDynamicRegion(data, mod, precomputedCp);
    bindPackDynamicRegion(regionEl, mod);
  }

  function bindPacksView(container, mod) {
    const ui = packUiState[mod];
    container.querySelectorAll('[data-pack-tier]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTier = btn.dataset.packTier;
        const data = getMergedData();
        const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
        ui.tier = nextTier;
        ui.partId = null;
        ui.partPage = 0;
        ui._manualPartPick = false;
        if (cp && cp.activeTier && nextTier !== cp.activeTier) {
          ui.manualTierLock = true;
        } else {
          ui.manualTierLock = false;
          if (cp && cp.activeTier && nextTier === cp.activeTier) {
            const tierPacks = getModulePacksFiltered(data, mod, nextTier);
            const targetPk = resolveCheckpointPackForModule(data, mod, cp);
            if (targetPk) {
              const idx = tierPacks.findIndex(p => p.id === targetPk.id);
              if (idx >= 0) {
                ui.partId = targetPk.id;
                ui.partPage = Math.floor(idx / PART_PAGE_SIZE);
              }
            }
          }
        }
        persistPartLastStudied(mod);
        renderAll();
      });
    });

    const returnStageBtn = document.getElementById('btn-pack-return-stage');
    if (returnStageBtn) {
      returnStageBtn.addEventListener('click', () => {
        const data = getMergedData();
        const cp = alignPackUiToCheckpoint(data, mod, { force: true });
        persistPartLastStudied(mod);
        renderAll();
        if (cp) showToast(`已回到计划阶段 ${cp.activeTier}${cp.activePartLabel ? ' · ' + cp.activePartLabel : ''}`);
      });
    }

    const searchInp = document.getElementById('pack-search-input');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        ui.query = searchInp.value;
        if (_packSearchDebounceTimer) {
          clearTimeout(_packSearchDebounceTimer);
          _packSearchDebounceTimer = null;
        }
        if (!ui.query.trim()) {
          refreshPackDynamicRegion(mod);
          return;
        }
        _packSearchDebounceTimer = setTimeout(() => {
          _packSearchDebounceTimer = null;
          refreshPackDynamicRegion(mod);
        }, 180);
      });
      searchInp.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.isComposing) {
          if (_packSearchDebounceTimer) {
            clearTimeout(_packSearchDebounceTimer);
            _packSearchDebounceTimer = null;
          }
          ui.query = searchInp.value;
          refreshPackDynamicRegion(mod);
        }
      });
    }

    const maskBtn = document.getElementById('btn-toggle-mask');
    if (maskBtn) {
      maskBtn.addEventListener('click', () => {
        ui.hideMeaning = !ui.hideMeaning;
        maskBtn.classList.toggle('active', ui.hideMeaning);
        maskBtn.textContent = ui.hideMeaning ? '👁 显释义' : '🙈 隐释义';
        refreshPackDynamicRegion(mod);
      });
    }

    const vlBrowserBtn = document.getElementById('btn-pack-visual-browser');
    if (vlBrowserBtn) {
      vlBrowserBtn.addEventListener('click', () => {
        if (typeof openVisualLexiconBrowser === 'function') {
          openVisualLexiconBrowser({ onlyMyVocab: true });
        } else if (typeof openCommandPalette === 'function') {
          openCommandPalette('', { scope: 'visuals', onlyMyVocab: true });
        }
      });
    }

    const quickBtn = document.getElementById('btn-pack-quick-add');
    if (quickBtn) quickBtn.addEventListener('click', () => openQuickWordModal(mod));

    const regionEl = document.getElementById('pack-results-region');
    if (regionEl) bindPackDynamicRegion(regionEl, mod);
  }

  function launchTrainerForPack(mod, packId, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const data = getMergedData();
    if (o.returnTo && typeof setTrainerReturnTarget === 'function') {
      setTrainerReturnTarget(o.returnTo);
    } else if (typeof captureCurrentReturnTarget === 'function') {
      captureCurrentReturnTarget();
    }
    const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, mod) : null;
    const cpPartId = (cp && cp.activePart && cp.activePart.id) || (cp && cp.activePartId) || null;
    const isDiverged = Boolean(cpPartId && packId !== cpPartId);
    if (trainerState && trainerState[mod]) {
      trainerState[mod].dueAheadDays = 0;
      trainerState[mod]._cpAutoAligned = true;
      trainerState[mod]._cpNeedsRefresh = false;
      trainerState[mod].manualSourceLock = isDiverged;
      if (cp) trainerState[mod]._cpPlanSig = buildPackPlanSignature(data, mod, cp);
    }
    const wantLobby = o.openLobby !== false;
    const allowLobby = wantLobby && (typeof shouldOpenReadyLobby !== 'function' || shouldOpenReadyLobby());
    if (mod === 'listening') {
      trainerState.listening.source = 'pack';
      trainerState.listening.packId = packId;
      initListeningQueue(data);
    } else if (mod === 'reading') {
      trainerState.reading.mode = 'vocab';
      trainerState.reading.source = 'pack';
      trainerState.reading.packId = packId;
      initReadingVocab(data);
    } else if (mod === 'writing') {
      trainerState.writing.mode = 'collocation';
      trainerState.writing.source = 'pack';
      trainerState.writing.packId = packId;
      initWritingCollocations(data);
    } else if (mod === 'speaking') {
      trainerState.speaking.packId = packId;
      trainerState.speaking.flashSource = 'pack';
      trainerState.speaking.flashPackId = packId;
      trainerState.speaking._flashNeedsInit = true;
      drawSpeakingPhrases(data);
      if (trainerState.speaking.mode === 'flash' && typeof initSpeakingFlashQueue === 'function') {
        initSpeakingFlashQueue(data, { openPreview: allowLobby });
      }
    }
    if (allowLobby && typeof openTrainerReadyLobby === 'function') {
      openTrainerReadyLobby(mod);
    }
    navigateTo(mod, 'train', { skipLobby: !wantLobby });
    if (typeof shouldOpenReadyLobby === 'function' && wantLobby && shouldOpenReadyLobby()) {
      showToast('已载入本组词表（倒计时暂未开始，可先速览再开练）');
    } else {
      showToast('已将该词包载入专项训练！');
    }
  }
