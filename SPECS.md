# SPECS — Drag & Prompt (Purpose-First Tutorial Generator)

> Reference spec for the app in this repo. Use it as shared context when requesting changes.
> Scope: describes the system as it exists today, the data schema, and known quirks.

---

## 1. Overview

**What it is.** A single-page web app for instructors to author *contextual computing
tutorials*. Instructors build reusable **programming plans** (annotated code templates with
fill-in-the-blank "changeable areas"), organize them into **groups**, attach **questions**,
optionally use an **LLM** to generate contextual examples, and export the tutorial as a
downloadable zip — either a **Runestone-compatible reStructuredText (RST) document tree** (§5)
or a **PrairieLearn `questions/` + `assessments/` course tree** (§5a).

- Repo / product name: **Drag & Prompt** (README). In-UI title: **"Purpose-First Tutorial
  Generator"** (v0.9). `package.json` name: `programming-plan-editor`.
- The "boxes the user fills" become RST/Runestone directives; the fill-templates step lives in
  `src/utils/rstConverter.js`.

**Tech stack (one-liner).** Create React App (React 18, plain JavaScript/JSX) · MUI v6 +
Emotion (`sx` styling) · `react-dnd` (HTML5 backend) for drag-and-drop · `@monaco-editor/react`
for code editing · `jszip` for the export bundle · LLM calls to an Azure-OpenAI-style endpoint.
Client-only — **no backend**.

**Run / build / test.**

```bash
npm start   # dev server (react-scripts start)
npm run build
npm test
```

No TypeScript, no custom webpack/CRACO, no `.env`. ESLint + browserslist are inline in
`package.json`.

---

## 2. Architecture

Entry: [src/index.js](src/index.js) renders `<App />` in `React.StrictMode`. There is **no
router** in practice (`react-router-dom` is a dependency but unused). [src/App.js](src/App.js)
is the single controller: it holds all state, autosaves to `localStorage`, derives groups,
manages the undo history, handles import/export, and renders every tab and modal.

Component map (file → responsibility):

| File | Responsibility |
|------|----------------|
| [src/App.js](src/App.js) | Root controller & single source of truth. Header menus (Data/Edit), group tabs, drag-to-group logic, undo, import/export, renders all modals. |
| [src/components/UploadFile.js](src/components/UploadFile.js) | Hidden `<input type=file accept=.json>`; reads + `JSON.parse`s a saved `plans.json` and passes it up via `onFileUpload`. |
| [src/components/PlanCards.js](src/components/PlanCards.js) | Plan cards for the active group, laid out by `order`; internal `PlanCard` is draggable (HTML5 drag), with edit/delete/clone-to-group. Reshuffles `order` on drop. |
| [src/components/AllPlansPage.js](src/components/AllPlansPage.js) | Full-screen catalog of all plans; search, drag-to-group tabs, modal to edit a plan's multiple group associations. |
| [src/components/EditPlanModal.js](src/components/EditPlanModal.js) | Main editor for a regular plan. Edits `plan_name`/`goal`; Monaco editor with a custom tokenizer that highlights `@@key@@` placeholders; select text → create a "changeable area" (values list, annotation, color via `react-color`). Hosts `PlanMetadata` + `PlanQuestions`. |
| [src/components/PlanMetadata.js](src/components/PlanMetadata.js) | Editable key/value table for a plan's `plan_metadata`. |
| [src/components/PlanQuestions.js](src/components/PlanQuestions.js) | Question authoring UI (5 types). `react-dnd` `DraggableBlock` for Parsons ordering. "Ask for Suggestion" calls the LLM to auto-fill a question. |
| [src/components/TestPageModal.js](src/components/TestPageModal.js) | Editor for **test/exercise pages** (`isTest: true`). Adds `preamble` + `reference` fields and the **Active Code** and **Open-Ended Code** question types (Monaco editors + test cases; open-ended test cases optional). LLM "Suggest Preamble/Question". |
| [src/components/LLMKeyModal.js](src/components/LLMKeyModal.js) | Dialog to enter the LLM key as `API_KEY|ENDPOINT_URI` (password field). |
| [src/components/GenerateExamplesModal.js](src/components/GenerateExamplesModal.js) | Lists groups; per group add optional context and generate an integrated contextual example. Shows "Cached" chips + preview. |
| [src/components/RSTPreviewDialog.js](src/components/RSTPreviewDialog.js) | Read-only tabbed viewer of generated `rstContent` per group (monospace). |
| [src/utils/rstConverter.js](src/utils/rstConverter.js) | **Core engine** (not a component): RST generation, JSZip packaging + download, and LLM calls. |
| [src/utils/plConverter.js](src/utils/plConverter.js) | **PrairieLearn exporter**: builds a PL `questions/` + `assessments/` tree (one folder per page/question), zips and downloads it. See §5a. |
| [src/data/plans-sql.json](src/data/plans-sql.json) | Seed dataset (10 SQL plans across groups "1" and "3"). |

---

## 3. State & Persistence

- **No Redux, no Context.** All state is `useState` in [src/App.js](src/App.js). Children
  receive data + callbacks via props (`onUpdatePlan`, `onEditPlan`, `onDeletePlan`, `onSave`,
  etc.). Key state: `plans`, `selectedPlan`, `selectedTest`, `groups`, `activeGroup`, `history`
  (undo stack, capped ~10), `llmKey`, `cachedExamples`, `groupTags`, plus UI toggles.
- **localStorage keys** (autosaved via `useEffect`):
  - `programming-plans-autosave` — the plans array; seeded from
    [src/data/plans-sql.json](src/data/plans-sql.json) on first load.
  - `llm-api-key` — the `API_KEY|ENDPOINT_URI` string.
  - `cached-examples` — LLM contextual examples per group.
  - `group-tags` — per-group tags/labels.
- **Undo** snapshots `plans` into `history` before mutations.
- Some modals read `llm-api-key` **directly from localStorage** rather than via props.

---

## 4. Data Schema Reference

### Plan object

```jsonc
{
  "id": 0,
  "plan_name": "Remove Records",        // title (EditPlanModal header)
  "goal": "Remove records where ...",   // short goal
  "group": "3",                          // legacy single group
  "order": 1,                            // position within group (legacy)
  "groupAssociations": [                 // newer many-to-many; a plan can live in many groups
    { "group": "3", "order": 1 }
  ],
  "isTest": false,                       // true → test/exercise page (see below)

  "code_template": {
    "lines": [                           // code, one string per line; @@key@@ = placeholder
      "DELETE FROM @@table@@",
      "WHERE @@condition@@;"
    ],
    "changeable_areas": {                // placeholder key → allowed values
      "table": ["products", "users"],
      "condition": ["grade < 60"]
    },
    "changeable_areas_annotations": {    // placeholder key → human description
      "table": "Name of the table to delete from"
    },
    "changeable_areas_colors": {         // placeholder key → highlight hex color
      "table": "#ffe4a8"
    }
  },

  "plan_metadata": {                     // free-form; these 3 keys drive RST export
    "description": "...",                // shown on the plan page
    "usage": "...",                      // → "When to use this plan?"
    "instruction": "..."                 // → "What parts can be customized?"
  },

  "questions": [ /* see below */ ]
}
```

### Test/exercise page (`isTest: true`)

Adds top-level `preamble` (intro text) and `reference` (reference code); does **not** require
`code_template` / `plan_metadata`. Supports the extra **Active Code** and **Open-Ended Code**
question types. Created via the "Add Test" button in [src/App.js](src/App.js); independent of
plan groups in the PL export (own zone per test page, see §5a).

### Question types

Type-tagged objects; `question_id` is auto-assigned (e.g. `MCQ_1`, `Parsons Problem_1`).

| Type | Shape |
|------|-------|
| **MCQ** | `{ stem, correct, distractors: string[], feedback: string[] }` |
| **True/False** | `{ stem, label: "True" \| "False", feedback }` |
| **Fill in the Blank** | `{ stem, area, correct }` — `area` is a changeable-area key |
| **Parsons Problem** | `{ stem, blocks: [{ text, isDistractor }], correctOrder: number[] }` |
| **Clickable Areas** | `{ stem, areas: string[] }` — `areas` are changeable-area keys |
| **Active Code** *(test pages only)* | `{ stem, initialCode, solutionCode, testCases }` |
| **Open-Ended Code** *(test pages only)* | `{ stem, initialCode, testCases }` — `testCases` optional; empty = fully open-ended, manually reviewed |

Type registry is defined inline as `questionTypeIcons` in
[src/components/PlanQuestions.js](src/components/PlanQuestions.js) (5 types) and
[src/components/TestPageModal.js](src/components/TestPageModal.js) (adds Active Code).

### Cached contextual example (per group, in `cachedExamples`)

```jsonc
{
  "context": {
    "changeable_areas_mapping": { /* placeholder → concrete value */ },
    "contextual_goals": "...",
    "pre_explanation": "..."
  },
  "rstContent": "..."
}
```

---

## 5. Export Pipelines

Three client-side download paths (no server): JSON, Runestone RST, and PrairieLearn (§5a).

- **JSON export** — `handleExport()` in [src/App.js](src/App.js) serializes `plans` and
  downloads `plans.json` (round-trippable; re-imported via
  [src/components/UploadFile.js](src/components/UploadFile.js)).
- **RST export** — `handleExportRST()` calls `exportRST(plans, llmKey, cachedExamples)` in
  [src/utils/rstConverter.js](src/utils/rstConverter.js), which runs `generateRST`, bundles
  every generated `.rst` file plus a raw `plans.json` into a zip via **JSZip**, and downloads
  **`runestone_files.zip`**.

`generateRST(plans, llmKey, cachedExamples)` returns a `{ filename → rstString }` map:

- **`index.rst`** — title, Goal section, a `.. admonition:: Learning Approach`, and toctrees:
  Integrated Examples (`integrated_<group>.rst`), List of Plans (each plan page), and Exercises
  (test pages, if any).
- **`integrated_<group>.rst`** (one per group) — group title, LLM `pre_explanation`, one combined
  `.. activecode::` block (all plans' code with `@@placeholder@@` substituted from
  `context.changeable_areas_mapping`), member toctree, and one `.. plandisplay::` per plan.
- **`<plan_name>.rst`** (one per plan) — `.. shortname::`, `.. description::`, a
  `.. qnum::` auto-numbering setup, a `.. plandisplay::` code widget, metadata sections
  ("When to use this plan?", "What parts can be customized?", "Exercises"), then the questions.
- **`<test_name>.rst`** (one per `isTest` plan) — title, optional `preamble`, then questions.

### Question → RST directive mapping

| Question type | Directive |
|---------------|-----------|
| MCQ | `.. mchoice::` (`:random:`, `:answer_x:`, `:feedback_x:`, `:correct:`) |
| True/False | `.. mchoice::` (fixed True/False answers) |
| Fill in the Blank | `.. fillintheblank::` (with `:code_template:`, `:correct:`, `:feedback:`, `:placeholder:`) |
| Parsons Problem | `.. parsonsprob::` (blocks split by `=====`; distractors suffixed `#distractor`) |
| Clickable Areas | `.. clickablearea::` (`:click-correct:` / `:click-incorrect:` wrappers) |
| Active Code | `.. activecode::` (`:autograde: unittest` + `TestCaseGui` class when test cases present; optional `.. solution::`) |

Other Runestone directives used: `.. plandisplay::`, `.. qnum::`, `.. toctree::`,
`.. shortname::`, `.. description::`, `.. admonition::`, `.. note::`, `.. raw:: html`.

---

## 5a. PrairieLearn Export Pipeline

`handleExportPL()` in [src/App.js](src/App.js) calls `exportPL(plans, llmKey, cachedExamples)`
in [src/utils/plConverter.js](src/utils/plConverter.js), which zips and downloads
**`prairielearn_questions.zip`** containing:

```
questions/pfp/assessment1/<qid>/     # one folder per page or question
  info.json                          # uuid, title, topic (= group), tags, type v3
  question.html                      # pl-* elements
  server.py / tests/…                # when needed (answers, autograders, starter code)
assessments/pfp/assessment1/infoAssessment.json
plans.json                           # round-trippable project file
```

**Page/question ordering** (both in the manifest and in the assessment zones — one zone per
group): each group's *Integrated Example* page first, then each plan's page immediately
followed by that plan's questions; plans within a group sort by `order`. **Test pages**
(`isTest: true`) are independent of the plan groups: they come after all group zones, each as
**its own zone** titled by the test name (page + its questions), under the `Exercises` topic.
An instructor-facing
**Instructor Guide** page (`instructor_guide` qid, repurposed from the old outline page) ships
in `questions/` but is excluded from the assessment zones; it explains how to copy the
`questions/pfp/` folder and the generated `zones` array into an existing course/assessment.

**Page formatting**: pages embed a shared `<style>` block. Plan code templates render as a
styled card (`pfp-code-template`) with each `@@area@@` highlighted in its
`changeable_areas_colors` color plus a legend from `changeable_areas_annotations`. Content
instructors must edit is wrapped in orange `pfp-instructor-todo` callouts. Integrated Example
pages show a template card per plan, then a single **Complete Example**: all plans' code
combined into one runnable `pl-file-editor` window (`integrated_example.py`), externally graded
by `prairielearn/grader-python` with a generated `tests/test.py` that runs the file and reports
its output. Placeholders resolve via the group's LLM `changeable_areas_mapping` when cached,
otherwise via a group-level fallback (first value per area *name*, shared across plans) plus an
Instructor TODO box.

### Question → PL element mapping

| Question type | PL element |
|---------------|------------|
| MCQ | `pl-multiple-choice` (per-answer `feedback`) |
| True/False | `pl-multiple-choice` (question `feedback` shown on the wrong option) |
| Fill in the Blank | `pl-code` (blanked template) + `pl-string-input` (`remove-spaces`, `remove-leading-trailing`; answer via `server.py`) |
| Parsons Problem | `pl-order-blocks` (`grading-method="ordered"`) |
| Clickable Areas | `pl-checkbox` (one option per changeable area) |
| Active Code | `pl-file-editor` + external grading (`prairielearn/grader-python`); `testCases` lines `call -> expected` become unit tests (`->`-less lines = runs-without-error checks; names typed function/variable by call shape) |
| Open-Ended Code | Same as Active Code; with no `testCases` the grader runs the code and shows its output, and the assessment entry gets `manualPoints: 1` for instructor review |

Unit tests: [src/utils/plConverter.test.js](src/utils/plConverter.test.js) (`generatePL` +
`buildAssessments` are exported for testing).

---

## 6. LLM Integration

Implemented in [src/utils/rstConverter.js](src/utils/rstConverter.js)
(`generateContextualExample`, `generateContextualExamples`, `generateGroupRST`) and in
[src/components/PlanQuestions.js](src/components/PlanQuestions.js) (question suggestions).

- **Key format:** `API_KEY|ENDPOINT_URI` (split on `|`); the API key is sent in the `api-key`
  request header.
- **Request body:** `{ model: "qwen3.5", stream: false, think: false, messages: [...],
  temperature: 0.7 }`.
- **Response:** read from `data.message.content`; `extractJsonFromResponse` pulls the fenced
  ```` ```json ```` block.
- **Note:** the UI help text ([LLMKeyModal.js](src/components/LLMKeyModal.js)) describes Azure
  OpenAI, but the actual request/response shape is Ollama/qwen-style.

---

## 7. Known Quirks / Issues

Flagged for awareness (not fixed):

1. **Default LLM endpoint hardcoded** in [src/App.js](src/App.js) (~lines 60–66): first run
   seeds `llm-api-key` with `.|http://localhost:11434/api/chat` (placeholder key + local Ollama
   endpoint). No secret is committed — an earlier hardcoded Azure key has already been removed.
2. **Dead dependencies** — declared in `package.json` but never imported in `src/`:
   `react-router-dom`, `react-beautiful-dnd`, and all
   `codemirror`/`@uiw/react-codemirror`/`@codemirror/*` (Monaco is the editor actually used).
3. **Language inconsistency** — seed data is SQL, but the editor/exporter default to Python in
   several places; the combined `activecode` `:language:` differs between the cached-context
   branch (`sql`) and the fallback branch (`python`).
4. **Test pages emitted twice** — in `generateRST`, `isTest` plans are written by both the
   generic `plans.forEach` loop and the `plans.filter(p => p.isTest)` loop; the second overwrites
   the first in the file map.
5. **Inconsistent LLM call** — `PlanQuestions.handleLLMSuggestion` posts **without** the
   `api-key` header (unlike the other LLM calls) while still expecting the
   `data.message.content` shape.
6. **Duplicated helper** — `extractJsonFromResponse` is defined in both
   [src/utils/rstConverter.js](src/utils/rstConverter.js) and
   [src/components/PlanQuestions.js](src/components/PlanQuestions.js).
7. **No `devDependencies`** — all packages, including the testing libraries, are listed under
   `dependencies` in `package.json`.
8. **Stale component tests** — the suites for `PlanCards`, `AddPlanModal`, `LLMKeyModal`,
   `RSTPreviewDialog`, `App`, and `rstConverter` predate later component/API changes (missing
   `availableGroups` prop, `generateActiveCode` no longer exported, drifted selectors) and fail;
   [src/utils/plConverter.test.js](src/utils/plConverter.test.js) is the maintained suite.
9. **PrairieLearn UUIDs regenerate per export** — re-exporting produces new `uuid`s for the
   same QIDs, so re-syncing an already-imported package makes PL treat them as new questions.
   Mitigated by the copy-zones-once workflow described on the generated Instructor Guide page.

---

## 8. Project Layout

```
src/
  index.js              # entry
  App.js                # root controller + all state
  App.css, index.css    # global CSS (only index.css is imported)
  components/           # all UI (see table in §2), each with a *.test.js
  utils/rstConverter.js # RST generation + JSZip + LLM
  utils/plConverter.js  # PrairieLearn export (see §5a)
  data/plans-sql.json   # seed dataset
public/                 # CRA static assets
build/                  # generated output (ignore in source work)
```
