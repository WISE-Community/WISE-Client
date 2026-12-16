import type { Mock } from 'vitest';
import { ComponentFixture, fakeAsync, TestBed } from '@angular/core/testing';
import { ConfigService } from '../../../services/configService';
import { NotificationService } from '../../../services/notificationService';
import { PeerGroupService } from '../../../services/peerGroupService';
import { ProjectService } from '../../../services/projectService';
import { StudentDataService } from '../../../services/studentDataService';
import { StudentWebSocketService } from '../../../services/studentWebSocketService';
import { PeerGroup } from '../PeerGroup';
import { PeerChatStudentComponent } from './peer-chat-student.component';
import { PeerGroupMember } from '../PeerGroupMember';
import { of } from 'rxjs';
import { PeerGrouping } from '../../../../../app/domain/peerGrouping';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { FeedbackRule } from '../../common/feedbackRule/FeedbackRule';
import { PeerChatComponent } from '../PeerChatComponent';
import { provideHttpClient } from '@angular/common/http';

let component: PeerChatStudentComponent;
const componentId = 'component1';
let fixture: ComponentFixture<PeerChatStudentComponent>;
const nodeId = 'node1';
const peerGroupId = 100;
const periodId = 10;
const response1 = 'Hello World';
const response2 = 'Hello World 2';
let retrievePeerGroupSpy: Mock;
const studentWorkgroupId1 = 1001;
const studentWorkgroupId2 = 1002;
const studentWorkgroupId3 = 1003;
const teacherWorkgroupId = 1;

const componentContent = {
  id: componentId,
  type: 'PeerChat',
  prompt: 'You were paired together based on your responses.',
  showSaveButton: false,
  showSubmitButton: false,
  logic: [
    {
      name: 'maximizeSimilarIdeas',
      nodeId: 'node8',
      componentId: 'vau6ihimfk'
    }
  ],
  logicThresholdCount: 0,
  logicThresholdPercent: 0,
  maxMembershipCount: 2
};

class ComponentState {
  nodeId: string;
  componentId: string;
  peerGroupId: number;
  studentData: {
    response: string;
  };
  workgroupId: number;

  constructor(
    nodeId: string,
    componentId: string,
    peerGroupId: number,
    workgroupId: number,
    response: string
  ) {
    this.nodeId = nodeId;
    this.componentId = componentId;
    this.peerGroupId = peerGroupId;
    this.studentData = { response: response };
    this.workgroupId = workgroupId;
  }
}

const componentState1 = new ComponentState(
  nodeId,
  componentId,
  peerGroupId,
  studentWorkgroupId1,
  response1
);

const componentState2 = new ComponentState(
  nodeId,
  componentId,
  peerGroupId,
  studentWorkgroupId2,
  response2
);

const peerGroup = new PeerGroup(
  peerGroupId,
  [
    new PeerGroupMember(studentWorkgroupId1, periodId),
    new PeerGroupMember(studentWorkgroupId2, periodId)
  ],
  new PeerGrouping()
);
describe('PeerChatStudentComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StudentTeacherCommonServicesModule, PeerChatStudentComponent],
      providers: [provideHttpClient()]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(PeerChatStudentComponent);
    const configService = TestBed.inject(ConfigService);
    vi.spyOn(configService, 'getWorkgroupId').mockReturnValue(studentWorkgroupId1);
    vi.spyOn(configService, 'getTeacherWorkgroupIds').mockReturnValue([teacherWorkgroupId]);
    vi.spyOn(configService, 'isTeacherWorkgroupId').mockImplementation((workgroupId: number) => {
      return workgroupId === teacherWorkgroupId;
    });
    vi.spyOn(TestBed.inject(ProjectService), 'getThemeSettings').mockReturnValue({});
    retrievePeerGroupSpy = vi.spyOn(TestBed.inject(PeerGroupService), 'retrievePeerGroup');
    retrievePeerGroupSpy.mockImplementation(() => {
      return of(peerGroup);
    });
    vi.spyOn(TestBed.inject(PeerGroupService), 'retrievePeerGroupWork').mockReturnValue(
      of([componentState1, componentState2])
    );
    vi.spyOn(TestBed.inject(PeerGroupService), 'retrievePeerGroupAnnotations').mockReturnValue(
      of([])
    );
    component = fixture.componentInstance;
    component.component = new PeerChatComponent(componentContent, nodeId);
    component.workgroupId = studentWorkgroupId1;
    component.peerGroup = peerGroup;
    vi.spyOn(component, 'subscribeToSubscriptions').mockImplementation(() => {});
    vi.spyOn(component, 'isNotebookEnabled').mockReturnValue(false);
    vi.spyOn(component, 'studentDataChanged').mockImplementation(() => {});
    fixture.detectChanges();
  });

  ngOnInit();
  addPeerChatMessage();
  submitStudentResponse();
  createComponentState();
});

function ngOnInit() {
  it('should initialize peer chat group and peer chat messages', fakeAsync(() => {
    expect(component.peerGroup).toEqual(peerGroup);
    expect(component.peerChatMessages.length).toEqual(2);
    expect(component.peerChatMessages[0].text).toEqual(response1);
    expect(component.peerChatMessages[1].text).toEqual(response2);
  }));
}

function addPeerChatMessage() {
  it(`should receive student work for the Peer Chat component and add it to peer chat
      messages`, () => {
    component.peerChatMessages = [];
    TestBed.inject(StudentDataService).broadcastStudentWorkReceived(componentState2);
    expect(component.peerChatMessages.length).toEqual(1);
    expect(component.peerChatMessages[0].text).toEqual(response2);
  });

  it(`should receive student work for the Peer Chat component and not add it to peer chat
      messages`, () => {
    component.peerChatMessages = [];
    TestBed.inject(StudentDataService).broadcastStudentWorkReceived(componentState1);
    expect(component.peerChatMessages.length).toEqual(0);
  });
}

function submitStudentResponse() {
  it('should submit student response', () => {
    component.peerChatMessages = [];
    component.submitStudentResponse(response1);
    expect(component.peerChatMessages.length).toEqual(1);
    expect(component.peerChatMessages[0].text).toEqual(response1);
  });
}

function createComponentState() {
  createComponentState_WithoutDynamicPrompt_ShouldCreateComponentState();
  createComponentState_WithDynamicPrompt_ShouldCreateComponentState();
}

function createComponentState_WithoutDynamicPrompt_ShouldCreateComponentState() {
  it('should create component state when component does not have dynamic prompt', () => {
    component.peerChatWorkgroupIds = [
      studentWorkgroupId1,
      studentWorkgroupId2,
      studentWorkgroupId3
    ];
    const sendMessageToClassmateSpy = vi.spyOn(
      TestBed.inject(StudentWebSocketService),
      'sendStudentWorkToClassmate'
    );
    const saveNotificationToServerSpy = vi.spyOn(
      TestBed.inject(NotificationService),
      'saveNotificationToServer'
    );
    component.createComponentState('submit').then(() => {
      expect(sendMessageToClassmateSpy).toHaveBeenCalledTimes(2);
      expect(saveNotificationToServerSpy).toHaveBeenCalledTimes(2);
    });
  });
}

function createComponentState_WithDynamicPrompt_ShouldCreateComponentState() {
  it('should create component state when component has dynamic prompt', () => {
    vi.spyOn(
      TestBed.inject(StudentWebSocketService),
      'sendStudentWorkToClassmate'
    ).mockImplementation(() => {});
    vi.spyOn(TestBed.inject(NotificationService), 'saveNotificationToServer').mockImplementation(
      () => {
        return Promise.resolve({});
      }
    );
    const dynamicPrompt = new FeedbackRule({
      id: 'abcde12345',
      expression: '2',
      prompt: 'You got idea 2'
    });
    component.dynamicPrompt = dynamicPrompt;
    component.createComponentState('save').then((componentState) => {
      expect(componentState.studentData.dynamicPrompt).toEqual(dynamicPrompt);
    });
  });
}
