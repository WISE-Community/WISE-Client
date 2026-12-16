import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockComponent, MockProvider } from 'ng-mocks';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { StepSelectComponent } from '../stepSelect/step-select.component';
import { StepToolsComponent } from './step-tools.component';
import { StudentDataService } from '../../../../services/studentDataService';
import { StudentService } from '../../../../../../app/student/student.service';
import { StudentTeacherCommonServicesModule } from '../../../../../../app/student-teacher-common-services.module';
import { VLEProjectService } from '../../../../vle/vleProjectService';
import { of } from 'rxjs';
import { RunInfo } from '../../../../../../app/student/run-info';

const nodeId1 = 'node1';
let getCurrentNodeIdSpy: Mock;

describe('StepToolsComponent', () => {
  let component: StepToolsComponent;
  let fixture: ComponentFixture<StepToolsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        StepToolsComponent,
        StudentTeacherCommonServicesModule,
        MockComponent(StepSelectComponent)
      ],
      providers: [MockProvider(StudentService), provideHttpClient(withInterceptorsFromDi())]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(StepToolsComponent);
    getCurrentNodeIdSpy = vi.spyOn(TestBed.inject(StudentDataService), 'getCurrentNodeId');
    getCurrentNodeIdSpy.mockReturnValue(nodeId1);
    const projectService = TestBed.inject(VLEProjectService);
    vi.spyOn(projectService, 'nodeHasWork').mockReturnValue(true);
    vi.spyOn(projectService, 'getNodesByToNodeId').mockReturnValue([]);
    vi.spyOn(TestBed.inject(StudentDataService), 'getRunStatus').mockReturnValue({
      runId: '1',
      periods: []
    });
    vi.spyOn(TestBed.inject(StudentService), 'getRunInfoById').mockReturnValue(
      of({ isSurvey: false } as RunInfo)
    );
    component = fixture.componentInstance;
    component.notebookConfig = {
      itemTypes: {
        note: {
          enabled: true,
          label: {
            link: 'note'
          }
        }
      }
    };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
