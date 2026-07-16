import React from 'react';
import { createRoot } from 'react-dom/client';
import { Backdrop, CircularProgress, Typography } from '@mui/material';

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

const SUPPORTED_QUESTION_TYPES = new Set([
  'MCQ',
  'True/False',
  'Fill in the Blank',
  'Parsons Problem',
  'Clickable Areas',
  'Active Code',
]);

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

const buildPLManifest = (plans) => {
  const usedQids = new Set();
  const grouped = new Map();

  (plans || []).forEach((plan) => {
    const group = String(planGroup(plan));
    const questions = plan.questions || [];

    if (!grouped.has(group)) {
      grouped.set(group, {
        regularPlans: [],
        planPages: [],
        questions: [],
      });
    }
    const bucket = grouped.get(group);

    if (!plan.isTest && plan.group) {
      bucket.regularPlans.push(plan);
    }

    const pageQid = makeUniqueQid(`${slug(plan.plan_name)}_page`, usedQids, `plan_page_${plan.id}`);
    const planPageEntry = {
      kind: 'page',
      pageType: 'plan',
      group,
      plan,
      planName: plan.plan_name || 'Untitled Plan',
      qid: pageQid,
    };
    bucket.planPages.push(planPageEntry);

    const planName = plan.plan_name || 'Untitled Plan';

    questions.forEach((question, idx) => {
      if (!SUPPORTED_QUESTION_TYPES.has(question.type)) return;

      let qid = `${slug(plan.plan_name)}_q${idx + 1}`;
      if (usedQids.has(qid)) qid = `${qid}_${plan.id}`;
      usedQids.add(qid);

      bucket.questions.push({
        kind: 'question',
        group,
        plan,
        question,
        questionIndex: idx,
        planName,
        qid,
      });
    });
  });

  const entries = [];
  Array.from(grouped.entries()).forEach(([group, bucket]) => {
    if (bucket.regularPlans.length) {
      const integratedQid = makeUniqueQid(`integrated_${slug(group)}_page`, usedQids, 'integrated_page');
      entries.push({
        kind: 'page',
        pageType: 'integrated',
        group,
        planName: 'Integrated Example',
        groupPlans: bucket.regularPlans,
        planPageLinks: bucket.planPages
          .filter((entry) => !entry.plan.isTest)
          .map((entry) => ({ title: entry.planName, qid: entry.qid })),
        qid: integratedQid,
      });
    }

    entries.push(...bucket.planPages);
    entries.push(...bucket.questions);
  });

  const indexQid = makeUniqueQid('index_page', usedQids, 'index_page');
  entries.push({
    kind: 'page',
    pageType: 'index',
    group: 'Overview',
    planName: 'Index',
    plans: plans || [],
    qid: indexQid,
  });

  return entries;
};

const buildAssessmentLayout = (manifest) => {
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
    groupToAssessment.set(groupName, 'assessment1');
  });

  if (!groupToAssessment.has('Overview')) {
    groupToAssessment.set('Overview', 'assessment1');
  }

  const primaryGroup = orderedGroups[0] || 'Overview';

  return {
    groupToAssessment,
    primaryGroup,
    assessmentPrefixForGroup: (groupName) => `pfp/${groupToAssessment.get(groupName) || 'assessment1'}`,
  };
};

const buildPlanCodeMarkdown = (plan, mapping = {}) => {
  const lines = (plan.code_template && plan.code_template.lines) || [];
  if (!lines.length) return '';

  const rendered = lines.map((line) => resolvePlaceholders(line, plan, mapping));
  return ['```python', ...rendered, '```'].join('\n');
};

const buildIndexPageMarkdown = (plans) => {
  const allPlans = plans || [];
  const regular = allPlans.filter((p) => !p.isTest);
  const tests = allPlans.filter((p) => p.isTest);
  const groups = Array.from(new Set(regular.map((p) => planGroup(p))));

  let md = '# Programming Plans Tutorial\n\n';
  md += 'This package contains plan pages, integrated group pages, and individual questions.\n\n';
  if (groups.length) {
    md += '## Groups\n';
    groups.forEach((g) => {
      md += `- ${g}\n`;
    });
    md += '\n';
  }
  if (regular.length) {
    md += '## Plans\n';
    regular.forEach((p) => {
      md += `- ${p.plan_name}\n`;
    });
    md += '\n';
  }
  if (tests.length) {
    md += '## Exercises\n';
    tests.forEach((p) => {
      md += `- ${p.plan_name}\n`;
    });
    md += '\n';
  }
  return md;
};

const buildIntegratedPageMarkdown = (groupName, groupPlans, cachedExamples = null) => {
  const context = cachedExamples && cachedExamples[groupName] && cachedExamples[groupName].context;
  let md = `# Integrated Example - ${groupName}\n\n`;

  if (context && context.pre_explanation) {
    md += `${normalizeMarkdown(context.pre_explanation)}\n\n`;
  } else {
    md += `This page combines plans in the ${groupName} group into one example context.\n\n`;
  }

  groupPlans.forEach((plan) => {
    const mapping = (context && context.changeable_areas_mapping) || {};
    md += `## ${plan.plan_name}\n\n`;
    if (plan.goal) md += `${plan.goal}\n\n`;
    const code = buildPlanCodeMarkdown(plan, mapping);
    if (code) md += `${code}\n\n`;
  });

  return md;
};

const buildPlanPageMarkdown = (plan, cachedExamples = null) => {
  const group = String(planGroup(plan));
  const mapping =
    (cachedExamples &&
      cachedExamples[group] &&
      cachedExamples[group].context &&
      cachedExamples[group].context.changeable_areas_mapping) ||
    {};

  let md = `# ${plan.plan_name || 'Untitled Plan'}\n\n`;
  if (plan.goal) md += `${plan.goal}\n\n`;
  if (plan.isTest && plan.preamble) md += `${plan.preamble}\n\n`;

  if (!plan.isTest && plan.plan_metadata) {
    if (plan.plan_metadata.description) {
      md += `## Description\n\n${normalizeMarkdown(plan.plan_metadata.description)}\n\n`;
    }
    if (plan.plan_metadata.usage) {
      md += `## When To Use\n\n${normalizeMarkdown(plan.plan_metadata.usage)}\n\n`;
    }
    if (plan.plan_metadata.instruction) {
      md += `## Customization\n\n${normalizeMarkdown(plan.plan_metadata.instruction)}\n\n`;
    }
  }

  const code = buildPlanCodeMarkdown(plan, mapping);
  if (code) {
    md += `## Template\n\n${code}\n\n`;
  }

  return md;
};

const buildPageFiles = (entry, plans, cachedExamples = null) => {
  let title = 'Page';
  let markdown = '';
  let topic = entry.group || 'Programming Plans';
  const tags = ['page'];

  if (entry.pageType === 'index') {
    title = 'Programming Plans Tutorial';
    markdown = buildIndexPageMarkdown(plans);
    topic = 'Overview';
    tags.push('index');
  } else if (entry.pageType === 'integrated') {
    title = `Integrated Example - ${entry.group}`;
    markdown = buildIntegratedPageMarkdown(entry.group, entry.groupPlans || [], cachedExamples);
    if (entry.planPageLinks && entry.planPageLinks.length) {
      markdown += '## Plan Pages\n\n';
      entry.planPageLinks.forEach((page) => {
        markdown += `- [${page.title}](../${page.qid}/question.html)\n`;
      });
      markdown += '\n';
    }
    tags.push('integrated');
  } else {
    title = `${entry.planName} Page`;
    markdown = buildPlanPageMarkdown(entry.plan, cachedExamples);
    tags.push(entry.plan && entry.plan.isTest ? 'exercise' : 'plan');
  }

  return {
    'info.json': buildInfo(title, topic, tags),
    'question.html': questionPanel(markdown),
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
  let html = questionPanel(question.stem);
  html += '<pl-multiple-choice answers-name="answer">\n';
  html += `    <pl-answer correct="${isTrue ? 'true' : 'false'}">True</pl-answer>\n`;
  html += `    <pl-answer correct="${isTrue ? 'false' : 'true'}">False</pl-answer>\n`;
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
  html += `<pl-string-input answers-name="blank" label="${escapeAttr(question.area || 'answer')} ="></pl-string-input>\n`;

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

  const cases = (question.testCases || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  // Derive the function/variable names the student must define, so the
  // autograder can expose them via self.st.
  const names = [];
  const seen = new Set();
  cases.forEach((c) => {
    const call = c.split('->')[0].trim();
    const m = call.match(/^([A-Za-z_]\w*)/);
    if (m && !seen.has(m[1])) {
      seen.add(m[1]);
      names.push(m[1]);
    }
  });

  let server = 'def generate(data):\n';
  server += "    data['params']['names_for_user'] = []\n";
  server += "    data['params']['names_from_user'] = [\n";
  names.forEach((n) => {
    server += `        {'name': '${n}', 'description': 'Student-defined ${n}', 'type': 'function'},\n`;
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
    cases.forEach((c, i) => {
      const parts = c.split('->');
      const call = (parts[0] || '').trim();
      const expected = (parts[1] || '').trim();
      t.push('    @points(1)');
      t.push(`    @name(${JSON.stringify(`Test ${i + 1}: ${call}`)})`);
      t.push(`    def test_${i}(self):`);
      t.push(`        expected = ${expected}`);
      t.push('        try:');
      t.push(`            actual = self.st.${call}`);
      t.push('        except Exception as e:');
      t.push('            Feedback.add_feedback(f"Error running your code: {e}")');
      t.push('            Feedback.set_score(0)');
      t.push('            return');
      t.push('        if actual == expected:');
      t.push('            Feedback.set_score(1)');
      t.push('        else:');
      t.push('            Feedback.add_feedback(f"Expected {expected!r} but got {actual!r}.")');
      t.push('            Feedback.set_score(0)');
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

// ---------------------------------------------------------------------------
// Build the full PL questions tree from all plans.
// Returns { path: content } where path is relative to the zip root.
// ---------------------------------------------------------------------------

export const generatePL = (plans, cachedExamples = null) => {
  const files = {};
  const manifest = buildPLManifest(plans);
  const assessmentLayout = buildAssessmentLayout(manifest);

  manifest.forEach((entry) => {
    const qid = entry.qid;
    const groupName = entry.group === 'Overview' ? assessmentLayout.primaryGroup : entry.group;
    const assessmentPrefix = assessmentLayout.assessmentPrefixForGroup(groupName);
    let qFiles = null;

    if (entry.kind === 'page') {
      qFiles = buildPageFiles(entry, plans, cachedExamples);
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

      const title = `${plan.plan_name} — ${question.type} ${idx + 1}`;
      const topic = String(group);
      const tags = [slug(plan.plan_name), slug(question.type)].filter(Boolean);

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
        default:
          qFiles = null;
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

const showLoading = (message) => {
  const loadingDiv = document.createElement('div');
  loadingDiv.id = 'pl-export-loading';
  document.body.appendChild(loadingDiv);
  loadingRoot = createRoot(loadingDiv);
  loadingRoot.render(<LoadingBackdrop message={message} />);
};

const hideLoading = () => {
  if (loadingRoot) {
    loadingRoot.unmount();
    loadingRoot = null;
  }
    const loadingDiv = document.getElementById('pl-export-loading');
    if (loadingDiv) {
      loadingDiv.remove();
    }

};

// ---------------------------------------------------------------------------
// Public entry point: build the PL tree, zip it, and download.
// ---------------------------------------------------------------------------

export const exportPL = async (plans, llmKey, cachedExamples = null) => {
  try {
    showLoading('Generating PrairieLearn questions...');

    const plFiles = generatePL(plans, cachedExamples);

    showLoading('Creating zip file...');

    const zip = require('jszip')();

    Object.entries(plFiles).forEach(([path, content]) => {
      zip.file(path, content);
    });

    const manifest = buildPLManifest(plans);
    const assessmentLayout = buildAssessmentLayout(manifest);
    const assessmentMap = new Map();

    manifest.forEach((entry) => {
      const originalGroup = entry.group;
      const groupName = originalGroup === 'Overview' ? assessmentLayout.primaryGroup : originalGroup;
      const assessmentId = assessmentLayout.groupToAssessment.get(groupName) || 'assessment1';
      const assessmentPrefix = `pfp/${assessmentId}`;
      const prefixedId = `${assessmentPrefix}/${entry.qid}`;

      if (!assessmentMap.has(assessmentId)) {
        assessmentMap.set(assessmentId, {
          title: 'Programming Plans Assessment',
          integrated: [],
          planPages: [],
          questions: [],
        });
      }

      const bucket = assessmentMap.get(assessmentId);
      if (entry.kind === 'page' && entry.pageType === 'integrated') {
        bucket.integrated.push(prefixedId);
      } else if (entry.kind === 'page') {
        bucket.planPages.push(prefixedId);
      } else {
        bucket.questions.push(prefixedId);
      }
    });

    let assessmentNumber = 1;
    Array.from(assessmentMap.entries()).forEach(([assessmentId, bucket]) => {
      const zones = [];
      if (bucket.integrated.length) {
        zones.push({
          title: 'Integrated Example',
          questions: bucket.integrated.map((id) => ({ id, autoPoints: 1 })),
        });
      }
      if (bucket.planPages.length) {
        zones.push({
          title: 'Plan Pages',
          questions: bucket.planPages.map((id) => ({ id, autoPoints: 1 })),
        });
      }
      if (bucket.questions.length) {
        zones.push({
          title: 'Questions',
          questions: bucket.questions.map((id) => ({ id, autoPoints: 1 })),
        });
      }

      zip.file(
        `assessments/pfp/${assessmentId}/infoAssessment.json`,
        buildInfoAssessment(bucket.title, zones, assessmentNumber)
      );
      assessmentNumber += 1;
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
  } finally {
    hideLoading();
  }
};
