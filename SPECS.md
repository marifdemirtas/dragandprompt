# SPECS — Drag & Prompt (Purpose-First Tutorial Generator)

> Reference spec for the app in this repo. Use it as shared context when requesting changes.
> Scope: describes the system as it exists today, the data schema, and known quirks.

---

## 1. Overview

**What it is.** A single-page web app for instructors to author *contextual computing
tutorials*. Instructors build reusable **programming plans** (annotated code templates with
fill-in-the-blank "changeable areas"), organize them into **groups**, attach **questions**,
optionally use an **LLM** to generate contextual examples, and **export a Runestone-compatible
reStructuredText (RST) document tree** as a downloadable zip.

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
| [src/components/TestPageModal.js](src/components/TestPageModal.js) | Editor for **test/exercise pages** (`isTest: true`). Adds `preamble` + `reference` fields and the **Active Code** question type (Monaco editors + test cases). LLM "Suggest Preamble/Question". |
| [src/components/LLMKeyModal.js](src/components/LLMKeyModal.js) | Dialog to enter the LLM key as `API_KEY|ENDPOINT_URI` (password field). |
| [src/components/GenerateExamplesModal.js](src/components/GenerateExamplesModal.js) | Lists groups; per group add optional context and generate an integrated contextual example. Shows "Cached" chips + preview. |
| [src/components/RSTPreviewDialog.js](src/components/RSTPreviewDialog.js) | Read-only tabbed viewer of generated `rstContent` per group (monospace). |
| [src/utils/rstConverter.js](src/utils/rstConverter.js) | **Core engine** (not a component): RST generation, JSZip packaging + download, and LLM calls. |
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
`code_template` / `plan_metadata`. Supports the extra **Active Code** question type.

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

## 5. RST Export Pipeline

Two client-side download paths (no server):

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

1. **Hardcoded default LLM/Azure key** in [src/App.js](src/App.js) (~lines 60–62).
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

---

## 8. Project Layout

```
src/
  index.js              # entry
  App.js                # root controller + all state
  App.css, index.css    # global CSS (only index.css is imported)
  components/           # all UI (see table in §2), each with a *.test.js
  utils/rstConverter.js # RST generation + JSZip + LLM
  data/plans-sql.json   # seed dataset
public/                 # CRA static assets
build/                  # generated output (ignore in source work)
```
