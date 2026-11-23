import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { StudentDataService } from '../../../services/studentDataService';
import { ChoiceChosenConstraintStrategy } from './ChoiceChosenConstraintStrategy';
import { ComponentServiceLookupService } from '../../../services/componentServiceLookupService';
import { MockProviders } from 'ng-mocks';
import { provideHttpClient } from '@angular/common/http';
import { MultipleChoiceService } from '../../../components/multipleChoice/multipleChoiceService';

import { ComponentInfoService } from '../../../services/componentInfoService';

const choiceId1 = 'choice1';
const choiceId2 = 'choice2';
const choiceId3 = 'choice3';
let componentServiceLookupService: ComponentServiceLookupService;
let dataService: StudentDataService;
let getLatestComponentStateSpy: Mock;
let strategy: ChoiceChosenConstraintStrategy;

const choice1 = { id: choiceId1 };
const choice2 = { id: choiceId2 };
const choice3 = { id: choiceId3 };
const criteria = {
  params: {
    nodeId: 'node1',
    componentId: 'component1',
    choiceIds: choiceId1
  }
};
describe('ChoiceChosenConstraintStrategy', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        MockProviders(ComponentInfoService, ComponentServiceLookupService, StudentDataService),
        MultipleChoiceService,
        provideHttpClient()
      ]
    });
    strategy = new ChoiceChosenConstraintStrategy();
    componentServiceLookupService = TestBed.inject(ComponentServiceLookupService);
    vi.spyOn(componentServiceLookupService, 'getService').mockReturnValue(
      TestBed.inject(MultipleChoiceService)
    );
    strategy.componentServiceLookupService = componentServiceLookupService;
    dataService = TestBed.inject(StudentDataService);
    strategy.dataService = dataService;
    getLatestComponentStateSpy = vi.spyOn(
      dataService,
      'getLatestComponentStateByNodeIdAndComponentId'
    );
  });
  evaluate();
});

function evaluate(): void {
  describe('evaluate()', () => {
    noChoicesChosen();
    oneChoiceChosen();
    multipleChoicesChosen();
  });
}

function noChoicesChosen(): void {
  describe('no choices are chosen', () => {
    it('returns false', () => {
      setStudentChoicesEvaluateAndExpect([], false);
    });
  });
}

function oneChoiceChosen(): void {
  describe('one choice is chosen', () => {
    describe('the expected choice is not chosen', () => {
      it('returns false', () => {
        setStudentChoicesEvaluateAndExpect([choice2], false);
      });
    });
    describe('the expected choice is chosen', () => {
      it('returns true', () => {
        setStudentChoicesEvaluateAndExpect([choice1], true);
      });
    });
  });
}

function multipleChoicesChosen(): void {
  describe('multiple choices are chosen', () => {
    describe('the expected choice is not chosen', () => {
      it('returns false', () => {
        setStudentChoicesEvaluateAndExpect([choice2, choice3], false);
      });
    });
    describe('the expected choice is chosen', () => {
      it('returns true', () => {
        setStudentChoicesEvaluateAndExpect([choice1, choice2], true);
      });
    });
  });
}

function setStudentChoicesEvaluateAndExpect(studentChoices: any[], expectedValue: boolean): void {
  setStudentChoices(studentChoices);
  expect(strategy.evaluate(criteria)).toEqual(expectedValue);
}

function setStudentChoices(studentChoices: any[]): void {
  const componentState = {
    studentData: {
      studentChoices: studentChoices
    }
  };
  getLatestComponentStateSpy.mockReturnValue(componentState);
}
