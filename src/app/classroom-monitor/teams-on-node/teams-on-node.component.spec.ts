import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TeamsOnNodeComponent } from './teams-on-node.component';
import { ClassroomStatusService } from '../../../assets/wise5/services/classroomStatusService';
import { ConfigService } from '../../../assets/wise5/services/configService';
import { ProjectService } from '../../../assets/wise5/services/projectService';
import { Subject } from 'rxjs';

describe('TeamsOnNodeComponent', () => {
  let component: TeamsOnNodeComponent;
  let fixture: ComponentFixture<TeamsOnNodeComponent>;
  let classroomStatusService: MockedObject<ClassroomStatusService>;
  let configService: MockedObject<ConfigService>;
  let projectService: MockedObject<ProjectService>;
  let studentStatusReceivedSubject: Subject<void>;

  const nodeId = 'node1';
  const stepNodeId = 'node2';
  const lessonNodeId = 'group1';
  const periodId = 1;
  const periodName = 'Period 1';

  const createMockWorkgroup = (workgroupId: number) => ({
    workgroupId,
    periodId
  });

  beforeEach(async () => {
    studentStatusReceivedSubject = new Subject<void>();
    const classroomStatusServiceSpy = {
      getWorkgroupsOnNode: vi.fn().mockName('ClassroomStatusService.getWorkgroupsOnNode')
    };
    classroomStatusServiceSpy.studentStatusReceived$ = studentStatusReceivedSubject.asObservable();
    const configServiceSpy = {
      getPermissions: vi.fn().mockName('ConfigService.getPermissions'),
      getDisplayUsernamesByWorkgroupId: vi
        .fn()
        .mockName('ConfigService.getDisplayUsernamesByWorkgroupId')
    };
    const projectServiceSpy = {
      isApplicationNode: vi.fn().mockName('ProjectService.isApplicationNode')
    };

    await TestBed.configureTestingModule({
      imports: [TeamsOnNodeComponent],
      providers: [
        { provide: ClassroomStatusService, useValue: classroomStatusServiceSpy },
        { provide: ConfigService, useValue: configServiceSpy },
        { provide: ProjectService, useValue: projectServiceSpy }
      ]
    }).compileComponents();

    classroomStatusService = TestBed.inject(
      ClassroomStatusService
    ) as MockedObject<ClassroomStatusService>;
    configService = TestBed.inject(ConfigService) as MockedObject<ConfigService>;
    projectService = TestBed.inject(ProjectService) as MockedObject<ProjectService>;

    fixture = TestBed.createComponent(TeamsOnNodeComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('studentStatusReceived$', () => {
    it('should react to studentStatusReceived$ and update workgroupsOnNode', () => {
      classroomStatusService.getWorkgroupsOnNode.mockReturnValue([]);
      projectService.isApplicationNode.mockReturnValue(true);
      configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);

      fixture.componentRef.setInput('nodeId', nodeId);
      fixture.componentRef.setInput('period', { periodId, periodName });
      fixture.detectChanges();

      expect(component['workgroupsOnNode']()).toEqual([]);

      const updatedWorkgroups = [createMockWorkgroup(1)];
      classroomStatusService.getWorkgroupsOnNode.mockReturnValue(updatedWorkgroups);
      studentStatusReceivedSubject.next();
      fixture.detectChanges();

      expect(component['workgroupsOnNode']()).toEqual(updatedWorkgroups);
    });
  });

  describe('computed values', () => {
    describe('workgroups on node', () => {
      it('should get workgroups on node for the specified period', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        projectService.isApplicationNode.mockReturnValue(true);
        configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);

        fixture.componentRef.setInput('nodeId', nodeId);
        fixture.componentRef.setInput('period', { periodId, periodName });
        fixture.detectChanges();

        expect(classroomStatusService.getWorkgroupsOnNode).toHaveBeenCalledWith(nodeId, periodId);
        expect(component['workgroupsOnNode']()).toEqual(workgroups);
      });
    });

    describe('tooltip text for step', () => {
      beforeEach(() => {
        fixture.componentRef.setInput('nodeId', stepNodeId);
        projectService.isApplicationNode.mockReturnValue(true);
        configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);
      });

      it('should create tooltip text for single team on step in specific period', () => {
        const workgroups = [createMockWorkgroup(1)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId, periodName });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('1 team on this step:');
      });

      it('should create tooltip text for multiple teams on step in specific period', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2), createMockWorkgroup(3)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId, periodName });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('3 teams on this step:');
      });

      it('should create tooltip text for single team on step in all periods', () => {
        const workgroups = [createMockWorkgroup(1)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId: -1, periodName: 'All Periods' });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('1 team on this step:');
      });

      it('should create tooltip text for multiple teams on step in all periods', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId: -1, periodName: 'All Periods' });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('2 teams on this step:');
      });
    });

    describe('tooltip text for lesson', () => {
      beforeEach(() => {
        fixture.componentRef.setInput('nodeId', lessonNodeId);
        projectService.isApplicationNode.mockReturnValue(false);
        configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);
      });

      it('should create tooltip text for single team on lesson in specific period', () => {
        const workgroups = [createMockWorkgroup(1)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId, periodName });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('1 team on this lesson:');
      });

      it('should create tooltip text for multiple teams on lesson in specific period', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId, periodName });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('2 teams on this lesson:');
      });

      it('should create tooltip text for single team on lesson in all periods', () => {
        const workgroups = [createMockWorkgroup(1)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId: -1, periodName: 'All Periods' });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('1 team on this lesson:');
      });

      it('should create tooltip text for multiple teams on lesson in all periods', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2), createMockWorkgroup(3)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        fixture.componentRef.setInput('period', { periodId: -1, periodName: 'All Periods' });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('3 teams on this lesson:');
      });
    });

    describe('tooltip text with student names', () => {
      beforeEach(() => {
        fixture.componentRef.setInput('nodeId', stepNodeId);
        fixture.componentRef.setInput('period', { periodId, periodName });
        projectService.isApplicationNode.mockReturnValue(true);
        configService.getPermissions.mockReturnValue({ canViewStudentNames: true } as any);
      });

      it('should append student names to tooltip when permission is granted', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        configService.getDisplayUsernamesByWorkgroupId.mockImplementation((workgroupId: number) => {
          if (workgroupId === 1) return 'Alice, Bob';
          if (workgroupId === 2) return 'Charlie, David';
          return '';
        });
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe(
          '2 teams on this step:\nAlice, Bob\nCharlie, David\n'
        );
      });

      it('should not append student names when permission is not granted', () => {
        const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2)];
        classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
        configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);
        fixture.detectChanges();

        expect(component['tooltipText']()).toBe('2 teams on this step:');
        expect(configService.getDisplayUsernamesByWorkgroupId).not.toHaveBeenCalled();
      });
    });
  });

  describe('template rendering', () => {
    it('should display workgroup count when there are workgroups on node', () => {
      const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2), createMockWorkgroup(3)];
      classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
      projectService.isApplicationNode.mockReturnValue(true);
      configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);

      fixture.componentRef.setInput('nodeId', nodeId);
      fixture.componentRef.setInput('period', { periodId, periodName });
      fixture.detectChanges();

      const countElement = fixture.nativeElement.querySelector('div');
      expect(countElement).toBeTruthy();
      expect(countElement.textContent.trim()).toContain('3');
    });

    it('should not display anything when there are no workgroups on node', () => {
      classroomStatusService.getWorkgroupsOnNode.mockReturnValue([]);
      projectService.isApplicationNode.mockReturnValue(true);
      configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);

      fixture.componentRef.setInput('nodeId', nodeId);
      fixture.componentRef.setInput('period', { periodId, periodName });
      fixture.detectChanges();

      const countElement = fixture.nativeElement.querySelector('div');
      expect(countElement).toBeFalsy();
    });

    it('should display mat-icon with person icon', () => {
      const workgroups = [createMockWorkgroup(1)];
      classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
      projectService.isApplicationNode.mockReturnValue(true);
      configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);

      fixture.componentRef.setInput('nodeId', nodeId);
      fixture.componentRef.setInput('period', { periodId, periodName });
      fixture.detectChanges();

      const iconElement = fixture.nativeElement.querySelector('mat-icon');
      expect(iconElement).toBeTruthy();
      expect(iconElement.textContent.trim()).toBe('person');
    });

    it('should set tooltip text for mat-icon', () => {
      const workgroups = [createMockWorkgroup(1), createMockWorkgroup(2)];
      classroomStatusService.getWorkgroupsOnNode.mockReturnValue(workgroups);
      projectService.isApplicationNode.mockReturnValue(true);
      configService.getPermissions.mockReturnValue({ canViewStudentNames: false } as any);

      fixture.componentRef.setInput('nodeId', stepNodeId);
      fixture.componentRef.setInput('period', { periodId, periodName });
      fixture.detectChanges();

      expect(component['tooltipText']()).toBe('2 teams on this step:');
    });
  });
});
