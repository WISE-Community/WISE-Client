import { PostId } from '../../../components/discussion/domain/directReply';
import { getHiddenReason, HiddenReason } from '../../../components/discussion/domain/visibility';
import { DiscussionNetwork } from './discussionNetwork';
import { DiscussionScope, PostRecord } from './replyEvents';

/** One reply that a drawn tie counts, beside the post it answered. */
export interface ConversationItem {
  replyId: PostId;
  /**
   * The ends of the tie that wrote the reply and the post it answered. With direction ignored, two
   * students who wrote both posts together are on both sides of one reply.
   */
  replyAuthors: number[];
  answeredAuthors: number[];
  time: number;
  /** This reply's share of the tie's weight: 1 in the team network, 1/K in the student one. */
  share: number;
  reply: ConversationPost;
  /** Undefined when the answered post is not among the loaded ones, which a drawn tie rules out. */
  answered: ConversationPost | undefined;
}

export interface ConversationPost {
  id: PostId;
  authorIds: number[];
  text: string;
  attachments: number;
  time: number;
  /** Hidden from students by the teacher; listed when hidden posts are not left out. */
  hidden: HiddenReason;
}

export interface EdgeConversation {
  items: ConversationItem[];
  /** The number drawn on the tie: the sum of the shares. */
  weight: number;
}

/**
 * The replies behind the tie between two nodes, oldest first: the ones from a to b, and with
 * direction ignored also those from b to a, which is what the number on an undirected line sums.
 *
 * Read from the network's own edge events rather than from the posts again, so the list is exactly
 * what the number counts under every filter on screen: the time range, hidden posts, the unit and
 * the authors the students chose.
 */
export function edgeConversation(
  network: DiscussionNetwork,
  scope: DiscussionScope,
  a: number,
  b: number,
  directed: boolean,
  hiddenPostIds: Set<PostId> = new Set()
): EdgeConversation {
  const byReply = new Map<PostId, ConversationItem>();
  let weight = 0;
  for (const edge of network.edges) {
    const forward = edge.source === a && edge.target === b;
    const backward = !directed && edge.source === b && edge.target === a;
    if (!forward && !backward) {
      continue;
    }
    weight += edge.weight;
    for (const event of edge.events) {
      // One reply written by both ends to a post by both ends gives an event in each direction.
      const listed = byReply.get(event.replyId);
      if (listed != null) {
        listed.share += event.weight;
        addOnce(listed.replyAuthors, event.source);
        addOnce(listed.answeredAuthors, event.target);
        continue;
      }
      const record = scope.repliesById.get(event.replyId);
      const target = record?.outcome.kind === 'resolved' ? record.outcome.target : undefined;
      const answered = scope.postsById.get(event.targetPostId);
      byReply.set(event.replyId, {
        replyId: event.replyId,
        replyAuthors: [event.source],
        answeredAuthors: [event.target],
        time: event.time,
        share: event.weight,
        reply: toPost(
          event.replyId,
          scope.postsById.get(event.replyId),
          record?.reply,
          hiddenPostIds
        ),
        answered:
          answered == null ? undefined : toPost(event.targetPostId, answered, target, hiddenPostIds)
      });
    }
  }
  const items = [...byReply.values()];
  items.sort(
    (x, y) =>
      x.time - y.time ||
      String(x.replyId).localeCompare(String(y.replyId), undefined, { numeric: true })
  );
  return { items, weight };
}

/** One reply that the node wrote or received, with the classmates on its other side. */
export interface NodeConversationItem extends ConversationItem {
  /** The node is among the reply's authors. */
  outgoing: boolean;
  /** The node is among the authors of the post it answered. */
  incoming: boolean;
  /** Every end of the reply other than the node, on either side. */
  others: number[];
}

export interface NodeConversation {
  items: NodeConversationItem[];
  /** The nodes the node has a tie with, in no particular order. */
  others: number[];
}

/**
 * Every reply behind the node's ties, oldest first, each listed once however many of its ties it
 * counts towards. Built from the ties themselves, so it follows the same filters as their numbers.
 */
export function nodeConversation(
  network: DiscussionNetwork,
  scope: DiscussionScope,
  id: number,
  hiddenPostIds: Set<PostId> = new Set()
): NodeConversation {
  const others = new Set<number>();
  for (const edge of network.edges) {
    if (edge.source === id && edge.target !== id) {
      others.add(edge.target);
    } else if (edge.target === id && edge.source !== id) {
      others.add(edge.source);
    }
  }
  const byReply = new Map<PostId, NodeConversationItem>();
  for (const other of others) {
    for (const item of edgeConversation(network, scope, id, other, false, hiddenPostIds).items) {
      const listed = byReply.get(item.replyId);
      if (listed == null) {
        byReply.set(item.replyId, {
          ...item,
          replyAuthors: [...item.replyAuthors],
          answeredAuthors: [...item.answeredAuthors],
          outgoing: false,
          incoming: false,
          others: []
        });
      } else {
        item.replyAuthors.forEach((author) => addOnce(listed.replyAuthors, author));
        item.answeredAuthors.forEach((author) => addOnce(listed.answeredAuthors, author));
      }
    }
  }
  const items = [...byReply.values()];
  for (const item of items) {
    item.outgoing = item.replyAuthors.includes(id);
    item.incoming = item.answeredAuthors.includes(id);
    [...item.replyAuthors, ...item.answeredAuthors]
      .filter((author) => author !== id)
      .forEach((author) => addOnce(item.others, author));
  }
  items.sort(
    (x, y) =>
      x.time - y.time ||
      String(x.replyId).localeCompare(String(y.replyId), undefined, { numeric: true })
  );
  return { items, others: [...others] };
}

function toPost(
  id: PostId,
  post: any,
  record: PostRecord | undefined,
  hiddenPostIds: Set<PostId>
): ConversationPost {
  const data = post?.studentData ?? {};
  return {
    id,
    authorIds: record == null ? [] : [...record.authors.userIds, ...record.setAside],
    text: typeof data.response === 'string' ? data.response : '',
    attachments: Array.isArray(data.attachments) ? data.attachments.length : 0,
    time: post?.serverSaveTime ?? post?.clientSaveTime ?? 0,
    hidden: getHiddenReason(post ?? { id }, hiddenPostIds)
  };
}

function addOnce(ids: number[], id: number): void {
  if (!ids.includes(id)) {
    ids.push(id);
  }
}
