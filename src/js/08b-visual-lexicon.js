  // =========================================================================
  // 08b-visual-lexicon.js · V26.0 Parametric Cute SVG Visual Lexicon Engine
  // Zero-CORS offline shard loader (./dict/visuals.js), 83-glyph minimalist
  // rounded registry, 6 spatial/semantic archetypes, interactive Dictionary
  // card + lightweight Trainer post-reveal modal.
  // =========================================================================

  const VL_ACCENT_MAP = {
    primary: { stroke: 'var(--accent)', bg: 'var(--accent-bg)', border: 'var(--accent-border)', text: 'var(--accent-deep)' },
    c1:      { stroke: 'var(--slate)',  bg: 'var(--slate-bg)',  border: 'var(--slate-border)',  text: 'var(--slate)' },
    c2:      { stroke: 'var(--plum)',   bg: 'var(--plum-bg)',   border: 'var(--plum-border)',   text: 'var(--plum)' },
    ok:      { stroke: 'var(--accent-deep)', bg: 'var(--accent-bg)', border: 'var(--accent-border)', text: 'var(--accent-deep)' },
    warn:    { stroke: 'var(--ochre)',  bg: 'var(--ochre-bg)',  border: 'var(--ochre-border)',  text: 'var(--ochre)' },
    err:     { stroke: 'var(--clay)',   bg: 'var(--clay-bg)',   border: 'var(--clay-border)',   text: 'var(--clay)' },
    muted:   { stroke: 'var(--ink-muted)', bg: 'var(--subtle)', border: 'var(--line)', text: 'var(--ink-muted)' }
  };

  const VL_ARCHETYPE_LABELS = {
    curve: '趋势曲线',
    scale: '程度尺度',
    scene: '场景图解',
    space: '空间方位',
    matrix: '搭配矩阵',
    flow: '流程因果'
  };

  const VL_FLOW_ROLE_LABELS = {
    before: '先',
    during: '中',
    after: '后',
    cause: '因',
    effect: '果',
    stop: '止',
    start: '始',
    continue: '续',
    reverse: '逆'
  };

  const VL_PHRASAL_IRREG_HEADS = {
    putting: 'put', puts: 'put',
    taking: 'take', took: 'take', taken: 'take', takes: 'take',
    getting: 'get', got: 'get', gotten: 'get', gets: 'get',
    turning: 'turn', turned: 'turn', turns: 'turn',
    going: 'go', went: 'go', gone: 'go', goes: 'go',
    coming: 'come', came: 'come', comes: 'come',
    breaking: 'break', broke: 'break', broken: 'break', breaks: 'break',
    bringing: 'bring', brought: 'bring', brings: 'bring',
    calling: 'call', called: 'call', calls: 'call',
    carrying: 'carry', carried: 'carry', carries: 'carry',
    cutting: 'cut', cuts: 'cut',
    falling: 'fall', fell: 'fall', fallen: 'fall', falls: 'fall',
    giving: 'give', gave: 'give', given: 'give', gives: 'give',
    holding: 'hold', held: 'hold', holds: 'hold',
    keeping: 'keep', kept: 'keep', keeps: 'keep',
    looking: 'look', looked: 'look', looks: 'look',
    making: 'make', made: 'make', makes: 'make',
    passing: 'pass', passed: 'pass', passes: 'pass',
    picking: 'pick', picked: 'pick', picks: 'pick',
    pulling: 'pull', pulled: 'pull', pulls: 'pull',
    running: 'run', ran: 'run', runs: 'run',
    setting: 'set', sets: 'set',
    standing: 'stand', stood: 'stand', stands: 'stand',
    working: 'work', worked: 'work', works: 'work',
    wearing: 'wear', wore: 'wear', worn: 'wear', wears: 'wear',
    wiping: 'wipe', wiped: 'wipe', wipes: 'wipe',
    laying: 'lay', laid: 'lay', lays: 'lay',
    letting: 'let', lets: 'let',
    showing: 'show', showed: 'show', shown: 'show', shows: 'show',
    throwing: 'throw', threw: 'throw', thrown: 'throw', throws: 'throw',
    winding: 'wind', wound: 'wind', winds: 'wind',
    drawing: 'draw', drew: 'draw', drawn: 'draw', draws: 'draw',
    driving: 'drive', drove: 'drive', driven: 'drive', drives: 'drive',
    growing: 'grow', grew: 'grow', grown: 'grow', grows: 'grow',
    leaving: 'leave', left: 'leave', leaves: 'leave',
    paying: 'pay', paid: 'pay', pays: 'pay',
    sending: 'send', sent: 'send', sends: 'send',
    shutting: 'shut', shuts: 'shut',
    sitting: 'sit', sat: 'sit', sits: 'sit',
    speaking: 'speak', spoke: 'speak', spoken: 'speak', speaks: 'speak',
    sticking: 'stick', stuck: 'stick', sticks: 'stick',
    striking: 'strike', struck: 'strike', strikes: 'strike',
    telling: 'tell', told: 'tell', tells: 'tell',
    thinking: 'think', thought: 'think', thinks: 'think',
    writing: 'write', wrote: 'write', written: 'write', writes: 'write'
  };

  // Mirrors Python build_visual_lexicon.py INFLECTION_COLLISION_BLOCKLIST + runtime false-stem guards
  // so suffix stripping (-ed/-er/-ly/-ing/-es/-s) NEVER maps distinct headwords to unrelated roots
  // (e.g. feed -/-> fee, cover -/-> cove, layer -/-> lay, curly -/-> cure).
  const VL_INFLECTION_COLLISION_BLOCKLIST = new Set([
    'found', 'left', 'lay', 'saw', 'fell', 'felt', 'ground', 'bound', 'wound', 'rose',
    'band', 'cord', 'feed', 'need', 'seed', 'weed', 'reed', 'deed', 'heed',
    'bleed', 'breed', 'creed', 'greed', 'speed', 'steed',
    'lead', 'read', 'wind', 'tear', 'bear', 'wear', 'close', 'use',
    'being', 'doing', 'going', 'having',
    'ring', 'sing', 'king', 'wing', 'thing', 'bring', 'spring', 'string',
    'long', 'song', 'strong', 'wrong',
    'even', 'ever', 'over', 'under', 'after', 'other',
    'better', 'best', 'worse', 'worst', 'less', 'least', 'more', 'most',
    'still', 'well', 'just', 'only', 'very', 'quite',
    'mine', 'fine', 'line', 'side', 'wide', 'hide', 'ride',
    'shed', 'bed', 'red', 'fed', 'led', 'aid', 'paid', 'laid', 'said', 'made',
    'mode', 'code', 'node', 'rode',
    'hand', 'land', 'sand', 'bond', 'fond', 'pond', 'fund', 'kind', 'mind',
    'bold', 'cold', 'fold', 'gold', 'hold', 'sold', 'told',
    'card', 'hard', 'ward', 'yard', 'word', 'lord', 'bird', 'herd',
    'axes', 'bases', 'lives', 'leaves',
    // Additional runtime -er / -ly / -ed false-stem guards
    'cover', 'layer', 'curly', 'surly', 'burly', 'early',
    'holly', 'tally', 'rally', 'belly', 'bully', 'folly', 'gully', 'jolly', 'silly',
    'holy', 'ugly', 'ally', 'apply', 'reply', 'imply', 'comply', 'supply', 'rely',
    'shower', 'flower', 'tower', 'power', 'drawer', 'sewer', 'prayer',
    'corner', 'border', 'order', 'number', 'member', 'letter', 'matter', 'butter',
    'manner', 'banner', 'dinner', 'offer', 'differ', 'buffer', 'suffer',
    'liver', 'river', 'lever', 'fever', 'clever', 'never', 'sever', 'hover', 'clover',
    'master', 'foster', 'poster', 'counter', 'former', 'tender', 'render', 'cater',
    'water', 'filter', 'shelter', 'alter', 'meter', 'deter', 'enter', 'center', 'centre',
    'career', 'pioneer', 'peer', 'steer', 'cheer', 'sheer', 'sober', 'fiber', 'fibre',
    'rubber', 'copper', 'pepper', 'proper', 'bother', 'mother', 'father', 'rather',
    'gather', 'weather', 'feather', 'leather', 'together', 'whether', 'either', 'neither',
    'further', 'another', 'sled', 'fled', 'bled', 'bred', 'sped', 'shred', 'tread',
    'dread', 'bread', 'spread', 'thread', 'ahead', 'instead', 'dead', 'head', 'stead'
  ]);

  // Distinct high-frequency phrasal idioms that stripping possessive placeholders
  // (one's / sb's / someone's) MUST NEVER collapse into (e.g. "take one's place" != "take place").
  const VL_PROTECTED_POSSESSIVE_COLLAPSE = new Set([
    'take place',
    'take time',
    'take part',
    'take leave',
    'take turn',
    'in place',
    'out of place',
    'put in place',
    'make way',
    'give way',
    'lose heart',
    'keep time',
    'hold ground',
    'stand ground',
    'give word',
    'keep cool'
  ]);

  const VL_BROWSER_FILTERS = [
    { id: 'all', label: '全部' },
    { id: 'lookalike', label: '形近·象形词' },
    { id: 'curve', label: '趋势曲线' },
    { id: 'scale', label: '程度尺度' },
    { id: 'space', label: '空间方位' },
    { id: 'flow', label: '流程因果' },
    { id: 'scene', label: '场景图解' },
    { id: 'matrix', label: '搭配矩阵' }
  ];

  const VL_BROWSER_PAGE_STEP = 36;

  const vlState = {
    lexicon: null,
    rawLexiconRef: null,
    promise: null,
    failed: false,
    svgUid: 0,
    modalOpen: false,
    modalMode: 'single', // 'single' | 'browser'
    modalPrevFocus: null,
    statsCacheLex: null,
    statsCacheVal: null,
    normIdxLex: null,
    normIdxMap: null,
    searchRowsLex: null,
    searchRows: null,
    packVocabCache: null,
    userVocabCache: null,
    browser: {
      query: '',
      filter: 'all',
      onlyMyVocab: false,
      activeGroupId: '',
      activeWord: '',
      pageLimit: VL_BROWSER_PAGE_STEP
    },
    browserInputTimer: null
  };

  function vlEscXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function vlNum(v, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback == null ? 0 : fallback;
    return Math.round(n * 10) / 10;
  }

  function vlClamp(v, lo, hi, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function vlNormalizeAccent(acc) {
    const k = String(acc || 'primary').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(VL_ACCENT_MAP, k) ? k : 'primary';
  }

  function vlGetAccent(acc) {
    return VL_ACCENT_MAP[vlNormalizeAccent(acc)];
  }

  function vlEstimateTextWidth(str, fontSize, isBold) {
    const s = String(str || '');
    const fs = Math.max(12, Number(fontSize) || 12);
    let w = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const code = s.charCodeAt(i);
      if (code >= 0x2E80) {
        w += fs * 1.04;
      } else if (code === 32) {
        w += fs * 0.34;
      } else if (ch === 'm' || ch === 'w' || ch === 'M' || ch === 'W') {
        w += fs * 0.86;
      } else if (code >= 65 && code <= 90) {
        w += fs * 0.72;
      } else if (ch === 'i' || ch === 'l' || ch === 'j' || ch === 't' || ch === 'I' || ch === '1' || ch === '.' || ch === ',' || ch === ':' || ch === ';' || ch === '\'' || ch === '|' || ch === '!') {
        w += fs * 0.38;
      } else {
        w += fs * 0.60;
      }
    }
    return w * (isBold ? 1.07 : 1.0);
  }

  function vlFitText(str, maxWidth, fontSize, isBold) {
    const s = String(str == null ? '' : str).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    const fs = Math.max(12, Number(fontSize) || 12);
    const limit = Math.max(18, Number(maxWidth) || 60);
    if (vlEstimateTextWidth(s, fs, isBold) <= limit) return s;
    const ell = '…';
    const ellW = vlEstimateTextWidth(ell, fs, isBold);
    let out = '';
    let acc = 0;
    for (let i = 0; i < s.length; i++) {
      const cw = vlEstimateTextWidth(s[i], fs, isBold);
      if (acc + cw + ellW > limit) break;
      out += s[i];
      acc += cw;
    }
    return (out.trimEnd() || s.slice(0, 1)) + ell;
  }

  function vlParseHlSegments(hlStr, fallbackWord) {
    const raw = String(hlStr || '').trim();
    const word = String(fallbackWord || '').trim();
    if (!raw || raw.indexOf('*') < 0) return null;
    if (raw.replace(/\*/g, '').toLowerCase() !== word.toLowerCase()) return null;
    const parts = raw.split('*');
    if (parts.length < 3 || parts.length % 2 === 0) return null;
    const segs = [];
    for (let i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      segs.push({ text: parts[i], hl: i % 2 === 1 });
    }
    return segs.some(s => s.hl) ? segs : null;
  }

  function vlRenderHighlightedWordHtml(item) {
    const w = String((item && item.w) || '').trim();
    const hl = item && item.vis && item.vis.hl;
    const segs = vlParseHlSegments(hl, w);
    if (!segs) return vlEscXml(w);
    return segs.map(s => (s.hl ? `<mark class="vl-hl-char">${vlEscXml(s.text)}</mark>` : vlEscXml(s.text))).join('');
  }

  function vlRenderInlineDiffHtml(diffStr) {
    const escaped = vlEscXml(diffStr);
    if (escaped.indexOf('*') < 0) return escaped;
    return escaped.replace(/\*([^*]+)\*/g, (full, inner) => {
      if (!inner || /^\s|\s$/.test(inner)) return full;
      return `<mark class="vl-hl-char">${inner}</mark>`;
    });
  }

  function vlTokenizeWrappable(str, maxWidth, fontSize, isBold) {
    const s = String(str == null ? '' : str).replace(/\s+/g, ' ').trim();
    if (!s) return [];
    const rawWords = s.split(' ');
    const tokens = [];
    for (let i = 0; i < rawWords.length; i++) {
      const tok = rawWords[i];
      if (!tok) continue;
      if (vlEstimateTextWidth(tok, fontSize, isBold) <= maxWidth || !/[\/\-]/.test(tok)) {
        tokens.push({ text: tok, joinSpace: i > 0 });
      } else {
        const parts = tok.split(/([\/\-])/);
        let firstFrag = true;
        for (let pi = 0; pi < parts.length; pi++) {
          let frag = parts[pi];
          if (!frag) continue;
          if (pi + 1 < parts.length && (parts[pi + 1] === '/' || parts[pi + 1] === '-')) {
            frag += parts[pi + 1];
            pi++;
          }
          tokens.push({ text: frag, joinSpace: i > 0 && firstFrag });
          firstFrag = false;
        }
      }
    }
    return tokens;
  }

  function vlWrapWordLayout(str, maxWidth, reqSize, isBold, maxLines) {
    const s = String(str == null ? '' : str).replace(/\s+/g, ' ').trim();
    const baseFs = Math.max(12, Number(reqSize) || 12);
    const limit = maxWidth ? Math.max(18, Number(maxWidth)) : 9999;
    const capLines = Math.max(1, Number(maxLines) || 1);
    if (!s) return { lines: [''], fontSize: baseFs, lineHeight: Math.round(baseFs * 1.18) };

    if (vlEstimateTextWidth(s, baseFs, isBold) <= limit) {
      return { lines: [s], fontSize: baseFs, lineHeight: Math.round(baseFs * 1.18) };
    }

    const fs = Math.max(12, Math.min(baseFs, 12));
    if (vlEstimateTextWidth(s, fs, isBold) <= limit) {
      return { lines: [s], fontSize: fs, lineHeight: 14 };
    }

    if (capLines <= 1) {
      return { lines: [vlFitText(s, limit, fs, isBold)], fontSize: fs, lineHeight: 14 };
    }

    const tokens = vlTokenizeWrappable(s, limit, fs, isBold);
    if (tokens.length <= 1) {
      return { lines: [vlFitText(s, limit, fs, isBold)], fontSize: fs, lineHeight: 14 };
    }

    const lines = [];
    let cur = '';
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      const sep = (cur && tk.joinSpace) ? ' ' : '';
      const cand = cur + sep + tk.text;
      if (!cur || vlEstimateTextWidth(cand, fs, isBold) <= limit) {
        cur = cand;
      } else if (lines.length + 1 < capLines) {
        lines.push(cur);
        cur = tk.text;
      } else {
        let tail = cur + sep + tk.text;
        for (let j = i + 1; j < tokens.length; j++) {
          tail += (tokens[j].joinSpace ? ' ' : '') + tokens[j].text;
        }
        cur = vlEstimateTextWidth(tail, fs, isBold) <= limit ? tail : vlFitText(tail, limit, fs, isBold);
        break;
      }
    }
    if (cur) lines.push(cur);
    return { lines, fontSize: fs, lineHeight: 14 };
  }

  function vlBuildHlMask(segs, wordLen) {
    if (!segs) return null;
    const mask = new Array(wordLen);
    let pos = 0;
    for (let si = 0; si < segs.length; si++) {
      const seg = segs[si];
      for (let ci = 0; ci < seg.text.length && pos < wordLen; ci++) {
        mask[pos++] = Boolean(seg.hl);
      }
    }
    return mask;
  }

  function vlRenderLineWithHl(lineText, startPos, hlMask, hlFill) {
    if (!hlMask) return vlEscXml(lineText);
    let out = '';
    let buf = '';
    let curHl = false;
    const flush = () => {
      if (!buf) return;
      out += curHl
        ? `<tspan fill="${hlFill}" font-weight="900" text-decoration="underline">${vlEscXml(buf)}</tspan>`
        : vlEscXml(buf);
      buf = '';
    };
    for (let i = 0; i < lineText.length; i++) {
      const ch = lineText[i];
      const isEll = ch === '…' && (startPos + i >= hlMask.length);
      const flag = !isEll && Boolean(hlMask[startPos + i]);
      if (i > 0 && flag !== curHl) flush();
      curHl = flag;
      buf += ch;
    }
    flush();
    return out;
  }

  function vlWordTextEl(x, y, item, opts) {
    const o = opts || {};
    const w = String((item && item.w) || '').replace(/\s+/g, ' ').trim();
    const hl = item && item.vis && item.vis.hl;
    const segs = vlParseHlSegments(hl, w);
    const bold = Boolean(o.bold);
    const anchor = o.anchor || 'middle';
    const fill = o.fill || 'var(--ink)';
    const weight = o.weight || (bold ? '700' : '500');
    const family = o.family || 'var(--font-en)';
    const hlFill = o.hlFill || vlGetAccent(item && item.vis && item.vis.accent).stroke;
    const layout = vlWrapWordLayout(w, o.maxW, o.size, bold, o.maxLines || 1);
    const lines = layout.lines;
    const fs = layout.fontSize;
    const lh = o.lineHeight ? Number(o.lineHeight) : layout.lineHeight;
    const hlMask = vlBuildHlMask(segs, w.length);

    if (lines.length <= 1) {
      const single = lines[0] || '';
      const inner = vlRenderLineWithHl(single, 0, hlMask, hlFill);
      return `<text x="${vlNum(x)}" y="${vlNum(y)}" text-anchor="${anchor}" font-size="${vlNum(fs)}" font-weight="${weight}" font-family="${vlEscXml(family)}" fill="${fill}">${inner}</text>`;
    }

    const yStart = o.valign === 'center'
      ? (Number(y) - ((lines.length - 1) * lh) / 2)
      : Number(y);
    let cursor = 0;
    let linesSvg = '';
    for (let li = 0; li < lines.length; li++) {
      const lt = lines[li];
      while (cursor < w.length && w[cursor] === ' ') cursor++;
      const lineStart = cursor;
      cursor += lt.endsWith('…') ? Math.max(0, lt.length - 1) : lt.length;
      const inner = vlRenderLineWithHl(lt, lineStart, hlMask, hlFill);
      linesSvg += `<tspan x="${vlNum(x)}"${li > 0 ? ` dy="${vlNum(lh)}"` : ''}>${inner}</tspan>`;
    }
    return `<text x="${vlNum(x)}" y="${vlNum(yStart)}" text-anchor="${anchor}" font-size="${vlNum(fs)}" font-weight="${weight}" font-family="${vlEscXml(family)}" fill="${fill}">${linesSvg}</text>`;
  }

  function vlTextEl(x, y, text, opts) {
    const o = opts || {};
    const fs = Math.max(12, Number(o.size) || 12);
    const bold = Boolean(o.bold);
    const txt = o.maxW ? vlFitText(text, o.maxW, fs, bold) : String(text == null ? '' : text);
    const anchor = o.anchor || 'middle';
    const fill = o.fill || 'var(--ink)';
    const weight = o.weight || (bold ? '700' : '500');
    const family = o.family || 'var(--font-en)';
    return `<text x="${vlNum(x)}" y="${vlNum(y)}" text-anchor="${anchor}" font-size="${vlNum(fs)}" font-weight="${weight}" font-family="${vlEscXml(family)}" fill="${fill}">${vlEscXml(txt)}</text>`;
  }

  function vlBuildMarkerDefs(uid, accentsList) {
    const seen = new Set();
    const list = ['muted'];
    if (Array.isArray(accentsList)) {
      for (let i = 0; i < accentsList.length; i++) {
        list.push(vlNormalizeAccent(accentsList[i]));
      }
    } else {
      list.push('primary', 'c1', 'c2', 'ok', 'warn', 'err');
    }
    let defs = '';
    for (let i = 0; i < list.length; i++) {
      const accKey = vlNormalizeAccent(list[i]);
      if (seen.has(accKey)) continue;
      seen.add(accKey);
      const col = VL_ACCENT_MAP[accKey].stroke;
      defs += `<marker id="vl-arr-${uid}-${accKey}" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse" markerUnits="strokeWidth">` +
        `<path d="M 2.2 2 L 7.8 5 L 2.2 8" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
        `</marker>`;
    }
    return `<defs>${defs}</defs>`;
  }

  function vlMarkerUrl(uid, accKey) {
    return `url(#vl-arr-${uid}-${vlNormalizeAccent(accKey)})`;
  }

  // =========================================================================
  // Shared 83-Glyph Minimalist Rounded Cute Registry (0..64 coordinate space)
  // Zero triangle polygons; directional arrows use unified tangent markers.
  // =========================================================================
  const VL_GLYPH_BUILDERS = {
    // ---- Eyes (5) ----
    'eye-glance': (c, bg, m) =>
      `<path d="M12 32 Q32 16 52 32 Q32 48 12 32 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<circle cx="40" cy="31" r="6.5" fill="var(--ink)"/>` +
      `<circle cx="42.2" cy="28.8" r="2.1" fill="var(--paper)"/>` +
      `<path d="M48 18 L57 14" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round" marker-end="${m}"/>` +
      `<path d="M16 18 Q22 14 28 16" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.65"/>`,

    'eye-stare': (c, bg) =>
      `<ellipse cx="32" cy="32" rx="20" ry="15" fill="${bg}" stroke="${c}" stroke-width="2.6"/>` +
      `<circle cx="32" cy="32" r="9" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="2"/>` +
      `<circle cx="32" cy="32" r="5" fill="var(--ink)"/>` +
      `<circle cx="34.2" cy="29.6" r="2" fill="var(--paper)"/>` +
      `<circle cx="30" cy="34.5" r="1.1" fill="var(--paper)"/>` +
      `<path d="M16 14 L20 18 M32 10 L32 15 M48 14 L44 18" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,

    'eye-peer': (c, bg) =>
      `<path d="M10 34 Q32 23 54 34 Q32 43 10 34 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<circle cx="33" cy="34" r="5" fill="var(--ink)"/>` +
      `<circle cx="34.6" cy="32.4" r="1.6" fill="var(--paper)"/>` +
      `<path d="M13 24 Q24 20 34 23" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<circle cx="49" cy="18" r="5" fill="var(--paper)" stroke="${c}" stroke-width="2"/>` +
      `<path d="M53 22 L58 27" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,

    'eye-gaze': (c, bg) =>
      `<path d="M12 35 Q32 20 52 35 Q32 49 12 35 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<circle cx="32" cy="33" r="6.8" fill="var(--ink)"/>` +
      `<circle cx="34.5" cy="30.2" r="2.2" fill="var(--paper)"/>` +
      `<path d="M46 16 L48 11 L50 16 L55 18 L50 20 L48 25 L46 20 L41 18 Z" fill="var(--ochre)" opacity="0.85"/>` +
      `<circle cx="17" cy="18" r="2.4" fill="${c}" opacity="0.5"/>`,

    'eye-scan': (c, bg, m) =>
      `<rect x="11" y="13" width="42" height="38" rx="8" fill="${bg}" stroke="${c}" stroke-width="2.2"/>` +
      `<path d="M18 23 H46 M18 32 H40 M18 41 H46" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.45"/>` +
      `<path d="M16 30 L49 30" stroke="${c}" stroke-width="2.6" stroke-linecap="round" marker-end="${m}"/>` +
      `<circle cx="20" cy="30" r="2.5" fill="${c}"/>`,

    // ---- Mouth / Speech (4) ----
    'mouth-whisper': (c, bg) =>
      `<circle cx="24" cy="34" r="13" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<circle cx="21" cy="31" r="2" fill="var(--ink)"/>` +
      `<circle cx="27" cy="38" r="2.3" fill="var(--ink)"/>` +
      `<path d="M40 31 Q44 34 40 37" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 3"/>` +
      `<path d="M46 27 Q52 34 46 41" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 3" opacity="0.65"/>`,

    'mouth-speak': (c, bg) =>
      `<path d="M12 16 H44 A8 8 0 0 1 52 24 V36 A8 8 0 0 1 44 44 H26 L16 52 V44 H12 A8 8 0 0 1 12 28 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M20 27 H42 M20 35 H35" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,

    'mouth-shout': (c, bg) =>
      `<path d="M12 28 L28 24 L42 15 V49 L28 40 L12 36 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M48 24 L56 18 M49 32 L58 32 M48 40 L56 46" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M19 38 L22 48" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,

    'mouth-argue': (c, bg) =>
      `<rect x="9" y="13" width="25" height="19" rx="7" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M16 22 H27" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>` +
      `<rect x="30" y="32" width="25" height="19" rx="7" fill="var(--clay-bg)" stroke="var(--clay)" stroke-width="2.3"/>` +
      `<path d="M37 41 H48" stroke="var(--clay)" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M35 16 L39 20 L36 23 L40 27" fill="none" stroke="var(--ochre)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,

    // ---- Brain / Mind (4) ----
    'brain-idea': (c, bg) =>
      `<path d="M22 36 C17 31 18 20 26 16 C30 14 34 14 38 16 C46 20 47 31 42 36 C39 39 38 42 38 44 H26 C26 42 25 39 22 36 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M27 49 H37 M29 53 H35" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M32 7 V11 M13 18 L16 20 M51 18 L48 20" stroke="var(--ochre)" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M29 31 Q32 25 35 31" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>`,

    'brain-memory': (c, bg) =>
      `<path d="M20 42 C13 42 11 33 16 29 C15 21 23 15 31 18 C36 13 48 16 49 25 C55 28 54 40 46 42 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<circle cx="32" cy="30" r="7" fill="var(--paper)" stroke="${c}" stroke-width="2"/>` +
      `<path d="M32 26 V30 L35 32" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle cx="22" cy="49" r="3" fill="${bg}" stroke="${c}" stroke-width="1.8"/>` +
      `<circle cx="16" cy="54" r="2" fill="${c}" opacity="0.6"/>`,

    'brain-focus': (c, bg) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<circle cx="32" cy="32" r="12" fill="var(--paper)" stroke="${c}" stroke-width="2.1"/>` +
      `<circle cx="32" cy="32" r="4.5" fill="${c}"/>` +
      `<path d="M32 7 V15 M32 49 V57 M7 32 H15 M49 32 H57" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,

    'brain-doubt': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M25 25 C25 19 39 19 39 26 C39 30 32 31 32 36" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>` +
      `<circle cx="32" cy="44" r="2.6" fill="${c}"/>`,

    // ---- Faces / Emotions (7) ----
    'face-happy': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M21 28 Q24 24 27 28 M37 28 Q40 24 43 28" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>` +
      `<circle cx="19" cy="34" r="3" fill="var(--clay)" opacity="0.32"/>` +
      `<circle cx="45" cy="34" r="3" fill="var(--clay)" opacity="0.32"/>` +
      `<path d="M23 37 Q32 46 41 37" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/>`,

    'face-sad': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<circle cx="24" cy="28" r="2.5" fill="var(--ink)"/>` +
      `<circle cx="40" cy="28" r="2.5" fill="var(--ink)"/>` +
      `<path d="M24 42 Q32 35 40 42" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M44 31 C44 31 48 36 48 39 A4 4 0 0 1 40 39 C40 36 44 31 44 31 Z" fill="var(--slate)" opacity="0.7"/>`,

    'face-angry': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M19 23 L28 27 M45 23 L36 27" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round"/>` +
      `<circle cx="24" cy="30" r="2.5" fill="var(--ink)"/>` +
      `<circle cx="40" cy="30" r="2.5" fill="var(--ink)"/>` +
      `<path d="M24 42 Q32 37 40 42" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>` +
      `<path d="M46 14 L50 18 M50 14 L46 18" stroke="var(--clay)" stroke-width="2.2" stroke-linecap="round"/>`,

    'face-calm': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M20 29 Q24 32 28 29 M36 29 Q40 32 44 29" fill="none" stroke="var(--ink)" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M26 39 Q32 42 38 39" fill="none" stroke="var(--ink)" stroke-width="2.3" stroke-linecap="round"/>` +
      `<circle cx="19" cy="35" r="2.6" fill="${c}" opacity="0.22"/>` +
      `<circle cx="45" cy="35" r="2.6" fill="${c}" opacity="0.22"/>`,

    'face-worry': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M19 25 Q24 22 27 24 M45 25 Q40 22 37 24" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>` +
      `<circle cx="24" cy="30" r="2.4" fill="var(--ink)"/>` +
      `<circle cx="40" cy="30" r="2.4" fill="var(--ink)"/>` +
      `<path d="M23 41 Q27.5 38 32 41 Q36.5 44 41 41" fill="none" stroke="var(--ink)" stroke-width="2.3" stroke-linecap="round"/>`,

    'face-surprise': (c, bg) =>
      `<circle cx="32" cy="32" r="21" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<circle cx="24" cy="27" r="3" fill="var(--ink)"/>` +
      `<circle cx="25" cy="26" r="1" fill="var(--paper)"/>` +
      `<circle cx="40" cy="27" r="3" fill="var(--ink)"/>` +
      `<circle cx="41" cy="26" r="1" fill="var(--paper)"/>` +
      `<ellipse cx="32" cy="40" rx="4.5" ry="5.5" fill="var(--paper)" stroke="var(--ink)" stroke-width="2.3"/>`,

    'face-sweat-load': (c, bg) =>
      `<circle cx="30" cy="35" r="18" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M22 33 L26 35 L22 37 M38 33 L34 35 L38 37" fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M25 43 Q30 40 35 43" fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/>` +
      `<path d="M49 16 C49 16 54 22 54 25 A5 5 0 0 1 44 25 C44 22 49 16 49 16 Z" fill="var(--slate-bg)" stroke="var(--slate)" stroke-width="2"/>` +
      `<rect x="14" y="10" width="28" height="8" rx="4" fill="var(--ochre-bg)" stroke="var(--ochre)" stroke-width="2"/>`,

    // ---- Walking / Motion (5) ----
    'walk-stroll': (c, bg) =>
      `<circle cx="33" cy="15" r="5.5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M32 21 L30 37 M31 26 L23 33 M31 26 L40 32 M30 37 L24 52 M30 37 L38 52" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M14 54 Q32 51 50 54" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.45"/>`,

    'walk-stride': (c, bg, m) =>
      `<circle cx="35" cy="14" r="5.5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M33 20 L29 35 M32 25 L44 29 M31 25 L20 30 M29 35 L16 51 M29 35 L46 51" fill="none" stroke="${c}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M16 56 L50 56" stroke="${c}" stroke-width="2.2" stroke-linecap="round" marker-end="${m}"/>`,

    'walk-wander': (c, bg, m) =>
      `<path d="M12 46 C18 28 28 52 36 30 C42 15 48 28 52 20" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="4 4" marker-end="${m}"/>` +
      `<circle cx="12" cy="46" r="4" fill="${bg}" stroke="${c}" stroke-width="2.2"/>` +
      `<circle cx="34" cy="34" r="3" fill="${c}" opacity="0.5"/>`,

    'walk-rush': (c, bg) =>
      `<circle cx="42" cy="15" r="5.2" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M39 20 L31 35 M37 24 L49 26 M35 25 L24 27 M31 35 L20 49 M31 35 L46 47" fill="none" stroke="${c}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M9 22 H20 M7 31 H17 M10 40 H18" stroke="${c}" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>`,

    'walk-tiptoe': (c, bg) =>
      `<circle cx="32" cy="15" r="5.2" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M32 21 L32 36 M32 26 L23 23 M32 26 L41 23 M32 36 L27 49 L29 53 M32 36 L37 49 L39 53" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle cx="29" cy="55" r="1.8" fill="${c}" opacity="0.6"/>` +
      `<circle cx="39" cy="55" r="1.8" fill="${c}" opacity="0.6"/>`,

    // ---- Hands (7) ----
    'hand-grab': (c, bg) =>
      `<rect x="19" y="25" width="26" height="24" rx="10" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M22 25 V17 A3 3 0 0 1 28 17 V25 M29 25 V15 A3 3 0 0 1 35 15 V25 M36 25 V17 A3 3 0 0 1 42 17 V25" fill="var(--paper)" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M24 36 H40" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,

    'hand-hold': (c, bg) =>
      `<circle cx="32" cy="24" r="9" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M13 38 C16 47 24 51 32 51 C40 51 48 47 51 38" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>` +
      `<path d="M13 38 L20 35 M51 38 L44 35" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,

    'hand-give': (c, bg, m) =>
      `<rect x="24" y="13" width="16" height="14" rx="4" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M32 13 V27 M24 20 H40" stroke="${c}" stroke-width="1.8"/>` +
      `<path d="M12 42 H38 C43 42 46 39 48 36" fill="none" stroke="${c}" stroke-width="2.7" stroke-linecap="round"/>` +
      `<path d="M16 49 L44 49" stroke="${c}" stroke-width="2.2" stroke-linecap="round" marker-end="${m}"/>`,

    'hand-push': (c, bg, m) =>
      `<rect x="42" y="15" width="12" height="34" rx="4" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M12 32 H34" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>` +
      `<circle cx="14" cy="32" r="4" fill="${bg}" stroke="${c}" stroke-width="2.2"/>`,

    'hand-pull': (c, bg, m) =>
      `<rect x="40" y="18" width="14" height="28" rx="5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M38 32 H14" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>` +
      `<path d="M47 26 V38" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`,

    'hand-point': (c, bg, m) =>
      `<circle cx="48" cy="24" r="6" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<circle cx="48" cy="24" r="2.2" fill="${c}"/>` +
      `<path d="M14 42 L39 29" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>` +
      `<rect x="10" y="38" width="14" height="12" rx="6" fill="${bg}" stroke="${c}" stroke-width="2.2"/>`,

    'hand-drop': (c, bg, m) =>
      `<path d="M18 16 H46" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M32 22 V44" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="3 3" marker-end="${m}"/>` +
      `<circle cx="32" cy="51" r="5" fill="${bg}" stroke="${c}" stroke-width="2.3"/>`,

    // ---- Calendar / Clock (6) ----
    'cal-postpone': (c, bg, m) =>
      `<rect x="10" y="16" width="36" height="34" rx="7" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M10 25 H46 M20 11 V19 M36 11 V19" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M22 37 H52" stroke="${c}" stroke-width="2.6" stroke-linecap="round" marker-end="${m}"/>`,

    'cal-cancel': (c, bg) =>
      `<rect x="12" y="15" width="40" height="36" rx="7" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M12 24 H52 M22 10 V18 M42 10 V18" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M25 32 L39 44 M39 32 L25 44" stroke="var(--clay)" stroke-width="2.8" stroke-linecap="round"/>`,

    'cal-deadline': (c, bg) =>
      `<rect x="12" y="15" width="40" height="36" rx="7" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M12 24 H52 M22 10 V18 M42 10 V18" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M32 30 V39" stroke="var(--clay)" stroke-width="2.8" stroke-linecap="round"/>` +
      `<circle cx="32" cy="45" r="2.2" fill="var(--clay)"/>`,

    'clock-fast': (c, bg) =>
      `<circle cx="36" cy="33" r="18" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M36 22 V33 L44 37" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M7 24 H16 M5 33 H14 M8 42 H16" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>`,

    'clock-slow': (c, bg) =>
      `<circle cx="32" cy="33" r="19" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M32 23 V33 L26 38" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M24 10 H40" stroke="${c}" stroke-width="2.3" stroke-linecap="round" opacity="0.6"/>`,

    'clock-repeat': (c, bg, m) =>
      `<circle cx="32" cy="32" r="13" fill="${bg}"/>` +
      `<path d="M47 26 A17 17 0 1 0 46 41" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" marker-end="${m}"/>` +
      `<path d="M32 25 V32 L37 35" fill="none" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>`,

    // ---- Arrows / Spatial Vectors (13) ----
    'arrow-up': (c, bg, m) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}"/>` +
      `<path d="M32 48 V16" stroke="${c}" stroke-width="3" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-down': (c, bg, m) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}"/>` +
      `<path d="M32 16 V48" stroke="${c}" stroke-width="3" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-right': (c, bg, m) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}"/>` +
      `<path d="M16 32 H48" stroke="${c}" stroke-width="3" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-left': (c, bg, m) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}"/>` +
      `<path d="M48 32 H16" stroke="${c}" stroke-width="3" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-split': (c, bg, m) =>
      `<circle cx="14" cy="32" r="4" fill="${bg}" stroke="${c}" stroke-width="2.2"/>` +
      `<path d="M18 32 H30 Q36 32 41 22 L49 17" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" marker-end="${m}"/>` +
      `<path d="M28 32 Q36 32 41 42 L49 47" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-merge': (c, bg, m) =>
      `<path d="M13 18 Q24 18 30 32" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M13 46 Q24 46 30 32" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M30 32 H51" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>` +
      `<circle cx="30" cy="32" r="4" fill="${bg}" stroke="${c}" stroke-width="2.2"/>`,

    'arrow-loop': (c, bg, m) =>
      `<circle cx="32" cy="32" r="18" fill="${bg}" opacity="0.65"/>` +
      `<path d="M46 24 A16 16 0 1 0 47 39" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-bounce': (c, bg, m) =>
      `<path d="M10 49 H54" stroke="${c}" stroke-width="2.2" stroke-linecap="round" opacity="0.45"/>` +
      `<path d="M13 20 Q22 48 30 47 Q38 46 49 19" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>` +
      `<circle cx="30" cy="47" r="3.5" fill="${bg}" stroke="${c}" stroke-width="2"/>`,

    'arrow-cross': (c, bg, m) =>
      `<rect x="24" y="24" width="16" height="16" rx="4" fill="${bg}"/>` +
      `<path d="M14 48 L48 16" stroke="${c}" stroke-width="2.7" stroke-linecap="round" marker-end="${m}"/>` +
      `<path d="M14 16 L48 48" stroke="${c}" stroke-width="2.7" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-through': (c, bg, m) =>
      `<rect x="27" y="13" width="10" height="38" rx="5" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M11 32 H25" stroke="${c}" stroke-width="2.7" stroke-linecap="round"/>` +
      `<path d="M37 32 H53" stroke="${c}" stroke-width="2.7" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-around': (c, bg, m) =>
      `<circle cx="32" cy="36" r="10" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M12 40 C12 16 50 14 52 38" fill="none" stroke="${c}" stroke-width="2.7" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-away': (c, bg, m) =>
      `<circle cx="17" cy="45" r="7" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M25 38 L50 16" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>`,

    'arrow-back': (c, bg, m) =>
      `<path d="M18 44 H40 A11 11 0 0 0 40 22 H17" fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" marker-end="${m}"/>` +
      `<circle cx="18" cy="44" r="3.5" fill="${bg}" stroke="${c}" stroke-width="2"/>`,

    // ---- Nature / Weather (11) ----
    'flame-lit': (c, bg) =>
      `<path d="M32 10 C42 22 48 31 46 41 C45 49 39 54 32 54 C25 54 19 49 18 41 C16 31 23 23 27 17 C27 22 30 24 31 20 C32 16 32 10 32 10 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M32 34 C36 39 37 44 35 48 C34 50 30 50 29 48 C27 44 28 39 32 34 Z" fill="var(--ochre)" opacity="0.65"/>`,

    'flame-out': (c, bg) =>
      `<path d="M22 47 C22 40 27 36 32 36 C37 36 42 40 42 47 C42 51 38 54 32 54 C26 54 22 51 22 47 Z" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M26 30 Q22 23 28 17 M36 28 Q40 21 34 14" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3 3" opacity="0.7"/>` +
      `<path d="M18 52 L46 20" stroke="var(--clay)" stroke-width="2.5" stroke-linecap="round"/>`,

    'water-drop': (c, bg) =>
      `<path d="M32 11 C32 11 49 29 49 40 A17 17 0 0 1 15 40 C15 29 32 11 32 11 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M24 38 A8 8 0 0 0 30 47" fill="none" stroke="var(--paper)" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>`,

    'water-wave': (c, bg) =>
      `<rect x="10" y="18" width="44" height="30" rx="12" fill="${bg}"/>` +
      `<path d="M11 28 Q18 21 25 28 T39 28 T53 28" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M11 39 Q18 32 25 39 T39 39 T53 39" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" opacity="0.75"/>`,

    'cloud-fog': (c, bg) =>
      `<path d="M18 35 H46 A9 9 0 0 0 46 19 A12 12 0 0 0 23 17 A8 8 0 0 0 18 35 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M14 43 H48 M20 50 H44" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="6 4"/>`,

    'cloud-rain': (c, bg) =>
      `<path d="M18 34 H46 A9 9 0 0 0 46 18 A12 12 0 0 0 23 16 A8 8 0 0 0 18 34 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M22 41 L19 50 M32 41 L29 52 M42 41 L39 50" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`,

    'sun-bright': (c, bg) =>
      `<circle cx="32" cy="32" r="12" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M32 10 V15 M32 49 V54 M10 32 H15 M49 32 H54 M16 16 L20 20 M44 44 L48 48 M48 16 L44 20 M20 44 L16 48" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`,

    'star-shine': (c, bg) =>
      `<path d="M32 10 L37 25 L53 32 L37 39 L32 54 L27 39 L11 32 L27 25 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<circle cx="48" cy="16" r="2.6" fill="var(--ochre)"/>`,

    'leaf-sprout': (c, bg) =>
      `<path d="M32 53 V28" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M32 34 C20 34 15 24 18 16 C28 16 33 23 32 34 Z" fill="${bg}" stroke="${c}" stroke-width="2.3" stroke-linejoin="round"/>` +
      `<path d="M32 29 C43 29 49 20 46 13 C37 13 32 19 32 29 Z" fill="${bg}" stroke="${c}" stroke-width="2.3" stroke-linejoin="round"/>` +
      `<path d="M22 53 H42" stroke="${c}" stroke-width="2.2" stroke-linecap="round" opacity="0.5"/>`,

    'tree-forest': (c, bg) =>
      `<circle cx="24" cy="29" r="12" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<circle cx="40" cy="31" r="11" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<circle cx="32" cy="21" r="11" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M32 39 V53 M24 41 V53 M40 42 V53 M16 53 H48" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`,

    'mountain-peak': (c, bg) =>
      `<path d="M9 50 L27 17 L40 40 L46 31 L56 50 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M22 26 L27 29 L32 26" fill="none" stroke="var(--paper)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,

    // ---- Objects / Concepts (21) ----
    'shield-guard': (c, bg) =>
      `<path d="M32 11 L50 18 V32 C50 43 42 50 32 54 C22 50 14 43 14 32 V18 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M25 32 L30 37 L40 26" fill="none" stroke="${c}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>`,

    'heart-care': (c, bg) =>
      `<path d="M32 51 C18 41 12 33 12 24 C12 17 17.5 13 23.5 13 C27.5 13 30.5 15 32 18.5 C33.5 15 36.5 13 40.5 13 C46.5 13 52 17 52 24 C52 33 46 41 32 51 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M20 22 A4 4 0 0 1 24 19" fill="none" stroke="var(--paper)" stroke-width="2.2" stroke-linecap="round"/>`,

    'wave-ease': (c, bg) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}"/>` +
      `<path d="M13 29 Q22 21 32 29 T51 29" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M15 38 Q23 32 32 38 T49 38" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>`,

    'pen-note': (c, bg) =>
      `<rect x="13" y="12" width="32" height="40" rx="6" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M20 23 H36 M20 31 H32 M20 39 H28" stroke="${c}" stroke-width="2.1" stroke-linecap="round"/>` +
      `<path d="M37 45 L51 31 L55 35 L41 49 L35 51 Z" fill="var(--paper)" stroke="${c}" stroke-width="2.2" stroke-linejoin="round"/>`,

    'book-read': (c, bg) =>
      `<path d="M11 18 C18 15 26 16 32 21 C38 16 46 15 53 18 V47 C46 44 38 45 32 49 C26 45 18 44 11 47 Z" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M32 21 V49" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,

    'magnifier': (c, bg) =>
      `<circle cx="28" cy="28" r="14" fill="${bg}" stroke="${c}" stroke-width="2.6"/>` +
      `<path d="M39 39 L52 52" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/>` +
      `<path d="M22 24 A6 6 0 0 1 28 19" fill="none" stroke="var(--paper)" stroke-width="2.2" stroke-linecap="round"/>`,

    'coin-money': (c, bg) =>
      `<circle cx="32" cy="32" r="19" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<circle cx="32" cy="32" r="13.5" fill="none" stroke="${c}" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.7"/>` +
      `<path d="M32 21 V43 M37 26 C35 23 27 23 27 28 C27 32 37 32 37 37 C37 41 29 41 27 38" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,

    'scale-balance': (c, bg) =>
      `<path d="M32 14 V50 M22 50 H42 M14 23 H50" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M16 23 L11 36 H25 L20 23" fill="${bg}" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>` +
      `<path d="M44 23 L39 36 H53 L48 23" fill="${bg}" stroke="${c}" stroke-width="2.1" stroke-linejoin="round"/>` +
      `<circle cx="32" cy="23" r="3" fill="${c}"/>`,

    'lock-closed': (c, bg) =>
      `<path d="M22 28 V21 A10 10 0 0 1 42 21 V28" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<rect x="16" y="28" width="32" height="24" rx="7" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<circle cx="32" cy="38" r="3" fill="${c}"/>` +
      `<path d="M32 41 V46" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`,

    'key-open': (c, bg) =>
      `<circle cx="22" cy="32" r="10" fill="${bg}" stroke="${c}" stroke-width="2.6"/>` +
      `<circle cx="22" cy="32" r="3.5" fill="var(--paper)" stroke="${c}" stroke-width="2"/>` +
      `<path d="M32 32 H53 M44 32 V39 M50 32 V37" stroke="${c}" stroke-width="2.7" stroke-linecap="round"/>`,

    'gear-work': (c, bg) =>
      `<circle cx="32" cy="32" r="14" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<circle cx="32" cy="32" r="5.5" fill="var(--paper)" stroke="${c}" stroke-width="2.3"/>` +
      `<path d="M32 11 V17 M32 47 V53 M11 32 H17 M47 32 H53 M17 17 L21 21 M43 43 L47 47 M47 17 L43 21 M21 43 L17 47" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,

    'bridge-link': (c, bg) =>
      `<path d="M10 42 H54" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<path d="M14 42 Q32 16 50 42" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M20 42 V51 M44 42 V51 M32 29 V42" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/>`,

    'door-enter': (c, bg, m) =>
      `<rect x="24" y="12" width="26" height="40" rx="5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<circle cx="44" cy="32" r="2.2" fill="${c}"/>` +
      `<path d="M10 32 H34" stroke="${c}" stroke-width="2.7" stroke-linecap="round" marker-end="${m}"/>`,

    'house-home': (c, bg) =>
      `<path d="M12 31 L32 14 L52 31" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M17 28 V50 H47 V28" fill="${bg}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<rect x="27" y="37" width="10" height="13" rx="3" fill="var(--paper)" stroke="${c}" stroke-width="2"/>`,

    'building-city': (c, bg) =>
      `<rect x="12" y="24" width="16" height="28" rx="4" fill="${bg}" stroke="${c}" stroke-width="2.3"/>` +
      `<rect x="28" y="13" width="22" height="39" rx="4" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M18 32 H22 M18 40 H22 M34 22 H44 M34 30 H44 M34 38 H44" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`,

    'road-path': (c, bg) =>
      `<path d="M22 12 L11 52 H53 L42 12 Z" fill="${bg}" stroke="${c}" stroke-width="2.3" stroke-linejoin="round"/>` +
      `<path d="M32 18 V25 M32 32 V40 M32 46 V50" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`,

    'car-move': (c, bg) =>
      `<path d="M14 36 L19 23 H43 L49 36 Z" fill="${bg}" stroke="${c}" stroke-width="2.3" stroke-linejoin="round"/>` +
      `<rect x="11" y="35" width="42" height="11" rx="5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<circle cx="21" cy="48" r="4.5" fill="var(--paper)" stroke="${c}" stroke-width="2.4"/>` +
      `<circle cx="43" cy="48" r="4.5" fill="var(--paper)" stroke="${c}" stroke-width="2.4"/>`,

    'warning-alert': (c, bg) =>
      `<path d="M32 12 L53 49 H11 Z" fill="${bg}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<path d="M32 25 V37" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>` +
      `<circle cx="32" cy="43" r="2.2" fill="${c}"/>`,

    'check-ok': (c, bg) =>
      `<circle cx="32" cy="32" r="20" fill="${bg}" stroke="${c}" stroke-width="2.5"/>` +
      `<path d="M22 33 L29 40 L43 24" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,

    'cut-scissors': (c, bg) =>
      `<circle cx="20" cy="44" r="6.5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<circle cx="44" cy="44" r="6.5" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M24 39 L44 15 M40 39 L20 15" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<circle cx="32" cy="29" r="2.2" fill="${c}"/>`,

    'box-pack': (c, bg) =>
      `<rect x="13" y="21" width="38" height="30" rx="6" fill="${bg}" stroke="${c}" stroke-width="2.4"/>` +
      `<path d="M13 28 H51 M26 21 V35 H38 V21" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="M20 14 L26 21 M44 14 L38 21" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`
  };

  function vlRenderGlyph(glyphId, accentKey, uid) {
    const k = String(glyphId || '').trim();
    const acc = vlGetAccent(accentKey);
    const mUrl = vlMarkerUrl(uid, accentKey);
    const fn = VL_GLYPH_BUILDERS[k] || VL_GLYPH_BUILDERS['star-shine'];
    return fn(acc.stroke, acc.bg, mUrl);
  }

  function vlWrapHit(item, isActive, innerSvg) {
    const wAttr = vlEscXml(item && item.w ? item.w : '');
    const cls = isActive ? 'vl-hit is-active' : 'vl-hit';
    return `<g class="${cls}" data-vl-select-word="${wAttr}" role="button" tabindex="0" aria-label="${wAttr}">${innerSvg}</g>`;
  }

  // =========================================================================
  // Archetype 1 · `curve` (14 trend shapes in dedicated non-overlapping lanes)
  // =========================================================================
  function vlBuildCurvePath(shape, level, x0, x1, strokeCol) {
    const lv = vlClamp(level, 10, 100, 55);
    const t = (lv - 10) / 90; // 0..1
    const yOf = pct => vlNum(132 - vlClamp(pct, 0.04, 0.98, 0.5) * 96);
    const dx = x1 - x0;
    const xm = vlNum((x0 + x1) / 2);
    const x25 = vlNum(x0 + dx * 0.25);
    const x35 = vlNum(x0 + dx * 0.35);
    const x40 = vlNum(x0 + dx * 0.40);
    const x55 = vlNum(x0 + dx * 0.55);
    const x65 = vlNum(x0 + dx * 0.65);
    const x75 = vlNum(x0 + dx * 0.75);
    const sh = String(shape || 'gentle_up').trim().toLowerCase();
    let d = '';
    let sx = x0;
    let sy = yOf(0.2);
    let extra = '';

    if (sh === 'gentle_up') {
      sy = yOf(0.18);
      const ey = yOf(Math.max(0.32, 0.24 + t * 0.66));
      d = `M ${vlNum(x0)} ${sy} C ${x35} ${vlNum(sy - 4)} ${x65} ${vlNum(ey + 6)} ${vlNum(x1)} ${ey}`;
    } else if (sh === 'step_up') {
      sy = yOf(0.14);
      const yM = yOf(0.18 + t * 0.36);
      const ey = yOf(Math.max(0.36, 0.24 + t * 0.72));
      d = `M ${vlNum(x0)} ${sy} H ${x35} L ${x40} ${yM} H ${x65} L ${x75} ${ey} H ${vlNum(x1)}`;
    } else if (sh === 'surge_up') {
      sy = yOf(0.14);
      const ey = yOf(Math.max(0.55, 0.30 + t * 0.68));
      d = `M ${vlNum(x0)} ${sy} C ${x55} ${sy} ${x65} ${vlNum(ey + 18)} ${vlNum(x1)} ${ey}`;
    } else if (sh === 'soar_up') {
      sy = yOf(0.08);
      const ey = yOf(Math.max(0.76, 0.32 + t * 0.66));
      d = `M ${vlNum(x0)} ${sy} C ${x40} ${vlNum(sy - 2)} ${x55} ${vlNum(ey + 12)} ${vlNum(x1)} ${ey}`;
      extra = `<circle cx="${vlNum(x1 - 12)}" cy="${vlNum(ey + 4)}" r="2.2" fill="var(--ochre)" opacity="0.85"/>`;
    } else if (sh === 'gentle_down') {
      sy = yOf(Math.max(0.42, 0.28 + t * 0.66));
      const ey = yOf(0.18);
      d = `M ${vlNum(x0)} ${sy} C ${x35} ${vlNum(sy + 4)} ${x65} ${vlNum(ey - 6)} ${vlNum(x1)} ${ey}`;
    } else if (sh === 'step_down') {
      sy = yOf(Math.max(0.45, 0.30 + t * 0.66));
      const yM = yOf(0.20 + t * 0.34);
      const ey = yOf(0.12);
      d = `M ${vlNum(x0)} ${sy} H ${x35} L ${x40} ${yM} H ${x65} L ${x75} ${ey} H ${vlNum(x1)}`;
    } else if (sh === 'drop_down') {
      sy = yOf(Math.max(0.56, 0.32 + t * 0.65));
      const ey = yOf(0.12);
      d = `M ${vlNum(x0)} ${sy} C ${x55} ${sy} ${x65} ${vlNum(ey - 18)} ${vlNum(x1)} ${ey}`;
    } else if (sh === 'plummet_down') {
      sy = yOf(Math.max(0.78, 0.35 + t * 0.63));
      const ey = yOf(0.08);
      d = `M ${vlNum(x0)} ${sy} C ${x40} ${vlNum(sy + 2)} ${x55} ${vlNum(ey - 12)} ${vlNum(x1)} ${ey}`;
    } else if (sh === 'flat') {
      sy = yOf(0.18 + t * 0.68);
      d = `M ${vlNum(x0)} ${sy} H ${vlNum(x1)}`;
    } else if (sh === 'fluctuate') {
      const midPct = 0.28 + t * 0.44;
      const amp = 0.14 + t * 0.14;
      sy = yOf(midPct);
      d = `M ${vlNum(x0)} ${sy} Q ${x25} ${yOf(midPct + amp)} ${xm} ${sy} Q ${x75} ${yOf(midPct - amp)} ${vlNum(x1)} ${yOf(midPct + amp * 0.45)}`;
    } else if (sh === 'peak') {
      const py = yOf(Math.max(0.62, 0.28 + t * 0.70));
      sy = yOf(0.18);
      d = `M ${vlNum(x0)} ${sy} Q ${xm} ${vlNum(py - 28)} ${vlNum(x1)} ${yOf(0.28)}`;
      const apexY = vlNum(0.25 * sy + 0.5 * (py - 28) + 0.25 * yOf(0.28));
      extra = `<circle cx="${xm}" cy="${vlNum(vlClamp(apexY, 30, 120, py))}" r="3.8" fill="var(--paper)" stroke="${strokeCol}" stroke-width="2"/>`;
    } else if (sh === 'trough') {
      const ty = yOf(Math.min(0.28, 0.36 - t * 0.28));
      sy = yOf(0.76);
      d = `M ${vlNum(x0)} ${sy} Q ${xm} ${vlNum(ty + 28)} ${vlNum(x1)} ${yOf(0.66)}`;
      const lowY = vlNum(0.25 * sy + 0.5 * (ty + 28) + 0.25 * yOf(0.66));
      extra = `<circle cx="${xm}" cy="${vlNum(vlClamp(lowY, 40, 134, ty))}" r="3.8" fill="var(--paper)" stroke="${strokeCol}" stroke-width="2"/>`;
    } else if (sh === 'rebound') {
      sy = yOf(0.56);
      const ey = yOf(Math.max(0.54, 0.30 + t * 0.66));
      d = `M ${vlNum(x0)} ${sy} Q ${x35} ${yOf(0.02)} ${x55} ${yOf(0.32)} T ${vlNum(x1)} ${ey}`;
    } else if (sh === 'cycle') {
      const midPct = 0.30 + t * 0.38;
      const amp = 0.20;
      sy = yOf(midPct - amp * 0.5);
      d = `M ${vlNum(x0)} ${sy} C ${x25} ${yOf(midPct + amp * 1.4)} ${x40} ${yOf(midPct + amp * 1.4)} ${xm} ${yOf(midPct)} C ${x65} ${yOf(midPct - amp * 1.3)} ${x75} ${yOf(midPct + amp * 1.1)} ${vlNum(x1)} ${yOf(midPct + amp * 0.35)}`;
    } else {
      sy = yOf(0.20);
      const ey = yOf(0.25 + t * 0.65);
      d = `M ${vlNum(x0)} ${sy} L ${vlNum(x1)} ${ey}`;
    }
    return { d, sx: vlNum(sx), sy: vlNum(sy), extra };
  }

  function renderCurveSvg(group, activeLow, uid) {
    const items = Array.isArray(group.items) ? group.items : [];
    const W = 680;
    const accents = items.map(it => (it.vis && it.vis.accent) || 'primary');
    const n = Math.max(1, items.length);
    const plotX = 54;
    const plotW = W - plotX - 16;
    const gap = n >= 5 ? 8 : 12;
    const laneW = (plotW - gap * (n - 1)) / n;
    const wordFs = n >= 5 ? 12 : 13;
    const wordMaxW = laneW - 10;
    let maxWordLines = 1;
    for (let i = 0; i < items.length; i++) {
      const lay = vlWrapWordLayout(items[i].w, wordMaxW, wordFs, true, 3);
      if (lay.lines.length > maxWordLines) maxWordLines = lay.lines.length;
    }
    const extraH = (maxWordLines - 1) * 14;
    const H = 228 + extraH;

    let body = `<g aria-hidden="true">`;
    body += `<line x1="${plotX}" y1="32" x2="${W - 16}" y2="32" stroke="var(--line)" stroke-width="1" stroke-dasharray="4 4"/>`;
    body += `<line x1="${plotX}" y1="84" x2="${W - 16}" y2="84" stroke="var(--line)" stroke-width="1" stroke-dasharray="4 4"/>`;
    body += `<line x1="${plotX}" y1="136" x2="${W - 16}" y2="136" stroke="var(--line-strong)" stroke-width="1.2"/>`;
    body += vlTextEl(26, 36, '高', { size: 12, fill: 'var(--ink-faint)' });
    body += vlTextEl(26, 88, '中', { size: 12, fill: 'var(--ink-faint)' });
    body += vlTextEl(26, 140, '低', { size: 12, fill: 'var(--ink-faint)' });
    body += `</g>`;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const vis = it.vis || {};
      const accKey = vlNormalizeAccent(vis.accent);
      const acc = vlGetAccent(accKey);
      const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
      const lx = plotX + i * (laneW + gap);
      const cx = lx + laneW / 2;
      const padX = Math.min(18, Math.max(10, laneW * 0.14));
      const cInfo = vlBuildCurvePath(vis.shape, vis.level, lx + padX, lx + laneW - padX, acc.stroke);

      let lane = `<rect x="${vlNum(lx)}" y="14" width="${vlNum(laneW)}" height="${198 + extraH}" rx="12" fill="${isActive ? acc.bg : acc.stroke}" fill-opacity="${isActive ? '0.92' : '0.06'}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2.2' : '1'}"/>`;
      lane += `<line x1="${vlNum(lx + 10)}" y1="146" x2="${vlNum(lx + laneW - 10)}" y2="146" stroke="var(--line-soft)" stroke-width="1"/>`;
      lane += `<path d="${cInfo.d}" fill="none" stroke="${acc.stroke}" stroke-width="${isActive ? '3.4' : '2.8'}" stroke-linecap="round" stroke-linejoin="round" marker-end="${vlMarkerUrl(uid, accKey)}"/>`;
      lane += `<circle cx="${cInfo.sx}" cy="${cInfo.sy}" r="3.4" fill="${acc.stroke}"/>`;
      if (cInfo.extra) {
        lane += cInfo.extra;
      }
      lane += vlWordTextEl(cx, 174, it, { size: wordFs, bold: true, fill: 'var(--ink)', hlFill: acc.stroke, maxW: wordMaxW, maxLines: 3 });
      lane += vlTextEl(cx, 195 + extraH, it.tag || it.cn, { size: 12, fill: acc.text, maxW: laneW - 12 });
      body += vlWrapHit(it, isActive, lane);
    }

    return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '趋势曲线图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
  }

  // =========================================================================
  // Archetype 2 · `scale` (`circles` | `steps` | `bars`)
  // =========================================================================
  function renderScaleSvg(group, activeLow, uid) {
    const items = Array.isArray(group.items) ? group.items : [];
    const layout = String(group.layout || 'bars').trim().toLowerCase();
    const W = 680;
    const accents = items.map(it => (it.vis && it.vis.accent) || 'primary');
    const n = Math.max(1, items.length);

    if (layout === 'circles') {
      const yGround = 128;
      const rawRadii = items.map(it => 14 + (vlClamp(it.vis && it.vis.rank, 1, 100, 50) / 100) * 34);
      const rawSlots = rawRadii.map((r, idx) => {
        const it = items[idx] || {};
        const wordW = Math.ceil(vlEstimateTextWidth(it.w || '', 12, true) + 16);
        const tagW = Math.ceil(vlEstimateTextWidth(it.tag || it.cn || '', 12, false) + 14);
        return Math.max(r * 2 + 16, wordW, tagW, 88);
      });
      const totalRaw = rawSlots.reduce((a, b) => a + b, 0);
      const availW = W - 28;
      const shrink = totalRaw > availW ? (availW / totalRaw) : 1;
      const slots = rawSlots.map(s => s * shrink);
      const radii = rawRadii.map((r, idx) => Math.min(r * shrink, slots[idx] / 2 - 4, 48));
      const usedW = slots.reduce((a, b) => a + b, 0);
      let cursorX = (W - usedW) / 2;

      let maxWordLines = 1;
      for (let i = 0; i < items.length; i++) {
        const sw = slots[i];
        const reqFs = (n >= 6 || vlEstimateTextWidth(items[i].w || '', 13, true) > sw - 8) ? 12 : 13;
        const lay = vlWrapWordLayout(items[i].w, sw - 8, reqFs, true, 3);
        if (lay.lines.length > maxWordLines) maxWordLines = lay.lines.length;
      }
      const extraH = (maxWordLines - 1) * 14;
      const H = 216 + extraH;

      let body = `<line x1="20" y1="${yGround + 4}" x2="${W - 20}" y2="${yGround + 4}" stroke="var(--line-strong)" stroke-width="1.2" stroke-dasharray="4 4"/>`;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const vis = it.vis || {};
        const accKey = vlNormalizeAccent(vis.accent);
        const acc = vlGetAccent(accKey);
        const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
        const sw = slots[i];
        const cx = cursorX + sw / 2;
        const r = Math.max(11, radii[i]);
        const cy = yGround - r;
        cursorX += sw;

        let g = '';
        if (isActive) {
          g += `<rect x="${vlNum(cx - sw / 2 + 3)}" y="14" width="${vlNum(sw - 6)}" height="${186 + extraH}" rx="12" fill="${acc.bg}" fill-opacity="0.45" stroke="${acc.stroke}" stroke-width="1.8"/>`;
        }
        g += `<circle cx="${vlNum(cx)}" cy="${vlNum(cy)}" r="${vlNum(r)}" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="${isActive ? '2.8' : '2'}"/>`;
        if (vis.glyph && r >= 22) {
          const sc = vlNum((r * 1.1) / 64);
          const off = vlNum(32 * sc);
          g += `<g transform="translate(${vlNum(cx - off)},${vlNum(cy - off)}) scale(${sc})" opacity="0.88">${vlRenderGlyph(vis.glyph, accKey, uid)}</g>`;
        } else if (r >= 16) {
          g += `<path d="M ${vlNum(cx - r * 0.48)} ${vlNum(cy - r * 0.25)} A ${vlNum(r * 0.56)} ${vlNum(r * 0.56)} 0 0 1 ${vlNum(cx - r * 0.10)} ${vlNum(cy - r * 0.56)}" fill="none" stroke="var(--paper)" stroke-width="2.2" stroke-linecap="round" opacity="0.72"/>`;
        }
        const wordFs = (n >= 6 || vlEstimateTextWidth(it.w || '', 13, true) > sw - 8) ? 12 : 13;
        g += vlWordTextEl(cx, 158, it, { size: wordFs, bold: true, fill: 'var(--ink)', hlFill: acc.stroke, maxW: sw - 8, maxLines: 3 });
        g += vlTextEl(cx, 180 + extraH, it.tag || it.cn, { size: 12, fill: acc.text, maxW: sw - 8 });
        body += vlWrapHit(it, isActive, g);
      }
      return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '比例尺图示')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
    }

    if (layout === 'steps') {
      const yFloor = 148;
      const padX = 20;
      const gap = n >= 6 ? 8 : 10;
      const bw = (W - padX * 2 - gap * (n - 1)) / n;
      const wordFs = n >= 6 ? 12 : 13;
      const wordMaxW = bw + 4;
      let maxWordLines = 1;
      let maxRank = -1;
      let peakIdx = 0;
      for (let i = 0; i < items.length; i++) {
        const rk = vlClamp(items[i].vis && items[i].vis.rank, 1, 100, 50);
        if (rk > maxRank) { maxRank = rk; peakIdx = i; }
        const lay = vlWrapWordLayout(items[i].w, wordMaxW, wordFs, true, 3);
        if (lay.lines.length > maxWordLines) maxWordLines = lay.lines.length;
      }
      const extraH = (maxWordLines - 1) * 14;
      const H = 224 + extraH;

      let body = `<line x1="16" y1="${yFloor}" x2="${W - 16}" y2="${yFloor}" stroke="var(--line-strong)" stroke-width="1.4"/>`;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const vis = it.vis || {};
        const accKey = vlNormalizeAccent(vis.accent);
        const acc = vlGetAccent(accKey);
        const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
        const rk = vlClamp(vis.rank, 1, 100, 50);
        const bh = 22 + (rk / 100) * 90;
        const bx = padX + i * (bw + gap);
        const by = yFloor - bh;
        const cx = bx + bw / 2;

        let g = '';
        g += `<rect x="${vlNum(bx)}" y="${vlNum(by)}" width="${vlNum(bw)}" height="${vlNum(bh)}" rx="9" fill="${acc.bg}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2.4' : '1.4'}"/>`;
        g += `<rect x="${vlNum(bx + 6)}" y="${vlNum(by + 5)}" width="${vlNum(Math.max(12, bw - 12))}" height="6" rx="3" fill="${acc.stroke}" opacity="${isActive ? '0.92' : '0.68'}"/>`;
        if (i === peakIdx) {
          const sy = vlNum(by - 12);
          g += `<path d="M ${vlNum(cx)} ${vlNum(sy - 7)} L ${vlNum(cx + 2.2)} ${vlNum(sy - 2.2)} L ${vlNum(cx + 7)} ${sy} L ${vlNum(cx + 2.2)} ${vlNum(sy + 2.2)} L ${vlNum(cx)} ${vlNum(sy + 7)} L ${vlNum(cx - 2.2)} ${vlNum(sy + 2.2)} L ${vlNum(cx - 7)} ${sy} L ${vlNum(cx - 2.2)} ${vlNum(sy - 2.2)} Z" fill="var(--ochre)"/>`;
        }
        g += vlWordTextEl(cx, 174, it, { size: wordFs, bold: true, fill: 'var(--ink)', hlFill: acc.stroke, maxW: wordMaxW, maxLines: 3 });
        g += vlTextEl(cx, 196 + extraH, it.tag || it.cn, { size: 12, fill: acc.text, maxW: bw + 4 });
        body += vlWrapHit(it, isActive, g);
      }
      return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '阶梯尺度图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
    }

    // Default: horizontal graded rounded bars (zero collision for 3-6 items, auto-expanding rows for idioms)
    let needsWideLabel = false;
    for (let i = 0; i < items.length; i++) {
      if (vlEstimateTextWidth(items[i].w || '', 12, true) > 146) {
        needsWideLabel = true;
        break;
      }
    }
    const labelW = needsWideLabel ? 174 : 146;
    const trackX = needsWideLabel ? 204 : 178;
    const trackW = needsWideLabel ? 304 : 330;
    const tagX = 520;
    const tagW = 144;
    const rowGap = 6;
    let cursorY = 12;
    let body = '';

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const vis = it.vis || {};
      const accKey = vlNormalizeAccent(vis.accent);
      const acc = vlGetAccent(accKey);
      const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
      const rk = vlClamp(vis.rank, 1, 100, 50);
      const barW = Math.max(24, Math.round((rk / 100) * trackW));
      const lay = vlWrapWordLayout(it.w, labelW, 13, true, 3);
      const rowH = lay.lines.length <= 1 ? 38 : (lay.lines.length === 2 ? 48 : 62);
      const ry = cursorY;
      const midY = ry + rowH / 2;
      cursorY += rowH + rowGap;

      let g = `<rect x="10" y="${vlNum(ry)}" width="${W - 20}" height="${rowH}" rx="10" fill="${isActive ? acc.bg : 'var(--paper)'}" fill-opacity="${isActive ? '0.78' : '0.96'}" stroke="${isActive ? acc.stroke : 'var(--line-soft)'}" stroke-width="${isActive ? '1.8' : '1'}"/>`;
      g += vlWordTextEl(22, midY + 5, it, { size: 13, bold: true, anchor: 'start', fill: 'var(--ink)', hlFill: acc.stroke, maxW: labelW, maxLines: 3, valign: 'center' });
      g += `<rect x="${trackX}" y="${vlNum(midY - 10)}" width="${trackW}" height="20" rx="10" fill="var(--subtle)" stroke="var(--line-soft)" stroke-width="1"/>`;
      g += `<rect x="${trackX}" y="${vlNum(midY - 10)}" width="${barW}" height="20" rx="10" fill="${acc.stroke}" fill-opacity="${isActive ? '0.92' : '0.72'}"/>`;
      g += `<circle cx="${trackX + barW - 10}" cy="${vlNum(midY)}" r="3.5" fill="var(--paper)" fill-opacity="0.72"/>`;
      g += `<rect x="${tagX}" y="${vlNum(midY - 12)}" width="${tagW}" height="24" rx="12" fill="${acc.bg}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="1"/>`;
      g += vlTextEl(tagX + tagW / 2, midY + 4, it.tag || it.cn, { size: 12, bold: isActive, fill: acc.text, maxW: tagW - 14 });
      body += vlWrapHit(it, isActive, g);
    }
    const H = cursorY + 12;

    return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '程度条形图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
  }

  // =========================================================================
  // Archetype 3 · `scene` (2–6 cute rounded cards with normalized 64x64 glyph)
  // =========================================================================
  function renderSceneSvg(group, activeLow, uid) {
    const items = Array.isArray(group.items) ? group.items : [];
    const W = 680;
    const n = Math.max(1, items.length);
    const accents = items.map(it => (it.vis && it.vis.accent) || 'primary');
    const padX = 14;
    const padY = 12;
    const gapX = 12;
    const gapY = 12;
    const twoRows = n >= 5;
    const colsTop = twoRows ? 3 : n;
    const cardW = (W - padX * 2 - gapX * (colsTop - 1)) / colsTop;
    const wordFs = (!twoRows && n >= 4) ? 13 : 14;
    let maxWordLines = 1;
    for (let i = 0; i < items.length; i++) {
      const lay = vlWrapWordLayout(items[i].w, cardW - 14, wordFs, true, 3);
      if (lay.lines.length > maxWordLines) maxWordLines = lay.lines.length;
    }
    const extraH = (maxWordLines - 1) * 14;
    const cardH = 176 + extraH;
    const H = twoRows ? (padY * 2 + cardH * 2 + gapY) : (padY * 2 + cardH);

    let body = '';
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const vis = it.vis || {};
      const accKey = vlNormalizeAccent(vis.accent);
      const acc = vlGetAccent(accKey);
      const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;

      const row = twoRows && i >= 3 ? 1 : 0;
      const col = twoRows && i >= 3 ? (i - 3) : i;
      const rowCount = row === 0 ? colsTop : (n - 3);
      const rowTotalW = rowCount * cardW + (rowCount - 1) * gapX;
      const rowStartX = (W - rowTotalW) / 2;
      const x0 = rowStartX + col * (cardW + gapX);
      const y0 = padY + row * (cardH + gapY);
      const midX = x0 + cardW / 2;

      let g = `<rect x="${vlNum(x0)}" y="${vlNum(y0)}" width="${vlNum(cardW)}" height="${cardH}" rx="14" fill="${isActive ? acc.bg : 'var(--paper)'}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2.2' : '1.2'}"/>`;
      g += `<rect x="${vlNum(midX - 32)}" y="${vlNum(y0 + 13)}" width="64" height="64" rx="18" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += `<g transform="translate(${vlNum(midX - 27.5)},${vlNum(y0 + 17.5)}) scale(0.86)">${vlRenderGlyph(vis.glyph, accKey, uid)}</g>`;
      g += vlWordTextEl(midX, y0 + 103, it, { size: wordFs, bold: true, fill: 'var(--ink)', hlFill: acc.stroke, maxW: cardW - 14, maxLines: 3 });
      g += vlTextEl(midX, y0 + 124 + extraH, it.cn, { size: 12, fill: 'var(--ink-muted)', maxW: cardW - 14 });
      const pillW = cardW - 22;
      g += `<rect x="${vlNum(x0 + 11)}" y="${vlNum(y0 + 136 + extraH)}" width="${vlNum(pillW)}" height="26" rx="13" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += vlTextEl(midX, y0 + 153 + extraH, it.tag || it.cn, { size: 12, bold: true, fill: acc.text, maxW: pillW - 12 });
      body += vlWrapHit(it, isActive, g);
    }

    return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '场景图解')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
  }

  // =========================================================================
  // Archetype 4 · `space` (floorplan | elevation | containment | distance | path | landscape)
  // =========================================================================
  function vlSpaceGridCoords(idx, n, W, cardH) {
    const padX = 14;
    const padY = 12;
    const gapX = 12;
    const gapY = 12;
    const twoRows = n >= 5;
    const colsTop = twoRows ? 3 : Math.max(1, n);
    const cardW = (W - padX * 2 - gapX * (colsTop - 1)) / colsTop;
    const H = twoRows ? (padY * 2 + cardH * 2 + gapY) : (padY * 2 + cardH);
    const row = twoRows && idx >= 3 ? 1 : 0;
    const col = twoRows && idx >= 3 ? (idx - 3) : idx;
    const rowCount = row === 0 ? colsTop : (n - 3);
    const rowTotalW = rowCount * cardW + (rowCount - 1) * gapX;
    const x0 = (W - rowTotalW) / 2 + col * (cardW + gapX);
    const y0 = padY + row * (cardH + gapY);
    return { x0, y0, cardW, cardH, H, midX: x0 + cardW / 2 };
  }

  function vlDrawFloorplanBay(it, acc, accKey, uid, bx, by, bw, bh) {
    const pos = String((it.vis && it.vis.pos) || 'medium').trim().toLowerCase();
    const wLow = String(it.w || '').trim().toLowerCase();
    const mx = bx + bw / 2;
    const my = by + bh / 2;
    const mUrl = vlMarkerUrl(uid, accKey);
    let s = `<rect x="${vlNum(bx)}" y="${vlNum(by)}" width="${vlNum(bw)}" height="${vlNum(bh)}" rx="10" fill="var(--subtle)" stroke="var(--line-soft)" stroke-width="1"/>`;

    if (pos === 'wide' || /\b(lobby|foyer|plaza|courtyard|hall|patio|stadium|auditorium|arena|pavilion)\b/.test(wLow)) {
      const rx0 = bx + 12;
      const rw = bw - 24;
      s += `<rect x="${vlNum(rx0)}" y="${vlNum(by + 12)}" width="${vlNum(rw)}" height="${vlNum(bh - 24)}" rx="10" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2"/>`;
      // Cute curved reception desk + tiny plant
      s += `<path d="M ${vlNum(mx - 18)} ${vlNum(by + 28)} Q ${vlNum(mx)} ${vlNum(by + 36)} ${vlNum(mx + 18)} ${vlNum(by + 28)}" fill="none" stroke="${acc.stroke}" stroke-width="3" stroke-linecap="round"/>`;
      s += `<circle cx="${vlNum(rx0 + 13)}" cy="${vlNum(by + 24)}" r="4.5" fill="var(--accent)" fill-opacity="0.55"/>`;
      s += `<path d="M ${vlNum(mx - 12)} ${vlNum(by + bh - 12)} H ${vlNum(mx + 12)}" stroke="var(--paper)" stroke-width="4" stroke-linecap="round"/>`;
      s += `<path d="M ${vlNum(mx)} ${vlNum(by + bh - 18)} V ${vlNum(by + 44)}" stroke="${acc.stroke}" stroke-width="2" stroke-dasharray="3 3" marker-end="${mUrl}"/>`;
    } else if (pos === 'narrow' || /\b(aisle|alley|lane|catwalk)\b/.test(wLow)) {
      const colW = Math.min(30, (bw - 44) / 2);
      const lx = mx - 13 - colW;
      const rx = mx + 13;
      for (let r = 0; r < 3; r++) {
        const sy = by + 15 + r * 26;
        s += `<rect x="${vlNum(lx)}" y="${vlNum(sy)}" width="${vlNum(colW)}" height="18" rx="5" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.3"/>`;
        s += `<rect x="${vlNum(rx)}" y="${vlNum(sy)}" width="${vlNum(colW)}" height="18" rx="5" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.3"/>`;
      }
      s += `<rect x="${vlNum(mx - 9)}" y="${vlNum(by + 10)}" width="18" height="${vlNum(bh - 20)}" rx="6" fill="${acc.bg}"/>`;
      s += `<path d="M ${vlNum(mx)} ${vlNum(by + bh - 14)} V ${vlNum(by + 18)}" stroke="${acc.stroke}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 3" marker-end="${mUrl}"/>`;
    } else if (pos === 'medium' || /\b(corridor|hallway|passage|gallery)\b/.test(wLow)) {
      const rmW = Math.min(36, (bw - 48) / 2);
      const lx = mx - 16 - rmW;
      const rx = mx + 16;
      for (let r = 0; r < 2; r++) {
        const sy = by + 15 + r * 40;
        s += `<rect x="${vlNum(lx)}" y="${vlNum(sy)}" width="${vlNum(rmW)}" height="32" rx="6" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.4"/>`;
        s += `<rect x="${vlNum(rx)}" y="${vlNum(sy)}" width="${vlNum(rmW)}" height="32" rx="6" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.4"/>`;
        s += `<line x1="${vlNum(lx + rmW)}" y1="${vlNum(sy + 12)}" x2="${vlNum(lx + rmW)}" y2="${vlNum(sy + 20)}" stroke="${acc.stroke}" stroke-width="2.4" stroke-linecap="round"/>`;
        s += `<line x1="${vlNum(rx)}" y1="${vlNum(sy + 12)}" x2="${vlNum(rx)}" y2="${vlNum(sy + 20)}" stroke="${acc.stroke}" stroke-width="2.4" stroke-linecap="round"/>`;
      }
      s += `<rect x="${vlNum(mx - 12)}" y="${vlNum(by + 12)}" width="24" height="${vlNum(bh - 24)}" rx="6" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1.2"/>`;
      s += `<path d="M ${vlNum(mx)} ${vlNum(by + bh - 20)} V ${vlNum(by + 20)}" stroke="${acc.stroke}" stroke-width="2.3" stroke-linecap="round" marker-start="${mUrl}" marker-end="${mUrl}"/>`;
    } else if (pos === 'inner' || pos === 'center') {
      s += `<rect x="${vlNum(bx + 12)}" y="${vlNum(by + 12)}" width="${vlNum(bw - 24)}" height="${vlNum(bh - 24)}" rx="10" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.4" stroke-dasharray="4 3"/>`;
      s += `<rect x="${vlNum(mx - 24)}" y="${vlNum(my - 20)}" width="48" height="40" rx="9" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>`;
      s += `<circle cx="${vlNum(mx)}" cy="${vlNum(my)}" r="5" fill="${acc.stroke}"/>`;
    } else if (pos === 'edge' || pos === 'outer') {
      s += `<rect x="${vlNum(bx + 12)}" y="${vlNum(by + 12)}" width="${vlNum(bw - 24)}" height="${vlNum(bh - 24)}" rx="10" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2" stroke-dasharray="${pos === 'outer' ? '5 3' : 'none'}"/>`;
      s += `<rect x="${vlNum(mx - 22)}" y="${vlNum(my - 18)}" width="44" height="36" rx="7" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.4"/>`;
    } else {
      const boxW = bw * 0.56;
      const boxH = bh * 0.52;
      const tx = pos === 'left' ? bx + 12 : (pos === 'right' ? bx + bw - boxW - 12 : mx - boxW / 2);
      const ty = pos === 'top' ? by + 10 : (pos === 'bottom' ? by + bh - boxH - 10 : my - boxH / 2);
      s += `<rect x="${vlNum(bx + 10)}" y="${vlNum(by + 10)}" width="${vlNum(bw - 20)}" height="${vlNum(bh - 20)}" rx="9" fill="var(--paper)" stroke="var(--line)" stroke-width="1.2"/>`;
      s += `<rect x="${vlNum(tx)}" y="${vlNum(ty)}" width="${vlNum(boxW)}" height="${vlNum(boxH)}" rx="8" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>`;
      if (it.vis && it.vis.glyph) {
        s += `<g transform="translate(${vlNum(tx + boxW / 2 - 16)},${vlNum(ty + boxH / 2 - 16)}) scale(0.5)">${vlRenderGlyph(it.vis.glyph, accKey, uid)}</g>`;
      }
    }
    return s;
  }

  function vlDrawDistanceBay(it, acc, accKey, uid, bx, by, bw, bh) {
    const pos = String((it.vis && it.vis.pos) || 'beside').trim().toLowerCase();
    const mx = bx + bw / 2;
    const my = by + bh / 2;
    const mUrl = vlMarkerUrl(uid, accKey);
    let s = `<rect x="${vlNum(bx)}" y="${vlNum(by)}" width="${vlNum(bw)}" height="${vlNum(bh)}" rx="10" fill="var(--subtle)" stroke="var(--line-soft)" stroke-width="1"/>`;

    const drawRef = (x, y) =>
      `<rect x="${vlNum(x - 14)}" y="${vlNum(y - 14)}" width="28" height="28" rx="7" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.6"/>` +
      vlTextEl(x, y + 4.5, 'A', { size: 12, bold: true, fill: 'var(--ink-muted)' });
    const drawTarget = (x, y) =>
      `<circle cx="${vlNum(x)}" cy="${vlNum(y)}" r="15" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>` +
      vlTextEl(x, y + 4.5, 'B', { size: 12, bold: true, fill: acc.text });

    if (pos === 'beside' || pos === 'edge') {
      s += drawRef(mx - 19, my);
      s += drawTarget(mx + 19, my);
      s += `<path d="M ${vlNum(mx - 3)} ${vlNum(my - 23)} H ${vlNum(mx + 3)}" stroke="${acc.stroke}" stroke-width="2.2" marker-start="${mUrl}" marker-end="${mUrl}"/>`;
    } else if (pos === 'across') {
      s += `<line x1="${vlNum(mx)}" y1="${vlNum(by + 12)}" x2="${vlNum(mx)}" y2="${vlNum(by + bh - 12)}" stroke="var(--line-strong)" stroke-width="2" stroke-dasharray="4 4"/>`;
      s += drawRef(bx + 28, my);
      s += drawTarget(bx + bw - 28, my);
      s += `<path d="M ${vlNum(bx + 46)} ${vlNum(my)} H ${vlNum(bx + bw - 48)}" stroke="${acc.stroke}" stroke-width="2.2" marker-end="${mUrl}"/>`;
    } else if (pos === 'left') {
      s += drawTarget(bx + 30, my);
      s += drawRef(bx + bw - 30, my);
      s += `<path d="M ${vlNum(bx + bw - 48)} ${vlNum(my)} H ${vlNum(bx + 48)}" stroke="${acc.stroke}" stroke-width="2.2" marker-end="${mUrl}"/>`;
    } else if (pos === 'right') {
      s += drawRef(bx + 30, my);
      s += drawTarget(bx + bw - 30, my);
      s += `<path d="M ${vlNum(bx + 48)} ${vlNum(my)} H ${vlNum(bx + bw - 48)}" stroke="${acc.stroke}" stroke-width="2.2" marker-end="${mUrl}"/>`;
    } else if (pos === 'top') {
      s += drawTarget(mx, by + 26);
      s += drawRef(mx, by + bh - 24);
      s += `<path d="M ${vlNum(mx)} ${vlNum(by + bh - 41)} V ${vlNum(by + 44)}" stroke="${acc.stroke}" stroke-width="2.2" marker-end="${mUrl}"/>`;
    } else if (pos === 'bottom') {
      s += drawRef(mx, by + 24);
      s += drawTarget(mx, by + bh - 26);
      s += `<path d="M ${vlNum(mx)} ${vlNum(by + 41)} V ${vlNum(by + bh - 44)}" stroke="${acc.stroke}" stroke-width="2.2" marker-end="${mUrl}"/>`;
    } else if (pos === 'outer') {
      s += drawRef(bx + 22, my);
      s += drawTarget(bx + bw - 22, my);
      s += `<path d="M ${vlNum(bx + 40)} ${vlNum(my)} H ${vlNum(bx + bw - 42)}" stroke="${acc.stroke}" stroke-width="2.2" stroke-dasharray="4 4" marker-start="${mUrl}" marker-end="${mUrl}"/>`;
    } else if (pos === 'direct') {
      s += `<line x1="${vlNum(bx + 22)}" y1="${vlNum(my - 14)}" x2="${vlNum(bx + bw - 22)}" y2="${vlNum(my - 14)}" stroke="var(--line-strong)" stroke-width="2.4" stroke-linecap="round"/>`;
      s += `<line x1="${vlNum(bx + 22)}" y1="${vlNum(my + 14)}" x2="${vlNum(bx + bw - 22)}" y2="${vlNum(my + 14)}" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round" marker-end="${mUrl}"/>`;
    } else if (pos === 'curved') {
      s += `<line x1="${vlNum(bx + 20)}" y1="${vlNum(by + bh - 20)}" x2="${vlNum(bx + bw - 20)}" y2="${vlNum(by + 20)}" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round" marker-end="${mUrl}"/>`;
      s += `<circle cx="${vlNum(bx + 22)}" cy="${vlNum(by + bh - 22)}" r="5" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2"/>`;
    } else if (pos === 'fork') {
      s += `<line x1="${vlNum(bx + 18)}" y1="${vlNum(by + bh - 22)}" x2="${vlNum(bx + bw - 18)}" y2="${vlNum(by + bh - 22)}" stroke="var(--line-strong)" stroke-width="2.4" stroke-linecap="round"/>`;
      s += `<line x1="${vlNum(mx)}" y1="${vlNum(by + bh - 22)}" x2="${vlNum(mx)}" y2="${vlNum(by + 18)}" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round" marker-end="${mUrl}"/>`;
      s += `<path d="M ${vlNum(mx)} ${vlNum(by + bh - 34)} H ${vlNum(mx + 12)} V ${vlNum(by + bh - 22)}" fill="none" stroke="${acc.stroke}" stroke-width="1.6"/>`;
    } else {
      // center / inner
      s += `<rect x="${vlNum(mx - 36)}" y="${vlNum(my - 28)}" width="72" height="56" rx="10" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
      s += drawTarget(mx, my);
    }
    return s;
  }

  function vlDrawPathBay(it, acc, accKey, uid, bx, by, bw, bh) {
    const pos = String((it.vis && it.vis.pos) || 'direct').trim().toLowerCase();
    const mx = bx + bw / 2;
    const my = by + bh / 2;
    const mUrl = vlMarkerUrl(uid, accKey);
    let s = `<rect x="${vlNum(bx)}" y="${vlNum(by)}" width="${vlNum(bw)}" height="${vlNum(bh)}" rx="10" fill="var(--subtle)" stroke="var(--line-soft)" stroke-width="1"/>`;
    // Subtle cute map grid dots
    s += `<circle cx="${vlNum(bx + 18)}" cy="${vlNum(by + 18)}" r="1.5" fill="var(--line-strong)"/>`;
    s += `<circle cx="${vlNum(bx + bw - 18)}" cy="${vlNum(by + 18)}" r="1.5" fill="var(--line-strong)"/>`;
    s += `<circle cx="${vlNum(bx + 18)}" cy="${vlNum(by + bh - 18)}" r="1.5" fill="var(--line-strong)"/>`;
    s += `<circle cx="${vlNum(bx + bw - 18)}" cy="${vlNum(by + bh - 18)}" r="1.5" fill="var(--line-strong)"/>`;

    if (pos === 'direct') {
      s += `<circle cx="${vlNum(bx + 22)}" cy="${vlNum(my)}" r="5" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2"/>`;
      s += `<path d="M ${vlNum(bx + 30)} ${vlNum(my)} H ${vlNum(bx + bw - 26)}" stroke="${acc.stroke}" stroke-width="3" stroke-linecap="round" marker-end="${mUrl}"/>`;
      s += `<circle cx="${vlNum(bx + bw - 18)}" cy="${vlNum(my)}" r="5" fill="${acc.stroke}"/>`;
    } else if (pos === 'curved') {
      s += `<rect x="${vlNum(mx - 16)}" y="${vlNum(my - 4)}" width="32" height="22" rx="6" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.5"/>`;
      s += `<circle cx="${vlNum(bx + 20)}" cy="${vlNum(my + 8)}" r="4.5" fill="${acc.stroke}"/>`;
      s += `<path d="M ${vlNum(bx + 24)} ${vlNum(my + 6)} C ${vlNum(bx + 26)} ${vlNum(by + 12)} ${vlNum(bx + bw - 28)} ${vlNum(by + 12)} ${vlNum(bx + bw - 22)} ${vlNum(my + 6)}" fill="none" stroke="${acc.stroke}" stroke-width="2.8" stroke-linecap="round" marker-end="${mUrl}"/>`;
    } else if (pos === 'fork') {
      s += `<path d="M ${vlNum(bx + 18)} ${vlNum(my)} H ${vlNum(mx - 6)} Q ${vlNum(mx + 6)} ${vlNum(my)} ${vlNum(mx + 14)} ${vlNum(my - 20)} L ${vlNum(bx + bw - 20)} ${vlNum(my - 24)}" fill="none" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round" marker-end="${mUrl}"/>`;
      s += `<path d="M ${vlNum(mx - 8)} ${vlNum(my)} Q ${vlNum(mx + 6)} ${vlNum(my)} ${vlNum(mx + 14)} ${vlNum(my + 20)} L ${vlNum(bx + bw - 20)} ${vlNum(my + 24)}" fill="none" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round" marker-end="${mUrl}"/>`;
      s += `<circle cx="${vlNum(mx - 6)}" cy="${vlNum(my)}" r="4" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2"/>`;
    } else if (pos === 'center') {
      // Roundabout / intersection
      s += `<line x1="${vlNum(bx + 14)}" y1="${vlNum(my)}" x2="${vlNum(bx + bw - 14)}" y2="${vlNum(my)}" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>`;
      s += `<line x1="${vlNum(mx)}" y1="${vlNum(by + 12)}" x2="${vlNum(mx)}" y2="${vlNum(by + bh - 12)}" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>`;
      s += `<circle cx="${vlNum(mx)}" cy="${vlNum(my)}" r="16" fill="var(--subtle)" stroke="${acc.stroke}" stroke-width="3"/>`;
      s += `<path d="M ${vlNum(mx + 16)} ${vlNum(my - 4)} A 16 16 0 0 0 ${vlNum(mx - 6)} ${vlNum(my - 15)}" fill="none" stroke="${acc.stroke}" stroke-width="2.4" marker-end="${mUrl}"/>`;
    } else if (pos === 'across') {
      s += `<rect x="${vlNum(mx - 12)}" y="${vlNum(by + 10)}" width="24" height="${vlNum(bh - 20)}" rx="6" fill="var(--slate-bg)" stroke="var(--slate-border)" stroke-width="1.2"/>`;
      s += `<path d="M ${vlNum(bx + 18)} ${vlNum(my)} H ${vlNum(bx + bw - 20)}" stroke="${acc.stroke}" stroke-width="3" stroke-linecap="round" marker-end="${mUrl}"/>`;
    } else {
      const yStart = pos === 'top' ? by + bh - 18 : (pos === 'bottom' ? by + 18 : my);
      const yEnd = pos === 'top' ? by + 20 : (pos === 'bottom' ? by + bh - 20 : my);
      const xStart = pos === 'left' ? bx + bw - 20 : bx + 20;
      const xEnd = pos === 'left' ? bx + 22 : bx + bw - 22;
      s += `<path d="M ${vlNum(xStart)} ${vlNum(yStart)} L ${vlNum(xEnd)} ${vlNum(yEnd)}" stroke="${acc.stroke}" stroke-width="3" stroke-linecap="round" marker-end="${mUrl}"/>`;
      s += `<circle cx="${vlNum(xStart)}" cy="${vlNum(yStart)}" r="4.5" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2"/>`;
    }
    return s;
  }

  function vlDrawLandscapeBay(it, acc, accKey, uid, bx, by, bw, bh) {
    const pos = String((it.vis && it.vis.pos) || 'mid').trim().toLowerCase();
    const mx = bx + bw / 2;
    const base = by + bh - 14;
    let s = `<rect x="${vlNum(bx)}" y="${vlNum(by)}" width="${vlNum(bw)}" height="${vlNum(bh)}" rx="10" fill="var(--subtle)" stroke="var(--line-soft)" stroke-width="1"/>`;
    // Shared subtle horizon line
    s += `<line x1="${vlNum(bx + 8)}" y1="${vlNum(base)}" x2="${vlNum(bx + bw - 8)}" y2="${vlNum(base)}" stroke="var(--line-strong)" stroke-width="1.2"/>`;

    if (pos === 'top') {
      // High peak with snow tip
      s += `<path d="M ${vlNum(bx + 14)} ${vlNum(base)} L ${vlNum(mx)} ${vlNum(by + 16)} L ${vlNum(bx + bw - 14)} ${vlNum(base)} Z" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2" stroke-linejoin="round"/>`;
      s += `<path d="M ${vlNum(mx - 10)} ${vlNum(by + 30)} L ${vlNum(mx)} ${vlNum(by + 34)} L ${vlNum(mx + 10)} ${vlNum(by + 30)}" fill="none" stroke="var(--paper)" stroke-width="2.2" stroke-linecap="round"/>`;
    } else if (pos === 'bottom') {
      // Valley / trough / basin
      s += `<path d="M ${vlNum(bx + 10)} ${vlNum(by + 26)} L ${vlNum(bx + bw * 0.28)} ${vlNum(by + 26)} Q ${vlNum(mx)} ${vlNum(base + 4)} ${vlNum(bx + bw * 0.72)} ${vlNum(by + 26)} L ${vlNum(bx + bw - 10)} ${vlNum(by + 26)} V ${vlNum(base)} H ${vlNum(bx + 10)} Z" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.4"/>`;
      s += `<path d="M ${vlNum(bx + bw * 0.30)} ${vlNum(base - 18)} Q ${vlNum(mx)} ${vlNum(base + 4)} ${vlNum(bx + bw * 0.70)} ${vlNum(base - 18)}" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round"/>`;
    } else if (pos === 'right') {
      // Steep cliff drop into water
      s += `<path d="M ${vlNum(bx + 10)} ${vlNum(base)} V ${vlNum(by + 24)} H ${vlNum(mx + 6)} L ${vlNum(mx + 12)} ${vlNum(base)} Z" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2" stroke-linejoin="round"/>`;
      s += `<path d="M ${vlNum(mx + 12)} ${vlNum(base - 12)} Q ${vlNum(mx + 26)} ${vlNum(base - 18)} ${vlNum(bx + bw - 10)} ${vlNum(base - 12)}" fill="none" stroke="var(--slate)" stroke-width="2.4" stroke-linecap="round"/>`;
    } else if (pos === 'left' || pos === 'edge') {
      // Gentle sloping beach / shore / coast edge meeting waves
      s += `<path d="M ${vlNum(bx + 10)} ${vlNum(base)} V ${vlNum(by + 38)} Q ${vlNum(mx)} ${vlNum(by + 42)} ${vlNum(mx + 18)} ${vlNum(base)} Z" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>`;
      s += `<path d="M ${vlNum(mx + 4)} ${vlNum(base - 10)} Q ${vlNum(mx + 20)} ${vlNum(base - 16)} ${vlNum(bx + bw - 10)} ${vlNum(base - 10)}" fill="none" stroke="var(--slate)" stroke-width="2.5" stroke-linecap="round"/>`;
      s += `<circle cx="${vlNum(mx + 8)}" cy="${vlNum(base - 14)}" r="3.5" fill="${acc.stroke}"/>`;
    } else if (pos === 'fork') {
      // River delta / estuary branching
      s += `<path d="M ${vlNum(bx + 14)} ${vlNum(by + bh / 2)} H ${vlNum(mx - 4)} L ${vlNum(bx + bw - 14)} ${vlNum(by + 24)} M ${vlNum(mx - 4)} ${vlNum(by + bh / 2)} L ${vlNum(bx + bw - 14)} ${vlNum(by + bh / 2)} M ${vlNum(mx - 4)} ${vlNum(by + bh / 2)} L ${vlNum(bx + bw - 14)} ${vlNum(base - 12)}" fill="none" stroke="${acc.stroke}" stroke-width="2.6" stroke-linecap="round"/>`;
    } else if (pos === 'curved') {
      // Curved bay / peninsula
      s += `<path d="M ${vlNum(bx + 12)} ${vlNum(by + 20)} H ${vlNum(bx + bw - 12)} V ${vlNum(base)} H ${vlNum(bx + 12)} Z" fill="var(--slate-bg)"/>`;
      s += `<path d="M ${vlNum(bx + 12)} ${vlNum(by + 22)} Q ${vlNum(mx + 18)} ${vlNum(by + 24)} ${vlNum(mx + 12)} ${vlNum(by + bh / 2)} Q ${vlNum(mx + 6)} ${vlNum(base - 8)} ${vlNum(bx + 12)} ${vlNum(base)}" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>`;
    } else if (pos === 'wide') {
      // Rolling meadow / plain / plateau
      s += `<path d="M ${vlNum(bx + 10)} ${vlNum(base)} Q ${vlNum(mx)} ${vlNum(by + 36)} ${vlNum(bx + bw - 10)} ${vlNum(base)} Z" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>`;
    } else {
      // mid: moderate hill / plateau
      s += `<path d="M ${vlNum(bx + 12)} ${vlNum(base)} Q ${vlNum(mx)} ${vlNum(by + 22)} ${vlNum(bx + bw - 12)} ${vlNum(base)} Z" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="2.2"/>`;
    }
    return s;
  }

  function renderSpaceSvg(group, activeLow, uid) {
    const items = Array.isArray(group.items) ? group.items : [];
    const layout = String(group.layout || 'floorplan').trim().toLowerCase();
    const W = 680;
    const n = Math.max(1, items.length);
    const accents = items.map(it => (it.vis && it.vis.accent) || 'primary');

    // ---- Elevation: vertical architectural cross-section (top -> mid -> bottom) ----
    if (layout === 'elevation') {
      const rankPos = p => {
        const k = String(p || 'mid').toLowerCase();
        if (k === 'top') return 0;
        if (k === 'mid' || k === 'center' || k === 'wide') return 1;
        if (k === 'edge' || k === 'left' || k === 'right' || k === 'medium') return 2;
        if (k === 'bottom' || k === 'inner' || k === 'narrow') return 3;
        return 2;
      };
      const indexed = items.map((it, origIdx) => ({ it, origIdx, order: rankPos(it.vis && it.vis.pos) }));
      indexed.sort((a, b) => (a.order - b.order) || (a.origIdx - b.origIdx));

      const gap = 8;
      const padTop = 26;
      const bldX = 34;
      const bldW = 212;
      const cardX = 304;
      const cardW = W - cardX - 16;
      const wordMaxW = 160;
      const rowHeights = indexed.map(entry => {
        const lay = vlWrapWordLayout(entry.it.w, wordMaxW, 13, true, 3);
        return lay.lines.length <= 1 ? 44 : (lay.lines.length === 2 ? 52 : 66);
      });
      const totalStackH = rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, n - 1) * gap;
      const H = Math.max(216, padTop + totalStackH + 26);

      let body = '';
      body += `<path d="M ${bldX - 10} ${padTop + 2} L ${bldX + bldW / 2} 8 L ${bldX + bldW + 10} ${padTop + 2} Z" fill="var(--subtle)" stroke="var(--line-strong)" stroke-width="1.6" stroke-linejoin="round"/>`;
      body += `<rect x="${bldX}" y="${padTop}" width="${bldW}" height="${totalStackH}" rx="8" fill="var(--paper)" stroke="var(--line-strong)" stroke-width="1.5"/>`;

      let cursorY = padTop;
      for (let i = 0; i < indexed.length; i++) {
        const it = indexed[i].it;
        const vis = it.vis || {};
        const accKey = vlNormalizeAccent(vis.accent);
        const acc = vlGetAccent(accKey);
        const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
        const rowH = rowHeights[i];
        const ry = cursorY;
        const midY = ry + rowH / 2;
        cursorY += rowH + gap;

        let g = `<rect x="${bldX + 6}" y="${vlNum(ry + 4)}" width="${bldW - 12}" height="${rowH - 8}" rx="7" fill="${acc.bg}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2.2' : '1.2'}"/>`;
        const posLow = String(vis.pos || '').toLowerCase();
        if (posLow === 'bottom') {
          g += `<line x1="${bldX - 14}" y1="${vlNum(ry + 2)}" x2="${bldX + bldW + 14}" y2="${vlNum(ry + 2)}" stroke="var(--ochre)" stroke-width="2" stroke-dasharray="5 3"/>`;
        } else if (posLow === 'edge') {
          g += `<rect x="${bldX + bldW - 4}" y="${vlNum(ry + 12)}" width="18" height="${rowH - 18}" rx="4" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="1.6"/>`;
        }
        g += vlTextEl(bldX + bldW / 2, midY + 4, it.tag || it.cn, { size: 12, bold: true, fill: acc.text, maxW: bldW - 26 });
        const arrowX0 = posLow === 'edge' ? (bldX + bldW + 16) : (bldX + bldW + 8);
        g += `<path d="M ${arrowX0} ${vlNum(midY)} H ${cardX - 8}" stroke="${acc.stroke}" stroke-width="2.2" stroke-linecap="round" marker-end="${vlMarkerUrl(uid, accKey)}"/>`;
        g += `<rect x="${cardX}" y="${vlNum(ry)}" width="${cardW}" height="${rowH}" rx="11" fill="${isActive ? acc.bg : 'var(--paper)'}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2' : '1.2'}"/>`;
        g += vlWordTextEl(cardX + 14, midY + 5, it, { size: 13, bold: true, anchor: 'start', fill: 'var(--ink)', hlFill: acc.stroke, maxW: wordMaxW, maxLines: 3, valign: 'center' });
        g += vlTextEl(cardX + cardW - 12, midY + 5, it.cn, { size: 12, anchor: 'end', fill: 'var(--ink-muted)', maxW: cardW - 186 });
        body += vlWrapHit(it, isActive, g);
      }

      return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '立面层次图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
    }

    // ---- Containment: concentric nested zones (outermost -> innermost, zero crossing) ----
    if (layout === 'containment') {
      const layerRank = p => {
        const k = String(p || 'mid').toLowerCase();
        if (k === 'outer' || k === 'wide') return 0;
        if (k === 'edge' || k === 'right' || k === 'left') return 1;
        if (k === 'mid' || k === 'medium') return 2;
        if (k === 'inner' || k === 'center' || k === 'narrow') return 3;
        return 1;
      };
      const indexed = items.map((it, origIdx) => ({ it, origIdx, order: layerRank(it.vis && it.vis.pos) }));
      indexed.sort((a, b) => (a.order - b.order) || (a.origIdx - b.origIdx));

      const gap = 8;
      const padY = 18;
      const cardX = 310;
      const cardW = W - cardX - 16;
      const wordMaxW = 166;
      const rowHeights = indexed.map(entry => {
        const lay = vlWrapWordLayout(entry.it.w, wordMaxW, 13, true, 3);
        return lay.lines.length <= 1 ? 42 : (lay.lines.length === 2 ? 52 : 66);
      });
      const totalStackH = rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, n - 1) * gap;
      const H = Math.max(226, padY * 2 + totalStackH);
      const cx = 136;
      const cy = H / 2;
      const maxR = Math.min(98, cy - 16);
      const minR = 24;

      let ringsSvg = '';
      let cardsSvg = '';
      let cursorY = padY;

      for (let i = 0; i < indexed.length; i++) {
        const it = indexed[i].it;
        const vis = it.vis || {};
        const accKey = vlNormalizeAccent(vis.accent);
        const acc = vlGetAccent(accKey);
        const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
        const frac = n === 1 ? 0.5 : (i / (n - 1));
        const r = maxR - frac * (maxR - minR);
        const rowH = rowHeights[i];
        const ry = cursorY;
        const midY = ry + rowH / 2;
        cursorY += rowH + gap;

        const angDeg = n === 1 ? 0 : (-58 + frac * 116);
        const angRad = (angDeg * Math.PI) / 180;
        const ax = cx + Math.cos(angRad) * r;
        const ay = cy + Math.sin(angRad) * r;
        const elbowX = 258 + (i % 2 === 0 ? 0 : 8);

        ringsSvg += vlWrapHit(it, isActive,
          `<circle cx="${vlNum(cx)}" cy="${vlNum(cy)}" r="${vlNum(r)}" fill="${acc.bg}" stroke="${acc.stroke}" stroke-width="${isActive ? '2.8' : '1.6'}" stroke-dasharray="${i === 0 ? '5 3' : 'none'}"/>`
        );

        let cg = `<circle cx="${vlNum(ax)}" cy="${vlNum(ay)}" r="3.8" fill="${acc.stroke}"/>`;
        cg += `<path d="M ${vlNum(ax + 3)} ${vlNum(ay)} C ${vlNum(elbowX)} ${vlNum(ay)} ${vlNum(elbowX)} ${vlNum(midY)} ${vlNum(cardX - 8)} ${vlNum(midY)}" fill="none" stroke="${acc.stroke}" stroke-width="2" stroke-linecap="round" marker-end="${vlMarkerUrl(uid, accKey)}"/>`;
        cg += `<rect x="${cardX}" y="${vlNum(ry)}" width="${cardW}" height="${rowH}" rx="11" fill="${isActive ? acc.bg : 'var(--paper)'}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2' : '1.2'}"/>`;
        cg += vlWordTextEl(cardX + 14, midY + 5, it, { size: 13, bold: true, anchor: 'start', fill: 'var(--ink)', hlFill: acc.stroke, maxW: wordMaxW, maxLines: 3, valign: 'center' });
        cg += vlTextEl(cardX + cardW - 12, midY + 5, it.tag || it.cn, { size: 12, anchor: 'end', fill: acc.text, maxW: cardW - 190 });
        cardsSvg += vlWrapHit(it, isActive, cg);
      }

      return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '包含层级图')}">${vlBuildMarkerDefs(uid, accents)}${ringsSvg}${cardsSvg}</svg>`;
    }

    // ---- Card-based spatial diagrams: floorplan | distance | path | landscape ----
    const baseGeom = vlSpaceGridCoords(0, n, W, 198);
    let maxWordLines = 1;
    for (let i = 0; i < items.length; i++) {
      const lay = vlWrapWordLayout(items[i].w, baseGeom.cardW - 14, 13, true, 3);
      if (lay.lines.length > maxWordLines) maxWordLines = lay.lines.length;
    }
    const extraH = (maxWordLines - 1) * 14;
    const cardH = 198 + extraH;
    const firstGeom = vlSpaceGridCoords(0, n, W, cardH);
    const H = firstGeom.H;
    let body = '';

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const vis = it.vis || {};
      const accKey = vlNormalizeAccent(vis.accent);
      const acc = vlGetAccent(accKey);
      const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
      const gPos = vlSpaceGridCoords(i, n, W, cardH);
      const bx = gPos.x0 + 10;
      const by = gPos.y0 + 10;
      const bw = gPos.cardW - 20;
      const bh = 108;

      let g = `<rect x="${vlNum(gPos.x0)}" y="${vlNum(gPos.y0)}" width="${vlNum(gPos.cardW)}" height="${cardH}" rx="14" fill="${isActive ? acc.bg : 'var(--paper)'}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2.2' : '1.2'}"/>`;
      if (layout === 'distance') g += vlDrawDistanceBay(it, acc, accKey, uid, bx, by, bw, bh);
      else if (layout === 'path') g += vlDrawPathBay(it, acc, accKey, uid, bx, by, bw, bh);
      else if (layout === 'landscape') g += vlDrawLandscapeBay(it, acc, accKey, uid, bx, by, bw, bh);
      else g += vlDrawFloorplanBay(it, acc, accKey, uid, bx, by, bw, bh);

      g += vlWordTextEl(gPos.midX, gPos.y0 + 144, it, { size: 13, bold: true, fill: 'var(--ink)', hlFill: acc.stroke, maxW: gPos.cardW - 14, maxLines: 3 });
      const pillW = gPos.cardW - 20;
      g += `<rect x="${vlNum(gPos.x0 + 10)}" y="${vlNum(gPos.y0 + 156 + extraH)}" width="${vlNum(pillW)}" height="28" rx="14" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += vlTextEl(gPos.midX, gPos.y0 + 174 + extraH, it.tag || it.cn, { size: 12, bold: true, fill: acc.text, maxW: pillW - 12 });
      body += vlWrapHit(it, isActive, g);
    }

    return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '空间方位图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
  }

  // =========================================================================
  // Archetype 5 · `matrix` (3–6 aligned rows with 8px arrow clearance)
  // =========================================================================
  function renderMatrixSvg(group, activeLow, uid) {
    const items = Array.isArray(group.items) ? group.items : [];
    const W = 680;
    const accents = items.map(it => (it.vis && it.vis.accent) || 'primary');
    const rowGap = 6;
    const wordMaxW = 122;
    let cursorY = 12;
    let body = '';

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const vis = it.vis || {};
      const accKey = vlNormalizeAccent(vis.accent);
      const acc = vlGetAccent(accKey);
      const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
      const lay = vlWrapWordLayout(it.w, wordMaxW, 13, true, 3);
      const rowH = lay.lines.length <= 1 ? 42 : (lay.lines.length === 2 ? 52 : 64);
      const ry = cursorY;
      const midY = ry + rowH / 2;
      const mUrl = vlMarkerUrl(uid, accKey);
      cursorY += rowH + rowGap;

      let g = `<rect x="8" y="${vlNum(ry)}" width="${W - 16}" height="${rowH}" rx="11" fill="${isActive ? acc.bg : 'var(--paper)'}" stroke="${isActive ? acc.stroke : 'var(--line)'}" stroke-width="${isActive ? '1.9' : '1'}"/>`;
      // Col 1: Cute 22x22 glyph badge + Word (16..170, auto-wraps 2-3 lines for phrases/idioms)
      g += `<rect x="16" y="${vlNum(midY - 12)}" width="24" height="24" rx="7" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += `<g transform="translate(17,${vlNum(midY - 11)}) scale(0.34375)">${vlRenderGlyph(vis.glyph, accKey, uid)}</g>`;
      g += vlWordTextEl(46, midY + 5, it, { size: 13, bold: true, anchor: 'start', fill: 'var(--ink)', hlFill: acc.stroke, maxW: wordMaxW, maxLines: 3, valign: 'center' });

      // Arrow 1 (178..198 — 8px clearance on both sides)
      g += `<line x1="178" y1="${vlNum(midY)}" x2="198" y2="${vlNum(midY)}" stroke="${acc.stroke}" stroke-width="2" stroke-linecap="round" marker-end="${mUrl}"/>`;

      // Col 2: Register pill (206..294)
      g += `<rect x="206" y="${vlNum(midY - 12)}" width="88" height="24" rx="12" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += vlTextEl(250, midY + 4, it.reg || it.tag || '常用', { size: 12, bold: true, fill: acc.text, maxW: 78 });

      // Arrow 2 (302..322 — 8px clearance on both sides)
      g += `<line x1="302" y1="${vlNum(midY)}" x2="322" y2="${vlNum(midY)}" stroke="${acc.stroke}" stroke-width="2" stroke-linecap="round" marker-end="${mUrl}"/>`;

      // Col 3: Collocation Target capsule (330..564, 234px wide!)
      g += `<rect x="330" y="${vlNum(midY - 13)}" width="234" height="26" rx="13" fill="${isActive ? 'var(--paper)' : acc.bg}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="1.1"/>`;
      g += vlTextEl(447, midY + 4, vis.target || it.colloc || it.cn, { size: 12, bold: true, fill: 'var(--ink)', maxW: 218 });

      // Col 4: Short Scene Cue pill (572..664, 92px wide)
      g += `<rect x="572" y="${vlNum(midY - 12)}" width="92" height="24" rx="8" fill="var(--subtle)" stroke="var(--line-soft)" stroke-width="1"/>`;
      g += vlTextEl(618, midY + 4, vis.cue || it.tag || '', { size: 12, fill: 'var(--ink-muted)', maxW: 80 });

      body += vlWrapHit(it, isActive, g);
    }
    const H = cursorY + 12;

    return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '搭配矩阵图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
  }

  // =========================================================================
  // Archetype 6 · `flow` (chronological / causal steps with directional arrows)
  // =========================================================================
  function vlDrawFlowConnector(arrowType, accKey, uid, x0, x1, midY) {
    const type = String(arrowType || 'forward').trim().toLowerCase();
    const acc = vlGetAccent(accKey);
    const mUrl = vlMarkerUrl(uid, accKey);
    const ax0 = vlNum(x0 + 3);
    const ax1 = vlNum(x1 - 3);
    const y = vlNum(midY);

    if (type === 'backward') {
      return `<line x1="${ax1}" y1="${y}" x2="${ax0}" y2="${y}" stroke="${acc.stroke}" stroke-width="2.4" stroke-linecap="round" marker-end="${mUrl}"/>`;
    }
    if (type === 'both') {
      return `<line x1="${vlNum(x0 + 5)}" y1="${y}" x2="${vlNum(x1 - 5)}" y2="${y}" stroke="${acc.stroke}" stroke-width="2.4" stroke-linecap="round" marker-start="${mUrl}" marker-end="${mUrl}"/>`;
    }
    if (type === 'dashed') {
      return `<line x1="${ax0}" y1="${y}" x2="${ax1}" y2="${y}" stroke="${acc.stroke}" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="4 3" marker-end="${mUrl}"/>`;
    }
    if (type === 'block') {
      const mx = vlNum((x0 + x1) / 2);
      return `<line x1="${ax0}" y1="${y}" x2="${vlNum(mx - 4)}" y2="${y}" stroke="var(--clay)" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M ${vlNum(mx - 3)} ${vlNum(y - 6)} L ${vlNum(mx + 7)} ${vlNum(y + 6)} M ${vlNum(mx + 7)} ${vlNum(y - 6)} L ${vlNum(mx - 3)} ${vlNum(y + 6)}" stroke="var(--clay)" stroke-width="2.6" stroke-linecap="round"/>`;
    }
    return `<line x1="${ax0}" y1="${y}" x2="${ax1}" y2="${y}" stroke="${acc.stroke}" stroke-width="2.4" stroke-linecap="round" marker-end="${mUrl}"/>`;
  }

  function renderFlowSvg(group, activeLow, uid) {
    const items = Array.isArray(group.items) ? group.items : [];
    const W = 680;
    const n = Math.max(1, items.length);
    const accents = items.map(it => (it.vis && it.vis.accent) || 'primary');
    const padX = 14;
    const padY = 14;
    const arrowGap = 28;
    const gapY = 22;
    const twoRows = n >= 5;
    const colsTop = twoRows ? 3 : n;
    const cardW = (W - padX * 2 - arrowGap * (colsTop - 1)) / colsTop;
    let maxWordLines = 1;
    for (let i = 0; i < items.length; i++) {
      const lay = vlWrapWordLayout(items[i].w, cardW - 14, 13, true, 3);
      if (lay.lines.length > maxWordLines) maxWordLines = lay.lines.length;
    }
    const extraH = (maxWordLines - 1) * 14;
    const cardH = 166 + extraH;
    const H = twoRows ? (padY * 2 + cardH * 2 + gapY) : (padY * 2 + cardH);

    let body = '';
    const coords = [];

    for (let i = 0; i < items.length; i++) {
      const row = twoRows && i >= 3 ? 1 : 0;
      const col = twoRows && i >= 3 ? (i - 3) : i;
      const rowCount = row === 0 ? colsTop : (n - 3);
      const rowTotalW = rowCount * cardW + (rowCount - 1) * arrowGap;
      const x0 = (W - rowTotalW) / 2 + col * (cardW + arrowGap);
      const y0 = padY + row * (cardH + gapY);
      coords.push({ x0, y0, row, col });
    }

    // Draw connectors between adjacent nodes on the same row
    for (let i = 0; i < items.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const visA = items[i].vis || {};
      const visB = items[i + 1].vis || {};
      const connArrow = visA.arrow || visB.arrow || 'forward';
      const connAcc = visA.accent || visB.accent || 'primary';
      if (a.row === b.row) {
        body += vlDrawFlowConnector(connArrow, connAcc, uid, a.x0 + cardW, b.x0, a.y0 + cardH / 2);
      } else {
        // Gentle row-wrap indicator at top-center of row 2
        const mx = W / 2;
        const y1 = a.y0 + cardH + 3;
        const y2 = b.y0 - 3;
        body += `<line x1="${vlNum(mx)}" y1="${vlNum(y1)}" x2="${vlNum(mx)}" y2="${vlNum(y2)}" stroke="var(--ink-muted)" stroke-width="2" stroke-dasharray="3 3" marker-end="${vlMarkerUrl(uid, 'muted')}"/>`;
      }
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const vis = it.vis || {};
      const accKey = vlNormalizeAccent(vis.accent);
      const acc = vlGetAccent(accKey);
      const isActive = activeLow && String(it.w || '').trim().toLowerCase() === activeLow;
      const { x0, y0 } = coords[i];
      const midX = x0 + cardW / 2;
      const rawStep = vis.step != null ? vis.step : (vis.role != null ? vis.role : (i + 1));
      const stepLbl = VL_FLOW_ROLE_LABELS[String(rawStep).toLowerCase()] || String(rawStep);

      let g = `<rect x="${vlNum(x0)}" y="${vlNum(y0)}" width="${vlNum(cardW)}" height="${cardH}" rx="14" fill="${isActive ? acc.bg : 'var(--paper)'}" stroke="${isActive ? acc.stroke : acc.border}" stroke-width="${isActive ? '2.2' : '1.2'}"/>`;
      // Step badge pill top-left
      const badgeW = Math.max(24, Math.round(vlEstimateTextWidth(stepLbl, 12, true) + 14));
      g += `<rect x="${vlNum(x0 + 10)}" y="${vlNum(y0 + 10)}" width="${badgeW}" height="22" rx="11" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += vlTextEl(x0 + 10 + badgeW / 2, y0 + 25, stepLbl, { size: 12, bold: true, fill: acc.text });

      // Centered cute glyph (44x44)
      const fallbackGlyph = vis.arrow === 'block' ? 'warning-alert' : (vis.arrow === 'backward' ? 'arrow-back' : 'arrow-right');
      g += `<g transform="translate(${vlNum(midX - 22)},${vlNum(y0 + 36)}) scale(0.6875)">${vlRenderGlyph(vis.glyph || fallbackGlyph, accKey, uid)}</g>`;

      g += vlWordTextEl(midX, y0 + 106, it, { size: 13, bold: true, fill: 'var(--ink)', hlFill: acc.stroke, maxW: cardW - 14, maxLines: 3 });
      const pillW = cardW - 20;
      g += `<rect x="${vlNum(x0 + 10)}" y="${vlNum(y0 + 120 + extraH)}" width="${vlNum(pillW)}" height="28" rx="14" fill="${acc.bg}" stroke="${acc.border}" stroke-width="1"/>`;
      g += vlTextEl(midX, y0 + 138 + extraH, it.tag || it.cn, { size: 12, bold: true, fill: acc.text, maxW: pillW - 12 });
      body += vlWrapHit(it, isActive, g);
    }

    return `<svg viewBox="0 0 ${W} ${H}" class="vl-svg" role="img" aria-label="${vlEscXml(group.title || '流程因果图')}">${vlBuildMarkerDefs(uid, accents)}${body}</svg>`;
  }

  function renderVisualLexiconSvg(group, activeWord) {
    if (!group || typeof group !== 'object') return '';
    const uid = 'vl' + (++vlState.svgUid);
    const activeLow = String(activeWord || '').trim().toLowerCase();
    const arch = String(group.archetype || 'scene').trim().toLowerCase();
    if (arch === 'curve') return renderCurveSvg(group, activeLow, uid);
    if (arch === 'scale') return renderScaleSvg(group, activeLow, uid);
    if (arch === 'space') return renderSpaceSvg(group, activeLow, uid);
    if (arch === 'matrix') return renderMatrixSvg(group, activeLow, uid);
    if (arch === 'flow') return renderFlowSvg(group, activeLow, uid);
    return renderSceneSvg(group, activeLow, uid);
  }

  // =========================================================================
  // Zero-CORS Lazy Loader (./dict/visuals.js), Lossless V2 Hydration & Lookup
  // =========================================================================
  function vlHydrateV2Payload(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== 2) return raw;
    const cats = Array.isArray(raw.cats) ? raw.cats : [];
    const archs = Array.isArray(raw.archs) ? raw.archs : [];
    const layouts = Array.isArray(raw.layouts) ? raw.layouts : [];
    const regs = Array.isArray(raw.regs) ? raw.regs : [];
    const accs = Array.isArray(raw.accs) ? raw.accs : [];
    const shapes = Array.isArray(raw.shapes) ? raw.shapes : [];
    const glyphs = Array.isArray(raw.glyphs) ? raw.glyphs : [];
    const poses = Array.isArray(raw.poses) ? raw.poses : [];
    const roles = Array.isArray(raw.roles) ? raw.roles : [];
    const arrows = Array.isArray(raw.arrows) ? raw.arrows : [];
    const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];

    const groupIds = new Array(rawGroups.length);
    for (let i = 0; i < rawGroups.length; i++) {
      const g = rawGroups[i];
      groupIds[i] = Array.isArray(g) ? String(g[0] || '') : '';
    }

    const groupsMap = Object.create(null);
    const indexMap = Object.create(null);
    const addIdx = (rawKey, gid) => {
      if (!rawKey) return;
      const k = String(rawKey).trim().toLowerCase().replace(/\s+/g, ' ');
      if (!k) return;
      const bucket = indexMap[k];
      if (!bucket) {
        indexMap[k] = [gid];
      } else if (bucket.indexOf(gid) < 0) {
        bucket.push(gid);
      }
    };

    for (let gi = 0; gi < rawGroups.length; gi++) {
      const tup = rawGroups[gi];
      if (!Array.isArray(tup) || tup.length < 5) continue;
      const gid = groupIds[gi];
      const title = tup[1];
      const category = typeof tup[2] === 'number' ? (cats[tup[2]] || '') : String(tup[2] || '');
      const arch = typeof tup[3] === 'number' ? (archs[tup[3]] || '') : String(tup[3] || '');
      const rawItems = Array.isArray(tup[4]) ? tup[4] : [];
      const items = new Array(rawItems.length);

      for (let ii = 0; ii < rawItems.length; ii++) {
        const it = rawItems[ii];
        const w = it[0];
        const regRaw = it[3];
        const reg = typeof regRaw === 'number' ? (regs[regRaw] || '') : String(regRaw || '');
        const rv = it[6];
        let vis;
        if (Array.isArray(rv)) {
          vis = { accent: typeof rv[0] === 'number' ? accs[rv[0]] : rv[0] };
          if (arch === 'curve') {
            if (rv.length > 1 && rv[1] != null) vis.shape = typeof rv[1] === 'number' ? shapes[rv[1]] : rv[1];
            if (rv.length > 2 && rv[2] != null) vis.level = rv[2];
            if (rv.length > 3 && rv[3] != null) vis.glyph = typeof rv[3] === 'number' ? glyphs[rv[3]] : rv[3];
            if (rv.length > 4 && rv[4] != null) vis.hl = rv[4];
          } else if (arch === 'scale') {
            if (rv.length > 1 && rv[1] != null) vis.rank = rv[1];
            if (rv.length > 2 && rv[2] != null) vis.glyph = typeof rv[2] === 'number' ? glyphs[rv[2]] : rv[2];
            if (rv.length > 3 && rv[3] != null) vis.hl = rv[3];
          } else if (arch === 'scene') {
            if (rv.length > 1 && rv[1] != null) vis.glyph = typeof rv[1] === 'number' ? glyphs[rv[1]] : rv[1];
            if (rv.length > 2 && rv[2] != null) vis.hl = rv[2];
          } else if (arch === 'space') {
            if (rv.length > 1 && rv[1] != null) vis.pos = typeof rv[1] === 'number' ? poses[rv[1]] : rv[1];
            if (rv.length > 2 && rv[2] != null) vis.glyph = typeof rv[2] === 'number' ? glyphs[rv[2]] : rv[2];
            if (rv.length > 3 && rv[3] != null) vis.hl = rv[3];
          } else if (arch === 'matrix') {
            if (rv.length > 1 && rv[1] != null) vis.glyph = typeof rv[1] === 'number' ? glyphs[rv[1]] : rv[1];
            if (rv.length > 2 && rv[2] != null) vis.target = rv[2];
            if (rv.length > 3 && rv[3] != null) vis.cue = rv[3];
            if (rv.length > 4 && rv[4] != null) vis.hl = rv[4];
          } else if (arch === 'flow') {
            if (rv.length > 1 && rv[1] != null) vis.glyph = typeof rv[1] === 'number' ? glyphs[rv[1]] : rv[1];
            if (rv.length > 2 && rv[2] != null) vis.arrow = typeof rv[2] === 'number' ? arrows[rv[2]] : rv[2];
            if (rv.length > 3 && rv[3] != null) vis.step = rv[3];
            if (rv.length > 4 && rv[4] != null) vis.role = typeof rv[4] === 'number' ? roles[rv[4]] : rv[4];
            if (rv.length > 5 && rv[5] != null) vis.hl = rv[5];
          }
        } else {
          vis = rv && typeof rv === 'object' ? rv : {};
        }

        const itemObj = {
          w,
          cn: it[1],
          tag: it[2],
          reg,
          diff: it[4],
          colloc: it[5],
          vis
        };
        if (it.length > 7 && Array.isArray(it[7]) && it[7].length) {
          itemObj.aliases = it[7];
        }
        items[ii] = itemObj;

        addIdx(w, gid);
        if (itemObj.aliases) {
          for (let ai = 0; ai < itemObj.aliases.length; ai++) {
            addIdx(itemObj.aliases[ai], gid);
          }
        }
      }

      const grpObj = {
        id: gid,
        title,
        category,
        archetype: arch,
        items
      };
      if (tup.length > 6 && tup[6] != null) {
        grpObj.layout = typeof tup[6] === 'number' ? layouts[tup[6]] : String(tup[6]);
      }
      if (tup.length > 5 && Array.isArray(tup[5]) && tup[5].length) {
        const relOut = new Array(tup[5].length);
        for (let ri = 0; ri < tup[5].length; ri++) {
          const rv = tup[5][ri];
          relOut[ri] = typeof rv === 'number' ? groupIds[rv] : String(rv);
        }
        grpObj.relatedGroups = relOut;
      }
      groupsMap[gid] = grpObj;
    }

    const delta = raw.deltaIdx && typeof raw.deltaIdx === 'object' ? raw.deltaIdx : null;
    if (delta) {
      const dKeys = Object.keys(delta);
      for (let i = 0; i < dKeys.length; i++) {
        const k = dKeys[i];
        const v = delta[k];
        if (typeof v === 'number') {
          const gid = groupIds[v];
          if (gid) addIdx(k, gid);
        } else if (Array.isArray(v)) {
          for (let j = 0; j < v.length; j++) {
            const rv = v[j];
            const gid = typeof rv === 'number' ? groupIds[rv] : String(rv || '');
            if (gid) addIdx(k, gid);
          }
        }
      }
    }

    return {
      version: 1,
      groupCount: Number(raw.groupCount) || rawGroups.length,
      wordCount: Number(raw.wordCount) || 0,
      indexCount: Number(raw.indexCount) || Object.keys(indexMap).length,
      groups: groupsMap,
      index: indexMap
    };
  }

  function getVisualLexiconSync() {
    const g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
    if (g && g.__IELTS_VISUAL_LEXICON__ && typeof g.__IELTS_VISUAL_LEXICON__ === 'object') {
      const raw = g.__IELTS_VISUAL_LEXICON__;
      if (raw.version === 2) {
        if (vlState.rawLexiconRef === raw && vlState.lexicon) {
          return vlState.lexicon;
        }
        const hydrated = vlHydrateV2Payload(raw);
        g.__IELTS_VISUAL_LEXICON__ = hydrated;
        vlState.rawLexiconRef = hydrated;
        vlState.lexicon = hydrated;
        vlState.failed = false;
        return hydrated;
      }
      vlState.rawLexiconRef = raw;
      vlState.lexicon = raw;
      vlState.failed = false;
      return vlState.lexicon;
    }
    return vlState.lexicon;
  }

  function resetVisualLexiconFailed() {
    const wasFailed = Boolean(vlState.failed);
    vlState.failed = false;
    if (wasFailed && !vlState.lexicon) {
      vlState.promise = null;
    }
    return true;
  }

  function ensureVisualLexiconLoaded() {
    const ready = getVisualLexiconSync();
    if (ready) return Promise.resolve(ready);
    if (vlState.failed) return Promise.resolve(null);
    if (vlState.promise) return vlState.promise;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return Promise.resolve(null);
    }
    const parent = document.head || document.body || document.documentElement;
    if (!parent || typeof parent.appendChild !== 'function') {
      return Promise.resolve(null);
    }

    vlState.promise = new Promise(resolve => {
      let settled = false;
      let timer = null;
      const done = lex => {
        if (settled) return;
        settled = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        vlState.promise = null;
        if (lex) {
          vlState.lexicon = lex;
          vlState.failed = false;
          hydrateLazyVisualLexPills();
        } else {
          vlState.failed = true;
        }
        resolve(lex || null);
      };
      timer = setTimeout(() => done(getVisualLexiconSync()), 6000);
      try {
        const sc = document.createElement('script');
        sc.async = true;
        sc.src = './dict/visuals.js';
        sc.onload = () => {
          if (sc.parentNode) {
            try { sc.parentNode.removeChild(sc); } catch (_) {}
          }
          done(getVisualLexiconSync());
        };
        sc.onerror = () => {
          if (sc.parentNode) {
            try { sc.parentNode.removeChild(sc); } catch (_) {}
          }
          done(null);
        };
        parent.appendChild(sc);
      } catch (_) {
        done(null);
      }
    });
    return vlState.promise;
  }

  function vlExpandSlashVariants(str) {
    const s = String(str || '').trim();
    if (!s || s.indexOf('/') < 0) return [];
    const tokens = s.split(' ');
    let variants = [''];
    for (let ti = 0; ti < tokens.length; ti++) {
      const tok = tokens[ti];
      const alts = tok.indexOf('/') >= 0
        ? tok.split('/').map(x => x.trim()).filter(Boolean)
        : [tok];
      if (!alts.length) continue;
      const next = [];
      for (let vi = 0; vi < variants.length; vi++) {
        const pref = variants[vi];
        for (let ai = 0; ai < alts.length; ai++) {
          next.push(pref ? `${pref} ${alts[ai]}` : alts[ai]);
          if (next.length >= 8) break;
        }
        if (next.length >= 8) break;
      }
      variants = next;
    }
    return variants.filter(v => v && v !== s);
  }

  function vlBuildLookupCandidates(rawWord) {
    const raw = String(rawWord || '').trim().toLowerCase();
    if (!raw) return [];
    const cands = [];
    const add = s => {
      const v = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (v && !cands.includes(v)) cands.push(v);
    };
    const stripEllipsis = s => String(s || '').replace(/…|\.{3}/g, ' ').replace(/\s+/g, ' ').trim();
    const normPossessive = s => String(s || '').replace(/\b(?:sb's|someone's)\b/g, "one's").replace(/\s+/g, ' ').trim();
    const stripPlaceholders = s => {
      const rawStr = String(s || '');
      const hasPoss = /\b(?:one's|sb's|someone's)\b/.test(rawStr);
      // Strip object placeholders only without splitting sb's / someone's
      const objStripped = rawStr
        .replace(/\b(?:sb(?!'s)\.?|sth\.?|someone(?!'s)|something)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!hasPoss) return objStripped;
      const fullStripped = objStripped
        .replace(/\b(?:one's|sb's|someone's)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!fullStripped || VL_PROTECTED_POSSESSIVE_COLLAPSE.has(fullStripped)) {
        return objStripped;
      }
      return fullStripped;
    };

    const stripped = raw
      .replace(/^[\s"'`“”‘’([{\-]+|[\s"'`“”‘’)\]}.,;:!?]+$/g, '')
      .replace(/\s+/g, ' ');
    add(raw);
    if (stripped) add(stripped);

    const base = stripped || raw;
    const noEll = stripEllipsis(base);
    if (noEll && noEll !== base) add(noEll);

    // Expand slash alternatives (e.g. "take/do a course" -> "take a course", "do a course"; "as if/though" -> "as if", "as though")
    const slashSeeds = [base];
    if (noEll && noEll !== base) slashSeeds.push(noEll);
    for (let si = 0; si < slashSeeds.length; si++) {
      const seed = slashSeeds[si];
      const possNorm = normPossessive(seed);
      if (possNorm && possNorm !== seed) add(possNorm);
      if (seed.indexOf('/') >= 0) {
        const expanded = vlExpandSlashVariants(seed);
        for (let ei = 0; ei < expanded.length; ei++) {
          add(expanded[ei]);
          const expPoss = normPossessive(expanded[ei]);
          if (expPoss && expPoss !== expanded[ei]) add(expPoss);
          const cl = stripPlaceholders(expanded[ei]);
          if (cl) add(cl);
        }
      }
      const cleanSeed = stripPlaceholders(seed);
      if (cleanSeed && cleanSeed !== seed) {
        add(cleanSeed);
        const clPoss = normPossessive(cleanSeed);
        if (clPoss && clPoss !== cleanSeed) add(clPoss);
        if (cleanSeed.indexOf('/') >= 0) {
          const expandedCl = vlExpandSlashVariants(cleanSeed);
          for (let ei = 0; ei < expandedCl.length; ei++) add(expandedCl[ei]);
        }
      }
    }

    const lemmatizePhrasalHead = phr => {
      const parts = String(phr || '').split(' ');
      if (parts.length < 2) return;
      const head = parts[0];
      const tail = parts.slice(1).join(' ');
      if (VL_PHRASAL_IRREG_HEADS[head]) add(`${VL_PHRASAL_IRREG_HEADS[head]} ${tail}`);
      if (VL_INFLECTION_COLLISION_BLOCKLIST.has(head)) return;
      if (head.endsWith('ing') && head.length >= 6) {
        const st = head.slice(0, -3);
        add(`${st} ${tail}`);
        add(`${st}e ${tail}`);
        if (st.length >= 3 && st[st.length - 1] === st[st.length - 2]) add(`${st.slice(0, -1)} ${tail}`);
      } else if (head.endsWith('ed') && head.length >= 5 && !head.endsWith('eed')) {
        const st = head.slice(0, -2);
        add(`${st} ${tail}`);
        add(`${st}e ${tail}`);
        if (st.length >= 3 && st[st.length - 1] === st[st.length - 2]) add(`${st.slice(0, -1)} ${tail}`);
      } else if (head.endsWith('ies') && head.length >= 5) {
        add(`${head.slice(0, -3)}y ${tail}`);
      } else if (head.endsWith('es') && head.length >= 4) {
        if (/(?:ch|sh|x|z|s|o)es$/.test(head)) add(`${head.slice(0, -2)} ${tail}`);
        add(`${head.slice(0, -1)} ${tail}`);
      } else if (head.endsWith('s') && head.length >= 4 && !head.endsWith('ss')) {
        add(`${head.slice(0, -1)} ${tail}`);
      }
    };

    // Multi-word phrasal verb head lemmatization (e.g. putting off -> put off, leaving… behind -> leave behind)
    if (base.includes(' ') || (noEll && noEll.includes(' '))) {
      const multiSnap = cands.slice(0, 12);
      for (let mi = 0; mi < multiSnap.length; mi++) {
        const phr = multiSnap[mi];
        if (!phr || !phr.includes(' ') || phr.indexOf('/') >= 0 || phr.indexOf('…') >= 0) continue;
        lemmatizePhrasalHead(phr);
      }
      return cands;
    }

    // Single-word UK/US spelling variants (always safe even for blocklisted headwords)
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV && UK_US_EQUIV[base]) add(UK_US_EQUIV[base]);
    if (typeof wfGetSpellingVariants === 'function') {
      try { wfGetSpellingVariants(base).forEach(add); } catch (_) {}
    }

    // Never strip inflections or map homographs for collision-blocklisted distinct headwords
    if (VL_INFLECTION_COLLISION_BLOCKLIST.has(base)) {
      return cands;
    }

    // Safe irregular lemma lookups (no unguarded -er chopping or derivational leakage)
    if (typeof getDictIrregLemmas === 'function') {
      try {
        const irregMap = getDictIrregLemmas();
        if (irregMap && irregMap[base]) add(irregMap[base]);
      } catch (_) {}
    }
    if (typeof WU_REV_IRREG_MAP !== 'undefined' && WU_REV_IRREG_MAP && WU_REV_IRREG_MAP[base]) {
      add(WU_REV_IRREG_MAP[base]);
    }
    if (VL_PHRASAL_IRREG_HEADS[base]) add(VL_PHRASAL_IRREG_HEADS[base]);

    // Collision-guarded inflection suffix fallback (works identically with or without 09-command-palette.js)
    if (base.length >= 5 && base.endsWith('ies')) add(base.slice(0, -3) + 'y');
    if (base.length >= 5 && base.endsWith('ied')) add(base.slice(0, -3) + 'y');
    if (base.length >= 5 && base.endsWith('ier')) add(base.slice(0, -3) + 'y');
    if (base.length >= 6 && base.endsWith('iest')) add(base.slice(0, -4) + 'y');
    if (base.length >= 5 && base.endsWith('ves')) {
      add(base.slice(0, -3) + 'f');
      add(base.slice(0, -3) + 'fe');
    }
    if (base.length >= 5 && base.endsWith('ing')) {
      if (base.endsWith('ying')) {
        add(base.slice(0, -4) + 'ie');
        if (base.length >= 6) add(base.slice(0, -3));
      } else if (base.length >= 6) {
        const st = base.slice(0, -3);
        add(st);
        add(st + 'e');
        if (st.length >= 3 && st[st.length - 1] === st[st.length - 2]) add(st.slice(0, -1));
      } else if (/^[aeiou]/.test(base)) {
        // 5-letter vowel-initial -ing forms (e.g. using -> use, aging -> age, owing -> owe)
        add(base.slice(0, -3) + 'e');
      }
    }
    if (base.length >= 4 && base.endsWith('ed')) {
      if (base.endsWith('eed')) {
        // Guarded -eed past forms (e.g. agreed -> agree, freed -> free; feed/seed/need/bleed/speed are blocklisted)
        if (base.length >= 5) add(base.slice(0, -1));
      } else if (base.length >= 5) {
        const st = base.slice(0, -2);
        add(st);
        add(st + 'e');
        if (st.length >= 3 && st[st.length - 1] === st[st.length - 2]) add(st.slice(0, -1));
      } else if (!/^(?:sh|sl|fl|bl|br|sp|pl|cr|tr|dr|sk|st|sn|sw|tw)ed$/.test(base)) {
        // 4-letter -e + d verbs only (e.g. used -> use, aged -> age, owed -> owe, tied -> tie)
        add(base.slice(0, -1));
      }
    }
    if (base.length >= 6 && base.endsWith('ses')) {
      add(base.slice(0, -2) + 'is');
    }
    if (base.length >= 4 && base.endsWith('es')) {
      if (/(?:ch|sh|x|z|s|o)es$/.test(base)) add(base.slice(0, -2));
      add(base.slice(0, -1));
    }
    if (base.length >= 4 && base.endsWith('s') && !base.endsWith('ss') && !base.endsWith('us') && !base.endsWith('is')) {
      add(base.slice(0, -1));
    }
    if (base.length >= 5 && base.endsWith('ly')) {
      if (base === 'truly') add('true');
      else if (base === 'duly') add('due');
      else if (base === 'wholly') add('whole');
      else if (base.endsWith('ily')) add(base.slice(0, -3) + 'y');
      else if (base.endsWith('ically') && base.length >= 8) {
        add(base.slice(0, -2));
        add(base.slice(0, -4));
      } else if (/(?:ab|ib|ub|mb|mp|nt|st|bt|id)ly$/.test(base)) {
        add(base.slice(0, -1) + 'e');
        add(base.slice(0, -2));
      } else if (base.length >= 6 || (base.length === 5 && !/(?:rly|lly|ply|ely|oly|uly)$/.test(base))) {
        add(base.slice(0, -2));
      }
    }
    // Also add UK/US spelling variants for derived lemma candidates
    if (typeof wfGetSpellingVariants === 'function') {
      const snap = cands.slice(1, 6);
      for (let i = 0; i < snap.length; i++) {
        try { wfGetSpellingVariants(snap[i]).forEach(add); } catch (_) {}
      }
    }
    return cands;
  }

  function vlGetNormFallbackIndex(lex) {
    if (!lex || !lex.index) return null;
    if (vlState.normIdxLex === lex && vlState.normIdxMap) return vlState.normIdxMap;
    const map = Object.create(null);
    const keys = Object.keys(lex.index);
    const needsNormRe = /…|\.{3}|\/|\b(?:sb's|someone's|one's|sb\.?|sth\.?|someone|something)\b/;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!needsNormRe.test(k)) continue;
      const gids = lex.index[k];
      if (!Array.isArray(gids) || !gids.length) continue;
      const forms = vlBuildLookupCandidates(k);
      for (let fi = 0; fi < forms.length; fi++) {
        const f = forms[fi];
        if (!f || f === k || lex.index[f]) continue;
        let bucket = map[f];
        if (!bucket) {
          bucket = gids.slice();
          map[f] = bucket;
        } else {
          for (let gi = 0; gi < gids.length; gi++) {
            if (bucket.indexOf(gids[gi]) < 0) bucket.push(gids[gi]);
          }
        }
      }
    }
    vlState.normIdxLex = lex;
    vlState.normIdxMap = map;
    return map;
  }

  function vlMatchCanonicalItem(group, candidates) {
    const items = Array.isArray(group && group.items) ? group.items : [];
    if (!items.length) return null;
    for (let ci = 0; ci < candidates.length; ci++) {
      const cand = candidates[ci];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (String(it.w || '').trim().toLowerCase() === cand) return it;
      }
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (Array.isArray(it.aliases) && it.aliases.some(a => String(a || '').trim().toLowerCase() === cand)) {
          return it;
        }
      }
    }
    // Normalized fallback (matches e.g. "leave behind" -> "leave… behind" or "as though" -> "as if/though")
    const candSet = new Set(candidates);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const wForms = vlBuildLookupCandidates(it.w);
      for (let fi = 0; fi < wForms.length; fi++) {
        if (candSet.has(wForms[fi])) return it;
      }
    }
    return items[0];
  }

  function vlSharedPrefixLen(a, b) {
    const s1 = String(a || '');
    const s2 = String(b || '');
    const lim = Math.min(s1.length, s2.length);
    let n = 0;
    while (n < lim && s1.charCodeAt(n) === s2.charCodeAt(n)) n++;
    return n;
  }

  function vlIsLookalikeGroup(group) {
    if (!group || typeof group !== 'object') return false;
    const cat = String(group.category || '');
    if (/(?:形近|音形|同根|象形|同音|近音)/.test(cat)) return true;
    const id = String(group.id || '');
    if (/^vg_(?:lk|t5)/.test(id)) return true;
    const items = Array.isArray(group.items) ? group.items : [];
    for (let i = 0; i < items.length; i++) {
      if (items[i] && items[i].vis && items[i].vis.hl) return true;
    }
    return false;
  }

  function lookupVisualGroupsForWord(word, opts) {
    const lex = getVisualLexiconSync();
    if (!lex || !lex.groups || !lex.index) return [];
    const cands = vlBuildLookupCandidates(word);
    if (!cands.length) return [];

    const qStr = String(word || '').trim();
    const normFallback = vlGetNormFallbackIndex(lex);
    const seenIds = new Set();
    const hits = [];
    for (let i = 0; i < cands.length; i++) {
      const cand = cands[i];
      const gIds = lex.index[cand] || (normFallback && normFallback[cand]);
      if (!Array.isArray(gIds) || !gIds.length) continue;
      for (let gi = 0; gi < gIds.length; gi++) {
        const gid = gIds[gi];
        if (!gid || seenIds.has(gid) || !lex.groups[gid]) continue;
        seenIds.add(gid);
        const grp = lex.groups[gid];
        const matchedItem = vlMatchCanonicalItem(grp, cands);
        hits.push({
          group: grp,
          groupId: gid,
          matchedWord: matchedItem ? matchedItem.w : cand,
          matchedItem,
          queryWord: qStr,
          isFamilyFallback: false,
          familyBridgeWord: ''
        });
      }
    }
    if (hits.length) return hits;

    // Smart Word-Family / Derivational Fallback (opt-in via { allowFamilyFallback: true })
    if (opts && opts.allowFamilyFallback === true && typeof lookupWordFamily === 'function') {
      const baseLow = cands[0];
      const siblingList = [];
      const seenSib = new Set(cands);
      const probeLimit = Math.min(4, cands.length);
      for (let ci = 0; ci < probeLimit; ci++) {
        const probe = cands[ci];
        if (!probe || probe.includes(' ')) continue;
        let fam = null;
        try { fam = lookupWordFamily(probe); } catch (_) { fam = null; }
        if (!fam || !Array.isArray(fam.derivatives) || !fam.derivatives.length) continue;
        for (let di = 0; di < fam.derivatives.length; di++) {
          const d = fam.derivatives[di];
          const sw = d && d.w ? String(d.w).trim().toLowerCase() : '';
          if (!sw || seenSib.has(sw)) continue;
          seenSib.add(sw);
          siblingList.push(sw);
          if (typeof wfGetSpellingVariants === 'function') {
            try {
              const svs = wfGetSpellingVariants(sw);
              for (let vi = 0; vi < svs.length; vi++) {
                const vLow = String(svs[vi] || '').trim().toLowerCase();
                if (vLow && !seenSib.has(vLow)) {
                  seenSib.add(vLow);
                  siblingList.push(vLow);
                }
              }
            } catch (_) {}
          }
        }
      }

      const bestByGroup = new Map();
      for (let si = 0; si < siblingList.length; si++) {
        const sib = siblingList[si];
        const gIds = lex.index[sib] || (normFallback && normFallback[sib]);
        if (!Array.isArray(gIds) || !gIds.length) continue;
        for (let gi = 0; gi < gIds.length; gi++) {
          const gid = gIds[gi];
          const grp = gid ? lex.groups[gid] : null;
          if (!grp) continue;
          const items = Array.isArray(grp.items) ? grp.items : [];
          const canonMatch = items.find(it => String(it.w || '').trim().toLowerCase() === sib);
          const isCanon = Boolean(canonMatch);
          const matchedItem = canonMatch || vlMatchCanonicalItem(grp, [sib]);
          const score = (isCanon ? 100 : 10)
            + vlSharedPrefixLen(baseLow, sib) * 3
            - Math.abs(sib.length - baseLow.length) * 0.4;
          const prev = bestByGroup.get(gid);
          if (!prev || (isCanon && !prev.isCanon) || (isCanon === prev.isCanon && score > prev.score)) {
            bestByGroup.set(gid, {
              group: grp,
              groupId: gid,
              matchedWord: matchedItem ? matchedItem.w : sib,
              matchedItem,
              queryWord: qStr,
              isFamilyFallback: true,
              familyBridgeWord: canonMatch ? canonMatch.w : sib,
              isCanon,
              score
            });
          }
        }
      }

      if (bestByGroup.size) {
        const ranked = Array.from(bestByGroup.values())
          .sort((a, b) =>
            (Number(b.isCanon) - Number(a.isCanon)) ||
            (b.score - a.score) ||
            String(a.groupId).localeCompare(String(b.groupId))
          )
          .slice(0, 2);
        return ranked.map(r => ({
          group: r.group,
          groupId: r.groupId,
          matchedWord: r.matchedWord,
          matchedItem: r.matchedItem,
          queryWord: r.queryWord,
          isFamilyFallback: true,
          familyBridgeWord: r.familyBridgeWord
        }));
      }
    }

    return [];
  }

  function hasVisualLexiconHit(word, opts) {
    return lookupVisualGroupsForWord(word, opts).length > 0;
  }

  function renderVisualLexiconPillHtml(word, opts) {
    const w = String(word || '').trim();
    if (!w) return '';
    const o = opts || {};
    const compact = o.compact === true;
    const allowFamily = o.allowFamilyFallback === true;
    const extraCls = o.className ? ` ${o.className}` : '';
    const compactCls = compact ? ' is-compact' : '';
    const lex = getVisualLexiconSync();
    if (lex) {
      if (!hasVisualLexiconHit(w, { allowFamilyFallback: allowFamily })) return '';
      return `<button type="button" class="vl-pill-btn${compactCls}${extraCls}" data-open-visual-lex="${vlEscXml(w)}"${allowFamily ? ' data-vl-allow-family="1"' : ''} title="查看易混词场景图解与辨析">🎨 辨析</button>`;
    }
    if (vlState.failed) return '';
    ensureVisualLexiconLoaded();
    return `<span class="vl-pill-slot" data-vl-lazy-word="${vlEscXml(w)}" data-vl-lazy-cls="${vlEscXml(extraCls)}"${compact ? ' data-vl-lazy-compact="1"' : ''}${allowFamily ? ' data-vl-lazy-family="1"' : ''} hidden></span>`;
  }

  function hydrateLazyVisualLexPills() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    const lex = getVisualLexiconSync();
    if (!lex) return;
    const slots = document.querySelectorAll('[data-vl-lazy-word]');
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const w = slot.getAttribute('data-vl-lazy-word') || '';
      const cls = slot.getAttribute('data-vl-lazy-cls') || '';
      const compact = slot.getAttribute('data-vl-lazy-compact') === '1';
      const allowFamily = slot.getAttribute('data-vl-lazy-family') === '1';
      if (w && hasVisualLexiconHit(w, { allowFamilyFallback: allowFamily })) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `vl-pill-btn${compact ? ' is-compact' : ''}${cls}`;
        btn.setAttribute('data-open-visual-lex', w);
        if (allowFamily) btn.setAttribute('data-vl-allow-family', '1');
        btn.title = '查看易混词场景图解与辨析';
        btn.textContent = '🎨 辨析';
        if (slot.parentNode) slot.parentNode.replaceChild(btn, slot);
      } else if (slot.parentNode) {
        slot.parentNode.removeChild(slot);
      }
    }
  }

  // =========================================================================
  // Interactive Visual Disambiguation Card (shared by Dictionary & Modal)
  // =========================================================================
  function vlSerializeFamilyMap(mapObj) {
    if (!mapObj || typeof mapObj !== 'object') return '';
    const parts = [];
    const keys = Object.keys(mapObj);
    for (let i = 0; i < keys.length; i++) {
      const k = String(keys[i] || '').trim();
      const v = String(mapObj[k] || '').trim();
      if (k && v) parts.push(`${k}:${v}`);
    }
    return parts.join('|');
  }

  function vlParseFamilyMap(str) {
    const out = Object.create(null);
    const raw = String(str || '').trim();
    if (!raw) return out;
    const segs = raw.split('|');
    for (let i = 0; i < segs.length; i++) {
      const idx = segs[i].indexOf(':');
      if (idx > 0) {
        const k = segs[i].slice(0, idx).trim();
        const v = segs[i].slice(idx + 1).trim();
        if (k && v) out[k] = v;
      }
    }
    return out;
  }

  function renderVisualLexiconCardHtml(groupOrHits, activeWord, opts) {
    const o = opts || {};
    const lex = getVisualLexiconSync();
    const familyMap = Object.assign(Object.create(null), o.familyBridgeMap || {});
    let groupList = [];
    if (Array.isArray(groupOrHits)) {
      for (let i = 0; i < groupOrHits.length; i++) {
        const h = groupOrHits[i];
        const g = h && h.group ? h.group : h;
        if (!g) continue;
        groupList.push(g);
        if (h && h.isFamilyFallback && h.familyBridgeWord && g.id && !familyMap[g.id]) {
          familyMap[g.id] = String(h.familyBridgeWord).trim();
        }
      }
    } else if (groupOrHits && typeof groupOrHits === 'object') {
      const g = groupOrHits.group || groupOrHits;
      if (g) {
        groupList = [g];
        if (groupOrHits.isFamilyFallback && groupOrHits.familyBridgeWord && g.id && !familyMap[g.id]) {
          familyMap[g.id] = String(groupOrHits.familyBridgeWord).trim();
        }
      }
    }
    if (!groupList.length) return '';

    const activeGroupId = (o.activeGroupId && groupList.some(g => g.id === o.activeGroupId))
      ? o.activeGroupId
      : groupList[0].id;
    const group = groupList.find(g => g.id === activeGroupId) || groupList[0];
    const items = Array.isArray(group.items) ? group.items : [];
    if (!items.length) return '';

    if (o.familyBridgeWord && String(o.familyBridgeWord).trim()) {
      familyMap[group.id] = String(o.familyBridgeWord).trim();
    }
    const activeFamilyBridge = familyMap[group.id] || '';
    const familyMapAttr = vlSerializeFamilyMap(familyMap);

    const targetLow = String(activeWord || '').trim().toLowerCase();
    let selItem = items.find(it => String(it.w || '').trim().toLowerCase() === targetLow)
      || items.find(it => Array.isArray(it.aliases) && it.aliases.some(a => String(a || '').trim().toLowerCase() === targetLow))
      || items[0];
    const selWord = selItem.w;
    const selAccKey = vlNormalizeAccent(selItem.vis && selItem.vis.accent);
    const contextMode = o.context || 'dict'; // 'dict' | 'modal'
    const currentDictWordLow = String(o.currentDictWord || '').trim().toLowerCase();
    const showDictJumpBtn = o.showDictJump !== false && (
      contextMode === 'modal' || String(selWord || '').trim().toLowerCase() !== currentDictWordLow
    );

    const groupIdsCsv = groupList.map(g => g.id).join(',');
    const groupTabsHtml = groupList.length > 1
      ? `<div class="vl-group-tabs" role="tablist" aria-label="相关辨析词群">${groupList.map(g =>
        `<button type="button" class="vl-group-tab ${g.id === group.id ? 'is-active' : ''}" role="tab" aria-selected="${g.id === group.id ? 'true' : 'false'}" data-vl-switch-group="${vlEscXml(g.id)}">${vlEscXml(g.title)}</button>`
      ).join('')}</div>`
      : '';

    const svgHtml = renderVisualLexiconSvg(group, selWord);
    const archLbl = VL_ARCHETYPE_LABELS[String(group.archetype || '').toLowerCase()] || '场景图解';
    const familyBadgeHtml = activeFamilyBridge
      ? `<span class="vl-family-badge">🌱 同族辨析（经由 ${vlEscXml(activeFamilyBridge)}）</span>`
      : '';

    const siblingPillsHtml = items.map(it => {
      const isAct = it.w === selWord;
      const aKey = vlNormalizeAccent(it.vis && it.vis.accent);
      return `<button type="button" class="vl-sib-pill is-acc-${aKey}${isAct ? ' is-active' : ''}" data-vl-select-word="${vlEscXml(it.w)}" aria-pressed="${isAct ? 'true' : 'false'}">${vlRenderHighlightedWordHtml(it)}</button>`;
    }).join('');

    const relatedIds = Array.isArray(group.relatedGroups) ? group.relatedGroups : [];
    const relatedChips = [];
    if (lex && lex.groups) {
      for (let i = 0; i < relatedIds.length; i++) {
        const rid = relatedIds[i];
        const rg = lex.groups[rid];
        if (!rg || rid === group.id) continue;
        relatedChips.push(`<button type="button" class="vl-rel-chip" data-vl-jump-group="${vlEscXml(rid)}">${vlEscXml(rg.title)}</button>`);
      }
    }
    const relatedHtml = relatedChips.length
      ? `<div class="vl-related-row"><span class="vl-related-lbl">🔗 延伸辨析：</span><div class="vl-related-chips">${relatedChips.join('')}</div></div>`
      : '';

    const jumpBtnLabel = contextMode === 'dict' ? `📖 查「${selWord}」` : `📖 词典查「${selWord}」`;
    const isWideDiagram = items.length >= 4 || String(group.archetype || '').toLowerCase() === 'matrix';

    return `
      <div class="vl-card" data-vl-group-id="${vlEscXml(group.id)}" data-vl-group-ids="${vlEscXml(groupIdsCsv)}" data-vl-context="${vlEscXml(contextMode)}" data-vl-dict-word="${vlEscXml(o.currentDictWord || '')}"${familyMapAttr ? ` data-vl-family-map="${vlEscXml(familyMapAttr)}"` : ''}>
        <div class="vl-card-head">
          <div class="vl-card-title-row">
            <span class="vl-card-title">🎨 ${vlEscXml(group.title)}</span>
            <span class="vl-cat-badge">${vlEscXml(group.category || archLbl)}</span>
            <span class="vl-arch-badge">${vlEscXml(archLbl)}</span>
            ${familyBadgeHtml}
          </div>
          ${groupTabsHtml}
        </div>
        <div class="vl-svg-stage${isWideDiagram ? ' is-wide-diagram' : ''}">${svgHtml}</div>
        <div class="vl-sibling-bar" role="group" aria-label="同组易混词切换">${siblingPillsHtml}</div>
        <div class="vl-detail-panel is-acc-${selAccKey}">
          <div class="vl-detail-top">
            <div class="vl-detail-word-wrap">
              <strong class="vl-detail-word">${vlRenderHighlightedWordHtml(selItem)}</strong>
              <button type="button" class="btn btn-sm vl-speak-btn" data-speak="${vlEscXml(selWord)}" title="朗读 ${vlEscXml(selWord)}">🔊</button>
              ${selItem.reg ? `<span class="vl-reg-pill">${vlEscXml(selItem.reg)}</span>` : ''}
              ${selItem.tag ? `<span class="vl-tag-pill">${vlEscXml(selItem.tag)}</span>` : ''}
            </div>
            ${showDictJumpBtn ? `<button type="button" class="btn btn-sm vl-dict-jump-btn" data-vl-dict-jump="${vlEscXml(selWord)}" title="在离线牛津词典中查看完整词条">${vlEscXml(jumpBtnLabel)}</button>` : ''}
          </div>
          <div class="vl-detail-cn">${vlEscXml(selItem.cn || '')}</div>
          ${selItem.diff ? `<div class="vl-detail-diff"><span class="vl-detail-lbl">辨析要点</span><span>${vlRenderInlineDiffHtml(selItem.diff)}</span></div>` : ''}
          ${selItem.colloc ? `<div class="vl-detail-colloc"><span class="vl-detail-lbl">高频搭配</span><code>${vlEscXml(selItem.colloc)}</code></div>` : ''}
        </div>
        ${relatedHtml}
      </div>
    `;
  }

  function vlFocusElSafe(el) {
    if (!el || typeof el.focus !== 'function') return false;
    try { el.focus({ preventScroll: true }); return true; }
    catch (_) {
      try { el.focus(); return true; } catch (__) { return false; }
    }
  }

  function vlRestoreFocusInsideCard(newCard, focusHint) {
    if (!newCard || !focusHint || typeof newCard.querySelectorAll !== 'function') return false;
    if (focusHint.type === 'group' && focusHint.gid) {
      const tabs = newCard.querySelectorAll('[data-vl-switch-group]');
      for (let i = 0; i < tabs.length; i++) {
        if (tabs[i] && tabs[i].getAttribute && tabs[i].getAttribute('data-vl-switch-group') === focusHint.gid) {
          return vlFocusElSafe(tabs[i]);
        }
      }
    }
    const wantLow = String(focusHint.word || '').trim().toLowerCase();
    const nodes = newCard.querySelectorAll('[data-vl-select-word]');
    let exactPreferred = null;
    let exactAny = null;
    let firstPill = null;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      if (!nd || typeof nd.getAttribute !== 'function') continue;
      const isPill = Boolean(nd.classList && nd.classList.contains('vl-sib-pill'));
      if (!firstPill && isPill) firstPill = nd;
      const wLow = String(nd.getAttribute('data-vl-select-word') || '').trim().toLowerCase();
      if (wantLow && wLow === wantLow) {
        if (!exactAny) exactAny = nd;
        if (Boolean(focusHint.isPill) === isPill && !exactPreferred) exactPreferred = nd;
      }
    }
    return vlFocusElSafe(exactPreferred || exactAny || firstPill);
  }

  function vlRefreshCardInPlace(cardEl, nextGroupId, nextWord, opts) {
    if (!cardEl) return false;
    const lex = getVisualLexiconSync();
    if (!lex || !lex.groups) return false;
    const rawIds = String(cardEl.getAttribute('data-vl-group-ids') || '').split(',').map(s => s.trim()).filter(Boolean);
    const targetGid = nextGroupId || cardEl.getAttribute('data-vl-group-id') || rawIds[0];
    const targetGroup = lex.groups[targetGid];
    if (!targetGroup) return false;

    const groups = rawIds.map(id => lex.groups[id]).filter(Boolean);
    if (!groups.some(g => g.id === targetGroup.id)) groups.push(targetGroup);

    const resolvedWord = nextWord || (targetGroup.items && targetGroup.items[0] ? targetGroup.items[0].w : '');
    const o = opts || {};
    const doc = typeof document !== 'undefined' ? document : null;
    const activeEl = doc && doc.activeElement ? doc.activeElement : null;
    const hadFocusInside = Boolean(activeEl && typeof cardEl.contains === 'function' && cardEl.contains(activeEl));
    let focusHint = null;
    if (hadFocusInside) {
      if (activeEl.hasAttribute && activeEl.hasAttribute('data-vl-select-word')) {
        focusHint = {
          type: 'word',
          word: resolvedWord || activeEl.getAttribute('data-vl-select-word') || '',
          isPill: Boolean(activeEl.classList && activeEl.classList.contains('vl-sib-pill'))
        };
      } else if (activeEl.hasAttribute && activeEl.hasAttribute('data-vl-switch-group')) {
        focusHint = { type: 'group', gid: targetGroup.id, word: resolvedWord, isPill: true };
      } else {
        focusHint = { type: 'word', word: resolvedWord, isPill: true };
      }
    } else if (o.restoreFocus) {
      focusHint = {
        type: o.focusType || 'word',
        gid: targetGroup.id,
        word: resolvedWord,
        isPill: o.preferPill !== false
      };
    }

    const context = cardEl.getAttribute('data-vl-context') || 'dict';
    const currentDictWord = cardEl.getAttribute('data-vl-dict-word') || '';
    const familyBridgeMap = vlParseFamilyMap(cardEl.getAttribute('data-vl-family-map'));
    const html = renderVisualLexiconCardHtml(groups, resolvedWord, {
      activeGroupId: targetGroup.id,
      context,
      currentDictWord,
      familyBridgeMap
    });
    if (!html) return false;

    const host = cardEl.parentNode;
    if (!host) return false;
    const wrap = document.createElement('div');
    wrap.innerHTML = html.trim();
    const newCard = wrap.firstElementChild;
    if (newCard) {
      host.replaceChild(newCard, cardEl);
      // Sync browser detail header if card lives inside gallery detail view
      const browserEl = newCard.closest ? newCard.closest('.vl-browser') : null;
      if (browserEl) {
        browserEl.setAttribute('data-vl-state-active-group', targetGroup.id);
        browserEl.setAttribute('data-vl-state-active-word', resolvedWord);
        const metaEl = browserEl.querySelector ? browserEl.querySelector('.vl-browser-detail-meta') : null;
        if (metaEl) {
          const archLbl = VL_ARCHETYPE_LABELS[String(targetGroup.archetype || '').toLowerCase()] || '场景图解';
          const cnt = Array.isArray(targetGroup.items) ? targetGroup.items.length : 0;
          metaEl.textContent = `${targetGroup.category || archLbl} · ${archLbl} · ${cnt} 词`;
        }
        const embedMode = browserEl.getAttribute('data-vl-state-embed') || 'modal';
        if (embedMode === 'cmdp' && typeof cmdpState !== 'undefined' && cmdpState) {
          cmdpState.visualActiveGroupId = targetGroup.id;
          cmdpState.visualActiveWord = resolvedWord;
        } else if (embedMode === 'modal') {
          vlState.browser.activeGroupId = targetGroup.id;
          vlState.browser.activeWord = resolvedWord;
        }
      }
      if (focusHint) vlRestoreFocusInsideCard(newCard, focusHint);
      return true;
    }
    return false;
  }

  // =========================================================================
  // V26.3 Interactive 「🎨 辨析图鉴」 Gallery Engine
  // Shared by both standalone #visual-lex-modal AND embedded #cmdp-modal tab
  // =========================================================================
  function getVisualLexiconStats() {
    const lex = getVisualLexiconSync();
    if (!lex || !lex.groups) {
      return {
        ready: false,
        groupCount: 0,
        wordCount: 0,
        indexCount: 0,
        lookalikeCount: 0,
        categories: {},
        byArchetype: {}
      };
    }
    if (vlState.statsCacheLex === lex && vlState.statsCacheVal) {
      return vlState.statsCacheVal;
    }
    const groupsArr = Object.values(lex.groups);
    const catCounts = Object.create(null);
    const archCounts = Object.create(null);
    const canonWords = new Set();
    let lookalikeCount = 0;

    for (let i = 0; i < groupsArr.length; i++) {
      const g = groupsArr[i];
      if (!g || typeof g !== 'object') continue;
      if (vlIsLookalikeGroup(g)) lookalikeCount++;
      const cat = String(g.category || '其他').trim() || '其他';
      catCounts[cat] = (catCounts[cat] || 0) + 1;
      const arch = String(g.archetype || 'scene').trim().toLowerCase();
      archCounts[arch] = (archCounts[arch] || 0) + 1;
      const items = Array.isArray(g.items) ? g.items : [];
      for (let j = 0; j < items.length; j++) {
        const w = String((items[j] && items[j].w) || '').trim().toLowerCase();
        if (w) canonWords.add(w);
      }
    }

    const sortedCats = {};
    Object.keys(catCounts)
      .sort((a, b) => (catCounts[b] - catCounts[a]) || a.localeCompare(b))
      .forEach(k => { sortedCats[k] = catCounts[k]; });

    const val = {
      ready: true,
      groupCount: Number(lex.groupCount) || groupsArr.length,
      wordCount: Number(lex.wordCount) || canonWords.size,
      indexCount: Number(lex.indexCount) || (lex.index ? Object.keys(lex.index).length : 0),
      lookalikeCount,
      categories: sortedCats,
      byArchetype: archCounts
    };
    vlState.statsCacheLex = lex;
    vlState.statsCacheVal = val;
    return val;
  }

  function vlBuildUserVocabLookup(data) {
    const src = data !== undefined
      ? data
      : (typeof getMergedData === 'function' ? getMergedData() : null);
    if (!src || typeof src !== 'object') {
      return { vocabSet: new Set(), weakSet: new Set(), l1Set: new Set() };
    }

    const packs = Array.isArray(src.packs) ? src.packs : [];
    const pRev = typeof _packsRev !== 'undefined' ? _packsRev : -1;
    const sRev = typeof _stateRev !== 'undefined' ? _stateRev : -1;
    let totalPackItems = 0;
    let firstPackW = '';
    let lastPackW = '';
    for (let pi = 0; pi < packs.length; pi++) {
      const items = packs[pi] && Array.isArray(packs[pi].items) ? packs[pi].items : null;
      if (items && items.length) {
        totalPackItems += items.length;
        if (!firstPackW && items[0] && items[0].w) firstPackW = String(items[0].w);
        const tail = items[items.length - 1];
        if (tail && tail.w) lastPackW = String(tail.w);
      }
    }
    const packSig = `${pRev}|${packs.length}|${totalPackItems}|${firstPackW}|${lastPackW}`;

    const srsMap = src.srs && typeof src.srs === 'object' ? src.srs : null;
    const srsKeys = srsMap ? Object.keys(srsMap) : [];
    const srsCount = srsKeys.length;
    let srsSig = '0';
    if (srsCount > 0) {
      const metaEdit = (src.meta && src.meta.lastMeaningfulEditAt) || '';
      const localUpd = (typeof localState !== 'undefined' && localState && (localState.stateUpdatedAt || localState.lastMeaningfulEditAt)) || '';
      if (srsCount <= 128) {
        let h = srsCount;
        for (let i = 0; i < srsCount; i++) {
          const k = srsKeys[i];
          const r = srsMap[k];
          const lv = Array.isArray(r) ? (Number(r[0]) || 0) : (r && typeof r === 'object' ? (Number(r.level) || 0) : 0);
          const upd = Array.isArray(r) ? String(r[1] || '') : (r && typeof r === 'object' ? String(r.updatedAt || r.updated || '') : '');
          h = ((h * 31) + lv + k.length + upd.length) | 0;
        }
        srsSig = `${sRev}|${srsCount}|${h}|${srsKeys[0]}|${srsKeys[srsCount - 1]}|${metaEdit}|${localUpd}`;
      } else {
        const k0 = srsKeys[0];
        const kMid = srsKeys[srsCount >> 1];
        const kLast = srsKeys[srsCount - 1];
        const lvOf = r => (Array.isArray(r) ? (Number(r[0]) || 0) : (r && typeof r === 'object' ? (Number(r.level) || 0) : 0));
        srsSig = `${sRev}|${srsCount}|${metaEdit}|${localUpd}|${k0}:${lvOf(srsMap[k0])}|${kMid}:${lvOf(srsMap[kMid])}|${kLast}:${lvOf(srsMap[kLast])}`;
      }
    }

    const cached = vlState.userVocabCache;
    if (
      cached &&
      cached.packsRef === packs &&
      cached.packSig === packSig &&
      cached.srsRef === srsMap &&
      cached.srsSig === srsSig
    ) {
      return cached.value;
    }

    // Stage 1: Memoize the heavy 7,000+ pack-item scan independently from SRS mutations
    let packCache = vlState.packVocabCache;
    if (!packCache || packCache.packsRef !== packs || packCache.packSig !== packSig) {
      const pSet = new Set();
      for (let pi = 0; pi < packs.length; pi++) {
        const pk = packs[pi];
        const items = pk && Array.isArray(pk.items) ? pk.items : [];
        for (let ii = 0; ii < items.length; ii++) {
          const it = items[ii];
          const w = String((it && it.w) || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (w) pSet.add(w);
        }
      }
      packCache = { packsRef: packs, packSig, vocabSet: pSet };
      vlState.packVocabCache = packCache;
    }

    // Stage 2: Overlay SRS entries onto pack vocabulary
    const vocabSet = new Set(packCache.vocabSet);
    const weakSet = new Set();
    const l1Set = new Set();
    if (srsMap && srsCount > 0) {
      for (let ki = 0; ki < srsCount; ki++) {
        const k = srsKeys[ki];
        const rec = srsMap[k];
        if (!rec) continue;
        let w = '';
        let lv = 0;
        if (Array.isArray(rec)) {
          lv = Number(rec[0]) || 0;
          const parts = k.split(':');
          w = parts.length >= 3 ? parts.slice(2).join(':') : k;
        } else if (typeof rec === 'object') {
          lv = Number(rec.level) || 0;
          w = rec.w ? String(rec.w) : (k.includes(':') ? k.split(':').slice(2).join(':') : k);
        }
        const wNorm = String(w || '').trim().toLowerCase().replace(/\s+/g, ' ');
        if (!wNorm) continue;
        vocabSet.add(wNorm);
        if (lv === 1) {
          l1Set.add(wNorm);
          weakSet.add(wNorm);
        } else if (lv === 2) {
          weakSet.add(wNorm);
        }
      }
    }

    const value = { vocabSet, weakSet, l1Set };
    vlState.userVocabCache = { packsRef: packs, packSig, srsRef: srsMap, srsSig, value };
    return value;
  }

  function vlGetSearchRows(lex) {
    if (!lex || !lex.groups) return [];
    if (vlState.searchRowsLex === lex && vlState.searchRows) return vlState.searchRows;
    const groupsArr = Object.values(lex.groups);
    const rows = new Array(groupsArr.length);
    let rLen = 0;
    for (let i = 0; i < groupsArr.length; i++) {
      const grp = groupsArr[i];
      if (!grp || !grp.id) continue;
      const isLk = vlIsLookalikeGroup(grp);
      const arch = String(grp.archetype || 'scene').trim().toLowerCase();
      const titleLow = String(grp.title || '').toLowerCase();
      const catLow = String(grp.category || '').toLowerCase();
      const tipLow = String(grp.tip || '').toLowerCase();
      const rawItems = Array.isArray(grp.items) ? grp.items : [];
      const preItems = [];
      const blobParts = [titleLow, catLow];
      if (tipLow) blobParts.push(tipLow);

      for (let j = 0; j < rawItems.length; j++) {
        const it = rawItems[j];
        if (!it || !it.w) continue;
        const wLow = String(it.w).trim().toLowerCase().replace(/\s+/g, ' ');
        const rawAliases = Array.isArray(it.aliases) ? it.aliases : [];
        const aliasLows = [];
        for (let ai = 0; ai < rawAliases.length; ai++) {
          const al = String(rawAliases[ai] || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (al) aliasLows.push(al);
        }
        const cnLow = String(it.cn || '').toLowerCase();
        const tagLow = String(it.tag || '').toLowerCase();
        const diffLow = String(it.diff || '').toLowerCase();
        const collocLow = String(it.colloc || '').toLowerCase();
        const exLow = String(it.ex || '').toLowerCase();
        preItems.push({ w: it.w, wLow, aliasLows, cnLow, tagLow, diffLow, collocLow, exLow });
        blobParts.push(wLow);
        if (aliasLows.length) blobParts.push(aliasLows.join(' '));
        if (cnLow) blobParts.push(cnLow);
        if (tagLow) blobParts.push(tagLow);
        if (diffLow) blobParts.push(diffLow);
        if (collocLow) blobParts.push(collocLow);
        if (exLow) blobParts.push(exLow);
      }

      rows[rLen++] = {
        grp,
        id: grp.id,
        isLk,
        arch,
        titleLow,
        catLow,
        tipLow,
        firstW: preItems.length ? preItems[0].w : '',
        items: preItems,
        blobLow: blobParts.join(' '),
        origIdx: i
      };
    }
    rows.length = rLen;
    vlState.searchRowsLex = lex;
    vlState.searchRows = rows;
    return rows;
  }

  function vlEscapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function vlBuildQueryMatcherCtx(query) {
    const qRaw = String(query || '').trim();
    const qLow = qRaw.toLowerCase().replace(/\s+/g, ' ');
    const qTokens = qLow ? qLow.split(/\s+/).filter(Boolean) : [];
    const hasCjk = /[\u2E80-\u9FFF\uF900-\uFAFF]/.test(qLow);
    const isLatin = Boolean(qLow && !hasCjk && /[a-z]/.test(qLow));
    const isLatinSingle = isLatin && qTokens.length === 1;
    const isLatinMulti = isLatin && qTokens.length > 1;
    const escaped = isLatin ? vlEscapeRegExp(qLow) : '';
    const wbRe = isLatin ? new RegExp('(?:^|[^a-z0-9])' + escaped + '(?:$|[^a-z0-9])') : null;
    const prefixRe = isLatin ? new RegExp('(?:^|[^a-z0-9])' + escaped) : null;
    const lookupCands = qLow ? vlBuildLookupCandidates(qLow) : [];
    const lookupCandSet = new Set(lookupCands);
    return {
      qRaw,
      qLow,
      qTokens,
      hasCjk,
      isLatin,
      isLatinSingle,
      isLatinMulti,
      wbRe,
      prefixRe,
      lookupCands,
      lookupCandSet
    };
  }

  function searchVisualLexiconGroups(query, opts) {
    const lex = getVisualLexiconSync();
    if (!lex || !lex.groups) return [];
    const o = opts || {};
    const qCtx = vlBuildQueryMatcherCtx(query);
    const { qLow, qTokens, isLatin, isLatinSingle, isLatinMulti, wbRe, prefixRe, lookupCands, lookupCandSet } = qCtx;
    const filter = String(o.filter || 'all').trim().toLowerCase();
    const onlyMyVocab = Boolean(o.onlyMyVocab);
    const userVocab = vlBuildUserVocabLookup(o.data);

    // Pre-resolve direct/inflected/normalized index hits when query is non-empty
    const directHitGroupIds = new Set();
    if (qLow && lex.index) {
      const normFallback = vlGetNormFallbackIndex(lex);
      for (let ci = 0; ci < lookupCands.length; ci++) {
        const gids = lex.index[lookupCands[ci]] || (normFallback && normFallback[lookupCands[ci]]);
        if (Array.isArray(gids)) {
          for (let gi = 0; gi < gids.length; gi++) directHitGroupIds.add(gids[gi]);
        }
      }
    }

    const rows = vlGetSearchRows(lex);
    const out = [];
    let hasLatinStrongHit = false;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (filter && filter !== 'all') {
        if (filter === 'lookalike') {
          if (!row.isLk) continue;
        } else if (row.arch !== filter) {
          continue;
        }
      }

      const isDirectHit = qLow ? directHitGroupIds.has(row.id) : false;
      if (qLow && !isDirectHit) {
        if (isLatin) {
          // Fast pre-filter before detailed item scoring (never scattered bag-of-words across blobLow)
          if (row.blobLow.indexOf(qLow) < 0) continue;
        } else if (qTokens.length <= 1) {
          if (row.blobLow.indexOf(qLow) < 0) continue;
        } else {
          let allMatch = true;
          for (let ti = 0; ti < qTokens.length; ti++) {
            if (row.blobLow.indexOf(qTokens[ti]) < 0) {
              allMatch = false;
              break;
            }
          }
          if (!allMatch) continue;
        }
      }

      const preItems = row.items;
      const myVocabWords = [];
      const weakWords = [];
      let l1Count = 0;

      for (let j = 0; j < preItems.length; j++) {
        const pit = preItems[j];
        const wLow = pit.wLow;
        const aliasLows = pit.aliasLows;
        let inVocab = userVocab.vocabSet.has(wLow);
        let isWeak = userVocab.weakSet.has(wLow);
        let isL1 = userVocab.l1Set.has(wLow);
        if (!inVocab || !isWeak || !isL1) {
          for (let ai = 0; ai < aliasLows.length; ai++) {
            const al = aliasLows[ai];
            if (!inVocab && userVocab.vocabSet.has(al)) inVocab = true;
            if (!isWeak && userVocab.weakSet.has(al)) isWeak = true;
            if (!isL1 && userVocab.l1Set.has(al)) isL1 = true;
          }
        }
        if (inVocab) myVocabWords.push(wLow);
        if (isWeak) weakWords.push(wLow);
        if (isL1) l1Count++;
      }

      if (onlyMyVocab && myVocabWords.length === 0) continue;

      let score = 0;
      let matchedWord = row.firstW;
      let matchTier = 0; // 1 = exact/lemma, 2 = whole-word/contiguous phrase, 3 = prefix

      if (qLow) {
        if (isLatinSingle) {
          let bestItemScore = 0;
          let bestItemTier = 0;

          for (let j = 0; j < preItems.length; j++) {
            const pit = preItems[j];
            const wLow = pit.wLow;
            const aliasLows = pit.aliasLows;

            let itScore = 0;
            let itTier = 0;
            if (wLow === qLow) {
              itScore = 128; itTier = 1;
            } else if (aliasLows.indexOf(qLow) >= 0) {
              itScore = 120; itTier = 1;
            } else if (isDirectHit && (lookupCandSet.has(wLow) || aliasLows.some(a => lookupCandSet.has(a)))) {
              itScore = 110; itTier = 1;
            } else if (wbRe.test(wLow)) {
              itScore = 104; itTier = 2;
            } else if (aliasLows.some(a => wbRe.test(a))) {
              itScore = 96; itTier = 2;
            } else if (qLow.length >= 4 && prefixRe.test(wLow)) {
              itScore = 74; itTier = 3;
            } else if (qLow.length >= 4 && aliasLows.some(a => prefixRe.test(a))) {
              itScore = 68; itTier = 3;
            }

            if (itScore > bestItemScore) {
              bestItemScore = itScore;
              bestItemTier = itTier;
              matchedWord = pit.w;
            }
          }

          if (bestItemScore === 0 && isDirectHit) {
            const matchedIt = vlMatchCanonicalItem(row.grp, lookupCands);
            if (matchedIt && matchedIt.w) matchedWord = matchedIt.w;
            bestItemScore = 108;
            bestItemTier = 1;
          }

          score = bestItemScore;
          matchTier = bestItemTier;
          if (score === 0) continue;
          if (matchTier === 1 || matchTier === 2) hasLatinStrongHit = true;
        } else if (isLatinMulti) {
          let bestItemScore = 0;
          let bestItemTier = 0;

          for (let j = 0; j < preItems.length; j++) {
            const pit = preItems[j];
            const wLow = pit.wLow;
            const aliasLows = pit.aliasLows;

            let itScore = 0;
            let itTier = 0;
            if (wLow === qLow) {
              itScore = 128; itTier = 1;
            } else if (aliasLows.indexOf(qLow) >= 0) {
              itScore = 120; itTier = 1;
            } else if (isDirectHit && (lookupCandSet.has(wLow) || aliasLows.some(a => lookupCandSet.has(a)))) {
              itScore = 112; itTier = 1;
            } else if (wbRe.test(wLow)) {
              itScore = 104; itTier = 2;
            } else if (aliasLows.some(a => wbRe.test(a))) {
              itScore = 98; itTier = 2;
            } else if (pit.exLow && wbRe.test(pit.exLow)) {
              itScore = 82; itTier = 2;
            } else if (qLow.length >= 4 && prefixRe.test(wLow)) {
              itScore = 74; itTier = 3;
            } else if (qLow.length >= 4 && aliasLows.some(a => prefixRe.test(a))) {
              itScore = 68; itTier = 3;
            }

            if (itScore > bestItemScore) {
              bestItemScore = itScore;
              bestItemTier = itTier;
              matchedWord = pit.w;
            }
          }

          if (bestItemScore === 0 && isDirectHit) {
            const matchedIt = vlMatchCanonicalItem(row.grp, lookupCands);
            if (matchedIt && matchedIt.w) matchedWord = matchedIt.w;
            bestItemScore = 110;
            bestItemTier = 1;
          }

          score = bestItemScore;
          matchTier = bestItemTier;
          if (score === 0) continue;
          if (matchTier === 1 || matchTier === 2) hasLatinStrongHit = true;
        } else {
          // Chinese / CJK / non-Latin substring search (unchanged)
          let bestItemScore = 0;

          if (isDirectHit) score = Math.max(score, 95);
          if (row.titleLow.indexOf(qLow) >= 0) score = Math.max(score, 52);
          if (row.catLow.indexOf(qLow) >= 0) score = Math.max(score, 44);
          if (row.tipLow && row.tipLow.indexOf(qLow) >= 0) score = Math.max(score, 28);

          for (let j = 0; j < preItems.length; j++) {
            const pit = preItems[j];
            const wLow = pit.wLow;
            const aliasLows = pit.aliasLows;

            let itScore = 0;
            if (wLow === qLow) itScore = 120;
            else if (aliasLows.indexOf(qLow) >= 0) itScore = 104;
            else if (wLow.startsWith(qLow)) itScore = 84;
            else if (aliasLows.some(a => a.startsWith(qLow))) itScore = 72;
            else if (wLow.indexOf(qLow) >= 0) itScore = 60;
            else if (aliasLows.some(a => a.indexOf(qLow) >= 0)) itScore = 54;
            else if (pit.cnLow.indexOf(qLow) >= 0) itScore = 48;
            else if (pit.tagLow.indexOf(qLow) >= 0) itScore = 36;
            else if (pit.diffLow.indexOf(qLow) >= 0) itScore = 30;
            else if (pit.collocLow.indexOf(qLow) >= 0) itScore = 26;

            if (itScore > bestItemScore) {
              bestItemScore = itScore;
              matchedWord = pit.w;
            }
          }
          score = Math.max(score, bestItemScore);

          // Multi-token fallback for CJK/mixed queries (all tokens already verified present in row.blobLow above)
          if (score === 0 && qTokens.length > 1) {
            score = 22;
          }
          if (score === 0) continue;
        }
      }

      out.push({
        group: row.grp,
        groupId: row.id,
        matchedWord,
        score,
        isLookalike: row.isLk,
        myVocabCount: myVocabWords.length,
        weakCount: weakWords.length,
        l1Count,
        weakWords,
        myVocabWords,
        _matchTier: matchTier,
        _origIdx: row.origIdx
      });
    }

    // For Latin queries with an exact/whole-word Tier 1/2 hit:
    // - Suppress Tier 3 prefix collisions on short stems (<= 6 chars, e.g. feed->feedback, cover->covert/coverage, part->participate)
    // - Suppress Tier 3 partial-prefix phrase hits when an exact/whole-phrase hit exists
    let filteredOut = out;
    if (isLatin && hasLatinStrongHit && (isLatinMulti || qLow.length <= 6)) {
      filteredOut = out.filter(r => r._matchTier !== 3);
    }

    filteredOut.sort((a, b) => {
      if (qLow && b.score !== a.score) return b.score - a.score;
      if (b.l1Count !== a.l1Count) return b.l1Count - a.l1Count;
      if (b.weakCount !== a.weakCount) return b.weakCount - a.weakCount;
      if (onlyMyVocab && b.myVocabCount !== a.myVocabCount) return b.myVocabCount - a.myVocabCount;
      return a._origIdx - b._origIdx;
    });

    const lim = Number(o.limit);
    const finalList = (lim > 0 && filteredOut.length > lim) ? filteredOut.slice(0, lim) : filteredOut;
    return finalList.map(r => ({
      group: r.group,
      groupId: r.groupId,
      matchedWord: r.matchedWord,
      score: r.score,
      isLookalike: r.isLookalike,
      myVocabCount: r.myVocabCount,
      weakCount: r.weakCount,
      l1Count: r.l1Count,
      weakWords: r.weakWords,
      myVocabWords: r.myVocabWords
    }));
  }

  function renderVisualLexiconBrowserHtml(opts) {
    const o = opts || {};
    const query = String(o.query || '').trim();
    const filter = VL_BROWSER_FILTERS.some(f => f.id === o.filter) ? o.filter : 'all';
    const onlyMyVocab = Boolean(o.onlyMyVocab);
    const activeGroupId = String(o.activeGroupId || '').trim();
    const activeWord = String(o.activeWord || '').trim();
    const pageLimit = Math.max(12, Number(o.pageLimit) || VL_BROWSER_PAGE_STEP);
    const embedMode = String(o.embedMode || 'modal').trim() || 'modal';

    const lex = getVisualLexiconSync();
    if (!lex || !lex.groups) {
      if (vlState.failed) {
        return `<div class="vl-browser" data-vl-state-embed="${vlEscXml(embedMode)}"><div class="vl-browser-empty">离线场景图解分片（<code>dict/visuals.js</code>）未挂载，请确认 <code>dict/</code> 目录完整。</div></div>`;
      }
      ensureVisualLexiconLoaded();
      return `<div class="vl-browser" data-vl-state-embed="${vlEscXml(embedMode)}"><div class="vl-browser-empty">正在加载场景图解与易混词辨析图鉴…</div></div>`;
    }

    const commonAttrs =
      `data-vl-state-embed="${vlEscXml(embedMode)}" ` +
      `data-vl-state-query="${vlEscXml(query)}" ` +
      `data-vl-state-filter="${vlEscXml(filter)}" ` +
      `data-vl-state-myvocab="${onlyMyVocab ? '1' : '0'}" ` +
      `data-vl-state-active-group="${vlEscXml(activeGroupId)}" ` +
      `data-vl-state-active-word="${vlEscXml(activeWord)}" ` +
      `data-vl-state-page-limit="${pageLimit}"`;

    // ---- Detail View: Full Interactive Card for Selected Group ----
    if (activeGroupId && lex.groups[activeGroupId]) {
      const grp = lex.groups[activeGroupId];
      const items = Array.isArray(grp.items) ? grp.items : [];
      const focusW = activeWord || (items[0] ? items[0].w : '');
      const archLbl = VL_ARCHETYPE_LABELS[String(grp.archetype || '').toLowerCase()] || '场景图解';
      const cardHtml = renderVisualLexiconCardHtml(grp, focusW, {
        context: embedMode === 'cmdp' ? 'dict' : 'modal'
      });
      return `
        <div class="vl-browser is-detail" ${commonAttrs}>
          <div class="vl-browser-detail-bar">
            <button type="button" class="btn btn-sm vl-browser-back-btn" data-vl-browser-back="1">← 返回辨析图鉴列表</button>
            <span class="vl-browser-detail-meta">${vlEscXml(grp.category || archLbl)} · ${vlEscXml(archLbl)} · ${items.length} 词</span>
          </div>
          <div class="vl-browser-detail-card">${cardHtml}</div>
        </div>
      `;
    }

    // ---- Gallery Grid View ----
    const results = searchVisualLexiconGroups(query, {
      filter,
      onlyMyVocab,
      data: o.data
    });
    const visible = results.slice(0, pageLimit);
    const remaining = Math.max(0, results.length - visible.length);

    let totalWordsInHits = 0;
    let weakGroupCount = 0;
    const hitWordSet = new Set();
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      if (r.weakCount > 0) weakGroupCount++;
      const items = Array.isArray(r.group.items) ? r.group.items : [];
      for (let j = 0; j < items.length; j++) {
        const w = String((items[j] && items[j].w) || '').trim().toLowerCase();
        if (w) hitWordSet.add(w);
      }
    }
    totalWordsInHits = hitWordSet.size;

    const filterChipsHtml = VL_BROWSER_FILTERS.map(f => {
      const isAct = f.id === filter;
      return `<button type="button" class="vl-browser-chip${isAct ? ' is-active' : ''}" role="tab" aria-selected="${isAct ? 'true' : 'false'}" data-vl-browser-filter="${vlEscXml(f.id)}">${vlEscXml(f.label)}</button>`;
    }).join('');

    const myVocabBtnHtml = `<button type="button" class="vl-browser-myvocab-btn${onlyMyVocab ? ' is-active' : ''}" data-vl-browser-myvocab="1" aria-pressed="${onlyMyVocab ? 'true' : 'false'}" title="只显示包含当前词库或错词本词汇的辨析词群，L1/L2 生疏词自动置顶">⭐ 仅看本库/错词</button>`;

    const summaryParts = [
      `共命中 <strong>${results.length}</strong> 组辨析`,
      `覆盖 <strong>${totalWordsInHits}</strong> 词`
    ];
    if (remaining > 0) summaryParts.push(`已显示前 ${visible.length} 组`);
    if (weakGroupCount > 0) summaryParts.push(`含 ${weakGroupCount} 组 L1/L2 生疏词优先`);
    const summaryHtml = `<div class="vl-browser-summary">${summaryParts.join(' · ')}</div>`;

    const chipQ = vlBuildQueryMatcherCtx(query);
    const qLow = chipQ.qLow;
    const hasStrongResultForChip = chipQ.isLatin && results.some(r => Number(r.score) >= 95);
    const allowPrefixChip = chipQ.isLatin && qLow.length >= 4 && (!hasStrongResultForChip || (!chipQ.isLatinMulti && qLow.length >= 7));
    const isChipQueryHit = it => {
      if (!qLow) return false;
      const wLow = String(it.w || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const aliasLows = Array.isArray(it.aliases)
        ? it.aliases.map(a => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean)
        : [];
      if (chipQ.isLatin) {
        if (wLow === qLow || aliasLows.indexOf(qLow) >= 0) return true;
        if (chipQ.lookupCandSet.has(wLow) || aliasLows.some(a => chipQ.lookupCandSet.has(a))) return true;
        if (chipQ.wbRe.test(wLow) || aliasLows.some(a => chipQ.wbRe.test(a))) return true;
        if (allowPrefixChip && (chipQ.prefixRe.test(wLow) || aliasLows.some(a => chipQ.prefixRe.test(a)))) return true;
        return false;
      }
      return Boolean(wLow.includes(qLow) || aliasLows.some(a => a.includes(qLow)));
    };
    let gridHtml = '';
    if (!visible.length) {
      gridHtml = `
        <div class="vl-browser-empty">
          <div>未找到匹配的易混词辨析词群${query ? `（关键词「<strong>${vlEscXml(query)}</strong>」）` : ''}。</div>
          <div style="margin-top:8px;">
            <button type="button" class="btn btn-sm" data-vl-browser-reset="1">重置筛选条件</button>
          </div>
        </div>
      `;
    } else {
      const cardsHtml = visible.map(r => {
        const grp = r.group;
        const items = Array.isArray(grp.items) ? grp.items : [];
        const archLbl = VL_ARCHETYPE_LABELS[String(grp.archetype || '').toLowerCase()] || '场景图解';
        const weakSetLocal = new Set(r.weakWords || []);

        let vocabBadgeHtml = '';
        if (r.weakCount > 0) {
          vocabBadgeHtml = `<span class="vl-browser-weak-badge">🔥 含 ${r.weakCount} 生疏词</span>`;
        } else if (r.myVocabCount > 0) {
          vocabBadgeHtml = `<span class="vl-browser-vocab-badge">✓ 本库 ${r.myVocabCount} 词</span>`;
        }

        const wordsHtml = items.map(it => {
          const wLow = String(it.w || '').trim().toLowerCase();
          const isW = weakSetLocal.has(wLow);
          const isHit = isChipQueryHit(it);
          return `<span class="vl-browser-word-chip${isW ? ' is-weak' : ''}${isHit ? ' is-hit' : ''}">${vlRenderHighlightedWordHtml(it)}</span>`;
        }).join('');

        const cnPreview = items
          .slice(0, 4)
          .map(it => String(it.cn || '').trim())
          .filter(Boolean)
          .join(' · ');

        return `
          <button type="button" class="vl-browser-card${r.weakCount > 0 ? ' is-has-weak' : ''}" data-vl-browser-open-group="${vlEscXml(grp.id)}" data-vl-browser-open-word="${vlEscXml(r.matchedWord || '')}">
            <div class="vl-browser-card-head">
              <span class="vl-browser-card-title">${vlEscXml(grp.title)}</span>
              <div class="vl-browser-card-badges">
                ${vocabBadgeHtml}
                <span class="vl-browser-cat-pill${r.isLookalike ? ' is-lookalike' : ''}">${vlEscXml(grp.category || archLbl)}</span>
                <span class="vl-browser-arch-pill">${vlEscXml(archLbl)}</span>
              </div>
            </div>
            <div class="vl-browser-card-words">${wordsHtml}</div>
            ${cnPreview ? `<div class="vl-browser-card-cn">${vlEscXml(cnPreview)}</div>` : ''}
          </button>
        `;
      }).join('');
      gridHtml = `<div class="vl-browser-grid">${cardsHtml}</div>`;
    }

    const moreHtml = remaining > 0
      ? `<div class="vl-browser-more-wrap"><button type="button" class="btn btn-sm vl-browser-more-btn" data-vl-browser-more="1">加载更多（剩余 ${remaining} 组）</button></div>`
      : '';

    return `
      <div class="vl-browser" ${commonAttrs}>
        <div class="vl-browser-toolbar">
          <div class="vl-browser-filters" role="tablist" aria-label="辨析图鉴分类筛选">${filterChipsHtml}</div>
          <div class="vl-browser-toggle-wrap">${myVocabBtnHtml}</div>
        </div>
        ${summaryHtml}
        ${gridHtml}
        ${moreHtml}
      </div>
    `;
  }

  function vlSyncBrowserContainer(browserEl, nextState, opts) {
    if (!browserEl) return false;
    const o = opts || {};
    const embedMode = nextState.embedMode || browserEl.getAttribute('data-vl-state-embed') || 'modal';
    const data = typeof getMergedData === 'function' ? getMergedData() : undefined;

    if (embedMode === 'cmdp' && typeof cmdpState !== 'undefined' && cmdpState) {
      cmdpState.visualFilter = nextState.filter;
      cmdpState.visualOnlyMyVocab = Boolean(nextState.onlyMyVocab);
      cmdpState.visualActiveGroupId = nextState.activeGroupId || '';
      cmdpState.visualActiveWord = nextState.activeWord || '';
      cmdpState.visualPageLimit = nextState.pageLimit || VL_BROWSER_PAGE_STEP;
      if (o.syncQueryToInput) {
        cmdpState.query = nextState.query || '';
        const cmdpInput = typeof document !== 'undefined' ? document.getElementById('cmdp-input') : null;
        if (cmdpInput) cmdpInput.value = cmdpState.query;
      }
    } else if (embedMode === 'modal') {
      vlState.browser.query = nextState.query || '';
      vlState.browser.filter = nextState.filter || 'all';
      vlState.browser.onlyMyVocab = Boolean(nextState.onlyMyVocab);
      vlState.browser.activeGroupId = nextState.activeGroupId || '';
      vlState.browser.activeWord = nextState.activeWord || '';
      vlState.browser.pageLimit = nextState.pageLimit || VL_BROWSER_PAGE_STEP;
      if (o.syncQueryToInput) {
        const inp = typeof document !== 'undefined' ? document.getElementById('vl-browser-search-input') : null;
        if (inp) inp.value = vlState.browser.query;
      }
    }

    const html = renderVisualLexiconBrowserHtml({
      query: nextState.query,
      filter: nextState.filter,
      onlyMyVocab: nextState.onlyMyVocab,
      activeGroupId: nextState.activeGroupId,
      activeWord: nextState.activeWord,
      pageLimit: nextState.pageLimit,
      embedMode,
      data
    });

    if (browserEl.id === 'cmdp-results') {
      browserEl.innerHTML = html;
      if (!o.preserveScroll) browserEl.scrollTop = 0;
    } else if (browserEl.id === 'vl-modal-body') {
      const mnt = browserEl.querySelector ? browserEl.querySelector('.vl-browser-mount') : null;
      if (mnt) mnt.innerHTML = html;
      else browserEl.innerHTML = html;
      if (!o.preserveScroll) browserEl.scrollTop = 0;
    } else {
      const parent = browserEl.parentNode;
      if (parent) {
        if (
          (embedMode === 'cmdp' && parent.id === 'cmdp-results') ||
          (parent.classList && parent.classList.contains('vl-browser-mount'))
        ) {
          parent.innerHTML = html;
          if (!o.preserveScroll) {
            parent.scrollTop = 0;
            if (embedMode === 'modal') {
              const modalBody = typeof document !== 'undefined' ? document.getElementById('vl-modal-body') : null;
              if (modalBody) modalBody.scrollTop = 0;
            }
          }
        } else {
          const wrap = document.createElement('div');
          wrap.innerHTML = html.trim();
          const nextEl = wrap.firstElementChild;
          if (nextEl) parent.replaceChild(nextEl, browserEl);
        }
      }
    }

    if (embedMode === 'cmdp' && typeof document !== 'undefined') {
      const statEl = document.getElementById('cmdp-stat');
      if (statEl) {
        const st = getVisualLexiconStats();
        statEl.textContent = st.ready
          ? `🎨 辨析图鉴 · 共 ${st.groupCount} 组 · ${st.wordCount} 词 · 含 ${st.lookalikeCount} 组形近/象形词`
          : '🎨 场景图解与易混词辨析图鉴';
      }
    }
    return true;
  }

  // =========================================================================
  // Lightweight Trainer Post-Reveal & Wide Gallery Modal (#visual-lex-modal)
  // =========================================================================
  function ensureVisualLexModalEl() {
    if (typeof document === 'undefined') return null;
    let modal = document.getElementById('visual-lex-modal');
    if (modal) return modal;
    if (!document.body || typeof document.createElement !== 'function') return null;

    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'visual-lex-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'vl-modal-title');
    modal.innerHTML = `
      <div class="modal vl-modal-box vl-modal-dialog">
        <div class="modal-head vl-modal-head">
          <div class="vl-modal-head-left">
            <strong id="vl-modal-title">🎨 场景图解 &amp; 易混词辨析</strong>
            <span class="vl-modal-sub" id="vl-modal-sub">点击图中任意词汇切换焦点</span>
          </div>
          <button type="button" class="btn btn-sm vl-modal-close-btn" id="btn-close-visual-lex" aria-label="关闭">关闭</button>
        </div>
        <div class="modal-body vl-modal-body" id="vl-modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  function vlSetModalBrowserMode(modal, isBrowser) {
    if (!modal) return;
    if (modal.classList) modal.classList.toggle('is-browser', Boolean(isBrowser));
    const dialog = modal.querySelector ? modal.querySelector('.vl-modal-box, .vl-modal-dialog') : null;
    if (dialog && dialog.classList) {
      dialog.classList.add('vl-modal-dialog');
      dialog.classList.toggle('is-browser', Boolean(isBrowser));
    }
  }

  function syncVisualLexModalCloseLabel() {
    const closeBtn = typeof document !== 'undefined' ? document.getElementById('btn-close-visual-lex') : null;
    if (!closeBtn) return;
    const touch = typeof isTouchInputMode === 'function' && isTouchInputMode();
    const fmt = typeof formatShortcutLabel === 'function' ? formatShortcutLabel : (s => s);
    closeBtn.textContent = touch ? '✕' : 'Esc';
    closeBtn.title = touch ? '关闭' : `关闭（${fmt('Esc')}）`;
  }

  function openVisualLexiconModal(wordOrGroupId, opts) {
    if (typeof isStrictExamActive === 'function' && isStrictExamActive()) return false;
    const modal = ensureVisualLexModalEl();
    if (!modal) return false;
    const o = opts || {};

    if (!vlState.modalOpen && typeof document !== 'undefined') {
      vlState.modalPrevFocus = document.activeElement || null;
    }
    vlState.modalOpen = true;
    vlState.modalMode = 'single';
    if (typeof window !== 'undefined') window.__VL_RETURN_CTX__ = null;
    vlSetModalBrowserMode(modal, false);
    syncVisualLexModalCloseLabel();

    const bodyEl = document.getElementById('vl-modal-body');
    const titleEl = document.getElementById('vl-modal-title');
    const subEl = document.getElementById('vl-modal-sub');
    const query = String(wordOrGroupId || '').trim();

    const paintFromLexicon = lex => {
      if (!vlState.modalOpen || vlState.modalMode !== 'single') return;
      if (!lex || !lex.groups) {
        if (bodyEl) bodyEl.innerHTML = `<div class="vl-empty-state">离线场景图解分片（<code>dict/visuals.js</code>）未挂载，请确认 <code>dict/</code> 目录完整。</div>`;
        return;
      }
      let hits = [];
      let activeWord = query;
      if (o.groupId && lex.groups[o.groupId]) {
        const g = lex.groups[o.groupId];
        hits = [{ group: g, matchedWord: activeWord || (g.items && g.items[0] ? g.items[0].w : '') }];
      } else if (lex.groups[query]) {
        const g = lex.groups[query];
        activeWord = o.word || (g.items && g.items[0] ? g.items[0].w : '');
        hits = [{ group: g, matchedWord: activeWord }];
      } else {
        hits = lookupVisualGroupsForWord(query, { allowFamilyFallback: o.allowFamilyFallback !== false });
        if (hits.length) activeWord = hits[0].matchedWord;
      }

      if (!hits.length) {
        if (titleEl) titleEl.textContent = `🎨 场景图解辨析 · ${query}`;
        if (subEl) subEl.textContent = '暂无匹配的图解辨析组';
        if (bodyEl) {
          bodyEl.innerHTML = `
            <div class="vl-empty-state">
              <div>「<strong>${vlEscXml(query)}</strong>」暂未收录于场景图解易混组。</div>
              <div style="margin-top:10px;">
                <button type="button" class="btn btn-primary btn-sm" data-vl-dict-jump="${vlEscXml(query)}">📖 改查牛津离线词典</button>
              </div>
            </div>
          `;
        }
        return;
      }

      if (titleEl) titleEl.textContent = `🎨 易混词图解 · ${activeWord}`;
      if (subEl) subEl.textContent = hits.length > 1 ? `命中 ${hits.length} 组辨析 · 点击图形或词条切换焦点` : '点击图形或下方词条即可切换辨析焦点';
      if (bodyEl) {
        bodyEl.innerHTML = renderVisualLexiconCardHtml(hits, activeWord, {
          context: 'modal',
          familyBridgeWord: hits[0] && hits[0].isFamilyFallback ? hits[0].familyBridgeWord : ''
        });
      }
    };

    const ready = getVisualLexiconSync();
    if (ready) {
      paintFromLexicon(ready);
    } else {
      if (bodyEl) bodyEl.innerHTML = `<div class="vl-empty-state">正在加载场景图解辨析「${vlEscXml(query)}」…</div>`;
      ensureVisualLexiconLoaded().then(paintFromLexicon);
    }

    modal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
    return true;
  }

  function openVisualLexiconBrowser(opts) {
    if (typeof isStrictExamActive === 'function' && isStrictExamActive()) return false;
    const modal = ensureVisualLexModalEl();
    if (!modal) return false;
    const o = opts || {};

    if (!vlState.modalOpen && typeof document !== 'undefined') {
      vlState.modalPrevFocus = document.activeElement || null;
    }
    if (vlState.browserInputTimer) {
      clearTimeout(vlState.browserInputTimer);
      vlState.browserInputTimer = null;
    }

    vlState.modalOpen = true;
    vlState.modalMode = 'browser';
    if (typeof window !== 'undefined') window.__VL_RETURN_CTX__ = null;
    vlState.browser = {
      query: String(o.query || '').trim(),
      filter: VL_BROWSER_FILTERS.some(f => f.id === o.filter) ? o.filter : 'all',
      onlyMyVocab: Boolean(o.onlyMyVocab),
      activeGroupId: String(o.activeGroupId || '').trim(),
      activeWord: String(o.activeWord || '').trim(),
      pageLimit: Math.max(12, Number(o.pageLimit) || VL_BROWSER_PAGE_STEP)
    };
    vlSetModalBrowserMode(modal, true);
    syncVisualLexModalCloseLabel();

    const bodyEl = document.getElementById('vl-modal-body');
    const titleEl = document.getElementById('vl-modal-title');
    const subEl = document.getElementById('vl-modal-sub');
    if (titleEl) titleEl.textContent = '🎨 场景图解 & 易混词辨析图鉴';

    const paintBrowser = lex => {
      if (!vlState.modalOpen || vlState.modalMode !== 'browser') return;
      if (!lex || !lex.groups) {
        if (subEl) subEl.textContent = '离线图解分片未挂载';
        if (bodyEl) {
          bodyEl.innerHTML = `<div class="vl-empty-state">离线场景图解分片（<code>dict/visuals.js</code>）未挂载，请确认 <code>dict/</code> 目录完整。</div>`;
        }
        return;
      }
      const stats = getVisualLexiconStats();
      if (subEl) {
        subEl.textContent = `共 ${stats.groupCount} 组辨析 · ${stats.wordCount} 词 · 含 ${stats.lookalikeCount} 组形近/象形词`;
      }
      const data = o.data !== undefined
        ? o.data
        : (typeof getMergedData === 'function' ? getMergedData() : undefined);
      const browserHtml = renderVisualLexiconBrowserHtml({
        query: vlState.browser.query,
        filter: vlState.browser.filter,
        onlyMyVocab: vlState.browser.onlyMyVocab,
        activeGroupId: vlState.browser.activeGroupId,
        activeWord: vlState.browser.activeWord,
        pageLimit: vlState.browser.pageLimit,
        data,
        embedMode: 'modal'
      });
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div class="vl-browser-search-bar">
            <input type="search" id="vl-browser-search-input" class="vl-browser-search-input" placeholder="搜易混词 / 形近词 / 中文含义或词群标题..." value="${vlEscXml(vlState.browser.query)}" autocomplete="off" spellcheck="false" />
            <button type="button" class="btn btn-sm vl-browser-search-clear" data-vl-browser-clear="1"${vlState.browser.query ? '' : ' hidden'}>清空</button>
          </div>
          <div class="vl-browser-mount" data-vl-browser-host="modal">${browserHtml}</div>
        `;
      }
      const searchInput = typeof document !== 'undefined' ? document.getElementById('vl-browser-search-input') : null;
      if (searchInput && typeof searchInput.focus === 'function') {
        if (typeof focusIfKbdMode === 'function') focusIfKbdMode(searchInput);
      }
    };

    const ready = getVisualLexiconSync();
    if (ready) {
      paintBrowser(ready);
    } else {
      if (subEl) subEl.textContent = '正在加载场景图解辨析库…';
      if (bodyEl) bodyEl.innerHTML = `<div class="vl-empty-state">正在加载场景图解与易混词辨析图鉴…</div>`;
      ensureVisualLexiconLoaded().then(paintBrowser);
    }

    modal.classList.add('open');
    if (typeof pauseDrillTimerForModal === 'function') pauseDrillTimerForModal();
    return true;
  }

  function closeVisualLexiconModal(restoreFocus) {
    if (vlState.browserInputTimer) {
      clearTimeout(vlState.browserInputTimer);
      vlState.browserInputTimer = null;
    }
    const modal = typeof document !== 'undefined' ? document.getElementById('visual-lex-modal') : null;
    const wasOpen = vlState.modalOpen || Boolean(modal && modal.classList && modal.classList.contains('open'));
    vlState.modalOpen = false;
    vlState.modalMode = 'single';
    vlState.browser.activeGroupId = '';
    vlState.browser.activeWord = '';
    vlSetModalBrowserMode(modal, false);
    if (modal && modal.classList) modal.classList.remove('open');
    const bodyEl = typeof document !== 'undefined' ? document.getElementById('vl-modal-body') : null;
    if (bodyEl) bodyEl.innerHTML = '';

    const prev = vlState.modalPrevFocus;
    vlState.modalPrevFocus = null;
    if (wasOpen && restoreFocus !== false && typeof resumeDrillTimerFromModal === 'function') {
      resumeDrillTimerFromModal();
    }
    if (wasOpen && restoreFocus !== false && prev && prev.isConnected && typeof prev.focus === 'function') {
      setTimeout(() => {
        if (typeof focusIfKbdMode === 'function') focusIfKbdMode(prev);
        else { try { prev.focus({ preventScroll: true }); } catch (_) {} }
      }, 10);
    }
    return wasOpen;
  }

  function restoreVisualLexiconReturnCtx() {
    const g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
    const ctx = g && g.__VL_RETURN_CTX__ && typeof g.__VL_RETURN_CTX__ === 'object' ? g.__VL_RETURN_CTX__ : null;
    if (!ctx) return false;
    g.__VL_RETURN_CTX__ = null;

    const restoredLimit = Math.max(12, Number(ctx.pageLimit) || VL_BROWSER_PAGE_STEP);
    if (ctx.source === 'cmdp') {
      if (typeof openCommandPalette === 'function') {
        openCommandPalette(ctx.query || '', {
          scope: 'visuals',
          filter: ctx.filter || 'all',
          onlyMyVocab: Boolean(ctx.onlyMyVocab),
          activeGroupId: ctx.activeGroupId || '',
          activeWord: ctx.activeWord || '',
          pageLimit: restoredLimit
        });
        if (typeof cmdpState !== 'undefined' && cmdpState && cmdpState.visualPageLimit !== restoredLimit) {
          cmdpState.visualPageLimit = restoredLimit;
          if (typeof renderCommandPaletteResults === 'function') renderCommandPaletteResults();
        }
        return true;
      }
    }

    if (typeof closeCommandPalette === 'function') {
      closeCommandPalette(false);
    }
    return openVisualLexiconBrowser({
      query: ctx.query || '',
      filter: ctx.filter || 'all',
      onlyMyVocab: Boolean(ctx.onlyMyVocab),
      activeGroupId: ctx.activeGroupId || '',
      activeWord: ctx.activeWord || '',
      pageLimit: restoredLimit
    });
  }

  // =========================================================================
  // Unified Event Delegation (Click + Input + Keyboard + Single-Topmost Esc/⌘.)
  // =========================================================================
  (function bindVisualLexiconOnce() {
    if (typeof document === 'undefined' || document.__ieltsVisualLexBound) return;
    document.__ieltsVisualLexBound = true;

    const handleSelectWordEl = (targetEl, opts) => {
      const word = targetEl.getAttribute('data-vl-select-word') || '';
      const card = targetEl.closest ? targetEl.closest('.vl-card') : null;
      if (!word || !card) return false;
      return vlRefreshCardInPlace(card, card.getAttribute('data-vl-group-id'), word, opts);
    };

    const vlFocusGalleryBackTarget = (rootEl, prevGid, fallbackInputEl) => {
      if (rootEl && prevGid && typeof rootEl.querySelectorAll === 'function') {
        const cards = rootEl.querySelectorAll('[data-vl-browser-open-group]');
        for (let i = 0; i < cards.length; i++) {
          if (cards[i] && cards[i].getAttribute && cards[i].getAttribute('data-vl-browser-open-group') === prevGid) {
            if (typeof focusIfKbdMode === 'function') focusIfKbdMode(cards[i]);
            else vlFocusElSafe(cards[i]);
            return true;
          }
        }
      }
      if (fallbackInputEl) {
        if (typeof focusIfKbdMode === 'function') focusIfKbdMode(fallbackInputEl);
        else vlFocusElSafe(fallbackInputEl);
        return true;
      }
      return false;
    };

    const resolveBrowserHost = ctrlEl => {
      if (!ctrlEl || !ctrlEl.closest) return null;
      const direct = ctrlEl.closest('.vl-browser');
      if (direct) return direct;
      const cmdpHost = ctrlEl.closest('#cmdp-results');
      if (cmdpHost) return cmdpHost;
      const modalBody = ctrlEl.closest('#vl-modal-body');
      if (modalBody) return modalBody;
      return null;
    };

    const readBrowserStateFromEl = hostEl => {
      if (hostEl && hostEl.classList && hostEl.classList.contains('vl-browser')) {
        return {
          embedMode: hostEl.getAttribute('data-vl-state-embed') || 'modal',
          query: hostEl.getAttribute('data-vl-state-query') || '',
          filter: hostEl.getAttribute('data-vl-state-filter') || 'all',
          onlyMyVocab: hostEl.getAttribute('data-vl-state-myvocab') === '1',
          activeGroupId: hostEl.getAttribute('data-vl-state-active-group') || '',
          activeWord: hostEl.getAttribute('data-vl-state-active-word') || '',
          pageLimit: Math.max(12, Number(hostEl.getAttribute('data-vl-state-page-limit')) || VL_BROWSER_PAGE_STEP)
        };
      }
      if (hostEl && hostEl.id === 'cmdp-results' && typeof cmdpState !== 'undefined' && cmdpState) {
        return {
          embedMode: 'cmdp',
          query: String(cmdpState.query || '').trim(),
          filter: String(cmdpState.visualFilter || 'all'),
          onlyMyVocab: Boolean(cmdpState.visualOnlyMyVocab),
          activeGroupId: String(cmdpState.visualActiveGroupId || ''),
          activeWord: String(cmdpState.visualActiveWord || ''),
          pageLimit: Math.max(12, Number(cmdpState.visualPageLimit) || VL_BROWSER_PAGE_STEP)
        };
      }
      return {
        embedMode: 'modal',
        query: String(vlState.browser.query || ''),
        filter: String(vlState.browser.filter || 'all'),
        onlyMyVocab: Boolean(vlState.browser.onlyMyVocab),
        activeGroupId: String(vlState.browser.activeGroupId || ''),
        activeWord: String(vlState.browser.activeWord || ''),
        pageLimit: Math.max(12, Number(vlState.browser.pageLimit) || VL_BROWSER_PAGE_STEP)
      };
    };

    document.addEventListener('click', e => {
      if (!e || !e.target) return;
      const rawT = e.target.nodeType === 3 ? e.target.parentElement : e.target;
      if (!rawT) return;

      // 0. Declarative gallery browser trigger [data-open-visual-browser]
      const openBrowserBtn = rawT.closest ? rawT.closest('[data-open-visual-browser]') : null;
      if (openBrowserBtn) {
        e.preventDefault();
        e.stopPropagation();
        openVisualLexiconBrowser({
          filter: openBrowserBtn.getAttribute('data-vl-filter') || 'all',
          onlyMyVocab: openBrowserBtn.getAttribute('data-vl-myvocab') === '1',
          query: openBrowserBtn.getAttribute('data-vl-query') || ''
        });
        return;
      }

      // 1. Open visual lexicon modal from Trainer / Vocab / Warmup `🎨 辨析` pill
      const openBtn = rawT.closest ? rawT.closest('[data-open-visual-lex]') : null;
      if (openBtn) {
        e.preventDefault();
        e.stopPropagation();
        const w = openBtn.getAttribute('data-open-visual-lex') || '';
        const allowFamAttr = openBtn.getAttribute('data-vl-allow-family');
        if (w) {
          openVisualLexiconModal(w, allowFamAttr === '1' ? { allowFamilyFallback: true } : undefined);
        }
        return;
      }

      // 1b. Interactive Gallery controls (shared by #visual-lex-modal AND embedded #cmdp-modal tab)
      const clearBtn = rawT.closest ? rawT.closest('[data-vl-browser-clear]') : null;
      if (clearBtn) {
        e.preventDefault();
        e.stopPropagation();
        const inp = document.getElementById('vl-browser-search-input');
        if (inp) inp.value = '';
        clearBtn.hidden = true;
        const modalBody = document.getElementById('vl-modal-body');
        const mount = modalBody && modalBody.querySelector ? modalBody.querySelector('.vl-browser') : null;
        if (mount) {
          const st = readBrowserStateFromEl(mount);
          st.query = '';
          st.activeGroupId = '';
          st.activeWord = '';
          st.pageLimit = VL_BROWSER_PAGE_STEP;
          vlSyncBrowserContainer(mount, st, { syncQueryToInput: true });
        }
        return;
      }

      const browserCtrl = rawT.closest
        ? rawT.closest('[data-vl-browser-filter], [data-vl-browser-myvocab], [data-vl-browser-open-group], [data-vl-browser-back], [data-vl-browser-more], [data-vl-browser-reset]')
        : null;
      if (browserCtrl && !(browserCtrl.classList && browserCtrl.classList.contains('vl-browser'))) {
        const browserEl = resolveBrowserHost(browserCtrl);
        if (browserEl) {
          e.preventDefault();
          e.stopPropagation();
          const st = readBrowserStateFromEl(browserEl);
          if (browserCtrl.hasAttribute('data-vl-browser-filter')) {
            st.filter = browserCtrl.getAttribute('data-vl-browser-filter') || 'all';
            st.activeGroupId = '';
            st.activeWord = '';
            st.pageLimit = VL_BROWSER_PAGE_STEP;
            vlSyncBrowserContainer(browserEl, st);
          } else if (browserCtrl.hasAttribute('data-vl-browser-myvocab')) {
            st.onlyMyVocab = !st.onlyMyVocab;
            st.activeGroupId = '';
            st.activeWord = '';
            st.pageLimit = VL_BROWSER_PAGE_STEP;
            vlSyncBrowserContainer(browserEl, st);
          } else if (browserCtrl.hasAttribute('data-vl-browser-open-group')) {
            st.activeGroupId = browserCtrl.getAttribute('data-vl-browser-open-group') || '';
            st.activeWord = browserCtrl.getAttribute('data-vl-browser-open-word') || '';
            vlSyncBrowserContainer(browserEl, st);
          } else if (browserCtrl.hasAttribute('data-vl-browser-back')) {
            st.activeGroupId = '';
            st.activeWord = '';
            vlSyncBrowserContainer(browserEl, st);
          } else if (browserCtrl.hasAttribute('data-vl-browser-more')) {
            st.pageLimit = (st.pageLimit || VL_BROWSER_PAGE_STEP) + VL_BROWSER_PAGE_STEP;
            vlSyncBrowserContainer(browserEl, st, { preserveScroll: true });
          } else if (browserCtrl.hasAttribute('data-vl-browser-reset')) {
            st.query = '';
            st.filter = 'all';
            st.onlyMyVocab = false;
            st.activeGroupId = '';
            st.activeWord = '';
            st.pageLimit = VL_BROWSER_PAGE_STEP;
            const modalBody = document.getElementById('vl-modal-body');
            const cBtn = modalBody && modalBody.querySelector ? modalBody.querySelector('[data-vl-browser-clear]') : null;
            if (cBtn) cBtn.hidden = true;
            vlSyncBrowserContainer(browserEl, st, { syncQueryToInput: true });
          }
          return;
        }
      }

      // 2. Close visual lexicon modal (backdrop or close button)
      const modalEl = document.getElementById('visual-lex-modal');
      if (modalEl && modalEl.classList.contains('open')) {
        if (rawT === modalEl || (rawT.closest && rawT.closest('#btn-close-visual-lex'))) {
          e.preventDefault();
          e.stopPropagation();
          closeVisualLexiconModal(true);
          return;
        }
      }

      // 3. Jump to Oxford offline dictionary for selected sibling
      const dictJumpBtn = rawT.closest ? rawT.closest('[data-vl-dict-jump]') : null;
      if (dictJumpBtn) {
        e.preventDefault();
        e.stopPropagation();
        const w = dictJumpBtn.getAttribute('data-vl-dict-jump') || '';
        if (!w) return;

        // Save 1-step Gallery -> Dict return context when launched from Gallery (#cmdp-modal visuals tab OR #visual-lex-modal.is-browser)
        const gWin = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
        const modalIsBrowser = Boolean(modalEl && modalEl.classList.contains('open') && vlState.modalMode === 'browser');
        const directBrowser = dictJumpBtn.closest ? dictJumpBtn.closest('.vl-browser') : null;
        const cmdpIsVisuals = Boolean(
          typeof cmdpState !== 'undefined' && cmdpState &&
          cmdpState.open && cmdpState.scope === 'visuals' &&
          ((dictJumpBtn.closest && dictJumpBtn.closest('#cmdp-results')) || (directBrowser && directBrowser.getAttribute('data-vl-state-embed') === 'cmdp'))
        );
        if (gWin && (directBrowser || modalIsBrowser || cmdpIsVisuals)) {
          const hostForCtx = directBrowser || resolveBrowserHost(dictJumpBtn);
          const st = hostForCtx ? readBrowserStateFromEl(hostForCtx) : {
            embedMode: cmdpIsVisuals ? 'cmdp' : 'modal',
            query: cmdpIsVisuals ? String((cmdpState && cmdpState.query) || '') : String(vlState.browser.query || ''),
            filter: cmdpIsVisuals ? String((cmdpState && cmdpState.visualFilter) || 'all') : String(vlState.browser.filter || 'all'),
            onlyMyVocab: cmdpIsVisuals ? Boolean(cmdpState && cmdpState.visualOnlyMyVocab) : Boolean(vlState.browser.onlyMyVocab),
            activeGroupId: cmdpIsVisuals ? String((cmdpState && cmdpState.visualActiveGroupId) || '') : String(vlState.browser.activeGroupId || ''),
            activeWord: cmdpIsVisuals ? String((cmdpState && cmdpState.visualActiveWord) || '') : String(vlState.browser.activeWord || ''),
            pageLimit: cmdpIsVisuals ? Math.max(12, Number(cmdpState && cmdpState.visualPageLimit) || VL_BROWSER_PAGE_STEP) : Math.max(12, Number(vlState.browser.pageLimit) || VL_BROWSER_PAGE_STEP)
          };
          const cardForCtx = dictJumpBtn.closest ? dictJumpBtn.closest('.vl-card') : null;
          const activeGid = String(st.activeGroupId || (cardForCtx && cardForCtx.getAttribute('data-vl-group-id')) || '');
          const lex = getVisualLexiconSync();
          const grpForCtx = lex && lex.groups && activeGid ? lex.groups[activeGid] : null;
          gWin.__VL_RETURN_CTX__ = {
            source: (st.embedMode === 'cmdp' || cmdpIsVisuals) ? 'cmdp' : 'modal',
            query: String(st.query || ''),
            filter: String(st.filter || 'all'),
            onlyMyVocab: Boolean(st.onlyMyVocab),
            activeGroupId: activeGid,
            activeWord: String(st.activeWord || w || ''),
            pageLimit: Math.max(12, Number(st.pageLimit) || VL_BROWSER_PAGE_STEP),
            groupTitle: String((grpForCtx && grpForCtx.title) || ''),
            jumpedWord: String(w)
          };
        }

        if (modalEl && modalEl.classList.contains('open')) {
          closeVisualLexiconModal(false);
        }
        if (typeof openDictLookup === 'function') openDictLookup(w);
        return;
      }

      // 4. Switch tab among matched groups OR jump to related group in-place
      const switchBtn = rawT.closest ? rawT.closest('[data-vl-switch-group], [data-vl-jump-group]') : null;
      if (switchBtn) {
        e.preventDefault();
        e.stopPropagation();
        const gid = switchBtn.getAttribute('data-vl-switch-group') || switchBtn.getAttribute('data-vl-jump-group') || '';
        const card = switchBtn.closest ? switchBtn.closest('.vl-card') : null;
        if (gid && card) {
          const lex = getVisualLexiconSync();
          const grp = lex && lex.groups ? lex.groups[gid] : null;
          const dictW = card.getAttribute('data-vl-dict-word') || '';
          const nextW = (grp && dictW && Array.isArray(grp.items) && grp.items.some(it => String(it.w || '').toLowerCase() === dictW.toLowerCase()))
            ? dictW
            : (grp && grp.items && grp.items[0] ? grp.items[0].w : '');
          vlRefreshCardInPlace(card, gid, nextW);
        }
        return;
      }

      // 5. Select sibling inside SVG or sibling pill bar
      const selEl = rawT.closest ? rawT.closest('[data-vl-select-word]') : null;
      if (selEl) {
        e.preventDefault();
        e.stopPropagation();
        handleSelectWordEl(selEl);
        return;
      }

      // 6. Speak button inside #visual-lex-modal (Dictionary modal handles its own [data-speak])
      if (modalEl && modalEl.classList.contains('open') && modalEl.contains(rawT)) {
        const speakBtn = rawT.closest ? rawT.closest('[data-speak]') : null;
        if (speakBtn) {
          e.stopPropagation();
          const w = speakBtn.getAttribute('data-speak') || '';
          if (w) {
            if (typeof speakWord === 'function') speakWord(w, { rate: 1.0 });
            else if (typeof speakEnglish === 'function') speakEnglish(w, 1.0);
          }
        }
      }
    });

    // Instant debounced search inside standalone gallery modal (#vl-browser-search-input)
    document.addEventListener('input', e => {
      if (!e || !e.target || e.target.id !== 'vl-browser-search-input') return;
      const val = String(e.target.value || '');
      const modalBody = document.getElementById('vl-modal-body');
      const clearBtn = modalBody && modalBody.querySelector ? modalBody.querySelector('[data-vl-browser-clear]') : null;
      if (clearBtn) clearBtn.hidden = !val.trim();
      if (vlState.browserInputTimer) clearTimeout(vlState.browserInputTimer);
      vlState.browserInputTimer = setTimeout(() => {
        vlState.browserInputTimer = null;
        if (!vlState.modalOpen || vlState.modalMode !== 'browser') return;
        const mb = document.getElementById('vl-modal-body');
        const mount = mb && mb.querySelector ? mb.querySelector('.vl-browser') : null;
        if (!mount) return;
        const st = readBrowserStateFromEl(mount);
        st.query = val.trim();
        st.activeGroupId = '';
        st.activeWord = '';
        st.pageLimit = VL_BROWSER_PAGE_STEP;
        vlSyncBrowserContainer(mount, st);
      }, 80);
    });

    // Capture-phase Escape / ⌘. single-topmost handler + Gallery Detail->Grid Esc stepping + SVG keyboard selection
    document.addEventListener('keydown', e => {
      if (!e) return;
      const isEsc = typeof isEscapeLikeKey === 'function'
        ? isEscapeLikeKey(e)
        : Boolean(e.key === 'Escape' || (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '.' || e.code === 'Period')));

      if (isEsc) {
        if (e.__folioEscHandled) return;
        const confirmEl = document.getElementById('folio-confirm-modal');
        if (confirmEl && confirmEl.classList && confirmEl.classList.contains('open')) return;

        // 1. Standalone #visual-lex-modal (step Detail -> Gallery Grid FIRST before closing!)
        const modalEl = document.getElementById('visual-lex-modal');
        if (modalEl && modalEl.classList && modalEl.classList.contains('open')) {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          e.__folioEscHandled = true;
          if (vlState.modalMode === 'browser' && vlState.browser.activeGroupId) {
            const modalBody = document.getElementById('vl-modal-body');
            const browserEl = (modalBody && modalBody.querySelector ? modalBody.querySelector('.vl-browser') : null) || modalBody;
            if (browserEl) {
              const prevGid = vlState.browser.activeGroupId;
              const st = readBrowserStateFromEl(browserEl);
              st.activeGroupId = '';
              st.activeWord = '';
              vlSyncBrowserContainer(browserEl, st);
              vlFocusGalleryBackTarget(modalBody, prevGid, document.getElementById('vl-browser-search-input'));
              return;
            }
          }
          closeVisualLexiconModal(true);
          return;
        }

        // 2. Embedded #cmdp-modal `visuals` tab Detail view (step Detail -> Gallery Grid FIRST before closing #cmdp-modal!)
        const cmdpEl = document.getElementById('cmdp-modal');
        if (
          cmdpEl && cmdpEl.classList && cmdpEl.classList.contains('open') &&
          typeof cmdpState !== 'undefined' && cmdpState &&
          cmdpState.open && cmdpState.scope === 'visuals' &&
          cmdpState.visualActiveGroupId
        ) {
          const resultsEl = document.getElementById('cmdp-results');
          const browserEl = (resultsEl && resultsEl.querySelector ? resultsEl.querySelector('.vl-browser') : null) || resultsEl;
          if (browserEl) {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            e.__folioEscHandled = true;
            const prevGid = cmdpState.visualActiveGroupId;
            const st = readBrowserStateFromEl(browserEl);
            st.activeGroupId = '';
            st.activeWord = '';
            vlSyncBrowserContainer(browserEl, st);
            vlFocusGalleryBackTarget(resultsEl, prevGid, document.getElementById('cmdp-input'));
            return;
          }
        }
      }

      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('data-vl-select-word')) {
        e.preventDefault();
        e.stopPropagation();
        handleSelectWordEl(e.target, {
          restoreFocus: true,
          preferPill: Boolean(e.target.classList && e.target.classList.contains('vl-sib-pill'))
        });
      }
    }, true);
  })();

  if (typeof window !== 'undefined') {
    window.ensureVisualLexiconLoaded = ensureVisualLexiconLoaded;
    window.lookupVisualGroupsForWord = lookupVisualGroupsForWord;
    window.hasVisualLexiconHit = hasVisualLexiconHit;
    window.getVisualLexiconStats = getVisualLexiconStats;
    window.searchVisualLexiconGroups = searchVisualLexiconGroups;
    window.renderVisualLexiconBrowserHtml = renderVisualLexiconBrowserHtml;
    window.openVisualLexiconBrowser = openVisualLexiconBrowser;
    window.renderVisualLexiconSvg = renderVisualLexiconSvg;
    window.renderVisualLexiconCardHtml = renderVisualLexiconCardHtml;
    window.renderVisualLexiconPillHtml = renderVisualLexiconPillHtml;
    window.openVisualLexiconModal = openVisualLexiconModal;
    window.closeVisualLexiconModal = closeVisualLexiconModal;
    window.resetVisualLexiconFailed = resetVisualLexiconFailed;
    window.restoreVisualLexiconReturnCtx = restoreVisualLexiconReturnCtx;
    window.__IELTS_VISUAL_LEXICON_API__ = {
      GLYPH_IDS: Object.keys(VL_GLYPH_BUILDERS),
      ACCENT_MAP: VL_ACCENT_MAP,
      getVisualLexiconSync,
      vlHydrateV2Payload,
      vlRenderInlineDiffHtml,
      vlBuildLookupCandidates,
      ensureVisualLexiconLoaded,
      resetVisualLexiconFailed,
      lookupVisualGroupsForWord,
      hasVisualLexiconHit,
      getVisualLexiconStats,
      searchVisualLexiconGroups,
      renderVisualLexiconBrowserHtml,
      openVisualLexiconBrowser,
      renderVisualLexiconSvg,
      renderVisualLexiconCardHtml,
      renderVisualLexiconPillHtml,
      openVisualLexiconModal,
      closeVisualLexiconModal,
      restoreVisualLexiconReturnCtx
    };
  }
