import { DiscussionNetwork, NetworkNode } from './discussionNetwork';
import { DiscussionScope } from './replyEvents';

/** [start, end) in epoch milliseconds; a null bound is open. */
export interface TimeWindow {
  start: number | null;
  end: number | null;
}

export const WHOLE_DISCUSSION: TimeWindow = { start: null, end: null };

export interface WindowedScope {
  scope: DiscussionScope;
  /**
   * Shown posts in the selected periods with no save time. A window leaves them out; the whole
   * discussion keeps them, and a timeline puts them at its start or leaves them off.
   */
  untimed: number;
}

export function isWholeDiscussion(window: TimeWindow): boolean {
  return window.start == null && window.end == null;
}

export function inWindow(time: number, window: TimeWindow): boolean {
  return (
    (window.start == null || time >= window.start) && (window.end == null || time < window.end)
  );
}

/**
 * The posts and replies saved within the window. Reply targets and authors were resolved on the
 * whole snapshot first, so a reply in the window keeps a target posted before it; only which posts
 * and replies are counted changes.
 */
export function windowScope(scope: DiscussionScope, window: TimeWindow): WindowedScope {
  const untimed = scope.posts.filter((post) => !post.hidden && post.time <= 0).length;
  if (isWholeDiscussion(window)) {
    return { scope, untimed };
  }
  const keep = (time: number) => time > 0 && inWindow(time, window);
  return {
    scope: {
      ...scope,
      posts: scope.posts.filter((post) => keep(post.time)),
      replies: scope.replies.filter((event) => keep(event.reply.time))
    },
    untimed
  };
}

/**
 * The windowed network with the nodes of the whole discussion's network, so its node set, and with
 * it every density denominator, does not depend on the window. A student who has left the class
 * and posted only outside the window stays a node, with zeros unless a reply in the window answers
 * one of their posts, rather than leaving the denominator, and a node keeps the period and departed
 * flag the whole discussion gives it, not those of its posts inside the window.
 */
export function withPopulation(
  windowed: DiscussionNetwork,
  whole: DiscussionNetwork
): DiscussionNetwork {
  const counted = new Map(windowed.nodes.map((node) => [node.id, node]));
  const nodes: NetworkNode[] = whole.nodes.map((node) => {
    const own = counted.get(node.id);
    counted.delete(node.id);
    return own == null
      ? {
          ...node,
          posts: 0,
          replies: 0,
          inDegree: 0,
          outDegree: 0,
          weightedInDegree: 0,
          weightedOutDegree: 0
        }
      : {
          ...own,
          periodId: node.periodId,
          periodToday: node.periodToday,
          periodConflict: node.periodConflict,
          departed: node.departed
        };
  });
  // The window only narrows the whole scope, so this is empty; kept so that no node can be lost.
  nodes.push(...counted.values());
  return { ...windowed, nodes: nodes.sort((a, b) => a.id - b.id) };
}

/**
 * Only the nodes that posted, replied or were replied to in the window, for a denominator over
 * those taking part rather than the whole discussion. Periods still come from the whole discussion.
 */
export function activeOnly(
  windowed: DiscussionNetwork,
  whole: DiscussionNetwork
): DiscussionNetwork {
  const kept = withPopulation(windowed, whole);
  return {
    ...kept,
    nodes: kept.nodes.filter(
      (node) => node.posts + node.replies + node.inDegree + node.outDegree > 0
    )
  };
}
