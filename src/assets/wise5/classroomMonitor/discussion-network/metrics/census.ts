import { IndexedGraph, hasEdge, indexGraph } from './graphStructure';

export interface DyadCensus {
  mutual: number;
  asymmetric: number;
  null: number;
}

/**
 * Pairs within one period only, when periods are given: a pair across periods could never have
 * replied to each other, and counting it would inflate the null type with structural zeros.
 *
 * @param periodOf each node's period, by index; absent means one period
 */
export function dyadCensus(graph: IndexedGraph, periodOf?: number[]): DyadCensus {
  const same = samePeriod(periodOf);
  let mutual = 0;
  let asymmetric = 0;
  for (let s = 0; s < graph.n; s++) {
    for (const t of graph.out[s]) {
      if (!same(s, t)) {
        continue;
      }
      if (!hasEdge(graph, t, s)) {
        asymmetric++;
      } else if (s < t) {
        mutual++;
      }
    }
  }
  let pairs = 0;
  groupsByPeriod(graph.n, periodOf).forEach(
    (group) => (pairs += (group.length * (group.length - 1)) / 2)
  );
  return { mutual, asymmetric, null: pairs - mutual - asymmetric };
}

/** The 16 triad types in Holland and Leinhardt's MAN notation, in the conventional order. */
export const TRIAD_TYPES = [
  '003',
  '012',
  '102',
  '021D',
  '021U',
  '021C',
  '111D',
  '111U',
  '030T',
  '030C',
  '201',
  '120D',
  '120U',
  '120C',
  '210',
  '300'
] as const;
export type TriadType = (typeof TRIAD_TYPES)[number];

/**
 * Every set of three nodes, classified from its pairs. The classification is written from the
 * definitions rather than copied from a lookup table, so that comparing it with networkx's
 * table-driven census checks something; it is run once over the 64 possible sets of arcs, and each
 * triple is then looked up by its arcs.
 *
 * Only the triples with two or more tied pairs are visited, from each tie to the neighbours of its
 * ends (Batagelj and Mrvar, "A subquadratic triad census algorithm", 2002). A triple with one tied
 * pair is counted by subtracting, and one with none by subtracting from the number of triples, so
 * the cost grows with the ties and their neighbourhoods rather than as n^3.
 */
export function triadCensus(graph: IndexedGraph, periodOf?: number[]): Record<TriadType, number> {
  const n = graph.n;
  const groups = groupsByPeriod(n, periodOf);
  const groupOf = new Int32Array(n);
  groups.forEach((group, g) => group.forEach((node) => (groupOf[node] = g)));
  // Triples within one period only, for the same reason as the dyad census; a self loop is in no
  // triple, so it is no tie here.
  const neighbours: number[][] = Array.from({ length: n }, () => []);
  graph.weight.forEach((_, key) => {
    const s = Math.floor(key / n);
    const t = key % n;
    if (s !== t && groupOf[s] === groupOf[t] && (s < t || !hasEdge(graph, t, s))) {
      neighbours[s].push(t);
      neighbours[t].push(s);
    }
  });
  const arc = (s: number, t: number) => (hasEdge(graph, s, t) ? 1 : 0);
  const counts = new Array<number>(64).fill(0);
  // Marks the neighbours of v, and the nodes already seen for the current tie, without clearing.
  const nearV = new Int32Array(n).fill(-1);
  const seen = new Int32Array(n).fill(-1);
  let tie = 0;
  for (let v = 0; v < n; v++) {
    for (const w of neighbours[v]) {
      nearV[w] = v;
    }
    for (const u of neighbours[v]) {
      if (u < v) {
        continue;
      }
      const vu = arc(v, u) | (arc(u, v) << 1);
      let union = 0;
      for (const side of [neighbours[v], neighbours[u]]) {
        for (const w of side) {
          if (w === v || w === u || seen[w] === tie) {
            continue;
          }
          seen[w] = tie;
          union++;
          // Each triple with two or more ties once: from its lowest tie in this order.
          if (u < w || (v < w && nearV[w] !== v)) {
            counts[
              vu | (arc(v, w) << 2) | (arc(w, v) << 3) | (arc(u, w) << 4) | (arc(w, u) << 5)
            ]++;
          }
        }
      }
      tie++;
      counts[vu] += groups[groupOf[v]].length - union - 2;
    }
  }
  let triples = 0;
  for (const group of groups) {
    const size = group.length;
    triples += (size * (size - 1) * (size - 2)) / 6;
  }
  counts[0] = triples - counts.reduce((sum, count) => sum + count, 0);
  const census = Object.fromEntries(TRIAD_TYPES.map((type) => [type, 0])) as Record<
    TriadType,
    number
  >;
  counts.forEach((count, code) => (census[TYPE_OF_ARCS[code]] += count));
  return census;
}

export function classifyTriad(graph: IndexedGraph, nodes: [number, number, number]): TriadType {
  const arc = (s: number, t: number) => hasEdge(graph, nodes[s], nodes[t]);
  const pairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 2]
  ];
  let mutual = 0;
  let asymmetric = 0;
  for (const [s, t] of pairs) {
    if (arc(s, t) && arc(t, s)) {
      mutual++;
    } else if (arc(s, t) || arc(t, s)) {
      asymmetric++;
    }
  }
  const outOf = (v: number) => [0, 1, 2].filter((w) => w !== v && arc(v, w)).length;
  const inTo = (v: number) => [0, 1, 2].filter((w) => w !== v && arc(w, v)).length;
  const code = `${mutual}${asymmetric}${3 - mutual - asymmetric}`;
  switch (code) {
    case '021':
      // Two one-way arcs: both leave one node (D), both reach one node (U), or form a chain (C).
      if ([0, 1, 2].some((v) => outOf(v) === 2)) {
        return '021D';
      }
      return [0, 1, 2].some((v) => inTo(v) === 2) ? '021U' : '021C';
    case '111': {
      // A mutual pair and one arc to or from the third node: into the pair is D, out of it is U.
      const third = [0, 1, 2].find((v) =>
        [0, 1, 2].every((w) => w === v || !(arc(v, w) && arc(w, v)))
      );
      return outOf(third) === 1 ? '111D' : '111U';
    }
    case '030':
      return [0, 1, 2].some((v) => outOf(v) === 2) ? '030T' : '030C';
    case '120': {
      // A mutual pair and the third node sending to both (D), receiving from both (U), or between.
      const pair = pairs.find(([s, t]) => arc(s, t) && arc(t, s));
      const third = 3 - pair[0] - pair[1];
      if (outOf(third) === 2) {
        return '120D';
      }
      return inTo(third) === 2 ? '120U' : '120C';
    }
    default:
      return code as TriadType;
  }
}

export interface EIResult {
  /** (E - I) / (E + I) over the ties between nodes whose group is known. */
  index: number | null;
  /** The same with each edge counting its weight: reply counts, or shares of replies. */
  weightedIndex: number | null;
  internal: number;
  external: number;
  /** Edges left out because a node at either end has no known group. */
  excluded: number;
}

/**
 * E-I index for a grouping of the nodes. A node whose group is unknown, or that is in no group, is
 * never treated as sharing a group with another such node; edges touching one are counted apart.
 * On a graph made by symmetrize, each pair is one tie with the pair's total weight.
 */
export function eiIndex(
  graph: IndexedGraph,
  groupOf: (number | null)[],
  undirected = false
): EIResult {
  let internal = 0;
  let external = 0;
  let internalWeight = 0;
  let externalWeight = 0;
  let excluded = 0;
  graph.weight.forEach((w, key) => {
    const s = Math.floor(key / graph.n);
    const t = key % graph.n;
    if (undirected && s > t) {
      return;
    }
    if (groupOf[s] == null || groupOf[t] == null) {
      excluded++;
    } else if (groupOf[s] === groupOf[t]) {
      internal++;
      internalWeight += w;
    } else {
      external++;
      externalWeight += w;
    }
  });
  const index = internal + external === 0 ? null : (external - internal) / (external + internal);
  const weightedIndex =
    internalWeight + externalWeight === 0
      ? null
      : (externalWeight - internalWeight) / (externalWeight + internalWeight);
  return { index, weightedIndex, internal, external, excluded };
}

/** Node indices grouped by period, ascending within each; one group when there are no periods. */
function groupsByPeriod(n: number, periodOf?: number[]): number[][] {
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const period = periodOf?.[i] ?? 0;
    let group = groups.get(period);
    if (group == null) {
      group = [];
      groups.set(period, group);
    }
    group.push(i);
  }
  return [...groups.values()];
}

function samePeriod(periodOf?: number[]): (s: number, t: number) => boolean {
  return periodOf == null ? () => true : (s, t) => periodOf[s] === periodOf[t];
}

/** The arcs of a triple as six bits: 0->1, 1->0, 0->2, 2->0, 1->2, 2->1. */
const TYPE_OF_ARCS: TriadType[] = Array.from({ length: 64 }, (_, code) => {
  const pairs: [number, number][] = [
    [0, 1],
    [1, 0],
    [0, 2],
    [2, 0],
    [1, 2],
    [2, 1]
  ];
  const edges = pairs
    .filter((_, bit) => code & (1 << bit))
    .map(([source, target]) => ({ source, target, weight: 1 }));
  return classifyTriad(indexGraph({ ids: [0, 1, 2], edges }), [0, 1, 2]);
});
