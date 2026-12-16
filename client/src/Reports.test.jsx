import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Reports from './Reports';
import { report } from './data';

vi.mock('./data', async original => ({ ...await original(), report: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const date = '2024-02-29';
const daily = {
  range: { start: date, end: date },
  stats: { count: 1, average: '98.0', lowest: 98, highest: 98 },
  readings: [{ id: 1, date, slot: 'Morning (fasting)', value: 98 }]
};
const empty = {
  range: { start: '2024-01-01', end: '2024-01-31' },
  stats: { count: 0 }, readings: [], message: 'No readings recorded for this period yet.'
};

it('keeps the selected previous-month report when an earlier daily response arrives late', async () => {
  let finishDaily;
  report.mockImplementationOnce(() => new Promise(resolve => { finishDaily = resolve; }))
    .mockResolvedValueOnce(empty);
  render(<Reports date={date} onDate={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  await screen.findByText(empty.message);
  await act(async () => finishDaily(daily));
  expect(screen.getByText(empty.message)).toBeTruthy();
  expect(screen.queryByText('Average glucose')).toBeNull();
  expect(report.mock.calls.map(([type, selected]) => [type, selected])).toEqual([
    ['daily', date], ['monthly', date]
  ]);
});

it('retries a failed report and displays its reading and one-decimal average', async () => {
  report.mockRejectedValueOnce(new Error('Could not load report')).mockResolvedValueOnce(daily);
  render(<Reports date={date} onDate={vi.fn()} />);
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('98.0');
  expect(screen.getByText('Morning (fasting)')).toBeTruthy();
  expect(screen.getByText('1 reading')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});
