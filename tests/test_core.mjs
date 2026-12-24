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
      WORD_FAMILY_CLUSTERS: typeof WORD_FAMILY_CLUSTERS !== 'undefined' ? WORD_FAMILY_CLUSTERS : null,
      SPEAKING_STARTER_CARDS: typeof SPEAKING_STARTER_CARDS !== 'undefined' ? SPEAKING_STARTER_CARDS : null,
      detectSpeakingPart: typeof detectSpeakingPart === 'function' ? detectSpeakingPart : null,
      parseSpeakingQuestions: typeof parseSpeakingQuestions === 'function' ? parseSpeakingQuestions : null,
      getSpeakingTimerSpec: typeof getSpeakingTimerSpec === 'function' ? getSpeakingTimerSpec : null,
      getSpeakingAudioSlotKey: typeof getSpeakingAudioSlotKey === 'function' ? getSpeakingAudioSlotKey : null,
      encodePcm16ToWavBuffer: typeof encodePcm16ToWavBuffer === 'function' ? encodePcm16ToWavBuffer : null,
      analyzeSpeakingLocalCheck: typeof analyzeSpeakingLocalCheck === 'function' ? analyzeSpeakingLocalCheck : null,
      buildSpeakingGradingPrompt: typeof buildSpeakingGradingPrompt === 'function' ? buildSpeakingGradingPrompt : null,
      renderExaminerFeedbackCard: typeof renderExaminerFeedbackCard === 'function' ? renderExaminerFeedbackCard : null,
      parseExaminerFeedbackText: typeof parseExaminerFeedbackText === 'function' ? parseExaminerFeedbackText : null,
      mergeNoteMemoryMaps: typeof mergeNoteMemoryMaps === 'function' ? mergeNoteMemoryMaps : null,
      stripReadingTitleSpoiler: typeof stripReadingTitleSpoiler === 'function' ? stripReadingTitleSpoiler : null,
      alignShadowSpeech: typeof alignShadowSpeech === 'function' ? alignShadowSpeech : null,
      getSpeakingShadowOptions: typeof getSpeakingShadowOptions === 'function' ? getSpeakingShadowOptions : null,
      renderSpeakingShadowCardHtml: typeof renderSpeakingShadowCardHtml === 'function' ? renderSpeakingShadowCardHtml : null,
      getSpeakingTimerPresets: typeof getSpeakingTimerPresets === 'function' ? getSpeakingTimerPresets : null,
      getSpeakingTimerElapsedSec: typeof getSpeakingTimerElapsedSec === 'function' ? getSpeakingTimerElapsedSec : null,
      getSpeakingShadowMeta: typeof getSpeakingShadowMeta === 'function' ? getSpeakingShadowMeta : null,
      getSpeakingPaceView: typeof getSpeakingPaceView === 'function' ? getSpeakingPaceView : null,
      renderSpeakingTimerBoxHtml: typeof renderSpeakingTimerBoxHtml === 'function' ? renderSpeakingTimerBoxHtml : null,
      renderSpeakingRecorderBoxHtml: typeof renderSpeakingRecorderBoxHtml === 'function' ? renderSpeakingRecorderBoxHtml : null,
      applySpeakingCardDefaults: typeof applySpeakingCardDefaults === 'function' ? applySpeakingCardDefaults : null,
      trainerState: typeof trainerState !== 'undefined' ? trainerState : null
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

// 13. Speaking Studio V11: Part detection, multi-question splitting, Part-adaptive timers,
//     WAV 16kHz RIFF encoding, local pre-check rule engine, upgradedAnswer & noteMemory merge
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js',
      '09-importer-prompts-init.js'
    ]
  });
  const v = h.api;

  // 13a. 9 structured starter cards (3 full-mock sets × P1/P2/P3)
  assert.equal(v.SPEAKING_STARTER_CARDS.length, 9, 'Expected 9 built-in SPEAKING_STARTER_CARDS');
  const pCounts = { P1: 0, P2: 0, P3: 0 };
  v.SPEAKING_STARTER_CARDS.forEach(c => {
    const p = v.detectSpeakingPart(c);
    pCounts[p]++;
    assert.ok(Array.isArray(c.idioms) && c.idioms.length >= 3, `${c.id} missing idioms`);
    assert.ok(Array.isArray(c.versions) && c.versions.length >= 1, `${c.id} missing versions`);
    assert.ok(Array.isArray(c.pronunciationTips) && c.pronunciationTips.length >= 1, `${c.id} missing pronunciationTips`);
    if (p === 'P2') {
      assert.ok(c.cueCardTitle && c.cuePoints.length === 4, `${c.id} P2 must have cueCardTitle + 4 cuePoints`);
    } else {
      assert.ok(Array.isArray(c.questions) && c.questions.length === 3, `${c.id} ${p} must have 3 structured questions`);
    }
  });
  assert.deepEqual(pCounts, { P1: 3, P2: 3, P3: 3 }, 'Starter cards must be balanced 3 P1 / 3 P2 / 3 P3');

  // 13b. Multi-question splitting (explicit questions[] + legacy numbered prompt fallback)
  const legacyP1 = { id: 'S-LEG-1', part: 'Part 1 · Hobbies', prompt: '1) Do you read often? 2) What genres do you like? 3) Did you read as a child?' };
  assert.equal(v.detectSpeakingPart(legacyP1), 'P1');
  assert.deepEqual(Array.from(v.parseSpeakingQuestions(legacyP1)), [
    'Do you read often?',
    'What genres do you like?',
    'Did you read as a child?'
  ]);
  assert.equal(v.getSpeakingAudioSlotKey(legacyP1, 0), 'S-LEG-1#Q1');
  assert.equal(v.getSpeakingAudioSlotKey(legacyP1, 2), 'S-LEG-1#Q3');
  const p2Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');
  assert.equal(v.getSpeakingAudioSlotKey(p2Card, 0), 'S-STARTER-P2');

  // 13c. Part-adaptive timer defaults & explicit timeLimitSec override
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 1' }).presetSec, 30);
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 1', timeLimitSec: 40 }).presetSec, 40);
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 3' }).presetSec, 55);
  assert.equal(v.getSpeakingTimerSpec({ part: 'Part 3', timeLimitSec: 70 }).presetSec, 70);
  const p2Spec = v.getSpeakingTimerSpec({ part: 'Part 2', timeLimitSec: 150 });
  assert.equal(p2Spec.autoChain, true);
  assert.equal(p2Spec.presetSec, 60);
  assert.equal(p2Spec.speakSec, 150);

  // 13d. Pure-JS 16 kHz mono 16-bit PCM WAV header & sample encoding
  const samples = new Float32Array([-1.0, 0.0, 0.5, 1.0]);
  const wavBuf = v.encodePcm16ToWavBuffer(samples, 16000);
  assert.equal(wavBuf.byteLength, 44 + 8);
  const dv = new DataView(wavBuf);
  const ascii = (off, n) => String.fromCharCode(...new Uint8Array(wavBuf, off, n));
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(dv.getUint32(4, true), 44);
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(dv.getUint16(20, true), 1); // PCM
  assert.equal(dv.getUint16(22, true), 1); // mono
  assert.equal(dv.getUint32(24, true), 16000);
  assert.equal(dv.getUint32(28, true), 32000); // byteRate
  assert.equal(dv.getUint16(34, true), 16); // bitsPerSample
  assert.equal(ascii(36, 4), 'data');
  assert.equal(dv.getUint32(40, true), 8);
  assert.equal(dv.getInt16(44, true), -32768);
  assert.equal(dv.getInt16(46, true), 0);
  assert.equal(dv.getInt16(50, true), 32767);

  // 13e. Local pre-check engine: chunks (incl. inflected), clichés, Chinglish, acoustic pauses & P2 past tense
  const diagBad = v.analyzeSpeakingLocalCheck({
    card: p2Card,
    part: 'P2',
    durationSec: 40,
    acousticStats: { durationSec: 40, speechPct: 58, silencePct: 42, hesitationPauses: 4, maxSilenceSec: 3.4 },
    transcript: 'Nowadays I very like cooking and furthermore we discuss about food because there have many recipes. Every coin has two sides so it depend in practice and recharged our batteries from scratch.',
    targetPhrases: p2Card.idioms
  });
  assert.ok(diagBad.matchedChunks.includes('from scratch'), 'Must match exact chunk "from scratch"');
  assert.ok(diagBad.matchedChunks.includes('recharge my batteries'), 'Must match inflected/possessive chunk "recharged our batteries"');
  assert.ok(diagBad.cliches.includes('furthermore') && diagBad.cliches.includes('every coin has two sides'), 'Must detect essay clichés');
  assert.ok(diagBad.chinglishFlags.length >= 4, `Expected >=4 Chinglish flags, got ${diagBad.chinglishFlags.length}`);
  assert.equal(diagBad.pastTenseCheck.applicable, true);
  assert.equal(diagBad.pastTenseCheck.ok, false, 'Must warn when P2 narrative lacks past tense verbs');
  assert.ok(diagBad.checks.some(c => c.id === 'pause' && c.status === 'warn'), 'Must flag hesitation pauses');

  const diagGood = v.analyzeSpeakingLocalCheck({
    card: p2Card,
    part: 'P2',
    durationSec: 105,
    acousticStats: { durationSec: 105, speechPct: 84, silencePct: 16, hesitationPauses: 1, maxSilenceSec: 1.8 },
    transcript: 'Honestly, I learned cooking from scratch two years ago when I moved out. At first it felt like a steep learning curve, and I constantly burned dinner, yet sticking with it really paid off and helped me recharge my batteries.',
    targetPhrases: p2Card.idioms
  });
  assert.equal(diagGood.pastTenseCheck.ok, true);
  assert.equal(diagGood.cliches.length, 0);
  assert.equal(diagGood.chinglishFlags.length, 0);
  assert.ok(diagGood.checks.some(c => c.id === 'dur' && c.status === 'good'));

  // 13e-2. Regression guards: silent mic (0%), empty attempt, "there have been" valid English, word boundaries, present-tense P2 & article/irregular phrase matching
  const diagSilent = v.analyzeSpeakingLocalCheck({
    card: p2Card, part: 'P2', durationSec: 12,
    acousticStats: { durationSec: 12, speechPct: 0, silencePct: 100, hesitationPauses: 0, maxSilenceSec: 0 },
    transcript: '', targetPhrases: p2Card.idioms
  });
  assert.ok(diagSilent.checks.some(c => c.id === 'pause' && c.status === 'warn' && c.label.includes('0%')), 'Silent 0% recording must warn, never praise as good');

  const diagEmpty = v.analyzeSpeakingLocalCheck({ card: p2Card, part: 'P2', durationSec: 0, transcript: '', targetPhrases: [] });
  assert.ok(diagEmpty.overallBandHint.includes('暂无'), `Empty attempt must not praise as good, got: ${diagEmpty.overallBandHint}`);

  const p2bCard = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2B');
  const diagBand8Present = v.analyzeSpeakingLocalCheck({
    card: p2bCard, part: 'P2', durationSec: 95,
    transcript: 'Over the years, there have been huge changes in factories nearby, yet this quiet garden remains the steep learning curve of calm where I lost track of time and spotted blind spots while it paid off in the long run.',
    targetPhrases: ['a steep learning curve', 'lose track of time', 'spot blind spots', 'pay off in the long run']
  });
  assert.equal(diagBand8Present.chinglishFlags.length, 0, '"there have been" must NOT be flagged as Chinglish');
  assert.ok(!diagBand8Present.discourseMarkers.includes('in fact'), '"in factories" must NOT match "in fact"');
  assert.equal(diagBand8Present.pastTenseCheck.applicable, false, 'Present-habit memorable place P2 must NOT require past tense');
  assert.equal(diagBand8Present.matchedChunks.length, 4, `Must match article-variant & irregular/doubled chunks, got: ${JSON.stringify(diagBand8Present.matchedChunks)}`);

  // 13f. upgradedAnswer parsing (JSON + plain-text fallback) & rendering + prompt schema + noteMemory merge
  const parsedJson = v.parseExaminerFeedbackText(
    JSON.stringify({ overall: 7.5, fc: 7.5, lr: 7.5, gra: 7.0, pr: 7.5, summary: '自然流畅', upgradedAnswer: 'Honestly, I love mornings.' }),
    'speaking',
    'Antigravity'
  );
  assert.equal(parsedJson.upgradedAnswer, 'Honestly, I love mornings.');

  const parsedText = v.parseExaminerFeedbackText(
    'Overall: 7.0\nFC: 7.0 LR: 7.5 GRA: 6.5 PR: 7.0\n总评：表达清晰，注意时态。\n优点：自然口语词块到位\n建议：加强过去式尾音\n升格版：I actually picked it up two years ago and never looked back.',
    'speaking',
    'Antigravity'
  );
  assert.equal(parsedText.upgradedAnswer, 'I actually picked it up two years ago and never looked back.');

  const renderedFbHtml = v.renderExaminerFeedbackCard('S-STARTER-P1', {
    notes: [],
    noteMemory: { 'S-STARTER-P1': { examinerFeedback: parsedText } }
  }, false, 'speaking');
  assert.ok(renderedFbHtml.includes('I actually picked it up two years ago'), 'renderExaminerFeedbackCard must render upgradedAnswer');
  assert.ok(renderedFbHtml.includes('data-speak-text='), 'renderExaminerFeedbackCard must include TTS replay button for upgradedAnswer');

  const promptTopic = v.buildSpeakingGradingPrompt(v.SPEAKING_STARTER_CARDS[0], '', ['a morning person'], {
    part: 'P1',
    scope: 'topic',
    questionAttempts: { Q1: { durationSec: 32, transcript: 'I am definitely a morning person.', acoustic: { speechPct: 82, hesitationPauses: 1 } } }
  });
  assert.ok(promptTopic.includes('"upgradedAnswer"'), 'Speaking grading prompt must include upgradedAnswer in JSON schema');
  assert.ok(promptTopic.includes('scripts/add_note.py'), 'Speaking grading prompt must include S-NNN persistence hint');

  const mergedNm = v.mergeNoteMemoryMaps(
    {
      'S-STARTER-P1': {
        updatedAt: '2026-12-24T01:00:00Z',
        lastAttempt: { ts: '2026-12-24T01:00:00Z', transcript: 'Q1 text', questionAttempts: { Q1: { durationSec: 30, transcript: 'Q1 text' } } },
        examinerFeedback: { updatedAt: '2026-12-24T01:00:00Z', overall: 7.0, summary: 'old', upgradedAnswer: 'Keep upgraded answer' }
      }
    },
    {
      'S-STARTER-P1': {
        updatedAt: '2026-12-24T02:00:00Z',
        lastAttempt: { ts: '2026-12-24T02:00:00Z', transcript: 'Q2 text', localDiag: { wpm: 138 }, questionAttempts: { Q2: { durationSec: 34, transcript: 'Q2 text' } } },
        examinerFeedback: { updatedAt: '2026-12-24T02:00:00Z', overall: 7.5, summary: 'new' }
      }
    },
    null, null, '2026-12-24T01:00:00Z', '2026-12-24T02:00:00Z'
  );
  assert.equal(mergedNm['S-STARTER-P1'].lastAttempt.transcript, 'Q2 text');
  assert.equal(mergedNm['S-STARTER-P1'].lastAttempt.localDiag.wpm, 138);
  assert.ok(mergedNm['S-STARTER-P1'].lastAttempt.questionAttempts.Q1, 'Must preserve Q1 from baked questionAttempts');
  assert.ok(mergedNm['S-STARTER-P1'].lastAttempt.questionAttempts.Q2, 'Must preserve Q2 from local questionAttempts');
  assert.equal(mergedNm['S-STARTER-P1'].examinerFeedback.upgradedAnswer, 'Keep upgraded answer');

  console.log('  [PASS] Speaking Studio V11: 9 cards, Part/Q split, timers, 16kHz WAV, local pre-check, upgradedAnswer & noteMemory merge');
}

// 14. Reading V12: stripReadingTitleSpoiler() anti-spoiler sanitization
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js'
    ]
  });
  const strip = h.api.stripReadingTitleSpoiler;
  assert.equal(typeof strip, 'function', '05-exam-shell.js must export global stripReadingTitleSpoiler(title)');

  // Spoiler parentheticals & tags must be stripped
  assert.equal(
    strip('FAA 成立原因长难句拆解（因果逻辑偷换 → FALSE）'),
    'FAA 成立原因长难句拆解',
    'Chinese spoiler parenthetical with → FALSE must be stripped'
  );
  assert.equal(
    strip('Passage 1 (Inference -> NOT GIVEN)'),
    'Passage 1',
    'ASCII spoiler parenthetical with -> NOT GIVEN must be stripped'
  );
  assert.equal(
    strip('极地探险细节定位（原文同义替换 → TRUE）'),
    '极地探险细节定位',
    'Chinese spoiler parenthetical with → TRUE must be stripped'
  );
  assert.equal(
    strip('作者态度判断题（观点相反 → NO）'),
    '作者态度判断题',
    'Chinese spoiler parenthetical with → NO must be stripped'
  );
  assert.equal(
    strip('[TRUE] 题目'),
    '题目',
    'Leading [TRUE] verdict tag must be stripped'
  );
  assert.equal(
    strip('[NOT GIVEN] Urban Farming'),
    'Urban Farming',
    'Leading [NOT GIVEN] verdict tag must be stripped'
  );
  assert.equal(
    strip('气候变化因果题 → FALSE'),
    '气候变化因果题',
    'Trailing → FALSE verdict suffix must be stripped'
  );
  assert.equal(
    strip('Passage 2 Q5 -> NOT GIVEN'),
    'Passage 2 Q5',
    'Trailing -> NOT GIVEN verdict suffix must be stripped'
  );

  // Normal non-spoiler parentheticals must be preserved verbatim
  assert.equal(
    strip('FAA 成立原因长难句拆解（第 2 段）'),
    'FAA 成立原因长难句拆解（第 2 段）',
    'Non-spoiler Chinese parenthetical（第 2 段）must be preserved'
  );
  assert.equal(
    strip('剑16 T2P1 (Section A)'),
    '剑16 T2P1 (Section A)',
    'Non-spoiler ASCII parenthetical (Section A) must be preserved'
  );
  assert.equal(
    strip('长难句分析（Part 1）'),
    '长难句分析（Part 1）',
    'Non-spoiler（Part 1）must be preserved'
  );
  assert.equal(
    strip('阅读真题（剑16 T2P1）'),
    '阅读真题（剑16 T2P1）',
    'Non-spoiler（剑16 T2P1）must be preserved'
  );
  assert.equal(
    strip('剑16 T2P1（第 2 段）（因果逻辑偷换 → FALSE）'),
    '剑16 T2P1（第 2 段）',
    'Mixed title must preserve normal parenthetical while stripping spoiler parenthetical'
  );

  // Defensive empty/null handling
  assert.equal(strip(''), '');
  assert.equal(strip(null), '');
  assert.equal(strip(undefined), '');

  console.log('  [PASS] Reading V12: stripReadingTitleSpoiler() strips spoiler verdicts while preserving normal parentheticals');
}

// 15. Speaking V13: Band 7.0-7.5 Dual-Stance Shadow & Recite Engine
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js'
    ]
  });
  const v = h.api;
  assert.equal(typeof v.alignShadowSpeech, 'function', 'alignShadowSpeech must be defined');
  assert.equal(typeof v.getSpeakingShadowOptions, 'function', 'getSpeakingShadowOptions must be defined');
  assert.equal(typeof v.renderSpeakingShadowCardHtml, 'function', 'renderSpeakingShadowCardHtml must be defined');

  // 1) Exact match & contraction expansion (I'm <-> I am, don't <-> do not)
  const aExact = v.alignShadowSpeech("I'm definitely a morning person and I don't skip breakfast.", "I am definitely a morning person and I do not skip breakfast.");
  assert.equal(aExact.accuracyPct, 100, 'Contraction expansion should achieve 100% accuracy');
  assert.equal(aExact.missedWords.length, 0, 'No missed words on exact contraction match');

  // 2) UK/US spelling equivalence (favourite <-> favorite, colour <-> color, centre <-> center)
  const aUkUs = v.alignShadowSpeech('My favourite colour is near the centre.', 'My favorite color is near the center.');
  assert.equal(aUkUs.accuracyPct, 100, 'UK/US spelling variants should align at 100%');

  // 3) Missing words & misheard substitution
  const aMiss = v.alignShadowSpeech('My head feels really clear right after breakfast.', 'My head feels clear right after lunch.');
  assert.ok(aMiss.accuracyPct > 50 && aMiss.accuracyPct < 100, `Expected partial match, got ${aMiss.accuracyPct}%`);
  assert.ok(aMiss.tokens.some(t => t.word === 'really' && t.status === 'miss'), 'Omitted word must be flagged miss');
  assert.ok(aMiss.tokens.some(t => t.word === 'breakfast' && t.status === 'sub' && t.heard === 'lunch'), 'Substituted word must be flagged sub with heard token');

  // 4) Starter P1/P2/P3 dual-stance Band 7.0-7.5 options + Band 8.0 upgrade tab
  const p1Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
  const p1Opts = v.getSpeakingShadowOptions(p1Card, 0);
  assert.ok(p1Opts.length >= 3, 'S-STARTER-P1 Q1 must provide dual stances A/B + Band 8.0 tab');
  assert.ok(p1Opts[0].band.includes('7.0'), 'Default stance A must be Band 7.0-7.5 tier');
  assert.ok(p1Opts[1].band.includes('7.0'), 'Default stance B must be Band 7.0-7.5 tier');

  // 5) Shadow card HTML renders pause slashes, stress underlines, and cloze blanks
  const htmlFull = v.renderSpeakingShadowCardHtml(p1Card, { qIdx: 0, shadowStanceIdx: 0, shadowCloze: false, shadowPeeked: new Set() });
  assert.ok(htmlFull.includes('sp-stress') && htmlFull.includes('sp-slash'), 'Full shadow mode must render stress underlines and pause slashes');
  const htmlCloze = v.renderSpeakingShadowCardHtml(p1Card, { qIdx: 0, shadowStanceIdx: 0, shadowCloze: true, shadowPeeked: new Set() });
  assert.ok(htmlCloze.includes('data-sh-peek='), 'Cloze shadow mode must render clickable peek blanks');

  // 6) Local check + grading prompt include shadowAlign and target reference script
  const localDiag = v.analyzeSpeakingLocalCheck({
    card: p1Card, part: 'P1', transcript: 'I am definitely a morning person.', durationSec: 28,
    targetPhrases: [], referenceScript: p1Opts[0]
  });
  assert.ok(localDiag.shadowAlign && localDiag.shadowAlign.total > 5, 'Local check must attach shadowAlign when referenceScript is provided');
  const shadowPrompt = v.buildSpeakingGradingPrompt(p1Card, '', [], {
    part: 'P1', qIdx: 0, durationSec: 28, transcript: 'I am definitely a morning person.',
    localDiag, referenceScript: p1Opts[0]
  });
  assert.ok(shadowPrompt.includes('【跟读目标例句'), 'Shadow grading prompt must embed target reference script');
  assert.ok(shadowPrompt.includes('【本地识别对照】'), 'Shadow grading prompt must embed local alignment clue');

  console.log('  [PASS] Speaking V13: Band 7.0-7.5 dual-stance shadowing, LCS alignment, cloze & pronunciation prompt');
}

// 16. Speaking V14: Part-scoped adaptive pace console (zero cross-Part clutter, shadow duration sync, P2 2-step prep->speak, count-up elapsed)
{
  const h = loadV10Harness({
    files: [
      '00-constants.js',
      '00-word-families.js',
      '01-state-memory.js',
      '02-pacing-engine.js',
      '03-utils-shell.js',
      '05-exam-shell.js'
    ]
  });
  const v = h.api;
  const p1Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P1');
  const p2Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P2');
  const p3Card = v.SPEAKING_STARTER_CARDS.find(c => c.id === 'S-STARTER-P3');

  // 1) Part-scoped presets never leak unrelated Parts
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p1Card), x => x.id), ['30', '40', 'up']);
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p2Card), x => x.id), ['chain', '120', 'up']);
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p3Card), x => x.id), ['55', '70', 'up']);
  assert.deepEqual(Array.from(v.getSpeakingTimerPresets(p1Card, { examStrict: true }), x => x.id), ['30', '40']);

  // 2) Elapsed calculation for both countdown & count-up
  assert.equal(v.getSpeakingTimerElapsedSec({ timerMode: 'down', timerPreset: 30, timerLeft: 12 }), 18);
  assert.equal(v.getSpeakingTimerElapsedSec({ timerMode: 'up', timerElapsed: 27, timerPreset: 30, timerLeft: 0 }), 27);

  // 3) P1 Shadow mode syncs to left script word count & strips P2/P3 presets + self-heals stale autoChain
  const staleP1Sp = { qIdx: 0, practiceMode: 'shadow', shadowStanceIdx: 0, autoChain: true, phase: 'prep', timerMode: 'down', timerPreset: 60, timerLeft: 60, timerElapsed: 0, timerRunning: false, isRecording: false, transcripts: {} };
  const p1Html = v.renderSpeakingTimerBoxHtml(p1Card, staleP1Sp, { slotKey: 'S-STARTER-P1#Q1' });
  assert.equal(staleP1Sp.autoChain, false, 'P1 render must clear stale P2 autoChain');
  assert.equal(staleP1Sp.timerPreset, 30, 'P1 render must restore 30s preset');
  assert.ok(p1Html.includes('跟读节奏 · Part 1 Q1'), 'P1 shadow timer must reflect left shadow mode & Q1');
  assert.ok(p1Html.includes('词 约'), 'P1 shadow timer must show estimated script speaking seconds');
  assert.ok(!p1Html.includes('1:00→2:00') && !p1Html.includes('55s'), 'P1 timer must not show P2/P3 presets');

  // 4) P2 prep phase shows clickable 2-stage stepper + prep primary CTA in unified recorder
  const p2Sp = { qIdx: 0, practiceMode: 'blind', autoChain: true, phase: 'prep', timerMode: 'down', timerPreset: 60, timerLeft: 60, timerElapsed: 0, speakSecTarget: 120, timerRunning: false, isRecording: false, transcripts: {} };
  const p2TimerHtml = v.renderSpeakingTimerBoxHtml(p2Card, p2Sp, { slotKey: 'S-STARTER-P2' });
  const p2RecHtml = v.renderSpeakingRecorderBoxHtml(p2Card, p2Sp, 'S-STARTER-P2', { unified: true });
  assert.ok(p2TimerHtml.includes('sp-p2-steps') && p2TimerHtml.includes('data-sp-phase="prep"') && p2TimerHtml.includes('data-sp-phase="speak"'), 'P2 must render clickable 2-step prep->speak stepper');
  assert.ok(!p2TimerHtml.includes('30s') && !p2TimerHtml.includes('55s'), 'P2 timer must not show P1/P3 presets');
  assert.ok(p2RecHtml.includes('btn-sp-prep-start') && p2RecHtml.includes('开始 1m 速记'), 'P2 prep unified recorder must promote 1m prep CTA even without mic');
  assert.ok(!p2RecHtml.includes('recorder-head'), 'Unified recorder must omit redundant outer header');

  // 5) Pacing target zone & sweet-spot tone detection + overtime tracking
  const p3SpGood = { qIdx: 0, practiceMode: 'blind', autoChain: false, phase: 'speak', timerMode: 'down', timerPreset: 55, timerLeft: 7, timerElapsed: 0, timerOvertime: 0, timerRunning: true, isRecording: true };
  const p3View = v.getSpeakingPaceView(p3Card, p3SpGood, { isExam: false });
  assert.equal(p3View.elapsed, 48);
  assert.equal(p3View.tone, 'is-good', '48s spoken in Part 3 (45-65s target) must highlight is-good');
  assert.ok(p3View.statusText.includes('达标节奏'), 'In-range speaking status must confirm sweet-spot pace');

  // 6) Overtime recording past 00:00 keeps elapsed, +MM:SS display, and warn tone accurate
  const p1OverOk = { qIdx: 0, practiceMode: 'blind', autoChain: false, phase: 'speak', timerMode: 'down', timerPreset: 30, timerLeft: 0, timerElapsed: 0, timerOvertime: 5, timerRunning: false, isRecording: true };
  assert.equal(v.getSpeakingTimerElapsedSec(p1OverOk), 35, 'Overtime must add to countdown elapsed');
  const p1OverOkView = v.getSpeakingPaceView(p1Card, p1OverOk, { isExam: false });
  assert.equal(p1OverOkView.displayText, '+00:05', 'Overtime display must show +00:05');
  assert.equal(p1OverOkView.tone, 'is-good', '35s in P1 (25-40s target) must stay is-good');
  const p1OverWarn = { ...p1OverOk, timerOvertime: 12 };
  const p1OverWarnView = v.getSpeakingPaceView(p1Card, p1OverWarn, { isExam: false });
  assert.equal(p1OverWarnView.displayText, '+00:12');
  assert.equal(p1OverWarnView.tone, 'is-warn', '42s in P1 (>40s target) must switch to is-warn');
  assert.ok(p1OverWarnView.statusText.includes('已超建议时长'), 'Over-target status must warn');

  // 7) P2 in Shadow mode defaults directly to speak (skipping 1m prep), while P2 Exam keeps 1m prep
  v.trainerState.speaking.practiceMode = 'shadow';
  v.applySpeakingCardDefaults(p2Card, { isExam: false });
  assert.equal(v.trainerState.speaking.phase, 'speak', 'P2 Shadow must default to speak phase');
  assert.equal(v.trainerState.speaking.autoChain, false, 'P2 Shadow must not force autoChain prep');
  assert.equal(v.trainerState.speaking.timerPreset, 120, 'P2 Shadow must default to 120s monologue budget');
  const p2ShHtml = v.renderSpeakingTimerBoxHtml(p2Card, v.trainerState.speaking, { slotKey: 'S-STARTER-P2' });
  assert.ok(p2ShHtml.includes('跟读节奏 · Part 2') && p2ShHtml.includes('词 约'), 'P2 Shadow must display script word count & duration');
  assert.ok(!p2ShHtml.includes('sp-p2-steps'), 'P2 Shadow default must not show 1m prep stepper');
  assert.ok(p2ShHtml.includes('id="sp-pace-zone"'), 'Timer track must always render #sp-pace-zone for live transitions');

  v.applySpeakingCardDefaults(p2Card, { isExam: true });
  assert.equal(v.trainerState.speaking.phase, 'prep', 'P2 Exam must default to 1m prep phase');
  assert.equal(v.trainerState.speaking.autoChain, true, 'P2 Exam must default to autoChain');
  const p2PrepHtml = v.renderSpeakingTimerBoxHtml(p2Card, v.trainerState.speaking, { slotKey: 'S-STARTER-P2', isExam: true });
  assert.ok(p2PrepHtml.includes('id="btn-timer-toggle" style="display:none"'), 'P2 prep must hide redundant 仅计时 toggle');
  assert.ok(p2PrepHtml.includes('data-has-slot="1"'), 'Slot badge must mark data-has-slot=1 to prevent phase overwrite');

  // 8) Active recording locks timer toggle & reset controls
  const recP1Sp = { qIdx: 0, practiceMode: 'shadow', shadowStanceIdx: 0, autoChain: false, phase: 'speak', timerMode: 'down', timerPreset: 30, timerLeft: 25, timerElapsed: 0, timerOvertime: 0, timerRunning: true, isRecording: true };
  const recP1Html = v.renderSpeakingTimerBoxHtml(p1Card, recP1Sp, { slotKey: 'S-STARTER-P1#Q1' });
  assert.ok(recP1Html.includes('id="btn-timer-toggle" disabled') && recP1Html.includes('同步计时'), 'Active recording must lock timer toggle');
  assert.ok(recP1Html.includes('id="btn-timer-reset" title="重置" disabled'), 'Active recording must lock timer reset');

  console.log('  [PASS] Speaking V14: Part-scoped adaptive pace console, shadow duration sync & P2 2-step flow');
}

console.log('ALL NODE.JS CORE REGRESSION TESTS PASSED.');
