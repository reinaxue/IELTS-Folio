  // =========================================================================
  // Core Utilities, Dual-Layer Offline UK/US/AU Audio, 3-State Sidebar & Shell
  // =========================================================================
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRich(str) {
    let s = escapeHtml(str);
    s = s.replace(/==([^=]+)==/g, '<span class="good-chip">$1</span>');
    s = s.replace(/~~([^~]+)~~/g, '<span class="bad-muted">$1</span>');
    s = s.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return s;
  }

  function stripRich(str) {
    return String(str || '')
      .replace(/==([^=]+)==/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim();
  }

  // =========================================================================
  // Unified Input-Modality, Platform, Shortcut Formatting & visualViewport Layer
  // =========================================================================
  const VALID_SHORTCUT_HINT_MODES = ['auto', 'show', 'hide'];
  let _hwKeyboardDetected = false;
  let _inputModalityListenersBound = false;
  let _inputModalityFlipScheduled = false;

  function isApplePlatform() {
    if (typeof navigator === 'undefined' || !navigator) return false;
    const ua = String(navigator.userAgent || '');
    const plat = String(navigator.platform || '');
    const mtp = Number(navigator.maxTouchPoints || 0);
    if (/iPhone|iPad|iPod|Macintosh/i.test(ua)) return true;
    if (/iPhone|iPad|iPod|Mac/i.test(plat)) return true;
    if (plat === 'MacIntel' && mtp > 1) return true;
    return false;
  }

  function isIosTouchDevice() {
    if (typeof navigator === 'undefined' || !navigator) return false;
    const ua = String(navigator.userAgent || '');
    const plat = String(navigator.platform || '');
    const mtp = Number(navigator.maxTouchPoints || 0);
    if (/iPhone|iPad|iPod/i.test(ua) || /iPhone|iPad|iPod/i.test(plat)) return true;
    if ((plat === 'MacIntel' || /Macintosh/i.test(ua)) && mtp > 1) return true;
    return false;
  }

  function isCoarseTouchPointer() {
    if (isIosTouchDevice()) return true;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        if (window.matchMedia('(pointer: coarse)').matches) return true;
        if (window.matchMedia('(any-pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches) {
          return true;
        }
      }
    } catch (e) {}
    if (typeof navigator !== 'undefined' && navigator) {
      const ua = String(navigator.userAgent || '');
      const mtp = Number(navigator.maxTouchPoints || 0);
      if (mtp > 0 && /iPad|iPhone|iPod|Android|Mobile|Tablet/i.test(ua)) return true;
    }
    return false;
  }

  function getShortcutHintMode() {
    try {
      const merged = typeof getMergedData === 'function' ? getMergedData() : null;
      const fromMerged = merged && merged.uiMemory ? merged.uiMemory.shortcutHintMode : '';
      if (VALID_SHORTCUT_HINT_MODES.includes(fromMerged)) return fromMerged;
      if (typeof localState !== 'undefined' && localState && localState.uiMemory && VALID_SHORTCUT_HINT_MODES.includes(localState.uiMemory.shortcutHintMode)) {
        return localState.uiMemory.shortcutHintMode;
      }
    } catch (e) {}
    return 'auto';
  }

  function getInputModality() {
    const mode = getShortcutHintMode();
    if (mode === 'show') return 'kbd';
    if (mode === 'hide') return 'touch';
    if (isIosTouchDevice() || isCoarseTouchPointer()) {
      return _hwKeyboardDetected ? 'kbd' : 'touch';
    }
    return 'kbd';
  }

  function isTouchInputMode() {
    return getInputModality() === 'touch';
  }

  function isEscapeLikeKey(e) {
    if (!e) return false;
    if (e.key === 'Escape') return true;
    return Boolean(e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '.' || e.code === 'Period'));
  }

  function formatShortcutLabel(winLabel) {
    const raw = String(winLabel == null ? '' : winLabel);
    if (!raw || !isApplePlatform()) return raw;
    return raw
      .replace(/\bCtrl\+Alt\+/gi, '⌃⌥')
      .replace(/\bCtrl\+/gi, '⌘')
      .replace(/\bAlt\+/gi, '⌥')
      .replace(/\bEsc\b(?!\/⌘\.)/g, 'Esc/⌘.');
  }

  function kbdHintHtml(label, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const formatted = formatShortcutLabel(label);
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
    const cls = o.className ? `kbd-hint ${escapeHtml(String(o.className))}` : 'kbd-hint';
    return `<span class="${cls}">${escapeHtml(prefix + formatted + suffix)}</span>`;
  }

  function getAsrFallbackHint() {
    if (isIosTouchDevice()) return '点击键盘 🎙️ 语音输入键';
    if (isApplePlatform()) return '按系统语音输入快捷键（连按 Fn / 🌐）';
    return '按 Win+H 调用系统语音输入';
  }

  function focusIfKbdMode(el) {
    if (!el || typeof el.focus !== 'function') return false;
    if (isTouchInputMode()) return false;
    if (typeof getTopOpenModal === 'function') {
      const topM = getTopOpenModal();
      if (topM && typeof topM.contains === 'function' && !topM.contains(el)) return false;
    }
    try {
      el.focus({ preventScroll: true });
    } catch (e) {
      try { el.focus(); } catch (__) {}
    }
    return true;
  }

  function focusForExplicitTyping(el, opts) {
    if (!el || typeof el.focus !== 'function') return false;
    const o = (opts && typeof opts === 'object') ? opts : {};
    try {
      el.focus({ preventScroll: o.preventScroll !== false });
    } catch (e) {
      try { el.focus(); } catch (__) {}
    }
    if (o.select && typeof el.select === 'function') {
      try { el.select(); } catch (e) {}
    }
    return true;
  }

  function isReviewSourceForModule(mod, st) {
    const s = st || (typeof trainerState !== 'undefined' && trainerState ? trainerState[mod] : null);
    if (!s || typeof s !== 'object') return false;
    if (mod === 'speaking') {
      if (s.mode === 'studio') return s._phrasesSourceActual === 'due';
      return s.flashSource === 'due';
    }
    return s.source === 'due' || s.source === 'customErrors';
  }

  function updateVisualViewportVars() {
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    if (!docEl || !docEl.style || typeof docEl.style.setProperty !== 'function') return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const innerH = (typeof window !== 'undefined' && typeof window.innerHeight === 'number' && window.innerHeight > 0)
      ? window.innerHeight
      : 0;
    if (vv && typeof vv.height === 'number' && vv.height > 0) {
      const vvh = Math.round(vv.height);
      const offsetTop = (typeof vv.offsetTop === 'number' && isFinite(vv.offsetTop)) ? vv.offsetTop : 0;
      const kbOffset = innerH > 0 ? Math.max(0, Math.round(innerH - vv.height - offsetTop)) : 0;
      docEl.style.setProperty('--vvh', `${vvh}px`);
      docEl.style.setProperty('--vv-kb-offset', `${kbOffset}px`);
    } else if (innerH > 0) {
      docEl.style.setProperty('--vvh', `${Math.round(innerH)}px`);
      docEl.style.setProperty('--vv-kb-offset', '0px');
    }
  }

  function syncShortcutHintModeButtons() {
    if (typeof document === 'undefined') return;
    const pref = getShortcutHintMode();
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('#shortcut-hint-mode-group [data-shortcut-hint-mode]').forEach(btn => {
        const isAct = btn.dataset && btn.dataset.shortcutHintMode === pref;
        if (btn.classList) btn.classList.toggle('active', isAct);
        if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
    }
    const descEl = typeof document.getElementById === 'function' ? document.getElementById('shortcut-hint-mode-desc') : null;
    if (descEl) {
      if (pref === 'show') {
        descEl.textContent = isApplePlatform()
          ? '始终显示快捷键提示（Apple 键盘显示 ⌘ / ⌥ / ⌘.）'
          : '始终显示快捷键提示（适合桌面端与外接键盘）';
      } else if (pref === 'hide') {
        descEl.textContent = '始终保持触屏洁净界面，隐藏所有桌面键盘快捷键角标';
      } else {
        descEl.textContent = isTouchInputMode()
          ? '当前自动识别为触屏洁净态，检测到外接键盘时将自动切换显示快捷键'
          : (isApplePlatform()
            ? '当前已启用 Apple 键盘快捷键提示（⌘ / ⌥ / ⌘.）'
            : '当前已启用键盘快捷键提示；在触屏设备上将自动保持洁净界面');
      }
    }
  }

  function syncInputModalityShellLabels() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const touch = isTouchInputMode();
    const apple = isApplePlatform();
    const kbdCmdp = document.querySelector && document.querySelector('#btn-open-cmdp .cmdp-kbd');
    if (kbdCmdp) kbdCmdp.textContent = apple ? '⌘K' : 'Ctrl K';
    const cmdpBtn = document.getElementById('btn-open-cmdp');
    if (cmdpBtn) {
      const t = touch
        ? '全局快查词库 / 派生词 / 笔记 / 快捷命令'
        : `全局快查词库 / 派生词 / 笔记 / 快捷命令（${formatShortcutLabel('Ctrl+K')}）`;
      cmdpBtn.title = t;
      if (typeof cmdpBtn.setAttribute === 'function') {
        cmdpBtn.setAttribute('aria-label', touch ? '全局快查' : `全局快查（${formatShortcutLabel('Ctrl+K')}）`);
      }
    }
    const sidebarToggle = document.getElementById('btn-sidebar-toggle');
    if (sidebarToggle) {
      sidebarToggle.title = touch
        ? '切换侧栏：展开 ↔ 极简图标栏'
        : `切换侧栏：展开 ↔ 极简图标栏（快捷键 [ 或 ${formatShortcutLabel('Ctrl+\\')}）`;
    }
    const sidebarReopen = document.getElementById('btn-sidebar-reopen');
    if (sidebarReopen) {
      sidebarReopen.title = touch ? '展开侧栏' : `展开侧栏 ([ 或 ${formatShortcutLabel('Ctrl+\\')})`;
    }
    const qnBtn = document.getElementById('btn-open-quick-note');
    if (qnBtn) {
      qnBtn.title = touch
        ? '3 秒随手记小技巧或专题笔记'
        : `3 秒随手记小技巧或专题笔记（快捷键 ${formatShortcutLabel('Alt+N')}）`;
      const qnKbd = typeof qnBtn.querySelector === 'function' ? qnBtn.querySelector('kbd') : null;
      if (qnKbd) qnKbd.textContent = formatShortcutLabel('Alt+N');
    }
    const searchInp = document.getElementById('search-input');
    if (searchInp) {
      searchInp.placeholder = touch
        ? '搜索原题、高分表达、搭配、词汇或标签...'
        : `搜索原题、高分表达、搭配、词汇或标签...（${formatShortcutLabel('Ctrl+K')} 或 /）`;
    }
    const mobileDictBtns = typeof document.querySelectorAll === 'function' ? document.querySelectorAll('.mobile-dict-btn') : [];
    mobileDictBtns.forEach(btn => {
      btn.title = touch ? '打开离线双语词典' : `打开离线双语词典（快捷键 ${formatShortcutLabel('Alt+D')}）`;
    });
    const saveQnBtn = document.getElementById('btn-save-quick-note');
    if (saveQnBtn && typeof saveQnBtn.querySelector === 'function') {
      const hint = saveQnBtn.querySelector('.kbd-hint');
      if (hint) hint.textContent = `（${formatShortcutLabel('Ctrl+Enter')}）`;
    }
    syncShortcutHintModeButtons();
    try {
      if (typeof syncCmdpModalityUi === 'function') syncCmdpModalityUi();
    } catch (e) {}
  }

  function syncInputModalityDom(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const modality = getInputModality();
    const platform = isApplePlatform() ? 'apple' : 'other';
    const docEl = typeof document !== 'undefined' ? document.documentElement : null;
    if (docEl) {
      if (docEl.dataset) {
        docEl.dataset.inputMode = modality;
        docEl.dataset.platform = platform;
      }
      if (typeof docEl.setAttribute === 'function') {
        docEl.setAttribute('data-input-mode', modality);
        docEl.setAttribute('data-platform', platform);
      }
    }
    syncInputModalityShellLabels();
    if (o.rerender && typeof renderAll === 'function' && !(typeof isCdExamOverlayOpen === 'function' && isCdExamOverlayOpen())) {
      const active = typeof document !== 'undefined' ? document.activeElement : null;
      const contentArea = typeof document !== 'undefined' && typeof document.getElementById === 'function'
        ? document.getElementById('content-area')
        : null;
      const isEditingInContent = Boolean(
        active &&
        contentArea &&
        typeof contentArea.contains === 'function' &&
        contentArea.contains(active) &&
        (['INPUT', 'TEXTAREA'].includes(String(active.tagName || '').toUpperCase()) || active.isContentEditable)
      );
      const savedInput = (isEditingInContent && active.id)
        ? {
            id: active.id,
            val: typeof active.value === 'string' ? active.value : null,
            selStart: typeof active.selectionStart === 'number' ? active.selectionStart : null,
            selEnd: typeof active.selectionEnd === 'number' ? active.selectionEnd : null
          }
        : null;
      renderAll();
      if (savedInput && typeof document.getElementById === 'function') {
        const nextEl = document.getElementById(savedInput.id);
        if (nextEl) {
          if (savedInput.val !== null && typeof nextEl.value === 'string' && nextEl.value !== savedInput.val) {
            nextEl.value = savedInput.val;
          }
          try { nextEl.focus({ preventScroll: true }); }
          catch (e) { try { nextEl.focus(); } catch (__) {} }
          if (savedInput.selStart !== null && typeof nextEl.setSelectionRange === 'function') {
            try { nextEl.setSelectionRange(savedInput.selStart, savedInput.selEnd != null ? savedInput.selEnd : savedInput.selStart); } catch (e) {}
          }
        }
      } else if (active && active.isConnected && typeof active.closest === 'function' && active.closest('.modal-backdrop.open')) {
        try { active.focus({ preventScroll: true }); }
        catch (e) { try { active.focus(); } catch (__) {} }
      }
    }
    return modality;
  }

  function setShortcutHintMode(mode) {
    const target = VALID_SHORTCUT_HINT_MODES.includes(String(mode || '').trim().toLowerCase())
      ? String(mode).trim().toLowerCase()
      : 'auto';
    if (typeof saveUiMemory === 'function') {
      saveUiMemory({ shortcutHintMode: target });
    } else if (typeof localState !== 'undefined' && localState) {
      if (!localState.uiMemory || typeof localState.uiMemory !== 'object') localState.uiMemory = {};
      localState.uiMemory.shortcutHintMode = target;
    }
    return syncInputModalityDom({ rerender: true });
  }

  function isGenuineHardwareKeyboardEvent(e) {
    if (!e || e.isComposing) return false;
    const key = String(e.key || '');
    const code = String(e.code || '');
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return Boolean(key && key !== 'Unidentified');
    }
    if (key === 'Escape' || key === 'Tab' || /^F([1-9]|1[0-2])$/.test(key)) {
      return true;
    }
    const ae = typeof document !== 'undefined' ? document.activeElement : null;
    const tag = ae && ae.tagName ? String(ae.tagName).toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(ae && ae.isContentEditable);
    if (isTyping) return false;
    if (
      key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight' ||
      key === 'PageUp' || key === 'PageDown' || key === 'Home' || key === 'End' ||
      key === 'Enter' || key === ' ' || code === 'Space' ||
      key === '/' || code === 'Slash' || key === '[' || code === 'BracketLeft' || key === ']' || code === 'BracketRight' ||
      /^[a-zA-Z0-9]$/.test(key)
    ) {
      return true;
    }
    return false;
  }

  function initInputModalityController() {
    syncInputModalityDom({ rerender: false });
    updateVisualViewportVars();
    if (_inputModalityListenersBound) return;
    _inputModalityListenersBound = true;

    const onHardwareKbdDetect = e => {
      if (_hwKeyboardDetected) return;
      if (!isGenuineHardwareKeyboardEvent(e)) return;
      const prevModality = getInputModality();
      _hwKeyboardDetected = true;
      const nextModality = getInputModality();
      if (nextModality !== prevModality) {
        syncInputModalityDom({ rerender: false });
        if (!_inputModalityFlipScheduled) {
          _inputModalityFlipScheduled = true;
          const doRefresh = () => {
            _inputModalityFlipScheduled = false;
            syncInputModalityDom({ rerender: true });
          };
          if (typeof setTimeout === 'function') setTimeout(doRefresh, 0);
          else doRefresh();
        }
      }
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', onHardwareKbdDetect, true);
    }
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', onHardwareKbdDetect, true);
    }

    if (typeof window !== 'undefined') {
      const vv = window.visualViewport;
      if (vv && typeof vv.addEventListener === 'function') {
        vv.addEventListener('resize', updateVisualViewportVars);
        vv.addEventListener('scroll', updateVisualViewportVars);
      }
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('resize', updateVisualViewportVars);
        window.addEventListener('orientationchange', updateVisualViewportVars);
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.isApplePlatform = isApplePlatform;
    window.isIosTouchDevice = isIosTouchDevice;
    window.isCoarseTouchPointer = isCoarseTouchPointer;
    window.getShortcutHintMode = getShortcutHintMode;
    window.setShortcutHintMode = setShortcutHintMode;
    window.getInputModality = getInputModality;
    window.isTouchInputMode = isTouchInputMode;
    window.isEscapeLikeKey = isEscapeLikeKey;
    window.formatShortcutLabel = formatShortcutLabel;
    window.kbdHintHtml = kbdHintHtml;
    window.getAsrFallbackHint = getAsrFallbackHint;
    window.focusIfKbdMode = focusIfKbdMode;
    window.focusForExplicitTyping = focusForExplicitTyping;
    window.isReviewSourceForModule = isReviewSourceForModule;
    window.initInputModalityController = initInputModalityController;
  }

  // Safely render freeform markdown-lite note text (### headings, bullets, numbered lists,
  // blank-line paragraphs, > quotes, plus inline formatRich) with 100% XSS escaping via formatRich.
  function formatNoteBody(rawText) {
    const normalized = String(rawText == null ? '' : rawText).replace(/\r\n?/g, '\n');
    if (!normalized.trim()) return '';
    const lines = normalized.split('\n');
    const chunks = [];
    let listType = null; // 'ul' | 'ol' | null
    let paraLines = [];

    const flushPara = () => {
      if (!paraLines.length) return;
      chunks.push(`<p class="kb-note-p">${paraLines.map(l => formatRich(l)).join('<br>')}</p>`);
      paraLines = [];
    };
    const closeList = () => {
      if (!listType) return;
      chunks.push(listType === 'ul' ? '</ul>' : '</ol>');
      listType = null;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) {
        flushPara();
        closeList();
        continue;
      }
      const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (hMatch) {
        flushPara();
        closeList();
        chunks.push(`<h4 class="kb-note-h">${formatRich(hMatch[1].trim())}</h4>`);
        continue;
      }
      const qMatch = trimmed.match(/^>\s+(.+)$/);
      if (qMatch) {
        flushPara();
        closeList();
        chunks.push(`<div class="kb-note-quote">${formatRich(qMatch[1].trim())}</div>`);
        continue;
      }
      const ulMatch = line.match(/^\s*[-*•]\s+(.+)$/);
      if (ulMatch) {
        flushPara();
        if (listType !== 'ul') {
          closeList();
          chunks.push('<ul class="kb-note-ul">');
          listType = 'ul';
        }
        chunks.push(`<li>${formatRich(ulMatch[1].trim())}</li>`);
        continue;
      }
      const olMatch = line.match(/^\s*\d+[.)、]\s+(.+)$/);
      if (olMatch) {
        flushPara();
        if (listType !== 'ol') {
          closeList();
          chunks.push('<ol class="kb-note-ol">');
          listType = 'ol';
        }
        chunks.push(`<li>${formatRich(olMatch[1].trim())}</li>`);
        continue;
      }
      closeList();
      paraLines.push(trimmed);
    }

    flushPara();
    closeList();
    return `<div class="kb-note-body">${chunks.join('')}</div>`;
  }

  function formatTipBody(rawText, iconPrefix) {
    const raw = String(rawText == null ? '' : rawText).replace(/\r\n?/g, '\n');
    const prefix = iconPrefix || '';
    if (!raw.includes('\n')) {
      return `${prefix}${formatRich(raw)}`;
    }
    return `<div class="kb-tip-multiline"><span class="kb-tip-ml-icon">${prefix}</span><div class="kb-tip-ml-body">${formatNoteBody(raw)}</div></div>`;
  }

  // =========================================================================
  // Structured Vocabulary Meaning Parser & Crisp Scannable Renderer
  // Turns raw dictionary blobs like "phrv.提到,谈及;phrv.指的是;usage.xxx" into
  // grouped POS pills + clean Chinese senses with zero visual blur.
  // =========================================================================
  const VOCAB_POS_RE = /^(?:(?:vi|vt|v|n|adj|adv|prep|conj|pron|int|num|art|phr|phrv|idm|usage|collocation|vlink|pref|suff)\.\s*)+/i;

  function normalizeVocabPosTag(rawTag) {
    const tokens = (String(rawTag || '').toLowerCase().match(/[a-z]+\./g) || []);
    if (!tokens.length) return { label: '', cls: '', title: '' };
    const uniq = [];
    tokens.forEach(t => {
      let norm = t;
      if (t === 'vlink.') norm = 'v.';
      else if (t === 'phrv.' || t === 'phr.' || t === 'usage.' || t === 'collocation.') norm = '短语';
      else if (t === 'idm.') norm = '习语';
      if (!uniq.includes(norm)) uniq.push(norm);
    });
    // Canonical order vt./vi. when both appear
    if (uniq.includes('vt.') && uniq.includes('vi.')) {
      const rest = uniq.filter(x => x !== 'vt.' && x !== 'vi.');
      uniq.length = 0;
      uniq.push('vt.', 'vi.', ...rest);
    }
    const label = uniq.join('/');
    const first = uniq[0];
    let cls = 'pos-other';
    let title = '';
    if (first === 'vt.' || first === 'vi.' || first === 'v.') {
      cls = 'pos-v';
      if (label === 'vt.') title = '及物动词：直接接宾语，可转被动';
      else if (label === 'vi.') title = '不及物动词：不直接接宾语，不可直接转被动';
      else if (label === 'vt./vi.') title = '及物/不及物动词';
    } else if (first === 'n.') {
      cls = 'pos-n';
    } else if (first === 'adj.') {
      cls = 'pos-adj';
    } else if (first === 'adv.') {
      cls = 'pos-adv';
    } else if (first === '短语' || first === '习语') {
      cls = 'pos-phr';
    }
    return { label, cls, title };
  }

  function getNounCountability(word, rawMeaning, rawTip) {
    const wRaw = String(word || '').trim();
    if (!wRaw) return null;
    const wLow = wRaw.toLowerCase().replace(/^an?\s+|^the\s+/, '').trim();
    const tipStr = String(rawTip || '');
    const mStr = String(rawMeaning || '');

    // Check explicit tip/meaning hints first
    if (/不可数/.test(tipStr) || /不可数/.test(mStr)) {
      return { code: 'U', short: '不可数 [U]', cls: 'cnt-u', note: 'n.[U] 不可数：不加 a/an 或 -s，谓语用单数' };
    }
    if (/单复同形/.test(tipStr) || /单复同形/.test(mStr)) {
      return { code: '单复同形', short: '单复同形', cls: 'cnt-pl', note: 'n. 单复同形：复数不加 -s' };
    }
    if (/常复数/.test(tipStr) || /常复数/.test(mStr)) {
      return { code: 'pl.', short: '常复数 [pl.]', cls: 'cnt-pl', note: 'n.[pl.] 常用复数形式' };
    }

    // Only classify single-word nouns (or hyphenated compound nouns)
    if (wLow.includes(' ')) return null;

    if (typeof VOCAB_NOUN_PL_ONLY !== 'undefined' && VOCAB_NOUN_PL_ONLY.has(wLow)) {
      return { code: 'pl.', short: '常复数 [pl.]', cls: 'cnt-pl', note: 'n.[pl.] 常作复数使用，谓语用复数' };
    }
    if (typeof VOCAB_NOUN_SAME_PL !== 'undefined' && VOCAB_NOUN_SAME_PL.has(wLow)) {
      return { code: '单复同形', short: '单复同形', cls: 'cnt-pl', note: 'n. 单复同形：单复数拼写一致' };
    }
    if (typeof VOCAB_NOUN_U_SING !== 'undefined' && VOCAB_NOUN_U_SING.has(wLow)) {
      return { code: 'U/sing.', short: '不可数/单数', cls: 'cnt-cu', note: 'n.[U/sing.] 不可数或带修饰配 a/an 单数（如 a rich heritage），一般不加 -s' };
    }
    if (typeof VOCAB_NOUN_NON_C_EXCLUDE !== 'undefined' && VOCAB_NOUN_NON_C_EXCLUDE.has(wLow)) {
      return null;
    }
    if (typeof VOCAB_NOUN_U !== 'undefined' && VOCAB_NOUN_U.has(wLow)) {
      return { code: 'U', short: '不可数 [U]', cls: 'cnt-u', note: 'n.[U] 不可数：不加 a/an 或 -s，谓语用单数' };
    }
    if (typeof VOCAB_NOUN_CU !== 'undefined' && VOCAB_NOUN_CU.has(wLow)) {
      const irr = (typeof VOCAB_IRREG_PL !== 'undefined' && VOCAB_IRREG_PL[wLow]) || '';
      return {
        code: 'C/U',
        short: '可数/不可数',
        cls: 'cnt-cu',
        plural: irr,
        note: irr
          ? `n.[C/U] 泛指不可数，特指/种类可数 · 复数 ${irr}`
          : 'n.[C/U] 泛指不可数，特指/种类可数'
      };
    }
    if (typeof VOCAB_IRREG_PL !== 'undefined' && VOCAB_IRREG_PL[wLow]) {
      const irr = VOCAB_IRREG_PL[wLow];
      return {
        code: 'C',
        short: '可数 [C]',
        cls: 'cnt-c',
        plural: irr,
        note: `n.[C] 可数 · 不规则复数：${irr}`
      };
    }
    if (typeof VOCAB_NOUN_C_CORE !== 'undefined' && VOCAB_NOUN_C_CORE.has(wLow)) {
      return { code: 'C', short: '可数 [C]', cls: 'cnt-c', note: 'n.[C] 可数：单数前须加限定词 (a/the/my)，复数变复数形' };
    }
    if (/可数/.test(tipStr)) {
      return { code: 'C', short: '可数 [C]', cls: 'cnt-c', note: 'n.[C] 可数：单数前须加限定词，复数加 -s/-es' };
    }

    // High-precision morphological & concrete entity checks (after all [U]/[U/sing.]/[C/U]/[pl.] exclusions!)
    // Exclude abstract nominalization suffixes (-tion/-ment/-ness/-ity/-ism/-ship/-ing/-ry) from Chinese heuristic
    const isAbstractMorph = /(?:tion|sion|ment|ness|ity|ism|ship|ance|ence|ing|ry|age|hood|dom)$/.test(wLow);
    const isConcreteSuffix = /(?:ist|ee|eer|ian|arium|orium|meter|scope|graph|gram|phone|mobile)$/.test(wLow);
    const isAgentErOr = wLow.length >= 5 && /(?:er|or|ant|ent)$/.test(wLow) && !/(?:water|weather|paper|sugar|butter|timber|lumber|leather|copper|silver|rubber|cancer|laughter|hunger|anger|danger|power|shelter|litter|clutter|chatter|matter|thunder|slaughter|humor|humour|honor|honour|labor|labour|favor|favour|flavor|flavour|terror|horror|vigor|vigour|rigor|rigour|armor|armour|liquor|flour|odor|odour|vapor|vapour|cement|content|extent|consent|dissent|intent|ascent|descent|equipment|environment|government|management|employment|unemployment|development|entertainment|punishment|treatment|investment|improvement|movement|achievement|agreement|argument|assessment|assignment|commitment|department|requirement|statement|supplement|settlement|tournament|monument|document|instrument|experiment|payment|segment|element|fragment|garment|ornament|comment|moment|percent|bluster|surrender|detergent|sediment|refreshment|refurbishment|reinforcement|disappointment|excitement|embarrassment|abandonment|embezzlement|replenishment|enfranchisement|disillusionment|disenchantment|concealment|enslavement|recruitment|bafflement|bewilderment|allotment|arrangement|refinement|retrenchment|consignment|aliment|torment)$/.test(wLow);
    const nSensePart = mStr.split(/[;；]/).filter(p => /(?:^|\s)n\./.test(p)).join(' ') || mStr;
    const hasConcreteCnCue = !isAbstractMorph && /[者员师器机车馆室院场店局节课题句段篇表图卡票证单书报站路桥岛湖河山树花鸟鱼虫区国城村厅廊窗门桌椅床箱袋瓶杯盘碗刀笔尺镜灯钟锁伞鞋帽裙衫裤袜包币奖赛团队伍]/.test(nSensePart);

    if (isConcreteSuffix || isAgentErOr || hasConcreteCnCue) {
      return { code: 'C', short: '可数 [C]', cls: 'cnt-c', note: 'n.[C] 可数：单数前须加限定词，复数加 -s/-es' };
    }
    return null;
  }

  function getVocabUsageHints(word, rawMeaning, rawTip, kind) {
    const wRaw = String(word || '').trim();
    if (!wRaw) return [];
    const wLow = wRaw.toLowerCase().replace(/\s+/g, ' ');
    const hints = [];
    const addHint = (text, tone) => {
      if (!text || hints.some(h => h.text === text)) return;
      hints.push({ text, tone: tone || 'neutral' });
    };

    const groups = parseVocabMeaning(rawMeaning, false);
    const hasPos = p => groups.some(g => g.label === p || (g.label && g.label.split('/').includes(p)));
    const isPhrase = kind === 'phrase' || wLow.includes(' ');

    // 1. Exact curated override map (highest precision!)
    if (typeof VOCAB_USAGE_MAP !== 'undefined' && VOCAB_USAGE_MAP[wLow]) {
      VOCAB_USAGE_MAP[wLow].forEach((txt, idx) => {
        const tone = /忌|不可|单数！|复数！|无被动/.test(txt) ? 'warn' : (idx === 0 ? 'accent' : 'neutral');
        addHint(txt, tone);
      });
    }

    // 2. Phrase structural complement analyzer (handles all 756+ IELTS phrases cleanly!)
    if (isPhrase && hints.length === 0) {
      const tokens = wLow.split(/\s+/);
      const firstTok = tokens[0] || '';
      const lastTok = tokens[tokens.length - 1] || '';

      if (typeof VOCAB_FIXED_ADVERBIAL !== 'undefined' && VOCAB_FIXED_ADVERBIAL.has(wLow)) {
        addHint('副词性短语：独立作状语，不直接带宾语', 'neutral');
      } else if (typeof VOCAB_SEPARABLE_PHRASAL !== 'undefined' && VOCAB_SEPARABLE_PHRASAL.has(wLow)) {
        addHint('及物动词短语：后接 + 名词/代词（代词放中间，如 carry it out）', 'accent');
      } else if (typeof VOCAB_INFINITIVE_TO_PHRASES !== 'undefined' && VOCAB_INFINITIVE_TO_PHRASES.has(wLow)) {
        addHint('to 为不定式：后接 + 动词原形 (do)', 'accent');
      } else if (/\bsb\s+to\s+do$/.test(wLow)) {
        addHint('后接：宾语(sb) + to do（动词原形）', 'accent');
      } else if (/^too[….\s]+to\s+do$/.test(wLow)) {
        addHint('结构：too + adj./adv. + to do（太……而不能……）', 'accent');
      } else if (/\bto\s+do$/.test(wLow)) {
        addHint('to 为不定式：后接 + 动词原形 (do)', 'accent');
      } else if (/\bas\s+sth\.?$/.test(wLow)) {
        addHint('as 后接：名词 / 身份特征 / 形容词', 'accent');
      } else if (/\bto\s+(?:sb|sth)\.?$/.test(wLow) || /\bto…$/.test(wLow)) {
        const takesPerson = /\bto\s+sb\.?$/.test(wLow);
        addHint(takesPerson ? 'to 为介词：后接 + 宾语(人 sb)' : 'to 为介词：后接 + 名词 / 代词 / doing（忌 + 动词原形）', takesPerson ? 'accent' : 'warn');
      } else if (/\b(?:of|with|for|from|into|on|in|about|over|against|at|through|between|among|under|without)\s+(?:sb|sth)(?:\/(?:sb|sth))?\.?$/.test(wLow)) {
        const sbOnly = /\bsb\.?$/.test(wLow) && !/sth/.test(lastTok);
        const isBeAdj = firstTok === 'be';
        const isNounHead = /^(?:a|an|the)$/.test(firstTok) || /^(?:evidence|support|lack|data|compensation|agreement|access|emphasis|reliance|impact|effect|attitude|demand|need|respect|insight|comment|variation|objection|advantage|preference)$/.test(firstTok);
        const prefix = isBeAdj ? '形容词搭配' : (isNounHead ? '名词搭配' : '固定搭配');
        addHint(sbOnly ? `${prefix}：后接 + 宾语(人 sb)` : `${prefix}：后接 + 名词 / 动名词`, 'accent');
      } else if (lastTok === 'sth' || lastTok === 'sb') {
        addHint(`后接 + ${lastTok === 'sb' ? '宾语(人 sb)' : '名词 / 代词'}`, 'accent');
      } else if (lastTok === 'to') {
        addHint('to 为介词：后接 + 名词 / doing（忌 + 动词原形）', 'warn');
      } else if (/^(?:of|with|from|for|about|into|against|over|under|through|between|among|without|upon|across|beyond|of…|with…|from…)$/.test(lastTok)) {
        addHint('介词结尾：后接 + 名词 / doing', 'accent');
      } else if (typeof VOCAB_PREP_IN_ON_PHRASES !== 'undefined' && VOCAB_PREP_IN_ON_PHRASES.has(wLow)) {
        addHint('介词搭配：后接 + 名词 / doing', 'accent');
      } else if (lastTok === 'that') {
        addHint('连词短语：后接 + 完整从句（主 + 谓）', 'accent');
      }
    }

    // 3. Single-word Verb & Connector grammar cues
    if (!isPhrase) {
      if (typeof VOCAB_PREP_CONNECTORS !== 'undefined' && VOCAB_PREP_CONNECTORS.has(wLow)) {
        addHint('介词：后接 + 名词 / doing（不可直接接完整句子！）', 'warn');
      } else if (typeof VOCAB_CONJ_CONNECTORS !== 'undefined' && VOCAB_CONJ_CONNECTORS.has(wLow)) {
        addHint('连词：后接 + 完整从句（主 + 谓）', 'accent');
      } else if (typeof VOCAB_ADV_CONNECTORS !== 'undefined' && VOCAB_ADV_CONNECTORS.has(wLow)) {
        addHint('副词衔接：句首加逗号，不可直接用逗号连接两个句子！', 'warn');
      }

      if (hasPos('vt.') || hasPos('vi.') || hasPos('v.')) {
        if (typeof VOCAB_VERB_DOING !== 'undefined' && VOCAB_VERB_DOING.has(wLow)) {
          addHint('动词搭配：后接 + doing / 名词（忌 + to do）', 'warn');
        }
        if (typeof VOCAB_VERB_TODO !== 'undefined' && VOCAB_VERB_TODO.has(wLow)) {
          addHint('动词搭配：后接 + to do（动词原形）', 'accent');
        }
        if (typeof VOCAB_VERB_SB_TODO !== 'undefined' && VOCAB_VERB_SB_TODO.has(wLow)) {
          addHint('动词搭配：后接 + sb + to do（如 allow sb to do）', 'accent');
        }
        if (typeof VOCAB_VERB_FROM_DOING !== 'undefined' && VOCAB_VERB_FROM_DOING.has(wLow)) {
          addHint('动词搭配：后接 + sb/sth + from doing', 'accent');
        }
        if (typeof VOCAB_VERB_AS !== 'undefined' && VOCAB_VERB_AS.has(wLow)) {
          addHint('动词搭配：常构成 + A as B（把 A 视作 B）', 'accent');
        }
        if (hints.length === 0) {
          const onlyVi = hasPos('vi.') && !hasPos('vt.');
          const onlyVt = hasPos('vt.') && !hasPos('vi.');
          if (onlyVi) addHint('vi. 不及物：不直接带宾语，严禁直接转被动', 'warn');
          else if (onlyVt) addHint('vt. 及物：直接接名词/宾语 (+ sth)', 'neutral');
        }
      }

      // 4. Noun countability usage note (especially highlight [U], [pl.], irregular plurals, or [C] on noun cards)
      if (hasPos('n.') || groups.length === 0) {
        const cnt = getNounCountability(wRaw, rawMeaning, rawTip);
        if (cnt) {
          const tone = cnt.code === 'U' ? 'warn' : (cnt.plural || cnt.code === 'pl.' || cnt.code === '单复同形' ? 'accent' : 'neutral');
          addHint(cnt.note, tone);
        }
      }
    }

    return hints.slice(0, 3);
  }

  function renderVocabUsageStrip(word, rawMeaning, rawTip, kind, compact) {
    let hints = getVocabUsageHints(word, rawMeaning, rawTip, kind);
    if (!hints.length) return '';
    if (compact) {
      // In dense 25-row Packs view, keep only high-signal phrase/verb/trap/irregular hints
      // (inline POS & [C]/[C/U] pills already cover generic single-word vt. & regular [C]).
      hints = hints.filter(h => h.tone !== 'neutral' || String(word || '').includes(' '));
      if (!hints.length) return '';
      return `<div class="pack-usage-inline">${hints.slice(0, 2).map(h => `<span class="usage-pill is-${h.tone}">📐 ${escapeHtml(h.text)}</span>`).join('')}</div>`;
    }
    return `
      <div class="fa-usage-row">
        <span class="fa-usage-label">📐 用法</span>
        <div class="fa-usage-pills">
          ${hints.map(h => `<span class="usage-pill is-${h.tone}">${escapeHtml(h.text)}</span>`).join('')}
        </div>
      </div>
    `;
  }

  const WU_IRREG_VERB_FORMS = {
    be: 'be|is|are|was|were|been|being',
    have: 'have|has|had|having',
    do: 'do|does|did|done|doing',
    take: 'take|takes|took|taken|taking',
    make: 'make|makes|made|making',
    give: 'give|gives|gave|given|giving',
    get: 'get|gets|got|gotten|getting',
    go: 'go|goes|went|gone|going',
    come: 'come|comes|came|coming',
    bring: 'bring|brings|brought|bringing',
    seek: 'seek|seeks|sought|seeking',
    lead: 'lead|leads|led|leading',
    draw: 'draw|draws|drew|drawn|drawing',
    meet: 'meet|meets|met|meeting',
    deal: 'deal|deals|dealt|dealing',
    cut: 'cut|cuts|cutting',
    set: 'set|sets|setting',
    keep: 'keep|keeps|kept|keeping',
    hold: 'hold|holds|held|holding',
    run: 'run|runs|ran|running',
    fall: 'fall|falls|fell|fallen|falling',
    grow: 'grow|grows|grew|grown|growing',
    show: 'show|shows|showed|shown|showing',
    pay: 'pay|pays|paid|paying',
    put: 'put|puts|putting',
    become: 'become|becomes|became|becoming',
    find: 'find|finds|found|finding',
    build: 'build|builds|built|building',
    strike: 'strike|strikes|struck|striking',
    bear: 'bear|bears|bore|borne|bearing',
    lay: 'lay|lays|laid|laying',
    leave: 'leave|leaves|left|leaving',
    stand: 'stand|stands|stood|standing',
    spend: 'spend|spends|spent|spending',
    lose: 'lose|loses|lost|losing',
    arise: 'arise|arises|arose|arisen|arising',
    undergo: 'undergo|undergoes|underwent|undergone|undergoing',
    overcome: 'overcome|overcomes|overcame|overcoming',
    rise: 'rise|rises|rose|risen|rising',
    break: 'break|breaks|broke|broken|breaking',
    choose: 'choose|chooses|chose|chosen|choosing',
    drive: 'drive|drives|drove|driven|driving',
    feel: 'feel|feels|felt|feeling',
    fight: 'fight|fights|fought|fighting',
    hang: 'hang|hangs|hung|hanging',
    hear: 'hear|hears|heard|hearing',
    know: 'know|knows|known|knew|knowing',
    let: 'let|lets|letting',
    lie: 'lie|lies|lay|lain|lying',
    mean: 'mean|means|meant|meaning',
    read: 'read|reads|reading',
    see: 'see|sees|saw|seen|seeing',
    send: 'send|sends|sent|sending',
    speak: 'speak|speaks|spoke|spoken|speaking',
    spread: 'spread|spreads|spreading',
    stick: 'stick|sticks|stuck|sticking',
    teach: 'teach|teaches|taught|teaching',
    tell: 'tell|tells|told|telling',
    think: 'think|thinks|thought|thinking',
    throw: 'throw|throws|thrown|threw|throwing',
    understand: 'understand|understands|understood|understanding',
    wear: 'wear|wears|wore|worn|wearing',
    win: 'win|wins|won|winning',
    write: 'write|writes|wrote|written|writing',
    die: 'die|dies|died|dying',
    tie: 'tie|ties|tied|tying'
  };

  function wuEscapeRegex(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function wuInflectSingleBase(low, allowInflect) {
    if (!allowInflect) return wuEscapeRegex(low);
    if (WU_IRREG_VERB_FORMS[low]) return '(?:' + WU_IRREG_VERB_FORMS[low] + ')';
    if (low.length >= 3 && /^[a-z]+$/.test(low)) {
      if (low.endsWith('ie')) {
        const stem = wuEscapeRegex(low.slice(0, -2));
        return `(?:${wuEscapeRegex(low)}[sd]?|${stem}ying)`;
      }
      if (low.endsWith('y') && !/[aeiou]y$/.test(low)) {
        const stem = wuEscapeRegex(low.slice(0, -1));
        return `(?:${wuEscapeRegex(low)}(?:ing)?|${stem}(?:ies|ied))`;
      }
      if (low.endsWith('e') && !low.endsWith('ee')) {
        const stem = wuEscapeRegex(low.slice(0, -1));
        return `(?:${wuEscapeRegex(low)}[sd]?|${stem}ing)`;
      }
      const dbl = /[bcdfghjklmnpqrstvwxz]$/.test(low) && /[aeiou][bcdfghjklmnpqrstvwxz]$/.test(low)
        ? `|${wuEscapeRegex(low + low.slice(-1))}(?:ed|ing)`
        : '';
      return `(?:${wuEscapeRegex(low)}(?:s|es|ed|ing)?${dbl})`;
    }
    return wuEscapeRegex(low);
  }

  function wuWordRegexToken(tok, allowInflect) {
    const clean = String(tok || '').trim();
    if (!clean) return '';
    if (clean.includes('/')) {
      return '(?:' + clean.split('/').map(part => wuWordRegexToken(part, allowInflect)).filter(Boolean).join('|') + ')';
    }
    const low = clean.toLowerCase();
    const forms = new Set([low]);
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV[low]) forms.add(UK_US_EQUIV[low]);
    if (low.endsWith('ize')) forms.add(low.slice(0, -3) + 'ise');
    else if (low.endsWith('ise') && low.length >= 6) forms.add(low.slice(0, -3) + 'ize');
    else if (low.endsWith('yze')) forms.add(low.slice(0, -3) + 'yse');
    else if (low.endsWith('yse') && low.length >= 6) forms.add(low.slice(0, -3) + 'yze');
    const alts = Array.from(forms).map(f => wuInflectSingleBase(f, allowInflect));
    return alts.length > 1 ? `(?:${alts.join('|')})` : alts[0];
  }

  function highlightWritingPhraseInExample(enText, targetPhrase) {
    const rawEn = String(enText || '');
    const raw = String(targetPhrase || '').trim();
    if (!raw || !rawEn) return escapeHtml(rawEn);

    // Normalize placeholders (sth, sb, A, B, one's, do, ellipsis) into flexible regex gaps
    const norm = raw
      .replace(/[…]+|\.{2,}/g, ' __GAP__ ')
      .replace(/\bone's\b/gi, ' __POSS__ ')
      .replace(/\b(?:sth|sb)\.?\/?(?:sth|sb)?\.?/gi, ' __GAP__ ')
      .replace(/\bto\s+do\b/gi, 'to')
      .replace(/\bdo\b$/gi, '')
      .replace(/\b[AB]\b/g, ' __GAP__ ')
      .replace(/\s+/g, ' ')
      .trim();

    let tokens = norm.split(' ').filter(Boolean);
    while (tokens.length && (tokens[0] === '__GAP__' || tokens[0] === '__POSS__')) tokens.shift();
    while (tokens.length && (tokens[tokens.length - 1] === '__GAP__' || tokens[tokens.length - 1] === '__POSS__')) tokens.pop();
    if (!tokens.length) return escapeHtml(rawEn);

    const compact = [];
    tokens.forEach(t => {
      if ((t === '__GAP__' || t === '__POSS__') && compact.length && compact[compact.length - 1] === t) return;
      compact.push(t);
    });

    const parts = compact.map((tok, idx) => {
      if (tok === '__POSS__') return "(?:[A-Za-z]+['’]s|[A-Za-z]+s['’]|their|our|its|his|her|one['’]s)";
      if (tok === '__GAP__') return "[A-Za-z0-9,'’\\-\\s]{1,42}?";
      const isLeadVerb = idx === 0 || (idx === 1 && /^(?:not|no|to)$/i.test(compact[0]));
      return wuWordRegexToken(tok, isLeadVerb || compact.length === 1);
    });

    const wrapFirstMatch = re => {
      const m = re.exec(rawEn);
      if (!m) return null;
      const start = m.index;
      const end = start + m[0].length;
      return `${escapeHtml(rawEn.slice(0, start))}<mark class="wu-hl">${escapeHtml(rawEn.slice(start, end))}</mark>${escapeHtml(rawEn.slice(end))}`;
    };

    try {
      const pattern = parts.join('\\s+');
      const hit = wrapFirstMatch(new RegExp(`\\b(?:${pattern})\\b`, 'i'));
      if (hit) return hit;
      if (compact.length >= 2) {
        const core = compact.filter(t => t !== '__GAP__' && t !== '__POSS__').slice(0, 3);
        if (core.length) {
          const hit2 = wrapFirstMatch(new RegExp(`\\b(?:${core.map((t, i) => wuWordRegexToken(t, i === 0)).join('\\s+')})\\b`, 'i'));
          if (hit2) return hit2;
        }
      }
    } catch (_) {}
    return escapeHtml(rawEn);
  }

  // =========================================================================
  // Writing Context Cloze, Progressive Slot Masking & Academic Synonym Matcher
  // =========================================================================
  const WU_REV_IRREG_MAP = (function buildReverseIrregMap() {
    const rev = Object.create(null);
    Object.keys(WU_IRREG_VERB_FORMS).forEach(base => {
      WU_IRREG_VERB_FORMS[base].split('|').forEach(form => {
        if (form && !rev[form]) rev[form] = base;
      });
    });
    return rev;
  })();

  function maskWordSlot(word, hintLevel) {
    const raw = String(word || '').trim();
    if (!raw) return '____';
    const clean = raw.replace(/[^a-zA-Z0-9'-]/g, '');
    const len = clean.length;
    if (len <= 0) return '____';
    const lvl = Number(hintLevel) || 0;
    if (lvl <= 0) {
      return '_'.repeat(Math.min(10, Math.max(1, len)));
    }
    if (len === 1) return clean[0];
    if (lvl === 1 || len <= 2) {
      return clean[0] + '_'.repeat(Math.max(1, Math.min(9, len - 1)));
    }
    return clean[0] + '_'.repeat(Math.max(1, Math.min(8, len - 2))) + clean[len - 1];
  }

  function extractWritingCoreSegments(targetPhrase) {
    const raw = String(targetPhrase || '').trim();
    if (!raw) return [];
    const norm = raw
      .replace(/[…]+|\.{2,}/g, ' __GAP__ ')
      .replace(/\bone's\b/gi, ' __POSS__ ')
      .replace(/\b(?:sth|sb)\.?\/?(?:sth|sb)?\.?/gi, ' __GAP__ ')
      .replace(/\bto\s+do\b/gi, 'to')
      .replace(/\bdoing\b/gi, ' __GAP__ ')
      .replace(/\bdo\b$/gi, '')
      .replace(/\b[AB]\b/g, ' __GAP__ ')
      .replace(/\s+/g, ' ')
      .trim();

    const tokens = norm.split(' ').filter(Boolean);
    const segments = [];
    let cur = [];
    tokens.forEach(tok => {
      if (tok === '__GAP__' || tok === '__POSS__') {
        if (cur.length) {
          segments.push({ type: 'anchor', tokens: cur });
          cur = [];
        }
        if (!segments.length || segments[segments.length - 1].type !== 'gap') {
          segments.push({ type: 'gap', kind: tok });
        }
      } else {
        cur.push(tok);
      }
    });
    if (cur.length) segments.push({ type: 'anchor', tokens: cur });
    while (segments.length && segments[0].type === 'gap') segments.shift();
    while (segments.length && segments[segments.length - 1].type === 'gap') segments.pop();
    return segments;
  }

  function formatWordSkeletonHint(targetPhrase, hintLevel, expectedText) {
    const src = String(expectedText || '').trim();
    if (src && !src.includes('...')) {
      return src.split(/\s+/).filter(Boolean).map(tok => maskWordSlot(tok, hintLevel)).join(' ');
    }
    const segs = extractWritingCoreSegments(targetPhrase);
    if (!segs.length) return maskWordSlot(targetPhrase, hintLevel);
    return segs.map(seg => {
      if (seg.type === 'gap') return '…';
      return seg.tokens.map(tok => {
        const firstAlt = tok.includes('/') ? tok.split('/')[0] : tok;
        return maskWordSlot(firstAlt, hintLevel);
      }).join(' ');
    }).join(' ');
  }

  function buildWritingClozePrompt(enText, targetPhrase, hintLevel) {
    const rawEn = String(enText || '').trim();
    const rawTarget = String(targetPhrase || '').trim();
    const fallback = {
      matched: false,
      clozeHtml: '',
      expectedInSentence: '',
      anchorTextJoined: '',
      anchorWordCount: 0,
      hasSplitGap: false
    };
    if (!rawEn || !rawTarget) return fallback;

    const segs = extractWritingCoreSegments(rawTarget);
    const anchorSegs = segs.filter(s => s.type === 'anchor');
    if (!anchorSegs.length) return fallback;

    const anchorWordCount = anchorSegs.reduce((sum, s) => sum + s.tokens.length, 0);
    const hasSplitGap = anchorSegs.length > 1;

    // Build regex capturing each anchor segment AND each intervening gap cleanly
    // CRITICAL: optional intervening modifiers (e.g. "severe", "acutely", "viable low-carbon") are ALWAYS
    // captured in 'gap' groups so they remain VISIBLE to the learner and NEVER swallowed into blank slots!
    const reParts = [];
    const groupRoles = [];
    let anchorSeen = 0;

    const NON_INFLECT_WORDS = /^(?:in|on|at|to|of|for|from|with|by|about|into|over|under|as|than|and|or|but|not|no|the|a|an|that|this|out|up|down|off|away|back|through|between|among|against|upon|across|beyond|without|towards|toward|also|only)$/i;
    const MOD_PREP_WORDS = /^(?:of|on|in|to|from|with|for|about|over|by|as|into|against)$/i;

    const pushAnchor = pat => { reParts.push(`(${pat})`); groupRoles.push('anchor'); };
    const pushGap = pat => { reParts.push(`(${pat})`); groupRoles.push('gap'); };

    const pushTokenRun = (toks, segIsFirst) => {
      let buf = [];
      const flushBuf = () => {
        if (buf.length) {
          pushAnchor(buf.join('\\s+'));
          buf = [];
        }
      };

      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        const tLow = t.toLowerCase();
        const nextTok = i + 1 < toks.length ? toks[i + 1] : '';
        const nextLow = nextTok.toLowerCase();

        // Optional leading "be" verb (e.g. "be aware of" -> "become [acutely] aware of" or reduced "composed [exclusively] of")
        if (segIsFirst && i === 0 && tLow === 'be' && toks.length >= 2) {
          reParts.push('(?:(be|is|are|was|were|been|being|become|becomes|became|becoming|remain|remains|remained|prove|proves|proved|proven)(\\s+(?:[a-z-]+\\s+){0,2}))?');
          groupRoles.push('anchor', 'gap');
          continue;
        }
        // Optional leading article "a/an" (e.g. "an alternative to" -> "a [viable low-carbon] alternative to", never eating preceding words!)
        if (segIsFirst && i === 0 && (tLow === 'a' || tLow === 'an') && toks.length >= 2) {
          reParts.push('(?:(an?|the)(\\s+(?:[a-z-]+\\s+){0,3}))?');
          groupRoles.push('anchor', 'gap');
          continue;
        }

        // Interior article "a/an" (e.g. "pose a threat" -> "poses a [severe] threat", "have an impact on" -> "have a [devastating and irreversible] impact on")
        if (i > 0 && (tLow === 'a' || tLow === 'an') && nextTok) {
          flushBuf();
          reParts.push('(?:(\\s+)(an?|the))?');
          groupRoles.push('gap', 'anchor');
          pushGap('\\s+(?:[a-z-]+\\s+){0,3}');
          continue;
        }

        const isLeadVerb = (segIsFirst && i === 0) ||
          (segIsFirst && i === 1 && /^(?:be|not|no|to|a|an)$/i.test(toks[0]));
        const isNounAfterCue = i > 0 && /^(?:a|an|the|of|in|on)$/i.test(toks[i - 1]);
        const isLastContent = i === toks.length - 1 && !NON_INFLECT_WORDS.test(tLow);
        const allowInflect = isLeadVerb || isNounAfterCue || isLastContent || anchorWordCount === 1;
        buf.push(wuWordRegexToken(t, allowInflect));

        // Optional visible gap inside specific academic frames:
        if (nextTok) {
          // "but [it/they] also"
          if (tLow === 'but' && nextLow === 'also') {
            flushBuf();
            pushGap('\\s+(?:(?:it|they|he|she|we|this|that|[a-z-]+)\\s+)?');
          }
          // "of [paramount] importance"
          else if (tLow === 'of' && !NON_INFLECT_WORDS.test(nextLow)) {
            flushBuf();
            pushGap('\\s+(?:[a-z-]+\\s+)?');
          }
          // "composed [predominantly] of", "in order [not] to", "so as [not] to"
          else if (nextLow === 'to' || (MOD_PREP_WORDS.test(nextLow) && !NON_INFLECT_WORDS.test(tLow))) {
            flushBuf();
            pushGap('\\s+(?:(?:not|[a-z-]+ly)\\s+)?');
          }
        }
      }
      flushBuf();
    };

    segs.forEach(seg => {
      if (seg.type === 'gap') {
        if (seg.kind === '__POSS__') {
          pushGap("\\s+(?:[A-Za-z]+['’]s|[A-Za-z]+s['’]|their|our|its|his|her|one['’]s|the)(?:\\s+[a-z-]+){0,3}\\s+");
        } else {
          pushGap("\\s+(?:[^.?!;]{1,120}?\\s+)?");
        }
      } else {
        pushTokenRun(seg.tokens, anchorSeen === 0);
        anchorSeen += 1;
      }
    });

    const renderBlankSpan = matchedAnchor => {
      const words = String(matchedAnchor || '').trim().split(/\s+/).filter(Boolean);
      const slots = words.map(w => `<span class="wc-blank">${escapeHtml(maskWordSlot(w, hintLevel))}</span>`).join(' ');
      return `<span class="wc-blank-group">${slots}</span>`;
    };

    try {
      const fullRe = new RegExp(`\\b${reParts.join('')}\\b`, 'i');
      const m = fullRe.exec(rawEn);
      if (m) {
        const start = m.index;
        const end = start + m[0].length;
        // Merge contiguous anchor pieces separated only by whitespace so expectedInSentence has no bogus "..."
        const chunks = [];
        for (let gi = 0; gi < groupRoles.length; gi++) {
          const val = m[gi + 1] || '';
          if (!val) continue;
          const role = groupRoles[gi];
          if (role === 'anchor') {
            const trimmed = val.trim();
            if (!trimmed) continue;
            if (chunks.length && chunks[chunks.length - 1].role === 'anchor') {
              chunks[chunks.length - 1].text += ' ' + trimmed;
            } else {
              chunks.push({ role: 'anchor', text: trimmed });
            }
          } else {
            if (!val.trim()) {
              // Whitespace-only gap between two anchors -> merge directly when next anchor arrives
              if (chunks.length && chunks[chunks.length - 1].role === 'anchor') {
                chunks.push({ role: 'ws', text: val });
              } else {
                chunks.push({ role: 'gap', text: val });
              }
            } else {
              chunks.push({ role: 'gap', text: val });
            }
          }
        }
        // Collapse [anchor, ws, anchor] -> single anchor
        const merged = [];
        for (let ci = 0; ci < chunks.length; ci++) {
          const c = chunks[ci];
          if (c.role === 'ws' && merged.length && merged[merged.length - 1].role === 'anchor' && ci + 1 < chunks.length && chunks[ci + 1].role === 'anchor') {
            merged[merged.length - 1].text += ' ' + chunks[ci + 1].text;
            ci += 1;
          } else if (c.role === 'ws') {
            merged.push({ role: 'gap', text: c.text });
          } else {
            merged.push(c);
          }
        }
        const matchedAnchors = [];
        let innerHtml = '';
        let revealInnerHtml = '';
        let actuallySplit = false;
        merged.forEach(c => {
          if (c.role === 'anchor') {
            matchedAnchors.push(c.text);
            innerHtml += renderBlankSpan(c.text);
            revealInnerHtml += `<mark class="wu-hl">${escapeHtml(c.text)}</mark>`;
          } else {
            if (c.text.trim()) actuallySplit = true;
            innerHtml += escapeHtml(c.text);
            revealInnerHtml += escapeHtml(c.text);
          }
        });
        const expectedInSentence = actuallySplit ? matchedAnchors.join(' ... ') : matchedAnchors.join(' ');
        const anchorTextJoined = matchedAnchors.join(' ');
        const clozeHtml = `${escapeHtml(rawEn.slice(0, start))}${innerHtml}${escapeHtml(rawEn.slice(end))}`;
        const revealHtml = `${escapeHtml(rawEn.slice(0, start))}${revealInnerHtml}${escapeHtml(rawEn.slice(end))}`;
        return {
          matched: true,
          clozeHtml,
          revealHtml,
          expectedInSentence,
          anchorTextJoined,
          anchorWordCount: anchorTextJoined.split(/\s+/).filter(Boolean).length || anchorWordCount,
          hasSplitGap: actuallySplit
        };
      }
    } catch (_) {}

    // Fallback: flexible split match or passive noun-fronted verb phrase (e.g. "measures should be taken to", "conclusions should not be drawn", "impact that ... has on", "advantage on ... over")
    try {
      const flatTokens = [];
      anchorSegs.forEach(s => s.tokens.forEach(t => flatTokens.push(t)));
      const coreNoLeadArt = (flatTokens.length >= 2 && /^(?:a|an|the)$/i.test(flatTokens[0]))
        ? flatTokens.slice(1)
        : flatTokens;
      if (coreNoLeadArt.length >= 2 && coreNoLeadArt.length <= 5) {
        const leadPat = wuWordRegexToken(coreNoLeadArt[0], true);
        const restPat = coreNoLeadArt.slice(1).map((t, idx) => wuWordRegexToken(t, idx === coreNoLeadArt.length - 2 && !NON_INFLECT_WORDS.test(t.toLowerCase()))).join('\\s+');
        const flexRe = new RegExp(`\\b(${leadPat})(\\s+[^.?!;]{1,56}?\\s+)(${restPat})\\b`, 'i');
        const m2 = flexRe.exec(rawEn);
        if (m2) {
          const start = m2.index;
          const end = start + m2[0].length;
          const a1 = m2[1].trim();
          const mid = m2[2];
          const a2 = m2[3].trim();
          const innerHtml = `${renderBlankSpan(a1)}${escapeHtml(mid)}${renderBlankSpan(a2)}`;
          const revealInnerHtml = `<mark class="wu-hl">${escapeHtml(a1)}</mark>${escapeHtml(mid)}<mark class="wu-hl">${escapeHtml(a2)}</mark>`;
          return {
            matched: true,
            clozeHtml: `${escapeHtml(rawEn.slice(0, start))}${innerHtml}${escapeHtml(rawEn.slice(end))}`,
            revealHtml: `${escapeHtml(rawEn.slice(0, start))}${revealInnerHtml}${escapeHtml(rawEn.slice(end))}`,
            expectedInSentence: `${a1} ... ${a2}`,
            anchorTextJoined: `${a1} ${a2}`,
            anchorWordCount: `${a1} ${a2}`.split(/\s+/).filter(Boolean).length,
            hasSplitGap: true
          };
        }
        // Passive / relative noun-fronted verb phrase (skipping interior a/an/the: "conclusions should not be drawn", "impact that ... has on")
        const objIdx = /^(?:a|an|the)$/i.test(coreNoLeadArt[1]) && coreNoLeadArt.length >= 3 ? 2 : 1;
        if (objIdx < coreNoLeadArt.length && !NON_INFLECT_WORDS.test(coreNoLeadArt[objIdx].toLowerCase())) {
          const objPat = wuWordRegexToken(coreNoLeadArt[objIdx], true);
          const tailTokens = coreNoLeadArt.slice(objIdx + 1);
          const tailPat = tailTokens.map(t => wuWordRegexToken(t, false)).join('\\s+');
          const verbTail = tailPat ? `(?:${leadPat}\\s+${tailPat})` : leadPat;
          const passRe = new RegExp(`\\b(${objPat})(\\s+[^.?!;]{1,64}?\\s+)(${verbTail})\\b`, 'i');
          const m3 = passRe.exec(rawEn);
          if (m3) {
            const start = m3.index;
            const end = start + m3[0].length;
            const p1 = m3[1].trim();
            const mid = m3[2];
            const p2 = m3[3].trim();
            const innerHtml = `${renderBlankSpan(p1)}${escapeHtml(mid)}${renderBlankSpan(p2)}`;
            const revealInnerHtml = `<mark class="wu-hl">${escapeHtml(p1)}</mark>${escapeHtml(mid)}<mark class="wu-hl">${escapeHtml(p2)}</mark>`;
            return {
              matched: true,
              clozeHtml: `${escapeHtml(rawEn.slice(0, start))}${innerHtml}${escapeHtml(rawEn.slice(end))}`,
              revealHtml: `${escapeHtml(rawEn.slice(0, start))}${revealInnerHtml}${escapeHtml(rawEn.slice(end))}`,
              expectedInSentence: `${p1} ... ${p2}`,
              anchorTextJoined: `${p1} ${p2}`,
              anchorWordCount: `${p1} ${p2}`.split(/\s+/).filter(Boolean).length,
              hasSplitGap: true
            };
          }
        }
      }
    } catch (_) {}

    return fallback;
  }

  function lemmatizeSingleWord(tok) {
    const low = String(tok || '').trim().toLowerCase().replace(/^[^a-z]+|[^a-z'-]+$/g, '');
    if (!low) return '';
    if (UK_US_EQUIV[low]) {
      const ukForm = low;
      if (WU_REV_IRREG_MAP[ukForm]) return WU_REV_IRREG_MAP[ukForm];
    }
    if (WU_REV_IRREG_MAP[low]) return WU_REV_IRREG_MAP[low];
    if (low.length >= 5 && low.endsWith('ied')) return low.slice(0, -3) + 'y';
    if (low.length >= 5 && low.endsWith('ies')) return low.slice(0, -3) + 'y';
    if (low.length >= 5 && low.endsWith('ing')) {
      const stem = low.slice(0, -3);
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) return stem.slice(0, -1);
      return stem;
    }
    if (low.length >= 4 && low.endsWith('ed')) {
      const stem = low.slice(0, -2);
      if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) return stem.slice(0, -1);
      return stem;
    }
    if (low.length >= 4 && low.endsWith('es') && /(?:ch|sh|x|z|s|o)es$/.test(low)) return low.slice(0, -2);
    if (low.length >= 4 && low.endsWith('s') && !low.endsWith('ss') && !low.endsWith('us') && !low.endsWith('is')) return low.slice(0, -1);
    return low;
  }

  function stripWritingPlaceholders(rawExpr) {
    const segs = extractWritingCoreSegments(rawExpr);
    if (!segs.length) return normEllipsisSpacing(rawExpr);
    const out = [];
    segs.forEach(s => {
      if (s.type === 'anchor') s.tokens.forEach(t => out.push(t.toLowerCase()));
    });
    return out.join(' ').trim();
  }

  function expandWritingCandidateBases(rawExpr) {
    const out = new Set();
    // Strip uppercase A/B placeholders BEFORE expandSlashVariants lowercases them!
    const preCleaned = String(rawExpr || '').replace(/\b[AB]\b/g, ' ... ');
    const variants = expandSlashVariants(preCleaned);
    variants.forEach(v => {
      const stripped = stripWritingPlaceholders(v);
      if (stripped) out.add(stripped);
      const plain = normEllipsisSpacing(v).replace(/\s*\.{3,}\s*/g, ' ').replace(/\s+/g, ' ').trim();
      if (plain) out.add(plain);
      if (stripped.startsWith('be ')) out.add(stripped.slice(3).trim());
      if (stripped.startsWith('a ') || stripped.startsWith('an ')) out.add(stripped.replace(/^an?\s+/, '').trim());
      if (stripped.endsWith(' to') && stripped.split(' ').length >= 3) out.add(stripped.slice(0, -3).trim());
      // Lemmatized first word (e.g. "occurred" -> "occur", "took place" -> "take place", "mitigating" -> "mitigate")
      const toks = stripped.split(' ').filter(Boolean);
      if (toks.length) {
        const l0 = lemmatizeSingleWord(toks[0]);
        if (l0 && l0 !== toks[0]) {
          out.add([l0, ...toks.slice(1)].join(' '));
          // Also handle silent-e restoration (e.g., mitigating -> mitigat -> mitigate, causing -> caus -> cause)
          if (!l0.endsWith('e')) out.add([l0 + 'e', ...toks.slice(1)].join(' '));
        }
        // UK/US equivalence on first token
        if (UK_US_EQUIV[toks[0]]) out.add([UK_US_EQUIV[toks[0]], ...toks.slice(1)].join(' '));
        if (l0 && UK_US_EQUIV[l0]) out.add([UK_US_EQUIV[l0], ...toks.slice(1)].join(' '));
        if (l0 && UK_US_EQUIV[l0 + 'e']) out.add([UK_US_EQUIV[l0 + 'e'], ...toks.slice(1)].join(' '));
      }
    });
    return Array.from(out).filter(Boolean);
  }

  let _writingSynonymIndexCache = null;
  function getWritingSynonymIndex() {
    if (_writingSynonymIndexCache !== null) return _writingSynonymIndexCache;
    const map = new Map();
    if (typeof WRITING_SYNONYM_CLUSTERS !== 'undefined' && Array.isArray(WRITING_SYNONYM_CLUSTERS)) {
      WRITING_SYNONYM_CLUSTERS.forEach((cluster, cid) => {
        if (!Array.isArray(cluster)) return;
        cluster.forEach(expr => {
          const key = String(expr || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (!key) return;
          const forms = new Set([key]);
          if (key.startsWith('be ')) forms.add(key.slice(3));
          if (key.startsWith('a ') || key.startsWith('an ')) forms.add(key.replace(/^an?\s+/, ''));
          forms.forEach(f => {
            if (!map.has(f)) map.set(f, new Set());
            map.get(f).add(cid);
          });
        });
      });
    }
    _writingSynonymIndexCache = map;
    return map;
  }
  const WRITING_SYNONYM_INDEX = {
    get: k => getWritingSynonymIndex().get(k),
    has: k => getWritingSynonymIndex().has(k),
    get size() { return getWritingSynonymIndex().size; }
  };

  let _writingSingleWordSynIndexCache = null;
  function getWritingSingleWordSynIndex() {
    if (_writingSingleWordSynIndexCache !== null) return _writingSingleWordSynIndexCache;
    const clusters = [
      ['crucial', 'vital', 'key', 'pivotal', 'critical', 'essential', 'central', 'major', 'important', 'significant', 'fundamental', 'indispensable', 'paramount'],
      ['major', 'significant', 'profound', 'substantial', 'considerable', 'dramatic', 'huge', 'enormous', 'far-reaching', 'marked', 'notable', 'tremendous', 'great'],
      ['measure', 'measures', 'step', 'steps', 'action', 'actions', 'initiative', 'initiatives', 'policy', 'policies', 'strategy', 'strategies', 'approach', 'approaches'],
      ['impact', 'effect', 'influence', 'consequence', 'repercussion', 'implication'],
      ['role', 'part'],
      ['negative', 'adverse', 'detrimental', 'harmful', 'damaging', 'deleterious', 'unfavourable', 'unfavorable'],
      ['positive', 'beneficial', 'favourable', 'favorable', 'constructive', 'advantageous'],
      ['solve', 'address', 'tackle', 'resolve', 'handle', 'combat', 'overcome'],
      ['problem', 'issue', 'challenge', 'dilemma', 'difficulty'],
      ['increase', 'rise', 'grow', 'surge', 'escalate', 'boost', 'raise', 'enhance', 'elevate', 'promote', 'foster'],
      ['decrease', 'decline', 'drop', 'fall', 'reduce', 'curb', 'curtail', 'lower', 'diminish', 'lessen', 'alleviate', 'mitigate', 'ease'],
      ['serious', 'severe', 'grave', 'acute', 'pressing', 'urgent'],
      ['rapid', 'fast', 'swift', 'steep', 'sharp', 'dramatic'],
      ['wide', 'broad', 'vast', 'extensive', 'diverse'],
      ['effective', 'efficient', 'viable', 'feasible', 'practical'],
      ['long-term', 'lasting', 'enduring', 'permanent', 'sustained', 'sustainable'],
      ['short-term', 'temporary', 'immediate', 'transient'],
      ['traditional', 'conventional', 'orthodox'],
      ['modern', 'contemporary', 'current'],
      ['financial', 'economic', 'fiscal', 'monetary'],
      ['strict', 'stringent', 'harsh', 'tough', 'rigorous'],
      ['adequate', 'sufficient', 'ample'],
      ['inadequate', 'insufficient', 'scarce', 'limited'],
      ['encourage', 'promote', 'foster', 'stimulate', 'incentivize', 'incentivise', 'motivate'],
      ['prevent', 'hinder', 'impede', 'deter', 'curb', 'inhibit', 'stop', 'avoid'],
      ['show', 'demonstrate', 'indicate', 'reveal', 'illustrate', 'highlight', 'reflect'],
      ['protect', 'preserve', 'safeguard', 'conserve'],
      ['destroy', 'damage', 'harm', 'undermine', 'erode', 'impair', 'jeopardize', 'jeopardise']
    ];
    const map = new Map();
    const addWord = (word, cid) => {
      const w = String(word || '').trim().toLowerCase();
      if (!w || w.includes(' ')) return;
      if (!map.has(w)) map.set(w, new Set());
      map.get(w).add(cid);
      const lem = lemmatizeSingleWord(w);
      if (lem && lem !== w) {
        if (!map.has(lem)) map.set(lem, new Set());
        map.get(lem).add(cid);
      }
    };
    let cid = 0;
    clusters.forEach(cl => {
      cl.forEach(w => addWord(w, cid));
      cid++;
    });
    if (typeof WRITING_SYNONYM_CLUSTERS !== 'undefined' && Array.isArray(WRITING_SYNONYM_CLUSTERS)) {
      WRITING_SYNONYM_CLUSTERS.forEach(cl => {
        if (!Array.isArray(cl)) return;
        const singles = cl.filter(e => typeof e === 'string' && !e.trim().includes(' '));
        if (singles.length >= 2) {
          singles.forEach(w => addWord(w, cid));
          cid++;
        }
      });
    }
    _writingSingleWordSynIndexCache = map;
    return map;
  }
  const WRITING_SINGLE_WORD_SYN_INDEX = {
    get: k => getWritingSingleWordSynIndex().get(k),
    has: k => getWritingSingleWordSynIndex().has(k),
    get size() { return getWritingSingleWordSynIndex().size; }
  };

  function areWritingFrameWordsSynonyms(w1, w2) {
    const a = String(w1 || '').trim().toLowerCase();
    const b = String(w2 || '').trim().toLowerCase();
    if (!a || !b || a === b) return false;
    const singleIdx = getWritingSingleWordSynIndex();
    const formsA = new Set([a, lemmatizeSingleWord(a), UK_US_EQUIV[a] || ''].filter(Boolean));
    const formsB = new Set([b, lemmatizeSingleWord(b), UK_US_EQUIV[b] || ''].filter(Boolean));
    const cidsA = new Set();
    formsA.forEach(f => {
      const s = singleIdx.get(f);
      if (s) s.forEach(id => cidsA.add(id));
    });
    if (!cidsA.size) return false;
    for (const f of formsB) {
      const s = singleIdx.get(f);
      if (s) {
        for (const id of s) {
          if (cidsA.has(id)) return true;
        }
      }
    }
    return false;
  }

  function matchSingleWordFrameSynonym(gotForms, targetForms) {
    const isArt = t => t === 'a' || t === 'an';
    for (let gi = 0; gi < gotForms.length; gi++) {
      const gToks = String(gotForms[gi] || '').split(/\s+/).filter(Boolean);
      if (gToks.length < 2) continue;
      for (let ti = 0; ti < targetForms.length; ti++) {
        const tToks = String(targetForms[ti] || '').split(/\s+/).filter(Boolean);
        if (tToks.length !== gToks.length) continue;
        let diffIdx = -1;
        let tooMany = false;
        for (let k = 0; k < gToks.length; k++) {
          if (gToks[k] === tToks[k]) continue;
          if (isArt(gToks[k]) && isArt(tToks[k])) continue;
          if (diffIdx !== -1) { tooMany = true; break; }
          diffIdx = k;
        }
        if (!tooMany && diffIdx !== -1 && areWritingFrameWordsSynonyms(gToks[diffIdx], tToks[diffIdx])) {
          return true;
        }
      }
    }
    return false;
  }

  function checkWritingCollocationAnswer(gotRaw, item, clozeInfo, allWritingItems) {
    const gotTrim = String(gotRaw || '').trim();
    const targetRaw = String((item && item.w) || '').trim();
    if (!gotTrim || !targetRaw) return { status: 'wrong', note: '' };

    const expectedInSent = (clozeInfo && clozeInfo.matched && clozeInfo.expectedInSentence)
      ? clozeInfo.expectedInSentence.trim()
      : '';
    const anchorJoined = (clozeInfo && clozeInfo.matched && clozeInfo.anchorTextJoined)
      ? clozeInfo.anchorTextJoined.trim()
      : '';

    // 1A. Exact match against in-sentence inflected form (e.g. "took place", "results in", "distinguish ... from", "distinguish from")
    if (expectedInSent) {
      const mSent = checkSpellingMatch(gotTrim, expectedInSent);
      if (mSent.ok) return { status: 'exact', note: mSent.variantNote || '' };
    }
    if (anchorJoined && anchorJoined !== expectedInSent) {
      const mAnc = checkSpellingMatch(gotTrim, anchorJoined);
      if (mAnc.ok) return { status: 'exact', note: mAnc.variantNote || '' };
    }

    // 1B. Exact match against dictionary base form or placeholder-stripped core form
    const baseMatch = checkSpellingMatch(gotTrim, targetRaw);
    const strippedTarget = stripWritingPlaceholders(targetRaw);
    const strippedMatch = strippedTarget ? checkSpellingMatch(gotTrim, strippedTarget) : { ok: false, variantNote: '' };
    // Also accept omitting trailing "to" for infinitive frames like "take measures" vs "take measures to do"
    const noTrailTo = strippedTarget.endsWith(' to') ? strippedTarget.slice(0, -3).trim() : '';
    const noTrailToMatch = (noTrailTo && noTrailTo.includes(' ')) ? checkSpellingMatch(gotTrim, noTrailTo) : { ok: false, variantNote: '' };

    if (baseMatch.ok || strippedMatch.ok || noTrailToMatch.ok) {
      const vNote = baseMatch.variantNote || strippedMatch.variantNote || noTrailToMatch.variantNote || '';
      const sentNorm = expectedInSent.toLowerCase().replace(/\s*\.{3,}\s*/g, ' ').replace(/\s+/g, ' ').trim();
      const gotNorm = gotTrim.toLowerCase().replace(/\s*\.{3,}\s*/g, ' ').replace(/\s+/g, ' ').trim();
      const sentArtNeutral = sentNorm.replace(/\ban\b/g, 'a');
      const gotArtNeutral = gotNorm.replace(/\ban\b/g, 'a');
      let tenseNote = '';
      if (sentNorm && gotNorm && sentNorm !== gotNorm && sentArtNeutral !== gotArtNeutral && !sentNorm.includes('/')) {
        tenseNote = `搭配拼写精准！提示：本句语境中需变位为「${expectedInSent}」`;
      }
      return { status: 'exact', note: [vNote, tenseNote].filter(Boolean).join(' · ') };
    }

    // 1C. Accept natural verb/plural inflection of the exact target expression (e.g. "results in" / "posed a threat" / "mitigated")
    const gotForms = expandWritingCandidateBases(gotTrim);
    const targetForms = expandWritingCandidateBases(targetRaw);
    const targetFormSet = new Set(targetForms);
    if (gotForms.some(gf => targetFormSet.has(gf))) {
      const sentNorm = expectedInSent.toLowerCase().replace(/\s*\.{3,}\s*/g, ' ').replace(/\s+/g, ' ').trim();
      const gotNorm = gotTrim.toLowerCase().replace(/\s*\.{3,}\s*/g, ' ').replace(/\s+/g, ' ').trim();
      const tenseNote = (sentNorm && gotNorm && sentNorm !== gotNorm)
        ? `搭配核对通过！提示：本句语境中标准变位为「${expectedInSent}」`
        : '';
      return { status: 'exact', note: tenseNote };
    }

    // 2A. Curated IELTS Academic Synonym Cluster check (soft prompt — NOT marked wrong!)
    const synIdx = getWritingSynonymIndex();
    const targetClusters = new Set();
    targetForms.forEach(tf => {
      const cids = synIdx.get(tf);
      if (cids) cids.forEach(c => targetClusters.add(c));
    });
    if (targetClusters.size > 0) {
      for (let i = 0; i < gotForms.length; i++) {
        const cids = synIdx.get(gotForms[i]);
        if (cids) {
          for (const cid of cids) {
            if (targetClusters.has(cid)) {
              return { status: 'synonym', synonymWord: gotTrim, note: '' };
            }
          }
        }
      }
    }

    // 2A-2. Single content-word synonym substitution inside multi-word collocation frames
    // (e.g. "play a crucial/vital/key/pivotal role in", "take measures/steps/action to", "have a major/significant/profound impact on")
    if (matchSingleWordFrameSynonym(gotForms, targetForms)) {
      return { status: 'synonym', synonymWord: gotTrim, note: '' };
    }

    // 2B. Dynamic pack-level synonym fallback (if user typed another writing pack expression sharing a specific Chinese sense)
    if (Array.isArray(allWritingItems) && allWritingItems.length && item && item.m) {
      const extractCnGlosses = rawM => {
        const clean = String(rawM || '').replace(/[a-z]+\./gi, '').replace(/[（(][^）)]*[）)]/g, '');
        return new Set(clean.split(/[;；,，、/\s]+/).map(s => s.trim()).filter(s => s.length >= 2));
      };
      const targetCn = extractCnGlosses(item.m);
      if (targetCn.size > 0) {
        const gotFormSet = new Set(gotForms);
        for (let i = 0; i < allWritingItems.length; i++) {
          const other = allWritingItems[i];
          if (!other || !other.w || other.w.toLowerCase() === targetRaw.toLowerCase()) continue;
          const otherForms = expandWritingCandidateBases(other.w);
          if (otherForms.some(of => gotFormSet.has(of))) {
            const otherCn = extractCnGlosses(other.m);
            for (const g of otherCn) {
              if (targetCn.has(g)) {
                return { status: 'synonym', synonymWord: gotTrim, note: '' };
              }
            }
          }
        }
      }
    }

    return { status: 'wrong', note: '' };
  }

  function buildWritingUsageFallback(item) {
    const wRaw = String((item && item.w) || '').trim();
    const mRaw = String((item && item.m) || '').trim();
    const tipRaw = String((item && item.tip) || '').trim();
    const kind = (item && item.k) || (wRaw.includes(' ') ? 'phrase' : 'word');
    const wLow = wRaw.toLowerCase().replace(/\s+/g, ' ');
    const groups = parseVocabMeaning(mRaw, false);
    const hasPos = p => groups.some(g => g.label === p || (g.label && g.label.split('/').includes(p)));
    const hints = getVocabUsageHints(wRaw, mRaw, tipRaw, kind);
    const isPhrase = kind === 'phrase' || wLow.includes(' ');

    let pos = 'Task 2 主体段论证句或 Task 1 数据/趋势描述句的核心实词位';
    let how = '';
    let caution = '';

    const warnHints = hints.filter(h => h.tone === 'warn').map(h => h.text);
    const accentHints = hints.filter(h => h.tone !== 'warn').map(h => h.text);

    if (isPhrase) {
      if (typeof VOCAB_FIXED_ADVERBIAL !== 'undefined' && VOCAB_FIXED_ADVERBIAL.has(wLow)) {
        pos = '句首状语（加逗号衔接上文）、句中双逗号插入，或句尾作总结限定';
        how = `独立作副词性状语修饰整句，不直接带宾语；${tipRaw ? `考场定位：${tipRaw}。` : '常用于 Task 2 段落衔接、让步转折或结论收束。'}`;
        caution = '句首使用时务必加逗号；不可用它直接充当连词用逗号硬连两个完整句子（防 Comma Splice 逗号拼接错）。';
      } else if (/\bto\s+do$/.test(wLow) || /\bsb\s+to\s+do$/.test(wLow)) {
        pos = '主句核心谓语位置（Task 2 对策建议句、因果分析句或目标阐述句）';
        how = `遵循动词不定式框架 ==${wRaw}==，\`to\` 后接动词原形；${tipRaw ? `核心提示：${tipRaw}。` : '搭配具体动作宾语可显著提升 LR 精准度。'}`;
        caution = '注意主语与谓语单复数及过去/现在时态一致；`to` 为不定式标记，后接动词原形（忌误接 `doing`）。';
      } else if (/\b(?:of|with|for|from|into|on|in|about|over|against|at|through|to)\b/.test(wLow.split(' ').slice(-1)[0] || '')) {
        pos = '句首作背景/条件/对比状语（加逗号），或句中承接核心名词短语作限定补足';
        how = `${accentHints.length ? accentHints.join('；') + '。' : `固定介词搭配 ==${wRaw}==，后接名词短语或动名词（doing）。`}${tipRaw ? ` ${tipRaw}` : ''}`;
        caution = warnHints.length
          ? warnHints.join('；') + '；切勿漏写或误换末尾固定介词。'
          : '末尾介词后严禁直接接完整句子（主+谓），若表达动作须将动词变为动名词 `doing` 或名词化短语。';
      } else {
        pos = '主体段论点句、解释展开句或例证句的核心搭配位';
        how = `${accentHints.length ? accentHints.join('；') + '。' : `以整块搭配 ==${wRaw}== 嵌入句子，避免逐字中式直译。`}${tipRaw ? ` ${tipRaw}` : ''}`;
        caution = warnHints.length
          ? warnHints.join('；')
          : '注意动词时态、主谓一致与固定冠词/介词完整性，避免生硬套用口语搭配。';
      }
    } else if (typeof VOCAB_ADV_CONNECTORS !== 'undefined' && VOCAB_ADV_CONNECTORS.has(wLow)) {
      pos = `句首（加逗号）或分号后（\`; ${wRaw},\`），用于句间逻辑衔接`;
      how = `逻辑副词 ==${wRaw}== 用于明确两句间的转折、递进或因果关系，提升 CC（连贯与衔接）得分。`;
      caution = '严禁只用逗号把两句拼在一起（忌 ~~S+V, ' + wRaw + ', S+V~~），须用句号或分号断开！';
    } else if (typeof VOCAB_PREP_CONNECTORS !== 'undefined' && VOCAB_PREP_CONNECTORS.has(wLow)) {
      pos = '句首状语（加逗号）或句中修饰语，引出让步、对比或途径';
      how = `学术介词 ==${wRaw}== 后直接接名词短语或动名词 \`doing\`，可把冗长从句压缩为紧凑高分句。`;
      caution = `==${wRaw}== 是介词而非连词，后面绝不可直接接完整句子（主+谓）！`;
    } else if (typeof VOCAB_CONJ_CONNECTORS !== 'undefined' && VOCAB_CONJ_CONNECTORS.has(wLow)) {
      pos = '句首引导状语从句（主从句间加逗号）或句中连接主从复合句';
      how = `从属连词 ==${wRaw}== 后接完整主谓从句，是 Task 2 让步反驳与复杂句（GRA 7.5+）的核心骨架。`;
      caution = '不要在主句中重复加 `but / so`（英文中 `although/while` 与 `but` 绝不同时出现）。';
    } else if (hasPos('vt.') || hasPos('vi.') || hasPos('v.')) {
      const onlyVi = hasPos('vi.') && !hasPos('vt.');
      pos = onlyVi
        ? '句中谓语位（常用于 Task 1 数据趋势描述或 Task 2 现象演化句）'
        : '句中核心谓语位（主动态强调施动者，或被动态 `be + p.p.` 把核心话题提前作主语）';
      how = `${accentHints.length ? accentHints.join('；') + '。' : `高分学术动词 ==${wRaw}==，注意搭配精准宾语或副词修饰。`}${tipRaw ? ` ${tipRaw}` : ''}`;
      caution = warnHints.length
        ? warnHints.join('；')
        : (onlyVi
          ? '不及物动词不可直接带宾语，严禁直接变被动语态；接对象时须补固定介词。'
          : '留意主谓单复数与时态，避免与中文习惯直译出不地道动宾搭配。');
    } else if (hasPos('n.')) {
      const cnt = getNounCountability(wRaw, mRaw, tipRaw);
      pos = '作主语（名词化高级主语）、动词宾语或介词宾语（Task 1/2 话题核心名词）';
      how = `${cnt ? cnt.note + '；' : ''}常与精准形容词或学术动词构成动宾/偏正搭配（避免单独裸用）。${tipRaw ? ` ${tipRaw}` : ''}`;
      caution = (cnt && cnt.code === 'U')
        ? `==${wRaw}== 为不可数名词 [U]：严禁加不定冠词 \`a/an\` 或复数 \`-s\`，作主语时谓语用单数！`
        : (cnt && cnt.code === 'C')
          ? `==${wRaw}== 为可数名词 [C]：单数绝不裸奔，须加限定词（\`a/the/this\`）或用复数形式${cnt.plural ? `（不规则复数：==${cnt.plural}==）` : ''}。`
          : '写作中注意核查单复数与冠词搭配，泛指可数概念优先用复数。';
    } else if (hasPos('adj.')) {
      pos = '名词前作前置定语（`adj. + n.`）或系动词后作表语（`be / become / remain + adj.`）';
      how = `精准学术形容词 ==${wRaw}== 可替代平淡的 \`good / bad / big / important\`，直接拉高 LR 词汇精准度。${tipRaw ? ` ${tipRaw}` : ''}`;
      caution = '注意与被修饰名词的语义契合度（忌生硬堆砌高难形容词），比较级/副词派生注意拼写。';
    } else if (hasPos('adv.')) {
      pos = '修饰动词/形容词（如 `significantly increase`），或置于句首加逗号修饰整句语气';
      how = `学术副词 ==${wRaw}== 常用于精准限定程度、频率或趋势（Task 1 变化幅度、Task 2 严谨论证）。${tipRaw ? ` ${tipRaw}` : ''}`;
      caution = '雅思学术写作避免过度绝对化（如滥用 `absolutely / totally`），选用恰当程度副词更显客观严谨。';
    } else {
      how = tipRaw || `将 ==${wRaw}== 自然融入 Task 1/2 正式学术书面句中，注意与上下文语域一致。`;
      caution = warnHints.length ? warnHints.join('；') : '保持正式书面语域，避免缩略词与口语化表达。';
    }

    return { pos, how, caution, examples: [], isAuto: true };
  }

  function renderWritingUsagePanel(item, opts) {
    if (!item || !item.w) return '';
    const options = opts || {};
    const rawUsage = (item.usage && typeof item.usage === 'object') ? item.usage : null;
    const u = rawUsage || buildWritingUsageFallback(item);
    const isAuto = !rawUsage;
    const examples = Array.isArray(u.examples) ? u.examples.filter(ex => ex && ex.en && ex.cn) : [];
    const canSpeak = supportsTTS || typeof speakText === 'function' || typeof speakWord === 'function';
    const isTabbed = Boolean(options.tabbedExamples && examples.length > 1);
    const activeExIdx = Math.max(0, Math.min(Math.max(0, examples.length - 1), Number(options.activeExIdx) || 0));

    const examplesBlockHtml = examples.length ? (isTabbed ? `
      <div class="wu-examples is-tabbed">
        <div class="wu-ex-tabbar" role="tablist">
          <span class="wu-ex-kicker" style="margin-right:auto;">✍️ 高分例句</span>
          ${examples.map((ex, i) => `
            <button type="button" class="wu-ex-tab ${i === activeExIdx ? 'active' : ''}" data-wu-ex-tab="${i}" title="${escapeHtml(ex.tag || `例句 ${i + 1}`)}">例句 ${i + 1}</button>
          `).join('')}
        </div>
        ${examples.map((ex, i) => `
          <div class="wu-ex-item wu-ex-pane ${i === activeExIdx ? 'is-active' : ''}" data-wu-ex-pane="${i}">
            <div class="wu-ex-head">
              <span class="wu-ex-num">${i + 1}</span>
              ${ex.tag ? `<span class="wu-ex-tag">${escapeHtml(ex.tag)}</span>` : ''}
              ${canSpeak ? `<button type="button" class="tts-btn wu-ex-tts" data-speak-sentence="${escapeHtml(ex.en)}" title="朗读整句学术例句">🔊 朗读</button>` : ''}
            </div>
            <div class="wu-ex-en">${highlightWritingPhraseInExample(ex.en, item.w)}</div>
            <div class="wu-ex-cn">${escapeHtml(ex.cn)}</div>
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="wu-examples">
        <div class="wu-ex-kicker">✍️ 不同用法与句位高分例句（纯正式学术书面语）</div>
        ${examples.map((ex, i) => `
          <div class="wu-ex-item">
            <div class="wu-ex-head">
              <span class="wu-ex-num">${i + 1}</span>
              ${ex.tag ? `<span class="wu-ex-tag">${escapeHtml(ex.tag)}</span>` : ''}
              ${canSpeak ? `<button type="button" class="tts-btn wu-ex-tts" data-speak-sentence="${escapeHtml(ex.en)}" title="朗读整句学术例句">🔊 朗读例句</button>` : ''}
            </div>
            <div class="wu-ex-en">${highlightWritingPhraseInExample(ex.en, item.w)}</div>
            <div class="wu-ex-cn">${escapeHtml(ex.cn)}</div>
          </div>
        `).join('')}
      </div>
    `) : '';

    return `
      <div class="wu-panel ${options.compact ? 'is-compact' : ''} ${isTabbed ? 'is-tabbed' : ''}">
        <div class="wu-panel-head">
          <span class="wu-panel-title">🧭 实战用法卡 · 位置 / 用法 / 避坑${examples.length ? ` · ${examples.length} 例句` : ''}</span>
          <span class="wu-badge ${isAuto ? 'is-auto' : 'is-curated'}">${isAuto ? '结构推导' : 'Band 8.0+ 精编'}</span>
        </div>
        <div class="wu-meta-grid">
          ${u.pos ? `
            <div class="wu-meta-item">
              <span class="wu-meta-label">📍 常见位置</span>
              <div class="wu-meta-val">${formatRich(u.pos)}</div>
            </div>
          ` : ''}
          ${u.how ? `
            <div class="wu-meta-item">
              <span class="wu-meta-label">🔧 如何使用</span>
              <div class="wu-meta-val">${formatRich(u.how)}</div>
            </div>
          ` : ''}
          ${u.caution ? `
            <div class="wu-meta-item is-caution">
              <span class="wu-meta-label">⚠️ 注意事项</span>
              <div class="wu-meta-val">${formatRich(u.caution)}</div>
            </div>
          ` : ''}
        </div>
        ${examplesBlockHtml}
      </div>
    `;
  }

  function cleanVocabSenseText(seg, compactMode) {
    let s = String(seg || '').trim();
    if (!s) return '';
    if (compactMode) {
      // Strip verbose explanatory parenthetical notes containing meta hints or English examples
      // so 4-choice options stay uniform, scannable, and never leak English answers.
      s = s.replace(/[（(][^）)]*(?:高频|同义替换|例[:：]|常复数|常考|写作|阅读|听力|口语|专词|替代|[A-Za-z]{4,})[^）)]*[）)]/g, '').trim();
    }
    // Tidy cramped dictionary commas/spaces between Chinese meanings
    s = s.replace(/\s*[,，]\s*/g, '、');
    s = s.replace(/\s{2,}/g, ' ').replace(/^[、；;，,\s]+|[、；;，,\s]+$/g, '').trim();
    return s;
  }

  function parseVocabMeaning(raw, compactMode) {
    const src = String(raw == null ? '' : raw).trim();
    if (!src) return [];
    const parts = src.split(/[;；]+/).map(p => p.trim()).filter(Boolean);
    const groups = [];
    const groupByLabel = new Map();
    let lastPos = { label: '', cls: '', title: '' };

    parts.forEach(part => {
      let rest = part;
      let pos = lastPos;
      const m = part.match(VOCAB_POS_RE);
      if (m) {
        pos = normalizeVocabPosTag(m[0]);
        lastPos = pos;
        rest = part.slice(m[0].length).trim();
      }
      const cleaned = cleanVocabSenseText(rest, compactMode);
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
    if (!groups.length && src) {
      const fallback = cleanVocabSenseText(src.replace(VOCAB_POS_RE, ''), compactMode) || src;
      groups.push({ label: '', cls: '', title: '', senses: [fallback] });
    }
    return groups;
  }

  function formatVocabMeaning(raw, mode, opts) {
    const isMcq = mode === 'mcq';
    const isInline = mode === 'inline';
    const groups = parseVocabMeaning(raw, isMcq);
    if (!groups.length) return escapeHtml(String(raw || ''));

    const meta = (opts && typeof opts === 'object') ? opts : null;
    const optWord = meta ? (meta.w || meta.word || '') : '';
    const showCnt = Boolean(meta && meta.showCountability !== false && optWord && !isMcq);
    const nounCnt = showCnt ? getNounCountability(optWord, raw, meta.tip) : null;

    if (isMcq) {
      const visibleGroups = groups.slice(0, 2);
      const hasMoreGroups = groups.length > 2;
      const rows = visibleGroups.map((g, gi) => {
        const maxSenses = visibleGroups.length === 1 ? 3 : 2;
        let joined = g.senses.slice(0, maxSenses).join('；');
        const truncated = g.senses.length > maxSenses || (gi === visibleGroups.length - 1 && hasMoreGroups);
        if (joined.length > 34) {
          joined = joined.slice(0, 33).replace(/[、；，\s]+$/, '') + '…';
        } else if (truncated) {
          joined += '…';
        }
        return `<span class="vm-row">${g.label ? `<span class="vm-pos ${g.cls}"${g.title ? ` title="${escapeHtml(g.title)}"` : ''}>${escapeHtml(g.label)}</span>` : ''}<span class="vm-def">${escapeHtml(joined)}</span></span>`;
      }).join('');
      return `<span class="vm-list vm-mcq">${rows}</span>`;
    }

    const rows = groups.map(g => {
      const isNounRow = g.label === 'n.' || (g.label && g.label.split('/').includes('n.'));
      const cntBadgeHtml = (isNounRow && nounCnt)
        ? `<span class="vm-cnt ${nounCnt.cls}" title="${escapeHtml(nounCnt.note)}">${escapeHtml(nounCnt.short)}</span>${nounCnt.plural ? `<span class="vm-pl-note">复数 ${escapeHtml(nounCnt.plural)}</span>` : ''}`
        : '';
      const defHtml = g.senses.map(s => escapeHtml(s)).join('<span class="vm-sep">；</span>');
      return `<span class="vm-row">${g.label ? `<span class="vm-pos ${g.cls}"${g.title ? ` title="${escapeHtml(g.title)}"` : ''}>${escapeHtml(g.label)}</span>` : ''}${cntBadgeHtml}<span class="vm-def">${defHtml}</span></span>`;
    }).join('');
    return `<span class="vm-list ${isInline ? 'vm-inline' : 'vm-full'}">${rows}</span>`;
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function formatTimer(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function countWords(str) {
    const clean = String(str || '').trim();
    if (!clean) return 0;
    return clean.split(/\s+/).filter(Boolean).length;
  }

  function parseWordLimit(text) {
    const s = String(text || '').toUpperCase();
    if (!s) return null;
    const allowNum = /AND\/OR\s+A\s+NUMBER|A\s+NUMBER/.test(s);
    if (/NO\s+MORE\s+THAN\s+(THREE|3)\s+WORDS/.test(s)) {
      return { maxWords: 3, allowNumber: allowNum, label: allowNum ? 'NO MORE THAN THREE WORDS AND/OR A NUMBER' : 'NO MORE THAN THREE WORDS' };
    }
    if (/NO\s+MORE\s+THAN\s+(TWO|2)\s+WORDS/.test(s)) {
      return { maxWords: 2, allowNumber: allowNum, label: allowNum ? 'NO MORE THAN TWO WORDS AND/OR A NUMBER' : 'NO MORE THAN TWO WORDS' };
    }
    if (/ONE\s+WORD\s+AND\/OR\s+A\s+NUMBER/.test(s)) {
      return { maxWords: 1, allowNumber: true, label: 'ONE WORD AND/OR A NUMBER' };
    }
    if (/ONE\s+WORD(\s+ONLY)?|NO\s+MORE\s+THAN\s+(ONE|1)\s+WORD/.test(s)) {
      return { maxWords: 1, allowNumber: allowNum, label: allowNum ? 'ONE WORD AND/OR A NUMBER' : 'ONE WORD ONLY' };
    }
    return null;
  }

  // Interpolate ___ blanks cleanly before TTS playback (never read underscores aloud)
  function interpolateListeningSentence(sentence, blanks) {
    let idx = 0;
    const arr = Array.isArray(blanks) ? blanks : [];
    return String(sentence || '').replace(/___/g, () => {
      const rep = arr[idx] !== undefined ? String(arr[idx]).trim() : '';
      idx++;
      return rep || ' ';
    }).replace(/\s+/g, ' ').trim();
  }

  // Synthesize rawPassage cleanly for notes missing rawPassage (e.g. R-006 / R-011)
  function synthesizeRawPassage(ra) {
    if (!ra || typeof ra !== 'object') return '';
    if (typeof ra.rawPassage === 'string' && ra.rawPassage.trim()) return ra.rawPassage.trim();
    if (Array.isArray(ra.paragraphSentences) && ra.paragraphSentences.length) {
      return ra.paragraphSentences.map(ps => String(ps.text || '').trim()).filter(Boolean).join(' ');
    }
    if (Array.isArray(ra.passageSegments) && ra.passageSegments.length) {
      return ra.passageSegments.map(seg => String(seg.text || '')).join('').replace(/\s+/g, ' ').trim();
    }
    return '';
  }

  // Filter out non-exam S*Drill or kind:"drill" subQuestions
  function isDrillSubQuestion(sq) {
    if (!sq || typeof sq !== 'object') return true;
    if (String(sq.kind || '').toLowerCase() === 'drill') return true;
    if (/drill/i.test(String(sq.id || ''))) return true;
    if (/长难句|补讲|精读|背景句/i.test(String(sq.label || ''))) return true;
    const hasAns = typeof sq.answer === 'string' && sq.answer.trim().length > 0;
    const hasOpts = Array.isArray(sq.options) && sq.options.length > 0;
    if (!hasAns && !hasOpts) return true;
    return false;
  }

  function sanitizeQuestionLabel(label, idx, answer) {
    const raw = String(label || '').trim();
    if (!raw || /答案|answer/i.test(raw)) return `Question ${idx + 1}`;
    let cleaned = raw.replace(/[（(][^）)]*核心句[^）)]*[）)]/g, '').trim();
    const ans = String(answer || '').trim();
    if (ans && ans.length >= 2) {
      const escAns = ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      cleaned = cleaned.replace(new RegExp(`[（(][^）)]*${escAns}[^）)]*[）)]`, 'ig'), '').trim();
    }
    return cleaned || `Question ${idx + 1}`;
  }

  // Shared persistent Web Audio API AudioContext (synchronous iOS Safari gesture unlock; zero leak)
  let _sharedAudioCtx = null;

  function getSharedAudioContext() {
    try {
      const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
        (typeof AudioContext !== 'undefined' ? AudioContext : null);
      if (!AudioCtx) return null;
      if (!_sharedAudioCtx || _sharedAudioCtx.state === 'closed') {
        _sharedAudioCtx = new AudioCtx();
      }
      return _sharedAudioCtx;
    } catch (e) {
      return null;
    }
  }

  function unlockSharedAudioContext() {
    const ctx = getSharedAudioContext();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) {}
    return ctx;
  }

  // Zero-external-asset Web Audio API chime for Speaking 1:00 -> 2:00 & Exam Finish
  function playExamChime(kind) {
    try {
      const effVol = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1.0;
      if (effVol <= 0) return;
      const ctx = unlockSharedAudioContext();
      if (!ctx) return;
      const scheduleNotes = () => {
        try {
          const now = ctx.currentTime;
          const peak = Math.max(0.0002, 0.11 * effVol);
          const notes = kind === 'done' ? [523.25, 659.25, 783.99] : [587.33, 880];
          notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + i * 0.14);
            gain.gain.setValueAtTime(0.0001, now + i * 0.14);
            gain.gain.exponentialRampToValueAtTime(peak, now + i * 0.14 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.34);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + i * 0.14);
            osc.stop(now + i * 0.14 + 0.36);
          });
        } catch (_e) {}
      };
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const rp = ctx.resume();
        if (rp && typeof rp.then === 'function') {
          rp.then(scheduleNotes).catch(() => {});
          return;
        }
      }
      scheduleNotes();
    } catch (e) {}
  }

  function buildCharDiffHtml(gotRaw, expectedRaw) {
    const a = String(gotRaw || '').trim().toLowerCase();
    const b = String(expectedRaw || '').trim().toLowerCase();
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    const ops = [];
    let i = m, j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
        ops.push({ type: 'ok', ch: b[j - 1] });
        i--; j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        ops.push({ type: 'miss', ch: b[j - 1] });
        j--;
      } else {
        ops.push({ type: 'err', ch: a[i - 1] });
        i--;
      }
    }
    ops.reverse();
    return ops.map(op => {
      const ch = escapeHtml(op.ch === ' ' ? '␣' : op.ch);
      if (op.type === 'ok') return `<span class="diff-ok">${ch}</span>`;
      if (op.type === 'err') return `<span class="diff-err" title="多余或拼错">${ch}</span>`;
      return `<span class="diff-miss" title="漏写字母">${ch}</span>`;
    }).join('');
  }

  function buildWordDiffHtml(gotRaw, expectedRaw) {
    const gWords = String(gotRaw || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const eWords = String(expectedRaw || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const maxLen = Math.max(gWords.length, eWords.length);
    const parts = [];
    for (let i = 0; i < maxLen; i++) {
      const gw = gWords[i];
      const ew = eWords[i];
      if (gw === ew) {
        parts.push(`<span class="diff-ok">${escapeHtml(ew)}</span>`);
      } else if (gw && ew) {
        parts.push(`<span title="期望：${escapeHtml(ew)}">${buildCharDiffHtml(gw, ew)}</span>`);
      } else if (ew) {
        parts.push(`<span class="diff-miss" title="漏词">${escapeHtml(ew)}</span>`);
      } else {
        parts.push(`<span class="diff-err" title="多余词">${escapeHtml(gw)}</span>`);
      }
    }
    return parts.join(' ');
  }

  function buildSentenceDiffHtml(oldText, newText) {
    const a = String(oldText || '').trim().split(/\s+/).filter(Boolean);
    const b = String(newText || '').trim().split(/\s+/).filter(Boolean);
    if (!a.length) return escapeHtml(newText || '');
    if (!b.length) return `<span class="diff-word-del">${escapeHtml(oldText || '')}</span>`;
    const m = Math.min(a.length, 320);
    const n = Math.min(b.length, 320);
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1].toLowerCase() === b[j - 1].toLowerCase()
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
    const out = [];
    let i = m, j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1].toLowerCase() === b[j - 1].toLowerCase()) {
        out.push(escapeHtml(b[j - 1]));
        i--; j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        out.push(`<span class="diff-word-add">${escapeHtml(b[j - 1])}</span>`);
        j--;
      } else {
        out.push(`<span class="diff-word-del">${escapeHtml(a[i - 1])}</span>`);
        i--;
      }
    }
    out.reverse();
    if (b.length > n) out.push(escapeHtml(b.slice(n).join(' ')));
    return out.join(' ');
  }

  function normSpellBase(str) {
    return String(str || '')
      .replace(/\u2026/g, '...')
      .replace(/[\u2018\u2019]/g, "'")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  function normEllipsisSpacing(str) {
    return normSpellBase(str)
      .replace(/\s*\.{3,}\s*/g, ' ... ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function expandSlashVariants(expr) {
    const base = normEllipsisSpacing(expr);
    if (!base) return [];
    const results = new Set([base]);
    // 1. Split full-phrase alternatives on spaced slash ("a / b", "theatre / theater")
    const phraseAlts = base.split(/\s+\/\s+/).map(s => s.trim()).filter(Boolean);
    phraseAlts.forEach(phrase => {
      // 2. Token-level slash expansion ("compete with/against" -> ["compete with", "compete against"])
      const tokens = phrase.split(/\s+/).filter(Boolean);
      let acc = [[]];
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (tok.includes('/') && tok.length > 1) {
          const opts = tok.split('/').map(x => x.trim()).filter(Boolean);
          if (opts.length > 1) {
            const nextAcc = [];
            for (let ai = 0; ai < acc.length && nextAcc.length < 32; ai++) {
              for (let oi = 0; oi < opts.length && nextAcc.length < 32; oi++) {
                nextAcc.push([...acc[ai], opts[oi]]);
              }
            }
            acc = nextAcc;
            continue;
          }
        }
        acc.forEach(seq => seq.push(tok));
      }
      acc.forEach(seq => {
        const joined = seq.join(' ').trim();
        if (joined) results.add(joined);
      });
    });
    return Array.from(results);
  }

  function isTemplateSlotToken(tok) {
    return tok === '...' || tok === 'sb' || tok === 'sb.' || tok === 'sth' || tok === 'sth.';
  }

  function slotTokenAccepts(expTok, gotTok) {
    if (expTok === '...') {
      return ['...', 'sb', 'sb.', 'sth', 'sth.', 'somebody', 'someone', 'something'].includes(gotTok);
    }
    if (expTok === 'sb' || expTok === 'sb.') {
      return ['sb', 'sb.', 'somebody', 'someone', '...'].includes(gotTok);
    }
    if (expTok === 'sth' || expTok === 'sth.') {
      return ['sth', 'sth.', 'something', '...'].includes(gotTok);
    }
    return false;
  }

  function singleWordMatches(expTok, gotTok) {
    if (expTok === gotTok) return { ok: true, ukUs: false };
    if (UK_US_EQUIV[expTok] && UK_US_EQUIV[expTok] === gotTok) return { ok: true, ukUs: true };
    if (typeof wfGetSpellingVariants === 'function') {
      const variants = wfGetSpellingVariants(expTok);
      if (Array.isArray(variants) && variants.includes(gotTok)) return { ok: true, ukUs: true };
    }
    if ((expTok === "sb's" || expTok === "sb.'s") && ["sb's", "sb.'s", "somebody's", "someone's", "one's"].includes(gotTok)) {
      return { ok: true, ukUs: false };
    }
    return { ok: false, ukUs: false };
  }
  if (typeof window !== 'undefined') window.singleWordMatches = singleWordMatches;

  function matchTokenSequenceWithSlots(gotTokens, expTokens) {
    const hasSlot = expTokens.some(isTemplateSlotToken);
    const hasLexical = expTokens.some(t => !isTemplateSlotToken(t));
    if (!hasSlot || !hasLexical) {
      if (gotTokens.length !== expTokens.length) return null;
      let usedUkUs = false;
      for (let i = 0; i < expTokens.length; i++) {
        const m = singleWordMatches(expTokens[i], gotTokens[i]);
        if (!m.ok) return null;
        if (m.ukUs) usedUkUs = true;
      }
      return { ok: true, ukUs: usedUkUs };
    }

    function dfs(gi, ei, usedUkUs) {
      if (ei === expTokens.length) {
        return gi === gotTokens.length ? { ok: true, ukUs: usedUkUs } : null;
      }
      const et = expTokens[ei];
      if (isTemplateSlotToken(et)) {
        if (gi < gotTokens.length && slotTokenAccepts(et, gotTokens[gi])) {
          const r1 = dfs(gi + 1, ei + 1, usedUkUs);
          if (r1) return r1;
        }
        return dfs(gi, ei + 1, usedUkUs);
      }
      if (gi >= gotTokens.length) return null;
      const m = singleWordMatches(et, gotTokens[gi]);
      if (!m.ok) return null;
      return dfs(gi + 1, ei + 1, usedUkUs || m.ukUs);
    }
    return dfs(0, 0, false);
  }

  function checkSpellingMatch(gotRaw, expectedRaw) {
    const g = normEllipsisSpacing(gotRaw);
    const e = normEllipsisSpacing(expectedRaw);
    if (!g || !e) return { ok: false, variantNote: '' };
    if (g === e) return { ok: true, variantNote: '' };

    const gTokens = g.split(' ').filter(Boolean);
    const variants = expandSlashVariants(expectedRaw);
    let ukUsMatched = false;

    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      if (g === v) return { ok: true, variantNote: '' };
      const vTokens = v.split(' ').filter(Boolean);
      const res = matchTokenSequenceWithSlots(gTokens, vTokens);
      if (res && res.ok) {
        if (!res.ukUs) return { ok: true, variantNote: '' };
        ukUsMatched = true;
      }
    }

    if (ukUsMatched) {
      return { ok: true, variantNote: `美式/变体拼写同样判对（雅思听力英式标准：${expectedRaw}）` };
    }
    return { ok: false, variantNote: '' };
  }

  function formatPhraseForTts(text) {
    let s = stripRich(String(text || ''));
    if (!s) return '';
    s = s
      .replace(/\/[^/\n]*[\u0250-\u02af\u02c8\u02cc\u02d0\u03b8\u00f0\u00e6\u014b\u0283\u0292][^/\n]*\//g, ' ')
      .replace(/\[[^\]\n]*[\u0250-\u02af\u02c8\u02cc\u02d0\u03b8\u00f0\u00e6\u014b\u0283\u0292][^\]\n]*\]/g, ' ')
      .replace(/[\u203f\u0361\u02c8\u02cc\u00b7\u2022\u2192\u21c4\u2197\u2198\u2016|]/g, ' ')
      .replace(/[(\uFF08][^)\uFF09]*[\u4e00-\u9fff][^)\uFF09]*[)\uFF09]/g, ' ');
    if (/[A-Za-z0-9]/.test(s)) {
      s = s.replace(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+/g, ' ');
    }
    return s
      .replace(/\(\s*(?:UK|US|BrE|AmE|AU|pl\.?|sing\.?|n\.?|v\.?|vt\.?|vi\.?|adj\.?|adv\.?|prep\.?|conj\.?|pron\.?|phr\.?|phrv\.?|idiom|C|U|formal|informal|spoken|written|literal|figurative|esp\.?)(?:[\s/,;·&-]+(?:UK|US|BrE|AmE|AU|pl\.?|sing\.?|n\.?|v\.?|vt\.?|vi\.?|adj\.?|adv\.?|prep\.?|conj\.?|pron\.?|phr\.?|phrv\.?|idiom|C|U|formal|informal|spoken|written|literal|figurative|esp\.?))*\s*\)/gi, ' ')
      .replace(/([A-Za-z]+)\(\s*(?:s|es|ed|d|ing|n|ly)\s*\)/gi, '$1')
      .replace(/[()[\]]/g, ' ')
      // V26.6 natural single-branch spoken resolution for dictionary ellipsis & multi-word slash idioms
      .replace(/\bas\s+far\s+as\s*(?:\u2026|\.{2,})\s*is\s+concerned\b/gi, 'as far as I am concerned')
      .replace(/\btake\s*(?:\u2026|\.{2,})\s*for\s+granted\b/gi, 'take it for granted')
      .replace(/\bhave\s*(?:\u2026|\.{2,})\s*in\s+mind\b/gi, 'have something in mind')
      .replace(/\b(?:sth\.?|something)\s*\/\s*doing\s+(?:sth\.?|something)\b/gi, 'doing something')
      .replace(/\bdoing\s+(?:sth\.?|something)\s*\/\s*(?:sth\.?|something)\b/gi, 'doing something')
      .replace(/\bbe\s*\/\s*have\s+to\s+do\s+with\b/gi, 'have to do with')
      .replace(/\binto\s*\/\s*out\s+of\b/gi, 'into')
      .replace(/\bout\s+of\s*\/\s*into\b/gi, 'out of')
      .replace(/\bin\s*\/\s*out\s+of\b/gi, 'in')
      .replace(/\u2026/g, ' ')
      .replace(/\.{2,}/g, ' ')
      .replace(/[~～]+/g, ' ')
      .replace(/_{2,}/g, ' ')
      .replace(/\bsb\.?['’]s\b/gi, "somebody's")
      .replace(/\bsth\.?['’]s\b/gi, "something's")
      .replace(/\bsb\.?(?=\s|$|[,.;:!?/)-])/gi, 'somebody')
      .replace(/\bsth\.?(?=\s|$|[,.;:!?/)-])/gi, 'something')
      // Sentence-boundary slash (e.g. "Dr. Smith wakes up. / He enjoys 24/7 sports.") -> single space
      .replace(/([.!?])\s*\/\s*/g, '$1 ')
      // Unspaced inline lexical alternatives (e.g. "a man/woman of his/her word", "arrive at/in", "sth/sb") -> ONE natural first branch
      .replace(/([A-Za-z][A-Za-z'’-]*)(?:\/[A-Za-z][A-Za-z'’-]*)+/g, '$1')
      // Remaining standalone slashes (keep numeric ratios like 24/7 intact)
      .replace(/\s*\/\s*/g, (m, off, str) => {
        const prev = off > 0 ? str[off - 1] : '';
        const next = str[off + m.length] || '';
        if (/\d/.test(prev) && /\d/.test(next)) return '/';
        return ', ';
      })
      .replace(/([,;:.!?])\s*,+\s*/g, '$1 ')
      .replace(/\s+([,;:.!?])/g, '$1')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,;]+|[\s,;]+$/g, '')
      .trim();
  }

  function makeClozeHint(phrase) {
    const cleaned = String(phrase || '')
      .replace(/\u2026/g, ' ')
      .replace(/\.{2,}/g, ' ')
      .trim();
    if (!cleaned) return '';
    const maskSingle = tok => {
      const low = tok.toLowerCase();
      if (low === 'sb' || low === 'sb.') return '(somebody)';
      if (low === 'sth' || low === 'sth.') return '(something)';
      if (low === "sb's" || low === "sb.'s") return "(somebody's)";
      if (tok.length <= 2) return tok[0] + '_'.repeat(Math.max(0, tok.length - 1));
      return tok[0] + '_'.repeat(tok.length - 1);
    };
    return cleaned.split(/\s+/).filter(Boolean).map(tok => {
      if (tok.includes('/') && tok.length > 1) {
        return tok.split('/').map(part => part ? maskSingle(part) : '').join('/');
      }
      return maskSingle(tok);
    }).join('  ');
  }

  // =========================================================================
  // Restore Lean 4-Tab Navigation & UI Preferences from uiMemory
  // =========================================================================
  const bootMerged = getMergedData();
  const savedUi = bootMerged.uiMemory || {};
  const VIEW_SNAP_KEY = STORAGE_KEY + ':viewSnap';
  let suppressViewSnapOnUnload = false;
  function loadViewSnapshot() {
    try {
      const raw = localStorage.getItem(VIEW_SNAP_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (e) {
      return null;
    }
  }
  const bootViewSnap = loadViewSnapshot();
  const urlParams = new URLSearchParams(window.location.search);
  const validTabs = ['focus', 'mock', 'listening', 'reading', 'writing', 'speaking'];
  const validViews = ['notes', 'kb', 'packs', 'train'];

  function normalizeView(v) {
    const low = String(v || '').toLowerCase();
    if (validViews.includes(low)) return low;
    // Map legacy ?view=all or ?view=history gracefully to default 'notes'
    return 'notes';
  }

  const paramTab = (urlParams.get('tab') || '').toLowerCase();
  const paramView = (urlParams.get('view') || '').toLowerCase();

  const defaultLandingMod = (bootMerged.notes && bootMerged.notes.length > 0) ? 'writing' : 'focus';
  const snapMod = bootViewSnap && validTabs.includes(bootViewSnap.mod) ? bootViewSnap.mod : null;
  const snapView = bootViewSnap && bootViewSnap.view ? normalizeView(bootViewSnap.view) : null;
  let currentModule = validTabs.includes(paramTab)
    ? paramTab
    : (snapMod || (validTabs.includes(savedUi.lastModule) ? savedUi.lastModule : defaultLandingMod));
  let currentView = paramView
    ? normalizeView(paramView)
    : (snapView || normalizeView(savedUi.lastView || 'notes'));
  let quizMode = Boolean(savedUi.quizMode);
  let expandAllReviews = Boolean(savedUi.expandAllReviews);
  let compactMode = Boolean(savedUi.compactMode);
  let revealedInQuiz = new Set();
  let expandedCompactIds = new Set();
  let heatmapRangeDays = 28;

  // Per-module Pack Explorer UI state (restored from uiMemory.partLastStudied)
  const PART_PAGE_SIZE = 24;
  const savedParts = (savedUi.partLastStudied && typeof savedUi.partLastStudied === 'object') ? savedUi.partLastStudied : {};
  const packUiState = {
    listening: { tier: (savedParts.listening && savedParts.listening.tier) || 'all', partId: (savedParts.listening && savedParts.listening.partId) || null, partPage: Number(savedParts.listening && savedParts.listening.partPage) || 0, query: '', hideMeaning: false },
    reading: { tier: (savedParts.reading && savedParts.reading.tier) || 'all', partId: (savedParts.reading && savedParts.reading.partId) || null, partPage: Number(savedParts.reading && savedParts.reading.partPage) || 0, query: '', hideMeaning: false },
    writing: { tier: (savedParts.writing && savedParts.writing.tier) || 'all', partId: (savedParts.writing && savedParts.writing.partId) || null, partPage: Number(savedParts.writing && savedParts.writing.partPage) || 0, query: '', hideMeaning: false },
    speaking: { tier: (savedParts.speaking && savedParts.speaking.tier) || 'all', partId: (savedParts.speaking && savedParts.speaking.partId) || null, partPage: Number(savedParts.speaking && savedParts.speaking.partPage) || 0, query: '', hideMeaning: false }
  };

  // =========================================================================
  // Dual-Layer Offline UK/US/AU Audio Engine (Local Folder MP3 > Local Offline TTS)
  // =========================================================================
  const supportsTTS = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const VALID_ACCENTS = ['en-GB', 'en-US', 'en-AU'];
  let currentTtsAccent = VALID_ACCENTS.includes(savedUi.ttsAccent) ? savedUi.ttsAccent : 'en-GB';
  let currentTtsVoiceURI = typeof savedUi.ttsVoiceURI === 'string' ? savedUi.ttsVoiceURI : '';
  let masterVolume = (typeof savedUi.masterVolume === 'number' && isFinite(savedUi.masterVolume))
    ? Math.max(0, Math.min(1, Number(savedUi.masterVolume)))
    : 1.0;
  let masterMuted = Boolean(savedUi.masterMuted);
  let masterVolAnchorEl = null;

  const localAudioStore = {
    byAccent: { 'en-GB': new Map(), 'en-US': new Map(), 'en-AU': new Map(), any: new Map() },
    counts: { 'en-GB': 0, 'en-US': 0, 'en-AU': 0, any: 0 },
    totalFiles: 0,
    folderName: '',
    activeAudioEl: null,
    activeObjectUrl: null
  };

  function normalizeAudioKey(str) {
    return stripRich(String(str || ''))
      .toLowerCase()
      .replace(/\.[^.\/\\]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/[^a-z0-9'\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeAudioRawStem(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\.[^.\/\\]+$/, '')
      .trim();
  }

  function detectAccentBucketFromPath(relPath) {
    const segs = String(relPath || '').toLowerCase().replace(/\\/g, '/').split('/');
    // Inspect directory segments only (exclude filename itself)
    for (let i = 0; i < segs.length - 1; i++) {
      const seg = segs[i];
      if (['uk', 'gb', 'en-gb', 'en_gb', 'british'].includes(seg)) return 'en-GB';
      if (['us', 'en-us', 'en_us', 'american'].includes(seg)) return 'en-US';
      if (['au', 'en-au', 'en_au', 'australian'].includes(seg)) return 'en-AU';
    }
    return 'any';
  }

  // Single persistent gesture-unlocked <audio> element for iOS Safari sequential playback & A/B Echo
  const SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
  let _persistentAudioEl = null;
  let _persistentAudioUnlocked = false;
  let _detachPersistentAudioListeners = null;

  function applyAudioPlaybackRate(el, rate) {
    if (!el) return 1.0;
    const effRate = (typeof rate === 'number' && isFinite(rate) && rate > 0)
      ? Math.max(0.5, Math.min(2.0, rate))
      : 1.0;
    try { el.defaultPlaybackRate = effRate; } catch (e) {}
    try { el.playbackRate = effRate; } catch (e) {}
    try { el.preservesPitch = true; } catch (e) {}
    try { el.webkitPreservesPitch = true; } catch (e) {}
    try { el.mozPreservesPitch = true; } catch (e) {}
    return effRate;
  }

  function _supportsReusableAudioProto() {
    try {
      if (typeof Audio === 'function' && Audio.prototype) {
        return typeof Audio.prototype.removeEventListener === 'function' && typeof Audio.prototype.load === 'function';
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  function _isReusableMediaEl(el) {
    return Boolean(
      el &&
      typeof el.play === 'function' &&
      typeof el.pause === 'function' &&
      typeof el.addEventListener === 'function' &&
      typeof el.removeEventListener === 'function' &&
      typeof el.load === 'function'
    );
  }

  function getPersistentAudioEl() {
    if (_persistentAudioEl) return _persistentAudioEl;
    let el = null;
    try {
      if (typeof Audio === 'function') {
        el = new Audio();
      } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        el = document.createElement('audio');
      }
    } catch (e) {
      el = null;
    }
    if (!el) return null;
    try { el.preload = 'auto'; } catch (e) {}
    try { el.playsInline = true; } catch (e) {}
    try {
      if (typeof el.setAttribute === 'function') {
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
      }
    } catch (e) {}
    _persistentAudioEl = el;
    return el;
  }

  function unlockPersistentAudio() {
    if (_persistentAudioUnlocked) return true;
    const el = getPersistentAudioEl();
    if (!el || !_isReusableMediaEl(el)) return false;
    // Never interrupt an active real audio clip that is already playing on the persistent element
    if (localAudioStore.activeAudioEl === el) {
      _persistentAudioUnlocked = true;
      return true;
    }
    try {
      const prevMuted = Boolean(el.muted);
      const prevVol = typeof el.volume === 'number' ? el.volume : 1;
      el.muted = true;
      el.src = SILENT_WAV_DATA_URI;
      const p = el.play();
      const finishUnlock = (ok) => {
        try {
          if (el.src === SILENT_WAV_DATA_URI) {
            el.pause();
            el.currentTime = 0;
          }
        } catch (_e) {}
        try { el.muted = prevMuted; } catch (_e) {}
        try { el.volume = prevVol; } catch (_e) {}
        if (ok) _persistentAudioUnlocked = true;
      };
      if (p && typeof p.then === 'function') {
        p.then(() => finishUnlock(true)).catch(() => finishUnlock(false));
      } else {
        finishUnlock(true);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  let _audioGestureUnlockBound = false;
  function bindAudioBedrockGestureUnlock() {
    if (_audioGestureUnlockBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    _audioGestureUnlockBound = true;
    const onFirstGesture = () => {
      unlockSharedAudioContext();
      unlockPersistentAudio();
      if (_persistentAudioUnlocked && _sharedAudioCtx && _sharedAudioCtx.state === 'running') {
        ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(ev => {
          try { document.removeEventListener(ev, onFirstGesture, true); } catch (_e) {}
        });
      }
    };
    ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(ev => {
      try { document.addEventListener(ev, onFirstGesture, { capture: true, passive: true }); } catch (_e) {}
    });
  }

  function stopLocalClipAudio() {
    if (typeof _detachPersistentAudioListeners === 'function') {
      try { _detachPersistentAudioListeners(); } catch (e) {}
      _detachPersistentAudioListeners = null;
    }
    if (localAudioStore.activeAudioEl) {
      const activeEl = localAudioStore.activeAudioEl;
      localAudioStore.activeAudioEl = null;
      try {
        activeEl.pause();
        if (activeEl === _persistentAudioEl) {
          try { activeEl.currentTime = 0; } catch (_e) {}
        } else {
          activeEl.src = '';
        }
      } catch (e) {}
    }
    if (localAudioStore.activeObjectUrl) {
      try { URL.revokeObjectURL(localAudioStore.activeObjectUrl); } catch (e) {}
      localAudioStore.activeObjectUrl = null;
    }
  }

  let activeUtterance = null;
  let speakSeq = 0;
  let pendingSpeakTimer = null;
  let speakWatchdogTimer = null;
  let remoteTtsUnreachable = false;
  let remoteTtsUnreachableAt = 0;
  let remoteTtsFallbackNotified = false;
  let lastTtsFailToastAt = 0;
  let lastSynthCancelAt = 0;
  const REMOTE_TTS_COOLDOWN_MS = 20000;

  function resetRemoteTtsCircuit() {
    remoteTtsUnreachable = false;
    remoteTtsUnreachableAt = 0;
    remoteTtsFallbackNotified = false;
    lastTtsFailToastAt = 0;
  }

  function isRemoteTtsCooldownActive() {
    if (!remoteTtsUnreachable) return false;
    if (remoteTtsUnreachableAt > 0 && (Date.now() - remoteTtsUnreachableAt) >= REMOTE_TTS_COOLDOWN_MS) {
      remoteTtsUnreachable = false;
      remoteTtsUnreachableAt = 0;
      remoteTtsFallbackNotified = false;
      return false;
    }
    return true;
  }

  function clearSpeakTimers() {
    if (pendingSpeakTimer) { clearTimeout(pendingSpeakTimer); pendingSpeakTimer = null; }
    if (speakWatchdogTimer) { clearTimeout(speakWatchdogTimer); speakWatchdogTimer = null; }
  }

  function isSpeechSynthBusy() {
    if (!supportsTTS || !window.speechSynthesis) return false;
    try {
      return Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending || window.speechSynthesis.paused);
    } catch (e) {
      return false;
    }
  }

  function stopAllAudio() {
    speakSeq += 1;
    clearSpeakTimers();
    activeUtterance = null;
    stopLocalClipAudio();
    if (supportsTTS && isSpeechSynthBusy()) {
      try {
        window.speechSynthesis.cancel();
        lastSynthCancelAt = Date.now();
      } catch (e) {}
    }
  }

  // =========================================================================
  // Global Master Volume Control (TTS, Local Clips, Recordings & CD-IELTS Audio)
  // =========================================================================
  function getMasterVolume() {
    return Math.max(0, Math.min(1, Number(masterVolume) || 0));
  }

  function isMasterMuted() {
    return Boolean(masterMuted);
  }

  function getEffectiveVolume() {
    if (masterMuted) return 0;
    return getMasterVolume();
  }

  function getMasterVolumeIcon(effVol, muted) {
    if (muted || effVol <= 0) return '🔇';
    if (effVol <= 0.35) return '🔈';
    if (effVol <= 0.70) return '🔉';
    return '🔊';
  }

  function applyMasterVolumeToElement(el) {
    if (!el) return;
    const eff = getEffectiveVolume();
    const muted = isMasterMuted() || eff <= 0;
    try { el.volume = eff; } catch (e) {}
    try { el.muted = muted; } catch (e) {}
  }

  const masterVolMediaHooks = [];

  function registerMasterVolumeMediaHook(fn) {
    if (typeof fn === 'function' && !masterVolMediaHooks.includes(fn)) {
      masterVolMediaHooks.push(fn);
    }
  }

  function applyMasterVolumeToAllMedia() {
    const eff = getEffectiveVolume();
    const muted = isMasterMuted() || eff <= 0;
    if (localAudioStore.activeAudioEl) {
      applyMasterVolumeToElement(localAudioStore.activeAudioEl);
    }
    masterVolMediaHooks.forEach(fn => {
      try { fn(eff, muted); } catch (e) {}
    });
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      try {
        document.querySelectorAll('audio, video').forEach(applyMasterVolumeToElement);
      } catch (e) {}
    }
  }

  function renderMasterVolumeBtnHtml(extraClass) {
    const eff = getEffectiveVolume();
    const muted = isMasterMuted() || eff <= 0;
    const pct = Math.round(eff * 100);
    const icon = getMasterVolumeIcon(eff, muted);
    const pctText = muted ? '静音' : `${pct}%`;
    const mutedCls = muted ? ' is-muted' : '';
    const extra = extraClass ? ` ${escapeHtml(String(extraClass).trim())}` : '';
    const ariaLabel = muted ? '全局总音量控制：已静音' : `全局总音量控制：${pct}%`;
    return `<button type="button" class="btn btn-sm btn-master-vol${mutedCls}${extra}" data-master-vol-toggle="1" aria-haspopup="true" aria-expanded="false" aria-label="${escapeHtml(ariaLabel)}" title="全局总音量控制（控制朗读、听音、录音回放与考场音频）"><span class="mv-icon" aria-hidden="true">${icon}</span><span class="mv-pct">${pctText}</span></button>`;
  }

  function isMasterVolumePopoverOpen() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return false;
    const pop = document.getElementById('master-vol-popover');
    return Boolean(pop && !pop.hidden && pop.classList && pop.classList.contains('open'));
  }

  function syncMasterVolumePopoverContrast(contrastOverride) {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const pop = document.getElementById('master-vol-popover');
    if (!pop) return;
    const ov = document.getElementById('cd-exam-overlay');
    const inCdOverlay = Boolean(
      (masterVolAnchorEl && typeof masterVolAnchorEl.closest === 'function' && masterVolAnchorEl.closest('#cd-exam-overlay'))
      || (contrastOverride && ov)
    );
    if (inCdOverlay) {
      const c = contrastOverride || (ov && typeof ov.getAttribute === 'function' ? ov.getAttribute('data-cd-contrast') : '') || 'white';
      pop.setAttribute('data-style', 'cdielts');
      pop.setAttribute('data-theme', (c === 'black' || c === 'yellow') ? 'dark' : 'light');
      pop.setAttribute('data-cd-contrast', c);
    } else {
      if (typeof pop.removeAttribute === 'function') {
        pop.removeAttribute('data-style');
        pop.removeAttribute('data-theme');
        pop.removeAttribute('data-cd-contrast');
      }
    }
  }

  function syncMasterVolumeUi() {
    if (typeof document === 'undefined') return;
    const eff = getEffectiveVolume();
    const muted = isMasterMuted() || eff <= 0;
    const pct = Math.round(eff * 100);
    const icon = getMasterVolumeIcon(eff, muted);
    const pctText = muted ? '静音' : `${pct}%`;
    const ariaLabel = muted ? '全局总音量控制：已静音' : `全局总音量控制：${pct}%`;
    const isOpen = isMasterVolumePopoverOpen();

    if (typeof document.querySelectorAll === 'function') {
      try {
        document.querySelectorAll('[data-master-vol-toggle]').forEach(btn => {
          const iconEl = typeof btn.querySelector === 'function' ? btn.querySelector('.mv-icon') : null;
          const pctEl = typeof btn.querySelector === 'function' ? btn.querySelector('.mv-pct') : null;
          if (iconEl) iconEl.textContent = icon;
          if (pctEl) pctEl.textContent = pctText;
          if (btn.classList && typeof btn.classList.toggle === 'function') {
            btn.classList.toggle('is-muted', muted);
          }
          if (typeof btn.setAttribute === 'function') {
            btn.setAttribute('aria-expanded', (isOpen && btn === masterVolAnchorEl) ? 'true' : 'false');
            btn.setAttribute('aria-label', ariaLabel);
          }
        });
      } catch (e) {}
    }

    const readoutEl = typeof document.getElementById === 'function' ? document.getElementById('master-vol-readout') : null;
    if (readoutEl) {
      readoutEl.textContent = muted ? '已静音' : `${pct}%`;
      if (readoutEl.classList && typeof readoutEl.classList.toggle === 'function') {
        readoutEl.classList.toggle('is-muted', muted);
      }
    }
    const sliderEl = typeof document.getElementById === 'function' ? document.getElementById('master-vol-slider') : null;
    if (sliderEl) {
      const sliderVal = muted ? 0 : pct;
      sliderEl.value = String(sliderVal);
      if (sliderEl.style && typeof sliderEl.style.setProperty === 'function') {
        sliderEl.style.setProperty('--mv-pct', `${sliderVal}%`);
      }
    }
    const muteBtn = typeof document.getElementById === 'function' ? document.getElementById('btn-master-vol-mute') : null;
    if (muteBtn) {
      muteBtn.textContent = muted ? '🔇 取消静音' : '🔊 静音';
      if (muteBtn.classList && typeof muteBtn.classList.toggle === 'function') {
        muteBtn.classList.toggle('is-muted', muted);
      }
      if (typeof muteBtn.setAttribute === 'function') {
        muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      }
    }
    if (typeof document.querySelectorAll === 'function') {
      try {
        document.querySelectorAll('#master-vol-presets [data-master-vol-preset]').forEach(btn => {
          const p = btn.dataset ? btn.dataset.masterVolPreset : '';
          const active = p === 'mute' ? muted : (!muted && pct === Number(p));
          if (btn.classList && typeof btn.classList.toggle === 'function') {
            btn.classList.toggle('active', active);
          }
        });
      } catch (e) {}
    }
  }

  function setMasterVolume(vol, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const num = Number(vol);
    if (isFinite(num)) {
      masterVolume = Math.max(0, Math.min(1, num));
      if (masterVolume > 0 && !o.keepMuted) {
        masterMuted = false;
      }
    }
    if (o.persist !== false && typeof saveUiMemory === 'function') {
      saveUiMemory({ masterVolume, masterMuted });
    }
    if ((isMasterMuted() || getEffectiveVolume() <= 0) && !o.silent && isSpeechSynthBusy()) {
      stopAllAudio();
    }
    applyMasterVolumeToAllMedia();
    syncMasterVolumeUi();
    return getEffectiveVolume();
  }

  function toggleMasterMute(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (masterMuted || masterVolume <= 0) {
      masterMuted = false;
      if (masterVolume <= 0) masterVolume = 0.8;
    } else {
      masterMuted = true;
    }
    if (o.persist !== false && typeof saveUiMemory === 'function') {
      saveUiMemory({ masterVolume, masterMuted });
    }
    if (isMasterMuted() && !o.silent && isSpeechSynthBusy()) {
      stopAllAudio();
    }
    applyMasterVolumeToAllMedia();
    syncMasterVolumeUi();
    return getEffectiveVolume();
  }

  function playMasterVolumePreview() {
    const eff = getEffectiveVolume();
    if (isMasterMuted() || eff <= 0) {
      showToast('当前已静音（取消静音或拖动滑块后可试听）');
      return false;
    }
    try {
      const ctx = unlockSharedAudioContext();
      if (ctx) {
        const now = ctx.currentTime;
        const peak = Math.max(0.0002, 0.22 * eff);
        [523.25, 659.25].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const t0 = now + idx * 0.11;
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.21);
        });
        return true;
      }
    } catch (e) {}
    if (supportsTTS) {
      speakText('Ready', { rate: 1.0, forceTts: true });
      return true;
    }
    return false;
  }

  function ensureMasterVolumePopover() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
    let pop = document.getElementById('master-vol-popover');
    if (!pop && typeof document.createElement === 'function') {
      pop = document.createElement('div');
      pop.id = 'master-vol-popover';
      pop.className = 'master-vol-popover';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', '全局总音量控制');
      pop.hidden = true;
      pop.innerHTML = `
        <div class="mvp-head">
          <div class="mvp-title-wrap">
            <span class="mvp-title">全局总音量</span>
            <span class="mvp-readout" id="master-vol-readout">100%</span>
          </div>
          <button type="button" class="btn btn-sm mvp-mute-btn" id="btn-master-vol-mute" title="一键静音或恢复音量">🔊 静音</button>
        </div>
        <div class="mvp-slider-row">
          <input type="range" class="master-vol-slider" id="master-vol-slider" min="0" max="100" step="5" value="100" aria-label="全局总音量百分比">
        </div>
        <div class="master-vol-presets" id="master-vol-presets">
          <button type="button" class="mvp-preset-btn" data-master-vol-preset="mute">静音</button>
          <button type="button" class="mvp-preset-btn" data-master-vol-preset="30">30%</button>
          <button type="button" class="mvp-preset-btn" data-master-vol-preset="60">60%</button>
          <button type="button" class="mvp-preset-btn" data-master-vol-preset="100">100%</button>
          <button type="button" class="mvp-preset-btn mvp-preview-btn" id="btn-master-vol-preview" title="按当前音量播放一声轻柔提示音试听">试听</button>
        </div>
        <div class="mvp-scope-hint">统一控制朗读、听音、录音回放与考场音频 · <button type="button" class="mvp-diag-link" data-open-audio-diag="1">语音体检</button></div>
      `;
      if (document.body && typeof document.body.appendChild === 'function') {
        document.body.appendChild(pop);
      }
    }
    if (pop && (!pop.dataset || !pop.dataset.mvBound)) {
      if (pop.dataset) pop.dataset.mvBound = '1';
      const slider = typeof pop.querySelector === 'function' ? pop.querySelector('#master-vol-slider') : null;
      if (slider) {
        slider.addEventListener('input', () => {
          const pct = Number(slider.value);
          if (!isFinite(pct)) return;
          setMasterVolume(pct / 100);
        });
      }
      const muteBtn = typeof pop.querySelector === 'function' ? pop.querySelector('#btn-master-vol-mute') : null;
      if (muteBtn) {
        muteBtn.addEventListener('click', () => {
          toggleMasterMute();
        });
      }
      const presetsWrap = typeof pop.querySelector === 'function' ? pop.querySelector('#master-vol-presets') : null;
      if (presetsWrap) {
        presetsWrap.addEventListener('click', e => {
          const btn = e && e.target && typeof e.target.closest === 'function'
            ? e.target.closest('[data-master-vol-preset]')
            : null;
          if (!btn) return;
          const p = btn.dataset ? btn.dataset.masterVolPreset : '';
          if (p === 'mute') {
            if (!isMasterMuted()) toggleMasterMute();
            else {
              applyMasterVolumeToAllMedia();
              syncMasterVolumeUi();
            }
          } else {
            const val = Number(p) / 100;
            if (isFinite(val)) setMasterVolume(val);
          }
        });
      }
      const previewBtn = typeof pop.querySelector === 'function' ? pop.querySelector('#btn-master-vol-preview') : null;
      if (previewBtn) {
        previewBtn.addEventListener('click', () => {
          playMasterVolumePreview();
        });
      }
    }
    return pop;
  }

  function positionMasterVolumePopover(anchorEl) {
    const pop = ensureMasterVolumePopover();
    if (!pop || !anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') return;
    const vw = (typeof window !== 'undefined' && window.innerWidth) || (document.documentElement && document.documentElement.clientWidth) || 1024;
    const vh = (typeof window !== 'undefined' && window.innerHeight) || (document.documentElement && document.documentElement.clientHeight) || 768;
    const SAFE = 8;
    const GAP = 6;
    const aRect = anchorEl.getBoundingClientRect();
    const pRect = typeof pop.getBoundingClientRect === 'function' ? pop.getBoundingClientRect() : { width: 276, height: 152 };
    const popW = Math.min(pRect.width || 276, Math.max(200, vw - SAFE * 2));
    const popH = pRect.height || 152;
    let left = aRect.right - popW;
    left = Math.max(SAFE, Math.min(vw - popW - SAFE, left));
    let top = aRect.bottom + GAP;
    if (top + popH > vh - SAFE && (aRect.top - GAP - popH) >= SAFE) {
      top = aRect.top - GAP - popH;
    }
    top = Math.max(SAFE, Math.min(vh - popH - SAFE, top));
    if (pop.style) {
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    }
  }

  function closeMasterVolumePopover() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const pop = document.getElementById('master-vol-popover');
    masterVolAnchorEl = null;
    if (pop) {
      pop.hidden = true;
      if (pop.classList) pop.classList.remove('open');
    }
    syncMasterVolumeUi();
  }

  function openMasterVolumePopover(anchorEl) {
    const pop = ensureMasterVolumePopover();
    if (!pop) return;
    if (typeof closeQuickEntryMenu === 'function') closeQuickEntryMenu();
    if (typeof closeAccentPopover === 'function') closeAccentPopover();
    masterVolAnchorEl = anchorEl || null;
    syncMasterVolumePopoverContrast();
    pop.hidden = false;
    if (pop.classList) pop.classList.add('open');
    syncMasterVolumeUi();
    if (anchorEl) positionMasterVolumePopover(anchorEl);
  }

  (function bindGlobalMasterVolumeOnce() {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    const syncMediaTarget = ev => {
      const t = ev && ev.target;
      if (!t || !t.tagName) return;
      const tag = String(t.tagName).toUpperCase();
      if (tag === 'AUDIO' || tag === 'VIDEO') {
        applyMasterVolumeToElement(t);
      }
    };
    document.addEventListener('play', syncMediaTarget, true);
    document.addEventListener('loadedmetadata', syncMediaTarget, true);

    document.addEventListener('mousedown', e => {
      if (!isMasterVolumePopoverOpen()) return;
      const pop = document.getElementById('master-vol-popover');
      if (pop && typeof pop.contains === 'function' && pop.contains(e.target)) return;
      if (e && e.target && typeof e.target.closest === 'function' && e.target.closest('[data-master-vol-toggle]')) return;
      closeMasterVolumePopover();
    }, true);

    document.addEventListener('click', e => {
      const toggleBtn = (e && e.target && typeof e.target.closest === 'function')
        ? e.target.closest('[data-master-vol-toggle]')
        : null;
      if (toggleBtn) {
        e.stopPropagation();
        if (isMasterVolumePopoverOpen() && masterVolAnchorEl === toggleBtn) {
          closeMasterVolumePopover();
        } else {
          openMasterVolumePopover(toggleBtn);
        }
        return;
      }
      if (!isMasterVolumePopoverOpen()) return;
      const pop = document.getElementById('master-vol-popover');
      if (pop && typeof pop.contains === 'function' && pop.contains(e.target)) return;
      closeMasterVolumePopover();
    });

    document.addEventListener('keydown', e => {
      if (e && isEscapeLikeKey(e) && isMasterVolumePopoverOpen()) {
        e.preventDefault();
        e.__folioEscHandled = true;
        closeMasterVolumePopover();
      }
    }, true);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', () => {
        if (!isMasterVolumePopoverOpen()) return;
        if (masterVolAnchorEl && masterVolAnchorEl.isConnected !== false) {
          positionMasterVolumePopover(masterVolAnchorEl);
        } else {
          closeMasterVolumePopover();
        }
      });
    }

    ensureMasterVolumePopover();
    applyMasterVolumeToAllMedia();
    syncMasterVolumeUi();
  })();

  function clearLocalAudioFiles() {
    stopLocalClipAudio();
    ['en-GB', 'en-US', 'en-AU', 'any'].forEach(k => {
      localAudioStore.byAccent[k].clear();
      localAudioStore.counts[k] = 0;
    });
    localAudioStore.totalFiles = 0;
    localAudioStore.folderName = '';
    updateLocalAudioBadges();
  }

  function mountLocalAudioFiles(fileList) {
    if (!fileList || !fileList.length) return 0;
    clearLocalAudioFiles();
    const audioExtRe = /\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i;
    let firstFolder = '';

    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (!f || !audioExtRe.test(f.name || '')) continue;
      const rel = f.webkitRelativePath || f.name || '';
      if (!firstFolder && rel.includes('/')) firstFolder = rel.split('/')[0];
      const bucket = detectAccentBucketFromPath(rel);
      const map = localAudioStore.byAccent[bucket];
      const normKey = normalizeAudioKey(f.name);
      const rawStem = normalizeAudioRawStem(f.name);
      if (normKey && !map.has(normKey)) map.set(normKey, f);
      if (rawStem && rawStem !== normKey && !map.has(rawStem)) map.set(rawStem, f);
      localAudioStore.counts[bucket]++;
      localAudioStore.totalFiles++;
    }
    localAudioStore.folderName = firstFolder || '本地音频目录';
    updateLocalAudioBadges();
    refreshAudioDiagUi();
    if (localAudioStore.totalFiles > 0) {
      showToast(`已挂载本地音频：${localAudioStore.totalFiles} 个文件（UK ${localAudioStore.counts['en-GB']} · US ${localAudioStore.counts['en-US']} · AU ${localAudioStore.counts['en-AU']} · 通用 ${localAudioStore.counts.any}）`);
    } else {
      showToast('所选目录未找到 .mp3 / .wav / .m4a 音频文件');
    }
    return localAudioStore.totalFiles;
  }

  // =========================================================================
  // V25.4 Zero-Config Auto-Mounted Offline Audio Pack (audio/manifest.js)
  // Zero-CORS <script> loader works on local HTTP, LAN HTTPS PWA & direct file:// open
  // =========================================================================
  const autoAudioStore = {
    loaded: false,
    loading: false,
    failed: false,
    baseUrl: 'audio/',
    generatedAt: '',
    accents: Object.create(null),   // accent -> { voice, ext, count }
    hashSets: Object.create(null),  // accent -> Set<12-hex-hash>
    counts: { 'en-GB': 0, 'en-US': 0, 'en-AU': 0 },
    totalFiles: 0
  };

  function fnv1a32Hex(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('00000000' + h.toString(16)).slice(-8);
  }

  // Legacy/manifest audio-key formatter mirroring scripts/build_offline_audio.py 1:1
  // so offline MP3 hashes stay bit-for-bit compatible with pre-built audio/manifest.js.
  function _formatPhraseForAudioManifestKey(text) {
    let s = stripRich(String(text || ''));
    if (!s) return '';
    s = s
      .replace(/\/[^/\n]*[\u0250-\u02af\u02c8\u02cc\u02d0\u03b8\u00f0\u00e6\u014b\u0283\u0292][^/\n]*\//g, ' ')
      .replace(/\[[^\]\n]*[\u0250-\u02af\u02c8\u02cc\u02d0\u03b8\u00f0\u00e6\u014b\u0283\u0292][^\]\n]*\]/g, ' ')
      .replace(/[\u203f\u0361\u02c8\u02cc\u00b7\u2022\u2192\u21c4\u2197\u2198\u2016|]/g, ' ')
      .replace(/[(\uFF08][^)\uFF09]*[\u4e00-\u9fff][^)\uFF09]*[)\uFF09]/g, ' ');
    if (/[A-Za-z0-9]/.test(s)) {
      s = s.replace(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+/g, ' ');
    }
    return s
      .replace(/\(\s*(?:UK|US|BrE|AmE|AU|pl\.?|sing\.?|n\.?|v\.?|vt\.?|vi\.?|adj\.?|adv\.?|prep\.?|conj\.?|pron\.?|phr\.?|phrv\.?|idiom|C|U|formal|informal|spoken|written|literal|figurative|esp\.?)(?:[\s/,;·&-]+(?:UK|US|BrE|AmE|AU|pl\.?|sing\.?|n\.?|v\.?|vt\.?|vi\.?|adj\.?|adv\.?|prep\.?|conj\.?|pron\.?|phr\.?|phrv\.?|idiom|C|U|formal|informal|spoken|written|literal|figurative|esp\.?))*\s*\)/gi, ' ')
      .replace(/([A-Za-z]+)\(\s*(?:s|es|ed|d|ing|n|ly)\s*\)/gi, '$1')
      .replace(/[()[\]]/g, ' ')
      .replace(/\u2026/g, ' ')
      .replace(/\.{2,}/g, ' ')
      .replace(/[~～]+/g, ' ')
      .replace(/_{2,}/g, ' ')
      .replace(/\bsb\.?['’]s\b/gi, "somebody's")
      .replace(/\bsth\.?['’]s\b/gi, "something's")
      .replace(/\bsb\.?(?=\s|$|[,.;:!?/)-])/gi, 'somebody')
      .replace(/\bsth\.?(?=\s|$|[,.;:!?/)-])/gi, 'something')
      .replace(/\s*\/\s*/g, (m, off, str) => {
        const prev = off > 0 ? str[off - 1] : '';
        const next = str[off + m.length] || '';
        if (/\d/.test(prev) && /\d/.test(next)) return '/';
        return ', ';
      })
      .replace(/([,;:.!?])\s*,+\s*/g, '$1 ')
      .replace(/\s+([,;:.!?])/g, '$1')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,;]+|[\s,;]+$/g, '')
      .trim();
  }

  function _cleanAudioHashKeyText(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u2018\u2019\u2032`]/g, "'")
      .replace(/[^a-z0-9'\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeAutoAudioKey(text) {
    const raw = String(text || '');
    const spoken = _formatPhraseForAudioManifestKey(raw) || stripRich(raw);
    return _cleanAudioHashKeyText(spoken);
  }

  function computeAutoAudioHash(normKey) {
    const s = String(normKey || '');
    if (!s) return '';
    return fnv1a32Hex(s) + fnv1a32Hex('~' + s).slice(0, 4);
  }

  function registerAutoAudioManifest(data) {
    if (!data || typeof data !== 'object' || !data.accents || typeof data.accents !== 'object') return 0;
    const base = typeof data.baseUrl === 'string' && data.baseUrl.trim() ? data.baseUrl.trim() : 'audio/';
    autoAudioStore.baseUrl = base.endsWith('/') ? base : (base + '/');
    autoAudioStore.generatedAt = typeof data.generatedAt === 'string' ? data.generatedAt : '';
    autoAudioStore.accents = Object.create(null);
    autoAudioStore.hashSets = Object.create(null);
    autoAudioStore.counts = { 'en-GB': 0, 'en-US': 0, 'en-AU': 0 };
    let total = 0;
    Object.keys(data.accents).forEach(acc => {
      const entry = data.accents[acc];
      if (!entry || typeof entry !== 'object') return;
      const rawHashes = typeof entry.hashes === 'string'
        ? entry.hashes.split(',')
        : (Array.isArray(entry.hashes) ? entry.hashes : []);
      const set = new Set();
      for (let i = 0; i < rawHashes.length; i++) {
        const h = String(rawHashes[i] || '').trim().toLowerCase();
        if (h) set.add(h);
      }
      if (!set.size) return;
      autoAudioStore.hashSets[acc] = set;
      autoAudioStore.accents[acc] = {
        voice: String(entry.voice || ''),
        ext: String(entry.ext || 'mp3').replace(/^\./, '') || 'mp3',
        count: set.size
      };
      autoAudioStore.counts[acc] = set.size;
      total += set.size;
    });
    autoAudioStore.totalFiles = total;
    autoAudioStore.loaded = total > 0;
    autoAudioStore.loading = false;
    autoAudioStore.failed = false;
    if (typeof refreshAudioDiagUi === 'function') {
      try { refreshAudioDiagUi(); } catch (e) {}
    }
    if (typeof refreshPwaModalSectionUi === 'function') {
      try { refreshPwaModalSectionUi(); } catch (e) {}
    }
    if (typeof window !== 'undefined' && typeof window.requestPwaCacheStatus === 'function') {
      try { window.requestPwaCacheStatus(); } catch (e) {}
    }
    return total;
  }

  let _autoAudioManifestPromise = null;

  function resetAutoAudioManifestLoad(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    if (autoAudioStore.loaded && !o.force) return false;
    if (autoAudioStore.failed || !autoAudioStore.loaded || o.force) {
      autoAudioStore.failed = false;
      autoAudioStore.loading = false;
      _autoAudioManifestPromise = null;
      return true;
    }
    return false;
  }

  function ensureAutoAudioManifestLoaded() {
    if (autoAudioStore.loaded) return Promise.resolve(autoAudioStore.totalFiles);
    if (autoAudioStore.failed) return Promise.resolve(0);
    if (typeof window !== 'undefined' && window.__IELTS_AUDIO_MANIFEST) {
      return Promise.resolve(registerAutoAudioManifest(window.__IELTS_AUDIO_MANIFEST));
    }
    if (_autoAudioManifestPromise) return _autoAudioManifestPromise;
    if (typeof window === 'undefined' || typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function') {
      return Promise.resolve(0);
    }
    autoAudioStore.loading = true;
    _autoAudioManifestPromise = new Promise(resolve => {
      let settled = false;
      const finish = (cnt) => {
        if (settled) return;
        settled = true;
        autoAudioStore.loading = false;
        if (!(Number(cnt) > 0) && typeof refreshPwaModalSectionUi === 'function') {
          try { refreshPwaModalSectionUi(); } catch (_e) {}
        }
        resolve(Number(cnt) || 0);
      };
      window.__onIeltsAudioManifestLoaded = (data) => {
        const cnt = registerAutoAudioManifest(data);
        finish(cnt);
      };
      try {
        const sc = document.createElement('script');
        sc.src = 'audio/manifest.js';
        sc.async = true;
        sc.defer = true;
        sc.onload = () => {
          if (!autoAudioStore.loaded && window.__IELTS_AUDIO_MANIFEST) {
            finish(registerAutoAudioManifest(window.__IELTS_AUDIO_MANIFEST));
          } else {
            finish(autoAudioStore.totalFiles);
          }
        };
        sc.onerror = () => {
          autoAudioStore.failed = true;
          if (sc.parentNode) {
            try { sc.parentNode.removeChild(sc); } catch (_e) {}
          }
          finish(0);
        };
        document.head.appendChild(sc);
      } catch (e) {
        autoAudioStore.failed = true;
        finish(0);
      }
    });
    return _autoAudioManifestPromise;
  }
  const ensureOfflineAudioManifestLoaded = ensureAutoAudioManifestLoaded;
  if (typeof window !== 'undefined') {
    window.ensureAutoAudioManifestLoaded = ensureAutoAudioManifestLoaded;
    window.ensureOfflineAudioManifestLoaded = ensureAutoAudioManifestLoaded;
    window.resetAutoAudioManifestLoad = resetAutoAudioManifestLoad;
  }

  function findAutoAudioEntry(queryText, accentCode, opts) {
    if (autoAudioStore.totalFiles <= 0 || !queryText) return null;
    const o = opts && typeof opts === 'object' ? opts : {};
    const acc = VALID_ACCENTS.includes(accentCode) ? accentCode : currentTtsAccent;
    const singleBranchKey = _cleanAudioHashKeyText(formatPhraseForTts(queryText));
    const manifestKey = normalizeAutoAudioKey(queryText);
    const candidateHashes = [];
    const addKey = k => {
      if (!k) return;
      const h = computeAutoAudioHash(k);
      if (h && !candidateHashes.includes(h)) candidateHashes.push(h);
    };
    addKey(singleBranchKey);
    addKey(manifestKey);
    if (!candidateHashes.length) return null;
    const searchOrder = o.allowCrossAccentFallback
      ? [acc, ...VALID_ACCENTS.filter(a => a !== acc)]
      : [acc];
    for (let i = 0; i < searchOrder.length; i++) {
      const a = searchOrder[i];
      const set = autoAudioStore.hashSets[a];
      if (!set) continue;
      for (let hi = 0; hi < candidateHashes.length; hi++) {
        const hash = candidateHashes[hi];
        if (set.has(hash)) {
          const meta = autoAudioStore.accents[a] || { ext: 'mp3', voice: '' };
          const url = `${autoAudioStore.baseUrl}${a}/${hash.slice(0, 2)}/${hash}.${meta.ext || 'mp3'}`;
          return { url, accent: a, hash, voice: meta.voice || '' };
        }
      }
    }
    return null;
  }

  function canUseLocalServerOfflineTts() {
    if (typeof window === 'undefined' || typeof location === 'undefined') return false;
    if (!/^https?:$/i.test(String(location.protocol || ''))) return false;
    const h = String(location.hostname || '').toLowerCase();
    if (h === '127.0.0.1' || h === 'localhost' || h === '::1' || h.endsWith('.local') || /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)) {
      return true;
    }
    return Boolean(typeof syncState !== 'undefined' && syncState && syncState.mode === 'server');
  }

  function updateLocalAudioBadges() {
    const badge = document.getElementById('local-audio-badge');
    const statusEl = document.getElementById('local-audio-status');
    const clearBtn = document.getElementById('btn-clear-audio-folder');
    const autoParts = [];
    if (autoAudioStore.counts['en-GB'] > 0) autoParts.push(`🇬🇧 英音 ${autoAudioStore.counts['en-GB']}`);
    if (autoAudioStore.counts['en-US'] > 0) autoParts.push(`🇺🇸 美音 ${autoAudioStore.counts['en-US']}`);
    if (autoAudioStore.counts['en-AU'] > 0) autoParts.push(`🇦🇺 澳音 ${autoAudioStore.counts['en-AU']}`);
    const totalAvail = localAudioStore.totalFiles + autoAudioStore.totalFiles;
    if (badge) {
      if (localAudioStore.totalFiles > 0) {
        badge.textContent = `📁 ${localAudioStore.totalFiles}`;
        badge.style.display = 'inline-flex';
      } else if (autoAudioStore.totalFiles > 0) {
        badge.textContent = `🔊 离线 ${autoAudioStore.totalFiles}`;
        badge.style.display = 'inline-flex';
      } else {
        badge.style.display = 'none';
      }
    }
    if (statusEl) {
      if (localAudioStore.totalFiles > 0 && autoAudioStore.totalFiles > 0) {
        statusEl.textContent = `已挂载「${localAudioStore.folderName}」(${localAudioStore.totalFiles} 个) + 已自动挂载离线语音包（${autoParts.join(' · ')} 条），断网亦可直接发声。`;
      } else if (localAudioStore.totalFiles > 0) {
        statusEl.textContent = `已挂载「${localAudioStore.folderName}」：共 ${localAudioStore.totalFiles} 个音频（🇬🇧 ${localAudioStore.counts['en-GB']} · 🇺🇸 ${localAudioStore.counts['en-US']} · 🇦🇺 ${localAudioStore.counts['en-AU']} · 通用 ${localAudioStore.counts.any}），朗读时自动最高优先级命中。`;
      } else if (autoAudioStore.totalFiles > 0) {
        statusEl.textContent = `✅ 已自动挂载内置离线语音包：共 ${autoAudioStore.totalFiles} 条（${autoParts.join(' · ')}），Chrome / Edge / 手机端断网均可 0 延迟离线发声；词库外新句子自动回退浏览器或本地服务语音。`;
      } else {
        statusEl.textContent = '未挂载本地音频文件夹。挂载后，所有朗读将优先播放匹配的本地 MP3/WAV/M4A，未命中时自动回退至浏览器语音（优先本机离线语音）。';
      }
    }
    if (clearBtn) {
      clearBtn.style.display = localAudioStore.totalFiles > 0 ? 'inline-flex' : 'none';
    }
    return totalAvail;
  }

  function findLocalAudioFile(queryText, accentCode, noteIdOpt) {
    if (localAudioStore.totalFiles <= 0) return null;
    const acc = VALID_ACCENTS.includes(accentCode) ? accentCode : currentTtsAccent;
    const searchOrder = [acc, 'any', ...VALID_ACCENTS.filter(a => a !== acc)];

    const candidates = [];
    if (noteIdOpt) {
      const nidRaw = normalizeAudioRawStem(noteIdOpt);
      const nidNorm = normalizeAudioKey(noteIdOpt);
      if (nidRaw) candidates.push(nidRaw);
      if (nidNorm && nidNorm !== nidRaw) candidates.push(nidNorm);
    }
    if (queryText) {
      const qNorm = normalizeAudioKey(queryText);
      const qRaw = normalizeAudioRawStem(queryText);
      if (qNorm) candidates.push(qNorm);
      if (qRaw && qRaw !== qNorm) candidates.push(qRaw);
    }

    for (let bi = 0; bi < searchOrder.length; bi++) {
      const map = localAudioStore.byAccent[searchOrder[bi]];
      if (!map || !map.size) continue;
      for (let ci = 0; ci < candidates.length; ci++) {
        const hit = map.get(candidates[ci]);
        if (hit) return hit;
      }
    }
    return null;
  }

  function normalizeLangCode(lang) {
    return String(lang || '').replace(/_/g, '-').toLowerCase();
  }

  function getAvailableEnglishVoices() {
    if (!supportsTTS || !window.speechSynthesis.getVoices) return [];
    try {
      const all = window.speechSynthesis.getVoices() || [];
      const remoteTier = v => {
        if (!v || v.localService) return 0;
        if (/\b(Sonia|Libby|Ryan|Aria|Jenny|Guy|Natasha|William|Google UK|Google US)\b/i.test(String(v.name || ''))) return 1;
        if (v.default) return 2;
        return 3;
      };
      return all
        .filter(v => v && /^en([-_]|$)/i.test(v.lang || ''))
        .sort((a, b) => {
          if (Boolean(b.localService) !== Boolean(a.localService)) return b.localService ? 1 : -1;
          const ta = remoteTier(a);
          const tb = remoteTier(b);
          if (ta !== tb) return ta - tb;
          return 0;
        });
    } catch (e) {
      return [];
    }
  }

  function pickBestVoiceForAccent(accentCode, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const reqAccent = accentCode || currentTtsAccent;
    const accNorm = normalizeLangCode(reqAccent);
    const voices = getAvailableEnglishVoices();
    if (!voices.length) return null;
    const preferLocal = Boolean(o.localOnly || isRemoteTtsCooldownActive() || (typeof navigator !== 'undefined' && navigator.onLine === false));

    // Respect explicitly user-pinned voice (including voices from "其他英语音色") when using current accent
    if (currentTtsVoiceURI && normalizeLangCode(reqAccent) === normalizeLangCode(currentTtsAccent)) {
      const pinned = voices.find(v => v.voiceURI === currentTtsVoiceURI);
      if (pinned && (!o.localOnly || pinned.localService)) return pinned;
    }

    // 1. Local offline voice matching exact accent (e.g. en-GB / en-US / en-AU)
    const exactLocal = voices.find(v => v.localService && normalizeLangCode(v.lang).startsWith(accNorm));
    if (exactLocal) return exactLocal;

    // 2. When offline, remote TTS previously failed, or localOnly requested, prefer ANY local English voice before remote
    if (preferLocal) {
      const anyLocalFirst = voices.find(v => v.localService);
      if (anyLocalFirst) return anyLocalFirst;
      if (o.localOnly) return null;
    }

    // 3. Online/remote voice matching exact accent (prefer requested accent over wrong-accent local when online)
    const exactAny = voices.find(v => normalizeLangCode(v.lang).startsWith(accNorm));
    if (exactAny) return exactAny;

    // 4. Any local offline English voice
    const anyLocal = voices.find(v => v.localService);
    if (anyLocal) return anyLocal;

    // 5. Fallback to first English voice
    return voices[0] || null;
  }

  function getTtsAccent() {
    return currentTtsAccent;
  }

  function getActiveVoiceModeTag(accentCode) {
    const acc = VALID_ACCENTS.includes(accentCode) ? accentCode : currentTtsAccent;
    if (localAudioStore.totalFiles > 0) return '（本地挂载音频）';
    if (autoAudioStore.counts[acc] > 0) return '（离线语音包）';
    const best = pickBestVoiceForAccent(acc);
    if (!best) return autoAudioStore.totalFiles > 0 ? '（离线语音包兜底）' : '';
    return best.localService ? '（本机离线语音）' : '（在线语音）';
  }

  function setTtsAccent(accentCode, persist) {
    const target = VALID_ACCENTS.includes(accentCode) ? accentCode : 'en-GB';
    const changed = target !== currentTtsAccent;
    currentTtsAccent = target;
    resetRemoteTtsCircuit();
    if (changed) {
      // Clear manual voice override if it doesn't belong to the newly chosen accent
      const voices = getAvailableEnglishVoices();
      const pinned = voices.find(v => v.voiceURI === currentTtsVoiceURI);
      if (!pinned || !normalizeLangCode(pinned.lang).startsWith(normalizeLangCode(target))) {
        currentTtsVoiceURI = '';
      }
    }
    document.querySelectorAll('[data-set-accent]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setAccent === target);
    });
    const popLabel = document.getElementById('accent-popover-label');
    if (popLabel) {
      const meta = ACCENT_META[target] || ACCENT_META['en-GB'];
      popLabel.textContent = meta.short;
    }
    if (persist !== false) {
      saveUiMemory({ ttsAccent: currentTtsAccent, ttsVoiceURI: currentTtsVoiceURI });
    }
    refreshAudioDiagUi();
    if (changed) {
      if (typeof refreshPwaModalSectionUi === 'function') {
        try { refreshPwaModalSectionUi(); } catch (_e) {}
      }
      if (typeof window !== 'undefined' && typeof window.requestPwaCacheStatus === 'function') {
        try { window.requestPwaCacheStatus(); } catch (_e) {}
      }
    }
  }

  function speakText(text, opts) {
    const rawClean = stripRich(String(text || '')).trim();
    const o = typeof opts === 'number' ? { rate: opts } : (opts && typeof opts === 'object' ? opts : {});
    const accent = VALID_ACCENTS.includes(o.accent) ? o.accent : currentTtsAccent;
    const rate = Number(o.rate) > 0 ? Number(o.rate) : 1.0;

    if (!rawClean && !o.noteId && !o.word) return { ok: false, source: 'none' };
    const synthWasBusy = isSpeechSynthBusy();
    stopAllAudio();
    const mySeq = ++speakSeq;

    const notifyStart = (info) => {
      if (mySeq !== speakSeq) return;
      if (typeof o.onStart === 'function') o.onStart(info || {});
    };
    const notifyEnd = (info) => {
      if (mySeq !== speakSeq) return;
      if (typeof o.onEnd === 'function') o.onEnd(info || {});
    };
    const notifyError = (info) => {
      if (mySeq !== speakSeq) return;
      if (typeof o.onError === 'function') o.onError(info || {});
      else if (typeof o.onEnd === 'function') o.onEnd(info || {});
    };

    const effVol = getEffectiveVolume();
    if (isMasterMuted() || effVol <= 0) {
      if (!o.silent) showToast('当前已静音（点击顶栏音量图标可恢复）');
      notifyError({ source: 'muted', reason: 'muted', muted: true });
      return { ok: false, source: 'muted', muted: true };
    }

    const acquirePlaybackAudioEl = (url) => {
      if (_persistentAudioEl ? _isReusableMediaEl(_persistentAudioEl) : _supportsReusableAudioProto()) {
        const persistent = getPersistentAudioEl();
        if (_isReusableMediaEl(persistent)) {
          if (typeof _detachPersistentAudioListeners === 'function') {
            try { _detachPersistentAudioListeners(); } catch (_e) {}
            _detachPersistentAudioListeners = null;
          }
          try { persistent.pause(); } catch (_e) {}
          persistent.src = url;
          return { audio: persistent, isPersistent: true };
        }
      }
      return { audio: new Audio(url), isPersistent: false };
    };

    // Layer 1a: Manual Local Mounted Audio Folder (MP3/WAV/M4A) — highest priority, 100% offline
    if (!o.forceTts) {
      const localFile = findLocalAudioFile(o.word || rawClean, accent, o.noteId);
      if (localFile) {
        try {
          const url = URL.createObjectURL(localFile);
          const { audio, isPersistent } = acquirePlaybackAudioEl(url);
          applyAudioPlaybackRate(audio, rate);
          audio.volume = effVol;
          audio.muted = isMasterMuted() || effVol <= 0;
          localAudioStore.activeAudioEl = audio;
          localAudioStore.activeObjectUrl = url;
          let cleaned = false;
          const onMeta = () => { if (!cleaned && mySeq === speakSeq) applyAudioPlaybackRate(audio, rate); };
          const onPlaying = () => {
            if (cleaned || mySeq !== speakSeq) return;
            applyAudioPlaybackRate(audio, rate);
            if (isPersistent) _persistentAudioUnlocked = true;
            notifyStart({ source: 'local', fileName: localFile.name });
          };
          const onEnded = () => finish(false);
          const onErr = () => finish(true, 'audio-error');
          const detach = () => {
            if (typeof audio.removeEventListener === 'function') {
              try { audio.removeEventListener('loadedmetadata', onMeta); } catch (_e) {}
              try { audio.removeEventListener('playing', onPlaying); } catch (_e) {}
              try { audio.removeEventListener('ended', onEnded); } catch (_e) {}
              try { audio.removeEventListener('error', onErr); } catch (_e) {}
            }
          };
          const finish = (isErr, reason) => {
            if (cleaned) return;
            cleaned = true;
            detach();
            if (_detachPersistentAudioListeners === detach) _detachPersistentAudioListeners = null;
            if (localAudioStore.activeAudioEl === audio) {
              localAudioStore.activeAudioEl = null;
              localAudioStore.activeObjectUrl = null;
            }
            try { URL.revokeObjectURL(url); } catch (e) {}
            if (isErr) notifyError({ source: 'local', reason: reason || 'error' });
            else notifyEnd({ source: 'local', ok: true });
          };
          if (isPersistent) _detachPersistentAudioListeners = detach;
          audio.addEventListener('loadedmetadata', onMeta);
          audio.addEventListener('playing', onPlaying, { once: true });
          audio.addEventListener('ended', onEnded, { once: true });
          audio.addEventListener('error', onErr, { once: true });
          if (isPersistent && typeof audio.load === 'function') {
            try { audio.load(); } catch (_e) {}
            applyAudioPlaybackRate(audio, rate);
          }
          const p = audio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => { if (isPersistent) _persistentAudioUnlocked = true; }).catch(err => finish(true, (err && err.name) || 'play-blocked'));
          }
          return { ok: true, source: 'local', fileName: localFile.name };
        } catch (e) {}
      }
    }

    const spokenText = o.rawTts ? rawClean : (formatPhraseForTts(rawClean) || rawClean);
    const playClipUrlWithFallback = (clipUrl, sourceTag, metaExtra, onFallback) => {
      if ((typeof Audio === 'undefined' && !_persistentAudioEl) || !clipUrl) {
        if (typeof onFallback === 'function') onFallback('no-audio-ctor');
        return false;
      }
      try {
        const { audio, isPersistent } = acquirePlaybackAudioEl(clipUrl);
        applyAudioPlaybackRate(audio, rate);
        audio.volume = effVol;
        audio.muted = isMasterMuted() || effVol <= 0;
        localAudioStore.activeAudioEl = audio;
        localAudioStore.activeObjectUrl = null;
        let settledClip = false;
        let startedClip = false;
        const onMeta = () => { if (!settledClip && mySeq === speakSeq) applyAudioPlaybackRate(audio, rate); };
        const onPlaying = () => {
          if (settledClip || mySeq !== speakSeq) return;
          applyAudioPlaybackRate(audio, rate);
          startedClip = true;
          if (isPersistent) _persistentAudioUnlocked = true;
          notifyStart({ source: sourceTag, ...(metaExtra || {}) });
        };
        const onEnded = () => finishClip(false);
        const onErr = () => finishClip(true, 'audio-error');
        const detach = () => {
          if (typeof audio.removeEventListener === 'function') {
            try { audio.removeEventListener('loadedmetadata', onMeta); } catch (_e) {}
            try { audio.removeEventListener('playing', onPlaying); } catch (_e) {}
            try { audio.removeEventListener('ended', onEnded); } catch (_e) {}
            try { audio.removeEventListener('error', onErr); } catch (_e) {}
          }
        };
        const finishClip = (isErr, reason) => {
          if (settledClip || mySeq !== speakSeq) return;
          settledClip = true;
          detach();
          if (_detachPersistentAudioListeners === detach) _detachPersistentAudioListeners = null;
          if (localAudioStore.activeAudioEl === audio) {
            localAudioStore.activeAudioEl = null;
          }
          if (isErr && !startedClip && typeof onFallback === 'function') {
            onFallback(reason || 'audio-error');
            return;
          }
          if (isErr) notifyError({ source: sourceTag, reason: reason || 'error', ...(metaExtra || {}) });
          else notifyEnd({ source: sourceTag, ok: true, ...(metaExtra || {}) });
        };
        if (isPersistent) _detachPersistentAudioListeners = detach;
        audio.addEventListener('loadedmetadata', onMeta);
        audio.addEventListener('playing', onPlaying, { once: true });
        audio.addEventListener('ended', onEnded, { once: true });
        audio.addEventListener('error', onErr, { once: true });
        if (isPersistent && typeof audio.load === 'function') {
          try { audio.load(); } catch (_e) {}
          applyAudioPlaybackRate(audio, rate);
        }
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (isPersistent) _persistentAudioUnlocked = true;
          }).catch(err => {
            const nm = (err && err.name) ? String(err.name) : 'play-blocked';
            if (nm === 'NotAllowedError') {
              settledClip = true;
              detach();
              if (_detachPersistentAudioListeners === detach) _detachPersistentAudioListeners = null;
              if (localAudioStore.activeAudioEl === audio) localAudioStore.activeAudioEl = null;
              notifyError({ source: sourceTag, reason: 'not-allowed', ...(metaExtra || {}) });
              return;
            }
            finishClip(true, nm);
          });
        }
        return true;
      } catch (e) {
        if (typeof onFallback === 'function') onFallback('audio-exception');
        return false;
      }
    };

    const tryServerOfflineTtsFallback = (fallbackReason, onGiveUp) => {
      if (!spokenText || spokenText.length > 400 || !canUseLocalServerOfflineTts()) {
        if (typeof onGiveUp === 'function') onGiveUp(fallbackReason);
        return false;
      }
      const apiUrl = `/api/tts?text=${encodeURIComponent(spokenText)}&accent=${encodeURIComponent(accent)}`;
      return playClipUrlWithFallback(apiUrl, 'server-offline-tts', { accent }, () => {
        if (typeof onGiveUp === 'function') onGiveUp(fallbackReason);
      });
    };

    const dispatchBrowserTtsOrServerFallback = () => {
      if (mySeq !== speakSeq) return { ok: false, source: 'canceled' };
      // Layer 2: Browser Web Speech TTS (localService preferred + cold-start online handshake & post-cancel settle)
      if (!supportsTTS || !spokenText) {
        if (spokenText && tryServerOfflineTtsFallback('no-browser-tts', () => {
          if (!supportsTTS && !o.silent) showToast('当前浏览器不支持语音合成，可点「语音体检」（或按 Ctrl+K 搜索）挂载本地音频');
          notifyError({ source: 'none', reason: 'no-browser-tts' });
        })) {
          return { ok: true, source: 'server-offline-tts' };
        }
        if (!supportsTTS && !o.silent) showToast('当前浏览器不支持语音合成，可点「语音体检」（或按 Ctrl+K 搜索）挂载本地音频');
        return { ok: false, source: 'none' };
      }

      let firstVoice = null;
      const notifyTtsFailureToast = (msg) => {
        if (o.silent) return;
        const now = Date.now();
        if ((now - lastTtsFailToastAt) < 4000) return;
        lastTtsFailToastAt = now;
        showToast(msg);
      };
      const failWithServerFallback = (isRemote, isNetOffline, reason) => {
        const crossHit = !o.forceTts ? findAutoAudioEntry(o.word || rawClean, accent, { allowCrossAccentFallback: true }) : null;
        if (crossHit && playClipUrlWithFallback(crossHit.url, 'auto-offline-pack', { accent: crossHit.accent, voice: crossHit.voice, localService: true }, () => {
          tryServerOfflineTtsFallback(reason, () => {
            const hasLocal = Boolean(pickBestVoiceForAccent(accent, { localOnly: true }));
            if (isNetOffline && !hasLocal) notifyTtsFailureToast('当前处于离线状态且系统未装离线英语语音包：请联网，或点「语音体检」（或按 Ctrl+K 搜索）挂载本地音频');
            else notifyTtsFailureToast('当前语音引擎暂无响应：请重试，或点「语音体检」（Ctrl+K）切换音色/挂载本地音频');
            notifyError({ source: 'tts', reason: reason || 'error' });
          });
        })) {
          return;
        }
        if (tryServerOfflineTtsFallback(reason, () => {
          const hasLocal = Boolean(pickBestVoiceForAccent(accent, { localOnly: true }));
          if (isRemote) {
            if (isNetOffline && !hasLocal) {
              notifyTtsFailureToast('当前处于离线状态且系统未装离线英语语音包：请联网，或点「语音体检」（或按 Ctrl+K 搜索）挂载本地音频');
            } else if (!hasLocal) {
              notifyTtsFailureToast('在线英语语音暂无响应，且系统未装离线英语语音包：可点「语音体检」（或按 Ctrl+K 搜索）切换音色或挂载本地音频');
            } else {
              notifyTtsFailureToast('在线英语语音暂无响应：请重试或点「语音体检」（Ctrl+K）切换本机离线音色');
            }
          } else {
            notifyTtsFailureToast('当前语音引擎暂无响应：请重试，或点「语音体检」（Ctrl+K）切换音色/挂载本地音频');
          }
          notifyError({ source: 'tts', reason: reason || (isRemote ? 'remote-unreachable' : 'error') });
        })) {
          return;
        }
      };

      const dispatchTts = (attempt, forceLocalOnly, delayMs) => {
        if (mySeq !== speakSeq) return { ok: false, source: 'canceled' };
        clearSpeakTimers();
        try {
          const u = new SpeechSynthesisUtterance(spokenText);
          u.lang = accent;
          u.rate = rate;
          u.volume = getEffectiveVolume();
          const voice = pickBestVoiceForAccent(accent, { localOnly: Boolean(forceLocalOnly) });
          if (attempt === 0) firstVoice = voice;
          const isRemote = Boolean(voice && !voice.localService);

          if (voice && !(forceLocalOnly && !voice.localService)) {
            u.voice = voice;
            if (voice.lang) u.lang = voice.lang;
          }

          activeUtterance = u;
          let started = false;
          let settled = false;

          const retryOrFail = (reason) => {
            if (settled || mySeq !== speakSeq) return;
            clearSpeakTimers();
            // If browser explicitly blocked autoplay (no user gesture), do not spin retries — report immediately
            if (reason === 'not-allowed') {
              settled = true;
              if (activeUtterance === u) activeUtterance = null;
              notifyError({ source: 'tts', reason });
              return;
            }
            const isNetOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (attempt === 0) {
              let nextForceLocal = Boolean(forceLocalOnly);
              if (isRemote) {
                const localFallback = pickBestVoiceForAccent(accent, { localOnly: true });
                if (localFallback) {
                  remoteTtsUnreachable = true;
                  remoteTtsUnreachableAt = Date.now();
                  nextForceLocal = true;
                  if (!remoteTtsFallbackNotified && !o.silent) {
                    remoteTtsFallbackNotified = true;
                    showToast(`在线语音无响应，已自动切至本机离线语音（${localFallback.name}）`);
                  }
                } else if (isNetOffline) {
                  // Offline with 0 local English voices: skip pointless second cloud retry and try offline fallback immediately
                  settled = true;
                  if (activeUtterance === u) activeUtterance = null;
                  remoteTtsUnreachable = true;
                  remoteTtsUnreachableAt = Date.now();
                  try {
                    if (isSpeechSynthBusy()) {
                      window.speechSynthesis.cancel();
                      lastSynthCancelAt = Date.now();
                    }
                  } catch (e) {}
                  failWithServerFallback(true, true, 'offline-no-local');
                  return;
                } else {
                  nextForceLocal = false;
                }
              }
              settled = true;
              try {
                window.speechSynthesis.cancel();
                lastSynthCancelAt = Date.now();
              } catch (e) {}
              dispatchTts(1, nextForceLocal, 120);
              return;
            }
            settled = true;
            if (activeUtterance === u) activeUtterance = null;
            if (isRemote) {
              remoteTtsUnreachable = true;
              remoteTtsUnreachableAt = Date.now();
            }
            try {
              if (isSpeechSynthBusy()) {
                window.speechSynthesis.cancel();
                lastSynthCancelAt = Date.now();
              }
            } catch (e) {}
            failWithServerFallback(isRemote, isNetOffline, reason);
          };

          u.onstart = () => {
            if (settled || mySeq !== speakSeq || activeUtterance !== u) return;
            started = true;
            clearSpeakTimers();
            if (isRemote) resetRemoteTtsCircuit();
            notifyStart({ source: 'tts', voiceName: voice ? voice.name : '', localService: Boolean(voice && voice.localService) });
          };
          u.onend = () => {
            if (settled || mySeq !== speakSeq || activeUtterance !== u) return;
            settled = true;
            clearSpeakTimers();
            if (activeUtterance === u) activeUtterance = null;
            notifyEnd({ source: 'tts', ok: true, started });
          };
          u.onerror = (ev) => {
            if (settled || mySeq !== speakSeq || activeUtterance !== u) return;
            const errCode = (ev && ev.error) ? String(ev.error) : 'error';
            if (errCode === 'canceled') {
              settled = true;
              clearSpeakTimers();
              if (activeUtterance === u) activeUtterance = null;
              return;
            }
            if (errCode === 'interrupted') {
              if (isRemote && !started) {
                retryOrFail('interrupted');
                return;
              }
              settled = true;
              clearSpeakTimers();
              if (activeUtterance === u) activeUtterance = null;
              if (started) notifyEnd({ source: 'tts', ok: true, started: true, interrupted: true });
              return;
            }
            retryOrFail(errCode);
          };

          const doSpeak = () => {
            if (settled || mySeq !== speakSeq) return;
            try {
              if (window.speechSynthesis.paused) window.speechSynthesis.resume();
              window.speechSynthesis.speak(u);
            } catch (e) {
              retryOrFail('speak-throw');
              return;
            }
            const isNetOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            const watchMs = isRemote
              ? (isNetOffline ? 1500 : (attempt === 0 ? 5500 : 6000))
              : (attempt === 0 ? 2200 : 2500);
            speakWatchdogTimer = setTimeout(() => {
              speakWatchdogTimer = null;
              if (started || settled || mySeq !== speakSeq) return;
              try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (e) {}
              retryOrFail(isRemote ? 'remote-silent-timeout' : 'silent-timeout');
            }, watchMs);
          };

          if (delayMs > 0) {
            pendingSpeakTimer = setTimeout(() => {
              pendingSpeakTimer = null;
              doSpeak();
            }, delayMs);
          } else {
            doSpeak();
          }
          return { ok: true, source: 'tts', voiceName: voice ? voice.name : '', localService: Boolean(voice && voice.localService) };
        } catch (e) {
          activeUtterance = null;
          notifyError({ source: 'tts', reason: 'exception' });
          return { ok: false, source: 'error' };
        }
      };

      const isIosOrTouchGestureStrict = () => {
        try {
          if (typeof navigator !== 'undefined') {
            const ua = navigator.userAgent || '';
            if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)) {
              return true;
            }
          }
          if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
            return true;
          }
        } catch (e) {}
        return false;
      };

      const sinceCancel = lastSynthCancelAt > 0 ? (Date.now() - lastSynthCancelAt) : Infinity;
      const needsSettle = synthWasBusy || sinceCancel < 140;
      const initialDelayMs = (needsSettle && !isIosOrTouchGestureStrict())
        ? Math.max(120, synthWasBusy ? 120 : (140 - sinceCancel))
        : 0;
      const res = dispatchTts(0, false, initialDelayMs);
      return res && res.ok
        ? { ok: true, source: 'tts', voiceName: (firstVoice && firstVoice.name) || res.voiceName || '', localService: Boolean(firstVoice && firstVoice.localService) }
        : res;
    };

    // Layer 1b: Zero-Config Auto-Mounted Offline Audio Pack (audio/<accent>/<h2/hash>.mp3)
    if (!o.forceTts && !autoAudioStore.loaded && !autoAudioStore.loading && !autoAudioStore.failed) {
      ensureAutoAudioManifestLoaded();
    }
    if (!o.forceTts && autoAudioStore.totalFiles > 0) {
      const isNetOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      const autoHit = findAutoAudioEntry(o.word || rawClean, accent, { allowCrossAccentFallback: isNetOfflineNow });
      if (autoHit) {
        const startedAuto = playClipUrlWithFallback(
          autoHit.url,
          'auto-offline-pack',
          { accent: autoHit.accent, voice: autoHit.voice, hash: autoHit.hash, localService: true },
          () => { dispatchBrowserTtsOrServerFallback(); }
        );
        if (startedAuto) {
          return { ok: true, source: 'auto-offline-pack', accent: autoHit.accent, voiceName: autoHit.voice, localService: true };
        }
      }
    }

    return dispatchBrowserTtsOrServerFallback();
  }

  function speakWord(word, opts) {
    const spoken = formatPhraseForTts(word) || String(word || '');
    const o = typeof opts === 'number' ? { rate: opts, word } : { ...(opts || {}), word };
    return speakText(spoken, o);
  }

  // Backward-compatible alias used across trainers & exam modules
  function speakEnglish(text, rateOrOpts) {
    return speakText(text, rateOrOpts);
  }

  // Audio Diagnostics Modal Controller
  const audioDiagModal = document.getElementById('audio-diag-modal');
  function refreshAudioDiagUi() {
    updateLocalAudioBadges();
    const sumEl = document.getElementById('audio-diag-summary');
    const selEl = document.getElementById('audio-voice-select');
    const listEl = document.getElementById('audio-voices-diag-list');
    if (!sumEl && !selEl && !listEl) return;

    const voices = getAvailableEnglishVoices();
    const best = pickBestVoiceForAccent(currentTtsAccent);
    const meta = ACCENT_META[currentTtsAccent] || ACCENT_META['en-GB'];

    if (sumEl) {
      const accAutoCnt = autoAudioStore.counts[currentTtsAccent] || 0;
      const autoMeta = autoAudioStore.accents[currentTtsAccent] || null;
      const autoSummaryBadge = accAutoCnt > 0
        ? `<span class="voice-tag is-local">✅ 已挂载离线语音包 (${accAutoCnt} 条${autoMeta && autoMeta.voice ? ' · ' + escapeHtml(autoMeta.voice) : ''})</span>`
        : (autoAudioStore.totalFiles > 0 ? `<span class="voice-tag is-local">✅ 离线语音包兜底 (${autoAudioStore.totalFiles} 条)</span>` : '');
      if (accAutoCnt > 0) {
        const fbInfo = best ? ` · 新句回退：<code>${escapeHtml(best.name)}</code>` : '';
        sumEl.innerHTML = `当前口音：<strong>${escapeHtml(meta.label)}</strong> · ${autoSummaryBadge}${fbInfo}`;
      } else if (!supportsTTS) {
        sumEl.innerHTML = `${autoSummaryBadge ? autoSummaryBadge + ' · ' : ''}⚠️ 当前环境不支持 Web Speech API，请使用下方「挂载本地音频文件夹」实现完全离线朗读。`;
      } else if (best) {
        const badge = best.localService
          ? '<span class="voice-tag is-local">✅ 本机离线语音</span>'
          : '<span class="voice-tag is-remote">☁️ 在线语音（建议装本机语音包）</span>';
        const isPinned = Boolean(currentTtsVoiceURI && best.voiceURI === currentTtsVoiceURI);
        const matchLabel = isPinned ? '已指定' : '自动命中';
        sumEl.innerHTML = `当前口音：<strong>${escapeHtml(meta.label)}</strong> · ${matchLabel}：<code>${escapeHtml(best.name)}</code> (${escapeHtml(best.lang)}) ${badge}${autoSummaryBadge ? ' ' + autoSummaryBadge : ''}`;
      } else {
        sumEl.innerHTML = `当前口音：<strong>${escapeHtml(meta.label)}</strong> · ${autoSummaryBadge ? autoSummaryBadge + ' · ' : ''}⚠️ 暂未检测到英语语音（请参考下方指引安装系统离线语音包，或挂载本地音频文件夹）。`;
      }
    }

    if (selEl) {
      const accNorm = normalizeLangCode(currentTtsAccent);
      const matching = voices.filter(v => normalizeLangCode(v.lang).startsWith(accNorm));
      const others = voices.filter(v => !normalizeLangCode(v.lang).startsWith(accNorm));
      const optHtml = ['<option value="">自动优选本机离线语音（localService）</option>'];
      if (matching.length) {
        optHtml.push(`<optgroup label="匹配当前口音 (${currentTtsAccent})">`);
        matching.forEach(v => {
          const tag = v.localService ? '[离线]' : '[在线]';
          optHtml.push(`<option value="${escapeHtml(v.voiceURI)}">${escapeHtml(tag + ' ' + v.name + ' (' + v.lang + ')')}</option>`);
        });
        optHtml.push('</optgroup>');
      }
      if (others.length) {
        optHtml.push('<optgroup label="其他英语音色">');
        others.forEach(v => {
          const tag = v.localService ? '[离线]' : '[在线]';
          optHtml.push(`<option value="${escapeHtml(v.voiceURI)}">${escapeHtml(tag + ' ' + v.name + ' (' + v.lang + ')')}</option>`);
        });
        optHtml.push('</optgroup>');
      }
      selEl.innerHTML = optHtml.join('');
      selEl.value = currentTtsVoiceURI || '';
    }

    if (listEl) {
      if (!voices.length) {
        listEl.innerHTML = '<div style="font-size:12px;color:var(--ink-faint);padding:8px;">未检测到本机英语 TTS 语音（部分无头环境或精简系统需先安装系统语音包）。</div>';
      } else {
        const groups = [
          { code: 'en-GB', title: '🇬🇧 英式英语 (en-GB)' },
          { code: 'en-US', title: '🇺🇸 美式英语 (en-US)' },
          { code: 'en-AU', title: '🇦🇺 澳式英语 (en-AU)' },
          { code: 'other', title: '🌐 其他英语变体' }
        ];
        listEl.innerHTML = groups.map(g => {
          const matched = voices.filter(v => {
            const l = normalizeLangCode(v.lang);
            if (g.code === 'other') return !l.startsWith('en-gb') && !l.startsWith('en-us') && !l.startsWith('en-au');
            return l.startsWith(normalizeLangCode(g.code));
          });
          if (!matched.length && g.code === 'other') return '';
          const localCnt = matched.filter(v => v.localService).length;
          return `
            <div class="voice-group-row">
              <div class="voice-group-head">
                <strong>${g.title}</strong>
                <span class="voice-group-stat">${matched.length ? `离线 ${localCnt} / 共 ${matched.length}` : '未安装'}</span>
              </div>
              ${matched.length ? `
                <div class="voice-chips">
                  ${matched.slice(0, 8).map(v => `
                    <span class="voice-chip ${v.localService ? 'is-local' : 'is-remote'}" title="${escapeHtml(v.voiceURI)}">
                      ${v.localService ? '✅' : '☁️'} ${escapeHtml(v.name)}
                    </span>
                  `).join('')}
                  ${matched.length > 8 ? `<span class="voice-chip">+${matched.length - 8} 更多</span>` : ''}
                </div>
              ` : '<div style="font-size:11.5px;color:var(--ink-faint);">本机暂无此口音语音，可在下方系统设置免费下载。</div>'}
            </div>
          `;
        }).join('');
      }
    }
  }

  function openAudioDiagModal() {
    ensureAutoAudioManifestLoaded();
    refreshAudioDiagUi();
    if (audioDiagModal) audioDiagModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function closeAudioDiagModal() {
    if (audioDiagModal) audioDiagModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  if (supportsTTS && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refreshAudioDiagUi);
  } else if (supportsTTS) {
    try { window.speechSynthesis.onvoiceschanged = refreshAudioDiagUi; } catch (e) {}
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', () => {
      resetRemoteTtsCircuit();
      refreshAudioDiagUi();
    });
  }
  // V26.6: Defer /audio/manifest.js off critical first-paint boot; loads on idle or first TTS/audio demand
  // Skip eager idle prefetch on static demo profile (no offline audio pack shipped -> prevents 404/ERR_FILE_NOT_FOUND console error on boot)
  const _isDemoAudioProfile = Boolean(
    (typeof baseData !== 'undefined' && baseData && baseData.meta && baseData.meta.profile === 'demo') ||
    (bootMerged && bootMerged.meta && bootMerged.meta.profile === 'demo')
  );
  if (typeof window !== 'undefined' && window.__IELTS_AUDIO_MANIFEST) {
    ensureAutoAudioManifestLoaded();
  } else if (!_isDemoAudioProfile && typeof window !== 'undefined' && typeof document !== 'undefined' && document.head && typeof document.createElement === 'function') {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => { ensureAutoAudioManifestLoaded(); }, { timeout: 2500 });
    } else if (typeof setTimeout === 'function') {
      setTimeout(() => { ensureAutoAudioManifestLoaded(); }, 900);
    }
  }

  // Persistent Audio State (for Listening Dock)
  const persistentAudioState = {
    url: null,
    name: '',
    speed: 1.0,
    examOnePlayOnly: false,
    playedOnce: false
  };

  // 4-Module Targeted Trainer State
  const supportsMic = typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';
  const savedTimerModes = (savedUi && savedUi.trainerTimerMode && typeof savedUi.trainerTimerMode === 'object')
    ? savedUi.trainerTimerMode
    : {};
  const initTimerMode = m => (['off', 'standard', 'sprint'].includes(savedTimerModes[m]) ? savedTimerModes[m] : 'standard');
  const _bootSnapTr = (bootViewSnap && bootViewSnap.trainers && typeof bootViewSnap.trainers === 'object') ? bootViewSnap.trainers : {};
  const _bootLi = (_bootSnapTr.listening && typeof _bootSnapTr.listening === 'object') ? _bootSnapTr.listening : {};
  const _bootRe = (_bootSnapTr.reading && typeof _bootSnapTr.reading === 'object') ? _bootSnapTr.reading : {};
  const _bootWr = (_bootSnapTr.writing && typeof _bootSnapTr.writing === 'object') ? _bootSnapTr.writing : {};
  const _bootSp = (_bootSnapTr.speaking && typeof _bootSnapTr.speaking === 'object') ? _bootSnapTr.speaking : {};
  const _initDueSize = (bootVal) => {
    const bv = Number(bootVal);
    if ([5, 8, 10].includes(bv)) return bv;
    const sv = Number(savedUi && savedUi.dueChunkSize);
    return [5, 8, 10].includes(sv) ? sv : 8;
  };
  const _initSpFlashSize = (bootVal) => {
    const bv = Number(bootVal);
    if (bootVal !== undefined && bootVal !== null && [5, 8, 10, 0].includes(bv)) return bv;
    const sv = savedUi && savedUi.speakingFlashChunkSize;
    if (sv !== undefined && sv !== null && [5, 8, 10, 0].includes(Number(sv))) return Number(sv);
    return 8;
  };
  const _initDueAhead = (bootVal) => {
    const bv = Number(bootVal);
    return (isFinite(bv) && bv > 0) ? Math.max(0, Math.min(7, Math.round(bv))) : 0;
  };
  const _initDueAheadMode = (bootMode, aheadDays) => (aheadDays > 0 && bootMode === 'tomorrow_only' ? 'tomorrow_only' : 'combined');
  const VALID_SPEAKING_FLASH_SOURCES = ['due', 'pack', 'clinic', 'shadow'];
  const trainerState = {
    listening: {
      source: 'starter60',
      starterBatch: '0-20',
      packId: null,
      customErrorItems: [],
      dueChunkSize: _initDueSize(_bootLi.dueChunkSize),
      dueChunkIdx: typeof _bootLi.dueChunkIdx === 'number' && _bootLi.dueChunkIdx >= 0 ? _bootLi.dueChunkIdx : 0,
      dueIncludeBuffered: Boolean(_bootLi.dueIncludeBuffered),
      dueAheadDays: _initDueAhead(_bootLi.dueAheadDays),
      dueAheadMode: _initDueAheadMode(_bootLi.dueAheadMode, _initDueAhead(_bootLi.dueAheadDays)),
      dueFullPool: [],
      dueChunks: [],
      speed: 1.0,
      showHintCn: false,
      queue: [],
      checked: false,
      lastInput: '',
      lastOk: false,
      lastVariantNote: '',
      lastTiming: null,
      timerMode: initTimerMode('listening'),
      roundTimeSum: 0,
      roundTimeCount: 0,
      roundTimedOut: 0,
      sessionRight: 0,
      sessionTotal: 0,
      history: [],
      reviewPos: -1,
      previewOpen: false,
      previewHideCn: true,
      _checkedAt: 0
    },
    reading: {
      mode: 'vocab',
      subMode: 'mcq',
      source: 'pack',
      packId: null,
      dueChunkSize: _initDueSize(_bootRe.dueChunkSize),
      dueChunkIdx: typeof _bootRe.dueChunkIdx === 'number' && _bootRe.dueChunkIdx >= 0 ? _bootRe.dueChunkIdx : 0,
      dueIncludeBuffered: Boolean(_bootRe.dueIncludeBuffered),
      dueAheadDays: _initDueAhead(_bootRe.dueAheadDays),
      dueAheadMode: _initDueAheadMode(_bootRe.dueAheadMode, _initDueAhead(_bootRe.dueAheadDays)),
      dueFullPool: [],
      dueChunks: [],
      items: [],
      idx: 0,
      mcqOptions: [],
      mcqPicked: null,
      flipped: false,
      lastTiming: null,
      timerMode: initTimerMode('reading'),
      roundTimeSum: 0,
      roundTimeCount: 0,
      roundTimedOut: 0,
      history: {},
      maxReachedIdx: 0,
      previewOpen: false,
      previewHideCn: true,
      _checkedAt: 0,
      matchPool: [],
      matchRound: [],
      matchRightOrder: [],
      selLeft: null,
      selRight: null,
      matchedIds: new Set(),
      mismatchPair: null,
      matchErrors: 0,
      matchResetTimer: null,
      matchRoundToken: 0,
      matchTiming: null,
      blindIdx: 0,
      blindRevealed: false,
      blindTiming: null
    },
    writing: {
      mode: 'collocation',
      source: 'pack',
      packId: null,
      dueChunkSize: _initDueSize(_bootWr.dueChunkSize),
      dueIncludeBuffered: Boolean(_bootWr.dueIncludeBuffered),
      dueAheadDays: _initDueAhead(_bootWr.dueAheadDays),
      dueAheadMode: _initDueAheadMode(_bootWr.dueAheadMode, _initDueAhead(_bootWr.dueAheadDays)),
      items: [],
      idx: 0,
      checked: false,
      lastInput: '',
      lastOk: false,
      lastGrammarNote: '',
      lastTiming: null,
      timerMode: initTimerMode('writing'),
      roundTimeSum: 0,
      roundTimeCount: 0,
      roundTimedOut: 0,
      synonymHit: null,
      showHint: false,
      hintLevel: 0,
      alwaysShowHint: Boolean(savedUi.writeAlwaysHint),
      exampleIdx: 0,
      history: {},
      maxReachedIdx: 0,
      previewOpen: false,
      previewHideCn: true,
      _checkedAt: 0,
      transIdx: 0,
      transDraft: '',
      transRevealed: false,
      transShowHint: false,
      transTiming: null
    },
    speaking: {
      mode: _bootSp.mode === 'studio' ? 'studio' : 'flash',
      flashSource: VALID_SPEAKING_FLASH_SOURCES.includes(_bootSp.flashSource) ? _bootSp.flashSource : 'pack',
      flashPackId: _bootSp.flashPackId || null,
      flashChunkSize: _initSpFlashSize(_bootSp.flashChunkSize),
      flashChunkIdx: typeof _bootSp.flashChunkIdx === 'number' && _bootSp.flashChunkIdx >= 0 ? _bootSp.flashChunkIdx : 0,
      flashIdx: typeof _bootSp.flashIdx === 'number' && _bootSp.flashIdx >= 0 ? _bootSp.flashIdx : 0,
      flashRevealed: false,
      flashPreviewOpen: typeof _bootSp.flashPreviewOpen === 'boolean' ? _bootSp.flashPreviewOpen : true,
      flashPreviewHideEn: typeof _bootSp.flashPreviewHideEn === 'boolean' ? _bootSp.flashPreviewHideEn : true,
      flashRetryQueue: [],
      flashSessionDone: false,
      flashDueIncludeBuffered: Boolean(_bootSp.flashDueIncludeBuffered),
      dueAheadDays: _bootSp.flashSource === 'due' ? _initDueAhead(_bootSp.dueAheadDays) : 0,
      dueAheadMode: _bootSp.flashSource === 'due' ? _initDueAheadMode(_bootSp.dueAheadMode, _initDueAhead(_bootSp.dueAheadDays)) : 'combined',
      flashFullPool: [],
      flashChunks: [],
      flashItems: [],
      flashRoundStats: { fast: 0, fuzzy: 0, forgot: 0, total: 0 },
      flashHistory: [],
      flashResumeInfo: null,
      _flashBootCurWord: typeof _bootSp.flashCurWord === 'string' ? _bootSp.flashCurWord : null,
      _flashBootRestored: Boolean(_bootSp && Object.keys(_bootSp).length > 0),
      cardIdx: 0,
      activeCardId: null,
      qIdx: 0,
      includeStarters: false,
      packId: null,
      phraseSource: 'topic',
      _phraseSourceExplicit: false,
      _isFlashHandoff: false,
      activePhrases: [],
      usedPhrases: new Set(),
      manualUsedPhrases: new Set(),
      autoUsedPhrasesBySlot: {},
      wrongRetryMap: {},
      showPhraseCn: true,
      practiceMode: 'shadow',
      shadowStanceIdx: 0,
      shadowCloze: false,
      shadowPeeked: new Set(),
      blindListen: true,
      qTextRevealed: false,
      hintsOpen: false,
      previewOpen: false,
      previewHideCn: true,
      studyTab: 'models',
      studyDrawerOpen: false,
      prepNotes: {},
      transcripts: {},
      acousticBySlot: {},
      localDiagBySlot: {},
      recordedSlots: {},
      autoChain: false,
      phase: 'speak',
      timerMode: 'down',
      timerPreset: 30,
      timerLeft: 30,
      timerElapsed: 0,
      timerOvertime: 0,
      speakSecTarget: 120,
      timerRunning: false,
      timerHandle: null,
      _timerLinkedToRec: false,
      isRecording: false,
      recSeconds: 0,
      recTimerHandle: null,
      mediaRecorder: null,
      mediaStream: null,
      recChunks: [],
      recAudioUrl: null,
      recAudioBlob: null,
      recAudioExt: 'webm',
      recAudioTopicId: null,
      recError: '',
      asrEnabled: true,
      _speechRec: null,
      _audioCtx: null,
      _analyserTimer: null,
      _acousticLive: null,
      _recSessionSeq: 0,
      _preloadSeq: 0,
      _wasTimerRunningBeforeExit: false,
      selfRatings: { fc: 7.0, lr: 7.0, gra: 7.0, pr: 7.0 }
    }
  };

  function getAudioExtFromMime(mimeType) {
    const m = String(mimeType || '').toLowerCase();
    if (/wav/.test(m)) return 'wav';
    if (/mp4|m4a|aac/.test(m)) return 'mp4';
    return 'webm';
  }

  // Official CD-IELTS Exam Mode State
  const examState = {
    active: false,
    module: null,
    scope: 'single',
    mode: 'exam',
    tasks: [],
    taskIdx: 0,
    answers: {},
    flags: new Set(),
    struckOptions: new Set(),
    activeQKey: null,
    timerSeconds: 0,
    timerTotal: 0,
    timerRunning: false,
    timerHidden: false,
    timerHandle: null,
    startedAt: 0,
    splitPct: Number(savedUi.examSplitPct) || 50,
    writingSpellcheck: false,
    customWritingPrompt: '',
    customWritingTarget: 250,
    replayMeta: null,
    lastSubmittedResult: null
  };

  let _viewSnapTimer = null;
  let _viewSnapPending = false;

  function saveViewSnapshot() {
    if (_viewSnapTimer !== null) {
      clearTimeout(_viewSnapTimer);
      _viewSnapTimer = null;
    }
    _viewSnapPending = false;
    if (suppressViewSnapOnUnload) return null;
    try {
      const searchEl = typeof document !== 'undefined' ? document.getElementById('search-input') : null;
      const statusEl = typeof document !== 'undefined' ? document.getElementById('status-filter') : null;
      const tagEl = typeof document !== 'undefined' ? document.getElementById('tag-filter') : null;

      const packsSnap = {};
      MODULE_ORDER.forEach(m => {
        const ui = packUiState && packUiState[m];
        if (!ui) return;
        packsSnap[m] = {
          tier: ui.tier || 'all',
          partId: ui.partId || null,
          partPage: Number(ui.partPage) || 0,
          query: String(ui.query || ''),
          hideMeaning: Boolean(ui.hideMeaning),
          manualTierLock: Boolean(ui.manualTierLock),
          _manualPartPick: Boolean(ui._manualPartPick),
          masteryFilter: ui.masteryFilter || 'all'
        };
      });

      const kbSnap = {};
      if (typeof kbFilterState !== 'undefined' && kbFilterState) {
        MODULE_ORDER.forEach(m => {
          const kf = kbFilterState[m];
          if (kf) kbSnap[m] = { tag: kf.tag || 'all', pinnedOnly: Boolean(kf.pinnedOnly) };
        });
      }

      const lSt = trainerState.listening;
      const rSt = trainerState.reading;
      const wSt = trainerState.writing;
      const sSt = trainerState.speaking;

      const trainersSnap = {
        listening: {
          source: lSt.source || 'starter60',
          starterBatch: lSt.starterBatch || '0-20',
          packId: lSt.packId || null,
          dueChunkSize: [5, 8, 10].includes(Number(lSt.dueChunkSize)) ? Number(lSt.dueChunkSize) : 8,
          dueChunkIdx: Number(lSt.dueChunkIdx) || 0,
          dueIncludeBuffered: Boolean(lSt.dueIncludeBuffered),
          dueAheadDays: lSt.source === 'due' ? Math.max(0, Math.min(7, Math.round(Number(lSt.dueAheadDays) || 0))) : 0,
          dueAheadMode: (lSt.source === 'due' && (Number(lSt.dueAheadDays) || 0) > 0 && lSt.dueAheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined',
          manualSourceLock: Boolean(lSt.manualSourceLock),
          showHintCn: Boolean(lSt.showHintCn),
          previewOpen: Boolean(lSt.previewOpen),
          previewHideCn: lSt.previewHideCn !== false,
          _isReadyLobby: Boolean(lSt._isReadyLobby),
          curWord: (Array.isArray(lSt.queue) && lSt.queue[0] && lSt.queue[0].w) ? lSt.queue[0].w : null
        },
        reading: {
          mode: rSt.mode || 'vocab',
          subMode: rSt.subMode || 'mcq',
          source: rSt.source || 'pack',
          packId: rSt.packId || null,
          dueChunkSize: [5, 8, 10].includes(Number(rSt.dueChunkSize)) ? Number(rSt.dueChunkSize) : 8,
          dueChunkIdx: Number(rSt.dueChunkIdx) || 0,
          dueIncludeBuffered: Boolean(rSt.dueIncludeBuffered),
          dueAheadDays: rSt.source === 'due' ? Math.max(0, Math.min(7, Math.round(Number(rSt.dueAheadDays) || 0))) : 0,
          dueAheadMode: (rSt.source === 'due' && (Number(rSt.dueAheadDays) || 0) > 0 && rSt.dueAheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined',
          manualSourceLock: Boolean(rSt.manualSourceLock),
          idx: Number(rSt.idx) || 0,
          curWord: (Array.isArray(rSt.items) && rSt.items[rSt.idx] && rSt.items[rSt.idx].w) ? rSt.items[rSt.idx].w : null,
          blindIdx: Number(rSt.blindIdx) || 0,
          previewOpen: Boolean(rSt.previewOpen),
          previewHideCn: rSt.previewHideCn !== false,
          _isReadyLobby: Boolean(rSt._isReadyLobby)
        },
        writing: {
          mode: wSt.mode || 'collocation',
          source: wSt.source || 'pack',
          packId: wSt.packId || null,
          dueChunkSize: [5, 8, 10].includes(Number(wSt.dueChunkSize)) ? Number(wSt.dueChunkSize) : 8,
          dueIncludeBuffered: Boolean(wSt.dueIncludeBuffered),
          dueAheadDays: wSt.source === 'due' ? Math.max(0, Math.min(7, Math.round(Number(wSt.dueAheadDays) || 0))) : 0,
          dueAheadMode: (wSt.source === 'due' && (Number(wSt.dueAheadDays) || 0) > 0 && wSt.dueAheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined',
          manualSourceLock: Boolean(wSt.manualSourceLock),
          chunkSize: typeof wSt.chunkSize === 'number' ? wSt.chunkSize : 5,
          chunkIdx: Number(wSt.chunkIdx) || 0,
          idx: Number(wSt.idx) || 0,
          curWord: (Array.isArray(wSt.items) && wSt.items[wSt.idx] && wSt.items[wSt.idx].w) ? wSt.items[wSt.idx].w : null,
          transIdx: Number(wSt.transIdx) || 0,
          previewOpen: Boolean(wSt.previewOpen),
          previewHideCn: wSt.previewHideCn !== false,
          _isReadyLobby: Boolean(wSt._isReadyLobby)
        },
        speaking: {
          mode: sSt.mode === 'studio' ? 'studio' : 'flash',
          flashSource: VALID_SPEAKING_FLASH_SOURCES.includes(sSt.flashSource) ? sSt.flashSource : 'pack',
          flashPackId: sSt.flashPackId || null,
          flashChunkSize: [5, 8, 10, 0].includes(Number(sSt.flashChunkSize)) ? Number(sSt.flashChunkSize) : 8,
          flashChunkIdx: Number(sSt.flashChunkIdx) || 0,
          flashIdx: Number(sSt.flashIdx) || 0,
          flashPreviewOpen: Boolean(sSt.flashPreviewOpen),
          flashPreviewHideEn: sSt.flashPreviewHideEn !== false,
          flashDueIncludeBuffered: Boolean(sSt.flashDueIncludeBuffered),
          dueAheadDays: sSt.flashSource === 'due' ? Math.max(0, Math.min(7, Math.round(Number(sSt.dueAheadDays) || 0))) : 0,
          dueAheadMode: (sSt.flashSource === 'due' && (Number(sSt.dueAheadDays) || 0) > 0 && sSt.dueAheadMode === 'tomorrow_only') ? 'tomorrow_only' : 'combined',
          flashCurWord: (Array.isArray(sSt.flashItems) && sSt.flashItems[sSt.flashIdx] && sSt.flashItems[sSt.flashIdx].w)
            ? sSt.flashItems[sSt.flashIdx].w
            : (sSt._flashBootCurWord || null),
          cardIdx: Number(sSt.cardIdx) || 0,
          activeCardId: sSt.activeCardId || null,
          qIdx: Number(sSt.qIdx) || 0,
          includeStarters: Boolean(sSt.includeStarters),
          packId: sSt.packId || null,
          manualSourceLock: Boolean(sSt.manualSourceLock),
          phraseSource: sSt._isFlashHandoff ? 'topic' : (sSt.phraseSource || 'topic'),
          phraseSourceExplicit: Boolean(!sSt._isFlashHandoff && sSt._phraseSourceExplicit),
          showPhraseCn: sSt.showPhraseCn !== false,
          practiceMode: sSt.practiceMode || 'shadow',
          shadowStanceIdx: Number(sSt.shadowStanceIdx) || 0,
          blindListen: sSt.blindListen !== false,
          previewOpen: Boolean(sSt.previewOpen),
          previewHideCn: sSt.previewHideCn !== false,
          _isReadyLobby: Boolean(sSt._isReadyLobby),
          studyTab: sSt.studyTab || 'models',
          studyDrawerOpen: Boolean(sSt.studyDrawerOpen)
        }
      };

      const mockSnap = typeof getCdIeltsViewSnapshot === 'function'
        ? getCdIeltsViewSnapshot()
        : (typeof window !== 'undefined' && typeof window.getCdIeltsViewSnapshot === 'function'
            ? window.getCdIeltsViewSnapshot()
            : (typeof window !== 'undefined' && window._pendingCdIeltsViewSnap ? window._pendingCdIeltsViewSnap : null));

      const legacyExamSnap = (!(mockSnap && mockSnap.activeSession) && typeof examState !== 'undefined' && examState && examState.active)
        ? {
            active: true,
            module: examState.module,
            scope: examState.scope || 'bundle',
            noteId: (examState.tasks && examState.tasks[examState.taskIdx] && examState.tasks[examState.taskIdx].id)
              || (examState.tasks && examState.tasks[0] && examState.tasks[0].id)
              || null
          }
        : null;

      const snap = {
        v: 1,
        mod: currentModule,
        view: currentView,
        scrollY: Math.round((typeof window !== 'undefined' && (window.scrollY || window.pageYOffset)) || 0),
        notes: {
          q: searchEl ? String(searchEl.value || '') : '',
          status: statusEl ? String(statusEl.value || 'all') : 'all',
          tag: tagEl ? String(tagEl.value || 'all') : 'all'
        },
        kb: kbSnap,
        packs: packsSnap,
        trainers: trainersSnap,
        mock: mockSnap,
        legacyExam: legacyExamSnap
      };
      localStorage.setItem(VIEW_SNAP_KEY, JSON.stringify(snap));
      return snap;
    } catch (e) {
      return null;
    }
  }
  if (typeof window !== 'undefined') window.saveViewSnapshot = saveViewSnapshot;

  function scheduleViewSnapshot(delayMs) {
    if (suppressViewSnapOnUnload) return;
    const wait = (typeof delayMs === 'number' && isFinite(delayMs) && delayMs >= 0) ? delayMs : 400;
    _viewSnapPending = true;
    if (_viewSnapTimer !== null) clearTimeout(_viewSnapTimer);
    _viewSnapTimer = setTimeout(() => {
      _viewSnapTimer = null;
      if (_viewSnapPending) {
        _viewSnapPending = false;
        saveViewSnapshot();
      }
    }, wait);
  }
  if (typeof window !== 'undefined') window.scheduleViewSnapshot = scheduleViewSnapshot;

  function flushScheduledViewSnapshot() {
    if (_viewSnapTimer !== null) {
      clearTimeout(_viewSnapTimer);
      _viewSnapTimer = null;
    }
    if (_viewSnapPending) {
      _viewSnapPending = false;
      saveViewSnapshot();
    }
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', flushScheduledViewSnapshot);
    window.addEventListener('beforeunload', flushScheduledViewSnapshot);
  }

  function stopSpeakingTelemetry(sp) {
    const s = sp || trainerState.speaking;
    if (!s) return;
    if (s._analyserTimer) {
      clearInterval(s._analyserTimer);
      s._analyserTimer = null;
    }
    if (s._audioCtx) {
      try { s._audioCtx.close(); } catch (e) {}
      s._audioCtx = null;
    }
    if (s._speechRec) {
      try {
        s._speechRec.onresult = null;
        s._speechRec.onerror = null;
        s._speechRec.onend = null;
        s._speechRec.stop();
      } catch (e) {}
      s._speechRec = null;
    }
  }

  function cleanupSpeakingResources(opts) {
    const sp = trainerState.speaking;
    const keepUsed = Boolean(opts && opts.keepUsedPhrases);
    sp._recSessionSeq = (sp._recSessionSeq || 0) + 1;
    // Clear any in-flight local-asr-loading/armed slot states invalidated by _recSessionSeq bump (prevents Q1->Q2->Q1 frozen spinner)
    if (sp.asrStatus === 'local-asr-loading' || sp.asrStatus === 'local-asr-armed') {
      sp.asrStatus = 'idle';
      sp.asrErrorCode = '';
    }
    if (sp.asrStatusBySlot && typeof sp.asrStatusBySlot === 'object') {
      Object.keys(sp.asrStatusBySlot).forEach(sk => {
        if (sp.asrStatusBySlot[sk] === 'local-asr-loading' || sp.asrStatusBySlot[sk] === 'local-asr-armed') {
          const hasTr = Boolean(sp.transcripts && String(sp.transcripts[sk] || '').trim());
          sp.asrStatusBySlot[sk] = hasTr ? 'ok' : 'idle';
          if (sp.asrErrorCodeBySlot) sp.asrErrorCodeBySlot[sk] = '';
        }
      });
    }
    sp._preloadSeq = (sp._preloadSeq || 0) + 1;
    sp._preloadedSlotKey = null;
    sp._wasTimerRunningBeforeExit = false;
    sp._timerLinkedToRec = false;
    sp.timerOvertime = 0;
    stopSpeakingTelemetry(sp);
    if (sp.timerHandle) {
      clearInterval(sp.timerHandle);
      sp.timerHandle = null;
      sp.timerRunning = false;
    }
    if (sp.recTimerHandle) {
      clearInterval(sp.recTimerHandle);
      sp.recTimerHandle = null;
    }
    if (sp.mediaRecorder && sp.mediaRecorder.state !== 'inactive') {
      try {
        sp.mediaRecorder.ondataavailable = null;
        sp.mediaRecorder.onstop = null;
        sp.mediaRecorder.stop();
      } catch (e) {}
    }
    if (sp.mediaStream) {
      try { sp.mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      sp.mediaStream = null;
    }
    sp.isRecording = false;
    sp.recSeconds = 0;
    if (!keepUsed) {
      if (sp.usedPhrases && typeof sp.usedPhrases.clear === 'function') {
        sp.usedPhrases.clear();
      } else {
        sp.usedPhrases = new Set();
      }
      if (sp.manualUsedPhrases && typeof sp.manualUsedPhrases.clear === 'function') {
        sp.manualUsedPhrases.clear();
      } else {
        sp.manualUsedPhrases = new Set();
      }
      sp.autoUsedPhrasesBySlot = {};
    }
    if (sp.recAudioUrl) {
      try { URL.revokeObjectURL(sp.recAudioUrl); } catch (e) {}
      sp.recAudioUrl = null;
    }
    sp.recAudioBlob = null;
    sp.recAudioTopicId = null;
    const recAudioEl = document.getElementById('speak-rec-audio');
    if (recAudioEl) {
      try {
        recAudioEl.pause();
        recAudioEl.removeAttribute('src');
        recAudioEl.load();
      } catch (e) {}
    }
  }

  function stopExamTimer() {
    if (examState.timerHandle) {
      clearInterval(examState.timerHandle);
      examState.timerHandle = null;
    }
    examState.timerRunning = false;
  }

  // =========================================================================
  // 3-State Collapsible Sidebar (Expanded 256px <-> Mini 60px <-> Hidden 0px)
  // =========================================================================
  const appShellEl = document.getElementById('app-shell');
  let sidebarMode = ['expanded', 'mini', 'hidden'].includes(savedUi.sidebarMode) ? savedUi.sidebarMode : 'expanded';
  if (sidebarMode === 'hidden') sidebarMode = 'expanded';
  let preExamSidebarMode = sidebarMode;

  function applySidebarMode(mode, persist) {
    const valid = ['expanded', 'mini', 'hidden'];
    const target = valid.includes(mode) ? mode : 'expanded';
    sidebarMode = target;
    if (appShellEl) appShellEl.setAttribute('data-sidebar', target);
    document.body.classList.toggle('sidebar-is-hidden', target === 'hidden');
    if (persist && target !== 'hidden') {
      saveUiMemory({ sidebarMode: target });
    }
  }

  function isNarrowViewportSidebarLocked() {
    return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 860;
  }

  function toggleSidebarMode() {
    if (isNarrowViewportSidebarLocked()) return;
    if (sidebarMode === 'hidden') {
      applySidebarMode(preExamSidebarMode || 'expanded', !examState.active);
    } else if (sidebarMode === 'expanded') {
      applySidebarMode('mini', true);
    } else {
      applySidebarMode('expanded', true);
    }
  }

  applySidebarMode(sidebarMode, false);

  const btnSidebarToggle = document.getElementById('btn-sidebar-toggle');
  if (btnSidebarToggle) btnSidebarToggle.addEventListener('click', toggleSidebarMode);
  const btnSidebarReopen = document.getElementById('btn-sidebar-reopen');
  if (btnSidebarReopen) btnSidebarReopen.addEventListener('click', () => applySidebarMode(preExamSidebarMode || 'expanded', false));

  function isCdExamOverlayOpen() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return false;
    const ov = document.getElementById('cd-exam-overlay');
    if (!ov) return false;
    return Boolean(
      ov.isConnected === true ||
      ov.parentNode ||
      ov.className ||
      ov.innerHTML ||
      !document.getElementById('__if_cd_probe_absent__')
    );
  }

  function isAnyExamActive() {
    return Boolean((typeof examState !== 'undefined' && examState && examState.active) || isCdExamOverlayOpen());
  }

  // =========================================================================
  // Lightweight Modal Focus Trap + Focus Restore & Unified Confirm Dialog
  // =========================================================================
  const MODAL_FOCUSABLE_SELECTOR = 'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  const _modalFocusStack = [];

  function _isElemVisibleForFocus(el) {
    if (!el || el.disabled) return false;
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
    if (typeof el.closest === 'function' && el.closest('[hidden], [style*="display:none"], [style*="display: none"]')) {
      return false;
    }
    if (typeof HTMLElement !== 'undefined' && el instanceof HTMLElement) {
      if (el.offsetParent === null && el !== document.activeElement) return false;
    }
    return true;
  }

  function getModalFocusableElements(modalEl) {
    if (!modalEl || typeof modalEl.querySelectorAll !== 'function') return [];
    const list = Array.from(modalEl.querySelectorAll(MODAL_FOCUSABLE_SELECTOR));
    return list.filter(_isElemVisibleForFocus);
  }

  function getTopOpenModal() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return null;
    const confirmEl = document.getElementById('folio-confirm-modal');
    if (confirmEl && confirmEl.classList && confirmEl.classList.contains('open')) return confirmEl;
    for (let i = _modalFocusStack.length - 1; i >= 0; i--) {
      const m = _modalFocusStack[i] && _modalFocusStack[i].modalEl;
      if (m && m.classList && m.classList.contains('open')) return m;
    }
    const openList = Array.from(document.querySelectorAll('.modal-backdrop.open'));
    return openList.length ? openList[openList.length - 1] : null;
  }

  function _onModalOpenedFocus(modalEl, preferredEl) {
    if (!modalEl) return;
    const prev = (typeof document !== 'undefined' && document.activeElement && !modalEl.contains(document.activeElement))
      ? document.activeElement
      : null;
    const existingIdx = _modalFocusStack.findIndex(x => x.modalEl === modalEl);
    if (existingIdx >= 0) {
      _modalFocusStack.splice(existingIdx, 1);
    }
    _modalFocusStack.push({ modalEl, returnEl: prev });
    const applyFocus = () => {
      if (!modalEl.classList || !modalEl.classList.contains('open')) return;
      if (preferredEl && modalEl.contains(preferredEl) && _isElemVisibleForFocus(preferredEl)) {
        try { preferredEl.focus(); } catch (e) {}
        return;
      }
      if (typeof document !== 'undefined' && document.activeElement && modalEl.contains(document.activeElement) && document.activeElement !== modalEl) {
        return;
      }
      const focusables = getModalFocusableElements(modalEl);
      if (focusables.length) {
        try { focusables[0].focus(); } catch (e) {}
      }
    };
    if (typeof setTimeout === 'function') setTimeout(applyFocus, 20);
    else applyFocus();
  }

  function _onModalClosedFocus(modalEl) {
    if (!modalEl) return;
    const idx = _modalFocusStack.findIndex(x => x.modalEl === modalEl);
    if (idx < 0) return;
    const entry = _modalFocusStack.splice(idx, 1)[0];
    const target = entry && entry.returnEl;
    const stillOpen = getTopOpenModal();
    if (stillOpen) {
      if (target && typeof stillOpen.contains === 'function' && stillOpen.contains(target) && typeof target.focus === 'function') {
        try { target.focus(); } catch (e) {}
      }
      return;
    }
    if (target && typeof target.focus === 'function' && (target.isConnected !== false)) {
      try { target.focus(); } catch (e) {}
    }
  }

  (function attachModalFocusObserverOnce() {
    if (typeof document === 'undefined' || typeof MutationObserver !== 'function') return;
    if (typeof document.querySelectorAll !== 'function') return;
    const modals = document.querySelectorAll('.modal-backdrop');
    if (!modals || !modals.length) return;
    const prevOpenMap = new WeakMap();
    modals.forEach(m => {
      prevOpenMap.set(m, Boolean(m.classList && m.classList.contains('open')));
      const mo = new MutationObserver(() => {
        const nowOpen = Boolean(m.classList && m.classList.contains('open'));
        const wasOpen = Boolean(prevOpenMap.get(m));
        if (nowOpen === wasOpen) return;
        prevOpenMap.set(m, nowOpen);
        if (nowOpen) _onModalOpenedFocus(m, null);
        else _onModalClosedFocus(m);
      });
      mo.observe(m, { attributes: true, attributeFilter: ['class'] });
    });
  })();

  if (typeof window !== 'undefined') {
    window.folioFocusTrap = {
      getFocusable: getModalFocusableElements,
      getTopOpenModal,
      activate: _onModalOpenedFocus,
      deactivate: _onModalClosedFocus
    };
  }

  // Unified Non-Exam Confirm Modal (#folio-confirm-modal)
  let _confirmDialogPending = null;
  let _confirmDialogBound = false;

  function closeConfirmDialog(confirmed) {
    const pending = _confirmDialogPending;
    _confirmDialogPending = null;
    const modal = typeof document !== 'undefined' ? document.getElementById('folio-confirm-modal') : null;
    if (modal && modal.classList) modal.classList.remove('open');
    _onModalClosedFocus(modal);
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
    if (pending) {
      const ok = Boolean(confirmed);
      try {
        if (ok && typeof pending.onConfirm === 'function') pending.onConfirm();
        else if (!ok && typeof pending.onCancel === 'function') pending.onCancel();
      } catch (e) {}
      pending.resolve(ok);
    }
  }

  function showConfirmDialog(message, opts) {
    const o = typeof opts === 'function' ? { onConfirm: opts } : ((opts && typeof opts === 'object') ? opts : {});
    const msg = String(message || '');
    const modal = typeof document !== 'undefined' ? document.getElementById('folio-confirm-modal') : null;
    const okBtn = typeof document !== 'undefined' ? document.getElementById('btn-folio-confirm-ok') : null;
    const hasInteractiveModal = Boolean(
      modal && okBtn && typeof modal.contains === 'function' && modal.contains(okBtn)
    );
    if (!hasInteractiveModal) {
      const ok = (typeof window !== 'undefined' && typeof window.confirm === 'function') ? Boolean(window.confirm(msg)) : true;
      try {
        if (ok && typeof o.onConfirm === 'function') o.onConfirm();
        else if (!ok && typeof o.onCancel === 'function') o.onCancel();
      } catch (e) {}
      return Promise.resolve(ok);
    }
    if (_confirmDialogPending) {
      closeConfirmDialog(false);
    }
    const titleEl = document.getElementById('folio-confirm-title');
    const msgEl = document.getElementById('folio-confirm-message');
    const cancelBtn = document.getElementById('btn-folio-confirm-cancel');
    const closeBtn = document.getElementById('btn-close-folio-confirm');
    if (titleEl) titleEl.textContent = o.title || '确认操作';
    if (msgEl) msgEl.textContent = msg;
    if (okBtn) {
      okBtn.textContent = o.confirmText || o.okText || '确认';
      if (okBtn.classList) {
        okBtn.classList.toggle('btn-danger', Boolean(o.danger));
        okBtn.classList.toggle('btn-primary', !o.danger);
      }
    }
    if (cancelBtn) cancelBtn.textContent = o.cancelText || '取消';

    if (!_confirmDialogBound) {
      _confirmDialogBound = true;
      if (okBtn) okBtn.addEventListener('click', () => closeConfirmDialog(true));
      if (cancelBtn) cancelBtn.addEventListener('click', () => closeConfirmDialog(false));
      if (closeBtn) closeBtn.addEventListener('click', () => closeConfirmDialog(false));
      modal.addEventListener('click', e => {
        if (e.target === modal) closeConfirmDialog(false);
      });
    }

    return new Promise(resolve => {
      _confirmDialogPending = {
        resolve,
        onConfirm: o.onConfirm,
        onCancel: o.onCancel
      };
      modal.classList.add('open');
      if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
      _onModalOpenedFocus(modal, o.danger && cancelBtn ? cancelBtn : (okBtn || cancelBtn));
    });
  }
  if (typeof window !== 'undefined') {
    window.showConfirmDialog = showConfirmDialog;
    window.closeConfirmDialog = closeConfirmDialog;
  }

  // Global Sidebar Collapse Shortcuts ('[' / 'Ctrl+\'), Modal Tab Focus Loop & Topmost Esc
  document.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      const topModal = getTopOpenModal();
      if (topModal) {
        const focusables = getModalFocusableElements(topModal);
        if (!focusables.length) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (!topModal.contains(active)) {
          e.preventDefault();
          try { (e.shiftKey ? last : first).focus(); } catch (err) {}
          return;
        }
        if (e.shiftKey && active === first) {
          e.preventDefault();
          try { last.focus(); } catch (err) {}
          return;
        }
        if (!e.shiftKey && active === last) {
          e.preventDefault();
          try { first.focus(); } catch (err) {}
          return;
        }
      }
      return;
    }

    if (isEscapeLikeKey(e)) {
      if (e.__folioEscHandled) return;
      const confirmModalEl = document.getElementById('folio-confirm-modal');
      if (confirmModalEl && confirmModalEl.classList.contains('open')) {
        e.preventDefault();
        e.__folioEscHandled = true;
        closeConfirmDialog(false);
        return;
      }
      if (quickEntryMenu && quickEntryMenu.classList.contains('open')) {
        e.preventDefault();
        e.__folioEscHandled = true;
        closeQuickEntryMenu();
        return;
      }
      if (accentPopoverMenu && accentPopoverMenu.classList.contains('open')) {
        e.preventDefault();
        e.__folioEscHandled = true;
        closeAccentPopover();
        return;
      }
      const hlPop = document.getElementById('hl-popover');
      if (hlPop && hlPop.style && hlPop.style.display && hlPop.style.display !== 'none' && typeof hideHighlightPopover === 'function') {
        e.preventDefault();
        e.__folioEscHandled = true;
        hideHighlightPopover();
        return;
      }
      const topModal = getTopOpenModal();
      if (topModal) {
        e.preventDefault();
        e.__folioEscHandled = true;
        const mid = topModal.id || '';
        if (mid === 'cmdp-modal' && typeof closeCommandPalette === 'function') closeCommandPalette(true);
        else if (mid === 'audio-diag-modal' && typeof closeAudioDiagModal === 'function') closeAudioDiagModal();
        else if (mid === 'settings-modal' && typeof closeSettingsModal === 'function') closeSettingsModal();
        else if (mid === 'lan-sync-modal' && typeof closeLanSyncModal === 'function') closeLanSyncModal();
        else if (mid === 'import-mode-modal' && typeof closeImportModeModal === 'function') closeImportModeModal();
        else if (mid === 'study-plan-modal' && typeof closeStudyPlanModal === 'function') closeStudyPlanModal();
        else if (mid === 'leave-override-modal' && typeof closeLeaveOverrideModal === 'function') closeLeaveOverrideModal();
        else if (mid === 'paste-modal' && typeof closePasteModal === 'function') closePasteModal();
        else if (mid === 'add-modal' && typeof closeAddModal === 'function') closeAddModal();
        else if (mid === 'quick-word-modal' && typeof closeQuickWordModal === 'function') closeQuickWordModal();
        else if (mid === 'quick-note-modal' && typeof closeQuickNoteModal === 'function') closeQuickNoteModal();
        else if (mid === 'speaking-feedback-modal' && typeof closeSpeakingFeedbackModal === 'function') closeSpeakingFeedbackModal();
        else {
          topModal.classList.remove('open');
          _onModalClosedFocus(topModal);
        }
        return;
      }
      return;
    }
    if (isCdExamOverlayOpen()) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === '\\' || e.code === 'Backslash')) {
      if (isNarrowViewportSidebarLocked()) return;
      e.preventDefault();
      toggleSidebarMode();
      return;
    }
    if ((e.key === '[' || (e.code === 'BracketLeft' && !e.shiftKey)) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (isNarrowViewportSidebarLocked()) return;
      const ae = document.activeElement;
      const tag = ae && ae.tagName ? ae.tagName.toUpperCase() : '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(ae && ae.isContentEditable);
      if (isTyping) return;
      if (document.querySelector('.modal-backdrop.open')) return;
      e.preventDefault();
      toggleSidebarMode();
    }
  });

  // Font Size Controller (A- / A / A+)
  let currentFontSize = ['sm', 'md', 'lg'].includes(savedUi.fontSize) ? savedUi.fontSize : 'md';
  function applyFontSize(sz, persist) {
    const target = ['sm', 'md', 'lg'].includes(sz) ? sz : 'md';
    currentFontSize = target;
    document.documentElement.setAttribute('data-font', target);
    document.querySelectorAll('[data-set-font]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setFont === target);
    });
    if (persist) saveUiMemory({ fontSize: target });
  }
  applyFontSize(currentFontSize, false);
  document.querySelectorAll('#global-font-group [data-set-font]').forEach(btn => {
    btn.addEventListener('click', () => applyFontSize(btn.dataset.setFont, true));
  });

  // Bind Topbar Quick-Entry Dropdown (+ 录入 ▾), Accent Popover, Accent Switcher & Audio Diagnostics Modal
  const quickEntryWrap = document.getElementById('quick-entry-wrap');
  const quickEntryBtn = document.getElementById('btn-quick-entry');
  const quickEntryMenu = document.getElementById('quick-entry-menu');

  function openQuickEntryMenu() {
    if (!quickEntryMenu) return;
    closeAccentPopover();
    closeMasterVolumePopover();
    quickEntryMenu.classList.add('open');
    if (quickEntryBtn) quickEntryBtn.setAttribute('aria-expanded', 'true');
  }
  function closeQuickEntryMenu() {
    if (!quickEntryMenu) return;
    quickEntryMenu.classList.remove('open');
    if (quickEntryBtn) quickEntryBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleQuickEntryMenu() {
    if (!quickEntryMenu) return;
    if (quickEntryMenu.classList.contains('open')) closeQuickEntryMenu();
    else openQuickEntryMenu();
  }

  if (quickEntryBtn) {
    quickEntryBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleQuickEntryMenu();
    });
  }
  if (quickEntryMenu) {
    quickEntryMenu.addEventListener('click', e => {
      if (e && e.target && typeof e.target.closest === 'function' && e.target.closest('button')) {
        closeQuickEntryMenu();
      }
    });
  }
  document.addEventListener('click', e => {
    if (!quickEntryMenu || !quickEntryMenu.classList.contains('open')) return;
    if (quickEntryWrap && quickEntryWrap.contains(e.target)) return;
    closeQuickEntryMenu();
  });

  const accentPopoverWrap = document.getElementById('accent-popover-wrap');
  const accentPopoverBtn = document.getElementById('btn-accent-popover');
  const accentPopoverMenu = document.getElementById('accent-popover-menu');

  function openAccentPopover() {
    if (!accentPopoverMenu) return;
    closeQuickEntryMenu();
    closeMasterVolumePopover();
    accentPopoverMenu.classList.add('open');
    if (accentPopoverBtn) accentPopoverBtn.setAttribute('aria-expanded', 'true');
  }
  function closeAccentPopover() {
    if (!accentPopoverMenu) return;
    accentPopoverMenu.classList.remove('open');
    if (accentPopoverBtn) accentPopoverBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleAccentPopover() {
    if (!accentPopoverMenu) return;
    if (accentPopoverMenu.classList.contains('open')) closeAccentPopover();
    else openAccentPopover();
  }

  if (accentPopoverBtn) {
    accentPopoverBtn.addEventListener('click', e => {
      e.stopPropagation();
      toggleAccentPopover();
    });
  }
  document.addEventListener('click', e => {
    if (!accentPopoverMenu || !accentPopoverMenu.classList.contains('open')) return;
    if (accentPopoverWrap && accentPopoverWrap.contains(e.target)) return;
    closeAccentPopover();
  });

  setTtsAccent(currentTtsAccent, false);
  document.querySelectorAll('#global-accent-group [data-set-accent], #audio-diag-accent-group [data-set-accent]').forEach(btn => {
    btn.addEventListener('click', () => {
      setTtsAccent(btn.dataset.setAccent, true);
      const m = ACCENT_META[currentTtsAccent];
      showToast(`已切换发音口音为 ${m ? m.label : currentTtsAccent}${getActiveVoiceModeTag(currentTtsAccent)}`);
    });
  });

  (function bindAudioDiagModalOnce() {
    const openBtn = document.getElementById('btn-open-audio-diag');
    const closeBtn = document.getElementById('btn-close-audio-diag');
    const doneBtn = document.getElementById('btn-done-audio-diag');
    const voiceSel = document.getElementById('audio-voice-select');
    const testBtn = document.getElementById('btn-audio-test-voice');
    const mountBtn = document.getElementById('btn-mount-audio-folder');
    const padFolderBtn = document.getElementById('btn-pad-audio-folder');
    const clearBtn = document.getElementById('btn-clear-audio-folder');
    const folderInput = document.getElementById('local-audio-folder-input');

    if (openBtn) openBtn.addEventListener('click', () => { closeAccentPopover(); openAudioDiagModal(); });
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !window.__folioAudioDiagDelegBound) {
      window.__folioAudioDiagDelegBound = true;
      document.addEventListener('click', e => {
        const trig = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-open-audio-diag]') : null;
        if (!trig) return;
        e.preventDefault();
        e.stopPropagation();
        closeAccentPopover();
        closeMasterVolumePopover();
        openAudioDiagModal();
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeAudioDiagModal);
    if (doneBtn) doneBtn.addEventListener('click', closeAudioDiagModal);
    if (audioDiagModal) audioDiagModal.addEventListener('click', e => { if (e.target === audioDiagModal) closeAudioDiagModal(); });

    if (voiceSel) {
      voiceSel.addEventListener('change', () => {
        currentTtsVoiceURI = voiceSel.value || '';
        resetRemoteTtsCircuit();
        saveUiMemory({ ttsVoiceURI: currentTtsVoiceURI });
        refreshAudioDiagUi();
      });
    }
    if (testBtn) {
      testBtn.addEventListener('click', () => {
        resetRemoteTtsCircuit();
        speakText('Welcome to IELTS Folio. Let us practise accommodation, schedule, and environment.', { rate: 1.0, forceTts: true });
      });
    }
    if (mountBtn && folderInput) {
      mountBtn.addEventListener('click', () => folderInput.click());
    }
    if (padFolderBtn && folderInput) {
      padFolderBtn.addEventListener('click', () => folderInput.click());
    }
    if (folderInput) {
      folderInput.addEventListener('change', () => {
        if (folderInput.files && folderInput.files.length) {
          mountLocalAudioFiles(folderInput.files);
        }
        folderInput.value = '';
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        clearLocalAudioFiles();
        showToast('已清空本地音频文件夹挂载');
      });
    }
  })();

  // Profile Badge, Demo Banner, Quota Banner & Mobile Menu
  const profileBadge = document.getElementById('profile-badge');
  const btnExportBlank = document.getElementById('btn-export-blank');
  const demoBanner = document.getElementById('demo-banner');
  const btnBannerExportBlank = document.getElementById('btn-banner-export-blank');
  const btnDismissBanner = document.getElementById('btn-dismiss-banner');
  const isDemoProfile = Boolean(baseData.meta && baseData.meta.profile === 'demo');

  if (isDemoProfile) {
    if (profileBadge) profileBadge.textContent = 'Demo 演示';
    if (demoBanner) demoBanner.style.display = 'flex';
  } else {
    if (btnExportBlank) {
      btnExportBlank.classList.remove('btn-accent-soft');
      btnExportBlank.classList.add('btn-sm');
      btnExportBlank.textContent = '📄 新建空白个人离线本';
    }
  }
  if (btnDismissBanner && demoBanner) {
    btnDismissBanner.addEventListener('click', () => { demoBanner.style.display = 'none'; });
  }

  const sidebarEl = document.getElementById('app-sidebar');
  const btnMobileMenu = document.getElementById('btn-mobile-menu');
  if (btnMobileMenu && sidebarEl) {
    btnMobileMenu.addEventListener('click', () => {
      const open = sidebarEl.classList.toggle('mobile-open');
      btnMobileMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
      btnMobileMenu.textContent = open ? '收起' : '菜单';
    });
  }
  function closeMobileMenu() {
    if (sidebarEl && sidebarEl.classList.contains('mobile-open')) {
      sidebarEl.classList.remove('mobile-open');
      if (btnMobileMenu) {
        btnMobileMenu.setAttribute('aria-expanded', 'false');
        btnMobileMenu.textContent = '菜单';
      }
    }
  }

  // Visual Style & Dark/Light Mode
  function applyStyle(styleId) {
    const valid = ['botanical', 'oxford', 'minimal', 'cdielts'];
    const target = valid.includes(styleId) ? styleId : 'botanical';
    document.documentElement.setAttribute('data-style', target);
    document.querySelectorAll('#style-switcher .style-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.styleId === target);
    });
    try { localStorage.setItem(STYLE_KEY, target); } catch (e) {}
  }

  const paramStyle = (urlParams.get('style') || '').toLowerCase();
  let storedStyle = '';
  try { storedStyle = localStorage.getItem(STYLE_KEY) || ''; } catch (e) {}
  const savedStyle = ['botanical', 'oxford', 'minimal', 'cdielts'].includes(paramStyle)
    ? paramStyle
    : (storedStyle || (baseData.meta && baseData.meta.defaultTheme) || 'botanical');
  applyStyle(savedStyle);

  document.querySelectorAll('#style-switcher .style-chip').forEach(btn => {
    btn.addEventListener('click', () => applyStyle(btn.dataset.styleId));
  });

  function syncThemeButtons() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const settingsBtn = document.getElementById('btn-settings-theme');
    if (settingsBtn) {
      settingsBtn.textContent = isDark ? '☀️ 切换为浅色' : '🌙 切换为深色';
    }
    const sideBtn = document.getElementById('btn-theme');
    if (sideBtn) {
      sideBtn.title = isDark ? '当前深色模式，点击切换浅色' : '当前浅色模式，点击切换深色';
    }
  }

  function toggleThemeDarkLight() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
      document.documentElement.removeAttribute('data-theme');
      try { localStorage.setItem(THEME_KEY, 'light'); } catch (e) {}
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      try { localStorage.setItem(THEME_KEY, 'dark'); } catch (e) {}
    }
    syncThemeButtons();
  }

  const paramTheme = (urlParams.get('theme') || '').toLowerCase();
  let storedTheme = '';
  try { storedTheme = localStorage.getItem(THEME_KEY) || ''; } catch (e) {}
  if (paramTheme === 'dark' || (paramTheme !== 'light' && storedTheme === 'dark')) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  const btnTheme = document.getElementById('btn-theme');
  if (btnTheme) btnTheme.addEventListener('click', toggleThemeDarkLight);
  const btnSettingsTheme = document.getElementById('btn-settings-theme');
  if (btnSettingsTheme) btnSettingsTheme.addEventListener('click', toggleThemeDarkLight);
  syncThemeButtons();

  // Unified Settings & Data Modal Controller
  const settingsModal = document.getElementById('settings-modal');

  function formatStorageBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function clearNonCoreOfflineCaches() {
    let deletedCacheBuckets = 0;
    let deletedCacheEntries = 0;
    try {
      if (typeof caches !== 'undefined' && caches && typeof caches.keys === 'function') {
        const names = await caches.keys();
        const appCaches = names.filter(n => /^ielts-folio-app-/i.test(n));
        // Keep the newest active app shell cache if present; clear dict, papers & stale app caches
        const keepApp = appCaches.length ? appCaches[appCaches.length - 1] : '';
        for (let i = 0; i < names.length; i++) {
          const name = names[i];
          if (name === keepApp) continue;
          try {
            const c = await caches.open(name);
            const ks = await c.keys();
            deletedCacheEntries += Array.isArray(ks) ? ks.length : 0;
          } catch (e) {}
          try {
            const removed = await caches.delete(name);
            if (removed) deletedCacheBuckets++;
          } catch (e) {}
        }
      }
    } catch (e) {}

    let legacyCleaned = { removedKeys: [], freedBytes: 0 };
    if (typeof cleanLegacyStorageKeys === 'function') {
      try { legacyCleaned = cleanLegacyStorageKeys({ silent: true }) || legacyCleaned; } catch (e) {}
    }

    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('ielts_folio_pwa_fp_v1');
    } catch (_e) {}
    if (typeof clearPwaFingerprints === 'function') {
      try { clearPwaFingerprints(); } catch (_e) {}
    } else if (typeof window !== 'undefined' && window.__IELTS_PWA__ && typeof window.__IELTS_PWA__.clearFingerprints === 'function') {
      try { window.__IELTS_PWA__.clearFingerprints(); } catch (_e) {}
    }

    if (typeof pwaState !== 'undefined' && pwaState) {
      pwaState.dictCachedCount = 0;
      pwaState.papersCachedCount = 0;
      pwaState.audioCachedCount = 0;
      pwaState.audioStageCachedCount = 0;
      if (typeof refreshPwaModalSectionUi === 'function') {
        try { refreshPwaModalSectionUi(); } catch (e) {}
      }
    }
    refreshSettingsStorageInfo();

    const parts = [];
    if (deletedCacheBuckets > 0 || deletedCacheEntries > 0) {
      parts.push(`清理 ${deletedCacheBuckets} 个离线资源缓存桶（词典/真卷/离线语音，共 ${deletedCacheEntries} 条）`);
    }
    if (legacyCleaned.removedKeys && legacyCleaned.removedKeys.length > 0) {
      parts.push(`释放 ${legacyCleaned.removedKeys.length} 个旧缓存 Key（${formatStorageBytes(legacyCleaned.freedBytes)}）`);
    }
    if (typeof showToast === 'function') {
      if (parts.length) {
        showToast(`已完成：${parts.join('，')}；学习进度与口语录音完好保留`);
      } else {
        showToast('暂无可清理的非核心离线缓存（学习进度与口语录音完好保留）');
      }
    }
    return { deletedCacheBuckets, deletedCacheEntries, legacyCleaned };
  }
  if (typeof window !== 'undefined') window.clearNonCoreOfflineCaches = clearNonCoreOfflineCaches;

  function refreshSettingsStorageInfo() {
    const infoEl = document.getElementById('settings-storage-info');
    if (!infoEl) return;
    let curBytes = 0;
    let totalBytes = 0;
    try {
      const curRaw = localStorage.getItem(STORAGE_KEY) || '';
      curBytes = curRaw.length * 2;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = k ? (localStorage.getItem(k) || '') : '';
        totalBytes += ((k || '').length + v.length) * 2;
      }
    } catch (e) {}
    const curKb = (curBytes / 1024).toFixed(1);
    const totalKb = (totalBytes / 1024).toFixed(1);

    const renderInfo = (idbStats, cacheStats, quotaStats) => {
      const targetEl = document.getElementById('settings-storage-info');
      if (!targetEl) return;
      const recLine = idbStats
        ? `IndexedDB 口语录音：${idbStats.count} 条（${formatStorageBytes(idbStats.totalBytes)}）`
        : 'IndexedDB 口语录音：检测中…';
      const cacheLine = cacheStats
        ? `Cache API 离线缓存：${cacheStats.entries} 条（${cacheStats.buckets} 个缓存桶）`
        : 'Cache API 离线缓存：检测中…';
      const quotaLine = quotaStats && quotaStats.quota > 0
        ? `浏览器配额占比：已用 ${formatStorageBytes(quotaStats.usage)} / ${formatStorageBytes(quotaStats.quota)}（${((quotaStats.usage / quotaStats.quota) * 100).toFixed(2)}%）`
        : '';
      targetEl.innerHTML = `
        <div class="storage-telemetry-lines" style="display:flex;flex-direction:column;gap:4px;line-height:1.55;">
          <div>localStorage 缓存：当前本 <strong>${escapeHtml(curKb)} KB</strong>（总计 ${escapeHtml(totalKb)} KB）</div>
          <div>${escapeHtml(recLine)} · ${escapeHtml(cacheLine)}</div>
          ${quotaLine ? `<div>${escapeHtml(quotaLine)}</div>` : ''}
        </div>
        <div style="margin-top:8px;">
          <button type="button" class="btn btn-sm" id="btn-clean-noncore-cache" title="清理可重新拉取的离线词典、剑雅真卷与离线语音 Cache API 缓存桶及旧版冗余 Key，绝不触碰学习进度与口语录音">🧹 一键清理词典/真卷/离线语音缓存（不动学习进度）</button>
        </div>
      `;
      const cleanBtn = document.getElementById('btn-clean-noncore-cache');
      if (cleanBtn) {
        cleanBtn.addEventListener('click', () => {
          if (
            typeof window !== 'undefined' &&
            typeof window.confirm === 'function' &&
            !window.confirm('将清理离线词典、剑雅真卷文本及离线语音缓存（联网后可随时重新预缓存），绝不触碰学习进度与口语录音。确定继续？')
          ) {
            return;
          }
          cleanBtn.disabled = true;
          clearNonCoreOfflineCaches().finally(() => {
            const b = document.getElementById('btn-clean-noncore-cache');
            if (b) b.disabled = false;
          });
        });
      }
    };

    renderInfo(null, null, null);

    const idbPromise = (typeof speakingAudioDb !== 'undefined' && speakingAudioDb)
      ? (typeof speakingAudioDb.getStorageStats === 'function'
          ? speakingAudioDb.getStorageStats().catch(() => ({ count: 0, totalBytes: 0 }))
          : (typeof speakingAudioDb.countEntries === 'function'
              ? speakingAudioDb.countEntries().then(cnt => ({ count: cnt, totalBytes: 0 })).catch(() => ({ count: 0, totalBytes: 0 }))
              : Promise.resolve({ count: 0, totalBytes: 0 })))
      : Promise.resolve({ count: 0, totalBytes: 0 });

    const cachePromise = (async () => {
      try {
        if (typeof caches === 'undefined' || !caches || typeof caches.keys !== 'function') {
          return { buckets: 0, entries: 0 };
        }
        const names = await caches.keys();
        let entries = 0;
        for (let i = 0; i < names.length; i++) {
          try {
            const c = await caches.open(names[i]);
            const ks = await c.keys();
            entries += Array.isArray(ks) ? ks.length : 0;
          } catch (e) {}
        }
        return { buckets: names.length, entries };
      } catch (e) {
        return { buckets: 0, entries: 0 };
      }
    })();

    const quotaPromise = (async () => {
      try {
        if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
          const est = await navigator.storage.estimate();
          if (est && typeof est.quota === 'number' && est.quota > 0) {
            return { usage: Number(est.usage) || 0, quota: Number(est.quota) || 0 };
          }
        }
      } catch (e) {}
      return null;
    })();

    Promise.all([idbPromise, cachePromise, quotaPromise]).then(([idbStats, cacheStats, quotaStats]) => {
      renderInfo(idbStats, cacheStats, quotaStats);
    }).catch(() => {});
  }
  function renderSettingsSyncHealthCard() {
    if (!settingsModal || typeof getDataSyncHealthReport !== 'function') return;
    const modalBody = settingsModal.querySelector('.modal-body');
    if (!modalBody) return;

    const merged = typeof getMergedData === 'function' ? getMergedData() : null;
    const rep = getDataSyncHealthReport(merged);

    let card = document.getElementById('settings-sync-health-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'settings-sync-health-card';
      card.className = 'settings-section';
      modalBody.insertBefore(card, modalBody.firstChild);
    }

    const isQuotaExceeded = Boolean(rep.storageQuotaExceeded);
    const isAllBaked = !isQuotaExceeded && rep.pendingSyncCount === 0 && !rep.dirty;
    const statusText = isQuotaExceeded
      ? '⚠️ 存储空间已满 · 请立即导出'
      : (isAllBaked
        ? '✓ 离线本已同步最新'
        : (rep.pendingSyncCount > 0
          ? `💾 本地实时安全保存 · 待固化 ${rep.pendingSyncCount} 词`
          : '💾 本地有未固化变更'));
    const statusBg = isQuotaExceeded
      ? 'var(--clay-bg)'
      : (isAllBaked ? 'var(--accent-bg)' : 'var(--ochre-bg)');
    const statusColor = isQuotaExceeded
      ? 'var(--clay)'
      : (isAllBaked ? 'var(--accent-deep)' : 'var(--ochre)');
    const lastSavedDisplay = rep.lastSavedAt
      ? rep.lastSavedAt.replace('T', ' ').replace(/Z$/, ' UTC')
      : '尚未写入本地修改';
    const quotaAlertHtml = isQuotaExceeded
      ? `<div style="background:var(--clay-bg);border:1px solid var(--clay-border);border-left:3.5px solid var(--clay);border-radius:8px;padding:8px 11px;font-size:12px;color:var(--ink);line-height:1.55;">
          <strong style="color:var(--clay);">⚠️ 浏览器 localStorage 配额已满</strong>：最新修改暂存在内存中，刷新页面可能会丢失。请立即点击下方「立即保存离线本」或「备份 JSON」固化数据！
        </div>`
      : '';

    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div class="settings-section-title" style="margin:0;">🛡️ 本地历史数据与同步体检</div>
        <span style="font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:999px;background:${statusBg};color:${statusColor};">${escapeHtml(statusText)}</span>
      </div>
      ${quotaAlertHtml}
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
        <div style="background:var(--subtle);border:1px solid var(--line-soft);border-radius:8px;padding:8px 10px;">
          <div style="font-size:11px;color:var(--ink-faint);">浏览器实时库 · SRS 记忆</div>
          <div style="font-size:14.5px;font-weight:700;color:var(--ink);margin-top:2px;">${rep.srsCount} 条</div>
          <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">已巩固 ${rep.masteredCount} · 生疏 ${rep.weakCount}</div>
        </div>
        <div style="background:var(--subtle);border:1px solid var(--line-soft);border-radius:8px;padding:8px 10px;">
          <div style="font-size:11px;color:var(--ink-faint);">打卡天数与累计完成</div>
          <div style="font-size:14.5px;font-weight:700;color:var(--ink);margin-top:2px;">${rep.dailyLogDays} 天</div>
          <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">累计完成 ${rep.totalDailyDone} 项练习</div>
        </div>
        <div style="background:var(--subtle);border:1px solid var(--line-soft);border-radius:8px;padding:8px 10px;">
          <div style="font-size:11px;color:var(--ink-faint);">个人笔记与知识库</div>
          <div style="font-size:14.5px;font-weight:700;color:var(--ink);margin-top:2px;">${rep.notesCount} 篇 · ${rep.kbCount} 卡</div>
          <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">自录词条 ${rep.customWordsCount} 个</div>
        </div>
        <div style="background:var(--subtle);border:1px solid var(--line-soft);border-radius:8px;padding:8px 10px;">
          <div style="font-size:11px;color:var(--ink-faint);">离线 HTML 文件固化状态</div>
          <div style="font-size:14.5px;font-weight:700;color:var(--ink);margin-top:2px;">已固化 ${rep.bakedSrsCount} · 待固化 ${rep.pendingSyncCount}</div>
          <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">${rep.bakedSrsCount === 0 && rep.srsCount > 0 ? '历史全在浏览器实时库，可随时一键固化' : (isAllBaked ? '文件与浏览器记录完全一致' : '有新增刷词待写入离线 HTML')}</div>
        </div>
      </div>
      <div style="font-size:11.8px;color:var(--ink-muted);line-height:1.55;">
        刷新新版 HTML 会按同一本标识（<code>${escapeHtml(rep.notebookId || 'default')}</code>）<strong>自动无损继承</strong>浏览器内全部历史记录；换设备或防止清缓存丢失，请点击下方按钮固化保存。
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-health-export-html">💾 立即保存离线本</button>
          <button type="button" class="btn btn-sm" id="btn-health-export-json">📤 备份 JSON</button>
        </div>
        <span style="font-size:11px;color:var(--ink-faint);font-family:var(--font-mono);">最近同步：${escapeHtml(lastSavedDisplay)}</span>
      </div>
    `;

    const btnHtml = document.getElementById('btn-health-export-html');
    if (btnHtml) {
      btnHtml.addEventListener('click', () => {
        if (typeof exportCurrentHtml === 'function') {
          exportCurrentHtml();
          renderSettingsSyncHealthCard();
          refreshSettingsStorageInfo();
        }
      });
    }
    const btnJson = document.getElementById('btn-health-export-json');
    if (btnJson) {
      btnJson.addEventListener('click', () => {
        if (typeof exportBackupJson === 'function') exportBackupJson();
      });
    }
  }
  function openSettingsModal() {
    syncThemeButtons();
    syncShortcutHintModeButtons();
    renderSettingsSyncHealthCard();
    refreshSettingsStorageInfo();
    if (settingsModal) settingsModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }
  function closeSettingsModal() {
    if (settingsModal) settingsModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }
  (function bindSettingsModalOnce() {
    const btnOpen = document.getElementById('btn-open-settings');
    const btnClose = document.getElementById('btn-close-settings');
    const btnDone = document.getElementById('btn-done-settings');
    const btnPrint = document.getElementById('btn-print-page');
    const btnResetCache = document.getElementById('btn-reset-local-cache');
    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openSettingsModal(); });
    if (btnClose) btnClose.addEventListener('click', closeSettingsModal);
    if (btnDone) btnDone.addEventListener('click', closeSettingsModal);
    if (settingsModal) settingsModal.addEventListener('click', e => { if (e.target === settingsModal) closeSettingsModal(); });
    if (btnPrint) {
      btnPrint.addEventListener('click', () => {
        closeSettingsModal();
        setTimeout(() => { try { window.print(); } catch (e) {} }, 60);
      });
    }
    if (btnResetCache) {
      btnResetCache.addEventListener('click', () => {
        const msg = '确认重置本机浏览器缓存吗？\n\n• 将清空当前笔记本尚未导出的本地临时修改（localStorage 缓存）并重新加载页面；\n• 已固化在离线 HTML 文件内的所有笔记、知识库、词库与记忆完全保留。\n\n如需保留当前未导出修改，请先取消并点击「💾 保存离线本」。';
        showConfirmDialog(msg, {
          title: '重置本地缓存',
          confirmText: '确认重置',
          cancelText: '取消',
          danger: true
        }).then(ok => {
          if (!ok) return;
          try {
            suppressViewSnapOnUnload = true;
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(VIEW_SNAP_KEY);
            if (bakedNotebookId) {
              localStorage.setItem(MIGRATION_FLAG_KEY, '1');
            } else {
              localStorage.removeItem(LEGACY_STORAGE_KEY);
            }
            if (typeof invalidateMergedCache === 'function') invalidateMergedCache();
          } catch (e) {}
          closeSettingsModal();
          window.location.reload();
        });
      });
    }
    const btnOpenLanFromSettings = document.getElementById('btn-open-lan-from-settings');
    if (btnOpenLanFromSettings) {
      btnOpenLanFromSettings.addEventListener('click', () => {
        closeSettingsModal();
        if (typeof openLanSyncModal === 'function') openLanSyncModal();
      });
    }
    ['btn-open-add', 'btn-export-sync-json', 'btn-export-json', 'btn-import-json', 'btn-export-blank'].forEach(aid => {
      const el = document.getElementById(aid);
      if (el) el.addEventListener('click', closeSettingsModal);
    });
    const btnCleanLegacy = document.getElementById('btn-clean-legacy-cache');
    if (btnCleanLegacy) {
      btnCleanLegacy.addEventListener('click', () => {
        if (typeof cleanLegacyStorageKeys === 'function') cleanLegacyStorageKeys();
      });
    }
  })();

  // Persistent Listening Audio Dock (Mounted once, never torn down on re-render)
  function syncPersistentAudioDock() {
    const dock = document.getElementById('persistent-audio-dock');
    if (!dock) return;
    const cdOpen = isCdExamOverlayOpen();
    const showInExam = examState.active && !cdOpen && examState.module === 'listening';
    const showInTrain = !examState.active && !cdOpen && currentModule === 'listening' && currentView === 'train';
    const showInNotes = !examState.active && !cdOpen && currentModule === 'listening' && Boolean(persistentAudioState.url);
    dock.style.display = (showInExam || showInTrain || showInNotes) ? 'flex' : 'none';

    const audioEl = document.getElementById('persistent-listen-audio');
    if (audioEl) {
      audioEl.playbackRate = persistentAudioState.speed;
      applyMasterVolumeToElement(audioEl);
    }

    const limitBtn = document.getElementById('pad-exam-limit-btn');
    if (limitBtn) {
      limitBtn.classList.toggle('active', persistentAudioState.examOnePlayOnly);
      limitBtn.textContent = persistentAudioState.examOnePlayOnly
        ? (persistentAudioState.playedOnce ? '考场 1x 限播（已播完）' : '考场 1x 限播：开')
        : '精听循环模式';
    }
    dock.querySelectorAll('[data-pad-speed]').forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.padSpeed) === persistentAudioState.speed);
    });
  }

  (function bindPersistentAudioDockOnce() {
    const fileInp = document.getElementById('persistent-audio-file');
    const nameEl = document.getElementById('persistent-audio-name');
    const wrapEl = document.getElementById('persistent-audio-player-wrap');
    const audioEl = document.getElementById('persistent-listen-audio');
    const backBtn = document.getElementById('pad-back-5');
    const fwdBtn = document.getElementById('pad-fwd-5');
    const limitBtn = document.getElementById('pad-exam-limit-btn');

    if (fileInp && audioEl) {
      fileInp.addEventListener('change', () => {
        const f = fileInp.files && fileInp.files[0];
        if (!f) return;
        if (persistentAudioState.url) URL.revokeObjectURL(persistentAudioState.url);
        persistentAudioState.url = URL.createObjectURL(f);
        persistentAudioState.name = f.name;
        persistentAudioState.playedOnce = false;
        audioEl.src = persistentAudioState.url;
        audioEl.playbackRate = persistentAudioState.speed;
        if (nameEl) nameEl.textContent = f.name;
        if (wrapEl) wrapEl.style.display = 'block';
        syncPersistentAudioDock();
        showToast('已挂载本地音频（切换题目或核对拼写不会中断播放）：' + f.name);
      });
    }

    if (audioEl) {
      audioEl.addEventListener('ended', () => {
        if (persistentAudioState.examOnePlayOnly) {
          persistentAudioState.playedOnce = true;
          syncPersistentAudioDock();
          showToast('考场 1x 限播模式：本段音频已播放完毕');
        }
      });
      audioEl.addEventListener('play', () => {
        if (persistentAudioState.examOnePlayOnly && persistentAudioState.playedOnce) {
          audioEl.pause();
          showToast('当前为「考场 1x 限播」模式，如需重听请切回「精听循环模式」');
        }
      });
    }

    if (backBtn && audioEl) {
      backBtn.addEventListener('click', () => {
        if (persistentAudioState.examOnePlayOnly) { showToast('考场限播模式下不支持回退重听'); return; }
        if (audioEl.src) audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 5);
      });
    }
    if (fwdBtn && audioEl) {
      fwdBtn.addEventListener('click', () => {
        if (audioEl.src) audioEl.currentTime = Math.min(audioEl.duration || 99999, (audioEl.currentTime || 0) + 5);
      });
    }
    document.querySelectorAll('#pad-speed-group [data-pad-speed]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sp = Number(btn.dataset.padSpeed) || 1.0;
        persistentAudioState.speed = sp;
        trainerState.listening.speed = sp;
        if (audioEl) audioEl.playbackRate = sp;
        syncPersistentAudioDock();
      });
    });
    if (limitBtn) {
      limitBtn.addEventListener('click', () => {
        persistentAudioState.examOnePlayOnly = !persistentAudioState.examOnePlayOnly;
        persistentAudioState.playedOnce = false;
        syncPersistentAudioDock();
      });
    }
  })();

  // =========================================================================
  // Centralized Navigation (ALWAYS cleans up Speaking mic/timers & Audio!)
  // =========================================================================
  function navigateTo(nextMod, nextView, opts) {
    const prevMod = currentModule;
    const prevView = currentView;
    const targetMod = validTabs.includes(nextMod) ? nextMod : currentModule;
    const targetView = nextView ? normalizeView(nextView) : currentView;

    cleanupSpeakingResources();
    stopAllAudio();

    if (targetMod !== 'listening' && !(opts && opts.keepListeningAudio)) {
      const listenEl = document.getElementById('persistent-listen-audio');
      if (listenEl && !listenEl.paused) {
        try { listenEl.pause(); } catch (e) {}
      }
    }

    if (trainerState.reading.matchResetTimer) {
      clearTimeout(trainerState.reading.matchResetTimer);
      trainerState.reading.matchResetTimer = null;
    }
    if (typeof stopDrillTimer === 'function') stopDrillTimer();
    if (examState.active && !(opts && opts.keepExam)) {
      stopExamTimer();
      examState.active = false;
      if (appShellEl) appShellEl.classList.remove('is-exam-mode');
      applySidebarMode(preExamSidebarMode || 'expanded', false);
    }

    currentModule = targetMod;
    currentView = targetView;

    if (
      targetView === 'train' &&
      ['listening', 'reading', 'writing'].includes(targetMod) &&
      (targetMod !== prevMod || targetView !== prevView) &&
      !(opts && opts.skipLobby) &&
      !isReviewSourceForModule(targetMod, typeof trainerState !== 'undefined' && trainerState ? trainerState[targetMod] : null) &&
      typeof getTrainerSessionAnsweredCount === 'function' &&
      getTrainerSessionAnsweredCount(targetMod) === 0 &&
      typeof shouldOpenReadyLobby === 'function' &&
      shouldOpenReadyLobby() &&
      typeof openTrainerReadyLobby === 'function'
    ) {
      openTrainerReadyLobby(targetMod);
    }

    const tagSel = document.getElementById('tag-filter');
    if (tagSel && currentModule !== prevMod) tagSel.value = 'all';

    saveUiMemory({ lastModule: currentModule, lastView: currentView });
    closeMobileMenu();
    syncSubTabButtons();
    if (typeof renderAll === 'function') renderAll();
  }

  function syncSubTabButtons() {
    document.querySelectorAll('#sub-tab-pills .sub-tab-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.view === currentView);
    });
    const compBtn = document.getElementById('compact-toggle');
    const compTxt = document.getElementById('compact-toggle-text');
    if (compBtn) compBtn.classList.toggle('active', compactMode);
    if (compTxt) compTxt.textContent = compactMode ? '紧凑目录：开' : '紧凑目录：关';

    const revBtn = document.getElementById('reviews-toggle');
    const revTxt = document.getElementById('reviews-toggle-text');
    if (revBtn) revBtn.classList.toggle('active', expandAllReviews);
    if (revTxt) revTxt.textContent = expandAllReviews ? '展开全部纠错：开' : '展开全部纠错：关';

    const qBtn = document.getElementById('quiz-toggle');
    const qTxt = document.getElementById('quiz-toggle-text');
    if (qBtn) qBtn.classList.toggle('active', quizMode);
    if (qTxt) qTxt.textContent = quizMode ? '👁 藏答案速刷：开' : '👁 藏答案速刷：关';
  }

  function openCdIeltsExamHall(opts) {
    if (typeof window !== 'undefined') {
      window._pendingMockHallOpts = (opts && typeof opts === 'object') ? { ...opts } : null;
    }
    navigateTo('mock', 'notes');
  }

  function mountCdIeltsExamHallView(data) {
    const d = data || getMergedData();
    renderSidebar(d);
    syncSubTabButtons();
    syncPersistentAudioDock();
    syncAccentCycleButtons();
    if (typeof renderExamShell === 'function') renderExamShell(d);
    if (document.body && document.body.classList) {
      document.body.classList.remove('is-trainer-focus');
    }
    const modHeader = document.getElementById('module-header');
    const subTabsBar = document.getElementById('sub-tabs-bar');
    const notesToolbar = document.getElementById('notes-toolbar');
    const container = document.getElementById('content-area');
    if (modHeader) modHeader.style.display = 'flex';
    if (subTabsBar) subTabsBar.style.display = 'none';
    if (notesToolbar) notesToolbar.style.display = 'none';
    if (container) container.style.display = 'block';
    const titleEl = document.getElementById('module-title');
    const descEl = document.getElementById('module-desc');
    if (titleEl) titleEl.textContent = '🖥️ 考场真卷 · 1:1 剑桥机考大厅';
    if (descEl) descEl.textContent = '全真剑桥真题分屏机考（全真严考 / 精练复盘双模式），考后自动回写成绩并联动调节四科学习节奏。';
    const updEl = document.getElementById('last-updated-label');
    if (updEl) updEl.textContent = '更新于 ' + ((d.meta && d.meta.lastUpdated) || getTodayIso());
    if (typeof lastRenderedModule !== 'undefined') lastRenderedModule = 'mock';
    if (!container) return;

    const pendingOpts = (typeof window !== 'undefined' && window._pendingMockHallOpts)
      ? window._pendingMockHallOpts
      : null;
    if (typeof window !== 'undefined' && typeof window.renderCdIeltsExamHall === 'function') {
      window._pendingMockHallOpts = null;
      window.renderCdIeltsExamHall(container, pendingOpts || undefined);
    } else {
      container.innerHTML = '<div class="empty-state" style="padding:36px 20px;"><h3>🖥️ 正在加载 1:1 剑桥真卷考场引擎…</h3><p>如长时间未显示，请刷新页面或确认离线本包含 10-cdielts-exam 模块。</p></div>';
      if (typeof Promise !== 'undefined') {
        Promise.resolve().then(() => {
          if (currentModule === 'mock' && typeof window !== 'undefined' && typeof window.renderCdIeltsExamHall === 'function') {
            const deferredOpts = window._pendingMockHallOpts || null;
            window._pendingMockHallOpts = null;
            window.renderCdIeltsExamHall(container, deferredOpts || undefined);
          }
        });
      }
    }
  }

  // Bind 4-Tab Nav, Quick-Glance Eye Toggle, Toolbar Filters & Export/Import Buttons
  (function bindShellControlsOnce() {
    document.querySelectorAll('#sub-tab-pills .sub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        navigateTo(currentModule, btn.dataset.view);
      });
    });

    const examLaunchBtn = document.getElementById('btn-start-module-exam');
    if (examLaunchBtn) {
      examLaunchBtn.addEventListener('click', () => {
        if (typeof openExamSession !== 'function') return;
        let targetNoteId;
        if (currentModule === 'speaking') {
          const stSp = typeof trainerState !== 'undefined' && trainerState && trainerState.speaking;
          if (typeof getSpeakingCuePool === 'function' && typeof getMergedData === 'function') {
            const spCards = getSpeakingCuePool(getMergedData());
            const spIdx = (stSp && typeof stSp.cardIdx === 'number') ? stSp.cardIdx : 0;
            const curCard = (spCards && (spCards[spIdx] || spCards[0])) || null;
            if (curCard && curCard.id) targetNoteId = curCard.id;
          }
          if (!targetNoteId && stSp && stSp.activeCardId) targetNoteId = stSp.activeCardId;
        }
        openExamSession(currentModule, 'bundle', targetNoteId);
      });
    }

    const compBtn = document.getElementById('compact-toggle');
    if (compBtn) {
      compBtn.addEventListener('click', () => {
        compactMode = !compactMode;
        expandedCompactIds.clear();
        saveUiMemory({ compactMode });
        syncSubTabButtons();
        if (typeof renderAll === 'function') renderAll();
      });
    }

    const revBtn = document.getElementById('reviews-toggle');
    if (revBtn) {
      revBtn.addEventListener('click', () => {
        expandAllReviews = !expandAllReviews;
        saveUiMemory({ expandAllReviews });
        syncSubTabButtons();
        document.querySelectorAll('.review-drawer').forEach(el => { el.open = expandAllReviews; });
      });
    }

    const qBtn = document.getElementById('quiz-toggle');
    if (qBtn) {
      qBtn.addEventListener('click', () => {
        quizMode = !quizMode;
        revealedInQuiz.clear();
        saveUiMemory({ quizMode });
        syncSubTabButtons();
        if (typeof renderAll === 'function') renderAll();
      });
    }

    const si = document.getElementById('search-input');
    if (si) {
      let searchDebounceTimer = null;
      const triggerSearchRenderNow = () => {
        if (searchDebounceTimer !== null) {
          clearTimeout(searchDebounceTimer);
          searchDebounceTimer = null;
        }
        if (typeof renderAll === 'function') renderAll();
      };
      si.addEventListener('input', () => {
        if (!si.value) {
          triggerSearchRenderNow();
          return;
        }
        if (searchDebounceTimer !== null) clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
          searchDebounceTimer = null;
          if (typeof renderAll === 'function') renderAll();
        }, 180);
      });
      si.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.isComposing) triggerSearchRenderNow();
      });
      si.addEventListener('search', triggerSearchRenderNow);
    }
    const sf = document.getElementById('status-filter');
    if (sf) sf.addEventListener('change', () => { if (typeof renderAll === 'function') renderAll(); });
    const tf = document.getElementById('tag-filter');
    if (tf) tf.addEventListener('change', () => { if (typeof renderAll === 'function') renderAll(); });

    const btnExpHtml = document.getElementById('btn-export-html');
    if (btnExpHtml) btnExpHtml.addEventListener('click', exportCurrentHtml);
    const btnQuotaHtml = document.getElementById('btn-quota-export-html');
    if (btnQuotaHtml) btnQuotaHtml.addEventListener('click', exportCurrentHtml);

    if (btnExportBlank) btnExportBlank.addEventListener('click', downloadBlankFolio);
    if (btnBannerExportBlank) btnBannerExportBlank.addEventListener('click', downloadBlankFolio);

    const btnExpSyncJson = document.getElementById('btn-export-sync-json');
    if (btnExpSyncJson) {
      btnExpSyncJson.addEventListener('click', () => {
        if (typeof exportStateSyncJson === 'function') exportStateSyncJson();
      });
    }

    const btnExpJson = document.getElementById('btn-export-json');
    if (btnExpJson) btnExpJson.addEventListener('click', exportBackupJson);
    const btnQuotaJson = document.getElementById('btn-quota-export-json');
    if (btnQuotaJson) btnQuotaJson.addEventListener('click', exportBackupJson);
    const btnQuotaCleanLegacy = document.getElementById('btn-quota-clean-legacy');
    if (btnQuotaCleanLegacy) {
      btnQuotaCleanLegacy.addEventListener('click', () => {
        if (typeof cleanLegacyStorageKeys === 'function') cleanLegacyStorageKeys();
      });
    }

    const importInput = document.getElementById('import-file-input');
    const btnImpJson = document.getElementById('btn-import-json');
    let pendingImportForcedMode = null;
    if (importInput && typeof window !== 'undefined') {
      window.openSyncPackImportPicker = (modeOpt) => {
        pendingImportForcedMode = (modeOpt === 'merge' || modeOpt === 'overwrite') ? modeOpt : null;
        importInput.click();
      };
    }
    if (importInput) {
      if (btnImpJson) {
        btnImpJson.addEventListener('click', () => {
          pendingImportForcedMode = null;
          importInput.click();
        });
      }
      importInput.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        const modeToUse = pendingImportForcedMode;
        pendingImportForcedMode = null;
        if (f) importBackupJsonFile(f, modeToUse || undefined);
        importInput.value = '';
      });
    }

    // Bind Dual-Mode JSON Import Choice Modal (#import-mode-modal)
    const impModeModal = document.getElementById('import-mode-modal');
    const btnCloseImpMode = document.getElementById('btn-close-import-mode');
    const btnCancelImpMode = document.getElementById('btn-cancel-import-mode');
    const btnImpMerge = document.getElementById('btn-imp-mode-merge');
    const btnImpOverwrite = document.getElementById('btn-imp-mode-overwrite');
    if (btnCloseImpMode) btnCloseImpMode.addEventListener('click', () => { if (typeof closeImportModeModal === 'function') closeImportModeModal(); });
    if (btnCancelImpMode) btnCancelImpMode.addEventListener('click', () => { if (typeof closeImportModeModal === 'function') closeImportModeModal(); });
    if (impModeModal) impModeModal.addEventListener('click', e => { if (e.target === impModeModal && typeof closeImportModeModal === 'function') closeImportModeModal(); });
    if (btnImpMerge) btnImpMerge.addEventListener('click', () => { if (typeof confirmImportModeChoice === 'function') confirmImportModeChoice('merge'); });
    if (btnImpOverwrite) btnImpOverwrite.addEventListener('click', () => { if (typeof confirmImportModeChoice === 'function') confirmImportModeChoice('overwrite'); });

    // Bind LAN Sync Pill & Hub Modal (#lan-sync-pill / #lan-sync-modal)
    const lanSyncPill = document.getElementById('lan-sync-pill');
    const lanSyncModal = document.getElementById('lan-sync-modal');
    const btnCloseLan = document.getElementById('btn-close-lan-sync');
    const btnDoneLan = document.getElementById('btn-done-lan-sync');
    const btnLanPairSubmit = document.getElementById('btn-lan-pair-submit');
    const lanPairInput = document.getElementById('lan-pair-code-input');
    const btnLanCopyUrl = document.getElementById('btn-lan-copy-url');
    const btnLanCopyIpUrl = document.getElementById('btn-lan-copy-ip-url');
    const btnLanCopyCaUrl = document.getElementById('btn-lan-copy-ca-url');
    const btnLanSyncNow = document.getElementById('btn-lan-sync-now');
    const btnLanRebuild = document.getElementById('btn-lan-rebuild');
    const btnPwaCacheDict = document.getElementById('btn-pwa-cache-dict');
    const btnPwaCachePapers = document.getElementById('btn-pwa-cache-papers');
    const btnPwaCacheAudio = document.getElementById('btn-pwa-cache-audio');
    const btnLanExpSync = document.getElementById('btn-lan-export-sync');
    const btnLanImpMerge = document.getElementById('btn-lan-import-merge');
    const btnLanCleanLegacy = document.getElementById('btn-lan-clean-legacy');

    const copyTextWithToast = (txt, okMsg, fallbackMsg) => {
      const clean = String(txt || '').trim();
      if (!clean) return;
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(clean).then(() => showToast(okMsg)).catch(() => showToast(fallbackMsg));
      } else {
        showToast(fallbackMsg);
      }
    };

    if (lanSyncPill) {
      lanSyncPill.addEventListener('click', () => {
        closeMobileMenu();
        if (typeof openLanSyncModal === 'function') openLanSyncModal({ fromPillClick: true });
      });
    }
    if (btnCloseLan) btnCloseLan.addEventListener('click', () => { if (typeof closeLanSyncModal === 'function') closeLanSyncModal(); });
    if (btnDoneLan) btnDoneLan.addEventListener('click', () => { if (typeof closeLanSyncModal === 'function') closeLanSyncModal(); });
    if (lanSyncModal) lanSyncModal.addEventListener('click', e => { if (e.target === lanSyncModal && typeof closeLanSyncModal === 'function') closeLanSyncModal(); });
    if (btnLanPairSubmit) {
      btnLanPairSubmit.addEventListener('click', () => {
        if (typeof verifyLanPairCode === 'function') {
          verifyLanPairCode(lanPairInput ? lanPairInput.value : '');
        }
      });
    }
    if (lanPairInput) {
      lanPairInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (typeof verifyLanPairCode === 'function') verifyLanPairCode(lanPairInput.value);
        }
      });
    }
    if (btnLanCopyUrl) {
      btnLanCopyUrl.addEventListener('click', () => {
        const urlEl = document.getElementById('lan-url-text');
        copyTextWithToast(urlEl ? urlEl.textContent : '', '已复制局域网主访问地址', '请长按或手动复制上方访问地址');
      });
    }
    if (btnLanCopyIpUrl) {
      btnLanCopyIpUrl.addEventListener('click', () => {
        const ipEl = document.getElementById('lan-ip-url-text');
        copyTextWithToast(ipEl ? ipEl.textContent : '', '已复制 IP 备选直连地址', '请长按或手动复制上方 IP 地址');
      });
    }
    if (btnLanCopyCaUrl) {
      btnLanCopyCaUrl.addEventListener('click', () => {
        const caEl = document.getElementById('lan-ca-url-text');
        copyTextWithToast(caEl ? caEl.textContent : '', '已复制私有证书安装地址', '请长按或手动复制上方证书地址');
      });
    }
    if (btnLanSyncNow) {
      btnLanSyncNow.addEventListener('click', () => {
        if (typeof bidirectionalSyncNow === 'function') {
          bidirectionalSyncNow({ allowRetryFromStatic: true });
        } else if (typeof pullServerState === 'function') {
          pullServerState({ force: true, mergeAndPush: false }).then(res => {
            if (res && res.ok && typeof pushServerSync === 'function') {
              pushServerSync({ includeContent: true, force: true });
            }
          });
        }
      });
    }
    if (btnPwaCacheDict) {
      btnPwaCacheDict.addEventListener('click', () => {
        if (typeof triggerPreCacheAllDict === 'function') triggerPreCacheAllDict();
      });
    }
    if (btnPwaCachePapers) {
      btnPwaCachePapers.addEventListener('click', () => {
        if (typeof triggerPreCacheAllPapers === 'function') triggerPreCacheAllPapers();
      });
    }
    if (btnPwaCacheAudio) {
      btnPwaCacheAudio.addEventListener('click', () => {
        if (typeof triggerPreCacheStageAudio === 'function') triggerPreCacheStageAudio();
      });
    }
    if (btnLanRebuild) {
      btnLanRebuild.addEventListener('click', () => {
        if (typeof triggerServerRebuild === 'function') triggerServerRebuild();
      });
    }
    if (btnLanExpSync) {
      btnLanExpSync.addEventListener('click', () => {
        if (typeof exportStateSyncJson === 'function') exportStateSyncJson();
      });
    }
    if (btnLanImpMerge && importInput) {
      btnLanImpMerge.addEventListener('click', () => {
        if (typeof closeLanSyncModal === 'function') closeLanSyncModal();
        pendingImportForcedMode = 'merge';
        importInput.click();
      });
    }
    if (btnLanCleanLegacy) {
      btnLanCleanLegacy.addEventListener('click', () => {
        if (typeof cleanLegacyStorageKeys === 'function') cleanLegacyStorageKeys();
      });
    }

    syncSubTabButtons();
  })();

  // Render Compact Exam Countdown Strip inside Sidebar (V20 100% live-synced with adaptive snapshot)
  function renderSidebarCountdown(data) {
    const el = document.getElementById('sidebar-countdown');
    if (!el) return;
    const snap = typeof computeAdaptivePacingSnapshot === 'function'
      ? computeAdaptivePacingSnapshot(data)
      : computePacingMetrics(data);
    const sh = snap.scheduleHealth || null;
    const healthLevel = (sh && sh.healthLevel) || 'ok';
    const healthBadge = (sh && sh.healthBadge) || '🟢 负荷健康';
    const healthDot = healthLevel === 'over' ? '🔴' : (healthLevel === 'warn' ? '🟡' : '🟢');
    const wdMin = snap.weekdayMinutes || (snap.plan && snap.plan.weekdayMinutes) || 90;
    const weMin = snap.weekendMinutes || (snap.plan && snap.plan.weekendMinutes) || 150;
    const todayBudget = snap.isOffDay ? 0 : (snap.todayBudgetMinutes || (snap.plan && snap.plan.dailyMinutesBudget) || 90);

    let daysText = '设定考期';
    let miniText = '计划';
    let urgencyCls = '';
    if (snap.daysLeft !== null) {
      if (snap.daysLeft > 0) {
        daysText = `D-${snap.daysLeft}`;
        miniText = `D-${snap.daysLeft}`;
        if (snap.daysLeft <= 7) urgencyCls = 'is-urgent';
        else if (snap.daysLeft <= 21) urgencyCls = 'is-warn';
      } else if (snap.daysLeft === 0) {
        daysText = '今天开考';
        miniText = 'D-0';
        urgencyCls = 'is-urgent';
      } else {
        daysText = '更新考期';
        miniText = '重设';
      }
    }
    const phaseCls = snap.phaseId === 'sprint' ? 'p-sprint' : (snap.phaseId === 'intensive' ? 'p-intensive' : '');
    let subLine = '点击设置目标考期与工作日/周末时长，倒推每日节奏';
    const futOff = Number(snap.futureOffDaysBeforeSprint !== undefined ? snap.futureOffDaysBeforeSprint : (sh && sh.futureOffDaysBeforeSprint)) || 0;
    const futLight = Number(snap.futureLightDaysBeforeSprint !== undefined ? snap.futureLightDaysBeforeSprint : (sh && sh.futureLightDaysBeforeSprint)) || 0;
    const futNoNew = Number(snap.futureNoNewDaysBeforeSprint !== undefined ? snap.futureNoNewDaysBeforeSprint : (sh && sh.futureNoNewDaysBeforeSprint)) || (futOff + futLight);
    const offNote = futNoNew > 0
      ? (futOff > 0 && futLight > 0
        ? ` · 含 ${futNoNew} 天无新词日（休整 ${futOff} + 保底 ${futLight}）`
        : (futOff > 0 ? ` · 含 ${futOff} 天休整` : ` · 含 ${futLight} 天保底`))
      : '';
    if (snap.isOffDay) {
      subLine = `🛌 休整日 · 0 新词 · 复习可选（连击护航）`;
    } else if (snap.isLightDay) {
      subLine = `🌿 极简保底日 · 0 新词 · 急需复 ${snap.dueReviewCount} 词`;
    } else if (snap.daysLeft !== null && snap.daysLeft >= 0) {
      if (snap.phaseId === 'sprint') {
        subLine = `冲刺期 · 待复 ${snap.dueReviewCount} + 模考 · ${todayBudget}m`;
      } else if (snap.dayType === 'weekend') {
        subLine = snap.weekendNewPace === 'uniform'
          ? `周末均速 · 新词 ${snap.dailyNewQuota} + 复 ${snap.dueReviewCount} · ${todayBudget}m`
          : `周末真题日 · 新词 ${snap.dailyNewQuota} + 真卷复盘 · ${todayBudget}m`;
      } else {
        subLine = `工作日 · 新词 ${snap.dailyNewQuota} + 复 ${snap.dueReviewCount} · ${todayBudget}m`;
      }
    }

    const tooltipParts = [
      `雅思倒计时 ${daysText} · ${snap.phaseLabel} · ${healthBadge}`,
      `工作日 ${wdMin}m / 周末 ${weMin}m（今日预算 ${todayBudget}m${offNote}）`
    ];
    if (sh && sh.mockCadenceLabel) tooltipParts.push(sh.mockCadenceLabel);
    const fullTooltip = `${tooltipParts.join(' · ')}（点击调整计划）`;
    el.title = fullTooltip;

    const healthDotHtml = (snap.daysLeft !== null && snap.daysLeft >= 0)
      ? `<span class="sc-health-dot is-${escapeHtml(healthLevel)}" title="${escapeHtml(healthBadge)}" aria-label="${escapeHtml(healthBadge)}">${healthDot}</span>`
      : '';
    const miniHealthCls = (snap.daysLeft !== null && snap.daysLeft >= 0) ? `is-health-${healthLevel}` : '';

    el.innerHTML = `
      <div class="sc-full">
        <div class="sc-top">
          <span class="sc-top-left">
            <span class="sc-days ${urgencyCls}">${escapeHtml(daysText)}</span>
            ${healthDotHtml}
          </span>
          <span class="sc-phase-pill ${phaseCls}">${escapeHtml(snap.phaseLabel)}</span>
        </div>
        <div class="sc-sub">${escapeHtml(subLine)}</div>
      </div>
      <div class="sc-mini-pill ${urgencyCls} ${miniHealthCls}" title="${escapeHtml(fullTooltip)}">${escapeHtml(miniText)}</div>
    `;
    el.onclick = () => {
      if (typeof openStudyPlanModal === 'function') openStudyPlanModal();
    };
  }

  // Render Sidebar Navigation & Stats
  function renderSidebar(data) {
    renderSidebarCountdown(data);
    const nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    const snapSide = typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot(data) : null;
    const dueSrsCount = (snapSide && typeof snapSide.dueReviewCount === 'number')
      ? snapSide.dueReviewCount
      : (typeof countDueSrs === 'function' ? countDueSrs(data) : getDueSrsList(data).length);
    const dueBufCount = (snapSide && typeof snapSide.dueBufferedCount === 'number') ? snapSide.dueBufferedCount : 0;
    const pendingNotes = data.notes.filter(n => !data.masteredSet.has(n.id)).length;
    const doneModsCnt = (snapSide && snapSide.checkpoints)
      ? MODULE_ORDER.filter(m => snapSide.checkpoints[m] && snapSide.checkpoints[m].todayCompleted).length
      : 0;
    const remModsCnt = Math.max(0, MODULE_ORDER.length - doneModsCnt);
    const isOffDaySide = Boolean(snapSide && (snapSide.isOffDay || snapSide.todayOverride === 'off'));
    const focusBadgeText = isOffDaySide
      ? '休整日'
      : (remModsCnt > 0
        ? `剩${remModsCnt}科`
        : (dueSrsCount > 0 ? `复${dueSrsCount}` : '✓'));
    const focusBadgeTitle = isOffDaySide
      ? `今日已设为休整日（不计缺勤、不降连续打卡）· 当前到期 ${dueSrsCount} 词可随时选练`
      : `今日节奏：已完成 ${doneModsCnt}/4 科（剩 ${remModsCnt} 科）· 今日急需复习 ${dueSrsCount} 词${dueBufCount > 0 ? `（另有 ${dueBufCount} 词温和缓冲）` : ''} · 未掌握笔记 ${pendingNotes} 篇`;

    const mockHistCount = Array.isArray(data.mockHistory) ? data.mockHistory.length : 0;
    const mockIconSvg = (typeof NAV_ICONS !== 'undefined' && NAV_ICONS.mock)
      || '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="1.8" y="2.5" width="12.4" height="8.5" rx="1.4"/><line x1="5.5" y1="13.5" x2="10.5" y2="13.5"/><line x1="8" y1="11" x2="8" y2="13.5"/></svg>';
    const focusBtnHtml = `
      <button type="button" class="nav-btn nav-btn-focus ${currentModule === 'focus' ? 'active' : ''}" data-mod="focus" title="今日学习 · ${focusBadgeTitle}">
        <span class="nav-btn-left">
          <span class="nav-svg-icon">${NAV_ICONS.focus}</span>
          <span class="nav-text-label">今日学习</span>
        </span>
        <span class="nav-due-pill" title="${focusBadgeTitle}">${focusBadgeText}</span>
      </button>
      <button type="button" class="nav-btn nav-btn-mock ${currentModule === 'mock' ? 'active' : ''}" data-mod="mock" title="🖥️ 考场真卷 · 1:1 剑桥机考大厅（已实测 ${mockHistCount} 次）">
        <span class="nav-btn-left">
          <span class="nav-svg-icon">${mockIconSvg}</span>
          <span class="nav-text-label">🖥️ 考场真卷</span>
        </span>
        <span class="nav-count" title="已完成真机模考 ${mockHistCount} 次">${mockHistCount > 0 ? `${mockHistCount} 次` : '1:1'}</span>
      </button>
      <div class="nav-divider"></div>
    `;

    const modButtonsHtml = MODULE_ORDER.map(key => {
      const m = data.modules[key];
      const noteCnt = data.notes.filter(n => n.module === key).length;
      const kbCnt = data.knowledge.filter(k => k.module === key).length;
      const packItemCnt = data.packs.filter(p => p.module === key).reduce((acc, p) => acc + (p.items ? p.items.length : 0), 0);
      const active = key === currentModule ? 'active' : '';
      return `
        <button type="button" class="nav-btn ${active}" data-mod="${key}" title="${escapeHtml(m.name)}（笔记 ${noteCnt} · 知识库 ${kbCnt} · 词库 ${packItemCnt}）">
          <span class="nav-btn-left">
            <span class="nav-svg-icon">${NAV_ICONS[key] || ''}</span>
            <span class="nav-text-label">${escapeHtml(m.name)}</span>
          </span>
          <span class="nav-count" title="笔记 ${noteCnt} · 知识库 ${kbCnt} · 词库 ${packItemCnt}">${noteCnt} · ${kbCnt}</span>
        </button>
      `;
    }).join('');

    nav.innerHTML = focusBtnHtml + modButtonsHtml;

    nav.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        navigateTo(btn.dataset.mod, currentView);
      });
    });

    const totalNotes = data.notes.length;
    const masteredCnt = data.notes.filter(n => data.masteredSet.has(n.id)).length;
    const totalPackWords = data.packs.reduce((acc, p) => acc + (p.items ? p.items.length : 0), 0);
    const srsSolid = Object.values(data.srs || {}).filter(e => e && (e.level || 0) >= 3).length;

    const statsEl = document.getElementById('stats-box');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-item"><span class="stat-num">${totalNotes}</span><span class="stat-label">笔记精析</span></div>
        <div class="stat-item"><span class="stat-num accent">${masteredCnt}</span><span class="stat-label">已掌握笔记</span></div>
        <div class="stat-item"><span class="stat-num">${totalPackWords}</span><span class="stat-label">分级词库</span></div>
        <div class="stat-item"><span class="stat-num accent">${srsSolid}</span><span class="stat-label">已巩固词条</span></div>
      `;
    }
    updateDirtyBadge();
  }

  if (typeof window !== 'undefined') {
    window.getSharedAudioContext = getSharedAudioContext;
    window.unlockSharedAudioContext = unlockSharedAudioContext;
    window.getPersistentAudioEl = getPersistentAudioEl;
    window.unlockPersistentAudio = unlockPersistentAudio;
    window.applyAudioPlaybackRate = applyAudioPlaybackRate;
  }

  bindAudioBedrockGestureUnlock();
  initInputModalityController();
