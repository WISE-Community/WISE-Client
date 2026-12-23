import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfigService } from '../../services/configService';
import { StudentDataService } from '../../services/studentDataService';
import { VLEProjectService } from '../vleProjectService';
import { NodeComponent } from './node.component';
import { StudentTeacherCommonServicesModule } from '../../../../app/student-teacher-common-services.module';
import { Node } from '../../common/Node';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { TransitionLogic } from '../../common/TransitionLogic';
import { By } from '@angular/platform-browser';
import { MockComponent } from 'ng-mocks';
import { SubmitSurveyComponent } from '../submit-survey/submit-survey.component';
import { DiscussionReplyNavigation } from '../../components/discussion/domain/discussionReplyNotification';

let component: NodeComponent;
let fixture: ComponentFixture<NodeComponent>;

describe('NodeComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NodeComponent, StudentTeacherCommonServicesModule],
      providers: [provideHttpClient(withInterceptorsFromDi())]
    })
      .overrideComponent(NodeComponent, {
        remove: { imports: [SubmitSurveyComponent] },
        add: { imports: [MockComponent(SubmitSurveyComponent)] }
      })
      .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(NodeComponent);
    spyOn(TestBed.inject(ConfigService), 'isRunActive').and.returnValue(true);
    spyOn(TestBed.inject(StudentDataService), 'getCurrentNode').and.returnValue({});
    spyOn(TestBed.inject(StudentDataService), 'getNodeStatusByNodeId').and.returnValue({});
    spyOn(TestBed.inject(StudentDataService), 'saveVLEEvent').and.callFake(() => {
      return Promise.resolve({});
    });
    spyOn(TestBed.inject(VLEProjectService), 'isApplicationNode').and.returnValue(true);
    spyOn(TestBed.inject(VLEProjectService), 'getNodeById').and.returnValue({ components: [] });
    spyOn(TestBed.inject(VLEProjectService), 'getNodeTitle').and.returnValue('');
    component = fixture.componentInstance;
    const node = new Node();
    node.transitionLogic = { transitions: [] } as TransitionLogic;
    component.node = node;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  isDefaultRun_ShouldNotShowSubmitSurveyButton();
  isSurveyRun();
  checkDiscussionAlert();
});

function checkDiscussionAlert() {
  describe('an alert for a reply in a Discussion on this step', () => {
    let navigation: DiscussionReplyNavigation;
    const target = { nodeId: 'node1', componentId: 'discussion1', replyId: 4 };

    function pending(): any {
      let value: any;
      navigation.target$.subscribe((target) => (value = target)).unsubscribe();
      return value;
    }

    function message(): string {
      return fixture.nativeElement.querySelector('[role="status"]').textContent.trim();
    }

    beforeEach(() => {
      navigation = TestBed.inject(DiscussionReplyNavigation);
      component.node.id = 'node1';
      component['components'] = [{ id: 'discussion1', type: 'Discussion' }];
      component['componentToVisible'] = { discussion1: true };
    });

    afterEach(() => navigation.take(target));

    it('leaves the alert to the Discussion when it is shown', () => {
      navigation.open(target);
      expect(component['unavailableDiscussionAlert']).toBeFalse();
      expect(pending()).toBe(target);
    });

    it('says the discussion is unavailable when it is hidden or gone, and takes the alert', () => {
      for (const setUp of [
        () => (component['componentToVisible'] = { discussion1: false }),
        () => (component['components'] = [])
      ]) {
        setUp();
        navigation.open(target);
        fixture.detectChanges();
        expect(message()).toEqual(
          'The discussion for this alert is unavailable. The step is shown below.'
        );
        expect(pending()).toBeNull();
      }
    });

    it('ignores an alert for another step', () => {
      const elsewhere = { ...target, nodeId: 'node2' };
      component['components'] = [];
      navigation.open(elsewhere);
      fixture.detectChanges();
      expect(message()).toEqual('');
      expect(pending()).toBe(elsewhere);
      navigation.take(elsewhere);
    });
  });
}

function isDefaultRun_ShouldNotShowSubmitSurveyButton() {
  describe('isDefaultRun', () => {
    beforeEach(() => {
      component['isSurvey'] = false;
      fixture.detectChanges();
    });
    it('should not show submit survey button', () => {
      expect(fixture.debugElement.query(By.css('submit-survey'))).toBeNull();
    });
  });
}

function isSurveyRun() {
  describe('isSurveyRun', () => {
    beforeEach(() => {
      component['isSurvey'] = true;
      component['isBranchNode'] = false;
    });
    describe('is last step in the unit', () => {
      beforeEach(() => {
        component['nextNodeId'] = null;
        fixture.detectChanges();
      });
      it('should show submit survey button', () => {
        expect(fixture.debugElement.query(By.css('submit-survey'))).not.toBeNull();
      });
    });
    describe('is not the last step in the unit', () => {
      beforeEach(() => {
        component['nextNodeId'] = 'nextNodeId';
        fixture.detectChanges();
      });
      it('should not show submit survey button', () => {
        expect(fixture.debugElement.query(By.css('submit-survey'))).toBeNull();
      });
    });
  });
}
