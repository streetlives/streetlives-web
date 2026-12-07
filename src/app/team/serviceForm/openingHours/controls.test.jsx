import React from 'react';
import { mount } from 'enzyme';
import { NoteInput, NOTE_MAX_LENGTH } from './controls';

const render = value => mount((
  <NoteInput id="note" value={value} onChange={() => {}} help="Optional." />
));

describe('NoteInput', () => {
  it('counts the characters up to the limit, and stops there', () => {
    const wrapper = render('Bring ID');

    expect(wrapper.find('input').prop('maxLength')).toBe(NOTE_MAX_LENGTH);
    expect(wrapper.find('#note-count').text()).toBe(`Optional. 8/${NOTE_MAX_LENGTH}`);
    expect(wrapper.find('input').prop('aria-invalid')).toBe(false);
  });

  it('keeps a longer note saved before the limit, asking to shorten it', () => {
    const wrapper = render('x'.repeat(NOTE_MAX_LENGTH + 5));

    expect(wrapper.find('input').prop('maxLength')).toBeUndefined();
    expect(wrapper.find('input').prop('aria-invalid')).toBe(true);
    expect(wrapper.find('#note-count').text())
      .toBe(`! 5 characters over the ${NOTE_MAX_LENGTH} that fit in about two lines on YourPeer.`
        + ' Please shorten it.');
  });
});
