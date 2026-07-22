import React from 'react';
import { createRoot } from 'react-dom/client';
import { Backdrop, CircularProgress, Typography } from '@mui/material';
import { DRAFT_MODE } from '../config';

/**
 * PrairieLearn (PL) exporter.
 *
 * Replaces the old Runestone RST export: instead of building a tree of `.rst`
 * files, this builds a PrairieLearn `questions/` directory tree (one question
 * folder per Question object) and downloads it as `prairielearn_questions.zip`.
 *
 * PL question layout produced per question:
 *   questions/<qid>/
 *     info.json          metadata (uuid, title, topic, tags, type v3, grading)
 *     question.html      pl-* elements
 *     server.py          only when needed (correct answers / user names)
 *     tests/test.py      Active Code autograder
 *     tests/initial_code.py / tests/ans.py   Active Code starter / solution
 *
 * The mapping mirrors the PL_Example template for Active Code (pl-file-editor
 * + external grading with prairielearn/grader-python).
 */

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const slug = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '_');

const uuid = () => {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
  } catch (e) {
    // fall through to manual generation
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const escapeHtml = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escapeAttr = (s) => escapeHtml(s).replace(/"/g, '&quot;');

// Which group a plan belongs to (used to look up cached LLM context).
const planGroup = (plan) => {
  if (plan.groupAssociations && plan.groupAssociations.length) {
    return plan.groupAssociations[0].group;
  }
  return plan.group || 'Programming Plans';
};

// Replace @@key@@ placeholders in a code line with concrete values, preferring
// an LLM-provided contextual mapping, then the first allowed value.
const resolvePlaceholders = (line, plan, mapping = {}, exceptKey = null) => {
  let out = line;
  const areas = (plan.code_template && plan.code_template.changeable_areas) || {};
  for (const [key, values] of Object.entries(areas)) {
    if (key === exceptKey) continue;
    const val = (mapping && mapping[key]) || (values && values[0]) || key;
    out = out.replace(new RegExp(`@@${key}@@`, 'g'), val);
  }
  return out;
};

const questionPanel = (stem) =>
  `<pl-question-panel>\n<markdown>\n${stem || ''}\n</markdown>\n</pl-question-panel>\n\n`;

const codeBlock = (lines) =>
  lines && lines.length
    ? `<pl-code language="python">\n${escapeHtml(lines.join('\n'))}\n</pl-code>\n\n`
    : '';

// ---------------------------------------------------------------------------
// Page formatting components: shared stylesheet, code-template cards and
// instructor TODO callouts used by the generated tutorial pages.
// ---------------------------------------------------------------------------

const PFP_PAGE_STYLE = `<style>
.pfp-code-template { border: 1px solid #d0d7de; border-radius: 8px; margin: 16px 0; overflow: hidden; background: #ffffff; }
.pfp-ct-header { display: flex; align-items: center; gap: 8px; padding: 8px 14px; background: #24292f; color: #ffffff; font-size: 0.9rem; font-weight: 600; }
.pfp-ct-subtitle { font-weight: 400; opacity: 0.8; }
.pfp-ct-body { margin: 0; padding: 14px 16px; background: #f6f8fa; font-family: SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace; font-size: 0.9rem; line-height: 1.9; overflow-x: auto; }
.pfp-ct-slot { border-radius: 4px; padding: 1px 6px; font-weight: 600; border: 1px solid rgba(0, 0, 0, 0.15); white-space: nowrap; }
.pfp-ct-legend { padding: 10px 16px 12px; border-top: 1px dashed #d0d7de; background: #ffffff; }
.pfp-ct-legend-title { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #57606a; margin-bottom: 6px; }
.pfp-ct-legend-item { margin: 5px 0; font-size: 0.9rem; }
.pfp-ct-values { color: #57606a; }
.pfp-instructor-todo { border: 1px solid #e8a13d; border-left: 6px solid #e8710a; border-radius: 6px; background: #fff4e0; padding: 12px 16px; margin: 16px 0; }
.pfp-instructor-todo-badge { display: inline-block; background: #e8710a; color: #ffffff; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; border-radius: 4px; padding: 2px 8px; margin-bottom: 6px; }
.pfp-instructor-todo ul { margin: 6px 0 0; padding-left: 20px; }
</style>
`;

const mdBlock = (text) => `<markdown>\n${text}\n</markdown>\n`;

const pagePanel = (innerHtml) =>
  `<pl-question-panel>\n${PFP_PAGE_STYLE}${innerHtml}</pl-question-panel>\n`;

const instructorTodoHtml = (bodyHtml) =>
  '<div class="pfp-instructor-todo">\n' +
  '<span class="pfp-instructor-todo-badge">Instructor TODO</span>\n' +
  `<div>${bodyHtml}</div>\n` +
  '</div>\n';

// What to look at before releasing each kind of drafted question. Used only
// by the draft-mode review boxes.
const DRAFT_REVIEW_HINTS = {
  MCQ: 'confirm exactly one option is correct and that every distractor has feedback worth reading',
  'True/False': 'confirm the statement is unambiguous and the feedback explains why',
  'Fill in the Blank': 'check that the blanked area is the interesting one and that the accepted answer matches what students will type',
  'Parsons Problem': 'check the block order compiles as written and that the distractors are plausible',
  'Clickable Areas': 'check the selected areas are the ones students should find',
  'Active Code': 'run the autograder in <code>tests/test.py</code> against your own solution',
  'Open-Ended Code': 'decide how this is graded and adjust the points in the assessment zone',
};

// Draft mode: a review box on every generated question page, so nothing ships
// unread. Questions carry their own panel, so the shared stylesheet comes
// along with it.
const draftReviewPanel = (question) => {
  if (!DRAFT_MODE || isPlaceholder(question)) return '';
  const hint = DRAFT_REVIEW_HINTS[question.type];
  const body =
    'This question was exported from a <strong>draft</strong> package and has not been ' +
    'reviewed. Before releasing it to students, read it end to end' +
    (hint ? ` and ${hint}` : '') +
    '. Then delete this box.';
  return `<pl-question-panel>\n${PFP_PAGE_STYLE}${instructorTodoHtml(body)}</pl-question-panel>\n\n`;
};

// Colors for changeable areas: prefer the plan's own palette, fall back to a
// fixed pastel cycle so every area is always highlighted.
const AREA_FALLBACK_COLORS = [
  '#ffe4a8',
  '#ccebc5',
  '#b3cde3',
  '#fbb4ae',
  '#decbe4',
  '#fed9a6',
  '#e5d8bd',
  '#fddaec',
];

const areaColors = (plan) => {
  const areas = (plan.code_template && plan.code_template.changeable_areas) || {};
  const explicit = (plan.code_template && plan.code_template.changeable_areas_colors) || {};
  const colors = {};
  Object.keys(areas).forEach((key, i) => {
    colors[key] = explicit[key] || AREA_FALLBACK_COLORS[i % AREA_FALLBACK_COLORS.length];
  });
  return colors;
};

const slotHtml = (color, label) =>
  `<span class="pfp-ct-slot" style="background-color: ${escapeAttr(color)};">${escapeHtml(label)}</span>`;

/**
 * Render a plan's code template as a styled card: header, code body with the
 * changeable areas highlighted in their colors, and a legend explaining each
 * area. With `resolved: true` the areas show concrete values (from `mapping`
 * or the first allowed value) instead of the area names.
 */
const buildCodeTemplateCard = (plan, { mapping = {}, resolved = false, subtitle = null } = {}) => {
  const tmpl = plan.code_template || {};
  const lines = tmpl.lines || [];
  if (!lines.length) return '';

  const areas = tmpl.changeable_areas || {};
  const annotations = tmpl.changeable_areas_annotations || {};
  const colors = areaColors(plan);

  const labelFor = (key) =>
    resolved ? (mapping && mapping[key]) || (areas[key] && areas[key][0]) || key : key;

  const body = lines
    .map((line) => {
      let html = escapeHtml(line);
      Object.keys(areas).forEach((key) => {
        html = html.replace(new RegExp(`@@${key}@@`, 'g'), slotHtml(colors[key], labelFor(key)));
      });
      return html;
    })
    .join('\n');

  let html = '<div class="pfp-code-template">\n';
  html += `<div class="pfp-ct-header">${resolved ? 'Example Code' : 'Code Template'}`;
  if (subtitle) html += ` <span class="pfp-ct-subtitle">&mdash; ${escapeHtml(subtitle)}</span>`;
  html += '</div>\n';
  html += `<pre class="pfp-ct-body">${body}</pre>\n`;

  const keys = Object.keys(areas);
  if (keys.length) {
    html += '<div class="pfp-ct-legend">\n';
    html += `<div class="pfp-ct-legend-title">${resolved ? 'Choices in this example' : 'Changeable areas'}</div>\n`;
    keys.forEach((key) => {
      html += '<div class="pfp-ct-legend-item">';
      html += slotHtml(colors[key], labelFor(key));
      if (resolved && labelFor(key) !== key) html += ` <em>(${escapeHtml(key)})</em>`;
      if (annotations[key]) html += ` &mdash; ${escapeHtml(annotations[key])}`;
      const values = (areas[key] || []).slice(0, 3);
      if (!resolved && values.length) {
        html += ` <span class="pfp-ct-values">e.g. ${values
          .map((v) => `<code>${escapeHtml(v)}</code>`)
          .join(', ')}</span>`;
      }
      html += '</div>\n';
    });
    html += '</div>\n';
  }
  html += '</div>\n';
  return html;
};

const SUPPORTED_QUESTION_TYPES = new Set([
  'MCQ',
  'True/False',
  'Fill in the Blank',
  'Parsons Problem',
  'Clickable Areas',
  'Active Code',
  'Open-Ended Code',
  // Draft-mode placeholder. Exported regardless of the current DRAFT_MODE
  // value so a draft plans.json keeps its outline slots.
  'Other',
]);

const isPlaceholder = (question) => question && question.type === 'Other';

const makeUniqueQid = (baseQid, usedQids, fallback = 'item') => {
  const safeBase = baseQid || fallback;
  if (!usedQids.has(safeBase)) {
    usedQids.add(safeBase);
    return safeBase;
  }
  let i = 1;
  while (usedQids.has(`${safeBase}_${i}`)) i += 1;
  const qid = `${safeBase}_${i}`;
  usedQids.add(qid);
  return qid;
};

const convertRstGridTablesToMarkdown = (text) => {
  const source = String(text || '');
  const lines = source.split('\n');
  const out = [];

  const isBorder = (line) => /^\+[=\-+]+\+$/.test(line.trim());
  const isRow = (line) => /^\|.*\|$/.test(line.trim());

  let i = 0;
  while (i < lines.length) {
    if (!isBorder(lines[i])) {
      out.push(lines[i]);
      i += 1;
      continue;
    }

    const block = [];
    let j = i;
    while (j < lines.length && (isBorder(lines[j]) || isRow(lines[j]) || lines[j].trim() === '')) {
      block.push(lines[j]);
      j += 1;
    }

    const rows = block
      .filter((line) => isRow(line))
      .map((line) =>
        line
          .trim()
          .slice(1, -1)
          .split('|')
          .map((cell) => cell.trim())
      );

    if (rows.length >= 1) {
      const header = rows[0];
      const body = rows.slice(1);
      out.push(`| ${header.join(' | ')} |`);
      out.push(`| ${header.map(() => '---').join(' | ')} |`);
      body.forEach((row) => {
        out.push(`| ${row.join(' | ')} |`);
      });
    } else {
      out.push(...block);
    }

    i = j;
  }

  return out.join('\n');
};

const normalizeMarkdown = (text) => convertRstGridTablesToMarkdown(text);

// Numeric position of a plan inside its group (plans without an explicit
// order sort last, keeping their input order).
const planOrderValue = (plan) => {
  const assoc = plan.groupAssociations && plan.groupAssociations[0];
  const raw = plan.order != null ? plan.order : assoc && assoc.order;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
};

// Entries are interleaved in reading order: each group's integrated example
// first, then each plan's page immediately followed by that plan's questions.
// Test pages (`isTest`) are independent of the plan groups: each one is
// appended after the groups as its own zone (page + its questions) under the
// 'Exercises' topic.
const buildPLManifest = (plans) => {
  const usedQids = new Set();
  const grouped = new Map();

  const buildPlanEntries = (plan, group, zoneTitle = null) => {
    const planName = plan.plan_name || (plan.isTest ? 'Untitled Test' : 'Untitled Plan');
    const pageQid = makeUniqueQid(
      `${slug(plan.plan_name)}_page`,
      usedQids,
      `${plan.isTest ? 'test' : 'plan'}_page_${plan.id}`
    );
    const pageEntry = {
      kind: 'page',
      pageType: 'plan',
      group,
      zoneTitle,
      plan,
      planName,
      qid: pageQid,
    };

    const questionEntries = [];
    (plan.questions || []).forEach((question, idx) => {
      if (!SUPPORTED_QUESTION_TYPES.has(question.type)) return;

      let qid = `${slug(plan.plan_name)}_q${idx + 1}`;
      if (usedQids.has(qid)) qid = `${qid}_${plan.id}`;
      usedQids.add(qid);

      questionEntries.push({
        kind: 'question',
        group,
        zoneTitle,
        plan,
        question,
        questionIndex: idx,
        planName,
        qid,
      });
    });

    return { plan, pageEntry, questionEntries };
  };

  (plans || []).filter((plan) => !plan.isTest).forEach((plan) => {
    const group = String(planGroup(plan));
    if (!grouped.has(group)) {
      grouped.set(group, { planEntries: [] });
    }
    grouped.get(group).planEntries.push(buildPlanEntries(plan, group));
  });

  const entries = [];
  Array.from(grouped.entries()).forEach(([group, bucket]) => {
    const ordered = [...bucket.planEntries].sort(
      (a, b) => planOrderValue(a.plan) - planOrderValue(b.plan)
    );
    const regularEntries = ordered.filter(({ plan }) => plan.group);

    if (regularEntries.length) {
      const integratedQid = makeUniqueQid(`integrated_${slug(group)}_page`, usedQids, 'integrated_page');
      entries.push({
        kind: 'page',
        pageType: 'integrated',
        group,
        planName: 'Integrated Example',
        groupPlans: regularEntries.map(({ plan }) => plan),
        qid: integratedQid,
      });
    }

    ordered.forEach(({ pageEntry, questionEntries }) => {
      entries.push(pageEntry, ...questionEntries);
    });
  });

  (plans || []).filter((plan) => plan.isTest).forEach((plan) => {
    const zoneTitle = plan.plan_name || 'Untitled Test';
    const { pageEntry, questionEntries } = buildPlanEntries(plan, 'Exercises', zoneTitle);
    entries.push(pageEntry, ...questionEntries);
  });

  const guideQid = makeUniqueQid('instructor_guide', usedQids, 'instructor_guide');
  entries.push({
    kind: 'page',
    pageType: 'index',
    group: 'Overview',
    planName: 'Instructor Guide',
    plans: plans || [],
    qid: guideQid,
  });

  return entries;
};

export const DEFAULT_ASSESSMENT_ID = 'assessment1';

// Assessment ids become directory names in the PL course repo, so restrict
// them to filesystem-safe characters.
const normalizeAssessmentId = (name) => {
  const cleaned = String(name || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || DEFAULT_ASSESSMENT_ID;
};

const buildAssessmentLayout = (manifest, assessmentId = DEFAULT_ASSESSMENT_ID) => {
  const orderedGroups = [];
  (manifest || []).forEach((entry) => {
    if (entry.group === 'Overview') return;
    if (!orderedGroups.includes(entry.group)) {
      orderedGroups.push(entry.group);
    }
  });

  if (!orderedGroups.length) {
    orderedGroups.push('Overview');
  }

  const groupToAssessment = new Map();
  orderedGroups.forEach((groupName) => {
    groupToAssessment.set(groupName, assessmentId);
  });

  if (!groupToAssessment.has('Overview')) {
    groupToAssessment.set('Overview', assessmentId);
  }

  const primaryGroup = orderedGroups[0] || 'Overview';

  return {
    groupToAssessment,
    primaryGroup,
    assessmentPrefixForGroup: (groupName) => `pfp/${groupToAssessment.get(groupName) || assessmentId}`,
  };
};

// The former index/outline page, repurposed: an instructor-facing guide that
// summarizes the package and collects everything the instructor still needs
// to edit. It is excluded from the student assessment zones.
const buildInstructorGuideHtml = (plans, assessmentId = DEFAULT_ASSESSMENT_ID) => {
  const allPlans = plans || [];
  const regular = allPlans.filter((p) => !p.isTest);
  const tests = allPlans.filter((p) => p.isTest);
  const groups = Array.from(new Set(regular.map((p) => planGroup(p))));

  let html = mdBlock('# Instructor Guide');
  html += mdBlock(
    'This page is for **instructors only** &mdash; it is generated with the package but ' +
      'not referenced by the student assessment. It summarizes what was exported and ' +
      'lists everything you still need to edit before release.'
  );

  html += instructorTodoHtml(
    'Before releasing this package to students:' +
      '<ul>' +
      '<li>Add the content to your course: copy the <code>questions/pfp/</code> folder into your ' +
      "course repo's <code>questions/</code> directory, then either (a) copy the <code>zones</code> " +
      `array from the generated <code>assessments/pfp/${assessmentId}/infoAssessment.json</code> into an ` +
      'existing assessment of yours, or (b) use the generated file as a new assessment &mdash; in that ' +
      'case set its <code>module</code> (currently <code>WeekX</code>), <code>set</code>, and ' +
      '<code>accessControl</code> fields.</li>' +
      '<li>Make sure the topics and tags used by the questions exist in your ' +
      '<code>infoCourse.json</code> (topics: the group names plus <code>Overview</code>; tags: ' +
      '<code>page</code>, <code>plan</code>, <code>integrated</code>, <code>exercise</code>, ' +
      '<code>instructor-guide</code>, and the per-plan/question slugs).</li>' +
      '<li>Review every orange <strong>Instructor TODO</strong> box inside the generated pages, ' +
      'replace it with real content, and delete the box.</li>' +
      '<li>Review the autograder test cases (<code>tests/test.py</code>) of the Active Code ' +
      'questions and the runnable examples on the Integrated Example pages.</li>' +
      '<li>Review question point values (<code>autoPoints</code>) in the assessment zones.</li>' +
      '</ul>'
  );

  // Placeholders are exported whether or not draft mode is on, so list them
  // either way; the "every page has a review box" note is draft-mode only.
  const placeholders = [];
  allPlans.forEach((plan) => {
    (plan.questions || []).forEach((question, idx) => {
      if (isPlaceholder(question)) {
        placeholders.push({ plan, question, idx });
      }
    });
  });

  if (DRAFT_MODE || placeholders.length) {
    let body = '';
    if (DRAFT_MODE) {
      body +=
        'This package was exported in <strong>draft mode</strong>: every question page carries ' +
        'its own orange review box. Work through them all, then delete each box.';
    }
    if (placeholders.length) {
      body +=
        `${body ? ' ' : ''}It also contains ${placeholders.length} <strong>placeholder ` +
        `question${placeholders.length === 1 ? '' : 's'}</strong> with no content at all &mdash; ` +
        'each one still needs to be written:' +
        '<ul>' +
        placeholders
          .map(
            ({ plan, question, idx }) =>
              `<li>${escapeHtml(plan.plan_name || 'Untitled')} &mdash; placeholder ${idx + 1}` +
              (question.stem ? `: ${escapeHtml(question.stem)}` : '') +
              '</li>'
          )
          .join('') +
        '</ul>';
    }
    html += instructorTodoHtml(body);
  }

  let overview = '## Package contents\n\n';
  overview +=
    'The package contains integrated group pages, plan pages, and individual questions, ' +
    `organized under \`questions/pfp/${assessmentId}/\`.\n`;
  if (groups.length) {
    overview += '\n### Groups\n';
    groups.forEach((g) => {
      overview += `- ${g}\n`;
    });
  }
  if (regular.length) {
    overview += '\n### Plans\n';
    regular.forEach((p) => {
      overview += `- ${p.plan_name}\n`;
    });
  }
  if (tests.length) {
    overview += '\n### Exercises\n';
    tests.forEach((p) => {
      overview += `- ${p.plan_name}\n`;
    });
  }
  html += mdBlock(overview);
  return html;
};

/**
 * Integrated Example page: intro text, then for each plan its template card
 * (areas highlighted) and the resolved example code inside a runnable
 * pl-file-editor window backed by the Python external grader.
 * Returns the question-panel HTML plus the editor files to generate.
 */
// Without an LLM-provided mapping, pick one value per area *name* across the
// whole group (first value of the first plan defining it), so plans that share
// an area name (e.g. `table`) resolve to the same value in the combined code.
const groupFallbackMapping = (groupPlans) => {
  const mapping = {};
  (groupPlans || []).forEach((plan) => {
    const areas = (plan.code_template && plan.code_template.changeable_areas) || {};
    Object.entries(areas).forEach(([key, values]) => {
      if (mapping[key] == null && values && values.length) {
        mapping[key] = values[0];
      }
    });
  });
  return mapping;
};

const buildIntegratedPageHtml = (groupName, groupPlans, cachedExamples = null) => {
  const context = cachedExamples && cachedExamples[groupName] && cachedExamples[groupName].context;
  const mapping = (context && context.changeable_areas_mapping) || groupFallbackMapping(groupPlans);

  let html = mdBlock(`# Integrated Example - ${groupName}`);

  if (context && context.pre_explanation) {
    html += mdBlock(normalizeMarkdown(context.pre_explanation));
  } else {
    html += instructorTodoHtml(
      `Write an introduction for the integrated example of the <strong>${escapeHtml(
        String(groupName)
      )}</strong> group: describe the scenario that connects the plans below, then delete this box. ` +
        '(No LLM-generated context was available at export time.)'
    );
  }

  const combined = [];
  groupPlans.forEach((plan) => {
    html += mdBlock(`## ${plan.plan_name}`);
    if (plan.goal) html += mdBlock(plan.goal);

    html += buildCodeTemplateCard(plan, { subtitle: plan.plan_name });

    const lines = (plan.code_template && plan.code_template.lines) || [];
    if (lines.length) {
      combined.push(`# --- ${plan.plan_name || 'Plan'} ---`);
      combined.push(...lines.map((line) => resolvePlaceholders(line, plan, mapping)));
      combined.push('');
    }
  });

  const editors = [];
  if (combined.length) {
    const fileName = 'integrated_example.py';
    editors.push({
      fileName,
      code: combined.join('\n').trimEnd(),
      planName: 'the integrated example',
    });

    html += mdBlock('## Complete Example');
    if (!context) {
      html += instructorTodoHtml(
        'The combined example below fills each changeable area with a default value, so the ' +
          'plans may not form a coherent scenario. Edit <code>tests/integrated_example.py</code> ' +
          '(and the code below) into one consistent example, then delete this box.'
      );
    }
    html += mdBlock(
      'The code below combines all of the plans above into a single program. ' +
        'Edit it and press **Save & Grade** to run it.'
    );
    html +=
      '<pl-file-editor\n' +
      `        file-name="${fileName}"\n` +
      '        ace-mode="ace/mode/python"\n' +
      '        auto-resize="true"\n' +
      `        source-file-name="tests/${fileName}">\n` +
      '</pl-file-editor>\n\n';
  }

  return { html, editors };
};

// Autograder for the integrated page: run each editor's file and surface its
// output (or error) as feedback, so the editors act as runnable windows.
const buildIntegratedTests = (editors) => {
  const t = [];
  t.push('import subprocess');
  t.push('');
  t.push('from pl_helpers import name, points');
  t.push('from pl_unit_test import PLTestCase');
  t.push('from code_feedback import Feedback');
  t.push('');
  t.push('');
  t.push('class Test(PLTestCase):');
  t.push(`    student_code_file = '${editors[0].fileName}'`);
  editors.forEach((editor, i) => {
    t.push('');
    t.push('    @points(1)');
    t.push(`    @name(${JSON.stringify(`Run ${editor.planName} (${editor.fileName})`)})`);
    t.push(`    def test_${i}(self):`);
    t.push('        result = subprocess.run(');
    t.push(`            ['python3', '${editor.fileName}'],`);
    t.push("            capture_output=True, text=True, timeout=10, cwd='/grade/student')");
    t.push('        if result.stdout:');
    t.push("            Feedback.add_feedback('Output:\\n' + result.stdout)");
    t.push('        if result.returncode != 0:');
    t.push("            Feedback.add_feedback('Error:\\n' + result.stderr)");
    t.push('            Feedback.set_score(0)');
    t.push('        else:');
    t.push('            Feedback.set_score(1)');
  });
  t.push('');
  return t.join('\n');
};

const buildPlanPageHtml = (plan) => {
  let html = mdBlock(`# ${plan.plan_name || 'Untitled Plan'}`);
  if (plan.goal) html += mdBlock(plan.goal);
  if (plan.isTest) {
    if (plan.preamble) {
      html += mdBlock(plan.preamble);
    } else {
      html += instructorTodoHtml(
        'Write a preamble introducing this exercise page (what the students will practice and ' +
          'any context they need), then delete this box.'
      );
    }
  }

  if (!plan.isTest) {
    const meta = plan.plan_metadata || {};
    if (meta.description) {
      html += mdBlock(`## Description\n\n${normalizeMarkdown(meta.description)}`);
    }
    if (meta.usage) {
      html += mdBlock(`## When To Use\n\n${normalizeMarkdown(meta.usage)}`);
    }
    if (meta.instruction) {
      html += mdBlock(`## Customization\n\n${normalizeMarkdown(meta.instruction)}`);
    }
    if (!meta.description && !meta.usage && !meta.instruction) {
      html += instructorTodoHtml(
        'This plan has no description, usage, or customization notes. Add sections explaining ' +
          'what the plan does, when to use it, and how to adapt it, then delete this box.'
      );
    }
  }

  const card = buildCodeTemplateCard(plan);
  if (card) {
    html += mdBlock('## Template');
    html += card;
  }

  return html;
};

const SUBMISSION_PANEL_HTML =
  '<pl-submission-panel>\n' +
  '    <pl-external-grader-results></pl-external-grader-results>\n' +
  '    <pl-file-preview></pl-file-preview>\n' +
  '</pl-submission-panel>\n';

const buildPageFiles = (entry, plans, cachedExamples = null, assessmentId = DEFAULT_ASSESSMENT_ID) => {
  let title = 'Page';
  let panelHtml = '';
  let topic = entry.group || 'Programming Plans';
  const tags = ['page'];

  if (entry.pageType === 'index') {
    title = 'Instructor Guide';
    panelHtml = buildInstructorGuideHtml(plans, assessmentId);
    topic = 'Overview';
    tags.push('instructor-guide');
  } else if (entry.pageType === 'integrated') {
    title = `Integrated Example - ${entry.group}`;
    const { html, editors } = buildIntegratedPageHtml(entry.group, entry.groupPlans || [], cachedExamples);
    panelHtml = html;
    tags.push('integrated');

    const files = {
      'info.json': buildInfo(title, topic, tags, editors.length > 0),
      'question.html': pagePanel(panelHtml) + (editors.length ? '\n' + SUBMISSION_PANEL_HTML : ''),
    };
    if (editors.length) {
      files['tests/test.py'] = buildIntegratedTests(editors);
      editors.forEach((editor) => {
        files[`tests/${editor.fileName}`] = editor.code + '\n';
      });
    }
    return files;
  } else {
    title = `${entry.planName} Page`;
    panelHtml = buildPlanPageHtml(entry.plan);
    tags.push(entry.plan && entry.plan.isTest ? 'exercise' : 'plan');
  }

  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': pagePanel(panelHtml),
  };
};

// ---------------------------------------------------------------------------
// info.json builder
// ---------------------------------------------------------------------------

const buildInfo = (title, topic, tags, external = false) => {
  const info = {
    uuid: uuid(),
    title: title || 'Untitled Question',
    topic: topic || 'Programming Plans',
    tags: tags || [],
    type: 'v3',
  };
  if (external) {
    info.singleVariant = true;
    info.gradingMethod = 'External';
    info.externalGradingOptions = {
      enabled: true,
      image: 'prairielearn/grader-python',
      entrypoint: '/python_autograder/run.sh',
      timeout: 20,
    };
  }
  return JSON.stringify(info, null, 4) + '\n';
};

const buildInfoAssessment = (groupName, zones, number = 1) => {
  const assessment = {
    uuid: uuid(),
    type: 'Homework',
    title: `${groupName || 'Generated'} Assessment`,
    set: 'Instructor',
    module: 'WeekX',
    number: String(number),
    accessControl: [],
    zones: zones || [],
  };

  return JSON.stringify(assessment, null, 4) + '\n';
};

// ---------------------------------------------------------------------------
// Per-question-type builders. Each returns a map of { relPath: content }
// relative to the question's own directory.
// ---------------------------------------------------------------------------

const buildMCQ = (question, title, topic, tags) => {
  let html = questionPanel(question.stem);
  html += '<pl-multiple-choice answers-name="answer">\n';
  html += `    <pl-answer correct="true" feedback="Correct!">${escapeHtml(question.correct)}</pl-answer>\n`;
  (question.distractors || []).forEach((distractor, i) => {
    const fb = (question.feedback && question.feedback[i]) || 'Try again.';
    html += `    <pl-answer correct="false" feedback="${escapeAttr(fb)}">${escapeHtml(distractor)}</pl-answer>\n`;
  });
  html += '</pl-multiple-choice>\n';
  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': html,
  };
};

const buildTrueFalse = (question, title, topic, tags) => {
  const isTrue = question.label === 'True';
  // The question's feedback explains the right answer, so show it when the
  // student picks the wrong option.
  const wrongFb = escapeAttr(question.feedback || 'Try again.');
  let html = questionPanel(question.stem);
  html += '<pl-multiple-choice answers-name="answer">\n';
  html += `    <pl-answer correct="${isTrue ? 'true' : 'false'}" feedback="${isTrue ? 'Correct!' : wrongFb}">True</pl-answer>\n`;
  html += `    <pl-answer correct="${isTrue ? 'false' : 'true'}" feedback="${isTrue ? wrongFb : 'Correct!'}">False</pl-answer>\n`;
  html += '</pl-multiple-choice>\n';
  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': html,
  };
};

const buildFillInTheBlank = (question, plan, mapping, title, topic, tags) => {
  const lines = ((plan.code_template && plan.code_template.lines) || []).map((line) => {
    let l = line.replace(new RegExp(`@@${question.area}@@`, 'g'), '____');
    return resolvePlaceholders(l, plan, mapping, question.area);
  });

  let html = questionPanel(question.stem);
  html += codeBlock(lines);
  // Whitespace-insensitive but case-sensitive: identifiers matter, spacing
  // inside a code fragment (`grade<60` vs `grade < 60`) does not.
  html += `<pl-string-input answers-name="blank" label="${escapeAttr(question.area || 'answer')} =" remove-leading-trailing="true" remove-spaces="true"></pl-string-input>\n`;

  const areas = (plan.code_template && plan.code_template.changeable_areas) || {};
  const correct =
    question.correct || (areas[question.area] && areas[question.area][0]) || '';
  const server =
    'def generate(data):\n' +
    `    data['correct_answers']['blank'] = ${JSON.stringify(String(correct))}\n`;

  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': html,
    'server.py': server,
  };
};

const buildParsons = (question, title, topic, tags) => {
  const blocks = question.blocks || [];
  const order = question.correctOrder || [];
  const correctIdx = new Set(order);

  let html = questionPanel(question.stem);
  html += '<pl-order-blocks answers-name="order" grading-method="ordered">\n';
  // Correct blocks in the intended order.
  order.forEach((idx) => {
    const block = blocks[idx];
    if (block) html += `    <pl-answer correct="true">${escapeHtml(block.text)}</pl-answer>\n`;
  });
  // Distractors (anything not part of the correct order).
  blocks.forEach((block, idx) => {
    if (!correctIdx.has(idx)) {
      html += `    <pl-answer correct="false">${escapeHtml(block.text)}</pl-answer>\n`;
    }
  });
  html += '</pl-order-blocks>\n';

  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': html,
  };
};

const buildClickableAreas = (question, plan, mapping, title, topic, tags) => {
  const areas = (plan.code_template && plan.code_template.changeable_areas) || {};
  const lines = ((plan.code_template && plan.code_template.lines) || []).map((line) =>
    resolvePlaceholders(line, plan, mapping)
  );
  const selected = new Set(question.areas || []);

  let html = questionPanel(question.stem);
  html += codeBlock(lines);
  html += '<pl-checkbox answers-name="areas">\n';
  Object.keys(areas).forEach((key) => {
    const val = (mapping && mapping[key]) || (areas[key] && areas[key][0]) || key;
    const correct = selected.has(key) ? 'true' : 'false';
    html += `    <pl-answer correct="${correct}">${escapeHtml(`${key}: ${val}`)}</pl-answer>\n`;
  });
  html += '</pl-checkbox>\n';

  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': html,
  };
};

const buildActiveCode = (question, title, topic, tags) => {
  const html =
    questionPanel(question.stem) +
    '<pl-file-editor\n' +
    '        file-name="user_code.py"\n' +
    '        ace-mode="ace/mode/python"\n' +
    '        source-file-name="tests/initial_code.py">\n' +
    '</pl-file-editor>\n\n' +
    '<pl-submission-panel>\n' +
    '    <pl-external-grader-results></pl-external-grader-results>\n' +
    '    <pl-file-preview></pl-file-preview>\n' +
    '</pl-submission-panel>\n';

  // Parse "call -> expected" test cases; a line without "->" (or with an
  // empty expected side) becomes a runs-without-error check.
  const cases = (question.testCases || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) => {
      const arrow = line.indexOf('->');
      const call = (arrow >= 0 ? line.slice(0, arrow) : line).trim();
      const expected = arrow >= 0 ? line.slice(arrow + 2).trim() : '';
      return { call, expected };
    })
    .filter(({ call }) => call);

  // Derive the names the student must define, so the autograder can expose
  // them via self.st. A name followed by "(" is a function, otherwise a
  // variable.
  const names = [];
  const seen = new Set();
  cases.forEach(({ call }) => {
    const m = call.match(/^([A-Za-z_]\w*)/);
    if (m && !seen.has(m[1])) {
      seen.add(m[1]);
      names.push({ name: m[1], type: /^[A-Za-z_]\w*\s*\(/.test(call) ? 'function' : 'variable' });
    }
  });

  let server = 'def generate(data):\n';
  server += "    data['params']['names_for_user'] = []\n";
  server += "    data['params']['names_from_user'] = [\n";
  names.forEach(({ name: n, type }) => {
    server += `        {'name': '${n}', 'description': 'Student-defined ${n}', 'type': '${type}'},\n`;
  });
  server += '    ]\n';

  // Autograder test file.
  const t = [];
  t.push('from pl_helpers import name, points');
  t.push('from pl_unit_test import PLTestCase');
  t.push('from code_feedback import Feedback');
  t.push('');
  t.push('');
  t.push('class Test(PLTestCase):');
  if (!cases.length) {
    t.push('    @points(1)');
    t.push("    @name('Runs without error')");
    t.push('    def test_0(self):');
    t.push('        Feedback.set_score(1)');
  } else {
    cases.forEach(({ call, expected }, i) => {
      t.push('    @points(1)');
      t.push(`    @name(${JSON.stringify(`Test ${i + 1}: ${call}`)})`);
      t.push(`    def test_${i}(self):`);
      t.push('        try:');
      if (expected) {
        t.push(`            expected = ${expected}`);
        t.push(`            actual = self.st.${call}`);
      } else {
        t.push(`            self.st.${call}`);
      }
      t.push('        except Exception as e:');
      t.push('            Feedback.add_feedback(f"Error running your code: {e}")');
      t.push('            Feedback.set_score(0)');
      t.push('            return');
      if (expected) {
        t.push('        if actual == expected:');
        t.push('            Feedback.set_score(1)');
        t.push('        else:');
        t.push('            Feedback.add_feedback(f"Expected {expected!r} but got {actual!r}.")');
        t.push('            Feedback.set_score(0)');
      } else {
        t.push('        Feedback.set_score(1)');
      }
    });
  }
  t.push('');

  const files = {
    'info.json': buildInfo(title, topic, tags, true),
    'question.html': html,
    'server.py': server,
    'tests/test.py': t.join('\n'),
    'tests/initial_code.py': (question.initialCode || '') + '\n',
  };
  if (question.solutionCode) {
    files['tests/ans.py'] = question.solutionCode + '\n';
  }
  return files;
};

// Open-ended coding question: same editor + external grader as Active Code,
// but test cases are optional. Without them the grader just runs the code and
// shows its output; the submission is reviewed manually (the assessment gives
// these questions manualPoints).
const buildOpenEndedCode = (question, title, topic, tags) => {
  const files = buildActiveCode(question, title, topic, tags);
  if (!(question.testCases || '').trim()) {
    files['tests/test.py'] = buildIntegratedTests([
      { fileName: 'user_code.py', planName: 'your code' },
    ]);
  }
  return files;
};

// Placeholder ("Other") question: an empty PL question that holds the slot in
// the outline. It has no pl-* answer elements — the instructor writes the real
// question in place of the TODO box.
const buildPlaceholder = (question, title, topic, tags) => {
  const note = String((question && question.stem) || '').trim();
  const body =
    'This is a <strong>placeholder question</strong>: it reserves a spot in the outline and ' +
    'has no content yet. Write the real question here &mdash; add the <code>pl-*</code> elements to ' +
    '<code>question.html</code> (plus <code>server.py</code> and <code>tests/</code> if it needs ' +
    'grading), update the title in <code>info.json</code>, and set its points in the assessment ' +
    'zone (it is currently worth 1 manual point). Then delete this box.' +
    (note ? `<p>Note from the author: ${escapeHtml(note)}</p>` : '');

  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': pagePanel(mdBlock(`# ${title}`) + instructorTodoHtml(body)),
  };
};

// ---------------------------------------------------------------------------
// Assessment layout: one zone per plan group, questions listed in reading
// order (integrated example, then each plan page followed by its questions).
// The instructor guide is excluded from the student-facing assessment.
// ---------------------------------------------------------------------------

export const buildAssessments = (plans, assessmentName = DEFAULT_ASSESSMENT_ID) => {
  const manifest = buildPLManifest(plans);
  const assessmentLayout = buildAssessmentLayout(manifest, normalizeAssessmentId(assessmentName));
  const assessmentMap = new Map();

  manifest.forEach((entry) => {
    if (entry.kind === 'page' && entry.pageType === 'index') return;

    const groupName = entry.group === 'Overview' ? assessmentLayout.primaryGroup : entry.group;
    const assessmentId = assessmentLayout.groupToAssessment.get(groupName) || DEFAULT_ASSESSMENT_ID;

    if (!assessmentMap.has(assessmentId)) {
      assessmentMap.set(assessmentId, {
        assessmentId,
        title: 'Programming Plans Assessment',
        zoneMap: new Map(),
      });
    }
    const bucket = assessmentMap.get(assessmentId);

    // Test pages get one zone each (titled by the test name); plan content
    // gets one zone per group.
    const isTestZone = entry.zoneTitle != null;
    const zoneKey = isTestZone ? `test_${entry.plan.id}` : String(entry.group);
    if (!bucket.zoneMap.has(zoneKey)) {
      bucket.zoneMap.set(zoneKey, {
        title: isTestZone
          ? entry.zoneTitle
          : /^\d+$/.test(zoneKey)
            ? `Group ${zoneKey}`
            : zoneKey,
        questions: [],
      });
    }

    const id = `pfp/${assessmentId}/${entry.qid}`;
    // Placeholders have nothing to auto-grade until the instructor fills them
    // in, so they carry manual points only.
    const zoneQuestion =
      entry.kind === 'question' && isPlaceholder(entry.question)
        ? { id, manualPoints: 1 }
        : { id, autoPoints: 1 };
    // Open-ended code is auto-run but also left for instructor review.
    if (entry.kind === 'question' && entry.question.type === 'Open-Ended Code') {
      zoneQuestion.manualPoints = 1;
    }
    bucket.zoneMap.get(zoneKey).questions.push(zoneQuestion);
  });

  return Array.from(assessmentMap.values()).map(({ assessmentId, title, zoneMap }) => ({
    assessmentId,
    title,
    zones: Array.from(zoneMap.values()).map(({ title: zoneTitle, questions }) => ({
      title: zoneTitle,
      questions,
    })),
  }));
};

// ---------------------------------------------------------------------------
// Build the full PL questions tree from all plans.
// Returns { path: content } where path is relative to the zip root.
// ---------------------------------------------------------------------------

export const generatePL = (plans, cachedExamples = null, assessmentName = DEFAULT_ASSESSMENT_ID) => {
  const files = {};
  const manifest = buildPLManifest(plans);
  const assessmentId = normalizeAssessmentId(assessmentName);
  const assessmentLayout = buildAssessmentLayout(manifest, assessmentId);

  manifest.forEach((entry) => {
    const qid = entry.qid;
    const groupName = entry.group === 'Overview' ? assessmentLayout.primaryGroup : entry.group;
    const assessmentPrefix = assessmentLayout.assessmentPrefixForGroup(groupName);
    let qFiles = null;

    if (entry.kind === 'page') {
      qFiles = buildPageFiles(entry, plans, cachedExamples, assessmentId);
    } else {
      const plan = entry.plan;
      const question = entry.question;
      const idx = entry.questionIndex;
      const group = planGroup(plan);
      const mapping =
        (cachedExamples &&
          cachedExamples[group] &&
          cachedExamples[group].context &&
          cachedExamples[group].context.changeable_areas_mapping) ||
        {};

      const title = isPlaceholder(question)
        ? `${plan.plan_name} — Placeholder ${idx + 1}`
        : `${plan.plan_name} — ${question.type} ${idx + 1}`;
      const topic = String(entry.group);
      const tags = [
        slug(plan.plan_name),
        isPlaceholder(question) ? 'placeholder' : slug(question.type),
      ].filter(Boolean);

      switch (question.type) {
        case 'MCQ':
          qFiles = buildMCQ(question, title, topic, tags);
          break;
        case 'True/False':
          qFiles = buildTrueFalse(question, title, topic, tags);
          break;
        case 'Fill in the Blank':
          qFiles = buildFillInTheBlank(question, plan, mapping, title, topic, tags);
          break;
        case 'Parsons Problem':
          qFiles = buildParsons(question, title, topic, tags);
          break;
        case 'Clickable Areas':
          qFiles = buildClickableAreas(question, plan, mapping, title, topic, tags);
          break;
        case 'Active Code':
          qFiles = buildActiveCode(question, title, topic, tags);
          break;
        case 'Open-Ended Code':
          qFiles = buildOpenEndedCode(question, title, topic, tags);
          break;
        case 'Other':
          qFiles = buildPlaceholder(question, title, topic, tags);
          break;
        default:
          qFiles = null;
      }

      if (qFiles && qFiles['question.html']) {
        qFiles['question.html'] = draftReviewPanel(question) + qFiles['question.html'];
      }
    }

    if (qFiles) {
      Object.entries(qFiles).forEach(([relPath, content]) => {
        files[`questions/${assessmentPrefix}/${qid}/${relPath}`] = content;
      });
    }
  });

  return files;
};

// ---------------------------------------------------------------------------
// Loading overlay (self-contained; mirrors the old RST exporter behavior).
// ---------------------------------------------------------------------------

const LoadingBackdrop = ({ message }) => (
  <Backdrop
    sx={{
      color: '#fff',
      zIndex: (theme) => theme.zIndex.drawer + 1,
      flexDirection: 'column',
      gap: 2,
    }}
    open={true}
  >
    <CircularProgress color="inherit" />
    <Typography variant="h6" component="div">
      {message}
    </Typography>
  </Backdrop>
);

let loadingRoot = null;

// Reuse a single root across showLoading calls: creating a new root per call
// orphans the previous one, leaving a backdrop that hideLoading can't remove.
const showLoading = (message) => {
  if (!loadingRoot) {
    const loadingDiv = document.createElement('div');
    loadingDiv.id = 'pl-export-loading';
    document.body.appendChild(loadingDiv);
    loadingRoot = createRoot(loadingDiv);
  }
  loadingRoot.render(<LoadingBackdrop message={message} />);
};

const hideLoading = () => {
  if (loadingRoot) {
    loadingRoot.unmount();
    loadingRoot = null;
  }
  document.querySelectorAll('#pl-export-loading').forEach((el) => el.remove());
};

// ---------------------------------------------------------------------------
// Public entry point: build the PL tree, zip it, and download.
// ---------------------------------------------------------------------------

export const exportPL = async (plans, llmKey, cachedExamples = null, assessmentName = DEFAULT_ASSESSMENT_ID) => {
  try {
    showLoading('Generating PrairieLearn questions...');

    const plFiles = generatePL(plans, cachedExamples, assessmentName);

    showLoading('Creating zip file...');

    const zip = require('jszip')();

    Object.entries(plFiles).forEach(([path, content]) => {
      zip.file(path, content);
    });

    buildAssessments(plans, assessmentName).forEach(({ assessmentId, title, zones }, i) => {
      zip.file(
        `assessments/pfp/${assessmentId}/infoAssessment.json`,
        buildInfoAssessment(title, zones, i + 1)
      );
    });

    // Keep the round-trippable project file alongside the questions.
    zip.file('plans.json', JSON.stringify(plans, null, 2));

    const content = await zip.generateAsync({ type: 'blob' });
    const url = window.URL.createObjectURL(content);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'prairielearn_questions.zip';
    link.click();
    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error exporting PrairieLearn questions:', error);
    window.alert(`PrairieLearn export failed: ${error && error.message ? error.message : error}`);
  } finally {
    hideLoading();
  }
};
