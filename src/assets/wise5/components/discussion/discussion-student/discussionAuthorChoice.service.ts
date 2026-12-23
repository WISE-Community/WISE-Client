import { Injectable } from '@angular/core';
import { canonicalAuthorIds } from '../domain/authorship';

/**
 * Remembers a team's author choice for the rest of the login, so the next post in the same
 * Discussion starts from it. A Discussion component is destroyed whenever the student leaves the
 * step, so the choice cannot live there.
 *
 * It is held in memory only: signing in again loads the page again and starts empty. A choice made
 * for a different set of members is not returned, so a team that gained or lost a member chooses
 * again rather than inheriting authors who may no longer be in it.
 */
@Injectable({ providedIn: 'root' })
export class DiscussionAuthorChoiceService {
  private choices = new Map<string, { members: string; userIds: number[] }>();

  get(context: string, memberIds: number[]): number[] {
    const choice = this.choices.get(context);
    return choice != null && choice.members === signature(memberIds) ? [...choice.userIds] : [];
  }

  set(context: string, memberIds: number[], userIds: number[]): void {
    this.choices.set(context, {
      members: signature(memberIds),
      userIds: canonicalAuthorIds(userIds)
    });
  }
}

function signature(memberIds: number[]): string {
  return canonicalAuthorIds(memberIds).join(',');
}
