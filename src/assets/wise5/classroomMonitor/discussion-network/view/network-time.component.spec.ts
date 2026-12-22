import { formatDuration } from './network-time.component';

describe('formatDuration', () => {
  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  it('rounds to the minute below a day and to the hour above it', () => {
    expect(formatDuration(29 * 1000)).toEqual('under a minute');
    expect(formatDuration(31 * 1000)).toEqual('1 min');
    expect(formatDuration(59 * MINUTE + 40 * 1000)).toEqual('1 h');
    expect(formatDuration(2 * HOUR + 5 * MINUTE)).toEqual('2 h 5 min');
    expect(formatDuration(DAY - 10 * 1000)).toEqual('1 d');
    expect(formatDuration(3 * DAY + 4 * HOUR + 20 * MINUTE)).toEqual('3 d 4 h');
    expect(formatDuration(2 * DAY + 23 * HOUR + 40 * MINUTE)).toEqual('3 d');
  });
});
