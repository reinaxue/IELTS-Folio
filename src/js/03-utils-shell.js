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
    if (!tokens.length) return { label: '', cls: '' };
    const uniq = [];
    tokens.forEach(t => {
      let norm = t;
      if (t === 'vt.' || t === 'vi.' || t === 'vlink.') norm = 'v.';
      else if (t === 'phrv.' || t === 'phr.' || t === 'usage.' || t === 'collocation.') norm = '短语';
      else if (t === 'idm.') norm = '习语';
      if (!uniq.includes(norm)) uniq.push(norm);
    });
    const label = uniq.join('/');
    const first = uniq[0];
    let cls = 'pos-other';
    if (first === 'v.') cls = 'pos-v';
    else if (first === 'n.') cls = 'pos-n';
    else if (first === 'adj.') cls = 'pos-adj';
    else if (first === 'adv.') cls = 'pos-adv';
    else if (first === '短语' || first === '习语') cls = 'pos-phr';
    return { label, cls };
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
    let lastPos = { label: '', cls: '' };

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
        const g = { label: pos.label, cls: pos.cls, senses: [cleaned] };
        groupByLabel.set(key, g);
        groups.push(g);
      }
    });
    if (!groups.length && src) {
      const fallback = cleanVocabSenseText(src.replace(VOCAB_POS_RE, ''), compactMode) || src;
      groups.push({ label: '', cls: '', senses: [fallback] });
    }
    return groups;
  }

  function formatVocabMeaning(raw, mode) {
    const isMcq = mode === 'mcq';
    const isInline = mode === 'inline';
    const groups = parseVocabMeaning(raw, isMcq);
    if (!groups.length) return escapeHtml(String(raw || ''));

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
        return `<span class="vm-row">${g.label ? `<span class="vm-pos ${g.cls}">${escapeHtml(g.label)}</span>` : ''}<span class="vm-def">${escapeHtml(joined)}</span></span>`;
      }).join('');
      return `<span class="vm-list vm-mcq">${rows}</span>`;
    }

    const rows = groups.map(g => {
      const defHtml = g.senses.map(s => escapeHtml(s)).join('<span class="vm-sep">；</span>');
      return `<span class="vm-row">${g.label ? `<span class="vm-pos ${g.cls}">${escapeHtml(g.label)}</span>` : ''}<span class="vm-def">${defHtml}</span></span>`;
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

  function checkWordLimitExceeded(inputVal, limitObj) {
    if (!limitObj) return false;
    const toks = String(inputVal || '').trim().split(/\s+/).filter(Boolean);
    if (!toks.length) return false;
    if (limitObj.allowNumber) {
      const wordToks = toks.filter(t => !/^\d+([.,:-]\d+)*$/.test(t));
      return wordToks.length > limitObj.maxWords || toks.length > (limitObj.maxWords + 1);
    }
    return toks.length > limitObj.maxWords;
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

  // Zero-external-asset Web Audio API chime for Speaking 1:00 -> 2:00 & Exam Finish
  function playExamChime(kind) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = kind === 'done' ? [523.25, 659.25, 783.99] : [587.33, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.0001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.36);
      });
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 900);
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

  function checkSpellingMatch(gotRaw, expectedRaw) {
    const g = String(gotRaw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const e = String(expectedRaw || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (g === e) return { ok: true, variantNote: '' };
    if (UK_US_EQUIV[e] && g === UK_US_EQUIV[e]) {
      return { ok: true, variantNote: `美式/变体拼写同样判对（雅思听力英式标准：${expectedRaw}）` };
    }
    if (e.includes('/')) {
      const alts = e.split('/').map(x => x.trim()).filter(Boolean);
      if (alts.includes(g)) return { ok: true, variantNote: '' };
    }
    return { ok: false, variantNote: '' };
  }

  function makeClozeHint(phrase) {
    return String(phrase || '').trim().split(/\s+/).map(tok => {
      if (tok.length <= 2) return tok[0] + '_'.repeat(Math.max(0, tok.length - 1));
      return tok[0] + '_'.repeat(tok.length - 1);
    }).join('  ');
  }

  // =========================================================================
  // Restore Lean 4-Tab Navigation & UI Preferences from uiMemory
  // =========================================================================
  const bootMerged = getMergedData();
  const savedUi = bootMerged.uiMemory || {};
  const urlParams = new URLSearchParams(window.location.search);
  const validTabs = ['focus', 'writing', 'speaking', 'listening', 'reading'];
  const validViews = ['notes', 'kb', 'packs', 'train'];

  function normalizeView(v) {
    const low = String(v || '').toLowerCase();
    if (validViews.includes(low)) return low;
    // Map legacy ?view=all or ?view=history gracefully to default 'notes'
    return 'notes';
  }

  const paramTab = (urlParams.get('tab') || '').toLowerCase();
  const paramView = (urlParams.get('view') || '').toLowerCase();

  let currentModule = validTabs.includes(paramTab)
    ? paramTab
    : (validTabs.includes(savedUi.lastModule) ? savedUi.lastModule : 'writing');
  let currentView = paramView
    ? normalizeView(paramView)
    : normalizeView(savedUi.lastView || 'notes');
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
    writing: { tier: (savedParts.writing && savedParts.writing.tier) || 'all', partId: (savedParts.writing && savedParts.writing.partId) || null, partPage: Number(savedParts.writing && savedParts.writing.partPage) || 0, query: '', hideMeaning: false },
    speaking: { tier: (savedParts.speaking && savedParts.speaking.tier) || 'all', partId: (savedParts.speaking && savedParts.speaking.partId) || null, partPage: Number(savedParts.speaking && savedParts.speaking.partPage) || 0, query: '', hideMeaning: false },
    listening: { tier: (savedParts.listening && savedParts.listening.tier) || 'all', partId: (savedParts.listening && savedParts.listening.partId) || null, partPage: Number(savedParts.listening && savedParts.listening.partPage) || 0, query: '', hideMeaning: false },
    reading: { tier: (savedParts.reading && savedParts.reading.tier) || 'all', partId: (savedParts.reading && savedParts.reading.partId) || null, partPage: Number(savedParts.reading && savedParts.reading.partPage) || 0, query: '', hideMeaning: false }
  };

  // =========================================================================
  // Dual-Layer Offline UK/US/AU Audio Engine (Local Folder MP3 > Local Offline TTS)
  // =========================================================================
  const supportsTTS = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const VALID_ACCENTS = ['en-GB', 'en-US', 'en-AU'];
  let currentTtsAccent = VALID_ACCENTS.includes(savedUi.ttsAccent) ? savedUi.ttsAccent : 'en-GB';
  let currentTtsVoiceURI = typeof savedUi.ttsVoiceURI === 'string' ? savedUi.ttsVoiceURI : '';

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

  function stopLocalClipAudio() {
    if (localAudioStore.activeAudioEl) {
      try {
        localAudioStore.activeAudioEl.pause();
        localAudioStore.activeAudioEl.src = '';
      } catch (e) {}
      localAudioStore.activeAudioEl = null;
    }
    if (localAudioStore.activeObjectUrl) {
      try { URL.revokeObjectURL(localAudioStore.activeObjectUrl); } catch (e) {}
      localAudioStore.activeObjectUrl = null;
    }
  }

  function stopAllAudio() {
    stopLocalClipAudio();
    if (supportsTTS) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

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

  function updateLocalAudioBadges() {
    const badge = document.getElementById('local-audio-badge');
    const statusEl = document.getElementById('local-audio-status');
    const clearBtn = document.getElementById('btn-clear-audio-folder');
    if (badge) {
      if (localAudioStore.totalFiles > 0) {
        badge.textContent = `📁 ${localAudioStore.totalFiles}`;
        badge.style.display = 'inline-flex';
      } else {
        badge.style.display = 'none';
      }
    }
    if (statusEl) {
      if (localAudioStore.totalFiles > 0) {
        statusEl.textContent = `已挂载「${localAudioStore.folderName}」：共 ${localAudioStore.totalFiles} 个音频（🇬🇧 ${localAudioStore.counts['en-GB']} · 🇺🇸 ${localAudioStore.counts['en-US']} · 🇦🇺 ${localAudioStore.counts['en-AU']} · 通用 ${localAudioStore.counts.any}），朗读时自动最高优先级命中。`;
      } else {
        statusEl.textContent = '未挂载本地音频文件夹。挂载后，所有朗读将优先播放匹配的本地 MP3/WAV/M4A，未命中时自动回退至本机离线语音。';
      }
    }
    if (clearBtn) {
      clearBtn.style.display = localAudioStore.totalFiles > 0 ? 'inline-flex' : 'none';
    }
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
      return all
        .filter(v => v && /^en([-_]|$)/i.test(v.lang || ''))
        .sort((a, b) => {
          if (Boolean(b.localService) !== Boolean(a.localService)) return b.localService ? 1 : -1;
          return String(a.name || '').localeCompare(String(b.name || ''));
        });
    } catch (e) {
      return [];
    }
  }

  function pickBestVoiceForAccent(accentCode) {
    const accNorm = normalizeLangCode(accentCode || currentTtsAccent);
    const voices = getAvailableEnglishVoices();
    if (!voices.length) return null;

    if (currentTtsVoiceURI) {
      const pinned = voices.find(v => v.voiceURI === currentTtsVoiceURI);
      if (pinned && normalizeLangCode(pinned.lang).startsWith(accNorm)) return pinned;
    }

    // 1. Local offline voice matching exact accent (e.g. en-GB / en-US / en-AU)
    const exactLocal = voices.find(v => v.localService && normalizeLangCode(v.lang).startsWith(accNorm));
    if (exactLocal) return exactLocal;

    // 2. Any local offline English voice
    const anyLocal = voices.find(v => v.localService);
    if (anyLocal) return anyLocal;

    // 3. Online/remote voice matching exact accent
    const exactAny = voices.find(v => normalizeLangCode(v.lang).startsWith(accNorm));
    if (exactAny) return exactAny;

    // 4. Fallback to first English voice
    return voices[0] || null;
  }

  function getTtsAccent() {
    return currentTtsAccent;
  }

  function setTtsAccent(accentCode, persist) {
    const target = VALID_ACCENTS.includes(accentCode) ? accentCode : 'en-GB';
    const changed = target !== currentTtsAccent;
    currentTtsAccent = target;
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
  }

  function speakText(text, opts) {
    const cleanText = stripRich(String(text || '')).trim();
    const o = typeof opts === 'number' ? { rate: opts } : (opts && typeof opts === 'object' ? opts : {});
    const accent = VALID_ACCENTS.includes(o.accent) ? o.accent : currentTtsAccent;
    const rate = Number(o.rate) > 0 ? Number(o.rate) : 1.0;

    if (!cleanText && !o.noteId && !o.word) return { ok: false, source: 'none' };
    stopAllAudio();

    // Layer 1: Local Mounted Audio Folder (MP3/WAV/M4A) — highest priority, 100% offline
    if (!o.forceTts) {
      const localFile = findLocalAudioFile(o.word || cleanText, accent, o.noteId);
      if (localFile) {
        try {
          const url = URL.createObjectURL(localFile);
          const audio = new Audio(url);
          audio.playbackRate = rate;
          localAudioStore.activeAudioEl = audio;
          localAudioStore.activeObjectUrl = url;
          const cleanup = () => {
            if (localAudioStore.activeAudioEl === audio) {
              localAudioStore.activeAudioEl = null;
              localAudioStore.activeObjectUrl = null;
            }
            try { URL.revokeObjectURL(url); } catch (e) {}
            if (typeof o.onEnd === 'function') o.onEnd();
          };
          audio.addEventListener('ended', cleanup, { once: true });
          audio.addEventListener('error', cleanup, { once: true });
          const p = audio.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
          return { ok: true, source: 'local', fileName: localFile.name };
        } catch (e) {}
      }
    }

    // Layer 2: Browser Offline Web Speech TTS (prioritizing localService === true)
    if (!supportsTTS || !cleanText) {
      if (!supportsTTS) showToast('当前浏览器不支持语音合成，可点右上角「🔊 语音体检」挂载本地音频');
      return { ok: false, source: 'none' };
    }
    try {
      const u = new SpeechSynthesisUtterance(cleanText);
      u.lang = accent;
      u.rate = rate;
      const voice = pickBestVoiceForAccent(accent);
      if (voice) {
        u.voice = voice;
        if (voice.lang) u.lang = voice.lang;
      }
      if (typeof o.onEnd === 'function') u.onend = o.onEnd;
      window.speechSynthesis.speak(u);
      return { ok: true, source: 'tts', voiceName: voice ? voice.name : '', localService: Boolean(voice && voice.localService) };
    } catch (e) {
      return { ok: false, source: 'error' };
    }
  }

  function speakWord(word, opts) {
    const o = typeof opts === 'number' ? { rate: opts, word } : { ...(opts || {}), word };
    return speakText(word, o);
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
      if (!supportsTTS) {
        sumEl.innerHTML = '⚠️ 当前环境不支持 Web Speech API，请使用下方「挂载本地音频文件夹」实现完全离线朗读。';
      } else if (best) {
        const badge = best.localService
          ? '<span class="voice-tag is-local">✅ 本机离线语音</span>'
          : '<span class="voice-tag is-remote">☁️ 在线语音（建议装本机语音包）</span>';
        sumEl.innerHTML = `当前口音：<strong>${escapeHtml(meta.label)}</strong> · 自动命中：<code>${escapeHtml(best.name)}</code> (${escapeHtml(best.lang)}) ${badge}`;
      } else {
        sumEl.innerHTML = `当前口音：<strong>${escapeHtml(meta.label)}</strong> · ⚠️ 暂未检测到英语语音（请参考下方指引安装系统离线语音包，或挂载本地音频文件夹）。`;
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
    refreshAudioDiagUi();
    if (audioDiagModal) audioDiagModal.classList.add('open');
  }

  function closeAudioDiagModal() {
    if (audioDiagModal) audioDiagModal.classList.remove('open');
  }

  if (supportsTTS && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refreshAudioDiagUi);
  } else if (supportsTTS) {
    try { window.speechSynthesis.onvoiceschanged = refreshAudioDiagUi; } catch (e) {}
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
  const trainerState = {
    listening: {
      source: 'starter60',
      starterBatch: '0-20',
      packId: null,
      customErrorItems: [],
      speed: 1.0,
      showHintCn: true,
      queue: [],
      checked: false,
      lastInput: '',
      lastOk: false,
      lastVariantNote: '',
      sessionRight: 0,
      sessionTotal: 0
    },
    reading: {
      mode: 'vocab',
      subMode: 'mcq',
      source: 'pack',
      packId: null,
      items: [],
      idx: 0,
      mcqOptions: [],
      mcqPicked: null,
      flipped: false,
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
      blindIdx: 0,
      blindRevealed: false
    },
    writing: {
      mode: 'collocation',
      source: 'pack',
      packId: null,
      items: [],
      idx: 0,
      checked: false,
      lastInput: '',
      lastOk: false,
      showHint: false,
      transIdx: 0,
      transDraft: '',
      transRevealed: false,
      transShowHint: false
    },
    speaking: {
      cardIdx: 0,
      includeStarters: false,
      packId: null,
      activePhrases: [],
      usedPhrases: new Set(),
      showPhraseCn: true,
      blindListen: false,
      prepNotes: {},
      autoChain: true,
      phase: 'speak',
      timerPreset: 120,
      timerLeft: 120,
      timerRunning: false,
      timerHandle: null,
      isRecording: false,
      recSeconds: 0,
      recTimerHandle: null,
      mediaRecorder: null,
      mediaStream: null,
      recChunks: [],
      recAudioUrl: null,
      recAudioTopicId: null,
      recError: '',
      selfRatings: { fc: 7.0, lr: 7.0, gra: 7.0, pr: 7.0 }
    }
  };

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

  function cleanupSpeakingResources() {
    const sp = trainerState.speaking;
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
      try { sp.mediaRecorder.stop(); } catch (e) {}
    }
    if (sp.mediaStream) {
      try { sp.mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      sp.mediaStream = null;
    }
    sp.isRecording = false;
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

  function toggleSidebarMode() {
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

  // Global Sidebar Collapse Shortcuts: '[' (outside inputs/modals) & 'Ctrl+\' (anytime!) + Esc for core modals
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeAccentPopover();
      closeSettingsModal();
      closeAudioDiagModal();
      if (typeof closeStudyPlanModal === 'function') closeStudyPlanModal();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === '\\' || e.code === 'Backslash')) {
      e.preventDefault();
      toggleSidebarMode();
      return;
    }
    if (e.key === '[' && !e.ctrlKey && !e.metaKey && !e.altKey) {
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

  // Bind Accent Popover, Accent Switcher & Audio Diagnostics Modal
  const accentPopoverWrap = document.getElementById('accent-popover-wrap');
  const accentPopoverBtn = document.getElementById('btn-accent-popover');
  const accentPopoverMenu = document.getElementById('accent-popover-menu');

  function openAccentPopover() {
    if (!accentPopoverMenu) return;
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
      showToast(`已切换离线口音为 ${m ? m.label : currentTtsAccent}`);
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
    if (closeBtn) closeBtn.addEventListener('click', closeAudioDiagModal);
    if (doneBtn) doneBtn.addEventListener('click', closeAudioDiagModal);
    if (audioDiagModal) audioDiagModal.addEventListener('click', e => { if (e.target === audioDiagModal) closeAudioDiagModal(); });

    if (voiceSel) {
      voiceSel.addEventListener('change', () => {
        currentTtsVoiceURI = voiceSel.value || '';
        saveUiMemory({ ttsVoiceURI: currentTtsVoiceURI });
        refreshAudioDiagUi();
      });
    }
    if (testBtn) {
      testBtn.addEventListener('click', () => {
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
    const valid = ['botanical', 'oxford', 'minimal'];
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
  const savedStyle = ['botanical', 'oxford', 'minimal'].includes(paramStyle)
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
  function openSettingsModal() {
    syncThemeButtons();
    if (settingsModal) settingsModal.classList.add('open');
  }
  function closeSettingsModal() {
    if (settingsModal) settingsModal.classList.remove('open');
  }
  (function bindSettingsModalOnce() {
    const btnOpen = document.getElementById('btn-open-settings');
    const btnClose = document.getElementById('btn-close-settings');
    const btnDone = document.getElementById('btn-done-settings');
    const btnPrint = document.getElementById('btn-print-page');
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
    ['btn-open-add', 'btn-export-json', 'btn-import-json', 'btn-export-blank'].forEach(aid => {
      const el = document.getElementById(aid);
      if (el) el.addEventListener('click', closeSettingsModal);
    });
  })();

  // Persistent Listening Audio Dock (Mounted once, never torn down on re-render)
  function syncPersistentAudioDock() {
    const dock = document.getElementById('persistent-audio-dock');
    if (!dock) return;
    const showInExam = examState.active && examState.module === 'listening';
    const showInTrain = !examState.active && currentModule === 'listening' && currentView === 'train';
    const showInNotes = !examState.active && currentModule === 'listening' && Boolean(persistentAudioState.url);
    dock.style.display = (showInExam || showInTrain || showInNotes) ? 'flex' : 'none';

    const audioEl = document.getElementById('persistent-listen-audio');
    if (audioEl) audioEl.playbackRate = persistentAudioState.speed;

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
    if (examState.active && !(opts && opts.keepExam)) {
      stopExamTimer();
      examState.active = false;
      if (appShellEl) appShellEl.classList.remove('is-exam-mode');
      applySidebarMode(preExamSidebarMode || 'expanded', false);
    }

    currentModule = targetMod;
    currentView = targetView;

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
        if (typeof openExamSession === 'function') openExamSession(currentModule, 'bundle');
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
    if (si) si.addEventListener('input', () => { if (typeof renderAll === 'function') renderAll(); });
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

    const btnExpJson = document.getElementById('btn-export-json');
    if (btnExpJson) btnExpJson.addEventListener('click', exportBackupJson);
    const btnQuotaJson = document.getElementById('btn-quota-export-json');
    if (btnQuotaJson) btnQuotaJson.addEventListener('click', exportBackupJson);

    const importInput = document.getElementById('import-file-input');
    const btnImpJson = document.getElementById('btn-import-json');
    if (btnImpJson && importInput) {
      btnImpJson.addEventListener('click', () => importInput.click());
      importInput.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (f) importBackupJsonFile(f);
        importInput.value = '';
      });
    }

    syncSubTabButtons();
  })();

  // Render Compact Exam Countdown Strip inside Sidebar
  function renderSidebarCountdown(data) {
    const el = document.getElementById('sidebar-countdown');
    if (!el) return;
    const pacing = computePacingMetrics(data);
    let daysText = '设定考期';
    let miniText = '计划';
    let urgencyCls = '';
    if (pacing.daysLeft !== null) {
      if (pacing.daysLeft > 0) {
        daysText = `D-${pacing.daysLeft}`;
        miniText = `D-${pacing.daysLeft}`;
        if (pacing.daysLeft <= 7) urgencyCls = 'is-urgent';
        else if (pacing.daysLeft <= 21) urgencyCls = 'is-warn';
      } else if (pacing.daysLeft === 0) {
        daysText = '今天开考';
        miniText = 'D-0';
        urgencyCls = 'is-urgent';
      } else {
        daysText = '更新考期';
        miniText = '重设';
      }
    }
    const phaseCls = pacing.phaseId === 'sprint' ? 'p-sprint' : (pacing.phaseId === 'intensive' ? 'p-intensive' : '');
    const subLine = pacing.daysLeft !== null && pacing.daysLeft >= 0
      ? `日均 ${pacing.dailyNewQuota} 新词 + ${pacing.dueReviewCount} 待复习 · 约 ${pacing.estimatedMinutes}m`
      : '点击设置目标考期与四科分数，倒推每日节奏';

    el.innerHTML = `
      <div class="sc-full">
        <div class="sc-top">
          <span class="sc-days ${urgencyCls}">${escapeHtml(daysText)}</span>
          <span class="sc-phase-pill ${phaseCls}">${escapeHtml(pacing.phaseLabel)}</span>
        </div>
        <div class="sc-sub">${escapeHtml(subLine)}</div>
      </div>
      <div class="sc-mini-pill ${urgencyCls}" title="雅思倒计时 ${escapeHtml(daysText)} · ${escapeHtml(pacing.phaseLabel)}（点击设置）">${escapeHtml(miniText)}</div>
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
    const dueSrs = getDueSrsList(data);
    const pendingNotes = data.notes.filter(n => !data.masteredSet.has(n.id)).length;
    const dueTotal = dueSrs.length + pendingNotes;

    const focusBtnHtml = `
      <button type="button" class="nav-btn nav-btn-focus ${currentModule === 'focus' ? 'active' : ''}" data-mod="focus" title="今日待攻克 · 倒推节奏与 SRS 作战板（待处理 ${dueTotal}）">
        <span class="nav-btn-left">
          <span class="nav-svg-icon">${NAV_ICONS.focus}</span>
          <span class="nav-text-label">今日待攻克</span>
        </span>
        <span class="nav-due-pill" title="到期词条 ${dueSrs.length} · 待复习笔记 ${pendingNotes}">${dueTotal}</span>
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
