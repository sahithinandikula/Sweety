export const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];

export class ReadingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function duplicateSlot(slot) {
  const article = slot.startsWith('After') ? 'an' : 'a';
  return new ReadingError(409, `You already have ${article} ${slot} reading for this date.`);
}

export function isCalendarDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}

export function todayInZone(now, timeZone = 'Asia/Kolkata') {
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat('en', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
    });
  } catch (error) {
    if (error instanceof RangeError) throw new ReadingError(400, 'Enter a valid timezone.');
    throw error;
  }
  const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function validateReading(body, today) {
  const { date, slot, value } = body ?? {};
  if (!isCalendarDate(date)) throw new ReadingError(400, 'Enter a valid date in YYYY-MM-DD format.');
  if (date > today) throw new ReadingError(400, 'Date cannot be in the future.');
  if (!slots.includes(slot)) throw new ReadingError(400, 'Select a valid reading slot.');
  if (value == null || (typeof value === 'string' && !value.trim())) {
    throw new ReadingError(400, 'Please enter a glucose value.');
  }
  const number = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  if (!Number.isInteger(number) || number < 40 || number > 600) {
    throw new ReadingError(400, 'Value must be between 40 and 600 mg/dl.');
  }
  return { date, slot, value: number };
}
