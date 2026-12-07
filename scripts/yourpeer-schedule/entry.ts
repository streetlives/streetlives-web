// What YourPeer shows for a service's hours, for the opening hours editor's summary. Built into
// src/app/team/serviceForm/openingHours/yourpeerSchedule.js by build.sh, from YourPeer's own
// formatter (yourpeer.nyc-nextjs src/components/schedule-format.ts). The row handling below is
// copied from YourPeer's src/components/streetlives-api-service.ts: keep the two in step.
import {
  formatSchedule,
  getScheduleNote,
} from "yourpeer-schedule-format";
import { isOneOff, isRecurringClosure } from "yourpeer-schedule-rules";

type Row = Parameters<typeof getScheduleNote>[0][number][number];

// Special hours: rows that replace the regular hours on some dates. One-offs
// close the service or give it other hours on their dates; recurring closures
// close it whenever they recur.
const isSpecialHours = (row: Row) => isOneOff(row) || isRecurringClosure(row);

const BYDAY_WEEKDAYS: Record<string, number> = {
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
  SU: 7,
};

// Recurrence YourPeer can show: BYDAY weeks 1st-5th or last, and an INTERVAL
// above 1 only with a valid_from to count it from.
const isSupportedRecurrence = (row: Row) =>
  (row.interval == null || row.interval <= 1 || !!row.valid_from) &&
  (row.byday || "")
    .split(",")
    .filter(Boolean)
    .every((part) => /^(-1|[1-5])?(MO|TU|WE|TH|FR|SA|SU)$/.test(part.trim()));

function withWeekdays(rows: Row[]): Row[] {
  return rows.filter(isSupportedRecurrence).flatMap((row) => {
    if (row.weekday != null || !row.byday) return [row];
    const weekdays = Array.from(
      new Set(
        row.byday
          .split(",")
          .map((part) => BYDAY_WEEKDAYS[part.trim().slice(-2)]),
      ),
    );
    return weekdays.map((weekday) => ({ ...row, weekday }));
  });
}

// The hours as YourPeer shows them, one line per part, and the note below them.
// `rows` are API rows (opens_at, weekday 1-7, valid_from...). `now` names the
// dates the hours skip from today on.
export function describeOnYourPeer(
  rows: Row[],
  now: Date | null = null,
): {
  text: string | null;
  note: string | null;
} {
  const all = withWeekdays(rows);
  const schedule: Record<number, Row[]> = {};
  all
    .filter((row) => row.opens_at && row.closes_at && !isSpecialHours(row))
    .sort((a, b) => a.opens_at.localeCompare(b.opens_at))
    .forEach((row) => {
      schedule[row.weekday!] = [...(schedule[row.weekday!] || []), row];
    });
  return {
    // Recurring closures keep their BYDAY whole: "1MO,3WE" is one closure.
    text: formatSchedule(
      schedule,
      [
        ...all.filter(isOneOff),
        ...rows.filter(
          (row) => isSupportedRecurrence(row) && isRecurringClosure(row),
        ),
      ],
      now,
    ),
    note: getScheduleNote(schedule),
  };
}
