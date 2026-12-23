import {
  IndexedGraph,
  allDistances,
  hasEdge,
  strongComponents,
  undirectedTriangles,
  weakComponents
} from './graphStructure';

/**
 * Figures that describe the whole network. Null means "not applicable": the definition has no value
 * for this graph (too few nodes, no pairs that interacted, nothing to compare), which is shown as
 * such rather than as 0. Distances are unweighted and structural figures use binary ties.
 */
export interface WholeNetworkMetrics {
  /**
   * Computed with direction ignored, on a graph made by symmetrize: edges then counts pairs,
   * reciprocity and the out-degree figures are not applicable, the in-degree figures are those of
   * degree, and the strong components are the connected components.
   */
  undirected: boolean;
  nodes: number;
  edges: number;
  /**
   * The nodes are in more than one period. Each reply is counted within the period it was posted
   * in, and a node is analysed in the period of its posts, so density and global efficiency then
   * count only pairs in the same period. Centralization, which compares every node with the single
   * most central one, is not applicable, and neither is modularity, which would mostly measure
   * that no reply crosses from one period to another.
   */
  multiPeriod: boolean;
  /**
   * Nodes that wrote posts in more than one period. They belong to no single period, so density,
   * global efficiency and centralization, which all rest on each node having one, are not given.
   */
  periodConflicts: number;
  /** Edges over the ordered pairs that could have one: n(n - 1) within each period, summed. */
  density: number | null;
  /** M / (M + A): of the pairs with any tie, the share that replied both ways. */
  dyadReciprocity: number | null;
  /** 2M / (2M + A): of the edges, the share that are returned; networkx's reciprocity. */
  edgeReciprocity: number | null;
  inCentralization: number | null;
  outCentralization: number | null;
  weakComponents: number;
  largestWeakComponent: number;
  strongComponents: number;
  largestStrongComponent: number;
  /** Nodes with no edge in or out under the current filters. */
  isolates: number;
  transitivity: number | null;
  inDegreeGini: number | null;
  outDegreeGini: number | null;
  modularity: number | null;
  globalEfficiency: number | null;
  /**
   * Longest shortest path inside the largest strongly connected component, or the largest of
   * several of the same size. Null when that component is a single node.
   */
  diameter: number | null;
}

/**
 * @param periodOf each node's period, by index; absent means one period
 * @param periodConflicts how many nodes wrote posts in more than one period
 * @param undirected the graph was made by symmetrize
 */
export function computeWholeNetworkMetrics(
  graph: IndexedGraph,
  community: number[],
  periodOf: number[] = graph.ids.map(() => 0),
  periodConflicts = 0,
  undirected = false
): WholeNetworkMetrics {
  const n = graph.n;
  const m = graph.weight.size;
  const periodSizes = new Map<number, number>();
  periodOf.forEach((period) => periodSizes.set(period, (periodSizes.get(period) ?? 0) + 1));
  const multiPeriod = periodSizes.size > 1;
  let possiblePairs = 0;
  periodSizes.forEach((size) => (possiblePairs += size * (size - 1)));
  const inDegree = graph.in.map((list) => list.length);
  const outDegree = graph.out.map((list) => list.length);
  const { mutual, asymmetric } = countDyads(graph);
  const weak = weakComponents(graph);
  const strong = strongComponents(graph);
  const distances = allDistances(graph);
  const periodsKnown = periodConflicts === 0;
  const oneKnownPeriod = !multiPeriod && periodsKnown;
  return {
    undirected,
    nodes: n,
    edges: undirected ? m / 2 : m,
    multiPeriod,
    periodConflicts,
    // Both arcs of a pair over the ordered pairs is the undirected E / (n(n - 1) / 2).
    density: possiblePairs === 0 || !periodsKnown ? null : m / possiblePairs,
    dyadReciprocity:
      undirected || mutual + asymmetric === 0 ? null : mutual / (mutual + asymmetric),
    edgeReciprocity:
      undirected || mutual + asymmetric === 0 ? null : (2 * mutual) / (2 * mutual + asymmetric),
    inCentralization: !oneKnownPeriod
      ? null
      : undirected
        ? undirectedCentralization(inDegree)
        : centralization(inDegree),
    outCentralization: !oneKnownPeriod || undirected ? null : centralization(outDegree),
    weakComponents: weak.length,
    largestWeakComponent: largest(weak),
    strongComponents: strong.length,
    largestStrongComponent: largest(strong),
    isolates: graph.ids.filter((_, i) => inDegree[i] + outDegree[i] === 0).length,
    transitivity: transitivity(graph),
    inDegreeGini: gini(inDegree),
    outDegreeGini: undirected ? null : gini(outDegree),
    modularity: multiPeriod ? null : directedModularity(graph, community),
    globalEfficiency: periodsKnown ? globalEfficiency(distances, periodOf, possiblePairs) : null,
    diameter: diameter(strong, distances)
  };
}

export function countDyads(graph: IndexedGraph): { mutual: number; asymmetric: number } {
  let mutual = 0;
  let asymmetric = 0;
  for (let s = 0; s < graph.n; s++) {
    for (const t of graph.out[s]) {
      if (!hasEdge(graph, t, s)) {
        asymmetric++;
      } else if (s < t) {
        mutual++;
      }
    }
  }
  return { mutual, asymmetric };
}

/** Freeman's centralization on binary degree, against the star's (n - 1)^2. */
export function centralization(degrees: number[]): number | null {
  const n = degrees.length;
  if (n < 2) {
    return null;
  }
  const max = Math.max(...degrees);
  return degrees.reduce((sum, d) => sum + (max - d), 0) / ((n - 1) * (n - 1));
}

/** Freeman's degree centralization of an undirected graph, against the star's (n - 1)(n - 2). */
export function undirectedCentralization(degrees: number[]): number | null {
  const n = degrees.length;
  if (n < 3) {
    return null;
  }
  const max = Math.max(...degrees);
  return degrees.reduce((sum, d) => sum + (max - d), 0) / ((n - 1) * (n - 2));
}

export function gini(values: number[]): number | null {
  const n = values.length;
  const total = values.reduce((sum, v) => sum + v, 0);
  if (n < 2 || total === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  // Sum of x_j - x_i over the pairs i < j of the sorted values, in one pass; the ordered pairs of
  // the formula give twice that.
  let weighted = 0;
  sorted.forEach((value, i) => (weighted += (2 * i - n + 1) * value));
  return (2 * weighted) / (2 * n * total);
}

function transitivity(graph: IndexedGraph): number | null {
  const triangles = undirectedTriangles(graph).reduce((sum, t) => sum + t, 0);
  const triples = graph.undirected.reduce((sum, set) => sum + (set.size * (set.size - 1)) / 2, 0);
  // Each triangle is counted once at each of its three corners, which is the 3T of the formula.
  return triples === 0 ? null : triangles / triples;
}

/**
 * Q = sum over communities of L_c / W - (out_c * in_c) / W^2 with edge weights, the directed
 * modularity Louvain optimises here and networkx computes for a DiGraph.
 */
export function directedModularity(graph: IndexedGraph, community: number[]): number | null {
  let total = 0;
  graph.weight.forEach((w) => (total += w));
  if (total === 0) {
    return null;
  }
  const inside = new Map<number, number>();
  const out = new Map<number, number>();
  const inn = new Map<number, number>();
  graph.weight.forEach((w, key) => {
    const s = Math.floor(key / graph.n);
    const t = key % graph.n;
    out.set(community[s], (out.get(community[s]) ?? 0) + w);
    inn.set(community[t], (inn.get(community[t]) ?? 0) + w);
    if (community[s] === community[t]) {
      inside.set(community[s], (inside.get(community[s]) ?? 0) + w);
    }
  });
  let q = 0;
  for (const c of new Set(community)) {
    q += (inside.get(c) ?? 0) / total - ((out.get(c) ?? 0) * (inn.get(c) ?? 0)) / (total * total);
  }
  return q;
}

/** Average of 1 / distance over the ordered pairs in the same period; unreachable pairs give 0. */
function globalEfficiency(
  distances: number[][],
  periodOf: number[],
  possiblePairs: number
): number | null {
  if (possiblePairs === 0) {
    return null;
  }
  let sum = 0;
  distances.forEach((row, i) =>
    row.forEach((d, j) => {
      if (i !== j && d !== Infinity && periodOf[i] === periodOf[j]) {
        sum += 1 / d;
      }
    })
  );
  return sum / possiblePairs;
}

function diameter(strong: number[][], distances: number[][]): number | null {
  const size = largest(strong);
  if (size < 2) {
    return null;
  }
  let longest = 0;
  for (const component of strong.filter((c) => c.length === size)) {
    for (const s of component) {
      for (const t of component) {
        longest = Math.max(longest, distances[s][t]);
      }
    }
  }
  return longest;
}

function largest(components: number[][]): number {
  return components.reduce((max, c) => Math.max(max, c.length), 0);
}
