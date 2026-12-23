import { provideHttpClient } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudentTeacherCommonServicesModule } from '../../../../../app/student-teacher-common-services.module';
import { Component as WISEComponent } from '../../../common/Component';
import { AiChatComponent } from '../../../components/aiChat/AiChatComponent';
import { AiChatService } from '../../../components/aiChat/aiChatService';
import { ProjectService } from '../../../services/projectService';
import { PreviewComponentComponent } from './preview-component.component';

describe('PreviewComponentComponent', () => {
  let field: HTMLInputElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PreviewComponentComponent, StudentTeacherCommonServicesModule],
      providers: [AiChatService, provideHttpClient()]
    });
    spyOn(TestBed.inject(ProjectService), 'getThemeSettings').and.returnValue({});
    field = document.createElement('input');
    document.body.appendChild(field);
  });

  afterEach(() => field.remove());

  it('should not take focus from the field being edited when an AI chat is rendered again', () => {
    const fixture = TestBed.createComponent(PreviewComponentComponent);
    fixture.componentRef.setInput('disabled', true);
    for (const id of ['component1', 'component2', 'component3']) {
      fixture.componentRef.setInput('component', aiChat(id));
      fixture.detectChanges();
      field.focus();
      TestBed.inject(ApplicationRef).tick();
      expect(document.activeElement).toBe(field);
    }
  });
});

function aiChat(id: string): WISEComponent {
  return new AiChatComponent({ id, type: 'AiChat' }, 'node1');
}
