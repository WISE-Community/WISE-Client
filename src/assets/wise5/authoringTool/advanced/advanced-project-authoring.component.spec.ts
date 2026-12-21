import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatDialog } from '@angular/material/dialog';
import { MockComponents, MockProvider } from 'ng-mocks';
import { of } from 'rxjs';
import { ConfigService } from '../../services/configService';
import { NotificationService } from '../../services/notificationService';
import { TeacherProjectService } from '../../services/teacherProjectService';
import { UserService } from '../../../../app/services/user.service';
import { EditUnitTypeComponent } from '../edit-unit-type/edit-unit-type.component';
import { MilestonesAuthoringComponent } from '../milestones-authoring/milestones-authoring.component';
import { RubricAuthoringComponent } from '../rubric/rubric-authoring.component';
import { AdvancedProjectAuthoringComponent } from './advanced-project-authoring.component';

describe('AdvancedProjectAuthoringComponent', () => {
  let component: AdvancedProjectAuthoringComponent;
  let fixture: ComponentFixture<AdvancedProjectAuthoringComponent>;
  let projectService: TeacherProjectService;
  let notificationService: NotificationService;
  let dialogOpenSpy: jasmine.Spy;
  let saveProjectSpy: jasmine.Spy;
  let jsonValidityMessages: boolean[];

  beforeEach(async () => {
    jsonValidityMessages = [];
    dialogOpenSpy = jasmine.createSpy('open').and.returnValue({ afterClosed: () => of(false) });
    TestBed.configureTestingModule({
      imports: [
        AdvancedProjectAuthoringComponent,
        MockComponents(
          EditUnitTypeComponent,
          MilestonesAuthoringComponent,
          RubricAuthoringComponent
        )
      ],
      providers: [
        MockProvider(ConfigService, {
          getContextPath: () => '',
          getProjectId: () => '1'
        }),
        MockProvider(NotificationService, {
          setIsJSONValidMessage: (isJSONValid: boolean) => {
            jsonValidityMessages.push(isJSONValid);
          }
        }),
        MockProvider(TeacherProjectService),
        MockProvider(UserService, { getUserId: () => 1 })
      ]
    });
    TestBed.overrideComponent(AdvancedProjectAuthoringComponent, {
      add: {
        providers: [{ provide: MatDialog, useValue: { open: dialogOpenSpy } }]
      }
    });
    await TestBed.compileComponents();

    projectService = TestBed.inject(TeacherProjectService);
    notificationService = TestBed.inject(NotificationService);
    projectService.project = { theme: 'default' };
    saveProjectSpy = spyOn(
      projectService,
      'checkPotentialStartNodeIdChangeThenSaveProject'
    ).and.returnValue(Promise.resolve({ status: 'success' }));
    spyOn(projectService, 'getProjectMetadata').and.returnValue({
      authors: [],
      unitType: 'Platform'
    });

    fixture = TestBed.createComponent(AdvancedProjectAuthoringComponent);
    component = fixture.componentInstance;
    component['selectedTab'] = 3;
    fixture.detectChanges();
  });

  it('should disable other tabs while the JSON is invalid', () => {
    setEditorText('{"title":');

    expect(getTabLabels().map((label) => label.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
      'true',
      'false'
    ]);
  });

  it('should explain why tabs are disabled while the JSON is invalid', () => {
    setEditorText('{"title":');

    expect(getTabLabels().map((label) => label.getAttribute('title'))).toEqual([
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      null
    ]);
  });

  it('should enable other tabs again when the JSON becomes valid', () => {
    setEditorText('{"title":');
    setEditorText('{"title":"valid"}');

    const labels = getTabLabels();
    expect(labels.every((label) => label.getAttribute('aria-disabled') === 'false')).toBeTrue();
    expect(labels.every((label) => label.getAttribute('title') === null)).toBeTrue();
  });

  it('should report JSON validity as the text changes', () => {
    setEditorText('{"title":');
    setEditorText('{"title":"valid"}');

    expect(jsonValidityMessages).toEqual([true, false, true]);
  });

  it('should save valid JSON after one second without leaving the textarea', fakeAsync(() => {
    const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    document.body.appendChild(fixture.nativeElement);
    textarea.focus();
    setEditorText('{"theme":"updated"}');

    tick(999);
    expect(saveProjectSpy).not.toHaveBeenCalled();
    tick(1);

    expect(document.activeElement).toBe(textarea);
    expect(projectService.setProject).toHaveBeenCalledWith({ theme: 'updated' });
    expect(saveProjectSpy).toHaveBeenCalledTimes(1);
    fixture.detectChanges();
    const undoButton = fixture.debugElement.query(By.css('.unit-json-editor button')).nativeElement;
    expect(undoButton.disabled).toBeTrue();
    fixture.nativeElement.remove();
  }));

  it('should save immediately on focus-out without saving again after the debounce', fakeAsync(() => {
    setEditorText('{"theme":"updated"}');
    const textarea: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    textarea.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    tick(1000);

    expect(saveProjectSpy).toHaveBeenCalledTimes(1);
  }));

  it('should cancel a pending save when changes are undone', fakeAsync(() => {
    setEditorText('{"theme":"updated"}');
    component['undoProjectJSONStringChanges']();
    tick(1000);

    expect(saveProjectSpy).not.toHaveBeenCalled();
    expect(component['hasUnsavedProjectJSONChanges']()).toBeFalse();
  }));

  it('should not save invalid JSON', () => {
    component['projectJSONStringChanged']('{"title":');
    component['saveProjectJSONString']();

    expect(projectService.setProject).not.toHaveBeenCalled();
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();
    expect(notificationService.showJSONInvalidMessage).toHaveBeenCalled();
  });

  it('should save valid JSON', async () => {
    component['projectJSONStringChanged']('{"title":"valid"}');
    saveProjectSpy.and.returnValue(Promise.resolve({ status: 'success' }));
    await component['saveProjectJSONString']();

    expect(projectService.setProject).toHaveBeenCalledWith({ title: 'valid' });
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).toHaveBeenCalled();
    expect(notificationService.showJSONValidMessage).toHaveBeenCalled();
  });

  it('should enable undo for changed JSON and disable it when changed back', () => {
    const savedJSON = component['savedProjectJSONString'];
    const undoButton = fixture.debugElement.query(By.css('.unit-json-editor button')).nativeElement;
    expect(undoButton.disabled).toBeTrue();

    component['projectJSONStringChanged']('{');
    fixture.detectChanges();
    expect(undoButton.disabled).toBeFalse();

    component['projectJSONStringChanged'](savedJSON);
    fixture.detectChanges();
    expect(undoButton.disabled).toBeTrue();
  });

  it('should undo changes without saving and restore the in-memory project', () => {
    const initialJSON = component['savedProjectJSONString'];
    component['projectJSONStringChanged']('{');
    component['undoProjectJSONStringChanges']();

    expect(component['projectJSONString']).toBe(initialJSON);
    expect(projectService.setProject).toHaveBeenCalledWith(JSON.parse(initialJSON));
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();
    expect(component['hasUnsavedProjectJSONChanges']()).toBeFalse();
  });

  it('should ask the author to stay or leave when the current JSON text is invalid', async () => {
    setEditorTextWithoutEvent('{"title":');

    await component.canDeactivate();

    const dialogData = dialogOpenSpy.calls.mostRecent().args[1].data;
    expect(dialogData.content).toBe(
      'The JSON is invalid. If you leave, your unsaved changes will be lost.'
    );
    expect(dialogData.cancelButtonText).toBe('Stay');
    expect(dialogData.confirmButtonText).toBe('Leave');
  });

  it('should keep the invalid JSON draft when the author stays', async () => {
    setEditorTextWithoutEvent('{"title":');
    const canDeactivate = await component.canDeactivate();

    expect(canDeactivate).toBeFalse();
    expect(component['projectJSONString']).toBe('{"title":');
    expect(component['isProjectJSONValid']).toBeFalse();
  });

  it('should ask the browser to confirm before leaving when the current JSON is invalid', () => {
    setEditorTextWithoutEvent('{"title":');
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    component['beforeUnload'](event);

    expect(event.defaultPrevented).toBeTrue();
  });

  it('should not ask the browser to confirm before leaving when the JSON is valid', () => {
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;

    component['beforeUnload'](event);

    expect(event.defaultPrevented).toBeFalse();
  });

  it('should advance the undo snapshot only after a successful save', async () => {
    const editedJSON = '{\n  "theme": "saved"\n}';
    component['projectJSONStringChanged'](editedJSON);
    saveProjectSpy.and.returnValue(Promise.resolve({ status: 'success' }));

    await component['saveProjectJSONString']();

    expect(component['savedProjectJSONString']).toBe(editedJSON);
    expect(component['hasUnsavedProjectJSONChanges']()).toBeFalse();
  });

  it('should keep the previous snapshot after a failed save', async () => {
    const initialJSON = component['savedProjectJSONString'];
    component['projectJSONStringChanged']('{"theme":"unsaved"}');
    saveProjectSpy.and.returnValue(Promise.resolve({ status: 'error' }));

    await component['saveProjectJSONString']();

    expect(component['savedProjectJSONString']).toBe(initialJSON);
  });

  function setEditorText(text: string): void {
    setEditorTextWithoutEvent(text);
    fixture.debugElement.query(By.css('textarea')).nativeElement.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function setEditorTextWithoutEvent(text: string): void {
    fixture.debugElement.query(By.css('textarea')).nativeElement.value = text;
  }

  function getTabLabels(): HTMLElement[] {
    const nativeElement = fixture.nativeElement as HTMLElement;
    return Array.from(nativeElement.querySelectorAll<HTMLElement>('[role="tab"]'));
  }
});
