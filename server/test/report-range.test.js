import { expect, it } from 'vitest';
import { reportRange } from '../src/report-range.js';

it.each([
  ['daily', '2024-02-29', '2024-02-29', '2024-02-29'],
  ['month-to-date', '2024-02-29', '2024-02-01', '2024-02-29'],
  ['month-to-date', '2026-01-01', '2026-01-01', '2026-01-01'],
  ['monthly', '2026-01-15', '2025-12-01', '2025-12-31'],
  ['monthly', '2024-03-01', '2024-02-01', '2024-02-29'],
  ['monthly', '2025-03-31', '2025-02-01', '2025-02-28'],
  ['monthly', '1900-03-01', '1900-02-01', '1900-02-28'],
  ['monthly', '2000-03-01', '2000-02-01', '2000-02-29'],
  ['monthly', '2026-05-31', '2026-04-01', '2026-04-30']
])('%s range for %s', (type, date, start, end) => {
  expect(reportRange(type, date)).toEqual({ start, end });
});
