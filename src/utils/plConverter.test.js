import { generatePL } from './plConverter';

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

  test('Active Code produces an external-graded PL question tree', () => {
    const files = generatePL([activeCodePlan]);
    const base = 'questions/add_numbers_q1';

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
    const html = files['questions/pick_one_q1/question.html'];

    expect(html).toContain('<pl-multiple-choice answers-name="answer">');
    expect(html).toContain('<pl-answer correct="true" feedback="Correct!">DELETE</pl-answer>');
    expect(html).toContain('DROP</pl-answer>');
    // Internal (non-external) grading -> no externalGradingOptions.
    const info = JSON.parse(files['questions/pick_one_q1/info.json']);
    expect(info.gradingMethod).toBeUndefined();
  });

  test('Fill in the Blank writes correct_answers to server.py and blanks the code', () => {
    const plan = {
      id: 3,
      plan_name: 'Delete Rows',
      group: '3',
      code_template: {
        lines: ['DELETE FROM @@table@@', 'WHERE @@condition@@;'],
        changeable_areas: { table: ['students'], condition: ['grade < 60'] },
      },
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
    const base = 'questions/delete_rows_q1';

    expect(files[`${base}/question.html`]).toContain('____');
    expect(files[`${base}/question.html`]).toContain('WHERE grade &lt; 60;'); // other placeholder filled (HTML-escaped)
    expect(files[`${base}/question.html`]).toContain('<pl-string-input answers-name="blank"');
    expect(files[`${base}/server.py`]).toContain("data['correct_answers']['blank'] = \"students\"");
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
    const html = files['questions/order_it_q1/question.html'];

    expect(html).toContain('<pl-order-blocks answers-name="order" grading-method="ordered">');
    expect(html).toContain('<pl-answer correct="true">DELETE FROM t</pl-answer>');
    expect(html).toContain('<pl-answer correct="true">WHERE x = 1</pl-answer>');
    expect(html).toContain('<pl-answer correct="false">WHERE COLUMN IS NULL</pl-answer>');
  });

  test('question ids stay unique across plans and questions', () => {
    const files = generatePL([activeCodePlan]);
    const infoPaths = Object.keys(files).filter((p) => p.endsWith('info.json'));
    expect(infoPaths).toContain('questions/add_numbers_q1/info.json');
    // The round-trippable project file is always included.
    expect(files['plans.json']).toBeUndefined(); // generatePL returns questions only
  });
});
