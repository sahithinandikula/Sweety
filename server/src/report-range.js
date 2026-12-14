// The caller validates the selected YYYY-MM-DD date before calculating a range.
export function reportRange(type, date) {
  const monthStart = date.slice(0, 7) + '-01';
  if (type === 'daily') return { start: date, end: date };
  if (type === 'month-to-date') return { start: monthStart, end: date };
  if (type !== 'monthly') throw new RangeError('Unknown report type.');
  const lastDay = new Date(monthStart + 'T00:00:00Z');
  lastDay.setUTCDate(0);
  const end = lastDay.toISOString().slice(0, 10);
  return { start: end.slice(0, 7) + '-01', end };
}
