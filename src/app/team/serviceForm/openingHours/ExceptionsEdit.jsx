import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';

import { nyToday } from './recurrence';
import {
  newHoliday, newDate, describeHoliday, describeHolidayDates, describeHolidayTimes,
  getHolidayError, holidayName,
} from './holidays';
import { TrashIcon } from './controls';
import ExceptionDialog from './ExceptionDialog';

// Holidays and exceptions, described, for view mode.
export function ExceptionsView({ holidays }) {
  if (!holidays.length) return null;
  return (
    <div className="mb-3">
      <div className="font-weight-bold">Holidays &amp; exceptions</div>
      {holidays.map(holiday => (
        <div key={describeHoliday(holiday)}>{describeHoliday(holiday)}</div>
      ))}
    </div>
  );
}

ExceptionsView.propTypes = {
  holidays: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
};

function ExceptionRow({
  holiday, onEdit, onRemove,
}) {
  const name = holidayName(holiday);
  const error = getHolidayError(holiday);
  const closed = describeHolidayTimes(holiday) === 'Closed';
  return (
    <div className="oh-exception">
      <div className="oh-exception-row">
        <span aria-hidden="true" className={`oh-exception-icon${closed ? '' : ' is-special'}`} />
        <strong>{name}</strong>
        <span>{error ? 'Needs fixing' : describeHolidayDates(holiday)}</span>
        <span>{error ? '' : describeHolidayTimes(holiday)}</span>
        <div className="oh-exception-actions">
          {!holiday.legacy && (
            <button type="button" className="oh-link" aria-label={`Edit ${name}`} onClick={onEdit}>
              Edit
            </button>
          )}
          <button
            type="button"
            className="oh-link oh-danger-link"
            aria-label={`Remove ${name}`}
            onClick={onRemove}
          >
            <TrashIcon /> Remove
          </button>
        </div>
      </div>
      {holiday.legacy && (
        <div className="oh-help oh-exception-note">
          Made with the old form, which had more options. Remove it and add it again to change it.
        </div>
      )}
      {error && (
        <div className="oh-row-error oh-error" role="alert" tabIndex={-1}>
          <span className="oh-flex"><strong>!</strong> {error.message}</span>
        </div>
      )}
    </div>
  );
}

ExceptionRow.propTypes = {
  holiday: PropTypes.shape({ description: PropTypes.string }).isRequired,
  onEdit: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};

const without = (list, index) => list.filter((_, i) => i !== index);

// The days that don't follow the regular hours, in one list: dates the service is closed or
// keeps different hours, each with one note. Closures can repeat every year, so nobody has to
// enter Christmas again next year. They're added and edited in a dialog.
function ExceptionsEdit({
  holidays, onChange, request, onRequestHandled,
}) {
  // What the dialog has open: the holiday, its index (-1 for a new one), and where focus goes
  // back to.
  const [editing, setEditing] = useState(null);

  // The calendar can ask for a holiday to be edited ({ index }) or for different hours on a
  // date ({ date }).
  useEffect(() => {
    if (!request) return;
    const opener = document.activeElement;
    if (request.index !== undefined && holidays[request.index]) {
      setEditing({ value: holidays[request.index], index: request.index, opener });
    } else if (request.date) {
      setEditing({
        value: newHoliday({
          closed: false,
          hours: [{ opensAt: '09:00', closesAt: '17:00' }],
          dates: [newDate({ from: request.date })],
        }),
        index: -1,
        opener,
      });
    }
    onRequestHandled();
  }, [request, holidays, onRequestHandled]);

  const open = (value, index, e) => setEditing({ value, index, opener: e.currentTarget });
  const close = () => {
    const { opener } = editing;
    setEditing(null);
    if (opener && opener.isConnected) opener.focus();
  };
  const save = (holiday) => {
    onChange(editing.index >= 0
      ? holidays.map((other, i) => (i === editing.index ? holiday : other))
      : [...holidays, holiday]);
    close();
  };

  return (
    <section className="oh-section" aria-labelledby="oh-exceptions">
      <div className="oh-section-head">
        <h2 id="oh-exceptions">Holidays &amp; exceptions</h2>
        <button type="button" className="oh-btn" onClick={e => open(newHoliday(), -1, e)}>
          + Add holiday or exception
        </button>
      </div>
      <p className="oh-help">
        Dates this service is closed or keeps different hours. These replace the regular hours.
      </p>

      {!!holidays.length && (
        <div className="oh-table">
          {holidays.map((holiday, i) => (
            <ExceptionRow
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              holiday={holiday}
              onEdit={e => open(holiday, i, e)}
              onRemove={() => onChange(without(holidays, i))}
            />
          ))}
        </div>
      )}

      {editing && (
        <ExceptionDialog
          value={editing.value}
          isNew={editing.index < 0}
          today={nyToday()}
          onSave={save}
          onCancel={close}
        />
      )}
    </section>
  );
}

ExceptionsEdit.propTypes = {
  holidays: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  // (holidays)
  onChange: PropTypes.func.isRequired,
  // From the calendar: { index } of a holiday to edit, or { date } to add different hours on.
  request: PropTypes.shape({ index: PropTypes.number, date: PropTypes.string }),
  onRequestHandled: PropTypes.func,
};

ExceptionsEdit.defaultProps = { request: null, onRequestHandled: () => {} };

export default ExceptionsEdit;
