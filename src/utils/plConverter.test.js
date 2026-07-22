import { generatePL, buildAssessments } from './plConverter';

const Q = 'questions/pfp/assessment1';

describe('PrairieLearn Converter (generatePL)', () => {
  const activeCodePlan = {
    id: 1,
    plan_name: 'Add Numbers',
    group: '1',
    code_template: { lines: [], changeable_areas: {} },
    questions: [
      {
        type: 'Active Code',
        stem: 'Write a function to add two numbers',
        initialCode: 'def add(a, b):\n    pass',
        testCases: 'add(2, 3) -> 5\nadd(-1, 1) -> 0',
        solutionCode: 'def add(a, b):\n    return a + b',
      },
    ],
  };

  const templatePlan = {
    id: 3,
    plan_name: 'Delete Rows',
    group: '3',
    goal: 'Remove records matching a condition',
    code_template: {
      lines: ['DELETE FROM @@table@@', 'WHERE @@condition@@;'],
      changeable_areas: { table: ['students'], condition: ['grade < 60'] },
      changeable_areas_annotations: { table: 'Name of the table to delete from' },
      changeable_areas_colors: { table: '#ffe4a8', condition: '#ccebc5' },
    },
    plan_metadata: {
      description: 'Removes records permanently.',
      usage: 'Use when dropping rows by a condition.',
      instruction: 'Replace the table and the condition.',
    },
    questions: [],
  };

  test('Active Code produces an external-graded PL question tree', () => {
    const files = generatePL([activeCodePlan]);
    const base = `${Q}/add_numbers_q1`;

    expect(files[`${base}/question.html`]).toContain('<pl-file-editor');
    expect(files[`${base}/question.html`]).toContain('source-file-name="tests/initial_code.py"');
    expect(files[`${base}/question.html`]).toContain('<pl-external-grader-results>');

    const info = JSON.parse(files[`${base}/info.json`]);
    expect(info.type).toBe('v3');
    expect(info.gradingMethod).toBe('External');
    expect(info.externalGradingOptions.image).toBe('prairielearn/grader-python');

    // Autograder + starter + solution files.
    expect(files[`${base}/tests/test.py`]).toContain('class Test(PLTestCase):');
    expect(files[`${base}/tests/test.py`]).toContain('self.st.add(2, 3)');
    expect(files[`${base}/tests/initial_code.py`]).toContain('def add(a, b):');
    expect(files[`${base}/tests/ans.py`]).toContain('return a + b');

    // Student-defined name inferred from the test calls.
    expect(files[`${base}/server.py`]).toContain("'name': 'add'");
  });

  test('MCQ maps to pl-multiple-choice with correct/incorrect answers', () => {
    const plan = {
      id: 2,
      plan_name: 'Pick One',
      group: '1',
      questions: [
        {
          type: 'MCQ',
          stem: 'Which keyword deletes rows?',
          correct: 'DELETE',
          distractors: ['DROP', 'REMOVE'],
          feedback: ['DROP removes tables', 'Not a keyword'],
        },
      ],
    };
    const files = generatePL([plan]);
    const html = files[`${Q}/pick_one_q1/question.html`];

    expect(html).toContain('<pl-multiple-choice answers-name="answer">');
    expect(html).toContain('<pl-answer correct="true" feedback="Correct!">DELETE</pl-answer>');
    expect(html).toContain('DROP</pl-answer>');
    // Internal (non-external) grading -> no externalGradingOptions.
    const info = JSON.parse(files[`${Q}/pick_one_q1/info.json`]);
    expect(info.gradingMethod).toBeUndefined();
  });

  test('Fill in the Blank writes correct_answers to server.py and blanks the code', () => {
    const plan = {
      ...templatePlan,
      questions: [
        {
          type: 'Fill in the Blank',
          stem: 'Fill in the table name',
          area: 'table',
          correct: 'students',
        },
      ],
    };
    const files = generatePL([plan]);
    const base = `${Q}/delete_rows_q1`;

    expect(files[`${base}/question.html`]).toContain('____');
    expect(files[`${base}/question.html`]).toContain('WHERE grade &lt; 60;'); // other placeholder filled (HTML-escaped)
    expect(files[`${base}/question.html`]).toContain('<pl-string-input answers-name="blank"');
    // Whitespace-insensitive matching.
    expect(files[`${base}/question.html`]).toContain('remove-leading-trailing="true"');
    expect(files[`${base}/question.html`]).toContain('remove-spaces="true"');
    expect(files[`${base}/server.py`]).toContain("data['correct_answers']['blank'] = \"students\"");
  });

  test('True/False shows the question feedback on the wrong option', () => {
    const plan = {
      id: 5,
      plan_name: 'Judge It',
      group: '1',
      questions: [
        {
          type: 'True/False',
          stem: 'DELETE removes tables.',
          label: 'False',
          feedback: 'DELETE removes rows; DROP removes tables.',
        },
      ],
    };
    const files = generatePL([plan]);
    const html = files[`${Q}/judge_it_q1/question.html`];

    expect(html).toContain(
      '<pl-answer correct="false" feedback="DELETE removes rows; DROP removes tables.">True</pl-answer>'
    );
    expect(html).toContain('<pl-answer correct="true" feedback="Correct!">False</pl-answer>');
  });

  test('Active Code handles variable checks and run-only test cases', () => {
    const plan = {
      id: 6,
      plan_name: 'Robust Code',
      group: '1',
      questions: [
        {
          type: 'Active Code',
          stem: 'Define total and report()',
          initialCode: 'total = 0',
          testCases: 'total -> 10\nreport()',
        },
      ],
    };
    const files = generatePL([plan]);
    const base = `${Q}/robust_code_q1`;

    // Name types inferred from the call shape.
    expect(files[`${base}/server.py`]).toContain("{'name': 'total', 'description': 'Student-defined total', 'type': 'variable'}");
    expect(files[`${base}/server.py`]).toContain("{'name': 'report', 'description': 'Student-defined report', 'type': 'function'}");

    const tests = files[`${base}/tests/test.py`];
    // Expected value evaluated inside the try block.
    expect(tests).toMatch(/try:\n\s+expected = 10\n\s+actual = self\.st\.total/);
    // Line without "->" becomes a runs-without-error check.
    expect(tests).toContain('self.st.report()');
    expect(tests).not.toContain('expected = \n');
  });

  test('Parsons maps to pl-order-blocks with correct order + distractors', () => {
    const plan = {
      id: 4,
      plan_name: 'Order It',
      group: '1',
      questions: [
        {
          type: 'Parsons Problem',
          stem: 'Order the code',
          blocks: [
            { text: 'DELETE FROM t', isDistractor: false },
            { text: 'WHERE x = 1', isDistractor: false },
            { text: 'WHERE COLUMN IS NULL', isDistractor: true },
          ],
          correctOrder: [0, 1],
        },
      ],
    };
    const files = generatePL([plan]);
    const html = files[`${Q}/order_it_q1/question.html`];

    expect(html).toContain('<pl-order-blocks answers-name="order" grading-method="ordered">');
    expect(html).toContain('<pl-answer correct="true">DELETE FROM t</pl-answer>');
    expect(html).toContain('<pl-answer correct="true">WHERE x = 1</pl-answer>');
    expect(html).toContain('<pl-answer correct="false">WHERE COLUMN IS NULL</pl-answer>');
  });

  test('question ids stay unique across plans and questions', () => {
    const files = generatePL([activeCodePlan]);
    const infoPaths = Object.keys(files).filter((p) => p.endsWith('info.json'));
    expect(infoPaths).toContain(`${Q}/add_numbers_q1/info.json`);
    // The round-trippable project file is always included.
    expect(files['plans.json']).toBeUndefined(); // generatePL returns questions only
  });

  test('plan pages render the code template as a styled card with colored areas', () => {
    const files = generatePL([templatePlan]);
    const html = files[`${Q}/delete_rows_page/question.html`];

    expect(html).toContain('class="pfp-code-template"');
    expect(html).toContain('Code Template');
    // Areas highlighted with the plan's own colors, annotation shown in legend.
    expect(html).toContain('background-color: #ffe4a8');
    expect(html).toContain('background-color: #ccebc5');
    expect(html).toContain('Name of the table to delete from');
    // Shared page stylesheet is embedded.
    expect(html).toContain('.pfp-code-template {');
    // No instructor TODO: metadata sections are all present.
    expect(html).not.toContain('Instructor TODO');
  });

  test('integrated pages get runnable editors, template cards, and an autograder', () => {
    const cached = {
      3: {
        context: {
          pre_explanation: 'A student grades scenario.',
          changeable_areas_mapping: { table: 'student_grades', condition: 'grade < 60' },
        },
      },
    };
    const files = generatePL([templatePlan], cached);
    const base = `${Q}/integrated_3_page`;
    const html = files[`${base}/question.html`];

    // LLM context used for the intro, so no TODO box.
    expect(html).toContain('A student grades scenario.');
    expect(html).not.toContain('Instructor TODO');

    // Template card per plan + a single combined runnable python window.
    expect(html).toContain('class="pfp-code-template"');
    expect(html).toContain('## Complete Example');
    expect(html).toContain('<pl-file-editor');
    expect(html).toContain('source-file-name="tests/integrated_example.py"');
    expect(html).toContain('ace-mode="ace/mode/python"');
    expect(html).toContain('<pl-external-grader-results>');
    expect(html.match(/<pl-file-editor/g)).toHaveLength(1);

    // Externally graded, with the mapped example code and a runner test.
    const info = JSON.parse(files[`${base}/info.json`]);
    expect(info.gradingMethod).toBe('External');
    const combined = files[`${base}/tests/integrated_example.py`];
    expect(combined).toContain('# --- Delete Rows ---');
    expect(combined).toContain('DELETE FROM student_grades');
    expect(combined).toContain('WHERE grade < 60;');
    expect(files[`${base}/tests/test.py`]).toContain('class Test(PLTestCase):');
    expect(files[`${base}/tests/test.py`]).toContain("['python3', 'integrated_example.py']");
  });

  test('entries are interleaved: integrated page, then each plan page followed by its questions', () => {
    const planA = {
      ...templatePlan,
      id: 10,
      plan_name: 'Plan A',
      order: '1',
      questions: [
        { type: 'MCQ', stem: 'a?', correct: 'x', distractors: ['y'] },
        { type: 'True/False', stem: 'b?', label: 'True' },
      ],
    };
    const planB = {
      ...templatePlan,
      id: 11,
      plan_name: 'Plan B',
      order: '2',
      questions: [{ type: 'MCQ', stem: 'c?', correct: 'x', distractors: ['y'] }],
    };
    // Input order deliberately reversed; the `order` field wins within a group.
    const files = generatePL([planB, planA]);

    const qids = Object.keys(files)
      .filter((p) => p.endsWith('/question.html'))
      .map((p) => p.replace(`${Q}/`, '').replace('/question.html', ''));
    expect(qids).toEqual([
      'integrated_3_page',
      'plan_a_page',
      'plan_a_q1',
      'plan_a_q2',
      'plan_b_page',
      'plan_b_q1',
      'instructor_guide',
    ]);
  });

  test('assessment zones follow the interleaved order, one zone per group', () => {
    const planA = {
      ...templatePlan,
      id: 10,
      plan_name: 'Plan A',
      order: '1',
      questions: [{ type: 'MCQ', stem: 'a?', correct: 'x', distractors: ['y'] }],
    };
    const planB = {
      ...templatePlan,
      id: 11,
      plan_name: 'Plan B',
      order: '2',
      questions: [{ type: 'MCQ', stem: 'c?', correct: 'x', distractors: ['y'] }],
    };
    const assessments = buildAssessments([planA, planB]);

    expect(assessments).toHaveLength(1);
    const { zones } = assessments[0];
    expect(zones).toHaveLength(1);
    expect(zones[0].title).toBe('Group 3');
    expect(zones[0].questions.map((q) => q.id)).toEqual([
      'pfp/assessment1/integrated_3_page',
      'pfp/assessment1/plan_a_page',
      'pfp/assessment1/plan_a_q1',
      'pfp/assessment1/plan_b_page',
      'pfp/assessment1/plan_b_q1',
    ]);
    // The instructor guide stays out of the student assessment.
    const allIds = zones.flatMap((z) => z.questions.map((q) => q.id));
    expect(allIds.some((id) => id.includes('instructor_guide'))).toBe(false);
  });

  test('integrated pages without LLM context show TODO boxes and a consistent fallback mapping', () => {
    const otherPlan = {
      ...templatePlan,
      id: 12,
      plan_name: 'Count Rows',
      code_template: {
        lines: ['SELECT COUNT(*) FROM @@table@@;'],
        // Different first value for the shared `table` area.
        changeable_areas: { table: ['products', 'students'] },
      },
    };
    const files = generatePL([templatePlan, otherPlan]);
    const html = files[`${Q}/integrated_3_page/question.html`];

    expect(html).toContain('class="pfp-instructor-todo"');
    expect(html).toContain('Instructor TODO');

    // Shared area names resolve to one value across the whole combined example
    // (first plan defining `table` wins).
    const combined = files[`${Q}/integrated_3_page/tests/integrated_example.py`];
    expect(combined).toContain('DELETE FROM students');
    expect(combined).toContain('SELECT COUNT(*) FROM students;');
    expect(combined).not.toContain('products');
  });

  test('test pages become their own zone with mixed question types', () => {
    const testPage = {
      id: 20,
      plan_name: 'Practice Exam',
      isTest: true,
      group: 'Tests',
      preamble: 'Practice everything you learned.',
      questions: [
        { type: 'MCQ', stem: 'q?', correct: 'x', distractors: ['y'] },
        {
          type: 'Open-Ended Code',
          stem: 'Write any program that prints a pattern.',
          initialCode: '# your code here',
          testCases: '',
        },
      ],
    };
    const files = generatePL([templatePlan, testPage]);
    const assessments = buildAssessments([templatePlan, testPage]);

    // Own zone, titled by the test name, after the plan-group zone.
    const { zones } = assessments[0];
    expect(zones.map((z) => z.title)).toEqual(['Group 3', 'Practice Exam']);
    expect(zones[1].questions.map((q) => q.id)).toEqual([
      'pfp/assessment1/practice_exam_page',
      'pfp/assessment1/practice_exam_q1',
      'pfp/assessment1/practice_exam_q2',
    ]);
    // Not linked to any plan group: no integrated page for it, topic is Exercises.
    const pageInfo = JSON.parse(files[`${Q}/practice_exam_page/info.json`]);
    expect(pageInfo.topic).toBe('Exercises');
    expect(Object.keys(files).some((p) => p.includes('integrated_tests'))).toBe(false);

    // The page shows the preamble.
    expect(files[`${Q}/practice_exam_page/question.html`]).toContain('Practice everything you learned.');

    // Open-ended question: run-only grader + manual review points.
    const q2 = zones[1].questions[2];
    expect(q2.manualPoints).toBe(1);
    const tests = files[`${Q}/practice_exam_q2/tests/test.py`];
    expect(tests).toContain("['python3', 'user_code.py']");
    expect(files[`${Q}/practice_exam_q2/question.html`]).toContain('<pl-file-editor');
    const qInfo = JSON.parse(files[`${Q}/practice_exam_q2/info.json`]);
    expect(qInfo.gradingMethod).toBe('External');
    expect(qInfo.topic).toBe('Exercises');
  });

  test('Open-Ended Code with test cases grades like Active Code', () => {
    const testPage = {
      id: 21,
      plan_name: 'Coding Drill',
      isTest: true,
      preamble: 'Drill.',
      questions: [
        {
          type: 'Open-Ended Code',
          stem: 'Write double(n).',
          initialCode: 'def double(n):\n    pass',
          testCases: 'double(2) -> 4',
        },
      ],
    };
    const files = generatePL([testPage]);
    const tests = files[`${Q}/coding_drill_q1/tests/test.py`];

    expect(tests).toContain('self.st.double(2)');
    expect(tests).toContain('expected = 4');
    expect(tests).not.toContain('subprocess');
  });

  test('the outline page is repurposed as an instructor guide outside the assessment', () => {
    const files = generatePL([templatePlan]);
    const base = `${Q}/instructor_guide`;
    const html = files[`${base}/question.html`];

    expect(html).toContain('# Instructor Guide');
    expect(html).toContain('class="pfp-instructor-todo"');
    expect(html).toContain('infoAssessment.json');
    expect(Object.keys(files).some((p) => p.includes('index_page'))).toBe(false);

    const info = JSON.parse(files[`${base}/info.json`]);
    expect(info.title).toBe('Instructor Guide');
  });
});

// Draft mode is a build-time flag read at module load, so the module is
// re-required with the config mocked.
describe('draft mode', () => {
  let draft;

  const placeholderPlan = {
    id: 20,
    plan_name: 'Filter Rows',
    group: '4',
    code_template: { lines: [], changeable_areas: {} },
    questions: [
      { type: 'MCQ', stem: 'Which clause filters rows?', correct: 'WHERE', distractors: ['ORDER BY'] },
      { type: 'Other', stem: 'A Parsons problem rebuilding the WHERE clause' },
    ],
  };

  beforeAll(() => {
    jest.resetModules();
    jest.doMock('../config', () => ({ DRAFT_MODE: true }));
    draft = require('./plConverter');
  });

  afterAll(() => {
    jest.dontMock('../config');
    jest.resetModules();
  });

  test('every generated question page carries a review box', () => {
    const files = draft.generatePL([placeholderPlan]);
    const html = files[`${Q}/filter_rows_q1/question.html`];

    expect(html).toContain('class="pfp-instructor-todo"');
    expect(html).toContain('has not been reviewed');
    // Type-specific hint, and the question itself is still there.
    expect(html).toContain('exactly one option is correct');
    expect(html).toContain('<pl-multiple-choice');
  });

  test('placeholder questions export as an empty question with only a TODO box', () => {
    const files = draft.generatePL([placeholderPlan]);
    const base = `${Q}/filter_rows_q2`;
    const html = files[`${base}/question.html`];

    expect(html).toContain('placeholder question');
    expect(html).toContain('A Parsons problem rebuilding the WHERE clause');
    expect(html).not.toContain('<pl-multiple-choice');
    // No duplicated review box on top of the placeholder's own TODO.
    expect(html.match(/class="pfp-instructor-todo"/g)).toHaveLength(1);
    expect(Object.keys(files).filter((p) => p.startsWith(`${base}/`)).sort()).toEqual([
      `${base}/info.json`,
      `${base}/question.html`,
    ]);
    expect(JSON.parse(files[`${base}/info.json`]).title).toBe('Filter Rows — Placeholder 2');
  });

  test('placeholders hold their slot in the assessment with manual points only', () => {
    const [{ zones }] = draft.buildAssessments([placeholderPlan]);
    const questions = zones[0].questions;

    expect(questions.map((q) => q.id)).toContain('pfp/assessment1/filter_rows_q2');
    const placeholder = questions.find((q) => q.id === 'pfp/assessment1/filter_rows_q2');
    expect(placeholder).toEqual({ id: 'pfp/assessment1/filter_rows_q2', manualPoints: 1 });
  });

  test('the instructor guide lists the placeholders', () => {
    const html = draft.generatePL([placeholderPlan])[`${Q}/instructor_guide/question.html`];

    expect(html).toContain('draft mode');
    expect(html).toContain('1 <strong>placeholder question</strong>');
    expect(html).toContain('Filter Rows &mdash; placeholder 2');
  });
});

describe('placeholders outside draft mode', () => {
  test('are still exported so the outline keeps its slots', () => {
    const plan = {
      id: 21,
      plan_name: 'Sort Rows',
      group: '5',
      code_template: { lines: [], changeable_areas: {} },
      questions: [{ type: 'Other', stem: 'Something about ORDER BY' }],
    };
    const html = generatePL([plan])[`${Q}/sort_rows_q1/question.html`];

    expect(html).toContain('placeholder question');
    // No draft review box, since draft mode is off.
    expect(html).not.toContain('has not been reviewed');
  });
});
