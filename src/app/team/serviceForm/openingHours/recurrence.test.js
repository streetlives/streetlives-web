import {
  applySchedule, readSchedule, newAtom, groupAtoms, setCardDays, addRange,
  updateRange, removeRangeOnDay, updateCard, mergeCardRanges, describeCard,
  describeRepeat, describeWeeks, getCardError, describeConflicts, EMPTY_SCHEDULE,
  getCardErrors, setDayRanges, plainCardOn, dayCardOn, fillWeek, describeSchedule,
  upcomingDates, skipCardDate, nextRange, copyDay,
} from './recurrence';
import {
  newHoliday, newDate, newRule, describeHoliday,
} from './holidays';
import { DAYS } from '../../../../Constants';

const TODAY = '2026-11-01';
const WEEKDAYS = DAYS.slice(0, 5);
const christmas = newHoliday({
  description: 'Christmas Day', dates: [newDate({ from: '2026-12-25' })],
});
const atoms = (days, ranges, settings = {}) => days.flatMap(day => ranges
  .map(([opensAt, closesAt]) => newAtom({
    ...settings, day, opensAt, closesAt,
  })));
const summary = list => groupAtoms(list).map(card => describeCard(card));
const save = list => applySchedule({ ...EMPTY_SCHEDULE, atoms: list });
const read = rows => readSchedule(rows, TODAY);

describe('groupAtoms', () => {
  const lunchBreak = atoms(WEEKDAYS, [['09:00', '13:00'], ['14:00', '17:00']]);

  it('puts days with the same ranges on one card', () => {
    expect(summary(lunchBreak)).toEqual(['Weekdays: 9AM to 1PM, 2PM to 5PM']);
  });

  it('gives a day its own card once its ranges differ, and joins it again when they match', () => {
    const [card] = groupAtoms(lunchBreak);
    const fridayMorningOnly = removeRangeOnDay(lunchBreak, card, 1, 'Friday');
    expect(summary(fridayMorningOnly)).toEqual([
      'Mon–Thu: 9AM to 1PM, 2PM to 5PM',
      'Fri: 9AM to 1PM',
    ]);

    const fridayCard = groupAtoms(fridayMorningOnly)[1];
    const withAfternoon = addRange(fridayMorningOnly, fridayCard);
    const newRange = groupAtoms(withAfternoon)[1];
    const aligned = updateRange(withAfternoon, newRange, 1, {
      opensAt: '14:00', closesAt: '17:00',
    });
    expect(summary(aligned)).toEqual(['Weekdays: 9AM to 1PM, 2PM to 5PM']);
  });

  it('splits a range off when only it gets an end date, and joins it back without', () => {
    const [card] = groupAtoms(lunchBreak);
    const afternoons = groupAtoms(lunchBreak).flatMap(c => c.atoms)
      .filter(atom => atom.opensAt === '14:00');
    const ended = [
      ...lunchBreak.filter(atom => !afternoons.includes(atom)),
      ...afternoons.map(atom => ({ ...atom, validTo: '2026-11-30' })),
    ];
    expect(summary(ended)).toEqual([
      'Weekdays: 9AM to 1PM',
      'Weekdays: 2PM to 5PM. Through Nov 30, 2026',
    ]);
    const endedCard = groupAtoms(ended)[1];
    expect(summary(updateCard(ended, endedCard, { validTo: '' }))).toEqual(summary(card.atoms));
  });

  it('sets the days of a card', () => {
    const [card] = groupAtoms(atoms(['Monday'], [['09:00', '17:00']]));
    expect(summary(setCardDays(card.atoms, card, ['Monday', 'Saturday', 'Sunday'])))
      .toEqual(['Mon, Sat, and Sun: 9AM to 5PM']);
  });

  it('only accepts days of the month that exist', () => {
    const card = monthDays => groupAtoms([newAtom({ freq: 'MONTHLY', monthDays })])[0];
    ['0', '32', '-99'].forEach((monthDays) => {
      expect(getCardError(card(monthDays)))
        .toEqual({
          field: 'monthDays',
          message: 'Days of the month look like 1,15 or -1 for the last day',
        });
    });
    expect(getCardError(card('1,15,-1'))).toBeNull();
  });

  it('merges ranges that touch', () => {
    const touching = atoms(['Saturday'], [['09:00', '13:00'], ['13:00', '17:00']]);
    const [card] = groupAtoms(touching);
    expect(getCardError(card)).toEqual({
      field: 'ranges',
      message: '9AM to 1PM and 1PM to 5PM touch: make them one range, or leave a gap',
      canMerge: true,
    });
    expect(summary(mergeCardRanges(touching, card))).toEqual(['Sat: 9AM to 5PM']);
  });
});

describe('applySchedule and readSchedule', () => {
  it('keeps named recurring closures when editing regular opening hours', () => {
    const closures = [
      {
        closed: true,
        occasion: 'Christmas',
        freq: 'YEARLY',
        byday: 'SA',
        bymonth: '12',
        bymonthday: '26,27,28,29,30,31',
      },
      {
        closed: true,
        occasion: 'Christmas',
        freq: 'YEARLY',
        byday: 'SA',
        bymonth: '1',
        bymonthday: '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15',
      },
    ];
    const schedule = read([{
      weekday: 'Saturday',
      closed: false,
      opensAt: '10:00',
      closesAt: '12:00',
      occasion: 'COVID19',
    }, ...closures]);
    expect(applySchedule(schedule).slice(1)).toEqual(closures);
  });

  it('saves one row per day and range', () => {
    expect(save(atoms(['Monday'], [['09:00', '13:00'], ['14:00', '17:00']]))).toEqual([
      {
        closed: false,
        opensAt: '09:00',
        closesAt: '13:00',
        freq: 'WEEKLY',
        weekday: 'Monday',
        byday: 'MO',
      },
      {
        closed: false,
        opensAt: '14:00',
        closesAt: '17:00',
        freq: 'WEEKLY',
        weekday: 'Monday',
        byday: 'MO',
      },
    ]);
  });

  it('round-trips repeating hours and holidays', () => {
    const schedule = {
      atoms: [
        ...atoms(WEEKDAYS, [['09:00', '13:00'], ['14:00', '17:00']]),
        ...atoms(['Saturday'], [['10:00', '12:00']], {
          freq: 'MONTHLY', weeks: ['1', '3'], months: ['6', '7', '8'], exdates: ['2027-06-05'],
        }),
        ...atoms(['Sunday'], [['09:00', '17:00']], { interval: 2, validFrom: '2021-10-31' }),
        newAtom({ freq: 'MONTHLY', monthDays: '15', validTo: '2027-06-30' }),
        ...atoms(['Friday'], [['22:00', '02:00']]),
      ],
      holidays: [
        newHoliday({
          description: 'Thanksgiving, Christmas and New Year',
          yearly: true,
          dates: [newDate({ from: '2026-12-25', to: '2027-01-01', isRange: true })],
          rules: [newRule()],
        }),
        newHoliday({
          yearly: true,
          dates: [newDate({ from: '2027-08-01', to: '2027-08-31', isRange: true })],
        }),
        christmas,
      ],
    };
    const reread = read(save(schedule.atoms).concat(applySchedule({ ...schedule, atoms: [] })));
    expect(summary(reread.atoms)).toEqual(summary(schedule.atoms));
    expect(reread.holidays).toEqual(schedule.holidays);
  });

  it('joins overnight hours that were split at midnight', () => {
    expect(summary(read([
      { weekday: 'Monday', opensAt: '21:00', closesAt: '23:59' },
      { weekday: 'Tuesday', opensAt: '00:00', closesAt: '06:00' },
      ...DAYS.map(weekday => ({
        weekday, opensAt: '00:00', closesAt: '23:59', validTo: '2027-01-01',
      })),
    ]).atoms)).toEqual([
      'Every day: 12AM to 11:59PM. Through Jan 1, 2027',
      'Mon: 9PM to 6AM (next day)',
    ]);
  });

  it('leaves out what ended before today, and skipped dates that have passed', () => {
    const schedule = read([
      {
        weekday: 'Monday', opensAt: '09:00', closesAt: '17:00', validTo: '2026-10-31',
      },
      {
        weekday: 'Tuesday',
        opensAt: '09:00',
        closesAt: '17:00',
        exdates: ['2026-10-27', '2026-11-03'],
      },
      { closed: true, validFrom: '2026-10-12', validTo: '2026-10-12' },
      {
        closed: true, validFrom: '2026-12-25', validTo: '2026-12-25', description: 'Christmas Day',
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25', validTo: '2025-12-31',
      },
    ]);
    expect(summary(schedule.atoms)).toEqual(['Tue: 9AM to 5PM. Skips Nov 3']);
    expect(schedule.holidays.map(describeHoliday))
      .toEqual(['Dec 25, 2026 (Christmas Day): Closed']);
  });

  it('keeps an older closure limited to one weekday to that weekday', () => {
    const saturdaysInDecember = {
      closed: true, weekday: 'Saturday', validFrom: '2026-12-01', validTo: '2026-12-31',
    };
    const schedule = read([saturdaysInDecember]);
    expect(schedule.holidays.map(describeHoliday))
      .toEqual(['Dec 1 through Dec 31, 2026, on Saturdays: Closed']);
    expect(applySchedule(schedule)).toEqual([saturdaysInDecember]);
    expect(describeConflicts({
      ...schedule,
      holidays: [...schedule.holidays, newHoliday({
        closed: false,
        hours: [{ opensAt: '10:00', closesAt: '14:00' }],
        dates: [newDate({ from: '2026-12-02' })],
      })],
    }, TODAY)).toEqual([]);
  });

  it('leaves out past special hours that have no end date', () => {
    const schedule = read([
      { closed: true, validFrom: '2026-10-12' },
      { validFrom: '2026-10-31', opensAt: '10:00', closesAt: '14:00' },
      { validFrom: TODAY, opensAt: '10:00', closesAt: '14:00' },
    ]);
    expect(schedule.holidays.map(holiday => holiday.dates[0].from)).toEqual([TODAY]);
  });

  it('does not treat a whole-service closure as hours or holidays', () => {
    expect(read([{ closed: true }])).toEqual(EMPTY_SCHEDULE);
  });
});

describe('describeRepeat', () => {
  it('names the cadence', () => {
    const [weekly] = groupAtoms(atoms(WEEKDAYS, [['09:00', '17:00']]));
    expect(describeRepeat(weekly)).toBe('Weekdays');
    const [biweekly] = groupAtoms(atoms(['Sunday'], [['09:00', '17:00']], { interval: 2 }));
    expect(describeRepeat(biweekly)).toBe('Every other week on Sun');
    const [monthly] = groupAtoms(atoms(['Saturday'], [['09:00', '17:00']], {
      freq: 'MONTHLY', weeks: ['1', '3'],
    }));
    expect(describeRepeat(monthly)).toBe('1st and 3rd Sat of every month');
    const [summer] = groupAtoms(atoms(['Saturday'], [['09:00', '17:00']], {
      months: ['6', '7', '8'],
    }));
    expect(describeRepeat(summer)).toBe('Sat, in Jun–Aug');
  });

  it('says days and months in a row as one run through', () => {
    const repeat = (days, extra) =>
      describeRepeat(groupAtoms(atoms(days, [['09:00', '17:00']], extra))[0]);

    expect(repeat(['Monday', 'Tuesday', 'Wednesday', 'Friday'])).toBe('Mon–Wed and Fri');
    expect(repeat(['Monday', 'Tuesday', 'Thursday'])).toBe('Mon, Tue, and Thu');
    expect(repeat(['Tuesday', 'Wednesday', 'Thursday'], { interval: 2 }))
      .toBe('Every other week on Tue–Thu');
    expect(repeat(['Saturday'], { months: ['9', '10', '11', '12', '1', '2', '3', '4', '5', '6'] }))
      .toBe('Sat, in Sep–Jun');
    expect(repeat(['Saturday'], { months: ['12', '1', '3'] })).toBe('Sat, in Jan, Mar, and Dec');
    expect(repeat(['Saturday'], { months: ['1', '2', '7', '8', '9'] }))
      .toBe('Sat, in Jan, Feb, and Jul–Sep');
  });
});

describe('describeConflicts', () => {
  it('finds hours on different cards that overlap', () => {
    expect(describeConflicts({
      ...EMPTY_SCHEDULE,
      atoms: [
        ...atoms(['Saturday'], [['09:00', '17:00']]),
        ...atoms(['Saturday'], [['16:00', '20:00']], { freq: 'MONTHLY', weeks: ['1'] }),
      ],
    }, TODAY)).toEqual([
      'Sat: 9AM to 5PM and 1st Sat of every month: 4PM to 8PM overlap on Nov 7, 2026'
        + ' (and 11 more dates)',
    ]);
  });

  it('finds overnight hours running into the next morning', () => {
    expect(describeConflicts({
      ...EMPTY_SCHEDULE,
      atoms: atoms(['Friday', 'Saturday'], [['01:00', '05:00'], ['22:00', '02:00']]),
    }, TODAY)).toHaveLength(1);
  });

  it('accepts a lunch break and holidays', () => {
    expect(describeConflicts({
      atoms: atoms(WEEKDAYS, [['09:00', '13:00'], ['14:00', '17:00']]),
      holidays: [newHoliday({ yearly: true, dates: [newDate({ from: '2026-12-25' })] }), christmas],
    }, TODAY)).toEqual([]);
  });

  it('finds a date that is both closed and open in holidays', () => {
    expect(describeConflicts({
      ...EMPTY_SCHEDULE,
      holidays: [christmas, newHoliday({
        closed: false,
        hours: [{ opensAt: '10:00', closesAt: '14:00' }],
        dates: [newDate({ from: '2026-12-24', to: '2026-12-26', isRange: true })],
      })],
    }, TODAY)).toEqual(['Dec 25, 2026 is both closed and open in holidays & exceptions']);
  });
});

describe('describeWeeks', () => {
  it('names the weeks', () => {
    expect(describeWeeks('Friday', ['2', '1'])).toBe('1st and 2nd Fridays of the month');
    expect(describeWeeks('Monday', ['-1'])).toBe('Last Monday of the month');
  });
});

describe('setDayRanges', () => {
  const nineToFive = [{ opensAt: '09:00', closesAt: '17:00' }];
  const week = atoms(WEEKDAYS, [['09:00', '17:00']]);

  it('gives a day whose hours change its own card', () => {
    const changed = setDayRanges(week, 'Wednesday', [{ opensAt: '10:00', closesAt: '14:00' }]);
    expect(summary(changed)).toEqual(['Mon, Tue, Thu, and Fri: 9AM to 5PM', 'Wed: 10AM to 2PM']);
  });

  it('joins the card with the same hours when they match again', () => {
    const changed = setDayRanges(week, 'Wednesday', [{ opensAt: '10:00', closesAt: '14:00' }]);
    expect(summary(setDayRanges(changed, 'Wednesday', nineToFive)))
      .toEqual(['Weekdays: 9AM to 5PM']);
    expect(summary(setDayRanges(week, 'Saturday', nineToFive)))
      .toEqual(['Mon–Sat: 9AM to 5PM']);
  });

  it('closes a day with no ranges', () => {
    expect(summary(setDayRanges(week, 'Friday', [])))
      .toEqual(['Mon–Thu: 9AM to 5PM']);
  });

  it('keeps the skipped dates of the day\'s card', () => {
    const [card] = groupAtoms(week);
    const skipping = skipCardDate(week, card, '2026-11-11');
    const changed = setDayRanges(skipping, 'Wednesday', [{ opensAt: '10:00', closesAt: '14:00' }]);
    expect(plainCardOn(groupAtoms(changed), 'Wednesday').exdates).toEqual(['2026-11-11']);
  });

  it('keeps how a day repeats when its hours change', () => {
    const seasonal = atoms(['Monday', 'Tuesday'], [['09:00', '17:00']], { months: ['6', '7'] });
    const changed = setDayRanges(seasonal, 'Monday', [{ opensAt: '10:00', closesAt: '14:00' }]);
    expect(summary(changed)).toEqual([
      'Mon, in Jun and Jul: 10AM to 2PM',
      'Tue, in Jun and Jul: 9AM to 5PM',
    ]);
  });

  it('edits the weekly hours of a day that also has a pattern', () => {
    const firstSaturday = atoms(['Saturday'], [['18:00', '20:00']], {
      freq: 'MONTHLY', weeks: ['1'],
    });
    const saturdays = [...atoms(['Saturday'], [['09:00', '12:00']]), ...firstSaturday];
    const changed = setDayRanges(saturdays, 'Saturday', nineToFive);
    expect(summary(changed)).toEqual([
      'Sat: 9AM to 5PM',
      '1st Sat of every month: 6PM to 8PM',
    ]);
  });
});

describe('dayCardOn', () => {
  it('stays on a day whose repeat settings change', () => {
    const week = atoms(WEEKDAYS, [['09:00', '17:00']]);
    const [card] = groupAtoms(week);
    [
      { months: ['6'] },
      { interval: 2, validFrom: '2026-11-02' },
      { validTo: '2026-12-31' },
      { freq: 'MONTHLY', weeks: ['1'] },
    ].forEach((changes) => {
      const cards = groupAtoms(updateCard(week, card, changes));
      WEEKDAYS.forEach(day => expect(dayCardOn(cards, day).ranges).toEqual(card.ranges));
    });
  });
});

describe('fillWeek', () => {
  it('replaces the hours on every weekday, patterns included', () => {
    const week = [
      ...atoms(['Monday'], [['10:00', '14:00']], { interval: 2, validFrom: '2026-11-02' }),
      ...atoms(['Saturday'], [['10:00', '14:00']], { freq: 'MONTHLY', weeks: ['1'] }),
    ];
    expect(summary(fillWeek(week, WEEKDAYS, [{ opensAt: '09:00', closesAt: '17:00' }])))
      .toEqual(['Weekdays: 9AM to 5PM']);
    expect(fillWeek(week, [], [])).toEqual([]);
  });
});

describe('getCardErrors', () => {
  it('lists every problem with the field to fix', () => {
    const [card] = groupAtoms([newAtom({
      freq: 'MONTHLY', interval: 2, opensAt: '09:00', closesAt: '13:00',
    }), newAtom({
      freq: 'MONTHLY', interval: 2, opensAt: '12:00', closesAt: '17:00',
    })]);
    expect(getCardErrors(card).map(({ field }) => field))
      .toEqual(['weeks', 'days', 'validFrom', 'ranges']);
    expect(getCardError(card).field).toBe('weeks');
  });
});

describe('describeSchedule', () => {
  it('sums the schedule up in one line', () => {
    expect(describeSchedule({
      atoms: [
        ...atoms(WEEKDAYS, [['09:00', '17:00']]),
        ...atoms(['Saturday'], [['10:00', '14:00']], { freq: 'MONTHLY', weeks: ['1', '3'] }),
      ],
      holidays: [
        newHoliday({
          description: 'Thanksgiving', yearly: true, rules: [newRule()], dates: [],
        }),
        { ...christmas, description: '' },
      ],
    })).toBe('Open Weekdays 9AM–5PM and 1st and 3rd Sat of every month 10AM–2PM · ' +
      'Holidays & exceptions: Thanksgiving and Closed');
  });

  it('says when there are no regular hours', () => {
    expect(describeSchedule(EMPTY_SCHEDULE)).toBe('No regular hours');
  });
});

describe('upcomingDates', () => {
  it('lists the next dates a card falls on, with the ones it skips', () => {
    const [card] = groupAtoms(atoms(['Saturday'], [['10:00', '14:00']], {
      freq: 'MONTHLY', weeks: ['1', '3'], exdates: ['2026-11-21'],
    }));
    expect(upcomingDates(card, TODAY)).toEqual([
      { date: '2026-11-07', skipped: false },
      { date: '2026-11-21', skipped: true },
      { date: '2026-12-05', skipped: false },
      { date: '2026-12-19', skipped: false },
    ]);
  });
});

describe('nextRange', () => {
  const range = (opensAt, closesAt) => ({ opensAt, closesAt });

  it('starts with 9 to 5', () => {
    expect(nextRange([])).toEqual(range('09:00', '17:00'));
  });

  it('runs two hours, starting an hour after the last range closes', () => {
    expect(nextRange([range('09:00', '12:00')])).toEqual(range('13:00', '15:00'));
    expect(nextRange([range('07:00', '09:30'), range('09:00', '17:00')]))
      .toEqual(range('18:00', '20:00'));
  });

  it('is left empty when it would run past midnight, or the last range is unfinished', () => {
    expect(nextRange([range('18:00', '22:00')])).toEqual(range('', ''));
    expect(nextRange([range('20:00', '02:00')])).toEqual(range('', ''));
    expect(nextRange([range('09:00', '')])).toEqual(range('', ''));
  });
});

describe('copyDay', () => {
  it('copies how a day repeats along with its hours, but not its skipped dates', () => {
    const week = [
      ...atoms(['Monday'], [['09:00', '17:00']], {
        freq: 'MONTHLY', weeks: ['1'], exdates: ['2026-12-07'],
      }),
      ...atoms(['Tuesday', 'Wednesday'], [['09:00', '17:00']]),
    ];
    expect(summary(copyDay(week, 'Monday', ['Tuesday', 'Thursday']))).toEqual([
      '1st Mon of every month: 9AM to 5PM. Skips Dec 7',
      '1st Tue and Thu of every month: 9AM to 5PM',
      'Wed: 9AM to 5PM',
    ]);
  });

  it('makes a day weekly again when copying weekly hours to it', () => {
    const week = [
      ...atoms(['Monday'], [['09:00', '17:00']], { freq: 'MONTHLY', weeks: ['1'] }),
      ...atoms(['Tuesday'], [['10:00', '14:00']]),
    ];
    expect(summary(copyDay(week, 'Tuesday', ['Monday']))).toEqual(['Mon and Tue: 10AM to 2PM']);
  });
});

describe('the schedule\'s note', () => {
  const row = (weekday, opensAt, closesAt, description, extra = {}) => ({
    weekday, opensAt, closesAt, description, freq: 'WEEKLY', ...extra,
  });

  it('is saved on every row of repeating hours, but not on holidays', () => {
    const schedule = {
      ...EMPTY_SCHEDULE,
      atoms: atoms(['Monday', 'Tuesday'], [['09:00', '12:00'], ['13:00', '17:00']]),
      holidays: [{ ...christmas, yearly: true }, christmas],
      note: ' Bring ID ',
    };
    expect(applySchedule(schedule).map(({ description }) => description))
      .toEqual([...Array(4).fill('Bring ID'), 'Christmas Day', 'Christmas Day']);
    expect(applySchedule({ ...schedule, note: '' })[0]).not.toHaveProperty('description');
  });

  it('is read from the rows, once', () => {
    expect(read([
      row('Monday', '09:00', '12:00', 'Bring ID'),
      row('Monday', '13:00', '17:00', 'Bring ID'),
      row('Tuesday', '09:00', '12:00', 'Bring ID'),
    ]).note).toBe('Bring ID');
    expect(read([row('Monday', '09:00', '12:00', null)]).note).toBe('');
  });

  it('joins different notes saved before, by day and opening time, naming their days', () => {
    expect(read([
      row('Friday', '09:00', '12:00', 'Please arrive by 1 PM'),
      row('Tuesday', '13:00', '17:00', 'lunch'),
      row('Monday', '09:00', '12:00', 'Bring ID'),
      row('Tuesday', '09:00', '12:00', 'breakfast'),
      row('Wednesday', '09:00', '12:00', 'breakfast'),
      row('Wednesday', '13:00', '17:00', 'lunch'),
    ]).note).toBe('Mon: Bring ID; Tue and Wed: breakfast; lunch; Fri: Please arrive by 1 PM');
    expect(read([
      row('Monday', '09:00', '12:00', 'Bring ID'),
      row('Tuesday', '09:00', '12:00', 'Bring ID'),
      row('Tuesday', '13:00', '17:00', 'Line up early'),
    ]).note).toBe('Bring ID; Tue: Line up early');
  });

  it('doesn\'t split the hours into cards', () => {
    const { atoms: list } = read([
      row('Monday', '09:00', '17:00', 'Bring ID'),
      row('Tuesday', '09:00', '17:00', 'Line up early'),
    ]);
    expect(summary(list)).toEqual(['Mon and Tue: 9AM to 5PM']);
  });
});
