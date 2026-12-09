import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatDialog } from '@angular/material/dialog';
import { MatTab } from '@angular/material/tabs';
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
  let jsonValidityMessages: boolean[];

  beforeEach(async () => {
    jsonValidityMessages = [];
    dialogOpenSpy = jasmine.createSpy('open');
    await TestBed.configureTestingModule({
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
        { provide: MatDialog, useValue: { open: dialogOpenSpy } },
        MockProvider(TeacherProjectService),
        MockProvider(UserService, { getUserId: () => 1 })
      ]
    }).compileComponents();

    projectService = TestBed.inject(TeacherProjectService);
    projectService.project = { theme: 'default' };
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

    const tabs = fixture.debugElement
      .queryAll(By.directive(MatTab))
      .map((tab) => tab.injector.get(MatTab));
    expect(tabs.slice(0, 3).every((tab) => tab.disabled)).toBeTrue();
    expect(tabs[3].disabled).toBeFalse();
    expect(TestBed.inject(NotificationService).showJSONInvalidMessage).toHaveBeenCalled();
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).not.toHaveBeenCalled();

    component['projectJSONStringChanged']('{"nodes":[{}]}');
    fixture.detectChanges();
    expect(tabs.slice(0, 3).every((tab) => !tab.disabled)).toBeTrue();
    expect(jsonValidityMessages[jsonValidityMessages.length - 1]).toBeTrue();
  });

  it('should save valid JSON', () => {
    component['projectJSONStringChanged']('{"title":"valid"}');
    component['saveProjectJSONString']();

    expect(projectService.setProject).toHaveBeenCalledWith({ title: 'valid' });
    expect(projectService.checkPotentialStartNodeIdChangeThenSaveProject).toHaveBeenCalled();
    expect(TestBed.inject(NotificationService).showJSONValidMessage).toHaveBeenCalled();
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
});
