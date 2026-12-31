  // =========================================================================
  // 09. Tolerant Multi-Format Importer, Similarity Dedup Guard,
  //     Built-in AI Prompt Studio, Modals, Shortcuts & App Init
  // =========================================================================

  // Sanitize any accidental legacy dictation phrasing into standard "听力"
  const FORBIDDEN_TERM_RE = /\u542c\u5199/g;
  function sanitizeTerms(str) {
    if (typeof str !== 'string') return str;
    return str.replace(FORBIDDEN_TERM_RE, '听力');
  }
  function deepSanitizeTerms(val, repairsLog) {
    if (typeof val === 'string') {
      if (FORBIDDEN_TERM_RE.test(val)) {
        FORBIDDEN_TERM_RE.lastIndex = 0;
        if (repairsLog) repairsLog.push('术语统一规范为「听力」');
        return val.replace(FORBIDDEN_TERM_RE, '听力');
      }
      return val;
    }
    if (Array.isArray(val)) return val.map(v => deepSanitizeTerms(v, repairsLog));
    if (val && typeof val === 'object') {
      const out = {};
      Object.keys(val).forEach(k => { out[k] = deepSanitizeTerms(val[k], repairsLog); });
      return out;
    }
    return val;
  }

  // =========================================================================
  // 9A. Pure-JS Similarity Engine (Char-Bigram Dice + Token Jaccard)
  // =========================================================================
  function normalizeSimText(str) {
    return stripRich(String(str || ''))
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function makeCharBigrams(str) {
    const compact = String(str || '').replace(/\s+/g, '');
    const set = new Set();
    if (!compact) return set;
    if (compact.length < 2) { set.add(compact); return set; }
    for (let i = 0; i < compact.length - 1; i++) {
      set.add(compact.slice(i, i + 2));
    }
    return set;
  }

  function makeSimTokens(str) {
    const set = new Set();
    const s = String(str || '');
    const words = s.match(/[a-z0-9]{2,}/g) || [];
    words.forEach(w => set.add(w));
    const cjk = s.match(/[\u4e00-\u9fff]+/g) || [];
    cjk.forEach(run => {
      if (run.length === 1) { set.add(run); return; }
      for (let i = 0; i < run.length - 1; i++) set.add(run.slice(i, i + 2));
    });
    return set;
  }

  function setOverlapCount(a, b) {
    let hit = 0;
    const small = a.size <= b.size ? a : b;
    const large = a.size <= b.size ? b : a;
    small.forEach(v => { if (large.has(v)) hit++; });
    return hit;
  }

  function computeTextSimilarity(rawA, rawB) {
    const a = normalizeSimText(rawA);
    const b = normalizeSimText(rawB);
    if (!a || !b) return 0;
    if (a === b) return 1.0;

    const bgA = makeCharBigrams(a);
    const bgB = makeCharBigrams(b);
    const dice = (bgA.size + bgB.size) > 0 ? (2 * setOverlapCount(bgA, bgB)) / (bgA.size + bgB.size) : 0;

    const tkA = makeSimTokens(a);
    const tkB = makeSimTokens(b);
    const inter = setOverlapCount(tkA, tkB);
    const union = tkA.size + tkB.size - inter;
    const jaccard = union > 0 ? inter / union : 0;

    return Math.min(1, 0.6 * dice + 0.4 * jaccard);
  }

  function extractNoteCompareText(n) {
    if (!n || typeof n !== 'object') return '';
    const bits = [n.title || '', n.prompt || ''];
    if (n.readingAnatomy) {
      bits.push(n.readingAnatomy.paragraphTitle || '');
      bits.push(synthesizeRawPassage(n.readingAnatomy).slice(0, 320));
    }
    if (n.attempt) bits.push(String(n.attempt).slice(0, 200));
    if (Array.isArray(n.writingVersions) && n.writingVersions[0]) bits.push(n.writingVersions[0].text || '');
    if (n.listeningCard && Array.isArray(n.listeningCard.dictationItems)) {
      bits.push(n.listeningCard.dictationItems.slice(0, 3).map(d => d.sentence || '').join(' '));
    }
    if (n.speakingCard && Array.isArray(n.speakingCard.cuePoints)) {
      bits.push(n.speakingCard.cuePoints.join(' '));
    }
    return bits.filter(Boolean).join(' ');
  }

  function findBestNoteDuplicate(incoming, existingNotes) {
    let best = null;
    const incId = String(incoming.id || '').trim();
    const incTitle = String(incoming.title || '').trim();
    const incPrompt = String(incoming.prompt || '').trim();
    const incBody = extractNoteCompareText(incoming);

    (existingNotes || []).forEach(ex => {
      if (!ex) return;
      if (incId && ex.id === incId) {
        best = { existing: ex, score: 1.0, pct: 100, reason: `ID ${incId} 完全相同` };
        return;
      }
      if (ex.module !== incoming.module) return;
      const titleSim = computeTextSimilarity(incTitle, ex.title || '');
      const promptSim = (incPrompt && ex.prompt) ? computeTextSimilarity(incPrompt, ex.prompt) : 0;
      const bodySim = computeTextSimilarity(incBody, extractNoteCompareText(ex));

      let score = Math.max(
        bodySim,
        (incPrompt && ex.prompt) ? (0.5 * titleSim + 0.5 * promptSim) : titleSim
      );
      if (promptSim >= 0.72 && incPrompt.length >= 16) score = Math.max(score, promptSim);
      if (titleSim >= 0.85 && incTitle.length >= 6) score = Math.max(score, titleSim);

      if (score >= 0.55 && (!best || score > best.score)) {
        const reason = promptSim >= 0.72
          ? '题干高度相似'
          : (titleSim >= 0.8 ? '标题高度相似' : '综合内容相似');
        best = { existing: ex, score, pct: Math.min(100, Math.round(score * 100)), reason };
      }
    });
    return best;
  }

  function findBestKbDuplicate(incoming, existingKbs) {
    let best = null;
    const incId = String(incoming.id || '').trim();
    const kbBody = k => {
      const bits = [k.title || '', k.subtitle || '', k.body || ''];
      if (Array.isArray(k.headers)) bits.push(k.headers.join(' '));
      if (Array.isArray(k.rows)) bits.push(k.rows.slice(0, 6).map(r => (Array.isArray(r) ? r.join(' ') : '')).join(' '));
      if (Array.isArray(k.items)) bits.push(k.items.slice(0, 6).map(it => (typeof it === 'object' ? it.text : it) || '').join(' '));
      return bits.join(' ');
    };
    const incText = kbBody(incoming);

    (existingKbs || []).forEach(ex => {
      if (!ex) return;
      if (ex.type === 'tips' && incoming.type !== 'tips') return;
      if (incId && ex.id === incId) {
        best = { existing: ex, score: 1.0, pct: 100, reason: `知识库 ID ${incId} 完全相同` };
        return;
      }
      if (ex.module !== incoming.module) return;
      const tSim = computeTextSimilarity(incoming.title || '', ex.title || '');
      const bSim = computeTextSimilarity(incText, kbBody(ex));
      const score = Math.max(bSim, tSim >= 0.82 ? tSim : 0);
      if (score >= 0.55 && (!best || score > best.score)) {
        best = { existing: ex, score, pct: Math.min(100, Math.round(score * 100)), reason: tSim >= 0.8 ? '专题标题相似' : '知识库内容相似' };
      }
    });
    return best;
  }

  function findBestTipDuplicate(incomingText, existingTips) {
    const incNorm = normalizeSimText(incomingText);
    if (!incNorm) return null;
    let best = null;
    (existingTips || []).forEach(ex => {
      if (!ex || !ex.text) return;
      const exNorm = normalizeSimText(ex.text);
      if (incNorm === exNorm) {
        best = { existing: ex, score: 1.0, pct: 100, reason: '随手技巧流已存在相同便签' };
        return;
      }
      const sim = computeTextSimilarity(incomingText, ex.text);
      if (sim >= 0.78 && (!best || sim > best.score)) {
        best = { existing: ex, score: sim, pct: Math.min(100, Math.round(sim * 100)), reason: '随手技巧流已有高度相似便签' };
      }
    });
    return best;
  }

  function findExistingPackWord(mod, word, existingPacks) {
    const low = String(word || '').trim().toLowerCase();
    if (!low) return null;
    for (let i = 0; i < (existingPacks || []).length; i++) {
      const pk = existingPacks[i];
      if (!pk || pk.module !== mod || !Array.isArray(pk.items)) continue;
      const hit = pk.items.find(it => it && String(it.w || '').trim().toLowerCase() === low);
      if (hit) {
        return { existing: hit, packId: pk.id, packTitle: pk.part || pk.title || pk.id, pct: 100, reason: `词库 ${pk.id} 已收录完全相同词条` };
      }
    }
    return null;
  }

  // =========================================================================
  // 9B. Tolerant Multi-Format Parser & Normalizer
  // =========================================================================
  function stripJsonCommentsAndTrailingCommas(text) {
    let out = '';
    let inStr = false;
    let esc = false;
    const len = text.length;
    for (let i = 0; i < len; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inStr) {
        out += ch;
        if (esc) { esc = false; }
        else if (ch === '\\') { esc = true; }
        else if (ch === '"') { inStr = false; }
        continue;
      }
      if (ch === '"') { inStr = true; out += ch; continue; }
      if (ch === '/' && next === '/') {
        while (i < len && text[i] !== '\n') i++;
        if (i < len) out += '\n';
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < len && !(text[i] === '*' && text[i + 1] === '/')) i++;
        i++;
        continue;
      }
      if (ch === ',') {
        // String-aware trailing comma check: look ahead past whitespace & comments
        let j = i + 1;
        while (j < len) {
          const c = text[j];
          if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { j++; continue; }
          if (c === '/' && text[j + 1] === '/') {
            j += 2;
            while (j < len && text[j] !== '\n') j++;
            continue;
          }
          if (c === '/' && text[j + 1] === '*') {
            j += 2;
            while (j < len && !(text[j] === '*' && text[j + 1] === '/')) j++;
            j += 2;
            continue;
          }
          break;
        }
        if (j < len && (text[j] === '}' || text[j] === ']')) {
          continue;
        }
      }
      out += ch;
    }
    return out;
  }

  function tryParseTolerantJson(rawInput) {
    const raw = String(rawInput || '').trim();
    if (!raw) return { ok: false };
    const repairs = [];

    const attempt = (str, note) => {
      try {
        const val = JSON.parse(str);
        if (note) repairs.push(note);
        return { ok: true, value: val };
      } catch (e) {
        return { ok: false };
      }
    };

    // 1. Direct parse
    let res = attempt(raw);
    if (res.ok) return { ok: true, value: res.value, repairs };

    // 2. Extract fenced code block(s) first; only fall back to outermost {...}/[...] if fences yield 0 valid JSON blocks
    const fenceMatches = [];
    const seenFences = new Set();
    const fenceRe = /```(?:json|jsonc|javascript|js)?\s*([\s\S]*?)```/gi;
    let fm;
    while ((fm = fenceRe.exec(raw)) !== null) {
      const inner = fm[1] ? fm[1].trim() : '';
      if (inner && !seenFences.has(inner)) {
        seenFences.add(inner);
        fenceMatches.push(inner);
      }
    }

    const parseCandidate = (cand, fromFence) => {
      const r1 = attempt(cand, fromFence ? '自动剥离 Markdown 代码块围栏' : (cand.length < raw.length ? '自动提取正文中的 JSON 片段' : ''));
      if (r1.ok) return r1.value;
      // 3. Apply tolerant fixes: smart quotes, trailing commas, comments
      let fixed = cand;
      const fixedNotes = [];
      if (/[“”‘’]/.test(fixed)) {
        fixed = fixed.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
        fixedNotes.push('自动修复中文弯引号');
      }
      const cleaned = stripJsonCommentsAndTrailingCommas(fixed);
      if (cleaned !== fixed) {
        fixed = cleaned;
        fixedNotes.push('自动清理注释或多余尾逗号');
      }
      const r2 = attempt(fixed, (fromFence ? '剥离代码块围栏并' : '') + (fixedNotes.join('、') || '容错修复 JSON'));
      return r2.ok ? r2.value : null;
    };

    const parsedItems = [];
    for (let ci = 0; ci < fenceMatches.length; ci++) {
      const val = parseCandidate(fenceMatches[ci], true);
      if (val !== null) parsedItems.push(val);
    }

    if (!parsedItems.length) {
      const fallbacks = [];
      const firstObj = raw.indexOf('{');
      const lastObj = raw.lastIndexOf('}');
      const firstArr = raw.indexOf('[');
      const lastArr = raw.lastIndexOf(']');
      if (firstArr >= 0 && lastArr > firstArr && (firstObj < 0 || firstArr < firstObj)) {
        fallbacks.push(raw.slice(firstArr, lastArr + 1));
      }
      if (firstObj >= 0 && lastObj > firstObj) {
        fallbacks.push(raw.slice(firstObj, lastObj + 1));
      }
      if (!fallbacks.length) fallbacks.push(raw);

      for (let fi = 0; fi < fallbacks.length; fi++) {
        const val = parseCandidate(fallbacks[fi].trim(), false);
        if (val !== null) {
          parsedItems.push(val);
          break;
        }
      }
    }

    if (parsedItems.length === 1) return { ok: true, value: parsedItems[0], repairs };
    if (parsedItems.length > 1) return { ok: true, value: parsedItems, repairs };
    return { ok: false };
  }

  function inferModuleFromObj(obj, fallbackMod) {
    const valid = ['listening', 'reading', 'writing', 'speaking'];
    if (obj && typeof obj.module === 'string' && valid.includes(obj.module.toLowerCase())) {
      return obj.module.toLowerCase();
    }
    const idStr = String((obj && obj.id) || '').trim().toUpperCase();
    if (/^W[-_]/.test(idStr) || /^KB-W/.test(idStr) || /^PK-W/.test(idStr)) return 'writing';
    if (/^S[-_]/.test(idStr) || /^KB-S/.test(idStr) || /^PK-S/.test(idStr)) return 'speaking';
    if (/^L[-_]/.test(idStr) || /^KB-L/.test(idStr) || /^PK-L/.test(idStr)) return 'listening';
    if (/^R[-_]/.test(idStr) || /^KB-R/.test(idStr) || /^PK-R/.test(idStr)) return 'reading';
    if (obj && obj.readingAnatomy) return 'reading';
    if (obj && obj.listeningCard) return 'listening';
    if (obj && obj.speakingCard) return 'speaking';
    if (obj && (obj.writingVersions || obj.taskType)) return 'writing';
    return valid.includes(fallbackMod) ? fallbackMod : (valid.includes(currentModule) ? currentModule : 'writing');
  }

  function repairReadingAnatomyObj(ra, repairs) {
    if (!ra || typeof ra !== 'object') return ra;
    const out = { ...ra };
    // Auto-synthesize rawPassage if missing
    if ((!out.rawPassage || !String(out.rawPassage).trim()) && (Array.isArray(out.paragraphSentences) || Array.isArray(out.passageSegments))) {
      const synth = synthesizeRawPassage(out);
      if (synth) {
        out.rawPassage = synth;
        repairs.push('自动合成缺失的 rawPassage');
      }
    }
    // Repair dangling anchors/refs against relations[]
    const repairSegGroup = item => {
      if (!item || typeof item !== 'object') return item;
      const relIds = new Set((Array.isArray(item.relations) ? item.relations : []).map(r => r && r.id).filter(Boolean));
      let pruned = 0;
      const fixSegs = segs => {
        if (!Array.isArray(segs)) return segs;
        return segs.map(seg => {
          if (!seg || typeof seg !== 'object') return seg;
          const s = { ...seg };
          if (Array.isArray(s.anchors)) {
            const validA = s.anchors.filter(a => relIds.has(a));
            if (validA.length !== s.anchors.length) pruned += (s.anchors.length - validA.length);
            if (validA.length) s.anchors = validA; else delete s.anchors;
          }
          if (Array.isArray(s.refs)) {
            const validR = s.refs.filter(r => relIds.has(r));
            if (validR.length !== s.refs.length) pruned += (s.refs.length - validR.length);
            if (validR.length) s.refs = validR; else delete s.refs;
          }
          return s;
        });
      };
      const fixed = { ...item };
      if (fixed.passageSegments) fixed.passageSegments = fixSegs(fixed.passageSegments);
      if (fixed.statementSegments) fixed.statementSegments = fixSegs(fixed.statementSegments);
      if (pruned > 0) repairs.push(`自动清理 ${pruned} 处悬空句法指代 ref/anchor`);
      return fixed;
    };

    const topRepaired = repairSegGroup(out);
    if (Array.isArray(topRepaired.subQuestions)) {
      topRepaired.subQuestions = topRepaired.subQuestions.map(sq => {
        const repairedSq = repairSegGroup(sq);
        if (repairedSq && !repairedSq.kind && /drill/i.test(String(repairedSq.id || ''))) {
          repairedSq.kind = 'drill';
        }
        return repairedSq;
      });
    }
    return topRepaired;
  }

  function allocateNextNoteId(mod, usedIdSet) {
    const prefix = MODULE_PREFIX[mod] || 'W';
    let maxNum = 0;
    usedIdSet.forEach(id => {
      const m = String(id || '').match(new RegExp(`^${prefix}-(\\d+)$`, 'i'));
      if (m) maxNum = Math.max(maxNum, Number(m[1]) || 0);
    });
    let num = maxNum + 1;
    let candidate = `${prefix}-${String(num).padStart(3, '0')}`;
    while (usedIdSet.has(candidate)) {
      num++;
      candidate = `${prefix}-${String(num).padStart(3, '0')}`;
    }
    usedIdSet.add(candidate);
    return candidate;
  }

  function allocateNextKbId(mod, usedKbIds) {
    const prefix = MODULE_PREFIX[mod] || 'W';
    let maxNum = 0;
    usedKbIds.forEach(id => {
      const m = String(id || '').match(new RegExp(`^KB-${prefix}-(\\d+)$`, 'i'));
      if (m) maxNum = Math.max(maxNum, Number(m[1]) || 0);
    });
    let num = maxNum + 1;
    let candidate = `KB-${prefix}-${String(num).padStart(2, '0')}`;
    while (usedKbIds.has(candidate)) {
      num++;
      candidate = `KB-${prefix}-${String(num).padStart(2, '0')}`;
    }
    usedKbIds.add(candidate);
    return candidate;
  }

  function normalizeDiagnosisType(rawType) {
    const t = String(rawType || '').trim().toLowerCase();
    if (t === 'grammar' || t === 'vocab' || t === 'register' || t === 'good') return t;
    if (t === 'tone' || t === 'style' || t === 'logic' || t === 'coherence' || t === 'pronunciation') return 'register';
    if (t === 'collocation' || t === 'lexical' || t === 'word' || t === 'spelling') return 'vocab';
    if (t === 'positive' || t === 'strength' || t === 'highlight') return 'good';
    return 'vocab';
  }

  function mirrorExaminerScoresOnObj(fbObj, scores, isWriting) {
    const cleanScores = {};
    const keys = isWriting ? ['tr', 'cc', 'lr', 'gra', 'overall'] : ['fc', 'lr', 'gra', 'pr', 'overall'];
    keys.forEach(k => {
      const v = scores && scores[k];
      if (v !== undefined && v !== null && v !== '') {
        const n = Number(v);
        if (!isNaN(n) && n >= 0 && n <= 9) {
          cleanScores[k] = n;
          fbObj[k] = n;
        }
      }
    });
    fbObj.scores = cleanScores;
    return fbObj;
  }

  function isFeedbackPayload(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    if (obj.readingAnatomy || obj.listeningCard || obj.speakingCard || obj.writingVersions) return false;
    if (obj.type === 'table' || obj.type === 'rules' || obj.type === 'note' || obj.type === 'tips' || typeof obj.body === 'string' || Array.isArray(obj.items)) return false;
    const hasCriteria = ['fc', 'lr', 'gra', 'pr', 'tr', 'ta', 'cc'].some(k => obj[k] !== undefined || (obj.scores && obj.scores[k] !== undefined));
    const hasFbKeys = Boolean(obj.summary || obj.improvements || obj.strengths || obj.examinerFeedback);
    return hasCriteria || (hasFbKeys && !obj.prompt && !obj.title);
  }

  function normalizeExaminerFeedbackObj(rawObj, fallbackMod, sourceFallback) {
    const src = (rawObj && rawObj.examinerFeedback && typeof rawObj.examinerFeedback === 'object') ? rawObj.examinerFeedback : rawObj;
    const rawScores = typeof normalizeExaminerScores === 'function' ? normalizeExaminerScores(src) : {};
    const numOrUndef = v => {
      if (v === undefined || v === null || v === '') return undefined;
      const n = Number(v);
      return (!isNaN(n) && n >= 1 && n <= 9) ? n : undefined;
    };
    const isWriting = fallbackMod === 'writing' || rawScores.tr !== undefined || rawScores.ta !== undefined || rawScores.cc !== undefined;
    const scores = {};
    if (isWriting) {
      const trVal = numOrUndef(rawScores.tr !== undefined ? rawScores.tr : rawScores.ta);
      if (trVal !== undefined) scores.tr = trVal;
      if (numOrUndef(rawScores.cc) !== undefined) scores.cc = numOrUndef(rawScores.cc);
      if (numOrUndef(rawScores.lr) !== undefined) scores.lr = numOrUndef(rawScores.lr);
      if (numOrUndef(rawScores.gra) !== undefined) scores.gra = numOrUndef(rawScores.gra);
      const ov = numOrUndef(rawScores.overall) || calcIeltsOverall({
        listening: scores.tr, reading: scores.cc, writing: scores.lr, speaking: scores.gra
      });
      if (ov) scores.overall = ov;
    } else {
      if (numOrUndef(rawScores.fc) !== undefined) scores.fc = numOrUndef(rawScores.fc);
      if (numOrUndef(rawScores.lr) !== undefined) scores.lr = numOrUndef(rawScores.lr);
      if (numOrUndef(rawScores.gra) !== undefined) scores.gra = numOrUndef(rawScores.gra);
      if (numOrUndef(rawScores.pr) !== undefined) scores.pr = numOrUndef(rawScores.pr);
      const ov = numOrUndef(rawScores.overall) || calcIeltsOverall({
        listening: scores.fc, reading: scores.lr, writing: scores.gra, speaking: scores.pr
      });
      if (ov) scores.overall = ov;
    }
    const toStrArr = v => Array.isArray(v)
      ? v.map(x => sanitizeTerms(String(x || '').trim())).filter(Boolean)
      : (typeof v === 'string' && v.trim() ? v.split(/\n+/).map(x => sanitizeTerms(x.replace(/^[-*•\d.)\s]+/, '').trim())).filter(Boolean) : []);

    const rawTopicId = String((rawObj && (rawObj.topicId || rawObj.noteId || rawObj.targetId)) || '').trim();
    const rawSlotKey = String((src && src.slotKey) || (rawObj && rawObj.slotKey) || (rawTopicId.includes('#') ? rawTopicId : '')).trim();
    const cleanTopicId = rawTopicId.includes('#') ? rawTopicId.slice(0, rawTopicId.indexOf('#')).trim() : rawTopicId;
    const rawScope = String((src && src.scope) || (rawObj && rawObj.scope) || '').trim().toLowerCase();
    const resolvedScope = (rawScope === 'topic' || /#ALL$/i.test(rawSlotKey))
      ? 'topic'
      : (rawScope === 'single' ? 'single' : '');

    const out = {
      source: sanitizeTerms(String((src && src.source) || sourceFallback || '外部考官 AI 批改').trim()),
      scores,
      summary: sanitizeTerms(String((src && (src.summary || src.verdict || src.comment)) || '').trim()),
      strengths: toStrArr(src && src.strengths),
      improvements: toStrArr(src && (src.improvements || src.suggestions || src.advice)),
      topicId: cleanTopicId,
      modHint: isWriting ? 'writing' : 'speaking',
      updatedAt: getNowIso()
    };
    if (rawSlotKey) out.slotKey = rawSlotKey;
    if (resolvedScope) out.scope = resolvedScope;
    if (src && typeof src.upgradedAnswer === 'string' && src.upgradedAnswer.trim()) {
      out.upgradedAnswer = sanitizeTerms(src.upgradedAnswer.trim());
    }
    const rawVerbatim = src && (src.verbatimTranscript || src.verbatim_transcript || src.audioTranscript);
    if (typeof rawVerbatim === 'string' && rawVerbatim.trim()) {
      out.verbatimTranscript = sanitizeTerms(rawVerbatim.trim()).slice(0, 4000);
    }
    const rawQb = Array.isArray(src && src.questionBreakdown)
      ? src.questionBreakdown
      : (Array.isArray(rawObj && rawObj.questionBreakdown) ? rawObj.questionBreakdown : null);
    if (rawQb && rawQb.length) {
      const cleanQb = rawQb.map((item, idx) => {
        if (!item) return null;
        if (typeof item === 'string') {
          const s = sanitizeTerms(item.trim());
          return s ? { q: `Q${idx + 1}`, summary: s, fix: '' } : null;
        }
        if (typeof item !== 'object') return null;
        const q = sanitizeTerms(String(item.q || item.label || item.questionId || `Q${idx + 1}`).trim());
        const summary = sanitizeTerms(String(item.summary || item.comment || item.feedback || item.verdict || '').trim());
        const fix = sanitizeTerms(String(item.fix || item.improvement || item.upgrade || item.advice || '').trim());
        const rec = { q, summary, fix };
        if (typeof item.question === 'string' && item.question.trim()) rec.question = sanitizeTerms(item.question.trim());
        const bVal = item.band !== undefined && item.band !== null && item.band !== '' ? Number(item.band) : undefined;
        if (bVal !== undefined && !isNaN(bVal) && bVal >= 1 && bVal <= 9) rec.band = bVal;
        return (summary || fix) ? rec : null;
      }).filter(Boolean).slice(0, 12);
      if (cleanQb.length) out.questionBreakdown = cleanQb;
    }
    const rawPrFixes = Array.isArray(src && src.pronunciationFixes)
      ? src.pronunciationFixes
      : (Array.isArray(rawObj && rawObj.pronunciationFixes) ? rawObj.pronunciationFixes : null);
    if (rawPrFixes && rawPrFixes.length) {
      out.pronunciationFixes = rawPrFixes.filter(Boolean).slice(0, 16);
    }
    return mirrorExaminerScoresOnObj(out, scores, isWriting);
  }

  function parseExaminerFeedbackText(rawText, modHint, sourceFallback) {
    const raw = String(rawText || '').trim();
    if (!raw) return null;
    const jsonTry = tryParseTolerantJson(raw);
    if (jsonTry.ok && jsonTry.value && typeof jsonTry.value === 'object' && !Array.isArray(jsonTry.value)) {
      return normalizeExaminerFeedbackObj(jsonTry.value, modHint, sourceFallback);
    }

    const pickScore = re => {
      const m = raw.match(re);
      if (!m) return undefined;
      const n = Number(m[1]);
      return (!isNaN(n) && n >= 1 && n <= 9) ? n : undefined;
    };
    const isWriting = modHint === 'writing' || /\b(TR|TA|CC)\s*[:：=]?\s*\d/i.test(raw);
    const scores = {};
    if (isWriting) {
      const tr = pickScore(/\b(?:TR|TA)\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const cc = pickScore(/\bCC\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const lr = pickScore(/\bLR\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const gra = pickScore(/\bGRA\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const ov = pickScore(/\b(?:Overall|Band|总分)\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      if (tr) scores.tr = tr;
      if (cc) scores.cc = cc;
      if (lr) scores.lr = lr;
      if (gra) scores.gra = gra;
      const calcOv = ov || calcIeltsOverall({ listening: tr, reading: cc, writing: lr, speaking: gra });
      if (calcOv) scores.overall = calcOv;
    } else {
      const fc = pickScore(/\bFC\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const lr = pickScore(/\bLR\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const gra = pickScore(/\bGRA\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const pr = pickScore(/\bPR\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      const ov = pickScore(/\b(?:Overall|Band|总分)\b[^0-9]{0,12}(\d(?:\.5)?)/i);
      if (fc) scores.fc = fc;
      if (lr) scores.lr = lr;
      if (gra) scores.gra = gra;
      if (pr) scores.pr = pr;
      const calcOv = ov || calcIeltsOverall({ listening: fc, reading: lr, writing: gra, speaking: pr });
      if (calcOv) scores.overall = calcOv;
    }

    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const strengths = [];
    const improvements = [];
    const upgradedLines = [];
    const verbatimLines = [];
    let summary = '';
    let bucket = 'summary';
    lines.forEach(line => {
      if (/^(?:优点|亮点|优势|strengths?)\s*[:：]?/i.test(line)) {
        bucket = 'strengths';
        const rest = line.replace(/^(?:优点|亮点|优势|strengths?)\s*[:：]?\s*/i, '').trim();
        if (rest) strengths.push(sanitizeTerms(rest));
      } else if (/^(?:建议|改进|不足|提分|问题|improvements?|suggestions?|advice)\s*[:：]?/i.test(line)) {
        bucket = 'improvements';
        const rest = line.replace(/^(?:建议|改进|不足|提分|问题|improvements?|suggestions?|advice)\s*[:：]?\s*/i, '').trim();
        if (rest) improvements.push(sanitizeTerms(rest));
      } else if (/^(?:升格版|高分改写|参考改写|地道改写|范答改写|upgraded\s*answer|improved\s*version|model\s*answer)\s*[:：]?/i.test(line)) {
        bucket = 'upgraded';
        const rest = line.replace(/^(?:升格版|高分改写|参考改写|地道改写|范答改写|upgraded\s*answer|improved\s*version|model\s*answer)\s*[:：]?\s*/i, '').trim();
        if (rest) upgradedLines.push(sanitizeTerms(rest));
      } else if (/^(?:考官逐字稿|录音逐字稿|原话逐字稿|逐字稿|verbatim\s*transcript|audio\s*transcript)\s*[:：]?/i.test(line)) {
        bucket = 'verbatim';
        const rest = line.replace(/^(?:考官逐字稿|录音逐字稿|原话逐字稿|逐字稿|verbatim\s*transcript|audio\s*transcript)\s*[:：]?\s*/i, '').trim();
        if (rest) verbatimLines.push(sanitizeTerms(rest));
      } else if (/^(?:总评|核心诊断|summary)\s*[:：]?/i.test(line)) {
        bucket = 'summary';
        const rest = line.replace(/^(?:总评|核心诊断|summary)\s*[:：]?\s*/i, '').trim();
        if (rest) {
          const isPureScoreHeader = /^(?:(?:Overall|Band|总分|FC|LR|GRA|PR|TR|TA|CC)\s*[:：=]?\s*\d(?:\.[05])?(?:\s*[,/|，、;；]?\s*)?)+$/i.test(summary);
          summary = (summary && !isPureScoreHeader) ? (summary + ' ' + sanitizeTerms(rest)) : sanitizeTerms(rest);
        }
      } else if (bucket === 'upgraded') {
        upgradedLines.push(sanitizeTerms(line.replace(/^["“”']+/, '').replace(/["“”']+$/, '').trim()));
      } else if (bucket === 'verbatim') {
        verbatimLines.push(sanitizeTerms(line.replace(/^["“”']+/, '').replace(/["“”']+$/, '').trim()));
      } else if (/^[-*•\d]+[.)、]?\s+/.test(line)) {
        const clean = sanitizeTerms(line.replace(/^[-*•\d]+[.)、]?\s+/, '').trim());
        if (bucket === 'strengths') strengths.push(clean);
        else improvements.push(clean);
      } else if (!summary) {
        summary = sanitizeTerms(line.replace(/^(?:总评|核心诊断|summary)\s*[:：]?\s*/i, '').trim());
      } else if (bucket === 'strengths') {
        strengths.push(sanitizeTerms(line));
      } else if (bucket === 'improvements') {
        improvements.push(sanitizeTerms(line));
      } else {
        summary += ' ' + sanitizeTerms(line);
      }
    });

    if (!summary && improvements.length) summary = improvements[0];
    const out = {
      source: sanitizeTerms(String(sourceFallback || '外部文本考官评语').trim()),
      scores,
      summary: summary.slice(0, 600),
      strengths: strengths.slice(0, 8),
      improvements: improvements.slice(0, 10),
      modHint: isWriting ? 'writing' : 'speaking',
      updatedAt: getNowIso()
    };
    const upgradedText = upgradedLines.filter(Boolean).join(' ').trim();
    if (upgradedText) out.upgradedAnswer = upgradedText.slice(0, 2000);
    const verbatimText = verbatimLines.filter(Boolean).join('\n').trim();
    if (verbatimText) out.verbatimTranscript = verbatimText.slice(0, 4000);
    return mirrorExaminerScoresOnObj(out, scores, isWriting);
  }

  function escapeMarkdownTableCell(cell) {
    return String(cell == null ? '' : cell)
      .replace(/\r?\n/g, ' ')
      .replace(/\|/g, '\\|');
  }

  function splitMarkdownTableRow(line) {
    let s = String(line || '').trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !(s.length >= 2 && s[s.length - 2] === '\\')) {
      s = s.slice(0, -1);
    }
    const cells = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') {
        cur += '|';
        i++;
      } else if (s[i] === '|') {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += s[i];
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function normalizeVocabKind(rawKind, word) {
    const s = String(rawKind || '').trim().toLowerCase();
    if (s === 'p' || s === 'phrase' || /词组|短语|搭配|习语|phrase|colloc|phrv|phr\.|idm\./i.test(s)) {
      return 'phrase';
    }
    if (s === 'w' || s === 'word' || /单词|词汇|word/i.test(s)) {
      return 'word';
    }
    return String(word || '').trim().includes(' ') ? 'phrase' : 'word';
  }

  function normalizeVocabTier(rawTier) {
    const m = String(rawTier || '').toUpperCase().match(/\b(T[1-4])\b/);
    return m ? m[1] : 'T1';
  }

  function detectVocabTableColumns(headers) {
    const map = { wIdx: -1, mIdx: -1, kIdx: -1, tIdx: -1, tipIdx: -1 };
    (headers || []).forEach((rawH, idx) => {
      const h = String(rawH || '').trim().toLowerCase();
      if (!h) return;
      if (map.kIdx < 0 && /(?:词性|类型|分类|\bkind\b|\btype\b|\bpos\b|part\s*of\s*speech)/i.test(h)) {
        map.kIdx = idx;
      } else if (map.tIdx < 0 && /(?:分级|分段|难度|等级|\btier\b|\blevel\b|\bband\b|\bgrade\b)/i.test(h)) {
        map.tIdx = idx;
      } else if (map.tipIdx < 0 && /(?:提示|考点|备注|用法|说明|避坑|例句|\btip\b|\bnote\b|\bhint\b|\busage\b|\bpoint\b|\btrap\b|\bexample\b)/i.test(h)) {
        map.tipIdx = idx;
      } else if (map.mIdx < 0 && /(?:中文|释义|含义|翻译|词义|意思|meaning|\bdef\b|definition|chinese|\bcn\b|\bzh\b|trans)/i.test(h)) {
        map.mIdx = idx;
      } else if (map.wIdx < 0 && /(?:英文|词条|单词|词组|表达|搭配|词汇|\bword\b|\bvocab\b|\bphrase\b|\bterm\b|colloc|expression|english)/i.test(h)) {
        map.wIdx = idx;
      }
    });
    return map;
  }

  function tryParseMarkdownTable(raw) {
    const lines = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const tableLines = lines.filter(l => l.includes('|'));
    if (tableLines.length < 3) return null;

    let sepIdx = -1;
    for (let i = 1; i < tableLines.length; i++) {
      if (/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(tableLines[i])) {
        sepIdx = i;
        break;
      }
    }
    if (sepIdx < 1) return null;

    const splitRow = line => splitMarkdownTableRow(line).map(c => sanitizeTerms(c));
    const headers = splitRow(tableLines[sepIdx - 1]);
    if (headers.length < 2) return null;
    const rows = [];
    for (let i = sepIdx + 1; i < tableLines.length; i++) {
      const cells = splitRow(tableLines[i]);
      if (cells.length >= 2 && cells.some(Boolean)) {
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, headers.length));
      }
    }
    if (!rows.length) return null;

    // Optional title from line above table
    const firstTableLinePos = lines.indexOf(tableLines[sepIdx - 1]);
    let title = '';
    if (firstTableLinePos > 0) {
      title = lines[firstTableLinePos - 1].replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
    }

    const colMap = detectVocabTableColumns(headers);
    const hasVocabHeaders = headers.length >= 2 && headers.length <= 6 && colMap.wIdx >= 0 && colMap.mIdx >= 0 && colMap.wIdx !== colMap.mIdx;
    let looksLikeVocab = false;
    if (hasVocabHeaders) {
      const englishWordRows = rows.filter(r => /[a-zA-Z]/.test(String(r[colMap.wIdx] || ''))).length;
      looksLikeVocab = englishWordRows >= Math.ceil(rows.length * 0.5);
    }

    return { title: sanitizeTerms(title) || '导入 Markdown 表格', headers, rows, looksLikeVocab, colMap };
  }

  // RFC-4180 CSV single-line parser supporting quoted commas and escaped "" quotes
  function parseCsvLine(line) {
    const s = String(line || '');
    const fields = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else {
        if (ch === '"' && field.trim() === '') {
          field = '';
          inQuotes = true;
        } else if (ch === ',') {
          fields.push(field.trim());
          field = '';
        } else {
          field += ch;
        }
      }
    }
    fields.push(field.trim());
    return fields;
  }

  function tryParseVocabLines(raw, mod) {
    const lines = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    const items = [];
    let csvColMap = null;

    lines.forEach((line, idx) => {
      let cols = null;
      if (line.includes('\t')) {
        cols = line.split('\t').map(s => s.trim());
      } else if (line.includes(',')) {
        cols = parseCsvLine(line);
      } else {
        const sepMatch = line.match(/^([A-Za-z][A-Za-z0-9\s'’\/-]{1,64}?)\s*(?:—|--|–|-|:|：|\|)\s*(.+)$/);
        if (sepMatch) cols = [sepMatch[1].trim(), sepMatch[2].trim()];
      }
      if (!cols || cols.length < 2) return;

      // Detect and consume CSV/TSV header row for header-aware mapping
      if (idx === 0) {
        const detected = detectVocabTableColumns(cols);
        const looksLikeHeader = (detected.wIdx >= 0 && detected.mIdx >= 0) ||
          /^(word|term|phrase|vocab|english|英文|词条|单词)$/i.test(cols[0]);
        if (looksLikeHeader) {
          if (detected.wIdx >= 0 && detected.mIdx >= 0) csvColMap = detected;
          return;
        }
      }

      const wRaw = csvColMap ? (cols[csvColMap.wIdx] || '') : (cols[0] || '');
      const mRaw = csvColMap ? (cols[csvColMap.mIdx] || '') : (cols[1] || '');
      const kRaw = (csvColMap && csvColMap.kIdx >= 0) ? (cols[csvColMap.kIdx] || '') : '';
      const tipRaw = csvColMap
        ? (csvColMap.tipIdx >= 0 ? (cols[csvColMap.tipIdx] || '') : '')
        : (cols[2] || '');
      const tierRaw = csvColMap
        ? (csvColMap.tIdx >= 0 ? (cols[csvColMap.tIdx] || 'T1') : 'T1')
        : (cols[3] || 'T1');

      const w = sanitizeTerms(wRaw.replace(/^[-*•\d.)\s]+/, '').trim());
      const m = sanitizeTerms(mRaw.trim());
      const tip = sanitizeTerms(tipRaw.trim());
      const tier = normalizeVocabTier(tierRaw);
      const k = normalizeVocabKind(kRaw, w);
      if (/^(FC|LR|GRA|PR|TR|TA|CC|Overall|Band)\s*[:：=]?\s*\d/i.test(w)) return;
      if (w && m && /[a-zA-Z]/.test(w) && !/[:：]/.test(w) && w.length <= 80) {
        items.push({ mod, tier, w, m, k, tip });
      }
    });
    return items;
  }

  function normalizeIncomingNote(rawNote, fallbackMod, usedNoteIds, today) {
    const repairs = [];
    const n = deepSanitizeTerms(rawNote, repairs);
    const mod = inferModuleFromObj(n, fallbackMod);
    if (!rawNote.module || rawNote.module !== mod) {
      n.module = mod;
      repairs.push(`自动补全 module: "${mod}"`);
    }
    const expectedNotePrefix = MODULE_PREFIX[mod] || 'W';
    const hadExplicitId = typeof n.id === 'string' && n.id.trim().length > 0;
    if (!hadExplicitId) {
      n.id = allocateNextNoteId(mod, usedNoteIds);
      repairs.push(`自动分配合规 ID: ${n.id}`);
    } else {
      const trimmedNoteId = n.id.trim();
      const noteIdMatch = trimmedNoteId.match(/^([WSLR])-\d{3,}$/);
      if (!noteIdMatch || noteIdMatch[1] !== expectedNotePrefix) {
        n.id = allocateNextNoteId(mod, usedNoteIds);
        repairs.push(`非法/跨模块 ID "${trimmedNoteId}" 已自动重分配为合规 ID: ${n.id}`);
      } else {
        n.id = trimmedNoteId;
      }
    }
    if (!n.date) {
      n.date = today;
      repairs.push(`自动补全 date: ${today}`);
    }
    if (!n.source) n.source = 'AI 导入';
    if (!n.title || !String(n.title).trim()) {
      const autoT = (n.readingAnatomy && n.readingAnatomy.paragraphTitle) ||
        String(n.prompt || '').slice(0, 28) ||
        `${MODULE_PREFIX[mod] || 'N'} 练习精析`;
      n.title = autoT;
      repairs.push('自动补全 title');
    }
    if (typeof n.tags === 'string') {
      n.tags = n.tags.split(/[,，]/).map(s => s.trim()).filter(Boolean);
      repairs.push('自动转换 tags 为数组');
    } else if (!Array.isArray(n.tags)) {
      n.tags = ['AI导入'];
      repairs.push('自动补全默认 tags');
    }

    // Tolerant field aliases from varied LLMs
    if (!n.writingVersions && Array.isArray(n.versions) && mod === 'writing') {
      n.writingVersions = n.versions;
      delete n.versions;
      repairs.push('映射 versions → writingVersions');
    }
    if (!n.writingVersions && typeof n.modelAnswer === 'string' && n.modelAnswer.trim() && mod === 'writing') {
      n.writingVersions = [{ tag: 'Band 8.0+ 范文', text: n.modelAnswer.trim(), note: '' }];
      delete n.modelAnswer;
      repairs.push('映射 modelAnswer → writingVersions');
    }
    if (n.readingAnatomy) {
      n.readingAnatomy = repairReadingAnatomyObj(n.readingAnatomy, repairs);
    }
    if (n.listeningCard && !Array.isArray(n.listeningCard.dictationItems) && Array.isArray(n.listeningCard.items)) {
      n.listeningCard.dictationItems = n.listeningCard.items;
      delete n.listeningCard.items;
      repairs.push('映射 listeningCard.items → dictationItems');
    }

    if (Array.isArray(n.diagnosis)) {
      let fixedDiagTypes = 0;
      n.diagnosis = n.diagnosis.map(d => {
        if (!d || typeof d !== 'object') return d;
        const normType = normalizeDiagnosisType(d.type);
        if (d.type && d.type !== normType) fixedDiagTypes++;
        return { ...d, type: normType };
      });
      if (fixedDiagTypes > 0) repairs.push(`规范化 ${fixedDiagTypes} 处诊断类型至 Schema 枚举`);
    }

    // Extract embedded examinerFeedback if present so it populates noteMemory[id].examinerFeedback on commit
    let embeddedFeedback = null;
    const rawEmbeddedFb = (n.examinerFeedback && typeof n.examinerFeedback === 'object')
      ? n.examinerFeedback
      : ((n.speakingCard && n.speakingCard.examinerFeedback && typeof n.speakingCard.examinerFeedback === 'object') ? n.speakingCard.examinerFeedback : null);
    if (rawEmbeddedFb) {
      embeddedFeedback = normalizeExaminerFeedbackObj(rawEmbeddedFb, mod, n.source || 'AI 考官精批');
      delete n.examinerFeedback;
      if (n.speakingCard && n.speakingCard.examinerFeedback) delete n.speakingCard.examinerFeedback;
    }

    return { note: n, embeddedFeedback, repairs };
  }

  function tryParseBulletListTips(raw, fallbackMod) {
    const rawLines = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!rawLines.length) return [];
    // Never steal Markdown tables
    if (rawLines.some(l => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(l))) return [];

    const bulletRe = /^(?:[-*•]\s+|\d+[.)、]\s+)(.+)$/;
    const contentLines = rawLines.filter(l => !/^#{1,4}\s+/.test(l));
    if (!contentLines.length) return [];

    const matched = contentLines.filter(l => bulletRe.test(l));
    if (!matched.length) return [];
    if (contentLines.length === 1 && matched.length !== 1) return [];
    if (contentLines.length > 1 && matched.length / contentLines.length < 0.6) return [];

    // Do not hijack pure CSV/TSV word lists like "- accommodation, 住宿"
    const looksLikeCsv = matched.every(l => {
      const inner = l.replace(/^(?:[-*•]\s+|\d+[.)、]\s+)/, '').trim();
      return inner.includes('\t') || /^[A-Za-z][A-Za-z0-9\s'’\/-]{1,42}\s*,\s*\S+/.test(inner);
    });
    if (looksLikeCsv) return [];

    const tips = [];
    matched.forEach(line => {
      let body = sanitizeTerms(line.replace(/^(?:[-*•]\s+|\d+[.)、]\s+)/, '').trim());
      if (!body) return;
      let pinned = false;
      let tone = 'good';
      if (/^📌\s*/.test(body)) {
        pinned = true;
        body = body.replace(/^📌\s*/, '').trim();
      }
      if (/^(?:\[!\]|［!］|⚠️?)\s*/.test(body)) {
        tone = 'muted';
        body = body.replace(/^(?:\[!\]|［!］|⚠️?)\s*/, '').trim();
      }
      if (!body) return;
      tips.push({
        mod: fallbackMod,
        text: body,
        tone,
        pinned,
        tag: '',
        source: '智能导入清单'
      });
    });
    return tips;
  }

  function normalizeIncomingKb(rawKb, fallbackMod, usedKbIds) {
    const repairs = [];
    const k = deepSanitizeTerms(rawKb, repairs);
    const mod = inferModuleFromObj(k, fallbackMod);
    if (!rawKb.module || rawKb.module !== mod) {
      k.module = mod;
      repairs.push(`自动补全 module: "${mod}"`);
    }
    if (!k.type) {
      if (Array.isArray(k.headers) && Array.isArray(k.rows)) k.type = 'table';
      else if (typeof k.body === 'string' && k.body.trim()) k.type = 'note';
      else if (String(k.id || '').toUpperCase().endsWith('-TIPS')) k.type = 'tips';
      else if (Array.isArray(k.items) && k.items.length && k.items.some(it => it && typeof it === 'object' && ('pinned' in it || 'tag' in it || 'id' in it))) k.type = 'tips';
      else k.type = 'rules';
      repairs.push(`自动识别知识库类型: ${k.type}`);
    }

    if (typeof k.tags === 'string') {
      k.tags = k.tags.split(/[,，]/).map(s => s.trim()).filter(Boolean);
      repairs.push('自动转换 tags 为数组');
    } else if (Array.isArray(k.tags)) {
      k.tags = k.tags.map(s => String(s || '').trim()).filter(Boolean);
    }
    if (k.pinned !== undefined) k.pinned = Boolean(k.pinned);
    if (k.source !== undefined) k.source = String(k.source || '').trim();

    if (k.type === 'tips') {
      const canonicalTipsId = typeof kbTipsId === 'function'
        ? kbTipsId(mod)
        : ('KB-' + (MODULE_PREFIX[mod] || 'W') + '-TIPS');
      if (k.id !== canonicalTipsId) {
        k.id = canonicalTipsId;
        repairs.push(`归并至标准技巧流 ID: ${canonicalTipsId}`);
      }
      if (!k.title) k.title = '💡 随手技巧流';
      const now = getNowIso();
      const rawItems = Array.isArray(k.items) ? k.items : [];
      k.items = rawItems.map((it, idx) => {
        if (typeof it === 'string') {
          const txt = it.trim();
          return txt ? { id: `tip_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`, text: txt, tone: 'good', pinned: false, updatedAt: now } : null;
        }
        if (it && typeof it === 'object' && String(it.text || '').trim()) {
          const out = {
            id: (typeof it.id === 'string' && it.id.trim()) ? it.id.trim() : `tip_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            text: String(it.text).trim(),
            tone: it.tone === 'muted' ? 'muted' : 'good',
            pinned: Boolean(it.pinned),
            updatedAt: it.updatedAt || now
          };
          if (it.tag && String(it.tag).trim()) out.tag = String(it.tag).trim();
          if (it.source && String(it.source).trim()) out.source = String(it.source).trim();
          return out;
        }
        return null;
      }).filter(Boolean);
      return { kb: k, repairs };
    }

    if (k.type === 'note') {
      k.body = String(k.body || '').trim();
      if (!k.body && Array.isArray(k.items) && k.items.length) {
        k.body = k.items.map(it => '- ' + (typeof it === 'object' ? (it.text || '') : String(it || ''))).join('\n');
        repairs.push('从 items 自动补全 note.body');
      }
    }

    const expectedKbPrefix = MODULE_PREFIX[mod] || 'W';
    if (!k.id || !String(k.id).trim()) {
      k.id = allocateNextKbId(mod, usedKbIds);
      repairs.push(`自动分配知识库 ID: ${k.id}`);
    } else {
      const trimmedKbId = String(k.id).trim();
      const kbIdMatch = trimmedKbId.match(/^KB-([WSLR])-(?:\d{2,}|TIPS)$/);
      if (!kbIdMatch || kbIdMatch[1] !== expectedKbPrefix) {
        k.id = allocateNextKbId(mod, usedKbIds);
        repairs.push(`非法/跨模块知识库 ID "${trimmedKbId}" 已自动重分配为合规 ID: ${k.id}`);
      } else {
        k.id = trimmedKbId;
      }
    }
    if (!k.title) {
      k.title = k.type === 'note' ? `${mod.toUpperCase()} 专题笔记` : `${mod.toUpperCase()} 核心归纳`;
      repairs.push('自动补全专题 title');
    }
    return { kb: k, repairs };
  }

  // =========================================================================
  // 9C. Smart Multi-Format Importer Modal & Similarity Dedup Preview Card
  // =========================================================================
  const pasteModal = document.getElementById('paste-modal');
  const pasteInput = document.getElementById('paste-json-input');
  const pasteModSel = document.getElementById('paste-target-module');
  const pastePreviewBox = document.getElementById('paste-preview-box');
  const btnApplyPaste = document.getElementById('btn-apply-paste');

  let importPreviewState = null;
  let pasteModalActiveTab = 'import';

  function switchPasteModalTab(tabName) {
    const target = tabName === 'prompts' ? 'prompts' : 'import';
    pasteModalActiveTab = target;
    if (!pasteModal) return;
    pasteModal.querySelectorAll('[data-paste-tab]').forEach(btn => {
      const active = btn.dataset.pasteTab === target;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const paneImport = document.getElementById('paste-pane-import') || pasteModal.querySelector('[data-paste-pane="import"]');
    const panePrompts = document.getElementById('paste-pane-prompts') || pasteModal.querySelector('[data-paste-pane="prompts"]');
    const footImport = document.getElementById('paste-foot-import');
    const footPrompts = document.getElementById('paste-foot-prompts');
    if (paneImport) paneImport.style.display = target === 'import' ? '' : 'none';
    if (panePrompts) panePrompts.style.display = target === 'prompts' ? '' : 'none';
    if (footImport) footImport.style.display = target === 'import' ? '' : 'none';
    if (footPrompts) footPrompts.style.display = target === 'prompts' ? '' : 'none';
    if (!footImport && !footPrompts) {
      if (btnApplyPaste) btnApplyPaste.style.display = target === 'import' ? '' : 'none';
      const btnCopyPs = document.getElementById('btn-ps-copy');
      if (btnCopyPs) btnCopyPs.style.display = target === 'prompts' ? '' : 'none';
    }
    if (target === 'prompts' && typeof renderPromptStudio === 'function') {
      renderPromptStudio();
    }
  }
  if (typeof window !== 'undefined') window.switchPasteModalTab = switchPasteModalTab;

  function resetImportPreview() {
    importPreviewState = null;
    if (pastePreviewBox) {
      pastePreviewBox.style.display = 'none';
      pastePreviewBox.innerHTML = '';
    }
    if (btnApplyPaste) {
      btnApplyPaste.disabled = false;
      btnApplyPaste.textContent = '解析 / 确认写入笔记本';
    }
  }

  function openPasteModal(prefillText, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const targetTab = o.tab === 'prompts' ? 'prompts' : 'import';
    resetImportPreview();
    if (typeof closeQuickEntryMenu === 'function') closeQuickEntryMenu();
    if (pasteModSel) {
      pasteModSel.value = 'auto';
    }
    if (typeof prefillText === 'string' && pasteInput) {
      pasteInput.value = prefillText;
    }
    switchPasteModalTab(targetTab);
    if (pasteModal) pasteModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
    if (targetTab === 'import') {
      setTimeout(() => { try { if (pasteInput) pasteInput.focus(); } catch (e) {} }, 25);
    }
  }

  function closePasteModal() {
    if (pasteModal) pasteModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  function getFeedbackTargetOptions(data, modHint) {
    const opts = [];
    const prefMod = modHint === 'writing' ? 'writing' : 'speaking';
    data.notes.filter(n => n.module === prefMod).forEach(n => {
      opts.push({ id: n.id, label: `${n.id} · ${n.title}` });
    });
    const starters = prefMod === 'writing' ? WRITING_ESSAY_STARTERS : SPEAKING_STARTER_CARDS;
    starters.forEach(s => {
      if (!opts.some(o => o.id === s.id)) opts.push({ id: s.id, label: `${s.id} · ${s.title}` });
    });
    // Also allow the other productive skill notes
    const otherMod = prefMod === 'writing' ? 'speaking' : 'writing';
    data.notes.filter(n => n.module === otherMod).forEach(n => {
      opts.push({ id: n.id, label: `[${otherMod}] ${n.id} · ${n.title}` });
    });
    return opts;
  }

  function analyzeImportPayload(rawText, mdModeOverride, bulletModeOverride) {
    const raw = String(rawText || '').trim();
    if (!raw) return { ok: false, error: '请先粘贴 JSON、Markdown 表格、CSV 词单或考官评语内容' };

    const data = getMergedData();
    const selMod = pasteModSel ? pasteModSel.value : 'auto';
    const fallbackMod = selMod === 'auto'
      ? (MODULE_ORDER.includes(currentModule) ? currentModule : 'writing')
      : selMod;
    const today = getTodayIso();
    const usedNoteIds = new Set(data.notes.map(n => n.id));
    const usedKbIds = new Set(data.knowledge.map(k => k.id));
    (localState.deletedKnowledgeIds || []).forEach(id => usedKbIds.add(id));
    ((baseData.meta && baseData.meta.deletedKnowledgeIds) || []).forEach(id => usedKbIds.add(id));

    const existingTipsByMod = {};
    MODULE_ORDER.forEach(m => {
      const tc = typeof getTipsCard === 'function' ? getTipsCard(data, m) : null;
      existingTipsByMod[m] = (tc && Array.isArray(tc.items)) ? [...tc.items] : [];
    });

    const items = [];
    const globalRepairs = [];
    let format = '';
    let mdTableInfo = null;
    let uidSeq = 1;

    const pushTipItem = (tipObj, extraRepairs) => {
      const mod = inferModuleFromObj({ module: tipObj.mod || tipObj.module }, fallbackMod);
      const text = sanitizeTerms(String(tipObj.text || '').trim());
      if (!text) return;
      const cleanTip = {
        mod,
        id: (typeof tipObj.id === 'string' && tipObj.id.trim()) ? tipObj.id.trim() : '',
        text,
        tone: tipObj.tone === 'muted' ? 'muted' : 'good',
        tag: sanitizeTerms(String(tipObj.tag || '').trim()),
        source: sanitizeTerms(String(tipObj.source || '').trim()),
        pinned: Boolean(tipObj.pinned),
        updatedAt: tipObj.updatedAt || getNowIso()
      };
      const pool = existingTipsByMod[mod] || [];
      const dup = findBestTipDuplicate(cleanTip.text, pool);
      if (!dup) {
        pool.push({ id: cleanTip.id || ('pending_' + uidSeq), text: cleanTip.text });
        existingTipsByMod[mod] = pool;
      }
      items.push({
        uid: 'imp-' + (uidSeq++),
        kind: 'tip',
        data: cleanTip,
        repairs: Array.isArray(extraRepairs) ? extraRepairs : [],
        duplicate: dup ? {
          existing: dup.existing,
          pct: dup.pct,
          reason: dup.reason,
          labelExisting: `${typeof kbTipsId === 'function' ? kbTipsId(mod) : ('KB-' + (MODULE_PREFIX[mod] || 'W') + '-TIPS')} 已有便签`,
          snippetExisting: String(dup.existing.text || '').slice(0, 120),
          snippetIncoming: cleanTip.text.slice(0, 120)
        } : null,
        action: dup ? 'skip' : 'import'
      });
    };

    const pushNoteItem = rawN => {
      const { note, embeddedFeedback, repairs } = normalizeIncomingNote(rawN, fallbackMod, usedNoteIds, today);
      const dup = findBestNoteDuplicate(note, data.notes);
      items.push({
        uid: 'imp-' + (uidSeq++),
        kind: 'note',
        data: note,
        embeddedFeedback,
        repairs,
        duplicate: dup ? {
          existing: dup.existing,
          pct: dup.pct,
          reason: dup.reason,
          labelExisting: `${dup.existing.id} · ${dup.existing.title}`,
          snippetExisting: String(dup.existing.prompt || dup.existing.title || '').slice(0, 120),
          snippetIncoming: String(note.prompt || note.title || '').slice(0, 120)
        } : null,
        action: dup ? 'skip' : 'import'
      });
    };

    const pushKbItem = rawK => {
      const { kb, repairs } = normalizeIncomingKb(rawK, fallbackMod, usedKbIds);
      if (kb.type === 'tips') {
        (kb.items || []).forEach((t, idx) => {
          pushTipItem({ ...t, mod: kb.module }, idx === 0 ? repairs : []);
        });
        return;
      }
      const dup = findBestKbDuplicate(kb, data.knowledge);
      items.push({
        uid: 'imp-' + (uidSeq++),
        kind: 'kb',
        data: kb,
        repairs,
        duplicate: dup ? {
          existing: dup.existing,
          pct: dup.pct,
          reason: dup.reason,
          labelExisting: `${dup.existing.id} · ${dup.existing.title}`,
          snippetExisting: (dup.existing.headers ? dup.existing.headers.join(' | ') : (dup.existing.body || dup.existing.subtitle || dup.existing.title || '')).slice(0, 120),
          snippetIncoming: (kb.headers ? kb.headers.join(' | ') : (kb.body || kb.subtitle || kb.title || '')).slice(0, 120)
        } : null,
        action: dup ? 'skip' : 'import'
      });
    };

    const seenBatchVocab = new Set();
    const pushVocabItem = vObj => {
      const mod = inferModuleFromObj({ module: vObj.mod }, fallbackMod);
      const wClean = sanitizeTerms(String(vObj.w || '').trim());
      const mClean = sanitizeTerms(String(vObj.m || '').trim());
      const clean = {
        mod,
        tier: normalizeVocabTier(vObj.tier || vObj.t || 'T1'),
        w: wClean,
        m: mClean,
        k: normalizeVocabKind(vObj.k, wClean),
        tip: sanitizeTerms(String(vObj.tip || '').trim())
      };
      if (!clean.w || !clean.m) return;
      const batchKey = `${mod}|${clean.w.toLowerCase()}`;
      if (seenBatchVocab.has(batchKey)) {
        globalRepairs.push(`自动合并同批次重复词条：${clean.w}`);
        return;
      }
      seenBatchVocab.add(batchKey);
      const dup = findExistingPackWord(mod, clean.w, data.packs);
      items.push({
        uid: 'imp-' + (uidSeq++),
        kind: 'vocab',
        data: clean,
        repairs: [],
        duplicate: dup ? {
          existing: dup.existing,
          packId: dup.packId,
          pct: 100,
          reason: dup.reason,
          labelExisting: `${dup.packId} · ${dup.existing.w}`,
          snippetExisting: `${dup.existing.w} — ${dup.existing.m}`,
          snippetIncoming: `${clean.w} — ${clean.m}`
        } : null,
        action: dup ? 'skip' : 'import'
      });
    };

    const pushFeedbackItem = fbObj => {
      const targetOpts = getFeedbackTargetOptions(data, fbObj.modHint);
      const defaultTid = fbObj.topicId || (targetOpts[0] ? targetOpts[0].id : 'S-STARTER-P2');
      items.push({
        uid: 'imp-' + (uidSeq++),
        kind: 'feedback',
        data: { ...fbObj, topicId: defaultTid },
        repairs: [],
        duplicate: null,
        action: 'import'
      });
    };

    // Priority 1: Tolerant JSON
    const jsonTry = tryParseTolerantJson(raw);
    if (jsonTry.ok && jsonTry.value && typeof jsonTry.value === 'object') {
      format = 'JSON';
      jsonTry.repairs.forEach(r => globalRepairs.push(r));
      const parsed = jsonTry.value;

      const routeObject = obj => {
        if (!obj || typeof obj !== 'object') return;
        if (Array.isArray(obj.notes)) obj.notes.forEach(pushNoteItem);
        if (Array.isArray(obj.knowledge)) obj.knowledge.forEach(pushKbItem);
        if (Array.isArray(obj.packs)) {
          obj.packs.forEach(pk => {
            const expanded = typeof expandPack === 'function' ? expandPack(pk) : pk;
            const pkMod = inferModuleFromObj(expanded, fallbackMod);
            (expanded.items || []).forEach(it => pushVocabItem({ ...it, mod: pkMod, tier: it.t || expanded.tier || 'T1' }));
          });
        }
        if (obj.notes || obj.knowledge || obj.packs) return;

        if (isFeedbackPayload(obj)) {
          pushFeedbackItem(normalizeExaminerFeedbackObj(obj, fallbackMod));
        } else if (obj.type === 'table' || obj.type === 'rules' || obj.type === 'note' || obj.type === 'tips' || (Array.isArray(obj.headers) && Array.isArray(obj.rows)) || (typeof obj.body === 'string' && obj.body.trim() && !obj.prompt && !obj.writingVersions)) {
          pushKbItem(obj);
        } else if (Array.isArray(obj.items) && obj.items.length && (typeof obj.items[0] === 'object' && obj.items[0] && (obj.items[0].w || Array.isArray(obj.items[0])))) {
          const expanded = typeof expandPack === 'function' ? expandPack(obj) : obj;
          const pkMod = inferModuleFromObj(expanded, fallbackMod);
          (expanded.items || []).forEach(it => pushVocabItem({ ...it, mod: pkMod, tier: it.t || expanded.tier || 'T1' }));
        } else if (obj.w && obj.m) {
          pushVocabItem({ ...obj, mod: inferModuleFromObj(obj, fallbackMod) });
        } else {
          pushNoteItem(obj);
        }
      };

      if (Array.isArray(parsed)) parsed.forEach(routeObject);
      else routeObject(parsed);
    }

    // Priority 2: Markdown Table
    if (!items.length) {
      const mdTbl = tryParseMarkdownTable(raw);
      if (mdTbl) {
        format = 'Markdown 表格';
        mdTableInfo = mdTbl;
        const asVocab = mdModeOverride ? mdModeOverride === 'vocab' : mdTbl.looksLikeVocab;
        if (asVocab) {
          const cm = mdTbl.colMap || detectVocabTableColumns(mdTbl.headers);
          const wIdx = cm.wIdx >= 0 ? cm.wIdx : 0;
          const mIdx = cm.mIdx >= 0 ? cm.mIdx : (wIdx === 0 ? 1 : 0);
          const kIdx = cm.kIdx;
          const tIdx = cm.tIdx;
          let tipIdx = cm.tipIdx;
          if (tipIdx < 0) {
            for (let ci = 0; ci < mdTbl.headers.length; ci++) {
              if (ci !== wIdx && ci !== mIdx && ci !== kIdx && ci !== tIdx) {
                tipIdx = ci;
                break;
              }
            }
          }
          mdTbl.rows.forEach(r => {
            const wVal = r[wIdx] || '';
            const mVal = r[mIdx] || '';
            const kVal = kIdx >= 0 ? (r[kIdx] || '') : '';
            let tVal = tIdx >= 0 ? (r[tIdx] || '') : '';
            let tipVal = tipIdx >= 0 ? (r[tipIdx] || '') : '';
            if (tIdx < 0 && tipVal && /^T[1-4]$/i.test(tipVal.trim())) {
              tVal = tipVal.trim();
              tipVal = '';
            }
            pushVocabItem({
              mod: fallbackMod,
              w: wVal,
              m: mVal,
              k: kVal,
              tip: tipVal,
              tier: tVal || 'T1'
            });
          });
        } else {
          pushKbItem({
            module: fallbackMod,
            type: 'table',
            title: mdTbl.title,
            headers: mdTbl.headers,
            rows: mdTbl.rows
          });
        }
      }
    }

    // Priority 3: Plain-text / Markdown Examiner Feedback (guard bullet lists lacking >= 2 IELTS criterion scores!)
    const criterionMatches = new Set();
    const criterionRe = /\b(FC|LR|GRA|PR|TR|TA|CC)\s*[:：=]?\s*[1-9](?:\.5)?\b/gi;
    let cMatch;
    while ((cMatch = criterionRe.exec(raw)) !== null) {
      criterionMatches.add(cMatch[1].toUpperCase());
    }
    const explicitCriterionCount = criterionMatches.size;
    const hasExplicitScores = explicitCriterionCount > 0 || /\b(?:Overall|Band)\s*[:：=]\s*[1-9](?:\.5)?\b/i.test(raw);
    const bulletTipsPreview = tryParseBulletListTips(raw, fallbackMod);
    const isMultiLineBulletList = bulletTipsPreview.length >= 2;
    const looksLikeFeedback = isMultiLineBulletList
      ? (explicitCriterionCount >= 2)
      : (bulletTipsPreview.length === 1
        ? (explicitCriterionCount >= 2)
        : (hasExplicitScores || (/考官|总评|评语|提分建议|流利度|词汇多样性|语法准确/.test(raw) && !raw.includes('\t'))));
    if (!items.length && looksLikeFeedback) {
      const fb = parseExaminerFeedbackText(raw, fallbackMod);
      if (fb) {
        format = '第三方考官评语';
        pushFeedbackItem(fb);
      }
    }

    // Priority 4: Plain Markdown Bullet / Numbered Tips List -> let user decide single vs card vs split (default: single complete tip!)
    let bulletListInfo = null;
    let resolvedBulletMode = null;
    if (!items.length && bulletTipsPreview.length) {
      bulletListInfo = { count: bulletTipsPreview.length };
      resolvedBulletMode = bulletModeOverride || (bulletTipsPreview.length > 1 ? 'single-tip' : 'split-tips');
      if (resolvedBulletMode === 'split-tips') {
        format = 'Markdown 技巧清单（按行拆分）';
        bulletTipsPreview.forEach(t => pushTipItem(t));
      } else if (resolvedBulletMode === 'note-card') {
        format = 'Markdown 专题笔记卡';
        const firstLineClean = stripRich(bulletTipsPreview[0].text || '').slice(0, 32) || `${fallbackMod.toUpperCase()} 笔记整理`;
        pushKbItem({
          module: fallbackMod,
          type: 'note',
          title: firstLineClean,
          body: sanitizeTerms(raw),
          source: '智能导入笔记'
        });
      } else {
        format = 'Markdown 完整便签（不拆分）';
        pushTipItem({
          mod: fallbackMod,
          text: sanitizeTerms(raw),
          tone: 'good',
          pinned: false,
          tag: '',
          source: '智能导入笔记'
        });
      }
    }

    // Priority 5: CSV / TSV / Line-separated vocab
    if (!items.length) {
      const vLines = tryParseVocabLines(raw, fallbackMod);
      if (vLines.length) {
        format = 'CSV / 词单';
        vLines.forEach(pushVocabItem);
      }
    }

    if (!items.length) {
      return {
        ok: false,
        error: '暂无法直接解析该文本为结构化数据。若为复杂长文档，可点击上方「📋 带原文复制转 JSON 提示词」发给任意 AI 转换后再贴回！'
      };
    }

    return {
      ok: true,
      rawText: raw,
      format,
      mdTableInfo,
      mdMode: mdTableInfo ? (mdModeOverride || (mdTableInfo.looksLikeVocab ? 'vocab' : 'kb')) : null,
      bulletListInfo,
      bulletMode: resolvedBulletMode,
      globalRepairs,
      items,
      secondConfirmed: false
    };
  }

  function renderImportPreviewCard() {
    if (!pastePreviewBox || !importPreviewState) return;
    const st = importPreviewState;
    const data = getMergedData();

    const cleanItems = st.items.filter(it => !it.duplicate);
    const dupItems = st.items.filter(it => Boolean(it.duplicate));
    const allRepairs = [...st.globalRepairs];
    st.items.forEach(it => (it.repairs || []).forEach(r => allRepairs.push(`${it.data.id || it.data.w || '条目'}: ${r}`)));
    const riskyDups = dupItems.filter(it => it.action === 'merge' || it.action === 'keep');
    const willWriteCount = cleanItems.length + riskyDups.length;

    const kindBadge = k => ({ note: '📝 笔记', kb: '📚 知识库', tip: '💡 随手便签', vocab: '📦 词条', feedback: '📌 考官评语' }[k] || k);

    const mdToggleHtml = st.mdTableInfo ? `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;">
        <span>Markdown 表格入库目标：</span>
        <button type="button" class="goal-chip ${st.mdMode === 'vocab' ? 'active' : ''}" data-md-mode="vocab">📦 自定义词袋 (${st.mdTableInfo.rows.length} 词)</button>
        <button type="button" class="goal-chip ${st.mdMode === 'kb' ? 'active' : ''}" data-md-mode="kb">📚 知识库表格卡片</button>
      </div>
    ` : (st.bulletListInfo && st.bulletListInfo.count > 1 ? `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;">
        <span>多行清单保存方式（由你决定）：</span>
        <button type="button" class="goal-chip ${st.bulletMode === 'single-tip' ? 'active' : ''}" data-bullet-mode="single-tip">💡 保留为 1 条完整便签</button>
        <button type="button" class="goal-chip ${st.bulletMode === 'note-card' ? 'active' : ''}" data-bullet-mode="note-card">📝 存为 1 张专题笔记卡</button>
        <button type="button" class="goal-chip ${st.bulletMode === 'split-tips' ? 'active' : ''}" data-bullet-mode="split-tips">✂️ 按行拆分为 ${st.bulletListInfo.count} 条便签</button>
      </div>
    ` : '');

    const repairsHtml = allRepairs.length ? `
      <details style="font-size:12px;background:var(--ochre-bg);border:1px solid var(--ochre-border);border-radius:7px;padding:6px 10px;">
        <summary style="cursor:pointer;font-weight:600;color:var(--ochre);">🟡 查看 ${allRepairs.length} 项自动容错修复明细</summary>
        <ul style="margin:5px 0 0 18px;line-height:1.55;color:var(--ink-muted);">
          ${allRepairs.slice(0, 20).map(r => `<li>${escapeHtml(r)}</li>`).join('')}
        </ul>
      </details>
    ` : '';

    const cleanListHtml = cleanItems.length ? `
      <div style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto;">
        ${cleanItems.slice(0, 30).map(it => {
          if (it.kind === 'feedback') {
            const opts = getFeedbackTargetOptions(data, it.data.modHint);
            return `
              <div style="padding:8px 10px;border-radius:7px;background:var(--paper);border:1px solid var(--accent-border);font-size:12.5px;display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span><strong>📌 第三方考官评语</strong> · ${escapeHtml(it.data.source || '')}</span>
                  <select class="filter-select" data-fb-target="${escapeHtml(it.uid)}" style="padding:3px 8px;font-size:12px;">
                    ${opts.map(o => `<option value="${escapeHtml(o.id)}" ${o.id === it.data.topicId ? 'selected' : ''}>挂载至：${escapeHtml(o.label)}</option>`).join('')}
                  </select>
                </div>
                <div style="color:var(--ink-muted);">${escapeHtml((it.data.summary || '').slice(0, 120))}</div>
              </div>
            `;
          }
          const titleStr = it.kind === 'vocab'
            ? `${it.data.w} — ${it.data.m} (${it.data.mod}/${it.data.tier})`
            : (it.kind === 'tip'
              ? `[${it.data.mod}] ${it.data.pinned ? '📌 ' : ''}${stripRich(it.data.text).slice(0, 72)}${it.data.tag ? ` (#${it.data.tag})` : ''}`
              : `${it.data.id} · [${it.data.module}] ${it.data.title}`);
          return `
            <div style="padding:6px 10px;border-radius:7px;background:var(--paper);border:1px solid var(--line-soft);font-size:12.5px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span><strong>${kindBadge(it.kind)}</strong> ${escapeHtml(titleStr)}</span>
              <span style="color:var(--accent-deep);font-size:11.5px;font-weight:700;">✅ 将新增</span>
            </div>
          `;
        }).join('')}
        ${cleanItems.length > 30 ? `<div style="font-size:11.5px;color:var(--ink-faint);">…其余 ${cleanItems.length - 30} 条已折叠显示，提交时将全部写入</div>` : ''}
      </div>
    ` : '';

    const dupCardsHtml = dupItems.length ? `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:12.5px;font-weight:700;color:var(--clay);">⚠️ 检测到 ${dupItems.length} 条疑似重复内容（已默认选「跳过防题目爆炸」，请逐条比对）：</div>
        ${dupItems.map(it => {
          const d = it.duplicate;
          const incLabel = it.kind === 'vocab'
            ? `${it.data.w} (${it.data.mod})`
            : (it.kind === 'tip'
              ? `[${it.data.mod}] 随手便签`
              : `${it.data.id} · ${it.data.title}`);
          return `
            <div style="padding:10px 12px;border-radius:8px;background:var(--clay-bg);border:1px solid var(--clay-border);display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:12.5px;">
                <strong>${kindBadge(it.kind)} 相似度 ${d.pct}% · ${escapeHtml(d.reason)}</strong>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <button type="button" class="goal-chip ${it.action === 'skip' ? 'active' : ''}" data-dup-uid="${escapeHtml(it.uid)}" data-dup-act="skip">跳过（默认防重复）</button>
                  <button type="button" class="goal-chip ${it.action === 'merge' ? 'active' : ''}" data-dup-uid="${escapeHtml(it.uid)}" data-dup-act="merge">覆盖合并旧题</button>
                  ${it.kind !== 'vocab' ? `<button type="button" class="goal-chip ${it.action === 'keep' ? 'active' : ''}" data-dup-uid="${escapeHtml(it.uid)}" data-dup-act="keep">仍作为新题导入</button>` : ''}
                </div>
              </div>
              <div class="compare-grid" style="gap:8px;">
                <div class="compare-col" style="padding:8px 10px;font-size:12px;">
                  <div class="mini-label" style="margin-bottom:2px;">已有条目：${escapeHtml(d.labelExisting)}</div>
                  <div style="color:var(--ink-muted);line-height:1.5;">${escapeHtml(d.snippetExisting)}</div>
                </div>
                <div class="compare-col" style="padding:8px 10px;font-size:12px;">
                  <div class="mini-label" style="margin-bottom:2px;color:var(--clay);">待导入条目：${escapeHtml(incLabel)}</div>
                  <div style="color:var(--ink);line-height:1.5;">${escapeHtml(d.snippetIncoming)}</div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    const secondConfirmHtml = riskyDups.length ? `
      <label style="display:flex;align-items:flex-start;gap:8px;padding:10px 12px;border-radius:8px;background:var(--ochre-bg);border:1.5px solid var(--ochre);font-size:12.5px;color:var(--ink);cursor:pointer;">
        <input type="checkbox" id="paste-second-confirm" ${st.secondConfirmed ? 'checked' : ''} style="margin-top:3px;">
        <span><strong>⚠️ 重复写入二次确认（必填）：</strong>我已逐条比对上述 <strong>${riskyDups.length}</strong> 条疑似重复内容的左右差异，确认执行「覆盖合并旧题 / 仍作为新题导入」。</span>
      </label>
    ` : '';

    pastePreviewBox.style.display = 'flex';
    pastePreviewBox.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;padding:12px 14px;border-radius:9px;background:var(--subtle);border:1px solid var(--line-strong);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <strong style="font-size:13.5px;">🩺 导入体检预览卡 · 识别格式：${escapeHtml(st.format)}</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11.5px;">
            <span class="srs-pill p-solid">✅ 识别合规 ${cleanItems.length} 条</span>
            ${allRepairs.length ? `<span class="srs-pill p-fuzzy">🟡 自动修复 ${allRepairs.length} 项</span>` : ''}
            ${dupItems.length ? `<span class="srs-pill p-weak">⚠️ 疑似重复 ${dupItems.length} 条</span>` : ''}
          </div>
        </div>
        ${mdToggleHtml}
        ${repairsHtml}
        ${cleanListHtml}
        ${dupCardsHtml}
        ${secondConfirmHtml}
      </div>
    `;

    if (btnApplyPaste) {
      const blockedByConfirm = riskyDups.length > 0 && !st.secondConfirmed;
      btnApplyPaste.disabled = blockedByConfirm;
      btnApplyPaste.textContent = willWriteCount > 0
        ? (blockedByConfirm ? '请先勾选上方二次确认' : `确认写入 ${willWriteCount} 条（跳过 ${dupItems.length - riskyDups.length} 条重复）`)
        : '全部重复项已跳过（无新条目写入）';
    }

    // Bind preview card interactions
    pastePreviewBox.querySelectorAll('[data-md-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = analyzeImportPayload(st.rawText, btn.dataset.mdMode);
        if (res.ok) {
          importPreviewState = res;
          renderImportPreviewCard();
        }
      });
    });
    pastePreviewBox.querySelectorAll('[data-bullet-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = analyzeImportPayload(st.rawText, null, btn.dataset.bulletMode);
        if (res.ok) {
          importPreviewState = res;
          renderImportPreviewCard();
        }
      });
    });
    pastePreviewBox.querySelectorAll('[data-dup-uid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = st.items.find(x => x.uid === btn.dataset.dupUid);
        if (!target) return;
        target.action = btn.dataset.dupAct;
        st.secondConfirmed = false;
        renderImportPreviewCard();
      });
    });
    pastePreviewBox.querySelectorAll('[data-fb-target]').forEach(sel => {
      sel.addEventListener('change', () => {
        const target = st.items.find(x => x.uid === sel.dataset.fbTarget);
        if (target) target.data.topicId = sel.value;
      });
    });
    const scBox = document.getElementById('paste-second-confirm');
    if (scBox) {
      scBox.addEventListener('change', () => {
        st.secondConfirmed = scBox.checked;
        renderImportPreviewCard();
      });
    }
  }

  function mergeKbCardData(existing, incoming) {
    if (!existing || typeof existing !== 'object') return { ...incoming };
    const merged = { ...existing };
    const mergeTags = (a, b) => Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].filter(Boolean)));
    const combinedTags = mergeTags(existing.tags, incoming.tags);
    if (combinedTags.length) merged.tags = combinedTags;
    if (existing.pinned || incoming.pinned) merged.pinned = true;
    if (incoming.subtitle) merged.subtitle = incoming.subtitle;
    if (incoming.source) merged.source = incoming.source;

    if (existing.type === 'table' && incoming.type === 'table') {
      const exHeaders = Array.isArray(existing.headers) ? existing.headers : [];
      const incHeaders = Array.isArray(incoming.headers) ? incoming.headers : [];
      if (exHeaders.length > 0 && exHeaders.length === incHeaders.length) {
        const exRows = (Array.isArray(existing.rows) ? existing.rows : []).map(r => (Array.isArray(r) ? [...r] : []));
        const rowSig = r => (Array.isArray(r) ? r : []).map(c => normalizeSimText(c)).join('\u001f');
        const seen = new Set(exRows.map(rowSig));
        (Array.isArray(incoming.rows) ? incoming.rows : []).forEach(r => {
          if (!Array.isArray(r)) return;
          const sig = rowSig(r);
          if (sig && !seen.has(sig)) {
            seen.add(sig);
            exRows.push([...r]);
          }
        });
        merged.rows = exRows;
        merged.id = existing.id;
        merged.module = existing.module;
        return merged;
      }
    } else if (existing.type === 'rules' && incoming.type === 'rules') {
      const exItems = (Array.isArray(existing.items) ? existing.items : []).map(it => (it && typeof it === 'object' ? { ...it } : it));
      const itemSig = it => normalizeSimText((it && typeof it === 'object') ? it.text : String(it || ''));
      const seenTxt = new Set(exItems.map(itemSig).filter(Boolean));
      (Array.isArray(incoming.items) ? incoming.items : []).forEach(it => {
        const sig = itemSig(it);
        if (sig && !seenTxt.has(sig)) {
          seenTxt.add(sig);
          exItems.push(it && typeof it === 'object' ? { ...it } : it);
        }
      });
      merged.items = exItems;
      merged.id = existing.id;
      merged.module = existing.module;
      return merged;
    }

    // Fallback (e.g. type === 'note' or different column layouts): preserve existing ID & module
    Object.keys(incoming || {}).forEach(key => {
      if (key === 'id' || key === 'module' || key === 'tags' || key === 'pinned') return;
      const val = incoming[key];
      if (val !== undefined && val !== null && val !== '' && !(Array.isArray(val) && !val.length)) {
        merged[key] = val;
      }
    });
    merged.id = existing.id;
    merged.module = existing.module;
    return merged;
  }

  function isDeletedCustomWordEntryMatch(entry, mod, lowWord) {
    if (!entry) return false;
    if (typeof entry === 'string') {
      const low = entry.trim().toLowerCase();
      return low === `${mod}::${lowWord}` || low === `${mod}|${lowWord}`;
    }
    return entry.mod === mod && String(entry.w || '').trim().toLowerCase() === lowWord;
  }

  function commitImportPreview() {
    if (!importPreviewState) return;
    const st = importPreviewState;
    const dupItems = st.items.filter(it => Boolean(it.duplicate));
    const riskyDups = dupItems.filter(it => it.action === 'merge' || it.action === 'keep');
    if (riskyDups.length > 0 && !st.secondConfirmed) {
      showToast('请先勾选「重复写入二次确认」后再提交！');
      return;
    }

    const data = getMergedData();
    const usedNoteIds = new Set(data.notes.map(n => n.id));
    const usedKbIds = new Set(data.knowledge.map(k => k.id));
    (localState.deletedKnowledgeIds || []).forEach(id => usedKbIds.add(id));
    ((baseData.meta && baseData.meta.deletedKnowledgeIds) || []).forEach(id => usedKbIds.add(id));
    const today = getTodayIso();

    let addedNotes = 0;
    let mergedNotes = 0;
    let addedKbs = 0;
    let addedTips = 0;
    let addedVocab = 0;
    let addedFeedbacks = 0;
    let skippedCount = 0;
    let lastMod = null;
    let lastView = null;

    st.items.forEach(it => {
      if (it.action === 'skip') { skippedCount++; return; }

      if (it.kind === 'note') {
        const n = { ...it.data };
        if (it.action === 'merge' && it.duplicate && it.duplicate.existing) {
          const ex = it.duplicate.existing;
          const prevEdited = (localState.editedNotes && localState.editedNotes[ex.id]) || null;
          const mergedNote = {
            ...ex,
            ...n,
            id: ex.id,
            module: ex.module,
            updatedAt: typeof nextMonotonicIso === 'function'
              ? nextMonotonicIso(ex && ex.updatedAt, prevEdited && prevEdited.updatedAt, n && n.updatedAt)
              : getNowIso()
          };
          const addIdx = (localState.addedNotes || []).findIndex(x => x.id === ex.id);
          if (addIdx >= 0) localState.addedNotes[addIdx] = mergedNote;
          localState.editedNotes[ex.id] = mergedNote;
          if (it.embeddedFeedback && typeof saveExaminerFeedback === 'function') {
            saveExaminerFeedback(ex.id, it.embeddedFeedback, {
              slotKey: it.embeddedFeedback.slotKey,
              scope: it.embeddedFeedback.scope
            });
          }
          mergedNotes++;
          lastMod = ex.module;
          lastView = 'notes';
        } else {
          if (usedNoteIds.has(n.id)) {
            n.id = allocateNextNoteId(n.module, usedNoteIds);
          } else {
            usedNoteIds.add(n.id);
          }
          localState.addedNotes.push(n);
          if (it.embeddedFeedback && typeof saveExaminerFeedback === 'function') {
            saveExaminerFeedback(n.id, it.embeddedFeedback, {
              slotKey: it.embeddedFeedback.slotKey,
              scope: it.embeddedFeedback.scope
            });
          }
          addedNotes++;
          lastMod = n.module;
          lastView = 'notes';
        }
      } else if (it.kind === 'kb') {
        let k = { ...it.data };
        if (it.action === 'merge' && it.duplicate && it.duplicate.existing) {
          k = mergeKbCardData(it.duplicate.existing, k);
        } else if (usedKbIds.has(k.id)) {
          k.id = allocateNextKbId(k.module, usedKbIds);
        } else {
          usedKbIds.add(k.id);
        }
        if (typeof saveKbCard === 'function') {
          saveKbCard(k);
        } else {
          localState.addedKnowledge = (localState.addedKnowledge || []).filter(x => x.id !== k.id);
          localState.addedKnowledge.push(k);
        }
        addedKbs++;
        lastMod = k.module;
        if (!lastView) lastView = 'kb';
      } else if (it.kind === 'tip') {
        const t = { ...it.data };
        if (it.action === 'merge' && it.duplicate && it.duplicate.existing && it.duplicate.existing.id) {
          t.id = it.duplicate.existing.id;
        }
        if (typeof upsertQuickTip === 'function') {
          upsertQuickTip(t.mod, t);
          addedTips++;
          lastMod = t.mod;
          if (!lastView) lastView = 'kb';
        }
      } else if (it.kind === 'vocab') {
        const v = it.data;
        const low = String(v.w || '').trim().toLowerCase();
        localState.customWords = (localState.customWords || []).filter(cw => !(cw && cw.mod === v.mod && String(cw.w || '').trim().toLowerCase() === low));
        localState.customWords.push({ mod: v.mod, tier: v.tier, w: v.w, m: v.m, k: v.k, tip: v.tip, createdAt: today });
        localState.deletedCustomWords = (localState.deletedCustomWords || []).filter(d => !isDeletedCustomWordEntryMatch(d, v.mod, low));
        addedVocab++;
        lastMod = v.mod;
        if (!lastView) lastView = 'packs';
      } else if (it.kind === 'feedback') {
        const tid = it.data.topicId;
        if (tid && typeof saveExaminerFeedback === 'function') {
          saveExaminerFeedback(tid, it.data, {
            slotKey: it.data.slotKey,
            scope: it.data.scope
          });
          addedFeedbacks++;
          lastMod = it.data.modHint === 'writing' ? 'writing' : 'speaking';
          if (!lastView) lastView = 'notes';
        }
      }
    });

    const totalWritten = addedNotes + mergedNotes + addedKbs + addedTips + addedVocab + addedFeedbacks;
    if (totalWritten === 0) {
      showToast(`已安全跳过全部 ${skippedCount} 条疑似重复内容，题库未做改动`);
      closePasteModal();
      return;
    }

    if (addedVocab > 0 && lastMod && lastView === 'packs') {
      const customPackId = `PK-${MODULE_PREFIX[lastMod] || 'W'}-CUSTOM`;
      window._pendingCustomPackJump = { mod: lastMod, packId: customPackId };
      if (packUiState[lastMod]) {
        packUiState[lastMod].tier = 'all';
        packUiState[lastMod].partId = customPackId;
        packUiState[lastMod].partPage = 0;
        packUiState[lastMod].manualTierLock = true;
      }
    }

    baseData.meta.lastUpdated = today;
    markDirty();
    if (pasteInput) pasteInput.value = '';
    resetImportPreview();
    closePasteModal();

    if (lastMod && MODULE_ORDER.includes(lastMod)) {
      navigateTo(lastMod, lastView || 'notes');
    } else {
      renderAll();
    }

    const summaryBits = [];
    if (addedNotes) summaryBits.push(`新增笔记 ${addedNotes}`);
    if (mergedNotes) summaryBits.push(`合并旧题 ${mergedNotes}`);
    if (addedKbs) summaryBits.push(`知识库 ${addedKbs}`);
    if (addedTips) summaryBits.push(`随手便签 ${addedTips}`);
    if (addedVocab) summaryBits.push(`词条 ${addedVocab}`);
    if (addedFeedbacks) summaryBits.push(`考官评语 ${addedFeedbacks}`);
    if (skippedCount) summaryBits.push(`跳过重复 ${skippedCount}`);
    showToast(`入库完成：${summaryBits.join(' · ')}`);
  }

  (function bindPasteModalOnce() {
    const btnOpen = document.getElementById('btn-open-paste');
    const btnClose = document.getElementById('btn-close-paste');
    const btnCancel = document.getElementById('btn-cancel-paste');
    const btnAnalyze = document.getElementById('btn-paste-analyze');
    const btnCopyConvert = document.getElementById('btn-paste-copy-convert');

    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openPasteModal(); });
    if (btnClose) btnClose.addEventListener('click', closePasteModal);
    if (btnCancel) btnCancel.addEventListener('click', closePasteModal);
    if (pasteModal) {
      pasteModal.addEventListener('click', e => { if (e.target === pasteModal) closePasteModal(); });
      pasteModal.querySelectorAll('[data-paste-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          switchPasteModalTab(btn.dataset.pasteTab);
        });
      });
    }

    if (pasteInput) {
      pasteInput.addEventListener('input', () => {
        if (importPreviewState && pasteInput.value.trim() !== importPreviewState.rawText) {
          resetImportPreview();
        }
      });
    }
    if (pasteModSel) {
      pasteModSel.addEventListener('change', () => {
        if (importPreviewState) {
          const res = analyzeImportPayload(pasteInput ? pasteInput.value : '');
          if (res.ok) { importPreviewState = res; renderImportPreviewCard(); }
        }
      });
    }

    const runAnalyze = () => {
      const raw = pasteInput ? pasteInput.value : '';
      const res = analyzeImportPayload(raw);
      if (!res.ok) {
        resetImportPreview();
        showToast(res.error);
        return false;
      }
      importPreviewState = res;
      renderImportPreviewCard();
      return true;
    };

    if (btnAnalyze) btnAnalyze.addEventListener('click', runAnalyze);
    if (btnApplyPaste) {
      btnApplyPaste.addEventListener('click', () => {
        const raw = pasteInput ? pasteInput.value.trim() : '';
        if (!importPreviewState || importPreviewState.rawText !== raw) {
          if (runAnalyze()) {
            showToast('已完成导入体检与相似度去重检测，请核对预览卡后再点击确认写入！');
          }
          return;
        }
        commitImportPreview();
      });
    }

    if (btnCopyConvert) {
      btnCopyConvert.addEventListener('click', () => {
        const raw = (pasteInput && pasteInput.value.trim()) || '（请在此粘贴你的原始文档或备考笔记）';
        const promptStr = assemblePromptFromSpec('doc-convert', null, raw, '');
        copyTextToClipboard(promptStr, '已带原文复制「文档转 IELTS Folio JSON」提示词！发给任意 AI 后把返回 JSON 粘贴回来即可');
      });
    }
  })();

  // =========================================================================
  // 9D. Built-in 「🤖 AI 提示词工坊」 Modal (Single Source: #ielts-prompt-spec)
  // =========================================================================
  function getActivePromptSpec() {
    const spec = (typeof getPromptSpec === 'function')
      ? getPromptSpec()
      : (typeof PROMPT_SPEC !== 'undefined' ? PROMPT_SPEC : null);
    if (spec && Array.isArray(spec.templates) && spec.templates.length) {
      return spec;
    }
    return { version: 'fallback', modules: {}, base: { preamble: '' }, templates: [] };
  }

  function detectPromptScenarioMode(tpl, sc) {
    if (!sc) return 'json';
    const fmt = String(sc.outputFormat || '').trim().toLowerCase();
    const id = String(sc.id || '').trim().toLowerCase();
    const hintText = `${sc.label || ''} ${sc.extraRules || ''} ${sc.prompt || ''}`;

    if (fmt === 'markdown-table' || fmt === 'md-table' || fmt === 'table' || id === 'md-table' || /免\s*JSON|markdown\s*表格/i.test(hintText)) {
      return 'markdown-table';
    }
    if (fmt === 'markdown-tips' || fmt === 'markdown' || fmt === 'md-tips' || fmt === 'plain-markdown' || id === 'md-tips' || /免\s*JSON.*(?:清单|便签|列表)|纯\s*markdown\s*(?:清单|便签|列表)/i.test(hintText)) {
      return 'markdown-tips';
    }
    if (fmt === 'examiner-feedback' || fmt === 'feedback-json' || fmt === 'examinerfeedback' || ((tpl.id === 'speaking' || tpl.id === 'writing') && id === 'feedback') || /仅输出\s*examinerFeedback|纯\s*examinerFeedback/i.test(hintText)) {
      return 'examiner-feedback';
    }
    return 'json';
  }

  function assemblePromptFromSpec(tplId, scenarioId, userInput, userAttempt) {
    const spec = getActivePromptSpec();
    const templates = Array.isArray(spec.templates) ? spec.templates : [];
    const tpl = templates.find(t => t.id === tplId) || templates[0];
    if (!tpl) return '';
    const scenarios = Array.isArray(tpl.scenarios) ? tpl.scenarios : [];
    const sc = scenarios.find(s => s.id === scenarioId) || scenarios[0] || null;
    const base = spec.base || {};
    const inp = String(userInput || '').trim();
    const att = String(userAttempt || '').trim();
    const fillPlaceholders = str => String(str || '')
      .replace(/\{\{INPUT\}\}/g, inp || '（请在此填入题目 / 原文素材）')
      .replace(/\{\{ATTEMPT\}\}/g, att || '（可选：填入你的原始作答）');

    // If a scenario supplies a self-contained prompt template, render it directly without contradictory wrappers
    if (sc && typeof sc.prompt === 'string' && sc.prompt.trim()) {
      return fillPlaceholders(sc.prompt.trim());
    }

    const mode = detectPromptScenarioMode(tpl, sc);
    const sections = [];

    if (mode === 'markdown-table') {
      sections.push(
        (sc && sc.preamble) ? sc.preamble.trim() : [
          '你是 IELTS Folio 雅思 Band 9.0 考官与词汇整理助手。',
          '1. 仅输出 1 个标准 Markdown 表格（不要输出 JSON，不要外包 ```json 代码块，零寒暄、零外部网址）。',
          '2. 听力模块统一用「听力 / 听力精听 / 听力填空」。',
          '3. 按下方参考表头输出 5 列 Markdown 表格（支持 `| Word | Meaning | Kind | Tier | Tip |` 或 `| 英文 | 词性/类型 | 中文 | 分级 | 提示 |`，类型填 `word`/`phrase` 或 `单词`/`词组`，分级填 `T1`–`T4`）。',
          '4. 「英文」「中文」保持纯文本；「提示」支持 ==高光== / ~~避坑~~ / `词块` / **加粗**，单元格内竖线请转义为 `\\|`。'
        ].join('\n')
      );
      sections.push(`【当前任务】：${tpl.name}${sc ? ` · ${sc.label}` : ''}`);
      if (sc && sc.extraRules) sections.push(`【场景专项要求】\n${sc.extraRules.trim()}`);
      const mdSkeleton = (sc && sc.skeleton) ? sc.skeleton.trim() : [
        '| 英文 | 词性/类型 | 中文 | 分级 | 提示 |',
        '| --- | --- | --- | --- | --- |',
        '| curb emissions | 词组 | 抑制排放 | T2 | 替代 ~~cut down~~，写作高频 ==impose a carbon tax== |',
        '| ubiquitous | 单词 | 无处不在的 | T2 | 阅读同义替换 `everywhere / prevalent` |'
      ].join('\n');
      sections.push(`【标准 Markdown 表格参考】\n${mdSkeleton}`);
      const mdUserBlock = (sc && sc.userBlock)
        ? fillPlaceholders(sc.userBlock)
        : `请按上方 5 列格式输出 Markdown 词汇表格（可直接粘贴至「智能导入」自动入库）：\n【清单 / 主题】：\n${inp || '（请在此填入词汇清单或主题）'}`;
      sections.push(mdUserBlock.trim());
      return sections.join('\n\n');
    }

    if (mode === 'markdown-tips') {
      sections.push(
        (sc && sc.preamble) ? sc.preamble.trim() : [
          '你是 IELTS Folio 雅思 Band 9.0 考官助手。',
          '1. 仅输出纯净的 Markdown 列表（每条以 `- ` 开头，不要输出 JSON，零寒暄、零外部网址）。',
          '2. 听力模块统一用「听力 / 听力精听 / 听力填空」。',
          '3. 支持 ==高光== / ~~避坑~~ / `词块` / **加粗**；考前必看项开头加 `📌 `，避坑警示项开头加 `[!] `。'
        ].join('\n')
      );
      sections.push(`【当前任务】：${tpl.name}${sc ? ` · ${sc.label}` : ''}`);
      if (sc && sc.extraRules) sections.push(`【场景专项要求】\n${sc.extraRules.trim()}`);
      const tipsSkeleton = (sc && sc.skeleton) ? sc.skeleton.trim() : [
        '- 📌 听到 `actually / however` 立刻划掉前值，锁定 ==转折后最终答案==',
        '- [!] 拼写警惕 ~~accomodation~~，牢记 `accommodation` 双 c 双 m'
      ].join('\n');
      sections.push(`【标准 Markdown 清单参考】\n${tipsSkeleton}`);
      const tipsUserBlock = (sc && sc.userBlock)
        ? fillPlaceholders(sc.userBlock)
        : `请将以下素材提炼为简洁可执行的 Markdown 技巧清单：\n【原始素材】：\n${inp || '（请在此填入课堂笔记或错题心得）'}`;
      sections.push(tipsUserBlock.trim());
      return sections.join('\n\n');
    }

    if (mode === 'examiner-feedback') {
      const isWritingFb = tpl.module === 'writing' || tpl.id === 'writing';
      sections.push(
        (sc && sc.preamble) ? sc.preamble.trim() : [
          '你是 IELTS Folio 雅思 Band 9.0 官方考官评分助手。',
          '1. 仅输出 1 个纯 UTF-8 JSON 对象代码块（```json ... ```），不要套外层 `notes[]` 或 `knowledge[]` 数组，零寒暄、零尾逗号、零外部网址。',
          '2. 富文本（==高光== / ~~避坑~~ / `词块` / **加粗**）可用于 `summary`、`strengths[]`、`improvements[]`；`upgradedAnswer` 保持纯英文文本。'
        ].join('\n')
      );
      sections.push(`【当前任务】：${tpl.name}${sc ? ` · ${sc.label}` : ''}`);
      if (sc && sc.extraRules) sections.push(`【场景专项要求】\n${sc.extraRules.trim()}`);
      const fbSkeleton = (sc && sc.skeleton) ? sc.skeleton.trim() : (isWritingFb
        ? JSON.stringify({
            source: 'AI Writing Examiner (TR/CC/LR/GRA)',
            overall: 7.0,
            tr: 7.0,
            cc: 7.0,
            lr: 7.5,
            gra: 6.5,
            summary: '一句精准总评（支持 ==高光== / ~~避坑~~）',
            strengths: ['保持优势 1'],
            improvements: ['下次写作重点提分动作 1', '下次写作重点提分动作 2']
          }, null, 2)
        : JSON.stringify({
            source: 'AI Speaking Examiner (FC/LR/GRA/PR)',
            overall: 7.0,
            fc: 7.0,
            lr: 7.5,
            gra: 7.0,
            pr: 6.5,
            summary: '一句精准总评（支持 ==高光== / ~~避坑~~）',
            strengths: ['保持优势 1'],
            improvements: ['下次开口重点提分动作 1', '下次开口重点提分动作 2'],
            upgradedAnswer: 'Natural Band 8.0+ spoken version...'
          }, null, 2));
      sections.push(`【标准 examinerFeedback JSON 骨架参考】\n\`\`\`json\n${fbSkeleton}\n\`\`\``);
      const fbUserBlock = (sc && sc.userBlock)
        ? fillPlaceholders(sc.userBlock)
        : `请按雅思四维评分标准批改并仅输出上述纯 JSON 对象：\n【题目】：\n${inp || '（请在此填入题目）'}\n\n【我的作答 / 转写】：\n${att || '（请在此填入你的作答或录音转写）'}`;
      sections.push(fbUserBlock.trim());
      return sections.join('\n\n');
    }

    // Default JSON mode
    if (sc && sc.preamble) sections.push(sc.preamble.trim());
    else if (base.preamble) sections.push(base.preamble.trim());
    else {
      const baseParts = [base.answerStyle, base.richTextRule, base.autoFillRule, base.openFieldsRule].filter(Boolean);
      if (baseParts.length) sections.push(baseParts.join('\n'));
    }

    sections.push(`【当前任务】：${tpl.name}${sc ? ` · ${sc.label}` : ''}`);
    if (tpl.rules) sections.push(`【模块规则】\n${tpl.rules.trim()}`);
    if (sc && sc.extraRules) sections.push(`【场景专项要求】\n${sc.extraRules.trim()}`);

    let chosenSkeleton = (sc && sc.skeleton) ? sc.skeleton.trim() : (tpl.skeleton ? tpl.skeleton.trim() : '');
    if (!(sc && sc.skeleton) && tpl.id === 'vocab-pack' && sc && (sc.id === 'packs' || sc.id === 'kb-table')) {
      try {
        const parsedSkel = JSON.parse(chosenSkeleton);
        if (sc.id === 'packs' && parsedSkel && parsedSkel.packs) {
          chosenSkeleton = JSON.stringify({ packs: parsedSkel.packs });
        } else if (sc.id === 'kb-table' && parsedSkel && parsedSkel.knowledge) {
          chosenSkeleton = JSON.stringify({ knowledge: parsedSkel.knowledge });
        }
      } catch (e) {}
    }
    if (chosenSkeleton) sections.push(`【标准 JSON 骨架参考】\n\`\`\`json\n${chosenSkeleton}\n\`\`\``);

    const userTpl = (sc && sc.userBlock) ? sc.userBlock : tpl.userBlock;
    if (userTpl) {
      sections.push(fillPlaceholders(userTpl).trim());
    } else if (inp) {
      sections.push(`【我的素材】\n${inp}`);
    }
    return sections.join('\n\n');
  }

  const promptStudioModal = document.getElementById('prompt-studio-modal');
  const psState = { tplId: 'listening', scenarioId: '' };

  function getOrderedPromptTemplates(spec) {
    const raw = Array.isArray(spec && spec.templates) ? spec.templates : [];
    const rank = t => {
      if (!t) return 999;
      const key = MODULE_ORDER.includes(t.id) ? t.id : (MODULE_ORDER.includes(t.module) ? t.module : '');
      const idx = key ? MODULE_ORDER.indexOf(key) : -1;
      return idx >= 0 ? idx : 100;
    };
    return raw
      .map((t, i) => ({ t, i, r: rank(t) }))
      .sort((a, b) => (a.r !== b.r ? a.r - b.r : a.i - b.i))
      .map(x => x.t);
  }

  function renderPromptStudio() {
    const spec = getActivePromptSpec();
    const tabsEl = document.getElementById('ps-module-tabs');
    const scenEl = document.getElementById('ps-scenario-bar');
    const cheatEl = document.getElementById('ps-cheatsheet');
    const inpLabelEl = document.getElementById('ps-input-label');
    const inpArea = document.getElementById('ps-user-context');
    const attWrap = document.getElementById('ps-attempt-wrap');
    const attLabelEl = document.getElementById('ps-attempt-label');
    const attArea = document.getElementById('ps-user-attempt');
    const previewArea = document.getElementById('ps-preview');

    const templates = getOrderedPromptTemplates(spec);
    const tpl = templates.find(t => t.id === psState.tplId) || templates[0];
    if (!tpl) return;
    psState.tplId = tpl.id;
    const scenarios = Array.isArray(tpl.scenarios) ? tpl.scenarios : [];
    if (!scenarios.some(s => s.id === psState.scenarioId)) {
      psState.scenarioId = scenarios[0] ? scenarios[0].id : '';
    }

    if (tabsEl) {
      tabsEl.innerHTML = templates.map(t => `
        <button type="button" class="tier-pill ${t.id === tpl.id ? 'active' : ''}" data-ps-tpl="${escapeHtml(t.id)}">
          <span>${escapeHtml(t.icon || '')} ${escapeHtml(t.name)}</span>
        </button>
      `).join('');
      tabsEl.querySelectorAll('[data-ps-tpl]').forEach(btn => {
        btn.addEventListener('click', () => {
          psState.tplId = btn.dataset.psTpl;
          psState.scenarioId = '';
          renderPromptStudio();
        });
      });
    }

    if (scenEl) {
      scenEl.innerHTML = scenarios.length ? `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span style="font-size:12px;color:var(--ink-faint);">选择场景：</span>
          ${scenarios.map(sc => `<button type="button" class="goal-chip ${sc.id === psState.scenarioId ? 'active' : ''}" data-ps-scen="${escapeHtml(sc.id)}">${escapeHtml(sc.label)}</button>`).join('')}
        </div>
      ` : '';
      scenEl.querySelectorAll('[data-ps-scen]').forEach(btn => {
        btn.addEventListener('click', () => {
          psState.scenarioId = btn.dataset.psScen;
          renderPromptStudio();
        });
      });
    }

    if (cheatEl) {
      const f = tpl.fields || {};
      cheatEl.innerHTML = `
        <div style="padding:10px 12px;border-radius:8px;background:var(--subtle);border:1px solid var(--line);font-size:12px;line-height:1.6;display:flex;flex-direction:column;gap:5px;">
          <div style="color:var(--ink-muted);">${escapeHtml(tpl.summary || '')}</div>
          <div><strong style="color:var(--clay);">🔴 必填核心：</strong>${escapeHtml((f.required || []).join(' · '))}</div>
          <div><strong style="color:var(--accent-deep);">🟢 自动补全：</strong>${escapeHtml((f.autoFilled || []).join(' · '))}</div>
          <div><strong style="color:var(--ochre);">🟣 可选与开放扩展：</strong>${escapeHtml((f.optional || []).join(' · '))}${f.extensible ? `（${escapeHtml(f.extensible)}）` : ''}</div>
        </div>
      `;
    }

    if (inpLabelEl && tpl.inputLabel) inpLabelEl.textContent = tpl.inputLabel;
    if (inpArea && tpl.inputPlaceholder) inpArea.placeholder = tpl.inputPlaceholder;
    if (attWrap) {
      const showAtt = Boolean(tpl.attemptLabel && String(tpl.attemptLabel).trim());
      attWrap.style.display = showAtt ? 'flex' : 'none';
      if (attLabelEl && showAtt) attLabelEl.textContent = tpl.attemptLabel;
    }

    if (previewArea) {
      previewArea.value = assemblePromptFromSpec(
        tpl.id,
        psState.scenarioId,
        inpArea ? inpArea.value : '',
        attArea ? attArea.value : ''
      );
    }
  }

  function openPromptStudioModal(preferredMod) {
    const spec = getActivePromptSpec();
    const templates = getOrderedPromptTemplates(spec);
    const targetMod = preferredMod || currentModule;
    const match = templates.find(t => t.id === targetMod || t.module === targetMod);
    psState.tplId = match ? match.id : (templates[0] ? templates[0].id : 'listening');
    psState.scenarioId = '';
    if (typeof closeQuickEntryMenu === 'function') closeQuickEntryMenu();
    const hasMergedPromptsTab = Boolean(
      pasteModal &&
      (document.getElementById('paste-pane-prompts') || pasteModal.querySelector('[data-paste-tab="prompts"]'))
    );
    if (hasMergedPromptsTab) {
      switchPasteModalTab('prompts');
      pasteModal.classList.add('open');
      if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
      return;
    }
    renderPromptStudio();
    if (promptStudioModal) promptStudioModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function closePromptStudioModal() {
    if (promptStudioModal) promptStudioModal.classList.remove('open');
    if (pasteModal && pasteModal.classList.contains('open') && pasteModalActiveTab === 'prompts') {
      pasteModal.classList.remove('open');
    }
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  (function bindPromptStudioOnce() {
    const btnOpen = document.getElementById('btn-open-prompt-studio');
    const btnClose = document.getElementById('btn-close-prompt-studio');
    const btnCancel = document.getElementById('btn-cancel-prompt-studio');
    const btnCopy = document.getElementById('btn-ps-copy');
    const inpArea = document.getElementById('ps-user-context');
    const attArea = document.getElementById('ps-user-attempt');
    const previewArea = document.getElementById('ps-preview');

    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openPromptStudioModal(); });
    if (btnClose) btnClose.addEventListener('click', closePromptStudioModal);
    if (btnCancel) btnCancel.addEventListener('click', closePromptStudioModal);
    if (promptStudioModal) promptStudioModal.addEventListener('click', e => { if (e.target === promptStudioModal) closePromptStudioModal(); });

    const refreshPreview = () => {
      if (previewArea) {
        previewArea.value = assemblePromptFromSpec(
          psState.tplId,
          psState.scenarioId,
          inpArea ? inpArea.value : '',
          attArea ? attArea.value : ''
        );
      }
    };
    if (inpArea) inpArea.addEventListener('input', refreshPreview);
    if (attArea) attArea.addEventListener('input', refreshPreview);
    if (btnCopy && previewArea) {
      btnCopy.addEventListener('click', () => {
        copyTextToClipboard(previewArea.value, '已复制完整提示词！发给任意大模型后，将返回结果粘贴到「智能导入」即可入库');
      });
    }
  })();

  // =========================================================================
  // 9E. Third-Party Grading Feedback Modal (Speaking FC/LR/GRA/PR & Writing TR/CC/LR/GRA)
  // =========================================================================
  const sfModal = document.getElementById('speaking-feedback-modal');
  let activeSfMod = 'speaking';
  let activeSfTopicId = '';
  let activeSfHasMultiQ = false;
  let activeSfQuestionCount = 1;
  let activeSfScope = 'single';
  let activeSfSingleSlotKey = '';
  let activeSfQLabel = '';
  let sfScopeManuallyPicked = false;
  let sfAutoDetectMsg = '';
  const sfScoreDirty = { 'sf-fc': false, 'sf-lr': false, 'sf-gra': false, 'sf-pr': false };
  const sfScorePrefilled = { 'sf-fc': '', 'sf-lr': '', 'sf-gra': '', 'sf-pr': '' };

  function getActiveSfTargetSlotKey() {
    if (activeSfMod === 'speaking' && activeSfHasMultiQ) {
      if (activeSfScope === 'topic') {
        return typeof getSpeakingTopicAllSlotKey === 'function'
          ? getSpeakingTopicAllSlotKey(activeSfTopicId)
          : `${activeSfTopicId}#ALL`;
      }
      return activeSfSingleSlotKey || `${activeSfTopicId}#Q1`;
    }
    return activeSfTopicId;
  }

  function extractQLabelFromSlotKey(slotKey, fallback) {
    const m = String(slotKey || '').match(/#(Q\d+)$/i);
    if (m) return m[1].toUpperCase();
    return fallback || 'Q1';
  }

  function ensureSfScopeBarEl() {
    if (!sfModal) return null;
    let bar = document.getElementById('sf-scope-bar');
    if (!bar) {
      const bodyEl = sfModal.querySelector('.modal-body');
      const tidEl = document.getElementById('sf-topic-id');
      if (!bodyEl) return null;
      bar = document.createElement('div');
      bar.id = 'sf-scope-bar';
      bar.className = 'sf-scope-bar';
      if (tidEl && tidEl.parentNode === bodyEl) {
        tidEl.insertAdjacentElement('afterend', bar);
      } else {
        bodyEl.insertBefore(bar, bodyEl.firstChild);
      }
    }
    return bar;
  }

  function updateSfModalTitleAndScopeBar() {
    const titleEl = document.getElementById('sf-modal-title');
    const targetSlot = getActiveSfTargetSlotKey();
    if (titleEl) {
      if (activeSfMod === 'writing') {
        titleEl.textContent = `📥 导入第三方写作批改反馈 · ${activeSfTopicId}`;
      } else if (activeSfHasMultiQ) {
        const scopeTag = activeSfScope === 'topic'
          ? `整话题综合 (Q1–Q${activeSfQuestionCount})`
          : `单问 ${activeSfQLabel} (${targetSlot})`;
        titleEl.textContent = `📥 导入口语批改反馈 · ${activeSfTopicId} · ${scopeTag}`;
      } else {
        titleEl.textContent = `📥 导入第三方口语批改反馈 · ${activeSfTopicId}`;
      }
    }

    const bar = ensureSfScopeBarEl();
    if (!bar) return;
    if (activeSfMod !== 'speaking' || !activeSfHasMultiQ) {
      bar.style.display = 'none';
      bar.innerHTML = '';
      return;
    }

    const allSlot = typeof getSpeakingTopicAllSlotKey === 'function'
      ? getSpeakingTopicAllSlotKey(activeSfTopicId)
      : `${activeSfTopicId}#ALL`;
    const singleSlot = activeSfSingleSlotKey || `${activeSfTopicId}#Q1`;
    const qRangeLabel = `Q1–Q${Math.max(2, activeSfQuestionCount)}`;
    const qQuickPills = (activeSfScope === 'single' && activeSfQuestionCount > 1)
      ? `<span class="sf-scope-q-picker">${Array.from({ length: activeSfQuestionCount }, (_, i) => {
          const ql = `Q${i + 1}`;
          const sk = `${activeSfTopicId}#${ql}`;
          const isCur = sk === singleSlot;
          return `<button type="button" class="sf-scope-q-chip${isCur ? ' active' : ''}" data-sf-pick-slot="${escapeHtml(sk)}">${ql}</button>`;
        }).join('')}</span>`
      : '';

    bar.style.display = '';
    bar.innerHTML = `
      <div class="sf-scope-row">
        <span class="sf-scope-label">归属范围：</span>
        <div class="sf-scope-pills" role="group" aria-label="考官评语归属范围">
          <button type="button" class="sf-scope-pill${activeSfScope === 'single' ? ' active' : ''}" data-sf-scope-choice="single" title="仅归属到当前单问，不污染其他问位">🎯 当前单问 ${escapeHtml(activeSfQLabel)} (${escapeHtml(singleSlot)})</button>
          <button type="button" class="sf-scope-pill${activeSfScope === 'topic' ? ' active' : ''}" data-sf-scope-choice="topic" title="归属到整话题综合评语（${escapeHtml(allSlot)}），可在各问位自由切换对照">📦 整话题综合 (${escapeHtml(qRangeLabel)})</button>
        </div>
        ${qQuickPills}
      </div>
      ${sfAutoDetectMsg ? `<div class="sf-scope-autodetect" id="sf-scope-autodetect-note">${escapeHtml(sfAutoDetectMsg)}</div>` : ''}
    `;

    bar.querySelectorAll('[data-sf-scope-choice]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextScope = btn.dataset.sfScopeChoice === 'topic' ? 'topic' : 'single';
        if (activeSfScope === nextScope) return;
        activeSfScope = nextScope;
        sfScopeManuallyPicked = true;
        sfAutoDetectMsg = '';
        updateSfModalTitleAndScopeBar();
        syncSfModalExistingPreview(true);
      });
    });
    bar.querySelectorAll('[data-sf-pick-slot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextSlot = btn.dataset.sfPickSlot || '';
        if (!nextSlot || nextSlot === activeSfSingleSlotKey) return;
        activeSfScope = 'single';
        activeSfSingleSlotKey = nextSlot;
        activeSfQLabel = extractQLabelFromSlotKey(nextSlot, activeSfQLabel);
        sfScopeManuallyPicked = true;
        sfAutoDetectMsg = '';
        updateSfModalTitleAndScopeBar();
        syncSfModalExistingPreview(true);
      });
    });
  }

  function resolveExactSfExistingForModal(data, noteObj) {
    if (!activeSfTopicId) return null;
    if (activeSfMod === 'speaking' && activeSfHasMultiQ && typeof resolveSpeakingFeedbackForSlot === 'function') {
      const targetSlot = getActiveSfTargetSlotKey();
      const res = resolveSpeakingFeedbackForSlot(data, activeSfTopicId, targetSlot, noteObj, activeSfScope);
      return activeSfScope === 'topic' ? res.topicFb : res.singleFb;
    }
    return typeof getExaminerFeedback === 'function' ? getExaminerFeedback(data, activeSfTopicId, noteObj) : null;
  }

  function syncSfModalExistingPreview(preserveUserRaw) {
    const data = getMergedData();
    const noteObj = (data.notes || []).find(n => n && n.id === activeSfTopicId) || null;
    const existing = resolveExactSfExistingForModal(data, noteObj);
    const sc = typeof normalizeExaminerScores === 'function' ? normalizeExaminerScores(existing) : {};

    const scoreIds = ['sf-fc', 'sf-lr', 'sf-gra', 'sf-pr'];
    const scoreVals = activeSfMod === 'writing'
      ? [sc.tr !== undefined ? sc.tr : (sc.ta !== undefined ? sc.ta : ''), sc.cc !== undefined ? sc.cc : '', sc.lr !== undefined ? sc.lr : '', sc.gra !== undefined ? sc.gra : '']
      : [sc.fc !== undefined ? sc.fc : '', sc.lr !== undefined ? sc.lr : '', sc.gra !== undefined ? sc.gra : '', sc.pr !== undefined ? sc.pr : ''];

    const rawEl = document.getElementById('sf-raw-input');
    const keepUserDraft = Boolean(preserveUserRaw && rawEl && rawEl.dataset.userEdited === '1' && rawEl.value.trim());

    if (!keepUserDraft) {
      scoreIds.forEach((id, idx) => {
        const inp = document.getElementById(id);
        const valStr = (scoreVals[idx] !== undefined && scoreVals[idx] !== null && scoreVals[idx] !== '')
          ? String(scoreVals[idx])
          : '';
        if (inp) inp.value = valStr;
        sfScoreDirty[id] = false;
        sfScorePrefilled[id] = valStr;
      });
      const srcEl = document.getElementById('sf-source');
      if (srcEl) srcEl.value = (existing && existing.source) || '';
      if (rawEl) {
        if (existing && (existing.summary || (existing.improvements && existing.improvements.length) || (existing.strengths && existing.strengths.length) || existing.upgradedAnswer || existing.verbatimTranscript || (existing.questionBreakdown && existing.questionBreakdown.length))) {
          const previewObj = {
            ...sc,
            summary: existing.summary || '',
            strengths: existing.strengths || [],
            improvements: existing.improvements || []
          };
          if (existing.scope) previewObj.scope = existing.scope;
          if (existing.slotKey) previewObj.slotKey = existing.slotKey;
          if (existing.verbatimTranscript) previewObj.verbatimTranscript = existing.verbatimTranscript;
          if (existing.upgradedAnswer) previewObj.upgradedAnswer = existing.upgradedAnswer;
          if (Array.isArray(existing.questionBreakdown) && existing.questionBreakdown.length) {
            previewObj.questionBreakdown = existing.questionBreakdown;
          }
          if (Array.isArray(existing.pronunciationFixes) && existing.pronunciationFixes.length) {
            previewObj.pronunciationFixes = existing.pronunciationFixes;
          }
          rawEl.value = JSON.stringify(previewObj, null, 2);
        } else {
          rawEl.value = '';
        }
        rawEl.dataset.userEdited = '0';
      }
    }
  }

  function autoDetectSfScopeFromRawInput(rawText) {
    if (activeSfMod !== 'speaking' || !activeSfHasMultiQ) return;
    const raw = String(rawText || '').trim();
    if (!raw) {
      if (sfAutoDetectMsg) {
        sfAutoDetectMsg = '';
        updateSfModalTitleAndScopeBar();
      }
      return;
    }
    const jsonTry = tryParseTolerantJson(raw);
    if (!jsonTry.ok || !jsonTry.value || typeof jsonTry.value !== 'object' || Array.isArray(jsonTry.value)) return;
    const obj = (jsonTry.value.examinerFeedback && typeof jsonTry.value.examinerFeedback === 'object')
      ? jsonTry.value.examinerFeedback
      : jsonTry.value;
    const rawScope = String(obj.scope || jsonTry.value.scope || '').trim().toLowerCase();
    const rawSlot = String(obj.slotKey || jsonTry.value.slotKey || '').trim();
    const hasQb = Array.isArray(obj.questionBreakdown || jsonTry.value.questionBreakdown) && (obj.questionBreakdown || jsonTry.value.questionBreakdown).length > 0;

    if (rawScope === 'topic' || /#ALL$/i.test(rawSlot) || (hasQb && rawScope !== 'single' && !/#Q\d+$/i.test(rawSlot))) {
      const allSlot = typeof getSpeakingTopicAllSlotKey === 'function' ? getSpeakingTopicAllSlotKey(activeSfTopicId) : `${activeSfTopicId}#ALL`;
      activeSfScope = 'topic';
      sfScopeManuallyPicked = false;
      sfAutoDetectMsg = `✨ 已自动识别 JSON 为整话题综合评语（${allSlot}）`;
      updateSfModalTitleAndScopeBar();
    } else if (rawSlot && /#Q\d+$/i.test(rawSlot)) {
      const m = rawSlot.match(/#(Q\d+)$/i);
      const qTag = m ? m[1].toUpperCase() : activeSfQLabel;
      const normalizedSlot = `${activeSfTopicId}#${qTag}`;
      activeSfScope = 'single';
      activeSfSingleSlotKey = normalizedSlot;
      activeSfQLabel = qTag;
      sfScopeManuallyPicked = false;
      sfAutoDetectMsg = `✨ 已自动识别 JSON 为单问评语：${qTag}（${normalizedSlot}）`;
      updateSfModalTitleAndScopeBar();
    }
  }

  function openSpeakingFeedbackModal(topicId, modHint, opts) {
    if (!sfModal) return;
    const options = (opts && typeof opts === 'object') ? opts : {};
    const rawArgId = String(topicId || '').trim();
    const baseId = rawArgId.includes('#') ? rawArgId.slice(0, rawArgId.indexOf('#')).trim() : rawArgId;
    const slotFromArg = rawArgId.includes('#') ? rawArgId : '';
    const data = getMergedData();
    const noteObj = (data.notes || []).find(n => n && n.id === baseId) || null;
    const legacyExisting = (baseId && typeof getExaminerFeedback === 'function')
      ? getExaminerFeedback(data, baseId, noteObj)
      : null;
    const legacySc = typeof normalizeExaminerScores === 'function' ? normalizeExaminerScores(legacyExisting) : {};

    const inferredIsWriting = modHint === 'writing' ||
      (!modHint && noteObj && noteObj.module === 'writing') ||
      (!modHint && !noteObj && (legacySc.tr !== undefined || legacySc.ta !== undefined || legacySc.cc !== undefined));
    activeSfMod = inferredIsWriting ? 'writing' : 'speaking';
    activeSfTopicId = baseId;

    const spQuestions = (activeSfMod === 'speaking' && noteObj && typeof normalizeSpeakingNoteCard === 'function' && typeof parseSpeakingQuestions === 'function')
      ? parseSpeakingQuestions(normalizeSpeakingNoteCard(noteObj))
      : [];
    activeSfQuestionCount = Math.max(1, spQuestions.length);
    activeSfHasMultiQ = activeSfMod === 'speaking' && (options.hasMultiQ !== undefined ? Boolean(options.hasMultiQ) : activeSfQuestionCount > 1);

    const reqSlot = String(options.slotKey || slotFromArg || '').trim();
    const reqScope = String(options.scope || '').trim().toLowerCase();
    if (activeSfHasMultiQ) {
      if (reqScope === 'topic' || /#ALL$/i.test(reqSlot)) {
        activeSfScope = 'topic';
        activeSfSingleSlotKey = `${baseId}#Q1`;
        activeSfQLabel = options.qLabel || 'Q1';
      } else if (reqSlot && /#Q\d+$/i.test(reqSlot)) {
        activeSfScope = 'single';
        activeSfSingleSlotKey = reqSlot;
        activeSfQLabel = options.qLabel || extractQLabelFromSlotKey(reqSlot, 'Q1');
      } else {
        activeSfScope = 'single';
        activeSfSingleSlotKey = `${baseId}#Q1`;
        activeSfQLabel = options.qLabel || 'Q1';
      }
    } else {
      activeSfScope = 'single';
      activeSfSingleSlotKey = baseId;
      activeSfQLabel = '';
    }
    sfScopeManuallyPicked = false;
    sfAutoDetectMsg = '';

    const tidEl = document.getElementById('sf-topic-id');
    if (tidEl) tidEl.value = baseId || '';

    // Dynamically switch #sf-label-1..4 between Speaking (FC/LR/GRA/PR) and Writing (TR/TA / CC / LR / GRA)
    const scoreLabels = activeSfMod === 'writing'
      ? ['TR/TA 任务回应', 'CC 连贯衔接', 'LR 词汇', 'GRA 语法']
      : ['FC 流利度', 'LR 词汇', 'GRA 语法', 'PR 发音'];
    const labelIds = ['sf-label-1', 'sf-label-2', 'sf-label-3', 'sf-label-4'];
    const scoreIds = ['sf-fc', 'sf-lr', 'sf-gra', 'sf-pr'];

    scoreIds.forEach((id, idx) => {
      const inp = document.getElementById(id);
      const lbl = document.getElementById(labelIds[idx]) || (inp && inp.parentElement && inp.parentElement.querySelector('.mini-label'));
      if (lbl) lbl.textContent = scoreLabels[idx];
    });

    const firstScoreInp = document.getElementById('sf-fc');
    const scoreGroupEl = firstScoreInp && firstScoreInp.closest('.form-group');
    const scoreGroupLabel = scoreGroupEl && scoreGroupEl.querySelector('label');
    if (scoreGroupLabel) {
      scoreGroupLabel.textContent = activeSfMod === 'writing'
        ? '四维评分（可选；粘贴含 TR/TA/CC/LR/GRA 的 JSON/文本可自动解析，也可仅填分数直接保存）'
        : '四维评分（可选；粘贴含 FC/LR/GRA/PR 的 JSON/文本可自动解析，也可仅填分数直接保存）';
    }

    const srcEl = document.getElementById('sf-source');
    if (srcEl) {
      srcEl.placeholder = activeSfMod === 'writing'
        ? '如：Gemini / ChatGPT 写作精批 / 外教批改'
        : '如：Gemini / ChatGPT 音频批改';
    }
    const rawEl = document.getElementById('sf-raw-input');
    if (rawEl) {
      rawEl.dataset.userEdited = '0';
      rawEl.placeholder = activeSfMod === 'writing'
        ? '支持粘贴 JSON：\n{ "tr": 7.0, "cc": 7.0, "lr": 7.5, "gra": 7.0, "summary": "...", "strengths": ["..."], "improvements": ["..."] }\n或直接粘贴纯文本考官评语（若已填写上方四维分数，此处也可留空直接保存）...'
        : '支持粘贴 JSON（单问带 slotKey，整话题带 scope:"topic" & questionBreakdown）：\n{ "scope": "single", "slotKey": "S-001#Q1", "fc": 7.0, "lr": 7.5, "gra": 7.0, "pr": 7.0, "verbatimTranscript": "...", "summary": "...", "strengths": ["..."], "improvements": ["..."] }\n或直接粘贴纯文本考官评语...';
    }

    updateSfModalTitleAndScopeBar();
    syncSfModalExistingPreview(false);

    sfModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function closeSpeakingFeedbackModal() {
    if (sfModal) sfModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  (function bindSpeakingFeedbackModalOnce() {
    const btnClose = document.getElementById('btn-close-sf');
    const btnCancel = document.getElementById('btn-cancel-sf');
    const btnSave = document.getElementById('btn-save-sf');
    const rawEl = document.getElementById('sf-raw-input');
    if (btnClose) btnClose.addEventListener('click', closeSpeakingFeedbackModal);
    if (btnCancel) btnCancel.addEventListener('click', closeSpeakingFeedbackModal);
    if (sfModal) sfModal.addEventListener('click', e => { if (e.target === sfModal) closeSpeakingFeedbackModal(); });
    if (rawEl) {
      rawEl.addEventListener('input', () => {
        rawEl.dataset.userEdited = '1';
        autoDetectSfScopeFromRawInput(rawEl.value);
      });
    }
    ['sf-fc', 'sf-lr', 'sf-gra', 'sf-pr'].forEach(id => {
      const inp = document.getElementById(id);
      if (!inp) return;
      const markManual = () => { sfScoreDirty[id] = true; };
      inp.addEventListener('input', markManual);
      inp.addEventListener('change', markManual);
    });

    if (btnSave) {
      btnSave.addEventListener('click', () => {
        const topicId = (document.getElementById('sf-topic-id') && document.getElementById('sf-topic-id').value || '').trim();
        const rawText = (document.getElementById('sf-raw-input') && document.getElementById('sf-raw-input').value || '').trim();
        const srcText = (document.getElementById('sf-source') && document.getElementById('sf-source').value || '').trim();
        if (!topicId) { showToast('未指定题号'); return; }

        const readNum = id => {
          const v = (document.getElementById(id) && document.getElementById(id).value || '').trim();
          if (!v) return undefined;
          const n = Number(v);
          return (!isNaN(n) && n >= 1 && n <= 9) ? n : undefined;
        };
        const isScoreEdited = id => {
          const curStr = (document.getElementById(id) && document.getElementById(id).value || '').trim();
          return Boolean(sfScoreDirty[id]) || curStr !== String(sfScorePrefilled[id] || '');
        };
        const s1 = readNum('sf-fc');
        const s2 = readNum('sf-lr');
        const s3 = readNum('sf-gra');
        const s4 = readNum('sf-pr');
        const hasAnyManualScore = [s1, s2, s3, s4].some(v => v !== undefined);

        if (!rawText && !hasAnyManualScore) {
          showToast('请至少填写四维评分，或粘贴第三方 JSON / 纯文本评语');
          return;
        }

        let targetScope = activeSfHasMultiQ ? activeSfScope : 'single';
        let targetSlotKey = getActiveSfTargetSlotKey() || topicId;

        let parsed = null;
        if (rawText) {
          parsed = parseExaminerFeedbackText(rawText, activeSfMod, srcText || '外部考官 AI 批改');
          if (!parsed) { showToast('无法解析评语内容'); return; }
          if (activeSfMod === 'speaking' && activeSfHasMultiQ && !sfScopeManuallyPicked) {
            if (parsed.scope === 'topic' || /#ALL$/i.test(String(parsed.slotKey || '')) || (Array.isArray(parsed.questionBreakdown) && parsed.questionBreakdown.length && parsed.scope !== 'single' && !/#Q\d+$/i.test(String(parsed.slotKey || '')))) {
              targetScope = 'topic';
              targetSlotKey = typeof getSpeakingTopicAllSlotKey === 'function' ? getSpeakingTopicAllSlotKey(topicId) : `${topicId}#ALL`;
            } else if (parsed.slotKey && /#Q\d+$/i.test(String(parsed.slotKey))) {
              const qm = String(parsed.slotKey).match(/#(Q\d+)$/i);
              targetScope = 'single';
              targetSlotKey = qm ? `${topicId}#${qm[1].toUpperCase()}` : String(parsed.slotKey);
            }
          }
        } else {
          const prevData = getMergedData();
          const prevNote = (prevData.notes || []).find(n => n && n.id === topicId) || null;
          const prevFb = resolveExactSfExistingForModal(prevData, prevNote);
          parsed = {
            source: sanitizeTerms(srcText || (activeSfMod === 'writing' ? '写作考官四维评分' : '口语考官四维评分')),
            scores: {},
            summary: '',
            strengths: [],
            improvements: [],
            modHint: activeSfMod,
            updatedAt: getNowIso()
          };
          if (prevFb && prevFb.verbatimTranscript) parsed.verbatimTranscript = prevFb.verbatimTranscript;
          if (prevFb && prevFb.upgradedAnswer) parsed.upgradedAnswer = prevFb.upgradedAnswer;
          if (prevFb && Array.isArray(prevFb.questionBreakdown) && prevFb.questionBreakdown.length) {
            parsed.questionBreakdown = prevFb.questionBreakdown;
          }
        }
        if (srcText) parsed.source = sanitizeTerms(srcText);
        if (!parsed.scores || typeof parsed.scores !== 'object') parsed.scores = {};

        const isWriting = activeSfMod === 'writing';
        const dimPairs = isWriting
          ? [['sf-fc', 'tr', s1], ['sf-lr', 'cc', s2], ['sf-gra', 'lr', s3], ['sf-pr', 'gra', s4]]
          : [['sf-fc', 'fc', s1], ['sf-lr', 'lr', s2], ['sf-gra', 'gra', s3], ['sf-pr', 'pr', s4]];
        let anyScoreOverridden = false;
        dimPairs.forEach(([inpId, dimKey, manualVal]) => {
          if (manualVal === undefined) return;
          if (!rawText || isScoreEdited(inpId) || parsed.scores[dimKey] === undefined) {
            if (parsed.scores[dimKey] !== manualVal) anyScoreOverridden = true;
            parsed.scores[dimKey] = manualVal;
          }
        });
        const calcOv = isWriting
          ? calcIeltsOverall({ listening: parsed.scores.tr, reading: parsed.scores.cc, writing: parsed.scores.lr, speaking: parsed.scores.gra })
          : calcIeltsOverall({ listening: parsed.scores.fc, reading: parsed.scores.lr, writing: parsed.scores.gra, speaking: parsed.scores.pr });
        if (calcOv && (anyScoreOverridden || parsed.scores.overall === undefined)) {
          parsed.scores.overall = calcOv;
        }
        mirrorExaminerScoresOnObj(parsed, parsed.scores, isWriting);
        parsed.scope = targetScope;
        parsed.slotKey = targetSlotKey;

        if (typeof saveExaminerFeedback === 'function') {
          saveExaminerFeedback(topicId, parsed, { slotKey: targetSlotKey, scope: targetScope });
        } else {
          updateNoteMemory(topicId, { examinerFeedback: parsed });
        }

        if (activeSfMod === 'speaking' && typeof trainerState !== 'undefined' && trainerState && trainerState.speaking) {
          trainerState.speaking.fbScopeView = targetScope;
        }

        closeSpeakingFeedbackModal();
        const refreshed = getMergedData();
        if (typeof renderSidebar === 'function') renderSidebar(refreshed);
        if (examState.active) {
          renderExamShell(refreshed);
        } else {
          renderAll();
          if (typeof refreshModuleCheckpointStrip === 'function' && MODULE_ORDER.includes(currentModule)) {
            refreshModuleCheckpointStrip(currentModule);
          }
        }
        const savedLabel = (activeSfMod === 'speaking' && activeSfHasMultiQ)
          ? (targetScope === 'topic' ? `${topicId} 整话题综合评语` : `${topicId} · ${extractQLabelFromSlotKey(targetSlotKey, 'Q1')} 单问评语`)
          : `${topicId} 第三方考官评语参考提示卡`;
        showToast(`已保存 ${savedLabel}！`);
      });
    }
  })();

  // =========================================================================
  // 9F. Manual Add / Online Edit Note Modal (Structured Diagnosis Rows - Zero Index Shift!)
  // =========================================================================
  const addModal = document.getElementById('add-modal');
  const fModule = document.getElementById('f-module');
  const fEditId = document.getElementById('f-edit-id');
  const addModalTitle = document.getElementById('add-modal-title');
  const btnSaveNote = document.getElementById('btn-save-note');
  const diagListEl = document.getElementById('f-diagnosis-list');
  const noteFormTextIds = ['f-source', 'f-title', 'f-band', 'f-prompt', 'f-attempt', 'f-baseline', 'f-writing', 'f-tags'];

  function serializeModelVersionsForEditor(arr) {
    const list = (Array.isArray(arr) ? arr : []).map(v => String((v && v.text) || '').replace(/\r\n?/g, '\n').trim()).filter(Boolean);
    if (!list.length) return '';
    if (list.length === 1) return list[0];
    return list.join('\n\n---\n\n');
  }

  function parseModelVersionsFromEditor(rawText, origCount) {
    const norm = sanitizeTerms(String(rawText || '').replace(/\r\n?/g, '\n')).trim();
    if (!norm) return [];
    if (/^\s*---+\s*$/m.test(norm)) {
      return norm.split(/^\s*---+\s*$/m).map(s => s.trim()).filter(Boolean);
    }
    if (/\n\s*\n/.test(norm) || origCount === 1) {
      return [norm];
    }
    return norm.split('\n').map(s => s.trim()).filter(Boolean);
  }

  function syncNoteModelFieldHint() {
    const writingEl = document.getElementById('f-writing');
    const lbl = writingEl && writingEl.parentElement && writingEl.parentElement.querySelector('label');
    if (lbl) lbl.textContent = 'Band 8.0+ 高分表达 / 范文（支持空行分段；多版本请用单独一行 --- 分隔）';
  }

  function appendDiagEditorRow(diag) {
    if (!diagListEl) return;
    const d = diag || { type: 'vocab', label: '要点', text: '' };
    const resolvedType = normalizeDiagnosisType(d.type);
    const row = document.createElement('div');
    row.className = 'diag-editor-row';
    const types = [
      ['grammar', '语法 grammar'],
      ['vocab', '词汇 / 搭配 vocab'],
      ['register', '语域 / 逻辑 register'],
      ['good', '亮点 / 保留 good']
    ];
    row.innerHTML = `
      <select class="form-control" data-diag-type style="padding:6px 8px;font-size:12px;">
        ${types.map(([val, lb]) => `<option value="${val}" ${resolvedType === val ? 'selected' : ''}>${lb}</option>`).join('')}
      </select>
      <input type="text" class="form-control" data-diag-label value="${escapeHtml(d.label || '要点')}" placeholder="标签（如 词汇升级）" style="padding:6px 8px;font-size:12.5px;">
      <input type="text" class="form-control" data-diag-text value="${escapeHtml(d.text || '')}" placeholder="诊断详情（支持 **加粗** / \`代码\` / ==高光==）" style="padding:6px 9px;font-size:12.5px;">
      <button type="button" class="card-icon-btn btn-danger-ghost" data-diag-del title="删除该诊断条（不影响其余行类型与标签）">×</button>
    `;
    const delBtn = row.querySelector('[data-diag-del]');
    if (delBtn) delBtn.addEventListener('click', () => row.remove());
    diagListEl.appendChild(row);
  }

  function readDiagEditorRows() {
    if (!diagListEl) return [];
    const out = [];
    diagListEl.querySelectorAll('.diag-editor-row').forEach(row => {
      const typeEl = row.querySelector('[data-diag-type]');
      const labelEl = row.querySelector('[data-diag-label]');
      const textEl = row.querySelector('[data-diag-text]');
      const text = sanitizeTerms((textEl && textEl.value || '').trim());
      if (!text) return;
      out.push({
        type: normalizeDiagnosisType(typeEl && typeEl.value),
        label: sanitizeTerms((labelEl && labelEl.value || '').trim()) || '要点',
        text
      });
    });
    return out;
  }

  function clearNoteModalFields() {
    if (fEditId) fEditId.value = '';
    noteFormTextIds.forEach(fid => {
      const el = document.getElementById(fid);
      if (el) el.value = '';
    });
    if (diagListEl) diagListEl.innerHTML = '';
  }

  function openAddModal() {
    clearNoteModalFields();
    syncNoteModelFieldHint();
    if (fModule) {
      fModule.value = MODULE_ORDER.includes(currentModule) ? currentModule : 'listening';
      fModule.disabled = false;
    }
    if (addModalTitle) addModalTitle.textContent = '手动新增离线笔记';
    if (btnSaveNote) btnSaveNote.textContent = '保存笔记';
    appendDiagEditorRow({ type: 'vocab', label: '词汇升级', text: '' });
    if (addModal) addModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function openEditNoteModal(note) {
    clearNoteModalFields();
    syncNoteModelFieldHint();
    if (fEditId) fEditId.value = note.id;
    if (fModule) {
      fModule.value = note.module || 'writing';
      fModule.disabled = true;
    }
    if (addModalTitle) addModalTitle.textContent = `编辑笔记 · ${note.id}`;
    if (btnSaveNote) btnSaveNote.textContent = '保存修改';

    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    setV('f-source', note.source || '');
    setV('f-title', note.title || '');
    setV('f-band', note.band || '');
    setV('f-prompt', note.prompt || '');
    setV('f-attempt', note.attempt || '');
    setV('f-baseline', note.baseline || '');
    setV('f-tags', (note.tags || []).join(', '));

    (note.diagnosis || []).forEach(d => appendDiagEditorRow(d));
    const modelArr = (note.module === 'speaking' && note.speakingCard && note.speakingCard.versions)
      ? note.speakingCard.versions
      : (note.writingVersions || []);
    setV('f-writing', serializeModelVersionsForEditor(modelArr));
    if (addModal) addModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
  }

  function closeAddModal() {
    if (addModal) addModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  (function bindAddEditModalOnce() {
    const btnOpen = document.getElementById('btn-open-add');
    const btnClose = document.getElementById('btn-close-modal');
    const btnCancel = document.getElementById('btn-cancel-modal');
    const btnAddDiag = document.getElementById('btn-add-diag-row');

    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openAddModal(); });
    if (btnClose) btnClose.addEventListener('click', closeAddModal);
    if (btnCancel) btnCancel.addEventListener('click', closeAddModal);
    if (addModal) addModal.addEventListener('click', e => { if (e.target === addModal) closeAddModal(); });
    if (btnAddDiag) btnAddDiag.addEventListener('click', () => appendDiagEditorRow({ type: 'vocab', label: '要点', text: '' }));

    if (btnSaveNote) {
      btnSaveNote.addEventListener('click', () => {
        const editId = fEditId ? fEditId.value.trim() : '';
        const mod = fModule ? fModule.value : 'writing';
        const getV = id => { const el = document.getElementById(id); return sanitizeTerms((el && el.value || '').trim()); };
        const title = getV('f-title');
        const prompt = getV('f-prompt');
        if (!title && !prompt) { showToast('请至少填写「标题」或「原题」'); return; }

        const today = getTodayIso();
        const data = getMergedData();
        const diagnosis = readDiagEditorRows();
        const rawWritingVal = (document.getElementById('f-writing') && document.getElementById('f-writing').value) || '';
        const tags = getV('f-tags').split(/[,，]/).map(s => s.trim()).filter(Boolean);

        if (editId) {
          const orig = data.notes.find(n => n.id === editId);
          if (!orig) { closeAddModal(); return; }
          const origModelArr = (mod === 'speaking' && orig.speakingCard && Array.isArray(orig.speakingCard.versions))
            ? orig.speakingCard.versions
            : (Array.isArray(orig.writingVersions) ? orig.writingVersions : []);
          const modelLines = parseModelVersionsFromEditor(rawWritingVal, origModelArr.length);
          const prevEdited = (localState.editedNotes && localState.editedNotes[editId]) || null;
          const updated = {
            ...orig,
            source: getV('f-source') || orig.source || '自定义笔记',
            title: title || orig.title,
            band: getV('f-band'),
            prompt,
            attempt: getV('f-attempt'),
            baseline: getV('f-baseline'),
            diagnosis,
            tags,
            updatedAt: typeof nextMonotonicIso === 'function'
              ? nextMonotonicIso(orig && orig.updatedAt, prevEdited && prevEdited.updatedAt)
              : getNowIso()
          };
          if (mod === 'speaking') {
            if (modelLines.length || orig.speakingCard) {
              const prevSc = orig.speakingCard || { part: 'Speaking' };
              updated.speakingCard = {
                ...prevSc,
                versions: modelLines.map((text, idx) => {
                  const prevV = (prevSc.versions && prevSc.versions[idx]) || {};
                  return {
                    ...(typeof prevV.qIdx === 'number' ? { qIdx: prevV.qIdx } : {}),
                    ...(Array.isArray(prevV.qIdxs) ? { qIdxs: prevV.qIdxs } : {}),
                    tag: prevV.tag || `版本 ${idx + 1} · Band 8.0+`,
                    text,
                    note: prevV.note || ''
                  };
                })
              };
            }
          } else if (modelLines.length || (orig.writingVersions && orig.writingVersions.length)) {
            updated.writingVersions = modelLines.map((text, idx) => {
              const prevV = (orig.writingVersions && orig.writingVersions[idx]) || {};
              return { tag: prevV.tag || `版本 ${idx + 1} · Band 8.0+`, text, note: prevV.note || '' };
            });
          }

          const addedIdx = (localState.addedNotes || []).findIndex(n => n.id === editId);
          if (addedIdx >= 0) localState.addedNotes[addedIdx] = updated;
          localState.editedNotes[editId] = updated;
          baseData.meta.lastUpdated = today;
          markDirty();
          closeAddModal();
          renderAll();
          showToast(`已更新笔记 ${editId}，纯离线使用记得点「💾 保存离线本」固化保存`);
          return;
        }

        const modelLines = parseModelVersionsFromEditor(rawWritingVal, 0);
        const usedIds = new Set(data.notes.map(n => n.id));
        const id = allocateNextNoteId(mod, usedIds);
        const formattedModel = modelLines.map((text, idx) => ({ tag: `版本 ${idx + 1} · Band 8.0+`, text, note: '' }));
        const newNote = {
          id,
          module: mod,
          date: today,
          source: getV('f-source') || '自定义笔记',
          title: title || prompt.slice(0, 24),
          band: getV('f-band'),
          prompt,
          attempt: getV('f-attempt'),
          verdict: '',
          diagnosis,
          baseline: getV('f-baseline'),
          writingVersions: mod === 'speaking' ? [] : formattedModel,
          speakingCard: mod === 'speaking' && formattedModel.length ? { part: 'Speaking', versions: formattedModel } : undefined,
          extensions: [],
          tags
        };

        localState.addedNotes.push(newNote);
        baseData.meta.lastUpdated = today;
        markDirty();
        clearNoteModalFields();
        closeAddModal();
        navigateTo(mod, 'notes');
        showToast(`已保存 ${id}，纯离线使用可点「💾 保存离线本」固化备份`);
      });
    }
  })();

  // =========================================================================
  // 9G. Quick-Add Word/Phrase Modal (⚡ 极速录词)
  // =========================================================================
  const quickWordModal = document.getElementById('quick-word-modal');
  function syncQuickWordTierOptions(mod) {
    const tierSel = document.getElementById('qw-tier');
    if (!tierSel) return;
    const existingT4 = tierSel.querySelector('option[value="T4"]');
    if (mod === 'reading') {
      if (!existingT4) {
        const opt = document.createElement('option');
        opt.value = 'T4';
        opt.textContent = 'T4 · 阅读拓展混眼熟';
        tierSel.appendChild(opt);
      }
    } else if (existingT4) {
      if (tierSel.value === 'T4') tierSel.value = 'T1';
      existingT4.remove();
    }
  }

  function openQuickWordModal(prefMod) {
    const modSel = document.getElementById('qw-module');
    const targetMod = MODULE_ORDER.includes(prefMod) ? prefMod : (MODULE_ORDER.includes(currentModule) ? currentModule : 'listening');
    if (modSel) modSel.value = targetMod;
    syncQuickWordTierOptions(targetMod);
    ['qw-word', 'qw-meaning', 'qw-tip'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const srsChk = document.getElementById('qw-add-srs');
    if (srsChk) srsChk.checked = true;
    const fillBtn = document.getElementById('btn-qw-dict-fill');
    if (fillBtn) {
      fillBtn.disabled = false;
      fillBtn.textContent = '🔍 查词典自动填释义';
    }
    if (quickWordModal) quickWordModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
    const qwInp = document.getElementById('qw-word');
    if (qwInp) {
      if (typeof focusForExplicitTyping === 'function') focusForExplicitTyping(qwInp);
      else { try { qwInp.focus(); } catch (e) {} }
    }
  }
  function closeQuickWordModal() {
    if (quickWordModal) quickWordModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  async function autoFillQuickWordMeaningFromDict() {
    const wordEl = document.getElementById('qw-word');
    const meaningEl = document.getElementById('qw-meaning');
    const modEl = document.getElementById('qw-module');
    const fillBtn = document.getElementById('btn-qw-dict-fill');
    const word = String((wordEl && wordEl.value) || '').trim();
    const mod = (modEl && modEl.value) || 'listening';
    if (!word) {
      showToast('请先输入英文单词或搭配');
      if (wordEl) wordEl.focus();
      return;
    }

    let found = '';
    if (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function') {
      found = String(window.resolveWordMeaningQuick(mod, word, { asyncBackfill: false }) || '').trim();
    }
    if (!found && typeof window !== 'undefined' && window.__IELTS_DICT_API__ && typeof window.__IELTS_DICT_API__.searchOfflineDict === 'function') {
      if (fillBtn) {
        fillBtn.disabled = true;
        fillBtn.textContent = '⏳ 查词中…';
      }
      try {
        const res = await window.__IELTS_DICT_API__.searchOfflineDict(word, getMergedData(), { limit: 4 });
        const list = (res && Array.isArray(res.results)) ? res.results : [];
        const low = word.toLowerCase();
        const best = list.find(r => r && String(r.wordLow || r.word || '').toLowerCase() === low) || list[0];
        if (best) {
          found = String(best.cnDef || best.enDef || '').replace(/\s*\n+\s*/g, '; ').trim();
        }
      } catch (e) {
      } finally {
        if (fillBtn) {
          fillBtn.disabled = false;
          fillBtn.textContent = '🔍 查词典自动填释义';
        }
      }
    }

    if (found) {
      if (meaningEl) meaningEl.value = found.slice(0, 220);
      showToast(`已自动填充释义：${found.slice(0, 40)}${found.length > 40 ? '…' : ''}`);
    } else {
      showToast('离线词典未命中该词条，请手动填写中文释义');
      if (meaningEl) meaningEl.focus();
    }
  }

  function saveQuickWord() {
    const mod = (document.getElementById('qw-module') && document.getElementById('qw-module').value) || 'listening';
    const rawTier = (document.getElementById('qw-tier') && document.getElementById('qw-tier').value) || 'T1';
    const tier = (rawTier === 'T4' && mod !== 'reading') ? 'T1' : normalizeVocabTier(rawTier);
    const w = sanitizeTerms((document.getElementById('qw-word') && document.getElementById('qw-word').value || '').trim());
    const m = sanitizeTerms((document.getElementById('qw-meaning') && document.getElementById('qw-meaning').value || '').trim());
    const kindSel = (document.getElementById('qw-kind') && document.getElementById('qw-kind').value) || 'auto';
    const tip = sanitizeTerms((document.getElementById('qw-tip') && document.getElementById('qw-tip').value || '').trim());
    const srsChk = document.getElementById('qw-add-srs');
    const shouldAddSrs = srsChk ? Boolean(srsChk.checked) : true;

    if (!w || !m) { showToast('请填写英文词条与中文释义'); return; }
    const k = kindSel === 'auto' ? (w.includes(' ') ? 'phrase' : 'word') : kindSel;
    const low = w.toLowerCase();
    const modPrefix = MODULE_PREFIX[mod] || 'W';
    const customPackId = `PK-${modPrefix}-CUSTOM`;

    const dataBefore = getMergedData();
    const existingCustomPack = (dataBefore.packs || []).find(p => p && p.id === customPackId);
    const existedInPack = Boolean(
      existingCustomPack && Array.isArray(existingCustomPack.items) &&
      existingCustomPack.items.some(it => it && String(it.w || '').trim().toLowerCase() === low)
    );
    const existedInLocal = (localState.customWords || []).some(cw => cw && cw.mod === mod && String(cw.w || '').trim().toLowerCase() === low);
    const isUpdate = existedInPack || existedInLocal;

    localState.customWords = (localState.customWords || []).filter(cw => !(cw && cw.mod === mod && String(cw.w || '').trim().toLowerCase() === low));
    localState.customWords.push({ mod, tier, w, m, k, tip, createdAt: getTodayIso() });
    // Clear tombstone if user intentionally re-adds a previously deleted custom word
    localState.deletedCustomWords = (localState.deletedCustomWords || []).filter(d => !isDeletedCustomWordEntryMatch(d, mod, low));

    let srsEnrolled = false;
    let preservedSrsLevel = 0;
    if (shouldAddSrs && typeof setSrsRating === 'function') {
      const existingSrsKey = typeof srsKey === 'function' ? srsKey(mod, w) : `w:${mod}:${low}`;
      const existingSrs = dataBefore && dataBefore.srs ? dataBefore.srs[existingSrsKey] : null;
      const existingLv = Number(existingSrs && existingSrs.level) || 0;
      if (existingLv >= 1) {
        preservedSrsLevel = existingLv;
      } else {
        setSrsRating(mod, w, m, 1, false);
        srsEnrolled = true;
      }
    }

    baseData.meta.lastUpdated = getTodayIso();
    markDirty();

    window._pendingCustomPackJump = { mod, packId: customPackId };
    if (packUiState[mod]) {
      packUiState[mod].tier = 'all';
      packUiState[mod].partId = customPackId;
      packUiState[mod].partPage = 0;
      packUiState[mod].manualTierLock = true;
    }

    closeQuickWordModal();
    if (currentModule === 'focus' || currentView === 'packs' || currentView === 'train') {
      renderAll();
    } else {
      renderSidebar(getMergedData());
    }
    const srsSuffix = srsEnrolled
      ? ' · 已加入今日 SRS (L1)'
      : (preservedSrsLevel >= 1 ? ` · 保留原 SRS L${preservedSrsLevel}` : '');
    showToast(isUpdate
      ? `已更新自定义词条：${w}（${customPackId}${srsSuffix}）`
      : `已收录「${w}」到 ${customPackId}${srsSuffix}`);
  }

  (function bindQuickWordModalOnce() {
    const btnOpen = document.getElementById('btn-open-quick-word');
    const btnClose = document.getElementById('btn-close-quick-word');
    const btnCancel = document.getElementById('btn-cancel-quick-word');
    const btnSave = document.getElementById('btn-save-quick-word');
    const btnDictFill = document.getElementById('btn-qw-dict-fill');
    const modSel = document.getElementById('qw-module');
    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openQuickWordModal(); });
    if (btnClose) btnClose.addEventListener('click', closeQuickWordModal);
    if (btnCancel) btnCancel.addEventListener('click', closeQuickWordModal);
    if (quickWordModal) quickWordModal.addEventListener('click', e => { if (e.target === quickWordModal) closeQuickWordModal(); });
    if (btnSave) btnSave.addEventListener('click', saveQuickWord);
    if (btnDictFill) btnDictFill.addEventListener('click', () => { autoFillQuickWordMeaningFromDict(); });
    if (modSel) modSel.addEventListener('change', () => syncQuickWordTierOptions(modSel.value));
    ['qw-word', 'qw-meaning', 'qw-tip'].forEach(fid => {
      const el = document.getElementById(fid);
      if (el) el.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveQuickWord(); }
      });
    });
  })();

  // =========================================================================
  // 9G-2. Dual-Mode Quick Note / Tips & Topic Note Card Modal (#quick-note-modal)
  // =========================================================================
  const quickNoteModal = document.getElementById('quick-note-modal');
  const QN_FALLBACK_PRESET_TAGS = {
    listening: ['审题预判', '干扰项/转折', '单复数拼写', '同义替换', '地图/多选'],
    reading: ['定位词', '长难句', 'T/F/NG', '段落配对', '时间分配'],
    writing: ['Task1图表', 'Task2论点', '高分句型', '中式避坑', '逻辑衔接'],
    speaking: ['Part1高频', 'Part2串题', 'Part3拓展', '地道词块', '发音流利']
  };
  const qnState = { activeMode: 'tip', promoteFrom: null };

  function getQnTagsArray() {
    const inp = document.getElementById('qn-tags');
    if (!inp) return [];
    return inp.value.split(/[,，]/).map(s => s.trim()).filter(Boolean);
  }

  function setQnTagsArray(arr) {
    const inp = document.getElementById('qn-tags');
    const cleanArr = qnState.activeMode === 'tip' ? (arr.length ? [arr[0]] : []) : arr;
    if (inp) inp.value = cleanArr.join(', ');
    syncQnPresetTagActive();
  }

  function syncQnPresetTagActive() {
    const list = getQnTagsArray();
    const curSet = qnState.activeMode === 'tip'
      ? new Set(list.length ? [list[0]] : [])
      : new Set(list);
    const box = document.getElementById('qn-preset-tags');
    if (!box) return;
    box.querySelectorAll('.qn-preset-chip').forEach(btn => {
      btn.classList.toggle('active', curSet.has(btn.dataset.qnTag));
    });
  }

  function updateQnTagsLabelHint() {
    const tagsInp = document.getElementById('qn-tags');
    const tagsGroup = tagsInp && tagsInp.closest('.form-group');
    const lbl = tagsGroup && tagsGroup.querySelector('label[for="qn-tags"]');
    if (qnState.activeMode === 'tip') {
      if (lbl) lbl.textContent = '标签分类 · 便签单标签（点击切换）';
      if (tagsInp) tagsInp.placeholder = '如：审题预判（便签单标签，点上方芯片切换或直接输入）';
    } else {
      if (lbl) lbl.textContent = '标签分类（点选预设标签或输入自定义标签，逗号分隔）';
      if (tagsInp) tagsInp.placeholder = '如：审题预判, 同义替换, 考前必看';
    }
  }

  function renderQnPresetTags(mod) {
    const box = document.getElementById('qn-preset-tags');
    if (!box) return;
    const pool = (typeof KB_PRESET_TAGS !== 'undefined' && KB_PRESET_TAGS && KB_PRESET_TAGS[mod])
      ? KB_PRESET_TAGS[mod]
      : (QN_FALLBACK_PRESET_TAGS[mod] || QN_FALLBACK_PRESET_TAGS.listening);
    const list = getQnTagsArray();
    const curSet = qnState.activeMode === 'tip'
      ? new Set(list.length ? [list[0]] : [])
      : new Set(list);
    const modeHintHtml = qnState.activeMode === 'tip'
      ? '<span class="qn-tag-mode-hint" style="font-size:11px;color:var(--ink-faint);align-self:center;margin-right:2px;">便签单标签（点击切换）：</span>'
      : '';
    box.innerHTML = modeHintHtml + pool.map(tag => `
      <button type="button" class="qn-preset-chip ${curSet.has(tag) ? 'active' : ''}" data-qn-tag="${escapeHtml(tag)}"># ${escapeHtml(tag)}</button>
    `).join('');
    box.querySelectorAll('.qn-preset-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.qnTag;
        const cur = getQnTagsArray();
        if (qnState.activeMode === 'tip') {
          if (cur.length >= 1 && cur[0] === t) setQnTagsArray([]);
          else setQnTagsArray([t]);
        } else {
          const idx = cur.indexOf(t);
          if (idx >= 0) cur.splice(idx, 1);
          else cur.push(t);
          setQnTagsArray(cur);
        }
      });
    });
    updateQnTagsLabelHint();
  }

  function updateQnCardTypeHint() {
    const typeSel = document.getElementById('qn-card-type');
    const hintEl = document.getElementById('qn-card-body-hint');
    const bodyEl = document.getElementById('qn-card-body');
    const t = (typeSel && typeSel.value) || 'note';
    if (t === 'rules') {
      if (hintEl) hintEl.textContent = '要点法则清单：每行一条规则；以 [!] 开头的行将自动渲染为避坑警示样式（tone: "muted"）。';
      if (bodyEl) bodyEl.placeholder = '每行一条要点，例如：\n听到 however / actually 立刻警惕 ==转折修正==\n[!] 避免 ~~accomodation~~ 漏写双 m';
    } else if (t === 'table') {
      if (hintEl) hintEl.textContent = '对照表格：每行用 | 分隔列（单元格内竖线请写 \\|），第 1 行为表头（可写 --- 分隔行），支持 ==高光== / ~~避坑~~ / `词块`。';
      if (bodyEl) bodyEl.placeholder = '| 常见表达 | Band 8.0 升级 | 避坑提示 |\n| --- | --- | --- |\n| cut down | ==curb / mitigate== | 避开 ~~cut down~~ 口语 |';
    } else {
      if (hintEl) hintEl.textContent = '自由多段笔记：支持 ### 小标题、- 列表要点、> 引用、空行分段，以及 ==高光== / ~~避坑~~ / `词块` / **加粗**。';
      if (bodyEl) bodyEl.placeholder = '### 核心方法\n- 第一步：圈定 ==限定词与否定词==\n- 避坑：切忌 ~~看到原词就秒选~~';
    }
  }

  function switchQnMode(mode) {
    const m = mode === 'card' ? 'card' : 'tip';
    qnState.activeMode = m;
    const editModeEl = document.getElementById('qn-edit-mode');
    if (editModeEl) editModeEl.value = m;
    const tabTip = document.getElementById('qn-tab-tip');
    const tabCard = document.getElementById('qn-tab-card');
    const paneTip = document.getElementById('qn-pane-tip');
    const paneCard = document.getElementById('qn-pane-card');
    if (tabTip) {
      tabTip.classList.toggle('active', m === 'tip');
      tabTip.setAttribute('aria-selected', m === 'tip' ? 'true' : 'false');
    }
    if (tabCard) {
      tabCard.classList.toggle('active', m === 'card');
      tabCard.setAttribute('aria-selected', m === 'card' ? 'true' : 'false');
    }
    if (paneTip) paneTip.style.display = m === 'tip' ? 'flex' : 'none';
    if (paneCard) paneCard.style.display = m === 'card' ? 'flex' : 'none';
    if (m === 'tip') {
      const cur = getQnTagsArray();
      if (cur.length > 1) setQnTagsArray([cur[0]]);
    }
    const modSel = document.getElementById('qn-module');
    renderQnPresetTags((modSel && modSel.value) || 'listening');
  }

  function serializeKbCardBodyForEditor(card) {
    if (!card) return '';
    if (card.type === 'rules') {
      return (Array.isArray(card.items) ? card.items : []).map(it => {
        const isObj = it && typeof it === 'object';
        const txt = isObj ? String(it.text || '') : String(it || '');
        return (isObj && it.tone === 'muted') ? `[!] ${txt}` : txt;
      }).filter(Boolean).join('\n');
    }
    if (card.type === 'table') {
      const hdrs = Array.isArray(card.headers) ? card.headers : [];
      const rows = Array.isArray(card.rows) ? card.rows : [];
      const lines = [];
      if (hdrs.length) {
        lines.push('| ' + hdrs.map(escapeMarkdownTableCell).join(' | ') + ' |');
        lines.push('| ' + hdrs.map(() => '---').join(' | ') + ' |');
      }
      rows.forEach(r => {
        if (Array.isArray(r)) lines.push('| ' + r.map(escapeMarkdownTableCell).join(' | ') + ' |');
      });
      return lines.join('\n');
    }
    if (typeof card.body === 'string' && card.body.trim()) return card.body;
    if (Array.isArray(card.items) && card.items.length) {
      return card.items.map(it => '- ' + (typeof it === 'object' ? (it.text || '') : String(it || ''))).join('\n');
    }
    return '';
  }

  function applyQnRichInsert(kind) {
    const ta = qnState.activeMode === 'card'
      ? document.getElementById('qn-card-body')
      : document.getElementById('qn-tip-text');
    if (!ta) return;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    const val = ta.value || '';
    const sel = val.slice(start, end);

    let inserted = '';
    let selOffsetStart = 0;
    let selOffsetEnd = 0;

    if (kind === 'highlight') {
      const inner = sel || '高亮表达';
      inserted = `==${inner}==`;
      selOffsetStart = 2;
      selOffsetEnd = 2 + inner.length;
    } else if (kind === 'muted') {
      const inner = sel || '避坑错例';
      inserted = `~~${inner}~~`;
      selOffsetStart = 2;
      selOffsetEnd = 2 + inner.length;
    } else if (kind === 'code') {
      const inner = sel || '高分词块';
      inserted = '`' + inner + '`';
      selOffsetStart = 1;
      selOffsetEnd = 1 + inner.length;
    } else if (kind === 'bold') {
      const inner = sel || '加粗要点';
      inserted = `**${inner}**`;
      selOffsetStart = 2;
      selOffsetEnd = 2 + inner.length;
    } else if (kind === 'bullet') {
      if (sel && sel.includes('\n')) {
        inserted = sel.split('\n').map(l => (l.trim() ? `- ${l.replace(/^[-*•]\s+/, '')}` : l)).join('\n');
        selOffsetStart = 0;
        selOffsetEnd = inserted.length;
      } else {
        const needsNewline = start > 0 && val[start - 1] !== '\n';
        const inner = sel || '要点';
        inserted = (needsNewline ? '\n' : '') + `- ${inner}`;
        selOffsetStart = (needsNewline ? 1 : 0) + 2;
        selOffsetEnd = inserted.length;
      }
    } else {
      return;
    }

    ta.value = val.slice(0, start) + inserted + val.slice(end);
    ta.focus();
    try { ta.setSelectionRange(start + selOffsetStart, start + selOffsetEnd); } catch (e) {}
  }

  function openQuickNoteModal(opts) {
    if (!quickNoteModal) return;
    const o = typeof opts === 'string' ? { mode: 'tip', mod: opts } : (opts || {});
    const data = getMergedData();
    const defaultMod = MODULE_ORDER.includes(o.mod)
      ? o.mod
      : (MODULE_ORDER.includes(currentModule) ? currentModule : 'listening');

    const titleEl = document.getElementById('qn-modal-title');
    const editIdEl = document.getElementById('qn-edit-id');
    const origModEl = document.getElementById('qn-edit-orig-mod');
    const tabsEl = document.getElementById('qn-mode-tabs');
    const modSel = document.getElementById('qn-module');
    const srcEl = document.getElementById('qn-source');
    const pinEl = document.getElementById('qn-pinned');
    const tipTextEl = document.getElementById('qn-tip-text');
    const tipToneEl = document.getElementById('qn-tip-tone');
    const splitEl = document.getElementById('qn-split-lines');
    const splitWrapEl = document.getElementById('qn-split-wrap');
    const cardTitleEl = document.getElementById('qn-card-title');
    const cardSubEl = document.getElementById('qn-card-subtitle');
    const cardTypeEl = document.getElementById('qn-card-type');
    const cardBodyEl = document.getElementById('qn-card-body');
    const tagsEl = document.getElementById('qn-tags');

    // Reset all fields
    qnState.promoteFrom = null;
    if (editIdEl) editIdEl.value = '';
    if (origModEl) origModEl.value = '';
    if (modSel) { modSel.value = defaultMod; modSel.disabled = false; }
    if (srcEl) srcEl.value = o.source || '';
    if (pinEl) pinEl.checked = Boolean(o.pinned);
    if (tipTextEl) tipTextEl.value = '';
    if (tipToneEl) tipToneEl.value = 'good';
    if (splitEl) splitEl.checked = false;
    if (splitWrapEl) splitWrapEl.style.display = '';
    if (cardTitleEl) cardTitleEl.value = '';
    if (cardSubEl) cardSubEl.value = '';
    if (cardTypeEl) cardTypeEl.value = 'note';
    if (cardBodyEl) cardBodyEl.value = '';
    if (tagsEl) tagsEl.value = '';
    if (tabsEl) tabsEl.style.display = 'grid';

    let targetMode = o.mode === 'card' ? 'card' : 'tip';
    let focusTargetId = 'qn-tip-text';

    if (o.editTipId) {
      const tCard = typeof getTipsCard === 'function' ? getTipsCard(data, defaultMod) : null;
      const tip = tCard && Array.isArray(tCard.items) ? tCard.items.find(it => it && it.id === o.editTipId) : null;
      if (tip) {
        targetMode = 'tip';
        if (titleEl) titleEl.textContent = '✏️ 编辑随手便签';
        if (editIdEl) editIdEl.value = tip.id;
        if (origModEl) origModEl.value = defaultMod;
        if (tabsEl) tabsEl.style.display = 'none';
        if (splitWrapEl) splitWrapEl.style.display = 'none';
        if (tipTextEl) tipTextEl.value = tip.text || '';
        if (tipToneEl) tipToneEl.value = tip.tone === 'muted' ? 'muted' : 'good';
        if (srcEl) srcEl.value = tip.source || '';
        if (pinEl) pinEl.checked = Boolean(tip.pinned);
        if (tagsEl) tagsEl.value = tip.tag || '';
        focusTargetId = 'qn-tip-text';
      }
    } else if (o.editCardId) {
      const card = (data.knowledge || []).find(k => k && k.id === o.editCardId);
      if (card) {
        targetMode = 'card';
        if (titleEl) titleEl.textContent = `✏️ 编辑知识卡片 · ${card.id}`;
        if (editIdEl) editIdEl.value = card.id;
        if (origModEl) origModEl.value = card.module || defaultMod;
        if (modSel) modSel.value = card.module || defaultMod;
        if (tabsEl) tabsEl.style.display = 'none';
        if (cardTitleEl) cardTitleEl.value = card.title || '';
        if (cardSubEl) cardSubEl.value = card.subtitle || '';
        if (cardTypeEl) cardTypeEl.value = ['note', 'rules', 'table'].includes(card.type) ? card.type : 'note';
        if (cardBodyEl) cardBodyEl.value = serializeKbCardBodyForEditor(card);
        if (srcEl) srcEl.value = card.source || '';
        if (pinEl) pinEl.checked = Boolean(card.pinned);
        if (tagsEl) tagsEl.value = Array.isArray(card.tags) ? card.tags.join(', ') : '';
        focusTargetId = 'qn-card-body';
      }
    } else if (o.promoteTip) {
      const pt = o.promoteTip;
      targetMode = 'card';
      qnState.promoteFrom = { mod: pt.mod || defaultMod, tipId: pt.tipId || pt.id || '' };
      if (titleEl) titleEl.textContent = '⬆️ 升级便签为专题笔记卡';
      if (modSel) modSel.value = pt.mod || defaultMod;
      if (cardTitleEl) cardTitleEl.value = stripRich(pt.text || '').slice(0, 32);
      if (cardTypeEl) cardTypeEl.value = 'note';
      if (cardBodyEl) cardBodyEl.value = pt.text || '';
      if (srcEl) srcEl.value = pt.source || '';
      if (pinEl) pinEl.checked = Boolean(pt.pinned);
      if (tagsEl) tagsEl.value = pt.tag || '';
      focusTargetId = 'qn-card-title';
    } else {
      if (titleEl) titleEl.textContent = targetMode === 'card' ? '📝 新建专题笔记卡' : '💡 随手记笔记 / 小技巧';
      focusTargetId = targetMode === 'card' ? 'qn-card-title' : 'qn-tip-text';
    }

    switchQnMode(targetMode);
    updateQnCardTypeHint();
    renderQnPresetTags((modSel && modSel.value) || defaultMod);
    quickNoteModal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
    const focusQnField = () => {
      const el = document.getElementById(focusTargetId);
      if (!el) return;
      if (typeof focusForExplicitTyping === 'function') focusForExplicitTyping(el);
      else { try { el.focus(); } catch (e) {} }
    };
    if (o.deferFocus && typeof setTimeout === 'function') {
      setTimeout(focusQnField, 0);
    } else {
      focusQnField();
    }
  }

  function closeQuickNoteModal() {
    qnState.promoteFrom = null;
    if (quickNoteModal) quickNoteModal.classList.remove('open');
    if (typeof resumeDrillTimerFromModal === 'function') resumeDrillTimerFromModal();
  }

  function saveQuickNoteFromModal() {
    const mode = qnState.activeMode === 'card' ? 'card' : 'tip';
    const editId = ((document.getElementById('qn-edit-id') && document.getElementById('qn-edit-id').value) || '').trim();
    const origMod = ((document.getElementById('qn-edit-orig-mod') && document.getElementById('qn-edit-orig-mod').value) || '').trim();
    const mod = (document.getElementById('qn-module') && document.getElementById('qn-module').value) || 'listening';
    const source = sanitizeTerms(((document.getElementById('qn-source') && document.getElementById('qn-source').value) || '').trim());
    const pinned = Boolean(document.getElementById('qn-pinned') && document.getElementById('qn-pinned').checked);
    const tags = getQnTagsArray().map(sanitizeTerms).filter(Boolean);

    if (mode === 'tip') {
      const rawText = sanitizeTerms(((document.getElementById('qn-tip-text') && document.getElementById('qn-tip-text').value) || '').trim());
      if (!rawText) { showToast('请输入便签内容'); return; }
      const tone = (document.getElementById('qn-tip-tone') && document.getElementById('qn-tip-tone').value) === 'muted' ? 'muted' : 'good';
      const splitChecked = Boolean(document.getElementById('qn-split-lines') && document.getElementById('qn-split-lines').checked);
      const primaryTag = tags[0] || '';

      if (editId) {
        if (origMod && origMod !== mod && typeof deleteQuickTip === 'function') {
          deleteQuickTip(origMod, editId);
        }
        upsertQuickTip(mod, { id: editId, text: rawText, tone, tag: primaryTag, source, pinned });
        closeQuickNoteModal();
        if (examState.active && typeof refreshExamPinnedDrawer === 'function') refreshExamPinnedDrawer();
        else renderAll();
        showToast('已更新随手便签！');
        return;
      }

      const rawLines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const shouldSplit = splitChecked && rawLines.length > 1;
      if (shouldSplit) {
        const cleanedLines = rawLines.map(l => l.replace(/^(?:[-*•]\s+|\d+[.)、]\s+)/, '').trim()).filter(Boolean);
        // Save in reverse so first pasted line stays on top when newest-first
        for (let i = cleanedLines.length - 1; i >= 0; i--) {
          upsertQuickTip(mod, { text: cleanedLines[i], tone, tag: primaryTag, source, pinned });
        }
        closeQuickNoteModal();
        if (examState.active && typeof refreshExamPinnedDrawer === 'function') refreshExamPinnedDrawer();
        else renderAll();
        showToast(`已按你的勾选拆分为 ${cleanedLines.length} 条随手便签！`);
        return;
      }

      upsertQuickTip(mod, { text: rawText, tone, tag: primaryTag, source, pinned });
      closeQuickNoteModal();
      if (examState.active && typeof refreshExamPinnedDrawer === 'function') refreshExamPinnedDrawer();
      else renderAll();
      showToast(pinned ? '已存入并置顶到考前锦囊！' : '已存入本科随手技巧流！');
      return;
    }

    // Card mode ('note' | 'rules' | 'table')
    const cardTitle = sanitizeTerms(((document.getElementById('qn-card-title') && document.getElementById('qn-card-title').value) || '').trim());
    const cardSub = sanitizeTerms(((document.getElementById('qn-card-subtitle') && document.getElementById('qn-card-subtitle').value) || '').trim());
    const cardType = (document.getElementById('qn-card-type') && document.getElementById('qn-card-type').value) || 'note';
    const cardBodyRaw = sanitizeTerms(((document.getElementById('qn-card-body') && document.getElementById('qn-card-body').value) || '').trim());

    if (!cardTitle) { showToast('请填写专题卡片标题'); return; }
    if (!cardBodyRaw) { showToast('请填写卡片正文内容'); return; }

    const data = getMergedData();
    const origCard = editId ? (data.knowledge || []).find(k => k && k.id === editId) : null;
    let targetId = editId;
    if (editId && origMod && origMod !== mod) {
      if (typeof deleteKbCard === 'function') deleteKbCard(editId);
      targetId = typeof nextKbId === 'function' ? nextKbId(mod) : allocateNextKbId(mod, new Set(data.knowledge.map(k => k.id)));
    } else if (!targetId) {
      targetId = typeof nextKbId === 'function' ? nextKbId(mod, data) : allocateNextKbId(mod, new Set(data.knowledge.map(k => k.id)));
    }

    const baseCard = {
      id: targetId,
      module: mod,
      title: cardTitle,
      type: cardType,
      pinned
    };
    if (cardSub) baseCard.subtitle = cardSub;
    if (tags.length) baseCard.tags = tags;
    if (source) baseCard.source = source;

    if (cardType === 'rules') {
      const items = cardBodyRaw.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
        const clean = line.replace(/^[-*•]\s+/, '').trim();
        if (/^(?:\[!\]|［!］)\s*/.test(clean)) {
          return { tone: 'muted', text: clean.replace(/^(?:\[!\]|［!］)\s*/, '').trim() };
        }
        return { tone: 'good', text: clean };
      }).filter(it => it.text);
      if (!items.length) { showToast('请至少填写一条要点法则'); return; }
      baseCard.items = items;
    } else if (cardType === 'table') {
      const rawRows = cardBodyRaw.split(/\r?\n/).map(l => l.trim()).filter(l => l.includes('|'));
      const parsedRows = rawRows.map(splitMarkdownTableRow).filter(cells => cells.length >= 2 && !cells.every(c => /^:?-{2,}:?$/.test(c)));
      if (parsedRows.length < 2) {
        showToast('表格格式至少需包含 1 行表头 + 1 行数据（使用 | 分隔列）');
        return;
      }
      const headers = parsedRows[0];
      const rows = parsedRows.slice(1).map(r => {
        const copy = [...r];
        while (copy.length < headers.length) copy.push('');
        return copy.slice(0, headers.length);
      });
      const colTypes = (origCard && Array.isArray(origCard.colTypes) && origCard.colTypes.length === headers.length)
        ? origCard.colTypes
        : headers.map((_, idx) => (idx === 0 ? 'key' : 'normal'));
      baseCard.headers = headers;
      baseCard.colTypes = colTypes;
      baseCard.rows = rows;
    } else {
      baseCard.body = cardBodyRaw;
      if (origCard && origCard.type === 'note' && Array.isArray(origCard.items) && origCard.items.length) {
        baseCard.items = origCard.items;
      }
    }

    const promoteFrom = qnState.promoteFrom ? { ...qnState.promoteFrom } : null;
    const saved = saveKbCard(baseCard);
    let removedSourceTip = false;
    if (saved && promoteFrom && promoteFrom.tipId && typeof deleteQuickTip === 'function') {
      removedSourceTip = Boolean(deleteQuickTip(promoteFrom.mod || mod, promoteFrom.tipId));
    }
    qnState.promoteFrom = null;
    closeQuickNoteModal();
    if (examState.active && typeof refreshExamPinnedDrawer === 'function') {
      refreshExamPinnedDrawer();
    } else if (currentModule === mod && currentView === 'kb') {
      renderAll();
    } else if (!editId && !examState.active) {
      navigateTo(mod, 'kb');
    } else {
      renderAll();
    }
    showToast(editId
      ? `已更新知识卡片 ${saved.id}！`
      : (promoteFrom
        ? (removedSourceTip ? `已升级为专题卡片并移除原便签（${saved.id}）` : `已将便签升级为专题笔记卡 ${saved.id}！`)
        : `已创建专题卡片 ${saved.id}！`));
  }

  (function bindQuickNoteModalOnce() {
    const btnOpen = document.getElementById('btn-open-quick-note');
    const btnClose = document.getElementById('btn-close-quick-note');
    const btnCancel = document.getElementById('btn-cancel-quick-note');
    const btnSave = document.getElementById('btn-save-quick-note');
    const tabTip = document.getElementById('qn-tab-tip');
    const tabCard = document.getElementById('qn-tab-card');
    const modSel = document.getElementById('qn-module');
    const cardTypeSel = document.getElementById('qn-card-type');
    const tagsInp = document.getElementById('qn-tags');
    const tipTextEl = document.getElementById('qn-tip-text');
    const splitEl = document.getElementById('qn-split-lines');

    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openQuickNoteModal(); });
    if (btnClose) btnClose.addEventListener('click', closeQuickNoteModal);
    if (btnCancel) btnCancel.addEventListener('click', closeQuickNoteModal);
    if (quickNoteModal) quickNoteModal.addEventListener('click', e => { if (e.target === quickNoteModal) closeQuickNoteModal(); });
    if (btnSave) btnSave.addEventListener('click', saveQuickNoteFromModal);

    if (tabTip) tabTip.addEventListener('click', () => {
      switchQnMode('tip');
      const t = document.getElementById('qn-modal-title');
      if (t && !(document.getElementById('qn-edit-id') && document.getElementById('qn-edit-id').value)) t.textContent = '💡 随手记笔记 / 小技巧';
      if (tipTextEl) tipTextEl.focus();
    });
    if (tabCard) tabCard.addEventListener('click', () => {
      switchQnMode('card');
      const t = document.getElementById('qn-modal-title');
      if (t && !(document.getElementById('qn-edit-id') && document.getElementById('qn-edit-id').value)) t.textContent = '📝 新建专题笔记卡';
      const ct = document.getElementById('qn-card-title');
      if (ct) ct.focus();
    });

    if (modSel) modSel.addEventListener('change', () => renderQnPresetTags(modSel.value));
    if (cardTypeSel) cardTypeSel.addEventListener('change', updateQnCardTypeHint);
    if (tagsInp) tagsInp.addEventListener('input', syncQnPresetTagActive);

    if (quickNoteModal) {
      quickNoteModal.querySelectorAll('.qn-rich-bar [data-qn-insert]').forEach(btn => {
        btn.addEventListener('click', () => applyQnRichInsert(btn.dataset.qnInsert));
      });
      quickNoteModal.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          saveQuickNoteFromModal();
        }
      });
    }

    if (tipTextEl && splitEl) {
      tipTextEl.addEventListener('paste', e => {
        const editId = (document.getElementById('qn-edit-id') && document.getElementById('qn-edit-id').value || '').trim();
        if (editId) return;
        const pasted = (e.clipboardData && e.clipboardData.getData('text')) || '';
        const lines = pasted.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (lines.length >= 2 && lines.filter(l => /^(?:[-*•]\s+|\d+[.)、]\s+)/.test(l)).length >= 2) {
          splitEl.checked = true;
        }
      });
    }
  })();

  // =========================================================================
  // 9H. Global Keyboard Shortcuts (Esc, Ctrl+K, Alt+D, /, Alt+N, Alt+0~5, Trainer Hotkeys)
  //     + Non-Intrusive Text-Selection Floating Lookup Pill (#dict-sel-pill)
  // =========================================================================
  let dictSelPendingText = '';
  let dictSelShowTimer = null;

  function isDictLookupBlockedByExam() {
    if (typeof isStrictExamActive === 'function') return isStrictExamActive();
    if (typeof examState !== 'undefined' && examState && examState.active) return true;
    return false;
  }

  function sanitizeSelectionTextForDict(raw) {
    const cleaned = String(raw || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[\s"'“”‘’()[\]{},.;:!?<>《》【】、，。！？；：—–-]+|[\s"'“”‘’()[\]{},.;:!?<>《》【】、，。！？；：—–-]+$/g, '')
      .trim();
    if (!cleaned || cleaned.length > 42) return '';
    const hasCjk = /[\u4e00-\u9fa5]/.test(cleaned);
    if (hasCjk) {
      const cjkChars = cleaned.match(/[\u4e00-\u9fa5]/g) || [];
      if (cjkChars.length >= 1 && cjkChars.length <= 6 && cleaned.length <= 12) {
        return cleaned;
      }
      return '';
    }
    if (!/[A-Za-z]/.test(cleaned)) return '';
    if (!/^[A-Za-z0-9\s'’./-]+$/.test(cleaned)) return '';
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 4) {
      return cleaned;
    }
    return '';
  }

  function isNodeInsideDisallowedDictLookupZone(node) {
    let el = node && node.nodeType === 1 ? node : (node && node.parentElement ? node.parentElement : null);
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
    if (typeof el.closest === 'function') {
      if (el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], .modal-backdrop, #cmdp-modal, #dict-sel-pill, #hl-popover, #cd-hl-menu, #cd-exam-overlay .cd-hl-zone')) {
        return true;
      }
    }
    return false;
  }

  function getSelectedTextForDictLookup() {
    if (isDictLookupBlockedByExam()) return '';
    if (typeof window === 'undefined' || typeof window.getSelection !== 'function') return '';
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return '';
    if (isNodeInsideDisallowedDictLookupZone(sel.anchorNode) || isNodeInsideDisallowedDictLookupZone(sel.focusNode)) {
      return '';
    }
    return sanitizeSelectionTextForDict(sel.toString());
  }

  function ensureDictSelectionPill() {
    if (typeof document === 'undefined' || !document.body) return null;
    let pill = document.getElementById('dict-sel-pill');
    if (pill) return pill;
    pill = document.createElement('button');
    pill.type = 'button';
    pill.id = 'dict-sel-pill';
    pill.className = 'dict-sel-pill';
    pill.style.display = 'none';
    pill.setAttribute('aria-label', '离线词典查词');
    pill.textContent = '🔍 查词';
    pill.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });
    pill.addEventListener('touchstart', e => {
      e.stopPropagation();
    }, { passive: true });
    pill.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      const q = dictSelPendingText || getSelectedTextForDictLookup();
      hideDictSelectionPill();
      if (q && !isDictLookupBlockedByExam() && typeof openDictLookup === 'function') {
        openDictLookup(q);
      }
    });
    if (typeof document.body.appendChild === 'function') {
      document.body.appendChild(pill);
    }
    return pill;
  }

  function _isDictCoarseTouchPointer() {
    if (typeof isCoarseTouchPointer === 'function') return isCoarseTouchPointer();
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
        return true;
      }
    } catch (e) {}
    return typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0 && /iPad|iPhone|iPod|Android/i.test(navigator.userAgent || '');
  }

  function hideDictSelectionPill() {
    if (dictSelShowTimer) {
      clearTimeout(dictSelShowTimer);
      dictSelShowTimer = null;
    }
    dictSelPendingText = '';
    if (typeof document === 'undefined') return;
    const pill = document.getElementById('dict-sel-pill');
    if (pill && pill.style) pill.style.display = 'none';
  }

  function positionDictSelectionPill(evTarget) {
    if (isDictLookupBlockedByExam()) {
      hideDictSelectionPill();
      return false;
    }
    if (typeof isAnyModalOpen === 'function' && isAnyModalOpen()) {
      hideDictSelectionPill();
      return false;
    }
    if (evTarget && isNodeInsideDisallowedDictLookupZone(evTarget)) {
      hideDictSelectionPill();
      return false;
    }
    const text = getSelectedTextForDictLookup();
    if (!text) {
      hideDictSelectionPill();
      return false;
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) {
      hideDictSelectionPill();
      return false;
    }
    const range = sel.getRangeAt(0);
    const rect = range && typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hideDictSelectionPill();
      return false;
    }
    const pill = ensureDictSelectionPill();
    if (!pill || !pill.style) return false;
    dictSelPendingText = text;
    pill.dataset.dictText = text;
    pill.style.display = 'inline-flex';
    const vw = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 800;
    const pillW = pill.offsetWidth || 78;
    const pillH = pill.offsetHeight || 30;
    let top;
    if (_isDictCoarseTouchPointer()) {
      // Touch/iOS: place BELOW selection to avoid iOS native Copy / Look Up top callout bar
      top = rect.bottom + 10;
      if (top + pillH > vh - 12) {
        top = Math.max(8, rect.top - pillH - 10);
      }
    } else {
      top = rect.top - pillH - 8;
      if (top < 8) top = rect.bottom + 8;
    }
    const centerLeft = rect.left + rect.width / 2 - pillW / 2;
    const clampedLeft = Math.max(8, Math.min(vw - pillW - 8, centerLeft));
    pill.style.top = `${Math.round(top)}px`;
    pill.style.left = `${Math.round(clampedLeft)}px`;
    return true;
  }

  if (typeof window !== 'undefined') {
    window.__IELTS_DICT_SEL_UI__ = {
      sanitizeSelectionTextForDict,
      getSelectedTextForDictLookup,
      positionDictSelectionPill,
      hideDictSelectionPill,
      isDictLookupBlockedByExam
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('mouseup', e => {
      if (e && e.target && e.target.closest && e.target.closest('#dict-sel-pill')) return;
      if (isDictLookupBlockedByExam()) {
        hideDictSelectionPill();
        return;
      }
      if (dictSelShowTimer) clearTimeout(dictSelShowTimer);
      const target = e ? e.target : null;
      dictSelShowTimer = setTimeout(() => {
        dictSelShowTimer = null;
        positionDictSelectionPill(target);
      }, 12);
    });

    document.addEventListener('touchend', e => {
      if (e && e.target && e.target.closest && e.target.closest('#dict-sel-pill')) return;
      if (isDictLookupBlockedByExam()) {
        hideDictSelectionPill();
        return;
      }
      if (dictSelShowTimer) clearTimeout(dictSelShowTimer);
      const target = e ? e.target : null;
      dictSelShowTimer = setTimeout(() => {
        dictSelShowTimer = null;
        positionDictSelectionPill(target);
      }, 60);
    }, { passive: true });

    document.addEventListener('mousedown', e => {
      if (e && e.target && e.target.closest && e.target.closest('#dict-sel-pill')) return;
      hideDictSelectionPill();
    });

    document.addEventListener('selectionchange', () => {
      if (isDictLookupBlockedByExam()) {
        hideDictSelectionPill();
        return;
      }
      if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed || !sel.toString().trim()) {
          hideDictSelectionPill();
        } else {
          if (dictSelShowTimer) clearTimeout(dictSelShowTimer);
          dictSelShowTimer = setTimeout(() => {
            dictSelShowTimer = null;
            positionDictSelectionPill(null);
          }, 220);
        }
      }
    });

    document.addEventListener('scroll', () => hideDictSelectionPill(), { capture: true, passive: true });
  }

  (function bindShortcutHintModeSettingsOnce() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    const btns = document.querySelectorAll('#shortcut-hint-mode-group [data-shortcut-hint-mode]');
    btns.forEach(btn => {
      if (btn.__folioShortcutHintBound) return;
      btn.__folioShortcutHintBound = true;
      btn.addEventListener('click', () => {
        const mode = btn.dataset && btn.dataset.shortcutHintMode ? btn.dataset.shortcutHintMode : 'auto';
        if (typeof setShortcutHintMode === 'function') {
          setShortcutHintMode(mode);
        }
      });
    });
    if (typeof syncShortcutHintModeButtons === 'function') syncShortcutHintModeButtons();
  })();

  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) ? document.activeElement.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
    const isApple = typeof isApplePlatform === 'function' && isApplePlatform();

    if (typeof isEscapeLikeKey === 'function' ? isEscapeLikeKey(e) : e.key === 'Escape') {
      hideDictSelectionPill();
      if (e.__folioEscHandled) return;
      // Fallback single-topmost close only if 03-utils-shell.js handler didn't already pop a modal/popover
      const isElOpen = id => {
        const el = document.getElementById(id);
        return Boolean(el && el.classList && el.classList.contains('open'));
      };
      if (isElOpen('cmdp-modal') && typeof closeCommandPalette === 'function') { e.preventDefault(); closeCommandPalette(true); return; }
      if (isElOpen('paste-modal')) { e.preventDefault(); closePasteModal(); return; }
      if (isElOpen('add-modal')) { e.preventDefault(); closeAddModal(); return; }
      if (isElOpen('quick-word-modal')) { e.preventDefault(); closeQuickWordModal(); return; }
      if (isElOpen('quick-note-modal')) { e.preventDefault(); closeQuickNoteModal(); return; }
      if (isElOpen('speaking-feedback-modal')) { e.preventDefault(); closeSpeakingFeedbackModal(); return; }
      const hadModal = typeof isAnyModalOpen === 'function' ? isAnyModalOpen() : false;
      const anyExamOnEsc = typeof isAnyExamActive === 'function' ? isAnyExamActive() : Boolean(examState && examState.active);
      if (!hadModal && !anyExamOnEsc && currentView === 'train' && MODULE_ORDER.includes(currentModule)) {
        const st = trainerState && trainerState[currentModule];
        if (st && st.exitConfirmOpen) {
          e.preventDefault();
          if (typeof resumeTrainerFromExit === 'function') resumeTrainerFromExit(currentModule);
          else { st.exitConfirmOpen = false; renderAll(); }
        } else if (st && st.previewOpen) {
          e.preventDefault();
          if (st._isReadyLobby && typeof performTrainerExit === 'function') performTrainerExit(currentModule);
          else {
            const shouldResumeSp = currentModule === 'speaking' && Boolean(st._wasTimerRunningBeforeExit);
            st.previewOpen = false;
            st._isReadyLobby = false;
            st._pendingLobby = false;
            if (currentModule === 'speaking') st._wasTimerRunningBeforeExit = false;
            renderAll();
            if (shouldResumeSp && typeof startSpeakingTrainerTimer === 'function') startSpeakingTrainerTimer(st);
          }
        } else if (typeof requestTrainerExit === 'function') {
          e.preventDefault();
          requestTrainerExit(currentModule);
        }
      }
      return;
    }

    // Alt+D opens Offline Bilingual Dictionary Lookup anywhere outside strict exam mode
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (String(e.key || '').toLowerCase() === 'd' || e.code === 'KeyD')) {
      if (e.isComposing) return;
      if (isDictLookupBlockedByExam()) return;
      const otherModalOpen = typeof isAnyModalOpen === 'function' && isAnyModalOpen() && !(typeof cmdpState !== 'undefined' && cmdpState && cmdpState.open);
      if (otherModalOpen) return;
      const inCmdpInput = Boolean(
        typeof cmdpState !== 'undefined' &&
        cmdpState &&
        cmdpState.open &&
        document.activeElement &&
        document.activeElement.id === 'cmdp-input'
      );
      const selQ = getSelectedTextForDictLookup();
      if (isTyping && !selQ && !inCmdpInput) return;
      e.preventDefault();
      hideDictSelectionPill();
      if (typeof openDictLookup === 'function') {
        const q = selQ || (inCmdpInput && document.activeElement && typeof document.activeElement.value === 'string' ? document.activeElement.value.trim() : '');
        openDictLookup(q);
      }
      return;
    }

    // Ctrl+K / Cmd+K opens Global Command Palette (with fallback to search focus)
    // On Apple platforms inside inputs, preserve native Emacs Control+K (kill-to-EOL) while keeping Cmd+K!
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (String(e.key || '').toLowerCase() === 'k' || e.code === 'KeyK')) {
      if (isApple && isTyping && e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (isDictLookupBlockedByExam()) return;
      hideDictSelectionPill();
      if (typeof openCommandPalette === 'function') {
        openCommandPalette();
        return;
      }
      if (currentModule !== 'focus' && currentModule !== 'mock' && currentView === 'packs') {
        const ps = document.getElementById('pack-search-input');
        if (ps) { ps.focus(); ps.select(); }
      } else {
        if (currentModule === 'focus' || currentModule === 'mock') navigateTo('writing', 'notes');
        else if (currentView === 'train') navigateTo(currentModule, 'notes');
        const si = document.getElementById('search-input');
        if (si) { si.focus(); si.select(); }
      }
      return;
    }

    const cdOverlayOpen = typeof isCdExamOverlayOpen === 'function'
      ? isCdExamOverlayOpen()
      : Boolean(document.getElementById('cd-exam-overlay'));
    const anyExam = typeof isAnyExamActive === 'function'
      ? isAnyExamActive()
      : Boolean((typeof examState !== 'undefined' && examState && examState.active) || cdOverlayOpen);
    if (e.isComposing || isTyping || (typeof isAnyModalOpen === 'function' && isAnyModalOpen()) || anyExam) return;

    // Focus homepage Enter shortcut -> launch Hero primary recommended practice
    if (
      currentModule === 'focus' &&
      e.key === 'Enter' &&
      !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey
    ) {
      const ae = document.activeElement;
      const aeTag = ae && ae.tagName ? ae.tagName.toUpperCase() : '';
      const onOtherInteractive = (aeTag === 'BUTTON' || aeTag === 'A' || aeTag === 'SUMMARY') &&
        !(ae.classList && ae.classList.contains('nav-btn-focus'));
      if (!onOtherInteractive) {
        const heroBtn = document.getElementById('btn-fqr-resume');
        if (heroBtn && !heroBtn.disabled && typeof heroBtn.click === 'function') {
          e.preventDefault();
          heroBtn.click();
          return;
        }
      }
    }

    // Alt+N opens Quick Note / Tips modal anywhere (outside inputs & exam)
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (String(e.key || '').toLowerCase() === 'n' || e.code === 'KeyN')) {
      e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
      openQuickNoteModal({ deferFocus: true });
      return;
    }

    // Alt+0~5 quick module switch (safe via navigateTo, zero mic leak; 1-4 follow CD-IELTS L/R/W/S order)
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      const altModMap = {
        '0': 'focus', Digit0: 'focus',
        '1': 'listening', Digit1: 'listening',
        '2': 'reading', Digit2: 'reading',
        '3': 'writing', Digit3: 'writing',
        '4': 'speaking', Digit4: 'speaking',
        '5': 'mock', Digit5: 'mock'
      };
      const targetMod = altModMap[e.key] || altModMap[e.code];
      if (targetMod) {
        e.preventDefault();
        if (targetMod === 'focus' || targetMod === 'mock') {
          navigateTo(targetMod);
        } else {
          const nextView = (currentModule === 'focus' || currentModule === 'mock') ? (currentView || 'notes') : currentView;
          navigateTo(targetMod, nextView);
        }
        return;
      }
    }

    // '/' focuses search when not typing
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === '/' || e.code === 'Slash')) {
      e.preventDefault();
      const target = (currentModule !== 'focus' && currentView === 'packs')
        ? document.getElementById('pack-search-input')
        : document.getElementById('search-input');
      if (target && target.offsetParent !== null) { target.focus(); target.select(); }
      return;
    }

    // Trainer shortcuts (only active outside inputs and CD-IELTS exam overlay)
    if (cdOverlayOpen) return;
    if (currentView !== 'train') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const isTrainerHotkey = e.key === 'Enter' || e.code === 'Space' || e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4';
    if (!isTrainerHotkey) return;
    if ((e.code === 'Space' || e.key === ' ' || e.key === 'Enter') && (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY')) {
      return;
    }
    if (trainerState && trainerState[currentModule] && trainerState[currentModule].exitConfirmOpen) return;

    if (
      typeof drillTimer !== 'undefined' &&
      drillTimer &&
      drillTimer.pausedByReload &&
      !(trainerState && trainerState[currentModule] && trainerState[currentModule].previewOpen) &&
      !(currentModule === 'listening' && e.code === 'Space')
    ) {
      if (typeof resumeDrillTimerFromReload === 'function') resumeDrillTimerFromReload();
    }

    if (currentModule === 'listening') {
      const st = trainerState.listening;
      if (st.previewOpen) {
        if (e.key === 'Enter') { e.preventDefault(); st.previewOpen = false; st._isReadyLobby = false; st._pendingLobby = false; renderAll(); }
        return;
      }
      const isRev = typeof st.reviewPos === 'number' && st.reviewPos >= 0 && st.history && st.history[st.reviewPos];
      const cur = isRev ? st.history[st.reviewPos].item : st.queue[0];
      if (e.key === 'ArrowLeft' && typeof goPrevListeningWord === 'function') {
        e.preventDefault();
        goPrevListeningWord();
        return;
      }
      if (!cur) {
        if (e.key === 'Enter') {
          if (st.source === 'due') {
            e.preventDefault();
            const data = getMergedData();
            if (typeof startListeningNextOrRestart === 'function') {
              startListeningNextOrRestart(data);
            } else if (typeof handleDueDoneHandoff === 'function') {
              handleDueDoneHandoff(data, 'listening');
            }
            return;
          }
          if (st.sessionTotal > 0) {
            e.preventDefault();
            const data = getMergedData();
            const np = (st.source === 'pack' && st.packId && typeof getNextPackForModule === 'function')
              ? getNextPackForModule(data, 'listening', st.packId) : null;
            if (np && typeof advanceTrainerToPack === 'function') advanceTrainerToPack(data, 'listening', np);
            else { initListeningQueue(data); renderAll(); }
          }
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!isRev && typeof playListeningWordWithTimer === 'function') {
          playListeningWordWithTimer(cur, typeof getListeningItemKey === 'function' ? getListeningItemKey(st, cur) : '', { rate: st.speed, isManual: true });
        } else if (typeof speakWord === 'function') {
          speakWord(cur.w, { rate: st.speed });
        } else {
          speakEnglish(cur.w, st.speed);
        }
      } else if ((e.key === 'Enter' || e.key === 'ArrowRight') && (isRev || st.checked)) {
        if (!isRev && Date.now() - (st._checkedAt || 0) < 260) return;
        e.preventDefault();
        advanceListeningQueue();
      } else if ((isRev || st.checked) && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        const lv = Number(e.key);
        if (!isRev && st.queue[0]) {
          if (lv === 1) { st.queue[0].everWrong = true; st.queue[0].consecutiveOk = 0; st.lastOk = false; }
          else if (lv >= 3) { st.queue[0].everWrong = false; st.queue[0].consecutiveOk = 2; st.lastOk = true; }
        }
        setSrsRating('listening', cur.w, cur.m, lv, false);
        showToast(`已调整为「${lv === 3 ? '牢记进阶' : (lv === 2 ? '模糊' : '生疏')}」`);
        renderAll();
      }
    } else if (currentModule === 'reading') {
      const st = trainerState.reading;
      if (st.previewOpen) {
        if (e.key === 'Enter') { e.preventDefault(); st.previewOpen = false; st._isReadyLobby = false; st._pendingLobby = false; renderAll(); }
        return;
      }
      if (st.mode === 'vocab' && e.key === 'ArrowLeft' && typeof goPrevReadingVocab === 'function') {
        e.preventDefault();
        goPrevReadingVocab(getMergedData());
        return;
      }
      if (st.mode === 'vocab' && (st.roundDone || (st.source === 'due' && !st.items.length))) {
        if (e.key === 'Enter' && typeof startReadingNextOrRestart === 'function') {
          e.preventDefault();
          startReadingNextOrRestart(getMergedData());
        }
        return;
      }
      if (st.mode === 'vocab' && st.items[st.idx]) {
        const cur = st.items[st.idx];
        if (e.code === 'Space') {
          e.preventDefault();
          if (st.subMode === 'flash' && !st.flipped) {
            if (typeof captureDrillTimingResult === 'function') st.lastTiming = captureDrillTimingResult('reading');
            st.flipped = true;
            renderAll();
          }
          else if (typeof speakWord === 'function') speakWord(cur.w, { rate: 1.0 });
          else if (supportsTTS) speakEnglish(cur.w, 1.0);
        } else if (st.subMode === 'mcq' && st.mcqPicked === null && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          pickReadingMcq(Number(e.key) - 1, getMergedData());
        } else if ((st.subMode === 'mcq' && st.mcqPicked !== null) || (st.subMode === 'flash' && st.flipped)) {
          if (['1', '2', '3'].includes(e.key)) {
            e.preventDefault();
            const lv = Number(e.key);
            if (typeof applyReadingSrsChoice === 'function') {
              applyReadingSrsChoice(lv, getMergedData());
            } else {
              setSrsRating('reading', cur.w, cur.m, lv, false);
              renderAll();
            }
          } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
            if (Date.now() - (st._checkedAt || 0) < 260) return;
            e.preventDefault();
            advanceReadingVocab(getMergedData());
          }
        }
      } else if (st.mode === 'blind' && e.code === 'Space' && !st.blindRevealed) {
        e.preventDefault();
        if (typeof captureDrillTimingResult === 'function') st.blindTiming = captureDrillTimingResult('reading');
        st.blindRevealed = true;
        recordTodayActivity(true, 'reading', 1, { noteDone: true });
        renderAll();
      }
    } else if (currentModule === 'writing') {
      const st = trainerState.writing;
      if (st.previewOpen) {
        if (e.key === 'Enter') { e.preventDefault(); st.previewOpen = false; st._isReadyLobby = false; st._pendingLobby = false; renderAll(); }
        return;
      }
      if (st.mode === 'collocation' && e.key === 'ArrowLeft' && typeof goPrevWritingColloc === 'function') {
        e.preventDefault();
        goPrevWritingColloc();
        return;
      }
      if (st.mode === 'collocation' && (st.roundDone || (st.source === 'due' && !st.items.length))) {
        if (e.key === 'Enter') {
          if (st.roundDone && Date.now() - (st._roundDoneAt || 0) < 260) return;
          e.preventDefault();
          const data = getMergedData();
          if (st.source === 'due') {
            if (typeof startWritingNextOrRestart === 'function') {
              startWritingNextOrRestart(data);
            } else if (typeof initWritingCollocations === 'function') {
              initWritingCollocations(data, { chunkIdx: 0 });
              renderAll();
            }
          } else if (Array.isArray(st.chunks) && st.chunks.length > 1 && st.chunkIdx + 1 < st.chunks.length && typeof advanceWritingToNextChunk === 'function') {
            advanceWritingToNextChunk(data);
          } else if (typeof startWritingNextOrRestart === 'function') {
            startWritingNextOrRestart(data);
          }
        }
        return;
      }
      if (st.mode === 'collocation' && st.items[st.idx] && st.synonymHit && !st.checked && e.key === 'Enter') {
        if (Date.now() - (st._checkedAt || 0) < 260) return;
        e.preventDefault();
        if (typeof acceptWritingSynonymAndPass === 'function') acceptWritingSynonymAndPass();
        return;
      }
      if (st.mode === 'collocation' && st.items[st.idx] && st.checked) {
        if (e.code === 'Space') {
          e.preventDefault();
          if (typeof speakActiveWritingExample === 'function') speakActiveWritingExample();
        } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
          if (Date.now() - (st._checkedAt || 0) < 260) return;
          e.preventDefault();
          advanceWritingColloc();
        } else if (['1', '2', '3'].includes(e.key)) {
          e.preventDefault();
          const lv = Number(e.key);
          if (typeof applyWritingSrsChoice === 'function') {
            applyWritingSrsChoice(lv);
          } else {
            setSrsRating('writing', st.items[st.idx].w, st.items[st.idx].m, lv, false);
            showToast(`已调整为「${lv === 3 ? '牢记进阶' : (lv === 2 ? '模糊' : '生疏')}」`);
            renderAll();
          }
        }
      }
    } else if (currentModule === 'speaking') {
      const st = trainerState.speaking;
      if (st && st.previewOpen && e.key === 'Enter') {
        e.preventDefault();
        st.previewOpen = false;
        st._isReadyLobby = false;
        renderAll();
      }
    }
  });

  function resolveViewSnapshotLocalDate(snap) {
    if (!snap || typeof snap !== 'object') return '';
    const rawDate = typeof snap.savedDate === 'string' ? snap.savedDate.trim() : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
    const tsCandidates = [snap.savedAt, snap.ts];
    for (let i = 0; i < tsCandidates.length; i++) {
      const val = tsCandidates[i];
      if (typeof val === 'number' && isFinite(val) && val > 0) {
        const d = new Date(val);
        if (!isNaN(d.getTime())) {
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
      } else if (typeof val === 'string' && val.trim()) {
        const s = val.trim();
        if (typeof isoTimestampToLocalDate === 'function') {
          const isoD = isoTimestampToLocalDate(s);
          if (/^\d{4}-\d{2}-\d{2}$/.test(isoD)) return isoD;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        const ms = Date.parse(s);
        if (isFinite(ms)) {
          const d = new Date(ms);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
      }
    }
    return '';
  }

  function restoreViewSnapshot(snap, opts) {
    if (!snap || typeof snap !== 'object') return { restored: false, activeDrillReloaded: false, scrollY: 0 };
    const o = opts || {};
    const ignoreUrl = Boolean(o.ignoreUrlParams);
    const data = getMergedData();

    // 1. Restore mod & view (URL query params take precedence unless ignoreUrlParams)
    if ((ignoreUrl || !validTabs.includes(paramTab)) && validTabs.includes(snap.mod)) {
      currentModule = snap.mod;
    }
    if ((ignoreUrl || !paramView) && snap.view) {
      currentView = normalizeView(snap.view);
    }

    // 2. Restore Packs UI state per module
    if (snap.packs && typeof snap.packs === 'object' && typeof packUiState !== 'undefined') {
      MODULE_ORDER.forEach(m => {
        const pSnap = snap.packs[m];
        const ui = packUiState[m];
        if (!pSnap || !ui) return;
        if (typeof pSnap.tier === 'string') ui.tier = pSnap.tier;
        if (pSnap.partId !== undefined) ui.partId = pSnap.partId || null;
        if (typeof pSnap.partPage === 'number' && !isNaN(pSnap.partPage)) ui.partPage = Math.max(0, pSnap.partPage);
        if (typeof pSnap.query === 'string') ui.query = pSnap.query;
        if (typeof pSnap.hideMeaning === 'boolean') ui.hideMeaning = pSnap.hideMeaning;
        if (typeof pSnap.manualTierLock === 'boolean') ui.manualTierLock = pSnap.manualTierLock;
        if (typeof pSnap._manualPartPick === 'boolean') ui._manualPartPick = pSnap._manualPartPick;
        if (typeof pSnap.masteryFilter === 'string') ui.masteryFilter = pSnap.masteryFilter;
        if (pSnap.tier || pSnap.partId || pSnap.query || pSnap.hideMeaning || pSnap.manualTierLock || pSnap._manualPartPick) {
          ui._cpAligned = true;
          const cp = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, m) : null;
          if (cp && typeof buildPackPlanSignature === 'function') {
            ui._cpPlanSig = buildPackPlanSignature(data, m, cp);
          }
        }
      });
    }

    // 3. Restore KB filters
    if (snap.kb && typeof snap.kb === 'object' && typeof kbFilterState !== 'undefined' && kbFilterState) {
      MODULE_ORDER.forEach(m => {
        const kSnap = snap.kb[m];
        if (!kSnap) return;
        if (!kbFilterState[m]) kbFilterState[m] = { tag: 'all', pinnedOnly: false };
        if (typeof kSnap.tag === 'string') kbFilterState[m].tag = kSnap.tag;
        if (typeof kSnap.pinnedOnly === 'boolean') kbFilterState[m].pinnedOnly = kSnap.pinnedOnly;
      });
    }

    // 4. Restore Notes toolbar filters
    if (snap.notes && typeof snap.notes === 'object' && typeof document !== 'undefined') {
      const si = document.getElementById('search-input');
      const sf = document.getElementById('status-filter');
      const tf = document.getElementById('tag-filter');
      if (si && typeof snap.notes.q === 'string') si.value = snap.notes.q;
      if (sf && typeof snap.notes.status === 'string') sf.value = snap.notes.status;
      if (tf && typeof snap.notes.tag === 'string') {
        if (typeof renderTagFilter === 'function' && MODULE_ORDER.includes(currentModule)) {
          renderTagFilter(data);
        }
        tf.value = snap.notes.tag;
      }
    }

    // 5. Restore Trainers
    const tSnaps = (snap.trainers && typeof snap.trainers === 'object') ? snap.trainers : {};
    const sameModTrainReload = snap.mod === currentModule && snap.view === 'train' && currentView === 'train';
    let activeDrillReloaded = false;
    const todayIso = typeof getTodayIso === 'function' ? getTodayIso() : '';
    const snapDate = resolveViewSnapshotLocalDate(snap);
    const isAheadSnapExpired = Boolean(snapDate && todayIso && snapDate !== todayIso);
    if (isAheadSnapExpired && typeof trainerState !== 'undefined' && trainerState) {
      MODULE_ORDER.forEach(m => {
        if (trainerState[m]) {
          trainerState[m].dueAheadDays = 0;
          trainerState[m].dueAheadMode = 'combined';
        }
      });
    }

    // 5a. Listening
    if (tSnaps.listening && trainerState && trainerState.listening) {
      const ls = tSnaps.listening;
      const st = trainerState.listening;
      if (typeof ls.source === 'string') st.source = ls.source;
      st.dueAheadDays = (!isAheadSnapExpired && st.source === 'due' && typeof ls.dueAheadDays === 'number' && isFinite(ls.dueAheadDays))
        ? Math.max(0, Math.min(7, Math.round(ls.dueAheadDays)))
        : 0;
      st.dueAheadMode = (!isAheadSnapExpired && st.source === 'due' && st.dueAheadDays > 0 && ls.dueAheadMode === 'tomorrow_only')
        ? 'tomorrow_only'
        : 'combined';
      if (typeof ls.starterBatch === 'string') st.starterBatch = ls.starterBatch;
      if (ls.packId !== undefined) st.packId = ls.packId || null;
      if (typeof ls.manualSourceLock === 'boolean') st.manualSourceLock = ls.manualSourceLock;
      if (typeof ls.showHintCn === 'boolean') st.showHintCn = ls.showHintCn;
      if (typeof ls.previewHideCn === 'boolean') st.previewHideCn = ls.previewHideCn;
      const wantLobby = Boolean(ls.previewOpen);
      st.previewOpen = wantLobby;
      st._isReadyLobby = Boolean(ls._isReadyLobby && wantLobby);
      st._pendingLobby = false;
      if (st.packId || st.source) {
        st._cpAutoAligned = true;
        st._cpNeedsRefresh = false;
        st._restoredFromSnap = true;
        const cpL = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, 'listening') : null;
        if (cpL && typeof buildPackPlanSignature === 'function') st._cpPlanSig = buildPackPlanSignature(data, 'listening', cpL);
      }
      if (currentModule === 'listening' && currentView === 'train' && typeof initListeningQueue === 'function') {
        initListeningQueue(data, { preservePreview: wantLobby });
        st.previewOpen = wantLobby;
        st._isReadyLobby = Boolean(ls._isReadyLobby && wantLobby);
        st._pendingLobby = false;
        if (ls.curWord && Array.isArray(st.queue) && st.queue.length > 0) {
          const wLow = String(ls.curWord).toLowerCase();
          const wIdx = st.queue.findIndex(it => it && String(it.w || '').toLowerCase() === wLow);
          if (wIdx > 0) {
            const [hit] = st.queue.splice(wIdx, 1);
            st.queue.unshift(hit);
          }
        }
        if (sameModTrainReload && ls.previewOpen === false) {
          activeDrillReloaded = true;
        }
      }
    }

    // 5b. Reading
    if (tSnaps.reading && trainerState && trainerState.reading) {
      const rs = tSnaps.reading;
      const st = trainerState.reading;
      if (['vocab', 'match', 'blind'].includes(rs.mode)) {
        st.mode = rs.mode;
        if (rs.mode !== 'vocab') st._userPickedMode = true;
      }
      if (['mcq', 'flash'].includes(rs.subMode)) st.subMode = rs.subMode;
      if (typeof rs.source === 'string') st.source = rs.source;
      st.dueAheadDays = (!isAheadSnapExpired && st.source === 'due' && typeof rs.dueAheadDays === 'number' && isFinite(rs.dueAheadDays))
        ? Math.max(0, Math.min(7, Math.round(rs.dueAheadDays)))
        : 0;
      st.dueAheadMode = (!isAheadSnapExpired && st.source === 'due' && st.dueAheadDays > 0 && rs.dueAheadMode === 'tomorrow_only')
        ? 'tomorrow_only'
        : 'combined';
      if (rs.packId !== undefined) st.packId = rs.packId || null;
      if (typeof rs.manualSourceLock === 'boolean') st.manualSourceLock = rs.manualSourceLock;
      if (typeof rs.blindIdx === 'number' && !isNaN(rs.blindIdx)) st.blindIdx = Math.max(0, rs.blindIdx);
      if (typeof rs.previewHideCn === 'boolean') st.previewHideCn = rs.previewHideCn;
      const wantLobby = st.mode === 'vocab' && Boolean(rs.previewOpen);
      st.previewOpen = wantLobby;
      st._isReadyLobby = Boolean(rs._isReadyLobby && wantLobby);
      st._pendingLobby = false;
      if (st.packId || st.source || st.mode !== 'vocab') {
        st._cpAutoAligned = true;
        st._cpNeedsRefresh = false;
        st._restoredFromSnap = true;
        const cpR = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, 'reading') : null;
        if (cpR && typeof buildPackPlanSignature === 'function') st._cpPlanSig = buildPackPlanSignature(data, 'reading', cpR);
      }
      if (currentModule === 'reading' && currentView === 'train') {
        if (st.mode === 'vocab' && typeof initReadingVocab === 'function') {
          initReadingVocab(data, { preservePreview: wantLobby });
          st.previewOpen = wantLobby;
          st._isReadyLobby = Boolean(rs._isReadyLobby && wantLobby);
          st._pendingLobby = false;
          let targetIdx = -1;
          if (rs.curWord && st.items.length) {
            const wLow = String(rs.curWord).toLowerCase();
            targetIdx = st.items.findIndex(it => it && String(it.w || '').toLowerCase() === wLow);
          }
          if (targetIdx < 0 && typeof rs.idx === 'number' && !isNaN(rs.idx) && st.items.length) {
            targetIdx = Math.max(0, Math.min(st.items.length - 1, rs.idx));
          }
          if (targetIdx >= 0 && targetIdx < st.items.length) {
            st.idx = targetIdx;
            st.maxReachedIdx = targetIdx;
            if (typeof buildReadingMcqChoices === 'function') {
              st.mcqOptions = buildReadingMcqChoices(st.items, st.idx, extractReadingKbVocab(data));
            }
          }
        } else if (st.mode === 'match' && typeof initReadingMatchRound === 'function') {
          initReadingMatchRound(data);
          st.previewOpen = false;
          st._isReadyLobby = false;
        } else if (st.mode === 'blind') {
          const rNotes = data.notes.filter(n => n.module === 'reading' && n.readingAnatomy);
          st.blindIdx = rNotes.length ? Math.max(0, Math.min(rNotes.length - 1, st.blindIdx)) : 0;
          st.blindRevealed = false;
          st.previewOpen = false;
          st._isReadyLobby = false;
        }
        if (sameModTrainReload && (rs.previewOpen === false || st.mode !== 'vocab')) {
          activeDrillReloaded = true;
        }
      }
    }

    // 5c. Writing
    if (tSnaps.writing && trainerState && trainerState.writing) {
      const ws = tSnaps.writing;
      const st = trainerState.writing;
      if (['collocation', 'translation'].includes(ws.mode)) st.mode = ws.mode;
      if (typeof ws.source === 'string') st.source = ws.source;
      st.dueAheadDays = (!isAheadSnapExpired && st.source === 'due' && typeof ws.dueAheadDays === 'number' && isFinite(ws.dueAheadDays))
        ? Math.max(0, Math.min(7, Math.round(ws.dueAheadDays)))
        : 0;
      st.dueAheadMode = (!isAheadSnapExpired && st.source === 'due' && st.dueAheadDays > 0 && ws.dueAheadMode === 'tomorrow_only')
        ? 'tomorrow_only'
        : 'combined';
      if (ws.packId !== undefined) st.packId = ws.packId || null;
      if (typeof ws.manualSourceLock === 'boolean') st.manualSourceLock = ws.manualSourceLock;
      if (typeof ws.chunkSize === 'number' && typeof normalizeWritingChunkSize === 'function') {
        st.chunkSize = normalizeWritingChunkSize(ws.chunkSize);
      }
      if (typeof ws.chunkIdx === 'number' && !isNaN(ws.chunkIdx)) st.chunkIdx = Math.max(0, ws.chunkIdx);
      if (typeof ws.transIdx === 'number' && !isNaN(ws.transIdx)) st.transIdx = Math.max(0, ws.transIdx);
      if (typeof ws.previewHideCn === 'boolean') st.previewHideCn = ws.previewHideCn;
      const wantLobby = st.mode === 'collocation' && Boolean(ws.previewOpen);
      st.previewOpen = wantLobby;
      st._isReadyLobby = Boolean(ws._isReadyLobby && wantLobby);
      st._pendingLobby = false;
      if (st.packId || st.source || st.mode !== 'collocation') {
        st._cpAutoAligned = true;
        st._cpNeedsRefresh = false;
        st._restoredFromSnap = true;
        const cpW = typeof getModuleCheckpoint === 'function' ? getModuleCheckpoint(data, 'writing') : null;
        if (cpW && typeof buildPackPlanSignature === 'function') st._cpPlanSig = buildPackPlanSignature(data, 'writing', cpW);
      }
      if (currentModule === 'writing' && currentView === 'train') {
        if (st.mode === 'collocation' && typeof initWritingCollocations === 'function') {
          initWritingCollocations(data, {
            chunkIdx: typeof ws.chunkIdx === 'number' ? ws.chunkIdx : undefined,
            preservePreview: wantLobby
          });
          st.previewOpen = wantLobby;
          st._isReadyLobby = Boolean(ws._isReadyLobby && wantLobby);
          st._pendingLobby = false;
          let targetIdx = -1;
          if (ws.curWord && st.items.length) {
            const wLow = String(ws.curWord).toLowerCase();
            targetIdx = st.items.findIndex(it => it && String(it.w || '').toLowerCase() === wLow);
          }
          if (targetIdx < 0 && typeof ws.idx === 'number' && !isNaN(ws.idx) && st.items.length) {
            targetIdx = Math.max(0, Math.min(st.items.length - 1, ws.idx));
          }
          if (targetIdx >= 0 && targetIdx < st.items.length) {
            st.idx = targetIdx;
            st.maxReachedIdx = targetIdx;
            if (typeof pickRandomWritingExampleIdx === 'function') {
              st.exampleIdx = pickRandomWritingExampleIdx(st.items[targetIdx], -1);
            }
          }
        } else if (st.mode === 'translation') {
          const transNotes = data.notes.filter(n => n.module === 'writing' && n.prompt && n.writingVersions && n.writingVersions.length);
          const pool = transNotes.length ? transNotes : WRITING_TRANSLATION_FALLBACK;
          st.transIdx = pool.length ? Math.max(0, Math.min(pool.length - 1, st.transIdx)) : 0;
          st.previewOpen = false;
          st._isReadyLobby = false;
        }
        if (sameModTrainReload && (ws.previewOpen === false || st.mode !== 'collocation')) {
          activeDrillReloaded = true;
        }
      }
    }

    // 5d. Speaking
    if (tSnaps.speaking && trainerState && trainerState.speaking) {
      const ss = tSnaps.speaking;
      const st = trainerState.speaking;
      if (typeof ss.includeStarters === 'boolean') st.includeStarters = ss.includeStarters;
      if (['due', 'pack', 'clinic', 'shadow'].includes(ss.flashSource)) st.flashSource = ss.flashSource;
      st.dueAheadDays = (!isAheadSnapExpired && st.flashSource === 'due' && typeof ss.dueAheadDays === 'number' && isFinite(ss.dueAheadDays))
        ? Math.max(0, Math.min(7, Math.round(ss.dueAheadDays)))
        : 0;
      st.dueAheadMode = (!isAheadSnapExpired && st.flashSource === 'due' && st.dueAheadDays > 0 && ss.dueAheadMode === 'tomorrow_only')
        ? 'tomorrow_only'
        : 'combined';
      if (ss.packId !== undefined) st.packId = ss.packId || null;
      if (typeof ss.manualSourceLock === 'boolean') st.manualSourceLock = ss.manualSourceLock;
      st._isFlashHandoff = false;
      if (typeof ss.phraseSource === 'string') {
        const isExplicitSrc = ss.phraseSourceExplicit === true;
        st._phraseSourceExplicit = isExplicitSrc;
        st.phraseSource = (ss.phraseSource === 'topic' || isExplicitSrc) ? ss.phraseSource : 'topic';
      }
      if (typeof ss.showPhraseCn === 'boolean') st.showPhraseCn = ss.showPhraseCn;
      if (typeof ss.practiceMode === 'string') st.practiceMode = ss.practiceMode;
      if (typeof ss.blindListen === 'boolean') st.blindListen = ss.blindListen;
      if (typeof ss.previewOpen === 'boolean') st.previewOpen = ss.previewOpen;
      if (typeof ss.previewHideCn === 'boolean') st.previewHideCn = ss.previewHideCn;
      if (typeof ss._isReadyLobby === 'boolean') st._isReadyLobby = Boolean(ss._isReadyLobby && st.previewOpen);
      if (typeof ss.studyTab === 'string') st.studyTab = ss.studyTab;
      if (typeof ss.studyDrawerOpen === 'boolean') st.studyDrawerOpen = ss.studyDrawerOpen;
      st._cpAutoAligned = true;
      st._cpNeedsRefresh = false;
      st._restoredFromSnap = true;
      if (typeof getSpeakingCuePool === 'function') {
        const cards = getSpeakingCuePool(data);
        let cIdx = -1;
        if (ss.activeCardId) cIdx = cards.findIndex(c => c && c.id === ss.activeCardId);
        if (cIdx < 0 && typeof ss.cardIdx === 'number' && !isNaN(ss.cardIdx) && cards.length) {
          cIdx = Math.max(0, Math.min(cards.length - 1, ss.cardIdx));
        }
        if (cIdx >= 0 && cards[cIdx]) {
          st.cardIdx = cIdx;
          const card = cards[cIdx];
          if (typeof applySpeakingCardDefaults === 'function') {
            applySpeakingCardDefaults(card, { keepQuestion: true, keepBlind: true });
          }
          const qs = typeof parseSpeakingQuestions === 'function' ? parseSpeakingQuestions(card) : [];
          st.qIdx = (typeof ss.qIdx === 'number' && !isNaN(ss.qIdx) && qs.length)
            ? Math.max(0, Math.min(qs.length - 1, ss.qIdx))
            : (typeof ss.qIdx === 'number' ? Math.max(0, ss.qIdx) : 0);
          if (typeof ss.shadowStanceIdx === 'number' && !isNaN(ss.shadowStanceIdx)) {
            st.shadowStanceIdx = Math.max(0, ss.shadowStanceIdx);
          }
          if (typeof ss.blindListen === 'boolean') {
            st.blindListen = ss.blindListen;
            st.qTextRevealed = !ss.blindListen;
          }
          st.activeCardId = card.id;
          if (typeof drawSpeakingPhrases === 'function') drawSpeakingPhrases(data, card);
        }
      }
    }

    // 6. Restore CD-IELTS Exam Hall snapshot (immediately if loaded, else deferred for 10-cdielts-exam.js)
    const hasMockActiveSession = Boolean(snap.mock && typeof snap.mock === 'object' && snap.mock.activeSession);
    if (snap.mock && typeof snap.mock === 'object') {
      if (typeof window !== 'undefined') window._pendingCdIeltsViewSnap = snap.mock;
      if (typeof window !== 'undefined' && typeof window.restoreCdIeltsViewSnapshot === 'function') {
        const toApply = window._pendingCdIeltsViewSnap;
        window._pendingCdIeltsViewSnap = null;
        window.restoreCdIeltsViewSnapshot(toApply, {
          restoreActiveSession: currentModule === 'mock' || Boolean(toApply && toApply.activeSession && toApply.activeSession.isNoteExam)
        });
      }
    }

    // 7. Prevent initial renderAll() from treating restored module as moduleChanged reset
    if (typeof lastRenderedModule !== 'undefined' && MODULE_ORDER.includes(currentModule)) {
      lastRenderedModule = currentModule;
    }

    // 8. Legacy Exam Mode restoration (only if no explicit URL override and no unified CD-IELTS activeSession)
    if (!hasMockActiveSession && (ignoreUrl || (!paramTab && !paramView)) && snap.legacyExam && snap.legacyExam.active && typeof openExamSession === 'function') {
      openExamSession(snap.legacyExam.module, snap.legacyExam.scope || 'bundle', snap.legacyExam.noteId || undefined);
      if (typeof stopExamTimer === 'function') stopExamTimer();
    }

    return {
      restored: true,
      activeDrillReloaded,
      scrollY: typeof snap.scrollY === 'number' && snap.scrollY > 0 ? snap.scrollY : 0
    };
  }

  // Ensure saved view snapshots carry savedDate & savedAt for midnight rollover guard
  if (typeof saveViewSnapshot === 'function') {
    const _baseSaveViewSnapshot = saveViewSnapshot;
    saveViewSnapshot = function saveViewSnapshotWithDate() {
      const snap = _baseSaveViewSnapshot.apply(this, arguments);
      if (snap && typeof snap === 'object') {
        let patched = false;
        if (!snap.savedDate && typeof getTodayIso === 'function') {
          snap.savedDate = getTodayIso();
          patched = true;
        }
        if (!snap.savedAt && typeof getNowIso === 'function') {
          snap.savedAt = getNowIso();
          patched = true;
        }
        if (patched && typeof VIEW_SNAP_KEY === 'string' && typeof localStorage !== 'undefined') {
          try { localStorage.setItem(VIEW_SNAP_KEY, JSON.stringify(snap)); } catch (e) {}
        }
      }
      return snap;
    };
    if (typeof window !== 'undefined') window.saveViewSnapshot = saveViewSnapshot;
  }

  // Wrap renderAll cleanly to route `mock` -> 1:1 CD-IELTS Exam Hall and persist viewSnap
  if (typeof renderAll === 'function' && typeof mountCdIeltsExamHallView === 'function') {
    const _baseRenderAll = renderAll;
    let _lastViewSnapRouteSig = '';
    renderAll = function renderAllWithMockRouting() {
      let res;
      if (currentModule === 'mock') {
        res = mountCdIeltsExamHallView(getMergedData());
      } else {
        res = _baseRenderAll();
      }
      const curTrainerMode = (currentView === 'train' && typeof trainerState !== 'undefined' && trainerState && trainerState[currentModule])
        ? String(trainerState[currentModule].mode || '')
        : '';
      const routeSig = `${currentModule}|${currentView}|${curTrainerMode}`;
      if (routeSig !== _lastViewSnapRouteSig) {
        _lastViewSnapRouteSig = routeSig;
        if (typeof saveViewSnapshot === 'function') saveViewSnapshot();
      } else if (typeof scheduleViewSnapshot === 'function') {
        scheduleViewSnapshot(400);
      } else if (typeof saveViewSnapshot === 'function') {
        saveViewSnapshot();
      }
      return res;
    };
    if (typeof window !== 'undefined') window.renderAll = renderAll;
  }

  // Restore saved view snapshot BEFORE initial renderAll
  const bootRestoreInfo = (typeof bootViewSnap !== 'undefined' && bootViewSnap)
    ? restoreViewSnapshot(bootViewSnap)
    : { restored: false, activeDrillReloaded: false, scrollY: 0 };

  // Harmonized Zero-Jump + Anti-Auto-Timer boot guard:
  // Case A (no snap, URL jump to train, or refreshed on 练前缓冲) -> keep/open 练前缓冲 (timer stopped)
  // Case B (refreshed inside an active drill) -> stay in exact screen/question with pausedByReload = true
  if (currentView === 'train' && ['listening', 'reading', 'writing'].includes(currentModule)) {
    if (typeof setTrainerReturnTarget === 'function') {
      setTrainerReturnTarget({ mod: 'focus', view: 'notes', label: '今日学习' });
    }
    if (bootRestoreInfo.activeDrillReloaded) {
      if (typeof drillTimer !== 'undefined' && drillTimer) {
        drillTimer.pausedByReload = true;
        drillTimer.running = false;
      }
    } else if (
      typeof openTrainerReadyLobby === 'function' &&
      (typeof isReviewSourceForModule !== 'function' || !isReviewSourceForModule(currentModule, trainerState && trainerState[currentModule]))
    ) {
      openTrainerReadyLobby(currentModule, { force: true });
    }
  }

  // Ensure unified input-modality attributes, labels & visualViewport vars are synced before initial paint
  if (typeof initInputModalityController === 'function') initInputModalityController();

  // Capture last-millisecond scrollY & UI state on beforeunload / pagehide
  if (typeof window !== 'undefined' && !window.__folioViewSnapUnloadBound) {
    window.__folioViewSnapUnloadBound = true;
    const flushViewSnap = () => {
      if (typeof saveViewSnapshot === 'function') saveViewSnapshot();
    };
    window.addEventListener('beforeunload', flushViewSnap);
    window.addEventListener('pagehide', flushViewSnap);
  }

  // Boot Render
  renderAll();

  // Asynchronous IndexedDB v2 backup recovery chained BEFORE LAN real-time sync probe
  // (eliminates boot race between IDB recovery & first server pull; zero boot paint blocking)
  (function bootIdbRecoveryThenLanSync() {
    let lanBootStarted = false;
    const startLanAndPwa = () => {
      if (lanBootStarted) return;
      lanBootStarted = true;
      if (typeof initLanSyncClient === 'function') initLanSyncClient();
    };
    if (typeof attemptIdbStateRecovery !== 'function') {
      startLanAndPwa();
      return;
    }
    try {
      const recoveryRes = attemptIdbStateRecovery();
      if (recoveryRes && typeof recoveryRes.then === 'function') {
        let guardTimer = null;
        if (typeof setTimeout === 'function') {
          guardTimer = setTimeout(() => {
            guardTimer = null;
            startLanAndPwa();
          }, 2000);
        }
        const finishBoot = () => {
          if (guardTimer !== null) {
            clearTimeout(guardTimer);
            guardTimer = null;
          }
          startLanAndPwa();
        };
        recoveryRes.then(finishBoot, finishBoot);
      } else {
        startLanAndPwa();
      }
    } catch (_bootErr) {
      startLanAndPwa();
    }
  })();

  // Gently restore scrollY after initial boot render
  if (bootRestoreInfo.scrollY > 0 && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    const targetY = bootRestoreInfo.scrollY;
    const doScroll = () => { try { window.scrollTo(0, targetY); } catch (e) {} };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(doScroll);
    else doScroll();
  }
