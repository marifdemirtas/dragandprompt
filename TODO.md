# TODO — UI/UX and code improvements

Remaining items from the July 2026 UX review. The question editors, All Plans
tab, tooltips, and Changeable Areas rows are done. Also done since:

- [x] **Groups vs. tags folded into renames.** Tags are gone; groups have one
  name, renamed via a dialog (tab pencil or "Rename Group"). Legacy `group-tags`
  localStorage is migrated into real group names on first load (collisions
  skipped), and renames propagate to `groupAssociations`, the legacy `group`
  field, and cached-example keys.
- [x] **Drag-and-drop discoverability.** Empty groups show a "drag plan cards
  here" hint, populated groups a reorder caption, and each plan card has a
  copy/move menu (`ContentCopyIcon`) with "Move to" / "Copy to" sections.
- [x] **Question duplicate + drag-to-reorder** on saved-question cards in both
  PlanQuestions and TestPageModal (native HTML5 drag — react-dnd stays scoped
  to Parsons blocks). Existing `question_id`s stay stable across reorders;
  duplicates get the next free id (plan) or no id (test pages).
- [x] **`window.prompt` fully gone.** `NameDialog` (generalized from the old
  AddTestDialog) now backs Add Test, Add Group, and Rename Group, with
  duplicate-name validation.

## Backlog

- [ ] **Undoable deletes instead of silent ones.** Plan, group, and question
  deletion act immediately with no way back except the global undo. Since
  `showSnackbar` and the undo stack both exist, show "Plan deleted — UNDO"
  with an action button. "Clear Data" wipes localStorage and deserves a real
  confirmation dialog.
- [ ] **Responsive header toolbar.** The header uses a rigid
  `gridTemplateColumns: 'repeat(5, auto)'`; buttons overflow on narrow
  windows. Let them wrap, or collapse Data/Edit into one menu on small
  screens.
- [ ] **Surface LLM parse warnings.** `parseQuestionResponse` collects
  warnings (missing fields, invalid areas) but they only go to the console.
  Show them in the snackbar or under the suggest button so authors know a
  suggestion came back incomplete.

## Later / polish

- [ ] **Dark mode toggle.** Nearly free now that `ThemeProvider` exists in
  `src/index.js` — add a palette-mode toggle and persist the choice.
- [ ] **Unify the preamble "Suggest" flow.** `TestPageModal`'s preamble
  suggestion still uses a bespoke fetch; route it through
  `src/components/questionEditor/useLlmSuggest.js` (or a shared LLM client) so
  key handling and errors stay consistent.
- [ ] **Consolidate remaining duplicated LLM helpers.**
  `src/utils/rstConverter.js` still has its own `extractJsonFromResponse`
  copy; import from `src/utils/questionSchema.js` instead (SPECS §7.6).
- [ ] **`question_id` for test-page questions.** Plan questions get stable ids
  (`MCQ_1`, …); test-page questions are index-based. Assign ids the same way
  for stable exports when questions are reordered/deleted.

## Tech debt (not user-visible, but slows everything above)

- [ ] **Split up `App.js` (~1100 lines).** All state lives in ~25 `useState`
  hooks with deep prop drilling. Extract a plans context/reducer (plans,
  groups, undo history) and a smaller UI-state hook; modals stay where they
  are.
- [ ] **Stale test suites.** 13 component tests fail because they were written
  against an older UI (pre-existing before the 2026 UX work). Rewrite the
  valuable ones against the current components (question editor flows are now
  easy to test via `QuestionEditor`) and delete the rest. The utils suites
  (`plConverter`, `rstConverter`, `questionSchema`) are green and maintained.
