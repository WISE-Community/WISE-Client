import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { ComputerAvatar } from '../../../common/computer-avatar/ComputerAvatar';
import { ComputerAvatarService } from '../../../services/computerAvatarService';
import { DialogGuidanceFeedbackService } from '../../../services/dialogGuidanceFeedbackService';
import { ProjectService } from '../../../services/projectService';
import { StudentDataService } from '../../../services/studentDataService';
import { StudentStatusService } from '../../../services/studentStatusService';
import { ComputerDialogResponseMultipleScores } from '../ComputerDialogResponseMultipleScores';
import { ComputerDialogResponseSingleScore } from '../ComputerDialogResponseSingleScore';
import { CRaterResponse } from '../../common/cRater/CRaterResponse';
import { CRaterScore } from '../../common/cRater/CRaterScore';
import { DialogGuidanceService } from '../dialogGuidanceService';
import { DialogGuidanceStudentComponent } from './dialog-guidance-student.component';
import { DialogGuidanceComponent } from '../DialogGuidanceComponent';
import { RawCRaterResponse } from '../../common/cRater/RawCRaterResponse';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

let component: DialogGuidanceStudentComponent;
let fixture: ComponentFixture<DialogGuidanceStudentComponent>;
const robotAvatar = new ComputerAvatar('robot', 'Robot', 'robot.png');
describe('DialogGuidanceStudentComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        BrowserAnimationsModule,
        DialogGuidanceStudentComponent,
        StudentTeacherCommonServicesModule
      ],
      providers: [DialogGuidanceFeedbackService, provideHttpClient(withInterceptorsFromDi())]
    }).compileComponents();
  });

  beforeEach(() => {
    spyOn(TestBed.inject(ProjectService), 'getThemeSettings').and.returnValue({});
    initializeComponent(true);
  });

  it('should create computer dialog response with single score', () => {
    const response = new CRaterResponse();
    const score = 5;
    response.score = score;
    const computerDialogResponse = component.createComputerDialogResponse(response);
    expect((computerDialogResponse as ComputerDialogResponseSingleScore).score).toEqual(score);
  });

  it('should create computer dialog response with multiple scores', () => {
    const response = new CRaterResponse();
    const scores = [new CRaterScore('ki', 5, 5.0, 1, 5), new CRaterScore('science', 4, 4.1, 1, 5)];
    response.scores = scores;
    const computerDialogResponse = component.createComputerDialogResponse(response);
    expect((computerDialogResponse as ComputerDialogResponseMultipleScores).scores).toEqual(scores);
  });

  it('should handle crater success response', () => {
    const broadcastComponentSubmitTriggeredSpy = spyOn(
      TestBed.inject(StudentDataService),
      'broadcastComponentSubmitTriggered'
    );
    component.setIsSubmitDirty(true);
    const response = createDummyScoringResponse();
    expect(component['responses'].length).toEqual(0);
    component.cRaterSuccessResponse(response);
    expect(broadcastComponentSubmitTriggeredSpy).toHaveBeenCalled();
    expect(component['responses'].length).toEqual(1);
  });

  it('should disable submit button after using all submits', () => {
    component.componentContent.maxSubmitCount = 2;
    expect(component['studentCanRespond']).toEqual(true);
    simulateSubmit(component);
    expect(component['studentCanRespond']).toEqual(true);
    simulateSubmit(component);
    expect(component['studentCanRespond']).toEqual(false);
  });

  it('should handle crater error response', () => {
    const broadcastComponentSaveTriggeredSpy = spyOn(
      TestBed.inject(StudentDataService),
      'broadcastComponentSaveTriggered'
    );
    component.cRaterErrorResponse();
    expect(broadcastComponentSaveTriggeredSpy).toHaveBeenCalled();
    expect(component.submitCounter).toEqual(0);
  });

  it('should initialize computer avatar to default computer avatar', () => {
    initializeComponent(false);
    expectComputerAvatarSelectorNotToBeShown(component);
    expect(component['computerAvatar']).not.toBeNull();
  });

  it(`should initialize computer avatar when the student has not previously chosen a computer
      avatar and there are multiple computer avatars to choose`, () => {
    clearComputerAvatar(component);
    initializeComponentStateWithNoComputerAvatarId(component);
    component.componentContent.computerAvatarSettings = {
      ids: ['monkey', 'robot']
    };
    component.initializeComputerAvatar();
    expectComputerAvatarSelectorToBeShown(component);
  });

  it(`should initialize computer avatar when the student has not previously chosen a computer
      avatar and there is one computer avatar and no computer avatar prompt`, () => {
    clearComputerAvatar(component);
    initializeComponentStateWithNoComputerAvatarId(component);
    component.componentContent.computerAvatarSettings = {
      ids: ['monkey']
    };
    component.initializeComputerAvatar();
    expectComputerAvatarSelectorNotToBeShown(component);
  });

  it(`should initialize computer avatar when the student has not previously chosen a computer
      avatar and there is one computer avatar and there is a computer avatar prompt`, () => {
    clearComputerAvatar(component);
    initializeComponentStateWithNoComputerAvatarId(component);
    component.componentContent.computerAvatarSettings = {
      ids: ['monkey'],
      prompt: 'This is your thought buddy you will be chatting with.'
    };
    component.initializeComputerAvatar();
    expectComputerAvatarSelectorToBeShown(component);
  });

  it(`should initialize computer avatar when the student has previously chosen a computer
      avatar`, () => {
    clearComputerAvatar(component);
    component.componentContent.computerAvatarSettings = {
      ids: ['monkey']
    };
    component.componentState = {
      studentData: {
        computerAvatarId: 'robot'
      }
    };
    component.initializeComputerAvatar();
    expectComputerAvatarSelectorNotToBeShown(component);
  });

  it('should select computer avatar', () => {
    component.selectComputerAvatar(robotAvatar);
    expect(component['computerAvatar']).toEqual(robotAvatar);
    expectComputerAvatarSelectorNotToBeShown(component);
  });

  it('should set computer avatar to global computer avatar', () => {
    clearComputerAvatar(component);
    component.componentContent.computerAvatarSettings.useGlobalComputerAvatar = true;
    spyOn(TestBed.inject(StudentStatusService), 'getComputerAvatarId').and.returnValue('robot1');
    spyOn(TestBed.inject(StudentStatusService), 'setComputerAvatarId').and.callFake(() => {});
    const computerAvatarService = TestBed.inject(ComputerAvatarService);
    const defaultComputerAvatar = computerAvatarService.getDefaultAvatar();
    spyOn(computerAvatarService, 'getAvatar').and.returnValue(defaultComputerAvatar);
    component.initializeComputerAvatar();
    expect(component['computerAvatar']).toEqual(defaultComputerAvatar);
  });

  it('should select computer avatar when there is a computer avatar initial response', () => {
    const text = 'Hi there, who lives in a pineapple under sea?';
    component.componentContent.computerAvatarSettings.initialResponse = text;
    expect(component['responses'].length).toEqual(0);
    component.selectComputerAvatar(robotAvatar);
    expect(component['responses'].length).toEqual(1);
    expect(component['responses'][0].text).toEqual(text);
  });

  it('should call super.ngOnDestroy() when ngOnDestroy() is called', () => {
    const spy = spyOn(Object.getPrototypeOf(Object.getPrototypeOf(component)), 'ngOnDestroy');
    component.ngOnDestroy();
    expect(spy).toHaveBeenCalled();
  });

  describe('focus', () => {
    function renderChatInput(mode: string): HTMLTextAreaElement {
      const fixture = TestBed.createComponent(DialogGuidanceStudentComponent);
      fixture.componentInstance.component = createDialogGuidanceComponent(false);
      fixture.componentInstance.mode = mode;
      spyOn(fixture.componentInstance, 'subscribeToSubscriptions').and.callFake(() => {});
      spyOn(fixture.componentInstance, 'isNotebookEnabled').and.returnValue(false);
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('textarea');
    }

    it('should focus the chat input for a student', () => {
      const textarea = renderChatInput('student');
      expect(document.activeElement).toBe(textarea);
    });

    it('should not focus the chat input in preview mode', () => {
      const textarea = renderChatInput('preview');
      expect(textarea).not.toBeNull();
      expect(document.activeElement).not.toBe(textarea);
    });
  });
});

function initializeComponent(isComputerAvatarEnabled: boolean): void {
  fixture = TestBed.createComponent(DialogGuidanceStudentComponent);
  component = fixture.componentInstance;
  component.component = createDialogGuidanceComponent(isComputerAvatarEnabled);
  spyOn(component, 'subscribeToSubscriptions').and.callFake(() => {});
  spyOn(component, 'isNotebookEnabled').and.returnValue(false);
  fixture.detectChanges();
}

function createDialogGuidanceComponent(isComputerAvatarEnabled: boolean): DialogGuidanceComponent {
  const componentContent = TestBed.inject(DialogGuidanceService).createComponent();
  componentContent.isComputerAvatarEnabled = isComputerAvatarEnabled;
  return new DialogGuidanceComponent(componentContent, null);
}

function simulateSubmit(component: DialogGuidanceStudentComponent): void {
  const response = createDummyScoringResponse();
  component.setIsSubmitDirty(true);
  component.cRaterSuccessResponse(response);
}

function clearComputerAvatar(component: any): void {
  component.computerAvatar = null;
}

function initializeComponentStateWithNoComputerAvatarId(component: any) {
  component.componentState = { studentData: {} };
}

function expectComputerAvatarSelectorToBeShown(component: any) {
  expectComputerAvatarSelectorVisible(component, true);
}

function expectComputerAvatarSelectorNotToBeShown(component: any) {
  expectComputerAvatarSelectorVisible(component, false);
}

function expectComputerAvatarSelectorVisible(
  component: any,
  expectedIsShowComputerAvatarSelector: boolean
) {
  expect(component.computerAvatarSelectorVisible).toEqual(expectedIsShowComputerAvatarSelector);
}

function createDummyScoringResponse(): RawCRaterResponse {
  return {
    feedback: {
      ideas: [{ 2: false }, { 3: false }]
    },
    trait_scores: {
      ki: { score: 1 }
    }
  } as RawCRaterResponse;
}
