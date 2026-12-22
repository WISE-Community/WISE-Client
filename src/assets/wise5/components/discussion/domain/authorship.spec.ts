import {
  AUTHOR_FIELD,
  canonicalAuthorIds,
  isUserId,
  readAuthorField,
  resolveAuthors
} from './authorship';

const roster = new Map<number, number[]>([
  [10, [7]],
  [11, [8, 9]],
  [12, []]
]);
const membersOf = (workgroupId: number) => roster.get(workgroupId);

function post(workgroupId: number, studentData: any = {}): any {
  return { id: 1, workgroupId, studentData };
}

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

  describe('readAuthorField', () => {
    it('tells a post saved before the field existed from one that recorded it', () => {
      expect(readAuthorField({}).kind).toEqual('absent');
      expect(readAuthorField(null).kind).toEqual('absent');
      expect(readAuthorField({ [AUTHOR_FIELD]: [9, 8, 8] })).toEqual({
        kind: 'valid',
        userIds: [8, 9]
      });
    });

    it('keeps a malformed record invalid rather than reading it as absent', () => {
      for (const value of [null, [], 'x', [0], [-1], [1.5], ['8'], [8, null], {}]) {
        expect(readAuthorField({ [AUTHOR_FIELD]: value }).kind)
          .withContext(JSON.stringify(value))
          .toEqual('invalid');
      }
    });
  });

  describe('resolveAuthors', () => {
    it('uses the recorded authors, even ones no longer on the roster', () => {
      expect(resolveAuthors(post(10, { [AUTHOR_FIELD]: [99] }), membersOf)).toEqual({
        userIds: [99],
        source: 'recorded'
      });
    });

    it('uses the recorded authors of a team rather than its current members', () => {
      expect(resolveAuthors(post(11, { [AUTHOR_FIELD]: [9] }), membersOf)).toEqual({
        userIds: [9],
        source: 'recorded'
      });
    });

    it('infers the only member of a workgroup for a post without a record', () => {
      expect(resolveAuthors(post(10), membersOf)).toEqual({ userIds: [7], source: 'inferred' });
    });

    it('does not infer an author for a team, an empty workgroup or one off the roster', () => {
      for (const workgroupId of [11, 12, 13]) {
        expect(resolveAuthors(post(workgroupId), membersOf))
          .withContext(String(workgroupId))
          .toEqual({ userIds: [], source: 'unknown' });
      }
    });

    it('does not replace an invalid record with an inference', () => {
      expect(resolveAuthors(post(10, { [AUTHOR_FIELD]: [] }), membersOf)).toEqual({
        userIds: [],
        source: 'invalid'
      });
    });
  });
});
