import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ExportStudentWorkComponent } from './export-student-work.component';
import { ClassroomMonitorTestingModule } from '../../classroom-monitor-testing.module';
import { DataExportService } from '../../../services/dataExportService';
import { provideRouter } from '@angular/router';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { ConfigService } from '../../../services/configService';

let configService: ConfigService;
let teacherProjectService: TeacherProjectService;
const group0 = {
  id: 'group0',
  type: 'group',
  title: 'Master',
  startId: '',
  ids: []
};
describe('ExportStudentWorkComponent', () => {
  let component: ExportStudentWorkComponent;
  let fixture: ComponentFixture<ExportStudentWorkComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClassroomMonitorTestingModule, ExportStudentWorkComponent],
      providers: [DataExportService, provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(ExportStudentWorkComponent);
    component = fixture.componentInstance;
    configService = TestBed.inject(ConfigService);
    vi.spyOn(configService, 'getPermissions').mockReturnValue({
      canAuthorProject: true,
      canGradeStudentWork: true,
      canViewStudentNames: true
    });
    teacherProjectService = TestBed.inject(TeacherProjectService);
    vi.spyOn(teacherProjectService, 'getNodeOrderOfProject').mockReturnValue({
      idToOrder: {},
      nodes: [group0]
    });
    teacherProjectService.project = {
      inactiveNodes: [],
      metadata: {
        title: 'Test Project'
      },
      startGroupId: 'group0',
      startNodeId: 'group0',
      nodes: [group0]
    };
    teacherProjectService.idToNode['group0'] = group0;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
