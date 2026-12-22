import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { MockComponent, MockProvider } from 'ng-mocks';
import { NodeIconComponent } from '../../../../vle/node-icon/node-icon.component';
import { NodeService } from '../../../../services/nodeService';
import { NodeStatusService } from '../../../../services/nodeStatusService';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { StepSelectComponent } from './step-select.component';
import { StudentDataService } from '../../../../services/studentDataService';
import { StudentService } from '../../../../../../app/student/student.service';
import { StudentTeacherCommonServicesModule } from '../../../../../../app/student-teacher-common-services.module';
import { VLEProjectService } from '../../../../vle/vleProjectService';
import { of } from 'rxjs';
import { RunInfo } from '../../../../../../app/student/run-info';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

const mockIcon = { type: 'font', fontSet: 'material-icons', fontName: 'help', color: '#000000' };
const nodeId1 = 'node1';
const nodeStatus1 = {
  icon: mockIcon,
  isCompleted: true,
  progress: { completionPct: 100, completedItems: 1, totalItems: 1 }
};
const nodeStatus2 = {
  icon: mockIcon,
  isCompleted: false,
  progress: { completionPct: 0, completedItems: 0, totalItems: 1 }
};
let getCurrentNodeIdSpy: jasmine.Spy;

describe('StepSelectComponent', () => {
  let component: StepSelectComponent;
  let fixture: ComponentFixture<StepSelectComponent>;
  let projectService: VLEProjectService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        StepSelectComponent,
        StudentTeacherCommonServicesModule,
        MockComponent(NodeIconComponent)
      ],
      providers: [MockProvider(StudentService), provideHttpClient(withInterceptorsFromDi())]
    }).compileComponents();
  });

  beforeEach(() => {
    projectService = TestBed.inject(VLEProjectService);
    projectService.idToOrder = {
      group0: { order: 0 },
      group1: { order: 1 },
      node1: { order: 2 }
    };
    spyOn(projectService, 'nodeHasWork').and.returnValue(true);
    spyOn(projectService, 'getNodesByToNodeId').and.returnValue([]);
    spyOn(projectService, 'isGroupNode').and.callFake((id: string) => id.startsWith('group'));
    spyOn(projectService, 'getNodePositionAndTitle').and.callFake((id: string) => `Title ${id}`);
    spyOn(projectService, 'getChildNodeIdsById').and.callFake((id: string) =>
      id === 'group1' ? ['node1'] : []
    );
    spyOn(projectService, 'getParentGroupId').and.returnValue('group1');
    spyOn(projectService, 'getNode').and.callFake(
      (id: string) =>
        ({
          isGroup: () => id.startsWith('group'),
          getIcon: () => mockIcon
        }) as any
    );

    getCurrentNodeIdSpy = spyOn(TestBed.inject(StudentDataService), 'getCurrentNodeId');
    getCurrentNodeIdSpy.and.returnValue(nodeId1);
    spyOn(TestBed.inject(NodeStatusService), 'getNodeStatuses').and.returnValue({
      group0: {
        isVisible: true,
        isVisitable: true,
        progress: { completionPct: 50 },
        icon: mockIcon
      },
      group1: {
        isVisible: true,
        isVisitable: true,
        progress: { completionPct: 50, completedItems: 1, totalItems: 2 },
        icon: mockIcon
      },
      node1: nodeStatus1,
      node2: nodeStatus2
    });
    spyOn(TestBed.inject(NodeStatusService), 'getNodeStatusByNodeId').and.returnValue({
      isCompleted: true
    });
    spyOn(TestBed.inject(StudentDataService), 'getRunStatus').and.returnValue({
      runId: '1',
      periods: []
    });
    spyOn(TestBed.inject(StudentService), 'getRunInfoById').and.returnValue(
      of({ isSurvey: false } as RunInfo)
    );

    fixture = TestBed.createComponent(StepSelectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and populate groups', () => {
    expect(component).toBeTruthy();
    expect((component as any).groups.length).toBe(1);
    expect((component as any).groups[0].id).toBe('group1');
    expect((component as any).groups[0].title).toBe('Title group1');
    expect((component as any).groups[0].children.length).toBe(1);
    expect((component as any).groups[0].children[0].id).toBe('node1');
    expect((component as any).currentNodeTitle).toBe('Title node1');
  });

  it('should expand current group and focus and scroll to active step when menu opens', fakeAsync(() => {
    spyOn(component as any, 'setExpandedGroup');
    const mockButton = document.createElement('button');
    spyOn(mockButton, 'focus');
    spyOn(mockButton, 'scrollIntoView');
    spyOn(document, 'querySelector').and.returnValue(mockButton);

    (component as any).onMenuOpened();
    expect((component as any).setExpandedGroup).toHaveBeenCalled();

    tick();
    expect(document.querySelector).toHaveBeenCalledWith('.mdc-list-item--activated');
    expect(mockButton.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(mockButton.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  }));

  it('should navigate to selected node when chooseNode is called', () => {
    const nodeService = TestBed.inject(NodeService);
    spyOn(nodeService, 'setCurrentNode');
    (component as any).chooseNode('node1');
    expect(nodeService.setCurrentNode).toHaveBeenCalledWith('node1');
  });

  it('should format progress tooltip correctly', () => {
    const tooltip = (component as any).getProgressTooltip('group1');
    expect(tooltip).toBe('50% completed (1/2 steps)');
  });
});

describe('StepSelectComponent when the project is parsed again', () => {
  const project = (suffix: string) => ({
    metadata: { title: 'p' },
    startGroupId: 'group0',
    startNodeId: 'node1',
    nodes: [
      {
        id: 'group0',
        type: 'group',
        title: 'Root' + suffix,
        startId: 'group1',
        ids: ['group1'],
        transitionLogic: { transitions: [] }
      },
      {
        id: 'group1',
        type: 'group',
        title: 'Unit' + suffix,
        startId: 'node1',
        ids: ['node1', 'node2'],
        transitionLogic: { transitions: [] }
      },
      {
        id: 'node1',
        type: 'node',
        title: 'StepOne' + suffix,
        components: [],
        constraints: [],
        transitionLogic: { transitions: [] }
      },
      {
        id: 'node2',
        type: 'node',
        title: 'StepTwo' + suffix,
        components: [],
        constraints: [],
        transitionLogic: { transitions: [] }
      }
    ],
    inactiveNodes: [],
    constraints: []
  });
  let projectService: VLEProjectService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        StepSelectComponent,
        StudentTeacherCommonServicesModule,
        MockComponent(NodeIconComponent)
      ],
      providers: [
        MockProvider(StudentService),
        provideHttpClient(withInterceptorsFromDi()),
        provideNoopAnimations()
      ]
    });
    projectService = TestBed.inject(VLEProjectService);
    projectService.setProject(project('_EN'));
    spyOn(TestBed.inject(StudentDataService), 'getCurrentNodeId').and.returnValue('node1');
    const status = {
      isVisible: true,
      isVisitable: true,
      progress: { completionPct: 0, completedItems: 0, totalItems: 2 }
    };
    spyOn(TestBed.inject(NodeStatusService), 'getNodeStatuses').and.returnValue({
      group0: status,
      group1: status,
      node1: status,
      node2: status
    });
    spyOn(TestBed.inject(NodeStatusService), 'getNodeStatusByNodeId').and.returnValue({
      isCompleted: true
    } as any);
    spyOn(TestBed.inject(StudentDataService), 'getRunStatus').and.returnValue({
      runId: '1',
      periods: []
    } as any);
    spyOn(TestBed.inject(StudentService), 'getRunInfoById').and.returnValue(
      of({ isSurvey: false } as any)
    );
  });

  it('shows the new titles on the button and in the opened menu', async () => {
    const fixture = TestBed.createComponent(StepSelectComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('StepOne_EN');
    projectService.setProject(project('_ZH'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('StepOne_ZH');
    fixture.nativeElement.querySelector('button.step-select').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const menu = document.querySelector('.step-select-menu') as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.textContent).toContain('Unit_ZH');
    expect(menu.textContent).toContain('StepTwo_ZH');
    expect(menu.textContent).not.toContain('_EN');
  });

  it('stops following the project once the component is destroyed', () => {
    const fixture = TestBed.createComponent(StepSelectComponent);
    fixture.detectChanges();
    const calculateGroups = spyOn(fixture.componentInstance as any, 'calculateGroups');
    projectService.setProject(project('_A'));
    expect(calculateGroups).toHaveBeenCalledTimes(1);
    fixture.destroy();
    projectService.setProject(project('_B'));
    expect(calculateGroups).toHaveBeenCalledTimes(1);
  });
});
