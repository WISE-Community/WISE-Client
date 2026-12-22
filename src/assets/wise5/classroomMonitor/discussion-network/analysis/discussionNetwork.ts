import { PostId } from '../../../components/discussion/domain/directReply';
import { AuthorSource } from '../../../components/discussion/domain/authorship';
import { DiscussionScope, DiscussionScopeInput, PostRecord } from './replyEvents';

export { ALL_PERIODS, getHiddenPostIds } from './replyEvents';
export type { RosterWorkgroup } from './replyEvents';

/**
 * Who replied to whom in a Discussion, as a directed, weighted network of teams or of students.
 *
 * In the team network a node is a workgroup and an edge points from the workgroup that replied to
 * the workgroup whose post it chose to answer, weighted by the number of replies; a reply within a
 * workgroup gives no edge. In the student network a node is a student and each reply gives an edge
 * from each of its authors to each author of the post it answers, other than themselves. Those
 * edges share the reply's weight of 1, so a reply written by two students to a post by one does not
 * count twice; the whole count is kept beside it. A reply that recorded no direct target answers
 * its thread's top-level post, which is all a reply saved before targets were recorded could
 * answer. Everything that gives no edge is counted in the coverage, so the view can say how much of
 * the discussion it does not show.
 */

export type NetworkUnit = 'team' | 'student';

export interface RosterStudent {
  userId: number;
  periodId: number;
  /** Null for a student in the period who is in no workgroup. */
  workgroupId: number | null;
}

export interface StudentNetworkInput extends DiscussionScopeInput {
  students: RosterStudent[];
}

export interface NetworkNode {
  /** A workgroup id in the team network, a user id in the student network. */
  id: number;
  /**
   * The period the node is analysed in: that of its posts in the network, or, for a node that wrote
   * none, its period on the class list today. A reply is only ever counted within one period, so
   * the posts place a node where its ties are, even after it has moved to another period.
   */
  periodId: number;
  /** Its period on the class list today; null once it has left the class. */
  periodToday: number | null;
  /**
   * Wrote posts in more than one of the shown periods, which happens when a team or student moved
   * during the discussion. Such a node belongs to no single period, so figures that compare pairs
   * within a period are not given; periodId is then the period of its latest post.
   */
  periodConflict: boolean;
  /** In no period of the class any more, but still the author of a post in the discussion. */
  departed: boolean;
  posts: number;
  replies: number;
  inDegree: number;
  outDegree: number;
  weightedInDegree: number;
  weightedOutDegree: number;
}

export interface EdgeEvent {
  replyId: PostId;
  targetPostId: PostId;
  source: number;
  target: number;
  time: number;
  /** This reply's share of the edge weight: 1 for a team edge, 1/K for a student edge. */
  weight: number;
}

export interface NetworkEdge {
  source: number;
  target: number;
  /** Replies for a team edge; the sum of the replies' shares for a student edge. */
  weight: number;
  /** Replies that gave this edge, each counted as 1. */
  count: number;
  /** Oldest first. Kept so that a dynamic export can replay each reply rather than the total. */
  events: EdgeEvent[];
}

/**
 * Every submitted reply in the selected periods falls in exactly one of the counted and excluded
 * categories, so they add up to replies; in the student network, together with the two unknown
 * author categories of AuthorshipCoverage.
 */
export interface NetworkCoverage {
  /** Submitted replies in the selected periods. */
  replies: number;
  /**
   * Replies that recorded a direct target, whatever became of it. The others are read as replies
   * to their thread's top-level post.
   */
  withDirectTarget: number;
  /** Replies that gave at least one edge. */
  counted: number;
  /**
   * Replies whose every pair is one node with itself: a reply within one workgroup in the team
   * network; in the student network, a reply written by one student alone to a post that student
   * alone wrote.
   */
  selfReplies: number;
  /**
   * Replies whose target, recorded or the top-level post, is missing, malformed, unsubmitted, in
   * another thread or period, or has no workgroup.
   */
  unresolved: number;
  /**
   * Replies left out because they, their target, or their thread was hidden by the teacher. A
   * hidden reply is counted here whatever its target, and a hidden post is not in its author's
   * post or reply count.
   */
  hidden: number;
}

/** Only the student network has these. */
export interface AuthorshipCoverage {
  /** Unhidden submitted posts in the selected periods, by where their authors came from. */
  postSources: Record<AuthorSource, number>;
  /** Students credited with at least one post only because their workgroup has one member now. */
  studentsWithInferredPosts: number;
  /** Replies with a resolved, unhidden target, by where the reply's authors came from. */
  replierSources: Record<AuthorSource, number>;
  /** The same replies, by where the answered post's authors came from. */
  targetSources: Record<AuthorSource, number>;
  /** Replies with a resolved target whose own authors are not known. */
  replierUnknown: number;
  /** Replies whose authors are known but whose answered post's authors are not. */
  targetUnknown: number;
  /** Counted replies whose two posts were submitted by the same workgroup. */
  withinTeam: number;
}

export interface DiscussionNetwork {
  unit: NetworkUnit;
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  coverage: NetworkCoverage;
  authorship?: AuthorshipCoverage;
}

export function buildTeamNetwork(
  scope: DiscussionScope,
  input: DiscussionScopeInput
): DiscussionNetwork {
  const inPeriod = periodFilter(input.periodId);
  const periodToday = new Map(input.roster.map((member) => [member.workgroupId, member.periodId]));
  const nodes = new Map<number, NetworkNode>();
  for (const member of input.roster.filter((entry) => inPeriod(entry.periodId))) {
    nodes.set(member.workgroupId, createNode(member.workgroupId, member.periodId, member.periodId));
  }
  // A workgroup outside the selected roster still has a node when it wrote a counted post. It has
  // left the class only when it is in no period at all: a workgroup moved to another period keeps
  // the posts it wrote in the old one, under the old period.
  const nodeOf = (post: PostRecord) => {
    let node = nodes.get(post.workgroupId);
    if (node == null) {
      node = createNode(post.workgroupId, post.periodId, periodToday.get(post.workgroupId) ?? null);
      nodes.set(post.workgroupId, node);
    }
    return node;
  };
  const postPeriods = new PostPeriods();
  for (const post of scope.posts) {
    postPeriods.add(post.workgroupId, post.periodId);
    if (!post.hidden) {
      nodeOf(post).posts++;
    }
  }
  const coverage = emptyCoverage();
  const edges = new Map<string, NetworkEdge>();
  for (const event of scope.replies) {
    const { reply, outcome } = event;
    countReply(coverage, event);
    if (outcome.kind === 'replyHidden') {
      continue;
    }
    nodeOf(reply).replies++;
    if (outcome.kind === 'resolved') {
      if (outcome.target.workgroupId === reply.workgroupId) {
        coverage.selfReplies++;
        continue;
      }
      nodeOf(outcome.target);
      coverage.counted++;
      addEvent(edges, {
        replyId: reply.id,
        targetPostId: outcome.target.id,
        source: reply.workgroupId,
        target: outcome.target.workgroupId,
        time: reply.time,
        weight: 1
      });
    }
  }
  postPeriods.assign(nodes);
  return finish('team', nodes, edges, coverage);
}

export function buildStudentNetwork(
  scope: DiscussionScope,
  input: StudentNetworkInput
): DiscussionNetwork {
  const inPeriod = periodFilter(input.periodId);
  const periodToday = new Map(input.students.map((student) => [student.userId, student.periodId]));
  const nodes = new Map<number, NetworkNode>();
  for (const student of input.students.filter((entry) => inPeriod(entry.periodId))) {
    nodes.set(student.userId, createNode(student.userId, student.periodId, student.periodId));
  }
  const nodeOf = (userId: number, periodId: number) => {
    let node = nodes.get(userId);
    if (node == null) {
      node = createNode(userId, periodId, periodToday.get(userId) ?? null);
      nodes.set(userId, node);
    }
    return node;
  };
  const postPeriods = new PostPeriods();
  const authorship: AuthorshipCoverage = {
    postSources: emptySources(),
    studentsWithInferredPosts: 0,
    replierSources: emptySources(),
    targetSources: emptySources(),
    replierUnknown: 0,
    targetUnknown: 0,
    withinTeam: 0
  };
  const inferred = new Set<number>();
  for (const post of scope.posts) {
    const population = [...post.authors.userIds, ...post.setAside];
    population.forEach((userId) => postPeriods.add(userId, post.periodId));
    if (post.hidden) {
      continue;
    }
    post.setAside.forEach((userId) => nodeOf(userId, post.periodId));
    authorship.postSources[post.authors.source]++;
    for (const userId of post.authors.userIds) {
      nodeOf(userId, post.periodId).posts++;
      if (post.authors.source === 'inferred') {
        inferred.add(userId);
      }
    }
  }
  authorship.studentsWithInferredPosts = inferred.size;
  const coverage = emptyCoverage();
  const edges = new Map<string, NetworkEdge>();
  for (const event of scope.replies) {
    const { reply, outcome } = event;
    countReply(coverage, event);
    if (outcome.kind === 'replyHidden') {
      continue;
    }
    for (const userId of reply.authors.userIds) {
      nodeOf(userId, reply.periodId).replies++;
    }
    if (outcome.kind !== 'resolved') {
      continue;
    }
    const target = outcome.target;
    authorship.replierSources[reply.authors.source]++;
    authorship.targetSources[target.authors.source]++;
    if (reply.authors.userIds.length === 0) {
      authorship.replierUnknown++;
      continue;
    }
    if (target.authors.userIds.length === 0) {
      authorship.targetUnknown++;
      continue;
    }
    const pairs = reply.authors.userIds.flatMap((source) =>
      target.authors.userIds.filter((other) => other !== source).map((other) => [source, other])
    );
    if (pairs.length === 0) {
      coverage.selfReplies++;
      continue;
    }
    coverage.counted++;
    if (target.workgroupId === reply.workgroupId) {
      authorship.withinTeam++;
    }
    for (const [source, other] of pairs) {
      nodeOf(other, target.periodId);
      addEvent(edges, {
        replyId: reply.id,
        targetPostId: target.id,
        source,
        target: other,
        time: reply.time,
        weight: 1 / pairs.length
      });
    }
  }
  postPeriods.assign(nodes);
  return { ...finish('student', nodes, edges, coverage), authorship };
}

/**
 * The periods each node wrote posts in, hidden posts included, since a hidden post still shows
 * where its author was. Posts are added oldest first, so the last period added is the latest.
 */
class PostPeriods {
  private readonly periods = new Map<number, Set<number>>();
  private readonly latest = new Map<number, number>();

  add(id: number, periodId: number): void {
    let set = this.periods.get(id);
    if (set == null) {
      set = new Set();
      this.periods.set(id, set);
    }
    set.add(periodId);
    this.latest.set(id, periodId);
  }

  assign(nodes: Map<number, NetworkNode>): void {
    nodes.forEach((node) => {
      const periods = this.periods.get(node.id);
      if (periods != null) {
        node.periodId = this.latest.get(node.id);
        node.periodConflict = periods.size > 1;
      }
    });
  }
}

/**
 * The node, every node it replied to or was replied to by, and the edges among all of them, as
 * Gephi's ego network filter at depth 1 draws it. Node figures stay those of the whole class
 * network, so a student's degree does not change when the view narrows to them.
 */
export function egoNetwork(network: DiscussionNetwork, id: number): DiscussionNetwork {
  const members = new Set<number>([id]);
  for (const edge of network.edges) {
    if (edge.source === id) {
      members.add(edge.target);
    } else if (edge.target === id) {
      members.add(edge.source);
    }
  }
  return {
    ...network,
    nodes: network.nodes.filter((node) => members.has(node.id)),
    edges: network.edges.filter((edge) => members.has(edge.source) && members.has(edge.target))
  };
}

/** The categories both units share. Self replies and counted replies are each unit's own. */
function countReply(coverage: NetworkCoverage, event: { hasDirectTarget: boolean; outcome: any }) {
  coverage.replies++;
  if (event.hasDirectTarget) {
    coverage.withDirectTarget++;
  }
  switch (event.outcome.kind) {
    case 'replyHidden':
    case 'targetHidden':
      coverage.hidden++;
      break;
    case 'unresolved':
      coverage.unresolved++;
      break;
  }
}

function finish(
  unit: NetworkUnit,
  nodes: Map<number, NetworkNode>,
  edges: Map<string, NetworkEdge>,
  coverage: NetworkCoverage
): DiscussionNetwork {
  const edgeList = [...edges.values()];
  for (const edge of edgeList) {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    source.outDegree++;
    source.weightedOutDegree += edge.weight;
    target.inDegree++;
    target.weightedInDegree += edge.weight;
  }
  return {
    unit,
    nodes: [...nodes.values()].sort((a, b) => a.id - b.id),
    edges: edgeList.sort((a, b) => a.source - b.source || a.target - b.target),
    coverage
  };
}

function periodFilter(selected: number): (periodId: number) => boolean {
  return (periodId) => selected === -1 || periodId === selected;
}

function emptyCoverage(): NetworkCoverage {
  return {
    replies: 0,
    withDirectTarget: 0,
    counted: 0,
    selfReplies: 0,
    unresolved: 0,
    hidden: 0
  };
}

function emptySources(): Record<AuthorSource, number> {
  return { recorded: 0, invalid: 0, inferred: 0, unknown: 0 };
}

function createNode(id: number, periodId: number, periodToday: number | null): NetworkNode {
  return {
    id,
    periodId,
    periodToday,
    periodConflict: false,
    departed: periodToday == null,
    posts: 0,
    replies: 0,
    inDegree: 0,
    outDegree: 0,
    weightedInDegree: 0,
    weightedOutDegree: 0
  };
}

function addEvent(edges: Map<string, NetworkEdge>, event: EdgeEvent): void {
  const key = `${event.source}>${event.target}`;
  let edge = edges.get(key);
  if (edge == null) {
    edge = { source: event.source, target: event.target, weight: 0, count: 0, events: [] };
    edges.set(key, edge);
  }
  edge.weight += event.weight;
  edge.count++;
  edge.events.push(event);
}
