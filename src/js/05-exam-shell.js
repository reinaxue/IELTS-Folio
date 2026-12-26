  // =========================================================================
  // Official CD-IELTS Exam Mode Engine (Q2 + Q3 + Q5)
  // =========================================================================
  let examPinnedDrawerOpen = false;

  function buildExamPinnedDrawerInner(data, mod, taskId) {
    if (typeof getPinnedDigest !== 'function' || !mod) return '';
    const digest = getPinnedDigest(data, mod);
    const total = digest.tips.length + digest.cards.length;
    if (total === 0) return '';
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <strong style="font-size:13px;color:var(--ochre);">📌 本科考前锦囊（${total} 条置顶）</strong>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(taskId || '')}">+ 💡 记一条心得</button>
          <button type="button" class="btn btn-sm" id="exam-btn-pinned-close">收起 ×</button>
        </div>
      </div>
      <div class="pinned-tips-strip-body" style="margin-top:0;padding-top:8px;">
        ${digest.tips.map(t => {
          const tIcon = t.tone === 'muted' ? '⚠️ ' : '📌 ';
          const tHtml = typeof formatTipBody === 'function' ? formatTipBody(t.text, tIcon) : `${tIcon}${formatRich(t.text)}`;
          return `
          <div class="pinned-tips-item">
            <div style="flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;">
              <div style="flex:1;min-width:180px;">${tHtml}</div>
              ${t.tag ? `<span class="compact-tag-pill"># ${escapeHtml(t.tag)}</span>` : ''}
            </div>
          </div>
        `;
        }).join('')}
        ${digest.cards.map(c => `
          <div class="pinned-tips-item">
            <div style="flex:1;min-width:0;">
              <strong>${c.type === 'note' ? '📝' : (c.type === 'table' ? '📊' : '📋')} ${escapeHtml(c.title)}</strong>
              ${c.subtitle ? `<span style="color:var(--ink-muted);margin-left:6px;font-size:12px;">${escapeHtml(c.subtitle)}</span>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function refreshExamPinnedDrawer() {
    if (!examState.active) return;
    const data = getMergedData();
    const mod = examState.module;
    const task = examState.tasks[examState.taskIdx] || examState.tasks[0];
    const digest = typeof getPinnedDigest === 'function' ? getPinnedDigest(data, mod) : { tips: [], cards: [] };
    const cnt = digest.tips.length + digest.cards.length;
    const peekBtn = document.getElementById('exam-btn-pinned-peek');
    const drawerEl = document.getElementById('exam-pinned-drawer');
    if (peekBtn) {
      peekBtn.textContent = `📌 锦囊 (${cnt})`;
      peekBtn.style.display = cnt > 0 ? 'inline-flex' : 'none';
      peekBtn.classList.toggle('btn-accent-soft', examPinnedDrawerOpen && cnt > 0);
    }
    if (drawerEl) {
      if (cnt > 0) {
        drawerEl.innerHTML = buildExamPinnedDrawerInner(data, mod, task ? task.id : '');
        drawerEl.style.display = examPinnedDrawerOpen ? 'flex' : 'none';
        const closeBtn = document.getElementById('exam-btn-pinned-close');
        if (closeBtn) {
          closeBtn.addEventListener('click', () => {
            examPinnedDrawerOpen = false;
            drawerEl.style.display = 'none';
            if (peekBtn) peekBtn.classList.remove('btn-accent-soft');
          });
        }
        drawerEl.querySelectorAll('[data-exam-quick-tip]').forEach(btn => {
          btn.addEventListener('click', () => {
            if (typeof openQuickNoteModal === 'function') {
              openQuickNoteModal({ mode: 'tip', mod: examState.module, source: btn.dataset.examQuickTip || (task && task.id) || '' });
            }
          });
        });
      } else {
        examPinnedDrawerOpen = false;
        drawerEl.innerHTML = '';
        drawerEl.style.display = 'none';
      }
    }
  }

  function copyTextToClipboard(text, successMsg) {
    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast(successMsg); }
      catch (e) { showToast('复制失败，请手动复制'); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  // =========================================================================
  // Speaking Part-Aware Engine, Local Pre-Check & 16kHz Mono WAV Exporter
  // =========================================================================
  function normalizeSpeakingNoteCard(n) {
    const sc = (n && n.speakingCard) || {};
    return {
      id: n.id, module: 'speaking', part: sc.part || n.source || 'Speaking 话题卡',
      timeLimitSec: Number(sc.timeLimitSec || n.timeLimitSec) || 0,
      title: n.title, cueCardTitle: sc.cueCardTitle || '', prompt: n.prompt,
      questions: Array.isArray(sc.questions) ? sc.questions : null,
      cuePoints: sc.cuePoints || [], versions: sc.versions || n.writingVersions || [],
      idioms: sc.idioms || [], pronunciationTips: sc.pronunciationTips || [],
      shadowScripts: Array.isArray(sc.shadowScripts) ? sc.shadowScripts : null, isStarter: false
    };
  }

  const SH_CONTR = { "i'm": 'i am', "i'd": 'i would', "i've": 'i have', "i'll": 'i will', "it's": 'it is', "that's": 'that is', "there's": 'there is', "we're": 'we are', "we've": 'we have', "they're": 'they are', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'cannot', "won't": 'will not', "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not', "hasn't": 'has not', "wouldn't": 'would not', "couldn't": 'could not', "shouldn't": 'should not' };

  function getSpeakingShadowOptions(card, qIdx) {
    const out = [], qi = Number(qIdx) || 0;
    const ss = card && Array.isArray(card.shadowScripts) ? card.shadowScripts : [];
    const hit = ss.find(s => Number(s && s.qIdx) === qi) || (detectSpeakingPart(card) === 'P2' ? ss[0] : null);
    if (hit && Array.isArray(hit.stances)) {
      hit.stances.forEach(s => {
        if (s && s.text) out.push({ label: s.label || '立场 A', band: s.band || '7.0–7.5', text: s.text, marked: s.marked || s.text, cn: s.cn || '', cloze: Array.isArray(s.cloze) ? s.cloze : [] });
      });
    }
    const vers = card && Array.isArray(card.versions) ? card.versions : [];
    const qTagRe = new RegExp(`\\bQ${qi + 1}\\b`, 'i');
    vers.forEach(v => {
      if (!v || !v.text) return;
      if (detectSpeakingPart(card) !== 'P2' && /\bQ\d+\b/i.test(v.tag || '') && !qTagRe.test(v.tag || '')) return;
      out.push({ label: v.tag || 'Band 8.0 进阶', band: '8.0+', text: v.text, marked: v.text, cn: v.note ? stripRich(v.note) : '', cloze: [] });
    });
    return out;
  }

  function getActiveShadowScript(card, sp) {
    const opts = getSpeakingShadowOptions(card, sp ? sp.qIdx : 0);
    if (!opts.length) return null;
    const idx = Math.min(opts.length - 1, Math.max(0, Number(sp && sp.shadowStanceIdx) || 0));
    return opts[idx];
  }

  function alignShadowSpeech(referenceText, transcript) {
    const canon = w => {
      let b = w;
      if (typeof wfGetSpellingVariants === 'function') wfGetSpellingVariants(w).forEach(v => { if (v < b) b = v; });
      else if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV[w] && UK_US_EQUIV[w] < b) b = UK_US_EQUIV[w];
      return b;
    };
    const normToks = s => {
      const raw = String(s || '').replace(/[’‘]/g, "'").match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g) || [];
      const out = [];
      raw.forEach(w => {
        const lw = w.toLowerCase();
        const exp = SH_CONTR[lw];
        if (exp) exp.split(' ').forEach(p => out.push({ orig: w, norm: canon(p) }));
        else out.push({ orig: w, norm: canon(lw) });
      });
      return out;
    };
    const rToks = normToks(referenceText), hToks = normToks(transcript);
    if (!rToks.length) return null;
    const n = rToks.length, m = hToks.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = rToks[i].norm === hToks[j].norm ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const tokens = [];
    let i = 0, j = 0, matched = 0;
    while (i < n) {
      if (j < m && rToks[i].norm === hToks[j].norm) {
        tokens.push({ word: rToks[i].orig, status: 'ok' });
        matched++; i++; j++;
      } else if (j < m && dp[i][j + 1] > dp[i + 1][j]) {
        j++;
      } else {
        const heard = (j < m && dp[i + 1][j + 1] === dp[i][j]) ? hToks[j++].orig : '';
        tokens.push({ word: rToks[i].orig, status: heard ? 'sub' : 'miss', heard });
        i++;
      }
    }
    // Collapse duplicate contraction display tokens (keep status ok if all parts ok)
    const collapsed = [];
    tokens.forEach(t => {
      const prev = collapsed[collapsed.length - 1];
      if (prev && prev.word === t.word && t.word.includes("'")) {
        if (t.status !== 'ok') { prev.status = t.status; if (t.heard) prev.heard = t.heard; }
      } else collapsed.push({ ...t });
    });
    const okC = collapsed.filter(t => t.status === 'ok').length;
    const accuracyPct = Math.round((okC / Math.max(1, collapsed.length)) * 100);
    const missedWords = collapsed.filter(t => t.status !== 'ok').map(t => t.heard ? `${t.word}(听成:${t.heard})` : t.word);
    return { accuracyPct, matched: okC, total: collapsed.length, missedWords, tokens: collapsed };
  }

  const SH_ACRONYM_RE = /^(?:AI|IT|UK|US|TV|ID|PC|VR|GPS|CEO|MBA|NGO|COVID|IELTS|CD|FAA|VIP)$/;

  function normalizeShadowStressCase(raw) {
    const s = String(raw || '');
    const normWord = (w, cap) => {
      if (SH_ACRONYM_RE.test(w)) return w;
      const lw = w.toLowerCase();
      return cap ? lw[0].toUpperCase() + lw.slice(1) : lw;
    };
    return s.replace(/\*([^*]+)\*/g, (_full, inner, offset) => {
      const before = s.slice(0, offset).replace(/(?:\s*\/\s*|\s)+$/g, '');
      const atStart = !before || /[.!?]["'”’)]*$/.test(before);
      let first = true;
      const norm = inner.replace(/\b(?:[A-Z]{2,}|A(?=\s+[A-Z]{2,}))\b/g, (w, idx) => {
        const cap = atStart && first && idx === 0;
        first = false;
        return normWord(w, cap);
      });
      return `*${norm}*`;
    });
  }

  function renderSpeakingShadowCardHtml(card, sp) {
    const opts = getSpeakingShadowOptions(card, sp.qIdx);
    if (!opts.length) return '';
    const idx = Math.min(opts.length - 1, Math.max(0, Number(sp.shadowStanceIdx) || 0));
    const cur = opts[idx];
    const isCloze = Boolean(sp.shadowCloze);
    const peekSet = (sp.shadowPeeked instanceof Set) ? sp.shadowPeeked : new Set();
    const tabs = opts.map((o, oi) => `<button type="button" class="mode-pill ${oi === idx ? 'active' : ''}" data-sh-stance="${oi}">${escapeHtml(o.label)}</button>`).join('');
    const normMarked = normalizeShadowStressCase(cur.marked || cur.text);
    let bodyHtml = '';
    if (!isCloze) {
      bodyHtml = escapeHtml(normMarked)
        .replace(/\s*\/\s*/g, '\u0001')
        .replace(/\*([^*]+)\*/g, '<u class="sp-stress">$1</u>')
        .replace(/\u0001/g, ' <span class="sp-slash">/</span> ');
    } else {
      const clWords = (cur.cloze && cur.cloze.length)
        ? cur.cloze.map(w => w.toLowerCase())
        : (cur.text.match(/[a-zA-Z]{5,}/g) || []).filter((w, wi) => wi % 3 === 0).slice(0, 6).map(w => w.toLowerCase());
      const used = new Set();
      let slotI = 0;
      bodyHtml = escapeHtml(normMarked)
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/\s*\/\s*/g, '\u0001')
        .replace(/\b([a-zA-Z]{3,})\b/g, m => {
          const lw = m.toLowerCase();
          if (clWords.includes(lw) && !used.has(lw)) {
            used.add(lw);
            const si = slotI++;
            return peekSet.has(si)
              ? `<button type="button" class="sp-cloze-blank is-open" data-sh-peek="${si}" data-sh-w="${escapeHtml(m)}">${escapeHtml(m)}</button>`
              : `<button type="button" class="sp-cloze-blank" data-sh-peek="${si}" data-sh-w="${escapeHtml(m)}">${'_'.repeat(Math.min(8, Math.max(4, m.length)))}</button>`;
          }
          return m;
        })
        .replace(/\u0001/g, ' <span class="sp-slash">/</span> ');
    }
    return `<div class="cue-card-box sp-shadow-card" id="sp-shadow-card"><div class="sp-between" style="margin-bottom:6px;"><div class="sp-row">${tabs}</div><div class="sp-row">${supportsTTS ? `<button type="button" class="btn btn-sm" id="btn-sh-tts-slow">🔊 0.85x</button><button type="button" class="btn btn-primary btn-sm" id="btn-sh-tts-norm">🔊 原速跟读</button>` : ''}<button type="button" class="btn btn-sm" id="btn-sh-cloze">${isCloze ? '👁 完整' : '🙈 挖空'}</button></div></div><div class="sp-shadow-text">${bodyHtml}</div>${cur.cn ? `<div class="sp-shadow-cn">${escapeHtml(cur.cn)}</div>` : ''}<div class="sp-faint" style="margin-top:4px;">💡 <code>/</code> 为自然换气停顿 · 下划线为重读词 · 录完自动逐词比对发音清晰度，导出 <code>.wav</code> 可发给 Antigravity 听音精批</div></div>`;
  }

  function extractSpeakingSlotParts(card, slotKey) {
    const raw = String(slotKey || '');
    const m = raw.match(/^(.+)#(Q\d+)$/);
    if (m) return { topicId: m[1], qTag: m[2], isMultiQ: true };
    const topicId = (card && card.id) ? String(card.id) : raw;
    return { topicId, qTag: 'Q1', isMultiQ: false };
  }

  function clearSpeakingSlotActiveDraft(slotKey) {
    if (!slotKey) return;
    if (typeof localState !== 'undefined' && localState && localState.uiMemory && localState.uiMemory.activeDrafts) {
      if (Object.prototype.hasOwnProperty.call(localState.uiMemory.activeDrafts, slotKey)) {
        if (typeof setActiveDraft === 'function') {
          setActiveDraft(slotKey, '');
          if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
        } else {
          delete localState.uiMemory.activeDrafts[slotKey];
        }
        return;
      }
    }
    if (typeof getActiveDraft === 'function' && getActiveDraft(slotKey)) {
      if (typeof setActiveDraft === 'function') {
        setActiveDraft(slotKey, '');
        if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
      }
    }
  }

  function clearSpeakingSlotNoteMemory(card, slotKey) {
    const { topicId, qTag, isMultiQ } = extractSpeakingSlotParts(card, slotKey);
    if (!topicId || typeof getMergedData !== 'function' || typeof updateNoteMemory !== 'function') return false;
    const merged = getMergedData();
    const cur = merged && merged.noteMemory && merged.noteMemory[topicId];
    if (!cur || typeof cur !== 'object') return false;

    let changed = false;
    const patch = {};

    // Clear direct noteMemory[id].questionAttempts[qKey] / noteMemory[id].localDiag if present
    let directHasSibling = false;
    if (cur.questionAttempts && typeof cur.questionAttempts === 'object') {
      const nextDirectQa = { ...cur.questionAttempts };
      let directQaChanged = false;
      if (Object.prototype.hasOwnProperty.call(nextDirectQa, qTag)) { delete nextDirectQa[qTag]; directQaChanged = true; }
      if (slotKey !== qTag && Object.prototype.hasOwnProperty.call(nextDirectQa, slotKey)) { delete nextDirectQa[slotKey]; directQaChanged = true; }
      directHasSibling = Object.keys(nextDirectQa).some(k => {
        const v = nextDirectQa[k];
        return v && (v.transcript || v.localDiag || v.durationSec);
      });
      if (directQaChanged) { patch.questionAttempts = nextDirectQa; changed = true; }
    }
    if (cur.localDiag && (!isMultiQ || !directHasSibling)) {
      patch.localDiag = null;
      changed = true;
    }

    // Clear noteMemory[id].lastAttempt (preserving sibling Q2/Q3 entries, examinerFeedback, reviewCount, bestScore)
    if (cur.lastAttempt && typeof cur.lastAttempt === 'object') {
      const la = { ...cur.lastAttempt };
      let laChanged = false;
      let oldSlotRec = null;
      let hasSibling = false;
      let matchesSibling = false;
      if (la.questionAttempts && typeof la.questionAttempts === 'object') {
        const nextQa = { ...la.questionAttempts };
        if (Object.prototype.hasOwnProperty.call(nextQa, qTag)) { oldSlotRec = nextQa[qTag]; delete nextQa[qTag]; laChanged = true; }
        if (slotKey !== qTag && Object.prototype.hasOwnProperty.call(nextQa, slotKey)) { if (!oldSlotRec) oldSlotRec = nextQa[slotKey]; delete nextQa[slotKey]; laChanged = true; }
        const remKeys = Object.keys(nextQa).filter(k => {
          const v = nextQa[k];
          return v && (v.transcript || v.localDiag || v.durationSec);
        });
        hasSibling = remKeys.length > 0;
        if (hasSibling && la.transcript) {
          const oldTr = oldSlotRec ? String(oldSlotRec.transcript || '') : '';
          matchesSibling = remKeys.some(k => {
            const sTr = String((nextQa[k] && nextQa[k].transcript) || '');
            return sTr && sTr === String(la.transcript) && sTr !== oldTr;
          });
        }
        if (laChanged) {
          la.questionAttempts = nextQa;
          const prevCleared = Array.isArray(la.clearedSlots) ? la.clearedSlots : [];
          la.clearedSlots = Array.from(new Set([...prevCleared, qTag, ...(slotKey !== qTag ? [slotKey] : [])]));
        }
      }
      const belongsToOtherSlot = Boolean(isMultiQ && hasSibling && ((la.slotKey && la.slotKey !== slotKey) || matchesSibling));
      if (!belongsToOtherSlot) {
        if (la.localDiag !== null && la.localDiag !== undefined) { la.localDiag = null; laChanged = true; }
        if (la.transcript) { la.transcript = ''; laChanged = true; }
        if (la.slotKey === slotKey) { delete la.slotKey; laChanged = true; }
      }
      if (laChanged) {
        la.ts = typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString();
        patch.lastAttempt = la;
        changed = true;
      }
    }

    if (!changed) return false;
    if (cur.lastReviewed) patch.lastReviewed = cur.lastReviewed;
    updateNoteMemory(topicId, patch);
    return true;
  }

  function resetSpeakingAutoLitPhrases(card, slotKey) {
    const sp = trainerState.speaking;
    if (!sp || !slotKey) return;
    const oldTrLower = String((sp.transcripts && sp.transcripts[slotKey]) || '').toLowerCase();
    const autoMap = sp.autoUsedPhrasesBySlot && typeof sp.autoUsedPhrasesBySlot === 'object' ? sp.autoUsedPhrasesBySlot : null;
    const autoSet = autoMap && autoMap[slotKey] instanceof Set ? autoMap[slotKey] : null;
    const manualSet = sp.manualUsedPhrases instanceof Set ? sp.manualUsedPhrases : null;
    if (!(sp.usedPhrases instanceof Set) || !sp.usedPhrases.size) {
      if (autoMap) delete autoMap[slotKey];
      return;
    }

    const { topicId, isMultiQ } = extractSpeakingSlotParts(card, slotKey);
    const siblingPrefix = `${topicId}#`;
    const isKeptBySibling = phrase => {
      if (!isMultiQ) return false;
      if (autoMap) {
        for (const k of Object.keys(autoMap)) {
          if (k !== slotKey && k.startsWith(siblingPrefix) && autoMap[k] instanceof Set && autoMap[k].has(phrase)) {
            return true;
          }
        }
      }
      if (sp.transcripts && typeof sp.transcripts === 'object') {
        for (const k of Object.keys(sp.transcripts)) {
          if (k !== slotKey && k.startsWith(siblingPrefix)) {
            const sibLower = String(sp.transcripts[k] || '').toLowerCase();
            if (sibLower && matchPhraseInTranscript(phrase, sibLower)) return true;
          }
        }
      }
      return false;
    };

    const toRemove = [];
    sp.usedPhrases.forEach(w => {
      if (manualSet && manualSet.has(w)) return;
      const wasAutoForSlot = Boolean(autoSet && autoSet.has(w));
      const matchedOldTr = Boolean(oldTrLower && matchPhraseInTranscript(w, oldTrLower));
      if ((wasAutoForSlot || matchedOldTr) && !isKeptBySibling(w)) {
        toRemove.push(w);
      }
    });

    toRemove.forEach(w => sp.usedPhrases.delete(w));
    if (autoMap) delete autoMap[slotKey];

    if (toRemove.length && typeof document !== 'undefined') {
      const scope = spScope();
      const chips = scope && typeof scope.querySelectorAll === 'function' ? scope.querySelectorAll('[data-use-phrase]') : [];
      chips.forEach(chip => {
        const w = chip && chip.dataset ? chip.dataset.usePhrase : '';
        if (w && toRemove.includes(w)) {
          chip.classList.remove('is-used');
          const enEl = chip.querySelector('.phrase-chip-en');
          if (enEl) enEl.textContent = '○ ' + w;
        }
      });
      const cntEl = (scope && typeof scope.querySelector === 'function' ? scope.querySelector('#sp-used-count') : null) || document.getElementById('sp-used-count');
      if (cntEl && Array.isArray(sp.activePhrases)) {
        cntEl.textContent = String(sp.activePhrases.filter(p => sp.usedPhrases.has(p.w)).length);
      }
    }
  }

  function resetSpeakingSlotForNewAttempt(card, slotKey, opts) {
    const o = opts || {};
    const sp = trainerState.speaking;
    const activeCard = card || sp._activeCardRef || null;
    const part = activeCard ? detectSpeakingPart(activeCard) : 'P2';
    const scope = typeof document !== 'undefined' ? spScope() : null;

    // 1. Stop any running timer & telemetry (including previous Web Speech API session)
    if (typeof stopSpeakingTelemetry === 'function') stopSpeakingTelemetry(sp);
    if (sp.recTimerHandle) { clearInterval(sp.recTimerHandle); sp.recTimerHandle = null; }
    stopSpeakingClock();

    // 2. Reset auto-lit phrase chips for this slot BEFORE clearing old transcript
    resetSpeakingAutoLitPhrases(activeCard, slotKey);

    // 3. Clear old audio (memory, DOM playback element, IndexedDB) & prevent stale preload race
    sp._preloadSeq = (sp._preloadSeq || 0) + 1;
    sp._preloadedSlotKey = o.keepPreloadedSlot !== false ? slotKey : null;
    if (sp.recAudioUrl) { try { URL.revokeObjectURL(sp.recAudioUrl); } catch (e) {} sp.recAudioUrl = null; }
    sp.recAudioBlob = null;
    sp.recAudioTopicId = null;
    if (!o.keepRecChunks) sp.recChunks = [];
    sp.recSeconds = 0;
    sp.recError = '';
    if (sp._recExamLoggedKey && String(sp._recExamLoggedKey).startsWith(`${slotKey}|`)) {
      sp._recExamLoggedKey = null;
    }
    if (scope && typeof scope.querySelector === 'function') {
      const audioEl = scope.querySelector('#speak-rec-audio');
      if (audioEl) {
        try { audioEl.pause(); audioEl.removeAttribute('src'); audioEl.load(); } catch (e) {}
      }
    }
    if (sp.recordedSlots) delete sp.recordedSlots[slotKey];
    if (sp.acousticBySlot) delete sp.acousticBySlot[slotKey];
    if (typeof deleteTopicAudio === 'function') deleteTopicAudio(slotKey);

    // 4. Clear old transcript (memory, DOM textarea, activeDraft if present)
    if (sp.transcripts) delete sp.transcripts[slotKey];
    clearSpeakingSlotActiveDraft(slotKey);
    const taId = o.transcriptId || (sp._isExamContext ? 'exam-sp-transcript' : 'sp-transcript-input');
    if (typeof document !== 'undefined' && taId) {
      const ta = document.getElementById(taId);
      if (ta) ta.value = '';
    }

    // 5. Clear old local diagnostic (memory, DOM precheck card, noteMemory current slot only)
    if (sp.localDiagBySlot) delete sp.localDiagBySlot[slotKey];
    if (scope && typeof scope.querySelector === 'function') {
      const diagCard = scope.querySelector('#sp-local-precheck-card');
      if (diagCard && diagCard.parentNode) diagCard.parentNode.removeChild(diagCard);
    }
    clearSpeakingSlotNoteMemory(activeCard, slotKey);

    // 6. Reset timer fresh to current preset (or 00:00 in count-up; P2 prep -> speak full speakSec)
    sp.timerOvertime = 0;
    if (part === 'P2' && sp.phase === 'prep' && sp.timerMode !== 'up') {
      const spec = getSpeakingTimerSpec(activeCard);
      sp.phase = 'speak';
      sp.timerPreset = Number(sp.speakSecTarget) || spec.speakSec;
      sp.timerLeft = sp.timerPreset;
      sp.timerElapsed = 0;
    } else if (sp.timerMode === 'up') {
      sp.timerElapsed = 0;
    } else {
      sp.timerLeft = sp.timerPreset;
      sp.timerElapsed = 0;
    }
    updateSpeakingTimerDom(activeCard);
  }

  function clearSpeakingRecordingSlot(slotKey, onRefresh, cardOpt) {
    resetSpeakingSlotForNewAttempt(cardOpt || trainerState.speaking._activeCardRef, slotKey, { keepPreloadedSlot: true });
    if (onRefresh) onRefresh();
  }

  function renderSpeakingStudySectionHtml(card, tab, refHintHtml) {
    const verHtml = (card.versions && card.versions.length)
      ? `<div class="speaking-box" style="margin:0;">${card.versions.map(v => `<div class="ver-entry"><div class="sp-between">${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : '<span></span>'}${supportsTTS ? `<button type="button" class="btn btn-sm" data-speak-text="${escapeHtml(v.text)}">🔊 试听</button>` : ''}</div><div class="en-hero" style="font-size:13.8px;">${escapeHtml(v.text)}</div>${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}</div>`).join('')}</div>`
      : '';
    const idHtml = (card.idioms && card.idioms.length)
      ? `<div class="sp-idiom-list">${card.idioms.map(id => `<div class="sp-idiom-row" data-idiom-speak="${escapeHtml(id.phrase)}"><div><strong>${escapeHtml(id.phrase)}</strong>${supportsTTS ? `<button type="button" class="btn btn-sm sp-idiom-tts" data-speak="${escapeHtml(id.phrase)}">🔊</button>` : ''}</div><span>${escapeHtml(id.meaning)}</span></div>`).join('')}</div>`
      : '';
    const prHtml = (card.pronunciationTips && card.pronunciationTips.length)
      ? `<ul class="cue-list">${card.pronunciationTips.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>`
      : '';
    if (tab === 'all') {
      return [
        verHtml,
        idHtml ? `<div class="cue-card-box" style="background:var(--canvas);"><div class="mini-label">💎 本题地道表达</div>${idHtml}</div>` : '',
        prHtml ? `<div class="cue-card-box" style="background:var(--canvas);"><div class="mini-label">🎵 发音与连读要点</div>${prHtml}</div>` : ''
      ].filter(Boolean).join('');
    }
    if (tab === 'models') return verHtml || '<div class="sp-faint">本题暂无内置范答，可复制评审包由 Antigravity 生成 Band 8.0+ 升格版。</div>';
    if (tab === 'idioms') return idHtml || '<div class="sp-faint">本题暂无专属表达，可切换右侧至 SRS 词库。</div>';
    if (tab === 'pr') return prHtml || '<div class="sp-faint">注意自然缩略（I\'m / I\'d）与关键词重音。</div>';
    return refHintHtml || '<div class="sp-faint">暂无考官评语。录完导出 <code>.wav</code> 并复制评审包发给 Antigravity，批改后点击「📥 导入评语」即可常驻显示。</div>';
  }

  function detectSpeakingPart(card) {
    if (!card || typeof card !== 'object') return 'P2';
    const meta = `${card.part || ''} ${card.id || ''} ${card.title || ''}`;
    if (/\bpart\s*1\b|\bp1[a-z]?\b|日常高频/i.test(meta)) return 'P1';
    if (/\bpart\s*3\b|\bp3[a-z]?\b|抽象思辨|深度思辨/i.test(meta)) return 'P3';
    if (/\bpart\s*2\b|\bp2[a-z]?\b|cue\s*card|独白/i.test(meta)) return 'P2';
    if (card.cueCardTitle || /^describe\s+a\b/i.test(String(card.prompt || card.title || '').trim())) return 'P2';
    if (Array.isArray(card.questions) && card.questions.length >= 2) return 'P1';
    if (/(?:^|\s)1[).、]\s+\S+[\s\S]+(?:^|\s)2[).、]\s+\S+/.test(String(card.prompt || ''))) return 'P1';
    return 'P2';
  }

  function parseSpeakingQuestions(card) {
    if (!card || typeof card !== 'object') return [];
    const part = detectSpeakingPart(card);
    if (part === 'P2') {
      const mainQ = String(card.cueCardTitle || card.prompt || card.title || '').trim();
      return mainQ ? [mainQ] : [];
    }
    if (Array.isArray(card.questions) && card.questions.length) {
      const clean = card.questions.map(q => String(q || '').trim()).filter(Boolean);
      if (clean.length) return clean;
    }
    const raw = String(card.prompt || card.title || '').trim();
    if (!raw) return [];
    // Backward-compatible auto-split of "1) ... 2) ... 3) ..." or "Q1: ... Q2: ..." or multi-line questions
    const numSplit = raw
      .replace(/\r?\n+/g, ' ')
      .split(/(?:^|\s+)(?:Q?\d{1,2}[).、:：])\s+/i)
      .map(s => s.trim())
      .filter(Boolean);
    if (numSplit.length >= 2) return numSplit;
    const lineSplit = raw.split(/\r?\n+/).map(s => s.replace(/^[-*•\d.)、\s]+/, '').trim()).filter(Boolean);
    if (lineSplit.length >= 2 && lineSplit.every(l => l.endsWith('?') || l.length >= 12)) return lineSplit;
    return [raw];
  }

  function getSpeakingTimerSpec(card) {
    const part = detectSpeakingPart(card);
    const explicit = Number(card && card.timeLimitSec) || 0;
    if (part === 'P1') {
      const sec = explicit > 0 ? explicit : 30;
      return { part: 'P1', autoChain: false, phase: 'speak', presetSec: sec, speakSec: sec, targetMinSec: 25, targetMaxSec: 40, label: `Part 1 · ${sec}s/题` };
    }
    if (part === 'P3') {
      const sec = explicit > 0 ? explicit : 55;
      return { part: 'P3', autoChain: false, phase: 'speak', presetSec: sec, speakSec: sec, targetMinSec: 45, targetMaxSec: 65, label: `Part 3 · ${sec}s/题` };
    }
    const speakSec = explicit > 0 ? explicit : 120;
    return { part: 'P2', autoChain: true, phase: 'prep', presetSec: 60, speakSec, targetMinSec: 90, targetMaxSec: speakSec, label: `Part 2 · 1:00→${formatTimer(speakSec)}` };
  }

  function getSpeakingAudioSlotKey(card, qIdx) {
    if (!card || !card.id) return 'S-UNKNOWN';
    const part = detectSpeakingPart(card);
    const qs = parseSpeakingQuestions(card);
    if (part !== 'P2' && qs.length > 1) {
      const idx = Math.max(0, Math.min(qs.length - 1, Number(qIdx) || 0));
      return `${card.id}#Q${idx + 1}`;
    }
    return card.id;
  }

  function getSpeakingPhaseBadgeText(sp, card) {
    const part = detectSpeakingPart(card);
    if (sp && sp.timerMode === 'up') return `${part} · 正计时`;
    if (sp.autoChain && part === 'P2') {
      const spSec = Number(sp.speakSecTarget) || 120;
      return sp.phase === 'prep' ? '准备 1:00' : `独白 ${formatTimer(spSec)}`;
    }
    if (part === 'P1') return `Part 1 · ${sp.timerPreset}s`;
    if (part === 'P3') return `Part 3 · ${sp.timerPreset}s`;
    return `${formatTimer(sp.timerPreset)} 独白`;
  }

  function applySpeakingCardDefaults(card, opts) {
    if (!card) return;
    const sp = trainerState.speaking, spec = getSpeakingTimerSpec(card);
    const isEx = Boolean((opts && opts.isExam) || (typeof examState !== 'undefined' && examState.active));
    if (sp.timerHandle) { clearInterval(sp.timerHandle); sp.timerHandle = null; }
    sp.timerRunning = sp._timerLinkedToRec = sp.shadowCloze = sp.qTextRevealed = sp.hintsOpen = sp.localSelfCheckOpen = false;
    sp.activeCardId = card.id; sp.timerMode = 'down'; sp.timerElapsed = sp.timerOvertime = 0; sp.speakSecTarget = spec.speakSec;
    if (!(opts && opts.keepQuestion)) sp.qIdx = 0;
    sp.shadowStanceIdx = 0; sp.shadowPeeked = new Set();
    const p2Sh = spec.part === 'P2' && !isEx && sp.practiceMode === 'shadow' && Boolean(getActiveShadowScript(card, sp));
    sp.autoChain = p2Sh ? false : spec.autoChain; sp.phase = p2Sh ? 'speak' : spec.phase;
    sp.timerPreset = sp.timerLeft = p2Sh ? spec.speakSec : spec.presetSec;
    sp.blindListen = spec.part === 'P2' ? false : ((opts && opts.keepBlind) ? sp.blindListen : true);
  }

  function encodePcm16ToWavBuffer(samples, sampleRate) {
    const sr = Math.max(8000, Math.round(Number(sampleRate) || 16000));
    const len = samples ? samples.length : 0;
    const dataBytes = len * 2;
    const buf = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buf);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);
    let offset = 44;
    for (let i = 0; i < len; i++) {
      const s = Math.max(-1, Math.min(1, Number(samples[i]) || 0));
      view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
      offset += 2;
    }
    return buf;
  }

  function encodeAudioBufferToWavBlob(audioBufferOrSamples, sampleRate) {
    let samples = null;
    let sr = Math.max(8000, Math.round(Number(sampleRate) || 16000));
    if (audioBufferOrSamples && typeof audioBufferOrSamples.getChannelData === 'function') {
      sr = Math.max(8000, Math.round(Number(sampleRate) || audioBufferOrSamples.sampleRate || 16000));
      const c0 = audioBufferOrSamples.getChannelData(0);
      if (audioBufferOrSamples.numberOfChannels > 1) {
        const c1 = audioBufferOrSamples.getChannelData(1);
        const mixed = new Float32Array(c0.length);
        for (let i = 0; i < c0.length; i++) mixed[i] = (c0[i] + c1[i]) * 0.5;
        samples = mixed;
      } else {
        samples = c0;
      }
    } else if (audioBufferOrSamples && typeof audioBufferOrSamples.length === 'number') {
      samples = audioBufferOrSamples;
    } else {
      samples = new Float32Array(0);
    }
    return new Blob([encodePcm16ToWavBuffer(samples, sr)], { type: 'audio/wav' });
  }

  function pickSupportedAudioMimeType() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
    for (let i = 0; i < candidates.length; i++) {
      try {
        if (MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
      } catch (e) {}
    }
    return '';
  }

  function convertAudioBlobToWav16k(blob) {
    const fb = { blob, ext: typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(blob && blob.type) : 'webm', sampleRate: 0, converted: false };
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!blob || typeof blob.arrayBuffer !== 'function' || !AC) return Promise.resolve(fb);
    let ctx = null;
    return blob.arrayBuffer().then(raw => {
      ctx = new AC();
      return ctx.decodeAudioData(raw.slice(0));
    }).then(dec => {
      const sr = 16000, len = Math.max(1, Math.ceil(dec.duration * sr));
      const OAC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
      if (OAC) {
        const off = new OAC(1, len, sr), src = off.createBufferSource();
        src.buffer = dec; src.connect(off.destination); src.start(0);
        return off.startRendering().then(r => r.getChannelData(0));
      }
      const c0 = dec.getChannelData(0), c1 = dec.numberOfChannels > 1 ? dec.getChannelData(1) : null, out = new Float32Array(len), ratio = dec.sampleRate / sr;
      for (let i = 0; i < len; i++) {
        const pos = i * ratio, idx = Math.min(c0.length - 1, pos | 0), nxt = Math.min(c0.length - 1, idx + 1), fr = pos - idx;
        const v0 = c1 ? (c0[idx] + c1[idx]) * 0.5 : c0[idx], v1 = c1 ? (c0[nxt] + c1[nxt]) * 0.5 : c0[nxt];
        out[i] = v0 + (v1 - v0) * fr;
      }
      return out;
    }).then(samples => ({ blob: encodeAudioBufferToWavBlob(samples, 16000), ext: 'wav', sampleRate: 16000, converted: true }))
      .catch(() => fb)
      .finally(() => { if (ctx) { try { ctx.close(); } catch (e) {} } });
  }

  if (typeof window !== 'undefined') {
    window.encodeAudioBufferToWavBlob = encodeAudioBufferToWavBlob;
    window.convertAudioBlobToWav16k = convertAudioBlobToWav16k;
    window.pickSupportedAudioMimeType = pickSupportedAudioMimeType;
    window.resetSpeakingSlotForNewAttempt = resetSpeakingSlotForNewAttempt;
    window.clearSpeakingRecordingSlot = clearSpeakingRecordingSlot;
    window.startSpeakingRecordingSession = startSpeakingRecordingSession;
  }

  async function triggerSpeakingAudioExport(slotKey) {
    const sp = trainerState.speaking;
    let srcBlob = sp.recAudioBlob;
    if (!srcBlob && slotKey && typeof loadTopicAudio === 'function') {
      try { const r = await loadTopicAudio(slotKey); if (r && r.blob) srcBlob = r.blob; } catch (e) {}
    }
    if (!srcBlob) { showToast('当前题位暂无录音'); return; }
    const res = await convertAudioBlobToWav16k(srcBlob);
    const safe = String(slotKey || 'speaking').replace(/[^a-zA-Z0-9#_-]/g, '_');
    const url = URL.createObjectURL(res.blob), a = document.createElement('a');
    a.href = url; a.download = `ielts-speaking-${safe}.${res.ext}`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 2500);
    showToast(res.converted ? `已导出 16kHz .wav（${safe}），可直接发给 Antigravity 听音精批！` : `已导出 .${res.ext} 录音`);
  }

  function startSpeakingAcousticMeter(stream, sp) {
    sp._acousticLive = { t: 0, s: 0, cs: 0, spoken: false, pauses: 0, maxS: 0 };
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC || !stream) return;
    try {
      const ctx = new AC(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
      an.fftSize = 1024; src.connect(an);
      const buf = new Float32Array(1024);
      sp._audioCtx = ctx;
      sp._analyserTimer = setInterval(() => {
        const lv = sp._acousticLive;
        if (!lv || !sp.isRecording) return;
        an.getFloatTimeDomainData(buf);
        let sq = 0; for (let i = 0; i < 1024; i++) sq += buf[i] * buf[i];
        const rms = Math.sqrt(sq / 1024);
        lv.t++;
        if (rms > 0.018) { lv.spoken = true; lv.s++; if (lv.cs >= 15) lv.pauses++; lv.cs = 0; }
        else if (lv.spoken) { lv.cs++; if (lv.cs > lv.maxS) lv.maxS = lv.cs; }
        const scope = (typeof examState !== 'undefined' && examState.active) ? document.getElementById('exam-stage-root') : document.getElementById('content-area');
        const bar = scope ? scope.querySelector('#sp-live-level-bar') : null;
        if (bar) bar.style.width = Math.min(100, Math.max(4, Math.round(rms * 420))) + '%';
      }, 100);
    } catch (e) {}
  }

  function finalizeSpeakingAcousticStats(sp, dur) {
    const lv = sp && sp._acousticLive, d = Math.max(0, Number(dur) || 0);
    if (!lv || !lv.t) return { durationSec: d, speechPct: null, silencePct: null, hesitationPauses: 0, maxSilenceSec: 0 };
    if (lv.spoken && lv.cs >= 15) lv.pauses++;
    const speechPct = Math.round((lv.s / lv.t) * 100);
    return { durationSec: d, speechPct, silencePct: Math.max(0, 100 - speechPct), hesitationPauses: lv.pauses, maxSilenceSec: Math.round((lv.maxS / 10) * 10) / 10 };
  }

  function startSpeakingLiveAsr(sp, slotKey, onUpdate) {
    const SR = sp && sp.asrEnabled && typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) return;
    try {
      const rec = new SR();
      let fin = '';
      rec.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
      rec.continuous = true; rec.interimResults = true;
      rec.onresult = ev => {
        if (sp._speechRec !== rec || !sp.isRecording) return;
        let inter = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0] ? ev.results[i][0].transcript : '';
          if (ev.results[i].isFinal) fin += (fin ? ' ' : '') + t.trim(); else inter += t;
        }
        const merged = [fin, inter.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        if (!sp.transcripts) sp.transcripts = {};
        sp.transcripts[slotKey] = merged;
        if (onUpdate) onUpdate(merged);
      };
      rec.onerror = () => {};
      rec.onend = () => { if (sp.isRecording && sp._speechRec === rec) { try { rec.start(); } catch (e) {} } };
      sp._speechRec = rec; rec.start();
    } catch (e) {}
  }

  const SP_FILLER_RE = [
    ['um/uh/er', /\b(?:um+|uh+|er+|erm+)\b/gi], ['like', /\blike\b/gi], ['actually', /\bactually\b/gi],
    ['you know', /\byou\s+know\b/gi], ['basically', /\bbasically\b/gi]
  ];
  const SP_DISCOURSE_MARKERS = 'honestly|to be honest|that said|on the flip side|by and large|personally|if i had to|when it comes to|for instance|as a result|having said that|in fact|to be fair|generally speaking'.split('|');
  const SP_ESSAY_CLICHES = 'furthermore|moreover|in conclusion|every coin has two sides|with the rapid development of|last but not least|in a nutshell|nowadays|as far as i am concerned'.split('|');
  const SP_CHINGLISH_RULES = [
    [/\bi\s+very\s+like\b/i, 'I very like', '用 I really like / quite fond of'],
    [/\bdepend\s+in\b/i, 'depend in', '用 depend on'],
    [/\bdiscuss\s+about\b/i, 'discuss about', 'discuss 直接接宾语'],
    [/\bthere\s+(?:have|has)\b(?!\s+been\b)/i, 'there have/has', '用 there is/are'],
    [/\bmore\s+(?:better|easier|cheaper|faster|bigger)\b/i, 'more better/easier', '避免双重比较级，用 much better'],
    [/\b(?:open|close)\s+the\s+(?:light|tv|computer|phone)\b/i, 'open/close the light', '用 turn on / switch off'],
    [/\bstudy\s+knowledge\b/i, 'study knowledge', '用 acquire/pick up knowledge'],
    [/\bvery\s+enjoy\b/i, 'very enjoy', '用 really enjoy'],
    [/\baccording\s+to\s+me\b/i, 'according to me', '用 in my view / personally']
  ];
  const SP_IRREG_PAST_SET = new Set('was|were|had|did|went|got|made|took|came|saw|knew|thought|found|gave|told|felt|became|left|kept|began|learned|learnt|spent|built|bought|chose|met|read|said|spoke|tried|started|decided|used|visited|realised|realized|discovered'.split('|'));

  const SP_IRREG_MAP = { lose: 'lost', pay: 'paid', stick: 'stuck', take: 'took', get: 'got', make: 'made', come: 'came', go: 'went', feel: 'felt', find: 'found', keep: 'kept', build: 'built', spend: 'spent' };

  function matchPhraseInTranscript(phrase, transcriptLower) {
    const p = String(phrase || '').trim().toLowerCase();
    if (!p || !transcriptLower) return false;
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${esc(p)}\\b`, 'i').test(transcriptLower)) return true;
    const rawParts = p.split(/\s+/);
    if (rawParts.length < 2) return false;
    const hasArt = ['a', 'an', 'the'].includes(rawParts[0]) && rawParts.length >= 3;
    const parts = hasArt ? rawParts.slice(1) : rawParts;
    const flex = parts.map((tok, i) => {
      if (['my', 'your', 'his', 'her', 'our', 'their', "one's"].includes(tok)) return '(?:my|your|his|her|our|their|the)';
      if (i === 0 && tok.length >= 3 && /^[a-z]+$/.test(tok)) {
        const stem = esc(tok.endsWith('e') ? tok.slice(0, -1) : tok);
        const dbl = /[bcdfghjklmnpqrstvwxz]$/.test(tok) ? `|${esc(tok)}${tok.slice(-1)}(?:ed|ing)` : '';
        const irr = SP_IRREG_MAP[tok] ? `|${SP_IRREG_MAP[tok]}` : '';
        return `(?:${stem}(?:e|es|s|ed|d|ing)?${dbl}${irr})`;
      }
      return esc(tok);
    }).join('\\s+');
    return new RegExp(`\\b${hasArt ? '(?:(?:a|an|the)\\s+)?' : ''}${flex}\\b`, 'i').test(transcriptLower);
  }

  function analyzeSpeakingLocalCheck(p) {
    p = p || {};
    const card = p.card || {};
    const part = p.part || detectSpeakingPart(card);
    const spec = getSpeakingTimerSpec(card);
    const transcript = String(p.transcript || '').trim();
    const tLower = transcript.toLowerCase();
    const durationSec = Math.max(0, Math.round(Number(p.durationSec) || 0));
    const acoustic = p.acousticStats || { durationSec, speechPct: null, silencePct: null, hesitationPauses: 0, maxSilenceSec: 0 };
    const words = transcript ? (transcript.match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g) || []) : [];
    const wordCount = words.length;
    const wpm = (wordCount >= 5 && durationSec >= 3) ? Math.round((wordCount / durationSec) * 60) : null;
    const ttr = wordCount >= 10 ? Math.round((new Set(words.map(w => w.toLowerCase())).size / wordCount) * 100) / 100 : null;

    const fillerItems = [];
    let fillerTotal = 0;
    SP_FILLER_RE.forEach(([term, re]) => {
      const m = transcript.match(re);
      const cnt = m ? (term === 'like' ? Math.max(0, m.length - 1) : m.length) : 0;
      if (cnt > 0) { fillerItems.push({ term, count: cnt }); fillerTotal += cnt; }
    });
    const hasTerm = term => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(tLower);
    const discourseMarkers = SP_DISCOURSE_MARKERS.filter(hasTerm);
    const matchedChunks = [];
    (Array.isArray(p.targetPhrases) ? p.targetPhrases : []).forEach(it => {
      const w = typeof it === 'string' ? it : (it && (it.w || it.phrase));
      if (w && matchPhraseInTranscript(w, tLower) && !matchedChunks.includes(w)) matchedChunks.push(w);
    });
    const cliches = SP_ESSAY_CLICHES.filter(hasTerm);
    const chinglishFlags = SP_CHINGLISH_RULES.filter(([re]) => re.test(transcript)).map(([, match, suggestion]) => ({ match, suggestion }));
    const promptTxt = `${card.cueCardTitle || ''} ${card.prompt || ''} ${card.title || ''}`;
    const needsPast = part === 'P2' && /\b(?:learned|visited|met|had|did|went|enjoyed|received|helped|bought|made|was|were|experienced|attended|happened|last\s+(?:year|month|week|time)|ago)\b/i.test(promptTxt);
    let pastCount = 0;
    words.forEach(w => { const lw = w.toLowerCase(); if (SP_IRREG_PAST_SET.has(lw) || (lw.length >= 5 && /ed$/.test(lw))) pastCount++; });
    const pastTenseCheck = { applicable: needsPast && wordCount >= 15, ok: !needsPast || wordCount < 15 || pastCount >= 2, count: pastCount };

    const checks = [];
    const pushC = (id, dim, status, label, detail) => checks.push({ id, dim, status, label, detail });
    if (durationSec > 0) {
      if (durationSec < spec.targetMinSec) pushC('dur', 'FC', 'warn', `时长偏短 (${durationSec}s)`, `${part} 建议 ${spec.targetMinSec}–${spec.targetMaxSec}s，补 1 个具体例子`);
      else if (durationSec > spec.targetMaxSec + 15) pushC('dur', 'FC', 'warn', `时长偏长 (${durationSec}s)`, `${part} 建议 ${spec.targetMinSec}–${spec.targetMaxSec}s`);
      else pushC('dur', 'FC', 'good', `时长达标 (${durationSec}s)`, `契合 ${part} 考场节奏（${spec.targetMinSec}–${spec.targetMaxSec}s）`);
    }
    if (acoustic && acoustic.speechPct !== null) {
      if (acoustic.speechPct === 0) pushC('pause', 'FC', 'warn', '未检测到有效人声 (0%)', '请检查麦克风输入或提高音量重录');
      else if (acoustic.speechPct < 20) pushC('pause', 'FC', 'warn', `有效发声偏低 (${acoustic.speechPct}%)`, `>1.5s 停顿 ${acoustic.hesitationPauses} 次，最长静音 ${acoustic.maxSilenceSec}s`);
      else if (acoustic.hesitationPauses >= 3 || acoustic.maxSilenceSec >= 3) pushC('pause', 'FC', 'warn', `卡顿 ${acoustic.hesitationPauses} 次`, `最长静音 ${acoustic.maxSilenceSec}s（有效发声 ${acoustic.speechPct}%）`);
      else pushC('pause', 'FC', 'good', `发声连贯 (${acoustic.speechPct}%)`, `>1.5s 停顿 ${acoustic.hesitationPauses} 次，最长静音 ${acoustic.maxSilenceSec}s`);
    }
    if (wpm !== null) {
      if (wpm < 110) pushC('wpm', 'FC', 'warn', `语速偏慢 (${wpm} WPM)`, '目标 120–160 WPM');
      else if (wpm > 175) pushC('wpm', 'FC', 'warn', `语速偏快 (${wpm} WPM)`, '目标 120–160 WPM，放慢重读关键词');
      else pushC('wpm', 'FC', 'good', `语速适中 (${wpm} WPM)`, '处于 120–160 WPM 舒适区');
    }
    if (fillerTotal >= 3) pushC('filler', 'FC', 'warn', `口头禅偏多 (${fillerTotal})`, fillerItems.map(x => `${x.term}×${x.count}`).join(' / '));
    if (discourseMarkers.length) pushC('dm', 'FC', 'good', `自然衔接 (${discourseMarkers.length})`, discourseMarkers.slice(0, 4).join(' · '));
    if (matchedChunks.length) pushC('chunk', 'LR', 'good', `命中词块 ${matchedChunks.length} 个`, matchedChunks.join(' · '));
    if (ttr !== null && wordCount >= 25) pushC('ttr', 'LR', ttr >= 0.55 ? 'good' : 'warn', `词汇多样性 ${Math.round(ttr * 100)}%`, ttr >= 0.55 ? '用词变化良好' : '重复偏多，建议替换地道表达');
    if (cliches.length) pushC('cliche', 'LR', 'issue', '书面模板腔警告', `${cliches.join(' / ')} → 改用 That said / Honestly`);
    if (chinglishFlags.length) pushC('chinglish', 'GRA', 'issue', `中式表达 (${chinglishFlags.length})`, chinglishFlags.map(f => `${f.match} → ${f.suggestion}`).join('；'));
    if (pastTenseCheck.applicable && !pastTenseCheck.ok) pushC('past', 'GRA', 'warn', 'Part 2 过去时偏少', '回忆经历注意过去式一致性（learned / went / felt）');
    const shadowAlign = (p.referenceScript && p.referenceScript.text && transcript)
      ? alignShadowSpeech(p.referenceScript.text, transcript)
      : null;
    if (shadowAlign) {
      const sSt = shadowAlign.accuracyPct >= 85 ? 'good' : (shadowAlign.accuracyPct >= 65 ? 'warn' : 'issue');
      const missPreview = shadowAlign.missedWords.slice(0, 5).join(' · ');
      pushC('shadow', 'PR', sSt, `跟读识别清晰度 ${shadowAlign.accuracyPct}%（${shadowAlign.matched}/${shadowAlign.total}词）`, missPreview ? `漏读/听偏：${missPreview}` : '全部目标词清晰命中！');
    }
    const prChecklist = (Array.isArray(card.pronunciationTips) && card.pronunciationTips.length) ? card.pronunciationTips : ['注意自然缩略（I\'m / I\'d）与关键词重音。'];
    const issueCnt = checks.filter(c => c.status === 'issue').length;
    const warnCnt = checks.filter(c => c.status === 'warn').length;
    const overallBandHint = (durationSec === 0 && wordCount === 0)
      ? '暂无录音与文本 · 请先录音或输入回答'
      : (shadowAlign
        ? (shadowAlign.accuracyPct >= 85 ? '清晰度优秀 · 发 .wav 给 Antigravity 精批重音语调' : '先重点重读琥珀色词 · 再发 .wav 给 Antigravity 纠音')
        : (issueCnt ? '发现书面腔/中式表达 · 建议先微调再精批' : (warnCnt >= 2 ? '基础达标 · 优化节奏后发考官精批' : '初步体检良好 · 导出 .wav 发给 Antigravity 精批')));
    return {
      disclaimer: '本地初步体检（非官方打分）', part, durationSec, targetRange: [spec.targetMinSec, spec.targetMaxSec],
      wordCount, wpm, ttr, acoustic, fillers: { count: fillerTotal, items: fillerItems },
      discourseMarkers, matchedChunks, cliches, chinglishFlags, pastTenseCheck, shadowAlign,
      referenceLabel: p.referenceScript ? `${p.referenceScript.label} (${p.referenceScript.band || '7.0–7.5'})` : '',
      prChecklist, checks, overallBandHint
    };
  }

  function renderLocalPrecheckCardHtml(diag) {
    if (!diag) return '';
    const durT = diag.durationSec > 0 ? `${diag.durationSec}s` : '—';
    const wpmT = (diag.wpm !== null && diag.wpm !== undefined) ? `${diag.wpm}` : '—';
    const pT = (diag.acoustic && diag.acoustic.speechPct !== null && diag.acoustic.speechPct !== undefined) ? `${diag.acoustic.hesitationPauses}次` : '—';
    const cT = diag.shadowAlign ? `${diag.shadowAlign.accuracyPct}%` : `${(diag.matchedChunks || []).length}个`;
    const cLbl = diag.shadowAlign ? '跟读清晰度' : '词块命中';
    const alignHtml = (diag.shadowAlign && diag.shadowAlign.tokens && diag.shadowAlign.tokens.length)
      ? `<div class="sp-align-strip" title="绿=识别清晰命中；琥珀=漏读或发音听偏">${diag.shadowAlign.tokens.map(t => `<span class="sp-aw sp-aw-${t.status}"${t.heard ? ` title="听成: ${escapeHtml(t.heard)}"` : ''}>${escapeHtml(t.word)}${t.heard ? `<em>→${escapeHtml(t.heard)}</em>` : ''}</span>`).join('')}</div>`
      : '';
    const checks = Array.isArray(diag.checks) ? diag.checks : [];
    const chkHtml = checks.length
      ? `<div class="sp-check-list">${checks.map(c => `<div class="sp-check-item is-${escapeHtml(c.status)}"><span class="sp-check-dim">${escapeHtml(c.dim)}</span><div class="sp-check-body"><strong>${escapeHtml(c.label)}</strong> · ${escapeHtml(c.detail)}</div></div>`).join('')}</div>`
      : '<div class="sp-faint">录完音或输入文本后自动生成初步体检。</div>';
    const prHtml = (diag.prChecklist && diag.prChecklist.length)
      ? `<div class="sp-pr-check"><span class="sp-check-dim">PR</span><span>自查：${diag.prChecklist.map(t => formatRich(t)).join(' · ')}</span></div>`
      : '';
    const m = (l, v) => `<div class="sp-metric-pill"><span>${l}</span><strong>${v}</strong></div>`;
    return `<div class="sp-precheck-card" id="sp-local-precheck-card"><div class="sp-precheck-head"><strong style="font-size:12.5px;">🩺 ${escapeHtml(diag.disclaimer || '本地初步体检（非官方打分）')}</strong><span class="sp-precheck-hint">${escapeHtml(diag.overallBandHint || '')}</span></div><div class="sp-precheck-metrics">${m('时长', durT)}${m('语速 WPM', wpmT)}${m('停顿&gt;1.5s', pT)}${m(cLbl, cT)}</div>${alignHtml}${chkHtml}${prHtml}</div>`;
  }

  function renderSpeakingPromptStageHtml(card, sp, opts) {
    const o = opts || {};
    const part = detectSpeakingPart(card);
    const qs = parseSpeakingQuestions(card);
    if (sp.qIdx >= qs.length) sp.qIdx = 0;
    const activeQ = qs[sp.qIdx] || card.prompt || card.title;
    const ttsId = o.ttsBtnId || 'btn-sp-examiner-tts';
    const peekId = o.peekBtnId || 'btn-sp-peek-text';
    const qAttr = o.qAttr || 'data-sp-qidx';
    const prepId = o.prepId || 'sp-prep-scratchpad';
    if (part === 'P2') {
      const pts = (card.cuePoints && card.cuePoints.length) ? `<div class="ielts-cue-sub">You should say:</div><ul class="cue-list">${card.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>` : '';
      return `<div class="ielts-cue-frame" id="sp-cue-card-frame"><div class="ielts-cue-kicker"><span>IELTS SPEAKING · PART 2 CUE CARD</span>${supportsTTS ? `<button type="button" class="btn btn-sm" id="${ttsId}">🔊 考官读题</button>` : ''}</div><div class="ielts-cue-title">${escapeHtml(card.cueCardTitle || card.prompt || card.title)}</div>${pts}</div><div class="cue-card-box" style="background:var(--paper);" id="sp-prep-box"><div class="mini-label">📝 Part 2 · 1 分钟关键词速记（只记 6–8 个关键词，不写整句）</div><textarea class="prep-scratchpad" id="${prepId}" placeholder="只记 6–8 个关键词：When / Where / 细节词 / 感受...">${escapeHtml(sp.prepNotes[card.id] || '')}</textarea></div>`;
    }
    const showText = !sp.blindListen || sp.qTextRevealed || Boolean(o.forceShowText);
    const pills = qs.map((_, qi) => {
      const qk = getSpeakingAudioSlotKey(card, qi);
      const done = Boolean((sp.recordedSlots && sp.recordedSlots[qk]) || (sp.localDiagBySlot && sp.localDiagBySlot[qk]));
      return `<button type="button" class="sp-q-pill ${qi === sp.qIdx ? 'is-active' : ''} ${done ? 'is-done' : ''}" ${qAttr}="${qi}">Q${qi + 1}${done ? ' ✓' : ''}</button>`;
    }).join('');
    const body = !showText
      ? `<div class="sp-blind-console" id="${o.blindConsoleId || 'sp-blind-console'}"><div class="sp-blind-title">🎧 全真盲听考官提问（Q${sp.qIdx + 1} / ${qs.length}）</div><div class="sp-blind-sub">真实考场 ${part} 不展示题干。先点击考官读题，再立即开口作答！</div><div class="sp-row" style="justify-content:center;margin-top:8px;">${supportsTTS ? `<button type="button" class="btn btn-primary btn-sm" id="${ttsId}">🔊 考官读本题 (Q${sp.qIdx + 1})</button>` : ''}<button type="button" class="btn btn-sm" id="${peekId}">👁 题干</button></div></div>`
      : `<div class="sp-question-text" id="${o.qTextId || 'sp-question-text'}">Q${sp.qIdx + 1}. ${escapeHtml(activeQ)}</div><div class="sp-row" style="margin-top:8px;">${supportsTTS ? `<button type="button" class="btn btn-primary btn-sm" id="${ttsId}">🔊 考官再读一遍</button>` : ''}${!o.hidePeekBtn ? `<button type="button" class="btn btn-sm" id="${peekId}">${sp.blindListen ? '🙈 隐题干' : '🎧 盲听'}</button>` : ''}</div>`;
    const hints = (!o.hideHints && card.cuePoints && card.cuePoints.length)
      ? `<div class="sp-hints-wrap"><button type="button" class="btn btn-sm" id="btn-sp-toggle-hints">${sp.hintsOpen ? '▾ 收起思路提示' : '💡 思路提示（默认折叠）'}</button>${sp.hintsOpen ? `<ul class="cue-list" style="margin-top:6px;">${card.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>` : ''}</div>`
      : '';
    return `<div class="cue-card-box sp-examiner-stage" style="background:var(--canvas);"><div class="sp-between" style="margin-bottom:8px;"><span class="mini-label" style="margin:0;">${escapeHtml(card.part || part)} · ${part === 'P1' ? '30s/题' : '55s/题'}</span><div class="sp-q-stepper" id="sp-q-stepper">${pills}</div></div>${body}${hints}</div>`;
  }

  const spScope = () => (typeof examState !== 'undefined' && examState.active && document.getElementById('exam-stage-root')) || document;

  function getSpeakingTimerElapsedSec(sp) {
    return !sp ? 0 : (sp.timerMode === 'up' ? Math.max(0, Number(sp.timerElapsed) || 0) : Math.max(0, (Number(sp.timerPreset) || 0) - (Number(sp.timerLeft) || 0)) + Math.max(0, Number(sp.timerOvertime) || 0));
  }

  function getSpeakingTimerPresets(card, opts) {
    const s = getSpeakingTimerSpec(card), p = s.part, f = (opts && opts.examStrict) ? [] : [{ id: 'up', label: '正计', title: '自由正向计时' }];
    if (p === 'P2') {
      const l = s.speakSec % 60 === 0 ? `${s.speakSec / 60}m` : formatTimer(s.speakSec);
      return [{ id: 'chain', label: `1m→${l}`, title: `1:00速记后进入${formatTimer(s.speakSec)}独白` }, { id: String(s.speakSec), label: `${l}独白`, title: `直接${formatTimer(s.speakSec)}独白` }, ...f];
    }
    const a = s.presetSec, b = p === 'P1' ? (a === 40 ? 45 : 40) : (a === 70 ? 80 : 70);
    return [{ id: String(a), label: `${a}s`, title: `${p} 标准 ${a}s` }, { id: String(b), label: `${b}s`, title: `${p} 充裕 ${b}s` }, ...f];
  }

  function getSpeakingShadowMeta(card, sp, isExam) {
    if (isExam || !sp || sp.practiceMode !== 'shadow') return null;
    const sc = getActiveShadowScript(card, sp), words = sc && sc.text ? (String(sc.text).match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g) || []).length : 0;
    if (!words) return null;
    const estSec = Math.max(8, Math.round(words / 2.25));
    return { active: true, label: sc.label || '跟读', words, estSec, minSec: Math.max(6, Math.round(estSec * 0.78)), maxSec: Math.round(estSec * 1.32) };
  }

  function getSpeakingPaceView(card, sp, opts) {
    const spec = getSpeakingTimerSpec(card), part = spec.part, isUp = sp.timerMode === 'up', isPrep = part === 'P2' && sp.phase === 'prep' && !isUp;
    const sh = getSpeakingShadowMeta(card, sp, Boolean(opts && opts.isExam)), el = getSpeakingTimerElapsedSec(sp), ds = isUp ? el : Math.max(0, Number(sp.timerLeft) || 0);
    const over = !isUp && !isPrep ? Math.max(0, Number(sp.timerOvertime) || 0) : 0, displayText = over > 0 ? `+${formatTimer(over)}` : formatTimer(ds);
    const maxS = isPrep ? Math.max(1, Number(sp.timerPreset) || 60) : (!isUp ? Math.max(1, Number(sp.timerPreset) || spec.speakSec) : (sh ? Math.max(20, Math.round(sh.estSec * 1.6)) : Math.max(spec.targetMaxSec + 10, 40)));
    const pct = Math.min(100, Math.max(0, Math.round((el / maxS) * 100))), tMin = sh ? sh.minSec : spec.targetMinSec, tMax = sh ? sh.maxSec : spec.targetMaxSec;
    const zoneLeft = isPrep ? 0 : Math.min(94, Math.max(0, Math.round((tMin / maxS) * 100))), zoneWidth = isPrep ? 0 : Math.max(0, Math.min(100, Math.max(zoneLeft + 5, Math.round((tMax / maxS) * 100))) - zoneLeft);
    const inZ = el >= tMin && el <= tMax, tone = isPrep ? (ds <= 10 && ds > 0 ? 'is-warn' : '') : (el > 0 ? ((el > tMax || (!isUp && over === 0 && ds <= 5 && ds > 0)) ? 'is-warn' : (inZ ? 'is-good' : '')) : '');
    const rng = `${spec.targetMinSec}–${spec.targetMaxSec}s`;
    const statusText = isPrep
      ? (sp.timerRunning ? (ds <= 10 ? `最后 ${ds}s · 准备开口！` : '速记中 · 左栏记 6–8 关键词') : (el > 0 ? `已速记 ${el}s · 剩 ${formatTimer(ds)}` : '左栏速记 6–8 关键词 · 到点转独白'))
      : ((sp.isRecording || sp.timerRunning)
        ? `${sh ? (inZ ? '✓ 节奏自然' : (el > tMax ? '略慢于原速' : '跟读中')) : (inZ ? '✓ 达标节奏' : (el > tMax ? '已超建议时长' : (sp.isRecording ? '录音中' : '计时中')))} · 已说 ${el}s（${sh ? `参考 ~${sh.estSec}s` : `目标 ${rng}`}）`
        : (el > 0 ? `上次 ${el}s · ${sh ? `${sh.label} ~${sh.estSec}s` : `${part} 建议 ${rng}`}` : `${sh ? `${sh.label} · ${sh.words}词 约${sh.estSec}s` : `目标 ${rng}`} · 开录同步计时`));
    return { part, spec, isUp, isPrep, shMeta: sh, elapsed: el, overtime: over, displaySec: ds, displayText, pct, zoneLeft, zoneWidth, tone, statusText };
  }

  function updateSpeakingTimerDom(cardOpt) {
    const sp = trainerState.speaking, card = cardOpt || sp._activeCardRef, sc = spScope(), v = card ? getSpeakingPaceView(card, sp, { isExam: sp._isExamContext }) : null;
    const st = el => { if (el) { el.classList.toggle('is-warn', Boolean(v && v.tone === 'is-warn')); el.classList.toggle('is-good', Boolean(v && v.tone === 'is-good')); } };
    const q = s => sc.querySelector(s), d = q('#speak-timer-display'), f = q('#speak-timer-fill'), z = q('#sp-pace-zone'), s = q('#sp-timer-status'), t = q('#btn-timer-toggle'), r = q('#btn-timer-reset'), p = q('#btn-sp-prep-start');
    if (d) { d.textContent = v ? v.displayText : formatTimer(sp.timerMode === 'up' ? sp.timerElapsed : sp.timerLeft); st(d); }
    if (f) { f.style.width = (v ? v.pct : 0) + '%'; st(f); }
    if (z && v) { z.style.left = v.zoneLeft + '%'; z.style.width = v.zoneWidth + '%'; z.style.display = v.zoneWidth > 0 ? '' : 'none'; }
    if (s && v) { s.textContent = v.statusText; st(s); }
    if (t) {
      t.style.display = (v && v.isPrep) ? 'none' : '';
      t.disabled = Boolean(sp.isRecording);
      t.textContent = sp.isRecording ? '● 同步计时' : (sp.timerRunning ? '⏸ 暂停' : ((v && v.elapsed > 0) ? '▶ 继续' : '▶ 仅计时'));
      t.classList.toggle('is-running', Boolean(sp.timerRunning || sp.isRecording));
    }
    if (r) r.disabled = Boolean(sp.isRecording);
    if (p) p.textContent = sp.timerRunning ? '⏸ 暂停速记' : ((v && v.elapsed > 0) ? '▶ 继续速记' : '⏱️ 开始 1m 速记');
  }

  function stopSpeakingClock() {
    const sp = trainerState.speaking;
    if (sp.timerHandle) { clearInterval(sp.timerHandle); sp.timerHandle = null; }
    sp.timerRunning = sp._wasTimerRunningBeforeExit = sp._timerLinkedToRec = false;
    updateSpeakingTimerDom();
  }

  function startSpeakingClock(cardArg, opts) {
    const o = opts || {}, sp = trainerState.speaking, card = cardArg || sp._activeCardRef;
    if (card) sp._activeCardRef = card;
    if (typeof o.isExam === 'boolean') sp._isExamContext = o.isExam;
    const bid = o.badgeId || (sp._isExamContext ? 'exam-sp-phase-badge' : 'sp-phase-pill');
    if (sp.timerHandle) { clearInterval(sp.timerHandle); sp.timerHandle = null; }
    if (o.linkedToRec) sp._timerLinkedToRec = true;
    if (sp.timerMode === 'up') { if (o.resetFresh) sp.timerElapsed = 0; } else if (o.resetFresh || sp.timerLeft <= 0) { sp.timerLeft = sp.timerPreset; sp.timerOvertime = 0; }
    sp.timerRunning = true; updateSpeakingTimerDom(card);
    sp.timerHandle = setInterval(() => {
      if (sp.timerMode === 'up') { sp.timerElapsed = (Number(sp.timerElapsed) || 0) + 1; updateSpeakingTimerDom(card); return; }
      sp.timerLeft = Math.max(0, (Number(sp.timerLeft) || 0) - 1); updateSpeakingTimerDom(card);
      if (sp.timerLeft > 0) return;
      if (sp.autoChain && sp.phase === 'prep' && detectSpeakingPart(card) === 'P2') {
        const ss = Number(sp.speakSecTarget) || 120, q = sel => spScope().querySelector(sel);
        sp.phase = 'speak'; sp.timerPreset = sp.timerLeft = ss; sp.timerOvertime = 0; playExamChime('switch');
        const pb = q('#' + bid), pS = q('#sp-p2-steps [data-sp-phase="prep"]'), sS = q('#sp-p2-steps [data-sp-phase="speak"]'), prB = q('#btn-sp-prep-start'), rcB = q('#btn-rec-start, #exam-rec-start');
        if (pb && !pb.dataset.hasSlot) pb.textContent = getSpeakingPhaseBadgeText(sp, card);
        if (pS) { pS.classList.remove('is-active'); pS.classList.add('is-done'); pS.textContent = '✓ 1:00 速记准备'; }
        if (sS) sS.classList.add('is-active');
        if (prB) prB.style.display = 'none';
        if (rcB) { rcB.classList.add('btn-primary'); rcB.textContent = '🎙️ 录音并计时'; }
        updateSpeakingTimerDom(card); showToast(`🔔 1m准备完毕！转入 ${formatTimer(ss)} 独白`);
      } else {
        stopSpeakingClock(); playExamChime('done');
        showToast(sp.isRecording ? '⏱️ 参考时长已到！可自然收尾后停止' : `⏱️ ${getSpeakingPhaseBadgeText(sp, card)} 计时结束！`);
      }
    }, 1000);
  }

  function renderSpeakingTimerBoxHtml(card, sp, opts) {
    const o = opts || {}, spec = getSpeakingTimerSpec(card), part = spec.part, pAttr = o.presetAttr || 'data-timer-preset';
    if (part !== 'P2' && sp.autoChain) { sp.autoChain = false; sp.phase = 'speak'; sp.timerPreset = sp.timerLeft = spec.presetSec; sp.timerOvertime = 0; }
    else if (part === 'P2' && sp.timerMode !== 'up' && !sp.autoChain && sp.timerPreset < 60) { sp.timerPreset = sp.timerLeft = spec.speakSec; sp.timerOvertime = 0; }
    sp._activeCardRef = card; sp._isExamContext = Boolean(o.isExam);
    const v = getSpeakingPaceView(card, sp, { isExam: o.isExam }), qs = parseSpeakingQuestions(card);
    const pTag = part === 'P2' ? 'Part 2' : `Part ${part.slice(1)}${qs.length > 1 ? ` Q${(Number(sp.qIdx) || 0) + 1}` : ''}`;
    const hd = o.isExam ? `⏱️ 考场节奏 · ${pTag}` : (v.shMeta ? `🗣️ 跟读节奏 · ${pTag}` : `⏱️ ${pTag} ${part === 'P2' ? '考场节奏' : '作答节奏'}`);
    const prs = getSpeakingTimerPresets(card, { examStrict: o.examStrict }).map(pr => `<button type="button" class="sp-pace-pill ${(pr.id === 'up' ? v.isUp : (pr.id === 'chain' ? (!v.isUp && sp.autoChain) : (!v.isUp && !sp.autoChain && sp.timerPreset === Number(pr.id)))) ? 'active' : ''}" ${pAttr}="${pr.id}" title="${escapeHtml(pr.title)}">${escapeHtml(pr.label)}</button>`).join('');
    const p2 = (part === 'P2' && !v.isUp && (sp.autoChain || v.isPrep || !v.shMeta)) ? `<div class="sp-p2-steps" id="sp-p2-steps"><button type="button" class="sp-p2-step ${v.isPrep ? 'is-active' : (sp.autoChain ? 'is-done' : '')}" data-sp-phase="prep">${!v.isPrep && sp.autoChain ? '✓ ' : '① '}1:00 速记准备</button><span class="sp-p2-arr">→</span><button type="button" class="sp-p2-step ${!v.isPrep ? 'is-active' : ''}" data-sp-phase="speak">② ${formatTimer(Number(sp.speakSecTarget) || spec.speakSec)} 独白作答</button></div>` : '';
    const zn = `<div class="sp-pace-zone" id="sp-pace-zone" style="left:${v.zoneLeft}%;width:${v.zoneWidth}%${v.zoneWidth > 0 ? '' : ';display:none'}"></div>`;
    const tLbl = sp.isRecording ? '● 同步计时' : (sp.timerRunning ? '⏸ 暂停' : (v.elapsed > 0 ? '▶ 继续' : '▶ 仅计时')), dis = sp.isRecording ? ' disabled' : '';
    return `<div class="timer-box sp-pace-box"><div class="sp-pace-head"><div class="sp-pace-title-wrap"><strong class="sp-pace-title">${hd}</strong><span class="sp-slot-tag" id="${o.badgeId || 'sp-phase-pill'}"${o.slotKey ? ' data-has-slot="1"' : ''}>${escapeHtml(o.slotKey || getSpeakingPhaseBadgeText(sp, card))}</span></div><div class="sp-pace-pills">${prs}</div></div>${p2}<div class="sp-pace-main"><div class="sp-pace-clock ${v.tone}" id="speak-timer-display">${v.displayText}</div><div class="sp-pace-mid"><div class="sp-pace-track">${zn}<div class="sp-pace-fill ${v.tone}" id="speak-timer-fill" style="width:${v.pct}%"></div></div><div class="sp-pace-status ${v.tone}" id="sp-timer-status">${escapeHtml(v.statusText)}</div></div><div class="sp-pace-ctrl"><button type="button" class="btn btn-sm sp-pace-btn ${sp.timerRunning || sp.isRecording ? 'is-running' : ''}" id="btn-timer-toggle"${v.isPrep ? ' style="display:none"' : ''}${dis}>${tLbl}</button><button type="button" class="btn btn-sm sp-pace-reset" id="btn-timer-reset" title="重置"${dis}>↺</button></div></div></div>`;
  }

  function bindSpeakingTimerControls(root, card, opts) {
    const o = opts || {}, sp = trainerState.speaking, pAttr = o.presetAttr || 'data-timer-preset', bid = o.badgeId || 'sp-phase-pill', spec = getSpeakingTimerSpec(card);
    sp._activeCardRef = card; sp._isExamContext = Boolean(o.isExam);
    const busy = () => { if (!sp.isRecording) return false; showToast('录音中，请先停止'); return true; };
    const setM = (c, ph, m, pr, lf) => { sp.autoChain = c; sp.phase = ph; sp.timerMode = m; sp.timerPreset = pr; sp.timerLeft = lf; sp.timerElapsed = 0; sp.timerOvertime = 0; if (c) sp.speakSecTarget = spec.speakSec; };
    root.querySelectorAll(`[${pAttr}]`).forEach(b => b.addEventListener('click', () => {
      if (busy()) return; stopSpeakingClock();
      const v = b.getAttribute(pAttr);
      if (v === 'up') setM(false, 'speak', 'up', sp.timerPreset, 0);
      else if (v === 'chain') setM(true, 'prep', 'down', 60, 60);
      else { const s = Number(v) || spec.speakSec; setM(false, 'speak', 'down', s, s); }
      if (o.onRefresh) o.onRefresh();
    }));
    root.querySelectorAll('[data-sp-phase]').forEach(b => b.addEventListener('click', () => {
      if (busy()) return; stopSpeakingClock();
      if (b.getAttribute('data-sp-phase') === 'prep') setM(true, 'prep', 'down', 60, 60);
      else { const ss = Number(sp.speakSecTarget) || spec.speakSec; setM(sp.autoChain, 'speak', 'down', ss, ss); }
      if (o.onRefresh) o.onRefresh();
    }));
    const tog = fp => {
      if (busy()) return;
      if (sp.timerRunning) { stopSpeakingClock(); return; }
      startSpeakingClock(card, { badgeId: bid, isExam: Boolean(o.isExam) });
      if (fp && o.prepInputId) { const el = document.getElementById(o.prepInputId); if (el && typeof focusNoScroll === 'function') focusNoScroll(el); }
    };
    const on = (sel, fn) => { const el = root.querySelector(sel); if (el) el.addEventListener('click', fn); };
    on('#btn-timer-toggle', () => tog(false));
    on('#btn-sp-prep-start', () => tog(true));
    on('#btn-timer-reset', () => {
      if (busy()) return; stopSpeakingClock();
      sp.timerOvertime = 0;
      if (sp.timerMode === 'up') sp.timerElapsed = 0;
      else if (sp.autoChain && detectSpeakingPart(card) === 'P2') setM(true, 'prep', 'down', 60, 60);
      else sp.timerLeft = sp.timerPreset;
      if (o.onRefresh) o.onRefresh(); else updateSpeakingTimerDom(card);
    });
  }

  function renderSpeakingRecorderBoxHtml(card, sp, slotKey, opts) {
    const o = opts || {}, p2p = detectSpeakingPart(card) === 'P2' && sp.phase === 'prep' && sp.timerMode !== 'up';
    const tr = (sp.transcripts && sp.transcripts[slotKey]) || '', hasSR = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasPrevContent = Boolean(sp.recAudioUrl || String(tr).trim() || (sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || (sp.recordedSlots && sp.recordedSlots[slotKey]));
    const startTitle = hasPrevContent
      ? '点击开始新一轮录音并计时（将自动覆盖本题旧录音、转写与本地体检）'
      : '点击开始录音并同步计时（再次点击将自动覆盖本题旧内容）';
    const pBtn = (!sp.isRecording && p2p) ? `<button type="button" class="btn btn-primary btn-sm" id="btn-sp-prep-start">${sp.timerRunning ? '⏸ 暂停速记' : (getSpeakingTimerElapsedSec(sp) > 0 ? '▶ 继续速记' : '⏱️ 开始 1m 速记')}</button>` : '';
    const sBtn = supportsMic ? (!sp.isRecording ? `<button type="button" class="btn ${p2p ? '' : 'btn-primary'} btn-sm" id="${o.startId || 'btn-rec-start'}" title="${escapeHtml(startTitle)}">${p2p ? '🎙️ 跳过准备 · 开录' : '🎙️ 录音并计时'}</button>` : `<button type="button" class="btn btn-sm sp-rec-stop-btn" id="${o.stopId || 'btn-rec-stop'}"><span class="rec-live-dot"></span>⏹ 停止录音并保存 (${formatTimer(sp.recSeconds)})</button>`) : '<span class="sp-faint" title="当前环境浏览器限制麦克风，已切换为「计时 + 文字转写」模式；如需录音请使用本机访问或开启证书安全连接">🎙️ 麦克风受限 · 已切「计时 + 文字转写」</span>';
    const rBtns = sp.recAudioUrl ? `<button type="button" class="btn btn-sm" id="${o.wavId || 'btn-rec-wav'}">⬇ .wav</button>` : '';
    const mainFootHtml = o.mainToolHtml || o.extraFootHtml || '';
    const xBtns = o.showTools !== false ? `<button type="button" class="btn btn-sm" id="${o.copyId || 'btn-sp-copy-prompt'}">📋 评审包</button>${o.topicBtnHtml || ''}<button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(card.id)}">📥 导入评语</button>${mainFootHtml}` : mainFootHtml;
    const localDiag = o.localDiag !== undefined ? o.localDiag : ((sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || null);
    const diagHtml = localDiag ? renderLocalPrecheckCardHtml(localDiag, card.id) : '';
    const selfCheckOpen = Boolean(sp && sp.localSelfCheckOpen);
    const trHtml = o.showTranscript !== false
      ? `<details class="sp-local-selfcheck" id="${o.selfCheckId || 'sp-local-selfcheck-details'}"${selfCheckOpen ? ' open' : ''}><summary class="sp-local-selfcheck-summary">▸ 展开本地转写与体检（仅本地自查，不发给 AI 考官）</summary><div class="sp-local-selfcheck-body"><div class="sp-transcript-wrap"><textarea class="prep-scratchpad sp-transcript-ta" id="${o.transcriptId || 'sp-transcript-input'}" placeholder="${hasSR ? '录音时后台自动转写（仅本地自查，不会发给 AI 考官），或用 Win+H / 键盘补录英文回答进行词块匹配与体检...' : '可用 Win+H 或输入英文回答，仅本地自查词块匹配与体检（不会发给 AI 考官）...'}">${escapeHtml(tr)}</textarea><div class="sp-between" style="margin-top:4px;"><span class="sp-faint">${hasSR ? '🎤 后台自动转写 / Win+H' : '⌨️ Win+H / 手动'} · 🔒 本地 16kHz WAV</span><div class="sp-row"><button type="button" class="btn btn-sm" id="${o.checkId || 'btn-sp-run-check'}">🩺 本地体检</button></div></div></div>${diagHtml}</div></details>`
      : '';
    const em = (!sp.recAudioUrl && o.emptyHint) ? `<div class="sp-faint">${o.emptyHint}${o.showTranscript === false ? ' · 🔒 本地 16kHz WAV' : ''}</div>` : '';
    return `<div class="recorder-box is-unified"><div class="sp-row">${pBtn}${sBtn}${rBtns}${xBtns}</div>${sp.isRecording ? '<div class="sp-level-track"><div class="sp-level-bar" id="sp-live-level-bar" style="width:8%"></div></div>' : ''}${sp.recError ? `<div class="rec-fallback">${escapeHtml(sp.recError)}</div>` : ''}${sp.recAudioUrl ? `<audio id="speak-rec-audio" controls src="${escapeHtml(sp.recAudioUrl)}"></audio>` : em}${trHtml}</div>`;
  }

  function renderSpeakingSelfRatingBoxHtml(sp, opts) {
    const o = opts || {};
    const ov = calcIeltsOverall({ listening: sp.selfRatings.fc, reading: sp.selfRatings.lr, writing: sp.selfRatings.gra, speaking: sp.selfRatings.pr }) || 7.0;
    const sels = [['fc', 'FC'], ['lr', 'LR'], ['gra', 'GRA'], ['pr', 'PR']].map(([k, lb]) =>
      `<div><span class="mini-label">${lb}</span><select class="form-control" ${o.rateAttr || 'data-tr-sp-rate'}="${k}" style="padding:2px 4px;font-size:11.8px;">${[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map(v => `<option value="${v}" ${Number(sp.selfRatings[k]) === v ? 'selected' : ''}>${v.toFixed(1)}</option>`).join('')}</select></div>`
    ).join('');
    return `<div class="cue-card-box" style="background:var(--paper);"><div class="sp-between" style="margin-bottom:6px;"><span class="mini-label" style="margin:0;">四维自评（Overall <span id="${o.overallId || 'tr-sp-overall-val'}">${ov.toFixed(1)}</span>）</span><button type="button" class="btn btn-primary btn-sm" id="${o.saveBtnId || 'btn-sp-save-session'}">✓ 保存本次记录</button></div><div class="plan-4col">${sels}</div></div>`;
  }

  async function startSpeakingRecordingSession(card, slotKey, opts) {
    const o = opts || {};
    const sp = trainerState.speaking;
    if (sp.isRecording) return;
    const part = detectSpeakingPart(card);
    sp.recError = '';
    if (typeof stopAllAudio === 'function') stopAllAudio();
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    const myRecSeq = (sp._recSessionSeq = (sp._recSessionSeq || 0) + 1);
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      sp.isRecording = false;
      sp.recError = '当前环境浏览器限制麦克风，已切换为「计时 + 文字转写」模式；如需录音请使用本机访问或开启证书安全连接。';
      if (o.onRefresh) o.onRefresh();
      return;
    }
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sp._recSessionSeq !== myRecSeq || (o.isStillActive && !o.isStillActive())) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
        return;
      }
      const preferredMime = pickSupportedAudioMimeType();
      let mr = null;
      if (preferredMime) {
        try { mr = new MediaRecorder(stream, { mimeType: preferredMime }); } catch (e) { mr = null; }
      }
      if (!mr) mr = new MediaRecorder(stream);
      const sessionChunks = [];
      mr.ondataavailable = ev => { if (ev.data && ev.data.size > 0) sessionChunks.push(ev.data); };
      mr.onstop = () => {
        if (sp.recTimerHandle) { clearInterval(sp.recTimerHandle); sp.recTimerHandle = null; }
        const acStats = finalizeSpeakingAcousticStats(sp, sp.recSeconds);
        stopSpeakingTelemetry(sp);
        if (sp._timerLinkedToRec) stopSpeakingClock();
        if (sp.mediaStream) { try { sp.mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {} sp.mediaStream = null; }
        sp.isRecording = false;
        const isCurrentSession = sp._recSessionSeq === myRecSeq;
        if (sessionChunks.length) {
          const blob = new Blob(sessionChunks, { type: mr.mimeType || preferredMime || 'audio/webm' });
          if (typeof saveTopicAudio === 'function') saveTopicAudio(slotKey, blob, sp.recSeconds);
          if (!sp.acousticBySlot) sp.acousticBySlot = {};
          if (!sp.recordedSlots) sp.recordedSlots = {};
          if (!sp.localDiagBySlot) sp.localDiagBySlot = {};
          sp.acousticBySlot[slotKey] = acStats;
          sp.recordedSlots[slotKey] = { durationSec: sp.recSeconds, hasAudio: true };
          const trTxt = (sp.transcripts && sp.transcripts[slotKey]) || '';
          if (o.onTranscriptLive) o.onTranscriptLive(trTxt);
          const refSc = o.referenceScript || (sp.practiceMode === 'shadow' ? getActiveShadowScript(card, sp) : null);
          sp.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({
            card, part, transcript: trTxt, durationSec: sp.recSeconds, acousticStats: acStats,
            targetPhrases: o.targetPhrases || sp.activePhrases || card.idioms || [],
            referenceScript: refSc
          });
          if (isCurrentSession) {
            if (sp.recAudioUrl) URL.revokeObjectURL(sp.recAudioUrl);
            sp.recAudioBlob = blob;
            sp.recAudioUrl = URL.createObjectURL(blob);
            sp.recAudioExt = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(blob.type) : 'webm';
            sp.recAudioTopicId = slotKey;
          }
          if (sp.recSeconds >= 10) {
            sp._recExamLoggedKey = `${slotKey}|${sp.recAudioUrl || myRecSeq}`;
            recordTodayActivity(true, 'speaking', Math.max(1, Math.round(sp.recSeconds / 60)), { examDone: true });
          } else {
            recordTodayActivity(true, 'speaking', 1);
          }
        }
        if (isCurrentSession && (!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
      };
      // Start recorder FIRST so failed mic/recorder init never wipes previous content
      mr.start();
      // Confirmed new recording session: atomically clear old audio, transcript, localDiag, auto-lit chips & reset timer
      resetSpeakingSlotForNewAttempt(card, slotKey, {
        transcriptId: o.transcriptId,
        keepPreloadedSlot: true,
        keepRecChunks: true
      });
      sp.mediaStream = stream; sp.mediaRecorder = mr; sp.recChunks = sessionChunks; sp.recSeconds = 0; sp.isRecording = true;
      startSpeakingAcousticMeter(stream, sp);
      startSpeakingLiveAsr(sp, slotKey, txt => {
        const ta = o.transcriptId ? document.getElementById(o.transcriptId) : null;
        if (ta && document.activeElement !== ta) ta.value = txt;
        if (o.onTranscriptLive) o.onTranscriptLive(txt);
      });
      startSpeakingClock(card, { badgeId: o.badgeId, isExam: Boolean(o.isExam), linkedToRec: true, resetFresh: true });
      const baseEl = getSpeakingTimerElapsedSec(sp);
      sp.recTimerHandle = setInterval(() => {
        sp.recSeconds += 1;
        const sb = o.stopBtnId ? document.getElementById(o.stopBtnId) : null;
        if (sb) sb.innerHTML = `<span class="rec-live-dot"></span>⏹ 停止录音并保存 (${formatTimer(sp.recSeconds)})`;
        if (sp.timerMode === 'down' && !sp.timerRunning && (Number(sp.timerLeft) || 0) <= 0) {
          const ov = Math.max(0, baseEl + sp.recSeconds - (Number(sp.timerPreset) || 0));
          if (ov !== sp.timerOvertime) { sp.timerOvertime = ov; updateSpeakingTimerDom(card); }
        }
      }, 1000);
      if (o.onRefresh) o.onRefresh();
    } catch (err) {
      if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} }
      if (sp._recSessionSeq !== myRecSeq) return;
      sp.isRecording = false;
      sp.recError = '无法访问麦克风（未授权或未检测到设备）。计时器与文本体检仍可正常使用！';
      if ((!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
    }
  }

  function copySpeakingGradingBundle(card, slotKey, questions, scope) {
    const sp = trainerState.speaking;
    const part = detectSpeakingPart(card);
    const activeQ = questions[sp.qIdx] || card.prompt || card.title;
    const qaMap = {};
    questions.forEach((_, qi) => {
      const qk = getSpeakingAudioSlotKey(card, qi);
      const rec = (sp.recordedSlots && sp.recordedSlots[qk]) || null;
      const ac = (sp.acousticBySlot && sp.acousticBySlot[qk]) || null;
      if (rec || ac) qaMap[`Q${qi + 1}`] = { durationSec: rec ? rec.durationSec : ((ac && ac.durationSec) || 0), acoustic: ac };
    });
    const effScope = scope === 'auto' ? (Object.keys(qaMap).length > 1 ? 'topic' : 'single') : (scope || 'single');
    const dur = (sp.recordedSlots && sp.recordedSlots[slotKey] && sp.recordedSlots[slotKey].durationSec)
      || sp.recSeconds
      || getSpeakingTimerElapsedSec(sp);
    const refSc = sp.practiceMode === 'shadow' ? getActiveShadowScript(card, sp) : null;
    const promptStr = buildSpeakingGradingPrompt(card, sp.prepNotes[card.id] || '', [], {
      part, activeQuestion: activeQ, allQuestions: questions, qIdx: sp.qIdx, scope: effScope,
      questionAttempts: qaMap, durationSec: dur,
      acousticStats: (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || null,
      referenceScript: refSc
    });
    copyTextToClipboard(promptStr, effScope === 'topic' ? `已复制整题 ${questions.length} 问纯净听音评审包！` : '已复制纯净听音评审包！附带导出的 .wav 发给 Antigravity 即可直接盲听批改');
  }

  function saveSpeakingAttemptSession(card, slotKey, questions, opts) {
    const o = opts || {};
    const sp = trainerState.speaking;
    const part = detectSpeakingPart(card);
    const overall = calcIeltsOverall({
      listening: sp.selfRatings.fc, reading: sp.selfRatings.lr, writing: sp.selfRatings.gra, speaking: sp.selfRatings.pr
    }) || 7.0;
    const prevMem = (typeof getMergedData === 'function' && getMergedData().noteMemory && getMergedData().noteMemory[card.id]) || null;
    const prevLa = (prevMem && prevMem.lastAttempt && typeof prevMem.lastAttempt === 'object') ? prevMem.lastAttempt : null;
    const prevClearedSet = new Set(Array.isArray(prevLa && prevLa.clearedSlots) ? prevLa.clearedSlots : []);
    const qAttempts = {};
    if (prevLa && prevLa.questionAttempts && typeof prevLa.questionAttempts === 'object') {
      Object.keys(prevLa.questionAttempts).forEach(k => {
        if (!prevClearedSet.has(k) && prevLa.questionAttempts[k]) qAttempts[k] = prevLa.questionAttempts[k];
      });
    }
    questions.forEach((_, qi) => {
      const qk = getSpeakingAudioSlotKey(card, qi);
      const qTag = `Q${qi + 1}`;
      const tr = (sp.transcripts && sp.transcripts[qk]) || '';
      const rec = (sp.recordedSlots && sp.recordedSlots[qk]) || null;
      const dg = (sp.localDiagBySlot && sp.localDiagBySlot[qk]) || null;
      if (tr || rec || dg) {
        qAttempts[qTag] = { durationSec: rec ? rec.durationSec : 0, transcript: tr, localDiag: dg };
        prevClearedSet.delete(qTag);
        prevClearedSet.delete(qk);
      }
    });
    const actualDur = (sp.recordedSlots && sp.recordedSlots[slotKey] && sp.recordedSlots[slotKey].durationSec)
      || sp.recSeconds
      || getSpeakingTimerElapsedSec(sp);
    const activeTr = (sp.transcripts && sp.transcripts[slotKey]) || '';
    let activeDiag = (sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || null;
    if (!activeDiag && (activeTr.trim() || actualDur > 0)) {
      activeDiag = analyzeSpeakingLocalCheck({
        card, part, transcript: activeTr, durationSec: actualDur,
        acousticStats: (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || null,
        targetPhrases: sp.activePhrases || card.idioms || []
      });
      if (!sp.localDiagBySlot) sp.localDiagBySlot = {};
      sp.localDiagBySlot[slotKey] = activeDiag;
    }
    const remainingCleared = Array.from(prevClearedSet);
    const attemptObj = {
      date: getTodayIso(), ts: getNowIso(), part: card.part || part,
      slotKey,
      prepNotes: part === 'P2' ? (sp.prepNotes[card.id] || '') : '',
      transcript: activeTr,
      localDiag: activeDiag,
      questionAttempts: Object.keys(qAttempts).length ? qAttempts : undefined,
      ...(remainingCleared.length ? { clearedSlots: remainingCleared } : {}),
      usedPhrases: Array.from(sp.usedPhrases), durationSec: actualDur,
      scores: { ...sp.selfRatings, overall }
    };
    if (typeof recordNoteAttempt === 'function') {
      recordNoteAttempt(card.id, attemptObj, { score: overall });
    } else {
      const prev = (getMergedData().noteMemory && getMergedData().noteMemory[card.id]) || {};
      updateNoteMemory(card.id, { reviewCount: (Number(prev.reviewCount) || 0) + 1, bestScore: Math.max(Number(prev.bestScore) || 0, overall), lastAttempt: attemptObj });
    }
    const curRecKey = sp.recAudioUrl ? `${slotKey}|${sp.recAudioUrl}` : '';
    if (!curRecKey || sp._recExamLoggedKey !== curRecKey) {
      if (curRecKey) sp._recExamLoggedKey = curRecKey;
      recordTodayActivity(true, 'speaking', 3, { examDone: true });
    }
    const fresh = getMergedData();
    if (typeof renderSidebar === 'function') renderSidebar(fresh);
    if (typeof refreshModuleCheckpointStrip === 'function') refreshModuleCheckpointStrip('speaking');
    if (o.onAfterSave) o.onAfterSave(overall);
    showToast(`已保存本次口语记录（自评 Overall ${overall.toFixed(1)}）！`);
  }

  function buildSpeakingGradingPrompt(card, prepText, _usedPhrasesArr, opts) {
    const o = opts || {}, part = o.part || detectSpeakingPart(card);
    const allQs = Array.isArray(o.allQuestions) && o.allQuestions.length ? o.allQuestions : parseSpeakingQuestions(card);
    const fmtAcoustic = (dur, ac) => {
      const sec = Math.round(Number(dur) || (ac && Number(ac.durationSec)) || 0);
      const parts = [];
      if (sec > 0) parts.push(`时长 ${sec}s`);
      if (ac && ac.speechPct !== null && ac.speechPct !== undefined) {
        parts.push(`发声 ${ac.speechPct}%`);
        parts.push(`>1.5s 停顿 ${Number(ac.hesitationPauses) || 0} 次`);
        parts.push(`最长静音 ${Number(ac.maxSilenceSec) || 0}s`);
      }
      return parts.join('，');
    };
    const lines = [
      o.referenceScript
        ? '你是 IELTS Speaking 发音与流利度考官（Band 9.0）。请直接盲听附带的 16kHz `.wav` 原声，绝不受外部转写干扰；先在 `verbatimTranscript` 中忠实还原考生真实开口逐字稿（保留停顿、uh/um、自我修正与真实语法/发音细节），再逐词对照下方「跟读目标例句」，重点诊断发音准确性（元音/辅音/尾音）、连读弱读、重音与意群停顿、语调自然度，给出最关键的 2–3 条具体纠音动作与口语评级。'
        : '你是 IELTS Speaking Band 9.0 考官。请直接盲听附带的 16kHz `.wav` 原声，绝不受外部转写干扰；先在 `verbatimTranscript` 中忠实还原考生真实开口逐字稿（保留停顿、uh/um、自我修正与真实语法/发音细节），再按官方四维（FC/LR/GRA/PR）精准打分、诊断并给出自然口语升格版。',
      '', `【口语题号】：${card.id} (${card.part || part})`
    ];
    if (o.referenceScript && o.referenceScript.text) {
      lines.push(`【跟读目标例句（${o.referenceScript.label} · ${o.referenceScript.band || '7.0–7.5'}）】：\n${o.referenceScript.text}`);
    }
    if (o.scope === 'topic' && allQs.length > 1) {
      lines.push(`【整题问答（${part} · ${allQs.length} 题）】：`);
      allQs.forEach((q, i) => {
        const qa = o.questionAttempts && o.questionAttempts[`Q${i + 1}`];
        lines.push(`- Q${i + 1}: ${q}`);
        const stats = qa ? fmtAcoustic(qa.durationSec, qa.acoustic) : '';
        if (stats) lines.push(`  · 音频波形统计：${stats}`);
      });
    } else {
      lines.push(`【题目${allQs.length > 1 ? ` Q${(Number(o.qIdx) || 0) + 1}` : ''}】：${o.activeQuestion || allQs[o.qIdx || 0] || card.prompt || card.title}`);
      if (part === 'P2' && card.cuePoints && card.cuePoints.length) lines.push('【题卡要点】：' + card.cuePoints.map(stripRich).join(' ; '));
      const stats = fmtAcoustic(o.durationSec, o.acousticStats);
      if (stats) lines.push(`【音频波形统计】：${stats}`);
    }
    if (part === 'P2' && prepText && prepText.trim()) lines.push('【1分钟关键词】：\n' + prepText.trim());
    lines.push(
      '', '请返回标准 UTF-8 JSON（粘贴回 IELTS Folio「📥 导入评语」）：',
      '```json',
      '{"source":"Antigravity Examiner","verbatimTranscript":"Faithful verbatim transcript heard directly from the .wav audio (preserving pauses, uh/um, self-corrections, and exact wording).","overall":7.0,"fc":7.0,"lr":7.5,"gra":7.0,"pr":7.0,"summary":"核心总评","strengths":["亮点1"],"improvements":["提分动作1（含替换例句）"],"upgradedAnswer":"Natural Band 8.0+ spoken version with contractions and idioms."}',
      '```',
      '（若你是 Antigravity 且已听取 `.wav` 录音，批改后请顺便询问是否用 `scripts/add_note.py` 将本题范答与评语永久写入 `S-NNN` 个人笔记。）'
    );
    return lines.join('\n');
  }

  function buildWritingGradingPrompt(task, essayText) {
    const wc = countWords(essayText);
    const taskType = (task && (task.taskType || task.source)) || 'Writing';
    const isTask1 = /task\s*1/i.test(taskType);
    const trLabel = isTask1 ? 'TA 任务完成度' : 'TR 任务回应';
    const promptBody = (task && (task.prompt || task.title)) || '';
    const lines = [
      `你是一位资深 IELTS Writing 主考官（Band 9.0），请按雅思官方写作四维评分标准（${trLabel} / CC 连贯与衔接 / LR 词汇多样性 / GRA 语法多样性与准确性）对我的英文作答进行精准打分与提分诊断。`,
      '',
      `【写作题号】：${(task && task.id) || 'Writing'} (${taskType})`,
      `【题目要求】：\n${promptBody}`,
      '',
      `【我的英文作答（${wc} words）】：\n${essayText && essayText.trim() ? essayText.trim() : '(未填写)'}`,
      '',
      '请仅返回以下标准 UTF-8 JSON（零寒暄、零尾逗号，可直接粘贴回 IELTS Folio 的「📥 导入考官评语」生成本题常驻参考提示卡）：',
      '```json',
      '{',
      '  "overall": 7.0,',
      '  "tr": 7.0,',
      '  "cc": 7.0,',
      '  "lr": 7.5,',
      '  "gra": 7.0,',
      '  "summary": "一句核心总评（当前水平与冲 7.5/8.0 最大瓶颈）",',
      '  "strengths": ["亮点 1（论点/词汇/句式）", "亮点 2"],',
      '  "improvements": ["最关键提分动作 1（含具体高分改写对照句）", "最关键提分动作 2"]',
      '}',
      '```'
    ];
    return lines.join('\n');
  }

  // Unified Third-Party Examiner Feedback Reference Hint Card (Speaking FC/LR/GRA/PR & Writing TR/CC/LR/GRA)
  function renderExaminerFeedbackCard(topicId, data, compact, modHint, noteObj) {
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : null);
    const matchedNote = noteObj || (d && Array.isArray(d.notes) ? d.notes.find(n => n && n.id === topicId) : null);
    const fb = (topicId && typeof getExaminerFeedback === 'function')
      ? getExaminerFeedback(d, topicId, matchedNote)
      : null;
    if (!fb) return '';
    const sc = typeof normalizeExaminerScores === 'function' ? normalizeExaminerScores(fb) : {};
    const hasWritingKeys = sc.tr !== undefined || sc.cc !== undefined || sc.ta !== undefined;
    const hasSpeakingKeys = sc.fc !== undefined || sc.pr !== undefined;
    const effMod = modHint || fb.modHint || (matchedNote && matchedNote.module) || '';
    const isWritingFb = hasWritingKeys ? true : (effMod === 'writing' && !hasSpeakingKeys);
    const trVal = sc.tr !== undefined ? sc.tr : sc.ta;
    const overall = sc.overall !== undefined ? sc.overall : (isWritingFb
      ? calcIeltsOverall({
          listening: Number(trVal), reading: Number(sc.cc), writing: Number(sc.lr), speaking: Number(sc.gra)
        })
      : calcIeltsOverall({
          listening: Number(sc.fc), reading: Number(sc.lr), writing: Number(sc.gra), speaking: Number(sc.pr)
        }));
    const scoreChips = isWritingFb
      ? [
          overall ? `<span class="score-chip is-overall">Overall ${Number(overall).toFixed(1)}</span>` : '',
          trVal !== undefined ? `<span class="score-chip">TR/TA ${trVal}</span>` : '',
          sc.cc !== undefined ? `<span class="score-chip">CC ${sc.cc}</span>` : '',
          sc.lr !== undefined ? `<span class="score-chip">LR ${sc.lr}</span>` : '',
          sc.gra !== undefined ? `<span class="score-chip">GRA ${sc.gra}</span>` : ''
        ].filter(Boolean).join('')
      : [
          overall ? `<span class="score-chip is-overall">Overall ${Number(overall).toFixed(1)}</span>` : '',
          sc.fc !== undefined ? `<span class="score-chip">FC ${sc.fc}</span>` : '',
          sc.lr !== undefined ? `<span class="score-chip">LR ${sc.lr}</span>` : '',
          sc.gra !== undefined ? `<span class="score-chip">GRA ${sc.gra}</span>` : '',
          sc.pr !== undefined ? `<span class="score-chip">PR ${sc.pr}</span>` : ''
        ].filter(Boolean).join('');

    const titleLabel = isWritingFb ? '📌 写作考官评语参考卡' : '📌 口语考官评语参考卡';
    const verbatim = String(fb.verbatimTranscript || fb.verbatim_transcript || fb.audioTranscript || '').trim();
    return `
      <div class="speaking-ref-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <strong style="font-size:13px;color:var(--ochre);">${titleLabel}${fb.source ? ` · ${escapeHtml(fb.source)}` : ''}</strong>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:11px;color:var(--ink-faint);">${escapeHtml((fb.updatedAt || '').slice(0, 10))}</span>
            <button type="button" class="btn btn-sm" data-open-sf-modal="${escapeHtml(topicId)}" data-sf-mod="${isWritingFb ? 'writing' : 'speaking'}">更新批改</button>
          </div>
        </div>
        ${scoreChips ? `<div class="speaking-ref-scores">${scoreChips}</div>` : ''}
        ${fb.summary ? `<div style="line-height:1.6;"><strong>核心诊断：</strong>${formatRich(fb.summary)}</div>` : ''}
        ${(!compact && verbatim) ? `
          <div class="sf-verbatim-box">
            <div class="sf-verbatim-head">🎧 考官听音真实逐字稿</div>
            <div class="sf-verbatim-text">${escapeHtml(verbatim)}</div>
          </div>
        ` : ''}
        ${(!compact && fb.improvements && fb.improvements.length) ? `
          <div>
            <div class="mini-label" style="color:var(--ochre);">${isWritingFb ? '下次写作重点提分动作：' : '下次开口重点提分提示：'}</div>
            <ul style="margin-left:18px;font-size:12.5px;line-height:1.6;">
              ${fb.improvements.map(it => `<li>${formatRich(it)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
        ${(!compact && fb.strengths && fb.strengths.length) ? `
          <div style="font-size:12px;color:var(--accent-deep);">✓ 保持优势：${escapeHtml(fb.strengths.join(' · '))}</div>
        ` : ''}
        ${(!compact && fb.upgradedAnswer) ? `
          <div class="speaking-upgraded-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
              <span class="mini-label" style="margin:0;color:var(--accent-deep);">✨ Band 8.0+ 升格范答</span>
              ${(supportsTTS || typeof speakText === 'function') ? `<button type="button" class="btn btn-sm" data-speak-text="${escapeHtml(fb.upgradedAnswer)}">🔊 试听升格版</button>` : ''}
            </div>
            <div class="en-hero" style="font-size:13.5px;line-height:1.6;">${escapeHtml(fb.upgradedAnswer)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderSpeakingRefHintCard(topicId, data, compact) {
    return renderExaminerFeedbackCard(topicId, data, compact, 'speaking');
  }

  // Strictly exclude S*Drill / kind:"drill" non-question study tabs from scored Exam Mode
  function isDrillSubQuestionSafe(sq) {
    if (!sq || typeof sq !== 'object') return true;
    if (String(sq.kind || '').toLowerCase() === 'drill') return true;
    if (typeof isDrillSubQuestion === 'function') return isDrillSubQuestion(sq);
    if (/drill/i.test(String(sq.id || ''))) return true;
    if (/长难句|补讲|精读|背景句/i.test(String(sq.label || ''))) return true;
    const hasAns = typeof sq.answer === 'string' && sq.answer.trim().length > 0;
    const hasOpts = Array.isArray(sq.options) && sq.options.length > 0;
    return !hasAns && !hasOpts;
  }

  // Classify a Reading question unit into CD-IELTS interactive kind
  function detectReadingQuestionKind(ra, sq, note) {
    const item = sq || ra || {};
    const ansUpper = String(item.answer || '').trim().toUpperCase();
    const ctx = `${(ra && ra.questionType) || ''} ${(note && note.source) || ''} ${item.question || (note && note.prompt) || ''}`;
    const hasOpts = Array.isArray(item.options) && item.options.length > 0;
    if (['YES', 'NO'].includes(ansUpper) || /y\s*\/\s*n\s*\/\s*ng|yes\s*\/\s*no/i.test(ctx)) return 'ynng';
    if (['TRUE', 'FALSE', 'NOT GIVEN'].includes(ansUpper) || /t\s*\/\s*f\s*\/\s*ng|true\s*\/\s*false|判断/i.test(ctx)) return 'tfng';
    if (hasOpts) {
      if (/heading|标题|配对|匹配|match/i.test(ctx)) return 'matching';
      return 'mcq';
    }
    if (/填空|summary|gap|completion|简答|short|one word|two words|three words|___/i.test(ctx) || (item.answer && item.answer.trim())) {
      return 'gap';
    }
    return 'translation';
  }

  // Extract flat scored question units for Reading Exam (filtering S*Drill & kind:"drill" out!)
  function getReadingExamQuestions(tasks) {
    const list = [];
    let qNum = 1;
    (tasks || []).forEach((note, tIdx) => {
      const ra = note.readingAnatomy || {};
      const hasSqs = Array.isArray(ra.subQuestions) && ra.subQuestions.length > 0;
      if (hasSqs) {
        const realSqs = ra.subQuestions.filter(sq => !isDrillSubQuestionSafe(sq));
        realSqs.forEach((sq, sIdx) => {
          const kind = detectReadingQuestionKind(ra, sq, note);
          const limit = parseWordLimit(`${sq.wordLimit || ''} ${ra.wordLimit || ''} ${ra.questionType || ''} ${sq.question || ''} ${note.prompt || ''}`);
          list.push({
            key: `${note.id}::${sq.id}`,
            num: qNum++,
            taskIdx: tIdx,
            noteId: note.id,
            sqId: sq.id,
            kind,
            label: sanitizeQuestionLabel(sq.label, sIdx, sq.answer),
            questionText: sq.question || note.prompt || '',
            options: sq.options || [],
            answer: sq.answer || '',
            wordLimit: limit
          });
        });
      } else {
        const kind = detectReadingQuestionKind(ra, null, note);
        const limit = parseWordLimit(`${ra.wordLimit || ''} ${ra.questionType || ''} ${note.prompt || ''}`);
        list.push({
          key: `${note.id}::main`,
          num: qNum++,
          taskIdx: tIdx,
          noteId: note.id,
          sqId: null,
          kind,
          label: `Question ${qNum - 1}`,
          questionText: note.prompt || note.title || '',
          options: ra.options || [],
          answer: ra.answer || '',
          wordLimit: limit
        });
      }
    });
    return list;
  }

  // Extract flat question units for Listening Exam (blanks + optional mcqItems)
  function getListeningExamQuestions(tasks) {
    const list = [];
    let qNum = 1;
    (tasks || []).forEach((note, tIdx) => {
      const lc = note.listeningCard || {};
      const limit = parseWordLimit(`${lc.wordLimit || ''} ${lc.audioHint || ''} ${note.prompt || ''}`) || {
        maxWords: 2, allowNumber: true, label: 'WRITE ONE WORD AND/OR A NUMBER'
      };
      (lc.dictationItems || []).forEach((item, dIdx) => {
        (item.blanks || []).forEach((ans, bIdx) => {
          list.push({
            key: `${note.id}::d${dIdx}::b${bIdx}`,
            num: qNum++,
            taskIdx: tIdx,
            noteId: note.id,
            kind: 'blank',
            dIdx,
            bIdx,
            answer: ans,
            wordLimit: limit
          });
        });
      });
      (lc.mcqItems || []).forEach((mq, mIdx) => {
        const correctOpt = (mq.options || []).find(o => o.correct);
        list.push({
          key: `${note.id}::m${mIdx}`,
          num: qNum++,
          taskIdx: tIdx,
          noteId: note.id,
          kind: 'mcq',
          mIdx,
          questionText: mq.question,
          options: mq.options || [],
          answer: mq.answer || (correctOpt ? correctOpt.key : ''),
          tip: mq.tip || ''
        });
      });
    });
    return list;
  }

  // Render passage plain text with persisted offset-based yellow highlights safely (preserving original stable index/id)
  function renderHighlightedPassageHtml(rawText, highlights) {
    const text = String(rawText || '');
    if (!highlights || !highlights.length) return escapeHtml(text);
    const sorted = highlights
      .map((h, origIdx) => ({ h, origIdx }))
      .filter(entry => entry.h && typeof entry.h.start === 'number' && typeof entry.h.end === 'number' && entry.h.end > entry.h.start && entry.h.start < text.length)
      .sort((a, b) => (a.h.start - b.h.start) || (a.origIdx - b.origIdx));
    let cursor = 0;
    let out = '';
    sorted.forEach(({ h, origIdx }) => {
      const s = Math.max(cursor, h.start);
      const e = Math.min(text.length, h.end);
      if (e <= s) return;
      if (s > cursor) out += escapeHtml(text.slice(cursor, s));
      const idAttr = h.id ? ` data-hl-id="${escapeHtml(h.id)}"` : '';
      const spanAttrs = `data-hl-idx="${origIdx}" data-hl-start="${h.start}" data-hl-end="${h.end}"${idAttr}`;
      const noteDot = h.note ? `<span class="hl-note-dot" ${spanAttrs} title="${escapeHtml(h.note)}">注${origIdx + 1}</span>` : '';
      out += `<mark class="hl-mark" ${spanAttrs} title="${escapeHtml(h.note || '点击可编辑批注或移除高亮')}">${escapeHtml(text.slice(s, e))}</mark>${noteDot}`;
      cursor = e;
    });
    if (cursor < text.length) out += escapeHtml(text.slice(cursor));
    return out;
  }

  function startExamCountdownTimer() {
    stopExamTimer();
    if (examState.timerSeconds <= 0 || examState.mode !== 'exam') return;
    examState.timerRunning = true;
    examState.timerHandle = setInterval(() => {
      if (!examState.active || examState.mode !== 'exam') { stopExamTimer(); return; }
      examState.timerSeconds = Math.max(0, examState.timerSeconds - 1);
      updateExamTimerDom();
      if (examState.timerSeconds <= 0) {
        stopExamTimer();
        playExamChime('done');
        showToast('⏱️ 考试时间到！请点击「交卷评分」查看精析');
      }
    }, 1000);
  }

  function updateExamTimerDom() {
    const el = document.getElementById('exam-timer-pill');
    if (!el) return;
    const secs = examState.timerSeconds;
    el.classList.toggle('is-amber', secs <= 600 && secs > 300);
    el.classList.toggle('is-red', secs <= 300);
    const textEl = document.getElementById('exam-timer-text');
    if (textEl) {
      textEl.textContent = examState.timerHidden ? '已隐藏' : formatTimer(secs);
    }
  }

  function openExamSession(mod, scope, targetNoteId, replayEntry) {
    const data = getMergedData();
    cleanupSpeakingResources();
    stopExamTimer();
    if (typeof stopDrillTimer === 'function') stopDrillTimer();

    if (!examState.active) {
      preExamSidebarMode = sidebarMode === 'hidden' ? (preExamSidebarMode || 'expanded') : sidebarMode;
    }

    let tasks = [];
    if (mod === 'reading') {
      const rNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
      if (targetNoteId) {
        const found = rNotes.find(n => n.id === targetNoteId);
        if (found) tasks = [found];
      }
      if (!tasks.length) {
        const unmastered = rNotes.filter(n => !data.masteredSet.has(n.id));
        tasks = unmastered.length ? unmastered : rNotes;
      }
      if (!tasks.length) {
        showToast('当前暂无阅读笔记可模考，请先粘贴或导入阅读笔记');
        return;
      }
    } else if (mod === 'writing') {
      const wNotes = data.notes.filter(n => n.module === 'writing');
      if (targetNoteId) {
        const found = wNotes.find(n => n.id === targetNoteId) || WRITING_ESSAY_STARTERS.find(s => s.id === targetNoteId);
        if (found) tasks = [found];
      }
      if (!tasks.length) {
        const customTask = {
          id: 'W-CUSTOM-PROMPT',
          module: 'writing',
          taskType: 'Custom Task',
          wordTarget: examState.customWritingTarget || 250,
          defaultMinutes: 40,
          title: '自定义作文题（自由粘贴 Task 1 / Task 2 题干）',
          source: '自定义 CD-IELTS 模考',
          prompt: examState.customWritingPrompt || '',
          isCustom: true
        };
        const unmastered = wNotes.filter(n => !data.masteredSet.has(n.id));
        tasks = [...WRITING_ESSAY_STARTERS, customTask, ...(unmastered.length ? unmastered : wNotes)];
      }
    } else if (mod === 'listening') {
      const lNotes = data.notes.filter(n => n.module === 'listening' && n.listeningCard);
      if (targetNoteId) {
        const found = lNotes.find(n => n.id === targetNoteId) || LISTENING_EXAM_STARTERS.find(s => s.id === targetNoteId);
        if (found) tasks = [found];
      }
      if (!tasks.length) {
        tasks = lNotes.length ? [...lNotes, ...LISTENING_EXAM_STARTERS] : [...LISTENING_EXAM_STARTERS];
      }
    } else if (mod === 'speaking') {
      const sNotes = data.notes.filter(n => n.module === 'speaking').map(normalizeSpeakingNoteCard);
      const allPool = [...sNotes, ...SPEAKING_STARTER_CARDS];
      if (scope === 'single' && targetNoteId) {
        const found = allPool.find(c => c.id === targetNoteId);
        if (found) tasks = [found];
      }
      if (!tasks.length) {
        // Continuous Part 1 -> Part 2 -> Part 3 full mock progression
        const targetCard = targetNoteId ? allPool.find(c => c.id === targetNoteId) : null;
        const setNum = (targetCard && targetCard.mockSet) ? targetCard.mockSet : 1;
        const setStarters = SPEAKING_STARTER_CARDS.filter(c => c.mockSet === setNum);
        const pickPart = pCode => {
          if (targetCard && detectSpeakingPart(targetCard) === pCode) return targetCard;
          if (!targetCard || !targetCard.mockSet) {
            const uHit = sNotes.find(c => detectSpeakingPart(c) === pCode);
            if (uHit) return uHit;
          }
          return setStarters.find(c => detectSpeakingPart(c) === pCode)
            || SPEAKING_STARTER_CARDS.find(c => detectSpeakingPart(c) === pCode)
            || null;
        };
        const p1 = pickPart('P1');
        const p2 = pickPart('P2');
        const p3 = pickPart('P3');
        tasks = [p1, p2, p3].filter(Boolean);
        if (!tasks.length) tasks = [...SPEAKING_STARTER_CARDS.slice(0, 3)];
      }
    }

    examState.active = true;
    examPinnedDrawerOpen = false;
    examState.module = mod;
    examState.scope = scope || 'bundle';
    examState.mode = replayEntry ? 'review' : 'exam';
    examState.tasks = tasks;
    examState.taskIdx = 0;
    examState.answers = replayEntry && replayEntry.userAnswers ? { ...replayEntry.userAnswers } : {};
    examState.flags = new Set();
    examState.struckOptions = new Set();
    examState.activeQKey = null;
    examState.startedAt = Date.now();
    examState.replayMeta = replayEntry || null;
    examState.lastSubmittedResult = replayEntry || null;
    examState.prevWritingText = '';
    examState.submittedTaskIds = new Set();
    examState.writingEditedTaskIds = new Set();
    examState.taskTimers = {};
    examState.taskStartedAt = {};
    examState.visitedTaskIndices = new Set([0]);
    if (tasks[0] && tasks[0].id) examState.taskStartedAt[tasks[0].id] = examState.startedAt;

    // Restore mid-task active drafts for Writing
    if (mod === 'writing' && !replayEntry) {
      tasks.forEach(t => {
        const saved = getActiveDraft(t.id);
        if (saved) examState.answers[t.id] = saved;
      });
    }

    // Default official countdown timer by module (respects optional note.timeLimitSec)
    if (mod === 'reading') {
      const firstSec = Number(tasks[0] && tasks[0].timeLimitSec) || 0;
      const secs = (tasks.length === 1 && firstSec > 0) ? firstSec : Math.min(60, Math.max(10, tasks.length * 15)) * 60;
      examState.timerTotal = secs;
      examState.timerSeconds = secs;
    } else if (mod === 'writing') {
      const first = tasks[0];
      examState.timerTotal = getWritingTaskDefaultSeconds(first);
      examState.timerSeconds = examState.timerTotal;
    } else if (mod === 'listening') {
      const firstSec = Number(tasks[0] && tasks[0].timeLimitSec) || 0;
      const secs = (tasks.length === 1 && firstSec > 0) ? firstSec : Math.min(30, Math.max(10, tasks.length * 10)) * 60;
      examState.timerTotal = secs;
      examState.timerSeconds = secs;
    } else if (mod === 'speaking') {
      const sp = trainerState.speaking;
      const firstCard = tasks[0];
      const spec = getSpeakingTimerSpec(firstCard);
      examState.timerTotal = spec.presetSec;
      examState.timerSeconds = spec.presetSec;
      if (!(sp.sessionAwardedPhrases instanceof Set)) sp.sessionAwardedPhrases = new Set();
      applySpeakingCardDefaults(firstCard, { isExam: true });
      if (typeof drawSpeakingPhrases === 'function') drawSpeakingPhrases(data, firstCard);
      preloadSpeakingTopicAudio(getSpeakingAudioSlotKey(firstCard, 0));
    }

    currentModule = mod;
    if (appShellEl) appShellEl.classList.add('is-exam-mode');
    applySidebarMode('hidden', false);
    if (mod !== 'speaking' && examState.mode === 'exam') startExamCountdownTimer();
    renderAll();
  }

  function getWritingTaskDefaultSeconds(task) {
    if (!task) return 40 * 60;
    const explicitSec = Number(task.timeLimitSec) || 0;
    if (explicitSec > 0) return explicitSec;
    if (Number(task.defaultMinutes) > 0) return Number(task.defaultMinutes) * 60;
    const tt = String(task.taskType || task.source || '').toLowerCase();
    if (/task\s*1\b/.test(tt)) return 20 * 60;
    if (/task\s*2\b/.test(tt) || task.isCustom) return 40 * 60;
    return 5 * 60;
  }

  function switchWritingExamTask(targetIdx) {
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    const nextIdx = Math.max(0, Math.min(examState.tasks.length - 1, Number(targetIdx) || 0));
    if (!examState.taskTimers) examState.taskTimers = {};
    if (!examState.taskStartedAt) examState.taskStartedAt = {};
    const prevTask = examState.tasks[examState.taskIdx];
    if (prevTask && prevTask.id) {
      examState.taskTimers[prevTask.id] = {
        remaining: examState.timerSeconds,
        total: examState.timerTotal
      };
    }

    examState.taskIdx = nextIdx;
    const nextTask = examState.tasks[nextIdx];
    const nextId = nextTask && nextTask.id;
    const savedTimer = nextId ? examState.taskTimers[nextId] : null;
    const defaultSec = getWritingTaskDefaultSeconds(nextTask);
    examState.timerTotal = (savedTimer && savedTimer.total > 0) ? savedTimer.total : defaultSec;
    examState.timerSeconds = (savedTimer && typeof savedTimer.remaining === 'number' && savedTimer.remaining > 0)
      ? savedTimer.remaining
      : examState.timerTotal;
    examState.prevWritingText = '';

    const alreadySubmitted = Boolean(nextId && examState.submittedTaskIds instanceof Set && examState.submittedTaskIds.has(nextId));
    if (alreadySubmitted) {
      examState.mode = 'review';
      stopExamTimer();
    } else {
      examState.mode = 'exam';
      if (nextId && !examState.taskStartedAt[nextId]) {
        examState.taskStartedAt[nextId] = Date.now();
      }
      examState.startedAt = (nextId && examState.taskStartedAt[nextId]) || Date.now();
      startExamCountdownTimer();
    }
    renderExamShell(getMergedData());
  }

  function hasUnsubmittedExamAnswers() {
    if (!examState.active) return false;
    if (examState.module === 'speaking') {
      const sp = trainerState.speaking;
      return Boolean(sp && sp.isRecording);
    }
    if (examState.mode !== 'exam') return false;
    if (examState.module === 'writing') {
      const edited = examState.writingEditedTaskIds;
      const submitted = examState.submittedTaskIds;
      if (edited instanceof Set && edited.size > 0) {
        return Array.from(edited).some(tid => {
          if (submitted instanceof Set && submitted.has(tid)) return false;
          return String(examState.answers[tid] || '').trim().length > 0;
        });
      }
      return false;
    }
    return Object.values(examState.answers || {}).some(v => String(v || '').trim().length > 0);
  }

  function closeExamSession(opts) {
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    const force = Boolean(opts && opts.force);
    if (!force && hasUnsubmittedExamAnswers()) {
      const msg = examState.module === 'speaking'
        ? '当前正在口语录音中，退出考场将停止当前录音，确定要退出吗？'
        : (examState.module === 'writing'
          ? '当前作文尚未点击「提交并保存最新作答」（草稿已自动暂存），确定要退出考场吗？'
          : '当前考场有已填写但尚未交卷的答案，退出将不会记录本次作答成绩，确定要退出考场吗？');
      if (!window.confirm(msg)) return false;
    }
    cleanupSpeakingResources();
    if (examState.module === 'speaking') trainerState.speaking.activeCardId = null;
    if (typeof stopAllAudio === 'function') stopAllAudio();
    stopExamTimer();
    hideHighlightPopover();
    examPinnedDrawerOpen = false;
    examState.active = false;
    examState.replayMeta = null;
    if (appShellEl) appShellEl.classList.remove('is-exam-mode');
    applySidebarMode(preExamSidebarMode || 'expanded', false);
    renderAll();
    return true;
  }

  function preloadSpeakingTopicAudio(topicId) {
    if (!topicId) return;
    const sp = trainerState.speaking;
    sp._preloadedSlotKey = topicId;
    const loader = typeof loadTopicAudio === 'function'
      ? loadTopicAudio
      : (typeof speakingAudioDb !== 'undefined' && speakingAudioDb ? speakingAudioDb.loadLatest : null);
    if (!loader) return;
    const mySeq = (sp._preloadSeq = (sp._preloadSeq || 0) + 1);
    loader(topicId).then(rec => {
      if (sp._preloadSeq !== mySeq || sp.isRecording) return;
      if (rec && rec.blob) {
        if (sp.recAudioUrl) {
          try { URL.revokeObjectURL(sp.recAudioUrl); } catch (e) {}
        }
        sp.recAudioBlob = rec.blob;
        sp.recAudioUrl = URL.createObjectURL(rec.blob);
        sp.recAudioExt = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(rec.blob.type) : 'webm';
        sp.recAudioTopicId = topicId;
        if (!sp.recordedSlots) sp.recordedSlots = {};
        sp.recordedSlots[topicId] = { durationSec: Number(rec.duration || rec.durationSec) || 0, hasAudio: true };
        const scope = (typeof examState !== 'undefined' && examState.active)
          ? document.getElementById('exam-stage-root')
          : document.getElementById('content-area');
        const audioEl = scope ? scope.querySelector('#speak-rec-audio') : null;
        if (audioEl) {
          audioEl.src = sp.recAudioUrl;
        } else if (examState.active && examState.module === 'speaking') {
          renderExamShell(getMergedData());
        } else if (currentModule === 'speaking' && currentView === 'train') {
          renderAll();
        }
      } else if (sp.recAudioTopicId && sp.recAudioTopicId !== topicId) {
        if (sp.recAudioUrl) {
          try { URL.revokeObjectURL(sp.recAudioUrl); } catch (e) {}
        }
        sp.recAudioUrl = null;
        sp.recAudioBlob = null;
        sp.recAudioTopicId = null;
      }
    }).catch(() => {});
  }

  // Highlight Popover helpers (Reading Exam Mode)
  let pendingHlSelection = null;
  function hideHighlightPopover() {
    pendingHlSelection = null;
    const pop = document.getElementById('hl-popover');
    if (pop) pop.style.display = 'none';
  }

  function resolveRangePointOffset(rootEl, targetContainer, targetOffset) {
    let total = 0;
    let found = false;
    function walk(node) {
      if (found) return;
      if (node.nodeType === Node.ELEMENT_NODE && node.classList && node.classList.contains('hl-note-dot')) {
        if (node === targetContainer || node.contains(targetContainer)) {
          found = true;
        }
        return;
      }
      if (node === targetContainer) {
        if (node.nodeType === Node.TEXT_NODE) {
          total += Math.min(node.nodeValue.length, Math.max(0, targetOffset));
          found = true;
          return;
        }
        const kids = node.childNodes;
        const lim = Math.min(kids.length, Math.max(0, targetOffset));
        for (let i = 0; i < lim; i++) walk(kids[i]);
        found = true;
        return;
      }
      if (node.nodeType === Node.TEXT_NODE) {
        total += node.nodeValue.length;
        return;
      }
      const kids = node.childNodes;
      for (let i = 0; i < kids.length; i++) {
        walk(kids[i]);
        if (found) return;
      }
    }
    walk(rootEl);
    return found ? total : -1;
  }

  function getCleanPassageText(rootEl) {
    let out = '';
    function walk(node) {
      if (node.nodeType === Node.ELEMENT_NODE && node.classList && node.classList.contains('hl-note-dot')) return;
      if (node.nodeType === Node.TEXT_NODE) {
        out += node.nodeValue || '';
        return;
      }
      const kids = node.childNodes;
      for (let i = 0; i < kids.length; i++) walk(kids[i]);
    }
    walk(rootEl);
    return out;
  }

  function getSelectionCharOffsets(rootEl) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!rootEl.contains(range.startContainer) || !rootEl.contains(range.endContainer)) return null;
    const start = resolveRangePointOffset(rootEl, range.startContainer, range.startOffset);
    const end = resolveRangePointOffset(rootEl, range.endContainer, range.endOffset);
    if (start < 0 || end <= start) return null;
    const cleanFull = getCleanPassageText(rootEl);
    const cleanText = cleanFull.slice(start, end) || sel.toString();
    return { start, end, text: cleanText, rect: range.getBoundingClientRect() };
  }

  (function bindHighlightPopoverOnce() {
    const btnHl = document.getElementById('hl-btn-highlight');
    const btnNote = document.getElementById('hl-btn-note');
    const btnCancel = document.getElementById('hl-btn-cancel');
    const applyHl = withNote => {
      if (!pendingHlSelection) return;
      const { noteId, start, end, text } = pendingHlSelection;
      let noteStr = '';
      if (withNote) {
        const res = window.prompt('输入本题原文批注（保存后持久附着于该高亮处）：', '');
        if (res === null) { hideHighlightPopover(); return; }
        noteStr = res.trim();
      }
      const data = getMergedData();
      const prevMem = (data.noteMemory && data.noteMemory[noteId]) || {};
      const hls = Array.isArray(prevMem.highlights) ? [...prevMem.highlights] : [];
      const hlId = `hl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      hls.push({ id: hlId, start, end, text: text.slice(0, 120), note: noteStr, color: 'yellow' });
      const now = getNowIso();
      updateNoteMemory(noteId, { highlights: hls, highlightsUpdatedAt: now, updatedAt: now });
      hideHighlightPopover();
      try { window.getSelection().removeAllRanges(); } catch (e) {}
      renderExamShell(getMergedData());
      showToast(noteStr ? '已添加高亮与批注' : '已添加荧光高亮');
    };
    if (btnHl) btnHl.addEventListener('click', () => applyHl(false));
    if (btnNote) btnNote.addEventListener('click', () => applyHl(true));
    if (btnCancel) btnCancel.addEventListener('click', hideHighlightPopover);
  })();

  // Submit Handlers by Module (V3 Lean Storage: ONLY bestScore + latest 1 lastAttempt in noteMemory!)
  function submitReadingExam(data) {
    stopExamTimer();
    const allQuestions = getReadingExamQuestions(examState.tasks);
    const totalTaskCount = examState.tasks.length;
    const answeredTaskIndices = new Set();
    allQuestions.forEach(q => {
      if (String(examState.answers[q.key] || '').trim().length > 0) {
        answeredTaskIndices.add(q.taskIdx);
      }
    });
    const gradedTaskIndices = totalTaskCount <= 1
      ? new Set([0])
      : (answeredTaskIndices.size > 0 ? answeredTaskIndices : new Set([examState.taskIdx]));
    const questions = allQuestions.filter(q => gradedTaskIndices.has(q.taskIdx));
    const gradedTaskIds = Array.from(gradedTaskIndices)
      .map(ti => examState.tasks[ti] && examState.tasks[ti].id)
      .filter(Boolean);
    const gradedTaskCount = gradedTaskIndices.size;
    const skippedTaskCount = Math.max(0, totalTaskCount - gradedTaskCount);
    const partialNotice = skippedTaskCount > 0
      ? `已批改已作答的 ${gradedTaskCount} / ${totalTaskCount} 篇（未作答篇目不计入错题与统计）`
      : '';

    let graded = 0;
    let correct = 0;
    const perNoteStats = {};
    questions.forEach(q => {
      const userVal = String(examState.answers[q.key] || '').trim();
      if (!perNoteStats[q.noteId]) perNoteStats[q.noteId] = { total: 0, right: 0, userAnswers: {} };
      perNoteStats[q.noteId].userAnswers[q.key] = userVal;
      if (q.kind === 'translation') return;
      graded++;
      perNoteStats[q.noteId].total++;
      let isOk = false;
      if (q.kind === 'gap') {
        isOk = checkSpellingMatch(userVal, q.answer).ok;
        if (!isOk) {
          const primaryAns = String(q.answer || '').replace(/\([^)]*\)/g, '').split('/')[0].trim();
          if (primaryAns && /[a-zA-Z]{2,}/.test(primaryAns)) {
            const resolvedM = (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function')
              ? window.resolveWordMeaningQuick('reading', primaryAns, { asyncBackfill: true, merged: data })
              : (typeof getWordMeaning === 'function' ? (getWordMeaning('reading', primaryAns) || '') : '');
            setSrsRating('reading', primaryAns, resolvedM || '', 1, false, false, userVal);
          }
        }
      } else {
        isOk = userVal.toUpperCase() === String(q.answer || '').trim().toUpperCase();
      }
      if (isOk) {
        correct++;
        perNoteStats[q.noteId].right++;
      }
    });

    const elapsedSec = Math.max(1, Math.round((Date.now() - examState.startedAt) / 1000));
    const acc = graded ? Math.round((correct / graded) * 100) : 100;
    const today = getTodayIso();

    // Update minimal noteMemory ONLY for graded tasks (never punish untouched bundle passages!)
    Object.keys(perNoteStats).forEach(nid => {
      const s = perNoteStats[nid];
      const pct = s.total ? Math.round((s.right / s.total) * 100) : 100;
      const attemptObj = {
        date: today,
        ts: getNowIso(),
        mode: examState.scope,
        correct: s.right,
        total: s.total,
        accuracy: pct,
        durationSec: elapsedSec,
        userAnswers: s.userAnswers
      };
      if (typeof recordNoteAttempt === 'function') {
        recordNoteAttempt(nid, attemptObj, { score: pct });
      } else {
        const prev = (data.noteMemory && data.noteMemory[nid]) || {};
        updateNoteMemory(nid, {
          reviewCount: (Number(prev.reviewCount) || 0) + 1,
          bestScore: Math.max(Number(prev.bestScore) || 0, pct),
          lastAttempt: attemptObj
        });
      }
    });

    recordTodayActivity(acc >= 70, 'reading', Math.max(1, Math.round(elapsedSec / 60)), { examDone: true });

    examState.mode = 'review';
    examState.lastSubmittedResult = {
      date: today,
      correct,
      total: graded,
      accuracy: acc,
      durationSec: elapsedSec,
      gradedTaskIds,
      gradedTaskCount,
      totalTaskCount,
      skippedTaskCount,
      partialNotice
    };
    playExamChime('done');
    const freshData = getMergedData();
    if (typeof renderSidebar === 'function') renderSidebar(freshData);
    renderExamShell(freshData);
    const baseMsg = graded
      ? `阅读交卷完成：${correct} / ${graded} 正确（${acc}%）`
      : '已提交阅读自测并切换至考官精析';
    showToast(partialNotice ? `${baseMsg} · ${partialNotice}` : `${baseMsg}，已更新至本题记录并展开考官精析`);
  }

  function submitWritingExam(data) {
    if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
    stopExamTimer();
    const task = examState.tasks[examState.taskIdx];
    const draftText = String(examState.answers[task.id] || '').trim();
    const wc = countWords(draftText);
    const targetWc = task.minWords || task.wordTarget || (task.isCustom ? examState.customWritingTarget : 0);
    const taskStartTs = (examState.taskStartedAt && examState.taskStartedAt[task.id]) || examState.startedAt;
    const elapsedSec = Math.max(1, Math.round((Date.now() - taskStartTs) / 1000));
    const today = getTodayIso();

    // Capture prior latest attempt text in memory for immediate diff preview (never stores multi-version array!)
    const prevMem = (data.noteMemory && data.noteMemory[task.id]) || {};
    const prevAttemptText = (prevMem.lastAttempt && prevMem.lastAttempt.text) ? String(prevMem.lastAttempt.text) : '';
    examState.prevWritingText = (prevAttemptText && prevAttemptText !== draftText) ? prevAttemptText : '';
    const nextBestWc = Math.max(Number(prevMem.bestWordCount) || 0, wc);

    const attemptObj = {
      date: today,
      ts: getNowIso(),
      mode: examState.scope,
      taskType: task.taskType || 'Writing',
      wordCount: wc,
      wordTarget: targetWc,
      durationSec: elapsedSec,
      prompt: task.isCustom ? (examState.customWritingPrompt || '') : (task.prompt || ''),
      text: draftText
    };
    if (typeof recordNoteAttempt === 'function') {
      recordNoteAttempt(task.id, attemptObj, { score: wc });
      updateNoteMemory(task.id, { bestWordCount: nextBestWc });
    } else {
      updateNoteMemory(task.id, {
        reviewCount: (Number(prevMem.reviewCount) || 0) + 1,
        bestScore: Math.max(Number(prevMem.bestScore) || 0, wc),
        bestWordCount: nextBestWc,
        lastAttempt: attemptObj
      });
    }
    recordTodayActivity(wc > 0, 'writing', Math.max(1, Math.round(elapsedSec / 60)), { examDone: true });

    if (!(examState.submittedTaskIds instanceof Set)) examState.submittedTaskIds = new Set();
    examState.submittedTaskIds.add(task.id);
    if (examState.writingEditedTaskIds instanceof Set) examState.writingEditedTaskIds.delete(task.id);
    if (!examState.taskTimers) examState.taskTimers = {};
    examState.taskTimers[task.id] = { remaining: examState.timerSeconds, total: examState.timerTotal };

    examState.mode = 'review';
    examState.lastSubmittedResult = attemptObj;
    playExamChime('done');
    const freshData = getMergedData();
    if (typeof renderSidebar === 'function') renderSidebar(freshData);
    renderExamShell(freshData);
    showToast(`已保存最新写作作答（${wc} words），可一键复制发给雅思考官 AI 精批！`);
  }

  function submitListeningExam(data) {
    stopExamTimer();
    const allQuestions = getListeningExamQuestions(examState.tasks);
    const totalTaskCount = examState.tasks.length;
    const answeredTaskIndices = new Set();
    allQuestions.forEach(q => {
      if (String(examState.answers[q.key] || '').trim().length > 0) {
        answeredTaskIndices.add(q.taskIdx);
      }
    });
    const gradedTaskIndices = totalTaskCount <= 1
      ? new Set([0])
      : (answeredTaskIndices.size > 0 ? answeredTaskIndices : new Set([examState.taskIdx]));
    const questions = allQuestions.filter(q => gradedTaskIndices.has(q.taskIdx));
    const gradedTaskIds = Array.from(gradedTaskIndices)
      .map(ti => examState.tasks[ti] && examState.tasks[ti].id)
      .filter(Boolean);
    const gradedTaskCount = gradedTaskIndices.size;
    const skippedTaskCount = Math.max(0, totalTaskCount - gradedTaskCount);
    const partialNotice = skippedTaskCount > 0
      ? `已批改已作答的 ${gradedTaskCount} / ${totalTaskCount} 篇（未作答篇目不计入错题与统计）`
      : '';

    let correct = 0;
    const typos = [];
    const perNote = {};
    questions.forEach(q => {
      const userVal = String(examState.answers[q.key] || '').trim();
      if (!perNote[q.noteId]) perNote[q.noteId] = { total: 0, right: 0, typos: [], userAnswers: {} };
      perNote[q.noteId].total++;
      perNote[q.noteId].userAnswers[q.key] = userVal;
      let isOk = false;
      if (q.kind === 'blank') {
        isOk = checkSpellingMatch(userVal, q.answer).ok;
        const primaryAns = String(q.answer || '').replace(/\([^)]*\)/g, '').split('/')[0].trim() || String(q.answer || '').trim();
        const resolvedM = (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function')
          ? window.resolveWordMeaningQuick('listening', primaryAns, { asyncBackfill: true, merged: data })
          : (typeof getWordMeaning === 'function' ? (getWordMeaning('listening', primaryAns) || '') : '');
        setSrsRating('listening', primaryAns, resolvedM || '', isOk ? 3 : 1, false, isOk, isOk ? '' : userVal);
        if (!isOk) {
          const tp = { expected: q.answer, got: userVal || '(未填)' };
          typos.push(tp);
          perNote[q.noteId].typos.push(tp);
        }
      } else {
        isOk = userVal.toUpperCase() === String(q.answer || '').trim().toUpperCase();
      }
      if (isOk) {
        correct++;
        perNote[q.noteId].right++;
      }
    });

    const elapsedSec = Math.max(1, Math.round((Date.now() - examState.startedAt) / 1000));
    const acc = questions.length ? Math.round((correct / questions.length) * 100) : 100;
    const today = getTodayIso();

    Object.keys(perNote).forEach(nid => {
      const s = perNote[nid];
      const pct = s.total ? Math.round((s.right / s.total) * 100) : 100;
      const attemptObj = {
        date: today,
        ts: getNowIso(),
        mode: examState.scope,
        correct: s.right,
        total: s.total,
        accuracy: pct,
        durationSec: elapsedSec,
        typos: s.typos,
        userAnswers: s.userAnswers
      };
      if (typeof recordNoteAttempt === 'function') {
        recordNoteAttempt(nid, attemptObj, { score: pct });
      } else {
        const prev = (data.noteMemory && data.noteMemory[nid]) || {};
        updateNoteMemory(nid, {
          reviewCount: (Number(prev.reviewCount) || 0) + 1,
          bestScore: Math.max(Number(prev.bestScore) || 0, pct),
          lastAttempt: attemptObj
        });
      }
    });

    recordTodayActivity(acc >= 70, 'listening', Math.max(1, Math.round(elapsedSec / 60)), { examDone: true });

    examState.mode = 'review';
    examState.lastSubmittedResult = {
      date: today,
      correct,
      total: questions.length,
      accuracy: acc,
      durationSec: elapsedSec,
      typos,
      gradedTaskIds,
      gradedTaskCount,
      totalTaskCount,
      skippedTaskCount,
      partialNotice
    };
    playExamChime('done');
    const freshData = getMergedData();
    if (typeof renderSidebar === 'function') renderSidebar(freshData);
    renderExamShell(freshData);
    const baseMsg = `听力交卷完成：${correct} / ${questions.length} 正确（${acc}%）`;
    showToast(partialNotice ? `${baseMsg} · ${partialNotice}` : baseMsg);
  }

  function launchListeningWrongWordsDrill(typosList) {
    const items = [];
    const seen = new Set();
    (typosList || []).forEach(t => {
      const w = String(t.expected || t.w || '').trim();
      if (!w || seen.has(w.toLowerCase())) return;
      seen.add(w.toLowerCase());
      const resolvedM = (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function')
        ? window.resolveWordMeaningQuick('listening', w, { asyncBackfill: true })
        : (typeof getWordMeaning === 'function' ? (getWordMeaning('listening', w) || '') : '');
      items.push({ w, m: resolvedM || '', tip: t.got && t.got !== '(未填)' ? `曾误拼为：${t.got}` : '' });
    });
    if (!items.length) { showToast('本场全对，暂无错词需要重拼！'); return; }
    trainerState.listening.source = 'customErrors';
    trainerState.listening.customErrorItems = items;
    initListeningQueue(getMergedData());
    navigateTo('listening', 'train');
    showToast(`已载入本场 ${items.length} 个错词进入盲拼回炉！`);
  }

  function stripReadingTitleSpoiler(title) {
    const s = String(title || '').trim();
    if (!s) return '';
    const v = 'TRUE|FALSE|NOT\\s*GIVEN|YES|NO|选\\s*[A-H]';
    const re = /→|->|⇒|=>|偷换|陷阱|排雷|答案|选\s*[A-H]\b|\b(?:true|false|not\s*given)\b/i;
    return s
      .replace(new RegExp(`\\s*[\\[【]\\s*(?:${v}|答案[^\\]】]*)\\s*[\\]】]\\s*`, 'gi'), ' ')
      .replace(/\s*(?:（([^（）]*)）|\(([^()]*)\))/g, (m, a, b) => { const x = a || b || ''; return re.test(x) || /\b(?:YES|NO)\b/.test(x) ? '' : m; })
      .replace(new RegExp(`\\s*(?:→|->|⇒|=>)\\s*(?:${v})\\s*$`, 'i'), '')
      .replace(/\s{2,}/g, ' ').trim();
  }

  function renderExamStrikeBtn(sKey, struck) {
    return `<button type="button" class="exam-strike-btn" data-strike-btn="${escapeHtml(sKey)}" title="${struck ? '恢复该选项' : '划除干扰项（触屏可用）'}" aria-label="${struck ? '恢复该选项' : '划除干扰项'}" style="margin-left:auto;flex-shrink:0;width:24px;height:24px;border-radius:6px;border:1px solid var(--line);background:${struck ? 'var(--clay-bg)' : 'transparent'};color:${struck ? 'var(--clay)' : 'var(--ink-faint)'};font-size:12px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;">${struck ? '↺' : '✕'}</button>`;
  }

  // Render Unified Official CD-IELTS Exam Shell
  function renderExamShell(data) {
    const root = document.getElementById('exam-stage-root');
    if (!root) return;
    if (!examState.active) {
      root.style.display = 'none';
      root.innerHTML = '';
      syncPersistentAudioDock();
      return;
    }

    root.style.display = 'block';
    syncPersistentAudioDock();

    const mod = examState.module;
    const modName = (data.modules[mod] && data.modules[mod].name) || mod;
    const task = examState.tasks[examState.taskIdx] || examState.tasks[0];
    const secs = examState.timerSeconds;
    const timerCls = secs <= 300 ? 'is-red' : (secs <= 600 ? 'is-amber' : '');

    const taskTitle = t => (mod === 'reading' && examState.mode !== 'review') ? stripReadingTitleSpoiler(t.title) : String(t.title || '');
    const taskSwitcherHtml = examState.tasks.length > 1 ? `
      <select class="filter-select" id="exam-task-switcher" style="padding:4px 9px;font-size:12px;">
        ${examState.tasks.map((t, i) => `<option value="${i}" ${i === examState.taskIdx ? 'selected' : ''}>${i + 1}/${examState.tasks.length} · ${escapeHtml(t.id)} · ${escapeHtml(taskTitle(t).slice(0, 26))}</option>`).join('')}
      </select>
    ` : '';

    const examPinnedDigest = typeof getPinnedDigest === 'function' ? getPinnedDigest(data, mod) : { tips: [], cards: [] };
    const examPinnedCount = examPinnedDigest.tips.length + examPinnedDigest.cards.length;
    if (examPinnedCount === 0) examPinnedDrawerOpen = false;

    const topBarHtml = `
      <div class="exam-top-bar">
        <div class="exam-top-left">
          <span class="exam-badge">CD-IELTS</span>
          <span class="exam-section-title">${escapeHtml(modName)} · ${examState.mode === 'exam' ? '考场作答模式' : '考官精析模式'}</span>
          ${taskSwitcherHtml}
        </div>
        <div class="exam-top-center">
          ${mod !== 'speaking' ? `
            <button type="button" class="exam-timer-pill ${timerCls}" id="exam-timer-pill" title="点击暂停/继续计时（右键隐藏时间）">
              <span>⏱</span>
              <span id="exam-timer-text">${examState.timerHidden ? '已隐藏' : formatTimer(secs)}</span>
            </button>
          ` : ''}
        </div>
        <div class="exam-top-right">
          <button type="button" class="btn btn-sm ${examPinnedDrawerOpen ? 'btn-accent-soft' : ''}" id="exam-btn-pinned-peek" style="display:${examPinnedCount > 0 ? 'inline-flex' : 'none'}" title="考前速览置顶锦囊">📌 锦囊 (${examPinnedCount})</button>
          ${(mod === 'listening' || mod === 'speaking') ? (() => {
            const curAcc = typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB';
            return `
              <div class="font-size-group" title="切换考场口音（优先匹配挂载本地音频目录 uk/us/au）">
                <button type="button" class="font-size-btn ${curAcc === 'en-GB' ? 'active' : ''}" data-exam-accent="en-GB">🇬🇧英</button>
                <button type="button" class="font-size-btn ${curAcc === 'en-US' ? 'active' : ''}" data-exam-accent="en-US">🇺🇸美</button>
                <button type="button" class="font-size-btn ${curAcc === 'en-AU' ? 'active' : ''}" data-exam-accent="en-AU">🇦🇺澳</button>
              </div>
            `;
          })() : ''}
          <div class="font-size-group" title="CD-IELTS 官方字号切换">
            <button type="button" class="font-size-btn ${currentFontSize === 'sm' ? 'active' : ''}" data-set-font="sm">A-</button>
            <button type="button" class="font-size-btn ${currentFontSize === 'md' ? 'active' : ''}" data-set-font="md">A</button>
            <button type="button" class="font-size-btn ${currentFontSize === 'lg' ? 'active' : ''}" data-set-font="lg">A+</button>
          </div>
          <button type="button" class="btn btn-sm" id="exam-btn-theme" title="深浅对比度切换">◐ 对比度</button>
          <button type="button" class="btn btn-sm" id="exam-btn-mode-toggle">
            ${examState.mode === 'exam' ? '🔍 切至考官精析' : '📝 切回考场作答'}
          </button>
          <button type="button" class="btn btn-sm" id="exam-btn-exit">退出考场</button>
        </div>
      </div>
      <div class="exam-pinned-drawer" id="exam-pinned-drawer" style="display:${(examPinnedCount > 0 && examPinnedDrawerOpen) ? 'flex' : 'none'}">
        ${examPinnedCount > 0 ? buildExamPinnedDrawerInner(data, mod, task ? task.id : '') : ''}
      </div>
    `;

    let bodyHtml = '';
    let bottomNavHtml = '';

    if (mod === 'reading') {
      const allQs = getReadingExamQuestions(examState.tasks);
      const taskQs = allQs.filter(q => q.taskIdx === examState.taskIdx);
      const ra = task.readingAnatomy || {};
      const rawPassage = synthesizeRawPassage(ra);
      const noteMem = (data.noteMemory && data.noteMemory[task.id]) || {};
      const highlights = Array.isArray(noteMem.highlights) ? noteMem.highlights : [];
      const isReview = examState.mode === 'review';

      const hlNotesHtml = highlights.length ? `
        <div class="hl-notes-strip">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="mini-label" style="margin:0;">🖍️ 原文高亮与批注（${highlights.length} 处 · 已持久保存）</span>
            <button type="button" class="btn btn-sm" id="exam-clear-hls">清空本题高亮</button>
          </div>
          ${highlights.map((h, i) => `
            <div class="hl-note-chip">
              <span><strong>#${i + 1}</strong> 「${escapeHtml(String(h.text || '').slice(0, 48))}」${h.note ? ` — ${escapeHtml(h.note)}` : ''}</span>
              <button type="button" class="card-icon-btn btn-danger-ghost" data-del-hl="${i}" data-hl-idx="${i}" data-hl-start="${h.start}" data-hl-end="${h.end}"${h.id ? ` data-hl-id="${escapeHtml(h.id)}"` : ''}>×</button>
            </div>
          `).join('')}
        </div>
      ` : '';

      const leftPaneHtml = `
        <div class="exam-pane" id="exam-left-pane">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
            <div>
              <div class="mini-label" style="margin-bottom:2px;">READING PASSAGE · ${escapeHtml(task.id)}（划词高亮/批注）</div>
              <strong style="font-size:16px;color:var(--ink);">${escapeHtml(isReview ? (ra.paragraphTitle || task.title) : stripReadingTitleSpoiler(ra.paragraphTitle || task.title))}</strong>
            </div>
            ${ra.questionType ? `<span class="ra-qtype-badge">${escapeHtml(ra.questionType)}</span>` : ''}
          </div>
          <div class="exam-passage-body" id="exam-passage-body" data-note-id="${escapeHtml(task.id)}">${renderHighlightedPassageHtml(rawPassage, highlights)}</div>
          ${hlNotesHtml}
          ${isReview ? `
            <div style="padding-top:12px;border-top:1px solid var(--line);">
              <div class="mini-label">考官彩色句法解剖（已恢复 ①②③④ 联动）</div>
              ${buildReadingAnatomyHtml(task)}
            </div>
          ` : ''}
        </div>
      `;

      const rGradedIdSet = (examState.lastSubmittedResult && Array.isArray(examState.lastSubmittedResult.gradedTaskIds))
        ? new Set(examState.lastSubmittedResult.gradedTaskIds)
        : null;
      const rTaskWasSkipped = Boolean(isReview && rGradedIdSet && !rGradedIdSet.has(task.id));

      const rightPaneHtml = `
        <div class="exam-pane" id="exam-right-pane">
          ${examState.replayMeta ? `
            <div class="pack-tip-banner" style="margin-bottom:0;">
              <strong>📜 历史作答回放（${escapeHtml(examState.replayMeta.date || '')}）：</strong>
              上次成绩 <strong>${examState.replayMeta.correct} / ${examState.replayMeta.total}</strong>（${examState.replayMeta.accuracy}%），下方已叠加还原当时选项与标准答案。
            </div>
          ` : ''}
          ${(isReview && examState.lastSubmittedResult && !examState.replayMeta) ? `
            <div class="diff-box is-ok">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <strong>✓ 交卷成绩：${examState.lastSubmittedResult.correct} / ${examState.lastSubmittedResult.total}（${examState.lastSubmittedResult.accuracy}%）</strong>
                <button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(task.id)}">💡 记一条本题心得</button>
              </div>
              ${examState.lastSubmittedResult.partialNotice ? `<div style="font-size:12.5px;color:var(--ochre);font-weight:600;">ℹ️ ${escapeHtml(examState.lastSubmittedResult.partialNotice)}</div>` : ''}
              ${rTaskWasSkipped ? `<div style="font-size:12px;color:var(--ink-muted);">本篇未作答，未计入成绩与错题（仍可对照答案与句法精析）。</div>` : ''}
              <span style="font-size:12px;color:var(--ink-muted);">左侧已展开完整句法解剖与 ①②③④ 联动。</span>
            </div>
          ` : ''}
          <div class="mini-label">QUESTIONS · 右键或点「✕」可划除干扰项</div>
          ${taskQs.map(q => {
            const val = String(examState.answers[q.key] || '');
            const isFlagged = examState.flags.has(q.key);
            let qControlHtml = '';

            if (q.kind === 'tfng' || q.kind === 'ynng') {
              const choices = q.kind === 'ynng' ? ['YES', 'NO', 'NOT GIVEN'] : ['TRUE', 'FALSE', 'NOT GIVEN'];
              qControlHtml = `
                <div class="exam-radio-list">
                  ${choices.map(ch => {
                    const sel = val.toUpperCase() === ch;
                    const sKey = `${q.key}|${ch}`;
                    const struck = examState.struckOptions.has(sKey);
                    let revCls = '';
                    if (isReview) {
                      if (ch === String(q.answer || '').trim().toUpperCase()) revCls = 'is-review-ok';
                      else if (sel) revCls = 'is-review-bad';
                    }
                    return `
                      <label class="exam-radio-row ${sel ? 'is-selected' : ''} ${struck ? 'is-struck' : ''} ${revCls}" data-strike-key="${escapeHtml(sKey)}">
                        <input type="radio" name="eq-${escapeHtml(q.key)}" value="${ch}" ${sel ? 'checked' : ''} ${isReview ? 'disabled' : ''} data-exam-ans="${escapeHtml(q.key)}">
                        <span style="flex:1;min-width:0;">${ch}</span>
                        ${!isReview ? renderExamStrikeBtn(sKey, struck) : ''}
                      </label>
                    `;
                  }).join('')}
                </div>
              `;
            } else if (q.kind === 'mcq' || q.kind === 'matching') {
              qControlHtml = `
                <div class="exam-radio-list">
                  ${(q.options || []).map(opt => {
                    const sel = val.toUpperCase() === String(opt.key).toUpperCase();
                    const sKey = `${q.key}|${opt.key}`;
                    const struck = examState.struckOptions.has(sKey);
                    const isAns = opt.correct === true || String(opt.key).toUpperCase() === String(q.answer || '').trim().toUpperCase();
                    let revCls = '';
                    if (isReview) {
                      if (isAns) revCls = 'is-review-ok';
                      else if (sel) revCls = 'is-review-bad';
                    }
                    return `
                      <label class="exam-radio-row ${sel ? 'is-selected' : ''} ${struck ? 'is-struck' : ''} ${revCls}" data-strike-key="${escapeHtml(sKey)}">
                        <input type="radio" name="eq-${escapeHtml(q.key)}" value="${escapeHtml(opt.key)}" ${sel ? 'checked' : ''} ${isReview ? 'disabled' : ''} data-exam-ans="${escapeHtml(q.key)}">
                        <div style="flex:1;min-width:0;">
                          <strong>${escapeHtml(opt.key)}.</strong> ${escapeHtml(opt.text)}
                          ${(isReview && opt.why) ? `<div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">${formatRich(opt.why)}</div>` : ''}
                        </div>
                        ${!isReview ? renderExamStrikeBtn(sKey, struck) : ''}
                      </label>
                    `;
                  }).join('')}
                </div>
              `;
            } else if (q.kind === 'gap') {
              const over = checkWordLimitExceeded(val, q.wordLimit);
              const isOk = isReview && checkSpellingMatch(val, q.answer).ok;
              const wc = countWords(val);
              qControlHtml = `
                ${q.wordLimit ? `<div class="word-limit-banner">WRITE ${escapeHtml(q.wordLimit.label)}</div>` : ''}
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                  <input type="text" class="exam-gap-input ${over ? 'over-limit' : ''} ${isReview ? (isOk ? 'is-ok' : 'is-bad') : ''}"
                    value="${escapeHtml(val)}" data-exam-gap="${escapeHtml(q.key)}" ${isReview ? 'readonly' : ''}
                    autocomplete="off" spellcheck="false" placeholder="在此输入答案...">
                  ${q.wordLimit ? `<span class="word-limit-status ${over ? 'is-over' : ''}" data-wl-status="${escapeHtml(q.key)}">${over ? `⚠ 超出词数限制（当前 ${wc} 词）` : `${wc} / ${q.wordLimit.maxWords} 词`}</span>` : ''}
                </div>
                ${isReview ? `<div style="font-size:12.5px;"><strong>标准答案：</strong><span class="good-chip">${escapeHtml(q.answer)}</span></div>` : ''}
              `;
            } else {
              // Translation-only note scratchpad (R-002..R-005)
              qControlHtml = `
                <div class="mini-label">长难句顺句翻译草稿纸（先写出你的主干理解与中文译文，再切考官精析对照）</div>
                <textarea class="prep-scratchpad" data-exam-gap="${escapeHtml(q.key)}" placeholder="在这里写下你的主干提炼或顺句翻译...">${escapeHtml(val)}</textarea>
              `;
            }

            return `
              <div class="exam-q-block ${examState.activeQKey === q.key ? 'is-current' : ''}" id="eq-block-${escapeHtml(q.key)}" data-q-key="${escapeHtml(q.key)}">
                <div class="exam-q-head">
                  <span class="exam-q-num">Q${q.num} · ${escapeHtml(q.label)}</span>
                  <button type="button" class="exam-flag-btn ${isFlagged ? 'is-flagged' : ''}" data-exam-flag="${escapeHtml(q.key)}">${isFlagged ? '🚩 已标记复查' : '⚑ 标记复查'}</button>
                </div>
                <div class="exam-q-text" style="font-weight:600;line-height:1.68;">${escapeHtml(q.questionText)}</div>
                ${qControlHtml}
              </div>
            `;
          }).join('')}
        </div>
      `;

      bodyHtml = `
        <div class="exam-split" id="exam-split" style="--split-left:${examState.splitPct}%">
          ${leftPaneHtml}
          <div class="exam-divider" id="exam-split-divider" title="左右拖动调整分栏比例"></div>
          ${rightPaneHtml}
        </div>
      `;

      bottomNavHtml = `
        <div class="exam-bottom-nav">
          <div class="exam-nav-pills">
            ${allQs.map(q => {
              const ans = String(examState.answers[q.key] || '').trim();
              const flg = examState.flags.has(q.key);
              const qWasGraded = !rGradedIdSet || rGradedIdSet.has(q.noteId);
              let cls = '';
              if (isReview && q.kind !== 'translation' && qWasGraded) {
                const ok = q.kind === 'gap'
                  ? checkSpellingMatch(ans, q.answer).ok
                  : ans.toUpperCase() === String(q.answer || '').trim().toUpperCase();
                cls = ok ? 'is-review-ok' : 'is-review-bad';
              } else {
                if (ans) cls += ' is-answered';
                if (examState.activeQKey === q.key) cls += ' is-current';
              }
              if (flg) cls += ' is-flagged';
              return `<button type="button" class="exam-nav-num ${cls}" data-nav-q="${escapeHtml(q.key)}" data-nav-tidx="${q.taskIdx}">${q.num}</button>`;
            }).join('')}
          </div>
          <div class="exam-nav-actions">
            ${examState.tasks.length > 1 ? `
              <button type="button" class="btn btn-sm" id="exam-prev-task" ${examState.taskIdx === 0 ? 'disabled' : ''}>← 上一篇</button>
              <button type="button" class="btn btn-sm" id="exam-next-task" ${examState.taskIdx >= examState.tasks.length - 1 ? 'disabled' : ''}>下一篇 →</button>
            ` : ''}
            ${!isReview
              ? `<button type="button" class="btn btn-primary btn-sm" id="exam-submit-btn">✓ 交卷评分并查看精析</button>`
              : `<button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(task.id)}">💡 记一条本题心得</button><button type="button" class="btn btn-primary btn-sm" id="exam-retake-btn">重新作答</button>`}
          </div>
        </div>
      `;
    } else if (mod === 'writing') {
      const draft = String(examState.answers[task.id] || '');
      const wc = countWords(draft);
      const targetWc = task.minWords || task.wordTarget || (task.isCustom ? examState.customWritingTarget : 0);
      const isReview = examState.mode === 'review';
      const noteMem = (data.noteMemory && data.noteMemory[task.id]) || {};
      const prevAttemptText = examState.prevWritingText || '';
      const modelVer = (task.writingVersions && task.writingVersions[0]) ? task.writingVersions[0].text : '';
      const writingRefHtml = renderExaminerFeedbackCard(task.id, data, false, 'writing');

      const leftPaneHtml = `
        <div class="exam-pane">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <span class="mini-label" style="margin:0;">${escapeHtml(task.source || 'WRITING TASK')} · ${escapeHtml(task.id)}</span>
            <div class="speed-group" title="切换官方计时预设">
              <button type="button" class="speed-btn" data-w-timer="20">20m T1</button>
              <button type="button" class="speed-btn" data-w-timer="40">40m T2</button>
              <button type="button" class="speed-btn" data-w-timer="3">3m 单句</button>
            </div>
          </div>
          <strong style="font-size:16px;">${escapeHtml(task.title)}</strong>
          ${writingRefHtml}
          ${task.isCustom ? `
            <div class="form-group">
              <label>自由粘贴自定义 Task 1 / Task 2 题目（支持中英文）</label>
              <textarea class="form-control" id="exam-custom-w-prompt" style="min-height:130px;" placeholder="粘贴你的雅思大作文或小作文题干...">${escapeHtml(examState.customWritingPrompt)}</textarea>
            </div>
            <div style="display:flex;gap:8px;align-items:center;font-size:12.5px;">
              <span>目标字数：</span>
              <button type="button" class="goal-chip ${examState.customWritingTarget === 150 ? 'active' : ''}" data-w-custom-tgt="150">150 词 (Task 1)</button>
              <button type="button" class="goal-chip ${examState.customWritingTarget === 250 ? 'active' : ''}" data-w-custom-tgt="250">250 词 (Task 2)</button>
            </div>
          ` : `
            <div class="exam-writing-prompt">${escapeHtml(task.prompt || '')}</div>
          `}
          ${(isReview && task.writingVersions && task.writingVersions.length) ? `
            <div class="band8-box">
              <div class="band8-kicker">BAND 8.0+ 学术书面范式</div>
              ${task.writingVersions.map(v => `
                <div class="ver-entry">
                  ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
                  <div class="en-hero">${escapeHtml(v.text)}</div>
                  ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;

      const rightPaneHtml = `
        <div class="exam-pane">
          <div class="writing-meta-bar">
            <span class="wc-pill ${targetWc && wc >= targetWc ? 'is-met' : ''}" id="exam-writing-wc">Words: ${wc}${targetWc ? ` / ${targetWc}` : ''}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="mode-pill ${examState.writingSpellcheck ? 'active' : ''}" id="exam-w-spellcheck">拼写检查：${examState.writingSpellcheck ? '开' : '关（考场默认）'}</button>
              <button type="button" class="btn btn-sm" id="exam-w-copy-prompt">📋 复制作文 + 雅思考官批改 Prompt</button>
              <button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(task.id)}" data-sf-mod="writing">📥 导入考官评语</button>
            </div>
          </div>
          <textarea class="exam-writing-editor" id="exam-writing-editor" spellcheck="${examState.writingSpellcheck ? 'true' : 'false'}"
            placeholder="Start typing your IELTS response here... (草稿实时自动保存，切走不丢失)">${escapeHtml(draft)}</textarea>
          ${isReview ? `
            <div class="diff-box is-ok">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <strong style="font-size:13.5px;">✓ 已保存最新作答（${wc} words${noteMem.bestScore ? ` · 最高 ${noteMem.bestScore} words` : ''} · 仅保留最近 1 次精简记录）</strong>
                <button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(task.id)}">💡 记一条本题心得</button>
              </div>
              <div style="font-size:12.5px;color:var(--ink-muted);">点击上方「📋 复制作文 + 雅思考官批改 Prompt」发给 AI 批改，再将返回的 JSON 或纯文本评语一键粘贴导入！</div>
              ${prevAttemptText ? `
                <div style="padding-top:8px;border-top:1px dashed var(--line);">
                  <div class="mini-label">较上次作答修改对照（绿=新增，红划=删除）</div>
                  <div style="font-family:var(--font-en);font-size:13.5px;line-height:1.7;">${buildSentenceDiffHtml(prevAttemptText, draft)}</div>
                </div>
              ` : (modelVer ? `
                <div style="padding-top:8px;border-top:1px dashed var(--line);">
                  <div class="mini-label">与 Band 8.0+ 范式词汇差异参考</div>
                  <div style="font-family:var(--font-en);font-size:13.5px;line-height:1.7;">${buildSentenceDiffHtml(draft, modelVer)}</div>
                </div>
              ` : '')}
            </div>
          ` : ''}
        </div>
      `;

      bodyHtml = `
        <div class="exam-split" id="exam-split" style="--split-left:${examState.splitPct}%">
          ${leftPaneHtml}
          <div class="exam-divider" id="exam-split-divider" title="左右拖动调整分栏比例"></div>
          ${rightPaneHtml}
        </div>
      `;

      bottomNavHtml = `
        <div class="exam-bottom-nav">
          <div class="exam-nav-pills">
            ${examState.tasks.map((t, i) => {
              const isSub = examState.submittedTaskIds instanceof Set && examState.submittedTaskIds.has(t.id);
              const cls = i === examState.taskIdx ? 'is-current' : (isSub ? 'is-review-ok' : (examState.answers[t.id] ? 'is-answered' : ''));
              return `<button type="button" class="exam-nav-num ${cls}" data-w-nav-tidx="${i}">${isSub ? '✓ ' : ''}${escapeHtml(t.taskType || t.id)}</button>`;
            }).join('')}
          </div>
          <div class="exam-nav-actions">
            ${isReview ? `<button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(task.id)}">💡 记一条本题心得</button>` : ''}
            <button type="button" class="btn btn-sm" id="exam-w-copy-prompt-2">📋 复制考官批改 Prompt</button>
            <button type="button" class="btn btn-primary btn-sm" id="exam-submit-btn">✓ 提交并保存最新作答</button>
          </div>
        </div>
      `;
    } else if (mod === 'listening') {
      const allQs = getListeningExamQuestions(examState.tasks);
      const lc = task.listeningCard || {};
      const isReview = examState.mode === 'review';
      const limitObj = parseWordLimit(`${lc.wordLimit || ''} ${lc.audioHint || ''} ${task.prompt || ''}`) || {
        maxWords: 2, allowNumber: true, label: 'WRITE ONE WORD AND/OR A NUMBER'
      };
      let blankGlobalNum = 1;
      // Offset starting number if multiple tasks
      for (let ti = 0; ti < examState.taskIdx; ti++) {
        const pt = examState.tasks[ti].listeningCard || {};
        (pt.dictationItems || []).forEach(di => { blankGlobalNum += (di.blanks || []).length; });
        blankGlobalNum += (pt.mcqItems || []).length;
      }

      const dictationHtml = (lc.dictationItems || []).map((item, dIdx) => {
        let blankCursor = 0;
        const parts = escapeHtml(item.sentence).split('___');
        const renderedLine = parts.map((chunk, pIdx) => {
          if (pIdx >= parts.length - 1) return chunk;
          const qKey = `${task.id}::d${dIdx}::b${blankCursor}`;
          const numNow = blankGlobalNum++;
          const ans = (item.blanks && item.blanks[blankCursor]) || '';
          const val = String(examState.answers[qKey] || '');
          const over = checkWordLimitExceeded(val, limitObj);
          const isOk = isReview && checkSpellingMatch(val, ans).ok;
          blankCursor++;
          return chunk + `<span class="cd-inline-num">${numNow}</span><input type="text" class="dict-input ${over ? 'is-wrong' : ''} ${isReview ? (isOk ? 'is-correct' : 'is-wrong') : ''}" data-listen-blank="${escapeHtml(qKey)}" value="${escapeHtml(val)}" ${isReview ? 'readonly' : ''} autocomplete="off" spellcheck="false" placeholder="Q${numNow}">`;
        }).join('');
        const fullSpoken = interpolateListeningSentence(item.sentence, item.blanks);
        return `
          <div class="dict-item">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div class="dict-sentence">${renderedLine}</div>
              ${supportsTTS ? `<button type="button" class="tts-btn" data-listen-tts="${escapeHtml(fullSpoken)}" title="自动补全空格并朗读完整自然英语句子">🔊 朗读本句</button>` : ''}
            </div>
            ${isReview ? `
              <div class="dict-answer-hint visible">
                <div><strong>标准答案：</strong>${(item.blanks || []).map(b => `<span class="good-chip">${escapeHtml(b)}</span>`).join(' ')}</div>
                ${item.phoneticTip ? `<div style="margin-top:4px;"><strong>连读 / 听辨要点：</strong>${formatRich(item.phoneticTip)}</div>` : ''}
                ${item.trap ? `<div style="margin-top:3px;color:var(--ink-faint);font-size:12px;"><strong>易错陷阱：</strong>${formatRich(item.trap)}</div>` : ''}
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

      const mcqHtml = (lc.mcqItems && lc.mcqItems.length) ? `
        <div style="display:flex;flex-direction:column;gap:12px;margin-top:8px;">
          <div class="mini-label">MULTIPLE CHOICE · 右键点击或点选项右侧「✕」可划除干扰项</div>
          ${lc.mcqItems.map((mq, mIdx) => {
            const qKey = `${task.id}::m${mIdx}`;
            const numNow = blankGlobalNum++;
            const val = String(examState.answers[qKey] || '');
            return `
              <div class="exam-q-block" id="eq-block-${escapeHtml(qKey)}">
                <div class="exam-q-head"><span class="exam-q-num">Q${numNow}</span></div>
                <div class="exam-q-text" style="font-weight:600;">${escapeHtml(mq.question)}</div>
                <div class="exam-radio-list">
                  ${(mq.options || []).map(opt => {
                    const sel = val.toUpperCase() === String(opt.key).toUpperCase();
                    const sKey = `${qKey}|${opt.key}`;
                    const struck = examState.struckOptions.has(sKey);
                    const isAns = opt.correct === true || String(opt.key).toUpperCase() === String(mq.answer || '').trim().toUpperCase();
                    let revCls = '';
                    if (isReview) {
                      if (isAns) revCls = 'is-review-ok';
                      else if (sel) revCls = 'is-review-bad';
                    }
                    return `
                      <label class="exam-radio-row ${sel ? 'is-selected' : ''} ${struck ? 'is-struck' : ''} ${revCls}" data-strike-key="${escapeHtml(sKey)}">
                        <input type="radio" name="lmq-${escapeHtml(qKey)}" value="${escapeHtml(opt.key)}" ${sel ? 'checked' : ''} ${isReview ? 'disabled' : ''} data-exam-ans="${escapeHtml(qKey)}">
                        <div style="flex:1;min-width:0;">
                          <strong>${escapeHtml(opt.key)}.</strong> ${escapeHtml(opt.text)}
                          ${(isReview && opt.why) ? `<div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">${formatRich(opt.why)}</div>` : ''}
                        </div>
                        ${!isReview ? renderExamStrikeBtn(sKey, struck) : ''}
                      </label>
                    `;
                  }).join('')}
                </div>
                ${(isReview && mq.tip) ? `<div style="font-size:12px;color:var(--ink-muted);">📌 ${formatRich(mq.tip)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      ` : '';

      const lGradedIdSet = (examState.lastSubmittedResult && Array.isArray(examState.lastSubmittedResult.gradedTaskIds))
        ? new Set(examState.lastSubmittedResult.gradedTaskIds)
        : null;
      const lTaskWasSkipped = Boolean(isReview && lGradedIdSet && !lGradedIdSet.has(task.id));

      const reviewBanner = (isReview && examState.lastSubmittedResult) ? `
        <div class="diff-box ${examState.lastSubmittedResult.accuracy >= 80 ? 'is-ok' : 'is-bad'}">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <strong>听力核对成绩：${examState.lastSubmittedResult.correct} / ${examState.lastSubmittedResult.total}（${examState.lastSubmittedResult.accuracy}%）</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(task.id)}">💡 记一条本题心得</button>
              ${(examState.lastSubmittedResult.typos && examState.lastSubmittedResult.typos.length) ? `
                <button type="button" class="btn btn-primary btn-sm" id="exam-listen-drill-wrong">🔁 重拼本场 ${examState.lastSubmittedResult.typos.length} 个错词 →</button>
              ` : ''}
            </div>
          </div>
          ${examState.lastSubmittedResult.partialNotice ? `<div style="font-size:12.5px;color:var(--ochre);font-weight:600;">ℹ️ ${escapeHtml(examState.lastSubmittedResult.partialNotice)}</div>` : ''}
          ${lTaskWasSkipped ? `<div style="font-size:12px;color:var(--ink-muted);">本篇未作答，未计入本次成绩、错词本与 SRS 统计。</div>` : ''}
          ${(examState.lastSubmittedResult.typos && examState.lastSubmittedResult.typos.length) ? `
            <div style="font-size:12.5px;display:flex;flex-direction:column;gap:4px;">
              ${examState.lastSubmittedResult.typos.map(tp => `<div>错词对照：${buildCharDiffHtml(tp.got === '(未填)' ? '' : tp.got, tp.expected)} → <span class="good-chip">${escapeHtml(tp.expected)}</span></div>`).join('')}
            </div>
          ` : ''}
        </div>
      ` : '';

      // Extensions hidden in Exam Mode to prevent answer spoiler leak (Bug 4 Fix!)
      const extRevealHtml = (isReview && task.extensions && task.extensions.length) ? `
        <div style="padding-top:10px;border-top:1px solid var(--line);">
          <div class="mini-label">本节延伸词族（交卷后解锁）</div>
          <div class="ext-strip">
            ${task.extensions.map(e => `<div class="ext-item ${e.muted ? 'ext-muted' : ''}"><span class="ext-key">${escapeHtml(e.key)}</span><span>${formatRich(e.val)}</span></div>`).join('')}
          </div>
        </div>
      ` : '';

      bodyHtml = `
        <div class="trainer-shell">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <div class="mini-label" style="margin-bottom:2px;">${escapeHtml(lc.section || task.source || 'IELTS LISTENING')}</div>
              <strong style="font-size:16px;">${escapeHtml(task.title)}</strong>
              ${lc.audioHint ? `<div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">${escapeHtml(lc.audioHint)}</div>` : ''}
            </div>
            <div class="word-limit-banner">${escapeHtml(limitObj.label)}</div>
          </div>
          ${reviewBanner}
          <div class="dictation-box">${dictationHtml}</div>
          ${mcqHtml}
          ${extRevealHtml}
        </div>
      `;

      bottomNavHtml = `
        <div class="exam-bottom-nav">
          <div class="exam-nav-pills">
            ${allQs.map(q => {
              const ans = String(examState.answers[q.key] || '').trim();
              const qWasGraded = !lGradedIdSet || lGradedIdSet.has(q.noteId);
              let cls = ans ? 'is-answered' : '';
              if (isReview && qWasGraded) {
                const ok = q.kind === 'blank' ? checkSpellingMatch(ans, q.answer).ok : ans.toUpperCase() === String(q.answer || '').trim().toUpperCase();
                cls = ok ? 'is-review-ok' : 'is-review-bad';
              }
              return `<button type="button" class="exam-nav-num ${cls}" data-nav-q="${escapeHtml(q.key)}" data-nav-tidx="${q.taskIdx}">${q.num}</button>`;
            }).join('')}
          </div>
          <div class="exam-nav-actions">
            ${examState.tasks.length > 1 ? `
              <button type="button" class="btn btn-sm" id="exam-prev-task" ${examState.taskIdx === 0 ? 'disabled' : ''}>← 上一节</button>
              <button type="button" class="btn btn-sm" id="exam-next-task" ${examState.taskIdx >= examState.tasks.length - 1 ? 'disabled' : ''}>下一节 →</button>
            ` : ''}
            ${!isReview
              ? `<button type="button" class="btn btn-primary btn-sm" id="exam-submit-btn">✓ 交卷判分</button>`
              : `<button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(task.id)}">💡 记一条本题心得</button><button type="button" class="btn btn-primary btn-sm" id="exam-retake-btn">清空重测</button>`}
          </div>
        </div>
      `;
    } else if (mod === 'speaking') {
      const sp = trainerState.speaking;
      const card = task;
      const questions = parseSpeakingQuestions(card);
      if (sp.qIdx >= questions.length) sp.qIdx = 0;
      const slotKey = getSpeakingAudioSlotKey(card, sp.qIdx);
      const isReview = examState.mode === 'review';
      const localDiag = (sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || null;
      const refHintHtml = isReview ? renderSpeakingRefHintCard(card.id, data, false) : '';
      const stageBarHtml = examState.tasks.length > 1 ? `
        <div class="sp-exam-stage-bar" id="exam-sp-stage-bar">
          ${examState.tasks.map((t, i) => {
            const tp = detectSpeakingPart(t);
            const lbl = tp === 'P1' ? 'Part 1 · 盲听问答' : (tp === 'P2' ? 'Part 2 · 题卡独白' : 'Part 3 · 深度思辨');
            const done = examState.visitedTaskIndices instanceof Set && examState.visitedTaskIndices.has(i) && i !== examState.taskIdx;
            return `<button type="button" class="sp-stage-pill ${i === examState.taskIdx ? 'is-active' : (done ? 'is-done' : '')}" data-sp-nav-tidx="${i}">${done ? '✓ ' : ''}${lbl}</button>`;
          }).join('<span class="sp-stage-arrow">→</span>')}
          <span class="sp-stage-mode-tag">${isReview ? '📋 考后复盘模式' : '🎯 全真考场（隐藏范答/提示）'}</span>
        </div>
      ` : '';

      const leftPromptHtml = renderSpeakingPromptStageHtml(card, sp, {
        ttsBtnId: 'exam-sp-tts', peekBtnId: 'exam-sp-peek', qAttr: 'data-exam-sp-q', prepId: 'exam-sp-prep',
        blindConsoleId: 'exam-sp-blind-console', qTextId: 'exam-sp-question-text',
        forceShowText: isReview, hidePeekBtn: isReview, hideHints: true
      });

      const postExamReviewDrawerHtml = isReview ? `
        ${refHintHtml}
        <details class="review-drawer" open id="exam-sp-review-drawer">
          <summary class="review-summary">
            <span class="review-summary-left"><span class="review-chevron">▸</span><span>考后复盘：Band 8.0+ 范答 · 地道词块 · 发音要点</span></span>
            <span>展开 / 收起</span>
          </summary>
          <div class="review-drawer-body" style="display:flex;flex-direction:column;gap:10px;">
            ${renderSpeakingStudySectionHtml(card, 'all')}
          </div>
        </details>
      ` : '';

      bodyHtml = `
        <div class="trainer-shell">
          ${stageBarHtml}
          <div class="speaking-trainer-grid">
            <div class="sp-col-left">
              ${leftPromptHtml}
              ${postExamReviewDrawerHtml}
            </div>
            <div class="sp-col-right">
              <div class="sp-console">
                ${renderSpeakingTimerBoxHtml(card, sp, { badgeId: 'exam-sp-phase-badge', presetAttr: 'data-sp-preset', isExam: true, examStrict: true, slotKey })}
                ${renderSpeakingRecorderBoxHtml(card, sp, slotKey, {
                  startId: 'exam-rec-start', stopId: 'exam-rec-stop', wavId: 'exam-rec-wav',
                  copyId: 'exam-sp-copy-prompt', transcriptId: 'exam-sp-transcript',
                  checkId: 'exam-sp-run-check', showTools: isReview, showTranscript: isReview,
                  localDiag: isReview ? localDiag : null,
                  emptyHint: isReview ? '' : '每题位独立保存最新录音，开录自动静音读题并同步计时'
                })}
              </div>
              ${isReview ? renderSpeakingSelfRatingBoxHtml(sp, { overallId: 'exam-sp-overall-val', saveBtnId: 'exam-sp-save-run', rateAttr: 'data-sp-rate' }) : ''}
            </div>
          </div>
        </div>
      `;

      const hasNextPart = examState.taskIdx < examState.tasks.length - 1;
      bottomNavHtml = `
        <div class="exam-bottom-nav">
          <div class="exam-nav-pills">
            ${examState.tasks.map((t, i) => `
              <button type="button" class="exam-nav-num ${i === examState.taskIdx ? 'is-current' : ''}" data-sp-nav-tidx="${i}">${detectSpeakingPart(t)} · ${escapeHtml(t.id)}</button>
            `).join('')}
          </div>
          <div class="exam-nav-actions">
            ${!isReview ? (
              hasNextPart
                ? `<button type="button" class="btn btn-primary btn-sm" id="exam-sp-next-part">下一阶段 (${detectSpeakingPart(examState.tasks[examState.taskIdx + 1])}) →</button>`
                : `<button type="button" class="btn btn-primary btn-sm" id="exam-sp-finish-mock">✓ 结束模考 · 进入复盘</button>`
            ) : `
              <button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(card.id)}">💡 记一条本题心得</button>
              <button type="button" class="btn btn-sm" id="exam-sp-copy-prompt-2">📋 复制评审包</button>
              <button type="button" class="btn btn-primary btn-sm" id="exam-sp-save-run-2">✓ 保存本次口语记录</button>
            `}
          </div>
        </div>
      `;
    }

    root.innerHTML = topBarHtml + bodyHtml + bottomNavHtml;
    bindExamShell(root, data);
  }

  function bindExamShell(root, data) {
    const mod = examState.module;
    const task = examState.tasks[examState.taskIdx] || examState.tasks[0];

    // Top bar bindings
    const peekBtn = document.getElementById('exam-btn-pinned-peek');
    const pinnedDrawer = document.getElementById('exam-pinned-drawer');
    const pinnedCloseBtn = document.getElementById('exam-btn-pinned-close');
    const toggleExamPinnedDrawer = nextOpen => {
      examPinnedDrawerOpen = Boolean(nextOpen);
      if (pinnedDrawer) pinnedDrawer.style.display = examPinnedDrawerOpen ? 'flex' : 'none';
      if (peekBtn) peekBtn.classList.toggle('btn-accent-soft', examPinnedDrawerOpen);
    };
    if (peekBtn) peekBtn.addEventListener('click', () => toggleExamPinnedDrawer(!examPinnedDrawerOpen));
    if (pinnedCloseBtn) pinnedCloseBtn.addEventListener('click', () => toggleExamPinnedDrawer(false));

    root.querySelectorAll('[data-exam-quick-tip]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof openQuickNoteModal === 'function') {
          openQuickNoteModal({
            mode: 'tip',
            mod: examState.module,
            source: btn.dataset.examQuickTip || (task && task.id) || ''
          });
        }
      });
    });

    root.querySelectorAll('[data-exam-accent]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof setTtsAccent === 'function') setTtsAccent(btn.dataset.examAccent, true);
        root.querySelectorAll('[data-exam-accent]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
    root.querySelectorAll('[data-set-font]').forEach(btn => {
      btn.addEventListener('click', () => applyFontSize(btn.dataset.setFont, true));
    });
    const themeBtn = document.getElementById('exam-btn-theme');
    if (themeBtn) themeBtn.addEventListener('click', toggleThemeDarkLight);
    const exitBtn = document.getElementById('exam-btn-exit');
    if (exitBtn) exitBtn.addEventListener('click', () => closeExamSession());

    const modeBtn = document.getElementById('exam-btn-mode-toggle');
    if (modeBtn) {
      modeBtn.addEventListener('click', () => {
        examState.mode = examState.mode === 'exam' ? 'review' : 'exam';
        if (examState.mode === 'review') {
          stopExamTimer();
          if (mod === 'speaking') {
            if (trainerState.speaking.timerHandle || trainerState.speaking.isRecording) cleanupSpeakingResources({ keepUsedPhrases: true });
            if (task) preloadSpeakingTopicAudio(getSpeakingAudioSlotKey(task, trainerState.speaking.qIdx));
          }
        } else if (mod !== 'speaking') {
          startExamCountdownTimer();
        } else if (trainerState.speaking.timerHandle || trainerState.speaking.isRecording) {
          cleanupSpeakingResources({ keepUsedPhrases: true });
        }
        renderExamShell(getMergedData());
      });
    }

    const timerPill = document.getElementById('exam-timer-pill');
    if (timerPill) {
      timerPill.addEventListener('click', () => {
        if (examState.timerRunning) { stopExamTimer(); showToast('已暂停考场计时'); }
        else { startExamCountdownTimer(); showToast('已恢复考场计时'); }
      });
      timerPill.addEventListener('contextmenu', e => {
        e.preventDefault();
        examState.timerHidden = !examState.timerHidden;
        updateExamTimerDom();
      });
    }

    const switchSpeakingExamTask = targetIdx => {
      const nextIdx = Math.max(0, Math.min(examState.tasks.length - 1, Number(targetIdx) || 0));
      cleanupSpeakingResources();
      if (typeof stopAllAudio === 'function') stopAllAudio();
      examState.taskIdx = nextIdx;
      if (examState.visitedTaskIndices instanceof Set) examState.visitedTaskIndices.add(nextIdx);
      const nextCard = examState.tasks[nextIdx];
      applySpeakingCardDefaults(nextCard, { isExam: true });
      preloadSpeakingTopicAudio(getSpeakingAudioSlotKey(nextCard, 0));
      renderExamShell(getMergedData());
    };

    const taskSw = document.getElementById('exam-task-switcher');
    if (taskSw) {
      taskSw.addEventListener('change', () => {
        const nextIdx = Number(taskSw.value) || 0;
        if (mod === 'writing') {
          switchWritingExamTask(nextIdx);
          return;
        }
        if (mod === 'speaking') {
          switchSpeakingExamTask(nextIdx);
          return;
        }
        examState.taskIdx = nextIdx;
        if (examState.visitedTaskIndices instanceof Set) examState.visitedTaskIndices.add(nextIdx);
        renderExamShell(getMergedData());
      });
    }

    // Draggable Split Divider (Reading & Writing)
    const divider = document.getElementById('exam-split-divider');
    const splitEl = document.getElementById('exam-split');
    if (divider && splitEl) {
      let dragging = false;
      const onMove = ev => {
        if (!dragging) return;
        const rect = splitEl.getBoundingClientRect();
        const clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
        const pct = Math.min(72, Math.max(28, Math.round(((clientX - rect.left) / Math.max(1, rect.width)) * 100)));
        examState.splitPct = pct;
        splitEl.style.setProperty('--split-left', pct + '%');
      };
      const onUp = () => {
        if (!dragging) return;
        dragging = false;
        divider.classList.remove('is-dragging');
        saveUiMemory({ examSplitPct: examState.splitPct });
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        window.removeEventListener('touchmove', onMove);
        window.removeEventListener('touchend', onUp);
      };
      divider.addEventListener('mousedown', e => {
        e.preventDefault();
        dragging = true;
        divider.classList.add('is-dragging');
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
      divider.addEventListener('touchstart', () => {
        dragging = true;
        divider.classList.add('is-dragging');
        window.addEventListener('touchmove', onMove, { passive: true });
        window.addEventListener('touchend', onUp);
      }, { passive: true });
    }

    // Prev / Next Task buttons
    const prevT = document.getElementById('exam-prev-task');
    const nextT = document.getElementById('exam-next-task');
    if (prevT) prevT.addEventListener('click', () => {
      if (examState.taskIdx > 0) {
        examState.taskIdx--;
        if (examState.visitedTaskIndices instanceof Set) examState.visitedTaskIndices.add(examState.taskIdx);
        renderExamShell(getMergedData());
      }
    });
    if (nextT) nextT.addEventListener('click', () => {
      if (examState.taskIdx < examState.tasks.length - 1) {
        examState.taskIdx++;
        if (examState.visitedTaskIndices instanceof Set) examState.visitedTaskIndices.add(examState.taskIdx);
        renderExamShell(getMergedData());
      }
    });

    // Bottom Question Navigator clicks
    root.querySelectorAll('[data-nav-q]').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetIdx = Number(btn.dataset.navTidx);
        const qKey = btn.dataset.navQ;
        examState.activeQKey = qKey;
        if (targetIdx !== examState.taskIdx) {
          examState.taskIdx = targetIdx;
          if (examState.visitedTaskIndices instanceof Set) examState.visitedTaskIndices.add(targetIdx);
          renderExamShell(getMergedData());
        }
        const blk = document.getElementById('eq-block-' + qKey) || root.querySelector(`[data-listen-blank="${qKey}"]`);
        if (blk) {
          blk.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (blk.focus) blk.focus();
        }
      });
    });

    // Desktop right-click + mobile/touch button Distractor Strikethrough (Reading & Listening MCQ/TFNG)
    const toggleStrikeForRow = (row, k) => {
      if (!row || !k) return;
      if (examState.struckOptions.has(k)) examState.struckOptions.delete(k);
      else examState.struckOptions.add(k);
      const isStruck = examState.struckOptions.has(k);
      row.classList.toggle('is-struck', isStruck);
      const sBtn = row.querySelector('[data-strike-btn]');
      if (sBtn) {
        sBtn.textContent = isStruck ? '↺' : '✕';
        sBtn.title = isStruck ? '恢复该选项' : '划除干扰项（触屏可用）';
        sBtn.setAttribute('aria-label', isStruck ? '恢复该选项' : '划除干扰项');
        sBtn.style.background = isStruck ? 'var(--clay-bg)' : 'transparent';
        sBtn.style.color = isStruck ? 'var(--clay)' : 'var(--ink-faint)';
      }
    };
    root.querySelectorAll('[data-strike-key]').forEach(row => {
      row.addEventListener('contextmenu', e => {
        e.preventDefault();
        toggleStrikeForRow(row, row.dataset.strikeKey);
      });
    });
    root.querySelectorAll('[data-strike-btn]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const row = btn.closest('[data-strike-key]');
        toggleStrikeForRow(row, btn.dataset.strikeBtn);
      });
    });

    // Radio answers
    root.querySelectorAll('[data-exam-ans]').forEach(inp => {
      inp.addEventListener('change', () => {
        const qKey = inp.dataset.examAns;
        examState.answers[qKey] = inp.value;
        examState.activeQKey = qKey;
        // Update styling & bottom nav pill without full teardown
        const blk = inp.closest('.exam-q-block');
        if (blk) {
          blk.querySelectorAll('.exam-radio-row').forEach(r => r.classList.remove('is-selected'));
          const row = inp.closest('.exam-radio-row');
          if (row) row.classList.add('is-selected');
        }
        const navPill = root.querySelector(`[data-nav-q="${qKey}"]`);
        if (navPill) navPill.classList.add('is-answered');
      });
    });

    // Flag buttons
    root.querySelectorAll('[data-exam-flag]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qKey = btn.dataset.examFlag;
        if (examState.flags.has(qKey)) examState.flags.delete(qKey);
        else examState.flags.add(qKey);
        const flagged = examState.flags.has(qKey);
        btn.classList.toggle('is-flagged', flagged);
        btn.textContent = flagged ? '🚩 已标记复查' : '⚑ 标记复查';
        const navPill = root.querySelector(`[data-nav-q="${qKey}"]`);
        if (navPill) navPill.classList.toggle('is-flagged', flagged);
      });
    });

    // Module-specific bindings
    if (mod === 'reading') {
      const passageEl = document.getElementById('exam-passage-body');
      if (passageEl) {
        passageEl.addEventListener('mouseup', () => {
          const selInfo = getSelectionCharOffsets(passageEl);
          const pop = document.getElementById('hl-popover');
          if (!selInfo || !pop) { hideHighlightPopover(); return; }
          pendingHlSelection = { noteId: passageEl.dataset.noteId, ...selInfo };
          pop.style.display = 'flex';
          pop.style.top = Math.max(8, selInfo.rect.top - 42) + 'px';
          pop.style.left = Math.min(window.innerWidth - 220, Math.max(8, selInfo.rect.left)) + 'px';
        });
      }
      const resolveHlIndex = (hls, el) => {
        if (!Array.isArray(hls) || !el) return -1;
        const hlId = el.dataset.hlId || '';
        if (hlId) {
          const byId = hls.findIndex(h => h && h.id === hlId);
          if (byId >= 0) return byId;
        }
        const origIdx = Number(el.dataset.hlIdx !== undefined ? el.dataset.hlIdx : el.dataset.delHl);
        const st = el.dataset.hlStart !== undefined ? Number(el.dataset.hlStart) : NaN;
        const en = el.dataset.hlEnd !== undefined ? Number(el.dataset.hlEnd) : NaN;
        if (!isNaN(origIdx) && origIdx >= 0 && hls[origIdx]) {
          if (isNaN(st) || isNaN(en) || (hls[origIdx].start === st && hls[origIdx].end === en)) {
            return origIdx;
          }
        }
        if (!isNaN(st) && !isNaN(en)) {
          const bySpan = hls.findIndex(h => h && h.start === st && h.end === en);
          if (bySpan >= 0) return bySpan;
        }
        return (!isNaN(origIdx) && origIdx >= 0 && hls[origIdx]) ? origIdx : -1;
      };
      const onHlElementClick = el => {
        const curMem = (getMergedData().noteMemory && getMergedData().noteMemory[task.id]) || {};
        const hls = Array.isArray(curMem.highlights) ? [...curMem.highlights] : [];
        const idx = resolveHlIndex(hls, el);
        if (idx < 0 || !hls[idx]) return;
        const edited = window.prompt('编辑该高亮批注（留空保留纯高亮；输入 DELETE 移除高亮）：', hls[idx].note || '');
        if (edited === null) return;
        if (edited.trim().toUpperCase() === 'DELETE') {
          hls.splice(idx, 1);
          showToast('已移除该处高亮');
        } else {
          hls[idx] = { ...hls[idx], note: edited.trim() };
          showToast('已更新批注');
        }
        const now = getNowIso();
        updateNoteMemory(task.id, { highlights: hls, highlightsUpdatedAt: now, updatedAt: now });
        renderExamShell(getMergedData());
      };
      root.querySelectorAll('.hl-mark[data-hl-idx], .hl-note-dot[data-hl-idx]').forEach(mk => {
        mk.addEventListener('click', e => {
          e.stopPropagation();
          onHlElementClick(mk);
        });
      });
      root.querySelectorAll('[data-del-hl]').forEach(btn => {
        btn.addEventListener('click', () => {
          const curMem = (getMergedData().noteMemory && getMergedData().noteMemory[task.id]) || {};
          const hls = Array.isArray(curMem.highlights) ? [...curMem.highlights] : [];
          const idx = resolveHlIndex(hls, btn);
          if (idx < 0) return;
          hls.splice(idx, 1);
          const now = getNowIso();
          updateNoteMemory(task.id, { highlights: hls, highlightsUpdatedAt: now, updatedAt: now });
          renderExamShell(getMergedData());
          showToast('已移除该处高亮');
        });
      });
      const clearHlBtn = document.getElementById('exam-clear-hls');
      if (clearHlBtn) {
        clearHlBtn.addEventListener('click', () => {
          const now = getNowIso();
          updateNoteMemory(task.id, { highlights: [], highlightsUpdatedAt: now, updatedAt: now });
          renderExamShell(getMergedData());
          showToast('已清空本题所有高亮');
        });
      }

      const allQs = getReadingExamQuestions(examState.tasks);
      const qMap = new Map(allQs.map(q => [q.key, q]));
      root.querySelectorAll('[data-exam-gap]').forEach(inp => {
        inp.addEventListener('input', () => {
          const qKey = inp.dataset.examGap;
          examState.answers[qKey] = inp.value;
          const q = qMap.get(qKey);
          if (q && q.wordLimit) {
            const over = checkWordLimitExceeded(inp.value, q.wordLimit);
            const wc = countWords(inp.value);
            inp.classList.toggle('over-limit', over);
            const stEl = root.querySelector(`[data-wl-status="${qKey}"]`);
            if (stEl) {
              stEl.classList.toggle('is-over', over);
              stEl.textContent = over ? `⚠ 超出词数限制（当前 ${wc} 词）` : `${wc} / ${q.wordLimit.maxWords} 词`;
            }
          }
          const navPill = root.querySelector(`[data-nav-q="${qKey}"]`);
          if (navPill) navPill.classList.toggle('is-answered', Boolean(inp.value.trim()));
        });
      });

      if (examState.mode === 'review') bindReadingAnatomyInteractions(root);
      const subBtn = document.getElementById('exam-submit-btn');
      if (subBtn) subBtn.addEventListener('click', () => submitReadingExam(getMergedData()));
      const retakeBtn = document.getElementById('exam-retake-btn');
      if (retakeBtn) retakeBtn.addEventListener('click', () => {
        examState.answers = {};
        examState.mode = 'exam';
        examState.replayMeta = null;
        examState.lastSubmittedResult = null;
        examState.submittedTaskIds = new Set();
        examState.visitedTaskIndices = new Set([examState.taskIdx]);
        examState.startedAt = Date.now();
        examState.timerSeconds = examState.timerTotal;
        startExamCountdownTimer();
        renderExamShell(getMergedData());
      });
    } else if (mod === 'writing') {
      const editor = document.getElementById('exam-writing-editor');
      const targetWc = task.minWords || task.wordTarget || (task.isCustom ? examState.customWritingTarget : 0);
      if (editor) {
        editor.addEventListener('input', () => {
          examState.answers[task.id] = editor.value;
          if (!(examState.writingEditedTaskIds instanceof Set)) examState.writingEditedTaskIds = new Set();
          if (editor.value.trim()) examState.writingEditedTaskIds.add(task.id);
          else examState.writingEditedTaskIds.delete(task.id);
          setActiveDraft(task.id, editor.value);
          const wc = countWords(editor.value);
          const wcEl = document.getElementById('exam-writing-wc');
          if (wcEl) {
            wcEl.textContent = `Words: ${wc}${targetWc ? ` / ${targetWc}` : ''}`;
            wcEl.classList.toggle('is-met', Boolean(targetWc && wc >= targetWc));
          }
        });
        editor.addEventListener('blur', () => {
          if (typeof flushActiveDrafts === 'function') flushActiveDrafts();
        });
      }
      const customInp = document.getElementById('exam-custom-w-prompt');
      if (customInp) {
        customInp.addEventListener('input', () => { examState.customWritingPrompt = customInp.value; });
      }
      root.querySelectorAll('[data-w-custom-tgt]').forEach(btn => {
        btn.addEventListener('click', () => {
          examState.customWritingTarget = Number(btn.dataset.wCustomTgt) || 250;
          renderExamShell(getMergedData());
        });
      });
      root.querySelectorAll('[data-w-timer]').forEach(btn => {
        btn.addEventListener('click', () => {
          const m = Number(btn.dataset.wTimer) || 40;
          examState.timerTotal = m * 60;
          examState.timerSeconds = m * 60;
          if (!examState.taskTimers) examState.taskTimers = {};
          examState.taskTimers[task.id] = { remaining: m * 60, total: m * 60 };
          startExamCountdownTimer();
          updateExamTimerDom();
          showToast(`已切换计时为 ${m} 分钟`);
        });
      });
      const spellBtn = document.getElementById('exam-w-spellcheck');
      if (spellBtn) {
        spellBtn.addEventListener('click', () => {
          examState.writingSpellcheck = !examState.writingSpellcheck;
          if (editor) editor.spellcheck = examState.writingSpellcheck;
          spellBtn.classList.toggle('active', examState.writingSpellcheck);
          spellBtn.textContent = `拼写检查：${examState.writingSpellcheck ? '开' : '关（考场默认）'}`;
        });
      }
      const copyPromptHandler = () => {
        const text = String(examState.answers[task.id] || '');
        const p = buildWritingGradingPrompt(
          task.isCustom ? { ...task, prompt: examState.customWritingPrompt } : task,
          text
        );
        copyTextToClipboard(p, '已复制作文 + 雅思考官批改 Prompt！可直接发给 AI 并粘贴返回的 JSON / 评语导入');
      };
      const cp1 = document.getElementById('exam-w-copy-prompt');
      const cp2 = document.getElementById('exam-w-copy-prompt-2');
      if (cp1) cp1.addEventListener('click', copyPromptHandler);
      if (cp2) cp2.addEventListener('click', copyPromptHandler);

      root.querySelectorAll('[data-open-sf-modal]').forEach(btn => {
        btn.addEventListener('click', () => openSpeakingFeedbackModal(btn.dataset.openSfModal, btn.dataset.sfMod || 'writing'));
      });

      root.querySelectorAll('[data-w-nav-tidx]').forEach(btn => {
        btn.addEventListener('click', () => {
          switchWritingExamTask(Number(btn.dataset.wNavTidx) || 0);
        });
      });
      const subBtn = document.getElementById('exam-submit-btn');
      if (subBtn) subBtn.addEventListener('click', () => submitWritingExam(getMergedData()));
    } else if (mod === 'listening') {
      const lc = task.listeningCard || {};
      const listenLimit = parseWordLimit(`${lc.wordLimit || ''} ${lc.audioHint || ''} ${task.prompt || ''}`) || {
        maxWords: 2, allowNumber: true, label: 'WRITE ONE WORD AND/OR A NUMBER'
      };
      const blanks = Array.from(root.querySelectorAll('[data-listen-blank]'));
      blanks.forEach((inp, idx) => {
        inp.addEventListener('input', () => {
          const qKey = inp.dataset.listenBlank;
          examState.answers[qKey] = inp.value;
          const over = checkWordLimitExceeded(inp.value, listenLimit);
          inp.classList.toggle('is-wrong', over);
          const navPill = root.querySelector(`[data-nav-q="${qKey}"]`);
          if (navPill) navPill.classList.toggle('is-answered', Boolean(inp.value.trim()));
        });
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (blanks[idx + 1]) blanks[idx + 1].focus();
            else if (examState.mode === 'exam') submitListeningExam(getMergedData());
          } else if (e.key === 'Tab' && !e.shiftKey && blanks[idx + 1]) {
            e.preventDefault();
            blanks[idx + 1].focus();
          }
        });
      });
      root.querySelectorAll('[data-listen-tts]').forEach(btn => {
        btn.addEventListener('click', () => {
          const rate = persistentAudioState.speed || 1.0;
          // Single-sentence TTS: never pass full-passage noteId so a full-section MP3 won't hijack single-sentence playback
          if (typeof speakText === 'function') speakText(btn.dataset.listenTts, { rate });
          else speakEnglish(btn.dataset.listenTts, rate);
        });
      });
      const drillWrong = document.getElementById('exam-listen-drill-wrong');
      if (drillWrong && examState.lastSubmittedResult) {
        drillWrong.addEventListener('click', () => launchListeningWrongWordsDrill(examState.lastSubmittedResult.typos));
      }
      const subBtn = document.getElementById('exam-submit-btn');
      if (subBtn) subBtn.addEventListener('click', () => submitListeningExam(getMergedData()));
      const retakeBtn = document.getElementById('exam-retake-btn');
      if (retakeBtn) retakeBtn.addEventListener('click', () => {
        examState.answers = {};
        examState.mode = 'exam';
        examState.lastSubmittedResult = null;
        examState.submittedTaskIds = new Set();
        examState.visitedTaskIndices = new Set([examState.taskIdx]);
        examState.startedAt = Date.now();
        examState.timerSeconds = examState.timerTotal;
        startExamCountdownTimer();
        renderExamShell(getMergedData());
      });
    } else if (mod === 'speaking') {
      const sp = trainerState.speaking;
      const card = task;
      const part = detectSpeakingPart(card);
      const questions = parseSpeakingQuestions(card);
      const activeQ = questions[sp.qIdx] || card.prompt || card.title;
      const slotKey = getSpeakingAudioSlotKey(card, sp.qIdx);

      const b = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
      b('exam-sp-tts', () => (typeof speakText === 'function' ? speakText(activeQ, { rate: 1.0 }) : speakEnglish(activeQ, 1.0)));
      if (typeof bindTrainerSpeakBtns === 'function') bindTrainerSpeakBtns(root);
      b('exam-sp-peek', () => { sp.qTextRevealed = !sp.qTextRevealed; renderExamShell(getMergedData()); });
      root.querySelectorAll('[data-exam-sp-q]').forEach(btn => btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.examSpQ) || 0;
        if (qi === sp.qIdx) return;
        cleanupSpeakingResources({ keepUsedPhrases: true });
        if (typeof stopAllAudio === 'function') stopAllAudio();
        sp.qIdx = qi;
        applySpeakingCardDefaults(card, { keepQuestion: true, keepBlind: true, isExam: true });
        preloadSpeakingTopicAudio(getSpeakingAudioSlotKey(card, qi));
        renderExamShell(getMergedData());
      }));
      const prepEl = document.getElementById('exam-sp-prep');
      if (prepEl) prepEl.addEventListener('input', () => { sp.prepNotes[card.id] = prepEl.value; });
      const trEl = document.getElementById('exam-sp-transcript');
      if (trEl) trEl.addEventListener('input', () => { if (!sp.transcripts) sp.transcripts = {}; sp.transcripts[slotKey] = trEl.value; });
      const selfCheckDetails = document.getElementById('sp-local-selfcheck-details');
      if (selfCheckDetails) {
        selfCheckDetails.addEventListener('toggle', () => { sp.localSelfCheckOpen = selfCheckDetails.open; });
      }
      b('exam-sp-run-check', () => {
        const dur = (sp.recordedSlots && sp.recordedSlots[slotKey] && sp.recordedSlots[slotKey].durationSec) || sp.recSeconds || getSpeakingTimerElapsedSec(sp);
        if (!sp.localDiagBySlot) sp.localDiagBySlot = {};
        sp.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({ card, part, transcript: (sp.transcripts && sp.transcripts[slotKey]) || '', durationSec: dur, acousticStats: (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || null, targetPhrases: card.idioms || sp.activePhrases || [] });
        sp.localSelfCheckOpen = true;
        if (!sp.isRecording) renderExamShell(getMergedData());
        showToast(sp.isRecording ? '录音进行中，停止后将显示本地体检结果' : '🩺 本地初步体检已更新！');
      });
      bindSpeakingTimerControls(root, card, { presetAttr: 'data-sp-preset', badgeId: 'exam-sp-phase-badge', isExam: true, prepInputId: 'exam-sp-prep', onRefresh: () => renderExamShell(getMergedData()) });
      b('exam-rec-start', () => startSpeakingRecordingSession(card, slotKey, { badgeId: 'exam-sp-phase-badge', isExam: true, stopBtnId: 'exam-rec-stop', transcriptId: 'exam-sp-transcript', targetPhrases: card.idioms || sp.activePhrases || [], isStillActive: () => examState.active && examState.module === 'speaking', onRefresh: () => renderExamShell(getMergedData()) }));
      b('exam-rec-stop', () => { if (sp.mediaRecorder && sp.mediaRecorder.state !== 'inactive') { try { sp.mediaRecorder.stop(); } catch (e) {} } });
      b('exam-rec-wav', () => triggerSpeakingAudioExport(slotKey));
      const copySpPrompt = () => copySpeakingGradingBundle(card, slotKey, questions, 'auto');
      b('exam-sp-copy-prompt', copySpPrompt);
      b('exam-sp-copy-prompt-2', copySpPrompt);
      root.querySelectorAll('[data-open-sf-modal]').forEach(btn => btn.addEventListener('click', () => openSpeakingFeedbackModal(btn.dataset.openSfModal, btn.dataset.sfMod || 'speaking')));
      const updateSpeakingOverallDom = () => {
        const ov = calcIeltsOverall({ listening: sp.selfRatings.fc, reading: sp.selfRatings.lr, writing: sp.selfRatings.gra, speaking: sp.selfRatings.pr }) || 7.0;
        const ovEl = document.getElementById('exam-sp-overall-val'); if (ovEl) ovEl.textContent = ov.toFixed(1);
      };
      root.querySelectorAll('[data-sp-rate]').forEach(sel => {
        const fn = () => { sp.selfRatings[sel.dataset.spRate] = Number(sel.value) || 7.0; updateSpeakingOverallDom(); };
        sel.addEventListener('change', fn); sel.addEventListener('input', fn);
      });
      const saveSpeakingRun = () => saveSpeakingAttemptSession(card, slotKey, questions, { onAfterSave: updateSpeakingOverallDom });
      b('exam-sp-save-run', saveSpeakingRun);
      b('exam-sp-save-run-2', saveSpeakingRun);
      b('exam-sp-next-part', () => switchSpeakingExamTask(examState.taskIdx + 1));
      b('exam-sp-finish-mock', () => {
        cleanupSpeakingResources({ keepUsedPhrases: true });
        if (typeof stopAllAudio === 'function') stopAllAudio();
        examState.mode = 'review';
        preloadSpeakingTopicAudio(slotKey);
        renderExamShell(getMergedData());
        showToast('🎉 全真模考结束！已切换至考后复盘模式');
      });
      root.querySelectorAll('[data-sp-nav-tidx]').forEach(btn => btn.addEventListener('click', () => switchSpeakingExamTask(Number(btn.dataset.spNavTidx) || 0)));
    }
  }
