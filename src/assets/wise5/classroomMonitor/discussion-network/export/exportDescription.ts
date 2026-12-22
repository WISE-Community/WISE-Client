import { AuthorSource, readAuthorField } from '../../../components/discussion/domain/authorship';
import { DiscussionNetwork, NetworkUnit } from '../analysis/discussionNetwork';
import { isWholeDiscussion, TimeWindow } from '../analysis/timeWindow';
import { DiscussionSnapshot } from '../data/discussionNetworkData.service';
import { LOUVAIN_RESOLUTION, LOUVAIN_SEED } from '../graph/networkGraph';
import { PAGE_RANK_DAMPING } from '../metrics/nodeCentrality';

export interface DescriptionContext {
  window: TimeWindow;
  untimed: number;
  periodId: number;
  excludeHidden: boolean;
  /** Discussions the teacher combined; 1 when only the one being graded is shown. */
  discussions: number;
  /** Authors inferred from today's class list were left out. */
  recordedAuthorsOnly: boolean;
  /** A time range is set and only the nodes active in it were kept. */
  activeOnly: boolean;
}

/** The text a GEXF file carries in its description, so the file says what it holds. */
export function describeNetworkExport(
  network: DiscussionNetwork,
  context: DescriptionContext,
  dynamic: boolean
): string {
  const coverage = network.coverage;
  const lines =
    network.unit === 'team'
      ? [
          'Weighted reply network of the teams in a WISE Discussion.',
          'Each edge points from the team that replied to the team whose post it answered;',
          'its weight and its count attribute are both the number of such replies.',
          ...describeUnrecordedTargets(),
          `Drawn from ${coverage.counted} of ${coverage.replies} submitted replies. Not drawn:`,
          `${coverage.selfReplies} answered the team's own post,`,
          `${coverage.unresolved} answered a post that is missing, malformed, unsubmitted, in another thread or period, or has no workgroup,`,
          `${coverage.hidden} were left out as hidden.`
        ]
      : describeStudentExport(network, context.recordedAuthorsOnly);
  const combined = context.discussions > 1;
  return [
    ...lines,
    ...(combined
      ? [
          `Discussions combined: ${context.discussions}; a post that more than one of them shows`,
          'is counted once.'
        ]
      : []),
    ...describeTime(context.window, context.untimed, dynamic, context.activeOnly),
    `Periods: ${context.periodId === -1 ? 'all' : 'one'}.`,
    'A reply is counted within the period it was posted in, and each node is in the period of',
    'its posts, or of the class list today when it wrote none.',
    ...describeConflicts(network),
    `Hidden posts: ${context.excludeHidden ? 'excluded' : 'included'}.`,
    `Betweenness is unweighted and not normalized.`,
    `PageRank is weighted, with damping ${PAGE_RANK_DAMPING}, uniform teleport and dangling nodes`,
    'spread uniformly. Hub and authority are weighted HITS (hyperlink-induced topic search) scores',
    'summing to 1, written only when the largest eigenvalue of A^T A, A the weighted adjacency',
    'matrix, is simple, the iteration settled and the nodes are in one period.',
    'Harmonic closeness in and out are unnormalized sums of 1/distance, over unweighted shortest',
    'paths, to and from each node.',
    'Constraint, effective size, coreness and clustering use the undirected projection with',
    'binary ties. A figure that does not apply to a node is left out of that node, not written as 0.',
    'Communities: Louvain on the directed graph (directed modularity),',
    `resolution ${LOUVAIN_RESOLUTION}, seed ${LOUVAIN_SEED};`,
    "Gephi's Modularity treats edges as undirected and may group differently.",
    combined
      ? "Pseudonyms are numbered over the current class list and the combined Discussions' authors,"
      : "Pseudonyms are numbered over the current class list and this Discussion's authors,",
    'so they match between periods of one export but can shift when the class list changes.'
  ].join(' ');
}

function describeStudentExport(network: DiscussionNetwork, recordedOnly: boolean): string[] {
  const coverage = network.coverage;
  const authorship = network.authorship;
  const sources = authorship.postSources;
  const shownPosts = sources.recorded + sources.inferred + sources.invalid + sources.unknown;
  return [
    'Weighted reply network of the students in a WISE Discussion.',
    'Each reply gives an edge from each of its authors to each author of the post it answered,',
    'other than themselves. The K edges of one reply share its weight of 1, each taking 1/K,',
    'so weight is a sum of shares and the count attribute is the number of replies.',
    ...describeUnrecordedTargets(),
    'Authors were chosen by the students when they posted and are not verified by the platform.',
    ...(recordedOnly
      ? [
          'Only these recorded authors count: a post saved before authors were recorded has no',
          'known author, even when its workgroup has one member today.',
          `Authors of the ${shownPosts} posts shown: ${sources.recorded} recorded,`,
          `${sources.inferred} not counted although the current class list would infer them,`,
          `${sources.invalid + sources.unknown} not known otherwise.`
        ]
      : [
          "A post saved before authors were recorded is credited to its workgroup's member when the",
          'workgroup has exactly one member today, which the current class list cannot prove was',
          'true when it was posted; otherwise its authors are not known.',
          `Authors of the ${shownPosts} posts shown: ${sources.recorded} recorded,`,
          `${sources.inferred} inferred from the current class list,`,
          `${sources.invalid + sources.unknown} not known.`
        ]),
    `Of the ${sum(authorship.replierSources)} replies to a shown post, the authors of the reply`,
    `were ${describeSources(authorship.replierSources, recordedOnly)}, and the authors of the post it`,
    `answered were ${describeSources(authorship.targetSources, recordedOnly)}.`,
    `Drawn from ${coverage.counted} of ${coverage.replies} submitted replies,`,
    `${authorship.withinTeam} of them answering a post by the same workgroup. Not drawn:`,
    `${coverage.selfReplies} were written by one student alone to a post that student alone wrote,`,
    recordedOnly
      ? `${authorship.replierUnknown} had no recorded author,`
      : `${authorship.replierUnknown} had authors who are not known,`,
    `${authorship.targetUnknown} had known authors but answered a post whose authors are not known,`,
    `${coverage.unresolved} answered a post that is missing, malformed, unsubmitted, in another thread or period, or has no workgroup,`,
    `${coverage.hidden} were left out as hidden.`
  ];
}

function describeUnrecordedTargets(): string[] {
  return [
    'A reply that did not record which post it answered is read as answering the top-level post',
    'of its thread, the only post a reply could answer before targets were recorded.'
  ];
}

export function describeTime(
  window: TimeWindow,
  untimed: number,
  dynamic: boolean,
  activeOnly = false
): string[] {
  const lines = isWholeDiscussion(window)
    ? ['Time window: the whole discussion.']
    : [
        `Time window, in UTC: posts saved from ${window.start == null ? 'the start' : new Date(window.start).toISOString()}`,
        `until ${window.end == null ? 'the posts last loaded on screen' : new Date(window.end).toISOString() + ', excluded'};`,
        'reply targets were found among all posts, so a reply may answer a post from before it.',
        `${untimed} shown posts with no save time were left out.`,
        activeOnly
          ? 'Only the nodes that posted in the window, or were answered in it by a reply drawn as an edge, are kept, so figures are over those taking part and their denominators differ between windows.'
          : 'Every node of the whole discussion is kept; one that neither posted nor was replied to in the window has zero posts, replies and edges.'
      ];
  if (!dynamic) {
    return [...lines, 'Static: one edge per ordered pair with its total weight, and no timeline.'];
  }
  return [
    ...lines,
    'Dynamic: each edge exists from its first reply, and its weight and count are cumulative,',
    'changing at each later reply; each value ends 1 ms before the next begins, so a time slice at',
    'the moment of a reply includes it. Times are in UTC. Node figures are those of the whole window.',
    ...(isWholeDiscussion(window) && untimed > 0
      ? [
          `${untimed} shown posts have no save time; their replies count from the start of the timeline.`
        ]
      : []),
    'Reply times are exact, so anyone who can see the discussion can match them to its posts:',
    'treat this file as identifying even when its labels are pseudonyms.'
  ];
}

/**
 * The whole class list in every period and every author in the loaded posts, so a departed
 * author has a pseudonym and the period filter does not renumber anyone. Recorded authors are
 * read from every loaded post, not only the posts in the selected periods.
 */
export function pseudonymPopulation(snapshot: DiscussionSnapshot, unit: NetworkUnit): number[] {
  if (unit === 'team') {
    return [
      ...snapshot.roster.map((member) => member.workgroupId),
      ...snapshot.posts.map((post) => post.workgroupId).filter((id) => id != null)
    ];
  }
  const recorded = snapshot.posts.flatMap((post) => {
    const field = readAuthorField(post.studentData);
    return field.kind === 'valid' ? field.userIds : [];
  });
  return [...snapshot.students.map((student) => student.userId), ...recorded];
}

function describeConflicts(network: DiscussionNetwork): string[] {
  const conflicts = network.nodes.filter((node) => node.periodConflict).length;
  return conflicts === 0
    ? []
    : [
        `${conflicts} nodes wrote posts in more than one period, hidden posts included, usually`,
        'after moving during the discussion; they are in the period of their latest post (attribute',
        'periodConflict), and figures that compare pairs within a period, such as density, are not',
        'meaningful for this file.'
      ];
}

function sum(sources: Record<AuthorSource, number>): number {
  return sources.recorded + sources.inferred + sources.invalid + sources.unknown;
}

function describeSources(sources: Record<AuthorSource, number>, recordedOnly: boolean): string {
  return (
    `${sources.recorded} recorded, ${sources.inferred} ${recordedOnly ? 'inferable but not counted' : 'inferred'}, ` +
    `${sources.invalid + sources.unknown} not known`
  );
}
