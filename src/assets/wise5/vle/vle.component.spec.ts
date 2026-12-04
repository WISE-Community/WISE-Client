import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigService } from '../services/configService';
import { NotebookService } from '../services/notebookService';
import { VLEProjectService } from './vleProjectService';
import { VLEComponent } from './vle.component';
import { StudentDataService } from '../services/studentDataService';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { InitializeVLEService } from '../services/initializeVLEService';
import { StudentTeacherCommonServicesModule } from '../../../app/student-teacher-common-services.module';
import { PauseScreenService } from '../services/pauseScreenService';
import { StudentNotificationService } from '../services/studentNotificationService';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { StudentService } from '../../../app/student/student.service';

let component: VLEComponent;
let fixture: ComponentFixture<VLEComponent>;
const node1Id: string = 'node1';
let saveVLEEventSpy: Mock;

describe('VLEComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BrowserAnimationsModule, VLEComponent, StudentTeacherCommonServicesModule],
      providers: [
        InitializeVLEService,
        PauseScreenService,
        provideRouter([]),
        StudentNotificationService,
        StudentService,
        VLEProjectService,
        provideHttpClient(withInterceptorsFromDi())
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    const vleProjectService = TestBed.inject(VLEProjectService);
    vi.spyOn(vleProjectService, 'getProjectScript').mockReturnValue(null);
    const notebookService = TestBed.inject(NotebookService);
    vi.spyOn(notebookService, 'isNotebookEnabled').mockReturnValue(false);
    const configService = TestBed.inject(ConfigService);
    vi.spyOn(configService, 'isEndedAndLocked').mockReturnValue(false);
    const studentDataService = TestBed.inject(StudentDataService);
    vi.spyOn(studentDataService, 'getCurrentNode').mockReturnValue({ id: node1Id });
    vi.spyOn(studentDataService, 'getCurrentNodeId').mockReturnValue(node1Id);
    saveVLEEventSpy = vi.spyOn(studentDataService, 'saveVLEEvent');
    saveVLEEventSpy.mockImplementation(() => {
      return new Promise(() => {});
    });
    fixture = TestBed.createComponent(VLEComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
