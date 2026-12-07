import {
  newHoliday, newDate, newRule, readHolidays, holidayRows, getHolidayError, describeHoliday,
  describeHolidayDates, upcomingHolidayDates, holidayOn,
} from './holidays';

const TODAY = '2026-11-01';
const date = from => newDate({ from });
const range = (from, to) => newDate({ from, to, isRange: true });
const roundTrip = holiday => readHolidays(holidayRows(holiday), TODAY);

// The example from the product meeting: closed Thanksgiving, Christmas and New Year, with one
// note for all three.
const holidaysNote = 'Closed for Thanksgiving, Christmas and New Year';
const everyYear = newHoliday({
  description: holidaysNote,
  yearly: true,
  dates: [date('2026-12-25'), date('2027-01-01')],
  rules: [newRule({ week: '4', day: 'Thursday', month: '11' })],
});

describe('holidayRows', () => {
  it('saves dates that repeat every year as one row per month, with the note on each', () => {
    expect(holidayRows(everyYear)).toEqual([
      {
        closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25', description: holidaysNote,
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '1', bymonthday: '1', description: holidaysNote,
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '11', byday: '4TH', description: holidaysNote,
      },
    ]);
  });

  it('splits a range that repeats every year at the end of each month', () => {
    expect(holidayRows(newHoliday({
      yearly: true, dates: [range('2026-12-30', '2027-01-02')],
    }))).toEqual([
      {
        closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '30,31',
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '1', bymonthday: '1,2',
      },
    ]);
  });

  it('saves dates for once as one-offs: closed, or one row per time range', () => {
    expect(holidayRows(newHoliday({
      description: 'Staff training',
      dates: [date('2026-12-02'), range('2026-12-24', '2026-12-26')],
    }))).toEqual([
      {
        closed: true, validFrom: '2026-12-02', validTo: '2026-12-02', description: 'Staff training',
      },
      {
        closed: true, validFrom: '2026-12-24', validTo: '2026-12-26', description: 'Staff training',
      },
    ]);
    expect(holidayRows(newHoliday({
      closed: false,
      hours: [{ opensAt: '09:00', closesAt: '12:00' }, { opensAt: '13:00', closesAt: '15:00' }],
      dates: [date('2026-12-31')],
    }))).toEqual([
      {
        closed: false,
        opensAt: '09:00',
        closesAt: '12:00',
        validFrom: '2026-12-31',
        validTo: '2026-12-31',
      },
      {
        closed: false,
        opensAt: '13:00',
        closesAt: '15:00',
        validFrom: '2026-12-31',
        validTo: '2026-12-31',
      },
    ]);
  });

  it('leaves the rules out of a holiday for once', () => {
    expect(holidayRows({ ...everyYear, yearly: false }).every(row => !row.freq)).toBe(true);
  });
});

describe('readHolidays', () => {
  it('reads the rows of one holiday back as one holiday', () => {
    expect(roundTrip(everyYear)).toEqual([everyYear]);
  });

  it('reads a range that repeats every year back as a range, from its next occurrence', () => {
    const christmasWeek = newHoliday({ yearly: true, dates: [range('2025-12-25', '2026-01-01')] });
    expect(roundTrip(christmasWeek)).toEqual([
      { ...christmasWeek, dates: [range('2026-12-25', '2027-01-01')] },
    ]);
  });

  it('keeps holidays with different notes, or different hours, apart', () => {
    const closedEve = newHoliday({ description: 'Christmas Eve', dates: [date('2026-12-24')] });
    const shortDays = newHoliday({
      closed: false,
      hours: [{ opensAt: '10:00', closesAt: '14:00' }],
      dates: [date('2026-11-27'), date('2026-12-31')],
    });
    const lateDay = newHoliday({
      closed: false,
      hours: [{ opensAt: '12:00', closesAt: '20:00' }],
      dates: [date('2026-12-30')],
    });
    const rows = [closedEve, shortDays, lateDay].flatMap(holidayRows);
    expect(readHolidays(rows, TODAY)).toEqual([closedEve, shortDays, lateDay]);
  });

  it('keeps what the form can\'t show as it is, to remove but not edit', () => {
    const rows = [
      {
        closed: true, freq: 'MONTHLY', byday: '-1FR', description: 'Staff training',
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25', validFrom: '2026-12-01',
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25', exdates: ['2027-12-25'],
      },
      {
        closed: true, weekday: 'Saturday', validFrom: '2026-12-01', validTo: '2026-12-31',
      },
    ];
    const holidays = readHolidays(rows, TODAY);
    expect(holidays.every(holiday => holiday.legacy)).toBe(true);
    expect(holidays.flatMap(holidayRows)).toEqual(rows);
    expect(holidays.map(describeHoliday)).toEqual([
      'The last Friday of every month (Staff training): Closed',
      'Every December 25. From Dec 1, 2026: Closed',
      'Every December 25. Open anyway Dec 25, 2027: Closed',
      'Dec 1 through Dec 31, 2026, on Saturdays: Closed',
    ]);
  });

  it('edits a closure every year that only skipped dates that have passed', () => {
    const [holiday] = readHolidays([{
      closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25', exdates: ['2025-12-25'],
    }], TODAY);
    expect(holiday).toEqual(newHoliday({ yearly: true, dates: [date('2026-12-25')] }));
  });

  it('shows February 29 every year in a year that has one', () => {
    expect(roundTrip(newHoliday({ yearly: true, dates: [date('2028-02-29')] }))[0].dates)
      .toEqual([date('2028-02-29')]);
  });
});

describe('getHolidayError', () => {
  it('asks for the dates, in order', () => {
    expect(getHolidayError(newHoliday({ dates: [] })).field).toBe('dates');
    expect(getHolidayError(newHoliday())).toMatchObject({ field: 'from', index: 0 });
    expect(getHolidayError(newHoliday({ dates: [date('2026-12-24'), range('2026-12-30', '')] })))
      .toEqual({ field: 'to', index: 1, message: 'Pick the last date' });
    expect(getHolidayError(newHoliday({ dates: [range('2026-12-30', '2026-12-01')] })).message)
      .toBe('The last date is before the first');
    // A year typed with a digit too many, which would compare as text before the first date.
    expect(getHolidayError(newHoliday({ dates: [range('2026-12-25', '20207-01-01')] })))
      .toEqual({ field: 'to', index: 0, message: 'Check the date: the year has 4 digits' });
    expect(getHolidayError(newHoliday({ dates: [date('20207-01-01')] })).field).toBe('from');
    expect(getHolidayError(newHoliday({
      yearly: true, dates: [range('2026-12-30', '2027-12-30')],
    })).message).toBe('Dates that repeat every year can’t run longer than a year');
  });

  it('accepts a holiday that moves without any dates', () => {
    expect(getHolidayError(newHoliday({ yearly: true, dates: [], rules: [newRule()] })))
      .toBeNull();
  });

  it('asks for the different hours', () => {
    const hours = list => newHoliday({ closed: false, hours: list, dates: [date('2026-12-24')] });
    expect(getHolidayError(hours([])).field).toBe('hours');
    expect(getHolidayError(hours([{ opensAt: '09:00', closesAt: '' }])).field).toBe('hours');
    expect(getHolidayError(hours([{ opensAt: '09:00', closesAt: '09:00' }])).message)
      .toBe('A time range opens and closes at the same time');
    expect(getHolidayError(hours([{ opensAt: '09:00', closesAt: '13:00' }]))).toBeNull();
  });
});

describe('describing holidays', () => {
  it('says when they fall', () => {
    expect(describeHolidayDates(everyYear))
      .toBe('Every year: Dec 25, Jan 1, and the 4th Thursday of November');
    expect(describeHolidayDates(newHoliday({
      dates: [date('2026-12-24'), range('2026-12-30', '2027-01-02')],
    }))).toBe('Dec 24, 2026 and Dec 30, 2026 through Jan 2, 2027');
    expect(describeHoliday(newHoliday({
      closed: false,
      hours: [{ opensAt: '10:00', closesAt: '14:00' }],
      dates: [date('2026-12-31')],
      description: 'New Year\'s Eve',
    }))).toBe('Dec 31, 2026 (New Year\'s Eve): 10AM to 2PM');
  });

  it('lists the next dates, joining dates in a row', () => {
    expect(upcomingHolidayDates(everyYear, TODAY)).toEqual([
      { from: '2026-11-26', to: '2026-11-26' },
      { from: '2026-12-25', to: '2026-12-25' },
      { from: '2027-01-01', to: '2027-01-01' },
      { from: '2027-11-25', to: '2027-11-25' },
    ]);
    expect(upcomingHolidayDates(newHoliday({
      yearly: true, dates: [range('2026-12-25', '2027-01-01')],
    }), TODAY, 2)).toEqual([
      { from: '2026-12-25', to: '2027-01-01' },
      { from: '2027-12-25', to: '2028-01-01' },
    ]);
  });

  it('says how a holiday falls on a date', () => {
    expect(holidayOn(everyYear, '2026-11-26')).toBe('yearly');
    expect(holidayOn(newHoliday({ dates: [date('2026-11-26')] }), '2026-11-26')).toBe('once');
    expect(holidayOn(everyYear, '2026-11-27')).toBeNull();
  });
});
