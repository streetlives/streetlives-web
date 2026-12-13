import React from 'react';
import { shallow } from 'enzyme';
import ServiceSection from './ServiceSection';

const row = extra => ({
  occasion: 'COVID19', closed: false, opens_at: '09:00:00', closes_at: '17:00:00', ...extra,
});

const scheduleText = (holidaySchedules) => {
  const wrapper = shallow(<ServiceSection
    service={{ id: 'svc', name: 'Pantry', HolidaySchedules: holidaySchedules }}
    showOnMount
  />);
  return wrapper.find('InfoItem[icon="clock"]').find('div').map(line => line.text());
};

describe('ServiceSection schedule', () => {
  // The schedule leaves out hours that have already passed, so the fixtures'
  // dates only mean something on a fixed day. Jest 24 has no setSystemTime.
  const RealDate = Date;
  beforeAll(() => {
    const today = new RealDate('2026-11-01T12:00:00Z');
    global.Date = class extends RealDate {
      constructor(...args) {
        super(...(args.length ? args : [today]));
      }

      static now() {
        return today.getTime();
      }
    };
  });
  afterAll(() => {
    global.Date = RealDate;
  });

  it('shows weekly, monthly and special hours', () => {
    expect(scheduleText([
      row({ weekday: 1 }),
      row({ weekday: 5, freq: 'MONTHLY', byday: '1FR,2FR' }),
      row({
        weekday: null,
        closed: true,
        opens_at: null,
        closes_at: null,
        valid_from: '2026-12-25',
        valid_to: '2026-12-25',
        description: 'Christmas Day',
      }),
    ])).toEqual([
      'Open Monday 9 AM to 5 PM',
      '1st and 2nd Fri of every month: 9AM to 5PM',
      'Dec 25, 2026 (Christmas Day): Closed',
    ]);
  });

  it('shows recurring closures with a specific occasion', () => {
    expect(scheduleText([
      row({ weekday: 6, opens_at: '10:00:00', closes_at: '12:00:00' }),
      row({
        occasion: 'Christmas',
        closed: true,
        weekday: null,
        freq: 'YEARLY',
        byday: 'SA',
        bymonth: '12',
        bymonthday: '26,27,28,29,30,31',
        opens_at: null,
        closes_at: null,
      }),
    ])).toEqual([
      'Open Saturday 10 AM to 12 PM',
      'Saturdays on December 26–31, every year (Christmas): Closed',
    ]);
  });

  it('does not mark a service suspended because of a holiday closure', () => {
    const wrapper = shallow(<ServiceSection
      service={{
        id: 'svc',
        name: 'Pantry',
        HolidaySchedules: [row({ weekday: 1 }), row({
          weekday: null, closed: true, valid_from: '2026-12-25', valid_to: '2026-12-25',
        })],
      }}
      showOnMount
    />);
    expect(wrapper.text()).not.toContain('(suspended)');
  });

  it('shows a service that only has special hours, such as a one-time event', () => {
    expect(scheduleText([row({
      weekday: null,
      valid_from: '2026-11-14',
      valid_to: '2026-11-14',
      opens_at: '10:00:00',
      closes_at: '14:00:00',
    })])).toEqual(['Nov 14, 2026: 10AM to 2PM']);
  });
});
