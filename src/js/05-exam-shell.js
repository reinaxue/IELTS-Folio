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
        <strong style="font-size:13px;color:var(--ochre);">📌 本科考前锦囊（${total} 条置顶 · 随时可点右侧收起）</strong>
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

  function buildSpeakingGradingPrompt(card, prepText, usedPhrasesArr) {
    const lines = [
      '你是一位资深 IELTS Speaking 考官，请结合我上传的口语录音（或我的作答记录）按照雅思口语官方四维评分标准（FC 流利度与连贯性 / LR 词汇多样性 / GRA 语法多样性与准确性 / PR 发音）进行精准打分与提分诊断。',
      '',
      `【口语题号】：${card.id} (${card.part || 'Speaking'})`,
      `【题目】：${card.prompt || card.title}`
    ];
    if (card.cuePoints && card.cuePoints.length) {
      lines.push('【题卡要点】：' + card.cuePoints.map(stripRich).join(' ; '));
    }
    if (prepText && prepText.trim()) {
      lines.push('【我的 1 分钟备考提纲】：\n' + prepText.trim());
    }
    if (usedPhrasesArr && usedPhrasesArr.length) {
      lines.push('【本次尝试使用的目标词块】：' + usedPhrasesArr.join(', '));
    }
    lines.push(
      '',
      '请返回以下标准 JSON（方便我一键粘贴回 IELTS Folio 生成本题常驻参考提示卡）：',
      '```json',
      '{',
      '  "overall": 7.0,',
      '  "fc": 7.0,',
      '  "lr": 7.5,',
      '  "gra": 7.0,',
      '  "pr": 7.0,',
      '  "summary": "一句核心总评（当前水平与冲 7.5/8.0 最大瓶颈）",',
      '  "strengths": ["亮点 1", "亮点 2"],',
      '  "improvements": ["最关键提分动作 1（含地道替换例句）", "最关键提分动作 2"]',
      '}',
      '```'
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

    const titleLabel = isWritingFb ? '📌 写作第三方考官评语参考卡' : '📌 口语第三方考官评语参考卡';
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
      const sNotes = data.notes.filter(n => n.module === 'speaking').map(n => ({
        id: n.id,
        module: 'speaking',
        part: (n.speakingCard && n.speakingCard.part) || n.source || 'Speaking',
        title: n.title,
        prompt: n.prompt,
        cuePoints: (n.speakingCard && n.speakingCard.cuePoints) || [],
        versions: (n.speakingCard && n.speakingCard.versions) || n.writingVersions || [],
        idioms: (n.speakingCard && n.speakingCard.idioms) || [],
        pronunciationTips: (n.speakingCard && n.speakingCard.pronunciationTips) || []
      }));
      if (targetNoteId) {
        const found = sNotes.find(n => n.id === targetNoteId) || SPEAKING_STARTER_CARDS.find(c => c.id === targetNoteId);
        if (found) tasks = [found];
      }
      if (!tasks.length) {
        tasks = sNotes.length ? [...sNotes, ...SPEAKING_STARTER_CARDS] : [...SPEAKING_STARTER_CARDS];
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
      examState.timerTotal = 180;
      examState.timerSeconds = 180;
      // Init speaking trainer card phrases & load IndexedDB cached latest audio for topic
      const sp = trainerState.speaking;
      if (!(sp.sessionAwardedPhrases instanceof Set)) sp.sessionAwardedPhrases = new Set();
      if (!sp.activePhrases.length) drawSpeakingPhrases(data);
      sp.phase = 'prep';
      sp.timerPreset = 60;
      sp.timerLeft = 60;
      sp.autoChain = true;
      preloadSpeakingTopicAudio(tasks[0].id);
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
    const loader = typeof loadTopicAudio === 'function'
      ? loadTopicAudio
      : (typeof speakingAudioDb !== 'undefined' && speakingAudioDb ? speakingAudioDb.loadLatest : null);
    if (!loader) return;
    const mySeq = (sp._preloadSeq = (sp._preloadSeq || 0) + 1);
    loader(topicId).then(rec => {
      if (sp._preloadSeq !== mySeq) return;
      if (rec && rec.blob) {
        if (sp.recAudioUrl) {
          try { URL.revokeObjectURL(sp.recAudioUrl); } catch (e) {}
        }
        sp.recAudioUrl = URL.createObjectURL(rec.blob);
        sp.recAudioExt = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(rec.blob.type) : 'webm';
        sp.recAudioTopicId = topicId;
        const audioEl = document.getElementById('speak-rec-audio');
        if (audioEl) {
          audioEl.src = sp.recAudioUrl;
          const dlLink = audioEl.closest('.recorder-box')?.querySelector('a[download]');
          if (dlLink) {
            dlLink.href = sp.recAudioUrl;
            dlLink.setAttribute('download', `ielts-speaking-${topicId}.${sp.recAudioExt}`);
            dlLink.textContent = dlLink.textContent.replace(/\.(webm|mp4)/i, `.${sp.recAudioExt}`);
          }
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
        setSrsRating('listening', q.answer, getWordMeaning('listening', q.answer) || '听力考场考点词', isOk ? 3 : 1, false, isOk, isOk ? '' : userVal);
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
      items.push({ w, m: getWordMeaning('listening', w) || '听力错词回炉', tip: t.got && t.got !== '(未填)' ? `曾误拼为：${t.got}` : '' });
    });
    if (!items.length) { showToast('本场全对，暂无错词需要重拼！'); return; }
    trainerState.listening.source = 'customErrors';
    trainerState.listening.customErrorItems = items;
    initListeningQueue(getMergedData());
    navigateTo('listening', 'train');
    showToast(`已载入本场 ${items.length} 个错词进入盲拼回炉！`);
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

    const taskSwitcherHtml = examState.tasks.length > 1 ? `
      <select class="filter-select" id="exam-task-switcher" style="padding:4px 9px;font-size:12px;">
        ${examState.tasks.map((t, i) => `<option value="${i}" ${i === examState.taskIdx ? 'selected' : ''}>${i + 1}/${examState.tasks.length} · ${escapeHtml(t.id)} · ${escapeHtml(String(t.title || '').slice(0, 26))}</option>`).join('')}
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
          <button type="button" class="btn btn-sm ${examPinnedDrawerOpen ? 'btn-accent-soft' : ''}" id="exam-btn-pinned-peek" style="display:${examPinnedCount > 0 ? 'inline-flex' : 'none'}" title="考前速览本科置顶锦囊（默认收起，不干扰考场）">📌 锦囊 (${examPinnedCount})</button>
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
              <div class="mini-label" style="margin-bottom:2px;">READING PASSAGE · ${escapeHtml(task.id)}（选中文本可高亮 / 添加批注）</div>
              <strong style="font-size:16px;color:var(--ink);">${escapeHtml(ra.paragraphTitle || task.title)}</strong>
            </div>
            ${ra.questionType ? `<span class="ra-qtype-badge">${escapeHtml(ra.questionType)}</span>` : ''}
          </div>
          <div class="exam-passage-body" id="exam-passage-body" data-note-id="${escapeHtml(task.id)}">${renderHighlightedPassageHtml(rawPassage, highlights)}</div>
          ${hlNotesHtml}
          ${isReview ? `
            <div style="padding-top:12px;border-top:1px solid var(--line);">
              <div class="mini-label">考官彩色句法解剖（已恢复 ①②③④ 联动与长难句补讲）</div>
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
              ${rTaskWasSkipped ? `<div style="font-size:12px;color:var(--ink-muted);">本篇未作答，未计入本次成绩与错题统计（下方仍可对照参考答案与左侧句法精析）。</div>` : ''}
              <span style="font-size:12px;color:var(--ink-muted);">左侧已展开完整彩色句法解剖、①②③④ 修饰指代联动及所有长难句补讲。</span>
            </div>
          ` : ''}
          <div class="mini-label">QUESTIONS · 右键点击或点选项右侧「✕」可划除干扰项</div>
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
                        ${!isReview ? `<button type="button" class="exam-strike-btn" data-strike-btn="${escapeHtml(sKey)}" title="${struck ? '恢复该选项' : '划除干扰项（触屏可用）'}" aria-label="${struck ? '恢复该选项' : '划除干扰项'}" style="margin-left:auto;flex-shrink:0;width:24px;height:24px;border-radius:6px;border:1px solid var(--line);background:${struck ? 'var(--clay-bg)' : 'transparent'};color:${struck ? 'var(--clay)' : 'var(--ink-faint)'};font-size:12px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;">${struck ? '↺' : '✕'}</button>` : ''}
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
                        ${!isReview ? `<button type="button" class="exam-strike-btn" data-strike-btn="${escapeHtml(sKey)}" title="${struck ? '恢复该选项' : '划除干扰项（触屏可用）'}" aria-label="${struck ? '恢复该选项' : '划除干扰项'}" style="margin-left:auto;flex-shrink:0;width:24px;height:24px;border-radius:6px;border:1px solid var(--line);background:${struck ? 'var(--clay-bg)' : 'transparent'};color:${struck ? 'var(--clay)' : 'var(--ink-faint)'};font-size:12px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;">${struck ? '↺' : '✕'}</button>` : ''}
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
                        ${!isReview ? `<button type="button" class="exam-strike-btn" data-strike-btn="${escapeHtml(sKey)}" title="${struck ? '恢复该选项' : '划除干扰项（触屏可用）'}" aria-label="${struck ? '恢复该选项' : '划除干扰项'}" style="margin-left:auto;flex-shrink:0;width:24px;height:24px;border-radius:6px;border:1px solid var(--line);background:${struck ? 'var(--clay-bg)' : 'transparent'};color:${struck ? 'var(--clay)' : 'var(--ink-faint)'};font-size:12px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;">${struck ? '↺' : '✕'}</button>` : ''}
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
      const prepVal = sp.prepNotes[card.id] || '';
      const usedCnt = sp.activePhrases.filter(p => sp.usedPhrases.has(p.w)).length;
      const refHintHtml = renderSpeakingRefHintCard(card.id, data, false);
      const timerPct = Math.max(0, Math.round((sp.timerLeft / Math.max(1, sp.timerPreset)) * 100));
      const overallSelf = calcIeltsOverall({
        listening: sp.selfRatings.fc, reading: sp.selfRatings.lr, writing: sp.selfRatings.gra, speaking: sp.selfRatings.pr
      }) || 7.0;

      bodyHtml = `
        <div class="trainer-shell">
          ${refHintHtml}
          <div class="speaking-trainer-grid">
            <div style="display:flex;flex-direction:column;gap:14px;">
              <div class="cue-card-box" style="background:var(--canvas);">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;">
                  <span class="mini-label" style="margin:0;">${escapeHtml(card.part || 'SPEAKING CUE CARD')} · ${escapeHtml(card.id)}</span>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${supportsTTS ? `<button type="button" class="btn btn-primary btn-sm" id="exam-sp-tts">🔊 考官读题</button>` : ''}
                    <button type="button" class="mode-pill ${sp.blindListen ? 'active' : ''}" id="exam-sp-blind">${sp.blindListen ? '盲听模式：题干已隐藏' : '盲听隐藏题干'}</button>
                  </div>
                </div>
                ${sp.blindListen ? `
                  <div style="padding:18px;text-align:center;color:var(--ink-muted);border:1px dashed var(--line-strong);border-radius:8px;">
                    🎧 盲听模式已开启，请点击「🔊 考官读题」直接听题作答
                  </div>
                ` : `
                  <div style="font-size:16.5px;font-weight:700;color:var(--ink);margin:4px 0 8px;">${escapeHtml(card.prompt || card.title)}</div>
                  ${(card.cuePoints && card.cuePoints.length) ? `
                    <ul class="cue-list">${card.cuePoints.map(pt => `<li>${formatRich(pt)}</li>`).join('')}</ul>
                  ` : ''}
                `}
              </div>

              <div class="cue-card-box" style="background:var(--paper);">
                <div class="mini-label">📝 Part 2 1 分钟备考草稿纸（2 分钟独白期间保持常驻，保存后附着于本题最近记录）</div>
                <textarea class="prep-scratchpad" id="exam-sp-prep" placeholder="速记关键词 / 3-4 个要点 bullets（如：When / Where / Sensory details / Feeling）...">${escapeHtml(prepVal)}</textarea>
              </div>

              <div class="cue-card-box" style="background:var(--paper);">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                  <strong style="font-size:13.5px;">🎯 目标词块打卡（<span id="exam-sp-used-cnt">${usedCnt}</span> / ${sp.activePhrases.length} · 点击绝不中断录音）</strong>
                  <button type="button" class="btn btn-sm" id="exam-sp-draw">换一批词块</button>
                </div>
                <div class="phrase-chip-grid" id="exam-sp-phrase-grid">
                  ${sp.activePhrases.map(ph => {
                    const used = sp.usedPhrases.has(ph.w);
                    const phKind = ph.k || (String(ph.w || '').includes(' ') ? 'phrase' : 'word');
                    const phMeaningHtml = typeof formatVocabMeaning === 'function'
                      ? formatVocabMeaning(ph.m, 'inline', { w: ph.w, word: ph.w, tip: ph.tip || '', k: phKind, kind: phKind, showCountability: true })
                      : escapeHtml(ph.m);
                    const phUsageHtml = typeof renderVocabUsageStrip === 'function'
                      ? renderVocabUsageStrip(ph.w, ph.m, ph.tip || '', phKind, true)
                      : '';
                    return `
                      <button type="button" class="phrase-chip ${used ? 'is-used' : ''}" data-sp-chip="${escapeHtml(ph.w)}" data-sp-m="${escapeHtml(ph.m)}">
                        <span class="phrase-chip-en">${used ? '✓ ' : '○ '}${escapeHtml(ph.w)}</span>
                        <span class="phrase-chip-cn">${phMeaningHtml}</span>
                        ${phUsageHtml}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:14px;">
              <div class="timer-box">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span class="mini-label" style="margin:0;">考场连贯计时（带 Web Audio 提示音）</span>
                  <span class="pack-tier-tag t-T1" id="exam-sp-phase-badge">${sp.phase === 'prep' ? '准备阶段 1:00' : '独白阶段 2:00'}</span>
                </div>
                <div class="speed-group" style="width:100%;">
                  <button type="button" class="speed-btn ${sp.autoChain ? 'active' : ''}" data-sp-preset="chain" style="flex:1;">1:00→2:00 自动衔接</button>
                  <button type="button" class="speed-btn ${!sp.autoChain && sp.timerPreset === 120 ? 'active' : ''}" data-sp-preset="120" style="flex:1;">2:00 独白</button>
                  <button type="button" class="speed-btn ${!sp.autoChain && sp.timerPreset === 45 ? 'active' : ''}" data-sp-preset="45" style="flex:1;">0:45 精答</button>
                </div>
                <div class="timer-display ${sp.timerLeft <= 15 && sp.timerLeft > 0 ? 'is-warn' : ''}" id="speak-timer-display">${formatTimer(sp.timerLeft)}</div>
                <div class="progress-track"><div class="progress-fill" id="speak-timer-fill" style="width:${timerPct}%"></div></div>
                <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary" id="btn-timer-toggle">${sp.timerRunning ? '暂停计时' : '开始计时'}</button>
                  <button type="button" class="btn" id="btn-timer-reset">重置</button>
                </div>
              </div>

              <div class="recorder-box">
                <div class="recorder-head">
                  <strong style="font-size:13.5px;">🎙️ 本题最新录音缓存（仅保留最新 1 份）</strong>
                  <span class="rec-privacy-tag">🔒 IndexedDB 本地</span>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${!sp.isRecording
                    ? `<button type="button" class="btn btn-primary btn-sm" id="exam-rec-start">🎙️ 开始录音（重录自动覆盖旧音频）</button>`
                    : `<button type="button" class="btn btn-sm" id="exam-rec-stop" style="border-color:var(--clay);background:var(--clay-bg);color:var(--clay);"><span class="rec-live-dot"></span>停止录音 (${formatTimer(sp.recSeconds)})</button>`}
                  ${sp.recAudioUrl ? `
                    <a class="btn btn-sm" href="${escapeHtml(sp.recAudioUrl)}" download="ielts-speaking-${escapeHtml(card.id)}.${escapeHtml(sp.recAudioExt || 'webm')}" style="text-decoration:none;">⬇ 导出 .${escapeHtml(sp.recAudioExt || 'webm')} 音频</a>
                    <button type="button" class="btn btn-sm" id="exam-rec-clear">删除录音</button>
                  ` : ''}
                </div>
                ${sp.recError ? `<div class="rec-fallback">${escapeHtml(sp.recError)}</div>` : ''}
                ${sp.recAudioUrl ? `<audio id="speak-rec-audio" controls src="${escapeHtml(sp.recAudioUrl)}"></audio>` : `<div style="font-size:12px;color:var(--ink-faint);">录完自动缓存本题最新音频，支持一键导出发给外部 AI/外教批改。</div>`}
                <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:6px;border-top:1px dashed var(--line);">
                  <button type="button" class="btn btn-sm" id="exam-sp-copy-prompt">📋 复制第三方口语批改 Prompt</button>
                  <button type="button" class="btn btn-accent-soft btn-sm" data-open-sf-modal="${escapeHtml(card.id)}">📥 导入/粘贴批改反馈</button>
                </div>
              </div>

              <div class="cue-card-box" style="background:var(--paper);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="font-size:13px;">📊 考后四维自评（Overall <span id="exam-sp-overall-val">${overallSelf.toFixed(1)}</span>）</strong>
                  <button type="button" class="btn btn-primary btn-sm" id="exam-sp-save-run">✓ 保存本次模考记录</button>
                </div>
                <div class="plan-4col">
                  ${[['fc', 'FC 流利'], ['lr', 'LR 词汇'], ['gra', 'GRA 语法'], ['pr', 'PR 发音']].map(([k, lb]) => `
                    <div>
                      <span class="mini-label">${lb}</span>
                      <select class="form-control" data-sp-rate="${k}" style="padding:4px 6px;font-size:12.5px;">
                        ${[5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0].map(v => `<option value="${v}" ${Number(sp.selfRatings[k]) === v ? 'selected' : ''}>${v.toFixed(1)}</option>`).join('')}
                      </select>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>

          ${(card.versions && card.versions.length) ? `
            <details class="review-drawer" ${examState.mode === 'review' ? 'open' : ''}>
              <summary class="review-summary">
                <span class="review-summary-left"><span class="review-chevron">▸</span><span>查看 Band 8.0+ 地道口语范答与发音提示</span></span>
                <span>展开 / 收起</span>
              </summary>
              <div class="review-drawer-body">
                <div class="speaking-box">
                  ${card.versions.map(v => `
                    <div class="ver-entry">
                      ${v.tag ? `<div class="ver-tag">${escapeHtml(v.tag)}</div>` : ''}
                      <div class="en-hero">${escapeHtml(v.text)}</div>
                      ${v.note ? `<div class="ver-note">${formatRich(v.note)}</div>` : ''}
                    </div>
                  `).join('')}
                </div>
              </div>
            </details>
          ` : ''}
        </div>
      `;

      bottomNavHtml = `
        <div class="exam-bottom-nav">
          <div class="exam-nav-pills">
            ${examState.tasks.map((t, i) => `
              <button type="button" class="exam-nav-num ${i === examState.taskIdx ? 'is-current' : ''}" data-sp-nav-tidx="${i}">${escapeHtml(t.id)}</button>
            `).join('')}
          </div>
          <div class="exam-nav-actions">
            <button type="button" class="btn btn-accent-soft btn-sm" data-exam-quick-tip="${escapeHtml(card.id)}">💡 记一条本题心得</button>
            <button type="button" class="btn btn-sm" id="exam-sp-copy-prompt-2">📋 复制批改 Prompt</button>
            <button type="button" class="btn btn-primary btn-sm" id="exam-sp-save-run-2">✓ 保存本次口语记录</button>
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
        if (examState.mode === 'review') stopExamTimer();
        else if (mod !== 'speaking') startExamCountdownTimer();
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

    const taskSw = document.getElementById('exam-task-switcher');
    if (taskSw) {
      taskSw.addEventListener('change', () => {
        const nextIdx = Number(taskSw.value) || 0;
        if (mod === 'writing') {
          switchWritingExamTask(nextIdx);
          return;
        }
        if (mod === 'speaking') cleanupSpeakingResources();
        examState.taskIdx = nextIdx;
        if (examState.visitedTaskIndices instanceof Set) examState.visitedTaskIndices.add(nextIdx);
        if (mod === 'speaking') preloadSpeakingTopicAudio(examState.tasks[examState.taskIdx].id);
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
      const ttsBtn = document.getElementById('exam-sp-tts');
      if (ttsBtn) ttsBtn.addEventListener('click', () => {
        const text = card.prompt || card.title;
        if (typeof speakText === 'function') speakText(text, { rate: 1.0, noteId: card.id });
        else speakEnglish(text, 1.0);
      });
      const blindBtn = document.getElementById('exam-sp-blind');
      if (blindBtn) blindBtn.addEventListener('click', () => { sp.blindListen = !sp.blindListen; renderExamShell(getMergedData()); });
      const prepEl = document.getElementById('exam-sp-prep');
      if (prepEl) prepEl.addEventListener('input', () => { sp.prepNotes[card.id] = prepEl.value; });

      // Zero-teardown phrase chip clicks (NEVER destroys active MediaRecorder; guards against double-counting SRS!)
      if (!(sp.sessionAwardedPhrases instanceof Set)) sp.sessionAwardedPhrases = new Set();
      root.querySelectorAll('[data-sp-chip]').forEach(btn => {
        btn.addEventListener('click', () => {
          const w = btn.dataset.spChip;
          const m = btn.dataset.spM || '';
          const enEl = btn.querySelector('.phrase-chip-en');
          if (sp.usedPhrases.has(w)) {
            sp.usedPhrases.delete(w);
            btn.classList.remove('is-used');
            if (enEl) enEl.textContent = '○ ' + w;
          } else {
            sp.usedPhrases.add(w);
            btn.classList.add('is-used');
            if (enEl) enEl.textContent = '✓ ' + w;
            const awardKey = String(w || '').trim().toLowerCase();
            if (awardKey && !sp.sessionAwardedPhrases.has(awardKey)) {
              sp.sessionAwardedPhrases.add(awardKey);
              setSrsRating('speaking', w, m, 3, true, true);
              const fresh = getMergedData();
              if (typeof renderSidebar === 'function') renderSidebar(fresh);
              if (typeof refreshModuleCheckpointStrip === 'function') refreshModuleCheckpointStrip('speaking', fresh);
            }
          }
          const cntEl = document.getElementById('exam-sp-used-cnt');
          if (cntEl) cntEl.textContent = String(sp.activePhrases.filter(p => sp.usedPhrases.has(p.w)).length);
        });
      });

      const drawBtn = document.getElementById('exam-sp-draw');
      if (drawBtn) drawBtn.addEventListener('click', () => {
        if (sp.isRecording) { showToast('正在录音中，请先停止录音再更换词块'); return; }
        drawSpeakingPhrases(getMergedData());
        renderExamShell(getMergedData());
      });

      root.querySelectorAll('[data-sp-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (sp.timerHandle) { clearInterval(sp.timerHandle); sp.timerHandle = null; }
          sp.timerRunning = false;
          if (btn.dataset.spPreset === 'chain') {
            sp.autoChain = true;
            sp.phase = 'prep';
            sp.timerPreset = 60;
            sp.timerLeft = 60;
          } else {
            sp.autoChain = false;
            sp.phase = 'speak';
            sp.timerPreset = Number(btn.dataset.spPreset) || 120;
            sp.timerLeft = sp.timerPreset;
          }
          renderExamShell(getMergedData());
        });
      });

      const toggleTimerBtn = document.getElementById('btn-timer-toggle');
      if (toggleTimerBtn) {
        toggleTimerBtn.addEventListener('click', () => {
          if (sp.timerRunning) {
            clearInterval(sp.timerHandle);
            sp.timerHandle = null;
            sp.timerRunning = false;
            toggleTimerBtn.textContent = '继续计时';
          } else {
            if (sp.timerLeft <= 0) sp.timerLeft = sp.timerPreset;
            sp.timerRunning = true;
            toggleTimerBtn.textContent = '暂停计时';
            sp.timerHandle = setInterval(() => {
              sp.timerLeft = Math.max(0, sp.timerLeft - 1);
              updateSpeakingTimerDom();
              if (sp.timerLeft <= 0) {
                if (sp.autoChain && sp.phase === 'prep') {
                  sp.phase = 'speak';
                  sp.timerPreset = 120;
                  sp.timerLeft = 120;
                  playExamChime('switch');
                  const pb = document.getElementById('exam-sp-phase-badge');
                  if (pb) pb.textContent = '独白阶段 2:00';
                  updateSpeakingTimerDom();
                  showToast('🔔 1 分钟准备结束！自动进入 2 分钟独白！');
                } else {
                  clearInterval(sp.timerHandle);
                  sp.timerHandle = null;
                  sp.timerRunning = false;
                  playExamChime('done');
                  const tb = document.getElementById('btn-timer-toggle');
                  if (tb) tb.textContent = '开始计时';
                  showToast('⏱️ 2 分钟口语独白计时结束！');
                }
              }
            }, 1000);
          }
        });
      }
      const resetTimerBtn = document.getElementById('btn-timer-reset');
      if (resetTimerBtn) {
        resetTimerBtn.addEventListener('click', () => {
          if (sp.timerHandle) { clearInterval(sp.timerHandle); sp.timerHandle = null; }
          sp.timerRunning = false;
          if (sp.autoChain) { sp.phase = 'prep'; sp.timerPreset = 60; sp.timerLeft = 60; }
          else { sp.timerLeft = sp.timerPreset; }
          updateSpeakingTimerDom();
          const pb = document.getElementById('exam-sp-phase-badge');
          if (pb) pb.textContent = sp.phase === 'prep' ? '准备阶段 1:00' : '独白阶段 2:00';
          const tb = document.getElementById('btn-timer-toggle');
          if (tb) tb.textContent = '开始计时';
        });
      }

      // Speaking Recorder with strict Per-Topic Latest-Only IndexedDB caching
      const recStart = document.getElementById('exam-rec-start');
      if (recStart) {
        recStart.addEventListener('click', async () => {
          sp.recError = '';
          const myRecSeq = (sp._recSessionSeq = (sp._recSessionSeq || 0) + 1);
          if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
            sp.isRecording = false;
            sp.recError = '当前浏览器暂不支持 MediaRecorder 麦克风录音。计时器、草稿纸与词块打卡仍可正常使用！';
            renderExamShell(getMergedData());
            return;
          }
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (sp._recSessionSeq !== myRecSeq || !examState.active || examState.module !== 'speaking') {
              try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
              return;
            }
            const mr = new MediaRecorder(stream);
            sp.mediaStream = stream;
            sp.mediaRecorder = mr;
            sp.recChunks = [];
            sp.recSeconds = 0;
            sp.isRecording = true;

            mr.ondataavailable = ev => { if (ev.data && ev.data.size > 0) sp.recChunks.push(ev.data); };
            mr.onstop = () => {
              if (sp.recTimerHandle) { clearInterval(sp.recTimerHandle); sp.recTimerHandle = null; }
              if (sp.mediaStream) { try { sp.mediaStream.getTracks().forEach(t => t.stop()); } catch (e) {} sp.mediaStream = null; }
              sp.isRecording = false;
              const isCurrentSession = sp._recSessionSeq === myRecSeq;
              if (sp.recChunks.length) {
                const blob = new Blob(sp.recChunks, { type: mr.mimeType || 'audio/webm' });
                // Strict latest-only overwrite in IndexedDB for this topic (20-topic LRU cap)
                if (typeof saveTopicAudio === 'function') saveTopicAudio(card.id, blob, sp.recSeconds);
                else if (typeof speakingAudioDb !== 'undefined' && speakingAudioDb) speakingAudioDb.saveLatest(card.id, blob, sp.recSeconds);
                if (isCurrentSession) {
                  if (sp.recAudioUrl) URL.revokeObjectURL(sp.recAudioUrl);
                  sp.recAudioUrl = URL.createObjectURL(blob);
                  sp.recAudioExt = typeof getAudioExtFromMime === 'function' ? getAudioExtFromMime(blob.type) : 'webm';
                  sp.recAudioTopicId = card.id;
                }
                if (sp.recSeconds >= 10) {
                  sp._recExamLoggedKey = `${card.id}|${sp.recAudioUrl || myRecSeq}`;
                  recordTodayActivity(true, 'speaking', Math.max(1, Math.round(sp.recSeconds / 60)), { examDone: true });
                } else {
                  recordTodayActivity(true, 'speaking', 1);
                }
              }
              if (isCurrentSession && examState.active && examState.module === 'speaking') renderExamShell(getMergedData());
            };
            mr.start();
            sp.recTimerHandle = setInterval(() => {
              sp.recSeconds += 1;
              const sb = document.getElementById('exam-rec-stop');
              if (sb) sb.innerHTML = `<span class="rec-live-dot"></span>停止录音 (${formatTimer(sp.recSeconds)})`;
            }, 1000);
            renderExamShell(getMergedData());
          } catch (err) {
            if (sp._recSessionSeq !== myRecSeq || !examState.active || examState.module !== 'speaking') return;
            sp.isRecording = false;
            sp.recError = '无法访问麦克风（未授权或当前环境不支持）。计时器、草稿纸与词块打卡仍可正常使用！';
            renderExamShell(getMergedData());
          }
        });
      }
      const recStop = document.getElementById('exam-rec-stop');
      if (recStop) recStop.addEventListener('click', () => {
        if (sp.mediaRecorder && sp.mediaRecorder.state !== 'inactive') { try { sp.mediaRecorder.stop(); } catch (e) {} }
      });
      const recClear = document.getElementById('exam-rec-clear');
      if (recClear) recClear.addEventListener('click', () => {
        if (sp.recAudioUrl) { URL.revokeObjectURL(sp.recAudioUrl); sp.recAudioUrl = null; }
        sp.recAudioTopicId = null;
        if (typeof deleteTopicAudio === 'function') deleteTopicAudio(card.id);
        else if (typeof speakingAudioDb !== 'undefined' && speakingAudioDb) speakingAudioDb.deleteLatest(card.id);
        renderExamShell(getMergedData());
      });

      const copySpPrompt = () => {
        const promptStr = buildSpeakingGradingPrompt(card, sp.prepNotes[card.id] || '', Array.from(sp.usedPhrases));
        copyTextToClipboard(promptStr, '已复制口语 4 维批改 Prompt！发给 AI（可附带导出的 .webm 音频）后再粘贴批改结果导入');
      };
      const csp1 = document.getElementById('exam-sp-copy-prompt');
      const csp2 = document.getElementById('exam-sp-copy-prompt-2');
      if (csp1) csp1.addEventListener('click', copySpPrompt);
      if (csp2) csp2.addEventListener('click', copySpPrompt);

      root.querySelectorAll('[data-open-sf-modal]').forEach(btn => {
        btn.addEventListener('click', () => openSpeakingFeedbackModal(btn.dataset.openSfModal, btn.dataset.sfMod || 'speaking'));
      });

      const updateSpeakingOverallDom = () => {
        const ov = calcIeltsOverall({
          listening: sp.selfRatings.fc, reading: sp.selfRatings.lr, writing: sp.selfRatings.gra, speaking: sp.selfRatings.pr
        }) || 7.0;
        const ovEl = document.getElementById('exam-sp-overall-val');
        if (ovEl) ovEl.textContent = ov.toFixed(1);
      };
      root.querySelectorAll('[data-sp-rate]').forEach(sel => {
        const onRateUpdate = () => {
          sp.selfRatings[sel.dataset.spRate] = Number(sel.value) || 7.0;
          updateSpeakingOverallDom();
        };
        sel.addEventListener('change', onRateUpdate);
        sel.addEventListener('input', onRateUpdate);
      });

      const saveSpeakingRun = () => {
        const overall = calcIeltsOverall({
          listening: sp.selfRatings.fc, reading: sp.selfRatings.lr, writing: sp.selfRatings.gra, speaking: sp.selfRatings.pr
        }) || 7.0;
        const attemptObj = {
          date: getTodayIso(),
          ts: getNowIso(),
          part: card.part || 'Speaking',
          prepNotes: sp.prepNotes[card.id] || '',
          usedPhrases: Array.from(sp.usedPhrases),
          durationSec: sp.recSeconds || Math.max(0, sp.timerPreset - sp.timerLeft),
          scores: { ...sp.selfRatings, overall }
        };
        if (typeof recordNoteAttempt === 'function') {
          recordNoteAttempt(card.id, attemptObj, { score: overall });
        } else {
          const prev = (getMergedData().noteMemory && getMergedData().noteMemory[card.id]) || {};
          updateNoteMemory(card.id, {
            reviewCount: (Number(prev.reviewCount) || 0) + 1,
            bestScore: Math.max(Number(prev.bestScore) || 0, overall),
            lastAttempt: attemptObj
          });
        }
        const curRecKey = sp.recAudioUrl ? `${card.id}|${sp.recAudioUrl}` : '';
        if (!curRecKey || sp._recExamLoggedKey !== curRecKey) {
          if (curRecKey) sp._recExamLoggedKey = curRecKey;
          recordTodayActivity(true, 'speaking', 3, { examDone: true });
        }
        const fresh = getMergedData();
        if (typeof renderSidebar === 'function') renderSidebar(fresh);
        if (typeof refreshModuleCheckpointStrip === 'function') refreshModuleCheckpointStrip('speaking');
        updateSpeakingOverallDom();
        showToast(`已保存本次口语记录（自评 Overall ${overall.toFixed(1)}），已更新至本题卡片与今日进度！`);
      };
      const sr1 = document.getElementById('exam-sp-save-run');
      const sr2 = document.getElementById('exam-sp-save-run-2');
      if (sr1) sr1.addEventListener('click', saveSpeakingRun);
      if (sr2) sr2.addEventListener('click', saveSpeakingRun);

      root.querySelectorAll('[data-sp-nav-tidx]').forEach(btn => {
        btn.addEventListener('click', () => {
          cleanupSpeakingResources();
          examState.taskIdx = Number(btn.dataset.spNavTidx) || 0;
          preloadSpeakingTopicAudio(examState.tasks[examState.taskIdx].id);
          renderExamShell(getMergedData());
        });
      });
    }
  }
