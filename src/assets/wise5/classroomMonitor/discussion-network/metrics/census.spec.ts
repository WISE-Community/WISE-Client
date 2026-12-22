import { TRIAD_TYPES, TriadType, classifyTriad, triadCensus } from './census';
import { IndexedGraph, MetricGraph, indexGraph } from './graphStructure';

/** Every triple within one period, each classified on its own. */
function bruteForceTriadCensus(
  graph: IndexedGraph,
  periodOf?: number[]
): Record<TriadType, number> {
  const census = Object.fromEntries(TRIAD_TYPES.map((type) => [type, 0])) as Record<
    TriadType,
    number
  >;
  const period = (i: number) => periodOf?.[i] ?? 0;
  for (let a = 0; a < graph.n; a++) {
    for (let b = a + 1; b < graph.n; b++) {
      for (let c = b + 1; c < graph.n; c++) {
        if (period(a) === period(b) && period(b) === period(c)) {
          census[classifyTriad(graph, [a, b, c])]++;
        }
      }
    }
  }
  return census;
}

/** Deterministic, so that a failure can be run again. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Case {
  seed: number;
  n: number;
  density: number;
  periods: number;
}

/**
 * Arcs drawn at random between any two nodes, across periods too, with self loops and arcs listed
 * twice, which indexGraph accepts although neither reply network produces them.
 */
function randomGraph({ seed, n, density, periods }: Case): {
  graph: IndexedGraph;
  periodOf: number[];
} {
  const next = random(seed);
  const ids = Array.from({ length: n }, (_, i) => 100 + 3 * i);
  const edges: MetricGraph['edges'] = [];
  for (const source of ids) {
    for (const target of ids) {
      if (next() < (source === target ? 0.2 : density)) {
        edges.push({ source, target, weight: 1 + Math.floor(next() * 3) });
        if (next() < 0.1) {
          edges.push({ source, target, weight: 1 });
        }
      }
    }
  }
  // Null stands for a node with no period, which is counted with period 0.
  const periodOf = ids.map(() => {
    const period = Math.floor(next() * (periods + 1));
    return period === periods ? null : period;
  });
  return { graph: indexGraph({ ids, edges }), periodOf };
}

describe('triadCensus', () => {
  const cases: Case[] = [
    { seed: 1, n: 0, density: 0.5, periods: 1 },
    { seed: 2, n: 1, density: 0.5, periods: 1 },
    { seed: 3, n: 2, density: 0.9, periods: 1 },
    { seed: 4, n: 3, density: 0.6, periods: 1 },
    { seed: 5, n: 8, density: 0.4, periods: 1 },
    { seed: 6, n: 15, density: 0.15, periods: 2 },
    { seed: 7, n: 20, density: 0.5, periods: 3 },
    { seed: 8, n: 25, density: 0.9, periods: 2 },
    { seed: 9, n: 30, density: 0.05, periods: 4 },
    { seed: 10, n: 40, density: 0.25, periods: 3 },
    { seed: 11, n: 40, density: 1, periods: 1 }
  ];
  for (const testCase of cases) {
    it(`matches every triple classified on its own: ${JSON.stringify(testCase)}`, () => {
      const { graph, periodOf } = randomGraph(testCase);
      expect(triadCensus(graph, periodOf)).toEqual(bruteForceTriadCensus(graph, periodOf));
      expect(triadCensus(graph)).toEqual(bruteForceTriadCensus(graph));
    });
  }

  it('counts a large sparse period from its ties rather than from every triple', () => {
    const n = 2000;
    const ids = Array.from({ length: n }, (_, i) => i);
    const graph = indexGraph({
      ids,
      edges: ids.map((i) => ({ source: i, target: (i + 1) % n, weight: 1 }))
    });
    const started = performance.now();
    const census = triadCensus(graph, new Array(n).fill(1));
    const elapsed = performance.now() - started;
    const triples = (n * (n - 1) * (n - 2)) / 6;
    // Each arc with any node beside its ends' two other neighbours; each run of two arcs.
    const oneArc = n * (n - 4);
    expect(census).toEqual({
      ...(Object.fromEntries(TRIAD_TYPES.map((type) => [type, 0])) as Record<TriadType, number>),
      '003': triples - oneArc - n,
      '012': oneArc,
      '021C': n
    });
    // Every triple would be about 1.3 billion, seconds even at the dense rate.
    expect(elapsed).withContext(`${elapsed} ms`).toBeLessThan(1000);
  });
});
