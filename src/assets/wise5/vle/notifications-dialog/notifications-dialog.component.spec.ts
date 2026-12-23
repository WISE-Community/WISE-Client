import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NotificationService } from '../../services/notificationService';
import { NotificationsDialogComponent } from './notifications-dialog.component';
import { MatDialogRef } from '@angular/material/dialog';
import { StudentTeacherCommonServicesModule } from '../../../../app/student-teacher-common-services.module';
import { NodeService } from '../../services/nodeService';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { Subject } from 'rxjs';
import { ProjectService } from '../../services/projectService';
import { DiscussionReplyNavigation } from '../../components/discussion/domain/discussionReplyNotification';

describe('NotificationsMenuComponent', () => {
  let component: NotificationsDialogComponent;
  let closed: Subject<void>;
  let dismissNotificationSpy: any;
  let fixture: ComponentFixture<NotificationsDialogComponent>;
  const nodeId1 = 'node1';
  let notification1: any;
  let notification2: any;
  let notification3: any;
  let notificationAggregate1: any;
  let notificationAggregate2: any;
  const teacherToStudentType = 'teacherToStudent';

  beforeEach(async () => {
    closed = new Subject<void>();
    await TestBed.configureTestingModule({
      imports: [NotificationsDialogComponent, StudentTeacherCommonServicesModule],
      providers: [
        {
          provide: MatDialogRef,
          useValue: { close: () => {}, afterClosed: () => closed }
        },
        provideHttpClient(withInterceptorsFromDi())
      ]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(NotificationsDialogComponent);
    component = fixture.componentInstance;
    notification1 = createNotification(nodeId1, teacherToStudentType, 'Hello1', null);
    notification2 = createNotification(nodeId1, teacherToStudentType, 'Hello2', null);
    notification3 = createNotification(nodeId1, teacherToStudentType, 'Hello3', 'dismiss');
    notificationAggregate1 = createNotificationAggregate(nodeId1, 'Hello', [
      notification1,
      notification2
    ]);
    notificationAggregate2 = createNotificationAggregate(nodeId1, 'Hello', [
      notification1,
      notification3
    ]);
    dismissNotificationSpy = spyOn(TestBed.inject(NotificationService), 'dismissNotification');
    fixture.detectChanges();
  });

  function createNotification(
    nodeId: string,
    type: string,
    message: string,
    dismissCode: string
  ): any {
    return {
      data: {
        dismissCode
      },
      message: message,
      nodeId: nodeId,
      type: type
    };
  }

  function createNotificationAggregate(nodeId: string, message: string, notifications: any[]): any {
    return {
      message: message,
      nodeId: nodeId,
      notifications: notifications
    };
  }

  it('should dismiss notification aggregate and visit node', () => {
    const setCurrentNodeSpy = spyOn(TestBed.inject(NodeService), 'setCurrentNode').and.callFake(
      () => {}
    );
    component.dismissNotificationAggregateAndVisitNode(notificationAggregate1);
    expect(dismissNotificationSpy).toHaveBeenCalledTimes(2);
    expect(setCurrentNodeSpy).toHaveBeenCalledWith(nodeId1);
  });

  describe('a Discussion reply alert', () => {
    let currentNodeId: string;
    let nodeService: NodeService;
    let open: jasmine.Spy;
    let close: jasmine.Spy;

    function replyAlert(nodeId: string, componentId: string, replyId: number, time: number): any {
      return {
        nodeId,
        componentId,
        type: 'DiscussionReply',
        timeGenerated: time,
        data: replyId == null ? null : { replyId }
      };
    }

    function visit(notifications: any[]): void {
      component.dismissNotificationAggregateAndVisitNode({
        nodeId: notifications[0].nodeId,
        type: 'DiscussionReply',
        notifications
      });
    }

    beforeEach(() => {
      currentNodeId = 'node0';
      nodeService = TestBed.inject(NodeService);
      spyOn(nodeService, 'getCurrentNodeId').and.callFake(() => currentNodeId);
      spyOn(nodeService, 'setCurrentNode').and.callFake((nodeId) => (currentNodeId = nodeId));
      spyOn(TestBed.inject(ProjectService), 'getNodeById').and.returnValue({});
      open = spyOn(TestBed.inject(DiscussionReplyNavigation), 'open');
      close = spyOn(TestBed.inject(MatDialogRef), 'close');
    });

    it('opens the step and the newest reply of the group once the dialog has closed', () => {
      visit([replyAlert('node1', 'a', 4, 200), replyAlert('node1', 'b', 5, 300)]);
      expect(dismissNotificationSpy).toHaveBeenCalledTimes(2);
      expect(close).toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
      closed.next();
      expect(nodeService.setCurrentNode).toHaveBeenCalledOnceWith('node1');
      expect(open).toHaveBeenCalledOnceWith({ nodeId: 'node1', componentId: 'b', replyId: 5 });
    });

    it('opens the reply without opening the step again when the student is on it', () => {
      currentNodeId = 'node1';
      visit([replyAlert('node1', 'a', 4, 200)]);
      closed.next();
      expect(nodeService.setCurrentNode).not.toHaveBeenCalled();
      expect(open).toHaveBeenCalledOnceWith({ nodeId: 'node1', componentId: 'a', replyId: 4 });
    });

    it('does not open the reply when the step refuses to open', () => {
      (nodeService.setCurrentNode as jasmine.Spy).and.callFake(() => {});
      visit([replyAlert('node1', 'a', 4, 200)]);
      closed.next();
      expect(open).not.toHaveBeenCalled();
    });

    it('opens only the step, as before, for an alert saved before replies were recorded', () => {
      visit([replyAlert('node1', 'a', null, 200)]);
      expect(nodeService.setCurrentNode).toHaveBeenCalledOnceWith('node1');
      closed.next();
      expect(open).not.toHaveBeenCalled();
    });

    it('keeps the alert and says so when its step no longer exists', () => {
      (TestBed.inject(ProjectService).getNodeById as jasmine.Spy).and.returnValue(null);
      visit([replyAlert('gone', 'a', 4, 200)]);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="status"]').textContent.trim()).toEqual(
        'The step for this discussion alert is unavailable.'
      );
      expect(dismissNotificationSpy).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      expect(nodeService.setCurrentNode).not.toHaveBeenCalled();
    });

    it('groups the alerts of a step under one generic message, as before', () => {
      const service = TestBed.inject(NotificationService);
      service.notifications = [
        { ...replyAlert('node1', 'a', 4, 200), message: 'There is a new reply to your post.' },
        { ...replyAlert('node1', 'b', 5, 300), message: 'Named message saved earlier' }
      ] as any;
      const aggregates = service.getNewNotifications();
      expect(aggregates.length).toEqual(1);
      expect(aggregates[0].message).toEqual('You have new replies to your discussion post!');
      expect(aggregates[0].notifications.length).toEqual(2);
    });
  });

  it('should dismiss notification aggregate that does not require dismiss code', () => {
    component.dismissNotificationAggregate(notificationAggregate1);
    expect(dismissNotificationSpy).toHaveBeenCalledTimes(2);
  });

  it('should dismiss notification aggregate that does require dismiss code', () => {
    const broadcastViewCurrentAmbientNotificationSpy = spyOn(
      TestBed.inject(NotificationService),
      'broadcastViewCurrentAmbientNotification'
    );
    component.dismissNotificationAggregate(notificationAggregate2);
    expect(dismissNotificationSpy).toHaveBeenCalledTimes(1);
    expect(broadcastViewCurrentAmbientNotificationSpy).toHaveBeenCalled();
  });

  it('should dismiss all notifications', () => {
    component.newNotifications = [notificationAggregate1, notificationAggregate2];
    const dismissNotificationAggregateSpy = spyOn(component, 'dismissNotificationAggregate');
    spyOn(window, 'confirm').and.callFake(function () {
      return true;
    });
    component.dismissAll();
    expect(dismissNotificationAggregateSpy).toHaveBeenCalledTimes(2);
  });
});
