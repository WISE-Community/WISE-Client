import { PostId } from '../../../components/discussion/domain/directReply';
import { DiscussionNetwork, NetworkNode, NetworkUnit } from '../analysis/discussionNetwork';
import { buildNetworkUnits, NetworkUnits, UnitsOptions } from '../analysis/networkUnits';
import { ReplyEvent, ReplyOutcome, UnresolvedReason } from '../analysis/replyEvents';
import { DiscussionSnapshot, NetworkDiscussion } from '../data/discussionNetworkData.service';
import {
  analyseNetwork,
  LOUVAIN_RESOLUTION,
  LOUVAIN_SEED,
  NetworkAnalysis
} from '../graph/networkGraph';
import { dyadCensus, eiIndex, TRIAD_TYPES, triadCensus } from '../metrics/census';
import {
  HITS_GAP,
  HITS_MAX_ITERATIONS,
  HITS_TOLERANCE,
  PAGE_RANK_DAMPING,
  PAGE_RANK_MAX_ITERATIONS,
  PAGE_RANK_TOLERANCE
} from '../metrics/nodeCentrality';
import { CsvValue, toCsv } from './csv';
import {
  DescriptionContext,
  describeNetworkExport,
  pseudonymPopulation
} from './exportDescription';
import {
  buildNetworkExport,
  createPseudonymMapping,
  NetworkExport,
  pseudonym,
  PseudonymMapping,
  toDynamicGexf,
  toStaticGexf
} from './networkExport';

/**
 * Every file of the full export, computed in one pass from one snapshot with one set of pseudonyms,
 * so that the files join on their ids: a node's pseudonym is the first column of its node table and
 * the value every edge list and event uses, and its GEXF id is in the node table beside it; a post's
 * number is the same in the reply events and the pair contributions. Both units are always written,
 * whether or not the view shows only one; the metadata says whether they were found to be the same
 * network, and describes every column.
 */

/** The layout of the files. */
export const SUITE_FORMAT_VERSION = 1;
/** Raised whenever a figure is defined or computed differently, so two exports can be compared. */
export const ANALYSIS_VERSION = 2;

export interface SuitePeerGrouping {
  tag: string;
  name: string;
  /** Today's peer group of each workgroup; null when the groups could not be loaded. */
  groupOf: Map<number, number | null> | null;
}

export interface SuiteInput {
  snapshot: DiscussionSnapshot;
  options: UnitsOptions;
  identified: boolean;
  /** The Discussion being graded first, then the ones the teacher combined with it. */
  discussions: NetworkDiscussion[];
  peerGroupings: SuitePeerGrouping[];
  runId: number;
  periodName: (periodId: number) => string;
  /** Used only when identified is true. */
  realLabel: (node: NetworkNode, unit: NetworkUnit) => string;
  date: Date;
}

export interface SuiteFile {
  name: string;
  content: string;
  description: string;
  /** Column name to meaning, for metadata.json. */
  columns?: Record<string, string>;
}

const UNITS: NetworkUnit[] = ['team', 'student'];

const OUTCOME: Record<ReplyOutcome['kind'], string> = {
  resolved: 'resolved',
  replyHidden: 'reply_hidden',
  targetHidden: 'target_hidden',
  unresolved: 'target_not_found'
};

const UNRESOLVED_REASON: Record<UnresolvedReason, string> = {
  missingTarget: 'missing',
  noWorkgroup: 'no_workgroup',
  malformedId: 'malformed',
  selfReference: 'self_reference',
  notSubmitted: 'not_submitted',
  otherPeriod: 'other_period',
  otherThread: 'other_thread'
};

type Named = (unit: NetworkUnit) => (id: number | null) => string | null;

export function buildAnalysisSuite(input: SuiteInput): SuiteFile[] {
  const units = buildNetworkUnits(input.snapshot, input.options);
  const networks: Record<NetworkUnit, DiscussionNetwork> = {
    team: units.teams,
    student: units.students
  };
  const analyses: Record<NetworkUnit, NetworkAnalysis> = {
    team: analyseNetwork(units.teams),
    student: analyseNetwork(units.students)
  };
  const mappings: Record<NetworkUnit, PseudonymMapping> = {
    team: createPseudonymMapping(pseudonymPopulation(input.snapshot, 'team')),
    student: createPseudonymMapping(pseudonymPopulation(input.snapshot, 'student'))
  };
  const named: Named = (unit) => (id) =>
    id == null ? null : pseudonym(mappings[unit].get(id), unit);
  const postNumber = numberPosts([...units.whole.postsById.keys()]);
  const context: DescriptionContext = {
    window: input.options.window,
    untimed: units.untimed,
    periodId: input.options.periodId,
    excludeHidden: input.options.excludeHidden,
    discussions: input.discussions.length,
    recordedAuthorsOnly: recordedAuthorsOnly(input),
    activeOnly: activeOnly(input, units)
  };
  const exports = (unit: NetworkUnit, dynamic: boolean): NetworkExport => {
    const network = networks[unit];
    const nodesById = new Map(network.nodes.map((node) => [node.id, node]));
    return buildNetworkExport(network, analyses[unit].nodes, mappings[unit], {
      identified: input.identified,
      description: describeNetworkExport(network, context, dynamic),
      periodName: input.periodName,
      realLabel: (id) => input.realLabel(nodesById.get(id), unit)
    });
  };
  const files: SuiteFile[] = [
    replyEvents(input, units.scope.replies, networks, named, postNumber),
    pairContributions(input, units.scope.replies, networks.student, named, postNumber),
    ...UNITS.map((unit) =>
      nodeTable(input, unit, networks[unit], exports(unit, false), mappings[unit], named)
    ),
    networkTable(input, units, networks, analyses),
    eiTable(input, analyses),
    peerGroupTable(input, networks, mappings.team, named),
    ...UNITS.flatMap((unit) => [
      {
        name: `${unit}-static.gexf`,
        content: toStaticGexf(exports(unit, false), input.date),
        description: `The ${unit} network for Gephi, one edge per ordered pair with its total weight.`
      },
      {
        name: `${unit}-dynamic.gexf`,
        content: toDynamicGexf(exports(unit, true), input.date),
        description: `The ${unit} network for Gephi, with each edge's weight over time.`
      }
    ])
  ];
  const metadata = buildMetadata(input, units, networks, analyses, files);
  return [
    ...files,
    {
      name: 'metadata.json',
      content: JSON.stringify(metadata, null, 2) + '\n',
      description: 'How these files were made and what every column means, for a program.'
    }
  ];
}

const NUMERIC_ORDER = new Intl.Collator(undefined, { numeric: true });

/** Post numbers mean nothing outside one export; ids are numbered in their numeric order. */
function numberPosts(ids: PostId[]): (id: PostId) => number {
  const sorted = [...new Set(ids.map(String))].sort(NUMERIC_ORDER.compare);
  const numbers = new Map(sorted.map((id, index) => [id, index + 1]));
  return (id) => numbers.get(String(id));
}

function recordedAuthorsOnly(input: SuiteInput): boolean {
  return input.options.recordedAuthorsOnly === true;
}

/** As buildNetworkUnits applies it: only when a time range narrows the discussion. */
function activeOnly(input: SuiteInput, units: NetworkUnits): boolean {
  return input.options.activeOnly === true && units.scope !== units.whole;
}

function iso(time: number | null): string | null {
  return time != null && time > 0 ? new Date(time).toISOString() : null;
}

function joined(values: (string | number)[]): string {
  return values.join(' ');
}

function discussionsOf(input: SuiteInput): (nodeId: string, componentId: string) => string {
  const of = new Map<string, string[]>();
  for (const discussion of input.discussions) {
    for (const ref of discussion.components) {
      const key = `${ref.nodeId}/${ref.componentId}`;
      const list = of.get(key) ?? [];
      list.push(`${discussion.nodeId}/${discussion.componentId}`);
      of.set(key, list);
    }
  }
  return (nodeId, componentId) => joined(of.get(`${nodeId}/${componentId}`) ?? []);
}

/** How the team network treated a reply; the categories add up as in networks.csv. */
function teamOutcome(event: ReplyEvent, drawn: boolean): string {
  if (event.outcome.kind !== 'resolved') {
    return OUTCOME[event.outcome.kind];
  }
  return drawn ? 'counted' : 'own_team';
}

/** How the student network treated a reply, in the order buildStudentNetwork decides it. */
function studentOutcome(event: ReplyEvent, edges: number): string {
  if (event.outcome.kind !== 'resolved') {
    return OUTCOME[event.outcome.kind];
  }
  if (event.reply.authors.userIds.length === 0) {
    return 'replier_unknown';
  }
  if (event.outcome.target.authors.userIds.length === 0) {
    return 'target_unknown';
  }
  return edges > 0 ? 'counted' : 'own_authors_only';
}

function replyEvents(
  input: SuiteInput,
  replies: ReplyEvent[],
  networks: Record<NetworkUnit, DiscussionNetwork>,
  named: Named,
  postNumber: (id: PostId) => number
): SuiteFile {
  const teamEdges = new Set(
    networks.team.edges.flatMap((edge) => edge.events.map((e) => String(e.replyId)))
  );
  const studentEdges = new Map<string, number>();
  for (const edge of networks.student.edges) {
    for (const event of edge.events) {
      const id = String(event.replyId);
      studentEdges.set(id, (studentEdges.get(id) ?? 0) + 1);
    }
  }
  const team = named('team');
  const student = named('student');
  const discussions = discussionsOf(input);
  const columns: Record<string, string> = {
    reply_post: 'number of the reply among the loaded posts; joins pair-contributions.csv',
    target_post:
      'number of the post it answered; empty when the reply is hidden or its target is not known',
    thread_root_post:
      'number of the top-level post of the thread the reply is in; empty when that post was not ' +
      'loaded',
    target_recorded:
      'true when the reply recorded which post it answers; false when it did not, and it is read ' +
      'as answering thread_root_post, the only post a reply could answer before targets were ' +
      'recorded',
    time_utc: 'when the reply was saved, ISO 8601 in UTC; empty when no save time is known',
    target_time_utc:
      'when the answered post was saved, ISO 8601 in UTC; empty when target_post is empty or no ' +
      'save time is known. The reply latency on screen is time_utc minus this, for resolved ' +
      'replies, leaving out the negative ones a clock difference between devices can cause',
    period: 'name of the period the reply was submitted in',
    discussions:
      'the combined Discussions, as nodeId/componentId separated by spaces, that show the ' +
      "reply's component",
    reply_node_id:
      'WISE step id (nodeId) of the component the reply was posted in, not a network node',
    reply_component_id: 'component the reply was posted in',
    target_node_id:
      'WISE step id (nodeId) of the component the answered post was posted in, not a network node',
    target_component_id: 'component the answered post was posted in',
    outcome:
      'what became of the reply before either unit: resolved (its target was found and is not ' +
      'hidden), reply_hidden, target_hidden, target_not_found (its target, recorded or the ' +
      'top-level post, is missing, malformed, unsubmitted, in another thread or period, or has no ' +
      'workgroup)',
    outcome_reason:
      'for target_not_found only, which check failed: missing (not among the loaded posts), ' +
      'malformed, self_reference (the reply names itself), not_submitted, other_period, ' +
      'other_thread or no_workgroup',
    team_outcome:
      'the outcome value when it is not resolved; otherwise counted (gave a team edge) or ' +
      'own_team (answered a post submitted by its own workgroup)',
    student_outcome:
      'the outcome value when it is not resolved; otherwise, checked in this order, ' +
      "replier_unknown (the reply's authors are not known), target_unknown (the answered " +
      "post's authors are not known), then counted (gave at least one student edge) or " +
      'own_authors_only (written by one student alone to a post that student alone wrote)',
    reply_team: 'pseudonym of the workgroup that submitted the reply',
    target_team: 'pseudonym of the workgroup that submitted the answered post',
    reply_students: 'pseudonyms of the reply authors, separated by spaces; empty when not known',
    reply_author_source:
      'recorded (chosen by the students when posting; self-reported, not verified), inferred ' +
      '(no author field, credited to the only member of the workgroup today), invalid (author ' +
      'field present but malformed or empty) or unknown (no author field, and the workgroup has no ' +
      'member or several today). With recorded_authors_only in networks.csv, an inferred post ' +
      'keeps this value but has no authors, so its students cell is empty',
    target_students:
      'pseudonyms of the answered post authors, separated by spaces; empty when not known',
    target_author_source: 'as reply_author_source, for the answered post',
    within_team:
      'true when the two posts were submitted by the same workgroup; empty when there is no target',
    team_edge: 'true when the reply is counted in the team network',
    student_edges: 'number of student edges the reply gave; its rows in pair-contributions.csv'
  };
  if (input.identified) {
    Object.assign(columns, {
      reply_post_id: 'database id of the reply',
      target_post_id: 'database id of the answered post',
      reply_workgroup_id: 'workgroup id that submitted the reply',
      target_workgroup_id: 'workgroup id that submitted the answered post',
      reply_user_ids: 'user ids of the reply authors, separated by spaces',
      target_user_ids: 'user ids of the answered post authors, separated by spaces'
    });
  }
  const rows = replies.map((event) => {
    const { reply, outcome } = event;
    const target = 'target' in outcome ? outcome.target : null;
    const drawnInTeam = teamEdges.has(String(reply.id));
    const edges = studentEdges.get(String(reply.id)) ?? 0;
    const row: CsvValue[] = [
      postNumber(reply.id),
      target == null ? null : postNumber(target.id),
      postNumber(reply.threadRootId),
      event.hasDirectTarget,
      iso(reply.time),
      target == null ? null : iso(target.time),
      input.periodName(reply.periodId),
      discussions(reply.nodeId, reply.componentId),
      reply.nodeId,
      reply.componentId,
      target?.nodeId,
      target?.componentId,
      OUTCOME[outcome.kind],
      outcome.kind === 'unresolved' ? UNRESOLVED_REASON[outcome.reason] : null,
      teamOutcome(event, drawnInTeam),
      studentOutcome(event, edges),
      team(reply.workgroupId),
      target == null ? null : team(target.workgroupId),
      joined(reply.authors.userIds.map(student)),
      reply.authors.source,
      target == null ? null : joined(target.authors.userIds.map(student)),
      target?.authors.source,
      target == null ? null : target.workgroupId === reply.workgroupId,
      drawnInTeam,
      edges
    ];
    if (input.identified) {
      row.push(
        String(reply.id),
        target == null ? null : String(target.id),
        reply.workgroupId,
        target?.workgroupId,
        joined(reply.authors.userIds),
        target == null ? null : joined(target.authors.userIds)
      );
    }
    return row;
  });
  return {
    name: 'reply-events.csv',
    content: toCsv(Object.keys(columns), rows),
    description:
      'One row per submitted reply in the selected periods and time range, whatever became of it.',
    columns
  };
}

function pairContributions(
  input: SuiteInput,
  replies: ReplyEvent[],
  students: DiscussionNetwork,
  named: Named,
  postNumber: (id: PostId) => number
): SuiteFile {
  const replyOf = new Map(replies.map((event) => [String(event.reply.id), event]));
  const student = named('student');
  const team = named('team');
  const events = students.edges
    .flatMap((edge) => edge.events)
    .sort(
      (a, b) =>
        a.time - b.time ||
        postNumber(a.replyId) - postNumber(b.replyId) ||
        a.source - b.source ||
        a.target - b.target
    );
  const columns: Record<string, string> = {
    reply_post: 'number of the reply; joins reply-events.csv',
    target_post: 'number of the post it answered',
    time_utc: 'when the reply was saved, ISO 8601 in UTC',
    source: 'pseudonym of an author of the reply; joins student-nodes.csv',
    target: 'pseudonym of an author of the answered post, other than source',
    source_team: 'pseudonym of the workgroup that submitted the reply',
    target_team: 'pseudonym of the workgroup that submitted the answered post',
    within_team: 'true when the two posts were submitted by the same workgroup',
    full_weight: 'always 1 (full counting): the reply counted whole for each pair it gives',
    share_weight:
      '1/K (fractional counting), where K is the number of rows of this reply, unrounded; summed ' +
      'per pair it is the student edge weight, which the node tables and GEXF files round to 9 ' +
      'decimal places'
  };
  if (input.identified) {
    Object.assign(columns, {
      reply_post_id: 'database id of the reply',
      target_post_id: 'database id of the answered post',
      source_user_id: 'user id of source',
      target_user_id: 'user id of target'
    });
  }
  const rows = events.map((event) => {
    const { reply, outcome } = replyOf.get(String(event.replyId));
    const target = (outcome as { target: { workgroupId: number } }).target;
    const row: CsvValue[] = [
      postNumber(event.replyId),
      postNumber(event.targetPostId),
      iso(event.time),
      student(event.source),
      student(event.target),
      team(reply.workgroupId),
      team(target.workgroupId),
      reply.workgroupId === target.workgroupId,
      1,
      event.weight
    ];
    if (input.identified) {
      row.push(String(event.replyId), String(event.targetPostId), event.source, event.target);
    }
    return row;
  });
  return {
    name: 'pair-contributions.csv',
    content: toCsv(Object.keys(columns), rows),
    description:
      'One row per combination of a reply, one of its authors and a different author of the answered ' +
      'post; each row is one share of a student edge.',
    columns
  };
}

const NODE_COLUMNS: Record<string, string> = {
  period:
    'name of the period the node is analysed in: that of its posts in the selected periods, ' +
    'hidden ones included and the whole discussion even when a time range is set, or its period ' +
    'on the class list today when it wrote none. A reply is counted within the period it was ' +
    'posted in, so this places a node that moved where its ties are; when period_conflict is ' +
    'true it is the period of the latest post',
  period_today: 'name of its period on the class list today; empty once it has left the class',
  period_conflict:
    'true when it wrote posts, hidden ones included, in more than one of the selected periods, ' +
    'usually after moving during the ' +
    'discussion; networks.csv then leaves the figures that compare pairs within a period empty',
  departed:
    'true when no longer on the class list but the author of a post in the selected periods ' +
    'that is not hidden',
  posts: 'submitted posts, replies included, that are not hidden',
  replies: 'submitted replies that are not hidden, whatever became of them; not the edges it gave',
  in_degree: 'number of different nodes that replied to this one (binary in-degree)',
  out_degree: 'number of different nodes this one replied to (binary out-degree)',
  weighted_in_degree: 'replies received: a count for teams, a sum of shares for students',
  weighted_out_degree: 'replies written: a count for teams, a sum of shares for students',
  betweenness: 'unweighted, not normalized',
  community: 'Louvain community, numbered from 0 (the view numbers from 1)',
  page_rank: 'weighted PageRank',
  hub: 'weighted HITS hub score; empty when hits_status in networks.csv is not ok',
  authority: 'weighted HITS authority score; empty when hits_status in networks.csv is not ok',
  harmonic_in: 'sum of 1/distance from every node that can reach this one',
  harmonic_out: 'sum of 1/distance to every node this one can reach',
  constraint: "Burt's constraint, undirected; empty for a node with no ties",
  effective_size: "Burt's effective size, undirected; empty for a node with no ties",
  coreness: 'k-core number, undirected',
  clustering: 'local clustering coefficient, undirected; empty with fewer than two contacts'
};

function nodeTable(
  input: SuiteInput,
  unit: NetworkUnit,
  network: DiscussionNetwork,
  data: NetworkExport,
  mapping: PseudonymMapping,
  named: Named
): SuiteFile {
  const exported = new Map(data.nodes.map((node) => [node.id, node]));
  const members = new Map(
    input.snapshot.roster.map((entry) => [entry.workgroupId, (entry.userIds ?? []).length])
  );
  const teamOf = new Map(input.snapshot.students.map((entry) => [entry.userId, entry.workgroupId]));
  const team = named('team');
  const columns: Record<string, string> = {
    pseudonym: `the node; ${unit === 'team' ? 'S' : 'P'} followed by a number`,
    gexf_id: 'the node id in the GEXF files of this unit'
  };
  if (input.identified) {
    columns.label = 'name as the Classroom Monitor shows it';
    columns[unit === 'team' ? 'workgroup_id' : 'user_id'] = 'database id';
  }
  columns.period = NODE_COLUMNS.period;
  columns.period_today = NODE_COLUMNS.period_today;
  columns.period_conflict = NODE_COLUMNS.period_conflict;
  columns.departed = NODE_COLUMNS.departed;
  if (unit === 'team') {
    columns.members_today = 'members on the class list today; empty for a team that left';
  } else {
    columns.team_today =
      'pseudonym of the workgroup the student is in today; empty when in none or departed';
  }
  const { period, period_today, period_conflict, departed, ...figures } = NODE_COLUMNS;
  Object.assign(columns, figures);
  const rows = network.nodes
    .map((node) => ({ node, number: mapping.get(node.id) }))
    .sort((a, b) => a.number - b.number)
    .map(({ node, number }) => {
      const out = exported.get(`n${number}`);
      const row: CsvValue[] = [pseudonym(number, unit), out.id];
      if (input.identified) {
        row.push(out.label, node.id);
      }
      row.push(out.period, out.periodToday, out.periodConflict, out.departed);
      if (unit === 'team') {
        row.push(node.departed ? null : (members.get(node.id) ?? 0));
      } else {
        row.push(node.departed ? null : team(teamOf.get(node.id) ?? null));
      }
      row.push(
        out.posts,
        out.replies,
        out.inDegree,
        out.outDegree,
        out.weightedInDegree,
        out.weightedOutDegree,
        out.betweenness,
        out.community,
        out.pageRank,
        out.hub,
        out.authority,
        out.harmonicIn,
        out.harmonicOut,
        out.constraint,
        out.effectiveSize,
        out.coreness,
        out.clustering
      );
      return row;
    });
  return {
    name: `${unit}-nodes.csv`,
    content: toCsv(Object.keys(columns), rows),
    description: `One row per node of the ${unit} network.`,
    columns
  };
}

function networkTable(
  input: SuiteInput,
  units: NetworkUnits,
  networks: Record<NetworkUnit, DiscussionNetwork>,
  analyses: Record<NetworkUnit, NetworkAnalysis>
): SuiteFile {
  const window = input.options.window;
  const columns: Record<string, string> = {
    unit: 'team or student',
    analysis_version: 'raised whenever a figure is defined or computed differently',
    exported_at_utc:
      'when the export was made; the data are the posts last loaded on screen, which may be ' +
      'earlier',
    run_id: 'the class run',
    period: 'name of the selected period, or all',
    discussions: 'the combined Discussions, as nodeId/componentId separated by spaces',
    window_start_utc: 'start of the time range, included; empty for no start',
    window_end_utc: 'end of the time range, excluded; empty for up to the export',
    exclude_hidden: 'true when hidden posts and replies to them were left out',
    recorded_authors_only:
      'true when only the authors the students chose count, and posts whose authors would be ' +
      'inferred from the class list have no known author',
    active_only:
      'true when a time range is set and only the nodes that posted in it, or were answered in it ' +
      'by a reply drawn as an edge, are ' +
      'kept, so the figures are over those taking part rather than the whole discussion',
    replies: 'submitted replies in the selected periods and range',
    counted: 'replies that gave at least one edge',
    self_replies:
      'replies whose every pair was one node with itself: to a post by its own workgroup (team), ' +
      'or written by one student alone to a post that student alone wrote (student)',
    with_recorded_target:
      'replies that recorded which post they answer; the others are read as answering the ' +
      'top-level post of their thread. Not another category: they are counted or excluded as ' +
      'any reply',
    target_not_found:
      'replies whose target, recorded or the top-level post, is missing, malformed, unsubmitted, ' +
      'in another thread or period, or has no workgroup',
    hidden: 'replies left out because they, their target or their thread was hidden',
    replier_unknown: 'student only: resolved replies whose authors are not known',
    target_unknown:
      'student only: resolved replies whose own authors are known but whose answered post has ' +
      'unknown authors',
    within_team:
      'student only: counted replies whose reply and answered post were submitted by the same ' +
      'workgroup; part of counted, not another category',
    nodes:
      'nodes, including those with no edge; with active_only, only those that posted or were ' +
      'replied to in the time range',
    edges: 'directed edges',
    multi_period: 'true when the nodes are in more than one period',
    period_conflicts:
      'nodes that wrote posts in more than one period (period_conflict in the node table); when ' +
      'more than 0, density, global_efficiency, the centralizations and the censuses are empty',
    density:
      'edges over ordered pairs in the same period, each node in the period of the node table; ' +
      'empty when period_conflicts is more than 0',
    dyad_reciprocity: 'mutual pairs over pairs with any tie',
    edge_reciprocity: 'edges that are returned, over edges',
    in_centralization:
      'Freeman in-degree centralization; empty when multi_period or period_conflicts is more than 0',
    out_centralization:
      'Freeman out-degree centralization; empty when multi_period or period_conflicts is more than 0',
    weak_components: 'weakly connected components',
    largest_weak_component: 'nodes in the largest of them',
    strong_components: 'strongly connected components',
    largest_strong_component: 'nodes in the largest of them',
    isolates: 'nodes with no edge',
    transitivity: 'global clustering coefficient of the undirected projection',
    in_degree_gini: 'Gini coefficient of binary in-degree',
    out_degree_gini: 'Gini coefficient of binary out-degree',
    modularity:
      'directed modularity Q of the Louvain communities, with edge weights; empty when ' +
      'multi_period, since no reply crosses periods and Q would mostly measure that split',
    global_efficiency:
      'mean of 1/distance over ordered pairs in the same period; empty when period_conflicts is ' +
      'more than 0',
    diameter: 'longest shortest path in the largest strongly connected component',
    hits_status:
      'ok when the hub and authority columns of the node table are filled; otherwise no_edges, ' +
      'not_unique (the largest eigenvalue of A^T A is not simple), not_converged, or ' +
      'multi_period (not computed, since the iteration would settle on the period with the ' +
      'strongest ties and give every node of the others 0)',
    dyads_mutual: 'dyad census: pairs in the same period tied both ways',
    dyads_asymmetric: 'dyad census: pairs in the same period tied one way',
    dyads_null:
      'dyad census: pairs in the same period not tied; a pair across periods is not counted, as ' +
      'it could never be tied; empty, like every census column, when period_conflicts is more ' +
      'than 0',
    ...Object.fromEntries(
      TRIAD_TYPES.map((type) => [
        `triad_${type}`,
        `triad census, MAN type ${type}; triples within one period only`
      ])
    )
  };
  const rows = UNITS.map((unit) => {
    const network = networks[unit];
    const whole = analyses[unit].whole;
    // Withheld as the view withholds them: a node in no single period has no pairs to count in.
    const censused = whole.periodConflicts === 0;
    const dyads = censused ? dyadCensus(analyses[unit].graph, analyses[unit].periodOf) : null;
    const triads = censused ? triadCensus(analyses[unit].graph, analyses[unit].periodOf) : null;
    const coverage = network.coverage;
    const authorship = network.authorship;
    return [
      unit,
      ANALYSIS_VERSION,
      input.date.toISOString(),
      input.runId,
      input.options.periodId === -1 ? 'all' : input.periodName(input.options.periodId),
      joined(input.discussions.map((d) => `${d.nodeId}/${d.componentId}`)),
      window.start == null ? null : new Date(window.start).toISOString(),
      window.end == null ? null : new Date(window.end).toISOString(),
      input.options.excludeHidden,
      recordedAuthorsOnly(input),
      activeOnly(input, units),
      coverage.replies,
      coverage.counted,
      coverage.selfReplies,
      coverage.withDirectTarget,
      coverage.unresolved,
      coverage.hidden,
      authorship?.replierUnknown,
      authorship?.targetUnknown,
      authorship?.withinTeam,
      whole.nodes,
      whole.edges,
      whole.multiPeriod,
      whole.periodConflicts,
      whole.density,
      whole.dyadReciprocity,
      whole.edgeReciprocity,
      whole.inCentralization,
      whole.outCentralization,
      whole.weakComponents,
      whole.largestWeakComponent,
      whole.strongComponents,
      whole.largestStrongComponent,
      whole.isolates,
      whole.transitivity,
      whole.inDegreeGini,
      whole.outDegreeGini,
      whole.modularity,
      whole.globalEfficiency,
      whole.diameter,
      analyses[unit].hits.replace(/-/g, '_'),
      dyads?.mutual,
      dyads?.asymmetric,
      dyads?.null,
      ...TRIAD_TYPES.map((type) => triads?.[type])
    ];
  });
  return {
    name: 'networks.csv',
    content: toCsv(Object.keys(columns), rows),
    description: 'One row per unit with the whole-network figures, for comparing classes.',
    columns
  };
}

/**
 * The E-I index of each unit over each peer grouping activity of the unit, as the view computes it:
 * with today's peer groups, a student taking the group of the workgroup they are in today.
 */
function eiTable(input: SuiteInput, analyses: Record<NetworkUnit, NetworkAnalysis>): SuiteFile {
  const teamOf = new Map(input.snapshot.students.map((entry) => [entry.userId, entry.workgroupId]));
  const columns: Record<string, string> = {
    unit: 'team or student',
    grouping_tag: 'the peer grouping activity',
    grouping_name: 'its name in the WISE unit',
    status: 'computed, or groups_not_loaded when the peer groups could not be read',
    ei_index:
      "Krackhardt and Stern's external-internal index, (E - I) / (E + I), with E the edges " +
      'between groups and I the edges within one, over edges whose two nodes have a known group',
    weighted_ei_index: 'the same with each edge counting its weight',
    internal: 'edges within a group',
    external: 'edges between groups',
    excluded: 'edges with a node at either end whose group is not known'
  };
  const rows = UNITS.flatMap((unit) =>
    input.peerGroupings.map((grouping) => {
      const head: CsvValue[] = [unit, grouping.tag, grouping.name];
      if (grouping.groupOf == null) {
        return [...head, 'groups_not_loaded', null, null, null, null, null];
      }
      const graph = analyses[unit].graph;
      const groupOf = graph.ids.map((id) => {
        const workgroupId = unit === 'team' ? id : teamOf.get(id);
        return workgroupId == null ? null : (grouping.groupOf.get(workgroupId) ?? null);
      });
      const ei = eiIndex(graph, groupOf);
      return [
        ...head,
        'computed',
        ei.index,
        ei.weightedIndex,
        ei.internal,
        ei.external,
        ei.excluded
      ];
    })
  );
  return {
    name: 'ei-index.csv',
    content: toCsv(Object.keys(columns), rows),
    description:
      'The E-I index of each unit of analysis over each peer grouping activity of the WISE unit; ' +
      'no rows when the WISE unit has no peer grouping activity.',
    columns
  };
}

/**
 * Today's peer group of every workgroup the E-I index used, so it can be recomputed and another
 * grouping tested: each team node, and the team_today of each student node, which need not be a
 * team node when the student moved or the team was idle in the range. Groups are numbered within
 * each grouping in the order of their ids.
 */
function peerGroupTable(
  input: SuiteInput,
  networks: Record<NetworkUnit, DiscussionNetwork>,
  mapping: PseudonymMapping,
  named: Named
): SuiteFile {
  const team = named('team');
  const columns: Record<string, string> = {
    grouping_tag: 'the peer grouping activity; joins ei-index.csv',
    team:
      'pseudonym of the workgroup; joins team-nodes.csv, and team_today in student-nodes.csv, ' +
      'which can name a workgroup that is not a team node',
    group:
      'its peer group in this grouping today, numbered from 1 within the grouping; empty when it ' +
      'is in none'
  };
  if (input.identified) {
    columns.peer_group_id = 'database id of the peer group';
  }
  const teamOf = new Map(input.snapshot.students.map((entry) => [entry.userId, entry.workgroupId]));
  const ids = [
    ...new Set([
      ...networks.team.nodes.map((node) => node.id),
      ...networks.student.nodes
        .filter((node) => !node.departed)
        .map((node) => teamOf.get(node.id))
        .filter((id) => id != null)
    ])
  ].sort((a, b) => mapping.get(a) - mapping.get(b));
  const rows = input.peerGroupings
    .filter((grouping) => grouping.groupOf != null)
    .flatMap((grouping) => {
      const groupIds = [...new Set(grouping.groupOf.values())]
        .filter((id) => id != null)
        .sort((a, b) => a - b);
      const numberOf = new Map(groupIds.map((id, index) => [id, index + 1]));
      return ids.map((id) => {
        const groupId = grouping.groupOf.get(id) ?? null;
        const row: CsvValue[] = [
          grouping.tag,
          team(id),
          groupId == null ? null : numberOf.get(groupId)
        ];
        if (input.identified) {
          row.push(groupId);
        }
        return row;
      });
    });
  return {
    name: 'peer-groups.csv',
    content: toCsv(Object.keys(columns), rows),
    description:
      'One row per workgroup the E-I index used, each team node and the team today of each student ' +
      'node, and per peer grouping activity whose groups could be loaded; a grouping that failed ' +
      'to load has no rows.',
    columns
  };
}

function buildMetadata(
  input: SuiteInput,
  units: NetworkUnits,
  networks: Record<NetworkUnit, DiscussionNetwork>,
  analyses: Record<NetworkUnit, NetworkAnalysis>,
  files: SuiteFile[]
): object {
  const window = input.options.window;
  const active = activeOnly(input, units);
  return {
    format: 'wise-reply-network-analysis',
    formatVersion: SUITE_FORMAT_VERSION,
    analysisVersion: ANALYSIS_VERSION,
    exportedAt: input.date.toISOString(),
    runId: input.runId,
    discussions: input.discussions.map((discussion) => ({
      nodeId: discussion.nodeId,
      componentId: discussion.componentId,
      step: discussion.title,
      components: discussion.components
    })),
    combining:
      'Posts of every listed component are pooled and a post that several of them show is counted ' +
      'once, by its id; each event keeps the component it was posted in.',
    identified: input.identified,
    filters: {
      period: input.options.periodId === -1 ? 'all' : input.periodName(input.options.periodId),
      excludeHidden: input.options.excludeHidden,
      window: {
        startUtc: window.start == null ? null : new Date(window.start).toISOString(),
        endUtc: window.end == null ? null : new Date(window.end).toISOString(),
        endIncluded: false,
        rule:
          'Only posts and replies saved in the window are counted. Reply targets and authors were ' +
          'resolved on all loaded posts first, so a reply may answer a post from before the window. ' +
          (active
            ? 'Only the nodes that posted in the window, or were answered in it by a reply drawn ' +
              'as an edge, are kept, so the ' +
              'figures are over those taking part and their denominators change between ranges.'
            : 'Every node of the whole discussion is kept, so denominators are the same in every ' +
              'range; one that neither posted nor was replied to in the window has zero posts, ' +
              'replies and edges, and still has a PageRank and a community.')
      },
      activeOnly: active,
      recordedAuthorsOnly: recordedAuthorsOnly(input),
      untimedPosts: {
        count: units.untimed,
        treatment:
          window.start == null && window.end == null
            ? 'counted; their rows have an empty time_utc and they start the dynamic timeline'
            : 'left out, as the window cannot place them'
      }
    },
    unitsSame: units.same,
    units: {
      team: {
        node: 'workgroup',
        weight: 'number of replies',
        coverage: networks.team.coverage
      },
      student: {
        node: 'student',
        weight:
          'sum of shares (fractional counting): the K edges one reply gives each take 1/K; ' +
          'full_weight in pair-contributions.csv counts each reply as 1 (full counting)',
        coverage: networks.student.coverage,
        authorship: networks.student.authorship
      }
    },
    authorship:
      'Authors are those the students chose when posting (recorded), self-reported and not ' +
      'verified by the platform. A post saved before authors were recorded is credited to the ' +
      'only member of its workgroup today when it has exactly one (inferred), and otherwise has ' +
      'unknown authors (unknown). A post whose author field is present but malformed has unknown ' +
      'authors (invalid) and is never inferred from the class list. ' +
      (recordedAuthorsOnly(input)
        ? 'This export counts recorded authors only: an inferred post keeps the source inferred ' +
          'but has no known author, so a reply it is on either side of draws no student edge.'
        : 'filters.recordedAuthorsOnly is false, so inferred authors count.'),
    nodePeriods:
      'A reply is counted only within the period it was posted in. Each node is analysed in the ' +
      'period of its posts in the selected periods, hidden ones included, or in its period on the ' +
      'class list today when it wrote none, so a team or student that moved keeps its ties where ' +
      'they were made. A node that wrote posts in more than one period (period_conflict) belongs ' +
      'to none, and the figures that compare pairs within a period are then left empty: ' +
      `${networks.team.nodes.filter((node) => node.periodConflict).length} team and ` +
      `${networks.student.nodes.filter((node) => node.periodConflict).length} student nodes here.`,
    pseudonyms: {
      teams: 'S followed by a number',
      students: 'P followed by a number',
      join:
        'the pseudonym is the first column of each node table and the value used in every edge ' +
        'list and event; gexf_id gives the node id the GEXF files of that unit use. A reply that ' +
        'is hidden, or saved outside the time range or by a node active_only left out, can name a ' +
        'pseudonym with no row in the node table',
      posts:
        'reply_post and target_post number all loaded posts in id order, unsubmitted ones and ' +
        'other periods included, so the numbers have gaps and mean nothing outside this export',
      population:
        'numbered over the current class list in every period and every author of the loaded ' +
        'posts, so they can shift between exports when the class list changes; the filters do ' +
        'not renumber them',
      peerGroups: 'numbered within each grouping in the order of their database ids'
    },
    methods: {
      betweenness:
        'directed, over ordered pairs of distinct nodes, unweighted shortest paths, not normalized',
      distances: 'directed and unweighted: the number of replies along the shortest path',
      gini:
        'G = sum over ordered pairs i, j of |x_i - x_j|, divided by 2 n^2 times the mean, over the ' +
        'binary degrees of every node, zeros included; empty when n < 2 or every degree is 0',
      centralization:
        "Freeman's: sum over nodes of (max degree - degree) divided by (n - 1)^2, on binary " +
        'degrees, so a star scores 1 and a cycle 0; empty when n < 2',
      diameter:
        'the longest shortest path within the largest strongly connected component; with several ' +
        'of that size, the largest of their diameters; empty when that component is one node',
      pageRank: {
        weighted: true,
        damping: PAGE_RANK_DAMPING,
        teleport: 'uniform',
        danglingNodes: 'their score is spread uniformly over every node',
        tolerance: `stops when the L1 change of the scores is below the node count times ${PAGE_RANK_TOLERANCE}`,
        maxIterations: PAGE_RANK_MAX_ITERATIONS
      },
      hits: {
        description:
          'HITS (hyperlink-induced topic search, Kleinberg), weighted, by power iteration from a ' +
          'uniform start; hub and authority scores each sum to 1, and are left empty unless the ' +
          'largest eigenvalue of A^T A, A the weighted adjacency matrix, is simple, the ' +
          'iteration settled and the nodes are in one period; hits_status in networks.csv says ' +
          'which',
        tolerance: `L1 change of hubs plus authorities below ${HITS_TOLERANCE}`,
        maxIterations: HITS_MAX_ITERATIONS,
        simpleEigenvalue: `the two largest eigenvalues differ by more than ${HITS_GAP} of the largest`,
        status: {
          team: analyses.team.hits.replace(/-/g, '_'),
          student: analyses.student.hits.replace(/-/g, '_')
        }
      },
      harmonicCloseness:
        'unnormalized sum of 1/distance over unweighted shortest paths, in and out',
      undirectedFigures:
        'constraint, effective size, coreness, clustering and transitivity use the undirected ' +
        'projection with binary ties',
      communities: {
        algorithm: 'Louvain method maximizing directed modularity with edge weights',
        implementation: 'graphology-communities-louvain 2.0.2',
        resolution: LOUVAIN_RESOLUTION,
        seed: LOUVAIN_SEED,
        rng: 'mulberry32 seeded with seed, passed to the library as its rng option',
        nodeOrder: 'nodes added in ascending id order, then edges in ascending source and target',
        heuristic:
          'Louvain is a heuristic: it visits nodes in a random order drawn from the seed, so ' +
          'another seed or another node order can give a different partition ' +
          'of similar modularity, and none is known to be the best possible. Another program, ' +
          "Gephi's Modularity statistic among them, may group differently.",
        numbering: 'community starts at 0 in the files and at 1 on screen'
      },
      density:
        'edges over ordered pairs in the same period, each node in its period as nodePeriods ' +
        'describes; centralization is empty when nodes are in several periods, and density, ' +
        'global efficiency and centralization are empty when a node is in more than one',
      census:
        'the dyad and triad censuses count only pairs and triples within one period, and are ' +
        'empty when a node is in more than one; ' +
        "triad types use Holland and Leinhardt's MAN notation (numbers of mutual, asymmetric " +
        'and null pairs; D down, U up, C cyclic, T transitive)',
      eiIndex:
        "Krackhardt and Stern's E-I (external-internal) index over today's peer groups of each peer " +
        'grouping activity, listed in peer-groups.csv; a student takes the group of the workgroup ' +
        'they are in today',
      emptyCell: 'not applicable or not known, never 0'
    },
    reading: {
      encoding:
        'UTF-8 with a byte order mark; in base R use read.csv(file, fileEncoding = "UTF-8-BOM")',
      lists: 'cells holding several pseudonyms or ids separate them with single spaces',
      formulaGuard:
        "a text cell that would start with = + - or @ is written with a leading ' so that a " +
        'spreadsheet does not run it; numbers are written as they are',
      numbers:
        'edge weights in the GEXF files and weighted degrees in the node tables and GEXF files ' +
        'are rounded to 9 decimal ' +
        'places, which removes the noise of adding fractions such as 1/3, so a sum of them may ' +
        'differ from 1 in the last place; share_weight and every other figure are written at full ' +
        'precision. Compare figures with a tolerance rather than for equality: a tiny value can be ' +
        'floating-point noise of a true 0, or for hub and authority scores the remaining error of ' +
        'an iteration that stops once it changes by less than its tolerance, and nothing in this ' +
        'export marks which',
      dynamicGexf:
        'each weight and count holds from its reply until 1 ms before the next reply on the same ' +
        'edge, so a time slice at the moment of a reply already includes it; save times are whole ' +
        'milliseconds, so nothing falls between'
    },
    privacy:
      'Reply times are exact, so anyone who can see the discussion can match them to its posts, ' +
      'and through them to the names it shows. Pseudonyms, post numbers and peer group numbers ' +
      'follow the order of database ids, which follows when students joined and posted. The run ' +
      'id, period names and step titles name the class; members_today, team_today, departed, ' +
      'period_today, period_conflict and the peer groups describe a small class closely enough ' +
      'for a classmate to tell who is who: a student who changed period is rare and remembered. ' +
      'A reply_hidden row still names the authors of a post the teacher hid, with its exact ' +
      'time. Treat every file of this export as identifying even when it holds only pseudonyms.',
    files: [
      ...files.map((file) => ({
        name: file.name,
        description: file.description,
        ...(file.columns == null ? {} : { columns: file.columns })
      })),
      { name: 'metadata.json', description: 'This file.' }
    ]
  };
}
