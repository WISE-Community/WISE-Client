import { DiscussionNetwork } from '../analysis/discussionNetwork';
import { NodeMetrics } from '../graph/networkGraph';
import {
  buildNetworkExport,
  createPseudonymMapping,
  ExportOptions,
  NetworkExport,
  pseudonym,
  toStaticGexf
} from './networkExport';

// Workgroups 205 and 310 are in period 1, 120 in period 2. 205 replied to 310 twice, 310 to 205
// once.
const network: DiscussionNetwork = {
  unit: 'team',
  nodes: [node(205, 1), node(310, 1)],
  edges: [
    { source: 205, target: 310, weight: 2, count: 2, events: [] },
    { source: 310, target: 205, weight: 1, count: 1, events: [] }
  ],
  coverage: null
};
const metrics = new Map<number, NodeMetrics>([
  [205, { ...nodeMetrics(), betweenness: 0, community: 0 }],
  [310, { ...nodeMetrics(), betweenness: 0.5, community: 1, hub: null, constraint: null }]
]);
const runWorkgroups = [310, 120, 205, 310];
const options: ExportOptions = {
  identified: false,
  description: 'Static network <test> & more',
  periodName: (periodId) => `Period ${periodId}`,
  realLabel: (workgroupId) => `Amy & "Bo" <${workgroupId}>`
};

function parse(data: NetworkExport): Document {
  const document = new DOMParser().parseFromString(
    toStaticGexf(data, new Date(0)),
    'application/xml'
  );
  if (document.getElementsByTagName('parsererror').length > 0) {
    throw new Error('The GEXF output is not well-formed XML');
  }
  return document;
}

function nodeLabels(document: Document): Map<string, string> {
  return new Map(
    Array.from(document.getElementsByTagName('node')).map((n) => [
      n.getAttribute('id'),
      n.getAttribute('label')
    ])
  );
}

describe('createPseudonymMapping', () => {
  it('numbers the workgroups of the whole run by workgroup id, whatever order they come in', () => {
    const a = createPseudonymMapping([310, 120, 205]);
    const b = createPseudonymMapping([205, 205, 310, 120]);
    expect([120, 205, 310].map((id) => a.get(id))).toEqual([1, 2, 3]);
    expect([120, 205, 310].map((id) => b.get(id))).toEqual([1, 2, 3]);
  });

  it('refuses a workgroup it was not given rather than inventing a number that may collide', () => {
    expect(() => createPseudonymMapping([1]).get(2)).toThrowError();
  });
});

describe('a pseudonymous static GEXF export', () => {
  const data = buildNetworkExport(network, metrics, createPseudonymMapping(runWorkgroups), options);
  const document = parse(data);

  it('keeps each edge pointing from the replier to the team it answered, with its weight', () => {
    const labels = nodeLabels(document);
    const edges = Array.from(document.getElementsByTagName('edge')).map((e) => [
      labels.get(e.getAttribute('source')),
      labels.get(e.getAttribute('target')),
      e.getAttribute('weight')
    ]);
    expect(edges).toEqual([
      [pseudonym(2), pseudonym(3), '2'],
      [pseudonym(3), pseudonym(2), '1']
    ]);
  });

  it('is directed and says it has no timeline', () => {
    const graph = document.getElementsByTagName('graph')[0];
    expect(graph.getAttribute('mode')).toEqual('static');
    expect(graph.getAttribute('defaultedgetype')).toEqual('directed');
  });

  it('writes no workgroup id or name', () => {
    const xml = toStaticGexf(data, new Date(0));
    expect(xml).not.toContain('205');
    expect(xml).not.toContain('310');
    expect(xml).not.toContain('Amy');
    expect(xml).not.toContain('workgroupId');
  });

  it('keeps the node figures', () => {
    const titles = Array.from(document.querySelectorAll('attributes[class="node"] attribute')).map(
      (a) => a.getAttribute('title')
    );
    const second = document.querySelector('node[id="n3"]');
    const value = (title: string) =>
      second.querySelector(`attvalue[for="${titles.indexOf(title)}"]`).getAttribute('value');
    expect(value('betweenness')).toEqual('0.5');
    expect(value('community')).toEqual('1');
    expect(value('period')).toEqual('Period 1');
    expect(value('periodToday')).toEqual('Period 1');
    expect(value('periodConflict')).toEqual('false');
    expect(value('weightedInDegree')).toEqual('0');
    expect(value('pageRank')).toEqual('0.25');
    expect(value('harmonicIn')).toEqual('1.5');
    expect(value('coreness')).toEqual('1');
  });

  it('leaves out a figure that does not apply to a node instead of writing 0', () => {
    const titles = Array.from(document.querySelectorAll('attributes[class="node"] attribute')).map(
      (a) => a.getAttribute('title')
    );
    const types = Object.fromEntries(
      Array.from(document.querySelectorAll('attributes[class="node"] attribute')).map((a) => [
        a.getAttribute('title'),
        a.getAttribute('type')
      ])
    );
    expect([types.pageRank, types.hub, types.constraint, types.coreness]).toEqual([
      'double',
      'double',
      'double',
      'integer'
    ]);
    const has = (nodeId: string, title: string) =>
      document
        .querySelector(`node[id="${nodeId}"]`)
        .querySelector(`attvalue[for="${titles.indexOf(title)}"]`) != null;
    expect([has('n3', 'hub'), has('n3', 'constraint'), has('n3', 'authority')]).toEqual([
      false,
      false,
      true
    ]);
    expect([has('n2', 'hub'), has('n2', 'clustering')]).toEqual([true, false]);
  });

  it('escapes text so the file still parses', () => {
    expect(document.getElementsByTagName('description')[0].textContent).toEqual(
      'Static network <test> & more'
    );
  });
});

describe('node periods in a GEXF export', () => {
  it('writes the period of the posts, the period today and whether the node moved', () => {
    const moved: DiscussionNetwork = {
      ...network,
      nodes: [
        { ...node(205, 1), periodToday: 2, periodConflict: true },
        { ...node(310, 1), periodToday: null, departed: true }
      ]
    };
    const data = buildNetworkExport(moved, metrics, createPseudonymMapping(runWorkgroups), options);
    expect(
      data.nodes.map((n) => [n.id, n.period, n.periodToday, n.periodConflict, n.departed])
    ).toEqual([
      ['n2', 'Period 1', 'Period 2', true, false],
      ['n3', 'Period 1', null, false, true]
    ]);
    const document = parse(data);
    const titles = Array.from(document.querySelectorAll('attributes[class="node"] attribute')).map(
      (a) => a.getAttribute('title')
    );
    const today = (nodeId: string) =>
      document
        .querySelector(`node[id="${nodeId}"]`)
        .querySelector(`attvalue[for="${titles.indexOf('periodToday')}"]`)
        ?.getAttribute('value');
    expect([today('n2'), today('n3')]).toEqual(['Period 2', undefined]);
  });
});

describe('an identified static GEXF export', () => {
  it('writes names and workgroup ids only when asked to', () => {
    const data = buildNetworkExport(network, metrics, createPseudonymMapping(runWorkgroups), {
      ...options,
      identified: true
    });
    const document = parse(data);
    expect(nodeLabels(document).get('n2')).toEqual('Amy & "Bo" <205>');
    const titles = Array.from(document.querySelectorAll('attribute')).map((a) =>
      a.getAttribute('title')
    );
    expect(titles).toContain('workgroupId');
  });
});

function node(id: number, periodId: number): any {
  return {
    id,
    periodId,
    periodToday: periodId,
    periodConflict: false,
    departed: false,
    posts: 1,
    replies: 1,
    inDegree: 1,
    outDegree: 1,
    weightedInDegree: 0,
    weightedOutDegree: 0
  };
}

describe('a student network export', () => {
  // Students 7, 8 and 9 shared replies, so edge weights are thirds.
  const third = 1 / 3;
  const students: DiscussionNetwork = {
    unit: 'student',
    nodes: [
      { ...node(7, 1), weightedOutDegree: third + third + third },
      { ...node(8, 1), weightedInDegree: third },
      { ...node(9, 1), weightedInDegree: third + third }
    ],
    edges: [
      { source: 7, target: 8, weight: third, count: 1, events: [] },
      { source: 7, target: 9, weight: third + third, count: 2, events: [] }
    ],
    coverage: null
  };
  const studentMetrics = new Map<number, NodeMetrics>(
    [7, 8, 9].map((id) => [id, { ...nodeMetrics(), betweenness: 0, community: 0 }])
  );
  const mapping = createPseudonymMapping([9, 8, 7, 40]);

  it('labels students apart from teams and keeps the share weights and the reply counts', () => {
    const document = parse(buildNetworkExport(students, studentMetrics, mapping, options));
    expect([...nodeLabels(document).values()]).toEqual(['P001', 'P002', 'P003']);
    const edges = Array.from(document.getElementsByTagName('edge')).map((e) => [
      e.getAttribute('weight'),
      e.querySelector('attvalue[for="count"]').getAttribute('value')
    ]);
    expect(edges).toEqual([
      ['0.333333333', '1'],
      ['0.666666667', '2']
    ]);
    const count = document.querySelector('attributes[class="edge"] attribute[id="count"]');
    expect(count.getAttribute('type')).toEqual('integer');
  });

  it('declares weighted degrees as double and writes them without floating point noise', () => {
    const document = parse(buildNetworkExport(students, studentMetrics, mapping, options));
    const attributes = Array.from(document.querySelectorAll('attributes[class="node"] attribute'));
    const type = (title: string) =>
      attributes.find((a) => a.getAttribute('title') === title).getAttribute('type');
    expect(type('weightedInDegree')).toEqual('double');
    expect(type('weightedOutDegree')).toEqual('double');
    const index = attributes.findIndex((a) => a.getAttribute('title') === 'weightedOutDegree');
    expect(
      document.querySelector(`node[id="n1"] attvalue[for="${index}"]`).getAttribute('value')
    ).toEqual('1');
  });

  it('writes user ids, not workgroup ids, only when asked to', () => {
    const pseudonymous = toStaticGexf(
      buildNetworkExport(students, studentMetrics, mapping, options),
      new Date(0)
    );
    expect(pseudonymous).not.toContain('userId');
    const identified = parse(
      buildNetworkExport(students, studentMetrics, mapping, { ...options, identified: true })
    );
    const titles = Array.from(identified.querySelectorAll('attribute')).map((a) =>
      a.getAttribute('title')
    );
    expect(titles).toContain('userId');
    expect(titles).not.toContain('workgroupId');
    const index = titles.indexOf('userId');
    expect(
      identified.querySelector(`node[id="n1"] attvalue[for="${index}"]`).getAttribute('value')
    ).toEqual('7');
  });
});

function nodeMetrics(): NodeMetrics {
  return {
    betweenness: 0,
    community: 0,
    pageRank: 0.25,
    hub: 0.5,
    authority: 0.125,
    harmonicIn: 1.5,
    harmonicOut: 2,
    constraint: 0.75,
    effectiveSize: 1,
    coreness: 1,
    clustering: null
  };
}
