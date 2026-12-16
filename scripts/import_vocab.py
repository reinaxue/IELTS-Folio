#!/usr/bin/env python3
"""Import vocabulary & phrase lists (PDF / CSV / TSV) into IELTS Folio tiered packs.

Pure Python 3 standard library only (zero third-party dependencies, Windows UTF-8 safe).
Supports:
  - BuBeiDanCi (不背单词) and compatible two-column PDFs via a pure-stdlib PDF ToUnicode
    CMap extractor + full CJK radical normalization (0x2E80..0x2FDF -> standard CJK).
  - Two-column (or headed) CSV / TSV files (`word,meaning` or `word<TAB>meaning`, with
    optional `kind`, `tier`, `module`, `tip`, `src` columns).
  - Automated IELTS Band Tiering (T1 冲7.0必稳 / T2 冲7.5核心 / T3 冲8.0+高阶 / T4 阅读拓展)
    and 4-module routing (`listening`, `reading`, `writing`, `speaking`).
  - Safe merging into target profile's `packs` without touching `notes`, `knowledge`, or
    `PK-*-CUSTOM` packs, transactional validation via `validate.py`, and optional HTML build.

Usage:
    python scripts/import_vocab.py --pdf path/to/phrases.pdf --pdf path/to/vocab.pdf --profile personal --build
    python scripts/import_vocab.py --csv my_words.csv --profile personal --build
    python scripts/import_vocab.py --tsv my_phrases.tsv --profile personal --dry-run
"""

from __future__ import annotations

import argparse
from collections import defaultdict
import copy
import csv
from datetime import date
import json
from pathlib import Path
import re
import sys
from typing import Any
import unicodedata
import zlib

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent

if __package__:
    from . import build as build_mod
    from . import validate as validate_mod
else:
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    import build as build_mod
    import validate as validate_mod


# =============================================================================
# Full CJK Radicals Supplement (U+2E80..U+2EF3) -> Standard CJK Unified Ideographs
# Note: Kangxi Radicals (U+2F00..U+2FDF) are normalized automatically by NFKC,
# while U+2E80..U+2EF3 require explicit mapping (notably \u2ea0 ⺠ -> 民).
# =============================================================================
RADICAL_FIX: dict[str, str] = {
    "\u2e80": "丷", "\u2e81": "厂", "\u2e82": "乛", "\u2e83": "乚", "\u2e84": "乙",
    "\u2e85": "亻", "\u2e86": "冂", "\u2e87": "几", "\u2e88": "刀", "\u2e89": "刂",
    "\u2e8a": "卜", "\u2e8b": "卩", "\u2e8c": "小", "\u2e8d": "小", "\u2e8e": "尢",
    "\u2e8f": "尣", "\u2e90": "尢", "\u2e91": "尢", "\u2e92": "巳", "\u2e93": "幺",
    "\u2e94": "彑", "\u2e95": "彐", "\u2e96": "忄", "\u2e97": "心", "\u2e98": "扌",
    "\u2e99": "攵", "\u2e9b": "无", "\u2e9c": "日", "\u2e9d": "月", "\u2e9e": "歹",
    "\u2e9f": "母", "\u2ea0": "民", "\u2ea1": "氵", "\u2ea2": "氺", "\u2ea3": "灬",
    "\u2ea4": "爫", "\u2ea5": "爪", "\u2ea6": "丬", "\u2ea7": "牛", "\u2ea8": "犭",
    "\u2ea9": "王", "\u2eaa": "疋", "\u2eab": "目", "\u2eac": "示", "\u2ead": "礻",
    "\u2eae": "竹", "\u2eaf": "糹", "\u2eb0": "纟", "\u2eb1": "罓", "\u2eb2": "罒",
    "\u2eb3": "网", "\u2eb4": "网", "\u2eb5": "网", "\u2eb6": "羊", "\u2eb7": "羊",
    "\u2eb8": "羊", "\u2eb9": "耂", "\u2eba": "肀", "\u2ebb": "聿", "\u2ebc": "肉",
    "\u2ebd": "臼", "\u2ebe": "艹", "\u2ebf": "艹", "\u2ec0": "艹", "\u2ec1": "虍",
    "\u2ec2": "衤", "\u2ec3": "西", "\u2ec4": "西", "\u2ec5": "见", "\u2ec6": "角",
    "\u2ec7": "角", "\u2ec8": "讠", "\u2ec9": "贝", "\u2eca": "足", "\u2ecb": "车",
    "\u2ecc": "辶", "\u2ecd": "辶", "\u2ece": "辶", "\u2ecf": "阝", "\u2ed0": "钅",
    "\u2ed1": "长", "\u2ed2": "长", "\u2ed3": "长", "\u2ed4": "门", "\u2ed5": "阝",
    "\u2ed6": "阝", "\u2ed7": "雨", "\u2ed8": "青", "\u2ed9": "韦", "\u2eda": "页",
    "\u2edb": "风", "\u2edc": "飞", "\u2edd": "食", "\u2ede": "食", "\u2edf": "食",
    "\u2ee0": "饣", "\u2ee1": "首", "\u2ee2": "马", "\u2ee3": "骨", "\u2ee4": "鬼",
    "\u2ee5": "鱼", "\u2ee6": "鸟", "\u2ee7": "卤", "\u2ee8": "麦", "\u2ee9": "黄",
    "\u2eea": "黾", "\u2eeb": "齐", "\u2eec": "齐", "\u2eed": "齿", "\u2eee": "齿",
    "\u2eef": "龙", "\u2ef0": "龙", "\u2ef1": "龟", "\u2ef2": "龟", "\u2ef3": "龟",
}

TIERS = ("T1", "T2", "T3", "T4")

TIER_META: dict[str, tuple[str, str]] = {
    "T1": ("冲 7.0 必稳基本盘", "极高频核心，保底 7.0 绝不能丢分"),
    "T2": ("冲 7.5 核心提分词", "6.5 → 7.5 分水岭，同义替换与精准输出主力"),
    "T3": ("冲 8.0+ 高阶精准词", "书面高分地道替换与深度长难句精读"),
    "T4": ("阅读拓展混眼熟", "只需在阅读语境中眼熟识义，无需花时间默写拼写"),
}

TIER_FREQ_LABEL: dict[str, str] = {
    "T1": "极高频",
    "T2": "高频",
    "T3": "高阶精准",
    "T4": "拓展认知",
}

MOD_SKILL: dict[str, str] = {
    "listening": "听音盲拼零失误 · 场景定位",
    "reading": "语境 2 秒再认核心义 · 不考默写",
    "writing": "拼写准确 + 书面搭配主动输出",
    "speaking": "自然词块张口调用 · 告别中式表达",
}


# =============================================================================
# Curated IELTS Examiner Lexicon Anchors (Band Tier & 4-Module Routing)
# =============================================================================

LISTENING_CORE_SET = {
    "accommodation", "appointment", "application", "questionnaire", "environment", "government",
    "exhibition", "restaurant", "maintenance", "schedule", "campus", "deposit", "receipt", "brochure",
    "itinerary", "tuition", "seminar", "lecture", "lecturer", "museum", "gallery", "theatre", "theater",
    "stadium", "harbour", "harbor", "island", "coast", "coastal", "species", "habitat", "carbon",
    "plastic", "timber", "cotton", "leather", "metal", "battery", "engine", "satellite", "journal",
    "magazine", "catalogue", "catalog", "calendar", "budget", "discount", "salary", "refund",
    "insurance", "clinic", "pharmacy", "symptom", "allergy", "vitamin", "nutrition", "vegetarian",
    "furniture", "balcony", "corridor", "basement", "suburb", "commute", "commuter", "bicycle",
    "pedestrian", "pavement", "motorway", "departure", "luggage", "baggage", "passenger", "colleague",
    "committee", "library", "librarian", "laboratory", "deadline", "certificate", "diploma", "dormitory",
    "cafeteria", "canteen", "reception", "receptionist", "reservation", "registration", "enrolment",
    "enrollment", "membership", "subscription", "cancellation", "confirmation", "attendance", "audience",
    "auditorium", "orchestra", "rehearsal", "costume", "festival", "carnival", "concert", "sculpture",
    "pottery", "portrait", "souvenir", "excursion", "expedition", "destination", "transport", "ferry",
    "tunnel", "bridge", "junction", "roundabout", "crossroads", "footpath", "signpost", "entrance",
    "exit", "escalator", "elevator", "wheelchair", "parking", "garage", "warehouse", "workshop",
    "factory", "facility", "equipment", "instrument", "microscope", "telescope", "thermometer",
    "calculator", "photocopy", "printer", "scanner", "microphone", "headphones", "keyboard", "software",
    "database", "website", "password", "newsletter", "leaflet", "pamphlet", "booklet", "manual",
    "directory", "encyclopedia", "syllabus", "curriculum", "assignment", "dissertation", "thesis",
    "tutorial", "semester", "trimester", "scholarship", "internship", "graduate", "postgraduate",
    "undergraduate", "professor", "supervisor", "advisor", "adviser", "consultant", "coordinator",
    "volunteer", "participant", "candidate", "applicant", "resident", "tenant", "landlord", "architect",
    "archaeologist", "geologist", "biologist", "chemist", "physicist", "psychologist", "historian",
    "journalist", "photographer", "carpenter", "plumber", "electrician", "mechanic", "pharmacist",
    "dentist", "surgeon", "therapist", "nutritionist", "dietitian", "lifeguard", "gardener", "farmer",
    "forestry", "agriculture", "irrigation", "harvest", "fertilizer", "fertiliser", "pesticide",
    "greenhouse", "orchard", "vineyard", "meadow", "pasture", "livestock", "poultry", "dairy",
    "fishery", "aquarium", "sanctuary", "wildlife", "mammal", "reptile", "amphibian", "insect",
    "predator", "prey", "migration", "hibernation", "pollination", "nectar", "pollen", "seedling",
    "canopy", "mangrove", "wetland", "glacier", "volcano", "earthquake", "hurricane", "drought",
    "flood", "erosion", "sediment", "limestone", "granite", "sandstone", "mineral", "fossil",
    "excavation", "artefact", "artifact", "monument", "cathedral", "palace", "castle", "fortress",
    "cottage", "mansion", "pavilion", "courtyard", "fountain", "statue", "mural", "mosaic", "ceramic",
    "porcelain", "bronze", "copper", "aluminium", "aluminum", "steel", "concrete", "cement", "gravel",
    "brick", "tile", "plaster", "fabric", "textile", "linen", "silk", "velvet", "nylon", "polyester",
    "rubber", "bamboo", "charcoal", "petroleum", "diesel", "solar", "turbine", "generator", "voltage",
    "circuit", "insulation", "ventilation", "heating", "plumbing", "sewage", "drainage", "landfill",
    "recycling", "compost", "hygiene", "sanitation", "quarantine", "vaccination", "prescription",
    "antibiotic", "capsule", "tablet", "ointment", "bandage", "stretcher", "ambulance", "emergency",
    "surgery", "therapy", "rehabilitation", "fitness", "gymnasium", "aerobics", "badminton",
    "basketball", "volleyball", "cricket", "rugby", "hockey", "archery", "fencing", "rowing",
    "canoeing", "kayaking", "sailing", "surfing", "diving", "snorkelling", "cycling", "hiking",
    "climbing", "skiing", "skating", "marathon", "tournament", "championship", "referee", "voucher",
    "coupon", "invoice", "cheque", "mortgage", "overdraft", "currency", "commission", "pension",
    "allowance", "stipend", "subsidy", "surcharge", "tariff", "customs", "passport", "visa", "embassy",
    "consulate", "immigration", "suitcase", "rucksack", "backpack", "umbrella", "raincoat", "footwear",
    "helmet", "goggles", "compass", "binoculars", "flashlight", "torch", "lantern", "tent", "sleeping",
    "campfire", "barbecue", "picnic", "refreshments", "catering", "beverage", "dessert", "pastry",
    "biscuit", "cereal", "porridge", "yoghurt", "yogurt", "cheese", "butter", "margarine", "vinegar",
    "mustard", "cinnamon", "ginger", "garlic", "onion", "mushroom", "spinach", "lettuce", "cucumber",
    "broccoli", "cabbage", "cauliflower", "asparagus", "avocado", "strawberry", "raspberry", "blueberry",
    "pineapple", "watermelon", "apricot", "almond", "walnut", "hazelnut", "peanut", "sesame", "seafood",
    "salmon", "trout", "shrimp", "lobster", "oyster", "mussel", "squid", "sardine", "tuna", "turkey",
    "sausage", "january", "february", "wednesday", "thursday", "saturday", "september", "october",
    "november", "december", "autumn", "fortnight", "century", "millennium", "decade", "annual",
    "monthly", "weekly", "quarterly", "punctual", "temporary", "permanent", "optional", "compulsory",
    "mandatory", "available", "accessible", "convenient", "spacious", "crowded", "noisy", "quiet",
    "peaceful", "rural", "urban", "suburban", "tropical", "temperate", "humid", "arid", "fertile",
    "barren", "steep", "shallow", "narrow", "rectangular", "circular", "triangular", "cylindrical",
    "horizontal", "vertical", "diagonal", "parallel", "adjacent", "opposite", "central", "northern",
    "southern", "eastern", "western", "northeast", "northwest", "southeast", "southwest", "inquiry",
    "enquiry", "complaint", "feedback", "survey", "interview", "statistics", "percentage", "proportion",
    "average", "maximum", "minimum", "estimate", "measurement", "dimension", "diameter", "radius",
    "circumference", "capacity", "volume", "weight", "height", "depth", "width", "length", "distance",
    "mileage", "altitude", "temperature", "humidity", "pressure", "frequency", "velocity", "gravity",
    "oxygen", "nitrogen", "hydrogen", "calcium", "protein", "carbohydrate", "cholesterol", "calorie",
    "metabolism", "immune", "bacteria", "virus", "fungus", "parasite", "chromosome", "genetics",
    "evolution", "extinction", "conservation", "preservation", "restoration", "recreation",
    "entertainment", "transportation", "communication", "administration", "recommendation",
    "qualification", "orientation", "demonstration", "presentation", "publication", "distribution",
    "installation", "renovation", "decoration", "celebration", "ceremony", "charity", "donation",
    "sponsorship", "partnership", "ownership", "leadership", "citizenship", "neighbourhood",
    "neighborhood", "community", "municipality", "council", "parliament", "legislation", "regulation",
    "policy", "strategy", "initiative", "campaign", "proposal", "contract", "agreement", "guarantee",
    "warranty", "liability", "compensation", "penalty", "fine", "license", "licence", "permit",
    "patent", "copyright", "trademark", "brand", "logo", "slogan", "advertisement", "commercial",
    "broadcast", "documentary", "biography", "autobiography", "fiction", "poetry", "drama", "comedy",
    "tragedy", "musical", "opera", "ballet", "symphony", "rhythm", "melody", "harmony", "acoustic",
    "studio", "exhibit", "display", "collection", "archive", "manuscript", "replica", "miniature",
    "model", "prototype", "diagram", "blueprint", "layout", "timetable", "agenda", "minutes", "memo",
    "report", "summary", "abstract", "appendix", "bibliography", "reference", "citation", "footnote",
    "glossary", "index", "chapter", "section", "paragraph", "column", "margin", "headline", "caption",
    "subtitle", "transcript",
}

WRITING_CORE_SET = {
    "implement", "implementation", "alleviate", "mitigate", "deteriorate", "deterioration", "exacerbate",
    "aggravate", "allocate", "allocation", "subsidise", "subsidize", "subsidy", "regulate", "regulation",
    "curb", "restrain", "restrict", "restriction", "foster", "cultivate", "nurture", "promote",
    "encourage", "discourage", "deter", "undermine", "erode", "jeopardise", "jeopardize", "threaten",
    "prioritise", "prioritize", "priority", "advocate", "endorse", "oppose", "condemn", "criticise",
    "criticize", "justify", "compromise", "reconcile", "compensate", "offset", "counteract", "remedy",
    "rectify", "resolve", "address", "tackle", "combat", "eradicate", "eliminate", "abolish",
    "enforce", "enforcement", "comply", "compliance", "violate", "violation", "penalise", "penalize",
    "impose", "levy", "taxation", "incentive", "disincentive", "infrastructure", "sustainable",
    "sustainability", "inequality", "disparity", "gap", "poverty", "affluent", "prosperity", "welfare",
    "wellbeing", "urbanisation", "urbanization", "globalisation", "globalization", "industrialisation",
    "industrialization", "modernisation", "modernization", "automation", "digital", "innovation",
    "technological", "productivity", "efficiency", "competitiveness", "unemployment", "workforce",
    "employment", "entrepreneur", "enterprise", "corporation", "commercialisation", "consumption",
    "consumerism", "materialism", "emission", "pollutant", "pollution", "contamination", "deforestation",
    "biodiversity", "ecosystem", "renewable", "depletion", "scarcity", "shortage", "conservation",
    "legislation", "authority", "authorities", "municipal", "federal", "policy", "initiative",
    "intervention", "investment", "funding", "expenditure", "revenue", "budget", "economic", "fiscal",
    "financial", "monetary", "inflation", "recession", "phenomenon", "trend", "tendency", "shift",
    "transition", "transformation", "impact", "influence", "consequence", "outcome", "repercussion",
    "implication", "ramification", "catalyst", "factor", "determinant", "cause", "origin", "root",
    "alternative", "substitute", "measure", "approach", "strategy", "solution", "mechanism", "framework",
    "criterion", "criteria", "standard", "benchmark", "indicator", "perspective", "viewpoint", "stance",
    "consensus", "controversy", "controversial", "debate", "dilemma", "paradox", "conflict", "tension",
    "significant", "substantial", "considerable", "marked", "dramatic", "drastic", "sharp", "steep",
    "gradual", "steady", "moderate", "slight", "marginal", "negligible", "minimal", "modest",
    "detrimental", "harmful", "adverse", "negative", "beneficial", "favourable", "favorable", "positive",
    "constructive", "productive", "crucial", "vital", "essential", "indispensable", "imperative",
    "paramount", "pivotal", "fundamental", "integral", "central", "primary", "principal", "predominant",
    "prevalent", "widespread", "pervasive", "ubiquitous", "rampant", "commonplace", "inevitable",
    "unavoidable", "feasible", "viable", "practical", "pragmatic", "realistic", "attainable",
    "excessive", "overwhelming", "inadequate", "insufficient", "deficient", "scarce", "abundant",
    "ample", "comparable", "equivalent", "identical", "distinct", "diverse", "varied", "proportion",
    "percentage", "majority", "minority", "fraction", "ratio", "rate", "figure", "statistic",
    "fluctuate", "fluctuation", "plummet", "plunge", "decline", "decrease", "drop", "fall", "shrink",
    "diminish", "dwindle", "surge", "soar", "skyrocket", "rocket", "climb", "rise", "increase", "grow",
    "expand", "escalate", "accelerate", "double", "triple", "halve", "stabilise", "stabilize",
    "stagnate", "plateau", "peak", "overtake", "surpass", "exceed", "outnumber", "outweigh",
    "contribute", "attribute", "stem", "arise", "generate", "yield", "trigger", "prompt", "provoke",
    "induce", "stimulate", "spur", "boost", "enhance", "improve", "elevate", "strengthen", "reinforce",
    "facilitate", "enable", "empower", "equip", "furnish", "provide", "supply", "deliver", "ensure",
    "guarantee", "safeguard", "preserve", "protect", "maintain", "sustain", "retain", "acquire",
    "attain", "achieve", "accomplish", "fulfil", "fulfill", "pursue", "adopt", "embrace", "incorporate",
    "integrate", "combine", "merge", "blend", "balance", "harmonise", "rely", "depend", "lack",
    "deprive", "exploit", "abuse", "misuse", "neglect", "overlook", "ignore", "dismiss", "underestimate",
    "overestimate", "exaggerate", "distort", "manipulate", "discriminate", "marginalise", "isolate",
    "alienate", "expose", "subject", "vulnerable", "susceptible", "prone", "resilient", "adaptable",
    "flexible", "rigid", "obsolete", "outdated", "traditional", "conventional", "contemporary", "modern",
    "innovative", "cutting-edge", "advanced", "sophisticated", "primitive", "elementary", "comprehensive",
    "thorough", "rigorous", "stringent", "strict", "lenient", "lax", "transparent", "accountable",
    "accountability", "ethical", "moral", "civic", "social", "cultural", "demographic", "generational",
    "psychological", "mental", "cognitive", "emotional", "intellectual", "academic", "vocational",
    "pedagogical", "curriculum", "literacy", "numeracy", "discipline", "autonomy", "independence",
    "cooperation", "collaboration", "solidarity", "cohesion", "harmony", "diversity", "inclusion",
    "integration", "assimilation", "preservation", "heritage", "identity", "privacy", "surveillance",
    "censorship", "propaganda", "misinformation", "bias", "prejudice", "stereotype", "stigma",
    "addiction", "sedentary", "obesity", "longevity", "mortality", "fertility", "ageing", "aging",
    "congestion", "commuting", "housing", "affordability", "gentrification", "crime", "rehabilitation",
    "deterrence", "punishment", "imprisonment", "justice", "equity", "fairness", "merit", "privilege",
    "responsibility", "obligation", "commitment", "dedication", "perseverance", "ambition", "aspiration",
    "moreover", "furthermore", "additionally", "nevertheless", "nonetheless", "however", "whereas",
    "conversely", "consequently", "therefore", "thus", "hence", "accordingly", "ultimately", "arguably",
    "undeniably", "undoubtedly", "presumably", "admittedly", "paradoxically", "ironically", "notably",
    "particularly", "specifically", "predominantly", "primarily", "largely", "considerably", "substantially",
    "markedly", "dramatically", "significantly", "increasingly", "progressively", "steadily", "rapidly",
    "virtually", "merely", "solely", "exclusively", "simultaneously", "respectively", "likewise",
    "similarly", "alternatively", "overall", "albeit", "despite", "notwithstanding",
}

SPEAKING_CORE_SET = {
    "enthusiastic", "reluctant", "sympathetic", "relaxed", "relaxing", "hectic", "tedious", "boring",
    "fascinating", "memorable", "unforgettable", "thrilling", "exciting", "hilarious", "funny", "witty",
    "generous", "stubborn", "outgoing", "extrovert", "introvert", "ambitious", "reliable", "dependable",
    "honest", "sincere", "genuine", "authentic", "cosy", "cozy", "comfortable", "spacious", "lively",
    "vibrant", "bustling", "picturesque", "scenic", "breathtaking", "stunning", "gorgeous", "charming",
    "convenient", "affordable", "pricey", "overpriced", "rewarding", "fulfilling", "challenging",
    "demanding", "exhausting", "draining", "refreshing", "rejuvenating", "nostalgic", "sentimental",
    "inspiring", "inspirational", "motivating", "overwhelmed", "overwhelming", "stressed", "stressful",
    "anxious", "nervous", "thrilled", "delighted", "cheerful", "optimistic", "pessimistic", "grateful",
    "thankful", "proud", "jealous", "envious", "embarrassed", "awkward", "frustrated", "frustrating",
    "annoyed", "annoying", "irritated", "disappointed", "regretful", "curious", "eager", "keen",
    "passionate", "fond", "crazy", "obsessed", "addicted", "bored", "tired", "sleepy", "energetic",
    "active", "lazy", "clumsy", "polite", "rude", "impolite", "friendly", "warm", "welcoming",
    "hospitality", "hospitable", "patient", "impatient", "tolerant", "strict", "easygoing", "laid-back",
    "humble", "modest", "arrogant", "selfish", "thoughtful", "considerate", "caring", "supportive",
    "loyal", "trustworthy", "creative", "imaginative", "talented", "gifted", "skilful", "skillful",
    "clever", "smart", "wise", "mature", "immature", "naive", "innocent", "brave", "courageous",
    "confident", "shy", "timid", "independent", "adventurous", "cautious", "careful", "careless",
    "tidy", "neat", "messy", "chaotic", "organised", "organized", "punctual", "casual", "formal",
    "trendy", "fashionable", "stylish", "vintage", "retro", "classic", "unique", "ordinary", "typical",
    "rare", "unusual", "weird", "strange", "bizarre", "amazing", "awesome", "fantastic", "wonderful",
    "terrific", "brilliant", "superb", "decent", "mediocre", "terrible", "awful", "horrible",
    "dreadful", "appreciate", "enjoy", "adore", "cherish", "treasure", "admire", "respect", "envy",
    "unwind", "relax", "recharge", "chill", "socialise", "socialize", "mingle", "chat", "gossip",
    "bond", "connect", "wander", "stroll", "roam", "explore", "discover", "experience", "celebrate",
    "gather", "host", "invite", "visit", "travel", "commute", "exercise", "jog", "swim", "cook",
    "bake", "taste", "savour", "savor", "crave", "recommend", "suggest", "advise", "persuade",
    "convince", "encourage", "inspire", "motivate", "cheer", "comfort", "console", "forgive",
    "apologise", "apologize", "complain", "argue", "quarrel", "bicker", "negotiate", "hesitate",
    "struggle", "manage", "cope", "handle", "tackle", "overcome", "succeed", "fail", "regret",
    "recall", "remember", "remind", "forget", "imagine", "dream", "wish", "hope", "expect", "prefer",
    "choose", "decide", "plan", "intend", "tend", "pretend", "impress", "amaze", "astonish", "shock",
    "surprise", "amuse", "entertain", "bore", "annoy", "bother", "disturb", "interrupt", "distract",
    "atmosphere", "vibe", "mood", "ambience", "ambiance", "scenery", "view", "spot", "hangout",
    "routine", "habit", "lifestyle", "pastime", "hobby", "leisure", "recreation", "holiday", "vacation",
    "weekend", "occasion", "celebration", "gathering", "reunion", "wedding", "anniversary", "tradition",
    "custom", "culture", "cuisine", "specialty", "delicacy", "snack", "treat", "memory", "childhood",
    "youth", "teenager", "adolescence", "adulthood", "retirement", "generation", "family", "relative",
    "sibling", "cousin", "neighbour", "neighbor", "colleague", "classmate", "roommate", "companion",
    "acquaintance", "stranger", "mentor", "role", "idol", "celebrity", "character", "personality",
    "temperament", "sense", "humour", "humor", "passion", "enthusiasm", "curiosity", "patience",
    "confidence", "courage", "determination", "discipline", "luck", "fortune", "chance", "coincidence",
    "opportunity", "adventure", "challenge", "milestone", "achievement", "accomplishment", "goal",
    "ambition", "priority", "balance", "pressure", "stress", "anxiety", "relief", "satisfaction", "joy",
    "happiness", "pleasure", "fun", "thrill", "excitement", "comfort", "warmth", "peace",
    "tranquillity", "solitude", "privacy", "freedom", "convenience", "frankly", "honestly", "basically",
    "actually", "obviously", "definitely", "absolutely", "totally", "literally", "personally",
    "generally", "usually", "normally", "occasionally", "rarely", "seldom", "constantly", "frequently",
    "eventually", "gradually", "suddenly", "immediately", "especially", "particularly", "hopefully",
    "fortunately", "unfortunately", "surprisingly", "interestingly", "ironically", "technically",
    "essentially", "roughly", "nearly", "barely", "hardly", "fairly", "quite", "rather", "pretty",
    "extremely", "incredibly", "remarkably", "hugely", "immensely",
}

READING_CORE_T1_T2 = {
    "abstract", "abundant", "accelerate", "access", "accessible", "accompany", "account", "accumulate",
    "accurate", "accuracy", "acknowledge", "acquire", "adapt", "adaptation", "adequate", "adjacent",
    "adjust", "adjustment", "administer", "adopt", "advance", "advent", "adverse", "affect", "affluent",
    "agency", "aggregate", "aggressive", "aid", "allocate", "alter", "alteration", "alternative",
    "ambiguous", "amend", "analogous", "analogy", "analyse", "analyze", "analysis", "ancestor",
    "ancient", "annual", "anonymous", "anticipate", "apparent", "appeal", "appear", "apply",
    "applicable", "appoint", "appraise", "appreciate", "approach", "appropriate", "approximate",
    "arbitrary", "archaeological", "archaeology", "arise", "arouse", "arrange", "array", "artificial",
    "ascend", "ascertain", "aspect", "assemble", "assert", "assess", "assessment", "asset", "assign",
    "assimilate", "assist", "associate", "association", "assume", "assumption", "assure", "astonish",
    "attach", "attain", "attempt", "attend", "attitude", "attract", "attribute", "authentic",
    "author", "authority", "automate", "autonomous", "autonomy", "available", "avert", "avoid",
    "aware", "awareness", "axis", "barrier", "base", "basis", "behalf", "behave", "belief", "beneficial",
    "benefit", "bias", "bind", "biological", "blend", "block", "boom", "boost", "bound", "boundary",
    "breakthrough", "breed", "brief", "broad", "bulk", "burden", "calculate", "capable", "capacity",
    "capture", "category", "categorise", "causal", "cause", "cease", "central", "century", "certain",
    "challenge", "channel", "chaos", "character", "characteristic", "characterise", "chronic",
    "chronological", "circulate", "circumstance", "cite", "civil", "civilisation", "civilization",
    "claim", "clarify", "clarity", "classify", "classification", "clause", "clue", "cluster", "code",
    "coexist", "cognitive", "coherent", "cohesion", "coincide", "coincidence", "collaborate",
    "collapse", "collective", "collide", "colony", "colonial", "combine", "command", "commence",
    "comment", "commerce", "commercial", "commit", "commitment", "commodity", "common", "communicate",
    "compact", "comparable", "compare", "comparison", "compatible", "compel", "compensate", "compete",
    "competent", "compile", "complement", "complex", "complexity", "comply", "component", "compose",
    "composite", "compound", "comprehend", "comprehensive", "compress", "comprise", "compromise",
    "compute", "conceal", "concede", "conceive", "concentrate", "concept", "conception", "concern",
    "conclude", "conclusion", "concrete", "concurrent", "condemn", "condense", "condition", "conduct",
    "confer", "confess", "confident", "confine", "confirm", "conflict", "conform", "confront",
    "confuse", "congested", "congestion", "conjunction", "connect", "conquer", "conscious",
    "consensus", "consent", "consequence", "consequent", "conserve", "consider", "considerable",
    "consist", "consistent", "consolidate", "constant", "constitute", "constitution", "constrain",
    "constraint", "construct", "consult", "consume", "contact", "contain", "contaminate",
    "contemporary", "contend", "content", "contest", "context", "continent", "continual", "continue",
    "continuous", "contract", "contradict", "contrary", "contrast", "contribute", "control",
    "controversy", "convene", "convention", "conventional", "converge", "converse", "convert",
    "convey", "convict", "convince", "cooperate", "coordinate", "co-ordinate", "cope", "core",
    "corporate", "correlate", "correlation", "correspond", "corrode", "corrupt", "cosmic", "costly",
    "council", "count", "counter", "counterpart", "couple", "course", "cover", "craft", "create",
    "credible", "credit", "crisis", "criterion", "criteria", "critic", "critical", "criticism",
    "crop", "crucial", "crude", "cruise", "crush", "crust", "crystal", "cue", "cultivate", "culture",
    "cumulative", "curb", "cure", "curious", "current", "curriculum", "custom", "cycle", "data",
    "database", "debate", "debris", "decade", "decay", "deceive", "deciduous", "decline", "decode",
    "decompose", "decrease", "dedicate", "deduce", "deduct", "deem", "defect", "defend", "deficiency",
    "deficit", "define", "definite", "definitive", "deform", "degrade", "degradation", "degree",
    "delay", "delegate", "delete", "deliberate", "delicate", "deliver", "delve", "demand",
    "demise", "democracy", "demographic", "demolish", "demonstrate", "dense", "density", "deny",
    "depart", "depend", "dependent", "depict", "deplete", "deploy", "deposit", "depress", "deprive",
    "depth", "deputy", "derive", "descend", "describe", "desert", "deserve", "design", "designate",
    "desire", "desperate", "despite", "destination", "destiny", "destroy", "destruction", "detach",
    "detail", "detain", "detect", "deter", "deteriorate", "determine", "detrimental", "devastate",
    "develop", "deviate", "device", "devise", "devoid", "devote", "diagnose", "diagram", "dialect",
    "diameter", "dictate", "differ", "differentiate", "diffuse", "digest", "digital", "dignity",
    "dilemma", "diligent", "dilute", "dim", "dimension", "diminish", "direct", "disable", "disappear",
    "disappoint", "disaster", "discard", "discern", "discharge", "discipline", "disclose", "discount",
    "discourage", "discourse", "discover", "discrepancy", "discrete", "discriminate", "discuss",
    "disease", "disguise", "disintegrate", "dismiss", "disorder", "disparate", "disparity",
    "dispatch", "dispel", "dispense", "disperse", "displace", "display", "dispose", "disposal",
    "dispute", "disregard", "disrupt", "dissect", "disseminate", "dissent", "dissolve", "distant",
    "distil", "distill", "distinct", "distinction", "distinctive", "distinguish", "distort",
    "distract", "distress", "distribute", "district", "disturb", "diverge", "diverse", "diversify",
    "diversity", "divert", "divide", "divine", "division", "doctrine", "document", "domain",
    "domestic", "dominate", "dominant", "donate", "dormant", "dose", "doubt", "draft", "drag",
    "drain", "dramatic", "drastic", "draw", "dread", "drift", "drill", "drive", "drought", "dual",
    "dubious", "due", "dull", "dump", "duplicate", "durable", "duration", "dwarf", "dwell",
    "dwindle", "dynamic", "dynasty", "eager", "ecological", "ecology", "economic", "ecosystem",
    "edge", "edible", "edit", "educate", "effect", "effective", "efficient", "effort", "elaborate",
    "elapse", "elastic", "elderly", "elect", "element", "elementary", "elevate", "elicit", "eligible",
    "eliminate", "elite", "eloquent", "elusive", "embark", "embarrass", "embed", "embody", "embrace",
    "emerge", "emergence", "emergency", "emigrate", "eminent", "emit", "emission", "emotion",
    "empathy", "emphasis", "emphasise", "emphasize", "empirical", "employ", "empower", "enable",
    "enact", "enclose", "encode", "encompass", "encounter", "encourage", "encroach", "endanger",
    "endeavour", "endeavor", "endemic", "endorse", "endow", "endure", "energy", "enforce", "engage",
    "engine", "engineer", "engrave", "enhance", "enigma", "enlarge", "enlighten", "enlist", "enormous",
    "enrich", "enrol", "enroll", "ensue", "ensure", "entail", "enter", "enterprise", "entertain",
    "enthusiasm", "entice", "entire", "entitle", "entity", "entrepreneur", "entrust", "entry",
    "enumerate", "envelop", "environment", "envisage", "envision", "enzyme", "ephemeral", "epic",
    "epidemic", "episode", "epoch", "equal", "equate", "equation", "equator", "equilibrium", "equip",
    "equity", "equivalent", "era", "eradicate", "erase", "erect", "erode", "erosion", "erratic",
    "error", "erupt", "escalate", "escape", "escort", "essence", "essential", "establish", "estate",
    "esteem", "estimate", "eternal", "ethic", "ethical", "ethnic", "evacuate", "evade", "evaluate",
    "evaporate", "event", "eventual", "evidence", "evident", "evoke", "evolve", "evolution", "exact",
    "exaggerate", "examine", "exceed", "excel", "except", "exception", "excess", "excessive",
    "exchange", "exclude", "exclusive", "excursion", "execute", "executive", "exemplify", "exempt",
    "exert", "exhaust", "exhibit", "exile", "exist", "exotic", "expand", "expanse", "expect",
    "expedition", "expel", "expend", "expenditure", "expense", "experience", "experiment", "expert",
    "expire", "explain", "explicit", "explode", "exploit", "explore", "export", "expose", "exposure",
    "express", "exquisite", "extend", "extension", "extensive", "extent", "exterior", "exterminate",
    "external", "extinct", "extinction", "extinguish", "extract", "extraordinary", "extravagant",
    "extreme", "fabric", "fabricate", "facade", "facet", "facilitate", "facility", "factor",
    "faculty", "fade", "fail", "faint", "fair", "faith", "fake", "fallacy", "false", "fame",
    "familiar", "famine", "famous", "fancy", "fantasy", "fare", "fascinate", "fashion", "fasten",
    "fatal", "fate", "fatigue", "fault", "fauna", "favour", "favor", "feasible", "feast", "feat",
    "feature", "federal", "fee", "feeble", "feed", "feedback", "feign", "fellow", "female", "ferment",
    "ferocious", "fertile", "fertilise", "fertilize", "fervent", "festival", "fetch", "feud",
    "feudal", "fever", "fibre", "fiber", "fiction", "fidelity", "field", "fierce", "figure", "file",
    "filter", "final", "finance", "finding", "fine", "finite", "firm", "fiscal", "fissure", "fit",
    "fix", "fixture", "flag", "flame", "flank", "flap", "flare", "flash", "flat", "flatter", "flavour",
    "flaw", "flee", "fleet", "fleeting", "flesh", "flexible", "flicker", "flight", "flimsy", "flinch",
    "fling", "flint", "flip", "flirt", "float", "flock", "flood", "floor", "flora", "flourish",
    "flow", "fluctuate", "fluent", "fluid", "fluke", "flush", "flutter", "flux", "foam", "focal",
    "focus", "fodder", "foe", "fog", "foil", "fold", "foliage", "folk", "folklore", "follow", "fond",
    "font", "food", "fool", "foot", "forage", "foray", "forbid", "force", "ford", "fore", "forecast",
    "forefather", "forefront", "forego", "foreground", "foreign", "foremost", "forensic", "forerunner",
    "foresee", "foreshadow", "forest", "forestall", "forever", "foreword", "forfeit", "forge",
    "forgery", "forget", "forgive", "fork", "forlorn", "form", "formal", "format", "formation",
    "formative", "former", "formidable", "formula", "formulate", "forsake", "fort", "forte", "forth",
    "forthcoming", "fortify", "fortitude", "fortnight", "fortress", "fortuitous", "fortunate",
    "fortune", "forum", "forward", "fossil", "foster", "foul", "found", "foundation", "founder",
    "fountain", "fraction", "fracture", "fragile", "fragment", "fragrant", "frail", "frame",
    "framework", "franchise", "frank", "frantic", "fraud", "fraught", "fray", "freak", "free",
    "freedom", "freeze", "freight", "frenetic", "frenzy", "frequent", "frequency", "fresh", "fret",
    "friction", "fridge", "friend", "fright", "frigid", "fringe", "frivolous", "frontier", "frost",
    "froth", "frown", "frugal", "fruit", "fruitful", "fruition", "frustrate", "fry", "fuel",
    "fugitive", "fulcrum", "fulfil", "fulfill", "full", "fumble", "fume", "fun", "function", "fund",
    "fundamental", "funeral", "fungus", "funnel", "funny", "fur", "furious", "furl", "furnace",
    "furnish", "furniture", "furor", "furore", "furrow", "further", "furthermore", "furtive", "fury",
    "fuse", "fusion", "fuss", "futile", "future", "fuzz",
}

PHRASE_WRITING_KEYWORDS = [
    "purpose", "enable", "seek to", "extent", "expense", "exchange", "range from", "priority",
    "distinguish", "comparison", "response to", "devote", "equip", "deprive", "data on", "relation to",
    "combine", "attribute", "given that", "vulnerable", "recognize", "account", "regardless", "addition",
    "tend to", "contrast", "in effect", "stem from", "vice versa", "aware of", "evidence of", "commit",
    "assumption", "assign", "integral", "consistent", "consist of", "expose", "discriminate", "separate",
    "reliance", "alternative", "access to", "associate", "engage in", "supply", "distinct", "context",
    "improve on", "adaptation", "compete", "source of income", "existence", "apply to", "attempt",
    "subject to", "indicate", "integrate", "average", "in the form of", "lead to", "define", "respond to",
    "conjunction", "rely on", "focus on", "event of", "apart from", "vital", "avoid doing", "confine",
    "translate into", "threaten", "worthy of", "force sb", "extract", "transform", "beyond the scope",
    "cooperate", "responsible for", "interact", "in theory", "afford to", "participate", "due to",
    "impact on", "suitable for", "incorporate", "compensate", "respect", "interfere", "relevant",
    "convert", "connection with", "advantage", "relative to", "adjust", "discourage", "consider",
    "prone to", "in the long", "in the short", "progress", "put forward", "research into", "in part",
    "lie at the heart", "likely to", "reason for", "on the other hand", "in so far as", "by far",
    "mortality rate", "play an important role", "play a role", "at a rate of", "meet one's need",
    "in need of", "allow for", "by no means", "harmful to", "over time", "guard against", "in turn",
    "bring about", "as opposed to", "in some cases", "be the case", "in short", "in short supply",
    "no doubt", "take measures", "in the field of", "in itself", "in that", "react to", "in favor of",
    "add sth", "similar to", "together with", "support for", "in other words", "related to",
    "achieve one's goal", "artificial intelligence", "in accordance with", "show signs of",
    "for instance", "result in", "result from", "with regard to", "regard", "rule out",
    "life expectancy", "may well", "not only", "die out", "whether or not", "take", "seriously",
    "deal with", "cut down", "limit", "as a whole", "in order to", "in the face of", "be faced with",
    "per capita", "tolerant of", "view", "be of importance", "take steps", "make use of",
    "in recent years", "rooted in", "lie in", "above all", "build on", "fail to", "determined to",
    "according to", "with the exception of", "base sth on", "the key to", "pose a threat", "be true of",
    "point of view", "a burning issue", "an approach to", "an insight into", "an objection to",
    "as a result", "available to", "concerned about", "dependent on", "eligible for", "equivalent to",
    "inferior to", "instrumental in", "preferable to", "prior to", "sensitive to", "superior to",
    "compensation for", "convince", "correspond to", "debate about", "draw a conclusion",
    "give rise to", "in light of", "in sum", "in the case of", "in view of", "invest in", "owing to",
    "point to", "resort to", "shed light on", "demand for", "majority of", "range of", "variation",
    "variety of", "account for", "act as", "adapt to", "adjust to", "agree on", "agreement on",
    "aim at", "aim to", "attitude towards", "arise from", "assist", "accessible to", "central to",
    "composed of", "concerned with", "conscious of", "crucial to", "essential to", "free from",
    "identical to", "involved in", "linked to", "resistant to", "benefit from", "blame", "by means of",
    "cater for", "compare", "comply with", "concentrate on", "contribute to", "divide into",
    "evolve from", "form the basis", "perspective", "impose", "in respect of", "in spite of",
    "in terms of", "judging by", "lack of", "on the basis of", "serve as", "so as to", "potential for",
    "with respect to", "as to", "within limits", "within reason", "in nature", "by nature",
]

PHRASE_LISTENING_KEYWORDS = [
    "appointment", "register for", "check on", "check with", "application form", "in stock", "arrange for",
    "in advance", "consult sb", "enroll in", "on board", "labour market", "on display", "inform sb",
    "charge for", "in charge of", "on campus", "greenhouse effect", "carbon dioxide", "waste disposal",
    "paid holiday", "natural selection", "ice age", "box office", "booked up", "sign up", "arrive at",
    "in writing", "take notes", "make a note", "hand out", "hand in", "fill in", "fill out", "on time",
    "time off", "in person", "by air", "on foot", "on business", "on offer", "on sale", "on the market",
    "for free", "in total", "take/do a course", "on duty", "inquire about", "job offer", "major in",
    "plan on", "on a diet", "on a daily basis", "on record", "at… intervals", "be located in",
    "be made from", "be rich in", "direct sb to", "federal government", "fine art", "the open air",
    "on land", "by hand", "give off", "give out", "pass through", "dry out", "catch fire", "crash into",
    "feed on", "suspend", "attach sth", "cover sth", "mix a with b", "in detail", "in full", "as follows",
    "if necessary", "if possible", "in case", "in case of", "at present", "at the beginning of",
    "at the end of", "in the middle of", "over the years", "from then on", "to date",
    "hundreds of thousands", "a couple of", "a set of", "on stage", "book", "raise money", "head for",
    "apologize", "communicate with", "report on", "specialize in", "advise sb", "be prepared for",
    "be ready to", "be welcome to", "pay for", "in contact", "follow up", "send out",
]

PHRASE_SPEAKING_KEYWORDS = [
    "willing to", "with one's bare hands", "in general", "not necessarily", "carry on", "for one's benefit",
    "be fair to", "persuade", "and so forth", "remind sb", "anxious to", "make an impression", "bound to",
    "complain", "reluctant", "on behalf of", "sympathetic", "under pressure", "be to blame", "a bit",
    "figure out", "in demand", "impress sb", "jump to conclusions", "take… for granted", "hang on",
    "come naturally", "be supposed to", "have no idea", "no longer", "in the first place",
    "make friends", "as far as… is concerned", "keep up with", "have… in mind", "once again",
    "for the most part", "be good for", "be no good", "as it were", "as for", "on hand", "pick up",
    "now that", "day and night", "so far", "far too", "in the public eye", "be blessed with",
    "take a break", "break down", "break up", "look after", "come up with", "come along",
    "when it comes to", "come across", "go on", "go out", "at times", "no problem", "in one's opinion",
    "work out", "turn up", "turn down", "turn out", "turn around", "bring up", "none of your business",
    "in that case", "sort out", "sort of", "take up", "take off", "take out", "by mistake",
    "what is more", "more or less", "the more", "feel free", "have trouble", "on one's own",
    "all of a sudden", "all in all", "a matter of time", "no matter", "no way", "in the way",
    "it is just as well", "for certain", "look on the bright side", "in a minute", "be familiar with",
    "come to life", "up and down", "on the road", "on top of", "ever so", "on the whole", "be about to",
    "take sb by surprise", "not yet", "straight away", "get going", "go without saying", "find out",
    "or so", "hardly ever", "try out", "to begin with", "in shape", "get hold of", "at first",
    "first of all", "be worried about", "for a while", "manage to", "believe in", "quite a few",
    "up to date", "for ages", "thanks to", "make a difference", "early on", "have sth in common",
    "let alone", "keep in touch", "think of", "by chance", "slow down", "around the corner",
    "be taken aback", "make money", "hear from", "be enthusiastic about", "be famous for", "be good at",
    "be interested in", "be nervous about", "be popular with", "be unfamiliar with", "be worth doing",
    "bear in mind", "care about", "make sense", "in a sense", "change one's mind", "make the most of",
    "for the moment", "at the moment", "give up", "wear sb out", "lose weight", "pay off", "move on",
    "care for", "be close to", "be surprised", "be better off", "for the better", "sure thing",
    "be sure to", "make sure", "worry about", "all walks of life", "in fact", "fit in", "at first glance",
    "stick to", "take a risk", "be used to", "be something of a", "nowhere near", "have something to do",
    "be/have to do with", "go with", "relate to", "end up", "put up", "put together",
]

PHRASE_WRITING_OVERRIDES = [
    "at the expense of", "give rise to", "in light of", "on the basis of",
    "in accordance with", "in conjunction with", "with respect to", "as opposed to",
    "in terms of", "attribute sth", "compensate for", "discriminate against",
    "take measures", "in so far as",
]

PHRASE_READING_KEYWORDS = [
    "originate in", "credit a with b", "entitle", "infer", "with reference to", "refer to",
    "be native to", "bound up with", "clue to", "in the course of", "dispense with", "attend to",
    "be designed to", "masses of", "scores of", "dozens of", "a host of", "an array of", "a wealth of",
    "a great many", "a great deal", "a number of", "on the horizon", "succumb to", "be descended from",
    "a rare breed", "be analogous to", "at random", "draw up", "draw sth from", "draw sb to", "draw sth out",
    "keep to", "in place", "take place", "take one's place", "in the heart of", "as yet", "a far cry from",
    "rob sb of", "break through", "break into", "break in", "look through", "look into", "come about",
    "go over", "go about", "go into", "go through", "go by", "happen to", "of all time", "at all times",
    "at one time", "hunt for", "come to light", "bring in", "set off", "set out", "set aside",
    "under fire", "take in", "take over", "take down", "take on", "treat", "anything like", "leave",
    "in and out", "back up", "make up", "inside out", "pile up", "fall into", "word for word", "but then",
    "wear out", "search for", "in search of", "search out", "wipe out", "escape from", "later on",
    "take no notice", "run through", "run off", "date from", "all but", "in all", "late in life",
    "up to sth", "pass on", "in question", "fall into disuse", "on/at the edge of", "hold up",
    "build sth", "build up", "suit sth", "meet with", "dispose of", "at/from the outset", "be different from",
    "speed up", "as if", "be attached to", "be devoid of", "be exclusive of", "be noted for",
    "be parallel to", "be separate from", "embark on", "emerge from", "establish oneself", "look to sb",
    "set about", "the advent of", "trace sth to", "belong to", "bring together", "far from",
    "make sense of", "be born with", "be known as", "be known for", "be able to", "be no need to",
    "allow sb to", "hope for", "do business", "in business", "in particular", "for a", "a comment on",
    "be aware", "cope with", "intend to", "carry out", "proceed to", "describe", "introduce",
    "engage with", "in existence", "appeal to", "take the lead", "be in", "return to", "in return",
    "decide on", "add up", "add in", "a search for", "on the point of", "be/have", "too… to",
    "with the help of", "in front of", "in between", "the same as", "as… as", "as far as", "in use",
    "be full of", "last but not least", "at any time", "at work", "on the", "by", "of",
]

PHRASE_T1_SET = {
    "for the purpose of", "enable sb to do", "seek to do", "refer to", "to some extent", "be willing to do",
    "suffer from sth", "a couple of", "in general", "range from a to b", "in particular", "cope with",
    "not necessarily", "intend to do", "carry out", "carry on", "in response to", "compare a to b",
    "distinguish a from b", "depend on", "in relation to", "combine sth with sth", "complain about/of",
    "register for sth", "make an appointment", "take sth into account", "regardless of sth", "in addition",
    "tend to do", "in contrast to", "in contrast", "greenhouse effect", "be aware of", "describe… as sth",
    "introduce… to…", "evidence of sth", "commit a crime", "be reluctant to do", "be designed to do",
    "consist of", "expose… to…", "separate… from…", "under pressure", "reliance on", "an alternative to sth",
    "access to sth", "associate… with…", "engage in sth", "supply sth to…", "application form",
    "compete with/against", "a source of income", "a bit", "apply to", "attempt to do", "indicate that…",
    "endangered species", "appeal to sb", "on average", "an average of", "in the form of", "lead to sth",
    "define sth as sth", "figure out", "respond to", "rely on", "focus on", "apart from", "in demand",
    "be vital to sth", "arrange for sth", "in stock", "avoid doing sth", "in detail", "in advance",
    "force sb to do", "cooperate with sb", "be responsible for", "interact with", "afford to do",
    "participate in sth", "due to", "labour market", "have an impact on", "on display", "inform sb of sth",
    "be suitable for", "charge for", "in charge of", "be relevant to", "in connection with",
    "take advantage of", "adjust sth to sth", "discourage sb from doing sth", "be supposed to do",
    "a period of", "consider… as sth", "in the long run", "no longer", "make progress", "return to sth",
    "in return", "put forward", "in the first place", "take place", "research into/on", "make friends with sb",
    "as far as… is concerned", "keep up with", "for the most part", "be likely to do", "be good for",
    "a reason for", "on the other hand", "hand in", "pick up", "so far", "by far", "take a break",
    "break down", "look into sth", "look after", "play an important role in", "meet one's need",
    "in need of", "allow sb to do", "in the long term", "in the short term", "come up with sth",
    "when it comes to", "go on", "be harmful to", "on time", "over time", "time off", "at times",
    "in person", "no problem", "in one's opinion", "work out", "turn to", "turn down", "turn out",
    "bring up", "bring about", "as opposed to", "in some cases", "in case", "in short", "on offer",
    "no doubt", "sort out", "take up", "take over", "take off", "what is more", "more or less",
    "the more… the more…", "if necessary", "treat… as sth", "the same as", "at present",
    "take measures to do", "in writing", "be full of sth", "carbon dioxide", "in the field of",
    "last but not least", "react to sth", "decide on sth", "make sense", "in favor of", "take notes",
    "change one's mind", "be similar to", "dozens of", "make up", "make the most of", "at the moment",
    "together with", "give up", "support for sth", "in other words", "be related to", "lose weight",
    "pay for sth", "pay off", "search for", "in search of", "achieve one's goal", "move on",
    "be close to", "escape from", "be surprised at/by", "artificial intelligence", "make sure",
    "worry about", "for instance", "in fact", "fit in", "result in sth", "result from sth", "for free",
    "have trouble doing sth", "waste disposal", "paid holiday", "at the beginning of", "be able to do",
    "on one's own", "to date", "with regard to", "regard… as sth", "all of a sudden", "all in all",
    "no matter…", "fill in", "fill out", "life expectancy", "not only… but also…", "die out",
    "be familiar with sth", "whether or not", "take… seriously", "deal with", "a great deal",
    "cut down", "limit… to…", "as a whole", "on the whole", "in order to do", "be faced with sth",
    "be booked up", "sign up", "arrive at/in", "communicate with", "play a role in sth", "view… as sth",
    "box office", "with the help of", "too… to do", "be interested in", "apologize for sth", "take steps",
    "find out", "if possible", "a number of", "make use of", "on sale", "in recent years", "above all",
    "at first", "first of all", "in front of", "be worried about", "build up", "manage to do",
    "believe in", "fail to do", "raise money", "according to", "up to date", "thanks to",
    "make a difference", "on a daily basis", "have sth in common", "keep in touch", "think of",
    "base sth on sth", "the key to sth", "by chance", "slow down", "pose a threat", "in total",
    "make money", "be different from", "point of view", "speed up", "aim to do", "an approach to sth",
    "as a result", "be available to", "be concerned about sth", "be dependent on", "be used to sth/doing sth",
    "convince sb of sth", "debate about sth", "draw a conclusion", "invest in sth", "owing to",
    "a demand for", "a majority of", "a range of sth", "a variety of sth", "account for sth", "adapt to sth",
    "adjust to sth", "agree on sth", "an attitude towards", "apply for sth", "at the end of sth",
    "be essential to/for sth", "be famous for sth", "be good at sth", "be involved in sth", "be known as sth",
    "be known for sth", "be linked to/with sth", "be located in", "be made from sth", "be popular with/among sb",
    "be prepared for sth", "be ready to do", "be rich in sth", "be worth doing sth", "belong to",
    "benefit from/by sth", "care about", "compare a with b", "concentrate on sth", "contribute to sth",
    "divide into sth", "in case of sth", "in spite of sth", "in terms of sth", "in the middle of sth",
    "inquire about", "job offer", "lack of sth", "major in sth", "on the basis of sth", "plan on sth",
    "stick to sth", "take a risk",
}

PHRASE_T3_SET = {
    "on the point of…", "scores of", "couple… with…", "credit a with b", "entitle sb to sth",
    "entitle sb to do", "infer sth from sth", "with reference to", "proceed to do", "be bound up with",
    "suspend… from sth", "in effect", "vice versa", "in the course of", "on the assumption that",
    "dispense with", "attend to", "be sympathetic to", "be distinct from", "masses of sth", "be subject to",
    "on the horizon", "in conjunction with", "in the event of sth", "at… intervals", "succumb to sth",
    "confine… to sth", "an array of", "be worthy of", "a host of", "beyond the scope of",
    "be descended from sb", "a rare breed", "be analogous to", "compensate sb for sth", "in… respect",
    "be relative to", "at random", "feed on/off sth", "be prone to do", "be prone to sth", "draw up",
    "draw sb to sth", "draw sth from…", "draw sth out", "keep to sth", "in part", "lie at the heart of sth",
    "within reason", "as it were", "as yet", "in so far as", "a far cry from sth", "be blessed with",
    "rob sb of sth", "break into sth", "allow for", "come about", "by no means", "go about sth",
    "guard against sth", "come to light", "in turn", "in short supply", "under fire", "take in",
    "take on", "anything like", "as follows", "in that", "in itself", "in a sense", "inside out",
    "word for word", "but then", "wipe out", "be better off", "in accordance with", "at first glance",
    "date from", "a great many", "all but", "rule out", "may well", "it is just as well that…",
    "up to sth", "on top of", "in question", "within limits", "ever so", "take sb by surprise",
    "in the face of sth", "fall into disuse", "per capita", "be tolerant of", "be of importance",
    "in nature", "by nature", "go without saying", "be rooted in sth", "lie in sth", "build on sth",
    "suit sth to…", "with the exception of", "let alone", "dispose of", "at/from the outset",
    "be taken aback", "be true of", "a burning issue", "a wealth of sth", "an insight into sth",
    "an objection to sth", "be devoid of sth", "be eligible for sth", "be equivalent to sth",
    "be exclusive of", "be inferior to", "be instrumental in sth", "be noted for sth", "be parallel to sth",
    "be preferable to sth", "prior to sth", "be separate from", "be something of a…", "be superior to",
    "correspond to sth", "embark on sth", "emerge from sth", "establish oneself", "give rise to sth",
    "in light of sth", "in sum", "in the case of sth", "in view of sth", "look to sb to do",
    "nowhere near", "point to sth", "resort to sth", "set about sth", "shed light on sth",
    "the advent of…", "trace sth to sth", "a variation in/of sth", "arise from sth", "be accessible to sb",
    "be central to sth", "be composed of sth", "be conscious of sth", "be crucial to sth",
    "be identical to/with", "be resistant to sth", "by means of sth", "cater for", "comply with sth",
    "evolve from sth", "form the basis for sth", "from a… perspective", "give off sth", "impose sth on…",
    "in respect of sth", "judging by/from sth", "make sense of sth", "serve as sth", "so as to do",
    "the potential for sth", "with respect to sth", "as to",
}

WORD_T1_BASE = {
    "ability", "able", "abroad", "absence", "absent", "absolute", "absorb", "academic", "accept",
    "access", "accident", "accompany", "accomplish", "account", "accurate", "accuse", "achieve",
    "achievement", "acid", "acknowledge", "acquire", "active", "activity", "actual", "actually",
    "adapt", "add", "addition", "additional", "address", "adequate", "adjust", "administration",
    "admire", "admit", "adopt", "adult", "advance", "advanced", "advantage", "adventure", "advertise",
    "advertisement", "advice", "advise", "affair", "affect", "afford", "affordable", "afraid",
    "agency", "agenda", "agent", "aggressive", "agree", "agreement", "agriculture", "agricultural",
    "ahead", "aid", "aim", "air", "aircraft", "airline", "airport", "alarm", "alcohol", "alive",
    "allow", "allowance", "almost", "alone", "alter", "alternative", "altitude", "altogether",
    "amateur", "amaze", "ambition", "ambitious", "ambulance", "amount", "ample", "amuse", "analyse",
    "analyze", "analysis", "ancient", "anger", "angle", "angry", "animal", "anniversary", "announce",
    "annoy", "annual", "anxiety", "anxious", "apart", "apartment", "apologise", "apologize", "apology",
    "apparent", "appeal", "appear", "appearance", "appetite", "apply", "application", "appoint",
    "appointment", "appreciate", "approach", "appropriate", "approval", "approve", "approximate",
    "architect", "architecture", "area", "argue", "argument", "arise", "arm", "army", "arrange",
    "arrangement", "arrest", "arrival", "arrive", "art", "article", "artificial", "artist", "artistic",
    "ash", "ashamed", "aside", "asleep", "aspect", "assess", "assessment", "asset", "assign",
    "assignment", "assist", "assistance", "assistant", "associate", "association", "assume",
    "assumption", "assure", "astonish", "athlete", "atmosphere", "atom", "attach", "attack", "attain",
    "attempt", "attend", "attendance", "attention", "attitude", "attract", "attraction", "attractive",
    "attribute", "audience", "author", "authority", "automatic", "autumn", "available", "avenue",
    "average", "avoid", "awake", "award", "aware", "awareness", "awful", "awkward", "background",
    "bacteria", "badge", "baggage", "bake", "balance", "balcony", "ban", "band", "bank", "bankrupt",
    "bar", "bare", "barely", "bargain", "bark", "barn", "barrier", "base", "basement", "basic",
    "basically", "basin", "basis", "basket", "batch", "bath", "battery", "battle", "bay", "beach",
    "beam", "bean", "bear", "beard", "beast", "beat", "beauty", "beef", "beer", "behave", "behaviour",
    "behavior", "belief", "believe", "bell", "belong", "belt", "bench", "bend", "beneath", "beneficial",
    "benefit", "berry", "bet", "betray", "beyond", "bias", "bicycle", "bid", "bill", "billion", "bin",
    "bind", "biography", "biology", "biological", "bird", "birth", "biscuit", "bite", "bitter",
    "blade", "blame", "blank", "blanket", "blast", "blaze", "bleed", "blend", "bless", "blind",
    "block", "blood", "bloom", "blossom", "blow", "board", "boast", "boat", "body", "boil", "bold",
    "bolt", "bomb", "bond", "bone", "bonus", "booklet", "boom", "boost", "boot", "border", "bore",
    "boring", "borrow", "boss", "botany", "bother", "bottle", "bottom", "bounce", "bound", "boundary",
    "bow", "bowl", "box", "brain", "brake", "branch", "brand", "brass", "brave", "bread", "break",
    "breakthrough", "breast", "breath", "breathe", "breed", "breeze", "brick", "bride", "bridge",
    "brief", "bright", "brilliant", "bring", "broad", "broadcast", "brochure", "bronze", "broom",
    "brow", "brown", "brush", "bubble", "bucket", "bud", "budget", "buffer", "bug", "build", "building",
    "bulb", "bulk", "bull", "bullet", "bully", "bump", "bunch", "bundle", "burden", "bureau", "burn",
    "burst", "bury", "bush", "business", "busy", "butcher", "butter", "butterfly", "button", "buyer",
    "cabin", "cabinet", "cable", "cafe", "cage", "cake", "calculate", "calendar", "calf", "calm",
    "camel", "camera", "camp", "campaign", "campus", "canal", "cancel", "cancer", "candidate", "candle",
    "candy", "cane", "cannon", "canoe", "canteen", "canvas", "cap", "capable", "capacity", "cape",
    "capital", "captain", "caption", "capture", "carbon", "card", "care", "career", "careful",
    "careless", "cargo", "carpenter", "carpet", "carriage", "carrier", "carrot", "carry", "cart",
    "cartoon", "carve", "case", "cash", "cashier", "cast", "castle", "casual", "catalogue", "catch",
    "category", "cater", "cathedral", "cattle", "cause", "caution", "cautious", "cave", "cease",
    "ceiling", "celebrate", "celebration", "celebrity", "cell", "cellar", "cement", "cemetery",
    "census", "cent", "central", "centre", "center", "century", "ceramic", "cereal", "ceremony",
    "certain", "certainly", "certificate", "chain", "chair", "chairman", "chalk", "challenge",
    "chamber", "champion", "chance", "change", "channel", "chaos", "chapel", "chapter", "character",
    "characteristic", "charge", "charity", "charm", "charming", "chart", "charter", "chase", "chat",
    "cheap", "cheat", "check", "cheek", "cheer", "cheerful", "cheese", "chef", "chemical", "chemist",
    "chemistry", "cheque", "cherish", "cherry", "chess", "chest", "chew", "chicken", "chief", "child",
    "childhood", "chill", "chimney", "chin", "china", "chip", "chocolate", "choice", "choir", "choke",
    "choose", "chop", "chord", "chorus", "chronic", "chunk", "church", "cigar", "cigarette", "cinema",
    "circle", "circuit", "circular", "circulate", "circumstance", "circus", "cite", "citizen", "city",
    "civic", "civil", "civilian", "civilisation", "civilization", "claim", "clamp", "clan", "clap",
    "clarify", "clarity", "clash", "clasp", "class", "classic", "classical", "classify", "classroom",
    "clause", "claw", "clay", "clean", "clear", "clearly", "clerk", "clever", "click", "client",
    "cliff", "climate", "climax", "climb", "cling", "clinic", "clinical", "clip", "cloak", "clock",
    "clone", "close", "closely", "closet", "cloth", "clothe", "clothes", "clothing", "cloud", "club",
    "clue", "clumsy", "cluster", "clutch", "coach", "coal", "coalition", "coarse", "coast", "coastal",
    "coat", "cocktail", "cocoa", "code", "coffee", "coffin", "cognitive", "coherent", "coin",
    "coincide", "coincidence", "cold", "collaborate", "collapse", "collar", "colleague", "collect",
    "collection", "collective", "college", "collide", "collision", "colonial", "colony", "colour",
    "color", "column", "comb", "combat", "combination", "combine", "comedy", "comet", "comfort",
    "comfortable", "comic", "command", "commence", "comment", "commerce", "commercial", "commission",
    "commit", "commitment", "committee", "commodity", "common", "commonly", "communicate",
    "communication", "communist", "community", "commute", "compact", "companion", "company",
    "comparable", "compare", "comparison", "compartment", "compass", "compassion", "compatible",
    "compel", "compensate", "compete", "competent", "competition", "competitive", "compile",
    "complain", "complaint", "complement", "complete", "completely", "complex", "complexity",
    "complicate", "complicated", "compliment", "comply", "component", "compose", "composer",
    "composition", "compound", "comprehend", "comprehension", "comprehensive", "compress", "comprise",
    "compromise", "compulsory", "compute", "computer", "comrade", "conceal", "concede", "conceive",
    "concentrate", "concentration", "concept", "concern", "concerned", "concert", "concession",
    "concise", "conclude", "conclusion", "concrete", "condemn", "condense", "condition", "conduct",
    "conductor", "cone", "confer", "conference", "confess", "confide", "confidence", "confident",
    "confidential", "confine", "confirm", "confirmation", "conflict", "conform", "confront", "confuse",
    "confusion", "congested", "congestion", "congratulate", "congress", "connect", "connection",
    "conquer", "conscience", "conscious", "consciousness", "consensus", "consent", "consequence",
    "consequently", "conservation", "conservative", "conserve", "consider", "considerable",
    "considerate", "consideration", "consist", "consistent", "console", "consolidate", "constant",
    "constantly", "constitute", "constitution", "constrain", "constraint", "construct", "construction",
    "consult", "consultant", "consume", "consumer", "consumption", "contact", "contain", "container",
    "contaminate", "contemplate", "contemporary", "contempt", "contend", "content", "contest",
    "context", "continent", "continental", "continual", "continue", "continuous", "contract",
    "contradict", "contrary", "contrast", "contribute", "contribution", "control", "controversial",
    "controversy", "convenience", "convenient", "convention", "conventional", "conversation",
    "converse", "convert", "convey", "convict", "conviction", "convince", "cook", "cooker", "cookie",
    "cool", "cooperate", "cooperation", "cooperative", "coordinate", "cope", "copper", "copy",
    "copyright", "coral", "cord", "core", "cork", "corn", "corner", "corporate", "corporation",
    "corps", "corpse", "correct", "correction", "correlate", "correlation", "correspond",
    "correspondence", "correspondent", "corridor", "corrode", "corrupt", "corruption", "cosmetic",
    "cosmic", "cost", "costly", "costume", "cosy", "cozy", "cottage", "cotton", "couch", "cough",
    "council", "counsel", "count", "counter", "counterpart", "country", "countryside", "county",
    "couple", "coupon", "courage", "courageous", "course", "court", "courtesy", "courtyard", "cousin",
    "cover", "coverage", "cow", "coward", "crab", "crack", "cradle", "craft", "cram", "crane", "crash",
    "crate", "crater", "crave", "crawl", "crazy", "cream", "create", "creation", "creative", "creature",
    "credible", "credit", "creek", "creep", "crew", "cricket", "crime", "criminal", "cripple", "crisis",
    "crisp", "criterion", "critic", "critical", "criticise", "criticize", "criticism", "crop", "cross",
    "crossing", "crossroads", "crouch", "crow", "crowd", "crowded", "crown", "crucial", "crude",
    "cruel", "cruise", "crumb", "crumble", "crunch", "crush", "crust", "crystal", "cub", "cube",
    "cucumber", "cue", "cuisine", "cultivate", "cultural", "culture", "cunning", "cupboard", "curb",
    "cure", "curiosity", "curious", "curl", "currency", "current", "currently", "curriculum", "curry",
    "curse", "curtain", "curve", "cushion", "custody", "custom", "customary", "customer", "customs",
    "cute", "cycle", "cylinder", "cynical", "daily", "dairy", "dam", "damage", "damp", "dance",
    "danger", "dangerous", "dare", "dark", "darling", "dart", "dash", "data", "database", "date",
    "daughter", "dawn", "daylight", "dazzle", "dead", "deadline", "deadly", "deaf", "deal", "dealer",
    "dean", "dear", "death", "debate", "debris", "debt", "decade", "decay", "deceit", "deceive",
    "decent", "decide", "decision", "decisive", "deck", "declaration", "declare", "decline", "decorate",
    "decoration", "decrease", "dedicate", "deduce", "deduct", "deed", "deem", "deep", "deeply", "deer",
    "default", "defeat", "defect", "defence", "defense", "defend", "deficiency", "deficit", "define",
    "definite", "definitely", "definition", "degrade", "degree", "delay", "delegate", "delete",
    "deliberate", "delicate", "delicious", "delight", "delighted", "deliver", "delivery", "demand",
    "democracy", "democratic", "demolish", "demonstrate", "demonstration", "denial", "dense", "density",
    "dental", "dentist", "deny", "depart", "department", "departure", "depend", "dependent", "depict",
    "deplete", "deploy", "deposit", "depot", "depress", "depressed", "depression", "deprive", "depth",
    "deputy", "derive", "descend", "descendant", "descent", "describe", "description", "desert",
    "deserve", "design", "designate", "designer", "desirable", "desire", "desk", "despair", "desperate",
    "despise", "despite", "dessert", "destination", "destiny", "destroy", "destruction", "destructive",
    "detach", "detail", "detailed", "detain", "detect", "detective", "detector", "deter", "detergent",
    "deteriorate", "determination", "determine", "determined", "detrimental", "devastate", "develop",
    "development", "deviate", "device", "devil", "devise", "devote", "devotion", "devour", "dew",
    "diagnose", "diagnosis", "diagram", "dial", "dialect", "dialogue", "diameter", "diamond", "diary",
    "dictate", "dictator", "dictionary", "die", "diesel", "diet", "differ", "difference", "different",
    "differentiate", "difficult", "difficulty", "diffuse", "dig", "digest", "digestion", "digit",
    "digital", "dignity", "dilemma", "diligent", "dilute", "dim", "dimension", "diminish", "dine",
    "dinner", "dinosaur", "dip", "diploma", "diplomat", "diplomatic", "direct", "direction", "directly",
    "director", "directory", "dirt", "dirty", "disability", "disable", "disabled", "disadvantage",
    "disagree", "disappear", "disappoint", "disappointed", "disappointment", "disaster", "disastrous",
    "disc", "discard", "discern", "discharge", "discipline", "disclose", "disco", "discount",
    "discourage", "discourse", "discover", "discovery", "discreet", "discrepancy", "discrete",
    "discriminate", "discrimination", "discuss", "discussion", "disease", "disguise", "disgust",
    "dish", "disillusion", "disk", "dislike", "dismay", "dismiss", "disorder", "disparity", "dispatch",
    "dispense", "disperse", "displace", "display", "displease", "disposal", "dispose", "disposition",
    "dispute", "disqualify", "disregard", "disrupt", "dissatisfy", "dissect", "dissolve", "distance",
    "distant", "distinct", "distinction", "distinctive", "distinguish", "distort", "distract",
    "distress", "distribute", "distribution", "district", "disturb", "disturbance", "ditch", "dive",
    "diverse", "diversity", "divert", "divide", "dividend", "divine", "division", "divorce", "dizzy",
    "dock", "doctor", "doctrine", "document", "documentary", "dodge", "dog", "dole", "doll", "dollar",
    "dolphin", "domain", "dome", "domestic", "dominant", "dominate", "donate", "donation", "donkey",
    "donor", "doom", "doorway", "dormitory", "dose", "dot", "double", "doubt", "doubtful", "dough",
    "dove", "down", "download", "downstairs", "downtown", "downward", "doze", "dozen", "draft", "drag",
    "dragon", "drain", "drainage", "drama", "dramatic", "dramatically", "drape", "drastic", "draw",
    "drawback", "drawer", "drawing", "dread", "dreadful", "dream", "dreary", "drench", "dress", "drift",
    "drill", "drink", "drip", "drive", "driver", "drizzle", "drone", "droop", "drop", "drought",
    "drown", "drug", "drum", "drunk", "dry", "dual", "dub", "dubious", "duck", "duct", "due", "duel",
    "duet", "duke", "dull", "duly", "dumb", "dump", "dune", "dung", "dungeon", "duplicate", "durable",
    "duration", "dusk", "dust", "dusty", "duty", "dwarf", "dwell", "dweller", "dwelling", "dwindle",
    "dye", "dynamic", "dynasty", "eager", "eagle", "ear", "early", "earn", "earnest", "earnings",
    "earphone", "earring", "earth", "earthquake", "ease", "easily", "east", "eastern", "easy", "eat",
    "ebb", "eccentric", "echo", "eclipse", "ecological", "ecology", "economic", "economical",
    "economics", "economist", "economy", "ecosystem", "edge", "edible", "edit", "edition", "editor",
    "editorial", "educate", "education", "educational", "educator", "eel", "effect", "effective",
    "effectively", "efficiency", "efficient", "effort", "egg", "ego", "eight", "either", "eject",
    "elaborate", "elapse", "elastic", "elbow", "elder", "elderly", "elect", "election", "electric",
    "electrical", "electrician", "electricity", "electron", "electronic", "electronics", "elegance",
    "elegant", "element", "elementary", "elephant", "elevate", "elevation", "elevator", "eleven",
    "elicit", "eligible", "eliminate", "elite", "eloquent", "else", "elsewhere", "elude", "elusive",
    "email", "embark", "embarrass", "embarrassing", "embassy", "embed", "embody", "embrace", "embroider",
    "embryo", "emerald", "emerge", "emergence", "emergency", "emigrant", "emigrate", "eminent",
    "emission", "emit", "emotion", "emotional", "empathy", "emperor", "emphasis", "emphasise",
    "emphasize", "empire", "empirical", "employ", "employee", "employer", "employment", "empower",
    "empress", "empty", "enable", "enact", "enamel", "enchant", "enclose", "enclosure", "encode",
    "encompass", "encounter", "encourage", "encouragement", "encroach", "encyclopedia", "end",
    "endanger", "endangered", "endeavour", "endeavor", "ending", "endless", "endorse", "endow",
    "endurance", "endure", "enemy", "energetic", "energy", "enforce", "enforcement", "engage",
    "engagement", "engine", "engineer", "engineering", "engrave", "engross", "enhance", "enigma",
    "enjoy", "enjoyable", "enjoyment", "enlarge", "enlighten", "enlist", "enormous", "enough",
    "enquire", "enquiry", "enrich", "enrol", "enroll", "enrollment", "ensemble", "ensue", "ensure",
    "entail", "enter", "enterprise", "entertain", "entertainment", "enthusiasm", "enthusiastic",
    "entice", "entire", "entirely", "entitle", "entity", "entrance", "entrepreneur", "entrust", "entry",
    "envelop", "envelope", "envious", "environment", "environmental", "envisage", "envision", "envoy",
    "envy", "enzyme", "epic", "epidemic", "episode", "epoch", "equal", "equality", "equally", "equate",
    "equation", "equator", "equilibrium", "equip", "equipment", "equity", "equivalent", "era",
    "eradicate", "erase", "eraser", "erect", "erode", "erosion", "err", "errand", "erratic", "error",
    "erupt", "eruption", "escalate", "escalator", "escape", "escort", "especially", "essay", "essence",
    "essential", "essentially", "establish", "establishment", "estate", "esteem", "estimate", "eternal",
    "ethic", "ethical", "ethics", "ethnic", "etiquette", "evacuate", "evade", "evaluate", "evaluation",
    "evaporate", "eve", "even", "evening", "event", "eventual", "eventually", "ever", "every",
    "everyday", "evidence", "evident", "evidently", "evil", "evoke", "evolution", "evolve", "exact",
    "exactly", "exaggerate", "exam", "examination", "examine", "example", "exasperate", "excavate",
    "excavation", "exceed", "exceedingly", "excel", "excellence", "excellent", "except", "exception",
    "exceptional", "excerpt", "excess", "excessive", "exchange", "excite", "excited", "excitement",
    "exciting", "exclaim", "exclude", "exclusion", "exclusive", "exclusively", "excursion", "excuse",
    "execute", "execution", "executive", "exemplify", "exempt", "exercise", "exert", "exhale",
    "exhaust", "exhausted", "exhaustion", "exhibit", "exhibition", "exhilarate", "exile", "exist",
    "existence", "existing", "exit", "exodus", "exotic", "expand", "expanse", "expansion", "expect",
    "expectation", "expedition", "expel", "expend", "expenditure", "expense", "expensive", "experience",
    "experienced", "experiment", "experimental", "expert", "expertise", "expire", "explain",
    "explanation", "explicit", "explode", "exploit", "exploitation", "exploration", "explore",
    "explorer", "explosion", "explosive", "export", "expose", "exposition", "exposure", "express",
    "expression", "expressive", "exquisite", "extend", "extension", "extensive", "extent", "exterior",
    "exterminate", "external", "extinct", "extinction", "extinguish", "extra", "extract",
    "extraordinary", "extravagant", "extreme", "extremely", "eye", "eyebrow", "eyelash", "eyelid",
    "eyesight", "eyewitness",
}


# =============================================================================
# Text Normalization & Pure-Stdlib PDF ToUnicode CMap Extractor
# =============================================================================

def clean_str(text: str) -> str:
    """Normalize NFKC, map CJK Radicals Supplement to standard CJK, and collapse spaces."""
    s = unicodedata.normalize("NFKC", text)
    s = "".join(RADICAL_FIX.get(ch, ch) for ch in s)
    s = s.replace("...", "…")
    return re.sub(r"\s+", " ", s).strip()


def clean_word(text: str) -> str:
    """Clean an English headword/phrase (also fixing wrapped hyphen spacing like 'quake- resistant')."""
    s = clean_str(text)
    return re.sub(r"-\s+", "-", s)


def clean_meaning(text: str) -> str:
    """Clean a meaning string and sanitize legacy dictation phrasing to '听音拼写'."""
    return clean_str(text).replace("\u542c\u5199", "听音拼写")


def norm_key(word: str) -> str:
    """Canonical deduplication key for a word or phrase."""
    return re.sub(r"\s+", " ", clean_word(word).lower())


def parse_pdf_objects(raw: bytes) -> dict[int, tuple[bytes, bytes]]:
    """Parse PDF indirect objects cleanly respecting /Length for binary streams."""
    objs: dict[int, tuple[bytes, bytes]] = {}
    hdr_re = re.compile(rb"(?:^|[\r\n])(\d+)\s+0\s+obj\b")
    pos = 0
    total_len = len(raw)

    while True:
        match = hdr_re.search(raw, pos)
        if not match:
            break
        oid = int(match.group(1))
        body_start = match.end()
        endobj_pos = raw.find(b"endobj", body_start)
        stream_pos = raw.find(b"stream", body_start, endobj_pos if endobj_pos != -1 else total_len)

        if stream_pos != -1 and (endobj_pos == -1 or stream_pos < endobj_pos):
            dict_bytes = raw[body_start:stream_pos]
            s_start = stream_pos + 6
            if raw[s_start : s_start + 2] == b"\r\n":
                s_start += 2
            elif raw[s_start : s_start + 1] in (b"\n", b"\r"):
                s_start += 1

            mlen = re.search(rb"/Length\s+(\d+)(?!\s+\d+\s+R)", dict_bytes)
            if mlen:
                slen = int(mlen.group(1))
                stream_bytes = raw[s_start : s_start + slen]
                after = s_start + slen
                e_endobj = raw.find(b"endobj", after)
                pos = e_endobj + 6 if e_endobj != -1 else after
            else:
                es = raw.find(b"endstream", s_start)
                stream_bytes = raw[s_start:es].rstrip(b"\r\n") if es != -1 else b""
                e_endobj = raw.find(b"endobj", es if es != -1 else s_start)
                pos = e_endobj + 6 if e_endobj != -1 else total_len
            objs[oid] = (dict_bytes, stream_bytes)
        else:
            if endobj_pos == -1:
                break
            objs[oid] = (raw[body_start:endobj_pos], b"")
            pos = endobj_pos + 6
    return objs


def parse_cmap(data: bytes) -> tuple[dict[int, str], int]:
    """Parse a PDF ToUnicode CMap stream, returning (code_to_unicode, byte_width)."""
    txt = data.decode("latin1", errors="ignore")
    mapping: dict[int, str] = {}
    code_hex_len = 4

    for blk in re.findall(r"beginbfchar\s*(.*?)\s*endbfchar", txt, re.S):
        for src, dst in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
            code_hex_len = len(src)
            mapping[int(src, 16)] = bytes.fromhex(dst).decode("utf-16-be", errors="ignore")

    for blk in re.findall(r"beginbfrange\s*(.*?)\s*endbfrange", txt, re.S):
        for line in blk.splitlines():
            line = line.strip()
            if not line:
                continue
            m_arr = re.match(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[(.*)\]", line)
            if m_arr:
                code_hex_len = len(m_arr.group(1))
                start = int(m_arr.group(1), 16)
                for idx, dst in enumerate(re.findall(r"<([0-9A-Fa-f]+)>", m_arr.group(3))):
                    mapping[start + idx] = bytes.fromhex(dst).decode("utf-16-be", errors="ignore")
                continue
            m_rng = re.match(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", line)
            if m_rng:
                code_hex_len = len(m_rng.group(1))
                start = int(m_rng.group(1), 16)
                end = int(m_rng.group(2), 16)
                dst_base = int(m_rng.group(3), 16)
                for code in range(start, end + 1):
                    mapping[code] = chr(dst_base + (code - start))

    byte_width = 1 if code_hex_len <= 2 else 2
    return mapping, byte_width


def decode_hex_str(hex_s: str, cmap_info: tuple[dict[int, str], int]) -> str:
    cmap, byte_width = cmap_info
    step = byte_width * 2
    return "".join(
        cmap.get(int(hex_s[i : i + step], 16), "")
        for i in range(0, len(hex_s), step)
        if i + step <= len(hex_s)
    )


def decode_pdf_literal(raw_bytes: bytes, cmap_info: tuple[dict[int, str], int]) -> str:
    cmap, byte_width = cmap_info
    buf = bytearray()
    i, n = 0, len(raw_bytes)
    esc = {
        ord("n"): 10,
        ord("r"): 13,
        ord("t"): 9,
        ord("b"): 8,
        ord("f"): 12,
        ord("("): 40,
        ord(")"): 41,
        ord("\\"): 92,
    }
    while i < n:
        ch = raw_bytes[i]
        if ch == 92 and i + 1 < n:
            nxt = raw_bytes[i + 1]
            if nxt in esc:
                buf.append(esc[nxt])
                i += 2
            elif 48 <= nxt <= 55:
                m = re.match(rb"[0-7]{1,3}", raw_bytes[i + 1 : i + 4])
                if m:
                    buf.append(int(m.group(0), 8))
                    i += 1 + len(m.group(0))
                else:
                    i += 1
            else:
                buf.append(nxt)
                i += 2
        else:
            buf.append(ch)
            i += 1

    if byte_width == 1:
        return "".join(cmap.get(b, chr(b) if 32 <= b < 127 else "") for b in buf)
    return "".join(
        cmap.get((buf[j] << 8) | buf[j + 1], "")
        for j in range(0, len(buf) - 1, 2)
    )


def extract_page_tokens(
    stream: bytes,
    font_cmaps: dict[str, tuple[dict[int, str], int]],
) -> list[tuple[float, float, str]]:
    """Extract positioned text tokens (x, y, text) from a PDF page content stream."""
    tokens: list[tuple[float, float, str]] = []
    empty_cmap: tuple[dict[int, str], int] = ({}, 2)

    for bt in re.finditer(rb"BT\b(.*?)\bET", stream, re.S):
        cur_font: str | None = None
        x, y = 0.0, 0.0
        for line in bt.group(1).splitlines():
            line = line.strip()
            if not line:
                continue
            mf = re.match(rb"/(F\d+)\s+[\d.]+\s+Tf", line)
            if mf:
                cur_font = mf.group(1).decode("ascii")
                continue
            mtm = re.match(
                rb"[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+([\d.\-]+)\s+([\d.\-]+)\s+Tm",
                line,
            )
            if mtm:
                x, y = float(mtm.group(1)), float(mtm.group(2))
                continue
            mtd = re.match(rb"([\d.\-]+)\s+([\d.\-]+)\s+T[dD]", line)
            if mtd:
                x += float(mtd.group(1))
                y += float(mtd.group(2))
                continue

            cmap_info = font_cmaps.get(cur_font or "", empty_cmap)
            if line.endswith(b"Tj"):
                mh = re.search(rb"<([0-9A-Fa-f]+)>\s*Tj$", line)
                if mh:
                    s = decode_hex_str(mh.group(1).decode("ascii"), cmap_info)
                    if s:
                        tokens.append((x, y, s))
                else:
                    ml = re.search(rb"\((.*)\)\s*Tj$", line)
                    if ml:
                        s = decode_pdf_literal(ml.group(1), cmap_info)
                        if s:
                            tokens.append((x, y, s))
            elif line.endswith(b"TJ"):
                ma = re.search(rb"\[(.*)\]\s*TJ$", line)
                if ma:
                    parts: list[str] = []
                    for item in re.finditer(rb"<([0-9A-Fa-f]+)>|\((?:\\.|[^\\)])*\)", ma.group(1)):
                        if item.group(1) is not None:
                            parts.append(decode_hex_str(item.group(1).decode("ascii"), cmap_info))
                        else:
                            parts.append(decode_pdf_literal(item.group(0)[1:-1], cmap_info))
                    s = "".join(parts)
                    if s:
                        tokens.append((x, y, s))
    return tokens


def _is_phrase_entry(word: str, meaning: str, section: str = "") -> bool:
    """Heuristically distinguish multi-word phrases/collocations from single words."""
    sec_lower = section.lower()
    if any(cue in sec_lower for cue in ("词组", "短语", "phrase", "collocation")):
        return True
    if re.search(r"^(?:phrv|idm|collocation|phr)\.", meaning):
        return True
    if " " in word or "…" in word or "/" in word:
        return True
    return False


def parse_bbdc_pdf(pdf_path: Path, source_label: str | None = None) -> list[dict[str, Any]]:
    """Parse a two-column vocabulary/phrase PDF (e.g. 不背单词 export) using pure stdlib."""
    if not pdf_path.is_file():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    raw = pdf_path.read_bytes()
    objs = parse_pdf_objects(raw)
    if not objs:
        raise ValueError(f"No PDF indirect objects found in {pdf_path}")

    def get_stream(oid: int) -> bytes:
        if oid not in objs:
            return b""
        dbytes, sbytes = objs[oid]
        if not sbytes:
            return b""
        if b"/FlateDecode" in dbytes:
            return zlib.decompress(sbytes)
        return sbytes

    font_obj_cmaps: dict[int, tuple[dict[int, str], int]] = {}
    for oid, (dbytes, _) in objs.items():
        m = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", dbytes)
        if m:
            font_obj_cmaps[oid] = parse_cmap(get_stream(int(m.group(1))))

    root_pages = next(
        (
            oid
            for oid, (db, _) in objs.items()
            if re.search(rb"/Type\s*/Pages\b", db) and b"/Parent" not in db
        ),
        None,
    )
    if root_pages is None:
        raise ValueError(f"Could not locate PDF /Pages tree root in {pdf_path}")

    ordered_pages: list[int] = []

    def walk_pages(oid: int) -> None:
        if oid not in objs:
            return
        db = objs[oid][0]
        if re.search(rb"/Type\s*/Pages\b", db):
            km = re.search(rb"/Kids\s*\[(.*?)\]", db, re.S)
            if km:
                for ref in re.findall(rb"(\d+)\s+0\s+R", km.group(1)):
                    walk_pages(int(ref))
        elif re.search(rb"/Type\s*/Page(?![a-zA-Z])", db):
            ordered_pages.append(oid)

    walk_pages(root_pages)

    entries: list[dict[str, Any]] = []
    for p_idx, p_oid in enumerate(ordered_pages, start=1):
        p_db = objs[p_oid][0]
        res_db = p_db
        rm = re.search(rb"/Resources\s+(\d+)\s+0\s+R", p_db)
        if rm and int(rm.group(1)) in objs:
            res_db = objs[int(rm.group(1))][0]

        fmap: dict[str, tuple[dict[int, str], int]] = {}
        fm = re.search(rb"/Font\s*<<(.*?)>>", res_db, re.S)
        if not fm:
            fref = re.search(rb"/Font\s+(\d+)\s+0\s+R", res_db)
            if fref and int(fref.group(1)) in objs:
                fm = re.search(rb"<<(.*?)>>", objs[int(fref.group(1))][0], re.S)
        if fm:
            for fname, foid in re.findall(rb"/(F\d+)\s+(\d+)\s+0\s+R", fm.group(1)):
                fmap[fname.decode("ascii")] = font_obj_cmaps.get(int(foid), ({}, 2))

        stream_chunks: list[bytes] = []
        cm_single = re.search(rb"/Contents\s+(\d+)\s+0\s+R", p_db)
        if cm_single:
            stream_chunks.append(get_stream(int(cm_single.group(1))))
        else:
            cm_arr = re.search(rb"/Contents\s*\[(.*?)\]", p_db, re.S)
            if cm_arr:
                for cref in re.findall(rb"(\d+)\s+0\s+R", cm_arr.group(1)):
                    stream_chunks.append(get_stream(int(cref)))
        if not stream_chunks:
            continue

        toks = extract_page_tokens(b"\n".join(stream_chunks), fmap)
        title_toks = [clean_str(t) for x, y, t in toks if y > 775 and x < 350]
        sec_title = " ".join(title_toks).strip()

        left_nums = sorted(
            [
                (y, int(clean_str(t)))
                for x, y, t in toks
                if 36 <= x < 63 and 70 <= y <= 745 and clean_str(t).isdigit()
            ],
            key=lambda z: -z[0],
        )
        right_nums = sorted(
            [
                (y, int(clean_str(t)))
                for x, y, t in toks
                if 295 <= x < 335 and 70 <= y <= 745 and clean_str(t).isdigit()
            ],
            key=lambda z: -z[0],
        )

        def assign(
            anchors: list[tuple[float, int]],
            cands: list[tuple[float, float, str]],
        ) -> dict[int, list[tuple[float, float, str]]]:
            rmap: dict[int, list[tuple[float, float, str]]] = {num: [] for _, num in anchors}
            if not anchors:
                return rmap
            ys = [ay for ay, _ in anchors]
            nums = [an for _, an in anchors]
            for x, y, txt in cands:
                bi = min(range(len(ys)), key=lambda i: abs(ys[i] - y))
                if abs(ys[bi] - y) <= 22.0:
                    rmap[nums[bi]].append((y, x, txt))
            for arr in rmap.values():
                arr.sort(key=lambda z: (-round(z[0], 1), z[1]))
            return rmap

        l_rows = assign(
            left_nums,
            [(x, y, clean_str(t)) for x, y, t in toks if 62 <= x < 280 and 70 <= y <= 745 and clean_str(t)],
        )
        r_rows = assign(
            right_nums,
            [(x, y, clean_str(t)) for x, y, t in toks if 330 <= x < 548 and 70 <= y <= 745 and clean_str(t)],
        )

        for _, num in left_nums:
            w_str = clean_word(" ".join(t for _, _, t in l_rows.get(num, [])))
            m_parts: list[str] = []
            prev_y: float | None = None
            for yy, _xx, t in r_rows.get(num, []):
                if prev_y is not None and abs(prev_y - yy) > 3.5:
                    if re.match(
                        r"^(?:phrv|usage|idm|collocation|phr|prep|n|v|vt|vi|adj|adv|conj|pron|num|int|art)\.",
                        t,
                    ):
                        m_parts.append("；" + t)
                    else:
                        m_parts.append(t)
                else:
                    sep = " " if m_parts and m_parts[-1][-1].isascii() and t[0].isascii() else ""
                    m_parts.append(sep + t)
                prev_y = yy
            m_str = clean_meaning("".join(m_parts))
            if not w_str or not m_str:
                continue

            is_phrase = _is_phrase_entry(w_str, m_str, sec_title)
            src_prefix = source_label or ("核心词组" if is_phrase else "词根词汇")
            entries.append(
                {
                    "word": w_str,
                    "meaning": m_str,
                    "kind": "phrase" if is_phrase else "word",
                    "src": f"{src_prefix} #{num}",
                    "section": sec_title,
                    "page": p_idx,
                    "num": num,
                }
            )
    return entries


# =============================================================================
# CSV / TSV Parser (Two-Column word,meaning + Optional Metadata Columns)
# =============================================================================

_HEADER_WORD_ALIASES = {"word", "w", "term", "phrase", "english", "vocab", "单词", "词组", "词汇", "英文"}
_HEADER_MEANING_ALIASES = {"meaning", "m", "definition", "chinese", "zh", "cn", "释义", "中文", "词义"}
_HEADER_KIND_ALIASES = {"kind", "k", "type", "类型"}
_HEADER_TIER_ALIASES = {"tier", "t", "band", "level", "分级", "梯队"}
_HEADER_MODULE_ALIASES = {"module", "mod", "skill", "模块", "科目"}
_HEADER_TIP_ALIASES = {"tip", "note", "memory", "提示", "助记"}
_HEADER_SRC_ALIASES = {"src", "source", "来源"}


def _read_text_auto_encoding(path: Path) -> str:
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "gb18030"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def parse_delimited_file(
    path: Path,
    delimiter: str = ",",
    source_label: str | None = None,
) -> list[dict[str, Any]]:
    """Parse a CSV or TSV vocabulary file (two-column word,meaning or headed columns)."""
    if not path.is_file():
        raise FileNotFoundError(f"Input file not found: {path}")

    text = _read_text_auto_encoding(path)
    reader = csv.reader(text.splitlines(), delimiter=delimiter)
    raw_rows = [
        [cell.strip() for cell in row]
        for row in reader
        if any(cell.strip() for cell in row)
    ]
    # Drop comment lines starting with '#'
    rows = [row for row in raw_rows if not row[0].startswith("#")]
    if not rows:
        return []

    col_map: dict[str, int] = {"word": 0, "meaning": 1}
    start_idx = 0

    first_norm = [c.strip().lower() for c in rows[0]]
    if (
        len(first_norm) >= 2
        and first_norm[0] in _HEADER_WORD_ALIASES
        and first_norm[1] in _HEADER_MEANING_ALIASES
    ):
        start_idx = 1
        col_map = {}
        for idx, cname in enumerate(first_norm):
            if cname in _HEADER_WORD_ALIASES and "word" not in col_map:
                col_map["word"] = idx
            elif cname in _HEADER_MEANING_ALIASES and "meaning" not in col_map:
                col_map["meaning"] = idx
            elif cname in _HEADER_KIND_ALIASES and "kind" not in col_map:
                col_map["kind"] = idx
            elif cname in _HEADER_TIER_ALIASES and "tier" not in col_map:
                col_map["tier"] = idx
            elif cname in _HEADER_MODULE_ALIASES and "module" not in col_map:
                col_map["module"] = idx
            elif cname in _HEADER_TIP_ALIASES and "tip" not in col_map:
                col_map["tip"] = idx
            elif cname in _HEADER_SRC_ALIASES and "src" not in col_map:
                col_map["src"] = idx

    src_prefix = source_label or path.stem
    entries: list[dict[str, Any]] = []

    def _get(row: list[str], key: str) -> str:
        idx = col_map.get(key)
        if idx is None or idx >= len(row):
            return ""
        return row[idx].strip()

    for line_no, row in enumerate(rows[start_idx:], start=1):
        if len(row) < 2:
            continue
        w_str = clean_word(_get(row, "word"))
        m_str = clean_meaning(_get(row, "meaning"))
        if not w_str or not m_str:
            continue

        raw_kind = _get(row, "kind").lower()
        if raw_kind in validate_mod.VALID_PACK_KINDS:
            kind = raw_kind
        else:
            kind = "phrase" if _is_phrase_entry(w_str, m_str) else "word"

        raw_tier = _get(row, "tier").upper()
        tier_override = raw_tier if raw_tier in validate_mod.VALID_PACK_TIERS else None

        raw_mod = _get(row, "module").lower()
        mod_override = raw_mod if raw_mod in validate_mod.MODULE_PREFIX else None

        tip_str = clean_str(_get(row, "tip"))
        # For headerless 3-column CSV/TSV, support optional col 2 as kind or tip
        if start_idx == 0 and len(row) >= 3 and not tip_str:
            col2 = clean_str(row[2])
            if col2.lower() in validate_mod.VALID_PACK_KINDS:
                kind = col2.lower()
            elif col2:
                tip_str = col2

        src_val = clean_str(_get(row, "src")) or f"{src_prefix} #{line_no}"
        entry: dict[str, Any] = {
            "word": w_str,
            "meaning": m_str,
            "kind": kind,
            "src": src_val,
        }
        if tier_override:
            entry["tier_override"] = tier_override
        if mod_override:
            entry["module_override"] = mod_override
        if tip_str:
            entry["tip"] = tip_str
        entries.append(entry)

    return entries


# =============================================================================
# IELTS Band Tier (T1-T4) & 4-Module Router
# =============================================================================

def classify_phrase(word: str, meaning: str) -> tuple[str, str, str]:
    """Return (module, tier, freq_label) for a multi-word phrase or collocation."""
    p = norm_key(word)
    m = meaning

    if p in PHRASE_T1_SET:
        tier, freq = "T1", TIER_FREQ_LABEL["T1"]
    elif p in PHRASE_T3_SET:
        tier, freq = "T3", TIER_FREQ_LABEL["T3"]
    else:
        tier, freq = "T2", TIER_FREQ_LABEL["T2"]

    def matches_any(kws: list[str]) -> bool:
        return any(kw in p for kw in kws)

    # Formal academic exact-phrase overrides (e.g. 'in that' -> writing T3, while 'in that case' -> speaking T2)
    if p == "in that":
        mod = "writing"
    elif matches_any(PHRASE_LISTENING_KEYWORDS):
        mod = "listening"
    elif matches_any(PHRASE_SPEAKING_KEYWORDS) and not matches_any(PHRASE_WRITING_OVERRIDES):
        mod = "speaking"
    elif matches_any(PHRASE_WRITING_KEYWORDS):
        mod = "writing"
    elif matches_any(PHRASE_READING_KEYWORDS):
        mod = "reading"
    else:
        if "idm." in m:
            mod = "speaking"
        elif "collocation." in m:
            mod = "writing"
        else:
            mod = "reading"

    return mod, tier, freq


def classify_word(word: str, meaning: str) -> tuple[str, str, str]:
    """Return (module, tier, freq_label) for a single vocabulary item."""
    w = norm_key(word)
    m = meaning
    w_clean = re.sub(r"[^a-z\-]", "", w)

    is_technical = bool(
        re.search(
            r"\[(动|植|医|化|物|解|生|地|矿|律|军|航|古|宗|音|数|天|语)\]"
            r"|(?:科|属|纲|目)动物|化学元素|金属元素|一种(?:植物|鱼|鸟|树|草|病|药|矿|乐器|织物)",
            m,
        )
    )
    is_rare_morph = (
        len(w_clean) >= 14
        and w_clean not in LISTENING_CORE_SET
        and w_clean not in WRITING_CORE_SET
        and w_clean not in READING_CORE_T1_T2
    )

    if w_clean in WRITING_CORE_SET:
        mod = "writing"
    elif w_clean in SPEAKING_CORE_SET:
        mod = "speaking"
    elif w_clean in LISTENING_CORE_SET:
        mod = "listening"
    else:
        if not is_technical and len(w_clean) <= 13 and re.search(
            r"(?:公寓|宿舍|预约|预订|报名|学费|课程|讲座|实验室|图书馆|博物馆|展览|画廊|剧院|体育馆|公园|车站|航班|行李|乘客|护照|签证|发票|收据|折扣|押金|租金|保险|诊所|药房|症状|过敏|营养|家具|阳台|走廊|地下室|郊区|通勤|自行车|行人|人行道|渡轮|隧道|港口|码头|农场|果园|牧场|湿地|冰川|火山|地震|洪水|干旱|化石|文物|雕塑|陶器|瓷器|织物|棉花|皮革|木材|塑料|金属|电池|引擎|卫星|手册|目录|日历|日程|餐馆|咖啡|甜点|蔬菜|水果|海鲜|饮料|零食|体育|羽毛球|网球|篮球|划船|潜水|滑雪|徒步|露营|帐篷|纪念品|明信片|包裹|邮局|银行|支票|货币|同事|委员会|志愿者|申请人|导师|教授|建筑师|考古|生物学家|医生|牙医|护士|厨师|木匠|水电工|园丁)",
            m,
        ):
            mod = "listening"
        elif (
            not is_technical
            and re.search(
                r"(?:政策|法规|立法|政府|财政|税收|补贴|投资|预算|经济|通胀|衰退|贫困|不平等|差距|城市化|全球化|工业化|自动化|基础设施|可持续|生态|排放|污染|治理|缓解|减轻|恶化|加剧|抑制|限制|约束|实施|推行|贯彻|监管|规范|分配|配置|资助|促进|培养|推动|削弱|破坏|危害|威胁|优先|倡导|支持|反对|谴责|妥协|弥补|抵消|解决|消除|废除|遵守|违反|惩罚|强加|激励|动机|效率|生产力|竞争力|就业|失业|劳动力|消费|现象|趋势|转变|转型|影响|后果|结果|因素|原因|替代|措施|策略|方案|机制|标准|指标|观点|立场|共识|争议|困境|矛盾|冲突|显著|大幅|急剧|逐步|稳定|适度|微弱|有害|不利|有益|关键|重要|必要|普遍|盛行|不可避免|可行|过度|不足|匮乏|充足|比例|波动|暴跌|飙升|停滞|超过|压倒|归因|源于|引发|刺激|增强|改善|巩固|保障|维护|保留|整合|融合|平衡|依赖|缺乏|剥夺|滥用|忽视|低估|夸大|扭曲|操纵|歧视|边缘化|孤立|脆弱|易受|有韧性|灵活|僵化|过时|传统|现代|创新|先进|全面|严格|宽松|透明|问责|伦理|道德|社会|文化|人口|代际|心理|认知|学术|职业|教育|课程|识字|自律|自主|合作|协作|凝聚|和谐|多样性|包容|遗产|隐私|审查|偏见|成见|上瘾|久坐|肥胖|寿命|拥堵|犯罪|改造|威慑|正义|公平|责任|义务|承诺)",
                m,
            )
            and re.search(r"(?:vt\.|vi\.|v\.|n\.|adj\.|adv\.)", m)
        ):
            mod = "writing"
        elif not is_technical and len(w_clean) <= 12 and re.search(
            r"(?:热情|不情愿|同情|放松|忙碌|乏味|无聊|迷人|难忘|刺激|搞笑|幽默|慷慨|固执|外向|内向|可靠|诚实|真诚|地道|舒适|宽敞|热闹|充满活力|风景|惊艳|方便|实惠|有回报|有成就感|挑战性|疲惫|提神|怀旧|鼓舞|崩溃|焦虑|紧张|激动|高兴|乐观|悲观|感激|自豪|嫉妒|尴尬|沮丧|烦人|失望|后悔|好奇|渴望|痴迷|懒惰|笨拙|礼貌|粗鲁|友好|好客|耐心|宽容|随和|谦虚|傲慢|自私|体贴|忠诚|有创意|有天赋|聪明|明智|成熟|天真|勇敢|自信|害羞|爱冒险|谨慎|整洁|杂乱|准时|随意|时尚|复古|独特|普通|罕见|古怪|极好|糟糕|欣赏|享受|热爱|珍惜|钦佩|社交|闲逛|漫步|探索|庆祝|聚会|款待|招待|品尝|推荐|劝说|鼓励|安慰|原谅|道歉|抱怨|争吵|犹豫|克服|回忆|氛围|气氛|习惯|爱好|消遣|假期|婚礼|习俗|美食|童年|青春|亲戚|邻居|熟人|偶像|性格|脾气|好运|巧合|冒险|压力|满足|快乐|乐趣|温暖|宁静|自由|坦白|老实说|基本上|实际上|显然|绝对|偶尔|很少|经常|最终|突然|幸运|遗憾|令人惊讶)",
            m,
        ):
            mod = "speaking"
        else:
            mod = "reading"

    if is_technical or is_rare_morph:
        tier, freq = "T4", TIER_FREQ_LABEL["T4"]
        mod = "reading"
    elif (
        w_clean in WORD_T1_BASE
        or (w_clean in LISTENING_CORE_SET and len(w_clean) <= 10)
        or (w_clean in WRITING_CORE_SET and len(w_clean) <= 9)
    ):
        tier, freq = "T1", TIER_FREQ_LABEL["T1"]
    elif (
        w_clean in WRITING_CORE_SET
        or w_clean in LISTENING_CORE_SET
        or w_clean in SPEAKING_CORE_SET
        or w_clean in READING_CORE_T1_T2
    ):
        tier, freq = "T2", TIER_FREQ_LABEL["T2"]
    else:
        senses = m.count("；") + m.count(";") + 1
        has_common_pos = bool(re.search(r"^(?:n|v|vt|vi|adj|adv)\.", m))
        if re.search(r"<古>|<罕>|<俚>|<方>|<诗>|<贬>|<书>|戏称|骂人|粗话", m):
            tier, freq = "T4", TIER_FREQ_LABEL["T4"]
            mod = "reading"
        elif senses >= 3 and len(w_clean) <= 9 and has_common_pos:
            tier, freq = "T2", TIER_FREQ_LABEL["T2"]
        elif len(w_clean) <= 11 and (senses >= 2 or mod in ("writing", "listening", "speaking")):
            tier, freq = "T3", TIER_FREQ_LABEL["T3"]
        else:
            tier, freq = "T4", TIER_FREQ_LABEL["T4"]
            mod = "reading"

    return mod, tier, freq


def classify_entry(entry: dict[str, Any]) -> tuple[str, str, dict[str, str]]:
    """Classify a normalized input entry into (module, tier, pack_item_dict)."""
    w = clean_word(entry["word"])
    m = clean_meaning(entry["meaning"])
    kind = entry.get("kind") or ("phrase" if _is_phrase_entry(w, m) else "word")
    if kind == "phrase":
        mod, tier, freq = classify_phrase(w, m)
    else:
        mod, tier, freq = classify_word(w, m)

    if entry.get("module_override") in validate_mod.MODULE_PREFIX:
        mod = entry["module_override"]
    if entry.get("tier_override") in validate_mod.VALID_PACK_TIERS:
        tier = entry["tier_override"]
        freq = TIER_FREQ_LABEL[tier]

    item: dict[str, str] = {
        "w": w,
        "m": m,
        "k": kind,
        "t": tier,
        "f": freq,
    }
    if entry.get("src"):
        item["src"] = clean_str(str(entry["src"]))
    if entry.get("tip"):
        item["tip"] = clean_str(str(entry["tip"]))
    return mod, tier, item


def build_module_packs(
    module: str,
    tier_buckets: dict[str, list[dict[str, Any]]],
    chunk_size: int = 25,
    t4_chunk_size: int = 40,
    custom_packs: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Chunk a module's tiered items into schema-compliant PK-{MOD}-XX packs."""
    prefix = validate_mod.MODULE_PREFIX[module]
    packs: list[dict[str, Any]] = []
    seq = 0

    for tier in TIERS:
        arr = tier_buckets.get(tier, [])
        if not arr:
            continue
        size = t4_chunk_size if tier == "T4" else chunk_size
        size = max(1, size)
        t_label, t_desc = TIER_META[tier]
        total_parts = (len(arr) + size - 1) // size
        for p_idx in range(total_parts):
            chunk = arr[p_idx * size : (p_idx + 1) * size]
            seq += 1
            p_phrases = sum(1 for x in chunk if x.get("k") == "phrase")
            p_words = len(chunk) - p_phrases
            comp_tag = (
                f"{p_phrases}词组+{p_words}单词"
                if p_phrases and p_words
                else (f"{p_phrases}词组" if p_phrases else f"{p_words}单词")
            )
            packs.append(
                {
                    "id": f"PK-{prefix}-{seq:02d}",
                    "module": module,
                    "tier": tier,
                    "tierLabel": t_label,
                    "part": f"Part {p_idx + 1}",
                    "title": f"{t_label} · Part {p_idx + 1}（{comp_tag}）",
                    "subtitle": f"{t_desc} · {MOD_SKILL[module]}",
                    "items": chunk,
                }
            )

    if custom_packs:
        packs.extend(custom_packs)
    return packs


def _write_json_file(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    with path.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


def import_entries_to_profile(
    raw_entries: list[dict[str, Any]],
    profile: str,
    mode: str = "merge",
    chunk_size: int = 25,
    t4_chunk_size: int = 40,
    data_dir: Path | None = None,
    init_if_missing: bool = False,
    dry_run: bool = False,
    today_str: str | None = None,
) -> tuple[bool, list[str], dict[str, Any]]:
    """Classify, merge/replace into profile packs, validate via validate.py, and persist."""
    if not raw_entries:
        return False, ["No valid vocabulary or phrase entries found in input file(s)."], {}

    if init_if_missing and not dry_run:
        try:
            build_mod.ensure_profile_initialized(profile, data_dir=data_dir)
        except OSError as exc:
            return False, [f"Failed to initialize profile '{profile}': {exc}"], {}

    meta_raw, module_files, load_errors = validate_mod.load_profile_from_disk(
        profile, data_dir=data_dir
    )
    if load_errors or meta_raw is None:
        return False, load_errors or [f"Failed to load profile '{profile}'."], {}

    updated_meta = copy.deepcopy(meta_raw)
    updated_modules: dict[str, dict[str, Any]] = copy.deepcopy(module_files)

    # Preserve notes, knowledge, and any PK-*-CUSTOM packs untouched.
    custom_packs_by_mod: dict[str, list[dict[str, Any]]] = defaultdict(list)
    existing_buckets: dict[str, dict[str, list[dict[str, Any]]]] = {
        mod: defaultdict(list) for mod in validate_mod.MODULES
    }
    seen_per_mod: dict[str, set[str]] = defaultdict(set)

    for mod in validate_mod.MODULES:
        mdata = updated_modules.get(mod, {})
        for pack in mdata.get("packs", []) or []:
            if not isinstance(pack, dict):
                continue
            pid = str(pack.get("id", ""))
            if pid.endswith("-CUSTOM"):
                custom_packs_by_mod[mod].append(pack)
                for item in pack.get("items", []) or []:
                    if isinstance(item, dict) and isinstance(item.get("w"), str):
                        seen_per_mod[mod].add(norm_key(item["w"]))
            elif mode == "merge":
                pack_tier = pack.get("tier")
                for item in pack.get("items", []) or []:
                    if not isinstance(item, dict) or not isinstance(item.get("w"), str):
                        continue
                    key = norm_key(item["w"])
                    if key in seen_per_mod[mod]:
                        continue
                    seen_per_mod[mod].add(key)
                    it_tier = item.get("t") if item.get("t") in validate_mod.VALID_PACK_TIERS else pack_tier
                    if it_tier not in validate_mod.VALID_PACK_TIERS:
                        it_tier = "T2"
                    existing_buckets[mod][it_tier].append(item)

    # Sort incoming entries so phrases come before single words (keeps high-value phrases in Part 1)
    ordered_incoming = sorted(
        raw_entries,
        key=lambda e: 0 if e.get("kind") == "phrase" else 1,
    )

    added_by_mod_tier: dict[str, dict[str, int]] = {
        mod: {t: 0 for t in TIERS} for mod in validate_mod.MODULES
    }
    skipped_dups = 0
    touched_modules: set[str] = set()

    if mode == "replace":
        touched_modules.update(validate_mod.MODULES)

    for entry in ordered_incoming:
        mod, tier, item = classify_entry(entry)
        key = norm_key(item["w"])
        if key in seen_per_mod[mod]:
            skipped_dups += 1
            continue
        seen_per_mod[mod].add(key)
        existing_buckets[mod][tier].append(item)
        added_by_mod_tier[mod][tier] += 1
        touched_modules.add(mod)

    for mod in touched_modules:
        updated_modules[mod]["packs"] = build_module_packs(
            module=mod,
            tier_buckets=existing_buckets[mod],
            chunk_size=chunk_size,
            t4_chunk_size=t4_chunk_size,
            custom_packs=custom_packs_by_mod[mod],
        )

    today = today_str or date.today().isoformat()
    if touched_modules:
        updated_meta["lastUpdated"] = today

    val_errors, stats = validate_mod.validate_profile_data(
        updated_meta,
        updated_modules,
        expected_profile=profile,
        profile_label=profile,
    )
    if val_errors:
        return False, val_errors, {}

    if not dry_run and touched_modules:
        profile_dir = (data_dir or validate_mod.DATA_DIR) / profile
        for mod in sorted(touched_modules):
            _write_json_file(profile_dir / f"{mod}.json", updated_modules[mod])
        _write_json_file(profile_dir / "meta.json", updated_meta)

    added_total = sum(sum(tmap.values()) for tmap in added_by_mod_tier.values())
    per_mod_totals: dict[str, dict[str, int]] = {}
    for mod in validate_mod.MODULES:
        packs = updated_modules[mod].get("packs", []) or []
        tier_counts = {t: 0 for t in TIERS}
        for pk in packs:
            for it in pk.get("items", []):
                t = it.get("t", "T2")
                if t in tier_counts:
                    tier_counts[t] += 1
        per_mod_totals[mod] = {
            "packs": len(packs),
            "items": sum(tier_counts.values()),
            **tier_counts,
        }

    summary = {
        "profile": profile,
        "mode": mode,
        "dry_run": dry_run,
        "parsed_entries": len(raw_entries),
        "added_items": added_total,
        "skipped_duplicates": skipped_dups,
        "touched_modules": sorted(touched_modules),
        "added_by_mod_tier": added_by_mod_tier,
        "per_mod_totals": per_mod_totals,
        "stats": stats,
        "lastUpdated": updated_meta.get("lastUpdated"),
    }
    return True, [], summary


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Import PDF / CSV / TSV vocabulary & phrase lists into IELTS Folio tiered packs "
            "(T1-T4 across Listening, Reading, Writing, Speaking), validate, and optionally build."
        )
    )
    parser.add_argument(
        "--pdf",
        action="append",
        default=[],
        metavar="PATH",
        help="Path to a vocabulary/phrase PDF file (repeatable: --pdf a.pdf --pdf b.pdf).",
    )
    parser.add_argument(
        "--csv",
        action="append",
        default=[],
        metavar="PATH",
        help="Path to a two-column CSV file (`word,meaning`, optional header/columns; repeatable).",
    )
    parser.add_argument(
        "--tsv",
        action="append",
        default=[],
        metavar="PATH",
        help="Path to a two-column TSV file (`word<TAB>meaning`, optional header/columns; repeatable).",
    )
    parser.add_argument(
        "--profile",
        choices=validate_mod.PROFILES,
        default="personal",
        help="Target profile to update (default: personal).",
    )
    parser.add_argument(
        "--mode",
        choices=("merge", "replace"),
        default="merge",
        help=(
            "How to update existing generated packs: 'merge' appends deduplicated new items "
            "(default); 'replace' rebuilds generated packs from input files only. "
            "Existing notes, knowledge cards, and PK-*-CUSTOM packs are always preserved."
        ),
    )
    parser.add_argument(
        "--chunk-size",
        type=int,
        default=25,
        help="Items per Part for T1-T3 packs (default: 25).",
    )
    parser.add_argument(
        "--t4-chunk-size",
        type=int,
        default=40,
        help="Items per Part for T4 Reading skim packs (default: 40).",
    )
    parser.add_argument(
        "--source-label",
        default=None,
        help="Optional custom 'src' label prefix for imported items.",
    )
    parser.add_argument(
        "--init",
        action="store_true",
        help="Safely create missing data/<profile>/ JSON files before importing.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Parse, classify, and validate in-memory without writing files to disk.",
    )
    parser.add_argument(
        "--build",
        action="store_true",
        help="Rebuild standalone offline HTML after updating and validating.",
    )
    parser.add_argument(
        "--out",
        default=None,
        help="Optional custom output HTML path when --build is enabled.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    validate_mod.configure_utf8_stdio()
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if not args.pdf and not args.csv and not args.tsv:
        parser.error("Provide at least one input source via --pdf, --csv, or --tsv.")

    if args.chunk_size < 1 or args.t4_chunk_size < 1:
        parser.error("--chunk-size and --t4-chunk-size must be >= 1.")

    all_entries: list[dict[str, Any]] = []
    try:
        for pdf_str in args.pdf:
            pdf_path = Path(pdf_str)
            parsed = parse_bbdc_pdf(pdf_path, source_label=args.source_label)
            print(f"[READ] PDF {pdf_path.name}: {len(parsed)} entries")
            all_entries.extend(parsed)
        for csv_str in args.csv:
            csv_path = Path(csv_str)
            parsed = parse_delimited_file(csv_path, delimiter=",", source_label=args.source_label)
            print(f"[READ] CSV {csv_path.name}: {len(parsed)} entries")
            all_entries.extend(parsed)
        for tsv_str in args.tsv:
            tsv_path = Path(tsv_str)
            parsed = parse_delimited_file(tsv_path, delimiter="\t", source_label=args.source_label)
            print(f"[READ] TSV {tsv_path.name}: {len(parsed)} entries")
            all_entries.extend(parsed)
    except (OSError, ValueError, zlib.error) as exc:
        print(f"[FAIL] failed to parse input file: {exc}", file=sys.stderr)
        return 1

    ok, errors, summary = import_entries_to_profile(
        all_entries,
        profile=args.profile,
        mode=args.mode,
        chunk_size=args.chunk_size,
        t4_chunk_size=args.t4_chunk_size,
        init_if_missing=args.init,
        dry_run=args.dry_run,
    )
    if not ok:
        print(f"[FAIL] could not import vocabulary into profile '{args.profile}':", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    tag = "[DRY-RUN]" if args.dry_run else "[OK]"
    stats = summary["stats"]
    print(
        f"{tag} profile '{args.profile}' ({args.mode}): "
        f"+{summary['added_items']} item(s) added "
        f"({summary['skipped_duplicates']} duplicate(s) skipped) -> "
        f"{stats['notes']} notes, {stats['knowledge']} knowledge cards, "
        f"{stats['packs']} packs ({stats['pack_items']} items) valid."
    )
    for mod in ("listening", "reading", "writing", "speaking"):
        mt = summary["per_mod_totals"][mod]
        print(
            f"  - {mod:10s}: {mt['packs']:3d} packs, {mt['items']:4d} items "
            f"(T1={mt['T1']}, T2={mt['T2']}, T3={mt['T3']}, T4={mt['T4']})"
        )

    if args.build:
        if args.dry_run:
            print("[SKIP] --build skipped because --dry-run is active.")
            return 0
        build_ok, target_path, build_errors = build_mod.build_profile(
            args.profile, out_path=args.out
        )
        if not build_ok or target_path is None:
            print(f"[FAIL] build failed after importing vocabulary:", file=sys.stderr)
            for err in build_errors:
                print(f"  - {err}", file=sys.stderr)
            return 1
        size_kb = target_path.stat().st_size / 1024
        print(
            f"[OK] built standalone offline HTML for '{args.profile}' -> {target_path} "
            f"({size_kb:.1f} KB, 0 external URLs)"
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
