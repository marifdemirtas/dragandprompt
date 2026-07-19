---
name: verify
description: Build, launch, and drive Drag & Prompt (CRA React app) for runtime verification.
---

# Verifying Drag & Prompt

## Build & serve
```bash
CI=false npx react-scripts build          # CI=true turns warnings into errors — don't
(cd build && python3 -m http.server 4173 &)
```
The app is client-only (localStorage persistence, no backend). It seeds itself
from `src/data/plans-sql.json` on first load, so a fresh browser profile always
has example plans to drive.

## Drive it
Playwright works well (install `playwright` + chromium in the scratchpad, not the repo).
Gotchas learned the hard way:
- The header "Edit" dropdown button also uses `EditIcon`, so
  `button:has(svg[data-testid="EditIcon"])` index 0 is the header menu; plan-card
  pencils start at index 1.
- "Add Test" uses `window.prompt` — register `page.once('dialog', d => d.accept(name))`
  before clicking. The new test lands in a "Tests" group tab; open it via its card pencil.
- Plan editor: click a card pencil → EditPlanModal → expand the "Plan Questions"
  accordion to reach the question editor. Monaco loads from a CDN; wait ~2s.
- MUI labels: required fields have `*` appended to the accessible name, and the
  validation Tooltip on the disabled submit button leaks into `getByLabel` matches —
  prefer `getByRole('textbox', { name: /^Label/ })`.
- Assert persistence via `localStorage.getItem('programming-plans-autosave')`
  in `page.evaluate` after clicking Save — questions live under `plans[i].questions`.

## Tests (CI, not verification)
`CI=true npx react-scripts test --watchAll=false src/utils/` — the utils suites are
maintained; several component suites are stale and fail pre-existing.
