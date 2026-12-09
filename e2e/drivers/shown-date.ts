const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October',
  'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Reads a date as a page shows it, with its weekday in full or in three letters ("Tue 8 Dec 2026", "Tuesday
 * 8 December 2026"), into a plain date ("2026-12-08"). The weekday is part of what is shown, so it must be the date's
 * own: a date with another weekday, or text that is not a date in either form, is returned unchanged, so that it
 * equals no plain date a spec expects.
 */
export function plainDate(shown: string): string {
  const parts = /^([A-Za-z]+) (\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(shown);
  if (!parts) return shown;
  const [, weekday = '', day = '', name = '', year = ''] = parts;
  const month = MONTHS.findIndex((m) => name === m || name === m.slice(0, 3));
  if (month < 0) return shown;
  const actual = WEEKDAYS[new Date(Date.UTC(Number(year), month, Number(day))).getUTCDay()] ?? '';
  if (weekday !== actual && weekday !== actual.slice(0, 3)) return shown;
  return `${year}-${String(month + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}
