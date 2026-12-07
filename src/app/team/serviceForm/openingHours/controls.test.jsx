import React from 'react';
import { mount } from 'enzyme';
import { NoteInput, NOTE_MAX_LENGTH } from './controls';

const render = value => mount((
  <NoteInput id="note" value={value} onChange={() => {}} help="Optional." />
));

describe('NoteInput', () => {
  it('stops at the limit, showing only its help', () => {
    const wrapper = render('Bring ID');

    expect(wrapper.find('input').prop('maxLength')).toBe(NOTE_MAX_LENGTH);
    expect(wrapper.find('#note-help').text()).toBe('Optional.');
    expect(wrapper.find('input').prop('aria-invalid')).toBe(false);
  });

  it('shows nothing below it without help', () => {
    const wrapper = mount(<NoteInput id="note" value="" onChange={() => {}} />);

    expect(wrapper.find('#note-help')).toHaveLength(0);
    expect(wrapper.find('input').prop('aria-describedby')).toBeUndefined();
  });

  it('keeps a longer note saved before the limit, asking to shorten it', () => {
    const wrapper = render('x'.repeat(NOTE_MAX_LENGTH + 5));

    expect(wrapper.find('input').prop('maxLength')).toBeUndefined();
    expect(wrapper.find('input').prop('aria-invalid')).toBe(true);
    expect(wrapper.find('#note-help').text())
      .toBe(`! 5 characters over the ${NOTE_MAX_LENGTH} that fit in about two lines on YourPeer.`
        + ' Please shorten it.');
  });
});
