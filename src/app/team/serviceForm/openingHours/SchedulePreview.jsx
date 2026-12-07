import React, { useState } from 'react';
import PropTypes from 'prop-types';
import moment from 'moment';

import {
  applySchedule, toApiRow, formatTime, formatRange, groupAtoms, describeRepeat, nyToday,
} from './recurrence';
import {
  addDays, isoWeekday, intervalsOn, occursOn, closesOn, coversDate,
} from './scheduleRules';
import {
  holidayOn, holidayName, describeHolidayDates, describeHolidayTimes,
} from './holidays';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const rowsOf = schedule => applySchedule(schedule).map(toApiRow);
const without = (list, item) => list.filter(other => other !== item);

// "9AM–5PM", with overnight hours ending "(+1)".
const formatInterval = ({ open, close }) => {
  const time = minutes =>
    formatTime(moment.utc(0).add(minutes % (24 * 60), 'minutes').format('HH:mm'));
  return `${time(open)}–${time(close)}${close > 24 * 60 ? ' (+1)' : ''}`;
};

// What one date looks like: the holidays on it (one-off dates first, which replace a closure
// that repeats), and each card that falls on it (or skips it).
function describeDate(schedule, date) {
  const cards = groupAtoms(schedule.atoms);
  const found = schedule.holidays
    .map((holiday, index) => ({ holiday, index, how: holidayOn(holiday, date) }))
    .filter(({ how }) => how);
  const hasOnce = found.some(({ how }) => how === 'once');
  const holidays = found
    .map(item => ({ ...item, replaced: hasOnce && item.how === 'yearly' }))
    .sort((a, b) => Number(a.replaced) - Number(b.replaced));
  const cardOn = (card, skips) =>
    rowsOf({ atoms: card.atoms.map(atom => ({ ...atom, exdates: skips })) })
      .some(row => occursOn(row, date));
  const series = cards
    .map(card => ({
      card,
      occurs: cardOn(card, card.exdates),
      skipped: card.exdates.includes(date) && cardOn(card, without(card.exdates, date)),
    }))
    .filter(({ occurs, skipped }) => occurs || skipped);
  return { holidays, hasOnce, series };
}

// What a date shows in the calendar: its look, its marker, a word in place of hours, and a
// sentence for screen readers. Holidays read "Closed" in the date rather than with a symbol.
function dayKind({ intervals, isHoliday, isSkipped }) {
  if (isHoliday && intervals.length) {
    return { kind: 'special', marker: '★', text: 'holiday or exception, different hours' };
  }
  if (isHoliday) {
    return {
      kind: 'closure', marker: '', word: 'Closed', text: 'closed (holiday or exception)',
    };
  }
  if (isSkipped && !intervals.length) return { kind: 'skip', marker: '⊘', text: 'skipped, closed' };
  if (intervals.length) return { kind: 'open', marker: isSkipped ? '⊘' : '', text: 'open' };
  return { kind: 'closed', marker: '', text: 'closed' };
}

// Why a card's hours don't apply on the selected date.
function notUsedBecause(details, skipped) {
  const holiday = details.holidays.find(({ replaced }) => !replaced);
  if (holiday) {
    const label = holiday.holiday.description;
    const by = label || 'A holiday or exception';
    return `Not used this day. ${by} replaces it.`;
  }
  return skipped ? 'Skipped this day.' : '';
}

// A month calendar of the hours the schedule gives, so the street team can see what they
// entered. Clicking a date lists what falls on it, where one occurrence of repeating hours can
// be skipped without touching the rest, and holidays can be opened to edit.
function SchedulePreview({
  schedule, onEditCard, onEditHoliday, onAddSpecialHours, viewMode, today: todayProp,
}) {
  const today = todayProp || nyToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(null);
  // What the last button in the day panel just changed, since the change is otherwise easy to miss.
  const [notice, setNotice] = useState('');

  const first = `${month}-01`;
  const gridStart = addDays(first, -(isoWeekday(first) % 7));
  const weeks = [...Array(6)].map((_, week) => [...Array(7)]
    .map((__, day) => addDays(gridStart, (week * 7) + day)))
    .filter(week => week.some(date => date.startsWith(month)));
  const rows = rowsOf(schedule);
  const shiftMonth = n => setMonth(moment(`${month}-01`).add(n, 'months').format('YYYY-MM'));
  const details = selected && describeDate(schedule, selected);
  const select = (date) => {
    setSelected(date === selected ? null : date);
    setNotice('');
  };
  const selectedDay = selected && moment(selected).format('ddd, MMM D');
  const done = text => setNotice(`✓ ${text} Save the hours to keep it.`);

  return (
    <div className="oh-calendar">
      <div className="oh-calendar-head">
        <h2 className="oh-flex">{moment(first).format('MMMM YYYY')}</h2>
        {month !== today.slice(0, 7) && (
          <button type="button" className="oh-link" onClick={() => setMonth(today.slice(0, 7))}>
            Today
          </button>
        )}
        <button
          type="button"
          aria-label="Previous month"
          className="oh-icon-btn oh-outlined"
          onClick={() => shiftMonth(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          aria-label="Next month"
          className="oh-icon-btn oh-outlined"
          onClick={() => shiftMonth(1)}
        >
          ›
        </button>
      </div>
      <div className="oh-calendar-grid oh-weekdays" aria-hidden="true">
        {WEEKDAY_HEADERS.map(day => <span key={day}>{day}</span>)}
      </div>
      <div className="oh-calendar-grid">
        {weeks.flat().map((date) => {
          const intervals = intervalsOn(rows, date);
          const isHoliday = rows.some(row => coversDate(row, date) || closesOn(row, date));
          const isSkipped = schedule.atoms.some(atom => atom.exdates.includes(date));
          const {
            kind, marker, word, text,
          } = dayKind({ intervals, isHoliday, isSkipped });
          const hours = intervals.map(formatInterval).join(', ');
          const label = [
            `${DAY_NAMES[isoWeekday(date) % 7]}, ${moment(date).format('MMM D')}: ${text}`,
            hours,
            date === today ? '(today)' : '',
          ].filter(Boolean).join(' ');
          const classes = ['oh-cal-day', `is-${kind}`];
          if (!date.startsWith(month)) classes.push('is-outside');
          if (date === today) classes.push('is-today');
          if (date === selected) classes.push('is-selected');
          return (
            <button
              key={date}
              type="button"
              className={classes.join(' ')}
              aria-pressed={date === selected}
              aria-label={label}
              onClick={() => select(date)}
            >
              <span className="oh-cal-top">
                <span>{Number(date.slice(8))}</span>
                <span>{marker}</span>
              </span>
              {word && <span className="oh-cal-hours" aria-hidden="true">{word}</span>}
              {intervals.map(interval => (
                <span key={`${interval.open}-${interval.close}`} className="oh-cal-hours">
                  {formatInterval(interval)}
                </span>
              ))}
            </button>
          );
        })}
      </div>
      <div className="oh-legend">
        <span><span className="oh-swatch is-open" />Open</span>
        <span><span className="oh-swatch is-closed" />Closed</span>
        <span><span className="oh-swatch is-closure" />Holiday: closed</span>
        <span><span className="oh-swatch is-special" />★ Holiday: different hours</span>
        <span>⊘ Skipped</span>
        <span><span className="oh-swatch is-today" />Today</span>
      </div>

      {details && (
        <div className="oh-day-panel">
          <h3>{moment(selected).format('dddd, MMM D, YYYY')}</h3>
          {details.holidays.map(({ holiday, index, replaced }) => (
            <div
              key={index}
              className={`oh-day-item ${
                replaced ? 'is-struck' : `is-${holiday.closed === false ? 'special' : 'closure'}`
              }`}
            >
              <span className="oh-flex">
                <strong>
                  {describeHolidayTimes(holiday)}
                  {holiday.description ? ` · ${holiday.description}` : ''}
                </strong>
                <span>{describeHolidayDates(holiday)}</span>
                <span>
                  {replaced
                    ? 'Not used this day. Other holidays or exceptions on this date replace it.'
                    : 'Replaces the regular hours this day.'}
                </span>
              </span>
              {!viewMode && onEditHoliday && !holiday.legacy && (
                <button
                  type="button"
                  className="oh-btn oh-small"
                  aria-label={`Edit ${holidayName(holiday)}`}
                  onClick={() => onEditHoliday(index)}
                >
                  Edit
                </button>
              )}
            </div>
          ))}
          {details.series.map(({ card, skipped }) => {
            const replaced = details.holidays.some(({ replaced: other }) => !other);
            const reason = notUsedBecause(details, skipped);
            return (
              <div
                key={`${describeRepeat(card)}-${card.ranges.map(formatRange).join()}`}
                className={`oh-day-item${skipped || replaced ? ' is-struck' : ''}`}
              >
                <span className="oh-flex">
                  <span className="oh-strike-text">
                    {`${describeRepeat(card)}: `}
                    {card.ranges.map(formatRange).join(', ')}
                  </span>
                  {(skipped || replaced) && <span>{reason}</span>}
                </span>
                {!viewMode && !replaced && onEditCard && (
                  <button
                    type="button"
                    className="oh-btn oh-small"
                    onClick={() => {
                      onEditCard(card, skipped ? 'unskip' : 'skip', selected);
                      done(skipped
                        ? `Hours are back on ${selectedDay}.`
                        : `Skipped these hours on ${selectedDay}.`);
                    }}
                  >
                    {skipped ? 'Unskip' : 'Skip this day'}
                  </button>
                )}
              </div>
            );
          })}
          <span className="oh-day-notice" role="status">{notice}</span>
          {!details.holidays.length && !details.series.length && (
            <div className="oh-muted">Closed</div>
          )}
          {!viewMode && !details.hasOnce && (
            <button
              type="button"
              className="oh-btn oh-dashed"
              onClick={() => onAddSpecialHours(selected)}
            >
              + Add different hours for this day
            </button>
          )}
        </div>
      )}
    </div>
  );
}

SchedulePreview.propTypes = {
  schedule: PropTypes.shape({
    atoms: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    holidays: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  }).isRequired,
  // (card, 'skip' | 'unskip', date)
  onEditCard: PropTypes.func,
  // (holiday index)
  onEditHoliday: PropTypes.func,
  // (date)
  onAddSpecialHours: PropTypes.func,
  viewMode: PropTypes.bool,
  // YYYY-MM-DD, New York's today by default.
  today: PropTypes.string,
};

SchedulePreview.defaultProps = {
  onEditCard: null,
  onEditHoliday: null,
  onAddSpecialHours: () => {},
  viewMode: false,
  today: null,
};

export default SchedulePreview;
