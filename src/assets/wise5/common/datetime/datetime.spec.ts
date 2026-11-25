import { millisecondsToDateTime } from './datetime';

describe('millisecondsToDateTime()', () => {
  it('should convert milliseconds to formatted date/time string', () => {
    expect(millisecondsToDateTime(new Date(2023, 3, 21, 22, 24).getTime())).toEqual(
      'Fri Apr 21 2023 10:24:00 PM'
    );
    expect(millisecondsToDateTime(new Date(1916, 8, 12, 1, 36).getTime())).toEqual(
      'Tue Sep 12 1916 1:36:00 AM'
    );
  });
});
