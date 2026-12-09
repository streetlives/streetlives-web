import React from 'react';
import { mount } from 'enzyme';
import ExceptionsEdit, { ExceptionsView } from './ExceptionsEdit';
import {
  newHoliday, newDate, newRule, readHolidays,
} from './holidays';

const christmas = newHoliday({
  description: 'Christmas', yearly: true, dates: [newDate({ from: '2027-12-25' })],
});
const dayAfter = newHoliday({
  description: 'Day after Thanksgiving',
  closed: false,
  hours: [{ opensAt: '09:00', closesAt: '13:00' }],
  dates: [newDate({ from: '2027-11-26' })],
});
const render = (holidays, onChange = () => {}, props = {}) => mount(<ExceptionsEdit
  holidays={holidays}
  onChange={onChange}
  {...props}
/>);
const openNew = (wrapper) => {
  wrapper.find('.oh-section-head button').simulate('click');
  return wrapper;
};
const choose = (wrapper, group, label) => wrapper
  .find(`[aria-label="${group}"] button`)
  .filterWhere(button => button.text().includes(label))
  .simulate('click');
const type = (wrapper, selector, value) =>
  wrapper.find(selector).first().simulate('change', { target: { value } });
const click = (wrapper, text) => wrapper.find('button')
  .filterWhere(button => button.text() === text).simulate('click');
const submit = wrapper => wrapper.find('button[type="submit"]');

describe('ExceptionsEdit', () => {
  it('lists holidays with when they fall and what happens', () => {
    const rows = render([christmas, dayAfter]).find('.oh-exception-row');

    expect(rows.at(0).text()).toContain('Every year: Dec 25');
    expect(rows.at(0).text()).toContain('Closed');
    expect(rows.at(1).text()).toContain('Nov 26, 2027');
    expect(rows.at(1).text()).toContain('9AM to 1PM');
  });

  it('adds several dates and a range with one note', () => {
    const onChange = jest.fn();
    const wrapper = openNew(render([], onChange));

    expect(submit(wrapper).prop('disabled')).toBe(true);
    type(wrapper, 'input[aria-label="Date 1"]', '2027-11-25');
    click(wrapper, '+ Add a date');
    type(wrapper, 'input[aria-label="Date 2"]', '2027-12-25');
    click(wrapper, '+ Add a range');
    type(wrapper, 'input[aria-label="Range 3 first date"]', '2027-12-31');
    expect(wrapper.find('.oh-field-error').text()).toContain('Pick the last date');
    type(wrapper, 'input[aria-label="Range 3 last date"]', '2028-01-01');
    type(wrapper, 'input.oh-dialog-name', ' Closed for the holidays ');
    expect(wrapper.find('.oh-preview').text()).toContain('Fri, Dec 31, 2027 – Sat, Jan 1, 2028');
    wrapper.find('form').simulate('submit');

    expect(onChange.mock.calls[0][0]).toEqual([newHoliday({
      description: 'Closed for the holidays',
      dates: [
        newDate({ from: '2027-11-25' }),
        newDate({ from: '2027-12-25' }),
        newDate({ from: '2027-12-31', to: '2028-01-01', isRange: true }),
      ],
    })]);
  });

  it('repeats a closure every year, with holidays that move', () => {
    const onChange = jest.fn();
    const wrapper = openNew(render([], onChange));

    expect(wrapper.text()).not.toContain('holiday that moves');
    wrapper.find('button[role="switch"]').simulate('click');
    type(wrapper, 'input[aria-label="Date 1"]', '2027-12-25');
    click(wrapper, '+ Add a holiday that moves, like Thanksgiving');
    type(wrapper, 'select[aria-label="Month"]', '11');
    expect(wrapper.find('.oh-preview').text()).toContain('Next dates');
    expect(wrapper.find('.oh-preview').text()).toContain('Thu, Nov 25, 2027');
    wrapper.find('form').simulate('submit');

    expect(onChange.mock.calls[0][0][0]).toMatchObject({
      yearly: true,
      dates: [newDate({ from: '2027-12-25' })],
      rules: [newRule({ week: '4', day: 'Thursday', month: '11' })],
    });
  });

  it('keeps different hours to their dates', () => {
    const onChange = jest.fn();
    const wrapper = openNew(render([], onChange));

    choose(wrapper, 'What happens on these dates', 'Different hours');
    const toggle = wrapper.find('button[role="switch"]');
    expect(toggle.prop('disabled')).toBe(true);
    expect(wrapper.find(`#${toggle.prop('aria-describedby')}`).text())
      .toBe('Only closures can repeat every year. For different hours, add the dates for each '
        + 'year.');
    type(wrapper, 'input[aria-label="Date 1"]', '2027-12-24');
    expect(wrapper.find('.oh-preview-rule').text()).toContain('9AM to 5PM');
    type(wrapper, 'input[aria-label="Range 1 closes"]', '');
    expect(submit(wrapper).prop('disabled')).toBe(true);
    type(wrapper, 'input[aria-label="Range 1 closes"]', '13:00');
    wrapper.find('form').simulate('submit');

    expect(onChange.mock.calls[0][0][0]).toMatchObject({
      closed: false, yearly: false, hours: [{ opensAt: '09:00', closesAt: '13:00' }],
    });
  });

  it('turns repeating off when the hours change', () => {
    const wrapper = render([christmas]);

    wrapper.find('button[aria-label="Edit Christmas"]').simulate('click');
    choose(wrapper, 'What happens on these dates', 'Different hours');
    expect(wrapper.find('button[role="switch"]').prop('aria-checked')).toBe(false);
  });

  it('waits for a last date after the first', () => {
    const onChange = jest.fn();
    const wrapper = openNew(render([], onChange));

    click(wrapper, '+ Add a range');
    type(wrapper, 'input[aria-label="Range 1 first date"]', '2027-12-30');
    type(wrapper, 'input[aria-label="Range 1 last date"]', '2027-12-01');
    expect(wrapper.find('.oh-field-error').text()).toContain('The last date is before the first');
    wrapper.find('form').simulate('submit');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('puts what is added in place of a date not yet picked', () => {
    const onChange = jest.fn();
    const wrapper = openNew(render([], onChange));

    wrapper.find('button[role="switch"]').simulate('click');
    click(wrapper, '+ Add a holiday that moves, like Thanksgiving');
    expect(wrapper.find('input[aria-label="Date 1"]').exists()).toBe(false);
    expect(wrapper.find('.oh-field-error').exists()).toBe(false);
    click(wrapper, '+ Add a range');
    expect(wrapper.find('input[type="date"]')).toHaveLength(2);
    type(wrapper, 'input[aria-label="Range 1 first date"]', '2027-12-25');
    type(wrapper, 'input[aria-label="Range 1 last date"]', '2028-01-01');
    click(wrapper, '+ Add a date');
    type(wrapper, 'input[aria-label="Date 2"]', '2027-07-04');
    wrapper.find('form').simulate('submit');

    expect(onChange.mock.calls[0][0][0]).toMatchObject({
      yearly: true,
      dates: [
        newDate({ from: '2027-12-25', to: '2028-01-01', isRange: true }),
        newDate({ from: '2027-07-04' }),
      ],
      rules: [newRule()],
    });
  });

  it('leaves a date to pick when a closure with only moving holidays stops repeating', () => {
    const wrapper = openNew(render([]));

    wrapper.find('button[role="switch"]').simulate('click');
    click(wrapper, '+ Add a holiday that moves, like Thanksgiving');
    wrapper.find('button[role="switch"]').simulate('click');
    expect(wrapper.find('input[aria-label="Date 1"]').exists()).toBe(true);
  });

  it('saves an edit over the holiday it came from', () => {
    const onChange = jest.fn();
    const wrapper = render([christmas, dayAfter], onChange);

    wrapper.find('button[aria-label="Edit Christmas"]').simulate('click');
    type(wrapper, 'input.oh-dialog-name', 'Xmas');
    wrapper.find('form').simulate('submit');
    expect(onChange.mock.calls[0][0].map(({ description }) => description))
      .toEqual(['Xmas', 'Day after Thanksgiving']);
  });

  it('removes a holiday', () => {
    const onChange = jest.fn();
    render([christmas, dayAfter], onChange)
      .find('button[aria-label="Remove Christmas"]').simulate('click');
    expect(onChange).toHaveBeenCalledWith([dayAfter]);
  });

  it('keeps holidays made with the old form as they are, to remove', () => {
    const [lastFriday] = readHolidays([{
      closed: true, freq: 'MONTHLY', byday: '-1FR', description: 'Staff training',
    }], '2026-12-01');
    const wrapper = render([lastFriday]);

    expect(wrapper.find('.oh-exception').text()).toContain('The last Friday of every month');
    expect(wrapper.find('.oh-exception').text()).toContain('Made with the old form');
    expect(wrapper.find('button[aria-label="Edit Staff training"]')).toHaveLength(0);
    expect(wrapper.find('button[aria-label="Remove Staff training"]')).toHaveLength(1);
  });

  it('changes nothing on Cancel', () => {
    const onChange = jest.fn();
    const wrapper = openNew(render([], onChange));

    wrapper.find('.oh-dialog-foot button[type="button"]').simulate('click');
    expect(onChange).not.toHaveBeenCalled();
    expect(wrapper.update().find('form')).toHaveLength(0);
  });

  it('opens different hours on a date picked in the calendar', () => {
    const onRequestHandled = jest.fn();
    const wrapper = render([], () => {}, {
      request: { date: '2027-12-24' }, onRequestHandled,
    });

    wrapper.update();
    expect(wrapper.find('input[aria-label="Date 1"]').prop('value')).toBe('2027-12-24');
    expect(wrapper.find('.oh-preview-rule').text()).toContain('9AM to 5PM');
    expect(onRequestHandled).toHaveBeenCalled();
  });

  it('opens a holiday picked in the calendar', () => {
    const wrapper = render([christmas, dayAfter], () => {}, { request: { index: 1 } });

    wrapper.update();
    expect(wrapper.find('h2').last().text()).toBe('Edit holiday or exception');
    expect(wrapper.find('input.oh-dialog-name').prop('value')).toBe('Day after Thanksgiving');
  });

  it('describes them in view mode', () => {
    const text = mount(<div><ExceptionsView holidays={[christmas, dayAfter]} /></div>).text();

    expect(text).toContain('Every year: Dec 25 (Christmas): Closed');
    expect(text).toContain('Nov 26, 2027 (Day after Thanksgiving): 9AM to 1PM');
  });
});
