// The summary above the editor: the hours as YourPeer will show them, using YourPeer's own
// formatter (yourpeerSchedule.js), and what YourPeer doesn't show yet.
import { DAYS } from '../../../../Constants';
import { describeOnYourPeer } from './yourpeerSchedule';
import { applySchedule, groupAtoms, getCardError, describeCard } from './recurrence';
import { isHolidayValid } from './holidays';

// A saved row as the API returns it to YourPeer.
const toYourPeerRow = row => ({
  closed: !!row.closed,
  opens_at: row.opensAt ? `${row.opensAt}:00` : null,
  closes_at: row.closesAt ? `${row.closesAt}:00` : null,
  weekday: row.weekday ? DAYS.indexOf(row.weekday) + 1 : null,
  freq: row.freq || null,
  interval: row.interval || null,
  byday: row.byday || null,
  bymonthday: row.bymonthday || null,
  bymonth: row.bymonth || null,
  exdates: row.exdates || null,
  valid_from: row.validFrom || null,
  valid_to: row.validTo || null,
  description: row.description || null,
});

// { lines, note, notShown }: YourPeer's lines of hours, its note, and descriptions of what it
// doesn't show yet: hours on days of the month, which it leaves out. Only what can be saved
// counts, as in the summary before. `now` names the skipped dates from today on, as YourPeer
// does.
export default function summarize(schedule, now = new Date()) {
  const cards = groupAtoms(schedule.atoms).filter(card => !getCardError(card));
  const rows = applySchedule({
    atoms: cards.filter(card => !card.monthDays).flatMap(card => card.atoms),
    holidays: schedule.holidays.filter(isHolidayValid),
    note: schedule.note,
  });
  const { text } = describeOnYourPeer(rows.map(toYourPeerRow), now);
  return {
    lines: text ? text.split('\n') : [],
    // Saved on every row of repeating hours, so YourPeer shows it below them, even hours on days
    // of the month that are left out of the lines.
    note: (cards.length && schedule.note.trim()) || null,
    notShown: cards.filter(card => !!card.monthDays).map(describeCard),
  };
}
