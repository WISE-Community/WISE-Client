import type { Mock } from 'vitest';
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
let getCurrentNodeIdSpy: Mock;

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
    vi.spyOn(projectService, 'nodeHasWork').mockReturnValue(true);
    vi.spyOn(projectService, 'getNodesByToNodeId').mockReturnValue([]);
    vi.spyOn(projectService, 'isGroupNode').mockImplementation((id: string) =>
      id.startsWith('group')
    );
    vi.spyOn(projectService, 'getNodePositionAndTitle').mockImplementation(
      (id: string) => `Title ${id}`
    );
    vi.spyOn(projectService, 'getChildNodeIdsById').mockImplementation((id: string) =>
      id === 'group1' ? ['node1'] : []
    );
    vi.spyOn(projectService, 'getParentGroupId').mockReturnValue('group1');
    vi.spyOn(projectService, 'getNode').mockImplementation(
      (id: string) =>
        ({
          isGroup: () => id.startsWith('group'),
          getIcon: () => mockIcon
        }) as any
    );

    getCurrentNodeIdSpy = vi.spyOn(TestBed.inject(StudentDataService), 'getCurrentNodeId');
    getCurrentNodeIdSpy.mockReturnValue(nodeId1);
    vi.spyOn(TestBed.inject(NodeStatusService), 'getNodeStatuses').mockReturnValue({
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
    vi.spyOn(TestBed.inject(NodeStatusService), 'getNodeStatusByNodeId').mockReturnValue({
      isCompleted: true
    });
    vi.spyOn(TestBed.inject(StudentDataService), 'getRunStatus').mockReturnValue({
      runId: '1',
      periods: []
    });
    vi.spyOn(TestBed.inject(StudentService), 'getRunInfoById').mockReturnValue(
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
    vi.spyOn(component as any, 'setExpandedGroup');
    const mockButton = document.createElement('button');
    vi.spyOn(mockButton, 'focus');
    vi.spyOn(mockButton, 'scrollIntoView');
    vi.spyOn(document, 'querySelector').mockReturnValue(mockButton);

    (component as any).onMenuOpened();
    expect((component as any).setExpandedGroup).toHaveBeenCalled();

    tick();
    expect(document.querySelector).toHaveBeenCalledWith('.mdc-list-item--activated');
    expect(mockButton.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(mockButton.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  }));

  it('should navigate to selected node when chooseNode is called', () => {
    const nodeService = TestBed.inject(NodeService);
    vi.spyOn(nodeService, 'setCurrentNode');
    (component as any).chooseNode('node1');
    expect(nodeService.setCurrentNode).toHaveBeenCalledWith('node1');
  });

  it('should format progress tooltip correctly', () => {
    const tooltip = (component as any).getProgressTooltip('group1');
    expect(tooltip).toBe('50% completed (1/2 steps)');
  });
});
