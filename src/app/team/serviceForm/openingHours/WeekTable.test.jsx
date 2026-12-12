import React, { useState } from 'react';
import { mount } from 'enzyme';
import WeekTable from './WeekTable';
import { groupAtoms, newAtom } from './recurrence';

const render = atoms => mount(<WeekTable
  cards={groupAtoms(atoms)}
  onAtoms={() => {}}
  onOpenCard={() => {}}
/>);
const dayRow = (wrapper, day) => wrapper.find('.oh-day').filterWhere(row =>
  row.find('.oh-day-name').text() === day);

describe('WeekTable', () => {
  it('keeps a day open with its hours when its repeat settings change', () => {
    const wrapper = render([newAtom({ day: 'Monday', months: ['6', '7'] })]);
    const monday = dayRow(wrapper, 'Monday');

    expect(monday.find('button[role="switch"]').prop('aria-checked')).toBe(true);
    expect(monday.find('input[type="time"]').map(input => input.prop('value')))
      .toEqual(['09:00', '17:00']);
    expect(monday.text()).toContain('↻ Mon, in Jun and Jul');
    expect(monday.find('.oh-pattern')).toHaveLength(0);
  });

  it('lists a pattern under a day that also has weekly hours', () => {
    const wrapper = render([
      newAtom({ day: 'Saturday' }),
      newAtom({
        day: 'Saturday', freq: 'MONTHLY', weeks: ['1'], opensAt: '18:00', closesAt: '20:00',
      }),
    ]);
    const saturday = dayRow(wrapper, 'Saturday');

    expect(saturday.find('input[type="time"]').first().prop('value')).toBe('09:00');
    expect(saturday.find('.oh-pattern').text()).toContain('1st Sat of every month');
  });

  it('opens repeat settings for just the day of the row', () => {
    const onOpenCard = jest.fn();
    const wrapper = mount(<WeekTable
      cards={groupAtoms([newAtom({ day: 'Monday' }), newAtom({ day: 'Tuesday' })])}
      onAtoms={() => {}}
      onOpenCard={onOpenCard}
    />);

    wrapper.find('button[aria-label="Repeat settings for Monday"]').simulate('click');
    expect(onOpenCard.mock.calls[0][0].days).toEqual(['Monday']);
  });

  it('shows a day with no hours as closed', () => {
    const sunday = dayRow(render([newAtom({ day: 'Monday' })]), 'Sunday');

    expect(sunday.find('button[role="switch"]').prop('aria-checked')).toBe(false);
    expect(sunday.text()).toContain('Closed');
  });

  it('adds a validated break to the draft and immediately shows two time ranges', () => {
    function Editable() {
      const [current, setCurrent] = useState([
        newAtom({ day: 'Monday', opensAt: '10:00', closesAt: '18:00' }),
      ]);
      return (
        <WeekTable
          cards={groupAtoms(current)}
          onAtoms={update => setCurrent(update(current))}
          onOpenCard={() => {}}
        />
      );
    }
    const wrapper = mount(<Editable />);
    const monday = () => dayRow(wrapper, 'Monday');
    monday().find('button[aria-label="Add a break to Monday\'s range 1"]').simulate('click');
    expect(monday().find('button[aria-label="Add a break to Monday\'s range 1"]')
      .prop('aria-expanded'))
      .toBe(true);
    const dialog = () => monday().find('[role="dialog"][aria-label="Add a break on Monday"]');
    dialog().find('input[aria-label="Monday break starts"]')
      .simulate('change', { target: { value: '13:00' } });
    dialog().find('input[aria-label="Monday break ends"]')
      .simulate('change', { target: { value: '13:10' } });
    expect(dialog().find('button').filterWhere(button => button.text() === 'Add break')
      .prop('disabled'))
      .toBe(true);
    dialog().find('input[aria-label="Monday break ends"]')
      .simulate('change', { target: { value: '13:30' } });
    dialog().find('button').filterWhere(button => button.text() === 'Add break').simulate('click');
    expect(monday().find('.oh-range')).toHaveLength(2);
    expect(monday().find('.oh-range input[type="time"]').map(input => input.prop('value')))
      .toEqual(['10:00', '13:00', '13:30', '18:00']);
    expect(monday().find('[role="dialog"]')).toHaveLength(0);
    wrapper.unmount();
  });

  it('leaves the separator noninteractive for ranges shorter than 45 minutes', () => {
    const monday = dayRow(render([
      newAtom({ day: 'Monday', opensAt: '10:00', closesAt: '10:44' }),
    ]), 'Monday');
    expect(monday.find('.oh-range-separator')).toHaveLength(1);
    expect(monday.find('button[aria-label="Add a break to Monday\'s range 1"]')).toHaveLength(0);
  });

  describe('focuses the new opening time', () => {
    // A table that keeps its own hours, in the page so focus works.
    function Editable({ atoms }) {
      const [current, setCurrent] = useState(atoms);
      return (
        <WeekTable
          cards={groupAtoms(current)}
          onAtoms={update => setCurrent(update(current))}
          onOpenCard={() => {}}
        />
      );
    }
    const renderInPage = atoms => mount(<Editable atoms={atoms} />, {
      attachTo: document.body.appendChild(document.createElement('div')),
    });
    const focused = () => document.activeElement.getAttribute('aria-label');

    it('when a day is switched on', () => {
      const wrapper = renderInPage([newAtom({ day: 'Monday' })]);
      dayRow(wrapper, 'Tuesday').find('button[role="switch"]').simulate('click');
      expect(focused()).toBe('Tuesday opens');
      wrapper.detach();
    });

    it('when a range is added', () => {
      const wrapper = renderInPage([newAtom({ day: 'Monday' })]);
      dayRow(wrapper, 'Monday').find('button[aria-label="Add a time range on Monday"]')
        .simulate('click');
      expect(focused()).toBe('Monday opens (range 2)');
      wrapper.detach();
    });

    it('and nothing else on later edits', () => {
      const wrapper = renderInPage([newAtom({ day: 'Monday' })]);
      dayRow(wrapper, 'Tuesday').find('button[role="switch"]').simulate('click');
      document.activeElement.blur();
      dayRow(wrapper, 'Monday').find('input[aria-label="Monday closes"]')
        .simulate('change', { target: { value: '18:00' } });
      expect(document.activeElement).toBe(document.body);
      wrapper.detach();
    });
  });
});
