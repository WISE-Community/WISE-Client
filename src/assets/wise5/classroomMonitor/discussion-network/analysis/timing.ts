import { followReplyChain, PostId } from '../../../components/discussion/domain/directReply';
import { DiscussionNetwork, NetworkUnit } from './discussionNetwork';
import { DiscussionScope, PostRecord } from './replyEvents';

/**
 * How a Discussion unfolded in time: how soon replies came, how large and deep threads grew, and how
 * the network built up. Every function takes a scope already narrowed to the time window, whose
 * reply targets were resolved on the whole snapshot.
 */

export interface Quartiles {
  count: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

/** Linear interpolation between the closest ranks, numpy's default definition. */
export function quartiles(values: number[]): Quartiles | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => {
    const position = (sorted.length - 1) * p;
    const below = Math.floor(position);
    const above = Math.min(below + 1, sorted.length - 1);
    return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
  };
  return {
    count: sorted.length,
    min: sorted[0],
    q1: at(0.25),
    median: at(0.5),
    q3: at(0.75),
    max: sorted[sorted.length - 1]
  };
}

export interface LatencySummary {
  /** Over replies, each counted once however many students wrote it. In milliseconds. */
  overall: Quartiles | null;
  /** Over the replies each node wrote; a reply by two students counts once for each of them. */
  byNode: Map<number, Quartiles>;
  /** Replies or answered posts with no save time. */
  missingTime: number;
  /** Replies saved before the post they answer, which a clock difference between devices can cause. */
  negative: number;
}

/**
 * The time from the answered post to the reply, for every reply whose target was found and is shown,
 * including a reply to the team's own post: it measures how soon a post was answered, not who
 * answered it. A reply with no known target (saved before targets were recorded, or pointing at a
 * post that cannot be found) has no latency.
 */
export function replyLatencies(scope: DiscussionScope, unit: NetworkUnit): LatencySummary {
  const overall: number[] = [];
  const byNode = new Map<number, number[]>();
  let missingTime = 0;
  let negative = 0;
  for (const { reply, outcome } of scope.replies) {
    if (outcome.kind !== 'resolved') {
      continue;
    }
    if (reply.time <= 0 || outcome.target.time <= 0) {
      missingTime++;
      continue;
    }
    const latency = reply.time - outcome.target.time;
    if (latency < 0) {
      negative++;
      continue;
    }
    overall.push(latency);
    for (const id of writers(reply, unit)) {
      const values = byNode.get(id) ?? [];
      values.push(latency);
      byNode.set(id, values);
    }
  }
  return {
    overall: quartiles(overall),
    byNode: new Map([...byNode].map(([id, values]) => [id, quartiles(values)])),
    missingTime,
    negative
  };
}

export interface ThreadSummary {
  /** Threads with a shown post in the window, its top-level post or a reply. */
  threads: number;
  /** Replies per thread, threads with none included. */
  size: Quartiles | null;
  /** Levels from each reply up to the top-level post: 1 for a reply to the top-level post. */
  depth: Quartiles | null;
  /**
   * Replies whose chain up to the top-level post breaks: a post in it is missing, unsubmitted, in
   * another thread or period, or the chain loops or runs deeper than any Discussion allows.
   */
  depthUnknown: number;
}

export function threadStructure(scope: DiscussionScope): ThreadSummary {
  const sizes = new Map<PostId, number>();
  const depths: number[] = [];
  let depthUnknown = 0;
  for (const post of scope.posts) {
    if (post.hidden) {
      continue;
    }
    sizes.set(post.threadRootId, (sizes.get(post.threadRootId) ?? 0) + (post.isReply ? 1 : 0));
    if (!post.isReply) {
      continue;
    }
    // Through hidden posts and posts outside the window: depth belongs to the thread, not the view.
    const chain = followReplyChain(scope.postsById.get(post.id), scope.postsById);
    if (chain?.anchored) {
      depths.push(chain.ancestors.length + 1);
    } else {
      depthUnknown++;
    }
  }
  return {
    threads: sizes.size,
    size: quartiles([...sizes.values()]),
    depth: quartiles(depths),
    depthUnknown
  };
}

export interface GrowthPoint {
  time: number;
  /** Shown replies submitted so far, whether or not they became edges. */
  posted: number;
  /** Replies drawn as edges so far. */
  replies: number;
  /** Nodes that have submitted a shown post or reply so far. */
  posters: number;
  /** Nodes with a drawn edge in or out so far. */
  tied: number;
  edges: number;
  /**
   * Over every node of the network, so points in time can be compared; same-period pairs only.
   * Null, like activeDensity, when a node wrote posts in more than one period.
   */
  density: number | null;
  /** Over the nodes that have posted or have a tie so far: how dense the active part is. */
  activeDensity: number | null;
}

export interface Growth {
  points: GrowthPoint[];
  /** Shown posts with no save time, which cannot be placed on the timeline. */
  untimed: number;
}

/**
 * The network as it stood after each moment a shown post was submitted. The last point is the
 * network on screen, so its density equals the summary's when every post has a save time. With
 * direction ignored, a pair that replied either way is one edge over the unordered pairs.
 */
export function cumulativeGrowth(
  scope: DiscussionScope,
  network: DiscussionNetwork,
  undirected = false
): Growth {
  const periodOf = new Map(network.nodes.map((node) => [node.id, node.periodId]));
  const periodsKnown = network.nodes.every((node) => !node.periodConflict);
  const fullPairs = orderedPairs(network.nodes.map((node) => node.periodId));
  const steps = new Map<
    number,
    { posted: number; posters: number[]; ties: [number, number, PostId][] }
  >();
  const step = (time: number) => {
    let entry = steps.get(time);
    if (entry == null) {
      entry = { posted: 0, posters: [], ties: [] };
      steps.set(time, entry);
    }
    return entry;
  };
  let untimed = 0;
  for (const post of scope.posts) {
    if (post.hidden) {
      continue;
    }
    if (post.time <= 0) {
      untimed++;
      continue;
    }
    const entry = step(post.time);
    entry.posters.push(...writers(post, network.unit));
    entry.posted += post.isReply ? 1 : 0;
  }
  for (const edge of network.edges) {
    for (const event of edge.events) {
      if (event.time > 0) {
        step(event.time).ties.push([event.source, event.target, event.replyId]);
      }
    }
  }
  const posters = new Set<number>();
  const tied = new Set<number>();
  const pairs = new Set<string>();
  const replies = new Set<PostId>();
  let posted = 0;
  const points: GrowthPoint[] = [];
  for (const time of [...steps.keys()].sort((a, b) => a - b)) {
    const entry = steps.get(time);
    entry.posters.forEach((id) => posters.add(id));
    posted += entry.posted;
    for (const [source, target, replyId] of entry.ties) {
      tied.add(source);
      tied.add(target);
      pairs.add(
        undirected
          ? `${Math.min(source, target)}-${Math.max(source, target)}`
          : `${source}>${target}`
      );
      replies.add(replyId);
    }
    const active = new Set([...posters, ...tied]);
    const activePairs = orderedPairs([...active].map((id) => periodOf.get(id)));
    // Each unordered pair is half of the ordered ones.
    const arcs = undirected ? 2 * pairs.size : pairs.size;
    points.push({
      time,
      posted,
      replies: replies.size,
      posters: posters.size,
      tied: tied.size,
      edges: pairs.size,
      density: fullPairs === 0 || !periodsKnown ? null : arcs / fullPairs,
      activeDensity: activePairs === 0 || !periodsKnown ? null : arcs / activePairs
    });
  }
  return { points, untimed };
}

/** n(n - 1) within each period, summed, as the whole-network density counts them. */
function orderedPairs(periods: number[]): number {
  const sizes = new Map<number, number>();
  periods.forEach((period) => sizes.set(period, (sizes.get(period) ?? 0) + 1));
  let pairs = 0;
  sizes.forEach((size) => (pairs += size * (size - 1)));
  return pairs;
}

function writers(post: PostRecord, unit: NetworkUnit): number[] {
  return unit === 'team' ? [post.workgroupId] : post.authors.userIds;
}
