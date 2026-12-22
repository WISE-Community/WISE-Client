import { DiscussionNetwork, NetworkNode } from '../analysis/discussionNetwork';
import { TimeWindow } from '../analysis/timeWindow';
import { NodeMetrics } from '../graph/networkGraph';
import { ProjectService } from '../../../services/projectService';

/** What the view shows of one network, shared by its parts and free of Angular. */

export interface NetworkRow extends NetworkNode, NodeMetrics {
  label: string;
  /** Different nodes it replied to or was replied to by, in the whole network shown. */
  contacts: number;
  /** Its replies out and in together. */
  exchanged: number;
}

/** Another Discussion of this unit that the teacher can combine with the one being graded. */
export interface DiscussionOption {
  nodeId: string;
  componentId: string;
  title: string;
}

/** Node figures a teacher can add to the table; posts, degrees and betweenness are always shown. */
export interface ExtraColumn {
  key: keyof NodeMetrics;
  label: string;
  title: string;
  integer?: boolean;
  /** Not offered with direction ignored, where it does not apply or equals another column. */
  directedOnly?: boolean;
  undirectedLabel?: string;
  undirectedTitle?: string;
}

export const EXTRA_COLUMNS: ExtraColumn[] = [
  {
    key: 'pageRank',
    label: $localize`PageRank`,
    title: $localize`PageRank weighted by edge weight (replies for teams, shares of replies for students), damping factor 0.85`
  },
  {
    key: 'hub',
    directedOnly: true,
    label: $localize`Hub`,
    title: $localize`Hub score from HITS (hyperlink-induced topic search), weighted: high for those who reply to good authorities`
  },
  {
    key: 'authority',
    directedOnly: true,
    label: $localize`Authority`,
    title: $localize`Authority score from HITS (hyperlink-induced topic search), weighted: high for those replied to by good hubs`
  },
  {
    key: 'harmonicIn',
    label: $localize`Closeness in`,
    title: $localize`Harmonic closeness: sum of 1 / distance from every node that can reach this one`,
    undirectedLabel: $localize`Closeness`,
    undirectedTitle: $localize`Harmonic closeness ignoring direction: sum of 1 / distance to every node it can reach`
  },
  {
    key: 'harmonicOut',
    directedOnly: true,
    label: $localize`Closeness out`,
    title: $localize`Harmonic closeness: sum of 1 / distance to every node this one can reach`
  },
  {
    key: 'constraint',
    label: $localize`:@@discussionNetwork.column.constraint:Constraint`,
    title: $localize`Burt's constraint, ignoring direction: high when a node has few contacts or its contacts are tied to each other; 1 for a node with a single contact`
  },
  {
    key: 'effectiveSize',
    label: $localize`Effective size`,
    title: $localize`Burt's effective size, ignoring direction: the number of contacts less the average number of ties each contact has to the others`
  },
  {
    key: 'coreness',
    label: $localize`Coreness`,
    title: $localize`The largest k for which the node is in the k-core, the largest group in which everyone has at least k contacts inside it, ignoring direction`,
    integer: true
  },
  {
    key: 'clustering',
    label: $localize`Clustering`,
    title: $localize`Local clustering coefficient: share of the node's pairs of contacts that are tied to each other, ignoring direction`
  }
];

export function columnLabel(column: ExtraColumn, directed: boolean): string {
  return directed ? column.label : (column.undirectedLabel ?? column.label);
}

export function columnTitle(column: ExtraColumn, directed: boolean): string {
  return directed ? column.title : (column.undirectedTitle ?? column.title);
}

/** A share of a reply has two decimals; a count of replies has none. */
export function formatWeight(weight: number): string {
  return Number.isInteger(weight) ? String(weight) : weight.toFixed(2);
}

/** The applied window in words, in the browser's time zone, for the note beside the inputs. */
export function describeWindow(window: TimeWindow): string {
  const at = (time: number) => toLocalInput(time).replace('T', ' ');
  if (window.start != null && window.end != null) {
    return $localize`Showing posts saved from ${at(window.start)}:start: until ${at(window.end)}:end:, not including the end.`;
  }
  if (window.start != null) {
    return $localize`Showing posts saved from ${at(window.start)}:start: on.`;
  }
  if (window.end != null) {
    return $localize`Showing posts saved before ${at(window.end)}:end:.`;
  }
  return $localize`Showing the whole discussion.`;
}

/** The value of a datetime-local input, in the browser's time zone. */
export function toLocalInput(time: number | null): string {
  if (time == null) {
    return '';
  }
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Every Discussion component of the unit, in the order the unit lists its steps. */
export function listDiscussions(projectService: ProjectService): DiscussionOption[] {
  const nodeIds: string[] = projectService.getFlattenedProjectAsNodeIds?.() ?? [];
  return nodeIds.flatMap((nodeId) =>
    (projectService.getComponents?.(nodeId) ?? [])
      .filter((component: any) => component?.type === 'Discussion')
      .map((component: any) => ({
        nodeId,
        componentId: component.id,
        title: discussionTitle(projectService, nodeId, component.id)
      }))
  );
}

/**
 * The step and the component's place in it, as the grading view numbers its components: only
 * components that take student work count, so an HTML intro before the discussion does not shift it.
 */
export function discussionTitle(
  projectService: ProjectService,
  nodeId: string,
  componentId: string
): string {
  const step = projectService.getNodePositionAndTitle?.(nodeId) ?? nodeId;
  const index = (projectService.getComponents?.(nodeId) ?? [])
    .filter((component: any) => component != null && hasWork(projectService, component))
    .findIndex((component: any) => component.id === componentId);
  return index < 0 ? step : `${step} (${index + 1})`;
}

/** A component type with no registered service would throw; counting it keeps the list rendering. */
function hasWork(projectService: ProjectService, component: any): boolean {
  try {
    return projectService.componentHasWork?.(component) ?? true;
  } catch {
    return true;
  }
}

/** One entry per pair that replied either way, with its replies both ways, in first-seen order. */
export function pairWeights(
  edges: { source: number; target: number; weight: number }[]
): [number, number, number][] {
  const pairs = new Map<string, [number, number, number]>();
  for (const edge of edges) {
    const pairKey = `${Math.min(edge.source, edge.target)}-${Math.max(edge.source, edge.target)}`;
    const pair = pairs.get(pairKey);
    if (pair == null) {
      pairs.set(pairKey, [edge.source, edge.target, edge.weight]);
    } else {
      pair[2] += edge.weight;
    }
  }
  return [...pairs.values()];
}

/** Same nodes and the same weighted ties, which is all the layout reads. */
export function sameShape(a: DiscussionNetwork | null, b: DiscussionNetwork | null): boolean {
  if (a === b) {
    return true;
  }
  if (a == null || b == null || a.unit !== b.unit) {
    return false;
  }
  return (
    a.nodes.length === b.nodes.length &&
    a.edges.length === b.edges.length &&
    a.nodes.every((node, i) => node.id === b.nodes[i].id) &&
    a.edges.every(
      (edge, i) =>
        edge.source === b.edges[i].source &&
        edge.target === b.edges[i].target &&
        edge.weight === b.edges[i].weight
    )
  );
}
