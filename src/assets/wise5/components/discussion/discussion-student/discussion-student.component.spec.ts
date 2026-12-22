import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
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
import { DiscussionReplyNavigation } from '../domain/discussionReplyNotification';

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
  replyAlert();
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
    function sentAlerts(): any[] {
      return saveNotificationToServerSpy.calls.allArgs().map(([notification]) => notification);
    }

    it('alerts the thread author and every replier once, but not the team that replied', () => {
      const sameTeamAgain = createComponentStateObject(3, 11, 'Again', true, 1);
      const sendersEarlierReply = createComponentStateObject(4, 12, 'Earlier', true, 1);
      component.setClassResponses([
        componentState1,
        componentState2,
        sameTeamAgain,
        sendersEarlierReply
      ]);
      component.sendPostToStudentsInThread(createComponentStateObject(5, 12, 'OK', true, 1));
      expect(sentAlerts().map(({ toWorkgroupId }) => toWorkgroupId)).toEqual([10, 11]);
    });

    it('tells the team whose post was answered, and only that team, that it was answered', () => {
      component.setClassResponses([componentState1, componentState2]);
      const reply = createComponentStateObject(5, 12, 'Private reply text', true, 1);
      reply.studentData[DIRECT_REPLY_FIELD] = 2;
      component.sendPostToStudentsInThread(reply);
      expect(
        sentAlerts().map(({ toWorkgroupId, message, data }) => [toWorkgroupId, message, data])
      ).toEqual([
        [10, 'There is new activity in a discussion you joined.', { replyId: 5 }],
        [11, 'There is a new reply to your post.', { replyId: 5 }]
      ]);
    });

    it('treats a reply that records no target as an answer to the top-level post', () => {
      component.setClassResponses([componentState1, componentState2]);
      component.sendPostToStudentsInThread(createComponentStateObject(5, 12, 'OK', true, 1));
      expect(sentAlerts().map(({ message }) => message)).toEqual([
        'There is a new reply to your post.',
        'There is new activity in a discussion you joined.'
      ]);
    });

    it('names no student and quotes no text, whether or not the discussion is anonymous', () => {
      spyOn(TestBed.inject(ConfigService), 'getUsernamesByWorkgroupId').and.returnValue([
        { name: 'Replier Name' }
      ] as any);
      for (const anonymous of [false, true]) {
        component.componentContent.anonymizeResponses = anonymous;
        component.setClassResponses([componentState1, componentState2]);
        component.sendPostToStudentsInThread(
          createComponentStateObject(5, 12, 'Private reply text', true, 1)
        );
      }
      const sent = JSON.stringify(sentAlerts());
      expect(sent).not.toContain('Replier Name');
      expect(sent).not.toContain('Private reply text');
    });

    it('keeps the step and component the reply was saved in', () => {
      component.setClassResponses([componentState1, componentState2]);
      const reply = createComponentStateObject(5, 12, 'OK', true, 1);
      reply.nodeId = 'otherStep';
      reply.componentId = 'linkedDiscussion';
      component.sendPostToStudentsInThread(reply);
      expect(sentAlerts()[0]).toEqual(
        jasmine.objectContaining({ nodeId: 'otherStep', componentId: 'linkedDiscussion' })
      );
    });
  });
}

function replyAlert() {
  describe('opening a reply from an alert', () => {
    let read: Subject<any>;
    const myWorkgroupId = 99;
    const alertTarget = (replyId: number) => ({ nodeId, componentId, replyId });

    function post(id: number, workgroupId: number, rootId: number = null): any {
      return {
        ...createComponentStateObject(id, workgroupId, `Post ${id}`, true, rootId),
        nodeId,
        componentId
      };
    }

    function render(gated: boolean = false): void {
      spyOn(TestBed.inject(ConfigService), 'getWorkgroupId').and.returnValue(myWorkgroupId);
      fixture = TestBed.createComponent(DiscussionStudent);
      component = fixture.componentInstance;
      component.component = new Component(
        { id: componentId, prompt: '', gateClassmateResponses: gated } as any,
        nodeId
      );
      component.mode = 'student';
      spyOn(component, 'subscribeToSubscriptions').and.callFake(() => {});
      spyOn(component, 'broadcastDoneRenderingComponent').and.callFake(() => {});
      spyOn(component, 'isNotebookEnabled').and.returnValue(false);
      spyOn(component, 'registerNotebookItemChosenListener').and.callFake(() => {});
      fixture.detectChanges();
    }

    function finishRead(posts: any[]): void {
      read.next({ studentWork: posts, annotations: [] });
      read.complete();
      fixture.detectChanges();
    }

    function highlighted(): any {
      return (component as any).highlightedReply;
    }

    function statusText(): string {
      return fixture.nativeElement.querySelector('[role="status"]').textContent.trim();
    }

    beforeEach(() => {
      read = new Subject<any>();
      spyOn(TestBed.inject(DiscussionService), 'getClassmateResponses').and.returnValue(read);
    });

    it('highlights the reply once the posts being read arrive', () => {
      TestBed.inject(DiscussionReplyNavigation).open(alertTarget(3));
      render();
      expect(highlighted()).toBeNull();
      finishRead([post(1, 10), post(2, 11, 1), post(3, 12, 1)]);
      expect(highlighted()).toEqual({ rootId: 1, replyId: 3 });
      expect(statusText()).toEqual('');
    });

    it('highlights at once in a discussion that has already read its posts', () => {
      render();
      finishRead([post(1, 10), post(2, 11, 1)]);
      TestBed.inject(DiscussionReplyNavigation).open(alertTarget(2));
      expect(highlighted()).toEqual({ rootId: 1, replyId: 2 });
    });

    it('adds a classmate post once, after an alert opened the discussion', () => {
      TestBed.inject(DiscussionReplyNavigation).open(alertTarget(2));
      render();
      finishRead([post(1, 10), post(2, 11, 1)]);
      const before = component.classResponses.length;
      TestBed.inject(StudentDataService).broadcastStudentWorkReceived(post(7, 13));
      expect(component.classResponses.length).toEqual(before + 1);
      expect(TestBed.inject(DiscussionService).getClassmateResponses).toHaveBeenCalledTimes(1);
    });

    it('says the reply is unavailable when it is not among the posts shown', () => {
      TestBed.inject(DiscussionReplyNavigation).open(alertTarget(8));
      render();
      finishRead([post(1, 10), post(2, 11, 1)]);
      expect(highlighted()).toBeNull();
      expect(statusText()).toEqual('This reply is unavailable. The discussion is shown below.');
    });

    it('just opens a discussion that shows no posts until the student posts', () => {
      TestBed.inject(DiscussionReplyNavigation).open(alertTarget(2));
      render(true);
      expect(TestBed.inject(DiscussionService).getClassmateResponses).not.toHaveBeenCalled();
      expect(highlighted()).toBeNull();
      expect(statusText()).toEqual('');
    });

    it('takes the alert so that the next visit to the step does not repeat it', () => {
      const navigation = TestBed.inject(DiscussionReplyNavigation);
      navigation.open(alertTarget(2));
      render();
      let pending: any;
      navigation.target$.subscribe((target) => (pending = target));
      expect(pending).toBeNull();
    });

    it('leaves an alert for another component untouched', () => {
      const navigation = TestBed.inject(DiscussionReplyNavigation);
      const other = { nodeId, componentId: 'other', replyId: 2 };
      navigation.open(other);
      render();
      let pending: any;
      navigation.target$.subscribe((target) => (pending = target));
      expect(pending).toBe(other);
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
