import React from 'react';
import { mount } from 'enzyme';
import SchedulePreview from './SchedulePreview';
import { EMPTY_SCHEDULE, readSchedule } from './recurrence';
import { newHoliday, newDate } from './holidays';

const saturdays = readSchedule([{
  weekday: 'Saturday', opensAt: '09:00', closesAt: '17:00', freq: 'WEEKLY', byday: 'SA',
}], '2026-11-25');

describe('SchedulePreview', () => {
  it('says what skipping a day did, and clears it on another day', () => {
    const onEditCard = jest.fn();
    const wrapper = mount(<SchedulePreview
      schedule={saturdays}
      onEditCard={onEditCard}
      today="2026-11-25"
    />);
    const day = date => wrapper.find('button.oh-cal-day')
      .filterWhere(b => b.prop('aria-label').startsWith(date));
    const notice = () => wrapper.find('.oh-day-notice').text();

    day('Saturday, Nov 28').simulate('click');
    expect(notice()).toBe('');
    wrapper.find('button').filterWhere(b => b.text() === 'Skip this day').simulate('click');
    expect(onEditCard).toHaveBeenCalledWith(expect.anything(), 'skip', '2026-11-28');
    expect(notice()).toBe('✓ Skipped these hours on Sat, Nov 28. Save the hours to keep it.');

    day('Saturday, Nov 21').simulate('click');
    expect(notice()).toBe('');
  });

  it('says Closed on a holiday, and opens it to edit', () => {
    const onEditHoliday = jest.fn();
    const christmasEve = newHoliday({
      description: 'Christmas Eve', yearly: true, dates: [newDate({ from: '2026-12-24' })],
    });
    const wrapper = mount(<SchedulePreview
      schedule={{ ...saturdays, holidays: [christmasEve] }}
      onEditHoliday={onEditHoliday}
      today="2026-12-01"
    />);
    const day = wrapper.find('button.oh-cal-day')
      .filterWhere(b => b.prop('aria-label').startsWith('Thursday, Dec 24'));

    expect(day.prop('aria-label')).toContain('closed (holiday or exception)');
    expect(day.text()).toContain('Closed');
    day.simulate('click');
    expect(wrapper.find('.oh-day-panel').text()).toContain('Closed · Christmas Eve');
    expect(wrapper.find('.oh-day-panel').text()).toContain('Every year: Dec 24');
    wrapper.find('button[aria-label="Edit Christmas Eve"]').simulate('click');
    expect(onEditHoliday).toHaveBeenCalledWith(0);
    // Different hours that day would replace it, so they can be added from here.
    expect(wrapper.text()).toContain('+ Add different hours for this day');
  });

  it('marks a holiday on a day that is closed anyway', () => {
    const wrapper = mount(<SchedulePreview
      schedule={{
        ...EMPTY_SCHEDULE,
        holidays: [newHoliday({ yearly: true, dates: [newDate({ from: '2026-12-25' })] })],
      }}
      today="2026-12-01"
    />);
    expect(wrapper.find('button.oh-cal-day')
      .filterWhere(b => b.prop('aria-label').startsWith('Friday, Dec 25'))
      .prop('className')).toContain('is-closure');
  });

  it('has no skip button when the hours can\'t be skipped, as for 24/7', () => {
    const wrapper = mount(<SchedulePreview
      schedule={saturdays}
      onEditCard={null}
      today="2026-11-25"
    />);

    wrapper.find('button.oh-cal-day')
      .filterWhere(b => b.prop('aria-label').startsWith('Saturday, Nov 28')).simulate('click');
    expect(wrapper.text()).toContain('Sat: 9AM to 5PM');
    expect(wrapper.text()).not.toContain('Skip this day');
    expect(wrapper.text()).toContain('+ Add different hours for this day');
  });
});
