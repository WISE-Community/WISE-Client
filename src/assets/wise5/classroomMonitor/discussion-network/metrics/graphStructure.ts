/**
 * The shape every metric works on: node ids and weighted directed edges, at most one edge per
 * ordered pair and no self loops, which is what both reply networks produce.
 */
export interface MetricGraph {
  ids: number[];
  edges: { source: number; target: number; weight: number }[];
}

/** Indexed form, built once per graph so that each metric does not rebuild it. */
export interface IndexedGraph {
  n: number;
  ids: number[];
  index: Map<number, number>;
  out: number[][];
  in: number[][];
  /** Weight of the edge i -> j, keyed i * n + j. */
  weight: Map<number, number>;
  /** Neighbours in the undirected projection: a tie in either direction. */
  undirected: Set<number>[];
}

export function indexGraph(graph: MetricGraph): IndexedGraph {
  const n = graph.ids.length;
  const index = new Map(graph.ids.map((id, i) => [id, i]));
  const out: number[][] = graph.ids.map(() => []);
  const inn: number[][] = graph.ids.map(() => []);
  const undirected: Set<number>[] = graph.ids.map(() => new Set<number>());
  const weight = new Map<number, number>();
  for (const edge of graph.edges) {
    const s = index.get(edge.source);
    const t = index.get(edge.target);
    out[s].push(t);
    inn[t].push(s);
    undirected[s].add(t);
    undirected[t].add(s);
    weight.set(s * n + t, edge.weight);
  }
  return { n, ids: graph.ids, index, out, in: inn, weight, undirected };
}

/**
 * The undirected network as a directed one with both arcs of every pair that replied to each other
 * in either direction, each carrying the pair's total weight. Formulas over ordered pairs then give
 * their undirected values: density, global efficiency, modularity, PageRank and closeness.
 */
export function symmetrize(graph: MetricGraph): MetricGraph {
  const pairs = new Map<string, { a: number; b: number; weight: number }>();
  for (const edge of graph.edges) {
    const a = Math.min(edge.source, edge.target);
    const b = Math.max(edge.source, edge.target);
    const pair = pairs.get(`${a}:${b}`) ?? { a, b, weight: 0 };
    pair.weight += edge.weight;
    pairs.set(`${a}:${b}`, pair);
  }
  const edges: MetricGraph['edges'] = [];
  for (const { a, b, weight } of pairs.values()) {
    edges.push({ source: a, target: b, weight }, { source: b, target: a, weight });
  }
  return { ids: graph.ids, edges };
}

export function hasEdge(graph: IndexedGraph, s: number, t: number): boolean {
  return graph.weight.has(s * graph.n + t);
}

/** Unweighted directed distances from one node; unreachable nodes are Infinity. */
export function distancesFrom(graph: IndexedGraph, source: number): number[] {
  const distance = new Array<number>(graph.n).fill(Infinity);
  distance[source] = 0;
  const queue = [source];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    for (const next of graph.out[node]) {
      if (distance[next] === Infinity) {
        distance[next] = distance[node] + 1;
        queue.push(next);
      }
    }
  }
  return distance;
}

export function allDistances(graph: IndexedGraph): number[][] {
  return graph.ids.map((_, i) => distancesFrom(graph, i));
}

/** Components that ignore direction, as lists of node indices. */
export function weakComponents(graph: IndexedGraph): number[][] {
  const seen = new Array<boolean>(graph.n).fill(false);
  const components: number[][] = [];
  for (let start = 0; start < graph.n; start++) {
    if (seen[start]) {
      continue;
    }
    seen[start] = true;
    const component = [start];
    for (let head = 0; head < component.length; head++) {
      for (const next of graph.undirected[component[head]]) {
        if (!seen[next]) {
          seen[next] = true;
          component.push(next);
        }
      }
    }
    components.push(component);
  }
  return components;
}

/** Tarjan's algorithm, iterative so that a long reply chain cannot exhaust the call stack. */
export function strongComponents(graph: IndexedGraph): number[][] {
  const order = new Array<number>(graph.n).fill(-1);
  const low = new Array<number>(graph.n).fill(0);
  const onStack = new Array<boolean>(graph.n).fill(false);
  const stack: number[] = [];
  const components: number[][] = [];
  let counter = 0;
  for (let root = 0; root < graph.n; root++) {
    if (order[root] !== -1) {
      continue;
    }
    const frames: { node: number; next: number }[] = [{ node: root, next: 0 }];
    order[root] = low[root] = counter++;
    stack.push(root);
    onStack[root] = true;
    while (frames.length > 0) {
      const frame = frames[frames.length - 1];
      const neighbours = graph.out[frame.node];
      if (frame.next < neighbours.length) {
        const next = neighbours[frame.next++];
        if (order[next] === -1) {
          order[next] = low[next] = counter++;
          stack.push(next);
          onStack[next] = true;
          frames.push({ node: next, next: 0 });
        } else if (onStack[next]) {
          low[frame.node] = Math.min(low[frame.node], order[next]);
        }
        continue;
      }
      frames.pop();
      if (frames.length > 0) {
        const parent = frames[frames.length - 1].node;
        low[parent] = Math.min(low[parent], low[frame.node]);
      }
      if (low[frame.node] === order[frame.node]) {
        const component: number[] = [];
        let member: number;
        do {
          member = stack.pop();
          onStack[member] = false;
          component.push(member);
        } while (member !== frame.node);
        components.push(component);
      }
    }
  }
  return components;
}

/** Triangles through each node in the undirected projection. */
export function undirectedTriangles(graph: IndexedGraph): number[] {
  return graph.ids.map((_, v) => {
    const neighbours = [...graph.undirected[v]];
    let triangles = 0;
    for (let a = 0; a < neighbours.length; a++) {
      for (let b = a + 1; b < neighbours.length; b++) {
        if (graph.undirected[neighbours[a]].has(neighbours[b])) {
          triangles++;
        }
      }
    }
    return triangles;
  });
}
