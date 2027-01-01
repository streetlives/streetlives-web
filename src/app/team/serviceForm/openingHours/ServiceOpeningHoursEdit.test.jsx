import React from 'react';
import { shallow } from 'enzyme';
import ServiceOpeningHoursEdit from './ServiceOpeningHoursEdit';
import PatternDrawer from './PatternDrawer';
import { NoteInput, Segmented } from './controls';
import { DAYS } from '../../../../Constants';
import {
  groupAtoms, describeCard, updateCard, updateRange, cardOnDay, nyToday,
} from './recurrence';
import { newHoliday, newDate } from './holidays';

const CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const allDayEveryDay = byday => DAYS.map((weekday, i) => ({
  weekday,
  opensAt: '00:00',
  closesAt: '23:59',
  ...(byday ? { freq: 'MONTHLY', byday: `${byday}${CODES[i]}` } : {}),
}));
const saturday = {
  weekday: 'Saturday', opensAt: '09:00', closesAt: '17:00', freq: 'WEEKLY', byday: 'SA',
};

const render = (value, viewMode, updateValue = () => {}) => shallow(<ServiceOpeningHoursEdit
  value={value}
  viewMode={viewMode}
  supportsRecurrence
  updateValue={updateValue}
  onCancel={() => {}}
/>);
const cardsOf = wrapper => groupAtoms(wrapper.state('schedule').atoms);

describe('ServiceOpeningHoursEdit', () => {
  it('treats round-the-clock hours on every day as 24/7', () => {
    expect(render(allDayEveryDay(), false).state('active')).toBe(0);
  });

  it('keeps round-the-clock hours on the 1st week of each month as not 24/7', () => {
    const wrapper = render(allDayEveryDay('1'), false);

    expect(wrapper.state('active')).toBe(1);
    expect(cardsOf(wrapper).map(describeCard))
      .toEqual(['1st week of every month: 12AM to 11:59PM']);
  });

  it('describes the cards in view mode', () => {
    expect(render(allDayEveryDay('1'), true).html())
      .toContain('1st week of every month: 12AM to 11:59PM');
  });

  it('keeps a 24/7 service with a holiday closure as 24/7', () => {
    // Next year's, so the closure is still to come whenever the test runs.
    const date = `${Number(nyToday().slice(0, 4)) + 1}-12-25`;
    const christmas = { closed: true, validFrom: date, validTo: date };
    const wrapper = render([...allDayEveryDay(), christmas], true);

    expect(wrapper.state('active')).toBe(0);
    expect(wrapper.state('schedule').holidays).toHaveLength(1);
  });

  it('shows a service with only holidays as not 24/7', () => {
    const closure = {
      closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25',
    };
    expect(render([closure], true).state('active')).toBe(1);
    expect(render([{ closed: true }], true).state('active')).toBe(2);
  });

  it('keeps hours that change on a date, and saves a skipped date and a yearly holiday', () => {
    const updateValue = jest.fn();
    const wrapper = render([
      { ...saturday, validTo: '2036-11-30' },
      {
        ...saturday, opensAt: '10:00', closesAt: '14:00', validFrom: '2036-12-01',
      },
    ], false, updateValue);

    wrapper.instance().onSkipCardDate(cardsOf(wrapper)[0], 'skip', '2036-11-14');
    wrapper.instance().onHolidays([newHoliday({
      description: 'Christmas', yearly: true, dates: [newDate({ from: '2036-12-25' })],
    })]);
    wrapper.instance().updateValue();

    expect(updateValue.mock.calls[0][0]).toEqual([
      {
        closed: false,
        opensAt: '09:00',
        closesAt: '17:00',
        freq: 'WEEKLY',
        weekday: 'Saturday',
        byday: 'SA',
        validTo: '2036-11-30',
        exdates: ['2036-11-14'],
      },
      {
        closed: false,
        opensAt: '10:00',
        closesAt: '14:00',
        freq: 'WEEKLY',
        weekday: 'Saturday',
        byday: 'SA',
        validFrom: '2036-12-01',
      },
      {
        closed: true, freq: 'YEARLY', bymonth: '12', bymonthday: '25', description: 'Christmas',
      },
    ]);
  });

  it('skips and unskips one date of a card', () => {
    const wrapper = render([saturday], false);

    wrapper.instance().onSkipCardDate(cardsOf(wrapper)[0], 'skip', '2026-11-21');
    wrapper.instance().onSkipCardDate(cardsOf(wrapper)[0], 'skip', '2026-11-14');
    expect(cardsOf(wrapper)[0].exdates).toEqual(['2026-11-14', '2026-11-21']);

    wrapper.instance().onSkipCardDate(cardsOf(wrapper)[0], 'unskip', '2026-11-21');
    expect(cardsOf(wrapper)[0].exdates).toEqual(['2026-11-14']);
  });

  it('does not save a holiday that is missing its dates', () => {
    const updateValue = jest.fn();
    const wrapper = render([saturday], false, updateValue);

    wrapper.instance().onHolidays([newHoliday()]);
    expect(wrapper.instance().isValid()).toBe(false);
    expect(wrapper.instance().countProblems()).toBe(1);
    wrapper.instance().onHolidays([newHoliday({ dates: [newDate({ from: '2026-12-24' })] })]);
    expect(wrapper.instance().isValid()).toBe(true);
  });

  it('does not save while a card is missing what it needs', () => {
    const wrapper = render([{ ...saturday, weekday: 'Sunday', byday: 'SU' }], false);

    wrapper.instance().onEditCard(cardsOf(wrapper)[0])(updateCard, { interval: 2 });
    expect(wrapper.instance().isValid()).toBe(false);

    wrapper.instance().onEditCard(cardsOf(wrapper)[0])(updateCard, { validFrom: '2021-10-31' });
    expect(wrapper.instance().isValid()).toBe(true);
  });

  it('does not save hours that clash', () => {
    const wrapper = render([
      saturday,
      {
        ...saturday, freq: 'MONTHLY', byday: '1SA', opensAt: '16:00', closesAt: '20:00',
      },
    ], false);

    expect(wrapper.instance().isValid()).toBe(false);
    expect(wrapper.html()).toContain('overlap on');
  });

  it('starts "Set hours" with an empty week, which can\'t be saved yet', () => {
    const wrapper = render([], false);

    wrapper.instance().onSelect(1);
    expect(cardsOf(wrapper)).toEqual([]);
    expect(wrapper.instance().isValid()).toBe(false);
  });

  it('fills the week and saves it as one card per set of hours', () => {
    const updateValue = jest.fn();
    const wrapper = render([], false, updateValue);

    wrapper.instance().onSelect(1);
    wrapper.instance().onQuickFill(true);
    expect(cardsOf(wrapper).map(describeCard)).toEqual(['Weekdays: 9AM to 5PM']);
    wrapper.instance().updateValue();
    expect(updateValue.mock.calls[0][0]).toHaveLength(5);
  });

  it('follows the drawer\'s card as it changes, and undoes the changes on Cancel', () => {
    const wrapper = render([saturday], false);
    const [card] = cardsOf(wrapper);

    wrapper.instance().openDrawer(card, null);
    wrapper.instance().onDrawerEdit(updateCard, { freq: 'MONTHLY', weeks: ['1'] });
    expect(describeCard(wrapper.instance().drawerCard()))
      .toBe('1st Sat of every month: 9AM to 5PM');
    wrapper.instance().onDrawerEdit(updateRange, 0, { closesAt: '13:00' });
    expect(describeCard(wrapper.instance().drawerCard()))
      .toBe('1st Sat of every month: 9AM to 1PM');

    wrapper.instance().cancelDrawer();
    expect(wrapper.state('drawer')).toBeNull();
    expect(cardsOf(wrapper).map(describeCard)).toEqual(['Sat: 9AM to 5PM']);
  });

  describe('repeat settings opened from one day', () => {
    const weekdays = DAYS.slice(0, 5).map((weekday, i) => ({
      ...saturday, weekday, byday: CODES[i],
    }));
    const openMonday = () => {
      const wrapper = render(weekdays, false);
      wrapper.instance().openDrawer(cardOnDay(cardsOf(wrapper)[0], 'Monday'), null);
      return wrapper;
    };

    it('changes that day only', () => {
      const wrapper = openMonday();

      wrapper.instance().onDrawerEdit(updateCard, { months: ['6'] });
      wrapper.instance().onDrawerEdit(updateRange, 0, { closesAt: '13:00' });
      expect(cardsOf(wrapper).map(describeCard)).toEqual([
        'Mon, in Jun: 9AM to 1PM',
        'Tue–Fri: 9AM to 5PM',
      ]);
    });

    it('puts the other days back as they were on Cancel', () => {
      const wrapper = openMonday();

      wrapper.instance().onDrawerEdit(updateCard, { months: ['6'] });
      wrapper.instance().cancelDrawer();
      expect(cardsOf(wrapper).map(describeCard)).toEqual(['Weekdays: 9AM to 5PM']);
    });

    it('goes back to that day after days of the month', () => {
      const wrapper = openMonday();
      const choose = (label, value) => wrapper.find(PatternDrawer).dive()
        .find({ label }).prop('onChange')(value);

      choose('Repeat unit', 'MONTHLY');
      choose('Pick by', 'day');
      expect(wrapper.instance().drawerCard().days).toEqual([]);
      choose('Pick by', 'week');
      expect(wrapper.instance().drawerCard().days).toEqual(['Monday']);

      choose('Pick by', 'day');
      choose('Repeat unit', 'WEEKLY');
      expect(describeCard(wrapper.instance().drawerCard())).toBe('Mon: 9AM to 5PM');
    });

    it('shows all year as every month picked, and goes back to it when all are on', () => {
      const wrapper = openMonday();
      const months = () => wrapper.find(PatternDrawer).dive().find({ 'aria-label': 'Months' })
        .children();
      const click = label => months().filterWhere(chip => chip.prop('label') === label)
        .prop('onClick')();

      expect(months().map(chip => chip.prop('selected'))).toEqual(Array(12).fill(true));
      click('December');
      expect(wrapper.instance().drawerCard().months)
        .toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
      expect(months().last().prop('selected')).toBe(false);
      click('December');
      expect(wrapper.instance().drawerCard().months).toEqual([]);
    });

    it('asks before removing the hours', () => {
      const wrapper = openMonday();
      // One render of the drawer, so it remembers it's asking.
      const drawer = wrapper.find(PatternDrawer).dive();
      const button = text => drawer.find('button').filterWhere(b => b.text() === text);

      button('Remove these hours').simulate('click');
      expect(cardsOf(wrapper).map(describeCard)).toEqual(['Weekdays: 9AM to 5PM']);
      button('Keep them').simulate('click');
      button('Remove these hours').simulate('click');
      button('Remove').simulate('click');
      expect(cardsOf(wrapper).map(describeCard)).toEqual(['Tue–Fri: 9AM to 5PM']);
      expect(wrapper.state('drawer')).toBe(null);
    });
  });

  it('has one note for the whole schedule, saved on each row of hours', () => {
    const updateValue = jest.fn();
    const wrapper = render([
      { ...saturday, description: 'Bring ID' },
      {
        ...saturday, weekday: 'Monday', byday: 'MO', description: 'Arrive by 1 PM',
      },
    ], false, updateValue);
    const note = () => wrapper.find(NoteInput);

    expect(note().prop('value')).toBe('Mon: Arrive by 1 PM; Sat: Bring ID');
    note().prop('onChange')('Bring ID');
    wrapper.instance().updateValue();
    expect(updateValue.mock.calls[0][0].map(({ description }) => description))
      .toEqual(['Bring ID', 'Bring ID']);
  });

  it('shows the note for clients below the hours in view mode', () => {
    const html = render([{ ...saturday, description: ' Bring ID ' }], true).html();

    expect(html).toContain('Sat: 9AM to 5PM');
    expect(html).toContain('Note for clients:</span> Bring ID');
    expect(render([saturday], true).html()).not.toContain('Note for clients');
  });

  it('asks for different hours on a date from the calendar, adding nothing yet', () => {
    const wrapper = render([saturday], false);

    wrapper.instance().onAddSpecialHours('2026-12-24');
    expect(wrapper.state('exceptionRequest')).toEqual({ date: '2026-12-24' });
    expect(wrapper.state('schedule').holidays).toEqual([]);
  });

  it('asks for a holiday picked in the calendar to be edited', () => {
    const wrapper = render([saturday], false);

    wrapper.instance().onEditHoliday(2);
    expect(wrapper.state('exceptionRequest')).toEqual({ index: 2 });
    wrapper.instance().onExceptionRequestHandled();
    expect(wrapper.state('exceptionRequest')).toBeNull();
  });

  describe('status buttons', () => {
    const clash = [
      saturday,
      {
        ...saturday, freq: 'MONTHLY', byday: '1SA', opensAt: '16:00', closesAt: '20:00',
      },
    ];
    // Clicks a status button as a specialist would.
    const pick = (wrapper, label) => {
      const segmented = wrapper.find(Segmented);
      segmented.prop('onChange')(segmented.prop('options').find(o => o.label === label).value);
      wrapper.update();
    };
    const selected = (wrapper) => {
      const segmented = wrapper.find(Segmented);
      return segmented.prop('options').find(o => o.value === segmented.prop('value')).label;
    };

    it('offers No hours first, and selects it for a service with no hours', () => {
      const wrapper = render([], false);

      expect(wrapper.find(Segmented).prop('options').map(o => o.label))
        .toEqual(['No hours', 'Closed', 'Open 24/7', 'Set hours']);
      expect(selected(wrapper)).toBe('No hours');
      expect(wrapper.html()).toContain('This service has no hours.');
    });

    it('saves No hours as an empty list', () => {
      const updateValue = jest.fn();
      const wrapper = render([saturday], false, updateValue);

      pick(wrapper, 'No hours');
      expect(wrapper.instance().isValid()).toBe(true);
      wrapper.instance().updateValue();
      expect(updateValue.mock.calls[0][0]).toEqual([]);
    });

    it('saves No hours and Closed even when the week or holidays left behind are invalid', () => {
      const updateValue = jest.fn();
      const wrapper = render(clash, false, updateValue);
      wrapper.instance().onHolidays([newHoliday()]);
      expect(wrapper.instance().isValid()).toBe(false);

      pick(wrapper, 'No hours');
      expect(wrapper.instance().isValid()).toBe(true);
      expect(wrapper.find('.oh-savebar button.oh-primary').prop('disabled')).toBe(false);
      wrapper.instance().updateValue();

      pick(wrapper, 'Closed');
      expect(wrapper.instance().isValid()).toBe(true);
      wrapper.instance().updateValue();

      expect(updateValue.mock.calls.map(([hours]) => hours)).toEqual([[], [{ closed: true }]]);
    });

    it('keeps a selected status when it is clicked again', () => {
      const wrapper = render([saturday], false);

      ['Closed', 'No hours', 'Open 24/7', 'Set hours'].forEach((label) => {
        pick(wrapper, label);
        pick(wrapper, label);
        expect(selected(wrapper)).toBe(label);
      });
      expect(cardsOf(wrapper).map(describeCard)).toEqual(['Sat: 9AM to 5PM']);
    });

    it('brings back the week, still checked, when switching back to Set hours', () => {
      const wrapper = render(clash, false);

      pick(wrapper, 'No hours');
      pick(wrapper, 'Set hours');
      expect(cardsOf(wrapper)).toHaveLength(2);
      expect(wrapper.instance().isValid()).toBe(false);
    });

    it('saves what the last status picked says', () => {
      const updateValue = jest.fn();
      const wrapper = render([saturday], false, updateValue);

      pick(wrapper, 'Open 24/7');
      wrapper.instance().updateValue();
      pick(wrapper, 'Set hours');
      wrapper.instance().updateValue();

      const [allDay, week] = updateValue.mock.calls.map(([hours]) => hours);
      expect(allDay).toHaveLength(7);
      expect(allDay.every(row => row.opensAt === '00:00' && row.closesAt === '23:59')).toBe(true);
      expect(week).toHaveLength(1);
      expect(week[0]).toMatchObject({ weekday: 'Saturday', opensAt: '09:00', closesAt: '17:00' });
    });
  });
});
