  // =========================================================================
  // 05-speaking-phonetics.js · Speaking IPA & Universal Connected-Speech Engine
  // Universal Oxford/Cambridge/BBC notation:
  //   /IPA/ · ‿ Linking (C+V, r-link, V+V glide) · Weak Forms (/ə/)
  //   s-Cluster Unaspirated Voicing · Accent-Aware US Flap-T (t→ɾ)
  //   Unreleased Stops (t)/(d)/(p)/(b)/(k)/(g) · Assimilation (t+y→tʃ, d+y→dʒ)
  // =========================================================================

  const SP_PHONETICS_LS_KEY = 'ielts_folio_sp_phonetics_v1';

  // Compact offline fallback IPA table (~260 high-frequency IELTS Speaking words)
  // Used seamlessly when ./dict/ shards are absent or still hydrating.
  const SP_FALLBACK_IPA_MAP = Object.freeze({
    // High-frequency IELTS Speaking core & tricky words
    morning: 'ˈmɔːnɪŋ',
    person: 'ˈpɜːsn',
    people: 'ˈpiːpl',
    distracted: 'dɪˈstræktɪd',
    necessarily: 'ˌnesəˈserəli',
    necessary: 'ˈnesəsəri',
    environment: 'ɪnˈvaɪrənmənt',
    government: 'ˈɡʌvənmənt',
    comfortable: 'ˈkʌmftəbl',
    schedule: 'ˈʃedjuːl',
    colleague: 'ˈkɒliːɡ',
    routine: 'ruːˈtiːn',
    efficiency: 'ɪˈfɪʃnsi',
    concentrate: 'ˈkɒnsntreɪt',
    relax: 'rɪˈlæks',
    stress: 'stres',
    exhausted: 'ɪɡˈzɔːstɪd',
    overwhelmed: 'ˌəʊvəˈwelmd',
    meaningful: 'ˈmiːnɪŋfl',
    worthwhile: 'ˌwɜːθˈwaɪl',
    beneficial: 'ˌbenɪˈfɪʃl',
    convenient: 'kənˈviːniənt',
    convenience: 'kənˈviːniəns',
    accessible: 'əkˈsesəbl',
    sustainable: 'səˈsteɪnəbl',
    technology: 'tekˈnɒlədʒi',
    opportunity: 'ˌɒpəˈtjuːnəti',
    experience: 'ɪkˈspɪəriəns',
    especially: 'ɪˈspeʃəli',
    actually: 'ˈæktʃuəli',
    definitely: 'ˈdefɪnətli',
    probably: 'ˈprɒbəbli',
    generally: 'ˈdʒenrəli',
    basically: 'ˈbeɪsɪkli',
    honestly: 'ˈɒnɪstli',
    personally: 'ˈpɜːsənəli',
    recently: 'ˈriːsntli',
    usually: 'ˈjuːʒuəli',
    often: 'ˈɒfn',
    particular: 'pəˈtɪkjələ',
    significant: 'sɪɡˈnɪfɪkənt',
    essential: 'ɪˈsenʃl',
    crucial: 'ˈkruːʃl',
    grateful: 'ˈɡreɪtfl',
    motivated: 'ˈməʊtɪveɪtɪd',
    productive: 'prəˈdʌktɪv',
    creative: 'kriˈeɪtɪv',
    curious: 'ˈkjʊəriəs',
    flexible: 'ˈfleksəbl',
    reliable: 'rɪˈlaɪəbl',
    ambitious: 'æmˈbɪʃəs',
    balanced: 'ˈbælənst',
    hectic: 'ˈhektɪk',
    tedious: 'ˈtiːdiəs',
    rewarding: 'rɪˈwɔːdɪŋ',
    challenging: 'ˈtʃælɪndʒɪŋ',
    fascinating: 'ˈfæsɪneɪtɪŋ',
    memorable: 'ˈmemərəbl',
    traditional: 'trəˈdɪʃənl',
    modern: 'ˈmɒdn',
    urban: 'ˈɜːbən',
    rural: 'ˈrʊərəl',
    local: 'ˈləʊkl',
    global: 'ˈɡləʊbl',
    cultural: 'ˈkʌltʃərəl',
    social: 'ˈsəʊʃl',
    financial: 'faɪˈnænʃl',
    mental: 'ˈmentl',
    physical: 'ˈfɪzɪkl',
    academic: 'ˌækəˈdemɪk',
    professional: 'prəˈfeʃənl',
    personal: 'ˈpɜːsənl',
    individual: 'ˌɪndɪˈvɪdʒuəl',
    community: 'kəˈmjuːnəti',
    society: 'səˈsaɪəti',
    generation: 'ˌdʒenəˈreɪʃn',
    atmosphere: 'ˈætməsfɪə',
    neighbourhood: 'ˈneɪbəhʊd',
    neighborhood: 'ˈneɪbəhʊd',
    architecture: 'ˈɑːkɪtektʃə',
    infrastructure: 'ˈɪnfrəstrʌktʃə',
    commute: 'kəˈmjuːt',
    transport: 'ˈtrænspɔːt',
    restaurant: 'ˈrestrɒnt',
    cuisine: 'kwɪˈziːn',
    ingredient: 'ɪnˈɡriːdiənt',
    recipe: 'ˈresəpi',
    hobby: 'ˈhɒbi',
    leisure: 'ˈleʒə',
    privacy: 'ˈprɪvəsi',
    process: 'ˈprəʊses',
    hopeful: 'ˈhəʊpfʊl',
    cope: 'kəʊp',
    'good-natured': 'ˌɡʊdˈneɪtʃəd',
    exercise: 'ˈeksəsaɪz',
    fitness: 'ˈfɪtnəs',
    outdoor: 'ˈaʊtdɔː',
    indoor: 'ˈɪndɔː',
    weather: 'ˈweðə',
    climate: 'ˈklaɪmət',
    season: 'ˈsiːzn',
    vacation: 'vəˈkeɪʃn',
    destination: 'ˌdestɪˈneɪʃn',
    scenery: 'ˈsiːnəri',
    accommodation: 'əˌkɒməˈdeɪʃn',
    budget: 'ˈbʌdʒɪt',
    afford: 'əˈfɔːd',
    expense: 'ɪkˈspens',
    invest: 'ɪnˈvest',
    career: 'kəˈrɪə',
    deadline: 'ˈdedlaɪn',
    pressure: 'ˈpreʃə',
    achieve: 'əˈtʃiːv',
    improve: 'ɪmˈpruːv',
    develop: 'dɪˈveləp',
    maintain: 'meɪnˈteɪn',
    manage: 'ˈmænɪdʒ',
    handle: 'ˈhændl',
    struggle: 'ˈstrʌɡl',
    overcome: 'ˌəʊvəˈkʌm',
    adapt: 'əˈdæpt',
    focus: 'ˈfəʊkəs',
    avoid: 'əˈvɔɪd',
    prefer: 'prɪˈfɜː',
    recommend: 'ˌrekəˈmend',
    appreciate: 'əˈpriːʃieɪt',
    consider: 'kənˈsɪdə',
    realize: 'ˈrɪəlaɪz',
    realise: 'ˈrɪəlaɪz',
    recognize: 'ˈrekəɡnaɪz',
    recognise: 'ˈrekəɡnaɪz',
    remember: 'rɪˈmembə',
    imagine: 'ɪˈmædʒɪn',
    describe: 'dɪˈskraɪb',
    explain: 'ɪkˈspleɪn',
    express: 'ɪkˈspres',
    communicate: 'kəˈmjuːnɪkeɪt',
    interact: 'ˌɪntərˈækt',
    connect: 'kəˈnekt',
    influence: 'ˈɪnfluəns',
    impact: 'ˈɪmpækt',
    benefit: 'ˈbenɪfɪt',
    drawback: 'ˈdrɔːbæk',
    advantage: 'ədˈvɑːntɪdʒ',
    disadvantage: 'ˌdɪsədˈvɑːntɪdʒ',
    challenge: 'ˈtʃælɪndʒ',
    solution: 'səˈluːʃn',
    attitude: 'ˈætɪtjuːd',
    perspective: 'pəˈspektɪv',
    opinion: 'əˈpɪnjən',
    habit: 'ˈhæbɪt',
    memory: 'ˈmeməri',
    quality: 'ˈkwɒləti',
    variety: 'vəˈraɪəti',
    balance: 'ˈbæləns',
    detail: 'ˈdiːteɪl',
    effort: 'ˈefət',
    energy: 'ˈenədʒi',
    health: 'helθ',
    healthy: 'ˈhelθi',
    wealth: 'welθ',
    growth: 'ɡrəʊθ',
    value: 'ˈvæljuː',
    issue: 'ˈɪʃuː',
    problem: 'ˈprɒbləm',
    reason: 'ˈriːzn',
    result: 'rɪˈzʌlt',
    effect: 'ɪˈfekt',
    change: 'tʃeɪndʒ',
    trend: 'trend',
    future: 'ˈfjuːtʃə',
    without: 'wɪˈðaʊt',
    getting: 'ˈɡetɪŋ',
    after: 'ˈɑːftə',
    before: 'bɪˈfɔː',
    during: 'ˈdjʊərɪŋ',
    through: 'θruː',
    though: 'ðəʊ',
    although: 'ɔːlˈðəʊ',
    however: 'haʊˈevə',
    moreover: 'mɔːrˈəʊvə',
    therefore: 'ˈðeəfɔː',
    instead: 'ɪnˈsted',
    between: 'bɪˈtwiːn',
    among: 'əˈmʌŋ',
    around: 'əˈraʊnd',
    across: 'əˈkrɒs',
    toward: 'təˈwɔːd',
    towards: 'təˈwɔːdz',
    against: 'əˈɡenst',
    every: 'ˈevri',
    either: 'ˈaɪðə',
    neither: 'ˈnaɪðə',
    another: 'əˈnʌðə',
    several: 'ˈsevrəl',
    various: 'ˈveəriəs',
    enough: 'ɪˈnʌf',
    already: 'ɔːlˈredi',
    almost: 'ˈɔːlməʊst',
    always: 'ˈɔːlweɪz',
    sometimes: 'ˈsʌmtaɪmz',
    seldom: 'ˈseldəm',
    rarely: 'ˈreəli',
    barely: 'ˈbeəli',
    hardly: 'ˈhɑːdli',
    merely: 'ˈmɪəli',
    simply: 'ˈsɪmpli',
    truly: 'ˈtruːli',
    directly: 'dəˈrektli',
    quickly: 'ˈkwɪkli',
    slowly: 'ˈsləʊli',
    easily: 'ˈiːzəli',
    carefully: 'ˈkeəfəli',
    regularly: 'ˈreɡjələli',
    frequently: 'ˈfriːkwəntli',
    gradually: 'ˈɡrædʒuəli',
    eventually: 'ɪˈventʃuəli',
    immediately: 'ɪˈmiːdiətli',
    unfortunately: 'ʌnˈfɔːtʃənətli',
    surprisingly: 'səˈpraɪzɪŋli',
    fortunately: 'ˈfɔːtʃənətli',
    obviously: 'ˈɒbviəsli',
    certainly: 'ˈsɜːtnli',
    absolutely: 'ˈæbsəluːtli',
    completely: 'kəmˈpliːtli',
    extremely: 'ɪkˈstriːmli',
    particularly: 'pəˈtɪkjələli',
    relatively: 'ˈrelətɪvli',
    slightly: 'ˈslaɪtli',
    fairly: 'ˈfeəli',
    quite: 'kwaɪt',
    rather: 'ˈrɑːðə',
    pretty: 'ˈprɪti',
    really: 'ˈrɪəli',
    totally: 'ˈtəʊtəli',
    literally: 'ˈlɪtərəli',
    virtually: 'ˈvɜːtʃuəli',
    essentially: 'ɪˈsenʃəli',
    fundamentally: 'ˌfʌndəˈmentəli',
    ultimately: 'ˈʌltɪmətli',
    increasingly: 'ɪnˈkriːsɪŋli',
    significantly: 'sɪɡˈnɪfɪkəntli',
    considerably: 'kənˈsɪdərəbli',
    dramatically: 'drəˈmætɪkli',
    tremendously: 'trəˈmendəsli',
    // Extra Speaking demo/topic essentials & pronunciation traps
    quiet: 'ˈkwaɪət',
    botanical: 'bəˈtænɪkl',
    garden: 'ˈɡɑːdn',
    sanctuary: 'ˈsæŋktʃuəri',
    tranquil: 'ˈtræŋkwɪl',
    beaten: 'ˈbiːtn',
    track: 'træk',
    breath: 'breθ',
    fresh: 'freʃ',
    recharge: 'ˌriːˈtʃɑːdʒ',
    batteries: 'ˈbætəriz',
    battery: 'ˈbætəri',
    sword: 'sɔːd',
    double: 'ˈdʌbl',
    strike: 'straɪk',
    stumbled: 'ˈstʌmbld',
    tucked: 'tʌkt',
    rustling: 'ˈrʌslɪŋ',
    fountain: 'ˈfaʊntən',
    pedestrian: 'pəˈdestriən',
    courtyard: 'ˈkɔːtjɑːd',
    liveability: 'ˌlɪvəˈbɪləti',
    overcrowded: 'ˌəʊvəˈkraʊdɪd',
    residents: 'ˈrezɪdənts',
    downtown: 'ˌdaʊnˈtaʊn',
    unwind: 'ˌʌnˈwaɪnd',
    wind: 'waɪnd',
    work: 'wɜːk',
    done: 'dʌn',
    study: 'ˈstʌdi',
    student: 'ˈstjuːdnt',
    speak: 'spiːk',
    special: 'ˈspeʃl',
    specific: 'spəˈsɪfɪk',
    spontaneous: 'spɒnˈteɪniəs',
    lifestyle: 'ˈlaɪfstaɪl',
    responsible: 'rɪˈspɒnsəbl',
    respect: 'rɪˈspekt',
    respond: 'rɪˈspɒnd',
    mistake: 'mɪˈsteɪk',
    discuss: 'dɪˈskʌs',
    discover: 'dɪˈskʌvə',
    escape: 'ɪˈskeɪp',
    establish: 'ɪˈstæblɪʃ',
    strategy: 'ˈstrætədʒi',
    structure: 'ˈstrʌktʃə',
    university: 'ˌjuːnɪˈvɜːsəti',
    activity: 'ækˈtɪvəti',
    priority: 'praɪˈɒrəti',
    reality: 'riˈæləti',
    ability: 'əˈbɪləti',
    beautiful: 'ˈbjuːtɪfl',
    computer: 'kəmˈpjuːtə',
    hospital: 'ˈhɒspɪtl',
    capital: 'ˈkæpɪtl',
    digital: 'ˈdɪdʒɪtl',
    vital: 'ˈvaɪtl',
    water: 'ˈwɔːtə',
    better: 'ˈbetə',
    matter: 'ˈmætə',
    little: 'ˈlɪtl',
    city: 'ˈsɪti',
    different: 'ˈdɪfrənt',
    important: 'ɪmˈpɔːtnt',
    interesting: 'ˈɪntrəstɪŋ',
    available: 'əˈveɪləbl',
    possible: 'ˈpɒsəbl',
    vegetable: 'ˈvedʒtəbl',
    chocolate: 'ˈtʃɒklət',
    temperature: 'ˈtemprətʃə',
    literature: 'ˈlɪtrətʃə',
    library: 'ˈlaɪbrəri',
    clothes: 'kləʊðz',
    island: 'ˈaɪlənd',
    receipt: 'rɪˈsiːt',
    subtle: 'ˈsʌtl',
    queue: 'kjuː',
    genre: 'ˈʒɒnrə',
    chaos: 'ˈkeɪɒs',
    entrepreneur: 'ˌɒntrəprəˈnɜː',
    phenomenon: 'fəˈnɒmɪnən',
    hour: 'ˈaʊə',
    honest: 'ˈɒnɪst',
    honour: 'ˈɒnə',
    honor: 'ˈɒnə'
  });

  // Closed-class weak forms with exact standard weak IPA
  const SP_WEAK_FORMS = Object.freeze({
    a: '/ə/',
    an: '/ən/',
    the: '/ðə/',
    to: '/tə/',
    of: '/əv/',
    for: '/fə/',
    and: '/ən/',
    at: '/ət/',
    from: '/frəm/',
    as: '/əz/',
    than: '/ðən/',
    that: '/ðət/',
    but: '/bət/',
    or: '/ə/',
    can: '/kən/',
    could: '/kəd/',
    would: '/wəd/',
    should: '/ʃəd/',
    have: '/əv/',
    has: '/əz/',
    had: '/əd/',
    are: '/ə/',
    was: '/wəz/',
    were: '/wə/',
    some: '/səm/',
    them: '/ðəm/',
    us: '/əs/',
    your: '/jə/',
    her: '/ə/',
    him: '/ɪm/',
    his: '/ɪz/',
    must: '/məst/',
    do: '/də/',
    does: '/dəz/'
  });

  // Vowel-initial silent-h words
  const SP_SILENT_H_WORDS = new Set([
    'hour', 'hours', 'hourly', 'honest', 'honestly', 'honesty',
    'honour', 'honours', 'honourable', 'honor', 'honors', 'honorable',
    'heir', 'heirs', 'heiress', 'heirloom'
  ]);

  // Vowel-letter words that actually begin with consonant /j/ or /w/
  const SP_NON_VOWEL_ONSET_EXACT = new Set([
    'one', 'ones', 'once', 'oneself',
    'use', 'used', 'useful', 'usefully', 'useless', 'user', 'users', 'using',
    'usual', 'usually', 'university', 'universities', 'unique', 'uniquely',
    'unit', 'units', 'unite', 'united', 'uniting', 'union', 'unions',
    'uniform', 'uniforms', 'universe', 'universal', 'universally',
    'ubiquitous', 'utility', 'utilities', 'utilize', 'utilise', 'utopia',
    'ukulele', 'uranium', 'unilateral', 'unison', 'unicorn',
    'europe', 'european', 'europeans', 'euphoria', 'euphoric',
    'euphemism', 'eulogy', 'euro', 'euros', 'eucalyptus', 'euthanasia'
  ]);

  // Words ending in -e that actually end in a VOWEL sound (not silent-e + consonant)
  const SP_VOWEL_ENDING_E = new Set([
    'the', 'be', 'he', 'she', 'we', 'me', 'see', 'free', 'three', 'tree',
    'agree', 'degree', 'coffee', 'fee', 'knee', 'bee', 'flee', 'guarantee',
    'employee', 'committee', 'refugee', 'interviewee', 'maybe', 'recipe',
    'catastrophe', 'apostrophe', 'epitome', 'cafe', 'resume', 'cliche',
    'fiance', 'karate', 'acne', 'adobe', 'true', 'blue', 'due', 'clue',
    'glue', 'cue', 'hue', 'sue', 'value', 'issue', 'continue', 'venue',
    'revenue', 'avenue', 'rescue', 'argue', 'tissue', 'virtue', 'statue',
    'queue', 'die', 'lie', 'tie', 'pie', 'vie', 'movie', 'cookie', 'auntie',
    'calorie', 'zombie', 'selfie', 'veggie', 'toe', 'foe', 'hoe', 'woe',
    'shoe', 'canoe', 'eye', 'bye', 'dye', 'rye'
  ]);

  // Words ending in pronounced /f/ from -gh
  const SP_GH_F_WORDS = new Set(['enough', 'tough', 'rough', 'laugh', 'cough', 'draught']);

  // Silent-t French loanwords (never stop /t/)
  const SP_SILENT_T_WORDS = new Set([
    'ballet', 'buffet', 'gourmet', 'rapport', 'debut', 'depot',
    'bouquet', 'crochet', 'ricochet', 'beret', 'cabaret', 'chalet', 'valet'
  ]);

  // Silent-b words (-mb)
  const SP_SILENT_B_WORDS = new Set([
    'climb', 'comb', 'bomb', 'thumb', 'dumb', 'numb', 'crumb', 'lamb', 'limb', 'tomb', 'womb', 'plumb'
  ]);

  // High-confidence V+V glide sets
  const SP_GLIDE_W_WORDS = new Set([
    'go', 'so', 'do', 'too', 'who', 'no', 'know', 'grow', 'show', 'throw',
    'new', 'few', 'two', 'you', 'to', 'into', 'onto', 'through', 'though',
    'although', 'now', 'how', 'slow', 'low', 'blue', 'true', 'also'
  ]);
  const SP_GLIDE_J_WORDS = new Set([
    'be', 'see', 'we', 'he', 'she', 'me', 'free', 'three', 'the',
    'very', 'really', 'pretty', 'day', 'say', 'stay', 'play', 'pay', 'way',
    'away', 'today', 'they', 'my', 'try', 'buy', 'high', 'by', 'i',
    'every', 'only', 'any', 'many', 'enjoy'
  ]);

  // Words with silent t in -st- (never voice!)
  const SP_SILENT_ST_WORDS = new Set([
    'listen', 'listens', 'listened', 'listening', 'listener',
    'castle', 'castles', 'whistle', 'wrestle', 'rustle', 'rustling', 'rustled',
    'hustle', 'bustle', 'jostle', 'nestle', 'fasten', 'hasten', 'moisten',
    'christmas', 'chestnut', 'mortgage'
  ]);

  // Assimilation y-initial target words
  const SP_ASSIM_Y_WORDS = new Set([
    'you', 'your', 'yourself', 'yourselves', 'yours', 'yet', 'year', 'years', 'young', 'yes', 'yesterday'
  ]);

  // Internal stressed s-cluster patterns: [regex matching prefix + s + target, group index of target, targetSound]
  const SP_INTERNAL_S_VOICING_RULES = [
    // s + tr -> dr
    [/^(?:di|in|con|re|ab|sub|fru)s(tr)(?=[aeiouy])/i, 'dr', 'tr'],
    [/^(?:main|down|up|mid)s(tr)(?=eam)/i, 'dr', 'tr'],
    // s + cr -> gr
    [/^(?:de|pre|sub|in|tran|manu|post)s(cr)(?=[aeiouy])/i, 'gr', 'kr'],
    [/^(?:sky)s(cr)(?=ap)/i, 'gr', 'kr'],
    // s + p -> b
    [/^(?:in|de|re|e|a|pro|per|su|di|tran|con|out)s(p)(?=[aeiouyl])/i, 'b', 'p'],
    // s + t -> d
    [/^(?:in|con|di|re|mi|e|su|sub|un|co|life|under|out|with|up|down|over|back|mile|book|work|non|hair|free|home|my)s(t)(?=[aeiouy])/i, 'd', 't'],
    // s + c/k -> g (only before a/o/u/l/r or k!)
    [/^(?:di|e|land|city|sea|micro|tele|horo)s(c)(?=[aou])/i, 'g', 'k'],
    [/^(?:un|re|up|out)s(k)(?=[aeiouy])/i, 'g', 'k']
  ];

  // Exclusions for internal s-voicing where stress is NOT on the post-s syllable
  const SP_INTERNAL_S_EXCLUDE = new Set([
    'estimate', 'estimated', 'estimates', 'estimating', 'estimation',
    'restaurant', 'restaurants', 'restless', 'restroom', 'desperate', 'desperately',
    'disappear', 'disappeared', 'disappearing', 'disappoint', 'disappointed', 'disappointing',
    'aspectual', 'esoteric', 'costly', 'custom', 'customs', 'customer', 'customers',
    'history', 'historic', 'historical', 'mystery', 'system', 'systems', 'systematic',
    'sister', 'master', 'faster', 'poster', 'foster', 'cluster', 'blister', 'register',
    'minister', 'sinister', 'semester', 'ancestor', 'protester', 'western', 'eastern',
    'hospital', 'desktop', 'bookstore', 'contest', 'protest'
  ]);

  // High-confidence US Flap-T / Flap-D dictionary: word -> exact flap substring index [start, end]
  const SP_FLAP_T_INDEX = Object.freeze({
    water: [2, 3], better: [2, 4], matter: [2, 4], little: [2, 4], pretty: [3, 5],
    city: [2, 3], cities: [2, 3], getting: [2, 4], putting: [2, 4], sitting: [2, 4],
    cutting: [2, 4], setting: [2, 4], hitting: [2, 4], writing: [3, 4], meeting: [3, 4],
    eating: [2, 3], waiting: [3, 4], visiting: [4, 5], beautiful: [4, 5],
    computer: [5, 6], computers: [5, 6], ability: [5, 6], abilities: [5, 6],
    quality: [5, 6], qualities: [5, 6], society: [5, 6], university: [8, 9],
    universities: [8, 9], opportunity: [9, 10], opportunities: [9, 10],
    activity: [6, 7], activities: [6, 7], community: [7, 8], communities: [7, 8],
    reality: [5, 6], priority: [6, 7], priorities: [6, 7], hospital: [5, 6],
    capital: [4, 5], digital: [4, 5], vital: [2, 3], total: [2, 3], totally: [2, 3],
    mental: [3, 4], mentally: [3, 4], later: [2, 3], data: [2, 3],
    photo: [3, 4], photos: [3, 4], auto: [2, 3], notice: [2, 3], noticed: [2, 3],
    native: [2, 3], creative: [4, 5], positive: [4, 5], negative: [4, 5],
    relative: [4, 5], relatively: [4, 5], motivated: [6, 7], excited: [4, 5],
    united: [3, 4], started: [4, 5], wanted: [3, 4], needed: [3, 4], decided: [4, 5],
    battery: [2, 4], batteries: [2, 4], letter: [2, 4], butter: [2, 4],
    bottle: [2, 4], settle: [2, 4], battle: [2, 4], pattern: [2, 4],
    thirty: [4, 5], forty: [3, 4], party: [3, 4], dirty: [3, 4],
    daughter: [5, 6], quarter: [4, 5], shorter: [4, 5], greater: [4, 5],
    writer: [3, 4], critical: [3, 4], political: [4, 5], automatic: [2, 3],
    authority: [7, 8], security: [6, 7], majority: [6, 7], minority: [6, 7],
    facility: [6, 7], facilities: [6, 7], variety: [5, 6], identity: [6, 7],
    quantity: [6, 7], difficulty: [8, 9], attitude: [1, 3], duty: [2, 3],
    beauty: [4, 5], item: [1, 2], items: [1, 2], autumn: [2, 3],
    status: [3, 4], suitable: [3, 4], portable: [3, 4], hospitality: [9, 10],
    productivity: [10, 11], creativity: [8, 9], personality: [9, 10],
    sustainability: [12, 13], flexibility: [9, 10], reliability: [9, 10],
    responsibility: [12, 13], availability: [10, 11], liveability: [9, 10],
    creating: [4, 5], dating: [2, 3], rating: [2, 3], stating: [3, 4],
    operating: [5, 6], celebrating: [6, 7], concentrating: [8, 9],
    communicating: [8, 9], appreciating: [7, 8], motivating: [6, 7],
    created: [4, 5], related: [4, 5], located: [4, 5], educated: [5, 6],
    dedicated: [6, 7], complicated: [7, 8], isolated: [5, 6], frustrated: [7, 8],
    invited: [4, 5], limited: [4, 5], visited: [4, 5], waited: [3, 4]
  });

  // Notoriously mispronounced or Band 7+ priority words for IPA glossary extraction
  const SP_TRICKY_IPA_SET = new Set([
    'comfortable', 'vegetable', 'chocolate', 'schedule', 'colleague', 'environment',
    'government', 'necessarily', 'atmosphere', 'neighbourhood', 'neighborhood',
    'architecture', 'infrastructure', 'cuisine', 'recipe', 'restaurant', 'leisure',
    'exhausted', 'overwhelmed', 'distracted', 'efficiency', 'concentrate', 'scenery',
    'accommodation', 'perspective', 'definitely', 'actually', 'especially', 'usually',
    'particular', 'significant', 'essential', 'crucial', 'hectic', 'tedious',
    'fascinating', 'traditional', 'financial', 'professional', 'individual', 'society',
    'generation', 'commute', 'ingredient', 'subtle', 'queue', 'genre', 'chaos',
    'rural', 'urban', 'routine', 'variety', 'priority', 'opportunity', 'university',
    'sustainable', 'accessible', 'convenient', 'beneficial', 'worthwhile', 'spontaneous',
    'tranquil', 'sanctuary', 'pedestrian', 'courtyard', 'liveability', 'expense',
    'batteries', 'recharge', 'stumbled', 'rustling', 'fountain', 'beaten', 'sword',
    'entrepreneur', 'phenomenon', 'temperature', 'literature', 'library', 'clothes',
    'island', 'receipt', 'honestly', 'actually', 'personally', 'unfortunately',
    'dramatically', 'tremendously', 'significantly', 'considerably', 'increasingly',
    'fundamentally', 'ultimately', 'virtually', 'literally', 'absolutely', 'immediately',
    'eventually', 'gradually', 'frequently', 'regularly', 'immediately', 'overcrowded',
    'botanical', 'meaningful', 'motivated', 'productive', 'ambitious', 'reliable',
    'flexible', 'memorable', 'challenging', 'rewarding', 'appreciate', 'communicate',
    'recommend', 'recognize', 'recognise', 'determine', 'influence', 'advantage',
    'disadvantage', 'attitude', 'strategy', 'structure', 'struggle', 'pressure'
  ]);

  // Basic stop words skipped in key-word IPA extraction
  const SP_IPA_STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being',
    'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'as', 'and', 'or',
    'but', 'if', 'so', 'it', 'its', 'my', 'your', 'his', 'her', 'our', 'their',
    'i', 'we', 'you', 'he', 'she', 'they', 'me', 'him', 'us', 'them', 'this',
    'that', 'these', 'those', 'do', 'does', 'did', 'have', 'has', 'had', 'can',
    'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'not',
    'no', 'yes', 'up', 'out', 'off', 'all', 'one', 'two', 'get', 'got', 'go',
    'going', 'went', 'make', 'made', 'take', 'took', 'come', 'came', 'see', 'saw',
    'say', 'said', 'just', 'very', 'too', 'also', 'then', 'than', 'when', 'where',
    'who', 'what', 'which', 'how', 'why', 'there', 'here', 'into', 'onto', 'over',
    'under', 'about', 'more', 'most', 'some', 'any', 'many', 'much', 'few', 'own',
    'same', 'such', 'even', 'still', 'well', 'now', 'way', 'day', 'new', 'old',
    'big', 'good', 'bad', 'lot', 'lots', 'bit', 'thing', 'things', 'like', 'back',
    'down', 'time', 'only', 'than', 'then', 'been', 'from', 'with', 'that', 'this',
    "i'm", "i'd", "i've", "i'll", "it's", "that's", "don't", "doesn't", "didn't",
    "can't", "won't", "isn't", "aren't", "we're", "they're", "you're", "there's"
  ]);

  const SP_PURE_FUNC_WORDS = new Set([
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'but',
    'is', 'am', 'are', 'was', 'were', 'be', 'it', 'my', 'your', 'his', 'her',
    'our', 'their', 'i', 'we', 'you', 'he', 'she', 'they', 'me', 'him', 'us', 'them'
  ]);

  function _spEscHtml(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getActivePhoneticAccent(opts) {
    if (opts && opts.accent) return String(opts.accent);
    if (typeof getTtsAccent === 'function') {
      try { return String(getTtsAccent() || 'en-GB'); } catch (e) {}
    }
    return 'en-GB';
  }

  function isUsAccent(accent) {
    return /^en-us/i.test(String(accent || ''));
  }

  function _lookupFallbackIpa(rawWord, accent, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const w = String(rawWord || '').trim().toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
    if (!w) return '';
    if (isUsAccent(accent)) {
      if (w === 'schedule') return '/ˈskedʒuːl/';
      if (w === 'leisure') return '/ˈliːʒər/';
      if (w === 'privacy') return '/ˈpraɪvəsi/';
      if (w === 'process') return '/ˈprɑːses/';
    }
    if (SP_FALLBACK_IPA_MAP[w]) return `/${SP_FALLBACK_IPA_MAP[w]}/`;
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV && UK_US_EQUIV[w] && SP_FALLBACK_IPA_MAP[UK_US_EQUIV[w]]) {
      return `/${SP_FALLBACK_IPA_MAP[UK_US_EQUIV[w]]}/`;
    }
    if (o.exactOnly) return '';
    const isDouble = s => s.length >= 3 && s[s.length - 1] === s[s.length - 2] && /[bcdfghjklmnpqrstvwxz]/.test(s[s.length - 1]);
    const cands = [];
    const add = c => { if (c && c !== w && !cands.includes(c)) cands.push(c); };
    if (w.endsWith("'s") && w.length >= 3) add(w.slice(0, -2));
    if (typeof UK_US_EQUIV !== 'undefined' && UK_US_EQUIV && UK_US_EQUIV[w]) add(UK_US_EQUIV[w]);
    if (w.length >= 5 && w.endsWith('ies')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ied')) add(w.slice(0, -3) + 'y');
    if (w.length >= 5 && w.endsWith('ing')) {
      const st = w.slice(0, -3);
      if (isDouble(st)) add(st.slice(0, -1));
      add(st);
      add(st + 'e');
    }
    if (w.length >= 4 && w.endsWith('ed')) {
      const st = w.slice(0, -2);
      if (isDouble(st)) add(st.slice(0, -1));
      add(st);
      add(st + 'e');
    }
    if (w.length >= 4 && w.endsWith('es')) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
    if (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
    if (w.length >= 5 && w.endsWith('ly')) {
      if (w.endsWith('ily')) add(w.slice(0, -3) + 'y');
      add(w.slice(0, -2));
      add(w.slice(0, -2) + 'e');
    }
    for (let i = 0; i < cands.length; i++) {
      if (SP_FALLBACK_IPA_MAP[cands[i]]) return `/${SP_FALLBACK_IPA_MAP[cands[i]]}/`;
    }
    return '';
  }

  // Curated modern Oxford/Cambridge IPA overrides for high-frequency short speaking words
  // where legacy ECDICT DJ63 entries emit outdated ASCII short vowels (e.g. /bit/, /buk/, /gud/, /θis/)
  const SP_CURATED_SHORT_IPA_MAP = Object.freeze({
    a: 'ə',
    an: 'ən',
    the: 'ðə',
    bit: 'bɪt',
    big: 'bɪɡ',
    book: 'bʊk',
    good: 'ɡʊd',
    look: 'lʊk',
    put: 'pʊt',
    full: 'fʊl',
    pull: 'pʊl',
    push: 'pʊʃ',
    foot: 'fʊt',
    cook: 'kʊk',
    took: 'tʊk',
    wood: 'wʊd',
    could: 'kʊd',
    would: 'wʊd',
    should: 'ʃʊd',
    this: 'ðɪs',
    with: 'wɪð',
    it: 'ɪt',
    is: 'ɪz',
    in: 'ɪn',
    if: 'ɪf',
    his: 'hɪz',
    him: 'hɪm',
    did: 'dɪd',
    kid: 'kɪd',
    sit: 'sɪt',
    fit: 'fɪt',
    hit: 'hɪt',
    give: 'ɡɪv',
    live: 'lɪv',
    think: 'θɪŋk',
    thing: 'θɪŋ',
    drink: 'drɪŋk',
    quick: 'kwɪk',
    still: 'stɪl',
    will: 'wɪl',
    fill: 'fɪl',
    skill: 'skɪl',
    ill: 'ɪl',
    trip: 'trɪp',
    slip: 'slɪp',
    ship: 'ʃɪp',
    pick: 'pɪk',
    sick: 'sɪk',
    thick: 'θɪk',
    stick: 'stɪk',
    click: 'klɪk',
    trick: 'trɪk',
    rich: 'rɪtʃ',
    which: 'wɪtʃ',
    win: 'wɪn',
    thin: 'θɪn',
    skin: 'skɪn',
    gym: 'dʒɪm',
    skip: 'skɪp',
    begin: 'bɪˈɡɪn',
    little: 'ˈlɪtl',
    city: 'ˈsɪti',
    pretty: 'ˈprɪti',
    busy: 'ˈbɪzi',
    build: 'bɪld',
    since: 'sɪns',
    into: 'ˈɪntuː',
    list: 'lɪst',
    miss: 'mɪs',
    wish: 'wɪʃ',
    dish: 'dɪʃ',
    fish: 'fɪʃ',
    fix: 'fɪks',
    mix: 'mɪks',
    six: 'sɪks',
    risk: 'rɪsk',
    gift: 'ɡɪft',
    lift: 'lɪft',
    shift: 'ʃɪft',
    film: 'fɪlm',
    bring: 'brɪŋ',
    spring: 'sprɪŋ',
    king: 'kɪŋ',
    ring: 'rɪŋ',
    sing: 'sɪŋ',
    wing: 'wɪŋ',
    time: 'taɪm',
    take: 'teɪk',
    make: 'meɪk',
    day: 'deɪ',
    way: 'weɪ',
    say: 'seɪ',
    stay: 'steɪ',
    play: 'pleɪ',
    pay: 'peɪ',
    down: 'daʊn',
    out: 'aʊt',
    now: 'naʊ',
    how: 'haʊ',
    about: 'əˈbaʊt',
    like: 'laɪk',
    right: 'raɪt',
    night: 'naɪt',
    light: 'laɪt',
    might: 'maɪt',
    find: 'faɪnd',
    mind: 'maɪnd',
    kind: 'kaɪnd',
    life: 'laɪf',
    side: 'saɪd',
    while: 'waɪl',
    lot: 'lɒt',
    not: 'nɒt',
    got: 'ɡɒt',
    hot: 'hɒt',
    job: 'dʒɒb',
    off: 'ɒf',
    of: 'ɒv',
    on: 'ɒn',
    long: 'lɒŋ',
    strong: 'strɒŋ',
    wrong: 'rɒŋ',
    back: 'bæk',
    bad: 'bæd',
    man: 'mæn',
    hand: 'hænd',
    plan: 'plæn',
    have: 'hæv',
    has: 'hæz',
    had: 'hæd',
    that: 'ðæt',
    well: 'wel',
    best: 'best',
    next: 'nekst',
    help: 'help',
    left: 'left',
    less: 'les',
    tell: 'tel',
    end: 'end',
    friend: 'frend',
    spend: 'spend',
    feel: 'fiːl',
    keep: 'kiːp',
    sleep: 'sliːp',
    meet: 'miːt',
    need: 'niːd',
    week: 'wiːk',
    free: 'friː',
    see: 'siː',
    real: 'rɪəl',
    here: 'hɪə',
    near: 'nɪə',
    clear: 'klɪə',
    year: 'jɪə',
    there: 'ðeə',
    where: 'weə',
    care: 'keə',
    share: 'ʃeə',
    so: 'səʊ',
    no: 'nəʊ',
    know: 'nəʊ',
    show: 'ʃəʊ',
    grow: 'ɡrəʊ',
    slow: 'sləʊ',
    low: 'ləʊ',
    own: 'əʊn',
    home: 'həʊm',
    most: 'məʊst',
    hold: 'həʊld',
    old: 'əʊld',
    cold: 'kəʊld',
    whole: 'həʊl',
    both: 'bəʊθ',
    hope: 'həʊp',
    open: 'ˈəʊpən',
    over: 'ˈəʊvə',
    only: 'ˈəʊnli',
    more: 'mɔː',
    for: 'fɔː',
    short: 'ʃɔːt',
    sport: 'spɔːt',
    call: 'kɔːl',
    all: 'ɔːl',
    small: 'smɔːl',
    talk: 'tɔːk',
    walk: 'wɔːk',
    start: 'stɑːt',
    part: 'pɑːt',
    hard: 'hɑːd',
    park: 'pɑːk',
    fast: 'fɑːst',
    last: 'lɑːst',
    just: 'dʒʌst',
    much: 'mʌtʃ',
    such: 'sʌtʃ',
    love: 'lʌv',
    come: 'kʌm',
    comes: 'kʌmz',
    goes: 'ɡəʊz',
    does: 'dʌz',
    says: 'sez',
    gets: 'ɡets',
    makes: 'meɪks',
    takes: 'teɪks',
    gives: 'ɡɪvz',
    looks: 'lʊks',
    feels: 'fiːlz',
    seems: 'siːmz',
    seem: 'siːm',
    works: 'wɜːks',
    means: 'miːnz',
    keeps: 'kiːps',
    turn: 'tɜːn',
    turns: 'tɜːnz',
    runs: 'rʌnz',
    puts: 'pʊts',
    set: 'set',
    sets: 'sets',
    brings: 'brɪŋz',
    holds: 'həʊldz',
    plays: 'pleɪz',
    pays: 'peɪz',
    stays: 'steɪz',
    helps: 'helps',
    needs: 'niːdz',
    want: 'wɒnt',
    wants: 'wɒnts',
    likes: 'laɪks',
    lives: 'lɪvz',
    things: 'θɪŋz',
    days: 'deɪz',
    times: 'taɪmz',
    years: 'jɪəz',
    ways: 'weɪz',
    friends: 'frendz',
    lots: 'lɒts',
    bits: 'bɪts',
    some: 'sʌm',
    one: 'wʌn',
    once: 'wʌns',
    fun: 'fʌn',
    cut: 'kʌt',
    up: 'ʌp',
    but: 'bʌt',
    bus: 'bʌs',
    must: 'mʌst',
    under: 'ˈʌndə',
    to: 'tuː',
    too: 'tuː',
    two: 'tuː',
    do: 'duː',
    who: 'huː',
    you: 'juː',
    new: 'njuː',
    few: 'fjuː',
    true: 'truː',
    food: 'fuːd',
    cool: 'kuːl',
    school: 'skuːl',
    room: 'ruːm',
    soon: 'suːn',
    move: 'muːv',
    group: 'ɡruːp',
    use: 'juːz',
    very: 'ˈveri',
    from: 'frɒm',
    at: 'æt',
    and: 'ænd',
    or: 'ɔː',
    as: 'æz',
    can: 'kæn',
    are: 'ɑː',
    was: 'wɒz',
    were: 'wɜː',
    by: 'baɪ',
    my: 'maɪ',
    your: 'jɔː',
    our: 'aʊə',
    their: 'ðeə',
    they: 'ðeɪ',
    we: 'wiː',
    he: 'hiː',
    she: 'ʃiː',
    me: 'miː',
    be: 'biː',
    her: 'hɜː',
    us: 'ʌs',
    them: 'ðem',
    what: 'wɒt',
    when: 'wen',
    why: 'waɪ',
    yes: 'jes',
    yet: 'jet'
  });

  function _normalizeSpeakingIpaStr(ipaRaw) {
    if (typeof formatDictIpaText === 'function') return formatDictIpaText(ipaRaw);
    const raw = String(ipaRaw || '').trim();
    if (!raw) return '';
    const isBracket = raw.startsWith('[') && raw.endsWith(']');
    let core = isBracket ? raw.slice(1, -1).trim() : raw.replace(/^\/+|\/+$/g, '').trim();
    if (!core) return '';
    const hasModernShortI = core.includes('ɪ');
    const hasModernShortU = core.includes('ʊ');
    core = core
      .replace(/\u04d9/g, 'ə')
      .replace(/\u0454(?=ə)/g, 'e')
      .replace(/[\u0454\u03b5]/g, 'ɛ')
      .replace(/\^/g, 'g')
      .replace(/:/g, 'ː')
      .replace(/['\u02ca]/g, 'ˈ')
      .replace(/,(?=\S)/g, 'ˌ')
      .replace(/\.\s+/g, '; ')
      .replace(/əː/g, 'ɜː')
      .replace(/ɒː/g, 'ɔː')
      .replace(/aː/g, 'ɑː')
      .replace(/əj(?=[bcdfghklmnpqrstvwxzθðʃʒ])/g, 'əʊ')
      .replace(/au/g, 'aʊ')
      .replace(/ai/g, 'aɪ')
      .replace(/ei/g, 'eɪ')
      .replace(/[ɔɒ]i/g, 'ɔɪ')
      .replace(/əu/g, 'əʊ');
    if (core.includes('.')) {
      core = core.includes('ˈ')
        ? core.replace(/\.(?=\S)/g, 'ˌ')
        : core.replace(/(\S)\.(?=\S)/g, '$1; ');
    }
    if (!hasModernShortI) {
      core = core.replace(/i(?![ː\s,;.\]\)\/-]|$|[ˈˌ]?[aeæɑɒɔʌʊuɜɛ])/g, 'ɪ');
    }
    if (!hasModernShortU) {
      core = core.replace(/u(?![ː\s,;.\]\)\/-]|$|[ˈˌ]?[aeæɑɒɔʌʊɜɛiɪ])/g, 'ʊ');
    }
    return isBracket ? `[${core}]` : `/${core}/`;
  }

  function lookupSpeakingIpaMeta(word, opts) {
    const accent = getActivePhoneticAccent(opts);
    const cleanW = String(word || '').trim().toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, '');
    if (cleanW && Object.prototype.hasOwnProperty.call(SP_CURATED_SHORT_IPA_MAP, cleanW)) {
      return { ipa: `/${SP_CURATED_SHORT_IPA_MAP[cleanW]}/`, source: 'curated' };
    }
    // Check curated British Oxford SP_FALLBACK_IPA_MAP exact hits BEFORE legacy ECDICT shards
    // (prevents US/OCR-corrupted ECDICT entries like schedule/consider/unfortunately/convenience/privacy from overriding Oxford IPA)
    const fbExact = _lookupFallbackIpa(word, accent, { exactOnly: true });
    if (fbExact) return { ipa: fbExact, source: 'fallback' };
    if (typeof lookupDictIpaSync === 'function') {
      const fromDict = lookupDictIpaSync(word);
      if (fromDict) return { ipa: _normalizeSpeakingIpaStr(fromDict), source: 'dict' };
    }
    const fb = _lookupFallbackIpa(word, accent);
    if (fb) return { ipa: fb, source: 'fallback' };
    return { ipa: '', source: 'none' };
  }

  function lookupSpeakingIpa(word, opts) {
    return lookupSpeakingIpaMeta(word, opts).ipa;
  }

  // ---- Phonological Sound Classifiers ----

  function startsWithVowelSound(wordLow, accent) {
    const w = String(wordLow || '').trim().toLowerCase().replace(/^[^a-z]+/, '');
    if (!w) return false;
    if (SP_SILENT_H_WORDS.has(w)) return true;
    if (isUsAccent(accent) && /^herbs?$/.test(w)) return true;
    if (SP_NON_VOWEL_ONSET_EXACT.has(w)) return false;
    if (/^(?:uni(?:vers|qu|t|on|form|fy|fi|lateral|son|corn)|use[drs]?|using|usual|util|ubiq|utop|eu(?:rop|phor|phem|log|ro|cal|than))/.test(w)) {
      return false;
    }
    return /^[aeiou]/.test(w);
  }

  function classifyFinalSound(wordLow) {
    const w = String(wordLow || '').trim().toLowerCase().replace(/[^a-z']+$/g, '');
    if (!w) return { kind: 'other', stopChar: '', consonantChar: '' };
    const clean = w.replace(/'/g, '');
    if (!clean) return { kind: 'other', stopChar: '', consonantChar: '' };

    // 1. r-linking endings (-r / -re)
    if (clean.length >= 2 && (clean.endsWith('r') || clean.endsWith('re'))) {
      return { kind: 'r', stopChar: '', consonantChar: 'r' };
    }

    // 2. Glide V+V high-confidence vowel endings
    if (SP_GLIDE_W_WORDS.has(clean)) {
      return { kind: 'glide-w', stopChar: '', consonantChar: '' };
    }
    if (SP_GLIDE_J_WORDS.has(clean)) {
      return { kind: 'glide-j', stopChar: '', consonantChar: '' };
    }

    // 3. Explicit vowel-ending -e words
    if (SP_VOWEL_ENDING_E.has(clean)) {
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 4. Silent-t French loanwords -> vowel ending
    if (SP_SILENT_T_WORDS.has(clean)) {
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 5. Silent-gh vowel words (through, high, though, weigh, etc.) vs /f/ -gh (enough, laugh)
    if (clean.endsWith('gh')) {
      if (SP_GH_F_WORDS.has(clean)) return { kind: 'consonant', stopChar: '', consonantChar: 'f' };
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 6. Plain final stop consonant letters (t, d, p, b, k, g) for C+V linking & unreleased stop
    const last = clean[clean.length - 1];
    const last2 = clean.slice(-2);
    if (last === 't' && last2 !== 'th') {
      return { kind: 'stop', stopChar: 't', consonantChar: 't' };
    }
    if (last === 'd') {
      return { kind: 'stop', stopChar: 'd', consonantChar: 'd' };
    }
    if (last === 'p' && last2 !== 'ph') {
      return { kind: 'stop', stopChar: 'p', consonantChar: 'p' };
    }
    if (last === 'b') {
      if (SP_SILENT_B_WORDS.has(clean)) return { kind: 'consonant', stopChar: '', consonantChar: 'm' };
      return { kind: 'stop', stopChar: 'b', consonantChar: 'b' };
    }
    if (last === 'k') {
      return { kind: 'stop', stopChar: 'k', consonantChar: 'k' };
    }
    if (last === 'g') {
      if (last2 === 'ng') return { kind: 'consonant', stopChar: '', consonantChar: 'ng' };
      return { kind: 'stop', stopChar: 'g', consonantChar: 'g' };
    }

    // 7. Silent final -e after a consonant (take, make, have, time, come, live, wide, give, line, etc.)
    if (last === 'e' && clean.length >= 3) {
      if (clean.endsWith('que')) return { kind: 'consonant', stopChar: '', consonantChar: 'k' };
      if (clean.endsWith('gue')) return { kind: 'consonant', stopChar: '', consonantChar: 'g' };
      const prev = clean[clean.length - 2];
      if (/[bcdfghjklmnpqrstvwxz]/.test(prev)) {
        return { kind: 'consonant', stopChar: '', consonantChar: prev };
      }
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 8. Vowel-digraph -w / -y endings (now, day, city, busy, happy) -> vowel sound
    if (last === 'w' || last === 'y' || /[aeiou]/.test(last)) {
      return { kind: 'vowel', stopChar: '', consonantChar: '' };
    }

    // 9. All other consonant endings (f, l, m, n, s, v, x, z, ch, sh, th, ph, etc.)
    return { kind: 'consonant', stopChar: '', consonantChar: last };
  }

  function detectWordVoicing(rawWord, accent) {
    const w = String(rawWord || '').trim();
    const low = w.toLowerCase();
    if (low.length < 3 || !/^[a-z]+(?:'[a-z]+)?$/.test(low)) return null;
    if (SP_SILENT_ST_WORDS.has(low)) return null;

    // 1. Word-initial stressed s-cluster onset voicing
    if (low.startsWith('s')) {
      if (/^str(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'tr', to: 'dr', label: 'tr→dr', title: '清辅音浊化：s后重读音节不送气，tr 听感近 dr' };
      }
      if (/^spr(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'pr', to: 'br', label: 'pr→br', title: '清辅音浊化：s后重读音节不送气，pr 听感近 br' };
      }
      if (/^scr(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'kr', to: 'gr', label: 'kr→gr', title: '清辅音浊化：s后重读音节不送气，cr 听感近 gr' };
      }
      if (/^squ(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，qu 中 k 听感近 g' };
      }
      if (/^sp(?=[aeiouyl])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'p', to: 'b', label: 'p→b', title: '清辅音浊化：s后重读音节不送气，p 听感近 b' };
      }
      if (/^st(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 't', to: 'd', label: 't→d', title: '清辅音浊化：s后重读音节不送气，t 听感近 d' };
      }
      if (/^sk(?=[aeiouy])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，k 听感近 g' };
      }
      if (/^sch(?:ool|olar|em)/.test(low) || (isUsAccent(accent) && /^schedul/.test(low))) {
        return { kind: 's-cluster', start: 1, end: 3, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，ch(/k/) 听感近 g' };
      }
      if (/^sc(?=[aou])/.test(low)) {
        return { kind: 's-cluster', start: 1, end: 2, from: 'k', to: 'g', label: 'k→g', title: '清辅音浊化：s后重读音节不送气，c(/k/) 听感近 g' };
      }
    }

    // 2. Internal stressed s-cluster onset after prefixes/compounds (never word-final -st/-sp/-sk!)
    if (!SP_INTERNAL_S_EXCLUDE.has(low)) {
      for (let i = 0; i < SP_INTERNAL_S_VOICING_RULES.length; i++) {
        const [re, toSound, fromSound] = SP_INTERNAL_S_VOICING_RULES[i];
        const m = low.match(re);
        if (m && m[1]) {
          const targetStart = m[0].length - m[1].length;
          const targetEnd = m[0].length;
          // Guard: must NOT be word-final coda
          if (targetEnd < low.length) {
            return {
              kind: 's-cluster',
              start: targetStart,
              end: targetEnd,
              from: fromSound,
              to: toSound,
              label: `${fromSound}→${toSound}`,
              title: `清辅音浊化：s后重读音节不送气，${fromSound} 听感近 ${toSound}`
            };
          }
        }
      }
    }

    // 3. Accent-aware Flap-T (US English only)
    if (isUsAccent(accent) && Object.prototype.hasOwnProperty.call(SP_FLAP_T_INDEX, low)) {
      const span = SP_FLAP_T_INDEX[low];
      if (Array.isArray(span) && span[1] <= low.length) {
        return {
          kind: 'flap-t',
          start: span[0],
          end: span[1],
          from: low.slice(span[0], span[1]),
          to: 'ɾ',
          label: 't→ɾ',
          title: '美音闪音浊化：元音间轻读 t/d 轻弹近似 d (/ɾ/)'
        };
      }
    }

    return null;
  }

  function _canCrossWordFlapT(wordLow) {
    const w = String(wordLow || '').toLowerCase();
    if (w.length < 2 || !w.endsWith('t')) return false;
    if (SP_SILENT_T_WORDS.has(w)) return false;
    // Preceded by vowel, r (part/sort/start), or silent gh (right/night/light)
    return /(?:[aeiouy]|r|gh)t$/.test(w);
  }

  // ---- Core Connected-Speech Analyzer ----

  function analyzeConnectedSpeech(text, opts) {
    const o = opts || {};
    const rawText = String(text || '');
    const accent = getActivePhoneticAccent(o);
    const usMode = isUsAccent(accent);
    const preserveShadow = Boolean(o.preserveShadowMarkup);

    const tokens = [];
    // Tokenize preserving *stress* markers when preserveShadowMarkup is true
    const re = preserveShadow
      ? /(\*[^*]+\*|[a-zA-Z]+(?:['’][a-zA-Z]+)?|[^a-zA-Z*]+)/g
      : /([a-zA-Z]+(?:['’][a-zA-Z]+)?|[^a-zA-Z]+)/g;

    let match;
    while ((match = re.exec(rawText)) !== null) {
      const seg = match[0];
      if (!seg) continue;
      if (preserveShadow && seg.startsWith('*') && seg.endsWith('*') && seg.length >= 3) {
        const inner = seg.slice(1, -1);
        const subRe = /([a-zA-Z]+(?:['’][a-zA-Z]+)?|[^a-zA-Z]+)/g;
        let sm;
        while ((sm = subRe.exec(inner)) !== null) {
          const s = sm[0];
          if (/^[a-zA-Z]/.test(s)) {
            tokens.push({
              type: 'word',
              raw: s,
              lower: s.replace(/’/g, "'").toLowerCase(),
              stressed: true,
              weakIpa: '',
              voicing: null,
              elidedFinal: null,
              crossFlapEnd: false,
              assimRole: ''
            });
          } else {
            tokens.push({
              type: 'sep',
              raw: s,
              hasPunct: /[.,!?;:—–\-\n/()[\]"]/.test(s),
              isSlash: /\//.test(s),
              junction: null
            });
          }
        }
      } else if (/^[a-zA-Z]/.test(seg)) {
        tokens.push({
          type: 'word',
          raw: seg,
          lower: seg.replace(/’/g, "'").toLowerCase(),
          stressed: false,
          weakIpa: '',
          voicing: null,
          elidedFinal: null,
          crossFlapEnd: false,
          assimRole: ''
        });
      } else {
        tokens.push({
          type: 'sep',
          raw: seg,
          hasPunct: /[.,!?;:—–\n/()[\]"]/.test(seg) || /--/.test(seg),
          isSlash: /\//.test(seg),
          junction: null
        });
      }
    }

    const wordIndices = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type === 'word') wordIndices.push(i);
    }

    const items = {
      links: [],
      weaks: [],
      voicings: [],
      elisions: [],
      assimilations: []
    };

    const summary = {
      linkCount: 0,
      rLinkCount: 0,
      glideCount: 0,
      weakCount: 0,
      voicingCount: 0,
      flapCount: 0,
      elisionCount: 0,
      assimilationCount: 0,
      totalMarks: 0
    };

    // Pass 1: Word-internal voicing (s-cluster + US intervocalic flap-T)
    for (let wi = 0; wi < wordIndices.length; wi++) {
      const tok = tokens[wordIndices[wi]];
      const v = detectWordVoicing(tok.raw, accent);
      if (v) {
        tok.voicing = v;
        if (v.kind === 'flap-t') summary.flapCount++;
        else summary.voicingCount++;
        items.voicings.push({ word: tok.raw, match: tok.raw.slice(v.start, v.end), to: v.to, kind: v.kind });
      }
    }

    // Pass 2: Adjacent word-pair junctions (linking, assimilation, unreleased stops, cross-word US flap-T)
    for (let wi = 0; wi < wordIndices.length - 1; wi++) {
      const idxA = wordIndices[wi];
      const idxB = wordIndices[wi + 1];
      if (idxB !== idxA + 2) continue;
      const sep = tokens[idxA + 1];
      if (!sep || sep.type !== 'sep' || sep.hasPunct || !/^\s+$/.test(sep.raw)) continue;

      const tokA = tokens[idxA];
      const tokB = tokens[idxB];
      const lowA = tokA.lower;
      const lowB = tokB.lower;
      const finA = classifyFinalSound(lowA);
      const nextVowel = startsWithVowelSound(lowB, accent);

      // 2a. Assimilation (t + y -> tʃ, d + y -> dʒ)
      if ((finA.stopChar === 't' || finA.stopChar === 'd') && SP_ASSIM_Y_WORDS.has(lowB)) {
        const isT = finA.stopChar === 't';
        const rule = isT ? 't+y→tʃ' : 'd+y→dʒ';
        sep.junction = {
          kind: isT ? 'assim-ty' : 'assim-dy',
          symbol: '‿',
          label: rule,
          title: isT ? '同化：t + y 自然连读近 /tʃ/' : '同化：d + y 自然连读近 /dʒ/'
        };
        tokA.assimRole = 'end';
        tokB.assimRole = 'start';
        summary.assimilationCount++;
        items.assimilations.push({ from: tokA.raw, to: tokB.raw, rule });
        continue;
      }

      // 2b. Vowel-initial next word -> r-linking, C+V linking (with optional US cross-word flap-T), or V+V glide
      if (nextVowel) {
        if (finA.kind === 'r') {
          sep.junction = {
            kind: 'rlink',
            symbol: '‿',
            label: 'r-连读',
            title: 'r-连读 (词尾 r 与下词元音平滑连读)'
          };
          summary.linkCount++;
          summary.rLinkCount++;
          items.links.push({ from: tokA.raw, to: tokB.raw, kind: 'rlink', symbol: '‿' });
          continue;
        }
        if (finA.kind === 'stop' || finA.kind === 'consonant') {
          const isCrossFlap = _canCrossWordFlapT(lowA);
          if (isCrossFlap && usMode) {
            tokA.crossFlapEnd = true;
            summary.flapCount++;
            items.voicings.push({ word: tokA.raw, match: tokA.raw.slice(-1), to: 'ɾ', kind: 'flap-cross' });
          }
          sep.junction = {
            kind: 'cv',
            symbol: '‿',
            label: '连读',
            title: isCrossFlap && !usMode
              ? '连读 (辅音+元音平滑拼读；美音中此 t 常轻弹为闪音 /ɾ/)'
              : '连读 (辅音+元音平滑拼读)'
          };
          summary.linkCount++;
          items.links.push({ from: tokA.raw, to: tokB.raw, kind: 'cv', symbol: '‿' });
          continue;
        }
        if (finA.kind === 'glide-w' || finA.kind === 'glide-j') {
          const isW = finA.kind === 'glide-w';
          const sym = isW ? '‿ʷ' : '‿ʲ';
          sep.junction = {
            kind: finA.kind,
            symbol: sym,
            label: isW ? 'w-滑音' : 'j-滑音',
            title: isW ? '元音间滑音连读 (微弱 /w/ 过渡)' : '元音间滑音连读 (微弱 /j/ 过渡)'
          };
          summary.linkCount++;
          summary.glideCount++;
          items.links.push({ from: tokA.raw, to: tokB.raw, kind: finA.kind, symbol: sym });
          continue;
        }
      } else {
        // 2c. Consonant-initial next word + Stop-ending word A -> Unreleased Stop / Elision
        if (finA.kind === 'stop' && finA.stopChar && tokA.raw.length >= 2) {
          const nextFirst = lowB[0] || '';
          const sameCons = nextFirst === finA.stopChar ||
            (finA.stopChar === 'k' && nextFirst === 'c' && /^c[aourl]/.test(lowB));
          tokA.elidedFinal = {
            letter: tokA.raw.slice(-1),
            sameConsonant: sameCons,
            title: sameCons
              ? '同辅音合并失爆（前音蓄势、后音合一发出）'
              : '不完全爆破/失爆：舌位到位只做口型不送气'
          };
          summary.elisionCount++;
          items.elisions.push({ word: tokA.raw, letter: tokA.raw.slice(-1), next: tokB.raw, sameConsonant: sameCons });
        }
      }
    }

    // Pass 3: Weak Forms (skip single-word texts, clause/sentence-final positions, ALL-CAPS emphasis, *stressed*)
    if (wordIndices.length > 1) {
      for (let wi = 0; wi < wordIndices.length; wi++) {
        const idx = wordIndices[wi];
        const tok = tokens[idx];
        const low = tok.lower;
        if (!Object.prototype.hasOwnProperty.call(SP_WEAK_FORMS, low)) continue;
        if (tok.stressed) continue;
        // Skip ALL-CAPS emphasis (length >= 2 so sentence-initial "A" is still weak!)
        if (tok.raw.length >= 2 && tok.raw === tok.raw.toUpperCase()) continue;
        // Skip sentence/clause-final position (last word or followed immediately by punctuation / slash)
        if (wi === wordIndices.length - 1) continue;
        const nextSep = tokens[idx + 1];
        if (!nextSep || nextSep.type !== 'sep' || nextSep.hasPunct || nextSep.isSlash) continue;

        let weakIpa = SP_WEAK_FORMS[low];
        const nextTok = tokens[wordIndices[wi + 1]];
        if (nextTok && startsWithVowelSound(nextTok.lower, accent)) {
          if (low === 'the') weakIpa = '/ði/';
          else if (low === 'to') weakIpa = '/tu/';
        }
        tok.weakIpa = weakIpa;
        summary.weakCount++;
        items.weaks.push({ word: tok.raw, ipa: weakIpa });
      }
    }

    summary.totalMarks =
      summary.linkCount +
      summary.weakCount +
      summary.voicingCount +
      summary.flapCount +
      summary.elisionCount +
      summary.assimilationCount;

    return { text: rawText, accent, tokens, summary, items };
  }

  function _renderWordTokenHtml(tok, opts, ctx) {
    const raw = tok.raw;
    const len = raw.length;
    const compact = Boolean(opts && opts.compact);
    const showWeakIpa = Boolean(opts && opts.showWeakIpa && !compact);
    const c = ctx || {};
    const prevWord = c.prevWord || '';
    const nextWord = c.nextWord || '';
    const chunk2 = nextWord ? `${raw} ${nextWord}` : raw;
    const weakChunk = prevWord && nextWord
      ? `${prevWord} ${raw} ${nextWord}`
      : (nextWord ? `${raw} ${nextWord}` : (prevWord ? `${prevWord} ${raw}` : raw));

    // Build character-level spans safely without overlapping ranges
    let innerHtml = '';
    const hasElide = Boolean(tok.elidedFinal && len >= 2);
    const hasCrossFlap = Boolean(tok.crossFlapEnd && len >= 2 && !hasElide);
    const tailReserved = (hasElide || hasCrossFlap) ? 1 : 0;
    const bodyEnd = len - tailReserved;

    if (tok.voicing && tok.voicing.end <= bodyEnd) {
      const v = tok.voicing;
      const before = _spEscHtml(raw.slice(0, v.start));
      const mid = _spEscHtml(raw.slice(v.start, v.end));
      const after = _spEscHtml(raw.slice(v.end, bodyEnd));
      const isFlap = v.kind === 'flap-t';
      const vTag = v.label || (isFlap ? 't→ɾ' : '浊化');
      const vHtml = `<span class="sp-ph-voice${isFlap ? ' is-flap' : ''}" role="button" tabindex="0" data-phon-tip="${_spEscHtml(v.title)}" data-phon-tag="${_spEscHtml(vTag)}" data-phon-kind="${isFlap ? 'flap' : 'voice'}" data-phon-play-text="${_spEscHtml(raw)}" title="${_spEscHtml(v.title)}">${mid}<sub class="sp-ph-sub${isFlap ? ' is-flap' : ''}">→${_spEscHtml(v.to)}</sub></span>`;
      innerHtml = before + vHtml + after;
    } else {
      innerHtml = _spEscHtml(raw.slice(0, bodyEnd));
    }

    if (hasElide) {
      const el = tok.elidedFinal;
      innerHtml += `<span class="sp-ph-elide${el.sameConsonant ? ' is-same' : ''}" role="button" tabindex="0" data-phon-tip="${_spEscHtml(el.title)}" data-phon-tag="失爆 (${_spEscHtml(el.letter)})" data-phon-kind="elide" data-phon-play-text="${_spEscHtml(chunk2)}" title="${_spEscHtml(el.title)}">(${_spEscHtml(el.letter)})</span>`;
    } else if (hasCrossFlap) {
      const ch = _spEscHtml(raw.slice(-1));
      const flapTitle = `美音跨词闪音：元音间 t 连读轻弹近似 d (${raw}→ɾ)`;
      innerHtml += `<span class="sp-ph-voice is-flap" role="button" tabindex="0" data-phon-tip="${_spEscHtml(flapTitle)}" data-phon-tag="t→ɾ" data-phon-kind="flap" data-phon-play-text="${_spEscHtml(chunk2)}" title="${_spEscHtml(flapTitle)}">${ch}<sub class="sp-ph-sub is-flap">→ɾ</sub></span>`;
    }

    if (tok.assimRole === 'end' && !hasElide && !hasCrossFlap) {
      innerHtml = `<span class="sp-ph-assim-word">${innerHtml}</span>`;
    }

    if (tok.weakIpa) {
      const tip = `弱读 ${tok.weakIpa}（轻快带过，不重读）`;
      const subIpa = showWeakIpa ? `<sub class="sp-ph-weak-ipa">${_spEscHtml(tok.weakIpa)}</sub>` : '';
      innerHtml = `<span class="sp-ph-weak" role="button" tabindex="0" data-phon-tip="${_spEscHtml(tip)}" data-phon-tag="弱读 ${_spEscHtml(tok.weakIpa)}" data-phon-kind="weak" data-phon-play-text="${_spEscHtml(weakChunk)}" title="${_spEscHtml(tip)}">${innerHtml}${subIpa}</span>`;
    }

    if (tok.personalFocus) {
      const pf = tok.personalFocus;
      const pfPlay = pf.speakText || raw;
      const pfTip = pf.tip || `个人发音诊所重点词：注意「${pfPlay}」的清晰发音与节奏`;
      const pfTag = pf.ipa ? `🩺 个人纠音 ${pf.ipa}` : '🩺 个人纠音';
      innerHtml = `<span class="sp-ph-personal" role="button" tabindex="0" data-phon-tip="${_spEscHtml(pfTip)}" data-phon-tag="${_spEscHtml(pfTag)}" data-phon-kind="personal" data-phon-play-text="${_spEscHtml(pfPlay)}" title="${_spEscHtml(pfTip)}">${innerHtml}</span>`;
    }

    if (tok.stressed && opts && opts.preserveShadowMarkup) {
      innerHtml = `<u class="sp-stress">${innerHtml}</u>`;
    }

    return innerHtml;
  }

  // ---- Personal Pronunciation Clinic Collector & Target Extractor ----

  const SP_HIGH_VALUE_WEAK_SET = new Set(['to', 'of', 'for', 'and']);
  const SP_CLINIC_SKIP_SINGLE_WORDS = new Set([
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with',
    'as', 'and', 'or', 'but', 'if', 'so', 'it', 'its', 'my', 'your', 'his', 'her',
    'our', 'their', 'i', 'we', 'you', 'he', 'she', 'they', 'me', 'him', 'us', 'them',
    'is', 'am', 'are', 'was', 'were', 'be', 'do', 'does', 'did', 'up', 'vs', 'versus'
  ]);

  function _cleanSpeakableClinicSegment(seg) {
    let s = String(seg || '');
    s = s.replace(/[`*_~]/g, '');
    s = s.replace(/\/[^/\n]{1,64}\//g, ' ');
    s = s.replace(/[（(][^）)\n]{1,48}[）)]/g, m => {
      // Keep single-letter elided stop like lo(t) -> lot or (d) inside an English word
      const inner = m.slice(1, -1).trim();
      if (/^[a-zA-Z]{1,2}$/.test(inner)) return inner;
      return ' ';
    });
    s = s.replace(/‿[ʷʲ]?/g, ' ');
    s = s.replace(/→[^\s,.;:!?]+/g, '');
    s = s.replace(/[^\x00-\x7F]+/g, ' ');
    s = s.replace(/['’]/g, "'");
    s = s.replace(/[^a-zA-Z0-9'\-\s]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function _extractClinicTargetsAndSpeak(rawHead, explicitIpa) {
    const head = String(rawHead || '').trim();
    if (!head) return { title: '', speakText: '', ipa: explicitIpa || '', targets: [] };

    // Extract IPA slashes from head if not explicitly given
    let ipa = String(explicitIpa || '').trim();
    if (!ipa) {
      const ipaMatches = head.match(/\/[^/\n]{1,48}\//g) || [];
      const cleanIpas = ipaMatches.filter(m => !/^\/[0-9\s]+\/$/.test(m));
      if (cleanIpas.length) ipa = cleanIpas.slice(0, 2).join(' · ');
    }

    // Remove parenthetical Chinese/note explanations & IPA slashes before splitting target phrases
    const stripped = head
      .replace(/\/[^/\n]{1,64}\//g, ' ')
      .replace(/（[^）\n]*）/g, ' ')
      .replace(/\((?![a-zA-Z]{1,2}\))[^)\n]*\)/g, ' ')
      .replace(/[`*_]/g, '');

    // Split multiple targets joined by &, 与, 、, ;, ；, or contrast vs / vs. / /
    const rawParts = stripped.split(/\s*(?:&|与|和|、|；|;|\bvs\.?\b)\s*/i);
    const phrases = [];
    const seenPhrase = new Set();
    for (let i = 0; i < rawParts.length; i++) {
      const clean = _cleanSpeakableClinicSegment(rawParts[i]);
      if (!clean || !/[a-zA-Z]{2,}/.test(clean)) continue;
      // Ignore pure placeholder templates
      if (/^(?:ipa|example)$/i.test(clean)) continue;
      const low = clean.toLowerCase();
      if (seenPhrase.has(low)) continue;
      seenPhrase.add(low);
      phrases.push(clean);
    }

    if (!phrases.length) {
      const fallbackEn = _cleanSpeakableClinicSegment(head);
      if (fallbackEn && /[a-zA-Z]{2,}/.test(fallbackEn)) phrases.push(fallbackEn);
    }
    if (!phrases.length) return { title: '', speakText: '', ipa, targets: [] };

    const isContrast = /\bvs\.?\b/i.test(stripped) && phrases.length >= 2;
    const title = isContrast
      ? `${phrases[0]} vs ${phrases[1]}${phrases.length > 2 ? ` · ${phrases.slice(2).join(' · ')}` : ''}`
      : phrases.slice(0, 3).join(' · ');
    const speakText = phrases.slice(0, 3).join(', ');

    const targetSet = new Set();
    phrases.forEach(ph => {
      const lowPh = ph.toLowerCase();
      targetSet.add(lowPh);
      const words = lowPh.match(/[a-z]+(?:'[a-z]+)?/g) || [];
      if (words.length === 1) {
        if (words[0].length >= 2) targetSet.add(words[0]);
      } else {
        words.forEach(w => {
          if (w.length >= 4 && !SP_CLINIC_SKIP_SINGLE_WORDS.has(w)) {
            targetSet.add(w);
          }
        });
      }
    });

    return {
      title,
      speakText,
      ipa,
      targets: Array.from(targetSet)
    };
  }

  function _parseSinglePronunciationFix(entry, meta) {
    if (!entry) return null;
    const m = meta || {};
    let title = '';
    let speakText = '';
    let ipa = '';
    let tip = '';
    let raw = '';
    let targets = [];

    if (typeof entry === 'string') {
      raw = entry.trim();
      if (!raw) return null;
      // Skip prompt-template placeholder string if ever stored accidentally
      if (raw.includes('纠音词 /IPA/ 与语流标注')) return null;

      // Split head vs tip on first Chinese/English colon or em/en-dash separator
      let head = raw;
      let body = '';
      const sepMatch = raw.match(/^(.{2,160}?)(?:\s*[—–]\s*|[：:]\s*|\s+-\s+)(.+)$/);
      if (sepMatch) {
        head = sepMatch[1].trim();
        body = sepMatch[2].trim();
      } else {
        // Fallback: split before first CJK character if English prefix exists
        const cjkIdx = raw.search(/[\u4e00-\u9fff]/);
        if (cjkIdx > 2) {
          head = raw.slice(0, cjkIdx).trim();
          body = raw.slice(cjkIdx).trim();
        }
      }
      // Capture parenthetical category note from head into tip prefix when helpful
      const parenMatch = head.match(/（([^）]{1,40})）/);
      const parsed = _extractClinicTargetsAndSpeak(head, '');
      title = parsed.title;
      speakText = parsed.speakText;
      ipa = parsed.ipa;
      targets = parsed.targets;
      if (!speakText && body) {
        const bodyParsed = _extractClinicTargetsAndSpeak(body, '');
        title = title || bodyParsed.title;
        speakText = bodyParsed.speakText;
        ipa = ipa || bodyParsed.ipa;
        targets = bodyParsed.targets;
      }
      if (!ipa && body) {
        const bIpa = body.match(/\/[^/\n]{1,40}\//);
        if (bIpa) ipa = bIpa[0];
      }
      const catTag = parenMatch ? `【${parenMatch[1].trim()}】` : '';
      tip = (catTag && body && !body.includes(parenMatch[1].trim()))
        ? `${catTag}${body}`
        : (body || raw);
    } else if (typeof entry === 'object') {
      const rawTarget = String(entry.target || entry.phrase || entry.word || entry.title || entry.contrast || '').trim();
      const rawSpeak = String(entry.speakText || entry.speak || '').trim();
      const rawIpa = String(entry.ipa || entry.phonetic || '').trim();
      const issue = String(entry.issue || entry.problem || '').trim();
      const advice = String(entry.tip || entry.fix || entry.advice || entry.note || entry.detail || '').trim();
      raw = rawTarget ? `${rawTarget}${advice ? ` — ${advice}` : ''}` : JSON.stringify(entry);
      const parsed = _extractClinicTargetsAndSpeak(rawTarget || rawSpeak, rawIpa);
      title = parsed.title || rawTarget || rawSpeak;
      speakText = rawSpeak ? _cleanSpeakableClinicSegment(rawSpeak) : parsed.speakText;
      ipa = parsed.ipa || rawIpa;
      targets = parsed.targets;
      if (!targets.length && speakText) {
        const p2 = _extractClinicTargetsAndSpeak(speakText, ipa);
        targets = p2.targets;
      }
      tip = [issue, advice].filter(Boolean).join(' · ') || title;
    } else {
      return null;
    }

    if (!speakText || !/[a-zA-Z]{2,}/.test(speakText)) return null;
    const normKey = speakText.toLowerCase().replace(/\s+/g, ' ').trim();
    return {
      id: `clinic:${normKey}`,
      title: title || speakText,
      speakText,
      ipa: ipa || '',
      tip: String(tip || '').trim(),
      raw,
      targets,
      noteId: String(m.noteId || ''),
      slotKey: String(m.slotKey || m.noteId || ''),
      updatedAt: String(m.updatedAt || '')
    };
  }

  function collectPersonalPronunciationClinic(data) {
    const d = data !== undefined
      ? data
      : (typeof getMergedData === 'function'
        ? getMergedData()
        : (typeof localState !== 'undefined' ? localState : null));
    if (!d || typeof d !== 'object') return [];
    const nmMap = (d.noteMemory && typeof d.noteMemory === 'object') ? d.noteMemory : {};
    const noteIds = Object.keys(nmMap);
    const srsMap = (d.srs && typeof d.srs === 'object') ? d.srs : {};
    const srsKeys = Object.keys(srsMap);
    if (!noteIds.length && !srsKeys.length) return [];

    const candidates = [];
    let seq = 0;

    const pushFromFeedback = (fb, noteId, slotKey, fallbackTs, isSlotSpecific) => {
      if (!fb || typeof fb !== 'object') return;
      const fixes = Array.isArray(fb.pronunciationFixes) ? fb.pronunciationFixes : [];
      if (!fixes.length) return;
      const updatedAt = String(fb.importedAt || fb.updatedAt || fallbackTs || '').trim();
      for (let i = 0; i < fixes.length; i++) {
        const parsed = _parseSinglePronunciationFix(fixes[i], {
          noteId,
          slotKey: slotKey || fb.slotKey || noteId,
          updatedAt
        });
        if (!parsed) continue;
        if (typeof isClinicItemMastered === 'function' && isClinicItemMastered(parsed.id, d)) continue;
        parsed._isSlot = Boolean(isSlotSpecific);
        parsed._isSrsWeak = false;
        parsed._weakCount = 0;
        parsed._seq = seq++;
        candidates.push(parsed);
      }
    };

    for (let ni = 0; ni < noteIds.length; ni++) {
      const noteId = noteIds[ni];
      const nm = nmMap[noteId];
      if (!nm || typeof nm !== 'object') continue;
      const fallbackTs = String(nm.updatedAt || '').trim();

      if (nm.examinerFeedbackBySlot && typeof nm.examinerFeedbackBySlot === 'object') {
        const slotKeys = Object.keys(nm.examinerFeedbackBySlot);
        for (let si = 0; si < slotKeys.length; si++) {
          const sk = slotKeys[si];
          pushFromFeedback(nm.examinerFeedbackBySlot[sk], noteId, sk, fallbackTs, true);
        }
      }
      if (nm.examinerFeedback && typeof nm.examinerFeedback === 'object') {
        pushFromFeedback(nm.examinerFeedback, noteId, nm.examinerFeedback.slotKey || noteId, fallbackTs, false);
      }
    }

    // Feed Speaking SRS items flagged with pronWeakCount > 0 (from Echo assessment / 略生硬 self-rating)
    for (let si = 0; si < srsKeys.length; si++) {
      const sk = srsKeys[si];
      const rec = srsMap[sk];
      if (!rec || typeof rec !== 'object') continue;
      const isSp = rec.mod === 'speaking' || String(sk).startsWith('speaking::');
      if (!isSp) continue;
      const pwCnt = Math.max(0, Math.round(Number(rec.pronWeakCount) || 0));
      if (pwCnt <= 0) continue;
      const rawWord = String(rec.w || (String(sk).includes('::') ? String(sk).split('::').slice(1).join('::') : sk) || '').trim();
      if (!rawWord) continue;
      const cleanSpeak = (typeof formatPhraseForTts === 'function' ? (formatPhraseForTts(rawWord) || rawWord) : rawWord).trim();
      if (!cleanSpeak || !/[A-Za-z]/.test(cleanSpeak)) continue;
      const ipaVal = (typeof lookupSpeakingIpa === 'function' ? (lookupSpeakingIpa(rawWord) || '') : '');
      const wordToks = (cleanSpeak.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || []).filter(w => w.length >= 2);
      const safeId = `srs-pron-${rawWord.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || seq}`;
      candidates.push({
        id: safeId,
        title: rawWord,
        speakText: cleanSpeak,
        ipa: ipaVal,
        tip: `Echo 跟读待打磨 ×${pwCnt} · 建议慢听原声并做 A/B 对听纠音`,
        raw: rawWord,
        targets: Array.from(new Set(wordToks)).slice(0, 5),
        noteId: '',
        slotKey: 'echo-clinic',
        updatedAt: String(rec.updatedAt || rec.updated || '').trim(),
        pronWeakCount: pwCnt,
        source: 'srs_pron_weak',
        _isSlot: false,
        _isSrsWeak: true,
        _weakCount: pwCnt,
        _seq: seq++
      });
    }

    if (!candidates.length) return [];

    // Sort: explicit examiner pronunciationFixes newest-first, followed by SRS pronWeakCount items (highest weak count / newest first)
    candidates.sort((a, b) => {
      if (a._isSrsWeak !== b._isSrsWeak) return a._isSrsWeak ? 1 : -1;
      if (a._isSrsWeak && b._isSrsWeak && b._weakCount !== a._weakCount) return b._weakCount - a._weakCount;
      if (b.updatedAt !== a.updatedAt) return b.updatedAt.localeCompare(a.updatedAt);
      if (a._isSlot !== b._isSlot) return a._isSlot ? -1 : 1;
      return a._seq - b._seq;
    });

    // Dedupe by normalized speakText / title keeping newest entry (examiner fix wins if both exist)
    const deduped = [];
    const seen = new Map();
    for (let i = 0; i < candidates.length; i++) {
      const it = candidates[i];
      const key = it.speakText.toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
      if (!key) continue;
      if (seen.has(key)) {
        const existing = seen.get(key);
        if (it.pronWeakCount && (!existing.pronWeakCount || it.pronWeakCount > existing.pronWeakCount)) {
          existing.pronWeakCount = it.pronWeakCount;
        }
        continue;
      }
      const entry = {
        id: it.id,
        title: it.title,
        speakText: it.speakText,
        ipa: it.ipa,
        tip: it.tip,
        raw: it.raw,
        targets: it.targets,
        noteId: it.noteId,
        slotKey: it.slotKey,
        updatedAt: it.updatedAt,
        ...(it.pronWeakCount ? { pronWeakCount: it.pronWeakCount } : {}),
        ...(it.source ? { source: it.source } : {})
      };
      seen.set(key, entry);
      deduped.push(entry);
    }
    return deduped;
  }

  function getPersonalPronunciationTargetWords(data) {
    const clinic = collectPersonalPronunciationClinic(data);
    const out = new Set();
    for (let i = 0; i < clinic.length; i++) {
      const it = clinic[i];
      if (Array.isArray(it.targets)) {
        for (let ti = 0; ti < it.targets.length; ti++) {
          const t = String(it.targets[ti] || '').trim().toLowerCase();
          if (t) out.add(t);
        }
      }
    }
    return out;
  }

  function _normalizePersonalTargetsSet(rawTargets, dataOpt) {
    if (rawTargets === false) return new Set();
    if (rawTargets instanceof Set) {
      const s = new Set();
      rawTargets.forEach(v => {
        const norm = String(v || '').trim().toLowerCase();
        if (norm) s.add(norm);
      });
      return s;
    }
    if (Array.isArray(rawTargets)) {
      const s = new Set();
      rawTargets.forEach(v => {
        const norm = String(v || '').trim().toLowerCase();
        if (norm) s.add(norm);
      });
      return s;
    }
    if (dataOpt === false) return new Set();
    return getPersonalPronunciationTargetWords(dataOpt);
  }

  function _applyFocusTierPruning(analysis, opts) {
    const tokens = analysis.tokens;
    const o = opts || {};
    const maxPerSent = Math.min(3, Math.max(1, Number(o.maxFocusMarks) || 3));
    const personalSet = _normalizePersonalTargetsSet(o.personalTargets, o.data);

    // Build lookup of personal multi-word phrases + optional clinic tip/IPA map
    const personalPhrases = [];
    personalSet.forEach(entry => {
      if (entry.includes(' ')) {
        const parts = entry.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) personalPhrases.push({ phrase: entry, parts });
      }
    });
    const clinicMetaByTarget = new Map();
    if (personalSet.size > 0 && o.data !== false && o.personalTargets !== false) {
      const clinicList = collectPersonalPronunciationClinic(o.data);
      for (let ci = 0; ci < clinicList.length; ci++) {
        const item = clinicList[ci];
        const ts = Array.isArray(item.targets) ? item.targets : [];
        for (let ti = 0; ti < ts.length; ti++) {
          const k = String(ts[ti] || '').trim().toLowerCase();
          if (k && !clinicMetaByTarget.has(k)) {
            clinicMetaByTarget.set(k, item);
          }
        }
      }
    }

    // Partition tokens into sentence ranges delimited by sentence-ending punctuation
    const sentences = [];
    let curStart = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.type === 'sep' && /[.!?;\n]/.test(tok.raw)) {
        sentences.push([curStart, i]);
        curStart = i + 1;
      }
    }
    if (curStart < tokens.length) sentences.push([curStart, tokens.length - 1]);

    for (let si = 0; si < sentences.length; si++) {
      const [sStart, sEnd] = sentences[si];
      const sentWordIdxs = [];
      for (let i = sStart; i <= sEnd; i++) {
        if (tokens[i].type === 'word') sentWordIdxs.push(i);
      }

      // Mark tokens matching personal pronunciation traps (multi-word phrases & single words)
      const personalWordMeta = new Map(); // tokIdx -> { phrase }
      const personalSepSet = new Set();   // sepIdx inside matched personal phrase
      if (personalSet.size > 0) {
        // Multi-word phrase matches first
        for (let pi = 0; pi < personalPhrases.length; pi++) {
          const pp = personalPhrases[pi];
          const plen = pp.parts.length;
          for (let wi = 0; wi <= sentWordIdxs.length - plen; wi++) {
            let ok = true;
            for (let k = 0; k < plen; k++) {
              if (tokens[sentWordIdxs[wi + k]].lower !== pp.parts[k]) {
                ok = false;
                break;
              }
            }
            if (ok) {
              for (let k = 0; k < plen; k++) {
                const tIdx = sentWordIdxs[wi + k];
                if (!personalWordMeta.has(tIdx)) personalWordMeta.set(tIdx, { phrase: pp.phrase });
                if (k < plen - 1) {
                  const nextIdx = sentWordIdxs[wi + k + 1];
                  if (nextIdx === tIdx + 2) personalSepSet.add(tIdx + 1);
                }
              }
            }
          }
        }
        // Single-word matches
        for (let wi = 0; wi < sentWordIdxs.length; wi++) {
          const tIdx = sentWordIdxs[wi];
          const low = tokens[tIdx].lower;
          if (personalSet.has(low) && !personalWordMeta.has(tIdx)) {
            personalWordMeta.set(tIdx, { phrase: tokens[tIdx].raw });
          }
        }
      }

      // Gather all candidate marks inside this sentence
      const candidates = [];
      const seenPersonalPhrasesInSent = new Set();

      for (let i = sStart; i <= sEnd; i++) {
        const tok = tokens[i];
        if (tok.type === 'word') {
          const pMeta = personalWordMeta.get(i);

          if (pMeta) {
            const pKey = pMeta.phrase.toLowerCase();
            if (!seenPersonalPhrasesInSent.has(pKey)) {
              seenPersonalPhrasesInSent.add(pKey);
              const cInfo = clinicMetaByTarget.get(pKey) || clinicMetaByTarget.get(tok.lower) || null;
              const ipaVal = (cInfo && cInfo.ipa) || lookupSpeakingIpa(tok.lower, { accent: analysis.accent });
              const speakVal = (cInfo && cInfo.speakText) || pMeta.phrase;
              const tipVal = (cInfo && cInfo.tip)
                ? cInfo.tip
                : `个人发音诊所重点：注意「${pMeta.phrase}」${ipaVal ? ` ${ipaVal}` : ''} 的准确发声与节奏`;
              candidates.push({
                kind: 'personal',
                tokIdx: i,
                score: 106,
                pos: i,
                personalPayload: {
                  word: tok.raw,
                  speakText: speakVal,
                  ipa: ipaVal,
                  tip: tipVal
                }
              });
            }
          }
          if (tok.voicing) {
            candidates.push({
              kind: 'voicing',
              tokIdx: i,
              score: pMeta ? 102 : (tok.voicing.kind === 's-cluster' ? 66 : 62),
              pos: i
            });
          }
          if (tok.crossFlapEnd) {
            candidates.push({
              kind: 'crossFlap',
              tokIdx: i,
              score: pMeta ? 101 : 60,
              pos: i
            });
          }
          if (tok.elidedFinal) {
            candidates.push({
              kind: 'elide',
              tokIdx: i,
              score: pMeta ? 103 : (tok.elidedFinal.sameConsonant ? 68 : 64),
              pos: i
            });
          }
          if (tok.weakIpa) {
            const isHighVal = SP_HIGH_VALUE_WEAK_SET.has(tok.lower);
            candidates.push({
              kind: 'weak',
              tokIdx: i,
              score: pMeta ? 101 : (isHighVal ? 74 : 40),
              pos: i
            });
          }
        } else if (tok.type === 'sep' && tok.junction) {
          const j = tok.junction;
          const isPersonalJunc = personalSepSet.has(i) || personalWordMeta.has(i - 1) || personalWordMeta.has(i + 1);
          let baseScore = 36;
          if (j.kind === 'assim-ty' || j.kind === 'assim-dy') baseScore = 72;
          else if (j.kind === 'cv' || j.kind === 'rlink') baseScore = 70;
          else if (j.kind === 'glide-w' || j.kind === 'glide-j') baseScore = 38;
          candidates.push({
            kind: 'junction',
            tokIdx: i,
            score: isPersonalJunc ? 104 : baseScore,
            pos: i
          });
        }
      }

      // Pick top maxPerSent marks (<= 3 per sentence), avoiding double-marking the exact same token
      candidates.sort((a, b) => (b.score - a.score) || (a.pos - b.pos));
      const kept = [];
      const usedTokIdx = new Set();
      for (let ci = 0; ci < candidates.length && kept.length < maxPerSent; ci++) {
        const c = candidates[ci];
        if (usedTokIdx.has(c.tokIdx)) continue;
        usedTokIdx.add(c.tokIdx);
        kept.push(c);
      }

      const keepKeySet = new Set(kept.map(c => `${c.tokIdx}:${c.kind}`));
      const personalKeepMap = new Map();
      kept.forEach(c => {
        if (c.kind === 'personal' && c.personalPayload) {
          personalKeepMap.set(c.tokIdx, c.personalPayload);
        }
      });

      // Prune all non-selected marks in this sentence
      for (let i = sStart; i <= sEnd; i++) {
        const tok = tokens[i];
        if (tok.type === 'word') {
          if (!keepKeySet.has(`${i}:voicing`)) tok.voicing = null;
          if (!keepKeySet.has(`${i}:crossFlap`)) tok.crossFlapEnd = false;
          if (!keepKeySet.has(`${i}:elide`)) tok.elidedFinal = null;
          if (!keepKeySet.has(`${i}:weak`)) tok.weakIpa = '';
          if (personalKeepMap.has(i)) tok.personalFocus = personalKeepMap.get(i);
        } else if (tok.type === 'sep' && tok.junction) {
          if (!keepKeySet.has(`${i}:junction`)) {
            tok.junction = null;
            if (i > sStart && tokens[i - 1] && tokens[i - 1].type === 'word') tokens[i - 1].assimRole = '';
            if (i < sEnd && tokens[i + 1] && tokens[i + 1].type === 'word') tokens[i + 1].assimRole = '';
          }
        }
      }
    }
  }

  function renderConnectedSpeechHtml(text, opts) {
    const o = opts || {};
    const mode = (o.mode === 'clean' || o.mode === 'focus' || o.mode === 'full') ? o.mode : 'full';
    const analysis = analyzeConnectedSpeech(text, o);

    if (mode === 'clean') {
      const cleanParts = [];
      for (let i = 0; i < analysis.tokens.length; i++) {
        const tok = analysis.tokens[i];
        if (tok.type === 'word') {
          const esc = _spEscHtml(tok.raw);
          cleanParts.push(tok.stressed && o.preserveShadowMarkup ? `<u class="sp-stress">${esc}</u>` : esc);
        } else if (o.preserveShadowMarkup && tok.isSlash) {
          cleanParts.push(_spEscHtml(tok.raw).replace(/\s*\/\s*/g, ' <span class="sp-slash">/</span> '));
        } else {
          cleanParts.push(_spEscHtml(tok.raw));
        }
      }
      return cleanParts.join('');
    }

    if (mode === 'focus') {
      _applyFocusTierPruning(analysis, o);
    }

    // Precompute neighbor word map for natural 0.85x tap-to-play audio chunks
    const tokens = analysis.tokens;
    const prevWordAt = new Array(tokens.length).fill('');
    const nextWordAt = new Array(tokens.length).fill('');
    let lastW = '';
    for (let i = 0; i < tokens.length; i++) {
      prevWordAt[i] = lastW;
      if (tokens[i].type === 'word') lastW = tokens[i].raw;
      else if (tokens[i].hasPunct) lastW = '';
    }
    let nextW = '';
    for (let i = tokens.length - 1; i >= 0; i--) {
      nextWordAt[i] = nextW;
      if (tokens[i].type === 'word') nextW = tokens[i].raw;
      else if (tokens[i].hasPunct) nextW = '';
    }

    const parts = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.type === 'word') {
        parts.push(_renderWordTokenHtml(tok, o, { prevWord: prevWordAt[i], nextWord: nextWordAt[i] }));
      } else if (tok.junction) {
        const j = tok.junction;
        const pairText = [prevWordAt[i], nextWordAt[i]].filter(Boolean).join(' ');
        const playAttr = pairText ? ` data-phon-play-text="${_spEscHtml(pairText)}"` : '';
        if (j.kind === 'assim-ty' || j.kind === 'assim-dy') {
          parts.push(`<span class="sp-ph-assim" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="同化 ${_spEscHtml(j.label)}" data-phon-kind="assim"${playAttr} title="${_spEscHtml(j.title)}">‿<sub class="sp-ph-sub is-assim">${_spEscHtml(j.label)}</sub></span><wbr>`);
        } else if (j.kind === 'glide-w' || j.kind === 'glide-j') {
          parts.push(`<span class="sp-ph-link is-glide" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="${_spEscHtml(j.label)}" data-phon-kind="glide"${playAttr} title="${_spEscHtml(j.title)}">${_spEscHtml(j.symbol)}</span><wbr>`);
        } else if (j.kind === 'rlink') {
          parts.push(`<span class="sp-ph-link is-rlink" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="${_spEscHtml(j.label)}" data-phon-kind="link"${playAttr} title="${_spEscHtml(j.title)}">‿</span><wbr>`);
        } else {
          parts.push(`<span class="sp-ph-link" role="button" tabindex="0" data-phon-tip="${_spEscHtml(j.title)}" data-phon-tag="${_spEscHtml(j.label)}" data-phon-kind="link"${playAttr} title="${_spEscHtml(j.title)}">‿</span><wbr>`);
        }
      } else if (o.preserveShadowMarkup && tok.isSlash) {
        parts.push(_spEscHtml(tok.raw).replace(/\s*\/\s*/g, ' <span class="sp-slash">/</span> '));
      } else {
        parts.push(_spEscHtml(tok.raw));
      }
    }
    return parts.join('');
  }

  // ---- Universal Legend Bar ----

  function renderSpeakingPhoneticLegendHtml(opts) {
    const o = opts || {};
    const accent = getActivePhoneticAccent(o);
    const us = isUsAccent(accent);
    const compactCls = o.compact ? ' is-compact' : '';
    const mkLeg = (tip, tag, kind, symCls, symTxt, labelTxt) =>
      `<span class="sp-leg-item" role="button" tabindex="0" data-phon-tip="${_spEscHtml(tip)}" data-phon-tag="${_spEscHtml(tag)}" data-phon-kind="${_spEscHtml(kind)}" title="${_spEscHtml(tip)}"><span class="sp-leg-sym ${symCls}">${symTxt}</span>${labelTxt}</span>`;
    const items = [
      mkLeg('主重音符号', 'ˈ 重音', 'ipa', 'is-ipa', 'ˈ', '重音'),
      mkLeg('国际音标（牛津离线词典优先）', '/IPA/ 音标', 'ipa', 'is-ipa', '/IPA/', '音标'),
      mkLeg('辅音+元音 / r-连读 / 滑音连读', '‿ 连读', 'link', 'is-link', '‿', '连读'),
      mkLeg('功能词轻快带过不重读', '弱读 /ə/', 'weak', 'is-weak', '灰字', '弱读/ə/'),
      mkLeg(us ? 's后清辅音不送气浊化 + 美音元音间闪音 t→ɾ' : 's后重读清辅音不送气浊化（如 st→sd, sp→sb, sk→sg）', us ? 't→d/ɾ 浊化/闪音' : 't→d 浊化', 'voice', 'is-voice', us ? 't→d/ɾ' : 't→d', us ? '浊化/闪音' : '浊化'),
      mkLeg('爆破音遇辅音只做口型不送气', '(t) 失爆', 'elide', 'is-elide', '(t)', '失爆'),
      mkLeg('t+y→tʃ / d+y→dʒ 自然同化', 't+y→tʃ 同化', 'assim', 'is-assim', 't+y→tʃ', '同化')
    ];
    if (o.includePause !== false) {
      items.push(mkLeg('意群自然换气停顿', '/ 停顿', 'link', 'is-slash', '/', '停顿'));
    }
    return `<div class="sp-ph-legend${compactCls}" role="note" aria-label="通识语音标注图例">${items.join('<span class="sp-leg-dot">·</span>')}</div>`;
  }

  // ---- Key Pronunciation Word Extractor & Clickable IPA Chips ----

  function _collectRawStrings(textOrItems) {
    const out = [];
    const walk = x => {
      if (!x) return;
      if (typeof x === 'string') {
        out.push(x);
      } else if (Array.isArray(x)) {
        for (let i = 0; i < x.length; i++) walk(x[i]);
      } else if (typeof x === 'object') {
        if (typeof x.phrase === 'string') out.push(x.phrase);
        if (typeof x.w === 'string') out.push(x.w);
        if (typeof x.text === 'string') out.push(x.text);
      }
    };
    walk(textOrItems);
    return out;
  }

  function extractKeyPronunciationWords(textOrItems, maxCount, opts) {
    const limit = Math.max(1, Number(maxCount) || 6);
    const accent = getActivePhoneticAccent(opts);
    const texts = _collectRawStrings(textOrItems);
    if (!texts.length) return [];

    const full = texts.join(' ');
    const rawWords = full.match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g) || [];
    if (!rawWords.length) return [];

    const buildCandidates = strictStop => {
      const seen = new Map();
      let order = 0;
      for (let i = 0; i < rawWords.length; i++) {
        const wRaw = rawWords[i];
        const low = wRaw.replace(/’/g, "'").toLowerCase();
        if (low.length < 2) continue;
        if (strictStop && SP_IPA_STOP_WORDS.has(low)) continue;
        if (!strictStop && SP_PURE_FUNC_WORDS.has(low)) continue;
        if (low.includes("'")) continue;
        if (seen.has(low)) continue;

        const ipaMeta = lookupSpeakingIpaMeta(low, { accent });
        const voicing = detectWordVoicing(wRaw, accent);
        let score = 0;
        if (voicing && voicing.kind === 's-cluster') score += 4;
        else if (voicing && voicing.kind === 'flap-t') score += 2;
        if (SP_TRICKY_IPA_SET.has(low)) score += 3;
        if (low.length >= 8) score += 3;
        else if (low.length >= 6) score += 2;
        else if (low.length >= 4) score += 1;
        if (ipaMeta.ipa) score += 1;

        seen.set(low, {
          word: low,
          lower: low,
          ipa: ipaMeta.ipa,
          source: ipaMeta.source,
          voicing,
          score,
          order: order++
        });
      }
      const arr = Array.from(seen.values());
      arr.sort((a, b) => (b.score - a.score) || (a.order - b.order));
      return arr.slice(0, limit);
    };

    const primary = buildCandidates(true);
    if (primary.length > 0) return primary;
    return buildCandidates(false);
  }

  function renderSpeakingIpaChipsHtml(textOrItems, opts) {
    const o = opts || {};
    const variant = o.variant || 'glossary'; // 'glossary' | 'inline' | 'flash' | 'preview'
    const maxCount = Number(o.maxCount) || (variant === 'glossary' ? 10 : (variant === 'flash' ? 4 : 3));
    const accent = getActivePhoneticAccent(o);
    const words = extractKeyPronunciationWords(textOrItems, maxCount, { accent });
    if (!words.length) return '';

    const hasVisible = words.some(it => Boolean(it.ipa));

    if (variant === 'inline' || variant === 'preview') {
      const tokensHtml = words.map(it => {
        const pendingCls = it.ipa ? '' : ' is-pending';
        return `<span class="sp-ipa-token${pendingCls}" data-ipa-word="${_spEscHtml(it.lower)}" data-ipa-src="${_spEscHtml(it.source)}" data-speak-word="${_spEscHtml(it.lower)}" title="点击朗读 ${_spEscHtml(it.lower)}"><span class="sp-ipa-w">${_spEscHtml(it.word)}</span> <span class="sp-ipa-val">${_spEscHtml(it.ipa)}</span></span>`;
      }).join('');
      const cls = variant === 'preview' ? 'sp-preview-ipa-line' : 'sp-chip-ipa-line';
      return `<div class="${cls}${hasVisible ? '' : ' is-empty'}">${tokensHtml}</div>`;
    }

    const chipsHtml = words.map(it => {
      const pendingCls = it.ipa ? '' : ' is-pending';
      const vBadge = it.voicing ? `<span class="sp-ipa-vbadge${it.voicing.kind === 'flap-t' ? ' is-flap' : ''}" title="${_spEscHtml(it.voicing.title)}">${_spEscHtml(it.voicing.label)}</span>` : '';
      return `<button type="button" class="sp-ipa-chip${pendingCls}" data-ipa-word="${_spEscHtml(it.lower)}" data-ipa-src="${_spEscHtml(it.source)}" data-speak-word="${_spEscHtml(it.lower)}" title="点击朗读 ${_spEscHtml(it.lower)}${it.voicing ? ` · ${it.voicing.title}` : ''}"><span class="sp-ipa-chip-w">${_spEscHtml(it.word)}</span><span class="sp-ipa-val">${_spEscHtml(it.ipa)}</span>${vBadge}</button>`;
    }).join('');
    const wrapCls = variant === 'flash' ? 'sp-ipa-glossary is-flash' : 'sp-ipa-glossary';
    return `<div class="${wrapCls}${hasVisible ? '' : ' is-empty'}">${chipsHtml}</div>`;
  }

  function renderSpeakingInlinePhraseIpaHtml(text, opts) {
    const o = opts || {};
    const raw = String(text || '').trim();
    if (!raw) return '';
    const words = raw.match(/[a-zA-Z]+(?:'[a-zA-Z]+)?/g) || [];
    const maxWords = Math.max(1, Number(o.maxWords) || 5);
    if (!words.length || words.length > maxWords) return '';
    const accent = getActivePhoneticAccent(o);
    const isMulti = words.length > 1;
    let resolvedCount = 0;

    const partsHtml = words.map((wRaw, idx) => {
      const low = wRaw.replace(/’/g, "'").toLowerCase();
      let ipaBare = '';
      let src = 'none';
      if (isMulti && idx < words.length - 1 && Object.prototype.hasOwnProperty.call(SP_WEAK_FORMS, low)) {
        ipaBare = SP_WEAK_FORMS[low].replace(/^\/+|\/+$/g, '');
        src = 'curated';
      } else {
        const meta = lookupSpeakingIpaMeta(low, { accent });
        if (meta && meta.ipa) {
          ipaBare = meta.ipa.replace(/^\/+|\/+$/g, '').replace(/^\[+|\]+$/g, '');
          src = meta.source || 'fallback';
        }
      }
      if (ipaBare) resolvedCount++;
      const pendingCls = ipaBare ? '' : ' is-pending';
      return `<span class="sp-ipa-inline-part${pendingCls}" data-ipa-word="${_spEscHtml(low)}" data-ipa-src="${_spEscHtml(src)}" data-ipa-bare="1">${_spEscHtml(ipaBare)}</span>`;
    }).join(' ');

    const allResolved = resolvedCount === words.length;
    const emptyCls = allResolved ? '' : ' is-empty';
    const extraCls = o.className ? ` ${_spEscHtml(o.className)}` : '';
    return `<span class="sp-flash-ipa-inline${extraCls}${emptyCls}" data-ipa-require-all="1" aria-label="国际音标"><span class="sp-ipa-slash">/</span>${partsHtml}<span class="sp-ipa-slash">/</span></span>`;
  }

  // ---- Phrase Chip Helper (preserves markup on click/ASR toggle!) ----

  function renderSpeakingPhraseEnHtml(phrase, used, showPhonetics, opts) {
    const mark = used ? '✓' : '○';
    if (showPhonetics === false || showPhonetics === 'clean') {
      return `<span class="sp-chip-mark">${mark}</span><span class="sp-ph-inline">${_spEscHtml(phrase)}</span>`;
    }
    const modeOpt = (showPhonetics === 'focus' || showPhonetics === 'full')
      ? { mode: showPhonetics }
      : {};
    const annotated = renderConnectedSpeechHtml(phrase, Object.assign({ compact: true }, modeOpt, opts || {}));
    return `<span class="sp-chip-mark">${mark}</span><span class="sp-ph-inline">${annotated}</span>`;
  }

  function updateSpeakingPhraseChipEnEl(enEl, phrase, used, showPhonetics, opts) {
    if (!enEl) return;
    enEl.innerHTML = renderSpeakingPhraseEnHtml(phrase, used, showPhonetics, opts);
  }

  // ---- Asynchronous Oxford Shard DOM Hydration (Zero Re-Render!) ----

  function _applyIpaToNode(el, ipa, src) {
    if (!el || !ipa) return;
    const norm = _normalizeSpeakingIpaStr(ipa);
    const isBare = Boolean((el.dataset && el.dataset.ipaBare === '1') || (typeof el.getAttribute === 'function' && el.getAttribute('data-ipa-bare') === '1'));
    const displayIpa = isBare ? norm.replace(/^\/+|\/+$/g, '').replace(/^\[+|\]+$/g, '') : norm;
    const valEl = (typeof el.querySelector === 'function' ? el.querySelector('.sp-ipa-val') : null) || el;
    valEl.textContent = displayIpa;
    if (el.setAttribute) el.setAttribute('data-ipa-src', src || 'dict');
    if (el.classList) el.classList.remove('is-pending');
    const parent = el.parentElement || el.parentNode;
    if (parent && parent.classList) {
      const reqAll = Boolean((parent.dataset && parent.dataset.ipaRequireAll === '1') || (typeof parent.getAttribute === 'function' && parent.getAttribute('data-ipa-require-all') === '1'));
      if (!reqAll || (typeof parent.querySelectorAll === 'function' && parent.querySelectorAll('.is-pending').length === 0)) {
        parent.classList.remove('is-empty');
      }
    }
  }

  function hydrateSpeakingIpaDom(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return;
    const nodes = rootEl.querySelectorAll('[data-ipa-word]');
    if (!nodes || !nodes.length) return;

    const pendingWords = new Set();
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const w = (el.dataset && el.dataset.ipaWord) || (el.getAttribute && el.getAttribute('data-ipa-word')) || '';
      const src = (el.dataset && el.dataset.ipaSrc) || (el.getAttribute && el.getAttribute('data-ipa-src')) || '';
      if (!w || src === 'dict' || src === 'curated') continue;
      if (typeof lookupDictIpaSync === 'function') {
        const hit = lookupDictIpaSync(w);
        if (hit) {
          _applyIpaToNode(el, hit, 'dict');
          continue;
        }
      }
      pendingWords.add(w);
    }

    if (!pendingWords.size || typeof ensureDictIpaWords !== 'function') return;
    ensureDictIpaWords(Array.from(pendingWords), loaded => {
      if (!loaded) return;
      if (rootEl.isConnected === false) return;
      const freshNodes = rootEl.querySelectorAll('[data-ipa-word]');
      for (let i = 0; i < freshNodes.length; i++) {
        const el = freshNodes[i];
        const w = (el.dataset && el.dataset.ipaWord) || (el.getAttribute && el.getAttribute('data-ipa-word')) || '';
        const src = (el.dataset && el.dataset.ipaSrc) || (el.getAttribute && el.getAttribute('data-ipa-src')) || '';
        if (!w || src === 'dict' || src === 'curated') continue;
        const hit = lookupDictIpaSync(w);
        if (hit) _applyIpaToNode(el, hit, 'dict');
      }
    });
  }

  // ---- Speaking Phonetics 3-Tier Mode & Legacy Boolean Persistence ----

  const SP_PHONETICS_MODES = Object.freeze(['clean', 'focus', 'full']);

  function _normalizeSpPhoneticsMode(val) {
    const s = String(val || '').trim().toLowerCase();
    return SP_PHONETICS_MODES.includes(s) ? s : '';
  }

  function _readSpPhoneticsLs() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const raw = localStorage.getItem(SP_PHONETICS_LS_KEY);
        if (raw) {
          const obj = JSON.parse(raw);
          if (obj && typeof obj === 'object') return obj;
        }
      }
    } catch (e) {}
    return {};
  }

  function getSpeakingPhoneticsMode(st) {
    if (st && typeof st === 'object') {
      const direct = _normalizeSpPhoneticsMode(st.phoneticsMode);
      if (direct) return direct;
      // Preserve compatibility when legacy callers/tests mutate st.showPhonetics / st.shadowPhonetics directly
      if (typeof st.showPhonetics === 'boolean') return st.showPhonetics ? 'full' : 'clean';
      if (typeof st.shadowPhonetics === 'boolean') return st.shadowPhonetics ? 'full' : 'clean';
    }
    if (typeof localState !== 'undefined' && localState && localState.uiMemory) {
      const memMode = _normalizeSpPhoneticsMode(localState.uiMemory.speakingPhoneticsMode);
      if (memMode) return memMode;
    }
    const ls = _readSpPhoneticsLs();
    const lsMode = _normalizeSpPhoneticsMode(ls.mode);
    if (lsMode) return lsMode;
    return 'clean';
  }

  function setSpeakingPhoneticsMode(st, mode) {
    const norm = _normalizeSpPhoneticsMode(mode) || 'clean';
    const isOn = norm !== 'clean';
    if (st && typeof st === 'object') {
      st.phoneticsMode = norm;
      st.showPhonetics = isOn;
      st.shadowPhonetics = isOn;
    }
    try {
      if (typeof saveUiMemory === 'function') {
        saveUiMemory({
          speakingPhoneticsMode: norm,
          spShowPhonetics: isOn,
          spShadowPhonetics: isOn
        });
      }
    } catch (e) {}
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        const cur = _readSpPhoneticsLs();
        cur.mode = norm;
        cur.showPhonetics = isOn;
        cur.shadowPhonetics = isOn;
        localStorage.setItem(SP_PHONETICS_LS_KEY, JSON.stringify(cur));
      }
    } catch (e) {}
    return norm;
  }

  function renderSpeakingPhoneticsModeBarHtml(activeMode, opts) {
    const o = opts || {};
    const cur = _normalizeSpPhoneticsMode(activeMode) || 'clean';
    const idAttr = o.id ? ` id="${_spEscHtml(o.id)}"` : '';
    const extraCls = o.compact ? ' is-compact' : '';
    const items = [
      { id: 'clean', label: '清爽', title: '清爽节奏（默认）：仅保留 / 停顿与重读下划线，零干扰' },
      { id: 'focus', label: '坑点', title: '重点坑点：每句至多 2–3 处高价值弱读/连读与个人发音诊所词' },
      { id: 'full', label: '完整', title: '完整语流精析：显示全部连读、弱读、浊化、失爆与牛津 /IPA/ 音标' }
    ];
    return `<div class="sp-phon-mode-bar${extraCls}"${idAttr} role="group" aria-label="语流标音层级">${items.map(it =>
      `<button type="button" class="sp-phon-mode-btn${cur === it.id ? ' active' : ''}" data-sp-phon-mode="${it.id}" aria-pressed="${cur === it.id ? 'true' : 'false'}" title="${_spEscHtml(it.title)}">${it.label}</button>`
    ).join('')}</div>`;
  }

  function getSpeakingPhoneticsEnabled(st, key) {
    const k = key === 'shadowPhonetics' ? 'shadowPhonetics' : 'showPhonetics';
    if (st && typeof st[k] === 'boolean') return st[k];
    if (st && _normalizeSpPhoneticsMode(st.phoneticsMode)) {
      return st.phoneticsMode !== 'clean';
    }
    const otherKey = k === 'shadowPhonetics' ? 'showPhonetics' : 'shadowPhonetics';
    if (st && typeof st[otherKey] === 'boolean') return st[otherKey];
    if (typeof localState !== 'undefined' && localState && localState.uiMemory) {
      const memMode = _normalizeSpPhoneticsMode(localState.uiMemory.speakingPhoneticsMode);
      if (memMode) return memMode !== 'clean';
    }
    const ls = _readSpPhoneticsLs();
    const lsMode = _normalizeSpPhoneticsMode(ls.mode);
    if (lsMode) return lsMode !== 'clean';
    const memKey = k === 'shadowPhonetics' ? 'spShadowPhonetics' : 'spShowPhonetics';
    if (typeof localState !== 'undefined' && localState && localState.uiMemory && typeof localState.uiMemory[memKey] === 'boolean') {
      return localState.uiMemory[memKey];
    }
    if (typeof ls[k] === 'boolean') return ls[k];
    return false;
  }

  // ---- Pronunciation Study Section Composer (for 05-exam-shell.js) ----

  function renderSpeakingPronunciationGuideHtml(card, opts) {
    if (!card || typeof card !== 'object') return '';
    const o = opts || {};
    const accent = getActivePhoneticAccent(o);

    const questions = typeof parseSpeakingQuestions === 'function'
      ? parseSpeakingQuestions(card)
      : (Array.isArray(card.questions) ? card.questions.filter(Boolean) : []);
    const part = typeof detectSpeakingPart === 'function'
      ? detectSpeakingPart(card)
      : (questions.length > 1 ? 'P1' : 'P2');
    const isMultiQ = typeof o.isMultiQ === 'boolean'
      ? o.isMultiQ
      : (part !== 'P2' && questions.length > 1);
    const qi = isMultiQ
      ? Math.min(Math.max(0, questions.length - 1), Math.max(0, Number(o.qIdx) || 0))
      : 0;
    const qLabel = o.qLabel || (isMultiQ ? `Q${qi + 1}` : '');

    // 1. Universal Legend Bar
    const legendHtml = renderSpeakingPhoneticLegendHtml({ accent, compact: false, includePause: true });

    // 2. Key-word IPA Glossary & Connected-Speech Demos strictly scoped to the active question
    const textPool = [];
    const matchedIdioms = typeof resolveSpeakingIdiomsForQuestion === 'function'
      ? resolveSpeakingIdiomsForQuestion(card, qi).matched
      : (Array.isArray(card.idioms) ? card.idioms : []);
    matchedIdioms.forEach(it => { if (it && it.phrase) textPool.push(it.phrase); });

    const stances = [];
    if (Array.isArray(card.shadowScripts)) {
      const targetGrp = card.shadowScripts.find(grp => grp && Number(grp.qIdx) === qi)
        || (!isMultiQ ? card.shadowScripts[0] : null);
      if (targetGrp && Array.isArray(targetGrp.stances) && targetGrp.stances.length) {
        targetGrp.stances.forEach(st => {
          if (st && (st.marked || st.text)) stances.push(st);
        });
      }
    }

    const matchedVers = typeof resolveSpeakingVersionsForQuestion === 'function'
      ? resolveSpeakingVersionsForQuestion(card, qi).matched
      : (Array.isArray(card.versions) ? card.versions.filter(v => v && v.text) : []);

    const makeStanceDemo = st => {
      const txt = st.marked || st.text || '';
      const rawLbl = st.label || '跟读示范';
      const demoLbl = (qLabel && !new RegExp(`\\b${qLabel}\\b`, 'i').test(rawLbl))
        ? `${qLabel} · ${rawLbl}`
        : rawLbl;
      return { label: demoLbl, text: txt, poolText: st.text || txt, isShadow: true };
    };
    const makeVerDemo = v => {
      const sents = typeof splitSpeakingShadowSentences === 'function'
        ? splitSpeakingShadowSentences(v.text)
        : String(v.text).split(/(?<=[.!?])\s+/);
      const firstSentences = sents.slice(0, 2).join(' ');
      return {
        label: v.tag || (qLabel ? `${qLabel} 范答语流示范` : '范答语流示范'),
        text: firstSentences,
        poolText: v.text,
        isShadow: false
      };
    };

    const rawStIdx = Number(o.shadowStanceIdx);
    const totalShadowOpts = stances.length + matchedVers.length;
    const clampedOptIdx = (!isNaN(rawStIdx) && rawStIdx >= 0 && rawStIdx < totalShadowOpts) ? Math.floor(rawStIdx) : 0;
    const isBand8Selected = stances.length > 0 && clampedOptIdx >= stances.length;

    const shadowDemoTexts = [];
    const fallbackDemos = [];

    if (isBand8Selected) {
      // User selected a Band 8.0+ option in the shadowing stance bar: prioritize it first in demos & IPA glossary
      const selVerIdx = clampedOptIdx - stances.length;
      const orderedVers = [matchedVers[selVerIdx], ...matchedVers.filter((_, idx) => idx !== selVerIdx)];
      orderedVers.forEach((v, idx) => {
        const d = makeVerDemo(v);
        textPool.push(d.poolText);
        if (idx === 0 || shadowDemoTexts.length < 2) shadowDemoTexts.push(d);
      });
      if (stances.length) {
        const s0 = makeStanceDemo(stances[0]);
        if (shadowDemoTexts.length < 2) {
          shadowDemoTexts.push(s0);
          textPool.push(s0.poolText);
        }
      }
    } else {
      if (stances.length) {
        const activeStIdx = clampedOptIdx < stances.length ? clampedOptIdx : 0;
        const activeDemo = makeStanceDemo(stances[activeStIdx]);
        textPool.push(activeDemo.poolText);
        shadowDemoTexts.push(activeDemo);
        stances.forEach((st, idx) => {
          if (idx === activeStIdx) return;
          fallbackDemos.push(makeStanceDemo(st));
        });
      }
      matchedVers.forEach(v => {
        const d = makeVerDemo(v);
        textPool.push(d.poolText);
        if (shadowDemoTexts.length < 2) shadowDemoTexts.push(d);
      });
      while (shadowDemoTexts.length < 2 && fallbackDemos.length) {
        const extra = fallbackDemos.shift();
        shadowDemoTexts.push(extra);
        textPool.push(extra.poolText);
      }
    }

    const activeQText = (questions[qi] && String(questions[qi]).trim()) || '';
    if (!textPool.length && activeQText) textPool.push(activeQText);
    if (!shadowDemoTexts.length && activeQText) {
      shadowDemoTexts.push({
        label: qLabel ? `${qLabel} 考官原问语流` : '考官原问语流',
        text: activeQText,
        isShadow: false
      });
    }

    const glossaryHtml = renderSpeakingIpaChipsHtml(textPool, { variant: 'glossary', maxCount: 12, accent });
    const demoHtml = shadowDemoTexts.length
      ? `<div class="sp-ph-demo-list">${shadowDemoTexts.map(d => {
          const cleanMarked = d.isShadow && typeof normalizeShadowStressCase === 'function' ? normalizeShadowStressCase(d.text) : d.text;
          const annotated = renderConnectedSpeechHtml(cleanMarked, { accent, preserveShadowMarkup: d.isShadow, compact: false, showWeakIpa: true });
          const rawSpeak = String(d.text).replace(/\*([^*]+)\*/g, '$1').replace(/\s*\/\s*/g, ' ').replace(/\s+/g, ' ').trim();
          const canPlayAudio = (typeof supportsTTS !== 'undefined' && supportsTTS) || typeof speakText === 'function';
          return `<div class="sp-ph-demo-card"><div class="sp-ph-demo-head"><span class="sp-ph-demo-tag">${_spEscHtml(d.label)}</span>${canPlayAudio ? `<button type="button" class="btn btn-sm" data-speak-text="${_spEscHtml(rawSpeak)}">🔊 试听</button>` : ''}</div><div class="sp-ph-demo-text">${annotated}</div></div>`;
        }).join('')}</div>`
      : '';

    const qPrefix = qLabel ? `${_spEscHtml(qLabel)} ` : '';
    return [
      legendHtml,
      glossaryHtml ? `<div class="sp-ph-sec"><div class="sp-ph-sec-title">🔤 ${qPrefix}重点词汇音标参考（点击单词发音）</div>${glossaryHtml}</div>` : '',
      demoHtml ? `<div class="sp-ph-sec"><div class="sp-ph-sec-title">〰️ ${qPrefix}语流连读与弱读示范</div>${demoHtml}</div>` : ''
    ].filter(Boolean).join('');
  }

  // ---- Touch-Friendly Anchored Phonetic Explanation Popover ([data-phon-tip]) ----

  let _spPhonTipEl = null;
  let _spPhonTipAnchor = null;

  function hideSpeakingPhoneticTip() {
    if (_spPhonTipAnchor) {
      if (_spPhonTipAnchor.classList) _spPhonTipAnchor.classList.remove('is-tip-active');
      if (typeof _spPhonTipAnchor.removeAttribute === 'function') _spPhonTipAnchor.removeAttribute('aria-expanded');
      _spPhonTipAnchor = null;
    }
    if (_spPhonTipEl) {
      _spPhonTipEl.classList.remove('open');
      _spPhonTipEl.hidden = true;
    }
  }

  function showSpeakingPhoneticTip(anchorEl) {
    if (typeof document === 'undefined' || !anchorEl) return false;
    const tip = (anchorEl.dataset && anchorEl.dataset.phonTip)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-tip') : '')
      || '';
    if (!tip) return false;

    if (_spPhonTipAnchor === anchorEl && _spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
      hideSpeakingPhoneticTip();
      return false;
    }

    hideSpeakingPhoneticTip();
    if (!_spPhonTipEl && document.body && typeof document.createElement === 'function') {
      _spPhonTipEl = document.getElementById('sp-phon-tip-pop');
      if (!_spPhonTipEl) {
        _spPhonTipEl = document.createElement('div');
        _spPhonTipEl.id = 'sp-phon-tip-pop';
        _spPhonTipEl.className = 'sp-phon-tip-pop';
        _spPhonTipEl.setAttribute('role', 'tooltip');
        _spPhonTipEl.setAttribute('aria-live', 'polite');
        _spPhonTipEl.hidden = true;
        document.body.appendChild(_spPhonTipEl);
      }
    }
    if (!_spPhonTipEl) return false;

    const tag = (anchorEl.dataset && anchorEl.dataset.phonTag)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-tag') : '')
      || '语音标注';
    const kind = (anchorEl.dataset && anchorEl.dataset.phonKind)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-kind') : '')
      || 'link';

    // Resolve clean English phrase for 0.85x slow-audio coaching button
    const kindFallbackSamples = {
      link: 'take it',
      glide: 'go out',
      weak: 'for a walk',
      voice: 'distracted',
      flap: 'better water',
      elide: 'wind down',
      assim: 'would you',
      ipa: 'comfortable',
      personal: 'quiet, quite'
    };
    let playText = (anchorEl.dataset && anchorEl.dataset.phonPlayText)
      || (typeof anchorEl.getAttribute === 'function' ? anchorEl.getAttribute('data-phon-play-text') : '')
      || '';
    if (!playText) {
      const isLegend = typeof anchorEl.closest === 'function' && Boolean(anchorEl.closest('.sp-leg-item'));
      if (!isLegend && anchorEl.textContent) {
        const cleaned = _cleanSpeakableClinicSegment(anchorEl.textContent);
        if (cleaned && /[a-zA-Z]{2,}/.test(cleaned)) playText = cleaned;
      }
    }
    if (!playText) {
      playText = kindFallbackSamples[kind] || 'take it';
    }

    const playRowHtml = playText
      ? `<div class="sp-phon-tip-foot"><button type="button" class="sp-phon-tip-play" data-phon-play-text="${_spEscHtml(playText)}" title="0.85x 慢速跟读示范">🐢 0.85x 慢听</button><span class="sp-phon-tip-sample">${_spEscHtml(playText)}</span></div>`
      : '';

    _spPhonTipEl.innerHTML = `<div class="sp-phon-tip-head"><span class="sp-phon-tip-tag is-${_spEscHtml(kind)}">${_spEscHtml(tag)}</span><button type="button" class="sp-phon-tip-close" aria-label="关闭语音解释">✕</button></div><div class="sp-phon-tip-body">${_spEscHtml(tip)}</div>${playRowHtml}`;
    _spPhonTipEl.hidden = false;
    _spPhonTipEl.classList.add('open');

    if (typeof _spPhonTipEl.querySelector === 'function') {
      const playBtnEl = _spPhonTipEl.querySelector('[data-phon-play-text]');
      if (playBtnEl && typeof playBtnEl.addEventListener === 'function') {
        playBtnEl.addEventListener('click', ev => {
          if (ev) {
            ev.__spPhonPlayHandled = true;
            if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
          }
          const phrase = (playBtnEl.dataset && playBtnEl.dataset.phonPlayText)
            || (typeof playBtnEl.getAttribute === 'function' ? playBtnEl.getAttribute('data-phon-play-text') : '')
            || playText;
          if (phrase) {
            if (typeof speakText === 'function') speakText(phrase, { rate: 0.85 });
            else if (typeof speakWord === 'function') speakWord(phrase, { rate: 0.85 });
          }
        });
      }
    }

    _spPhonTipAnchor = anchorEl;
    if (anchorEl.classList) anchorEl.classList.add('is-tip-active');
    if (typeof anchorEl.setAttribute === 'function') anchorEl.setAttribute('aria-expanded', 'true');

    if (typeof anchorEl.getBoundingClientRect === 'function' && typeof _spPhonTipEl.getBoundingClientRect === 'function') {
      const rect = anchorEl.getBoundingClientRect();
      const vw = (typeof window !== 'undefined' && window.innerWidth) || (document.documentElement && document.documentElement.clientWidth) || 390;
      const vh = (typeof window !== 'undefined' && window.innerHeight) || (document.documentElement && document.documentElement.clientHeight) || 844;
      const popRect = _spPhonTipEl.getBoundingClientRect();
      const popW = popRect.width || 240;
      const popH = popRect.height || 72;
      const margin = 10;
      const left = Math.max(margin, Math.min(vw - popW - margin, rect.left + rect.width / 2 - popW / 2));
      const placeAbove = rect.top >= popH + 14;
      const top = placeAbove
        ? Math.max(margin, rect.top - popH - 8)
        : Math.min(vh - popH - margin, rect.bottom + 8);
      _spPhonTipEl.style.left = `${Math.round(left)}px`;
      _spPhonTipEl.style.top = `${Math.round(top)}px`;
      _spPhonTipEl.classList.toggle('is-below', !placeAbove);
    }
    return true;
  }

  // ---- Delegated Click-to-Pronounce & Tap-to-Explain Listeners ----

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !document.__spPhoneticsWordSpeakBound) {
    document.__spPhoneticsWordSpeakBound = true;
    document.addEventListener('click', e => {
      const target = e.target;
      const targetEl = target && target.nodeType === 1 ? target : (target && target.parentElement);
      if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
        const playBtn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('.sp-phon-tip-play[data-phon-play-text]') : null;
        if (playBtn) {
          e.stopPropagation();
          if (!e.__spPhonPlayHandled) {
            e.__spPhonPlayHandled = true;
            const phrase = (playBtn.dataset && playBtn.dataset.phonPlayText)
              || (typeof playBtn.getAttribute === 'function' ? playBtn.getAttribute('data-phon-play-text') : '')
              || '';
            if (phrase) {
              if (typeof speakText === 'function') speakText(phrase, { rate: 0.85 });
              else if (typeof speakWord === 'function') speakWord(phrase, { rate: 0.85 });
            }
          }
          return;
        }
        const closeBtn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('.sp-phon-tip-close') : null;
        if (closeBtn) {
          e.stopPropagation();
          hideSpeakingPhoneticTip();
          return;
        }
        if (target && _spPhonTipEl.contains && _spPhonTipEl.contains(target)) {
          return;
        }
      }

      const phonEl = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('[data-phon-tip]') : null;
      if (phonEl) {
        e.stopPropagation();
        showSpeakingPhoneticTip(phonEl);
        return;
      }

      if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
        hideSpeakingPhoneticTip();
      }

      const btn = targetEl && typeof targetEl.closest === 'function' ? targetEl.closest('[data-speak-word]') : null;
      if (!btn) return;
      const w = (btn.dataset && btn.dataset.speakWord) || (btn.getAttribute && btn.getAttribute('data-speak-word')) || '';
      if (!w) return;
      e.stopPropagation();
      if (typeof speakWord === 'function') speakWord(w, { rate: 0.95 });
      else if (typeof speakText === 'function') speakText(w, { rate: 0.95 });
    });

    document.addEventListener('keydown', e => {
      if (!e || e.__folioEscHandled) return;
      const isEsc = typeof isEscapeLikeKey === 'function'
        ? isEscapeLikeKey(e)
        : Boolean(e.key === 'Escape' || (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '.' || e.code === 'Period')));
      if (isEsc && _spPhonTipEl && _spPhonTipEl.classList.contains('open')) {
        e.__folioEscHandled = true;
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        else if (typeof e.stopPropagation === 'function') e.stopPropagation();
        hideSpeakingPhoneticTip();
        return;
      }
      const targetEl = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
      if ((e.key === 'Enter' || e.key === ' ' || e.code === 'Space') && targetEl && typeof targetEl.closest === 'function') {
        const phonEl = targetEl.closest('[data-phon-tip]');
        if (phonEl && phonEl === targetEl) {
          e.preventDefault();
          e.stopPropagation();
          showSpeakingPhoneticTip(phonEl);
        }
      }
    });

    document.addEventListener('scroll', () => {
      if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) hideSpeakingPhoneticTip();
    }, true);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', () => {
        if (_spPhonTipEl && _spPhonTipEl.classList.contains('open')) hideSpeakingPhoneticTip();
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.analyzeConnectedSpeech = analyzeConnectedSpeech;
    window.renderConnectedSpeechHtml = renderConnectedSpeechHtml;
    window.renderSpeakingPhoneticLegendHtml = renderSpeakingPhoneticLegendHtml;
    window.extractKeyPronunciationWords = extractKeyPronunciationWords;
    window.renderSpeakingIpaChipsHtml = renderSpeakingIpaChipsHtml;
    window.renderSpeakingInlinePhraseIpaHtml = renderSpeakingInlinePhraseIpaHtml;
    window.hydrateSpeakingIpaDom = hydrateSpeakingIpaDom;
    window.lookupSpeakingIpa = lookupSpeakingIpa;
    window.showSpeakingPhoneticTip = showSpeakingPhoneticTip;
    window.hideSpeakingPhoneticTip = hideSpeakingPhoneticTip;
    window.collectPersonalPronunciationClinic = collectPersonalPronunciationClinic;
    window.getPersonalPronunciationTargetWords = getPersonalPronunciationTargetWords;
    window.getSpeakingPhoneticsMode = getSpeakingPhoneticsMode;
    window.setSpeakingPhoneticsMode = setSpeakingPhoneticsMode;
    window.renderSpeakingPhoneticsModeBarHtml = renderSpeakingPhoneticsModeBarHtml;
  }
