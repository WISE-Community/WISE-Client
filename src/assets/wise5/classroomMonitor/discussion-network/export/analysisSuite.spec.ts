import { WHOLE_DISCUSSION } from '../analysis/timeWindow';
import { DiscussionSnapshot } from '../data/discussionNetworkData.service';
import { buildAnalysisSuite, SuiteFile, SuiteInput } from './analysisSuite';

const post = (
  id: number,
  workgroupId: number,
  authors: number[],
  time: number,
  reply: { root: number; direct?: number } = null,
  componentId = 'discussion'
) => ({
  id,
  workgroupId,
  periodId: 1,
  nodeId: 'node1',
  componentId,
  serverSaveTime: time,
  studentData: {
    isSubmit: true,
    authorUserIds: authors,
    ...(reply == null
      ? {}
      : {
          componentStateIdReplyingTo: reply.root,
          ...(reply.direct == null ? {} : { directReplyToComponentStateId: reply.direct })
        })
  }
});

// Team 10 is students 5 and 7, team 11 is student 6. Post 20 is in another Discussion that this one
// shows, and arrives twice.
const imported = post(20, 11, [6], 500, null, 'other');
const snapshot: DiscussionSnapshot = {
  posts: [
    post(1, 10, [5, 7], 1000),
    post(2, 11, [6], 2000, { root: 1, direct: 1 }),
    post(3, 10, [5], 3000, { root: 1, direct: 2 }),
    post(4, 10, [7], 4000, { root: 1, direct: 3 }),
    post(5, 11, [6], 5000, { root: 1 }),
    imported,
    post(6, 10, [5], 6000, { root: 20, direct: 20 }),
    post(21, 10, [7], 7000, { root: 20, direct: 20 }, 'other'),
    { ...imported }
  ],
  annotations: [],
  roster: [
    { workgroupId: 10, periodId: 1, userIds: [5, 7] },
    { workgroupId: 11, periodId: 1, userIds: [6] }
  ],
  students: [
    { userId: 5, periodId: 1, workgroupId: 10 },
    { userId: 7, periodId: 1, workgroupId: 10 },
    { userId: 6, periodId: 1, workgroupId: 11 }
  ]
};

function suite(overrides: Partial<SuiteInput> = {}): Map<string, string> {
  const files: SuiteFile[] = buildAnalysisSuite({
    snapshot,
    options: { periodId: -1, excludeHidden: false, window: WHOLE_DISCUSSION },
    identified: false,
    discussions: [
      {
        nodeId: 'node1',
        componentId: 'discussion',
        title: '1.1: Talk',
        components: [
          { nodeId: 'node1', componentId: 'discussion' },
          { nodeId: 'node1', componentId: 'other' }
        ]
      },
      {
        nodeId: 'node1',
        componentId: 'other',
        title: '1.1: Talk',
        components: [{ nodeId: 'node1', componentId: 'other' }]
      }
    ],
    peerGroupings: [],
    runId: 804,
    periodName: () => 'Class A',
    realLabel: (node, unit) => `${unit}-${node.id}`,
    date: new Date(Date.UTC(2026, 10, 16)),
    ...overrides
  });
  return new Map(files.map((file) => [file.name, file.content]));
}

/** No cell in these files holds a comma, a quote or a line break. */
function table(csv: string): Record<string, string>[] {
  expect(csv.startsWith('\ufeff')).toBeTrue();
  const [header, ...rows] = csv.slice(1).trimEnd().split('\r\n');
  const names = header.split(',');
  return rows.map((row) => {
    const cells = row.split(',');
    expect(cells.length).toEqual(names.length);
    return Object.fromEntries(names.map((name, index) => [name, cells[index]]));
  });
}

describe('buildAnalysisSuite', () => {
  it('writes every file of the export once', () => {
    expect([...suite().keys()]).toEqual([
      'reply-events.csv',
      'pair-contributions.csv',
      'team-nodes.csv',
      'student-nodes.csv',
      'networks.csv',
      'ei-index.csv',
      'peer-groups.csv',
      'team-static.gexf',
      'team-dynamic.gexf',
      'student-static.gexf',
      'student-dynamic.gexf',
      'metadata.json'
    ]);
  });

  it('lists every reply once, whatever became of it, with the edges it gave in each unit', () => {
    const events = table(suite().get('reply-events.csv'));
    expect(events.map((row) => row.reply_post)).toEqual(['2', '3', '4', '5', '6', '8']);
    const byPost = new Map(events.map((row) => [row.reply_post, row]));
    expect(byPost.get('2')).toEqual(
      jasmine.objectContaining({
        target_post: '1',
        target_recorded: 'true',
        time_utc: new Date(2000).toISOString(),
        period: 'Class A',
        outcome: 'resolved',
        reply_team: 'S002',
        target_team: 'S001',
        reply_students: 'P002',
        reply_author_source: 'recorded',
        target_students: 'P001 P003',
        within_team: 'false',
        team_edge: 'true',
        student_edges: '2'
      })
    );
    // A reply between two members of one team is drawn only in the student network.
    expect(byPost.get('4')).toEqual(
      jasmine.objectContaining({ within_team: 'true', team_edge: 'false', student_edges: '1' })
    );
    // A reply that recorded no target answers the top-level post of its thread.
    expect(byPost.get('5')).toEqual(
      jasmine.objectContaining({
        target_post: '1',
        thread_root_post: '1',
        target_recorded: 'false',
        outcome: 'resolved',
        target_team: 'S001',
        within_team: 'false',
        team_edge: 'true',
        student_edges: '2'
      })
    );
  });

  it("keeps each event's own component and the combined Discussions that show it", () => {
    const byPost = new Map(
      table(suite().get('reply-events.csv')).map((row) => [row.reply_post, row])
    );
    expect(byPost.get('6')).toEqual(
      jasmine.objectContaining({
        target_post: '7',
        reply_component_id: 'discussion',
        target_component_id: 'other',
        discussions: 'node1/discussion'
      })
    );
    expect(byPost.get('8')).toEqual(
      jasmine.objectContaining({
        reply_component_id: 'other',
        discussions: 'node1/discussion node1/other'
      })
    );
  });

  it('gives one row per share of a student edge, whose shares add up to the drawn replies', () => {
    const files = suite();
    const pairs = table(files.get('pair-contributions.csv'));
    expect(pairs.map((row) => [row.reply_post, row.source, row.target, row.share_weight])).toEqual([
      ['2', 'P002', 'P001', '0.5'],
      ['2', 'P002', 'P003', '0.5'],
      ['3', 'P001', 'P002', '1'],
      ['4', 'P003', 'P001', '1'],
      ['5', 'P002', 'P001', '0.5'],
      ['5', 'P002', 'P003', '0.5'],
      ['6', 'P001', 'P002', '1'],
      ['8', 'P003', 'P002', '1']
    ]);
    expect(pairs.every((row) => row.full_weight === '1')).toBeTrue();
    expect(pairs.find((row) => row.reply_post === '4').within_team).toEqual('true');
    const drawn = table(files.get('networks.csv')).find((row) => row.unit === 'student').counted;
    const shares = pairs.reduce((total, row) => total + Number(row.share_weight), 0);
    expect(shares).toEqual(Number(drawn));
    expect(drawn).toEqual('6');
  });

  it('uses the same node ids and pseudonyms in the tables and the GEXF files', () => {
    const files = suite();
    for (const unit of ['team', 'student']) {
      const nodes = table(files.get(`${unit}-nodes.csv`));
      for (const gexf of [`${unit}-static.gexf`, `${unit}-dynamic.gexf`]) {
        const drawn = [...files.get(gexf).matchAll(/<node id="(n\d+)" label="([^"]+)">/g)].map(
          (match) => [match[1], match[2]]
        );
        expect(drawn).toEqual(nodes.map((row) => [row.gexf_id, row.pseudonym]));
      }
    }
    const teams = table(files.get('team-nodes.csv'));
    expect(teams.map((row) => [row.pseudonym, row.members_today, row.weighted_out_degree])).toEqual(
      [
        ['S001', '2', '3'],
        ['S002', '1', '2']
      ]
    );
    const students = table(files.get('student-nodes.csv'));
    expect(students.map((row) => [row.pseudonym, row.weighted_in_degree])).toEqual([
      ['P001', '2'],
      ['P002', '3'],
      ['P003', '1']
    ]);
  });

  it('writes the whole-network figures of both units, for comparing classes', () => {
    const rows = table(suite().get('networks.csv'));
    expect(rows.map((row) => [row.unit, row.run_id, row.period, row.nodes, row.edges])).toEqual([
      ['team', '804', 'all', '2', '2'],
      ['student', '804', 'all', '3', '5']
    ]);
    expect(Number(rows[0].density)).toEqual(1);
    expect(Number(rows[1].density)).toBeCloseTo(5 / 6, 12);
    expect(rows[0].discussions).toEqual('node1/discussion node1/other');
    expect(rows[0].within_team).toEqual('');
    expect(rows[1].within_team).toEqual('1');
    expect([rows[0].replies, rows[0].with_recorded_target]).toEqual(['6', '5']);
    expect(rows[1].triad_210).toEqual('1');
  });

  it('leaves modularity and the hub and authority scores empty over more than one period', () => {
    const otherPeriod = { periodId: 2 };
    const twoPeriods: DiscussionSnapshot = {
      ...snapshot,
      posts: [
        ...snapshot.posts,
        { ...post(30, 30, [8], 1000), ...otherPeriod },
        { ...post(31, 31, [9], 2000, { root: 30, direct: 30 }), ...otherPeriod }
      ],
      roster: [
        ...snapshot.roster,
        { workgroupId: 30, periodId: 2, userIds: [8] },
        { workgroupId: 31, periodId: 2, userIds: [9] }
      ],
      students: [
        ...snapshot.students,
        { userId: 8, periodId: 2, workgroupId: 30 },
        { userId: 9, periodId: 2, workgroupId: 31 }
      ]
    };
    const files = suite({ snapshot: twoPeriods });
    expect(
      table(files.get('networks.csv')).map((row) => [
        row.unit,
        row.multi_period,
        row.modularity,
        row.hits_status
      ])
    ).toEqual([
      ['team', 'true', '', 'multi_period'],
      ['student', 'true', '', 'multi_period']
    ]);
    for (const unit of ['team', 'student']) {
      const nodes = table(files.get(`${unit}-nodes.csv`));
      expect(nodes.every((row) => row.hub === '' && row.authority === '')).toBeTrue();
    }
  });

  it('counts a post that two combined Discussions show only once', () => {
    const teams = table(suite().get('team-nodes.csv'));
    // Team 11 submitted posts 2, 5 and 20; the second copy of 20 is not a fourth.
    expect(teams.find((row) => row.pseudonym === 'S002').posts).toEqual('3');
  });

  it('writes only the replies in the time range, keeping every node', () => {
    const files = suite({
      options: { periodId: -1, excludeHidden: false, window: { start: 3500, end: null } }
    });
    expect(table(files.get('reply-events.csv')).map((row) => row.reply_post)).toEqual([
      '4',
      '5',
      '6',
      '8'
    ]);
    expect(table(files.get('student-nodes.csv')).length).toEqual(3);
    expect(table(files.get('networks.csv'))[0].window_start_utc).toEqual(
      new Date(3500).toISOString()
    );
    const metadata = JSON.parse(files.get('metadata.json'));
    expect(metadata.filters.window.startUtc).toEqual(new Date(3500).toISOString());
    expect(metadata.filters.window.endIncluded).toBeFalse();
  });

  it('writes no workgroup, user or post id unless the teacher asks for them', () => {
    const files = suite();
    const allowed = [
      'gexf_id',
      'reply_node_id',
      'target_node_id',
      'reply_component_id',
      'target_component_id',
      'run_id'
    ];
    for (const [name, content] of files) {
      if (name.endsWith('.csv')) {
        const header = content.slice(1).split('\r\n')[0].split(',');
        expect(header.filter((column) => column.endsWith('_id') && !allowed.includes(column)))
          .withContext(name)
          .toEqual([]);
      }
      if (name.endsWith('.gexf')) {
        expect(content).not.toContain('workgroupId');
        expect(content).not.toContain('userId');
      }
    }
    expect(files.get('team-nodes.csv')).not.toContain('team-10');
  });

  it('adds the real ids and names when the export is identified', () => {
    const files = suite({ identified: true });
    const event = table(files.get('reply-events.csv')).find((row) => row.reply_post === '2');
    expect(event).toEqual(
      jasmine.objectContaining({
        reply_post_id: '2',
        target_post_id: '1',
        reply_workgroup_id: '11',
        target_workgroup_id: '10',
        reply_user_ids: '6',
        target_user_ids: '5 7'
      })
    );
    const pair = table(files.get('pair-contributions.csv')).find((row) => row.reply_post === '8');
    expect([pair.reply_post_id, pair.target_post_id, pair.source_user_id]).toEqual([
      '21',
      '20',
      '7'
    ]);
    const team = table(files.get('team-nodes.csv'))[0];
    expect([team.pseudonym, team.label, team.workgroup_id]).toEqual(['S001', 'team-10', '10']);
    expect(files.get('student-static.gexf')).toContain('label="student-5"');
  });

  it('describes the export for a program and lists every file in it', () => {
    const files = suite();
    const metadata = JSON.parse(files.get('metadata.json'));
    expect(metadata.files.map((file: any) => file.name)).toEqual([...files.keys()]);
    expect(metadata.runId).toEqual(804);
    expect(metadata.unitsSame).toBeFalse();
    expect(metadata.identified).toBeFalse();
    expect(metadata.discussions.map((d: any) => d.componentId)).toEqual(['discussion', 'other']);
    expect(metadata.units.team.coverage.counted).toEqual(5);
    expect(metadata.units.student.authorship.withinTeam).toEqual(1);
    expect(files.get('team-static.gexf')).toContain('Discussions combined: 2');
  });
  it('says how each unit treated every reply, so the events add up to the coverage', () => {
    const files = suite();
    const events = table(files.get('reply-events.csv'));
    const outcomes = (column: string) =>
      Object.fromEntries(
        [...new Set(events.map((row) => row[column]))].map((value) => [
          value,
          events.filter((row) => row[column] === value).length
        ])
      );
    expect(outcomes('team_outcome')).toEqual({ counted: 5, own_team: 1 });
    expect(outcomes('student_outcome')).toEqual({ counted: 6 });
    const [team, student] = table(files.get('networks.csv'));
    expect([team.counted, team.self_replies]).toEqual(['5', '1']);
    expect([student.counted, student.self_replies]).toEqual(['6', '0']);
  });

  it('tells apart the replies the student network leaves out', () => {
    const unknown = {
      ...snapshot,
      posts: [
        ...snapshot.posts,
        // No recorded authors, and team 12 has no one-member roster entry to infer from.
        {
          ...post(30, 12, [], 8000, { root: 1, direct: 1 }),
          studentData: {
            isSubmit: true,
            componentStateIdReplyingTo: 1,
            directReplyToComponentStateId: 1
          }
        },
        post(31, 11, [6], 9000, { root: 1, direct: 30 }),
        // Student 6 answering their own post.
        post(32, 11, [6], 9500, { root: 1, direct: 2 })
      ]
    };
    const events = table(suite({ snapshot: unknown }).get('reply-events.csv'));
    const of = (number: string) => events.find((row) => row.reply_post === number);
    expect(of('9').student_outcome).toEqual('replier_unknown');
    expect(of('10').student_outcome).toEqual('target_unknown');
    expect(of('10').team_outcome).toEqual('counted');
    expect([of('11').team_outcome, of('11').student_outcome]).toEqual([
      'own_team',
      'own_authors_only'
    ]);
  });

  it("links each student to today's team and keys every node table on the pseudonym", () => {
    const files = suite();
    const students = table(files.get('student-nodes.csv'));
    expect(students.map((row) => [row.pseudonym, row.team_today])).toEqual([
      ['P001', 'S001'],
      ['P002', 'S002'],
      ['P003', 'S001']
    ]);
    for (const name of ['team-nodes.csv', 'student-nodes.csv']) {
      expect(files.get(name).slice(1).startsWith('pseudonym,gexf_id,')).toBeTrue();
    }
    const pairs = table(files.get('pair-contributions.csv'));
    const known = new Set(students.map((row) => row.pseudonym));
    expect(pairs.every((row) => known.has(row.source) && known.has(row.target))).toBeTrue();
  });

  it('computes the E-I index of both units over each peer grouping, or says it could not', () => {
    const files = suite({
      peerGroupings: [
        {
          tag: 'pairs',
          name: 'Pairs',
          groupOf: new Map([
            [10, 1],
            [11, 2]
          ])
        },
        { tag: 'lost', name: 'Lost', groupOf: null }
      ]
    });
    const rows = table(files.get('ei-index.csv'));
    expect(rows.map((row) => [row.unit, row.grouping_tag, row.status, row.ei_index])).toEqual([
      ['team', 'pairs', 'computed', '1'],
      ['team', 'lost', 'groups_not_loaded', ''],
      ['student', 'pairs', 'computed', '0.6'],
      ['student', 'lost', 'groups_not_loaded', '']
    ]);
    expect(table(suite().get('ei-index.csv'))).toEqual([]);
  });

  it('describes every column of every table in the metadata', () => {
    const files = suite({ identified: true });
    const metadata = JSON.parse(files.get('metadata.json'));
    for (const file of metadata.files.filter((f: any) => f.name.endsWith('.csv'))) {
      const header = files.get(file.name).slice(1).split('\r\n')[0].split(',');
      expect(Object.keys(file.columns)).withContext(file.name).toEqual(header);
    }
    expect(metadata.analysisVersion).toEqual(2);
    expect(metadata.filters.excludeHidden).toBeFalse();
    expect(metadata.filters.untimedPosts.count).toEqual(0);
    const network = table(files.get('networks.csv'))[0];
    expect(network.exclude_hidden).toEqual('false');
    expect(network.exported_at_utc).toEqual(new Date(Date.UTC(2026, 10, 16)).toISOString());
  });
  it('gives the time and thread of the answered post, for latency and thread analysis', () => {
    const events = table(suite().get('reply-events.csv'));
    const of = (number: string) => events.find((row) => row.reply_post === number);
    expect([of('2').target_time_utc, of('2').thread_root_post]).toEqual([
      new Date(1000).toISOString(),
      '1'
    ]);
    // Post 21 answers post 20, numbered 7, which is its thread's root.
    expect([of('8').target_post, of('8').thread_root_post, of('8').target_time_utc]).toEqual([
      '7',
      '7',
      new Date(500).toISOString()
    ]);
    // Post 3 answers post 2 in the thread that post 1 started.
    expect([of('3').target_post, of('3').thread_root_post]).toEqual(['2', '1']);
    expect(of('1')).toBeUndefined();
  });

  it('writes each share unrounded, so the shares of a reply add up exactly', () => {
    // Students 5 and 7 answer a post by 5 and 6: pairs 5-6, 7-5 and 7-6, a third each.
    const files = suite({
      snapshot: {
        ...snapshot,
        posts: [
          ...snapshot.posts,
          post(60, 11, [5, 6], 8000),
          post(61, 10, [5, 7], 8100, { root: 60, direct: 60 })
        ]
      }
    });
    const thirds = table(files.get('pair-contributions.csv')).filter(
      (row) => row.reply_post === '10'
    );
    expect(thirds.map((row) => [row.source, row.target, row.share_weight])).toEqual([
      ['P001', 'P002', String(1 / 3)],
      ['P003', 'P001', String(1 / 3)],
      ['P003', 'P002', String(1 / 3)]
    ]);
  });

  it('places a team and a student that moved in the period of their posts', () => {
    const moved: DiscussionSnapshot = {
      ...snapshot,
      roster: [snapshot.roster[0], { ...snapshot.roster[1], periodId: 2 }],
      students: [
        snapshot.students[0],
        snapshot.students[1],
        { ...snapshot.students[2], periodId: 2 }
      ]
    };
    const files = suite({ snapshot: moved, periodName: (id) => `Class ${id}` });
    const team = table(files.get('team-nodes.csv')).find((row) => row.pseudonym === 'S002');
    expect([team.period, team.period_today, team.period_conflict]).toEqual([
      'Class 1',
      'Class 2',
      'false'
    ]);
    const student = table(files.get('student-nodes.csv')).find((row) => row.pseudonym === 'P002');
    expect([student.period, student.period_today]).toEqual(['Class 1', 'Class 2']);
    const [teams, students] = table(files.get('networks.csv'));
    expect([teams.multi_period, teams.period_conflicts, teams.density]).toEqual([
      'false',
      '0',
      '1'
    ]);
    expect(Number(students.density)).toBeCloseTo(5 / 6, 12);
    expect(files.get('team-static.gexf')).toContain('each node is in the period of');
    expect(files.get('team-static.gexf')).not.toContain(
      'more than one period, hidden posts included'
    );
  });

  it('withholds the figures that need one period per node when a node posted in two', () => {
    const conflict: DiscussionSnapshot = {
      ...snapshot,
      posts: [...snapshot.posts, { ...post(70, 11, [6], 9000), periodId: 2 }],
      roster: [snapshot.roster[0], { ...snapshot.roster[1], periodId: 2 }],
      students: [
        snapshot.students[0],
        snapshot.students[1],
        { ...snapshot.students[2], periodId: 2 }
      ]
    };
    const files = suite({ snapshot: conflict, periodName: (id) => `Class ${id}` });
    const team = table(files.get('team-nodes.csv')).find((row) => row.pseudonym === 'S002');
    expect([team.period, team.period_conflict]).toEqual(['Class 2', 'true']);
    for (const row of table(files.get('networks.csv'))) {
      expect(row.period_conflicts).withContext(row.unit).toEqual('1');
      const withheld = [
        'density',
        'global_efficiency',
        'in_centralization',
        'out_centralization',
        'dyads_mutual',
        'dyads_null',
        'triad_003',
        'triad_300'
      ];
      expect(withheld.map((column) => row[column]))
        .withContext(row.unit)
        .toEqual(withheld.map(() => ''));
      expect(row.edges).not.toEqual('');
    }
    const metadata = JSON.parse(files.get('metadata.json'));
    expect(metadata.nodePeriods).toContain('1 team and 1 student nodes here');
    expect(files.get('student-static.gexf')).toContain(
      '1 nodes wrote posts in more than one period'
    );
  });

  it('counts the censuses within each period only', () => {
    // Team 12 and its student 8 are in period 2 and wrote nothing.
    const files = suite({
      snapshot: {
        ...snapshot,
        roster: [...snapshot.roster, { workgroupId: 12, periodId: 2, userIds: [8] }],
        students: [...snapshot.students, { userId: 8, periodId: 2, workgroupId: 12 }]
      }
    });
    const [team, student] = table(files.get('networks.csv'));
    expect([team.multi_period, team.period_conflicts, team.density]).toEqual(['true', '0', '1']);
    // The one pair in period 1 replied both ways; no pair or triple spans the two periods.
    expect([team.dyads_mutual, team.dyads_asymmetric, team.dyads_null]).toEqual(['1', '0', '0']);
    expect(['003', '102', '300'].map((type) => team[`triad_${type}`])).toEqual(['0', '0', '0']);
    // Students 5, 6 and 7 are the only triple within one period.
    const triads = Object.keys(student)
      .filter((column) => column.startsWith('triad_'))
      .reduce((total, column) => total + Number(student[column]), 0);
    expect(triads).toEqual(1);
    expect(
      Number(student.dyads_mutual) + Number(student.dyads_asymmetric) + Number(student.dyads_null)
    ).toEqual(3);
  });

  it('can count only the authors the students chose', () => {
    // Team 11 has one member, so this post with no author field is credited to student 6.
    const inferred: DiscussionSnapshot = {
      ...snapshot,
      posts: [
        ...snapshot.posts,
        {
          ...post(80, 11, [], 9000),
          studentData: {
            isSubmit: true,
            componentStateIdReplyingTo: 1,
            directReplyToComponentStateId: 1
          }
        }
      ]
    };
    const event = (files: Map<string, string>) =>
      table(files.get('reply-events.csv')).find((row) => row.reply_post === '9');
    const counted = suite({ snapshot: inferred });
    expect([event(counted).reply_students, event(counted).student_outcome]).toEqual([
      'P002',
      'counted'
    ]);
    expect(table(counted.get('networks.csv'))[1].recorded_authors_only).toEqual('false');
    const options = {
      periodId: -1,
      excludeHidden: false,
      window: WHOLE_DISCUSSION,
      recordedAuthorsOnly: true
    };
    const recorded = suite({ snapshot: inferred, options });
    expect([
      event(recorded).reply_author_source,
      event(recorded).reply_students,
      event(recorded).student_outcome
    ]).toEqual(['inferred', '', 'replier_unknown']);
    // The team network does not depend on who wrote a post.
    expect(event(recorded).team_outcome).toEqual('counted');
    const [team, student] = table(recorded.get('networks.csv'));
    expect([team.recorded_authors_only, student.recorded_authors_only]).toEqual(['true', 'true']);
    expect(student.replier_unknown).toEqual('1');
    const metadata = JSON.parse(recorded.get('metadata.json'));
    expect(metadata.filters.recordedAuthorsOnly).toBeTrue();
    expect(metadata.authorship).toContain('recorded authors only');
    expect(recorded.get('student-static.gexf')).toContain('Only these recorded authors count');
    expect(counted.get('student-static.gexf')).not.toContain('Only these recorded authors count');
  });

  it('can keep only the nodes active in the time range', () => {
    // Team 12 and its student 8 are on the class list and never posted.
    const idle: DiscussionSnapshot = {
      ...snapshot,
      roster: [...snapshot.roster, { workgroupId: 12, periodId: 1, userIds: [8] }],
      students: [...snapshot.students, { userId: 8, periodId: 1, workgroupId: 12 }]
    };
    const range = { start: 3500, end: null };
    const nodes = (files: Map<string, string>) =>
      table(files.get('networks.csv')).map((row) => [row.nodes, row.active_only]);
    const options = (window: any, active: boolean) => ({
      snapshot: idle,
      options: { periodId: -1, excludeHidden: false, window, activeOnly: active }
    });
    expect(nodes(suite(options(range, false)))).toEqual([
      ['3', 'false'],
      ['4', 'false']
    ]);
    const active = suite(options(range, true));
    expect(nodes(active)).toEqual([
      ['2', 'true'],
      ['3', 'true']
    ]);
    expect(table(active.get('team-nodes.csv')).map((row) => row.pseudonym)).toEqual([
      'S001',
      'S002'
    ]);
    const metadata = JSON.parse(active.get('metadata.json'));
    expect(metadata.filters.activeOnly).toBeTrue();
    expect(metadata.filters.window.rule).toContain(
      'Only the nodes that posted in the window, or were answered'
    );
    expect(active.get('team-dynamic.gexf')).toContain(
      'Only the nodes that posted in the window, or were answered'
    );
    // Without a range there is nothing to narrow, as the view does it.
    expect(nodes(suite(options(WHOLE_DISCUSSION, true)))).toEqual([
      ['3', 'false'],
      ['4', 'false']
    ]);
  });

  it("lists each team's peer group, numbered within its grouping", () => {
    const peerGroupings = [
      {
        tag: 'pairs',
        name: 'Pairs',
        groupOf: new Map([
          [10, 900],
          [11, 300]
        ])
      },
      { tag: 'some', name: 'Some', groupOf: new Map([[10, 41]]) },
      { tag: 'lost', name: 'Lost', groupOf: null }
    ];
    const rows = table(suite({ peerGroupings }).get('peer-groups.csv'));
    expect(rows.map((row) => [row.grouping_tag, row.team, row.group])).toEqual([
      ['pairs', 'S001', '2'],
      ['pairs', 'S002', '1'],
      ['some', 'S001', '1'],
      ['some', 'S002', '']
    ]);
    expect(rows[0].peer_group_id).toBeUndefined();
    const identified = table(suite({ peerGroupings, identified: true }).get('peer-groups.csv'));
    expect(identified.map((row) => row.peer_group_id)).toEqual(['900', '300', '41', '']);
  });

  it('lists the team a student is in today when it is not a team node, so E-I can be recomputed', () => {
    // Student 6 posted in team 11 in period 1 and is now alone in team 12 in period 2.
    const moved: DiscussionSnapshot = {
      ...snapshot,
      roster: [
        { workgroupId: 10, periodId: 1, userIds: [5, 7] },
        { workgroupId: 11, periodId: 1, userIds: [] },
        { workgroupId: 12, periodId: 2, userIds: [6] }
      ],
      students: [
        { userId: 5, periodId: 1, workgroupId: 10 },
        { userId: 7, periodId: 1, workgroupId: 10 },
        { userId: 6, periodId: 2, workgroupId: 12 }
      ]
    };
    const files = suite({
      snapshot: moved,
      options: { periodId: 1, excludeHidden: false, window: WHOLE_DISCUSSION },
      peerGroupings: [
        {
          tag: 'g',
          name: 'G',
          groupOf: new Map([
            [10, 1],
            [11, 1],
            [12, 2]
          ])
        }
      ]
    });
    expect(table(files.get('team-nodes.csv')).map((row) => row.pseudonym)).toEqual([
      'S001',
      'S002'
    ]);
    const student6 = table(files.get('student-nodes.csv')).find((row) => row.team_today === 'S003');
    expect(student6).toBeDefined();
    expect(table(files.get('peer-groups.csv')).map((row) => [row.team, row.group])).toEqual([
      ['S001', '1'],
      ['S002', '1'],
      ['S003', '2']
    ]);
  });

  it('exports a range in which no one was active, with only active nodes kept', () => {
    const files = suite({
      options: {
        periodId: -1,
        excludeHidden: false,
        window: { start: 100000, end: null },
        activeOnly: true
      }
    });
    expect(table(files.get('team-nodes.csv'))).toEqual([]);
    expect(table(files.get('student-nodes.csv'))).toEqual([]);
    expect(table(files.get('networks.csv')).map((row) => [row.nodes, row.density])).toEqual([
      ['0', ''],
      ['0', '']
    ]);
    expect(files.get('team-dynamic.gexf')).toContain('<nodes');
  });

  it('says whether the HITS scores were given, and with what parameters', () => {
    const files = suite();
    const metadata = JSON.parse(files.get('metadata.json'));
    const rows = table(files.get('networks.csv'));
    expect(rows.map((row) => row.hits_status)).toEqual([
      metadata.methods.hits.status.team,
      metadata.methods.hits.status.student
    ]);
    for (const row of rows) {
      expect(['ok', 'no_edges', 'not_unique', 'not_converged', 'multi_period']).toContain(
        row.hits_status
      );
      const hubs = table(files.get(`${row.unit}-nodes.csv`)).map((node) => node.hub);
      expect(hubs.every((hub) => (hub !== '') === (row.hits_status === 'ok')))
        .withContext(row.unit)
        .toBeTrue();
    }
    expect(metadata.methods.hits.maxIterations).toBeGreaterThan(0);
    expect(metadata.methods.communities.seed).toEqual(20261115);
  });

  it('counts posts with no save time and leaves the members of a team that left empty', () => {
    const files = suite({
      snapshot: {
        ...snapshot,
        posts: [...snapshot.posts, { ...post(40, 13, [9], 0, { root: 1, direct: 1 }) }]
      }
    });
    const metadata = JSON.parse(files.get('metadata.json'));
    expect(metadata.filters.untimedPosts.count).toEqual(1);
    expect(metadata.filters.untimedPosts.treatment).toContain('counted');
    const event = table(files.get('reply-events.csv')).find((row) => row.reply_post === '9');
    expect(event.time_utc).toEqual('');
    const departed = table(files.get('team-nodes.csv')).find((row) => row.departed === 'true');
    expect([departed.pseudonym, departed.members_today]).toEqual(['S003', '']);
    const student = table(files.get('student-nodes.csv')).find((row) => row.departed === 'true');
    expect(student.team_today).toEqual('');
  });
});
