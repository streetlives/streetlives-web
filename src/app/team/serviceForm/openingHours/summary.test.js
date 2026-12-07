import summarize from './summary';
import { EMPTY_SCHEDULE, newAtom } from './recurrence';
import { newHoliday, newDate } from './holidays';

const NOW = new Date('2026-11-01T12:00:00-04:00');

const atoms = (days, ranges, settings = {}) => days.flatMap(day => ranges
  .map(([opensAt, closesAt]) => newAtom({
    ...settings, day, opensAt, closesAt,
  })));
const evenings = [['09:00', '17:00'], ['18:00', '20:00'], ['21:00', '23:00']];

describe('summarize', () => {
  it('reads as YourPeer does, one line per part, with the note below', () => {
    expect(summarize({
      ...EMPTY_SCHEDULE,
      atoms: [
        ...atoms(['Monday', 'Tuesday'], evenings),
        ...atoms(['Saturday'], [['10:00', '14:00']], { freq: 'MONTHLY', weeks: ['1', '3'] }),
      ],
      holidays: [newHoliday({
        description: 'Christmas', dates: [newDate({ from: '2026-12-25' })],
      })],
      note: 'Bring ID',
    }, NOW)).toEqual({
      lines: [
        'Mon and Tue: 9 AM–5 PM, 6–8 PM, and 9–11 PM',
        '1st and 3rd Saturdays of the month: 10 AM–2 PM',
        'Closed December 25 (Christmas)',
      ],
      note: 'Bring ID',
      notShown: [],
    });
  });

  it('says 24/7 as YourPeer does', () => {
    const allDay = atoms(
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      [['00:00', '23:59']],
    );
    expect(summarize({ ...EMPTY_SCHEDULE, atoms: allDay }).lines).toEqual(['Open 24/7']);
  });

  it('shows months, skipped dates and holidays every year, as YourPeer now does', () => {
    const { lines, notShown } = summarize({
      ...EMPTY_SCHEDULE,
      atoms: [
        ...atoms(['Monday'], [['09:00', '17:00']], { months: ['6', '7', '8'] }),
        ...atoms(['Tuesday'], [['09:00', '17:00']], { exdates: ['2026-12-22'] }),
      ],
      holidays: [newHoliday({
        description: 'Christmas and New Year',
        yearly: true,
        dates: [newDate({ from: '2026-12-25', to: '2027-01-01', isRange: true })],
      })],
    }, NOW);
    expect(lines).toEqual([
      'Tue: 9 AM–5 PM',
      'Mon: 9 AM–5 PM (June to August)',
      'Closed every December 25, 26, 27, 28, 29, 30, and 31 and every January 1 '
        + '(Christmas and New Year)',
      'Closed December 22',
    ]);
    expect(notShown).toEqual([]);
  });

  it('lists what YourPeer doesn\'t show yet: hours on days of the month', () => {
    const { lines, notShown } = summarize({
      ...EMPTY_SCHEDULE,
      atoms: [
        ...atoms(['Monday'], [['09:00', '17:00']]),
        newAtom({ freq: 'MONTHLY', monthDays: '15' }),
      ],
    }, NOW);
    expect(lines).toEqual(['Mon: 9 AM–5 PM']);
    expect(notShown).toEqual(['The 15th of every month: 9AM to 5PM']);
  });

  it('keeps the note with hours only on days of the month', () => {
    expect(summarize({
      ...EMPTY_SCHEDULE,
      atoms: [newAtom({ freq: 'MONTHLY', monthDays: '15' })],
      note: 'Bring ID',
    })).toEqual({
      lines: [], note: 'Bring ID', notShown: ['The 15th of every month: 9AM to 5PM'],
    });
  });

  it('has no note without hours to save it on', () => {
    expect(summarize({ ...EMPTY_SCHEDULE, note: 'Bring ID' }).note).toBe(null);
  });

  it('leaves out hours that can\'t be saved yet', () => {
    expect(summarize({
      ...EMPTY_SCHEDULE, atoms: [newAtom({ day: 'Monday', opensAt: '' })],
    }).lines).toEqual([]);
  });
});
