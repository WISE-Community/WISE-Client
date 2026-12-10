import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NodeAdvancedAuthoringComponent } from './node-advanced-authoring.component';
import { TeacherProjectService } from '../../../../services/teacherProjectService';
import { MockComponents, MockProvider } from 'ng-mocks';
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { EditNodeRubricComponent } from '../../editRubric/edit-node-rubric.component';
import { NodeAdvancedConstraintAuthoringComponent } from '../constraint/node-advanced-constraint-authoring.component';
import { NodeAdvancedJsonAuthoringComponent } from '../json/node-advanced-json-authoring.component';
import { NodeAdvancedPathAuthoringComponent } from '../path/node-advanced-path-authoring.component';
import { NodeAdvancedGeneralAuthoringComponent } from '../general/node-advanced-general-authoring.component';
import { By } from '@angular/platform-browser';
import { MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { DialogWithConfirmComponent } from '../../../../directives/dialog-with-confirm/dialog-with-confirm.component';
import { NotificationService } from '../../../../services/notificationService';

describe('NodeAdvancedAuthoringComponent', () => {
  let component: NodeAdvancedAuthoringComponent;
  let fixture: ComponentFixture<NodeAdvancedAuthoringComponent>;
  let dialogRef: jasmine.SpyObj<MatDialogRef<NodeAdvancedAuthoringComponent>>;
  let confirmationDialogOpenSpy: jasmine.Spy;
  let confirmationResult: Subject<boolean | undefined>;
  let backdropClick: Subject<MouseEvent>;
  let keydownEvents: Subject<KeyboardEvent>;

  beforeEach(async () => {
    backdropClick = new Subject<MouseEvent>();
    keydownEvents = new Subject<KeyboardEvent>();
    confirmationResult = new Subject<boolean | undefined>();
    confirmationDialogOpenSpy = jasmine.createSpy('open').and.returnValue({
      afterClosed: () => confirmationResult.asObservable()
    });
    dialogRef = jasmine.createSpyObj<MatDialogRef<NodeAdvancedAuthoringComponent>>('MatDialogRef', [
      'close',
      'backdropClick',
      'keydownEvents'
    ]);
    dialogRef.backdropClick.and.returnValue(backdropClick);
    dialogRef.keydownEvents.and.returnValue(keydownEvents);

    await TestBed.configureTestingModule({
      imports: [
        NodeAdvancedAuthoringComponent,
        MockComponents(
          EditNodeRubricComponent,
          NodeAdvancedConstraintAuthoringComponent,
          NodeAdvancedGeneralAuthoringComponent,
          NodeAdvancedJsonAuthoringComponent,
          NodeAdvancedPathAuthoringComponent
        )
      ],
      providers: [
        MockProvider(TeacherProjectService),
        MockProvider(NotificationService),
        { provide: MAT_DIALOG_DATA, useValue: 'node1' },
        { provide: MatDialogRef, useValue: dialogRef }
      ]
    });
    TestBed.overrideComponent(NodeAdvancedAuthoringComponent, {
      add: {
        providers: [{ provide: MatDialog, useValue: { open: confirmationDialogOpenSpy } }]
      }
    });
    await TestBed.compileComponents();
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

  it('should disable non-JSON tabs while the node JSON is invalid', () => {
    component['updateNodeJSONValidity'](false);
    fixture.detectChanges();

    const labels: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]')
    );
    expect(labels.map((label) => label.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
      'true',
      'true',
      'false'
    ]);
    expect(labels.map((label) => label.getAttribute('title'))).toEqual([
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      null
    ]);

    component['updateNodeJSONValidity'](true);
    fixture.detectChanges();
    expect(labels.every((label) => label.getAttribute('aria-disabled') === 'false')).toBeTrue();
    expect(labels.every((label) => label.getAttribute('title') === null)).toBeTrue();
  });

  it('should close without warning when the step JSON is valid', async () => {
    await component['close']();

    expect(dialogRef.close).toHaveBeenCalled();
    expect(confirmationDialogOpenSpy).not.toHaveBeenCalled();
  });

  it('should stay open when the author chooses Stay for invalid JSON', async () => {
    component['updateNodeJSONValidity'](false);
    const closePromise = component['close']();

    expect(confirmationDialogOpenSpy).toHaveBeenCalledWith(
      DialogWithConfirmComponent,
      jasmine.objectContaining({
        data: jasmine.objectContaining({
          cancelButtonText: 'Stay',
          confirmButtonText: 'Leave'
        })
      })
    );
    confirmationResult.next(false);

    expect(await closePromise).toBeFalse();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('should close when the author chooses Leave for invalid JSON', async () => {
    component['updateNodeJSONValidity'](false);
    const closePromise = component['close']();

    confirmationResult.next(true);

    expect(await closePromise).toBeTrue();
    expect(dialogRef.close).toHaveBeenCalled();
  });

  it('should keep the dialog open when Close is clicked and Stay is chosen', async () => {
    component['updateNodeJSONValidity'](false);

    fixture.debugElement.query(By.css('mat-dialog-actions button')).nativeElement.click();
    confirmationResult.next(false);
    await fixture.whenStable();

    expect(confirmationDialogOpenSpy).toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('should guard backdrop clicks using the latest JSON validity', async () => {
    component['updateNodeJSONValidity'](false);

    backdropClick.next(new MouseEvent('click'));
    confirmationResult.next(false);
    await fixture.whenStable();

    expect(confirmationDialogOpenSpy).toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('should guard Escape using the latest JSON validity', async () => {
    component['updateNodeJSONValidity'](false);
    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape' });
    spyOn(escapeEvent, 'preventDefault');

    keydownEvents.next(escapeEvent);
    confirmationResult.next(true);
    await fixture.whenStable();

    expect(escapeEvent.preventDefault).toHaveBeenCalled();
    expect(confirmationDialogOpenSpy).toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalled();
  });

  it('should ask the browser to confirm before leaving when the step JSON is invalid', () => {
    component['updateNodeJSONValidity'](false);
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    component['beforeUnload'](event);

    expect(event.defaultPrevented).toBeTrue();
  });

  it('should not ask the browser to confirm before leaving when the step JSON is valid', () => {
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    component['beforeUnload'](event);

    expect(event.defaultPrevented).toBeFalse();
  });
});
