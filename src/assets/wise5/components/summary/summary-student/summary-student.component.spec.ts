import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { ConfigService } from '../../../services/configService';
import { ProjectService } from '../../../services/projectService';
import { StudentDataService } from '../../../services/studentDataService';
import { SummaryStudent } from './summary-student.component';
import { ComponentContent } from '../../../common/ComponentContent';
import { Component } from '../../../common/Component';
import { provideHttpClient } from '@angular/common/http';
import { MockComponent } from 'ng-mocks';
import { StudentSummaryDisplay } from '../../../directives/student-summary-display/student-summary-display.component';

let component: SummaryStudent;
const componentId = 'component1';
let fixture: ComponentFixture<SummaryStudent>;
const nodeId = 'node1';
const otherStepTitle = 'Choose your favorite ice cream';
describe('SummaryStudentComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        StudentTeacherCommonServicesModule,
        MockComponent(StudentSummaryDisplay),
        SummaryStudent
      ],
      providers: [provideHttpClient()]
    });
    fixture = TestBed.createComponent(SummaryStudent);
    component = fixture.componentInstance;
    const componentContent = {
      id: componentId,
      prompt: 'View the the graph of the choices your classmates chose.',
      showSaveButton: true,
      showSubmitButton: true
    } as ComponentContent;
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

  calculateIsShowDisplay();
  getOtherPrompt();
  getWarningMessageForSourceSelf();
  getWarningMessageForSourceClass();
  isStudentHasWork();
  setPeriodIfNecessary();
  studentHasSubmittedWork();
  studentHasSavedWork();
});

function calculateIsShowDisplay() {
  describe('calculateIsShowDisplay', () => {
    it('should calculate is show display when submit is required and there is no submit', () => {
      vi.spyOn(component, 'isRequirementToSeeSummarySubmitWork').mockReturnValue(true);
      vi.spyOn(component, 'studentHasSubmittedWork').mockReturnValue(false);
      expect(component.calculateIsShowDisplay()).toEqual(false);
    });
    it('should calculate is show display when submit is required and there is a submit', () => {
      vi.spyOn(component, 'isRequirementToSeeSummarySubmitWork').mockReturnValue(true);
      vi.spyOn(component, 'studentHasSubmittedWork').mockReturnValue(true);
      expect(component.calculateIsShowDisplay()).toEqual(true);
    });
    it(`should calculate is show display when completion is required and student did not complete
        the component`, () => {
      vi.spyOn(component, 'isRequirementToSeeSummaryCompleteComponent').mockReturnValue(true);
      vi.spyOn(component, 'studentHasCompletedComponent').mockReturnValue(false);
      expect(component.calculateIsShowDisplay()).toEqual(false);
    });
    it(`should calculate is show display when completion is required and student did complete the
        component`, () => {
      vi.spyOn(component, 'isRequirementToSeeSummaryCompleteComponent').mockReturnValue(true);
      vi.spyOn(component, 'studentHasCompletedComponent').mockReturnValue(true);
      expect(component.calculateIsShowDisplay()).toEqual(true);
    });
    it('should calculate is show display when there is no requirement', () => {
      vi.spyOn(component, 'isRequirementToSeeSummaryNone').mockReturnValue(true);
      expect(component.calculateIsShowDisplay()).toEqual(true);
    });
  });
}

function getOtherPrompt() {
  describe('getOtherPrompt', () => {
    it('should get other prompt', () => {
      const prompt = 'Choose your favorite ice cream flavor.';
      vi.spyOn(TestBed.inject(ProjectService), 'getComponent').mockReturnValue({
        prompt: prompt
      } as ComponentContent);
      expect(component.getOtherPrompt('node2', 'component2')).toEqual(prompt);
    });
  });
}

function isStudentHasWork() {
  describe('isStudentHasWork', () => {
    it('should check if student has work when student does not have work', () => {
      vi.spyOn(
        TestBed.inject(StudentDataService),
        'getComponentStatesByNodeIdAndComponentId'
      ).mockReturnValue([]);
      expect(component.isStudentHasWork()).toEqual(false);
    });
    it('should check if student has work when student has work', () => {
      vi.spyOn(
        TestBed.inject(StudentDataService),
        'getComponentStatesByNodeIdAndComponentId'
      ).mockReturnValue([{}]);
      expect(component.isStudentHasWork()).toEqual(true);
    });
  });
}

function studentHasSubmittedWork() {
  describe('studentHasSubmittedWork', () => {
    it('should check if student has submitted work when they have no work', () => {
      expectStudentHasSubmittedWork([], false);
    });
    it('should check if student has submitted work when they have not submitted work', () => {
      expectStudentHasSubmittedWork([{ isSubmit: false }], false);
    });
    it('should check if student has submitted work when they have submitted work', () => {
      expectStudentHasSubmittedWork([{ isSubmit: false }, { isSubmit: true }], true);
    });
  });
}

function expectStudentHasSubmittedWork(componentStates: any[], expectedResult: boolean) {
  vi.spyOn(
    TestBed.inject(StudentDataService),
    'getComponentStatesByNodeIdAndComponentId'
  ).mockReturnValue(componentStates);
  expect(component.studentHasSubmittedWork()).toEqual(expectedResult);
}

function studentHasSavedWork() {
  describe('studentHasSavedWork', () => {
    it('should check if student has saved work when they have no work', () => {
      const componentStates = [];
      vi.spyOn(
        TestBed.inject(StudentDataService),
        'getComponentStatesByNodeIdAndComponentId'
      ).mockReturnValue(componentStates);
      expect(component.studentHasSavedWork()).toEqual(false);
    });
    it('should check if student has saved work when they have work', () => {
      const componentStates = [{}];
      vi.spyOn(
        TestBed.inject(StudentDataService),
        'getComponentStatesByNodeIdAndComponentId'
      ).mockReturnValue(componentStates);
      expect(component.studentHasSavedWork()).toEqual(true);
    });
  });
}

function getWarningMessageForSourceSelf() {
  describe('getWarningMessageForSourceSelf', () => {
    it('should get warning message when the source of the graph data is the student', () => {
      expectGetWarningMessageForSourceSelf(
        true,
        false,
        `You must submit work on "${otherStepTitle}" to view the summary.`
      );
    });
    it('should get warning message when the source of the graph data is the student', () => {
      expectGetWarningMessageForSourceSelf(
        false,
        true,
        `You must complete "${otherStepTitle}" to view the summary.`
      );
    });
  });
}

function expectGetWarningMessageForSourceSelf(
  isRequirementToSeeSummarySubmitWork: boolean,
  isRequirementToSeeSummaryCompleteComponent: boolean,
  expectedMessage: string
) {
  expectGetWarningMessage(
    'getWarningMessageForSourceSelf',
    isRequirementToSeeSummarySubmitWork,
    isRequirementToSeeSummaryCompleteComponent,
    expectedMessage
  );
}

function getWarningMessageForSourceClass() {
  describe('getWarningMessageForSourceClass', () => {
    it('should get warning message when the source of the graph data is the class', () => {
      expectGetWarningMessageForSourceClass(
        true,
        false,
        `You must submit work on "${otherStepTitle}" to view the class summary.`
      );
    });
    it('should get warning message when the source of the graph data is the class', () => {
      expectGetWarningMessageForSourceClass(
        false,
        true,
        `You must complete "${otherStepTitle}" to view the class summary.`
      );
    });
  });
}

function expectGetWarningMessageForSourceClass(
  isRequirementToSeeSummarySubmitWork: boolean,
  isRequirementToSeeSummaryCompleteComponent: boolean,
  expectedMessage: string
) {
  expectGetWarningMessage(
    'getWarningMessageForSourceClass',
    isRequirementToSeeSummarySubmitWork,
    isRequirementToSeeSummaryCompleteComponent,
    expectedMessage
  );
}

function expectGetWarningMessage(
  functionName: string,
  isRequirementToSeeSummarySubmitWork: boolean,
  isRequirementToSeeSummaryCompleteComponent: boolean,
  expectedMessage: string
) {
  component.otherStepTitle = otherStepTitle;
  vi.spyOn(component, 'isRequirementToSeeSummarySubmitWork').mockReturnValue(
    isRequirementToSeeSummarySubmitWork
  );
  vi.spyOn(component, 'isRequirementToSeeSummaryCompleteComponent').mockReturnValue(
    isRequirementToSeeSummaryCompleteComponent
  );
  expect(component[functionName]()).toEqual(expectedMessage);
}

function setPeriodIfNecessary() {
  describe('setPeriodIfNecessary', () => {
    it('should set period when the source is period', () => {
      vi.spyOn(TestBed.inject(ConfigService), 'isStudentRun').mockReturnValue(true);
      const periodId = 10;
      vi.spyOn(TestBed.inject(ConfigService), 'getPeriodId').mockReturnValue(periodId);
      component.source = 'period';
      component.setPeriodIdIfNecessary();
      expect(component.periodId).toEqual(periodId);
    });
    it('should set period when the source is all periods', () => {
      vi.spyOn(TestBed.inject(ConfigService), 'isStudentRun').mockReturnValue(true);
      component.source = 'allPeriods';
      component.setPeriodIdIfNecessary();
      expect(component.periodId).toEqual(null);
    });
  });
}
