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
