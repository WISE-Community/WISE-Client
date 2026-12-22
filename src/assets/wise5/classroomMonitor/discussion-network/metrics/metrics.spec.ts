import { TRIAD_TYPES, classifyTriad, dyadCensus, eiIndex, triadCensus } from './census';
import { indexGraph, symmetrize } from './graphStructure';
import { analyseNetwork, toUndirectedGraph } from '../graph/networkGraph';
import { computeNodeCentrality, hits, symmetricEigenvalues } from './nodeCentrality';
import reference from './networkxReference.json';
import { computeWholeNetworkMetrics, gini } from './wholeNetwork';

const NETWORKX_REFERENCE: any[] = reference.cases;
const NUMPY_EIGEN_REFERENCE: any = reference.eigen;
const TOLERANCE = 1e-9;

function expectClose(actual: number | null, expected: number | null, what: string): void {
  if (expected == null) {
    expect(actual).withContext(what).toBeNull();
  } else {
    expect(actual).withContext(what).not.toBeNull();
    expect(Math.abs(actual - expected))
      .withContext(`${what}: ${actual} vs ${expected}`)
      .toBeLessThan(TOLERANCE);
  }
}

describe('Social Network Analysis metrics against networkx 3.6.1', () => {
  for (const fixture of NETWORKX_REFERENCE) {
    describe(fixture.name, () => {
      const graph = indexGraph({ ids: fixture.ids, edges: fixture.edges });

      it('matches every whole-network figure', () => {
        const whole = computeWholeNetworkMetrics(graph, fixture.community);
        for (const [key, expected] of Object.entries(fixture.whole)) {
          expectClose(whole[key], expected as number, key);
        }
      });

      it('matches every node figure', () => {
        const nodes = computeNodeCentrality(graph);
        for (const [key, expected] of Object.entries<any[]>(fixture.nodes)) {
          expected.forEach((value, i) => expectClose(nodes[key][i], value, `${key}[${i}]`));
        }
      });

      it('matches hubs and authorities where they are unique, and says so where not', () => {
        const result = computeNodeCentrality(graph).hits;
        if (fixture.hits == null) {
          expect(result.status).not.toEqual('ok');
          expect(result.hubs).toBeNull();
          return;
        }
        expect(result.status).toEqual('ok');
        fixture.hits.hubs.forEach((value: number, i: number) =>
          expectClose(result.hubs[i], value, `hub[${i}]`)
        );
        fixture.hits.authorities.forEach((value: number, i: number) =>
          expectClose(result.authorities[i], value, `authority[${i}]`)
        );
      });

      it('matches the dyad and triad census', () => {
        expect(dyadCensus(graph)).toEqual(fixture.dyads);
        expect(triadCensus(graph)).toEqual(fixture.triads);
      });

      it('matches betweenness, unweighted and not normalized', () => {
        const analysis = analyseNetwork(fixtureNetwork(fixture));
        fixture.ids.forEach((id: number, i: number) =>
          expectClose(
            analysis.nodes.get(id).betweenness,
            fixture.betweenness[i],
            `betweenness[${i}]`
          )
        );
      });

      describe('with direction ignored', () => {
        const reference = fixture.undirected;
        const undirected = indexGraph(symmetrize({ ids: fixture.ids, edges: fixture.edges }));

        it('matches every whole-network figure', () => {
          const whole = computeWholeNetworkMetrics(
            undirected,
            fixture.community,
            undefined,
            0,
            true
          );
          expect(whole.undirected).toBeTrue();
          for (const [key, expected] of Object.entries(reference.whole)) {
            expectClose(whole[key], expected as number, key);
          }
        });

        it('matches PageRank, closeness and betweenness', () => {
          const nodes = computeNodeCentrality(undirected);
          for (const [key, expected] of Object.entries<any[]>(reference.nodes)) {
            expected.forEach((value, i) => expectClose(nodes[key][i], value, `${key}[${i}]`));
          }
          const analysis = analyseNetwork(fixtureNetwork(fixture), true);
          fixture.ids.forEach((id: number, i: number) => {
            expectClose(
              analysis.nodes.get(id).betweenness,
              reference.betweenness[i],
              `betweenness[${i}]`
            );
            expect(analysis.nodes.get(id).hub).toBeNull();
          });
          expect(analysis.hits).toEqual('undirected');
        });

        it('counts tied pairs and sets of three by their number of ties', () => {
          const n = fixture.ids.length;
          expect(dyadCensus(undirected)).toEqual({
            mutual: reference.ties,
            asymmetric: 0,
            null: (n * (n - 1)) / 2 - reference.ties
          });
          const triads = triadCensus(undirected);
          expect([triads['003'], triads['102'], triads['201'], triads['300']]).toEqual(
            reference.triadsByTies
          );
        });

        it('counts each pair once in the E-I index, with its weight both ways', () => {
          const groupOf = fixture.community;
          const pairs = new Map<string, { a: number; b: number; w: number }>();
          for (const e of fixture.edges) {
            const a = fixture.ids.indexOf(Math.min(e.source, e.target));
            const b = fixture.ids.indexOf(Math.max(e.source, e.target));
            const pair = pairs.get(`${a}-${b}`) ?? { a, b, w: 0 };
            pair.w += e.weight;
            pairs.set(`${a}-${b}`, pair);
          }
          let internal = 0;
          let external = 0;
          let internalWeight = 0;
          let externalWeight = 0;
          pairs.forEach(({ a, b, w }) => {
            if (groupOf[a] === groupOf[b]) {
              internal++;
              internalWeight += w;
            } else {
              external++;
              externalWeight += w;
            }
          });
          const result = eiIndex(undirected, groupOf, true);
          expect([result.internal, result.external, result.excluded]).toEqual([
            internal,
            external,
            0
          ]);
          expectClose(
            result.weightedIndex,
            pairs.size === 0
              ? null
              : (externalWeight - internalWeight) / (externalWeight + internalWeight),
            'weightedIndex'
          );
        });
      });
    });
  }
});

describe('reply-network analysis with direction ignored', () => {
  it('weights each pair by its replies both ways, which decides the communities', () => {
    // Summed, 1-2 and 3-4 weigh 6 against 2 for 2-3; with one direction only they would weigh 1.
    const network = fixtureNetwork({
      ids: [1, 2, 3, 4],
      edges: [
        { source: 1, target: 2, weight: 1 },
        { source: 2, target: 1, weight: 5 },
        { source: 3, target: 4, weight: 1 },
        { source: 4, target: 3, weight: 5 },
        { source: 2, target: 3, weight: 2 }
      ]
    });
    const graph = toUndirectedGraph(network);
    expect(graph.size).toEqual(3);
    expect(graph.getEdgeAttribute('2', '1', 'weight')).toEqual(6);
    expect(graph.getEdgeAttribute('3', '2', 'weight')).toEqual(2);
    const community = analyseNetwork(network, true).nodes;
    expect(community.get(1).community).toEqual(community.get(2).community);
    expect(community.get(3).community).toEqual(community.get(4).community);
    expect(community.get(1).community).not.toEqual(community.get(3).community);
  });

  it('does not compute hubs and authorities', () => {
    const analysis = analyseNetwork(fixtureNetwork(NETWORKX_REFERENCE[0]), true);
    expect(analysis.hits).toEqual('undirected');
    analysis.nodes.forEach((node) => expect(node.authority).toBeNull());
  });
});

describe('reply-network analysis over more than one period', () => {
  // Period 1 replies twice as often as period 2; no reply crosses from one to the other.
  const edges = [
    { source: 1, target: 2, weight: 2 },
    { source: 3, target: 2, weight: 2 },
    { source: 4, target: 5, weight: 1 },
    { source: 6, target: 5, weight: 1 }
  ];
  const network = (periods: number[]) => ({
    ...fixtureNetwork({ ids: [1, 2, 3, 4, 5, 6], edges }),
    nodes: periods.map((periodId, i) => ({ id: i + 1, periodId, periodConflict: false }))
  });

  it('gives no hubs or authorities, which would only rank the busier period', () => {
    const analysis = analyseNetwork(network([1, 1, 1, 2, 2, 2]) as any);
    expect(analysis.hits).toEqual('multi-period');
    analysis.nodes.forEach((node) => {
      expect(node.hub).toBeNull();
      expect(node.authority).toBeNull();
    });
  });

  it('gives no modularity, which would mostly measure the split between periods', () => {
    expect(analyseNetwork(network([1, 1, 1, 2, 2, 2]) as any).whole.modularity).toBeNull();
  });

  it('gives both for the same graph in one period', () => {
    const analysis = analyseNetwork(network([1, 1, 1, 1, 1, 1]) as any);
    expect(analysis.hits).toEqual('ok');
    expect(analysis.nodes.get(2).authority).toBeGreaterThan(0);
    expect(analysis.whole.modularity).not.toBeNull();
  });
});

/** A fixture as the network that analyseNetwork takes: one period, no conflicts. */
function fixtureNetwork(fixture: any): any {
  return {
    unit: 'team',
    nodes: fixture.ids.map((id: number) => ({ id, periodId: 0, periodConflict: false })),
    edges: fixture.edges
  };
}

describe('reply-network metrics on their own terms', () => {
  it('gives the pair and edge reciprocity of one mutual and one one-way pair as 1/2 and 2/3', () => {
    const graph = indexGraph({
      ids: [1, 2, 3, 4],
      edges: [
        { source: 1, target: 2, weight: 1 },
        { source: 2, target: 1, weight: 1 },
        { source: 3, target: 4, weight: 1 }
      ]
    });
    const whole = computeWholeNetworkMetrics(graph, [0, 0, 0, 0]);
    expect(whole.dyadReciprocity).toBeCloseTo(1 / 2, 12);
    expect(whole.edgeReciprocity).toBeCloseTo(2 / 3, 12);
  });

  it('reports figures with no value as not applicable rather than 0', () => {
    const whole = computeWholeNetworkMetrics(indexGraph({ ids: [1], edges: [] }), [0]);
    expect(whole.density).toBeNull();
    expect(whole.dyadReciprocity).toBeNull();
    expect(whole.inCentralization).toBeNull();
    expect(whole.transitivity).toBeNull();
    expect(whole.inDegreeGini).toBeNull();
    expect(whole.modularity).toBeNull();
    expect(whole.globalEfficiency).toBeNull();
    expect(whole.diameter).toBeNull();
    expect(whole.isolates).toEqual(1);
  });

  it('counts only pairs in the same period when the nodes are in more than one', () => {
    // Periods 1 (nodes 1-3) and 2 (nodes 4-5); a reply cannot cross periods.
    const graph = indexGraph({
      ids: [1, 2, 3, 4, 5],
      edges: [
        { source: 1, target: 2, weight: 1 },
        { source: 2, target: 3, weight: 1 },
        { source: 4, target: 5, weight: 1 }
      ]
    });
    const whole = computeWholeNetworkMetrics(graph, [0, 0, 0, 1, 1], [1, 1, 1, 2, 2]);
    expect(whole.multiPeriod).toBeTrue();
    expect(whole.density).toBeCloseTo(3 / (6 + 2), 12);
    // Period 1: 1->2 (1), 2->3 (1), 1->3 (1/2); period 2: 4->5 (1).
    expect(whole.globalEfficiency).toBeCloseTo((1 + 1 + 0.5 + 1) / 8, 12);
    expect(whole.inCentralization).toBeNull();
    expect(whole.outCentralization).toBeNull();
    expect(whole.modularity).toBeNull();
    const single = computeWholeNetworkMetrics(graph, [0, 0, 0, 1, 1], [1, 1, 1, 1, 1]);
    expect(single.multiPeriod).toBeFalse();
    expect(single.density).toBeCloseTo(3 / 20, 12);
    expect(single.inCentralization).not.toBeNull();
    expect(single.modularity).not.toBeNull();
  });

  it('takes the diameter from the largest strong component, not a longer smaller one', () => {
    // Nodes 1-4 all reply to each other (diameter 1); 5 -> 6 -> 7 -> 5 is a cycle (diameter 2).
    const edges = [];
    for (const s of [1, 2, 3, 4]) {
      for (const t of [1, 2, 3, 4]) {
        if (s !== t) {
          edges.push({ source: s, target: t, weight: 1 });
        }
      }
    }
    edges.push(
      { source: 5, target: 6, weight: 1 },
      { source: 6, target: 7, weight: 1 },
      { source: 7, target: 5, weight: 1 }
    );
    const graph = indexGraph({ ids: [1, 2, 3, 4, 5, 6, 7], edges });
    const whole = computeWholeNetworkMetrics(graph, [0, 0, 0, 0, 1, 1, 1]);
    expect(whole.largestStrongComponent).toEqual(4);
    expect(whole.diameter).toEqual(1);
  });

  it('computes the Gini coefficient of a perfectly unequal and an equal distribution', () => {
    expect(gini([0, 0, 0, 4])).toBeCloseTo(3 / 4, 12);
    expect(gini([2, 2, 2])).toEqual(0);
    expect(gini([0, 0])).toBeNull();
  });

  it('classifies one triad of each of the 16 types', () => {
    // Arcs among nodes 0, 1, 2 written as "st".
    const examples: Record<string, string[]> = {
      '003': [],
      '012': ['01'],
      '102': ['01', '10'],
      '021D': ['10', '12'],
      '021U': ['01', '21'],
      '021C': ['01', '12'],
      '111D': ['01', '10', '21'],
      '111U': ['01', '10', '12'],
      '030T': ['01', '12', '02'],
      '030C': ['01', '12', '20'],
      '201': ['01', '10', '02', '20'],
      '120D': ['01', '10', '20', '21'],
      '120U': ['01', '10', '02', '12'],
      '120C': ['01', '10', '02', '21'],
      '210': ['01', '10', '02', '20', '12'],
      '300': ['01', '10', '02', '20', '12', '21']
    };
    expect(Object.keys(examples).sort()).toEqual([...TRIAD_TYPES].sort());
    for (const [type, arcs] of Object.entries(examples)) {
      const graph = indexGraph({
        ids: [0, 1, 2],
        edges: arcs.map((a) => ({ source: Number(a[0]), target: Number(a[1]), weight: 1 }))
      });
      expect(classifyTriad(graph, [0, 1, 2]))
        .withContext(type)
        .toEqual(type as any);
    }
  });

  it('does not report hubs and authorities that have not settled', () => {
    const graph = indexGraph({
      ids: [1, 2, 3],
      edges: [
        { source: 1, target: 2, weight: 2 },
        { source: 2, target: 3, weight: 1 },
        { source: 3, target: 1, weight: 1 }
      ]
    });
    expect(hits(graph, 1).status).toEqual('not-converged');
    expect(hits(graph).status).toEqual('ok');
  });

  it("finds numpy's eigenvalues of a 30 by 30 symmetric matrix, a repeated one included", () => {
    const values = symmetricEigenvalues(NUMPY_EIGEN_REFERENCE.matrix).sort((a, b) => a - b);
    NUMPY_EIGEN_REFERENCE.eigenvalues.forEach((expected: number, i: number) =>
      expect(Math.abs(values[i] - expected))
        .withContext(`eigenvalue ${i}`)
        .toBeLessThan(1e-9)
    );
  });

  it('finds the eigenvalues of a symmetric matrix', () => {
    const values = symmetricEigenvalues([
      [2, 1, 0],
      [1, 2, 0],
      [0, 0, 5]
    ]).sort((a, b) => a - b);
    [1, 3, 5].forEach((expected, i) => expect(values[i]).toBeCloseTo(expected, 10));
  });

  describe('E-I index', () => {
    const graph = indexGraph({
      ids: [1, 2, 3, 4, 5],
      edges: [
        { source: 1, target: 2, weight: 3 },
        { source: 2, target: 3, weight: 1 },
        { source: 3, target: 1, weight: 1 },
        { source: 4, target: 1, weight: 1 },
        { source: 5, target: 4, weight: 2 }
      ]
    });

    it('compares edges across groups with edges within them, by count and by weight', () => {
      // 1 and 2 share group 'a'; 3 is in 'b'; 4 in 'c'; 5 has no known group.
      const result = eiIndex(graph, ['a', 'a', 'b', 'c', null] as any);
      expect([result.internal, result.external, result.excluded]).toEqual([1, 3, 1]);
      expect(result.index).toBeCloseTo((3 - 1) / 4, 12);
      expect(result.weightedIndex).toBeCloseTo((3 - 3) / 6, 12);
    });

    it('never treats two nodes without a known group as one group', () => {
      const result = eiIndex(graph, [null, null, null, null, null]);
      expect(result.index).toBeNull();
      expect(result.excluded).toEqual(5);
    });
  });
});
