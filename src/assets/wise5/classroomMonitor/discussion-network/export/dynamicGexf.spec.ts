import { DIRECT_REPLY_FIELD } from '../../../components/discussion/domain/directReply';
import { buildStudentNetwork, buildTeamNetwork } from '../analysis/discussionNetwork';
import { buildDiscussionScope } from '../analysis/replyEvents';
import { analyseNetwork } from '../graph/networkGraph';
import {
  buildNetworkExport,
  createPseudonymMapping,
  NetworkExport,
  toDynamicGexf,
  toStaticGexf
} from './networkExport';

const T1 = Date.UTC(2026, 10, 10, 1);
const T2 = Date.UTC(2026, 10, 12, 1);
const T3 = Date.UTC(2026, 10, 13, 1);

/*
 * Workgroup 11 replies to workgroup 10 at T1 and twice at T2, the same moment; workgroup 12 replies
 * to 11 at T3, and once with no save time.
 */
function exportOf(posts: any[]): NetworkExport {
  const input = {
    posts,
    annotations: [],
    roster: [10, 11, 12].map((workgroupId) => ({ workgroupId, periodId: 1, userIds: [] })),
    periodId: 1,
    excludeHidden: false
  };
  const network = buildTeamNetwork(buildDiscussionScope(input), input);
  return buildNetworkExport(
    network,
    analyseNetwork(network).nodes,
    createPseudonymMapping([10, 11, 12]),
    {
      identified: false,
      description: 'test',
      periodName: () => 'Period 1',
      realLabel: () => ''
    }
  );
}

const posts = [
  post(1, 10, T1 - 1000),
  post(2, 11, T1, 1),
  post(3, 11, T2, 1),
  post(4, 11, T2, 1),
  post(5, 12, T3, 2)
];

describe('dynamic GEXF', () => {
  it('records the cumulative weight after each moment, with replies at one moment as one step', () => {
    const data = exportOf(posts);
    expect(data.edges.map((e) => [e.source, e.target, e.steps])).toEqual([
      [
        'n2',
        'n1',
        [
          { time: T1, weight: 1, count: 1 },
          { time: T2, weight: 3, count: 3 }
        ]
      ],
      ['n3', 'n2', [{ time: T3, weight: 1, count: 1 }]]
    ]);
  });

  it('is a GEXF 1.3 document with a time format the schema allows', () => {
    const document = parse(toDynamicGexf(exportOf(posts), new Date(T3)));
    const root = document.documentElement;
    expect([root.localName, root.namespaceURI, root.getAttribute('version')]).toEqual([
      'gexf',
      'http://gexf.net/1.3',
      '1.3'
    ]);
    const graph = document.getElementsByTagName('graph')[0];
    expect(attributesOf(graph)).toEqual({
      mode: 'dynamic',
      defaultedgetype: 'directed',
      timeformat: 'dateTime',
      timerepresentation: 'interval'
    });
    // The values the GEXF 1.3 schema enumerates for timeformat-type.
    expect(['integer', 'double', 'date', 'dateTime']).toContain(graph.getAttribute('timeformat'));
    const edgeAttributes = document.querySelector('attributes[class="edge"]');
    expect(edgeAttributes.getAttribute('mode')).toEqual('dynamic');
    expect(Array.from(edgeAttributes.getElementsByTagName('attribute')).map(attributesOf)).toEqual([
      { id: 'weight', title: 'weight', type: 'double' },
      { id: 'count', title: 'count', type: 'integer' }
    ]);
  });

  it('starts each edge at its first reply and changes its weight at each later one', () => {
    const document = parse(toDynamicGexf(exportOf(posts), new Date(T3)));
    const edges = Array.from(document.getElementsByTagName('edge'));
    expect(edges.map(attributesOf)).toEqual([
      { id: 'e0', source: 'n2', target: 'n1', start: '2026-11-10T01:00:00.000Z', weight: '3' },
      { id: 'e1', source: 'n3', target: 'n2', start: '2026-11-13T01:00:00.000Z', weight: '1' }
    ]);
    expect(Array.from(edges[0].getElementsByTagName('attvalue')).map(attributesOf)).toEqual([
      {
        for: 'weight',
        value: '1',
        start: '2026-11-10T01:00:00.000Z',
        end: '2026-11-12T00:59:59.999Z'
      },
      { for: 'weight', value: '3', start: '2026-11-12T01:00:00.000Z' },
      {
        for: 'count',
        value: '1',
        start: '2026-11-10T01:00:00.000Z',
        end: '2026-11-12T00:59:59.999Z'
      },
      { for: 'count', value: '3', start: '2026-11-12T01:00:00.000Z' }
    ]);
    const nodes = Array.from(document.getElementsByTagName('node'));
    expect(nodes.length).toEqual(3);
    nodes.forEach((node) => {
      expect(node.hasAttribute('start')).toBeFalse();
      expect(node.hasAttribute('end')).toBeFalse();
    });
  });

  it('puts a reply with no save time at the start of the timeline', () => {
    const untimed = { ...post(6, 12, 0, 2), serverSaveTime: undefined };
    const data = exportOf([...posts, untimed]);
    expect(data.edges.find((e) => e.source === 'n3').steps).toEqual([
      { time: null, weight: 1, count: 1 },
      { time: T3, weight: 2, count: 2 }
    ]);
    const document = parse(toDynamicGexf(data, new Date(T3)));
    const edge = document.querySelector('edge[source="n3"]');
    expect(attributesOf(edge)).toEqual({ id: 'e1', source: 'n3', target: 'n2', weight: '2' });
    expect(attributesOf(edge.querySelector('attvalue[for="weight"]'))).toEqual({
      for: 'weight',
      value: '1',
      end: '2026-11-13T00:59:59.999Z'
    });
  });

  it('adds up the shares of co-written replies step by step', () => {
    const shares = [
      { ...post(1, 10, T1 - 1000), studentData: { isSubmit: true, authorUserIds: [7] } },
      reply(2, 11, T1, [8, 9], 1),
      reply(3, 11, T2, [8, 9], 1),
      reply(4, 11, T3, [8], 1)
    ];
    const input = {
      posts: shares,
      annotations: [],
      roster: [
        { workgroupId: 10, periodId: 1, userIds: [7] },
        { workgroupId: 11, periodId: 1, userIds: [8, 9] }
      ],
      students: [
        { userId: 7, periodId: 1, workgroupId: 10 },
        { userId: 8, periodId: 1, workgroupId: 11 },
        { userId: 9, periodId: 1, workgroupId: 11 }
      ],
      periodId: 1,
      excludeHidden: false
    };
    const network = buildStudentNetwork(buildDiscussionScope(input), input);
    const data = buildNetworkExport(
      network,
      analyseNetwork(network).nodes,
      createPseudonymMapping([7, 8, 9]),
      { identified: false, description: '', periodName: () => '', realLabel: () => '' }
    );
    // 8 > 7 takes half of replies 2 and 3 and all of reply 4.
    expect(data.edges.find((e) => e.source === 'n2').steps).toEqual([
      { time: T1, weight: 0.5, count: 1 },
      { time: T2, weight: 1, count: 2 },
      { time: T3, weight: 2, count: 3 }
    ]);
    expect(data.edges.find((e) => e.source === 'n3').steps).toEqual([
      { time: T1, weight: 0.5, count: 1 },
      { time: T2, weight: 1, count: 2 }
    ]);
  });

  it('ends each value 1 ms before the next, so a slice at a reply already counts it', () => {
    const document = parse(toDynamicGexf(exportOf(posts), new Date(T3)));
    const values = Array.from(
      document.querySelectorAll('edge[id="e0"] attvalue[for="weight"]')
    ).map((value) => ({ start: value.getAttribute('start'), end: value.getAttribute('end') }));
    // Edge e0 changes at T2, so its first value ends just before T2 and its second starts at it.
    expect(values).toEqual([
      { start: new Date(T1).toISOString(), end: new Date(T2 - 1).toISOString() },
      { start: new Date(T2).toISOString(), end: null }
    ]);
  });

  it('leaves the static file without a timeline', () => {
    const gexf = toStaticGexf(exportOf(posts), new Date(T3));
    const document = parse(gexf);
    expect(attributesOf(document.getElementsByTagName('graph')[0])).toEqual({
      mode: 'static',
      defaultedgetype: 'directed'
    });
    expect(gexf).not.toContain('start=');
  });
});

function parse(gexf: string): Document {
  const document = new DOMParser().parseFromString(gexf, 'application/xml');
  if (document.getElementsByTagName('parsererror').length > 0) {
    throw new Error('The GEXF output is not well-formed XML');
  }
  return document;
}

function attributesOf(element: Element): Record<string, string> {
  return Object.fromEntries(
    Array.from(element.attributes).map((attribute) => [attribute.name, attribute.value])
  );
}

function post(id: number, workgroupId: number, time: number, targetId?: number): any {
  const studentData: any = { isSubmit: true };
  if (targetId != null) {
    studentData.componentStateIdReplyingTo = 1;
    studentData[DIRECT_REPLY_FIELD] = targetId;
  }
  return { id, workgroupId, periodId: 1, serverSaveTime: time, studentData };
}

function reply(
  id: number,
  workgroupId: number,
  time: number,
  authors: number[],
  targetId: number
): any {
  const replyPost = post(id, workgroupId, time, targetId);
  replyPost.studentData.authorUserIds = authors;
  return replyPost;
}
