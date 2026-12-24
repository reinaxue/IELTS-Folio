#!/usr/bin/env node
/**
 * Self-contained Node.js core regression tests for IELTS Folio (zero npm deps).
 * Covers:
 *   1. </script > escape in exportStandaloneHtml
 *   2. compressPackForExport empty-f lossless roundtrip
 *   3. isoTimestampToLocalDate & same-day L3+ SRS anti-cheese & uiMemory deep-merge
 *   4. stripJsonCommentsAndTrailingCommas string-literal preservation
 *   5. 00-word-families.js grammar / homograph / uncountable -y / irregular verb accuracy
 *   6. 09-command-palette.js irregular inflection indexing & POS-keyed morph cache
 *   7. 03-utils-shell.js Writing single content-word synonym substitution in collocation frames
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const JS_DIR = path.join(ROOT, 'src', 'js');

function readJs(name) {
  return fs.readFileSync(path.join(JS_DIR, name), 'utf8');
}

function createSandbox() {
  const storageMap = new Map();
  const dummyEl = () => ({
    style: {},
    dataset: {},
    value: '',
    textContent: '',
    innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
    select() {},
    scrollIntoView() {}
  });

  const mockUtterances = [];
  const mockVoices = [
    { name: 'US Local', lang: 'en-US', voiceURI: 'uri-us-local', localService: true },
    { name: 'UK Remote', lang: 'en-GB', voiceURI: 'uri-uk-remote', localService: false },
    { name: 'IE Other', lang: 'en-IE', voiceURI: 'uri-ie-other', localService: true }
  ];
  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.rate = 1;
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    performance: { now: () => Date.now() },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    URLSearchParams,
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    SpeechSynthesisUtterance: MockUtterance,
    speechSynthesis: {
      getVoices: () => mockVoices,
      speak: u => { mockUtterances.push(u); },
      cancel: () => {}
    },
    __mockUtterances: mockUtterances,
    __mockVoices: mockVoices,
    location: { search: '', href: 'file:///test.html', hash: '' },
    history: { replaceState() {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    renderAll: () => {},
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: k => storageMap.delete(k)
    },
    navigator: { clipboard: { writeText: async () => {} } },
    window: null,
    document: {
      hidden: false,
      documentElement: {
        getAttribute: () => '',
        setAttribute: () => {},
        cloneNode: () => dummyEl()
      },
      body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
      getElementById: id => {
        if (id === 'ielts-data-store') {
          return {
            textContent: JSON.stringify({
              meta: { version: '3.0', profile: 'demo', notebookId: 'test-nb', lastUpdated: '2026-12-23' },
              modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
              notes: [],
              knowledge: [],
              packs: []
            })
          };
        }
        if (id === 'ielts-prompt-spec') {
          return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
        }
        return null;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      createElement: () => dummyEl()
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return vm.createContext(sandbox);
}

function loadCoreHarness() {
  const ctx = createSandbox();
  const combined = [
    readJs('00-constants.js'),
    readJs('00-word-families.js'),
    readJs('01-state-memory.js'),
    readJs('03-utils-shell.js'),
    readJs('09-command-palette.js'),
    readJs('09-importer-prompts-init.js')
  ].join('\n;\n');

  // Extract the helper function definitions cleanly inside an IIFE that returns the API
  const wrapper = `(function() {
    ${combined}
    globalThis.__API = {
      getTodayIso,
      isoTimestampToLocalDate,
      compressPackForExport,
      expandPack,
      mergeBakedAndLocalState,
      setSrsRating,
      getMergedData,
      localState,
      srsKey,
      getWordInflections,
      getWordMorphology,
      lookupWordFamily,
      getCmdpVocabIndex,
      cmdpState,
      checkWritingCollocationAnswer,
      stripJsonCommentsAndTrailingCommas,
      pickBestVoiceForAccent,
      setTtsAccent,
      speakText,
      getAudioExtFromMime,
      setPinnedVoiceURI: uri => { currentTtsVoiceURI = uri; },
      getMockUtterances: () => globalThis.__mockUtterances
    };
  })();`;

  vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-core.js' });
  return ctx.__API;
}

const api = loadCoreHarness();
const plain = v => JSON.parse(JSON.stringify(v));

console.log('Running IELTS Folio Node.js core regression tests...');

// 1. Export </script > escape check on source code & behavior
{
  const src01 = readJs('01-state-memory.js');
  assert.match(
    src01,
    /jsonStr\.replace\(\/<\\\/\(script\)\/gi,\s*'<\\\\\/\$1'\)/,
    '01-state-memory.js must escape </(script) with whitespace/tab variants'
  );
  const sample = JSON.stringify({ a: '</script >', b: '</SCRIPT\t>' });
  const escaped = sample.replace(/<\/(script)/gi, '<\\/$1');
  assert.ok(!/<\/script/i.test(escaped), 'Escaped string must not contain </script');
  assert.deepEqual(JSON.parse(escaped), { a: '</script >', b: '</SCRIPT\t>' });
  console.log('  [PASS] </script > & </SCRIPT\\t> export escape');
}

// 2. compressPackForExport empty-f lossless roundtrip
{
  const pack = {
    id: 'PK-W-01',
    module: 'writing',
    tier: 'T1',
    part: 'Part 1',
    title: 'Mixed f',
    items: [
      { w: 'crucial', m: 'adj. 关键的', k: 'word', t: 'T1', f: '高频', src: 'C1#1', tip: '' },
      { w: 'vital', m: 'adj. 至关重要的', k: 'word', t: 'T1', f: '高频', src: 'C1#2', tip: '' },
      { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1', f: '', src: 'C1#3', tip: '' }
    ]
  };
  const comp = api.compressPackForExport(pack);
  assert.equal(comp.defaultF, undefined, 'defaultF must not be emitted when some items have empty f');
  const exp = api.expandPack(comp);
  assert.deepEqual(plain(exp.items.map(it => it.f)), ['高频', '高频', '']);

  const uniformPack = {
    ...pack,
    items: [
      { w: 'a', m: 'm1', k: 'word', t: 'T1', f: '高频', src: '', tip: '' },
      { w: 'b', m: 'm2', k: 'word', t: 'T1', f: '高频', src: '', tip: '' }
    ]
  };
  const comp2 = api.compressPackForExport(uniformPack);
  assert.equal(comp2.defaultF, '高频');
  assert.deepEqual(plain(api.expandPack(comp2).items.map(it => it.f)), ['高频', '高频']);
  console.log('  [PASS] compressPackForExport empty-f lossless roundtrip');
}

// 3. isoTimestampToLocalDate, same-day L3+ anti-cheese & uiMemory deep-merge
{
  assert.equal(api.isoTimestampToLocalDate('2026-12-23'), '2026-12-23');
  const localNow = new Date(2026, 11, 23, 0, 30, 0); // 00:30 local time
  const expectedLocal = '2026-12-23';
  assert.equal(api.isoTimestampToLocalDate(localNow.toISOString()), expectedLocal);

  // Same-day L3+ anti-cheese
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  const k = api.srsKey('writing', 'mitigate');
  assert.equal(api.localState.srs[k].level, 3);
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  assert.equal(api.localState.srs[k].level, 3, 'Same-day L3 re-rating must NOT jump to L4');
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  assert.equal(api.localState.srs[k].level, 3, 'Repeated same-day L3 re-rating must stay at L3');

  // Simulate previous day update -> should advance to L4
  api.localState.srs[k].updated = '2020-01-01';
  api.localState.srs[k].updatedAt = '2020-01-01T12:00:00Z';
  api.setSrsRating('writing', 'mitigate', 'v. 缓解', 3, true, true);
  assert.equal(api.localState.srs[k].level, 4, 'Next-day L3 rating must advance to L4');

  // uiMemory deep-merge
  const merged = api.mergeBakedAndLocalState(
    {
      stateUpdatedAt: '2026-12-23T01:00:00Z',
      uiMemory: {
        trainerTimerMode: { listening: 'sprint', reading: 'off' },
        srsTodayTrack: {
          date: '2026-12-23',
          creditedNew: ['w:listening:a'],
          creditedReview: ['w:reading:b'],
          untracked: ['w:writing:c', 'w:speaking:d']
        }
      }
    },
    {
      stateUpdatedAt: '2026-12-23T02:00:00Z',
      dirty: true,
      uiMemory: {
        trainerTimerMode: { writing: 'sprint' },
        srsTodayTrack: {
          date: '2026-12-23',
          creditedNew: ['w:writing:e'],
          creditedReview: ['w:writing:c'],
          untracked: ['w:listening:f']
        }
      }
    }
  );
  assert.deepEqual(plain(merged.uiMemory.trainerTimerMode), {
    listening: 'sprint',
    reading: 'off',
    writing: 'sprint'
  });
  assert.deepEqual(plain(merged.uiMemory.srsTodayTrack.creditedNew).sort(), ['w:listening:a', 'w:writing:e']);
  assert.deepEqual(plain(merged.uiMemory.srsTodayTrack.creditedReview).sort(), ['w:reading:b', 'w:writing:c']);
  assert.deepEqual(plain(merged.uiMemory.srsTodayTrack.untracked).sort(), ['w:listening:f', 'w:speaking:d']);
  console.log('  [PASS] isoTimestampToLocalDate, same-day L3+ anti-cheese & uiMemory deep-merge');
}

// 4. stripJsonCommentsAndTrailingCommas preserves string literals
{
  const raw = `{
    // line comment
    "tip": "Use a, ] and b, } and // keep /* inside string */",
    "items": [1, 2, /* trailing block comment */ ],
  }`;
  const cleaned = api.stripJsonCommentsAndTrailingCommas(raw);
  const parsed = JSON.parse(cleaned);
  assert.equal(parsed.tip, 'Use a, ] and b, } and // keep /* inside string */');
  assert.deepEqual(parsed.items, [1, 2]);
  console.log('  [PASS] stripJsonCommentsAndTrailingCommas string-literal preservation');
}

// 5. 00-word-families.js grammar, uncountable -y, irregular verbs & homographs
{
  const noPluralWords = [
    'rapidly', 'significantly', 'necessary', 'temporary', 'likely', 'friendly',
    'daily', 'elderly', 'costly', 'lonely', 'empty'
  ];
  for (const w of noPluralWords) {
    const inf = api.getWordInflections(w, '', 'word');
    const pl = inf.find(x => x.tag === '复数');
    assert.equal(pl, undefined, `${w} must NOT generate a plural, got: ${JSON.stringify(pl)}`);
  }

  const uncountableY = [
    'obesity', 'poverty', 'electricity', 'biodiversity', 'sustainability',
    'productivity', 'literacy', 'privacy', 'accuracy', 'urgency', 'gravity',
    'honesty', 'longevity', 'stationery', 'scenery', 'machinery', 'crockery',
    'publicity', 'hospitality', 'scrutiny', 'archaeology', 'astronomy', 'meteorology',
    'sociology', 'availability', 'continuity', 'unity', 'ingenuity', 'sufficiency'
  ];
  for (const w of uncountableY) {
    const inf = api.getWordInflections(w, 'n. 抽象名词', 'word');
    const pl = inf.find(x => x.tag === '复数');
    assert.equal(pl, undefined, `Uncountable ${w} must NOT generate -ies plural, got: ${JSON.stringify(pl)}`);
  }

  // Real countable -y nouns still work
  assert.equal(api.getWordInflections('family', 'n. 家庭', 'word').find(x => x.tag === '复数')?.form, 'families');
  assert.equal(api.getWordInflections('priority', 'n. 优先事项', 'word').find(x => x.tag === '复数')?.form, 'priorities');

  // Irregular & doubling verbs
  const verbChecks = [
    ['sublet', 'sublet', 'subletting'],
    ['babysit', 'babysat', 'babysitting'],
    ['quiz', 'quizzed', 'quizzing'],
    ['befall', 'befell · befallen', 'befalling'],
    ['appal', 'appalled', 'appalling'],
    ['undercut', 'undercut', 'undercutting'],
    ['underwrite', 'underwrote · underwritten', 'underwriting'],
    ['redo', 'redid · redone', 'redoing'],
    ['remake', 'remade', 'remaking'],
    ['rethink', 'rethought', 'rethinking'],
    ['oversleep', 'overslept', 'oversleeping'],
    ['overshoot', 'overshot', 'overshooting'],
    ['misread', 'misread', 'misreading'],
    ['proofread', 'proofread', 'proofreading'],
    ['outbid', 'outbid', 'outbidding']
  ];
  for (const [v, expPast, expIng] of verbChecks) {
    const inf = api.getWordInflections(v, 'v. 动词', 'word');
    assert.equal(inf.find(x => x.tag === '过去/分词')?.form, expPast, `${v} past mismatch`);
    assert.equal(inf.find(x => x.tag === '现在分词')?.form, expIng, `${v} -ing mismatch`);
  }
  assert.equal(api.getWordInflections('quiz', 'v. 测验', 'word').find(x => x.tag === '三单')?.form, 'quizzes');
  assert.equal(api.getWordInflections('shy', 'adj. 害羞的', 'word').find(x => x.tag === '比较/最高')?.form, 'shyer · shyest');

  // Homograph cluster splits
  const unwindDerivs = api.lookupWordFamily('unwind').derivatives.map(d => d.w);
  assert.ok(!unwindDerivs.includes('windy'), `unwind must NOT include windy: ${unwindDerivs}`);
  assert.ok(unwindDerivs.includes('rewind'));
  const windDerivs = api.lookupWordFamily('wind').derivatives.map(d => d.w);
  assert.ok(windDerivs.includes('windy'));
  assert.ok(!windDerivs.includes('unwind'));

  const termDerivs = api.lookupWordFamily('term').derivatives.map(d => d.w);
  assert.ok(termDerivs.includes('terminology'));
  assert.ok(!termDerivs.includes('terminate') && !termDerivs.includes('terminal'));
  const terminateDerivs = api.lookupWordFamily('terminate').derivatives.map(d => d.w);
  assert.ok(terminateDerivs.includes('termination') && terminateDerivs.includes('terminal'));
  assert.ok(!terminateDerivs.includes('term'));
  console.log('  [PASS] 00-word-families.js grammar, uncountable -y, irregulars & homographs');
}

// 6. 09-command-palette.js irregular inflection indexing & POS-keyed morphByWord
{
  api.cmdpState.vocabCacheSig = '';
  api.cmdpState.vocabCache = [];
  const mockData = {
    packs: [
      {
        id: 'PK-W-01',
        module: 'writing',
        tier: 'T1',
        part: 'Part 1',
        items: [
          { w: 'write', m: 'v. 写', k: 'word' },
          { w: 'go', m: 'v. 去', k: 'word' },
          { w: 'cancel', m: 'v. 取消', k: 'word' },
          { w: 'easy', m: 'adj. 容易的', k: 'word' },
          { w: 'book', m: 'n. 书', k: 'word' }
        ]
      },
      {
        id: 'PK-L-01',
        module: 'listening',
        tier: 'T1',
        part: 'Part 1',
        items: [
          { w: 'book', m: 'v. 预订', k: 'word' }
        ]
      }
    ]
  };
  const idx = api.getCmdpVocabIndex(mockData);
  const byModWord = (mod, w) => idx.find(x => x.mod === mod && x.wLow === w);

  assert.ok(byModWord('writing', 'write').morphPairs.includes('wrote'), 'wrote must be indexed');
  assert.ok(byModWord('writing', 'write').morphPairs.includes('written'), 'written must be indexed');
  assert.ok(byModWord('writing', 'go').morphPairs.includes('went'), 'went must be indexed');
  assert.ok(byModWord('writing', 'go').morphPairs.includes('gone'), 'gone must be indexed');
  assert.ok(byModWord('writing', 'cancel').morphPairs.includes('cancelled'), 'cancelled must be indexed');
  assert.ok(byModWord('writing', 'cancel').morphPairs.includes('canceled'), 'canceled must be indexed');
  assert.ok(byModWord('writing', 'easy').morphPairs.includes('easier'), 'easier must be indexed');
  assert.ok(byModWord('writing', 'easy').morphPairs.includes('easiest'), 'easiest must be indexed');

  // POS collision check: book (n.) has no booked, book (v.) HAS booked
  const bookN = byModWord('writing', 'book');
  const bookV = byModWord('listening', 'book');
  assert.ok(!(bookN.morphPairs || []).includes('booked'), 'book (n.) must not get booked');
  assert.ok((bookV.morphPairs || []).includes('booked'), 'book (v.) must get booked');
  console.log('  [PASS] 09-command-palette.js inflection lookup & POS-keyed morph cache');
}

// 7. 03-utils-shell.js Writing single content-word synonym substitution in collocation frames
{
  const r1 = api.checkWritingCollocationAnswer(
    'play a pivotal role in',
    { w: 'play a crucial role in', m: '在…中发挥关键作用' },
    null,
    []
  );
  assert.equal(r1.status, 'synonym', `Expected synonym for pivotal/crucial, got ${r1.status}`);

  const r2 = api.checkWritingCollocationAnswer(
    'take steps to',
    { w: 'take measures to', m: '采取措施去' },
    null,
    []
  );
  assert.equal(r2.status, 'synonym', `Expected synonym for steps/measures, got ${r2.status}`);

  const r3 = api.checkWritingCollocationAnswer(
    'take action to',
    { w: 'take measures to', m: '采取措施去' },
    null,
    []
  );
  assert.equal(r3.status, 'synonym', `Expected synonym for action/measures, got ${r3.status}`);

  const r4 = api.checkWritingCollocationAnswer(
    'have an enormous impact on',
    { w: 'have a major impact on', m: '对…产生重大影响' },
    null,
    []
  );
  assert.equal(r4.status, 'synonym', `Expected synonym for enormous/major with a/an, got ${r4.status}`);

  const r5 = api.checkWritingCollocationAnswer(
    'take steps',
    { w: 'take measures to do sth', m: '采取措施去做某事' },
    null,
    []
  );
  assert.equal(r5.status, 'synonym', `Expected synonym for trailing-to omitted "take steps", got ${r5.status}`);

  const rNeg = api.checkWritingCollocationAnswer(
    'play a bad role in',
    { w: 'play a crucial role in', m: '在…中发挥关键作用' },
    null,
    []
  );
  assert.equal(rNeg.status, 'wrong', 'Unrelated word substitution must still be marked wrong');
  console.log('  [PASS] 03-utils-shell.js Writing multi-word frame synonym substitution');
}

// 8. 03-utils-shell.js TTS voice selection, speakSeq stale-error guard & MIME extension helper
{
  api.setTtsAccent('en-GB', false);
  api.setPinnedVoiceURI('');
  // Exact accent (en-GB remote) must beat wrong-accent local (en-US local)
  const vGb = api.pickBestVoiceForAccent('en-GB');
  assert.equal(vGb.voiceURI, 'uri-uk-remote', `Expected exact accent en-GB voice, got ${vGb?.voiceURI}`);

  // Explicitly pinned voice from "其他英语音色" (en-IE) must be respected
  api.setPinnedVoiceURI('uri-ie-other');
  const vPinned = api.pickBestVoiceForAccent('en-GB');
  assert.equal(vPinned.voiceURI, 'uri-ie-other', `Expected pinned en-IE voice to be respected, got ${vPinned?.voiceURI}`);
  api.setPinnedVoiceURI('');

  // speakSeq stale onerror('canceled') from word1 must NOT invoke word1 or word2 onEnd prematurely
  const utts = api.getMockUtterances();
  utts.length = 0;
  let end1 = 0;
  let end2 = 0;
  api.speakText('first', { onEnd: () => { end1++; } });
  api.speakText('second', { onEnd: () => { end2++; } });
  assert.equal(utts.length, 2);
  utts[0].onerror({ error: 'canceled' });
  assert.equal(end1, 0, 'Stale onerror from canceled word1 must NOT trigger onEnd');
  assert.equal(end2, 0, 'Stale onerror from word1 must NOT trigger word2 onEnd');
  utts[1].onend({});
  assert.equal(end2, 1, 'Active word2 onend must fire once');

  // Dynamic MIME extension helper
  assert.equal(api.getAudioExtFromMime('audio/mp4;codecs=mp4a.40.2'), 'mp4');
  assert.equal(api.getAudioExtFromMime('audio/aac'), 'mp4');
  assert.equal(api.getAudioExtFromMime('audio/webm;codecs=opus'), 'webm');
  assert.equal(api.getAudioExtFromMime(''), 'webm');
  console.log('  [PASS] 03-utils-shell.js TTS voice priority, speakSeq race guard & audio MIME ext');
}

// =========================================================================
// V10 Regression Suites (Groups 9–12)
// =========================================================================
function loadV10Harness(opts = {}) {
  const storageMap = new Map(opts.initialStorage || []);
  let setItemCount = 0;
  let nextTimerId = 1;
  const timers = new Map();

  const dummyEl = () => ({
    style: {},
    dataset: {},
    value: '',
    textContent: '',
    innerHTML: '',
    outerHTML: '<html></html>',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    removeAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    click() {},
    focus() {},
    select() {},
    scrollIntoView() {}
  });

  const basePayload = opts.baseData || {
    meta: {
      version: '3.0',
      profile: 'demo',
      notebookId: 'v10-test-nb',
      lastUpdated: '2026-12-23',
      stateUpdatedAt: '2026-12-23T10:00:00Z',
      srs: {}
    },
    modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
    notes: [],
    knowledge: [],
    packs: [
      {
        id: 'PK-L-T1-01',
        module: 'listening',
        tier: 'T1',
        part: 'Part 1',
        title: 'L T1 P1',
        items: [
          { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1', f: '高频' },
          { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1', f: '高频' },
          { w: 'environment', m: 'n. 环境', k: 'word', t: 'T1', f: '高频' }
        ]
      },
      {
        id: 'PK-W-T1-01',
        module: 'writing',
        tier: 'T1',
        part: 'Part 1',
        title: 'W T1 P1',
        items: [
          { w: 'mitigate', m: 'v. 缓解', k: 'word', t: 'T1', f: '高频' }
        ]
      }
    ]
  };

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: id => { timers.delete(id); },
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    performance: { now: () => Date.now() },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    URLSearchParams,
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    location: { search: '', href: 'file:///test.html', hash: '' },
    history: { replaceState() {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    renderAll: () => {},
    showToast: () => {},
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => { setItemCount++; storageMap.set(k, String(v)); },
      removeItem: k => storageMap.delete(k)
    },
    navigator: { clipboard: { writeText: async () => {} } },
    window: null,
    document: {
      hidden: false,
      documentElement: {
        getAttribute: () => '',
        setAttribute: () => {},
        cloneNode: () => dummyEl()
      },
      body: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
      getElementById: id => {
        if (id === 'ielts-data-store') return { textContent: JSON.stringify(basePayload) };
        if (id === 'ielts-prompt-spec') return { textContent: JSON.stringify({ version: '3.0', base: {}, templates: [] }) };
        return null;
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      createElement: () => dummyEl()
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const files = opts.files || [
    '00-constants.js',
    '00-word-families.js',
    '01-state-memory.js',
    '02-pacing-engine.js',
    '03-utils-shell.js',
    '06-packs.js'
  ];
  const combined = files.map(f => (opts.overrides && opts.overrides[f]) ? opts.overrides[f] : readJs(f)).join('\n;\n');

  const wrapper = `(function() {
    ${combined}
    globalThis.__V10 = {
      STORAGE_KEY: typeof STORAGE_KEY !== 'undefined' ? STORAGE_KEY : null,
      getTodayIso: typeof getTodayIso === 'function' ? getTodayIso : null,
      srsKey: typeof srsKey === 'function' ? srsKey : null,
      baseData: typeof baseData !== 'undefined' ? baseData : null,
      getLocalState: () => (typeof localState !== 'undefined' ? localState : null),
      getMergedData: typeof getMergedData === 'function' ? getMergedData : null,
      setSrsRating: typeof setSrsRating === 'function' ? setSrsRating : null,
      recordTodayActivity: typeof recordTodayActivity === 'function' ? recordTodayActivity : null,
      saveLocalState: typeof saveLocalState === 'function' ? saveLocalState : null,
      exportCurrentHtml: typeof exportCurrentHtml === 'function' ? exportCurrentHtml : null,
      setActiveDraft: typeof setActiveDraft === 'function' ? setActiveDraft : null,
      getActiveDraft: typeof getActiveDraft === 'function' ? getActiveDraft : null,
      flushActiveDrafts: typeof flushActiveDrafts === 'function' ? flushActiveDrafts : null,
      getStateRev: () => (typeof _stateRev !== 'undefined' ? _stateRev : -1),
      getPacksRev: () => (typeof _packsRev !== 'undefined' ? _packsRev : -1),
      getCompactedSrsCache: () => (typeof _compactedSrsCache !== 'undefined' ? _compactedSrsCache : null),
      computeAdaptivePacingSnapshot: typeof computeAdaptivePacingSnapshot === 'function' ? computeAdaptivePacingSnapshot : null,
      saveStudyPlan: typeof saveStudyPlan === 'function' ? saveStudyPlan : null,
      persistPartLastStudied: typeof persistPartLastStudied === 'function' ? persistPartLastStudied : null,
      packUiState: typeof packUiState !== 'undefined' ? packUiState : null,
      UK_US_EQUIV: typeof UK_US_EQUIV !== 'undefined' ? UK_US_EQUIV : null,
      VOCAB_IRREG_PL: typeof VOCAB_IRREG_PL !== 'undefined' ? VOCAB_IRREG_PL : null,
      getWfUkUsMap: typeof getWfUkUsMap === 'function' ? getWfUkUsMap : null,
      getWordFamilyIndex: typeof getWordFamilyIndex === 'function' ? getWordFamilyIndex : null,
      getWordInflections: typeof getWordInflections === 'function' ? getWordInflections : null,
      WORD_FAMILY_CLUSTERS: typeof WORD_FAMILY_CLUSTERS !== 'undefined' ? WORD_FAMILY_CLUSTERS : null
    };
  })();`;
  vm.runInContext(wrapper, ctx, { filename: 'ielts-folio-v10.js' });
  return {
    api: ctx.__V10,
    storageMap,
    getSetItemCount: () => setItemCount,
    resetSetItemCount: () => { setItemCount = 0; },
    timers,
    flushTimers: () => {
      const entries = Array.from(timers.entries());
      timers.clear();
      for (const [, t] of entries) t.fn();
    }
  };
}

// 9. V10 (a): getMergedData() cache invalidation on mid-transaction writes + computeAdaptivePacingSnapshot() cache & planOpt bypass
{
  const h = loadV10Harness();
  const v = h.api;

  // Same-reference cache hit when untouched
  const m1 = v.getMergedData();
  const m2 = v.getMergedData();
  assert.strictEqual(m1, m2, 'getMergedData() must return cached reference when state is unchanged');

  // setSrsRating -> recordTodayActivity mid-transaction invalidation
  const revBeforeSrs = v.getStateRev();
  v.setSrsRating('listening', 'accommodation', 'n. 住宿', 3, true, true);
  assert.ok(v.getStateRev() > revBeforeSrs, 'setSrsRating must increment _stateRev');
  const mAfterSrs = v.getMergedData();
  assert.notStrictEqual(mAfterSrs, m1, 'getMergedData() must invalidate after setSrsRating');
  const kAcc = v.srsKey('listening', 'accommodation');
  assert.equal(mAfterSrs.srs[kAcc]?.level, 3, 'Merged SRS must include new rating');
  assert.equal(mAfterSrs.todayStats.done, 1, 'recordTodayActivity must update todayStats');
  const today = v.getTodayIso();
  assert.equal(mAfterSrs.dailyLog[today]?.done, 1, 'recordTodayActivity must update dailyLog');

  // saveStudyPlan mid-transaction invalidation (with pre-existing today startTargets)
  v.saveStudyPlan({
    examDate: '2027-06-01',
    vocabScope: 'T1+T2',
    dailyMinutesBudget: 120,
    studyDaysPerWeek: 6,
    sprintBufferDays: 7
  });
  const mAfterPlan1 = v.getMergedData();
  assert.notStrictEqual(mAfterPlan1, mAfterSrs, 'saveStudyPlan must invalidate getMergedData cache');
  assert.equal(mAfterPlan1.studyPlan.examDate, '2027-06-01');
  assert.equal(mAfterPlan1.studyPlan.dailyMinutesBudget, 120);

  // Update studyPlan again when today's startTargets already exists
  v.saveStudyPlan({
    examDate: '2027-07-15',
    vocabScope: 'T1',
    dailyMinutesBudget: 60,
    studyDaysPerWeek: 5,
    sprintBufferDays: 5
  });
  const mAfterPlan2 = v.getMergedData();
  assert.notStrictEqual(mAfterPlan2, mAfterPlan1);
  assert.equal(mAfterPlan2.studyPlan.examDate, '2027-07-15');
  assert.equal(mAfterPlan2.studyPlan.vocabScope, 'T1');
  assert.equal(mAfterPlan2.studyPlan.dailyMinutesBudget, 60);

  // persistPartLastStudied invalidates getMergedData cache
  v.packUiState.listening.tier = 'T2';
  v.packUiState.listening.partId = 'PK-L-T2-03';
  v.packUiState.listening.partPage = 2;
  v.persistPartLastStudied('listening');
  const mAfterPart = v.getMergedData();
  assert.notStrictEqual(mAfterPart, mAfterPlan2, 'persistPartLastStudied must invalidate getMergedData cache');
  assert.deepEqual(plain(mAfterPart.uiMemory.partLastStudied.listening), {
    tier: 'T2',
    partId: 'PK-L-T2-03',
    partPage: 2
  });

  // computeAdaptivePacingSnapshot() caching & planOpt bypass without polluting cache
  const snap1 = v.computeAdaptivePacingSnapshot(mAfterPart);
  const snap2 = v.computeAdaptivePacingSnapshot(mAfterPart);
  assert.strictEqual(snap1, snap2, 'computeAdaptivePacingSnapshot() must return cached ref when !planOpt and unchanged');
  assert.equal(snap1.plan.dailyMinutesBudget, 60);

  const previewSnap = v.computeAdaptivePacingSnapshot(mAfterPart, {
    ...mAfterPart.studyPlan,
    dailyMinutesBudget: 180,
    vocabScope: 'ALL'
  });
  assert.notStrictEqual(previewSnap, snap1, 'planOpt must bypass pacing snapshot cache');
  assert.equal(previewSnap.plan.dailyMinutesBudget, 180);
  assert.equal(previewSnap.plan.vocabScope, 'ALL');

  const snap3 = v.computeAdaptivePacingSnapshot(mAfterPart);
  assert.strictEqual(snap3, snap1, 'planOpt preview must NOT pollute cached default snapshot');

  // State mutation invalidates pacing snapshot cache
  v.setSrsRating('listening', 'questionnaire', 'n. 问卷', 2, true, true);
  const mNext = v.getMergedData();
  const snap4 = v.computeAdaptivePacingSnapshot(mNext);
  assert.notStrictEqual(snap4, snap1, 'Pacing snapshot cache must invalidate after SRS update');

  console.log('  [PASS] V10(a) getMergedData() mid-tx invalidation + computeAdaptivePacingSnapshot() cache & planOpt bypass');
}

// 10. V10 (b): Sparse localState.srs + loadPersistedLocalState() pruning + exportCurrentHtml() preservation + incremental _compactedSrsCache
{
  const bakedDay = Math.floor(Date.UTC(2020, 0, 5) / 86400000);
  const bakedSec = Math.floor(Date.parse('2020-01-01T10:00:00Z') / 1000);
  const bakedNewerSec = Math.floor(Date.parse('2026-12-23T12:00:00Z') / 1000);
  const localOlderSec = Math.floor(Date.parse('2026-12-20T12:00:00Z') / 1000);
  const localNewerSec = Math.floor(Date.parse('2026-12-24T01:00:00Z') / 1000);

  // Part 1: Sparse localState.srs preserves level/streak/wrong/recentTypos & exportCurrentHtml keeps localState.srs
  const hSparse = loadV10Harness({
    baseData: {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v10-sparse-nb',
        lastUpdated: '2020-01-01',
        stateUpdatedAt: '2020-01-01T10:00:00Z',
        srs: {
          'w:listening:accommodation': [3, bakedDay, 2, 1, ['accomodation'], null, bakedSec],
          'w:listening:questionnaire': [4, bakedDay, 5, 0, null, null, bakedSec],
          'w:listening:environment': [2, bakedDay, 1, 2, ['enviroment'], null, bakedSec]
        }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: [
        {
          id: 'PK-L-T1-01',
          module: 'listening',
          tier: 'T1',
          part: 'Part 1',
          title: 'L',
          items: [
            { w: 'accommodation', m: 'n. 住宿', k: 'word', t: 'T1', f: '高频' },
            { w: 'questionnaire', m: 'n. 问卷', k: 'word', t: 'T1', f: '高频' },
            { w: 'environment', m: 'n. 环境', k: 'word', t: 'T1', f: '高频' }
          ]
        }
      ]
    }
  });
  const vs = hSparse.api;
  assert.equal(vs.getLocalState().srs, null, 'Initial localState.srs must start null');
  vs.setSrsRating('listening', 'accommodation', '', 3, true, true);
  const sparseKeys = Object.keys(vs.getLocalState().srs || {});
  assert.deepEqual(sparseKeys, ['w:listening:accommodation'], 'localState.srs must remain sparse (1 key, not copying all baked SRS)');
  const recAcc = vs.getLocalState().srs['w:listening:accommodation'];
  assert.equal(recAcc.level, 4, 'Baked L3 from earlier day must advance to L4');
  assert.equal(recAcc.streak, 3, 'Baked streak=2 must increment to 3');
  assert.equal(recAcc.wrong, 1, 'Baked wrong=1 must be preserved');
  assert.deepEqual(plain(recAcc.recentTypos), ['accomodation'], 'Baked recentTypos must be preserved');

  // exportCurrentHtml() must NOT wipe localState.srs
  vs.exportCurrentHtml();
  assert.equal(vs.getLocalState().dirty, false, 'exportCurrentHtml must clear dirty flag');
  assert.ok(vs.getLocalState().srs && vs.getLocalState().srs['w:listening:accommodation'], 'exportCurrentHtml must NOT clear localState.srs');

  // Part 2: loadPersistedLocalState() startup safe pruning
  const storageKeyPrune = 'ielts_folio_state_v2_demo_v10-prune-nb';
  const persistedRaw = JSON.stringify({
    stateUpdatedAt: '2026-12-23T12:00:00Z',
    dirty: false,
    srs: {
      // A: identical to baked at same ts -> PRUNE
      'w:listening:same': [3, bakedDay, 2, 1, ['sam'], null, bakedNewerSec],
      // B: older than baked -> PRUNE
      'w:listening:older': [2, bakedDay, 1, 0, null, null, localOlderSec],
      // C: newer than baked -> KEEP
      'w:listening:newer': [4, bakedDay + 7, 3, 0, null, null, localNewerSec],
      // D: same ts as baked, but local has extra typo -> KEEP (lossless)
      'w:listening:extra-typo': [3, bakedDay, 2, 1, ['typo1', 'typo2'], null, bakedNewerSec],
      // E: not present in baked -> KEEP
      'w:listening:local-only': [2, bakedDay + 2, 1, 0, null, null, localOlderSec]
    }
  });
  const hPrune = loadV10Harness({
    initialStorage: [[storageKeyPrune, persistedRaw]],
    baseData: {
      meta: {
        version: '3.0',
        profile: 'demo',
        notebookId: 'v10-prune-nb',
        lastUpdated: '2026-12-23',
        stateUpdatedAt: '2026-12-23T12:00:00Z',
        srs: {
          'w:listening:same': [3, bakedDay, 2, 1, ['sam'], null, bakedNewerSec],
          'w:listening:older': [4, bakedDay + 4, 3, 1, null, null, bakedNewerSec],
          'w:listening:newer': [3, bakedDay, 2, 0, null, null, bakedNewerSec],
          'w:listening:extra-typo': [3, bakedDay, 2, 1, ['typo1'], null, bakedNewerSec]
        }
      },
      modules: { writing: {}, speaking: {}, listening: {}, reading: {} },
      notes: [],
      knowledge: [],
      packs: []
    }
  });
  const prunedKeys = Object.keys(hPrune.api.getLocalState().srs || {}).sort();
  assert.deepEqual(
    prunedKeys,
    ['w:listening:extra-typo', 'w:listening:local-only', 'w:listening:newer'],
    `Startup pruning must drop only safely baked keys, got: ${JSON.stringify(prunedKeys)}`
  );
  // Persisted localStorage should also have been rewritten without pruned keys
  const rewritten = JSON.parse(hPrune.storageMap.get(storageKeyPrune));
  assert.deepEqual(Object.keys(rewritten.srs).sort(), prunedKeys, 'Rewritten localStorage must reflect pruned keys');

  // Part 3: Incremental _compactedSrsCache reuses cached tuple refs for unchanged entries
  const locSrs = {};
  for (let i = 0; i < 20; i++) {
    locSrs[`w:listening:word${i}`] = {
      level: 2,
      due: '2026-12-26',
      streak: 1,
      wrong: 0,
      mod: 'listening',
      w: `word${i}`,
      updated: '2026-12-24',
      updatedAt: '2026-12-24T01:00:00Z'
    };
  }
  vs.getLocalState().srs = locSrs;
  vs.saveLocalState();
  const cache = vs.getCompactedSrsCache();
  assert.equal(cache.size, 20, '_compactedSrsCache must cache all 20 entries');
  const tuple0Before = cache.get('w:listening:word0').tuple;
  const tuple5Before = cache.get('w:listening:word5').tuple;

  // Mutate only word5
  locSrs['w:listening:word5'].level = 4;
  locSrs['w:listening:word5'].streak = 3;
  vs.saveLocalState();
  assert.strictEqual(cache.get('w:listening:word0').tuple, tuple0Before, 'Unchanged entry must reuse exact cached tuple ref');
  assert.notStrictEqual(cache.get('w:listening:word5').tuple, tuple5Before, 'Mutated entry must recompute tuple');
  assert.equal(cache.get('w:listening:word5').tuple[0], 4, 'Recomputed tuple must reflect new level');

  console.log('  [PASS] V10(b) Sparse SRS + startup safe pruning + non-destructive export + incremental _compactedSrsCache');
}

// 11. V10 (c): setActiveDraft() 500ms debounce (instant memory, delayed disk) + flushActiveDrafts() sync flush
{
  const h = loadV10Harness();
  const v = h.api;
  h.resetSetItemCount();

  v.setActiveDraft('W-001', 'first draft');
  assert.equal(v.getActiveDraft('W-001'), 'first draft', 'Memory read must reflect draft immediately');
  assert.equal(v.getMergedData().uiMemory.activeDrafts['W-001'].text, 'first draft', 'getMergedData must reflect draft immediately');
  assert.equal(h.getSetItemCount(), 0, 'setActiveDraft must NOT synchronously write localStorage');
  assert.equal(h.timers.size, 1, 'setActiveDraft must schedule 1 debounce timer');
  assert.equal(Array.from(h.timers.values())[0].ms, 500, 'Debounce timer must be 500ms');

  // Rapid second keystroke resets timer without disk write
  v.setActiveDraft('W-001', 'second draft');
  assert.equal(v.getActiveDraft('W-001'), 'second draft');
  assert.equal(h.getSetItemCount(), 0, 'Second keystroke within 500ms must still defer disk write');
  assert.equal(h.timers.size, 1, 'Previous debounce timer must be cleared');

  // Timer fires -> persists to localStorage
  h.flushTimers();
  assert.equal(h.getSetItemCount(), 1, 'Debounce timer firing must write localStorage once');
  const saved1 = JSON.parse(h.storageMap.get(v.STORAGE_KEY));
  assert.equal(saved1.uiMemory.activeDrafts['W-001'].text, 'second draft');

  // flushActiveDrafts() immediately flushes pending draft & cancels timer
  v.setActiveDraft('W-002', 'blur flush draft');
  assert.equal(h.getSetItemCount(), 1, 'New draft is pending before flush');
  assert.equal(h.timers.size, 1);
  v.flushActiveDrafts();
  assert.equal(h.timers.size, 0, 'flushActiveDrafts must cancel pending timer');
  assert.equal(h.getSetItemCount(), 2, 'flushActiveDrafts must write localStorage synchronously');
  const saved2 = JSON.parse(h.storageMap.get(v.STORAGE_KEY));
  assert.equal(saved2.uiMemory.activeDrafts['W-002'].text, 'blur flush draft');

  // Second flushActiveDrafts() with no pending changes is a no-op
  v.flushActiveDrafts();
  assert.equal(h.getSetItemCount(), 2, 'Idempotent flushActiveDrafts must not re-write localStorage');

  console.log('  [PASS] V10(c) setActiveDraft() 500ms debounce + flushActiveDrafts() sync flush');
}

// 12. V10 (d): WORD_FAMILY_CLUSTERS raw vs LCP+digit-POS lossless decode (1,197 groups / 4,391 items) + UK_US_EQUIV & VOCAB_IRREG_PL
{
  const rawWfJs = readJs('00-word-families.js');
  const hRaw = loadV10Harness({ files: ['00-constants.js', '00-word-families.js'] });
  const rawClusters = hRaw.api.WORD_FAMILY_CLUSTERS;
  assert.equal(rawClusters.length, 1197, `Expected 1197 word-family clusters, got ${rawClusters.length}`);
  const rawItemTotal = rawClusters.reduce((acc, line) => acc + line.split('|').length, 0);
  assert.equal(rawItemTotal, 4391, `Expected 4391 word-family items, got ${rawItemTotal}`);

  // Synthesize LCP+digit-POS encoded block matching scripts/build.py
  const posTable = ['n', 'adj', 'v', 'adv', 'prep', 'conj', 'num'];
  const posCode = Object.fromEntries(posTable.map((p, i) => [p, String(i)]));
  const b36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lcpLen = (a, b) => {
    const lim = Math.min(a.length, b.length);
    let i = 0;
    while (i < lim && a[i] === b[i]) i++;
    return i;
  };
  let prevFirst = '';
  const encLines = rawClusters.map(line => {
    let prevW = '';
    return line.split('|').map((part, idx) => {
      const seg = part.split(':');
      const w = seg[0].trim().toLowerCase();
      const pos = seg[1].trim();
      const cn = seg.slice(2).join(':').trim();
      const ref = idx === 0 ? prevFirst : prevW;
      const l = lcpLen(ref, w);
      if (idx === 0) prevFirst = w;
      prevW = w;
      return `${b36[l]}${w.slice(l)}${posCode[pos]}${cn}`;
    }).join('|');
  });
  const encodedWfJs = rawWfJs.replace(
    /(const\s+WORD_FAMILY_CLUSTERS\s*=\s*`)([\s\S]*?)(`\.trim\(\)\.split\('\\n'\);)/,
    (_, pre) => `${pre}${encLines.join('\n')}\`.split('\\n');`
  );
  assert.notEqual(encodedWfJs, rawWfJs, 'Failed to replace WORD_FAMILY_CLUSTERS with LCP encoded form');

  const hLcp = loadV10Harness({
    files: ['00-constants.js', '00-word-families.js'],
    overrides: { '00-word-families.js': encodedWfJs }
  });
  const rawIdx = hRaw.api.getWordFamilyIndex();
  const lcpIdx = hLcp.api.getWordFamilyIndex();
  assert.equal(lcpIdx.size, rawIdx.size, `LCP decoded map size ${lcpIdx.size} !== raw ${rawIdx.size}`);
  for (const [w, rawRec] of rawIdx.entries()) {
    const lcpRec = lcpIdx.get(w);
    assert.ok(lcpRec, `Missing word in LCP index: ${w}`);
    assert.equal(lcpRec.selfPos, rawRec.selfPos, `selfPos mismatch for ${w}`);
    assert.deepEqual(plain(lcpRec.clusters), plain(rawRec.clusters), `Cluster mismatch for ${w}`);
  }

  // Also verify built dist/demo/index.html LCP block directly if present
  const builtDemoPath = path.join(ROOT, 'dist', 'demo', 'index.html');
  if (fs.existsSync(builtDemoPath)) {
    const builtHtml = fs.readFileSync(builtDemoPath, 'utf8');
    const m = builtHtml.match(/const WORD_FAMILY_CLUSTERS=`([\s\S]*?)`\.split\('\\n'\);/);
    assert.ok(m, 'Built dist/demo/index.html must contain LCP-encoded WORD_FAMILY_CLUSTERS');
    const builtLines = m[1].split('\n');
    assert.equal(builtLines.length, 1197, 'Built WORD_FAMILY_CLUSTERS must have 1,197 clusters');
    assert.match(builtLines[0], /^[0-9A-Z]/, 'Built WORD_FAMILY_CLUSTERS must use LCP+digit POS format');
    const builtWfJs = rawWfJs.replace(
      /(const\s+WORD_FAMILY_CLUSTERS\s*=\s*`)([\s\S]*?)(`\.trim\(\)\.split\('\\n'\);)/,
      (_, pre) => `${pre}${m[1]}\`.split('\\n');`
    );
    const hBuilt = loadV10Harness({
      files: ['00-constants.js', '00-word-families.js'],
      overrides: { '00-word-families.js': builtWfJs }
    });
    const builtIdx = hBuilt.api.getWordFamilyIndex();
    assert.equal(builtIdx.size, rawIdx.size);
    for (const [w, rawRec] of rawIdx.entries()) {
      assert.deepEqual(plain(builtIdx.get(w)), plain(rawRec), `Built HTML LCP decode mismatch for ${w}`);
    }
  }

  // UK_US_EQUIV bidirectional expansion (122 keys) & getWfUkUsMap() union (238 keys)
  const ukUs = hRaw.api.UK_US_EQUIV;
  const ukUsKeys = Object.keys(ukUs);
  assert.equal(ukUsKeys.length, 122, `Expected 122 bidirectional UK_US_EQUIV keys, got ${ukUsKeys.length}`);
  for (const k of ukUsKeys) {
    assert.equal(ukUs[ukUs[k]], k, `UK_US_EQUIV symmetry broken for ${k} <-> ${ukUs[k]}`);
  }
  assert.equal(ukUs.colour, 'color');
  assert.equal(ukUs.color, 'colour');
  assert.equal(ukUs.analyse, 'analyze');
  assert.equal(ukUs.aluminium, 'aluminum');
  const wfUkUs = hRaw.api.getWfUkUsMap();
  assert.equal(wfUkUs.size, 238, `Expected 238 merged UK/US spelling keys, got ${wfUkUs.size}`);
  assert.ok(wfUkUs.get('paralyse')?.has('paralyze'));
  assert.ok(wfUkUs.get('colour')?.has('color'));

  // VOCAB_IRREG_PL (62 entries) + WF_NOUN_IRREG_PL + VOCAB_NOUN_SAME_PL seamless inflections
  const irregPl = hRaw.api.VOCAB_IRREG_PL;
  assert.equal(Object.keys(irregPl).length, 62, `Expected 62 VOCAB_IRREG_PL keys, got ${Object.keys(irregPl).length}`);
  assert.equal(irregPl.phenomenon, 'phenomena');
  assert.equal(irregPl.criterion, 'criteria');
  assert.equal(irregPl.child, 'children');
  assert.equal(hRaw.api.getWordInflections('phenomenon', 'n. 现象', 'word').find(x => x.tag === '复数')?.form, 'phenomena');
  assert.equal(hRaw.api.getWordInflections('memorandum', 'n. 备忘录', 'word').find(x => x.tag === '复数')?.form, 'memoranda / memorandums');
  assert.equal(hRaw.api.getWordInflections('species', 'n. 物种', 'word').find(x => x.tag === '复数')?.form, 'species (单复同形)');

  console.log('  [PASS] V10(d) WORD_FAMILY_CLUSTERS raw/LCP lossless decode (1,197/4,391) + UK_US_EQUIV & VOCAB_IRREG_PL');
}

console.log('ALL NODE.JS CORE REGRESSION TESTS PASSED.');
