/* eslint-disable import/no-extraneous-dependencies */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import ExceptionDialog from './ExceptionDialog';
import { holidayRows, newHoliday, readHolidays } from './holidays';

const today = '2026-12-11';

it('adds a first-week closure and lets it be edited after loading saved rows', () => {
  const onSave = jest.fn();
  const { unmount } = render(<ExceptionDialog
    value={newHoliday()}
    isNew
    today={today}
    onSave={onSave}
    onCancel={() => {}}
  />);

  fireEvent.click(screen.getByRole('radio', { name: 'Every month' }));
  fireEvent.click(screen.getByRole('button', { name: '1st–7th' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add closure' }));
  expect(holidayRows(onSave.mock.calls[0][0]))
    .toEqual([{ closed: true, freq: 'MONTHLY', bymonthday: '1,2,3,4,5,6,7' }]);
  unmount();

  const [saved] = readHolidays(holidayRows(onSave.mock.calls[0][0]), today);
  const onEdit = jest.fn();
  render(<ExceptionDialog
    value={saved}
    isNew={false}
    today={today}
    onSave={onEdit}
    onCancel={() => {}}
  />);
  expect(screen.getByRole('radio', { name: 'Every month' }).getAttribute('aria-checked'))
    .toBe('true');
  fireEvent.click(screen.getByRole('button', { name: '8th–14th' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(holidayRows(onEdit.mock.calls[0][0]))
    .toEqual([{ closed: true, freq: 'MONTHLY', bymonthday: '8,9,10,11,12,13,14' }]);
});
