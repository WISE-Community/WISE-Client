import { AUTHOR_FIELD } from '../../../components/discussion/domain/authorship';
import { analyseNetwork } from '../graph/networkGraph';
import { dyadCensus, triadCensus } from '../metrics/census';
import { indexGraph } from '../metrics/graphStructure';
import { buildNetworkUnits, UnitsOptions } from './networkUnits';
import { isSameNetwork } from './unitEquivalence';
import { cumulativeGrowth } from './timing';

/**
 * Periods when teams or students move during a discussion, and the two sensitivity options. In the
 * first fixture a student moves after posting, which must not give a student density of 3.
 */

function post(id: number, author: number, periodId: number, target?: number, workgroupId?: number) {
  return {
    id,
    workgroupId: workgroupId ?? author * 10,
    periodId,
    nodeId: 'node1',
    componentId: 'discussion1',
    serverSaveTime: 1700000000000 + id * 1000,
    studentData: {
      isSubmit: true,
      [AUTHOR_FIELD]: [author],
      ...(target == null
        ? {}
        : { componentStateIdReplyingTo: target, directReplyToComponentStateId: target })
    }
  };
}

/** A, B and C each start a thread in period 1 and answer the other two. */
function triangle(periodOfPost = (_author: number) => 1) {
  const posts: any[] = [1, 2, 3].map((a) => post(a, a, periodOfPost(a)));
  let id = 4;
  for (const s of [1, 2, 3]) {
    for (const t of [1, 2, 3]) {
      if (s !== t) {
        posts.push(post(id++, s, periodOfPost(s), t));
      }
    }
  }
  return posts;
}

function snapshot(posts: any[], periodToday: (author: number) => number) {
  return {
    posts,
    annotations: [],
    roster: [1, 2, 3].map((i) => ({ workgroupId: i * 10, periodId: periodToday(i), userIds: [i] })),
    students: [1, 2, 3].map((i) => ({ userId: i, workgroupId: i * 10, periodId: periodToday(i) }))
  };
}

const whole: UnitsOptions = {
  periodId: 1,
  excludeHidden: false,
  window: { start: null, end: null }
};

describe('periods of teams and students that moved', () => {
  const movedA = (i: number) => (i === 1 ? 2 : 1);

  it('analyses a student who moved after posting in the period of their posts', () => {
    const units = buildNetworkUnits(snapshot(triangle(), movedA) as any, whole);
    for (const network of [units.teams, units.students]) {
      const a = network.nodes.find((n) => n.id === (network.unit === 'team' ? 10 : 1));
      expect([a.periodId, a.periodToday, a.periodConflict]).toEqual([1, 2, false]);
      const figures = analyseNetwork(network).whole;
      expect(figures.density).toEqual(1);
      expect(figures.multiPeriod).toBeFalse();
      expect(figures.inCentralization).toEqual(0);
    }
    expect(units.same).toBeTrue();
  });

  it('gives the moved team and its student the same period in the all-periods view', () => {
    const units = buildNetworkUnits(snapshot(triangle(), movedA) as any, {
      ...whole,
      periodId: -1
    });
    expect(analyseNetwork(units.teams).whole.density).toEqual(1);
    expect(analyseNetwork(units.students).whole.density).toEqual(1);
    expect(units.same).toBeTrue();
  });

  it('withholds the figures that rest on one period per node when a node posted in two', () => {
    // A posts in period 1, moves, and posts again in period 2, where it answers no one.
    const posts = [...triangle(), post(20, 1, 2)];
    const units = buildNetworkUnits(snapshot(posts, movedA) as any, { ...whole, periodId: -1 });
    for (const network of [units.teams, units.students]) {
      const a = network.nodes.find((n) => n.id === (network.unit === 'team' ? 10 : 1));
      expect([a.periodConflict, a.periodId]).toEqual([true, 2]);
      const figures = analyseNetwork(network).whole;
      expect(figures.periodConflicts).toEqual(1);
      expect(figures.density).toBeNull();
      expect(figures.globalEfficiency).toBeNull();
      expect(figures.inCentralization).toBeNull();
      expect(figures.outCentralization).toBeNull();
      // Figures that do not compare pairs within a period are still given.
      expect(figures.edges).toEqual(6);
      expect(figures.dyadReciprocity).toEqual(1);
      const growth = cumulativeGrowth(units.scope, network);
      expect(growth.points.every((p) => p.density == null && p.activeDensity == null)).toBeTrue();
    }
  });

  it('withholds centralization for a conflict even when every node ends in one period', () => {
    // A starts a thread in period 1 before anything else, then moves; the rest is in period 2.
    const early = { ...post(20, 1, 1), serverSaveTime: 1 };
    const posts = [early, ...triangle(() => 2)];
    const units = buildNetworkUnits(snapshot(posts, () => 2) as any, { ...whole, periodId: -1 });
    const figures = analyseNetwork(units.teams).whole;
    expect(figures.multiPeriod).toBeFalse();
    expect(figures.periodConflicts).toEqual(1);
    expect(figures.inCentralization).toBeNull();
    expect(figures.outCentralization).toBeNull();
  });

  it("keeps a single-period view free of conflicts, since it holds that period's posts only", () => {
    const posts = [...triangle(), post(20, 1, 2)];
    const units = buildNetworkUnits(snapshot(posts, movedA) as any, whole);
    expect(units.students.nodes.some((n) => n.periodConflict)).toBeFalse();
    expect(analyseNetwork(units.students).whole.density).toEqual(1);
  });

  it('places a student with no posts in the period they are in today', () => {
    const units = buildNetworkUnits(snapshot([post(1, 1, 1)], () => 1) as any, whole);
    expect(units.students.nodes.map((n) => [n.id, n.periodId, n.periodToday])).toEqual([
      [1, 1, 1],
      [2, 1, 1],
      [3, 1, 1]
    ]);
  });
});

describe('unit equivalence and periods', () => {
  it('does not call the units the same when a team and its student are in different periods', () => {
    const units = buildNetworkUnits(snapshot(triangle(), () => 1) as any, whole);
    expect(units.same).toBeTrue();
    const moved = {
      ...units.students,
      nodes: units.students.nodes.map((n) => (n.id === 1 ? { ...n, periodId: 2 } : n))
    };
    expect(isSameNetwork(units.teams, moved, units.whole, units.rosterInPeriod)).toBeFalse();
    const conflicted = {
      ...units.students,
      nodes: units.students.nodes.map((n) => (n.id === 1 ? { ...n, periodConflict: true } : n))
    };
    expect(isSameNetwork(units.teams, conflicted, units.whole, units.rosterInPeriod)).toBeFalse();
    const departed = {
      ...units.students,
      nodes: units.students.nodes.map((n) => (n.id === 1 ? { ...n, departed: true } : n))
    };
    expect(isSameNetwork(units.teams, departed, units.whole, units.rosterInPeriod)).toBeFalse();
  });
});

describe('only authors the students chose', () => {
  // Post 2 has no author field; its workgroup has one member today, so the author is inferred.
  const posts = [
    post(1, 1, 1),
    {
      ...post(2, 2, 1, 1),
      studentData: {
        isSubmit: true,
        componentStateIdReplyingTo: 1,
        directReplyToComponentStateId: 1
      }
    }
  ];

  it('credits an inferred post to no student, and still counts where its authors came from', () => {
    const inferred = buildNetworkUnits(snapshot(posts, () => 1) as any, whole);
    expect(inferred.students.edges.map((e) => [e.source, e.target])).toEqual([[2, 1]]);
    const recorded = buildNetworkUnits(snapshot(posts, () => 1) as any, {
      ...whole,
      recordedAuthorsOnly: true
    });
    expect(recorded.students.edges).toEqual([]);
    expect(recorded.students.authorship.postSources.inferred).toEqual(1);
    expect(recorded.students.authorship.studentsWithInferredPosts).toEqual(0);
    expect(recorded.students.authorship.replierUnknown).toEqual(1);
    // Every student stays a node, so leaving the inference out does not change the denominator.
    expect(recorded.students.nodes.length).toEqual(3);
    expect(recorded.teams.edges.length).toEqual(1);
    expect(recorded.same).toBeFalse();
  });
});

describe('only authors the students chose, for a student who moved', () => {
  // Student 3 wrote post 3 in period 1 with no author field, then moved to period 2.
  const posts = [
    post(1, 1, 1),
    post(2, 2, 1, 1),
    { ...post(3, 3, 1), studentData: { isSubmit: true } },
    post(4, 4, 2)
  ];
  const today = (i: number) => (i >= 3 ? 2 : 1);
  const snap = {
    posts,
    annotations: [],
    roster: [1, 2, 3, 4].map((i) => ({ workgroupId: i * 10, periodId: today(i), userIds: [i] })),
    students: [1, 2, 3, 4].map((i) => ({ userId: i, workgroupId: i * 10, periodId: today(i) }))
  };

  for (const periodId of [1, -1]) {
    it(`keeps the population and the periods of the inference in ${periodId === 1 ? 'one period' : 'all periods'}`, () => {
      const inferred = buildNetworkUnits(snap as any, { ...whole, periodId });
      const recorded = buildNetworkUnits(snap as any, {
        ...whole,
        periodId,
        recordedAuthorsOnly: true
      });
      const periods = (units: any) => units.students.nodes.map((n: any) => [n.id, n.periodId]);
      expect(periods(recorded)).toEqual(periods(inferred));
      expect(analyseNetwork(recorded.students).whole.density).toEqual(
        analyseNetwork(inferred.students).whole.density
      );
      const three = recorded.students.nodes.find((n: any) => n.id === 3);
      expect([three.periodId, three.posts]).toEqual([1, 0]);
    });
  }
});

describe('only the nodes active in a time range', () => {
  it('drops nodes with no post, reply or tie in the range, and keeps periods of the whole', () => {
    const posts = triangle();
    const range = { start: 1700000000000 + 4000, end: 1700000000000 + 5500 };
    // Only post 4 (A answering B) and post 5 (A answering C) are in the range.
    const kept = buildNetworkUnits(snapshot(posts, () => 1) as any, {
      ...whole,
      window: range
    });
    expect(kept.students.nodes.length).toEqual(3);
    const active = buildNetworkUnits(snapshot(posts, () => 1) as any, {
      ...whole,
      window: range,
      activeOnly: true
    });
    expect(active.students.nodes.map((n) => n.id)).toEqual([1, 2, 3]);
    const narrower = buildNetworkUnits(snapshot(posts, () => 1) as any, {
      ...whole,
      window: { start: range.start, end: range.start + 500 },
      activeOnly: true
    });
    // A answered B: C neither posted nor was replied to.
    expect(narrower.students.nodes.map((n) => n.id)).toEqual([1, 2]);
    expect(analyseNetwork(narrower.students).whole.density).toEqual(0.5);
    const everyone = buildNetworkUnits(snapshot(posts, () => 1) as any, {
      ...whole,
      window: { start: range.start, end: range.start + 500 }
    });
    expect(analyseNetwork(everyone.students).whole.density).toEqual(1 / 6);
  });

  it('leaves an empty network when no one was active, and still analyses it', () => {
    const empty = buildNetworkUnits(snapshot(triangle(), () => 1) as any, {
      ...whole,
      window: { start: 1700000000000 + 100000, end: null },
      activeOnly: true
    });
    for (const network of [empty.teams, empty.students]) {
      expect(network.nodes).toEqual([]);
      const analysis = analyseNetwork(network);
      expect(analysis.whole.nodes).toEqual(0);
      expect(analysis.whole.density).toBeNull();
      expect(analysis.nodes.size).toEqual(0);
      expect(dyadCensus(analysis.graph, analysis.periodOf)).toEqual({
        mutual: 0,
        asymmetric: 0,
        null: 0
      });
      triadCensus(analysis.graph, analysis.periodOf);
      cumulativeGrowth(empty.scope, network);
    }
  });

  it('has no effect on the whole discussion', () => {
    const posts = [post(1, 1, 1)];
    const units = buildNetworkUnits(snapshot(posts, () => 1) as any, {
      ...whole,
      activeOnly: true
    });
    expect(units.students.nodes.length).toEqual(3);
  });
});

describe('censuses within periods', () => {
  // Nodes 0 and 1 in period 1 with 0 -> 1; nodes 2, 3 and 4 in period 2 with 2 <-> 3.
  const graph = indexGraph({
    ids: [1, 2, 3, 4, 5],
    edges: [
      { source: 1, target: 2, weight: 1 },
      { source: 3, target: 4, weight: 1 },
      { source: 4, target: 3, weight: 1 },
      // Across periods, which a reply cannot be; the census leaves it out rather than count it.
      { source: 2, target: 3, weight: 1 }
    ]
  });
  const periodOf = [1, 1, 2, 2, 2];

  it('counts only pairs in the same period', () => {
    expect(dyadCensus(graph, periodOf)).toEqual({ mutual: 1, asymmetric: 1, null: 2 });
    expect(dyadCensus(graph)).toEqual({ mutual: 1, asymmetric: 2, null: 7 });
  });

  it('counts only triples within one period', () => {
    const within = triadCensus(graph, periodOf);
    expect(Object.values(within).reduce((a, b) => a + b, 0)).toEqual(1);
    expect(within['102']).toEqual(1);
    expect(dyadCensus(graph, periodOf).asymmetric).toEqual(1);
    const pooled = triadCensus(graph);
    expect(Object.values(pooled).reduce((a, b) => a + b, 0)).toEqual(10);
  });
});
