import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { Component } from '../../../common/Component';
import { ProjectService } from '../../../services/projectService';
import { OutsideUrlStudent } from './outside-url-student.component';
import { OutsideUrlContent } from '../OutsideUrlContent';
import { provideHttpClient } from '@angular/common/http';

let component: OutsideUrlStudent;
const componentId = 'component1';
let fixture: ComponentFixture<OutsideUrlStudent>;
const nodeId = 'node1';
describe('OutsideUrlStudentComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StudentTeacherCommonServicesModule, OutsideUrlStudent],
      providers: [provideHttpClient()]
    });
    fixture = TestBed.createComponent(OutsideUrlStudent);
    vi.spyOn(TestBed.inject(ProjectService), 'isSpaceExists').mockReturnValue(false);
    vi.spyOn(TestBed.inject(ProjectService), 'getThemeSettings').mockReturnValue({});
    component = fixture.componentInstance;
    const componentContent = {
      id: componentId,
      height: 600,
      width: 800,
      url: 'https://www.berkeley.edu'
    } as OutsideUrlContent;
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

  getHeight();
  getWidth();
});

function getWidth() {
  it('should get width', () => {
    expect(component.getWidth(component.componentContent)).toEqual('800px');
  });
}

function getHeight() {
  it('should get height', () => {
    expect(component.getHeight(component.componentContent)).toEqual('600px');
  });
}
