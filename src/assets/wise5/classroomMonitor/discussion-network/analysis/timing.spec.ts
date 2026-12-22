import { DIRECT_REPLY_FIELD } from '../../../components/discussion/domain/directReply';
import { AUTHOR_FIELD } from '../../../components/discussion/domain/authorship';
import { analyseNetwork } from '../graph/networkGraph';
import { buildStudentNetwork, buildTeamNetwork, StudentNetworkInput } from './discussionNetwork';
import { buildDiscussionScope } from './replyEvents';
import { inWindow, windowScope, WHOLE_DISCUSSION, withPopulation } from './timeWindow';
import { cumulativeGrowth, quartiles, replyLatencies, threadStructure } from './timing';

/*
 * Period 1: workgroup 10 is student 7, workgroup 11 is students 8 and 9, workgroup 12 is student 6.
 * Times are milliseconds. Every expected figure was counted by hand.
 *
 *   post  wg  authors  time   answers          latency  depth
 *   1     10  7        1000   -                -        -
 *   2     11  8, 9     4000   1                3000     1
 *   3     12  6        6000   2                2000     2
 *   6     12  6        7000   1, not recorded  6000     1
 *   7     10  7        8000   99, missing      -        unknown
 *   30    12  6        9000   -                -        -
 *   5     11  8        15000  4, saved later   negative 4
 *   4     10  7        16000  3                10000    3
 */
const posts = [
  post(1, 10, 1000),
  post(2, 11, 4000, [8, 9], 1),
  post(3, 12, 6000, null, 2),
  replyWithoutTarget(6, 12, 7000),
  post(7, 10, 8000, null, 99),
  post(30, 12, 9000),
  post(5, 11, 15000, [8], 4),
  post(4, 10, 16000, null, 3)
];

function input(extra: any[] = [], annotations: any[] = []): StudentNetworkInput {
  return {
    posts: [...posts, ...extra],
    annotations,
    roster: [
      { workgroupId: 10, periodId: 1, userIds: [7] },
      { workgroupId: 11, periodId: 1, userIds: [8, 9] },
      { workgroupId: 12, periodId: 1, userIds: [6] }
    ],
    students: [
      { userId: 6, periodId: 1, workgroupId: 12 },
      { userId: 7, periodId: 1, workgroupId: 10 },
      { userId: 8, periodId: 1, workgroupId: 11 },
      { userId: 9, periodId: 1, workgroupId: 11 }
    ],
    periodId: 1,
    excludeHidden: true
  };
}

describe('quartiles', () => {
  it('interpolates linearly between ranks, as numpy does by default', () => {
    // numpy.percentile([4, 1, 3, 2], [25, 50, 75]) is [1.75, 2.5, 3.25]
    expect(quartiles([4, 1, 3, 2])).toEqual({
      count: 4,
      min: 1,
      q1: 1.75,
      median: 2.5,
      q3: 3.25,
      max: 4
    });
    // numpy.percentile([2000, 3000, 10000], [25, 50, 75]) is [2500, 3000, 6500]
    expect(quartiles([10000, 2000, 3000])).toEqual({
      count: 3,
      min: 2000,
      q1: 2500,
      median: 3000,
      q3: 6500,
      max: 10000
    });
  });

  it('gives the one value for every quartile of one value, and nothing for none', () => {
    expect(quartiles([5])).toEqual({ count: 1, min: 5, q1: 5, median: 5, q3: 5, max: 5 });
    expect(quartiles([])).toBeNull();
  });
});

describe('time window', () => {
  it('includes its start and excludes its end', () => {
    expect(inWindow(4000, { start: 4000, end: 16000 })).toBeTrue();
    expect(inWindow(16000, { start: 4000, end: 16000 })).toBeFalse();
    expect(inWindow(15999, { start: null, end: 16000 })).toBeTrue();
    expect(inWindow(3999, { start: 4000, end: null })).toBeFalse();
  });

  it('keeps a reply in the window that answers a post from before it', () => {
    const { scope } = windowScope(buildDiscussionScope(input()), { start: 4000, end: 16000 });
    expect(scope.posts.map((p) => p.id)).toEqual([2, 3, 6, 7, 30, 5]);
    const teams = buildTeamNetwork(scope, input());
    expect(teams.coverage.replies).toEqual(5);
    expect(teams.coverage.counted).toEqual(4);
    // Posts 2 and 6 answer post 1, saved before the window, and post 5 answers post 4, saved
    // after it.
    expect(teams.edges.map((e) => [e.source, e.target, e.weight])).toEqual([
      [11, 10, 2],
      [12, 10, 1],
      [12, 11, 1]
    ]);
    expect(teams.nodes.find((n) => n.id === 10).posts).toEqual(1);
  });

  it('keeps posts with no save time only for the whole discussion, and counts shown ones', () => {
    const untimed = { ...post(50, 12, 0), serverSaveTime: undefined };
    const hiddenUntimed = { ...post(51, 12, 0), serverSaveTime: undefined };
    const scope = buildDiscussionScope(input([untimed, hiddenUntimed], [hide(51)]));
    expect(windowScope(scope, WHOLE_DISCUSSION)).toEqual({ scope, untimed: 1 });
    const windowed = windowScope(scope, { start: null, end: 100000 });
    expect(windowed.untimed).toEqual(1);
    expect(windowed.scope.posts.some((p) => p.id === 50)).toBeFalse();
  });
});

describe('withPopulation', () => {
  it('keeps every node of the whole network, with its period and nothing counted in the window', () => {
    const departedPosts = [post(80, 99, 500), post(81, 99, 20000, null, 1)];
    const whole = buildDiscussionScope(input(departedPosts));
    const { scope } = windowScope(whole, { start: 4000, end: 16000 });
    const wholeTeams = buildTeamNetwork(whole, input(departedPosts));
    const windowed = buildTeamNetwork(scope, input(departedPosts));
    expect(windowed.nodes.some((n) => n.id === 99)).toBeFalse();
    const aligned = withPopulation(windowed, wholeTeams);
    expect(aligned.nodes.map((n) => n.id)).toEqual(wholeTeams.nodes.map((n) => n.id));
    expect(aligned.nodes.find((n) => n.id === 99)).toEqual(
      jasmine.objectContaining({ departed: true, posts: 0, replies: 0, weightedInDegree: 0 })
    );
    expect(aligned.nodes.find((n) => n.id === 11)).toEqual(windowed.nodes.find((n) => n.id === 11));
    expect(aligned.edges).toBe(windowed.edges);
  });
  it('gives a node the periods of the whole discussion, not of its posts in the window', () => {
    // Team 99 left the class; its first post was in period 1 and a later one in period 2.
    const moved = [post(80, 99, 500), { ...post(82, 99, 5000), periodId: 2 }];
    const all = { ...input(moved), periodId: -1 };
    const whole = buildDiscussionScope(all);
    const { scope } = windowScope(whole, { start: 4000, end: null });
    const windowed = buildTeamNetwork(scope, all);
    expect(windowed.nodes.find((n) => n.id === 99)).toEqual(
      jasmine.objectContaining({ periodId: 2, periodConflict: false })
    );
    const aligned = withPopulation(windowed, buildTeamNetwork(whole, all));
    expect(aligned.nodes.find((n) => n.id === 99)).toEqual(
      jasmine.objectContaining({
        periodId: 2,
        periodConflict: true,
        periodToday: null,
        departed: true,
        posts: 1
      })
    );
  });
});

describe('replyLatencies', () => {
  const scope = buildDiscussionScope(input());

  it('counts each reply once over the class, and leaves out negative ones', () => {
    const latency = replyLatencies(scope, 'team');
    expect(latency.overall).toEqual(quartiles([3000, 2000, 6000, 10000]));
    expect(latency.negative).toEqual(1);
    expect(latency.missingTime).toEqual(0);
    expect([...latency.byNode].map(([id, q]) => [id, q.median])).toEqual([
      [11, 3000],
      [12, 4000],
      [10, 10000]
    ]);
  });

  it('gives a reply by two students to each of them, and still once over the class', () => {
    const latency = replyLatencies(scope, 'student');
    expect(latency.overall.count).toEqual(4);
    expect(latency.byNode.get(8).median).toEqual(3000);
    expect(latency.byNode.get(9).median).toEqual(3000);
    expect(latency.byNode.get(6).median).toEqual(4000);
    expect(latency.byNode.get(7).median).toEqual(10000);
  });

  it('counts a reply with no save time apart, not as a negative latency', () => {
    const untimedReply = { ...post(62, 11, 0, [8], 1), serverSaveTime: undefined };
    const latency = replyLatencies(buildDiscussionScope(input([untimedReply])), 'team');
    expect(latency.missingTime).toEqual(1);
    expect(latency.negative).toEqual(1);
  });

  it('counts a reply or answered post with no save time apart', () => {
    const untimedRoot = { ...post(60, 10, 0), serverSaveTime: undefined };
    const latency = replyLatencies(
      buildDiscussionScope(input([untimedRoot, post(61, 11, 20000, [8], 60, 60)])),
      'team'
    );
    expect(latency.missingTime).toEqual(1);
    expect(latency.overall.count).toEqual(4);
  });

  it('has no latency for a reply to a hidden post', () => {
    const latency = replyLatencies(buildDiscussionScope(input([], [hide(3)])), 'team');
    // Post 3 is hidden, and post 4 answers it.
    expect(latency.overall).toEqual(quartiles([3000, 6000]));
  });
});

describe('threadStructure', () => {
  it('counts replies per thread, threads with none included', () => {
    const threads = threadStructure(buildDiscussionScope(input()));
    expect(threads.threads).toEqual(2);
    // Thread 1 has replies 2, 3, 4, 5, 6 and 7; thread 30 has none.
    expect(threads.size).toEqual(quartiles([6, 0]));
    expect(threads.depth).toEqual(quartiles([1, 2, 1, 4, 3]));
    expect(threads.depthUnknown).toEqual(1);
  });

  it('leaves a hidden reply out of the size but follows the chain through it', () => {
    const threads = threadStructure(buildDiscussionScope(input([], [hide(3)])));
    expect(threads.size).toEqual(quartiles([5, 0]));
    expect(threads.depth).toEqual(quartiles([1, 1, 4, 3]));
  });

  it('counts a thread whose top-level post is before the window', () => {
    const { scope } = windowScope(buildDiscussionScope(input()), { start: 4000, end: 7000 });
    const threads = threadStructure(scope);
    expect(threads.threads).toEqual(1);
    expect(threads.size).toEqual(quartiles([2]));
  });

  it('gives no depth to a reply whose chain loops', () => {
    const a = post(40, 10, 1, null, 41);
    const b = post(41, 11, 2, null, 40);
    const scope = buildDiscussionScope({ ...input(), posts: [posts[0], posts[1], a, b] });
    const threads = threadStructure(scope);
    expect(threads.depthUnknown).toEqual(2);
    expect(threads.depth).toEqual(quartiles([1]));
  });
});

describe('cumulativeGrowth', () => {
  it('rebuilds the network moment by moment and ends on the network shown', () => {
    const scope = buildDiscussionScope(input());
    const teams = buildTeamNetwork(scope, input());
    const growth = cumulativeGrowth(scope, teams);
    const row = (time: number) => growth.points.find((p) => p.time === time);
    expect(growth.points.map((p) => p.time)).toEqual([
      1000, 4000, 6000, 7000, 8000, 9000, 15000, 16000
    ]);
    expect(row(1000)).toEqual({
      time: 1000,
      posted: 0,
      replies: 0,
      posters: 1,
      tied: 0,
      edges: 0,
      density: 0,
      activeDensity: null
    });
    expect(row(4000)).toEqual({
      time: 4000,
      posted: 1,
      replies: 1,
      posters: 2,
      tied: 2,
      edges: 1,
      density: 1 / 6,
      activeDensity: 1 / 2
    });
    // Post 5 repeats the pair 11 > 10: one more reply, no new edge. By then five replies were
    // posted, of which the unresolved reply 7 is not drawn.
    expect(row(15000).posted).toEqual(5);
    expect(row(15000).replies).toEqual(4);
    expect(row(15000).edges).toEqual(3);
    const last = growth.points[growth.points.length - 1];
    expect(last.density).toEqual(analyseNetwork(teams).whole.density);
    expect(last.edges).toEqual(teams.edges.length);
  });

  it('counts a pair that replied either way as one edge when direction is ignored', () => {
    const scope = buildDiscussionScope(input());
    for (const network of [buildTeamNetwork(scope, input()), buildStudentNetwork(scope, input())]) {
      const growth = cumulativeGrowth(scope, network, true);
      const last = growth.points[growth.points.length - 1];
      const pairs = new Set(
        network.edges.map((e) => `${Math.min(e.source, e.target)}-${Math.max(e.source, e.target)}`)
      );
      expect(last.edges).toEqual(pairs.size);
      expect(last.density).toEqual(analyseNetwork(network, true).whole.density);
    }
    // Two students answering one: two pairs over the 6 pairs of four students.
    const students = buildStudentNetwork(scope, input());
    const at4000 = cumulativeGrowth(scope, students, true).points.find((p) => p.time === 4000);
    expect(at4000.edges).toEqual(2);
    expect(at4000.density).toEqual(2 / 6);
    expect(at4000.activeDensity).toEqual(2 / 3);
  });

  it('counts students as posters apart from students with a tie', () => {
    const scope = buildDiscussionScope(input());
    const students = buildStudentNetwork(scope, input());
    const at4000 = cumulativeGrowth(scope, students).points.find((p) => p.time === 4000);
    // Post 2 by 8 and 9 answers post 1 by 7: three posters, three tied, two edges.
    expect(at4000.posters).toEqual(3);
    expect(at4000.tied).toEqual(3);
    expect(at4000.edges).toEqual(2);
    expect(at4000.density).toEqual(2 / 12);
    expect(at4000.activeDensity).toEqual(2 / 6);
  });

  it('counts only pairs within one period in both densities', () => {
    const periodPosts = [
      { ...post(70, 20, 2000), periodId: 2 },
      { ...post(71, 21, 3000, null, 70, 70), periodId: 2 }
    ];
    const twoPeriods = { ...input(periodPosts), periodId: -1 };
    twoPeriods.roster = [
      ...twoPeriods.roster,
      { workgroupId: 20, periodId: 2, userIds: [30] },
      { workgroupId: 21, periodId: 2, userIds: [31] }
    ];
    const scope = buildDiscussionScope(twoPeriods);
    const teams = buildTeamNetwork(scope, twoPeriods);
    const growth = cumulativeGrowth(scope, teams);
    // Three teams in period 1 and two in period 2: 6 + 2 ordered pairs, not 5 * 4.
    const at3000 = growth.points.find((p) => p.time === 3000);
    expect(at3000.edges).toEqual(1);
    expect(at3000.density).toEqual(1 / 8);
    // Active: team 10 in period 1, teams 20 and 21 in period 2, so only 2 pairs.
    expect(at3000.activeDensity).toEqual(1 / 2);
    const last = growth.points[growth.points.length - 1];
    expect(last.density).toEqual(analyseNetwork(teams).whole.density);
  });

  it('builds up only the replies saved in the window', () => {
    const { scope } = windowScope(buildDiscussionScope(input()), { start: 4000, end: 16000 });
    const teams = buildTeamNetwork(scope, input());
    const growth = cumulativeGrowth(scope, teams);
    expect(growth.points[0].time).toEqual(4000);
    expect(growth.points[growth.points.length - 1]).toEqual(
      jasmine.objectContaining({ time: 15000, posted: 5, replies: 4, edges: 3 })
    );
    expect(replyLatencies(scope, 'team').overall).toEqual(quartiles([3000, 2000, 6000]));
  });

  it('keeps posts with no save time off the timeline and counts them', () => {
    const untimed = { ...post(50, 12, 0), serverSaveTime: undefined };
    const scope = buildDiscussionScope(input([untimed]));
    const growth = cumulativeGrowth(scope, buildTeamNetwork(scope, input([untimed])));
    expect(growth.untimed).toEqual(1);
    expect(growth.points.some((p) => p.time <= 0)).toBeFalse();
  });
});

function post(
  id: number,
  workgroupId: number,
  time: number,
  authors: number[] = null,
  targetId?: number,
  threadId: number = 1
): any {
  const studentData: any = { isSubmit: true };
  if (authors != null) {
    studentData[AUTHOR_FIELD] = authors;
  }
  if (targetId != null) {
    studentData.componentStateIdReplyingTo = threadId;
    studentData[DIRECT_REPLY_FIELD] = targetId;
  }
  return { id, workgroupId, periodId: 1, serverSaveTime: time, studentData };
}

function replyWithoutTarget(id: number, workgroupId: number, time: number): any {
  return {
    id,
    workgroupId,
    periodId: 1,
    serverSaveTime: time,
    studentData: { isSubmit: true, componentStateIdReplyingTo: 1 }
  };
}

function hide(postId: number): any {
  return {
    type: 'inappropriateFlag',
    studentWorkId: postId,
    serverSaveTime: 99999,
    data: { action: 'Delete' }
  };
}
