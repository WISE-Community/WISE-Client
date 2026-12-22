import {
  DIRECT_REPLY_FIELD,
  getThreadRootId,
  indexPostsById,
  InvalidTargetReason,
  isReply,
  PostId,
  resolveDirectReplyTarget
} from '../../../components/discussion/domain/directReply';
import { ResolvedAuthors, resolveAuthors } from '../../../components/discussion/domain/authorship';
import {
  getHiddenPostIds,
  getHiddenReason
} from '../../../components/discussion/domain/visibility';

export { getHiddenPostIds };

/**
 * The replies of a Discussion as events, before either unit of analysis turns them into edges.
 *
 * Both the team and the student network are built from these events rather than one from the
 * other, so a reply excluded by one unit (a reply within a team, say) is still there for the other
 * and for an export.
 */

export const ALL_PERIODS = -1;

export interface RosterWorkgroup {
  workgroupId: number;
  periodId: number;
  /** Its members today. Absent is read as no members, so no author is inferred from it. */
  userIds?: number[];
}

export interface DiscussionScopeInput {
  /** Every component state of the Discussion and of the components it is connected to. */
  posts: any[];
  annotations: any[];
  roster: RosterWorkgroup[];
  periodId: number;
  excludeHidden: boolean;
  /**
   * Leaves out authors inferred from today's class list, so that only the authors the students
   * chose count; a post whose authors were inferred then has no known author.
   */
  recordedAuthorsOnly?: boolean;
}

export interface PostRecord {
  id: PostId;
  workgroupId: number;
  /** The period the post was submitted in, not the author's period today. */
  periodId: number;
  /** Server save time, or client save time when that is missing; 0 when neither is known. */
  time: number;
  /** The post itself for a top-level post. */
  threadRootId: PostId;
  nodeId: string;
  componentId: string;
  /** Hidden by the teacher, itself or through its thread, and hidden posts are being left out. */
  hidden: boolean;
  isReply: boolean;
  authors: ResolvedAuthors;
  /**
   * Inferred authors that recordedAuthorsOnly left out of authors. They still belong to the
   * student population and its periods, so the check changes the ties and not the denominators.
   */
  setAside: number[];
}

/**
 * What became of a reply, in the order the checks are made: a hidden reply is hidden whatever it
 * answers, and a reply to a hidden post is only known to be one once its target is resolved.
 */
export type ReplyOutcome =
  | { kind: 'replyHidden' }
  | { kind: 'unresolved'; reason: UnresolvedReason }
  | { kind: 'targetHidden'; target: PostRecord }
  | { kind: 'resolved'; target: PostRecord };

/** Why a recorded target was not used, for diagnostics and the replies export. */
export type UnresolvedReason = 'missingTarget' | 'noWorkgroup' | InvalidTargetReason;

export interface ReplyEvent {
  reply: PostRecord;
  /**
   * Recorded a direct target, whatever became of it. A reply that did not is read as a reply to
   * its thread's top-level post.
   */
  hasDirectTarget: boolean;
  outcome: ReplyOutcome;
}

export interface DiscussionScope {
  /** Every loaded post by id, for following a reply chain past the selected periods or window. */
  postsById: Map<PostId, any>;
  /** Submitted posts in the selected periods, oldest first, hidden ones included and marked. */
  posts: PostRecord[];
  /** The replies among them, in the same order. */
  replies: ReplyEvent[];
  repliesById: Map<PostId, ReplyEvent>;
  membersOf: (workgroupId: number) => number[] | undefined;
}

export function buildDiscussionScope(input: DiscussionScopeInput): DiscussionScope {
  const inPeriod = (periodId: number) =>
    input.periodId === ALL_PERIODS || periodId === input.periodId;
  const postsById = indexPostsById(input.posts);
  const hiddenIds = input.excludeHidden ? getHiddenPostIds(input.annotations) : new Set<PostId>();
  const members = new Map(input.roster.map((entry) => [entry.workgroupId, entry.userIds ?? []]));
  const membersOf = (workgroupId: number) => members.get(workgroupId);
  const record = (post: any, hidden: boolean): PostRecord => {
    const authors = resolveAuthors(post, membersOf);
    // The source stays inferred, so the coverage can still say how many posts it set aside.
    const setAside = input.recordedAuthorsOnly && authors.source === 'inferred';
    return {
      id: post.id,
      workgroupId: post.workgroupId,
      periodId: post.periodId,
      time: getTime(post),
      threadRootId: getThreadRootId(post),
      nodeId: post.nodeId,
      componentId: post.componentId,
      hidden,
      isReply: isReply(post),
      authors: setAside ? { userIds: [], source: authors.source } : authors,
      setAside: setAside ? authors.userIds : []
    };
  };
  // A post that arrives twice is one post, the copy indexPostsById kept. A state saved under
  // another component type is not a Discussion post, whatever fields its data carries.
  const submitted = sortByTime(
    [...postsById.values()].filter(
      (post) =>
        post.studentData?.isSubmit &&
        inPeriod(post.periodId) &&
        (post.componentType == null || post.componentType === 'Discussion')
    )
  );
  const posts: PostRecord[] = [];
  const replies: ReplyEvent[] = [];
  for (const post of submitted) {
    const reply = record(post, getHiddenReason(post, hiddenIds) != null);
    posts.push(reply);
    if (reply.isReply) {
      replies.push({
        reply,
        hasDirectTarget: DIRECT_REPLY_FIELD in post.studentData,
        outcome: getOutcome(post, reply, postsById, hiddenIds, record)
      });
    }
  }
  return {
    postsById,
    posts,
    replies,
    repliesById: new Map(replies.map((event) => [event.reply.id, event])),
    membersOf
  };
}

function getOutcome(
  post: any,
  reply: PostRecord,
  postsById: Map<PostId, any>,
  hiddenIds: Set<PostId>,
  record: (post: any, hidden: boolean) => PostRecord
): ReplyOutcome {
  if (reply.hidden) {
    return { kind: 'replyHidden' };
  }
  const resolution = resolveDirectReplyTarget(post, postsById);
  if (resolution.kind === 'invalidTarget') {
    return { kind: 'unresolved', reason: resolution.reason };
  }
  if (resolution.kind !== 'resolved') {
    return { kind: 'unresolved', reason: 'missingTarget' };
  }
  if (resolution.post.workgroupId == null) {
    return { kind: 'unresolved', reason: 'noWorkgroup' };
  }
  const hidden = hiddenIds.has(resolution.post.id);
  const target = record(resolution.post, hidden);
  return hidden ? { kind: 'targetHidden', target } : { kind: 'resolved', target };
}

function sortByTime(posts: any[]): any[] {
  return [...posts].sort((a, b) => getTime(a) - getTime(b) || compareIds(a.id, b.id));
}

function compareIds(a: PostId, b: PostId): number {
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

function getTime(record: any): number {
  return record.serverSaveTime ?? record.clientSaveTime ?? 0;
}
