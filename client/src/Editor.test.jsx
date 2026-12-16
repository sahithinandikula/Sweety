import React from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Editor from './Editor';
import { api } from './data';

vi.mock('./data', async importOriginal => ({ ...await importOriginal(), api: vi.fn() }));
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const initial = { date:'2024-02-29', slot:'Morning (fasting)' };
it.each([
  'Please enter a glucose value.',
  'Value must be between 40 and 600 mg/dl.',
  'Date cannot be in the future.',
  'You already have a Morning (fasting) reading for this date.',
  'You already have an After dinner reading for this date.',
  'You can add only 4 readings per day.'
])('displays the server validation message: %s', async message => {
  api.mockRejectedValue(new Error(message));
  render(<Editor initial={initial} onSaved={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByText('Save reading'));
  expect((await screen.findByRole('alert')).textContent).toBe(message);
});
it('keeps the slider, stepper and saved value in sync', async () => {
  api.mockResolvedValue({});
  const saved = vi.fn();
  render(<Editor initial={{ ...initial, id:1, value:90 }} onSaved={saved} onClose={vi.fn()} />);
  fireEvent.change(screen.getByRole('slider'), {target:{value:'110'}});
  fireEvent.click(screen.getByLabelText('Increase value'));
  expect(screen.getByLabelText('Glucose value (mg/dl)').value).toBe('111');
  fireEvent.click(screen.getByText('Save reading'));
  await waitFor(() => expect(saved).toHaveBeenCalledWith(initial.date, initial.slot));
  expect(api).toHaveBeenCalledWith('/readings/1', { method:'PUT', body:{ ...initial, value:'111' } });
});

it('retains the edited date and slot after a conflict and saves the corrected entry', async () => {
  api.mockRejectedValueOnce(new Error('You already have an After lunch reading for this date.'))
    .mockResolvedValueOnce({});
  const saved = vi.fn();
  render(<Editor initial={initial} onSaved={saved} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-03-01' } });
  fireEvent.change(screen.getByLabelText('Slot'), { target: { value: 'After lunch' } });
  fireEvent.change(screen.getByLabelText('Glucose value (mg/dl)'), { target: { value: '108' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save reading' }));
  await screen.findByRole('alert');
  expect(saved).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Date').value).toBe('2024-03-01');
  expect(screen.getByLabelText('Slot').value).toBe('After lunch');
  fireEvent.change(screen.getByLabelText('Slot'), { target: { value: 'After dinner' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save reading' }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith('2024-03-01', 'After dinner'));
  expect(api).toHaveBeenLastCalledWith('/readings', {
    method: 'POST', body: { date: '2024-03-01', slot: 'After dinner', value: '108' }
  });
});

it('lets the patient keep a reading or explicitly confirm deletion', async () => {
  api.mockResolvedValue(null);
  const saved = vi.fn();
  render(<Editor initial={{ ...initial, id: 5, value: 95 }} onSaved={saved} onClose={vi.fn()} />);
  fireEvent.click(screen.getByText('Delete…'));
  fireEvent.click(screen.getByText('Keep reading'));
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Delete…'));
  fireEvent.click(screen.getByRole('button', { name: 'Delete reading' }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith(initial.date, null));
  expect(api).toHaveBeenCalledTimes(1);
  expect(api).toHaveBeenCalledWith('/readings/5', { method: 'DELETE', body: undefined });
});
