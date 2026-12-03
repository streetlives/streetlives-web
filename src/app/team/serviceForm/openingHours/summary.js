// The summary above the editor: the hours as YourPeer will show them, using YourPeer's own
// formatter (yourpeerSchedule.js), and what YourPeer doesn't show yet.
import { DAYS } from '../../../../Constants';
import { describeOnYourPeer } from './yourpeerSchedule';
import {
  applySchedule, groupAtoms, getCardError, getClosureError, isSpecialHoursValid, describeCard,
  describeClosure,
} from './recurrence';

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
  valid_from: row.validFrom || null,
  valid_to: row.validTo || null,
  description: row.description || null,
});

// Hours YourPeer can't show yet: days of the month, which it leaves out, and months or skipped
// dates, which it ignores, showing the hours all year.
const hasHiddenDetails = card => !!card.monthDays || card.months.length > 0 ||
  card.exdates.length > 0;

// { lines, note, notShown }: YourPeer's lines of hours, its note, and descriptions of what it
// doesn't show yet. Only what can be saved counts, as in the summary before.
export default function summarize(schedule) {
  const cards = groupAtoms(schedule.atoms).filter(card => !getCardError(card));
  const closures = schedule.closures.filter(closure => !getClosureError(closure));
  const rows = applySchedule({
    atoms: cards.filter(card => !card.monthDays).flatMap(card => card.atoms),
    specialHours: schedule.specialHours.filter(isSpecialHoursValid),
    note: schedule.note,
  });
  const { text } = describeOnYourPeer(rows.map(toYourPeerRow));
  return {
    lines: text ? text.split('\n') : [],
    // Saved on every row of repeating hours, so YourPeer shows it below them, even hours on days
    // of the month that are left out of the lines.
    note: (cards.length && schedule.note.trim()) || null,
    notShown: [
      ...cards.filter(hasHiddenDetails).map(describeCard),
      ...closures.map(describeClosure),
    ],
  };
}
