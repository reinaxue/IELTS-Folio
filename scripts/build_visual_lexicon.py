#!/usr/bin/env python3
"""Validate and compile visual disambiguation lexicon shards for IELTS Folio V26.6.

Pure Python 3.8+ standard library only (zero third-party dependencies).

Reads all `data/visuals/*.json` files in sorted order, strictly validates every group,
item, glyph ID, archetype layout/vis field, relatedGroups integrity, duplicate-pair
audit warnings, and hygiene rules (0 forbidden terms, 0 external URLs), expands clean
UK/US spelling equivalents and collision-safe inflections into the lookup index, and
emits a lossless V2 compact zero-CORS JS shard:

    dist/<profile>/dict/visuals.js
    -> window.__IELTS_VISUAL_LEXICON__={version:2,groupCount,wordCount,indexCount,...,groups:[...],deltaIdx:{...}};

Usage:
    python scripts/build_visual_lexicon.py --all
    python scripts/build_visual_lexicon.py --profile demo
    python scripts/build_visual_lexicon.py --profile personal
    python scripts/build_visual_lexicon.py --check-only
    python scripts/build_visual_lexicon.py --all --coverage
"""

from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
DEFAULT_VISUALS_DIR = ROOT_DIR / "data" / "visuals"
DEFAULT_DATA_DIR = ROOT_DIR / "data"
DEFAULT_SHARD_PATHS = {
    "demo": ROOT_DIR / "dist" / "demo" / "dict" / "visuals.js",
    "personal": ROOT_DIR / "dist" / "personal" / "dict" / "visuals.js",
}
PROFILES = ("demo", "personal")

GROUP_ID_RE = re.compile(r"^vg_[a-z0-9_]+$")
EXTERNAL_URL_RE = re.compile(r"https?://[^\s\"'<>`]+", re.IGNORECASE)
CLOSE_SCRIPT_RE = re.compile(r"</(script)", re.IGNORECASE)
FORBIDDEN_TERM_TINGXIE = "\u542c\u5199"

VALID_ARCHETYPES = frozenset({"curve", "scale", "scene", "space", "matrix", "flow"})
VALID_ACCENTS = frozenset({"primary", "c1", "c2", "ok", "warn", "err"})
VALID_SPACE_LAYOUTS = frozenset(
    {"floorplan", "elevation", "containment", "distance", "path", "landscape"}
)
VALID_SCALE_LAYOUTS = frozenset({"bars", "circles", "steps"})
VALID_CURVE_SHAPES = frozenset(
    {
        "gentle_up",
        "step_up",
        "surge_up",
        "soar_up",
        "gentle_down",
        "step_down",
        "drop_down",
        "plummet_down",
        "flat",
        "fluctuate",
        "peak",
        "trough",
        "rebound",
        "cycle",
    }
)
VALID_SPACE_POS = frozenset(
    {
        "center",
        "left",
        "right",
        "top",
        "mid",
        "bottom",
        "inner",
        "edge",
        "outer",
        "wide",
        "medium",
        "narrow",
        "direct",
        "curved",
        "fork",
        "across",
        "beside",
    }
)
VALID_FLOW_ROLES = frozenset(
    {
        "before",
        "during",
        "after",
        "cause",
        "effect",
        "stop",
        "start",
        "continue",
        "reverse",
    }
)
VALID_FLOW_ARROWS = frozenset({"forward", "backward", "both", "dashed", "block"})

# Exact shared glyph registry synced with src/js/08b-visual-lexicon.js and all 4 corpus curators
VALID_GLYPHS = frozenset(
    {
        # Vision / eye
        "eye-glance",
        "eye-stare",
        "eye-peer",
        "eye-gaze",
        "eye-scan",
        # Speech / mouth
        "mouth-whisper",
        "mouth-speak",
        "mouth-shout",
        "mouth-argue",
        # Cognition / brain
        "brain-idea",
        "brain-memory",
        "brain-focus",
        "brain-doubt",
        # Emotion / face
        "face-happy",
        "face-sad",
        "face-angry",
        "face-calm",
        "face-worry",
        "face-surprise",
        "face-sweat-load",
        # Movement / walk
        "walk-stroll",
        "walk-stride",
        "walk-wander",
        "walk-rush",
        "walk-tiptoe",
        # Action / hand
        "hand-grab",
        "hand-hold",
        "hand-give",
        "hand-push",
        "hand-pull",
        "hand-point",
        "hand-drop",
        # Calendar & clock / time
        "cal-postpone",
        "cal-cancel",
        "cal-deadline",
        "clock-fast",
        "clock-slow",
        "clock-repeat",
        # Directional & spatial arrows
        "arrow-up",
        "arrow-down",
        "arrow-right",
        "arrow-left",
        "arrow-split",
        "arrow-merge",
        "arrow-loop",
        "arrow-bounce",
        "arrow-cross",
        "arrow-through",
        "arrow-around",
        "arrow-away",
        "arrow-back",
        # Nature & weather
        "flame-lit",
        "flame-out",
        "water-drop",
        "water-wave",
        "cloud-fog",
        "cloud-rain",
        "sun-bright",
        "star-shine",
        "leaf-sprout",
        "tree-forest",
        "mountain-peak",
        # Care & protection
        "shield-guard",
        "heart-care",
        "wave-ease",
        # Academic, campus, work, city & objects
        "pen-note",
        "book-read",
        "magnifier",
        "coin-money",
        "scale-balance",
        "lock-closed",
        "key-open",
        "gear-work",
        "bridge-link",
        "door-enter",
        "house-home",
        "building-city",
        "road-path",
        "car-move",
        "warning-alert",
        "check-ok",
        "cut-scissors",
        "box-pack",
    }
)

MAX_TAG_LEN = 14
MAX_REG_LEN = 16
MAX_MATRIX_TARGET_LEN = 36
MAX_MATRIX_CUE_LEN = 10
MODULES = ("listening", "reading", "writing", "speaking")

# =========================================================================
# V26.3 UK/US Spelling Equivalents & Collision-Safe Inflection Expansion
# =========================================================================
_UK_US_RAW_PAIRS = (
    # -our / -or (closed safe stems & common derivatives; never converts four/pour/hour/tour/doctor/major)
    "behaviour:behavior|behaviours:behaviors|behavioural:behavioral|"
    "colour:color|colours:colors|coloured:colored|colouring:coloring|colourful:colorful|colourless:colorless|"
    "favour:favor|favours:favors|favoured:favored|favouring:favoring|favourable:favorable|unfavourable:unfavorable|"
    "favourite:favorite|favourites:favorites|"
    "flavour:flavor|flavours:flavors|flavoured:flavored|flavouring:flavoring|"
    "harbour:harbor|harbours:harbors|harboured:harbored|harbouring:harboring|"
    "honour:honor|honours:honors|honoured:honored|honouring:honoring|honourable:honorable|dishonour:dishonor|"
    "humour:humor|humours:humors|humoured:humored|"
    "labour:labor|labours:labors|laboured:labored|labouring:laboring|labourer:laborer|labourers:laborers|"
    "neighbour:neighbor|neighbours:neighbors|neighbouring:neighboring|neighbourhood:neighborhood|neighbourhoods:neighborhoods|"
    "odour:odor|odours:odors|rumour:rumor|rumours:rumors|rumoured:rumored|"
    "savour:savor|savours:savors|savoured:savored|savouring:savoring|"
    "vapour:vapor|vapours:vapors|vigour:vigor|rigour:rigor|candour:candor|splendour:splendor|"
    "glamour:glamor|armour:armor|armoured:armored|parlour:parlor|tumour:tumor|tumours:tumors|"
    "valour:valor|clamour:clamor|demeanour:demeanor|ardour:ardor|fervour:fervor|"
    "endeavour:endeavor|endeavours:endeavors|endeavoured:endeavored|endeavouring:endeavoring|"
    # -re / -er (closed safe stems; never converts water/paper/enter/order/other)
    "centre:center|centres:centers|centred:centered|centring:centering|"
    "metre:meter|metres:meters|kilometre:kilometer|kilometres:kilometers|"
    "centimetre:centimeter|centimetres:centimeters|millimetre:millimeter|millimetres:millimeters|"
    "litre:liter|litres:liters|millilitre:milliliter|millilitres:milliliters|"
    "theatre:theater|theatres:theaters|amphitheatre:amphitheater|"
    "fibre:fiber|fibres:fibers|calibre:caliber|meagre:meager|sombre:somber|"
    "sabre:saber|spectre:specter|lustre:luster|ochre:ocher|sceptre:scepter|"
    "manoeuvre:maneuver|manoeuvres:maneuvers|manoeuvred:maneuvered|manoeuvring:maneuvering|"
    # -ence / -ense (closed safe pairs; never converts sense/tense/dense/science/evidence)
    "defence:defense|defences:defenses|offence:offense|offences:offenses|"
    "licence:license|licences:licenses|pretence:pretense|pretences:pretenses|"
    "practise:practice|practised:practiced|practising:practicing|practises:practices|"
    # -ogue / -og (closed safe pairs; never converts dog/fog/log/blog/frog)
    "analogue:analog|analogues:analogs|catalogue:catalog|catalogues:catalogs|"
    "catalogued:cataloged|cataloguing:cataloging|dialogue:dialog|dialogues:dialogs|"
    "epilogue:epilog|monologue:monolog|prologue:prolog|demagogue:demagog|"
    "pedagogue:pedagog|synagogue:synagog|travelogue:travelog|"
    # -yse / -yze
    "analyse:analyze|analyses:analyzes|analysed:analyzed|analysing:analyzing|"
    "analyser:analyzer|analysers:analyzers|"
    "paralyse:paralyze|paralysed:paralyzed|paralysing:paralyzing|"
    "catalyse:catalyze|catalysed:catalyzed|catalysing:catalyzing|"
    "hydrolyse:hydrolyze|electrolyse:electrolyze|"
    # Unambiguous IELTS UK/US pairs (excluding curb/kerb, story/storey, tire/tyre, check/cheque, draft/draught)
    "aluminium:aluminum|archaeology:archeology|archaeologist:archeologist|archaeological:archeological|"
    "aesthetic:esthetic|aesthetics:esthetics|anaesthesia:anesthesia|anaesthetic:anesthetic|"
    "artefact:artifact|artefacts:artifacts|programme:program|programmes:programs|"
    "enrol:enroll|enrols:enrolls|enrolment:enrollment|fulfil:fulfill|fulfils:fulfills|fulfilment:fulfillment|"
    "skilful:skillful|wilful:willful|instalment:installment|instalments:installments|"
    "distil:distill|instil:instill|ageing:aging|judgement:judgment|judgements:judgments|"
    "acknowledgement:acknowledgment|acknowledgements:acknowledgments|"
    "sceptical:skeptical|scepticism:skepticism|sceptic:skeptic|jewellery:jewelry|"
    "grey:gray|cosy:cozy|mould:mold|moulds:molds|moulded:molded|plough:plow|"
    "pyjamas:pajamas|speciality:specialty|specialities:specialties|"
    "preventative:preventive|orientate:orient|enquire:inquire|enquires:inquires|"
    "enquired:inquired|enquiring:inquiring|enquiry:inquiry|enquiries:inquiries|"
    "tranquillity:tranquility|marvellous:marvelous|marvellously:marvelously|"
    "cancelled:canceled|cancelling:canceling|cancellation:cancelation|"
    "travelling:traveling|travelled:traveled|traveller:traveler|travellers:travelers|"
    "counselling:counseling|counselled:counseled|counsellor:counselor|councillor:councilor|"
    "modelling:modeling|modelled:modeled|labelled:labeled|labelling:labeling|"
    "levelled:leveled|levelling:leveling|signalled:signaled|signalling:signaling|"
    "fuelled:fueled|fuelling:fueling|focussed:focused|focussing:focusing|"
    "worshipped:worshiped|worshipping:worshiping|unrivalled:unrivaled|"
    "paediatric:pediatric|foetus:fetus|oestrogen:estrogen|diarrhoea:diarrhea|"
    "leukaemia:leukemia|encyclopaedia:encyclopedia|mediaeval:medieval"
)


def _build_uk_us_map() -> dict[str, set[str]]:
    mapping: dict[str, set[str]] = {}
    for pair in _UK_US_RAW_PAIRS.split("|"):
        if ":" not in pair:
            continue
        a, b = pair.split(":", 1)
        a, b = a.strip().lower(), b.strip().lower()
        if not a or not b or a == b:
            continue
        mapping.setdefault(a, set()).add(b)
        mapping.setdefault(b, set()).add(a)
    return mapping


UK_US_EXACT_MAP: dict[str, set[str]] = _build_uk_us_map()

# Words whose -ise spelling is etymologically fixed (NEVER convert to -ize)
FIXED_ISE_STEMS = frozenset(
    {
        "advise",
        "advertise",
        "apprise",
        "arise",
        "bruise",
        "chastise",
        "circumcise",
        "clockwise",
        "comprise",
        "compromise",
        "concise",
        "counterclockwise",
        "cruise",
        "demise",
        "despise",
        "devise",
        "disguise",
        "enterprise",
        "excise",
        "exercise",
        "expertise",
        "franchise",
        "guise",
        "improvise",
        "incise",
        "likewise",
        "merchandise",
        "misadvise",
        "noise",
        "otherwise",
        "paradise",
        "poise",
        "praise",
        "precise",
        "premise",
        "promise",
        "raise",
        "reprise",
        "revise",
        "rise",
        "sunrise",
        "supervise",
        "surmise",
        "surprise",
        "televise",
        "treatise",
        "uprise",
        "wise",
    }
)

# Words whose -ize spelling is etymologically fixed (NEVER convert to -ise)
FIXED_IZE_STEMS = frozenset(
    {
        "size",
        "resize",
        "oversize",
        "downsize",
        "upsize",
        "prize",
        "seize",
        "capsize",
        "maize",
        "baize",
    }
)

# Curated irregular verb inflections (base -> unambiguous inflected forms; homographs checked via blocklist)
IRREGULAR_VERB_INFLECTIONS: dict[str, tuple[str, ...]] = {
    "arise": ("arose", "arisen", "arising", "arises"),
    "awake": ("awoke", "awoken", "awaking", "awakes"),
    "bear": ("bore", "borne", "bearing", "bears"),
    "beat": ("beaten", "beating", "beats"),
    "become": ("became", "becoming", "becomes"),
    "begin": ("began", "begun", "beginning", "begins"),
    "bend": ("bent", "bending", "bends"),
    "bind": ("binding", "binds"),
    "bite": ("bit", "bitten", "biting", "bites"),
    "bleed": ("bled", "bleeding", "bleeds"),
    "blow": ("blew", "blown", "blowing", "blows"),
    "break": ("broke", "broken", "breaking", "breaks"),
    "breed": ("bred", "breeding", "breeds"),
    "bring": ("brought", "bringing", "brings"),
    "build": ("built", "building", "builds"),
    "burn": ("burnt", "burned", "burning", "burns"),
    "burst": ("bursting", "bursts"),
    "buy": ("bought", "buying", "buys"),
    "cast": ("casting", "casts"),
    "catch": ("caught", "catching", "catches"),
    "choose": ("chose", "chosen", "choosing", "chooses"),
    "cling": ("clung", "clinging", "clings"),
    "come": ("came", "coming", "comes"),
    "cost": ("costing", "costs"),
    "creep": ("crept", "creeping", "creeps"),
    "cut": ("cutting", "cuts"),
    "deal": ("dealt", "dealing", "deals"),
    "dig": ("dug", "digging", "digs"),
    "draw": ("drew", "drawn", "drawing", "draws"),
    "dream": ("dreamt", "dreamed", "dreaming", "dreams"),
    "drink": ("drank", "drunk", "drinking", "drinks"),
    "drive": ("drove", "driven", "driving", "drives"),
    "dwell": ("dwelt", "dwelled", "dwelling", "dwells"),
    "eat": ("ate", "eaten", "eating", "eats"),
    "fall": ("fallen", "falling", "falls"),
    "feed": ("fed", "feeding", "feeds"),
    "feel": ("feeling", "feels"),
    "fight": ("fought", "fighting", "fights"),
    "find": ("finding", "finds"),
    "flee": ("fled", "fleeing", "flees"),
    "fling": ("flung", "flinging", "flings"),
    "fly": ("flew", "flown", "flying", "flies"),
    "forbid": ("forbade", "forbidden", "forbidding", "forbids"),
    "forecast": ("forecasted", "forecasting", "forecasts"),
    "foresee": ("foresaw", "foreseen", "foreseeing", "foresees"),
    "forget": ("forgot", "forgotten", "forgetting", "forgets"),
    "forgive": ("forgave", "forgiven", "forgiving", "forgives"),
    "forgo": ("forwent", "forgone", "forgoing", "forgoes"),
    "freeze": ("froze", "frozen", "freezing", "freezes"),
    "get": ("got", "gotten", "getting", "gets"),
    "give": ("gave", "given", "giving", "gives"),
    "go": ("went", "gone", "going", "goes"),
    "grind": ("grinding", "grinds"),
    "grow": ("grew", "grown", "growing", "grows"),
    "hang": ("hung", "hanged", "hanging", "hangs"),
    "hear": ("heard", "hearing", "hears"),
    "hide": ("hid", "hidden", "hiding", "hides"),
    "hit": ("hitting", "hits"),
    "hold": ("held", "holding", "holds"),
    "hurt": ("hurting", "hurts"),
    "keep": ("kept", "keeping", "keeps"),
    "kneel": ("knelt", "kneeled", "kneeling", "kneels"),
    "know": ("knew", "known", "knowing", "knows"),
    "lay": ("laid", "laying", "lays"),
    "lead": ("led", "leading", "leads"),
    "lean": ("leant", "leaned", "leaning", "leans"),
    "leap": ("leapt", "leaped", "leaping", "leaps"),
    "learn": ("learnt", "learned", "learning", "learns"),
    "leave": ("leaving", "leaves"),
    "lend": ("lent", "lending", "lends"),
    "let": ("letting", "lets"),
    "lie": ("lain", "lying", "lies"),
    "light": ("lit", "lighted", "lighting", "lights"),
    "lose": ("lost", "losing", "loses"),
    "make": ("made", "making", "makes"),
    "mean": ("meant", "meaning", "means"),
    "meet": ("met", "meeting", "meets"),
    "mislead": ("misled", "misleading", "misleads"),
    "mistake": ("mistook", "mistaken", "mistaking", "mistakes"),
    "offset": ("offsetting", "offsets"),
    "outgrow": ("outgrew", "outgrown", "outgrowing", "outgrows"),
    "overcome": ("overcame", "overcoming", "overcomes"),
    "oversee": ("oversaw", "overseen", "overseeing", "oversees"),
    "overtake": ("overtook", "overtaken", "overtaking", "overtakes"),
    "overthrow": ("overthrew", "overthrown", "overthrowing", "overthrows"),
    "pay": ("paid", "paying", "pays"),
    "prove": ("proved", "proven", "proving", "proves"),
    "put": ("putting", "puts"),
    "quit": ("quitting", "quits"),
    "rebuild": ("rebuilt", "rebuilding", "rebuilds"),
    "repay": ("repaid", "repaying", "repays"),
    "rewrite": ("rewrote", "rewritten", "rewriting", "rewrites"),
    "ride": ("rode", "ridden", "riding", "rides"),
    "ring": ("rang", "rung", "ringing", "rings"),
    "rise": ("risen", "rising", "rises"),
    "run": ("ran", "running", "runs"),
    "say": ("said", "saying", "says"),
    "see": ("seen", "seeing", "sees"),
    "seek": ("sought", "seeking", "seeks"),
    "sell": ("sold", "selling", "sells"),
    "send": ("sent", "sending", "sends"),
    "set": ("setting", "sets"),
    "shake": ("shook", "shaken", "shaking", "shakes"),
    "shed": ("shedding", "sheds"),
    "shine": ("shone", "shining", "shines"),
    "shoot": ("shot", "shooting", "shoots"),
    "show": ("showed", "shown", "showing", "shows"),
    "shrink": ("shrank", "shrunk", "shrinking", "shrinks"),
    "shut": ("shutting", "shuts"),
    "sing": ("sang", "sung", "singing", "sings"),
    "sink": ("sank", "sunk", "sinking", "sinks"),
    "sit": ("sat", "sitting", "sits"),
    "sleep": ("slept", "sleeping", "sleeps"),
    "slide": ("slid", "sliding", "slides"),
    "speak": ("spoke", "spoken", "speaking", "speaks"),
    "speed": ("sped", "speeded", "speeding", "speeds"),
    "spend": ("spent", "spending", "spends"),
    "spill": ("spilt", "spilled", "spilling", "spills"),
    "spin": ("spun", "spinning", "spins"),
    "split": ("splitting", "splits"),
    "spoil": ("spoilt", "spoiled", "spoiling", "spoils"),
    "spread": ("spreading", "spreads"),
    "spring": ("sprang", "sprung", "springing", "springs"),
    "stand": ("stood", "standing", "stands"),
    "steal": ("stole", "stolen", "stealing", "steals"),
    "stick": ("stuck", "sticking", "sticks"),
    "sting": ("stung", "stinging", "stings"),
    "stride": ("strode", "stridden", "striding", "strides"),
    "strike": ("struck", "striking", "strikes"),
    "strive": ("strove", "striven", "striving", "strives"),
    "swear": ("swore", "sworn", "swearing", "swears"),
    "sweep": ("swept", "sweeping", "sweeps"),
    "swell": ("swelled", "swollen", "swelling", "swells"),
    "swim": ("swam", "swum", "swimming", "swims"),
    "swing": ("swung", "swinging", "swings"),
    "take": ("took", "taken", "taking", "takes"),
    "teach": ("taught", "teaching", "teaches"),
    "tear": ("tore", "torn", "tearing", "tears"),
    "tell": ("told", "telling", "tells"),
    "think": ("thought", "thinking", "thinks"),
    "thrive": ("thrived", "throve", "thriving", "thrives"),
    "throw": ("threw", "thrown", "throwing", "throws"),
    "tread": ("trod", "trodden", "treading", "treads"),
    "undergo": ("underwent", "undergone", "undergoing", "undergoes"),
    "underlie": ("underlay", "underlain", "underlying", "underlies"),
    "understand": ("understood", "understanding", "understands"),
    "undertake": ("undertook", "undertaken", "undertaking", "undertakes"),
    "undo": ("undid", "undone", "undoing", "undoes"),
    "unwind": ("unwound", "unwinding", "unwinds"),
    "uphold": ("upheld", "upholding", "upholds"),
    "upset": ("upsetting", "upsets"),
    "wake": ("woke", "woken", "waking", "wakes"),
    "wear": ("wore", "worn", "wearing", "wears"),
    "weave": ("wove", "woven", "weaving", "weaves"),
    "weep": ("wept", "weeping", "weeps"),
    "win": ("won", "winning", "wins"),
    "wind": ("winding", "winds"),
    "withdraw": ("withdrew", "withdrawn", "withdrawing", "withdraws"),
    "withhold": ("withheld", "withholding", "withholds"),
    "withstand": ("withstood", "withstanding", "withstands"),
    "wring": ("wrung", "wringing", "wrings"),
    "write": ("wrote", "written", "writing", "writes"),
}

# Curated irregular & academic Latin/Greek noun plurals
IRREGULAR_NOUN_PLURALS: dict[str, tuple[str, ...]] = {
    "analysis": ("analyses",),
    "antenna": ("antennae", "antennas"),
    "appendix": ("appendices", "appendixes"),
    "aquarium": ("aquaria", "aquariums"),
    "auditorium": ("auditoria", "auditoriums"),
    "automaton": ("automata",),
    "axis": ("axes",),
    "bacterium": ("bacteria",),
    "basis": ("bases",),
    "bureau": ("bureaux", "bureaus"),
    "calf": ("calves",),
    "child": ("children",),
    "crisis": ("crises",),
    "criterion": ("criteria",),
    "curriculum": ("curricula", "curriculums"),
    "datum": ("data",),
    "diagnosis": ("diagnoses",),
    "ellipsis": ("ellipses",),
    "focus": ("foci", "focuses"),
    "foot": ("feet",),
    "formula": ("formulae", "formulas"),
    "fungus": ("fungi", "funguses"),
    "genus": ("genera",),
    "goose": ("geese",),
    "half": ("halves",),
    "hypothesis": ("hypotheses",),
    "index": ("indices", "indexes"),
    "knife": ("knives",),
    "larva": ("larvae",),
    "leaf": ("leaves",),
    "life": ("lives",),
    "loaf": ("loaves",),
    "man": ("men",),
    "medium": ("media", "mediums"),
    "memorandum": ("memoranda", "memorandums"),
    "metamorphosis": ("metamorphoses",),
    "millennium": ("millennia", "millenniums"),
    "mouse": ("mice",),
    "nucleus": ("nuclei",),
    "oasis": ("oases",),
    "ox": ("oxen",),
    "parenthesis": ("parentheses",),
    "person": ("people",),
    "phenomenon": ("phenomena",),
    "plateau": ("plateaux", "plateaus"),
    "radius": ("radii",),
    "referendum": ("referenda", "referendums"),
    "scarf": ("scarves", "scarfs"),
    "self": ("selves",),
    "shelf": ("shelves",),
    "spectrum": ("spectra", "spectrums"),
    "stimulus": ("stimuli",),
    "stratum": ("strata",),
    "syllabus": ("syllabi", "syllabuses"),
    "synopsis": ("synopses",),
    "synthesis": ("syntheses",),
    "thesis": ("theses",),
    "thief": ("thieves",),
    "tooth": ("teeth",),
    "vertex": ("vertices",),
    "vortex": ("vortices",),
    "wife": ("wives",),
    "wolf": ("wolves",),
    "woman": ("women",),
}

# Stressed-CVC consonant-doubling verbs (exact whitelist, synced with 00-word-families.js)
VERB_DOUBLE_FINAL = frozenset(
    (
        "bag ban bar bat beg bet bid bin blot blur brag brim bud cap chat chip chop clap "
        "clip clog clot club cram crop cut dab dam dig dim dip dot drag drip drop drug "
        "drum dub fan fit flag flap flip flog flop fret get grab grin grip hit hop hug "
        "hum jam jog jot kid knit knot lag lap let log lop map mat mob mop mug nab nag "
        "nap net nod pad pat peg pen pet pin pit plan plot plug pop prod prop put quit quiz "
        "ram rap rid rig rim rip rob rot rub run sag scar scan scrap scrub set shed shin "
        "ship shop shrug shut sin sip sit skid skim skip slam slap slim slip slit slog "
        "slop slot slum slur snap snip sob span spin spit split spot spur stab star stem "
        "step stir stop strap strip stun sub sum swap swim tag tan tap thin throb thud "
        "tin tip top trap trek trim trot tub tug vet wad wag wed wet whip whir win wrap "
        "zap zip acquit admit allot annul appal befit begin beset commit compel concur "
        "confer control defer demur deter dispel distil embed emit enrol equip excel "
        "expel extol forbid forget format fulfil handicap impel incur infer input instil "
        "inter kidnap occur offset omit outbid output overlap overrun outstrip outwit patrol "
        "permit prefer propel rebel rebut recap recur refer refit regret remit repel reset "
        "resit resubmit retrofit submit transfer transmit undercut underpin upset"
    ).split()
)

VERB_UK_US_DBL = frozenset(
    (
        "cancel travel label model level rival panel channel signal fuel counsel equal "
        "imperil libel marvel pedal spiral swivel tunnel unravel worship quarrel shovel "
        "total dial marshal enamel pencil snorkel"
    ).split()
)

VERB_IC_CK = frozenset({"mimic", "panic", "traffic", "picnic", "frolic"})
VERB_KEEP_E_ING = frozenset(
    {
        "be",
        "see",
        "flee",
        "free",
        "agree",
        "disagree",
        "guarantee",
        "decree",
        "referee",
        "foresee",
        "oversee",
        "knee",
        "dye",
        "eye",
        "singe",
        "binge",
        "tinge",
        "canoe",
        "tiptoe",
        "hoe",
        "shoe",
    }
)

# Function words / prepositions / conjunctions that must never be auto-inflected
NO_INFLECT_WORDS = frozenset(
    {
        "about",
        "above",
        "across",
        "after",
        "against",
        "albeit",
        "along",
        "already",
        "also",
        "although",
        "always",
        "amid",
        "amidst",
        "among",
        "amongst",
        "around",
        "because",
        "before",
        "behind",
        "below",
        "beneath",
        "beside",
        "besides",
        "between",
        "beyond",
        "both",
        "despite",
        "during",
        "either",
        "else",
        "enough",
        "even",
        "ever",
        "every",
        "except",
        "furthermore",
        "hence",
        "here",
        "however",
        "inside",
        "instead",
        "into",
        "just",
        "less",
        "likewise",
        "many",
        "meanwhile",
        "more",
        "moreover",
        "most",
        "much",
        "neither",
        "never",
        "nevertheless",
        "nonetheless",
        "nothing",
        "nowhere",
        "often",
        "once",
        "only",
        "onto",
        "otherwise",
        "outside",
        "over",
        "perhaps",
        "quite",
        "rather",
        "seldom",
        "several",
        "since",
        "some",
        "sometimes",
        "somewhat",
        "somewhere",
        "still",
        "such",
        "than",
        "that",
        "then",
        "there",
        "therefore",
        "these",
        "this",
        "those",
        "though",
        "through",
        "throughout",
        "thus",
        "together",
        "toward",
        "towards",
        "under",
        "underneath",
        "unless",
        "unlike",
        "until",
        "upon",
        "very",
        "whereas",
        "whereby",
        "whether",
        "which",
        "while",
        "whilst",
        "within",
        "without",
    }
)

# Common distinct English words that auto-inflection must NEVER overwrite/create as a secondary hit
INFLECTION_COLLISION_BLOCKLIST = frozenset(
    {
        "found",
        "left",
        "lay",
        "saw",
        "fell",
        "felt",
        "ground",
        "bound",
        "wound",
        "rose",
        "band",
        "cord",
        "feed",
        "need",
        "seed",
        "weed",
        "reed",
        "deed",
        "heed",
        "bleed",
        "breed",
        "creed",
        "greed",
        "speed",
        "steed",
        "lead",
        "read",
        "wind",
        "tear",
        "bear",
        "wear",
        "close",
        "use",
        "being",
        "doing",
        "going",
        "having",
        "ring",
        "sing",
        "king",
        "wing",
        "thing",
        "bring",
        "spring",
        "string",
        "long",
        "song",
        "strong",
        "wrong",
        "even",
        "ever",
        "over",
        "under",
        "after",
        "other",
        "better",
        "best",
        "worse",
        "worst",
        "less",
        "least",
        "more",
        "most",
        "still",
        "well",
        "just",
        "only",
        "very",
        "quite",
        "mine",
        "fine",
        "line",
        "side",
        "wide",
        "hide",
        "ride",
        "shed",
        "bed",
        "red",
        "fed",
        "led",
        "aid",
        "paid",
        "laid",
        "said",
        "made",
        "mode",
        "code",
        "node",
        "rode",
        "hand",
        "land",
        "sand",
        "bond",
        "fond",
        "pond",
        "fund",
        "kind",
        "mind",
        "bold",
        "cold",
        "fold",
        "gold",
        "hold",
        "sold",
        "told",
        "card",
        "hard",
        "ward",
        "yard",
        "word",
        "lord",
        "bird",
        "herd",
        "axes",
        "bases",
        "lives",
        "leaves",
        "cover",
        "layer",
        "curly",
    }
)

_NON_VERB_SUFFIX_RE = re.compile(
    r"(?:ation|ition|ution|ction|ption|sion|ment|ness|ity|ance|ence|ism|ist|"
    r"ship|hood|ous|ful|less|able|ible|ary|ory|ly|ive|dom|logy|graphy|metry|"
    r"nomy|cracy|ics|sis|tis|ium|ian|ese)$"
)
_NON_PLURAL_SUFFIX_RE = re.compile(
    r"(?:ly|ous|ful|less|able|ible|ing|ed|ish|esque|ward|wards|wise)$"
)
_LOOKALIKE_CAT_RE = re.compile(r"(?:形近|音形|同根|象形|同音|近音)")
_LOOKALIKE_ID_RE = re.compile(r"^vg_(?:lk|t5)")
_REG_POS_VERB_RE = re.compile(r"(?:^|[\s;；,/（(])(?:v|vt|vi|vlink)\.", re.IGNORECASE)
_REG_POS_NOUN_RE = re.compile(r"(?:^|[\s;；,/（(])n\.", re.IGNORECASE)
_REG_POS_ADJ_ADV_RE = re.compile(r"(?:^|[\s;；,/（(])(?:adj|adv|prep|conj)\.", re.IGNORECASE)


def _expand_single_uk_us(word: str) -> set[str]:
    """Return unambiguous UK/US spelling variants for a single lowercase word."""
    w = _norm_key(word)
    if not w or not w.isalpha():
        return set()
    out: set[str] = set()
    direct = UK_US_EXACT_MAP.get(w)
    if direct:
        out.update(direct)

    # Systematic -ise/-ize family with strict etymology guards
    if w.endswith("isation") and len(w) >= 9:
        out.add(w[:-7] + "ization")
    elif w.endswith("ization") and len(w) >= 9:
        out.add(w[:-7] + "isation")
    elif w.endswith("isations") and len(w) >= 10:
        out.add(w[:-8] + "izations")
    elif w.endswith("izations") and len(w) >= 10:
        out.add(w[:-8] + "isations")
    elif w.endswith("isable") and len(w) >= 8:
        stem = w[:-4] + "e"
        if stem not in FIXED_ISE_STEMS:
            out.add(w[:-6] + "izable")
    elif w.endswith("izable") and len(w) >= 8:
        stem = w[:-4] + "e"
        if stem not in FIXED_IZE_STEMS:
            out.add(w[:-6] + "isable")
    elif w.endswith("ised") and len(w) >= 6:
        stem = w[:-1]
        if stem not in FIXED_ISE_STEMS:
            out.add(w[:-4] + "ized")
    elif w.endswith("ized") and len(w) >= 6:
        stem = w[:-1]
        if stem not in FIXED_IZE_STEMS:
            out.add(w[:-4] + "ised")
    elif w.endswith("ising") and len(w) >= 7:
        stem = w[:-3] + "e"
        if stem not in FIXED_ISE_STEMS:
            out.add(w[:-5] + "izing")
    elif w.endswith("izing") and len(w) >= 7:
        stem = w[:-3] + "e"
        if stem not in FIXED_IZE_STEMS:
            out.add(w[:-5] + "ising")
    elif w.endswith("iser") and len(w) >= 6:
        stem = w[:-1]
        if stem not in FIXED_ISE_STEMS:
            out.add(w[:-4] + "izer")
    elif w.endswith("izer") and len(w) >= 6:
        stem = w[:-1]
        if stem not in FIXED_IZE_STEMS:
            out.add(w[:-4] + "iser")
    elif w.endswith("isers") and len(w) >= 7:
        stem = w[:-2]
        if stem not in FIXED_ISE_STEMS:
            out.add(w[:-5] + "izers")
    elif w.endswith("izers") and len(w) >= 7:
        stem = w[:-2]
        if stem not in FIXED_IZE_STEMS:
            out.add(w[:-5] + "isers")
    elif w.endswith("ises") and len(w) >= 7:
        stem = w[:-1]
        if stem not in FIXED_ISE_STEMS:
            out.add(w[:-4] + "izes")
    elif w.endswith("izes") and len(w) >= 7:
        stem = w[:-1]
        if stem not in FIXED_IZE_STEMS:
            out.add(w[:-4] + "ises")
    elif w.endswith("ise") and len(w) >= 6:
        if w not in FIXED_ISE_STEMS:
            out.add(w[:-3] + "ize")
    elif w.endswith("ize") and len(w) >= 6:
        if w not in FIXED_IZE_STEMS:
            out.add(w[:-3] + "ise")

    out.discard(w)
    return out


def expand_uk_us_variants(key: str) -> set[str]:
    """Return clean UK/US spelling variants for a single word or short phrase."""
    norm = _norm_key(key)
    if not norm:
        return set()
    if " " not in norm:
        return _expand_single_uk_us(norm)
    parts = norm.split(" ")
    if len(parts) > 5:
        return set()
    out: set[str] = set()
    for idx, tok in enumerate(parts):
        alts = _expand_single_uk_us(tok)
        for alt in alts:
            rebuilt = parts[:idx] + [alt] + parts[idx + 1 :]
            out.add(" ".join(rebuilt))
    out.discard(norm)
    return out


def expand_safe_inflections(word: str, reg_hint: str = "") -> set[str]:
    """Generate clean regular and irregular inflections for a canonical word or phrasal verb."""
    w = _norm_key(word)
    if not w or len(w) < 3:
        return set()
    if " " in w:
        # Phrasal verb head inflection (2..3 tokens starting with an irregular verb head)
        parts = w.split(" ")
        if 2 <= len(parts) <= 3 and parts[0] in IRREGULAR_VERB_INFLECTIONS:
            tail = " ".join(parts[1:])
            return {f"{head_form} {tail}" for head_form in IRREGULAR_VERB_INFLECTIONS[parts[0]]}
        return set()
    if not w.isalpha() or w in NO_INFLECT_WORDS:
        return set()

    out: set[str] = set()
    reg = str(reg_hint or "")
    has_v = bool(_REG_POS_VERB_RE.search(reg))
    has_n = bool(_REG_POS_NOUN_RE.search(reg))
    has_adj_adv = bool(_REG_POS_ADJ_ADV_RE.search(reg))
    explicit_pos = has_v or has_n or has_adj_adv

    # 1. Irregular verbs
    if w in IRREGULAR_VERB_INFLECTIONS and (not explicit_pos or has_v):
        out.update(IRREGULAR_VERB_INFLECTIONS[w])

    # 2. Irregular noun plurals
    if w in IRREGULAR_NOUN_PLURALS and (not explicit_pos or has_n):
        out.update(IRREGULAR_NOUN_PLURALS[w])

    # 3. Regular plural / 3rd-person singular (-s / -es / -ies)
    allow_s = (has_v or has_n) or (not explicit_pos and not _NON_PLURAL_SUFFIX_RE.search(w))
    if allow_s and w not in IRREGULAR_VERB_INFLECTIONS:
        if len(w) >= 3 and w.endswith("y") and w[-2] not in "aeiou":
            out.add(w[:-1] + "ies")
        elif w.endswith(("sh", "ch", "x", "z")) or (
            w.endswith("s") and not w.endswith(("ous", "less", "ness", "ics", "sis", "tis", "is", "us"))
        ):
            out.add(w + "es")
        elif not w.endswith("s"):
            out.add(w + "s")

    # 4. Regular verb past/participle (-ed / -ing)
    allow_verb = has_v or (
        not explicit_pos
        and not _NON_VERB_SUFFIX_RE.search(w)
        and not w.endswith(("s", "ed", "ing"))
    )
    if allow_verb and w not in IRREGULAR_VERB_INFLECTIONS:
        if w in VERB_UK_US_DBL:
            ch = w[-1]
            out.update({w + "ed", w + ch + "ed", w + "ing", w + ch + "ing"})
        elif w == "focus":
            out.update({"focused", "focussed", "focusing", "focussing"})
        elif w in VERB_IC_CK:
            out.update({w + "ked", w + "king"})
        elif w in VERB_KEEP_E_ING:
            out.update({w + "d", w + "ing"})
        elif w.endswith("ie"):
            out.update({w + "d", w[:-2] + "ying"})
        elif w in VERB_DOUBLE_FINAL:
            ch = w[-1]
            out.update({w + ch + "ed", w + ch + "ing"})
        elif len(w) >= 3 and w.endswith("y") and w[-2] not in "aeiou":
            out.update({w[:-1] + "ied", w + "ing"})
        elif w.endswith("e"):
            out.update({w + "d", w[:-1] + "ing"})
        else:
            out.update({w + "ed", w + "ing"})

    out.discard(w)
    return out


def is_lookalike_group(grp: dict[str, Any]) -> bool:
    """Return True if a visual group belongs to the look-alike/spelling/root-twin angle."""
    if not isinstance(grp, dict):
        return False
    if _LOOKALIKE_CAT_RE.search(str(grp.get("category") or "")):
        return True
    if _LOOKALIKE_ID_RE.match(str(grp.get("id") or "")):
        return True
    for it in grp.get("items") or []:
        if isinstance(it, dict) and isinstance(it.get("vis"), dict) and it["vis"].get("hl"):
            return True
    return False


def configure_utf8_stdio() -> None:
    """Ensure UTF-8 console output on Windows without crashing on non-UTF-8 codepages."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _is_non_empty_str(val: Any) -> bool:
    return isinstance(val, str) and bool(val.strip())


def _is_int_strict(val: Any) -> bool:
    return isinstance(val, int) and not isinstance(val, bool)


def _norm_key(text: str) -> str:
    return " ".join(str(text or "").strip().lower().split())


def _escape_script_close(text: str) -> str:
    return CLOSE_SCRIPT_RE.sub(r"<\/\1", text)


def _check_hygiene_text(raw: str, ctx: str, errors: list[str]) -> None:
    if FORBIDDEN_TERM_TINGXIE in raw:
        errors.append(f"{ctx}: contains forbidden Chinese dictation term")
    urls = EXTERNAL_URL_RE.findall(raw)
    if urls:
        sample = ", ".join(urls[:3])
        errors.append(f"{ctx}: contains forbidden external URL(s): {sample}")


def _validate_item(
    item: Any,
    archetype: str,
    ictx: str,
    seen_words_in_group: set[str],
    errors: list[str],
) -> dict[str, Any] | None:
    if not isinstance(item, dict):
        errors.append(f"{ictx}: item must be an object")
        return None

    w = item.get("w")
    if not _is_non_empty_str(w):
        errors.append(f"{ictx}.w: required non-empty string")
        w_clean = ""
    else:
        w_clean = w.strip()
        w_norm = _norm_key(w_clean)
        if w_norm in seen_words_in_group:
            errors.append(f"{ictx}.w: duplicate word {w_clean!r} in same group")
        else:
            seen_words_in_group.add(w_norm)

    cn = item.get("cn")
    if not _is_non_empty_str(cn):
        errors.append(f"{ictx}.cn: required non-empty string")
        cn_clean = ""
    else:
        cn_clean = cn.strip()

    tag = item.get("tag")
    if not _is_non_empty_str(tag):
        errors.append(f"{ictx}.tag: required non-empty string (<= {MAX_TAG_LEN} chars)")
        tag_clean = ""
    else:
        tag_clean = tag.strip()
        if len(tag_clean) > MAX_TAG_LEN:
            errors.append(
                f"{ictx}.tag: {tag_clean!r} exceeds {MAX_TAG_LEN} chars ({len(tag_clean)})"
            )

    reg = item.get("reg")
    if not _is_non_empty_str(reg):
        errors.append(f"{ictx}.reg: required non-empty string (<= {MAX_REG_LEN} chars)")
        reg_clean = ""
    else:
        reg_clean = reg.strip()
        if len(reg_clean) > MAX_REG_LEN:
            errors.append(
                f"{ictx}.reg: {reg_clean!r} exceeds {MAX_REG_LEN} chars ({len(reg_clean)})"
            )

    diff = item.get("diff")
    if not _is_non_empty_str(diff):
        errors.append(f"{ictx}.diff: required non-empty string")
        diff_clean = ""
    else:
        diff_clean = diff.strip()

    colloc = item.get("colloc")
    if not _is_non_empty_str(colloc):
        errors.append(f"{ictx}.colloc: required non-empty string")
        colloc_clean = ""
    else:
        colloc_clean = colloc.strip()

    aliases_clean: list[str] = []
    if "aliases" in item and item["aliases"] is not None:
        raw_aliases = item["aliases"]
        if not isinstance(raw_aliases, list):
            errors.append(f"{ictx}.aliases: must be a list of non-empty strings")
        else:
            seen_alias: set[str] = set()
            for a_idx, a_val in enumerate(raw_aliases):
                if not _is_non_empty_str(a_val):
                    errors.append(f"{ictx}.aliases[{a_idx}]: must be a non-empty string")
                else:
                    a_clean = a_val.strip()
                    a_norm = _norm_key(a_clean)
                    if a_norm not in seen_alias:
                        seen_alias.add(a_norm)
                        aliases_clean.append(a_clean)

    vis = item.get("vis")
    vis_clean: dict[str, Any] = {}
    if not isinstance(vis, dict):
        errors.append(f"{ictx}.vis: required object")
    else:
        accent = vis.get("accent")
        if not isinstance(accent, str) or accent not in VALID_ACCENTS:
            errors.append(
                f"{ictx}.vis.accent: must be one of {sorted(VALID_ACCENTS)}, got {accent!r}"
            )
        else:
            vis_clean["accent"] = accent

        def _check_glyph(required: bool) -> None:
            g_val = vis.get("glyph")
            if g_val is None or (isinstance(g_val, str) and not g_val.strip()):
                if required:
                    errors.append(f"{ictx}.vis.glyph: required glyph ID from shared registry")
                return
            if not isinstance(g_val, str) or g_val.strip() not in VALID_GLYPHS:
                errors.append(
                    f"{ictx}.vis.glyph: unknown glyph {g_val!r} (must be in shared glyph registry)"
                )
            else:
                vis_clean["glyph"] = g_val.strip()

        if archetype == "curve":
            shape = vis.get("shape")
            if not isinstance(shape, str) or shape not in VALID_CURVE_SHAPES:
                errors.append(
                    f"{ictx}.vis.shape: must be one of {sorted(VALID_CURVE_SHAPES)}, got {shape!r}"
                )
            else:
                vis_clean["shape"] = shape
            level = vis.get("level")
            if not _is_int_strict(level) or not (10 <= level <= 100):
                errors.append(f"{ictx}.vis.level: must be an integer in 10..100, got {level!r}")
            else:
                vis_clean["level"] = level
            _check_glyph(required=False)

        elif archetype == "scale":
            rank = vis.get("rank")
            if not _is_int_strict(rank) or not (1 <= rank <= 100):
                errors.append(f"{ictx}.vis.rank: must be an integer in 1..100, got {rank!r}")
            else:
                vis_clean["rank"] = rank
            _check_glyph(required=False)

        elif archetype == "scene":
            _check_glyph(required=True)

        elif archetype == "space":
            pos = vis.get("pos")
            if not isinstance(pos, str) or pos not in VALID_SPACE_POS:
                errors.append(
                    f"{ictx}.vis.pos: must be one of {sorted(VALID_SPACE_POS)}, got {pos!r}"
                )
            else:
                vis_clean["pos"] = pos
            _check_glyph(required=False)

        elif archetype == "matrix":
            _check_glyph(required=True)
            target = vis.get("target")
            if not _is_non_empty_str(target):
                errors.append(
                    f"{ictx}.vis.target: required non-empty string (<= {MAX_MATRIX_TARGET_LEN} chars)"
                )
            else:
                t_clean = target.strip()
                if len(t_clean) > MAX_MATRIX_TARGET_LEN:
                    errors.append(
                        f"{ictx}.vis.target: {t_clean!r} exceeds {MAX_MATRIX_TARGET_LEN} chars ({len(t_clean)})"
                    )
                else:
                    vis_clean["target"] = t_clean
            cue = vis.get("cue")
            if not _is_non_empty_str(cue):
                errors.append(
                    f"{ictx}.vis.cue: required non-empty string (<= {MAX_MATRIX_CUE_LEN} chars)"
                )
            else:
                c_clean = cue.strip()
                if len(c_clean) > MAX_MATRIX_CUE_LEN:
                    errors.append(
                        f"{ictx}.vis.cue: {c_clean!r} exceeds {MAX_MATRIX_CUE_LEN} chars ({len(c_clean)})"
                    )
                else:
                    vis_clean["cue"] = c_clean

        elif archetype == "flow":
            has_step = "step" in vis and vis["step"] is not None
            has_role = "role" in vis and vis["role"] is not None
            if not has_step and not has_role:
                errors.append(
                    f"{ictx}.vis: flow item requires 'step' (int 1..6) or 'role' ({sorted(VALID_FLOW_ROLES)})"
                )
            if has_step:
                step = vis["step"]
                if not _is_int_strict(step) or not (1 <= step <= 6):
                    errors.append(f"{ictx}.vis.step: must be an integer in 1..6, got {step!r}")
                else:
                    vis_clean["step"] = step
            if has_role:
                role = vis["role"]
                if not isinstance(role, str) or role not in VALID_FLOW_ROLES:
                    errors.append(
                        f"{ictx}.vis.role: must be one of {sorted(VALID_FLOW_ROLES)}, got {role!r}"
                    )
                else:
                    vis_clean["role"] = role
            arrow = vis.get("arrow")
            if not isinstance(arrow, str) or arrow not in VALID_FLOW_ARROWS:
                errors.append(
                    f"{ictx}.vis.arrow: must be one of {sorted(VALID_FLOW_ARROWS)}, got {arrow!r}"
                )
            else:
                vis_clean["arrow"] = arrow
            _check_glyph(required=True)

        if "hl" in vis and vis["hl"] is not None:
            hl = vis["hl"]
            if not _is_non_empty_str(hl):
                errors.append(f"{ictx}.vis.hl: must be a non-empty string with *...* highlight")
            else:
                hl_clean = hl.strip()
                star_cnt = hl_clean.count("*")
                if star_cnt < 2 or star_cnt % 2 != 0 or "**" in hl_clean or not re.search(r"\*[^*]+\*", hl_clean):
                    errors.append(
                        f"{ictx}.vis.hl: {hl_clean!r} must contain balanced non-empty *...* highlight span(s)"
                    )
                elif w_clean and hl_clean.replace("*", "").lower() != w_clean.lower():
                    errors.append(
                        f"{ictx}.vis.hl: stripping '*' from {hl_clean!r} does not match w={w_clean!r}"
                    )
                else:
                    vis_clean["hl"] = hl_clean

    cleaned: dict[str, Any] = {
        "w": w_clean,
        "cn": cn_clean,
        "tag": tag_clean,
        "reg": reg_clean,
        "diff": diff_clean,
        "colloc": colloc_clean,
        "vis": vis_clean,
    }
    if aliases_clean:
        cleaned["aliases"] = aliases_clean
    return cleaned


def validate_visual_groups(
    raw_groups_with_sources: list[tuple[str, Any]],
) -> tuple[bool, list[dict[str, Any]], list[str], list[str], dict[str, int]]:
    """Validate an in-memory list of `(source_label, group_obj)` pairs.

    Returns `(ok, normalized_groups, errors, warnings, stats)`.
    """
    errors: list[str] = []
    warnings: list[str] = []
    normalized_groups: list[dict[str, Any]] = []
    seen_group_ids: dict[str, str] = {}
    canonical_words: set[str] = set()
    indexed_keys: set[str] = set()

    for idx, (src_label, grp) in enumerate(raw_groups_with_sources):
        gctx = f"{src_label}[{idx}]"
        if not isinstance(grp, dict):
            errors.append(f"{gctx}: group must be an object")
            continue

        gid = grp.get("id")
        if not isinstance(gid, str) or not GROUP_ID_RE.match(gid):
            errors.append(f"{gctx}.id: required string matching ^vg_[a-z0-9_]+$, got {gid!r}")
            gid_clean = ""
        else:
            gid_clean = gid
            gctx = f"{src_label} ({gid_clean})"
            if gid_clean in seen_group_ids:
                errors.append(
                    f"{gctx}.id: duplicate group id '{gid_clean}' (already defined in {seen_group_ids[gid_clean]})"
                )
            else:
                seen_group_ids[gid_clean] = src_label

        title = grp.get("title")
        if not _is_non_empty_str(title):
            errors.append(f"{gctx}.title: required non-empty string")
            title_clean = ""
        else:
            title_clean = title.strip()

        category = grp.get("category")
        if not _is_non_empty_str(category):
            errors.append(f"{gctx}.category: required non-empty string")
            cat_clean = ""
        else:
            cat_clean = category.strip()

        archetype = grp.get("archetype")
        if not isinstance(archetype, str) or archetype not in VALID_ARCHETYPES:
            errors.append(
                f"{gctx}.archetype: must be one of {sorted(VALID_ARCHETYPES)}, got {archetype!r}"
            )
            archetype_clean = ""
        else:
            archetype_clean = archetype

        layout_clean: str | None = None
        if "layout" in grp and grp["layout"] is not None:
            raw_layout = grp["layout"]
            if not isinstance(raw_layout, str) or not raw_layout.strip():
                errors.append(f"{gctx}.layout: must be a non-empty string when provided")
            else:
                lval = raw_layout.strip()
                if archetype_clean == "space" and lval not in VALID_SPACE_LAYOUTS:
                    errors.append(
                        f"{gctx}.layout: space layout must be one of {sorted(VALID_SPACE_LAYOUTS)}, got {lval!r}"
                    )
                elif archetype_clean == "scale" and lval not in VALID_SCALE_LAYOUTS:
                    errors.append(
                        f"{gctx}.layout: scale layout must be one of {sorted(VALID_SCALE_LAYOUTS)}, got {lval!r}"
                    )
                else:
                    layout_clean = lval

        related_clean: list[str] = []
        if "relatedGroups" in grp and grp["relatedGroups"] is not None:
            raw_rel = grp["relatedGroups"]
            if not isinstance(raw_rel, list):
                errors.append(f"{gctx}.relatedGroups: must be a list of group ID strings")
            else:
                seen_rel: set[str] = set()
                for r_idx, rid in enumerate(raw_rel):
                    if not isinstance(rid, str) or not GROUP_ID_RE.match(rid):
                        errors.append(
                            f"{gctx}.relatedGroups[{r_idx}]: invalid group id {rid!r}"
                        )
                    elif gid_clean and rid == gid_clean:
                        errors.append(f"{gctx}.relatedGroups[{r_idx}]: cannot self-reference {rid!r}")
                    elif rid not in seen_rel:
                        seen_rel.add(rid)
                        related_clean.append(rid)

        items = grp.get("items")
        cleaned_items: list[dict[str, Any]] = []
        if not isinstance(items, list):
            errors.append(f"{gctx}.items: required list of 2..6 items")
        else:
            if not (2 <= len(items) <= 6):
                errors.append(
                    f"{gctx}.items: must contain 2..6 items, got {len(items)}"
                )
            seen_words_in_group: set[str] = set()
            for it_idx, it in enumerate(items):
                ictx = f"{gctx}.items[{it_idx}]"
                cleaned_it = _validate_item(
                    it, archetype_clean, ictx, seen_words_in_group, errors
                )
                if cleaned_it is not None:
                    cleaned_items.append(cleaned_it)
                    if cleaned_it["w"]:
                        nk = _norm_key(cleaned_it["w"])
                        canonical_words.add(nk)
                        indexed_keys.add(nk)
                    for al in cleaned_it.get("aliases") or []:
                        indexed_keys.add(_norm_key(al))

        norm_grp: dict[str, Any] = {
            "id": gid_clean,
            "title": title_clean,
            "category": cat_clean,
            "archetype": archetype_clean,
            "items": cleaned_items,
        }
        if layout_clean is not None:
            norm_grp["layout"] = layout_clean
        if related_clean:
            norm_grp["relatedGroups"] = related_clean
        normalized_groups.append(norm_grp)

    # Cross-group integrity: every relatedGroups ID must exist
    valid_id_set = set(seen_group_ids.keys())
    for grp in normalized_groups:
        gid = grp.get("id") or "?"
        for rid in grp.get("relatedGroups") or []:
            if rid not in valid_id_set:
                errors.append(
                    f"group '{gid}'.relatedGroups: dangling group reference '{rid}'"
                )

    # Duplicate-pair / same-angle overlap audit (non-fatal warnings only; cross-angle reuse is allowed & desirable)
    same_angle_wordsets: dict[tuple[bool, frozenset[str]], list[tuple[str, str]]] = {}
    angle_buckets: dict[bool, list[tuple[str, str, frozenset[str]]]] = {False: [], True: []}
    for grp in normalized_groups:
        gid = grp.get("id") or "?"
        src = seen_group_ids.get(gid, "?")
        wset = frozenset(_norm_key(it["w"]) for it in grp.get("items") or [] if it.get("w"))
        if len(wset) < 2:
            continue
        is_lk = is_lookalike_group(grp)
        same_angle_wordsets.setdefault((is_lk, wset), []).append((gid, src))
        angle_buckets[is_lk].append((gid, src, wset))

    warned_pairs: set[tuple[str, str]] = set()
    for (is_lk, wset), members in same_angle_wordsets.items():
        if len(members) > 1:
            angle_lbl = "look-alike" if is_lk else "semantic"
            desc = ", ".join(f"{gid} ({src})" for gid, src in members)
            words_preview = " / ".join(sorted(wset))
            warnings.append(
                f"duplicate {angle_lbl} word-set [{words_preview}] shared by: {desc}"
            )
            for i in range(len(members)):
                for j in range(i + 1, len(members)):
                    pair_key = tuple(sorted((members[i][0], members[j][0])))
                    warned_pairs.add(pair_key)

    for is_lk, entries in angle_buckets.items():
        angle_lbl = "look-alike" if is_lk else "semantic"
        n_ent = len(entries)
        for i in range(n_ent):
            gid_a, src_a, set_a = entries[i]
            for j in range(i + 1, n_ent):
                gid_b, src_b, set_b = entries[j]
                if gid_a == gid_b:
                    continue
                pair_key = (gid_a, gid_b) if gid_a < gid_b else (gid_b, gid_a)
                if pair_key in warned_pairs:
                    continue
                shared = set_a & set_b
                if len(shared) < 2:
                    continue
                if set_a < set_b or set_b < set_a:
                    small_id, big_id = (gid_a, gid_b) if len(set_a) < len(set_b) else (gid_b, gid_a)
                    warnings.append(
                        f"subset {angle_lbl} overlap: '{small_id}' ({src_a if small_id == gid_a else src_b}) "
                        f"is contained in '{big_id}' ({src_b if big_id == gid_b else src_a}) "
                        f"on [{', '.join(sorted(shared))}]"
                    )
                    warned_pairs.add(pair_key)
                elif len(shared) >= 3:
                    warnings.append(
                        f"heavy {angle_lbl} overlap ({len(shared)} words): '{gid_a}' ({src_a}) & '{gid_b}' ({src_b}) "
                        f"share [{', '.join(sorted(shared))}]"
                    )
                    warned_pairs.add(pair_key)

    stats = {
        "groups": len(normalized_groups),
        "words": len(canonical_words),
        "index_keys": len(indexed_keys),
    }
    return len(errors) == 0, normalized_groups, errors, warnings, stats


def load_and_validate_visuals(
    visuals_dir: Path | None = None,
    *,
    allow_empty: bool = False,
) -> tuple[bool, list[dict[str, Any]], list[str], list[str], dict[str, int]]:
    """Read all `*.json` files in `visuals_dir` (sorted) and validate them."""
    vdir = Path(visuals_dir) if visuals_dir is not None else DEFAULT_VISUALS_DIR
    errors: list[str] = []
    warnings: list[str] = []
    stats = {"files": 0, "groups": 0, "words": 0, "index_keys": 0}

    if not vdir.exists() or not vdir.is_dir():
        if allow_empty:
            return True, [], errors, warnings, stats
        return False, [], [f"Visuals directory not found: {vdir}"], warnings, stats

    json_files = sorted(p for p in vdir.glob("*.json") if p.is_file())
    if not json_files:
        if allow_empty:
            return True, [], errors, warnings, stats
        return False, [], [f"No visual lexicon JSON files found in {vdir}"], warnings, stats

    stats["files"] = len(json_files)
    raw_groups_with_sources: list[tuple[str, Any]] = []

    for fp in json_files:
        try:
            raw_text = fp.read_text(encoding="utf-8-sig")
        except OSError as exc:
            errors.append(f"{fp.name}: failed to read ({exc})")
            continue

        _check_hygiene_text(raw_text, fp.name, errors)

        try:
            parsed = json.loads(raw_text)
        except json.JSONDecodeError as exc:
            errors.append(
                f"{fp.name}: invalid JSON (line {exc.lineno}, col {exc.colno}): {exc.msg}"
            )
            continue

        if isinstance(parsed, list):
            group_list = parsed
        elif isinstance(parsed, dict) and isinstance(parsed.get("groups"), list):
            group_list = parsed["groups"]
        else:
            errors.append(
                f"{fp.name}: root must be a JSON array of groups (or object with 'groups' array)"
            )
            continue

        for grp in group_list:
            raw_groups_with_sources.append((fp.name, grp))

    ok_groups, normalized_groups, grp_errors, grp_warnings, grp_stats = validate_visual_groups(
        raw_groups_with_sources
    )
    errors.extend(grp_errors)
    warnings.extend(grp_warnings)
    stats.update(grp_stats)
    return (len(errors) == 0 and ok_groups), normalized_groups, errors, warnings, stats


def build_visual_payload(groups: list[dict[str, Any]]) -> dict[str, Any]:
    """Assemble the compact runtime payload for `window.__IELTS_VISUAL_LEXICON__`.

    Three-pass indexing guarantees high precision and zero false collisions:
      1. Explicit canonical `item.w` and `item.aliases`.
      2. Clean bidirectional UK/US spelling equivalents for all explicit keys.
      3. Collision-safe regular & irregular inflections (plus their UK/US variants)
         only for keys that do not collide with explicit entries or common homographs.
    """
    groups_map: dict[str, dict[str, Any]] = {}
    index_map: dict[str, list[str]] = {}
    canonical_words: set[str] = set()
    canonical_records: list[tuple[str, str, str]] = []  # (w_norm, reg, gid)

    def _add_index(key: str, gid: str) -> None:
        if not key:
            return
        bucket = index_map.setdefault(key, [])
        if gid not in bucket:
            bucket.append(gid)

    # Pass 1: Explicit canonical words & aliases
    for grp in groups:
        gid = grp["id"]
        groups_map[gid] = grp
        for item in grp.get("items") or []:
            w_norm = _norm_key(item["w"])
            if w_norm:
                canonical_words.add(w_norm)
                canonical_records.append((w_norm, str(item.get("reg") or ""), gid))
                _add_index(w_norm, gid)
            for alias in item.get("aliases") or []:
                a_norm = _norm_key(alias)
                if a_norm:
                    _add_index(a_norm, gid)

    explicit_keys = frozenset(index_map.keys())

    # Pass 2: Bidirectional UK/US spelling equivalents for all explicit keys
    uk_us_additions: list[tuple[str, list[str]]] = []
    for key in explicit_keys:
        gids = index_map[key]
        for variant in expand_uk_us_variants(key):
            uk_us_additions.append((variant, list(gids)))
    for variant, gids in uk_us_additions:
        for gid in gids:
            _add_index(variant, gid)

    protected_keys = frozenset(index_map.keys())

    # Pass 3: Collision-safe regular & irregular inflections for canonical words
    for w_norm, reg_hint, gid in canonical_records:
        for form in expand_safe_inflections(w_norm, reg_hint):
            if form in protected_keys or form in INFLECTION_COLLISION_BLOCKLIST:
                continue
            _add_index(form, gid)
            for uk_us_form in expand_uk_us_variants(form):
                if uk_us_form in protected_keys or uk_us_form in INFLECTION_COLLISION_BLOCKLIST:
                    continue
                _add_index(uk_us_form, gid)

    sorted_index = {k: index_map[k] for k in sorted(index_map.keys())}
    return {
        "version": 1,
        "groupCount": len(groups_map),
        "wordCount": len(canonical_words),
        "indexCount": len(sorted_index),
        "groups": groups_map,
        "index": sorted_index,
    }


def _trim_trailing_none(seq: list[Any]) -> list[Any]:
    end = len(seq)
    while end > 0 and seq[end - 1] is None:
        end -= 1
    return seq[:end]


def _build_freq_table(counter: Counter, *, min_freq: int = 1) -> tuple[list[str], dict[str, int]]:
    items = sorted(
        ((k, cnt) for k, cnt in counter.items() if cnt >= min_freq),
        key=lambda kv: (-kv[1], kv[0]),
    )
    table = [k for k, _ in items]
    lookup = {k: i for i, k in enumerate(table)}
    return table, lookup


def encode_visual_payload_v2(v1_payload: dict[str, Any]) -> dict[str, Any]:
    """Losslessly compact a V1 visual lexicon payload into V2 tuple + interned-table + delta-index format.

    Runtime hydration in `08b-visual-lexicon.js` (and `hydrate_visual_payload_v2` below) reconstructs
    the exact V1 `{ version: 1, groupCount, wordCount, indexCount, groups, index }` structure.
    """
    if v1_payload.get("version") == 2:
        return v1_payload

    groups_map = v1_payload.get("groups") or {}
    index_map = v1_payload.get("index") or {}
    group_list = list(groups_map.values())
    gid_to_int = {grp["id"]: idx for idx, grp in enumerate(group_list)}

    cat_c: Counter = Counter()
    arch_c: Counter = Counter()
    layout_c: Counter = Counter()
    reg_c: Counter = Counter()
    acc_c: Counter = Counter()
    shape_c: Counter = Counter()
    glyph_c: Counter = Counter()
    pos_c: Counter = Counter()
    role_c: Counter = Counter()
    arrow_c: Counter = Counter()

    for grp in group_list:
        cat_c[grp["category"]] += 1
        arch_c[grp["archetype"]] += 1
        if "layout" in grp and grp["layout"] is not None:
            layout_c[grp["layout"]] += 1
        for it in grp.get("items") or []:
            reg_c[it["reg"]] += 1
            vis = it.get("vis") or {}
            if "accent" in vis:
                acc_c[vis["accent"]] += 1
            if "shape" in vis:
                shape_c[vis["shape"]] += 1
            if "glyph" in vis:
                glyph_c[vis["glyph"]] += 1
            if "pos" in vis:
                pos_c[vis["pos"]] += 1
            if "role" in vis:
                role_c[vis["role"]] += 1
            if "arrow" in vis:
                arrow_c[vis["arrow"]] += 1

    cats, cat_map = _build_freq_table(cat_c)
    archs, arch_map = _build_freq_table(arch_c)
    layouts, layout_map = _build_freq_table(layout_c)
    regs, reg_map = _build_freq_table(reg_c, min_freq=2)
    accs, acc_map = _build_freq_table(acc_c)
    shapes, shape_map = _build_freq_table(shape_c)
    glyphs, glyph_map = _build_freq_table(glyph_c)
    poses, pos_map = _build_freq_table(pos_c)
    roles, role_map = _build_freq_table(role_c)
    arrows, arrow_map = _build_freq_table(arrow_c)

    enc_groups: list[list[Any]] = []
    base_index: dict[str, list[str]] = {}

    def _add_base(key: str, gid: str) -> None:
        if not key:
            return
        bucket = base_index.setdefault(key, [])
        if gid not in bucket:
            bucket.append(gid)

    for grp in group_list:
        gid = grp["id"]
        arch = grp["archetype"]
        enc_items: list[list[Any]] = []
        for it in grp.get("items") or []:
            vis = it.get("vis") or {}
            acc_i = acc_map[vis["accent"]]
            glyph_i = glyph_map[vis["glyph"]] if "glyph" in vis else None
            hl_v = vis.get("hl")

            if arch == "curve":
                vis_enc: Any = _trim_trailing_none(
                    [acc_i, shape_map[vis["shape"]], vis["level"], glyph_i, hl_v]
                )
            elif arch == "scale":
                vis_enc = _trim_trailing_none([acc_i, vis["rank"], glyph_i, hl_v])
            elif arch == "scene":
                vis_enc = _trim_trailing_none([acc_i, glyph_i, hl_v])
            elif arch == "space":
                vis_enc = _trim_trailing_none([acc_i, pos_map[vis["pos"]], glyph_i, hl_v])
            elif arch == "matrix":
                vis_enc = _trim_trailing_none([acc_i, glyph_i, vis["target"], vis["cue"], hl_v])
            elif arch == "flow":
                vis_enc = _trim_trailing_none(
                    [
                        acc_i,
                        glyph_i,
                        arrow_map[vis["arrow"]],
                        vis.get("step"),
                        role_map[vis["role"]] if "role" in vis else None,
                        hl_v,
                    ]
                )
            else:
                vis_enc = vis

            reg_raw = it["reg"]
            reg_enc: Any = reg_map[reg_raw] if reg_raw in reg_map else reg_raw
            it_tup: list[Any] = [
                it["w"],
                it["cn"],
                it["tag"],
                reg_enc,
                it["diff"],
                it["colloc"],
                vis_enc,
            ]
            aliases = it.get("aliases")
            if aliases:
                it_tup.append(aliases)
            enc_items.append(it_tup)

            _add_base(_norm_key(it["w"]), gid)
            for al in aliases or []:
                _add_base(_norm_key(al), gid)

        rel_ints = [gid_to_int[rid] for rid in (grp.get("relatedGroups") or []) if rid in gid_to_int]
        rel_enc = rel_ints if rel_ints else None
        lay_enc = layout_map[grp["layout"]] if "layout" in grp and grp["layout"] is not None else None
        grp_tup = _trim_trailing_none(
            [
                gid,
                grp["title"],
                cat_map[grp["category"]],
                arch_map[arch],
                enc_items,
                rel_enc,
                lay_enc,
            ]
        )
        enc_groups.append(grp_tup)

    delta_idx: dict[str, Any] = {}
    for key, full_gids in index_map.items():
        base_gids = base_index.get(key)
        if base_gids:
            if full_gids == base_gids:
                continue
            if full_gids[: len(base_gids)] == base_gids:
                extras = [gid_to_int[g] for g in full_gids[len(base_gids) :]]
            else:
                base_set = set(base_gids)
                extras = [gid_to_int[g] for g in full_gids if g not in base_set]
        else:
            extras = [gid_to_int[g] for g in full_gids]
        if extras:
            delta_idx[key] = extras[0] if len(extras) == 1 else extras

    return {
        "version": 2,
        "groupCount": v1_payload["groupCount"],
        "wordCount": v1_payload["wordCount"],
        "indexCount": v1_payload["indexCount"],
        "cats": cats,
        "archs": archs,
        "layouts": layouts,
        "regs": regs,
        "accs": accs,
        "shapes": shapes,
        "glyphs": glyphs,
        "poses": poses,
        "roles": roles,
        "arrows": arrows,
        "groups": enc_groups,
        "deltaIdx": delta_idx,
    }


def build_visual_payload_v2(groups: list[dict[str, Any]]) -> dict[str, Any]:
    """Build and encode the lossless V2 compact runtime payload for `dict/visuals.js`."""
    return encode_visual_payload_v2(build_visual_payload(groups))


def hydrate_visual_payload_v2(payload: dict[str, Any]) -> dict[str, Any]:
    """Hydrate a V2 compact payload back into the exact V1 `{ version: 1, ..., groups, index }` shape."""
    if not isinstance(payload, dict) or payload.get("version") != 2:
        return payload

    cats = payload.get("cats") or []
    archs = payload.get("archs") or []
    layouts = payload.get("layouts") or []
    regs = payload.get("regs") or []
    accs = payload.get("accs") or []
    shapes = payload.get("shapes") or []
    glyphs = payload.get("glyphs") or []
    poses = payload.get("poses") or []
    roles = payload.get("roles") or []
    arrows = payload.get("arrows") or []
    raw_groups = payload.get("groups") or []

    group_ids = [str(g[0]) for g in raw_groups]
    groups_map: dict[str, dict[str, Any]] = {}
    index_map: dict[str, list[str]] = {}

    def _add_idx(key: str, gid: str) -> None:
        nk = _norm_key(key)
        if not nk:
            return
        bucket = index_map.setdefault(nk, [])
        if gid not in bucket:
            bucket.append(gid)

    for gi, tup in enumerate(raw_groups):
        gid = group_ids[gi]
        title = tup[1]
        category = cats[tup[2]] if isinstance(tup[2], int) else str(tup[2])
        arch = archs[tup[3]] if isinstance(tup[3], int) else str(tup[3])
        items_out: list[dict[str, Any]] = []

        for it in tup[4]:
            w = it[0]
            reg_raw = it[3]
            reg = regs[reg_raw] if isinstance(reg_raw, int) else str(reg_raw)
            rv = it[6]
            if isinstance(rv, list):
                vis: dict[str, Any] = {"accent": accs[rv[0]] if isinstance(rv[0], int) else rv[0]}
                if arch == "curve":
                    if len(rv) > 1 and rv[1] is not None:
                        vis["shape"] = shapes[rv[1]] if isinstance(rv[1], int) else rv[1]
                    if len(rv) > 2 and rv[2] is not None:
                        vis["level"] = rv[2]
                    if len(rv) > 3 and rv[3] is not None:
                        vis["glyph"] = glyphs[rv[3]] if isinstance(rv[3], int) else rv[3]
                    if len(rv) > 4 and rv[4] is not None:
                        vis["hl"] = rv[4]
                elif arch == "scale":
                    if len(rv) > 1 and rv[1] is not None:
                        vis["rank"] = rv[1]
                    if len(rv) > 2 and rv[2] is not None:
                        vis["glyph"] = glyphs[rv[2]] if isinstance(rv[2], int) else rv[2]
                    if len(rv) > 3 and rv[3] is not None:
                        vis["hl"] = rv[3]
                elif arch == "scene":
                    if len(rv) > 1 and rv[1] is not None:
                        vis["glyph"] = glyphs[rv[1]] if isinstance(rv[1], int) else rv[1]
                    if len(rv) > 2 and rv[2] is not None:
                        vis["hl"] = rv[2]
                elif arch == "space":
                    if len(rv) > 1 and rv[1] is not None:
                        vis["pos"] = poses[rv[1]] if isinstance(rv[1], int) else rv[1]
                    if len(rv) > 2 and rv[2] is not None:
                        vis["glyph"] = glyphs[rv[2]] if isinstance(rv[2], int) else rv[2]
                    if len(rv) > 3 and rv[3] is not None:
                        vis["hl"] = rv[3]
                elif arch == "matrix":
                    if len(rv) > 1 and rv[1] is not None:
                        vis["glyph"] = glyphs[rv[1]] if isinstance(rv[1], int) else rv[1]
                    if len(rv) > 2 and rv[2] is not None:
                        vis["target"] = rv[2]
                    if len(rv) > 3 and rv[3] is not None:
                        vis["cue"] = rv[3]
                    if len(rv) > 4 and rv[4] is not None:
                        vis["hl"] = rv[4]
                elif arch == "flow":
                    if len(rv) > 1 and rv[1] is not None:
                        vis["glyph"] = glyphs[rv[1]] if isinstance(rv[1], int) else rv[1]
                    if len(rv) > 2 and rv[2] is not None:
                        vis["arrow"] = arrows[rv[2]] if isinstance(rv[2], int) else rv[2]
                    if len(rv) > 3 and rv[3] is not None:
                        vis["step"] = rv[3]
                    if len(rv) > 4 and rv[4] is not None:
                        vis["role"] = roles[rv[4]] if isinstance(rv[4], int) else rv[4]
                    if len(rv) > 5 and rv[5] is not None:
                        vis["hl"] = rv[5]
            else:
                vis = dict(rv) if isinstance(rv, dict) else {}

            item_obj: dict[str, Any] = {
                "w": w,
                "cn": it[1],
                "tag": it[2],
                "reg": reg,
                "diff": it[4],
                "colloc": it[5],
                "vis": vis,
            }
            if len(it) > 7 and it[7]:
                item_obj["aliases"] = list(it[7])
            items_out.append(item_obj)

            _add_idx(w, gid)
            for al in item_obj.get("aliases") or []:
                _add_idx(al, gid)

        grp_obj: dict[str, Any] = {
            "id": gid,
            "title": title,
            "category": category,
            "archetype": arch,
            "items": items_out,
        }
        if len(tup) > 6 and tup[6] is not None:
            grp_obj["layout"] = layouts[tup[6]] if isinstance(tup[6], int) else str(tup[6])
        if len(tup) > 5 and tup[5]:
            grp_obj["relatedGroups"] = [
                group_ids[r] if isinstance(r, int) else str(r) for r in tup[5]
            ]
        groups_map[gid] = grp_obj

    delta = payload.get("deltaIdx") or {}
    for k, v in delta.items():
        if isinstance(v, int):
            _add_idx(k, group_ids[v])
        elif isinstance(v, list):
            for rv in v:
                _add_idx(k, group_ids[rv] if isinstance(rv, int) else str(rv))

    sorted_index = {k: index_map[k] for k in sorted(index_map.keys())}
    return {
        "version": 1,
        "groupCount": int(payload.get("groupCount") or len(groups_map)),
        "wordCount": int(payload.get("wordCount") or 0),
        "indexCount": int(payload.get("indexCount") or len(sorted_index)),
        "groups": groups_map,
        "index": sorted_index,
    }


def serialize_visual_shard_js(payload: dict[str, Any]) -> str:
    """Serialize visual lexicon payload as compact zero-CORS JS assignment."""
    raw_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    safe_json = _escape_script_close(raw_json)
    return f"window.__IELTS_VISUAL_LEXICON__={safe_json};\n"


def _write_text_if_changed(target: Path, text: str) -> bool:
    """Write UTF-8 LF text only when missing or bytes differ, preserving mtime_ns when unchanged."""
    new_bytes = text.replace("\r\n", "\n").encode("utf-8")
    if target.is_file():
        try:
            if target.read_bytes() == new_bytes:
                return False
        except OSError:
            pass
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("wb") as fh:
        fh.write(new_bytes)
    return True


def build_visual_shard(
    out_path: str | Path,
    visuals_dir: Path | None = None,
) -> tuple[bool, Path | None, list[str], dict[str, int]]:
    """Validate `data/visuals/*.json` and emit a compact zero-CORS `visuals.js` shard."""
    ok, groups, errors, _warnings, stats = load_and_validate_visuals(
        visuals_dir=visuals_dir, allow_empty=False
    )
    if not ok:
        return False, None, errors, stats

    v1_payload = build_visual_payload(groups)
    v2_payload = encode_visual_payload_v2(v1_payload)
    js_text = serialize_visual_shard_js(v2_payload)

    hygiene_errors: list[str] = []
    _check_hygiene_text(js_text, "visuals.js", hygiene_errors)
    if hygiene_errors:
        return False, None, hygiene_errors, stats

    target = Path(out_path)
    _write_text_if_changed(target, js_text)

    stats["bytes"] = target.stat().st_size
    return True, target, [], stats


def compute_vocab_coverage(
    payload: dict[str, Any],
    data_dir: Path | None = None,
) -> dict[str, dict[str, Any]]:
    """Compute read-only per-module & overall hit rates against demo and personal packs.

    Gracefully skips missing profiles (e.g., `data/personal/` absent in clean CI).
    """
    base = Path(data_dir) if data_dir is not None else DEFAULT_DATA_DIR
    hydrated = hydrate_visual_payload_v2(payload) if payload.get("version") == 2 else payload
    index = hydrated.get("index") or {}
    results: dict[str, dict[str, Any]] = {}

    for profile in PROFILES:
        pdir = base / profile
        if not pdir.is_dir():
            continue
        unique_words: set[str] = set()
        hits: set[str] = set()
        by_module: dict[str, dict[str, Any]] = {}
        for mod in MODULES:
            fp = pdir / f"{mod}.json"
            mod_words: set[str] = set()
            mod_hits: set[str] = set()
            if fp.is_file():
                try:
                    mdata = json.loads(fp.read_text(encoding="utf-8-sig"))
                except (OSError, json.JSONDecodeError):
                    mdata = {}
                for pack in mdata.get("packs") or []:
                    for it in pack.get("items") or []:
                        if not isinstance(it, dict):
                            continue
                        wk = _norm_key(str(it.get("w") or ""))
                        if not wk:
                            continue
                        mod_words.add(wk)
                        unique_words.add(wk)
                        if wk in index:
                            mod_hits.add(wk)
                            hits.add(wk)
            m_tot = len(mod_words)
            m_hit = len(mod_hits)
            m_pct = (m_hit / m_tot * 100.0) if m_tot else 0.0
            by_module[mod] = {
                "uniqueWords": m_tot,
                "exactHits": m_hit,
                "hitRatePct": round(m_pct, 2),
            }
        total = len(unique_words)
        hit_cnt = len(hits)
        pct = (hit_cnt / total * 100.0) if total else 0.0
        results[profile] = {
            "uniqueWords": total,
            "exactHits": hit_cnt,
            "hitRatePct": round(pct, 2),
            "byModule": by_module,
        }
    return results


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate data/visuals/*.json and build zero-CORS dict/visuals.js shards."
    )
    parser.add_argument(
        "--profile",
        choices=PROFILES,
        default=None,
        help="Target profile shard to emit (demo or personal).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        dest="build_all",
        help="Emit both dist/demo/dict/visuals.js and dist/personal/dict/visuals.js.",
    )
    parser.add_argument(
        "--out",
        default=None,
        help="Explicit output path for visuals.js (overrides --profile / --all).",
    )
    parser.add_argument(
        "--visuals-dir",
        default=None,
        help="Override source directory containing visual lexicon *.json files (default: data/visuals).",
    )
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Validate data/visuals/*.json without writing any output shard.",
    )
    parser.add_argument(
        "--coverage",
        action="store_true",
        help="Print read-only exact hit-rate statistics against data/demo and data/personal packs.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    vdir = Path(args.visuals_dir) if args.visuals_dir else DEFAULT_VISUALS_DIR

    ok, groups, errors, warnings, stats = load_and_validate_visuals(
        visuals_dir=vdir, allow_empty=False
    )
    for w in warnings:
        print(f"[WARN] visuals: {w}", file=sys.stderr)
    if not ok:
        print(
            f"[FAIL] visual lexicon validation failed with {len(errors)} error(s):",
            file=sys.stderr,
        )
        for err in errors[:50]:
            print(f"  - {err}", file=sys.stderr)
        if len(errors) > 50:
            print(f"  ... (+{len(errors) - 50} more error(s))", file=sys.stderr)
        return 1

    v1_payload = build_visual_payload(groups)
    v2_payload = encode_visual_payload_v2(v1_payload)

    if args.check_only:
        print(
            f"[OK] visuals validated: {stats['files']} files, {v1_payload['groupCount']} groups, "
            f"{v1_payload['wordCount']} unique words, {v1_payload['indexCount']} indexed keys "
            f"(V2 deltaIdx={len(v2_payload['deltaIdx'])} keys)."
        )
    else:
        targets: list[Path] = []
        if args.out:
            targets.append(Path(args.out))
        elif args.build_all:
            targets.extend([DEFAULT_SHARD_PATHS["demo"], DEFAULT_SHARD_PATHS["personal"]])
        else:
            prof = args.profile or "demo"
            targets.append(DEFAULT_SHARD_PATHS[prof])

        js_text = serialize_visual_shard_js(v2_payload)
        hygiene_errors: list[str] = []
        _check_hygiene_text(js_text, "visuals.js", hygiene_errors)
        if hygiene_errors:
            for err in hygiene_errors:
                print(f"[FAIL] {err}", file=sys.stderr)
            return 1

        for target in targets:
            changed = _write_text_if_changed(target, js_text)
            size_kb = target.stat().st_size / 1024
            unchanged_note = ", unchanged" if not changed else ""
            print(
                f"[OK] built visual lexicon shard (V2 compact) -> {target} "
                f"({v2_payload['groupCount']} groups, {v2_payload['wordCount']} words, "
                f"{v2_payload['indexCount']} keys [delta={len(v2_payload['deltaIdx'])}], "
                f"{size_kb:.1f} KiB, 0 external URLs{unchanged_note})"
            )

    if args.coverage:
        cov = compute_vocab_coverage(v1_payload)
        for prof in PROFILES:
            info = cov.get(prof)
            if info is None:
                print(f"[COV] {prof}: skipped (data/{prof} not present)")
                continue
            print(
                f"[COV] {prof}: {info['exactHits']}/{info['uniqueWords']} "
                f"unique pack hits ({info['hitRatePct']:.2f}%)"
            )
            by_mod = info.get("byModule") or {}
            mod_parts = []
            for mod in MODULES:
                minfo = by_mod.get(mod)
                if minfo:
                    mod_parts.append(
                        f"{mod}={minfo['exactHits']}/{minfo['uniqueWords']} ({minfo['hitRatePct']:.1f}%)"
                    )
            if mod_parts:
                print(f"      per-module: {', '.join(mod_parts)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
