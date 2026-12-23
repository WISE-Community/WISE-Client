import { IndexedGraph, allDistances, undirectedTriangles } from './graphStructure';

/**
 * Node figures beyond degree and betweenness, as arrays indexed like the graph. Null means "not
 * applicable" for that node.
 */
export interface NodeCentrality {
  pageRank: number[];
  hits: HitsResult;
  /** Sum of 1/d over the nodes that can reach this one. */
  harmonicIn: number[];
  /** Sum of 1/d over the nodes this one can reach. */
  harmonicOut: number[];
  constraint: (number | null)[];
  effectiveSize: (number | null)[];
  coreness: number[];
  clustering: (number | null)[];
}

export type HitsStatus = 'ok' | 'no-edges' | 'not-unique' | 'not-converged';

/**
 * Hubs and authorities are only reported when they are well defined: the largest eigenvalue of
 * A^T A must be simple, or two implementations started differently can disagree, and the iteration
 * must have settled within its limit.
 */
export interface HitsResult {
  status: HitsStatus;
  hubs: number[] | null;
  authorities: number[] | null;
}

export const PAGE_RANK_DAMPING = 0.85;
export const PAGE_RANK_TOLERANCE = 1e-12;
export const PAGE_RANK_MAX_ITERATIONS = 1000;
export const HITS_TOLERANCE = 1e-10;
/**
 * Power iteration closes the gap by the ratio of the two largest eigenvalues each round, so a ratio
 * close to 1 needs many rounds; this bounds the work to well under a second for a class.
 */
export const HITS_MAX_ITERATIONS = 20000;
/** Relative gap below which the two largest eigenvalues count as equal. */
export const HITS_GAP = 1e-9;

/**
 * @param withHits false skips hubs and authorities, whose eigenvalue check grows as n^3, for a
 * caller that will not report them
 */
export function computeNodeCentrality(graph: IndexedGraph, withHits = true): NodeCentrality {
  const distances = allDistances(graph);
  return {
    pageRank: pageRank(graph),
    hits: withHits ? hits(graph) : { status: 'no-edges', hubs: null, authorities: null },
    harmonicIn: graph.ids.map((_, v) => harmonic(distances.map((row) => row[v]))),
    harmonicOut: graph.ids.map((_, u) => harmonic(distances[u])),
    ...structuralHoles(graph),
    coreness: coreNumbers(graph),
    clustering: localClustering(graph)
  };
}

/**
 * Weighted PageRank with uniform teleport, and a dangling node's score spread uniformly over every
 * node, which is networkx's default.
 */
export function pageRank(graph: IndexedGraph, damping = PAGE_RANK_DAMPING): number[] {
  const n = graph.n;
  if (n === 0) {
    return [];
  }
  const outWeight = graph.ids.map((_, s) =>
    graph.out[s].reduce((sum, t) => sum + graph.weight.get(s * n + t), 0)
  );
  let rank = new Array<number>(n).fill(1 / n);
  for (let iteration = 0; iteration < PAGE_RANK_MAX_ITERATIONS; iteration++) {
    let dangling = 0;
    rank.forEach((r, s) => {
      if (outWeight[s] === 0) {
        dangling += r;
      }
    });
    const next = new Array<number>(n).fill((1 - damping) / n + (damping * dangling) / n);
    rank.forEach((r, s) => {
      for (const t of graph.out[s]) {
        next[t] += (damping * r * graph.weight.get(s * n + t)) / outWeight[s];
      }
    });
    const change = next.reduce((sum, value, i) => sum + Math.abs(value - rank[i]), 0);
    rank = next;
    if (change < n * PAGE_RANK_TOLERANCE) {
      break;
    }
  }
  return rank;
}

/** Weighted HITS by power iteration from a uniform vector, each vector normalised to sum 1. */
export function hits(graph: IndexedGraph, maxIterations = HITS_MAX_ITERATIONS): HitsResult {
  const n = graph.n;
  if (graph.weight.size === 0) {
    return { status: 'no-edges', hubs: null, authorities: null };
  }
  if (!hasSimpleLeadingEigenvalue(graph)) {
    return { status: 'not-unique', hubs: null, authorities: null };
  }
  let hubs = new Array<number>(n).fill(1 / n);
  let authorities = new Array<number>(n).fill(0);
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    const nextAuthorities = new Array<number>(n).fill(0);
    hubs.forEach((h, s) => {
      for (const t of graph.out[s]) {
        nextAuthorities[t] += h * graph.weight.get(s * n + t);
      }
    });
    normalise(nextAuthorities);
    const nextHubs = graph.ids.map((_, s) =>
      graph.out[s].reduce((sum, t) => sum + graph.weight.get(s * n + t) * nextAuthorities[t], 0)
    );
    normalise(nextHubs);
    const change =
      nextHubs.reduce((sum, h, i) => sum + Math.abs(h - hubs[i]), 0) +
      nextAuthorities.reduce((sum, a, i) => sum + Math.abs(a - authorities[i]), 0);
    hubs = nextHubs;
    authorities = nextAuthorities;
    if (change < HITS_TOLERANCE) {
      return { status: 'ok', hubs, authorities };
    }
  }
  return { status: 'not-converged', hubs: null, authorities: null };
}

function normalise(vector: number[]): void {
  const total = vector.reduce((sum, v) => sum + v, 0);
  vector.forEach((v, i) => (vector[i] = v / total));
}

function hasSimpleLeadingEigenvalue(graph: IndexedGraph): boolean {
  const n = graph.n;
  // Nodes nobody replied to give zero rows and columns of A^T A and only add eigenvalues of 0, so
  // leaving them out keeps the O(n^3) rotations to the nodes that can be authorities.
  const replied = graph.ids.map((_, i) => i).filter((i) => graph.in[i].length > 0);
  const position = new Map(replied.map((node, i) => [node, i]));
  const matrix = replied.map(() => new Array<number>(replied.length).fill(0));
  // (A^T A)[i][j] = sum over s of A[s][i] * A[s][j]
  for (let s = 0; s < n; s++) {
    for (const i of graph.out[s]) {
      for (const j of graph.out[s]) {
        matrix[position.get(i)][position.get(j)] +=
          graph.weight.get(s * n + i) * graph.weight.get(s * n + j);
      }
    }
  }
  const eigenvalues = symmetricEigenvalues(matrix).sort((a, b) => b - a);
  return eigenvalues.length < 2 || eigenvalues[0] - eigenvalues[1] > HITS_GAP * eigenvalues[0];
}

/**
 * Eigenvalues of a symmetric matrix: Householder reduction to tridiagonal form, then the implicit QL
 * method (Numerical Recipes' tred2 and tqli, without eigenvectors). One O(n^3) reduction, where
 * Jacobi rotations needed several O(n^3) sweeps and took most of a second on a 300-node network.
 */
export function symmetricEigenvalues(input: number[][]): number[] {
  const n = input.length;
  const a = input.map((row) => [...row]);
  const d = new Array<number>(n).fill(0);
  const e = new Array<number>(n).fill(0);
  for (let i = n - 1; i > 0; i--) {
    const l = i - 1;
    let h = 0;
    if (l > 0) {
      let scale = 0;
      for (let k = 0; k <= l; k++) {
        scale += Math.abs(a[i][k]);
      }
      if (scale === 0) {
        e[i] = a[i][l];
      } else {
        for (let k = 0; k <= l; k++) {
          a[i][k] /= scale;
          h += a[i][k] * a[i][k];
        }
        let f = a[i][l];
        let g = f >= 0 ? -Math.sqrt(h) : Math.sqrt(h);
        e[i] = scale * g;
        h -= f * g;
        a[i][l] = f - g;
        f = 0;
        for (let j = 0; j <= l; j++) {
          g = 0;
          for (let k = 0; k <= j; k++) {
            g += a[j][k] * a[i][k];
          }
          for (let k = j + 1; k <= l; k++) {
            g += a[k][j] * a[i][k];
          }
          e[j] = g / h;
          f += e[j] * a[i][j];
        }
        const hh = f / (h + h);
        for (let j = 0; j <= l; j++) {
          f = a[i][j];
          e[j] = g = e[j] - hh * f;
          for (let k = 0; k <= j; k++) {
            a[j][k] -= f * e[k] + g * a[i][k];
          }
        }
      }
    } else {
      e[i] = a[i][l];
    }
  }
  for (let i = 0; i < n; i++) {
    d[i] = a[i][i];
  }
  for (let i = 1; i < n; i++) {
    e[i - 1] = e[i];
  }
  if (n > 0) {
    e[n - 1] = 0;
  }
  for (let l = 0; l < n; l++) {
    for (let iteration = 0; ; iteration++) {
      let m = l;
      for (; m < n - 1; m++) {
        const dd = Math.abs(d[m]) + Math.abs(d[m + 1]);
        if (Math.abs(e[m]) <= Number.EPSILON * dd) {
          break;
        }
      }
      if (m === l || iteration === 60) {
        break;
      }
      let g = (d[l + 1] - d[l]) / (2 * e[l]);
      let r = Math.hypot(g, 1);
      g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
      let s = 1;
      let c = 1;
      let p = 0;
      let i = m - 1;
      for (; i >= l; i--) {
        const f = s * e[i];
        const b = c * e[i];
        e[i + 1] = r = Math.hypot(f, g);
        if (r === 0) {
          d[i + 1] -= p;
          e[m] = 0;
          break;
        }
        s = f / r;
        c = g / r;
        g = d[i + 1] - p;
        r = (d[i] - g) * s + 2 * c * b;
        p = s * r;
        d[i + 1] = g + p;
        g = c * r - b;
      }
      if (r === 0 && i >= l) {
        continue;
      }
      d[l] -= p;
      e[l] = g;
      e[m] = 0;
    }
  }
  return d;
}

function harmonic(distances: number[]): number {
  return distances.reduce((sum, d) => (d > 0 && d !== Infinity ? sum + 1 / d : sum), 0);
}

/**
 * Burt's constraint and effective size on the undirected projection with binary ties, where each of
 * a node's ties carries 1/degree of its attention. A node with no ties has neither.
 */
function structuralHoles(graph: IndexedGraph): {
  constraint: (number | null)[];
  effectiveSize: (number | null)[];
} {
  const neighbours = graph.undirected;
  const p = (i: number, j: number) => (neighbours[i].has(j) ? 1 / neighbours[i].size : 0);
  const constraint = graph.ids.map((_, i) => {
    if (neighbours[i].size === 0) {
      return null;
    }
    let total = 0;
    for (const j of neighbours[i]) {
      let indirect = 0;
      for (const q of neighbours[i]) {
        if (q !== j) {
          indirect += p(i, q) * p(q, j);
        }
      }
      total += (p(i, j) + indirect) ** 2;
    }
    return total;
  });
  const effectiveSize = graph.ids.map((_, i) => {
    const size = neighbours[i].size;
    if (size === 0) {
      return null;
    }
    let ties = 0;
    for (const j of neighbours[i]) {
      for (const k of neighbours[i]) {
        if (j < k && neighbours[j].has(k)) {
          ties++;
        }
      }
    }
    return size - (2 * ties) / size;
  });
  return { constraint, effectiveSize };
}

/** k-core numbers on the undirected projection, by repeatedly removing a node of least degree. */
export function coreNumbers(graph: IndexedGraph): number[] {
  const degree = graph.undirected.map((set) => set.size);
  const removed = new Array<boolean>(graph.n).fill(false);
  const core = new Array<number>(graph.n).fill(0);
  let k = 0;
  for (let step = 0; step < graph.n; step++) {
    let pick = -1;
    for (let v = 0; v < graph.n; v++) {
      if (!removed[v] && (pick === -1 || degree[v] < degree[pick])) {
        pick = v;
      }
    }
    k = Math.max(k, degree[pick]);
    core[pick] = k;
    removed[pick] = true;
    for (const next of graph.undirected[pick]) {
      if (!removed[next]) {
        degree[next]--;
      }
    }
  }
  return core;
}

/**
 * Share of a node's pairs of neighbours that are tied themselves, on the undirected projection.
 * With fewer than two neighbours there is no pair, which is reported as not applicable where
 * networkx reports 0.
 */
function localClustering(graph: IndexedGraph): (number | null)[] {
  const triangles = undirectedTriangles(graph);
  return graph.undirected.map((set, v) =>
    set.size < 2 ? null : triangles[v] / ((set.size * (set.size - 1)) / 2)
  );
}
