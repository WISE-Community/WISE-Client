import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { ComponentStudent } from './component-student.component';
import { NotebookService } from '../services/notebookService';
import { StudentTeacherCommonServicesModule } from '../../../app/student-teacher-common-services.module';
import { Component as WISEComponent } from '../common/Component';
import { provideHttpClient } from '@angular/common/http';
import { MockProvider } from 'ng-mocks';

let component: ComponentStudent;
let fixture: ComponentFixture<ComponentStudentImpl>;
let performSubmitSpy: Mock;

@Component({
  imports: [StudentTeacherCommonServicesModule],
  template: ''
})
class ComponentStudentImpl extends ComponentStudent {}

describe('ComponentStudentComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StudentTeacherCommonServicesModule, ComponentStudentImpl],
      providers: [provideHttpClient(), MockProvider(NotebookService)]
    }).compileComponents();
    vi.spyOn(TestBed.inject(NotebookService), 'isNotebookEnabled').mockReturnValue(false);
    fixture = TestBed.createComponent(ComponentStudentImpl);
    component = fixture.componentInstance;
    component.componentContent = {};
    component.component = { content: {} } as WISEComponent;
    component.isSubmitDirty = true;
    vi.spyOn(component, 'subscribeToSubscriptions').mockImplementation(() => {});
    vi.spyOn(component, 'isAddToNotebookEnabled').mockImplementation(() => false);
    performSubmitSpy = vi.spyOn(component, 'performSubmit');
  });
  submit();
  isFromConnectedComponent();
});

function submit() {
  describe('submit()', () => {
    submit_maxSubmitCountDoesNotExist_ShouldPerformSubmit();
    submit_maxSubmitCountNotReached_ShouldPerformSubmit();
    submit_maxSubmitCountReached_ShouldNotPerformSubmit();
  });
}

function submit_maxSubmitCountDoesNotExist_ShouldPerformSubmit() {
  it("should perform submit when maxSubmitCount doesn't exist", () => {
    vi.spyOn(component, 'hasMaxSubmitCount').mockReturnValue(false);
    fixture.detectChanges();
    component.submit('nodeSubmitButtonClicked');
    expect(performSubmitSpy).toHaveBeenCalledWith('nodeSubmitButtonClicked');
  });
}

function submit_maxSubmitCountNotReached_ShouldPerformSubmit() {
  it('should perform submit when maxSubmitCount is not reached', () => {
    vi.spyOn(component, 'hasMaxSubmitCount').mockReturnValue(true);
    vi.spyOn(component, 'getNumberOfSubmitsLeft').mockReturnValue(5);
    fixture.detectChanges();
    component.submit('nodeSubmitButtonClicked');
    expect(performSubmitSpy).toHaveBeenCalledWith('nodeSubmitButtonClicked');
  });
}

function submit_maxSubmitCountReached_ShouldNotPerformSubmit() {
  it('should not perform submit when maxSubmitCount is reached', () => {
    vi.spyOn(component, 'hasMaxSubmitCount').mockReturnValue(true);
    vi.spyOn(component, 'getNumberOfSubmitsLeft').mockReturnValue(0);
    fixture.detectChanges();
    component.submit('nodeSubmitButtonClicked');
    expect(performSubmitSpy).not.toHaveBeenCalledWith('nodeSubmitButtonClicked');
    expect(component.isSubmit).toEqual(false);
  });
}

function isFromConnectedComponent() {
  describe('isFromConnectedComponent()', () => {
    beforeEach(() => {
      component.componentContent.connectedComponents = [
        {
          nodeId: 'node2',
          componentId: 'component2'
        }
      ];
    });
    it('should check if work is from a connected component when it is', () => {
      const componentState = {
        nodeId: 'node2',
        componentId: 'component2'
      };
      expect(component.isFromConnectedComponent(componentState)).toEqual(true);
    });
    it('should check if work is from a connected component when it is not', () => {
      const componentState = {
        nodeId: 'node3',
        componentId: 'component3'
      };
      expect(component.isFromConnectedComponent(componentState)).toEqual(false);
    });
  });
}
