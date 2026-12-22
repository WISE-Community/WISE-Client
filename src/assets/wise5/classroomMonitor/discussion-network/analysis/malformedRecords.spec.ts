import {
  DIRECT_REPLY_FIELD,
  indexPostsById,
  resolveDirectReplyTarget
} from '../../../components/discussion/domain/directReply';
import {
  AUTHOR_FIELD,
  MAX_RECORDED_AUTHORS,
  resolveAuthors
} from '../../../components/discussion/domain/authorship';
import { buildNetworkUnits } from './networkUnits';
import { threadStructure } from './timing';
import { buildAnalysisSuite } from '../export/analysisSuite';

/*
 * Stored records that the platform cannot produce but a database can hold: replies that name
 * themselves or each other, author lists longer than any team, and states saved under another
 * component type. Every reader must give them the same outcome.
 *
 *   team 10: student 101, team 20: student 102, team 30: student 103
 */
const roster = [
  { workgroupId: 10, periodId: 1, userIds: [101] },
  { workgroupId: 20, periodId: 1, userIds: [102] },
  { workgroupId: 30, periodId: 1, userIds: [103] }
];
const students = roster.map((entry) => ({
  userId: entry.userIds[0],
  workgroupId: entry.workgroupId,
  periodId: entry.periodId
}));
const options = { periodId: 1, excludeHidden: false, window: { start: null, end: null } };

function post(id: number, team: number, authors: number[], target?: number, extra: any = {}): any {
  return {
    id,
    workgroupId: team,
    periodId: 1,
    nodeId: 'n1',
    componentId: 'd1',
    componentType: 'Discussion',
    serverSaveTime: 1000 + id,
    studentData: {
      isSubmit: true,
      [AUTHOR_FIELD]: authors,
      ...(target == null ? {} : { componentStateIdReplyingTo: 1, [DIRECT_REPLY_FIELD]: target }),
      ...extra
    }
  };
}

function build(posts: any[]) {
  return buildNetworkUnits({ posts, roster, students, annotations: [] } as any, options as any);
}

describe('malformed stored records', () => {
  describe('reply targets that loop', () => {
    const loop = [post(1, 10, [101]), post(2, 20, [102], 3), post(3, 30, [103], 2)];

    it('are read one level at a time, as the shared target reading and the export read them', () => {
      const byId = indexPostsById(loop);
      expect(resolveDirectReplyTarget(loop[1], byId)).toEqual({ kind: 'resolved', post: loop[2] });
      const self = post(4, 20, [102], 4);
      expect(resolveDirectReplyTarget(self, indexPostsById([...loop, self]))).toEqual(
        jasmine.objectContaining({ kind: 'invalidTarget', reason: 'selfReference' })
      );
    });

    it('draw each reply as a tie to the post it names, but give none of them a depth', () => {
      const units = build(loop);
      expect(units.scope.replies.map((event) => event.outcome.kind)).toEqual([
        'resolved',
        'resolved'
      ]);
      expect(units.teams.edges.map((edge) => [edge.source, edge.target])).toEqual([
        [20, 30],
        [30, 20]
      ]);
      expect(units.teams.coverage.unresolved).toEqual(0);
      expect(threadStructure(units.scope).depthUnknown).toEqual(2);
    });

    it('leave a reply that answers a post inside the loop drawn, with an unknown depth', () => {
      const units = build([...loop, post(4, 10, [101], 2)]);
      const answer = units.scope.replies.find((event) => event.reply.id === 4);
      expect(answer.outcome.kind).toEqual('resolved');
      expect(units.teams.edges.map((edge) => [edge.source, edge.target])).toContain([10, 20]);
      expect(threadStructure(units.scope).depthUnknown).toEqual(3);
    });

    it('are exported as resolved, as the Discussion export reads them', () => {
      const files = buildAnalysisSuite({
        snapshot: { posts: loop, roster, students, annotations: [] } as any,
        options: options as any,
        identified: false,
        discussions: [
          {
            nodeId: 'n1',
            componentId: 'd1',
            title: '1.1: Talk',
            components: [{ nodeId: 'n1', componentId: 'd1' }]
          }
        ],
        peerGroupings: [],
        runId: 804,
        periodName: () => 'Class A',
        realLabel: (node, unit) => `${unit}-${node.id}`,
        date: new Date(Date.UTC(2026, 10, 17))
      });
      const events = files.find((file) => file.name === 'reply-events.csv').content;
      const [header, ...rows] = events.slice(1).trimEnd().split('\r\n');
      const outcome = header.split(',').indexOf('outcome');
      const reason = header.split(',').indexOf('outcome_reason');
      expect(reason).toBeGreaterThan(-1);
      expect(rows.map((row) => row.split(',')[outcome])).toEqual(['resolved', 'resolved']);
      expect(rows.map((row) => row.split(',')[reason])).toEqual(['', '']);
    });
  });

  describe('an author list longer than any team', () => {
    const many = Array.from({ length: 100 }, (_, i) => 1000 + i);

    it('is invalid rather than expanded into author pairs', () => {
      const units = build([post(1, 10, many), post(2, 10, many, 1)]);
      expect(units.students.edges).toEqual([]);
      expect(units.students.authorship.postSources.invalid).toEqual(2);
      expect(units.students.authorship.postSources.recorded).toEqual(0);
    });

    it('is still read as recorded up to the bound', () => {
      const bounded = many.slice(0, MAX_RECORDED_AUTHORS);
      expect(resolveAuthors(post(1, 10, bounded), () => []).source).toEqual('recorded');
      const over = many.slice(0, MAX_RECORDED_AUTHORS + 1);
      expect(resolveAuthors(post(1, 10, over), () => []).source).toEqual('invalid');
    });
  });

  describe('recorded authors', () => {
    it('are kept as recorded for a student who has since left the team', () => {
      const moved = post(1, 10, [555]);
      expect(resolveAuthors(moved, () => [101])).toEqual(
        jasmine.objectContaining({ userIds: [555], source: 'recorded' })
      );
    });
  });

  it('leaves out a state saved under another component type', () => {
    const disguised = { ...post(2, 20, [102], 1), componentType: 'OpenResponse' };
    const units = build([post(1, 10, [101]), disguised]);
    expect(units.scope.replies).toEqual([]);
    expect(units.teams.edges).toEqual([]);
  });
});
