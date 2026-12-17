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
      const bits = [k.title || '', k.subtitle || ''];
      if (Array.isArray(k.headers)) bits.push(k.headers.join(' '));
      if (Array.isArray(k.rows)) bits.push(k.rows.slice(0, 6).map(r => (Array.isArray(r) ? r.join(' ') : '')).join(' '));
      if (Array.isArray(k.items)) bits.push(k.items.slice(0, 6).map(it => (typeof it === 'object' ? it.text : it) || '').join(' '));
      return bits.join(' ');
    };
    const incText = kbBody(incoming);

    (existingKbs || []).forEach(ex => {
      if (!ex) return;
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
    for (let i = 0; i < text.length; i++) {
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
        while (i < text.length && text[i] !== '\n') i++;
        out += '\n';
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
        i++;
        continue;
      }
      out += ch;
    }
    return out.replace(/,\s*([}\]])/g, '$1');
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
    const valid = ['writing', 'speaking', 'listening', 'reading'];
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

  function isFeedbackPayload(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    if (obj.readingAnatomy || obj.listeningCard || obj.speakingCard || obj.writingVersions) return false;
    if (obj.type === 'table' || obj.type === 'rules' || Array.isArray(obj.items)) return false;
    const hasCriteria = ['fc', 'lr', 'gra', 'pr', 'tr', 'ta', 'cc'].some(k => obj[k] !== undefined || (obj.scores && obj.scores[k] !== undefined));
    const hasFbKeys = Boolean(obj.summary || obj.improvements || obj.strengths || obj.examinerFeedback);
    return hasCriteria || (hasFbKeys && !obj.prompt && !obj.title);
  }

  function normalizeExaminerFeedbackObj(rawObj, fallbackMod, sourceFallback) {
    const src = (rawObj && rawObj.examinerFeedback && typeof rawObj.examinerFeedback === 'object') ? rawObj.examinerFeedback : rawObj;
    const rawScores = (src && src.scores && typeof src.scores === 'object') ? src.scores : src;
    const numOrUndef = v => {
      const n = Number(v);
      return (!isNaN(n) && n >= 1 && n <= 9) ? n : undefined;
    };
    const isWriting = fallbackMod === 'writing' || rawScores.tr !== undefined || rawScores.ta !== undefined || rawScores.cc !== undefined;
    const scores = {};
    if (isWriting) {
      if (numOrUndef(rawScores.tr || rawScores.ta) !== undefined) scores.tr = numOrUndef(rawScores.tr || rawScores.ta);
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

    return {
      source: sanitizeTerms(String((src && src.source) || sourceFallback || '外部考官 AI 批改').trim()),
      scores,
      summary: sanitizeTerms(String((src && (src.summary || src.verdict || src.comment)) || '').trim()),
      strengths: toStrArr(src && src.strengths),
      improvements: toStrArr(src && (src.improvements || src.suggestions || src.advice)),
      topicId: String((rawObj && (rawObj.topicId || rawObj.noteId || rawObj.targetId)) || '').trim(),
      modHint: isWriting ? 'writing' : 'speaking',
      updatedAt: getNowIso()
    };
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
      scores.overall = ov || calcIeltsOverall({ listening: tr, reading: cc, writing: lr, speaking: gra }) || undefined;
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
      scores.overall = ov || calcIeltsOverall({ listening: fc, reading: lr, writing: gra, speaking: pr }) || undefined;
    }

    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const strengths = [];
    const improvements = [];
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
    return {
      source: sanitizeTerms(String(sourceFallback || '外部文本考官评语').trim()),
      scores,
      summary: summary.slice(0, 600),
      strengths: strengths.slice(0, 8),
      improvements: improvements.slice(0, 10),
      modHint: isWriting ? 'writing' : 'speaking',
      updatedAt: getNowIso()
    };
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

    const splitRow = line => {
      let s = line.trim();
      if (s.startsWith('|')) s = s.slice(1);
      if (s.endsWith('|')) s = s.slice(0, -1);
      return s.split('|').map(c => sanitizeTerms(c.trim()));
    };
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
    const h0 = headers[0].toLowerCase();
    const h1 = headers[1].toLowerCase();
    const looksLikeVocab = headers.length <= 4 &&
      /(word|vocab|phrase|term|colloc|表达|词|搭配|英文)/i.test(h0) &&
      /(mean|def|cn|中文|释义|含义|翻译)/i.test(h1);

    return { title: sanitizeTerms(title) || '导入 Markdown 表格', headers, rows, looksLikeVocab };
  }

  function tryParseVocabLines(raw, mod) {
    const lines = String(raw || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    const items = [];
    lines.forEach((line, idx) => {
      // Skip CSV header row
      if (idx === 0 && /^(word|term|phrase|vocab|英文|词条)\s*[,\t]/i.test(line)) return;
      let cols = null;
      if (line.includes('\t')) {
        cols = line.split('\t').map(s => s.trim());
      } else if (line.includes(',')) {
        // Basic CSV split supporting quoted commas
        const m = line.match(/("([^"]|"")*"|[^,]*)/g) || [];
        cols = m.filter((_, i) => i % 2 === 0 || m[i] !== '').map(s => s.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
        // Clean simple split fallback if regex produced empty items
        if (cols.length < 2) cols = line.split(',').map(s => s.trim());
      } else {
        const sepMatch = line.match(/^([A-Za-z][A-Za-z0-9\s'’\/-]{1,64}?)\s*(?:—|--|–|-|:|：|\|)\s*(.+)$/);
        if (sepMatch) cols = [sepMatch[1].trim(), sepMatch[2].trim()];
      }
      if (!cols || cols.length < 2) return;
      const w = sanitizeTerms(cols[0].replace(/^[-*•\d.)\s]+/, '').trim());
      const m = sanitizeTerms(cols[1].trim());
      const tip = sanitizeTerms((cols[2] || '').trim());
      const tierRaw = String(cols[3] || 'T1').trim().toUpperCase();
      const tier = ['T1', 'T2', 'T3', 'T4'].includes(tierRaw) ? tierRaw : 'T1';
      if (/^(FC|LR|GRA|PR|TR|TA|CC|Overall|Band)\s*[:：=]?\s*\d/i.test(w)) return;
      if (w && m && /[a-zA-Z]/.test(w) && !/[:：]/.test(w) && w.length <= 80) {
        items.push({ mod, tier, w, m, k: w.includes(' ') ? 'phrase' : 'word', tip });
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
    const hadExplicitId = typeof n.id === 'string' && n.id.trim().length > 0;
    if (!hadExplicitId) {
      n.id = allocateNextNoteId(mod, usedNoteIds);
      repairs.push(`自动分配合规 ID: ${n.id}`);
    } else {
      n.id = n.id.trim();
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

    // Extract embedded examinerFeedback if present so it populates noteMemory[id].examinerFeedback on commit
    let embeddedFeedback = null;
    if (n.examinerFeedback && typeof n.examinerFeedback === 'object') {
      embeddedFeedback = normalizeExaminerFeedbackObj(n.examinerFeedback, mod, n.source || 'AI 考官精批');
      delete n.examinerFeedback;
    }

    return { note: n, embeddedFeedback, repairs };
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
      k.type = (Array.isArray(k.headers) && Array.isArray(k.rows)) ? 'table' : 'rules';
      repairs.push(`自动识别知识库类型: ${k.type}`);
    }
    if (!k.id || !String(k.id).trim()) {
      k.id = allocateNextKbId(mod, usedKbIds);
      repairs.push(`自动分配知识库 ID: ${k.id}`);
    }
    if (!k.title) {
      k.title = `${mod.toUpperCase()} 核心归纳`;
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

  function openPasteModal(prefillText) {
    resetImportPreview();
    if (pasteModSel) {
      pasteModSel.value = 'auto';
    }
    if (typeof prefillText === 'string' && pasteInput) {
      pasteInput.value = prefillText;
    }
    if (pasteModal) pasteModal.classList.add('open');
    setTimeout(() => { try { if (pasteInput) pasteInput.focus(); } catch (e) {} }, 25);
  }

  function closePasteModal() {
    if (pasteModal) pasteModal.classList.remove('open');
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

  function analyzeImportPayload(rawText, mdModeOverride) {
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

    const items = [];
    const globalRepairs = [];
    let format = '';
    let mdTableInfo = null;
    let uidSeq = 1;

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
          snippetExisting: (dup.existing.headers ? dup.existing.headers.join(' | ') : dup.existing.subtitle || dup.existing.title || '').slice(0, 120),
          snippetIncoming: (kb.headers ? kb.headers.join(' | ') : kb.subtitle || kb.title || '').slice(0, 120)
        } : null,
        action: dup ? 'skip' : 'import'
      });
    };

    const pushVocabItem = vObj => {
      const mod = inferModuleFromObj({ module: vObj.mod }, fallbackMod);
      const clean = {
        mod,
        tier: ['T1', 'T2', 'T3', 'T4'].includes(String(vObj.tier || vObj.t || 'T1').toUpperCase()) ? String(vObj.tier || vObj.t || 'T1').toUpperCase() : 'T1',
        w: sanitizeTerms(String(vObj.w || '').trim()),
        m: sanitizeTerms(String(vObj.m || '').trim()),
        k: vObj.k || (String(vObj.w || '').includes(' ') ? 'phrase' : 'word'),
        tip: sanitizeTerms(String(vObj.tip || '').trim())
      };
      if (!clean.w || !clean.m) return;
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
        } else if (obj.type === 'table' || obj.type === 'rules' || (Array.isArray(obj.headers) && Array.isArray(obj.rows))) {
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
          mdTbl.rows.forEach(r => pushVocabItem({ mod: fallbackMod, w: r[0], m: r[1], tip: r[2] || '', tier: r[3] || 'T1' }));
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

    // Priority 3: Plain-text / Markdown Examiner Feedback (before CSV so "FC: 7.0, LR: 7.5" isn't misread as CSV vocab)
    const looksLikeFeedback = /\b(FC|LR|GRA|PR|TR|TA|CC|Overall|Band)\s*[:：=]?\s*\d(?:\.5)?/i.test(raw) ||
      (/考官|总评|评语|提分建议|流利度|词汇多样性|语法准确/.test(raw) && !raw.includes('\t'));
    if (!items.length && looksLikeFeedback) {
      const fb = parseExaminerFeedbackText(raw, fallbackMod);
      if (fb) {
        format = '第三方考官评语';
        pushFeedbackItem(fb);
      }
    }

    // Priority 4: CSV / TSV / Line-separated vocab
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

    const kindBadge = k => ({ note: '📝 笔记', kb: '📚 知识库', vocab: '📦 词条', feedback: '📌 考官评语' }[k] || k);

    const mdToggleHtml = st.mdTableInfo ? `
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;">
        <span>Markdown 表格入库目标：</span>
        <button type="button" class="goal-chip ${st.mdMode === 'vocab' ? 'active' : ''}" data-md-mode="vocab">📦 自定义词袋 (${st.mdTableInfo.rows.length} 词)</button>
        <button type="button" class="goal-chip ${st.mdMode === 'kb' ? 'active' : ''}" data-md-mode="kb">📚 知识库表格卡片</button>
      </div>
    ` : '';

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
            : `${it.data.id} · [${it.data.module}] ${it.data.title}`;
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
          const incLabel = it.kind === 'vocab' ? `${it.data.w} (${it.data.mod})` : `${it.data.id} · ${it.data.title}`;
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
    const today = getTodayIso();

    let addedNotes = 0;
    let mergedNotes = 0;
    let addedKbs = 0;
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
          const mergedNote = { ...ex, ...n, id: ex.id, module: ex.module };
          const addIdx = (localState.addedNotes || []).findIndex(x => x.id === ex.id);
          if (addIdx >= 0) localState.addedNotes[addIdx] = mergedNote;
          localState.editedNotes[ex.id] = mergedNote;
          if (it.embeddedFeedback && typeof saveExaminerFeedback === 'function') {
            saveExaminerFeedback(ex.id, it.embeddedFeedback);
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
            saveExaminerFeedback(n.id, it.embeddedFeedback);
          }
          addedNotes++;
          lastMod = n.module;
          lastView = 'notes';
        }
      } else if (it.kind === 'kb') {
        const k = { ...it.data };
        if (it.action === 'merge' && it.duplicate && it.duplicate.existing) {
          k.id = it.duplicate.existing.id;
        } else if (usedKbIds.has(k.id)) {
          k.id = allocateNextKbId(k.module, usedKbIds);
        } else {
          usedKbIds.add(k.id);
        }
        localState.addedKnowledge = (localState.addedKnowledge || []).filter(x => x.id !== k.id);
        localState.addedKnowledge.push(k);
        addedKbs++;
        lastMod = k.module;
        if (!lastView) lastView = 'kb';
      } else if (it.kind === 'vocab') {
        const v = it.data;
        const low = v.w.toLowerCase();
        localState.customWords = (localState.customWords || []).filter(cw => !(cw.mod === v.mod && String(cw.w).toLowerCase() === low));
        localState.customWords.push({ mod: v.mod, tier: v.tier, w: v.w, m: v.m, k: v.k, tip: v.tip, createdAt: today });
        localState.deletedCustomWords = (localState.deletedCustomWords || []).filter(d => !(d.mod === v.mod && String(d.w).toLowerCase() === low));
        addedVocab++;
        lastMod = v.mod;
        if (!lastView) lastView = 'packs';
      } else if (it.kind === 'feedback') {
        const tid = it.data.topicId;
        if (tid && typeof saveExaminerFeedback === 'function') {
          saveExaminerFeedback(tid, it.data);
          addedFeedbacks++;
          lastMod = it.data.modHint === 'writing' ? 'writing' : 'speaking';
          if (!lastView) lastView = 'notes';
        }
      }
    });

    const totalWritten = addedNotes + mergedNotes + addedKbs + addedVocab + addedFeedbacks;
    if (totalWritten === 0) {
      showToast(`已安全跳过全部 ${skippedCount} 条疑似重复内容，题库未做改动`);
      closePasteModal();
      return;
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
    if (pasteModal) pasteModal.addEventListener('click', e => { if (e.target === pasteModal) closePasteModal(); });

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
  const FALLBACK_PROMPT_SPEC = {
    version: '3.0',
    base: {
      preamble: '你是 IELTS Folio V3 专属雅思 Band 9.0 考官助手。\n【通用铁律】\n1. 仅输出 1 个纯 UTF-8 JSON 代码块（```json ... ```），零寒暄、零尾逗号、零网址。\n2. 听力模块统一用「听力 / 听力精听 / 听力填空」。\n3. id/date/module/tags/rawPassage 可由导入器自动补全顺延；核心字段务必饱满准确。\n4. 富文本（==高光== / ~~弱化~~ / `代码` / **加粗**）仅用于中文解释或提示，英文原句/范文/选项/词条保持纯文本。\n5. 若需补充额外考官维度，可放在 extra 对象或安全扩展字段，导入器将无损保留。'
    },
    templates: [
      {
        id: 'writing', module: 'writing', icon: '✍️', name: '写作精批',
        summary: '单句升级 + Task 1 / Task 2 全篇四维（TR/CC/LR/GRA）批改。',
        scenarios: [
          { id: 'sentence', label: '单句翻译 / 精修', extraRules: '输出 2 个 Band 8.0/8.5 学术书面改写（writingVersions）+ 保底修正 baseline + 逐项 diagnosis。' },
          { id: 'task2', label: 'Task 2 大作文', extraRules: '含 taskType:"Task 2"、minWords:250、timeLimitSec:2400，附 examinerFeedback(tr/cc/lr/gra/overall/summary/strengths/improvements)。' },
          { id: 'task1', label: 'Task 1 图表作文', extraRules: '含 taskType:"Task 1"、minWords:150、timeLimitSec:1200，重点核查 Overview 与数据对比。' }
        ],
        fields: { required: ['title', 'prompt', 'writingVersions[].text'], autoFilled: ['id(W-xxx)', 'module', 'date', 'tags'], optional: ['attempt', 'verdict', 'diagnosis[]', 'baseline', 'examinerFeedback'], extensible: '支持 extra 扩展对象（如段落结构诊断）' },
        rules: '请按雅思官方写作评分标准精批并输出 Band 8.0+ 学术书面范式。',
        skeleton: '{\n  "module": "writing",\n  "title": "主题标题",\n  "prompt": "题目要求",\n  "attempt": "我的原始作答",\n  "verdict": "一句总评",\n  "diagnosis": [{ "type": "vocab", "label": "词汇升级", "text": "说明..." }],\n  "baseline": "Band 6.5-7.0 保底修正句",\n  "writingVersions": [{ "tag": "Band 8.0 学术范式", "text": "Model English sentence...", "note": "亮点解析" }],\n  "extensions": [{ "key": "高分搭配", "val": "`collocation`" }],\n  "tags": ["Task 2"]\n}',
        inputLabel: '写作题目 / 中文原句（可选）', inputPlaceholder: '粘贴写作题目...', attemptLabel: '我的原始英文作答（可选）',
        userBlock: '【题目】：\n{{INPUT}}\n\n【我的原始作答】：\n{{ATTEMPT}}'
      },
      {
        id: 'reading', module: 'reading', icon: '📖', name: '阅读解剖',
        summary: '单句彩色句法拆解 + 整段多题定位 + 长难句补讲（kind:"drill"）。',
        scenarios: [
          { id: 'single', label: '单句长难句解剖', extraRules: '输出 passageSegments、relations、logicSummary、answer、steps。' },
          { id: 'paragraph', label: '整段多题钻研', extraRules: '输出 paragraphSentences[] + subQuestions[]，长难句补讲设 kind:"drill"。' }
        ],
        fields: { required: ['title', 'prompt', 'readingAnatomy'], autoFilled: ['id(R-xxx)', 'module', 'date', 'rawPassage', 'tags'], optional: ['paragraphSentences[]', 'subQuestions[]', 'wordLimit'], extensible: '支持 extra 扩展同义替换表' },
        rules: '请输出含角色标注（subject/verb/object/modifier/adverbial/key/plain）与修饰指代 relations 的 readingAnatomy JSON。',
        skeleton: '{\n  "module": "reading",\n  "title": "阅读考点标题",\n  "prompt": "题干",\n  "readingAnatomy": {\n    "questionType": "T/F/NG",\n    "rawPassage": "Original English sentence.",\n    "passageSegments": [{ "text": "Original", "role": "subject" }],\n    "relations": [],\n    "logicSummary": "逻辑比对...",\n    "answer": "TRUE",\n    "steps": [{ "text": "步骤 1..." }]\n  }\n}',
        inputLabel: '原文段落 + 题目（可选）', inputPlaceholder: '粘贴剑雅阅读原文与题干...', attemptLabel: '',
        userBlock: '【阅读原文与题目】：\n{{INPUT}}'
      },
      {
        id: 'listening', module: 'listening', icon: '🎧', name: '听力精听',
        summary: '表格/笔记填空（___ + blanks[]）+ 可选 mcqItems + 连读陷阱。',
        scenarios: [
          { id: 'blanks', label: 'Part 1/4 填空精听', extraRules: '用 ___ 标出空格，blanks[] 按序填标准答案，附 wordLimit、phoneticTip、trap。' },
          { id: 'mixed', label: '填空 + 单选混合', extraRules: '额外附 mcqItems[] 含干扰项排雷 why。' }
        ],
        fields: { required: ['title', 'listeningCard.dictationItems[]'], autoFilled: ['id(L-xxx)', 'module', 'date', 'tags'], optional: ['wordLimit', 'mcqItems[]', 'extensions[]'], extensible: '支持 extra 扩展同音干扰词' },
        rules: '请整理为听力填空精听卡 JSON，严禁泄露答案于题干。',
        skeleton: '{\n  "module": "listening",\n  "title": "Part 1 · 场景标题",\n  "prompt": "Complete the notes below.",\n  "listeningCard": {\n    "section": "Part 1",\n    "wordLimit": "WRITE ONE WORD AND/OR A NUMBER",\n    "dictationItems": [{ "sentence": "The fee includes ___ access.", "blanks": ["swimming"], "phoneticTip": "...", "trap": "..." }]\n  }\n}',
        inputLabel: '听力原文 / 错题句子（可选）', inputPlaceholder: '粘贴听力文本或错题...', attemptLabel: '',
        userBlock: '【听力原文 / 错题】：\n{{INPUT}}'
      },
      {
        id: 'speaking', module: 'speaking', icon: '🗣️', name: '口语教练',
        summary: 'Part 1/2/3 地道范答 + 词块 + 第三方音频/文本四维批改 JSON。',
        scenarios: [
          { id: 'part2', label: 'Part 2 话题卡', extraRules: '输出 speakingCard（part, cuePoints[], versions[], idioms[], pronunciationTips[]）。' },
          { id: 'feedback', label: '第三方四维批改卡', extraRules: '直接输出纯 examinerFeedback JSON（fc, lr, gra, pr, overall, summary, strengths[], improvements[]）。' }
        ],
        fields: { required: ['title', 'prompt', 'speakingCard / examinerFeedback'], autoFilled: ['id(S-xxx)', 'module', 'date', 'tags'], optional: ['cuePoints[]', 'idioms[]', 'pronunciationTips[]'], extensible: '支持 extra 扩展追问 Part 3' },
        rules: '输出自然口语语域的 Band 8.0+ 示范与地道词块，避免书面腔。',
        skeleton: '{\n  "module": "speaking",\n  "title": "话题标题",\n  "prompt": "Describe ...",\n  "speakingCard": {\n    "part": "Part 2",\n    "cuePoints": ["要点 1", "要点 2"],\n    "versions": [{ "tag": "Band 8.0 自然范答", "text": "...", "note": "..." }],\n    "idioms": [{ "phrase": "idiom", "meaning": "中文释义" }]\n  }\n}',
        inputLabel: '口语话题 / 录音转写（可选）', inputPlaceholder: '粘贴口语题卡或你的回答...', attemptLabel: '',
        userBlock: '【口语话题 / 作答】：\n{{INPUT}}'
      },
      {
        id: 'vocab-pack', module: 'all', icon: '📦', name: '分级词库 / 归纳表',
        summary: '按 T1–T4 生成词包 items 或 KB 对比表格。',
        scenarios: [
          { id: 'packs', label: '分级词包 JSON', extraRules: '输出 { "packs": [{ "module": "...", "tier": "T2", "items": [{ "w": "...", "m": "...", "tip": "..." }] }] }。' },
          { id: 'kb-table', label: '知识库表格 KB', extraRules: '输出 { "knowledge": [{ "module": "...", "type": "table", "title": "...", "headers": [...], "rows": [...] }] }。' }
        ],
        fields: { required: ['items[].w', 'items[].m 或 headers+rows'], autoFilled: ['id', 'k(word/phrase)', 'tier'], optional: ['tip', 'f', 'src'], extensible: '也支持直接粘贴 Markdown 表格' },
        rules: '词条 w 必须为纯净英文单词或搭配，中文释义 m 简洁精准，tip 用富文本标注考点。',
        skeleton: '{\n  "packs": [{\n    "module": "writing",\n    "tier": "T2",\n    "items": [{ "w": "curb carbon emissions", "m": "抑制碳排放", "tip": "替代 `decrease`" }]\n  }]\n}',
        inputLabel: '生词列表 / 专题主题（可选）', inputPlaceholder: '输入想整理的主题或生词...', attemptLabel: '',
        userBlock: '【素材 / 主题】：\n{{INPUT}}'
      },
      {
        id: 'doc-convert', module: 'all', icon: '🔄', name: '任意文档转 JSON',
        summary: '将课堂笔记、PDF 复制文本、复盘文档一键转为标准 IELTS Folio 组合 JSON。',
        scenarios: [
          { id: 'mixed', label: '混合资料拆包入库', extraRules: '自动拆分为 { "notes": [...], "knowledge": [...], "packs": [...] }，零遗漏保留要点。' }
        ],
        fields: { required: ['notes[] / knowledge[] / packs[]'], autoFilled: ['id', 'date', 'module', 'tags', 'rawPassage'], optional: ['extra 保留原文附加信息'], extensible: '保留所有有价值补充字段于 extra' },
        rules: '请将下方任意格式备考文档无损转换为 IELTS Folio V3 标准组合 JSON。',
        skeleton: '{\n  "notes": [],\n  "knowledge": [],\n  "packs": []\n}',
        inputLabel: '粘贴任意原始文档 / 笔记（必填）', inputPlaceholder: '粘贴课堂笔记、错题文档或讲义正文...', attemptLabel: '',
        userBlock: '【待转换原始文档】：\n{{INPUT}}'
      }
    ]
  };

  function getActivePromptSpec() {
    if (typeof PROMPT_SPEC !== 'undefined' && PROMPT_SPEC && Array.isArray(PROMPT_SPEC.templates) && PROMPT_SPEC.templates.length) {
      return PROMPT_SPEC;
    }
    return FALLBACK_PROMPT_SPEC;
  }

  function assemblePromptFromSpec(tplId, scenarioId, userInput, userAttempt) {
    const spec = getActivePromptSpec();
    const tpl = spec.templates.find(t => t.id === tplId) || spec.templates[0];
    if (!tpl) return '';
    const scenarios = Array.isArray(tpl.scenarios) ? tpl.scenarios : [];
    const sc = scenarios.find(s => s.id === scenarioId) || scenarios[0] || null;
    const base = spec.base || {};

    const sections = [];
    if (base.preamble) sections.push(base.preamble.trim());
    else {
      const baseParts = [base.answerStyle, base.richTextRule, base.autoFillRule, base.openFieldsRule].filter(Boolean);
      if (baseParts.length) sections.push(baseParts.join('\n'));
    }

    sections.push(`【当前任务】：${tpl.name}${sc ? ` · ${sc.label}` : ''}`);
    if (tpl.rules) sections.push(`【模块规则】\n${tpl.rules.trim()}`);
    if (sc && sc.extraRules) sections.push(`【场景专项要求】\n${sc.extraRules.trim()}`);
    if (tpl.skeleton) sections.push(`【标准 JSON 骨架参考】\n\`\`\`json\n${tpl.skeleton.trim()}\n\`\`\``);

    const inp = String(userInput || '').trim();
    const att = String(userAttempt || '').trim();
    if (tpl.userBlock) {
      let block = tpl.userBlock
        .replace(/\{\{INPUT\}\}/g, inp || '（请在此填入题目 / 原文素材）')
        .replace(/\{\{ATTEMPT\}\}/g, att || '（可选：填入你的原始作答）');
      sections.push(block.trim());
    } else if (inp) {
      sections.push(`【我的素材】\n${inp}`);
    }
    return sections.join('\n\n');
  }

  const promptStudioModal = document.getElementById('prompt-studio-modal');
  const psState = { tplId: 'writing', scenarioId: '' };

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

    const tpl = spec.templates.find(t => t.id === psState.tplId) || spec.templates[0];
    if (!tpl) return;
    psState.tplId = tpl.id;
    const scenarios = Array.isArray(tpl.scenarios) ? tpl.scenarios : [];
    if (!scenarios.some(s => s.id === psState.scenarioId)) {
      psState.scenarioId = scenarios[0] ? scenarios[0].id : '';
    }

    if (tabsEl) {
      tabsEl.innerHTML = spec.templates.map(t => `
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
    const targetMod = preferredMod || currentModule;
    const match = spec.templates.find(t => t.id === targetMod || t.module === targetMod);
    psState.tplId = match ? match.id : (spec.templates[0] ? spec.templates[0].id : 'writing');
    psState.scenarioId = '';
    renderPromptStudio();
    if (promptStudioModal) promptStudioModal.classList.add('open');
  }

  function closePromptStudioModal() {
    if (promptStudioModal) promptStudioModal.classList.remove('open');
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
        copyTextToClipboard(previewArea.value, '已复制完整提示词！发给任意大模型后，将返回 JSON 粘贴到「智能导入」即可入库');
      });
    }
  })();

  // =========================================================================
  // 9E. Third-Party Grading Feedback Modal (Speaking FC/LR/GRA/PR & Writing TR/CC/LR/GRA)
  // =========================================================================
  const sfModal = document.getElementById('speaking-feedback-modal');
  let activeSfMod = 'speaking';

  function openSpeakingFeedbackModal(topicId, modHint) {
    if (!sfModal) return;
    activeSfMod = modHint === 'writing' ? 'writing' : 'speaking';
    const data = getMergedData();
    const existing = typeof getExaminerFeedback === 'function' ? getExaminerFeedback(data, topicId) : null;
    const sc = (existing && existing.scores) || {};

    const titleEl = document.getElementById('sf-modal-title');
    if (titleEl) {
      titleEl.textContent = activeSfMod === 'writing'
        ? `📥 导入第三方写作批改反馈 · ${topicId}`
        : `📥 导入第三方口语批改反馈 · ${topicId}`;
    }
    const tidEl = document.getElementById('sf-topic-id');
    if (tidEl) tidEl.value = topicId || '';

    // Update 4 score box mini-labels dynamically for Writing vs Speaking
    const scoreLabels = activeSfMod === 'writing'
      ? ['TR/TA 任务回应', 'CC 连贯衔接', 'LR 词汇', 'GRA 语法']
      : ['FC 流利度', 'LR 词汇', 'GRA 语法', 'PR 发音'];
    const scoreIds = ['sf-fc', 'sf-lr', 'sf-gra', 'sf-pr'];
    const scoreVals = activeSfMod === 'writing'
      ? [sc.tr || sc.ta || '', sc.cc || '', sc.lr || '', sc.gra || '']
      : [sc.fc || '', sc.lr || '', sc.gra || '', sc.pr || ''];

    scoreIds.forEach((id, idx) => {
      const inp = document.getElementById(id);
      if (inp) {
        inp.value = scoreVals[idx] !== undefined ? String(scoreVals[idx]) : '';
        const lbl = inp.parentElement && inp.parentElement.querySelector('.mini-label');
        if (lbl) lbl.textContent = scoreLabels[idx];
      }
    });

    const srcEl = document.getElementById('sf-source');
    if (srcEl) srcEl.value = (existing && existing.source) || '';
    const rawEl = document.getElementById('sf-raw-input');
    if (rawEl) {
      if (existing && (existing.summary || (existing.improvements && existing.improvements.length))) {
        rawEl.value = JSON.stringify({
          ...(existing.scores || {}),
          summary: existing.summary || '',
          strengths: existing.strengths || [],
          improvements: existing.improvements || []
        }, null, 2);
      } else {
        rawEl.value = '';
      }
    }
    sfModal.classList.add('open');
  }

  function closeSpeakingFeedbackModal() {
    if (sfModal) sfModal.classList.remove('open');
  }

  (function bindSpeakingFeedbackModalOnce() {
    const btnClose = document.getElementById('btn-close-sf');
    const btnCancel = document.getElementById('btn-cancel-sf');
    const btnSave = document.getElementById('btn-save-sf');
    if (btnClose) btnClose.addEventListener('click', closeSpeakingFeedbackModal);
    if (btnCancel) btnCancel.addEventListener('click', closeSpeakingFeedbackModal);
    if (sfModal) sfModal.addEventListener('click', e => { if (e.target === sfModal) closeSpeakingFeedbackModal(); });

    if (btnSave) {
      btnSave.addEventListener('click', () => {
        const topicId = (document.getElementById('sf-topic-id') && document.getElementById('sf-topic-id').value || '').trim();
        const rawText = (document.getElementById('sf-raw-input') && document.getElementById('sf-raw-input').value || '').trim();
        const srcText = (document.getElementById('sf-source') && document.getElementById('sf-source').value || '').trim();
        if (!topicId) { showToast('未指定题号'); return; }
        if (!rawText) { showToast('请粘贴第三方 JSON 或纯文本评语'); return; }

        const parsed = parseExaminerFeedbackText(rawText, activeSfMod, srcText || '外部考官 AI 批改');
        if (!parsed) { showToast('无法解析评语内容'); return; }
        if (srcText) parsed.source = sanitizeTerms(srcText);

        // Allow manual 4-score inputs to override if user typed them
        const readNum = id => {
          const v = (document.getElementById(id) && document.getElementById(id).value || '').trim();
          if (!v) return undefined;
          const n = Number(v);
          return (!isNaN(n) && n >= 1 && n <= 9) ? n : undefined;
        };
        const s1 = readNum('sf-fc');
        const s2 = readNum('sf-lr');
        const s3 = readNum('sf-gra');
        const s4 = readNum('sf-pr');
        if (activeSfMod === 'writing') {
          if (s1 !== undefined) parsed.scores.tr = s1;
          if (s2 !== undefined) parsed.scores.cc = s2;
          if (s3 !== undefined) parsed.scores.lr = s3;
          if (s4 !== undefined) parsed.scores.gra = s4;
          const ov = calcIeltsOverall({ listening: parsed.scores.tr, reading: parsed.scores.cc, writing: parsed.scores.lr, speaking: parsed.scores.gra });
          if (ov) parsed.scores.overall = ov;
        } else {
          if (s1 !== undefined) parsed.scores.fc = s1;
          if (s2 !== undefined) parsed.scores.lr = s2;
          if (s3 !== undefined) parsed.scores.gra = s3;
          if (s4 !== undefined) parsed.scores.pr = s4;
          const ov = calcIeltsOverall({ listening: parsed.scores.fc, reading: parsed.scores.lr, writing: parsed.scores.gra, speaking: parsed.scores.pr });
          if (ov) parsed.scores.overall = ov;
        }

        if (typeof saveExaminerFeedback === 'function') saveExaminerFeedback(topicId, parsed);
        else updateNoteMemory(topicId, { examinerFeedback: parsed });

        closeSpeakingFeedbackModal();
        if (examState.active) renderExamShell(getMergedData());
        else renderAll();
        showToast(`已保存 ${topicId} 第三方考官评语参考提示卡！`);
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

  function appendDiagEditorRow(diag) {
    if (!diagListEl) return;
    const d = diag || { type: 'vocab', label: '要点', text: '' };
    const row = document.createElement('div');
    row.className = 'diag-editor-row';
    const types = [
      ['vocab', '词汇 vocab'],
      ['grammar', '语法 grammar'],
      ['collocation', '搭配 collocation'],
      ['logic', '逻辑 logic'],
      ['tone', '语域 tone'],
      ['pronunciation', '发音 pronunciation']
    ];
    row.innerHTML = `
      <select class="form-control" data-diag-type style="padding:6px 8px;font-size:12px;">
        ${types.map(([val, lb]) => `<option value="${val}" ${(d.type || 'vocab') === val ? 'selected' : ''}>${lb}</option>`).join('')}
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
        type: (typeEl && typeEl.value) || 'vocab',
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
    if (fModule) {
      fModule.value = MODULE_ORDER.includes(currentModule) ? currentModule : 'writing';
      fModule.disabled = false;
    }
    if (addModalTitle) addModalTitle.textContent = '手动新增离线笔记';
    if (btnSaveNote) btnSaveNote.textContent = '保存笔记';
    appendDiagEditorRow({ type: 'vocab', label: '词汇升级', text: '' });
    if (addModal) addModal.classList.add('open');
  }

  function openEditNoteModal(note) {
    clearNoteModalFields();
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
    setV('f-writing', modelArr.map(v => v.text || '').join('\n'));
    if (addModal) addModal.classList.add('open');
  }

  function closeAddModal() {
    if (addModal) addModal.classList.remove('open');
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
        const modelLines = getV('f-writing').split('\n').map(s => s.trim()).filter(Boolean);
        const tags = getV('f-tags').split(/[,，]/).map(s => s.trim()).filter(Boolean);

        if (editId) {
          const orig = data.notes.find(n => n.id === editId);
          if (!orig) { closeAddModal(); return; }
          const updated = {
            ...orig,
            source: getV('f-source') || orig.source || '自定义笔记',
            title: title || orig.title,
            band: getV('f-band'),
            prompt,
            attempt: getV('f-attempt'),
            baseline: getV('f-baseline'),
            diagnosis,
            tags
          };
          if (mod === 'speaking') {
            if (modelLines.length || orig.speakingCard) {
              const prevSc = orig.speakingCard || { part: 'Speaking' };
              updated.speakingCard = {
                ...prevSc,
                versions: modelLines.map((text, idx) => {
                  const prevV = (prevSc.versions && prevSc.versions[idx]) || {};
                  return { tag: prevV.tag || `版本 ${idx + 1} · Band 8.0+`, text, note: prevV.note || '' };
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
          showToast(`已更新笔记 ${editId}，记得导出最新 HTML 固化保存`);
          return;
        }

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
        showToast(`已保存 ${id}，可点「导出最新 HTML」固化备份`);
      });
    }
  })();

  // =========================================================================
  // 9G. Quick-Add Word/Phrase Modal (⚡ 极速录词)
  // =========================================================================
  const quickWordModal = document.getElementById('quick-word-modal');
  function openQuickWordModal(prefMod) {
    const modSel = document.getElementById('qw-module');
    if (modSel) modSel.value = MODULE_ORDER.includes(prefMod) ? prefMod : (MODULE_ORDER.includes(currentModule) ? currentModule : 'listening');
    ['qw-word', 'qw-meaning', 'qw-tip'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (quickWordModal) quickWordModal.classList.add('open');
    setTimeout(() => { try { const el = document.getElementById('qw-word'); if (el) el.focus(); } catch (e) {} }, 25);
  }
  function closeQuickWordModal() {
    if (quickWordModal) quickWordModal.classList.remove('open');
  }

  function saveQuickWord() {
    const mod = (document.getElementById('qw-module') && document.getElementById('qw-module').value) || 'listening';
    const tier = (document.getElementById('qw-tier') && document.getElementById('qw-tier').value) || 'T1';
    const w = sanitizeTerms((document.getElementById('qw-word') && document.getElementById('qw-word').value || '').trim());
    const m = sanitizeTerms((document.getElementById('qw-meaning') && document.getElementById('qw-meaning').value || '').trim());
    const kindSel = (document.getElementById('qw-kind') && document.getElementById('qw-kind').value) || 'auto';
    const tip = sanitizeTerms((document.getElementById('qw-tip') && document.getElementById('qw-tip').value || '').trim());

    if (!w || !m) { showToast('请填写英文词条与中文释义'); return; }
    const k = kindSel === 'auto' ? (w.includes(' ') ? 'phrase' : 'word') : kindSel;
    const low = w.toLowerCase();

    localState.customWords = (localState.customWords || []).filter(cw => !(cw.mod === mod && String(cw.w).toLowerCase() === low));
    localState.customWords.push({ mod, tier, w, m, k, tip, createdAt: getTodayIso() });
    // Clear tombstone if user intentionally re-adds a previously deleted custom word
    localState.deletedCustomWords = (localState.deletedCustomWords || []).filter(d => !(d.mod === mod && String(d.w).toLowerCase() === low));
    baseData.meta.lastUpdated = getTodayIso();
    markDirty();

    const customPackId = `PK-${MODULE_PREFIX[mod] || 'W'}-CUSTOM`;
    if (packUiState[mod]) {
      packUiState[mod].tier = 'all';
      packUiState[mod].partId = customPackId;
      packUiState[mod].partPage = 0;
    }

    closeQuickWordModal();
    if (currentModule === mod && currentView === 'packs') renderAll();
    else renderSidebar(getMergedData());
    showToast(`已收录「${w}」到 ${customPackId} 自定义词袋`);
  }

  (function bindQuickWordModalOnce() {
    const btnOpen = document.getElementById('btn-open-quick-word');
    const btnClose = document.getElementById('btn-close-quick-word');
    const btnCancel = document.getElementById('btn-cancel-quick-word');
    const btnSave = document.getElementById('btn-save-quick-word');
    if (btnOpen) btnOpen.addEventListener('click', () => { closeMobileMenu(); openQuickWordModal(); });
    if (btnClose) btnClose.addEventListener('click', closeQuickWordModal);
    if (btnCancel) btnCancel.addEventListener('click', closeQuickWordModal);
    if (quickWordModal) quickWordModal.addEventListener('click', e => { if (e.target === quickWordModal) closeQuickWordModal(); });
    if (btnSave) btnSave.addEventListener('click', saveQuickWord);
    ['qw-word', 'qw-meaning', 'qw-tip'].forEach(fid => {
      const el = document.getElementById(fid);
      if (el) el.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); saveQuickWord(); }
      });
    });
  })();

  // =========================================================================
  // 9H. Global Keyboard Shortcuts (Esc, Ctrl+K, /, Trainer Hotkeys) & Boot Init
  // =========================================================================
  function anyModalIsOpen() {
    const ids = ['paste-modal', 'prompt-studio-modal', 'add-modal', 'quick-word-modal', 'study-plan-modal', 'speaking-feedback-modal', 'audio-diag-modal'];
    return ids.some(id => {
      const el = document.getElementById(id);
      return Boolean(el && el.classList.contains('open'));
    });
  }

  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) ? document.activeElement.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);

    if (e.key === 'Escape') {
      closePasteModal();
      closePromptStudioModal();
      closeAddModal();
      closeQuickWordModal();
      closeSpeakingFeedbackModal();
      if (typeof closeStudyPlanModal === 'function') closeStudyPlanModal();
      if (typeof closeAudioDiagModal === 'function') closeAudioDiagModal();
      hideHighlightPopover();
      return;
    }

    // Ctrl+K / Cmd+K focuses search cleanly via navigateTo (ZERO mic leak!)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (examState.active) return;
      if (currentModule !== 'focus' && currentView === 'packs') {
        const ps = document.getElementById('pack-search-input');
        if (ps) { ps.focus(); ps.select(); }
      } else {
        if (currentModule === 'focus') navigateTo('writing', 'notes');
        else if (currentView === 'train') navigateTo(currentModule, 'notes');
        const si = document.getElementById('search-input');
        if (si) { si.focus(); si.select(); }
      }
      return;
    }

    if (isTyping || anyModalIsOpen() || examState.active) return;

    // '/' focuses search when not typing
    if (e.key === '/') {
      e.preventDefault();
      const target = (currentModule !== 'focus' && currentView === 'packs')
        ? document.getElementById('pack-search-input')
        : document.getElementById('search-input');
      if (target && target.offsetParent !== null) { target.focus(); target.select(); }
      return;
    }

    // Trainer shortcuts (only active outside inputs)
    if (currentView !== 'train') return;
    const data = getMergedData();

    if (currentModule === 'listening') {
      const st = trainerState.listening;
      const cur = st.queue[0];
      if (!cur) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (typeof speakWord === 'function') speakWord(cur.w, { rate: st.speed });
        else speakEnglish(cur.w, st.speed);
      } else if (e.key === 'Enter' && st.checked) {
        e.preventDefault();
        advanceListeningQueue();
      } else if (st.checked && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        setSrsRating('listening', cur.w, cur.m, Number(e.key), false);
        advanceListeningQueue();
      }
    } else if (currentModule === 'reading') {
      const st = trainerState.reading;
      if (st.mode === 'vocab' && st.items[st.idx]) {
        const cur = st.items[st.idx];
        if (e.code === 'Space') {
          e.preventDefault();
          if (st.subMode === 'flash' && !st.flipped) { st.flipped = true; renderAll(); }
          else if (typeof speakWord === 'function') speakWord(cur.w, { rate: 1.0 });
          else if (supportsTTS) speakEnglish(cur.w, 1.0);
        } else if (st.subMode === 'mcq' && st.mcqPicked === null && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          pickReadingMcq(Number(e.key) - 1, data);
        } else if ((st.subMode === 'mcq' && st.mcqPicked !== null) || (st.subMode === 'flash' && st.flipped)) {
          if (['1', '2', '3'].includes(e.key)) {
            e.preventDefault();
            setSrsRating('reading', cur.w, cur.m, Number(e.key), st.subMode === 'flash');
            advanceReadingVocab(data);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            advanceReadingVocab(data);
          }
        }
      } else if (st.mode === 'blind' && e.code === 'Space' && !st.blindRevealed) {
        e.preventDefault();
        st.blindRevealed = true;
        recordTodayActivity(true, 'reading', 1);
        renderAll();
      }
    } else if (currentModule === 'writing') {
      const st = trainerState.writing;
      if (st.mode === 'collocation' && st.items[st.idx] && st.checked) {
        if (e.key === 'Enter') {
          e.preventDefault();
          advanceWritingColloc();
        } else if (['1', '2', '3'].includes(e.key)) {
          e.preventDefault();
          setSrsRating('writing', st.items[st.idx].w, st.items[st.idx].m, Number(e.key), false);
          advanceWritingColloc();
        }
      }
    }
  });

  // Boot Render
  renderAll();
