import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { of } from 'rxjs';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { Component } from '../../../common/Component';
import { ComponentContent } from '../../../common/ComponentContent';
import { ConfigService } from '../../../services/configService';
import { NotificationService } from '../../../services/notificationService';
import { ProjectService } from '../../../services/projectService';
import { DiscussionService } from '../discussionService';
import { DiscussionStudent } from './discussion-student.component';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { MockComponents } from 'ng-mocks';
import { ComponentHeaderComponent } from '../../../directives/component-header/component-header.component';
import { ClassResponse } from '../class-response/class-response.component';
import { ComponentAnnotationsComponent } from '../../../directives/componentAnnotations/component-annotations.component';
import { StudentDataService } from '../../../services/studentDataService';
import { DIRECT_REPLY_FIELD } from '../domain/directReply';
import { AUTHOR_FIELD } from '../domain/authorship';

let component: DiscussionStudent;
const componentId = 'component1';
let componentState1: any;
let componentState2: any;
let fixture: ComponentFixture<DiscussionStudent>;
const nodeId = 'node1';
let saveNotificationToServerSpy;
describe('DiscussionStudentComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        DiscussionStudent,
        StudentTeacherCommonServicesModule,
        MockComponents(ClassResponse, ComponentAnnotationsComponent, ComponentHeaderComponent)
      ],
      providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting()]
    });
    fixture = TestBed.createComponent(DiscussionStudent);
    spyOn(TestBed.inject(ProjectService), 'isSpaceExists').and.returnValue(false);
    spyOn(TestBed.inject(ConfigService), 'getUserIdsStringByWorkgroupId').and.returnValue('1');
    saveNotificationToServerSpy = spyOn(
      TestBed.inject(NotificationService),
      'saveNotificationToServer'
    ).and.callFake((notification: any): Promise<any> => {
      return Promise.resolve({});
    });
    component = fixture.componentInstance;
    const componentContent = {
      id: componentId,
      prompt: 'Post your favorite ice cream flavor.'
    } as ComponentContent;
    component.component = new Component(componentContent, nodeId);
    spyOn(component, 'subscribeToSubscriptions').and.callFake(() => {});
    spyOn(component, 'broadcastDoneRenderingComponent').and.callFake(() => {});
    spyOn(component, 'isAddToNotebookEnabled').and.callFake(() => {
      return true;
    });
    spyOn(component, 'isNotebookEnabled').and.returnValue(false);
    spyOn(component, 'registerNotebookItemChosenListener').and.callFake(() => {});
    spyOn(component, 'studentDataChanged').and.callFake(() => {});
    fixture.detectChanges();
    componentState1 = createComponentStateObject(1, 10, 'Hello');
    componentState2 = createComponentStateObject(2, 11, 'World', true, 1);
  });

  addClassResponse();
  addResponseToResponsesMap();
  clearComponentValues();
  createComponentState();
  disableComponentIfNecessary();
  getClassmateResponses();
  handleSubmitButtonClicked();
  authors();
  isConnectedComponentImportWorkMode();
  isConnectedComponentShowWorkMode();
  sendPostToStudentsInThread();
  sendPostToThreadCreator();
  sendPostToThreadRepliers();
  setClassResponses();
  configRetrieved();
});

function createComponentStateObject(
  id: number,
  workgroupId: number,
  response: string,
  isSubmit: boolean = true,
  componentStateIdReplyingTo: number = null
): any {
  return {
    id: id,
    replies: [],
    studentData: {
      componentStateIdReplyingTo: componentStateIdReplyingTo,
      isSubmit: isSubmit,
      response: response
    },
    workgroupId: workgroupId
  };
}

function addResponseToResponsesMap() {
  describe('addResponseToResponsesMap', () => {
    it('should add response to responses map', () => {
      const responsesMap = {};
      component.addResponseToResponsesMap(responsesMap, componentState1);
      component.addResponseToResponsesMap(responsesMap, componentState2);
      expect(responsesMap[1]).toEqual(componentState1);
      expect(responsesMap[2]).toEqual(componentState2);
      expect(responsesMap[1].replies).toEqual([componentState2]);
    });
  });
}

function addClassResponse() {
  describe('addClassResponse', () => {
    it('should add class response', () => {
      const componentState = createComponentStateObject(1, 10, 'Hello');
      component.addClassResponse(componentState);
      expect(component.classResponses).toEqual([componentState]);
      expect(component.topLevelResponses.all).toEqual([componentState]);
      expect(component.topLevelResponses.col1).toEqual([]);
      expect(component.topLevelResponses.col2).toEqual([componentState]);
    });
  });
}

function setClassResponses() {
  describe('setClassResponses', () => {
    it('should set class responses', () => {
      const componentStates = [componentState1, componentState2];
      component.setClassResponses(componentStates);
      expect(component.classResponses).toEqual(componentStates);
      expect(component.responsesMap[1]).toEqual(componentState1);
      expect(component.responsesMap[2]).toEqual(componentState2);
      expect(component.topLevelResponses.all).toEqual([componentState1]);
      expect(component.topLevelResponses.col1).toEqual([]);
      expect(component.topLevelResponses.col2).toEqual([componentState1]);
      expect(component.retrievedClassmateResponses).toEqual(true);
    });
  });
}

function clearComponentValues() {
  describe('clearComponentValues', () => {
    it('should clear component values', () => {
      component.studentResponse = 'Hello';
      component.newResponse = 'World';
      component.attachments = ['image.png'];
      component.componentStateIdReplyingTo = 1;
      component.directReplyToComponentStateId = 2;
      component.clearComponentValues();
      expect(component.studentResponse).toEqual('');
      expect(component.newResponse).toEqual('');
      expect(component.attachments).toEqual([]);
      expect(component.componentStateIdReplyingTo).toEqual(null);
      expect(component.directReplyToComponentStateId).toEqual(null);
    });
  });
}

function createComponentState() {
  describe('createComponentState', () => {
    it('should create component state', waitForAsync(() => {
      const response = 'Hello';
      component.studentResponse = response;
      component.createComponentState('save').then((componentState: any) => {
        expect(componentState.componentId).toEqual(componentId);
        expect(componentState.nodeId).toEqual(nodeId);
        expect(componentState.studentData.response).toEqual(response);
      });
    }));
  });
}

function handleSubmitButtonClicked() {
  describe('handleSubmitButtonClicked', () => {
    beforeEach(() => {
      spyOn(TestBed.inject(StudentDataService), 'broadcastComponentSubmitTriggered');
      spyOn(component as any, 'isPreviewMode').and.returnValue(false);
    });

    it('should record the reply being answered', waitForAsync(() => {
      component.handleSubmitButtonClicked({ text: 'Me too', threadRootId: 1, directReplyToId: 2 });
      component.createComponentState('submit').then((componentState: any) => {
        expect(componentState.studentData.componentStateIdReplyingTo).toEqual(1);
        expect(componentState.studentData[DIRECT_REPLY_FIELD]).toEqual(2);
      });
    }));

    it('should record no reply target for a reply to the post', waitForAsync(() => {
      component.handleSubmitButtonClicked({ text: 'Me too', threadRootId: 1 });
      component.createComponentState('submit').then((componentState: any) => {
        expect(componentState.studentData.componentStateIdReplyingTo).toEqual(1);
        expect(DIRECT_REPLY_FIELD in componentState.studentData).toBeFalse();
      });
    }));

    it('should not turn a post sent while a reply is saving into a reply', waitForAsync(() => {
      component.handleSubmitButtonClicked({ text: 'Me too', threadRootId: 1, directReplyToId: 2 });
      component.newResponse = 'A new question';
      component.handleSubmitButtonClicked();
      component.createComponentState('submit').then((componentState: any) => {
        expect(componentState.studentData.response).toEqual('A new question');
        expect(componentState.studentData.componentStateIdReplyingTo).toBeUndefined();
        expect(DIRECT_REPLY_FIELD in componentState.studentData).toBeFalse();
      });
    }));

    it('should enable Post once something is typed', () => {
      component.mode = 'student';
      component.newResponse = 'Hello';
      fixture.detectChanges();
      const post = [...fixture.nativeElement.querySelectorAll('button')].find(
        (button: HTMLButtonElement) => button.textContent.trim() === 'Post'
      );
      expect(post.disabled).toBeFalse();
    });
  });
}

function sendPostToStudentsInThread() {
  describe('sendPostToStudentsInThread', () => {
    it('should send post to students in thread', () => {
      component.setClassResponses([componentState1, componentState2]);
      const componentState3 = createComponentStateObject(3, 12, 'OK', true, 1);
      const sendPostToThreadCreatorSpy = spyOn(component, 'sendPostToThreadCreator');
      const sendPostToThreadRepliersSpy = spyOn(component, 'sendPostToThreadRepliers');
      component.sendPostToStudentsInThread(componentState3);
      expect(sendPostToThreadCreatorSpy).toHaveBeenCalledTimes(1);
      expect(sendPostToThreadRepliersSpy).toHaveBeenCalledTimes(1);
    });
  });
}

function sendPostToThreadCreator() {
  describe('sendPostToThreadCreator', () => {
    it('should send post to thread creator', () => {
      const workgroupsNotifiedSoFar = [];
      const componentStateIdReplyingTo = 1;
      componentState1.workgroupId = 10;
      component.addClassResponse(componentState1);
      component.sendPostToThreadCreator(
        componentStateIdReplyingTo,
        'DiscussionReply',
        nodeId,
        componentId,
        11,
        'Student 2 replied to a discussion you were in!',
        workgroupsNotifiedSoFar
      );
      expect(saveNotificationToServerSpy).toHaveBeenCalled();
      expect(workgroupsNotifiedSoFar).toEqual([10]);
    });
  });
}

function sendPostToThreadRepliers() {
  describe('sendPostToThreadRepliers', () => {
    it('should send post to thread repliers', () => {
      const workgroupsNotifiedSoFar = [];
      const componentState3 = createComponentStateObject(3, 12, 'OK', true, 1);
      component.setClassResponses([componentState1, componentState2, componentState3]);
      const componentStateIdReplyingTo = 1;
      component.sendPostToThreadRepliers(
        componentStateIdReplyingTo,
        'DiscussionReply',
        nodeId,
        componentId,
        13,
        'Student 3 replied to a discussion you were in!',
        workgroupsNotifiedSoFar
      );
      expect(saveNotificationToServerSpy).toHaveBeenCalledTimes(2);
      expect(workgroupsNotifiedSoFar).toEqual([11, 12]);
    });
  });
}

function disableComponentIfNecessary() {
  describe('disableComponentIfNecessary', () => {
    it('should disable component if necessary when it should be disabled', () => {
      component.componentContent.connectedComponents = [
        {
          type: 'showWork'
        }
      ];
      component.disableComponentIfNecessary();
      expect(component.isDisabled).toEqual(true);
    });
    it('should disable component if necessary when it should not be disabled', () => {
      component.componentContent.connectedComponents = [
        {
          type: 'importWork'
        }
      ];
      component.disableComponentIfNecessary();
      expect(component.isDisabled).toEqual(false);
    });
  });
}

function getClassmateResponses() {
  describe('getClassmateResponses', () => {
    it('should get classmate responses', waitForAsync(() => {
      spyOn(TestBed.inject(DiscussionService), 'getClassmateResponses').and.callFake(() => {
        return of({
          studentWork: [componentState1, componentState2],
          annotations: []
        });
      });
      const setClassResponsesSpy = spyOn(component, 'setClassResponses').and.callThrough();
      component.getClassmateResponses();
      fixture.whenStable().then(() => {
        expect(setClassResponsesSpy).toHaveBeenCalledWith([componentState1, componentState2], []);
      });
    }));
  });
}

function isConnectedComponentShowWorkMode() {
  describe('isConnectedComponentShowWorkMode', () => {
    beforeEach(() => {
      component.componentContent.connectedComponents = [
        {
          nodeId: 'node2',
          componentId: 'component2',
          type: 'showWork'
        }
      ];
    });
    it('should check if there is a show work connected component when there is', () => {
      expect(component.isConnectedComponentShowWorkMode()).toEqual(true);
    });
    it('should check if there is a show work connected component when there is not', () => {
      component.componentContent.connectedComponents[0].type = 'importWork';
      expect(component.isConnectedComponentShowWorkMode()).toEqual(false);
    });
  });
}

function isConnectedComponentImportWorkMode() {
  describe('isConnectedComponentImportWorkMode', () => {
    beforeEach(() => {
      component.componentContent.connectedComponents = [
        {
          nodeId: 'node2',
          componentId: 'component2',
          type: 'importWork'
        }
      ];
    });
    it('should check if there is a import work connected component when there is', () => {
      expect(component.isConnectedComponentImportWorkMode()).toEqual(true);
    });
    it('should check if there is a import work connected component when there is not', () => {
      component.componentContent.connectedComponents[0].type = 'showWork';
      expect(component.isConnectedComponentImportWorkMode()).toEqual(false);
    });
  });
}

function createConfig(classmateUserInfos: any[]): any {
  return {
    runId: 1,
    userInfo: {
      myUserInfo: {
        workgroupId: 10,
        periodId: 1,
        myClassInfo: { classmateUserInfos: classmateUserInfos }
      }
    }
  };
}

function configRetrieved() {
  describe('config retrieved', () => {
    it('should set the name on a post by a team that joined after the run was loaded', () => {
      const configService = TestBed.inject(ConfigService);
      configService.setConfig(createConfig([]));
      const lateTeamPost = createComponentStateObject(3, 12, 'Hi');
      component.addClassResponse(lateTeamPost);
      configService.retrieveConfig('/api/config/studentRun/1').subscribe();
      TestBed.inject(HttpTestingController)
        .expectOne('/api/config/studentRun/1')
        .flush(createConfig([{ workgroupId: 12, username: 'Carol Lee (carol)', periodId: 1 }]));
      expect(lateTeamPost.usernames).toEqual('Carol Lee');
    });
  });
}

function authors() {
  describe('authors', () => {
    let myUserInfo: any;
    let submitTriggered: jasmine.Spy;
    const team = { workgroupId: 11, userIds: [5, 6], username: 'Amy Lee (amy):Bo Chen (bo)' };

    beforeEach(() => {
      const configService = TestBed.inject(ConfigService);
      myUserInfo = { workgroupId: 10, userIds: [5], username: 'Amy Lee (amy)' };
      spyOn(configService, 'getMyUserInfo').and.callFake(() => myUserInfo);
      spyOn(configService, 'getRunId').and.returnValue(804);
      submitTriggered = spyOn(
        TestBed.inject(StudentDataService),
        'broadcastComponentSubmitTriggered'
      );
      spyOn(component as any, 'isPreviewMode').and.returnValue(false);
      component.mode = 'student';
      component.componentContent.isAuthorRecordingEnabled = true;
      component['setAuthorRequirement']();
    });

    function useTeam(userInfo: any = team): void {
      myUserInfo = userInfo;
      component['selectedAuthors'] = [];
      component['setAuthorRequirement']();
    }

    function postButton(): HTMLButtonElement {
      return [...fixture.nativeElement.querySelectorAll('button')].find(
        (button: HTMLButtonElement) => button.textContent.trim() === 'Post'
      );
    }

    function post(text: string): Promise<any> {
      component.newResponse = text;
      component.handleSubmitButtonClicked();
      return component.createComponentState('submit');
    }

    it('asks no one who wrote a post when the author did not turn recording on', () => {
      component.componentContent.isAuthorRecordingEnabled = false;
      useTeam();
      expect(component['authorRequirement']).toEqual({ kind: 'omit' });
    });

    it('does not ask a student working alone', () => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('discussion-author-picker')).toBeNull();
    });

    it('records a student working alone without asking', waitForAsync(() => {
      post('Hello').then((state: any) => expect(state.studentData[AUTHOR_FIELD]).toEqual([5]));
    }));

    it('names the members of a team without their logins', () => {
      useTeam();
      expect(component['authorMembers']).toEqual([
        { id: 5, name: 'Amy Lee' },
        { id: 6, name: 'Bo Chen' }
      ]);
    });

    it('asks a team who wrote a post only after it is sent without anyone chosen', () => {
      useTeam();
      component.newResponse = 'Hello';
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('discussion-author-picker')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
      expect(postButton().disabled).toBeFalse();
      postButton().click();
      fixture.detectChanges();
      expect(submitTriggered).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
        'Choose who wrote this'
      );
      expect(component.newResponse).toEqual('Hello');
    });

    it('records the members a team chose', waitForAsync(() => {
      useTeam();
      component['selectAuthors']([6, 5, 6]);
      post('Hello').then((state: any) => expect(state.studentData[AUTHOR_FIELD]).toEqual([5, 6]));
    }));

    it('keeps the authors chosen when the post was sent, whatever is chosen while it saves', waitForAsync(() => {
      useTeam();
      component['selectAuthors']([5, 6]);
      component.newResponse = 'Hello';
      component.handleSubmitButtonClicked();
      component['selectAuthors']([5]);
      component
        .createComponentState('submit')
        .then((state: any) => expect(state.studentData[AUTHOR_FIELD]).toEqual([5, 6]));
    }));

    it('refuses an author who is not in the team', () => {
      useTeam();
      component.handleSubmitButtonClicked({ text: 'Hi', threadRootId: 1, authorUserIds: [99] });
      expect(submitTriggered).not.toHaveBeenCalled();
    });

    it('starts the next visit to this Discussion from the last choice of the team', () => {
      useTeam();
      component['selectAuthors']([6]);
      fixture.destroy();
      const next = TestBed.createComponent(DiscussionStudent).componentInstance;
      next.nodeId = nodeId;
      next.componentId = componentId;
      next.componentContent = { isAuthorRecordingEnabled: true };
      next['setAuthorRequirement']();
      expect(next['selectedAuthors']).toEqual([6]);
    });

    it('forgets the choice once the team has different members', () => {
      useTeam();
      component['selectAuthors']([6]);
      useTeam({ ...team, userIds: [5, 6, 7], username: 'A (a):B (b):C (c)' });
      expect(component['selectedAuthors']).toEqual([]);
    });

    it('blocks posting in a session that has no member list', () => {
      useTeam({ workgroupId: 12, username: '' });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('member list could not be loaded');
      component.newResponse = 'Hello';
      component.handleSubmitButtonClicked();
      expect(submitTriggered).not.toHaveBeenCalled();
    });

    it('writes no author in preview, where there are no real members', waitForAsync(() => {
      spyOn(TestBed.inject(ConfigService), 'isPreview').and.returnValue(true);
      component['setAuthorRequirement']();
      post('Hello').then((state: any) => {
        expect(submitTriggered).toHaveBeenCalled();
        expect(AUTHOR_FIELD in state.studentData).toBeFalse();
      });
    }));

    it('writes no author on a save that follows a submit', waitForAsync(() => {
      component.newResponse = 'Hello';
      component.handleSubmitButtonClicked();
      component['isSubmit'] = false;
      component
        .createComponentState('save')
        .then((state: any) => expect(AUTHOR_FIELD in state.studentData).toBeFalse());
    }));
  });
}
