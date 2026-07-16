import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AddPlanModal from './AddPlanModal';

describe('AddPlanModal', () => {
  const onSave = jest.fn();
  const onClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates a new plan with the entered fields', async () => {
    render(
      <AddPlanModal
        open
        onClose={onClose}
        onSave={onSave}
        availableGroups={['Iteration']}
        defaultGroup="Iteration"
      />
    );

    await userEvent.type(screen.getByLabelText(/Plan Name/i), 'New Plan');
    await userEvent.type(screen.getByLabelText(/Goal/i), 'Solve a task');
    await userEvent.type(screen.getByLabelText(/Group/i), 'Functions');
    await userEvent.type(screen.getByLabelText(/Description/i), 'Plan description');
    await userEvent.type(screen.getByLabelText(/Usage/i), 'Use this when needed');
    await userEvent.type(screen.getByLabelText(/Instruction/i), 'Swap in the correct values');
    await userEvent.type(screen.getByLabelText(/Starter Code Template/i), 'SELECT *\nFROM table');

    await userEvent.click(screen.getByRole('button', { name: /Create Plan/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        plan_name: 'New Plan',
        goal: 'Solve a task',
        group: 'Functions',
        isTest: false,
        plan_metadata: expect.objectContaining({
          description: 'Plan description',
          usage: 'Use this when needed',
          instruction: 'Swap in the correct values',
        }),
        code_template: expect.objectContaining({
          lines: ['SELECT *', 'FROM table'],
        }),
        questions: [],
      })
    );
    expect(onClose).toHaveBeenCalled();
  });
});