import { DIRECT_REPLY_FIELD } from '../../../components/discussion/domain/directReply';
import {
  ALL_PERIODS,
  buildTeamNetwork,
  DiscussionNetwork,
  egoNetwork,
  getHiddenPostIds
} from './discussionNetwork';
import { buildDiscussionScope, DiscussionScopeInput } from './replyEvents';

/*
 * Period 1 holds workgroups 10, 11, 12 and 13; 13 never posts. Workgroup 99 has left the class but
 * wrote post 10. Period 2 holds workgroup 20. Every expected figure below was counted by hand.
 *
 *   post  author  thread  answers  time   gives
 *   1     10      -       -        100    a thread
 *   2     11      1       1        200    11 -> 10
 *   3     12      1       2        300    12 -> 11
 *   4     10      1       3        400    10 -> 12
 *   5     11      1       1        500    11 -> 10
 *   6     12      1       (none)   600    12 -> 10, as a reply to the top-level post
 *   7     10      1       1        700    self reply, no edge
 *   8     11      1       999      750    missing target, no edge
 *   9     12      1       1        760    not submitted, ignored
 *   10    99      -       -        50     a thread
 *   11    11      10      10       800    11 -> 99
 *   12    20      -       -        100    a thread in period 2
 *   13    20      12      12       200    self reply in period 2
 */
const posts = [
  root(1, 10, 1, 100),
  reply(2, 11, 1, 1, 200),
  reply(3, 12, 1, 2, 300),
  reply(4, 10, 1, 3, 400),
  reply(5, 11, 1, 1, 500),
  replyWithoutTarget(6, 12, 1, 600),
  reply(7, 10, 1, 1, 700),
  reply(8, 11, 1, 999, 750),
  unsubmitted(reply(9, 12, 1, 1, 760)),
  root(10, 99, 1, 50),
  reply(11, 11, 10, 10, 800),
  root(12, 20, 2, 100),
  reply(13, 20, 12, 12, 200)
];
const roster = [
  { workgroupId: 10, periodId: 1 },
  { workgroupId: 11, periodId: 1 },
  { workgroupId: 12, periodId: 1 },
  { workgroupId: 13, periodId: 1 },
  { workgroupId: 20, periodId: 2 }
];

function buildTeams(input: DiscussionScopeInput): DiscussionNetwork {
  return buildTeamNetwork(buildDiscussionScope(input), input);
}

function build(
  periodId: number,
  annotations: any[] = [],
  excludeHidden = false
): DiscussionNetwork {
  return buildTeams({ posts, annotations, roster, periodId, excludeHidden });
}

describe('buildTeamNetwork', () => {
  describe('for one period', () => {
    const network = build(1);

    it('aggregates replies into one weighted edge per ordered pair of workgroups', () => {
      expect(
        network.edges.map(({ source, target, weight }) => ({ source, target, weight }))
      ).toEqual([
        { source: 10, target: 12, weight: 1 },
        { source: 11, target: 10, weight: 2 },
        { source: 11, target: 99, weight: 1 },
        { source: 12, target: 10, weight: 1 },
        { source: 12, target: 11, weight: 1 }
      ]);
    });

    it('keeps each reply on its edge, oldest first', () => {
      const edge = network.edges.find((e) => e.source === 11 && e.target === 10);
      expect(edge.events).toEqual([
        { replyId: 2, targetPostId: 1, source: 11, target: 10, time: 200, weight: 1 },
        { replyId: 5, targetPostId: 1, source: 11, target: 10, time: 500, weight: 1 }
      ]);
    });

    it("reads a reply that recorded no target as a reply to its thread's top-level post", () => {
      const edge = network.edges.find((e) => e.source === 12 && e.target === 10);
      expect(edge.events).toEqual([
        { replyId: 6, targetPostId: 1, source: 12, target: 10, time: 600, weight: 1 }
      ]);
    });

    it('accounts for every submitted reply', () => {
      expect(network.coverage).toEqual({
        replies: 8,
        withDirectTarget: 7,
        counted: 6,
        selfReplies: 1,
        unresolved: 1,
        hidden: 0
      });
    });

    it('includes the period roster, isolates and departed authors, with degrees', () => {
      expect(network.nodes).toEqual([
        node(10, {
          posts: 3,
          replies: 2,
          inDegree: 2,
          outDegree: 1,
          weightedInDegree: 3,
          weightedOutDegree: 1
        }),
        node(11, {
          posts: 4,
          replies: 4,
          inDegree: 1,
          outDegree: 2,
          weightedInDegree: 1,
          weightedOutDegree: 3
        }),
        node(12, {
          posts: 2,
          replies: 2,
          inDegree: 1,
          outDegree: 2,
          weightedInDegree: 1,
          weightedOutDegree: 2
        }),
        node(13, {}),
        node(99, { departed: true, periodToday: null, posts: 1, inDegree: 1, weightedInDegree: 1 })
      ]);
    });

    it('leaves out other periods', () => {
      expect(network.nodes.some((n) => n.id === 20)).toBeFalse();
    });
  });

  it('combines every period when asked for all of them', () => {
    const network = build(ALL_PERIODS);
    expect(network.nodes.map((n) => n.id)).toEqual([10, 11, 12, 13, 20, 99]);
    expect(network.edges.length).toEqual(5);
    expect(network.coverage.replies).toEqual(9);
    expect(network.coverage.selfReplies).toEqual(2);
  });

  describe('with hidden posts', () => {
    it('ignores hiding unless asked to exclude hidden posts', () => {
      expect(build(1, [flag(3, 'Delete', 900)], false).coverage.hidden).toEqual(0);
    });

    it('drops a hidden reply and every reply that answers it', () => {
      const network = build(1, [flag(3, 'Delete', 900)], true);
      expect(network.coverage.hidden).toEqual(2);
      expect(network.coverage.counted).toEqual(4);
      const author = network.nodes.find((n) => n.id === 12);
      expect([author.posts, author.replies]).toEqual([1, 1]);
      expect(network.edges.map(({ source, target }) => [source, target])).toEqual([
        [11, 10],
        [11, 99],
        [12, 10]
      ]);
    });

    it('drops every reply in a thread whose top-level post is hidden, whatever it answers', () => {
      const network = build(1, [flag(1, 'Delete', 900)], true);
      expect(network.coverage).toEqual({
        replies: 8,
        withDirectTarget: 7,
        counted: 1,
        selfReplies: 0,
        unresolved: 0,
        hidden: 7
      });
      expect(network.nodes.find((n) => n.id === 10).posts).toEqual(0);
    });

    it('gives no node to a departed author whose only post is hidden', () => {
      const network = build(1, [flag(10, 'Delete', 900)], true);
      expect(network.nodes.some((n) => n.id === 99)).toBeFalse();
      expect(network.coverage.hidden).toEqual(1);
    });

    it('keeps a post the teacher hid and then restored', () => {
      const annotations = [flag(3, 'Delete', 900), flag(3, 'Undo Delete', 950)];
      expect(build(1, annotations, true).coverage.hidden).toEqual(0);
    });
  });
});

describe('buildTeamNetwork edge cases', () => {
  const base = [root(1, 10, 1, 100), root(2, 11, 1, 110)];
  const rosterOf = (...members: [number, number][]) =>
    members.map(([workgroupId, periodId]) => ({ workgroupId, periodId }));

  it('does not count a reply to a post in another thread or another period', () => {
    const otherPeriod = { ...root(3, 20, 2, 120) };
    const network = buildTeams({
      posts: [...base, otherPeriod, reply(4, 11, 1, 2, 200), reply(5, 11, 1, 3, 210)],
      annotations: [],
      roster: rosterOf([10, 1], [11, 1], [20, 2]),
      periodId: 1,
      excludeHidden: false
    });
    expect(network.edges).toEqual([]);
    expect(network.coverage.unresolved).toEqual(2);
  });

  it('does not count a reply without a target whose top-level post is not loaded', () => {
    const network = buildTeams({
      posts: [...base, replyWithoutTarget(3, 11, 5, 200)],
      annotations: [],
      roster: rosterOf([10, 1], [11, 1]),
      periodId: 1,
      excludeHidden: false
    });
    expect(network.edges).toEqual([]);
    expect([network.coverage.withDirectTarget, network.coverage.unresolved]).toEqual([0, 1]);
  });

  it('counts a post that arrived twice once', () => {
    const answer = reply(3, 11, 1, 1, 200);
    const network = buildTeams({
      posts: [...base, answer, { ...answer }],
      annotations: [],
      roster: rosterOf([10, 1], [11, 1]),
      periodId: 1,
      excludeHidden: false
    });
    expect(network.edges.map((e) => e.weight)).toEqual([1]);
    expect(network.coverage.replies).toEqual(1);
  });

  it('draws a reply to a post imported from a connected component', () => {
    const imported = { ...root(7, 10, 1, 50), componentId: 'imported' };
    const network = buildTeams({
      posts: [imported, { ...reply(8, 11, 7, 7, 200), componentId: 'discussion' }],
      annotations: [],
      roster: rosterOf([10, 1], [11, 1]),
      periodId: 1,
      excludeHidden: false
    });
    expect(network.edges.map(({ source, target }) => [source, target])).toEqual([[11, 10]]);
  });

  it('keeps a workgroup moved to another period in its old period, not as departed', () => {
    // Workgroup 11 wrote in period 1 and was then moved to period 2.
    const network = buildTeams({
      posts: [...base, reply(3, 11, 1, 1, 200)],
      annotations: [],
      roster: rosterOf([10, 1], [11, 2]),
      periodId: 1,
      excludeHidden: false
    });
    const moved = network.nodes.find((n) => n.id === 11);
    expect([moved.departed, moved.periodId, moved.outDegree]).toEqual([false, 1, 1]);
  });
});

describe('getHiddenPostIds', () => {
  it('follows the latest flag on each post, whatever order the annotations arrive in', () => {
    const hidden = getHiddenPostIds([
      flag(1, 'Undo Delete', 300),
      flag(1, 'Delete', 200),
      flag(2, 'Delete', 100),
      { type: 'comment', studentWorkId: 4, serverSaveTime: 100, data: { action: 'Delete' } }
    ]);
    expect([...hidden]).toEqual([2]);
  });
});

describe('egoNetwork', () => {
  it('keeps the workgroup, its neighbours in both directions, and the edges among them', () => {
    const whole = build(1);
    const ego = egoNetwork(whole, 12);
    expect(ego.nodes.map((n) => n.id)).toEqual([10, 11, 12]);
    expect(ego.edges.map(({ source, target }) => [source, target])).toEqual([
      [10, 12],
      [11, 10],
      [12, 10],
      [12, 11]
    ]);
    expect(ego.nodes.find((n) => n.id === 11)).toEqual(whole.nodes.find((n) => n.id === 11));
  });

  it('is the workgroup alone when it has no edges', () => {
    const ego = egoNetwork(build(1), 13);
    expect(ego.nodes.map((n) => n.id)).toEqual([13]);
    expect(ego.edges).toEqual([]);
  });
});

function root(id: number, workgroupId: number, periodId: number, time: number): any {
  return { id, workgroupId, periodId, serverSaveTime: time, studentData: { isSubmit: true } };
}

function replyWithoutTarget(id: number, workgroupId: number, threadId: number, time: number): any {
  const post = root(id, workgroupId, 1, time);
  post.studentData.componentStateIdReplyingTo = threadId;
  return post;
}

function reply(
  id: number,
  workgroupId: number,
  threadId: number,
  targetId: number,
  time: number
): any {
  const post = replyWithoutTarget(id, workgroupId, threadId, time);
  post.periodId = workgroupId === 20 ? 2 : 1;
  post.studentData[DIRECT_REPLY_FIELD] = targetId;
  return post;
}

function unsubmitted(post: any): any {
  post.studentData.isSubmit = false;
  return post;
}

function flag(studentWorkId: number, action: string, time: number): any {
  return { type: 'inappropriateFlag', studentWorkId, serverSaveTime: time, data: { action } };
}

function node(id: number, figures: any): any {
  return {
    id,
    periodId: 1,
    periodToday: 1,
    periodConflict: false,
    departed: false,
    posts: 0,
    replies: 0,
    inDegree: 0,
    outDegree: 0,
    weightedInDegree: 0,
    weightedOutDegree: 0,
    ...figures
  };
}
