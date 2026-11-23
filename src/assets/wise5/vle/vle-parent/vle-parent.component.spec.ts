import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { InitializeVLEService } from '../../services/initializeVLEService';
import { StudentDataService } from '../../services/studentDataService';
import { VLEProjectService } from '../vleProjectService';
import { VLEParentComponent } from './vle-parent.component';
import { provideHttpClient } from '@angular/common/http';
import { MockProvider, MockProviders } from 'ng-mocks';

let component: VLEParentComponent;
let fixture: ComponentFixture<VLEParentComponent>;
let initializeVLEService: InitializeVLEService;
let dataService: StudentDataService;
let projectService: VLEProjectService;
const groupId1: string = 'group1';
const nodeId1: string = 'node1';
let router: Router;
const runId1: string = '1';
describe('VLEParentComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VLEParentComponent],
      providers: [
        MockProviders(StudentDataService, VLEProjectService),
        MockProvider(InitializeVLEService, {
          initialized$: new BehaviorSubject<boolean>(false).asObservable(),
          initializePreview: (unitId: string) => Promise.resolve(),
          initializeStudent: (unitId: string) => Promise.resolve()
        }),
        provideHttpClient(),
        provideRouter([])
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(VLEParentComponent);
    component = fixture.componentInstance;
    initializeVLEService = TestBed.inject(InitializeVLEService);
    dataService = TestBed.inject(StudentDataService);
    projectService = TestBed.inject(VLEProjectService);
    router = TestBed.inject(Router);
  });
  ngOnInit();
});

function ngOnInit() {
  describe('ngOnInit()', () => {
    initialize();
    previewConstraints();
    groupNode();
    inactiveNode();
    initializeStudent();
  });
}

function initialize() {
  it('preview route should initialize preview', () => {
    setRouterUrl(`/preview/unit/${runId1}`);
    expectInitialize('initializePreview', runId1);
  });
  it('student route should initialize student', () => {
    setRouterUrl(`/student/unit/${runId1}`);
    expectInitialize('initializeStudent', runId1);
  });
}

function expectInitialize(functionName: any, runId: string): void {
  const initPreviewSpy = vi.spyOn(initializeVLEService, functionName);
  fixture.detectChanges();
  expect(initPreviewSpy).toHaveBeenCalledWith(runId);
}

function previewConstraints() {
  describe('previewConstraints', () => {
    beforeEach(() => {
      vi.spyOn(projectService, 'isNodeActive').mockReturnValue(true);
      vi.spyOn(projectService, 'isGroupNode').mockReturnValue(false);
    });
    it('should set the starting node id when constraints are enabled', () => {
      setRouterUrl(`/preview/unit/${runId1}/${nodeId1}`);
      expectSetCurrentNode(nodeId1, true);
    });
    it('should set the starting node id when constraints are disabled', () => {
      setRouterUrl(`/preview/unit/${runId1}/${nodeId1}?constraints=false`);
      expectSetCurrentNode(nodeId1, true);
    });
  });
}

function groupNode() {
  describe('when requested url is a group node', () => {
    beforeEach(() => {
      vi.spyOn(projectService, 'isNodeActive').mockReturnValue(true);
      vi.spyOn(projectService, 'isGroupNode').mockReturnValue(true);
    });
    it('should set the starting node id to group start id', () => {
      setRouterUrl(`/preview/unit/${runId1}/${groupId1}`);
      vi.spyOn(projectService, 'getGroupStartId').mockReturnValue(nodeId1);
      expectSetCurrentNode(nodeId1, true);
    });
    it('should set the starting node id to project start node id when group has no start id', () => {
      setRouterUrl(`/preview/unit/${runId1}/${groupId1}`);
      vi.spyOn(projectService, 'getGroupStartId').mockReturnValue('');
      vi.spyOn(projectService, 'getStartNodeId').mockReturnValue('node2');
      expectSetCurrentNode('node2', true);
    });
  });
}

function inactiveNode() {
  describe('when requested url is not an active node', () => {
    beforeEach(() => {
      vi.spyOn(projectService, 'isNodeActive').mockReturnValue(false);
    });
    it('should set the starting node id when there is no last NodeEntered event', () => {
      setRouterUrl(`/preview/unit/${runId1}/${nodeId1}`);
      vi.spyOn(dataService, 'getEvents').mockReturnValue([]);
      vi.spyOn(projectService, 'getStartNodeId').mockReturnValue('node2');
      expectSetCurrentNode('node2', true);
    });
    it('should set the starting node id when there is last NodeEntered event', () => {
      setRouterUrl(`/preview/unit/${runId1}/${nodeId1}`);
      vi.spyOn(dataService, 'getEvents').mockReturnValue([
        { event: 'nodeEntered', nodeId: 'node32' }
      ]);
      vi.spyOn(projectService, 'getNodeById').mockReturnValue({});
      vi.spyOn(projectService, 'isActive').mockReturnValue(true);
      expectSetCurrentNode('node32', true);
    });
  });
}

function initializeStudent() {
  it('should set the starting node id when there is no last NodeEntered event', () => {
    setRouterUrl(`/unit/${runId1}`);
    vi.spyOn(dataService, 'getEvents').mockReturnValue([]);
    vi.spyOn(projectService, 'getStartNodeId').mockReturnValue('node2');
    expectSetCurrentNode('node2', false);
  });
  it('should set the starting node id when there is last NodeEntered event', () => {
    setRouterUrl(`/unit/${runId1}`);
    vi.spyOn(dataService, 'getEvents').mockReturnValue([
      { event: 'nodeEntered', nodeId: 'node32' }
    ]);
    vi.spyOn(projectService, 'getNodeById').mockReturnValue({});
    vi.spyOn(projectService, 'isActive').mockReturnValue(true);
    expectSetCurrentNode('node32', false);
  });
}

function setRouterUrl(url: string): void {
  vi.spyOn(router, 'url', 'get').mockReturnValue(url);
}

function expectSetCurrentNode(nodeId: string, isPreview: boolean) {
  vi.spyOn(
    initializeVLEService,
    isPreview ? 'initializePreview' : 'initializeStudent'
  ).mockImplementation(() => {
    setInitialized(true);
    return Promise.resolve();
  });

  const setCurrentNodeIdSpy = vi.spyOn(
    TestBed.inject(StudentDataService),
    'setCurrentNodeByNodeId'
  );
  vi.spyOn(router, 'navigate').mockImplementation(() => {
    return Promise.resolve(true);
  });
  component.ngOnInit();
  expect(setCurrentNodeIdSpy).toHaveBeenCalledWith(nodeId);
}

function setInitialized(value: boolean): void {
  const intializedSource: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(value);
  TestBed.inject(InitializeVLEService).initialized$ = intializedSource.asObservable();
  fixture.detectChanges();
}
