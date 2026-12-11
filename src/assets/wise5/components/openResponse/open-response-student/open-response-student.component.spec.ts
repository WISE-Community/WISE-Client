import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { of } from 'rxjs';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { Component } from '../../../common/Component';
import { AudioRecorderService } from '../../../services/audioRecorderService';
import { CRaterService } from '../../../services/cRaterService';
import { NotebookService } from '../../../services/notebookService';
import { ProjectService } from '../../../services/projectService';
import { StudentDataService } from '../../../services/studentDataService';
import { OpenResponseContent } from '../OpenResponseContent';
import { OpenResponseService } from '../openResponseService';
import { OpenResponseStudent } from './open-response-student.component';
import { DialogWithoutCloseComponent } from '../../../directives/dialog-without-close/dialog-without-close.component';
import { provideHttpClient } from '@angular/common/http';
import { CRaterPingService } from '../../../services/cRaterPingService';
import { MockComponent, MockProvider } from 'ng-mocks';

let component: OpenResponseStudent;
const componentId = 'component1';
let fixture: ComponentFixture<OpenResponseStudent>;
const nodeId = 'node1';
const response = 'Hello World';
describe('OpenResponseStudent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [MockComponent(DialogWithoutCloseComponent)],
      imports: [StudentTeacherCommonServicesModule, OpenResponseStudent],
      providers: [AudioRecorderService, provideHttpClient(), MockProvider(CRaterPingService)]
    });
  });

  beforeEach(() => {
    vi.spyOn(TestBed.inject(ProjectService), 'getSpeechToTextSettings').mockReturnValue({});
    fixture = TestBed.createComponent(OpenResponseStudent);
    vi.spyOn(TestBed.inject(ProjectService), 'isSpaceExists').mockReturnValue(false);
    vi.spyOn(TestBed.inject(ProjectService), 'getThemeSettings').mockReturnValue({});
    component = fixture.componentInstance;
    const componentContent = {
      cRater: {},
      enableCRater: true,
      id: componentId,
      prompt: 'How do plants obtain energy?',
      showSaveButton: true,
      showSubmitButton: true
    } as OpenResponseContent;
    component.component = new Component(componentContent, nodeId);
    vi.spyOn(component, 'subscribeToSubscriptions').mockImplementation(() => {});
    vi.spyOn(component, 'broadcastDoneRenderingComponent').mockImplementation(() => {});
    vi.spyOn(component, 'isAddToNotebookEnabled').mockImplementation(() => {
      return true;
    });
    vi.spyOn(component, 'isNotebookEnabled').mockReturnValue(false);
    vi.spyOn(component, 'registerNotebookItemChosenListener').mockImplementation(() => {});
    vi.spyOn(component, 'studentDataChanged').mockImplementation(() => {});
    fixture.detectChanges();
  });

  checkHasFeedbackWhenCRaterIsNotEnabled();
  checkHasFeedbackWhenCRaterIsEnabledAndNotShowFeedbackOrScore();
  checkHasFeedbackWhenCRaterIsEnabledAndShowFeedback();
  checkHasFeedbackWhenCRaterIsEnabledAndShowScore();
  createComponentState();
  createComponentStateAdditionalProcessing();
  createMergedComponentState();
  hasFeedback();
  setStudentWork();
  snipButtonClicked();
  submitWithFeedback();
  submitWithoutFeedback();
});

function setStudentWork() {
  describe('setStudentWork', () => {
    it('should set student work', () => {
      const componentState = {
        studentData: {
          response: response
        }
      };
      component.setStudentWork(componentState);
      expect(component.studentResponse).toEqual(response);
    });
  });
}

function submitWithFeedback() {
  describe('submitWithFeedback', () => {
    it('should submit with feedback when there are no submits left', () => {
      expectPopupToBeCalledWith(
        'alert',
        'submitWithFeedback',
        0,
        'You do not have any more chances to receive feedback on your answer.'
      );
    });
    it('should submit with feedback when there is one submit left', () => {
      expectPopupToBeCalledWith(
        'confirm',
        'submitWithFeedback',
        1,
        'You have 1 chance to receive feedback on your answer so this should be your best work.' +
          '\n\nAre you ready to receive feedback on this answer?'
      );
    });
    it('should submit with feedback when there are two submits left', () => {
      expectPopupToBeCalledWith(
        'confirm',
        'submitWithFeedback',
        2,
        'You have 2 chances to receive feedback on your answer so this should be your best work.' +
          '\n\nAre you ready to receive feedback on this answer?'
      );
    });
  });
}

function submitWithoutFeedback() {
  describe('submitWithoutFeedback', () => {
    it('should submit without feedback when there are no submits left', () => {
      expectPopupToBeCalledWith(
        'alert',
        'submitWithoutFeedback',
        0,
        'You do not have any more chances to receive feedback on your answer.'
      );
    });
    it('should submit without feedback when there is one submit left', () => {
      expectPopupToBeCalledWith(
        'confirm',
        'submitWithoutFeedback',
        1,
        'You have 1 chance to receive feedback on your answer so this should be your best work.' +
          '\n\nAre you ready to receive feedback on this answer?'
      );
    });
    it('should submit without feedback when there are two submits left', () => {
      expectPopupToBeCalledWith(
        'confirm',
        'submitWithoutFeedback',
        2,
        'You have 2 chances to submit your answer so this should be your best work.' +
          '\n\nAre you ready to submit this answer?'
      );
    });
  });
}

function expectPopupToBeCalledWith(
  popupType: string,
  functionName: string,
  submitsLeft: number,
  message: string
): void {
  let popupSpy;
  if (popupType === 'alert') {
    popupSpy = vi.spyOn(window, 'alert');
  } else if (popupType === 'confirm') {
    popupSpy = vi.spyOn(window, 'confirm');
  }
  component[functionName](submitsLeft);
  expect(popupSpy).toHaveBeenCalledWith(message);
}

function createComponentState() {
  describe('createComponentState', () => {
    it('should create component state', waitForAsync(() => {
      vi.spyOn(TestBed.inject(OpenResponseService), 'isCompletedV2').mockReturnValue(true);
      component.studentResponse = response;
      component.createComponentState('save').then((componentState: any) => {
        expect(componentState.componentId).toEqual(componentId);
        expect(componentState.nodeId).toEqual(nodeId);
        expect(componentState.studentData.response).toEqual(response);
      });
    }));
  });
}

function createComponentStateAdditionalProcessing() {
  describe('createComponentStateAdditionalProcessing', () => {
    it('should perform create component state additional processing', async () => {
      vi.spyOn(TestBed.inject(OpenResponseService), 'isCompletedV2').mockReturnValue(true);
      vi.spyOn(TestBed.inject(CRaterService), 'isCRaterScoreOnEvent').mockReturnValue(true);
      vi.spyOn(TestBed.inject(CRaterService), 'makeCRaterScoringRequest').mockReturnValue(
        of({
          responses: {
            feedback: {
              ideas: {}
            },
            scores: {
              raw_trim_round: 1
            }
          }
        })
      );
      component.isSubmit = true;
      await component.createComponentState('submit').then((componentState: any) => {
        expect(componentState.componentId).toEqual(componentId);
        expect(componentState.nodeId).toEqual(nodeId);
        expect(componentState.annotations.length).toEqual(1);
        expect(componentState.annotations[0].data.value).toEqual(1);
      });
    });
  });
}

function snipButtonClicked() {
  describe('snipButtonClicked', () => {
    it('should handle snip button clicked', () => {
      component.isDirty = false;
      const componentState = createComponentStateObject(response);
      vi.spyOn(
        TestBed.inject(StudentDataService),
        'getLatestComponentStateByNodeIdAndComponentId'
      ).mockReturnValue(componentState);
      const addNoteSpy = vi.spyOn(TestBed.inject(NotebookService), 'addNote');
      component.snipButtonClicked({});
      expect(addNoteSpy).toHaveBeenCalled();
    });
  });
}

function createComponentStateObject(response: string): any {
  return {
    studentData: {
      response: response
    }
  };
}

function createMergedComponentState() {
  describe('createMergedComponentState', () => {
    it('should create merged component state', () => {
      const componentStates = [
        createComponentStateObject('Hello'),
        createComponentStateObject('World')
      ];
      const mergedComponentState = component.createMergedComponentState(componentStates);
      expect(mergedComponentState.studentData.response).toEqual('Hello\nWorld');
    });
  });
}

function hasFeedback() {
  describe('hasFeedback', () => {
    it('should check has feedback when crater is not enabled', () => {
      expectHasFeedbackToBe(false, false);
    });
    it('should check has feedback when crater is enabled and not show feedback or score', () => {
      component.componentContent.cRater = {
        showFeedback: false,
        showScore: false
      };
      expectHasFeedbackToBe(true, false);
    });
    it('should check has feedback when crater is enabled and show feedback', () => {
      component.componentContent.cRater = {
        showFeedback: true,
        showScore: false
      };
      expectHasFeedbackToBe(true, true);
    });
    it('should check has feedback when crater is enabled and show score', () => {
      component.componentContent.cRater = {
        showFeedback: false,
        showScore: true
      };
      expectHasFeedbackToBe(true, true);
    });
  });
}

function expectHasFeedbackToBe(isCRaterEnabled: boolean, value: boolean) {
  vi.spyOn(TestBed.inject(CRaterService), 'isCRaterEnabled').mockReturnValue(isCRaterEnabled);
  expect(component.hasFeedback()).toEqual(value);
}

function checkHasFeedbackWhenCRaterIsNotEnabled() {
  it('should check has feedback when crater is not enabled', () => {
    vi.spyOn(TestBed.inject(CRaterService), 'isCRaterEnabled').mockReturnValue(false);
    expect(component.hasFeedback()).toEqual(false);
  });
}

function checkHasFeedbackWhenCRaterIsEnabledAndNotShowFeedbackOrScore() {
  it('should check has feedback when crater is enabled and not show feedback or score', () => {
    component.componentContent.cRater = {
      showFeedback: false,
      showScore: false
    };
    vi.spyOn(TestBed.inject(CRaterService), 'isCRaterEnabled').mockReturnValue(true);
    expect(component.hasFeedback()).toEqual(false);
  });
}

function checkHasFeedbackWhenCRaterIsEnabledAndShowFeedback() {
  it('should check has feedback when crater is enabled and show feedback', () => {
    component.componentContent.cRater = {
      showFeedback: true,
      showScore: false
    };
    vi.spyOn(TestBed.inject(CRaterService), 'isCRaterEnabled').mockReturnValue(true);
    expect(component.hasFeedback()).toEqual(true);
  });
}

function checkHasFeedbackWhenCRaterIsEnabledAndShowScore() {
  it('should check has feedback when crater is enabled and show score', () => {
    component.componentContent.cRater = {
      showFeedback: false,
      showScore: true
    };
    vi.spyOn(TestBed.inject(CRaterService), 'isCRaterEnabled').mockReturnValue(true);
    expect(component.hasFeedback()).toEqual(true);
  });
}
