# IELTS Folio V16 · Canonical Modular Paper Pack Format

IELTS Folio loads full-length IELTS Academic exam papers lazily from local sibling script files (`papers/index.js` + `papers/<bookId>.js`) so that:
- Opening `ielts-notes.html` directly over `file://` works **zero-CORS, zero-server, and instant-startup**.
- Copyrighted official exam papers and MP3 audio stay **100% local inside gitignored `dist/personal/papers/`** and are never committed to the public repository.
- Any open-source user can place their own legally owned paper packs and MP3 audio into the same relative directory structure.

## Directory Layout (Gitignored under `dist/personal/`)

```text
dist/personal/
├── ielts-notes.html
└── papers/
    ├── index.js                 # Registers window.__IELTS_PAPER_INDEX__
    ├── cam17.js                 # Registers window.__IELTS_PAPERS__["cam17"]
    ├── cam18.js                 # Registers window.__IELTS_PAPERS__["cam18"]
    ├── cam19.js                 # Registers window.__IELTS_PAPERS__["cam19"]
    ├── cam20.js                 # Registers window.__IELTS_PAPERS__["cam20"]
    ├── cam21.js                 # Registers window.__IELTS_PAPERS__["cam21"]
    ├── assets/                  # Optional SVG/PNG maps & Task 1 charts
    └── audio/
        ├── cam17/t1_p1.mp3 .. t4_p4.mp3
        ├── cam18/t1_p1.mp3 .. t4_p4.mp3
        ├── cam19/t1_p1.mp3 .. t4_p4.mp3
        ├── cam20/t1_p1.mp3 .. t4_p4.mp3
        └── cam21/t1_p1.mp3 .. t4_p4.mp3
```

## 1. Registry File (`papers/index.js`)

```js
window.__IELTS_PAPER_INDEX__ = [
  {
    bookId: "cam20",
    bookLabel: "剑桥雅思真题 20 (Academic)",
    year: 2025,
    scriptFile: "papers/cam20.js",
    tests: [
      {
        id: "C20-T1",
        testNum: 1,
        label: "Cambridge 20 · Test 1",
        topics: { L: "Restaurant & Local History", R: "Kākāpō / Urban Trees / ...", W: "Bar Chart + Education", S: "Work & Skills" }
      }
    ]
  }
];
```

## 2. Book Pack File (`papers/<bookId>.js`)

```js
window.__IELTS_PAPERS__ = window.__IELTS_PAPERS__ || {};
window.__IELTS_PAPERS__["cam20"] = {
  bookId: "cam20",
  bookLabel: "剑桥雅思真题 20 (Academic)",
  year: 2025,
  tests: [
    {
      id: "C20-T1",
      bookId: "cam20",
      year: 2025,
      testNum: 1,
      title: "Cambridge IELTS 20 · Test 1",
      listening: {
        totalTimeSec: 1800,
        reviewTimeSec: 120,
        parts: [
          {
            partNum: 1,
            title: "Part 1 · Questions 1–10",
            audioRel: "papers/audio/cam20/t1_p1.mp3",
            transcript: "",
            groups: [
              {
                range: [1, 10],
                type: "gap", // "gap" | "mcq" | "multi" | "match" | "tfng" | "ynng"
                instruction: "Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.",
                wordLimit: "ONE WORD AND/OR A NUMBER",
                maxWords: 2,
                image: "",       // optional relative path e.g. "papers/assets/c20_t1_l2.svg"
                chartSvg: "",    // optional clean inline <svg>...</svg>
                optionsBox: [],  // for "match" / "multi": [{ key: "A", text: "..." }]
                body: "### Heading\n- Line with blank {{1}} and {{2}}\n| Col A | Col B |\n|---|---|\n| Row | {{3}} |",
                items: []        // for "mcq" / "multi" / "match" / "tfng" / "ynng"
              }
            ]
          }
        ],
        answers: {
          "1": ["answer1", "alt1"]
          // MUST cover "1" through "40"
        }
      },
      reading: {
        totalTimeSec: 3600,
        passages: [
          {
            passageNum: 1,
            title: "Passage 1 Title",
            subtitle: "",
            paragraphs: [
              { label: "A", text: "Paragraph text..." }
            ],
            groups: [
              {
                range: [1, 6],
                type: "tfng",
                instruction: "Do the following statements agree with the information given in Reading Passage 1?",
                items: [
                  { q: 1, prompt: "Statement text..." }
                ]
              },
              {
                range: [7, 13],
                type: "gap",
                instruction: "Complete the notes below. Choose ONE WORD ONLY from the passage for each answer.",
                wordLimit: "ONE WORD ONLY",
                maxWords: 1,
                body: "- Note item {{7}} ..."
              }
            ]
          }
        ],
        answers: {
          "1": ["TRUE"]
          // MUST cover "1" through "40"
        }
      },
      writing: {
        totalTimeSec: 3600,
        task1: {
          title: "Writing Task 1",
          minWords: 150,
          recommendedMin: 20,
          prompt: "The chart below shows...",
          chartImg: "",
          chartSvg: "",
          chartDataSummary: "Structured textual data summary for AI grading & accessibility.",
          topicTags: ["chart", "trend"],
          band7Hints: ["Overview: ...", "Key figures: ..."]
        },
        task2: {
          title: "Writing Task 2",
          minWords: 250,
          recommendedMin: 40,
          prompt: "Some people believe...",
          topicTags: ["education", "technology"],
          band7Hints: ["Thesis: ...", "Body 1: ...", "Body 2: ..."]
        }
      },
      speaking: {
        part1: { topic: "Topic Name", questions: ["Q1?", "Q2?", "Q3?", "Q4?"] },
        part2: { cueCardTitle: "Describe ...", cuePoints: ["Point 1", "Point 2", "Point 3", "And explain ..."] },
        part3: { topic: "Discussion Theme", questions: ["Q1?", "Q2?", "Q3?", "Q4?"] }
      }
    }
  ]
};
```

## Question Group Types (`groups[].type`)

1. **`gap`**: Renders `body` (supports `### Headings`, `- bullet lists`, Markdown tables `| a | b |`, and inline `{{N}}` blanks). Each `{{N}}` renders an official CD-IELTS numbered input box for question `N`.
2. **`mcq`**: Renders `items: [{ q: 11, prompt: "...", options: [{ key: "A", text: "..." }, ...] }]` as radio buttons.
3. **`multi`**: Multi-select question spanning `pick` questions (e.g. `range: [21, 22]`, `pick: 2`, `prompt: "Which TWO..."`, `options: [{ key: "A", text: "..." }, ...]`). Auto-grader accepts the chosen letters in ANY order across `answers["21"]` & `answers["22"]`!
4. **`match`**: Renders `optionsBox: [{ key: "A", text: "..." }]` (plus optional `image`/`chartSvg` for maps/diagrams) and `items: [{ q: 15, prompt: "..." }]` with official letter-select dropdown/buttons.
5. **`tfng`**: Renders `items: [{ q: 1, prompt: "..." }]` with `TRUE / FALSE / NOT GIVEN` radio buttons.
6. **`ynng`**: Renders `items: [{ q: 27, prompt: "..." }]` with `YES / NO / NOT GIVEN` radio buttons.

## Answer Normalization Rules (Auto-Grader)

- Case-insensitive, leading/trailing/multiple spaces collapsed.
- Optional parenthetical text in official keys like `"(the) library"` automatically expands to accept both `"library"` and `"the library"`.
- Slash alternatives like `"15/fifteen"` accept either branch.
- British/American spelling equivalence (`colour`/`color`, `centre`/`center`, `organisation`/`organization`) accepted via `wfGetSpellingVariants`.
- For `multi` groups spanning e.g. Q21–Q22 with official answers `["B", "E"]`, answering `E` and `B` in either order awards 2/2 marks (official IELTS rule!).
