import {
  canAddBreak, suggestedBreak, breakError, splitRangeAtBreak,
} from './breakRange';

describe('splitting an opening range with a break', () => {
  const range = { opensAt: '10:00', closesAt: '18:00', description: 'Training' };

  it('requires a 45 minute same-day opening range', () => {
    expect(canAddBreak({ opensAt: '10:00', closesAt: '10:44' })).toBe(false);
    expect(canAddBreak({ opensAt: '10:00', closesAt: '10:45' })).toBe(true);
    expect(canAddBreak({ opensAt: '22:00', closesAt: '02:00' })).toBe(false);
    expect(canAddBreak({ opensAt: '', closesAt: '18:00' })).toBe(false);
  });

  it('suggests a valid break and converts the range to two open ranges', () => {
    const suggestion = suggestedBreak(range);
    expect(breakError(range, suggestion.start, suggestion.end)).toBeNull();
    expect(splitRangeAtBreak(range, '13:00', '13:30')).toEqual([
      { opensAt: '10:00', closesAt: '13:00', description: 'Training' },
      { opensAt: '13:30', closesAt: '18:00', description: 'Training' },
    ]);
    expect(splitRangeAtBreak({ opensAt: '10:00', closesAt: '10:45' }, '10:15', '10:30'))
      .toEqual([{ opensAt: '10:00', closesAt: '10:15' }, { opensAt: '10:30', closesAt: '10:45' }]);
  });

  it('defaults near the middle with full hour starts and scales down by 15 minutes', () => {
    expect(suggestedBreak({ opensAt: '09:00', closesAt: '17:00' }))
      .toEqual({ start: '12:00', end: '13:00' });
    expect(suggestedBreak(range)).toEqual({ start: '13:00', end: '14:00' });
    expect(suggestedBreak({ opensAt: '10:00', closesAt: '11:15' }))
      .toEqual({ start: '10:15', end: '11:00' });
    expect(suggestedBreak({ opensAt: '10:00', closesAt: '11:00' }))
      .toEqual({ start: '10:15', end: '10:45' });
    expect(suggestedBreak({ opensAt: '10:00', closesAt: '10:45' }))
      .toEqual({ start: '10:15', end: '10:30' });
  });

  it('rejects a gap outside the range, a short segment, a short break, and reversed times', () => {
    expect(breakError(range, '09:45', '10:15')).toMatch(/before and after/);
    expect(breakError(range, '17:45', '18:15')).toMatch(/before and after/);
    expect(breakError(range, '10:10', '10:30')).toMatch(/before and after/);
    expect(breakError(range, '13:00', '13:10')).toMatch(/at least 15 minutes/);
    expect(breakError(range, '13:30', '13:00')).toMatch(/later than break start/);
    expect(splitRangeAtBreak(range, '13:00', '13:10')).toBeNull();
  });
});
