import { DIRECT_REPLY_FIELD } from '../../../components/discussion/domain/directReply';
import { AUTHOR_FIELD } from '../../../components/discussion/domain/authorship';
import {
  buildStudentNetwork,
  buildTeamNetwork,
  DiscussionNetwork,
  NetworkCoverage,
  RosterStudent,
  StudentNetworkInput
} from './discussionNetwork';
import { buildDiscussionScope, RosterWorkgroup } from './replyEvents';
import { isSameNetwork } from './unitEquivalence';

/*
 * Period 1: workgroup 10 is student 7 alone, workgroup 11 is students 8 and 9, workgroup 12 has no
 * members, and student 40 is in no workgroup. Student 55 has left the class; workgroup 99 was
 * theirs. Period 2: workgroup 20 is student 30. Every expected figure was counted by hand.
 *
 *   post  wg  authors (source)        answers  pairs (share)
 *   10    99  55 (recorded)           -        a thread, time 50
 *   1     10  7 (inferred)            -        a thread
 *   2     11  8, 9 (recorded)         1        8>7, 9>7 (1/2 each)
 *   3     11  8 (recorded)            2        8>9 (1), within team 11
 *   4     10  7 (inferred)            2        7>8, 7>9 (1/2 each)
 *   5     11  9 (recorded)            3        9>8 (1), within team 11
 *   6     11  8 (recorded)            3        only 8>8, a self reply
 *   9     11  unknown (two members)   -        a thread
 *   7     11  unknown (two members)   1        replier unknown
 *   8     10  7 (inferred)            9        target unknown
 *   11    10  7 (inferred)            10       7>55 (1)
 *   12    11  invalid record          1        replier unknown
 *   20    20  30 (inferred)           -        a thread in period 2
 */
const posts = [
  post(10, 99, 1, 50, { [AUTHOR_FIELD]: [55] }),
  post(1, 10, 1, 100),
  post(2, 11, 1, 200, { [AUTHOR_FIELD]: [9, 8] }, 1),
  post(3, 11, 1, 300, { [AUTHOR_FIELD]: [8] }, 2),
  post(4, 10, 1, 400, {}, 2),
  post(5, 11, 1, 500, { [AUTHOR_FIELD]: [9] }, 3),
  post(6, 11, 1, 600, { [AUTHOR_FIELD]: [8] }, 3),
  post(9, 11, 1, 650),
  post(7, 11, 1, 700, {}, 1),
  post(8, 10, 1, 750, {}, 9, 9),
  post(11, 10, 1, 800, {}, 10, 10),
  post(12, 11, 1, 900, { [AUTHOR_FIELD]: [] }, 1),
  post(20, 20, 2, 100)
];
const roster: RosterWorkgroup[] = [
  { workgroupId: 10, periodId: 1, userIds: [7] },
  { workgroupId: 11, periodId: 1, userIds: [8, 9] },
  { workgroupId: 12, periodId: 1, userIds: [] },
  { workgroupId: 20, periodId: 2, userIds: [30] }
];
const students: RosterStudent[] = [
  { userId: 7, periodId: 1, workgroupId: 10 },
  { userId: 8, periodId: 1, workgroupId: 11 },
  { userId: 9, periodId: 1, workgroupId: 11 },
  { userId: 40, periodId: 1, workgroupId: null },
  { userId: 30, periodId: 2, workgroupId: 20 }
];

function inputFor(overrides: Partial<StudentNetworkInput> = {}): StudentNetworkInput {
  return {
    posts,
    annotations: [],
    roster,
    students,
    periodId: 1,
    excludeHidden: false,
    ...overrides
  };
}

function build(input = inputFor()): { teams: DiscussionNetwork; students: DiscussionNetwork } {
  const scope = buildDiscussionScope(input);
  return { teams: buildTeamNetwork(scope, input), students: buildStudentNetwork(scope, input) };
}

function excluded(coverage: NetworkCoverage, network: DiscussionNetwork): number {
  const authorship = network.authorship;
  return (
    coverage.counted +
    coverage.selfReplies +
    coverage.unresolved +
    coverage.hidden +
    (authorship ? authorship.replierUnknown + authorship.targetUnknown : 0)
  );
}

describe('buildStudentNetwork', () => {
  const network = build().students;

  it('gives each reply an edge from each of its authors to each other author it answered', () => {
    expect(
      network.edges.map(({ source, target, weight, count }) => [source, target, weight, count])
    ).toEqual([
      [7, 8, 0.5, 1],
      [7, 9, 0.5, 1],
      [7, 55, 1, 1],
      [8, 7, 0.5, 1],
      [8, 9, 1, 1],
      [9, 7, 0.5, 1],
      [9, 8, 1, 1]
    ]);
  });

  it('shares one weight among the edges of a reply, so the weights add up to the counted replies', () => {
    const total = network.edges.reduce((sum, edge) => sum + edge.weight, 0);
    expect(total).toBeCloseTo(network.coverage.counted, 12);
  });

  it('keeps each reply on its edges with its share', () => {
    expect(network.edges.find((e) => e.source === 8 && e.target === 7).events).toEqual([
      { replyId: 2, targetPostId: 1, source: 8, target: 7, time: 200, weight: 0.5 }
    ]);
  });

  it('accounts for every reply exactly once', () => {
    expect(network.coverage).toEqual({
      replies: 9,
      withDirectTarget: 9,
      counted: 5,
      selfReplies: 1,
      unresolved: 0,
      hidden: 0
    });
    expect(network.authorship.replierUnknown).toEqual(2);
    expect(network.authorship.targetUnknown).toEqual(1);
    expect(excluded(network.coverage, network)).toEqual(network.coverage.replies);
  });

  it('says where the authors came from, for the posts and for both sides of the replies', () => {
    expect(network.authorship).toEqual({
      postSources: { recorded: 5, invalid: 1, inferred: 4, unknown: 2 },
      studentsWithInferredPosts: 1,
      replierSources: { recorded: 4, invalid: 1, inferred: 3, unknown: 1 },
      targetSources: { recorded: 5, invalid: 0, inferred: 3, unknown: 1 },
      replierUnknown: 2,
      targetUnknown: 1,
      withinTeam: 2
    });
  });

  it('has every student of the period, one in no workgroup and one who has left', () => {
    expect(
      network.nodes.map(({ id, periodId, departed, posts, replies }) => [
        id,
        periodId,
        departed,
        posts,
        replies
      ])
    ).toEqual([
      [7, 1, false, 4, 3],
      [8, 1, false, 3, 3],
      [9, 1, false, 2, 2],
      [40, 1, false, 0, 0],
      [55, 1, true, 1, 0]
    ]);
  });

  it('sums the shares into weighted degrees', () => {
    const figures = (id: number) => {
      const node = network.nodes.find((n) => n.id === id);
      return [node.outDegree, node.weightedOutDegree, node.inDegree, node.weightedInDegree];
    };
    expect(figures(7)).toEqual([3, 2, 2, 1]);
    expect(figures(8)).toEqual([2, 1.5, 2, 1.5]);
    expect(figures(9)).toEqual([2, 1.5, 2, 1.5]);
    expect(figures(55)).toEqual([0, 0, 1, 1]);
  });

  it('analyses a moved student in the period of their posts, keeping the period today beside it', () => {
    // Student 8 posted in period 1 and has since been moved to period 2.
    const moved = students.map((s) => (s.userId === 8 ? { ...s, periodId: 2 } : s));
    const node = build(inputFor({ students: moved })).students.nodes.find((n) => n.id === 8);
    expect([
      node.departed,
      node.periodId,
      node.periodToday,
      node.periodConflict,
      node.posts
    ]).toEqual([false, 1, 2, false, 3]);
  });

  it('takes the period of a departed student from their latest post', () => {
    const later = post(13, 99, 2, 1000, { [AUTHOR_FIELD]: [55] });
    const departed = build(
      inputFor({ posts: [...posts, later], periodId: -1 })
    ).students.nodes.find((n) => n.id === 55);
    expect([departed.departed, departed.periodId, departed.posts]).toEqual([true, 2, 2]);
  });

  it('shares a reply among the pairs that remain once a student answering themselves is dropped', () => {
    // S = {1, 2} replies to T = {2, 3}: 1>2, 1>3 and 2>3 remain, a third each.
    const shared = build(
      inputFor({
        posts: [
          post(1, 10, 1, 100, { [AUTHOR_FIELD]: [2, 3] }),
          post(2, 11, 1, 200, { [AUTHOR_FIELD]: [1, 2] }, 1)
        ]
      })
    ).students;
    expect(shared.edges.map(({ source, target }) => [source, target])).toEqual([
      [1, 2],
      [1, 3],
      [2, 3]
    ]);
    shared.edges.forEach((edge) => expect(edge.weight).toBeCloseTo(1 / 3, 12));
  });

  it('counts a reply its authors wrote to their own post as a self reply, not as an edge', () => {
    const own = build(
      inputFor({
        posts: [
          post(1, 11, 1, 100, { [AUTHOR_FIELD]: [8, 9] }),
          post(2, 11, 1, 200, { [AUTHOR_FIELD]: [8, 9] }, 1)
        ]
      })
    ).students;
    expect(own.edges.map(({ source, target, weight }) => [source, target, weight])).toEqual([
      [8, 9, 0.5],
      [9, 8, 0.5]
    ]);
    const alone = build(
      inputFor({
        posts: [post(1, 10, 1, 100), post(2, 10, 1, 200, {}, 1)]
      })
    ).students;
    expect(alone.edges).toEqual([]);
    expect(alone.coverage.selfReplies).toEqual(1);
  });

  it('does not credit a hidden post to anyone', () => {
    const hidden = build(
      inputFor({
        annotations: [
          {
            type: 'inappropriateFlag',
            studentWorkId: 2,
            serverSaveTime: 1,
            data: { action: 'Delete' }
          }
        ],
        excludeHidden: true
      })
    ).students;
    expect(hidden.nodes.find((n) => n.id === 9).posts).toEqual(1);
    expect(hidden.edges.some((e) => e.target === 7 && e.source === 9)).toBeFalse();
    expect(excluded(hidden.coverage, hidden)).toEqual(hidden.coverage.replies);
  });
});

describe('the team network of the same replies', () => {
  const teams = build().teams;

  it('leaves out the replies within a team that the student network draws', () => {
    expect(teams.coverage.counted).toEqual(6);
    expect(teams.coverage.selfReplies).toEqual(3);
    expect(excluded(teams.coverage, teams)).toEqual(teams.coverage.replies);
    expect(teams.authorship).toBeUndefined();
  });
});

describe('isSameNetwork', () => {
  function same(input: StudentNetworkInput): boolean {
    const scope = buildDiscussionScope(input);
    const inPeriod = input.roster.filter((entry) => entry.periodId === input.periodId);
    return isSameNetwork(
      buildTeamNetwork(scope, input),
      buildStudentNetwork(scope, input),
      scope,
      inPeriod
    );
  }

  const soloRoster: RosterWorkgroup[] = [
    { workgroupId: 10, periodId: 1, userIds: [7] },
    { workgroupId: 11, periodId: 1, userIds: [8] },
    { workgroupId: 12, periodId: 1, userIds: [9] }
  ];
  const soloStudents: RosterStudent[] = [
    { userId: 7, periodId: 1, workgroupId: 10 },
    { userId: 8, periodId: 1, workgroupId: 11 },
    { userId: 9, periodId: 1, workgroupId: 12 }
  ];
  const soloPosts = [post(1, 10, 1, 100), post(2, 11, 1, 200, {}, 1), post(3, 10, 1, 300, {}, 2)];

  it('is true when every team is one student who wrote all its posts', () => {
    expect(
      same(inputFor({ posts: soloPosts, roster: soloRoster, students: soloStudents }))
    ).toBeTrue();
  });

  it('is false for teammates who were split after one answered the other', () => {
    // 8 answered 7 while both were in workgroup 10; 8 is now alone in workgroup 11.
    const split = [
      post(1, 10, 1, 100, { [AUTHOR_FIELD]: [7] }),
      post(2, 10, 1, 200, { [AUTHOR_FIELD]: [8] }, 1)
    ];
    expect(
      same(inputFor({ posts: split, roster: soloRoster, students: soloStudents }))
    ).toBeFalse();
  });

  it('is false for one student who posted from two workgroups', () => {
    const moved = [...soloPosts, post(4, 12, 1, 400, { [AUTHOR_FIELD]: [7] }, 2)];
    expect(
      same(inputFor({ posts: moved, roster: soloRoster, students: soloStudents }))
    ).toBeFalse();
  });

  it('is false while a student in no workgroup is a node of the student network only', () => {
    const extra = [...soloStudents, { userId: 40, periodId: 1, workgroupId: null }];
    expect(same(inputFor({ posts: soloPosts, roster: soloRoster, students: extra }))).toBeFalse();
  });

  it('is false when a team has two members, even if only one of them ever posted', () => {
    const pair = [...soloRoster.slice(0, 2), { workgroupId: 12, periodId: 1, userIds: [9, 40] }];
    const pairStudents = [...soloStudents, { userId: 40, periodId: 1, workgroupId: 12 }];
    expect(same(inputFor({ posts: soloPosts, roster: pair, students: pairStudents }))).toBeFalse();
  });

  describe('when the two networks have as many nodes and edges', () => {
    // Hand-built networks, so each check is the only one that can tell them apart.
    const teamNode = (id: number) => ({ ...emptyNode(), id });
    const edge = (source: number, target: number, weight = 1) => ({
      source,
      target,
      weight,
      count: 1,
      events: []
    });
    const teams: DiscussionNetwork = {
      unit: 'team',
      nodes: [teamNode(10), teamNode(11)],
      edges: [edge(11, 10)],
      coverage: null
    };
    const studentsOf = (edges: any[]): DiscussionNetwork => ({
      unit: 'student',
      nodes: [teamNode(7), teamNode(8)],
      edges,
      coverage: null
    });
    const scopeOf = (authored: [number, number[]][]): any => ({
      posts: authored.map(([workgroupId, userIds]) => ({
        workgroupId,
        hidden: false,
        authors: { userIds, source: 'recorded' }
      })),
      replies: []
    });
    const solo = scopeOf([
      [10, [7]],
      [11, [8]]
    ]);

    it('is true when the correspondence carries every edge with its weight', () => {
      expect(isSameNetwork(teams, studentsOf([edge(8, 7)]), solo, [])).toBeTrue();
    });

    it('is false when an edge runs the other way or weighs differently', () => {
      expect(isSameNetwork(teams, studentsOf([edge(7, 8)]), solo, [])).toBeFalse();
      expect(isSameNetwork(teams, studentsOf([edge(8, 7, 0.5)]), solo, [])).toBeFalse();
    });

    it('is false when a team stands for two students', () => {
      const shared = scopeOf([
        [10, [7, 9]],
        [11, [8]]
      ]);
      expect(isSameNetwork(teams, studentsOf([edge(8, 7)]), shared, [])).toBeFalse();
    });

    it('is false when a student stands for two teams', () => {
      const twice = scopeOf([
        [10, [7]],
        [11, [8]],
        [12, [7]]
      ]);
      expect(isSameNetwork(teams, studentsOf([edge(8, 7)]), twice, [])).toBeFalse();
    });

    it('is false when a shown post has no known author, even on a team with one member', () => {
      const unknown = scopeOf([
        [10, [7]],
        [11, [8]],
        [10, []]
      ]);
      const roster = [
        { workgroupId: 10, periodId: 1, userIds: [7] },
        { workgroupId: 11, periodId: 1, userIds: [8] }
      ];
      expect(isSameNetwork(teams, studentsOf([edge(8, 7)]), solo, roster)).toBeTrue();
      expect(isSameNetwork(teams, studentsOf([edge(8, 7)]), unknown, roster)).toBeFalse();
    });

    it('is false when a node counts other posts or replies than its counterpart', () => {
      const busier = studentsOf([edge(8, 7)]);
      busier.nodes[0] = { ...busier.nodes[0], posts: 1 };
      expect(isSameNetwork(teams, busier, solo, [])).toBeFalse();
      const replier = studentsOf([edge(8, 7)]);
      replier.nodes[1] = { ...replier.nodes[1], replies: 1 };
      expect(isSameNetwork(teams, replier, solo, [])).toBeFalse();
    });
  });

  it('is false when a post has no known author', () => {
    const unknown = [...soloPosts, post(4, 99, 1, 400, {}, 1)];
    expect(
      same(inputFor({ posts: unknown, roster: soloRoster, students: soloStudents }))
    ).toBeFalse();
  });
});

function post(
  id: number,
  workgroupId: number,
  periodId: number,
  time: number,
  studentData: any = {},
  targetId?: number,
  threadId: number = 1
): any {
  const data: any = { isSubmit: true, ...studentData };
  if (targetId != null) {
    data.componentStateIdReplyingTo = threadId;
    data[DIRECT_REPLY_FIELD] = targetId;
  }
  return { id, workgroupId, periodId, serverSaveTime: time, studentData: data };
}

function emptyNode(): any {
  return {
    periodId: 1,
    periodToday: 1,
    periodConflict: false,
    departed: false,
    posts: 0,
    replies: 0,
    inDegree: 0,
    outDegree: 0,
    weightedInDegree: 0,
    weightedOutDegree: 0
  };
}
