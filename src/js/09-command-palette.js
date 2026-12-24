  // =========================================================================
  // 09-command-palette.js · Global Instant Lookup & Command Palette (Ctrl+K)
  // Zero-latency (<30ms) search across Vocab (+Morphology/Derivatives),
  // Notes, Knowledge/Tips & Quick Workflow Commands.
  // =========================================================================
  const CMDP_MOD_META = {
    listening: { icon: '🎧', short: '听力', name: '听力 Listening' },
    reading: { icon: '📖', short: '阅读', name: '阅读 Reading' },
    writing: { icon: '✍️', short: '写作', name: '写作 Writing' },
    speaking: { icon: '🗣️', short: '口语', name: '口语 Speaking' }
  };

  const cmdpState = {
    open: false,
    scope: 'all', // 'all' | 'vocab' | 'notes' | 'commands'
    query: '',
    activeIdx: 0,
    items: [],
    prevFocusEl: null,
    vocabCacheSig: '',
    vocabCache: []
  };

  function buildCmdpVocabCacheSignature(data) {
    const packsRev = typeof _packsRev !== 'undefined' ? _packsRev : 0;
    const basePacksLen = (typeof baseData !== 'undefined' && baseData && Array.isArray(baseData.packs))
      ? baseData.packs.length : 0;
    const packs = Array.isArray(data && data.packs) ? data.packs : [];
    let totalItems = 0;
    for (let i = 0; i < packs.length; i++) {
      const pk = packs[i];
      if (pk && Array.isArray(pk.items)) totalItems += pk.items.length;
    }
    const cw = (typeof localState !== 'undefined' && localState && Array.isArray(localState.customWords))
      ? localState.customWords : [];
    const del = (typeof localState !== 'undefined' && localState && Array.isArray(localState.deletedCustomWords))
      ? localState.deletedCustomWords : [];
    const lastCw = cw.length ? `${cw[cw.length - 1].mod || ''}:${cw[cw.length - 1].w || ''}:${cw[cw.length - 1].m || ''}` : '';
    const lastDel = del.length ? `${del[del.length - 1].mod || ''}:${del[del.length - 1].w || ''}` : '';
    const hasMorph = typeof getWordMorphology === 'function' ? '1' : '0';
    return `${packsRev}|${basePacksLen}|${packs.length}|${totalItems}|${cw.length}|${del.length}|${lastCw}|${lastDel}|${hasMorph}`;
  }

  function getCmdpVocabIndex(data) {
    const sig = buildCmdpVocabCacheSignature(data);
    if (cmdpState.vocabCacheSig === sig && cmdpState.vocabCache.length > 0) {
      return cmdpState.vocabCache;
    }
    const packs = Array.isArray(data && data.packs) ? data.packs : [];
    const hasMorph = typeof getWordMorphology === 'function';
    const seenModWord = new Set();
    const morphByWord = new Map();
    const list = [];

    for (let pi = 0; pi < packs.length; pi++) {
      const pk = packs[pi];
      if (!pk || !pk.module || !Array.isArray(pk.items)) continue;
      const mod = pk.module;
      const packId = pk.id || '';
      const part = pk.part || packId;
      const packTier = pk.tier || 'T1';
      for (let ii = 0; ii < pk.items.length; ii++) {
        const it = pk.items[ii];
        if (!it || !it.w) continue;
        const wStr = String(it.w).trim();
        const wLow = wStr.toLowerCase();
        const dedupKey = `${mod}::${wLow}`;
        if (seenModWord.has(dedupKey)) continue;
        seenModWord.add(dedupKey);

        const mStr = String(it.m || '');
        const tipStr = String(it.tip || '');
        const kStr = it.k || (wStr.includes(' ') ? 'phrase' : 'word');
        let morphTokens = '';
        let morphPairs = null;

        if (hasMorph && kStr !== 'phrase' && !wLow.includes(' ')) {
          const posMatches = mStr.match(/(?:^|[\s;；,/（(])(?:v|vt|vi|vlink|n|adj|adv)\./gi);
          const posSig = posMatches ? Array.from(new Set(posMatches.map(x => x.replace(/^[^a-z]+/i, '').toLowerCase()))).sort().join(',') : '';
          const morphCacheKey = `${wLow}|${posSig}`;
          if (morphByWord.has(morphCacheKey)) {
            const cachedM = morphByWord.get(morphCacheKey);
            morphTokens = cachedM.tokens;
            morphPairs = cachedM.pairs;
          } else {
            try {
              const mo = getWordMorphology(wStr, mStr, kStr);
              if (mo && (Array.isArray(mo.derivatives) || Array.isArray(mo.inflections))) {
                const tokSet = new Set();
                if (Array.isArray(mo.derivatives)) {
                  for (let di = 0; di < mo.derivatives.length; di++) {
                    const dw = mo.derivatives[di] && mo.derivatives[di].w;
                    if (dw) tokSet.add(String(dw).trim().toLowerCase());
                  }
                }
                if (Array.isArray(mo.inflections)) {
                  for (let fi = 0; fi < mo.inflections.length; fi++) {
                    const fm = mo.inflections[fi] && mo.inflections[fi].form;
                    if (fm) {
                      String(fm).replace(/\([^)]*\)|（[^）]*）/g, ' ').split(/[\/,，·\s]+/).forEach(partForm => {
                        const cleanF = partForm.trim().toLowerCase();
                        if (cleanF && cleanF !== wLow && /^[a-z'-]+$/.test(cleanF)) tokSet.add(cleanF);
                      });
                    }
                  }
                }
                const toks = Array.from(tokSet);
                if (toks.length) {
                  morphTokens = '|' + toks.join('|') + '|';
                  morphPairs = toks;
                }
              }
            } catch (e) {}
            morphByWord.set(morphCacheKey, { tokens: morphTokens, pairs: morphPairs });
          }
        }

        list.push({
          mod,
          packId,
          part,
          tier: it.t || packTier,
          w: wStr,
          wLow,
          m: mStr,
          mLow: mStr.toLowerCase(),
          tip: tipStr,
          tipLow: tipStr.toLowerCase(),
          k: kStr,
          morphTokens,
          morphPairs
        });
      }
    }

    cmdpState.vocabCacheSig = sig;
    cmdpState.vocabCache = list;
    return list;
  }

  function findPackContainingWord(data, mod, word) {
    const low = String(word || '').trim().toLowerCase();
    if (!low || !data || !Array.isArray(data.packs)) return null;
    for (let i = 0; i < data.packs.length; i++) {
      const pk = data.packs[i];
      if (!pk || pk.module !== mod || !Array.isArray(pk.items)) continue;
      if (pk.items.some(it => it && String(it.w || '').trim().toLowerCase() === low)) {
        return pk;
      }
    }
    return null;
  }

  function jumpToPackAndWord(mod, packId, word) {
    const data = getMergedData();
    const targetMod = MODULE_ORDER.includes(mod) ? mod : 'listening';
    const targetPack = (data.packs || []).find(p => p && p.module === targetMod && p.id === packId) ||
      (word ? findPackContainingWord(data, targetMod, word) : null);

    if (typeof window !== 'undefined') window._pendingCustomPackJump = null;
    if (typeof packUiState !== 'undefined' && packUiState && packUiState[targetMod]) {
      const ui = packUiState[targetMod];
      const nextTier = (targetPack && targetPack.tier && !String(targetPack.id || '').endsWith('-CUSTOM'))
        ? targetPack.tier
        : 'all';
      ui.tier = nextTier;
      ui.query = '';
      ui.masteryFilter = 'all';
      ui.manualTierLock = true;
      ui._manualPartPick = true;
      ui._cpAligned = true;
      if (typeof getModuleCheckpoint === 'function' && typeof buildPackPlanSignature === 'function') {
        const cp = getModuleCheckpoint(data, targetMod);
        if (cp) ui._cpPlanSig = buildPackPlanSignature(data, targetMod, cp);
      }
      if (targetPack) {
        ui.partId = targetPack.id;
        const filtered = typeof getModulePacksFiltered === 'function'
          ? getModulePacksFiltered(data, targetMod, ui.tier)
          : [];
        const idx = filtered.findIndex(p => p && p.id === targetPack.id);
        ui.partPage = idx >= 0 ? Math.floor(idx / (typeof PART_PAGE_SIZE === 'number' ? PART_PAGE_SIZE : 24)) : 0;
      }
      if (typeof persistPartLastStudied === 'function') persistPartLastStudied(targetMod);
    }

    navigateTo(targetMod, 'packs');

    if (word) {
      const low = String(word).trim().toLowerCase();
      setTimeout(() => {
        const rows = document.querySelectorAll('.pack-item-row');
        for (let i = 0; i < rows.length; i++) {
          const wEl = rows[i].querySelector('.pack-word');
          if (wEl && String(wEl.textContent || '').trim().toLowerCase() === low) {
            rows[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            rows[i].classList.add('is-cmdp-flash');
            setTimeout(() => rows[i].classList.remove('is-cmdp-flash'), 1600);
            break;
          }
        }
      }, 40);
    }
  }

  function jumpToNoteById(mod, noteId) {
    const si = document.getElementById('search-input');
    const sf = document.getElementById('status-filter');
    const tf = document.getElementById('tag-filter');
    if (si) si.value = '';
    if (sf) sf.value = 'all';
    if (tf) tf.value = 'all';
    if (typeof compactMode !== 'undefined' && compactMode && typeof expandedCompactIds !== 'undefined' && expandedCompactIds) {
      expandedCompactIds.add(noteId);
    }
    navigateTo(mod, 'notes');
    setTimeout(() => {
      const cards = document.querySelectorAll('.note-card');
      for (let i = 0; i < cards.length; i++) {
        if (cards[i].dataset.id === noteId) {
          cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    }, 45);
  }

  function jumpToKbById(mod, kbId) {
    const si = document.getElementById('search-input');
    if (si) si.value = '';
    navigateTo(mod, 'kb');
    setTimeout(() => {
      const cards = document.querySelectorAll('.kb-card');
      for (let i = 0; i < cards.length; i++) {
        if (!kbId || cards[i].dataset.kbId === kbId) {
          cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    }, 45);
  }

  function cycleGlobalAccentFromCmdp() {
    if (typeof cycleTtsAccent === 'function') {
      cycleTtsAccent();
      return;
    }
    const order = ['en-GB', 'en-US', 'en-AU'];
    const cur = typeof getTtsAccent === 'function' ? getTtsAccent() : (typeof currentTtsAccent === 'string' ? currentTtsAccent : 'en-GB');
    const next = order[(order.indexOf(cur) + 1) % order.length];
    if (typeof setTtsAccent === 'function') setTtsAccent(next, true);
    const meta = (typeof ACCENT_META !== 'undefined' && ACCENT_META[next]) ? ACCENT_META[next] : { label: next };
    if (typeof showToast === 'function') showToast(`已切换全局离线发音口音为 ${meta.label}`);
  }

  function getCmdpCommands() {
    const curAcc = typeof getTtsAccent === 'function' ? getTtsAccent() : (typeof currentTtsAccent === 'string' ? currentTtsAccent : 'en-GB');
    const order = ['en-GB', 'en-US', 'en-AU'];
    const nextAcc = order[(order.indexOf(curAcc) + 1) % order.length];
    const curAccShort = (typeof ACCENT_META !== 'undefined' && ACCENT_META[curAcc]) ? ACCENT_META[curAcc].short : curAcc;
    const nextAccShort = (typeof ACCENT_META !== 'undefined' && ACCENT_META[nextAcc]) ? ACCENT_META[nextAcc].short : nextAcc;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    return [
      {
        id: 'cmd-focus',
        icon: '🎯',
        title: '进入今日待攻克作战板',
        meta: '倒推节奏 · 每日清单 · SRS 待复习队列（Alt+0）',
        keywords: 'focus today dashboard plan 今日 待攻克 首页 作战板 节奏 alt+0',
        featured: true,
        run: () => navigateTo('focus', 'notes')
      },
      {
        id: 'cmd-train-listening',
        icon: '🎧',
        title: '听力专项训练',
        meta: '盲拼纠错 · 离线英/美/澳朗读 · 6 档 SRS（Alt+3）',
        keywords: 'listening train 听力 专项 盲拼 拼写 训练 alt+3',
        featured: true,
        run: () => jumpToModuleCheckpoint('listening', 'train')
      },
      {
        id: 'cmd-train-reading',
        icon: '📖',
        title: '阅读专项训练',
        meta: '语境 4 选 1 秒选 · 极速翻卡 · 词形/派生词族（Alt+4）',
        keywords: 'reading train vocab 阅读 专项 识词 翻卡 训练 alt+4',
        featured: true,
        run: () => jumpToModuleCheckpoint('reading', 'train')
      },
      {
        id: 'cmd-train-writing',
        icon: '✍️',
        title: '写作专项训练',
        meta: 'Band 8.0+ 高分搭配手敲 · 语境填空（Alt+1）',
        keywords: 'writing train collocation 写作 专项 搭配 翻译 训练 alt+1',
        featured: true,
        run: () => jumpToModuleCheckpoint('writing', 'train')
      },
      {
        id: 'cmd-train-speaking',
        icon: '🗣️',
        title: '口语专项训练',
        meta: '地道词块脱口抽卡 · 计时开口（Alt+2）',
        keywords: 'speaking train chunks 口语 专项 词块 开口 训练 alt+2',
        featured: true,
        run: () => jumpToModuleCheckpoint('speaking', 'train')
      },
      {
        id: 'cmd-quick-note',
        icon: '💡',
        title: '随手记笔记 / 考前便签',
        meta: '3 秒记录技巧条或专题笔记卡（Alt+N）',
        keywords: 'note tip quick 笔记 随手 技巧 便签 知识 alt+n',
        featured: true,
        run: () => { if (typeof openQuickNoteModal === 'function') openQuickNoteModal(); }
      },
      {
        id: 'cmd-quick-word',
        icon: '⚡',
        title: '极速录词到自定义词袋',
        meta: '3 秒录入生词或高分搭配并同步至分级词库',
        keywords: 'word vocab quick add 录词 生词 单词 词组 自定义',
        featured: true,
        run: () => { if (typeof openQuickWordModal === 'function') openQuickWordModal(); }
      },
      {
        id: 'cmd-accent-cycle',
        icon: '🔊',
        title: `切换离线发音口音（${curAccShort} → ${nextAccShort}）`,
        meta: '一键循环切换英式 en-GB / 美式 en-US / 澳式 en-AU',
        keywords: 'accent tts voice audio uk us au 口音 发音 英音 美音 澳音 语音',
        featured: true,
        run: () => cycleGlobalAccentFromCmdp()
      },
      {
        id: 'cmd-export-html',
        icon: '💾',
        title: '保存最新单文件离线本（HTML）',
        meta: '将当前笔记、自定义词条、SRS 与学习记忆打包为单文件离线 HTML',
        keywords: 'save export html offline backup 保存 导出 离线 备份 固化',
        featured: true,
        run: () => { if (typeof exportCurrentHtml === 'function') exportCurrentHtml(); }
      },
      {
        id: 'cmd-theme',
        icon: isDark ? '☀️' : '🌙',
        title: isDark ? '切换为浅色护眼主题' : '切换为深色护眼主题',
        meta: '即时切换全局浅色 / 深色模式并持久保存',
        keywords: 'theme dark light mode 主题 深色 浅色 夜间 模式 护眼',
        featured: true,
        run: () => {
          if (typeof toggleThemeDarkLight === 'function') toggleThemeDarkLight();
          if (typeof showToast === 'function') {
            const nowDark = document.documentElement.getAttribute('data-theme') === 'dark';
            showToast(nowDark ? '已切换为深色护眼模式' : '已切换为浅色纸感模式');
          }
        }
      },
      {
        id: 'cmd-study-plan',
        icon: '🗓️',
        title: '调整考试倒推学习计划',
        meta: '设置目标考期、四科目标分、当前模考分与每日预算时长',
        keywords: 'plan countdown schedule exam date 计划 考期 倒推 节奏 目标分',
        featured: true,
        run: () => { if (typeof openStudyPlanModal === 'function') openStudyPlanModal(); }
      },
      {
        id: 'cmd-accent-uk',
        icon: '🇬🇧',
        title: '切换为英式英语发音（en-GB）',
        meta: '设置全局离线朗读口音为 British English',
        keywords: 'uk gb british english 英音 英式 发音 口音',
        featured: false,
        run: () => {
          if (typeof setTtsAccent === 'function') setTtsAccent('en-GB', true);
          if (typeof showToast === 'function') showToast('已切换离线口音为 英式英语 (UK)');
        }
      },
      {
        id: 'cmd-accent-us',
        icon: '🇺🇸',
        title: '切换为美式英语发音（en-US）',
        meta: '设置全局离线朗读口音为 American English',
        keywords: 'us american english 美音 美式 发音 口音',
        featured: false,
        run: () => {
          if (typeof setTtsAccent === 'function') setTtsAccent('en-US', true);
          if (typeof showToast === 'function') showToast('已切换离线口音为 美式英语 (US)');
        }
      },
      {
        id: 'cmd-accent-au',
        icon: '🇦🇺',
        title: '切换为澳式英语发音（en-AU）',
        meta: '设置全局离线朗读口音为 Australian English',
        keywords: 'au australian english 澳音 澳式 发音 口音',
        featured: false,
        run: () => {
          if (typeof setTtsAccent === 'function') setTtsAccent('en-AU', true);
          if (typeof showToast === 'function') showToast('已切换离线口音为 澳式英语 (AU)');
        }
      },
      {
        id: 'cmd-settings',
        icon: '⚙️',
        title: '打开外观设置与数据管理',
        meta: '主题风格、字号调节、JSON 备份导入与本地缓存状态',
        keywords: 'settings data json theme font 设置 数据 备份 导入 字号',
        featured: false,
        run: () => { if (typeof openSettingsModal === 'function') openSettingsModal(); }
      },
      {
        id: 'cmd-paste',
        icon: '📥',
        title: '智能多格式导入（JSON / Markdown / 词单）',
        meta: '粘贴任意 AI 输出或词表并自动去重入库',
        keywords: 'import paste json markdown csv 导入 粘贴 入库',
        featured: false,
        run: () => { if (typeof openPasteModal === 'function') openPasteModal(); }
      },
      {
        id: 'cmd-prompt-studio',
        icon: '🤖',
        title: '打开内置 AI 提示词工坊',
        meta: '按四科场景一键组装标准化 Prompt 发给任意大模型',
        keywords: 'ai prompt studio 提示词 工坊 大模型',
        featured: false,
        run: () => { if (typeof openPromptStudioModal === 'function') openPromptStudioModal(); }
      }
    ];
  }

  function renderCmdpSrsDot(lv) {
    const n = Number(lv) || 0;
    if (n === 1) return '<span class="cmdp-srs-dot is-l1" title="L1 生疏（需今日回炉）"></span>';
    if (n === 2) return '<span class="cmdp-srs-dot is-l2" title="L2 模糊"></span>';
    if (n >= 3) return `<span class="cmdp-srs-dot is-solid" title="${escapeHtml((typeof SRS_TIER_LABELS !== 'undefined' && SRS_TIER_LABELS[n]) || ('L' + n))}"></span>`;
    return '<span class="cmdp-srs-dot is-new" title="未学"></span>';
  }

  function collectCmdpWeakWords(data, limit) {
    const maxN = Number(limit) || 6;
    const srsMap = (data && data.srs) || {};
    const list = [];
    Object.keys(srsMap).forEach(k => {
      const e = srsMap[k];
      if (!e || e.level !== 1 || !e.w) return;
      list.push(e);
    });
    list.sort((a, b) => {
      const wDiff = (Number(b.wrong) || 0) - (Number(a.wrong) || 0);
      if (wDiff !== 0) return wDiff;
      return String(b.updatedAt || b.updated || '').localeCompare(String(a.updatedAt || a.updated || ''));
    });

    const out = [];
    const seen = new Set();
    for (let i = 0; i < list.length && out.length < maxN; i++) {
      const e = list[i];
      const mod = MODULE_ORDER.includes(e.mod) ? e.mod : 'listening';
      const wStr = String(e.w).trim();
      const key = `${mod}::${wStr.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const pk = findPackContainingWord(data, mod, wStr);
      let itemM = e.m || (typeof getWordMeaning === 'function' ? getWordMeaning(mod, wStr, e) : '');
      let itemK = wStr.includes(' ') ? 'phrase' : 'word';
      let itemTip = '';
      if (pk && Array.isArray(pk.items)) {
        const hit = pk.items.find(it => it && String(it.w || '').trim().toLowerCase() === wStr.toLowerCase());
        if (hit) {
          if (!itemM && hit.m) itemM = hit.m;
          if (hit.k) itemK = hit.k;
          if (hit.tip) itemTip = hit.tip;
        }
      }
      out.push({
        mod,
        packId: pk ? pk.id : '',
        part: pk ? (pk.part || pk.id) : '错词本',
        tier: pk ? (pk.tier || 'T1') : 'L1',
        w: wStr,
        m: itemM,
        k: itemK,
        tip: itemTip,
        lv: 1,
        wrong: Number(e.wrong) || 0,
        matchedMorph: '',
        isWeakDefault: true
      });
    }
    return out;
  }

  function searchCmdpVocab(data, qRaw, maxResults) {
    const q = String(qRaw || '').trim().toLowerCase();
    if (!q) return [];
    const index = getCmdpVocabIndex(data);
    const srsMap = (data && data.srs) || {};
    const limit = Number(maxResults) || 18;

    // Reverse family lookup via getWordMorphology(q) for exact derivative/variant hits
    const familyRootSet = new Set();
    if (typeof getWordMorphology === 'function' && q.length >= 3 && !q.includes(' ') && /^[a-z'-]+$/.test(q)) {
      try {
        const qMorph = getWordMorphology(q, '', 'word');
        if (qMorph && Array.isArray(qMorph.derivatives)) {
          qMorph.derivatives.forEach(d => {
            if (d && d.w) familyRootSet.add(String(d.w).trim().toLowerCase());
          });
        }
      } catch (e) {}
    }

    const scored = [];
    for (let i = 0; i < index.length; i++) {
      const e = index[i];
      let score = 0;
      let matchedMorph = '';

      if (e.wLow === q) {
        score = 100;
      } else if (e.wLow.startsWith(q)) {
        score = 85;
      } else if (e.wLow.includes(q)) {
        score = 70;
      } else if (familyRootSet.size > 0 && familyRootSet.has(e.wLow)) {
        score = 64;
        matchedMorph = q;
      } else if (e.morphTokens && q.length >= 2 && e.morphTokens.includes(q)) {
        const exactTok = e.morphTokens.includes(`|${q}|`);
        score = exactTok ? 62 : 50;
        if (e.morphPairs) {
          const hitTok = e.morphPairs.find(t => t === q || t.includes(q));
          if (hitTok) matchedMorph = hitTok;
        }
      } else if (e.mLow.includes(q)) {
        score = 45;
      } else if (e.tipLow.includes(q)) {
        score = 30;
      } else {
        continue;
      }

      if (e.mod === currentModule) score += 4;
      const rec = srsMap[srsKey(e.mod, e.w)];
      const lv = rec ? (Number(rec.level) || 0) : 0;
      if (lv === 1) score += 2;

      scored.push({
        ...e,
        lv,
        score,
        matchedMorph
      });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.wLow.length !== b.wLow.length) return a.wLow.length - b.wLow.length;
      return a.wLow.localeCompare(b.wLow);
    });

    // Deduplicate across modules so identical word appears once (preferring higher score / currentModule)
    const out = [];
    const byWord = new Map();
    for (let i = 0; i < scored.length; i++) {
      const hit = scored[i];
      const existing = byWord.get(hit.wLow);
      if (existing) {
        if (hit.mod !== existing.mod && !existing.otherMods.includes(hit.mod)) {
          existing.otherMods.push(hit.mod);
        }
        continue;
      }
      if (out.length >= limit) continue;
      const rec = { ...hit, otherMods: [] };
      byWord.set(hit.wLow, rec);
      out.push(rec);
    }
    return out;
  }

  function searchCmdpNotesAndKb(data, qRaw, maxResults) {
    const q = String(qRaw || '').trim().toLowerCase();
    const limit = Number(maxResults) || 12;
    const results = [];

    const notes = Array.isArray(data && data.notes) ? data.notes : [];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (!n || !n.id) continue;
      const title = String(n.title || '');
      const src = String(n.source || '');
      const tags = Array.isArray(n.tags) ? n.tags.join(' ') : '';
      const idStr = String(n.id || '');
      const promptStr = String(n.prompt || '');

      let score = 0;
      if (!q) {
        score = (data.masteredSet && !data.masteredSet.has(n.id)) ? 20 : 10;
      } else if (idStr.toLowerCase() === q || title.toLowerCase().includes(q)) {
        score = 80;
      } else if (tags.toLowerCase().includes(q) || src.toLowerCase().includes(q)) {
        score = 60;
      } else if (promptStr.toLowerCase().includes(q)) {
        score = 40;
      } else {
        continue;
      }
      if (n.module === currentModule) score += 3;

      const mm = CMDP_MOD_META[n.module] || { icon: '📝', short: n.module };
      results.push({
        kind: 'note',
        score,
        mod: n.module,
        id: n.id,
        icon: mm.icon,
        badge: `${mm.short} · 笔记 ${n.id}`,
        title: title || n.id,
        meta: [src, Array.isArray(n.tags) && n.tags.length ? n.tags.slice(0, 3).map(t => '#' + t).join(' ') : ''].filter(Boolean).join(' · ')
      });
    }

    const kbList = Array.isArray(data && data.knowledge) ? data.knowledge : [];
    for (let i = 0; i < kbList.length; i++) {
      const kb = kbList[i];
      if (!kb || !kb.id) continue;
      const mm = CMDP_MOD_META[kb.module] || { icon: '📚', short: kb.module };

      if (kb.type === 'tips') {
        const items = Array.isArray(kb.items) ? kb.items : [];
        for (let ti = 0; ti < items.length; ti++) {
          const tip = items[ti];
          if (!tip || !tip.text) continue;
          const rawTxt = typeof stripRich === 'function' ? stripRich(tip.text) : String(tip.text);
          const tagStr = String(tip.tag || '');
          const srcStr = String(tip.source || '');
          let score = 0;
          if (!q) {
            if (!tip.pinned) continue;
            score = 24;
          } else if (rawTxt.toLowerCase().includes(q)) {
            score = 72;
          } else if (tagStr.toLowerCase().includes(q) || srcStr.toLowerCase().includes(q)) {
            score = 56;
          } else {
            continue;
          }
          if (kb.module === currentModule) score += 3;
          results.push({
            kind: 'kb',
            score,
            mod: kb.module,
            id: kb.id,
            icon: tip.pinned ? '📌' : '💡',
            badge: `${mm.short} · 随手技巧`,
            title: rawTxt.length > 74 ? rawTxt.slice(0, 74) + '…' : rawTxt,
            meta: [tagStr ? '#' + tagStr : '', srcStr].filter(Boolean).join(' · ')
          });
        }
        continue;
      }

      const title = String(kb.title || '');
      const sub = String(kb.subtitle || '');
      const tags = Array.isArray(kb.tags) ? kb.tags.join(' ') : '';
      const bodyStr = String(kb.body || '');
      let itemsBlob = '';
      if (Array.isArray(kb.items)) {
        itemsBlob = kb.items.map(it => (it && typeof it === 'object' ? it.text : it) || '').join(' ');
      }
      let rowsBlob = '';
      if (Array.isArray(kb.rows)) {
        rowsBlob = kb.rows.map(r => (Array.isArray(r) ? r.join(' ') : '')).join(' ');
      }

      let score = 0;
      if (!q) {
        score = kb.pinned ? 22 : 8;
      } else if (title.toLowerCase().includes(q) || String(kb.id).toLowerCase() === q) {
        score = 78;
      } else if (sub.toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
        score = 58;
      } else if (bodyStr.toLowerCase().includes(q) || itemsBlob.toLowerCase().includes(q) || rowsBlob.toLowerCase().includes(q)) {
        score = 42;
      } else {
        continue;
      }
      if (kb.module === currentModule) score += 3;

      results.push({
        kind: 'kb',
        score,
        mod: kb.module,
        id: kb.id,
        icon: kb.type === 'table' ? '📊' : (kb.type === 'rules' ? '📋' : '📚'),
        badge: `${mm.short} · 知识卡 ${kb.id}`,
        title: title || kb.id,
        meta: [sub, Array.isArray(kb.tags) && kb.tags.length ? kb.tags.slice(0, 3).map(t => '#' + t).join(' ') : ''].filter(Boolean).join(' · ')
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  function searchCmdpCommands(qRaw) {
    const q = String(qRaw || '').trim().toLowerCase();
    const all = getCmdpCommands();
    if (!q) return all;
    const tokens = q.split(/\s+/).filter(Boolean);
    return all.filter(cmd => {
      const hay = `${cmd.title} ${cmd.meta} ${cmd.keywords}`.toLowerCase();
      return tokens.every(tk => hay.includes(tk));
    });
  }

  function renderCmdpVocabItemHtml(entry, idx, isActive) {
    const mm = CMDP_MOD_META[entry.mod] || { icon: '📦', short: entry.mod };
    const meanHtml = entry.m
      ? (typeof formatVocabMeaning === 'function'
        ? formatVocabMeaning(entry.m, 'inline', { w: entry.w, tip: entry.tip, k: entry.k, showCountability: true })
        : escapeHtml(entry.m))
      : '<span style="color:var(--ink-faint);">（点击查看详情）</span>';
    const morphHtml = typeof renderWordMorphologyStrip === 'function'
      ? renderWordMorphologyStrip(entry.w, entry.m, entry.k, { compact: true, maxDerivs: 4 })
      : '';
    const matchHint = entry.matchedMorph
      ? `<span class="cmdp-match-badge">🌱 派生/变形命中：${escapeHtml(entry.matchedMorph)}</span>`
      : '';
    const wrongHint = entry.wrong > 0
      ? `<span class="cmdp-wrong-badge">误 ${entry.wrong}</span>`
      : '';
    const extraModsTxt = (Array.isArray(entry.otherMods) && entry.otherMods.length)
      ? ` +${entry.otherMods.map(m => (CMDP_MOD_META[m] && CMDP_MOD_META[m].short) || m).join('/')}`
      : '';

    return `
      <div class="cmdp-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            ${renderCmdpSrsDot(entry.lv)}
            <strong class="cmdp-word-text">${escapeHtml(entry.w)}</strong>
            <span class="cmdp-mod-badge">${mm.icon} ${escapeHtml(mm.short)} · ${escapeHtml(entry.tier)} ${escapeHtml(entry.part)}${escapeHtml(extraModsTxt)}</span>
            ${wrongHint}
            ${matchHint}
          </div>
          <div class="cmdp-item-meta">${meanHtml}</div>
          ${morphHtml ? `<div class="cmdp-morph-box">${morphHtml}</div>` : ''}
        </div>
        <div class="cmdp-item-actions">
          <button type="button" class="btn btn-sm" data-speak="${escapeHtml(entry.w)}" title="朗读（不关闭面板）">🔊</button>
          ${entry.packId ? `<button type="button" class="btn btn-sm" data-cmdp-act="pack" data-cmdp-idx="${idx}" title="跳转到对应词包定位该词">📦 看词包</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" data-cmdp-act="train" data-cmdp-idx="${idx}" title="直接用该词包或错词队列开始训练">🎯 去训练</button>
        </div>
      </div>
    `;
  }

  function renderCmdpNoteKbItemHtml(entry, idx, isActive) {
    return `
      <div class="cmdp-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            <span class="cmdp-item-icon">${entry.icon}</span>
            <strong>${escapeHtml(entry.title)}</strong>
            <span class="cmdp-mod-badge">${escapeHtml(entry.badge)}</span>
          </div>
          ${entry.meta ? `<div class="cmdp-item-meta">${escapeHtml(entry.meta)}</div>` : ''}
        </div>
        <div class="cmdp-item-actions">
          <button type="button" class="btn btn-sm" data-cmdp-act="open" data-cmdp-idx="${idx}">打开 →</button>
        </div>
      </div>
    `;
  }

  function renderCmdpCommandItemHtml(cmd, idx, isActive) {
    return `
      <div class="cmdp-item ${isActive ? 'is-active' : ''}" data-cmdp-idx="${idx}" role="option" aria-selected="${isActive ? 'true' : 'false'}">
        <div class="cmdp-item-main">
          <div class="cmdp-item-title">
            <span class="cmdp-item-icon">${cmd.icon}</span>
            <strong>${escapeHtml(cmd.title)}</strong>
          </div>
          <div class="cmdp-item-meta">${escapeHtml(cmd.meta)}</div>
        </div>
        <div class="cmdp-item-actions">
          <span class="cmdp-enter-hint">Enter ↵</span>
        </div>
      </div>
    `;
  }

  function renderCommandPaletteResults() {
    const resultsEl = document.getElementById('cmdp-results');
    const statEl = document.getElementById('cmdp-stat');
    if (!resultsEl) return;

    const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const data = getMergedData();
    const q = (cmdpState.query || '').trim();
    const scope = cmdpState.scope || 'all';
    const flatItems = [];
    const htmlChunks = [];

    const pushGroup = (title, rowsHtml) => {
      if (!rowsHtml) return;
      htmlChunks.push(`<div class="cmdp-group-title">${title}</div>${rowsHtml}`);
    };

    if (!q) {
      if (scope === 'all' || scope === 'commands') {
        const cmds = scope === 'commands' ? getCmdpCommands() : getCmdpCommands().filter(c => c.featured).slice(0, 8);
        const rows = cmds.map(cmd => {
          const idx = flatItems.length;
          flatItems.push({ type: 'command', payload: cmd });
          return renderCmdpCommandItemHtml(cmd, idx, idx === 0);
        }).join('');
        pushGroup(scope === 'commands' ? '⚡ 全部快捷操作' : '⚡ 常用快捷跳转', rows);
      }

      if (scope === 'all' || scope === 'vocab') {
        const weakLimit = scope === 'vocab' ? 12 : 6;
        const weakWords = collectCmdpWeakWords(data, weakLimit);
        if (weakWords.length) {
          const rows = weakWords.map(wObj => {
            const idx = flatItems.length;
            flatItems.push({ type: 'vocab', payload: wObj });
            return renderCmdpVocabItemHtml(wObj, idx, idx === 0);
          }).join('');
          pushGroup(`🔥 全局待攻坚生疏词 L1（${weakWords.length}）`, rows);
        } else if (scope === 'vocab') {
          htmlChunks.push(`<div class="cmdp-empty">✨ 当前没有 L1 生疏积压词！输入任意英文单词、派生词（如 <code>observation</code>）或中文释义即可全站秒查。</div>`);
        }
      }

      if (scope === 'notes') {
        const recentNk = searchCmdpNotesAndKb(data, '', 10);
        if (recentNk.length) {
          const rows = recentNk.map(nk => {
            const idx = flatItems.length;
            flatItems.push({ type: nk.kind, payload: nk });
            return renderCmdpNoteKbItemHtml(nk, idx, idx === 0);
          }).join('');
          pushGroup('📝 待复习笔记与置顶锦囊', rows);
        } else {
          htmlChunks.push(`<div class="cmdp-empty">输入关键词即可检索全部四科笔记、知识卡与随手技巧。</div>`);
        }
      }
    } else {
      if (scope === 'all' || scope === 'vocab') {
        const vocabHits = searchCmdpVocab(data, q, 18);
        if (vocabHits.length) {
          const rows = vocabHits.map(v => {
            const idx = flatItems.length;
            flatItems.push({ type: 'vocab', payload: v });
            return renderCmdpVocabItemHtml(v, idx, idx === 0);
          }).join('');
          pushGroup(`📦 全站词库匹配（前 ${vocabHits.length} 条）`, rows);
        }
      }

      if (scope === 'all' || scope === 'notes') {
        const nkHits = searchCmdpNotesAndKb(data, q, scope === 'notes' ? 20 : 10);
        if (nkHits.length) {
          const rows = nkHits.map(nk => {
            const idx = flatItems.length;
            flatItems.push({ type: nk.kind, payload: nk });
            return renderCmdpNoteKbItemHtml(nk, idx, idx === 0);
          }).join('');
          pushGroup(`📝 笔记与知识 / 技巧（${nkHits.length}）`, rows);
        }
      }

      if (scope === 'all' || scope === 'commands') {
        const cmdHits = searchCmdpCommands(q);
        if (cmdHits.length) {
          const rows = cmdHits.map(cmd => {
            const idx = flatItems.length;
            flatItems.push({ type: 'command', payload: cmd });
            return renderCmdpCommandItemHtml(cmd, idx, idx === 0);
          }).join('');
          pushGroup(`⚡ 快捷操作（${cmdHits.length}）`, rows);
        }
      }

      if (!flatItems.length) {
        htmlChunks.push(`<div class="cmdp-empty">未找到与「<strong>${escapeHtml(q)}</strong>」匹配的词条、笔记或命令，换个关键词或切换上方作用域试试。</div>`);
      }
    }

    cmdpState.items = flatItems;
    cmdpState.activeIdx = flatItems.length ? 0 : -1;
    resultsEl.innerHTML = htmlChunks.join('');

    const dt = Math.max(0, Math.round((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0));
    if (statEl) {
      statEl.textContent = q
        ? `共 ${flatItems.length} 条结果 · ${dt}ms`
        : 'Ctrl+K 随时呼出 · 不中断当前训练';
    }
  }

  function updateCmdpActiveHighlight(nextIdx) {
    const resultsEl = document.getElementById('cmdp-results');
    if (!resultsEl || !cmdpState.items.length) return;
    const len = cmdpState.items.length;
    const clamped = ((nextIdx % len) + len) % len;
    cmdpState.activeIdx = clamped;

    const nodes = resultsEl.querySelectorAll('.cmdp-item');
    for (let i = 0; i < nodes.length; i++) {
      const isAct = Number(nodes[i].dataset.cmdpIdx) === clamped;
      nodes[i].classList.toggle('is-active', isAct);
      nodes[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
      if (isAct && typeof nodes[i].scrollIntoView === 'function') {
        nodes[i].scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function executeCmdpItem(idx, actionOverride) {
    const entry = cmdpState.items[idx];
    if (!entry) return;

    if (entry.type === 'command') {
      closeCommandPalette(false);
      if (entry.payload && typeof entry.payload.run === 'function') {
        entry.payload.run();
      }
      if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
      return;
    }

    if (entry.type === 'note') {
      closeCommandPalette(false);
      jumpToNoteById(entry.payload.mod, entry.payload.id);
      return;
    }

    if (entry.type === 'kb') {
      closeCommandPalette(false);
      jumpToKbById(entry.payload.mod, entry.payload.id);
      return;
    }

    if (entry.type === 'vocab') {
      const v = entry.payload;
      const act = actionOverride || (v.isWeakDefault ? 'train' : (v.packId ? 'pack' : 'train'));
      closeCommandPalette(false);
      if (act === 'train') {
        if (v.isWeakDefault && v.mod !== 'speaking' && typeof launchWeakReviewForModule === 'function') {
          launchWeakReviewForModule(v.mod);
        } else if (v.packId && typeof launchTrainerForPack === 'function') {
          launchTrainerForPack(v.mod, v.packId);
        } else if (typeof launchWeakReviewForModule === 'function') {
          launchWeakReviewForModule(v.mod);
        } else {
          jumpToModuleCheckpoint(v.mod, 'train');
        }
      } else {
        jumpToPackAndWord(v.mod, v.packId, v.w);
      }
    }
  }

  function syncCmdpScopeTabs() {
    const tabsEl = document.getElementById('cmdp-tabs');
    if (!tabsEl) return;
    tabsEl.querySelectorAll('.cmdp-tab').forEach(btn => {
      const isAct = btn.dataset.cmdpScope === cmdpState.scope;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
  }

  function openCommandPalette(initialQuery) {
    if (typeof examState !== 'undefined' && examState && examState.active) return;
    const modalEl = document.getElementById('cmdp-modal');
    const inputEl = document.getElementById('cmdp-input');
    if (!modalEl) return;

    if (!cmdpState.open) {
      cmdpState.prevFocusEl = document.activeElement || null;
    }
    cmdpState.open = true;
    cmdpState.scope = 'all';
    cmdpState.query = typeof initialQuery === 'string' ? initialQuery : '';

    if (inputEl) inputEl.value = cmdpState.query;
    syncCmdpScopeTabs();
    renderCommandPaletteResults();
    modalEl.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();

    setTimeout(() => {
      if (inputEl) {
        try { inputEl.focus({ preventScroll: true }); }
        catch (e) { try { inputEl.focus(); } catch (__) {} }
        if (cmdpState.query) inputEl.select();
      }
    }, 16);
    setTimeout(() => {
      if (cmdpState.open) {
        try { getCmdpVocabIndex(getMergedData()); } catch (e) {}
      }
    }, 32);
  }

  let cmdpInputDebounceTimer = null;
  function clearCmdpInputDebounce() {
    if (cmdpInputDebounceTimer) {
      clearTimeout(cmdpInputDebounceTimer);
      cmdpInputDebounceTimer = null;
    }
  }

  function closeCommandPalette(restoreFocus) {
    clearCmdpInputDebounce();
    const modalEl = document.getElementById('cmdp-modal');
    if (!modalEl) return;
    const wasOpen = cmdpState.open || modalEl.classList.contains('open');
    cmdpState.open = false;
    modalEl.classList.remove('open');
    const resultsEl = document.getElementById('cmdp-results');
    if (resultsEl) resultsEl.innerHTML = '';
    const inputEl = document.getElementById('cmdp-input');
    if (inputEl) inputEl.value = '';
    cmdpState.items = [];
    cmdpState.activeIdx = -1;

    const prev = cmdpState.prevFocusEl;
    cmdpState.prevFocusEl = null;
    if (wasOpen && restoreFocus !== false && typeof resumeDrillTimerFromModal === 'function') {
      resumeDrillTimerFromModal();
    }
    if (wasOpen && restoreFocus !== false && prev && prev.isConnected && typeof prev.focus === 'function') {
      setTimeout(() => {
        try { prev.focus({ preventScroll: true }); }
        catch (e) { try { prev.focus(); } catch (__) {} }
      }, 10);
    }
  }

  (function bindCommandPaletteOnce() {
    if (typeof document === 'undefined') return;
    const modalEl = document.getElementById('cmdp-modal');
    const inputEl = document.getElementById('cmdp-input');
    const tabsEl = document.getElementById('cmdp-tabs');
    const resultsEl = document.getElementById('cmdp-results');
    const closeBtn = document.getElementById('btn-close-cmdp');

    // Global click delegation for #btn-open-cmdp and any [data-open-cmdp] trigger
    document.addEventListener('click', e => {
      const trigger = e.target && e.target.closest ? e.target.closest('#btn-open-cmdp, [data-open-cmdp]') : null;
      if (!trigger) return;
      e.preventDefault();
      if (typeof closeMobileMenu === 'function') closeMobileMenu();
      const presetQ = trigger.dataset.cmdpQuery || '';
      openCommandPalette(presetQ);
    });

    if (!modalEl) return;

    modalEl.addEventListener('click', e => {
      if (e.target === modalEl) closeCommandPalette(true);
    });
    if (closeBtn) {
      closeBtn.addEventListener('click', () => closeCommandPalette(true));
    }

    if (tabsEl) {
      tabsEl.addEventListener('click', e => {
        const tab = e.target && e.target.closest ? e.target.closest('.cmdp-tab') : null;
        if (!tab) return;
        const nextScope = tab.dataset.cmdpScope || 'all';
        if (['all', 'vocab', 'notes', 'commands'].includes(nextScope)) {
          clearCmdpInputDebounce();
          cmdpState.scope = nextScope;
          syncCmdpScopeTabs();
          renderCommandPaletteResults();
          if (inputEl) {
            try { inputEl.focus({ preventScroll: true }); } catch (_) {}
          }
        }
      });
    }

    if (inputEl) {
      inputEl.addEventListener('input', () => {
        cmdpState.query = inputEl.value;
        clearCmdpInputDebounce();
        cmdpInputDebounceTimer = setTimeout(() => {
          cmdpInputDebounceTimer = null;
          if (cmdpState.open) renderCommandPaletteResults();
        }, 100);
      });
    }

    modalEl.addEventListener('keydown', e => {
      if (!cmdpState.open) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateCmdpActiveHighlight(cmdpState.activeIdx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateCmdpActiveHighlight(cmdpState.activeIdx - 1);
      } else if (e.key === 'Enter') {
        if (e.isComposing) return;
        e.preventDefault();
        if (cmdpInputDebounceTimer) {
          clearCmdpInputDebounce();
          if (inputEl) cmdpState.query = inputEl.value;
          renderCommandPaletteResults();
        }
        if (cmdpState.activeIdx >= 0) executeCmdpItem(cmdpState.activeIdx);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeCommandPalette(true);
      }
    });

    if (resultsEl) {
      resultsEl.addEventListener('click', e => {
        // 1. Speak button or derivative chip: play audio WITHOUT closing palette
        const speakBtn = e.target && e.target.closest ? e.target.closest('[data-speak]') : null;
        if (speakBtn) {
          e.stopPropagation();
          const w = speakBtn.dataset.speak;
          if (w) {
            if (typeof speakWord === 'function') speakWord(w, { rate: 1.0 });
            else if (typeof speakEnglish === 'function') speakEnglish(w, 1.0);
          }
          return;
        }
        // 2. Morphology "+N" expand toggle: keep palette open
        if (e.target && e.target.closest && e.target.closest('[data-wf-more]')) {
          return;
        }
        // 3. Explicit action button inside row
        const actBtn = e.target && e.target.closest ? e.target.closest('[data-cmdp-act]') : null;
        if (actBtn) {
          e.stopPropagation();
          const idx = Number(actBtn.dataset.cmdpIdx);
          if (!isNaN(idx)) executeCmdpItem(idx, actBtn.dataset.cmdpAct);
          return;
        }
        // 4. Clicking anywhere else on a result row executes default action
        const row = e.target && e.target.closest ? e.target.closest('.cmdp-item') : null;
        if (row) {
          const idx = Number(row.dataset.cmdpIdx);
          if (!isNaN(idx)) executeCmdpItem(idx);
        }
      });

      resultsEl.addEventListener('mousemove', e => {
        const row = e.target && e.target.closest ? e.target.closest('.cmdp-item') : null;
        if (!row) return;
        const idx = Number(row.dataset.cmdpIdx);
        if (!isNaN(idx) && idx !== cmdpState.activeIdx) {
          cmdpState.activeIdx = idx;
          const nodes = resultsEl.querySelectorAll('.cmdp-item');
          for (let i = 0; i < nodes.length; i++) {
            const isAct = Number(nodes[i].dataset.cmdpIdx) === idx;
            nodes[i].classList.toggle('is-active', isAct);
            nodes[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
          }
        }
      });
    }
  })();
