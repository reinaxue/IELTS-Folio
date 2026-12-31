  // =========================================================================
  // Shared Speaking Engine, Examiner Cards & Unified CD-IELTS Exam Bridges
  // (Legacy #exam-stage-root shell retired in V25 -> unified 10-cdielts-exam.js)
  // =========================================================================

  function copyTextToClipboard(text, successMsg) {
    const fallbackCopy = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); if (successMsg) showToast(successMsg); }
      catch (e) { showToast('复制失败，请手动复制'); }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => { if (successMsg) showToast(successMsg); }).catch(fallbackCopy);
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

  const SP_Q_MATCH_STOP = new Set([
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'as',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'it', 'its', 'my', 'your', 'our',
    'their', 'his', 'her', 'one', "one's", 'ones', 'someone', 'something', 'sb', 'sth',
    'me', 'you', 'them', 'us', 'and', 'or', 'but', 'not', 'no', 'that', 'this', 'these',
    'those', 'do', 'does', 'did', 'have', 'has', 'had', 'can', 'could', 'will', 'would',
    'off', 'out', 'up', 'down', 'so', 'if', 'too', 'very', 'just', 'also', 'even'
  ]);

  const SP_IRREG_STEM = {
    took: 'take', taken: 'take', kept: 'keep', felt: 'feel', struck: 'strike',
    built: 'build', spent: 'spend', grew: 'grow', grown: 'grow', gave: 'give', given: 'give',
    broke: 'break', broken: 'break', brought: 'bring', caught: 'catch', chose: 'choose', chosen: 'choose',
    found: 'find', forgot: 'forget', forgotten: 'forget', got: 'get', gotten: 'get',
    went: 'go', gone: 'go', held: 'hold', knew: 'know', known: 'know', left: 'leave',
    lost: 'lose', made: 'make', paid: 'pay', ran: 'run', saw: 'see', seen: 'see',
    sold: 'sell', sent: 'send', sat: 'sit', slept: 'sleep', spoke: 'speak', spoken: 'speak',
    stood: 'stand', taught: 'teach', told: 'tell', thought: 'think',
    understood: 'understand', wore: 'wear', worn: 'wear', won: 'win', wrote: 'write', written: 'write',
    bought: 'buy', came: 'come', drew: 'draw', drawn: 'draw', drank: 'drink', drunk: 'drink',
    drove: 'drive', driven: 'drive', ate: 'eat', eaten: 'eat', fell: 'fall', fallen: 'fall',
    heard: 'hear', met: 'meet', began: 'begin', begun: 'begin'
  };

  const SP_GENERAL_TIP_PHRASES = new Set([
    'however', 'still', 'that said', 'that being said', 'though', 'although', 'but', 'yet',
    'not really', 'rather', 'rather than', 'on the other hand', 'in contrast', 'by contrast',
    'at the same time', 'even so', 'for instance', 'for example', 'moreover', 'furthermore',
    'in other words', 'in that sense', 'in simple terms', 'on top of that', 'first', 'second',
    'third', 'finally', 'overall', 'honestly', 'actually', 'basically', 'personally',
    'on the plus side', 'on the downside', 'on the flip side', 'yes definitely', 'definitely',
    'so for me', 'for me', 'while', 'especially when', 'in general', 'in reality',
    'but in reality', 'by and large', 'to be honest', 'to be completely honest',
    'i am', 'i would', 'i will', 'i have', 'i had', 'i do', 'it is', 'there is', 'we are', 'they are'
  ]);

  function _spLightStem(w) {
    let s = String(w || '').toLowerCase().replace(/^'+|'+$/g, '');
    if (SP_IRREG_STEM[s]) s = SP_IRREG_STEM[s];
    if (s.length > 4 && s.endsWith('ies')) s = s.slice(0, -3) + 'y';
    else if (s.length > 4 && s.endsWith('ing')) s = s.slice(0, -3);
    else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2);
    else if (s.length > 3 && s.endsWith('es')) s = s.slice(0, -2);
    else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
    if (s.length > 3 && s.endsWith('e') && !s.endsWith('ee')) s = s.slice(0, -1);
    if (s.length > 3 && s[s.length - 1] === s[s.length - 2] && /[bcdfgklmnprstvz]/.test(s[s.length - 1])) {
      s = s.slice(0, -1);
    }
    return s;
  }

  function extractSpeakingItemQuestionIndices(item, totalQs) {
    const maxQ = Number(totalQs) > 0 ? Number(totalQs) : 20;
    const out = new Set();
    let hasExplicit = false;
    const addIdx = idx => {
      if (typeof idx === 'number' && !isNaN(idx) && idx >= 0 && idx < maxQ) out.add(Math.floor(idx));
    };
    const scanText = (str, strictPrefix) => {
      const s = String(str || '');
      if (!s) return;
      const rangeRe = strictPrefix
        ? /(?:^|[\s([（*【/、,，&·|+])Q(\d+)\s*[-–—~]\s*Q?(\d+)(?=$|[\s)\]）】:*：、,，/.·\-–—&|+])/gi
        : /\bQ(\d+)\s*[-–—~]\s*Q?(\d+)\b/gi;
      let m;
      while ((m = rangeRe.exec(s)) !== null) {
        hasExplicit = true;
        const a = Math.max(1, Number(m[1]) || 0);
        const b = Math.min(maxQ, Number(m[2]) || 0);
        for (let n = a; n <= b; n++) addIdx(n - 1);
      }
      const singleRe = strictPrefix
        ? /(?:^|[\s([（*【/、,，&·|+])Q(\d+)(?=$|[\s)\]）】:*：、,，/.·\-–—&|+])/gi
        : /\bQ(\d+)\b/gi;
      while ((m = singleRe.exec(s)) !== null) {
        hasExplicit = true;
        const n = Number(m[1]) || 0;
        if (n >= 1) addIdx(n - 1);
      }
    };

    if (typeof item === 'string') {
      const trimmed = item.trim();
      const leadHeader = trimmed.match(/^(?:[*_]{1,2}|[\[【(（])?\s*(Q\d+(?:\s*(?:[-–—~]\s*Q?\d+|[/、,，&·|+]\s*Q\d+))*)\s*(?:[*_]{1,2}|[\]】)）])?\s*(?:[:：.。\-–—·]|\s|$)/i);
      if (leadHeader && leadHeader[1]) {
        scanText(leadHeader[1], false);
      } else {
        scanText(trimmed, true);
      }
      return hasExplicit ? Array.from(out).sort((a, b) => a - b) : null;
    }
    if (!item || typeof item !== 'object') return null;
    let hasNumericExplicit = false;
    if (typeof item.qIdx === 'number' && !isNaN(item.qIdx) && item.qIdx >= 0) {
      hasExplicit = true;
      hasNumericExplicit = true;
      addIdx(item.qIdx);
    }
    if (Array.isArray(item.qIdxs) && item.qIdxs.length) {
      hasExplicit = true;
      hasNumericExplicit = true;
      item.qIdxs.forEach(x => {
        if (typeof x === 'number' && !isNaN(x) && x >= 0) addIdx(x);
      });
    }
    if (hasNumericExplicit) {
      return Array.from(out).sort((a, b) => a - b);
    }
    if (typeof item.q === 'number' && !isNaN(item.q) && item.q >= 1) {
      hasExplicit = true;
      addIdx(item.q - 1);
    } else if (typeof item.q === 'string' && item.q.trim()) {
      scanText(item.q, false);
    }
    if (typeof item.tag === 'string' && item.tag.trim()) {
      scanText(item.tag, false);
    }
    return hasExplicit ? Array.from(out).sort((a, b) => a - b) : null;
  }

  function _getSpeakingQuestionContext(card, qIdx) {
    const questions = parseSpeakingQuestions(card);
    const part = detectSpeakingPart(card);
    const isMultiQ = part !== 'P2' && questions.length > 1;
    const qi = isMultiQ
      ? Math.min(questions.length - 1, Math.max(0, Number(qIdx) || 0))
      : 0;
    return {
      questions,
      part,
      isMultiQ,
      qIdx: qi,
      qLabel: isMultiQ ? `Q${qi + 1}` : ''
    };
  }

  function buildSpeakingQuestionCorpora(card) {
    const questions = parseSpeakingQuestions(card);
    const n = questions.length;
    const corpora = [];
    const vers = Array.isArray(card && card.versions) ? card.versions : [];
    const ss = Array.isArray(card && card.shadowScripts) ? card.shadowScripts : [];
    for (let qi = 0; qi < n; qi++) {
      const parts = [String(questions[qi] || '')];
      vers.forEach(v => {
        if (!v || !v.text) return;
        const idxs = extractSpeakingItemQuestionIndices(v, n);
        if (idxs && idxs.includes(qi)) {
          parts.push(String(v.text || ''));
          if (v.note) parts.push(String(v.note || ''));
        }
      });
      ss.forEach(grp => {
        if (grp && Number(grp.qIdx) === qi && Array.isArray(grp.stances)) {
          grp.stances.forEach(st => {
            if (st && st.text) parts.push(String(st.text));
            if (st && st.marked) parts.push(String(st.marked).replace(/[*_/]/g, ' '));
          });
        }
      });
      const text = parts.join(' ').toLowerCase();
      const words = text.match(/[a-z]+(?:'[a-z]+)?/g) || [];
      const stems = new Set();
      const stemSeq = [];
      words.forEach(w => {
        const st = _spLightStem(w);
        stems.add(w);
        stems.add(st);
        stemSeq.push(st);
      });
      corpora.push({ text, words, stems, stemSeq });
    }
    return corpora;
  }

  function scoreSpeakingPhraseInCorpus(phrase, corpusObj) {
    if (!phrase || !corpusObj || !corpusObj.text) return 0;
    const pLow = String(phrase).toLowerCase().trim();
    if (!pLow) return 0;
    if (corpusObj.text.includes(pLow)) return 100;
    if (typeof matchPhraseInTranscript === 'function' && matchPhraseInTranscript(phrase, corpusObj.text)) return 92;
    const rawToks = pLow.replace(/[’‘]/g, "'").match(/[a-z]+(?:'[a-z]+)?/g) || [];
    const content = rawToks.filter(t => !SP_Q_MATCH_STOP.has(t) && t.length > 1);
    const toks = content.length ? content : rawToks;
    if (!toks.length) return 0;
    let hits = 0;
    let distinctiveHits = 0;
    toks.forEach(t => {
      const st = _spLightStem(t);
      if (corpusObj.stems.has(t) || corpusObj.stems.has(st)) {
        hits++;
        if (t.length >= 6) distinctiveHits++;
      }
    });
    const ratio = hits / toks.length;
    if (ratio >= 0.8 && hits >= Math.min(2, toks.length)) return Math.round(ratio * 80);
    // Contiguous 2-word content bigram match (e.g. "keep public order" -> "public order", "build legal awareness" -> "legal awareness")
    if (content.length >= 2 && Array.isArray(corpusObj.stemSeq)) {
      for (let i = 0; i < content.length - 1; i++) {
        const s1 = _spLightStem(content[i]);
        const s2 = _spLightStem(content[i + 1]);
        for (let j = 0; j < corpusObj.stemSeq.length - 1; j++) {
          if (corpusObj.stemSeq[j] === s1 && corpusObj.stemSeq[j + 1] === s2) return 68;
        }
      }
    }
    // Distinctive long content word fallback (e.g. "photogenic spots" -> "photogenic", "seek reassurance" -> "reassurance")
    if (toks.length >= 2 && distinctiveHits >= 1) {
      return Math.max(15, Math.round(ratio * 55));
    }
    return 0;
  }

  function resolveSpeakingVersionsForQuestion(card, qIdx) {
    const ctx = _getSpeakingQuestionContext(card, qIdx);
    const allVers = (card && Array.isArray(card.versions)) ? card.versions.filter(v => v && v.text) : [];
    if (!ctx.isMultiQ) {
      return { matched: allVers, otherQVersions: [], isMultiQ: false, qIdx: 0, qLabel: '' };
    }
    const matched = [];
    const otherQVersions = [];
    allVers.forEach(v => {
      const idxs = extractSpeakingItemQuestionIndices(v, ctx.questions.length);
      if (idxs === null || idxs.includes(ctx.qIdx)) {
        matched.push(v);
      } else if (idxs.length) {
        otherQVersions.push({ version: v, qIdx: idxs[0], qLabel: `Q${idxs[0] + 1}` });
      }
    });
    return { matched, otherQVersions, isMultiQ: true, qIdx: ctx.qIdx, qLabel: ctx.qLabel };
  }

  function resolveSpeakingIdiomsForQuestion(card, qIdx) {
    const ctx = _getSpeakingQuestionContext(card, qIdx);
    const allIdioms = (card && Array.isArray(card.idioms)) ? card.idioms.filter(x => x && x.phrase) : [];
    if (!ctx.isMultiQ || !allIdioms.length) {
      return { matched: allIdioms, otherQIdioms: [], isMultiQ: ctx.isMultiQ, qIdx: ctx.qIdx, qLabel: ctx.qLabel, hasExplicitQ: false };
    }
    const taggedInfo = allIdioms.map(id => ({ id, idxs: extractSpeakingItemQuestionIndices(id, ctx.questions.length) }));
    const hasExplicitQ = taggedInfo.some(x => x.idxs !== null);
    const matched = [];
    const otherQIdioms = [];
    if (hasExplicitQ) {
      taggedInfo.forEach(({ id, idxs }) => {
        if (idxs === null || idxs.includes(ctx.qIdx)) {
          matched.push(id);
        } else if (idxs.length) {
          otherQIdioms.push({ idiom: id, qIdx: idxs[0], qLabel: `Q${idxs[0] + 1}` });
        }
      });
      return { matched, otherQIdioms, isMultiQ: true, qIdx: ctx.qIdx, qLabel: ctx.qLabel, hasExplicitQ: true };
    }
    // Legacy flat topic-level idioms: infer per-Q ownership from each Q's question/version/shadow corpus
    const corpora = buildSpeakingQuestionCorpora(card);
    allIdioms.forEach(id => {
      let scores = corpora.map(c => scoreSpeakingPhraseInCorpus(id.phrase, c));
      let maxScore = scores.length ? Math.max(...scores) : 0;
      if (maxScore === 0 && id.example) {
        const exScores = corpora.map(c => scoreSpeakingPhraseInCorpus(id.example, c));
        const exMax = exScores.length ? Math.max(...exScores) : 0;
        if (exMax > 0) {
          scores = exScores;
          maxScore = exMax;
        }
      }
      if (maxScore === 0) {
        matched.push(id);
      } else if (maxScore >= 90) {
        // Exact or ordered phrase match exists: only co-match Qs with exact/ordered hits (>=90)
        if (scores[ctx.qIdx] >= 90) {
          matched.push(id);
        } else {
          const bestQ = scores.indexOf(maxScore);
          otherQIdioms.push({ idiom: id, qIdx: bestQ, qLabel: `Q${bestQ + 1}` });
        }
      } else if (maxScore >= 60) {
        if (scores[ctx.qIdx] >= maxScore * 0.85) {
          matched.push(id);
        } else {
          const bestQ = scores.indexOf(maxScore);
          otherQIdioms.push({ idiom: id, qIdx: bestQ, qLabel: `Q${bestQ + 1}` });
        }
      } else {
        // Distinctive partial-word fallback (<60): pin strictly when exactly one Q matches
        const positiveQs = [];
        for (let k = 0; k < scores.length; k++) {
          if (scores[k] > 0) positiveQs.push(k);
        }
        if (positiveQs.length === 1) {
          if (positiveQs[0] === ctx.qIdx) matched.push(id);
          else otherQIdioms.push({ idiom: id, qIdx: positiveQs[0], qLabel: `Q${positiveQs[0] + 1}` });
        } else {
          matched.push(id);
        }
      }
    });
    return { matched, otherQIdioms, isMultiQ: true, qIdx: ctx.qIdx, qLabel: ctx.qLabel, hasExplicitQ: false };
  }

  const SP_TOPIC_CLUSTERS = [
    { id: 'routine', en: ['morning', 'night', 'evening', 'sleep', 'bed', 'wake', 'schedule', 'routine', 'habit', 'daily', 'energy', 'tired', 'relax', 'unwind', 'workout', 'exercise', 'coffee', 'breakfast', 'dinner', 'scroll', 'late', 'early', 'rest', 'balance', 'busy', 'hectic', 'focus', 'alarm'], cn: ['作息', '熬夜', '早睡', '早起', '睡眠', '习惯', '日常', '精力', '放松', '锻炼', '忙碌', '平衡', '起床', '就寝'] },
    { id: 'work_study', en: ['work', 'job', 'career', 'study', 'school', 'class', 'exam', 'student', 'graduate', 'teacher', 'colleague', 'office', 'task', 'skill', 'learn', 'practice', 'practise', 'patience', 'discipline', 'master', 'shortcut', 'salary', 'campus', 'lecture', 'deadline'], cn: ['工作', '学习', '职场', '校园', '考试', '技能', '练习', '耐心', '职业', '学科', '同事', '上班', '下班'] },
    { id: 'city_home', en: ['city', 'urban', 'town', 'hometown', 'neighbourhood', 'neighborhood', 'street', 'house', 'flat', 'rent', 'live', 'local', 'community', 'park', 'green', 'garden', 'historic', 'building', 'concrete', 'quiet', 'crowd', 'noise', 'walkable', 'cafe', 'riverside', 'doorstep', 'transport', 'metro', 'subway', 'bus', 'car', 'traffic', 'commute', 'rush', 'pedestrian', 'sprawl', 'housing'], cn: ['城市', '家乡', '社区', '住房', '房租', '公园', '绿地', '街道', '交通', '通勤', '地铁', '建筑', '安静', '喧嚣', '街区', '出行'] },
    { id: 'tech_media', en: ['tech', 'technology', 'phone', 'smartphone', 'screen', 'app', 'digital', 'online', 'social', 'media', 'internet', 'ai', 'artificial', 'intelligence', 'algorithm', 'tool', 'laptop', 'message', 'video', 'clip', 'scroll', 'detox', 'silent', 'battery', 'software', 'device', 'crutch', 'feedback'], cn: ['科技', '手机', '屏幕', '应用', '社交', '网络', '数字', '人工智能', '算法', '媒体', '电子', '工具', '刷屏', '线上'] },
    { id: 'food_cook', en: ['cook', 'meal', 'food', 'kitchen', 'recipe', 'dish', 'restaurant', 'takeaway', 'eat', 'drink', 'coffee', 'tea', 'healthy', 'nutritious', 'flavour', 'flavor', 'dinner', 'lunch', 'breakfast', 'bake', 'ingredient', 'taste'], cn: ['做饭', '烹饪', '饮食', '餐厅', '外卖', '厨房', '美食', '营养', '早餐', '晚餐', '味道', '吃'] },
    { id: 'travel_nature', en: ['travel', 'trip', 'holiday', 'vacation', 'tourist', 'scenery', 'nature', 'tree', 'forest', 'lake', 'coast', 'village', 'outdoor', 'walk', 'stroll', 'path', 'hike', 'weather', 'season', 'park', 'garden', 'view', 'explore', 'escape', 'botanical'], cn: ['旅行', '旅游', '风景', '自然', '户外', '散步', '植物', '乡村', '度假', '景点', '漫步', '绿荫'] },
    { id: 'health_mind', en: ['health', 'mental', 'stress', 'mood', 'calm', 'peace', 'tranquil', 'anxious', 'nervous', 'fit', 'exercise', 'swim', 'sport', 'gym', 'wellbeing', 'decompress', 'recharge', 'energy', 'sleep', 'empathy', 'emotion', 'comfort', 'unwind'], cn: ['健康', '压力', '心理', '情绪', '减压', '运动', '健身', '睡眠', '共情', '放松', '舒缓', '充电'] },
    { id: 'people_social', en: ['friend', 'family', 'parent', 'child', 'kid', 'young', 'old', 'people', 'person', 'relationship', 'bond', 'rapport', 'trust', 'belong', 'chat', 'talk', 'communicate', 'team', 'community', 'culture', 'human', 'empathy', 'advice', 'help'], cn: ['朋友', '家人', '人物', '社交', '沟通', '关系', '信任', '归属', '童年', '人情', '交流', '陪伴'] },
    { id: 'money_shop', en: ['money', 'cost', 'price', 'expensive', 'pricey', 'cheap', 'afford', 'affordable', 'budget', 'buy', 'shop', 'spend', 'save', 'pay', 'economy', 'finance', 'income', 'rent', 'invest', 'investment', 'bill'], cn: ['钱', '消费', '价格', '预算', '购物', '省钱', '房租', '投资', '实惠', '财务', '开销', '划算'] },
    { id: 'leisure_art', en: ['hobby', 'free', 'weekend', 'read', 'book', 'novel', 'music', 'instrument', 'film', 'movie', 'art', 'museum', 'podcast', 'game', 'watch', 'listen', 'play', 'enjoy', 'fun', 'creative', 'photograph', 'photo', 'story'], cn: ['爱好', '休闲', '周末', '阅读', '音乐', '电影', '艺术', '博物馆', '播客', '创意', '看书', '娱乐'] }
  ].map(c => ({
    id: c.id,
    enStems: new Set(c.en.flatMap(w => [w, _spLightStem(w)])),
    cn: c.cn
  }));

  const SP_CN_NOISE_BIGRAMS = new Set([
    '口语', '本题', '词块', '表达', '地道', '参考', '范答', '进阶', '练习', '话题',
    '自然', '高频', '核心', '必稳', '基本', '精校', '词组', '单词', '实用', '常见',
    '可以', '能够', '时候', '进行', '一种', '让人', '自己', '大家', '觉得', '比较'
  ]);

  function _spBuildTextCorpus(rawText) {
    const text = String(rawText || '').toLowerCase();
    const words = text.match(/[a-z]+(?:'[a-z]+)?/g) || [];
    const stems = new Set();
    const contentStems = new Set();
    const stemSeq = [];
    words.forEach(w => {
      const st = _spLightStem(w);
      stems.add(w);
      stems.add(st);
      stemSeq.push(st);
      if (w.length > 2 && !SP_Q_MATCH_STOP.has(w)) {
        contentStems.add(w);
        contentStems.add(st);
      }
    });
    return { text, words, stems, contentStems, stemSeq };
  }

  function _spExtractCnBigrams(str) {
    const out = new Set();
    const runs = String(str || '').match(/[\u4e00-\u9fff]{2,}/g) || [];
    runs.forEach(run => {
      for (let i = 0; i < run.length - 1; i++) {
        const bg = run.slice(i, i + 2);
        if (!SP_CN_NOISE_BIGRAMS.has(bg)) out.add(bg);
      }
    });
    return out;
  }

  function _spDetectTopicClusters(corpusObj, rawStr) {
    const hits = new Set();
    const s = String(rawStr || '');
    SP_TOPIC_CLUSTERS.forEach(cl => {
      let matched = false;
      if (corpusObj && corpusObj.contentStems) {
        for (const st of corpusObj.contentStems) {
          if (cl.enStems.has(st)) { matched = true; break; }
        }
      }
      if (!matched && s) {
        for (let i = 0; i < cl.cn.length; i++) {
          if (s.includes(cl.cn[i])) { matched = true; break; }
        }
      }
      if (matched) hits.add(cl.id);
    });
    return hits;
  }

  function buildSpeakingActiveContextProfile(card, qIdx, stanceIdx) {
    if (!card || typeof card !== 'object') return null;
    const ctx = _getSpeakingQuestionContext(card, qIdx);
    const qi = ctx.qIdx;
    const activeQText = ctx.questions[qi] || card.cueCardTitle || card.prompt || card.title || '';

    // Active shadow stance text (if shadowScripts / versions available)
    const opts = typeof getSpeakingShadowOptions === 'function' ? getSpeakingShadowOptions(card, qi) : [];
    const safeStanceIdx = opts.length ? Math.min(opts.length - 1, Math.max(0, Number(stanceIdx) || 0)) : 0;
    const activeOpt = opts[safeStanceIdx] || null;
    const activeStanceText = activeOpt ? `${activeOpt.text || ''} ${(activeOpt.marked || '').replace(/[*_/]/g, ' ')}` : '';
    const activeStanceObj = activeStanceText.trim() ? _spBuildTextCorpus(activeStanceText) : null;

    // Active question full corpus: question + all stances for qi + Q-matched Band 8.0 versions
    const qParts = [activeQText];
    const qCnParts = [];
    const ss = Array.isArray(card.shadowScripts) ? card.shadowScripts : [];
    const shHit = ss.find(s => s && Number(s.qIdx) === qi) || (ctx.part === 'P2' ? ss[0] : null);
    if (shHit && Array.isArray(shHit.stances)) {
      shHit.stances.forEach(st => {
        if (st && st.text) qParts.push(String(st.text));
        if (st && st.marked) qParts.push(String(st.marked).replace(/[*_/]/g, ' '));
        if (st && st.cn) qCnParts.push(String(st.cn));
      });
    }
    const verRes = resolveSpeakingVersionsForQuestion(card, qi);
    (verRes.matched || []).forEach(v => {
      if (v && v.text) qParts.push(String(v.text));
      if (v && v.note) {
        qParts.push(String(v.note));
        qCnParts.push(String(v.note));
      }
    });
    const activeQRaw = qParts.join(' ');
    const activeQCnRaw = qCnParts.join(' ');
    const activeQObj = _spBuildTextCorpus(activeQRaw);

    // Card-level background corpus: title, part, cueCardTitle, cuePoints, tags
    const cardParts = [
      card.title || '',
      card.part || '',
      card.cueCardTitle || '',
      ...(Array.isArray(card.cuePoints) ? card.cuePoints : []),
      ...(Array.isArray(card.tags) ? card.tags : [])
    ];
    const cardRaw = cardParts.join(' ');
    const cardObj = _spBuildTextCorpus(cardRaw);

    const activeTopics = _spDetectTopicClusters(activeQObj, activeQRaw + ' ' + activeQCnRaw);
    const cardTopics = _spDetectTopicClusters(cardObj, cardRaw);
    const activeCnBigrams = _spExtractCnBigrams(activeQCnRaw);
    const cardCnBigrams = _spExtractCnBigrams(cardRaw);

    return {
      part: ctx.part,
      qIdx: qi,
      qLabel: ctx.qLabel,
      activeStanceObj,
      activeQObj,
      cardObj,
      activeTopics,
      cardTopics,
      activeCnBigrams,
      cardCnBigrams
    };
  }

  function scoreSpeakingChunkRelevance(item, profile, packMeta) {
    if (!item || !profile) return 0;
    const phrase = String(item.w || item.phrase || '').trim();
    const meaning = String(item.m || item.meaning || '').trim();
    const tip = String(item.tip || item.example || '').trim();
    if (!phrase) return 0;

    let score = 0;

    // 1. Direct appearance inside active Q's shadow scripts / Band 8.0 answers
    const qHit = scoreSpeakingPhraseInCorpus(phrase, profile.activeQObj);
    if (qHit >= 90) score += 120;
    else if (qHit >= 60) score += 75;
    else if (qHit > 0) score += Math.round(qHit * 0.9);

    if (profile.activeStanceObj) {
      const stanceHit = scoreSpeakingPhraseInCorpus(phrase, profile.activeStanceObj);
      if (stanceHit >= 90) score += 25;
      else if (stanceHit >= 60) score += 12;
    }

    // 2. English content-stem overlap (phrase + tip vs active Q & card metadata)
    const itemCorpus = _spBuildTextCorpus(`${phrase} ${tip}`);
    let qStemPts = 0;
    let cardStemPts = 0;
    const countedStems = new Set();
    itemCorpus.contentStems.forEach(st => {
      const normSt = _spLightStem(st);
      if (countedStems.has(normSt)) return;
      countedStems.add(normSt);
      if (profile.activeQObj && profile.activeQObj.contentStems.has(normSt)) {
        qStemPts += 14;
      } else if (profile.cardObj && profile.cardObj.contentStems.has(normSt)) {
        cardStemPts += 7;
      }
    });
    score += Math.min(42, qStemPts) + Math.min(21, cardStemPts);

    // 3. Topic cluster affinity (EN stems + CN keywords in meaning/tip)
    const itemTopics = _spDetectTopicClusters(itemCorpus, `${meaning} ${tip}`);
    let activeTopicPts = 0;
    let cardTopicPts = 0;
    itemTopics.forEach(tid => {
      if (profile.activeTopics.has(tid)) activeTopicPts += 18;
      else if (profile.cardTopics.has(tid)) cardTopicPts += 9;
    });
    score += Math.min(36, activeTopicPts) + Math.min(18, cardTopicPts);

    // 4. Chinese semantic bigram overlap (meaning/tip vs active Q/card Chinese)
    const itemCn = _spExtractCnBigrams(`${meaning} ${tip}`);
    let activeCnPts = 0;
    let cardCnPts = 0;
    itemCn.forEach(bg => {
      if (profile.activeCnBigrams.has(bg)) activeCnPts += 10;
      else if (profile.cardCnBigrams.has(bg)) cardCnPts += 5;
    });
    score += Math.min(20, activeCnPts) + Math.min(10, cardCnPts);

    // 5. Pack-level topic affinity (subtle boost when pack title/part matches active topic)
    if (packMeta && (packMeta.title || packMeta.part)) {
      const pkStr = `${packMeta.title || ''} ${packMeta.part || ''}`;
      const pkCorpus = _spBuildTextCorpus(pkStr);
      const pkTopics = _spDetectTopicClusters(pkCorpus, pkStr);
      let pkTopicHit = false;
      pkTopics.forEach(tid => {
        if (profile.activeTopics.has(tid) || profile.cardTopics.has(tid)) pkTopicHit = true;
      });
      if (pkTopicHit) score += 8;
    }

    // 6. Part alignment tie-breaker from tip
    if (tip && profile.part) {
      const pNum = profile.part.replace(/^P/i, '');
      if (new RegExp(`part\\s*${pNum}\\b`, 'i').test(tip)) score += 4;
    }

    return score;
  }

  function _isGeneralSpeakingTipSpan(rawSpan) {
    const s = String(rawSpan || '').trim();
    if (!s) return true;
    if ((s.startsWith('/') && s.endsWith('/')) || s === '/') return true;
    // Ignore syllable-stress markers like `pro-VI-ded`, `-ed`, `-ac-`, `-tim-`
    if (/^-?[a-z]+-$|^-[a-z]+$/i.test(s) || /[a-z]+-[A-Z]{2,}/.test(s)) return true;
    const cleaned = s.replace(/[↗↘,.!?;:()\[\]…]/g, ' ').replace(/\.\.\./g, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
    if (!cleaned) return true;
    const low = cleaned.toLowerCase();
    // Skip general contraction examples like `I'm`, `I'd rather`, `I'm not`, `It's`
    if (/(?:^|\s)(?:i'm|i'd|i've|i'll|it's|that's|there's|we're|we've|they're|don't|doesn't|didn't|can't|won't|isn't|aren't)(?=$|\s)/i.test(low)) {
      const nonContr = low.split(/\s+/).filter(w => !w.includes("'") && !SP_Q_MATCH_STOP.has(w) && !SP_GENERAL_TIP_PHRASES.has(w));
      if (!nonContr.length) return true;
    }
    if (SP_GENERAL_TIP_PHRASES.has(low)) return true;
    const words = low.match(/[a-z]+(?:'[a-z]+)?/g) || [];
    if (!words.length) return true;
    if (words.every(w => w.length < 3 || SP_Q_MATCH_STOP.has(w) || SP_GENERAL_TIP_PHRASES.has(w))) return true;
    return false;
  }

  function _matchTipSpanInCorpus(rawSpan, corpusObj) {
    if (!corpusObj || !corpusObj.text) return false;
    const cleaned = String(rawSpan || '')
      .replace(/[↗↘()\[\]…]/g, ' ')
      .replace(/\.\.\./g, ' ')
      .replace(/[’‘]/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (!cleaned) return false;
    const rawToks = cleaned.match(/[a-z]+(?:'[a-z]+)?/g) || [];
    if (!rawToks.length) return false;

    // Single-word span: exact or stemmed match
    if (rawToks.length === 1) {
      const w = rawToks[0];
      return corpusObj.stems.has(w) || corpusObj.stems.has(_spLightStem(w));
    }

    // Multi-word span: check exact substring / transcript matcher first
    const plainPhrase = rawToks.join(' ');
    if (corpusObj.text.includes(plainPhrase)) return true;
    if (typeof matchPhraseInTranscript === 'function' && matchPhraseInTranscript(plainPhrase, corpusObj.text)) return true;

    // 2-word collocation/phrasal verb (e.g. `sleep in`, `head off`, `live show`, `laptop keyboard`): require close proximity (<= 3 tokens)
    if (rawToks.length === 2 && Array.isArray(corpusObj.stemSeq)) {
      const s0 = _spLightStem(rawToks[0]);
      const s1 = _spLightStem(rawToks[1]);
      for (let i = 0; i < corpusObj.stemSeq.length; i++) {
        if (corpusObj.stemSeq[i] === s0 || corpusObj.words[i] === rawToks[0]) {
          for (let j = i + 1; j <= Math.min(corpusObj.stemSeq.length - 1, i + 3); j++) {
            if (corpusObj.stemSeq[j] === s1 || corpusObj.words[j] === rawToks[1]) return true;
          }
        }
      }
      return false;
    }

    // 3+ word span (e.g. `forests, lakes, and walking trails`): require high unique content-word coverage (>= 0.75)
    const content = Array.from(new Set(rawToks.filter(t => !t.includes("'") && !SP_Q_MATCH_STOP.has(t) && t.length > 1)));
    if (!content.length) return false;
    let hits = 0;
    content.forEach(t => {
      if (corpusObj.stems.has(t) || corpusObj.stems.has(_spLightStem(t))) hits++;
    });
    return (hits / content.length) >= 0.75 && hits >= Math.min(2, content.length);
  }

  function resolveSpeakingPronunciationTipsForQuestion(card, qIdx) {
    const ctx = _getSpeakingQuestionContext(card, qIdx);
    const allTips = (card && Array.isArray(card.pronunciationTips))
      ? card.pronunciationTips.filter(t => typeof t === 'string' && t.trim())
      : [];
    if (!ctx.isMultiQ || !allTips.length) {
      return { matched: allTips, otherQTips: [], isMultiQ: ctx.isMultiQ, qIdx: ctx.qIdx, qLabel: ctx.qLabel };
    }
    let corpora = null;
    const matched = [];
    const otherQTips = [];
    allTips.forEach(pt => {
      const idxs = extractSpeakingItemQuestionIndices(pt, ctx.questions.length);
      if (idxs !== null) {
        if (idxs.includes(ctx.qIdx)) matched.push(pt);
        else if (idxs.length) otherQTips.push({ tip: pt, qIdx: idxs[0], qLabel: `Q${idxs[0] + 1}` });
        return;
      }
      // Untracked/legacy tip: inspect cited English spans inside `...`
      const specificSpans = [];
      const btRe = /`([^`]+)`/g;
      let m;
      while ((m = btRe.exec(pt)) !== null) {
        const inner = m[1].trim();
        if (!inner || (inner.startsWith('/') && inner.endsWith('/'))) continue;
        // Split slash-listed alternatives like `However / Still / That said` unless it is a sentence chunk with ellipsis
        const parts = (inner.includes(' / ') && !inner.includes(','))
          ? inner.split(/\s*\/\s*/)
          : [inner];
        parts.forEach(part => {
          const seg = part.trim();
          if (!seg || _isGeneralSpeakingTipSpan(seg)) return;
          specificSpans.push(seg);
        });
      }
      if (!specificSpans.length) {
        matched.push(pt);
        return;
      }
      if (!corpora) corpora = buildSpeakingQuestionCorpora(card);
      const hitQs = [];
      for (let k = 0; k < corpora.length; k++) {
        const c = corpora[k];
        if (specificSpans.some(sp => _matchTipSpanInCorpus(sp, c))) hitQs.push(k);
      }
      if (!hitQs.length || hitQs.includes(ctx.qIdx) || hitQs.length === corpora.length) {
        matched.push(pt);
      } else {
        otherQTips.push({ tip: pt, qIdx: hitQs[0], qLabel: `Q${hitQs[0] + 1}` });
      }
    });
    return { matched, otherQTips, isMultiQ: true, qIdx: ctx.qIdx, qLabel: ctx.qLabel };
  }

  function getSpeakingShadowOptions(card, qIdx) {
    const out = [], qi = Number(qIdx) || 0;
    const ss = card && Array.isArray(card.shadowScripts) ? card.shadowScripts : [];
    const hit = ss.find(s => Number(s && s.qIdx) === qi) || (detectSpeakingPart(card) === 'P2' ? ss[0] : null);
    if (hit && Array.isArray(hit.stances)) {
      hit.stances.forEach(s => {
        if (s && s.text) out.push({ label: s.label || '立场 A', band: s.band || '7.0–7.5', text: s.text, marked: s.marked || s.text, cn: s.cn || '', cloze: Array.isArray(s.cloze) ? s.cloze : [] });
      });
    }
    const verRes = resolveSpeakingVersionsForQuestion(card, qi);
    verRes.matched.forEach(v => {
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

  const SH_PREFIX_ABBREV_RE = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|approx|fig|no|vol|e\.g|i\.e)\./gi;
  const SH_ENDABLE_ABBREV_RE = /\b(?:[aA]\.[mM]|[pP]\.[mM]|[eE][tT][cC]|U\.S\.A|U\.S|U\.K|E\.U|B\.C|A\.D)\.(?=(?:\s*\/\s+[\s\S])|\s+(?:I\b|The\b|They\b|We\b|He\b|She\b|It\b|This\b|That\b|These\b|Those\b|There\b|Here\b|However\b|Actually\b|Honestly\b|Also\b|Then\b|So\b|But\b|And\b|For\b|In\b|On\b|At\b|After\b|Before\b|Because\b|Although\b|My\b|Our\b|Your\b|Their\b|Overall\b|Personally\b|Besides\b|Plus\b|Moreover\b|What\b|Why\b|How\b|When\b|Where\b)|$)/g;
  const SH_ALL_ENDABLE_ABBREV_RE = /\b(?:a\.m|p\.m|etc|U\.S\.A|U\.S|U\.K|E\.U|B\.C|A\.D)\./gi;

  function splitSpeakingShadowSentences(rawText) {
    const raw = String(rawText || '').trim();
    if (!raw) return [];
    const DOT_PH = '\uE000';
    const ELL_PH = '\uE001';
    const paragraphs = raw.split(/\r?\n+/).map(p => p.trim()).filter(Boolean);
    const out = [];
    paragraphs.forEach(para => {
      let safe = para.replace(/\.{3}/g, ELL_PH);
      safe = safe.replace(/(\d)\.(\d)/g, `$1${DOT_PH}$2`);
      safe = safe.replace(SH_PREFIX_ABBREV_RE, m => m.replace(/\./g, DOT_PH));
      // For sentence-endable abbreviations (a.m., p.m., etc., U.K., U.S.):
      // protect internal dots always, and protect final dot unless it clearly ends a sentence!
      safe = safe.replace(SH_ENDABLE_ABBREV_RE, m => m.slice(0, -1).replace(/\./g, DOT_PH) + '.');
      safe = safe.replace(SH_ALL_ENDABLE_ABBREV_RE, m => m.replace(/\./g, DOT_PH));
      // Match each sentence ending in . ! ? (with optional closing quotes/brackets/markdown & trailing breath slash /)
      const re = /[^.!?]+(?:[.!?]+(?:["'”’)\]_*]+)?(?:\s*\/)?)?/g;
      const pieces = safe.match(re) || [safe];
      pieces.forEach(piece => {
        const restored = piece
          .replace(new RegExp(DOT_PH, 'g'), '.')
          .replace(new RegExp(ELL_PH, 'g'), '...')
          .trim();
        if (!restored) return;
        // If a stray leading "/" got separated from previous sentence, merge cleanly onto previous sentence
        if (/^\/+$/.test(restored) && out.length) {
          out[out.length - 1] = `${out[out.length - 1]} ${restored}`;
          return;
        }
        out.push(restored);
      });
    });
    return out;
  }

  function cleanSpeakingShadowSentenceForTts(rawSent) {
    return String(rawSent || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/==([^=]+)==/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\s*\/\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function renderSpeakingShadowSentenceInnerHtml(sentRaw, opts) {
    const o = opts || {};
    const str = String(sentRaw || '');
    if (o.isCloze) {
      const clWords = Array.isArray(o.clWords) ? o.clWords : [];
      const used = o.usedSet instanceof Set ? o.usedSet : new Set();
      const peekSet = o.peekSet instanceof Set ? o.peekSet : new Set();
      const counter = o.slotCounter || { value: 0 };
      return escapeHtml(str)
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/\s*\/\s*/g, '\u0001')
        .replace(/\b([a-zA-Z]{3,})\b/g, m => {
          const lw = m.toLowerCase();
          if (clWords.includes(lw) && !used.has(lw)) {
            used.add(lw);
            const si = counter.value++;
            return peekSet.has(si)
              ? `<button type="button" class="sp-cloze-blank is-open" data-sh-peek="${si}" data-sh-w="${escapeHtml(m)}">${escapeHtml(m)}</button>`
              : `<button type="button" class="sp-cloze-blank" data-sh-peek="${si}" data-sh-w="${escapeHtml(m)}">${'_'.repeat(Math.min(8, Math.max(4, m.length)))}</button>`;
          }
          return m;
        })
        .replace(/\u0001/g, ' <span class="sp-slash">/</span> ');
    }
    if (o.phoneticsOn && typeof renderConnectedSpeechHtml === 'function') {
      const csOpts = { preserveShadowMarkup: true, compact: false, showWeakIpa: false };
      if (o.phoneticsMode) csOpts.mode = o.phoneticsMode;
      if (/\*\*[^*]+\*\*|__[^_]+__/.test(str)) {
        return str.split(/(\*\*[^*]+\*\*|__[^_]+__)/g).map(seg => {
          if (!seg) return '';
          if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return `<strong>${renderConnectedSpeechHtml(seg.slice(2, -2), csOpts)}</strong>`;
          }
          if (seg.startsWith('__') && seg.endsWith('__') && seg.length > 4) {
            return `<u class="sp-stress">${renderConnectedSpeechHtml(seg.slice(2, -2), csOpts)}</u>`;
          }
          return renderConnectedSpeechHtml(seg, csOpts);
        }).join('');
      }
      return renderConnectedSpeechHtml(str, csOpts);
    }
    return escapeHtml(str)
      .replace(/\s*\/\s*/g, '\u0001')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<u class="sp-stress">$1</u>')
      .replace(/\*([^*]+)\*/g, '<u class="sp-stress">$1</u>')
      .replace(/\u0001/g, ' <span class="sp-slash">/</span> ');
  }

  function renderClickableModelSentencesHtml(rawText, opts) {
    const o = opts || {};
    const paragraphs = String(rawText || '').trim().split(/\r?\n+/).map(p => p.trim()).filter(Boolean);
    if (!paragraphs.length) return '';
    let sentCursor = 0;
    const extraCls = o.extraClass ? ` ${o.extraClass}` : '';
    const renderPara = para => {
      const sents = splitSpeakingShadowSentences(para);
      return sents.map(sentRaw => {
        const idx = sentCursor++;
        const cleanSent = cleanSpeakingShadowSentenceForTts(sentRaw);
        const innerHtml = renderSpeakingShadowSentenceInnerHtml(sentRaw, { phoneticsOn: false, isCloze: false });
        return `<span class="sp-shadow-sent is-model-sent${extraCls}" data-shadow-sent-idx="${idx}" data-shadow-sent-text="${escapeHtml(cleanSent)}" data-speak-sent="${escapeHtml(cleanSent)}" role="button" tabindex="0" title="点击单句朗读（再次点击停止）"><span class="sp-sent-ico" aria-hidden="true">🔊</span><span class="sp-sent-body">${innerHtml}</span></span>`;
      }).join(' ');
    };
    if (paragraphs.length === 1) return renderPara(paragraphs[0]);
    return paragraphs.map(p => `<div class="sp-model-para">${renderPara(p)}</div>`).join('');
  }

  function stopSpeakingShadowPlayback(spOpt, opts) {
    const sp = spOpt || (typeof trainerState !== 'undefined' && trainerState && trainerState.speaking) || null;
    const o = opts || {};
    if (sp) {
      sp._shadowPlaySeq = (sp._shadowPlaySeq || 0) + 1;
      if (sp._shadowLoopTimer) {
        clearTimeout(sp._shadowLoopTimer);
        sp._shadowLoopTimer = null;
      }
      sp._shadowPlayingIdx = -1;
      sp._shadowPlayingEl = null;
      sp._shadowRepeatPause = false;
    }
    if (typeof document !== 'undefined') {
      document.querySelectorAll('.sp-shadow-sent.is-playing, .sp-shadow-sent.is-repeat-pause').forEach(el => {
        el.classList.remove('is-playing', 'is-repeat-pause');
        const badge = el.querySelector('.sp-sent-repeat-badge');
        if (badge) badge.remove();
      });
    }
    if (o.stopAudio !== false) {
      if (typeof spEchoEngine !== 'undefined' && spEchoEngine && typeof spEchoEngine.cancelEcho === 'function') {
        spEchoEngine.cancelEcho({ keepAllAudio: true });
      }
      if (typeof stopAllAudio === 'function') {
        stopAllAudio();
      }
    }
  }

  function renderSpeakingShadowCardHtml(card, sp) {
    const opts = getSpeakingShadowOptions(card, sp.qIdx);
    if (!opts.length) return '';
    const idx = Math.min(opts.length - 1, Math.max(0, Number(sp.shadowStanceIdx) || 0));
    const cur = opts[idx];
    const isCloze = Boolean(sp.shadowCloze);
    const phMode = typeof getSpeakingPhoneticsMode === 'function'
      ? getSpeakingPhoneticsMode(sp)
      : ((typeof getSpeakingPhoneticsEnabled === 'function'
        ? getSpeakingPhoneticsEnabled(sp, 'shadowPhonetics')
        : (sp.shadowPhonetics !== false)) ? 'full' : 'clean');
    const shadowPhOn = phMode !== 'clean';
    const canSpeak = Boolean(supportsTTS || typeof speakText === 'function');
    const shadowRate = Number(sp.shadowRate) === 0.85 ? 0.85 : 1.0;
    const loopOn = Boolean(sp.shadowLoopSent);
    const peekSet = (sp.shadowPeeked instanceof Set) ? sp.shadowPeeked : new Set();
    const tabs = opts.map((o, oi) => `<button type="button" class="mode-pill ${oi === idx ? 'active' : ''}" data-sh-stance="${oi}">${escapeHtml(o.label)}</button>`).join('');
    const normMarked = normalizeShadowStressCase(cur.marked || cur.text);
    const sentences = splitSpeakingShadowSentences(normMarked);
    const clWords = isCloze
      ? ((cur.cloze && cur.cloze.length)
        ? cur.cloze.map(w => w.toLowerCase())
        : (cur.text.match(/[a-zA-Z]{5,}/g) || []).filter((w, wi) => wi % 3 === 0).slice(0, 6).map(w => w.toLowerCase()))
      : [];
    const usedSet = new Set();
    const slotCounter = { value: 0 };
    const bodyHtml = sentences.map((sentRaw, si) => {
      const cleanSent = cleanSpeakingShadowSentenceForTts(sentRaw);
      const innerHtml = renderSpeakingShadowSentenceInnerHtml(sentRaw, {
        isCloze,
        phoneticsOn: shadowPhOn,
        phoneticsMode: phMode,
        clWords,
        usedSet,
        peekSet,
        slotCounter
      });
      const echoBtnHtml = !isCloze
        ? `<button type="button" class="sp-sent-echo-btn" data-sp-sent-echo="${si}" data-sp-sent-text="${escapeHtml(cleanSent)}" title="3–6 秒单句秒录并 A/B 对比原声">🎙️ 秒录</button>`
        : '';
      return `<span class="sp-shadow-sent" data-shadow-sent-idx="${si}" data-shadow-sent-text="${escapeHtml(cleanSent)}" data-speak-sent="${escapeHtml(cleanSent)}" role="button" tabindex="0" title="点击单句朗读跟读（再次点击停止）"><span class="sp-sent-ico" aria-hidden="true">🔊</span><span class="sp-sent-body">${innerHtml}</span>${echoBtnHtml}</span>`;
    }).join(' ');
    const shadowIpaHtml = (!isCloze && shadowPhOn && typeof renderSpeakingIpaChipsHtml === 'function')
      ? renderSpeakingIpaChipsHtml(cur.text || normMarked, { variant: 'glossary', maxCount: phMode === 'focus' ? 4 : 8 })
      : '';
    const shadowLegendHtml = (!isCloze && shadowPhOn && typeof renderSpeakingPhoneticLegendHtml === 'function')
      ? renderSpeakingPhoneticLegendHtml({ compact: true, includePause: true })
      : '';
    const phoneticsToggleHtml = !isCloze
      ? (typeof renderSpeakingPhoneticsModeBarHtml === 'function'
        ? renderSpeakingPhoneticsModeBarHtml(phMode, { id: 'btn-sh-phonetics', compact: true })
        : `<button type="button" class="btn btn-sm${shadowPhOn ? ' btn-accent-soft' : ''}" id="btn-sh-phonetics" title="开关连读/弱读/浊化/失爆语流标注">🎵 语流标注: ${shadowPhOn ? '开' : '关'}</button>`)
      : '';
    return `<div class="cue-card-box sp-shadow-card" id="sp-shadow-card"><div class="sp-between sp-shadow-head" style="margin-bottom:6px;"><div class="sp-row">${tabs}</div><div class="sp-row">${canSpeak ? `<button type="button" class="btn btn-sm${shadowRate === 0.85 ? ' btn-primary' : ''}" id="btn-sh-tts-slow" title="0.85x 慢速逐句领读（实时高亮当前句）">🔊 0.85x</button><button type="button" class="btn btn-sm${shadowRate !== 0.85 ? ' btn-primary' : ''}" id="btn-sh-tts-norm" title="1.0x 原速逐句领读（实时高亮当前句）">🔊 原速跟读</button><button type="button" class="btn btn-sm${loopOn ? ' btn-accent-soft is-loop-on' : ''}" id="btn-sp-shadow-loop" aria-pressed="${loopOn ? 'true' : 'false'}" title="开启后，点击任意句子播完自动停顿 1.8 秒供跟读并循环重播">🔁 单句循环${loopOn ? ': 开' : ''}</button>` : ''}${phoneticsToggleHtml}<button type="button" class="btn btn-sm" id="btn-sh-cloze">${isCloze ? '👁 完整' : '🙈 挖空'}</button></div></div><div class="sp-shadow-text">${bodyHtml}</div><div class="sp-sent-echo-host" id="sp-sent-echo-host"></div>${shadowIpaHtml ? `<div class="sp-shadow-ipa-wrap">${shadowIpaHtml}</div>` : ''}${cur.cn ? `<div class="sp-shadow-cn">${escapeHtml(cur.cn)}</div>` : ''}${shadowLegendHtml}<div class="sp-faint" style="margin-top:4px;">💡 点击任意句子单句跟读 · 点句尾 🎙️ 秒录可 A/B 对听原声与自录 · <code>/</code> 为自然换气停顿 · 下划线为重读词</div></div>`;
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
          const clearIso = typeof getNowIso === 'function' ? getNowIso() : new Date().toISOString();
          if (la.clearedSlots && typeof la.clearedSlots === 'object' && !Array.isArray(la.clearedSlots)) {
            const nextClearedMap = { ...la.clearedSlots, [qTag]: clearIso };
            if (slotKey !== qTag) nextClearedMap[slotKey] = clearIso;
            la.clearedSlots = nextClearedMap;
          } else {
            const prevCleared = Array.isArray(la.clearedSlots) ? la.clearedSlots : [];
            la.clearedSlots = Array.from(new Set([...prevCleared, qTag, ...(slotKey !== qTag ? [slotKey] : [])]));
          }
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
      const showPh = typeof getSpeakingPhoneticsEnabled === 'function' ? getSpeakingPhoneticsEnabled(sp, 'showPhonetics') : (sp.showPhonetics !== false);
      chips.forEach(chip => {
        const w = chip && chip.dataset ? chip.dataset.usePhrase : '';
        if (w && toRemove.includes(w)) {
          chip.classList.remove('is-used');
          const enEl = chip.querySelector('.phrase-chip-en');
          if (enEl) {
            if (showPh && typeof updateSpeakingPhraseChipEnEl === 'function') updateSpeakingPhraseChipEnEl(enEl, w, false, true);
            else enEl.textContent = '○ ' + w;
          }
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

    // 1. Stop any running timer, shadow loop & telemetry (including previous Web Speech API session)
    stopSpeakingShadowPlayback(sp, { stopAudio: false });
    if (typeof sp._cancelAsrRestart === 'function') sp._cancelAsrRestart();
    sp._cancelAsrRestart = null;
    sp._flushSpeakingAsr = null;
    if (typeof stopSpeakingTelemetry === 'function') stopSpeakingTelemetry(sp);
    sp.asrStatus = 'idle';
    sp.asrErrorCode = '';
    if (sp.asrStatusBySlot) delete sp.asrStatusBySlot[slotKey];
    if (sp.asrErrorCodeBySlot) delete sp.asrErrorCodeBySlot[slotKey];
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
    if (sp.envelopeBySlot) delete sp.envelopeBySlot[slotKey];
    if (sp.uploadedLanBySlot) delete sp.uploadedLanBySlot[slotKey];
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

  function renderSpeakingStudySectionHtml(card, tab, refHintHtml, opts) {
    const o = opts || {};
    let resolvedQIdx = 0;
    if (typeof o.qIdx === 'number' && !isNaN(o.qIdx)) {
      resolvedQIdx = Math.max(0, Math.floor(o.qIdx));
    } else if (o.slotKey) {
      const sm = String(o.slotKey).match(/#Q(\d+)$/i);
      if (sm) resolvedQIdx = Math.max(0, Number(sm[1]) - 1);
    }
    const verRes = resolveSpeakingVersionsForQuestion(card, resolvedQIdx);
    const idiomRes = resolveSpeakingIdiomsForQuestion(card, resolvedQIdx);
    const prTipsRes = resolveSpeakingPronunciationTipsForQuestion(card, resolvedQIdx);
    const activeQLabel = o.qLabel || verRes.qLabel || '';

    const canSpeak = Boolean(supportsTTS || typeof speakText === 'function');
    const renderIdiomRow = (id, qTag) => `<div class="sp-idiom-row" data-idiom-speak="${escapeHtml(id.phrase)}"><div>${qTag ? `<span class="sp-idiom-qtag">${escapeHtml(qTag)}</span>` : ''}<strong>${escapeHtml(id.phrase)}</strong>${canSpeak ? `<button type="button" class="btn btn-sm sp-idiom-tts" data-speak="${escapeHtml(id.phrase)}">🔊</button>` : ''}</div><span>${escapeHtml(id.meaning)}</span></div>`;

    let verHtml = '';
    if (verRes.matched.length) {
      verHtml = `<div class="speaking-box" style="margin:0;">${verRes.matched.map(v => `<div class="ver-entry"><div class="sp-between">${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : '<span></span>'}${canSpeak ? `<button type="button" class="btn btn-sm" data-speak-text="${escapeHtml(v.text)}">🔊 整段试听</button>` : ''}</div><div class="en-hero sp-model-sents" style="font-size:13.8px;">${renderClickableModelSentencesHtml(v.text)}</div>${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}</div>`).join('')}</div>`;
    } else if (verRes.isMultiQ && verRes.otherQVersions.length) {
      const seenSib = new Set();
      const sibChips = verRes.otherQVersions.filter(x => {
        if (seenSib.has(x.qIdx)) return false;
        seenSib.add(x.qIdx);
        return true;
      }).map(x => `<button type="button" class="sp-fb-sib-chip" data-sp-jump-q="${x.qIdx}" data-sp-jump-tab="models" title="切到 ${escapeHtml(x.qLabel)} 查看范答">查看 ${escapeHtml(x.qLabel)}</button>`).join('');
      verHtml = `<div class="sp-fb-empty-state"><div class="sp-fb-empty-title">${escapeHtml(activeQLabel)} 暂无内置 Band 8.0+ 范答</div><div class="sp-faint">可先跟读左侧 ${escapeHtml(activeQLabel)} 范文，或点「📤 导出本问」由 Antigravity 生成 ${escapeHtml(activeQLabel)} 专属 Band 8.0+ 升格版。</div>${sibChips ? `<div class="sp-fb-empty-siblings"><span>同话题其他问已有范答：</span>${sibChips}</div>` : ''}</div>`;
    }

    let idHtml = '';
    const otherIdiomsDrawerHtml = (idiomRes.isMultiQ && idiomRes.otherQIdioms.length && (!idiomRes.hasExplicitQ || !idiomRes.matched.length))
      ? `<details class="sp-study-other-details"><summary class="sp-study-other-summary"><span>📦 同话题其他问表达 (${idiomRes.otherQIdioms.length})</span><span class="sp-study-caret">点击展开迁移复用</span></summary><div class="sp-idiom-list" style="margin-top:6px;">${idiomRes.otherQIdioms.map(x => renderIdiomRow(x.idiom, x.qLabel)).join('')}</div></details>`
      : '';
    if (idiomRes.matched.length) {
      idHtml = `<div class="sp-idiom-list">${idiomRes.matched.map(id => renderIdiomRow(id, '')).join('')}</div>${otherIdiomsDrawerHtml}`;
    } else if (idiomRes.isMultiQ && idiomRes.otherQIdioms.length) {
      idHtml = `<div class="sp-study-q-hint">${escapeHtml(activeQLabel)} 暂无单独匹配的内置地道表达，可切至「Band 8.0+ 范答」查看本问亮点词，或展开下方同话题词块迁移复用。</div>${otherIdiomsDrawerHtml}`;
    }

    const prTipsListHtml = prTipsRes.matched.length
      ? `<div class="sp-ph-sec"><div class="sp-ph-sec-title">🎯 ${activeQLabel ? `${escapeHtml(activeQLabel)} ` : ''}发音与语调要点</div><ul class="cue-list">${prTipsRes.matched.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul></div>`
      : '';
    const prGuideHtml = typeof renderSpeakingPronunciationGuideHtml === 'function'
      ? renderSpeakingPronunciationGuideHtml(card, {
          qIdx: resolvedQIdx,
          shadowStanceIdx: o.shadowStanceIdx,
          isMultiQ: verRes.isMultiQ,
          qLabel: activeQLabel
        })
      : '';
    const prHtml = [prGuideHtml, prTipsListHtml].filter(Boolean).join('');
    if (tab === 'all') {
      return [
        verHtml,
        idHtml ? `<div class="cue-card-box" style="background:var(--canvas);"><div class="mini-label">💎 ${activeQLabel ? `${escapeHtml(activeQLabel)} ` : '本题'}地道表达</div>${idHtml}</div>` : '',
        prHtml ? `<div class="cue-card-box" style="background:var(--canvas);"><div class="mini-label">🎵 ${activeQLabel ? `${escapeHtml(activeQLabel)} ` : ''}发音与连读要点</div>${prHtml}</div>` : ''
      ].filter(Boolean).join('');
    }
    if (tab === 'models') return verHtml || `<div class="sp-faint">本题暂无内置范答，可点「${verRes.isMultiQ ? '📤 导出本问' : '📤 导出评审包'}」由 Antigravity 生成 Band 8.0+ 升格版。</div>`;
    if (tab === 'idioms') return idHtml || '<div class="sp-faint">本题暂无专属表达，可切换左侧至 SRS 词库。</div>';
    if (tab === 'pr') return prHtml || '<div class="sp-faint">注意自然缩略（I\'m / I\'d）与关键词重音。</div>';

    // Feedback tab: per-slot vs whole-topic isolation
    const res = o.fbResolution || null;
    if (res) {
      const slotKey = String(o.slotKey || card.id || '');
      const qMatch = slotKey.match(/#(Q\d+)$/i);
      const qLabel = o.qLabel || (qMatch ? qMatch[1].toUpperCase() : '');
      const qCount = Math.max(2, Number(o.questionCount) || parseSpeakingQuestions(card).length || 3);
      const isMultiQ = Boolean(qLabel && qCount > 1);
      const allSlotKey = typeof getSpeakingTopicAllSlotKey === 'function' ? getSpeakingTopicAllSlotKey(card.id) : `${card.id}#ALL`;

      const scopeTabsHtml = res.hasBoth ? `
        <div class="sp-fb-scope-tabs" role="tablist" aria-label="考官评语范围切换">
          <button type="button" class="mode-pill${res.activeScope === 'single' ? ' active' : ''}" data-sp-fb-scope="single">🎯 本问单评 (${escapeHtml(qLabel || '单问')})</button>
          <button type="button" class="mode-pill${res.activeScope === 'topic' ? ' active' : ''}" data-sp-fb-scope="topic">📦 整话题总评 (Q1–Q${qCount})</button>
        </div>
      ` : '';

      if (res.active) {
        const cardHtml = renderExaminerFeedbackCard(card.id, o.data, false, 'speaking', card, {
          fbOverride: res.active,
          slotKey,
          activeScope: res.activeScope,
          hasBoth: res.hasBoth,
          otherGradedSlots: res.otherGradedSlots,
          qLabel,
          questionCount: qCount
        });
        const extraSingleCta = (isMultiQ && res.activeScope === 'topic' && !res.singleFb)
          ? `<div class="sp-fb-extra-cta"><span class="sp-faint">当前展示整话题综合评语；如需单独针对 ${escapeHtml(qLabel)} 细评：</span><button type="button" class="btn btn-sm" data-open-sf-modal="${escapeHtml(card.id)}" data-sf-slot="${escapeHtml(slotKey)}" data-sf-scope="single" data-sf-qlabel="${escapeHtml(qLabel)}">📥 导入 ${escapeHtml(qLabel)} 单评</button></div>`
          : '';
        return `${scopeTabsHtml}${cardHtml}${extraSingleCta}`;
      }

      if (isMultiQ) {
        const siblingChipsHtml = (res.otherGradedSlots && res.otherGradedSlots.length)
          ? `<div class="sp-fb-empty-siblings"><span>已有单评：</span>${res.otherGradedSlots.map(sk => {
              const sm = String(sk || '').match(/#Q(\d+)$/i);
              const sTag = sm ? `Q${sm[1]}` : sk;
              const sIdx = sm ? Math.max(0, Number(sm[1]) - 1) : -1;
              return sIdx >= 0
                ? `<button type="button" class="sp-fb-sib-chip" data-sp-jump-slot="${sIdx}" title="切到 ${escapeHtml(sTag)} 查看其单问评语">${escapeHtml(sTag)}</button>`
                : `<span class="sp-fb-sib-chip">${escapeHtml(sTag)}</span>`;
            }).join('')}</div>`
          : '';
        return `
          <div class="sp-fb-empty-state">
            <div class="sp-fb-empty-title">${escapeHtml(qLabel)} 暂无考官评语（单问评语已按题位独立隔离）</div>
            <div class="sp-faint">录完本问后点「📤 导出本问」或「📦 整话题打包」发给 Antigravity，再点下方导入即可。</div>
            <div class="sp-fb-empty-actions">
              <button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(card.id)}" data-sf-slot="${escapeHtml(slotKey)}" data-sf-scope="single" data-sf-qlabel="${escapeHtml(qLabel)}">📥 导入 ${escapeHtml(qLabel)} 评语</button>
              <button type="button" class="btn btn-sm" data-open-sf-modal="${escapeHtml(card.id)}" data-sf-slot="${escapeHtml(allSlotKey)}" data-sf-scope="topic">📦 导入整话题总评</button>
            </div>
            ${siblingChipsHtml}
          </div>
        `;
      }
      return `
        <div class="sp-fb-empty-state">
          <div class="sp-fb-empty-title">本题暂无考官评语</div>
          <div class="sp-faint">录完后点「📤 导出评审包」一键复制指令并下载 <code>.wav</code> 发给 Antigravity，批改后点击下方导入即可常驻显示。</div>
          <div class="sp-fb-empty-actions">
            <button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(card.id)}" data-sf-slot="${escapeHtml(slotKey)}" data-sf-scope="single">📥 导入评语</button>
          </div>
        </div>
      `;
    }

    return refHintHtml || `<div class="sp-faint">暂无考官评语。录完点击「${verRes.isMultiQ ? '📤 导出本问' : '📤 导出评审包'}」发给 Antigravity，批改后点击「📥 导入评语」即可常驻显示。</div>`;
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
    sp.asrStatus = 'idle';
    sp.asrErrorCode = '';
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

  function decodeBlobToPcm16kMono(blob) {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!blob || typeof blob.arrayBuffer !== 'function' || !AC) return Promise.resolve(null);
    let ctx = null;
    return blob.arrayBuffer().then(raw => {
      ctx = new AC();
      return ctx.decodeAudioData(raw.slice(0));
    }).then(dec => {
      const sr = 16000;
      const len = Math.max(1, Math.ceil(dec.duration * sr));
      const OAC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
      if (OAC) {
        const off = new OAC(1, len, sr);
        const src = off.createBufferSource();
        src.buffer = dec;
        src.connect(off.destination);
        src.start(0);
        return off.startRendering().then(r => new Float32Array(r.getChannelData(0)));
      }
      const c0 = dec.getChannelData(0);
      const c1 = dec.numberOfChannels > 1 ? dec.getChannelData(1) : null;
      const out = new Float32Array(len);
      const ratio = dec.sampleRate / sr;
      for (let i = 0; i < len; i++) {
        const pos = i * ratio;
        const idx = Math.min(c0.length - 1, pos | 0);
        const nxt = Math.min(c0.length - 1, idx + 1);
        const fr = pos - idx;
        const v0 = c1 ? (c0[idx] + c1[idx]) * 0.5 : c0[idx];
        const v1 = c1 ? (c0[nxt] + c1[nxt]) * 0.5 : c0[nxt];
        out[i] = v0 + (v1 - v0) * fr;
      }
      return out;
    }).catch(() => null)
      .finally(() => { if (ctx) { try { ctx.close(); } catch (e) {} } });
  }

  function convertAudioBlobToWav16k(blob) {
    const fb = { blob, ext: typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(blob && blob.type) : 'webm', sampleRate: 0, converted: false };
    return decodeBlobToPcm16kMono(blob).then(samples => {
      if (!samples || !samples.length) return fb;
      return { blob: encodeAudioBufferToWavBlob(samples, 16000), ext: 'wav', sampleRate: 16000, converted: true };
    });
  }

  function downloadBlobFile(blob, filename) {
    if (!blob || typeof document === 'undefined') return false;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'speaking.wav';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 2500);
    return true;
  }

  async function buildMergedTopicWavBlob(card, questions) {
    const qs = Array.isArray(questions) && questions.length ? questions : parseSpeakingQuestions(card);
    const sp = trainerState.speaking;
    const SR = 16000;
    const SILENCE_SAMPLES = 24000; // 1.5s clean silence between consecutive questions
    const safeId = String((card && card.id) || 'speaking').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = qs.length > 1 ? `${safeId}_Q1-Q${qs.length}.wav` : `${safeId}.wav`;
    const chunks = [];

    for (let qi = 0; qi < qs.length; qi++) {
      const qk = getSpeakingAudioSlotKey(card, qi);
      let blob = (sp && sp.recAudioBlob && sp.recAudioTopicId === qk) ? sp.recAudioBlob : null;
      if (!blob && typeof loadTopicAudio === 'function') {
        try {
          const rec = await loadTopicAudio(qk);
          if (rec && rec.blob) blob = rec.blob;
        } catch (e) {}
      }
      if (!blob) continue;
      const pcm = await decodeBlobToPcm16kMono(blob);
      if (pcm && pcm.length > 0) {
        chunks.push({ qIdx: qi, qTag: `Q${qi + 1}`, question: qs[qi] || '', pcm });
      }
    }

    if (!chunks.length) {
      return { blob: null, filename, timeline: [], totalSec: 0, count: 0, sampleRate: SR };
    }

    let totalSamples = 0;
    chunks.forEach((c, idx) => {
      totalSamples += c.pcm.length;
      if (idx < chunks.length - 1) totalSamples += SILENCE_SAMPLES;
    });
    const merged = new Float32Array(totalSamples);
    const timeline = [];
    let offset = 0;
    chunks.forEach((c, idx) => {
      merged.set(c.pcm, offset);
      const startSec = Math.round(offset / SR);
      const endSec = Math.round((offset + c.pcm.length) / SR);
      const durationSec = Math.max(1, Math.round(c.pcm.length / SR));
      timeline.push({ qTag: c.qTag, question: c.question, startSec, endSec, durationSec });
      offset += c.pcm.length;
      if (idx < chunks.length - 1) offset += SILENCE_SAMPLES;
    });

    return {
      blob: encodeAudioBufferToWavBlob(merged, SR),
      filename,
      timeline,
      totalSec: Math.max(1, Math.round(totalSamples / SR)),
      count: chunks.length,
      sampleRate: SR
    };
  }

  // =========================================================================
  // V26.2 Calibrated Fluency Meter, Dual Rhythm Envelope, Reusable Micro-Echo
  // Engine (`spEchoEngine`) & Direct LAN `.wav` Upload
  // =========================================================================
  const SP_HESITATION_TICKS = 9; // 0.9s pause threshold (at 100ms tick interval)
  const SP_SPEECH_RMS_THRESHOLD = 0.018;
  const _spRefEnvelopeCache = new Map();

  function unlockSpeakingAudioSynchronously() {
    if (typeof unlockSharedAudioContext === 'function') {
      try { unlockSharedAudioContext(); } catch (e) {}
    } else if (typeof getSharedAudioContext === 'function') {
      try {
        const sctx = getSharedAudioContext();
        if (sctx && sctx.state === 'suspended' && typeof sctx.resume === 'function') {
          sctx.resume().catch(() => {});
        }
      } catch (e) {}
    }
    if (typeof unlockPersistentAudio === 'function') {
      try { unlockPersistentAudio(); } catch (e) {}
    }
  }

  function acquireMeterAudioContext() {
    if (typeof getSharedAudioContext === 'function') {
      try {
        const shared = getSharedAudioContext();
        if (shared && typeof shared.createMediaStreamSource === 'function' && typeof shared.createAnalyser === 'function') {
          if (shared.state === 'suspended' && typeof shared.resume === 'function') {
            try { shared.resume().catch(() => {}); } catch (e) {}
          }
          return { ctx: shared, isShared: true };
        }
      } catch (e) {}
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return { ctx: null, isShared: false };
    try {
      const ctx = new AC();
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try { ctx.resume().catch(() => {}); } catch (e) {}
      }
      return { ctx, isShared: false };
    } catch (e) {
      return { ctx: null, isShared: false };
    }
  }

  function classifySpeakingFluency(acoustic, opts) {
    if (!acoustic || acoustic.speechPct === null || acoustic.speechPct === undefined) return null;
    const o = (opts && typeof opts === 'object') ? opts : {};
    const speechPct = Math.max(0, Math.min(100, Math.round(Number(acoustic.speechPct) || 0)));
    const maxSilenceSec = Math.max(0, Math.round((Number(acoustic.maxSilenceSec) || 0) * 10) / 10);
    const hesitationPauses = Math.max(0, Math.round(Number(acoustic.hesitationPauses) || 0));
    const activeSpeechSec = Math.max(0, Math.round((Number(acoustic.activeSpeechSec != null ? acoustic.activeSpeechSec : acoustic.durationSec) || 0) * 10) / 10);
    const isShortPhrase = Boolean(o.shortPhrase || acoustic.isShortPhrase);

    if (speechPct === 0 || acoustic.hasSpeech === false) {
      return {
        level: 'bad',
        checkStatus: 'warn',
        badge: '无有效人声',
        label: '未检测到有效人声 (0%)',
        detail: '请检查麦克风输入或提高音量重录',
        speechPct: 0,
        maxSilenceSec,
        hesitationPauses,
        activeSpeechSec: 0,
        shortPhrase: isShortPhrase
      };
    }

    // Short-phrase evaluation (1–4 words / <3s active chunk): judge internal cohesion, not monologue talk-ratio
    if (isShortPhrase) {
      if (hesitationPauses >= 1 || maxSilenceSec > 0.7) {
        return {
          level: 'warn',
          checkStatus: 'warn',
          badge: '短语内停顿',
          label: `短语内停顿 ${maxSilenceSec}s，试着一口气连读`,
          detail: `有效发声 ${activeSpeechSec}s · 句内停顿 ${maxSilenceSec}s`,
          speechPct,
          maxSilenceSec,
          hesitationPauses,
          activeSpeechSec,
          shortPhrase: true
        };
      }
      return {
        level: 'good',
        checkStatus: 'good',
        badge: '收音连贯',
        label: `收音连贯 · 有效发声 ${activeSpeechSec}s`,
        detail: '一口气连贯输出，建议点 A/B 对听核对重音与尾音',
        speechPct,
        maxSilenceSec,
        hesitationPauses,
        activeSpeechSec,
        shortPhrase: true
      };
    }

    if (speechPct < 55 || maxSilenceSec > 1.8 || hesitationPauses >= 3) {
      return {
        level: 'bad',
        checkStatus: 'warn',
        badge: '卡顿偏多',
        label: `卡顿偏多 · 有效发声 ${speechPct}%，最长静音 ${maxSilenceSec}s，建议先逐句跟读消停顿`,
        detail: `>0.9s 停顿 ${hesitationPauses} 次（目标有效发声 ≥68%、最长静音 ≤1.2s）`,
        speechPct,
        maxSilenceSec,
        hesitationPauses,
        activeSpeechSec,
        shortPhrase: false
      };
    }
    if (speechPct < 68 || maxSilenceSec > 1.2 || hesitationPauses >= 2) {
      return {
        level: 'warn',
        checkStatus: 'warn',
        badge: '略显迟疑',
        label: `略显迟疑 · 有效发声 ${speechPct}%（目标 ≥68%），最长静音 ${maxSilenceSec}s（目标 ≤1.2s）`,
        detail: `>0.9s 停顿 ${hesitationPauses} 次，可先跟读节奏压低句内停顿`,
        speechPct,
        maxSilenceSec,
        hesitationPauses,
        activeSpeechSec,
        shortPhrase: false
      };
    }
    return {
      level: 'good',
      checkStatus: 'good',
      badge: '饱满连贯',
      label: `发声饱满连贯 (${speechPct}%)`,
      detail: `>0.9s 停顿 ${hesitationPauses} 次，最长静音 ${maxSilenceSec}s`,
      speechPct,
      maxSilenceSec,
      hesitationPauses,
      activeSpeechSec,
      shortPhrase: false
    };
  }

  function _computeAdaptiveVadThreshold(frameRms, baseThresh) {
    const base = Number(baseThresh) > 0 ? Number(baseThresh) : SP_SPEECH_RMS_THRESHOLD;
    const total = Array.isArray(frameRms) ? frameRms.length : 0;
    if (total < 6) return base;
    let peakRms = 0;
    const sorted = new Array(total);
    for (let i = 0; i < total; i++) {
      const v = Math.max(0, Number(frameRms[i]) || 0);
      sorted[i] = v;
      if (v > peakRms) peakRms = v;
    }
    sorted.sort((a, b) => a - b);
    const floorIdx = Math.min(total - 1, Math.floor(total * 0.15));
    const noiseFloor = sorted[floorIdx];
    // Noisy ambient room (e.g. steady fan/AC hum > 0.015) with clear speech rising above floor
    if (noiseFloor > base * 0.85 && peakRms > noiseFloor * 2.2) {
      return Math.min(peakRms * 0.38, Math.max(base, noiseFloor * 1.85));
    }
    // Quiet room + soft microphone/whisper voice clearly above silence floor
    if (noiseFloor < 0.005 && peakRms >= 0.010 && peakRms < base * 1.4 && peakRms >= noiseFloor * 3.0) {
      return Math.max(0.008, Math.max(noiseFloor * 3.0, peakRms * 0.35));
    }
    return base;
  }

  function _analyzeVadFrameRuns(frameRms, frameSec, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const totalFrames = Array.isArray(frameRms) ? frameRms.length : 0;
    const dt = Number(frameSec) > 0 ? Number(frameSec) : 0.05;
    const baseThresh = Number(o.threshold) > 0 ? Number(o.threshold) : SP_SPEECH_RMS_THRESHOLD;
    const coreThresh = Number(o.threshold) > 0 ? baseThresh : _computeAdaptiveVadThreshold(frameRms, baseThresh);
    const clickGuard = o.clickGuard !== false;
    if (!totalFrames) {
      return {
        hasSpeech: false,
        firstSpeechFrame: 0,
        lastSpeechFrame: -1,
        activeFrames: 0,
        spanFrames: 0,
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        activeSpeechSec: 0
      };
    }

    let peakRms = 0;
    for (let i = 0; i < totalFrames; i++) {
      if (frameRms[i] > peakRms) peakRms = frameRms[i];
    }
    if (peakRms < Math.min(0.010, coreThresh)) {
      return {
        hasSpeech: false,
        firstSpeechFrame: 0,
        lastSpeechFrame: -1,
        activeFrames: 0,
        spanFrames: 0,
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        activeSpeechSec: 0
      };
    }

    // Collect contiguous core-active islands
    const islands = [];
    let i = 0;
    while (i < totalFrames) {
      if (frameRms[i] > coreThresh) {
        const start = i;
        while (i < totalFrames && frameRms[i] > coreThresh) i++;
        islands.push({ start, end: i - 1, len: i - start });
      } else {
        i++;
      }
    }

    const startGuardLimit = Math.ceil(0.25 / dt); // first 250ms
    const endGuardLimit = Math.max(0, totalFrames - Math.ceil(0.25 / dt)); // final 250ms
    const isolationGapFrames = Math.max(2, Math.round(0.25 / dt)); // >=250ms silence gap
    const shortClickMaxFrames = Math.max(1, Math.round(0.10 / dt)); // <=100ms transient
    const minSustainedFrames = Math.max(2, Math.round(0.10 / dt)); // >=100ms sustained voice

    const validIslands = [];
    for (let k = 0; k < islands.length; k++) {
      const isl = islands[k];
      const prevEnd = k > 0 ? islands[k - 1].end : -9999;
      const nextStart = k + 1 < islands.length ? islands[k + 1].start : 999999;
      const gapBefore = isl.start - prevEnd - 1;
      const gapAfter = nextStart - isl.end - 1;
      const isStrongSustained = isl.len >= Math.max(3, Math.round(0.15 / dt));

      if (clickGuard && !isStrongSustained) {
        // Reject start button click transient in first 250ms followed by >=250ms silence (or alone)
        if (isl.start < startGuardLimit && isl.len <= shortClickMaxFrames && (k === islands.length - 1 || gapAfter >= isolationGapFrames)) {
          continue;
        }
        // Reject stop button click transient in final 250ms preceded by >=250ms silence (or alone)
        if (isl.end >= endGuardLimit && isl.len <= shortClickMaxFrames && (k === 0 || gapBefore >= isolationGapFrames)) {
          continue;
        }
        // Reject isolated 1-frame transient spikes surrounded by >=250ms silence
        if (isl.len < minSustainedFrames && gapBefore >= isolationGapFrames && gapAfter >= isolationGapFrames) {
          continue;
        }
      } else if (!clickGuard) {
        // Even on clean reference audio, ignore isolated single-frame clicks < 50ms when surrounded by silence
        if (isl.len < 2 && dt < 0.08 && gapBefore >= isolationGapFrames && gapAfter >= isolationGapFrames) {
          continue;
        }
      }
      validIslands.push(isl);
    }

    if (!validIslands.length) {
      return {
        hasSpeech: false,
        firstSpeechFrame: 0,
        lastSpeechFrame: -1,
        activeFrames: 0,
        spanFrames: 0,
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        activeSpeechSec: 0
      };
    }

    // Soft hysteresis edge expansion (up to 2 frames on outer edges to preserve quiet fricatives /s/, /f/, /t/)
    const edgeThresh = Math.max(0.009, coreThresh * 0.55);
    let firstSpeechFrame = validIslands[0].start;
    let lastSpeechFrame = validIslands[validIslands.length - 1].end;
    for (let step = 0; step < 2 && firstSpeechFrame > 0 && frameRms[firstSpeechFrame - 1] > edgeThresh; step++) {
      firstSpeechFrame--;
    }
    for (let step = 0; step < 2 && lastSpeechFrame + 1 < totalFrames && frameRms[lastSpeechFrame + 1] > edgeThresh; step++) {
      lastSpeechFrame++;
    }

    // Build active mask strictly within [firstSpeechFrame .. lastSpeechFrame]
    const activeMask = new Uint8Array(totalFrames);
    for (let k = 0; k < validIslands.length; k++) {
      for (let f = validIslands[k].start; f <= validIslands[k].end; f++) activeMask[f] = 1;
    }
    for (let f = firstSpeechFrame; f < validIslands[0].start; f++) activeMask[f] = 1;
    for (let f = validIslands[validIslands.length - 1].end + 1; f <= lastSpeechFrame; f++) activeMask[f] = 1;

    // Measure internal fluency metrics strictly inside [firstSpeechFrame .. lastSpeechFrame]
    // Leading pre-speech silence & trailing stop-button silence are NEVER counted as hesitation pauses!
    const hesitationFrames = Math.max(1, Math.round(0.9 / dt));
    let activeFrames = 0;
    let curSilent = 0;
    let maxSilent = 0;
    let pauses = 0;
    for (let f = firstSpeechFrame; f <= lastSpeechFrame; f++) {
      if (activeMask[f] || frameRms[f] > coreThresh) {
        activeFrames++;
        if (curSilent >= hesitationFrames) pauses++;
        curSilent = 0;
      } else {
        curSilent++;
        if (curSilent > maxSilent) maxSilent = curSilent;
      }
    }

    const spanFrames = Math.max(1, lastSpeechFrame - firstSpeechFrame + 1);
    const speechRatio = Math.round((activeFrames / spanFrames) * 1000) / 1000;
    const speechPct = Math.round((activeFrames / spanFrames) * 100);
    const maxSilenceSec = Math.round((maxSilent * dt) * 10) / 10;
    const activeSpeechSec = Math.round((activeFrames * dt) * 10) / 10;
    return {
      hasSpeech: true,
      firstSpeechFrame,
      lastSpeechFrame,
      activeFrames,
      spanFrames,
      speechRatio,
      speechPct,
      maxSilenceSec,
      hesitationPauses: pauses,
      activeSpeechSec
    };
  }

  function trimPcmSilenceBounds(pcmFloat32, sampleRate, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const sr = Math.max(8000, Math.round(Number(sampleRate) || 16000));
    const n = (pcmFloat32 && typeof pcmFloat32.length === 'number') ? pcmFloat32.length : 0;
    const padSec = Number(o.padSec) >= 0 ? Number(o.padSec) : 0.10;
    const frameSec = 0.05; // 50ms frames for crisp VAD bounds & click rejection
    const frameLen = Math.max(1, Math.round(sr * frameSec));
    if (!n) {
      return {
        hasSpeech: false,
        speechStartSample: 0,
        speechEndSample: 0,
        trimStartSample: 0,
        trimEndSample: 0,
        rawDurationSec: 0,
        durationSec: 0,
        trimmedDurationSec: 0,
        activeSpeechSec: 0,
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0
      };
    }

    const frameRms = [];
    for (let off = 0; off < n; off += frameLen) {
      const end = Math.min(n, off + frameLen);
      let sq = 0;
      for (let i = off; i < end; i++) {
        const v = Number(pcmFloat32[i]) || 0;
        sq += v * v;
      }
      frameRms.push(Math.sqrt(sq / Math.max(1, end - off)));
    }

    const vad = _analyzeVadFrameRuns(frameRms, frameSec, {
      threshold: o.threshold,
      clickGuard: o.clickGuard !== false
    });
    const rawDurationSec = Math.round((n / sr) * 10) / 10;
    if (!vad.hasSpeech) {
      return {
        hasSpeech: false,
        speechStartSample: 0,
        speechEndSample: 0,
        trimStartSample: 0,
        trimEndSample: 0,
        rawDurationSec,
        durationSec: 0,
        trimmedDurationSec: 0,
        activeSpeechSec: 0,
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0
      };
    }

    const speechStartSample = Math.max(0, vad.firstSpeechFrame * frameLen);
    const speechEndSample = Math.min(n, (vad.lastSpeechFrame + 1) * frameLen);
    const padSamples = Math.round(sr * padSec);
    const trimStartSample = Math.max(0, speechStartSample - padSamples);
    const trimEndSample = Math.min(n, speechEndSample + padSamples);
    const durationSec = Math.max(0.1, Math.round(((speechEndSample - speechStartSample) / sr) * 10) / 10);
    const trimmedDurationSec = Math.max(0.1, Math.round(((trimEndSample - trimStartSample) / sr) * 10) / 10);

    return {
      hasSpeech: true,
      speechStartSample,
      speechEndSample,
      trimStartSample,
      trimEndSample,
      rawDurationSec,
      durationSec,
      trimmedDurationSec,
      activeSpeechSec: Math.max(0.1, vad.activeSpeechSec),
      speechRatio: vad.speechRatio,
      speechPct: vad.speechPct,
      maxSilenceSec: vad.maxSilenceSec,
      hesitationPauses: vad.hesitationPauses
    };
  }

  function slicePcmWithEdgeFade(pcmFloat32, startSample, endSample, sampleRate) {
    if (!pcmFloat32 || !pcmFloat32.length) return new Float32Array(0);
    const sr = Math.max(8000, Math.round(Number(sampleRate) || 16000));
    const s = Math.max(0, Math.min(pcmFloat32.length, Math.floor(Number(startSample) || 0)));
    const e = Math.max(s, Math.min(pcmFloat32.length, Math.ceil(Number(endSample) || pcmFloat32.length)));
    const len = e - s;
    if (len <= 0) return new Float32Array(0);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) out[i] = Number(pcmFloat32[s + i]) || 0;
    const fadeLen = Math.min(Math.floor(len / 4), Math.round(sr * 0.01)); // 10ms anti-click edge fade
    for (let i = 0; i < fadeLen; i++) {
      const g = i / Math.max(1, fadeLen);
      out[i] *= g;
      out[len - 1 - i] *= g;
    }
    return out;
  }

  function computePcmEnvelopeBars(pcmFloat32, barCount, sampleRate, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const count = Math.max(4, Math.min(64, Math.round(Number(barCount) || 24)));
    const sr = Math.max(8000, Math.round(Number(sampleRate) || 16000));
    const n = (pcmFloat32 && typeof pcmFloat32.length === 'number') ? pcmFloat32.length : 0;
    if (!n) {
      return {
        bars: new Array(count).fill(0),
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        durationSec: 0,
        rawDurationSec: 0,
        trimmedDurationSec: 0,
        activeSpeechSec: 0,
        hasSpeech: false,
        trimStartSample: 0,
        trimEndSample: 0,
        speechStartSample: 0,
        speechEndSample: 0
      };
    }

    const trimSilence = o.trimSilence !== false;
    const bounds = trimPcmSilenceBounds(pcmFloat32, sr, {
      threshold: o.threshold,
      clickGuard: o.clickGuard !== false,
      padSec: Number(o.padSec) >= 0 ? Number(o.padSec) : 0.10
    });

    if (!bounds.hasSpeech) {
      return {
        bars: new Array(count).fill(0),
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        durationSec: 0,
        rawDurationSec: bounds.rawDurationSec,
        trimmedDurationSec: 0,
        activeSpeechSec: 0,
        hasSpeech: false,
        trimStartSample: 0,
        trimEndSample: 0,
        speechStartSample: 0,
        speechEndSample: 0
      };
    }

    // Visual bar range: tight speech span (VAD already expanded outer consonant edges via hysteresis)
    const speechSpanSec = Math.max(0, (bounds.speechEndSample - bounds.speechStartSample) / sr);
    const barPad = Math.round(sr * (speechSpanSec < 1.2 ? 0.005 : 0.02));
    const barStart = trimSilence ? Math.max(0, bounds.speechStartSample - barPad) : 0;
    const barEnd = trimSilence ? Math.min(n, bounds.speechEndSample + barPad) : n;
    const barLen = Math.max(1, barEnd - barStart);

    const rawRms = new Array(count);
    let maxRms = 0;
    for (let b = 0; b < count; b++) {
      const start = barStart + Math.floor((b * barLen) / count);
      const end = Math.max(start + 1, barStart + Math.floor(((b + 1) * barLen) / count));
      let sq = 0;
      for (let i = start; i < end && i < n; i++) {
        const v = Number(pcmFloat32[i]) || 0;
        sq += v * v;
      }
      const rms = Math.sqrt(sq / Math.max(1, Math.min(end, n) - start));
      rawRms[b] = rms;
      if (rms > maxRms) maxRms = rms;
    }

    const bars = new Array(count);
    if (maxRms < 0.005) {
      bars.fill(0);
    } else {
      const peak = Math.max(maxRms, 0.055);
      for (let b = 0; b < count; b++) {
        const r = rawRms[b];
        if (r < 0.008) bars[b] = Math.min(12, Math.round((r / peak) * 100));
        else bars[b] = Math.min(100, Math.max(8, Math.round((r / peak) * 100)));
      }
    }

    return {
      bars,
      speechRatio: bounds.speechRatio,
      speechPct: bounds.speechPct,
      maxSilenceSec: bounds.maxSilenceSec,
      hesitationPauses: bounds.hesitationPauses,
      durationSec: trimSilence ? bounds.durationSec : bounds.rawDurationSec,
      rawDurationSec: bounds.rawDurationSec,
      trimmedDurationSec: bounds.trimmedDurationSec,
      activeSpeechSec: bounds.activeSpeechSec,
      hasSpeech: true,
      trimStartSample: bounds.trimStartSample,
      trimEndSample: bounds.trimEndSample,
      speechStartSample: bounds.speechStartSample,
      speechEndSample: bounds.speechEndSample
    };
  }

  function computeRmsTraceEnvelopeBars(rmsTrace, barCount, tickSec, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const count = Math.max(4, Math.min(64, Math.round(Number(barCount) || 24)));
    const dt = Number(tickSec) > 0 ? Number(tickSec) : 0.1;
    const arr = Array.isArray(rmsTrace) ? rmsTrace.map(v => Number(v) || 0) : [];
    const n = arr.length;
    if (!n) {
      return {
        bars: new Array(count).fill(0),
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        durationSec: 0,
        rawDurationSec: 0,
        activeSpeechSec: 0,
        hasSpeech: false
      };
    }

    const rawDurationSec = Math.round(n * dt * 10) / 10;
    const vad = _analyzeVadFrameRuns(arr, dt, { clickGuard: o.clickGuard !== false });
    if (!vad.hasSpeech) {
      return {
        bars: new Array(count).fill(0),
        speechRatio: 0,
        speechPct: 0,
        maxSilenceSec: 0,
        hesitationPauses: 0,
        durationSec: 0,
        rawDurationSec,
        activeSpeechSec: 0,
        hasSpeech: false
      };
    }

    const trimSilence = o.trimSilence !== false;
    const bStart = trimSilence ? vad.firstSpeechFrame : 0;
    const bEnd = trimSilence ? (vad.lastSpeechFrame + 1) : n;
    const bLen = Math.max(1, bEnd - bStart);

    const raw = new Array(count);
    let maxRms = 0;
    for (let b = 0; b < count; b++) {
      const start = bStart + Math.floor((b * bLen) / count);
      const end = Math.max(start + 1, bStart + Math.floor(((b + 1) * bLen) / count));
      let sq = 0;
      for (let i = start; i < end && i < n; i++) {
        const v = arr[i];
        sq += v * v;
      }
      const r = Math.sqrt(sq / Math.max(1, Math.min(end, n) - start));
      raw[b] = r;
      if (r > maxRms) maxRms = r;
    }
    const bars = new Array(count);
    if (maxRms < 0.005) {
      bars.fill(0);
    } else {
      const peak = Math.max(maxRms, 0.055);
      for (let b = 0; b < count; b++) {
        const r = raw[b];
        if (r < 0.008) bars[b] = Math.min(12, Math.round((r / peak) * 100));
        else bars[b] = Math.min(100, Math.max(8, Math.round((r / peak) * 100)));
      }
    }
    const durationSec = trimSilence ? Math.max(0.1, Math.round((vad.spanFrames * dt) * 10) / 10) : rawDurationSec;
    return {
      bars,
      speechRatio: vad.speechRatio,
      speechPct: vad.speechPct,
      maxSilenceSec: vad.maxSilenceSec,
      hesitationPauses: vad.hesitationPauses,
      durationSec,
      rawDurationSec,
      activeSpeechSec: Math.max(0.1, vad.activeSpeechSec),
      hasSpeech: true
    };
  }

  function renderDualRhythmBarsHtml(userBars, refBars, meta) {
    const m = (meta && typeof meta === 'object') ? meta : {};
    const extractBars = x => Array.isArray(x) ? x : (x && Array.isArray(x.bars) ? x.bars : []);
    const uBars = extractBars(userBars);
    const rBars = extractBars(refBars);
    if (!uBars.length && !rBars.length) return '';

    const uDurRaw = Number(m.userDurationSec || m.userSec || (userBars && !Array.isArray(userBars) && userBars.durationSec) || 0);
    const rDurRaw = Number(m.refDurationSec || m.refSec || (refBars && !Array.isArray(refBars) && refBars.durationSec) || 0);
    const uDur = uDurRaw > 0 ? (Math.round(uDurRaw * 10) / 10) : 0;
    const rDur = rDurRaw > 0 ? (Math.round(rDurRaw * 10) / 10) : 0;
    const refLabel = m.refLabel || '原声节奏';
    const userLabel = m.userLabel || '你的节奏';

    let paceHtml = '';
    if (uDur > 0 && rDur > 0) {
      const ratio = uDur / rDur;
      const isShort = Boolean(m.shortPhrase || rDur < 1.2);
      const isGood = isShort
        ? ((ratio >= 0.65 && ratio <= 1.45) || Math.abs(uDur - rDur) <= 0.35)
        : (ratio >= 0.78 && ratio <= 1.28);
      const tone = isGood ? 'is-good' : 'is-warn';
      const hint = isGood ? '节奏贴合' : (uDur > rDur ? '略慢' : '略快');
      paceHtml = `<span class="sp-rhythm-pace ${tone}">原声 ${rDur}s · 你 ${uDur}s（${hint}）</span>`;
    } else if (uDur > 0) {
      paceHtml = `<span class="sp-rhythm-pace">发声 ${uDur}s</span>`;
    }

    const renderBarSpans = (arr, durSec) => {
      const len = arr.length;
      const barSec = (durSec > 0 && len > 0) ? (durSec / len) : 0;
      // Only color contiguous low-energy runs >= 0.22s as red pauses so 40-80ms English stop closures (/t/, /b/, /k/)
      // inside short clips like "a bit" (0.5s) are never painted as red hesitation errors.
      const minPauseRun = barSec > 0 ? Math.max(1, Math.round(0.22 / barSec)) : 1;
      const pauseFlags = new Array(len).fill(false);
      let idx = 0;
      while (idx < len) {
        const h0 = Math.max(0, Math.min(100, Math.round(Number(arr[idx]) || 0)));
        if (h0 <= 8) {
          const runStart = idx;
          while (idx < len && Math.max(0, Math.min(100, Math.round(Number(arr[idx]) || 0))) <= 8) idx++;
          if (idx - runStart >= minPauseRun) {
            for (let k = runStart; k < idx; k++) pauseFlags[k] = true;
          }
        } else {
          idx++;
        }
      }
      return arr.map((v, i) => {
        const h = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
        const visH = Math.max(6, h);
        return `<span class="sp-rhythm-bar${pauseFlags[i] ? ' is-pause' : ''}" style="height:${visH}%"></span>`;
      }).join('');
    };

    const hasBoth = Boolean(uBars.length && rBars.length);
    return `<div class="sp-rhythm-compare${m.compact ? ' is-compact' : ''}"><div class="sp-rhythm-head"><span class="sp-rhythm-title">${hasBoth ? '双轨节奏对比' : '语流能量包络'}</span>${paceHtml}</div>${rBars.length ? `<div class="sp-rhythm-row is-ref"><span class="sp-rhythm-lbl">${escapeHtml(refLabel)}${rDur > 0 ? ` <em>${rDur}s</em>` : ''}</span><div class="sp-rhythm-bars is-ref" aria-label="原声节奏">${renderBarSpans(rBars, rDur)}</div></div>` : ''}${uBars.length ? `<div class="sp-rhythm-row is-user"><span class="sp-rhythm-lbl">${escapeHtml(userLabel)}${uDur > 0 ? ` <em>${uDur}s</em>` : ''}</span><div class="sp-rhythm-bars is-user" aria-label="你的节奏">${renderBarSpans(uBars, uDur)}</div></div>` : ''}</div>`;
  }

  function renderSpeakingFluencyStripHtml(acoustic, envelope, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const cls = classifySpeakingFluency(acoustic, { shortPhrase: Boolean(o.shortPhrase) });
    if (!cls) return '';
    const envBars = Array.isArray(envelope) ? envelope : (envelope && Array.isArray(envelope.bars) ? envelope.bars : []);
    if (cls.shortPhrase) {
      const activeSec = cls.activeSpeechSec > 0
        ? cls.activeSpeechSec
        : Math.round(Math.max(0, Number(o.durationSec || (envelope && envelope.activeSpeechSec) || (envelope && envelope.durationSec) || 0)) * 10) / 10;
      const metricsHtml = cls.level === 'bad'
        ? `<span class="sp-fluency-metric">${escapeHtml(cls.detail)}</span>`
        : `<span class="sp-fluency-metric">有效发声 <strong>${activeSec}s</strong></span><span class="sp-fluency-sep">·</span><span class="sp-fluency-metric">${cls.maxSilenceSec > 0.3 ? `句内停顿 <strong>${cls.maxSilenceSec}s</strong>` : '一口气连贯'}</span>`;
      return `<div class="sp-fluency-strip is-${cls.level} is-short-echo" data-fluency-level="${cls.level}"><div class="sp-fluency-head"><span class="sp-fluency-badge is-${cls.level}">${escapeHtml(cls.badge)}</span><div class="sp-fluency-metrics">${metricsHtml}</div></div></div>`;
    }
    const showMiniBars = !o.hideMiniBars && envBars.length > 0;
    const miniBarsHtml = showMiniBars
      ? `<div class="sp-fluency-mini-bars" aria-hidden="true">${envBars.map(v => {
          const h = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
          return `<span class="sp-fluency-mbar${h <= 8 ? ' is-pause' : ''}" style="height:${Math.max(10, h)}%"></span>`;
        }).join('')}</div>`
      : '';
    const dualHtml = (o.showDual && (envBars.length || (o.refBars && o.refBars.length)))
      ? renderDualRhythmBarsHtml(envBars, o.refBars || null, {
          userDurationSec: (acoustic && acoustic.durationSec) || (envelope && envelope.durationSec) || 0,
          refDurationSec: o.refDurationSec || 0,
          compact: true
        })
      : '';
    return `<div class="sp-fluency-strip is-${cls.level}${o.compact ? ' is-compact' : ''}" data-fluency-level="${cls.level}"><div class="sp-fluency-head"><span class="sp-fluency-badge is-${cls.level}">${escapeHtml(cls.badge)}</span><div class="sp-fluency-metrics"><span class="sp-fluency-metric">有效发声 <strong>${cls.speechPct}%</strong></span><span class="sp-fluency-sep">·</span><span class="sp-fluency-metric">最长停顿 <strong>${cls.maxSilenceSec}s</strong></span><span class="sp-fluency-sep">·</span><span class="sp-fluency-metric">&gt;0.9s 停顿 <strong>${cls.hesitationPauses} 次</strong></span></div>${miniBarsHtml}</div><div class="sp-fluency-bar-track" title="有效发声占比（目标 ≥68%）"><div class="sp-fluency-bar-fill is-${cls.level}" style="width:${Math.max(3, cls.speechPct)}%"></div><span class="sp-fluency-bar-target" title="流利目标线 68%"></span></div>${dualHtml}</div>`;
  }

  function resolveSpeakingRefAudioUrl(text, accent) {
    const clean = cleanSpeakingShadowSentenceForTts(text);
    if (!clean) return '';
    if (typeof resolveAutoAudioClipUrl === 'function') {
      try {
        const u = resolveAutoAudioClipUrl(clean, accent);
        if (u) return String(u);
      } catch (e) {}
    }
    if (typeof findAutoAudioEntry === 'function') {
      try {
        const hit = findAutoAudioEntry(clean, accent, { allowCrossAccentFallback: true });
        if (hit && hit.url) return String(hit.url);
      } catch (e) {}
    }
    return '';
  }

  function loadRefRhythmBarsForText(text, accent) {
    const url = resolveSpeakingRefAudioUrl(text, accent);
    if (!url) return Promise.resolve(null);
    if (_spRefEnvelopeCache.has(url)) return Promise.resolve(_spRefEnvelopeCache.get(url));
    if (typeof fetch !== 'function' || /^https?:\/\//i.test(url)) return Promise.resolve(null);
    return fetch(url, { credentials: 'same-origin' })
      .then(res => (res && res.ok ? res.blob() : null))
      .then(blob => (blob ? decodeBlobToPcm16kMono(blob) : null))
      .then(pcm => {
        if (!pcm || !pcm.length) return null;
        // Trim leading/trailing edge-tts padding (e.g. 1.872s clips with 1.24s dead tail)
        const env = computePcmEnvelopeBars(pcm, 24, 16000, { trimSilence: true, clickGuard: false, padSec: 0.09 });
        let trimmedBlob = null;
        if (env.hasSpeech && env.trimEndSample > env.trimStartSample) {
          try {
            const sliced = slicePcmWithEdgeFade(pcm, env.trimStartSample, env.trimEndSample, 16000);
            if (sliced.length) trimmedBlob = encodeAudioBufferToWavBlob(sliced, 16000);
          } catch (e) {}
        }
        const entry = { ...env, url, trimmedBlob };
        if (_spRefEnvelopeCache.size >= 60) {
          const oldest = _spRefEnvelopeCache.keys().next().value;
          if (oldest) _spRefEnvelopeCache.delete(oldest);
        }
        _spRefEnvelopeCache.set(url, entry);
        return entry;
      })
      .catch(() => null);
  }

  function canUploadSpeakingRecordingToLan() {
    return Boolean(
      typeof uploadSpeakingRecordingToLan === 'function' &&
      typeof lanSyncState !== 'undefined' &&
      lanSyncState &&
      lanSyncState.online &&
      lanSyncState.authenticated
    );
  }

  async function uploadSpeakingSlotToLan(cardOrId, slotKey, opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (!canUploadSpeakingRecordingToLan()) {
      if (!o.silent && typeof showToast === 'function') {
        showToast('当前未连接局域网同步主机，请先完成同步配对或点击下载 .wav');
      }
      return { ok: false, offline: true };
    }
    const sp = (typeof trainerState !== 'undefined' && trainerState && trainerState.speaking) ? trainerState.speaking : null;
    let srcBlob = o.blob || ((sp && sp.recAudioBlob && (!slotKey || !sp.recAudioTopicId || sp.recAudioTopicId === slotKey)) ? sp.recAudioBlob : null);
    if (!srcBlob && slotKey && typeof loadTopicAudio === 'function') {
      try {
        const rec = await loadTopicAudio(slotKey);
        if (rec && rec.blob) srcBlob = rec.blob;
      } catch (e) {}
    }
    if (!srcBlob) {
      if (!o.silentMissing && typeof showToast === 'function') showToast('当前题位暂无录音可上传');
      return { ok: false, hasAudio: false };
    }
    const noteId = (cardOrId && typeof cardOrId === 'object' && cardOrId.id)
      ? String(cardOrId.id)
      : (typeof cardOrId === 'string' && cardOrId.trim() ? cardOrId.trim() : String(slotKey || '').split('#')[0]);
    const ts = o.ts || new Date().toISOString();
    let wavBlob = srcBlob;
    let ext = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(srcBlob.type) : 'webm';
    try {
      const conv = await convertAudioBlobToWav16k(srcBlob);
      if (conv && conv.blob) {
        wavBlob = conv.blob;
        ext = conv.ext || 'wav';
      }
    } catch (e) {}
    try {
      const res = await uploadSpeakingRecordingToLan(wavBlob, { noteId, slotKey: slotKey || noteId, ts, ext });
      if (res && res.ok) {
        if (sp && slotKey) {
          if (!sp.uploadedLanBySlot) sp.uploadedLanBySlot = {};
          sp.uploadedLanBySlot[slotKey] = {
            filename: res.filename || '',
            relPath: res.relPath || '',
            recAudioUrl: sp.recAudioUrl || '',
            savedAt: res.savedAt || ts
          };
        }
        const displayPath = res.relPath || `data/personal/recordings/${res.filename || 'recording.wav'}`;
        if (!o.silentToast && typeof showToast === 'function') {
          showToast(`✅ 已直传电脑 ${displayPath}，可直接给 Antigravity 听音精批！`);
        }
        return { ok: true, ...res };
      }
      if (!o.silentError && typeof showToast === 'function') {
        showToast('直传电脑失败，请检查局域网同步状态或点击下载 .wav');
      }
      return { ok: false, error: (res && res.error) || 'upload-failed' };
    } catch (err) {
      if (!o.silentError && typeof showToast === 'function') {
        showToast('直传电脑出错，请稍后重试或改用本地下载 .wav');
      }
      return { ok: false, error: (err && err.message) || 'upload-exception' };
    }
  }

  // Reusable Micro-Recorder & [Native -> Self] A/B Echo Engine (Studio per-sentence + Echo Flash)
  const spEchoEngine = (function createSpEchoEngine() {
    let _recording = false;
    let _acquiring = false;
    let _decoding = false;
    let _activeKey = '';
    let _onAbort = null;
    let _recSeq = 0;
    let _mr = null;
    let _stream = null;
    let _startedAt = 0;
    let _tickTimer = null;
    let _acousticCleanup = null;
    let _privateCtx = null;
    let _live = null;
    let _lastMicStoppedAt = 0;

    let _echoSeq = 0;
    let _echoStage = 'idle';
    let _echoKey = '';
    let _echoTimer = null;
    let _routeTimer = null;
    let _echoOnStage = null;
    let _echoAudioEl = null;
    let _echoObjUrl = null;
    let _echoCleanupListeners = null;
    let _fallbackAudioEl = null;

    function _isIos() {
      if (typeof isIosTouchDevice === 'function') return Boolean(isIosTouchDevice());
      if (typeof navigator === 'undefined' || !navigator) return false;
      return /iPhone|iPad|iPod/i.test(String(navigator.userAgent || ''));
    }

    function _getAudioEl() {
      if (typeof getPersistentAudioEl === 'function') {
        try {
          const el = getPersistentAudioEl();
          if (el) return el;
        } catch (e) {}
      }
      if (!_fallbackAudioEl && typeof Audio !== 'undefined') {
        try {
          _fallbackAudioEl = new Audio();
          _fallbackAudioEl.playsInline = true;
        } catch (e) {}
      }
      return _fallbackAudioEl;
    }

    function _cleanupRecTimersAndNodes() {
      if (_tickTimer) { clearInterval(_tickTimer); _tickTimer = null; }
      if (typeof _acousticCleanup === 'function') {
        try { _acousticCleanup(); } catch (e) {}
        _acousticCleanup = null;
      }
      if (_privateCtx) {
        try { _privateCtx.close(); } catch (e) {}
        _privateCtx = null;
      }
    }

    function _abortRecInternal() {
      const prevKey = _activeKey;
      const prevAbort = _onAbort;
      _onAbort = null;
      _recSeq += 1;
      _cleanupRecTimersAndNodes();
      if (_mr && _mr.state !== 'inactive') {
        try {
          _mr.ondataavailable = null;
          _mr.onstop = null;
          _mr.stop();
        } catch (e) {}
      }
      if (_stream) {
        try { _stream.getTracks().forEach(t => t.stop()); } catch (e) {}
        _lastMicStoppedAt = Date.now();
      }
      _mr = null;
      _stream = null;
      _recording = false;
      _acquiring = false;
      _decoding = false;
      _activeKey = '';
      _live = null;
      if (typeof prevAbort === 'function') {
        try { prevAbort({ key: prevKey }); } catch (e) {}
      }
    }

    function _stopEchoAudioEl() {
      if (typeof _echoCleanupListeners === 'function') {
        try { _echoCleanupListeners(); } catch (e) {}
        _echoCleanupListeners = null;
      }
      if (_echoAudioEl) {
        try { _echoAudioEl.pause(); } catch (e) {}
        try { _echoAudioEl.currentTime = 0; } catch (e) {}
        _echoAudioEl = null;
      }
      if (_echoObjUrl) {
        try { URL.revokeObjectURL(_echoObjUrl); } catch (e) {}
        _echoObjUrl = null;
      }
    }

    function cancelEcho(opts) {
      const o = (opts && typeof opts === 'object') ? opts : {};
      _echoSeq += 1;
      if (_echoTimer) { clearTimeout(_echoTimer); _echoTimer = null; }
      if (_routeTimer) { clearTimeout(_routeTimer); _routeTimer = null; }
      _stopEchoAudioEl();
      if (!o.keepAllAudio && typeof stopAllAudio === 'function') {
        try { stopAllAudio(); } catch (e) {}
      }
      const prevStage = _echoStage;
      const prevCb = _echoOnStage;
      _echoStage = 'idle';
      _echoKey = '';
      _echoOnStage = null;
      if (prevCb && prevStage !== 'idle') {
        try { prevCb('idle'); } catch (e) {}
      }
    }

    function _withIosRouteSettle(seq, fn) {
      if (_isIos() && _lastMicStoppedAt > 0) {
        const remain = 220 - (Date.now() - _lastMicStoppedAt);
        if (remain > 0) {
          if (_routeTimer) clearTimeout(_routeTimer);
          _routeTimer = setTimeout(() => {
            _routeTimer = null;
            if (_echoSeq === seq) fn();
          }, remain);
          return;
        }
      }
      fn();
    }

    function _playBlobInternal(seq, userBlob, opts) {
      const o = (opts && typeof opts === 'object') ? opts : {};
      if (!userBlob) {
        if (typeof o.onEnd === 'function') o.onEnd({ ok: false, reason: 'no-blob' });
        return { ok: false, reason: 'no-blob' };
      }
      const effVol = typeof getEffectiveVolume === 'function' ? getEffectiveVolume() : 1;
      const muted = typeof isMasterMuted === 'function' ? isMasterMuted() : false;
      if (muted || effVol <= 0) {
        if (typeof o.onEnd === 'function') o.onEnd({ ok: false, muted: true });
        return { ok: false, muted: true };
      }
      const el = _getAudioEl();
      if (!el) {
        if (typeof o.onEnd === 'function') o.onEnd({ ok: false, reason: 'no-audio' });
        return { ok: false, reason: 'no-audio' };
      }
      _stopEchoAudioEl();
      let url = '';
      let ownsUrl = false;
      if (typeof userBlob === 'string') {
        url = userBlob;
      } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        url = URL.createObjectURL(userBlob);
        ownsUrl = true;
      }
      if (!url) {
        if (typeof o.onEnd === 'function') o.onEnd({ ok: false, reason: 'no-url' });
        return { ok: false, reason: 'no-url' };
      }
      const rate = Number(o.rate) > 0 ? Number(o.rate) : 1.0;
      _echoAudioEl = el;
      _echoObjUrl = ownsUrl ? url : null;

      let settled = false;
      const applyRate = () => {
        try {
          el.defaultPlaybackRate = rate;
          el.playbackRate = rate;
          if ('preservesPitch' in el) el.preservesPitch = true;
          if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = true;
        } catch (e) {}
      };
      const done = (isErr, reason) => {
        if (settled) return;
        settled = true;
        _stopEchoAudioEl();
        if (_echoSeq !== seq) return;
        if (isErr) {
          if (typeof o.onError === 'function') o.onError({ ok: false, reason: reason || 'error' });
          else if (typeof o.onEnd === 'function') o.onEnd({ ok: false, reason: reason || 'error' });
        } else if (typeof o.onEnd === 'function') {
          o.onEnd({ ok: true });
        }
      };
      const onPlaying = () => {
        applyRate();
        if (!settled && _echoSeq === seq && typeof o.onStart === 'function') o.onStart();
      };
      const onLoaded = () => applyRate();
      const onEnded = () => done(false);
      const onError = () => done(true, 'audio-error');
      if (typeof el.addEventListener === 'function') {
        el.addEventListener('playing', onPlaying);
        el.addEventListener('loadedmetadata', onLoaded);
        el.addEventListener('ended', onEnded);
        el.addEventListener('error', onError);
        _echoCleanupListeners = () => {
          el.removeEventListener('playing', onPlaying);
          el.removeEventListener('loadedmetadata', onLoaded);
          el.removeEventListener('ended', onEnded);
          el.removeEventListener('error', onError);
        };
      }
      try {
        el.volume = effVol;
        el.muted = false;
        el.src = url;
        applyRate();
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(err => {
            const nm = (err && err.name) || '';
            const blocked = nm === 'NotAllowedError' || nm === 'AbortError' || nm === 'play-blocked';
            done(true, blocked ? 'play-blocked' : (nm || 'play-blocked'));
          });
        }
        return { ok: true };
      } catch (e) {
        const nm = (e && e.name) || '';
        const blocked = nm === 'NotAllowedError' || nm === 'AbortError' || nm === 'play-blocked';
        done(true, blocked ? 'play-blocked' : (nm || 'play-exception'));
        return { ok: false };
      }
    }

    function playUserBlob(userBlob, opts) {
      cancelEcho();
      unlockSpeakingAudioSynchronously();
      const mySeq = ++_echoSeq;
      const o = (opts && typeof opts === 'object') ? opts : {};
      _echoKey = String(o.key || '');
      _echoStage = 'self';
      _echoOnStage = typeof o.onStage === 'function' ? o.onStage : null;
      if (_echoOnStage) { try { _echoOnStage('self'); } catch (e) {} }
      const finishWrap = fn => info => {
        if (_echoSeq !== mySeq) return;
        _echoStage = 'idle';
        _echoKey = '';
        const cb = _echoOnStage;
        _echoOnStage = null;
        if (cb) { try { cb('idle'); } catch (e) {} }
        if (typeof fn === 'function') fn(info);
      };
      _withIosRouteSettle(mySeq, () => {
        _playBlobInternal(mySeq, userBlob, {
          rate: o.rate,
          onStart: o.onStart,
          onEnd: finishWrap(o.onEnd),
          onError: finishWrap(o.onError || o.onEnd)
        });
      });
      return { ok: true };
    }

    function playAbEcho(opts) {
      const o = (opts && typeof opts === 'object') ? opts : {};
      cancelEcho();
      unlockSpeakingAudioSynchronously();
      const mySeq = ++_echoSeq;
      _echoKey = String(o.key || '');
      _echoOnStage = typeof o.onStage === 'function' ? o.onStage : null;
      const rate = Number(o.rate) > 0 ? Number(o.rate) : 1.0;
      const gapMs = Number(o.gapMs) >= 0 ? Number(o.gapMs) : 280;
      const cleanText = cleanSpeakingShadowSentenceForTts(o.text || '');
      const accent = o.accent || (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB');
      const refUrl = cleanText ? resolveSpeakingRefAudioUrl(cleanText, accent) : '';
      const cachedRef = refUrl ? _spRefEnvelopeCache.get(refUrl) : null;
      const refTrimBlob = o.refBlob || (cachedRef && cachedRef.trimmedBlob) || null;
      const selfBlob = o.userTrimmedBlob || o.userBlob || null;

      const setStage = st => {
        if (_echoSeq !== mySeq) return;
        _echoStage = st;
        if (_echoOnStage) { try { _echoOnStage(st); } catch (e) {} }
      };
      const finishAll = info => {
        if (_echoSeq !== mySeq) return;
        _echoStage = 'idle';
        _echoKey = '';
        const cb = _echoOnStage;
        _echoOnStage = null;
        if (cb) { try { cb('idle'); } catch (e) {} }
        if (typeof o.onEnd === 'function') o.onEnd(info || { ok: true });
      };
      const startSelfStage = () => {
        if (_echoSeq !== mySeq) return;
        if (!selfBlob) {
          finishAll({ ok: true });
          return;
        }
        setStage('self');
        _playBlobInternal(mySeq, selfBlob, {
          onEnd: info => finishAll(info || { ok: true }),
          onError: info => {
            // Fallback to raw userBlob if trimmed WAV somehow fails
            if (o.userTrimmedBlob && o.userBlob && o.userBlob !== o.userTrimmedBlob && _echoSeq === mySeq) {
              _playBlobInternal(mySeq, o.userBlob, {
                onEnd: i2 => finishAll(i2 || { ok: true }),
                onError: i2 => finishAll(i2 || { ok: false })
              });
              return;
            }
            finishAll(info || { ok: false });
          }
        });
      };
      const afterNative = () => {
        if (_echoSeq !== mySeq) return;
        if (!selfBlob) {
          finishAll({ ok: true });
          return;
        }
        if (_echoTimer) clearTimeout(_echoTimer);
        _echoTimer = setTimeout(() => {
          _echoTimer = null;
          startSelfStage();
        }, gapMs);
      };

      _withIosRouteSettle(mySeq, () => {
        if (_echoSeq !== mySeq) return;
        let stage1Done = false;
        const isBlockedReason = r => r === 'play-blocked' || r === 'NotAllowedError' || r === 'AbortError';
        const onceAfterNative = info => {
          if (stage1Done || _echoSeq !== mySeq) return;
          stage1Done = true;
          if (info && info.muted) {
            finishAll({ ok: false, muted: true });
            return;
          }
          if (info && info.ok === false && isBlockedReason(info.reason)) {
            finishAll({ ok: false, reason: 'play-blocked' });
            return;
          }
          afterNative();
        };
        const runSpeakTextFallback = () => {
          if (stage1Done || _echoSeq !== mySeq) return;
          if (cleanText && typeof speakText === 'function') {
            const res = speakText(cleanText, {
              rate,
              accent,
              onEnd: () => onceAfterNative({ ok: true }),
              onError: info => onceAfterNative(info || { ok: false })
            });
            if (res && res.ok === false && !stage1Done) {
              onceAfterNative(res);
            }
          } else {
            onceAfterNative({ ok: true });
          }
        };

        if (refTrimBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          setStage('native');
          const played = _playBlobInternal(mySeq, refTrimBlob, {
            rate,
            onEnd: () => onceAfterNative({ ok: true }),
            onError: info => {
              if (info && info.muted) { onceAfterNative(info); return; }
              if (info && isBlockedReason(info.reason)) { onceAfterNative({ ok: false, reason: 'play-blocked' }); return; }
              runSpeakTextFallback();
            }
          });
          if (!played || played.ok === false) {
            if (played && played.muted) onceAfterNative(played);
            else runSpeakTextFallback();
          }
        } else if (cleanText && typeof speakText === 'function') {
          setStage('native');
          // Pre-warm trimmed ref cache asynchronously for subsequent tight A/B replays
          if (refUrl && !cachedRef) {
            try { loadRefRhythmBarsForText(cleanText, accent); } catch (e) {}
          }
          runSpeakTextFallback();
        } else {
          startSelfStage();
        }
      });
      return { ok: true };
    }

    async function startRecord(opts) {
      const o = (opts && typeof opts === 'object') ? opts : {};
      const key = String(o.key || 'echo');
      const maxSec = Math.max(1, Math.min(60, Number(o.maxSec) || 8));
      const autoStopOnSilence = Boolean(o.autoStopOnSilence);
      const silenceStopMs = Math.max(350, Math.min(3500, Number(o.silenceStopMs) || 850));
      const minSpeechBeforeAutoStopMs = Math.max(100, Math.min(2000, Number(o.minSpeechBeforeAutoStopMs) || 200));

      // Synchronous gesture unlock BEFORE any await (critical for iOS Safari AudioContext + <audio>)
      cancelEcho();
      if (_recording || _acquiring || _decoding) _abortRecInternal();
      stopSpeakingShadowPlayback(null, { stopAudio: true });
      unlockSpeakingAudioSynchronously();

      if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        const err = { code: 'mic-unavailable', message: '当前浏览器环境不支持麦克风录音，请使用本机访问或开启 HTTPS 局域网连接' };
        if (typeof o.onError === 'function') o.onError(err);
        return { ok: false, error: err };
      }

      _acquiring = true;
      _decoding = false;
      _activeKey = key;
      _onAbort = typeof o.onAbort === 'function' ? o.onAbort : null;
      const mySeq = ++_recSeq;
      if (typeof o.onAcquiring === 'function') {
        try { o.onAcquiring({ key, maxSec }); } catch (e) {}
      }
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (_recSeq !== mySeq) {
          try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
          return { ok: false, canceled: true };
        }
        const preferredMime = pickSupportedAudioMimeType();
        let mr = null;
        if (preferredMime) {
          try { mr = new MediaRecorder(stream, { mimeType: preferredMime }); } catch (e) { mr = null; }
        }
        if (!mr) mr = new MediaRecorder(stream);

        const chunks = [];
        mr.ondataavailable = ev => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

        const POLL_MS = 50; // 50ms polling (~85% audio coverage with fftSize=2048) for crisp VAD & click rejection
        const live = {
          t: 0,
          s: 0,
          cs: 0,
          consecActive: 0,
          totalActiveTicks: 0,
          postSpeechSilentTicks: 0,
          spoken: false,
          autoStopped: false,
          pauses: 0,
          maxS: 0,
          rmsTrace: []
        };
        _live = live;

        let analyser = null;
        let analyserFloatBuf = null;
        let analyserByteBuf = null;
        const acq = acquireMeterAudioContext();
        if (acq.ctx) {
          try {
            const src = acq.ctx.createMediaStreamSource(stream);
            analyser = acq.ctx.createAnalyser();
            analyser.fftSize = 2048;
            src.connect(analyser);
            const bufLen = analyser.fftSize || 2048;
            if (typeof analyser.getFloatTimeDomainData === 'function') {
              analyserFloatBuf = new Float32Array(bufLen);
            } else if (typeof analyser.getByteTimeDomainData === 'function') {
              analyserByteBuf = new Uint8Array(bufLen);
            }
            _acousticCleanup = () => {
              try { src.disconnect(); } catch (e) {}
              try { analyser.disconnect(); } catch (e) {}
            };
            _privateCtx = acq.isShared ? null : acq.ctx;
          } catch (e) {
            analyser = null;
          }
        }

        mr.onstop = () => {
          _cleanupRecTimersAndNodes();
          if (stream) {
            try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
          }
          _lastMicStoppedAt = Date.now();
          if (_recSeq !== mySeq) return;
          _recording = false;
          _acquiring = false;
          _mr = null;
          _stream = null;
          _activeKey = '';
          _live = null;
          const rawDurationSec = Math.max(0.2, Math.round(((Date.now() - _startedAt) / 1000) * 10) / 10);
          const blob = chunks.length
            ? new Blob(chunks, { type: mr.mimeType || preferredMime || 'audio/webm' })
            : null;
          const traceEnv = computeRmsTraceEnvelopeBars(live.rmsTrace, 24, POLL_MS / 1000, { trimSilence: true, clickGuard: true });
          const hasLiveTrace = live.rmsTrace.length > 0;
          const emitStop = (finalEnv, isPcmSource, trimmedBlob) => {
            if (_recSeq !== mySeq) return;
            _decoding = false;
            _onAbort = null;
            const env = finalEnv || traceEnv;
            let acOut;
            if (isPcmSource && env) {
              // ALWAYS prefer decoded full-PCM trimmed metrics over live AnalyserNode samples
              acOut = {
                durationSec: env.hasSpeech && env.durationSec > 0 ? env.durationSec : rawDurationSec,
                rawDurationSec,
                activeSpeechSec: env.activeSpeechSec || 0,
                trimmedDurationSec: env.trimmedDurationSec || 0,
                hasSpeech: Boolean(env.hasSpeech),
                speechPct: env.speechPct,
                silencePct: Math.max(0, 100 - env.speechPct),
                hesitationPauses: env.hesitationPauses,
                maxSilenceSec: env.maxSilenceSec,
                source: 'pcm'
              };
            } else if (hasLiveTrace && env) {
              acOut = {
                durationSec: env.hasSpeech && env.durationSec > 0 ? env.durationSec : rawDurationSec,
                rawDurationSec,
                activeSpeechSec: env.activeSpeechSec || 0,
                hasSpeech: Boolean(env.hasSpeech),
                speechPct: env.speechPct,
                silencePct: Math.max(0, 100 - env.speechPct),
                hesitationPauses: env.hesitationPauses,
                maxSilenceSec: env.maxSilenceSec,
                source: 'trace'
              };
            } else {
              acOut = {
                durationSec: rawDurationSec,
                rawDurationSec,
                activeSpeechSec: 0,
                hasSpeech: true,
                speechPct: null,
                silencePct: null,
                hesitationPauses: 0,
                maxSilenceSec: 0,
                source: 'none'
              };
            }
            const outDurSec = (env && env.hasSpeech && env.durationSec > 0) ? env.durationSec : rawDurationSec;
            if (typeof o.onStop === 'function') {
              o.onStop({
                key,
                blob,
                trimmedBlob: trimmedBlob || null,
                durationSec: outDurSec,
                rawDurationSec,
                activeSpeechSec: acOut.activeSpeechSec || 0,
                hasSpeech: acOut.hasSpeech !== false,
                autoStopped: Boolean(live.autoStopped),
                acoustic: acOut,
                envelopeBars: env.bars,
                envelope: env
              });
            }
          };

          const canDecode = Boolean(blob && typeof blob.arrayBuffer === 'function' && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
          if (!canDecode) {
            emitStop(traceEnv, false, null);
            return;
          }
          _decoding = true;
          decodeBlobToPcm16kMono(blob)
            .then(pcm => {
              if (_recSeq !== mySeq) return;
              if (pcm && pcm.length) {
                const pcmEnv = computePcmEnvelopeBars(pcm, 24, 16000, { trimSilence: true, clickGuard: true, padSec: 0.10 });
                let trimmedBlob = null;
                if (pcmEnv.hasSpeech && pcmEnv.trimEndSample > pcmEnv.trimStartSample) {
                  try {
                    const sliced = slicePcmWithEdgeFade(pcm, pcmEnv.trimStartSample, pcmEnv.trimEndSample, 16000);
                    if (sliced.length) trimmedBlob = encodeAudioBufferToWavBlob(sliced, 16000);
                  } catch (e) {}
                }
                emitStop(pcmEnv, true, trimmedBlob);
              } else {
                emitStop(traceEnv, false, null);
              }
            })
            .catch(() => emitStop(traceEnv, false, null));
        };

        mr.start();
        _mr = mr;
        _stream = stream;
        _recording = true;
        _acquiring = false;
        _startedAt = Date.now();

        // Fire onReady ONLY after MediaRecorder is genuinely active (prevents iOS cold-start clipping!)
        if (typeof o.onReady === 'function') {
          try { o.onReady({ key, maxSec }); } catch (e) {}
        }

        const minActiveTicksForAutoStop = Math.max(2, Math.ceil(minSpeechBeforeAutoStopMs / POLL_MS));
        const silenceStopTicks = Math.max(4, Math.ceil(silenceStopMs / POLL_MS));
        let lastUiTickAt = 0;

        _tickTimer = setInterval(() => {
          if (!_recording || _recSeq !== mySeq) return;
          let rms = 0;
          if (analyser && (analyserFloatBuf || analyserByteBuf)) {
            try {
              let sq = 0;
              if (analyserFloatBuf) {
                analyser.getFloatTimeDomainData(analyserFloatBuf);
                for (let i = 0; i < analyserFloatBuf.length; i++) sq += analyserFloatBuf[i] * analyserFloatBuf[i];
                rms = Math.sqrt(sq / analyserFloatBuf.length);
              } else {
                analyser.getByteTimeDomainData(analyserByteBuf);
                for (let i = 0; i < analyserByteBuf.length; i++) {
                  const v = (analyserByteBuf[i] - 128) / 128;
                  sq += v * v;
                }
                rms = Math.sqrt(sq / analyserByteBuf.length);
              }
              live.t++;
              if (live.rmsTrace.length < 2400) live.rmsTrace.push(rms);
              const effThresh = live.rmsTrace.length >= 10
                ? _computeAdaptiveVadThreshold(live.rmsTrace, SP_SPEECH_RMS_THRESHOLD)
                : SP_SPEECH_RMS_THRESHOLD;
              if (rms > effThresh) {
                live.consecActive++;
                // Click-transient guard: require >=2 consecutive 50ms active frames (100ms sustained voice)
                // before declaring speech onset or crediting active ticks, so isolated 20ms clicks never trigger VAD!
                if (live.consecActive >= 2) {
                  live.spoken = true;
                  live.totalActiveTicks += (live.consecActive === 2 ? 2 : 1);
                  live.postSpeechSilentTicks = 0;
                  live.s++;
                  if (live.cs >= SP_HESITATION_TICKS * 2) live.pauses++;
                  live.cs = 0;
                } else if (live.spoken && rms > effThresh * 1.5) {
                  // Preserve brief strong final consonant bursts (/t/, /k/) after speech already began
                  live.postSpeechSilentTicks = 0;
                } else if (live.spoken) {
                  live.cs++;
                  live.postSpeechSilentTicks++;
                  if (live.cs > live.maxS) live.maxS = live.cs;
                }
              } else {
                live.consecActive = 0;
                if (live.spoken) {
                  live.cs++;
                  live.postSpeechSilentTicks++;
                  if (live.cs > live.maxS) live.maxS = live.cs;
                }
              }
            } catch (e) {}
          }
          const now = Date.now();
          const elapsedSec = Math.round(((now - _startedAt) / 1000) * 10) / 10;
          const remainingSec = Math.max(0, Math.round((maxSec - elapsedSec) * 10) / 10);
          const levelPct = Math.min(100, Math.max(4, Math.round(rms * 420)));
          const silenceAfterSpeechSec = Math.round(((live.postSpeechSilentTicks * POLL_MS) / 1000) * 10) / 10;

          if (now - lastUiTickAt >= 90 || live.t <= 1) {
            lastUiTickAt = now;
            if (typeof o.onTick === 'function') {
              try {
                o.onTick({
                  key,
                  elapsedSec,
                  remainingSec,
                  maxSec,
                  rms,
                  levelPct,
                  spoken: live.spoken,
                  silenceAfterSpeechSec
                });
              } catch (e) {}
            }
          }

          if (autoStopOnSilence && live.spoken && live.totalActiveTicks >= minActiveTicksForAutoStop && live.postSpeechSilentTicks >= silenceStopTicks) {
            live.autoStopped = true;
            stopRecord();
            return;
          }
          if (elapsedSec >= maxSec) {
            stopRecord();
          }
        }, POLL_MS);

        return { ok: true, key };
      } catch (err) {
        if (stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} }
        if (_recSeq === mySeq) {
          _acquiring = false;
          _recording = false;
          _decoding = false;
          _activeKey = '';
          _onAbort = null;
        }
        const errObj = { code: (err && err.name) || 'mic-error', message: '无法访问麦克风（未授权或未检测到设备）' };
        if (typeof o.onError === 'function') o.onError(errObj);
        return { ok: false, error: errObj };
      }
    }

    function stopRecord() {
      if (_acquiring) {
        _abortRecInternal();
        return true;
      }
      if (_recording && _mr && _mr.state !== 'inactive') {
        try {
          _mr.stop();
          return true;
        } catch (e) {
          _abortRecInternal();
          return true;
        }
      }
      return false;
    }

    function abortRecord() {
      if (_recording || _acquiring || _decoding) {
        _abortRecInternal();
        return true;
      }
      return false;
    }

    return {
      isRecording: () => Boolean(_recording || _acquiring),
      isAcquiring: () => Boolean(_acquiring),
      getActiveKey: () => _activeKey || _echoKey || '',
      getStage: () => (_acquiring ? 'acquiring' : (_recording ? 'recording' : _echoStage)),
      startRecord,
      stopRecord,
      abortRecord,
      playAbEcho,
      playUserBlob,
      cancelEcho
    };
  })();

  // Bind delegated click/change handlers once for direct LAN `.wav` upload button & auto-upload toggle
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !document.__spLanUploadBound) {
    document.__spLanUploadBound = true;
    document.addEventListener('click', ev => {
      const btn = ev && ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-sp-upload-lan="1"]') : null;
      if (!btn || btn.disabled) return;
      const noteId = btn.dataset ? (btn.dataset.spUploadNote || '') : '';
      const slotKey = btn.dataset ? (btn.dataset.spUploadSlot || '') : '';
      const origText = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ 上传中…';
      uploadSpeakingSlotToLan(noteId, slotKey).then(res => {
        if (!btn.isConnected) return;
        btn.disabled = false;
        if (res && res.ok) {
          btn.textContent = '✅ 已传电脑';
          setTimeout(() => { if (btn.isConnected) btn.textContent = origText || '☁️ 传至电脑精批'; }, 2400);
        } else {
          btn.textContent = origText || '☁️ 传至电脑精批';
        }
      }).catch(() => {
        if (btn.isConnected) {
          btn.disabled = false;
          btn.textContent = origText || '☁️ 传至电脑精批';
        }
      });
    });
    document.addEventListener('change', ev => {
      const chk = ev && ev.target && ev.target.matches && ev.target.matches('[data-sp-auto-upload-lan="1"]') ? ev.target : null;
      if (!chk) return;
      if (typeof trainerState !== 'undefined' && trainerState && trainerState.speaking) {
        trainerState.speaking.autoUploadLan = Boolean(chk.checked);
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.encodeAudioBufferToWavBlob = encodeAudioBufferToWavBlob;
    window.decodeBlobToPcm16kMono = decodeBlobToPcm16kMono;
    window.convertAudioBlobToWav16k = convertAudioBlobToWav16k;
    window.buildMergedTopicWavBlob = buildMergedTopicWavBlob;
    window.splitSpeakingShadowSentences = splitSpeakingShadowSentences;
    window.stopSpeakingShadowPlayback = stopSpeakingShadowPlayback;
    window.pickSupportedAudioMimeType = pickSupportedAudioMimeType;
    window.resetSpeakingSlotForNewAttempt = resetSpeakingSlotForNewAttempt;
    window.clearSpeakingRecordingSlot = clearSpeakingRecordingSlot;
    window.startSpeakingRecordingSession = startSpeakingRecordingSession;
    window.trimPcmSilenceBounds = trimPcmSilenceBounds;
    window.slicePcmWithEdgeFade = slicePcmWithEdgeFade;
    window.computePcmEnvelopeBars = computePcmEnvelopeBars;
    window.renderDualRhythmBarsHtml = renderDualRhythmBarsHtml;
    window.renderSpeakingFluencyStripHtml = renderSpeakingFluencyStripHtml;
    window.loadRefRhythmBarsForText = loadRefRhythmBarsForText;
    window.spEchoEngine = spEchoEngine;
    window.uploadSpeakingSlotToLan = uploadSpeakingSlotToLan;
    window.matchPhraseInTranscript = matchPhraseInTranscript;
    window.normalizeSpeakingAssessResult = normalizeSpeakingAssessResult;
    window.renderSpeakingAssessStripHtml = renderSpeakingAssessStripHtml;
    window.computeVerbatimAsrMetrics = computeVerbatimAsrMetrics;
  }

  async function triggerSpeakingAudioExport(slotKey, opts) {
    const o = opts || {};
    const sp = trainerState.speaking;
    let srcBlob = (sp && sp.recAudioBlob && (!slotKey || !sp.recAudioTopicId || sp.recAudioTopicId === slotKey))
      ? sp.recAudioBlob
      : null;
    if (!srcBlob && slotKey && typeof loadTopicAudio === 'function') {
      try { const r = await loadTopicAudio(slotKey); if (r && r.blob) srcBlob = r.blob; } catch (e) {}
    }
    if (!srcBlob) {
      if (!o.silentMissing) showToast('当前题位暂无录音');
      return { ok: false, hasAudio: false, filename: '', ext: '', converted: false };
    }
    const res = await convertAudioBlobToWav16k(srcBlob);
    const safe = String(slotKey || 'speaking').replace(/#/g, '_').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = o.filename || `${safe}.${res.ext}`;
    downloadBlobFile(res.blob, filename);
    if (!o.silentToast) {
      showToast(res.converted ? `已导出 16kHz .wav（${filename}），可直接发给 Antigravity 听音精批！` : `已导出 .${res.ext} 录音（${filename}）`);
    }
    return { ok: true, hasAudio: true, filename, ext: res.ext, converted: res.converted };
  }

  function startSpeakingAcousticMeter(stream, sp) {
    if (sp && typeof sp._acousticCleanup === 'function') {
      try { sp._acousticCleanup(); } catch (e) {}
      sp._acousticCleanup = null;
    }
    const POLL_MS = 50;
    const HESITATION_TICKS = Math.max(1, Math.round(0.9 / (POLL_MS / 1000)));
    sp._acousticLive = {
      t: 0,
      s: 0,
      cs: 0,
      consecActive: 0,
      spoken: false,
      pauses: 0,
      maxS: 0,
      tickSec: POLL_MS / 1000,
      rmsTrace: []
    };
    if (!stream) return;
    const acq = acquireMeterAudioContext();
    if (!acq.ctx) return;
    try {
      const ctx = acq.ctx;
      const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
      an.fftSize = 2048;
      src.connect(an);
      const bufLen = an.fftSize || 2048;
      let floatBuf = null;
      let byteBuf = null;
      if (typeof an.getFloatTimeDomainData === 'function') {
        floatBuf = new Float32Array(bufLen);
      } else if (typeof an.getByteTimeDomainData === 'function') {
        byteBuf = new Uint8Array(bufLen);
      }
      // Only let stopSpeakingTelemetry close a privately created fallback context; NEVER close shared AudioContext
      sp._audioCtx = acq.isShared ? null : ctx;
      sp._acousticCleanup = () => {
        try { src.disconnect(); } catch (e) {}
        try { an.disconnect(); } catch (e) {}
      };
      sp._analyserTimer = setInterval(() => {
        const lv = sp._acousticLive;
        if (!lv || !sp.isRecording || (!floatBuf && !byteBuf)) return;
        let sq = 0;
        if (floatBuf) {
          an.getFloatTimeDomainData(floatBuf);
          for (let i = 0; i < floatBuf.length; i++) sq += floatBuf[i] * floatBuf[i];
          sq /= floatBuf.length;
        } else {
          an.getByteTimeDomainData(byteBuf);
          for (let i = 0; i < byteBuf.length; i++) {
            const v = (byteBuf[i] - 128) / 128;
            sq += v * v;
          }
          sq /= byteBuf.length;
        }
        const rms = Math.sqrt(sq);
        lv.t++;
        if (lv.rmsTrace && lv.rmsTrace.length < 4800) lv.rmsTrace.push(rms);
        const effThresh = lv.rmsTrace.length >= 10
          ? _computeAdaptiveVadThreshold(lv.rmsTrace, SP_SPEECH_RMS_THRESHOLD)
          : SP_SPEECH_RMS_THRESHOLD;
        if (rms > effThresh) {
          lv.consecActive++;
          if (lv.consecActive >= 2) {
            lv.spoken = true;
            lv.s++;
            if (lv.cs >= HESITATION_TICKS) lv.pauses++;
            lv.cs = 0;
          } else if (lv.spoken) {
            lv.cs++;
            if (lv.cs > lv.maxS) lv.maxS = lv.cs;
          }
        } else {
          lv.consecActive = 0;
          if (lv.spoken) {
            lv.cs++;
            if (lv.cs > lv.maxS) lv.maxS = lv.cs;
          }
        }
        const scope = document.getElementById('cd-exam-overlay') || document.getElementById('content-area');
        const bar = scope ? scope.querySelector('#sp-live-level-bar') : null;
        if (bar) bar.style.width = Math.min(100, Math.max(4, Math.round(rms * 420))) + '%';
      }, POLL_MS);
    } catch (e) {}
  }

  function finalizeSpeakingAcousticStats(sp, dur) {
    if (sp && typeof sp._acousticCleanup === 'function') {
      try { sp._acousticCleanup(); } catch (e) {}
      sp._acousticCleanup = null;
    }
    const lv = sp && sp._acousticLive, d = Math.max(0, Number(dur) || 0);
    if (!lv || !lv.t) return { durationSec: d, rawDurationSec: d, activeSpeechSec: 0, hasSpeech: true, speechPct: null, silencePct: null, hesitationPauses: 0, maxSilenceSec: 0, source: 'none' };
    const tickSec = Number(lv.tickSec) > 0 ? Number(lv.tickSec) : 0.05;
    if (Array.isArray(lv.rmsTrace) && lv.rmsTrace.length > 0) {
      const traceEnv = computeRmsTraceEnvelopeBars(lv.rmsTrace, 24, tickSec, { trimSilence: true, clickGuard: true });
      return {
        durationSec: d || traceEnv.durationSec,
        rawDurationSec: d || traceEnv.rawDurationSec,
        activeSpeechSec: traceEnv.activeSpeechSec || 0,
        hasSpeech: Boolean(traceEnv.hasSpeech),
        speechPct: traceEnv.speechPct,
        silencePct: Math.max(0, 100 - traceEnv.speechPct),
        hesitationPauses: traceEnv.hesitationPauses,
        maxSilenceSec: traceEnv.maxSilenceSec,
        source: 'trace'
      };
    }
    const speechPct = Math.round((lv.s / lv.t) * 100);
    return {
      durationSec: d,
      rawDurationSec: d,
      activeSpeechSec: Math.round((lv.s * tickSec) * 10) / 10,
      hasSpeech: Boolean(lv.spoken && speechPct > 0),
      speechPct,
      silencePct: Math.max(0, 100 - speechPct),
      hesitationPauses: lv.pauses,
      maxSilenceSec: Math.round((lv.maxS * tickSec) * 10) / 10,
      source: 'live'
    };
  }

  const SP_ASR_FATAL_ERRORS = new Set(['network', 'not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

  function setSpeakingAsrState(sp, slotKey, status, errorCode) {
    if (!sp) return;
    const st = status || 'idle';
    const ec = errorCode || '';
    sp.asrStatus = st;
    sp.asrErrorCode = ec;
    if (slotKey) {
      if (!sp.asrStatusBySlot) sp.asrStatusBySlot = {};
      if (!sp.asrErrorCodeBySlot) sp.asrErrorCodeBySlot = {};
      sp.asrStatusBySlot[slotKey] = st;
      sp.asrErrorCodeBySlot[slotKey] = ec;
    }
  }

  function getSpeakingSlotAsrState(sp, slotKey) {
    if (!sp) return { status: 'idle', errorCode: '' };
    if (sp.asrStatusBySlot && slotKey && Object.prototype.hasOwnProperty.call(sp.asrStatusBySlot, slotKey)) {
      return {
        status: sp.asrStatusBySlot[slotKey] || 'idle',
        errorCode: (sp.asrErrorCodeBySlot && sp.asrErrorCodeBySlot[slotKey]) || ''
      };
    }
    if (sp.asrStatus && sp.asrStatus !== 'idle' && (sp.isRecording || !sp.recAudioTopicId || sp.recAudioTopicId === slotKey)) {
      return { status: sp.asrStatus, errorCode: sp.asrErrorCode || '' };
    }
    return { status: 'idle', errorCode: '' };
  }

  // =========================================================================
  // V26.4 Pronunciation Assessment Normalizer/Renderer & Verbatim ASR Metrics
  // =========================================================================
  function normalizeSpeakingAssessResult(raw) {
    if (!raw || typeof raw !== 'object' || raw.ok === false) return null;
    const rawScore = raw.score != null ? raw.score : (raw.overallScore != null ? raw.overallScore : (raw.pronunciationScore != null ? raw.pronunciationScore : null));
    const score = rawScore !== null && !isNaN(Number(rawScore))
      ? Math.max(0, Math.min(100, Math.round(Number(rawScore))))
      : 0;
    const speechDetected = raw.speechDetected !== false;
    const rawSug = Number(raw.suggestedRating);
    const suggestedRating = !speechDetected
      ? 0
      : ((rawSug === 1 || rawSug === 2 || rawSug === 3)
        ? rawSug
        : (score >= 82 ? 3 : (score >= 65 ? 2 : 1)));
    const level = !speechDetected ? 'bad' : (suggestedRating === 3 ? 'good' : (suggestedRating === 2 ? 'warn' : 'bad'));
    const verdictRaw = String(raw.verdict || raw.verdictLabel || raw.verdictCn || raw.label || '').trim();
    const verdict = verdictRaw || (!speechDetected ? '未检测到有效人声' : (suggestedRating === 3 ? '发音清晰' : (suggestedRating === 2 ? '略生硬' : '需纠音')));

    const normalizePhone = p => {
      if (!p) return null;
      if (typeof p === 'string') {
        const clean = p.trim();
        if (!clean) return null;
        return { phone: clean, score: null, status: 'bad', weak: true };
      }
      if (typeof p !== 'object') return null;
      const phone = String(p.ipa || p.phone || p.expected || p.symbol || '').trim();
      if (!phone) return null;
      const pScore = (p.score != null && !isNaN(Number(p.score))) ? Math.max(0, Math.min(100, Math.round(Number(p.score)))) : null;
      const stRaw = String(p.status || '').trim().toLowerCase();
      const weak = Boolean(
        p.weak === true ||
        p.ok === false ||
        stRaw === 'bad' || stRaw === 'weak' || stRaw === 'error' || stRaw === 'miss' || stRaw === 'missing' || stRaw === 'substituted' ||
        (pScore !== null && pScore < 70)
      );
      const status = stRaw === 'good' || stRaw === 'ok'
        ? 'good'
        : (stRaw === 'warn' || stRaw === 'fair'
          ? 'warn'
          : (weak ? 'bad' : (pScore !== null ? (pScore >= 80 ? 'good' : (pScore >= 65 ? 'warn' : 'bad')) : 'good')));
      return {
        phone,
        heard: String(p.heard || p.heardAs || p.actual || '').trim(),
        score: pScore,
        status,
        weak: weak || status === 'bad'
      };
    };

    const rawWords = Array.isArray(raw.words) ? raw.words : (Array.isArray(raw.wordScores) ? raw.wordScores : []);
    const words = [];
    const collectedWeakPhones = [];
    const severeWeakPhones = [];
    const pushWeakPhone = (ph, isSevere) => {
      const clean = String(ph || '').trim();
      if (!clean) return;
      const wrapped = (clean.startsWith('/') && clean.endsWith('/')) ? clean : `/${clean.replace(/^\/|\/$/g, '')}/`;
      if (!collectedWeakPhones.includes(wrapped)) collectedWeakPhones.push(wrapped);
      if (isSevere && !severeWeakPhones.includes(wrapped)) severeWeakPhones.push(wrapped);
    };

    for (let i = 0; i < rawWords.length && i < 24; i++) {
      const w = rawWords[i];
      if (!w) continue;
      if (typeof w === 'string') {
        words.push({ word: w, score: score, status: level, phones: [] });
        continue;
      }
      const wordText = String(w.word || w.text || w.target || '').trim();
      if (!wordText) continue;
      const wScore = (w.score != null && !isNaN(Number(w.score))) ? Math.max(0, Math.min(100, Math.round(Number(w.score)))) : null;
      const rawPhones = Array.isArray(w.phones) ? w.phones : (Array.isArray(w.phonemes) ? w.phonemes : []);
      const phones = rawPhones.map(normalizePhone).filter(Boolean);
      phones.forEach(ph => { if (ph.weak) pushWeakPhone(ph.phone, ph.status === 'bad'); });
      const stRaw = String(w.status || '').trim().toLowerCase();
      let wStatus = 'good';
      if (stRaw === 'bad' || stRaw === 'weak' || stRaw === 'miss' || stRaw === 'missing' || stRaw === 'error' || stRaw === 'wrong') wStatus = 'bad';
      else if (stRaw === 'warn' || stRaw === 'fair' || stRaw === 'fuzzy') wStatus = 'warn';
      else if (stRaw === 'good' || stRaw === 'ok' || stRaw === 'pass') wStatus = 'good';
      else if (wScore !== null) wStatus = wScore >= 80 ? 'good' : (wScore >= 65 ? 'warn' : 'bad');
      else if (phones.some(ph => ph.weak)) wStatus = 'bad';
      words.push({
        word: wordText,
        score: wScore,
        status: wStatus,
        ipa: String(w.ipa || w.expectedIpa || '').trim(),
        heardIpa: String(w.heardIpa || w.actualIpa || '').trim(),
        phones
      });
    }

    const rawWeakPhones = Array.isArray(raw.weakPhones)
      ? raw.weakPhones
      : (Array.isArray(raw.weakPhonemes) ? raw.weakPhonemes : []);
    const hasWordLevelPhones = words.some(w => Array.isArray(w.phones) && w.phones.length > 0);
    rawWeakPhones.forEach(item => {
      if (typeof item === 'string') {
        pushWeakPhone(item, !hasWordLevelPhones);
      } else if (item && typeof item === 'object') {
        const stItem = String(item.status || '').trim().toLowerCase();
        const isSev = stItem === 'bad' || stItem === 'error' || stItem === 'miss' || stItem === 'missing' || (!hasWordLevelPhones && stItem !== 'warn' && stItem !== 'fair' && stItem !== 'good' && stItem !== 'ok');
        pushWeakPhone(item.ipa || item.phone || item.expected || item.symbol || '', isSev);
      }
    });

    const rawTips = Array.isArray(raw.tips)
      ? raw.tips
      : (Array.isArray(raw.chineseTips)
        ? raw.chineseTips
        : (typeof raw.tip === 'string' && raw.tip.trim()
          ? [raw.tip.trim()]
          : (typeof raw.feedback === 'string' && raw.feedback.trim() ? [raw.feedback.trim()] : [])));
    const tips = rawTips.map(t => String(t || '').trim()).filter(Boolean).slice(0, 2);

    const isWeak = speechDetected
      ? Boolean(score < 75 || suggestedRating <= 2 || (score < 80 && severeWeakPhones.length > 0))
      : false;
    return {
      ok: true,
      speechDetected,
      score,
      verdict,
      level,
      suggestedRating,
      words,
      weakPhones: collectedWeakPhones.slice(0, 8),
      heardText: String(raw.heardText || raw.recognizedText || raw.transcript || '').trim(),
      tips,
      engine: String(raw.engine || raw.model || '').trim(),
      isWeak
    };
  }

  function renderSpeakingAssessStripHtml(assess, opts) {
    if (!assess || typeof assess !== 'object') return '';
    const o = (opts && typeof opts === 'object') ? opts : {};
    if (assess.status === 'loading') {
      return '<div class="sp-assess-strip is-loading" data-assess-state="loading"><span class="sp-assess-dot" aria-hidden="true"></span><span>本地发音引擎分析音素中…</span></div>';
    }
    if (!assess.ok) return '';
    const isSilent = assess.speechDetected === false;
    const lvl = isSilent ? 'bad' : (assess.level || (assess.suggestedRating === 3 ? 'good' : (assess.suggestedRating === 2 ? 'warn' : 'bad')));
    const sugLabel = assess.suggestedRating === 3 ? '推荐 3' : (assess.suggestedRating === 2 ? '推荐 2' : (assess.suggestedRating === 1 ? '推荐 1' : ''));
    const sugHtml = (!isSilent && sugLabel) ? `<span class="sp-assess-sug-pill">${escapeHtml(sugLabel)}</span>` : '';
    const scoreHtml = !isSilent ? `<span class="sp-assess-score"><strong>${assess.score}</strong>分</span>` : '';
    const wordsHtml = (Array.isArray(assess.words) && assess.words.length)
      ? `<div class="sp-assess-words" aria-label="逐词与音素诊断">${assess.words.slice(0, 12).map(w => {
          const weakPhs = (Array.isArray(w.phones) ? w.phones : []).filter(ph => ph && (ph.weak || ph.status === 'bad' || ph.status === 'warn')).slice(0, 3);
          const phHtml = weakPhs.length
            ? weakPhs.map(ph => {
                const sym = ph.phone.startsWith('/') ? ph.phone : `/${ph.phone}/`;
                const titleStr = ph.heard ? `目标 ${sym}，实听 /${ph.heard.replace(/^\/|\/$/g, '')}/` : `需留意音素 ${sym}`;
                return `<span class="sp-assess-phone is-${escapeHtml(ph.status || 'bad')}" title="${escapeHtml(titleStr)}">${escapeHtml(sym)}</span>`;
              }).join('')
            : '';
          const wTitle = w.score != null ? `${w.word}：${w.score}分` : w.word;
          return `<span class="sp-assess-word is-${escapeHtml(w.status || 'good')}" title="${escapeHtml(wTitle)}"><span class="sp-assess-word-txt">${escapeHtml(w.word)}</span>${phHtml}</span>`;
        }).join('')}</div>`
      : '';
    const hasWordPhones = Boolean(Array.isArray(assess.words) && assess.words.some(w => Array.isArray(w.phones) && w.phones.some(ph => ph && ph.weak)));
    const extraWeakPhonesHtml = (!hasWordPhones && Array.isArray(assess.weakPhones) && assess.weakPhones.length)
      ? `<div class="sp-assess-phones-row"><span class="sp-assess-phones-lbl">重点音素</span>${assess.weakPhones.slice(0, 6).map(ph => `<span class="sp-assess-phone is-bad">${escapeHtml(ph)}</span>`).join('')}</div>`
      : '';
    const tipsHtml = (Array.isArray(assess.tips) && assess.tips.length)
      ? `<div class="sp-assess-tips">${escapeHtml(assess.tips.slice(0, o.compact ? 1 : 2).join(' · '))}</div>`
      : '';
    return `<div class="sp-assess-strip is-${escapeHtml(lvl)}${o.compact ? ' is-compact' : ''}" data-assess-state="ready" data-assess-score="${assess.score}" data-suggested-rating="${assess.suggestedRating}"><div class="sp-assess-head"><span class="sp-assess-badge is-${escapeHtml(lvl)}">${escapeHtml(assess.verdict)}</span>${scoreHtml}${sugHtml}${assess.engine ? `<span class="sp-assess-engine">${escapeHtml(assess.engine)}</span>` : ''}</div>${wordsHtml}${extraWeakPhonesHtml}${tipsHtml}</div>`;
  }

  function computeVerbatimAsrMetrics(asrData, fallbackDurSec) {
    if (!asrData || typeof asrData !== 'object') return null;
    const rawText = String(asrData.verbatimTranscript || asrData.transcript || asrData.text || '').trim();
    const wordsArr = Array.isArray(asrData.words) ? asrData.words : [];
    const cleanSpokenWords = rawText
      ? (rawText.replace(/\[pause[^\]]*\]/gi, ' ').match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g) || [])
      : [];
    let hesitationPauses = (asrData.hesitationPauses != null && !isNaN(Number(asrData.hesitationPauses)))
      ? Math.max(0, Math.round(Number(asrData.hesitationPauses)))
      : null;
    let maxSilenceSec = (asrData.maxSilenceSec != null && !isNaN(Number(asrData.maxSilenceSec)))
      ? Math.max(0, Math.round(Number(asrData.maxSilenceSec) * 10) / 10)
      : null;
    let netWpm = (asrData.netWpm != null && !isNaN(Number(asrData.netWpm)) && Number(asrData.netWpm) > 0)
      ? Math.round(Number(asrData.netWpm))
      : null;
    const rawActiveSec = asrData.activeSpeechSec != null ? asrData.activeSpeechSec : asrData.speechSec;
    let activeSpeechSec = (rawActiveSec != null && !isNaN(Number(rawActiveSec)) && Number(rawActiveSec) > 0)
      ? Math.round(Number(rawActiveSec) * 10) / 10
      : 0;

    if (wordsArr.length >= 2) {
      let calcPauses = 0;
      let calcMaxGap = 0;
      let activeDur = 0;
      let validTimedWords = 0;
      let prevEnd = null;
      for (let i = 0; i < wordsArr.length; i++) {
        const w = wordsArr[i];
        if (!w || typeof w !== 'object') continue;
        const st = Number(w.start);
        const en = Number(w.end);
        if (!isFinite(st) || !isFinite(en) || en < st) continue;
        validTimedWords++;
        activeDur += Math.max(0.04, en - st);
        if (prevEnd !== null) {
          const gap = Math.max(0, st - prevEnd);
          if (gap > calcMaxGap) calcMaxGap = gap;
          if (gap >= 0.9) calcPauses++;
          else activeDur += gap;
        }
        prevEnd = en;
      }
      if (validTimedWords >= 2) {
        if (hesitationPauses === null) hesitationPauses = calcPauses;
        if (maxSilenceSec === null) maxSilenceSec = Math.round(calcMaxGap * 10) / 10;
        if (!activeSpeechSec && activeDur > 0.2) activeSpeechSec = Math.round(activeDur * 10) / 10;
        if (netWpm === null && activeDur >= 1.0 && validTimedWords >= 4) {
          netWpm = Math.round((validTimedWords / activeDur) * 60);
        }
      }
    }

    // Parse explicit [pause Xs] markers if word timestamps were absent
    if (hesitationPauses === null && rawText) {
      let markerPauses = 0;
      let markerMax = 0;
      const pRe = /\[pause\s+([0-9]+(?:\.[0-9]+)?)\s*s?\]/gi;
      let pm;
      while ((pm = pRe.exec(rawText)) !== null) {
        const sec = Number(pm[1]) || 0;
        if (sec >= 0.9) markerPauses++;
        if (sec > markerMax) markerMax = sec;
      }
      if (markerPauses > 0 || markerMax > 0) {
        hesitationPauses = markerPauses;
        if (maxSilenceSec === null) maxSilenceSec = Math.round(markerMax * 10) / 10;
      }
    }

    const totalDur = Number(asrData.durationSec) > 0 ? Number(asrData.durationSec) : (Number(fallbackDurSec) || 0);
    const wordCount = cleanSpokenWords.length;
    const isShortBurstClip = (totalDur > 0 && totalDur < 4.0) || wordCount < 8;
    if (isShortBurstClip) {
      // V26.4 WPM Guard: ultra-short clips (<4s or <8 words) spike burst articulation rate (~300+ WPM);
      // suppress misleading netWpm rather than flashing false "语速偏快" warnings.
      netWpm = null;
    } else if (netWpm === null && wordCount >= 8) {
      const denom = activeSpeechSec >= 2 ? activeSpeechSec : totalDur;
      if (denom >= 4.0) netWpm = Math.round((wordCount / denom) * 60);
    }

    return {
      verbatimTranscript: rawText,
      wordCount,
      netWpm,
      wpmSuppressedShortClip: isShortBurstClip,
      hesitationPauses: hesitationPauses !== null ? hesitationPauses : 0,
      maxSilenceSec: maxSilenceSec !== null ? maxSilenceSec : 0,
      activeSpeechSec,
      durationSec: totalDur,
      words: wordsArr,
      engine: String(asrData.engine || asrData.model || 'local-asr'),
      source: 'local-asr'
    };
  }

  function buildSpeakingAsrHintInfo(status, errorCode, opts) {
    const o = opts || {};
    const isRec = Boolean(o.isRecording);
    if (status === 'local-asr-armed') {
      if (!isRec) return null;
      return {
        tone: 'live',
        badge: '本地离线 ASR 就绪',
        text: '正在录制 16kHz 原声，停止录音后将自动通过局域网本地 ASR 生成原声逐字稿（保留 um/uh 与停顿）。'
      };
    }
    if (status === 'local-asr-loading') {
      return {
        tone: 'live',
        badge: '本地转写中',
        text: '正在调用本地离线 ASR 生成原声逐字稿与词级语速体检…'
      };
    }
    if (status === 'local-asr-ok' && o.hasText && !isRec) {
      return {
        tone: 'good',
        badge: '本地离线逐字稿',
        text: '已由本地离线 ASR 忠实还原原声逐字稿（含 um/uh 与停顿），词块命中与语速体检已自动刷新。'
      };
    }
    if (status === 'local-asr-offline') {
      if (o.hasText && !isRec) return null;
      return {
        tone: 'info',
        badge: '本地转写未就绪',
        text: '本地离线转写未就绪，已保留原声可导出精批。如需本地语速/词块自查，可聚焦下方输入框粘贴或口述英文文本。'
      };
    }
    if (o.hasText && !isRec) return null;
    const asrFallback = typeof getAsrFallbackHint === 'function'
      ? getAsrFallbackHint()
      : '按 Win+H 调用系统语音输入';
    switch (status) {
      case 'network':
        return {
          tone: 'info',
          badge: '离线/网络受限',
          text: isRec
            ? '浏览器实时转写未连上语音服务，.wav 原声正常录制中。'
            : `浏览器实时转写未连上语音服务（.wav 原声已完整录制，AI 考官会直接盲听原声）。如需本地语速/词块自查，聚焦下方输入框${asrFallback}或粘贴英文文本。`
        };
      case 'denied':
        return {
          tone: 'warn',
          badge: '转写权限受限',
          text: isRec
            ? '浏览器未开放实时转写权限，.wav 原声正常录制中。'
            : `浏览器未开放实时转写权限（.wav 原声已完整录制，AI 考官会直接盲听原声）。如需本地自查，可聚焦下方输入框${asrFallback}或粘贴英文文本。`
        };
      case 'unsupported':
        return {
          tone: 'info',
          badge: '无实时转写',
          text: isRec
            ? '当前浏览器不支持实时转写，.wav 原声正常录制中。'
            : `当前浏览器不支持实时转写（.wav 原声录制与 AI 考官盲听不受影响）。如需本地语速/词块自查，可${asrFallback}或粘贴英文文本。`
        };
      case 'no-speech':
        if (isRec) return null;
        return {
          tone: 'info',
          badge: '未捕获到文本',
          text: `本次未捕获到实时转写（.wav 原声已保存，可试听后发给 AI 考官盲听）。如需本地语速/词块自查，可聚焦下方输入框${asrFallback}或粘贴英文文本。`
        };
      case 'error':
        return {
          tone: 'warn',
          badge: '实时转写中断',
          text: isRec
            ? `浏览器实时转写中断${errorCode ? `（${errorCode}）` : ''}，.wav 原声正常录制中。`
            : `浏览器实时转写中断${errorCode ? `（${errorCode}）` : ''}（.wav 原声已保存，AI 考官会直接盲听）。如需本地自查，可${asrFallback}或粘贴英文文本。`
        };
      case 'listening':
        if (!isRec) return null;
        return {
          tone: 'live',
          badge: '实时转写中',
          text: '正在后台尝试实时转写（受网络环境影响，不影响 .wav 原声录制）。'
        };
      default:
        return null;
    }
  }

  function renderSpeakingAsrHintHtml(status, errorCode, opts) {
    const o = opts || {};
    const idAttr = o.id ? ` id="${escapeHtml(o.id)}"` : '';
    const info = buildSpeakingAsrHintInfo(status, errorCode, o);
    if (!info) return o.keepHost ? `<div class="sp-asr-hint"${idAttr} hidden></div>` : '';
    return `<div class="sp-asr-hint is-${escapeHtml(info.tone)}"${idAttr}><span class="sp-asr-pill">${escapeHtml(info.badge)}</span><span class="sp-asr-text">${escapeHtml(info.text)}</span></div>`;
  }

  function updateSpeakingAsrHintDom(sp, slotKey, hostId) {
    if (typeof document === 'undefined' || !sp) return;
    const scope = spScope();
    const el = (scope && typeof scope.querySelector === 'function' ? scope.querySelector(`#${hostId || 'sp-asr-status-hint'}`) : null)
      || document.getElementById(hostId || 'sp-asr-status-hint');
    if (!el) return;
    const st = getSpeakingSlotAsrState(sp, slotKey);
    const hasText = Boolean(sp.transcripts && String(sp.transcripts[slotKey] || '').trim());
    const info = buildSpeakingAsrHintInfo(st.status, st.errorCode, { isRecording: Boolean(sp.isRecording), hasText });
    if (!info) {
      el.className = 'sp-asr-hint';
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.className = `sp-asr-hint is-${info.tone}`;
    el.hidden = false;
    el.innerHTML = `<span class="sp-asr-pill">${escapeHtml(info.badge)}</span><span class="sp-asr-text">${escapeHtml(info.text)}</span>`;
  }

  function resolveCardAiVerbatim(card, slotKey) {
    if (!card || !card.id || typeof getMergedData !== 'function') return '';
    try {
      const merged = getMergedData();
      if (slotKey && typeof resolveSpeakingFeedbackForSlot === 'function') {
        const res = resolveSpeakingFeedbackForSlot(merged, card.id, slotKey, card);
        const fb = res && res.singleFb ? res.singleFb : null;
        return fb ? String(fb.verbatimTranscript || fb.verbatim_transcript || fb.audioTranscript || '').trim() : '';
      }
      if (typeof getExaminerFeedback !== 'function') return '';
      const fb = getExaminerFeedback(merged, card.id, card);
      return fb ? String(fb.verbatimTranscript || fb.verbatim_transcript || fb.audioTranscript || '').trim() : '';
    } catch (e) {
      return '';
    }
  }

  function startSpeakingLiveAsr(sp, slotKey, onUpdate, onStatusChange) {
    if (!sp || !sp.asrEnabled) {
      if (sp) setSpeakingAsrState(sp, slotKey, 'idle', '');
      return;
    }
    if (typeof sp._cancelAsrRestart === 'function') sp._cancelAsrRestart();
    sp._cancelAsrRestart = null;
    sp._flushSpeakingAsr = null;
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) {
      setSpeakingAsrState(sp, slotKey, 'unsupported', 'unsupported');
      if (onStatusChange) onStatusChange('unsupported', 'unsupported');
      updateSpeakingAsrHintDom(sp, slotKey);
      return;
    }
    try {
      const rec = new SR();
      let fin = '';
      let lastInterim = '';
      let fatalStopped = false;
      let restartCount = 0;
      let restartTimer = null;
      let gotResult = false;

      const commitMerged = finalizeInterim => {
        if (finalizeInterim && lastInterim.trim()) {
          fin = [fin, lastInterim.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          lastInterim = '';
        }
        const merged = [fin, lastInterim.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        if (merged) {
          if (!sp.transcripts) sp.transcripts = {};
          if (sp.transcripts[slotKey] !== merged) {
            sp.transcripts[slotKey] = merged;
            if (onUpdate) onUpdate(merged);
          }
        }
        return merged;
      };

      sp._flushSpeakingAsr = () => {
        if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
        return commitMerged(true);
      };
      sp._cancelAsrRestart = () => {
        fatalStopped = true;
        if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
      };

      rec.lang = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = ev => {
        if (sp._speechRec !== rec || !sp.isRecording) return;
        let inter = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0] ? ev.results[i][0].transcript : '';
          if (ev.results[i].isFinal) fin = [fin, t.trim()].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          else inter += t;
        }
        lastInterim = inter.trim();
        const merged = commitMerged(false);
        if (merged) {
          gotResult = true;
          if (sp.asrStatus !== 'ok') {
            setSpeakingAsrState(sp, slotKey, 'ok', '');
            if (onStatusChange) onStatusChange('ok', '');
            updateSpeakingAsrHintDom(sp, slotKey);
          }
        }
      };
      rec.onerror = ev => {
        if (sp._speechRec !== rec) return;
        const code = String((ev && ev.error) || 'error').toLowerCase();
        if (code === 'aborted') {
          if (!sp.isRecording) return;
          fatalStopped = true;
          if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
          if (!gotResult) {
            setSpeakingAsrState(sp, slotKey, 'error', 'aborted');
            if (onStatusChange) onStatusChange('error', 'aborted');
            updateSpeakingAsrHintDom(sp, slotKey);
          }
          return;
        }
        if (code === 'no-speech') {
          if (!gotResult && sp.asrStatus !== 'ok') {
            setSpeakingAsrState(sp, slotKey, 'no-speech', 'no-speech');
            if (onStatusChange) onStatusChange('no-speech', 'no-speech');
          }
          return;
        }
        fatalStopped = true;
        if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
        const nextStatus = code === 'network'
          ? 'network'
          : ((code === 'not-allowed' || code === 'service-not-allowed') ? 'denied' : 'error');
        setSpeakingAsrState(sp, slotKey, nextStatus, code);
        if (onStatusChange) onStatusChange(nextStatus, code);
        updateSpeakingAsrHintDom(sp, slotKey);
      };
      rec.onend = () => {
        commitMerged(true);
        if (!sp.isRecording || sp._speechRec !== rec || fatalStopped) return;
        if (SP_ASR_FATAL_ERRORS.has(sp.asrErrorCode) || restartCount >= 6) {
          fatalStopped = true;
          return;
        }
        restartCount += 1;
        if (restartTimer) clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          restartTimer = null;
          if (sp.isRecording && sp._speechRec === rec && !fatalStopped) {
            try { rec.start(); } catch (e) { fatalStopped = true; }
          }
        }, 250);
      };
      sp._speechRec = rec;
      setSpeakingAsrState(sp, slotKey, 'listening', '');
      updateSpeakingAsrHintDom(sp, slotKey);
      rec.start();
    } catch (e) {
      sp._speechRec = null;
      setSpeakingAsrState(sp, slotKey, 'error', (e && e.name) || 'start-failed');
      if (onStatusChange) onStatusChange(sp.asrStatus, sp.asrErrorCode);
      updateSpeakingAsrHintDom(sp, slotKey);
    }
  }

  const SP_FILLER_RE = [
    ['um/uh/er', /\b(?:um+|uh+|er+|erm+)\b/gi], ['like', /\blike\b/gi], ['actually', /\bactually\b/gi],
    ['you know', /\byou\s+know\b/gi], ['basically', /\bbasically\b/gi]
  ];
  const SP_DISCOURSE_MARKERS = 'honestly|to be honest|that said|on the flip side|by and large|personally|if i had to|when it comes to|for instance|as a result|having said that|in fact|to be fair|generally speaking'.split('|');
  const SP_ESSAY_CLICHES = 'furthermore|moreover|in conclusion|every coin has two sides|with the rapid development of|in a nutshell|nowadays'.split('|');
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

  const SP_IRREG_MAP = {
    be: 'be|am|is|are|was|were|been|being',
    am: 'be|am|is|are|was|were|been|being',
    is: 'be|am|is|are|was|were|been|being',
    are: 'be|am|is|are|was|were|been|being',
    have: 'have|has|had|having',
    do: 'do|does|did|done|doing',
    bring: 'bring|brings|brought|bringing',
    give: 'give|gives|gave|given|giving',
    run: 'run|runs|ran|running',
    wake: 'wake|wakes|woke|woken|waking',
    get: 'get|gets|got|gotten|getting',
    go: 'go|goes|went|gone|going',
    make: 'make|makes|made|making',
    take: 'take|takes|took|taken|taking',
    keep: 'keep|keeps|kept|keeping',
    put: 'put|puts|putting',
    set: 'set|sets|setting',
    find: 'find|finds|found|finding',
    hold: 'hold|holds|held|holding',
    grow: 'grow|grows|grew|grown|growing',
    fall: 'fall|falls|fell|fallen|falling',
    cut: 'cut|cuts|cutting',
    break: 'break|breaks|broke|broken|breaking',
    turn: 'turn|turns|turned|turning',
    lose: 'lose|loses|lost|losing',
    pay: 'pay|pays|paid|paying',
    stick: 'stick|sticks|stuck|sticking',
    come: 'come|comes|came|coming',
    feel: 'feel|feels|felt|feeling',
    build: 'build|builds|built|building',
    spend: 'spend|spends|spent|spending',
    see: 'see|sees|saw|seen|seeing',
    know: 'know|knows|knew|known|knowing',
    think: 'think|thinks|thought|thinking',
    say: 'say|says|said|saying',
    tell: 'tell|tells|told|telling',
    leave: 'leave|leaves|left|leaving',
    begin: 'begin|begins|began|begun|beginning',
    become: 'become|becomes|became|becoming',
    meet: 'meet|meets|met|meeting',
    speak: 'speak|speaks|spoke|spoken|speaking',
    choose: 'choose|chooses|chose|chosen|choosing',
    buy: 'buy|buys|bought|buying',
    catch: 'catch|catches|caught|catching',
    stand: 'stand|stands|stood|standing',
    lead: 'lead|leads|led|leading',
    hear: 'hear|hears|heard|hearing',
    wear: 'wear|wears|wore|worn|wearing',
    hang: 'hang|hangs|hung|hanging',
    blow: 'blow|blows|blew|blown|blowing',
    draw: 'draw|draws|drew|drawn|drawing',
    drive: 'drive|drives|drove|driven|driving',
    eat: 'eat|eats|ate|eaten|eating',
    win: 'win|wins|won|winning',
    write: 'write|writes|wrote|written|writing',
    sit: 'sit|sits|sat|sitting',
    show: 'show|shows|showed|shown|showing',
    bear: 'bear|bears|bore|borne|bearing',
    strike: 'strike|strikes|struck|striking',
    throw: 'throw|throws|threw|thrown|throwing'
  };

  function _expandTranscriptContractions(text) {
    const raw = String(text || '').toLowerCase().replace(/[’‘]/g, "'");
    if (!raw) return '';
    const ppRe = '(?:been|had|got|gotten|done|made|taken|given|come|gone|seen|known|found|kept|run|brought|grown|fallen|broken|turned|held|put|set|cut|left|felt|spent|built|stuck|lost|paid|woken|woke|become|begun|chosen|spoken|tried|started|decided|visited|worked|picked|sorted|figured|carried|complained|changed)';
    return raw
      .replace(/\bi'm\b/g, 'i am')
      .replace(/\b(you|we|they)'re\b/g, '$1 are')
      .replace(new RegExp(`\\b(he|she|it|that|there|here|what|who)'s(?=\\s+${ppRe}\\b)`, 'g'), '$1 has')
      .replace(/\b(he|she|it|that|there|here|what|who)'s\b/g, '$1 is')
      .replace(/\b(i|you|we|they)'ve\b/g, '$1 have')
      .replace(new RegExp(`\\b(i|you|he|she|we|they)'d(?=\\s+(?:${ppRe}|better)\\b)`, 'g'), '$1 had')
      .replace(/\b(i|you|he|she|we|they)'d\b/g, '$1 would')
      .replace(/\b(i|you|he|she|it|we|they|that|there)'ll\b/g, '$1 will')
      .replace(/\bwon't\b/g, 'will not')
      .replace(/\bcan't\b/g, 'can not')
      .replace(/\bcannot\b/g, 'can not')
      .replace(/\bshan't\b/g, 'shall not')
      .replace(/\b(do|does|did|is|are|was|were|have|has|had|could|would|should|must|might|need)n't\b/g, '$1 not')
      .replace(/\blet's\b/g, 'let us');
  }

  function matchPhraseInTranscript(phrase, transcriptLower) {
    const rawPhrase = String(phrase || '').trim().toLowerCase().replace(/[’‘]/g, "'");
    const rawTr = String(transcriptLower || '').toLowerCase().replace(/[’‘]/g, "'");
    if (!rawPhrase || !rawTr) return false;
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expTr = _expandTranscriptContractions(rawTr);
    const testBoth = re => re.test(expTr) || re.test(rawTr);

    // Fast exact hit (supports hyphenated & closed compounds like "easy-going", "easy going", "easygoing" & optional apostrophes)
    const exactPat = esc(rawPhrase).replace(/-/g, '[\\s-]*').replace(/'/g, "'?");
    if (!/[\/….]|\b(?:sth|sb|someone|something|somebody|one's)\b/.test(rawPhrase)) {
      if (testBoth(new RegExp(`\\b${exactPat}\\b`, 'i'))) return true;
    }

    // Normalize dictionary placeholders & ellipsis wildcards into internal markers
    let cleaned = rawPhrase
      .replace(/\s*(?:\u2026|\.{2,})\s*/g, ' __GAP__ ')
      .replace(/\b(?:sb\.?|sth\.?|someone|something|somebody)\s*\/\s*(?:doing\s+(?:sth\.?|something)|sb\.?|sth\.?|someone|something|somebody)\b/g, ' __SLOT__ ')
      .replace(/\bdoing\s+(?:sth\.?|something)\b/g, ' __SLOT__ ')
      .replace(/\b(?:sb\.?|sth\.?|someone|something|somebody)(?:'s)\b/g, " one's ")
      .replace(/\b(?:sb\.?|sth\.?|someone|something|somebody)\b/g, ' __SLOT__ ')
      .replace(/[()[\],;:!?]/g, ' ')
      .replace(/\s*\/\s*/g, '/')
      .replace(/__SLOT__\/__SLOT__/g, '__SLOT__')
      .replace(/(?:__SLOT__\/|\/__SLOT__)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return false;

    // Strip leading/trailing empty slots & gaps; strip trailing dictionary placeholder "to do" -> "to"
    let rawTokens = cleaned.split(' ').filter(Boolean).map(t => t.replace(/^\/+|\/+$/g, '')).filter(Boolean);
    while (rawTokens.length && (rawTokens[0] === '__SLOT__' || rawTokens[0] === '__GAP__')) rawTokens.shift();
    while (rawTokens.length && (rawTokens[rawTokens.length - 1] === '__SLOT__' || rawTokens[rawTokens.length - 1] === '__GAP__')) rawTokens.pop();
    if (rawTokens.length >= 3 && rawTokens[rawTokens.length - 1] === 'do' && rawTokens[rawTokens.length - 2] === 'to') {
      rawTokens.pop();
    }
    // Collapse consecutive __SLOT__ / __GAP__ markers
    const tokens = [];
    for (let i = 0; i < rawTokens.length; i++) {
      const tk = rawTokens[i];
      if ((tk === '__SLOT__' || tk === '__GAP__') && tokens.length && (tokens[tokens.length - 1] === '__SLOT__' || tokens[tokens.length - 1] === '__GAP__')) {
        if (tk === '__GAP__') tokens[tokens.length - 1] = '__GAP__';
        continue;
      }
      tokens.push(tk);
    }
    const contentTokens = tokens.filter(t => t !== '__SLOT__' && t !== '__GAP__');
    if (!contentTokens.length) return false;

    const buildVerbPattern = (word, allowRegular) => {
      if (SP_IRREG_MAP[word]) return `(?:${SP_IRREG_MAP[word]})`;
      if (allowRegular && word.includes('-') && /^[a-z]+(?:-[a-z]+)+$/.test(word)) {
        const parts = word.split('-');
        const head = parts.slice(0, -1).map(p => esc(p)).join('[\\s-]*');
        const tail = buildVerbPattern(parts[parts.length - 1], true);
        return `${head}[\\s-]*${tail}`;
      }
      if (!allowRegular || word.length < 3 || !/^[a-z]+$/.test(word)) {
        return esc(word).replace(/-/g, '[\\s-]*').replace(/'/g, "'?");
      }
      if (/[bcdfghjklmnpqrstvwxz]y$/.test(word)) {
        const stem = esc(word.slice(0, -1));
        return `(?:${stem}(?:y|ies|ied|ying))`;
      }
      if (word.endsWith('e') && !word.endsWith('ee')) {
        const stem = esc(word.slice(0, -1));
        return `(?:${stem}(?:e|es|ed|ing))`;
      }
      const dbl = /[bcdfghjklmnpqrstvwxz][aeiou][bcdfghjklmnpqrstvwxz]$/.test(word) && !/[wxy]$/.test(word)
        ? `|${esc(word)}${word.slice(-1)}(?:ed|ing)`
        : '';
      return `(?:${esc(word)}(?:es|s|ed|d|ing)?${dbl})`;
    };

    const buildTokenPattern = (tok, isVerbPos, isFinalContent) => {
      if (['my', 'your', 'his', 'her', 'our', 'their', "one's"].includes(tok)) {
        return "(?:my|your|his|her|our|their|its|the|[a-z]+'?s)";
      }
      if (tok === 'be' || tok === 'is' || tok === 'are' || tok === 'am') {
        return '(?:be|am|is|are|was|were|been|being)';
      }
      if (tok === "can't") {
        return "(?:can'?t|can\\s+not|cannot)";
      }
      if (tok.includes('/')) {
        const alts = tok.split('/').map(a => a.trim()).filter(Boolean)
          .filter(a => !['sth', 'sb', 'sth.', 'sb.', 'something', 'somebody', 'someone'].includes(a));
        if (!alts.length) return '';
        return `(?:${alts.map(a => buildVerbPattern(a, isVerbPos)).join('|')})`;
      }
      if (isVerbPos) return buildVerbPattern(tok, true);
      if (isFinalContent && tok.length >= 4 && /^[a-z]+$/.test(tok)) {
        if (tok.endsWith('y') && /[bcdfghjklmnpqrstvwxz]y$/.test(tok)) {
          return `(?:${esc(tok)}|${esc(tok.slice(0, -1))}ies)`;
        }
        return `(?:${esc(tok)}(?:es|s)?)`;
      }
      return esc(tok).replace(/-/g, '[\\s-]*').replace(/'/g, "'?");
    };

    // Single content word (e.g. "celebrate", "easy-going", "appreciate")
    if (contentTokens.length === 1) {
      const w0 = contentTokens[0];
      const pat0 = buildTokenPattern(w0, w0.length >= 4 || Boolean(SP_IRREG_MAP[w0]), true);
      return Boolean(pat0) && testBoth(new RegExp(`\\b${pat0}\\b`, 'i'));
    }

    // Multi-word phrase: optional leading article, verb inflection (incl. 2-letter be/go/do),
    // slash expansion, and 0-2 intervening object/adverb units (never crossing sentence punctuation)
    const hasLeadingArt = ['a', 'an', 'the'].includes(tokens[0]) && contentTokens.length >= 3;
    const workTokens = hasLeadingArt ? tokens.slice(1) : tokens.slice();
    const lastContentIdx = (() => {
      for (let i = workTokens.length - 1; i >= 0; i--) {
        if (workTokens[i] !== '__SLOT__' && workTokens[i] !== '__GAP__') return i;
      }
      return workTokens.length - 1;
    })();

    const INTERVENE_UNIT = "(?:a\\s+lot\\s+of|lots\\s+of|plenty\\s+of|a\\s+bit\\s+of|a\\s+couple\\s+of|a\\s+great\\s+deal\\s+of|[a-z']+(?:-[a-z']+)*)";
    const SEP_0_2 = `(?:\\s+${INTERVENE_UNIT}){0,2}\\s+`;
    const SEP_SLOT = `(?:\\s+${INTERVENE_UNIT}){0,4}\\s+`;
    const SEP_GAP = `(?:\\s+(?:[a-z']+(?:-[a-z']+)*[,]*)){0,6}\\s+`;

    let pattern = '';
    let prevWasMarker = false;
    for (let i = 0; i < workTokens.length; i++) {
      const tk = workTokens[i];
      if (tk === '__SLOT__') {
        pattern += SEP_SLOT;
        prevWasMarker = true;
        continue;
      }
      if (tk === '__GAP__') {
        pattern += SEP_GAP;
        prevWasMarker = true;
        continue;
      }
      const isVerbPos = (i === 0) || (i > 0 && workTokens[i - 1] === '__GAP__' && Boolean(SP_IRREG_MAP[tk]));
      const isOptionalMidArt = i > 0 && i < lastContentIdx && (tk === 'a' || tk === 'an');
      const tokPat = buildTokenPattern(tk, isVerbPos, i === lastContentIdx);
      if (!tokPat) continue;
      if (pattern && !prevWasMarker) {
        pattern += isOptionalMidArt ? '(?:\\s+(?:a|an))?' : SEP_0_2;
      }
      if (!isOptionalMidArt) {
        pattern += tokPat;
      }
      prevWasMarker = false;
    }
    if (!pattern) return false;
    const prefix = hasLeadingArt ? '(?:(?:a|an|the)\\s+)?' : '';
    return testBoth(new RegExp(`\\b${prefix}${pattern}\\b`, 'i'));
  }

  function analyzeSpeakingLocalCheck(p) {
    p = p || {};
    const card = p.card || {};
    const part = p.part || detectSpeakingPart(card);
    const spec = getSpeakingTimerSpec(card);
    const transcript = String(p.transcript || '').trim();
    const cleanTranscriptForWords = transcript.replace(/\[pause[^\]]*\]/gi, ' ').replace(/\s+/g, ' ').trim();
    const tLower = cleanTranscriptForWords.toLowerCase();
    const durationSec = Math.max(0, Math.round(Number(p.durationSec) || 0));
    const asrMetrics = (p.asrMetrics && typeof p.asrMetrics === 'object') ? p.asrMetrics : null;
    const rawAcoustic = p.acousticStats || { durationSec, speechPct: null, silencePct: null, hesitationPauses: 0, maxSilenceSec: 0 };
    const acoustic = asrMetrics
      ? {
          ...rawAcoustic,
          hesitationPauses: (rawAcoustic.speechPct === null || rawAcoustic.speechPct === undefined)
            ? Math.max(Number(rawAcoustic.hesitationPauses) || 0, Number(asrMetrics.hesitationPauses) || 0)
            : Number(rawAcoustic.hesitationPauses) || 0,
          maxSilenceSec: (rawAcoustic.speechPct === null || rawAcoustic.speechPct === undefined)
            ? Math.max(Number(rawAcoustic.maxSilenceSec) || 0, Number(asrMetrics.maxSilenceSec) || 0)
            : Number(rawAcoustic.maxSilenceSec) || 0
        }
      : rawAcoustic;
    const words = cleanTranscriptForWords ? (cleanTranscriptForWords.match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g) || []) : [];
    const wordCount = words.length;
    const effWpmDur = (asrMetrics && Number(asrMetrics.durationSec) > 0)
      ? Number(asrMetrics.durationSec)
      : (Number(p.durationSec) || durationSec);
    const suppressShortClipWpm = (effWpmDur > 0 && effWpmDur < 4.0) || wordCount < 8;
    const netWpm = (!suppressShortClipWpm && asrMetrics && Number(asrMetrics.netWpm) > 0)
      ? Math.round(Number(asrMetrics.netWpm))
      : null;
    const wpm = suppressShortClipWpm
      ? null
      : (netWpm !== null ? netWpm : ((wordCount >= 8 && effWpmDur >= 4.0) ? Math.round((wordCount / effWpmDur) * 60) : null));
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
    if (acoustic && acoustic.speechPct !== null && acoustic.speechPct !== undefined) {
      const fl = classifySpeakingFluency(acoustic);
      if (fl) pushC('pause', 'FC', fl.checkStatus, fl.label, fl.detail);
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
    const prQIdx = (typeof p.qIdx === 'number' && !isNaN(p.qIdx))
      ? Math.max(0, Math.floor(p.qIdx))
      : (() => {
          const sm = p.slotKey ? String(p.slotKey).match(/#Q(\d+)$/i) : null;
          return sm ? Math.max(0, Number(sm[1]) - 1) : 0;
        })();
    const resolvedPrTips = typeof resolveSpeakingPronunciationTipsForQuestion === 'function'
      ? resolveSpeakingPronunciationTipsForQuestion(card, prQIdx).matched
      : (Array.isArray(card.pronunciationTips) ? card.pronunciationTips : []);
    const prChecklist = resolvedPrTips.length ? resolvedPrTips : ['注意自然缩略（I\'m / I\'d）与关键词重音。'];
    const issueCnt = checks.filter(c => c.status === 'issue').length;
    const warnCnt = checks.filter(c => c.status === 'warn').length;
    const acousticOnly = durationSec > 0 && wordCount === 0;
    const overallBandHint = (durationSec === 0 && wordCount === 0)
      ? '暂无录音与文本 · 请先录音或输入回答'
      : (shadowAlign
        ? (shadowAlign.accuracyPct >= 85 ? '清晰度优秀 · 发 .wav 给 Antigravity 精批重音语调' : '先重点重读琥珀色词 · 再发 .wav 给 Antigravity 纠音')
        : (acousticOnly
          ? ((acoustic && acoustic.speechPct === 0)
            ? '未检测到有效人声 · 请检查麦克风后重录'
            : (warnCnt >= 1 ? '仅声学体检 · 调整节奏后导出 .wav 给 AI 考官盲听' : '声学节奏良好 · 导出 .wav 发给 AI 考官盲听精批'))
          : (issueCnt ? '发现书面腔/中式表达 · 建议先微调再精批' : (warnCnt >= 2 ? '基础达标 · 优化节奏后发考官精批' : '初步体检良好 · 导出 .wav 发给 Antigravity 精批'))));
    return {
      disclaimer: '本地初步体检（非官方打分）', part, durationSec, targetRange: [spec.targetMinSec, spec.targetMaxSec],
      wordCount, acousticOnly, wpm, netWpm, asrSource: asrMetrics ? (asrMetrics.source || 'local-asr') : '', ttr, acoustic, fillers: { count: fillerTotal, items: fillerItems },
      discourseMarkers, matchedChunks, cliches, chinglishFlags, pastTenseCheck, shadowAlign,
      referenceLabel: p.referenceScript ? `${p.referenceScript.label} (${p.referenceScript.band || '7.0–7.5'})` : '',
      prChecklist, checks, overallBandHint
    };
  }

  function renderLocalPrecheckCardHtml(diag) {
    if (!diag) return '';
    const wc = Number(diag.wordCount) || 0;
    const isAcousticOnly = Boolean(diag.acousticOnly || (diag.durationSec > 0 && wc === 0));
    const durT = diag.durationSec > 0 ? `${diag.durationSec}s` : '—';
    const hasWpm = diag.wpm !== null && diag.wpm !== undefined;
    const wpmT = hasWpm ? `${diag.wpm}` : '—';
    const hasPause = diag.acoustic && diag.acoustic.speechPct !== null && diag.acoustic.speechPct !== undefined;
    const pT = hasPause ? `${diag.acoustic.hesitationPauses}次` : '—';
    const cT = diag.shadowAlign ? `${diag.shadowAlign.accuracyPct}%` : (wc > 0 ? `${(diag.matchedChunks || []).length}个` : '待文本');
    const cLbl = diag.shadowAlign ? '跟读清晰度' : '词块命中';
    const cMuted = !diag.shadowAlign && wc === 0;
    const alignHtml = (diag.shadowAlign && diag.shadowAlign.tokens && diag.shadowAlign.tokens.length)
      ? `<div class="sp-align-strip" title="绿=识别清晰命中；琥珀=漏读或发音听偏">${diag.shadowAlign.tokens.map(t => `<span class="sp-aw sp-aw-${t.status}"${t.heard ? ` title="听成: ${escapeHtml(t.heard)}"` : ''}>${escapeHtml(t.word)}${t.heard ? `<em>→${escapeHtml(t.heard)}</em>` : ''}</span>`).join('')}</div>`
      : '';
    const acousticNoteHtml = isAcousticOnly
      ? '<div class="sp-precheck-note">仅声学体检（未获取到转写文本；导出 .wav 发给 AI 考官盲听精批，或补录文本开启语速/词块自查）</div>'
      : '';
    const checks = Array.isArray(diag.checks) ? diag.checks : [];
    const chkHtml = checks.length
      ? `<div class="sp-check-list">${checks.map(c => `<div class="sp-check-item is-${escapeHtml(c.status)}"><span class="sp-check-dim">${escapeHtml(c.dim)}</span><div class="sp-check-body"><strong>${escapeHtml(c.label)}</strong> · ${escapeHtml(c.detail)}</div></div>`).join('')}</div>`
      : '<div class="sp-faint">录完音或输入文本后自动生成初步体检。</div>';
    const prHtml = (diag.prChecklist && diag.prChecklist.length)
      ? `<div class="sp-pr-check"><span class="sp-check-dim">PR</span><span>自查：${diag.prChecklist.map(t => formatRich(t)).join(' · ')}</span></div>`
      : '';
    const m = (l, v, muted) => `<div class="sp-metric-pill"><span>${l}</span><strong${muted ? ' class="is-muted"' : ''}>${v}</strong></div>`;
    return `<div class="sp-precheck-card" id="sp-local-precheck-card"><div class="sp-precheck-head"><strong style="font-size:12.5px;">🩺 ${escapeHtml(diag.disclaimer || '本地初步体检（非官方打分）')}</strong><span class="sp-precheck-hint">${escapeHtml(diag.overallBandHint || '')}</span></div><div class="sp-precheck-metrics">${m('时长', durT, !(diag.durationSec > 0))}${m('语速 WPM', wpmT, !hasWpm)}${m('停顿&gt;0.9s', pT, !hasPause)}${m(cLbl, cT, cMuted)}</div>${acousticNoteHtml}${alignHtml}${chkHtml}${prHtml}</div>`;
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
    const canSpeak = Boolean(supportsTTS || typeof speakText === 'function');
    if (part === 'P2') {
      const pts = (card.cuePoints && card.cuePoints.length) ? `<div class="ielts-cue-sub">You should say:</div><ul class="cue-list">${card.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>` : '';
      return `<div class="ielts-cue-frame" id="sp-cue-card-frame"><div class="ielts-cue-kicker"><span>IELTS SPEAKING · PART 2 CUE CARD</span>${canSpeak ? `<button type="button" class="btn btn-sm" id="${ttsId}">🔊 考官读题</button>` : ''}</div><div class="ielts-cue-title">${escapeHtml(card.cueCardTitle || card.prompt || card.title)}</div>${pts}</div><div class="cue-card-box" style="background:var(--paper);" id="sp-prep-box"><div class="mini-label">📝 Part 2 · 1 分钟关键词速记（只记 6–8 个关键词，不写整句）</div><textarea class="prep-scratchpad" id="${prepId}" placeholder="只记 6–8 个关键词：When / Where / 细节词 / 感受...">${escapeHtml(sp.prepNotes[card.id] || '')}</textarea></div>`;
    }
    const showText = !sp.blindListen || sp.qTextRevealed || Boolean(o.forceShowText);
    const pills = qs.map((_, qi) => {
      const qk = getSpeakingAudioSlotKey(card, qi);
      const done = Boolean((sp.recordedSlots && sp.recordedSlots[qk]) || (sp.localDiagBySlot && sp.localDiagBySlot[qk]));
      return `<button type="button" class="sp-q-pill ${qi === sp.qIdx ? 'is-active' : ''} ${done ? 'is-done' : ''}" ${qAttr}="${qi}">Q${qi + 1}${done ? ' ✓' : ''}</button>`;
    }).join('');
    const body = !showText
      ? `<div class="sp-blind-console" id="${o.blindConsoleId || 'sp-blind-console'}"><div class="sp-blind-title">🎧 全真盲听考官提问（Q${sp.qIdx + 1} / ${qs.length}）</div><div class="sp-blind-sub">真实考场 ${part} 不展示题干。先点击考官读题，再立即开口作答！</div><div class="sp-row" style="justify-content:center;margin-top:8px;">${canSpeak ? `<button type="button" class="btn btn-primary btn-sm" id="${ttsId}">🔊 考官读本题 (Q${sp.qIdx + 1})</button>` : ''}<button type="button" class="btn btn-sm" id="${peekId}">👁 题干</button></div></div>`
      : `<div class="sp-question-text" id="${o.qTextId || 'sp-question-text'}">Q${sp.qIdx + 1}. ${escapeHtml(activeQ)}</div><div class="sp-row" style="margin-top:8px;">${canSpeak ? `<button type="button" class="btn btn-primary btn-sm" id="${ttsId}">🔊 考官再读一遍</button>` : ''}${!o.hidePeekBtn ? `<button type="button" class="btn btn-sm" id="${peekId}">${sp.blindListen ? '🙈 隐题干' : '🎧 盲听'}</button>` : ''}</div>`;
    const hints = (!o.hideHints && card.cuePoints && card.cuePoints.length)
      ? `<div class="sp-hints-wrap"><button type="button" class="btn btn-sm" id="btn-sp-toggle-hints">${sp.hintsOpen ? '▾ 收起思路提示' : '💡 思路提示（默认折叠）'}</button>${sp.hintsOpen ? `<ul class="cue-list" style="margin-top:6px;">${card.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>` : ''}</div>`
      : '';
    return `<div class="cue-card-box sp-examiner-stage" style="background:var(--canvas);"><div class="sp-between" style="margin-bottom:8px;"><span class="mini-label" style="margin:0;">${escapeHtml(card.part || part)} · ${part === 'P1' ? '30s/题' : '55s/题'}</span><div class="sp-q-stepper" id="sp-q-stepper">${pills}</div></div>${body}${hints}</div>`;
  }

  const spScope = () => document.getElementById('content-area') || document;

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
    const tr = (sp.transcripts && sp.transcripts[slotKey]) || '', trTrim = String(tr).trim();
    const hasSR = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasPrevContent = Boolean(sp.recAudioUrl || trTrim || (sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || (sp.recordedSlots && sp.recordedSlots[slotKey]));
    const startTitle = hasPrevContent
      ? '点击开始新一轮录音并计时（将自动覆盖本题旧录音、转写与本地体检）'
      : '点击开始录音并同步计时（再次点击将自动覆盖本题旧内容）';
    const pBtn = (!sp.isRecording && p2p) ? `<button type="button" class="btn btn-primary btn-sm" id="btn-sp-prep-start">${sp.timerRunning ? '⏸ 暂停速记' : (getSpeakingTimerElapsedSec(sp) > 0 ? '▶ 继续速记' : '⏱️ 开始 1m 速记')}</button>` : '';
    const sBtn = supportsMic ? (!sp.isRecording ? `<button type="button" class="btn ${p2p ? '' : 'btn-primary'} btn-sm" id="${o.startId || 'btn-rec-start'}" title="${escapeHtml(startTitle)}">${p2p ? '🎙️ 跳过准备 · 开录' : '🎙️ 录音并计时'}</button>` : `<button type="button" class="btn btn-sm sp-rec-stop-btn" id="${o.stopId || 'btn-rec-stop'}"><span class="rec-live-dot"></span>⏹ 停止录音并保存 (${formatTimer(sp.recSeconds)})</button>`) : '<span class="sp-faint" title="当前环境浏览器限制麦克风，已切换为「计时 + 文字转写」模式；如需录音请使用本机访问或开启证书安全连接">🎙️ 麦克风受限 · 已切「计时 + 文字转写」</span>';
    const mainFootHtml = o.mainToolHtml || o.extraFootHtml || '';
    const isMultiQSlot = /#Q\d+$/i.test(String(slotKey || ''));
    const qTagMatch = String(slotKey || '').match(/#(Q\d+)$/i);
    const qLabelAttr = qTagMatch ? ` data-sf-qlabel="${escapeHtml(qTagMatch[1].toUpperCase())}"` : '';
    const copyLabel = o.copyLabel || (isMultiQSlot ? '📤 导出本问' : '📤 导出评审包');
    const aiToolsHtml = o.showTools !== false ? `<button type="button" class="btn btn-sm" id="${o.copyId || 'btn-sp-copy-prompt'}" title="一键复制本问纯净听音评审指令 + 自动下载本问 .wav 录音">${copyLabel}</button>${o.topicBtnHtml || ''}<button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(card.id)}" data-sf-mod="speaking" data-sf-slot="${escapeHtml(slotKey)}"${qLabelAttr}>📥 导入评语</button>` : '';
    const toolbarHtml = `<div class="sp-rec-toolbar"><div class="sp-rec-primary">${pBtn}${sBtn}${mainFootHtml}</div>${aiToolsHtml ? `<div class="sp-rec-ai-tools">${aiToolsHtml}</div>` : ''}</div>`;
    const localDiag = o.localDiag !== undefined ? o.localDiag : ((sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || null);
    const diagHtml = localDiag ? renderLocalPrecheckCardHtml(localDiag, card.id) : '';
    const selfCheckOpen = Boolean(sp && sp.localSelfCheckOpen);
    const asrState = getSpeakingSlotAsrState(sp, slotKey);
    const asrHintHtml = renderSpeakingAsrHintHtml(asrState.status, asrState.errorCode, {
      isRecording: Boolean(sp.isRecording),
      hasText: Boolean(trTrim),
      hasAudio: Boolean(sp.recAudioUrl),
      id: o.asrHintId || 'sp-asr-status-hint',
      keepHost: true
    });
    const aiVerbatim = o.aiVerbatim !== undefined ? String(o.aiVerbatim || '').trim() : resolveCardAiVerbatim(card, slotKey);
    const fillAiBtnHtml = (aiVerbatim && !trTrim)
      ? `<button type="button" class="btn btn-accent-soft btn-sm" id="${o.fillAiId || 'btn-sp-fill-ai-verbatim'}" title="将已导入的 AI 考官听音逐字稿填入本地自查区，自动点亮词块并刷新体检">✨ 填入AI逐字稿</button>`
      : '';
    let summaryMeta = '';
    let isCompactToggle = false;
    if (localDiag && Number(localDiag.wordCount) > 0) {
      const segs = [];
      segs.push(localDiag.durationSec > 0 ? `${localDiag.durationSec}s` : `${localDiag.wordCount}词`);
      if (localDiag.wpm !== null && localDiag.wpm !== undefined) segs.push(`${localDiag.wpm} WPM`);
      if (localDiag.shadowAlign) segs.push(`清晰度 ${localDiag.shadowAlign.accuracyPct}%`);
      else segs.push(`命中 ${(localDiag.matchedChunks || []).length}词`);
      summaryMeta = segs.join(' · ');
      isCompactToggle = true;
    } else if (localDiag && localDiag.durationSec > 0) {
      const segs = [`时长 ${localDiag.durationSec}s`];
      if (localDiag.acoustic && localDiag.acoustic.speechPct !== null && localDiag.acoustic.speechPct !== undefined) {
        segs.push(`停顿 ${localDiag.acoustic.hesitationPauses}次`);
      }
      summaryMeta = segs.join(' · ');
    } else if (sp.isRecording) {
      summaryMeta = asrState.status === 'network'
        ? '录音中 · 转写未连网'
        : (asrState.status === 'ok' ? '录音中 · 实时转写' : '录音中');
    } else if (trTrim) {
      const wc = (trTrim.match(/[a-zA-Z]+(?:['’][a-zA-Z]+)?/g) || []).length;
      summaryMeta = wc > 0 ? `${wc}词 · 待体检` : '已有文本';
    } else if (sp.recAudioUrl) {
      const recDur = (sp.recordedSlots && sp.recordedSlots[slotKey] && sp.recordedSlots[slotKey].durationSec) || 0;
      summaryMeta = recDur > 0 ? `时长 ${recDur}s` : '已有录音';
    }
    const asrFallback = typeof getAsrFallbackHint === 'function'
      ? getAsrFallbackHint()
      : '按 Win+H 调用系统语音输入';
    const trPlaceholder = hasSR
      ? `可留空直接导出 .wav 给 AI 考官盲听；若需本地语速/词块自查，可${asrFallback}或粘贴英文回答...`
      : `若需本地语速/词块自查，可${asrFallback}或粘贴英文回答...`;
    const trHtml = o.showTranscript !== false
      ? `<details class="sp-local-selfcheck" id="${o.selfCheckId || 'sp-local-selfcheck-details'}"${selfCheckOpen ? ' open' : ''}><summary class="sp-local-selfcheck-summary"><span class="sp-selfcheck-title">本地转写与体检</span><span class="sp-selfcheck-right">${summaryMeta ? `<span class="sp-selfcheck-meta">${escapeHtml(summaryMeta)}</span>` : ''}<span class="sp-selfcheck-toggle${isCompactToggle ? ' is-compact' : ''}" aria-hidden="true"></span></span></summary><div class="sp-local-selfcheck-body">${asrHintHtml}<div class="sp-transcript-wrap"><textarea class="prep-scratchpad sp-transcript-ta" id="${o.transcriptId || 'sp-transcript-input'}" placeholder="${escapeHtml(trPlaceholder)}">${escapeHtml(tr)}</textarea><div class="sp-between sp-selfcheck-foot"><span class="sp-faint">🔒 仅本地自查，不发给 AI 考官</span><div class="sp-row">${fillAiBtnHtml}<button type="button" class="btn btn-sm" id="${o.checkId || 'btn-sp-run-check'}">🩺 本地体检</button></div></div></div>${diagHtml}</div></details>`
      : '';
    const canLanUpload = canUploadSpeakingRecordingToLan();
    const lanUploadBtnHtml = (canLanUpload && sp.recAudioUrl)
      ? `<button type="button" class="btn btn-accent-soft btn-sm sp-lan-upload-btn" id="${o.uploadLanId || 'btn-rec-upload-lan'}" data-sp-upload-lan="1" data-sp-upload-note="${escapeHtml((card && card.id) || '')}" data-sp-upload-slot="${escapeHtml(slotKey)}" title="直传 16kHz .wav 到电脑 data/personal/recordings/ 供 Antigravity 听音精批">☁️ 传至电脑精批</button>`
      : '';
    const autoUploadToggleHtml = (canLanUpload && o.showTools !== false)
      ? `<label class="sp-auto-upload-toggle" title="录完保存时自动将 16kHz .wav 直传到电脑"><input type="checkbox" id="chk-sp-auto-upload-lan" data-sp-auto-upload-lan="1"${sp.autoUploadLan ? ' checked' : ''}><span>自动传电脑</span></label>`
      : '';
    const audioStripHtml = sp.recAudioUrl
      ? `<div class="sp-audio-strip"><audio id="speak-rec-audio" controls src="${escapeHtml(sp.recAudioUrl)}"></audio><div class="sp-audio-actions"><span class="sp-audio-meta" title="本地离线 16kHz 单声道 WAV 格式">🔒 16kHz WAV</span>${lanUploadBtnHtml}<button type="button" class="btn btn-sm sp-wav-btn" id="${o.wavId || 'btn-rec-wav'}" title="导出 16kHz .wav 发给 AI 考官盲听精批">⬇ .wav</button>${autoUploadToggleHtml}</div></div>`
      : '';
    const slotAcoustic = (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || (localDiag && localDiag.acoustic) || null;
    const slotEnvelope = (sp.envelopeBySlot && sp.envelopeBySlot[slotKey]) || null;
    const visibleFluencyHtml = (!sp.isRecording && slotAcoustic && slotAcoustic.speechPct !== null && slotAcoustic.speechPct !== undefined)
      ? renderSpeakingFluencyStripHtml(slotAcoustic, slotEnvelope, { showDual: false })
      : '';
    const hasEnvBars = Boolean(slotEnvelope && Array.isArray(slotEnvelope.bars) && slotEnvelope.bars.some(v => Number(v) > 0));
    const hasRefBars = Boolean(slotEnvelope && Array.isArray(slotEnvelope.refBars) && slotEnvelope.refBars.length);
    const rhythmHostHtml = (!sp.isRecording && (slotEnvelope || sp.recAudioUrl))
      ? `<div class="sp-rhythm-host" id="sp-rhythm-host">${(hasEnvBars && (hasRefBars || !visibleFluencyHtml)) ? renderDualRhythmBarsHtml(slotEnvelope.bars, hasRefBars ? slotEnvelope.refBars : null, { userDurationSec: slotEnvelope.durationSec || (slotAcoustic && slotAcoustic.durationSec) || 0, refDurationSec: slotEnvelope.refDurationSec || 0, compact: true }) : ''}</div>`
      : '';
    const em = (!sp.recAudioUrl && o.emptyHint) ? `<div class="sp-faint">${o.emptyHint}${o.showTranscript === false ? ' · 🔒 本地 16kHz WAV' : ''}</div>` : '';
    return `<div class="recorder-box is-unified">${toolbarHtml}${sp.isRecording ? '<div class="sp-level-track"><div class="sp-level-bar" id="sp-live-level-bar" style="width:8%"></div></div>' : ''}${sp.recError ? `<div class="rec-fallback">${escapeHtml(sp.recError)}</div>` : ''}${audioStripHtml || em}${visibleFluencyHtml}${rhythmHostHtml}${trHtml}</div>`;
  }

  async function startSpeakingRecordingSession(card, slotKey, opts) {
    const o = opts || {};
    const sp = trainerState.speaking;
    if (sp.isRecording) return;
    const part = detectSpeakingPart(card);
    sp.recError = '';
    // Synchronously unlock shared AudioContext + persistent <audio> inside user gesture BEFORE await getUserMedia (iOS Safari fix)
    unlockSpeakingAudioSynchronously();
    if (typeof spEchoEngine !== 'undefined' && spEchoEngine) {
      if (typeof spEchoEngine.cancelEcho === 'function') spEchoEngine.cancelEcho({ keepAllAudio: true });
      if (typeof spEchoEngine.abortRecord === 'function') spEchoEngine.abortRecord();
      else if (typeof spEchoEngine.isRecording === 'function' && spEchoEngine.isRecording() && typeof spEchoEngine.stopRecord === 'function') {
        spEchoEngine.stopRecord();
      }
    }
    stopSpeakingShadowPlayback(sp, { stopAudio: false });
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
        const rawTrace = (sp._acousticLive && Array.isArray(sp._acousticLive.rmsTrace)) ? sp._acousticLive.rmsTrace.slice() : [];
        const acStats = finalizeSpeakingAcousticStats(sp, sp.recSeconds);
        if (typeof sp._flushSpeakingAsr === 'function') sp._flushSpeakingAsr();
        if (typeof sp._cancelAsrRestart === 'function') sp._cancelAsrRestart();
        sp._flushSpeakingAsr = null;
        sp._cancelAsrRestart = null;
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
          if (!sp.envelopeBySlot) sp.envelopeBySlot = {};
          sp.acousticBySlot[slotKey] = acStats;
          sp.recordedSlots[slotKey] = { durationSec: sp.recSeconds, hasAudio: true };
          const initEnv = computeRmsTraceEnvelopeBars(rawTrace, 24, 0.05, { trimSilence: true, clickGuard: true });
          sp.envelopeBySlot[slotKey] = initEnv;
          const trTxt = (sp.transcripts && sp.transcripts[slotKey]) || '';
          const localAsrAvailable = Boolean(
            typeof isLocalSpeechAssessAvailable === 'function' &&
            isLocalSpeechAssessAvailable() &&
            typeof transcribeSpeakingAudioViaLan === 'function'
          );
          const canDecodePcm = Boolean(
            typeof window !== 'undefined' &&
            (window.AudioContext || window.webkitAudioContext) &&
            typeof blob.arrayBuffer === 'function'
          );
          const shouldRunLocalAsrNow = Boolean(localAsrAvailable && acStats.hasSpeech !== false);
          let localAsrStarted = false;
          let activityLoggedForSession = false;
          const refSc = o.referenceScript || (sp.practiceMode === 'shadow' ? getActiveShadowScript(card, sp) : null);

          const clearStaleLoadingForSlot = () => {
            if (sp.asrStatusBySlot && sp.asrStatusBySlot[slotKey] === 'local-asr-loading') {
              const exTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
              sp.asrStatusBySlot[slotKey] = exTr ? 'ok' : 'idle';
              if (sp.asrErrorCodeBySlot) sp.asrErrorCodeBySlot[slotKey] = '';
            }
          };

          const launchLocalAsr = (preDecodedPcm) => {
            if (localAsrStarted || !localAsrAvailable || sp._recSessionSeq !== myRecSeq) return;
            localAsrStarted = true;
            setSpeakingAsrState(sp, slotKey, 'local-asr-loading', '');
            updateSpeakingAsrHintDom(sp, slotKey);
            const targetList = o.targetPhrases || sp.activePhrases || card.idioms || [];
            const accent = (typeof getTtsAccent === 'function' ? getTtsAccent() : 'en-GB') || 'en-GB';
            const wavConvPromise = (preDecodedPcm && preDecodedPcm.length && typeof encodeAudioBufferToWavBlob === 'function')
              ? Promise.resolve({ blob: encodeAudioBufferToWavBlob(preDecodedPcm, 16000), ext: 'wav', sampleRate: 16000, converted: true })
              : Promise.resolve(convertAudioBlobToWav16k(blob));
            wavConvPromise
              .then(conv => {
                if (sp._recSessionSeq !== myRecSeq) {
                  clearStaleLoadingForSlot();
                  return null;
                }
                const outBlob = (conv && conv.blob) || blob;
                const isWav = Boolean((conv && conv.converted) || /wav/i.test(String((outBlob && outBlob.type) || (blob && blob.type) || '')));
                if (!isWav || !outBlob) {
                  // Skip WAV-only worker POST instead of triggering HTTP 400 on undecodable non-WAV audio
                  const existingTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
                  setSpeakingAsrState(sp, slotKey, existingTr ? 'ok' : 'local-asr-offline', existingTr ? '' : 'wav-convert-failed');
                  updateSpeakingAsrHintDom(sp, slotKey);
                  if ((!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
                  return null;
                }
                return transcribeSpeakingAudioViaLan(outBlob, {
                  accent,
                  preserveDisfluencies: true,
                  targetPhrases: targetList
                });
              })
              .then(asrRes => {
                if (asrRes === null) return;
                if (sp._recSessionSeq !== myRecSeq) {
                  clearStaleLoadingForSlot();
                  return;
                }
                if (asrRes && asrRes.ok) {
                  const metrics = computeVerbatimAsrMetrics(asrRes, sp.recSeconds);
                  const verbatim = metrics ? metrics.verbatimTranscript : '';
                  if (verbatim) {
                    if (!sp.transcripts) sp.transcripts = {};
                    if (!sp.asrMetricsBySlot) sp.asrMetricsBySlot = {};
                    sp.transcripts[slotKey] = verbatim;
                    sp.asrMetricsBySlot[slotKey] = metrics;
                    setSpeakingAsrState(sp, slotKey, 'local-asr-ok', '');
                    if (typeof document !== 'undefined' && o.transcriptId) {
                      const ta = document.getElementById(o.transcriptId);
                      if (ta && document.activeElement !== ta) ta.value = verbatim;
                    }
                    if (o.onTranscriptLive) o.onTranscriptLive(verbatim);
                    const latestAc = (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || acStats;
                    sp.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({
                      card, part, slotKey, qIdx: sp.qIdx, transcript: verbatim,
                      durationSec: sp.recSeconds || (latestAc && latestAc.durationSec) || 0,
                      acousticStats: latestAc,
                      asrMetrics: metrics,
                      targetPhrases: targetList,
                      referenceScript: refSc
                    });
                    if ((!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
                    return;
                  }
                  // Worker responded ok but genuinely detected no spoken words
                  const existingTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
                  setSpeakingAsrState(sp, slotKey, existingTr ? 'ok' : 'no-speech', existingTr ? '' : 'no-speech');
                  updateSpeakingAsrHintDom(sp, slotKey);
                  if ((!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
                  return;
                }
                // Honest offline/503 copy (ZERO error popups; NEVER falsely claim "未捕获到文本")
                const existingTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
                const errCode = String((asrRes && (asrRes.status || asrRes.error)) || 'local-asr-unavailable');
                setSpeakingAsrState(sp, slotKey, existingTr ? 'ok' : 'local-asr-offline', existingTr ? '' : errCode);
                updateSpeakingAsrHintDom(sp, slotKey);
                if ((!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
              })
              .catch(() => {
                if (sp._recSessionSeq !== myRecSeq) {
                  clearStaleLoadingForSlot();
                  return;
                }
                const existingTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
                setSpeakingAsrState(sp, slotKey, existingTr ? 'ok' : 'local-asr-offline', existingTr ? '' : 'local-asr-unavailable');
                updateSpeakingAsrHintDom(sp, slotKey);
              });
          };

          if (shouldRunLocalAsrNow) {
            setSpeakingAsrState(sp, slotKey, 'local-asr-loading', '');
          } else if (String(trTxt).trim()) {
            setSpeakingAsrState(sp, slotKey, 'ok', '');
          } else if (!(localAsrAvailable && canDecodePcm)) {
            const curAsr = getSpeakingSlotAsrState(sp, slotKey);
            if (curAsr.status === 'listening' || curAsr.status === 'idle' || curAsr.status === 'local-asr-armed') {
              const hasSR = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
              if (!hasSR) setSpeakingAsrState(sp, slotKey, 'unsupported', 'unsupported');
              else if (sp.asrEnabled) setSpeakingAsrState(sp, slotKey, 'no-speech', 'no-speech');
            }
          }
          if (o.onTranscriptLive) o.onTranscriptLive(trTxt);
          sp.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({
            card, part, slotKey, qIdx: sp.qIdx, transcript: trTxt, durationSec: sp.recSeconds, acousticStats: acStats,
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
          if (acStats.hasSpeech !== false) {
            activityLoggedForSession = true;
            if (sp.recSeconds >= 10) {
              sp._recExamLoggedKey = `${slotKey}|${sp.recAudioUrl || myRecSeq}`;
              recordTodayActivity(true, 'speaking', Math.max(1, Math.round(sp.recSeconds / 60)), { examDone: true });
            } else {
              recordTodayActivity(true, 'speaking', 1);
            }
          }

          // Non-blocking full-PCM decode -> prefer trimmed full-PCM acoustic stats & fallback speech check if live AnalyserNode was suspended
          if (canDecodePcm) {
            const refText = (refSc && refSc.text && refSc.text.length <= 280) ? refSc.text : '';
            Promise.all([
              decodeBlobToPcm16kMono(blob).then(pcm => ({
                pcm,
                env: (pcm && pcm.length ? computePcmEnvelopeBars(pcm, 24, 16000, { trimSilence: true, clickGuard: true }) : null)
              })).catch(() => ({ pcm: null, env: null })),
              refText ? loadRefRhythmBarsForText(refText).catch(() => null) : Promise.resolve(null)
            ]).then(([pcmPack, refEnv]) => {
              const pcmSamples = pcmPack && pcmPack.pcm;
              const pcmEnv = pcmPack && pcmPack.env;
              if (sp._recSessionSeq !== myRecSeq) {
                clearStaleLoadingForSlot();
                return;
              }
              if (!pcmEnv) {
                // Decode failed & live analyser saw no speech -> finalize honest status if armed
                if (!localAsrStarted && localAsrAvailable) {
                  const curAsrNow = getSpeakingSlotAsrState(sp, slotKey);
                  if (curAsrNow.status === 'local-asr-armed' || curAsrNow.status === 'local-asr-loading') {
                    const exTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
                    setSpeakingAsrState(sp, slotKey, exTr ? 'ok' : 'no-speech', exTr ? '' : 'no-speech');
                    updateSpeakingAsrHintDom(sp, slotKey);
                  }
                }
                return;
              }
              const pcmAcStats = {
                durationSec: pcmEnv.hasSpeech && pcmEnv.durationSec > 0 ? pcmEnv.durationSec : (sp.recSeconds || acStats.durationSec),
                rawDurationSec: pcmEnv.rawDurationSec || sp.recSeconds || acStats.durationSec,
                activeSpeechSec: pcmEnv.activeSpeechSec || 0,
                trimmedDurationSec: pcmEnv.trimmedDurationSec || 0,
                hasSpeech: Boolean(pcmEnv.hasSpeech),
                speechPct: pcmEnv.speechPct,
                silencePct: Math.max(0, 100 - pcmEnv.speechPct),
                hesitationPauses: pcmEnv.hesitationPauses,
                maxSilenceSec: pcmEnv.maxSilenceSec,
                source: 'pcm'
              };
              sp.acousticBySlot[slotKey] = pcmAcStats;
              const mergedEnv = {
                ...pcmEnv,
                refBars: refEnv && Array.isArray(refEnv.bars) ? refEnv.bars : null,
                refDurationSec: refEnv && refEnv.durationSec ? refEnv.durationSec : 0
              };
              sp.envelopeBySlot[slotKey] = mergedEnv;
              if (pcmEnv.hasSpeech && !activityLoggedForSession) {
                activityLoggedForSession = true;
                if (sp.recSeconds >= 10) {
                  sp._recExamLoggedKey = `${slotKey}|${sp.recAudioUrl || myRecSeq}`;
                  recordTodayActivity(true, 'speaking', Math.max(1, Math.round(sp.recSeconds / 60)), { examDone: true });
                } else {
                  recordTodayActivity(true, 'speaking', 1);
                }
              }
              if (pcmEnv.hasSpeech && localAsrAvailable && !localAsrStarted) {
                // Live AnalyserNode had false-silence (e.g. suspended AudioContext), but decoded PCM has genuine speech -> run local ASR now!
                launchLocalAsr(pcmSamples);
              } else if (!pcmEnv.hasSpeech && !localAsrStarted) {
                const curAsrNow = getSpeakingSlotAsrState(sp, slotKey);
                if (curAsrNow.status === 'local-asr-armed' || curAsrNow.status === 'listening') {
                  const exTr = String((sp.transcripts && sp.transcripts[slotKey]) || '').trim();
                  setSpeakingAsrState(sp, slotKey, exTr ? 'ok' : 'no-speech', exTr ? '' : 'no-speech');
                  updateSpeakingAsrHintDom(sp, slotKey);
                }
              }
              const latestTr = (sp.transcripts && sp.transcripts[slotKey]) || '';
              const slotAsrMetrics = (sp.asrMetricsBySlot && sp.asrMetricsBySlot[slotKey]) || null;
              sp.localDiagBySlot[slotKey] = analyzeSpeakingLocalCheck({
                card, part, slotKey, qIdx: sp.qIdx, transcript: latestTr, durationSec: sp.recSeconds || pcmAcStats.durationSec,
                acousticStats: pcmAcStats,
                asrMetrics: slotAsrMetrics,
                targetPhrases: o.targetPhrases || sp.activePhrases || card.idioms || [],
                referenceScript: refSc
              });
              if (typeof document !== 'undefined') {
                const sc = spScope();
                const host = sc && typeof sc.querySelector === 'function' ? sc.querySelector('#sp-rhythm-host') : null;
                if (host && host.isConnected) {
                  host.innerHTML = renderDualRhythmBarsHtml(mergedEnv.bars, mergedEnv.refBars, {
                    userDurationSec: mergedEnv.durationSec || pcmAcStats.durationSec,
                    refDurationSec: mergedEnv.refDurationSec,
                    compact: true
                  });
                }
              }
              if ((!o.isStillActive || o.isStillActive()) && o.onRefresh) o.onRefresh();
            }).catch(() => {});
          }

          // V26.4 Local LAN Verbatim Offline ASR (POST /api/speaking/asr) when configured & live speech detected
          if (shouldRunLocalAsrNow) {
            launchLocalAsr(null);
          }

          // Optional auto-upload to Windows LAN host when toggled on
          if (sp.autoUploadLan && canUploadSpeakingRecordingToLan()) {
            uploadSpeakingSlotToLan(card, slotKey, { blob, silentMissing: true, auto: true });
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
      if (typeof isLocalSpeechAssessAvailable === 'function' && isLocalSpeechAssessAvailable()) {
        setSpeakingAsrState(sp, slotKey, 'local-asr-armed', '');
        updateSpeakingAsrHintDom(sp, slotKey);
      } else {
        startSpeakingLiveAsr(sp, slotKey, txt => {
          const ta = o.transcriptId ? document.getElementById(o.transcriptId) : null;
          if (ta && document.activeElement !== ta) ta.value = txt;
          if (o.onTranscriptLive) o.onTranscriptLive(txt);
        });
      }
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

  async function copySpeakingGradingBundle(card, slotKey, questions, scope) {
    const sp = trainerState.speaking;
    const part = detectSpeakingPart(card);
    const qs = Array.isArray(questions) && questions.length ? questions : parseSpeakingQuestions(card);
    const activeQ = qs[sp.qIdx] || card.prompt || card.title;
    const qaMap = {};
    qs.forEach((_, qi) => {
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

    if (effScope === 'topic' && qs.length > 1) {
      const mergedRes = await buildMergedTopicWavBlob(card, qs);
      const allSlotKey = typeof getSpeakingTopicAllSlotKey === 'function' ? getSpeakingTopicAllSlotKey(card.id) : `${card.id}#ALL`;
      const promptStr = buildSpeakingGradingPrompt(card, sp.prepNotes[card.id] || '', [], {
        part,
        activeQuestion: activeQ,
        allQuestions: qs,
        qIdx: sp.qIdx,
        scope: 'topic',
        slotKey: allSlotKey,
        questionAttempts: qaMap,
        durationSec: mergedRes.totalSec || dur,
        acousticStats: null,
        referenceScript: null,
        mergedTimeline: mergedRes.timeline,
        mergedFilename: mergedRes.filename,
        mergedTotalSec: mergedRes.totalSec
      });
      copyTextToClipboard(promptStr, '');
      if (mergedRes.count >= 1 && mergedRes.blob) {
        downloadBlobFile(mergedRes.blob, mergedRes.filename);
        const qTags = mergedRes.timeline.map(t => t.qTag).join('/');
        showToast(`✅ 已复制整话题指令 + 自动拼接下载 ${mergedRes.filename}（含 ${qTags}，共 ${formatTimer(mergedRes.totalSec)}）！`);
      } else {
        showToast(`📋 已复制整话题 ${qs.length} 问评审指令（当前尚未录音，录完各问再点将自动拼接下载整话题 .wav）`);
      }
      return { scope: 'topic', merged: mergedRes };
    }

    const promptStr = buildSpeakingGradingPrompt(card, sp.prepNotes[card.id] || '', [], {
      part,
      activeQuestion: activeQ,
      allQuestions: qs,
      qIdx: sp.qIdx,
      scope: 'single',
      slotKey,
      questionAttempts: qaMap,
      durationSec: dur,
      acousticStats: (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || null,
      referenceScript: refSc
    });
    copyTextToClipboard(promptStr, '');
    const wavRes = await triggerSpeakingAudioExport(slotKey, { silentMissing: true, silentToast: true });
    const qMatch = String(slotKey || '').match(/#(Q\d+)$/i);
    const qTag = qMatch ? qMatch[1].toUpperCase() : '本题';
    if (wavRes && wavRes.hasAudio) {
      showToast(`✅ 已复制 ${qTag} 评审指令 + 自动下载 ${wavRes.filename}，一起发给 Antigravity 即可！`);
    } else {
      showToast(`📋 已复制 ${qTag} 评审指令（本问尚未录音，录完再点将自动附带 .wav）`);
    }
    return { scope: 'single', wav: wavRes };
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
    const rawPrevCleared = prevLa && prevLa.clearedSlots;
    const isPrevClearedMap = Boolean(rawPrevCleared && typeof rawPrevCleared === 'object' && !Array.isArray(rawPrevCleared));
    const prevClearedMap = isPrevClearedMap ? { ...rawPrevCleared } : null;
    const prevClearedSet = new Set(isPrevClearedMap ? Object.keys(rawPrevCleared) : (Array.isArray(rawPrevCleared) ? rawPrevCleared : []));
    const saveNowIso = getNowIso();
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
        qAttempts[qTag] = { durationSec: rec ? rec.durationSec : 0, transcript: tr, localDiag: dg, ts: saveNowIso };
        prevClearedSet.delete(qTag);
        prevClearedSet.delete(qk);
        if (prevClearedMap) {
          delete prevClearedMap[qTag];
          delete prevClearedMap[qk];
        }
      }
    });
    const actualDur = (sp.recordedSlots && sp.recordedSlots[slotKey] && sp.recordedSlots[slotKey].durationSec)
      || sp.recSeconds
      || getSpeakingTimerElapsedSec(sp);
    const activeTr = (sp.transcripts && sp.transcripts[slotKey]) || '';
    let activeDiag = (sp.localDiagBySlot && sp.localDiagBySlot[slotKey]) || null;
    if (!activeDiag && (activeTr.trim() || actualDur > 0)) {
      activeDiag = analyzeSpeakingLocalCheck({
        card, part, slotKey, qIdx: sp.qIdx, transcript: activeTr, durationSec: actualDur,
        acousticStats: (sp.acousticBySlot && sp.acousticBySlot[slotKey]) || null,
        targetPhrases: sp.activePhrases || card.idioms || []
      });
      if (!sp.localDiagBySlot) sp.localDiagBySlot = {};
      sp.localDiagBySlot[slotKey] = activeDiag;
    }
    const remainingClearedKeys = Array.from(prevClearedSet);
    const nextClearedSlots = isPrevClearedMap
      ? (Object.keys(prevClearedMap).length ? prevClearedMap : null)
      : (remainingClearedKeys.length ? remainingClearedKeys : null);
    const attemptObj = {
      date: getTodayIso(), ts: saveNowIso, part: card.part || part,
      slotKey,
      prepNotes: part === 'P2' ? (sp.prepNotes[card.id] || '') : '',
      transcript: activeTr,
      localDiag: activeDiag,
      questionAttempts: Object.keys(qAttempts).length ? qAttempts : undefined,
      ...(nextClearedSlots ? { clearedSlots: nextClearedSlots } : {}),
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
    if (sp.autoUploadLan && canUploadSpeakingRecordingToLan()) {
      const prevUp = sp.uploadedLanBySlot && sp.uploadedLanBySlot[slotKey];
      const alreadyUploaded = Boolean(prevUp && sp.recAudioUrl && prevUp.recAudioUrl === sp.recAudioUrl);
      if (!alreadyUploaded && (sp.recAudioBlob || (sp.recordedSlots && sp.recordedSlots[slotKey]))) {
        uploadSpeakingSlotToLan(card, slotKey, { silentMissing: true, auto: true });
      }
    }
    if (o.onAfterSave) o.onAfterSave(overall);
    showToast(`已保存本次口语记录（自评 Overall ${overall.toFixed(1)}）！`);
  }

  function buildSpeakingGradingPrompt(card, prepText, _usedPhrasesArr, opts) {
    const o = opts || {}, part = o.part || detectSpeakingPart(card);
    const allQs = Array.isArray(o.allQuestions) && o.allQuestions.length ? o.allQuestions : parseSpeakingQuestions(card);
    const isTopicScope = Boolean(o.scope === 'topic' && allQs.length > 1);
    const allSlotKey = typeof getSpeakingTopicAllSlotKey === 'function' ? getSpeakingTopicAllSlotKey(card.id) : `${card.id}#ALL`;
    const slotKey = o.slotKey || (isTopicScope ? allSlotKey : getSpeakingAudioSlotKey(card, Number(o.qIdx) || 0));
    const fmtAcoustic = (dur, ac) => {
      const sec = Math.round(Number(dur) || (ac && Number(ac.durationSec)) || 0);
      const parts = [];
      if (sec > 0) parts.push(`时长 ${sec}s`);
      if (ac && ac.speechPct !== null && ac.speechPct !== undefined) {
        parts.push(`发声 ${ac.speechPct}%`);
        parts.push(`>0.9s 停顿 ${Number(ac.hesitationPauses) || 0} 次`);
        parts.push(`最长静音 ${Number(ac.maxSilenceSec) || 0}s`);
      }
      return parts.join('，');
    };
    const lines = [
      o.referenceScript
        ? '你是 IELTS Speaking 发音与流利度考官（Band 9.0）。请直接盲听附带的 16kHz `.wav` 原声，绝不受外部转写干扰；先在 `verbatimTranscript` 中忠实还原考生真实开口逐字稿（保留停顿、uh/um、自我修正与真实语法/发音细节），再逐词对照下方「跟读目标例句」，重点诊断发音准确性（元音/辅音/尾音）、连读弱读、重音与意群停顿、语调自然度，给出最关键的 2–3 条具体纠音动作与口语评级。'
        : '你是 IELTS Speaking Band 9.0 考官。请直接盲听附带的 16kHz `.wav` 原声，绝不受外部转写干扰；先在 `verbatimTranscript` 中忠实还原考生真实开口逐字稿（保留停顿、uh/um、自我修正与真实语法/发音细节），再按官方四维（FC/LR/GRA/PR）精准打分、诊断并给出自然口语升格版。',
      '', `【口语题号】：${card.id} (${card.part || part}) · 题位 ${slotKey}`
    ];
    if (o.referenceScript && o.referenceScript.text) {
      lines.push(`【跟读目标例句（${o.referenceScript.label} · ${o.referenceScript.band || '7.0–7.5'}）】：\n${o.referenceScript.text}`);
    }
    if (isTopicScope) {
      lines.push(`【整话题问答（${part} · 共 ${allQs.length} 题）】：`);
      if (Array.isArray(o.mergedTimeline) && o.mergedTimeline.length) {
        const tlSummary = o.mergedTimeline.map(t => `${formatTimer(t.startSec)}–${formatTimer(t.endSec)} ${t.qTag}`).join(' / ');
        lines.push(`【拼接音频时间轴（${o.mergedFilename || `${card.id}_Q1-Q${allQs.length}.wav`} · 题间 1.5s 静音 · 总长 ${formatTimer(o.mergedTotalSec || 0)}）】：${tlSummary}`);
      }
      const tlByTag = {};
      (o.mergedTimeline || []).forEach(t => { if (t && t.qTag) tlByTag[t.qTag] = t; });
      allQs.forEach((q, i) => {
        const qTag = `Q${i + 1}`;
        const tl = tlByTag[qTag];
        const qa = o.questionAttempts && o.questionAttempts[qTag];
        const tlPrefix = tl ? `[${formatTimer(tl.startSec)}–${formatTimer(tl.endSec)}] ` : '';
        lines.push(`- ${qTag}: ${tlPrefix}${q}`);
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

    const jsonSchemaObj = isTopicScope
      ? {
          source: 'Antigravity Examiner',
          scope: 'topic',
          slotKey: allSlotKey,
          verbatimTranscript: 'Faithful verbatim transcript heard directly from the stitched .wav audio (labeled Q1 / Q2 / Q3, preserving pauses and exact wording).',
          overall: 7.0,
          fc: 7.0,
          lr: 7.5,
          gra: 7.0,
          pr: 7.0,
          summary: '整话题核心总评（连贯度、词汇拓展与跨题发挥对比）',
          strengths: ['整话题亮点1'],
          improvements: ['核心提分动作1（含替换例句）'],
          questionBreakdown: allQs.map((_, idx) => ({ q: `Q${idx + 1}`, summary: `Q${idx + 1} 表现简评`, fix: `Q${idx + 1} 一句自然高分改写` })),
          pronunciationFixes: ['纠音词 /IPA/ 与语流标注（如 get‿a lo(t) done）'],
          upgradedAnswer: 'Natural Band 8.0+ spoken highlight version.'
        }
      : {
          source: 'Antigravity Examiner',
          scope: 'single',
          slotKey,
          verbatimTranscript: 'Faithful verbatim transcript heard directly from the .wav audio (preserving pauses, uh/um, self-corrections, and exact wording).',
          overall: 7.0,
          fc: 7.0,
          lr: 7.5,
          gra: 7.0,
          pr: 7.0,
          summary: '核心总评',
          strengths: ['亮点1'],
          improvements: ['提分动作1（含替换例句）'],
          pronunciationFixes: ['纠音词 /IPA/ 与语流标注（如 get‿a lo(t) done）'],
          upgradedAnswer: 'Natural Band 8.0+ spoken version with contractions and idioms.'
        };

    lines.push(
      '', '请返回标准 UTF-8 JSON（直接粘贴回 IELTS Folio「📥 导入评语」将自动归属到对应题位；若涉及发音纠偏 `pronunciationFixes`，请附带 `/IPA/` 音标及通识语流标注：`‿` 连读、弱读 `/ə/`、浊化、失爆）：',
      '```json',
      JSON.stringify(jsonSchemaObj),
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
  function renderExaminerFeedbackCard(topicId, data, compact, modHint, noteObj, fbOpts) {
    const fbo = (fbOpts && typeof fbOpts === 'object') ? fbOpts : {};
    const d = data || (typeof getMergedData === 'function' ? getMergedData() : null);
    const matchedNote = noteObj || (d && Array.isArray(d.notes) ? d.notes.find(n => n && n.id === topicId) : null);
    const fb = fbo.fbOverride !== undefined
      ? fbo.fbOverride
      : ((topicId && typeof getExaminerFeedback === 'function')
        ? getExaminerFeedback(d, topicId, matchedNote)
        : null);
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

    const effScope = fbo.activeScope || fb.scope || (/#ALL$/i.test(String(fb.slotKey || '')) ? 'topic' : 'single');
    const effSlotKey = fbo.slotKey || fb.slotKey || topicId;
    const qm = String(effSlotKey || '').match(/#(Q\d+)$/i);
    const curQLabel = (fbo.qLabel || (qm ? qm[1].toUpperCase() : '')).toUpperCase();
    const qCount = Math.max(2, Number(fbo.questionCount) || (matchedNote ? parseSpeakingQuestions(normalizeSpeakingNoteCard(matchedNote)).length : 0) || 3);
    const allSlotKey = typeof getSpeakingTopicAllSlotKey === 'function' ? getSpeakingTopicAllSlotKey(topicId) : `${topicId}#ALL`;
    const modalSlotAttr = !isWritingFb ? ` data-sf-slot="${escapeHtml(effScope === 'topic' ? allSlotKey : effSlotKey)}" data-sf-scope="${escapeHtml(effScope)}"${curQLabel ? ` data-sf-qlabel="${escapeHtml(curQLabel)}"` : ''}` : '';

    let scopeBadgeHtml = '';
    if (!isWritingFb) {
      if (effScope === 'topic') {
        scopeBadgeHtml = `<span class="sp-fb-scope-badge is-topic">📦 整话题综合评语（Q1–Q${qCount}）</span>`;
      } else if (curQLabel) {
        scopeBadgeHtml = `<span class="sp-fb-scope-badge is-single">🎯 ${escapeHtml(curQLabel)} 单问评语</span>`;
      }
    }

    const qbHtml = (!compact && Array.isArray(fb.questionBreakdown) && fb.questionBreakdown.length) ? `
      <div class="sp-fb-breakdown">
        <div class="mini-label" style="margin-bottom:4px;">逐题拆解与改写</div>
        ${fb.questionBreakdown.map(item => {
          if (!item || typeof item !== 'object') return '';
          const qTag = String(item.q || '').trim().toUpperCase();
          const isCurQ = Boolean(curQLabel && qTag === curQLabel);
          return `
            <div class="sp-fb-qb-item${isCurQ ? ' is-current-q' : ''}">
              <div class="sp-fb-qb-head">
                <span class="sp-fb-qb-tag">${escapeHtml(item.q || 'Q')}${isCurQ ? ' · 当前问' : ''}</span>
                ${item.band ? `<span class="score-chip">Band ${escapeHtml(String(item.band))}</span>` : ''}
              </div>
              ${item.summary ? `<div class="sp-fb-qb-sum">${formatRich(item.summary)}</div>` : ''}
              ${item.fix ? `<div class="sp-fb-qb-fix"><strong>建议改写：</strong>${formatRich(item.fix)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    const prFixesHtml = (!compact && !isWritingFb && Array.isArray(fb.pronunciationFixes) && fb.pronunciationFixes.length) ? `
      <div class="sp-fb-pr-fixes">
        <div class="mini-label" style="color:var(--slate);margin-bottom:3px;">🎵 发音与语流纠偏：</div>
        <ul style="margin-left:18px;font-size:12.5px;line-height:1.6;">
          ${fb.pronunciationFixes.map(it => `<li>${formatRich(typeof it === 'string' ? it : JSON.stringify(it))}</li>`).join('')}
        </ul>
      </div>
    ` : '';

    const titleLabel = isWritingFb ? '📌 写作考官评语参考卡' : '📌 口语考官评语参考卡';
    const verbatim = String(fb.verbatimTranscript || fb.verbatim_transcript || fb.audioTranscript || '').trim();
    return `
      <div class="speaking-ref-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
            <strong style="font-size:13px;color:var(--ochre);">${titleLabel}${fb.source ? ` · ${escapeHtml(fb.source)}` : ''}</strong>
            ${scopeBadgeHtml}
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:11px;color:var(--ink-faint);">${escapeHtml((fb.updatedAt || '').slice(0, 10))}</span>
            <button type="button" class="btn btn-sm" data-open-sf-modal="${escapeHtml(topicId)}" data-sf-mod="${isWritingFb ? 'writing' : 'speaking'}"${modalSlotAttr}>更新批改</button>
          </div>
        </div>
        ${scoreChips ? `<div class="speaking-ref-scores">${scoreChips}</div>` : ''}
        ${fb.summary ? `<div style="line-height:1.6;"><strong>核心诊断：</strong>${formatRich(fb.summary)}</div>` : ''}
        ${qbHtml}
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
        ${prFixesHtml}
        ${(!compact && fb.strengths && fb.strengths.length) ? `
          <div style="font-size:12px;color:var(--accent-deep);">✓ 保持优势：${escapeHtml(fb.strengths.join(' · '))}</div>
        ` : ''}
        ${(!compact && fb.upgradedAnswer) ? `
          <div class="speaking-upgraded-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
              <span class="mini-label" style="margin:0;color:var(--accent-deep);">✨ Band 8.0+ 升格范答</span>
              ${(supportsTTS || typeof speakText === 'function') ? `<button type="button" class="btn btn-sm" data-speak-text="${escapeHtml(fb.upgradedAnswer)}">🔊 整段试听</button>` : ''}
            </div>
            <div class="en-hero sp-model-sents" style="font-size:13.5px;line-height:1.6;">${isWritingFb ? escapeHtml(fb.upgradedAnswer) : renderClickableModelSentencesHtml(fb.upgradedAnswer)}</div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderSpeakingRefHintCard(topicId, data, compact, fbOpts) {
    return renderExaminerFeedbackCard(topicId, data, compact, 'speaking', null, fbOpts);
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

  // Preload latest speaking recording from IndexedDB into Trainer Studio slot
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
        const scope = document.getElementById('content-area') || document;
        const audioEl = scope && typeof scope.querySelector === 'function' ? scope.querySelector('#speak-rec-audio') : null;
        if (audioEl) {
          audioEl.src = sp.recAudioUrl;
        } else if (typeof currentModule !== 'undefined' && currentModule === 'speaking' && typeof currentView !== 'undefined' && currentView === 'train' && typeof renderAll === 'function') {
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

  // Launch Listening wrong-words spelling drill from post-exam / note attempt typos
  function launchListeningWrongWordsDrill(typosList) {
    const items = [];
    const seen = new Set();
    (typosList || []).forEach(t => {
      const w = String((t && (t.expected || t.w)) || (typeof t === 'string' ? t : '')).trim();
      if (!w || seen.has(w.toLowerCase())) return;
      seen.add(w.toLowerCase());
      const resolvedM = (typeof window !== 'undefined' && typeof window.resolveWordMeaningQuick === 'function')
        ? window.resolveWordMeaningQuick('listening', w, { asyncBackfill: true })
        : (typeof getWordMeaning === 'function' ? (getWordMeaning('listening', w) || '') : '');
      const got = t && t.got && t.got !== '(未填)' ? t.got : '';
      items.push({ w, m: resolvedM || '', tip: got ? `曾误拼为：${got}` : '' });
    });
    if (!items.length) {
      if (typeof showToast === 'function') showToast('本场全对，暂无错词需要重拼！');
      return;
    }
    trainerState.listening.source = 'customErrors';
    trainerState.listening.customErrorItems = items;
    if (typeof initListeningQueue === 'function') initListeningQueue(getMergedData());
    if (typeof navigateTo === 'function') navigateTo('listening', 'train', { skipLobby: true });
    if (typeof showToast === 'function') showToast(`已载入本场 ${items.length} 个错词进入盲拼回炉！`);
  }

  // Strip answer-spoiler verdicts from Reading titles while preserving normal parentheticals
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

  // Unified Exam Session Router (delegates all personal note & starter exams into 10-cdielts-exam.js)
  function openExamSession(mod, scope, targetNoteId, replayEntry) {
    if (typeof window !== 'undefined' && typeof window._cdOpenNoteExamSession === 'function') {
      return window._cdOpenNoteExamSession(mod, scope, targetNoteId, replayEntry);
    }
    if (typeof showToast === 'function') {
      showToast('正在初始化统一 CD-IELTS 考场引擎，请稍候重试');
    }
    return false;
  }

  function closeExamSession(opts) {
    if (typeof window !== 'undefined' && window.__CD_IELTS_ENGINE__ && typeof window.__CD_IELTS_ENGINE__.closeExamOverlay === 'function') {
      window.__CD_IELTS_ENGINE__.closeExamOverlay(opts);
    }
    return true;
  }

  // Null-safe backward-compatibility shims for retired legacy exam shell hooks
  function renderExamShell() {
    const root = typeof document !== 'undefined' ? document.getElementById('exam-stage-root') : null;
    if (root) {
      root.style.display = 'none';
      root.innerHTML = '';
    }
  }
  function refreshExamPinnedDrawer() {}
  function hideHighlightPopover() {}

  if (typeof window !== 'undefined') {
    window.isDrillSubQuestionSafe = isDrillSubQuestionSafe;
    window.preloadSpeakingTopicAudio = preloadSpeakingTopicAudio;
    window.launchListeningWrongWordsDrill = launchListeningWrongWordsDrill;
    window.stripReadingTitleSpoiler = stripReadingTitleSpoiler;
    window.openExamSession = openExamSession;
    window.closeExamSession = closeExamSession;
    window.hideHighlightPopover = hideHighlightPopover;
  }
