import { mapStateToProps } from './OpeningHours';
import { applySchedule, readSchedule, toApiRow } from '../serviceForm/openingHours/recurrence';
import { intervalsOn } from '../serviceForm/openingHours/scheduleRules';

const ownProps = { match: { params: { locationId: 'location', serviceId: 'mail' } } };

test('the service editor previews and retains a named yearly closure', () => {
  const rows = [
    {
      weekday: 3,
      closed: false,
      opens_at: '09:00:00',
      closes_at: '13:00:00',
      freq: 'WEEKLY',
      byday: 'WE',
      occasion: 'COVID19',
    },
    {
      closed: true,
      freq: 'YEARLY',
      interval: 1,
      bymonth: '9',
      bymonthday: '1,2,3,4,5,6,7',
      occasion: 'Recurring closure',
    },
  ];
  const state = {
    locations: { location: { Services: [{ id: 'mail', HolidaySchedules: rows }] } },
    locationErrors: {},
  };
  const selected = mapStateToProps(state, ownProps).value;
  expect(selected).toHaveLength(2);

  const saved = applySchedule(readSchedule(selected, '2026-12-13'));
  expect(saved.find(row => row.freq === 'YEARLY')).toMatchObject({
    closed: true,
    occasion: 'Recurring closure',
    bymonth: '9',
    bymonthday: '1,2,3,4,5,6,7',
  });
  const apiRows = saved.map(toApiRow);
  expect(intervalsOn(apiRows, '2027-09-01')).toHaveLength(0);
  expect(intervalsOn(apiRows, '2027-09-08')).toHaveLength(1);
});
