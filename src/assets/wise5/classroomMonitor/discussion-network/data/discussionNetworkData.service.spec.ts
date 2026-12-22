import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { decompressFromEncodedURIComponent } from 'lz-string';
import { ConfigService } from '../../../services/configService';
import { PeerGroupService } from '../../../services/peerGroupService';
import {
  DiscussionNetworkDataService,
  DiscussionSnapshot,
  getDiscussionComponentRefs,
  mergeIntoSnapshot
} from './discussionNetworkData.service';

const URL = '/api/teacher/data';

describe('DiscussionNetworkDataService', () => {
  let http: HttpTestingController;
  let service: DiscussionNetworkDataService;

  beforeEach(() => {
    const configService = jasmine.createSpyObj('ConfigService', [
      'getConfigParam',
      'getRunId',
      'getClassmateUserInfos'
    ]);
    configService.getConfigParam.withArgs('teacherDataURL').and.returnValue(URL);
    configService.getRunId.and.returnValue(802);
    configService.getClassmateUserInfos.and.returnValue([
      { workgroupId: 10, periodId: 1, users: [{ id: 5, name: 'not copied' }, { name: 'no id' }] },
      { periodId: 1, users: [{ id: 7 }] },
      { periodId: 2, users: [{ id: 8 }, { id: 9 }] }
    ]);
    TestBed.configureTestingModule({
      providers: [
        DiscussionNetworkDataService,
        PeerGroupService,
        { provide: ConfigService, useValue: configService },
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(DiscussionNetworkDataService);
  });

  afterEach(() => http.verify());

  it('loads the posts of the given components, every hiding flag in the run, the teams and every student', () => {
    let snapshot: DiscussionSnapshot;
    const components = [
      { nodeId: 'node1', componentId: 'discussion' },
      { nodeId: 'node2', componentId: 'imported' }
    ];
    service.loadSnapshot(components).subscribe((value) => (snapshot = value));

    const work = http.expectOne(
      (request) => request.url === URL && request.params.get('getStudentWork') === 'true'
    );
    expect(work.request.params.get('runId')).toEqual('802');
    expect(work.request.params.get('getAnnotations')).toEqual('false');
    expect(
      JSON.parse(decompressFromEncodedURIComponent(work.request.params.get('components')))
    ).toEqual(components);
    const flags = http.expectOne(
      (request) => request.url === URL && request.params.get('getAnnotations') === 'true'
    );
    expect(flags.request.params.get('annotationType')).toEqual('inappropriateFlag');
    expect(flags.request.params.get('getStudentWork')).toEqual('false');

    work.flush({ studentWorkList: [{ id: 1 }] });
    expect(snapshot).toBeUndefined();
    flags.flush({ annotations: [{ id: 2 }] });
    expect(snapshot).toEqual({
      posts: [{ id: 1 }],
      annotations: [{ id: 2 }],
      roster: [{ workgroupId: 10, periodId: 1, userIds: [5] }],
      students: [
        { userId: 5, periodId: 1, workgroupId: 10 },
        { userId: 7, periodId: 1, workgroupId: null },
        { userId: 8, periodId: 2, workgroupId: null },
        { userId: 9, periodId: 2, workgroupId: null }
      ]
    });
    expect(JSON.stringify(snapshot)).not.toContain('not copied');
  });

  it('fails as a whole when either request fails', () => {
    let failed = false;
    let snapshot: DiscussionSnapshot;
    service.loadSnapshot([{ nodeId: 'node1', componentId: 'discussion' }]).subscribe({
      next: (value) => (snapshot = value),
      error: () => (failed = true)
    });
    http
      .expectOne((request) => request.params.get('getStudentWork') === 'true')
      .flush({ studentWorkList: [] });
    http
      .expectOne((request) => request.params.get('getAnnotations') === 'true')
      .flush('', { status: 500, statusText: 'Server Error' });
    expect(failed).toBeTrue();
    expect(snapshot).toBeUndefined();
  });

  it("reads today's peer groups of an activity from the teacher endpoint", () => {
    let groups: Map<number, number | null>;
    service.loadPeerGroups('pairs').subscribe((value) => (groups = value));
    http.expectOne('/api/teacher/peer-group-info/802/pairs').flush({
      peerGroups: [
        {
          id: 31,
          periodId: 1,
          members: [
            { id: 10, periodId: 1 },
            { id: 11, periodId: 1 }
          ]
        },
        {
          id: 32,
          periodId: 1,
          members: [
            { id: 12, periodId: 1 },
            { id: 11, periodId: 1 }
          ]
        }
      ],
      workgroupsNotInPeerGroup: [{ id: 13, periodId: 1 }]
    });
    expect([...groups.entries()].sort((a, b) => a[0] - b[0])).toEqual([
      [10, 31],
      [11, null],
      [12, 32]
    ]);
  });
});

describe('mergeIntoSnapshot', () => {
  const empty = { posts: [], annotations: [], roster: [], students: [] };
  const post = (id: number, nodeId: string, componentId: string) => ({
    id,
    workgroupId: 10,
    periodId: 1,
    nodeId,
    componentId,
    studentData: { isSubmit: true }
  });

  it('adds only the posts of the components the snapshot was loaded for', () => {
    const merged = mergeIntoSnapshot(
      empty,
      [post(1, 'node1', 'a'), post(2, 'node2', 'b')],
      [],
      [{ nodeId: 'node1', componentId: 'a' }]
    );
    expect(merged.posts.map((p) => p.id)).toEqual([1]);
  });

  it('still asks for a full load for a post it cannot place', () => {
    expect(
      mergeIntoSnapshot(empty, [{ id: 3 }], [], [{ nodeId: 'node1', componentId: 'a' }])
    ).toBeNull();
  });
});

describe('getDiscussionComponentRefs', () => {
  it('is the Discussion followed by the components it imports posts from', () => {
    expect(
      getDiscussionComponentRefs('node1', 'discussion', {
        connectedComponents: [
          { nodeId: 'node2', componentId: 'other', type: 'importWork' },
          { componentId: 'sameStep', type: 'importWork' }
        ]
      })
    ).toEqual([
      { nodeId: 'node1', componentId: 'discussion' },
      { nodeId: 'node2', componentId: 'other' },
      { nodeId: 'node1', componentId: 'sameStep' }
    ]);
  });
});
