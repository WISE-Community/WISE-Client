import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClassroomMonitorTestingModule } from './classroom-monitor-testing.module';
import { ClassroomMonitorComponent } from './classroom-monitor.component';
import { provideRouter } from '@angular/router';
import { NotebookService } from '../services/notebookService';
import { TeacherProjectService } from '../services/teacherProjectService';
import { TopBarComponent } from './classroomMonitorComponents/shared/top-bar/top-bar.component';
import { MainMenuComponent } from '../common/main-menu/main-menu.component';
import { WorkgroupService } from '../../../app/services/workgroup.service';
import { ConfigService } from '../services/configService';
import { TeacherDataService } from '../services/teacherDataService';
import { NodeService } from '../services/nodeService';
import { TeacherNodeService } from '../services/teacherNodeService';

let component: ClassroomMonitorComponent;
let fixture: ComponentFixture<ClassroomMonitorComponent>;
describe('ClassroomMonitorComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ClassroomMonitorComponent,
        ClassroomMonitorTestingModule,
        MainMenuComponent,
        TopBarComponent
      ],
      providers: [
        provideRouter([]),
        WorkgroupService,
        { provide: NodeService, useClass: TeacherNodeService }
      ]
    }).compileComponents();
    const notebookService = TestBed.inject(NotebookService);
    vi.spyOn(notebookService, 'isNotebookEnabled').mockReturnValue(true);
    vi.spyOn(notebookService, 'getTeacherNotebookConfig').mockReturnValue({});
    const projectService = TestBed.inject(TeacherProjectService);
    vi.spyOn(projectService, 'getAchievements').mockReturnValue({});
    const configService = TestBed.inject(ConfigService);
    vi.spyOn(configService, 'getPermissions').mockReturnValue({
      canViewStudentNames: true,
      canGradeStudentWork: true,
      canAuthorProject: true
    });
    vi.spyOn(configService, 'getMyUserInfo').mockReturnValue({
      userIds: [1],
      firstName: 'wise',
      lastName: 'panda',
      username: 'wisepanda'
    });
    vi.spyOn(TestBed.inject(TeacherDataService), 'getCurrentPeriod').mockReturnValue({
      periodId: 1
    });
    vi.spyOn(TestBed.inject(TeacherDataService), 'getPeriods').mockReturnValue([{ periodId: 1 }]);
    fixture = TestBed.createComponent(ClassroomMonitorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
