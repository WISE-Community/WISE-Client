import { DiscussionNetwork } from '../analysis/discussionNetwork';
import {
  analyseNetwork,
  keepApart,
  layOut,
  MIN_SEPARATION,
  reciprocalTest,
  seededRandom,
  toGraph
} from './networkGraph';

function network(workgroupIds: number[], pairs: [number, number, number?][]): DiscussionNetwork {
  return {
    unit: 'team',
    nodes: workgroupIds.map((id) => ({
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
      weightedOutDegree: 0
    })),
    edges: pairs.map(([source, target, weight]) => ({
      source,
      target,
      weight: weight ?? 1,
      count: 1,
      events: []
    })),
    coverage: null
  };
}

function mutual(a: number, b: number): [number, number][] {
  return [
    [a, b],
    [b, a]
  ];
}

describe('analyseNetwork node figures', () => {
  it('counts the shortest paths a workgroup lies on, following reply direction', () => {
    // 1 -> 2 -> 3 and 2 -> 1: only the path from 1 to 3 passes through anyone, and it passes
    // through 2.
    const { nodes: metrics } = analyseNetwork(
      network(
        [1, 2, 3],
        [
          [1, 2],
          [2, 1],
          [2, 3]
        ]
      )
    );
    expect([1, 2, 3].map((id) => metrics.get(id).betweenness)).toEqual([0, 1, 0]);
  });

  it('follows reply direction rather than treating replies as two-way', () => {
    // 1 -> 2, 2 -> 3, 2 -> 4. Directed, 2 is on the paths from 1 to 3 and from 1 to 4. Two-way,
    // it would also be on the path between 3 and 4, for 3.
    const { nodes: metrics } = analyseNetwork(
      network(
        [1, 2, 3, 4],
        [
          [1, 2],
          [2, 3],
          [2, 4]
        ]
      )
    );
    expect(metrics.get(2).betweenness).toEqual(2);
  });

  it('does not let a heavier edge lengthen a path', () => {
    // Read as distances, the nine replies from 1 to 3 would route the path through 2.
    const { nodes: metrics } = analyseNetwork(
      network(
        [1, 2, 3],
        [
          [1, 2],
          [2, 3],
          [1, 3, 9]
        ]
      )
    );
    expect(metrics.get(2).betweenness).toEqual(0);
  });

  it('finds two tightly knit groups joined by one reply, and gives an isolate its own', () => {
    const { nodes: metrics } = analyseNetwork(
      network(
        [1, 2, 3, 4, 5, 6, 7],
        [
          ...mutual(1, 2),
          ...mutual(2, 3),
          ...mutual(1, 3),
          ...mutual(4, 5),
          ...mutual(5, 6),
          ...mutual(4, 6),
          [3, 4]
        ]
      )
    );
    expect([1, 2, 3, 4, 5, 6, 7].map((id) => metrics.get(id).community)).toEqual([
      0, 0, 0, 1, 1, 1, 2
    ]);
  });

  it('gives every workgroup its own community when nobody replied to anyone', () => {
    const { nodes: metrics } = analyseNetwork(network([5, 6], []));
    expect([metrics.get(5), metrics.get(6)]).toEqual([
      jasmine.objectContaining({ betweenness: 0, community: 0 }),
      jasmine.objectContaining({ betweenness: 0, community: 1 })
    ]);
  });

  it('marks figures that need ties as not applicable on a network with none', () => {
    const analysis = analyseNetwork(network([5, 6], []));
    expect(analysis.hits).toEqual('no-edges');
    expect(analysis.nodes.get(5)).toEqual(
      jasmine.objectContaining({ hub: null, authority: null, constraint: null, clustering: null })
    );
    expect(analysis.nodes.get(5).pageRank).toBeCloseTo(0.5, 12);
    expect(analysis.whole.density).toEqual(0);
    expect(analysis.whole.dyadReciprocity).toBeNull();
  });

  it('gives each node the figures of its own row, whatever order the nodes come in', () => {
    // 7 is replied to by both others, so it has the highest PageRank and authority.
    const analysis = analyseNetwork(
      network(
        [9, 7, 8],
        [
          [9, 7],
          [8, 7],
          [7, 8]
        ]
      )
    );
    const rank = (id: number) => analysis.nodes.get(id).pageRank;
    expect(rank(7)).toBeGreaterThan(rank(8));
    expect(rank(8)).toBeGreaterThan(rank(9));
    expect(analysis.nodes.get(9).harmonicIn).toEqual(0);
    expect(analysis.nodes.get(9).harmonicOut).toEqual(1.5);
    expect(analysis.whole.modularity).not.toBeNull();
  });
});

describe('layOut', () => {
  it('places the same network in the same place every time', () => {
    const data = network(
      [1, 2, 3],
      [
        [1, 2],
        [2, 3]
      ]
    );
    const first = toGraph(data);
    const second = toGraph(data);
    layOut(first);
    layOut(second);
    expect(first.getNodeAttribute('3', 'x')).toEqual(second.getNodeAttribute('3', 'x'));
    expect(Number.isFinite(first.getNodeAttribute('3', 'y'))).toBeTrue();
  });

  it('sets a workgroup with no tie under the others instead of far away', () => {
    const graph = toGraph(network([1, 2, 3, 4, 5], [...mutual(1, 2), ...mutual(2, 3), [3, 4]]));
    layOut(graph);
    const linked = ['1', '2', '3', '4'].map((id) => graph.getNodeAttributes(id));
    const ys = linked.map(({ y }) => y);
    const xs = linked.map(({ x }) => x);
    const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const isolate = graph.getNodeAttributes('5');
    expect(isolate.y).toBeLessThan(Math.min(...ys));
    expect(Math.min(...ys) - isolate.y).toBeLessThan(side);
    expect(isolate.x).toBeGreaterThanOrEqual(Math.min(...xs));
  });

  /** Share of the whole drawing's width and height taken by the given nodes. */
  function share(graph: any, ids: string[]): number {
    const extent = (nodes: string[]) => {
      const xs = nodes.map((id) => graph.getNodeAttribute(id, 'x'));
      const ys = nodes.map((id) => graph.getNodeAttribute(id, 'y'));
      return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    };
    const [w, h] = extent(ids);
    const [W, H] = extent(graph.nodes());
    // A frame about two and a half times as wide as it is tall, as the teacher's view is.
    const scale = Math.min(2.5 / W, 1 / H);
    return Math.max((w * scale) / 2.5, h * scale);
  }

  it('keeps a class that has barely started replying large enough to read', () => {
    const ids = Array.from({ length: 30 }, (_, i) => i + 1);
    const graph = toGraph(network(ids, [...mutual(1, 2), ...mutual(2, 3), [3, 1]]));
    layOut(graph);
    expect(share(graph, ['1', '2', '3'])).toBeGreaterThan(0.3);
  });

  it('keeps a pair that replied only to each other near the rest of the class', () => {
    const pairs: [number, number][] = [];
    for (let a = 1; a <= 8; a++) {
      for (let b = 1; b <= 8; b++) {
        if (a !== b) {
          pairs.push([a, b]);
        }
      }
    }
    const graph = toGraph(network([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [...pairs, ...mutual(9, 10)]));
    layOut(graph);
    expect(share(graph, ['1', '2', '3', '4', '5', '6', '7', '8'])).toBeGreaterThan(0.5);
  });

  it('pushes apart nodes that lie on top of each other, not all along one line', () => {
    const graph = toGraph(network([1, 2, 3, 4], []));
    [
      [0, 0],
      [0, 0],
      [0, 0],
      [100, 100]
    ].forEach(([x, y], i) => graph.mergeNodeAttributes(String(i + 1), { x, y }));
    keepApart(graph, ['1', '2', '3', '4']);
    const points = graph.mapNodes((_, { x, y }) => ({ x, y }));
    // The minimum is a share of the larger side the nodes started with, here 100.
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const distance = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
        expect(distance).toBeGreaterThanOrEqual(100 * MIN_SEPARATION);
      }
    }
    const [a, b, c] = points;
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    expect(Math.abs(cross)).toBeGreaterThan(1e-6);
  });

  it('places a single isolated workgroup without dividing by zero', () => {
    const graph = toGraph(network([1], []));
    layOut(graph);
    expect(graph.getNodeAttributes('1')).toEqual(jasmine.objectContaining({ x: 100, y: 0 }));
  });
});

describe('seededRandom', () => {
  it('repeats its sequence for the same seed', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('reciprocalTest', () => {
  const edges = [
    { source: 1, target: 2 },
    { source: 2, target: 1 },
    { source: 1, target: 3 },
    { source: 3, target: 3 }
  ];
  const isReciprocal = reciprocalTest(edges);

  it('marks both edges of a pair that replied to each other', () => {
    expect(isReciprocal(edges[0])).toBeTrue();
    expect(isReciprocal(edges[1])).toBeTrue();
  });

  it('leaves a one-way edge straight', () => {
    expect(isReciprocal(edges[2])).toBeFalse();
  });

  it('answers for a graph of a whole grade without scanning the edges per edge', () => {
    const oneWay = [];
    for (let s = 0; s < 180; s++) {
      for (let t = s + 1; t < 180; t++) {
        oneWay.push({ source: s, target: t });
      }
    }
    const both = [
      ...oneWay,
      ...oneWay.map(({ source, target }) => ({ source: target, target: source }))
    ];
    const started = performance.now();
    const oneWayTest = reciprocalTest(oneWay);
    const bothTest = reciprocalTest(both);
    expect(oneWay.some(oneWayTest)).toBeFalse();
    expect(both.every(bothTest)).toBeTrue();
    // 16,110 one-way ties took about 200 ms with a scan per edge.
    expect(performance.now() - started).toBeLessThan(150);
  });
});
