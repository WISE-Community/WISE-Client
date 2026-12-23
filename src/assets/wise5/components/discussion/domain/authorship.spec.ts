import { canonicalAuthorIds, isUserId } from './authorship';

describe('authorship', () => {
  it('removes repeats and sorts, so the same authors always compare equal', () => {
    expect(canonicalAuthorIds([9, 8, 9])).toEqual([8, 9]);
  });

  it('accepts only positive integers as user ids', () => {
    expect([7, 0, -1, 1.5, '8', null].map(isUserId)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false
    ]);
  });
});
