import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Notification } from '../../../../../app/domain/notification';
import { PostId } from './directReply';

export interface DiscussionReplyTarget {
  nodeId: string;
  componentId: string;
  replyId: PostId;
}

/**
 * The reply a Discussion alert was sent for, or null for an alert saved before the reply was
 * recorded. The server can return `data` as a JSON string.
 */
export function getNotifiedReplyId(notification: Notification): PostId | null {
  if (notification?.type !== 'DiscussionReply') {
    return null;
  }
  let data = notification.data;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  const replyId = data?.replyId;
  if (
    (typeof replyId === 'number' && Number.isFinite(replyId)) ||
    (typeof replyId === 'string' && replyId.length > 0)
  ) {
    return replyId;
  }
  return null;
}

/**
 * Carries the reply an alert points at from the alerts dialog to the Discussion that shows it. The
 * Discussion may not exist yet when the alert is opened, so the target waits here until it is taken.
 */
@Injectable({ providedIn: 'root' })
export class DiscussionReplyNavigation {
  private readonly pending = new BehaviorSubject<DiscussionReplyTarget>(null);
  readonly target$ = this.pending.asObservable();

  open(target: DiscussionReplyTarget): void {
    this.pending.next(target);
  }

  take(target: DiscussionReplyTarget): void {
    if (this.pending.value === target) {
      this.pending.next(null);
    }
  }
}
