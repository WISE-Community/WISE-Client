"""Reference values for the Social Network Analysis metrics, computed with networkx 3.6.1.

Generates the test fixture that metrics.spec.ts compares against, so every metric with a networkx
counterpart is checked against an independent implementation. Nothing else reads its output, and
it is not run by the build or the tests:

    python scripts/networkx_reference.py \
        src/assets/wise5/classroomMonitor/discussion-network/metrics/networkxReference.json

Needs networkx 3.6.1, numpy and scipy; networkx computes PageRank and HITS with scipy.

Figures without a networkx counterpart (pair reciprocity, centralization, Gini, global efficiency
on a directed graph) are computed here from their definitions, independently of the TypeScript.
"""
import itertools
import json
import math
import random
import sys

import networkx as nx
import numpy

assert nx.__version__ == '3.6.1', nx.__version__


def fixtures():
    yield 'mixed', 8, [(1, 2, 2), (2, 1, 1), (2, 3, 1), (3, 4, 3), (4, 2, 1), (5, 6, 0.5),
                       (6, 5, 0.25), (1, 5, 1), (7, 1, 1)], [0, 0, 0, 0, 1, 1, 0, 2]
    # One mutual pair and one one-way pair: pair reciprocity 1/2, edge reciprocity 2/3.
    yield 'reciprocity', 4, [(1, 2, 1), (2, 1, 1), (3, 4, 1)], [0, 0, 1, 1]
    yield 'star', 5, [(2, 1, 1), (3, 1, 1), (4, 1, 1), (5, 1, 1)], [0, 0, 0, 0, 0]
    yield 'cycle', 5, [(1, 2, 1), (2, 3, 1), (3, 4, 1), (4, 5, 1), (5, 1, 1), (1, 3, 1)], [0] * 5
    # Two separate edges of equal weight: the largest eigenvalue of A^T A is repeated.
    yield 'repeated', 4, [(1, 2, 1), (3, 4, 1)], [0, 0, 1, 1]
    yield 'empty', 3, [], [0, 1, 2]
    yield 'single', 1, [], [0]
    rng = random.Random(20261116)
    for name, n, p in [('random25', 25, 0.12), ('random40', 40, 0.08)]:
        edges = []
        for s in range(1, n + 1):
            for t in range(1, n + 1):
                if s != t and rng.random() < p:
                    edges.append((s, t, rng.choice([1, 2, 3, 0.5, 1.5, 1 / 3])))
        yield name, n, edges, [rng.randrange(4) for _ in range(n)]


def leading_eigenvalue_is_simple(g, ids):
    """HITS is only well defined when the largest eigenvalue of A^T A is not repeated."""
    a = nx.to_numpy_array(g, nodelist=ids, weight='weight')
    values = sorted(numpy.linalg.eigvalsh(a.T @ a), reverse=True)
    return len(values) < 2 or values[0] - values[1] > 1e-9 * values[0]


def clean(value):
    if value is None:
        return None
    value = float(value)
    return None if math.isnan(value) else value


def reference(name, n, edges, community):
    g = nx.DiGraph()
    g.add_nodes_from(range(1, n + 1))
    g.add_weighted_edges_from(edges)
    ids = list(range(1, n + 1))
    u = g.to_undirected(as_view=False)
    for a, b in u.edges:
        u[a][b].pop('weight', None)
    mutual = sum(1 for s, t in g.edges if s < t and g.has_edge(t, s))
    asym = sum(1 for s, t in g.edges if not g.has_edge(t, s))
    indeg = [g.in_degree(v) for v in ids]
    outdeg = [g.out_degree(v) for v in ids]

    def centralization(d):
        return None if n < 2 else sum(max(d) - x for x in d) / (n - 1) ** 2

    def gini(d):
        total = sum(d)
        if n < 2 or total == 0:
            return None
        return sum(abs(a - b) for a in d for b in d) / (2 * n * total)

    dist = dict(nx.all_pairs_shortest_path_length(g))
    eff = None if n < 2 else sum(1 / dist[s][t] for s in ids for t in dist[s] if s != t) / (n * (n - 1))
    sccs = list(nx.strongly_connected_components(g))
    big = max(len(c) for c in sccs)
    diameter = None if big < 2 else max(nx.diameter(g.subgraph(c)) for c in sccs if len(c) == big)
    groups = {}
    for v, c in zip(ids, community):
        groups.setdefault(c, set()).add(v)
    modularity = None if g.size(weight='weight') == 0 else nx.community.modularity(
        g, list(groups.values()), weight='weight')
    triads = sum(d * (d - 1) / 2 for _, d in u.degree)

    whole = {
        'nodes': n, 'edges': g.number_of_edges(),
        'density': None if n < 2 else nx.density(g),
        'dyadReciprocity': None if mutual + asym == 0 else mutual / (mutual + asym),
        'edgeReciprocity': None if mutual + asym == 0 else nx.overall_reciprocity(g),
        'inCentralization': centralization(indeg), 'outCentralization': centralization(outdeg),
        'weakComponents': nx.number_weakly_connected_components(g),
        'largestWeakComponent': max(len(c) for c in nx.weakly_connected_components(g)),
        'strongComponents': len(sccs), 'largestStrongComponent': big,
        'isolates': len(list(nx.isolates(g))),
        'transitivity': None if triads == 0 else nx.transitivity(u),
        'inDegreeGini': gini(indeg), 'outDegreeGini': gini(outdeg),
        'modularity': modularity, 'globalEfficiency': eff, 'diameter': diameter,
    }
    pagerank = nx.pagerank(g, alpha=0.85, weight='weight', tol=1e-14, max_iter=100000)
    harmonic_in = nx.harmonic_centrality(g)
    harmonic_out = nx.harmonic_centrality(g.reverse())
    constraint = nx.constraint(u)
    effective = nx.effective_size(u)
    core = nx.core_number(u)
    clustering = nx.clustering(u)
    nodes = {
        'pageRank': [pagerank[v] for v in ids],
        'harmonicIn': [harmonic_in[v] for v in ids],
        'harmonicOut': [harmonic_out[v] for v in ids],
        'constraint': [clean(constraint[v]) for v in ids],
        'effectiveSize': [clean(effective[v]) for v in ids],
        'coreness': [core[v] for v in ids],
        # networkx reports 0 below two neighbours; the client reports not applicable there.
        'clustering': [clustering[v] if u.degree(v) >= 2 else None for v in ids],
    }
    hits = None
    if g.number_of_edges() > 0 and leading_eigenvalue_is_simple(g, ids):
        hubs, authorities = nx.hits(g, max_iter=100000, tol=1e-14)
        hits = {'hubs': [hubs[v] for v in ids], 'authorities': [authorities[v] for v in ids]}
    return {
        'name': name, 'ids': ids,
        'betweenness': [nx.betweenness_centrality(g, normalized=False)[v] for v in ids],
        'undirected': undirected_reference(n, ids, edges, groups, gini, triads),
        'edges': [{'source': s, 'target': t, 'weight': w} for s, t, w in edges],
        'community': community, 'whole': whole, 'nodes': nodes, 'hits': hits,
        'triads': nx.triadic_census(g),
        'dyads': {'mutual': mutual, 'asymmetric': asym, 'null': n * (n - 1) // 2 - mutual - asym},
    }


def undirected_reference(n, ids, edges, groups, gini, triads):
    """The same network with direction ignored: one tie per pair, weighted by its replies both ways."""
    u = nx.Graph()
    u.add_nodes_from(ids)
    for s, t, w in edges:
        if u.has_edge(s, t):
            u[s][t]['weight'] += w
        else:
            u.add_edge(s, t, weight=w)
    degree = [u.degree(v) for v in ids]
    components = list(nx.connected_components(u))
    big = max(len(c) for c in components)
    # Freeman's degree centralization for an undirected graph, against the star's (n - 1)(n - 2).
    central = None if n < 3 else sum(max(degree) - d for d in degree) / ((n - 1) * (n - 2))
    pagerank = nx.pagerank(u, alpha=0.85, weight='weight', tol=1e-14, max_iter=100000)
    harmonic = nx.harmonic_centrality(u)
    betweenness = nx.betweenness_centrality(u, normalized=False)
    ties = [0, 0, 0, 0]
    for a, b, c in itertools.combinations(ids, 3):
        ties[u.has_edge(a, b) + u.has_edge(a, c) + u.has_edge(b, c)] += 1
    return {
        'whole': {
            'nodes': n, 'edges': u.number_of_edges(),
            'density': None if n < 2 else nx.density(u),
            'dyadReciprocity': None, 'edgeReciprocity': None,
            'inCentralization': central, 'outCentralization': None,
            'weakComponents': len(components), 'largestWeakComponent': big,
            'strongComponents': len(components), 'largestStrongComponent': big,
            'isolates': len(list(nx.isolates(u))),
            'transitivity': None if triads == 0 else nx.transitivity(u),
            'inDegreeGini': gini(degree), 'outDegreeGini': None,
            'modularity': None if u.size(weight='weight') == 0 else nx.community.modularity(
                u, list(groups.values()), weight='weight'),
            'globalEfficiency': None if n < 2 else nx.global_efficiency(u),
            'diameter': None if big < 2 else max(
                nx.diameter(u.subgraph(c)) for c in components if len(c) == big),
        },
        'nodes': {
            'pageRank': [pagerank[v] for v in ids],
            'harmonicIn': [harmonic[v] for v in ids],
            'harmonicOut': [harmonic[v] for v in ids],
        },
        'betweenness': [betweenness[v] for v in ids],
        'ties': u.number_of_edges(),
        'triadsByTies': ties,
    }


def eigen_reference():
    """A symmetric matrix with a repeated eigenvalue, and numpy's eigenvalues of it."""
    rng = numpy.random.default_rng(20261116)
    q, _ = numpy.linalg.qr(rng.normal(size=(30, 30)))
    values = numpy.concatenate([[9.0, 9.0, 4.5], rng.uniform(0, 4, size=27)])
    matrix = q @ numpy.diag(values) @ q.T
    matrix = (matrix + matrix.T) / 2
    return {'matrix': matrix.tolist(), 'eigenvalues': sorted(numpy.linalg.eigvalsh(matrix).tolist())}


def main(path):
    cases = [reference(*f) for f in fixtures()]
    lines = ',\n  '.join(json.dumps(case, separators=(',', ':')) for case in cases)
    with open(path, 'w', encoding='utf-8', newline='\n') as out:
        out.write('{\n"networkx": ' + json.dumps(nx.__version__) + ',\n')
        out.write('"cases": [\n  ' + lines + '\n],\n')
        out.write('"eigen": ' + json.dumps(eigen_reference(), separators=(',', ':')) + '\n}\n')


if __name__ == '__main__':
    main(sys.argv[1])
