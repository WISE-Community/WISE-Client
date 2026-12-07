import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NodeAdvancedAuthoringComponent } from './node-advanced-authoring.component';
import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { MockComponents, MockProvider } from 'ng-mocks';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatDialogRef } from '@angular/material/dialog';
import { EMPTY } from 'rxjs';
import { NotificationService } from '../../../../services/notificationService';
import { EditNodeRubricComponent } from '../../editRubric/edit-node-rubric.component';
import { NodeAdvancedConstraintAuthoringComponent } from '../constraint/node-advanced-constraint-authoring.component';
import { NodeAdvancedPathAuthoringComponent } from '../path/node-advanced-path-authoring.component';
import { NodeAdvancedGeneralAuthoringComponent } from '../general/node-advanced-general-authoring.component';

describe('NodeAdvancedAuthoringComponent', () => {
  let component: NodeAdvancedAuthoringComponent;
  let fixture: ComponentFixture<NodeAdvancedAuthoringComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        NodeAdvancedAuthoringComponent,
        MockComponents(
          EditNodeRubricComponent,
          NodeAdvancedConstraintAuthoringComponent,
          NodeAdvancedGeneralAuthoringComponent,
          NodeAdvancedPathAuthoringComponent
        )
      ],
      providers: [
        MockProvider(TeacherProjectService),
        MockProvider(NotificationService),
        MockProvider(MatDialogRef, {
          disableClose: false,
          keydownEvents: () => EMPTY,
          backdropClick: () => EMPTY,
          close: jasmine.createSpy('close')
        }),
        { provide: MAT_DIALOG_DATA, useValue: 'node1' }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(NodeAdvancedAuthoringComponent);
    component = fixture.componentInstance;
    spyOn(TestBed.inject(TeacherProjectService), 'getNodeById').and.returnValue({
      id: 'node1',
      type: 'node',
      constraints: []
    });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps invalid JSON when switching away from and back to the JSON tab', fakeAsync(() => {
    const notification = TestBed.inject(NotificationService);
    spyOn(notification, 'isJSONEditorInvalid').and.returnValue(true);
    const confirm = spyOn(notification, 'confirmLeavingInvalidJSON').and.returnValue(false);
    const tabs: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('[role="tab"]');
    tabs[4].click();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();

    const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    textarea.value = '{ invalid JSON';
    textarea.dispatchEvent(new Event('input'));
    tick(1000);
    fixture.detectChanges();

    tabs[0].click();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(confirm).not.toHaveBeenCalled();

    component['closeDialog']();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(MatDialogRef).close).not.toHaveBeenCalled();

    tabs[4].click();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('textarea').value).toBe('{ invalid JSON');
  }));
});
