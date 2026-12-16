import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockProvider } from 'ng-mocks';
import { Question } from '../../../assets/wise5/components/peerChat/peer-chat-question-bank/Question';
import { QuestionBankRule } from '../../../assets/wise5/components/peerChat/peer-chat-question-bank/QuestionBankRule';
import { TeacherProjectService } from '../../../assets/wise5/services/teacherProjectService';
import { EditQuestionBankRulesComponent } from './edit-question-bank-rules.component';

let component: EditQuestionBankRulesComponent;
let fixture: ComponentFixture<EditQuestionBankRulesComponent>;
let projectService: TeacherProjectService;
let nodeChangedSpy: Mock;
describe('EditQuestionBankRulesComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditQuestionBankRulesComponent],
      providers: [MockProvider(TeacherProjectService)]
    }).compileComponents();
    projectService = TestBed.inject(TeacherProjectService);
    nodeChangedSpy = vi.spyOn(projectService, 'nodeChanged');
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(EditQuestionBankRulesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  addNewFeedbackToRule();
  deleteFeedbackInRule();
});

function addNewFeedbackToRule() {
  describe('addNewFeedbackToRule()', () => {
    addNewFeedbackToRuleVersion1();
    addNewFeedbackToRuleVersion2();
  });
}

function addNewFeedbackToRuleVersion1() {
  describe('using question bank content version 1', () => {
    it('adds new question to rule', () => {
      component.version = undefined;
      const rule = new QuestionBankRule({ questions: [] });
      component.addNewFeedbackToRule(rule);
      expect(nodeChangedSpy).toHaveBeenCalled();
      expect(rule.questions.length).toEqual(1);
      expect(rule.questions[0]).toEqual('');
    });
  });
}

function addNewFeedbackToRuleVersion2() {
  describe('using question bank content version 2', () => {
    it('adds new question to rule', () => {
      component.version = 2;
      const rule = new QuestionBankRule({ questions: [] });
      component.addNewFeedbackToRule(rule);
      expect(nodeChangedSpy).toHaveBeenCalled();
      expect(rule.questions.length).toEqual(1);
      const question = rule.questions[0] as Question;
      expect(question.hasOwnProperty('id')).toEqual(true);
      expect(question.text).toEqual('');
    });
  });
}

function deleteFeedbackInRule() {
  describe('deleteFeedbackInRule()', () => {
    it('deletes specified feedback', () => {
      const rule = new QuestionBankRule({ questions: ['Q1', 'Q2'] });
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      component.deleteFeedbackInRule(rule, 0);
      expect(nodeChangedSpy).toHaveBeenCalled();
      expect(rule.questions.length).toEqual(1);
      expect(rule.questions[0]).toEqual('Q2');
    });
  });
}
