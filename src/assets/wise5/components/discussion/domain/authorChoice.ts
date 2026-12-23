import { canonicalAuthorIds, isUserId } from './authorship';

export interface TeamMember {
  id: number;
  name: string;
}

/**
 * What a submit must carry as its authors.
 *
 * - omit: no author field is written at all, which keeps "unknown" from being confused with
 *   "nobody". Preview and authoring have no real members, and an author may leave recording off.
 * - unavailable: a real student session without its member list. Posting is blocked rather than
 *   sent without authors, since a silently missing record is the gap the field exists to close.
 * - single: the only member, recorded without asking.
 * - choose: a team, which must pick at least one of its members.
 */
export type AuthorRequirement =
  | { kind: 'omit' }
  | { kind: 'unavailable' }
  | { kind: 'single'; userId: number }
  | { kind: 'choose'; members: TeamMember[] };

export type AuthorsForSubmit = { ok: true; userIds?: number[] } | { ok: false };

/**
 * The names are listed in the same order as the ids, both coming from the workgroup's member list.
 * If the two disagree in length, members are numbered instead of risking a name on the wrong id.
 */
export function getTeamMembers(userIds: unknown, names: string[]): TeamMember[] {
  if (!Array.isArray(userIds) || !userIds.every(isUserId)) {
    return [];
  }
  const namesMatch = names.length === userIds.length;
  return userIds.map((id, index) => ({
    id,
    name: namesMatch && names[index].trim() !== '' ? names[index].trim() : `#${index + 1}`
  }));
}

export function getAuthorRequirement(omit: boolean, members: TeamMember[]): AuthorRequirement {
  if (omit) {
    return { kind: 'omit' };
  }
  const distinct = canonicalAuthorIds(members.map((member) => member.id));
  if (distinct.length === 0) {
    return { kind: 'unavailable' };
  }
  if (distinct.length === 1) {
    return { kind: 'single', userId: distinct[0] };
  }
  return { kind: 'choose', members };
}

/** Only current members of the team can be chosen, and a team must choose at least one. */
export function authorsForSubmit(
  requirement: AuthorRequirement,
  selection: number[] | null | undefined
): AuthorsForSubmit {
  switch (requirement.kind) {
    case 'omit':
      return { ok: true };
    case 'unavailable':
      return { ok: false };
    case 'single':
      return { ok: true, userIds: [requirement.userId] };
    case 'choose': {
      const memberIds = new Set(requirement.members.map((member) => member.id));
      const chosen = canonicalAuthorIds(selection ?? []);
      if (chosen.length === 0 || !chosen.every((id) => memberIds.has(id))) {
        return { ok: false };
      }
      return { ok: true, userIds: chosen };
    }
  }
}
