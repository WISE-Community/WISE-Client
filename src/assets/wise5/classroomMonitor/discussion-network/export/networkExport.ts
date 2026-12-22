import { DiscussionNetwork, NetworkUnit } from '../analysis/discussionNetwork';
import { NodeMetrics } from '../graph/networkGraph';

/**
 * What leaves the browser when a teacher exports the reply network.
 *
 * By default a node's id is a number that means nothing outside the file and its label is a
 * pseudonym. Both come from one mapping, sorted by id, of every workgroup or student the caller
 * passes: the view passes the whole class list in every period and every author of the Discussion,
 * so within one export two periods never share a pseudonym and the period filter does not change
 * them. Ordering by whatever array the caller happens to pass, as the Anonymizer does, would rename
 * students between exports. The mapping is not stored, so a student joining or leaving the class
 * can shift later numbers between two exports, and two Discussions are numbered separately; an
 * analysis that joins exports needs the identified export. Team pseudonyms start with S and
 * student pseudonyms with P, so the two are not mistaken for each other. Workgroup and user ids and
 * names are written only when the teacher asks for them. The export is built from an object that
 * holds only the allowed fields, so a field added to the network later does not leak into the file
 * by default.
 */
export interface PseudonymMapping {
  get(id: number): number;
}

export interface ExportNode {
  id: string;
  label: string;
  /** The period the node is analysed in. */
  period: string;
  /** Null once the node has left the class. */
  periodToday: string | null;
  periodConflict: boolean;
  departed: boolean;
  posts: number;
  replies: number;
  inDegree: number;
  outDegree: number;
  weightedInDegree: number;
  weightedOutDegree: number;
  betweenness: number;
  community: number;
  pageRank: number;
  hub: number | null;
  authority: number | null;
  harmonicIn: number;
  harmonicOut: number;
  constraint: number | null;
  effectiveSize: number | null;
  coreness: number;
  clustering: number | null;
  workgroupId?: number;
  userId?: number;
}

export interface ExportEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  count: number;
  /** The weight and count after each moment a reply added to them, oldest first. */
  steps: EdgeStep[];
}

export interface EdgeStep {
  /** Null for replies with no save time, which are taken to be there from the start. */
  time: number | null;
  weight: number;
  count: number;
}

export interface NetworkExport {
  unit: NetworkUnit;
  description: string;
  identified: boolean;
  nodes: ExportNode[];
  edges: ExportEdge[];
}

export interface ExportOptions {
  identified: boolean;
  description: string;
  periodName: (periodId: number) => string;
  /** Used only when identified is true. */
  realLabel: (id: number) => string;
}

/** @param ids every workgroup, or every student, in the run, in any order and with repeats */
export function createPseudonymMapping(ids: number[]): PseudonymMapping {
  const sorted = [...new Set(ids)].sort((a, b) => a - b);
  const numbers = new Map(sorted.map((id, index) => [id, index + 1]));
  return {
    get(id: number): number {
      const number = numbers.get(id);
      if (number == null) {
        throw new Error('A node in the network is missing from the pseudonym mapping');
      }
      return number;
    }
  };
}

export function pseudonym(number: number, unit: NetworkUnit = 'team'): string {
  return `${unit === 'team' ? 'S' : 'P'}${String(number).padStart(3, '0')}`;
}

export function buildNetworkExport(
  network: DiscussionNetwork,
  metrics: Map<number, NodeMetrics>,
  mapping: PseudonymMapping,
  options: ExportOptions
): NetworkExport {
  const id = (nodeId: number) => `n${mapping.get(nodeId)}`;
  const nodes = network.nodes.map((node) => {
    const exported: ExportNode = {
      id: id(node.id),
      label: options.identified
        ? options.realLabel(node.id)
        : pseudonym(mapping.get(node.id), network.unit),
      period: options.periodName(node.periodId),
      periodToday: node.periodToday == null ? null : options.periodName(node.periodToday),
      periodConflict: node.periodConflict === true,
      departed: node.departed,
      posts: node.posts,
      replies: node.replies,
      inDegree: node.inDegree,
      outDegree: node.outDegree,
      weightedInDegree: round(node.weightedInDegree),
      weightedOutDegree: round(node.weightedOutDegree),
      betweenness: metrics.get(node.id).betweenness,
      community: metrics.get(node.id).community,
      pageRank: metrics.get(node.id).pageRank,
      hub: metrics.get(node.id).hub,
      authority: metrics.get(node.id).authority,
      harmonicIn: metrics.get(node.id).harmonicIn,
      harmonicOut: metrics.get(node.id).harmonicOut,
      constraint: metrics.get(node.id).constraint,
      effectiveSize: metrics.get(node.id).effectiveSize,
      coreness: metrics.get(node.id).coreness,
      clustering: metrics.get(node.id).clustering
    };
    if (options.identified) {
      exported[network.unit === 'team' ? 'workgroupId' : 'userId'] = node.id;
    }
    return exported;
  });
  const edges = network.edges.map((edge, index) => ({
    id: `e${index}`,
    source: id(edge.source),
    target: id(edge.target),
    weight: round(edge.weight),
    count: edge.count,
    steps: cumulativeSteps(edge.events)
  }));
  return {
    unit: network.unit,
    description: options.description,
    identified: options.identified,
    nodes: nodes.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))),
    edges
  };
}

/** Replies saved at the same moment make one step. Events arrive oldest first. */
function cumulativeSteps(events: { time: number; weight: number }[]): EdgeStep[] {
  const steps: EdgeStep[] = [];
  let weight = 0;
  events.forEach((event, index) => {
    weight += event.weight;
    const time = event.time > 0 ? event.time : null;
    const last = steps[steps.length - 1];
    if (last != null && last.time === time) {
      last.weight = round(weight);
      last.count = index + 1;
    } else {
      steps.push({ time, weight: round(weight), count: index + 1 });
    }
  });
  return steps;
}

/**
 * Shares of replies are fractions such as 1/3, and summing them in floating point leaves noise
 * like 0.9999999999999999 that would read as a different value in Gephi or a spreadsheet.
 */
function round(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

/**
 * Weighted degrees are declared double: in the student network they are sums of fractions. A figure
 * that is not applicable to a node (a hub score that is not unique, the constraint of a node with no
 * ties) is left out of that node rather than written as 0, which Gephi reads as missing.
 */
const NODE_ATTRIBUTES: [keyof ExportNode, string][] = [
  ['period', 'string'],
  ['periodToday', 'string'],
  ['periodConflict', 'boolean'],
  ['departed', 'boolean'],
  ['posts', 'integer'],
  ['replies', 'integer'],
  ['inDegree', 'integer'],
  ['outDegree', 'integer'],
  ['weightedInDegree', 'double'],
  ['weightedOutDegree', 'double'],
  ['betweenness', 'double'],
  ['community', 'integer'],
  ['pageRank', 'double'],
  ['hub', 'double'],
  ['authority', 'double'],
  ['harmonicIn', 'double'],
  ['harmonicOut', 'double'],
  ['constraint', 'double'],
  ['effectiveSize', 'double'],
  ['coreness', 'integer'],
  ['clustering', 'double']
];

/** A static GEXF 1.3 file: one weighted directed edge per pair, with no timeline. */
export function toStaticGexf(data: NetworkExport, date: Date): string {
  return gexfDocument(
    data,
    date,
    'static',
    [
      '    <attributes class="edge">',
      '      <attribute id="count" title="count" type="integer"/>',
      '    </attributes>'
    ],
    (edge) => [
      `      <edge id="${edge.id}" source="${edge.source}" target="${edge.target}" weight="${edge.weight}">`,
      `        <attvalues><attvalue for="count" value="${edge.count}"/></attvalues>`,
      '      </edge>'
    ]
  );
}

/**
 * A dynamic GEXF 1.3 file of the cumulative network. Each edge exists from its first reply, and its
 * weight and count are interval values that change at each later reply, so a time slice in Gephi
 * shows the weight as it stood then rather than the final total. Gephi reads an attvalue for
 * "weight" as the edge's dynamic weight. Nodes have no interval: they are on the class list
 * throughout, and their attributes are the figures of the whole window.
 *
 * Gephi 0.11 treats intervals as closed and, where two share an endpoint, gives the earlier value
 * at that instant, so a slice at the moment of a reply would leave the reply out. Each value
 * therefore ends 1 ms before the next one starts; save times are whole milliseconds, so no reply
 * falls in the gap. Checked by importing with Gephi Toolkit 0.11.3 and reading slices 1 ms before,
 * at and 1 ms after a reply: with shared endpoints the slice at the reply held the old weight.
 */
export function toDynamicGexf(data: NetworkExport, date: Date): string {
  return gexfDocument(
    data,
    date,
    'dynamic',
    [
      '    <attributes class="edge" mode="dynamic">',
      '      <attribute id="weight" title="weight" type="double"/>',
      '      <attribute id="count" title="count" type="integer"/>',
      '    </attributes>'
    ],
    (edge) => {
      const first = edge.steps[0]?.time;
      const spans = edge.steps.map((step, index) => {
        const next = edge.steps[index + 1]?.time;
        return (
          (step.time == null ? '' : ` start="${isoTime(step.time)}"`) +
          (next == null ? '' : ` end="${isoTime(next - 1)}"`)
        );
      });
      return [
        `      <edge id="${edge.id}" source="${edge.source}" target="${edge.target}"` +
          `${first == null ? '' : ` start="${isoTime(first)}"`} weight="${edge.weight}">`,
        '        <attvalues>',
        ...edge.steps.map(
          (step, index) =>
            `          <attvalue for="weight" value="${step.weight}"${spans[index]}/>`
        ),
        ...edge.steps.map(
          (step, index) => `          <attvalue for="count" value="${step.count}"${spans[index]}/>`
        ),
        '        </attvalues>',
        '      </edge>'
      ];
    }
  );
}

function gexfDocument(
  data: NetworkExport,
  date: Date,
  mode: 'static' | 'dynamic',
  edgeAttributes: string[],
  edgeLines: (edge: ExportEdge) => string[]
): string {
  const idAttribute: [keyof ExportNode, string] =
    data.unit === 'team' ? ['workgroupId', 'integer'] : ['userId', 'integer'];
  const attributes = data.identified ? [...NODE_ATTRIBUTES, idAttribute] : NODE_ATTRIBUTES;
  const graph =
    mode === 'static'
      ? '  <graph mode="static" defaultedgetype="directed">'
      : '  <graph mode="dynamic" defaultedgetype="directed" timeformat="dateTime" timerepresentation="interval">';
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gexf xmlns="http://gexf.net/1.3" version="1.3">',
    `  <meta lastmodifieddate="${date.toISOString().slice(0, 10)}">`,
    '    <creator>WISE Classroom Monitor</creator>',
    `    <description>${escapeXml(data.description)}</description>`,
    '  </meta>',
    graph,
    '    <attributes class="node">',
    ...attributes.map(
      ([name, type], index) => `      <attribute id="${index}" title="${name}" type="${type}"/>`
    ),
    '    </attributes>',
    ...edgeAttributes,
    '    <nodes>',
    ...data.nodes.flatMap((node) => [
      `      <node id="${node.id}" label="${escapeXml(node.label)}">`,
      '        <attvalues>',
      ...attributes
        .map(([name], index) => [node[name], index] as const)
        .filter(([value]) => value != null)
        .map(
          ([value, index]) =>
            `          <attvalue for="${index}" value="${escapeXml(String(value))}"/>`
        ),
      '        </attvalues>',
      '      </node>'
    ]),
    '    </nodes>',
    '    <edges>',
    ...data.edges.flatMap(edgeLines),
    '    </edges>',
    '  </graph>',
    '</gexf>',
    ''
  ];
  return lines.join('\n');
}

/** UTC with milliseconds, which Gephi's datetime format accepts. */
function isoTime(time: number): string {
  return new Date(time).toISOString();
}

export function escapeXml(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
