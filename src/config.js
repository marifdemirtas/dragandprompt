// Build-time configuration for the app.
//
// Flip a value here and rebuild, or set the matching REACT_APP_* environment
// variable before `npm start` / `npm run build` (the env var wins), e.g.
//
//   REACT_APP_DRAFT_MODE=true npm start
//
// These are read at module load, so they are constants for a given build.

const envFlag = (name, fallback) => {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  return raw !== 'false' && raw !== '0';
};

/**
 * Draft mode — for TAs and course staff sketching a package before the real
 * content exists. It changes three things:
 *
 *   1. Every exported question page carries an "Instructor TODO" review box
 *      that the instructor is expected to read and delete.
 *   2. The LLM "Ask for Suggestion" buttons are hidden, so drafts stay
 *      hand-written.
 *   3. An extra "Other" question type is available: a placeholder that
 *      reserves a slot in the outline and exports as an empty PL question the
 *      instructor fills in later.
 *
 * Placeholder questions authored in draft mode still export correctly when
 * draft mode is off — only the review boxes and the authoring affordances are
 * gated on this flag.
 */
export const DRAFT_MODE = envFlag('REACT_APP_DRAFT_MODE', true);
