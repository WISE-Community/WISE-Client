import { DirectedGraph, UndirectedGraph } from 'graphology';
import louvain from 'graphology-communities-louvain';
import forceAtlas2 from 'graphology-layout-forceatlas2';
import betweennessCentrality from 'graphology-metrics/centrality/betweenness';
import { DiscussionNetwork } from '../analysis/discussionNetwork';
import { IndexedGraph, indexGraph, symmetrize } from '../metrics/graphStructure';
import { HitsStatus, computeNodeCentrality } from '../metrics/nodeCentrality';
import { WholeNetworkMetrics, computeWholeNetworkMetrics } from '../metrics/wholeNetwork';

/**
 * Figures that need the whole graph rather than one node's edges. They are computed on the network
 * the teacher selected (one period or all of them), never on an ego view, so that narrowing the view
 * to one student does not change that student's numbers.
 *
 * Betweenness ignores weights, because graphology reads a weight as a distance and a pair that
 * replied to each other more often is closer, not further apart; it is the raw count Gephi also
 * reports, not normalised. With direction kept, Louvain runs on the directed graph, with directed
 * modularity, the edge weights (reply counts, or shares of replies in the student network),
 * resolution 1 and a fixed seed, so the same data always gives the same communities. Gephi's
 * Modularity treats edges as undirected and can group the same file differently.
 *
 * With direction ignored, every figure is computed on the undirected network, in which a pair that
 * replied either way is one tie weighted by its replies both ways: betweenness over unordered pairs
 * as networkx gives it, Louvain with undirected modularity, and no hub or authority scores, which
 * on an undirected graph are both eigenvector centrality.
 *
 * Replies never cross periods, so with several periods shown the network falls apart along them.
 * Hubs and authorities then rank only the period with the strongest ties and give every other
 * period 0, so they are not computed.
 */
export interface NodeMetrics {
  betweenness: number;
  community: number;
  pageRank: number;
  /** Null unless hubs and authorities are well defined for this network; see HitsResult. */
  hub: number | null;
  authority: number | null;
  harmonicIn: number;
  harmonicOut: number;
  constraint: number | null;
  effectiveSize: number | null;
  coreness: number;
  clustering: number | null;
}

/**
 * Everything computed from one network. The node figures come first because the table, the drawing
 * and the export all need them; the whole-network figures are described in wholeNetwork.ts.
 */
export interface NetworkAnalysis {
  nodes: Map<number, NodeMetrics>;
  whole: WholeNetworkMetrics;
  /**
   * 'undirected' when direction is ignored and 'multi-period' when the nodes are in more than one
   * period; hubs and authorities are then not computed.
   */
  hits: HitsStatus | 'undirected' | 'multi-period';
  undirected: boolean;
  /** Node index in the indexed graph, for figures computed later from the same graph. */
  graph: IndexedGraph;
  /** Each node's period, by index in graph, for the censuses. */
  periodOf: number[];
}

export const LOUVAIN_RESOLUTION = 1;
export const LOUVAIN_SEED = 20261115;
const LAYOUT_ITERATIONS = 300;
/**
 * Above this many nodes the layout approximates distant nodes (Barnes-Hut), which turns its cost
 * from quadratic in the nodes to roughly n log n. Measured on three ties per node, the exact
 * layout is still faster at 300 nodes (132 against 165 ms) and much slower at 1,000 (1.6 against
 * 0.6 s), so a class or two is laid out exactly and a combined discussion of a whole grade is not.
 */
export const BARNES_HUT_FROM_NODES = 500;

/**
 * Whether an edge has a partner in the opposite direction. Drawn straight, the two would lie on the
 * same segment and their weight labels on top of each other, so the view bends such pairs apart.
 *
 * Built once per drawn graph: asked of every edge, a scan of the edge list would be quadratic.
 */
export function reciprocalTest(
  edges: { source: number; target: number }[]
): (edge: { source: number; target: number }) => boolean {
  const drawn = new Set(edges.map((edge) => `${edge.source}>${edge.target}`));
  return (edge) => drawn.has(`${edge.target}>${edge.source}`);
}

export function toGraph(network: DiscussionNetwork): DirectedGraph {
  const graph = new DirectedGraph();
  for (const node of network.nodes) {
    graph.addNode(key(node.id), { ...node });
  }
  for (const edge of network.edges) {
    graph.addDirectedEdge(key(edge.source), key(edge.target), { weight: edge.weight });
  }
  return graph;
}

/** One edge per pair that replied either way, weighted by its replies both ways. */
export function toUndirectedGraph(network: DiscussionNetwork): UndirectedGraph {
  const graph = new UndirectedGraph();
  for (const node of network.nodes) {
    graph.addNode(key(node.id), { ...node });
  }
  for (const edge of network.edges) {
    const source = key(edge.source);
    const target = key(edge.target);
    if (graph.hasEdge(source, target)) {
      graph.updateEdgeAttribute(source, target, 'weight', (w: number) => w + edge.weight);
    } else {
      graph.addUndirectedEdge(source, target, { weight: edge.weight });
    }
  }
  return graph;
}

export function analyseNetwork(network: DiscussionNetwork, undirected = false): NetworkAnalysis {
  const graph = undirected ? toUndirectedGraph(network) : toGraph(network);
  // A time range with only active nodes can leave none, and graphology's betweenness throws on an
  // empty graph.
  const empty = graph.order === 0;
  const betweenness = empty
    ? {}
    : betweennessCentrality(graph, { getEdgeWeight: null, normalized: false });
  const communities = empty
    ? {}
    : louvain(graph, {
        getEdgeWeight: 'weight',
        resolution: LOUVAIN_RESOLUTION,
        rng: seededRandom(LOUVAIN_SEED)
      });
  const shape = { ids: network.nodes.map((node) => node.id), edges: network.edges };
  const indexed = indexGraph(undirected ? symmetrize(shape) : shape);
  const periodOf = network.nodes.map((node) => node.periodId);
  const multiPeriod = new Set(periodOf).size > 1;
  const withHits = !undirected && !multiPeriod;
  const centrality = computeNodeCentrality(indexed, withHits);
  const renumbered = new Map<number, number>();
  const metrics = new Map<number, NodeMetrics>();
  network.nodes.forEach((node, i) => {
    const community = communities[key(node.id)];
    if (!renumbered.has(community)) {
      renumbered.set(community, renumbered.size);
    }
    metrics.set(node.id, {
      betweenness: betweenness[key(node.id)],
      community: renumbered.get(community),
      pageRank: centrality.pageRank[i],
      hub: withHits ? (centrality.hits.hubs?.[i] ?? null) : null,
      authority: withHits ? (centrality.hits.authorities?.[i] ?? null) : null,
      harmonicIn: centrality.harmonicIn[i],
      harmonicOut: centrality.harmonicOut[i],
      constraint: centrality.constraint[i],
      effectiveSize: centrality.effectiveSize[i],
      coreness: centrality.coreness[i],
      clustering: centrality.clustering[i]
    });
  });
  const community = network.nodes.map((node) => metrics.get(node.id).community);
  return {
    nodes: metrics,
    whole: computeWholeNetworkMetrics(
      indexed,
      community,
      periodOf,
      network.nodes.filter((node) => node.periodConflict).length,
      undirected
    ),
    hits: undirected ? 'undirected' : multiPeriod ? 'multi-period' : centrality.hits.status,
    undirected,
    graph: indexed,
    periodOf
  };
}

/**
 * Starts every node that replied or was replied to on a circle in id order, so the same network is
 * always drawn the same way, lets ForceAtlas2 pull nodes that replied to each other together, then
 * pushes apart any two left so close that their discs would overlap.
 *
 * Nodes with no tie are left out of the force layout and set in rows under it. ForceAtlas2 pushes
 * an unconnected node far from the rest, and since the drawing is fitted to the frame, one such node
 * squeezed everyone else into a corner, where discs covered each other and their labels.
 */
export function layOut(graph: DirectedGraph): void {
  const linked: string[] = [];
  const isolated: string[] = [];
  graph.forEachNode((node) =>
    (graph.degreeWithoutSelfLoops(node) > 0 ? linked : isolated).push(node)
  );
  if (linked.length === 0) {
    placeOnCircle(graph, isolated);
    return;
  }
  placeOnCircle(graph, linked);
  const ties = graph.copy();
  isolated.forEach((node) => ties.dropNode(node));
  forceAtlas2.assign(ties, {
    iterations: LAYOUT_ITERATIONS,
    getEdgeWeight: 'weight',
    settings: {
      ...forceAtlas2.inferSettings(ties),
      // Strong gravity at full strength holds separate groups near the rest. At the inferred 0.05,
      // a pair that replied only to each other drifted off and squeezed the main group as before.
      gravity: 1,
      barnesHutOptimize: ties.order > BARNES_HUT_FROM_NODES
    }
  });
  ties.forEachNode((node, { x, y }) => graph.mergeNodeAttributes(node, { x, y }));
  if (linked.length <= SPREAD_UP_TO_NODES) {
    keepApart(graph, linked);
  }
  placeInRows(graph, isolated, boxOf(graph, linked));
}

/** Share of the drawing's larger side that any two linked nodes are kept apart by. */
export const MIN_SEPARATION = 0.12;
const SEPARATION_PASSES = 50;
/**
 * Pairs are compared each pass, so the cost grows with the square of the nodes. Above this many,
 * labels are thinned by sigma anyway and the force layout alone has to do.
 */
const SPREAD_UP_TO_NODES = 200;
/** Share of the drawing's larger side between the force layout and the rows of unlinked nodes. */
const ROW_GAP = 0.3;
/** Across a row, unlinked nodes leave room for a label; down the rows, room for one line of text. */
const ROW_STEP_X = 0.45;
const ROW_STEP_Y = 0.18;
/**
 * Rows hold at least enough nodes to keep the block of unlinked nodes about three times as wide as
 * it is tall, since a tall narrow block, fitted to a wide frame, would shrink the linked nodes
 * again.
 */
const ROW_ASPECT = 3;

interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  side: number;
}

function placeOnCircle(graph: DirectedGraph, nodes: string[]): void {
  nodes.forEach((node, index) => {
    const angle = (2 * Math.PI * index) / nodes.length;
    graph.mergeNodeAttributes(node, { x: Math.cos(angle) * 100, y: Math.sin(angle) * 100 });
  });
}

function boxOf(graph: DirectedGraph, nodes: string[]): Box {
  const xs = nodes.map((node) => graph.getNodeAttribute(node, 'x'));
  const ys = nodes.map((node) => graph.getNodeAttribute(node, 'y'));
  const box = {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys)
  };
  return { ...box, side: Math.max(box.maxX - box.minX, box.maxY - box.minY) || 100 };
}

/**
 * Moves each pair closer than the minimum separation apart along the line between them, half each,
 * until no pair is too close or the passes run out. Each push overshoots slightly, since moving one
 * pair can bring another closer.
 */
export function keepApart(graph: DirectedGraph, nodes: string[]): void {
  const points = nodes.map((node) => ({
    node,
    x: graph.getNodeAttribute(node, 'x'),
    y: graph.getNodeAttribute(node, 'y')
  }));
  const minimum = boxOf(graph, nodes).side * MIN_SEPARATION;
  const target = minimum * 1.02;
  // Nodes on one spot first go round a small circle there, since pushing them apart pair by pair
  // would send them all along the line of the first push.
  const atSpot = new Map<string, typeof points>();
  points.forEach((point) => {
    const spot = `${point.x},${point.y}`;
    atSpot.set(spot, [...(atSpot.get(spot) ?? []), point]);
  });
  atSpot.forEach((together) => {
    if (together.length > 1) {
      together.forEach((point, index) => {
        const angle = (2 * Math.PI * index) / together.length;
        point.x += (Math.cos(angle) * target) / 2;
        point.y += (Math.sin(angle) * target) / 2;
      });
    }
  });
  for (let pass = 0; pass < SEPARATION_PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i];
        const b = points[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= minimum) {
          continue;
        }
        if (distance === 0) {
          [dx, dy, distance] = [1, 0, 1];
        }
        const push = (target - distance) / 2 / distance;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        moved = true;
      }
    }
    if (!moved) {
      break;
    }
  }
  points.forEach(({ node, x, y }) => graph.mergeNodeAttributes(node, { x, y }));
}

/**
 * Sets the given nodes in id order in rows under the box, as wide as the box allows. In graph
 * coordinates y grows upwards, so under the box is below its smallest y.
 */
function placeInRows(graph: DirectedGraph, nodes: string[], box: Box): void {
  const stepX = box.side * ROW_STEP_X;
  const stepY = box.side * ROW_STEP_Y;
  const perRow = Math.max(
    Math.floor((box.maxX - box.minX) / stepX) + 1,
    Math.ceil(Math.sqrt((nodes.length * ROW_ASPECT * stepY) / stepX))
  );
  nodes.forEach((node, index) => {
    graph.mergeNodeAttributes(node, {
      x: box.minX + (index % perRow) * stepX,
      y: box.minY - box.side * ROW_GAP - Math.floor(index / perRow) * stepY
    });
  });
}

export function key(id: number): string {
  return String(id);
}

/** mulberry32, which is enough to make Louvain's node order repeatable. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
