import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClassroomStatusService } from '../../../services/classroomStatusService';
import { ConfigService } from '../../../services/configService';
import { NotificationService } from '../../../services/notificationService';
import { PeerGroupService } from '../../../services/peerGroupService';
import { ProjectService } from '../../../services/projectService';
import { TeacherDataService } from '../../../services/teacherDataService';
import { TeacherProjectService } from '../../../services/teacherProjectService';
import { TeacherWebSocketService } from '../../../services/teacherWebSocketService';
import { TeacherWorkService } from '../../../services/teacherWorkService';
import { PeerGroup } from '../PeerGroup';
import { PeerGroupMember } from '../PeerGroupMember';
import { PeerChatGradingComponent } from './peer-chat-grading.component';
import { of } from 'rxjs';
import { PeerGrouping } from '../../../../../app/domain/peerGrouping';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { ComponentContent } from '../../../common/ComponentContent';
import { provideHttpClient } from '@angular/common/http';

let component: PeerChatGradingComponent;
let fixture: ComponentFixture<PeerChatGradingComponent>;
const peerGroupId = 100;
const periodId = 10;
const response = 'Hello World';
const studentWorkgroupId1 = 1001;
const studentWorkgroupId2 = 1002;
const teacherWorkgroupId = 1;

const peerGroup = new PeerGroup(
  peerGroupId,
  [
    new PeerGroupMember(studentWorkgroupId1, periodId),
    new PeerGroupMember(studentWorkgroupId2, periodId)
  ],
  new PeerGrouping()
);

describe('PeerChatGradingComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentTeacherCommonServicesModule, PeerChatGradingComponent],
      providers: [
        ClassroomStatusService,
        PeerGroupService,
        TeacherDataService,
        TeacherProjectService,
        TeacherWebSocketService,
        TeacherWorkService,
        provideHttpClient()
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(PeerChatGradingComponent);
    vi.spyOn(TestBed.inject(ProjectService), 'getComponent').mockReturnValue(
      {} as ComponentContent
    );
    vi.spyOn(TestBed.inject(ConfigService), 'getRunId').mockReturnValue(1);
    vi.spyOn(TestBed.inject(ConfigService), 'getWorkgroupId').mockReturnValue(100);
    vi.spyOn(TestBed.inject(ConfigService), 'getTeacherWorkgroupIds').mockReturnValue([
      teacherWorkgroupId
    ]);
    vi.spyOn(TestBed.inject(ConfigService), 'isTeacherWorkgroupId').mockImplementation(
      (workgroupId: number) => {
        return workgroupId === teacherWorkgroupId;
      }
    );
    vi.spyOn(TestBed.inject(TeacherDataService), 'getCurrentPeriodId').mockReturnValue(10);
    vi.spyOn(TestBed.inject(PeerGroupService), 'retrievePeerGroup').mockImplementation(() => {
      return of(peerGroup);
    });
    vi.spyOn(TestBed.inject(NotificationService), 'saveNotificationToServer').mockImplementation(
      () => {
        return Promise.resolve();
      }
    );
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  submitTeacherResponse();
});

function submitTeacherResponse() {
  it('submit teacher response', () => {
    const saveWorkSpy = vi
      .spyOn(TestBed.inject(TeacherWorkService), 'saveWork')
      .mockReturnValue(of());
    component.submitTeacherResponse(response);
    expect(saveWorkSpy).toHaveBeenCalledWith(
      expect.objectContaining({ studentData: { response: response } })
    );
  });
}
