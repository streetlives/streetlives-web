// A break turns one same-day opening range into two open ranges. Each open segment and the
// closed gap must last at least 15 minutes, so ranges under 45 minutes cannot be split.
const MIN_PART_MINUTES = 15;

const minutes = (time) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) return null;
  const [hour, minute] = time.split(':').map(Number);
  return (hour * 60) + minute;
};

const clock = value => (
  `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
);

export const canAddBreak = (range) => {
  const from = minutes(range.opensAt);
  const to = minutes(range.closesAt);
  return from != null && to != null && to - from >= MIN_PART_MINUTES * 3;
};

export const suggestedBreak = (range) => {
  if (!canAddBreak(range)) return null;
  const from = minutes(range.opensAt);
  const to = minutes(range.closesAt);
  const duration = Math.min(60, Math.floor((to - from - 2 * MIN_PART_MINUTES) / 15) * 15);
  const earliest = from + MIN_PART_MINUTES;
  const latest = to - MIN_PART_MINUTES - duration;
  const ideal = (from + to - duration) / 2;
  const quarterHours = [];
  for (let candidate = Math.ceil(earliest / 15) * 15; candidate <= latest; candidate += 15) {
    quarterHours.push(candidate);
  }
  const fullHours = quarterHours.filter(candidate => candidate % 60 === 0);
  const choices = fullHours.length ? fullHours : quarterHours.length ? quarterHours : [earliest];
  const start = choices.reduce((best, candidate) => (
    Math.abs(candidate - ideal) < Math.abs(best - ideal) ? candidate : best
  ));
  return { start: clock(start), end: clock(start + duration) };
};

export const breakError = (range, start, end) => {
  const [from, to, lower, upper] = [range.opensAt, range.closesAt, start, end].map(minutes);
  if ([from, to, lower, upper].some(value => value == null)) return 'Enter both break times.';
  if (lower >= upper) return 'Break end must be later than break start.';
  if (lower - from < MIN_PART_MINUTES || to - upper < MIN_PART_MINUTES) {
    return 'Keep at least 15 minutes of opening hours before and after the break.';
  }
  if (upper - lower < MIN_PART_MINUTES) return 'The break must last at least 15 minutes.';
  return null;
};

export const splitRangeAtBreak = (range, start, end) => {
  if (!canAddBreak(range) || breakError(range, start, end)) return null;
  return [
    { ...range, closesAt: start },
    { ...range, opensAt: end },
  ];
};
