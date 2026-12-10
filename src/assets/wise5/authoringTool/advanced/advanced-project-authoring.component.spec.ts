import { ComponentFixture, TestBed } from '@angular/core/testing';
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

  it('should disable other tabs immediately while the JSON is invalid', () => {
    const textarea = fixture.debugElement.query(By.css('textarea')).nativeElement;
    textarea.value = '{"title":';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const labels: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('[role="tab"]'));
    expect(labels.map((label) => label.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
      'true',
      'false'
    ]);
    expect(jsonValidityMessages).toEqual([true, false]);
    expect(labels.map((label) => label.getAttribute('title'))).toEqual([
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      'Fix JSON errors before changing other settings',
      null
    ]);

    textarea.value = '{"title":"valid"}';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(labels.every((label) => label.getAttribute('aria-disabled') === 'false')).toBeTrue();
    expect(labels.map((label) => label.getAttribute('title'))).toEqual([null, null, null, null]);
    expect(jsonValidityMessages).toEqual([true, false, true]);
  });

  it('should not save invalid JSON', () => {
    component['projectJSONStringChanged']('{"title":');
    component['saveProjectJSONString']();

    expect(projectService.setProject).not.toHaveBeenCalled();
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();
    expect(TestBed.inject(NotificationService).showJSONInvalidMessage).toHaveBeenCalled();
  });

  it('should disable other tabs when a project parsing error marks JSON invalid', () => {
    spyOn(projectService, 'setProject').and.throwError('Invalid project structure');
    component['projectJSONStringChanged']('{"nodes":[]}');

    component['saveProjectJSONString']();
    fixture.detectChanges();

    const labels: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('[role="tab"]'));
    expect(labels.map((label) => label.getAttribute('aria-disabled'))).toEqual([
      'true',
      'true',
      'true',
      'false'
    ]);
    expect(TestBed.inject(NotificationService).showJSONInvalidMessage).toHaveBeenCalled();
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();

    component['projectJSONStringChanged']('{"nodes":[{}]}');
    fixture.detectChanges();
    expect(labels.every((label) => label.getAttribute('aria-disabled') === 'false')).toBeTrue();
    expect(jsonValidityMessages[jsonValidityMessages.length - 1]).toBeTrue();
  });

  it('should save valid JSON', async () => {
    component['projectJSONStringChanged']('{"title":"valid"}');
    saveProjectSpy.and.returnValue(Promise.resolve({ status: 'success' }));
    await component['saveProjectJSONString']();

    expect(projectService.setProject).toHaveBeenCalledWith({ title: 'valid' });
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).toHaveBeenCalled();
    expect(TestBed.inject(NotificationService).showJSONValidMessage).toHaveBeenCalled();
  });

  it('should treat formatting differences as unsaved changes', () => {
    const initialJSON = component['savedProjectJSONString'];
    const undoButton = fixture.debugElement.query(By.css('.unit-json-editor button')).nativeElement;
    expect(undoButton.disabled).toBeTrue();

    component['projectJSONStringChanged'](JSON.stringify(JSON.parse(initialJSON)));
    fixture.detectChanges();

    expect(component['hasUnsavedProjectJSONChanges']()).toBeTrue();
    expect(undoButton.disabled).toBeFalse();
  });

  it('should undo changes without saving and restore the in-memory project', () => {
    const initialJSON = component['savedProjectJSONString'];
    component['projectJSONStringChanged']('{"theme":"updated"}');

    component['undoProjectJSONStringChanges']();

    expect(component['projectJSONString']).toBe(initialJSON);
    expect(projectService.setProject).toHaveBeenCalledWith(JSON.parse(initialJSON));
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();
    expect(component['hasUnsavedProjectJSONChanges']()).toBeFalse();
  });

  it('should not save when focus moves from the editor to Undo Changes', () => {
    const editor = fixture.debugElement.query(By.css('.unit-json-editor')).nativeElement;
    const undoButton = fixture.debugElement.query(By.css('.unit-json-editor button')).nativeElement;

    editor.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: undoButton }));

    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();
  });

  it('should stay on the page when the current JSON text is invalid', async () => {
    const textarea = fixture.debugElement.query(By.css('textarea')).nativeElement;
    textarea.value = '{"title":';
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(false) });

    expect(await component.canDeactivate()).toBeFalse();

    expect(dialogOpenSpy).toHaveBeenCalled();
    const dialogData = dialogOpenSpy.calls.mostRecent().args[1].data;
    expect(dialogData.content).toBe(
      'The JSON is invalid. If you leave, your unsaved changes will be lost.'
    );
    expect(dialogData.cancelButtonText).toBe('Stay');
    expect(dialogData.confirmButtonText).toBe('Leave');
    expect(component['projectJSONString']).toBe('{"title":');
    expect(component['isProjectJSONValid']).toBeFalse();
  });

  it('should leave the page and discard the current invalid JSON draft when confirmed', async () => {
    const textarea = fixture.debugElement.query(By.css('textarea')).nativeElement;
    textarea.value = '{"title":';
    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });

    expect(await component.canDeactivate()).toBeTrue();

    expect(dialogOpenSpy).toHaveBeenCalled();
    expect(component['projectJSONString']).toBe('{"title":');
    expect(projectService.project).toEqual({ theme: 'default' });
  });

  it('should not warn when leaving with valid pending JSON edits', async () => {
    component['projectJSONStringChanged']('{"title":"valid"}');
    fixture.detectChanges();

    expect(await component.canDeactivate()).toBeTrue();

    expect(dialogOpenSpy).not.toHaveBeenCalled();
  });

  it('should not warn when leaving after a save failure', async () => {
    component['projectJSONStringChanged']('{"title":"valid"}');
    saveProjectSpy.and.returnValue(Promise.resolve({ status: 'error' }));
    await component['saveProjectJSONString']();
    fixture.detectChanges();
    expect(await component.canDeactivate()).toBeTrue();

    expect(dialogOpenSpy).not.toHaveBeenCalled();
  });

  it('should ask the browser to confirm before leaving when the current JSON is invalid', () => {
    const textarea = fixture.debugElement.query(By.css('textarea')).nativeElement;
    textarea.value = '{"title":';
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

  it('should keep the previous snapshot and restore it after a failed save', async () => {
    const initialJSON = component['savedProjectJSONString'];
    component['projectJSONStringChanged']('{"theme":"unsaved"}');
    saveProjectSpy.and.returnValue(Promise.resolve({ status: 'error' }));

    await component['saveProjectJSONString']();
    component['undoProjectJSONStringChanges']();

    expect(component['savedProjectJSONString']).toBe(initialJSON);
    expect(component['projectJSONString']).toBe(initialJSON);
    expect(projectService.setProject).toHaveBeenCalledWith(JSON.parse(initialJSON));
  });

  it('should not advance the snapshot when saving rejects', async () => {
    const initialJSON = component['savedProjectJSONString'];
    component['projectJSONStringChanged']('{"theme":"unsaved"}');
    saveProjectSpy.and.returnValue(Promise.reject(new Error('save failed')));

    await expectAsync(component['saveProjectJSONString']()).toBeRejected();

    expect(component['savedProjectJSONString']).toBe(initialJSON);
    component['undoProjectJSONStringChanges']();
    expect(component['projectJSONString']).toBe(initialJSON);
  });
});
