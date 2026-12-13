// Holidays & exceptions: days a service doesn't follow its regular hours. One holiday is one
// entry in the editor with one note, such as "Closed Thanksgiving, Christmas and New Year":
// - it's closed, or open with different hours;
// - on one or more dates or ranges of dates;
// - for those dates only, or (closed only) every month or year. Monthly closures can name
//   calendar days or numbered weekdays; yearly closures can name moving holidays.
// A holiday is saved as several rows with the same note (description): one-offs for its dates
// (closed, or one row per time range), or for every year one YEARLY closure row per month of
// its dates plus one per weekday of a month. Monthly closures use MONTHLY rows the same way.
// readHolidays groups the rows back by note and recurrence.
//
// Rows the editor can't show this way, made with the form before (recurrences with selected
// months, start and end dates or "open anyway" dates, or one-offs limited to a weekday),
// are read as
// legacy holidays: kept as they are, described, and removable, but not editable.
import moment from 'moment';
import { DAYS } from '../../../../Constants';
import {
  addDays, isOneOff, isRecurringClosure, closesOn, coversDate,
} from './scheduleRules';

const BYDAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

export const MONTHS = moment.months();

// The weeks of the month a holiday that moves can fall on.
export const NTH_OPTIONS = [
  { value: '1', label: '1st' },
  { value: '2', label: '2nd' },
  { value: '3', label: '3rd' },
  { value: '4', label: '4th' },
  { value: '5', label: '5th' },
  { value: '-1', label: 'last' },
];

// The most days each month has, February 29 included.
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// One date (`to` empty) or a range of dates, YYYY-MM-DD. `isRange` says which the editor shows,
// since a range is still a range while its last date is being picked.
export const newDate = (changes = {}) => ({
  from: '', to: '', isRange: false, ...changes,
});

// A weekday of a month, every year: { week: '4', day: 'Thursday', month: '11' }.
export const newRule = (changes = {}) => ({
  week: '4', day: 'Thursday', month: '11', ...changes,
});

export const newMonthlyDate = (changes = {}) => ({ from: '', to: '', ...changes });

export const newHoliday = (changes = {}) => ({
  description: '',
  closed: true,
  hours: [],
  yearly: false,
  monthly: false,
  dates: [newDate()],
  rules: [],
  monthlyDates: [],
  monthlyRules: [],
  ...changes,
});

const joinWithAnd = (items) => {
  if (items.length <= 2) return items.join(' and ');
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
};

const formatDate = (date, withYear = true) =>
  moment(date).format(withYear ? 'MMM D, YYYY' : 'MMM D');

const formatTime = (time) => {
  const m = moment(time, 'HH:mm');
  if (!m.isValid()) return '';
  return m.minutes() ? m.format('h:mmA') : m.format('hA');
};

const nth = (n) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suffix}`;
};

const weekLabel = week => (NTH_OPTIONS.find(option => option.value === String(week)) ||
  { label: nth(Number(week)) }).label;

// An editor row (camelCase, weekday as a day name) as the API row scheduleRules.js reads.
const toApiRow = row => ({
  ...row,
  weekday: row.weekday ? DAYS.indexOf(row.weekday) + 1 : null,
  opens_at: row.opensAt,
  closes_at: row.closesAt,
  valid_from: row.validFrom || null,
  valid_to: row.validTo || null,
});

const withoutEmpty = row => Object.keys(row).reduce((kept, key) => (
  row[key] == null ? kept : { ...kept, [key]: row[key] }
), {});

// What a saved row holds, without the API's ids and timestamps.
const ROW_FIELDS = ['closed', 'opensAt', 'closesAt', 'weekday', 'freq', 'interval', 'byday',
  'bymonthday', 'bymonth', 'validFrom', 'validTo', 'exdates', 'description', 'occasion'];
const cleanRow = row => withoutEmpty(ROW_FIELDS.reduce((kept, key) => ({
  ...kept, [key]: row[key] === '' ? null : row[key],
}), {}));

const monthDayOf = date => [Number(date.slice(5, 7)), Number(date.slice(8, 10))];

const isRealDate = (year, month, day) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const toIso = (year, month, day) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

// The first `month`/`day` on or after `today`, in a year that has it (February 29).
function nextOccurrence(month, day, today) {
  for (let year = Number(today.slice(0, 4)); year < Number(today.slice(0, 4)) + 9; year += 1) {
    const date = toIso(year, month, day);
    if (isRealDate(year, month, day) && date >= today) return date;
  }
  return toIso(Number(today.slice(0, 4)), month, day);
}

// A yearly closure row the editor can show: every year, in one month, on some days of it or
// on one weekday of it, with no start, end or "open anyway" dates still to come.
function isEditableYearly(row, today) {
  if (row.freq !== 'YEARLY' || (row.interval || 1) > 1 || row.validFrom || row.validTo) {
    return false;
  }
  if ((row.exdates || []).some(date => date.slice(0, 10) >= today)) return false;
  if (!/^(1[0-2]|[1-9])$/.test(String(row.bymonth || ''))) return false;
  const month = Number(row.bymonth);
  if (row.bymonthday && !row.byday) {
    return String(row.bymonthday).split(',').map(Number)
      .every(day => day >= 1 && day <= DAYS_IN_MONTH[month - 1]);
  }
  return !row.bymonthday && /^(-1|[1-5])(MO|TU|WE|TH|FR|SA|SU)$/.test(row.byday || '');
}

// Monthly rows with bounds, exceptions or selected months still use the old form's semantics.
function isEditableMonthly(row, today) {
  if (row.freq !== 'MONTHLY' || (row.interval || 1) > 1 || row.validFrom || row.validTo ||
    row.bymonth || row.weekday || (row.exdates || []).some(date => date.slice(0, 10) >= today)) {
    return false;
  }
  if (row.bymonthday && !row.byday) {
    return String(row.bymonthday).split(',').every(day =>
      /^(?:[1-9]|[12]\d|3[01])$/.test(day));
  }
  return !row.bymonthday && String(row.byday || '').split(',').every(day =>
    /^(-1|[1-5])(MO|TU|WE|TH|FR|SA|SU)$/.test(day));
}

function monthlyDates(days) {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const ranges = [];
  sorted.forEach((day) => {
    const last = ranges[ranges.length - 1];
    if (last && Number(last.to) + 1 === day) last.to = String(day);
    else ranges.push(newMonthlyDate({ from: String(day), to: String(day) }));
  });
  return ranges;
}

// Days of the year (as month and day) to date items: runs of days in a row, a run carrying on
// from December 31 into January 1, each from its next occurrence on or after `today`.
function yearlyDates(monthDays, today) {
  const index = ([month, day]) => DAYS_IN_MONTH.slice(0, month - 1).reduce((a, b) => a + b, 0) +
    (day - 1);
  const byIndex = new Map(monthDays.map(monthDay => [index(monthDay), monthDay]));
  const indices = [...byIndex.keys()].sort((a, b) => a - b);
  const runs = [];
  indices.forEach((i) => {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i);
    else runs.push([i]);
  });
  const lastDay = 365;
  if (runs.length > 1 && runs[0][0] === 0 &&
    runs[runs.length - 1][runs[runs.length - 1].length - 1] === lastDay) {
    runs[0] = [...runs.pop(), ...runs[0]];
  }
  return runs.map((run) => {
    const from = nextOccurrence(...byIndex.get(run[0]), today);
    if (run.length === 1) return newDate({ from });
    const [month, day] = byIndex.get(run[run.length - 1]);
    return newDate({ from, to: nextOccurrence(month, day, addDays(from, 1)), isRange: true });
  }).sort((a, b) => a.from.localeCompare(b.from));
}

const hoursKey = hours => JSON.stringify(hours.map(({ opensAt, closesAt }) => [opensAt, closesAt]));
const byOpening = (a, b) => (a.opensAt || '99:99').localeCompare(b.opensAt || '99:99');

// Reads holidays out of rows that are one-offs or recurring closures (editor rows), with dates
// shown from `today` (YYYY-MM-DD) on. Rows with the same note and the same kind (closed, closed
// every year, or open with the same hours) make one holiday.
export function readHolidays(rows, today) {
  const groups = new Map();
  const legacy = [];
  const group = (key, make) => {
    if (!groups.has(key)) groups.set(key, make());
    return groups.get(key);
  };

  // One-offs open with different hours are one row per time range: gather each date's hours.
  const openDates = new Map();
  rows.forEach((row) => {
    const api = toApiRow(row);
    const description = (row.description ||
      (row.occasion && !['COVID19', 'CLOSURE'].includes(row.occasion) ? row.occasion : '')).trim();
    if (isRecurringClosure(api)) {
      if (row.occasion && row.occasion !== 'COVID19') {
        legacy.push({ legacy: true, description, rows: [cleanRow(row)] });
        return;
      }
      if (row.freq === 'MONTHLY' && isEditableMonthly(row, today)) {
        const holiday = group(`monthly|${description}`, () => ({
          ...newHoliday({ description, monthly: true, dates: [] }), monthDays: [],
        }));
        if (row.byday) {
          String(row.byday).split(',').forEach((part) => {
            const [, week, code] = part.match(/^(-?\d)([A-Z]{2})$/);
            holiday.monthlyRules.push(newRule({
              week, day: DAYS[BYDAY_CODES.indexOf(code)],
            }));
          });
        } else {
          holiday.monthDays.push(...String(row.bymonthday).split(',').map(Number));
        }
        return;
      }
      if (!isEditableYearly(row, today)) {
        legacy.push({ legacy: true, description, rows: [cleanRow(row)] });
        return;
      }
      const holiday = group(`yearly|${description}`, () => ({
        ...newHoliday({ description, yearly: true, dates: [] }), monthDays: [],
      }));
      if (row.byday) {
        const [, week, code] = row.byday.match(/^(-?\d)([A-Z]{2})$/);
        holiday.rules.push(newRule({
          week, day: DAYS[BYDAY_CODES.indexOf(code)], month: String(row.bymonth),
        }));
      } else {
        String(row.bymonthday).split(',').forEach((day) => {
          holiday.monthDays.push([Number(row.bymonth), Number(day)]);
        });
      }
      return;
    }
    if (!isOneOff(api)) return;
    if (row.weekday) {
      legacy.push({ legacy: true, description, rows: [cleanRow(row)] });
      return;
    }
    const to = row.validTo && row.validTo !== row.validFrom ? row.validTo : '';
    const date = newDate({ from: row.validFrom, to, isRange: !!to });
    if (row.closed) {
      group(`once|closed|${description}`, () => newHoliday({ description, dates: [] }))
        .dates.push(date);
      return;
    }
    const key = `${description}|${row.validFrom}|${to}`;
    const entry = openDates.get(key) || { description, date, hours: [] };
    entry.hours.push({ opensAt: row.opensAt, closesAt: row.closesAt });
    openDates.set(key, entry);
  });
  openDates.forEach(({ description, date, hours }) => {
    const sorted = [...hours].sort(byOpening);
    group(`once|${hoursKey(sorted)}|${description}`, () => newHoliday({
      description, closed: false, hours: sorted, dates: [],
    })).dates.push(date);
  });

  const holidays = [...groups.values()].map(({ monthDays, ...holiday }) => {
    const dates = monthDays && holiday.yearly ? yearlyDates(monthDays, today) : holiday.dates;
    const unique = dates.filter((date, i) => dates.findIndex(other =>
      other.from === date.from && other.to === date.to) === i);
    return {
      ...holiday,
      dates: unique.sort((a, b) => a.from.localeCompare(b.from)),
      monthlyDates: holiday.monthly ? monthlyDates(monthDays) : holiday.monthlyDates,
      monthlyRules: holiday.monthly
        ? holiday.monthlyRules.filter((rule, i) => holiday.monthlyRules.findIndex(other =>
          other.week === rule.week && other.day === rule.day) === i)
        : holiday.monthlyRules,
    };
  });
  return [...holidays, ...legacy];
}

// The days of the year a date item covers, as [month, day], up to a year of them.
function monthDaysOf({ from, to, isRange }) {
  const last = isRange && to ? to : from;
  const days = [];
  for (let date = from; date <= last && days.length < 366; date = addDays(date, 1)) {
    days.push(monthDayOf(date));
  }
  return days;
}

// The rows to save for a holiday (editor rows).
export function holidayRows(holiday) {
  if (holiday.legacy) return holiday.rows;
  const description = holiday.description.trim() || null;
  const dates = holiday.dates.filter(date => date.from);
  if (holiday.monthly) {
    const days = [...new Set(holiday.monthlyDates.flatMap(({ from, to }) => {
      const first = Number(from);
      const last = Number(to || from);
      return Array.from({ length: (last - first) + 1 }, (_, i) => first + i);
    }))].sort((a, b) => a - b);
    return [
      ...(days.length ? [withoutEmpty({
        closed: true, freq: 'MONTHLY', bymonthday: days.join(','), description,
      })] : []),
      ...holiday.monthlyRules.map(rule => withoutEmpty({
        closed: true,
        freq: 'MONTHLY',
        byday: `${rule.week}${BYDAY_CODES[DAYS.indexOf(rule.day)]}`,
        description,
      })),
    ];
  }
  if (holiday.yearly) {
    const daysByMonth = new Map();
    dates.flatMap(monthDaysOf).forEach(([month, day]) => {
      daysByMonth.set(month, new Set([...(daysByMonth.get(month) || []), day]));
    });
    return [
      // In the order of the dates, so December 25 to January 1 reads that way round.
      ...[...daysByMonth.keys()].map(month => withoutEmpty({
        closed: true,
        freq: 'YEARLY',
        bymonth: String(month),
        bymonthday: [...daysByMonth.get(month)].sort((a, b) => a - b).join(','),
        description,
      })),
      ...holiday.rules.map(rule => withoutEmpty({
        closed: true,
        freq: 'YEARLY',
        bymonth: String(rule.month),
        byday: `${rule.week}${BYDAY_CODES[DAYS.indexOf(rule.day)]}`,
        description,
      })),
    ];
  }
  return dates.flatMap((date) => {
    const span = {
      validFrom: date.from,
      validTo: date.isRange && date.to ? date.to : date.from,
      description,
    };
    if (holiday.closed) return [withoutEmpty({ closed: true, ...span })];
    return holiday.hours.map(({ opensAt, closesAt }) => withoutEmpty({
      closed: false, opensAt, closesAt, ...span,
    }));
  });
}

// A whole YYYY-MM-DD date. A date input can hold a year of five digits or more ("20207"), which
// would compare as text before a real one.
const isWholeDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  isRealDate(Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10)));

// Why a holiday can't be saved yet: { field, index, message } or null. `field` is what to fix:
// 'dates', 'from' or 'to' (of date `index`), or 'hours'.
export function getHolidayError(holiday) {
  if (holiday.legacy) return null;
  if (holiday.monthly) {
    if (!holiday.closed) return { field: 'dates', message: 'Only closures can repeat every month' };
    if (!holiday.monthlyDates.length && !holiday.monthlyRules.length) {
      return { field: 'dates', message: 'Add a day or weekday' };
    }
    for (let index = 0; index < holiday.monthlyDates.length; index += 1) {
      const { from, to } = holiday.monthlyDates[index];
      if (!/^(?:[1-9]|[12]\d|3[01])$/.test(String(from))) {
        return { field: 'monthlyFrom', index, message: 'Pick a day from 1 to 31' };
      }
      if (to && (!/^(?:[1-9]|[12]\d|3[01])$/.test(String(to)) || Number(to) < Number(from))) {
        return { field: 'monthlyTo', index, message: 'Pick a last day from the first day to 31' };
      }
    }
    return null;
  }
  if (!holiday.dates.length && !(holiday.yearly && holiday.rules.length)) {
    return { field: 'dates', message: 'Add a date' };
  }
  for (let index = 0; index < holiday.dates.length; index += 1) {
    const { from, to, isRange } = holiday.dates[index];
    if (!from) return { field: 'from', index, message: 'Pick a date' };
    if (!isWholeDate(from)) {
      return { field: 'from', index, message: 'Check the date: the year has 4 digits' };
    }
    if (isRange && !to) return { field: 'to', index, message: 'Pick the last date' };
    if (isRange && !isWholeDate(to)) {
      return { field: 'to', index, message: 'Check the date: the year has 4 digits' };
    }
    if (isRange && to < from) {
      return { field: 'to', index, message: 'The last date is before the first' };
    }
    if (holiday.yearly && isRange && to >= addDays(from, 365)) {
      return {
        field: 'to', index, message: 'Dates that repeat every year can’t run longer than a year',
      };
    }
  }
  if (!holiday.closed) {
    if (!holiday.hours.length ||
      !holiday.hours.every(({ opensAt, closesAt }) => opensAt && closesAt)) {
      return { field: 'hours', message: 'Please enter From & To hours' };
    }
    if (holiday.hours.some(({ opensAt, closesAt }) => opensAt === closesAt)) {
      return { field: 'hours', message: 'A time range opens and closes at the same time' };
    }
  }
  return null;
}

export const isHolidayValid = holiday => !getHolidayError(holiday);

// "Dec 25, 2026", "Dec 24 through Dec 26, 2026", "Dec 25, 2026 through Jan 1, 2027".
function describeDate({ from, to, isRange }) {
  if (!from) return '';
  if (!isRange || !to || to === from) return formatDate(from);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${formatDate(from, !sameYear)} through ${formatDate(to)}`;
}

// "Dec 25", "Dec 25 through Jan 1", for dates every year.
function describeYearlyDate({ from, to, isRange }) {
  if (!from) return '';
  if (!isRange || !to || to === from) return formatDate(from, false);
  return `${formatDate(from, false)} through ${formatDate(to, false)}`;
}

const describeRule = ({ week, day, month }) =>
  `the ${weekLabel(week)} ${day} of ${MONTHS[Number(month) - 1]}`;

const describeMonthDays = monthDays => joinWithAnd(String(monthDays).split(',').map(Number)
  .map(day => (day > 0 ? nth(day) : `${day === -1 ? '' : `${nth(-day)} to `}last day`)));

// A row made with the form before, in words: "The last Friday of every month", "Every December
// 25. From Dec 1, 2026. Open anyway Dec 25, 2026", "Dec 1 through Dec 31, 2026, on Saturdays".
function describeLegacyRow(row) {
  if (!row.freq) {
    const dates = describeDate({ from: row.validFrom, to: row.validTo, isRange: true });
    return row.weekday ? `${dates}, on ${row.weekday}s` : dates;
  }
  const months = joinWithAnd(String(row.bymonth || '').split(',').filter(Boolean)
    .map(month => MONTHS[Number(month) - 1]));
  const allDays = String(row.bymonthday || '').split(',').length === 31;
  const weekdays = joinWithAnd(String(row.byday || '').split(',').filter(Boolean).map((part) => {
    const [, week, code] = part.match(/^(-?\d)?([A-Z]{2})$/) || [];
    const day = DAYS[BYDAY_CODES.indexOf(code)];
    return week ? `${weekLabel(week)} ${day}` : day;
  }));
  const interval = row.interval > 1 ? `, every ${nth(row.interval)} time` : '';
  let rule;
  if (row.freq === 'YEARLY') {
    if (row.byday && row.bymonthday) {
      const days = String(row.bymonthday).split(',').map(Number);
      const first = Math.min(...days);
      const last = Math.max(...days);
      const span = last - first;
      const dates = days.length === span + 1
        ? `${first}${first === last ? '' : `–${last}`}` : days.join(', ');
      const namedWeekdays = /^[A-Z]{2}$/.test(row.byday) ? `${weekdays}s` : weekdays;
      rule = `${namedWeekdays} on ${months} ${dates}, every year`;
    } else if (allDays) rule = `All of ${months}, every year`;
    else if (row.byday) rule = `Every ${weekdays} of ${months}`;
    else rule = `Every ${months} ${String(row.bymonthday).split(',').join(', ')}`;
  } else if (row.freq === 'MONTHLY') {
    rule = row.byday
      ? `The ${weekdays} of every month`
      : `The ${describeMonthDays(row.bymonthday)} of every month`;
    if (months) rule += ` in ${months}`;
  } else {
    rule = `Every ${weekdays || row.weekday}`;
  }
  const from = row.validFrom ? `From ${formatDate(row.validFrom)}` : '';
  const through = row.validTo ? `through ${formatDate(row.validTo)}` : '';
  const span = [from, through].filter(Boolean).join(' ');
  const skips = (row.exdates || []).length
    ? `Open anyway ${joinWithAnd(row.exdates.map(date => formatDate(date)))}`
    : '';
  return [`${rule}${interval}`, span && span[0].toUpperCase() + span.slice(1), skips]
    .filter(Boolean).join('. ');
}

// When a holiday falls: "Dec 25, 2026 and Jan 1, 2027", "Every year: Dec 25 through Jan 1 and
// the 4th Thursday of November".
export function describeHolidayDates(holiday) {
  if (holiday.legacy) return holiday.rows.map(describeLegacyRow).join('; ');
  if (holiday.monthly) {
    const ranges = holiday.monthlyDates.map(({ from, to }) =>
      (from === to || !to ? nth(Number(from)) : `${nth(Number(from))} through ${nth(Number(to))}`));
    const rules = holiday.monthlyRules.map(rule =>
      `the ${weekLabel(rule.week)} ${rule.day}`);
    return `Every month: ${joinWithAnd([...ranges, ...rules])}`;
  }
  if (holiday.yearly) {
    const parts = [
      ...holiday.dates.map(describeYearlyDate),
      ...holiday.rules.map(describeRule),
    ].filter(Boolean);
    return parts.length ? `Every year: ${joinWithAnd(parts)}` : '';
  }
  return joinWithAnd(holiday.dates.map(describeDate).filter(Boolean));
}

// "Closed", "10AM to 2PM, 4PM to 6PM".
export function describeHolidayTimes(holiday) {
  const closed = holiday.legacy ? holiday.rows.every(row => row.closed) : holiday.closed;
  if (closed) return 'Closed';
  const hours = holiday.legacy ? holiday.rows : holiday.hours;
  return hours
    .filter(({ opensAt, closesAt }) => opensAt && closesAt)
    .map(({ opensAt, closesAt }) => `${formatTime(opensAt)} to ${formatTime(closesAt)}`)
    .join(', ');
}

// The name to list a holiday by: its note, or what it does.
export const holidayName = holiday => holiday.description ||
  (describeHolidayTimes(holiday) === 'Closed' ? 'Closed' : 'Different hours');

// "Every year: Dec 25 through Jan 1 (Christmas and New Year): Closed".
export function describeHoliday(holiday) {
  const label = holiday.description ? ` (${holiday.description})` : '';
  return `${describeHolidayDates(holiday)}${label}: ${describeHolidayTimes(holiday)}`;
}

// Whether `holiday` replaces the regular hours on `date`, and how: 'once' for its one-off
// dates, 'yearly' for a closure that repeats monthly or yearly, or null.
export function holidayOn(holiday, date) {
  const rows = holidayRows(holiday).map(toApiRow);
  if (rows.some(row => coversDate(row, date))) return 'once';
  if (rows.some(row => closesOn(row, date))) return 'yearly';
  return null;
}

// The next `count` runs of dates a holiday falls on, from `today`, as { from, to } (`to` equal
// to `from` for a single date). Looks eight years ahead, so a February 29 still has some.
export function upcomingHolidayDates(holiday, today, count = 4) {
  const rows = holidayRows(holiday).map(toApiRow);
  const runs = [];
  for (let i = 0, date = today; i < 366 * 8; i += 1, date = addDays(date, 1)) {
    if (rows.some(row => coversDate(row, date) || closesOn(row, date))) {
      const last = runs[runs.length - 1];
      if (last && last.to === addDays(date, -1)) last.to = date;
      else if (runs.length === count) break;
      else runs.push({ from: date, to: date });
    }
  }
  return runs;
}
