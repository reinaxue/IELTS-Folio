  // =========================================================================
  // Tiered Vocabulary & Phrase Packs Explorer (view === 'packs')
  // Performance invariant: ONLY renders 1 active Part (25-40 items) at once!
  // =========================================================================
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
    saveLocalState();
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

      return `
        <div class="pack-item-row">
          <span class="pack-idx">${String(idx + 1).padStart(2, '0')}</span>
          <div class="pack-word-cell">
            <div class="pack-word-line">
              <span class="pack-word">${escapeHtml(it.w)}</span>
              <span class="kind-pill ${isPhrase ? 'k-phrase' : ''}">${isPhrase ? '词组' : '单词'}</span>
              ${(supportsTTS || typeof speakWord === 'function') ? `<button type="button" class="tts-btn" data-speak="${escapeHtml(it.w)}" title="播放当前口音发音（优先匹配挂载本地音频目录）">🔊 朗读</button>` : ''}
              ${isCustomPack ? `<button type="button" class="card-icon-btn btn-danger-ghost" data-del-custom-w="${escapeHtml(it.w)}" title="从自定义词袋永久移除（支持已固化词条）">删除</button>` : ''}
            </div>
            ${metaParts.length ? `<div class="pack-sub-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
          </div>
          <div class="pack-meaning-cell">
            <span class="pack-meaning-text ${hideMeaning ? 'is-masked' : ''}" data-peek-meaning="1">${escapeHtml(it.m)}</span>
            ${it.tip ? `<div class="pack-tip-inline">💡 ${formatRich(it.tip)}</div>` : ''}
          </div>
          <div class="srs-group">
            <button type="button" class="srs-btn srs-1 ${lv === 1 ? 'active' : ''}" data-pack-srs="1" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="L1 生疏：今天回炉">生疏</button>
            <button type="button" class="srs-btn srs-2 ${lv === 2 ? 'active' : ''}" data-pack-srs="2" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="L2 模糊：2 天后复盘">模糊</button>
            <button type="button" class="srs-btn srs-3 ${lv >= 3 ? 'active' : ''}" data-pack-srs="3" data-w="${escapeHtml(it.w)}" data-m="${escapeHtml(it.m)}" title="自适应巩固：4→7→15→30 天">牢记</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function buildPackDynamicRegion(data, mod) {
    const ui = packUiState[mod];
    const filteredPacks = getModulePacksFiltered(data, mod, ui.tier);
    const q = (ui.query || '').trim().toLowerCase();

    if (!filteredPacks.length) {
      return `
        <div class="empty-state">
          <h3>当前筛选下暂无词包</h3>
          <p>可以切换到「全部」分段，或点击左下角「⚡ 极速录词」3 秒录入个人词汇，也可使用 <code>python scripts/import_vocab.py</code> 批量导入词表。</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-pack-empty-quick">⚡ 极速录词</button>
            <button type="button" class="btn btn-sm" id="btn-pack-empty-train">🎯 直接进入专项训练</button>
          </div>
        </div>
      `;
    }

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
      const shown = matches.slice(0, 60);
      return `
        <div class="pack-header-card">
          <div class="pack-header-top">
            <div>
              <strong style="font-size:15px;">跨词包检索结果</strong>
              <div style="font-size:12.5px;color:var(--ink-faint);margin-top:2px;">共命中 ${matches.length} 条${matches.length > 60 ? '（为保证流畅性能，仅展示前 60 条，可输入更精确关键词缩小范围）' : ''}</div>
            </div>
            <button type="button" class="btn btn-sm" data-clear-pack-search="1">清除搜索</button>
          </div>
        </div>
        <div class="pack-items-card">
          ${renderPackItemsRows(shown, mod, data.srs, ui.hideMeaning, true, false)}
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

    const partChipsHtml = pagePacks.map(pk => {
      const pkItems = pk.items || [];
      const mastered = pkItems.filter(it => {
        const r = data.srs[srsKey(mod, it.w)];
        return r && (r.level || 0) >= 3;
      }).length;
      const isAct = pk.id === activePack.id;
      return `
        <button type="button" class="part-chip ${isAct ? 'active' : ''}" data-select-part="${escapeHtml(pk.id)}" title="${escapeHtml(pk.title)}">
          <span class="tier-dot tier-dot-${escapeHtml(pk.tier || 'T1')}"></span>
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

    return `
      <div class="part-selector-box">
        <div class="part-selector-head">
          <span>选择分包（每次仅渲染当前 1 组 25–40 词，保持极速响应）</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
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
      </div>

      ${t4BannerHtml}

      <div class="pack-items-card">
        ${renderPackItemsRows(activeItems, mod, data.srs, ui.hideMeaning, false, isCustomPack)}
      </div>
    `;
  }

  function renderPacksView(data, mod) {
    const ui = packUiState[mod];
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

    return `
      <div class="pack-controls">
        <div class="tier-pills">
          ${tierTabs.map(t => `
            <button type="button" class="tier-pill ${ui.tier === t.id ? 'active' : ''}" data-pack-tier="${t.id}">
              <span>${t.label}</span>
              <span class="tier-pill-cnt">${t.cnt}</span>
            </button>
          `).join('')}
        </div>
        <div class="pack-search-row">
          <input type="text" class="search-input" id="pack-search-input" value="${escapeHtml(ui.query)}" placeholder="在本模块词库中搜索单词、词组或中文释义...（Ctrl+K）">
          <button type="button" class="mode-pill ${ui.hideMeaning ? 'active' : ''}" id="btn-toggle-mask">
            ${ui.hideMeaning ? '遮挡释义：开' : '遮挡释义：关'}
          </button>
          <button type="button" class="btn btn-sm" id="btn-pack-quick-add">⚡ 极速录词</button>
        </div>
      </div>
      <div id="pack-results-region">
        ${buildPackDynamicRegion(data, mod)}
      </div>
    `;
  }

  function bindPackDynamicRegion(regionEl, mod) {
    const ui = packUiState[mod];
    const emptyQuick = regionEl.querySelector('#btn-pack-empty-quick');
    if (emptyQuick) emptyQuick.addEventListener('click', () => openQuickWordModal(mod));
    const emptyTrain = regionEl.querySelector('#btn-pack-empty-train');
    if (emptyTrain) emptyTrain.addEventListener('click', () => navigateTo(mod, 'train'));

    const resumeBtn = regionEl.querySelector('#btn-pack-resume-last');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        const data = getMergedData();
        const saved = data.uiMemory && data.uiMemory.partLastStudied && data.uiMemory.partLastStudied[mod];
        if (saved && saved.partId) {
          ui.tier = saved.tier || 'all';
          ui.partId = saved.partId;
          ui.partPage = Number(saved.partPage) || 0;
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
          persistPartLastStudied(mod);
          refreshPackDynamicRegion(mod);
          showToast(`已跳至未清零分包：${found.pack.part}`);
        }
      });
    }

    regionEl.querySelectorAll('[data-clear-pack-search]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.query = '';
        const inp = document.getElementById('pack-search-input');
        if (inp) inp.value = '';
        refreshPackDynamicRegion(mod);
      });
    });

    regionEl.querySelectorAll('[data-select-part]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.partId = btn.dataset.selectPart;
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

    regionEl.querySelectorAll('[data-speak]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof speakWord === 'function') speakWord(btn.dataset.speak, { rate: 1.0 });
        else speakEnglish(btn.dataset.speak, 1.0);
      });
    });

    regionEl.querySelectorAll('[data-peek-meaning]').forEach(el => {
      el.addEventListener('click', () => {
        if (el.classList.contains('is-masked')) el.classList.toggle('is-peeked');
      });
    });

    // Bug 9 Fix: Delete custom words cleanly with tombstone (handles baked PK-*-CUSTOM items too!)
    regionEl.querySelectorAll('[data-del-custom-w]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const w = btn.dataset.delCustomW;
        if (!window.confirm(`确认从自定义词袋删除「${w}」吗？`)) return;
        const low = String(w).trim().toLowerCase();
        localState.customWords = (localState.customWords || []).filter(cw => !(cw.mod === mod && String(cw.w).trim().toLowerCase() === low));
        if (!Array.isArray(localState.deletedCustomWords)) localState.deletedCustomWords = [];
        if (!localState.deletedCustomWords.some(d => d.mod === mod && String(d.w).trim().toLowerCase() === low)) {
          localState.deletedCustomWords.push({ mod, w });
        }
        markDirty();
        renderAll();
        showToast(`已移除自定义词条「${w}」`);
      });
    });

    regionEl.querySelectorAll('[data-pack-srs]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lv = Number(btn.dataset.packSrs);
        setSrsRating(mod, btn.dataset.w, btn.dataset.m, lv, true);
        persistPartLastStudied(mod);
        const data = getMergedData();
        renderSidebar(data);
        refreshPackDynamicRegion(mod);
      });
    });
  }

  function refreshPackDynamicRegion(mod) {
    const regionEl = document.getElementById('pack-results-region');
    if (!regionEl) return;
    const data = getMergedData();
    regionEl.innerHTML = buildPackDynamicRegion(data, mod);
    bindPackDynamicRegion(regionEl, mod);
  }

  function bindPacksView(container, mod) {
    const ui = packUiState[mod];
    container.querySelectorAll('[data-pack-tier]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.tier = btn.dataset.packTier;
        ui.partId = null;
        ui.partPage = 0;
        persistPartLastStudied(mod);
        renderAll();
      });
    });

    const searchInp = document.getElementById('pack-search-input');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        ui.query = searchInp.value;
        refreshPackDynamicRegion(mod);
      });
    }

    const maskBtn = document.getElementById('btn-toggle-mask');
    if (maskBtn) {
      maskBtn.addEventListener('click', () => {
        ui.hideMeaning = !ui.hideMeaning;
        maskBtn.classList.toggle('active', ui.hideMeaning);
        maskBtn.textContent = ui.hideMeaning ? '遮挡释义：开' : '遮挡释义：关';
        refreshPackDynamicRegion(mod);
      });
    }

    const quickBtn = document.getElementById('btn-pack-quick-add');
    if (quickBtn) quickBtn.addEventListener('click', () => openQuickWordModal(mod));

    const regionEl = document.getElementById('pack-results-region');
    if (regionEl) bindPackDynamicRegion(regionEl, mod);
  }

  function launchTrainerForPack(mod, packId) {
    const data = getMergedData();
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
      drawSpeakingPhrases(data);
    }
    navigateTo(mod, 'train');
    showToast('已将该词包载入专项训练！');
  }
