import { getThreadRootId, PostId } from './directReply';

/** Why students do not see a post: its own flag, or the flag on the root of its thread. */
export type HiddenReason = 'post' | 'thread' | null;

/** A post is hidden when the latest inappropriate-flag annotation on it says Delete. */
export function getHiddenPostIds(annotations: any[]): Set<PostId> {
  const latest = new Map<PostId, any>();
  for (const annotation of annotations ?? []) {
    if (annotation?.type !== 'inappropriateFlag' || annotation.studentWorkId == null) {
      continue;
    }
    const previous = latest.get(annotation.studentWorkId);
    if (previous == null || getTime(annotation) >= getTime(previous)) {
      latest.set(annotation.studentWorkId, annotation);
    }
  }
  const hidden = new Set<PostId>();
  for (const [postId, annotation] of latest) {
    if (annotation.data?.action === 'Delete') {
      hidden.add(postId);
    }
  }
  return hidden;
}

/** Students load a thread from its root, so hiding the root hides every reply under it. */
export function getHiddenReason(post: any, hiddenPostIds: Set<PostId>): HiddenReason {
  if (post == null) {
    return null;
  }
  if (hiddenPostIds.has(post.id)) {
    return 'post';
  }
  return hiddenPostIds.has(getThreadRootId(post)) ? 'thread' : null;
}

function getTime(record: any): number {
  return record.serverSaveTime ?? record.clientSaveTime ?? 0;
}
