import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Care, { DailyCare, Intake, pending } from './Care';
import { MealIdeas } from './MealPlan';
import { api, report, today } from './data';

vi.mock('./data', async original => ({ ...await original(), api: vi.fn(), report: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); });

const plan = { date: today(), revision: 1, intake: { protein: 55, vitaminC: 0 }, goals: { protein: 55, vitaminC: 60 },
  completed: ['Pills@08:00'], reminders: [{ time: '08:00', type: 'Pills' }, { time: '09:00', type: 'Water' }] };

it('only shows due reminders that have not been checked off', () => {
  expect(pending(plan, '08:59')).toEqual([]);
  expect(pending(plan, '09:00')).toEqual([plan.reminders[1]]);
  expect(pending(plan, '23:59')).toEqual([plan.reminders[1]]);
});

it('sends a generic alert once for a due time even when toggled again', async () => {
  const alerts = vi.fn();
  alerts.requestPermission = vi.fn().mockResolvedValue('granted');
  vi.stubGlobal('Notification', alerts);
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  api.mockResolvedValue({ ...plan, completed: [], reminders: [{ type: 'Pills', time }] });
  report.mockResolvedValue({ readings: [] });
  renderCare();
  fireEvent.click(await screen.findByText(/Enable browser/));
  fireEvent.click(await screen.findByText(/Turn off browser/));
  fireEvent.click(await screen.findByText(/Enable browser/));
  await screen.findByText(/Turn off browser/);
  expect(alerts).toHaveBeenCalledTimes(1);
  expect(alerts.mock.calls[0][1].body).toBe('Check your daily care plan.');
});

it('saves a recurring meal reminder and its daily check-off', async () => {
  api.mockResolvedValueOnce(plan).mockImplementation(async (_, options) => options.body);
  report.mockResolvedValue({ readings: [] });
  renderCare();
  fireEvent.change(await screen.findByLabelText('Reminder'), { target: { value: 'Balanced meal' } });
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '13:30' } });
  fireEvent.click(screen.getByText('Add'));
  fireEvent.click(await screen.findByRole('checkbox', { name: /Balanced meal/ }));
  await waitFor(() => expect(api.mock.lastCall[1].body.completed).toEqual(['Pills@08:00', 'Balanced meal@13:30']));
});

function renderCare() {
  render(<MemoryRouter initialEntries={['/care']}><Routes><Route element={<Care userId={1} />}>
    <Route path="/care" element={<DailyCare />} />
  </Route></Routes></MemoryRouter>);
}

it('distinguishes unlogged amounts from zero and replaces totals with decimal values', async () => {
  const save = vi.fn().mockResolvedValue(true);
  render(<Intake plan={plan} save={save} />);
  expect(screen.getByText(/Goal reached/)).toBeTruthy();
  expect(screen.getByText(/Below goal/)).toBeTruthy();
  expect(screen.getAllByText(/Not logged/)).toHaveLength(3);
  fireEvent.click(screen.getByText('Edit daily totals'));
  fireEvent.change(screen.getByLabelText('Protein (g)'), { target: { value: '12.5' } });
  fireEvent.click(screen.getByText('Save intake'));
  await screen.findByText('Edit daily totals');
  expect(save).toHaveBeenCalledWith({ intake: { protein: 12.5, vitaminC: 0 } });
});

it.each([40, 69, 250, 600])('pauses meal suggestions for %i', value => {
  render(<MealIdeas goals={{}} reading={{ slot: 'After lunch', value }} />);
  expect(screen.getByRole('alert').textContent).toContain('Check your current glucose');
  expect(screen.queryByText(/Next/)).toBeNull();
});

it('uses the after-meal ceiling and highlights lunch after breakfast', () => {
  const view = value => <MealIdeas goals={{ fasting: 95, afterMeal: 170 }} reading={{ slot: 'After breakfast', value }} />;
  const { rerender } = render(view(170));
  expect(screen.getByText(/Within your chosen/)).toBeTruthy();
  expect(screen.getByText('Next').parentElement.textContent).toContain('Lunch');
  rerender(view(171));
  expect(screen.getByText(/Above your chosen/)).toBeTruthy();
  expect(screen.getByText(/Green beans/)).toBeTruthy();
});
