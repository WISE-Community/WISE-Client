/**
 * Who wrote a Discussion post.
 *
 * WISE stores work per workgroup, so a team's posts do not say which member wrote them, and team
 * membership has no history: a student moved to another team takes nothing with them. When an
 * author turns recording on, each post therefore records its authors when it is submitted. The
 * authors are chosen by the students themselves; the platform does not verify them.
 */
export const AUTHOR_FIELD = 'authorUserIds';

export function isUserId(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

/** Deduplicated and ascending, so two records of the same authors compare equal. */
export function canonicalAuthorIds(userIds: number[]): number[] {
  return [...new Set(userIds)].sort((a, b) => a - b);
}

/**
 * No team is this large, so a longer author list cannot be a real record and is refused.
 */
export const MAX_RECORDED_AUTHORS = 10;

export type AuthorField =
  { kind: 'absent' } | { kind: 'valid'; userIds: number[] } | { kind: 'invalid'; value: unknown };

/**
 * - recorded: the authors the team ticked when it sent the post
 * - invalid: the field is present but is not a list of user IDs
 * - inferred: no record, and the workgroup has exactly one member now
 * - unknown: no record, and the workgroup has several members now or is not on the roster
 */
export type AuthorSource = 'recorded' | 'invalid' | 'inferred' | 'unknown';

export interface ResolvedAuthors {
  userIds: number[];
  source: AuthorSource;
}

/**
 * A present but malformed field stays invalid. Replacing it with an inference from today's roster
 * would hide a broken record behind data from another source.
 */
export function readAuthorField(studentData: any): AuthorField {
  if (studentData == null || !(AUTHOR_FIELD in studentData)) {
    return { kind: 'absent' };
  }
  const value = studentData[AUTHOR_FIELD];
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_RECORDED_AUTHORS ||
    !value.every(isUserId)
  ) {
    return { kind: 'invalid', value };
  }
  return { kind: 'valid', userIds: canonicalAuthorIds(value) };
}

/**
 * Recorded authors are kept as recorded, not intersected with the current roster: a student who
 * has since moved team or left the class still wrote the post. A post without a record is
 * inferred only when its workgroup has exactly one member now, which today's roster cannot prove
 * was true when it was written, so the source is always reported next to the authors.
 *
 * @param membersOf the current members of a workgroup, or undefined when it is not on the roster
 */
export function resolveAuthors(
  post: any,
  membersOf: (workgroupId: number) => number[] | undefined
): ResolvedAuthors {
  const field = readAuthorField(post?.studentData);
  if (field.kind === 'valid') {
    return { userIds: field.userIds, source: 'recorded' };
  }
  if (field.kind === 'invalid') {
    return { userIds: [], source: 'invalid' };
  }
  const members = canonicalAuthorIds((membersOf(post?.workgroupId) ?? []).filter(isUserId));
  if (members.length === 1) {
    return { userIds: members, source: 'inferred' };
  }
  return { userIds: [], source: 'unknown' };
}
