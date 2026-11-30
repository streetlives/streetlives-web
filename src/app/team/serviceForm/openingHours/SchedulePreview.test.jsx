import React from 'react';
import { mount } from 'enzyme';
import SchedulePreview from './SchedulePreview';
import { EMPTY_SCHEDULE, newClosure, readSchedule } from './recurrence';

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

  it('doesn\'t say the day is open after skipping a closure, as it may still be closed', () => {
    const onSkipClosure = jest.fn();
    const wrapper = mount(<SchedulePreview
      schedule={{ ...EMPTY_SCHEDULE, closures: [newClosure({ monthDays: '24' })] }}
      onSkipClosure={onSkipClosure}
      today="2026-12-01"
    />);

    wrapper.find('button.oh-cal-day')
      .filterWhere(b => b.prop('aria-label').startsWith('Thursday, Dec 24')).simulate('click');
    wrapper.find('button').filterWhere(b => b.text() === 'Open as usual this time')
      .simulate('click');
    expect(onSkipClosure).toHaveBeenCalledWith(0, '2026-12-24', false);
    expect(wrapper.find('.oh-day-notice').text())
      .toBe('✓ Skipped this closure on Thu, Dec 24. Save the hours to keep it.');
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
    expect(wrapper.text()).toContain('+ Add special hours for this day');
  });
});
