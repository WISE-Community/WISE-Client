import { MAX_MAX_REPLY_DEPTH } from './discussionSettings';

/**
 * Which post a Discussion reply answers.
 *
 * `componentStateIdReplyingTo` has always meant the thread's top-level post, and grouping,
 * notifications and export depend on that. `directReplyToComponentStateId` is written only when a
 * student answers another reply in the same thread. A reply without it answers the top-level post,
 * which is also true of every reply saved before the field existed.
 */
export const DIRECT_REPLY_FIELD = 'directReplyToComponentStateId';

export type PostId = number | string;

/** What a reply box hands to the Discussion to send. */
export interface ReplyToSend {
  text: string;
  threadRootId: PostId;
  /** Absent for a reply to the top-level post. */
  directReplyToId?: PostId;
  /** The team's author choice when the reply was sent. */
  authorUserIds?: number[];
}

export type DirectReplyTarget =
  | { kind: 'resolved'; post: any }
  | { kind: 'missingTarget'; targetId: PostId }
  | { kind: 'invalidTarget'; targetId: any; reason: InvalidTargetReason };

export type InvalidTargetReason =
  'malformedId' | 'selfReference' | 'notSubmitted' | 'otherPeriod' | 'otherThread';

export interface ReplyChain {
  /** The replies above the reply, nearest first, as far as their targets can be followed. */
  ancestors: any[];
  /** Whether the chain reaches the top-level post rather than breaking at a target not found. */
  anchored: boolean;
}

export function getThreadRootId(post: any): PostId {
  return post.studentData?.componentStateIdReplyingTo ?? post.id;
}

export function isReply(post: any): boolean {
  return post.studentData?.componentStateIdReplyingTo != null;
}

/**
 * @param reply a post for which isReply is true
 * @param postsById every post the reply may answer, which includes posts imported from connected
 * components when the reply's own component imports them
 */
export function resolveDirectReplyTarget(
  reply: any,
  postsById: Map<PostId, any>
): DirectReplyTarget {
  const studentData = reply.studentData;
  const targetId =
    DIRECT_REPLY_FIELD in studentData
      ? studentData[DIRECT_REPLY_FIELD]
      : studentData.componentStateIdReplyingTo;
  if (!isPostId(targetId)) {
    return { kind: 'invalidTarget', targetId, reason: 'malformedId' };
  }
  if (targetId === reply.id) {
    return { kind: 'invalidTarget', targetId, reason: 'selfReference' };
  }
  const target = postsById.get(targetId);
  if (target == null) {
    return { kind: 'missingTarget', targetId };
  }
  if (!target.studentData?.isSubmit) {
    return { kind: 'invalidTarget', targetId, reason: 'notSubmitted' };
  }
  if (target.periodId != null && reply.periodId != null && target.periodId !== reply.periodId) {
    return { kind: 'invalidTarget', targetId, reason: 'otherPeriod' };
  }
  if (getThreadRootId(target) !== studentData.componentStateIdReplyingTo) {
    return { kind: 'invalidTarget', targetId, reason: 'otherThread' };
  }
  return { kind: 'resolved', post: target };
}

/**
 * Follows a reply's targets up towards the top-level post. No reply can be saved deeper than the
 * deepest level an author may allow, so a longer chain, which includes any loop of targets, can
 * only come from edited data and gives null.
 */
export function followReplyChain(reply: any, postsById: Map<PostId, any>): ReplyChain | null {
  const ancestors = [];
  const seen = new Set<PostId>([reply.id]);
  let current = reply;
  for (let level = 0; level < MAX_MAX_REPLY_DEPTH; level++) {
    const target = resolveDirectReplyTarget(current, postsById);
    if (target.kind !== 'resolved') {
      return { ancestors, anchored: false };
    }
    if (!isReply(target.post)) {
      return { ancestors, anchored: true };
    }
    if (seen.has(target.post.id)) {
      return null;
    }
    seen.add(target.post.id);
    ancestors.push(target.post);
    current = target.post;
  }
  return null;
}

export function indexPostsById(posts: any[]): Map<PostId, any> {
  return new Map(posts.map((post) => [post.id, post]));
}

function isPostId(value: any): value is PostId {
  return (
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && value !== '')
  );
}
