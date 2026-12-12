import React, { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import moment from 'moment';

import { DAYS } from '../../../../Constants';
import { nextRange } from './recurrence';
import {
  MONTHS, NTH_OPTIONS, newDate, newMonthlyDate, newRule, getHolidayError, upcomingHolidayDates,
  describeHolidayTimes,
} from './holidays';
import {
  Segmented, TimeInput, NextDayTag, TrashIcon, NoteInput, useId, useModal,
  useFocusNext,
} from './controls';

const WHAT_HAPPENS = [
  { value: 'closed', label: 'Closed' },
  { value: 'hours', label: 'Different hours' },
];
const DEFAULT_HOURS = { opensAt: '09:00', closesAt: '17:00' };
const REPEATS = [
  { value: 'once', label: 'Once' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
];
const MONTHLY_PRESETS = [
  { label: '1st–7th', from: '1', to: '7' },
  { label: '8th–14th', from: '8', to: '14' },
  { label: '15th–21st', from: '15', to: '21' },
  { label: '22nd–28th', from: '22', to: '28' },
];

const timesOf = ({ opensAt, closesAt }) => ({ opensAt, closesAt });

// "Fri, Dec 25, 2026", "Fri, Dec 25, 2026 – Fri, Jan 1, 2027".
const formatRun = ({ from, to }) => {
  const format = date => moment(date).format('ddd, MMM D, YYYY');
  return from === to ? format(from) : `${format(from)} – ${format(to)}`;
};

function RuleRow({
  rule, index, monthly, onChange, onRemove,
}) {
  const label = monthly ? `Monthly weekday ${index + 1}` : `Holiday that moves ${index + 1}`;
  return (
    <div className="oh-inline" role="group" aria-label={label}>
      <span>The</span>
      <select
        className="oh-input"
        aria-label="Which week"
        value={rule.week}
        onChange={e => onChange({ week: e.target.value })}
      >
        {NTH_OPTIONS.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <select
        className="oh-input"
        aria-label="Weekday"
        value={rule.day}
        onChange={e => onChange({ day: e.target.value })}
      >
        {DAYS.map(day => <option key={day} value={day}>{day}</option>)}
      </select>
      {!monthly && (
        <>
          <span>of</span>
          <select
            className="oh-input"
            aria-label="Month"
            value={rule.month}
            onChange={e => onChange({ month: e.target.value })}
          >
            {MONTHS.map((month, i) => <option key={month} value={String(i + 1)}>{month}</option>)}
          </select>
        </>
      )}
      <button
        type="button"
        className="oh-icon-btn"
        aria-label={`Remove ${label}`}
        onClick={onRemove}
      >
        <TrashIcon />
      </button>
    </div>
  );
}

RuleRow.propTypes = {
  rule: PropTypes.shape({ week: PropTypes.string, day: PropTypes.string, month: PropTypes.string })
    .isRequired,
  index: PropTypes.number.isRequired,
  monthly: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};
RuleRow.defaultProps = { monthly: false };

// Adds or edits a holiday or exception: closed or open with different hours, on one or more
// dates or ranges, with one note for all of them. Closures can repeat every month or year, and
// can fall on a numbered weekday ("the 4th Thursday"). What it will do is shown
// beside the fields. Nothing changes until it's added or saved.
function ExceptionDialog({
  value, isNew, today, onSave, onCancel,
}) {
  const [holiday, setHoliday] = useState(value);
  const [focusNext, isNext] = useFocusNext();
  const ref = useRef(null);
  const id = useId('exception');
  useModal(ref, onCancel);

  const update = changes => setHoliday({ ...holiday, ...changes });
  const updateDate = (index, changes) => update({
    dates: holiday.dates.map((date, i) => (i === index ? { ...date, ...changes } : date)),
  });
  const updateHours = (index, changes) => update({
    hours: holiday.hours.map((range, i) => (i === index ? { ...range, ...changes } : range)),
  });
  const updateRule = (index, changes) => update({
    rules: holiday.rules.map((rule, i) => (i === index ? { ...rule, ...changes } : rule)),
  });
  const updateMonthlyDate = (index, changes) => update({
    monthlyDates: holiday.monthlyDates.map((date, i) =>
      (i === index ? { ...date, ...changes } : date)),
  });
  const updateMonthlyRule = (index, changes) => update({
    monthlyRules: holiday.monthlyRules.map((rule, i) =>
      (i === index ? { ...rule, ...changes } : rule)),
  });

  // Save only rules for the selected recurrence.
  const toSave = {
    ...holiday,
    description: holiday.description.trim(),
    rules: holiday.yearly ? holiday.rules : [],
    monthlyRules: holiday.monthly ? holiday.monthlyRules : [],
  };
  const error = getHolidayError(toSave);
  const repeatValue = holiday.monthly ? 'monthly' : (holiday.yearly && 'yearly') || 'once';
  const errorOn = (field, index) => (error && error.field === field &&
    (index === undefined || error.index === index) ? error.message : null);
  const runs = error ? [] : upcomingHolidayDates(toSave, today, 4);

  const changeHappens = (happens) => {
    if (happens === 'closed') {
      update({ closed: true, hours: [] });
      return;
    }
    focusNext('hours-0');
    update({
      closed: false,
      yearly: false,
      monthly: false,
      dates: holiday.dates.length ? holiday.dates : [newDate()],
      hours: holiday.hours.length ? holiday.hours : [{ ...DEFAULT_HOURS }],
    });
  };
  // A date nobody has filled in yet, like the one a new holiday starts with: adding another
  // date, range or moving holiday takes its place, rather than leaving it behind to fill in.
  const filledDates = () => holiday.dates.filter(date => date.from || date.to);
  const addDate = (isRange) => {
    const dates = filledDates();
    focusNext(`date-${dates.length}`);
    update({ dates: [...dates, newDate({ isRange })] });
  };
  const addRule = () => update({ dates: filledDates(), rules: [...holiday.rules, newRule()] });
  const changeRepeat = repeat => update({
    yearly: repeat === 'yearly',
    monthly: repeat === 'monthly',
    dates: repeat === 'monthly' || holiday.dates.length ? holiday.dates : [newDate()],
    monthlyDates: repeat === 'monthly' && !holiday.monthlyDates.length &&
      !holiday.monthlyRules.length ? [newMonthlyDate()] : holiday.monthlyDates,
  });
  const save = (e) => {
    e.preventDefault();
    if (!error) onSave(toSave);
  };

  const addLabel = holiday.closed ? 'Add closure' : 'Add different hours';

  return (
    <div className="oh-overlay is-centered">
      <form
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="oh-dialog"
        onSubmit={save}
      >
        <div className="oh-dialog-head">
          <h2 id={`${id}-title`}>
            {isNew ? 'Add a holiday or exception' : 'Edit holiday or exception'}
          </h2>
          <button
            type="button"
            aria-label="Close dialog"
            className="oh-icon-btn"
            onClick={onCancel}
          >
            ✕
          </button>
        </div>

        <div className="oh-dialog-body">
          <div className="oh-stack">
            <div className="oh-dialog-grid">
              <span className="oh-label">1. What happens?</span>
              <Segmented
                label="What happens on these dates"
                value={holiday.closed ? 'closed' : 'hours'}
                options={WHAT_HAPPENS}
                onChange={changeHappens}
              />

              {!holiday.closed && (
                <div className="oh-dialog-wide">
                  <span className="oh-label">Hours</span>
                  {holiday.hours.map((range, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <div key={i} className="oh-drawer-range">
                      <TimeInput
                        label={`Range ${i + 1} opens`}
                        value={range.opensAt || ''}
                        invalid={!range.opensAt}
                        focusOnMount={isNext(`hours-${i}`)}
                        onChange={opensAt => updateHours(i, { opensAt })}
                      />
                      <span>to</span>
                      <TimeInput
                        label={`Range ${i + 1} closes`}
                        value={range.closesAt || ''}
                        invalid={!range.closesAt}
                        onChange={closesAt => updateHours(i, { closesAt })}
                      />
                      <NextDayTag range={range} />
                      {holiday.hours.length > 1 && (
                        <button
                          type="button"
                          className="oh-icon-btn"
                          aria-label={`Remove range ${i + 1}`}
                          onClick={() => update({
                            hours: holiday.hours.filter((_, j) => j !== i),
                          })}
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
                  ))}
                  {errorOn('hours') && (
                    <span className="oh-field-error"><strong>! {errorOn('hours')}</strong></span>
                  )}
                  <button
                    type="button"
                    className="oh-link oh-start"
                    onClick={() => {
                      focusNext(`hours-${holiday.hours.length}`);
                      update({ hours: [...holiday.hours, timesOf(nextRange(holiday.hours))] });
                    }}
                  >
                    + Add a time range
                  </button>
                </div>
              )}

              <span className={`oh-label${holiday.closed ? '' : ' is-disabled'}`}>
                Repeats
              </span>
              <div className="oh-dialog-value">
                {holiday.closed ? (
                  <Segmented
                    label="Repeats"
                    value={repeatValue}
                    options={REPEATS}
                    onChange={changeRepeat}
                  />
                ) : <span className="oh-help">Different hours apply to specific dates only.</span>}
              </div>

              <div className="oh-dialog-wide">
                <span className="oh-label">
                  {holiday.monthly ? '2. Which days of each month?' : '2. Which dates?'}
                </span>
                {holiday.monthly ? (
                  <div className="oh-stack-sm">
                    <span className="oh-help">
                      Date numbers repeat each month. Days 29–31 apply only when the month has them.
                    </span>
                    <div className="oh-inline">
                      {MONTHLY_PRESETS.map(preset => (
                        <button
                          type="button"
                          className="oh-btn"
                          key={preset.label}
                          onClick={() => update({
                            monthlyDates: [newMonthlyDate({
                              from: preset.from, to: preset.to,
                            })],
                          })}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {holiday.monthlyDates.map((date, i) => (
                      // eslint-disable-next-line react/no-array-index-key
                      <div key={i} role="group" aria-label={`Monthly days ${i + 1}`}>
                        <div className="oh-inline">
                          <input
                            type="number"
                            min="1"
                            max="31"
                            className="oh-input"
                            aria-label={`First day ${i + 1}`}
                            aria-invalid={!!errorOn('monthlyFrom', i)}
                            value={date.from}
                            onChange={e => updateMonthlyDate(i, { from: e.target.value })}
                          />
                          <span>through</span>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            className="oh-input"
                            aria-label={`Last day ${i + 1} (optional)`}
                            aria-invalid={!!errorOn('monthlyTo', i)}
                            value={date.to}
                            onChange={e => updateMonthlyDate(i, { to: e.target.value })}
                          />
                          <button
                            type="button"
                            className="oh-icon-btn"
                            aria-label={`Remove monthly days ${i + 1}`}
                            onClick={() => update({
                              monthlyDates: holiday.monthlyDates.filter((_, j) => j !== i),
                            })}
                          >
                            <TrashIcon />
                          </button>
                        </div>
                        {(errorOn('monthlyFrom', i) || errorOn('monthlyTo', i)) && (
                          <span className="oh-field-error">
                            <strong>
                              ! {errorOn('monthlyFrom', i) || errorOn('monthlyTo', i)}
                            </strong>
                          </span>
                        )}
                      </div>
                    ))}
                    {holiday.monthlyRules.map((rule, i) => (
                      <RuleRow
                        // eslint-disable-next-line react/no-array-index-key
                        key={`monthly-rule-${i}`}
                        rule={rule}
                        index={i}
                        monthly
                        onChange={changes => updateMonthlyRule(i, changes)}
                        onRemove={() => update({
                          monthlyRules: holiday.monthlyRules.filter((_, j) => j !== i),
                        })}
                      />
                    ))}
                    {errorOn('dates') && (
                      <span className="oh-field-error"><strong>! {errorOn('dates')}</strong></span>
                    )}
                    <div className="oh-inline">
                      <button
                        type="button"
                        className="oh-link"
                        onClick={() => update({
                          monthlyDates: [...holiday.monthlyDates, newMonthlyDate()],
                        })}
                      >
                        + Add days
                      </button>
                      <button
                        type="button"
                        className="oh-link"
                        onClick={() => update({
                          monthlyDates: holiday.monthlyDates.filter(date => date.from || date.to),
                          monthlyRules: [...holiday.monthlyRules, newRule()],
                        })}
                      >
                        + Add a weekday, like the 5th Wednesday
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="oh-stack-sm">
                    {holiday.dates.map((date, i) => {
                      const label = date.isRange ? `Range ${i + 1}` : `Date ${i + 1}`;
                      const dateError = errorOn('from', i) || errorOn('to', i);
                      return (
                        // eslint-disable-next-line react/no-array-index-key
                        <div key={i} role="group" aria-label={label}>
                          <div className="oh-inline">
                            <DateInput
                              label={date.isRange ? `${label} first date` : label}
                              value={date.from}
                              invalid={!!errorOn('from', i)}
                              focusOnMount={isNext(`date-${i}`)}
                              onChange={from => updateDate(i, { from })}
                            />
                            {date.isRange && <span>through</span>}
                            {date.isRange && (
                              <DateInput
                                label={`${label} last date`}
                                value={date.to}
                                min={date.from}
                                invalid={!!errorOn('to', i)}
                                onChange={to => updateDate(i, { to })}
                              />
                            )}
                            {holiday.dates.length + holiday.rules.length > 1 && (
                              <button
                                type="button"
                                className="oh-icon-btn"
                                aria-label={`Remove ${label}`}
                                onClick={() => update({
                                  dates: holiday.dates.filter((_, j) => j !== i),
                                })}
                              >
                                <TrashIcon />
                              </button>
                            )}
                          </div>
                          {dateError && (
                            <span className="oh-field-error"><strong>! {dateError}</strong></span>
                          )}
                        </div>
                      );
                    })}
                    {holiday.yearly && holiday.rules.map((rule, i) => (
                      <RuleRow
                        // eslint-disable-next-line react/no-array-index-key
                        key={`rule-${i}`}
                        rule={rule}
                        index={i}
                        onChange={changes => updateRule(i, changes)}
                        onRemove={() => update({ rules: holiday.rules.filter((_, j) => j !== i) })}
                      />
                    ))}
                    {errorOn('dates') && (
                      <span className="oh-field-error"><strong>! {errorOn('dates')}</strong></span>
                    )}
                    <div className="oh-inline">
                      <button type="button" className="oh-link" onClick={() => addDate(false)}>
                        + Add a date
                      </button>
                      <button type="button" className="oh-link" onClick={() => addDate(true)}>
                        + Add a range
                      </button>
                      {holiday.yearly && (
                        <button
                          type="button"
                          className="oh-link"
                          onClick={addRule}
                        >
                          + Add a holiday that moves, like Thanksgiving
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <label htmlFor={`${id}-name`} className="oh-label">
                3. Note <span className="oh-optional">(optional)</span>
              </label>
              <div className="oh-dialog-value">
                <NoteInput
                  id={`${id}-name`}
                  className="oh-dialog-name"
                  placeholder="e.g. Closed for Christmas and New Year"
                  value={holiday.description}
                  onChange={description => update({ description })}
                />
              </div>
            </div>
          </div>

          <div className={`oh-preview${holiday.closed ? '' : ' is-special'}`} aria-live="polite">
            <span className="oh-th">Preview</span>
            {error && (
              <span className="oh-preview-note">Finish the details to see when this applies.</span>
            )}
            {!error && (
              <>
                <span className="oh-preview-rule">
                  {describeHolidayTimes(toSave)}
                  {toSave.description ? ` · ${toSave.description}` : ''}
                </span>
                <div className="oh-preview-dates">
                  <span className="oh-label">
                    {holiday.yearly || holiday.monthly ? 'Next dates' : 'Dates'}
                  </span>
                  {runs.length
                    ? runs.map(run => <span key={run.from}>{formatRun(run)}</span>)
                    : <span>No dates from today on</span>}
                </div>
                <span className="oh-preview-note">
                  Replaces the regular hours on these dates.
                </span>
              </>
            )}
          </div>
        </div>

        <div className="oh-dialog-foot">
          <span className="oh-flex" />
          <button type="button" className="oh-btn" onClick={onCancel}>Cancel</button>
          <button type="submit" className="oh-btn oh-primary oh-wide" disabled={!!error}>
            {isNew ? addLabel : 'Save changes'}
          </button>
        </div>
      </form>
    </div>
  );
}

function DateInput({
  label, value, min, invalid, focusOnMount, onChange,
}) {
  const ref = useRef(null);
  React.useEffect(() => {
    if (focusOnMount && ref.current) ref.current.focus();
  }, [focusOnMount]);
  return (
    <input
      ref={ref}
      type="date"
      className="oh-input"
      aria-label={label}
      aria-invalid={invalid}
      min={min || undefined}
      max="9999-12-31"
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  );
}

DateInput.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  min: PropTypes.string,
  invalid: PropTypes.bool,
  focusOnMount: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
};

DateInput.defaultProps = { min: '', invalid: false, focusOnMount: false };

ExceptionDialog.propTypes = {
  // The holiday to start from (holidays.js).
  value: PropTypes.shape({ description: PropTypes.string }).isRequired,
  isNew: PropTypes.bool.isRequired,
  // YYYY-MM-DD
  today: PropTypes.string.isRequired,
  // (holiday)
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default ExceptionDialog;
